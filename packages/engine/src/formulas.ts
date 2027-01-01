/**
 * Pure Wuxia numeric formulas aligned with 01-rmxp-hero-analysis & 03-architecture-and-mobile.
 * Strictly zero UI / zero Node / zero business content ID literals.
 */

import { nextInt, type RngState } from './prng.js';

export const MAX_STAT = 255;
export const MAX_ENERGY = 65535;
export const MAX_SKILL_LEVEL = 255;
export const MAX_REALM_INDEX = 49;
export const AGELESS_LOCK_REALM_INDEX = 43;
export const MORALS_MIDLINE = 128;

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  const floored = Math.floor(value);
  if (floored < min) return min;
  if (floored > max) return max;
  return floored;
}

export function computeFullHp(maxfp: number, age: number, sectBonus = 0): number {
  const ageTerm = (Math.min(Math.max(Math.floor(age), 14), 29) - 14) * 20;
  return Math.max(100, 100 + Math.floor(Math.max(0, maxfp) / 4) + ageTerm + Math.floor(sectBonus));
}

export function computeFullFp(fpKfLv: number, exp: number, age: number, baseBon: number): number {
  const ageTerm = (Math.min(Math.max(Math.floor(age), 14), 60) - 14) * Math.max(0, baseBon);
  const raw = Math.max(0, fpKfLv) * 10 + Math.floor(Math.max(0, exp) / 1000) + ageTerm;
  return clampInt(raw, 0, MAX_ENERGY);
}

export const computeFullMp = computeFullFp;

export function computeMaxFood(baseStr: number): number {
  return (Math.max(1, Math.floor(baseStr)) + 5) * 15;
}

export function computeMaxWater(baseStr: number): number {
  return (Math.max(1, Math.floor(baseStr)) + 4) * 15;
}

export function computeDerivedStat(
  baseValue: number,
  basicSkillLv: number,
  equipBonus: number,
  tempBonus = 0,
  cap = MAX_STAT,
): number {
  return clampInt(
    Math.floor(baseValue) + Math.floor(Math.max(0, basicSkillLv) / 10) + Math.floor(equipBonus) + Math.floor(tempBonus),
    0,
    cap,
  );
}

export function computeFaceLevel(face: number, age: number): { level: number; isChild: boolean } {
  if (age < 16) {
    return { level: 0, isChild: true };
  }
  const clamped = Math.min(Math.max(Math.floor(face) - 10, 0), 21);
  return { level: Math.floor(clamped / 3), isChild: false };
}

export function computeEffectiveSkillLevel(basicLv: number, specialLv: number): number {
  return Math.floor(Math.max(0, basicLv) / 2) + Math.max(0, specialLv);
}

export function computeCompositeRealmScore(
  attackEffLv: number,
  dodgeEffLv: number,
  parryEffLv: number,
): number {
  const defenseAvg = Math.floor((Math.max(0, dodgeEffLv) + Math.max(0, parryEffLv)) / 2);
  return Math.floor((Math.max(0, attackEffLv) + defenseAvg) / 3);
}

export function computeRealmIndex(compositeScore: number): number {
  return clampInt(Math.floor(Math.max(0, compositeScore) / 5), 0, MAX_REALM_INDEX);
}

export function computeSingleSkillRealmIndex(level: number): number {
  return clampInt(Math.floor(Math.max(0, level) / 5), 0, MAX_REALM_INDEX);
}

export function computeHitWeightIndex(str: number, atk: number, fpPlus: number): number {
  return clampInt(
    Math.floor((Math.max(0, str) + Math.max(0, atk) + Math.floor(Math.max(0, fpPlus) / 2)) / 20),
    0,
    5,
  );
}

export function computeExpGateForSkillLevel(level: number): number {
  const lv = Math.max(0, Math.floor(level));
  return Math.floor((lv ** 3) / 10);
}

export function computeSkillUpgradeThreshold(level: number): number {
  const lv = Math.max(0, Math.floor(level));
  return (lv + 1) ** 2;
}

/**
 * Core cubic kf_power(type) weight formula:
 * - attack: modifyingAttr = agi
 * - dodge:  modifyingAttr = int
 * - parry:  modifyingAttr = str
 */
export function computeKfPower(
  attr1Raw: number,
  modifyingAttr: number,
  exp: number,
  powerDivisor = 300,
): number {
  const attr1 = Math.max(0, Math.floor(attr1Raw));
  const attr2 = Math.max(10, 100 + Math.floor((Math.floor(modifyingAttr) - 30) / 2));
  const safeExp = Math.max(0, Math.floor(exp));
  const expPower = attr1 === 0 ? Math.floor(safeExp / 200) : Math.floor(safeExp / 100);
  const linearBase = 12 + 3 * attr1;
  const cubic = Math.floor((attr1 ** 3) / Math.max(1, powerDivisor));
  return Math.max(1, Math.floor(((cubic + linearBase + expPower) * attr2) / 100));
}

