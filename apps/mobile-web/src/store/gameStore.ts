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
import { createStore } from 'zustand';
import {
  DEFAULT_UI_PREFERENCES,
  FutureVersionProtectedError,
  type PlatformAdapter,
  type SaveSlotId,
  type SlotSummary,
  type UiPreferences,
} from '../platform/storage.js';
import { mapStatusKindWord } from '../ui/PureTextStatusHeader.js';

export const MAX_ROOM_FEEDBACK_BLOCKS = 3;
export const MAX_COMBAT_REPLAYS = 3;
export const MAX_REPLAY_ROUNDS = 200;
export const AUTO_IDLE_META_STORAGE_KEY = 'wuxia_auto_meta_v1';
const SEVERE_ROLLBACK_MS = 300_000;
const DEFAULT_REAL_AGE_YEAR_SEC = 6048;

const FORCE_FLUSH_COMMANDS = new Set(
  'EQUIP_SKILL,LEARN_SKILL,PRACTICE_SKILL,STUDY_POT_SKILL,STUDY_MANUAL,AUTO_EQUIP_BEST,CLAIM_BOUNTY,FORGE_CUSTOM_WEAPON,REFORGE_CUSTOM_WEAPON,RESOLVE_REFORGE,START_COMBAT,TALK_NPC'.split(','),
);
const MANUAL_COMBAT_COMMANDS = new Set(
  'COMBAT_ATTACK,COMBAT_SPECIAL,COMBAT_INHALE,COMBAT_FLEE,COMBAT_USE_ITEM,COMBAT_SWITCH_SKILL,COMBAT_POST_CHOICE'.split(','),
);
const MOVE_CLOSE_COMMANDS = new Set('MOVE,GO_BACK,TELEPORT,FLY_TO_ANCHOR,TALK_NPC,START_COMBAT'.split(','));
const COMBAT_CLOSE_DRAWER_COMMANDS = new Set('COMBAT_SPECIAL,COMBAT_USE_ITEM,COMBAT_SWITCH_SKILL,COMBAT_POST_CHOICE'.split(','));
const DEBOUNCED_COMMANDS = new Set('SET_FP_PLUS,SET_MP_PLUS,SET_CONFIG'.split(','));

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
  | { kind: 'combat_specials' }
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
  readonly battleId: string;
  readonly roundCount: number;
  readonly afterBlockId: string;
}

type PlaybackStepItem = readonly [
  kind: 0 | 1 | 2, // 0=insert_full, 1=insert_beat, 2=advance_beat
  blockId: string,
  block?: TextBlock,
  beatCount?: number,
  applyFrame?: CombatFrameSnapshot | null,
];

export type InstantBatchInput = Omit<BatchPlan, 'granularity'> & {
  granularity?: BatchGranularity;
};

export interface GameStoreState {
  registry: ContentRegistry;
  adapter: PlatformAdapter;
  booted: boolean;
  screen: 'create' | 'playing';
  committedState: GameState | null;
  blocks: TextBlock[];
  combatReplays: CombatReplayRecord[];
  activeBattleId: string | null;
  selectedReplayBattleId: string | null;
  postCombatReplayMeta: PostCombatReplayMeta | null;
  isReviewing: boolean;
  activeOverlay: OverlayTab | null;
  activeEnding: EndingSummaryVM | null;
  quickDrawer: QuickDrawerState;
  batchGranularity: BatchGranularity;
  presentedFrame: CombatFrameSnapshot | null;
  presentedCombatMeta: PresentedCombatMeta | null;
  beatProgress: Record<string, number>;
  isPlayingBeats: boolean;
  autoCombatActive: boolean;
  autoCombatNotice: string | null;
  prefs: UiPreferences;
  slotSummaries: SlotSummary[];
  noticeBanner: string | null;
  overlayFeedback: string | null;

  boot(): Promise<void>;
  startNewGame(options: CreateGameOptions): Promise<void>;
  returnToCreateScreen(): void;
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
  importFromWxm1(rawCode: string): Promise<{ ok: boolean; message: string }>;
  importFromJson(rawJson: string): Promise<{ ok: boolean; message: string }>;
  exportCurrentWxm1(): string | null;
  exportCurrentJson(slotId?: string): string | null;
  disposeTimers(): void;
}

const COMBAT_INLINE_NOTICE_KEY = 'combat_inline_notice';
const CLEAR_PLAYBACK = {
  presentedFrame: null,
  presentedCombatMeta: null,
  beatProgress: {} as Record<string, number>,
  isPlayingBeats: false,
};
const CLEAR_OVERLAY_CHROME = {
  quickDrawer: null as QuickDrawerState,
  overlayFeedback: null as string | null,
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
  const dE = live?.deltaExp ?? 0;
  const dP = live?.deltaPot ?? 0;
  const dG = live?.deltaGold ?? 0;
  const exp = p.exp + dE;
  const pot = p.potential + dP;
  const gold = p.gold + dG;
  return {
    exp,
    pot,
    gold,
    overrides: dP > 0 || dE > 0 || dG > 0 ? { exp, potential: pot, gold } : undefined,
  };
}

function mkNotice(
  id: string,
  seq: number,
  text: string,
  kind: TextBlock['spans'][number]['kind'] = 'plain',
  replaceKey?: string,
): TextBlock {
  return {
    id,
    seq,
    kind: 'system_notice',
    ...(replaceKey ? { replaceKey } : {}),
    spans: [{ kind, text }],
  };
}

function blockPlainText(b?: TextBlock): string {
  return b ? b.spans.map((s) => s.text).join('').trim() : '';
}

function upsertReplaceInPlace(list: TextBlock[], block: TextBlock): void {
  if (block.replaceKey) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (list[i]?.replaceKey === block.replaceKey) {
        const prev = list[i];
        list[i] = prev ? { ...block, id: prev.id } : block;
        return;
      }
    }
  }
  list.push(block);
}

export function formatIdleRateSummary(
  rates: IdleRateSnapshot,
  offlineCapSec: number,
  advancesAge = false,
): string {
  const capTag = offlineCapSec > 0 ? `${Math.floor(offlineCapSec / 3600)}时封顶` : '离线不限时';
  const ageTag = advancesAge ? ' · 随真实时间增岁，高境驻颜' : '';
  const forceTag =
    rates.hasActiveSectForce && rates.activeForceName
      ? `${rates.activeForceName} +${rates.bonusPct}% · `
      : '';
  return `自动增长：实战经验 +${rates.expPerHour}/时 · 潜能 +${rates.potPerHour}/时（${forceTag}${capTag}${ageTag}）`;
}

function parseTuple3(v: unknown, maxVal: number): [number, number, number] | null {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const a = Number(v[0]);
  const b = Number(v[1]);
  const c = Number(v[2]);
  return Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c)
    ? [clampInt(a, 0, maxVal), clampInt(b, 0, maxVal), clampInt(c, 0, maxVal)]
    : null;
}

function parseWallIdleMeta(raw: unknown): WallIdleMeta | null {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const r = obj as Record<string, unknown>;
  const seq = Number(r['eventSeq']);
  const last = Number(r['lastTickWallMs']);
  const max = Number(r['maxSeenWallMs']);
  const carry = parseTuple3(r['carry'], IDLE_DENOMINATOR - 1);
  if (!carry || !Number.isFinite(seq) || !Number.isFinite(last) || !Number.isFinite(max) || seq < 0 || last < 0 || max < 0) {
    return null;
  }
  const cer = parseTuple3(r['combatEntryRates'], Number.MAX_SAFE_INTEGER);
  const tid = typeof r['tabId'] === 'string' && r['tabId'] ? r['tabId'] : 't0';
  return {
    eventSeq: Math.floor(seq),
    lastTickWallMs: Math.floor(last),
    maxSeenWallMs: Math.floor(max),
    carry,
    ...(cer ? { combatEntryRates: cer } : {}),
    tabId: tid,
  };
}

