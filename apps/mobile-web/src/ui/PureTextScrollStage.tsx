import type { ContentRegistry } from '@wuxia/content-schema';
import {
  formatCompactNumber,
  selectDialogueTextFrame,
  selectNpcTextSheet,
  type GameCommand,
  type GameState,
  type TextBlock,
} from '@wuxia/engine';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type React from 'react';
import type { UiPreferences } from '../platform/storage.js';
import type { NpcDrawerFocusSection, PostCombatReplayMeta } from '../store/gameStore.js';
import { renderTextBlock } from './TextBlockView.js';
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
  onSetReviewing: (reviewing: boolean) => void;
  onDispatchCommand: (command: GameCommand) => void;
  onFastForwardBeats: () => void;
  onOpenReplay?: (battleId: string) => void;
  onOpenNpcFromDialogue?: (npcId: string, focusSection?: NpcDrawerFocusSection) => void;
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
  onSetReviewing,
  onDispatchCommand,
  onFastForwardBeats,
  onOpenReplay,
  onOpenNpcFromDialogue,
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
  });
  trackRef.current.rev = isReviewing;
  trackRef.current.hid = hidden;

  const pinToBottom = useCallback((el: HTMLDivElement) => {
    const t = trackRef.current;
    if (el.scrollHeight > 0) {
      t.prog = true;
      el.scrollTop = el.scrollHeight;
      if (t.raf) cancelAnimationFrame?.(t.raf);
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

  useLayoutEffect(() => {
    const t = trackRef.current;
    const forcePin = isPostCombatChoice && !t.post;
    t.post = isPostCombatChoice;
    if (forcePin && t.rev) onSetReviewing(false);
    const el = containerRef.current;
    if (el && !hidden && (!isReviewing || forcePin)) pinToBottom(el);
  }, [blocks, beatProgress, isReviewing, hidden, isPostCombatChoice, onSetReviewing, pinToBottom]);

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

  let dlgNpcId = '';
  const dialogueShortcuts: Array<readonly [NpcDrawerFocusSection, string]> = [];
  if (committedState?.activeDialogue && !isCombatDisplayActive && onOpenNpcFromDialogue) {
    const dlgFrame = selectDialogueTextFrame(committedState, registry);
    const npcSheet = dlgFrame && !dlgFrame.hasMoreLines ? selectNpcTextSheet(committedState, dlgFrame.npcId, registry) : null;
    if (npcSheet && !npcSheet.killed) {
      dlgNpcId = npcSheet.npcId;
      const add = (sec: NpcDrawerFocusSection, label: string) => dialogueShortcuts.push([sec, label]);
      if (npcSheet.teachableSkills.length > 0) {
        const n = npcSheet.teachableSkills.filter((sk) => sk.canLearn).length;
        const pot = formatCompactNumber(committedState.player.potential);
        add(
          'learn',
          n > 0
            ? `向【${npcSheet.name}】学武（可学 ${n} 门 · 潜能 ${pot}）`
            : `查看【${npcSheet.name}】可授武功（${npcSheet.teachableSkills.length} 门 · 潜能 ${pot}）`,
        );
      }
      if (npcSheet.forge) {
        add(
          'forge',
          npcSheet.forge.pendingWeapon
            ? '比对出炉神兵'
            : npcSheet.forge.hasCustomWeapon
              ? '重铸本命神兵'
              : '铸造本命神兵',
        );
      }
      if (npcSheet.bountyBoard) {
        add(
          'bounty',
          npcSheet.actions.some((a) => a.command.type === 'CLAIM_BOUNTY')
            ? `向【${npcSheet.name}】领取悬赏奖励`
            : `查看【${npcSheet.name}】${npcSheet.bountyBoard === 'evil' ? '暗榜' : '悬赏'}`,
        );
      }
      if (npcSheet.shop && npcSheet.shop.buyItems.length > 0) {
        add('shop_buy', `查看【${npcSheet.name}】货架（${npcSheet.shop.buyItems.length} 件）`);
      }
      if (npcSheet.shop?.canPawnSell) {
        add('shop_pawn', `去【${npcSheet.name}】处典当换银`);
      }
    }
  }
  const visibleDialogueShortcuts = dialogueShortcuts.slice(0, 2);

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
        const showInlineReplay =
          !isCombatDisplayActive &&
          postCombatReplayMeta !== null &&
          postCombatReplayMeta.roundCount > 0 &&
          block.id === postCombatReplayMeta.afterBlockId &&
          Boolean(onOpenReplay);

        return (
          <Fragment key={block.id}>
            {renderTextBlock(
              block,
              true,
              idx === latestPromptIdx,
              idx === latestRoomHeaderIdx,
              isCombatDisplayActive,
              committedState,
              onDispatchCommand,
              beatProgress[block.id],
            )}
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

      {visibleDialogueShortcuts.length > 0 && onOpenNpcFromDialogue ? (
        <div className="dialogue-service-bar" data-testid="dialogue-service-bar">
          {visibleDialogueShortcuts.map(([sec, label], idx) => (
            <button
              key={sec}
              type="button"
              className={`dialogue-service-btn${idx === 0 ? ' is-primary' : ''}`}
              data-testid={`dialogue-shortcut-${sec}`}
              onClick={(e) => {
                e.stopPropagation();
                onOpenNpcFromDialogue(dlgNpcId, sec);
              }}
            >
              <span className="dialogue-service-label">{label}</span>
              <span aria-hidden="true" className="dialogue-service-arrow">
                →
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {isReviewing ? (
        <div className="back-to-present-bar">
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
