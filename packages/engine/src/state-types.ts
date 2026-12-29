import type { RngState } from './prng.js';

export type GenderCode = 0 | 1 | 2;
export type SkillSlotKey = 'unarmed' | 'weapon' | 'dodge' | 'force' | 'parry' | 'magic';
export type GearSlotKey =
  | 'weapon'
  | 'clothes'
  | 'vest'
  | 'accessory'
  | 'shoes'
  | 'belt'
  | 'cloak'
  | 'rod';

export type PaceMode = 'fast' | 'classic';
export type CombatFreeActionMode = 'balanced' | 'classic_free';
export type NpcCombatEntryMode = 'dual' | 'single';
export type BriefMode = 'first_full_revisit_brief' | 'always_full';

export interface InnateStats {
  str: number;
  agi: number;
  int: number;
  bon: number;
}

export interface LearnedSkillState {
  level: number;
  progress: number;
  tuitionPaidLevel?: number;
}

export interface InventoryEntry {
  itemId: string;
  quantity: number;
}

export interface NpcRuntimeOverride {
  affinity?: number;
  killed?: boolean;
  defeatedCount?: number;
}

export interface ActiveDialogueState {
  dialogueId: string;
  npcId: string;
  nodeId: string;
  lineIndex: number;
}

export interface ActiveCombatState {
  enemyId: string;
  mode: 'spar' | 'duel';
  round: number;
  turn: 'player' | 'enemy';
  phase: 'active' | 'post_combat_choice';
  enemyHp: number;
  enemyMaxHp: number;
  enemyFullHp: number;
  enemyFp: number;
  enemyMaxFp: number;
  enemyFpPlus: number;
  playerStunRounds: number;
  enemyStunRounds: number;
  playerCooldowns: Record<string, number>;
  escapeFailCount: number;
  usedItemThisRound: boolean;
  switchedSkillThisRound: boolean;
  preSpar?: {
    hp: number;
    maxhp: number;
    fp: number;
    mp: number;
    fpPlus?: number;
  };
}

export interface OfflineSessionState {
  kind: 'meditate_fp' | 'practice';
  startedAtUnixMs: number;
  skillId?: string;
}

export interface EngineConfigState {
  paceMode: PaceMode;
  combatFreeActionMode: CombatFreeActionMode;
  npcCombatEntryMode: NpcCombatEntryMode;
  briefMode: BriefMode;
}

export interface PlayerState {
  name: string;
  gender: GenderCode;
  age: number;
  ageProgressSec?: number;
  baseStr: number;
  baseAgi: number;
  baseInt: number;
  baseBon: number;
  baseFac: number;
  baseLuc: number;
  donateTimes: number;
  hp: number;
  maxhp: number;
  fullHp: number;
  fp: number;
  maxfp: number;
  fpPlus: number;
  mp: number;
  maxmp: number;
  mpPlus: number;
  food: number;
  water: number;
  exp: number;
  potential: number;
  gold: number;
  morals: number;
  sectId: string | null;
  skills: Record<string, LearnedSkillState>;
  equippedSkills: Record<SkillSlotKey, string | null>;
  equippedGear: Record<GearSlotKey, string | null>;
}

export interface RumorEntry {
  id: string;
  text: string;
  status?: 'active' | 'resolved';
}

export interface GameState {
  schemaVersion: number;
  rngState: RngState;
  virtualTimeSec: number;
  digestClockRemSec: number;
  cultivationClockRemSec: number;
  cultivationTimeFracSec: number;
  restCooldownUntilSec?: number;
  cooldowns?: Record<string, number>;
  currentNodeId: string;
  previousNodeId: string | null;
  homeNodeId: string;
  visitedNodeIds: string[];
  inspectedOnceIds: string[];
  player: PlayerState;
  inventory: InventoryEntry[];
  keyCollectibles: string[];
  overflowStash: InventoryEntry[];
  npcOverrides: Record<string, NpcRuntimeOverride>;
  flags: Record<string, boolean>;
  vars: Record<string, number | string>;
  rumors: RumorEntry[];
  recentLogs: string[];
  activeDialogue: ActiveDialogueState | null;
  activeCombat: ActiveCombatState | null;
  offlineSession: OfflineSessionState | null;
  config: EngineConfigState;
  eventSeq: number;
  extensions: Record<string, unknown>;
}

export interface SaveEnvelope {
  schema_version: number;
  engine_version: string;
  content_hash: string;
  slot_id: string;
  saved_at: string;
  checksum_sha256: string;
  state: GameState;
  extensions: Record<string, unknown>;
}

/**
 * Forward-compatible empty cloud sync port (M0 stays 100% local offline, zero accounts).
 */
export interface SyncAdapter {
  readonly enabled: boolean;
  pushSnapshot?(slotId: string, envelopeJson: string): Promise<void>;
  pullSnapshot?(slotId: string): Promise<string | null>;
}
