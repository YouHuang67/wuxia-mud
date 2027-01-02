import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { cloneState, syncPlayerDerivedCaps, type GameState } from '@wuxia/engine';
import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import { createGameStore } from '../src/store/gameStore.js';

const WUXIA_WORLD_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/wuxia-world.bundle.json',
);

function loadRegistry(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(WUXIA_WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(raw);
}

async function importState(
  store: ReturnType<typeof createGameStore>,
  adapter: WebPlatformAdapter,
  reg: ContentRegistry,
  st: GameState,
) {
  syncPlayerDerivedCaps(st, reg);
  st.player.maxhp = st.player.fullHp;
  st.player.hp = st.player.maxhp;
  await act(async () => {
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('v1.0.5 Wave 2: Flat Combat Specials Grid, Dynamic Combat Help Drawer & Skills Innate Actives', () => {
  it('handles 0 specials (0px omitted row), dynamic combat-help-drawer active-only controls, and 1-special full-width [绝] row', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v105_0_1_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '青衫客',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10501,
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    // 0 specials: basic_unarmed only, 0 fp, spar at 武馆
    const st0 = cloneState(store.getState().committedState!);
    st0.currentNodeId = 'anping_wuguan';
    st0.player.skills = { basic_unarmed: { level: 10, progress: 0 } };
    st0.player.maxfp = 0;
    st0.player.fp = 0;
    st0.inventory = [];
    await importState(store, adapter, reg, st0);

    const { container } = render(<App store={store} />);
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });

    expect(screen.queryByTestId('combat-specials-row')).not.toBeInTheDocument();
    expect(screen.queryByTestId('combat-specials-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('combat-deck-row-2')).not.toBeInTheDocument();
    expect(screen.getByTestId('combat-help-btn')).toHaveAttribute('aria-expanded', 'false');

    // Open combat help drawer: 0 specials copy, only active controls (no 吸气/加力/吃药/换招), no statuses section
    fireEvent.click(screen.getByTestId('combat-help-btn'));
    expect(screen.getByTestId('combat-help-btn')).toHaveAttribute('aria-expanded', 'true');
    const help0 = screen.getByTestId('combat-help-drawer');
    expect(within(help0).getByTestId('combat-help-specials').textContent).toContain(
      '当前未装配带绝招的门派武功，在「武学」装配门派招式即自动上场',
    );
    const ctrls0 = within(help0).getByTestId('combat-help-controls').textContent ?? '';
    expect(ctrls0).toContain('普攻');
    expect(ctrls0).toContain('自动');
    expect(ctrls0).toContain('收手');
    expect(ctrls0).not.toContain('吸气');
    expect(ctrls0).not.toContain('加力');
    expect(ctrls0).not.toContain('吃药');
    expect(ctrls0).not.toContain('换招');
    expect(within(help0).queryByTestId('combat-help-statuses')).not.toBeInTheDocument();
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);

    // Clicking attack closes combat-help-drawer cleanly
    fireEvent.click(screen.getByTestId('combat-attack-btn'));
    expect(screen.queryByTestId('combat-help-drawer')).not.toBeInTheDocument();

    // 1 special: 清风剑法 -> full-width single-column grid with [绝] tag, clicking dispatches COMBAT_SPECIAL
    const st1 = cloneState(store.getState().committedState!);
    st1.activeCombat = null;
    st1.currentNodeId = 'anping_wuguan';
    st1.player.exp = 1000;
    st1.player.maxfp = 200;
    st1.player.fp = 200;
    st1.player.skills['basic_sword'] = { level: 20, progress: 0 };
    st1.player.skills['basic_force'] = { level: 20, progress: 0 };
    st1.player.skills['skill_qingfeng_sword'] = { level: 15, progress: 0 };
    st1.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    st1.player.equippedSkills.parry = 'skill_qingfeng_sword';
    st1.inventory = [{ itemId: 'item_long_sword', quantity: 1 }];
    st1.player.equippedGear.weapon = 'item_long_sword';
    await importState(store, adapter, reg, st1);

    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });

    const row1 = screen.getByTestId('combat-specials-row');
    expect(row1.className).toContain('is-single');
    const sp1Btn = screen.getByTestId('combat-special-item-act_liuyun_jici');
    expect(sp1Btn.querySelector('.special-tag')?.textContent).toBe('绝');
    expect(sp1Btn.textContent).toContain('流云疾刺');
    expect(sp1Btn.textContent).toContain('20内·自定1合');
    expect(sp1Btn).not.toBeDisabled();
    expect(sp1Btn).not.toHaveAttribute('aria-disabled', 'true');

    // Context menu (right-click / long-press) prevents default and opens combat-help-drawer with native sp.desc
    const ctxEv = createEvent.contextMenu(sp1Btn);
    fireEvent(sp1Btn, ctxEv);
    expect(ctxEv.defaultPrevented).toBe(true);
    const help1 = screen.getByTestId('combat-help-drawer');
    const nativeDesc = reg.getSkill('skill_qingfeng_sword')!.actives.find((a) => a.id === 'act_liuyun_jici')!.desc;
    expect(help1.textContent).toContain('清风剑法');
    expect(help1.textContent).toContain(nativeDesc);

    // Click special button executes COMBAT_SPECIAL and closes help drawer
    const fpBefore = store.getState().committedState!.player.fp;
    fireEvent.click(sp1Btn);
    expect(screen.queryByTestId('combat-help-drawer')).not.toBeInTheDocument();
    expect(store.getState().committedState!.player.fp).toBeLessThan(fpBefore);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('renders 2/3/4 specials in 2-col flat grid with exact disabled reasons, status help, and strict drawer/replay mutual exclusion', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v105_multi_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '花间客',
      gender: 1,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10502,
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    // 4-special loadout: 流霞长鞭(2) + 惊蝶步(1, ·免) + 太和养元功(1, ·免) + 金创药 + 额外武功(换招)
    const st4 = cloneState(store.getState().committedState!);
    st4.currentNodeId = 'anping_north_road';
    st4.player.exp = 300_000;
    st4.player.maxfp = 600;
    st4.player.fp = 600;
    st4.player.skills['basic_whip'] = { level: 130, progress: 0 };
    st4.player.skills['basic_dodge'] = { level: 130, progress: 0 };
    st4.player.skills['basic_force'] = { level: 130, progress: 0 };
    st4.player.skills['basic_unarmed'] = { level: 130, progress: 0 };
    st4.player.skills['skill_huajian_liuxia_whip'] = { level: 110, progress: 0 }; // 100 unlocked, 120 locked!
    st4.player.skills['skill_huajian_jingdie_step'] = { level: 110, progress: 0 };
    st4.player.skills['skill_xiaoyao_yangyuan_force'] = { level: 110, progress: 0 };
    st4.player.skills['skill_wuguan_changquan'] = { level: 60, progress: 0 };
    st4.player.equippedSkills = {
      unarmed: null,
      weapon: 'skill_huajian_liuxia_whip',
      dodge: 'skill_huajian_jingdie_step',
      force: 'skill_xiaoyao_yangyuan_force',
      parry: 'skill_huajian_liuxia_whip',
      magic: null,
    };
    st4.inventory = [
      { itemId: 'item_weapon_liuxia_whip', quantity: 1 },
      { itemId: 'item_jinchuang_yao', quantity: 2 },
    ];
    st4.player.equippedGear.weapon = 'item_weapon_liuxia_whip';
    await importState(store, adapter, reg, st4);

    render(<App store={store} />);
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_evil_ruffian', mode: 'duel' });
    });

    const row4 = screen.getByTestId('combat-specials-row');
    expect(row4.className).not.toContain('is-single');
    expect(within(row4).getAllByRole('button')).toHaveLength(4);

    // Check enabled cost tags & level-lock disabled reason (aria-disabled clickable guidance in v1.0.6)
    expect(screen.getByTestId('combat-special-item-act_huajian_fubing').textContent).toContain('55内');
    expect(screen.getByTestId('combat-special-item-act_huajian_luoxia')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('combat-special-item-act_huajian_luoxia')).not.toBeDisabled();
    expect(screen.getByTestId('combat-special-item-act_huajian_luoxia').textContent).toContain('需120级');
    expect(screen.getByTestId('combat-special-item-act_huajian_nichang').textContent).toContain('35内·免合');
    expect(screen.getByTestId('combat-special-item-act_taihe_guiyuan').textContent).toContain('42内·免合');

    // Inject cooldown + low FP + active statuses (disarm + pdef debuff + enemy stun) to verify disabled tags & help status block
    const stMod = cloneState(store.getState().committedState!);
    stMod.player.fp = 38; // < 42 (太和护脉 -> 内力38/42), >= 35 (霓裳轻身)
    stMod.activeCombat!.playerCooldowns['act_huajian_nichang'] = 2; // 冷2合
    stMod.activeCombat!.enemyStunRounds = 1;
    stMod.activeCombat!.enemyStunFromTarget = true;
    stMod.activeCombat!.activeStatuses = [
      { id: 'player:disarm', side: 'player', kind: 'disarm', delta: 0, remainingRounds: 2 },
      { id: 'enemy:pdef', side: 'enemy', kind: 'pdef', delta: -10, remainingRounds: 3 },
    ];
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stMod, reg.contentHash));
    });

    expect(screen.getByTestId('combat-special-item-act_huajian_fubing')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('combat-special-item-act_huajian_fubing').textContent).toContain('已缴械');
    expect(screen.getByTestId('combat-special-item-act_huajian_nichang')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('combat-special-item-act_huajian_nichang').textContent).toContain('冷2合');
    expect(screen.getByTestId('combat-special-item-act_taihe_guiyuan')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('combat-special-item-act_taihe_guiyuan').textContent).toContain('内力38/42');

    // Help drawer shows active statuses + all visible controls (吃药, 换招, 加力, 吸气, 逃跑)
    fireEvent.click(screen.getByTestId('combat-help-btn'));
    const help = screen.getByTestId('combat-help-drawer');
    const statusesText = within(help).getByTestId('combat-help-statuses').textContent ?? '';
    expect(statusesText).toContain('自身缴械(2合)');
    expect(statusesText).toContain('定身(1合)');
    expect(statusesText).toContain('破防(3合)');
    const ctrlsText = within(help).getByTestId('combat-help-controls').textContent ?? '';
    expect(ctrlsText).toContain('吃药');
    expect(ctrlsText).toContain('换招');
    expect(ctrlsText).toContain('加力');
    expect(ctrlsText).toContain('逃跑');

    // Mutual exclusion: combat_help <-> combat_items <-> combat_switch <-> replay overlay
    fireEvent.click(screen.getByTestId('combat-items-btn'));
    expect(screen.queryByTestId('combat-help-drawer')).not.toBeInTheDocument();
    expect(screen.getByTestId('combat-items-drawer')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('combat-switch-btn'));
    expect(screen.queryByTestId('combat-items-drawer')).not.toBeInTheDocument();
    expect(screen.getByTestId('combat-switch-drawer')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('combat-help-btn'));
    expect(screen.queryByTestId('combat-switch-drawer')).not.toBeInTheDocument();
    expect(screen.getByTestId('combat-help-drawer')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('combat-replay-btn'));
    expect(screen.getByTestId('overlay-sheet-replay')).toBeInTheDocument();
    expect(screen.queryByTestId('combat-help-drawer')).not.toBeInTheDocument();

    // Clicking 说明 directly from replay closes replay and opens combat-help-drawer
    fireEvent.click(screen.getByTestId('combat-help-btn'));
    expect(screen.queryByTestId('overlay-sheet-replay')).not.toBeInTheDocument();
    expect(screen.getByTestId('combat-help-drawer')).toBeInTheDocument();

    // Player stunned: specials show 定身中 & attack shows 跳过本合
    const stStun = cloneState(store.getState().committedState!);
    stStun.activeCombat!.activeStatuses = [];
    stStun.activeCombat!.playerStunRounds = 1;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stStun, reg.contentHash));
    });
    expect(screen.getByTestId('combat-special-item-act_huajian_fubing').textContent).toContain('定身中');
    expect(screen.getByTestId('combat-attack-btn')).toHaveTextContent('跳过本合');

    // 3 specials: unequip force -> 3 specials remain in 2-col grid (no .is-single)
    const st3 = cloneState(store.getState().committedState!);
    st3.player.equippedSkills.force = null;
    st3.activeCombat!.playerStunRounds = 0;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(st3, reg.contentHash));
    });
    const row3 = screen.getByTestId('combat-specials-row');
    expect(row3.className).not.toContain('is-single');
    expect(within(row3).getAllByRole('button')).toHaveLength(3);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('renders 1-line innate specials hint (unlocked & locked) on Skills sect cards and omits it when skill has no martial actives', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v105_skills_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '问剑生',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10503,
    });

    const st = cloneState(store.getState().committedState!);
    st.player.exp = 50_000;
    st.player.skills['basic_sword'] = { level: 80, progress: 0 };
    st.player.skills['basic_unarmed'] = { level: 80, progress: 0 };
    st.player.skills['basic_force'] = { level: 80, progress: 0 };
    st.player.skills['skill_qingfeng_sword'] = { level: 20, progress: 0 };
    st.player.skills['skill_xuanzhen_liangyi_fist'] = { level: 70, progress: 0 };
    st.player.skills['skill_guiyuan_force'] = { level: 30, progress: 0 };
    await importState(store, adapter, reg, st);

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('tab-skills'));

    // Single unlocked active (v1.1.4 shared formatActiveMoveMeta + native active.desc, zero redundant · 装配即上场)
    const qingfengLine = screen.getByTestId('skill-actives-line-skill_qingfeng_sword').textContent ?? '';
    const qingfengDesc = reg.getSkill('skill_qingfeng_sword')!.actives[0]!.desc;
    expect(qingfengLine).toContain('绝招·流云疾刺（耗内20 · 调息2合 · 收招微滞）');
    expect(qingfengLine).toContain(qingfengDesc);
    expect(qingfengLine).not.toContain('装配即上场');

    // Multi active: 1 unlocked + 1 locked with native active.desc
    const liangyiLine = screen.getByTestId('skill-actives-line-skill_xuanzhen_liangyi_fist').textContent ?? '';
    const [anyong, qiansi] = reg.getSkill('skill_xuanzhen_liangyi_fist')!.actives;
    expect(liangyiLine).toContain('绝招·柔劲暗涌（耗内40 · 调息3合）');
    expect(liangyiLine).toContain(anyong!.desc);
    expect(liangyiLine).toContain('绝招·圆转牵丝（100级领悟 · 耗内55 · 调息4合）');
    expect(liangyiLine).toContain(qiansi!.desc);
    expect(liangyiLine).not.toContain('装配即上场');

    // v1.1.1: 归元吐纳功 now carries 归元固气 (不占回合), while basic_force has 0 martial actives
    const guiyuanLine = screen.getByTestId('skill-actives-line-skill_guiyuan_force').textContent ?? '';
    expect(guiyuanLine).toContain('绝招·归元固气（耗内18 · 调息4合 · 不占回合）');
    expect(guiyuanLine).toContain(reg.getSkill('skill_guiyuan_force')!.actives[0]!.desc);
    expect(screen.queryByTestId('skill-actives-line-basic_force')).not.toBeInTheDocument();

    store.getState().disposeTimers();
    await adapter.close();
  });
});
