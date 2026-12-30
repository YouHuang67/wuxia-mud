import type { GenderId, WeaponType } from '@wuxia/content-schema';
import type {
  CombatBeat,
  CombatFrameSnapshot,
  TextBlock,
  TextBlockKind,
  TextSpan,
} from './protocol-types.js';
import type {
  GameState,
  GenderCode,
  LearnedSkillState,
  NpcRuntimeOverride,
  SkillSlotKey,
} from './state-types.js';

export const SKILL_SLOT_LABELS_ZH: Record<SkillSlotKey, string> = {
  unarmed: '拳脚',
  weapon: '兵刃',
  dodge: '轻功',
  force: '内功',
  parry: '招架',
  magic: '法术',
};

export const WEAPON_TYPE_LABELS_ZH: Record<WeaponType, string> = {
  sword: '剑',
  blade: '刀',
  staff: '棍杖',
  whip: '鞭',
};

export const MAX_RECENT_LOGS = 50;

export function cloneState(state: GameState): GameState {
  const skillsCopy: Record<string, LearnedSkillState> = {};
  for (const [k, v] of Object.entries(state.player.skills)) {
    skillsCopy[k] = {
      level: v.level,
      progress: v.progress,
      ...(v.tuitionPaidLevel !== undefined ? { tuitionPaidLevel: v.tuitionPaidLevel } : {}),
    };
  }

  const npcOverridesCopy: Record<string, NpcRuntimeOverride> = {};
  for (const [k, v] of Object.entries(state.npcOverrides)) {
    npcOverridesCopy[k] = { ...v };
  }

  return {
    schemaVersion: state.schemaVersion,
    rngState: [state.rngState[0], state.rngState[1], state.rngState[2], state.rngState[3]],
    virtualTimeSec: state.virtualTimeSec,
    digestClockRemSec: state.digestClockRemSec,
    cultivationClockRemSec: state.cultivationClockRemSec,
    cultivationTimeFracSec: state.cultivationTimeFracSec,
    ...(state.restCooldownUntilSec !== undefined
      ? { restCooldownUntilSec: state.restCooldownUntilSec }
      : {}),
    ...(state.cooldowns !== undefined ? { cooldowns: { ...state.cooldowns } } : {}),
    currentNodeId: state.currentNodeId,
    previousNodeId: state.previousNodeId,
    homeNodeId: state.homeNodeId,
    visitedNodeIds: [...state.visitedNodeIds],
    inspectedOnceIds: [...state.inspectedOnceIds],
    player: {
      ...state.player,
      ...(state.player.teacherId !== undefined ? { teacherId: state.player.teacherId } : {}),
      ...(state.player.customWeapon !== undefined
        ? { customWeapon: state.player.customWeapon ? { ...state.player.customWeapon } : null }
        : {}),
      ...(state.player.pendingCustomWeapon !== undefined
        ? {
            pendingCustomWeapon: state.player.pendingCustomWeapon
              ? { ...state.player.pendingCustomWeapon }
              : null,
          }
        : {}),
      skills: skillsCopy,
      equippedSkills: { ...state.player.equippedSkills },
      equippedGear: { ...state.player.equippedGear },
    },
    inventory: state.inventory.map((item) => ({ ...item })),
    keyCollectibles: [...state.keyCollectibles],
    overflowStash: state.overflowStash.map((item) => ({ ...item })),
    npcOverrides: npcOverridesCopy,
    flags: { ...state.flags },
    vars: { ...state.vars },
    rumors: state.rumors.map((r) => ({ ...r })),
    recentLogs: [...state.recentLogs],
    activeDialogue: state.activeDialogue ? { ...state.activeDialogue } : null,
    activeCombat: state.activeCombat
      ? {
          ...state.activeCombat,
          playerCooldowns: { ...state.activeCombat.playerCooldowns },
          ...(state.activeCombat.enemyCooldowns !== undefined
            ? { enemyCooldowns: { ...state.activeCombat.enemyCooldowns } }
            : {}),
          ...(state.activeCombat.activeStatuses !== undefined
            ? { activeStatuses: state.activeCombat.activeStatuses.map((st) => ({ ...st })) }
            : {}),
          ...(state.activeCombat.preSpar
            ? { preSpar: { ...state.activeCombat.preSpar } }
            : {}),
          ...(state.activeCombat.growthTrack !== undefined
            ? {
                growthTrack: {
                  ...state.activeCombat.growthTrack,
                  usedSkills: { ...state.activeCombat.growthTrack.usedSkills },
                },
              }
            : {}),
        }
      : null,
    ...(state.activeBounty !== undefined
      ? { activeBounty: state.activeBounty ? { ...state.activeBounty } : null }
      : {}),
    ...(state.completedEndings !== undefined
      ? { completedEndings: [...state.completedEndings] }
      : {}),
    offlineSession: state.offlineSession ? { ...state.offlineSession } : null,
    config: { ...state.config },
    eventSeq: state.eventSeq,
    extensions: { ...state.extensions },
  };
}

export function allocateSeq(state: GameState): number {
  state.eventSeq += 1;
  return state.eventSeq;
}

export function createTextBlock(
  state: GameState,
  kind: TextBlockKind,
  spans: TextSpan[],
  opts?: {
    replaceKey?: string;
    beats?: CombatBeat[];
    frameSnapshot?: CombatFrameSnapshot;
    gridRows?: string[][];
    asciiHeader?: string;
    asciiLegend?: string;
  },
): TextBlock {
  const seq = allocateSeq(state);
  const block: TextBlock = {
    id: `blk_${seq}`,
    seq,
    kind,
    spans,
  };
  if (opts?.replaceKey !== undefined) {
    block.replaceKey = opts.replaceKey;
  }
  if (opts?.beats !== undefined) {
    block.beats = opts.beats;
  }
  if (opts?.frameSnapshot !== undefined) {
    block.frameSnapshot = opts.frameSnapshot;
  }
  if (opts?.gridRows !== undefined) {
    block.gridRows = opts.gridRows;
  }
  if (opts?.asciiHeader !== undefined) {
    block.asciiHeader = opts.asciiHeader;
  }
  if (opts?.asciiLegend !== undefined) {
    block.asciiLegend = opts.asciiLegend;
  }
  return block;
}

export function pushRecentLog(state: GameState, line: string): void {
  const trimmed = line.trim();
  if (!trimmed) return;
  state.recentLogs.push(trimmed);
  if (state.recentLogs.length > MAX_RECENT_LOGS) {
    state.recentLogs.splice(0, state.recentLogs.length - MAX_RECENT_LOGS);
  }
}

export function genderCodeToId(code: GenderCode): GenderId {
  if (code === 0) return 'male';
  if (code === 1) return 'female';
  return 'unknown';
}

export function genderCodeToLabel(code: GenderCode): string {
  if (code === 0) return '男';
  if (code === 1) return '女';
  return '隐匿';
}

export function markNodeVisited(state: GameState, nodeId: string): boolean {
  if (state.visitedNodeIds.includes(nodeId)) {
    return false;
  }
  state.visitedNodeIds.push(nodeId);
  return true;
}

export function isNpcKilled(state: GameState, npcId: string): boolean {
  return state.npcOverrides[npcId]?.killed === true;
}
