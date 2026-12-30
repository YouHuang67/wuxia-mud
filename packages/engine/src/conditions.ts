import type {
  ComparisonOp,
  ConditionExpr,
  ContentRegistry,
  StatKey,
  StatRatioKey,
} from '@wuxia/content-schema';
import type { ConditionExplanation } from './protocol-types.js';
import type { GameState } from './state-types.js';
import { genderCodeToId, isNpcKilled } from './state-utils.js';
import { derivePlayerStats } from './stats.js';

export function compareValues(
  left: number | string,
  op: ComparisonOp,
  right: number | string,
): boolean {
  switch (op) {
    case '==':
      return left === right;
    case '!=':
      return left !== right;
    case '>=':
      return left >= right;
    case '<=':
      return left <= right;
    case '>':
      return left > right;
    case '<':
      return left < right;
  }
}

export function readStatValue(state: GameState, key: StatKey, reg: ContentRegistry): number {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  switch (key) {
    case 'hp':
      return p.hp;
    case 'maxhp':
      return p.maxhp;
    case 'full_hp':
      return d.fullHp;
    case 'fp':
      return p.fp;
    case 'maxfp':
      return p.maxfp;
    case 'full_fp':
      return d.fullFp;
    case 'mp':
      return p.mp;
    case 'maxmp':
      return p.maxmp;
    case 'full_mp':
      return d.fullMp;
    case 'food':
      return p.food;
    case 'max_food':
      return d.maxFood;
    case 'water':
      return p.water;
    case 'max_water':
      return d.maxWater;
    case 'exp':
      return p.exp;
    case 'pot':
      return p.potential;
    case 'gold':
      return p.gold;
    case 'morals':
      return p.morals;
    case 'age':
      return p.age;
    case 'str':
      return d.str;
    case 'agi':
      return d.agi;
    case 'int':
      return d.int;
    case 'bon':
      return d.bon;
    case 'base_str':
      return p.baseStr;
    case 'base_agi':
      return p.baseAgi;
    case 'base_int':
      return p.baseInt;
    case 'base_bon':
      return p.baseBon;
    case 'face':
      return d.face;
    case 'luck':
      return d.luck;
    case 'atk':
      return d.atk;
    case 'pdef':
      return d.pdef;
    case 'hit':
      return d.hit;
    case 'eva':
      return d.eva;
    case 'realm_index':
      return d.realmIndex;
  }
}

