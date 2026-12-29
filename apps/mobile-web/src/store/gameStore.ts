import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import type { ContentRegistry } from '@wuxia/content-schema';
import {
  IDLE_DENOMINATOR,
  clampInt,
  computeIdleRates,
  computeIdleTick,
  computeInjuryTierIndex,
  createNewGame,
  formatDialogueBlock,
  formatDialogueChoicesBlock,
  parseTextCommand,
  resolveLegacyOfflineSessionSec,
  selectCombatTextDeck,
  selectDialogueTextFrame,
  selectSceneTextView,
  step,
  stepBatch,
  type BatchGranularity,
  type BatchPlan,
  type CombatFrameSnapshot,
  type ConfirmSpec,
  type CreateGameOptions,
  type GameCommand,
  type GameState,
  type IdleRateSnapshot,
  type IdleRateTuple,
  type TextBlock,
} from '@wuxia/engine';
import { createStore, useStore } from 'zustand';
import {
  DEFAULT_UI_PREFERENCES,
  defaultPlatformAdapter,
  FutureVersionProtectedError,
  type PlatformAdapter,
  type SaveSlotId,
  type SlotSummary,
  type UiPreferences,
} from '../platform/storage.js';

export const MAX_ROOM_FEEDBACK_BLOCKS = 3;
export const MAX_COMBAT_REPLAYS = 3;
export const MAX_REPLAY_ROUNDS = 200;
export const AUTO_IDLE_META_STORAGE_KEY = 'wuxia_auto_meta_v1';
const SEVERE_ROLLBACK_MS = 300_000;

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
  | 'replay';

export type QuickDrawerState =
  | null
  | { kind: 'exits' }
  | { kind: 'npcs' }
  | { kind: 'cultivate' }
  | { kind: 'npc'; npcId: string }
  | { kind: 'combat_specials' }
  | { kind: 'combat_items' }
  | { kind: 'combat_switch' };

export interface PresentedCombatMeta {
  readonly enemyId: string;
  readonly mode: 'spar' | 'duel';
  readonly round: number;
}

export interface ExternalConfirmRequest {
  readonly seq: number;
  readonly command: GameCommand;
  readonly spec: ConfirmSpec;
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

interface PlaybackStepItem {
  kind: 'insert_full' | 'insert_beat' | 'advance_beat';
  block?: TextBlock;
  blockId: string;
  beatCount?: number;
  applyFrame?: CombatFrameSnapshot | null;
}

export interface SubmitTextCommandResult {
  ok: boolean;
  requiresConfirm?: boolean;
  error?: string;
}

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
  quickDrawer: QuickDrawerState;
  batchGranularity: BatchGranularity;
  presentedFrame: CombatFrameSnapshot | null;
  presentedCombatMeta: PresentedCombatMeta | null;
  beatProgress: Record<string, number>;
  isPlayingBeats: boolean;
  externalConfirmRequest: ExternalConfirmRequest | null;
  prefs: UiPreferences;
  slotSummaries: SlotSummary[];
  noticeBanner: string | null;
  overlayFeedback: string | null;

  boot(): Promise<void>;
  startNewGame(options: CreateGameOptions): Promise<void>;
  returnToCreateScreen(): void;
  dispatchCommand(command: GameCommand, options?: { debounceSave?: boolean }): void;
  submitTextCommand(rawInput: string): SubmitTextCommandResult;
  fastForwardBeats(): void;
  setReviewing(reviewing: boolean): void;
  setActiveOverlay(tab: OverlayTab | null): void;
  openReplay(battleId?: string): void;
  toggleQuickDrawer(next: QuickDrawerState): void;
  setBatchGranularity(granularity: BatchGranularity): void;
  runInstantBatch(plan: InstantBatchInput): void;
  settleIdleNow(nowUnixMs?: number): void;
  resolveOfflineNow(nowUnixMs?: number): void;
  getWallIdleMetaForTesting(): WallIdleMeta | null;
  updatePreferences(patch: Partial<UiPreferences>, options?: { debounceSave?: boolean }): void;
  saveToManualSlot(slotId: SaveSlotId): Promise<{ ok: boolean; message: string }>;
  loadFromSlot(slotId: SaveSlotId, nowUnixMs?: number): Promise<{ ok: boolean; message: string }>;
  importFromWxm1(rawCode: string): Promise<{ ok: boolean; message: string }>;
  importFromJson(rawJson: string): Promise<{ ok: boolean; message: string }>;
  exportCurrentWxm1(): string | null;
  exportCurrentJson(slotId?: string): string | null;
  clearNoticeBanner(): void;
  disposeTimers(): void;
}

const COMBAT_INLINE_NOTICE_KEY = 'combat_inline_notice';

export function formatIdleRateSummary(rates: IdleRateSnapshot, offlineCapSec: number): string {
  const capTag = offlineCapSec > 0 ? `${Math.floor(offlineCapSec / 3600)}时封顶` : '不限时长';
  if (rates.hasActiveSectForce && rates.activeForceName) {
    return `周天运转：约 +${rates.potPerHour} 潜能/时（${rates.activeForceName} +${rates.bonusPct}% · ${capTag} · 不增年岁）`;
  }
  return `周天运转：约 +${rates.potPerHour} 潜能/时（习得心法可提速 · ${capTag} · 不增年岁）`;
}

function parseTuple3(v: unknown, maxVal: number): [number, number, number] | null {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const a = Number(v[0]);
  const b = Number(v[1]);
  const c = Number(v[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) return null;
  return [clampInt(a, 0, maxVal), clampInt(b, 0, maxVal), clampInt(c, 0, maxVal)];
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
  if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) return null;
  const rec = obj as Record<string, unknown>;
  const eventSeq = Number(rec['eventSeq']);
  const lastTickWallMs = Number(rec['lastTickWallMs']);
  const maxSeenWallMs = Number(rec['maxSeenWallMs']);
  const carry = parseTuple3(rec['carry'], IDLE_DENOMINATOR - 1);
  if (
    !Number.isFinite(eventSeq) ||
    eventSeq < 0 ||
    !Number.isFinite(lastTickWallMs) ||
    lastTickWallMs < 0 ||
    !Number.isFinite(maxSeenWallMs) ||
    maxSeenWallMs < 0 ||
    !carry
  ) {
    return null;
  }
  const combatEntryRates = parseTuple3(rec['combatEntryRates'], Number.MAX_SAFE_INTEGER);
  const tabId = typeof rec['tabId'] === 'string' && rec['tabId'].length > 0 ? rec['tabId'] : 't0';
  return {
    eventSeq: Math.floor(eventSeq),
    lastTickWallMs: Math.floor(lastTickWallMs),
    maxSeenWallMs: Math.floor(maxSeenWallMs),
    carry,
    ...(combatEntryRates ? { combatEntryRates } : {}),
    tabId,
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
      continue;
    }
    if (block.replaceKey) {
      let matched = -1;
      for (let i = feedbacks.length - 1; i >= 0; i -= 1) {
        if (feedbacks[i]?.replaceKey === block.replaceKey) {
          matched = i;
          break;
        }
      }
      if (matched >= 0) {
        const prev = feedbacks[matched];
        feedbacks[matched] = prev ? { ...block, id: prev.id } : block;
        continue;
      }
    }
    feedbacks.push(block);
  }

  if (feedbacks.length > MAX_ROOM_FEEDBACK_BLOCKS) {
    feedbacks = feedbacks.slice(feedbacks.length - MAX_ROOM_FEEDBACK_BLOCKS);
  }
  return head ? [head, ...feedbacks] : feedbacks;
}

