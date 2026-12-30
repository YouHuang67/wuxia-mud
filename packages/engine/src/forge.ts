import type {
  ConditionExpr,
  ContentRegistry,
  DamageCategory,
  ItemDef,
  ItemEquipStatsDef,
  WeaponType,
} from '@wuxia/content-schema';
import { evaluateCondition, formatUnmetReason } from './conditions.js';
import { clampInt } from './formulas.js';
import { nextInt } from './prng.js';
import type { GameEvent, TextBlock } from './protocol-types.js';
import type {
  CustomWeaponInfixKind,
  CustomWeaponSpec,
  CustomWeaponSuffixStat,
  GameState,
  PlayerState,
} from './state-types.js';
import { createTextBlock, isNpcKilled, pushRecentLog } from './state-utils.js';

export const CUSTOM_WEAPON_ITEM_ID = 'custom_weapon_player';
export const FORGE_MIN_EXP = 150_000;
export const FORGE_BASE_GOLD_COST = 20_000;
export const REFORGE_EXP_CAP = 900_000;
export const REFORGE_GOLD_CAP = 180_000;

export const FORGE_PREFIXES: readonly string[] = [
  '青锋', '冷月', '流云', '听雨', '断浪', '惊鸿', '寒梅', '秋水', '霜华', '孤星',
  '松风', '竹影', '碧落', '残阳', '飞雪', '裂石', '破晓', '惊雷', '疾风', '沧澜',
  '浮光', '凌霄', '沉渊', '碎星', '踏雪', '赤霄', '幽篁', '墨玉', '星河', '逐月',
  '清霜', '紫电', '苍冥', '长虹', '叠浪', '朔风', '冰川', '炽焰', '霜刃', '凝碧',
  '灵犀', '承影', '太阿', '干将', '龙渊', '太虚', '苍穹', '归墟', '天罡', '无极',
];

const INFIX_DEFS: readonly {
  kind: CustomWeaponInfixKind;
  name: string;
  minVal: number;
  maxVal: number;
}[] = [
  { kind: 'zhuixing', name: '追星', minVal: 6, maxVal: 20 },
  { kind: 'liufeng', name: '流风', minVal: 4, maxVal: 14 },
  { kind: 'guiyuan', name: '归元', minVal: 6, maxVal: 18 },
  { kind: 'handu', name: '寒毒', minVal: 10, maxVal: 32 },
];

const SUFFIX_STATS: readonly CustomWeaponSuffixStat[] = ['str', 'agi', 'int', 'bon', 'face'];

const SUFFIX_LABELS: Record<CustomWeaponSuffixStat, string> = {
  str: '臂力',
  agi: '敏捷',
  int: '悟性',
  bon: '根骨',
  face: '容貌',
};

const WEAPON_TYPE_DAMAGE_CATEGORY: Record<WeaponType, DamageCategory> = {
  sword: 'pierce',
  blade: 'slash',
  staff: 'blunt',
  whip: 'generic',
};

// Code-point encoded clean-room blocked substrings for custom weapon naming (avoids literal IP terms in src/)
const BLOCKED_WEAPON_NAME_SEQUENCES: readonly (readonly number[])[] = [
  [0x5c60, 0x9f99], // 2-char classic saber IP
  [0x501a, 0x5929], // 2-char classic sword IP
  [0x6253, 0x72d7], // 2-char classic staff IP
  [0x7384, 0x94c1], // 2-char blocked iron IP
  [0x8f6f, 0x732c], // 2-char blocked vest IP
  [0x8475, 0x82b1], // 2-char blocked manual IP
  [0x8f9f, 0x90aa], // 2-char blocked sword IP
  [0x72ec, 0x5b64], // 2-char blocked sword IP
  [0x964d, 0x9f99], // 2-char blocked palm IP
  [0x4e5d, 0x9634], // 2-char blocked manual IP
  [0x4e5d, 0x9633], // 2-char blocked manual IP
  [0x83dc, 0x82b1], // 2-char blocked manual IP
];

const BLOCKED_WEAPON_TERMS: readonly string[] = BLOCKED_WEAPON_NAME_SEQUENCES.map((seq) =>
  String.fromCharCode(...seq),
);

