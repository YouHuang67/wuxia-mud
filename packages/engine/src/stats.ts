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
  computeMaxWater,
  computeRealmIndex,
} from './formulas.js';
import type { NpcThreatLevel } from './protocol-types.js';
import type { GameState, PlayerState, SkillSlotKey } from './state-types.js';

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

  const basicSkill =
    slot === 'weapon'
      ? (weaponType ? (reg.getBasicSkillForSlot('weapon', weaponType) ?? null) : null)
      : (reg.getBasicSkillForSlot(slot) ?? null);

  const basicLevel = basicSkill ? (player.skills[basicSkill.id]?.level ?? 0) : 0;

  if (!equippedSkill) {
    return {
      slot,
      equippedSkillId: null,
      basicSkill,
      activeSkill: basicSkill,
      basicLevel,
      specialLevel: 0,
      effectiveLevel: computeEffectiveSkillLevel(basicLevel, 0),
      degraded: false,
    };
  }

  const learned = player.skills[equippedSkill.id];
  const specialLevel = learned?.level ?? 0;

  // Reject incompatible categories defensively even in loaded saves.
  if (!isSkillAllowedInSlot(equippedSkill, slot)) {
    return {
      slot,
      equippedSkillId,
      basicSkill,
      activeSkill: basicSkill,
      basicLevel,
      specialLevel: 0,
      effectiveLevel: computeEffectiveSkillLevel(basicLevel, 0),
      degraded: true,
      mismatchWarning: '所配武功与该槽位不配套，暂按基本功出招（点「自动配招」可一键修正）。',
    };
  }

  // If the equipped skill itself is a basic skill, avoid double-counting it as basic + special.
  if (equippedSkill.is_basic) {
    if (slot === 'weapon' && (!hasWeapon || equippedSkill.weapon_type !== weaponType)) {
      return {
        slot,
        equippedSkillId,
        basicSkill,
        activeSkill: basicSkill,
        basicLevel,
        specialLevel: 0,
        effectiveLevel: computeEffectiveSkillLevel(basicLevel, 0),
        degraded: true,
        mismatchWarning: hasWeapon
          ? '所持兵刃与当前兵刃武功不配套，暂按当前兵刃基本功出招。'
          : '未装备对应兵刃，当前兵刃武功无法施展（去「行囊」装备即可）。',
      };
    }
    if (slot === 'parry' && equippedSkill.slot_category !== 'parry') {
      return {
        slot,
        equippedSkillId,
        basicSkill,
        activeSkill: basicSkill,
        basicLevel,
        specialLevel: 0,
        effectiveLevel: computeEffectiveSkillLevel(basicLevel, 0),
        degraded: true,
        mismatchWarning: '基本攻击武功不可充当招架，暂按基本招架应敌（点「自动配招」可一键修正）。',
      };
    }
    return {
      slot,
      equippedSkillId,
      basicSkill: equippedSkill,
      activeSkill: equippedSkill,
      basicLevel: specialLevel,
      specialLevel: 0,
      effectiveLevel: computeEffectiveSkillLevel(specialLevel, 0),
      degraded: false,
    };
  }

  // Strict weapon-type mismatch check for weapon slot
  if (slot === 'weapon') {
    if (!hasWeapon) {
      return {
        slot,
        equippedSkillId,
        basicSkill: null,
        activeSkill: null,
        basicLevel: 0,
        specialLevel: 0,
        effectiveLevel: 0,
        degraded: true,
        mismatchWarning: '未装备对应兵刃，所配兵刃武功无法施展（去「行囊」装备或点「自动配招」即可）。',
      };
    }
    if (equippedSkill.weapon_type !== weaponType) {
      return {
        slot,
        equippedSkillId,
        basicSkill,
        activeSkill: basicSkill,
        basicLevel,
        specialLevel: 0,
        effectiveLevel: computeEffectiveSkillLevel(basicLevel, 0),
        degraded: true,
        mismatchWarning: '所持兵刃与当前兵刃武功不配套，暂按基本功出招（换对应兵刃或点「自动配招」即可）。',
      };
    }
  }

  // Strict parry matching rule (020 - Game_Battler 1.rb:313-328):
  // Base level is ALWAYS basic_parry, and when parry_requires_matching_attack is true,
  // BOTH weapon type AND active attack skill ID must match!
  if (slot === 'parry') {
    if (equippedSkill.parry_requires_matching_attack) {
      const needsUnarmed = equippedSkill.weapon_type === null;
      if (needsUnarmed && hasWeapon) {
        return {
          slot,
          equippedSkillId,
          basicSkill,
          activeSkill: basicSkill,
          basicLevel,
          specialLevel: 0,
          effectiveLevel: computeEffectiveSkillLevel(basicLevel, 0),
          degraded: true,
          mismatchWarning: '手持兵刃时无法用空手武功招架，暂按基本招架应敌（点「自动配招」可一键修正）。',
        };
      }
      if (!needsUnarmed && (!hasWeapon || equippedSkill.weapon_type !== weaponType)) {
        return {
          slot,
          equippedSkillId,
          basicSkill,
          activeSkill: basicSkill,
          basicLevel,
          specialLevel: 0,
          effectiveLevel: computeEffectiveSkillLevel(basicLevel, 0),
          degraded: true,
          mismatchWarning: '所持兵刃与招架武功不配套，暂按基本招架应敌（换对应兵刃或点「自动配招」即可）。',
        };
      }
      if (activeAttackSkill !== undefined && activeAttackSkill?.id !== equippedSkill.id) {
        return {
          slot,
          equippedSkillId,
          basicSkill,
          activeSkill: basicSkill,
          basicLevel,
          specialLevel: 0,
          effectiveLevel: computeEffectiveSkillLevel(basicLevel, 0),
          degraded: true,
          mismatchWarning: '招架武功需与当前主攻武功配套，点「自动配招」可一键修正。',
        };
      }
    }

    return {
      slot,
      equippedSkillId,
      basicSkill,
      activeSkill: equippedSkill,
      basicLevel,
      specialLevel,
      effectiveLevel: computeEffectiveSkillLevel(basicLevel, specialLevel),
      degraded: false,
    };
  }

  const reqBasicId = equippedSkill.required_basic;
  const effectiveBasicLevel = reqBasicId
    ? (player.skills[reqBasicId]?.level ?? 0)
    : basicLevel;

  return {
    slot,
    equippedSkillId,
    basicSkill: reqBasicId ? (reg.getSkill(reqBasicId) ?? basicSkill) : basicSkill,
    activeSkill: equippedSkill,
    basicLevel: effectiveBasicLevel,
    specialLevel,
    effectiveLevel: computeEffectiveSkillLevel(effectiveBasicLevel, specialLevel),
    degraded: false,
  };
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

  // 2) Sum equipped gear bonuses across all 8 equipment slots (via resolvePlayerItemDef for custom weapon support)
  const equip = { atk: 0, pdef: 0, hit: 0, eva: 0, str: 0, agi: 0, int: 0, bon: 0, face: 0 };
  for (const itemId of Object.values(player.equippedGear)) {
    if (!itemId) continue;
    const item = resolvePlayerItemDef(player, reg, itemId);
    if (!item?.equip_stats) continue;
    const es = item.equip_stats;
    equip.atk += es.atk ?? 0;
    equip.pdef += es.pdef ?? 0;
    equip.hit += es.hit ?? 0;
    equip.eva += es.eva ?? 0;
    equip.str += es.str ?? 0;
    equip.agi += es.agi ?? 0;
    equip.int += es.int ?? 0;
    equip.bon += es.bon ?? 0;
    equip.face += es.face ?? 0;
  }

  const str = computeDerivedStat(player.baseStr, 0, equip.str + passive.str, 0, cap);
  const agi = computeDerivedStat(player.baseAgi, 0, equip.agi + passive.agi, 0, cap);
  const intStat = computeDerivedStat(player.baseInt, 0, equip.int + passive.int, 0, cap);
  const bon = computeDerivedStat(player.baseBon, 0, equip.bon + passive.bon, 0, cap);
  const face = computeDerivedStat(player.baseFac, 0, equip.face + passive.face, 0, cap);
  const luck = clampInt(player.baseLuc + player.donateTimes, 0, luckCap);

  const weaponItem = getEquippedWeaponItem(player, reg);
  const weaponType = weaponItem?.weapon_type ?? null;
  const hasWeapon = weaponType !== null;

  const unarmedSlot = resolveEffectiveSlotSkill(player, 'unarmed', reg, weaponType);
  const weaponSlot = resolveEffectiveSlotSkill(player, 'weapon', reg, weaponType);
  const attackSlot = hasWeapon ? weaponSlot : unarmedSlot;

  const slots: Record<SkillSlotKey, EffectiveSlotSkill> = {
    unarmed: unarmedSlot,
    weapon: weaponSlot,
    dodge: resolveEffectiveSlotSkill(player, 'dodge', reg, weaponType),
    force: resolveEffectiveSlotSkill(player, 'force', reg, weaponType),
    parry: resolveEffectiveSlotSkill(player, 'parry', reg, weaponType, attackSlot.activeSkill),
    magic: resolveEffectiveSlotSkill(player, 'magic', reg, weaponType),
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
  const fullFp = computeFullFp(slots.force.effectiveLevel, player.exp, player.age, player.baseBon);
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
  };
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
  p.maxfp = clampInt(p.maxfp, 0, energyCap);
  const fpBreakthroughFloor = derived.fullFp > 0 ? 10 : 0;
  p.fp = clampInt(p.fp, 0, Math.max(fpBreakthroughFloor, p.maxfp * breakthroughMult, p.maxfp));
  const maxFpPlus = Math.min(p.maxfp, Math.floor(derived.slots.force.effectiveLevel / 2));
  p.fpPlus = clampInt(p.fpPlus, 0, Math.max(0, maxFpPlus));
  p.maxmp = clampInt(p.maxmp, 0, energyCap);
  const mpBreakthroughFloor = derived.fullMp > 0 ? 10 : 0;
  p.mp = clampInt(p.mp, 0, Math.max(mpBreakthroughFloor, p.maxmp * breakthroughMult, p.maxmp));
  const maxMpPlus = Math.min(p.maxmp, Math.floor(derived.slots.magic.effectiveLevel / 2));
  p.mpPlus = clampInt(p.mpPlus, 0, Math.max(0, maxMpPlus));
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

  if (cat === 'weapon') {
    if (eq.weapon === null && derived.hasWeapon && derived.weaponType === skillDef.weapon_type) {
      eq.weapon = skillId;
      equippedSlots.push('weapon');
      if (eq.parry === null && isSkillAllowedInSlot(skillDef, 'parry')) {
        eq.parry = skillId;
        equippedSlots.push('parry');
      }
    }
  } else if (cat === 'unarmed') {
    if (eq.unarmed === null) {
      eq.unarmed = skillId;
      equippedSlots.push('unarmed');
      if (!derived.hasWeapon && eq.parry === null && isSkillAllowedInSlot(skillDef, 'parry')) {
        eq.parry = skillId;
        equippedSlots.push('parry');
      }
    }
  } else if (eq[cat] === null) {
    eq[cat] = skillId;
    equippedSlots.push(cat);
  }

  if (equippedSlots.length > 0) {
    syncPlayerDerivedCaps(state, reg);
  }
  return equippedSlots;
}

