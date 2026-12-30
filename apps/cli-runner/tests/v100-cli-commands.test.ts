import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
} from '@wuxia/content-schema';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { afterEach, describe, expect, it } from 'vitest';
import { CliGameSession } from '../src/session.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'wuxia-v100-cli-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function createV100CliRegistry() {
  const base = structuredClone(loadAnpingDemoRegistry().bundle) as ContentBundle;

  // Add second anchor, bounty board + forge smith on 周教头, and a readable manual
  const north = base.nodes.find((n) => n.id === 'anping_north_road')!;
  north.fly_anchor = {
    anchor_id: 'anchor_anping_north',
    label: '北郊林道',
    min_dodge_efflv: 10,
    fp_cost: 20,
  };

  const mentor = base.npcs.find((n) => n.id === 'npc_wu_instructor')!;
  mentor.bounty_board = 'righteous';
  mentor.forge_smith = true;

  base.items.push({
    id: 'item_cli_manual',
    name: '清风剑谱',
    desc: '可研读清风剑法的残卷。',
    type: 'manual',
    key_item: false,
    stackable: false,
    price: 0,
    droppable: false,
    sellable: false,
    burnable: false,
    usable_in_combat: false,
    usable_out_of_combat: false,
    consumable: false,
    manual_skills: [{ skill_id: 'skill_qingfeng_sword', max_level: 30, min_literacy: 5 }],
  });

  return createContentRegistry(assertValidContentBundle(base));
}

describe('v1.0.0 CLI Short Commands (飞渡 / 研读 / 悬赏 / 铸剑 / 重铸)', () => {
  it('supports fly, read manual, bounty lifecycle, forge/reforge/resolve, and WXM1 rumor backfill', () => {
    const reg = createV100CliRegistry();
    const saveDir = makeTempDir();
    const session = new CliGameSession({
      registry: reg,
      seed: 20261230,
      playerName: '陆青云',
      saveDir,
      clockIso: () => '2026-12-30T01:00:00+08:00',
    });

    session.open();
    const st = session.getState();
    st.player.exp = 300_000;
    st.player.gold = 300_000;
    st.player.potential = 200;
    st.player.maxfp = 300;
    st.player.fp = 300;
    st.player.skills['basic_dodge'] = { level: 30, progress: 0 };
    st.player.skills['skill_literacy'] = { level: 10, progress: 0 };
    st.inventory.push({ itemId: 'item_cli_manual', quantity: 1 });

    // 1) 飞渡: list anchors, visit north to unlock, then fly from safe indoor inn to north!
    expect(session.executeInput('飞渡').output).toContain('安平镇西');
    session.executeInput('北');
    session.executeInput('南');
    session.executeInput('东'); // inside anping_inn (safe indoor!)
    const flyOut = session.executeInput('飞渡 北郊林道').output;
    expect(flyOut).toContain('飞渡至【北郊林道】');
    expect(session.getState().currentNodeId).toBe('anping_north_road');
    session.executeInput('南');

    // 2) 研读: study manual & auto-join free practitioner sect
    const readOut = session.executeInput('研读 清风剑谱 5').output;
    expect(readOut).toContain('清风剑法');
    expect(session.getState().player.sectId).toBe(reg.naming.free_practitioner_sect_id);

    // 3) 悬赏: accept, inspect via journal, and abandon
    const bountyOut = session.executeInput('悬赏').output;
    expect(bountyOut).toContain('正道悬赏');
    expect(session.getState().activeBounty).not.toBeNull();
    expect(session.executeInput('journal').output).toContain('当前正道悬赏');
    expect(session.executeInput('悬赏 放弃').output).toContain('放弃');
    expect(session.getState().activeBounty).toBeNull();

    // 4) 铸剑 / 重铸 / 定夺 + bag shows custom weapon
    const forgeOut = session.executeInput('铸剑 剑 流云剑').output;
    expect(forgeOut).toContain('本命神兵');
    expect(session.executeInput('bag').output).toContain('流云剑');
    const reforgeOut = session.executeInput('重铸 剑 听雨剑').output;
    expect(reforgeOut).toContain('旧兵');
    expect(reforgeOut).toContain('新兵');
    const keepOut = session.executeInput('重铸 换新').output;
    expect(keepOut).toContain('听雨剑');

    // 5) Export WXM1 with rumor stripping & lossless import restore
    session.executeInput('看 老水井');
    const expOut = session.executeInput('export').output;
    const match = expOut.match(/WXM1\.[A-Za-z0-9_-]+\.[0-9a-f]{8}/);
    expect(match).not.toBeNull();

    const imported = new CliGameSession({
      registry: reg,
      seed: 1,
      saveDir,
      clockIso: () => '2026-12-30T01:00:00+08:00',
    });
    imported.executeInput(`import ${match![0]}`);
    expect(imported.getState().rumors[0]?.text).toContain('老井');
    expect(imported.getState().player.customWeapon?.baseName).toBe('听雨剑');
  });
});
