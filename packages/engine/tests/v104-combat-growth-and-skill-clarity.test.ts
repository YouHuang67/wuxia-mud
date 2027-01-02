import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentRegistry,
  type NpcDef,
} from '@wuxia/content-schema';
import { describe, expect, it } from 'vitest';
import {
  SPAR_FAMILIARITY_WINDOW_SEC,
  applyCombatGrowthInPlace,
  cloneState,
  computeCombatGrowthSettlement,
  computeExpGateForSkillLevel,
  computeSkillUpgradeThreshold,
  createNewGame,
  decodeSaveCode,
  deserializeSaveEnvelope,
  encodeSaveCode,
  giveItemInPlace,
  selectSkillsTextList,
  serializeSaveEnvelope,
  step,
  stepBatch,
  syncPlayerDerivedCaps,
  type CombatGrowthTracker,
  type GameState,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(
  __dirname,
  '../../content-schema/dist/wuxia-world.bundle.json',
);
const ENGINE_SRC_DIR = path.resolve(__dirname, '../src');

let cachedWorld: ContentRegistry | null = null;
function loadWorldRegistry(): ContentRegistry {
  if (!cachedWorld) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as unknown;
    cachedWorld = createContentRegistry(assertValidContentBundle(raw));
  }
  return cachedWorld;
}

function getRequiredNpc(reg: ContentRegistry, npcId: string): NpcDef {
  const npc = reg.getNpc(npcId);
  if (!npc) {
    throw new Error(`Missing NPC in wuxia-world bundle: ${npcId}`);
  }
  return npc;
}

function makePlayerAtLevel(
  reg: ContentRegistry,
  level: number,
  opts?: {
    seed?: number;
    weaponSkillId?: string;
    basicWeaponId?: string;
    dodgeSkillId?: string;
    forceSkillId?: string;
    forceLv?: number;
    weaponItemId?: string | null;
    expOverride?: number;
    intStat?: number;
  },
): GameState {
  const s = createNewGame(
    {
      name: '试剑客',
      gender: 0,
      innate: { str: 20, agi: 20, int: opts?.intStat ?? 20, bon: 20 },
      seed: opts?.seed ?? 10401,
    },
    reg,
  );
  const basicWeaponId = opts?.basicWeaponId ?? 'basic_sword';
  const weaponSkillId = opts?.weaponSkillId ?? 'skill_qingfeng_sword';
  s.player.exp = opts?.expOverride ?? computeExpGateForSkillLevel(level);
  s.player.skills[basicWeaponId] = { level, progress: 0 };
  s.player.skills['basic_dodge'] = { level, progress: 0 };
  s.player.skills['basic_parry'] = { level, progress: 0 };
  s.player.skills['basic_unarmed'] = { level, progress: 0 };
  s.player.skills['basic_force'] = { level: opts?.forceLv ?? level, progress: 0 };
  if (weaponSkillId !== basicWeaponId) {
    s.player.skills[weaponSkillId] = { level, progress: 0 };
    s.player.equippedSkills.weapon = weaponSkillId;
    s.player.equippedSkills.parry = weaponSkillId;
  } else {
    s.player.equippedSkills.weapon = basicWeaponId;
  }
  if (opts?.dodgeSkillId) {
    s.player.skills[opts.dodgeSkillId] = { level, progress: 0 };
    s.player.equippedSkills.dodge = opts.dodgeSkillId;
  }
  if (opts?.forceSkillId) {
    s.player.skills[opts.forceSkillId] = { level: opts.forceLv ?? level, progress: 0 };
    s.player.equippedSkills.force = opts.forceSkillId;
  }
  const weaponItemId = opts?.weaponItemId === undefined ? 'item_long_sword' : opts.weaponItemId;
  if (weaponItemId) {
    giveItemInPlace(s, weaponItemId, 1, reg);
    s.player.equippedGear.weapon = weaponItemId;
  }
  return s;
}

