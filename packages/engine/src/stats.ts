import type {
  ContentRegistry,
  DamageCategory,
  ItemDef,
  NpcDef,
  SkillDef,
  WeaponType,
} from '@wuxia/content-schema';
import { resolvePlayerItemDef } from './forge.js';
import {
  clampInt,
  computeCompositeRealmScore,
  computeDerivedStat,
  computeEffectiveSkillLevel,
  computeFullFp,
  computeFullHp,
  computeFullMp,
  computeHitWeightIndex,
  computeKfPower,
  computeMaxFood,
  computeMaxFpPlus,
  computeMaxWater,
  computeRealmIndex,
} from './formulas.js';
import type { NpcThreatLevel, SkillTier } from './protocol-types.js';
import type { GameState, PlayerState, SkillSlotKey } from './state-types.js';

export interface CrossSectMasterySummary {
  excessCount: number;
  bon: number;
  agi: number;
  str: number;
  int: number;
  extraFullHp: number;
  extraFullFp: number;
  idlePotPct: number;
  activePotPct: number;
}

export function deriveSkillTier(def: SkillDef): SkillTier {
  if (def.is_basic) return 0;
  const cat = def.slot_category;
  if (cat === 'knowledge') return 2;
  const c = def.combat_modifiers;
  const sum = c.kf_ap + c.kf_dp + c.kf_pp + c.kf_damage + c.kf_force;
  if (cat === 'dodge') return sum >= 34 ? 3 : sum >= 20 ? 2 : 1;
  if (cat === 'force') return sum < 30 ? 1 : sum >= 50 ? 3 : 2;
  return sum >= 110 ? 3 : sum >= 70 ? 2 : 1;
}

const MASTERY_DECAY = [1, 0.75, 0.55, 0.4, 0.3, 0.2, 0.15, 0.1];
const MASTERY_TIER_W = [0, 0.6, 0.85, 1];
const MASTERY_CATS = 'force dodge unarmed weapon'.split(' ');

export function hasCrossSectCatchup(
  player: PlayerState,
  skillDef: SkillDef,
  oldLevel: number,
  reg: ContentRegistry,
): boolean {
  const cat = skillDef.slot_category;
  if (skillDef.is_basic || !MASTERY_CATS.includes(cat)) return false;
  for (const [sid, learned] of Object.entries(player.skills)) {
    if (learned.level <= oldLevel) continue;
    const other = reg.getSkill(sid);
    if (other && !other.is_basic && other.slot_category === cat) return true;
  }
  return false;
}

export function computeCrossSectMastery(player: PlayerState, reg: ContentRegistry): CrossSectMasterySummary {
  const buckets: number[][] = [[], [], [], []];
  for (const [skillId, learned] of Object.entries(player.skills)) {
    if (learned.level < 20) continue;
    const def = reg.getSkill(skillId);
    const idx = def && !def.is_basic ? MASTERY_CATS.indexOf(def.slot_category) : -1;
    if (idx >= 0) buckets[idx]!.push(learned.level * MASTERY_TIER_W[deriveSkillTier(def!)]!);
  }
  let excessCount = 0;
  const [sForce, sDodge, sUnarmed, sWeapon] = buckets.map((list) => {
    if (list.length <= 1) return 0;
    list.sort((a, b) => b - a);
    excessCount += list.length - 1;
    let sum = 0;
    for (let k = 1; k < list.length; k += 1) sum += list[k]! * MASTERY_DECAY[Math.min(k - 1, 7)]!;
    return sum;
  }) as [number, number, number, number];
  const sTotal = sForce + sDodge + sUnarmed + sWeapon;
  const sat = (s: number, c: number, h = 240): number => (s <= 0 ? 0 : Math.floor((c * s) / (s + h)));
  return {
    excessCount,
    bon: sat(sForce, 16),
    agi: sat(sDodge, 16),
    str: sat(sUnarmed, 16),
    int: sat(sWeapon, 16),
    extraFullHp: sat(sForce, 300),
    extraFullFp: sat(sForce, 800),
    idlePotPct: sat(sTotal, 30, 850),
    activePotPct: sat(sTotal, 20, 850),
  };
}

export interface EffectiveSlotSkill {
  slot: SkillSlotKey;
  equippedSkillId: string | null;
  basicSkill: SkillDef | null;
  activeSkill: SkillDef | null;
  basicLevel: number;
  specialLevel: number;
  effectiveLevel: number;
  degraded: boolean;
  mismatchWarning?: string;
}

