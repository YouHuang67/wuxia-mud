import type { Direction, WeaponType } from '@wuxia/content-schema';
import type {
  ActiveBountyState,
  BriefMode,
  CombatFreeActionMode,
  CustomWeaponSpec,
  GameState,
  GearSlotKey,
  GenderCode,
  InnateStats,
  NpcCombatEntryMode,
  PaceMode,
  SkillSlotKey,
} from './state-types.js';

export type TextBlockKind =
  | 'room_header'
  | 'narration'
  | 'dialogue'
  | 'combat_turn'
  | 'system_notice'
  | 'prompt_choices'
  | 'ascii_box';

export type TextSpanKind =
  | 'plain'
  | 'emphasis'
  | 'accent'
  | 'entity_link'
  | 'exit_link'
  | 'inspect_link'
  | 'damage'
  | 'heal'
  | 'warning'
  | 'parry'
  | 'stamp'
  | 'realm_rank';

export interface ConfirmSpec {
  warningText: string;
  confirmLabel: string;
  cancelLabel: string;
  cooldownMs: 400;
}

export interface CombatBeat {
  beatKind: 'opening' | 'exchange' | 'impact' | 'posture';
  spans: TextSpan[];
  applyFrameAtBeat?: boolean;
}

export interface CombatFrameSnapshot {
  actorHp: number;
  actorMaxHp: number;
  actorFullHp: number;
  actorFp: number;
  actorMaxFp: number;
  actorMp: number;
  actorMaxMp: number;
  targetHp: number;
  targetMaxHp: number;
  targetFullHp: number;
  targetInjuryText: string;
  activeStatusLabels: string[];
  pt?: readonly [number, number];
}

export interface TextSpan {
  kind: TextSpanKind;
  text: string;
  command?: GameCommand;
  confirmSpec?: ConfirmSpec;
  disabledReason?: string;
  meta?: {
    realmTier?: number;
    severity?: 'info' | 'warn' | 'danger';
  };
}

export interface CombatQuoteMeta {
  sp?: string;
  pose?: string;
  text: string;
  at?: 0 | 1;
  narration?: boolean;
  replaceOpeningLine?: 'first' | 'mysterious_stale';
}

export interface TextBlock {
  id: string;
  seq: number;
  kind: TextBlockKind;
  actorSide?: 'player' | 'enemy';
  replaceKey?: string;
  spans: TextSpan[];
  beats?: CombatBeat[];
  frameSnapshot?: CombatFrameSnapshot;
  quote?: CombatQuoteMeta;
  gridRows?: string[][];
  asciiHeader?: string;
  asciiLegend?: string;
}

export type MeditateFpMode = 'breakthrough' | 'condense' | 'refill';
export type IdleCarryTuple = readonly [number, number, number];
export type IdleRateTuple = readonly [number, number, number];

export interface IdleRateSnapshot {
  realmIndex: number;
  paceScale: number;
  hasActiveSectForce: boolean;
  activeForceName: string | null;
  idleRateBonus: number;
  forceEffectiveLevel: number;
  forceMultiplier: number;
  intMultiplier: number;
  totalMultiplier: number;
  bonusPct: number;
  masteryPotPct: number;
  basePotPerHour: number;
  baseExpPerHour: number;
  baseGoldPerHour: number;
  potPerHour: number;
  expPerHour: number;
  goldPerHour: number;
}

export interface IdleTickComputation {
  rawSec: number;
  cappedSec: number;
  reachedCap: boolean;
  capSec: number;
  rates: IdleRateSnapshot;
  effectiveRates: IdleRateTuple;
  deltaPot: number;
  deltaExp: number;
  deltaGold: number;
  nextCarry: [number, number, number];
  hasAnyGain: boolean;
}

export interface PendingIdlePreviewOptions {
  lastWallClockMs?: number;
  maxSeenWallMs?: number;
  carry?: IdleCarryTuple;
  maxRates?: IdleRateTuple;
}

export interface PendingIdlePreview {
  deltaPot: number;
  deltaExp: number;
  deltaGold: number;
  potPerHour: number;
  expPerHour: number;
  goldPerHour: number;
  elapsedSeconds: number;
  nextCarry: [number, number, number];
  reachedCap: boolean;
  hasAnyGain: boolean;
}

