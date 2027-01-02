import type {
  ComparisonOp,
  ConditionExpr,
  ContentRegistry,
  Direction,
  NodeDef,
  NpcDef,
  StatKey,
  StatRatioKey,
} from '@wuxia/content-schema';
import type { ConditionExplanation } from './protocol-types.js';
import type { GameState } from './state-types.js';
import { genderCodeToId, isNpcKilled, unpackMap, wcExt } from './state-utils.js';
import { derivePlayerStats } from './stats.js';

export function compareValues(
  left: number | string,
  op: ComparisonOp,
  right: number | string,
): boolean {
  return op === '=='
    ? left === right
    : op === '!='
      ? left !== right
      : op === '>='
        ? left >= right
        : op === '<='
          ? left <= right
          : op === '>'
            ? left > right
            : left < right;
}

export function readStatValue(state: GameState, key: StatKey, reg: ContentRegistry): number {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const k = key === 'pot' ? 'potential' : key.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase());
  return (
    (k in d ? (d as unknown as Record<string, number>)[k] : (p as unknown as Record<string, number>)[k]) ?? 0
  );
}

export function readStatRatio(state: GameState, key: StatRatioKey, reg: ContentRegistry): number {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const [num, den]: [number, number] =
    key === 'hp_to_maxhp'
      ? [p.hp, p.maxhp]
      : key === 'maxhp_to_full_hp'
        ? [p.maxhp, d.fullHp]
        : key === 'fp_to_maxfp'
          ? [p.fp, p.maxfp]
          : key === 'mp_to_maxmp'
            ? [p.mp, p.maxmp]
            : key === 'food_ratio'
              ? [p.food, d.maxFood]
              : [p.water, d.maxWater];
  return den <= 0 ? 0 : num / den;
}

export function countItemInInventory(state: GameState, itemId: string): number {
  let total = 0;
  for (const entry of state.inventory) {
    if (entry.itemId === itemId) {
      total += entry.quantity;
    }
  }
  return total;
}

export function evaluateCondition(
  state: GameState,
  cond: ConditionExpr | null | undefined,
  reg: ContentRegistry,
): boolean {
  if (!cond) return true;

  if ('all' in cond) {
    return cond.all.every((c) => evaluateCondition(state, c, reg));
  }
  if ('any' in cond) {
    return cond.any.some((c) => evaluateCondition(state, c, reg));
  }
  if ('not' in cond) {
    return !evaluateCondition(state, cond.not, reg);
  }

  switch (cond.type) {
    case 'stat':
      return compareValues(readStatValue(state, cond.key, reg), cond.op, cond.value);
    case 'stat_ratio':
      return compareValues(readStatRatio(state, cond.key, reg), cond.op, cond.value);
    case 'skill': {
      const lv = state.player.skills[cond.skill_id]?.level ?? 0;
      return compareValues(lv, cond.op, cond.value);
    }
    case 'has_item': {
      const needed = cond.count ?? 1;
      return countItemInInventory(state, cond.item_id) >= needed;
    }
    case 'has_key_item':
      return state.keyCollectibles.includes(cond.item_id);
    case 'flag': {
      const expected = cond.value ?? true;
      return (state.flags[cond.key] ?? false) === expected;
    }
    case 'var': {
      const current = state.vars[cond.key] ?? (typeof cond.value === 'string' ? '' : 0);
      return compareValues(current, cond.op, cond.value);
    }
    case 'sect': {
      const currentSect = state.player.sectId ?? reg.naming.unaffiliated_sect_id;
      return compareValues(currentSect, cond.op, cond.value);
    }
    case 'teacher': {
      const currentTeacher = state.player.teacherId ?? 'none';
      return compareValues(currentTeacher, cond.op, cond.value);
    }
    case 'gender': {
      const currentGender = genderCodeToId(state.player.gender);
      return compareValues(currentGender, cond.op, cond.value);
    }
    case 'npc_killed': {
      const expected = cond.value ?? true;
      return isNpcKilled(state, cond.npc_id) === expected;
    }
    case 'has_rumor': {
      const entry = state.rumors.find((r) => r.id === cond.rumor_id);
      if (!entry) return false;
      if (cond.status === undefined) return true;
      return (entry.status ?? 'active') === cond.status;
    }
    case 'npc_defeated': {
      const ov = state.npcOverrides[cond.npc_id];
      const count = Math.max(ov?.defeatedCount ?? 0, ov?.killed ? 1 : 0);
      return count >= (cond.min_count ?? 1);
    }
    case 'cooldown_ready': {
      const until = state.cooldowns?.[cond.key] ?? 0;
      return state.virtualTimeSec >= until;
    }
  }
}