function upsertCombatBlock(existing: readonly TextBlock[], block: TextBlock): TextBlock[] {
  const next = [...existing];
  if (block.replaceKey) {
    for (let i = next.length - 1; i >= 0; i -= 1) {
      if (next[i]?.replaceKey === block.replaceKey) {
        const prev = next[i];
        next[i] = prev ? { ...block, id: prev.id } : block;
        return next;
      }
    }
  }
  next.push(block);
  return next;
}

function upsertReplayRound(
  replays: readonly CombatReplayRecord[],
  meta: { battleId: string; enemyId: string; enemyName: string; mode: 'spar' | 'duel' },
  roundNum: number,
  newBlocks: readonly TextBlock[],
  note?: string,
): CombatReplayRecord[] {
  const archive = newBlocks.filter((b) => b.kind !== 'prompt_choices');
  const idx = replays.findIndex((r) => r.battleId === meta.battleId);
  const base = idx >= 0 && replays[idx] ? replays[idx]! : { ...meta, rounds: [] };

  let rounds = [...base.rounds];
  if (archive.length > 0) {
    const rIdx = rounds.findIndex((r) => r.round === roundNum);
    if (rIdx >= 0 && rounds[rIdx]) {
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
): { frame: CombatFrameSnapshot | null; meta: PresentedCombatMeta } {
  const cs = reg.getNpc(enemyId)?.combat_stats;
  return {
    meta: { enemyId, mode, round: 1 },
    frame: cs ? makeCombatFrame(prevState.player, cs.hp, cs.maxhp, cs.full_hp, reg, []) : null,
  };
}

function capturePreCombatContext(
  prevState: GameState,
  command: GameCommand,
  reg: ContentRegistry,
): { frame: CombatFrameSnapshot | null; meta: PresentedCombatMeta | null } {
  const c = prevState.activeCombat;
  if (c) {
    const enemyName = reg.getNpc(c.enemyId)?.name ?? c.enemyId;
    const labels: string[] = [];
    if (c.playerStunRounds > 0) labels.push(`自身僵直(${c.playerStunRounds}合)`);
    if (c.enemyStunRounds > 0) labels.push(`${enemyName}定身(${c.enemyStunRounds}合)`);
    return {
      meta: { enemyId: c.enemyId, mode: c.mode, round: c.round },
      frame: makeCombatFrame(prevState.player, c.enemyHp, c.enemyMaxHp, c.enemyFullHp, reg, labels),
    };
  }
  if (command.type === 'START_COMBAT') {
    return buildPreCombatForNpc(prevState, command.npcId, command.mode, reg);
  }
  return { frame: null, meta: null };
}

function findRequiredConfirmSpec(
  state: GameState,
  blocks: readonly TextBlock[],
  command: GameCommand,
  reg: ContentRegistry,
): ConfirmSpec | null {
  if (
    command.type === 'COMBAT_POST_CHOICE' &&
    command.decision === 'kill' &&
    state.activeCombat?.phase === 'post_combat_choice'
  ) {
    const killSpan = selectCombatTextDeck(state, reg)?.postCombatChoices?.spans.find(
      (s) => s.command?.type === 'COMBAT_POST_CHOICE' && s.command.decision === 'kill' && s.confirmSpec,
    );
    if (killSpan?.confirmSpec) return killSpan.confirmSpec;
  }
  if (command.type === 'CHOOSE_DIALOGUE' && state.activeDialogue) {
    const ch = selectDialogueTextFrame(state, reg)?.choices.find((c) => c.choiceId === command.choiceId);
    if (ch?.confirmSpec) return ch.confirmSpec;
  }
  const cmdJson = JSON.stringify(command);
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const blk = blocks[i];
    if (blk?.kind !== 'prompt_choices') continue;
    for (const sp of blk.spans) {
      if (sp.confirmSpec && sp.command && JSON.stringify(sp.command) === cmdJson) {
        return sp.confirmSpec;
      }
    }
    break;
  }
  return null;
}

let tabCounter = 0;

export function createGameStore(
  adapter: PlatformAdapter = defaultPlatformAdapter,
  registry: ContentRegistry = loadAnpingDemoRegistry(),
) {
  const tabId = `t${(++tabCounter).toString(36)}${(Date.now() % 1296).toString(36)}`;
  const metaStorageKey = adapter.metaStorageKey ?? AUTO_IDLE_META_STORAGE_KEY;

  let wallMeta: WallIdleMeta | null = null;
  let beatTimer: ReturnType<typeof setTimeout> | null = null;
  let playbackQueue: PlaybackStepItem[] = [];
  let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let prefsDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let bootPromise: Promise<void> | null = null;
  let uniqueBlockCounter = 0;
  let confirmRequestSeq = 0;
  let battleSeq = 0;
  let activeStageRound: number | null = null;
  let playerFirstPendingNote = false;
  let pendingPostCombatStage: {
    blocks: TextBlock[];
    replayMeta: PostCombatReplayMeta | null;
  } | null = null;

  const readLocalWallMeta = (): WallIdleMeta | null => {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(metaStorageKey);
      return raw ? parseWallIdleMeta(raw) : null;
    } catch {
      return null;
    }
  };

  const writeLocalWallMeta = (meta: WallIdleMeta): void => {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(metaStorageKey, JSON.stringify(meta));
    } catch {
      // Safe fallback under restricted/private storage quotas
    }
  };

  const setWallMeta = (next: WallIdleMeta): WallIdleMeta => {
    wallMeta = next;
    writeLocalWallMeta(next);
    return next;
  };

  const resetWallMeta = (state: GameState, nowMs: number): WallIdleMeta =>
    setWallMeta({
      eventSeq: state.eventSeq,
      lastTickWallMs: Math.floor(nowMs),
      maxSeenWallMs: Math.floor(nowMs),
      carry: [0, 0, 0],
      ...(state.activeCombat ? { combatEntryRates: getRatesTuple(state, registry) } : {}),
      tabId,
    });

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

  const makeRoundHeader = (round: number, seq: number, note?: string): TextBlock => ({
    id: `round_hdr_${round}_u${++uniqueBlockCounter}`,
    seq,
    kind: 'system_notice',
    spans: [{ kind: 'emphasis', text: note ? `── 第 ${round} 合（${note}） ──` : `── 第 ${round} 合 ──` }],
  });

  const store = createStore<GameStoreState>((set, get) => {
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
      const syncedMeta = setWallMeta({
        ...baseMeta,
        eventSeq: stateToSave.eventSeq,
        maxSeenWallMs: Math.max(baseMeta.maxSeenWallMs, Math.floor(nowMs)),
        tabId,
      });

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
        set({ noticeBanner: '检测到另一页签已有更新进度，正在自动同步最新卷宗…' });
        void get().loadFromSlot('auto');
        return true;
      }
      return false;
    };

    /**
     * Pure-shell wall-clock continuous Zhoutian settlement implementing:
     * - ZHOUTIAN-CR-01B (combatEntryRates cap & allowVitalRecovery=false on combat exit)
     * - ZHOUTIAN-CR-03 (zero-carry micro-click guard: 0 step/clone/IDB write)
     * - Legacy offlineSession one-shot migration
     * - Tiered clock rollback guard ([-300s,0) silent, <-300s gentle notice)
     */
    const settleWallIdleOnState = (
      state: GameState,
      nowMsRaw: number,
      opts: {
        maxRates?: IdleRateTuple;
        allowVitalRecovery?: boolean;
        quiet?: boolean;
        clearCombatEntry?: boolean;
      } = {},
    ): { state: GameState; blocks: TextBlock[]; settled: boolean; rollbackNotice: string | null } => {
      const nowMs = Math.floor(nowMsRaw);
      const meta = ensureWallMeta(state, nowMs);

      if (state.activeCombat !== null) {
        return { state, blocks: [], settled: false, rollbackNotice: null };
      }

      // One-shot legacy v0.1.0/v0.1.1 offlineSession migration
      if (state.offlineSession !== null) {
        const legacySec = resolveLegacyOfflineSessionSec(state, nowMs) ?? 0;
        const res = step(
          state,
          {
            type: 'RESOLVE_IDLE',
            elapsedSec: legacySec,
            carry: [0, 0, 0],
            quiet: opts.quiet ?? legacySec < 60,
            allowVitalRecovery: opts.allowVitalRecovery ?? legacySec >= 60,
          },
          registry,
        );
        const ev = res.events.find((e) => e.type === 'IDLE_SETTLED');
        const nextCarry: [number, number, number] = ev
          ? [ev.nextCarry[0], ev.nextCarry[1], ev.nextCarry[2]]
          : [0, 0, 0];
        wallMeta = {
          eventSeq: res.nextState.eventSeq,
          lastTickWallMs: nowMs,
          maxSeenWallMs: Math.max(meta.maxSeenWallMs, nowMs),
          carry: nextCarry,
          tabId,
        };
        writeLocalWallMeta(wallMeta);
        return {
          state: res.nextState,
          blocks: stampIds(res.textBlocks),
          settled: true,
          rollbackNotice: null,
        };
      }

      const dropCombatEntryIf = (m: WallIdleMeta, nextMax = m.maxSeenWallMs) => {
        if (!opts.clearCombatEntry && nextMax === m.maxSeenWallMs) return;
        const { combatEntryRates, ...rest } = m;
        setWallMeta({
          ...rest,
          maxSeenWallMs: nextMax,
          ...(!opts.clearCombatEntry && combatEntryRates ? { combatEntryRates } : {}),
          tabId,
        });
      };

      // Tiered clock rollback guard
      if (nowMs < meta.maxSeenWallMs - SEVERE_ROLLBACK_MS) {
        dropCombatEntryIf(meta);
        return {
          state,
          blocks: [],
          settled: false,
          rollbackNotice: '检测到系统时间回调，本次周天运转暂计 0 收益。',
        };
      }

      if (nowMs < meta.lastTickWallMs || nowMs < meta.maxSeenWallMs) {
        dropCombatEntryIf(meta);
        return { state, blocks: [], settled: false, rollbackNotice: null };
      }

      const rawSec = Math.floor((nowMs - meta.lastTickWallMs) / 1000);
      if (rawSec <= 0) {
        dropCombatEntryIf(meta, Math.max(meta.maxSeenWallMs, nowMs));
        return { state, blocks: [], settled: false, rollbackNotice: null };
      }

      const tick = computeIdleTick(state, registry, rawSec, meta.carry, opts.maxRates);
      const nextLastTickWallMs = tick.reachedCap ? nowMs : meta.lastTickWallMs + rawSec * 1000;
      const nextMaxSeenWallMs = Math.max(meta.maxSeenWallMs, nowMs);

      // ZHOUTIAN-CR-03: Zero-payout micro-tick guard (0 step / 0 cloneState / 0 IDB write!)
      if (!tick.hasAnyGain && rawSec < 60) {
        setWallMeta({
          eventSeq: state.eventSeq,
          lastTickWallMs: nextLastTickWallMs,
          maxSeenWallMs: nextMaxSeenWallMs,
          carry: tick.nextCarry,
          ...(opts.clearCombatEntry || !meta.combatEntryRates
            ? {}
            : { combatEntryRates: meta.combatEntryRates }),
          tabId,
        });
        return { state, blocks: [], settled: false, rollbackNotice: null };
      }

      const res = step(
        state,
        {
          type: 'RESOLVE_IDLE',
          elapsedSec: rawSec,
          carry: meta.carry,
          quiet: opts.quiet ?? rawSec < 60,
          allowVitalRecovery: opts.allowVitalRecovery ?? rawSec >= 60,
          ...(opts.maxRates ? { maxRates: opts.maxRates } : {}),
        },
        registry,
      );
      const ev = res.events.find((e) => e.type === 'IDLE_SETTLED');
      const nextCarry: [number, number, number] = ev
        ? [ev.nextCarry[0], ev.nextCarry[1], ev.nextCarry[2]]
        : tick.nextCarry;
      setWallMeta({
        eventSeq: res.nextState.eventSeq,
        lastTickWallMs: nextLastTickWallMs,
        maxSeenWallMs: nextMaxSeenWallMs,
        carry: nextCarry,
        tabId,
      });
      return {
        state: res.nextState,
        blocks: stampIds(res.textBlocks),
        settled: true,
        rollbackNotice: null,
      };
    };

    const applyPlaybackItem = (item: PlaybackStepItem) => {
      const cur = get();
      if (item.kind === 'insert_full' && item.block) {
        set({ blocks: upsertCombatBlock(cur.blocks, item.block) });
      } else if (item.kind === 'insert_beat' && item.block) {
        set({
          blocks: upsertCombatBlock(cur.blocks, item.block),
          beatProgress: { ...cur.beatProgress, [item.blockId]: item.beatCount ?? 1 },
          ...(item.applyFrame !== undefined ? { presentedFrame: item.applyFrame } : {}),
        });
      } else if (item.kind === 'advance_beat') {
        set({
          beatProgress: { ...cur.beatProgress, [item.blockId]: item.beatCount ?? 1 },
          ...(item.applyFrame !== undefined ? { presentedFrame: item.applyFrame } : {}),
        });
      }
    };

    const finishBeatPlayback = () => {
      if (pendingPostCombatStage !== null) {
        const post = pendingPostCombatStage;
        pendingPostCombatStage = null;
        activeStageRound = null;
        playerFirstPendingNote = false;
        set({
          isPlayingBeats: false,
          presentedFrame: null,
          presentedCombatMeta: null,
          beatProgress: {},
          blocks: post.blocks,
          postCombatReplayMeta: post.replayMeta,
          activeBattleId: null,
        });
        return;
      }
      set({
        isPlayingBeats: false,
        presentedFrame: null,
        presentedCombatMeta: null,
        beatProgress: {},
      });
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

    const commitOrAnimateCombatStep = (params: {
      nextState: GameState;
      baseStage: TextBlock[];
      incoming: TextBlock[];
      animate: boolean;
      preFrame: CombatFrameSnapshot | null;
      preMeta: PresentedCombatMeta | null;
      replays: CombatReplayRecord[];
      battleId: string | null;
      selectedReplayId: string | null;
      postReplayMeta: PostCombatReplayMeta | null;
      drawer: QuickDrawerState;
      overlay: OverlayTab | null;
      feedback: string | null;
      debounced: boolean;
    }) => {
      const common = {
        committedState: params.nextState,
        combatReplays: params.replays,
        activeBattleId: params.battleId,
        selectedReplayBattleId: params.selectedReplayId,
        postCombatReplayMeta: params.postReplayMeta,
        quickDrawer: params.drawer,
        activeOverlay: params.overlay,
        externalConfirmRequest: null,
        overlayFeedback: params.overlay !== null ? params.feedback : null,
      };

      if (!params.animate) {
        set({
          ...common,
          blocks: [...params.baseStage, ...params.incoming],
          presentedFrame: null,
          presentedCombatMeta: null,
          beatProgress: {},
          isPlayingBeats: false,
        });
        persistAutoSave(params.nextState, params.debounced);
        return;
      }

      const queue: PlaybackStepItem[] = [];
      for (const block of params.incoming) {
        if (block.beats && block.beats.length > 0) {
          block.beats.forEach((beat, idx) => {
            const applyFrame = beat.applyFrameAtBeat ? (block.frameSnapshot ?? null) : undefined;
            queue.push(
              idx === 0
                ? {
                    kind: 'insert_beat',
                    block,
                    blockId: block.id,
                    beatCount: 1,
                    ...(applyFrame !== undefined ? { applyFrame } : {}),
                  }
                : {
                    kind: 'advance_beat',
                    blockId: block.id,
                    beatCount: idx + 1,
                    ...(applyFrame !== undefined ? { applyFrame } : {}),
                  },
            );
          });
        } else {
          queue.push({ kind: 'insert_full', block, blockId: block.id });
        }
      }

      playbackQueue = queue;
      set({
        ...common,
        blocks: params.baseStage,
        presentedFrame: params.preFrame,
        presentedCombatMeta: params.preMeta,
        beatProgress: {},
        isPlayingBeats: true,
        overlayFeedback: null,
      });
      const first = playbackQueue.shift();
      if (first) applyPlaybackItem(first);
      if (playbackQueue.length === 0) finishBeatPlayback();
      else scheduleNextBeat();
      persistAutoSave(params.nextState, params.debounced);
    };

    const buildPostCombatStage = (
      nextState: GameState,
      stepBlocks: readonly TextBlock[],
      replays: readonly CombatReplayRecord[],
      battleId: string | null,
      prefixBlocks: readonly TextBlock[] = [],
    ) => {
      const roomHdr = stampIds([selectSceneTextView(nextState, registry).headerBlock])[0]!;
      const nonTurns = stepBlocks.filter((b) => b.kind !== 'combat_turn');
      const settlement = nonTurns.length > 0 ? nonTurns : stepBlocks;
      const roundCount = battleId
        ? (replays.find((r) => r.battleId === battleId)?.rounds.length ?? 0)
        : 0;
      const lastId = settlement[settlement.length - 1]?.id;
      return {
        blocks: [roomHdr, ...prefixBlocks, ...settlement],
        replayMeta:
          battleId && roundCount > 0 && lastId
            ? { battleId, roundCount, afterBlockId: lastId }
            : null,
      };
    };

    const enterPlayingWithState = (
      baseState: GameState,
      extraBlocks: TextBlock[] = [],
      options: {
        source: 'new_game' | 'auto_slot' | 'manual_slot' | 'external_import';
        nowUnixMs?: number;
        envelopeWallIdle?: WallIdleMeta | null;
        savedAtIso?: string;
      } = { source: 'new_game' },
    ) => {
      flushPlaybackQueueSynchronously();
      activeStageRound = null;
      playerFirstPendingNote = false;
      pendingPostCombatStage = null;

      const nowMs = Math.floor(options.nowUnixMs ?? Date.now());
      let workingState = baseState;
      const initialBlocks: TextBlock[] = [];
      const idleBlocks: TextBlock[] = [];
      let rollbackNotice: string | null = null;

      if (options.source === 'auto_slot') {
        const local = readLocalWallMeta();
        const seedMeta =
          local && local.eventSeq >= workingState.eventSeq
            ? local
            : (options.envelopeWallIdle ?? null);
        if (seedMeta) {
          wallMeta = {
            ...seedMeta,
            eventSeq: workingState.eventSeq,
            ...(workingState.activeCombat && !seedMeta.combatEntryRates
              ? { combatEntryRates: getRatesTuple(workingState, registry) }
              : {}),
            tabId,
          };
          writeLocalWallMeta(wallMeta);
        } else {
          const parsedSavedMs = options.savedAtIso ? Date.parse(options.savedAtIso) : Number.NaN;
          const anchorMs =
            Number.isFinite(parsedSavedMs) && parsedSavedMs > 0 ? Math.floor(parsedSavedMs) : nowMs;
          wallMeta = {
            eventSeq: workingState.eventSeq,
            lastTickWallMs: anchorMs,
            maxSeenWallMs: anchorMs,
            carry: [0, 0, 0],
            ...(workingState.activeCombat
              ? { combatEntryRates: getRatesTuple(workingState, registry) }
              : {}),
            tabId,
          };
          writeLocalWallMeta(wallMeta);
        }

        if (workingState.activeCombat === null && workingState.activeDialogue === null) {
          const res = settleWallIdleOnState(workingState, nowMs, {});
          workingState = res.state;
          idleBlocks.push(...res.blocks);
          rollbackNotice = res.rollbackNotice;
        }
      } else {
        // new_game / manual_slot / external_import: hard reset carry & anchor to nowMs!
        resetWallMeta(workingState, nowMs);
        if (workingState.offlineSession !== null && workingState.activeCombat === null) {
          const res = settleWallIdleOnState(workingState, nowMs, {});
          workingState = res.state;
          idleBlocks.push(...res.blocks);
        }
      }

      if (workingState.activeCombat !== null) {
        initialBlocks.push(...idleBlocks, ...extraBlocks);
        const enemyName =
          registry.getNpc(workingState.activeCombat.enemyId)?.name ??
          workingState.activeCombat.enemyId;
        if (workingState.activeCombat.phase === 'post_combat_choice') {
          initialBlocks.push({
            id: `restore_combat_post_${workingState.eventSeq}`,
            seq: workingState.eventSeq,
            kind: 'system_notice',
            spans: [{ kind: 'plain', text: `展卷续接战局：${enemyName}已败落倒地，请定夺其生死。` }],
          });
          const postBlock = selectCombatTextDeck(workingState, registry)?.postCombatChoices;
          if (postBlock) initialBlocks.push(postBlock);
        } else {
          initialBlocks.push({
            id: `restore_combat_active_${workingState.eventSeq}`,
            seq: workingState.eventSeq,
            kind: 'system_notice',
            spans: [
              {
                kind: 'emphasis',
                text: `展卷续接战局：正与${enemyName}交锋（第 ${workingState.activeCombat.round} 合）。`,
              },
            ],
          });
        }
      } else if (workingState.activeDialogue !== null) {
        initialBlocks.push(...idleBlocks, ...extraBlocks);
        const dlgVm = selectDialogueTextFrame(workingState, registry);
        if (dlgVm) {
          initialBlocks.push(formatDialogueBlock(workingState, dlgVm));
          initialBlocks.push(formatDialogueChoicesBlock(workingState, dlgVm));
        }
      } else {
        // V11-W2-D-01: Keep room_header strictly pinned at blocks[0], followed by idle settlement & extra notices.
        initialBlocks.push(selectSceneTextView(workingState, registry, { forceFull: true }).headerBlock);
        initialBlocks.push(...[...idleBlocks, ...extraBlocks].slice(-MAX_ROOM_FEEDBACK_BLOCKS));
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
        quickDrawer: null,
        presentedFrame: null,
        presentedCombatMeta: null,
        beatProgress: {},
        isPlayingBeats: false,
        externalConfirmRequest: null,
        overlayFeedback: null,
        ...(rollbackNotice ? { noticeBanner: rollbackNotice } : {}),
      });
      persistAutoSave(workingState, false);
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
        [
          {
            id: `ext_restore_${Date.now()}`,
            seq: res.envelope.state.eventSeq,
            kind: 'system_notice',
            spans: [{ kind: 'heal', text: noticeText }],
          },
        ],
        { source: 'external_import' },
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
      quickDrawer: null,
      batchGranularity: 'until_stop',
      presentedFrame: null,
      presentedCombatMeta: null,
      beatProgress: {},
      isPlayingBeats: false,
      externalConfirmRequest: null,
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
            {
              id: 'intro_notice_0',
              seq: 0,
              kind: 'system_notice',
              spans: [{ kind: 'plain', text: '初入安平古镇。文中划线景物可轻触细察。' }],
            },
          ],
          { source: 'new_game' },
        );
      },

      returnToCreateScreen() {
        flushPlaybackQueueSynchronously();
        set({
          screen: 'create',
          activeOverlay: null,
          quickDrawer: null,
          externalConfirmRequest: null,
          overlayFeedback: null,
        });
      },

      dispatchCommand(command: GameCommand, options?: { debounceSave?: boolean }) {
        if (!get().committedState) return;
        flushPlaybackQueueSynchronously();

        let prevState = get().committedState;
        if (!prevState) return;
        if (abortIfStaleTab(prevState)) return;

        const nowMs = Date.now();
        let autoIdleBlocks: TextBlock[] = [];
        let rollbackNotice: string | null = null;

        // Pre-command silent Zhoutian settlement when outside combat & dialogue (prevents swap-force retroactive inflation)
        if (
          command.type !== 'RESOLVE_IDLE' &&
          prevState.activeCombat === null &&
          prevState.activeDialogue === null
        ) {
          const preIdle = settleWallIdleOnState(prevState, nowMs, {});
          prevState = preIdle.state;
          autoIdleBlocks = preIdle.blocks;
          rollbackNotice = preIdle.rollbackNotice;
        }

        const wasInCombat = prevState.activeCombat !== null;
        const wasInDialogue = prevState.activeDialogue !== null;
        const { frame: preFrame, meta: preMeta } = capturePreCombatContext(prevState, command, registry);

        const res = step(prevState, command, registry);
        let nextState = res.nextState;
        const stepBlocks = stampIds(res.textBlocks);
        const isNowInCombat = nextState.activeCombat !== null;
        const startedEv = res.events.find((e) => e.type === 'COMBAT_STARTED');

        let drawer = get().quickDrawer;
        let overlay = get().activeOverlay;

        if (command.type === 'INTERACT_NPC' && res.accepted) {
          drawer = { kind: 'npc', npcId: command.npcId };
          overlay = null;
        } else if (
          command.type === 'MOVE' ||
          command.type === 'GO_BACK' ||
          command.type === 'TELEPORT' ||
          command.type === 'TALK_NPC' ||
          command.type === 'START_COMBAT'
        ) {
          drawer = null;
          if (command.type !== 'TELEPORT') overlay = null;
        } else if (
          command.type === 'COMBAT_SPECIAL' ||
          command.type === 'COMBAT_USE_ITEM' ||
          command.type === 'COMBAT_SWITCH_SKILL' ||
          command.type === 'COMBAT_POST_CHOICE'
        ) {
          drawer = null;
        }
        if (nextState.activeDialogue !== null) {
          drawer = null;
          overlay = null;
        }

        let feedback: string | null = res.rejectReason ?? null;
        if (!feedback && overlay !== null) {
          for (let i = res.textBlocks.length - 1; i >= 0; i -= 1) {
            const b = res.textBlocks[i];
            if (b?.kind === 'system_notice' || b?.kind === 'narration') {
              const txt = b.spans.map((s) => s.text).join('').trim();
              if (txt) {
                feedback = txt;
                break;
              }
            }
          }
        }
        // Surface real-time Zhoutian speedup right after equipping a sect force heart method
        if (command.type === 'EQUIP_SKILL' && command.slot === 'force' && res.accepted) {
          const rates = computeIdleRates(nextState, registry);
          if (rates.hasActiveSectForce && rates.bonusPct > 0) {
            const boostNote = `周天运转升至约 +${rates.potPerHour} 潜能/时（+${rates.bonusPct}%）`;
            feedback = feedback ? `${feedback} · ${boostNote}` : boostNote;
          }
        }

        const animate =
          get().prefs.combatSpeed !== 'instant' &&
          stepBlocks.some((b) => Array.isArray(b.beats) && b.beats.length > 1);
        const debounced =
          options?.debounceSave === true ||
          command.type === 'SET_FP_PLUS' ||
          command.type === 'SET_MP_PLUS' ||
          command.type === 'SET_CONFIG';

        let replays = get().combatReplays;
        let battleId = get().activeBattleId;
        let selectedReplayId = get().selectedReplayBattleId;

        if (rollbackNotice) {
          set({ noticeBanner: rollbackNotice });
        }

        // 1. Combat just started
        if (!wasInCombat && (isNowInCombat || Boolean(startedEv))) {
          // ZHOUTIAN-CR-01B: Capture integer combatEntryRates at battle entry
          if (isNowInCombat) {
            const baseM = ensureWallMeta(prevState, nowMs);
            wallMeta = {
              ...baseM,
              eventSeq: nextState.eventSeq,
              combatEntryRates: getRatesTuple(prevState, registry),
              tabId,
            };
            writeLocalWallMeta(wallMeta);
          }

          const newId = `battle_${++battleSeq}`;
          const enemyId = startedEv?.enemyId ?? nextState.activeCombat?.enemyId ?? 'unknown';
          const enemyName = startedEv?.enemyName ?? registry.getNpc(enemyId)?.name ?? enemyId;
          const mode = startedEv?.mode ?? nextState.activeCombat?.mode ?? 'spar';
          const fallbackCtx = !preFrame ? buildPreCombatForNpc(prevState, enemyId, mode, registry) : null;
          const resolvedPreFrame = preFrame ?? fallbackCtx?.frame ?? null;
          const resolvedPreMeta = preMeta ?? fallbackCtx?.meta ?? null;
          const enemyFirst = startedEv
            ? !startedEv.playerFirst
            : stepBlocks.some((b) => b.kind === 'combat_turn');

          battleId = isNowInCombat ? newId : null;
          selectedReplayId = newId;
          activeStageRound = enemyFirst ? 1 : 0;
          playerFirstPendingNote = Boolean(startedEv?.playerFirst);
          replays = upsertReplayRound(
            replays,
            { battleId: newId, enemyId, enemyName, mode },
            1,
            enemyFirst ? stepBlocks : [],
            enemyFirst ? '对方先发制人' : undefined,
          );

          if (!isNowInCombat) {
            const post = buildPostCombatStage(nextState, stepBlocks, replays, newId, autoIdleBlocks);
            if (!animate) {
              activeStageRound = null;
              playerFirstPendingNote = false;
              commitOrAnimateCombatStep({
                nextState,
                baseStage: post.blocks,
                incoming: [],
                animate: false,
                preFrame: resolvedPreFrame,
                preMeta: resolvedPreMeta,
                replays,
                battleId: null,
                selectedReplayId,
                postReplayMeta: post.replayMeta,
                drawer,
                overlay,
                feedback,
                debounced,
              });
              return;
            }
            pendingPostCombatStage = post;
          }

          commitOrAnimateCombatStep({
            nextState,
            baseStage: enemyFirst
              ? [makeRoundHeader(1, nextState.eventSeq, '对方先发制人'), ...autoIdleBlocks]
              : autoIdleBlocks,
            incoming: stepBlocks,
            animate,
            preFrame: resolvedPreFrame,
            preMeta: resolvedPreMeta,
            replays,
            battleId,
            selectedReplayId,
            postReplayMeta: null,
            drawer,
            overlay,
            feedback,
            debounced,
          });
          return;
        }

        // 2. Ongoing or ending combat
        if (wasInCombat) {
          const prevC = prevState.activeCombat!;
          if (
            isNowInCombat &&
            (!res.accepted ||
              command.type === 'SET_FP_PLUS' ||
              command.type === 'SET_MP_PLUS' ||
              command.type === 'SET_CONFIG')
          ) {
            let nextBlocks = [...get().blocks];
            for (const b of stepBlocks) {
              nextBlocks = upsertCombatBlock(nextBlocks, { ...b, replaceKey: COMBAT_INLINE_NOTICE_KEY });
            }
            set({
              committedState: nextState,
              blocks: nextBlocks,
              quickDrawer: drawer,
              activeOverlay: overlay,
              externalConfirmRequest: null,
              overlayFeedback: overlay !== null ? feedback : null,
            });
            persistAutoSave(nextState, debounced);
            return;
          }

          if (
            !battleId &&
            stepBlocks.some((b) => b.kind === 'combat_turn' || (isNowInCombat && b.kind === 'system_notice'))
          ) {
            battleId = `battle_${++battleSeq}`;
            selectedReplayId = battleId;
          }

          const actionRound = prevC.round;
          const note = actionRound === 1 && playerFirstPendingNote ? '你抢得先机' : undefined;
          if (note) playerFirstPendingNote = false;

          if (battleId) {
            const toArchive = isNowInCombat
              ? stepBlocks
              : stepBlocks.filter((b) => b.kind === 'combat_turn');
            if (toArchive.length > 0) {
              replays = upsertReplayRound(
                replays,
                {
                  battleId,
                  enemyId: prevC.enemyId,
                  enemyName: registry.getNpc(prevC.enemyId)?.name ?? prevC.enemyId,
                  mode: prevC.mode,
                },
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

          if (!isNowInCombat) {
            // ZHOUTIAN-CR-01B: Deferred capped post-combat settlement (allowVitalRecovery: false prevents flee-heal exploit)
            const entryRates = wallMeta?.combatEntryRates;
            const postIdle = settleWallIdleOnState(nextState, nowMs, {
              ...(entryRates ? { maxRates: entryRates } : {}),
              allowVitalRecovery: false,
              clearCombatEntry: true,
            });
            nextState = postIdle.state;
            if (postIdle.rollbackNotice) {
              set({ noticeBanner: postIdle.rollbackNotice });
            }

            const post = buildPostCombatStage(nextState, stepBlocks, replays, battleId, postIdle.blocks);
            if (!animate) {
              activeStageRound = null;
              playerFirstPendingNote = false;
              commitOrAnimateCombatStep({
                nextState,
                baseStage: post.blocks,
                incoming: [],
                animate: false,
                preFrame,
                preMeta,
                replays,
                battleId: null,
                selectedReplayId: battleId ?? selectedReplayId,
                postReplayMeta: post.replayMeta,
                drawer,
                overlay,
                feedback,
                debounced,
              });
              return;
            }
            pendingPostCombatStage = post;
          }

          commitOrAnimateCombatStep({
            nextState,
            baseStage,
            incoming: stepBlocks,
            animate,
            preFrame,
            preMeta,
            replays,
            battleId,
            selectedReplayId: battleId ?? selectedReplayId,
            postReplayMeta: get().postCombatReplayMeta,
            drawer,
            overlay,
            feedback,
            debounced,
          });
          return;
        }

        // 3. Dialogue / Exploration
        let nextBlocks: TextBlock[];
        let nextPostReplay = get().postCombatReplayMeta;

        if (nextState.activeDialogue !== null) {
          nextBlocks = [...autoIdleBlocks, ...stepBlocks];
          nextPostReplay = null;
        } else if (wasInDialogue) {
          // Deferred dialogue-exit Zhoutian settlement (peaceful scene allows outer vital recovery)
          const postDlgIdle = settleWallIdleOnState(nextState, nowMs, { allowVitalRecovery: true });
          nextState = postDlgIdle.state;
          if (postDlgIdle.rollbackNotice) set({ noticeBanner: postDlgIdle.rollbackNotice });
          const roomHdr = stampIds([selectSceneTextView(nextState, registry).headerBlock])[0]!;
          nextBlocks = applyExplorationStageBlocks(
            [roomHdr],
            [...autoIdleBlocks, ...postDlgIdle.blocks, ...stepBlocks],
            roomHdr,
          );
          nextPostReplay = null;
        } else if (
          nextState.currentNodeId !== prevState.currentNodeId ||
          res.events.some((e) => e.type === 'SCENE_ENTERED')
        ) {
          nextPostReplay = null;
          const hdr =
            stepBlocks.find((b) => b.kind === 'room_header') ??
            stampIds([selectSceneTextView(nextState, registry).headerBlock])[0]!;
          nextBlocks = applyExplorationStageBlocks(
            [hdr],
            [...autoIdleBlocks, ...stepBlocks.filter((b) => b.kind !== 'room_header')],
            hdr,
          );
        } else {
          const onceChanged = nextState.inspectedOnceIds.length !== prevState.inspectedOnceIds.length;
          const hdr = stampIds([
            selectSceneTextView(nextState, registry, onceChanged ? { forceFull: true } : undefined).headerBlock,
          ])[0]!;
          const existing = onceChanged
            ? [hdr, ...get().blocks.filter((b) => b.kind !== 'room_header')]
            : get().blocks;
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
          presentedFrame: null,
          presentedCombatMeta: null,
          beatProgress: {},
          isPlayingBeats: false,
          externalConfirmRequest: null,
          overlayFeedback: overlay !== null ? feedback : null,
        });
        persistAutoSave(nextState, debounced);
      },

      submitTextCommand(rawInput: string) {
        const cur = get();
        if (!cur.committedState) return { ok: false, error: '尚未进入江湖。' };
        const parsed = parseTextCommand(rawInput, cur.committedState, registry);
        if (!parsed.ok) {
          const warn = stampIds([
            {
              id: `cmd_err_${Date.now()}`,
              seq: cur.committedState.eventSeq,
              kind: 'system_notice',
              spans: [{ kind: 'warning', text: `· ${parsed.error}` }],
            },
          ]);
          set((s) => ({
            blocks:
              s.committedState?.activeCombat || s.committedState?.activeDialogue
                ? [...s.blocks, ...warn]
                : applyExplorationStageBlocks(s.blocks, warn),
          }));
          return { ok: false, error: parsed.error };
        }

        const spec = findRequiredConfirmSpec(cur.committedState, cur.blocks, parsed.command, registry);
        if (spec) {
          const seq = ++confirmRequestSeq;
          const gate = stampIds([
            {
              id: `cmd_confirm_gate_${seq}`,
              seq: cur.committedState.eventSeq,
              kind: 'system_notice',
              spans: [
                {
                  kind: 'warning',
                  text: `· ［生死决断］${spec.warningText}（请于确认框静候片刻后点选确认或取消，不可跳过二次确认）`,
                },
              ],
            },
          ]);
          set((s) => ({
            blocks: [...s.blocks, ...gate],
            externalConfirmRequest: { seq, command: parsed.command, spec },
          }));
          return { ok: false, requiresConfirm: true, error: spec.warningText };
        }

        cur.dispatchCommand(parsed.command);
        return { ok: true };
      },

      fastForwardBeats() {
        flushPlaybackQueueSynchronously();
      },

      setReviewing(reviewing: boolean) {
        if (get().isReviewing !== reviewing) set({ isReviewing: reviewing });
      },

      setActiveOverlay(tab: OverlayTab | null) {
        if (tab === 'replay') {
          get().openReplay();
          return;
        }
        // ZHOUTIAN-CR-01A: Pre-settle before opening any non-replay overlay so pot===0 disabled buttons unlock!
        if (tab !== null) {
          get().settleIdleNow();
        }
        set({ activeOverlay: tab, overlayFeedback: null });
      },

      openReplay(battleId?: string) {
        flushPlaybackQueueSynchronously();
        const cur = get();
        set({
          activeOverlay: 'replay',
          selectedReplayBattleId:
            battleId ?? cur.activeBattleId ?? cur.selectedReplayBattleId ?? cur.combatReplays[0]?.battleId ?? null,
          quickDrawer: null,
          overlayFeedback: null,
        });
      },

      toggleQuickDrawer(next: QuickDrawerState) {
        // ZHOUTIAN-CR-01A: Pre-settle when opening a drawer (cultivate / npc / etc.)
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
          const preIdle = settleWallIdleOnState(workingState, Date.now(), {});
          workingState = preIdle.state;
          incoming.push(...preIdle.blocks);
          if (preIdle.rollbackNotice) set({ noticeBanner: preIdle.rollbackNotice });
        }

        const effectiveGranularity = planInput.granularity ?? cur.batchGranularity;
        const res = stepBatch(
          workingState,
          { ...planInput, granularity: effectiveGranularity },
          { stopOnEncounter: true, stopOnBreakthrough: effectiveGranularity === 'one_step' },
          registry,
        );
        const last = res.textBlocks[res.textBlocks.length - 1];
        if (last) incoming.push(...stampIds([last]));

        const hdr = stampIds([selectSceneTextView(res.nextState, registry).headerBlock])[0]!;
        const nextBlocks = applyExplorationStageBlocks(get().blocks, incoming, hdr);
        const prevMeta = get().postCombatReplayMeta;

        set({
          committedState: res.nextState,
          blocks: nextBlocks,
          postCombatReplayMeta:
            prevMeta && nextBlocks.some((b) => b.id === prevMeta.afterBlockId) ? prevMeta : null,
        });
        persistAutoSave(res.nextState, false);
      },

      settleIdleNow(nowUnixMs?: number) {
        const cur = get();
        if (
          !cur.committedState ||
          cur.committedState.activeCombat !== null ||
          cur.committedState.activeDialogue !== null
        ) {
          return;
        }
        if (abortIfStaleTab(cur.committedState)) return;

        const res = settleWallIdleOnState(cur.committedState, nowUnixMs ?? Date.now(), {});
        if (res.rollbackNotice) {
          set({ noticeBanner: res.rollbackNotice });
          return;
        }
        if (!res.settled) return;

        const nextBlocks =
          res.blocks.length > 0
            ? applyExplorationStageBlocks(cur.blocks, res.blocks)
            : cur.blocks;
        set({
          committedState: res.state,
          blocks: nextBlocks,
        });
        persistAutoSave(res.state, false);
      },

      resolveOfflineNow(nowUnixMs?: number) {
        get().settleIdleNow(nowUnixMs);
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
        if (!st) return { ok: false, message: '当前尚无进行中的江湖履历。' };
        try {
          await adapter.saveSlot(slotId, st, { contentHash: registry.contentHash });
          await refreshSlotsQuietly();
          return reply(true, '已提笔录入金石卷宗。');
        } catch (err) {
          return reply(
            false,
            err instanceof FutureVersionProtectedError
              ? err.message
              : `录档失败：${err instanceof Error ? err.message : String(err)}`,
          );
        }
      },

      async loadFromSlot(slotId: SaveSlotId, nowUnixMs?: number) {
        const loaded = await adapter.loadSlot(slotId);
        if (loaded.status === 'empty') return reply(false, '该卷宗尚为空置。');
        if (loaded.status === 'error') return reply(false, loaded.error.message);
        const extra: TextBlock[] =
          loaded.recoveredFromBackup && loaded.warningMessage
            ? [
                {
                  id: `recover_bak_${Date.now()}`,
                  seq: loaded.envelope.state.eventSeq,
                  kind: 'system_notice',
                  spans: [{ kind: 'warning', text: `· ${loaded.warningMessage}` }],
                },
              ]
            : [];
        const envWall = parseWallIdleMeta(loaded.envelope.extensions?.['wallIdle']);
        enterPlayingWithState(loaded.envelope.state, extra, {
          source: slotId === 'auto' ? 'auto_slot' : 'manual_slot',
          ...(nowUnixMs !== undefined ? { nowUnixMs } : {}),
          envelopeWallIdle: envWall,
          savedAtIso: loaded.envelope.saved_at,
        });
        await refreshSlotsQuietly();
        return reply(
          true,
          loaded.recoveredFromBackup ? (loaded.warningMessage ?? '已从备份卷宗恢复。') : '已展卷重返江湖。',
        );
      },

      importFromWxm1(rawCode: string) {
        return restoreExternalPayload(
          adapter.importWxm1Code(rawCode),
          '· 江湖密令核验无误，已还原侠客履历。',
          '江湖密令恢复成功。',
        );
      },

      importFromJson(rawJson: string) {
        return restoreExternalPayload(
          adapter.importJsonString(rawJson),
          '· 卷宗 JSON 校验通过，已载入江湖履历。',
          '卷宗文件导入成功。',
        );
      },

      exportCurrentWxm1() {
        const st = get().committedState;
        return st ? adapter.exportWxm1Code(st, registry.contentHash) : null;
      },

      exportCurrentJson(slotId = 'exported') {
        const st = get().committedState;
        return st ? adapter.exportJsonString(st, slotId, registry.contentHash) : null;
      },

      clearNoticeBanner() {
        set({ noticeBanner: null });
      },

      disposeTimers() {
        clearBeatTimer();
        if (saveDebounceTimer !== null) {
          clearTimeout(saveDebounceTimer);
          saveDebounceTimer = null;
        }
        if (prefsDebounceTimer !== null) {
          clearTimeout(prefsDebounceTimer);
          prefsDebounceTimer = null;
        }
      },
    };
  });

  return store;
}

export const gameStore = createGameStore();

export function useGameStore<T>(selector: (state: GameStoreState) => T): T {
  return useStore(gameStore, selector);
}
