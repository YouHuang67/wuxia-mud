import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { cloneState, syncPlayerDerivedCaps } from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { DEFAULT_UI_PREFERENCES, WebPlatformAdapter } from '../src/platform/storage.js';
import { createGameStore } from '../src/store/gameStore.js';
import { CharacterCreateView } from '../src/ui/CharacterCreateView.js';
import { TwoStepConfirmPrompt } from '../src/ui/TwoStepConfirmPrompt.js';

const WUXIA_WORLD_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/wuxia-world.bundle.json',
);

function loadWuxiaWorldRegistryForTest(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(WUXIA_WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(raw);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('v1.0.3 Wave 2 Full-Page Human-Clarity & Anti-Trap UI Overhaul', () => {
  it('W2-1: eliminates all 5 duplicate (+pot) badges and syncs live idle potential into Inventory manual study buttons', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v103_w21_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const t0 = 1_767_700_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(t0);

    await store.getState().startNewGame({
      name: '林远',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10301,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.sectId = 'sect_bagua';
    st.player.exp = 5000;
    st.player.potential = 0;
    st.player.skills['skill_literacy'] = { level: 30, progress: 0 };
    st.player.skills['basic_dodge'] = { level: 30, progress: 0 };
    st.inventory.push({ itemId: 'item_manual_shenfa_scroll', quantity: 1 });
    syncPlayerDerivedCaps(st, reg);
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);

    // Open Inventory while potential === 0 -> manual button starts disabled
    fireEvent.click(screen.getByTestId('tab-inventory'));
    const manualBtn = screen.getByTestId('study-manual-item_manual_shenfa_scroll-skill_xiaoyao_liufeng_step');
    expect(manualBtn).toBeDisabled();

    // Advance 4s (cubic curve => +1 live pending pot) & tick 1s heartbeat -> manual button unlocks live with ZERO (+1) double badge!
    nowSpy.mockReturnValue(t0 + 4_000);
    act(() => {
      vi.advanceTimersByTime(1050);
    });
    expect(manualBtn).not.toBeDisabled();
    const invText = screen.getByTestId('overlay-sheet-inventory').textContent ?? '';
    expect(invText).toContain('潜能 1');
    expect(invText).not.toMatch(/潜能 \d+ \(\+\d+\)/);

    // Check Character, Skills, Rest drawer, and NPC Learn drawer all have 0 (+N) duplicate badges
    fireEvent.click(screen.getByTestId('tab-character'));
    expect(screen.getByTestId('overlay-sheet-character').textContent).not.toMatch(/潜能 \d+ \(\+\d+\)/);
    fireEvent.click(screen.getByTestId('tab-skills'));
    expect(screen.getByTestId('overlay-sheet-skills').textContent).not.toMatch(/潜能 \d+ \(\+\d+\)/);
    fireEvent.click(screen.getByTestId('tab-jianghu'));
    fireEvent.click(screen.getByTestId('quick-cultivate-btn'));
    expect(screen.getByTestId('quick-cultivate-drawer').textContent).not.toMatch(/潜能 \d+ \(\+\d+\)/);
    fireEvent.click(screen.getByText('收起'));
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    expect(screen.getByTestId('npc-learn-pot-line').textContent).not.toMatch(/潜能 \d+ \(\+\d+\)/);

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });

  it('W2-2: purges 有效 & spammy 毫不足虑, folds basic-only slots, stops clickbait teacher bar, keeps practice in-sheet, and auto-syncs parry', async () => {
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v103_w22_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈墨',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10302,
    });

    // Case 1: Only basic skills at anping_wuguan, 0 learnable (potential = 0)
    const wuDef = reg.getNpc('npc_wu_instructor')!;
    const basicOnly = cloneState(store.getState().committedState!);
    basicOnly.currentNodeId = 'anping_wuguan';
    basicOnly.player.exp = 51;
    basicOnly.player.potential = 0;
    for (const ts of wuDef.teachable_skills) {
      const sk = reg.getSkill(ts.skill_id);
      if (sk?.is_basic) basicOnly.player.skills[ts.skill_id] = { level: 8, progress: 13 };
    }
    syncPlayerDerivedCaps(basicOnly, reg);
    await store.getState().importFromWxm1(adapter.exportWxm1Code(basicOnly, reg.contentHash));

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('tab-skills'));
    const skillsBasic = screen.getByTestId('overlay-sheet-skills');
    expect(screen.getByTestId('skills-basic-only-note').textContent).toContain('当前均以基本功应敌');
    expect(screen.queryByTestId('equipped-skill-slots')).not.toBeInTheDocument();
    expect(skillsBasic.textContent).not.toContain('有效');
    expect(skillsBasic.textContent).not.toContain('毫不足虑');
    const basicGroup = screen.getByTestId('skills-basic-group-card');
    expect(basicGroup.textContent).toContain('基本内功 8级');
    expect(basicGroup.textContent).toContain('基本剑法 8级');
    expect(basicGroup.textContent).toContain('进度 13/81');
    expect(basicGroup.textContent).toContain('缺潜能');

    // 0 learnable skills -> static blocked note, NOT clickbait button!
    expect(screen.queryByTestId('skills-goto-teacher-btn')).not.toBeInTheDocument();
    expect(screen.getByTestId('skills-teacher-blocked-note').textContent).toContain('暂无可直学武功');
    expect(screen.getByTestId('skills-teacher-blocked-note').textContent).toContain('潜能不足');

    // Case 2: Learnable > 0 + sect sword skill -> clickable teacher jump focuses learn, manual equip auto-syncs parry, in-sheet practice stays open
    const withSect = cloneState(store.getState().committedState!);
    withSect.currentNodeId = 'anping_wuguan';
    withSect.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    withSect.player.equippedGear.weapon = 'item_long_sword';
    withSect.player.exp = 5000;
    withSect.player.potential = 50;
    withSect.player.maxfp = 200;
    withSect.player.fp = 200;
    withSect.player.skills['basic_sword'] = { level: 20, progress: 0 };
    withSect.player.skills['skill_qingfeng_sword'] = { level: 10, progress: 0 };
    withSect.player.equippedSkills.weapon = null;
    withSect.player.equippedSkills.parry = null;
    syncPlayerDerivedCaps(withSect, reg);
    withSect.player.maxhp = withSect.player.fullHp;
    withSect.player.hp = withSect.player.fullHp;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(withSect, reg.contentHash));
    });

    fireEvent.click(screen.getByTestId('tab-skills'));
    const batchToggle = screen.getByTestId('skills-batch-toggle');
    expect(batchToggle.textContent).toContain('连升');
    expect(batchToggle.textContent).toContain('升1级');

    // Manual equip of attack skill auto-syncs empty parry slot!
    fireEvent.click(screen.getByTestId('equip-skill-skill_qingfeng_sword'));
    expect(store.getState().committedState!.player.equippedSkills.weapon).toBe('skill_qingfeng_sword');
    expect(store.getState().committedState!.player.equippedSkills.parry).toBe('skill_qingfeng_sword');
    expect(screen.getByTestId('overlay-sheet-skills').textContent).toContain('[已装配]');

    // Free practice stays INSIDE overlay-sheet-skills and shows feedback banner!
    fireEvent.click(screen.getByTestId('practice-skill-skill_qingfeng_sword'));
    expect(screen.getByTestId('overlay-sheet-skills')).toBeInTheDocument();
    expect(screen.getByTestId('overlay-feedback-banner')).toBeInTheDocument();

    // Teacher shortcut jumps directly to focusSection: 'learn'
    const gotoTeacher = screen.getByTestId('skills-goto-teacher-btn');
    expect(gotoTeacher.textContent).toMatch(/去向【周教头】学武（可学 \d+ 门）→/);
    fireEvent.click(gotoTeacher);
    expect(store.getState().quickDrawer).toEqual({
      kind: 'npc',
      npcId: 'npc_wu_instructor',
      focusSection: 'learn',
    });

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('W2-3 & W2-4: rest drawer keeps meditate permanent + out-of-combat fpPlus; bag protects drop + shows stats & signed diff; pawn & forge anti-trap', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v103_w23_w24_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '叶寒',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10303,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_market';
    st.player.exp = 10000;
    st.player.gold = 500;
    st.player.maxfp = 120;
    st.player.fp = 120;
    st.player.fpPlus = 15;
    st.player.skills['basic_force'] = { level: 30, progress: 0 };
    st.player.skills['skill_guiyuan_force'] = { level: 20, progress: 0 };
    st.player.equippedSkills.force = 'skill_guiyuan_force';
    st.inventory.push(
      { itemId: 'item_armor_gold_scale', quantity: 1 },
      { itemId: 'item_armor_qingyan_robe', quantity: 1 },
      { itemId: 'item_manual_shenfa_scroll', quantity: 1 },
      { itemId: 'item_fresh_pork', quantity: 4 },
    );
    st.player.equippedGear.clothes = 'item_armor_gold_scale';
    syncPlayerDerivedCaps(st, reg);
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);

    // 1. Rest drawer out-of-combat 加力 lets player reset fpPlus back to 0!
    fireEvent.click(screen.getByTestId('quick-cultivate-btn'));
    const fpPlusSec = screen.getByTestId('rest-fp-plus-section');
    expect(fpPlusSec.textContent).toContain('分四档运劲增伤；非「收力」时余内亦灌入劲力');
    fireEvent.click(screen.getByTestId('rest-fp-plus-0'));
    expect(store.getState().committedState!.player.fpPlus).toBe(0);
    fireEvent.click(screen.getByText('收起'));

    // 2. Inventory: equipped armor hides drop button & shows equipStatsBrief; alternative robe shows mixed +/- colored diffs & requires 2-step confirm to drop; 3-skill manual deduplicates identical literacy block!
    fireEvent.click(screen.getByTestId('tab-inventory'));
    expect(screen.queryByTestId('drop-item-item_armor_gold_scale')).not.toBeInTheDocument();
    expect(screen.getByTestId('equip-stats-item_armor_gold_scale').textContent).toContain('属性：防御+55');
    const robeDiff = screen.getByTestId('equip-diff-item_armor_qingyan_robe');
    expect(robeDiff.querySelector('.span-damage')?.textContent).toContain('防御 -31');
    expect(robeDiff.querySelector('.span-heal')?.textContent).toContain('闪避 +13');
    const invSheetText = screen.getByTestId('overlay-sheet-inventory').textContent ?? '';
    expect(invSheetText.match(/研读受阻：需读书识字/g)).toHaveLength(1);

    fireEvent.click(screen.getByTestId('drop-item-item_armor_qingyan_robe'));
    const dropConfirm = screen.getByTestId('drop-item-confirm-confirm-box');
    expect(dropConfirm.textContent).toContain('当铺');
    // 0ms immediate cancel works without waiting 400ms!
    fireEvent.click(screen.getByTestId('drop-item-confirm-cancel-btn'));
    expect(screen.queryByTestId('drop-item-confirm-confirm-box')).not.toBeInTheDocument();
    expect(store.getState().committedState!.inventory.some((i) => i.itemId === 'item_armor_qingyan_robe')).toBe(true);

    // Re-open drop confirm, wait 400ms, confirm drop!
    fireEvent.click(screen.getByTestId('drop-item-item_armor_qingyan_robe'));
    fireEvent.click(screen.getByTestId('drop-item-confirm-accept-btn')); // locked at 0ms
    expect(store.getState().committedState!.inventory.some((i) => i.itemId === 'item_armor_qingyan_robe')).toBe(true);
    act(() => {
      vi.advanceTimersByTime(420);
    });
    fireEvent.click(screen.getByTestId('drop-item-confirm-accept-btn'));
    expect(store.getState().committedState!.inventory.some((i) => i.itemId === 'item_armor_qingyan_robe')).toBe(false);
    fireEvent.click(screen.getByTestId('close-overlay-btn'));

    // 2b. Tuition teacher (顾先生) shows silver + 已学 X/20 门 (+ cap hint at >= 12 skills)
    const stGu = cloneState(store.getState().committedState!);
    stGu.currentNodeId = 'anping_academy';
    stGu.player.potential = 20;
    for (const sk of reg.skills.slice(0, 12)) {
      stGu.player.skills[sk.id] = { level: 1, progress: 0 };
    }
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stGu, reg.contentHash));
    });
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_anping_gu_xiansheng'));
    const guHeader = screen.getByTestId('npc-learn-pot-line').textContent ?? '';
    expect(guHeader).toContain('银两');
    expect(guHeader).toContain(`已学 12/${reg.balance.character.max_learned_skills} 门`);
    expect(screen.getByTestId('npc-learn-cap-hint')).toBeInTheDocument();
    fireEvent.click(screen.getByText('收起'));

    // Move back to anping_market for Pawnshop check
    const stMarket = cloneState(store.getState().committedState!);
    stMarket.currentNodeId = 'anping_market';
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stMarket, reg.contentHash));
    });

    // 3. Pawnshop: 全当(+X两) with quantity >= 3 opens inline confirmation!
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_anping_pawn_boss'));
    const pawnAllBtn = screen.getByTestId('shop-sell-all-item_fresh_pork');
    expect(pawnAllBtn.textContent).toMatch(/^全当\(\+\d+两\)$/);
    fireEvent.click(pawnAllBtn);
    expect(screen.getByTestId('shop-pawn-all-confirm-confirm-box')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('shop-pawn-all-confirm-cancel-btn')); // 0ms cancel
    expect(screen.queryByTestId('shop-pawn-all-confirm-confirm-box')).not.toBeInTheDocument();

    // 4. Forge empty name hint & compact numbers & 4-slot SegmentedControl
    const stForge = cloneState(store.getState().committedState!);
    stForge.currentNodeId = 'jianlu_furnace';
    stForge.flags['flag_p3_jianlu_trial_done'] = true;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stForge, reg.contentHash));
    });
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_p3_jianlu_feng_bailian'));
    expect(screen.getByTestId('forge-weapon-type-group').textContent).toBe('剑刀棍杖鞭');
    expect(screen.getByTestId('forge-name-empty-hint').textContent).toContain('请先输入 2~4 个汉字神兵名');
    expect(screen.getByTestId('npc-forge-section').textContent).toContain('15万');
    expect(screen.getByTestId('npc-forge-section').textContent).toContain('2万');

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });

  it('W2-5: verifies TwoStepConfirmPrompt 0ms cancel, Combat plain controls & hidden useless switch, Character/Create clarity, and Map sect labels', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    // 1. TwoStepConfirmPrompt: 0ms cancel vs 400ms red confirm lock
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const { unmount: unmountConfirm } = render(
      <TwoStepConfirmPrompt
        mode="direct"
        testIdPrefix="t0"
        confirmSpec={{
          warningText: '高风险操作测试',
          cancelLabel: '取消',
          confirmLabel: '确认',
          cooldownMs: 400,
        }}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(screen.getByTestId('t0-accept-btn'));
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('t0-cancel-btn'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    unmountConfirm();

    // 2. CharacterCreateView: + disabled at remaining===0 (never steals str), 根骨 note, 女/隐 sect hint
    const reg = loadWuxiaWorldRegistryForTest();
    const { unmount: unmountCreate } = render(
      <CharacterCreateView
        registry={reg}
        slotSummaries={[]}
        prefs={DEFAULT_UI_PREFERENCES}
        noticeBanner={null}
        onStartNewGame={async () => {}}
        onLoadSlot={async () => ({ ok: true, message: '' })}
        onImportWxm1={async () => ({ ok: true, message: '' })}
      />,
    );
    expect(screen.getByTestId('character-create-view').textContent).toContain('内力上限·后续气血');
    expect(screen.getByTestId('stat-inc-agi')).toBeDisabled();
    fireEvent.click(screen.getByTestId('stat-inc-agi'));
    expect(screen.getByTestId('stat-val-str')).toHaveTextContent('20');
    expect(screen.queryByTestId('gender-sect-hint')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('gender-btn-1'));
    expect(screen.getByTestId('gender-sect-hint').textContent).toContain('八卦门仅收男弟子');
    fireEvent.click(screen.getByTestId('gender-btn-2'));
    expect(screen.getByTestId('gender-sect-hint').textContent).toContain('花间阁仅收女弟子');
    unmountCreate();

    // 3. Full App: Character next-realm progress + 基础N + 装备加成; Map 当前区域 & 门派：八卦门; Combat 极速 / (加力15) / 跳过本合 / 绝招消耗 / 吃药效果 / hidden switch
    const adapter = new WebPlatformAdapter(`test_v103_w25_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '顾清',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10305,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_north_road';
    st.inventory.push(
      { itemId: 'item_long_sword', quantity: 1 },
      { itemId: 'item_jinchuang_yao', quantity: 2 },
    );
    st.player.equippedGear.weapon = 'item_long_sword';
    st.player.skills['basic_force'] = { level: 30, progress: 0 };
    st.player.skills['skill_guiyuan_force'] = { level: 20, progress: 0 };
    st.player.skills['basic_sword'] = { level: 30, progress: 0 };
    st.player.skills['skill_qingfeng_sword'] = { level: 20, progress: 0 };
    st.player.equippedSkills.force = 'skill_guiyuan_force';
    st.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    st.player.equippedSkills.parry = 'skill_qingfeng_sword';
    st.player.maxfp = 200;
    st.player.fp = 200;
    st.player.fpPlus = 15;
    st.player.exp = 10000;
    syncPlayerDerivedCaps(st, reg);
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    render(<App store={store} />);

    // Character sheet checks
    fireEvent.click(screen.getByTestId('tab-character'));
    const charSheet = screen.getByTestId('overlay-sheet-character');
    expect(screen.getByTestId('char-realm-next').textContent).toMatch(/下一阶 .+（修为 \d+\/\d+）/);
    expect(screen.getByTestId('char-gear-bonus-line').textContent).toContain('装备加成：攻击');
    expect(charSheet.textContent).toContain('正邪分界：侠义满 128 行正道，未满入暗榜');
    expect(charSheet.textContent).not.toContain('先天');

    // Map checks: 当前区域 + 江湖总览 labels 门派：八卦门 on zhenyuan_fort
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-map'));
    expect(screen.getByTestId('map-scope-region')).toHaveTextContent('当前区域');
    fireEvent.click(screen.getByTestId('map-scope-world'));
    expect(screen.getByTestId('world-region-zhenyuan_fort').textContent).toContain('门派：八卦门');
    fireEvent.click(screen.getByTestId('close-overlay-btn'));

    // Combat checks: speed 极速, (加力15), hidden combat-switch-btn (all learned special skills already equipped!), items effectBrief, specials cost/stun, 跳过本合 on stun
    const stDualSpecial = cloneState(store.getState().committedState!);
    stDualSpecial.inventory.push({ itemId: 'item_iron_blade', quantity: 1 });
    stDualSpecial.player.equippedGear.weapon = 'item_iron_blade';
    stDualSpecial.player.skills['basic_blade'] = { level: 130, progress: 0 };
    stDualSpecial.player.skills['skill_bagua_kaishan_blade'] = { level: 120, progress: 0 };
    delete stDualSpecial.player.skills['skill_qingfeng_sword'];
    stDualSpecial.player.equippedSkills.weapon = 'skill_bagua_kaishan_blade';
    stDualSpecial.player.equippedSkills.parry = 'skill_bagua_kaishan_blade';
    syncPlayerDerivedCaps(stDualSpecial, reg);
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stDualSpecial, reg.contentHash));
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    act(() => {
      store.getState().dispatchCommand({
        type: 'START_COMBAT',
        npcId: 'npc_evil_ruffian',
        mode: 'duel',
      });
    });
    expect(screen.getByTestId('combat-speed-cycle')).toHaveTextContent('速度 极速');
    expect(screen.getByTestId('combat-self-line').textContent).not.toContain('(加力');
    expect(screen.getByTestId('combat-fp-plus-cycle')).toBeInTheDocument();
    expect(screen.queryByTestId('combat-switch-btn')).not.toBeInTheDocument();

    expect(screen.queryByTestId('combat-specials-btn')).not.toBeInTheDocument();
    expect(screen.getByTestId('combat-specials-row')).toBeInTheDocument();
    const bafangBtn = screen.getByTestId('combat-special-item-act_bagua_bafang');
    expect(bafangBtn.textContent).toContain('绝');
    expect(bafangBtn.textContent).toContain('八方连斩');
    expect(bafangBtn.textContent).toContain('75内·自定1合');

    fireEvent.click(screen.getByTestId('combat-items-btn'));
    expect(screen.getByTestId('combat-item-item_jinchuang_yao').textContent).toContain('疗内');

    // Inject self-stun -> attack button shows 跳过本合 (never 无法出招)
    const stunnedSt = cloneState(store.getState().committedState!);
    stunnedSt.activeCombat!.playerStunRounds = 1;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stunnedSt, reg.contentHash));
    });
    expect(screen.getByTestId('combat-attack-btn')).toHaveTextContent('跳过本合');

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });
});
