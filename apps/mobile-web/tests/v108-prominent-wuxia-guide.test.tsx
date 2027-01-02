import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { describe, expect, it } from 'vitest';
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

function assertFullWuxiaGuideBody(body: HTMLElement): void {
  const cards = body.querySelectorAll('.soft-card');
  expect(cards).toHaveLength(6);
  const text = body.textContent ?? '';
  expect(text).toContain('一 · 四维属性与资历');
  expect(text).toContain('二 · 基本功与门派武学');
  expect(text).toContain('三 · 打坐修内与气血上限');
  expect(text).toContain('四 · 加力运劲与内力诀窍');
  expect(text).toContain('五 · 战斗、疗伤与挂机');
  expect(text).toContain('六 · 多档存档与热更新');

  // Engine-faithful formulas & mechanics
  expect(text).toContain('基本拳脚每10级+1');
  expect(text).toContain('加命中脱战（基本轻功每10级+1）');
  expect(text).toContain('读书识字每10级+1');
  expect(text).toContain('基本内功每10级+1');
  expect(text).toContain('侠义满128行正道悬赏，未满入暗榜');
  expect(text).toContain('最终威力 = 门派武功 + 对应基本功 ÷ 2');
  expect(text).toContain('向师父请教不卡基本功');
  expect(text).toContain('气血上限 = 100 + 内力上限 ÷ 4 + 年龄加成');
  expect(text).toContain('内功有效等级 ÷ 2');
  expect(text).toContain('剩余内力 ÷20（上限 +150）灌入伤害');
  expect(text).toContain('持兵刃加力折算 ÷6');
  expect(text).toContain('本机4独立角色互不覆盖');

  // Zero forbidden or fabricated wording
  expect(text).not.toContain('免耗潜能');
  expect(text).not.toContain('免潜能');
  expect(text).toContain('装门派/武馆内功（仅基本内功不能打坐）');
  expect(text).not.toContain('出招先手');
  expect(text).not.toContain('心法');
  expect(text).not.toContain('周天');
}