export interface PlayerDerivedStats {
  str: number;
  agi: number;
  int: number;
  bon: number;
  face: number;
  luck: number;
  atk: number;
  pdef: number;
  hit: number;
  eva: number;
  weaponItem: ItemDef | null;
  weaponType: WeaponType | null;
  hasWeapon: boolean;
  slots: Record<SkillSlotKey, EffectiveSlotSkill>;
  attackSlot: EffectiveSlotSkill;
  compositeRealmScore: number;
  realmIndex: number;
  realmTitle: string;
  hitWeightIndex: number;
  fullHp: number;
  fullFp: number;
  fullMp: number;
  maxFood: number;
  maxWater: number;
  damageCategory: DamageCategory;
  sectHpBonus: number;
  facePassiveBonus: number;
  passiveLifestealRatio: number;
  passiveSummaries: string[];
  mastery: CrossSectMasterySummary;
}

export interface NpcCombatProfile {
  hasWeapon: boolean;
  weaponType: WeaponType | null;
  attackEffLv: number;
  dodgeEffLv: number;
  parryEffLv: number;
  forceEffLv: number;
  attackSkill: SkillDef | null;
  dodgeSkill: SkillDef | null;
  parrySkill: SkillDef | null;
  forceSkill: SkillDef | null;
  damageCategory: DamageCategory;
  compositeRealmScore: number;
  realmIndex: number;
  realmTitle: string;
}

export function isUnaffiliatedSect(sectId: string | null, reg: ContentRegistry): boolean {
  return sectId === null || sectId === reg.naming.unaffiliated_sect_id;
}

export function isActiveSectForce(
  slot: EffectiveSlotSkill,
): slot is EffectiveSlotSkill & { activeSkill: SkillDef } {
  return Boolean(slot.activeSkill && !slot.activeSkill.is_basic && slot.specialLevel > 0);
}

export function getEquippedWeaponItem(player: PlayerState, reg: ContentRegistry): ItemDef | null {
  const weaponId = player.equippedGear.weapon;
  if (!weaponId) return null;
  return resolvePlayerItemDef(player, reg, weaponId) ?? null;
}

export function isSkillAllowedInSlot(skill: SkillDef, slot: SkillSlotKey): boolean {
  if (slot === 'parry') {
    return (
      skill.slot_category === 'parry' ||
      skill.slot_category === 'unarmed' ||
      skill.slot_category === 'weapon'
    );
  }
  return skill.slot_category === slot;
}

export function isParryWeaponMatched(
  skill: SkillDef,
  hasWeapon: boolean,
  weaponType: WeaponType | null,
): boolean {
  return skill.weapon_type === null ? !hasWeapon : hasWeapon && skill.weapon_type === weaponType;
}