const BASE_NAME_REGEX = /^[\u4e00-\u9fff]{2,4}$/;

export function validateCustomWeaponBaseName(rawName: string): { ok: boolean; normalized: string; reason?: string } {
  const normalized = rawName.trim();
  if (!BASE_NAME_REGEX.test(normalized)) {
    return {
      ok: false,
      normalized,
      reason: '神兵本名须为 2 至 4 个纯简体汉字（不可含标点、数字或空格）。',
    };
  }
  for (const term of BLOCKED_WEAPON_TERMS) {
    if (normalized.includes(term)) {
      return {
        ok: false,
        normalized,
        reason: '该兵刃名讳犯江湖忌讳，请另拟原创名号。',
      };
    }
  }
  return { ok: true, normalized };
}

export function formatCustomWeaponDisplayName(spec: CustomWeaponSpec): string {
  return `${spec.prefixName}·${spec.baseName}`;
}

export function formatCustomWeaponSummary(spec: CustomWeaponSpec): string {
  const infixDesc =
    spec.infixKind === 'zhuixing'
      ? `追星(命中+${spec.infixValue})`
      : spec.infixKind === 'liufeng'
        ? `流风(闪避+${spec.infixValue})`
        : spec.infixKind === 'guiyuan'
          ? `归元(命中回内+${spec.infixValue})`
          : `寒毒(命中概率致毒${spec.infixValue}/合)`;
  const suffixDesc = `${SUFFIX_LABELS[spec.suffixStat]}+${spec.suffixValue}`;
  return `【${formatCustomWeaponDisplayName(spec)}】攻+${spec.atk} · ${infixDesc} · ${suffixDesc}`;
}

export function deriveCustomWeaponItemDef(spec: CustomWeaponSpec): ItemDef {
  const equipStats: ItemEquipStatsDef = {
    atk: spec.atk,
  };
  if (spec.infixKind === 'zhuixing') {
    equipStats.hit = spec.infixValue;
  } else if (spec.infixKind === 'liufeng') {
    equipStats.eva = spec.infixValue;
  }
  equipStats[spec.suffixStat] = (equipStats[spec.suffixStat] ?? 0) + spec.suffixValue;

  const infixText =
    spec.infixKind === 'zhuixing'
      ? `附「追星」铭纹，命中 +${spec.infixValue}`
      : spec.infixKind === 'liufeng'
        ? `附「流风」铭纹，闪避 +${spec.infixValue}`
        : spec.infixKind === 'guiyuan'
          ? `附「归元」铭纹，直接命中时回补内力 +${spec.infixValue}`
          : `附「寒毒」铭纹，直接命中时有概率令敌中毒（每合损血 ${spec.infixValue}）`;

  return {
    id: spec.id,
    name: formatCustomWeaponDisplayName(spec),
    desc: `剑炉亲铸神兵（攻 +${spec.atk}），${infixText}，另增${SUFFIX_LABELS[spec.suffixStat]} +${spec.suffixValue}。`,
    type: 'weapon',
    key_item: false,
    stackable: false,
    price: 0,
    droppable: false,
    sellable: false,
    burnable: false,
    usable_in_combat: false,
    usable_out_of_combat: false,
    consumable: false,
    equip_slot: 'weapon',
    weapon_type: spec.weaponType,
    damage_category: WEAPON_TYPE_DAMAGE_CATEGORY[spec.weaponType],
    equip_stats: equipStats,
  };
}

/**
 * Single source of truth for resolving player-owned item definitions ([ENG-V100-03]):
 * Transparently resolves the dynamic `custom_weapon_player` alongside static ContentRegistry items.
 */
export function resolvePlayerItemDef(
  player: PlayerState,
  reg: ContentRegistry,
  itemId: string,
): ItemDef | undefined {
  if (itemId === CUSTOM_WEAPON_ITEM_ID && player.customWeapon) {
    return deriveCustomWeaponItemDef(player.customWeapon);
  }
  return reg.getItem(itemId);
}

