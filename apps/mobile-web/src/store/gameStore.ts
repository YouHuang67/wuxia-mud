import type { ContentRegistry } from '@wuxia/content-schema';
import {
  IDLE_DENOMINATOR,
  chooseBestCombatDecision,
  clampInt,
  computeIdleRates,
  computeIdleTick,
  computeInjuryTierIndex,
  createNewGame,
  formatCompactNumber,
  formatDialogueBlock,
  formatDialogueChoicesBlock,
  getInjuryText,
  previewPendingIdle,
  reconcileStateWithRegistry,
  resolveCombatNpc,
  resolveLegacyOfflineSessionSec,
  resolvePerceivedNpcRealm,
  selectCombatTextDeck,
  selectDialogueTextFrame,
  selectEndingSummary,
  selectMapGuidance,
  selectRoomQuickSummary,
  selectSceneTextView,
  step,
  stepBatch,
  wcExt,
  type BatchGranularity,
  type BatchPlan,
  type CombatFrameSnapshot,
  type CreateGameOptions,
  type EndingSummaryVM,
  type GameCommand,
  type GameState,
  type IdleRateSnapshot,
  type IdleRateTuple,
  type LiveResourceOverrides,
  type PendingIdlePreview,
  type PinnedGuideInput,
  type TextBlock,
} from '@wuxia/engine';
import type { StoreApi } from 'zustand';
import {
  DEFAULT_UI_PREFERENCES,
  FutureVersionProtectedError,
  SLOT_DISPLAY_LABELS,
  type PlatformAdapter,
  type SaveSlotId,
  type SlotSummary,
  type UiPreferences,
} from '../platform/storage.js';
import { collectCombatStatusItems } from '../ui/PureTextStatusHeader.js';

export const MAX_ROOM_FEEDBACK_BLOCKS = 3;
const FORCE_FLUSH_COMMANDS = new Set(
  'EQUIP_SKILL,LEARN_SKILL,PRACTICE_SKILL,STUDY_POT_SKILL,STUDY_MANUAL,AUTO_EQUIP_BEST,CLAIM_BOUNTY,FORGE_CUSTOM_WEAPON,REFORGE_CUSTOM_WEAPON,RESOLVE_REFORGE,START_COMBAT,TALK_NPC'.split(','),
);
const isManualCombat = (t: string) => t.startsWith('COMBAT_') && t !== 'COMBAT_AUTO_TURN';
const MOVE_CLOSE_COMMANDS = new Set('MOVE,GO_BACK,TELEPORT,FLY_TO_ANCHOR,TALK_NPC,START_COMBAT'.split(','));
const isDebouncedCmd = (t: string) => t.startsWith('SET_');

export interface WallIdleMeta {
  eventSeq: number;
  lastTickWallMs: number;
  maxSeenWallMs: number;
  carry: [number, number, number];
  combatEntryRates?: [number, number, number];
  newSkills?: string[];
  tabId: string;
}

export type OverlayTab =
  | 'character'
  | 'skills'
  | 'inventory'
  | 'map'
  | 'journal'
  | 'help'
  | 'settings'
  | 'more'
  | 'replay'
  | 'ending';

export type NpcDrawerFocusSection = 'learn' | 'shop_buy' | 'shop_pawn' | 'bounty' | 'forge';

export type QuickDrawerState =
  | null
  | { kind: 'cultivate' }
  | { kind: 'npc'; npcId: string; focusSection?: NpcDrawerFocusSection }
  | { kind: 'combat_help' }
  | { kind: 'combat_items' }
  | { kind: 'combat_switch' };

export interface PresentedCombatMeta {
  readonly enemyId: string;
  readonly enemyRealm: string;
  readonly mode: 'spar' | 'duel';
  readonly round: number;
}

export interface ContinuousSparRun {
  readonly npcId: string;
  readonly npcName: string;
  readonly target: number;
  readonly current: number;
  readonly done: number;
  readonly wins: number;
  readonly losses: number;
  readonly draws: number;
  readonly exp: number;
  readonly pot: number;
  readonly bt: readonly string[];
  readonly gr: boolean;
}

export interface CombatReplayRound {
  readonly round: number;
  readonly note?: string;
  readonly blocks: TextBlock[];
}

export interface CombatReplayRecord {
  readonly battleId: string;
  readonly enemyId: string;
  readonly enemyName: string;
  readonly mode: 'spar' | 'duel';
  readonly rounds: CombatReplayRound[];
}

export type PostCombatReplayMeta = readonly [string, number, string];

type PlaybackStepItem = readonly [0 | 1 | 2, string, TextBlock?, number?, (CombatFrameSnapshot | null)?];

export type InstantBatchInput = Omit<BatchPlan, 'granularity'> & { granularity?: BatchGranularity };

export interface GameStoreState {
  registry: ContentRegistry;
  adapter: PlatformAdapter;
  booted: boolean;
  screen: 'create' | 'playing';
  activeSlotId: SaveSlotId | null;
  committedState: GameState | null;
  blocks: TextBlock[];
  combatReplays: CombatReplayRecord[];
  batId: string | null;
  selectedReplayBattleId: string | null;
  postRep: PostCombatReplayMeta | null;
  isReviewing: boolean;
  activeOverlay: OverlayTab | null;
  activeEnding: EndingSummaryVM | null;
  quickDrawer: QuickDrawerState;
  batchGranularity: BatchGranularity;
  pFrame: CombatFrameSnapshot | null;
  pMeta: PresentedCombatMeta | null;
  lastPt: readonly [number, number];
  pinnedGuide: PinnedGuideInput | null;
  activeGuideId: string | null;
  beatProgress: Record<string, number>;
  isPlayingBeats: boolean;
  autoCombatActive: boolean;
  acMsg: string | null;
  sparRun: ContinuousSparRun | null;
  prefs: UiPreferences;
  slotSummaries: SlotSummary[];
  noticeBanner: string | null;
  overlayFeedback: string | null;
  newSkills: readonly string[];

  boot(): Promise<void>;
  startNewGame(options: CreateGameOptions, targetSlotId?: SaveSlotId): Promise<{ ok: boolean; message?: string }>;
  returnToCreateScreen(): Promise<void>;
  dispatchCommand(command: GameCommand, options?: { debounceSave?: boolean }): void;
  fastForwardBeats(): void;
  startAutoCombat(): void;
  stopAutoCombat(reason?: string): void;
  startContinuousSpar(npcId: string, target: number): void;
  stopContinuousSpar(reason?: string): void;
  setReviewing(reviewing: boolean): void;
  setActiveOverlay(tab: OverlayTab | null): void;
  openReplay(battleId?: string): void;
  openEndingSummary(endingId: string): void;
  toggleQuickDrawer(next: QuickDrawerState): void;
  openNpcFromDialogue(npcId: string, focusSection?: NpcDrawerFocusSection): void;
  pinMapGuide(target: PinnedGuideInput): void;
  cycleMapGuide(targetId?: string): void;
  clearPinnedGuide(): void;
  setBatchGranularity(granularity: BatchGranularity): void;
  runInstantBatch(plan: InstantBatchInput): void;
  settleIdleNow(nowUnixMs?: number): void;
  getPendingIdlePreview(nowUnixMs?: number): PendingIdlePreview;
  getWallIdleMetaForTesting(): WallIdleMeta | null;
  updatePreferences(patch: Partial<UiPreferences>, options?: { debounceSave?: boolean }): void;
  saveToManualSlot(slotId: SaveSlotId): Promise<{ ok: boolean; message: string }>;
  loadFromSlot(slotId: SaveSlotId, nowUnixMs?: number): Promise<{ ok: boolean; message: string }>;
  deleteSlot(slotId: SaveSlotId): Promise<{ ok: boolean; message: string }>;
  importFromWxm1(rawCode: string, targetSlotId?: SaveSlotId): Promise<{ ok: boolean; message: string }>;
  importFromJson(rawJson: string, targetSlotId?: SaveSlotId): Promise<{ ok: boolean; message: string }>;
  exportCurrentWxm1(): string | null;
  exportCurrentJson(slotId?: string): string | null;
  flushPendingSaveNow(): Promise<void>;
  disposeTimers(): void;
}

export const ZERO_PT: readonly [number, number] = [0, 0];
export const uiCopy = (reg: ContentRegistry, i: number, fb = ''): string => reg.bundle.world_copy?.ui?.[i] ?? fb;

export function mergePt(
  prev: readonly [number, number],
  snap?: CombatFrameSnapshot | null,
): readonly [number, number] {
  if (!snap) return prev;
  const f = (o: number, c: number | undefined, h: number) => (h <= 0 || c === -1 ? 0 : c && c > 0 ? c : o);
  const a = f(prev[0], snap.pt?.[0], snap.actorHp);
  const b = f(prev[1], snap.pt?.[1], snap.targetHp);
  return a === prev[0] && b === prev[1] ? prev : [a, b];
}

const CLEAR_PLAYBACK = {
  pFrame: null,
  pMeta: null,
  beatProgress: {} as Record<string, number>,
  isPlayingBeats: false,
};
const CLEAR_OVERLAY_CHROME = { quickDrawer: null as QuickDrawerState, overlayFeedback: null as string | null };
const RESET_PLAY_SESSION = {
  combatReplays: [] as CombatReplayRecord[],
  batId: null as string | null,
  selectedReplayBattleId: null as string | null,
  postRep: null as PostCombatReplayMeta | null,
  isReviewing: false,
  activeOverlay: null as OverlayTab | null,
  activeEnding: null as EndingSummaryVM | null,
  ...CLEAR_OVERLAY_CHROME,
  ...CLEAR_PLAYBACK,
  lastPt: ZERO_PT,
  pinnedGuide: null as PinnedGuideInput | null,
  activeGuideId: null as string | null,
  autoCombatActive: false,
  acMsg: null as string | null,
  sparRun: null as ContinuousSparRun | null,
  newSkills: [] as readonly string[],
};