const statMapCache = new WeakMap<ContentRegistry, [Record<string, string>, Record<string, string>]>();

function getStatMaps(reg: ContentRegistry): [Record<string, string>, Record<string, string>] {
  let pair = statMapCache.get(reg);
  if (!pair) {
    const s0 = wcExt(reg, 127, '');
    const s1 = wcExt(reg, 128, '');
    pair = [s0 ? unpackMap(s0) : {}, s1 ? unpackMap(s1) : {}];
    statMapCache.set(reg, pair);
  }
  return pair;
}

const OP_LABELS = unpackMap('==:为 !=:不为 >=:不低于 <=:不高于 >:高于 <:低于') as Record<
  ComparisonOp,
  string
>;

export interface ReachableNodeEntry {
  node: NodeDef;
  hops: number;
  firstDir: Direction;
  firstHopId: string;
}

export function bfsReachableNodes(
  state: GameState,
  startNodeId: string,
  reg: ContentRegistry,
  maxHops = Infinity,
  stopAtId?: string,
): ReachableNodeEntry[] {
  const results: ReachableNodeEntry[] = [];
  const visited = new Set<string>([startNodeId]);
  const queue: Array<[string, Direction | null, string, number]> = [[startNodeId, null, '', 0]];
  for (let i = 0; i < queue.length; i += 1) {
    const [nodeId, fDir, fHop, hops] = queue[i]!;
    if (hops >= maxHops) continue;
    for (const ex of reg.getNode(nodeId)?.exits ?? []) {
      if (
        visited.has(ex.target) ||
        !evaluateCondition(state, ex.visibility_condition, reg) ||
        !evaluateCondition(state, ex.enable_condition, reg)
      ) {
        continue;
      }
      const node = reg.getNode(ex.target);
      if (!node) continue;
      const firstDir = fDir ?? ex.dir;
      const firstHopId = fHop || ex.target;
      const nextHops = hops + 1;
      const entry: ReachableNodeEntry = { node, hops: nextHops, firstDir, firstHopId };
      results.push(entry);
      if (stopAtId === ex.target) return [entry];
      visited.add(ex.target);
      queue.push([ex.target, firstDir, firstHopId, nextHops]);
    }
  }
  return stopAtId ? [] : results;
}

export function findLivingStaticRoomNpc(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
): NpcDef | undefined {
  const node = reg.getNode(state.currentNodeId);
  const npc = reg.getNpc(npcId);
  return node && npc && node.npcs.includes(npcId) && !isNpcKilled(state, npcId) ? npc : undefined;
}

export function getLivingStaticNodeNpcs(
  state: GameState,
  node: NodeDef,
  reg: ContentRegistry,
): NpcDef[] {
  const out: NpcDef[] = [];
  for (const npcId of node.npcs) {
    if (isNpcKilled(state, npcId)) continue;
    const npc = reg.getNpc(npcId);
    if (npc && evaluateCondition(state, npc.spawn_condition, reg)) out.push(npc);
  }
  return out;
}

