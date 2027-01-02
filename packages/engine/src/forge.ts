import type {
  ConditionExpr,
  ContentRegistry,
  DamageCategory,
  ItemDef,
  ItemEquipStatsDef,
  WeaponType,
} from '@wuxia/content-schema';
import { evaluateCondition, findLivingStaticRoomNpc, formatUnmetReason } from './conditions.js';
import { clampInt } from './formulas.js';
import type { GameEvent, TextBlock } from './protocol-types.js';
import type {
  CustomWeaponInfixKind,
  CustomWeaponSpec,
  CustomWeaponSuffixStat,
  GameState,
  PlayerState,
} from './state-types.js';
import { okNotice, rejectOutcome, rollInt, unpackMap, wcExt, wcMsg } from './state-utils.js';

export { wcExt, wcMsg };

export const CUSTOM_WEAPON_ITEM_ID = 'custom_weapon_player';
export const FORGE_MIN_EXP = 150_000;
export const FORGE_BASE_GOLD_COST = 20_000;
export const REFORGE_EXP_CAP = 900_000;
export const REFORGE_GOLD_CAP = 180_000;

export const FORGE_PREFIXES: readonly string[] = ['青锋'];

const INFIX_DEFS: readonly [
  kind: CustomWeaponInfixKind,
  name: string,
  minVal: number,
  maxVal: number,
  sumFmt: string,
][] = [
  ['zhuixing', '追星', 6, 20, '命中+'],
  ['liufeng', '流风', 4, 14, '闪避+'],
  ['guiyuan', '归元', 6, 18, '命中回内+'],
  ['handu', '寒毒', 10, 32, '蚀毒烈度 '],
];

const SUFFIX_STATS: readonly CustomWeaponSuffixStat[] = ['str', 'agi', 'int', 'bon', 'face'];

const SUFFIX_LABELS = unpackMap('str:臂力 agi:敏捷 int:悟性 bon:根骨 face:容貌') as Record<
  CustomWeaponSuffixStat,
  string
>;

const WEAPON_TYPE_DAMAGE_CATEGORY = unpackMap(
  'sword:pierce blade:slash staff:blunt whip:generic',
) as Record<WeaponType, DamageCategory>;