export function computeReforgeRequirements(reforgeCount: number): {
  minExp: number;
  goldCost: number;
} {
  const safeCount = Math.max(0, Math.floor(reforgeCount));
  return {
    minExp: Math.min(REFORGE_EXP_CAP, 200_000 + safeCount * 150_000),
    goldCost: Math.min(REFORGE_GOLD_CAP, 30_000 + safeCount * 25_000),
  };
}

function rollCustomWeaponSpec(
  state: GameState,
  weaponType: WeaponType,
  baseName: string,
  reforgeCount: number,
  reg: ContentRegistry,
): CustomWeaponSpec {
  // Bounded progression formula ([V100-WA-D1-03]): exp + reforge + luck smoothly scales tier without mid-game endgame spikes
  const effectiveLuck = clampInt(
    state.player.baseLuc + state.player.donateTimes,
    0,
    reg.balance.character.luck_cap,
  );
  const baseIdx =
    Math.floor(Math.sqrt(Math.max(0, state.player.exp) / 1500)) +
    Math.min(6, reforgeCount * 2);
  const randSpan = Math.min(6, Math.floor(effectiveLuck / 25)) + 5; // rolls 0..(luckTier + 4)

  const rPrefix = nextInt(state.rngState, randSpan);
  state.rngState = rPrefix.next;
  const prefixIndex = clampInt(baseIdx + rPrefix.value, 0, FORGE_PREFIXES.length - 1);
  const prefixName = FORGE_PREFIXES[prefixIndex] ?? '青锋';
  const atk = clampInt(55 + Math.round((prefixIndex / (FORGE_PREFIXES.length - 1)) * 90), 55, 145);

  const rInfix = nextInt(state.rngState, INFIX_DEFS.length);
  state.rngState = rInfix.next;
  const infixDef = INFIX_DEFS[rInfix.value] ?? INFIX_DEFS[0]!;
  const infixRange = Math.max(1, infixDef.maxVal - infixDef.minVal + 1);
  const rInfixVal = nextInt(state.rngState, infixRange);
  state.rngState = rInfixVal.next;
  const qualityBias = Math.floor((prefixIndex / (FORGE_PREFIXES.length - 1)) * Math.floor(infixRange / 3));
  const infixValue = clampInt(infixDef.minVal + rInfixVal.value + qualityBias, infixDef.minVal, infixDef.maxVal);

  const rSuffix = nextInt(state.rngState, SUFFIX_STATS.length);
  state.rngState = rSuffix.next;
  const suffixStat = SUFFIX_STATS[rSuffix.value] ?? 'str';
  const rSuffixVal = nextInt(state.rngState, 7);
  state.rngState = rSuffixVal.next;
  const suffixValue = clampInt(2 + rSuffixVal.value, 2, 8);

  return {
    id: CUSTOM_WEAPON_ITEM_ID,
    weaponType,
    baseName,
    prefixIndex,
    prefixName,
    infixKind: infixDef.kind,
    infixName: infixDef.name,
    infixValue,
    suffixStat,
    suffixValue,
    atk,
    reforgeCount,
  };
}

export interface ForgeActionOutcome {
  accepted: boolean;
  rejectReason?: string;
  events: GameEvent[];
  textBlocks: TextBlock[];
}

const FORGE_TRIAL_HINT = '需先通过剑炉试炼（与谷口试剑人交谈并切磋胜出）';

export function formatForgeConditionUnmetReason(
  state: GameState,
  cond: ConditionExpr | null | undefined,
  reg: ContentRegistry,
): string | undefined {
  if (!cond || evaluateCondition(state, cond, reg)) return undefined;
  if ('type' in cond && cond.type === 'flag') {
    return FORGE_TRIAL_HINT;
  }
  const raw = formatUnmetReason(state, cond, reg);
  if (!raw || raw === '需先完成前置试炼/剧情') {
    return FORGE_TRIAL_HINT;
  }
  return raw.replace('需先完成前置试炼/剧情', FORGE_TRIAL_HINT);
}

