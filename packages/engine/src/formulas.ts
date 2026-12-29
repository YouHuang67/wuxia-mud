/**
 * Pure Wuxia numeric formulas aligned with 01-rmxp-hero-analysis & 03-architecture-and-mobile.
 * Strictly zero UI / zero Node / zero business content ID literals.
 */

import { nextInt, type RngState } from './prng.js';

export const MAX_STAT = 255;
export const MAX_ENERGY = 65535;
export const MAX_SKILL_LEVEL = 255;
export const MAX_REALM_INDEX = 49;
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

export function computeFullMp(mpKfLv: number, exp: number, age: number, baseBon: number): number {
  const ageTerm = (Math.min(Math.max(Math.floor(age), 14), 60) - 14) * Math.max(0, baseBon);
  const raw = Math.max(0, mpKfLv) * 10 + Math.floor(Math.max(0, exp) / 1000) + ageTerm;
  return clampInt(raw, 0, MAX_ENERGY);
}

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
      const probScale = Math.round(clampNumber(input.unarmedInternalInjuryProb, 0, 1) * 100);
      const r4 = nextInt(rng, 100);
      rng = r4.next;
      if (r4.value < probScale) {
        internalInjury = candidate;
      }
    }
  }

  return { hpDamage, internalInjury, fpSpent, rng };
}

function clampNumber(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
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

/**
 * Damage prose tier index (0..7) aligned with 01 §5.4 thresholds.
 */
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
const SHICHEN_LABELS = [
  '子时',
  '丑时',
  '寅时',
  '卯时',
  '辰时',
  '巳时',
  '午时',
  '未时',
  '申时',
  '酉时',
  '戌时',
  '亥时',
] as const;

export function formatShichen(virtualTimeSec: number): string {
  const safeSec = Math.max(0, Math.floor(virtualTimeSec));
  // Start morning at 辰时 (index 4) when virtualTimeSec == 0 for classic opening feel
  const idx = (Math.floor(safeSec / 300) + 4) % 12;
  return SHICHEN_LABELS[idx] ?? '辰时';
}

export function computeInhaleRecoveryCost(missingHp: number, fpKfLv: number): number {
  if (missingHp <= 0) return 0;
  return Math.floor((missingHp * 20) / (10 + Math.floor(Math.max(0, fpKfLv) / 15))) + 1;
}