function getRatesTuple(state: GameState, reg: ContentRegistry): [number, number, number] {
  const r = computeIdleRates(state, reg);
  return [r.potPerHour, r.expPerHour, r.goldPerHour];
}

export function getEnemyExternalInjury(hp: number, fullHp: number, reg: ContentRegistry): string {
  const levels = reg.realms.injury_levels;
  if (levels.length === 0) return '气息尚稳';
  return levels[clampInt(computeInjuryTierIndex(hp, fullHp), 0, levels.length - 1)]?.external_desc ?? '气息尚稳';
}

export function applyExplorationStageBlocks(
  existing: readonly TextBlock[],
  incoming: readonly TextBlock[],
  fallbackHeader?: TextBlock,
): TextBlock[] {
  let head = existing.find((b) => b.kind === 'room_header') ?? fallbackHeader;
  let feedbacks = existing.filter((b) => b.kind !== 'room_header');

  for (const block of incoming) {
    if (block.kind === 'room_header') {
      head = head ? { ...block, id: head.id } : block;
    } else {
      upsertReplaceInPlace(feedbacks, block);
    }
  }

  if (feedbacks.length > MAX_ROOM_FEEDBACK_BLOCKS) {
    feedbacks = feedbacks.slice(feedbacks.length - MAX_ROOM_FEEDBACK_BLOCKS);
  }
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
  roundNum: number,
  newBlocks: readonly TextBlock[],
  note?: string,
): CombatReplayRecord[] {
  const archive = newBlocks.filter((b) => b.kind !== 'prompt_choices');
  const idx = replays.findIndex((r) => r.battleId === battleId);
  const base = idx >= 0 ? replays[idx]! : { battleId, enemyId, enemyName, mode, rounds: [] };

  let rounds = [...base.rounds];
  if (archive.length > 0) {
    const rIdx = rounds.findIndex((r) => r.round === roundNum);
    if (rIdx >= 0) {
      const prev = rounds[rIdx]!;
      rounds[rIdx] = {
        ...prev,
        ...(note && !prev.note ? { note } : {}),
        blocks: [...prev.blocks, ...archive],
      };
    } else {
      rounds.push({ round: roundNum, ...(note ? { note } : {}), blocks: archive });
    }
    if (rounds.length > MAX_REPLAY_ROUNDS) rounds = rounds.slice(-MAX_REPLAY_ROUNDS);
  }

  const updated: CombatReplayRecord = { ...base, rounds };
  if (idx >= 0) {
    const copy = [...replays];
    copy[idx] = updated;
    return copy;
  }
  return [updated, ...replays].slice(0, MAX_COMBAT_REPLAYS);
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
    actorHp: p.hp,
    actorMaxHp: p.maxhp,
    actorFullHp: p.fullHp,
    actorFp: p.fp,
    actorMaxFp: p.maxfp,
    actorMp: p.mp,
    actorMaxMp: p.maxmp,
    targetHp,
    targetMaxHp,
    targetFullHp,
    targetInjuryText: getEnemyExternalInjury(targetHp, targetFullHp, reg),
    activeStatusLabels,
  };
}

function buildPreCombatForNpc(
  prevState: GameState,
  enemyId: string,
  mode: 'spar' | 'duel',
  reg: ContentRegistry,
): readonly [CombatFrameSnapshot | null, PresentedCombatMeta] {
  const cs = resolveCombatNpc(prevState, enemyId, reg)?.combat_stats;
  return [
    cs ? makeCombatFrame(prevState.player, cs.hp, cs.maxhp, cs.full_hp, reg, []) : null,
    { enemyId, mode, round: 1 },
  ];
}

function capturePreCombatContext(
  prevState: GameState,
  command: GameCommand,
  reg: ContentRegistry,
): readonly [CombatFrameSnapshot | null, PresentedCombatMeta | null] {
  const c = prevState.activeCombat;
  if (c) {
    const enemyName = resolveCombatNpc(prevState, c.enemyId, reg)?.name ?? c.enemyId;
    const labels: string[] = [];
    if (c.playerStunRounds > 0) labels.push(`自身定身(${c.playerStunRounds}合)`);
    if (c.enemyStunRounds > 0) labels.push(`${enemyName}定身(${c.enemyStunRounds}合)`);
    for (const st of c.activeStatuses ?? []) {
      if (st.remainingRounds > 0) {
        labels.push(`${st.side === 'player' ? '自身' : enemyName}${mapStatusKindWord(st)}(${st.remainingRounds}合)`);
      }
    }
    return [
      makeCombatFrame(prevState.player, c.enemyHp, c.enemyMaxHp, c.enemyFullHp, reg, labels),
      { enemyId: c.enemyId, mode: c.mode, round: c.round },
    ];
  }
  return command.type === 'START_COMBAT'
    ? buildPreCombatForNpc(prevState, command.npcId, command.mode, reg)
    : [null, null];
}

let tabCounter = 0;

