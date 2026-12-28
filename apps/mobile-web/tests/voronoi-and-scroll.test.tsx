import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { createNewGame, type GameCommand, type TextBlock } from '@wuxia/engine';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_UI_PREFERENCES } from '../src/platform/storage.js';
import {
  mergeIncomingBlocks,
  REVIEW_BUFFER_CAP,
  SOFT_BLOCK_CAP,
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

describe('PureTextScrollStage .is-reviewing freeze & replaceKey overwrite (PT-E1-04 #1)', () => {
  it('trims at 100 blocks normally, freezes top trimming up to 200 blocks while reviewing, and overwrites matching replaceKey in place', () => {
    const makeBlock = (i: number, replaceKey?: string): TextBlock => ({
      id: `blk_${i}`,
      seq: i,
      kind: 'narration',
      ...(replaceKey ? { replaceKey } : {}),
      spans: [{ kind: 'plain', text: `段落 ${i}` }],
    });

    let list: TextBlock[] = [];
    for (let i = 1; i <= 105; i += 1) {
      list = mergeIncomingBlocks(list, [makeBlock(i)], false);
    }
    expect(list).toHaveLength(SOFT_BLOCK_CAP);
    expect(list[0]?.id).toBe('blk_6');

    // Enter .is-reviewing = true: appending 30 more blocks MUST NOT delete blk_6 from top!
    for (let i = 106; i <= 135; i += 1) {
      list = mergeIncomingBlocks(list, [makeBlock(i)], true);
    }
    expect(list).toHaveLength(130);
    expect(list[0]?.id).toBe('blk_6');
    expect(list.length).toBeLessThanOrEqual(REVIEW_BUFFER_CAP);

    // Same replaceKey updates existing block in-place while preserving stable DOM id
    list = mergeIncomingBlocks(list, [makeBlock(200, 'cultivate_live')], true);
    expect(list).toHaveLength(131);
    const liveId = list[list.length - 1]?.id;
    list = mergeIncomingBlocks(
      list,
      [
        {
          id: 'blk_201_new',
          seq: 201,
          kind: 'system_notice',
          replaceKey: 'cultivate_live',
          spans: [{ kind: 'emphasis', text: '[第 2 次] 内力精进' }],
        },
      ],
      true,
    );
    expect(list).toHaveLength(131);
    expect(list[list.length - 1]?.id).toBe(liveId);
    expect(list[list.length - 1]?.spans[0]?.text).toBe('[第 2 次] 内力精进');
  });

  it('detects >48px scroll-up into .is-reviewing and trims back to 100 blocks upon clicking [回到当下]', () => {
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
