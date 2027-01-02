import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONTENT_DIR,
  DEFAULT_DIST_DIR,
  compileContentFromDir,
  loadBundleTargets,
} from '../src/cli.js';
import {
  assertValidContentBundle,
  codePointLength,
  countHanzi,
  createContentRegistry,
  findFirstNonFullwidthChar,
  validateContentBundle,
  type ContentBundle,
  type Direction,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(__dirname, '../dist/wuxia-world.bundle.json');
const DEMO_BUNDLE_PATH = path.resolve(__dirname, '../dist/anping-demo.bundle.json');

const OPPOSITE_DIR: Partial<Record<Direction, Direction>> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
  northeast: 'southwest',
  southwest: 'northeast',
  northwest: 'southeast',
  southeast: 'northwest',
  up: 'down',
  down: 'up',
  enter: 'out',
  out: 'enter',
};

function readWorldBundle(): { rawBytes: Buffer; bundle: ContentBundle } {
  const rawBytes = fs.readFileSync(WORLD_BUNDLE_PATH);
  const parsed = JSON.parse(rawBytes.toString('utf8')) as unknown;
  const bundle = assertValidContentBundle(parsed);
  return { rawBytes, bundle };
}

function compileAnpingTownStandalone(): ContentBundle {
  const targets = loadBundleTargets({
    contentDir: DEFAULT_CONTENT_DIR,
    outDir: DEFAULT_DIST_DIR,
  });
  const worldTarget = targets.find((t) => t.id === 'wuxia-world');
  const compiled = compileContentFromDir({
    contentDir: DEFAULT_CONTENT_DIR,
    packIds: ['anping_town'],
    bundleId: 'anping-town-standalone',
    ...(worldTarget?.balanceOverrides ? { balanceOverrides: worldTarget.balanceOverrides } : {}),
  });
  expect(compiled.ok).toBe(true);
  expect(compiled.issues).toEqual([]);
  if (!compiled.bundle) {
    throw new Error('Expected compiled anping_town standalone bundle');
  }
  return compiled.bundle;
}