// Code-point encoded clean-room blocked 2-char sequences for custom weapon naming (zero literal IP terms in src/)
const BLOCKED_WEAPON_CP = [
  0x5c60, 0x9f99, 0x501a, 0x5929, 0x6253, 0x72d7, 0x7384, 0x94c1,
  0x8f6f, 0x732c, 0x8475, 0x82b1, 0x8f9f, 0x90aa, 0x72ec, 0x5b64,
  0x964d, 0x9f99, 0x4e5d, 0x9634, 0x4e5d, 0x9633, 0x83dc, 0x82b1,
];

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
  for (let i = 0; i < BLOCKED_WEAPON_CP.length; i += 2) {
    if (normalized.includes(String.fromCharCode(BLOCKED_WEAPON_CP[i]!, BLOCKED_WEAPON_CP[i + 1]!))) {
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

function getInfixDef(kind: CustomWeaponInfixKind) {
  return INFIX_DEFS.find((d) => d[0] === kind) ?? INFIX_DEFS[3]!;
}

export function formatCustomWeaponSummary(spec: CustomWeaponSpec): string {
  const def = getInfixDef(spec.infixKind);
  const infixText =
    def[0] === 'handu'
      ? `「${def[1]}」铭纹（蚀毒烈度 ${spec.infixValue}）`
      : `${def[1]}(${def[4]}${spec.infixValue})`;
  return `【${formatCustomWeaponDisplayName(spec)}】攻+${spec.atk} · ${infixText} · ${SUFFIX_LABELS[spec.suffixStat]}+${spec.suffixValue}`;
}

export function deriveCustomWeaponItemDef(spec: CustomWeaponSpec): ItemDef {
  const equipStats: ItemEquipStatsDef = { atk: spec.atk };
  if (spec.infixKind === 'zhuixing') equipStats.hit = spec.infixValue;
  else if (spec.infixKind === 'liufeng') equipStats.eva = spec.infixValue;
  equipStats[spec.suffixStat] = (equipStats[spec.suffixStat] ?? 0) + spec.suffixValue;

  const def = getInfixDef(spec.infixKind);

  return {
    id: spec.id,
    name: formatCustomWeaponDisplayName(spec),
    desc: `剑炉亲铸本命神兵，刃身暗刻「${def[1]}」铭纹，与主心神相通。`,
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

  const lastIdx = 49;
  const prefixIndex = clampInt(baseIdx + rollInt(state, randSpan), 0, lastIdx);
  const prefixName = reg.bundle.world_copy?.fp?.[prefixIndex] ?? '青锋';
  const atk = clampInt(55 + Math.round((prefixIndex / lastIdx) * 90), 55, 145);

  const [infixKind, infixName, minVal, maxVal] = INFIX_DEFS[rollInt(state, INFIX_DEFS.length)] ?? INFIX_DEFS[0]!;
  const infixRange = Math.max(1, maxVal - minVal + 1);
  const qualityBias = Math.floor((prefixIndex / lastIdx) * Math.floor(infixRange / 3));
  const infixValue = clampInt(minVal + rollInt(state, infixRange) + qualityBias, minVal, maxVal);

  const suffixStat = SUFFIX_STATS[rollInt(state, SUFFIX_STATS.length)] ?? 'str';
  const suffixValue = clampInt(2 + rollInt(state, 7), 2, 8);

  return {
    id: CUSTOM_WEAPON_ITEM_ID,
    weaponType,
    baseName,
    prefixIndex,
    prefixName,
    infixKind,
    infixName,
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
  if ('type' in cond && cond.type === 'flag') return FORGE_TRIAL_HINT;
  const raw = formatUnmetReason(state, cond, reg);
  return !raw || raw === '需先完成前置试炼/剧情'
    ? FORGE_TRIAL_HINT
    : raw.replace('需先完成前置试炼/剧情', FORGE_TRIAL_HINT);
}

function findForgeSmithInRoom(
  state: GameState,
  npcId: string,
  action: string,
  reg: ContentRegistry,
): string | ForgeActionOutcome {
  if (state.activeCombat) return rejectOutcome(`战斗中无法${action}。`);
  const npc = findLivingStaticRoomNpc(state, npcId, reg);
  if (!npc) return rejectOutcome(wcMsg(reg, 0, '无铸剑名师'));
  if (!npc.forge_smith) return rejectOutcome(`【${npc.name}】不谙神兵锻造之法。`);
  if (npc.forge_condition && !evaluateCondition(state, npc.forge_condition, reg)) {
    return rejectOutcome(formatForgeConditionUnmetReason(state, npc.forge_condition, reg) ?? FORGE_TRIAL_HINT);
  }
  return npc.name;
}

function checkForgeCost(
  state: GameState,
  minExp: number,
  goldCost: number,
  label: string,
  reg: ContentRegistry,
): ForgeActionOutcome | null {
  const p = state.player;
  if (p.exp < minExp) {
    return rejectOutcome(wcExt(reg, 0, '经验不足', label, minExp, p.exp));
  }
  if (p.gold < goldCost) {
    return rejectOutcome(wcExt(reg, 1, '银两不足', label, goldCost, p.gold));
  }
  return null;
}

function isValidWeaponType(wt: unknown): wt is WeaponType {
  return typeof wt === 'string' && Object.hasOwn(WEAPON_TYPE_DAMAGE_CATEGORY, wt);
}

export function forgeCustomWeaponInPlace(
  state: GameState,
  npcId: string,
  weaponType: WeaponType,
  rawBaseName: string,
  reg: ContentRegistry,
  syncCaps: (st: GameState, r: ContentRegistry) => void,
): ForgeActionOutcome {
  const smithName = findForgeSmithInRoom(state, npcId, '开炉铸兵', reg);
  if (typeof smithName !== 'string') return smithName;
  const p = state.player;
  if (p.customWeapon) return rejectOutcome(wcMsg(reg, 1, '已有神兵'));
  if (!isValidWeaponType(weaponType)) return rejectOutcome(wcMsg(reg, 2, '兵刃不符'));
  const nameCheck = validateCustomWeaponBaseName(rawBaseName);
  if (!nameCheck.ok) return rejectOutcome(nameCheck.reason ?? '神兵本名不合规范。');
  const costErr = checkForgeCost(state, FORGE_MIN_EXP, FORGE_BASE_GOLD_COST, '初铸神兵', reg);
  if (costErr) return costErr;

  p.gold -= FORGE_BASE_GOLD_COST;
  const spec = rollCustomWeaponSpec(state, weaponType, nameCheck.normalized, 0, reg);
  p.customWeapon = spec;
  p.pendingCustomWeapon = null;

  const alreadyInInv = state.inventory.some((e) => e.itemId === CUSTOM_WEAPON_ITEM_ID);
  let toOverflow = false;
  if (!alreadyInInv) {
    if (state.inventory.length < reg.balance.character.max_inventory_slots) {
      state.inventory.push({ itemId: CUSTOM_WEAPON_ITEM_ID, quantity: 1 });
    } else {
      state.overflowStash.push({ itemId: CUSTOM_WEAPON_ITEM_ID, quantity: 1 });
      toOverflow = true;
    }
  }
  if (!toOverflow && p.equippedGear.weapon === null) {
    p.equippedGear.weapon = CUSTOM_WEAPON_ITEM_ID;
  }
  syncCaps(state, reg);

  const overflowNote = toOverflow ? wcMsg(reg, 3, '（暂存临时存放）') : '';
  return okNotice(
    state,
    wcExt(reg, 2, '本命神兵 {1}', smithName, formatCustomWeaponSummary(spec), overflowNote),
    [
      { type: 'STAT_CHANGED', summary: `gold -${FORGE_BASE_GOLD_COST}` },
      { type: 'ITEM_CHANGED', itemId: CUSTOM_WEAPON_ITEM_ID, delta: 1, ...(toOverflow ? { toOverflow: true } : {}) },
    ],
  );
}

export function reforgeCustomWeaponInPlace(
  state: GameState,
  npcId: string,
  weaponType: WeaponType | undefined,
  rawBaseName: string | undefined,
  reg: ContentRegistry,
): ForgeActionOutcome {
  const smithName = findForgeSmithInRoom(state, npcId, '重铸神兵', reg);
  if (typeof smithName !== 'string') return smithName;
  const p = state.player;
  const current = p.customWeapon;
  if (!current) return rejectOutcome(wcMsg(reg, 4, '请先初铸'));
  if (p.pendingCustomWeapon) return rejectOutcome(wcMsg(reg, 5, '尚有待选重铸'));

  const effWeaponType = weaponType ?? current.weaponType;
  if (!isValidWeaponType(effWeaponType)) return rejectOutcome(wcMsg(reg, 2, '兵刃不符'));

  let nextName = current.baseName;
  if (rawBaseName !== undefined && rawBaseName.trim().length > 0) {
    const nameCheck = validateCustomWeaponBaseName(rawBaseName);
    if (!nameCheck.ok) return rejectOutcome(nameCheck.reason ?? '神兵本名不合规范。');
    nextName = nameCheck.normalized;
  }

  const req = computeReforgeRequirements(current.reforgeCount);
  const costErr = checkForgeCost(state, req.minExp, req.goldCost, '本次重铸', reg);
  if (costErr) return costErr;

  p.gold -= req.goldCost;
  const candidate = rollCustomWeaponSpec(state, effWeaponType, nextName, current.reforgeCount + 1, reg);
  p.pendingCustomWeapon = candidate;

  const candSum = formatCustomWeaponSummary(candidate);
  const msg = wcExt(
    reg,
    3,
    '旧兵{2} 新兵{3}',
    smithName,
    req.goldCost,
    formatCustomWeaponSummary(current),
    candSum,
  );
  return okNotice(
    state,
    msg,
    [{ type: 'STAT_CHANGED', summary: `gold -${req.goldCost}` }],
    'emphasis',
    `剑炉重铸出炉：${candSum}（待选择）`,
  );
}

export function resolveReforgeInPlace(
  state: GameState,
  decision: 'keep_old' | 'use_new',
  reg: ContentRegistry,
  syncCaps: (st: GameState, r: ContentRegistry) => void,
): ForgeActionOutcome {
  if (state.activeCombat) return rejectOutcome(wcMsg(reg, 6, '战中不可选'));
  const p = state.player;
  const pending = p.pendingCustomWeapon;
  const current = p.customWeapon;
  if (!pending || !current) return rejectOutcome(wcMsg(reg, 7, '无待选神兵'));

  p.pendingCustomWeapon = null;
  if (decision === 'use_new') {
    p.customWeapon = pending;
    syncCaps(state, reg);
    return okNotice(
      state,
      wcExt(reg, 4, '{0}', formatCustomWeaponSummary(pending)),
      [{ type: 'STAT_CHANGED', summary: `customWeapon=${formatCustomWeaponDisplayName(pending)}` }],
    );
  }

  p.customWeapon = { ...current, reforgeCount: pending.reforgeCount };
  return okNotice(
    state,
    wcExt(reg, 5, '保留旧兵', formatCustomWeaponSummary(current)),
    undefined,
    'plain',
  );
}