export function resolveEffectiveSlotSkill(
  player: PlayerState,
  slot: SkillSlotKey,
  reg: ContentRegistry,
  weaponType: WeaponType | null,
  activeAttackSkill?: SkillDef | null,
): EffectiveSlotSkill {
  const equippedSkillId = player.equippedSkills[slot];
  const equippedSkill = equippedSkillId ? (reg.getSkill(equippedSkillId) ?? null) : null;
  const hasWeapon = weaponType !== null;

  const basicSkill = reg.getBasicSkillForSlot(slot, weaponType) ?? null;

  const basicLevel = basicSkill ? (player.skills[basicSkill.id]?.level ?? 0) : 0;
  const mk = (
    activeSkill: SkillDef | null,
    specialLv: number,
    degraded: boolean,
    mismatchWarning?: string,
    bSkill: SkillDef | null = basicSkill,
    bLv = basicLevel,
    eqId: string | null = equippedSkillId,
  ): EffectiveSlotSkill => ({
    slot,
    equippedSkillId: eqId,
    basicSkill: bSkill,
    activeSkill,
    basicLevel: bLv,
    specialLevel: specialLv,
    effectiveLevel: computeEffectiveSkillLevel(bLv, specialLv),
    degraded,
    ...(mismatchWarning ? { mismatchWarning } : {}),
  });

  if (!equippedSkill) return mk(basicSkill, 0, false, undefined, basicSkill, basicLevel, null);

  const learned = player.skills[equippedSkill.id];
  const specialLevel = learned?.level ?? 0;

  if (!isSkillAllowedInSlot(equippedSkill, slot)) {
    return mk(basicSkill, 0, true, '所配武功与该槽位不配套，暂按基本功出招（点「自动配招」可一键修正）。');
  }

  if (equippedSkill.is_basic) {
    if (slot === 'weapon' && (!hasWeapon || equippedSkill.weapon_type !== weaponType)) {
      return mk(
        basicSkill,
        0,
        true,
        hasWeapon
          ? '所持兵刃与当前兵刃武功不配套，暂按当前兵刃基本功出招。'
          : '未装备对应兵刃，当前兵刃武功无法施展（去「行囊」装备即可）。',
      );
    }
    if (slot === 'parry' && equippedSkill.slot_category !== 'parry') {
      return mk(basicSkill, 0, true, '基本攻击武功不可充当招架，暂按基本招架应敌（点「自动配招」可一键修正）。');
    }
    return mk(equippedSkill, 0, false, undefined, equippedSkill, specialLevel);
  }

  if (slot === 'weapon') {
    if (!hasWeapon) {
      return mk(null, 0, true, '未装备对应兵刃，所配兵刃武功无法施展（去「行囊」装备或点「自动配招」即可）。', null, 0);
    }
    if (equippedSkill.weapon_type !== weaponType) {
      return mk(basicSkill, 0, true, '所持兵刃与当前兵刃武功不配套，暂按基本功出招（换对应兵刃或点「自动配招」即可）。');
    }
  }

  if (slot === 'parry') {
    if (equippedSkill.parry_requires_matching_attack) {
      const needsUnarmed = equippedSkill.weapon_type === null;
      if (needsUnarmed && hasWeapon) {
        return mk(basicSkill, 0, true, '手持兵刃时无法用空手武功招架，暂按基本招架应敌（点「自动配招」可一键修正）。');
      }
      if (!needsUnarmed && (!hasWeapon || equippedSkill.weapon_type !== weaponType)) {
        return mk(basicSkill, 0, true, '所持兵刃与招架武功不配套，暂按基本招架应敌（换对应兵刃或点「自动配招」即可）。');
      }
      if (activeAttackSkill !== undefined && activeAttackSkill?.id !== equippedSkill.id) {
        return mk(basicSkill, 0, true, '招架武功需与当前主攻武功配套，点「自动配招」可一键修正。');
      }
    }
    return mk(equippedSkill, specialLevel, false);
  }

  const reqBasicId = equippedSkill.required_basic;
  const effectiveBasicLevel = reqBasicId ? (player.skills[reqBasicId]?.level ?? 0) : basicLevel;
  return mk(
    equippedSkill,
    specialLevel,
    false,
    undefined,
    reqBasicId ? (reg.getSkill(reqBasicId) ?? basicSkill) : basicSkill,
    effectiveBasicLevel,
  );
}