describe('v0.2.0 Dual-Target content/bundles.yaml & Anping Town (wuxia-world) Bundle Audit', () => {
  it('declares frozen anping-demo and formal wuxia-world targets with exact balance_overrides isolation', () => {
    const targets = loadBundleTargets({
      contentDir: DEFAULT_CONTENT_DIR,
      outDir: DEFAULT_DIST_DIR,
    });
    expect(targets.map((t) => t.id)).toEqual(['anping-demo', 'wuxia-world']);

    const demoTarget = targets.find((t) => t.id === 'anping-demo');
    const worldTarget = targets.find((t) => t.id === 'wuxia-world');
    expect(demoTarget?.packs).toEqual(['anping_demo']);
    expect(demoTarget?.balanceOverrides).toBeUndefined();
    expect(worldTarget?.packs[0]).toBe('anping_town');
    expect(worldTarget?.balanceOverrides?.character).toMatchObject({
      starter_node_id: 'anping_home',
      respawn_node_id: 'anping_home',
      max_learned_skills: 50,
    });
    expect(worldTarget?.balanceOverrides?.clock).toEqual({
      real_age_year_sec: 6048,
      offline_advances_age: true,
    });
    expect(worldTarget?.balanceOverrides?.economy?.tuition_mode).toBe('per_level');

    // Verify compiled dist bundles match fresh compilation hashes deterministically
    const compiledDemo = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: demoTarget!.packs,
      bundleId: demoTarget!.id,
    });
    const compiledWorld = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: worldTarget!.packs,
      bundleId: worldTarget!.id,
      ...(worldTarget?.balanceOverrides ? { balanceOverrides: worldTarget.balanceOverrides } : {}),
    });
    expect(compiledDemo.ok).toBe(true);
    expect(compiledWorld.ok).toBe(true);

    const distDemo = JSON.parse(fs.readFileSync(DEMO_BUNDLE_PATH, 'utf8')) as ContentBundle;
    const { rawBytes: worldBytes, bundle: distWorld } = readWorldBundle();

    expect(distDemo.content_hash).toBe(compiledDemo.bundle?.content_hash);
    expect(distWorld.content_hash).toBe(compiledWorld.bundle?.content_hash);

    // Frozen anping-demo balance compatibility untouched
    expect(distDemo.balance.character.starter_node_id).toBe('anping_west');
    expect(distDemo.balance.clock.offline_advances_age).toBe(false);
    expect(distDemo.balance.economy.tuition_mode).toBe('per_tick');

    // Formal wuxia-world overrides active
    expect(distWorld.balance.character.starter_node_id).toBe('anping_home');
    expect(distWorld.balance.character.respawn_node_id).toBe('anping_home');
    expect(distWorld.balance.character.max_learned_skills).toBe(50);
    expect(distWorld.balance.clock.real_age_year_sec).toBe(6048);
    expect(distWorld.balance.clock.offline_advances_age).toBe(true);
    expect(distWorld.balance.economy.tuition_mode).toBe('per_level');

    // Strict UTF-8 no BOM, LF only, and gzip-9 <= 256 KiB (262,144 B)
    expect(worldBytes[0]).not.toBe(0xef);
    expect(worldBytes.toString('utf8').includes('\r\n')).toBe(false);
    const gzippedBytes = zlib.gzipSync(worldBytes, { level: 9 }).byteLength;
    expect(gzippedBytes).toBeLessThanOrEqual(262_144);
  }, 30_000);

  it('validates Pack 1 standalone 12-node BFS connectivity, bidirectional exits (1..4), 14-col fullwidth map, rest spots, and legacy IDs', () => {
    const bundle = compileAnpingTownStandalone();
    expect(validateContentBundle(bundle).ok).toBe(true);
    const reg = createContentRegistry(bundle);

    expect(reg.nodes).toHaveLength(12);
    const expectedNodes = [
      'anping_home',
      'anping_west',
      'anping_wuguan',
      'anping_smithy',
      'anping_north_road',
      'anping_pharmacy',
      'anping_market',
      'anping_inn',
      'anping_academy',
      'anping_east',
      'anping_yamen',
      'anping_south_pond',
    ];
    for (const id of expectedNodes) {
      expect(reg.getNode(id)).toBeDefined();
    }

    // Rest spots, fly anchor, and safe_zone flags
    expect(reg.getNode('anping_home')?.rest_spot).toBe('bed');
    expect(reg.getNode('anping_inn')?.rest_spot).toBe('inn');
    expect(reg.getNode('anping_west')?.fly_anchor?.anchor_id).toBe('anchor_anping_west');
    expect(reg.getNode('anping_north_road')?.safe_zone).toBe(false);
    for (const node of reg.nodes) {
      if (node.id !== 'anping_north_road') {
        expect(node.safe_zone).toBe(true);
      }
      expect(node.exits.length).toBeGreaterThanOrEqual(1);
      expect(node.exits.length).toBeLessThanOrEqual(4);
      expect(node.npcs.length).toBeLessThanOrEqual(3);
    }

    // Strict bidirectional exits
    for (const node of reg.nodes) {
      for (const ex of node.exits) {
        const target = reg.getNode(ex.target);
        expect(target).toBeDefined();
        const opp = OPPOSITE_DIR[ex.dir];
        const hasReverse = target?.exits.some(
          (rev) => rev.target === node.id && (!opp || rev.dir === opp),
        );
        expect(hasReverse).toBe(true);
      }
    }

    // BFS 12/12 connectivity from starter anping_home
    const visited = new Set<string>(['anping_home']);
    const queue = ['anping_home'];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const node = reg.getNode(cur)!;
      for (const ex of node.exits) {
        if (!visited.has(ex.target)) {
          visited.add(ex.target);
          queue.push(ex.target);
        }
      }
    }
    expect(visited.size).toBe(12);

    // 14-col pure fullwidth ascii_layout covering all 12 nodes and 11 edges
    const region = reg.regions[0];
    expect(region?.region_id).toBe('anping_town');
    const layout = region?.ascii_layout;
    expect(layout?.max_cols).toBe(14);
    expect(layout?.cells).toHaveLength(12);
    expect(layout?.edges).toHaveLength(11);
    for (const cell of layout?.cells ?? []) {
      expect(findFirstNonFullwidthChar(cell.label)).toBeNull();
      expect(cell.col + codePointLength(cell.label) + 2).toBeLessThanOrEqual(14);
    }

    // West street well has ZERO free hp/fp/food/water mutation
    const westWell = reg
      .getNode('anping_west')
      ?.inline_inspectables.find((i) => i.keyword.includes('老井'));
    expect(westWell).toBeDefined();
    expect(
      westWell?.effects.some((e) => e.type === 'add_stat' || e.type === 'set_stat' || e.type === 'heal_pct'),
    ).toBe(false);
  });

  it('validates Pack 1 standalone 15 NPCs, 8 basic + 5 special/knowledge skills, shop anti-arbitrage, zero hunger/thirst, and L1 copy rules', () => {
    const bundle = compileAnpingTownStandalone();
    const reg = createContentRegistry(bundle);

    // 15 NPCs, all placed in rooms, preserving legacy IDs
    expect(reg.npcs).toHaveLength(15);
    expect(reg.getNpc('npc_wu_instructor')).toBeDefined();
    expect(reg.getNpc('npc_evil_ruffian')).toBeDefined();
    expect(reg.getNpc('npc_anping_heifeng_bandit')).toBeDefined();
    expect(reg.getItem('key_wuguan_badge')?.key_item).toBe(true);

    const placedNpcs = reg.nodes.flatMap((n) => n.npcs);
    expect(new Set(placedNpcs).size).toBe(15);
    for (const npc of reg.npcs) {
      expect(placedNpcs).toContain(npc.id);
      expect(npc.dialogue_root).toBeTruthy();
      expect(reg.getDialogue(npc.dialogue_root!)).toBeDefined();
    }

    // All 8 basic skills + 4 town martial/force skills + literacy = 13 skills
    expect(reg.skills).toHaveLength(13);
    expect(reg.getBasicSkillForSlot('weapon', 'sword')?.id).toBe('basic_sword');
    expect(reg.getBasicSkillForSlot('weapon', 'blade')?.id).toBe('basic_blade');
    expect(reg.getBasicSkillForSlot('weapon', 'staff')?.id).toBe('basic_staff');
    expect(reg.getBasicSkillForSlot('weapon', 'whip')?.id).toBe('basic_whip');
    expect(reg.getSkill('skill_wuguan_changquan')).toBeDefined();
    expect(reg.getSkill('skill_wuguan_yanhui_step')).toBeDefined();

    // Quest protection & item rules: sellable => price >= 2; food/drink strictly +hp/+fp only
    const glasses = reg.getItem('item_old_glasses');
    expect(glasses?.sellable).toBe(false);
    expect(glasses?.droppable).toBe(false);
    expect(glasses?.key_item).toBe(false);

    for (const item of reg.items) {
      if (item.sellable) {
        expect(item.price).toBeGreaterThanOrEqual(2);
      }
      if (item.type === 'food' || item.type === 'drink') {
        expect(item.usable_out_of_combat).toBe(true);
        for (const eff of item.use_effects ?? []) {
          if (eff.type === 'add_stat' || eff.type === 'set_stat') {
            expect(eff.key).not.toBe('food');
            expect(eff.key).not.toBe('water');
            expect(['hp', 'fp']).toContain(eff.key);
          }
        }
      }
    }

    // Shop anti-arbitrage and pawn-only merchant check
    const pawnRate = reg.balance.economy.pawn_sell_rate;
    expect(reg.getNpc('npc_anping_pawn_boss')?.shop?.mode).toBe('pawn');
    for (const npc of reg.npcs) {
      if (!npc.shop) continue;
      for (const stock of npc.shop.stock ?? []) {
        const item = reg.getItem(stock.item_id)!;
        expect(item.key_item).toBe(false);
        if (item.sellable) {
          const buyPrice = stock.price ?? item.price;
          const pawnFloor = Math.max(1, Math.floor(item.price * pawnRate));
          expect(buyPrice).toBeGreaterThanOrEqual(pawnFloor);
        }
      }
    }

    // L1 copy constraints: node desc <= 160, inline keywords <= 2 & spacing >= 4 Hanzi, dialogue lines <= 75, zero Emoji/jargon
    const forbiddenTerms = [
      '正气',
      '束脩',
      '微醺',
      '醒酒',
      '饱食',
      '饮水',
      '打坐冲关',
      '潜能凝气',
      '暂存箱',
      '暂存待取',
      '卷宗',
      'flag_p1_tipsy',
    ];
    const emojiRegex = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const node of reg.nodes) {
      expect(codePointLength(node.desc.trim())).toBeLessThanOrEqual(160);
      expect(node.inline_inspectables.length).toBeLessThanOrEqual(2);
      expect(emojiRegex.test(node.desc)).toBe(false);
      for (const term of forbiddenTerms) {
        expect(node.desc).not.toContain(term);
      }
      if (node.inline_inspectables.length === 2) {
        const [a, b] = node.inline_inspectables;
        const idxA = node.desc.indexOf(a!.keyword);
        const idxB = node.desc.indexOf(b!.keyword);
        const firstEnd = Math.min(idxA, idxB) + (idxA < idxB ? a!.keyword.length : b!.keyword.length);
        const secondStart = Math.max(idxA, idxB);
        expect(countHanzi(node.desc.slice(firstEnd, secondStart))).toBeGreaterThanOrEqual(4);
      }
    }

    for (const dlg of reg.dialogues) {
      for (const dNode of Object.values(dlg.nodes)) {
        for (const line of dNode.lines) {
          expect(codePointLength(line.text)).toBeLessThanOrEqual(75);
          expect(emojiRegex.test(line.text)).toBe(false);
          for (const term of forbiddenTerms) {
            expect(line.text).not.toContain(term);
          }
        }
      }
    }
  });
});
