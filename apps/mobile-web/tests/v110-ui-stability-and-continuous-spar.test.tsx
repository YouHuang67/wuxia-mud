import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import {
  buildPostCombatChoiceBlock,
  cloneState,
  createNewGame,
  createRngState,
  derivePlayerStats,
  formatCompactNumber,
  syncPlayerDerivedCaps,
  type GameCommand,
  type GameState,
  type TextBlock,
} from '@wuxia/engine';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { FutureVersionProtectedError, WebPlatformAdapter } from '../src/platform/storage.js';
import { createGameStore } from '../src/store/gameStore.js';
import { PureTextScrollStage } from '../src/ui/PureTextScrollStage.js';
import { renderTextBlock } from '../src/ui/TextBlockView.js';
import { TwoStepConfirmPrompt } from '../src/ui/TwoStepConfirmPrompt.js';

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
): Promise<void> {
  syncPlayerDerivedCaps(st, reg);
  await act(async () => {
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
  });
}

describe('v1.1.0 Wave 2 Pillar 2: NPC learn stability, overlay sticky/reset, rest/shop/pawn, confirm lock, back nav & #861', () => {
  it('renders fixed single-column NPC learn rows (.rs-ls > .rcr) with dynamic hints BELOW list, no .npc-sk, and supports #861 in-room sect learn + sticky header + tab reset', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v110_p2_learn_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '林青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11001,
    });

    // 1) 周教头 with potential = 0 -> verify fixed 2-line header, .rs-ls > .rcr rows, hints BELOW .rs-ls
    const stWu = cloneState(store.getState().committedState!);
    stWu.currentNodeId = 'anping_wuguan';
    stWu.player.exp = 500;
    stWu.player.potential = 0;
    stWu.player.skills['basic_sword'] = { level: 8, progress: 0 };
    await importState(store, adapter, reg, stWu);

    const { container } = render(<App store={store} />);
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));

    const learnSec = screen.getByTestId('npc-learn-section');
    expect(learnSec.querySelector('.npc-sk')).toBeNull();
    const listEl = learnSec.querySelector('.rs-ls');
    expect(listEl).not.toBeNull();
    const swordBtn = screen.getByTestId('learn-skill-basic_sword');
    expect(swordBtn.className).toContain('rcr');
    expect(listEl!.contains(swordBtn)).toBe(true);
    expect(swordBtn.querySelector('.rs-tt')?.textContent).toBe('基本剑法 8/60');
    expect(swordBtn.querySelector('.rs-mt')?.textContent).toBe('缺潜能');

    const zeroPotHint = screen.getByTestId('npc-learn-zero-pot-hint');
    // Dynamic hint MUST appear AFTER .rs-ls in document order (bitmask 4 = DOCUMENT_POSITION_FOLLOWING)
    expect(Boolean(listEl!.compareDocumentPosition(zeroPotHint) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

    // 2) #861: Lingxue disciple at hanmei_garden where 初雪十三式 > 基本剑法 (self-practice capped, teacher present!)
    const stLing = cloneState(store.getState().committedState!);
    stLing.currentNodeId = 'hanmei_garden';
    stLing.player.sectId = 'sect_lingxue';
    stLing.player.teacherId = 'npc_p2_lingxue_lingshuang';
    stLing.player.exp = 600_000;
    stLing.player.potential = 4000;
    stLing.player.maxfp = 1200;
    stLing.player.fp = 1200;
    stLing.player.skills['basic_sword'] = { level: 80, progress: 0 };
    stLing.player.skills['skill_lingxue_chuxue_sword'] = { level: 85, progress: 0 };
    stLing.player.skills['skill_literacy'] = { level: 50, progress: 0 };
    stLing.player.equippedSkills.weapon = 'skill_lingxue_chuxue_sword';
    stLing.player.equippedSkills.parry = 'skill_lingxue_chuxue_sword';
    stLing.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    stLing.player.equippedGear.weapon = 'item_long_sword';
    syncPlayerDerivedCaps(stLing, reg);
    stLing.player.hp = stLing.player.maxhp = stLing.player.fullHp;
    await importState(store, adapter, reg, stLing);

    fireEvent.click(screen.getByTestId('tab-skills'));
    const skillsSheet = screen.getByTestId('overlay-sheet-skills');
    // Sticky header wraps .shh
    expect(skillsSheet.querySelector('.osh-hd > .shh')).not.toBeNull();
    // Knowledge section renamed to 学识与被动 (P3-09)
    expect(skillsSheet.textContent).toContain('学识与被动');

    // #861: Sect sword at basic cap shows 自练：已追平... AND clickable 请教 button when teacher is present!
    const hardBlk = screen.getByTestId('skill-hard-blocked-skill_lingxue_chuxue_sword');
    expect(hardBlk.textContent).toContain('自练：已追平【基本剑法】（80级）');
    const inlineLearn = screen.getByTestId('inline-learn-skill_lingxue_chuxue_sword');
    expect(inlineLearn).toHaveTextContent('请教');
    // [已装配] badge carries .nowrap so it never splits across lines on 360px
    const eqBadge = Array.from(skillsSheet.querySelectorAll('.span-heal')).find((el) =>
      el.textContent?.includes('[已装配]'),
    );
    expect(eqBadge?.className).toContain('nowrap');

    // Clicking 请教 upgrades 初雪十三式 in place and shows overlay-feedback-banner inside sticky .osh-hd
    fireEvent.click(screen.getByTestId('skills-batch-one_step'));
    fireEvent.click(inlineLearn);
    expect(store.getState().committedState!.player.skills['skill_lingxue_chuxue_sword']!.level).toBe(86);
    const fbBanner = screen.getByTestId('overlay-feedback-banner');
    expect(skillsSheet.querySelector('.osh-hd')?.contains(fbBanner)).toBe(true);

    // Unequip all sect skills -> shows light hint card WITHOUT equipped-skill-slots testId (P2-09)
    act(() => {
      store.getState().dispatchCommand({ type: 'EQUIP_SKILL', slot: 'weapon', skillId: null });
      store.getState().dispatchCommand({ type: 'EQUIP_SKILL', slot: 'parry', skillId: null });
    });
    expect(screen.queryByTestId('equipped-skill-slots')).not.toBeInTheDocument();
    expect(skillsSheet.textContent).toContain('未配门派招式，当前暂按基本功应敌');

    // Tab switch resets scrollTop = 0 & clears localNotice / exportedCode (P2-03)
    skillsSheet.scrollTop = 240;
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-settings'));
    fireEvent.click(screen.getByTestId('export-wxm1-btn'));
    expect(screen.getByTestId('wxm1-export-output')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('tab-skills'));
    expect(screen.getByTestId('overlay-sheet-skills').scrollTop).toBe(0);
    expect(screen.queryByTestId('overlay-feedback-banner')).not.toBeInTheDocument();

    // Mobile Back (Escape) from more sub-tab returns to 'more' first, then closes to explore (P2-09)
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-map'));
    expect(screen.getByTestId('overlay-sheet-map')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('overlay-sheet-more')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('overlay-sheet-more')).not.toBeInTheDocument();
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('verifies TwoStepConfirmPrompt 0ms safe trigger vs 400ms danger lock, shop x5 placeholder, pawn 全当-left order, rest drawer stay-open, and STUDY_MANUAL direct dispatch', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_767_500_000_000);
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v110_p2_controls_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    // 1) TwoStepConfirmPrompt: safe item (饶他一命) fires at 0ms, danger item (痛下杀手) stays locked until 400ms
    const tmpState = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11002 },
      reg,
    );
    const postBlock = buildPostCombatChoiceBlock(tmpState, reg.getNpc('npc_evil_ruffian')!);
    const executed: GameCommand[] = [];
    const promptView = render(
      <TwoStepConfirmPrompt
        mode="spans"
        spans={postBlock.spans}
        onExecuteCommand={(c) => executed.push(c)}
        testIdPrefix="p204"
      />,
    );
    const dangerBtn = screen.getByTestId('p204-trigger-danger');
    const safeBtn = screen.getByText('饶他一命');
    expect(dangerBtn).toHaveAttribute('aria-disabled', 'true');
    expect(safeBtn).not.toHaveAttribute('aria-disabled', 'true');

    // Click danger at 0ms -> ignored; click safe at 0ms -> fires immediately!
    fireEvent.click(dangerBtn);
    expect(screen.queryByTestId('p204-confirm-box')).not.toBeInTheDocument();
    fireEvent.click(safeBtn);
    expect(executed).toEqual([{ type: 'COMBAT_POST_CHOICE', decision: 'spare' }]);
    promptView.unmount();

    // 2) Verify studyManualBatch is removed from store and STUDY_MANUAL runs directly via engine
    expect('studyManualBatch' in store.getState()).toBe(false);

    // 3) Shop x5 stays rendered & disabled when gold < 5x; Pawnshop places 全当 to the LEFT of 当1
    await store.getState().startNewGame({
      name: '陆沉',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11003,
    });
    const stMarket = cloneState(store.getState().committedState!);
    stMarket.currentNodeId = 'anping_market';
    stMarket.player.gold = 20; // Enough for 1 pork, NOT 5
    stMarket.inventory.push(
      { itemId: 'item_fresh_pork', quantity: 2 },
      { itemId: 'item_manual_shenfa_scroll', quantity: 1 },
    );
    stMarket.player.potential = 200;
    stMarket.player.exp = 5000;
    stMarket.player.skills['skill_literacy'] = { level: 30, progress: 0 };
    await importState(store, adapter, reg, stMarket);

    render(<App store={store} />);
    // Shop x5 in-place disabled (not unmounted!)
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_anping_sun_butcher'));
    const buy5Btn = screen.getByTestId('shop-buy5-item_fresh_pork');
    expect(buy5Btn).toBeInTheDocument();
    expect(buy5Btn).toBeDisabled();

    // Pawnshop 全当 placed to the LEFT of 当1 in DOM order
    fireEvent.click(screen.getByTestId('tab-jianghu'));
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_anping_pawn_boss'));
    const pawnAll = screen.getByTestId('shop-sell-all-item_fresh_pork');
    const pawnOne = screen.getByTestId('shop-sell-item_fresh_pork');
    expect(Boolean(pawnAll.compareDocumentPosition(pawnOne) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

    // Study manual via inventory UI (one_step mode) -> dispatches engine STUDY_MANUAL cleanly
    fireEvent.click(screen.getByTestId('tab-inventory'));
    fireEvent.click(screen.getByTestId('inventory-manual-granularity-one_step'));
    fireEvent.click(screen.getByTestId('study-manual-item_manual_shenfa_scroll-skill_xiaoyao_liufeng_step'));
    act(() => {
      vi.advanceTimersByTime(420);
    });
    fireEvent.click(screen.getByTestId('study-manual-xiaoyao-accept-btn'));
    expect(store.getState().committedState!.player.skills['skill_xiaoyao_liufeng_step']?.level).toBeGreaterThanOrEqual(1);

    // Character create screen shows 命中·脱战 (P3-08)
    await act(async () => {
      await store.getState().returnToCreateScreen();
    });
    fireEvent.click(screen.getByTestId('entry-new-character-btn'));
    expect(screen.getByTestId('character-create-view').textContent).toContain('命中·脱战');
    expect(screen.getByTestId('character-create-view').textContent).not.toContain('命中·先手');

    store.getState().disposeTimers();
    nowSpy.mockRestore();
    vi.useRealTimers();
    await adapter.close();
  }, 20_000);
});