export function derivePlayerStats(player: PlayerState, reg: ContentRegistry): PlayerDerivedStats {
  const cap = reg.balance.character.acquired_stat_cap;
  const luckCap = reg.balance.character.luck_cap;

  // 1) Sum passive stat bonuses, HP cap bonus, and lifesteal passive from learned skills (data-driven)
  const passive = { str: 0, agi: 0, int: 0, bon: 0, face: 0 };
  let sectHpBonus = 0;
  let passiveLifestealRatio = 0;
  const passiveSummaries: string[] = [];

  const equippedSkillIdSet = new Set(
    Object.values(player.equippedSkills).filter((id): id is string => id !== null),
  );

  for (const [skillId, learned] of Object.entries(player.skills)) {
    const def = reg.getSkill(skillId);
    if (!def || learned.level <= 0) continue;

    if (def.passive_stat_bonus) {
      const { stat, divisor } = def.passive_stat_bonus;
      if (divisor > 0) {
        const bonus = Math.floor(Math.max(0, learned.level) / divisor);
        passive[stat] += bonus;
        if (stat === 'face' && bonus > 0) {
          passiveSummaries.push(`容貌 +${bonus}（${def.name}）`);
        }
      }
    }

    if (def.hp_cap_bonus) {
      const hpCfg = def.hp_cap_bonus;
      if (learned.level >= hpCfg.min_level && player.age >= hpCfg.min_age && hpCfg.divisor > 0) {
        const hpBonus = Math.floor((learned.level * player.baseBon) / hpCfg.divisor);
        if (hpBonus > 0) {
          sectHpBonus += hpBonus;
          passiveSummaries.push(`气血上限 +${hpBonus}（${def.name}）`);
        }
      }
    }

    if (def.passive_lifesteal) {
      const lsCfg = def.passive_lifesteal;
      const minLv = lsCfg.min_level ?? 1;
      const equipOk = !lsCfg.require_equipped || equippedSkillIdSet.has(skillId);
      if (learned.level >= minLv && equipOk && lsCfg.level_divisor > 0) {
        const ratio = Math.min(Math.min(0.3, lsCfg.max_ratio), learned.level / lsCfg.level_divisor);
        if (ratio > 0) {
          passiveLifestealRatio = Math.min(0.3, passiveLifestealRatio + ratio);
          passiveSummaries.push(`普攻吸血 ${Math.round(ratio * 100)}%（${def.name}）`);
        }
      }
    }
  }

  const mastery = computeCrossSectMastery(player, reg);
  sectHpBonus += mastery.extraFullHp;

  const equip = { atk: 0, pdef: 0, hit: 0, eva: 0, str: 0, agi: 0, int: 0, bon: 0, face: 0 };
  for (const itemId of Object.values(player.equippedGear)) {
    const es = itemId ? resolvePlayerItemDef(player, reg, itemId)?.equip_stats : undefined;
    if (!es) continue;
    for (const k of Object.keys(equip) as Array<keyof typeof equip>) {
      equip[k] += es[k] ?? 0;
    }
  }

  const ds = (base: number, k: keyof typeof passive): number =>
    computeDerivedStat(base, 0, equip[k] + passive[k] + (k === 'face' ? 0 : mastery[k]), 0, cap);
  const str = ds(player.baseStr, 'str');
  const agi = ds(player.baseAgi, 'agi');
  const intStat = ds(player.baseInt, 'int');
  const bon = ds(player.baseBon, 'bon');
  const face = ds(player.baseFac, 'face');
  const luck = clampInt(player.baseLuc + player.donateTimes, 0, luckCap);

  const weaponItem = getEquippedWeaponItem(player, reg);
  const weaponType = weaponItem?.weapon_type ?? null;
  const hasWeapon = weaponType !== null;
  const sl = (slot: SkillSlotKey, atk?: SkillDef | null): EffectiveSlotSkill =>
    resolveEffectiveSlotSkill(player, slot, reg, weaponType, atk);
  const unarmedSlot = sl('unarmed');
  const weaponSlot = sl('weapon');
  const attackSlot = hasWeapon ? weaponSlot : unarmedSlot;

  const slots: Record<SkillSlotKey, EffectiveSlotSkill> = {
    unarmed: unarmedSlot,
    weapon: weaponSlot,
    dodge: sl('dodge'),
    force: sl('force'),
    parry: sl('parry', attackSlot.activeSkill),
    magic: sl('magic'),
  };
  const compositeRealmScore = computeCompositeRealmScore(
    attackSlot.effectiveLevel,
    slots.dodge.effectiveLevel,
    slots.parry.effectiveLevel,
  );
  const realmIndex = computeRealmIndex(compositeRealmScore);
  const realmTitle = reg.getRealmTitle(realmIndex);
  const hitWeightIndex = computeHitWeightIndex(str, equip.atk, player.fpPlus);

  const fullHp = computeFullHp(player.maxfp, player.age, sectHpBonus);
  const fullFp = computeFullFp(slots.force.effectiveLevel, player.exp, player.age, player.baseBon, mastery.extraFullFp);
  const fullMp = computeFullMp(slots.magic.effectiveLevel, player.exp, player.age, player.baseBon);
  const maxFood = computeMaxFood(player.baseStr);
  const maxWater = computeMaxWater(player.baseStr);

  const damageCategory: DamageCategory =
    attackSlot.activeSkill?.damage_category ??
    weaponItem?.damage_category ??
    (hasWeapon ? 'slash' : 'blunt');

  return {
    str,
    agi,
    int: intStat,
    bon,
    face,
    luck,
    atk: equip.atk,
    pdef: equip.pdef,
    hit: equip.hit,
    eva: equip.eva,
    weaponItem,
    weaponType,
    hasWeapon,
    slots,
    attackSlot,
    compositeRealmScore,
    realmIndex,
    realmTitle,
    hitWeightIndex,
    fullHp,
    fullFp,
    fullMp,
    maxFood,
    maxWater,
    damageCategory,
    sectHpBonus,
    facePassiveBonus: passive.face,
    passiveLifestealRatio,
    passiveSummaries,
    mastery,
  };
}

