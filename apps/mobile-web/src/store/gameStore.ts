import type { ContentRegistry } from '@wuxia/content-schema';
import {
  IDLE_DENOMINATOR,
  chooseBestCombatDecision,
  clampInt,
  computeIdleRates,
  computeIdleTick,
  computeInjuryTierIndex,
  createNewGame,
  formatDialogueBlock,
  formatDialogueChoicesBlock,
  previewPendingIdle,
  reconcileStateWithRegistry,
  resolveCombatNpc,
  resolveLegacyOfflineSessionSec,
  selectCombatTextDeck,
  selectDialogueTextFrame,
  selectEndingSummary,
  selectSceneTextView,
  step,
  stepBatch,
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
export const MAX_COMBAT_REPLAYS = 3;
export const MAX_REPLAY_ROUNDS = 200;
export const AUTO_IDLE_META_STORAGE_KEY = 'wuxia_auto_meta_v1';
const SEVERE_ROLLBACK_MS = 300_000;
const DEFAULT_REAL_AGE_YEAR_SEC = 6048;

function mkSet(s: string): Set<string> {
  return new Set(s.split(','));
}
const FORCE_FLUSH_COMMANDS = mkSet(
  'EQUIP_SKILL,LEARN_SKILL,PRACTICE_SKILL,STUDY_POT_SKILL,STUDY_MANUAL,AUTO_EQUIP_BEST,CLAIM_BOUNTY,FORGE_CUSTOM_WEAPON,REFORGE_CUSTOM_WEAPON,RESOLVE_REFORGE,START_COMBAT,TALK_NPC',
);
const isManualCombat = (t: string) => t.startsWith('COMBAT_') && t !== 'COMBAT_AUTO_TURN';
const MOVE_CLOSE_COMMANDS = mkSet('MOVE,GO_BACK,TELEPORT,FLY_TO_ANCHOR,TALK_NPC,START_COMBAT');
const isDebouncedCmd = (t: string) => t.startsWith('SET_');

export interface WallIdleMeta {
  eventSeq: number;
  lastTickWallMs: number;
  maxSeenWallMs: number;
  carry: [number, number, number];
  combatEntryRates?: [number, number, number];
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
  readonly mode: 'spar' | 'duel';
  readonly round: number;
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

export interface PostCombatReplayMeta {
  readonly bid: string;
  readonly rounds: number;
  readonly afterId: string;
}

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
  beatProgress: Record<string, number>;
  isPlayingBeats: boolean;
  autoCombatActive: boolean;
  acMsg: string | null;
  prefs: UiPreferences;
  slotSummaries: SlotSummary[];
  noticeBanner: string | null;
  overlayFeedback: string | null;

  boot(): Promise<void>;
  startNewGame(options: CreateGameOptions, targetSlotId?: SaveSlotId): Promise<{ ok: boolean; message?: string }>;
  returnToCreateScreen(): Promise<void>;
  dispatchCommand(command: GameCommand, options?: { debounceSave?: boolean }): void;
  fastForwardBeats(): void;
  startAutoCombat(): void;
  stopAutoCombat(reason?: string): void;
  setReviewing(reviewing: boolean): void;
  setActiveOverlay(tab: OverlayTab | null): void;
  openReplay(battleId?: string): void;
  openEndingSummary(endingId: string): void;
  toggleQuickDrawer(next: QuickDrawerState): void;
  openNpcFromDialogue(npcId: string, focusSection?: NpcDrawerFocusSection): void;
  setBatchGranularity(granularity: BatchGranularity): void;
  runInstantBatch(plan: InstantBatchInput): void;
  studyManualBatch(itemId: string, skillId?: string, granularity?: BatchGranularity): void;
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

const COMBAT_INLINE_NOTICE_KEY = 'combat_inline_notice';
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
  autoCombatActive: false,
  acMsg: null as string | null,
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
): { exp: number; pot: number; gold: number; overrides: LiveResourceOverrides | undefined } {
  const exp = p.exp + (live?.deltaExp ?? 0);
  const pot = p.potential + (live?.deltaPot ?? 0);
  const gold = p.gold + (live?.deltaGold ?? 0);
  return { exp, pot, gold, overrides: exp !== p.exp || pot !== p.potential || gold !== p.gold ? { exp, potential: pot, gold } : undefined };
}

function mkNotice(
  id: string,
  seq: number,
  text: string,
  kind: TextBlock['spans'][number]['kind'] = 'plain',
  replaceKey?: string,
): TextBlock {
  return { id, seq, kind: 'system_notice', ...(replaceKey ? { replaceKey } : {}), spans: [{ kind, text }] };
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

export function formatIdleRateSummary(rates: IdleRateSnapshot, offlineCapSec: number, advancesAge = false): string {
  const capTag = offlineCapSec > 0 ? `${Math.floor(offlineCapSec / 3600)}时封顶` : '离线不限时';
  const ageTag = advancesAge ? ' · 真时增岁，高境驻颜' : '';
  const forceTag = rates.hasActiveSectForce && rates.activeForceName ? `${rates.activeForceName} +${rates.bonusPct}% · ` : '';
  return `自动增长：实战经验 +${rates.expPerHour}/时 · 潜能 +${rates.potPerHour}/时（${forceTag}${capTag}${ageTag}）`;
}

function mkWallMeta(
  eventSeq: number,
  lastTickWallMs: number,
  maxSeenWallMs: number,
  carry: [number, number, number],
  tabId: string,
  combatEntryRates?: [number, number, number],
): WallIdleMeta {
  return { eventSeq, lastTickWallMs, maxSeenWallMs, carry, ...(combatEntryRates ? { combatEntryRates } : {}), tabId };
}

function parseWallIdleMeta(raw: unknown): WallIdleMeta | null {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch { return null; }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const r = obj as Record<string, unknown>;
  const t3 = (v: unknown, mx: number) =>
    Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(Number(x)))
      ? (v.map((x) => clampInt(Number(x), 0, mx)) as [number, number, number])
      : null;
  const n = [r['eventSeq'], r['lastTickWallMs'], r['maxSeenWallMs']].map(Number);
  const carry = t3(r['carry'], IDLE_DENOMINATOR - 1);
  if (!carry || n.some((x) => !Number.isFinite(x) || x < 0)) return null;
  return mkWallMeta(
    Math.floor(n[0]!),
    Math.floor(n[1]!),
    Math.floor(n[2]!),
    carry,
    typeof r['tabId'] === 'string' && r['tabId'] ? r['tabId'] : 't0',
    t3(r['combatEntryRates'], Number.MAX_SAFE_INTEGER) ?? undefined,
  );
}

function getRatesTuple(state: GameState, reg: ContentRegistry): [number, number, number] {
  const r = computeIdleRates(state, reg);
  return [r.potPerHour, r.expPerHour, r.goldPerHour];
}

export function getEnemyExternalInjury(hp: number, fullHp: number, reg: ContentRegistry): string {
  const levels = reg.realms.injury_levels;
  return levels.length ? (levels[clampInt(computeInjuryTierIndex(hp, fullHp), 0, levels.length - 1)]?.external_desc ?? '气息尚稳') : '气息尚稳';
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
        : [...rounds, { round, ...(note ? { note } : {}), blocks: archive }].slice(-MAX_REPLAY_ROUNDS);
  }
  const updated: CombatReplayRecord = { ...base, rounds };
  return idx >= 0 ? replays.map((r, i) => (i === idx ? updated : r)) : [updated, ...replays].slice(0, MAX_COMBAT_REPLAYS);
}