describe('v1.0.8: Prominent Wuxia Guide, 5 zero-clutter entries & combat versus clarity', () => {
  it('exposes entry-guide-btn on 0-save create, multi-save hub, and new-character sub-view with shared WuxiaGuideBody', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v108_entry_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const { container } = render(<App store={store} onReloadApp={() => {}} />);

    // Entry 4a: 0-save creation screen
    const entryGuideBtn = screen.getByTestId('entry-guide-btn');
    expect(entryGuideBtn).toHaveTextContent('玩法指南');
    expect(entryGuideBtn.className).toContain('gd-b');
    fireEvent.click(entryGuideBtn);

    assertFullWuxiaGuideBody(screen.getByTestId('help-guide-body'));
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);

    // Return to creation screen cleanly
    fireEvent.click(screen.getByTestId('entry-guide-back-btn'));
    expect(screen.getByTestId('start-game-btn')).toBeInTheDocument();

    // Start a character then return to login hub -> multi-save hub & new-character sub-view also expose entry-guide-btn
    await act(async () => {
      await store.getState().startNewGame({
        name: '林昭',
        gender: 0,
        innate: { str: 20, agi: 20, int: 20, bon: 20 },
        seed: 10801,
      });
    });
    await act(async () => {
      await store.getState().returnToCreateScreen();
    });

    // Entry 4b: multi-save hub
    expect(screen.getByTestId('entry-save-hub')).toBeInTheDocument();
    expect(screen.getByTestId('entry-guide-btn')).toHaveTextContent('玩法指南');
    fireEvent.click(screen.getByTestId('entry-guide-btn'));
    assertFullWuxiaGuideBody(screen.getByTestId('help-guide-body'));
    fireEvent.click(screen.getByTestId('entry-guide-back-btn'));

    // Entry 4c: creating-new-character sub-view
    fireEvent.click(screen.getByTestId('entry-new-character-btn'));
    expect(screen.getByTestId('back-to-slot-hub-btn')).toBeInTheDocument();
    expect(screen.getByTestId('entry-guide-btn')).toHaveTextContent('指南');
    fireEvent.click(screen.getByTestId('entry-guide-btn'));
    assertFullWuxiaGuideBody(screen.getByTestId('help-guide-body'));
    fireEvent.click(screen.getByTestId('entry-guide-back-btn'));
    expect(screen.getByTestId('back-to-slot-hub-btn')).toBeInTheDocument();

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('wires all in-game prominent guide entries (explore, rest drawer, skills/character sheets, and top-of-More item)', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v108_ingame_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈青岚',
      gender: 1,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10802,
    });

    const { container } = render(<App store={store} onReloadApp={() => {}} />);

    // Entry 1: Explore dock [指南] alongside [休整] in exploration-entity-row
    const entityRow = screen.getByTestId('exploration-entity-row');
    const quickGuideBtn = screen.getByTestId('quick-guide-btn');
    const quickRestBtn = screen.getByTestId('quick-cultivate-btn');
    expect(entityRow.contains(quickGuideBtn)).toBe(true);
    expect(entityRow.contains(quickRestBtn)).toBe(true);
    expect(quickGuideBtn).toHaveTextContent('指南');
    expect(quickGuideBtn.className).toContain('gd-b');
    fireEvent.click(quickGuideBtn);
    expect(screen.getByTestId('overlay-sheet-help')).toBeInTheDocument();
    assertFullWuxiaGuideBody(screen.getByTestId('help-guide-body'));
    fireEvent.click(screen.getByTestId('close-overlay-btn'));

    // Entry 2: Rest drawer header [指南] next to [收起]
    fireEvent.click(screen.getByTestId('quick-cultivate-btn'));
    const restDrawer = screen.getByTestId('quick-cultivate-drawer');
    const restGuideBtn = screen.getByTestId('rest-guide-btn');
    expect(restDrawer.contains(restGuideBtn)).toBe(true);
    expect(restGuideBtn).toHaveTextContent('指南');
    fireEvent.click(restGuideBtn);
    expect(screen.queryByTestId('quick-cultivate-drawer')).not.toBeInTheDocument();
    expect(screen.getByTestId('overlay-sheet-help')).toBeInTheDocument();
    assertFullWuxiaGuideBody(screen.getByTestId('help-guide-body'));
    fireEvent.click(screen.getByTestId('close-overlay-btn'));

    // Entry 3a: Skills sheet header [指南]
    fireEvent.click(screen.getByTestId('tab-skills'));
    const skillsGuideBtn = screen.getByTestId('sheet-guide-btn');
    expect(skillsGuideBtn).toHaveTextContent('指南');
    fireEvent.click(skillsGuideBtn);
    expect(screen.getByTestId('overlay-sheet-help')).toBeInTheDocument();
    expect(screen.queryByTestId('sheet-guide-btn')).not.toBeInTheDocument();

    // Entry 3b: Character sheet header [指南]
    fireEvent.click(screen.getByTestId('tab-character'));
    const charGuideBtn = screen.getByTestId('sheet-guide-btn');
    expect(charGuideBtn).toHaveTextContent('指南');
    fireEvent.click(charGuideBtn);
    expect(screen.getByTestId('overlay-sheet-help')).toBeInTheDocument();

    // Inventory does not clutter header with sheet-guide-btn
    fireEvent.click(screen.getByTestId('tab-inventory'));
    expect(screen.queryByTestId('sheet-guide-btn')).not.toBeInTheDocument();

    // Entry 5: More sheet promotes [玩法指南] (more-open-help) to #1 position with 4 total menu items
    fireEvent.click(screen.getByTestId('tab-more'));
    const moreSheet = screen.getByTestId('overlay-sheet-more');
    const navItems = Array.from(moreSheet.querySelectorAll('.more-nav-item'));
    expect(navItems).toHaveLength(4);
    expect(navItems[0]).toBe(screen.getByTestId('more-open-help'));
    expect(navItems[0]?.textContent).toContain('玩法指南');
    expect(navItems[0]?.textContent).toContain('属性 · 基本功 · 打坐 · 加力 · 战斗速查');
    expect(navItems[1]).toBe(screen.getByTestId('more-open-map'));
    expect(navItems[2]).toBe(screen.getByTestId('more-open-journal'));
    expect(navItems[3]).toBe(screen.getByTestId('more-open-settings'));

    fireEvent.click(screen.getByTestId('more-open-help'));
    assertFullWuxiaGuideBody(screen.getByTestId('help-guide-body'));
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('renders prominent self/enemy status cards (HP+FP bars, stun/crit/multi-status pills) and compact secondary combat log (.sst.is-combat)', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v108_combat_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '问剑客',
      gender: 0,
      innate: { str: 24, agi: 20, int: 18, bon: 18 },
      seed: 10803,
    });

    const st = structuredClone(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 8000;
    st.player.skills['basic_sword'] = { level: 30, progress: 0 };
    st.player.skills['skill_qingfeng_sword'] = { level: 30, progress: 0 };
    st.player.skills['basic_force'] = { level: 30, progress: 0 };
    st.player.skills['skill_guiyuan_force'] = { level: 30, progress: 0 };
    st.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    st.player.equippedSkills.parry = 'skill_qingfeng_sword';
    st.player.equippedSkills.force = 'skill_guiyuan_force';
    st.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    st.player.equippedGear.weapon = 'item_long_sword';
    st.player.maxfp = 1210;
    st.player.fp = 1210;
    st.player.fpPlus = 22;
    st.player.fullHp = 682;
    st.player.maxhp = 682;
    st.player.hp = 682;

    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    const { container } = render(<App store={store} onReloadApp={() => {}} />);

    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });

    // Execute 1 attack turn so both self and enemy combat_turn blocks appear
    act(() => {
      store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
    });

    const selfCard = screen.getByTestId('combat-self-line');
    const enemyCard = screen.getByTestId('combat-enemy-line');
    const stage = screen.getByTestId('pure-text-scroll-stage');
    expect(stage.className).toContain('is-combat');

    expect(selfCard.textContent).toContain('我');
    expect(selfCard.textContent).toContain('你');
    expect(selfCard.querySelector('.vs-r > span')?.textContent).toMatch(/^\S+$/);
    expect(selfCard.textContent).not.toContain('气血');
    expect(selfCard.textContent).toContain('内力 ');
    expect(selfCard.textContent).not.toContain('(加力');
    expect(selfCard.textContent).not.toMatch(/\d+\/\d+/);
    expect(selfCard.querySelector('.vs-hp')).toBeNull();
    expect(screen.getByTestId('combat-fp-plus-cycle').textContent).toMatch(/^加力·(收力|半力|三分|七分|全力)$/);

    // Healthy self HP (>= 20%) uses non-critical pure-text status with zero bars
    expect(screen.queryByTestId('combat-self-crit-badge')).not.toBeInTheDocument();
    expect(selfCard.querySelectorAll('.vs-bar, .vs-fill, .vs-cap')).toHaveLength(0);

    expect(enemyCard.textContent).toContain('敌');
    expect(enemyCard.textContent).toContain('周教头');
    expect(enemyCard.querySelector('.vs-r > span')?.textContent).toMatch(/^\S+$/);
    expect(enemyCard.textContent).not.toContain('气血');
    expect(enemyCard.textContent).not.toMatch(/\d+\/\d+/);
    expect(screen.getByTestId('combat-enemy-status-badges')).toBeInTheDocument();

    // Zero progress bars across entire combat header, pure-text inner qi present
    expect(container.querySelectorAll('.vs-bar, .vs-fill, .vs-cap')).toHaveLength(0);
    expect(screen.getByTestId('combat-self-fp-text').textContent).toMatch(/^内力 \S+$/);

    // Combat turn log distinguishes self (.ct-s) vs enemy (.ct-e) and renders structured opening header (.ct-hd) without obsolete .ct-sub
    expect(container.querySelector('.ct-s')).not.toBeNull();
    expect(container.querySelector('.ct-e')).not.toBeNull();
    expect(container.querySelector('.ct-hd')).not.toBeNull();
    expect(container.querySelector('.ct-sub')).toBeNull();

    // Critical HP (<20%) + internal injury + multiple status pills on both sides
    const critSt = structuredClone(store.getState().committedState!);
    critSt.player.maxfp = 2436;
    critSt.player.fullHp = 709;
    critSt.player.maxhp = 520;
    critSt.player.hp = 120;
    critSt.player.fp = 480;
    critSt.activeCombat!.playerStunRounds = 2;
    critSt.activeCombat!.enemyStunRounds = 1;
    critSt.activeCombat!.playerStunFromTarget = true;
    critSt.activeCombat!.enemyStunFromTarget = true;
    critSt.activeCombat!.enemyMaxHp = 580;
    critSt.activeCombat!.enemyHp = 410;
    critSt.activeCombat!.activeStatuses = [
      { id: 'st_p1', side: 'player', kind: 'poison', delta: -12, remainingRounds: 3 },
      { id: 'st_p2', side: 'player', kind: 'pdef', delta: -15, remainingRounds: 2 },
      { id: 'st_e1', side: 'enemy', kind: 'pdef', delta: -20, remainingRounds: 2 },
    ];
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(critSt, reg.contentHash));
    });

    const critSelfCard = screen.getByTestId('combat-self-line');
    expect(screen.getByTestId('combat-self-crit-badge')).toHaveTextContent('伤重垂危');
    expect(critSelfCard.querySelectorAll('.vs-bar, .vs-fill, .vs-cap')).toHaveLength(0);
    expect(screen.getByTestId('combat-self-internal-injury')).toHaveTextContent('内伤颇重');
    const selfBadges = screen.getByTestId('combat-self-status-badges');
    expect(selfBadges.textContent).toContain('定身 2合 · 无法出招');
    expect(selfBadges.textContent).toContain('中毒 3合');
    expect(selfBadges.textContent).toContain('破防 2合');
    expect(selfBadges.textContent).not.toContain('内伤');
    expect(selfBadges.textContent).not.toContain('(满709)');

    // combat_help exposes exact vitals lookup line
    fireEvent.click(screen.getByTestId('combat-help-btn'));
    expect(screen.getByTestId('combat-help-vitals')).toHaveTextContent('当前体魄：气血 120/520（全盛 709） · 内力 480/2436');
    fireEvent.click(screen.getByText('收起'));

    const enemyBadges = screen.getByTestId('combat-enemy-status-badges');
    expect(enemyBadges.textContent).toContain('定身 1合 · 暂难反击');
    expect(enemyBadges.textContent).toContain('破防 2合');
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);

    store.getState().disposeTimers();
    await adapter.close();
  });
});