export function applyFullHpGrowth(state: GameState, oldFullHp: number, reg: ContentRegistry): void {
  const newFullHp = derivePlayerStats(state.player, reg).fullHp;
  const hpGrowth = Math.max(0, newFullHp - oldFullHp);
  if (hpGrowth > 0) {
    state.player.fullHp = newFullHp;
    state.player.maxhp = Math.min(newFullHp, state.player.maxhp + hpGrowth);
    state.player.hp = Math.min(state.player.maxhp, state.player.hp + hpGrowth);
  }
}

export function getLearnedSkillEffLv(skills: PlayerState['skills'], sk: SkillDef, level: number): number {
  return sk.is_basic
    ? computeEffectiveSkillLevel(level, 0)
    : computeEffectiveSkillLevel(sk.required_basic ? (skills[sk.required_basic]?.level ?? 0) : 0, level);
}

export function computeBestLearnedCombatEffLevels(
  player: PlayerState,
  d: PlayerDerivedStats,
  reg: ContentRegistry,
): [bestAttackEff: number, bestDodgeEff: number, bestParryEff: number] {
  let bestAttackEff = d.attackSlot.effectiveLevel;
  let bestDodgeEff = d.slots.dodge.effectiveLevel;
  const basicParrySkill = reg.getBasicSkillForSlot('parry');
  const basicParryLv = basicParrySkill ? (player.skills[basicParrySkill.id]?.level ?? 0) : 0;
  let bestParryEff = Math.max(d.slots.parry.effectiveLevel, computeEffectiveSkillLevel(basicParryLv, 0));

  for (const [skillId, learned] of Object.entries(player.skills)) {
    if (learned.level < 1) continue;
    const sk = reg.getSkill(skillId);
    if (!sk) continue;

    if (sk.slot_category === 'unarmed' || sk.slot_category === 'weapon' || sk.slot_category === 'dodge') {
      const eff = getLearnedSkillEffLv(player.skills, sk, learned.level);
      if (sk.slot_category === 'dodge') {
        if (eff > bestDodgeEff) bestDodgeEff = eff;
      } else if (eff > bestAttackEff) {
        bestAttackEff = eff;
      }
    }

    if (!sk.is_basic && isSkillAllowedInSlot(sk, 'parry')) {
      const parryEff = computeEffectiveSkillLevel(basicParryLv, learned.level);
      if (parryEff > bestParryEff) bestParryEff = parryEff;
    }
  }

  return [bestAttackEff, bestDodgeEff, bestParryEff];
}

export function syncPlayerDerivedCaps(state: GameState, reg: ContentRegistry): PlayerDerivedStats {
  const derived = derivePlayerStats(state.player, reg);
  const p = state.player;
  const energyCap = reg.balance.character.max_energy_cap;
  p.fullHp = derived.fullHp;
  p.maxhp = clampInt(p.maxhp, 1, p.fullHp);
  p.hp = clampInt(p.hp, 0, p.maxhp);
  // AUD-11: Never clamp already-cultivated maxfp/maxmp down to derived.fullFp/fullMp
  // when unequipping or switching inner-force skills; fullFp/fullMp only cap further growth.
  // W1-D1-01: Align charge ceiling with breakthrough floor (10) when derived.fullFp > 0
  // so low-bon / Lv-1 meditation at maxfp < 5 never silently wipes accumulated qi.
  const breakthroughMult = Math.max(2, reg.balance.cultivation.meditate_breakthrough_multiplier);
  const clampEnergy = (
    maxKey: 'maxfp' | 'maxmp',
    curKey: 'fp' | 'mp',
    plusKey: 'fpPlus' | 'mpPlus',
    fullVal: number,
    effLv: number,
  ): void => {
    p[maxKey] = clampInt(p[maxKey], 0, energyCap);
    p[curKey] = clampInt(p[curKey], 0, Math.max(fullVal > 0 ? 10 : 0, p[maxKey] * breakthroughMult, p[maxKey]));
    p[plusKey] = clampInt(p[plusKey], 0, computeMaxFpPlus(p[maxKey], effLv));
  };
  clampEnergy('maxfp', 'fp', 'fpPlus', derived.fullFp, derived.slots.force.effectiveLevel);
  clampEnergy('maxmp', 'mp', 'mpPlus', derived.fullMp, derived.slots.magic.effectiveLevel);
  p.food = clampInt(p.food, 0, derived.maxFood);
  p.water = clampInt(p.water, 0, derived.maxWater);
  return derived;
}

