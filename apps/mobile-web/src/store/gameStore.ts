import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import type { ContentRegistry } from '@wuxia/content-schema';
import {
  buildKillConfirmSpec,
  buildPostCombatChoiceBlock,
  clampInt,
  computeInjuryTierIndex,
  createBatchStepper,
  createNewGame,
  formatDialogueBlock,
  formatDialogueChoicesBlock,
  parseTextCommand,
  resolveOfflineSession,
  selectCombatTextDeck,
  selectDialogueTextFrame,
  selectSceneTextView,
  step,
  stepBatch,
  type BatchGranularity,
  type BatchKind,
  type BatchPlan,
  type CombatFrameSnapshot,
  type ConfirmSpec,
  type CreateGameOptions,
  type GameCommand,
  type GameState,
  type StopPolicy,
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

export const SOFT_BLOCK_CAP = 100;
export const REVIEW_BUFFER_CAP = 200;

export type OverlayTab =
  | 'character'
  | 'skills'
  | 'inventory'
  | 'map'
  | 'journal'
  | 'settings'
  | 'more';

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
  isReviewing: boolean;
  activeOverlay: OverlayTab | null;
  quickDrawer: QuickDrawerState;
  batchGranularity: BatchGranularity;
  activeBatch: { kind: BatchKind; label: string } | null;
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
  toggleQuickDrawer(next: QuickDrawerState): void;
  setBatchGranularity(granularity: BatchGranularity): void;
  startLiveBatch(plan: Omit<BatchPlan, 'granularity'>, label: string): void;
  runInstantBatch(plan: Omit<BatchPlan, 'granularity'>): void;
  stopLiveBatch(): void;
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

export function mergeIncomingBlocks(
  existing: TextBlock[],
  incoming: TextBlock[],
  isReviewing: boolean,
): TextBlock[] {
  if (incoming.length === 0) return existing;
  const next = [...existing];

  for (const block of incoming) {
    if (block.replaceKey) {
      let matchedIdx = -1;
      for (let i = next.length - 1; i >= 0; i -= 1) {
        if (next[i]?.replaceKey === block.replaceKey) {
          matchedIdx = i;
          break;
        }
      }
      if (matchedIdx >= 0) {
        const prev = next[matchedIdx];
        next[matchedIdx] = prev ? { ...block, id: prev.id } : block;
        continue;
      }
    }
    next.push(block);
  }

  const cap = isReviewing ? REVIEW_BUFFER_CAP : SOFT_BLOCK_CAP;
  if (next.length > cap) {
    return next.slice(next.length - cap);
  }
  return next;
}

function getPreTurnInjuryText(hp: number, fullHp: number, reg: ContentRegistry): string {
  const levels = reg.realms.injury_levels;
  if (levels.length === 0) return '气息尚稳';
  const idx = clampInt(computeInjuryTierIndex(hp, fullHp), 0, levels.length - 1);
  return levels[idx]?.external_desc ?? '气息尚稳';
}

function capturePreCombatFrame(
  prevState: GameState,
  command: GameCommand,
  reg: ContentRegistry,
): CombatFrameSnapshot | null {
  const p = prevState.player;
  if (prevState.activeCombat) {
    const c = prevState.activeCombat;
    const enemyName = reg.getNpc(c.enemyId)?.name ?? c.enemyId;
    const labels: string[] = [];
    if (c.playerStunRounds > 0) {
      labels.push(`自身僵直(${c.playerStunRounds}合)`);
    }
    if (c.enemyStunRounds > 0) {
      labels.push(`${enemyName}定身(${c.enemyStunRounds}合)`);
    }
    return {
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
      targetInjuryText: getPreTurnInjuryText(c.enemyHp, c.enemyFullHp, reg),
      activeStatusLabels: labels,
    };
  }
  if (command.type === 'START_COMBAT') {
    const npc = reg.getNpc(command.npcId);
    if (npc) {
      return {
        actorHp: p.hp,
        actorMaxHp: p.maxhp,
        actorFullHp: p.fullHp,
        actorFp: p.fp,
        actorMaxFp: p.maxfp,
        actorMp: p.mp,
        actorMaxMp: p.maxmp,
        targetHp: npc.combat_stats.hp,
        targetMaxHp: npc.combat_stats.maxhp,
        targetFullHp: npc.combat_stats.full_hp,
        targetInjuryText: getPreTurnInjuryText(
          npc.combat_stats.hp,
          npc.combat_stats.full_hp,
          reg,
        ),
        activeStatusLabels: [],
      };
    }
  }
  return null;
}

function captureCombatMeta(
  prevState: GameState,
  command: GameCommand,
): PresentedCombatMeta | null {
  if (prevState.activeCombat) {
    return {
      enemyId: prevState.activeCombat.enemyId,
      mode: prevState.activeCombat.mode,
      round: prevState.activeCombat.round,
    };
  }
  if (command.type === 'START_COMBAT') {
    return {
      enemyId: command.npcId,
      mode: command.mode,
      round: 1,
    };
  }
  return null;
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
    const deck = selectCombatTextDeck(state, reg);
    const killSpan = deck?.postCombatChoices?.spans.find(
      (s) =>
        s.command?.type === 'COMBAT_POST_CHOICE' &&
        s.command.decision === 'kill' &&
        Boolean(s.confirmSpec),
    );
    if (killSpan?.confirmSpec) return killSpan.confirmSpec;
    const npc = reg.getNpc(state.activeCombat.enemyId);
    if (npc) return buildKillConfirmSpec(state, npc);
  }

  if (command.type === 'CHOOSE_DIALOGUE' && state.activeDialogue) {
    const dlgVm = selectDialogueTextFrame(state, reg);
    const matchedChoice = dlgVm?.choices.find((ch) => ch.choiceId === command.choiceId);
    if (matchedChoice?.confirmSpec) return matchedChoice.confirmSpec;
  }

  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const blk = blocks[i];
    if (blk?.kind !== 'prompt_choices') continue;
    const cmdJson = JSON.stringify(command);
    for (const sp of blk.spans) {
      if (sp.confirmSpec && sp.command && JSON.stringify(sp.command) === cmdJson) {
        return sp.confirmSpec;
      }
    }
    break;
  }

  return null;
}