export interface LiveResourceOverrides {
  exp?: number;
  potential?: number;
  gold?: number;
}

export type SkillTier = 0 | 1 | 2 | 3;

export type TeachableSkillBlockKind =
  | 'condition'
  | 'max_level'
  | 'max_learned_skills'
  | 'potential'
  | 'exp'
  | 'gold';

export interface TeachableSkillEvaluation {
  skillId: string;
  skillName: string;
  currentLevel: number;
  nextLevel: number;
  maxLevel: number;
  expReq: number;
  tuitionGoldCost: number;
  canLearn: boolean;
  blockedBy: TeachableSkillBlockKind | null;
  blockedReason?: string;
}

export type GameCommand =
  | { type: 'LOOK'; expand?: 'npcs' | 'exits' | 'all' }
  | { type: 'MOVE'; targetNodeId: string; dir?: string }
  | { type: 'GO_BACK' }
  | { type: 'INSPECT_SCENE_OBJECT'; actionId: string }
  | { type: 'INTERACT_NPC'; npcId: string }
  | { type: 'TALK_NPC'; npcId: string }
  | { type: 'ADVANCE_DIALOGUE' }
  | { type: 'CHOOSE_DIALOGUE'; choiceId: string }
  | { type: 'END_DIALOGUE' }
  | { type: 'START_COMBAT'; npcId: string; mode: 'spar' | 'duel' }
  | { type: 'COMBAT_ATTACK' }
  | { type: 'COMBAT_SPECIAL'; activeId: string }
  | { type: 'COMBAT_INHALE' }
  | { type: 'COMBAT_USE_ITEM'; itemId: string }
  | { type: 'COMBAT_SWITCH_SKILL'; slot: SkillSlotKey; skillId: string | null }
  | { type: 'COMBAT_FLEE' }
  | { type: 'COMBAT_POST_CHOICE'; decision: 'spare' | 'kill' }
  | { type: 'COMBAT_AUTO_TURN' }
  | { type: 'AUTO_EQUIP_BEST' }
  | { type: 'BUY_ITEM'; npcId: string; itemId: string; count?: number }
  | { type: 'SELL_ITEM'; npcId: string; itemId: string; count?: number }
  | { type: 'SET_FP_PLUS'; value: number }
  | { type: 'SET_MP_PLUS'; value: number }
  | { type: 'LEARN_SKILL'; npcId: string; skillId: string }
  | { type: 'PRACTICE_SKILL'; skillId: string }
  | { type: 'STUDY_POT_SKILL'; skillId: string; maxSteps?: number }
  | { type: 'MEDITATE_FP'; mode?: MeditateFpMode }
  | { type: 'MEDITATE_MP' }
  | { type: 'AUTO_RECOVER' }
  | { type: 'RECOVER_HP' }
  | { type: 'HEAL_INJURY' }
  | { type: 'EQUIP_SKILL'; slot: SkillSlotKey; skillId: string | null }
  | { type: 'EQUIP_ITEM'; itemId: string }
  | { type: 'USE_ITEM'; itemId: string }
  | { type: 'DROP_ITEM'; itemId: string; count?: number }
  | { type: 'REST_AT_INN'; duration: 'nap' | 'overnight' }
  | {
      type: 'RESOLVE_IDLE';
      elapsedSec: number;
      carry?: IdleCarryTuple;
      quiet?: boolean;
      allowVitalRecovery?: boolean;
      maxRates?: IdleRateTuple;
    }
  | { type: 'SHOW_MAP'; scope: 'region' | 'world' }
  | { type: 'SET_CONFIG'; patch: Partial<{ paceMode: PaceMode; combatFreeActionMode: CombatFreeActionMode; npcCombatEntryMode: NpcCombatEntryMode; briefMode: BriefMode }> }
  | { type: 'CLAIM_OVERFLOW' }
  | { type: 'TELEPORT'; targetNodeId: string }
  | { type: 'FLY_TO_ANCHOR'; anchorId: string }
  | { type: 'STUDY_MANUAL'; itemId: string; skillId?: string; maxSteps?: number; mode?: 'one_step' | 'until_stop' }
  | { type: 'ACCEPT_BOUNTY'; npcId: string }
  | { type: 'ABANDON_BOUNTY' }
  | { type: 'CLAIM_BOUNTY'; npcId: string }
  | { type: 'FORGE_CUSTOM_WEAPON'; npcId: string; weaponType: WeaponType; baseName: string }
  | { type: 'REFORGE_CUSTOM_WEAPON'; npcId: string; weaponType?: WeaponType; baseName?: string }
  | { type: 'RESOLVE_REFORGE'; decision: 'keep_old' | 'use_new' };