/**
 * QoL-1: Automatically equips a newly learned non-basic special skill if its target slot is empty.
 * - Protects unarmed builds: weapon skills only auto-equip when a matching weapon is currently held.
 * - Hard lock: only links empty parry slot when THIS call filled an empty weapon/unarmed main slot.
 */
export function autoEquipNewSkillIfSlotEmpty(
  state: GameState,
  skillId: string,
  reg: ContentRegistry,
): SkillSlotKey[] {
  const skillDef = reg.getSkill(skillId);
  const learned = state.player.skills[skillId];
  if (!skillDef || !learned || learned.level < 1 || skillDef.is_basic) {
    return [];
  }
  const cat = skillDef.slot_category;
  if (cat === 'knowledge' || cat === 'magic') {
    return [];
  }

  const eq = state.player.equippedSkills;
  const derived = derivePlayerStats(state.player, reg);
  const equippedSlots: SkillSlotKey[] = [];

  if (
    eq[cat] === null &&
    (cat !== 'weapon' || (derived.hasWeapon && derived.weaponType === skillDef.weapon_type))
  ) {
    eq[cat] = skillId;
    equippedSlots.push(cat);
    if (
      (cat === 'weapon' || (cat === 'unarmed' && !derived.hasWeapon)) &&
      eq.parry === null &&
      isSkillAllowedInSlot(skillDef, 'parry')
    ) {
      eq.parry = skillId;
      equippedSlots.push('parry');
    }
  }

  if (equippedSlots.length > 0) {
    syncPlayerDerivedCaps(state, reg);
  }
  return equippedSlots;
}

export function deriveNpcCombatProfile(
  npc: NpcDef,
  reg: ContentRegistry,
  disarmed = false,
): NpcCombatProfile {
  const cs = npc.combat_stats;
  const weaponItem = !disarmed && cs.equipped_weapon_id ? (reg.getItem(cs.equipped_weapon_id) ?? null) : null;
  const weaponType = weaponItem?.weapon_type ?? null;
  const hasWeapon = weaponType !== null;

  const resolveNpcSlot = (
    slot: SkillSlotKey,
    activeAttackSkill?: SkillDef | null,
  ): [number, SkillDef | null] => {
    const eqId = cs.equipped_skills[slot] ?? null;
    const eqSkill = eqId ? (reg.getSkill(eqId) ?? null) : null;
    const basicSkill = reg.getBasicSkillForSlot(slot, weaponType) ?? null;
    const basicLv = basicSkill ? (cs.skill_levels[basicSkill.id] ?? 0) : 0;
    const fb = (): [number, SkillDef | null] => [computeEffectiveSkillLevel(basicLv, 0), basicSkill];

    if (!eqSkill || !isSkillAllowedInSlot(eqSkill, slot)) return fb();
    const lv = cs.skill_levels[eqSkill.id] ?? 0;
    if (eqSkill.is_basic) {
      return slot === 'parry' && eqSkill.slot_category !== 'parry'
        ? fb()
        : [computeEffectiveSkillLevel(lv, 0), eqSkill];
    }
    if (slot === 'weapon' && (!hasWeapon || eqSkill.weapon_type !== weaponType)) return fb();
    if (slot === 'parry') {
      if (eqSkill.parry_requires_matching_attack) {
        if (
          !isParryWeaponMatched(eqSkill, hasWeapon, weaponType) ||
          (activeAttackSkill !== undefined && activeAttackSkill?.id !== eqSkill.id)
        ) {
          return fb();
        }
      }
      return [computeEffectiveSkillLevel(basicLv, lv), eqSkill];
    }
    const reqBasicLv = eqSkill.required_basic ? (cs.skill_levels[eqSkill.required_basic] ?? 0) : basicLv;
    return [computeEffectiveSkillLevel(reqBasicLv, lv), eqSkill];
  };

  const [attackEffLv, attackSkill] = resolveNpcSlot(hasWeapon ? 'weapon' : 'unarmed');
  const [dodgeEffLv, dodgeSkill] = resolveNpcSlot('dodge');
  const [parryEffLv, parrySkill] = resolveNpcSlot('parry', attackSkill);
  const [forceEffLv, forceSkill] = resolveNpcSlot('force');

  const compositeRealmScore = computeCompositeRealmScore(attackEffLv, dodgeEffLv, parryEffLv);
  const realmIndex = computeRealmIndex(compositeRealmScore);

  return {
    hasWeapon,
    weaponType,
    attackEffLv,
    dodgeEffLv,
    parryEffLv,
    forceEffLv,
    attackSkill,
    dodgeSkill,
    parrySkill,
    forceSkill,
    damageCategory: attackSkill?.damage_category ?? weaponItem?.damage_category ?? (hasWeapon ? 'slash' : 'blunt'),
    compositeRealmScore,
    realmIndex,
    realmTitle: reg.getRealmTitle(realmIndex),
  };
}

