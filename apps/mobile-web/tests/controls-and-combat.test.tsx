import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import {
  buildPostCombatChoiceBlock,
  createNewGame,
  type GameCommand,
} from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import { createGameStore, getExternalInjuryShort } from '../src/store/gameStore.js';
import { CyclingTextControl } from '../src/ui/CyclingTextControl.js';
import { TwoStepConfirmPrompt } from '../src/ui/TwoStepConfirmPrompt.js';

describe('TwoStepConfirmPrompt dual 400ms lock & kill_morals_delta polarity (PT-E1-02 #4 & PT-D1-01)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('enforces dual 400ms silent locks and renders dynamic righteous vs evil kill warning above single-row actions', () => {
    const reg = loadAnpingDemoRegistry();
    const state = createNewGame(
      { name: '陆沉', gender: 1, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 99 },
      reg,
    );
    const evilNpc = reg.getNpc('npc_evil_ruffian')!;
    const postBlock = buildPostCombatChoiceBlock(state, evilNpc);
    const executed: GameCommand[] = [];

    render(
      <TwoStepConfirmPrompt
        mode="spans"
        spans={postBlock.spans}
        onExecuteCommand={(cmd) => executed.push(cmd)}
        testIdPrefix="post"
      />,
    );

    const dangerTrigger = screen.getByTestId('post-trigger-danger');

    // Cooldown 1: click at +100ms (< 400ms initial mount lock) MUST be silently ignored
    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.click(dangerTrigger);
    expect(screen.queryByTestId('post-confirm-box')).not.toBeInTheDocument();

    // Advance past 400ms initial lock -> click morphs to Step 2 with dynamic evil-slaying morals +4 text
    act(() => {
      vi.advanceTimersByTime(320);
    });
    fireEvent.click(dangerTrigger);
    const confirmBox = screen.getByTestId('post-confirm-box');
    expect(confirmBox).toBeInTheDocument();
    expect(confirmBox.textContent).toContain('除暴安良（道德 +4）');

    const acceptBtn = screen.getByTestId('post-accept-btn');

    // Cooldown 2: immediate click at +100ms (< 400ms morph lock) MUST be silently ignored
    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.click(acceptBtn);
    expect(executed).toHaveLength(0);

    // Advance past 400ms morph lock -> click dispatches COMBAT_POST_CHOICE kill
    act(() => {
      vi.advanceTimersByTime(320);
    });
    fireEvent.click(acceptBtn);
    expect(executed).toEqual([{ type: 'COMBAT_POST_CHOICE', decision: 'kill' }]);
  });
});

describe('CyclingTextControl <=4 cap, 400ms long-press reset, and 300ms debounce (PT-E1-04 #2)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('caps options at 4, coalesces rapid clicks into a single 300ms debounced commit, and resets to 0 on 400ms long-press', () => {
    const commitSpy = vi.fn();

    function Wrapper() {
      const [val, setVal] = useState(0);
      return (
        <CyclingTextControl
          options={[
            { label: '加力0', value: 0 },
            { label: '加力+10', value: 10 },
            { label: '加力+20', value: 20 },
            { label: '加力+30', value: 30 },
            { label: '超出第五档应被截断', value: 99 },
          ]}
          currentValue={val}
          testId="fp-cycle"
          onSelectImmediate={(next) => setVal(next)}
          onCommitDebounced={(committed) => commitSpy(committed)}
        />
      );
    }

    render(<Wrapper />);
    const btn = screen.getByTestId('fp-cycle');
    expect(btn).toHaveTextContent('加力0');

    // Rapidly click 3 times within 150ms -> memory updates immediately to +30, 0 disk commits yet!
    fireEvent.click(btn);
    expect(btn).toHaveTextContent('加力+10');
    act(() => {
      vi.advanceTimersByTime(60);
    });
    fireEvent.click(btn);
    expect(btn).toHaveTextContent('加力+20');
    act(() => {
      vi.advanceTimersByTime(60);
    });
    fireEvent.click(btn);
    expect(btn).toHaveTextContent('加力+30');
    expect(commitSpy).not.toHaveBeenCalled();

    // Wait 300ms after last click -> exactly 1 debounced commit with value 30!
    act(() => {
      vi.advanceTimersByTime(310);
    });
    expect(commitSpy).toHaveBeenCalledTimes(1);
    expect(commitSpy).toHaveBeenLastCalledWith(30);

    // 5th option is capped out: one more click wraps 3 -> 0, then click once to +10
    fireEvent.click(btn);
    expect(btn).toHaveTextContent('加力0');
    fireEvent.click(btn);
    expect(btn).toHaveTextContent('加力+10');

    // Hold pointerDown for >= 400ms -> resets immediately to index 0 (加力0) and suppresses trailing click
    fireEvent.pointerDown(btn);
    act(() => {
      vi.advanceTimersByTime(420);
    });
    fireEvent.pointerUp(btn);
    fireEvent.click(btn);
    expect(btn).toHaveTextContent('加力0');
  });
});