export function readStatRatio(state: GameState, key: StatRatioKey, reg: ContentRegistry): number {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const safeRatio = (num: number, den: number): number => (den <= 0 ? 0 : num / den);
  switch (key) {
    case 'hp_to_maxhp':
      return safeRatio(p.hp, p.maxhp);
    case 'maxhp_to_full_hp':
      return safeRatio(p.maxhp, d.fullHp);
    case 'fp_to_maxfp':
      return safeRatio(p.fp, p.maxfp);
    case 'mp_to_maxmp':
      return safeRatio(p.mp, p.maxmp);
    case 'food_ratio':
      return safeRatio(p.food, d.maxFood);
    case 'water_ratio':
      return safeRatio(p.water, d.maxWater);
  }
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

const STAT_LABELS: Record<StatKey, string> = {
  hp: '气血',
  maxhp: '气血上限',
  full_hp: '全盛气血',
  fp: '内力',
  maxfp: '内力上限',
  full_fp: '内力极值',
  mp: '法力',
  maxmp: '法力上限',
  full_mp: '法力极值',
  food: '饱食',
  max_food: '饱食上限',
  water: '饮水',
  max_water: '饮水上限',
  exp: '实战经验',
  pot: '潜能',
  gold: '银两',
  morals: '道德',
  age: '年龄',
  str: '臂力',
  agi: '敏捷',
  int: '悟性',
  bon: '根骨',
  base_str: '初始臂力',
  base_agi: '初始敏捷',
  base_int: '初始悟性',
  base_bon: '初始根骨',
  face: '容貌',
  luck: '福缘',
  atk: '攻击力',
  pdef: '防御力',
  hit: '命中',
  eva: '闪避',
  realm_index: '武学境界',
};

const STAT_RATIO_LABELS: Record<StatRatioKey, string> = {
  hp_to_maxhp: '气血比例',
  maxhp_to_full_hp: '内伤健康度',
  fp_to_maxfp: '内力比例',
  mp_to_maxmp: '真气比例',
  food_ratio: '饱食比例',
  water_ratio: '饮水比例',
};

const OP_LABELS: Record<ComparisonOp, string> = {
  '==': '为',
  '!=': '不为',
  '>=': '不低于',
  '<=': '不高于',
  '>': '高于',
  '<': '低于',
};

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
    const teacherConds: Array<Extract<ConditionExpr, { type: 'teacher' }>> = [];
    for (const c of cond.any) {
      if ('type' in c && c.type === 'teacher' && c.op === '==' && c.value !== 'none') {
        teacherConds.push(c);
      } else {
        teacherConds.length = 0;
        break;
      }
    }
    if (cond.any.length > 0 && teacherConds.length === cond.any.length) {
      const names = teacherConds.map((c) => `【${reg.getNpc(c.value)?.name ?? c.value}】`);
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
  switch (cond.type) {
    case 'stat': {
      const cur = readStatValue(state, cond.key, reg);
      return [{ met, label: `${STAT_LABELS[cond.key]}需${OP_LABELS[cond.op]}${cond.value}（当前${cur}）` }];
    }
    case 'stat_ratio': {
      const curPct = Math.round(readStatRatio(state, cond.key, reg) * 100);
      const targetPct = Math.round(cond.value * 100);
      return [{ met, label: `${STAT_RATIO_LABELS[cond.key]}需${OP_LABELS[cond.op]}${targetPct}%（当前${curPct}%）` }];
    }
    case 'skill': {
      const skillName = reg.getSkill(cond.skill_id)?.name ?? cond.skill_id;
      const cur = state.player.skills[cond.skill_id]?.level ?? 0;
      return [{ met, label: `【${skillName}】需${OP_LABELS[cond.op]}${cond.value}级（当前${cur}级）` }];
    }
    case 'has_item': {
      const itemName = reg.getItem(cond.item_id)?.name ?? cond.item_id;
      const need = cond.count ?? 1;
      const cur = countItemInInventory(state, cond.item_id);
      return [{ met, label: `需持有【${itemName}】×${need}（当前${cur}）` }];
    }
    case 'has_key_item': {
      const itemName = reg.getItem(cond.item_id)?.name ?? cond.item_id;
      return [{ met, label: `需携有关键信物【${itemName}】` }];
    }
    case 'flag':
      return [{ met, label: cond.value === false ? '尚未触发前置剧情' : '需先完成前置试炼/剧情' }];
    case 'var':
      return [{ met, label: `历练条件需${OP_LABELS[cond.op]}${String(cond.value)}` }];
    case 'sect': {
      if (cond.value === reg.naming.unaffiliated_sect_id) {
        return [{ met, label: cond.op === '==' ? '需尚未拜入门派' : '需已拜入门派' }];
      }
      const sectName = reg.getSectMeta(cond.value)?.name ?? cond.value;
      return [{ met, label: cond.op === '==' ? `需拜入【${sectName}】` : `不可属于【${sectName}】` }];
    }
    case 'teacher': {
      if (cond.value === 'none') {
        return [{ met, label: cond.op === '==' ? '需尚未拜师' : '需已有师承' }];
      }
      const teacherName = reg.getNpc(cond.value)?.name ?? cond.value;
      return [{ met, label: cond.op === '==' ? `需拜【${teacherName}】为师` : `师父不可为【${teacherName}】` }];
    }
    case 'gender': {
      const gLabel = cond.value === 'male' ? '男' : cond.value === 'female' ? '女' : '隐匿';
      return [{ met, label: `性别需${OP_LABELS[cond.op]}${gLabel}` }];
    }
    case 'npc_killed': {
      const npcName = reg.getNpc(cond.npc_id)?.name ?? cond.npc_id;
      return [{ met, label: cond.value === false ? `${npcName}仍在世` : `已击杀${npcName}` }];
    }
    case 'has_rumor':
      return [
        {
          met,
          label: cond.status === 'resolved' ? '需先完成对应江湖传闻' : '需先打听到相关江湖传闻',
        },
      ];
    case 'npc_defeated': {
      const npcName = reg.getNpc(cond.npc_id)?.name ?? cond.npc_id;
      const need = cond.min_count ?? 1;
      const ov = state.npcOverrides[cond.npc_id];
      const cur = Math.max(ov?.defeatedCount ?? 0, ov?.killed ? 1 : 0);
      return [{ met, label: `需击败【${npcName}】至少 ${need} 次（当前 ${cur} 次）` }];
    }
    case 'cooldown_ready': {
      const until = state.cooldowns?.[cond.key] ?? 0;
      const remain = Math.max(0, until - state.virtualTimeSec);
      return [{ met, label: remain > 0 ? `冷却中，还需等待 ${remain} 秒` : '冷却已就绪' }];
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
