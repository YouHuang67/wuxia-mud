import type { ContentRegistry } from '@wuxia/content-schema';
import {
  formatCompactNumber,
  selectDialogueTextFrame,
  selectNpcTextSheet,
  type GameCommand,
  type GameState,
  type TextBlock,
} from '@wuxia/engine';
import { Fragment, useEffect, useLayoutEffect, useRef } from 'react';
import type React from 'react';
import type { UiPreferences } from '../platform/storage.js';
import type { NpcDrawerFocusSection, PostCombatReplayMeta } from '../store/gameStore.js';
import { bn, dv, dvt, fr, sn } from './CyclingTextControl.js';
import { renderTextBlock } from './TextBlockView.js';
import { onActivateKey } from './TextSpanButton.js';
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
  postRep?: PostCombatReplayMeta | null;
  onSetReviewing: (reviewing: boolean) => void;
  onDispatchCommand: (command: GameCommand) => void;
  onFastForwardBeats: () => void;
  onOpenReplay?: (battleId: string) => void;
  onOpenNpcFromDialogue?: (npcId: string, focusSection?: NpcDrawerFocusSection) => void;
}

export const REVIEW_SCROLL_THRESHOLD_PX = 48;
const V_SEL = '[data-voronoi-target="true"],[data-voronoi-disabled="true"]';
type ScrollTrack = [number, number, number, boolean, number, boolean, boolean, boolean, readonly [number, number] | null];

function pinEl(el: HTMLDivElement, t: ScrollTrack) {
  el.scrollTop = el.scrollHeight;
  if (el.scrollHeight > 0) {
    if (t[4]) cancelAnimationFrame?.(t[4]);
    t[4] = requestAnimationFrame?.(() => { t[4] = 0; t[3] = false; }) ?? 0;
    t[3] = Boolean(t[4]);
  }
  t[0] = el.scrollTop;
  t[1] = el.scrollHeight;
  t[2] = el.clientHeight;
}

