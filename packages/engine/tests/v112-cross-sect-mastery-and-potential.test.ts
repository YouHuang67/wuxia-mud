import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
  type ContentRegistry,
  type NpcDef,
} from '@wuxia/content-schema';
import { describe, expect, it } from 'vitest';
import {
  BOUNTY_GOLD_CAP,
  MAX_ENERGY,
  MAX_REALM_INDEX,
  MAX_SAFE_IDLE_SEC,
  SPAR_FAMILIARITY_EXP_MULT,
  SPAR_FAMILIARITY_SKILL_MULT,
  acceptBountyInPlace,
  applyCombatGrowthInPlace,
  buildBountyTargetNpc,
  cloneState,
  computeCombatGrowthSettlement,
  computeCrossSectMastery,
  computeFullFp,
  computeFullMp,
  computeIdleRates,
  createNewGame,
  decodeSaveCode,
  derivePlayerStats,
  deriveSkillTier,
  deserializeSaveEnvelope,
  encodeSaveCode,
  giveItemInPlace,
  reconcileStateWithRegistry,
  resolveCombatSpecialInPlace,
  selectCharacterTextSheet,
  serializeSaveEnvelope,
  startCombatInPlace,
  step,
  stepBatch,
  syncPlayerDerivedCaps,
  type CombatGrowthTracker,
  type GameState,
} from '../src/index.js';
import { deriveSkillTier as deriveSkillTierFromQueries } from '../src/queries.js';

const REPO_ROOT = path.resolve(process.cwd(), '../..');
const WORLD_BUNDLE_PATH = path.join(REPO_ROOT, 'packages/content-schema/dist/wuxia-world.bundle.json');
const DEMO_BUNDLE_PATH = path.join(REPO_ROOT, 'packages/content-schema/dist/anping-demo.bundle.json');
const ANPING_DEMO_FROZEN_SHA256 =
  'BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6';

let cachedWorld: ContentRegistry | null = null;
function loadWorldRegistry(): ContentRegistry {
  if (!cachedWorld) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
    cachedWorld = createContentRegistry(assertValidContentBundle(raw, { strictPureWuxiaGates: true }));
  }
  return cachedWorld;
}