describe('v1.1.0 Wave 2 Pillar 3: Combat symmetry, 定身/自定N合/免合, bar accuracy, aria-disabled & poison edge', () => {
  it('enforces symmetrical [我]你<境界> vs [敌]<名><境界>, 679/680->99%, 5/0->100%, hp=0->已落败, <=60% amber injury, aria-disabled inhale/flee, replay dynamic bounty, and poison border polarity', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v110_p3_combat_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '叶孤',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11004,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'hanmei_garden';
    st.player.sectId = 'sect_lingxue';
    st.player.exp = 320_000;
    st.player.maxfp = 1200;
    st.player.fp = 200;
    st.player.skills = {
      basic_sword: { level: 95, progress: 0 },
      basic_dodge: { level: 95, progress: 0 },
      basic_parry: { level: 95, progress: 0 },
      basic_force: { level: 95, progress: 0 },
      skill_qingfeng_sword: { level: 95, progress: 0 },
      skill_huajian_jingdie_step: { level: 100, progress: 0 },
    };
    st.player.equippedSkills = {
      unarmed: null,
      weapon: 'skill_qingfeng_sword',
      dodge: 'skill_huajian_jingdie_step',
      force: null,
      parry: 'skill_qingfeng_sword',
      magic: null,
    };
    st.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    st.player.equippedGear.weapon = 'item_long_sword';
    st.activeCombat = {
      enemyId: 'npc_p2_lingxue_lingshuang',
      mode: 'duel',
      round: 3,
      turn: 'player',
      phase: 'active',
      enemyHp: 679,
      enemyMaxHp: 680,
      enemyFullHp: 680, // 679/680 -> 99%!
      enemyFp: 200,
      enemyMaxFp: 400,
      enemyFpPlus: 0,
      playerStunRounds: 0,
      enemyStunRounds: 1,
      playerCooldowns: {},
      enemyCooldowns: {},
      escapeFailCount: 0,
      usedItemThisRound: false,
      switchedSkillThisRound: false,
      activeStatuses: [{ id: 'p_poi', side: 'player', kind: 'poison', delta: -12, remainingRounds: 3 }],
    };
    await importState(store, adapter, reg, st);
    const loaded = cloneState(store.getState().committedState!);
    const derivedFullHp = derivePlayerStats(loaded.player, reg).fullHp;
    loaded.player.maxhp = Math.round(derivedFullHp * 0.8);
    loaded.player.hp = Math.round(derivedFullHp * 0.53); // 53% -> <=60% amber
    store.setState({ committedState: loaded });

    const expectedRealm = derivePlayerStats(loaded.player, reg).realmTitle;
    render(<App store={store} />);

    // 1) Symmetrical [我] 你 <我方境界> vs [敌] 凌霜教习 <敌方境界> (NO bare skill name!)
    const selfCard = screen.getByTestId('combat-self-line');
    const enemyCard = screen.getByTestId('combat-enemy-line');
    expect(selfCard.textContent).toContain(expectedRealm);
    expect(selfCard.textContent).not.toContain('清风剑法');
    expect(enemyCard.textContent).toContain('凌霜教习');

    // 2) Pure-text 7-tier injury precision: 679/680 -> 99% 略受微伤 (never 毫发无伤, zero bare % or bars), 53% amber 伤势不轻, specials keep 自定N合 / 免合
    expect(enemyCard.querySelectorAll('.vs-bar, .vs-fill, .vs-cap')).toHaveLength(0);
    expect(enemyCard.textContent).not.toContain('99%');
    expect(enemyCard.textContent).toContain('略受微伤');
    expect(enemyCard.textContent).not.toContain('毫发无伤');
    expect(selfCard.querySelector('.vs-r .span-accent')).toHaveTextContent('伤势不轻');
    const specialsText = screen.getByTestId('combat-specials-row').textContent ?? '';
    expect(specialsText).toContain('自定1合');
    expect(specialsText).toContain('免合');
    expect(specialsText).not.toContain('停1');

    // 3) Stunned + 5/0 FP -> 尚未修内 safely (0 bars), 定身 unified (0 停手), aria-disabled 吸气/逃跑 with 0 save writes
    const stunned = cloneState(store.getState().committedState!);
    stunned.player.maxfp = 0;
    stunned.player.fp = 5; // 5/0 -> 尚未修内!
    stunned.activeCombat!.playerStunRounds = 2;
    stunned.activeCombat!.playerStunFromTarget = true;
    act(() => {
      store.setState({ committedState: stunned });
    });
    expect(screen.getByTestId('combat-self-fp-text')).toHaveTextContent('内力 尚未修内');
    expect(screen.getByTestId('combat-self-line').querySelectorAll('.vs-bar, .vs-fill, .vs-cap')).toHaveLength(0);
    expect(screen.getByTestId('combat-self-status-badges').textContent).toContain('定身 2合 · 无法出招');
    expect(screen.getByTestId('combat-self-line').textContent).not.toContain('停手');
    // combat_help also uses 定身 (0 停手)
    fireEvent.click(screen.getByTestId('combat-help-btn'));
    expect(screen.getByTestId('combat-help-statuses').textContent).toContain('自身定身(2合)');
    expect(screen.getByTestId('combat-help-statuses').textContent).not.toContain('停手');
    fireEvent.click(screen.getByText('收起'));

    // 4) Disabled 吸气 & 逃跑 use aria-disabled="true" and show inline notice with 0 saveSlot writes
    const saveSpy = vi.spyOn(adapter, 'saveSlot');
    saveSpy.mockClear();
    const fleeBtn = screen.getByTestId('combat-flee-btn');
    const inhaleBtn = screen.getByTestId('combat-inhale-btn');
    expect(fleeBtn).toHaveAttribute('aria-disabled', 'true');
    expect(fleeBtn).not.toBeDisabled();
    expect(inhaleBtn).toHaveAttribute('aria-disabled', 'true');
    expect(inhaleBtn).not.toBeDisabled();
    fireEvent.click(fleeBtn);
    expect(saveSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('pure-text-scroll-stage').textContent).toContain('定身');

    // 5) hp <= 0 displays 已落败 (never 生机一线)
    const defeatedEnemy = cloneState(store.getState().committedState!);
    defeatedEnemy.activeCombat!.enemyHp = 0;
    act(() => {
      store.setState({ committedState: defeatedEnemy });
    });
    expect(screen.getByTestId('combat-enemy-line').textContent).toContain('已落败');
    expect(screen.getByTestId('combat-enemy-line').textContent).not.toContain('生机一线');

    // 6) Poison combat_turn border polarity via explicit actorSide (v1.1.4) + legacy fallback (P3-11)
    const enemyPoisonBlk: TextBlock = {
      id: 'poi_enemy',
      seq: 1,
      kind: 'combat_turn',
      actorSide: 'player',
      spans: [{ kind: 'parry', text: '黑风悍匪毒发' }, { kind: 'stamp', text: '毒发', meta: { severity: 'danger' } }],
    };
    const playerPoisonBlk: TextBlock = {
      id: 'poi_player',
      seq: 2,
      kind: 'combat_turn',
      actorSide: 'enemy',
      spans: [{ kind: 'damage', text: '你毒发气血再损一分' }, { kind: 'stamp', text: '毒发', meta: { severity: 'danger' } }],
    };
    const legacyPlayerPoisonBlk: TextBlock = {
      id: 'poi_legacy',
      seq: 3,
      kind: 'combat_turn',
      spans: [{ kind: 'damage', text: '└ 毒素发作：【你】毒发' }],
    };
    const vEnemy = render(renderTextBlock(enemyPoisonBlk, false, false, false, true, loaded, () => {}));
    expect(vEnemy.container.firstElementChild?.className).toContain('ct-s');
    expect(vEnemy.container.firstElementChild?.className).not.toContain('ct-e');
    vEnemy.unmount();
    const vPlayer = render(renderTextBlock(playerPoisonBlk, false, false, false, true, loaded, () => {}));
    expect(vPlayer.container.firstElementChild?.className).toContain('ct-e');
    vPlayer.unmount();
    const vLegacy = render(renderTextBlock(legacyPlayerPoisonBlk, false, false, false, true, loaded, () => {}));
    expect(vLegacy.container.firstElementChild?.className).toContain('ct-e');
    vLegacy.unmount();

    store.getState().disposeTimers();
    await adapter.close();
  });
});