const EMPTY_IDLE_PREVIEW: PendingIdlePreview = {
  deltaPot: 0,
  deltaExp: 0,
  deltaGold: 0,
  potPerHour: 0,
  expPerHour: 0,
  goldPerHour: 0,
  elapsedSeconds: 0,
  nextCarry: [0, 0, 0],
  reachedCap: false,
  hasAnyGain: false,
};

export function buildLiveResources(
  p: { exp: number; potential: number; gold: number },
  live?: PendingIdlePreview | null,
): readonly [number, number, number, LiveResourceOverrides | undefined] {
  const exp = p.exp + (live?.deltaExp ?? 0);
  const pot = p.potential + (live?.deltaPot ?? 0);
  const gold = p.gold + (live?.deltaGold ?? 0);
  return [exp, pot, gold, exp !== p.exp || pot !== p.potential || gold !== p.gold ? { exp, potential: pot, gold } : undefined];
}

function blockPlainText(b?: TextBlock): string {
  return b ? b.spans.map((s) => s.text).join('').trim() : '';
}

function upsertReplaceInPlace(list: TextBlock[], block: TextBlock): void {
  if (block.replaceKey) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (list[i]?.replaceKey === block.replaceKey) {
        list[i] = { ...block, id: list[i]!.id };
        return;
      }
    }
  }
  list.push(block);
}

const fcn = formatCompactNumber;

export function formatIdleRateSummary(
  rates: IdleRateSnapshot,
  clock: { offline_cap_sec: number; offline_advances_age?: boolean },
): string {
  const tags = [
    rates.hasActiveSectForce && rates.activeForceName ? `${rates.activeForceName} +${rates.bonusPct}%` : '',
    rates.masteryPotPct > 0 ? `博采+${rates.masteryPotPct}%` : '',
    clock.offline_cap_sec > 0 ? `${Math.floor(clock.offline_cap_sec / 3600)}时封顶` : '离线不限时',
  ]
    .filter(Boolean)
    .join(' · ');
  return `自动增长：实战经验 +${fcn(rates.expPerHour)}/时 · 潜能 +${fcn(rates.potPerHour)}/时（${tags}）`;
}

function mkWallMeta(
  eventSeq: number,
  lastTickWallMs: number,
  maxSeenWallMs: number,
  carry: [number, number, number],
  tabId: string,
  combatEntryRates?: [number, number, number],
  newSkills?: unknown,
  skills?: GameState['player']['skills'],
): WallIdleMeta {
  const ns = Array.isArray(newSkills)
    ? [...new Set(newSkills.filter((x): x is string => typeof x === 'string' && Boolean(x) && (!skills || (skills[x]?.level ?? 0) >= 1)))]
    : [];
  return { eventSeq, lastTickWallMs, maxSeenWallMs, carry, ...(combatEntryRates ? { combatEntryRates } : {}), ...(ns.length ? { newSkills: ns } : {}), tabId };
}

function parseWallIdleMeta(raw: unknown, skills?: GameState['player']['skills']): WallIdleMeta | null {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch { return null; }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const r = obj as Record<string, unknown>;
  const t3 = (v: unknown, mx: number) =>
    Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(+x))
      ? (v.map((x) => clampInt(+x, 0, mx)) as [number, number, number])
      : null;
  const n = 'eventSeq lastTickWallMs maxSeenWallMs'.split(' ').map((k) => Math.floor(Number(r[k])));
  const carry = t3(r['carry'], IDLE_DENOMINATOR - 1);
  return carry && n.every((x) => Number.isFinite(x) && x >= 0)
    ? mkWallMeta(n[0]!, n[1]!, n[2]!, carry, (typeof r['tabId'] === 'string' && r['tabId']) || 't0', t3(r['combatEntryRates'], 9e15) ?? undefined, r['newSkills'], skills)
    : null;
}

const HP_SCALE = [0, 1, 1, 1, 2, 3, 4, 4, 5, 6, 6];

export function getInjuryScaleIndex(hp: number, fullHp: number): number {
  return hp <= 0 ? 7 : HP_SCALE[computeInjuryTierIndex(hp, fullHp)] ?? 6;
}

export const getEnemyExternalInjury = getInjuryText;

export function getExternalInjuryShort(hp: number, fullHp: number, reg: ContentRegistry, raw?: string): string {
  return reg.bundle.combat_prose?.hp?.[getInjuryScaleIndex(hp, fullHp)] ?? (hp <= 0 ? '已落败' : (raw ?? getEnemyExternalInjury(hp, fullHp, reg)).split('，')[0]!);
}

export function getInternalInjuryBand(maxhp: number, fullHp: number): 0 | 1 | 2 | 3 {
  return fullHp <= 0 || maxhp >= fullHp ? 0 : maxhp * 100 >= fullHp * 80 ? 1 : maxhp * 100 >= fullHp * 55 ? 2 : 3;
}

export function getInternalInjuryLabel(maxhp: number, fullHp: number, reg: ContentRegistry, capped = false): string {
  const b = getInternalInjuryBand(maxhp, fullHp);
  if (!b) return '';
  const bank = reg.bundle.combat_prose?.in;
  return bank ? `${bank[b - 1]!}${capped ? `·${bank[3]!}` : ''}` : b === 3 ? '重内伤' : '内伤';
}


const DEFAULT_FP_TIERS = '气海枯竭 真气微弱 内息半耗 真气犹丰 内息充盈'.split(' ');

export function getInnerQiTierIndex(fp: number, maxfp: number): number {
  return maxfp <= 0 ? -1 : fp <= 0 ? 0 : fp * 100 < maxfp * 15 ? 1 : fp * 100 < maxfp * 35 ? 2 : fp * 100 < maxfp * 55 ? 3 : fp * 5 < maxfp * 4 ? 4 : 5;
}

export function getInnerQiLabel(fp: number, maxfp: number, reg: ContentRegistry): string {
  const idx = getInnerQiTierIndex(fp, maxfp);
  if (idx < 0) return '尚未修内';
  return reg.bundle.combat_prose?.ft?.[idx] ?? DEFAULT_FP_TIERS[idx > 1 ? idx - 1 : idx]!;
}

export function applyExplorationStageBlocks(
  existing: readonly TextBlock[],
  incoming: readonly TextBlock[],
  fallbackHeader?: TextBlock,
): TextBlock[] {
  let head = existing.find((b) => b.kind === 'room_header') ?? fallbackHeader;
  let feedbacks = existing.filter((b) => b.kind !== 'room_header');
  for (const block of incoming) {
    if (block.kind === 'room_header') head = head ? { ...block, id: head.id } : block;
    else upsertReplaceInPlace(feedbacks, block);
  }
  if (feedbacks.length > MAX_ROOM_FEEDBACK_BLOCKS) feedbacks = feedbacks.slice(-MAX_ROOM_FEEDBACK_BLOCKS);
  return head ? [head, ...feedbacks] : feedbacks;
}

function upsertCombatBlock(existing: readonly TextBlock[], block: TextBlock): TextBlock[] {
  const next = [...existing];
  upsertReplaceInPlace(next, block);
  return next;
}

function upsertReplayRound(
  replays: readonly CombatReplayRecord[],
  battleId: string,
  enemyId: string,
  enemyName: string,
  mode: 'spar' | 'duel',
  round: number,
  newBlocks: readonly TextBlock[],
  note?: string,
): CombatReplayRecord[] {
  const archive = newBlocks.filter((b) => b.kind !== 'prompt_choices');
  const idx = replays.findIndex((r) => r.battleId === battleId);
  const base = idx >= 0 ? replays[idx]! : { battleId, enemyId, enemyName, mode, rounds: [] };
  let { rounds } = base;
  if (archive.length) {
    const rIdx = rounds.findIndex((r) => r.round === round);
    rounds =
      rIdx >= 0
        ? rounds.map((p, i) => (i === rIdx ? { ...p, ...(note && !p.note ? { note } : {}), blocks: [...p.blocks, ...archive] } : p))
        : [...rounds, { round, ...(note ? { note } : {}), blocks: archive }].slice(-200);
  }
  const updated: CombatReplayRecord = { ...base, rounds };
  return idx >= 0 ? replays.map((r, i) => (i === idx ? updated : r)) : [updated, ...replays].slice(0, 3);
}

function makeStore<T extends object>(init: (set: StoreApi<T>['setState'], get: () => T) => T): StoreApi<T> {
  let state!: T;
  const listeners = new Set<(s: T, prev: T) => void>();
  const setState: StoreApi<T>['setState'] = (partial, replace) => {
    const next = typeof partial === 'function' ? (partial as (s: T) => T | Partial<T>)(state) : partial;
    if (next !== state) {
      const prev = state;
      state = replace || typeof next !== 'object' || !next ? (next as T) : { ...state, ...next };
      for (const fn of listeners) fn(state, prev);
    }
  };
  const getState = () => state;
  const initial = (state = init(setState, getState));
  return {
    setState,
    getState,
    getInitialState: () => initial,
    subscribe: (fn) => (listeners.add(fn), () => { listeners.delete(fn); }),
  };
}

let tabCounter = 0;