describe('4-Beat Anti-Spoiler Combat Playback Queue (PT-E1-03 #3)', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps header enemy HP unchanged during Beats 1 & 2 and updates HP only on Beat 3 (applyFrameAtBeat: true)', async () => {
    const adapter = new WebPlatformAdapter(`test_combat_beats_${Date.now()}`);
    const reg = loadAnpingDemoRegistry();
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    // Create high-agility hero and move north to fight npc_evil_ruffian
    await store.getState().startNewGame({
      name: '陆沉',
      gender: 1,
      innate: { str: 24, agi: 26, int: 15, bon: 15 },
      seed: 20261228,
    });

    // Ensure combatSpeed is 'beat' (360ms per beat)
    store.getState().updatePreferences({ combatSpeed: 'beat' });
    store.getState().dispatchCommand({
      type: 'MOVE',
      targetNodeId: 'anping_north_road',
      dir: 'north',
    });

    render(<App store={store} />);

    // Start spar combat and fast-forward opening if enemy acted first
    act(() => {
      store.getState().dispatchCommand({
        type: 'START_COMBAT',
        npcId: 'npc_evil_ruffian',
        mode: 'spar',
      });
      store.getState().fastForwardBeats();
    });

    const hpBeforeAttack = store.getState().committedState!.activeCombat!.enemyHp;
    const wordBefore = getExternalInjuryShort(hpBeforeAttack, 85, reg);
    expect(wordBefore).toBe('气息匀长');
    expect(screen.getByTestId('combat-enemy-line').querySelectorAll('.vs-bar, .vs-fill, .vs-cap')).toHaveLength(0);
    expect(screen.getByTestId('combat-enemy-line').textContent).toContain(wordBefore);
    expect(screen.getByTestId('combat-enemy-line').textContent).not.toMatch(/血\s*\d+\/\d+/);

    // Execute attack steps until we land a strike that deals > 0 damage
    let hpAfterAttack = hpBeforeAttack;
    let safety = 0;
    while (hpAfterAttack === hpBeforeAttack && safety < 10) {
      safety += 1;
      act(() => {
        store.getState().fastForwardBeats();
        store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
      });
      hpAfterAttack = store.getState().committedState!.activeCombat?.enemyHp ?? 0;
      if (hpAfterAttack === hpBeforeAttack) {
        act(() => {
          store.getState().fastForwardBeats();
        });
      }
    }

    expect(hpAfterAttack).toBeLessThan(hpBeforeAttack);
    const wordAfter = getExternalInjuryShort(hpAfterAttack, 85, reg);
    expect(wordAfter).not.toBe(wordBefore);

    // At t = 0ms (Beat 1 opening): header MUST STILL show pre-strike wordBefore (zero spoiler!)
    expect(store.getState().isPlayingBeats).toBe(true);
    expect(screen.getByTestId('combat-enemy-line').textContent).toContain(wordBefore);
    expect(screen.getByTestId('combat-enemy-line').textContent).not.toContain(wordAfter);

    // Advance 360ms -> Beat 2 (exchange): header MUST STILL show wordBefore!
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByTestId('combat-enemy-line').textContent).toContain(wordBefore);
    expect(screen.getByTestId('combat-enemy-line').textContent).not.toContain(wordAfter);

    // Advance another 360ms -> Beat 3 (impact, applyFrameAtBeat: true): header now updates to wordAfter with 0 bars!
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByTestId('combat-enemy-line').textContent).toContain(wordAfter);
    expect(screen.getByTestId('combat-enemy-line').querySelectorAll('.vs-bar, .vs-fill, .vs-cap')).toHaveLength(0);

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });
});