describe('v1.1.0 Wave 2 Pillar 4: Continuous Spar (连磋) full lifecycle & safety stops', () => {
  it('runs a real 3-bout continuous spar to completion with exact zero-idle exp/pot accounting, and stops cleanly on mid-combat stop, between-bout stop, teacher graduation, and background hide', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_767_500_000_000);
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v110_p4_spar_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈舟',
      gender: 0,
      innate: { str: 24, agi: 22, int: 20, bon: 14 },
      seed: 11005,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 8000;
    st.player.potential = 200;
    st.player.maxfp = 600;
    st.player.fp = 600;
    st.player.skills = {
      basic_sword: { level: 30, progress: 0 },
      basic_dodge: { level: 25, progress: 0 },
      basic_parry: { level: 25, progress: 0 },
      basic_force: { level: 25, progress: 0 },
      skill_qingfeng_sword: { level: 25, progress: 0 },
      skill_guiyuan_force: { level: 20, progress: 0 },
    };
    st.player.equippedSkills = {
      unarmed: null,
      weapon: 'skill_qingfeng_sword',
      dodge: null,
      force: 'skill_guiyuan_force',
      parry: 'skill_qingfeng_sword',
      magic: null,
    };
    st.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    st.player.equippedGear.weapon = 'item_long_sword';
    syncPlayerDerivedCaps(st, reg);
    st.player.hp = st.player.maxhp = st.player.fullHp;
    await importState(store, adapter, reg, st);
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    render(<App store={store} />);

    // 1) Open 周教头 drawer -> 连磋 toggle expands 3/5/10/20场 without altering 切磋
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    const sparOrig = screen.getAllByTestId('npc-action-START_COMBAT').find((b) => b.textContent === '切磋');
    expect(sparOrig).toBeDefined();
    const toggleBtn = screen.getByTestId('npc-continuous-spar-toggle');
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('npc-continuous-spar-picker')).toBeInTheDocument();
    expect(screen.getByTestId('npc-spar-count-3')).toHaveTextContent('3场');
    expect(screen.getByTestId('npc-spar-count-5')).toHaveTextContent('5场');
    expect(screen.getByTestId('npc-spar-count-10')).toHaveTextContent('10场');
    expect(screen.getByTestId('npc-spar-count-20')).toHaveTextContent('20场');

    // 2) Start 3-bout continuous spar -> runs 3 full bouts with bottom tabs hidden between bouts
    const expBefore = store.getState().committedState!.player.exp;
    const potBefore = store.getState().committedState!.player.potential;
    fireEvent.click(screen.getByTestId('npc-spar-count-3'));
    expect(store.getState().sparRun).not.toBeNull();
    expect(screen.getByTestId('combat-header-title').textContent).toContain('连磋1/3');
    expect(screen.getByTestId('combat-stop-spar-btn')).toHaveTextContent('停止连磋');
    expect(screen.queryByTestId('bottom-tab-nav')).not.toBeInTheDocument();

    let sawBetweenBar = false;
    for (let i = 0; i < 120 && store.getState().sparRun !== null; i += 1) {
      if (screen.queryByTestId('combat-spar-between-bar')) {
        sawBetweenBar = true;
        expect(screen.queryByTestId('bottom-tab-nav')).not.toBeInTheDocument();
      }
      act(() => {
        vi.advanceTimersByTime(230);
      });
    }
    expect(sawBetweenBar).toBe(true);
    expect(store.getState().sparRun).toBeNull();
    expect(store.getState().committedState!.activeCombat).toBeNull();
    expect(screen.getByTestId('bottom-tab-nav')).toBeInTheDocument();

    const expGain = store.getState().committedState!.player.exp - expBefore;
    const potGain = store.getState().committedState!.player.potential - potBefore;
    const stageText = screen.getByTestId('pure-text-scroll-stage').textContent ?? '';
    expect(stageText).toContain('连磋完成（周教头）：已完成 3/3 场');
    expect(stageText).toContain(`经验+${formatCompactNumber(expGain)}`);
    expect(stageText).toContain(`潜能+${formatCompactNumber(potGain)}`);

    // 3) Mid-combat manual stop -> cancels sparRun & autoCombatActive immediately, hands back manual controls
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    fireEvent.click(screen.getByTestId('npc-continuous-spar-toggle'));
    fireEvent.click(screen.getByTestId('npc-spar-count-5'));
    expect(store.getState().sparRun).not.toBeNull();
    fireEvent.click(screen.getByTestId('combat-stop-spar-btn'));
    expect(store.getState().sparRun).toBeNull();
    expect(store.getState().autoCombatActive).toBe(false);
    expect(screen.getByTestId('combat-attack-btn')).toBeInTheDocument();
    expect(screen.getByTestId('pure-text-scroll-stage').textContent).toContain('已停止连磋');
    fireEvent.click(screen.getByTestId('combat-flee-btn'));
    expect(store.getState().committedState!.activeCombat).toBeNull();

    // 4) Mid-bout 2 background hide (visibilitychange -> hidden) stops cleanly AND preserves cumulative bout-1 stats (#866 P1-2)
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    fireEvent.click(screen.getByTestId('npc-continuous-spar-toggle'));
    fireEvent.click(screen.getByTestId('npc-spar-count-5'));
    for (let i = 0; i < 40 && store.getState().committedState!.activeCombat !== null; i += 1) {
      act(() => {
        vi.advanceTimersByTime(230);
      });
    }
    expect(store.getState().sparRun?.done).toBe(1);
    expect(screen.getByTestId('combat-spar-between-bar')).toBeInTheDocument();
    // Advance into bout 2 active combat, then hide page
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(store.getState().committedState!.activeCombat).not.toBeNull();
    expect(store.getState().sparRun?.current).toBe(2);
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(store.getState().sparRun).toBeNull();
    expect(store.getState().autoCombatActive).toBe(false);
    const hideStage = screen.getByTestId('pure-text-scroll-stage').textContent ?? '';
    expect(hideStage).toContain('连磋已停止（后台暂停）');
    expect(hideStage).toContain('已完成 1/5 场');
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    fireEvent.click(screen.getByTestId('combat-flee-btn'));
    expect(store.getState().committedState!.activeCombat).toBeNull();

    // 5) First spar win over current teacher sets flag_grad_cur and IMMEDIATELY auto-stops continuous spar!
    const stGrad = cloneState(store.getState().committedState!);
    stGrad.currentNodeId = 'anping_wuguan';
    stGrad.player.teacherId = 'npc_wu_instructor';
    delete stGrad.flags['flag_grad_cur'];
    stGrad.player.exp = 300_000;
    stGrad.player.skills['basic_sword'] = { level: 120, progress: 0 };
    stGrad.player.skills['basic_dodge'] = { level: 120, progress: 0 };
    stGrad.player.skills['basic_parry'] = { level: 120, progress: 0 };
    stGrad.player.skills['basic_force'] = { level: 120, progress: 0 };
    stGrad.player.skills['skill_qingfeng_sword'] = { level: 120, progress: 0 };
    stGrad.player.skills['skill_guiyuan_force'] = { level: 100, progress: 0 };
    stGrad.player.maxfp = 1200;
    stGrad.player.fp = 1200;
    syncPlayerDerivedCaps(stGrad, reg);
    stGrad.player.hp = stGrad.player.maxhp = stGrad.player.fullHp;
    await importState(store, adapter, reg, stGrad);
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    fireEvent.click(screen.getByTestId('npc-continuous-spar-toggle'));
    fireEvent.click(screen.getByTestId('npc-spar-count-10'));
    for (let i = 0; i < 60 && store.getState().sparRun !== null; i += 1) {
      act(() => {
        vi.advanceTimersByTime(230);
      });
    }
    expect(store.getState().sparRun).toBeNull();
    expect(store.getState().committedState!.flags['flag_grad_cur']).toBe(true);
    const gradStage = screen.getByTestId('pure-text-scroll-stage').textContent ?? '';
    expect(gradStage).toContain('连磋自动停止（已切磋胜师出师！）');
    expect(gradStage).toContain('已完成 1/10 场');
    expect(gradStage).toContain('【出师印证】');

    store.getState().disposeTimers();
    nowSpy.mockRestore();
    vi.useRealTimers();
    await adapter.close();
  }, 20_000);
});