describe('v1.0.4 Wave 1: Combat Growth Settlement & Anti-Arbitrage (W1-1)', () => {
  it('covers all 12 calibrated scenarios including Patch A (0.35 spar & 180s familiarity) and Patch B (physical piercedHits)', () => {
    const reg = loadWorldRegistry();
    const zhou = getRequiredNpc(reg, 'npc_wu_instructor');
    const ruffian = getRequiredNpc(reg, 'npc_evil_ruffian');
    const han = getRequiredNpc(reg, 'npc_p2_bagua_han_qianren');
    const yan = getRequiredNpc(reg, 'npc_p2_bagua_yan_zidian');

    // Scenario 1a: Lv1 newbie vs 周教头 (0 dmg, 1 round spar_loss) -> effort capped <=6 (+4 exp), +1 basic skills
    const s1a = makePlayerAtLevel(reg, 1, {
      weaponSkillId: 'basic_sword',
      basicWeaponId: 'basic_sword',
      expOverride: 0,
    });
    const r1a = computeCombatGrowthSettlement(
      s1a,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 1,
        roundsFought: 1,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: { basic_sword: 2, basic_dodge: 1 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(r1a.tier).toBe('effort');
    expect(r1a.expGain).toBe(4);
    expect(r1a.skillGains.find((g) => g.skillId === 'basic_sword')?.gain).toBe(1);
    expect(r1a.skillGains.find((g) => g.skillId === 'basic_dodge')?.gain).toBe(1);
    expect(r1a.summaryText).toContain('未能破开护体，过招亦有体悟：实战经验 +4');
    expect(r1a.summaryText).toContain(' · 武功进度：');
    expect(r1a.summaryText).not.toContain('熟练：');

    // Scenario 1b: Lv1 newbie vs 周教头 (pierced 25 dmg, 3 rounds spar_loss) -> +41 exp (v1.1.2 peerDuelExp +5*(tierLv-10)), basic_sword breaks through to Lv2!
    const r1b = computeCombatGrowthSettlement(
      s1a,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 3,
        roundsFought: 3,
        directHitsLanded: 1,
        piercedHits: 1,
        directDamageDealt: 25,
        internalInjuryDealt: 0,
        usedSkills: { basic_sword: 6, basic_dodge: 3 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(r1b.tier).toBe('penetrated');
    expect(r1b.expGain).toBe(41);
    const r1bSword = r1b.skillGains.find((g) => g.skillId === 'basic_sword');
    expect(r1bSword?.gain).toBe(5);
    expect(r1bSword?.leveledUp).toBe(true);
    expect(r1bSword?.newLevel).toBe(2);
    expect(r1b.skillGains.find((g) => g.skillId === 'basic_dodge')?.gain).toBe(5);
    expect(r1b.summaryText).toContain('越级破防');
    expect(r1b.summaryText).toContain(' · 武功进度：');
    expect(r1b.summaryText).toContain('突破 2 级！');
    expect(r1b.summaryText).not.toContain('熟练：');

    // Scenario 2: Lv8 vs 周教头 (pierced 45 dmg, 4 rounds spar_loss) -> +60 exp, 清风剑法 +15, 基本剑法 +7
    const s2 = makePlayerAtLevel(reg, 8);
    const r2 = computeCombatGrowthSettlement(
      s2,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 4,
        roundsFought: 4,
        directHitsLanded: 2,
        piercedHits: 1,
        directDamageDealt: 45,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 8, basic_sword: 4, basic_parry: 3 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(r2.tier).toBe('penetrated');
    expect(r2.expGain).toBe(69);
    expect(r2.skillGains.find((g) => g.skillId === 'skill_qingfeng_sword')?.gain).toBe(15);
    expect(r2.skillGains.find((g) => g.skillId === 'basic_sword')?.gain).toBe(7);
    expect(r2.skillGains.find((g) => g.skillId === 'basic_parry')?.gain).toBe(5);

    // Scenario 3: Lv15 vs 疤面恶徒 (duel_win) -> ratio ~0.71, M_win ~0.47, exp +76
    const s3 = makePlayerAtLevel(reg, 15, {
      forceSkillId: 'skill_guiyuan_force',
      forceLv: 10,
    });
    const r3 = computeCombatGrowthSettlement(
      s3,
      ruffian,
      'duel',
      'duel_win',
      {
        playerActions: 4,
        roundsFought: 3,
        directHitsLanded: 3,
        piercedHits: 3,
        directDamageDealt: 95,
        internalInjuryDealt: 10,
        usedSkills: { skill_qingfeng_sword: 8, basic_sword: 4, skill_guiyuan_force: 3 },
      },
      ruffian.combat_stats.full_hp,
      reg,
    );
    expect(r3.tier).toBe('duel_win');
    expect(r3.expGain).toBe(76);
    expect(r3.skillGains.find((g) => g.skillId === 'skill_qingfeng_sword')?.gain).toBe(12);
    expect(r3.skillGains.find((g) => g.skillId === 'basic_sword')?.gain).toBe(6);
    expect(r3.skillGains.find((g) => g.skillId === 'skill_guiyuan_force')?.gain).toBe(9);

    // Scenario 4: Lv50 bullying 疤面恶徒 (duel_win) -> 5% exp floor (+8), 0 skill proficiency
    const s4 = makePlayerAtLevel(reg, 50);
    const r4 = computeCombatGrowthSettlement(
      s4,
      ruffian,
      'duel',
      'duel_win',
      {
        playerActions: 1,
        roundsFought: 0,
        directHitsLanded: 1,
        piercedHits: 1,
        directDamageDealt: 160,
        internalInjuryDealt: 40,
        usedSkills: { skill_qingfeng_sword: 2, basic_sword: 1 },
      },
      ruffian.combat_stats.full_hp,
      reg,
    );
    expect(r4.expGain).toBe(8);
    expect(r4.skillGains).toHaveLength(0);

    // Scenario 5: Lv30 vs 韩千刃 (pierced 220 dmg, 6 rounds spar_loss) -> +449 exp, 开山劈风刀 +32, 基本刀法 +14, 踏罡游步 +14
    const s5 = makePlayerAtLevel(reg, 30, {
      basicWeaponId: 'basic_blade',
      weaponSkillId: 'skill_bagua_kaishan_blade',
      dodgeSkillId: 'skill_bagua_tagang_step',
      weaponItemId: 'item_iron_blade',
    });
    const r5 = computeCombatGrowthSettlement(
      s5,
      han,
      'spar',
      'spar_loss',
      {
        playerActions: 6,
        roundsFought: 6,
        directHitsLanded: 3,
        piercedHits: 2,
        directDamageDealt: 220,
        internalInjuryDealt: 0,
        usedSkills: { skill_bagua_kaishan_blade: 14, basic_blade: 6, skill_bagua_tagang_step: 6 },
      },
      han.combat_stats.full_hp,
      reg,
    );
    expect(r5.tier).toBe('penetrated');
    expect(r5.expGain).toBe(530);
    expect(r5.skillGains.find((g) => g.skillId === 'skill_bagua_kaishan_blade')?.gain).toBe(32);
    expect(r5.skillGains.find((g) => g.skillId === 'basic_blade')?.gain).toBe(14);
    expect(r5.skillGains.find((g) => g.skillId === 'skill_bagua_tagang_step')?.gain).toBe(14);

    // Scenario 6a & 6b: Lv60 peer vs 周教头 (spar_win 0.55x = 1355 vs duel_win = 2463)
    const s6 = makePlayerAtLevel(reg, 60, { forceSkillId: 'skill_guiyuan_force' });
    const peerTrack: CombatGrowthTracker = {
      playerActions: 7,
      roundsFought: 6,
      directHitsLanded: 5,
      piercedHits: 5,
      directDamageDealt: 680,
      internalInjuryDealt: 0,
      usedSkills: { skill_qingfeng_sword: 16, basic_sword: 7, skill_guiyuan_force: 5 },
    };
    const r6a = computeCombatGrowthSettlement(
      s6,
      zhou,
      'spar',
      'spar_win',
      peerTrack,
      zhou.combat_stats.full_hp,
      reg,
    );
    const r6b = computeCombatGrowthSettlement(
      s6,
      zhou,
      'duel',
      'duel_win',
      peerTrack,
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(r6b.expGain).toBe(2760);
    expect(r6a.expGain).toBe(Math.round(2760 * 0.55)); // 1518 under 0.55x spar factor & v1.1.2 peerDuelExp
    expect(r6a.expGain).toBeLessThan(r6b.expGain);
    expect(r6a.skillGains.find((g) => g.skillId === 'skill_qingfeng_sword')?.gain).toBeGreaterThan(0);

    // Scenario 7: 0-round instant quit/withdraw (even if enemy acted first) -> strictly 0 exp, 0 skill
    const s7 = makePlayerAtLevel(reg, 10);
    const r7 = computeCombatGrowthSettlement(
      s7,
      zhou,
      'spar',
      'fled',
      {
        playerActions: 0,
        roundsFought: 1,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: { basic_dodge: 1 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(r7.tier).toBe('none');
    expect(r7.expGain).toBe(0);
    expect(r7.skillGains).toHaveLength(0);
    expect(r7.shallowSuffix).toBe(true);

    // Scenario 8a: Stress test - Lv1 suicide vs Grandmaster 严紫电 (E ~211.8) -> capped <= 6 (+4 exp)
    const r8a = computeCombatGrowthSettlement(
      s1a,
      yan,
      'spar',
      'spar_loss',
      {
        playerActions: 0,
        roundsFought: 1,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: { basic_unarmed: 1 },
      },
      yan.combat_stats.full_hp,
      reg,
    );
    expect(r8a.tier).toBe('effort');
    expect(r8a.expGain).toBe(4);
    expect(r8a.skillGains.find((g) => g.skillId === 'basic_unarmed')?.gain).toBe(1);

    // Scenario 8b: Stress test - Lv15 1-round 0-dmg withdraw script -> strictly 0 exp, 0 skill
    const r8b = computeCombatGrowthSettlement(
      s3,
      zhou,
      'spar',
      'fled',
      {
        playerActions: 1,
        roundsFought: 1,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 2, basic_sword: 1 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(r8b.tier).toBe('none');
    expect(r8b.expGain).toBe(0);
    expect(r8b.skillGains).toHaveLength(0);
    expect(r8b.shallowSuffix).toBe(true);

    // Scenario 8c: Stress test - Lv50 strips all gear & unequips skills to bully 疤面恶徒 -> still +3 exp, 0 skill!
    const s8c = cloneState(s4);
    s8c.player.equippedGear.weapon = null;
    s8c.player.equippedSkills = {
      unarmed: null,
      weapon: null,
      dodge: null,
      force: null,
      parry: null,
      magic: null,
    };
    const r8c = computeCombatGrowthSettlement(
      s8c,
      ruffian,
      'duel',
      'duel_win',
      {
        playerActions: 2,
        roundsFought: 1,
        directHitsLanded: 2,
        piercedHits: 2,
        directDamageDealt: 95,
        internalInjuryDealt: 0,
        usedSkills: { basic_unarmed: 4 },
      },
      ruffian.combat_stats.full_hp,
      reg,
    );
    expect(r8c.playerRating).toBeGreaterThanOrEqual(50);
    expect(r8c.expGain).toBe(8);
    expect(r8c.skillGains).toHaveLength(0);

    // Same-NPC 180s familiarity decay -> 0.55x exp (>=1), 0.60x skill, ·招路渐熟; switching NPC or waiting 180s restores 100%
    const sFam = cloneState(s6);
    sFam.virtualTimeSec = 1000;
    const firstSpar = applyCombatGrowthInPlace(
      sFam,
      zhou,
      'spar',
      'spar_win',
      peerTrack,
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(firstSpar.sparFamiliar).toBe(false);
    expect(firstSpar.expGain).toBe(1518);
    expect(firstSpar.summaryText).not.toContain('招路渐熟');
    expect(sFam.cooldowns?.['spar_fam_npc_wu_instructor']).toBe(1000 + SPAR_FAMILIARITY_WINDOW_SEC);

    // Immediate repeat (within 180s) at identical baseline stats -> exact 0.70x exp, 0.75x skill (v1.1.2), tagged ·招路渐熟
    sFam.virtualTimeSec = 1030;
    sFam.player.exp = s6.player.exp;
    const secondSpar = computeCombatGrowthSettlement(
      sFam,
      zhou,
      'spar',
      'spar_win',
      peerTrack,
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(secondSpar.sparFamiliar).toBe(true);
    expect(secondSpar.expGain).toBe(Math.max(1, Math.round(firstSpar.expGain * 0.7)));
    const firstSwordGain = firstSpar.skillGains.find((g) => g.skillId === 'skill_qingfeng_sword')?.gain ?? 0;
    const secondSwordGain = secondSpar.skillGains.find((g) => g.skillId === 'skill_qingfeng_sword')?.gain ?? 0;
    expect(secondSwordGain).toBe(Math.floor(firstSwordGain * 0.75));
    expect(secondSpar.summaryText).toContain('·招路渐熟');

    // Different NPC during周教头's familiarity window -> 100% fresh!
    const otherNpcSpar = computeCombatGrowthSettlement(
      sFam,
      han,
      'spar',
      'spar_win',
      peerTrack,
      han.combat_stats.full_hp,
      reg,
    );
    expect(otherNpcSpar.sparFamiliar).toBe(false);
    expect(otherNpcSpar.summaryText).not.toContain('招路渐熟');

    // After 180s passes -> 周教头 returns to 100% full gain (same baseline stats => exact 100% match)!
    sFam.virtualTimeSec = 1000 + SPAR_FAMILIARITY_WINDOW_SEC;
    sFam.player.exp = s6.player.exp;
    const recoveredSpar = computeCombatGrowthSettlement(
      sFam,
      zhou,
      'spar',
      'spar_win',
      peerTrack,
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(recoveredSpar.sparFamiliar).toBe(false);
    expect(recoveredSpar.expGain).toBe(firstSpar.expGain);
    expect(recoveredSpar.summaryText).not.toContain('招路渐熟');

    // Patch B + v1.0.5 Glancing: Grazing damage without breaking pdef (piercedHits === 0) enters glancing, NOT penetrated!
    const rGraze = computeCombatGrowthSettlement(
      s2,
      han,
      'spar',
      'spar_loss',
      {
        playerActions: 4,
        roundsFought: 4,
        directHitsLanded: 2,
        piercedHits: 0,
        directDamageDealt: 40, // >= 1% of 1250 (12), but failed to pierce pdef!
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 8, basic_sword: 4 },
      },
      han.combat_stats.full_hp,
      reg,
    );
    expect(rGraze.penetrated).toBe(false);
    expect(rGraze.tier).toBe('glancing');
    expect(rGraze.summaryText).toContain('过招擦伤未透甲，交手有所得');
    expect(rGraze.summaryText).toContain(' · 武功进度：');
    expect(rGraze.summaryText).not.toContain('越级破防');

    const rPierced = computeCombatGrowthSettlement(
      s2,
      han,
      'spar',
      'spar_loss',
      {
        playerActions: 4,
        roundsFought: 4,
        directHitsLanded: 2,
        piercedHits: 1,
        directDamageDealt: 40,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 8, basic_sword: 4 },
      },
      han.combat_stats.full_hp,
      reg,
    );
    expect(rPierced.penetrated).toBe(true);
    expect(rPierced.tier).toBe('penetrated');
    expect(rPierced.expGain).toBeGreaterThan(rGraze.expGain);
    expect(rPierced.summaryText).toContain('越级破防');
  });

  it('enforces single-battle max +1 level, basic-first unlock, and exact threshold - 1 hard clamping on exp/basic caps', () => {
    const reg = loadWorldRegistry();
    const zhou = getRequiredNpc(reg, 'npc_wu_instructor');

    // 1) Basic breakthrough unlocks dependent special skill in the same battle, max +1 level per battle
    const sChain = makePlayerAtLevel(reg, 2, { expOverride: 100 });
    sChain.player.skills['basic_sword'] = { level: 2, progress: 8 }; // threshold = 9
    sChain.player.skills['skill_qingfeng_sword'] = { level: 2, progress: 8 }; // threshold = 9 (currently == basicLv 2)
    const chainRes = applyCombatGrowthInPlace(
      sChain,
      zhou,
      'spar',
      'spar_win',
      {
        playerActions: 5,
        roundsFought: 4,
        directHitsLanded: 4,
        piercedHits: 4,
        directDamageDealt: 680,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 12, basic_sword: 10 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(sChain.player.skills['basic_sword']?.level).toBe(3); // +1 only (never +2)
    expect(sChain.player.skills['skill_qingfeng_sword']?.level).toBe(3); // unlocked by basic_sword reaching 3!
    expect(sChain.player.skills['basic_sword']?.progress).toBeLessThan(computeSkillUpgradeThreshold(3));
    expect(chainRes.summaryText).toContain('突破 3 级！');

    // 2) Capped by basic skill -> stops strictly at threshold - 1 and marks (已触上限)
    const sBasicCap = makePlayerAtLevel(reg, 10, { expOverride: 5000 });
    const th10 = computeSkillUpgradeThreshold(10); // 121
    sBasicCap.player.skills['basic_sword'] = { level: 10, progress: 0 };
    sBasicCap.player.skills['skill_qingfeng_sword'] = { level: 10, progress: th10 - 5 };
    const capRes = applyCombatGrowthInPlace(
      sBasicCap,
      zhou,
      'spar',
      'spar_win',
      {
        playerActions: 6,
        roundsFought: 5,
        directHitsLanded: 5,
        piercedHits: 5,
        directDamageDealt: 680,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 14 }, // basic_sword intentionally not used so it stays Lv10
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(sBasicCap.player.skills['skill_qingfeng_sword']?.level).toBe(10);
    expect(sBasicCap.player.skills['skill_qingfeng_sword']?.progress).toBe(th10 - 1);
    expect(capRes.skillGains[0]?.capped).toBe(true);
    expect(capRes.summaryText).toContain(' · 武功进度：');
    expect(capRes.summaryText).toContain('（已触上限）');
    expect(capRes.summaryText).not.toContain('熟练：');

    // 3) Capped by combat exp gate -> stops strictly at threshold - 1
    const sExpCap = makePlayerAtLevel(reg, 20, { expOverride: 0 });
    const th20 = computeSkillUpgradeThreshold(20); // 441
    sExpCap.player.skills['basic_sword'] = { level: 20, progress: th20 - 3 };
    applyCombatGrowthInPlace(
      sExpCap,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 4,
        roundsFought: 4,
        directHitsLanded: 2,
        piercedHits: 1,
        directDamageDealt: 60,
        internalInjuryDealt: 0,
        usedSkills: { basic_sword: 8 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(sExpCap.player.skills['basic_sword']?.level).toBe(20); // exp ~30 < floor(20^3/10)=800
    expect(sExpCap.player.skills['basic_sword']?.progress).toBe(th20 - 1);
  });

  it('integrates end-to-end combat exits (spar vitals invariant, no post_combat_choice double-exp, real piercedHits telemetry, SaveEnvelope v1 compatibility)', () => {
    const reg = loadWorldRegistry();

    // 1) End-to-end spar_win vs 周教头: exact preSpar restore + growth applied + 点到为止，不伤性命 copy
    let sSpar = makePlayerAtLevel(reg, 110, { seed: 10411, forceSkillId: 'skill_guiyuan_force' });
    sSpar.player.baseStr = 35;
    sSpar.player.maxfp = 2400;
    sSpar.player.fp = 2000;
    sSpar.player.fpPlus = 50;
    syncPlayerDerivedCaps(sSpar, reg);
    sSpar.player.maxhp = sSpar.player.fullHp - 30; // pre-existing internal injury
    sSpar.player.hp = sSpar.player.maxhp - 40;
    sSpar = step(sSpar, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
    const preSparSnap = {
      hp: sSpar.player.hp,
      maxhp: sSpar.player.maxhp,
      fp: sSpar.player.fp,
      exp: sSpar.player.exp,
    };
    sSpar = step(sSpar, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    expect(sSpar.activeCombat?.growthTrack).toBeDefined();

    // SaveEnvelope v1 & WXM1 roundtrip mid-combat with growthTrack AND legacy save without growthTrack
    const rawWithTrack = serializeSaveEnvelope(sSpar, {
      slotId: 'slot_1',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-30T16:00:00Z',
    });
    const loadedWithTrack = deserializeSaveEnvelope(rawWithTrack);
    expect(loadedWithTrack.ok).toBe(true);
    if (loadedWithTrack.ok) {
      expect(loadedWithTrack.envelope.state.activeCombat?.growthTrack).toEqual(sSpar.activeCombat?.growthTrack);
    }

    const legacyState = cloneState(sSpar);
    delete legacyState.activeCombat?.growthTrack;
    const legacyCode = encodeSaveCode(legacyState, {
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-30T16:00:00Z',
    });
    const legacyDecoded = decodeSaveCode(legacyCode);
    expect(legacyDecoded.ok).toBe(true);

    // Malformed growthTrack rejected cleanly
    const badTrackState = cloneState(sSpar);
    badTrackState.activeCombat!.growthTrack!.piercedHits = -5;
    const badRaw = serializeSaveEnvelope(badTrackState, {
      slotId: 'slot_1',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-30T16:00:00Z',
    });
    expect(deserializeSaveEnvelope(badRaw).ok).toBe(false);

    // Finish spar_win
    let endText = '';
    for (let i = 0; i < 40 && sSpar.activeCombat; i += 1) {
      const r = step(sSpar, { type: 'COMBAT_ATTACK' }, reg);
      sSpar = r.nextState;
      endText = r.textBlocks.flatMap((b) => b.spans.map((sp) => sp.text)).join('\n');
    }
    expect(sSpar.activeCombat).toBeNull();
    expect(sSpar.player.hp).toBe(preSparSnap.hp);
    expect(sSpar.player.maxhp).toBe(preSparSnap.maxhp);
    expect(sSpar.player.fp).toBe(preSparSnap.fp);
    const firstSparExpGain = sSpar.player.exp - preSparSnap.exp;
    expect(firstSparExpGain).toBeGreaterThan(0);
    expect(endText).toContain('切磋点到为止');
    expect(endText).toContain('如常复原');
    expect(endText).not.toContain('切磋无掉落');
    expect(endText).toContain('历练：实战经验 +');
    expect(sSpar.cooldowns?.['spar_fam_npc_wu_instructor']).toBe(
      sSpar.virtualTimeSec + SPAR_FAMILIARITY_WINDOW_SEC,
    );

    // Immediate second spar with same NPC (within 180s) -> triggers familiarity decay & ·招路渐熟!
    const expBeforeRepeat = sSpar.player.exp;
    sSpar = step(sSpar, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    let repeatText = '';
    for (let i = 0; i < 40 && sSpar.activeCombat; i += 1) {
      const r = step(sSpar, { type: 'COMBAT_ATTACK' }, reg);
      sSpar = r.nextState;
      repeatText = r.textBlocks.flatMap((b) => b.spans.map((sp) => sp.text)).join('\n');
    }
    expect(sSpar.activeCombat).toBeNull();
    expect(sSpar.player.hp).toBe(preSparSnap.hp);
    expect(sSpar.player.maxhp).toBe(preSparSnap.maxhp);
    expect(sSpar.player.fp).toBe(preSparSnap.fp);
    expect(sSpar.player.exp - expBeforeRepeat).toBeLessThan(firstSparExpGain);
    expect(repeatText).toContain('·招路渐熟');

    // 2) End-to-end killable duel (疤面恶徒): post_combat_choice preserves growthTrack and settles exp ONCE (no double-count!)
    let sDuel = makePlayerAtLevel(reg, 15, { seed: 10412 });
    sDuel = step(sDuel, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, reg).nextState;
    const expBeforeDuel = sDuel.player.exp;
    const potBeforeDuel = sDuel.player.potential;
    sDuel = step(sDuel, { type: 'START_COMBAT', npcId: 'npc_evil_ruffian', mode: 'duel' }, reg).nextState;
    for (let i = 0; i < 30 && sDuel.activeCombat?.phase === 'active'; i += 1) {
      sDuel = step(sDuel, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    expect(sDuel.activeCombat?.phase).toBe('post_combat_choice');
    expect(sDuel.player.exp).toBe(expBeforeDuel); // Not settled prematurely!
    expect(sDuel.activeCombat?.growthTrack?.directHitsLanded).toBeGreaterThanOrEqual(1);
    expect(sDuel.activeCombat?.growthTrack?.piercedHits).toBeGreaterThanOrEqual(1);

    const postRes = step(sDuel, { type: 'COMBAT_POST_CHOICE', decision: 'spare' }, reg);
    expect(postRes.accepted).toBe(true);
    expect(postRes.nextState.activeCombat).toBeNull();
    // Single settled dynamic exp (76, NEVER double-counted!) + unified potGain max(35, round(76*0.65)=49) = 49
    expect(postRes.nextState.player.exp - expBeforeDuel).toBe(76);
    expect(postRes.nextState.player.potential).toBe(potBeforeDuel + 49);

    // 3) 0-action immediate spar withdraw -> 0 exp, 0 skill, no familiarity cooldown set, shallow suffix shown
    let sQuit = makePlayerAtLevel(reg, 10, { seed: 10413 });
    sQuit = step(sQuit, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
    const expBeforeQuit = sQuit.player.exp;
    sQuit = step(sQuit, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    const quitRes = step(sQuit, { type: 'COMBAT_FLEE' }, reg);
    expect(quitRes.accepted).toBe(true);
    expect(quitRes.nextState.player.exp).toBe(expBeforeQuit);
    expect(quitRes.nextState.cooldowns?.['spar_fam_npc_wu_instructor']).toBeUndefined();
    const quitText = quitRes.textBlocks.flatMap((b) => b.spans.map((sp) => sp.text)).join('');
    expect(quitText).toContain('过招未深，未获历练');

    // 4) End-to-end spar_loss vs 周教头: restores exact preSpar vitals while still awarding >= 1 exp
    let sLoss = makePlayerAtLevel(reg, 1, {
      seed: 10414,
      weaponSkillId: 'basic_sword',
      basicWeaponId: 'basic_sword',
      weaponItemId: null,
      expOverride: 0,
    });
    sLoss.player.hp = 60;
    sLoss.player.maxhp = 85;
    sLoss = step(sLoss, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
    sLoss = step(sLoss, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    for (let i = 0; i < 20 && sLoss.activeCombat; i += 1) {
      sLoss = step(sLoss, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    expect(sLoss.activeCombat).toBeNull();
    expect(sLoss.player.hp).toBe(60);
    expect(sLoss.player.maxhp).toBe(85);
    expect(sLoss.player.exp).toBeGreaterThanOrEqual(1);
  });
});

describe('v1.0.4 Wave 1: Hard-Cap-First Skill Blockers, teacherHint & Clean Batch Logs (W1-2)', () => {
  it('prioritizes hard caps (max_level -> named basic cap -> exp gate) over missing weapon/injury/maxfp, supports liveOverrides, and populates teacherHint', () => {
    const reg = loadWorldRegistry();
    let s = createNewGame(
      { name: '问剑客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10421 },
      reg,
    );
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
    s.player.skills['basic_sword'] = { level: 19, progress: 0 };
    s.player.skills['skill_qingfeng_sword'] = { level: 19, progress: 0 };
    s.player.skills['skill_literacy'] = { level: 5, progress: 0 };
    s.player.equippedGear.weapon = null; // Missing sword simultaneously!
    s.player.maxhp = s.player.fullHp - 20; // Injured simultaneously!
    s.player.exp = 500; // < floor(19^3/10) = 685 simultaneously!
    s.player.potential = 50;

    // 1) Basic cap beats missing sword, injury, AND exp gate -> points out 【基本剑法】（19级）
    const list1 = selectSkillsTextList(s, reg);
    const qf1 = list1.find((k) => k.skillId === 'skill_qingfeng_sword');
    expect(qf1?.weaponType).toBe('sword');
    expect(qf1?.requiredBasicName).toBe('基本剑法');
    expect(qf1?.requiredBasicLevel).toBe(19);
    expect(qf1?.hardBlockedReason).toBe('已追平【基本剑法】（19级），请先升基本剑法');
    expect(qf1?.canPractice).toBe(false);
    expect(qf1?.canStudyPot).toBe(false);
    expect(qf1?.practiceBlockedReason).toBe(qf1?.hardBlockedReason);
    expect(qf1?.studyPotBlockedReason).toBe(qf1?.hardBlockedReason);

    // Basic sword teacherHint in current room (安平武馆·周教头) blocked by exp (500 < 685)
    const bs1 = list1.find((k) => k.skillId === 'basic_sword');
    expect(bs1?.hardBlockedReason).toBe('需实战经验 ≥ 685（当前 500）');
    expect(bs1?.teacherHint).toMatchObject({
      npcId: 'npc_wu_instructor',
      npcName: '周教头',
      nodeName: '安平武馆',
      inCurrentRoom: true,
      canLearnNow: false,
    });
    expect(bs1?.teacherHint?.blockedReason).toContain('685');

    // Literacy teacherHint points to remote 安平书院·顾先生
    const lit1 = list1.find((k) => k.skillId === 'skill_literacy');
    expect(lit1?.teacherHint).toMatchObject({
      npcId: 'npc_anping_gu_xiansheng',
      npcName: '顾先生',
      nodeName: '安平书院',
      inCurrentRoom: false,
      canLearnNow: false,
    });

    // 2) Raise basic_sword to 25 while exp=500 -> exp gate beats missing sword/injury; liveOverrides unlocks!
    s.player.skills['basic_sword'] = { level: 25, progress: 0 };
    const list2 = selectSkillsTextList(s, reg);
    const qf2 = list2.find((k) => k.skillId === 'skill_qingfeng_sword');
    expect(qf2?.hardBlockedReason).toBe('需实战经验 ≥ 685（当前 500）');
    expect(qf2?.canPractice).toBe(false);
    expect(qf2?.canStudyPot).toBe(false);

    // With liveOverrides { exp: 2000 }: exp hard cap lifts! Free practice still blocked by injury, while canStudyPot opens!
    const listLive = selectSkillsTextList(s, reg, { exp: 2000 });
    const qfLive = listLive.find((k) => k.skillId === 'skill_qingfeng_sword');
    expect(qfLive?.hardBlockedReason).toBeUndefined();
    expect(qfLive?.canPractice).toBe(false);
    expect(qfLive?.practiceBlockedReason).toBe('有内伤，请先疗伤');
    expect(qfLive?.canStudyPot).toBe(true);

    // Basic sword teacherHint with liveOverrides { exp: 2000 } unlocks canLearnNow in current room!
    const bsLive = listLive.find((k) => k.skillId === 'basic_sword');
    expect(bsLive?.teacherHint?.inCurrentRoom).toBe(true);
    expect(bsLive?.teacherHint?.canLearnNow).toBe(true);
    expect(bsLive?.teacherHint?.blockedReason).toBeUndefined();

    // Heal injury while still missing sword -> practiceBlockedReason is 缺剑类兵器
    s.player.maxhp = s.player.fullHp;
    s.player.hp = s.player.fullHp;
    s.player.exp = 2000;
    const listNoSword = selectSkillsTextList(s, reg);
    const qfNoSword = listNoSword.find((k) => k.skillId === 'skill_qingfeng_sword');
    expect(qfNoSword?.hardBlockedReason).toBeUndefined();
    expect(qfNoSword?.canPractice).toBe(false);
    expect(qfNoSword?.practiceBlockedReason).toBe('缺剑类兵器');
    expect(qfNoSword?.canStudyPot).toBe(true);

    // Move to 悦来客栈 (not in 安平武馆) -> basic_sword teacherHint has inCurrentRoom: false, canLearnNow: false
    const sInn = step(s, { type: 'TELEPORT', targetNodeId: 'anping_inn' }, reg).nextState;
    const bsInn = selectSkillsTextList(sInn, reg).find((k) => k.skillId === 'basic_sword');
    expect(bsInn?.teacherHint).toMatchObject({
      npcId: 'npc_wu_instructor',
      npcName: '周教头',
      nodeName: '安平武馆',
      inCurrentRoom: false,
      canLearnNow: false,
    });
  });

  it('purges legacy 潜能速练 / 静心速练 / 随后中断 / 随后停止 / 切磋无掉落 and emits clean single-line batch summaries', () => {
    const reg = loadWorldRegistry();
    const s = createNewGame(
      { name: '清风客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10431 },
      reg,
    );
    s.player.exp = 5000;
    s.player.potential = 200;
    s.player.skills['basic_sword'] = { level: 10, progress: 0 };
    s.player.skills['skill_qingfeng_sword'] = { level: 8, progress: 0 };

    const res = stepBatch(
      s,
      { kind: 'study_pot', granularity: 'until_stop', maxSteps: 200, skillId: 'skill_qingfeng_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      reg,
    );
    const batchText = res.textBlocks.flatMap((b) => b.spans.map((sp) => sp.text)).join('');
    expect(batchText).toContain('耗潜能练【清风剑法】升至 10 级');
    expect(batchText).toContain('已追平【基本剑法】（10级）');
    expect(batchText).not.toContain('潜能速练');
    expect(batchText).not.toContain('随后中断');
    expect(batchText).not.toContain('随后停止');
    expect(batchText).not.toContain('[第 1 次]');

    // Source-level regression guard across all packages/engine/src/*.ts
    const forbiddenLegacyTokens = [
      '潜能速练',
      '静心速练',
      '随后中断',
      '随后停止',
      '切磋无掉落',
    ];
    const srcFiles = fs.readdirSync(ENGINE_SRC_DIR).filter((name) => name.endsWith('.ts'));
    for (const file of srcFiles) {
      const text = fs.readFileSync(path.join(ENGINE_SRC_DIR, file), 'utf8');
      for (const token of forbiddenLegacyTokens) {
        expect(text, `${file} must not reintroduce "${token}"`).not.toContain(token);
      }
    }
  });
});