function findForgeSmithInRoom(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
): { ok: true; npcName: string } | { ok: false; reason: string } {
  const curNode = reg.getNode(state.currentNodeId);
  const npc = reg.getNpc(npcId);
  if (!curNode || !npc || !curNode.npcs.includes(npcId) || isNpcKilled(state, npcId)) {
    return { ok: false, reason: '此处并无铸剑名师可开炉锻兵。' };
  }
  if (!npc.forge_smith) {
    return { ok: false, reason: `【${npc.name}】不谙神兵锻造之法。` };
  }
  if (npc.forge_condition && !evaluateCondition(state, npc.forge_condition, reg)) {
    return {
      ok: false,
      reason: formatForgeConditionUnmetReason(state, npc.forge_condition, reg) ?? FORGE_TRIAL_HINT,
    };
  }
  return { ok: true, npcName: npc.name };
}

export function forgeCustomWeaponInPlace(
  state: GameState,
  npcId: string,
  weaponType: WeaponType,
  rawBaseName: string,
  reg: ContentRegistry,
  syncCaps: (st: GameState, r: ContentRegistry) => void,
): ForgeActionOutcome {
  if (state.activeCombat) {
    return { accepted: false, rejectReason: '战斗中无法开炉铸兵。', events: [], textBlocks: [] };
  }
  const smithCheck = findForgeSmithInRoom(state, npcId, reg);
  if (!smithCheck.ok) {
    return { accepted: false, rejectReason: smithCheck.reason, events: [], textBlocks: [] };
  }
  if (state.player.customWeapon) {
    return {
      accepted: false,
      rejectReason: '你已拥有本命神兵，想换属性请改用「重铸」。',
      events: [],
      textBlocks: [],
    };
  }
  const nameCheck = validateCustomWeaponBaseName(rawBaseName);
  if (!nameCheck.ok) {
    return {
      accepted: false,
      rejectReason: nameCheck.reason ?? '神兵本名不合规范。',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.exp < FORGE_MIN_EXP) {
    return {
      accepted: false,
      rejectReason: `实战经验不足（初铸神兵需实战经验 ≥ ${FORGE_MIN_EXP}，当前 ${state.player.exp}）。`,
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.gold < FORGE_BASE_GOLD_COST) {
    return {
      accepted: false,
      rejectReason: `银两不足（初铸神兵需 ${FORGE_BASE_GOLD_COST} 两，现有 ${state.player.gold} 两）。`,
      events: [],
      textBlocks: [],
    };
  }

  state.player.gold -= FORGE_BASE_GOLD_COST;
  const spec = rollCustomWeaponSpec(state, weaponType, nameCheck.normalized, 0, reg);
  state.player.customWeapon = spec;
  state.player.pendingCustomWeapon = null;

  const alreadyInInv = state.inventory.some((e) => e.itemId === CUSTOM_WEAPON_ITEM_ID);
  const maxSlots = reg.balance.character.max_inventory_slots;
  let toOverflow = false;
  if (!alreadyInInv) {
    if (state.inventory.length < maxSlots) {
      state.inventory.push({ itemId: CUSTOM_WEAPON_ITEM_ID, quantity: 1 });
    } else {
      state.overflowStash.push({ itemId: CUSTOM_WEAPON_ITEM_ID, quantity: 1 });
      toOverflow = true;
    }
  }
  if (!toOverflow && state.player.equippedGear.weapon === null) {
    state.player.equippedGear.weapon = CUSTOM_WEAPON_ITEM_ID;
  }
  syncCaps(state, reg);

  const summary = formatCustomWeaponSummary(spec);
  const overflowNote = toOverflow ? '（背包已满，已暂存于临时存放，请腾位领回）' : '';
  const msg = `炉火冲天，【${smithCheck.npcName}】为你淬炼出本命神兵 ${summary}！${overflowNote}`;
  pushRecentLog(state, msg);

  return {
    accepted: true,
    events: [
      { type: 'STAT_CHANGED', summary: `gold -${FORGE_BASE_GOLD_COST}` },
      { type: 'ITEM_CHANGED', itemId: CUSTOM_WEAPON_ITEM_ID, delta: 1, ...(toOverflow ? { toOverflow: true } : {}) },
    ],
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }])],
  };
}