export function createGameStore(adapter: PlatformAdapter, registry: ContentRegistry) {
  const tabId = `t${(++tabCounter).toString(36)}${(Date.now() % 1296).toString(36)}`;
  const metaStorageKey = adapter.metaStorageKey ?? 'wuxia_auto_meta_v1';

  let wallMeta: WallIdleMeta | null = null;
  let beatTimer: ReturnType<typeof setTimeout> | null = null;
  let playbackQueue: PlaybackStepItem[] = [];
  let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingDebouncedSave: readonly [SaveSlotId, GameState, WallIdleMeta] | null = null;
  let saveChain: Promise<void> = Promise.resolve();
  let activeSlotOp: Promise<unknown> | null = null;
  let prefsDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingPrefs: UiPreferences | null = null;
  let autoCombatTimer: ReturnType<typeof setTimeout> | null = null;
  let autoCombatRunToken = 0;
  let consecutiveFreeAutoTurns = 0;
  let sparTimer: ReturnType<typeof setTimeout> | null = null;
  let sparRunToken = 0;
  let pendingSparAdvance: number | null = null;
  let lastCmdAccepted = true;
  let lastRejectReason: string | null = null;
  let bootPromise: Promise<void> | null = null;
  let uniqueBlockCounter = 0;
  let battleSeq = 0;
  let activeStageRound: number | null = null;
  let playerFirstPendingNote = false;
  let pendingPostCombatStage: readonly [TextBlock[], PostCombatReplayMeta | null] | null = null;

  const wx = (i: number, fb: string, ...a: (string | number)[]) => wcExt(registry, i, fb, ...a);
  const saveErrMsg = wx(467, '存档失败请备份');
  const npcNameOf = (st: GameState, id: string) => resolveCombatNpc(st, id, registry)?.name ?? id;

  const rwLocalMeta = (slotId: SaveSlotId, next?: WallIdleMeta | null): WallIdleMeta | null => {
    const key = slotId === 'auto' ? metaStorageKey : `${metaStorageKey}:${slotId}`;
    try {
      if (typeof localStorage === 'undefined') return null;
      if (next === undefined) return parseWallIdleMeta(localStorage.getItem(key));
      if (next === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
    } catch { /* ignore */ }
    return next ?? null;
  };

  const saveWallMeta = (next: WallIdleMeta, slotId: SaveSlotId): WallIdleMeta => (
    rwLocalMeta(slotId, (wallMeta = next)),
    next
  );

  const ratesOf = (st: GameState, force?: boolean): [number, number, number] | undefined => {
    if (!force && !st.activeCombat) return undefined;
    const r = computeIdleRates(st, registry);
    return [r.potPerHour, r.expPerHour, r.goldPerHour];
  };

  const ensureWallMeta = (state: GameState, nowMs: number, slotId: SaveSlotId): WallIdleMeta => {
    if (wallMeta) return wallMeta;
    const t = Math.floor(nowMs);
    return saveWallMeta(mkWallMeta(state.eventSeq, t, t, [0, 0, 0], tabId, ratesOf(state)), slotId);
  };

  const stampIds = (raw: readonly TextBlock[]): TextBlock[] =>
    raw.map((b) => ({ ...b, id: `${b.id}_u${++uniqueBlockCounter}` }));

  const clrTimer = (t: ReturnType<typeof setTimeout> | null) => {
    if (t !== null) clearTimeout(t);
    return null;
  };

  const mkNotice = (
    seq: number,
    text: string,
    kind: TextBlock['spans'][number]['kind'] = 'plain',
    replaceKey?: string,
  ): TextBlock => ({
    id: `n_${seq}_u${++uniqueBlockCounter}`,
    seq,
    kind: 'system_notice',
    ...(replaceKey ? { replaceKey } : {}),
    spans: [{ kind, text }],
  });

  const makeRoundHeader = (round: number, seq: number, note?: string): TextBlock =>
    mkNotice(seq, note ? `── 第 ${round} 合（${note}） ──` : `── 第 ${round} 合 ──`, 'emphasis');

  const isDocHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

  return makeStore<GameStoreState>((set, get) => {
    const getSt = () => get().committedState;
    const isTurn = (b: TextBlock) => b.kind === 'combat_turn';
    const curSlotOf = (): SaveSlotId => get().activeSlotId ?? 'auto';
    const speedDelay = (beat: number, fast: number, inst: number) => {
      const sp = get().prefs.combatSpeed;
      return sp === 'instant' ? inst : sp === 'fast' ? fast : beat;
    };

    const addCombatNote = (blocks: TextBlock[], seq: number, text: string, kind: TextBlock['spans'][number]['kind'], rk = 'cn') =>
      upsertCombatBlock(blocks, mkNotice(seq, text, kind, rk));

    const clearSparState = () => {
      sparRunToken += 1;
      sparTimer = clrTimer(sparTimer);
      pendingSparAdvance = null;
    };

    const fmtSparStats = (r: ContinuousSparRun) =>
      wx(363, '已完成{0}/{1}场', r.done, r.target, r.wins, r.losses, r.draws ? ` 平${r.draws}` : '', fcn(r.exp), fcn(r.pot), r.bt.length ? ` · 武功突破：${r.bt.join('、')}` : '');

    const settleSpar = (r: ContinuousSparRun, stopReason?: string): TextBlock | null => {
      const stats = fmtSparStats(r);
      const done = Boolean(stopReason) || r.gr || r.done >= r.target;
      const text = !done
        ? wx(364, '连磋中', r.npcName, stats)
        : r.gr
          ? wx(365, '连磋出师', stats, r.npcName)
          : r.done >= r.target
            ? wx(366, '连磋完', r.npcName, stats)
            : wx(367, '连磋停', stopReason ?? '', stats);
      if (done) {
        clearSparState();
        set({ sparRun: null });
      }
      const st = getSt();
      let blk: TextBlock | null = null;
      if (st && !st.activeCombat) {
        blk = mkNotice(st.eventSeq, text, !done ? 'plain' : r.gr || r.done >= r.target ? 'emphasis' : 'warning', 'sp');
        set({ blocks: applyExplorationStageBlocks(get().blocks, [blk], roomHdrOf(st)) });
      }
      if (!done) {
        const tok = sparRunToken;
        sparTimer = setTimeout(() => { sparTimer = null; launchSparBout(tok, false); }, speedDelay(600, 500, 450));
      }
      return blk;
    };

    const resetAuto = () => {
      autoCombatRunToken += 1;
      consecutiveFreeAutoTurns = 0;
      autoCombatTimer = clrTimer(autoCombatTimer);
    };

    const stopAutoCombatInternal = (reason?: string, appendNoticeBlock = false) => {
      resetAuto();
      const cur = get();
      if (reason && cur.sparRun) { stopSpar(reason); return; }
      if (!cur.autoCombatActive && !reason) return;
      const st = getSt();
      const blocks =
        appendNoticeBlock && reason && st?.activeCombat
          ? addCombatNote(cur.blocks, st.eventSeq, reason, 'warning')
          : cur.blocks;
      set({ autoCombatActive: false, acMsg: reason ?? null, blocks });
    };

    const stopSpar = (reason?: string): TextBlock | null => {
      const sr = get().sparRun;
      if (!sr) return null;
      clearSparState();
      const st = getSt();
      const r = reason?.replace(/(?:，切回手操)?[。！]?$/, '');
      if (st?.activeCombat) {
        stopAutoCombatInternal();
        set({
          sparRun: null,
          blocks: addCombatNote(
            get().blocks,
            st.eventSeq,
            sr.done
              ? wx(468, '连磋已停：{1}', r ? `（${r}）` : '', fmtSparStats(sr))
              : wx(469, '{0}，切回手操', r ? wx(510, '连磋停({0})', r) : '已停止连磋'),
            r ? 'warning' : 'emphasis',
          ),
        });
        return null;
      }
      flushPlaybackQueueSynchronously();
      set({ sparRun: null });
      return settleSpar(sr, r || '手动停止');
    };

    const activeCombatOf = (st: GameState | null) => (st?.activeCombat?.phase === 'active' ? st.activeCombat : null);

    const launchSparBout = (token: number, isFirst: boolean) => {
      if (token !== sparRunToken) return;
      if (isDocHidden()) return stopSpar('后台暂停');
      const cur = get();
      const sr = cur.sparRun;
      const st = getSt();
      if (!sr || !st || cur.screen !== 'playing') { clearSparState(); set({ sparRun: null }); return; }
      if (abortIfStaleTab(st)) return;
      if (st.activeCombat || st.activeDialogue || cur.activeOverlay !== null) return stopSpar('切换界面');
      const rn = selectRoomQuickSummary(st, registry).npcs.find((n) => n.npcId === sr.npcId);
      const nd = resolveCombatNpc(st, sr.npcId, registry);
      if (!rn || rn.killed || !nd || nd.can_spar === false) return stopSpar(!rn ? '对方不在场' : rn.killed ? '对方已倒地' : '不可切磋');
      if (!isFirst) set({ sparRun: { ...sr, current: sr.done + 1 } });
      lastCmdAccepted = false;
      lastRejectReason = null;
      dispatchCmd({ type: 'START_COMBAT', npcId: sr.npcId, mode: 'spar' });
      if (token !== sparRunToken) return;
      if (activeCombatOf(getSt())) startAuto();
      else if (!lastCmdAccepted && get().sparRun) stopSpar(lastRejectReason ?? '无法切磋');
    };

    const scheduleAutoCombatNextTick = (token: number) => {
      autoCombatTimer = clrTimer(autoCombatTimer);
      const cur = get();
      if (token !== autoCombatRunToken || !cur.autoCombatActive || cur.isPlayingBeats) return;
      if (!activeCombatOf(getSt())) return stopAutoCombatInternal();
      autoCombatTimer = setTimeout(() => {
        autoCombatTimer = null;
        runSingleAutoCombatStep(token);
      }, speedDelay(420, 280, 220));
    };

    const runSingleAutoCombatStep = (token: number) => {
      if (token !== autoCombatRunToken || !get().autoCombatActive) return;
      if (isDocHidden()) return stopAutoCombatInternal(wx(368, '已停托管'));
      const st = getSt();
      const ac = activeCombatOf(st);
      if (!st || !ac) return stopAutoCombatInternal();
      const dec = chooseBestCombatDecision(st, registry);
      if (dec.kind === 'soft_pause') return stopAutoCombatInternal(dec.reason, true);
      dispatchCmd({ type: 'COMBAT_AUTO_TURN' });
      if (token !== autoCombatRunToken || !get().autoCombatActive) return;
      const after = getSt();
      if (!after?.activeCombat || after.activeCombat.phase === 'post_combat_choice') return stopAutoCombatInternal();
      if (after.eventSeq <= st.eventSeq) return stopAutoCombatInternal(wx(369, '切回手动'), true);
      if (after.activeCombat.round === ac.round) {
        if (++consecutiveFreeAutoTurns >= 5) return stopAutoCombatInternal(wx(470, '已切回手操'), true);
      } else consecutiveFreeAutoTurns = 0;
      if (!get().isPlayingBeats) scheduleAutoCombatNextTick(token);
    };

    const refreshSlotsQuietly = async (): Promise<SlotSummary[]> => {
      try {
        const list = await adapter.listSlots(registry);
        set({ slotSummaries: list });
        return list;
      } catch {
        return get().slotSummaries;
      }
    };

    const writeSlot = (sid: SaveSlotId, st: GameState, wall: WallIdleMeta) =>
      adapter.saveSlot(sid, st, { contentHash: registry.contentHash, extensions: { wallIdle: wall } });

    const runOnSaveChain = <T,>(fn: () => Promise<T>): Promise<T> => {
      const p = saveChain.then(fn);
      saveChain = p.then(() => undefined, () => undefined);
      return p;
    };

    const withSlotOp = async <T extends { ok: boolean; message?: string }>(fn: () => Promise<T>): Promise<T> => {
      if (activeSlotOp) return { ok: false, message: wx(370, '存档中') } as T;
      const p = fn();
      activeSlotOp = p;
      try {
        return await p;
      } finally {
        if (activeSlotOp === p) activeSlotOp = null;
      }
    };

    const enqueueSlotWrite = (targetSlot: SaveSlotId, stateToSave: GameState, meta: WallIdleMeta): Promise<void> =>
      runOnSaveChain(async () => {
        try {
          await writeSlot(targetSlot, stateToSave, meta);
          if (get().noticeBanner === saveErrMsg) set({ noticeBanner: null });
          await refreshSlotsQuietly();
        } catch {
          const cur = get(), st = cur.committedState;
          const errBlk = st && cur.screen === 'playing' ? mkNotice(st.eventSeq, saveErrMsg, 'warning', 'se') : null;
          set({
            noticeBanner: saveErrMsg,
            ...(errBlk ? { blocks: st!.activeCombat || st!.activeDialogue ? upsertCombatBlock(cur.blocks, errBlk) : applyExplorationStageBlocks(cur.blocks, [errBlk], roomHdrOf(st!)) } : {}),
          });
        }
      });

    const clrSave = () => {
      saveDebounceTimer = clrTimer(saveDebounceTimer);
      pendingDebouncedSave = null;
    };
    const clrPrefs = () => {
      prefsDebounceTimer = clrTimer(prefsDebounceTimer);
      pendingPrefs = null;
    };

    const flushPrefs = (): Promise<void> | null => {
      const p = pendingPrefs;
      clrPrefs();
      return p ? adapter.savePreferences(p).catch(() => {}) : null;
    };

    const flushPendingSaveNow = (): Promise<void> => {
      const job = pendingDebouncedSave;
      clrSave();
      const prefP = flushPrefs();
      const slotP = job ? enqueueSlotWrite(job[0], job[1], job[2]) : saveChain;
      return prefP ? Promise.all([slotP, prefP]).then(() => undefined) : slotP;
    };

    const syncWall = (st: GameState, nowMs: number, slotId: SaveSlotId): WallIdleMeta => {
      const base = ensureWallMeta(st, nowMs, slotId);
      return saveWallMeta({ ...base, eventSeq: st.eventSeq, maxSeenWallMs: Math.max(base.maxSeenWallMs, nowMs) }, slotId);
    };

    const syncNewSkills = (raw: readonly string[], st: GameState, slotId: SaveSlotId): string[] => {
      const base = ensureWallMeta(st, Date.now(), slotId);
      const m = mkWallMeta(base.eventSeq, base.lastTickWallMs, base.maxSeenWallMs, base.carry, base.tabId, base.combatEntryRates, raw, st.player.skills);
      const next = m.newSkills ?? [];
      if ((base.newSkills ?? []).join() !== next.join()) saveWallMeta(m, slotId);
      return next;
    };

    const nextNewSkillsFor = (
      curIds: readonly string[],
      prevSkills: GameState['player']['skills'],
      nextSt: GameState,
      inSkills: boolean,
      dismiss?: (id: string) => boolean,
    ): string[] => {
      const out = dismiss ? curIds.filter((id) => !dismiss(id)) : [...curIds];
      if (!inSkills) {
        for (const [id, sk] of Object.entries(nextSt.player.skills)) {
          if (sk.level >= 1 && (prevSkills[id]?.level ?? 0) <= 0) out.push(id);
        }
      }
      return syncNewSkills(out, nextSt, curSlotOf());
    };

    const persistAutoSave = (stateToSave: GameState, targetSlot: SaveSlotId, debounced = false): Promise<void> => {
      clrSave();
      const syncedMeta = syncWall(stateToSave, Date.now(), targetSlot);
      if (debounced) {
        pendingDebouncedSave = [targetSlot, stateToSave, syncedMeta];
        saveDebounceTimer = setTimeout(() => { void flushPendingSaveNow(); }, 300);
        return Promise.resolve();
      }
      return enqueueSlotWrite(targetSlot, stateToSave, syncedMeta);
    };

    const isStaleTab = (curState: GameState): SaveSlotId | null => {
      const slotId = get().activeSlotId;
      const local = slotId ? rwLocalMeta(slotId) : null;
      return local && local.tabId !== tabId && local.eventSeq > curState.eventSeq ? slotId : null;
    };

    const abortIfStaleTab = (curState: GameState): boolean => {
      const slotId = isStaleTab(curState);
      if (!slotId) return false;
      clrSave();
      clearSparState();
      stopAutoCombatInternal();
      set({ sparRun: null, noticeBanner: wx(371, '同步中') });
      void withSlotOp(() => loadSlot(slotId));
      return true;
    };

    const clearSkillsLeave = (skipReload?: boolean): boolean => {
      const cur = get();
      if (cur.activeOverlay !== 'skills' || !cur.newSkills.length) return false;
      const st = getSt();
      if (st && (skipReload ? Boolean(isStaleTab(st)) && (clrSave(), true) : abortIfStaleTab(st))) return true;
      set({ newSkills: [] });
      if (st) {
        const sid = curSlotOf();
        syncNewSkills([], st, sid);
        void persistAutoSave(st, sid, false);
      }
      return false;
    };

    const settleWallIdleOnState = (
      state: GameState,
      nowMsRaw: number,
      slotId: SaveSlotId,
      forceFlush = false,
      allowVitalRecovery?: boolean,
      clearCombatEntry = false,
      maxRates?: IdleRateTuple,
    ): readonly [GameState, TextBlock[], boolean] => {
      if (state.activeCombat) return [state, [], false];
      const nowMs = Math.floor(nowMsRaw);
      const meta = ensureWallMeta(state, nowMs, slotId);
      const { lastTickWallMs, maxSeenWallMs } = meta;
      const dropEntry = (nextMax = maxSeenWallMs) => {
        if (clearCombatEntry || nextMax !== maxSeenWallMs) {
          saveWallMeta({ ...meta, maxSeenWallMs: nextMax, ...(clearCombatEntry ? { combatEntryRates: undefined } : {}) }, slotId);
        }
      };

      let elapsedSec: number;
      let carry: [number, number, number] = meta.carry;
      let nextLastTickMs = nowMs;
      let rates = maxRates;

      if (state.offlineSession) {
        elapsedSec = resolveLegacyOfflineSessionSec(state, nowMs) ?? 0;
        carry = [0, 0, 0];
        rates = undefined;
      } else {
        if (nowMs < maxSeenWallMs - 300_000) {
          dropEntry();
          set({ noticeBanner: wx(471, '时间回调') });
          return [state, [], false];
        }
        const rawSec = nowMs < lastTickWallMs || nowMs < maxSeenWallMs ? 0 : Math.floor((nowMs - lastTickWallMs) / 1000);
        if (rawSec <= 0) {
          dropEntry(Math.max(maxSeenWallMs, nowMs));
          return [state, [], false];
        }
        const tick = computeIdleTick(state, registry, rawSec, carry, maxRates);
        const clk = registry.balance.clock;
        if (
          !forceFlush &&
          !tick.hasAnyGain &&
          !(clk.offline_advances_age && Math.max(0, Math.floor(state.player.ageProgressSec || 0)) + tick.cappedSec >= Math.max(1, clk.real_age_year_sec ?? 6048)) &&
          rawSec < 60
        ) {
          dropEntry(Math.max(maxSeenWallMs, nowMs));
          return [state, [], false];
        }
        elapsedSec = rawSec;
        if (!tick.reachedCap) nextLastTickMs = lastTickWallMs + rawSec * 1000;
      }

      const res = step(
        state,
        { type: 'RESOLVE_IDLE', elapsedSec, carry, quiet: elapsedSec < 60, allowVitalRecovery: allowVitalRecovery ?? elapsedSec >= 60, ...(rates ? { maxRates: rates } : {}) },
        registry,
      );
      const ev = res.events.find((e) => e.type === 'IDLE_SETTLED');
      saveWallMeta(mkWallMeta(res.nextState.eventSeq, nextLastTickMs, Math.max(maxSeenWallMs, nowMs), ev ? ([...ev.nextCarry] as [number, number, number]) : carry, tabId, undefined, meta.newSkills, res.nextState.player.skills), slotId);
      return [res.nextState, stampIds(res.textBlocks), true];
    };

    const applyPlaybackItem = ([kind, blockId, block, beatCount, applyFrame]: PlaybackStepItem) => {
      const cur = get();
      set({
        ...(block ? { blocks: upsertCombatBlock(cur.blocks, block) } : {}),
        ...(kind > 0 ? { beatProgress: { ...cur.beatProgress, [blockId]: beatCount ?? 1 } } : {}),
        ...(applyFrame !== undefined ? { pFrame: applyFrame, lastPt: mergePt(cur.lastPt, applyFrame) } : {}),
      });
    };

    const finishBeatPlayback = () => {
      if (pendingPostCombatStage) {
        const [blocks, postRep] = pendingPostCombatStage;
        pendingPostCombatStage = null;
        activeStageRound = null;
        playerFirstPendingNote = false;
        stopAutoCombatInternal();
        set({ ...CLEAR_PLAYBACK, lastPt: ZERO_PT, blocks, postRep, batId: null });
        const advToken = pendingSparAdvance;
        pendingSparAdvance = null;
        if (advToken !== null && advToken === sparRunToken) {
          const sr = get().sparRun;
          if (sr) settleSpar(sr);
        }
        return;
      }
      set(CLEAR_PLAYBACK);
      if (get().autoCombatActive) scheduleAutoCombatNextTick(autoCombatRunToken);
    };

    const stepBeat = () => {
      const nextItem = playbackQueue.shift();
      if (nextItem) applyPlaybackItem(nextItem);
      beatTimer = clrTimer(beatTimer);
      if (!playbackQueue.length) finishBeatPlayback();
      else beatTimer = setTimeout(stepBeat, speedDelay(360, 150, 0));
    };

    const flushPlaybackQueueSynchronously = () => {
      beatTimer = clrTimer(beatTimer);
      if (!playbackQueue.length && !get().isPlayingBeats) return;
      while (playbackQueue.length) applyPlaybackItem(playbackQueue.shift()!);
      finishBeatPlayback();
    };

    const haltCombatAnim = () => {
      clearSparState();
      stopAutoCombatInternal();
      flushPlaybackQueueSynchronously();
    };

    const roomHdrOf = (st: GameState, forceFull?: boolean) =>
      stampIds([selectSceneTextView(st, registry, forceFull ? { forceFull: true } : undefined).headerBlock])[0]!;

    const enterPlayingWithState = (
      baseState: GameState,
      extraBlocks: TextBlock[],
      source: 0 | 1 | 2,
      targetSlotId: SaveSlotId,
      nowUnixMs?: number,
      envelopeWallIdle?: WallIdleMeta | null,
      savedAtIso?: string,
    ): Promise<void> => {
      haltCombatAnim();
      activeStageRound = null;
      playerFirstPendingNote = false;
      pendingPostCombatStage = null;
      const nowMs = Math.floor(nowUnixMs ?? Date.now());
      let st = source === 0 ? baseState : reconcileStateWithRegistry(baseState, registry);
      let idleBlocks: TextBlock[] = [];
      if (source === 1) {
        const local = rwLocalMeta(targetSlotId);
        const seed = local && local.eventSeq >= st.eventSeq ? local : (envelopeWallIdle ?? null);
        const parsed = targetSlotId === 'auto' && savedAtIso ? Date.parse(savedAtIso) : 0;
        const anchor = parsed > 0 ? Math.floor(parsed) : nowMs;
        saveWallMeta(mkWallMeta(st.eventSeq, seed?.lastTickWallMs ?? anchor, seed?.maxSeenWallMs ?? anchor, seed?.carry ?? [0, 0, 0], tabId, seed?.combatEntryRates ?? ratesOf(st), seed?.newSkills, st.player.skills), targetSlotId);
      } else {
        rwLocalMeta(targetSlotId, null);
        wallMeta = null;
        ensureWallMeta(st, nowMs, targetSlotId);
      }
      if (!st.activeCombat && ((source === 1 && !st.activeDialogue) || (source !== 1 && st.offlineSession))) {
        [st, idleBlocks] = settleWallIdleOnState(st, nowMs, targetSlotId);
      }
      const extra = [...idleBlocks, ...extraBlocks];
      let initialBlocks: TextBlock[];
      if (st.activeCombat) {
        const c = st.activeCombat;
        const eName = npcNameOf(st, c.enemyId);
        const post = c.phase === 'post_combat_choice';
        const postBlock = post ? selectCombatTextDeck(st, registry)?.postCombatChoices : undefined;
        initialBlocks = [
          ...extra,
          mkNotice(st.eventSeq, wx(post ? 372 : 373, '请选饶命或击杀', eName, c.round), post ? 'plain' : 'emphasis'),
          ...(postBlock ? [postBlock] : []),
        ];
      } else if (st.activeDialogue) {
        const dlg = selectDialogueTextFrame(st, registry);
        initialBlocks = [...extra, ...(dlg ? [formatDialogueBlock(st, dlg), formatDialogueChoicesBlock(st, dlg)] : [])];
      } else {
        initialBlocks = [selectSceneTextView(st, registry, { forceFull: true }).headerBlock, ...extra.slice(-MAX_ROOM_FEEDBACK_BLOCKS)];
      }
      set({
        screen: 'playing',
        activeSlotId: targetSlotId,
        committedState: st,
        blocks: stampIds(initialBlocks),
        ...RESET_PLAY_SESSION,
        newSkills: wallMeta?.newSkills ?? [],
      });
      return persistAutoSave(st, targetSlotId, false);
    };

    const reply = (ok: boolean, message: string) => {
      set({ noticeBanner: message });
      return { ok, message };
    };

    const runSlotWrite = async (action: string, msg: string, work: () => Promise<void>) => {
      try {
        await runOnSaveChain(work);
        await refreshSlotsQuietly();
        return reply(true, msg);
      } catch (err) {
        return reply(false, err instanceof FutureVersionProtectedError ? err.message : `${action}失败：${err instanceof Error ? err.message : String(err)}`);
      }
    };

    const commitNewSlot = async (
      nextState: GameState,
      extra: TextBlock[],
      source: 0 | 2,
      targetSlotId: SaveSlotId | undefined,
      allowActiveFallback: boolean,
    ): Promise<{ ok: true } | { ok: false; message: string }> => {
      await flushPendingSaveNow();
      const slots = await refreshSlotsQuietly();
      const sid =
        targetSlotId ??
        (allowActiveFallback ? get().activeSlotId : null) ??
        slots.find((x) => x.status === 'empty')?.slotId ??
        (slots.length === 0 ? 'auto' : null);
      if (!sid) return reply(false, wx(374, '档位已满'));
      const hit = slots.find((x) => x.slotId === sid);
      if (hit?.status === 'future_locked') return reply(false, hit.warn ?? wx(375, '高版本保护'));
      await enterPlayingWithState(nextState, extra, source, sid);
      return { ok: true };
    };

    const restoreExternalPayload = (
      res: ReturnType<PlatformAdapter['importWxm1Code']>,
      noticeText: string,
      bannerMsg: string,
      targetSlotId?: SaveSlotId,
    ) =>
      withSlotOp(async () => {
        if (!res.ok) return reply(false, res.message);
        const r = await commitNewSlot(
          res.envelope.state,
          [mkNotice(res.envelope.state.eventSeq, noticeText, 'heal')],
          2,
          targetSlotId,
          get().screen === 'playing',
        );
        return r.ok ? reply(true, bannerMsg) : r;
      });

    const dispatchCmd: GameStoreState['dispatchCommand'] = (command, options) => {
      if (!getSt()) return;
      const cmdType = command.type;
      let sparStopBlk: TextBlock | null = null;
      if (isManualCombat(cmdType) || cmdType === 'INTERACT_NPC' || (cmdType !== 'START_COMBAT' && MOVE_CLOSE_COMMANDS.has(cmdType))) {
        if (get().sparRun) sparStopBlk = stopSpar(cmdType === 'INTERACT_NPC' ? '切换界面' : '手动接管');
        else stopAutoCombatInternal();
      }
      flushPlaybackQueueSynchronously();

      let prevState = getSt();
      if (!prevState || abortIfStaleTab(prevState)) return;

      const nowMs = Date.now();
      const curSlot = curSlotOf();
      let autoIdleBlocks: TextBlock[] = [];
      if (cmdType !== 'RESOLVE_IDLE' && !prevState.activeCombat && !prevState.activeDialogue) {
        [prevState, autoIdleBlocks] = settleWallIdleOnState(prevState, nowMs, curSlot, FORCE_FLUSH_COMMANDS.has(cmdType));
      }

      const prevCombat = prevState.activeCombat;
      const wasInDialogue = prevState.activeDialogue !== null;

      const res = step(prevState, command, registry);
      lastCmdAccepted = res.accepted;
      lastRejectReason = res.rejectReason ?? null;
      let nextState = res.nextState;
      const stepBlocks = stampIds(res.textBlocks);
      const isNowInCombat = nextState.activeCombat !== null;
      const startedEv = res.events.find((e) => e.type === 'COMBAT_STARTED');
      const endedEv = res.events.find((e) => e.type === 'COMBAT_ENDED');
      const endingEv = res.events.find((e) => e.type === 'ENDING_TRIGGERED');

      const snap = get();
      let drawer = snap.quickDrawer;
      let overlay = snap.activeOverlay;
      let nextEnding = snap.activeEnding;
      let nextSparRun = snap.sparRun;
      let sparBoutEnded = false;
      const np = nextState.player;
      const pp = prevState.player;

      if (endedEv && nextSparRun && (prevCombat || startedEv) && !isNowInCombat) {
        const bts = [...nextSparRun.bt];
        for (const [sid, sk] of Object.entries(np.skills)) {
          if (sk.level > (pp.skills[sid]?.level ?? 0)) bts.push(`${registry.getSkill(sid)?.name ?? sid} ${sk.level}级`);
        }
        const er = endedEv.result;
        nextSparRun = {
          ...nextSparRun,
          done: nextSparRun.done + 1,
          wins: nextSparRun.wins + (er === 'spar_win' ? 1 : 0),
          losses: nextSparRun.losses + (er === 'spar_loss' ? 1 : 0),
          draws: nextSparRun.draws + (er === 'fled' ? 1 : 0),
          exp: nextSparRun.exp + Math.max(0, np.exp - pp.exp),
          pot: nextSparRun.pot + Math.max(0, np.potential - pp.potential),
          bt: bts,
          gr: nextSparRun.gr || (!prevState.flags['flag_grad_cur'] && Boolean(nextState.flags['flag_grad_cur'])),
        };
        sparBoutEnded = true;
      }

      let nextPinned = snap.pinnedGuide;
      let nextGuideId = snap.activeGuideId;
      if (command.type === 'INTERACT_NPC' && res.accepted) {
        drawer = { kind: 'npc', npcId: command.npcId };
        overlay = null;
      } else if (command.type === 'ACCEPT_BOUNTY' && res.accepted) {
        nextPinned = null;
        nextGuideId = null;
        drawer = null;
      } else if ((command.type === 'CLAIM_BOUNTY' || command.type === 'ABANDON_BOUNTY') && res.accepted) {
        if (nextPinned?.nodeId === nextState.currentNodeId) nextPinned = null;
        if (!nextPinned || nextGuideId !== nextPinned.id) nextGuideId = null;
      } else if (MOVE_CLOSE_COMMANDS.has(cmdType)) {
        drawer = null;
        if (cmdType !== 'TELEPORT' && (cmdType !== 'FLY_TO_ANCHOR' || res.accepted)) overlay = null;
      } else if (isManualCombat(cmdType) || (prevCombat && !isNowInCombat)) {
        drawer = null;
      }
      if (
        nextPinned &&
        prevState.currentNodeId === nextPinned.nodeId &&
        (nextState.currentNodeId !== prevState.currentNodeId ||
          ((command.type === 'TALK_NPC' || command.type === 'START_COMBAT') &&
            res.accepted &&
            nextPinned.npcId === command.npcId))
      ) {
        if (nextGuideId === nextPinned.id) nextGuideId = null;
        nextPinned = null;
      }
      if (nextState.activeDialogue) drawer = overlay = null;
      if (endingEv) {
        haltCombatAnim();
        nextSparRun = null;
        sparBoutEnded = false;
        drawer = null;
        overlay = 'ending';
        nextEnding = selectEndingSummary(nextState, endingEv.endingId, registry, { title: endingEv.title, summary: endingEv.summary });
      }

      let feedback: string | null = res.rejectReason ?? null;
      if (!feedback && overlay !== null) {
        const fb = [...res.textBlocks].reverse().find((b) => (b.kind === 'system_notice' || b.kind === 'narration') && blockPlainText(b));
        feedback = fb ? blockPlainText(fb) : null;
      }
      if (
        res.accepted &&
        ((command.type === 'EQUIP_SKILL' && command.slot === 'force') ||
          (cmdType === 'AUTO_EQUIP_BEST' && np.equippedSkills.force !== pp.equippedSkills.force))
      ) {
        const rates = computeIdleRates(nextState, registry);
        if (rates.hasActiveSectForce && rates.bonusPct > 0) {
          const boost = wx(376, '挂机收益', rates.potPerHour, rates.bonusPct);
          feedback = feedback ? `${feedback} · ${boost}` : boost;
        }
      }

      const leavingSkills = snap.activeOverlay === 'skills' && overlay !== 'skills';
      const nextNewSkills = nextNewSkillsFor(
        leavingSkills ? [] : snap.newSkills,
        pp.skills,
        nextState,
        overlay === 'skills',
        snap.activeOverlay === 'skills' && !leavingSkills && res.accepted
          ? (id) =>
              cmdType === 'AUTO_EQUIP_BEST'
                ? Object.entries(np.equippedSkills).some(
                    ([sl, toId]) => toId === id && toId !== pp.equippedSkills[sl as keyof typeof pp.equippedSkills],
                  )
                : command.type === 'EQUIP_SKILL'
                  ? (command.skillId ?? pp.equippedSkills[command.slot]) === id
                  : 'skillId' in command && command.skillId === id
          : undefined,
      );

      const debounced = options?.debounceSave === true || isDebouncedCmd(cmdType);
      const chrome = {
        quickDrawer: drawer,
        activeOverlay: overlay,
        activeEnding: nextEnding,
        overlayFeedback: overlay !== null ? feedback : null,
        newSkills: nextNewSkills,
        pinnedGuide: nextPinned,
        activeGuideId: nextGuideId,
        ...(!prevCombat !== !isNowInCombat || nextState.currentNodeId !== prevState.currentNodeId || wasInDialogue !== (nextState.activeDialogue !== null) ? { isReviewing: false } : {}),
      };

      if (prevCombat || isNowInCombat || Boolean(startedEv)) {
        let replays = snap.combatReplays;
        let battleId = snap.batId;
        let selReplay = snap.selectedReplayBattleId;
        let baseStage: TextBlock[];
        let postPrefix: TextBlock[] = [];
        let postMeta = snap.postRep;
        const sc = command.type === 'START_COMBAT' ? command : null;
        const startEnemyId = sc?.npcId ?? startedEv?.enemyId ?? nextState.activeCombat?.enemyId ?? 'unknown';
        const startMode: 'spar' | 'duel' = sc?.mode ?? startedEv?.mode ?? nextState.activeCombat?.mode ?? 'spar';

        if (!prevCombat) {
          stopAutoCombatInternal();
          if (isNowInCombat) saveWallMeta({ ...ensureWallMeta(prevState, nowMs, curSlot), eventSeq: nextState.eventSeq, combatEntryRates: ratesOf(prevState, true) }, curSlot);
          else if (wallMeta?.combatEntryRates) saveWallMeta({ ...wallMeta, combatEntryRates: undefined }, curSlot);
          battleId = selReplay = `battle_${++battleSeq}`;
          const enemyFirst = startedEv ? !startedEv.playerFirst : stepBlocks.some(isTurn), efNote = enemyFirst ? wx(511, '敌先手') : undefined;
          activeStageRound = enemyFirst ? 1 : 0;
          playerFirstPendingNote = Boolean(startedEv?.playerFirst);
          replays = upsertReplayRound(replays, battleId, startEnemyId, startedEv?.enemyName ?? npcNameOf(nextState, startEnemyId), startMode, 1, stepBlocks, efNote);
          baseStage = enemyFirst ? [makeRoundHeader(1, nextState.eventSeq, efNote), ...autoIdleBlocks] : autoIdleBlocks;
          postPrefix = autoIdleBlocks;
          postMeta = null;
        } else {
          if (isNowInCombat && (!res.accepted || isDebouncedCmd(cmdType))) {
            const nextBlocks = [...snap.blocks];
            for (const b of stepBlocks) upsertReplaceInPlace(nextBlocks, { ...b, replaceKey: 'cn' });
            set({ committedState: res.accepted ? nextState : prevState, blocks: nextBlocks, ...chrome, ...(!res.accepted ? { isReviewing: false } : {}) });
            if (res.accepted) void persistAutoSave(nextState, curSlot, debounced);
            return;
          }
          if (!battleId && stepBlocks.some((b) => isTurn(b) || (isNowInCombat && b.kind === 'system_notice'))) battleId = selReplay = `battle_${++battleSeq}`;
          const actionRound = prevCombat.round, note = actionRound === 1 && playerFirstPendingNote ? wx(512, '你先手') : undefined;
          if (note) playerFirstPendingNote = false;
          if (battleId) {
            const toArchive = isNowInCombat ? stepBlocks : stepBlocks.filter((b) => isTurn(b) || b.kind === 'system_notice');
            if (toArchive.length) replays = upsertReplayRound(replays, battleId, prevCombat.enemyId, npcNameOf(prevState, prevCombat.enemyId), prevCombat.mode, actionRound, toArchive, note);
            selReplay = battleId;
          }
          baseStage = activeStageRound !== actionRound ? [makeRoundHeader(actionRound, nextState.eventSeq, note)] : snap.blocks.filter((b) => b.replaceKey !== 'cn');
          activeStageRound = actionRound;
          if (nextState.activeCombat?.phase === 'post_combat_choice') stopAutoCombatInternal();
          if (!isNowInCombat) {
            stopAutoCombatInternal();
            [nextState, postPrefix] = settleWallIdleOnState(nextState, nowMs, curSlot, false, false, true, wallMeta?.combatEntryRates);
          }
        }

        const quietMidSpar = Boolean(nextSparRun && nextSparRun.done >= 1 && isNowInCombat && snap.prefs.combatSpeed !== 'beat');
        let inc = quietMidSpar ? stepBlocks.map((b) => (b.quote ? { ...b, quote: undefined } : b)) : stepBlocks;
        let actBid = isNowInCombat || prevCombat ? battleId : null;
        const anim = snap.prefs.combatSpeed !== 'instant' && stepBlocks.some((b) => (b.beats?.length ?? 0) > 1);
        const isMidSpar = Boolean(sparBoutEnded && nextSparRun && nextSparRun.done > 1 && nextSparRun.done < nextSparRun.target && !nextSparRun.gr);
        if (!isNowInCombat) {
          const nonTurns = stepBlocks.filter((b) => !isTurn(b));
          const settlement = !prevCombat && !anim ? stepBlocks.slice(-MAX_ROOM_FEEDBACK_BLOCKS) : nonTurns.length ? nonTurns : stepBlocks;
          const rounds = battleId ? (replays.find((r) => r.battleId === battleId)?.rounds.length ?? 0) : 0;
          const lastId = settlement[settlement.length - 1]?.id;
          const post: readonly [TextBlock[], PostCombatReplayMeta | null] = isMidSpar
            ? [[roomHdrOf(nextState)], null]
            : [
                [roomHdrOf(nextState), ...postPrefix, ...settlement],
                battleId && rounds > 0 && lastId ? [battleId, rounds, lastId] : null,
              ];
          if (!anim) {
            activeStageRound = null;
            playerFirstPendingNote = false;
            [baseStage, postMeta] = post;
            inc = [];
            actBid = null;
          } else pendingPostCombatStage = post;
        }
        const head = { committedState: nextState, combatReplays: replays, batId: actBid, selectedReplayBattleId: selReplay, postRep: postMeta, sparRun: nextSparRun, ...chrome };
        const startPt = !prevCombat ? ZERO_PT : snap.lastPt;
        if (!anim) {
          let nextPt = isNowInCombat ? startPt : ZERO_PT;
          if (isNowInCombat) for (const b of stepBlocks) nextPt = mergePt(nextPt, b.frameSnapshot);
          set({ ...head, ...CLEAR_PLAYBACK, lastPt: nextPt, blocks: [...baseStage, ...inc] });
          if (sparBoutEnded && nextSparRun) settleSpar(nextSparRun);
        } else {
          const metaEnemyId = prevCombat ? prevCombat.enemyId : startEnemyId;
          const metaEnemyNpc = resolveCombatNpc(prevState, metaEnemyId, registry);
          const cs = prevCombat ? null : metaEnemyNpc?.combat_stats;
          const [tHp, tMax, tFull] = prevCombat
            ? [prevCombat.enemyHp, prevCombat.enemyMaxHp, prevCombat.enemyFullHp]
            : cs
              ? [cs.hp, cs.maxhp, cs.full_hp]
              : [0, 0, 0];
          const pFrame: CombatFrameSnapshot | null = prevCombat || cs
            ? {
                actorHp: pp.hp, actorMaxHp: pp.maxhp, actorFullHp: pp.fullHp,
                actorFp: pp.fp, actorMaxFp: pp.maxfp, actorMp: pp.mp, actorMaxMp: pp.maxmp,
                targetHp: tHp, targetMaxHp: tMax, targetFullHp: tFull,
                targetInjuryText: getEnemyExternalInjury(tHp, tFull, registry),
                activeStatusLabels: prevCombat ? collectCombatStatusItems(prevCombat, metaEnemyNpc?.name ?? metaEnemyId).map(([k]) => k) : [],
              }
            : null;
          const pMeta: PresentedCombatMeta = {
            enemyId: metaEnemyId,
            enemyRealm: metaEnemyNpc ? resolvePerceivedNpcRealm(pp, metaEnemyNpc, registry).displayLabel : '',
            mode: prevCombat ? prevCombat.mode : startMode,
            round: prevCombat ? prevCombat.round : 1,
          };
          playbackQueue = inc.flatMap((blk): PlaybackStepItem[] =>
            blk.beats?.length
              ? blk.beats.map((beat, idx) => [idx ? 2 : 1, blk.id, idx ? undefined : blk, idx + 1, beat.applyFrameAtBeat ? (blk.frameSnapshot ?? null) : undefined])
              : [[0, blk.id, blk, undefined, blk.frameSnapshot]],
          );
          if (sparBoutEnded && nextSparRun) pendingSparAdvance = sparRunToken;
          set({ ...head, blocks: baseStage, pFrame, pMeta, lastPt: startPt, beatProgress: {}, isPlayingBeats: true, overlayFeedback: null });
          stepBeat();
        }
      } else {
        let nextBlocks: TextBlock[];
        let nextPostReplay = snap.postRep;
        if (nextState.activeDialogue) {
          nextBlocks = [...(sparStopBlk ? [sparStopBlk] : []), ...autoIdleBlocks, ...stepBlocks];
          nextPostReplay = null;
        } else if (wasInDialogue || nextState.currentNodeId !== prevState.currentNodeId || res.events.some((e) => e.type === 'SCENE_ENTERED')) {
          nextPostReplay = null;
          let extraIdle: TextBlock[] = [];
          if (wasInDialogue) {
            [nextState, extraIdle] = settleWallIdleOnState(nextState, nowMs, curSlot, false, true);
          }
          const hdr = (!wasInDialogue && stepBlocks.find((b) => b.kind === 'room_header')) || roomHdrOf(nextState);
          nextBlocks = applyExplorationStageBlocks([hdr], [...(sparStopBlk ? [sparStopBlk] : []), ...autoIdleBlocks, ...extraIdle, ...(wasInDialogue ? stepBlocks : stepBlocks.filter((b) => b.kind !== 'room_header'))], hdr);
        } else {
          const onceChanged = nextState.inspectedOnceIds.length !== prevState.inspectedOnceIds.length;
          const hdr = roomHdrOf(nextState, onceChanged);
          nextBlocks = applyExplorationStageBlocks(onceChanged ? [hdr, ...snap.blocks.filter((b) => b.kind !== 'room_header')] : snap.blocks, [...autoIdleBlocks, ...stepBlocks], hdr);
          if (nextPostReplay && !nextBlocks.some((b) => b.id === nextPostReplay![2])) nextPostReplay = null;
        }
        set({ committedState: nextState, blocks: nextBlocks, postRep: nextPostReplay, lastPt: ZERO_PT, ...chrome, ...CLEAR_PLAYBACK });
      }
      void persistAutoSave(nextState, curSlot, debounced);
    };

    const startAuto = () => {
      const st = getSt();
      if (!st || !activeCombatOf(st) || abortIfStaleTab(st)) return;
      const check = chooseBestCombatDecision(st, registry);
      if (check.kind === 'soft_pause') return stopAutoCombatInternal(check.reason, true);
      resetAuto();
      const token = autoCombatRunToken;
      set({ autoCombatActive: true, acMsg: null, quickDrawer: null });
      if (!get().isPlayingBeats) runSingleAutoCombatStep(token);
    };

    const settleIdle = (nowUnixMs?: number) => {
      const st0 = getSt();
      if (!st0 || st0.activeCombat || st0.activeDialogue || abortIfStaleTab(st0)) return;
      const curSlot = curSlotOf();
      const [st, blks, settled] = settleWallIdleOnState(st0, nowUnixMs ?? Date.now(), curSlot);
      if (!settled) return;
      set({ committedState: st, blocks: blks.length ? applyExplorationStageBlocks(get().blocks, blks) : get().blocks });
      void persistAutoSave(st, curSlot, false);
    };

    const leaveTo = (reason: string): boolean => {
      if (clearSkillsLeave()) return true;
      stopSpar(reason);
      return false;
    };

    const openRep = (battleId?: string) => {
      if (leaveTo('查看回放')) return;
      haltCombatAnim();
      const cur = get();
      set({
        activeOverlay: 'replay',
        selectedReplayBattleId: battleId ?? cur.batId ?? cur.selectedReplayBattleId ?? cur.combatReplays[0]?.battleId ?? null,
        ...CLEAR_OVERLAY_CHROME,
      });
    };

    const loadSlot = async (slotId: SaveSlotId, nowUnixMs?: number) => {
      await flushPendingSaveNow();
      const loaded = await adapter.loadSlot(slotId);
      if (loaded.status !== 'ok') return reply(false, loaded.status === 'empty' ? '存档为空。' : loaded.error.message);
      await enterPlayingWithState(
        loaded.envelope.state,
        loaded.recoveredFromBackup && loaded.warn ? [mkNotice(loaded.envelope.state.eventSeq, `· ${loaded.warn}`, 'warning')] : [],
        1,
        slotId,
        nowUnixMs,
        parseWallIdleMeta(loaded.envelope.extensions?.['wallIdle'], loaded.envelope.state.player.skills),
        loaded.envelope.saved_at,
      );
      return reply(true, loaded.recoveredFromBackup ? (loaded.warn ?? wx(430, '已恢复')) : '已读档。');
    };

    return {
      registry,
      adapter,
      booted: false,
      screen: 'create',
      activeSlotId: null,
      committedState: null,
      blocks: [],
      ...RESET_PLAY_SESSION,
      batchGranularity: 'until_stop',
      prefs: { ...DEFAULT_UI_PREFERENCES },
      slotSummaries: [],
      noticeBanner: null,

      async boot() {
        if (get().booted) return;
        return (bootPromise ??= (async () => {
          let slotSummaries: SlotSummary[] = [];
          let noticeBanner: string | null = null;
          let prefs: UiPreferences;
          try {
            await adapter.initEnv();
            [prefs, slotSummaries] = await Promise.all([adapter.loadPreferences(), adapter.listSlots(registry)]);
          } catch {
            prefs = await adapter.loadPreferences().catch(() => ({ ...DEFAULT_UI_PREFERENCES }));
            noticeBanner = wx(377, '请导码备份');
          }
          set({ booted: true, prefs, slotSummaries, ...(noticeBanner ? { noticeBanner } : {}) });
        })().finally(() => {
          bootPromise = null;
        }));
      },

      startNewGame: (options: CreateGameOptions, targetSlotId?: SaveSlotId) =>
        withSlotOp(async () => {
          const intro = [mkNotice(0, wx(378, '初到安平'))];
          const st = createNewGame(options, registry);
          if (!get().booted && !targetSlotId && !pendingDebouncedSave) {
            await enterPlayingWithState(st, intro, 0, 'auto');
            return { ok: true };
          }
          return commitNewSlot(st, intro, 0, targetSlotId, false);
        }),

      async returnToCreateScreen() {
        await activeSlotOp?.catch(() => {});
        if (activeSlotOp) return;
        await withSlotOp(async () => {
          clearSkillsLeave(true);
          haltCombatAnim();
          await flushPendingSaveNow();
          await refreshSlotsQuietly();
          set({ screen: 'create', activeOverlay: null, noticeBanner: null, sparRun: null, newSkills: [], lastPt: ZERO_PT, pinnedGuide: null, activeGuideId: null, ...CLEAR_OVERLAY_CHROME });
          return { ok: true };
        });
      },

      dispatchCommand: dispatchCmd,
      fastForwardBeats: flushPlaybackQueueSynchronously,
      startAutoCombat: startAuto,
      stopAutoCombat: (r?: string) => (get().sparRun ? void stopSpar(r) : stopAutoCombatInternal(r, Boolean(r))),

      startContinuousSpar(npcId: string, target: number) {
        const st = getSt();
        const npc = st && !st.activeCombat && !st.activeDialogue && !abortIfStaleTab(st) ? resolveCombatNpc(st, npcId, registry) : null;
        if (!npc) return;
        clearSkillsLeave();
        clearSparState();
        set({
          sparRun: { npcId, npcName: npc.name, target: clampInt(target, 1, 20), current: 1, done: 0, wins: 0, losses: 0, draws: 0, exp: 0, pot: 0, bt: [], gr: false },
          quickDrawer: null,
          activeOverlay: null,
        });
        launchSparBout(sparRunToken, true);
      },

      stopContinuousSpar: (r?: string) => { stopSpar(r); },
      setReviewing: (isReviewing: boolean) => { if (get().isReviewing !== isReviewing) set({ isReviewing }); },

      setActiveOverlay(tab: OverlayTab | null) {
        if (tab !== 'skills' && clearSkillsLeave()) return;
        if (tab === 'replay') return openRep();
        if (tab !== null) { stopSpar('切换界面'); settleIdle(); }
        set({
          ...(tab !== null && get().noticeBanner === saveErrMsg ? {} : { noticeBanner: null }),
          activeOverlay: tab,
          ...CLEAR_OVERLAY_CHROME,
        });
      },

      openReplay: openRep,

      openEndingSummary(endingId: string) {
        if (leaveTo('触发终局')) return;
        stopAutoCombatInternal();
        const st = getSt();
        if (st) set({ activeOverlay: 'ending', activeEnding: selectEndingSummary(st, endingId, registry), ...CLEAR_OVERLAY_CHROME });
      },

      toggleQuickDrawer(next: QuickDrawerState) {
        if (next) { stopSpar('切换界面'); settleIdle(); }
        set(({ quickDrawer: cur }) => ({
          quickDrawer: next && cur?.kind === next.kind && (next.kind !== 'npc' || (cur.kind === 'npc' && cur.npcId === next.npcId)) ? null : next,
        }));
      },

      openNpcFromDialogue(npcId: string, focusSection?: NpcDrawerFocusSection) {
        const st = getSt();
        if (!st) return;
        if (st.activeDialogue) dispatchCmd({ type: 'END_DIALOGUE' });
        else settleIdle();
        const after = getSt();
        if (after && !after.activeDialogue && !after.activeCombat) {
          if (clearSkillsLeave()) return;
          set({ quickDrawer: focusSection ? { kind: 'npc', npcId, focusSection } : { kind: 'npc', npcId }, activeOverlay: null });
        }
      },

      pinMapGuide(target: PinnedGuideInput) {
        if (!clearSkillsLeave()) set({ pinnedGuide: target, activeGuideId: target.id, activeOverlay: null, ...CLEAR_OVERLAY_CHROME });
      },

      cycleMapGuide(targetId?: string) {
        if (targetId) {
          if (!clearSkillsLeave()) set({ pinnedGuide: null, activeGuideId: targetId, activeOverlay: null, ...CLEAR_OVERLAY_CHROME });
          return;
        }
        const st = getSt();
        const cur = get();
        const g = st ? selectMapGuidance(st, registry, { pinned: cur.pinnedGuide, activeGuideId: cur.activeGuideId }) : null;
        if (g && g.targets.length >= 2) {
          set({ activeGuideId: g.targets[(g.targets.findIndex((t) => t.id === g.active?.id) + 1) % g.targets.length]!.id });
        }
      },

      clearPinnedGuide() {
        const cur = get();
        set({ pinnedGuide: null, ...(cur.pinnedGuide && cur.activeGuideId === cur.pinnedGuide.id ? { activeGuideId: null } : {}) });
      },

      setBatchGranularity: (batchGranularity: BatchGranularity) => set({ batchGranularity }),

      runInstantBatch(planInput: InstantBatchInput) {
        let st = getSt();
        if (!st) return;
        flushPlaybackQueueSynchronously();
        if (abortIfStaleTab(st)) return;
        let incoming: TextBlock[] = [];
        if (!st.activeCombat && !st.activeDialogue) {
          [st, incoming] = settleWallIdleOnState(st, Date.now(), curSlotOf(), true);
        }
        const gran = planInput.granularity ?? get().batchGranularity;
        const res = stepBatch(st, { ...planInput, granularity: gran }, { stopOnEncounter: true, stopOnBreakthrough: gran === 'one_step' }, registry);
        const last = res.textBlocks[res.textBlocks.length - 1];
        if (last) incoming.push(...stampIds([last]));
        const after = get();
        const nextBlocks = applyExplorationStageBlocks(after.blocks, incoming, roomHdrOf(res.nextState));
        const prevMeta = after.postRep;
        const nextNewSkills = nextNewSkillsFor(
          after.newSkills,
          st.player.skills,
          res.nextState,
          after.activeOverlay === 'skills',
          after.activeOverlay === 'skills' && planInput.skillId && res.executedSteps > 0 ? (id) => id === planInput.skillId : undefined,
        );
        set({
          committedState: res.nextState,
          blocks: nextBlocks,
          postRep: prevMeta && nextBlocks.some((b) => b.id === prevMeta[2]) ? prevMeta : null,
          overlayFeedback: after.activeOverlay !== null ? (blockPlainText(last) || null) : null,
          newSkills: nextNewSkills,
        });
        void persistAutoSave(res.nextState, curSlotOf(), false);
      },

      settleIdleNow: settleIdle,

      getPendingIdlePreview(nowUnixMs?: number): PendingIdlePreview {
        const st = getSt();
        if (!st) return EMPTY_IDLE_PREVIEW;
        return previewPendingIdle(
          st,
          registry,
          st.activeDialogue ? Number.NaN : Math.floor(nowUnixMs ?? Date.now()),
          wallMeta
            ? {
                lastWallClockMs: wallMeta.lastTickWallMs,
                maxSeenWallMs: wallMeta.maxSeenWallMs,
                carry: wallMeta.carry,
                ...(wallMeta.combatEntryRates ? { maxRates: wallMeta.combatEntryRates } : {}),
              }
            : undefined,
        );
      },

      getWallIdleMetaForTesting() {
        return wallMeta
          ? {
              ...wallMeta,
              carry: [...wallMeta.carry] as [number, number, number],
              ...(wallMeta.newSkills ? { newSkills: [...wallMeta.newSkills] } : {}),
            }
          : null;
      },

      updatePreferences(patch: Partial<UiPreferences>, options?: { debounceSave?: boolean }) {
        const nextPrefs: UiPreferences = { ...get().prefs, ...patch };
        set({ prefs: nextPrefs });
        prefsDebounceTimer = clrTimer(prefsDebounceTimer);
        pendingPrefs = nextPrefs;
        if (options?.debounceSave) prefsDebounceTimer = setTimeout(flushPrefs, 300);
        else void flushPrefs();
      },

      saveToManualSlot: (slotId: SaveSlotId) =>
        withSlotOp(async () => {
          const st = getSt();
          if (!st) return reply(false, '暂无进度。');
          await flushPendingSaveNow();
          const nowMs = Date.now();
          const same = get().activeSlotId === slotId;
          const meta = same
            ? syncWall(st, nowMs, slotId)
            : mkWallMeta(st.eventSeq, nowMs, nowMs, [0, 0, 0], tabId, ratesOf(st), wallMeta?.newSkills, st.player.skills);
          return runSlotWrite('保存', '已保存。', async () => {
            await writeSlot(slotId, st, meta);
            if (!same) rwLocalMeta(slotId, null);
          });
        }),

      loadFromSlot: (slotId: SaveSlotId, nowUnixMs?: number) => withSlotOp(() => loadSlot(slotId, nowUnixMs)),

      deleteSlot: (slotId: SaveSlotId) =>
        withSlotOp(async () => {
          if (get().activeSlotId === slotId) {
            clrSave();
            haltCombatAnim();
            wallMeta = null;
            set({ activeSlotId: null, screen: 'create', committedState: null, blocks: [], ...RESET_PLAY_SESSION });
          } else {
            await flushPendingSaveNow();
          }
          return runSlotWrite('删除', `已删除${SLOT_DISPLAY_LABELS[slotId]}。`, async () => {
            await adapter.deleteSlot(slotId);
            rwLocalMeta(slotId, null);
          });
        }),

      importFromWxm1: (rawCode: string, targetSlotId?: SaveSlotId) =>
        restoreExternalPayload(adapter.importWxm1Code(rawCode), wx(431, '已读档'), wx(432, '已导入'), targetSlotId),

      importFromJson: (rawJson: string, targetSlotId?: SaveSlotId) =>
        restoreExternalPayload(adapter.importJsonString(rawJson), wx(433, '已载档'), wx(434, '已导入'), targetSlotId),

      exportCurrentWxm1() {
        const st = getSt();
        return st ? adapter.exportWxm1Code(st, registry.contentHash, registry.rumorTextById) : null;
      },

      exportCurrentJson(slotId = 'exported') {
        const st = getSt();
        return st ? adapter.exportJsonString(st, slotId, registry.contentHash) : null;
      },

      flushPendingSaveNow,

      disposeTimers() {
        beatTimer = clrTimer(beatTimer);
        resetAuto();
        clearSparState();
        clrSave();
        clrPrefs();
      },
    };
  });
}
