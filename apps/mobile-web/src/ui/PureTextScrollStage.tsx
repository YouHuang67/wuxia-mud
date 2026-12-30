import type { ContentRegistry } from '@wuxia/content-schema';
import {
  selectDialogueTextFrame,
  type ConfirmSpec,
  type GameCommand,
  type GameState,
  type TextBlock,
} from '@wuxia/engine';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type React from 'react';
import type { UiPreferences } from '../platform/storage.js';
import type { PostCombatReplayMeta } from '../store/gameStore.js';
import { TextBlockView } from './TextBlockView.js';
import { TwoStepConfirmPrompt } from './TwoStepConfirmPrompt.js';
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
  postCombatReplayMeta?: PostCombatReplayMeta | null;
  externalConfirmRequest?: { seq: number; command: GameCommand; spec: ConfirmSpec } | null;
  onSetReviewing: (reviewing: boolean) => void;
  onDispatchCommand: (command: GameCommand) => void;
  onStudyManualBatch?: (itemId: string, skillId?: string) => void;
  onCancelExternalConfirm?: () => void;
  onFastForwardBeats: () => void;
  onOpenReplay?: (battleId: string) => void;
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
  postCombatReplayMeta = null,
  externalConfirmRequest,
  onSetReviewing,
  onDispatchCommand,
  onStudyManualBatch,
  onCancelExternalConfirm,
  onFastForwardBeats,
  onOpenReplay,
}: PureTextScrollStageProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const downPosRef = useRef<{ x: number; y: number } | null>(null);
  const trackRef = useRef({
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
  trackRef.current.rev = isReviewing;
  trackRef.current.hid = hidden;

  const pinToBottom = useCallback((el: HTMLDivElement) => {
    const t = trackRef.current;
    if (el.scrollHeight > 0) {
      t.prog = true;
      el.scrollTop = el.scrollHeight;
      if (t.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(t.raf);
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
    const t = trackRef.current;
    const forcePin = (isPostCombatChoice && !t.post) || (extSeq > 0 && extSeq !== t.extSeq);
    t.post = isPostCombatChoice;
    t.extSeq = extSeq;
    if (forcePin && t.rev) onSetReviewing(false);
    const el = containerRef.current;
    if (el && !hidden && (!isReviewing || forcePin)) pinToBottom(el);
  }, [blocks, beatProgress, isReviewing, hidden, isPostCombatChoice, extSeq, onSetReviewing, pinToBottom]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const repin = () => {
      const t = trackRef.current;
      if (!t.hid && !t.rev) pinToBottom(el);
    };
    const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(repin) : null;
    mo?.observe(el, { childList: true, subtree: true, characterData: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(repin) : null;
    ro?.observe(el);
    return () => {
      mo?.disconnect();
      ro?.disconnect();
      const t = trackRef.current;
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
    const t = trackRef.current;
    const nextRev = el.scrollHeight - el.scrollTop - el.clientHeight > REVIEW_SCROLL_THRESHOLD_PX;
    if (
      nextRev &&
      !isReviewing &&
      el.scrollTop >= t.top - 2 &&
      (t.prog || (t.sh > 0 && el.scrollHeight > t.sh) || (t.ch > 0 && el.clientHeight < t.ch))
    ) {
      pinToBottom(el);
      return;
    }
    t.prog = false;
    t.top = el.scrollTop;
    t.sh = el.scrollHeight;
    t.ch = el.clientHeight;
    if (nextRev !== isReviewing) onSetReviewing(nextRev);
  };

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;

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

    if (downPosRef.current) {
      const moved = Math.hypot(e.clientX - downPosRef.current.x, e.clientY - downPosRef.current.y);
      downPosRef.current = null;
      if (moved > 12) return;
    }

    if (typeof window !== 'undefined' && window.getSelection?.()?.toString().trim()) return;

    const cRect = el.getBoundingClientRect();
    const nodes = el.querySelectorAll<HTMLElement>(
      '[data-voronoi-target="true"], [data-voronoi-disabled="true"]',
    );
    const candidates: VoronoiCandidate<HTMLElement>[] = [];
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i]!;
      const rects = extractVisibleClientRects(node, cRect);
      if (rects.length === 0) continue;
      candidates.push({
        id: node.getAttribute('data-voronoi-id') ?? `v_${i}`,
        payload: node,
        rects,
        disabled:
          node.getAttribute('aria-disabled') === 'true' ||
          node.getAttribute('data-voronoi-disabled') === 'true',
      });
    }

    const hit = findVoronoiNearestTarget(e.clientX, e.clientY, candidates, VORONOI_MAX_RADIUS_PX);
    if (hit) {
      if (!hit.disabled) hit.payload.click();
      return;
    }

    if (isPlayingBeats) {
      onFastForwardBeats();
      return;
    }

    if (committedState?.activeDialogue && selectDialogueTextFrame(committedState, registry)?.hasMoreLines) {
      onDispatchCommand({ type: 'ADVANCE_DIALOGUE' });
    }
  };

  let latestPromptIdx = -1;
  let latestRoomHeaderIdx = -1;
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    if (latestPromptIdx < 0 && blocks[i]?.kind === 'prompt_choices') latestPromptIdx = i;
    if (latestRoomHeaderIdx < 0 && blocks[i]?.kind === 'room_header') latestRoomHeaderIdx = i;
    if (latestPromptIdx >= 0 && latestRoomHeaderIdx >= 0) break;
  }

  const handledByPromptBlock =
    latestPromptIdx >= 0 &&
    Boolean(committedState?.activeDialogue || committedState?.activeCombat?.phase === 'post_combat_choice') &&
    Boolean(
      externalConfirmRequest &&
        blocks[latestPromptIdx]?.spans.some(
          (sp) =>
            Boolean(sp.confirmSpec) &&
            Boolean(sp.command) &&
            JSON.stringify(sp.command) === JSON.stringify(externalConfirmRequest.command),
        ),
    );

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
      onPointerDown={(e) => {
        downPosRef.current = { x: e.clientX, y: e.clientY };
      }}
      onClick={handleContainerClick}
    >
      {blocks.map((block, idx) => {
        const visibleBeats = beatProgress[block.id];
        const showInlineReplay =
          !isCombatDisplayActive &&
          postCombatReplayMeta !== null &&
          postCombatReplayMeta.roundCount > 0 &&
          block.id === postCombatReplayMeta.afterBlockId &&
          Boolean(onOpenReplay);

        return (
          <Fragment key={block.id}>
            <TextBlockView
              block={block}
              ageTier={0}
              textFade={prefs.textFade}
              {...(visibleBeats !== undefined ? { visibleBeatCount: visibleBeats } : {})}
              isLatestPromptBlock={idx === latestPromptIdx}
              isLatestRoomHeader={idx === latestRoomHeaderIdx}
              isCombatDisplayActive={isCombatDisplayActive}
              committedState={committedState}
              {...(idx === latestPromptIdx && handledByPromptBlock && externalConfirmRequest
                ? { externalConfirmRequest }
                : {})}
              onDispatchCommand={onDispatchCommand}
            />
            {showInlineReplay && postCombatReplayMeta && onOpenReplay ? (
              <div className="text-block is-system-notice">
                <span
                  role="button"
                  tabIndex={0}
                  data-voronoi-target="true"
                  data-voronoi-id={`post_replay_${postCombatReplayMeta.battleId}`}
                  data-testid="post-combat-inline-replay-btn"
                  className="span-entity-link"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenReplay(postCombatReplayMeta.battleId);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenReplay(postCombatReplayMeta.battleId);
                    }
                  }}
                >
                  回放本战（{postCombatReplayMeta.roundCount}合）
                </span>
              </div>
            ) : null}
          </Fragment>
        );
      })}

      {externalConfirmRequest && !handledByPromptBlock ? (
        <TwoStepConfirmPrompt
          key={`ext_cmd_${externalConfirmRequest.seq}`}
          mode="direct"
          testIdPrefix="cmd-external-confirm"
          confirmSpec={externalConfirmRequest.spec}
          onCancel={() => onCancelExternalConfirm?.()}
          onConfirm={() => {
            const cmd = externalConfirmRequest.command;
            onCancelExternalConfirm?.();
            if (cmd.type === 'STUDY_MANUAL' && cmd.maxSteps === undefined && onStudyManualBatch) {
              onStudyManualBatch(cmd.itemId, cmd.skillId);
            } else {
              onDispatchCommand(cmd);
            }
          }}
        />
      ) : null}

      {isReviewing ? (
        <div className={`back-to-present-bar ${prefs.handMode === 'left' ? 'is-left' : 'is-right'}`}>
          <button
            type="button"
            className="back-to-present-btn"
            data-testid="back-to-present-btn"
            onClick={(e) => {
              e.stopPropagation();
              onSetReviewing(false);
              if (containerRef.current) pinToBottom(containerRef.current);
            }}
          >
            回到当下
          </button>
        </div>
      ) : null}
    </main>
  );
}
