import type { ContentRegistry, GenderId, WeaponType } from '@wuxia/content-schema';
import { nextFloat, nextInt, pickOne, type RngState } from './prng.js';
import type {
  CombatBeat,
  CombatFrameSnapshot,
  CombatQuoteMeta,
  GameEvent,
  TextBlock,
  TextBlockKind,
  TextSpan,
} from './protocol-types.js';
import type { GameState, GearSlotKey, GenderCode, SkillSlotKey } from './state-types.js';

export function wcMsg(reg: ContentRegistry | undefined, idx: number, fb: string): string {
  return reg?.bundle.world_copy?.m?.[idx] ?? fb;
}

export function wcExt(
  reg: ContentRegistry | undefined,
  idx: number,
  fb: string,
  ...args: (string | number)[]
): string {
  const tpl = reg?.bundle.world_copy?.x?.[idx] ?? fb;
  return args.length ? tpl.replace(/\{(\d+)\}/g, (_, k) => String(args[+k] ?? '')) : tpl;
}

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
  return raw ? Object.fromEntries(unpackPairs(raw)) : {};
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

function deepClone<T>(v: T): T {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(deepClone) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) out[k] = deepClone(val);
  return out as T;
}

export function cloneState(state: GameState): GameState {
  return deepClone(state);
}

export function allocateSeq(state: GameState): number {
  state.eventSeq += 1;
  return state.eventSeq;
}

export function okNotice(
  state: GameState,
  msg: string,
  events: GameEvent[] = [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }],
  kind: TextSpan['kind'] = 'emphasis',
  logLine = msg,
): { accepted: true; events: GameEvent[]; textBlocks: TextBlock[] } {
  pushRecentLog(state, logLine);
  return { accepted: true, events, textBlocks: [createNoticeBlock(state, msg, kind)] };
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
    actorSide?: 'player' | 'enemy';
    replaceKey?: string;
    beats?: CombatBeat[];
    frameSnapshot?: CombatFrameSnapshot;
    quote?: CombatQuoteMeta;
    gridRows?: string[][];
    asciiHeader?: string;
    asciiLegend?: string;
  },
): TextBlock {
  const seq = allocateSeq(state);
  return Object.assign({ id: `blk_${seq}`, seq, kind, spans }, opts);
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