export function PureTextScrollStage({
  blocks,
  beatProgress,
  isReviewing,
  isPlayingBeats,
  isCombatDisplayActive,
  hidden,
  committedState,
  registry,
  prefs,
  postRep,
  onSetReviewing,
  onDispatchCommand,
  onFastForwardBeats,
  onOpenReplay,
  onOpenNpcFromDialogue,
}: PureTextScrollStageProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const t = useRef<ScrollTrack>([0, 0, 0, false, 0, false, false, false, null]).current;
  t[5] = isReviewing;

  const isPostCombatChoice = committedState?.activeCombat?.phase === 'post_combat_choice';

  useLayoutEffect(() => {
    const wasHidden = t[6];
    t[6] = Boolean(hidden);
    const forcePin = isPostCombatChoice && !t[7];
    t[7] = isPostCombatChoice;
    if (forcePin && t[5]) onSetReviewing(false);
    const el = containerRef.current;
    if (el && !hidden) {
      if (!isReviewing || forcePin) pinEl(el, t);
      else {
        if (wasHidden && t[0] > 0) el.scrollTop = t[0];
        if (el.clientHeight > 0 && el.scrollHeight - el.scrollTop - el.clientHeight <= REVIEW_SCROLL_THRESHOLD_PX) onSetReviewing(false);
      }
    }
  }, [blocks, beatProgress, isReviewing, hidden, isPostCombatChoice, onSetReviewing, t]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const repin = () => { if (!t[6] && !t[5]) pinEl(el, t); };
    const mo = window.MutationObserver ? new MutationObserver(repin) : null;
    mo?.observe(el, { childList: true, subtree: true, characterData: true });
    const ro = window.ResizeObserver ? new ResizeObserver(repin) : null;
    ro?.observe(el);
    return () => {
      mo?.disconnect();
      ro?.disconnect();
      if (t[4]) { cancelAnimationFrame?.(t[4]); t[4] = 0; }
    };
  }, [t]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (hidden || !el) return;
    const { scrollTop: st, scrollHeight: sh, clientHeight: ch } = el;
    const nextRev = sh - st - ch > REVIEW_SCROLL_THRESHOLD_PX;
    if (nextRev && !isReviewing && st >= t[0] - 2 && (t[3] || (t[1] > 0 && sh > t[1]) || (t[2] > 0 && ch < t[2]))) return pinEl(el, t);
    t[3] = false;
    t[0] = st;
    t[1] = sh;
    t[2] = ch;
    if (nextRev !== isReviewing) onSetReviewing(nextRev);
  };

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const targetEl = e.target;
    if (
      targetEl instanceof Element &&
      targetEl !== el &&
      targetEl.closest(`button,a,input,textarea,select,label,${V_SEL},[aria-disabled="true"],[data-confirm-control="true"],.tsb`)
    ) return;
    if (t[8]) {
      const [dx, dy] = t[8];
      t[8] = null;
      if (Math.hypot(e.clientX - dx, e.clientY - dy) > 12) return;
    }
    if (window.getSelection?.()?.toString().trim()) return;

    const cRect = el.getBoundingClientRect();
    const candidates: VoronoiCandidate<HTMLElement>[] = [];
    el.querySelectorAll<HTMLElement>(V_SEL).forEach((node, i) => {
      const rects = extractVisibleClientRects(node, cRect);
      const ga = (k: string) => node.getAttribute(k);
      if (rects.length) candidates.push({ id: ga('data-voronoi-id') ?? `v_${i}`, payload: node, rects, disabled: ga('aria-disabled') === 'true' || ga('data-voronoi-disabled') === 'true' });
    });

    const hit = findVoronoiNearestTarget(e.clientX, e.clientY, candidates, VORONOI_MAX_RADIUS_PX);
    if (hit) { if (!hit.disabled) hit.payload.click(); return; }
    if (isPlayingBeats) return onFastForwardBeats();
    if (committedState?.activeDialogue && selectDialogueTextFrame(committedState, registry)?.hasMoreLines) {
      onDispatchCommand({ type: 'ADVANCE_DIALOGUE' });
    }
  };

  let latestPromptIdx = -1;
  let latestRoomHeaderIdx = -1;
  blocks.forEach((b, i) => {
    if (b.kind === 'prompt_choices') latestPromptIdx = i;
    if (b.kind === 'room_header') latestRoomHeaderIdx = i;
  });

  let dlgNpcId = '';
  const dialogueShortcuts: Array<readonly [NpcDrawerFocusSection, string]> = [];
  const df = committedState?.activeDialogue && !isCombatDisplayActive && onOpenNpcFromDialogue ? selectDialogueTextFrame(committedState, registry) : null;
  const ns = df && !df.hasMoreLines ? selectNpcTextSheet(committedState!, df.npcId, registry) : null;
  if (ns && !ns.killed) {
    dlgNpcId = ns.npcId;
    const nm = ns.name;
    const add = (sec: NpcDrawerFocusSection, label: string) => dialogueShortcuts.push([sec, label]);
    if (ns.teachableSkills.length) {
      const n = ns.teachableSkills.filter((sk) => sk.canLearn).length;
      add('learn', `${n ? `向【${nm}】学武（可学 ${n} 门` : `查看【${nm}】可授武功（${ns.teachableSkills.length} 门`} · 潜能 ${formatCompactNumber(committedState!.player.potential)}）`);
    }
    if (ns.forge) add('forge', `${ns.forge.pendingWeapon ? '比对出炉' : ns.forge.hasCustomWeapon ? '重铸本命' : '铸造本命'}神兵`);
    if (ns.bountyBoard) add('bounty', ns.actions.some((a) => a.command.type === 'CLAIM_BOUNTY') ? `向【${nm}】领取悬赏奖励` : `查看【${nm}】${ns.bountyBoard === 'evil' ? '暗榜' : '悬赏'}`);
    if (ns.shop?.buyItems.length) add('shop_buy', `查看【${nm}】货架（${ns.shop.buyItems.length} 件）`);
    if (ns.shop?.canPawnSell) add('shop_pawn', `去【${nm}】处典当换银`);
  }

  const rep = !isCombatDisplayActive && postRep?.rounds && onOpenReplay ? postRep : null;

  return (
    <main
      ref={containerRef}
      className={`sst${isReviewing ? ' is-reviewing' : ''}${isCombatDisplayActive ? ' is-combat' : ''}`}
      style={{ ['--font-size-body' as string]: `${prefs.fontSizeBody}px`, ...(hidden ? { display: 'none' } : {}) }}
      data-testid="pure-text-scroll-stage"
      onScroll={handleScroll}
      onPointerDown={(e) => { t[8] = [e.clientX, e.clientY]; }}
      onClick={handleContainerClick}
    >
      {blocks.map((block, idx) => (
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
          {rep && block.id === rep.afterId
            ? dv(
                'tbk i-sn',
                <span
                  role="button"
                  tabIndex={0}
                  data-voronoi-target="true"
                  data-voronoi-id={`post_replay_${rep.bid}`}
                  data-testid="post-combat-inline-replay-btn"
                  className="span-entity-link"
                  onClick={(e) => { e.stopPropagation(); onOpenReplay!(rep.bid); }}
                  onKeyDown={onActivateKey(() => onOpenReplay!(rep.bid))}
                >
                  {`回放本战（${rep.rounds}合）`}
                </span>,
              )
            : null}
        </Fragment>
      ))}

      {dialogueShortcuts.length
        ? dvt(
            'dsb',
            'dialogue-service-bar',
            dialogueShortcuts.slice(0, 2).map(([sec, label], idx) =>
              bn(
                'dl-btn',
                fr(sn('dialogue-service-label', label), <span aria-hidden="true" className="dialogue-service-arrow">→</span>),
                (e) => { e.stopPropagation(); onOpenNpcFromDialogue!(dlgNpcId, sec); },
                `dialogue-shortcut-${sec}`,
                { k: sec, c: idx === 0 ? 'is-primary' : undefined },
              ),
            ),
          )
        : null}

      {isReviewing
        ? dv(
            'bp-bar',
            bn(
              'bpb',
              '回到当下',
              (e) => {
                e.stopPropagation();
                onSetReviewing(false);
                if (containerRef.current) pinEl(containerRef.current, t);
              },
              'back-to-present-btn',
            ),
          )
        : null}
    </main>
  );
}
