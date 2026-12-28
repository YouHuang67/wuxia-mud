import type { ContentRegistry } from '@wuxia/content-schema';
import {
  selectDialogueTextFrame,
  type ConfirmSpec,
  type GameCommand,
  type GameState,
  type TextBlock,
} from '@wuxia/engine';
import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { UiPreferences } from '../platform/storage.js';
import { TextBlockView } from './TextBlockView.js';
import {
  extractVisibleClientRects,
  findVoronoiNearestTarget,
  VORONOI_MAX_RADIUS_PX,
  type VoronoiCandidate,
} from './voronoiTouch.js';

export interface PureTextScrollStageProps {
  blocks: readonly TextBlock[];
  beatProgress: Readonly<Record<string, number>>;
  isReviewing: boolean;
  isPlayingBeats: boolean;
  isCombatDisplayActive: boolean;
  hidden?: boolean;
  committedState: GameState | null;
  registry: ContentRegistry;
  prefs: UiPreferences;
  externalConfirmRequest?: { seq: number; command: GameCommand; spec: ConfirmSpec } | null;
  onSetReviewing: (reviewing: boolean) => void;
  onDispatchCommand: (command: GameCommand) => void;
  onFastForwardBeats: () => void;
}

export const REVIEW_SCROLL_THRESHOLD_PX = 48;