export type GameEvent =
  | { type: 'SCENE_ENTERED'; nodeId: string; nodeName: string; brief: boolean }
  | { type: 'SCENE_INSPECTED'; actionId: string; text: string }
  | { type: 'DIALOGUE_UPDATED'; npcId: string; dialogueId: string; nodeId: string }
  | { type: 'COMBAT_STARTED'; enemyId: string; enemyName: string; mode: 'spar' | 'duel'; playerFirst: boolean }
  | { type: 'COMBAT_TURN'; actor: 'player' | 'enemy'; outcome: 'hit' | 'dodge' | 'parry' | 'stunned' | 'special'; damage: number; internalInjury: number }
  | { type: 'COMBAT_ENDED'; enemyId: string; result: 'victory' | 'defeat' | 'fled' | 'spar_win' | 'spar_loss'; killed?: boolean }
  | { type: 'CULTIVATION_PROGRESS'; kind: 'learn' | 'practice' | 'study_pot' | 'meditate_fp' | 'meditate_mp'; summary: string; breakthrough: boolean }
  | {
      type: 'IDLE_SETTLED';
      elapsedSec: number;
      cappedSec: number;
      deltaPot: number;
      deltaExp: number;
      deltaGold: number;
      nextCarry: [number, number, number];
      vitalsRecovered: boolean;
      quiet: boolean;
    }
  | { type: 'ITEM_CHANGED'; itemId: string; delta: number; toOverflow?: boolean }
  | { type: 'STAT_CHANGED'; summary: string }
  | {
      type: 'ENDING_TRIGGERED';
      endingId: string;
      title: string;
      summary: string;
      epitaphTitle: string;
      epitaphDesc: string;
      isFirstClear: boolean;
    }
  | { type: 'SYSTEM_NOTICE'; text: string; severity: 'info' | 'warn' | 'danger' };

export interface EngineStepResult {
  nextState: GameState;
  events: GameEvent[];
  textBlocks: TextBlock[];
  accepted: boolean;
  rejectReason?: string;
}

export type BatchKind = 'learn' | 'practice' | 'study_pot' | 'meditate_fp' | 'walk_path';
export type BatchGranularity = 'single' | 'one_step' | 'until_stop';

export interface BatchPlan {
  kind: BatchKind;
  granularity: BatchGranularity;
  maxSteps?: number;
  npcId?: string;
  skillId?: string;
  meditateMode?: MeditateFpMode;
  pathNodeIds?: string[];
}

export interface StopPolicy {
  stopOnEncounter: boolean;
  stopOnBreakthrough: boolean;
  minHungerRatio?: number;
  minThirstRatio?: number;
  minHpRatio?: number;
}

export type BatchStopReason =
  | 'completed'
  | 'breakthrough'
  | 'hunger_low'
  | 'thirst_low'
  | 'hp_low'
  | 'encounter'
  | 'bottleneck'
  | 'manual_stop'
  | 'rejected';

export interface BatchTickResult {
  nextState: GameState;
  events: GameEvent[];
  textBlock: TextBlock;
  executedSteps: number;
  done: boolean;
  stoppedBy?: BatchStopReason;
}

export interface BatchStepResult {
  nextState: GameState;
  events: GameEvent[];
  textBlocks: TextBlock[];
  executedSteps: number;
  stoppedBy: BatchStopReason;
}

export interface BatchStepper {
  nextStep(): BatchTickResult;
}

export interface FlyAnchorTextItem {
  anchorId: string;
  nodeId: string;
  label: string;
  regionName?: string;
  isCurrent?: boolean;
  fpCost: number;
  minDodgeEffLv: number;
  enabled: boolean;
  disabledReason?: string;
}

export interface TravelFlyHop {
  anchorId: string;
  nodeId: string;
  label: string;
  fpCost: number;
  walkAfterFly: number;
}