export interface PhysicalStrikeInput {
  attackerAtk: number;
  attackerStr: number;
  attackerFp: number;
  attackerFpPlus: number;
  hasWeapon: boolean;
  kfDamage: number;
  kfForce: number;
  targetPdef: number;
  targetFpPlus: number;
  weaponFpDivisor: number;
  unarmedInternalInjuryProb: number;
  damageMultiplier?: number;
}

export interface PhysicalStrikeResult {
  hpDamage: number;
  internalInjury: number;
  fpSpent: number;
  rng: RngState;
}

export function computePhysicalDamage(
  input: PhysicalStrikeInput,
  rngState: RngState,
): PhysicalStrikeResult {
  let rng = rngState;

  // 1) Weapon / attack base damage
  const atk = Math.max(0, Math.floor(input.attackerAtk));
  const r1 = nextInt(rng, Math.max(1, atk));
  rng = r1.next;
  let damage1 = Math.floor((r1.value + atk) / 2);
  damage1 += Math.floor((damage1 * input.kfDamage) / 100);

  // 2) Strength + force enforce (holding weapon attenuates fp_add by /6)
  const fpSpent = Math.min(Math.max(0, Math.floor(input.attackerFp)), Math.max(0, Math.floor(input.attackerFpPlus)));
  const remainingFp = Math.max(0, Math.floor(input.attackerFp) - fpSpent);
  const str = Math.max(1, Math.floor(input.attackerStr));

  let damage2: number;
  if (fpSpent === 0) {
    damage2 = str + Math.floor((str * input.kfForce) / 100);
  } else {
    let fpAdd = input.hasWeapon
      ? Math.floor(fpSpent / Math.max(1, input.weaponFpDivisor))
      : fpSpent;
    fpAdd += Math.floor(Math.min(remainingFp, 3000) / 20) - Math.floor(Math.max(0, input.targetFpPlus) / 25);
    damage2 =
      fpAdd <= 0
        ? str
        : Math.floor(((str + fpAdd) * (100 + input.kfForce)) / 100);
  }

  const r2 = nextInt(rng, Math.max(1, damage2));
  rng = r2.next;
  const rawDamage = damage1 + Math.floor((r2.value + damage2) / 2);
  const mult = input.damageMultiplier ?? 1;
  const hpDamage = Math.max(1, Math.floor(rawDamage * mult));

  // 3) Internal injury (maxhp reduction): unarmed has 25% probability
  let internalInjury = 0;
  const r3 = nextInt(rng, Math.max(1, hpDamage));
  rng = r3.next;
  if (r3.value > Math.max(0, Math.floor(input.targetPdef))) {
    const candidate = Math.max(0, hpDamage - Math.max(0, Math.floor(input.targetPdef)));
    if (input.hasWeapon) {
      internalInjury = candidate;
    } else {
      const probScale = Math.round(Math.min(1, Math.max(0, input.unarmedInternalInjuryProb)) * 100);
      const r4 = nextInt(rng, 100);
      rng = r4.next;
      if (r4.value < probScale) {
        internalInjury = candidate;
      }
    }
  }

  return { hpDamage, internalInjury, fpSpent, rng };
}

/**
 * Signed kill-morals settlement (PT-D1-01):
 * - Protagonist uses 128 midline (>=128 righteous, <128 evil)
 * - NPC uses signed kill_morals_delta (>0 for evil NPCs, <0 for righteous NPCs, 0 for neutral)
 * - Evil protagonist (<128) killing evil NPC does NOT gain morals (no whitewashing)
 * - Evil protagonist (<128) killing righteous NPC takes half penalty
 */
export function computeKillMoralsDelta(
  actorMorals: number,
  killMoralsDelta: number,
): number {
  const delta = Math.trunc(killMoralsDelta);
  if (delta === 0) return 0;
  if (delta > 0) {
    return actorMorals >= MORALS_MIDLINE ? delta : 0;
  }
  return actorMorals >= MORALS_MIDLINE ? delta : Math.trunc(delta / 2);
}

/**
 * Maps current HP ratio (0..100%) to the 11-tier injury index (0 = healthy 100%, 10 = near death 0..4%).
 */
export function computeInjuryTierIndex(hp: number, fullHp: number): number {
  if (fullHp <= 0 || hp <= 0) return 10;
  const pct = Math.floor((hp * 100) / fullHp);
  if (pct >= 100) return 0;
  if (pct >= 95) return 1;
  if (pct >= 90) return 2;
  if (pct >= 80) return 3;
  if (pct >= 60) return 4;
  if (pct >= 40) return 5;
  if (pct >= 30) return 6;
  if (pct >= 20) return 7;
  if (pct >= 10) return 8;
  if (pct >= 5) return 9;
  return 10;
}

export function computeDamageProseTierIndex(damage: number): number {
  if (damage < 10) return 0;
  if (damage < 20) return 1;
  if (damage < 40) return 2;
  if (damage < 80) return 3;
  if (damage < 120) return 4;
  if (damage < 160) return 5;
  if (damage < 240) return 6;
  return 7;
}

