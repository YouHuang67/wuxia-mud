import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import {
  CUSTOM_WEAPON_ITEM_ID,
  cloneState,
  createNewGame,
  decodeSaveCode,
  reconcileStateWithRegistry,
  syncPlayerDerivedCaps,
} from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import { createGameStore } from '../src/store/gameStore.js';
import { formatCompactStatusBadges } from '../src/ui/PureTextStatusHeader.js';

const ANPING_DEMO_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/anping-demo.bundle.json',
);

/**
 * Self-contained v1.0.0 feature test registry built atop frozen anping-demo:
 * adds a second fly anchor, a manual item, a bounty board NPC, a forge smith NPC,
 * a status-inflicting move, and an ending dialogue trigger — zero dependency on Wave C build timing.
 */
function buildV100FeatureTestRegistry(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(ANPING_DEMO_BUNDLE_PATH, 'utf8')) as ContentBundle;
  const bundle: ContentBundle = JSON.parse(JSON.stringify(raw)) as ContentBundle;

  // 1. Add second fly anchor on anping_inn
  const innNode = bundle.nodes.find((n) => n.id === 'anping_inn');
  if (innNode) {
    innNode.fly_anchor = {
      anchor_id: 'anchor_anping_inn',
      label: '悦来客栈',
      fp_cost: 20,
      min_dodge_efflv: 15,
    };
  }
  const westNode = bundle.nodes.find((n) => n.id === 'anping_west');
  if (westNode) {
    westNode.fly_anchor = {
      anchor_id: 'anchor_anping_west',
      label: '安平西街',
      fp_cost: 10,
      min_dodge_efflv: 10,
    };
  }

  // 2. Add a secret manual item for STUDY_MANUAL + Xiaoyao confirmation test
  bundle.items.push({
    id: 'item_manual_test_fist',
    name: '破军拳谱',
    desc: '散人奇书，未拜师研读即自立逍遥散人。',
    type: 'misc',
    key_item: false,
    stackable: false,
    price: 0,
    droppable: false,
    sellable: false,
    burnable: false,
    usable_in_combat: false,
    usable_out_of_combat: false,
    consumable: false,
    manual_skills: [
      {
        skill_id: 'skill_qingfeng_sword',
        max_level: 30,
      },
    ],
  });

  // 3. Add a key stele item to test six-stele progress in Journal
  bundle.items.push({
    id: 'key_p3_stele_xuanzhen',
    name: '两仪玄岳碑',
    desc: '玄真观镇山古碑。',
    type: 'misc',
    key_item: true,
    stackable: false,
    price: 0,
    droppable: false,
    sellable: false,
    burnable: false,
    usable_in_combat: false,
    usable_out_of_combat: false,
    consumable: false,
  });

  // 4. Enable bounty board + forge smith + high-realm fog + ending trigger on npc_wu_instructor / dlg_wu_instructor
  const wu = bundle.npcs.find((n) => n.id === 'npc_wu_instructor');
  if (wu) {
    wu.bounty_board = 'righteous';
    wu.forge_smith = true;
    wu.combat_stats.exp = 500000;
    wu.combat_stats.skill_levels = {
      ...wu.combat_stats.skill_levels,
      basic_sword: 160,
      basic_dodge: 160,
      basic_parry: 160,
      skill_qingfeng_sword: 160,
    };
  }
  const wuDlg = bundle.dialogues.find((d) => d.id === 'dlg_wu_instructor');
  if (wuDlg && wuDlg.nodes['start']) {
    wuDlg.nodes['start'].choices.push({
      id: 'test_trigger_ending',
      label: '开启归墟正道终局',
      end: true,
      effects: [
        {
          type: 'trigger_ending',
          ending_id: 'ending_righteous_peace',
          title: '正道沧桑·侠名千秋',
          summary: '六碑归一，江湖重归太平。',
        },
      ],
    });
  }

  return createContentRegistry(bundle);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('v1.0.0 Full Plain-Language Mobile UI (Wave D)', () => {
  it('supports Map 轻功飞渡 (FLY_TO_ANCHOR) and Inventory 秘籍研读 with 400ms Xiaoyao confirmation', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const reg = buildV100FeatureTestRegistry();
    const adapter = new WebPlatformAdapter(`test_v100_fly_manual_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '林岳',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 1001,
    });

    const st = cloneState(store.getState().committedState!);
    st.visitedNodeIds = ['anping_west', 'anping_inn'];
    st.player.skills['basic_dodge'] = { level: 40, progress: 0 };
    st.player.skills['basic_sword'] = { level: 40, progress: 0 };
    st.player.skills['skill_literacy'] = { level: 20, progress: 0 };
    st.player.exp = 20000;
    st.player.potential = 500;
    st.player.maxfp = 200;
    st.player.fp = 200;
    st.inventory.push({ itemId: 'item_manual_test_fist', quantity: 1 });
    syncPlayerDerivedCaps(st, reg);
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);

    // 1. Open Map -> Fly to 悦来客栈
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-map'));
    expect(screen.getByTestId('fly-anchor-list')).toBeInTheDocument();
    const innFlyBtn = screen.getByTestId('fly-anchor-anchor_anping_inn');
    expect(innFlyBtn).not.toBeDisabled();
    fireEvent.click(innFlyBtn);

    expect(store.getState().committedState!.currentNodeId).toBe('anping_inn');
    expect(store.getState().activeOverlay).toBeNull();

    // 2. Open Inventory -> Click 研读《清风剑法》 -> triggers 400ms Xiaoyao confirmation
    fireEvent.click(screen.getByTestId('tab-inventory'));
    const studyBtn = screen.getByTestId('study-manual-item_manual_test_fist-skill_qingfeng_sword');
    fireEvent.click(studyBtn);
    expect(screen.getByTestId('study-manual-xiaoyao-confirm-box')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.click(screen.getByTestId('study-manual-xiaoyao-accept-btn'));

    expect(store.getState().committedState!.player.sectId).toBe(reg.naming.free_practitioner_sect_id);
    expect(store.getState().committedState!.player.skills['skill_qingfeng_sword']?.level).toBeGreaterThan(0);

    // Character create/sheet unification check: 臂力 (0 膂力)
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-character'));
    const charSheet = screen.getByTestId('overlay-sheet-character');
    expect(charSheet.textContent).toContain('臂力');
    expect(charSheet.textContent).not.toContain('膂力');
    expect(screen.getByTestId('char-morals-line').textContent).toContain('道德');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('supports Forge custom weapon (2~4 chars), 400ms Reforge compare [keep_old/use_new], and [M1-PLAN-E-03] equipped display', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const reg = buildV100FeatureTestRegistry();
    const adapter = new WebPlatformAdapter(`test_v100_forge_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 1002,
    });

    const st = cloneState(store.getState().committedState!);
    st.player.exp = 350000;
    st.player.gold = 200000;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);

    // Open 周教头 (forge_smith=true)
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    expect(screen.getByTestId('npc-forge-section')).toBeInTheDocument();

    // Invalid name rejected inline
    fireEvent.change(screen.getByTestId('forge-name-input'), { target: { value: 'a' } });
    expect(screen.getByTestId('forge-name-error')).toBeInTheDocument();
    expect(screen.getByTestId('forge-submit-btn')).toBeDisabled();

    // Valid 2-char Chinese name -> Forge!
    fireEvent.change(screen.getByTestId('forge-name-input'), { target: { value: '青霜' } });
    expect(screen.getByTestId('forge-submit-btn')).not.toBeDisabled();
    fireEvent.click(screen.getByTestId('forge-submit-btn'));

    const forged = store.getState().committedState!.player.customWeapon;
    expect(forged).toBeTruthy();
    expect(forged?.baseName).toBe('青霜');
    expect(store.getState().committedState!.player.equippedGear.weapon).toBe(CUSTOM_WEAPON_ITEM_ID);

    // Trigger Reforge -> 400ms confirm -> compare box -> 换用新兵
    fireEvent.click(screen.getByTestId('forge-reforge-btn'));
    expect(screen.getByTestId('forge-reforge-confirm-confirm-box')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.click(screen.getByTestId('forge-reforge-confirm-accept-btn'));

    expect(screen.getByTestId('forge-compare-box')).toBeInTheDocument();
    const pendingName = store.getState().committedState!.player.pendingCustomWeapon?.prefixName;
    fireEvent.click(screen.getByTestId('forge-use-new-btn'));
    expect(store.getState().committedState!.player.pendingCustomWeapon).toBeNull();
    expect(store.getState().committedState!.player.customWeapon?.prefixName).toBe(pendingName);

    // [M1-PLAN-E-03] Verify custom_weapon_player appears in Inventory "已装备" section!
    fireEvent.click(screen.getByTestId('tab-inventory'));
    const invSheet = screen.getByTestId('overlay-sheet-inventory');
    expect(invSheet.textContent).toContain(`${pendingName}·青霜`);
    expect(invSheet.textContent).toContain('兵器 · ');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('supports Bounty accept/abandon in NPC drawer & Journal, collapsible resolved rumors, Six Steles progress, and Ending scroll', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const reg = buildV100FeatureTestRegistry();
    const adapter = new WebPlatformAdapter(`test_v100_bounty_ending_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '顾行',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 1003,
    });

    const st = cloneState(store.getState().committedState!);
    st.player.exp = 50000;
    st.player.morals = 180;
    st.keyCollectibles.push('key_p3_stele_xuanzhen');
    st.rumors.push(
      { id: 'r_act', text: '北郊近日似有玄岳古碑消息。', status: 'active' },
      { id: 'r_res', text: '铁铺老汉托付已妥善办结。', status: 'resolved' },
    );
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);

    // 1. Accept bounty via 周教头 drawer
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    fireEvent.click(screen.getByTestId('npc-action-ACCEPT_BOUNTY'));
    expect(store.getState().committedState!.activeBounty).toBeTruthy();

    // 2. Open Journal -> verifies active bounty card, stele progress (1/6), collapsed resolved rumors, and 400ms abandon
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-journal'));
    expect(screen.getByTestId('journal-active-bounty-card')).toBeInTheDocument();
    expect(screen.getByTestId('journal-steles-progress').textContent).toContain('1 / 6');
    expect(screen.queryByTestId('journal-resolved-rumors')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('journal-toggle-resolved-rumors'));
    expect(screen.getByTestId('journal-resolved-rumors').textContent).toContain('已了结');

    fireEvent.click(screen.getByTestId('journal-abandon-bounty-btn'));
    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.click(screen.getByTestId('abandon-bounty-accept-btn'));
    expect(store.getState().committedState!.activeBounty).toBeNull();
    fireEvent.click(screen.getByTestId('close-overlay-btn'));

    // 3. Trigger Ending via dialogue (advance line via 继续 first) -> opens overlay-sheet-ending with epitaph & 继续游历江湖
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));
    for (let i = 0; i < 4; i += 1) {
      const cont = screen.queryByText('继续');
      if (!cont) break;
      fireEvent.click(cont);
    }
    const endChoice = screen.getByText(/开启归墟正道终局/);
    fireEvent.click(endChoice);

    expect(screen.getByTestId('overlay-sheet-ending')).toBeInTheDocument();
    // [W1D-E2-02] Header 暂离 button must stay hidden while overlay-sheet-ending is open during dialogue
    expect(screen.queryByTestId('header-leave-dialogue-btn')).not.toBeInTheDocument();
    expect(screen.getByTestId('ending-title').textContent).toContain('正道沧桑');
    expect(screen.getByTestId('ending-epitaph-title').textContent).toBeTruthy();

    // Continue exploring closes ending overlay and preserves completedEndings in Journal for replay
    fireEvent.click(screen.getByTestId('ending-continue-btn'));
    expect(store.getState().activeOverlay).toBeNull();
    expect(store.getState().committedState!.completedEndings).toContain('ending_righteous_peace');

    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-journal'));
    expect(screen.getByTestId('journal-endings-section')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('journal-ending-ending_righteous_peace'));
    expect(screen.getByTestId('overlay-sheet-ending')).toBeInTheDocument();

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('resolves dynamic bounty enemies in combat status header and displays active status badges cleanly', async () => {
    const reg = buildV100FeatureTestRegistry();
    const adapter = new WebPlatformAdapter(`test_v100_bounty_combat_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '叶风',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 1005,
    });

    const st = cloneState(store.getState().committedState!);
    st.player.exp = 40000;
    st.player.morals = 160;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    store.getState().dispatchCommand({ type: 'ACCEPT_BOUNTY', npcId: 'npc_wu_instructor' });
    const bounty = store.getState().committedState!.activeBounty!;
    expect(bounty).toBeTruthy();

    // Move to bounty target node and start duel with dynamic bounty enemy
    store.getState().dispatchCommand({ type: 'MOVE', targetNodeId: bounty.targetNodeId });
    store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: bounty.enemyId, mode: 'duel' });

    render(<App store={store} />);
    const enemyLine = screen.getByTestId('combat-enemy-line');
    expect(enemyLine.textContent).toContain(bounty.targetName);
    expect(enemyLine.textContent).not.toContain(bounty.enemyId);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('caps compact combat header status badges at <=2 + overflow count and strips/backfills static rumor text in WXM1', async () => {
    const badges = formatCompactStatusBadges(
      [
        '自身定身(1合)',
        '自身缴械(2合)',
        '自身中毒(3合)',
        '自身残影(2合)',
        '敌方破防(2合)',
      ],
      '敌方',
      true,
    );
    expect(badges).toEqual(['[停手1合]', '[缴械2合]', '+2']);

    const enemyBadges = formatCompactStatusBadges(
      ['自身缴械(2合)', '黑风悍匪定身(1合)', '黑风悍匪破防(2合)'],
      '黑风悍匪',
      false,
    );
    expect(enemyBadges).toEqual(['[定身1合]', '[破防2合]']);

    // WXM1 export passes registry.rumorTextById so static rumor text is stripped & restored on reconcile
    const reg = buildV100FeatureTestRegistry();
    const adapter = new WebPlatformAdapter(`test_v100_wxm1_rumor_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const firstRumor = [...reg.rumorTextById.entries()][0];
    const base = createNewGame(
      {
        name: '明远',
        gender: 0,
        innate: { str: 20, agi: 20, int: 20, bon: 20 },
        seed: 1004,
      },
      reg,
    );
    if (firstRumor) {
      base.rumors.push({ id: firstRumor[0], text: firstRumor[1], status: 'active' });
    }
    await store.getState().importFromWxm1(adapter.exportWxm1Code(base, reg.contentHash));

    const code = store.getState().exportCurrentWxm1()!;
    const decoded = decodeSaveCode(code);
    expect(decoded.ok).toBe(true);
    if (decoded.ok && firstRumor) {
      // Stripped to '' inside WXM1 wire payload
      expect(decoded.envelope.state.rumors.find((r) => r.id === firstRumor[0])?.text).toBe('');
      // Losslessly restored by reconcileStateWithRegistry
      const restored = reconcileStateWithRegistry(decoded.envelope.state, reg);
      expect(restored.rumors.find((r) => r.id === firstRumor[0])?.text).toBe(firstRumor[1]);
    }

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[V100-WD-D1-01 / W1D-E1-02] supports batch STUDY_MANUAL at lv>=20: exact +1 level (one_step) and multi-level jump (until_stop)', async () => {
    const reg = buildV100FeatureTestRegistry();
    const adapter = new WebPlatformAdapter(`test_v100_manual_batch_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '林修',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 1006,
    });

    const st = cloneState(store.getState().committedState!);
    st.player.sectId = 'sect_bagua';
    st.player.exp = 80000;
    st.player.potential = 50000;
    st.player.skills['skill_literacy'] = { level: 30, progress: 0 };
    st.player.skills['basic_sword'] = { level: 30, progress: 0 };
    st.player.skills['skill_qingfeng_sword'] = { level: 20, progress: 0 };
    st.inventory.push({ itemId: 'item_manual_test_fist', quantity: 1 });
    syncPlayerDerivedCaps(st, reg);
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('tab-inventory'));

    // Live potential & granularity cycle visible when manuals exist
    expect(screen.getByTestId('inventory-manual-pot-line').textContent).toContain('潜能 50000');
    const cycleBtn = screen.getByTestId('inventory-manual-granularity-cycle');
    expect(cycleBtn.textContent).toContain('学满');

    // Toggle to 升1级 (one_step) -> single click must advance EXACTLY from lv 20 to lv 21
    fireEvent.click(cycleBtn);
    expect(store.getState().batchGranularity).toBe('one_step');
    expect(cycleBtn.textContent).toContain('升1级');

    const studyBtn = screen.getByTestId('study-manual-item_manual_test_fist-skill_qingfeng_sword');
    const prevLogCount = store.getState().committedState!.recentLogs.length;
    fireEvent.click(studyBtn);
    expect(store.getState().committedState!.player.skills['skill_qingfeng_sword']?.level).toBe(21);
    // Single consolidated summary log entry (never flooded by per-tick loop logs)
    expect(store.getState().committedState!.recentLogs.length).toBe(Math.min(50, prevLogCount + 1));

    // Toggle back to 学满 (until_stop) -> single click jumps straight to manual cap (lv 30)
    fireEvent.click(cycleBtn);
    expect(store.getState().batchGranularity).toBe('until_stop');
    fireEvent.click(studyBtn);
    expect(store.getState().committedState!.player.skills['skill_qingfeng_sword']?.level).toBe(30);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[V100-WD-D1-02 / V100-WD-D2-02] preserves existing weaponType default on reforge, labels staff as 棍杖, and warns on cross-type reforge', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const reg = buildV100FeatureTestRegistry();
    const adapter = new WebPlatformAdapter(`test_v100_forge_type_sync_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '韩刀',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 1007,
    });

    const st = cloneState(store.getState().committedState!);
    st.player.exp = 350000;
    st.player.gold = 200000;
    st.player.customWeapon = {
      id: CUSTOM_WEAPON_ITEM_ID,
      weaponType: 'blade',
      baseName: '断水',
      prefixIndex: 1,
      prefixName: '赤霄',
      infixKind: 'guiyuan',
      infixName: '归元',
      infixValue: 10,
      suffixStat: 'str',
      suffixValue: 5,
      atk: 80,
      reforgeCount: 0,
    };
    st.player.equippedGear.weapon = CUSTOM_WEAPON_ITEM_ID;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));

    // Default weaponType synced to existing blade ('刀'), NOT hardcoded '剑'
    const typeCycleBtn = screen.getByTestId('forge-weapon-type-cycle');
    expect(typeCycleBtn.textContent).toContain('刀');
    expect(typeCycleBtn.textContent).not.toContain('剑');

    // Same-type reforge confirmation explicitly names 「刀」, and confirming without toggling preserves 'blade'
    fireEvent.click(screen.getByTestId('forge-reforge-btn'));
    const sameTypeConfirm = screen.getByTestId('forge-reforge-confirm-confirm-box');
    expect(sameTypeConfirm.textContent).toContain('「刀」');
    expect(sameTypeConfirm.textContent).toContain('沿用原兵种');
    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.click(screen.getByTestId('forge-reforge-confirm-accept-btn'));
    expect(store.getState().committedState!.player.pendingCustomWeapon?.weaponType).toBe('blade');
    // Keep old blade so we can also test cross-type reforge warning
    fireEvent.click(screen.getByTestId('forge-keep-old-btn'));
    expect(store.getState().committedState!.player.pendingCustomWeapon ?? null).toBeNull();

    // Cycle blade -> staff ('棍杖') and verify explicit cross-type warning
    const typeCycleBtnAfter = screen.getByTestId('forge-weapon-type-cycle');
    expect(typeCycleBtnAfter.textContent).toContain('刀');
    fireEvent.click(typeCycleBtnAfter);
    expect(typeCycleBtnAfter.textContent).toContain('棍杖');
    fireEvent.click(screen.getByTestId('forge-reforge-btn'));
    const crossTypeConfirm = screen.getByTestId('forge-reforge-confirm-confirm-box');
    expect(crossTypeConfirm.textContent).toContain('从「刀」跨兵种改铸为「棍杖」');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[W1D-E1-01] guards all 4 high-risk exploration submitTextCommand paths with standalone 400ms TwoStepConfirmPrompt', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const reg = buildV100FeatureTestRegistry();
    const adapter = new WebPlatformAdapter(`test_v100_ext_confirm_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '苏明',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 1008,
    });

    const st = cloneState(store.getState().committedState!);
    // Low exp vs npc_wu_instructor triggers realm-fog duel warning; unaffiliated + manual triggers Xiaoyao warning
    st.player.exp = 1000;
    st.player.potential = 2000;
    st.player.gold = 200000;
    st.player.skills['skill_literacy'] = { level: 30, progress: 0 };
    st.player.skills['basic_sword'] = { level: 30, progress: 0 };
    st.inventory.push({ itemId: 'item_manual_test_fist', quantity: 1 });
    syncPlayerDerivedCaps(st, reg);
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);
    // Ensure pure exploration stage with ZERO prompt_choices blocks
    expect(store.getState().blocks.some((b) => b.kind === 'prompt_choices')).toBe(false);

    // 1. Unaffiliated STUDY_MANUAL via submitTextCommand -> standalone 400ms confirm, cancel preserves unaffiliated, confirm joins Xiaoyao + batch studies!
    let rStudy = { ok: true, requiresConfirm: false };
    act(() => {
      const r = store.getState().submitTextCommand('研读 破军拳谱');
      rStudy = { ok: r.ok, requiresConfirm: Boolean(r.requiresConfirm) };
    });
    expect(rStudy.ok).toBe(false);
    expect(rStudy.requiresConfirm).toBe(true);
    expect(screen.getByTestId('cmd-external-confirm-confirm-box')).toBeInTheDocument();
    expect(store.getState().committedState!.player.sectId).toBeNull();

    // Cancel (after 400ms lock) clears externalConfirmRequest without executing
    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.click(screen.getByTestId('cmd-external-confirm-cancel-btn'));
    expect(screen.queryByTestId('cmd-external-confirm-confirm-box')).not.toBeInTheDocument();
    expect(store.getState().committedState!.player.sectId).toBeNull();

    // Re-submit -> immediate click ignored (<400ms) -> 400ms later executes & joins Xiaoyao
    act(() => {
      store.getState().submitTextCommand('研读 破军拳谱');
    });
    fireEvent.click(screen.getByTestId('cmd-external-confirm-accept-btn'));
    expect(store.getState().committedState!.player.sectId).toBeNull();
    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.click(screen.getByTestId('cmd-external-confirm-accept-btn'));
    expect(store.getState().committedState!.player.sectId).toBe(reg.naming.free_practitioner_sect_id);
    expect(store.getState().committedState!.player.skills['skill_qingfeng_sword']?.level).toBeGreaterThan(5);

    // 2. Fogged overwhelming duel via submitTextCommand -> standalone 400ms confirm
    let rDuel = { ok: true, requiresConfirm: false };
    act(() => {
      const r = store.getState().submitTextCommand('决斗 周教头');
      rDuel = { ok: r.ok, requiresConfirm: Boolean(r.requiresConfirm) };
    });
    expect(rDuel.ok).toBe(false);
    expect(rDuel.requiresConfirm).toBe(true);
    expect(store.getState().committedState!.activeCombat).toBeNull();
    expect(screen.getByTestId('cmd-external-confirm-confirm-box')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.click(screen.getByTestId('cmd-external-confirm-cancel-btn'));
    expect(screen.queryByTestId('cmd-external-confirm-confirm-box')).not.toBeInTheDocument();
    expect(store.getState().committedState!.activeCombat).toBeNull();

    // 3. ABANDON_BOUNTY via submitTextCommand -> standalone 400ms confirm
    const stHigh = cloneState(store.getState().committedState!);
    stHigh.player.exp = 350000;
    stHigh.player.morals = 160;
    stHigh.player.gold = 200000;
    stHigh.player.customWeapon = {
      id: CUSTOM_WEAPON_ITEM_ID,
      weaponType: 'blade',
      baseName: '断水',
      prefixIndex: 1,
      prefixName: '赤霄',
      infixKind: 'guiyuan',
      infixName: '归元',
      infixValue: 10,
      suffixStat: 'str',
      suffixValue: 5,
      atk: 80,
      reforgeCount: 0,
    };
    await store.getState().importFromWxm1(adapter.exportWxm1Code(stHigh, reg.contentHash));
    act(() => {
      store.getState().dispatchCommand({ type: 'ACCEPT_BOUNTY', npcId: 'npc_wu_instructor' });
    });
    expect(store.getState().committedState!.activeBounty).toBeTruthy();

    let rAbandon = { ok: true, requiresConfirm: false };
    act(() => {
      const r = store.getState().submitTextCommand('悬赏 放弃');
      rAbandon = { ok: r.ok, requiresConfirm: Boolean(r.requiresConfirm) };
    });
    expect(rAbandon.ok).toBe(false);
    expect(rAbandon.requiresConfirm).toBe(true);
    expect(store.getState().committedState!.activeBounty).toBeTruthy();
    expect(screen.getByTestId('cmd-external-confirm-confirm-box')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.click(screen.getByTestId('cmd-external-confirm-accept-btn'));
    expect(store.getState().committedState!.activeBounty).toBeNull();

    // 4. REFORGE_CUSTOM_WEAPON via submitTextCommand (cross-type blade -> staff) -> standalone 400ms confirm
    let rReforge = { ok: true, requiresConfirm: false };
    act(() => {
      const r = store.getState().submitTextCommand('重铸 棍');
      rReforge = { ok: r.ok, requiresConfirm: Boolean(r.requiresConfirm) };
    });
    expect(rReforge.ok).toBe(false);
    expect(rReforge.requiresConfirm).toBe(true);
    expect(store.getState().committedState!.player.pendingCustomWeapon ?? null).toBeNull();
    const reforgeBox = screen.getByTestId('cmd-external-confirm-confirm-box');
    expect(reforgeBox.textContent).toContain('从「刀」跨兵种改铸为「棍杖」');
    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.click(screen.getByTestId('cmd-external-confirm-accept-btn'));
    expect(store.getState().committedState!.player.pendingCustomWeapon?.weaponType).toBe('staff');

    store.getState().disposeTimers();
    await adapter.close();
  });
});