export interface TravelRoutePlan {
  targetNodeId: string;
  targetNodeName: string;
  mode: 'arrived' | 'walk' | 'fly' | 'unreachable';
  totalSteps: number;
  firstDir?: Direction;
  firstHopId?: string;
  firstHopName?: string;
  fly?: TravelFlyHop | null;
  stepSummary: string;
}

export interface PinnedGuideInput {
  id: string;
  title: string;
  nodeId: string;
  npcId?: string | null;
  hint?: string;
}

export interface MapGuidanceTarget {
  id: string;
  kind: 'pin' | 'bounty' | 'rumor';
  badge: '引' | '赏' | '任';
  title: string;
  nodeId: string;
  nodeName: string;
  npcId?: string | null;
  npcName?: string | null;
  hint?: string;
  route: TravelRoutePlan;
  stepSummary: string;
}

export interface MapGuidanceVM {
  targets: MapGuidanceTarget[];
  active: MapGuidanceTarget | null;
}

export type QuickLandmarkCategory = 'teacher' | 'bounty' | 'escort' | 'pawn' | 'inn' | 'forge';

export interface QuickLandmarkVM {
  id: string;
  category: QuickLandmarkCategory;
  label: string;
  nodeId: string;
  nodeName: string;
  npcId?: string | null;
  npcName?: string | null;
  route: TravelRoutePlan;
}

export interface StatusHeaderVM {
  locationText: string;
  timeText: string;
  realmText: string;
  hpText: string;
  fpText: string;
  mpText?: string;
  alerts: string[];
  combatHeader?: {
    selfLine: string;
    enemyLine: string;
  };
}

export interface RoomQuickExitItem {
  dir: string;
  targetNodeId: string;
  label: string;
  enabled: boolean;
  disabledReason?: string;
}

export type NpcThreatLevel = 'normal' | 'high_gap' | 'overwhelming';

export interface RoomQuickNpcItem {
  npcId: string;
  name: string;
  title?: string;
  realmName: string;
  realmKnown?: boolean;
  realmHint?: string;
  threatLevel?: NpcThreatLevel;
  killed: boolean;
  roleGroup: 'teacher' | 'merchant' | 'resident' | 'hostile';
}

export interface RoomQuickSummaryVM {
  nodeId: string;
  nodeName: string;
  exits: RoomQuickExitItem[];
  npcs: RoomQuickNpcItem[];
  backLink: { targetNodeId: string; label: string } | null;
  shouldFoldExits: boolean;
  shouldFoldNpcs: boolean;
}

export interface SceneTextVM {
  nodeId: string;
  nodeName: string;
  headerBlock: TextBlock;
  quickSummary: RoomQuickSummaryVM;
}

export interface NpcShopBuyItemVM {
  itemId: string;
  name: string;
  effectBrief: string;
  unitPrice: number;
  stackable: boolean;
  canBuy: boolean;
  canBuyFive: boolean;
  disabledReason?: string;
}

export interface NpcShopPawnItemVM {
  itemId: string;
  name: string;
  quantity: number;
  unitSellPrice: number;
}

export interface NpcShopVM {
  mode: 'buy' | 'pawn' | 'both';
  buyItems: NpcShopBuyItemVM[];
  canPawnSell: boolean;
  pawnItems: NpcShopPawnItemVM[];
}

export interface NpcForgeVM {
  hasCustomWeapon: boolean;
  currentWeapon: CustomWeaponSpec | null;
  pendingWeapon: CustomWeaponSpec | null;
  canForge: boolean;
  forgeMinExp: number;
  forgeGoldCost: number;
  forgeDisabledReason?: string;
  canReforge: boolean;
  reforgeMinExp: number;
  reforgeGoldCost: number;
  reforgeDisabledReason?: string;
}

