import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { createNewGame, type GameCommand, type TextBlock } from '@wuxia/engine';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_UI_PREFERENCES } from '../src/platform/storage.js';
import {
  applyExplorationStageBlocks,
  MAX_ROOM_FEEDBACK_BLOCKS,
} from '../src/store/gameStore.js';
import { PureTextScrollStage } from '../src/ui/PureTextScrollStage.js';
import {
  findVoronoiNearestTarget,
  VORONOI_MAX_RADIUS_PX,
  type RectBox,
  type VoronoiCandidate,
} from '../src/ui/voronoiTouch.js';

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

describe('Voronoi 22px Nearest-Centroid Touch Delegation (PT-E1-01)', () => {
  it('cleanly bisects vertically adjacent lines (30.6px line-height -> 15.3px midline) with zero overlap and misses beyond 22px', () => {
    // 17px font * 1.80 line-height = 30.6px vertical pitch:
    // Line 1 glyph box: top=100, bottom=117 (center y=108.5)
    // Line 2 glyph box: top=130.6, bottom=147.6 (center y=139.1)
    // Exact perpendicular midline between Line 1 bottom (117) and Line 2 top (130.6) is y = 123.8!
    const candidates: VoronoiCandidate<string>[] = [
      {
        id: 'line1_well',
        payload: 'drink_anping_well',
        rects: [{ left: 80, top: 100, right: 131, bottom: 117 }],
      },
      {
        id: 'line2_chest',
        payload: 'open_inn_wooden_chest',
        rects: [{ left: 80, top: 130.6, right: 148, bottom: 147.6 }],
      },
    ];

    // Tap slightly above inter-line bisector (y = 123.0 -> 6.0px from Line 1, 7.6px from Line 2)
    const hitUpper = findVoronoiNearestTarget(105, 123.0, candidates, VORONOI_MAX_RADIUS_PX);
    expect(hitUpper?.payload).toBe('drink_anping_well');

    // Tap slightly below inter-line bisector (y = 124.6 -> 7.6px from Line 1, 6.0px from Line 2)
    const hitLower = findVoronoiNearestTarget(105, 124.6, candidates, VORONOI_MAX_RADIUS_PX);
    expect(hitLower?.payload).toBe('open_inn_wooden_chest');

    // Tap 20px above isolated Line 1 top (y = 80 -> edgeDist = 20px <= 22px) -> hits Line 1
    const hitTopCushion = findVoronoiNearestTarget(105, 80, candidates, VORONOI_MAX_RADIUS_PX);
    expect(hitTopCushion?.payload).toBe('drink_anping_well');

    // Tap 23px above Line 1 top (y = 77 -> edgeDist = 23px > 22px) -> safe miss!
    const missFar = findVoronoiNearestTarget(105, 77, candidates, VORONOI_MAX_RADIUS_PX);
    expect(missFar).toBeNull();
  });

  it('handles wrapped multi-rect inline spans and delegates container clicks accurately in PureTextScrollStage', () => {
    const reg = loadAnpingDemoRegistry();
    const state = createNewGame(
      { name: '陆沉', gender: 1, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 42 },
      reg,
    );
    const dispatched: GameCommand[] = [];

    const blocks: TextBlock[] = [
      {
        id: 'b_room',
        seq: 1,
        kind: 'room_header',
        spans: [
          { kind: 'plain', text: '青石街口立着【' },
          {
            kind: 'inspect_link',
            text: '老水井',
            command: { type: 'INSPECT_SCENE_OBJECT', actionId: 'drink_anping_well' },
          },
          { kind: 'plain', text: '】，堂内搁着【' },
          {
            kind: 'inspect_link',
            text: '斑驳木箱',
            command: { type: 'INSPECT_SCENE_OBJECT', actionId: 'open_inn_wooden_chest' },
          },
          { kind: 'plain', text: '】。' },
        ],
      },
    ];

    render(
      <PureTextScrollStage
        blocks={blocks}
        beatProgress={{}}
        isReviewing={false}
        isPlayingBeats={false}
        isCombatDisplayActive={false}
        committedState={state}
        registry={reg}
        prefs={DEFAULT_UI_PREFERENCES}
        onSetReviewing={() => {}}
        onDispatchCommand={(cmd) => dispatched.push(cmd)}
        onFastForwardBeats={() => {}}
      />,
    );

    const stage = screen.getByTestId('pure-text-scroll-stage');
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(
      makeDomRect({ left: 0, top: 56, right: 360, bottom: 684 }),
    );

    const wellSpan = screen.getByText('老水井');
    const chestSpan = screen.getByText('斑驳木箱');

    vi.spyOn(wellSpan, 'getClientRects').mockReturnValue([
      makeDomRect({ left: 100, top: 100, right: 151, bottom: 117 }),
    ] as unknown as DOMRectList);
    vi.spyOn(chestSpan, 'getClientRects').mockReturnValue([
      makeDomRect({ left: 100, top: 130.6, right: 168, bottom: 147.6 }),
    ] as unknown as DOMRectList);

    // Click in blank gap closer to 老水井 (y = 122)
    fireEvent.click(stage, { clientX: 120, clientY: 122 });
    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]).toEqual({
      type: 'INSPECT_SCENE_OBJECT',
      actionId: 'drink_anping_well',
    });

    // Click in blank gap closer to 斑驳木箱 (y = 126)
    fireEvent.click(stage, { clientX: 120, clientY: 126 });
    expect(dispatched).toHaveLength(2);
    expect(dispatched[1]).toEqual({
      type: 'INSPECT_SCENE_OBJECT',
      actionId: 'open_inn_wooden_chest',
    });

    // Click far away in empty margin (x = 300, y = 400) -> 0 accidental triggers
    fireEvent.click(stage, { clientX: 300, clientY: 400 });
    expect(dispatched).toHaveLength(2);
  });
});