function makeCombatFrame(
  p: GameState['player'],
  targetHp: number,
  targetMaxHp: number,
  targetFullHp: number,
  reg: ContentRegistry,
  activeStatusLabels: string[],
): CombatFrameSnapshot {
  return {
    actorHp: p.hp, actorMaxHp: p.maxhp, actorFullHp: p.fullHp,
    actorFp: p.fp, actorMaxFp: p.maxfp, actorMp: p.mp, actorMaxMp: p.maxmp,
    targetHp, targetMaxHp, targetFullHp,
    targetInjuryText: getEnemyExternalInjury(targetHp, targetFullHp, reg),
    activeStatusLabels,
  };
}

function makeStore<T extends object>(init: (set: StoreApi<T>['setState'], get: () => T) => T): StoreApi<T> {
  let state!: T;
  const listeners = new Set<(s: T, prev: T) => void>();
  const setState: StoreApi<T>['setState'] = (partial, replace) => {
    const next = typeof partial === 'function' ? (partial as (s: T) => T | Partial<T>)(state) : partial;
    if (!Object.is(next, state)) {
      const prev = state;
      state = replace || typeof next !== 'object' || next === null ? (next as T) : { ...state, ...next };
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
  const metaStorageKey = adapter.metaStorageKey ?? AUTO_IDLE_META_STORAGE_KEY;

  let wallMeta: WallIdleMeta | null = null;
  let beatTimer: ReturnType<typeof setTimeout> | null = null;
  let playbackQueue: PlaybackStepItem[] = [];
  let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingDebouncedSave: readonly [SaveSlotId, GameState, WallIdleMeta] | null = null;
  let saveChain: Promise<void> = Promise.resolve();
  let prefsDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let autoCombatTimer: ReturnType<typeof setTimeout> | null = null;
  let autoCombatRunToken = 0;
  let consecutiveFreeAutoTurns = 0;
  let bootPromise: Promise<void> | null = null;
  let uniqueBlockCounter = 0;
  let battleSeq = 0;
  let activeStageRound: number | null = null;
  let playerFirstPendingNote = false;
  let pendingPostCombatStage: readonly [TextBlock[], PostCombatReplayMeta | null] | null = null;

  const npcNameOf = (st: GameState, id: string) => resolveCombatNpc(st, id, registry)?.name ?? id;

  const rwLocalMeta = (slotId: SaveSlotId, next?: WallIdleMeta | null): WallIdleMeta | null => {
    const key = slotId === 'auto' ? metaStorageKey : `${metaStorageKey}:${slotId}`;
    try {
      if (typeof localStorage === 'undefined') return null;
      if (next === undefined) {
        const raw = localStorage.getItem(key);
        return raw ? parseWallIdleMeta(raw) : null;
      }
      if (next === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
    } catch { /* ignore */ }
    return next ?? null;
  };

  const saveWallMeta = (next: WallIdleMeta, slotId: SaveSlotId): WallIdleMeta => (
    rwLocalMeta(slotId, (wallMeta = next)),
    next
  );

  const ensureWallMeta = (state: GameState, nowMs: number, slotId: SaveSlotId): WallIdleMeta => {
    if (wallMeta) return wallMeta;
    const t = Math.floor(nowMs);
    return saveWallMeta(mkWallMeta(state.eventSeq, t, t, [0, 0, 0], tabId, state.activeCombat ? getRatesTuple(state, registry) : undefined), slotId);
  };

  const stampIds = (raw: readonly TextBlock[]): TextBlock[] =>
    raw.map((b) => ({ ...b, id: `${b.id}_u${++uniqueBlockCounter}` }));

  const clrTimer = (t: ReturnType<typeof setTimeout> | null) => {
    if (t !== null) clearTimeout(t);
    return null;
  };

  const makeRoundHeader = (round: number, seq: number, note?: string): TextBlock =>
    mkNotice(`round_hdr_${round}_u${++uniqueBlockCounter}`, seq, note ? `── 第 ${round} 合（${note}） ──` : `── 第 ${round} 合 ──`, 'emphasis');

  return makeStore<GameStoreState>((set, get) => {
    const curSlotOf = (): SaveSlotId => get().activeSlotId ?? 'auto';
    const noteIf = (rb: string | null) => {
      if (rb) set({ noticeBanner: rb });
    };

    const stopAutoCombatInternal = (reason?: string, appendNoticeBlock = false) => {
      autoCombatRunToken += 1;
      consecutiveFreeAutoTurns = 0;
      autoCombatTimer = clrTimer(autoCombatTimer);
      const cur = get();
      if (!cur.autoCombatActive && !reason) return;
      const st = cur.committedState;
      const blocks =
        appendNoticeBlock && reason && st?.activeCombat
          ? upsertCombatBlock(cur.blocks, stampIds([mkNotice(`auto_pause_${st.eventSeq}`, st.eventSeq, reason, 'warning', COMBAT_INLINE_NOTICE_KEY)])[0]!)
          : cur.blocks;
      set({ autoCombatActive: false, acMsg: reason ?? null, blocks });
    };

    const activeCombatOf = (st: GameState | null) => (st?.activeCombat?.phase === 'active' ? st.activeCombat : null);

    const scheduleAutoCombatNextTick = (token: number) => {
      autoCombatTimer = clrTimer(autoCombatTimer);
      const cur = get();
      if (token !== autoCombatRunToken || !cur.autoCombatActive || cur.isPlayingBeats) return;
      if (!activeCombatOf(cur.committedState)) return stopAutoCombatInternal();
      const sp = cur.prefs.combatSpeed;
      autoCombatTimer = setTimeout(() => {
        autoCombatTimer = null;
        runSingleAutoCombatStep(token);
      }, sp === 'instant' ? 220 : sp === 'fast' ? 280 : 420);
    };

    const runSingleAutoCombatStep = (token: number) => {
      const cur = get();
      if (token !== autoCombatRunToken || !cur.autoCombatActive) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return stopAutoCombatInternal('后台暂停自动战斗。');
      const st = cur.committedState;
      const ac = activeCombatOf(st);
      if (!st || !ac) return stopAutoCombatInternal();
      const dec = chooseBestCombatDecision(st, registry);
      if (dec.kind === 'soft_pause') return stopAutoCombatInternal(dec.reason, true);
      get().dispatchCommand({ type: 'COMBAT_AUTO_TURN' });
      if (token !== autoCombatRunToken || !get().autoCombatActive) return;
      const after = get().committedState;
      if (!after?.activeCombat || after.activeCombat.phase === 'post_combat_choice') return stopAutoCombatInternal();
      if (after.eventSeq <= st.eventSeq) return stopAutoCombatInternal('自动未推进，切回手操。', true);
      if (after.activeCombat.round === ac.round) {
        if (++consecutiveFreeAutoTurns >= 2) return stopAutoCombatInternal('免合保护，切回手操。', true);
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

    const enqueueSlotWrite = (targetSlot: SaveSlotId, stateToSave: GameState, meta: WallIdleMeta): Promise<void> =>
      (saveChain = saveChain.then(async () => {
        try {
          await writeSlot(targetSlot, stateToSave, meta);
          await refreshSlotsQuietly();
        } catch { /* ignore */ }
      }));

    const flushPendingSaveNow = (): Promise<void> => {
      saveDebounceTimer = clrTimer(saveDebounceTimer);
      const job = pendingDebouncedSave;
      pendingDebouncedSave = null;
      return job ? enqueueSlotWrite(job[0], job[1], job[2]) : saveChain;
    };

    const syncWall = (st: GameState, nowMs: number, slotId: SaveSlotId): WallIdleMeta => {
      const base = ensureWallMeta(st, nowMs, slotId);
      return saveWallMeta({ ...base, eventSeq: st.eventSeq, maxSeenWallMs: Math.max(base.maxSeenWallMs, nowMs) }, slotId);
    };

    const persistAutoSave = (stateToSave: GameState, targetSlot: SaveSlotId, debounced = false): Promise<void> => {
      saveDebounceTimer = clrTimer(saveDebounceTimer);
      pendingDebouncedSave = null;
      const syncedMeta = syncWall(stateToSave, Date.now(), targetSlot);
      if (debounced) {
        pendingDebouncedSave = [targetSlot, stateToSave, syncedMeta];
        saveDebounceTimer = setTimeout(() => { void flushPendingSaveNow(); }, 300);
        return Promise.resolve();
      }
      return enqueueSlotWrite(targetSlot, stateToSave, syncedMeta);
    };

    const abortIfStaleTab = (curState: GameState): boolean => {
      const slotId = get().activeSlotId;
      if (!slotId) return false;
      const local = rwLocalMeta(slotId);
      if (local && local.tabId !== tabId && local.eventSeq > curState.eventSeq) {
        stopAutoCombatInternal();
        set({ noticeBanner: '其他页已更新，同步中…' });
        void get().loadFromSlot(slotId);
        return true;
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
    ): readonly [GameState, TextBlock[], boolean, string | null] => {
      if (state.activeCombat) return [state, [], false, null];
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
        if (nowMs < maxSeenWallMs - SEVERE_ROLLBACK_MS) {
          dropEntry();
          return [state, [], false, '时间回调，挂机计 0。'];
        }
        const rawSec = nowMs < lastTickWallMs || nowMs < maxSeenWallMs ? 0 : Math.floor((nowMs - lastTickWallMs) / 1000);
        if (rawSec <= 0) {
          dropEntry(Math.max(maxSeenWallMs, nowMs));
          return [state, [], false, null];
        }
        const tick = computeIdleTick(state, registry, rawSec, carry, maxRates);
        if (
          !forceFlush &&
          !tick.hasAnyGain &&
          !(
            registry.balance.clock.offline_advances_age &&
            Math.max(0, Math.floor(Number.isFinite(state.player.ageProgressSec ?? 0) ? (state.player.ageProgressSec ?? 0) : 0)) + tick.cappedSec >= Math.max(1, registry.balance.clock.real_age_year_sec ?? DEFAULT_REAL_AGE_YEAR_SEC)
          ) &&
          rawSec < 60
        ) {
          dropEntry(Math.max(maxSeenWallMs, nowMs));
          return [state, [], false, null];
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
      saveWallMeta(mkWallMeta(res.nextState.eventSeq, nextLastTickMs, Math.max(maxSeenWallMs, nowMs), ev ? ([...ev.nextCarry] as [number, number, number]) : carry, tabId), slotId);
      return [res.nextState, stampIds(res.textBlocks), true, null];
    };

    const applyPlaybackItem = ([kind, blockId, block, beatCount, applyFrame]: PlaybackStepItem) => {
      const cur = get();
      set({
        ...(block ? { blocks: upsertCombatBlock(cur.blocks, block) } : {}),
        ...(kind > 0 ? { beatProgress: { ...cur.beatProgress, [blockId]: beatCount ?? 1 } } : {}),
        ...(applyFrame !== undefined ? { pFrame: applyFrame } : {}),
      });
    };

    const finishBeatPlayback = () => {
      if (pendingPostCombatStage) {
        const [blocks, postRep] = pendingPostCombatStage;
        pendingPostCombatStage = null;
        activeStageRound = null;
        playerFirstPendingNote = false;
        stopAutoCombatInternal();
        set({ ...CLEAR_PLAYBACK, blocks, postRep, batId: null });
        return;
      }
      set(CLEAR_PLAYBACK);
      if (get().autoCombatActive) scheduleAutoCombatNextTick(autoCombatRunToken);
    };

    const stepBeat = () => {
      const nextItem = playbackQueue.shift();
      if (nextItem) applyPlaybackItem(nextItem);
      if (!playbackQueue.length) finishBeatPlayback();
      else scheduleNextBeat();
    };

    const scheduleNextBeat = () => {
      beatTimer = clrTimer(beatTimer);
      if (!playbackQueue.length) return finishBeatPlayback();
      const sp = get().prefs.combatSpeed;
      beatTimer = setTimeout(stepBeat, sp === 'fast' ? 150 : sp === 'instant' ? 0 : 360);
    };

    const flushPlaybackQueueSynchronously = () => {
      beatTimer = clrTimer(beatTimer);
      if (!playbackQueue.length && !get().isPlayingBeats) return;
      while (playbackQueue.length) applyPlaybackItem(playbackQueue.shift()!);
      finishBeatPlayback();
    };

    const haltCombatAnim = () => {
      stopAutoCombatInternal();
      flushPlaybackQueueSynchronously();
    };

    const roomHdrOf = (st: GameState, forceFull?: boolean) =>
      stampIds([selectSceneTextView(st, registry, forceFull ? { forceFull: true } : undefined).headerBlock])[0]!;

    const enterPlayingWithState = (
      baseState: GameState,
      extraBlocks: TextBlock[],
      source: 'new_game' | 'load_slot' | 'external_import',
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
      let st = source === 'new_game' ? baseState : reconcileStateWithRegistry(baseState, registry);
      let idleBlocks: TextBlock[] = [];
      let rollbackNotice: string | null = null;
      if (source === 'load_slot') {
        const local = rwLocalMeta(targetSlotId);
        const seed = local && local.eventSeq >= st.eventSeq ? local : (envelopeWallIdle ?? null);
        const parsed = savedAtIso ? Date.parse(savedAtIso) : NaN;
        const anchor = targetSlotId === 'auto' && Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : nowMs;
        saveWallMeta(mkWallMeta(st.eventSeq, seed?.lastTickWallMs ?? anchor, seed?.maxSeenWallMs ?? anchor, seed?.carry ?? [0, 0, 0], tabId, seed?.combatEntryRates ?? (st.activeCombat ? getRatesTuple(st, registry) : undefined)), targetSlotId);
      } else {
        rwLocalMeta(targetSlotId, null);
        wallMeta = null;
        ensureWallMeta(st, nowMs, targetSlotId);
      }
      if (!st.activeCombat && ((source === 'load_slot' && !st.activeDialogue) || (source !== 'load_slot' && st.offlineSession))) {
        [st, idleBlocks, , rollbackNotice] = settleWallIdleOnState(st, nowMs, targetSlotId);
      }
      const extra = [...idleBlocks, ...extraBlocks];
      let initialBlocks: TextBlock[];
      if (st.activeCombat) {
        const c = st.activeCombat;
        const eName = npcNameOf(st, c.enemyId);
        const postBlock = c.phase === 'post_combat_choice' ? selectCombatTextDeck(st, registry)?.postCombatChoices : undefined;
        initialBlocks = [
          ...extra,
          mkNotice(`restore_combat_${c.phase === 'post_combat_choice' ? 'post' : 'active'}_${st.eventSeq}`, st.eventSeq, c.phase === 'post_combat_choice' ? `续战：${eName}已败，请选饶命/击杀。` : `续战：${eName}（第${c.round}合）。`, c.phase === 'post_combat_choice' ? 'plain' : 'emphasis'),
          ...(postBlock ? [postBlock] : []),
        ];
      } else if (st.activeDialogue) {
        const dlg = selectDialogueTextFrame(st, registry);
        initialBlocks = [...extra, ...(dlg ? [formatDialogueBlock(st, dlg), formatDialogueChoicesBlock(st, dlg)] : [])];
      } else {
        initialBlocks = [selectSceneTextView(st, registry, { forceFull: true }).headerBlock, ...extra.slice(-MAX_ROOM_FEEDBACK_BLOCKS)];
      }
      set({ screen: 'playing', activeSlotId: targetSlotId, committedState: st, blocks: stampIds(initialBlocks), ...RESET_PLAY_SESSION, ...(rollbackNotice ? { noticeBanner: rollbackNotice } : {}) });
      return persistAutoSave(st, targetSlotId, false);
    };

    const commitBatchResult = (nextState: GameState, incoming: readonly TextBlock[], feedback: string | null) => {
      const cur = get();
      const nextBlocks = applyExplorationStageBlocks(cur.blocks, incoming, roomHdrOf(nextState));
      const prevMeta = cur.postRep;
      set({
        committedState: nextState,
        blocks: nextBlocks,
        postRep: prevMeta && nextBlocks.some((b) => b.id === prevMeta.afterId) ? prevMeta : null,
        overlayFeedback: cur.activeOverlay !== null ? feedback : null,
      });
      void persistAutoSave(nextState, curSlotOf(), false);
    };

    const reply = (ok: boolean, message: string) => {
      set({ noticeBanner: message });
      return { ok, message };
    };

    const formatStorageErr = (action: string, err: unknown): string =>
      err instanceof FutureVersionProtectedError ? err.message : `${action}失败：${err instanceof Error ? err.message : String(err)}`;

    const commitNewSlot = async (
      nextState: GameState,
      extra: TextBlock[],
      source: 'new_game' | 'external_import',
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
      if (!sid) return reply(false, '4档已满，请覆盖或删除。');
      const hit = slots.find((x) => x.slotId === sid);
      if (hit?.status === 'future_locked') return reply(false, hit.warningMessage ?? '高版本不可覆盖。');
      await enterPlayingWithState(nextState, extra, source, sid);
      return { ok: true };
    };

    const restoreExternalPayload = async (
      res: ReturnType<PlatformAdapter['importWxm1Code']>,
      noticeText: string,
      bannerMsg: string,
      targetSlotId?: SaveSlotId,
    ) => {
      if (!res.ok) return reply(false, res.message);
      const r = await commitNewSlot(
        res.envelope.state,
        [mkNotice(`ext_restore_${Date.now()}`, res.envelope.state.eventSeq, noticeText, 'heal')],
        'external_import',
        targetSlotId,
        get().screen === 'playing',
      );
      return r.ok ? reply(true, bannerMsg) : r;
    };

    const prepBatch = (requireExplore: boolean): readonly [GameState, TextBlock[], BatchGranularity] | null => {
      const cur = get();
      const st0 = cur.committedState;
      if (!st0 || (requireExplore && (st0.activeCombat || st0.activeDialogue))) return null;
      flushPlaybackQueueSynchronously();
      if (abortIfStaleTab(st0)) return null;
      if (!st0.activeCombat && !st0.activeDialogue) {
        const [s2, pb, , rb] = settleWallIdleOnState(st0, Date.now(), curSlotOf(), true);
        noteIf(rb);
        return [s2, pb, cur.batchGranularity];
      }
      return [st0, [], cur.batchGranularity];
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
          await adapter.initEnv();
          const [prefs, slotSummaries] = await Promise.all([adapter.loadPreferences(), adapter.listSlots(registry)]);
          set({ booted: true, prefs, slotSummaries });
        })().finally(() => {
          bootPromise = null;
        }));
      },

      async startNewGame(options: CreateGameOptions, targetSlotId?: SaveSlotId) {
        const intro = [mkNotice('intro_notice_0', 0, '初到安平镇：点人物交谈学武，按方向走动。')];
        const st = createNewGame(options, registry);
        if (!get().booted && !targetSlotId && !pendingDebouncedSave) {
          await enterPlayingWithState(st, intro, 'new_game', 'auto');
          return { ok: true };
        }
        return commitNewSlot(st, intro, 'new_game', targetSlotId, false);
      },

      async returnToCreateScreen() {
        haltCombatAnim();
        await flushPendingSaveNow();
        await refreshSlotsQuietly();
        set({ screen: 'create', activeOverlay: null, ...CLEAR_OVERLAY_CHROME });
      },

      dispatchCommand(command: GameCommand, options?: { debounceSave?: boolean }) {
        if (!get().committedState) return;
        const cmdType = command.type;
        if (isManualCombat(cmdType)) stopAutoCombatInternal();
        flushPlaybackQueueSynchronously();

        let prevState = get().committedState;
        if (!prevState || abortIfStaleTab(prevState)) return;

        const nowMs = Date.now();
        const curSlot = curSlotOf();
        let autoIdleBlocks: TextBlock[] = [];
        let rollbackNotice: string | null = null;

        if (cmdType !== 'RESOLVE_IDLE' && !prevState.activeCombat && !prevState.activeDialogue) {
          [prevState, autoIdleBlocks, , rollbackNotice] = settleWallIdleOnState(prevState, nowMs, curSlot, FORCE_FLUSH_COMMANDS.has(cmdType));
        }
        noteIf(rollbackNotice);

        const prevCombat = prevState.activeCombat;
        const wasInDialogue = prevState.activeDialogue !== null;

        const res = step(prevState, command, registry);
        let nextState = res.nextState;
        const stepBlocks = stampIds(res.textBlocks);
        const isNowInCombat = nextState.activeCombat !== null;
        const startedEv = res.events.find((e) => e.type === 'COMBAT_STARTED');
        const endingEv = res.events.find((e) => e.type === 'ENDING_TRIGGERED');

        const snap = get();
        let drawer = snap.quickDrawer;
        let overlay = snap.activeOverlay;
        let nextEnding = snap.activeEnding;

        if (command.type === 'INTERACT_NPC' && res.accepted) {
          drawer = { kind: 'npc', npcId: command.npcId };
          overlay = null;
        } else if (MOVE_CLOSE_COMMANDS.has(cmdType)) {
          drawer = null;
          if (cmdType !== 'TELEPORT' && (cmdType !== 'FLY_TO_ANCHOR' || res.accepted)) overlay = null;
        } else if (isManualCombat(cmdType) || (prevCombat && !isNowInCombat)) {
          drawer = null;
        }
        if (nextState.activeDialogue) drawer = overlay = null;
        if (endingEv) {
          stopAutoCombatInternal();
          drawer = null;
          overlay = 'ending';
          nextEnding = selectEndingSummary(nextState, endingEv.endingId, registry, { title: endingEv.title, summary: endingEv.summary });
          set({ activeEnding: nextEnding });
        }

        let feedback: string | null = res.rejectReason ?? null;
        if (!feedback && overlay !== null) {
          const fb = [...res.textBlocks].reverse().find((b) => (b.kind === 'system_notice' || b.kind === 'narration') && blockPlainText(b));
          feedback = fb ? blockPlainText(fb) : null;
        }
        if (
          res.accepted &&
          ((command.type === 'EQUIP_SKILL' && command.slot === 'force') ||
            (cmdType === 'AUTO_EQUIP_BEST' && nextState.player.equippedSkills.force !== prevState.player.equippedSkills.force))
        ) {
          const rates = computeIdleRates(nextState, registry);
          if (rates.hasActiveSectForce && rates.bonusPct > 0) {
            const boost = `挂机 +${rates.potPerHour} 潜能/时（+${rates.bonusPct}%）`;
            feedback = feedback ? `${feedback} · ${boost}` : boost;
          }
        }

        const debounced = options?.debounceSave === true || isDebouncedCmd(cmdType);
        const chrome = { quickDrawer: drawer, activeOverlay: overlay, overlayFeedback: overlay !== null ? feedback : null };

        if (prevCombat || isNowInCombat || Boolean(startedEv)) {
          let replays = snap.combatReplays;
          let battleId = snap.batId;
          let selReplay = snap.selectedReplayBattleId;
          let baseStage: TextBlock[];
          let postPrefix: TextBlock[] = [];
          let postMeta = snap.postRep;
          let startEnemyId = startedEv?.enemyId ?? nextState.activeCombat?.enemyId ?? 'unknown';
          let startMode: 'spar' | 'duel' = startedEv?.mode ?? nextState.activeCombat?.mode ?? 'spar';

          if (!prevCombat) {
            stopAutoCombatInternal();
            if (isNowInCombat) saveWallMeta({ ...ensureWallMeta(prevState, nowMs, curSlot), eventSeq: nextState.eventSeq, combatEntryRates: getRatesTuple(prevState, registry) }, curSlot);
            battleId = selReplay = `battle_${++battleSeq}`;
            if (command.type === 'START_COMBAT') {
              startEnemyId = command.npcId;
              startMode = command.mode;
            }
            const enemyFirst = startedEv ? !startedEv.playerFirst : stepBlocks.some((b) => b.kind === 'combat_turn');
            activeStageRound = enemyFirst ? 1 : 0;
            playerFirstPendingNote = Boolean(startedEv?.playerFirst);
            replays = upsertReplayRound(replays, battleId, startEnemyId, startedEv?.enemyName ?? npcNameOf(nextState, startEnemyId), startMode, 1, enemyFirst ? stepBlocks : [], enemyFirst ? '对方先发制人' : undefined);
            baseStage = enemyFirst ? [makeRoundHeader(1, nextState.eventSeq, '对方先发制人'), ...autoIdleBlocks] : autoIdleBlocks;
            postPrefix = autoIdleBlocks;
            postMeta = null;
          } else {
            if (isNowInCombat && (!res.accepted || isDebouncedCmd(cmdType))) {
              const nextBlocks = [...snap.blocks];
              for (const b of stepBlocks) upsertReplaceInPlace(nextBlocks, { ...b, replaceKey: COMBAT_INLINE_NOTICE_KEY });
              set({ committedState: res.accepted ? nextState : prevState, blocks: nextBlocks, ...chrome, ...(!res.accepted ? { isReviewing: false } : {}) });
              if (res.accepted) void persistAutoSave(nextState, curSlot, debounced);
              return;
            }
            if (!battleId && stepBlocks.some((b) => b.kind === 'combat_turn' || (isNowInCombat && b.kind === 'system_notice'))) battleId = selReplay = `battle_${++battleSeq}`;
            const actionRound = prevCombat.round;
            const note = actionRound === 1 && playerFirstPendingNote ? '你抢得先机' : undefined;
            if (note) playerFirstPendingNote = false;
            if (battleId) {
              const toArchive = isNowInCombat ? stepBlocks : stepBlocks.filter((b) => b.kind === 'combat_turn');
              if (toArchive.length) replays = upsertReplayRound(replays, battleId, prevCombat.enemyId, npcNameOf(prevState, prevCombat.enemyId), prevCombat.mode, actionRound, toArchive, note);
              selReplay = battleId;
            }
            baseStage = activeStageRound !== actionRound ? [makeRoundHeader(actionRound, nextState.eventSeq, note)] : snap.blocks.filter((b) => b.replaceKey !== COMBAT_INLINE_NOTICE_KEY);
            activeStageRound = actionRound;
            if (nextState.activeCombat?.phase === 'post_combat_choice') stopAutoCombatInternal();
            if (!isNowInCombat) {
              stopAutoCombatInternal();
              let rb: string | null;
              [nextState, postPrefix, , rb] = settleWallIdleOnState(nextState, nowMs, curSlot, false, false, true, wallMeta?.combatEntryRates);
              noteIf(rb);
            }
          }

          let inc = stepBlocks;
          let actBid = isNowInCombat || prevCombat ? battleId : null;
          const anim = snap.prefs.combatSpeed !== 'instant' && stepBlocks.some((b) => Array.isArray(b.beats) && b.beats.length > 1);
          if (!isNowInCombat) {
            const nonTurns = stepBlocks.filter((b) => b.kind !== 'combat_turn');
            const settlement = nonTurns.length ? nonTurns : stepBlocks;
            const rounds = battleId ? (replays.find((r) => r.battleId === battleId)?.rounds.length ?? 0) : 0;
            const lastId = settlement[settlement.length - 1]?.id;
            const post: readonly [TextBlock[], PostCombatReplayMeta | null] = [
              [roomHdrOf(nextState), ...postPrefix, ...settlement],
              battleId && rounds > 0 && lastId ? { bid: battleId, rounds, afterId: lastId } : null,
            ];
            if (!anim) {
              activeStageRound = null;
              playerFirstPendingNote = false;
              [baseStage, postMeta] = post;
              inc = [];
              actBid = null;
            } else pendingPostCombatStage = post;
          }
          const head = { committedState: nextState, combatReplays: replays, batId: actBid, selectedReplayBattleId: selReplay, postRep: postMeta, ...chrome };
          if (!anim) {
            set({ ...head, ...CLEAR_PLAYBACK, blocks: [...baseStage, ...inc] });
          } else {
            const cs = prevCombat ? null : resolveCombatNpc(prevState, startEnemyId, registry)?.combat_stats;
            const pFrame = prevCombat
              ? makeCombatFrame(prevState.player, prevCombat.enemyHp, prevCombat.enemyMaxHp, prevCombat.enemyFullHp, registry, collectCombatStatusItems(prevCombat, npcNameOf(prevState, prevCombat.enemyId), '定身').map(([k]) => k))
              : cs
                ? makeCombatFrame(prevState.player, cs.hp, cs.maxhp, cs.full_hp, registry, [])
                : null;
            const pMeta: PresentedCombatMeta = prevCombat
              ? { enemyId: prevCombat.enemyId, mode: prevCombat.mode, round: prevCombat.round }
              : { enemyId: startEnemyId, mode: startMode, round: 1 };
            playbackQueue = inc.flatMap((blk): PlaybackStepItem[] =>
              blk.beats?.length
                ? blk.beats.map((beat, idx) => [idx ? 2 : 1, blk.id, idx ? undefined : blk, idx + 1, beat.applyFrameAtBeat ? (blk.frameSnapshot ?? null) : undefined])
                : [[0, blk.id, blk]],
            );
            set({ ...head, blocks: baseStage, pFrame, pMeta, beatProgress: {}, isPlayingBeats: true, overlayFeedback: null });
            stepBeat();
          }
        } else {
          let nextBlocks: TextBlock[];
          let nextPostReplay = snap.postRep;
          if (nextState.activeDialogue) {
            nextBlocks = [...autoIdleBlocks, ...stepBlocks];
            nextPostReplay = null;
          } else if (wasInDialogue || nextState.currentNodeId !== prevState.currentNodeId || res.events.some((e) => e.type === 'SCENE_ENTERED')) {
            nextPostReplay = null;
            let extraIdle: TextBlock[] = [];
            if (wasInDialogue) {
              let rb: string | null;
              [nextState, extraIdle, , rb] = settleWallIdleOnState(nextState, nowMs, curSlot, false, true);
              noteIf(rb);
            }
            const hdr = (!wasInDialogue && stepBlocks.find((b) => b.kind === 'room_header')) || roomHdrOf(nextState);
            nextBlocks = applyExplorationStageBlocks([hdr], [...autoIdleBlocks, ...extraIdle, ...(wasInDialogue ? stepBlocks : stepBlocks.filter((b) => b.kind !== 'room_header'))], hdr);
          } else {
            const onceChanged = nextState.inspectedOnceIds.length !== prevState.inspectedOnceIds.length;
            const hdr = roomHdrOf(nextState, onceChanged);
            nextBlocks = applyExplorationStageBlocks(onceChanged ? [hdr, ...snap.blocks.filter((b) => b.kind !== 'room_header')] : snap.blocks, [...autoIdleBlocks, ...stepBlocks], hdr);
            if (nextPostReplay && !nextBlocks.some((b) => b.id === nextPostReplay!.afterId)) nextPostReplay = null;
          }
          set({ committedState: nextState, blocks: nextBlocks, postRep: nextPostReplay, activeEnding: nextEnding, ...chrome, ...CLEAR_PLAYBACK });
        }
        void persistAutoSave(nextState, curSlot, debounced);
      },

      fastForwardBeats: flushPlaybackQueueSynchronously,

      startAutoCombat() {
        const st = get().committedState;
        if (!st || !activeCombatOf(st) || abortIfStaleTab(st)) return;
        const check = chooseBestCombatDecision(st, registry);
        if (check.kind === 'soft_pause') return stopAutoCombatInternal(check.reason, true);
        autoCombatRunToken += 1;
        consecutiveFreeAutoTurns = 0;
        autoCombatTimer = clrTimer(autoCombatTimer);
        const token = autoCombatRunToken;
        set({ autoCombatActive: true, acMsg: null, quickDrawer: null });
        if (!get().isPlayingBeats) runSingleAutoCombatStep(token);
      },

      stopAutoCombat: (r?: string) => stopAutoCombatInternal(r, Boolean(r)),

      setReviewing: (isReviewing: boolean) => { if (get().isReviewing !== isReviewing) set({ isReviewing }); },

      setActiveOverlay(tab: OverlayTab | null) {
        if (tab === 'replay') return get().openReplay();
        set({ noticeBanner: null });
        if (tab !== null) get().settleIdleNow();
        set({ activeOverlay: tab, ...CLEAR_OVERLAY_CHROME });
      },

      openReplay(battleId?: string) {
        haltCombatAnim();
        const cur = get();
        set({
          activeOverlay: 'replay',
          selectedReplayBattleId: battleId ?? cur.batId ?? cur.selectedReplayBattleId ?? cur.combatReplays[0]?.battleId ?? null,
          ...CLEAR_OVERLAY_CHROME,
        });
      },

      openEndingSummary(endingId: string) {
        stopAutoCombatInternal();
        const st = get().committedState;
        if (st) set({ activeOverlay: 'ending', activeEnding: selectEndingSummary(st, endingId, registry), ...CLEAR_OVERLAY_CHROME });
      },

      toggleQuickDrawer(next: QuickDrawerState) {
        if (next) get().settleIdleNow();
        set(({ quickDrawer: cur }) => ({
          quickDrawer: next && cur?.kind === next.kind && (next.kind !== 'npc' || (cur.kind === 'npc' && cur.npcId === next.npcId)) ? null : next,
        }));
      },

      openNpcFromDialogue(npcId: string, focusSection?: NpcDrawerFocusSection) {
        const cur = get();
        if (!cur.committedState) return;
        if (cur.committedState.activeDialogue) cur.dispatchCommand({ type: 'END_DIALOGUE' });
        else cur.settleIdleNow();
        const after = get().committedState;
        if (after && !after.activeDialogue && !after.activeCombat) {
          set({ quickDrawer: focusSection ? { kind: 'npc', npcId, focusSection } : { kind: 'npc', npcId }, activeOverlay: null });
        }
      },

      setBatchGranularity: (batchGranularity: BatchGranularity) => set({ batchGranularity }),

      runInstantBatch(planInput: InstantBatchInput) {
        const prep = prepBatch(false);
        if (!prep) return;
        const [workingState, incoming, curGran] = prep;
        const gran = planInput.granularity ?? curGran;
        const res = stepBatch(workingState, { ...planInput, granularity: gran }, { stopOnEncounter: true, stopOnBreakthrough: gran === 'one_step' }, registry);
        const last = res.textBlocks[res.textBlocks.length - 1];
        if (last) incoming.push(...stampIds([last]));
        commitBatchResult(res.nextState, incoming, blockPlainText(last) || null);
      },

      studyManualBatch(itemId: string, skillId?: string, granularity?: BatchGranularity) {
        const prep = prepBatch(true);
        if (!prep) return;
        const [st0, incoming, curGran] = prep;
        let st = st0;
        const gran = granularity ?? curGran;
        const def = registry.getItem(itemId);
        const sid = skillId ?? (def?.manual_skills?.length === 1 ? def.manual_skills[0]?.skill_id : undefined);
        const runStep = (cur: GameState, maxSteps: number) =>
          step(cur, { type: 'STUDY_MANUAL', itemId, ...(sid ? { skillId: sid } : {}), maxSteps }, registry);
        let feedback: string | null = null;
        if (gran !== 'one_step') {
          const res = runStep(st, gran === 'single' ? 1 : 20_000);
          st = res.nextState;
          const blks = stampIds(res.textBlocks);
          incoming.push(...blks);
          feedback = res.rejectReason ?? (blockPlainText(blks[blks.length - 1]) || null);
        } else {
          const startLv = sid ? (st.player.skills[sid]?.level ?? 0) : 0;
          let n = 0;
          let rej: string | undefined;
          let lastBlk: TextBlock | undefined;
          while (n < 20_000) {
            const res = runStep(st, 1);
            if (!res.accepted) { rej = res.rejectReason; break; }
            st = res.nextState;
            n += 1;
            lastBlk = res.textBlocks[res.textBlocks.length - 1];
            if ((sid ? (st.player.skills[sid]?.level ?? 0) : 0) > startLv) break;
          }
          const endLv = sid ? (st.player.skills[sid]?.level ?? 0) : 0;
          feedback =
            !n
              ? (rej ?? '无法研读。')
              : n === 1 && lastBlk
                ? blockPlainText(lastBlk)
                : `${st0.player.sectId !== st.player.sectId && st.player.sectId === registry.naming.free_practitioner_sect_id ? `自立【${registry.getSectMeta(st.player.sectId)?.name ?? st.player.sectId}】！` : ''}研读【${def?.name ?? itemId}】${n}次：【${sid ? (registry.getSkill(sid)?.name ?? sid) : '武功'}】${endLv > startLv ? `升至${endLv}级` : `${endLv}级${rej ? `（${rej}）` : ''}`}。`;
          if (n > 1) st = { ...st, recentLogs: [...st0.recentLogs, feedback].slice(-50) };
          incoming.push(...stampIds([mkNotice(`study_${n ? 'batch' : 'rej'}_${st.eventSeq}`, st.eventSeq, feedback, !n ? 'warning' : endLv > startLv ? 'emphasis' : 'plain')]));
        }
        commitBatchResult(st, incoming, feedback);
      },

      settleIdleNow(nowUnixMs?: number) {
        const cur = get();
        const st0 = cur.committedState;
        if (!st0 || st0.activeCombat || st0.activeDialogue || abortIfStaleTab(st0)) return;
        const curSlot = curSlotOf();
        const [st, blks, settled, rb] = settleWallIdleOnState(st0, nowUnixMs ?? Date.now(), curSlot);
        if (rb) return set({ noticeBanner: rb });
        if (!settled) return;
        set({ committedState: st, blocks: blks.length ? applyExplorationStageBlocks(cur.blocks, blks) : cur.blocks });
        void persistAutoSave(st, curSlot, false);
      },

      getPendingIdlePreview(nowUnixMs?: number): PendingIdlePreview {
        const st = get().committedState;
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
        return wallMeta ? { ...wallMeta, carry: [...wallMeta.carry] as [number, number, number] } : null;
      },

      updatePreferences(patch: Partial<UiPreferences>, options?: { debounceSave?: boolean }) {
        const nextPrefs: UiPreferences = { ...get().prefs, ...patch };
        set({ prefs: nextPrefs });
        prefsDebounceTimer = clrTimer(prefsDebounceTimer);
        const run = () => void adapter.savePreferences(nextPrefs).catch(() => {});
        if (options?.debounceSave) prefsDebounceTimer = setTimeout(run, 300);
        else run();
      },

      async saveToManualSlot(slotId: SaveSlotId) {
        const st = get().committedState;
        if (!st) return reply(false, '暂无进度。');
        await flushPendingSaveNow();
        try {
          const nowMs = Date.now();
          const same = get().activeSlotId === slotId;
          await writeSlot(slotId, st, same ? syncWall(st, nowMs, slotId) : mkWallMeta(st.eventSeq, nowMs, nowMs, [0, 0, 0], tabId, st.activeCombat ? getRatesTuple(st, registry) : undefined));
          if (!same) rwLocalMeta(slotId, null);
          await refreshSlotsQuietly();
          return reply(true, '已保存。');
        } catch (err) {
          return reply(false, formatStorageErr('保存', err));
        }
      },

      async loadFromSlot(slotId: SaveSlotId, nowUnixMs?: number) {
        await flushPendingSaveNow();
        const loaded = await adapter.loadSlot(slotId);
        if (loaded.status !== 'ok') return reply(false, loaded.status === 'empty' ? '存档为空。' : loaded.error.message);
        await enterPlayingWithState(
          loaded.envelope.state,
          loaded.recoveredFromBackup && loaded.warningMessage ? [mkNotice(`recover_bak_${Date.now()}`, loaded.envelope.state.eventSeq, `· ${loaded.warningMessage}`, 'warning')] : [],
          'load_slot',
          slotId,
          nowUnixMs,
          parseWallIdleMeta(loaded.envelope.extensions?.['wallIdle']),
          loaded.envelope.saved_at,
        );
        return reply(true, loaded.recoveredFromBackup ? (loaded.warningMessage ?? '已从备份恢复。') : '已读档。');
      },

      async deleteSlot(slotId: SaveSlotId) {
        await flushPendingSaveNow();
        try {
          await adapter.deleteSlot(slotId);
        } catch (err) {
          return reply(false, formatStorageErr('删除', err));
        }
        rwLocalMeta(slotId, null);
        if (get().activeSlotId === slotId) {
          haltCombatAnim();
          wallMeta = null;
          set({ activeSlotId: null, screen: 'create', committedState: null, blocks: [], ...RESET_PLAY_SESSION });
        }
        await refreshSlotsQuietly();
        return reply(true, `已删除${SLOT_DISPLAY_LABELS[slotId]}。`);
      },

      importFromWxm1: (rawCode: string, targetSlotId?: SaveSlotId) =>
        restoreExternalPayload(adapter.importWxm1Code(rawCode), '· 已读存档码。', '已导入存档码。', targetSlotId),

      importFromJson: (rawJson: string, targetSlotId?: SaveSlotId) =>
        restoreExternalPayload(adapter.importJsonString(rawJson), '· 已载存档文件。', '已导入存档文件。', targetSlotId),

      exportCurrentWxm1() {
        const st = get().committedState;
        return st ? adapter.exportWxm1Code(st, registry.contentHash, registry.rumorTextById) : null;
      },

      exportCurrentJson(slotId = 'exported') {
        const st = get().committedState;
        return st ? adapter.exportJsonString(st, slotId, registry.contentHash) : null;
      },

      flushPendingSaveNow,

      disposeTimers() {
        beatTimer = clrTimer(beatTimer);
        autoCombatTimer = clrTimer(autoCombatTimer);
        autoCombatRunToken += 1;
        saveDebounceTimer = clrTimer(saveDebounceTimer);
        pendingDebouncedSave = null;
        prefsDebounceTimer = clrTimer(prefsDebounceTimer);
      },
    };
  });
}