describe('v1.1.0 #866 P0/P1 regressions: IDB resilience, future_locked backup guard, prefs flush, slot mutex, abnormal saves, reviewing & rest fpPlus', () => {
  it('completes boot() even when IDB listSlots throws (P0-1) and flushes debounced prefs on flushPendingSaveNow (P0-3)', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v110_866_p01_${Date.now()}`);
    const listSpy = vi.spyOn(adapter, 'listSlots').mockRejectedValueOnce(new Error('IDB blocked'));
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    expect(store.getState().booted).toBe(true);
    expect(store.getState().noticeBanner).toContain('本地存档不可用');
    listSpy.mockRestore();

    const savePrefSpy = vi.spyOn(adapter, 'savePreferences');
    store.getState().updatePreferences({ theme: 'night' }, { debounceSave: true });
    expect(savePrefSpy).not.toHaveBeenCalled();
    await store.getState().flushPendingSaveNow();
    expect(savePrefSpy).toHaveBeenCalledWith(expect.objectContaining({ theme: 'night' }));

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('protects future_locked backup even when primary slot is corrupt (P0-2) and renders abnormal-only saves on create screen (P1-1)', async () => {
    const reg = loadRegistry();
    const dbName = `test_v110_866_p02_${Date.now()}`;
    const adapter = new WebPlatformAdapter(dbName);
    await adapter.initEnv();
    await adapter.listSlots(reg);

    // Seed slot_1 with corrupt primary + schema_version=99 backup directly in IDB
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(['slots', 'slots_bak'], 'readwrite');
        tx.objectStore('slots').put('{corrupt_json', 'slot_1');
        tx.objectStore('slots_bak').put(JSON.stringify({ schema_version: 99, state: {} }), 'slot_1');
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });

    const loaded = await adapter.loadSlot('slot_1');
    expect(loaded.status).toBe('error');
    if (loaded.status === 'error') {
      expect(loaded.error.code).toBe('UNSUPPORTED_FUTURE_VERSION');
    }

    const dummy = createNewGame({ name: '测试', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 99 }, reg);
    await expect(adapter.saveSlot('slot_1', dummy, { contentHash: reg.contentHash })).rejects.toBeInstanceOf(
      FutureVersionProtectedError,
    );
    await expect(adapter.deleteSlot('slot_1')).rejects.toBeInstanceOf(FutureVersionProtectedError);

    // P1-1: Single abnormal save (0 valid saves) MUST still be shown on CharacterCreateView
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    render(<App store={store} />);
    const abnormalCard = screen.getByTestId('entry-abnormal-saves');
    expect(abnormalCard.textContent).toContain('档位2');
    expect(abnormalCard.textContent).toContain('高于当前游戏');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('prevents concurrent startNewGame ghost cloning (P0-4), auto-clears isReviewing on shrink (P1-3), and hides/snaps rest fpPlus (P1-6)', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v110_866_p04_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    // P0-4: Concurrent startNewGame second call rejected by slotOpBusy
    const opts = { name: '孤鸿', gender: 0 as const, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11009 };
    const [r1, r2] = await Promise.all([store.getState().startNewGame(opts), store.getState().startNewGame(opts)]);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(false);

    // P1-3: PureTextScrollStage auto-clears isReviewing when content shrinks to fit visible viewport (clientHeight > 0)
    const onSetReviewing = vi.fn();
    const st = store.getState().committedState!;
    const makeStageProps = (isReviewing: boolean) => ({
      blocks: store.getState().blocks,
      beatProgress: {},
      isReviewing,
      isPlayingBeats: false,
      isCombatDisplayActive: false,
      hidden: false,
      committedState: st,
      registry: reg,
      prefs: store.getState().prefs,
      postRep: null,
      onSetReviewing,
      onDispatchCommand: () => {},
      onFastForwardBeats: () => {},
      onOpenReplay: () => {},
    });
    const stageView = render(<PureTextScrollStage {...makeStageProps(false)} />);
    const stageEl = stageView.getByTestId('pure-text-scroll-stage');
    Object.defineProperty(stageEl, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(stageEl, 'scrollHeight', { value: 120, configurable: true });
    Object.defineProperty(stageEl, 'scrollTop', { value: 0, configurable: true });
    stageView.rerender(<PureTextScrollStage {...makeStageProps(true)} />);
    expect(onSetReviewing).toHaveBeenCalledWith(false);
    stageView.unmount();

    // P1-6: Rest drawer hides rest-fp-plus-section when maxFp === 0, and snaps fpPlus=15 when maxFp=20
    const stZero = cloneState(st);
    stZero.player.maxfp = 200;
    stZero.player.fp = 200;
    stZero.player.skills = {};
    stZero.player.equippedSkills.force = null;
    await importState(store, adapter, reg, stZero);
    const appView = render(<App store={store} />);
    fireEvent.click(screen.getByTestId('quick-cultivate-btn'));
    expect(screen.queryByTestId('rest-fp-plus-section')).not.toBeInTheDocument();

    const stSnap = cloneState(store.getState().committedState!);
    stSnap.player.maxfp = 200;
    stSnap.player.fp = 200;
    stSnap.player.skills = { basic_force: { level: 80, progress: 0 } }; // eff = floor(80/2) = 40 -> maxFp = 20
    stSnap.player.fpPlus = 15; // Not in [0, 6, 13, 20] -> snaps to +15!
    await importState(store, adapter, reg, stSnap);
    fireEvent.click(screen.getByTestId('quick-cultivate-btn'));
    const restSec = screen.getByTestId('rest-fp-plus-section');
    expect(within(restSec).getByTestId('rest-fp-plus-15')).toHaveClass('is-active');
    appView.unmount();

    store.getState().disposeTimers();
    await adapter.close();
  });
});

describe('v1.1.0 R1 Cross-CR regressions (TEST-GAP-01..06 + ADV-W2-P0-01/02 + W2-ENG-P1-01/02)', () => {
  it('TEST-GAP-01: self-heals IDB closed connection in runTx & renders visible DOM save-error warning in playing mode and overlay (ADV-W2-P0-01 / W2-ENG-P1-02)', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v110_gap01_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '清风',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11101,
    });

    // 1) Simulate WebKit silent closed IDB handle: first db.transaction throws InvalidStateError -> runTx clears cache, reopens, and succeeds on the SAME write!
    const origTx = IDBDatabase.prototype.transaction;
    let tripped = false;
    const txSpy = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, ...args) {
      if (!tripped) {
        tripped = true;
        throw new DOMException('Connection is closing', 'InvalidStateError');
      }
      return origTx.apply(this, args as [string | Iterable<string>, IDBTransactionMode?]);
    });
    const st = store.getState().committedState!;
    const savedJson = await adapter.saveSlot('auto', st, { contentHash: reg.contentHash });
    expect(typeof savedJson).toBe('string');
    expect(tripped).toBe(true);
    txSpy.mockRestore();

    // 2) Playing-mode saveSlot failure renders visible warning in scroll stage AND persists in overlay-feedback-banner when opening settings!
    const view = render(<App store={store} />);
    const failSpy = vi.spyOn(adapter, 'saveSlot').mockRejectedValueOnce(new Error('QuotaExceededError'));
    act(() => {
      store.getState().dispatchCommand({ type: 'LOOK' });
    });
    await act(async () => {
      await store.getState().flushPendingSaveNow();
    });
    expect(screen.getByTestId('pure-text-scroll-stage').textContent).toContain('本地存档写入失败，建议导出存档码备份。');
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-settings'));
    expect(screen.getByTestId('overlay-feedback-banner').textContent).toContain('本地存档写入失败，建议导出存档码备份。');
    failSpy.mockRestore();

    // Subsequent successful write auto-clears noticeBanner
    fireEvent.click(screen.getByTestId('close-overlay-btn'));
    act(() => {
      store.getState().dispatchCommand({ type: 'LOOK' });
    });
    await act(async () => {
      await store.getState().flushPendingSaveNow();
    });
    expect(store.getState().noticeBanner).toBeNull();

    view.unmount();
    store.getState().disposeTimers();
    await adapter.close();
  });

  it('TEST-GAP-02: visibilitychange(hidden) flushes debounced SET_FP_PLUS & prefs, abortIfStaleTab discards stale debounce instead of overwriting newer tab save, and deleteSlot(active) never resurrects (ADV-W2-P0-02)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v110_gap02_${Date.now()}`);
    const metaKey = adapter.metaStorageKey;
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '断水流',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11102,
    });
    const stInit = cloneState(store.getState().committedState!);
    stInit.player.maxfp = 200;
    stInit.player.fp = 200;
    stInit.player.skills['basic_force'] = { level: 60, progress: 0 };
    await importState(store, adapter, reg, stInit);

    const view = render(<App store={store} />);
    const saveSlotSpy = vi.spyOn(adapter, 'saveSlot');
    const savePrefSpy = vi.spyOn(adapter, 'savePreferences');
    saveSlotSpy.mockClear();
    savePrefSpy.mockClear();

    // 1) Debounced SET_FP_PLUS + debounced prefs flushed immediately on visibilitychange(hidden)
    act(() => {
      store.getState().dispatchCommand({ type: 'SET_FP_PLUS', value: 10 }, { debounceSave: true });
      store.getState().updatePreferences({ theme: 'terminal' }, { debounceSave: true });
    });
    expect(saveSlotSpy).not.toHaveBeenCalled();
    expect(savePrefSpy).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(saveSlotSpy).toHaveBeenCalledTimes(1);
    expect(savePrefSpy).toHaveBeenCalledWith(expect.objectContaining({ theme: 'terminal' }));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    await act(async () => {
      await store.getState().flushPendingSaveNow();
    });

    // 2) ADV-W2-P0-02: Tab A holds pendingDebouncedSave (low seq) while Tab B writes gold=9999 (seq+20) -> abortIfStaleTab MUST NOT overwrite Tab B!
    act(() => {
      store.getState().dispatchCommand({ type: 'SET_FP_PLUS', value: 5 }, { debounceSave: true });
    });
    const newer = cloneState(store.getState().committedState!);
    newer.eventSeq += 20;
    newer.player.gold = 9999;
    await adapter.saveSlot('auto', newer, { contentHash: reg.contentHash });
    localStorage.setItem(
      metaKey,
      JSON.stringify({ eventSeq: newer.eventSeq, lastTickWallMs: Date.now(), maxSeenWallMs: Date.now(), carry: [0, 0, 0], tabId: 'tab_other' }),
    );
    vi.useRealTimers();
    act(() => {
      store.getState().dispatchCommand({ type: 'LOOK' });
    });
    await waitFor(() => {
      expect(store.getState().committedState!.player.gold).toBe(9999);
    });
    await act(async () => {
      await store.getState().flushPendingSaveNow();
    });
    const onDisk = await adapter.loadSlot('auto');
    expect(onDisk.status).toBe('ok');
    if (onDisk.status === 'ok') {
      expect(onDisk.envelope.state.player.gold).toBe(9999);
    }

    // 3) deleteSlot(activeSlot) synchronously detaches so concurrent settleIdleNow cannot resurrect deleted slot
    const delPromise = store.getState().deleteSlot('auto');
    store.getState().settleIdleNow(Date.now() + 120_000);
    const delRes = await delPromise;
    expect(delRes.ok).toBe(true);
    expect(store.getState().screen).toBe('create');
    expect((await adapter.loadSlot('auto')).status).toBe('empty');

    view.unmount();
    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });

  it('TEST-GAP-03 & W2-ENG-P1-01: continuous spar under default beat speed, between-bout stop, MOVE stop preserving stats, 0-arg stopAutoCombat, and round-1 KO turn visibility', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_767_500_000_000);
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v110_gap03_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '叶知秋',
      gender: 0,
      innate: { str: 22, agi: 22, int: 20, bon: 16 },
      seed: 11103,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 8000;
    st.player.maxfp = 600;
    st.player.fp = 600;
    st.player.skills = {
      basic_sword: { level: 30, progress: 0 },
      basic_dodge: { level: 25, progress: 0 },
      basic_parry: { level: 25, progress: 0 },
      basic_force: { level: 25, progress: 0 },
      skill_qingfeng_sword: { level: 25, progress: 0 },
      skill_guiyuan_force: { level: 20, progress: 0 },
    };
    st.player.equippedSkills = {
      unarmed: null,
      weapon: 'skill_qingfeng_sword',
      dodge: null,
      force: 'skill_guiyuan_force',
      parry: 'skill_qingfeng_sword',
      magic: null,
    };
    st.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    st.player.equippedGear.weapon = 'item_long_sword';
    syncPlayerDerivedCaps(st, reg);
    st.player.hp = st.player.maxhp = st.player.fullHp;
    await importState(store, adapter, reg, st);
    // Keep DEFAULT combatSpeed: 'beat'!
    expect(store.getState().prefs.combatSpeed).toBe('beat');

    const view = render(<App store={store} />);

    // 1) Default 'beat' speed: verify finishing deck -> between-bout bar -> click 停止连磋 on between-bout bar (spec §5.7 #4)
    act(() => {
      store.getState().startContinuousSpar('npc_wu_instructor', 3);
    });
    let sawFinishingDeck = false;
    for (let i = 0; i < 600 && !screen.queryByTestId('combat-spar-between-bar'); i += 1) {
      if (screen.queryByTestId('combat-finishing-deck')) sawFinishingDeck = true;
      act(() => {
        vi.advanceTimersByTime(100);
      });
    }
    expect(sawFinishingDeck).toBe(true);
    expect(screen.getByTestId('combat-spar-between-bar')).toBeInTheDocument();
    expect(store.getState().sparRun?.done).toBe(1);
    fireEvent.click(screen.getByTestId('combat-stop-spar-btn'));
    expect(store.getState().sparRun).toBeNull();
    expect(screen.getByTestId('pure-text-scroll-stage').textContent).toContain('连磋已停止（手动停止）：已完成 1/3 场');

    // 2) Between-bout MOVE preserves cumulative spar stats across room transition (ADV-W2-P1-03)
    store.getState().updatePreferences({ combatSpeed: 'instant' });
    act(() => {
      store.getState().startContinuousSpar('npc_wu_instructor', 3);
    });
    for (let i = 0; i < 40 && !screen.queryByTestId('combat-spar-between-bar'); i += 1) {
      act(() => {
        vi.advanceTimersByTime(230);
      });
    }
    expect(store.getState().sparRun?.done).toBe(1);
    act(() => {
      store.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_west', dir: 'west' });
    });
    expect(store.getState().sparRun).toBeNull();
    expect(store.getState().committedState!.currentNodeId).toBe('anping_west');
    expect(screen.getByTestId('pure-text-scroll-stage').textContent).toContain('连磋已停止（手动接管）：已完成 1/3 场');

    // 3) 0-arg stopAutoCombat() during active spar cleanly clears sparRun (no zombie sparRun)
    act(() => {
      store.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_wuguan', dir: 'east' });
      store.getState().startContinuousSpar('npc_wu_instructor', 5);
    });
    expect(store.getState().sparRun).not.toBeNull();
    act(() => {
      store.getState().stopAutoCombat();
    });
    expect(store.getState().sparRun).toBeNull();
    expect(store.getState().autoCombatActive).toBe(false);
    if (store.getState().committedState!.activeCombat) {
      act(() => {
        store.getState().dispatchCommand({ type: 'COMBAT_FLEE' });
      });
    }

    // 4) W2-ENG-P1-01: Round-1 enemy-first KO in instant mode preserves combat_turn block on stage
    const stWeak = cloneState(store.getState().committedState!);
    stWeak.currentNodeId = 'hanmei_garden';
    stWeak.player.skills = {};
    stWeak.player.equippedSkills = { unarmed: null, weapon: null, dodge: null, force: null, parry: null, magic: null };
    stWeak.player.maxfp = 0;
    stWeak.player.fp = 0;
    stWeak.player.hp = 1;
    stWeak.player.maxhp = 100;
    stWeak.player.fullHp = 100;
    await importState(store, adapter, reg, stWeak);
    let hitR1Ko = false;
    for (let seed = 1; seed <= 20 && !hitR1Ko; seed += 1) {
      const loadedWeak = cloneState(store.getState().committedState!);
      loadedWeak.activeCombat = null;
      loadedWeak.rngState = createRngState(seed);
      loadedWeak.player.hp = 1;
      store.setState({ committedState: loadedWeak });
      act(() => {
        store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_p2_lingxue_lingshuang', mode: 'spar' });
      });
      if (store.getState().committedState!.activeCombat === null) hitR1Ko = true;
    }
    expect(hitR1Ko).toBe(true);
    expect(store.getState().blocks.some((b) => b.kind === 'combat_turn')).toBe(true);

    view.unmount();
    store.getState().disposeTimers();
    nowSpy.mockRestore();
    vi.useRealTimers();
    await adapter.close();
  }, 20_000);

  it('TEST-GAP-04/05/06: #861 all 3 branches + off-room fallback, knowledge 2nd-line full reason, beat pMeta/pFrame & bounty replay, >14c nowrap, >2MB import guard, real popstate & scrollTop restore', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v110_gap456_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '慕容雪',
      gender: 1,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11104,
    });

    // 1) TEST-GAP-04: #861 canPractice + !canPractice branches with teacher present, plus off-room fallback & knowledge long reason
    const stLing = cloneState(store.getState().committedState!);
    stLing.currentNodeId = 'hanmei_garden';
    stLing.player.sectId = 'sect_lingxue';
    stLing.player.teacherId = 'npc_p2_lingxue_lingshuang';
    stLing.player.exp = 600_000;
    stLing.player.potential = 4000;
    stLing.player.maxfp = 1200;
    stLing.player.fp = 1200;
    stLing.player.skills['basic_sword'] = { level: 80, progress: 0 };
    stLing.player.skills['skill_lingxue_chuxue_sword'] = { level: 60, progress: 0 };
    stLing.player.skills['skill_huajian_zhuyan_art'] = { level: 40, progress: 0 };
    stLing.player.equippedSkills.weapon = 'skill_lingxue_chuxue_sword';
    stLing.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    stLing.player.equippedGear.weapon = 'item_long_sword';
    syncPlayerDerivedCaps(stLing, reg);
    stLing.player.hp = stLing.player.maxhp = stLing.player.fullHp;
    await importState(store, adapter, reg, stLing);

    const view = render(<App store={store} />);
    fireEvent.click(screen.getByTestId('tab-skills'));
    // Branch B: canPractice === true AND teacher in room -> BOTH 免费自练 AND 请教!
    expect(screen.getByTestId('practice-skill-skill_lingxue_chuxue_sword')).toBeInTheDocument();
    expect(screen.getByTestId('inline-learn-skill_lingxue_chuxue_sword')).toBeInTheDocument();
    // Knowledge long reason moves to 2nd line with NO '…' truncation (PM-W2-P2-01)
    const zhuyanRow = screen.getByTestId('knowledge-skill-row-skill_huajian_zhuyan_art');
    expect(zhuyanRow.textContent).toContain('花间阁');
    expect(zhuyanRow.textContent).not.toContain('…');

    // Branch C: !canPractice (unequip sword) AND teacher in room -> 耗潜能练 AND 请教!
    act(() => {
      store.getState().dispatchCommand({ type: 'EQUIP_ITEM', itemId: 'item_long_sword' });
    });
    expect(screen.getByTestId('practice-reason-skill_lingxue_chuxue_sword')).toBeInTheDocument();
    expect(screen.getByTestId('study-pot-skill-skill_lingxue_chuxue_sword')).toBeInTheDocument();
    expect(screen.getByTestId('inline-learn-skill_lingxue_chuxue_sword')).toBeInTheDocument();

    // Branch D (ADV-W2-P1-04): 已追平 + off-room (!canLearn) -> shows 自练：已追平... · 请教：找寒梅雪庭·凌霜教习
    const stOff = cloneState(store.getState().committedState!);
    stOff.currentNodeId = 'anping_home';
    stOff.player.skills['skill_lingxue_chuxue_sword'] = { level: 85, progress: 0 };
    await importState(store, adapter, reg, stOff);
    fireEvent.click(screen.getByTestId('tab-skills'));
    const offBlk = screen.getByTestId('skill-hard-blocked-skill_lingxue_chuxue_sword').textContent ?? '';
    expect(offBlk).toContain('自练：已追平【基本剑法】（80级）');
    expect(offBlk).toContain('请教：找寒梅雪庭·凌霜教习');

    // 2) TEST-GAP-06③: Real PopStateEvent('popstate') returns more sub-tab -> more -> closed
    await new Promise((r) => setTimeout(r, 15));
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-map'));
    expect(screen.getByTestId('overlay-sheet-map')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByTestId('overlay-sheet-more')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.queryByTestId('overlay-sheet-more')).not.toBeInTheDocument();

    // 3) TEST-GAP-06②: >2MB JSON file rejected by Wxm1ImportBox with value reset
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-settings'));
    fireEvent.click(screen.getByTestId('toggle-import-panel-btn'));
    const fileInput = screen.getByTestId('import-json-input') as HTMLInputElement;
    const hugeFile = new File(['x'], 'huge.json', { type: 'application/json' });
    Object.defineProperty(hugeFile, 'size', { value: 3 * 1024 * 1024 });
    const textSpy = vi.fn(async () => '{}');
    Object.defineProperty(hugeFile, 'text', { value: textSpy });
    fireEvent.change(fileInput, { target: { files: [hugeFile] } });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(textSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('overlay-feedback-banner').textContent).toContain('无法读取');
    expect(fileInput.value).toBe('');
    fireEvent.click(screen.getByTestId('close-overlay-btn'));

    // 4) TEST-GAP-05: Dynamic bounty enemy replay title (P3-10), pMeta.enemyRealm + combat_help reading pFrame (P3-07), and non-multi-beat frameSnapshot (P3-06)
    const stBounty = cloneState(store.getState().committedState!);
    stBounty.currentNodeId = 'anping_yamen';
    stBounty.player.exp = 50_000;
    stBounty.player.morals = 180;
    stBounty.player.maxfp = 400;
    stBounty.player.fp = 400;
    stBounty.player.skills['basic_force'] = { level: 50, progress: 0 };
    stBounty.player.skills['skill_guiyuan_force'] = { level: 50, progress: 0 };
    stBounty.player.equippedSkills.force = 'skill_guiyuan_force';
    syncPlayerDerivedCaps(stBounty, reg);
    stBounty.player.hp = Math.max(10, Math.floor(stBounty.player.fullHp * 0.6));
    await importState(store, adapter, reg, stBounty);
    act(() => {
      store.getState().dispatchCommand({ type: 'ACCEPT_BOUNTY', npcId: 'npc_anping_chen_butou' });
    });
    const activeB = store.getState().committedState!.activeBounty!;
    const stFightB = cloneState(store.getState().committedState!);
    stFightB.currentNodeId = activeB.targetNodeId;
    await importState(store, adapter, reg, stFightB);
    store.getState().updatePreferences({ combatSpeed: 'beat' });
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: activeB.enemyId, mode: 'duel' });
    });
    // Trigger balanced inhale (1-beat block + enemy multi-beat counter) -> verifies non-multi-beat frameSnapshot & pMeta.enemyRealm & combat_help pFrame!
    if (store.getState().committedState!.activeCombat?.phase === 'active') {
      const beforeInhale = cloneState(store.getState().committedState!);
      beforeInhale.player.hp = Math.max(10, beforeInhale.player.maxhp - 40);
      store.setState({ committedState: beforeInhale });
      act(() => {
        store.getState().dispatchCommand({ type: 'COMBAT_INHALE' });
      });
      if (store.getState().isPlayingBeats) {
        expect(store.getState().pMeta?.enemyRealm.length).toBeGreaterThan(0);
        // pFrame was updated synchronously on stepBeat #1 (non-multi-beat inhale frameSnapshot!)
        expect(store.getState().pFrame).not.toBeNull();
        // Inject a distinctive pFrame status label to prove combat_help reads pFrame while playing beats (P3-07)
        act(() => {
          store.setState({
            pFrame: { ...store.getState().pFrame!, activeStatusLabels: ['自身凝神(2合)'] },
          });
        });
        fireEvent.click(screen.getByTestId('combat-help-btn'));
        expect(screen.getByTestId('combat-help-statuses').textContent).toContain('自身凝神(2合)');
        fireEvent.click(screen.getByText('收起'));
      }
    }
    act(() => {
      store.getState().openReplay();
    });
    expect(screen.getByTestId('overlay-sheet-replay').textContent).toContain(`对阵${activeB.targetName}`);

    // 5) v1.1.4 beats layout renders .ct-hd and .span-stamp cleanly without legacy .nowrap bracket splits
    const beatBlk: TextBlock = {
      id: 'beat_prose',
      seq: 1,
      kind: 'combat_turn',
      actorSide: 'player',
      spans: [],
      beats: [
        { beatKind: 'opening', spans: [{ kind: 'plain', text: '你 · 清风剑诀' }] },
        { beatKind: 'exchange', spans: [{ kind: 'plain', text: '长剑疾刺而出。' }] },
        { beatKind: 'impact', spans: [{ kind: 'parry', text: '尽数落空' }, { kind: 'stamp', text: '自滞一合', meta: { severity: 'warn' } }] },
      ],
    };
    const subView = render(renderTextBlock(beatBlk, false, false, false, true, stFightB, () => {}));
    expect(subView.container.querySelector('.ct-hd')).toHaveTextContent('你 · 清风剑诀');
    expect(subView.container.querySelector('.span-stamp.is-w')).toHaveTextContent('自滞一合');
    expect(subView.container.querySelectorAll('.nowrap')).toHaveLength(0);
    subView.unmount();

    // 6) TEST-GAP-06④ (ADV-W2-P1-05): PureTextScrollStage restores scrollTop when hidden false -> true -> false in review mode
    const makeProps = (hidden: boolean, isReviewing: boolean) => ({
      blocks: store.getState().blocks,
      beatProgress: {},
      isReviewing,
      isPlayingBeats: false,
      isCombatDisplayActive: false,
      hidden,
      committedState: store.getState().committedState!,
      registry: reg,
      prefs: store.getState().prefs,
      postRep: null,
      onSetReviewing: () => {},
      onDispatchCommand: () => {},
      onFastForwardBeats: () => {},
      onOpenReplay: () => {},
    });
    const revView = render(<PureTextScrollStage {...makeProps(false, true)} />);
    const stEl = within(revView.container).getByTestId('pure-text-scroll-stage');
    Object.defineProperty(stEl, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(stEl, 'scrollHeight', { value: 1400, configurable: true });
    stEl.scrollTop = 300;
    fireEvent.scroll(stEl);
    revView.rerender(<PureTextScrollStage {...makeProps(true, true)} />);
    stEl.scrollTop = 0; // Browser resets scrollTop on display: none
    revView.rerender(<PureTextScrollStage {...makeProps(false, true)} />);
    expect(stEl.scrollTop).toBe(300);
    revView.unmount();

    // 7) Login screen guide responds to real PopStateEvent('popstate')
    await act(async () => {
      await store.getState().returnToCreateScreen();
    });
    await new Promise((r) => setTimeout(r, 15));
    fireEvent.click(screen.getByTestId('entry-guide-btn'));
    expect(screen.getByTestId('help-guide-body')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.queryByTestId('help-guide-body')).not.toBeInTheDocument();

    view.unmount();
    store.getState().disposeTimers();
    await adapter.close();
  });
});
