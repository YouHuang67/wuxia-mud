import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import {
  cloneState,
  syncPlayerDerivedCaps,
  type GameCommand,
  type TextBlock,
} from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { DEFAULT_UI_PREFERENCES, WebPlatformAdapter } from '../src/platform/storage.js';
import { createGameStore } from '../src/store/gameStore.js';
import { CharacterCreateView } from '../src/ui/CharacterCreateView.js';
import { CyclingTextControl } from '../src/ui/CyclingTextControl.js';
import { PureTextScrollStage } from '../src/ui/PureTextScrollStage.js';
import type { RectBox } from '../src/ui/voronoiTouch.js';

function makeDomRect(box: RectBox): DOMRect {
  return {
    x: box.left,
    y: box.top,
    left: box.left,
    top: box.top,
    right: box.right,
    bottom: box.bottom,
    width: box.right - box.left,
    height: box.bottom - box.top,
    toJSON: () => box,
  } as DOMRect;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Wave 3B CR Round 1 Regression Suite (P0 + P1 + P2)', () => {
  it('[P0 M0-W3B-D-01 / E-01] restores post_combat_choice and activeDialogue choices from slot & WXM1 without deadlock', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter1 = new WebPlatformAdapter(`test_cr_p0_src_${Date.now()}`);
    const store1 = createGameStore(adapter1, reg);
    await store1.getState().boot();

    await store1.getState().startNewGame({
      name: '陆沉',
      gender: 1,
      innate: { str: 28, agi: 22, int: 15, bon: 15 },
      seed: 20261228,
    });
    store1.getState().updatePreferences({ combatSpeed: 'instant' });

    // 1) Dialogue choice page restore verification
    store1.getState().dispatchCommand({ type: 'TALK_NPC', npcId: 'npc_wu_instructor' });
    let guard = 0;
    while (store1.getState().committedState?.activeDialogue && guard < 6) {
      const hasContinue = store1
        .getState()
        .blocks.some((b) =>
          b.spans.some((s) => s.command?.type === 'ADVANCE_DIALOGUE'),
        );
      if (!hasContinue) break;
      store1.getState().dispatchCommand({ type: 'ADVANCE_DIALOGUE' });
      guard += 1;
    }
    const dlgWxm1 = store1.getState().exportCurrentWxm1()!;
    expect(dlgWxm1.startsWith('WXM1.')).toBe(true);

    const adapterDlg = new WebPlatformAdapter(`test_cr_p0_dlg_${Date.now()}`);
    const storeDlg = createGameStore(adapterDlg, reg);
    await storeDlg.getState().boot();
    await storeDlg.getState().importFromWxm1(dlgWxm1);

    const { unmount: unmountDlg } = render(<App store={storeDlg} />);
    expect(screen.getByText(/领受习武木牌与练手青钢剑/)).toBeInTheDocument();
    expect(screen.getByText(/请教「清风剑法」破招要旨/)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/领受习武木牌与练手青钢剑/));
    expect(storeDlg.getState().committedState?.activeDialogue?.nodeId).toBe('starter_granted');
    unmountDlg();

    // 2) Post-combat choice save/load & WXM1 restore verification (zero deadlock!)
    // Equip starter sword + basic skills so duel reliably wins under 10:3:2 combat model
    store1.getState().dispatchCommand({ type: 'END_DIALOGUE' });
    const duelReady1 = cloneState(store1.getState().committedState!);
    duelReady1.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    duelReady1.player.equippedGear.weapon = 'item_long_sword';
    duelReady1.player.skills['basic_sword'] = { level: 15, progress: 0 };
    duelReady1.player.exp = 3000;
    syncPlayerDerivedCaps(duelReady1, reg);
    await store1.getState().importFromWxm1(adapter1.exportWxm1Code(duelReady1, reg.contentHash));
    store1.getState().updatePreferences({ combatSpeed: 'instant' });
    store1.getState().dispatchCommand({
      type: 'MOVE',
      targetNodeId: 'anping_north_road',
      dir: 'north',
    });
    store1.getState().dispatchCommand({
      type: 'START_COMBAT',
      npcId: 'npc_evil_ruffian',
      mode: 'duel',
    });

    for (let i = 0; i < 40; i += 1) {
      if (store1.getState().committedState?.activeCombat?.phase === 'post_combat_choice') {
        break;
      }
      store1.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
    }
    expect(store1.getState().committedState?.activeCombat?.phase).toBe('post_combat_choice');

    await store1.getState().saveToManualSlot('slot_1');
    const postCombatWxm1 = store1.getState().exportCurrentWxm1()!;

    // Restore from IndexedDB slot_1 AND from WXM1 into a clean store
    const adapterPost = new WebPlatformAdapter(`test_cr_p0_post_${Date.now()}`);
    const storePost = createGameStore(adapterPost, reg);
    await storePost.getState().boot();
    await storePost.getState().importFromWxm1(postCombatWxm1);

    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    const { container } = render(<App store={storePost} />);

    // Must render interactive spare & kill buttons (never 0 buttons!) and 0 active exploration room links
    const spareBtn = screen.getByText('饶他一命');
    const killBtn = screen.getByText('痛下杀手');
    expect(spareBtn).toBeInTheDocument();
    expect(killBtn).toBeInTheDocument();
    expect(container.querySelectorAll('[data-voronoi-target="true"]')).toHaveLength(0);

    // Complete two-step confirm after dual 400ms cooldowns
    act(() => {
      vi.advanceTimersByTime(420);
    });
    fireEvent.click(killBtn);
    const acceptBtn = screen.getByTestId(/accept-btn$/);
    act(() => {
      vi.advanceTimersByTime(420);
    });
    fireEvent.click(acceptBtn);

    expect(storePost.getState().committedState?.activeCombat).toBeNull();
    expect(storePost.getState().committedState?.player.morals).toBe(132);

    store1.getState().disposeTimers();
    storeDlg.getState().disposeTimers();
    storePost.getState().disposeTimers();
    vi.useRealTimers();
    await Promise.all([adapter1.close(), adapterDlg.close(), adapterPost.close()]);
  });

  it('[P1 M0-W3B-E-02] shields locked (enable_condition unmet) options from 22px Voronoi hijacking and stops TwoStepConfirmPrompt step-2 bubbling', () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });

    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_cr_voronoi_shield_${Date.now()}`);
    const store = createGameStore(adapter, reg);

    const dispatched: GameCommand[] = [];
    const dialogueState = {
      ...store.getState().registry,
    };
    void dialogueState;

    // Build blocks with Row 1 enabled choice (y=300..317), Row 2 disabled choice (y=330.6..347.6),
    // and an inspectable span right above a TwoStepConfirmPrompt
    const blocks: TextBlock[] = [
      {
        id: 'b_well',
        seq: 1,
        kind: 'room_header',
        spans: [
          {
            kind: 'inspect_link',
            text: '老水井',
            command: { type: 'INSPECT_SCENE_OBJECT', actionId: 'drink_anping_well' },
          },
        ],
      },
      {
        id: 'b_choices',
        seq: 2,
        kind: 'prompt_choices',
        spans: [
          {
            kind: 'entity_link',
            text: '［领受木牌］',
            command: { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_starter_gear' },
          },
          { kind: 'plain', text: '\n' },
          {
            kind: 'entity_link',
            text: '［请教清风剑法］',
            disabledReason: '基本剑法需 ≥ 5',
            command: { type: 'CHOOSE_DIALOGUE', choiceId: 'ask_sword_essence' },
          },
          { kind: 'plain', text: '\n' },
          {
            kind: 'warning',
            text: '［痛下杀手］',
            command: { type: 'COMBAT_POST_CHOICE', decision: 'kill' },
            confirmSpec: {
              warningText: '是否确认痛下杀手？',
              cancelLabel: '手下留情',
              confirmLabel: '确认痛下杀手',
              cooldownMs: 400,
            },
          },
        ],
      },
    ];

    // Mock activeCombat post_combat_choice so prompt_choices is active while isCombatDisplayActive=false for Voronoi test
    void store.getState().startNewGame({
      name: '陆沉',
      gender: 1,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 1,
    });
    const baseSt = cloneState(store.getState().committedState!);
    baseSt.activeDialogue = {
      dialogueId: 'dlg_wu_instructor',
      npcId: 'npc_wu_instructor',
      nodeId: 'start',
      lineIndex: 2,
    };

    // First test disabled choice Voronoi shielding in non-confirm dialogue list
    const nonConfirmBlocks: TextBlock[] = [
      {
        id: 'b_dlg_choices',
        seq: 2,
        kind: 'prompt_choices',
        spans: [
          {
            kind: 'entity_link',
            text: '［领受木牌］',
            command: { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_starter_gear' },
          },
          { kind: 'plain', text: '\n' },
          {
            kind: 'entity_link',
            text: '［请教清风剑法］',
            disabledReason: '基本剑法需 ≥ 5',
            command: { type: 'CHOOSE_DIALOGUE', choiceId: 'ask_sword_essence' },
          },
        ],
      },
    ];

    const { unmount } = render(
      <PureTextScrollStage
        blocks={nonConfirmBlocks}
        beatProgress={{}}
        isReviewing={false}
        isPlayingBeats={false}
        isCombatDisplayActive={false}
        committedState={baseSt}
        registry={reg}
        prefs={DEFAULT_UI_PREFERENCES}
        onSetReviewing={() => {}}
        onDispatchCommand={(cmd) => dispatched.push(cmd)}
        onFastForwardBeats={() => {}}
      />,
    );

    const stage = screen.getByTestId('pure-text-scroll-stage');
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(
      makeDomRect({ left: 0, top: 56, right: 360, bottom: 724 }),
    );
    const enabledSpan = screen.getByText('领受木牌');
    const disabledSpan = screen.getByText(/请教清风剑法/);

    vi.spyOn(enabledSpan, 'getClientRects').mockReturnValue([
      makeDomRect({ left: 24, top: 300, right: 160, bottom: 317 }),
    ] as unknown as DOMRectList);
    vi.spyOn(disabledSpan, 'getClientRects').mockReturnValue([
      makeDomRect({ left: 24, top: 330.6, right: 260, bottom: 347.6 }),
    ] as unknown as DOMRectList);

    // Direct click on disabled option -> MUST NOT hijack to Row 1!
    fireEvent.click(disabledSpan, { clientX: 80, clientY: 335 });
    expect(dispatched).toHaveLength(0);

    // Container click at y=328 (2.6px above disabled option, 11px below enabled option -> closer to disabled cell!)
    fireEvent.click(stage, { clientX: 80, clientY: 328 });
    expect(dispatched).toHaveLength(0);

    unmount();

    // Second: verify TwoStepConfirmPrompt step-2 cancel button never bubbles to nearby Voronoi link
    const postSt = cloneState(store.getState().committedState!);
    postSt.activeDialogue = null;
    postSt.activeCombat = {
      enemyId: 'npc_evil_ruffian',
      mode: 'duel',
      round: 3,
      turn: 'player',
      phase: 'post_combat_choice',
      enemyHp: 0,
      enemyMaxHp: 85,
      enemyFullHp: 85,
      enemyFp: 0,
      enemyMaxFp: 0,
      enemyFpPlus: 0,
      playerStunRounds: 0,
      enemyStunRounds: 0,
      playerCooldowns: {},
      escapeFailCount: 0,
      usedItemThisRound: false,
      switchedSkillThisRound: false,
    };

    render(
      <PureTextScrollStage
        blocks={blocks}
        beatProgress={{}}
        isReviewing={false}
        isPlayingBeats={false}
        isCombatDisplayActive={false}
        committedState={postSt}
        registry={reg}
        prefs={DEFAULT_UI_PREFERENCES}
        onSetReviewing={() => {}}
        onDispatchCommand={(cmd) => dispatched.push(cmd)}
        onFastForwardBeats={() => {}}
      />,
    );

    const stage2 = screen.getByTestId('pure-text-scroll-stage');
    vi.spyOn(stage2, 'getBoundingClientRect').mockReturnValue(
      makeDomRect({ left: 0, top: 56, right: 360, bottom: 724 }),
    );
    const wellSpan = screen.getByText('老水井');
    vi.spyOn(wellSpan, 'getClientRects').mockReturnValue([
      makeDomRect({ left: 24, top: 400, right: 90, bottom: 417 }),
    ] as unknown as DOMRectList);

    act(() => {
      vi.advanceTimersByTime(420);
    });
    fireEvent.click(screen.getByTestId('block-b_choices-trigger-danger'));
    const cancelBtn = screen.getByTestId('block-b_choices-cancel-btn');

    // Click cancel immediately at 0ms at clientY=435 (18px from 老水井) -> immediately cancels with 0 Voronoi leaks!
    fireEvent.click(cancelBtn, { clientX: 50, clientY: 435 });
    expect(screen.queryByTestId('block-b_choices-confirm-box')).not.toBeInTheDocument();
    expect(dispatched).toHaveLength(0);

    store.getState().disposeTimers();
  });

  it('[P1 M0-W3B-D-02 / E-03] omits legacy text-command input even if old prefs had showCmdInput=true and strictly enforces TwoStepConfirmPrompt on kill', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_cr_cmd_kill_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    await store.getState().startNewGame({
      name: '陆沉',
      gender: 1,
      innate: { str: 28, agi: 22, int: 15, bon: 15 },
      seed: 20261228,
    });
    const duelReady2 = cloneState(store.getState().committedState!);
    duelReady2.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    duelReady2.player.equippedGear.weapon = 'item_long_sword';
    duelReady2.player.skills['basic_sword'] = { level: 15, progress: 0 };
    duelReady2.player.exp = 3000;
    syncPlayerDerivedCaps(duelReady2, reg);
    await store.getState().importFromWxm1(adapter.exportWxm1Code(duelReady2, reg.contentHash));
    store.getState().updatePreferences({ combatSpeed: 'instant', showCmdInput: true });
    store.getState().dispatchCommand({
      type: 'MOVE',
      targetNodeId: 'anping_north_road',
      dir: 'north',
    });
    store.getState().dispatchCommand({
      type: 'START_COMBAT',
      npcId: 'npc_evil_ruffian',
      mode: 'duel',
    });
    while (store.getState().committedState?.activeCombat?.phase === 'active') {
      store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
    }
    expect(store.getState().committedState?.activeCombat?.phase).toBe('post_combat_choice');

    render(<App store={store} />);

    // Legacy text command bar is permanently removed from UI even when legacy prefs have showCmdInput: true
    expect(screen.queryByTestId('cmd-input-form')).not.toBeInTheDocument();

    // Post-combat kill MUST pass dual 400ms TwoStepConfirmPrompt locks
    const killBtn = screen.getByText('痛下杀手');
    fireEvent.click(killBtn); // <400ms initial lock ignored
    expect(screen.queryByTestId(/accept-btn$/)).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(420);
    });
    fireEvent.click(killBtn);
    const acceptBtn = screen.getByTestId(/accept-btn$/);
    fireEvent.click(acceptBtn); // Immediate click (< 400ms morph lock) ignored!
    expect(store.getState().committedState?.activeCombat?.phase).toBe('post_combat_choice');
    expect(store.getState().committedState?.npcOverrides['npc_evil_ruffian']?.killed).not.toBe(true);
    expect(store.getState().committedState?.player.morals).toBe(128);

    act(() => {
      vi.advanceTimersByTime(420);
    });
    fireEvent.click(acceptBtn);
    expect(store.getState().committedState?.activeCombat).toBeNull();
    expect(store.getState().committedState?.npcOverrides['npc_evil_ruffian']?.killed).toBe(true);

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });

  it('[P1 M0-W3B-D-04 / E-03] hides post-turn self-stun and end-of-spar transition during Beats 1 & 2 until Beat 3/4', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_cr_anti_spoiler_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    await store.getState().startNewGame({
      name: '陆沉',
      gender: 1,
      innate: { str: 24, agi: 26, int: 15, bon: 15 },
      seed: 20261228,
    });

    // Inject 青钢长剑 + 清风剑法 lv15 + EXP=8000 + FP=120 so 流云疾刺 hits reliably
    const rich = cloneState(store.getState().committedState!);
    rich.currentNodeId = 'anping_west';
    rich.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    rich.player.equippedGear.weapon = 'item_long_sword';
    rich.player.skills['basic_force'] = { level: 20, progress: 0 };
    rich.player.skills['skill_guiyuan_force'] = { level: 20, progress: 0 };
    rich.player.skills['basic_sword'] = { level: 30, progress: 0 };
    rich.player.skills['skill_qingfeng_sword'] = { level: 20, progress: 0 };
    rich.player.equippedSkills.force = 'skill_guiyuan_force';
    rich.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    rich.player.equippedSkills.parry = 'skill_qingfeng_sword';
    rich.player.exp = 8000;
    rich.player.maxfp = 120;
    rich.player.fp = 120;
    syncPlayerDerivedCaps(rich, reg);

    await store.getState().importFromWxm1(adapter.exportWxm1Code(rich, reg.contentHash));
    store.getState().updatePreferences({ combatSpeed: 'beat' });

    render(<App store={store} />);

    // Part A: Spar 周教头 (260 HP -> survives 流云疾刺) to verify post-move self_stun_rounds (1) does NOT leak on Beats 1–2
    act(() => {
      store.getState().dispatchCommand({
        type: 'START_COMBAT',
        npcId: 'npc_wu_instructor',
        mode: 'spar',
      });
      store.getState().fastForwardBeats();
    });

    act(() => {
      store.getState().dispatchCommand({
        type: 'COMBAT_SPECIAL',
        activeId: 'act_liuyun_jici',
      });
    });

    // committedState already recorded playerStunRounds = 1, yet Beat 1 & Beat 2 MUST NOT leak it!
    expect(store.getState().committedState?.activeCombat?.playerStunRounds).toBe(1);
    expect(screen.getByTestId('combat-self-line').textContent).not.toContain('定身');
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByTestId('combat-self-line').textContent).not.toContain('定身');

    // After finishing playback, pinned self line truthfully displays prominent 定身 1合 · 无法出招 pill
    act(() => {
      store.getState().fastForwardBeats();
    });
    expect(screen.getByTestId('combat-self-line').textContent).toContain('定身 1合');
    expect(screen.getByTestId('combat-self-status-badges').textContent).toContain('无法出招');

    // Part B: Move to 北郊林道 and deliver finishing spar blow against 疤面恶徒 (85 HP)
    const finState = cloneState(rich);
    finState.currentNodeId = 'anping_north_road';
    finState.player.fpPlus = 15;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(finState, reg.contentHash));
    });
    store.getState().updatePreferences({ combatSpeed: 'beat' });

    act(() => {
      store.getState().dispatchCommand({
        type: 'START_COMBAT',
        npcId: 'npc_evil_ruffian',
        mode: 'spar',
      });
      store.getState().fastForwardBeats();
    });

    let preFinishHp = store.getState().committedState?.activeCombat?.enemyHp ?? 85;
    let preFinishMaxHp = store.getState().committedState?.activeCombat?.enemyMaxHp ?? 85;
    let safety = 0;
    while (store.getState().committedState?.activeCombat !== null && safety < 15) {
      safety += 1;
      preFinishHp = store.getState().committedState!.activeCombat!.enemyHp;
      preFinishMaxHp = store.getState().committedState!.activeCombat!.enemyMaxHp;
      act(() => {
        store.getState().fastForwardBeats();
        store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
      });
    }

    // committedState.activeCombat is now null (spar ended!), yet at Beat 1 & Beat 2:
    // Combat header MUST stay visible, bottom-tab-nav MUST stay hidden, and enemy HP bar MUST stay pre-finish (>0%)!
    const expectedPreWidth = `${preFinishHp >= preFinishMaxHp ? 100 : Math.min(99, Math.round((preFinishHp * 100) / preFinishMaxHp) || 1)}%`;
    expect(store.getState().committedState?.activeCombat).toBeNull();
    expect(store.getState().isPlayingBeats).toBe(true);
    expect(screen.getByTestId('combat-header-title')).toHaveTextContent('切磋');
    expect(screen.queryByTestId('bottom-tab-nav')).not.toBeInTheDocument();
    expect(screen.getByTestId('combat-enemy-hp-bar').style.width).toBe(expectedPreWidth);
    expect(screen.getByTestId('combat-enemy-line').textContent).not.toContain('已落败');

    // Beat 2 (t = 360ms): still pre-finish width, still in combat shell!
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.queryByTestId('bottom-tab-nav')).not.toBeInTheDocument();
    expect(screen.getByTestId('combat-enemy-hp-bar').style.width).toBe(expectedPreWidth);
    expect(screen.getByTestId('combat-enemy-line').textContent).not.toContain('已落败');

    // Beat 3 (t = 720ms, applyFrameAtBeat: true): enemy HP bar now drops to 0% & shows 已落败!
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByTestId('combat-enemy-hp-bar').style.width).toBe('0%');
    expect(screen.getByTestId('combat-enemy-line')).toHaveTextContent('已落败');

    // Flush final beat & spar victory notice -> cleanly returns to exploration tabs
    act(() => {
      store.getState().fastForwardBeats();
    });
    expect(screen.getByTestId('bottom-tab-nav')).toBeInTheDocument();

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });

  it('[P1 M0-W3B-D-03 / D-05 / E-05] filters gender-locked sects & hard gates on create, renders true per-slot derivePlayerStats, and filters basic skills out of combat switch', async () => {
    const reg = loadAnpingDemoRegistry();

    // 1) CharacterCreateView default Male (gender=1, 20/20/20/20)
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

    const idealMale = screen.getByTestId('sect-affinity-ideal');
    expect(idealMale.textContent).not.toContain('花间阁');
    expect(idealMale.textContent).toContain('赤莲教');

    // v0.1.2 pure traditional wuxia: 万兽山庄 & 天师道 are removed; 八卦门(男) & 花间阁(女) keep classic gender locks
    expect(screen.queryByTestId('sect-gate-warn-sect_wanshou')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sect-gate-warn-sect_tianshi')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sect-gate-warn-sect_bagua')).not.toBeInTheDocument();

    // Switch to Female (gender=1 in engine GenderCode) -> 花间阁 is now recommended!
    fireEvent.click(screen.getByTestId('gender-btn-1'));
    expect(screen.getByTestId('sect-affinity-ideal').textContent).toContain('花间阁');
    unmountCreate();

    // 2) True per-slot derivePlayerStats in Skills sheet & non-basic combat [调招]
    const adapter = new WebPlatformAdapter(`test_cr_slots_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '陆沉',
      gender: 1,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10,
    });

    const st = cloneState(store.getState().committedState!);
    // Unarmed (no sword equipped!), basic_sword=20, basic_parry=4, skill_qingfeng_sword=10 dual-equipped
    st.player.equippedGear.weapon = null;
    st.player.skills['basic_force'] = { level: 2, progress: 0 };
    st.player.skills['basic_sword'] = { level: 20, progress: 0 };
    st.player.skills['basic_parry'] = { level: 4, progress: 0 };
    st.player.skills['skill_qingfeng_sword'] = { level: 10, progress: 0 };
    st.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    st.player.equippedSkills.parry = 'skill_qingfeng_sword';
    syncPlayerDerivedCaps(st, reg);

    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    render(<App store={store} />);

    // Open 武学录 overlay -> weapon slot MUST show 有效 0, parry slot MUST show 有效 2 (degraded basic_parry 4/2 = 2)
    // AUD-08: basic_force alone MUST NOT expose 打坐 or 闭关!
    st.inventory.push({ itemId: 'item_jinchuang_yao', quantity: 1 });
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    fireEvent.click(screen.getByTestId('tab-skills'));
    const weaponRow = await screen.findByTestId('skill-slot-row-weapon');
    const parryRow = screen.getByTestId('skill-slot-row-parry');
    expect(weaponRow.textContent).toContain('未生效：缺配套兵刃');
    expect(weaponRow.textContent).not.toContain('有效');
    expect(parryRow.textContent).toContain('未配妥：暂按基本招架');
    expect(parryRow.textContent).not.toContain('有效');
    expect(screen.queryByText(/打坐 · 修炼内力/)).not.toBeInTheDocument();
    expect(screen.queryByText(/闭关 · 离线修行/)).not.toBeInTheDocument();

    // Trigger rejected USE_ITEM at full HP inside Inventory overlay -> verify immediate in-overlay feedback (M0-W3B-D-06 & AUD-14)
    fireEvent.click(screen.getByTestId('tab-inventory'));
    fireEvent.click(await screen.findByTestId('use-item-item_jinchuang_yao'));
    expect(screen.getByTestId('overlay-feedback-banner')).toBeInTheDocument();

    // Test History popstate closes overlay without leaving app (M0-W3B-E-06)
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.queryByTestId('overlay-sheet-inventory')).not.toBeInTheDocument();

    // Move to 悦来客栈 -> single-frame focus flips page cleanly and activates 旧酒旗 (AUD-10 & M0-W3B-D-07)
    act(() => {
      store.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_inn', dir: 'east' });
    });
    expect(screen.queryByText('老水井')).not.toBeInTheDocument();
    expect(screen.getByText('旧酒旗').getAttribute('data-voronoi-target')).toBe('true');

    // Unequip weapon slot so 清风剑法 is an unequipped switch candidate, enter combat with 周教头, and verify [换招] excludes basic skills & exposes weapon/parry switch
    act(() => {
      store.getState().dispatchCommand({ type: 'EQUIP_SKILL', slot: 'weapon', skillId: null });
      store.getState().dispatchCommand({ type: 'GO_BACK' });
      store.getState().dispatchCommand({
        type: 'START_COMBAT',
        npcId: 'npc_wu_instructor',
        mode: 'spar',
      });
    });
    fireEvent.click(screen.getByTestId('combat-switch-btn'));
    const switchDrawer = screen.getByTestId('combat-switch-drawer');
    expect(switchDrawer.textContent).not.toContain('基本剑法');
    expect(switchDrawer.textContent).not.toContain('基本招架');
    expect(screen.getByTestId('combat-switch-primary-skill_qingfeng_sword')).toBeInTheDocument();
    expect(screen.getByTestId('combat-switch-parry-skill_qingfeng_sword')).toBeInTheDocument();

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[P2 M0-W3B-E-07] cancels CyclingTextControl long-press when finger drags > 10px and flushes pending debounce on unmount', () => {
    vi.useFakeTimers();
    const commitSpy = vi.fn();

    function Demo() {
      const [v, setV] = useState(20);
      return (
        <CyclingTextControl
          options={[
            { label: '加力0', value: 0 },
            { label: '加力+10', value: 10 },
            { label: '加力+20', value: 20 },
          ]}
          currentValue={v}
          testId="drag-cycle"
          onSelectImmediate={(next) => setV(next)}
          onCommitDebounced={(committed) => commitSpy(committed)}
        />
      );
    }

    const { unmount } = render(<Demo />);
    const btn = screen.getByTestId('drag-cycle');

    // Start pointerDown, then drag 16px (> 10px threshold) before 400ms -> MUST cancel long-press reset!
    fireEvent.pointerDown(btn, { clientX: 50, clientY: 50 });
    fireEvent.pointerMove(btn, { clientX: 50, clientY: 66 });
    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.pointerUp(btn);
    expect(btn).toHaveTextContent('加力+20');

    // Click once (-> 0), then unmount after 100ms (< 300ms debounce) -> MUST flush pending commit (0)!
    fireEvent.click(btn);
    expect(btn).toHaveTextContent('加力0');
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(commitSpy).not.toHaveBeenCalled();
    unmount();
    expect(commitSpy).toHaveBeenCalledTimes(1);
    expect(commitSpy).toHaveBeenCalledWith(0);
  });

  it('[P1 M0-W3B-D-10] prevents programmatic scroll / scrollHeight-growth race from entering .is-reviewing during rapid combat while preserving genuine user scroll-up', () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_cr_scroll_race_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    void store.getState().startNewGame({
      name: '陆沉',
      gender: 1,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 99,
    });
    const st = store.getState().committedState!;
    const onSetReviewing = vi.fn();

    const rafCallbacks: FrameRequestCallback[] = [];
    const origRaf = window.requestAnimationFrame;
    const origCaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    };
    window.cancelAnimationFrame = () => {};

    try {
      const b1: TextBlock = {
        id: 'r1',
        seq: 1,
        kind: 'combat_turn',
        spans: [{ kind: 'plain', text: '第1回合战报' }],
      };
      const b2: TextBlock = {
        id: 'r2',
        seq: 2,
        kind: 'combat_turn',
        spans: [{ kind: 'plain', text: '第2回合战报' }],
      };

      const { rerender } = render(
        <PureTextScrollStage
          blocks={[b1]}
          beatProgress={{}}
          isReviewing={false}
          isPlayingBeats={false}
          isCombatDisplayActive={true}
          committedState={st}
          registry={reg}
          prefs={DEFAULT_UI_PREFERENCES}
          onSetReviewing={onSetReviewing}
          onDispatchCommand={() => {}}
          onFastForwardBeats={() => {}}
        />,
      );

      const stage = screen.getByTestId('pure-text-scroll-stage');
      let currentScrollHeight = 1200;
      let currentScrollTop = 0;
      const clientHeight = 500;
      Object.defineProperty(stage, 'scrollHeight', {
        get: () => currentScrollHeight,
        configurable: true,
      });
      Object.defineProperty(stage, 'clientHeight', {
        get: () => clientHeight,
        configurable: true,
      });
      Object.defineProperty(stage, 'scrollTop', {
        get: () => currentScrollTop,
        set: (v: number) => {
          currentScrollTop = Math.max(0, Math.min(v, Math.max(0, currentScrollHeight - clientHeight)));
        },
        configurable: true,
      });

      // Commit round 2 -> useLayoutEffect pins scrollTop to 1500 (clamped to 1000) & arms programmatic flag
      currentScrollHeight = 1500;
      rerender(
        <PureTextScrollStage
          blocks={[b1, b2]}
          beatProgress={{}}
          isReviewing={false}
          isPlayingBeats={false}
          isCombatDisplayActive={true}
          committedState={st}
          registry={reg}
          prefs={DEFAULT_UI_PREFERENCES}
          onSetReviewing={onSetReviewing}
          onDispatchCommand={() => {}}
          onFastForwardBeats={() => {}}
        />,
      );
      expect(stage.scrollTop).toBe(1000);

      // Race 1: Before the async scroll event fires, another block grows scrollHeight to 1850
      // distFromBottom = 1850 - 1000 - 500 = 350 > 48 -> MUST NOT trigger onSetReviewing(true)!
      currentScrollHeight = 1850;
      fireEvent.scroll(stage);
      expect(onSetReviewing).not.toHaveBeenCalledWith(true);
      expect(stage.scrollTop).toBe(1350);

      // Flush queued rAF so programmatic flag resets, then simulate DOM growth (e.g. TwoStepConfirmPrompt expanding)
      while (rafCallbacks.length > 0) {
        const cb = rafCallbacks.shift();
        cb?.(16);
      }
      currentScrollHeight = 2200;
      fireEvent.scroll(stage);
      expect(onSetReviewing).not.toHaveBeenCalledWith(true);
      expect(stage.scrollTop).toBe(1700);

      // Genuine user scroll-up (scrollTop drops 1700 -> 1400, distFromBottom = 300 > 48) -> MUST enter .is-reviewing!
      while (rafCallbacks.length > 0) {
        const cb = rafCallbacks.shift();
        cb?.(32);
      }
      stage.scrollTop = 1400;
      fireEvent.scroll(stage);
      expect(onSetReviewing).toHaveBeenCalledWith(true);
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
      store.getState().disposeTimers();
    }
  });
});