export function createGameStore(adapter: PlatformAdapter, registry: ContentRegistry) {
  const tabId = `t${(++tabCounter).toString(36)}${(Date.now() % 1296).toString(36)}`;
  const metaStorageKey = adapter.metaStorageKey ?? AUTO_IDLE_META_STORAGE_KEY;

  let wallMeta: WallIdleMeta | null = null;
  let beatTimer: ReturnType<typeof setTimeout> | null = null;
  let playbackQueue: PlaybackStepItem[] = [];
  let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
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

  const readLocalWallMeta = (): WallIdleMeta | null => {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(metaStorageKey);
      return raw ? parseWallIdleMeta(raw) : null;
    } catch {
      return null;
    }
  };

  const setWallMeta = (
    eventSeq: number,
    lastTickWallMs: number,
    maxSeenWallMs: number,
    carry: [number, number, number],
    combatEntryRates?: [number, number, number],
  ): WallIdleMeta => {
    const next: WallIdleMeta = {
      eventSeq,
      lastTickWallMs,
      maxSeenWallMs,
      carry,
      ...(combatEntryRates ? { combatEntryRates } : {}),
      tabId,
    };
    wallMeta = next;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(metaStorageKey, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    }
    return next;
  };

  const resetWallMeta = (state: GameState, nowMs: number): WallIdleMeta => {
    const t = Math.floor(nowMs);
    return setWallMeta(state.eventSeq, t, t, [0, 0, 0], state.activeCombat ? getRatesTuple(state, registry) : undefined);
  };

  const ensureWallMeta = (state: GameState, nowMs: number): WallIdleMeta =>
    wallMeta ?? resetWallMeta(state, nowMs);

  const stampIds = (raw: readonly TextBlock[]): TextBlock[] =>
    raw.map((b) => ({ ...b, id: `${b.id}_u${++uniqueBlockCounter}` }));

  const clearBeatTimer = () => {
    if (beatTimer !== null) {
      clearTimeout(beatTimer);
      beatTimer = null;
    }
  };

  const clearAutoCombatTimer = () => {
    if (autoCombatTimer !== null) {
      clearTimeout(autoCombatTimer);
      autoCombatTimer = null;
    }
  };

  const makeRoundHeader = (round: number, seq: number, note?: string): TextBlock =>
    mkNotice(
      `round_hdr_${round}_u${++uniqueBlockCounter}`,
      seq,
      note ? `── 第 ${round} 合（${note}） ──` : `── 第 ${round} 合 ──`,
      'emphasis',
    );

  const store = createStore<GameStoreState>((set, get) => {
    const stopAutoCombatInternal = (reason?: string, appendNoticeBlock = false) => {
      autoCombatRunToken += 1;
      consecutiveFreeAutoTurns = 0;
      clearAutoCombatTimer();
      const cur = get();
      if (!cur.autoCombatActive && !reason) return;
      let nextBlocks = cur.blocks;
      if (appendNoticeBlock && reason && cur.committedState?.activeCombat) {
        nextBlocks = upsertCombatBlock(
          cur.blocks,
          stampIds([
            mkNotice(`auto_pause_${cur.committedState.eventSeq}`, cur.committedState.eventSeq, reason, 'warning', COMBAT_INLINE_NOTICE_KEY),
          ])[0]!,
        );
      }
      set({
        autoCombatActive: false,
        autoCombatNotice: reason ?? null,
        blocks: nextBlocks,
      });
    };

    const scheduleAutoCombatNextTick = (token: number) => {
      clearAutoCombatTimer();
      const cur = get();
      if (token !== autoCombatRunToken || !cur.autoCombatActive || cur.isPlayingBeats) return;
      const st = cur.committedState;
      if (!st?.activeCombat || st.activeCombat.phase !== 'active') {
        stopAutoCombatInternal();
        return;
      }
      const sp = cur.prefs.combatSpeed;
      const delay = sp === 'instant' ? 220 : sp === 'fast' ? 280 : 420;
      autoCombatTimer = setTimeout(() => {
        autoCombatTimer = null;
        runSingleAutoCombatStep(token);
      }, delay);
    };

    const runSingleAutoCombatStep = (token: number) => {
      const cur = get();
      if (token !== autoCombatRunToken || !cur.autoCombatActive) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        stopAutoCombatInternal('已切至后台，自动战斗已暂停。');
        return;
      }
      const st = cur.committedState;
      if (!st?.activeCombat || st.activeCombat.phase !== 'active') {
        stopAutoCombatInternal();
        return;
      }

      const decision = chooseBestCombatDecision(st, registry);
      if (decision.kind === 'soft_pause') {
        stopAutoCombatInternal(decision.reason, true);
        return;
      }

      const prevSeq = st.eventSeq;
      const prevRound = st.activeCombat.round;
      get().dispatchCommand({ type: 'COMBAT_AUTO_TURN' });

      if (token !== autoCombatRunToken || !get().autoCombatActive) return;
      const after = get().committedState;
      if (!after?.activeCombat || after.activeCombat.phase === 'post_combat_choice') {
        stopAutoCombatInternal();
        return;
      }
      if (after.eventSeq <= prevSeq) {
        stopAutoCombatInternal('自动战斗暂未推进，已切回手操。', true);
        return;
      }
      if (after.activeCombat.round === prevRound) {
        consecutiveFreeAutoTurns += 1;
        if (consecutiveFreeAutoTurns >= 2) {
          stopAutoCombatInternal('连续免回合招式触发保护，已切回手操。', true);
          return;
        }
      } else {
        consecutiveFreeAutoTurns = 0;
      }

      if (!get().isPlayingBeats) {
        scheduleAutoCombatNextTick(token);
      }
    };

    const refreshSlotsQuietly = async () => {
      try {
        set({ slotSummaries: await adapter.listSlots(registry) });
      } catch {
        // Ignore restricted IDB environments
      }
    };

    const persistAutoSave = (stateToSave: GameState, debounced = false) => {
      if (saveDebounceTimer !== null) {
        clearTimeout(saveDebounceTimer);
        saveDebounceTimer = null;
      }
      const nowMs = Date.now();
      const baseMeta = ensureWallMeta(stateToSave, nowMs);
      const syncedMeta = setWallMeta(
        stateToSave.eventSeq,
        baseMeta.lastTickWallMs,
        Math.max(baseMeta.maxSeenWallMs, Math.floor(nowMs)),
        baseMeta.carry,
        baseMeta.combatEntryRates,
      );

      const run = () => {
        void adapter
          .saveSlot('auto', stateToSave, {
            contentHash: registry.contentHash,
            extensions: { wallIdle: syncedMeta },
          })
          .then(() => refreshSlotsQuietly())
          .catch(() => {});
      };
      if (debounced) saveDebounceTimer = setTimeout(run, 300);
      else run();
    };

    /**
     * ZHOUTIAN-CR-04: Synchronous cross-tab staleness guard.
     * Returns true if another tab already committed a newer eventSeq, aborting stale writes.
     */
    const abortIfStaleTab = (curState: GameState): boolean => {
      const local = readLocalWallMeta();
      if (local && local.tabId !== tabId && local.eventSeq > curState.eventSeq) {
        stopAutoCombatInternal();
        set({ noticeBanner: '检测到其他页面已有更新进度，正在自动同步最新存档…' });
        void get().loadFromSlot('auto');
        return true;
      }
      return false;
    };

    const settleWallIdleOnState = (
      state: GameState,
      nowMsRaw: number,
      forceFlush = false,
      allowVitalRecovery?: boolean,
      clearCombatEntry = false,
      maxRates?: IdleRateTuple,
    ): readonly [GameState, TextBlock[], boolean, string | null] => {
      if (state.activeCombat !== null) return [state, [], false, null];
      const nowMs = Math.floor(nowMsRaw);
      const meta = ensureWallMeta(state, nowMs);

      const runResolve = (
        elapsedSec: number,
        carry: [number, number, number],
        nextLastTickMs: number,
        rates?: IdleRateTuple,
      ): readonly [GameState, TextBlock[], boolean, string | null] => {
        const res = step(
          state,
          {
            type: 'RESOLVE_IDLE',
            elapsedSec,
            carry,
            quiet: elapsedSec < 60,
            allowVitalRecovery: allowVitalRecovery ?? elapsedSec >= 60,
            ...(rates ? { maxRates: rates } : {}),
          },
          registry,
        );
        const ev = res.events.find((e) => e.type === 'IDLE_SETTLED');
        setWallMeta(
          res.nextState.eventSeq,
          nextLastTickMs,
          Math.max(meta.maxSeenWallMs, nowMs),
          ev ? ([...ev.nextCarry] as [number, number, number]) : carry,
        );
        return [res.nextState, stampIds(res.textBlocks), true, null];
      };

      if (state.offlineSession !== null) {
        return runResolve(resolveLegacyOfflineSessionSec(state, nowMs) ?? 0, [0, 0, 0], nowMs);
      }

      const dropEntry = (nextMax = meta.maxSeenWallMs) => {
        if (clearCombatEntry || nextMax !== meta.maxSeenWallMs) {
          setWallMeta(
            meta.eventSeq,
            meta.lastTickWallMs,
            nextMax,
            meta.carry,
            clearCombatEntry ? undefined : meta.combatEntryRates,
          );
        }
      };

      if (nowMs < meta.maxSeenWallMs - SEVERE_ROLLBACK_MS) {
        dropEntry();
        return [state, [], false, '检测到系统时间回调，本次挂机收益暂计 0。'];
      }
      if (nowMs < meta.lastTickWallMs || nowMs < meta.maxSeenWallMs) {
        dropEntry();
        return [state, [], false, null];
      }
      const rawSec = Math.floor((nowMs - meta.lastTickWallMs) / 1000);
      if (rawSec <= 0) {
        dropEntry(Math.max(meta.maxSeenWallMs, nowMs));
        return [state, [], false, null];
      }

      const tick = computeIdleTick(state, registry, rawSec, meta.carry, maxRates);
      const ageYearSec = Math.max(1, registry.balance.clock.real_age_year_sec ?? DEFAULT_REAL_AGE_YEAR_SEC);
      const ap = state.player.ageProgressSec;
      const prevAgeProg = typeof ap === 'number' && Number.isFinite(ap) ? Math.max(0, Math.floor(ap)) : 0;
      const birthdayCrossed =
        registry.balance.clock.offline_advances_age && prevAgeProg + tick.cappedSec >= ageYearSec;

      if (!forceFlush && !tick.hasAnyGain && !birthdayCrossed && rawSec < 60) {
        dropEntry(Math.max(meta.maxSeenWallMs, nowMs));
        return [state, [], false, null];
      }

      return runResolve(rawSec, meta.carry, tick.reachedCap ? nowMs : meta.lastTickWallMs + rawSec * 1000, maxRates);
    };

    const applyPlaybackItem = ([kind, blockId, block, beatCount, applyFrame]: PlaybackStepItem) => {
      const cur = get();
      if (kind === 0 && block) {
        set({ blocks: upsertCombatBlock(cur.blocks, block) });
      } else if (kind === 1 && block) {
        set({
          blocks: upsertCombatBlock(cur.blocks, block),
          beatProgress: { ...cur.beatProgress, [blockId]: beatCount ?? 1 },
          ...(applyFrame !== undefined ? { presentedFrame: applyFrame } : {}),
        });
      } else if (kind === 2) {
        set({
          beatProgress: { ...cur.beatProgress, [blockId]: beatCount ?? 1 },
          ...(applyFrame !== undefined ? { presentedFrame: applyFrame } : {}),
        });
      }
    };

    const finishBeatPlayback = () => {
      if (pendingPostCombatStage !== null) {
        const [blocks, replayMeta] = pendingPostCombatStage;
        pendingPostCombatStage = null;
        activeStageRound = null;
        playerFirstPendingNote = false;
        stopAutoCombatInternal();
        set({
          ...CLEAR_PLAYBACK,
          blocks,
          postCombatReplayMeta: replayMeta,
          activeBattleId: null,
        });
        return;
      }
      set(CLEAR_PLAYBACK);
      if (get().autoCombatActive) {
        scheduleAutoCombatNextTick(autoCombatRunToken);
      }
    };

    const scheduleNextBeat = () => {
      clearBeatTimer();
      if (playbackQueue.length === 0) {
        finishBeatPlayback();
        return;
      }
      const sp = get().prefs.combatSpeed;
      const delay = sp === 'fast' ? 150 : sp === 'instant' ? 0 : 360;
      beatTimer = setTimeout(() => {
        const nextItem = playbackQueue.shift();
        if (nextItem) applyPlaybackItem(nextItem);
        if (playbackQueue.length === 0) finishBeatPlayback();
        else scheduleNextBeat();
      }, delay);
    };

    const flushPlaybackQueueSynchronously = () => {
      clearBeatTimer();
      if (playbackQueue.length === 0 && !get().isPlayingBeats) return;
      while (playbackQueue.length > 0) {
        const item = playbackQueue.shift();
        if (item) applyPlaybackItem(item);
      }
      finishBeatPlayback();
    };

    const commitCombat = (
      nextState: GameState,
      baseStage: TextBlock[],
      incoming: TextBlock[],
      animate: boolean,
      preFrame: CombatFrameSnapshot | null,
      preMeta: PresentedCombatMeta | null,
      replays: CombatReplayRecord[],
      battleId: string | null,
      selectedReplayId: string | null,
      postReplayMeta: PostCombatReplayMeta | null,
      drawer: QuickDrawerState,
      overlay: OverlayTab | null,
      feedback: string | null,
      debounced: boolean,
    ) => {
      const common = {
        committedState: nextState,
        combatReplays: replays,
        activeBattleId: battleId,
        selectedReplayBattleId: selectedReplayId,
        postCombatReplayMeta: postReplayMeta,
        quickDrawer: drawer,
        activeOverlay: overlay,
        overlayFeedback: overlay !== null ? feedback : null,
      };
      if (!animate) {
        set({ ...common, ...CLEAR_PLAYBACK, blocks: [...baseStage, ...incoming] });
        persistAutoSave(nextState, debounced);
        return;
      }
      const queue: PlaybackStepItem[] = [];
      for (const block of incoming) {
        if (block.beats && block.beats.length > 0) {
          block.beats.forEach((beat, idx) => {
            const f = beat.applyFrameAtBeat ? (block.frameSnapshot ?? null) : undefined;
            queue.push(idx === 0 ? [1, block.id, block, 1, f] : [2, block.id, undefined, idx + 1, f]);
          });
        } else {
          queue.push([0, block.id, block]);
        }
      }
      playbackQueue = queue;
      set({
        ...common,
        blocks: baseStage,
        presentedFrame: preFrame,
        presentedCombatMeta: preMeta,
        beatProgress: {},
        isPlayingBeats: true,
        overlayFeedback: null,
      });
      const first = playbackQueue.shift();
      if (first) applyPlaybackItem(first);
      if (playbackQueue.length === 0) finishBeatPlayback();
      else scheduleNextBeat();
      persistAutoSave(nextState, debounced);
    };

    const roomHdrOf = (st: GameState, forceFull?: boolean) =>
      stampIds([selectSceneTextView(st, registry, forceFull ? { forceFull: true } : undefined).headerBlock])[0]!;

    const buildPostCombatStage = (
      nextState: GameState,
      stepBlocks: readonly TextBlock[],
      replays: readonly CombatReplayRecord[],
      battleId: string | null,
      prefixBlocks: readonly TextBlock[] = [],
    ): readonly [TextBlock[], PostCombatReplayMeta | null] => {
      const nonTurns = stepBlocks.filter((b) => b.kind !== 'combat_turn');
      const settlement = nonTurns.length > 0 ? nonTurns : stepBlocks;
      const roundCount = battleId ? (replays.find((r) => r.battleId === battleId)?.rounds.length ?? 0) : 0;
      const lastId = settlement[settlement.length - 1]?.id;
      return [
        [roomHdrOf(nextState), ...prefixBlocks, ...settlement],
        battleId && roundCount > 0 && lastId ? { battleId, roundCount, afterBlockId: lastId } : null,
      ];
    };

    const enterPlayingWithState = (
      baseState: GameState,
      extraBlocks: TextBlock[],
      source: 'new_game' | 'auto_slot' | 'manual_slot' | 'external_import',
      nowUnixMs?: number,
      envelopeWallIdle?: WallIdleMeta | null,
      savedAtIso?: string,
    ) => {
      stopAutoCombatInternal();
      flushPlaybackQueueSynchronously();
      activeStageRound = null;
      playerFirstPendingNote = false;
      pendingPostCombatStage = null;

      const nowMs = Math.floor(nowUnixMs ?? Date.now());
      let workingState = source === 'new_game' ? baseState : reconcileStateWithRegistry(baseState, registry);
      let idleBlocks: TextBlock[] = [];
      let rollbackNotice: string | null = null;

      if (source === 'auto_slot') {
        const local = readLocalWallMeta();
        const seed = local && local.eventSeq >= workingState.eventSeq ? local : (envelopeWallIdle ?? null);
        const parsedSavedMs = savedAtIso ? Date.parse(savedAtIso) : Number.NaN;
        const anchorMs = Number.isFinite(parsedSavedMs) && parsedSavedMs > 0 ? Math.floor(parsedSavedMs) : nowMs;
        setWallMeta(
          workingState.eventSeq,
          seed?.lastTickWallMs ?? anchorMs,
          seed?.maxSeenWallMs ?? anchorMs,
          seed?.carry ?? [0, 0, 0],
          seed?.combatEntryRates ?? (workingState.activeCombat ? getRatesTuple(workingState, registry) : undefined),
        );
      } else {
        resetWallMeta(workingState, nowMs);
      }

      if (
        workingState.activeCombat === null &&
        ((source === 'auto_slot' && workingState.activeDialogue === null) ||
          (source !== 'auto_slot' && workingState.offlineSession !== null))
      ) {
        [workingState, idleBlocks, , rollbackNotice] = settleWallIdleOnState(workingState, nowMs);
      }

      const initialBlocks: TextBlock[] = [];
      if (workingState.activeCombat !== null) {
        initialBlocks.push(...idleBlocks, ...extraBlocks);
        const c = workingState.activeCombat;
        const enemyName = resolveCombatNpc(workingState, c.enemyId, registry)?.name ?? c.enemyId;
        if (c.phase === 'post_combat_choice') {
          initialBlocks.push(
            mkNotice(`restore_combat_post_${workingState.eventSeq}`, workingState.eventSeq, `继续上次战斗：${enemyName}已倒地落败，请选择饶命或击杀。`),
          );
          const postBlock = selectCombatTextDeck(workingState, registry)?.postCombatChoices;
          if (postBlock) initialBlocks.push(postBlock);
        } else {
          initialBlocks.push(
            mkNotice(`restore_combat_active_${workingState.eventSeq}`, workingState.eventSeq, `继续上次战斗：正与${enemyName}交锋（第 ${c.round} 合）。`, 'emphasis'),
          );
        }
      } else if (workingState.activeDialogue !== null) {
        initialBlocks.push(...idleBlocks, ...extraBlocks);
        const dlgVm = selectDialogueTextFrame(workingState, registry);
        if (dlgVm) initialBlocks.push(formatDialogueBlock(workingState, dlgVm), formatDialogueChoicesBlock(workingState, dlgVm));
      } else {
        initialBlocks.push(
          selectSceneTextView(workingState, registry, { forceFull: true }).headerBlock,
          ...[...idleBlocks, ...extraBlocks].slice(-MAX_ROOM_FEEDBACK_BLOCKS),
        );
      }

      set({
        screen: 'playing',
        committedState: workingState,
        blocks: stampIds(initialBlocks),
        combatReplays: [],
        activeBattleId: null,
        selectedReplayBattleId: null,
        postCombatReplayMeta: null,
        isReviewing: false,
        activeOverlay: null,
        activeEnding: null,
        quickDrawer: null,
        ...CLEAR_PLAYBACK,
        autoCombatActive: false,
        autoCombatNotice: null,
        overlayFeedback: null,
        ...(rollbackNotice ? { noticeBanner: rollbackNotice } : {}),
      });
      persistAutoSave(workingState, false);
    };

    const commitBatchResult = (
      nextState: GameState,
      incoming: readonly TextBlock[],
      feedback: string | null,
    ) => {
      const nextBlocks = applyExplorationStageBlocks(get().blocks, incoming, roomHdrOf(nextState));
      const prevMeta = get().postCombatReplayMeta;
      set({
        committedState: nextState,
        blocks: nextBlocks,
        postCombatReplayMeta:
          prevMeta && nextBlocks.some((b) => b.id === prevMeta.afterBlockId) ? prevMeta : null,
        overlayFeedback: get().activeOverlay !== null ? feedback : null,
      });
      persistAutoSave(nextState, false);
    };

    const reply = (ok: boolean, message: string) => {
      set({ noticeBanner: message });
      return { ok, message };
    };

    const restoreExternalPayload = async (
      res: ReturnType<PlatformAdapter['importWxm1Code']>,
      noticeText: string,
      bannerMsg: string,
    ) => {
      if (!res.ok) return reply(false, res.message);
      enterPlayingWithState(
        res.envelope.state,
        [mkNotice(`ext_restore_${Date.now()}`, res.envelope.state.eventSeq, noticeText, 'heal')],
        'external_import',
      );
      await refreshSlotsQuietly();
      return reply(true, bannerMsg);
    };

    return {
      registry,
      adapter,
      booted: false,
      screen: 'create',
      committedState: null,
      blocks: [],
      combatReplays: [],
      activeBattleId: null,
      selectedReplayBattleId: null,
      postCombatReplayMeta: null,
      isReviewing: false,
      activeOverlay: null,
      activeEnding: null,
      quickDrawer: null,
      batchGranularity: 'until_stop',
      presentedFrame: null,
      presentedCombatMeta: null,
      beatProgress: {},
      isPlayingBeats: false,
      autoCombatActive: false,
      autoCombatNotice: null,
      prefs: { ...DEFAULT_UI_PREFERENCES },
      slotSummaries: [],
      noticeBanner: null,
      overlayFeedback: null,

      async boot() {
        if (get().booted) return;
        if (bootPromise) return bootPromise;
        bootPromise = (async () => {
          await adapter.initEnv();
          const [prefs, slotSummaries] = await Promise.all([
            adapter.loadPreferences(),
            adapter.listSlots(registry),
          ]);
          set({ booted: true, prefs, slotSummaries });
        })();
        try {
          await bootPromise;
        } finally {
          bootPromise = null;
        }
      },

      async startNewGame(options: CreateGameOptions) {
        enterPlayingWithState(
          createNewGame(options, registry),
          [
            mkNotice(
              'intro_notice_0',
              0,
              '初到安平镇。点文中带下划线的景物可查看，点下方人物交谈或学武，按东西南北方向直接走动。',
            ),
          ],
          'new_game',
        );
      },

      returnToCreateScreen() {
        stopAutoCombatInternal();
        flushPlaybackQueueSynchronously();
        set({ screen: 'create', activeOverlay: null, ...CLEAR_OVERLAY_CHROME });
      },

      dispatchCommand(command: GameCommand, options?: { debounceSave?: boolean }) {
        if (!get().committedState) return;
        if (MANUAL_COMBAT_COMMANDS.has(command.type)) {
          stopAutoCombatInternal();
        }
        flushPlaybackQueueSynchronously();

        let prevState = get().committedState;
        if (!prevState) return;
        if (abortIfStaleTab(prevState)) return;

        const nowMs = Date.now();
        let autoIdleBlocks: TextBlock[] = [];
        let rollbackNotice: string | null = null;

        if (
          command.type !== 'RESOLVE_IDLE' &&
          prevState.activeCombat === null &&
          prevState.activeDialogue === null
        ) {
          [prevState, autoIdleBlocks, , rollbackNotice] = settleWallIdleOnState(
            prevState,
            nowMs,
            FORCE_FLUSH_COMMANDS.has(command.type),
          );
        }

        const wasInCombat = prevState.activeCombat !== null;
        const wasInDialogue = prevState.activeDialogue !== null;
        const [preFrame, preMeta] = capturePreCombatContext(prevState, command, registry);

        const res = step(prevState, command, registry);
        let nextState = res.nextState;
        const stepBlocks = stampIds(res.textBlocks);
        const isNowInCombat = nextState.activeCombat !== null;
        const startedEv = res.events.find((e) => e.type === 'COMBAT_STARTED');
        const endingEv = res.events.find((e) => e.type === 'ENDING_TRIGGERED');

        let drawer = get().quickDrawer;
        let overlay = get().activeOverlay;
        let nextEnding = get().activeEnding;

        if (command.type === 'INTERACT_NPC' && res.accepted) {
          drawer = { kind: 'npc', npcId: command.npcId };
          overlay = null;
        } else if (MOVE_CLOSE_COMMANDS.has(command.type)) {
          drawer = null;
          if (command.type !== 'TELEPORT' && (command.type !== 'FLY_TO_ANCHOR' || res.accepted)) {
            overlay = null;
          }
        } else if (COMBAT_CLOSE_DRAWER_COMMANDS.has(command.type)) {
          drawer = null;
        }
        if (nextState.activeDialogue !== null) {
          drawer = null;
          overlay = null;
        }
        if (endingEv) {
          stopAutoCombatInternal();
          drawer = null;
          overlay = 'ending';
          nextEnding = selectEndingSummary(nextState, endingEv.endingId, registry, {
            title: endingEv.title,
            summary: endingEv.summary,
          });
          set({ activeEnding: nextEnding });
        }

        let feedback: string | null = res.rejectReason ?? null;
        if (!feedback && overlay !== null) {
          for (let i = res.textBlocks.length - 1; i >= 0; i -= 1) {
            const b = res.textBlocks[i];
            if (b?.kind === 'system_notice' || b?.kind === 'narration') {
              const txt = blockPlainText(b);
              if (txt) {
                feedback = txt;
                break;
              }
            }
          }
        }
        // Surface updated idle rate when force skill changes via EQUIP_SKILL or AUTO_EQUIP_BEST
        if (
          res.accepted &&
          ((command.type === 'EQUIP_SKILL' && command.slot === 'force') ||
            (command.type === 'AUTO_EQUIP_BEST' &&
              nextState.player.equippedSkills.force !== prevState.player.equippedSkills.force))
        ) {
          const rates = computeIdleRates(nextState, registry);
          if (rates.hasActiveSectForce && rates.bonusPct > 0) {
            const boostNote = `挂机收益升至约 +${rates.potPerHour} 潜能/时（+${rates.bonusPct}%）`;
            feedback = feedback ? `${feedback} · ${boostNote}` : boostNote;
          }
        }

        const animate =
          get().prefs.combatSpeed !== 'instant' &&
          stepBlocks.some((b) => Array.isArray(b.beats) && b.beats.length > 1);
        const debounced = options?.debounceSave === true || DEBOUNCED_COMMANDS.has(command.type);

        let replays = get().combatReplays;
        let battleId = get().activeBattleId;
        let selectedReplayId = get().selectedReplayBattleId;

        if (rollbackNotice) {
          set({ noticeBanner: rollbackNotice });
        }

        const finishInstantPost = (
          post: readonly [TextBlock[], PostCombatReplayMeta | null],
          frame: CombatFrameSnapshot | null,
          meta: PresentedCombatMeta | null,
          selReplay: string | null,
        ) => {
          activeStageRound = null;
          playerFirstPendingNote = false;
          commitCombat(nextState, post[0], [], false, frame, meta, replays, null, selReplay, post[1], drawer, overlay, feedback, debounced);
        };

        // 1. Combat just started
        if (!wasInCombat && (isNowInCombat || Boolean(startedEv))) {
          stopAutoCombatInternal();
          if (isNowInCombat) {
            const bm = ensureWallMeta(prevState, nowMs);
            setWallMeta(nextState.eventSeq, bm.lastTickWallMs, bm.maxSeenWallMs, bm.carry, getRatesTuple(prevState, registry));
          }

          const newId = `battle_${++battleSeq}`;
          const enemyId = startedEv?.enemyId ?? nextState.activeCombat?.enemyId ?? 'unknown';
          const enemyName = startedEv?.enemyName ?? resolveCombatNpc(nextState, enemyId, registry)?.name ?? enemyId;
          const mode = startedEv?.mode ?? nextState.activeCombat?.mode ?? 'spar';
          const fbCtx = !preFrame ? buildPreCombatForNpc(prevState, enemyId, mode, registry) : null;
          const rFrame = preFrame ?? fbCtx?.[0] ?? null;
          const rMeta = preMeta ?? fbCtx?.[1] ?? null;
          const enemyFirst = startedEv ? !startedEv.playerFirst : stepBlocks.some((b) => b.kind === 'combat_turn');

          battleId = isNowInCombat ? newId : null;
          selectedReplayId = newId;
          activeStageRound = enemyFirst ? 1 : 0;
          playerFirstPendingNote = Boolean(startedEv?.playerFirst);
          replays = upsertReplayRound(
            replays,
            newId,
            enemyId,
            enemyName,
            mode,
            1,
            enemyFirst ? stepBlocks : [],
            enemyFirst ? '对方先发制人' : undefined,
          );

          if (!isNowInCombat) {
            const post = buildPostCombatStage(nextState, stepBlocks, replays, newId, autoIdleBlocks);
            if (!animate) {
              finishInstantPost(post, rFrame, rMeta, selectedReplayId);
              return;
            }
            pendingPostCombatStage = post;
          }

          commitCombat(
            nextState,
            enemyFirst ? [makeRoundHeader(1, nextState.eventSeq, '对方先发制人'), ...autoIdleBlocks] : autoIdleBlocks,
            stepBlocks,
            animate,
            rFrame,
            rMeta,
            replays,
            battleId,
            selectedReplayId,
            null,
            drawer,
            overlay,
            feedback,
            debounced,
          );
          return;
        }

        // 2. Ongoing or ending combat
        if (wasInCombat) {
          const prevC = prevState.activeCombat!;
          if (isNowInCombat && (!res.accepted || DEBOUNCED_COMMANDS.has(command.type))) {
            let nextBlocks = [...get().blocks];
            for (const b of stepBlocks) {
              nextBlocks = upsertCombatBlock(nextBlocks, { ...b, replaceKey: COMBAT_INLINE_NOTICE_KEY });
            }
            set({ committedState: nextState, blocks: nextBlocks, quickDrawer: drawer, activeOverlay: overlay, overlayFeedback: overlay !== null ? feedback : null });
            persistAutoSave(nextState, debounced);
            return;
          }

          if (!battleId && stepBlocks.some((b) => b.kind === 'combat_turn' || (isNowInCombat && b.kind === 'system_notice'))) {
            battleId = `battle_${++battleSeq}`;
            selectedReplayId = battleId;
          }

          const actionRound = prevC.round;
          const note = actionRound === 1 && playerFirstPendingNote ? '你抢得先机' : undefined;
          if (note) playerFirstPendingNote = false;

          if (battleId) {
            const toArchive = isNowInCombat ? stepBlocks : stepBlocks.filter((b) => b.kind === 'combat_turn');
            if (toArchive.length > 0) {
              replays = upsertReplayRound(
                replays,
                battleId,
                prevC.enemyId,
                resolveCombatNpc(prevState, prevC.enemyId, registry)?.name ?? prevC.enemyId,
                prevC.mode,
                actionRound,
                toArchive,
                note,
              );
            }
          }

          const isNewRound = activeStageRound !== actionRound;
          activeStageRound = actionRound;
          const baseStage = isNewRound
            ? [makeRoundHeader(actionRound, nextState.eventSeq, note)]
            : get().blocks.filter((b) => b.replaceKey !== COMBAT_INLINE_NOTICE_KEY);

          if (nextState.activeCombat?.phase === 'post_combat_choice') stopAutoCombatInternal();

          if (!isNowInCombat) {
            stopAutoCombatInternal();
            const [s2, pb, , rb] = settleWallIdleOnState(nextState, nowMs, false, false, true, wallMeta?.combatEntryRates);
            nextState = s2;
            if (rb) set({ noticeBanner: rb });
            const post = buildPostCombatStage(nextState, stepBlocks, replays, battleId, pb);
            if (!animate) {
              finishInstantPost(post, preFrame, preMeta, battleId ?? selectedReplayId);
              return;
            }
            pendingPostCombatStage = post;
          }

          commitCombat(
            nextState,
            baseStage,
            stepBlocks,
            animate,
            preFrame,
            preMeta,
            replays,
            battleId,
            battleId ?? selectedReplayId,
            get().postCombatReplayMeta,
            drawer,
            overlay,
            feedback,
            debounced,
          );
          return;
        }

        // 3. Dialogue / Exploration
        let nextBlocks: TextBlock[];
        let nextPostReplay = get().postCombatReplayMeta;

        if (nextState.activeDialogue !== null) {
          nextBlocks = [...autoIdleBlocks, ...stepBlocks];
          nextPostReplay = null;
        } else if (wasInDialogue) {
          const [s2, pb, , rb] = settleWallIdleOnState(nextState, nowMs, false, true);
          nextState = s2;
          if (rb) set({ noticeBanner: rb });
          const roomHdr = roomHdrOf(nextState);
          nextBlocks = applyExplorationStageBlocks([roomHdr], [...autoIdleBlocks, ...pb, ...stepBlocks], roomHdr);
          nextPostReplay = null;
        } else if (
          nextState.currentNodeId !== prevState.currentNodeId ||
          res.events.some((e) => e.type === 'SCENE_ENTERED')
        ) {
          nextPostReplay = null;
          const hdr = stepBlocks.find((b) => b.kind === 'room_header') ?? roomHdrOf(nextState);
          nextBlocks = applyExplorationStageBlocks(
            [hdr],
            [...autoIdleBlocks, ...stepBlocks.filter((b) => b.kind !== 'room_header')],
            hdr,
          );
        } else {
          const onceChanged = nextState.inspectedOnceIds.length !== prevState.inspectedOnceIds.length;
          const hdr = roomHdrOf(nextState, onceChanged);
          const existing = onceChanged ? [hdr, ...get().blocks.filter((b) => b.kind !== 'room_header')] : get().blocks;
          nextBlocks = applyExplorationStageBlocks(existing, [...autoIdleBlocks, ...stepBlocks], hdr);
          if (nextPostReplay && !nextBlocks.some((b) => b.id === nextPostReplay!.afterBlockId)) {
            nextPostReplay = null;
          }
        }

        set({
          committedState: nextState,
          blocks: nextBlocks,
          postCombatReplayMeta: nextPostReplay,
          quickDrawer: drawer,
          activeOverlay: overlay,
          activeEnding: nextEnding,
          ...CLEAR_PLAYBACK,
          overlayFeedback: overlay !== null ? feedback : null,
        });
        persistAutoSave(nextState, debounced);
      },

      fastForwardBeats() {
        flushPlaybackQueueSynchronously();
      },

      startAutoCombat() {
        const cur = get();
        const st = cur.committedState;
        if (!st?.activeCombat || st.activeCombat.phase !== 'active') return;
        if (abortIfStaleTab(st)) return;

        const check = chooseBestCombatDecision(st, registry);
        if (check.kind === 'soft_pause') {
          stopAutoCombatInternal(check.reason, true);
          return;
        }

        autoCombatRunToken += 1;
        consecutiveFreeAutoTurns = 0;
        clearAutoCombatTimer();
        const token = autoCombatRunToken;
        set({
          autoCombatActive: true,
          autoCombatNotice: null,
          quickDrawer: null,
        });

        if (get().isPlayingBeats) {
          // Will schedule seamlessly in finishBeatPlayback()
          return;
        }
        runSingleAutoCombatStep(token);
      },

      stopAutoCombat(reason?: string) {
        stopAutoCombatInternal(reason, Boolean(reason));
      },

      setReviewing(reviewing: boolean) {
        if (get().isReviewing !== reviewing) set({ isReviewing: reviewing });
      },

      setActiveOverlay(tab: OverlayTab | null) {
        if (tab === 'replay') {
          get().openReplay();
          return;
        }
        set({ noticeBanner: null });
        if (tab !== null) get().settleIdleNow();
        set({ activeOverlay: tab, ...CLEAR_OVERLAY_CHROME });
      },

      openReplay(battleId?: string) {
        stopAutoCombatInternal();
        flushPlaybackQueueSynchronously();
        const cur = get();
        set({
          activeOverlay: 'replay',
          selectedReplayBattleId:
            battleId ?? cur.activeBattleId ?? cur.selectedReplayBattleId ?? cur.combatReplays[0]?.battleId ?? null,
          ...CLEAR_OVERLAY_CHROME,
        });
      },

      openEndingSummary(endingId: string) {
        stopAutoCombatInternal();
        const st = get().committedState;
        if (!st) return;
        set({
          activeOverlay: 'ending',
          activeEnding: selectEndingSummary(st, endingId, registry),
          ...CLEAR_OVERLAY_CHROME,
        });
      },

      toggleQuickDrawer(next: QuickDrawerState) {
        if (next !== null) {
          get().settleIdleNow();
        }
        set((s) => {
          if (next === null || s.quickDrawer === null) return { quickDrawer: next };
          if (s.quickDrawer.kind === next.kind) {
            if (next.kind === 'npc' && s.quickDrawer.kind === 'npc') {
              return { quickDrawer: s.quickDrawer.npcId === next.npcId ? null : next };
            }
            return { quickDrawer: null };
          }
          return { quickDrawer: next };
        });
      },

      openNpcFromDialogue(npcId: string, focusSection?: NpcDrawerFocusSection) {
        const cur = get();
        if (!cur.committedState) return;
        if (cur.committedState.activeDialogue !== null) {
          cur.dispatchCommand({ type: 'END_DIALOGUE' });
        } else {
          cur.settleIdleNow();
        }
        const after = get().committedState;
        if (!after || after.activeDialogue !== null || after.activeCombat !== null) return;
        set({
          quickDrawer: focusSection ? { kind: 'npc', npcId, focusSection } : { kind: 'npc', npcId },
          activeOverlay: null,
        });
      },

      setBatchGranularity(granularity: BatchGranularity) {
        set({ batchGranularity: granularity });
      },

      runInstantBatch(planInput: InstantBatchInput) {
        const cur = get();
        if (!cur.committedState) return;
        flushPlaybackQueueSynchronously();
        if (abortIfStaleTab(cur.committedState)) return;

        let workingState = cur.committedState;
        const incoming: TextBlock[] = [];
        if (workingState.activeCombat === null && workingState.activeDialogue === null) {
          const [s2, pb, , rb] = settleWallIdleOnState(workingState, Date.now(), true);
          workingState = s2;
          incoming.push(...pb);
          if (rb) set({ noticeBanner: rb });
        }

        const gran = planInput.granularity ?? cur.batchGranularity;
        const res = stepBatch(
          workingState,
          { ...planInput, granularity: gran },
          { stopOnEncounter: true, stopOnBreakthrough: gran === 'one_step' },
          registry,
        );
        const last = res.textBlocks[res.textBlocks.length - 1];
        if (last) incoming.push(...stampIds([last]));
        commitBatchResult(res.nextState, incoming, blockPlainText(last) || null);
      },

      studyManualBatch(itemId: string, skillId?: string, granularity?: BatchGranularity) {
        const cur = get();
        if (!cur.committedState || cur.committedState.activeCombat || cur.committedState.activeDialogue) return;
        flushPlaybackQueueSynchronously();
        if (abortIfStaleTab(cur.committedState)) return;

        const [s0, pb, , rb] = settleWallIdleOnState(cur.committedState, Date.now(), true);
        let st = s0;
        const incoming: TextBlock[] = [...pb];
        if (rb) set({ noticeBanner: rb });

        const gran = granularity ?? cur.batchGranularity;
        let feedback: string | null = null;
        if (gran === 'until_stop') {
          const res = step(st, { type: 'STUDY_MANUAL', itemId, ...(skillId ? { skillId } : {}), maxSteps: 20_000 }, registry);
          st = res.nextState;
          const blks = stampIds(res.textBlocks);
          incoming.push(...blks);
          feedback = res.rejectReason ?? (blockPlainText(blks[blks.length - 1]) || null);
        } else {
          const def = registry.getItem(itemId);
          const sid = skillId ?? (def?.manual_skills?.length === 1 ? def.manual_skills[0]?.skill_id : undefined);
          const startLv = sid ? (st.player.skills[sid]?.level ?? 0) : 0;
          const prevSect = st.player.sectId;
          const prevLogs = [...st.recentLogs];
          const lim = gran === 'single' ? 1 : 20_000;
          let n = 0;
          let rej: string | undefined;
          let lastBlk: TextBlock | undefined;
          for (let i = 0; i < lim; i += 1) {
            const res = step(st, { type: 'STUDY_MANUAL', itemId, ...(sid ? { skillId: sid } : {}), maxSteps: 1 }, registry);
            if (!res.accepted) {
              rej = res.rejectReason;
              break;
            }
            st = res.nextState;
            n += 1;
            lastBlk = res.textBlocks[res.textBlocks.length - 1];
            if ((sid ? (st.player.skills[sid]?.level ?? startLv) : startLv) > startLv) break;
          }
          if (n === 0) {
            feedback = rej ?? '无法研读该秘籍。';
            incoming.push(...stampIds([mkNotice(`study_rej_${st.eventSeq}`, st.eventSeq, feedback, 'warning')]));
          } else {
            const endLv = sid ? (st.player.skills[sid]?.level ?? startLv) : startLv;
            const sName = sid ? (registry.getSkill(sid)?.name ?? sid) : '武功';
            const freeNote =
              n > 1 && prevSect !== st.player.sectId && st.player.sectId === registry.naming.free_practitioner_sect_id
                ? `你借秘籍自悟武道，正式自立【${registry.getSectMeta(st.player.sectId)?.name ?? st.player.sectId}】！`
                : '';
            const summary =
              n === 1 && lastBlk
                ? blockPlainText(lastBlk)
                : `${freeNote}研读【${def?.name ?? itemId}】${n} 次：【${sName}】${
                    endLv > startLv
                      ? `升至第 ${endLv} 级（+${endLv - startLv} 级）`
                      : `当前第 ${endLv} 级${rej ? `（${rej}）` : ''}`
                  }。`;
            if (n > 1) st = { ...st, recentLogs: [...prevLogs, summary].slice(-50) };
            feedback = summary;
            incoming.push(...stampIds([mkNotice(`study_batch_${st.eventSeq}`, st.eventSeq, summary, endLv > startLv ? 'emphasis' : 'plain')]));
          }
        }
        commitBatchResult(st, incoming, feedback);
      },

      settleIdleNow(nowUnixMs?: number) {
        const cur = get();
        if (!cur.committedState || cur.committedState.activeCombat !== null || cur.committedState.activeDialogue !== null) return;
        if (abortIfStaleTab(cur.committedState)) return;

        const [st, blks, settled, rb] = settleWallIdleOnState(cur.committedState, nowUnixMs ?? Date.now());
        if (rb) {
          set({ noticeBanner: rb });
          return;
        }
        if (!settled) return;

        set({
          committedState: st,
          blocks: blks.length > 0 ? applyExplorationStageBlocks(cur.blocks, blks) : cur.blocks,
        });
        persistAutoSave(st, false);
      },

      getPendingIdlePreview(nowUnixMs?: number): PendingIdlePreview {
        const st = get().committedState;
        if (!st) return EMPTY_IDLE_PREVIEW;
        return previewPendingIdle(
          st,
          registry,
          st.activeDialogue !== null ? Number.NaN : Math.floor(nowUnixMs ?? Date.now()),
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
        if (prefsDebounceTimer !== null) {
          clearTimeout(prefsDebounceTimer);
          prefsDebounceTimer = null;
        }
        const run = () => {
          void adapter.savePreferences(nextPrefs).catch(() => {});
        };
        if (options?.debounceSave) prefsDebounceTimer = setTimeout(run, 300);
        else run();
      },

      async saveToManualSlot(slotId: SaveSlotId) {
        const st = get().committedState;
        if (!st) return { ok: false, message: '当前尚无进行中的游戏进度。' };
        try {
          await adapter.saveSlot(slotId, st, { contentHash: registry.contentHash });
          await refreshSlotsQuietly();
          return reply(true, '已保存至本地存档。');
        } catch (err) {
          return reply(
            false,
            err instanceof FutureVersionProtectedError
              ? err.message
              : `保存失败：${err instanceof Error ? err.message : String(err)}`,
          );
        }
      },

      async loadFromSlot(slotId: SaveSlotId, nowUnixMs?: number) {
        const loaded = await adapter.loadSlot(slotId);
        if (loaded.status === 'empty') return reply(false, '该存档还是空的。');
        if (loaded.status === 'error') return reply(false, loaded.error.message);
        const extra: TextBlock[] =
          loaded.recoveredFromBackup && loaded.warningMessage
            ? [mkNotice(`recover_bak_${Date.now()}`, loaded.envelope.state.eventSeq, `· ${loaded.warningMessage}`, 'warning')]
            : [];
        enterPlayingWithState(
          loaded.envelope.state,
          extra,
          slotId === 'auto' ? 'auto_slot' : 'manual_slot',
          nowUnixMs,
          parseWallIdleMeta(loaded.envelope.extensions?.['wallIdle']),
          loaded.envelope.saved_at,
        );
        await refreshSlotsQuietly();
        return reply(
          true,
          loaded.recoveredFromBackup ? (loaded.warningMessage ?? '已从备份存档恢复。') : '已读取存档，重返江湖。',
        );
      },

      importFromWxm1(rawCode: string) {
        return restoreExternalPayload(
          adapter.importWxm1Code(rawCode),
          '· 存档码读取成功，已恢复角色进度。',
          '存档码恢复成功。',
        );
      },

      importFromJson(rawJson: string) {
        return restoreExternalPayload(
          adapter.importJsonString(rawJson),
          '· 存档文件读取成功，已载入角色进度。',
          '存档文件导入成功。',
        );
      },

      exportCurrentWxm1() {
        const st = get().committedState;
        return st ? adapter.exportWxm1Code(st, registry.contentHash, registry.rumorTextById) : null;
      },

      exportCurrentJson(slotId = 'exported') {
        const st = get().committedState;
        return st ? adapter.exportJsonString(st, slotId, registry.contentHash) : null;
      },

      disposeTimers() {
        clearBeatTimer();
        clearAutoCombatTimer();
        autoCombatRunToken += 1;
        if (saveDebounceTimer !== null) clearTimeout(saveDebounceTimer);
        if (prefsDebounceTimer !== null) clearTimeout(prefsDebounceTimer);
        saveDebounceTimer = prefsDebounceTimer = null;
      },
    };
  });

  return store;
}
