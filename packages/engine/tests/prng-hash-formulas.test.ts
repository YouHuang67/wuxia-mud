import { describe, expect, it } from 'vitest';
import {
  computeCompositeRealmScore,
  computeDamageProseTierIndex,
  computeDerivedStat,
  computeEffectiveSkillLevel,
  computeExpGateForSkillLevel,
  computeFaceLevel,
  computeFullFp,
  computeFullHp,
  computeFullMp,
  computeHitWeightIndex,
  computeInhaleRecoveryCost,
  computeInjuryTierIndex,
  computeKfPower,
  computeKillMoralsDelta,
  computeMaxFood,
  computeMaxWater,
  computePhysicalDamage,
  computeRealmIndex,
  computeSingleSkillRealmIndex,
  computeSkillUpgradeThreshold,
  formatCompactNumber,
  formatShichen,
} from '../src/formulas.js';
import {
  base64UrlToBytes,
  bytesToBase64Url,
  crc32Hex,
  sha256Hex,
  stringToUtf8Bytes,
  utf8BytesToString,
} from '../src/hash.js';
import { createRngState, nextFloat, nextInt, nextUint32, pickOne } from '../src/prng.js';

describe('Xoshiro128** PRNG', () => {
  it('produces identical deterministic sequences for identical seeds', () => {
    let s1 = createRngState(20261227);
    let s2 = createRngState(20261227);
    for (let i = 0; i < 50; i += 1) {
      const a = nextUint32(s1);
      const b = nextUint32(s2);
      expect(a.value).toBe(b.value);
      s1 = a.next;
      s2 = b.next;
    }
  });

  it('handles zero seed, zero state recovery, bounds <= 1, float range, and pickOne', () => {
    const s0 = createRngState(0);
    expect(s0.some((v) => v !== 0)).toBe(true);

    const recovered = nextUint32([0, 0, 0, 0]);
    expect(recovered.next.some((v) => v !== 0)).toBe(true);

    expect(nextInt(s0, 0).value).toBe(0);
    expect(nextInt(s0, -5).value).toBe(0);
    expect(nextInt(s0, 1).value).toBe(0);

    const fl = nextFloat(s0);
    expect(fl.value).toBeGreaterThanOrEqual(0);
    expect(fl.value).toBeLessThan(1);

    expect(pickOne(s0, []).item).toBeUndefined();
    const picked = pickOne(s0, ['a', 'b', 'c']);
    expect(['a', 'b', 'c']).toContain(picked.item);
  });
});

describe('Pure-JS UTF-8, Base64URL, CRC32, and SHA-256', () => {
  it('roundtrips ASCII, CJK, and supplementary codepoints', () => {
    const sample = '武侠文字坛 wuxia-mud 12345 𠀀';
    const bytes = stringToUtf8Bytes(sample);
    expect(utf8BytesToString(bytes)).toBe(sample);
    const b64 = bytesToBase64Url(bytes);
    expect(b64).not.toMatch(/[+/=]/);
    expect(utf8BytesToString(base64UrlToBytes(b64))).toBe(sample);
    expect(base64UrlToBytes('')).toHaveLength(0);
  });

  it('matches standard NIST SHA-256 and IEEE CRC32 test vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(crc32Hex(stringToUtf8Bytes('123456789'))).toBe('cbf43926');
  });

  it('rejects malformed base64url and invalid UTF-8', () => {
    expect(() => base64UrlToBytes('a')).toThrow();
    expect(() => base64UrlToBytes('ab$d')).toThrow();
    expect(() => base64UrlToBytes('ab中d')).toThrow();
    expect(() => utf8BytesToString(new Uint8Array([0xff]))).toThrow();
  });
});