export function deriveNpcCombatProfile(npc: NpcDef, reg: ContentRegistry): NpcCombatProfile {
  const cs = npc.combat_stats;
  const weaponItem = cs.equipped_weapon_id ? (reg.getItem(cs.equipped_weapon_id) ?? null) : null;
  const weaponType = weaponItem?.weapon_type ?? null;
  const hasWeapon = weaponType !== null;

  const resolveNpcSlot = (
    slot: SkillSlotKey,
    activeAttackSkill?: SkillDef | null,
  ): { eff: number; skill: SkillDef | null } => {
    const eqId = cs.equipped_skills[slot] ?? null;
    const eqSkill = eqId ? (reg.getSkill(eqId) ?? null) : null;
    const basicSkill =
      slot === 'weapon'
        ? (weaponType ? (reg.getBasicSkillForSlot('weapon', weaponType) ?? null) : null)
        : (reg.getBasicSkillForSlot(slot) ?? null);
    const basicLv = basicSkill ? (cs.skill_levels[basicSkill.id] ?? 0) : 0;

    if (!eqSkill || !isSkillAllowedInSlot(eqSkill, slot)) {
      return { eff: computeEffectiveSkillLevel(basicLv, 0), skill: basicSkill };
    }
    const lv = cs.skill_levels[eqSkill.id] ?? 0;
    if (eqSkill.is_basic) {
      if (slot === 'parry' && eqSkill.slot_category !== 'parry') {
        return { eff: computeEffectiveSkillLevel(basicLv, 0), skill: basicSkill };
      }
      return { eff: computeEffectiveSkillLevel(lv, 0), skill: eqSkill };
    }
    if (slot === 'weapon' && (!hasWeapon || eqSkill.weapon_type !== weaponType)) {
      return { eff: computeEffectiveSkillLevel(basicLv, 0), skill: basicSkill };
    }
    if (slot === 'parry') {
      if (eqSkill.parry_requires_matching_attack) {
        const weaponMatches = eqSkill.weapon_type === null ? !hasWeapon : (hasWeapon && eqSkill.weapon_type === weaponType);
        if (!weaponMatches || (activeAttackSkill !== undefined && activeAttackSkill?.id !== eqSkill.id)) {
          return { eff: computeEffectiveSkillLevel(basicLv, 0), skill: basicSkill };
        }
      }
      return { eff: computeEffectiveSkillLevel(basicLv, lv), skill: eqSkill };
    }
    const reqBasicLv = eqSkill.required_basic ? (cs.skill_levels[eqSkill.required_basic] ?? 0) : basicLv;
    return { eff: computeEffectiveSkillLevel(reqBasicLv, lv), skill: eqSkill };
  };

  const attackRes = hasWeapon ? resolveNpcSlot('weapon') : resolveNpcSlot('unarmed');
  const dodgeRes = resolveNpcSlot('dodge');
  const parryRes = resolveNpcSlot('parry', attackRes.skill);
  const forceRes = resolveNpcSlot('force');

  const compositeRealmScore = computeCompositeRealmScore(
    attackRes.eff,
    dodgeRes.eff,
    parryRes.eff,
  );
  const realmIndex = computeRealmIndex(compositeRealmScore);
  const realmTitle = reg.getRealmTitle(realmIndex);
  const damageCategory: DamageCategory =
    attackRes.skill?.damage_category ?? weaponItem?.damage_category ?? (hasWeapon ? 'slash' : 'blunt');

  return {
    hasWeapon,
    weaponType,
    attackEffLv: attackRes.eff,
    dodgeEffLv: dodgeRes.eff,
    parryEffLv: parryRes.eff,
    forceEffLv: forceRes.eff,
    attackSkill: attackRes.skill,
    dodgeSkill: dodgeRes.skill,
    parrySkill: parryRes.skill,
    forceSkill: forceRes.skill,
    damageCategory,
    compositeRealmScore,
    realmIndex,
    realmTitle,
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

  let bestAttackEff = d.attackSlot.effectiveLevel;
  let bestDodgeEff = d.slots.dodge.effectiveLevel;
  const basicParrySkill = reg.getBasicSkillForSlot('parry');
  const basicParryLv = basicParrySkill ? (player.skills[basicParrySkill.id]?.level ?? 0) : 0;
  let bestParryEff = Math.max(
    d.slots.parry.effectiveLevel,
    computeEffectiveSkillLevel(basicParryLv, 0),
  );

  for (const [skillId, learned] of Object.entries(player.skills)) {
    if (learned.level < 1) continue;
    const sk = reg.getSkill(skillId);
    if (!sk) continue;

    if (sk.slot_category === 'unarmed' || sk.slot_category === 'weapon') {
      const eff = sk.is_basic
        ? computeEffectiveSkillLevel(learned.level, 0)
        : computeEffectiveSkillLevel(
            sk.required_basic ? (player.skills[sk.required_basic]?.level ?? 0) : 0,
            learned.level,
          );
      if (eff > bestAttackEff) bestAttackEff = eff;
    } else if (sk.slot_category === 'dodge') {
      const eff = sk.is_basic
        ? computeEffectiveSkillLevel(learned.level, 0)
        : computeEffectiveSkillLevel(
            sk.required_basic ? (player.skills[sk.required_basic]?.level ?? 0) : 0,
            learned.level,
          );
      if (eff > bestDodgeEff) bestDodgeEff = eff;
    }

    if (!sk.is_basic && isSkillAllowedInSlot(sk, 'parry')) {
      const parryEff = computeEffectiveSkillLevel(basicParryLv, learned.level);
      if (parryEff > bestParryEff) bestParryEff = parryEff;
    }
  }

  const insightComposite = computeCompositeRealmScore(bestAttackEff, bestDodgeEff, bestParryEff);
  const observerRealmIndex = Math.max(d.realmIndex, computeRealmIndex(insightComposite));

  const div = reg.balance.combat.kf_power_divisor;
  const cs = npc.combat_stats;
  const npcPower =
    (computeKfPower(profile.attackEffLv, cs.agi, cs.exp, div) +
      computeKfPower(profile.dodgeEffLv, cs.int, cs.exp, div) +
      computeKfPower(profile.parryEffLv, cs.str, cs.exp, div)) /
    3;
  const currentAvgPower =
    (computeKfPower(d.attackSlot.effectiveLevel, d.agi, player.exp, div) +
      computeKfPower(d.slots.dodge.effectiveLevel, d.int, player.exp, div) +
      computeKfPower(d.slots.parry.effectiveLevel, d.str, player.exp, div)) /
    3;
  const insightAvgPower =
    (computeKfPower(bestAttackEff, d.agi, player.exp, div) +
      computeKfPower(bestDodgeEff, d.int, player.exp, div) +
      computeKfPower(bestParryEff, d.str, player.exp, div)) /
    3;

  const playerPower = Math.max(1, currentAvgPower, insightAvgPower);
  const powerRatio = npcPower / playerPower;
  const hpRatio = cs.full_hp / Math.max(1, d.fullHp);
  const realmGap = profile.realmIndex - observerRealmIndex;

  if (realmGap >= 12 || (realmGap >= 2 && powerRatio >= 50)) {
    return {
      known: false,
      threatLevel: 'overwhelming',
      displayLabel: '不可估量',
      perceivedRealmIndex: null,
      detailHint: '实力悬殊，远非敌手',
      duelWarning: '对方实力与你悬殊过大，生死决斗几乎必败，建议先切磋试探或继续练功。',
    };
  }

  if (
    realmGap >= 5 ||
    (realmGap >= 2 && (powerRatio >= 12 || (powerRatio >= 8 && hpRatio >= 1.5)))
  ) {
    return {
      known: false,
      threatLevel: 'high_gap',
      displayLabel: '看不透深浅',
      perceivedRealmIndex: null,
      detailHint: '实力远高于你',
      duelWarning: '对方实力远高于你，生死决斗胜算极低，建议先切磋试探或继续练功。',
    };
  }

  return {
    known: true,
    threatLevel: 'normal',
    displayLabel: profile.realmTitle,
    perceivedRealmIndex: profile.realmIndex,
  };
}
