import type { GenderId, WeaponType } from '@wuxia/content-schema';
import { nextFloat, nextInt, pickOne, type RngState } from './prng.js';
import type {
  CombatBeat,
  CombatFrameSnapshot,
  GameEvent,
  TextBlock,
  TextBlockKind,
  TextSpan,
} from './protocol-types.js';
import type { GameState, GearSlotKey, GenderCode, SkillSlotKey } from './state-types.js';

export function rollInt(state: { rngState: RngState }, max: number): number {
  const r = nextInt(state.rngState, max);
  state.rngState = r.next;
  return r.value;
}

export function rollFloat(state: { rngState: RngState }): number {
  const r = nextFloat(state.rngState);
  state.rngState = r.next;
  return r.value;
}

export function rollPick<T>(state: { rngState: RngState }, items: readonly T[]): T | undefined {
  const r = pickOne(state.rngState, items);
  state.rngState = r.next;
  return r.item;
}

export function unpackPairs(raw: string): ReadonlyArray<readonly [string, string]> {
  return raw.split(' ').map((pair) => {
    const i = pair.indexOf(':');
    return [pair.slice(0, i), pair.slice(i + 1)] as const;
  });
}

export function unpackMap(raw: string): Record<string, string> {
  return Object.fromEntries(unpackPairs(raw));
}

export const SKILL_SLOT_LABELS_ZH = unpackMap(
  'unarmed:拳脚 weapon:兵刃 dodge:轻功 force:内功 parry:招架 magic:法术',
) as Record<SkillSlotKey, string>;

export const GEAR_SLOT_LABELS_ZH = unpackPairs(
  'weapon:兵器 clothes:衣袍 vest:内甲 accessory:饰物 shoes:鞋履 belt:腰带 cloak:披风 rod:钓具',
) as ReadonlyArray<readonly [GearSlotKey, string]>;

export const WEAPON_TYPE_LABELS_ZH = unpackMap(
  'sword:剑 blade:刀 staff:棍杖 whip:鞭',
) as Record<WeaponType, string>;

export const MAX_RECENT_LOGS = 50;

function cloneRecord<T extends object>(o: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(o)) out[k] = { ...v };
  return out;
}

export function cloneState(state: GameState): GameState {
  const ac = state.activeCombat;
  const p = state.player;
  return {
    ...state,
    rngState: [...state.rngState] as [number, number, number, number],
    ...(state.cooldowns !== undefined ? { cooldowns: { ...state.cooldowns } } : {}),
    visitedNodeIds: [...state.visitedNodeIds],
    inspectedOnceIds: [...state.inspectedOnceIds],
    player: {
      ...p,
      ...(p.customWeapon !== undefined ? { customWeapon: p.customWeapon ? { ...p.customWeapon } : null } : {}),
      ...(p.pendingCustomWeapon !== undefined
        ? { pendingCustomWeapon: p.pendingCustomWeapon ? { ...p.pendingCustomWeapon } : null }
        : {}),
      skills: cloneRecord(p.skills),
      equippedSkills: { ...p.equippedSkills },
      equippedGear: { ...p.equippedGear },
    },
    inventory: state.inventory.map((item) => ({ ...item })),
    keyCollectibles: [...state.keyCollectibles],
    overflowStash: state.overflowStash.map((item) => ({ ...item })),
    npcOverrides: cloneRecord(state.npcOverrides),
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