export interface PerceivedNpcRealm {
  known: boolean;
  threatLevel: NpcThreatLevel;
  displayLabel: string;
  /** Real NPC realmIndex when known === true; strictly null when concealed ([FOG-E-03]). */
  perceivedRealmIndex: number | null;
  detailHint?: string;
  duelWarning?: string;
}

/**
 * Pure single-source-of-truth NPC realm fog resolver (#411 / #412 [FOG-E-01..E-03]):
 * - Guards against low-tier civilian false positives (powerRatio branches require realmGap >= 2).
 * - Protects experienced martial artists from sudden blindness when unequipping weapons
 *   via an O(|skills|) learned-skill insight floor.
 * - Strictly conceals true realmIndex (returns null) and never exposes raw NPC combat power.
 * - Labels avoid all 50-tier real realm titles (never collides with #47 深藏不露 / #48 深不可测).
 */
export function resolvePerceivedNpcRealm(
  player: PlayerState,
  npc: NpcDef,
  reg: ContentRegistry,
): PerceivedNpcRealm {
  const d = derivePlayerStats(player, reg);
  const profile = deriveNpcCombatProfile(npc, reg);
  const [bestAttackEff, bestDodgeEff, bestParryEff] = computeBestLearnedCombatEffLevels(player, d, reg);

  const insightComposite = computeCompositeRealmScore(bestAttackEff, bestDodgeEff, bestParryEff);
  const observerRealmIndex = Math.max(d.realmIndex, computeRealmIndex(insightComposite));

  const div = reg.balance.combat.kf_power_divisor;
  const cs = npc.combat_stats;
  const avgP = (
    a: number,
    dg: number,
    pa: number,
    s: { agi: number; int: number; str: number },
    exp: number,
  ): number =>
    (computeKfPower(a, s.agi, exp, div) + computeKfPower(dg, s.int, exp, div) + computeKfPower(pa, s.str, exp, div)) / 3;
  const npcPower = avgP(profile.attackEffLv, profile.dodgeEffLv, profile.parryEffLv, cs, cs.exp);
  const playerPower = Math.max(
    1,
    avgP(d.attackSlot.effectiveLevel, d.slots.dodge.effectiveLevel, d.slots.parry.effectiveLevel, d, player.exp),
    avgP(bestAttackEff, bestDodgeEff, bestParryEff, d, player.exp),
  );
  const powerRatio = npcPower / playerPower;
  const hpRatio = cs.full_hp / Math.max(1, d.fullHp);
  const realmGap = profile.realmIndex - observerRealmIndex;

  const concealed = (
    threatLevel: 'overwhelming' | 'high_gap',
    displayLabel: string,
    detailHint: string,
    duelWarning: string,
  ): PerceivedNpcRealm => ({ known: false, threatLevel, displayLabel, perceivedRealmIndex: null, detailHint, duelWarning });

  if (realmGap >= 12 || (realmGap >= 2 && powerRatio >= 50)) {
    return concealed('overwhelming', '不可估量', '实力悬殊，远非敌手', '对方实力与你悬殊过大，生死决斗几乎必败，建议先切磋试探或继续练功。');
  }

  if (realmGap >= 5 || (realmGap >= 2 && (powerRatio >= 12 || (powerRatio >= 8 && hpRatio >= 1.5)))) {
    return concealed('high_gap', '看不透深浅', '实力远高于你', '对方实力远高于你，生死决斗胜算极低，建议先切磋试探或继续练功。');
  }

  return {
    known: true,
    threatLevel: 'normal',
    displayLabel: profile.realmTitle,
    perceivedRealmIndex: profile.realmIndex,
  };
}