export interface NpcTextVM {
  npcId: string;
  name: string;
  title?: string;
  alignment: 'righteous' | 'neutral' | 'evil';
  realmName: string;
  realmKnown?: boolean;
  realmHint?: string;
  threatLevel?: NpcThreatLevel;
  lookDesc: string;
  lookAttitude?: string;
  killed: boolean;
  actions: Array<{
    label: string;
    command: GameCommand;
    disabledReason?: string;
    confirmSpec?: ConfirmSpec;
  }>;
  teachableSkills: Array<{
    skillId: string;
    skillName: string;
    tier: SkillTier;
    currentLevel: number;
    maxLevel: number;
    canLearn: boolean;
    disabledReason?: string;
    nextLevel?: number;
    expReq?: number;
    blockedBy?: TeachableSkillBlockKind | null;
    tuitionGoldCost?: number;
  }>;
  effectiveExp?: number;
  effectivePotential?: number;
  blockedByExpMinReq?: number | null;
  shop?: NpcShopVM;
  forge?: NpcForgeVM;
  bountyBoard?: 'righteous' | 'evil';
}

export interface ConditionExplanation {
  met: boolean;
  label: string;
}

export interface DialogueChoiceVM {
  choiceId: string;
  label: string;
  enabled: boolean;
  disabledReason?: string;
  explanations: ConditionExplanation[];
  confirmSpec?: ConfirmSpec;
  command: GameCommand;
}

export interface DialogueTextVM {
  dialogueId: string;
  nodeId: string;
  npcId: string;
  speakerName: string;
  speakerTitle?: string;
  lookDesc: string;
  visibleLines: string[];
  hasMoreLines: boolean;
  choices: DialogueChoiceVM[];
}

export type ActionCostTag = '·免' | '·限1' | '耗合';

export interface CycleOptionItem {
  label: string;
  value: number;
  command: GameCommand;
}

export interface CombatTextDeckVM {
  enemyId: string;
  enemyName: string;
  mode: 'spar' | 'duel';
  phase: 'active' | 'post_combat_choice';
  round: number;
  playerStunRounds: number;
  enemyStunRounds: number;
  attackAction: { label: string; costTag: ActionCostTag; command: GameCommand };
  specials: Array<{
    activeId: string;
    name: string;
    skillName: string;
    desc: string;
    unlockLevel: number;
    cooldownRounds: number;
    cooldownLeft: number;
    costTag: ActionCostTag;
    fpCost?: number;
    selfStunRounds?: number;
    enabled: boolean;
    disabledReason?: string;
    command: GameCommand;
  }>;
  inhaleAction: { label: string; costTag: ActionCostTag; enabled: boolean; disabledReason?: string; command: GameCommand };
  itemActionCostTag: ActionCostTag;
  switchActionCostTag: ActionCostTag;
  fleeAction: { label: string; costTag: ActionCostTag; enabled: boolean; disabledReason?: string; command: GameCommand };
  fpPlusCycle: { currentLabel: string; currentValue: number; options: CycleOptionItem[] };
  mpPlusCycle?: { currentLabel: string; currentValue: number; options: CycleOptionItem[] };
  postCombatChoices?: TextBlock;
}

export interface CharacterTextSheetVM {
  name: string;
  genderLabel: string;
  age: number;
  apparentAge: number;
  apparentAgeLabel: string;
  agelessTag: string | null;
  ageDisplayText: string;
  sectName: string;
  sectId?: string | null;
  teacherId?: string | null;
  teacherName?: string | null;
  sectPassives?: string[];
  masteryLines?: string[];
  masterySkillLine?: string;
  moralsHint?: string;
  morals: number;
  moralsLabel: string;
  realmIndex: number;
  realmName: string;
  nextRealmName: string | null;
  realmScore?: number;
  nextRealmMinScore?: number | null;
  hitWeightLabel: string;
  faceLabel: string;
  hp: number;
  maxhp: number;
  fullHp: number;
  injuryPct: number;
  fp: number;
  maxfp: number;
  fullFp: number;
  mp: number;
  maxmp: number;
  fullMp: number;
  food: number;
  maxFood: number;
  water: number;
  maxWater: number;
  exp: number;
  potential: number;
  gold: number;
  innate: InnateStats & { fac: number; luc: number };
  derived: { str: number; agi: number; int: number; bon: number; atk: number; pdef: number; hit?: number; eva?: number };
}

export interface SkillTeacherHint {
  npcId: string;
  npcName: string;
  nodeId: string;
  nodeName: string;
  inCurrentRoom: boolean;
  canLearnNow: boolean;
  blockedReason?: string;
}