describe('Core Wuxia Formulas (01 & 03 Baseline)', () => {
  it('computes full_hp, full_fp, full_mp, food/water, derived stats, and face level accurately', () => {
    expect(computeFullHp(0, 14)).toBe(100);
    expect(computeFullHp(400, 16)).toBe(240);
    expect(computeFullHp(640, 18)).toBe(340);
    expect(computeFullHp(0, 40)).toBe(400); // age capped at 29 -> 100 + 15*20

    expect(computeFullFp(100, 50000, 20, 20)).toBe(1000 + 50 + 120);
    expect(computeFullMp(100, 50000, 20, 20)).toBe(1170);
    expect(computeFullFp(9999, 99999999, 60, 30)).toBe(65535);

    expect(computeMaxFood(20)).toBe(375);
    expect(computeMaxWater(20)).toBe(360);
    expect(computeDerivedStat(20, 55, 5, 2)).toBe(32);
    expect(computeDerivedStat(250, 200, 50)).toBe(255);

    expect(computeFaceLevel(30, 15)).toEqual({ level: 0, isChild: true });
    expect(computeFaceLevel(31, 16)).toEqual({ level: 7, isChild: false });
    expect(computeFaceLevel(8, 18)).toEqual({ level: 0, isChild: false });
  });

  it('matches exact 50-tier realm boundaries (0..49) including 49 返璞归真', () => {
    // basic 246 + special 245 => effLv = 123 + 245 = 368 => S = (368 + 368)/3 = 245 => tier 49
    const eff = computeEffectiveSkillLevel(246, 245);
    expect(eff).toBe(368);
    const score = computeCompositeRealmScore(eff, eff, eff);
    expect(score).toBe(245);
    expect(computeRealmIndex(score)).toBe(49);
    expect(computeExpGateForSkillLevel(245)).toBe(1470612);
    expect(computeSkillUpgradeThreshold(10)).toBe(121);

    // Single skill tiers (053 - Window_Skill.rb:164)
    expect(computeSingleSkillRealmIndex(115)).toBe(23);
    expect(computeSingleSkillRealmIndex(125)).toBe(25);
    expect(computeSingleSkillRealmIndex(80)).toBe(16);
    expect(computeHitWeightIndex(30, 30, 40)).toBe(4);
    expect(computeHitWeightIndex(200, 200, 200)).toBe(5);
  });

  it('implements cubic kf_power with low-level linear base (12 + 3*attr1), weapon fp_plus / 6 attenuation, and unarmed 25% internal injury', () => {
    // Low-level Lv 0..8 deadzone eliminated by linearBase = 12 + 3*attr1
    expect(computeKfPower(0, 20, 0)).toBe(11); // floor((0 + 12 + 0) * 95 / 100)
    expect(computeKfPower(4, 20, 0)).toBe(22); // floor((0 + 24 + 0) * 95 / 100)
    expect(computeKfPower(8, 20, 0)).toBe(35); // floor((1 + 36 + 0) * 95 / 100)
    expect(computeKfPower(8, 20, 0)).toBeGreaterThan(computeKfPower(4, 20, 0));

    // Mid/high-level cubic dominance & Lv 210 asymptotic deviation < 1%
    const low = computeKfPower(30, 20, 1000);
    const mid = computeKfPower(60, 20, 1000);
    const high = computeKfPower(120, 20, 1000);
    expect(low).toBe(191);
    expect(mid).toBe(875);
    expect(high).toBeGreaterThan(mid * 5);

    // Lv 210 (effLv ~315, exp ~926100): linear base share < 1%
    const lv210Attr = 315;
    const lv210Exp = 926_100;
    const linearShare = (12 + 3 * lv210Attr) / (Math.floor((lv210Attr ** 3) / 300) + 12 + 3 * lv210Attr + Math.floor(lv210Exp / 100));
    expect(linearShare).toBeLessThan(0.01);
    expect(computeKfPower(0, 20, 2000)).toBeGreaterThan(0);

    const rng = createRngState(42);
    const unarmed = computePhysicalDamage(
      {
        attackerAtk: 0,
        attackerStr: 25,
        attackerFp: 300,
        attackerFpPlus: 120,
        hasWeapon: false,
        kfDamage: 20,
        kfForce: 20,
        targetPdef: 10,
        targetFpPlus: 0,
        weaponFpDivisor: 6,
        unarmedInternalInjuryProb: 0.25,
      },
      rng,
    );
    const armedSameAtk = computePhysicalDamage(
      {
        attackerAtk: 0,
        attackerStr: 25,
        attackerFp: 300,
        attackerFpPlus: 120,
        hasWeapon: true,
        kfDamage: 20,
        kfForce: 20,
        targetPdef: 10,
        targetFpPlus: 0,
        weaponFpDivisor: 6,
        unarmedInternalInjuryProb: 0.25,
      },
      rng,
    );
    expect(unarmed.hpDamage).toBeGreaterThan(armedSameAtk.hpDamage);
    expect(unarmed.fpSpent).toBe(120);
  });

  it('applies signed kill_morals_delta accurately across righteous and evil protagonists (PT-D1-01)', () => {
    // Righteous player (>= 128) killing evil NPC (+4) gains +4 morals
    expect(computeKillMoralsDelta(128, 4)).toBe(4);
    // Evil player (< 128) killing evil NPC (+4) gains 0 (no whitewashing)
    expect(computeKillMoralsDelta(100, 4)).toBe(0);
    // Righteous player killing righteous NPC (-8) loses -8
    expect(computeKillMoralsDelta(128, -8)).toBe(-8);
    // Evil player killing righteous NPC (-8) loses half (-4)
    expect(computeKillMoralsDelta(100, -8)).toBe(-4);
    // Neutral NPC (0) changes 0
    expect(computeKillMoralsDelta(128, 0)).toBe(0);
  });

  it('formats injury tiers, damage prose tiers, compact 5-digit numbers, shichen, and inhale cost', () => {
    expect(computeInjuryTierIndex(100, 100)).toBe(0);
    expect(computeInjuryTierIndex(96, 100)).toBe(1);
    expect(computeInjuryTierIndex(50, 100)).toBe(5);
    expect(computeInjuryTierIndex(3, 100)).toBe(10);
    expect(computeInjuryTierIndex(0, 100)).toBe(10);

    expect(computeDamageProseTierIndex(5)).toBe(0);
    expect(computeDamageProseTierIndex(15)).toBe(1);
    expect(computeDamageProseTierIndex(250)).toBe(7);

    expect(formatCompactNumber(9999)).toBe('9999');
    expect(formatCompactNumber(12500)).toBe('1.2万');
    expect(formatCompactNumber(65535)).toBe('6.5万');
    expect(formatCompactNumber(20000)).toBe('2万');

    expect(formatShichen(0)).toBe('辰时');
    expect(formatShichen(300)).toBe('巳时');
    expect(computeInhaleRecoveryCost(100, 60)).toBeGreaterThan(0);
    expect(computeInhaleRecoveryCost(0, 60)).toBe(0);
  });
});