export function reforgeCustomWeaponInPlace(
  state: GameState,
  npcId: string,
  weaponType: WeaponType | undefined,
  rawBaseName: string | undefined,
  reg: ContentRegistry,
): ForgeActionOutcome {
  if (state.activeCombat) {
    return { accepted: false, rejectReason: '战斗中无法重铸神兵。', events: [], textBlocks: [] };
  }
  const smithCheck = findForgeSmithInRoom(state, npcId, reg);
  if (!smithCheck.ok) {
    return { accepted: false, rejectReason: smithCheck.reason, events: [], textBlocks: [] };
  }
  const current = state.player.customWeapon;
  if (!current) {
    return { accepted: false, rejectReason: '尚未铸造本命神兵，请先初铸。', events: [], textBlocks: [] };
  }
  if (state.player.pendingCustomWeapon) {
    return {
      accepted: false,
      rejectReason: '炉中还有一把重铸新兵待你选择（保留旧兵或换用新兵）。',
      events: [],
      textBlocks: [],
    };
  }

  let nextName = current.baseName;
  if (rawBaseName !== undefined && rawBaseName.trim().length > 0) {
    const nameCheck = validateCustomWeaponBaseName(rawBaseName);
    if (!nameCheck.ok) {
      return {
        accepted: false,
        rejectReason: nameCheck.reason ?? '神兵本名不合规范。',
        events: [],
        textBlocks: [],
      };
    }
    nextName = nameCheck.normalized;
  }

  const req = computeReforgeRequirements(current.reforgeCount);
  if (state.player.exp < req.minExp) {
    return {
      accepted: false,
      rejectReason: `实战经验不足（本次重铸需实战经验 ≥ ${req.minExp}，当前 ${state.player.exp}）。`,
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.gold < req.goldCost) {
    return {
      accepted: false,
      rejectReason: `银两不足（本次重铸需 ${req.goldCost} 两，现有 ${state.player.gold} 两）。`,
      events: [],
      textBlocks: [],
    };
  }

  state.player.gold -= req.goldCost;
  const candidate = rollCustomWeaponSpec(
    state,
    weaponType ?? current.weaponType,
    nextName,
    current.reforgeCount + 1,
    reg,
  );
  state.player.pendingCustomWeapon = candidate;

  const msg = [
    `【${smithCheck.npcName}】回炉重炼完毕（花费 ${req.goldCost} 两），请对比旧兵与新兵后选择：`,
    `· 旧兵：${formatCustomWeaponSummary(current)}`,
    `· 新兵：${formatCustomWeaponSummary(candidate)}`,
  ].join('\n');
  pushRecentLog(state, `剑炉重铸出炉：${formatCustomWeaponSummary(candidate)}（待选择）`);

  return {
    accepted: true,
    events: [{ type: 'STAT_CHANGED', summary: `gold -${req.goldCost}` }],
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }])],
  };
}

export function resolveReforgeInPlace(
  state: GameState,
  decision: 'keep_old' | 'use_new',
  reg: ContentRegistry,
  syncCaps: (st: GameState, r: ContentRegistry) => void,
): ForgeActionOutcome {
  if (state.activeCombat) {
    return {
      accepted: false,
      rejectReason: '战斗中无法选择重铸神兵。',
      events: [],
      textBlocks: [],
    };
  }
  const pending = state.player.pendingCustomWeapon;
  const current = state.player.customWeapon;
  if (!pending || !current) {
    return {
      accepted: false,
      rejectReason: '当前没有待选择的重铸神兵。',
      events: [],
      textBlocks: [],
    };
  }

  if (decision === 'use_new') {
    state.player.customWeapon = pending;
    state.player.pendingCustomWeapon = null;
    syncCaps(state, reg);
    const msg = `你收下新铸神兵 ${formatCustomWeaponSummary(pending)}，旧兵归炉化去。`;
    pushRecentLog(state, msg);
    return {
      accepted: true,
      events: [{ type: 'STAT_CHANGED', summary: `customWeapon=${formatCustomWeaponDisplayName(pending)}` }],
      textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }])],
    };
  }

  state.player.customWeapon = {
    ...current,
    reforgeCount: pending.reforgeCount,
  };
  state.player.pendingCustomWeapon = null;
  const msg = `你决定保留旧兵 ${formatCustomWeaponSummary(current)}，放弃本次新铸神兵。`;
  pushRecentLog(state, msg);
  return {
    accepted: true,
    events: [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }],
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'plain', text: msg }])],
  };
}