/**
 * Compact display formatter for narrow 360px status headers (e.g. 12500 -> "1.2万" / 65535 -> "6.5万").
 */
export function formatCompactNumber(value: number): string {
  const n = Math.floor(value);
  if (Math.abs(n) < 10000) return String(n);
  const wan = n / 10000;
  const truncated = Math.floor(wan * 10) / 10;
  return Number.isInteger(truncated) ? `${truncated}万` : `${truncated.toFixed(1)}万`;
}

/**
 * Traditional 12-branch Shichen clock derived from virtualTimeSec (1 game day = 3,600s, 300s per shichen).
 */
export function formatShichen(virtualTimeSec: number): string {
  const safeSec = Math.max(0, Math.floor(virtualTimeSec));
  // Start morning at 辰时 (index 4) when virtualTimeSec == 0 for classic opening feel
  return `${'子丑寅卯辰巳午未申酉戌亥'[(Math.floor(safeSec / 300) + 4) % 12] ?? '辰'}时`;
}

export function computeInhaleRecoveryCost(missingHp: number, fpKfLv: number): number {
  if (missingHp <= 0) return 0;
  return Math.floor((missingHp * 20) / (10 + Math.floor(Math.max(0, fpKfLv) / 15))) + 1;
}

export function computeInhaleOutcome(
  missingHp: number,
  fp: number,
  fpKfLv: number,
): [spentFp: number, recoveredHp: number, partial: boolean] {
  if (missingHp <= 0 || fp <= 0) return [0, 0, false];
  const fullCost = computeInhaleRecoveryCost(missingHp, fpKfLv);
  if (fp >= fullCost) return [fullCost, missingHp, false];
  return [fp, Math.max(1, Math.min(missingHp, Math.floor((missingHp * fp) / Math.max(1, fullCost)))), true];
}

/**
 * Full 3-branch continuous apparent-age formula ([PM-V020-P0-01]):
 * - r >= 43 (超凡入圣..返璞归真): hard youth-lock at min(age, 22 + (49 - r)) (28 -> 22).
 * - age <= 28: apparent age equals actual age.
 * - r < 43 && age > 28: smooth deceleration 28 + (age - 28) * ((43 - r) / 43)^1.4.
 */
export function computeApparentAge(actualAge: number, realmIndex: number): number {
  const age = Math.max(1, Math.floor(actualAge));
  const r = clampInt(realmIndex, 0, MAX_REALM_INDEX);
  if (r >= AGELESS_LOCK_REALM_INDEX) {
    return Math.min(age, 22 + (MAX_REALM_INDEX - r));
  }
  if (age <= 28) {
    return age;
  }
  return Math.round(
    28 + (age - 28) * Math.pow((AGELESS_LOCK_REALM_INDEX - r) / AGELESS_LOCK_REALM_INDEX, 1.4),
  );
}

/**
 * 7-tier apparent age descriptor covering youth to centenarian.
 */
export function formatApparentAgeTierLabel(apparentAge: number): string {
  const a = Math.max(1, Math.floor(apparentAge));
  if (a < 16) return '青涩少年';
  if (a <= 24) return '风华弱冠';
  if (a <= 34) return '英姿青年';
  if (a <= 49) return '沉稳中年';
  if (a <= 64) return '霜鬓长者';
  if (a <= 79) return '银发老者';
  return '鹤发耄耋';
}

export function formatAgelessAuraTag(
  actualAge: number,
  apparentAge: number,
  realmIndex: number,
): string | null {
  const r = clampInt(realmIndex, 0, MAX_REALM_INDEX);
  const age = Math.max(1, Math.floor(actualAge));
  if (r >= MAX_REALM_INDEX) {
    return '返璞归真';
  }
  if (r >= AGELESS_LOCK_REALM_INDEX) {
    return '驻颜不老';
  }
  if (age - apparentAge >= 5) {
    return '驻颜有术';
  }
  return null;
}

export function computeEffectiveAgeRealmIndex(realmIndex: number, facePassiveBonus: number): number {
  return facePassiveBonus > 0
    ? Math.max(realmIndex, Math.min(AGELESS_LOCK_REALM_INDEX, realmIndex + facePassiveBonus))
    : realmIndex;
}

export function formatMoralsLabel(morals: number): string {
  return morals >= 160 ? '侠肝义胆' : morals >= MORALS_MIDLINE ? '行侠仗义' : morals >= 100 ? '亦正亦邪' : '心狠手辣';
}

export function formatAgeDisplayText(actualAge: number, realmIndex: number): string {
  const age = Math.max(1, Math.floor(actualAge));
  const apparentAge = computeApparentAge(age, realmIndex);
  const tierLabel = formatApparentAgeTierLabel(apparentAge);
  const auraTag = formatAgelessAuraTag(age, apparentAge, realmIndex);
  if (age > apparentAge) {
    return `${age}岁（貌若${apparentAge}岁${auraTag ? `·${auraTag}` : ''}）`;
  }
  return auraTag ? `${age}岁 · ${tierLabel}（${auraTag}）` : `${age}岁 · ${tierLabel}`;
}