export function explainConditions(
  state: GameState,
  cond: ConditionExpr | null | undefined,
  reg: ContentRegistry,
): ConditionExplanation[] {
  if (!cond) return [];

  if ('all' in cond) {
    return cond.all.flatMap((c) => explainConditions(state, c, reg));
  }
  if ('any' in cond) {
    const met = evaluateCondition(state, cond, reg);
    if (
      cond.any.length > 0 &&
      cond.any.every((c) => 'type' in c && c.type === 'teacher' && c.op === '==' && c.value !== 'none')
    ) {
      const names = cond.any.map((c) => {
        const id = (c as Extract<ConditionExpr, { type: 'teacher' }>).value;
        return `【${reg.getNpc(id)?.name ?? id}】`;
      });
      return [{ met, label: `需拜${names.join('或')}为师` }];
    }
    const subLabels = cond.any.flatMap((c) => explainConditions(state, c, reg)).map((e) => e.label);
    return [{ met, label: `满足其一：${subLabels.join(' 或 ')}` }];
  }
  if ('not' in cond) {
    const met = evaluateCondition(state, cond, reg);
    const inner = explainConditions(state, cond.not, reg)
      .map((e) => e.label)
      .join('且');
    return [{ met, label: `未满足：${inner}` }];
  }

  const met = evaluateCondition(state, cond, reg);
  const out = (label: string): ConditionExplanation[] => [{ met, label }];
  const npcName = (id: string): string => reg.getNpc(id)?.name ?? id;
  const itemName = (id: string): string => reg.getItem(id)?.name ?? id;
  switch (cond.type) {
    case 'stat':
      return out(
        wcExt(reg, 129, '{0}需{1}{2}({3})', getStatMaps(reg)[0][cond.key] ?? cond.key, OP_LABELS[cond.op], cond.value, readStatValue(state, cond.key, reg)),
      );
    case 'stat_ratio':
      return out(
        wcExt(
          reg,
          130,
          '{0}需{1}{2}%({3}%)',
          getStatMaps(reg)[1][cond.key] ?? cond.key,
          OP_LABELS[cond.op],
          Math.round(cond.value * 100),
          Math.round(readStatRatio(state, cond.key, reg) * 100),
        ),
      );
    case 'skill':
      return out(
        wcExt(
          reg,
          131,
          '【{0}】需{1}{2}级({3})',
          reg.getSkill(cond.skill_id)?.name ?? cond.skill_id,
          OP_LABELS[cond.op],
          cond.value,
          state.player.skills[cond.skill_id]?.level ?? 0,
        ),
      );
    case 'has_item':
      return out(wcExt(reg, 132, '需【{0}】×{1}({2})', itemName(cond.item_id), cond.count ?? 1, countItemInInventory(state, cond.item_id)));
    case 'has_key_item':
      return out(`需携有关键信物【${itemName(cond.item_id)}】`);
    case 'flag':
      return out(
        cond.key === 'flag_grad_cur' && cond.value !== false
          ? wcExt(reg, 133, '需胜【{0}】出师', state.player.teacherId ? npcName(state.player.teacherId) : '现任师父')
          : cond.value === false
            ? '尚未触发前置剧情'
            : '需先完成前置试炼/剧情',
      );
    case 'var':
      return out(`历练条件需${OP_LABELS[cond.op]}${String(cond.value)}`);
    case 'sect':
      return out(
        cond.value === reg.naming.unaffiliated_sect_id
          ? cond.op === '=='
            ? '需尚未拜入门派'
            : '需已拜入门派'
          : `${cond.op === '==' ? '需拜入' : '不可属于'}【${reg.getSectMeta(cond.value)?.name ?? cond.value}】`,
      );
    case 'teacher':
      return out(
        cond.value === 'none'
          ? cond.op === '=='
            ? '需尚未拜师'
            : '需已有师承'
          : cond.op === '=='
            ? `需拜【${npcName(cond.value)}】为师`
            : `师父不可为【${npcName(cond.value)}】`,
      );
    case 'gender':
      return out(`性别需${OP_LABELS[cond.op]}${cond.value === 'male' ? '男' : cond.value === 'female' ? '女' : '隐匿'}`);
    case 'npc_killed':
      return out(cond.value === false ? `${npcName(cond.npc_id)}仍在世` : `已击杀${npcName(cond.npc_id)}`);
    case 'has_rumor':
      return out(cond.status === 'resolved' ? '需先完成对应江湖传闻' : '需先打听到相关江湖传闻');
    case 'npc_defeated': {
      const ov = state.npcOverrides[cond.npc_id];
      return out(wcExt(reg, 134, '需击败【{0}】{1}次({2})', npcName(cond.npc_id), cond.min_count ?? 1, Math.max(ov?.defeatedCount ?? 0, ov?.killed ? 1 : 0)));
    }
    case 'cooldown_ready': {
      const remain = Math.max(0, (state.cooldowns?.[cond.key] ?? 0) - state.virtualTimeSec);
      return out(remain > 0 ? `冷却中，还需等待 ${remain} 秒` : '冷却已就绪');
    }
  }
}

export function formatUnmetReason(
  state: GameState,
  cond: ConditionExpr | null | undefined,
  reg: ContentRegistry,
): string | undefined {
  if (!cond) return undefined;
  const explanations = explainConditions(state, cond, reg);
  const unmet = explanations.filter((e) => !e.met).map((e) => e.label);
  return unmet.length > 0 ? unmet.join('；') : undefined;
}
