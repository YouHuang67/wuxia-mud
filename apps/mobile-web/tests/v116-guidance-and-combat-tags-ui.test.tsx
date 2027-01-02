import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import {
  cloneState,
  derivePlayerStats,
  getInjuryText,
  syncPlayerDerivedCaps,
  type GameState,
} from '@wuxia/engine';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import {
  createGameStore,
  getEnemyExternalInjury,
  mergePt,
  uiCopy,
  ZERO_PT,
} from '../src/store/gameStore.js';
import { collectCombatStatusItems } from '../src/ui/PureTextStatusHeader.js';
import { renderTextBlock } from '../src/ui/TextBlockView.js';

const WUXIA_WORLD_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/wuxia-world.bundle.json',
);
const ANPING_DEMO_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/anping-demo.bundle.json',
);

function loadRegistry(bundlePath = WUXIA_WORLD_BUNDLE_PATH): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(bundlePath, 'utf8')) as ContentBundle;
  return createContentRegistry(raw);
}

async function importState(
  store: ReturnType<typeof createGameStore>,
  adapter: WebPlatformAdapter,
  reg: ContentRegistry,
  st: GameState,
): Promise<void> {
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

describe('v1.1.6 Wave 2: Step 0 slimming, Pillar 1 UX loops, Pillar 2 BFS map guidance, and Pillar 3 two-layer combat tags', () => {
  it('Step 0: reads world_copy.ui[0..12] on wuxia-world, preserves safe fallbacks on anping-demo, deduplicates getInjuryText, and drops dead └ 你 branch', () => {
    const worldReg = loadRegistry(WUXIA_WORLD_BUNDLE_PATH);
    const demoReg = loadRegistry(ANPING_DEMO_BUNDLE_PATH);

    expect(worldReg.bundle.world_copy?.ui).toHaveLength(13);
    expect(demoReg.bundle.world_copy).toBeUndefined();
    expect(uiCopy(worldReg, 8, '身负内伤，请先疗伤')).toBe('身负内伤：吃金创药、客栈休息或运功疗伤。');
    expect(uiCopy(demoReg, 8, '身负内伤，请先疗伤')).toBe('身负内伤，请先疗伤');
    expect(uiCopy(worldReg, 12, '八卦男·花间女')).toBe('注：八卦门仅收男弟子，花间阁仅收女弟子');
    expect(uiCopy(demoReg, 12, '八卦男·花间女')).toBe('八卦男·花间女');

    // L-B2: getEnemyExternalInjury directly re-exports engine getInjuryText
    expect(getEnemyExternalInjury).toBe(getInjuryText);

    // L-B3: dead '└ 你' branch removed while legacy damage '└ ' still gets ct-e
    const deadSelf = render(
      renderTextBlock(
        { id: 'b1', seq: 1, kind: 'combat_turn', spans: [{ kind: 'plain', text: '└ 你旧分支' }] },
        false,
        false,
        false,
        true,
        null,
        () => {},
      ),
    );
    expect(deadSelf.container.firstElementChild?.className).not.toContain('ct-s');
    deadSelf.unmount();

    const legacyDmg = render(
      renderTextBlock(
        { id: 'b2', seq: 2, kind: 'combat_turn', spans: [{ kind: 'damage', text: '└ 毒素发作' }] },
        false,
        false,
        false,
        true,
        null,
        () => {},
      ),
    );
    expect(legacyDmg.container.firstElementChild?.className).toContain('ct-e');
    legacyDmg.unmount();
  });

  it('Pillar 1 + 2: ACCEPT_BOUNTY clears pin & closes drawer, streak ring/abandon warning, dynamic bounty duel exempt from spar confirm, Shen Shaoyou pawn-above-buy, and Forge 2-step guide', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v116_p1_p2_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '林昭',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11601,
    });

    render(<App store={store} />);

    // 0 bounty + 0 rumor new game: zero .gd-bar, fallback next-step-hint, zero .cp-g
    expect(screen.queryByTestId('map-guide-bar')).not.toBeInTheDocument();
    expect(screen.getByTestId('next-step-hint')).toBeInTheDocument();
    expect(document.querySelectorAll('.cp-g')).toHaveLength(0);

    // Prepare rich hero at anping_yamen with streak=2 (第3/5环), low gold at forge later, and pawnable loot
    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_yamen';
    st.visitedNodeIds = Array.from(new Set([...st.visitedNodeIds, 'anping_yamen', 'anping_east', 'anping_wuguan', 'anping_west', 'anping_north_road', 'central_crossroads', 'jianlu_gate', 'jianlu_furnace']));
    st.player.exp = 180_000;
    st.player.morals = 180;
    st.player.maxfp = 800;
    st.player.fp = 800;
    st.player.skills['basic_dodge'] = { level: 60, progress: 0 };
    st.vars['bounty_streak'] = 2;
    st.rumors = [{ id: 'rumor_anping_q2_pork', text: '打铁铺老汉正缺鲜猪肉。', status: 'active' }];
    await importState(store, adapter, reg, st);

    // Pin a temporary guide before accepting bounty
    act(() => {
      store.getState().pinMapGuide({ id: 'pin:tmp', title: '悦来客栈', nodeId: 'anping_inn' });
    });
    expect(screen.getByTestId('map-guide-bar').textContent).toContain('引·悦来客栈');
    // title === nodeName omits duplicate parens
    expect(screen.getByTestId('map-guide-bar').textContent).not.toContain('悦来客栈(悦来客栈)');
    expect(screen.getByTestId('map-guide-clear-btn')).toBeInTheDocument();
    expect(screen.queryByTestId('map-guide-cycle-btn')).not.toBeInTheDocument();

    // Open 陈捕头 drawer & ACCEPT_BOUNTY -> clears pinnedGuide & activeGuideId AND auto-closes drawer
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_anping_chen_butou'));
    expect(screen.getByTestId('quick-npc-sheet')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('npc-action-ACCEPT_BOUNTY'));
    expect(store.getState().pinnedGuide).toBeNull();
    expect(store.getState().activeGuideId).toBeNull();
    expect(store.getState().quickDrawer).toBeNull();
    expect(screen.queryByTestId('quick-npc-sheet')).not.toBeInTheDocument();

    const bounty = store.getState().committedState!.activeBounty!;
    expect(bounty.streakRank).toBe(3);

    // .gd-bar now displays active bounty (赏·...) with <= 2 buttons and cycle [换] (since rumor also active)
    const bar = screen.getByTestId('map-guide-bar');
    expect(bar.textContent).toContain('赏·');
    expect(bar.querySelectorAll('button').length).toBeLessThanOrEqual(2);
    expect(screen.getByTestId('map-guide-cycle-btn')).toBeInTheDocument();
    expect(screen.queryByTestId('map-guide-clear-btn')).not.toBeInTheDocument();

    // Severe injury (<40% fullHp) on non-pin yields .gd-bar back to next-step-hint
    const injured = cloneState(store.getState().committedState!);
    const fullHp = derivePlayerStats(injured.player, reg).fullHp;
    injured.player.hp = Math.max(1, Math.floor(fullHp * 0.3));
    act(() => {
      store.setState({ committedState: injured });
    });
    expect(screen.queryByTestId('map-guide-bar')).not.toBeInTheDocument();
    expect(screen.getByTestId('next-step-hint')).toBeInTheDocument();

    // Pin overrides even when injured
    act(() => {
      store.getState().pinMapGuide({ id: 'pin:inn', title: '客栈', nodeId: 'anping_inn' });
    });
    expect(screen.getByTestId('map-guide-bar').textContent).toContain('引·客栈(悦来客栈)');
    fireEvent.click(screen.getByTestId('map-guide-clear-btn'));
    expect(store.getState().pinnedGuide).toBeNull();

    // Restore HP & verify walking compass .cp-n + .cp-g + suppress (回) when exiting anping_yamen
    const walkSt = cloneState(store.getState().committedState!);
    walkSt.player.hp = fullHp;
    walkSt.player.fp = 0; // force walk mode so compass highlights west -> anping_east
    walkSt.previousNodeId = 'anping_east';
    act(() => {
      store.setState({ committedState: walkSt });
    });
    const eastBtn = screen.getByTestId('quick-exit-anping_east');
    expect(eastBtn.className).toContain('is-guide');
    expect(eastBtn.querySelector('.cp-n')).toHaveTextContent('安平镇东街');
    expect(eastBtn.querySelector('.cp-g')).toHaveTextContent('赏');
    expect(eastBtn.textContent).not.toContain('(回)');
    expect(eastBtn.getAttribute('aria-label')).toContain('赏指引方向');

    // Open Journal: bounty card shows 第3/5环 + abandon confirm warns 将重置连缉至第1环 + active rumor in .cl-row
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-journal'));
    const bCard = screen.getByTestId('journal-active-bounty-card');
    expect(bCard.textContent).toContain('第3/5环');
    fireEvent.click(screen.getByTestId('journal-abandon-bounty-btn'));
    expect(screen.getByTestId('abandon-bounty-confirm-box').textContent).toContain('将重置连缉至第1环');
    fireEvent.click(screen.getByTestId('abandon-bounty-cancel-btn'));

    // Click rumor [引路] switches active guide to rumor & closes overlay
    const rumorsBox = screen.getByTestId('journal-active-rumors');
    expect(rumorsBox.querySelectorAll('.cl-row').length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByTestId('journal-rumor-guide-rumor_anping_q2_pork'));
    expect(screen.queryByTestId('overlay-sheet-journal')).not.toBeInTheDocument();
    expect(screen.getByTestId('map-guide-bar').textContent).toContain('任·捎鲜猪肉');

    // Arrive at bounty target room: same-room NPC gets .is-guide & clicking duel starts immediately (0 duelConfirmSpec!)
    const atBounty = cloneState(store.getState().committedState!);
    atBounty.currentNodeId = bounty.targetNodeId;
    act(() => {
      store.setState({ committedState: atBounty, activeGuideId: null });
    });
    expect(screen.getByTestId('map-guide-bar').textContent).toContain(`已抵达·点「${bounty.targetName}」`);
    const targetBtn = screen.getByTestId(`quick-npc-direct-${bounty.enemyId}`);
    expect(targetBtn.className).toContain('is-guide');
    fireEvent.click(targetBtn);
    expect(screen.getByTestId('quick-npc-sheet').textContent).not.toContain('切磋试探');
    fireEvent.click(screen.getByTestId('npc-action-START_COMBAT'));
    expect(screen.queryByTestId('npc-duel-warn-confirm-box')).not.toBeInTheDocument();
    expect(store.getState().committedState!.activeCombat?.enemyId).toBe(bounty.enemyId);

    // Shen Shaoyou dual-mode shop: pawnable loot places 典当换银 ABOVE 货架; without loot 货架 stays above 典当
    const stShen = cloneState(st);
    stShen.activeCombat = null;
    stShen.activeBounty = null;
    stShen.currentNodeId = 'central_crossroads';
    stShen.inventory = [{ itemId: 'item_misc_stolen_ingot', quantity: 2 }];
    await importState(store, adapter, reg, stShen);

    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_p2_shen_shaoyou'));
    const pawnSec = screen.getByTestId('shop-pawn-section');
    const buySec = screen.getByTestId('shop-buy-section');
    expect(pawnSec.compareDocumentPosition(buySec) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const stShenEmpty = cloneState(stShen);
    stShenEmpty.inventory = [];
    await importState(store, adapter, reg, stShenEmpty);
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_p2_shen_shaoyou'));
    const pawnSec2 = screen.getByTestId('shop-pawn-section');
    const buySec2 = screen.getByTestId('shop-buy-section');
    expect(buySec2.compareDocumentPosition(pawnSec2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Journal empty bounty state shows [引路接悬赏] + [引路去护镖]
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-journal'));
    expect(screen.getByTestId('journal-empty-bounty-guide')).toBeInTheDocument();
    expect(screen.getByTestId('journal-guide-bounty-btn')).toBeInTheDocument();
    expect(screen.getByTestId('journal-guide-escort-btn')).toBeInTheDocument();

    // Map overlay: 常用地标 ABOVE 轻功速行, world-region hides current [引路] & marks unreachable guixu_realm as 暂未通路
    fireEvent.click(screen.getByTestId('back-to-more-btn'));
    fireEvent.click(screen.getByTestId('more-open-map'));
    const lmBox = screen.getByTestId('map-quick-landmarks');
    const flyBox = screen.getByTestId('fly-anchor-list');
    expect(lmBox.compareDocumentPosition(flyBox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByTestId('map-scope-world'));
    const curRegId = reg.getRegionForNode('central_crossroads')!.region_id;
    expect(within(screen.getByTestId(`world-region-${curRegId}`)).queryByTestId(`world-region-guide-${curRegId}`)).not.toBeInTheDocument();
    expect(screen.getByTestId('world-region-liuling_ridges').textContent).toContain('暂未通路');
    fireEvent.click(screen.getByTestId('world-region-guide-anping_town'));
    expect(store.getState().pinnedGuide?.nodeId).toBe('anping_west');

    // Skills overlay: off-room teacherHint upgrades to clickable inline guide button
    const stSkill = cloneState(stShenEmpty);
    stSkill.player.skills['skill_literacy'] = { level: 5, progress: 0 };
    stSkill.player.potential = 500;
    stSkill.player.gold = 5000;
    await importState(store, adapter, reg, stSkill);
    fireEvent.click(screen.getByTestId('tab-skills'));
    const teachGuideBtn = screen.getByTestId('skill-guide-teacher-skill_literacy');
    fireEvent.click(teachGuideBtn);
    expect(screen.queryByTestId('overlay-sheet-skills')).not.toBeInTheDocument();
    expect(screen.getByTestId('map-guide-bar').textContent).toContain('顾先生');

    // Forge drawer with insufficient gold (<20,000): shows [引路接悬赏] + [引路去护镖] -> 1 tap pins & closes drawer
    const stForge = cloneState(stSkill);
    stForge.currentNodeId = 'jianlu_furnace';
    stForge.player.exp = 2_358_000;
    stForge.player.gold = 14_420;
    stForge.flags['flag_p3_jianlu_trial_done'] = true;
    await importState(store, adapter, reg, stForge);
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_p3_jianlu_feng_bailian'));
    expect(screen.getByTestId('forge-gold-guide-row')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('forge-guide-bounty-btn'));
    expect(screen.queryByTestId('quick-npc-sheet')).not.toBeInTheDocument();
    expect(screen.getByTestId('map-guide-bar').textContent).toContain('安平县衙');
    expect(screen.getByTestId('map-guide-fly-btn')).toBeInTheDocument();

    // Leaving pinned room auto-clears expired pin
    const stPinArrived = cloneState(store.getState().committedState!);
    stPinArrived.currentNodeId = 'anping_yamen';
    act(() => {
      store.setState({ committedState: stPinArrived });
    });
    expect(store.getState().pinnedGuide).not.toBeNull();
    fireEvent.click(screen.getByTestId('quick-exit-anping_east'));
    expect(store.getState().pinnedGuide).toBeNull();

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('Pillar 3: unified collectCombatStatusItems (自滞/定身/寒毒/回稳), tri-state lastPt preserve/clear, inhale 吐纳调息 preserving enemy tag, pill cap <= maxCap, and zero pt in replay', async () => {
    const reg = loadRegistry();

    // 1) Unit test collectCombatStatusItems 3-param single source of truth
    const derivedItems = collectCombatStatusItems(
      {
        playerStunRounds: 1,
        playerStunFromTarget: false,
        enemyStunRounds: 2,
        enemyStunFromTarget: true,
        activeStatuses: [
          { id: 's1', side: 'enemy', kind: 'poison', sourceName: '寒毒', delta: -15, remainingRounds: 3 },
          { id: 's2', side: 'player', kind: 'pdef', delta: 10, remainingRounds: 2 },
        ],
      },
      '黑风匪首',
    );
    expect(derivedItems).toEqual([
      ['自身自滞(1合)', '收招微滞，无法出招'],
      ['黑风匪首定身(2合)', '暂难反击'],
      ['黑风匪首寒毒(3合)', '每合损耗气血'],
      ['自身护体(2合)', '防御提升'],
    ]);

    const labelItems = collectCombatStatusItems(
      { playerStunRounds: 0, enemyStunRounds: 0 },
      '黑风匪首',
      ['自身自滞(1合)', '黑风匪首寒毒(3合)', '自身回稳(1合)'],
    );
    expect(labelItems).toEqual([
      ['自身自滞(1合)', '收招微滞，无法出招'],
      ['黑风匪首寒毒(3合)', '每合损耗气血'],
      ['自身回稳(1合)', '暂免定身'],
    ]);

    // 2) Unit test mergePt tri-state protocol
    expect(mergePt(ZERO_PT, { actorHp: 500, targetHp: 400, pt: [5, 7] } as never)).toEqual([5, 7]);
    expect(mergePt([5, 7], { actorHp: 500, targetHp: 400, pt: [12, 0] } as never)).toEqual([12, 7]);
    expect(mergePt([12, 7], { actorHp: 500, targetHp: 0, pt: [0, -1] } as never)).toEqual([12, 0]);
    expect(mergePt([12, 7], { actorHp: 0, targetHp: 400, pt: [0, 5] } as never)).toEqual([0, 5]);

    // 3) Integration test: real combat + COMBAT_INHALE (吐纳调息 preserves enemy tag) + combat_help + pill cap + replay 0 pt
    const adapter = new WebPlatformAdapter(`test_v116_p3_tags_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '顾尘',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11602,
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 80_000;
    st.player.maxfp = 1200;
    st.player.fp = 1200;
    st.player.skills = {
      basic_sword: { level: 80, progress: 0 },
      basic_dodge: { level: 80, progress: 0 },
      basic_parry: { level: 80, progress: 0 },
      basic_force: { level: 80, progress: 0 },
      skill_qingfeng_sword: { level: 70, progress: 0 },
      skill_wuguan_yanhui_step: { level: 70, progress: 0 },
      skill_guiyuan_force: { level: 70, progress: 0 },
    };
    st.player.equippedSkills = {
      weapon: 'skill_qingfeng_sword',
      unarmed: null,
      dodge: 'skill_wuguan_yanhui_step',
      force: 'skill_guiyuan_force',
      parry: 'skill_qingfeng_sword',
      magic: null,
    };
    st.inventory = [{ itemId: 'item_long_sword', quantity: 1 }];
    st.player.equippedGear.weapon = 'item_long_sword';
    await importState(store, adapter, reg, st);

    const { container } = render(<App store={store} />);
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });
    // Opening turn resets prior lastPt and folds any enemy-first opening strike cleanly within 0..12
    expect(store.getState().lastPt.every((c) => c >= 0 && c <= 12)).toBe(true);

    // Execute 1 attack -> at least one posture tag activates; then set balanced inhale & verify 吐纳调息 keeps enemy tag
    act(() => {
      store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
    });
    const afterAtk = cloneState(store.getState().committedState!);
    afterAtk.player.hp = Math.max(20, afterAtk.player.maxhp - 80);
    afterAtk.config.combatFreeActionMode = 'classic_free';
    act(() => {
      store.setState({ committedState: afterAtk, lastPt: [5, 10] });
    });
    act(() => {
      store.getState().dispatchCommand({ type: 'COMBAT_INHALE' });
    });
    expect(store.getState().lastPt).toEqual([12, 10]);
    const selfPills = screen.getByTestId('combat-self-status-badges');
    const enemyPills = screen.getByTestId('combat-enemy-status-badges');
    expect(selfPills.querySelector('.vs-pt.span-parry')).toHaveTextContent('吐纳调息');
    expect(selfPills.textContent).not.toContain('吐纳调息 1合');
    expect(enemyPills.querySelector('.vs-pt.span-parry')).toHaveTextContent('稳守卸力');

    // combat_help lists posture tag plain-Chinese explanations
    fireEvent.click(screen.getByTestId('combat-help-btn'));
    const helpPostures = screen.getByTestId('combat-help-postures').textContent ?? '';
    expect(helpPostures).toContain('自身吐纳调息：吐纳归元，气息渐复');
    expect(helpPostures).toContain('周教头稳守卸力：门户严整，巧劲化开');
    fireEvent.click(screen.getByText('收起'));

    // Hard cap guardrail:
    // (a) Non-wide 5 mechanical statuses + valid pt -> 3 mech + "+2" = 4 pills total, posture tag yields!
    // (b) Wide 定身 + 3 other statuses (4 total) + valid pt -> 2 mech + "+2" = 3 pills total, posture tag yields!
    const capSt = cloneState(store.getState().committedState!);
    capSt.activeCombat!.playerStunRounds = 0;
    capSt.activeCombat!.playerStunImmunityRounds = 1;
    capSt.activeCombat!.enemyStunRounds = 1;
    capSt.activeCombat!.enemyStunFromTarget = true;
    capSt.activeCombat!.activeStatuses = [
      { id: 'p1', side: 'player', kind: 'disarm', delta: 0, remainingRounds: 2 },
      { id: 'p2', side: 'player', kind: 'poison', sourceName: '寒毒', delta: -10, remainingRounds: 3 },
      { id: 'p3', side: 'player', kind: 'pdef', delta: -10, remainingRounds: 2 },
      { id: 'p4', side: 'player', kind: 'atk', delta: 10, remainingRounds: 2 },
      { id: 'e1', side: 'enemy', kind: 'disarm', delta: 0, remainingRounds: 2 },
      { id: 'e2', side: 'enemy', kind: 'poison', sourceName: '寒毒', delta: -10, remainingRounds: 3 },
      { id: 'e3', side: 'enemy', kind: 'pdef', delta: -10, remainingRounds: 2 },
    ];
    act(() => {
      store.setState({ committedState: capSt, lastPt: [12, 6] });
    });
    const selfSpans = screen.getByTestId('combat-self-status-badges').querySelectorAll('span');
    expect(selfSpans).toHaveLength(4); // 3 mech + "+2"
    expect(selfSpans[0]!.className).toBe('span-damage');
    expect(selfSpans[1]!.textContent).toBe('寒毒 3合');
    expect(selfSpans[3]!.textContent).toBe('+2');
    expect(screen.getByTestId('combat-self-status-badges').querySelector('.vs-pt')).toBeNull();

    const enemySpans = screen.getByTestId('combat-enemy-status-badges').querySelectorAll('span');
    expect(enemySpans).toHaveLength(3); // 定身 + 缴械 + "+2"
    expect(enemySpans[0]!.className).toBe('hcb');
    expect(enemySpans[2]!.textContent).toBe('+2');
    expect(screen.getByTestId('combat-enemy-status-badges').querySelector('.vs-pt')).toBeNull();

    // Out-of-bounds pt code safely ignored (0 crash, 0 .vs-pt)
    const oobSt = cloneState(capSt);
    oobSt.activeCombat!.playerStunImmunityRounds = 0;
    oobSt.activeCombat!.activeStatuses = [];
    act(() => {
      store.setState({ committedState: oobSt, lastPt: [99, -5] });
    });
    expect(container.querySelectorAll('.vs-pt')).toHaveLength(0);

    // Replay overlay renders pure text only (0 .vs-pt inside replay body)
    fireEvent.click(screen.getByTestId('combat-replay-btn'));
    expect(screen.getByTestId('combat-replay-body').querySelectorAll('.vs-pt')).toHaveLength(0);

    store.getState().disposeTimers();
    await adapter.close();
  });
});