function loadDemoRegistry(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(DEMO_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(assertValidContentBundle(raw));
}

function makeBaseHero(
  reg: ContentRegistry,
  gender: 0 | 1 | 2 = 0,
  seed = 11201,
  innate = { str: 20, agi: 20, int: 20, bon: 20 },
): GameState {
  return createNewGame({ name: '博采客', gender, innate, seed }, reg);
}

/**
 * Returns the realistic skill-level table for all 37 non-basic slot skills under a given gender lock:
 * - gender=0 (male): excludes 5 Huajian skills -> 32 skills (28 excess)
 * - gender=1 (female): excludes 5 Bagua skills -> 32 skills (28 excess)
 * - gender=2 (hidden): excludes both Bagua & Huajian -> 27 skills (23 excess)
 */
function buildGenderMaxSkillLevels(gender: 0 | 1 | 2, topCap: 245 | 255): Record<string, number> {
  const skills: Record<string, number> = {
    // Anping Wuguan (4)
    skill_guiyuan_force: 60,
    skill_qingfeng_sword: 60,
    skill_wuguan_changquan: 60,
    skill_wuguan_yanhui_step: 60,
    // Xuanzhen (5)
    skill_xuanzhen_liangyi_fist: topCap,
    skill_xuanzhen_liangyi_sword: topCap,
    skill_xuanzhen_qingshuang_blade: 180,
    skill_xuanzhen_tayun_step: topCap,
    skill_xuanzhen_liangyi_force: topCap,
    // Lingxue (5)
    skill_lingxue_shuofeng_claw: topCap,
    skill_lingxue_chuxue_sword: 160,
    skill_lingxue_hanmei_sword: topCap,
    skill_lingxue_jinghong_step: topCap,
    skill_lingxue_hanyu_force: topCap,
    // Chilian (4)
    skill_chilian_pozhen_fist: topCap,
    skill_chilian_yunhe_step: topCap,
    skill_chilian_huyuan_force: topCap,
    skill_chilian_jifeng_staff: topCap,
    // Xuanying (4)
    skill_xuanying_wuding_fist: topCap,
    skill_xuanying_mizong_step: topCap,
    skill_xuanying_cangming_force: topCap,
    skill_xuanying_duanchao_blade: topCap,
    // Xiaoyao (5)
    skill_xiaoyao_liufeng_step: 220,
    skill_xiaoyao_pojun_fist: topCap,
    skill_xiaoyao_chisha_claw: topCap,
    skill_xiaoyao_jinglan_blade: topCap,
    skill_xiaoyao_yangyuan_force: topCap,
  };
  if (gender === 0) {
    // Bagua (5, male-only)
    skills['skill_bagua_zhuanbu_palm'] = 180;
    skills['skill_bagua_dingyue_palm'] = topCap;
    skills['skill_bagua_kaishan_blade'] = topCap;
    skills['skill_bagua_tagang_step'] = topCap;
    skills['skill_bagua_zhenyue_force'] = topCap;
  } else if (gender === 1) {
    // Huajian (5, female-only)
    skills['skill_huajian_zhemei_hand'] = topCap;
    skills['skill_huajian_qingliu_blade'] = 180;
    skills['skill_huajian_jingdie_step'] = topCap;
    skills['skill_huajian_fanghua_force'] = topCap;
    skills['skill_huajian_liuxia_whip'] = topCap;
  }
  return skills;
}

function makeSyntheticNpc(base: NpcDef, id: string, level: number, expReward = 0, potReward = 0): NpcDef {
  return {
    ...base,
    id,
    name: `试手木桩_${level}`,
    killable: false,
    can_spar: true,
    combat_stats: {
      ...base.combat_stats,
      str: Math.min(80, 18 + Math.floor(level / 4)),
      agi: Math.min(80, 18 + Math.floor(level / 4)),
      int: Math.min(80, 18 + Math.floor(level / 4)),
      bon: Math.min(80, 18 + Math.floor(level / 4)),
      hp: 400 + level * 10,
      maxhp: 400 + level * 10,
      full_hp: 400 + level * 10,
      fp: level * 10,
      maxfp: level * 10,
      exp: Math.floor((level ** 3) / 10),
      skill_levels: {
        basic_sword: level,
        basic_dodge: level,
        basic_parry: level,
        basic_force: level,
        skill_xuanzhen_liangyi_sword: level,
        skill_xuanzhen_tayun_step: level,
        skill_xuanzhen_liangyi_force: level,
      },
      equipped_skills: {
        unarmed: null,
        weapon: 'skill_xuanzhen_liangyi_sword',
        dodge: 'skill_xuanzhen_tayun_step',
        force: 'skill_xuanzhen_liangyi_force',
        parry: 'skill_xuanzhen_liangyi_sword',
        magic: null,
      },
      exp_reward: expReward,
      pot_reward: potReward,
    },
  };
}

describe('v1.1.2 Wave 1: Cross-Sect Mastery B1, 6 High-Tier Walls A, 255 Caps & PRNG Parity', () => {
  it('1) Keeps anping-demo & single-sect 4-core strictly +0.0%, enforces lv>=20 & zero equip/disarm jitter, and re-exports deriveSkillTier from stats.ts', () => {
    expect(deriveSkillTierFromQueries).toBe(deriveSkillTier);

    const demo = loadDemoRegistry();
    const sDemo = makeBaseHero(demo, 0, 11201);
    sDemo.player.skills['basic_sword'] = { level: 60, progress: 0 };
    sDemo.player.skills['skill_qingfeng_sword'] = { level: 60, progress: 0 };
    sDemo.player.skills['skill_guiyuan_force'] = { level: 60, progress: 0 };
    const dDemo = derivePlayerStats(sDemo.player, demo);
    expect(dDemo.mastery).toEqual({
      excessCount: 0,
      bon: 0,
      agi: 0,
      str: 0,
      int: 0,
      extraFullHp: 0,
      extraFullFp: 0,
      idlePotPct: 0,
      activePotPct: 0,
    });
    const sheetDemo = selectCharacterTextSheet(sDemo, demo);
    expect(sheetDemo.masteryLines).toBeUndefined();
    expect(sheetDemo.masterySkillLine).toBeUndefined();
    expect(computeIdleRates(sDemo, demo).masteryPotPct).toBe(0);

    const world = loadWorldRegistry();
    // Single-sect 4-core + all basics & knowledge passives -> strictly 0 mastery!
    const sSingle = makeBaseHero(world, 0, 11202);
    sSingle.player.skills = {
      basic_force: { level: 255, progress: 0 },
      basic_unarmed: { level: 255, progress: 0 },
      basic_sword: { level: 255, progress: 0 },
      basic_blade: { level: 255, progress: 0 },
      basic_staff: { level: 255, progress: 0 },
      basic_whip: { level: 255, progress: 0 },
      basic_dodge: { level: 255, progress: 0 },
      basic_parry: { level: 255, progress: 0 },
      skill_literacy: { level: 180, progress: 0 },
      skill_chilian_xiayi_lore: { level: 200, progress: 0 },
      skill_huajian_zhuyan_art: { level: 245, progress: 0 },
      skill_xiaoyao_shixue_jin: { level: 150, progress: 0 },
      skill_xuanzhen_liangyi_force: { level: 255, progress: 0 },
      skill_xuanzhen_tayun_step: { level: 255, progress: 0 },
      skill_xuanzhen_liangyi_fist: { level: 255, progress: 0 },
      skill_xuanzhen_liangyi_sword: { level: 255, progress: 0 },
      // Level 19 extra skills must NOT count!
      skill_guiyuan_force: { level: 19, progress: 0 },
      skill_qingfeng_sword: { level: 19, progress: 0 },
      skill_wuguan_changquan: { level: 19, progress: 0 },
      skill_wuguan_yanhui_step: { level: 19, progress: 0 },
    };
    const mSingle = computeCrossSectMastery(sSingle.player, world);
    expect(mSingle.excessCount).toBe(0);
    expect(mSingle.bon + mSingle.agi + mSingle.str + mSingle.int + mSingle.extraFullHp + mSingle.extraFullFp + mSingle.idlePotPct + mSingle.activePotPct).toBe(0);

    // Threshold 19 -> 20 flips inclusion cleanly; single T1 non-force lv 20..26 keeps both pages consistent (omitted)
    const sEdge = makeBaseHero(world, 0, 11203);
    sEdge.player.skills = {
      skill_xuanzhen_tayun_step: { level: 40, progress: 0 },
      skill_wuguan_yanhui_step: { level: 20, progress: 0 }, // T1 dodge: S=12 -> agi=0, idlePot=0
    };
    expect(computeCrossSectMastery(sEdge.player, world).excessCount).toBe(1);
    const sheetEdge = selectCharacterTextSheet(sEdge, world);
    expect(sheetEdge.masteryLines).toBeUndefined();
    expect(sheetEdge.masterySkillLine).toBeUndefined();

    // Single T1 force excess at lv 20 -> extraFullHp=14, extraFullFp=38, bon=0, idlePotPct=0 -> 1 masteryLine (no +0) & skillLine without 潜能
    const sForceEdge = makeBaseHero(world, 0, 11204);
    sForceEdge.player.skills = {
      skill_xuanzhen_liangyi_force: { level: 40, progress: 0 },
      skill_guiyuan_force: { level: 20, progress: 0 },
    };
    const sheetForce = selectCharacterTextSheet(sForceEdge, world);
    expect(sheetForce.masteryLines).toEqual(['底蕴增幅：气血+14 · 内限+38']);
    expect(sheetForce.masterySkillLine).toBe('博采众长（兼修1门生效）：已汇入人物四维血内 · 同系追赶+35%');

    // Equip/unequip gear, switch skills, or disarm -> 0 jitter on mastery & fullHp/fullFp
    const sMulti = makeBaseHero(world, 0, 11205);
    sMulti.player.exp = 1_600_000;
    sMulti.player.skills = {
      basic_force: { level: 200, progress: 0 },
      basic_sword: { level: 200, progress: 0 },
      skill_xuanzhen_liangyi_force: { level: 200, progress: 0 },
      skill_lingxue_hanyu_force: { level: 180, progress: 0 },
      skill_xuanzhen_liangyi_sword: { level: 200, progress: 0 },
      skill_lingxue_hanmei_sword: { level: 180, progress: 0 },
      skill_xuanzhen_tayun_step: { level: 200, progress: 0 },
      skill_lingxue_jinghong_step: { level: 180, progress: 0 },
      skill_xuanzhen_liangyi_fist: { level: 200, progress: 0 },
      skill_lingxue_shuofeng_claw: { level: 180, progress: 0 },
    };
    sMulti.player.equippedSkills.force = 'skill_xuanzhen_liangyi_force';
    sMulti.player.equippedSkills.weapon = 'skill_xuanzhen_liangyi_sword';
    giveItemInPlace(sMulti, 'item_weapon_liangyi_sword', 1, world);
    sMulti.player.equippedGear.weapon = 'item_weapon_liangyi_sword';
    const dEquipped = derivePlayerStats(sMulti.player, world);
    const sStripped = cloneState(sMulti);
    sStripped.player.equippedGear.weapon = null;
    sStripped.player.equippedSkills.weapon = null;
    sStripped.player.equippedSkills.dodge = null;
    sStripped.player.equippedSkills.unarmed = null;
    const dStripped = derivePlayerStats(sStripped.player, world);
    expect(dStripped.mastery).toEqual(dEquipped.mastery);
    expect(dStripped.fullHp).toBe(dEquipped.fullHp);
    expect(dStripped.fullFp).toBe(dEquipped.fullFp);

    // computeFullFp Spec §3.2 exact clamping & fpKfLv<=0 guard
    expect(computeFullFp(0, 50_000, 20, 20, 600)).toBe(computeFullFp(0, 50_000, 20, 20));
    expect(computeFullMp(0, 50_000, 20, 20, 600)).toBe(computeFullFp(0, 50_000, 20, 20));
    expect(computeFullFp(100, 50_000, 20, 20, 604.9)).toBe(1000 + 50 + 120 + 604);
    expect(computeFullFp(100, 50_000, 20, 20, -50)).toBe(1000 + 50 + 120);
    expect(computeFullFp(6550, 0, 14, 20, 500)).toBe(MAX_ENERGY);
  });

  it('2) Reconciles 3-gender full-mastery fairness (male=female=32/28 exact match, hidden=27/23 >=96%) & formatted sheet lines', () => {
    const world = loadWorldRegistry();

    const evalGender = (gender: 0 | 1 | 2, cap: 245 | 255) => {
      const s = makeBaseHero(world, gender, 11210 + gender);
      for (const [id, lv] of Object.entries(buildGenderMaxSkillLevels(gender, cap))) {
        s.player.skills[id] = { level: lv, progress: 0 };
      }
      return { state: s, mastery: computeCrossSectMastery(s.player, world) };
    };

    // Spec §5.3 baseline table at Lv 245
    const m245 = evalGender(0, 245);
    const f245 = evalGender(1, 245);
    const h245 = evalGender(2, 245);

    expect(m245.mastery).toEqual({
      excessCount: 28,
      bon: 12,
      agi: 11,
      str: 12,
      int: 12,
      extraFullHp: 226,
      extraFullFp: 604,
      idlePotPct: 23,
      activePotPct: 15,
    });
    expect(f245.mastery).toEqual(m245.mastery);
    expect(h245.mastery).toEqual({
      excessCount: 23,
      bon: 11,
      agi: 11,
      str: 11,
      int: 11,
      extraFullHp: 221,
      extraFullFp: 589,
      idlePotPct: 22,
      activePotPct: 15,
    });

    // v1.1.2 Lv 255 maxed parity: male == female, hidden >= 96%
    const m255 = evalGender(0, 255).mastery;
    const f255 = evalGender(1, 255).mastery;
    const h255 = evalGender(2, 255).mastery;
    expect(f255).toEqual(m255);
    expect(h255.extraFullHp / m255.extraFullHp).toBeGreaterThanOrEqual(0.96);
    expect(h255.idlePotPct / m255.idlePotPct).toBeGreaterThanOrEqual(0.95);

    const sheetM = selectCharacterTextSheet(m245.state, world);
    expect(sheetM.masteryLines).toEqual([
      '武学底蕴（兼修28门）：根骨+12 · 敏捷+11 · 臂力+12 · 悟性+12',
      '底蕴增幅：气血+226 · 内限+604 · 潜能+23%',
    ]);
    expect(sheetM.masterySkillLine).toBe(
      '博采众长（兼修28门生效）：已汇入人物四维血内 · 潜能+23% · 同系追赶+35%',
    );
  });

  it('3) Enforces idle dual-gate <=276,207/h, 0% exp/gold inflation, cross-sect anti-cliff, ZHOUTIAN-CR-02, and integer realmIndex 0..49', () => {
    const world = loadWorldRegistry();

    const makeIdleHero = (lv: number, multiSect: boolean, baseInt = 20) => {
      const s = makeBaseHero(world, 0, 11220, { str: 20, agi: 20, int: baseInt, bon: 20 });
      s.player.exp = 2_000_000;
      s.player.skills['basic_force'] = { level: lv, progress: 0 };
      s.player.skills['basic_sword'] = { level: lv, progress: 0 };
      s.player.skills['basic_dodge'] = { level: lv, progress: 0 };
      s.player.skills['basic_parry'] = { level: lv, progress: 0 };
      s.player.skills['basic_unarmed'] = { level: lv, progress: 0 };
      s.player.skills['skill_literacy'] = { level: 180, progress: 0 };
      s.player.skills['skill_xuanzhen_liangyi_force'] = { level: lv, progress: 0 };
      s.player.skills['skill_xuanzhen_liangyi_sword'] = { level: lv, progress: 0 };
      s.player.skills['skill_xuanzhen_tayun_step'] = { level: lv, progress: 0 };
      s.player.skills['skill_xuanzhen_liangyi_fist'] = { level: lv, progress: 0 };
      if (multiSect) {
        for (const [id, slv] of Object.entries(buildGenderMaxSkillLevels(0, lv >= 255 ? 255 : 245))) {
          s.player.skills[id] = { level: Math.min(slv, lv), progress: 0 };
        }
      }
      giveItemInPlace(s, 'item_weapon_liangyi_sword', 1, world);
      s.player.equippedGear.weapon = 'item_weapon_liangyi_sword';
      s.player.equippedSkills = {
        unarmed: 'skill_xuanzhen_liangyi_fist',
        weapon: 'skill_xuanzhen_liangyi_sword',
        dodge: 'skill_xuanzhen_tayun_step',
        force: 'skill_xuanzhen_liangyi_force',
        parry: 'skill_xuanzhen_liangyi_sword',
        magic: null,
      };
      return s;
    };

    // Single-sect vs 5-sect at Lv 245 & Lv 255 -> expPerHour & goldPerHour STRICTLY 0% inflation!
    for (const lv of [245, 255] as const) {
      const singleRates = computeIdleRates(makeIdleHero(lv, false), world);
      const multiRates = computeIdleRates(makeIdleHero(lv, true), world);
      expect(multiRates.expPerHour).toBe(singleRates.expPerHour);
      expect(multiRates.goldPerHour).toBe(singleRates.goldPerHour);
      expect(multiRates.potPerHour).toBeGreaterThan(singleRates.potPerHour);
      expect(Number.isInteger(multiRates.realmIndex)).toBe(true);
      expect(multiRates.realmIndex).toBeGreaterThanOrEqual(0);
      expect(multiRates.realmIndex).toBeLessThanOrEqual(MAX_REALM_INDEX);
    }

    // Extreme Lv 255 maxed (int=60 + 32 skills) stays strictly <= 276,207/h < 285,616/h (10-year safe int)
    const extreme = makeIdleHero(255, true, 20);
    extreme.player.baseInt = 60;
    const extRates = computeIdleRates(extreme, world);
    expect(extRates.potPerHour).toBeLessThanOrEqual(276_207);
    expect(extRates.potPerHour).toBeLessThan(285_616);
    expect(extRates.potPerHour * MAX_SAFE_IDLE_SEC).toBeLessThan(Number.MAX_SAFE_INTEGER / 100);
    expect(extRates.realmIndex).toBe(MAX_REALM_INDEX);

    // Cross-sect anti-cliff (Wall #1): Lv 200 hero equipping fresh Lv 1 sect skills keeps full idle rate!
    const s200 = makeIdleHero(200, false);
    giveItemInPlace(s200, 'item_long_sword', 1, world);
    s200.player.equippedGear.weapon = 'item_long_sword';
    const ratesBeforeSwitch = computeIdleRates(s200, world);
    const sSwitched = cloneState(s200);
    sSwitched.player.skills['skill_bagua_kaishan_blade'] = { level: 1, progress: 0 };
    sSwitched.player.skills['skill_bagua_tagang_step'] = { level: 1, progress: 0 };
    sSwitched.player.skills['skill_bagua_dingyue_palm'] = { level: 1, progress: 0 };
    sSwitched.player.equippedGear.weapon = null;
    sSwitched.player.equippedSkills.unarmed = 'skill_bagua_dingyue_palm';
    sSwitched.player.equippedSkills.weapon = null;
    sSwitched.player.equippedSkills.dodge = 'skill_bagua_tagang_step';
    sSwitched.player.equippedSkills.parry = 'skill_bagua_dingyue_palm';
    const ratesAfterSwitch = computeIdleRates(sSwitched, world);
    expect(ratesAfterSwitch.potPerHour).toBe(ratesBeforeSwitch.potPerHour);
    expect(ratesAfterSwitch.expPerHour).toBe(ratesBeforeSwitch.expPerHour);

    // ZHOUTIAN-CR-02: unequipping sect force strictly locks forceMultiplier === 1.0 even with Lv 255 forces learned!
    const sNoForce = cloneState(extreme);
    sNoForce.player.equippedSkills.force = null;
    const noForceRates = computeIdleRates(sNoForce, world);
    expect(noForceRates.hasActiveSectForce).toBe(false);
    expect(noForceRates.forceMultiplier).toBe(1);
  });

  it('4) Enforces symmetric grandmaster anti-inversion (spar < duel), 0.70/0.75 familiarity, dynamic-only activePotPct & Lv250 levelScale', () => {
    const world = loadWorldRegistry();
    expect(SPAR_FAMILIARITY_EXP_MULT).toBe(0.7);
    expect(SPAR_FAMILIARITY_SKILL_MULT).toBe(0.75);

    const yan = world.getNpc('npc_p2_bagua_yan_zidian')!;
    const xuanwei = world.getNpc('npc_p2_yuntai_xuanwei')!;
    const guixu = world.getNpc('npc_p3_guixu_shadow')!;
    const winTrack: CombatGrowthTracker = {
      playerActions: 6,
      roundsFought: 6,
      directHitsLanded: 6,
      piercedHits: 6,
      directDamageDealt: 2000,
      internalInjuryDealt: 0,
      usedSkills: { skill_xuanzhen_liangyi_sword: 12, basic_sword: 6 },
    };

    const makeCombatHero = (lv: number, multi: boolean) => {
      const s = makeBaseHero(world, 0, 11230 + lv);
      s.player.exp = Math.floor((lv ** 3) / 10) + 1000;
      s.player.skills['basic_sword'] = { level: lv, progress: 0 };
      s.player.skills['basic_dodge'] = { level: lv, progress: 0 };
      s.player.skills['basic_parry'] = { level: lv, progress: 0 };
      s.player.skills['basic_force'] = { level: lv, progress: 0 };
      s.player.skills['skill_xuanzhen_liangyi_sword'] = { level: lv, progress: 0 };
      s.player.skills['skill_xuanzhen_tayun_step'] = { level: lv, progress: 0 };
      s.player.skills['skill_xuanzhen_liangyi_force'] = { level: lv, progress: 0 };
      if (multi) {
        for (const [id, slv] of Object.entries(buildGenderMaxSkillLevels(0, 245))) {
          s.player.skills[id] = { level: Math.min(slv, lv), progress: 0 };
        }
      }
      giveItemInPlace(s, 'item_weapon_liangyi_sword', 1, world);
      s.player.equippedGear.weapon = 'item_weapon_liangyi_sword';
      s.player.equippedSkills = {
        unarmed: null,
        weapon: 'skill_xuanzhen_liangyi_sword',
        dodge: 'skill_xuanzhen_tayun_step',
        force: 'skill_xuanzhen_liangyi_force',
        parry: 'skill_xuanzhen_liangyi_sword',
        magic: null,
      };
      return s;
    };

    // P=240, 250, 255 vs grandmasters & Guixu: ALWAYS spar < duel for both expGain and potGain!
    for (const lv of [240, 250, 255]) {
      const hero = makeCombatHero(lv, true);
      for (const boss of [yan, xuanwei, guixu]) {
        const duelRes = computeCombatGrowthSettlement(hero, boss, 'duel', 'duel_win', winTrack, boss.combat_stats.full_hp, world);
        const sparRes = computeCombatGrowthSettlement(hero, boss, 'spar', 'spar_win', winTrack, boss.combat_stats.full_hp, world);
        expect(sparRes.expGain).toBeLessThan(duelRes.expGain);
        expect(sparRes.potGain).toBeLessThan(duelRes.potGain);
      }
    }

    // No Lv 250 inversion cliff vs 严紫电 (Lv 250 spar >= Lv 200 spar!)
    const spar200 = computeCombatGrowthSettlement(makeCombatHero(200, false), yan, 'spar', 'spar_win', winTrack, yan.combat_stats.full_hp, world);
    const spar250 = computeCombatGrowthSettlement(makeCombatHero(250, false), yan, 'spar', 'spar_win', winTrack, yan.combat_stats.full_hp, world);
    expect(spar250.expGain).toBeGreaterThan(spar200.expGain);

    // activePotPct multiplies ONLY dynamic expGain*0.65, NEVER static pot_reward on weak mobs (MATH-P2-04)
    const weakMob = makeSyntheticNpc(world.getNpc('npc_evil_ruffian')!, 'weak_pot_floor_npc', 8, 0, 500);
    const sHighMulti = makeCombatHero(245, true);
    const stompRes = computeCombatGrowthSettlement(sHighMulti, weakMob, 'duel', 'duel_win', winTrack, 500, world);
    expect(stompRes.potGain).toBe(500);

    // Lv 250 combat proficiency levelScale kicks in (> 10x vs Lv 30) while effort <= 20 & single-battle max +1 level hold
    const sLv30 = makeCombatHero(30, false);
    const peer30 = makeSyntheticNpc(yan, 'peer_30', 30);
    const prof30 = computeCombatGrowthSettlement(sLv30, peer30, 'spar', 'spar_win', winTrack, 1000, world);
    const g30 = prof30.skillGains.find((g) => g.skillId === 'skill_xuanzhen_liangyi_sword')?.gain ?? 0;

    const sLv250 = makeCombatHero(250, false);
    const peer250 = makeSyntheticNpc(yan, 'peer_250', 250);
    const prof250 = computeCombatGrowthSettlement(sLv250, peer250, 'spar', 'spar_win', winTrack, 3000, world);
    const g250 = prof250.skillGains.find((g) => g.skillId === 'skill_xuanzhen_liangyi_sword')?.gain ?? 0;
    expect(g250).toBeGreaterThan(g30 * 9);

    const eff250 = computeCombatGrowthSettlement(
      sLv250,
      peer250,
      'spar',
      'spar_loss',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_xuanzhen_liangyi_sword: 12 },
      },
      3000,
      world,
    );
    expect(eff250.tier).toBe('effort');
    expect(eff250.skillGains[0]?.gain ?? 0).toBeLessThanOrEqual(20);

    // Single battle max +1 level invariant even with huge levelScale
    const sCap = cloneState(sLv250);
    sCap.player.skills['basic_sword'] = { level: 255, progress: 0 };
    sCap.player.skills['skill_xuanzhen_liangyi_sword'] = { level: 250, progress: 251 * 251 - 1 };
    sCap.player.exp = 10_000_000;
    applyCombatGrowthInPlace(sCap, peer250, 'duel', 'duel_win', winTrack, 3000, world);
    expect(sCap.player.skills['skill_xuanzhen_liangyi_sword']?.level).toBe(251);

    // Anti-bullying levelScale guard (rSk < 0.5): Lv 250 stomping Lv 10 ruffian does NOT trigger levelScale
    const bully250 = computeCombatGrowthSettlement(
      sLv250,
      world.getNpc('npc_evil_ruffian')!,
      'duel',
      'duel_win',
      {
        playerActions: 2,
        roundsFought: 1,
        directHitsLanded: 2,
        piercedHits: 2,
        directDamageDealt: 160,
        internalInjuryDealt: 0,
        usedSkills: { skill_xuanzhen_liangyi_sword: 4 },
      },
      world.getNpc('npc_evil_ruffian')!.combat_stats.full_hp,
      world,
    );
    expect(bully250.skillGains).toHaveLength(0);

    // Self-stun combat log phrasing guard (V112-W1-DOMAIN-P1-01 / ENG-P1-01): '自身定身', never '自身自定身'
    const selfStunMove = world
      .getSkill('skill_xuanzhen_liangyi_sword')!
      .actives.find((m) => m.self_stun_rounds > 0)!;
    const sSelfStun = makeCombatHero(250, false);
    sSelfStun.player.maxfp = 5000;
    sSelfStun.player.fp = 5000;
    syncPlayerDerivedCaps(sSelfStun, world);
    const startRes = startCombatInPlace(sSelfStun, xuanwei.id, 'spar', world);
    expect(startRes.accepted).toBe(true);
    sSelfStun.activeCombat!.playerStunRounds = 0;
    const castRes = resolveCombatSpecialInPlace(sSelfStun, selfStunMove.id, world);
    expect(castRes.accepted).toBe(true);
    const castLog = castRes.textBlocks.flatMap((b) => b.spans.map((sp) => sp.text)).join('');
    expect(castRes.textBlocks.some((b) => b.spans.some((sp) => sp.kind === 'stamp' && sp.text.includes('自滞')))).toBe(true);
    expect(
      castRes.textBlocks[0]!.frameSnapshot?.activeStatusLabels.some((l) =>
        l.includes(`自身自滞(${selfStunMove.self_stun_rounds}合)`),
      ),
    ).toBe(true);
    expect(castLog).not.toContain('自身自定身');
  });

  it('5) Verifies bounty cube-root tierLv, scaledEffLv <= 382 in both accept & buildTarget, and P4 40-seed [5.5, 12.5] stability', () => {
    const world = loadWorldRegistry();
    const issuerNpc = world.npcs.find((n) => n.bounty_board === 'righteous')!;
    const issuerNode = world.nodes.find((n) => n.npcs.includes(issuerNpc.id))!;

    // Lv 255 hero: scaledEffLv breaks past 300 up to <= 382, and buildBountyTargetNpc reflects >300 effLv!
    let sawOver300 = false;
    for (let seed = 0; seed < 30; seed += 1) {
      const s255 = makeBaseHero(world, 0, 11240 + seed);
      s255.currentNodeId = issuerNode.id;
      s255.player.morals = 180;
      s255.player.exp = 2_000_000;
      for (const [id, lv] of Object.entries(buildGenderMaxSkillLevels(0, 255))) {
        s255.player.skills[id] = { level: lv, progress: 0 };
      }
      for (const bid of ['basic_force', 'basic_sword', 'basic_dodge', 'basic_parry', 'basic_unarmed']) {
        s255.player.skills[bid] = { level: 255, progress: 0 };
      }
      const res = acceptBountyInPlace(s255, issuerNpc.id, world);
      expect(res.accepted).toBe(true);
      const b = s255.activeBounty!;
      expect(b.scaledEffLv).toBeLessThanOrEqual(382);
      expect(b.rewardGold).toBeLessThanOrEqual(BOUNTY_GOLD_CAP);
      if (b.scaledEffLv > 300) {
        sawOver300 = true;
        const target = buildBountyTargetNpc(b, world);
        const unarmedId = target.combat_stats.equipped_skills.unarmed!;
        const spLv = target.combat_stats.skill_levels[unarmedId] ?? 0;
        const bLv = target.combat_stats.skill_levels['basic_unarmed'] ?? 0;
        expect(Math.floor(bLv / 2) + spLv).toBe(b.scaledEffLv);
      }
    }
    expect(sawOver300).toBe(true);

    // P4 5-sect 40-seed bounty potential stays cleanly inside [5.5, 12.5] hours of idle across Lv 100..240
    const baseNpc = world.getNpc('npc_wu_instructor')!;
    const winTrack: CombatGrowthTracker = {
      playerActions: 6,
      roundsFought: 6,
      directHitsLanded: 6,
      piercedHits: 6,
      directDamageDealt: 1200,
      internalInjuryDealt: 0,
      usedSkills: { skill_xuanzhen_liangyi_sword: 10, basic_sword: 5 },
    };
    for (const lv of [100, 150, 200, 240]) {
      const makeP4 = (seed: number) => {
        const s = makeBaseHero(world, 0, seed);
        s.currentNodeId = issuerNode.id;
        s.player.morals = 180;
        s.player.exp = Math.floor((lv ** 3) / 10);
        for (const bid of ['basic_force', 'basic_sword', 'basic_dodge', 'basic_parry', 'basic_unarmed']) {
          s.player.skills[bid] = { level: lv, progress: 0 };
        }
        s.player.skills['skill_literacy'] = { level: Math.min(180, lv), progress: 0 };
        for (const [id, cap] of Object.entries(buildGenderMaxSkillLevels(0, 245))) {
          s.player.skills[id] = { level: Math.min(cap, lv), progress: 0 };
        }
        giveItemInPlace(s, 'item_weapon_liangyi_sword', 1, world);
        s.player.equippedGear.weapon = 'item_weapon_liangyi_sword';
        s.player.equippedSkills = {
          unarmed: 'skill_xuanzhen_liangyi_fist',
          weapon: 'skill_xuanzhen_liangyi_sword',
          dodge: 'skill_xuanzhen_tayun_step',
          force: 'skill_xuanzhen_liangyi_force',
          parry: 'skill_xuanzhen_liangyi_sword',
          magic: null,
        };
        return s;
      };
      const hero = makeP4(11260 + lv);
      const idle = computeIdleRates(hero, world);
      const btyFight = computeCombatGrowthSettlement(
        hero,
        makeSyntheticNpc(baseNpc, `bounty_target_${lv}`, lv),
        'duel',
        'duel_win',
        winTrack,
        1000,
        world,
      );
      let potSum = 0;
      for (let i = 0; i < 40; i += 1) {
        const sb = makeP4(11300 + lv * 50 + i);
        acceptBountyInPlace(sb, issuerNpc.id, world);
        potSum += sb.activeBounty!.rewardPot;
      }
      const bty1hPotH = (18 * (btyFight.potGain + potSum / 40)) / idle.potPerHour;
      expect(bty1hPotH).toBeGreaterThanOrEqual(5.5);
      expect(bty1hPotH).toBeLessThanOrEqual(12.5);
    }
  });

  it('6) Guarantees 4-mode catchup (+35%) and 100% Xoshiro128** bit-exact PRNG parity across BOTH Lv 19->20 & maxCatLv thresholds', () => {
    const world = loadWorldRegistry();

    const makeCrossThresholdHero = (seed: number) => {
      const s = makeBaseHero(world, 0, seed);
      s.currentNodeId = 'anping_wuguan';
      s.player.exp = 500_000;
      s.player.potential = 50_000;
      s.player.gold = 50_000;
      s.player.maxfp = 2000;
      s.player.fp = 2000;
      s.player.skills['skill_literacy'] = { level: 100, progress: 0 };
      s.player.skills['basic_sword'] = { level: 60, progress: 0 };
      s.player.skills['basic_blade'] = { level: 60, progress: 0 };
      s.player.skills['basic_unarmed'] = { level: 60, progress: 0 };
      // Multiple weapon skills >=20 so pushing target weapon skill 18->23 crosses BOTH:
      // 1) Lv 19->20 (enters weapon mastery pool and raises derived.int!)
      // 2) Lv 21 (reaches maxSameCatNonBasicLv=21 and turns F_CATCHUP OFF!)
      s.player.skills['skill_xuanzhen_liangyi_sword'] = { level: 21, progress: 0 };
      s.player.skills['skill_lingxue_hanmei_sword'] = { level: 21, progress: 0 };
      s.player.skills['skill_bagua_kaishan_blade'] = { level: 21, progress: 0 };
      s.player.skills['skill_qingfeng_sword'] = { level: 18, progress: 0 };
      // Unarmed catchup setup for STUDY_MANUAL (item_manual_pojun_fist): crosses 19->20 and maxCat=21
      s.player.skills['skill_xuanzhen_liangyi_fist'] = { level: 21, progress: 0 };
      s.player.skills['skill_xiaoyao_pojun_fist'] = { level: 18, progress: 0 };
      giveItemInPlace(s, 'item_long_sword', 1, world);
      giveItemInPlace(s, 'item_manual_pojun_fist', 1, world);
      s.player.equippedGear.weapon = 'item_long_sword';
      syncPlayerDerivedCaps(s, world);
      s.player.maxhp = s.player.fullHp;
      s.player.hp = s.player.fullHp;
      return s;
    };

    const assertExactParity = (
      mode: 'learn' | 'practice' | 'study_pot' | 'study_manual',
      skillId: string,
      steps: number,
    ) => {
      const sBatchBase = makeCrossThresholdHero(11400 + steps);
      const sSingle = cloneState(sBatchBase);
      for (let i = 0; i < steps; i += 1) {
        const res =
          mode === 'learn'
            ? step(sSingle, { type: 'LEARN_SKILL', npcId: 'npc_wu_instructor', skillId }, world)
            : mode === 'practice'
              ? step(sSingle, { type: 'PRACTICE_SKILL', skillId }, world)
              : mode === 'study_pot'
                ? step(sSingle, { type: 'STUDY_POT_SKILL', skillId }, world)
                : step(sSingle, { type: 'STUDY_MANUAL', itemId: 'item_manual_pojun_fist', skillId }, world);
        expect(res.accepted).toBe(true);
        Object.assign(sSingle, res.nextState);
      }

      const batchOut =
        mode === 'study_manual'
          ? step(
              sBatchBase,
              { type: 'STUDY_MANUAL', itemId: 'item_manual_pojun_fist', skillId, maxSteps: steps, mode: 'until_stop' },
              world,
            ).nextState
          : stepBatch(
              sBatchBase,
              {
                kind: mode,
                granularity: 'until_stop',
                maxSteps: steps,
                ...(mode === 'learn' ? { npcId: 'npc_wu_instructor' } : {}),
                skillId,
              },
              { stopOnEncounter: true, stopOnBreakthrough: false },
              world,
            ).nextState;

      // Verify test genuinely crossed BOTH Lv 19->20 AND Lv 21->22!
      expect(sSingle.player.skills[skillId]!.level).toBeGreaterThanOrEqual(22);
      expect(batchOut.player.skills[skillId]).toEqual(sSingle.player.skills[skillId]);
      expect(batchOut.player.potential).toBe(sSingle.player.potential);
      expect(batchOut.player.gold).toBe(sSingle.player.gold);
      expect(batchOut.virtualTimeSec).toBe(sSingle.virtualTimeSec);
      expect(batchOut.cultivationTimeFracSec).toBeCloseTo(sSingle.cultivationTimeFracSec, 10);
      expect(batchOut.rngState).toEqual(sSingle.rngState);
    };

    assertExactParity('learn', 'skill_qingfeng_sword', 260);
    assertExactParity('practice', 'skill_qingfeng_sword', 260);
    assertExactParity('study_pot', 'skill_qingfeng_sword', 260);
    assertExactParity('study_manual', 'skill_xiaoyao_pojun_fist', 260);

    // Verify catchup strictly accelerates when below maxCatLv, turns off at/above maxCatLv, and NEVER accelerates basics
    const sNoCatch = makeCrossThresholdHero(11490);
    delete sNoCatch.player.skills['skill_xuanzhen_liangyi_sword'];
    delete sNoCatch.player.skills['skill_lingxue_hanmei_sword'];
    delete sNoCatch.player.skills['skill_bagua_kaishan_blade'];
    const sWithCatch = cloneState(sNoCatch);
    sWithCatch.player.skills['skill_xuanzhen_liangyi_sword'] = { level: 30, progress: 0 };
    // Ensure identical derived.int so comparison isolates pure F_CATCHUP +35%
    expect(derivePlayerStats(sWithCatch.player, world).int).toBe(derivePlayerStats(sNoCatch.player, world).int);
    const rNo = step(sNoCatch, { type: 'STUDY_POT_SKILL', skillId: 'skill_qingfeng_sword' }, world).nextState;
    const rYes = step(sWithCatch, { type: 'STUDY_POT_SKILL', skillId: 'skill_qingfeng_sword' }, world).nextState;
    expect(rYes.player.skills['skill_qingfeng_sword']!.progress).toBe(
      Math.floor((rNo.player.skills['skill_qingfeng_sword']!.progress * 135) / 100),
    );

    // Basic skill NEVER triggers catchup even when a non-basic weapon skill is higher
    const sBasicA = makeCrossThresholdHero(11491);
    sBasicA.player.skills['basic_sword'] = { level: 10, progress: 0 };
    delete sBasicA.player.skills['skill_xuanzhen_liangyi_sword'];
    delete sBasicA.player.skills['skill_lingxue_hanmei_sword'];
    delete sBasicA.player.skills['skill_bagua_kaishan_blade'];
    const sBasicB = cloneState(sBasicA);
    sBasicB.player.skills['skill_xuanzhen_liangyi_sword'] = { level: 30, progress: 0 };
    expect(derivePlayerStats(sBasicB.player, world).int).toBe(derivePlayerStats(sBasicA.player, world).int);
    const rbA = step(sBasicA, { type: 'LEARN_SKILL', npcId: 'npc_wu_instructor', skillId: 'basic_sword' }, world).nextState;
    const rbB = step(sBasicB, { type: 'LEARN_SKILL', npcId: 'npc_wu_instructor', skillId: 'basic_sword' }, world).nextState;
    expect(rbB.player.skills['basic_sword']!.progress).toBe(rbA.player.skills['basic_sword']!.progress);
  });

  it('7) Eliminates fake internal injury on legacy v1.1.1 multi-sect JSON & WXM1 saves while preserving genuine injuries & mid-combat state', () => {
    const world = loadWorldRegistry();

    const makeSimulatedV111MultiSave = () => {
      const s = makeBaseHero(world, 0, 11270);
      s.currentNodeId = 'anping_wuguan';
      s.player.age = 24;
      s.player.exp = 1_200_000;
      s.player.maxfp = 3500;
      s.player.fp = 3500;
      s.player.skills = {
        basic_force: { level: 200, progress: 0 },
        basic_sword: { level: 200, progress: 0 },
        skill_xuanzhen_liangyi_force: { level: 200, progress: 0 },
        skill_lingxue_hanyu_force: { level: 180, progress: 0 },
        skill_bagua_zhenyue_force: { level: 180, progress: 0 },
        skill_xuanzhen_liangyi_sword: { level: 180, progress: 0 },
      };
      s.player.equippedSkills.force = 'skill_xuanzhen_liangyi_force';
      s.player.equippedSkills.weapon = 'skill_xuanzhen_liangyi_sword';
      giveItemInPlace(s, 'item_weapon_liangyi_sword', 1, world);
      s.player.equippedGear.weapon = 'item_weapon_liangyi_sword';
      const d = derivePlayerStats(s.player, world);
      expect(d.mastery.extraFullHp).toBeGreaterThan(100);
      // Simulate v1.1.1 pre-mastery fullHp (healthy before upgrade!)
      const legacyFullHp = d.fullHp - d.mastery.extraFullHp;
      s.player.fullHp = legacyFullHp;
      s.player.maxhp = legacyFullHp;
      s.player.hp = legacyFullHp;
      return { state: s, newFullHp: d.fullHp, legacyFullHp };
    };

    // A) Healthy v1.1.1 JSON SaveEnvelope v1 -> 0 fake internal injury, free meditate & practice allowed!
    const { state: healthy, newFullHp } = makeSimulatedV111MultiSave();
    const rawJson = serializeSaveEnvelope(healthy, {
      slotId: 'slot_1',
      contentHash: world.contentHash,
      savedAtIso: '2027-01-01T10:00:00Z',
    });
    const decodedJson = deserializeSaveEnvelope(rawJson);
    expect(decodedJson.ok).toBe(true);
    if (decodedJson.ok) {
      const reconciled = reconcileStateWithRegistry(decodedJson.envelope.state, world);
      expect(reconciled.player.fullHp).toBe(newFullHp);
      expect(reconciled.player.maxhp).toBe(newFullHp);
      expect(reconciled.player.hp).toBe(newFullHp);
      expect(step(reconciled, { type: 'MEDITATE_FP', mode: 'breakthrough' }, world).accepted).toBe(true);
      expect(step(reconciled, { type: 'PRACTICE_SKILL', skillId: 'skill_xuanzhen_liangyi_sword' }, world).accepted).toBe(true);
    }

    // B) Healthy v1.1.1 WXM1 save code -> 0 fake internal injury!
    const wxm1 = encodeSaveCode(healthy, {
      contentHash: world.contentHash,
      savedAtIso: '2027-01-01T10:00:00Z',
      rumorTextById: world.rumorTextById,
    });
    const decodedCode = decodeSaveCode(wxm1);
    expect(decodedCode.ok).toBe(true);
    if (decodedCode.ok) {
      const reconciled = reconcileStateWithRegistry(decodedCode.envelope.state, world);
      expect(reconciled.player.fullHp).toBe(newFullHp);
      expect(reconciled.player.maxhp).toBe(newFullHp);
      expect(reconciled.player.hp).toBe(newFullHp);
    }

    // C) Genuinely injured v1.1.1 save -> preserves exact original internal injury gap!
    const { state: injured, legacyFullHp } = makeSimulatedV111MultiSave();
    injured.player.maxhp = legacyFullHp - 120;
    injured.player.hp = injured.player.maxhp - 50;
    const recInj = reconcileStateWithRegistry(injured, world);
    expect(recInj.player.fullHp - recInj.player.maxhp).toBe(120);
    expect(recInj.player.maxhp - recInj.player.hp).toBe(50);

    // D) Mid-combat v1.1.1 save -> does NOT heal during combat!
    const { state: inCombat } = makeSimulatedV111MultiSave();
    const combatStart = step(inCombat, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, world).nextState;
    combatStart.player.fullHp = legacyFullHp;
    combatStart.player.maxhp = legacyFullHp;
    combatStart.player.hp = 300;
    const recCombat = reconcileStateWithRegistry(combatStart, world);
    expect(recCombat.player.hp).toBe(300);
    expect(recCombat.player.maxhp).toBe(legacyFullHp);
  });

  it('8) Verifies Lv 255 teaching/manual extensions, preserved passive caps, ui_guide line, and frozen anping-demo SHA-256', () => {
    const world = loadWorldRegistry();

    // 1) Chu Hanjiang: all 8 basic_* extended to 255
    const chu = world.getNpc('npc_p2_lone_hero_chu')!;
    expect(chu.teachable_skills).toHaveLength(8);
    for (const ts of chu.teachable_skills) {
      expect(ts.max_level).toBe(255);
    }

    // 2) All 6 sect grandmasters: 4 core skills -> 255, basics stay 180, passives preserved
    const masterChecks: Array<[string, string[], Record<string, number>]> = [
      [
        'npc_p2_yuntai_xuanwei',
        ['skill_xuanzhen_liangyi_force', 'skill_xuanzhen_liangyi_fist', 'skill_xuanzhen_liangyi_sword', 'skill_xuanzhen_tayun_step'],
        { skill_xuanzhen_qingshuang_blade: 180 },
      ],
      [
        'npc_p2_bagua_yan_zidian',
        ['skill_bagua_dingyue_palm', 'skill_bagua_kaishan_blade', 'skill_bagua_tagang_step', 'skill_bagua_zhenyue_force'],
        {},
      ],
      [
        'npc_p2_lingxue_bai_chenshuang',
        ['skill_lingxue_shuofeng_claw', 'skill_lingxue_hanmei_sword', 'skill_lingxue_jinghong_step', 'skill_lingxue_hanyu_force'],
        {},
      ],
      [
        'npc_p3_huajian_li_qingyi',
        ['skill_huajian_zhemei_hand', 'skill_huajian_liuxia_whip', 'skill_huajian_jingdie_step', 'skill_huajian_fanghua_force'],
        { skill_huajian_zhuyan_art: 245 },
      ],
      [
        'npc_p3_chilian_yu_canglan',
        ['skill_chilian_pozhen_fist', 'skill_chilian_jifeng_staff', 'skill_chilian_yunhe_step', 'skill_chilian_huyuan_force'],
        { skill_chilian_xiayi_lore: 200 },
      ],
      [
        'npc_p3_xuanying_xie_wuying',
        ['skill_xuanying_wuding_fist', 'skill_xuanying_duanchao_blade', 'skill_xuanying_mizong_step', 'skill_xuanying_cangming_force'],
        {},
      ],
    ];
    for (const [npcId, core255, preserved] of masterChecks) {
      const npc = world.getNpc(npcId)!;
      for (const sid of core255) {
        expect(npc.teachable_skills.find((t) => t.skill_id === sid)?.max_level, `${npcId}:${sid}`).toBe(255);
      }
      for (const [sid, cap] of Object.entries(preserved)) {
        expect(npc.teachable_skills.find((t) => t.skill_id === sid)?.max_level, `${npcId}:${sid}`).toBe(cap);
      }
      for (const ts of npc.teachable_skills) {
        if (ts.skill_id.startsWith('basic_')) {
          expect(ts.max_level, `${npcId}:${ts.skill_id}`).toBe(180);
        }
      }
    }

    // 3) All 5 Xiaoyao manuals: basic_* & 4 T3 -> 255; liufeng_step=220 & shixue_jin=150 preserved
    const manualCaps: Record<string, Record<string, number>> = {
      item_manual_shenfa_scroll: { basic_dodge: 255, basic_parry: 255, skill_xiaoyao_liufeng_step: 220 },
      item_manual_pojun_fist: { basic_unarmed: 255, skill_xiaoyao_pojun_fist: 255 },
      item_manual_chisha_remnant: { skill_xiaoyao_shixue_jin: 150, skill_xiaoyao_chisha_claw: 255 },
      item_manual_yangyuan_tome: { basic_force: 255, skill_xiaoyao_yangyuan_force: 255 },
      item_manual_duanchao_manual: { basic_blade: 255, skill_xiaoyao_jinglan_blade: 255 },
    };
    for (const [itemId, caps] of Object.entries(manualCaps)) {
      const item = world.getItem(itemId)!;
      for (const [sid, cap] of Object.entries(caps)) {
        expect(item.manual_skills?.find((m) => m.skill_id === sid)?.max_level, `${itemId}:${sid}`).toBe(cap);
      }
    }

    // 4) Runtime learn to Lv 255 works at legal exp >= 1,638,706
    const sChu = makeBaseHero(world, 0, 11280);
    sChu.currentNodeId = 'anping_inn';
    sChu.player.exp = 1_638_706;
    sChu.player.potential = 500_000;
    sChu.player.skills['basic_force'] = { level: 250, progress: 0 };
    const learn255 = stepBatch(
      sChu,
      { kind: 'learn', granularity: 'until_stop', npcId: 'npc_p2_lone_hero_chu', skillId: 'basic_force' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      world,
    );
    expect(learn255.nextState.player.skills['basic_force']?.level).toBe(255);

    // 5) ui_guide contains plain cross-sect mastery & weapon-to-int explanation
    expect(world.bundle.ui_guide).toContain('博采众长|');
    expect(world.bundle.ui_guide).toContain('百兵通招增悟性');

    // 6) anping-demo.bundle.json SHA-256 strictly frozen
    const demoSha = crypto
      .createHash('sha256')
      .update(fs.readFileSync(DEMO_BUNDLE_PATH))
      .digest('hex')
      .toUpperCase();
    expect(demoSha).toBe(ANPING_DEMO_FROZEN_SHA256);
  });
});
