import type { GenderId, WeaponType } from '@wuxia/content-schema';
import type {
  CombatBeat,
  CombatFrameSnapshot,
  GameEvent,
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
  for (const [k, v] of Object.entries(state.player.skills)) skillsCopy[k] = { ...v };
  const npcOverridesCopy: Record<string, NpcRuntimeOverride> = {};
  for (const [k, v] of Object.entries(state.npcOverrides)) npcOverridesCopy[k] = { ...v };
  const ac = state.activeCombat;

  return {
    ...state,
    rngState: [...state.rngState] as [number, number, number, number],
    ...(state.cooldowns !== undefined ? { cooldowns: { ...state.cooldowns } } : {}),
    visitedNodeIds: [...state.visitedNodeIds],
    inspectedOnceIds: [...state.inspectedOnceIds],
    player: {
      ...state.player,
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
    activeCombat: ac
      ? {
          ...ac,
          playerCooldowns: { ...ac.playerCooldowns },
          ...(ac.enemyCooldowns !== undefined ? { enemyCooldowns: { ...ac.enemyCooldowns } } : {}),
          ...(ac.activeStatuses !== undefined ? { activeStatuses: ac.activeStatuses.map((st) => ({ ...st })) } : {}),
          ...(ac.preSpar ? { preSpar: { ...ac.preSpar } } : {}),
          ...(ac.growthTrack !== undefined
            ? { growthTrack: { ...ac.growthTrack, usedSkills: { ...ac.growthTrack.usedSkills } } }
            : {}),
        }
      : null,
    ...(state.activeBounty !== undefined
      ? { activeBounty: state.activeBounty ? { ...state.activeBounty } : null }
      : {}),
    ...(state.completedEndings !== undefined ? { completedEndings: [...state.completedEndings] } : {}),
    offlineSession: state.offlineSession ? { ...state.offlineSession } : null,
    config: { ...state.config },
    extensions: { ...state.extensions },
  };
}

export function allocateSeq(state: GameState): number {
  state.eventSeq += 1;
  return state.eventSeq;
}

export function rejectOutcome(rejectReason: string): {
  accepted: false;
  rejectReason: string;
  events: GameEvent[];
  textBlocks: TextBlock[];
} {
  return { accepted: false, rejectReason, events: [], textBlocks: [] };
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
  const block: TextBlock = { id: `blk_${seq}`, seq, kind, spans };
  if (opts) {
    for (const [k, v] of Object.entries(opts)) {
      if (v !== undefined) (block as unknown as Record<string, unknown>)[k] = v;
    }
  }
  return block;
}

export function createNoticeBlock(
  state: GameState,
  text: string,
  kind: TextSpan['kind'] = 'plain',
  meta?: TextSpan['meta'],
  opts?: Parameters<typeof createTextBlock>[3],
): TextBlock {
  return createTextBlock(state, 'system_notice', [meta ? { kind, text, meta } : { kind, text }], opts);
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
  return code === 0 ? 'male' : code === 1 ? 'female' : 'unknown';
}

export function genderCodeToLabel(code: GenderCode): string {
  return code === 0 ? '男' : code === 1 ? '女' : '隐匿';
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
