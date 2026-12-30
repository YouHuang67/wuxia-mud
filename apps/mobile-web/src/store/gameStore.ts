import type { ContentRegistry } from '@wuxia/content-schema';
import {
  IDLE_DENOMINATOR,
  chooseBestCombatDecision,
  clampInt,
  computeIdleRates,
  computeIdleTick,
  computeInjuryTierIndex,
  createNewGame,
  formatCustomWeaponDisplayName,
  formatDialogueBlock,
  formatDialogueChoicesBlock,
  parseTextCommand,
  reconcileStateWithRegistry,
  resolveCombatNpc,
  resolveLegacyOfflineSessionSec,
  selectCombatTextDeck,
  selectDialogueTextFrame,
  selectEndingSummary,
  selectInventoryTextList,
  selectNpcTextSheet,
  selectSceneTextView,
  step,
  stepBatch,
  type BatchGranularity,
  type BatchPlan,
  type CombatFrameSnapshot,
  type CombatStatusEntry,
  type ConfirmSpec,
  type CreateGameOptions,
  type EndingSummaryVM,
  type GameCommand,
  type GameState,
  type IdleRateSnapshot,
  type IdleRateTuple,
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

export const MAX_ROOM_FEEDBACK_BLOCKS = 3;
export const MAX_COMBAT_REPLAYS = 3;
export const MAX_REPLAY_ROUNDS = 200;
export const AUTO_IDLE_META_STORAGE_KEY = 'wuxia_auto_meta_v1';
const SEVERE_ROLLBACK_MS = 300_000;
const DEFAULT_REAL_AGE_YEAR_SEC = 6048;

const FORCE_FLUSH_COMMANDS = new Set<GameCommand['type']>([
  'EQUIP_SKILL',
  'LEARN_SKILL',
  'PRACTICE_SKILL',
  'STUDY_POT_SKILL',
  'STUDY_MANUAL',
  'AUTO_EQUIP_BEST',
  'CLAIM_BOUNTY',
  'FORGE_CUSTOM_WEAPON',
  'REFORGE_CUSTOM_WEAPON',
  'RESOLVE_REFORGE',
  'START_COMBAT',
  'TALK_NPC',
]);

const MANUAL_COMBAT_COMMANDS = new Set<GameCommand['type']>([
  'COMBAT_ATTACK',
  'COMBAT_SPECIAL',
  'COMBAT_INHALE',
  'COMBAT_FLEE',
  'COMBAT_USE_ITEM',
  'COMBAT_SWITCH_SKILL',
  'COMBAT_POST_CHOICE',
]);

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

export interface IdlePotDeltaFlash {
  readonly amount: number;
  readonly seq: number;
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
  activeEnding: EndingSummaryVM | null;
  quickDrawer: QuickDrawerState;
  batchGranularity: BatchGranularity;
  presentedFrame: CombatFrameSnapshot | null;
  presentedCombatMeta: PresentedCombatMeta | null;
  beatProgress: Record<string, number>;
  isPlayingBeats: boolean;
  autoCombatActive: boolean;
  autoCombatNotice: string | null;
  lastIdlePotDelta: IdlePotDeltaFlash | null;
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
  clearExternalConfirm(): void;
  settleIdleNow(nowUnixMs?: number): void;
  resolveOfflineNow(nowUnixMs?: number): void;
  getPendingIdlePot(nowUnixMs?: number): number;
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

export function formatIdleRateSummary(
  rates: IdleRateSnapshot,
  offlineCapSec: number,
  advancesAge = false,
): string {
  const capTag = offlineCapSec > 0 ? `${Math.floor(offlineCapSec / 3600)}时封顶` : '离线不限时';
  const ageTag = advancesAge ? ' · 随真实时间增岁，高境驻颜' : '';
  if (rates.hasActiveSectForce && rates.activeForceName) {
    return `挂机收益：约 +${rates.potPerHour} 潜能/时（${rates.activeForceName} +${rates.bonusPct}% · ${capTag}${ageTag}）`;
  }
  return `挂机收益：约 +${rates.potPerHour} 潜能/时（装配门派内功可提速 · ${capTag}${ageTag}）`;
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

function formatCombatStatusLabelForPreFrame(st: CombatStatusEntry, enemyName: string): string {
  const prefix = st.side === 'player' ? '自身' : enemyName;
  const r = st.remainingRounds;
  switch (st.kind) {
    case 'disarm':
      return `${prefix}缴械(${r}合)`;
    case 'phantom_dodge':
      return `${prefix}残影(${r}合)`;
    case 'poison':
      return `${prefix}中毒(${r}合)`;
    case 'atk':
      return `${prefix}${st.delta >= 0 ? '加攻' : '降攻'}(${r}合)`;
    case 'pdef':
      return `${prefix}${st.delta >= 0 ? '护体' : '破防'}(${r}合)`;
    case 'hit':
      return `${prefix}${st.delta >= 0 ? '凝神' : '目眩'}(${r}合)`;
    case 'eva':
      return `${prefix}${st.delta >= 0 ? '身法' : '迟缓'}(${r}合)`;
    case 'str':
      return `${prefix}${st.delta >= 0 ? '增力' : '乏力'}(${r}合)`;
    case 'agi':
      return `${prefix}${st.delta >= 0 ? '疾行' : '滞步'}(${r}合)`;
  }
}

function buildPreCombatForNpc(
  prevState: GameState,
  enemyId: string,
  mode: 'spar' | 'duel',
  reg: ContentRegistry,
): { frame: CombatFrameSnapshot | null; meta: PresentedCombatMeta } {
  const cs = resolveCombatNpc(prevState, enemyId, reg)?.combat_stats;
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
    const enemyName = resolveCombatNpc(prevState, c.enemyId, reg)?.name ?? c.enemyId;
    const labels: string[] = [];
    if (c.playerStunRounds > 0) labels.push(`自身定身(${c.playerStunRounds}合)`);
    if (c.enemyStunRounds > 0) labels.push(`${enemyName}定身(${c.enemyStunRounds}合)`);
    if (c.activeStatuses) {
      for (const st of c.activeStatuses) {
        if (st.remainingRounds > 0) {
          labels.push(formatCombatStatusLabelForPreFrame(st, enemyName));
        }
      }
    }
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

const WEAPON_TYPE_CN_LABELS: Record<'sword' | 'blade' | 'staff' | 'whip', string> = {
  sword: '剑',
  blade: '刀',
  staff: '棍杖',
  whip: '鞭',
};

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
  // [W1D-E1-01] Guard all 4 high-risk exploration commands entered via submitTextCommand
  if (command.type === 'START_COMBAT' && command.mode === 'duel') {
    const duelAction = selectNpcTextSheet(state, command.npcId, reg)?.actions.find(
      (a) => a.command.type === 'START_COMBAT' && a.command.mode === 'duel' && a.confirmSpec,
    );
    if (duelAction?.confirmSpec) return duelAction.confirmSpec;
  }
  if (command.type === 'STUDY_MANUAL') {
    const invItem = selectInventoryTextList(state, reg).items.find(
      (it) => it.itemId === command.itemId,
    );
    const manuals = invItem?.manualActions ?? [];
    const targetManual = command.skillId
      ? manuals.find((m) => m.skillId === command.skillId)
      : manuals.length === 1
        ? manuals[0]
        : undefined;
    if (targetManual && targetManual.canStudy && targetManual.willJoinFreePractitioner) {
      return {
        warningText: `尚未拜师即研读《${targetManual.skillName}》，将自立为「逍遥散人」（此后无法再拜入六大门派；若想拜六派请先拜师再读），确认研读？`,
        cancelLabel: '暂不研读',
        confirmLabel: '确认研读',
        cooldownMs: 400,
      };
    }
  }
  if (command.type === 'ABANDON_BOUNTY' && state.activeBounty) {
    const completedWarn =
      state.activeBounty.status === 'completed'
        ? '已击败待领赏，放弃将失去本次赏格！'
        : '无惩罚，可随时重新接榜';
    return {
      warningText: `确认放弃对【${state.activeBounty.targetName}】的悬赏？（${completedWarn}）`,
      cancelLabel: '继续追缉',
      confirmLabel: '确认放弃',
      cooldownMs: 400,
    };
  }
  if (command.type === 'REFORGE_CUSTOM_WEAPON') {
    const forgeVm = selectNpcTextSheet(state, command.npcId, reg)?.forge;
    if (forgeVm?.canReforge && forgeVm.currentWeapon) {
      const curW = forgeVm.currentWeapon;
      const targetType = command.weaponType ?? curW.weaponType;
      const oldLabel = WEAPON_TYPE_CN_LABELS[curW.weaponType];
      const newLabel = WEAPON_TYPE_CN_LABELS[targetType];
      const typeNote =
        targetType !== curW.weaponType
          ? `注意：本次将从「${oldLabel}」跨兵种改铸为「${newLabel}」！`
          : `目标兵种：「${newLabel}」（沿用原兵种）。`;
      return {
        warningText: `${typeNote}本次重铸需花费 ${forgeVm.reforgeGoldCost} 两（原兵「${formatCustomWeaponDisplayName(curW)}」将在新兵出炉后由你亲自比对留旧或换新），确认开炉？`,
        cancelLabel: '暂不重铸',
        confirmLabel: '确认开炉',
        cooldownMs: 400,
      };
    }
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

export function createGameStore(adapter: PlatformAdapter, registry: ContentRegistry) {
  const tabId = `t${(++tabCounter).toString(36)}${(Date.now() % 1296).toString(36)}`;
  const metaStorageKey = adapter.metaStorageKey ?? AUTO_IDLE_META_STORAGE_KEY;

  let wallMeta: WallIdleMeta | null = null;
  let beatTimer: ReturnType<typeof setTimeout> | null = null;
  let playbackQueue: PlaybackStepItem[] = [];
  let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let prefsDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let autoCombatTimer: ReturnType<typeof setTimeout> | null = null;
  let potFlashTimer: ReturnType<typeof setTimeout> | null = null;
  let autoCombatRunToken = 0;
  let consecutiveFreeAutoTurns = 0;
  let bootPromise: Promise<void> | null = null;
  let uniqueBlockCounter = 0;
  let confirmRequestSeq = 0;
  let battleSeq = 0;
  let potFlashSeq = 0;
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

  const clearAutoCombatTimer = () => {
    if (autoCombatTimer !== null) {
      clearTimeout(autoCombatTimer);
      autoCombatTimer = null;
    }
  };

  const clearPotFlashTimer = () => {
    if (potFlashTimer !== null) {
      clearTimeout(potFlashTimer);
      potFlashTimer = null;
    }
  };

  const makeRoundHeader = (round: number, seq: number, note?: string): TextBlock => ({
    id: `round_hdr_${round}_u${++uniqueBlockCounter}`,
    seq,
    kind: 'system_notice',
    spans: [{ kind: 'emphasis', text: note ? `── 第 ${round} 合（${note}） ──` : `── 第 ${round} 合 ──` }],
  });

  const store = createStore<GameStoreState>((set, get) => {
    const flashIdlePotDelta = (amount: number) => {
      if (amount <= 0) return;
      clearPotFlashTimer();
      const seq = ++potFlashSeq;
      set({ lastIdlePotDelta: { amount, seq } });
      potFlashTimer = setTimeout(() => {
        potFlashTimer = null;
        if (get().lastIdlePotDelta?.seq === seq) {
          set({ lastIdlePotDelta: null });
        }
      }, 2200);
    };

    const stopAutoCombatInternal = (reason?: string, appendNoticeBlock = false) => {
      autoCombatRunToken += 1;
      consecutiveFreeAutoTurns = 0;
      clearAutoCombatTimer();
      const cur = get();
      if (!cur.autoCombatActive && !reason) return;
      let nextBlocks = cur.blocks;
      if (appendNoticeBlock && reason && cur.committedState?.activeCombat) {
        const noticeBlock = stampIds([
          {
            id: `auto_pause_${cur.committedState.eventSeq}`,
            seq: cur.committedState.eventSeq,
            kind: 'system_notice',
            replaceKey: COMBAT_INLINE_NOTICE_KEY,
            spans: [{ kind: 'warning', text: reason }],
          },
        ])[0]!;
        nextBlocks = upsertCombatBlock(cur.blocks, noticeBlock);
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
        stopAutoCombatInternal();
        set({ noticeBanner: '检测到其他页面已有更新进度，正在自动同步最新存档…' });
        void get().loadFromSlot('auto');
        return true;
      }
      return false;
    };

    /**
     * Pure-shell wall-clock continuous idle settlement implementing:
     * - ZHOUTIAN-CR-01B (combatEntryRates cap & allowVitalRecovery=false on combat exit)
     * - #399 Redline 2 (lossless ZHOUTIAN-CR-03: keep lastTickWallMs & carry unchanged on zero-gain micro-ticks;
     *   flush atomically on hasAnyGain || birthdayCrossed || >=60s || forceFlush before rate/cooldown actions)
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
        forceFlush?: boolean;
      } = {},
    ): {
      state: GameState;
      blocks: TextBlock[];
      settled: boolean;
      rollbackNotice: string | null;
      deltaPot: number;
    } => {
      const nowMs = Math.floor(nowMsRaw);
      const meta = ensureWallMeta(state, nowMs);

      if (state.activeCombat !== null) {
        return { state, blocks: [], settled: false, rollbackNotice: null, deltaPot: 0 };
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
        setWallMeta({
          eventSeq: res.nextState.eventSeq,
          lastTickWallMs: nowMs,
          maxSeenWallMs: Math.max(meta.maxSeenWallMs, nowMs),
          carry: nextCarry,
          tabId,
        });
        return {
          state: res.nextState,
          blocks: stampIds(res.textBlocks),
          settled: true,
          rollbackNotice: null,
          deltaPot: ev?.deltaPot ?? 0,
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
          rollbackNotice: '检测到系统时间回调，本次挂机收益暂计 0。',
          deltaPot: 0,
        };
      }

      if (nowMs < meta.lastTickWallMs || nowMs < meta.maxSeenWallMs) {
        dropCombatEntryIf(meta);
        return { state, blocks: [], settled: false, rollbackNotice: null, deltaPot: 0 };
      }

      const rawSec = Math.floor((nowMs - meta.lastTickWallMs) / 1000);
      if (rawSec <= 0) {
        dropCombatEntryIf(meta, Math.max(meta.maxSeenWallMs, nowMs));
        return { state, blocks: [], settled: false, rollbackNotice: null, deltaPot: 0 };
      }

      const tick = computeIdleTick(state, registry, rawSec, meta.carry, opts.maxRates);
      const ageYearSec = Math.max(
        1,
        registry.balance.clock.real_age_year_sec ?? DEFAULT_REAL_AGE_YEAR_SEC,
      );
      const prevAgeProg =
        typeof state.player.ageProgressSec === 'number' && Number.isFinite(state.player.ageProgressSec)
          ? Math.max(0, Math.floor(state.player.ageProgressSec))
          : 0;
      const birthdayCrossed =
        registry.balance.clock.offline_advances_age && prevAgeProg + tick.cappedSec >= ageYearSec;

      // #399 Redline 2: Zero-gain micro-tick keeps lastTickWallMs & carry intact (0 step, 0 IDB, 0 swallowed age/virtualTime!)
      if (!opts.forceFlush && !tick.hasAnyGain && !birthdayCrossed && rawSec < 60) {
        dropCombatEntryIf(meta, Math.max(meta.maxSeenWallMs, nowMs));
        return { state, blocks: [], settled: false, rollbackNotice: null, deltaPot: 0 };
      }

      const nextLastTickWallMs = tick.reachedCap ? nowMs : meta.lastTickWallMs + rawSec * 1000;
      const nextMaxSeenWallMs = Math.max(meta.maxSeenWallMs, nowMs);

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
        deltaPot: ev?.deltaPot ?? tick.deltaPot,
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
        stopAutoCombatInternal();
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
      stopAutoCombatInternal();
      flushPlaybackQueueSynchronously();
      clearPotFlashTimer();
      activeStageRound = null;
      playerFirstPendingNote = false;
      pendingPostCombatStage = null;

      const nowMs = Math.floor(options.nowUnixMs ?? Date.now());
      // [ENG-V020-04] Always reconcile loaded/imported save against active ContentRegistry
      let workingState =
        options.source === 'new_game'
          ? baseState
          : reconcileStateWithRegistry(baseState, registry);
      const initialBlocks: TextBlock[] = [];
      const idleBlocks: TextBlock[] = [];
      let rollbackNotice: string | null = null;
      let settledDeltaPot = 0;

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
          settledDeltaPot = res.deltaPot;
        }
      } else {
        // new_game / manual_slot / external_import: hard reset carry & anchor to nowMs!
        resetWallMeta(workingState, nowMs);
        if (workingState.offlineSession !== null && workingState.activeCombat === null) {
          const res = settleWallIdleOnState(workingState, nowMs, {});
          workingState = res.state;
          idleBlocks.push(...res.blocks);
          settledDeltaPot = res.deltaPot;
        }
      }

      if (workingState.activeCombat !== null) {
        initialBlocks.push(...idleBlocks, ...extraBlocks);
        const enemyName =
          resolveCombatNpc(workingState, workingState.activeCombat.enemyId, registry)?.name ??
          workingState.activeCombat.enemyId;
        if (workingState.activeCombat.phase === 'post_combat_choice') {
          initialBlocks.push({
            id: `restore_combat_post_${workingState.eventSeq}`,
            seq: workingState.eventSeq,
            kind: 'system_notice',
            spans: [{ kind: 'plain', text: `继续上次战斗：${enemyName}已倒地落败，请选择饶命或击杀。` }],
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
                text: `继续上次战斗：正与${enemyName}交锋（第 ${workingState.activeCombat.round} 合）。`,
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
        activeEnding: null,
        quickDrawer: null,
        presentedFrame: null,
        presentedCombatMeta: null,
        beatProgress: {},
        isPlayingBeats: false,
        autoCombatActive: false,
        autoCombatNotice: null,
        lastIdlePotDelta: null,
        externalConfirmRequest: null,
        overlayFeedback: null,
        ...(rollbackNotice ? { noticeBanner: rollbackNotice } : {}),
      });
      if (settledDeltaPot > 0) flashIdlePotDelta(settledDeltaPot);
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
      activeEnding: null,
      quickDrawer: null,
      batchGranularity: 'until_stop',
      presentedFrame: null,
      presentedCombatMeta: null,
      beatProgress: {},
      isPlayingBeats: false,
      autoCombatActive: false,
      autoCombatNotice: null,
      lastIdlePotDelta: null,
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
              spans: [
                {
                  kind: 'plain',
                  text: '初到安平镇。点文中带下划线的景物可查看，点下方人物交谈或学武，按东西南北方向直接走动。',
                },
              ],
            },
          ],
          { source: 'new_game' },
        );
      },

      returnToCreateScreen() {
        stopAutoCombatInternal();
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

        // Pre-command idle settlement (#399 Redline 2 + #430 TALK_NPC cooldown flush)
        if (
          command.type !== 'RESOLVE_IDLE' &&
          prevState.activeCombat === null &&
          prevState.activeDialogue === null
        ) {
          const preIdle = settleWallIdleOnState(prevState, nowMs, {
            forceFlush: FORCE_FLUSH_COMMANDS.has(command.type),
          });
          prevState = preIdle.state;
          autoIdleBlocks = preIdle.blocks;
          rollbackNotice = preIdle.rollbackNotice;
          if (preIdle.deltaPot > 0) flashIdlePotDelta(preIdle.deltaPot);
        }

        const wasInCombat = prevState.activeCombat !== null;
        const wasInDialogue = prevState.activeDialogue !== null;
        const { frame: preFrame, meta: preMeta } = capturePreCombatContext(prevState, command, registry);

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
        } else if (
          command.type === 'MOVE' ||
          command.type === 'GO_BACK' ||
          command.type === 'TELEPORT' ||
          command.type === 'FLY_TO_ANCHOR' ||
          command.type === 'TALK_NPC' ||
          command.type === 'START_COMBAT'
        ) {
          drawer = null;
          if (command.type !== 'TELEPORT' && (command.type !== 'FLY_TO_ANCHOR' || res.accepted)) {
            overlay = null;
          }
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
              const txt = b.spans.map((s) => s.text).join('').trim();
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
          stopAutoCombatInternal();
          // ZHOUTIAN-CR-01B: Capture integer combatEntryRates at battle entry
          if (isNowInCombat) {
            const baseM = ensureWallMeta(prevState, nowMs);
            setWallMeta({
              ...baseM,
              eventSeq: nextState.eventSeq,
              combatEntryRates: getRatesTuple(prevState, registry),
              tabId,
            });
          }

          const newId = `battle_${++battleSeq}`;
          const enemyId = startedEv?.enemyId ?? nextState.activeCombat?.enemyId ?? 'unknown';
          const enemyName =
            startedEv?.enemyName ?? resolveCombatNpc(nextState, enemyId, registry)?.name ?? enemyId;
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
                  enemyName: resolveCombatNpc(prevState, prevC.enemyId, registry)?.name ?? prevC.enemyId,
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

          if (nextState.activeCombat?.phase === 'post_combat_choice') {
            stopAutoCombatInternal();
          }

          if (!isNowInCombat) {
            stopAutoCombatInternal();
            // ZHOUTIAN-CR-01B: Deferred capped post-combat settlement (allowVitalRecovery: false)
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
            if (postIdle.deltaPot > 0) flashIdlePotDelta(postIdle.deltaPot);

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
          const postDlgIdle = settleWallIdleOnState(nextState, nowMs, { allowVitalRecovery: true });
          nextState = postDlgIdle.state;
          if (postDlgIdle.rollbackNotice) set({ noticeBanner: postDlgIdle.rollbackNotice });
          if (postDlgIdle.deltaPot > 0) flashIdlePotDelta(postDlgIdle.deltaPot);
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
          activeEnding: nextEnding,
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

        let stateForConfirm = cur.committedState;
        if (
          !stateForConfirm.activeCombat &&
          !stateForConfirm.activeDialogue &&
          FORCE_FLUSH_COMMANDS.has(parsed.command.type)
        ) {
          const preIdle = settleWallIdleOnState(stateForConfirm, Date.now(), { forceFlush: true });
          if (preIdle.settled) {
            stateForConfirm = preIdle.state;
            set((s) => ({
              committedState: stateForConfirm,
              blocks:
                preIdle.blocks.length > 0
                  ? applyExplorationStageBlocks(s.blocks, preIdle.blocks)
                  : s.blocks,
              ...(preIdle.rollbackNotice ? { noticeBanner: preIdle.rollbackNotice } : {}),
            }));
            if (preIdle.deltaPot > 0) flashIdlePotDelta(preIdle.deltaPot);
            persistAutoSave(stateForConfirm, false);
          }
        }

        const spec = findRequiredConfirmSpec(stateForConfirm, get().blocks, parsed.command, registry);
        if (spec) {
          const seq = ++confirmRequestSeq;
          const isLethal =
            parsed.command.type === 'START_COMBAT' ||
            (parsed.command.type === 'COMBAT_POST_CHOICE' && parsed.command.decision === 'kill');
          const gate = stampIds([
            {
              id: `cmd_confirm_gate_${seq}`,
              seq: stateForConfirm.eventSeq,
              kind: 'system_notice',
              spans: [
                {
                  kind: 'warning',
                  text: `· ［${isLethal ? '生死决断' : '操作确认'}］${spec.warningText}（请于确认框静候片刻后点选确认或取消，不可跳过二次确认）`,
                },
              ],
            },
          ]);
          set((s) => ({
            blocks:
              s.committedState?.activeCombat || s.committedState?.activeDialogue
                ? [...s.blocks, ...gate]
                : applyExplorationStageBlocks(s.blocks, gate),
            externalConfirmRequest: { seq, command: parsed.command, spec },
          }));
          return { ok: false, requiresConfirm: true, error: spec.warningText };
        }

        if (parsed.command.type === 'STUDY_MANUAL' && parsed.command.maxSteps === undefined) {
          cur.studyManualBatch(parsed.command.itemId, parsed.command.skillId);
          return { ok: true };
        }
        cur.dispatchCommand(parsed.command);
        return { ok: true };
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
        if (tab !== null) {
          get().settleIdleNow();
        }
        set({
          activeOverlay: tab,
          ...(tab !== null ? { quickDrawer: null } : {}),
          overlayFeedback: null,
        });
      },

      openReplay(battleId?: string) {
        stopAutoCombatInternal();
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

      openEndingSummary(endingId: string) {
        stopAutoCombatInternal();
        const st = get().committedState;
        if (!st) return;
        const summary = selectEndingSummary(st, endingId, registry);
        set({
          activeOverlay: 'ending',
          activeEnding: summary,
          quickDrawer: null,
          overlayFeedback: null,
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
          const preIdle = settleWallIdleOnState(workingState, Date.now(), { forceFlush: true });
          workingState = preIdle.state;
          incoming.push(...preIdle.blocks);
          if (preIdle.rollbackNotice) set({ noticeBanner: preIdle.rollbackNotice });
          if (preIdle.deltaPot > 0) flashIdlePotDelta(preIdle.deltaPot);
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

      studyManualBatch(itemId: string, skillId?: string, granularity?: BatchGranularity) {
        const cur = get();
        if (!cur.committedState || cur.committedState.activeCombat || cur.committedState.activeDialogue) {
          return;
        }
        flushPlaybackQueueSynchronously();
        if (abortIfStaleTab(cur.committedState)) return;

        const nowMs = Date.now();
        let workingState = cur.committedState;
        const incoming: TextBlock[] = [];
        const preIdle = settleWallIdleOnState(workingState, nowMs, { forceFlush: true });
        workingState = preIdle.state;
        incoming.push(...preIdle.blocks);
        if (preIdle.rollbackNotice) set({ noticeBanner: preIdle.rollbackNotice });
        if (preIdle.deltaPot > 0) flashIdlePotDelta(preIdle.deltaPot);

        const effectiveGranularity = granularity ?? cur.batchGranularity;
        const MAX_MANUAL_STEPS = 20_000;

        if (effectiveGranularity === 'until_stop') {
          const res = step(
            workingState,
            {
              type: 'STUDY_MANUAL',
              itemId,
              ...(skillId ? { skillId } : {}),
              maxSteps: MAX_MANUAL_STEPS,
            },
            registry,
          );
          workingState = res.nextState;
          const stepBlocks = stampIds(res.textBlocks);
          incoming.push(...stepBlocks);
          const feedback =
            res.rejectReason ??
            stepBlocks[stepBlocks.length - 1]?.spans.map((s) => s.text).join('').trim() ??
            null;
          const hdr = stampIds([selectSceneTextView(workingState, registry).headerBlock])[0]!;
          const nextBlocks = applyExplorationStageBlocks(get().blocks, incoming, hdr);
          const prevMeta = get().postCombatReplayMeta;
          set({
            committedState: workingState,
            blocks: nextBlocks,
            postCombatReplayMeta:
              prevMeta && nextBlocks.some((b) => b.id === prevMeta.afterBlockId) ? prevMeta : null,
            externalConfirmRequest: null,
            overlayFeedback: get().activeOverlay !== null ? feedback : null,
          });
          persistAutoSave(workingState, false);
          return;
        }

        // [W1D-E1-02] Exact +1 level tight loop for 'one_step' (or single tick for 'single')
        const itemDef = registry.getItem(itemId);
        const targetSkillId =
          skillId ?? (itemDef?.manual_skills?.length === 1 ? itemDef.manual_skills[0]?.skill_id : undefined);
        const startLv = targetSkillId ? (workingState.player.skills[targetSkillId]?.level ?? 0) : 0;
        const prevSectId = workingState.player.sectId;
        const prevRecentLogs = [...workingState.recentLogs];
        const stepLimit = effectiveGranularity === 'single' ? 1 : MAX_MANUAL_STEPS;

        let executed = 0;
        let lastReject: string | undefined;
        let lastBlock: TextBlock | undefined;
        for (let i = 0; i < stepLimit; i += 1) {
          const res = step(
            workingState,
            {
              type: 'STUDY_MANUAL',
              itemId,
              ...(targetSkillId ? { skillId: targetSkillId } : {}),
              maxSteps: 1,
            },
            registry,
          );
          if (!res.accepted) {
            lastReject = res.rejectReason;
            break;
          }
          workingState = res.nextState;
          executed += 1;
          lastBlock = res.textBlocks[res.textBlocks.length - 1];
          const curLv = targetSkillId ? (workingState.player.skills[targetSkillId]?.level ?? startLv) : startLv;
          if (curLv > startLv) {
            break;
          }
        }

        let feedback: string | null = null;
        if (executed === 0) {
          const reason = lastReject ?? '无法研读该秘籍。';
          feedback = reason;
          incoming.push(
            ...stampIds([
              {
                id: `study_rej_${workingState.eventSeq}`,
                seq: workingState.eventSeq,
                kind: 'system_notice',
                spans: [{ kind: 'warning', text: reason }],
              },
            ]),
          );
        } else {
          const endLv = targetSkillId ? (workingState.player.skills[targetSkillId]?.level ?? startLv) : startLv;
          const skillName = targetSkillId ? (registry.getSkill(targetSkillId)?.name ?? targetSkillId) : '武功';
          const joinedFreeSectNote =
            executed > 1 &&
            prevSectId !== workingState.player.sectId &&
            workingState.player.sectId === registry.naming.free_practitioner_sect_id
              ? `你借秘籍自悟武道，正式自立【${registry.getSectMeta(workingState.player.sectId)?.name ?? workingState.player.sectId}】！`
              : '';
          const summary =
            executed === 1 && lastBlock
              ? lastBlock.spans.map((s) => s.text).join('').trim()
              : endLv > startLv
                ? `${joinedFreeSectNote}研读【${itemDef?.name ?? itemId}】${executed} 次：【${skillName}】升至第 ${endLv} 级（+${endLv - startLv} 级）。`
                : `${joinedFreeSectNote}研读【${itemDef?.name ?? itemId}】${executed} 次：【${skillName}】当前第 ${endLv} 级${lastReject ? `（随后停止：${lastReject}）` : ''}。`;
          if (executed > 1) {
            workingState = {
              ...workingState,
              recentLogs: [...prevRecentLogs, summary].slice(-50),
            };
          }
          feedback = summary;
          incoming.push(
            ...stampIds([
              {
                id: `study_batch_${workingState.eventSeq}`,
                seq: workingState.eventSeq,
                kind: 'system_notice',
                spans: [{ kind: endLv > startLv ? 'emphasis' : 'plain', text: summary }],
              },
            ]),
          );
        }

        const hdr = stampIds([selectSceneTextView(workingState, registry).headerBlock])[0]!;
        const nextBlocks = applyExplorationStageBlocks(get().blocks, incoming, hdr);
        const prevMeta = get().postCombatReplayMeta;
        set({
          committedState: workingState,
          blocks: nextBlocks,
          postCombatReplayMeta:
            prevMeta && nextBlocks.some((b) => b.id === prevMeta.afterBlockId) ? prevMeta : null,
          externalConfirmRequest: null,
          overlayFeedback: get().activeOverlay !== null ? feedback : null,
        });
        persistAutoSave(workingState, false);
      },

      clearExternalConfirm() {
        set({ externalConfirmRequest: null });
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
        if (res.deltaPot > 0) flashIdlePotDelta(res.deltaPot);
        persistAutoSave(res.state, false);
      },

      resolveOfflineNow(nowUnixMs?: number) {
        get().settleIdleNow(nowUnixMs);
      },

      getPendingIdlePot(nowUnixMs?: number) {
        const st = get().committedState;
        if (!st || st.activeCombat !== null || st.activeDialogue !== null || !wallMeta) return 0;
        const nowMs = Math.floor(nowUnixMs ?? Date.now());
        if (nowMs < wallMeta.lastTickWallMs || nowMs < wallMeta.maxSeenWallMs) return 0;
        const rawSec = Math.floor((nowMs - wallMeta.lastTickWallMs) / 1000);
        if (rawSec <= 0) return 0;
        return computeIdleTick(st, registry, rawSec, wallMeta.carry).deltaPot;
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
        if (loaded.status === 'empty') return reply(false, '该存档槽尚为空置。');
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
          loaded.recoveredFromBackup ? (loaded.warningMessage ?? '已从备份存档恢复。') : '已读取存档，重返江湖。',
        );
      },

      importFromWxm1(rawCode: string) {
        return restoreExternalPayload(
          adapter.importWxm1Code(rawCode),
          '· 存档码核验通过，已恢复角色进度。',
          '存档码恢复成功。',
        );
      },

      importFromJson(rawJson: string) {
        return restoreExternalPayload(
          adapter.importJsonString(rawJson),
          '· 存档文件校验通过，已载入角色进度。',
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

      clearNoticeBanner() {
        set({ noticeBanner: null });
      },

      disposeTimers() {
        clearBeatTimer();
        clearAutoCombatTimer();
        clearPotFlashTimer();
        autoCombatRunToken += 1;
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
