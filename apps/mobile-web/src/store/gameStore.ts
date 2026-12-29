import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import type { ContentRegistry } from '@wuxia/content-schema';
import {
  clampInt,
  computeInjuryTierIndex,
  createNewGame,
  formatDialogueBlock,
  formatDialogueChoicesBlock,
  parseTextCommand,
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

export type OverlayTab =
  | 'character'
  | 'skills'
  | 'inventory'
  | 'map'
  | 'journal'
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
  runInstantBatch(plan: Omit<BatchPlan, 'granularity'>): void;
  resolveOfflineNow(nowUnixMs?: number): void;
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

const OFFLINE_PASSTHROUGH = new Set<GameCommand['type']>([
  'LOOK',
  'SHOW_MAP',
  'SET_CONFIG',
  'RESOLVE_OFFLINE',
  'START_OFFLINE',
]);

const COMBAT_INLINE_NOTICE_KEY = 'combat_inline_notice';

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

function buildPreCombatForNpc(
  prevState: GameState,
  enemyId: string,
  mode: 'spar' | 'duel',
  reg: ContentRegistry,
): { frame: CombatFrameSnapshot | null; meta: PresentedCombatMeta } {
  const p = prevState.player;
  const cs = reg.getNpc(enemyId)?.combat_stats;
  return {
    meta: { enemyId, mode, round: 1 },
    frame: cs
      ? {
          actorHp: p.hp,
          actorMaxHp: p.maxhp,
          actorFullHp: p.fullHp,
          actorFp: p.fp,
          actorMaxFp: p.maxfp,
          actorMp: p.mp,
          actorMaxMp: p.maxmp,
          targetHp: cs.hp,
          targetMaxHp: cs.maxhp,
          targetFullHp: cs.full_hp,
          targetInjuryText: getEnemyExternalInjury(cs.hp, cs.full_hp, reg),
          activeStatusLabels: [],
        }
      : null,
  };
}

function capturePreCombatContext(
  prevState: GameState,
  command: GameCommand,
  reg: ContentRegistry,
): { frame: CombatFrameSnapshot | null; meta: PresentedCombatMeta | null } {
  const p = prevState.player;
  const c = prevState.activeCombat;
  if (c) {
    const enemyName = reg.getNpc(c.enemyId)?.name ?? c.enemyId;
    const labels: string[] = [];
    if (c.playerStunRounds > 0) labels.push(`自身僵直(${c.playerStunRounds}合)`);
    if (c.enemyStunRounds > 0) labels.push(`${enemyName}定身(${c.enemyStunRounds}合)`);
    return {
      meta: { enemyId: c.enemyId, mode: c.mode, round: c.round },
      frame: {
        actorHp: p.hp,
        actorMaxHp: p.maxhp,
        actorFullHp: p.fullHp,
        actorFp: p.fp,
        actorMaxFp: p.maxfp,
        actorMp: p.mp,
        actorMaxMp: p.maxmp,
        targetHp: c.enemyHp,
        targetMaxHp: c.enemyMaxHp,
        targetFullHp: c.enemyFullHp,
        targetInjuryText: getEnemyExternalInjury(c.enemyHp, c.enemyFullHp, reg),
        activeStatusLabels: labels,
      },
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

export function createGameStore(
  adapter: PlatformAdapter = defaultPlatformAdapter,
  registry: ContentRegistry = loadAnpingDemoRegistry(),
) {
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
      const run = () => {
        void adapter
          .saveSlot('auto', stateToSave, { contentHash: registry.contentHash })
          .then(() => refreshSlotsQuietly())
          .catch(() => {});
      };
      if (debounced) saveDebounceTimer = setTimeout(run, 300);
      else run();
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
      nowUnixMs?: number,
    ) => {
      flushPlaybackQueueSynchronously();
      activeStageRound = null;
      playerFirstPendingNote = false;
      pendingPostCombatStage = null;

      let workingState = baseState;
      const initialBlocks: TextBlock[] = [];
      const offlineBlocks: TextBlock[] = [];

      if (workingState.offlineSession) {
        const offRes = step(
          workingState,
          { type: 'RESOLVE_OFFLINE', nowUnixMs: nowUnixMs ?? Date.now() },
          registry,
        );
        workingState = offRes.nextState;
        offlineBlocks.push(...offRes.textBlocks);
      }

      if (workingState.activeCombat !== null) {
        initialBlocks.push(...offlineBlocks, ...extraBlocks);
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
        initialBlocks.push(...offlineBlocks, ...extraBlocks);
        const dlgVm = selectDialogueTextFrame(workingState, registry);
        if (dlgVm) {
          initialBlocks.push(formatDialogueBlock(workingState, dlgVm));
          initialBlocks.push(formatDialogueChoicesBlock(workingState, dlgVm));
        }
      } else {
        // V11-W2-D-01: Keep room_header strictly pinned at blocks[0], followed by offline settlement & extra notices.
        initialBlocks.push(selectSceneTextView(workingState, registry, { forceFull: true }).headerBlock);
        initialBlocks.push(...[...offlineBlocks, ...extraBlocks].slice(-MAX_ROOM_FEEDBACK_BLOCKS));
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
      });
      persistAutoSave(workingState, false);
    };

    const restoreExternalPayload = async (
      res: ReturnType<PlatformAdapter['importWxm1Code']>,
      noticeText: string,
      bannerMsg: string,
    ) => {
      if (!res.ok) {
        set({ noticeBanner: res.message });
        return { ok: false, message: res.message };
      }
      enterPlayingWithState(res.envelope.state, [
        {
          id: `ext_restore_${Date.now()}`,
          seq: res.envelope.state.eventSeq,
          kind: 'system_notice',
          spans: [{ kind: 'heal', text: noticeText }],
        },
      ]);
      await refreshSlotsQuietly();
      set({ noticeBanner: bannerMsg });
      return { ok: true, message: bannerMsg };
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
      batchGranularity: 'one_step',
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
        enterPlayingWithState(createNewGame(options, registry), [
          {
            id: 'intro_notice_0',
            seq: 0,
            kind: 'system_notice',
            spans: [{ kind: 'plain', text: '初入安平古镇。文中划线景物可轻触细察。' }],
          },
        ]);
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

        let autoOfflineBlocks: TextBlock[] = [];
        if (prevState.offlineSession !== null && !OFFLINE_PASSTHROUGH.has(command.type)) {
          const offRes = step(prevState, { type: 'RESOLVE_OFFLINE', nowUnixMs: Date.now() }, registry);
          prevState = offRes.nextState;
          autoOfflineBlocks = stampIds(offRes.textBlocks);
        }

        const wasInCombat = prevState.activeCombat !== null;
        const wasInDialogue = prevState.activeDialogue !== null;
        const { frame: preFrame, meta: preMeta } = capturePreCombatContext(prevState, command, registry);

        const res = step(prevState, command, registry);
        const nextState = res.nextState;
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

        // 1. Combat just started
        if (!wasInCombat && (isNowInCombat || Boolean(startedEv))) {
          const newId = `battle_${++battleSeq}`;
          const enemyId = startedEv?.enemyId ?? nextState.activeCombat?.enemyId ?? 'unknown';
          const enemyName = startedEv?.enemyName ?? registry.getNpc(enemyId)?.name ?? enemyId;
          const mode = startedEv?.mode ?? nextState.activeCombat?.mode ?? 'spar';
          // V11-W2-D-02: Fallback preFrame for dialogue/effect-triggered ambushes where command !== START_COMBAT.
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
            const post = buildPostCombatStage(nextState, stepBlocks, replays, newId, autoOfflineBlocks);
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
              ? [makeRoundHeader(1, nextState.eventSeq, '对方先发制人'), ...autoOfflineBlocks]
              : autoOfflineBlocks,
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
            const post = buildPostCombatStage(nextState, stepBlocks, replays, battleId);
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
          nextBlocks = [...autoOfflineBlocks, ...stepBlocks];
          nextPostReplay = null;
        } else if (wasInDialogue) {
          const roomHdr = stampIds([selectSceneTextView(nextState, registry).headerBlock])[0]!;
          nextBlocks = applyExplorationStageBlocks([roomHdr], [...autoOfflineBlocks, ...stepBlocks], roomHdr);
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
            [...autoOfflineBlocks, ...stepBlocks.filter((b) => b.kind !== 'room_header')],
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
          nextBlocks = applyExplorationStageBlocks(existing, [...autoOfflineBlocks, ...stepBlocks], hdr);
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

      runInstantBatch(planWithoutGranularity: Omit<BatchPlan, 'granularity'>) {
        const cur = get();
        if (!cur.committedState) return;
        flushPlaybackQueueSynchronously();

        let workingState = cur.committedState;
        const incoming: TextBlock[] = [];
        if (workingState.offlineSession !== null) {
          const off = step(workingState, { type: 'RESOLVE_OFFLINE', nowUnixMs: Date.now() }, registry);
          workingState = off.nextState;
          incoming.push(...stampIds(off.textBlocks));
        }

        const res = stepBatch(
          workingState,
          { ...planWithoutGranularity, granularity: cur.batchGranularity },
          { stopOnEncounter: true, stopOnBreakthrough: cur.batchGranularity === 'one_step' },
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

      resolveOfflineNow(nowUnixMs?: number) {
        const cur = get();
        if (cur.committedState?.offlineSession) {
          cur.dispatchCommand({ type: 'RESOLVE_OFFLINE', nowUnixMs: nowUnixMs ?? Date.now() });
        }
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
          const msg = '已提笔录入金石卷宗。';
          set({ noticeBanner: msg });
          return { ok: true, message: msg };
        } catch (err) {
          const msg =
            err instanceof FutureVersionProtectedError
              ? err.message
              : `录档失败：${err instanceof Error ? err.message : String(err)}`;
          set({ noticeBanner: msg });
          return { ok: false, message: msg };
        }
      },

      async loadFromSlot(slotId: SaveSlotId, nowUnixMs?: number) {
        const loaded = await adapter.loadSlot(slotId);
        if (loaded.status === 'empty') {
          const msg = '该卷宗尚为空置。';
          set({ noticeBanner: msg });
          return { ok: false, message: msg };
        }
        if (loaded.status === 'error') {
          const msg = loaded.error.message;
          set({ noticeBanner: msg });
          return { ok: false, message: msg };
        }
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
        enterPlayingWithState(loaded.envelope.state, extra, nowUnixMs);
        await refreshSlotsQuietly();
        const msg = loaded.recoveredFromBackup
          ? (loaded.warningMessage ?? '已从备份卷宗恢复。')
          : '已展卷重返江湖。';
        set({ noticeBanner: msg });
        return { ok: true, message: msg };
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