describe('Single-Frame Exploration Stage Focus & replaceKey overwrite (AUD-10 / V11-E1-03)', () => {
  it('anchors stageBlocks[0] to room_header, replaces room_header in place on LOOK, caps feedbacks at 3 FIFO, and overwrites matching replaceKey', () => {
    const roomBrief: TextBlock = {
      id: 'room_1',
      seq: 1,
      kind: 'room_header',
      spans: [{ kind: 'emphasis', text: '【安平镇西街】' }, { kind: 'plain', text: '· 见：1人' }],
    };
    const roomFull: TextBlock = {
      id: 'room_2',
      seq: 2,
      kind: 'room_header',
      spans: [{ kind: 'emphasis', text: '【安平镇西街】' }, { kind: 'plain', text: '\n青石长街详景。' }],
    };
    const makeFeedback = (i: number, replaceKey?: string): TextBlock => ({
      id: `fb_${i}`,
      seq: i + 10,
      kind: 'narration',
      ...(replaceKey ? { replaceKey } : {}),
      spans: [{ kind: 'plain', text: `反馈 ${i}` }],
    });

    let stage = applyExplorationStageBlocks([], [roomBrief, makeFeedback(1)]);
    expect(stage).toHaveLength(2);
    expect(stage[0]?.kind).toBe('room_header');

    // LOOK replaces stageBlocks[0] in place without creating duplicate headers
    stage = applyExplorationStageBlocks(stage, [roomFull]);
    expect(stage).toHaveLength(2);
    expect(stage[0]?.id).toBe('room_1');
    expect(stage[0]?.spans[1]?.text).toContain('青石长街详景');

    // Appending 4 more feedbacks keeps room_header at [0] and caps feedbacks at MAX_ROOM_FEEDBACK_BLOCKS (3) FIFO
    for (let i = 2; i <= 5; i += 1) {
      stage = applyExplorationStageBlocks(stage, [makeFeedback(i)]);
    }
    expect(stage).toHaveLength(1 + MAX_ROOM_FEEDBACK_BLOCKS);
    expect(stage[0]?.kind).toBe('room_header');
    expect(stage.slice(1).map((b) => b.id)).toEqual(['fb_3', 'fb_4', 'fb_5']);

    // Same replaceKey updates existing feedback slot in place while preserving stable DOM id
    stage = applyExplorationStageBlocks(stage, [makeFeedback(10, 'cultivate_live')]);
    expect(stage.slice(1).map((b) => b.id)).toEqual(['fb_4', 'fb_5', 'fb_10']);
    stage = applyExplorationStageBlocks(stage, [
      {
        id: 'fb_11_new',
        seq: 99,
        kind: 'system_notice',
        replaceKey: 'cultivate_live',
        spans: [{ kind: 'emphasis', text: '打坐 6 次：内力上限 25 → 26' }],
      },
    ]);
    expect(stage.slice(1).map((b) => b.id)).toEqual(['fb_4', 'fb_5', 'fb_10']);
    expect(stage[3]?.spans[0]?.text).toContain('内力上限 25 → 26');
  });

  it('detects >48px scroll-up into .is-reviewing and pins back to bottom upon clicking [回到当下]', () => {
    const reg = loadAnpingDemoRegistry();
    const state = createNewGame(
      { name: '陆沉', gender: 1, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 7 },
      reg,
    );
    const onSetReviewing = vi.fn();

    const blocks: TextBlock[] = [
      { id: 'b1', seq: 1, kind: 'narration', spans: [{ kind: 'plain', text: '旧事一' }] },
      { id: 'b2', seq: 2, kind: 'narration', spans: [{ kind: 'plain', text: '新事二' }] },
    ];

    const { rerender } = render(
      <PureTextScrollStage
        blocks={blocks}
        beatProgress={{}}
        isReviewing={false}
        isPlayingBeats={false}
        isCombatDisplayActive={false}
        committedState={state}
        registry={reg}
        prefs={DEFAULT_UI_PREFERENCES}
        onSetReviewing={onSetReviewing}
        onDispatchCommand={() => {}}
        onFastForwardBeats={() => {}}
      />,
    );

    const stage = screen.getByTestId('pure-text-scroll-stage');
    Object.defineProperty(stage, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(stage, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(stage, 'scrollTop', { value: 600, writable: true, configurable: true });

    // distFromBottom = 1200 - 600 - 500 = 100 > 48 -> triggers isReviewing = true
    fireEvent.scroll(stage);
    expect(onSetReviewing).toHaveBeenCalledWith(true);

    rerender(
      <PureTextScrollStage
        blocks={blocks}
        beatProgress={{}}
        isReviewing={true}
        isPlayingBeats={false}
        isCombatDisplayActive={false}
        committedState={state}
        registry={reg}
        prefs={DEFAULT_UI_PREFERENCES}
        onSetReviewing={onSetReviewing}
        onDispatchCommand={() => {}}
        onFastForwardBeats={() => {}}
      />,
    );

    const backBtn = screen.getByTestId('back-to-present-btn');
    fireEvent.click(backBtn);
    expect(onSetReviewing).toHaveBeenLastCalledWith(false);
    expect(stage.scrollTop).toBe(1200);
  });
});