export function PureTextScrollStage({
  blocks,
  beatProgress,
  isReviewing,
  isPlayingBeats,
  isCombatDisplayActive,
  hidden = false,
  committedState,
  registry,
  prefs,
  externalConfirmRequest,
  onSetReviewing,
  onDispatchCommand,
  onFastForwardBeats,
}: PureTextScrollStageProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const scrollTrackRef = useRef({
    top: 0,
    sh: 0,
    ch: 0,
    prog: false,
    raf: 0,
    rev: false,
    hid: false,
    post: false,
    extSeq: 0,
  });
  scrollTrackRef.current.rev = isReviewing;
  scrollTrackRef.current.hid = hidden;

  const pinToBottom = useCallback((el: HTMLDivElement) => {
    const t = scrollTrackRef.current;
    if (el.scrollHeight > 0) {
      t.prog = true;
      el.scrollTop = el.scrollHeight;
      if (t.raf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(t.raf);
      }
      if (typeof requestAnimationFrame === 'function') {
        t.raf = requestAnimationFrame(() => {
          t.raf = 0;
          t.prog = false;
        });
      } else {
        t.raf = 0;
        t.prog = false;
      }
    } else {
      el.scrollTop = el.scrollHeight;
    }
    t.top = el.scrollTop;
    t.sh = el.scrollHeight;
    t.ch = el.clientHeight;
  }, []);

  const isPostCombatChoice = committedState?.activeCombat?.phase === 'post_combat_choice';
  const extSeq = externalConfirmRequest?.seq ?? 0;

  useLayoutEffect(() => {
    const t = scrollTrackRef.current;
    const forcePin = (isPostCombatChoice && !t.post) || (extSeq > 0 && extSeq !== t.extSeq);
    t.post = isPostCombatChoice;
    t.extSeq = extSeq;

    if (forcePin && t.rev) {
      onSetReviewing(false);
    }
    const el = containerRef.current;
    if (el && !hidden && (!isReviewing || forcePin)) {
      pinToBottom(el);
    }
  }, [
    blocks,
    beatProgress,
    isReviewing,
    hidden,
    isPostCombatChoice,
    extSeq,
    onSetReviewing,
    pinToBottom,
  ]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const repin = () => {
      const t = scrollTrackRef.current;
      if (!t.hid && !t.rev) pinToBottom(el);
    };
    const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(repin) : null;
    mo?.observe(el, { childList: true, subtree: true, characterData: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(repin) : null;
    ro?.observe(el);
    return () => {
      mo?.disconnect();
      ro?.disconnect();
      const t = scrollTrackRef.current;
      if (t.raf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(t.raf);
        t.raf = 0;
      }
    };
  }, [pinToBottom]);

  const handleScroll = () => {
    if (hidden) return;
    const el = containerRef.current;
    if (!el) return;
    const t = scrollTrackRef.current;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nextReviewing = distFromBottom > REVIEW_SCROLL_THRESHOLD_PX;
    if (
      nextReviewing &&
      !isReviewing &&
      el.scrollTop >= t.top - 2 &&
      (t.prog ||
        (t.sh > 0 && el.scrollHeight > t.sh) ||
        (t.ch > 0 && el.clientHeight < t.ch))
    ) {
      pinToBottom(el);
      return;
    }
    t.prog = false;
    t.top = el.scrollTop;
    t.sh = el.scrollHeight;
    t.ch = el.clientHeight;
    if (nextReviewing !== isReviewing) {
      onSetReviewing(nextReviewing);
    }
  };

  const scrollToPresent = () => {
    const el = containerRef.current;
    onSetReviewing(false);
    if (el) {
      pinToBottom(el);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;

    // Guard against bubbled clicks from native controls, disabled spans, or confirm boxes (M0-W3B-E-02)
    const targetEl = e.target instanceof Element ? e.target : null;
    if (
      targetEl &&
      targetEl !== el &&
      targetEl.closest(
        'button, a, input, textarea, select, label, [data-voronoi-target="true"], [data-voronoi-disabled="true"], [aria-disabled="true"], [data-confirm-control="true"], .two-step-confirm-box',
      )
    ) {
      return;
    }

    // Ignore drag gestures
    if (pointerDownPosRef.current) {
      const moved = Math.hypot(
        e.clientX - pointerDownPosRef.current.x,
        e.clientY - pointerDownPosRef.current.y,
      );
      pointerDownPosRef.current = null;
      if (moved > 12) return;
    }

    // Ignore active text selection drags
    if (typeof window !== 'undefined' && typeof window.getSelection === 'function') {
      const sel = window.getSelection();
      if (sel && sel.toString().trim().length > 0) return;
    }

    // Container-level 22px Voronoi Nearest-Centroid Touch Delegation (including disabled cells as shields!)
    const containerRect = el.getBoundingClientRect();
    const targetNodes = Array.from(
      el.querySelectorAll<HTMLElement>(
        '[data-voronoi-target="true"], [data-voronoi-disabled="true"]',
      ),
    );

    const candidates: VoronoiCandidate<HTMLElement>[] = [];
    for (let i = 0; i < targetNodes.length; i += 1) {
      const node = targetNodes[i];
      if (!node) continue;
      const rects = extractVisibleClientRects(node, containerRect);
      if (rects.length === 0) continue;
      const isDisabled =
        node.getAttribute('aria-disabled') === 'true' ||
        node.getAttribute('data-voronoi-disabled') === 'true';
      candidates.push({
        id: node.getAttribute('data-voronoi-id') ?? `v_${i}`,
        payload: node,
        rects,
        disabled: isDisabled,
      });
    }

    const hit = findVoronoiNearestTarget(
      e.clientX,
      e.clientY,
      candidates,
      VORONOI_MAX_RADIUS_PX,
    );
    if (hit) {
      // Disabled Voronoi cell shields adjacent enabled options and consumes the tap silently
      if (!hit.disabled) {
        hit.payload.click();
      }
      return;
    }

    // Empty-space tap (> 22px from any link):
    if (isPlayingBeats) {
      onFastForwardBeats();
      return;
    }

    if (committedState?.activeDialogue) {
      const dlgVm = selectDialogueTextFrame(committedState, registry);
      if (dlgVm?.hasMoreLines) {
        onDispatchCommand({ type: 'ADVANCE_DIALOGUE' });
      }
    }
  };

  let latestPromptIdx = -1;
  let latestRoomHeaderIdx = -1;
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    if (latestPromptIdx < 0 && blocks[i]?.kind === 'prompt_choices') {
      latestPromptIdx = i;
    }
    if (latestRoomHeaderIdx < 0 && blocks[i]?.kind === 'room_header') {
      latestRoomHeaderIdx = i;
    }
    if (latestPromptIdx >= 0 && latestRoomHeaderIdx >= 0) break;
  }

  return (
    <main
      ref={containerRef}
      className={`scroll-stage${isReviewing ? ' is-reviewing' : ''}`}
      style={{
        ['--font-size-body' as string]: `${prefs.fontSizeBody}px`,
        ...(hidden ? { display: 'none' } : {}),
      }}
      data-testid="pure-text-scroll-stage"
      onScroll={handleScroll}
      onPointerDown={handlePointerDown}
      onClick={handleContainerClick}
    >
      {blocks.map((block, idx) => {
        const fromEnd = blocks.length - 1 - idx;
        const ageTier: 0 | 1 | 2 = fromEnd === 0 ? 0 : fromEnd === 1 ? 1 : 2;
        const visibleBeats = beatProgress[block.id];

        return (
          <TextBlockView
            key={block.id}
            block={block}
            ageTier={ageTier}
            textFade={prefs.textFade}
            {...(visibleBeats !== undefined ? { visibleBeatCount: visibleBeats } : {})}
            isLatestPromptBlock={idx === latestPromptIdx}
            isLatestRoomHeader={idx === latestRoomHeaderIdx}
            isCombatDisplayActive={isCombatDisplayActive}
            committedState={committedState}
            {...(idx === latestPromptIdx && externalConfirmRequest
              ? { externalConfirmRequest }
              : {})}
            onDispatchCommand={onDispatchCommand}
          />
        );
      })}

      {isReviewing ? (
        <div
          className={`back-to-present-bar ${prefs.handMode === 'left' ? 'is-left' : 'is-right'}`}
        >
          <button
            type="button"
            className="back-to-present-btn"
            data-testid="back-to-present-btn"
            onClick={(e) => {
              e.stopPropagation();
              scrollToPresent();
            }}
          >
            回到当下
          </button>
        </div>
      ) : null}
    </main>
  );
}