export interface SkillActiveSummaryItem {
  id: string;
  name: string;
  fpCost: number;
  cooldownRounds: number;
  unlockLevel: number;
  unlocked: boolean;
}

export interface SkillTextItem {
  skillId: string;
  name: string;
  tier: SkillTier;
  slotCategory: string;
  weaponType?: WeaponType | null;
  level: number;
  progress: number;
  nextThreshold: number;
  effectiveLevel: number;
  singleRealmName: string;
  equippedSlot: SkillSlotKey | null;
  mismatchWarning?: string;
  isBasic: boolean;
  requiredBasicName?: string;
  requiredBasicLevel?: number;
  allowPractice: boolean;
  canPractice: boolean;
  practiceBlockedReason?: string;
  canStudyPot: boolean;
  studyPotBlockedReason?: string;
  hardBlockedReason?: string;
  teacherHint?: SkillTeacherHint;
  actives?: SkillActiveSummaryItem[];
}

export interface ManualStudyActionVM {
  itemId: string;
  skillId: string;
  skillName: string;
  currentLevel: number;
  maxLevel: number;
  canStudy: boolean;
  disabledReason?: string;
  willJoinFreePractitioner: boolean;
}

export interface EquippedGearEntryVM {
  slot: GearSlotKey;
  label: string;
  itemId: string;
  name: string;
}

export interface InventoryTextVM {
  capacity: number;
  usedSlots: number;
  equippedEntries?: EquippedGearEntryVM[];
  items: Array<{
    itemId: string;
    name: string;
    type: string;
    quantity: number;
    desc: string;
    equipped: boolean;
    droppable: boolean;
    usableInCombat: boolean;
    usableOutOfCombat: boolean;
    equippable: boolean;
    equipStatsBrief?: string;
    effectBrief?: string;
    equipDiff?: string[];
    manualActions?: ManualStudyActionVM[];
  }>;
  keyCollectibles: Array<{ itemId: string; name: string; desc: string }>;
  overflowStash: Array<{ itemId: string; name: string; quantity: number }>;
}

export interface EndingSummaryVM {
  endingId: string;
  title: string;
  summary: string;
  epitaphTitle: string;
  epitaphDesc: string;
  morals: number;
  moralsLabel: string;
  realmName: string;
  sectName: string;
  teacherName: string | null;
  ageDisplayText: string;
  visitedCount: number;
  completedEndings: string[];
  customWeaponName: string | null;
  bountiesCompleted: number;
}

export interface JournalTextVM {
  rumors: string[];
  recentLogs: string[];
  visitedCount: number;
  activeBounty?: ActiveBountyState | null;
  completedEndings?: string[];
}

export interface SectAffinityHint {
  sectId: string;
  sectName: string;
  fit: 'ideal' | 'possible' | 'mismatch';
  hint: string;
}

export interface RestMenuPreviewVM {
  inCombat: boolean;
  hasActiveSectForce: boolean;
  activeForceName: string | null;
  autoRecover: {
    enabled: boolean;
    usesRestSpot: 'inn' | 'bed' | null;
    disabledReason?: string;
  };
  inhale: {
    enabled: boolean;
    missingHp: number;
    fpCost: number;
    recoveredHp: number;
    partial: boolean;
    disabledReason?: string;
  };
  heal: {
    enabled: boolean;
    fpCost: number;
    estimatedRecover: number;
    disabledReason?: string;
  };
  meditate: {
    enabled: boolean;
    recommendedMode: MeditateFpMode;
    canBreakthrough: boolean;
    canCondense: boolean;
    condensePerPot: number;
    condenseNeededPot: number;
    currentFp: number;
    maxFp: number;
    fullFp: number;
    breakthroughTarget: number;
    disabledReason?: string;
  };
  rest: {
    enabled: boolean;
    spot: 'inn' | 'bed' | null;
    cooldownRemainingSec: number;
    disabledReason?: string;
  };
  idleRates: IdleRateSnapshot;
}

export interface CreateGameOptions {
  name: string;
  gender: GenderCode;
  innate: InnateStats;
  seed: number;
  startNodeId?: string;
  paceMode?: PaceMode;
  combatFreeActionMode?: CombatFreeActionMode;
  npcCombatEntryMode?: NpcCombatEntryMode;
  briefMode?: BriefMode;
}