function extractLatestNoticeText(blocks: readonly TextBlock[], rejectReason?: string): string | null {
  if (rejectReason) return rejectReason;
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const b = blocks[i];
    if (b?.kind === 'system_notice' || b?.kind === 'narration') {
      const joined = b.spans.map((s) => s.text).join('').trim();
      if (joined.length > 0) return joined;
    }
  }
  return null;
}

function beatIntervalForSpeed(speed: UiPreferences['combatSpeed']): number {
  if (speed === 'fast') return 150;
  if (speed === 'instant') return 0;
  return 360;
}

export function createGameStore(
  adapter: PlatformAdapter = defaultPlatformAdapter,
  registry: ContentRegistry = loadAnpingDemoRegistry(),
) {
  let beatTimer: ReturnType<typeof setTimeout> | null = null;
  let playbackQueue: PlaybackStepItem[] = [];
  let batchTimer: ReturnType<typeof setInterval> | null = null;
  let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let prefsDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let bootPromise: Promise<void> | null = null;
  let uniqueBlockCounter = 0;
  let confirmRequestSeq = 0;

  const stampUniqueBlockIds = (rawBlocks: readonly TextBlock[]): TextBlock[] =>
    rawBlocks.map((b) => {
      uniqueBlockCounter += 1;
      return {
        ...b,
        id: `${b.id}_u${uniqueBlockCounter}`,
      };
    });

  const clearBeatTimer = () => {
    if (beatTimer !== null) {
      clearTimeout(beatTimer);
      beatTimer = null;
    }
  };

  const clearBatchTimer = () => {
    if (batchTimer !== null) {
      clearInterval(batchTimer);
      batchTimer = null;
    }
  };

  const store = createStore<GameStoreState>((set, get) => {
    const refreshSlotsQuietly = async () => {
      try {
        const summaries = await adapter.listSlots(registry);
        set({ slotSummaries: summaries });
      } catch {
        // Keep last slot summaries if IndexedDB unavailable
      }
    };

    const persistAutoSave = (stateToSave: GameState, debounced = false) => {
      if (saveDebounceTimer !== null) {
        clearTimeout(saveDebounceTimer);
        saveDebounceTimer = null;
      }
      const runSave = () => {
        void adapter
          .saveSlot('auto', stateToSave, { contentHash: registry.contentHash })
          .then(() => refreshSlotsQuietly())
          .catch(() => {
            // Silent guard for restricted storage environments
          });
      };
      if (debounced) {
        saveDebounceTimer = setTimeout(runSave, 300);
      } else {
        runSave();
      }
    };

    const applyPlaybackItem = (item: PlaybackStepItem) => {
      const cur = get();
      if (item.kind === 'insert_full' && item.block) {
        set({
          blocks: mergeIncomingBlocks(cur.blocks, [item.block], cur.isReviewing),
        });
      } else if (item.kind === 'insert_beat' && item.block) {
        const nextProgress = {
          ...cur.beatProgress,
          [item.blockId]: item.beatCount ?? 1,
        };
        set({
          blocks: mergeIncomingBlocks(cur.blocks, [item.block], cur.isReviewing),
          beatProgress: nextProgress,
          ...(item.applyFrame !== undefined ? { presentedFrame: item.applyFrame } : {}),
        });
      } else if (item.kind === 'advance_beat') {
        const nextProgress = {
          ...cur.beatProgress,
          [item.blockId]: item.beatCount ?? 1,
        };
        set({
          beatProgress: nextProgress,
          ...(item.applyFrame !== undefined ? { presentedFrame: item.applyFrame } : {}),
        });
      }
    };

    const finishBeatPlayback = () => {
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
      const delay = beatIntervalForSpeed(get().prefs.combatSpeed);
      beatTimer = setTimeout(() => {
        const nextItem = playbackQueue.shift();
        if (nextItem) {
          applyPlaybackItem(nextItem);
        }
        if (playbackQueue.length === 0) {
          finishBeatPlayback();
        } else {
          scheduleNextBeat();
        }
      }, delay);
    };

    const flushPlaybackQueueSynchronously = () => {
      clearBeatTimer();
      if (playbackQueue.length === 0 && !get().isPlayingBeats) return;
      while (playbackQueue.length > 0) {
        const item = playbackQueue.shift();
        if (item) {
          applyPlaybackItem(item);
        }
      }
      finishBeatPlayback();
    };

    const enterPlayingWithState = (
      baseState: GameState,
      extraBlocks: TextBlock[] = [],
      nowUnixMs?: number,
    ) => {
      clearBatchTimer();
      flushPlaybackQueueSynchronously();

      let workingState = baseState;
      const initialBlocks: TextBlock[] = [];

      if (workingState.offlineSession) {
        const offRes = resolveOfflineSession(
          workingState,
          nowUnixMs ?? Date.now(),
          registry,
        );
        workingState = offRes.nextState;
        initialBlocks.push(offRes.noticeBlock);
      }

      if (workingState.activeCombat !== null) {
        initialBlocks.push(...extraBlocks);
        const enemyNpc = registry.getNpc(workingState.activeCombat.enemyId);
        const enemyName = enemyNpc?.name ?? workingState.activeCombat.enemyId;

        if (workingState.activeCombat.phase === 'post_combat_choice') {
          initialBlocks.push({
            id: `restore_combat_post_${workingState.eventSeq}`,
            seq: workingState.eventSeq,
            kind: 'system_notice',
            spans: [
              {
                kind: 'plain',
                text: `展卷续接战局：${enemyName}已败落倒地，请定夺其生死。`,
              },
            ],
          });
          const postChoiceBlock = enemyNpc
            ? buildPostCombatChoiceBlock(workingState, enemyNpc)
            : selectCombatTextDeck(workingState, registry)?.postCombatChoices;
          if (postChoiceBlock) {
            initialBlocks.push(postChoiceBlock);
          }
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
      } else {
        const sceneVm = selectSceneTextView(workingState, registry, { forceFull: true });
        initialBlocks.push(sceneVm.headerBlock);
        initialBlocks.push(...extraBlocks);

        if (workingState.activeDialogue !== null) {
          const dlgVm = selectDialogueTextFrame(workingState, registry);
          if (dlgVm) {
            initialBlocks.push(formatDialogueBlock(workingState, dlgVm));
            initialBlocks.push(formatDialogueChoicesBlock(workingState, dlgVm));
          }
        }
      }

      const stampedInitial = stampUniqueBlockIds(initialBlocks);

      set({
        screen: 'playing',
        committedState: workingState,
        blocks: stampedInitial.slice(-SOFT_BLOCK_CAP),
        isReviewing: false,
        activeOverlay: null,
        quickDrawer: null,
        activeBatch: null,
        presentedFrame: null,
        presentedCombatMeta: null,
        beatProgress: {},
        isPlayingBeats: false,
        externalConfirmRequest: null,
        overlayFeedback: null,
      });

      persistAutoSave(workingState, false);
    };

    return {
      registry,
      adapter,
      booted: false,
      screen: 'create',
      committedState: null,
      blocks: [],
      isReviewing: false,
      activeOverlay: null,
      quickDrawer: null,
      batchGranularity: 'until_stop',
      activeBatch: null,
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
          const [loadedPrefs, summaries] = await Promise.all([
            adapter.loadPreferences(),
            adapter.listSlots(registry),
          ]);
          set({
            booted: true,
            prefs: loadedPrefs,
            slotSummaries: summaries,
          });
        })();
        try {
          await bootPromise;
        } finally {
          bootPromise = null;
        }
      },

      async startNewGame(options: CreateGameOptions) {
        const freshState = createNewGame(options, registry);
        const introNotice: TextBlock = {
          id: 'intro_notice_0',
          seq: 0,
          kind: 'system_notice',
          spans: [
            {
              kind: 'plain',
              text: '初入安平古镇。文中划线景物可轻触细察。',
            },
          ],
        };
        enterPlayingWithState(freshState, [introNotice]);
      },

      returnToCreateScreen() {
        clearBatchTimer();
        flushPlaybackQueueSynchronously();
        set({
          screen: 'create',
          activeOverlay: null,
          quickDrawer: null,
          activeBatch: null,
          externalConfirmRequest: null,
          overlayFeedback: null,
        });
      },

      dispatchCommand(command: GameCommand, options?: { debounceSave?: boolean }) {
        const cur = get();
        if (!cur.committedState) return;

        if (cur.activeBatch) {
          clearBatchTimer();
          set({ activeBatch: null });
        }

        flushPlaybackQueueSynchronously();

        const prevState = get().committedState;
        if (!prevState) return;

        const preCombatFrame = capturePreCombatFrame(prevState, command, registry);
        const preCombatMeta = captureCombatMeta(prevState, command);
        const res = step(prevState, command, registry);
        const nextState = res.nextState;
        const stepBlocks = stampUniqueBlockIds(res.textBlocks);

        let nextDrawer = get().quickDrawer;
        let nextOverlay = get().activeOverlay;

        if (command.type === 'INTERACT_NPC' && res.accepted) {
          nextDrawer = { kind: 'npc', npcId: command.npcId };
          nextOverlay = null;
        } else if (
          command.type === 'MOVE' ||
          command.type === 'GO_BACK' ||
          command.type === 'TELEPORT' ||
          command.type === 'TALK_NPC' ||
          command.type === 'START_COMBAT'
        ) {
          nextDrawer = null;
          if (
            command.type === 'TALK_NPC' ||
            command.type === 'START_COMBAT' ||
            command.type === 'MOVE' ||
            command.type === 'GO_BACK'
          ) {
            nextOverlay = null;
          }
        } else if (
          command.type === 'COMBAT_SPECIAL' ||
          command.type === 'COMBAT_USE_ITEM' ||
          command.type === 'COMBAT_SWITCH_SKILL' ||
          command.type === 'COMBAT_POST_CHOICE'
        ) {
          nextDrawer = null;
        }

        if (nextState.activeDialogue !== null) {
          nextDrawer = null;
          nextOverlay = null;
        }

        const nextOverlayFeedback =
          nextOverlay !== null
            ? extractLatestNoticeText(res.textBlocks, res.rejectReason)
            : null;

        const speed = get().prefs.combatSpeed;
        const shouldAnimateBeats =
          speed !== 'instant' &&
          stepBlocks.some((b) => Array.isArray(b.beats) && b.beats.length > 1);

        const isDebouncedCmd =
          options?.debounceSave === true ||
          command.type === 'SET_FP_PLUS' ||
          command.type === 'SET_MP_PLUS' ||
          command.type === 'SET_CONFIG';

        if (!shouldAnimateBeats) {
          set((s) => ({
            committedState: nextState,
            blocks: mergeIncomingBlocks(s.blocks, stepBlocks, s.isReviewing),
            quickDrawer: nextDrawer,
            activeOverlay: nextOverlay,
            presentedFrame: null,
            presentedCombatMeta: null,
            beatProgress: {},
            isPlayingBeats: false,
            externalConfirmRequest: null,
            ...(nextOverlay !== null ? { overlayFeedback: nextOverlayFeedback } : { overlayFeedback: null }),
          }));
          persistAutoSave(nextState, isDebouncedCmd);
          return;
        }

        const queue: PlaybackStepItem[] = [];
        for (const block of stepBlocks) {
          if (block.beats && block.beats.length > 0) {
            block.beats.forEach((beat, idx) => {
              const applyFrame = beat.applyFrameAtBeat ? (block.frameSnapshot ?? null) : undefined;
              if (idx === 0) {
                queue.push({
                  kind: 'insert_beat',
                  block,
                  blockId: block.id,
                  beatCount: 1,
                  ...(applyFrame !== undefined ? { applyFrame } : {}),
                });
              } else {
                queue.push({
                  kind: 'advance_beat',
                  blockId: block.id,
                  beatCount: idx + 1,
                  ...(applyFrame !== undefined ? { applyFrame } : {}),
                });
              }
            });
          } else {
            queue.push({
              kind: 'insert_full',
              block,
              blockId: block.id,
            });
          }
        }

        playbackQueue = queue;
        set({
          committedState: nextState,
          quickDrawer: nextDrawer,
          activeOverlay: nextOverlay,
          presentedFrame: preCombatFrame,
          presentedCombatMeta: preCombatMeta,
          beatProgress: {},
          isPlayingBeats: true,
          externalConfirmRequest: null,
          overlayFeedback: null,
        });

        const first = playbackQueue.shift();
        if (first) {
          applyPlaybackItem(first);
        }

        if (playbackQueue.length === 0) {
          finishBeatPlayback();
        } else {
          scheduleNextBeat();
        }

        persistAutoSave(nextState, isDebouncedCmd);
      },

      submitTextCommand(rawInput: string) {
        const cur = get();
        if (!cur.committedState) {
          return { ok: false, error: '尚未进入江湖。' };
        }
        const parsed = parseTextCommand(rawInput, cur.committedState, registry);
        if (!parsed.ok) {
          const warnBlock: TextBlock = {
            id: `cmd_err_${Date.now()}`,
            seq: cur.committedState.eventSeq,
            kind: 'system_notice',
            spans: [{ kind: 'warning', text: `· ${parsed.error}` }],
          };
          set((s) => ({
            blocks: mergeIncomingBlocks(s.blocks, stampUniqueBlockIds([warnBlock]), s.isReviewing),
          }));
          return { ok: false, error: parsed.error };
        }

        // High-risk confirmSpec gate: NEVER let short-command input bypass TwoStepConfirmPrompt!
        const requiredSpec = findRequiredConfirmSpec(
          cur.committedState,
          cur.blocks,
          parsed.command,
          registry,
        );
        if (requiredSpec) {
          confirmRequestSeq += 1;
          const gateNotice: TextBlock = {
            id: `cmd_confirm_gate_${confirmRequestSeq}`,
            seq: cur.committedState.eventSeq,
            kind: 'system_notice',
            spans: [
              {
                kind: 'warning',
                text: `· ［生死决断］${requiredSpec.warningText}（请于确认框静候片刻后点选确认或取消，不可跳过二次确认）`,
              },
            ],
          };
          set((s) => ({
            blocks: mergeIncomingBlocks(s.blocks, stampUniqueBlockIds([gateNotice]), s.isReviewing),
            externalConfirmRequest: {
              seq: confirmRequestSeq,
              command: parsed.command,
              spec: requiredSpec,
            },
          }));
          return {
            ok: false,
            requiresConfirm: true,
            error: requiredSpec.warningText,
          };
        }

        cur.dispatchCommand(parsed.command);
        return { ok: true };
      },

      fastForwardBeats() {
        flushPlaybackQueueSynchronously();
      },

      setReviewing(reviewing: boolean) {
        set((s) => {
          if (s.isReviewing === reviewing) return s;
          const trimmedBlocks =
            !reviewing && s.blocks.length > SOFT_BLOCK_CAP
              ? s.blocks.slice(s.blocks.length - SOFT_BLOCK_CAP)
              : s.blocks;
          return {
            isReviewing: reviewing,
            blocks: trimmedBlocks,
          };
        });
      },

      setActiveOverlay(tab: OverlayTab | null) {
        set({ activeOverlay: tab, overlayFeedback: null });
      },

      toggleQuickDrawer(next: QuickDrawerState) {
        set((s) => {
          if (next === null || s.quickDrawer === null) {
            return { quickDrawer: next };
          }
          if (s.quickDrawer.kind === next.kind) {
            if (next.kind === 'npc' && s.quickDrawer.kind === 'npc') {
              return {
                quickDrawer: s.quickDrawer.npcId === next.npcId ? null : next,
              };
            }
            return { quickDrawer: null };
          }
          return { quickDrawer: next };
        });
      },

      setBatchGranularity(granularity: BatchGranularity) {
        set({ batchGranularity: granularity });
      },

      startLiveBatch(planWithoutGranularity: Omit<BatchPlan, 'granularity'>, label: string) {
        const cur = get();
        if (!cur.committedState) return;
        clearBatchTimer();
        flushPlaybackQueueSynchronously();

        const granularity = cur.batchGranularity;
        const plan: BatchPlan = {
          ...planWithoutGranularity,
          granularity,
        };
        const stopPolicy: StopPolicy = {
          stopOnEncounter: true,
          stopOnBreakthrough: granularity === 'one_step',
        };

        if (granularity === 'single') {
          const singleRes = stepBatch(
            cur.committedState,
            { ...plan, maxSteps: 1 },
            stopPolicy,
            registry,
          );
          set((s) => ({
            committedState: singleRes.nextState,
            blocks: mergeIncomingBlocks(
              s.blocks,
              stampUniqueBlockIds(singleRes.textBlocks),
              s.isReviewing,
            ),
            activeBatch: null,
          }));
          persistAutoSave(singleRes.nextState, false);
          return;
        }

        const stepper = createBatchStepper(cur.committedState, plan, stopPolicy, registry);
        const firstTick = stepper.nextStep();
        set((s) => ({
          committedState: firstTick.nextState,
          blocks: mergeIncomingBlocks(
            s.blocks,
            stampUniqueBlockIds([firstTick.textBlock]),
            s.isReviewing,
          ),
          activeBatch: firstTick.done ? null : { kind: plan.kind, label },
        }));

        if (firstTick.done) {
          persistAutoSave(firstTick.nextState, false);
          return;
        }

        batchTimer = setInterval(() => {
          const tick = stepper.nextStep();
          set((s) => ({
            committedState: tick.nextState,
            blocks: mergeIncomingBlocks(
              s.blocks,
              stampUniqueBlockIds([tick.textBlock]),
              s.isReviewing,
            ),
            ...(tick.done ? { activeBatch: null } : {}),
          }));
          if (tick.done) {
            clearBatchTimer();
            persistAutoSave(tick.nextState, false);
          }
        }, 260);
      },

      runInstantBatch(planWithoutGranularity: Omit<BatchPlan, 'granularity'>) {
        const cur = get();
        if (!cur.committedState) return;
        clearBatchTimer();
        flushPlaybackQueueSynchronously();

        const plan: BatchPlan = {
          ...planWithoutGranularity,
          granularity: cur.batchGranularity,
        };
        const stopPolicy: StopPolicy = {
          stopOnEncounter: true,
          stopOnBreakthrough: cur.batchGranularity === 'one_step',
        };
        const res = stepBatch(cur.committedState, plan, stopPolicy, registry);
        const lastBlock = res.textBlocks[res.textBlocks.length - 1];
        set((s) => ({
          committedState: res.nextState,
          blocks: lastBlock
            ? mergeIncomingBlocks(s.blocks, stampUniqueBlockIds([lastBlock]), s.isReviewing)
            : s.blocks,
          activeBatch: null,
        }));
        persistAutoSave(res.nextState, false);
      },

      stopLiveBatch() {
        const cur = get();
        if (!cur.activeBatch) return;
        clearBatchTimer();
        const latestState = cur.committedState;
        const stopNotice: TextBlock = {
          id: `batch_stop_${Date.now()}`,
          seq: latestState?.eventSeq ?? 0,
          kind: 'system_notice',
          spans: [{ kind: 'plain', text: '· 你缓缓吐出一口浊气，收功停下。' }],
        };
        set((s) => ({
          activeBatch: null,
          blocks: mergeIncomingBlocks(s.blocks, stampUniqueBlockIds([stopNotice]), s.isReviewing),
        }));
        if (latestState) {
          persistAutoSave(latestState, false);
        }
      },

      resolveOfflineNow(nowUnixMs?: number) {
        const cur = get();
        if (!cur.committedState) return;
        const res = resolveOfflineSession(
          cur.committedState,
          nowUnixMs ?? Date.now(),
          registry,
        );
        set((s) => ({
          committedState: res.nextState,
          blocks: mergeIncomingBlocks(
            s.blocks,
            stampUniqueBlockIds([res.noticeBlock]),
            s.isReviewing,
          ),
          ...(s.activeOverlay !== null ? { overlayFeedback: res.summaryText } : {}),
        }));
        persistAutoSave(res.nextState, false);
      },

      updatePreferences(patch: Partial<UiPreferences>, options?: { debounceSave?: boolean }) {
        const nextPrefs: UiPreferences = {
          ...get().prefs,
          ...patch,
        };
        set({ prefs: nextPrefs });

        if (prefsDebounceTimer !== null) {
          clearTimeout(prefsDebounceTimer);
          prefsDebounceTimer = null;
        }
        const runPersist = () => {
          void adapter.savePreferences(nextPrefs).catch(() => {
            // Ignore write errors in ephemeral browser environments
          });
        };
        if (options?.debounceSave) {
          prefsDebounceTimer = setTimeout(runPersist, 300);
        } else {
          runPersist();
        }
      },

      async saveToManualSlot(slotId: SaveSlotId) {
        const st = get().committedState;
        if (!st) {
          return { ok: false, message: '当前尚无进行中的江湖履历。' };
        }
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

        const extra: TextBlock[] = [];
        if (loaded.recoveredFromBackup && loaded.warningMessage) {
          extra.push({
            id: `recover_bak_${Date.now()}`,
            seq: loaded.envelope.state.eventSeq,
            kind: 'system_notice',
            spans: [{ kind: 'warning', text: `· ${loaded.warningMessage}` }],
          });
        }
        enterPlayingWithState(loaded.envelope.state, extra, nowUnixMs);
        await refreshSlotsQuietly();
        const msg = loaded.recoveredFromBackup
          ? (loaded.warningMessage ?? '已从备份卷宗恢复。')
          : '已展卷重返江湖。';
        set({ noticeBanner: msg });
        return { ok: true, message: msg };
      },

      async importFromWxm1(rawCode: string) {
        const res = adapter.importWxm1Code(rawCode);
        if (!res.ok) {
          set({ noticeBanner: res.message });
          return { ok: false, message: res.message };
        }
        enterPlayingWithState(res.envelope.state, [
          {
            id: `wxm1_restore_${Date.now()}`,
            seq: res.envelope.state.eventSeq,
            kind: 'system_notice',
            spans: [{ kind: 'heal', text: '· 江湖密令核验无误，已还原侠客履历。' }],
          },
        ]);
        await refreshSlotsQuietly();
        const msg = '江湖密令恢复成功。';
        set({ noticeBanner: msg });
        return { ok: true, message: msg };
      },

      async importFromJson(rawJson: string) {
        const res = adapter.importJsonString(rawJson);
        if (!res.ok) {
          set({ noticeBanner: res.message });
          return { ok: false, message: res.message };
        }
        enterPlayingWithState(res.envelope.state, [
          {
            id: `json_restore_${Date.now()}`,
            seq: res.envelope.state.eventSeq,
            kind: 'system_notice',
            spans: [{ kind: 'heal', text: '· 卷宗 JSON 校验通过，已载入江湖履历。' }],
          },
        ]);
        await refreshSlotsQuietly();
        const msg = '卷宗文件导入成功。';
        set({ noticeBanner: msg });
        return { ok: true, message: msg };
      },

      exportCurrentWxm1() {
        const st = get().committedState;
        if (!st) return null;
        return adapter.exportWxm1Code(st, registry.contentHash);
      },

      exportCurrentJson(slotId = 'exported') {
        const st = get().committedState;
        if (!st) return null;
        return adapter.exportJsonString(st, slotId, registry.contentHash);
      },

      clearNoticeBanner() {
        set({ noticeBanner: null });
      },

      disposeTimers() {
        clearBeatTimer();
        clearBatchTimer();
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
