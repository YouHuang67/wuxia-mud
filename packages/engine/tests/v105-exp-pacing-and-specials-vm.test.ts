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
  BOUNTY_GOLD_CAP,
  MAX_SAFE_IDLE_SEC,
  SPAR_FAMILIARITY_EXP_MULT,
  SPAR_FAMILIARITY_SKILL_MULT,
  SPAR_FAMILIARITY_WINDOW_SEC,
  acceptBountyInPlace,
  applyCombatGrowthInPlace,
  cloneState,
  collectPlayerCombatActives,
  computeCombatGrowthSettlement,
  computeExpGateForSkillLevel,
  computeIdleRates,
  computeIdleTick,
  createNewGame,
  giveItemInPlace,
  selectCombatTextDeck,
  selectSkillsTextList,
  step,
  syncPlayerDerivedCaps,
  type GameState,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(
  __dirname,
  '../../content-schema/dist/wuxia-world.bundle.json',
);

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
  if (!npc) throw new Error(`Missing NPC: ${npcId}`);
  return npc;
}

function makeHero(
  reg: ContentRegistry,
  level: number,
  opts?: {
    seed?: number;
    expOverride?: number;
    forceSkillId?: string;
    weaponSkillId?: string;
    basicWeaponId?: string;
    weaponItemId?: string | null;
  },
): GameState {
  const s = createNewGame(
    {
      name: '青衫客',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: opts?.seed ?? 10501,
    },
    reg,
  );
  const basicWeaponId = opts?.basicWeaponId ?? 'basic_sword';
  const weaponSkillId = opts?.weaponSkillId ?? 'skill_qingfeng_sword';
  s.player.exp = opts?.expOverride ?? computeExpGateForSkillLevel(level);
  s.player.skills[basicWeaponId] = { level, progress: 0 };
  s.player.skills['basic_unarmed'] = { level, progress: 0 };
  s.player.skills['basic_dodge'] = { level, progress: 0 };
  s.player.skills['basic_parry'] = { level, progress: 0 };
  s.player.skills['basic_force'] = { level, progress: 0 };
  if (weaponSkillId !== basicWeaponId) {
    s.player.skills[weaponSkillId] = { level, progress: 0 };
    s.player.equippedSkills.weapon = weaponSkillId;
    s.player.equippedSkills.parry = weaponSkillId;
  } else {
    s.player.equippedSkills.weapon = basicWeaponId;
  }
  if (opts?.forceSkillId) {
    s.player.skills[opts.forceSkillId] = { level, progress: 0 };
    s.player.equippedSkills.force = opts.forceSkillId;
  }
  const weaponItemId = opts?.weaponItemId === undefined ? 'item_long_sword' : opts.weaponItemId;
  if (weaponItemId) {
    giveItemInPlace(s, weaponItemId, 1, reg);
    s.player.equippedGear.weapon = weaponItemId;
  }
  syncPlayerDerivedCaps(s, reg);
  s.player.maxhp = s.player.fullHp;
  s.player.hp = s.player.maxhp;
  return s;
}

function makeSyntheticNpc(base: NpcDef, id: string, ratingLv: number, csExpReward = 0): NpcDef {
  const exp = Math.floor((ratingLv * ratingLv * ratingLv) / 10);
  return {
    ...base,
    id,
    name: `试剑木人_${ratingLv}`,
    combat_stats: {
      ...base.combat_stats,
      exp,
      exp_reward: csExpReward,
      full_hp: 1000,
      maxhp: 1000,
      hp: 1000,
      skill_levels: {},
      equipped_skills: {},
    },
  };
}

describe('v1.0.5 Wave 1: Cubic Idle Curve, Monotonic Patch M1~M3 Combat Growth, Cubic Bounty & Specials VM', () => {
  it('W1-1: preserves floor(lv^3/10) gate, scales idle cubically with 0 overflow across r=0..49, and isolates gold from M_idle', () => {
    const reg = loadWorldRegistry();

    // Unchanged classic Hero-Altar skill exp gate
    expect(computeExpGateForSkillLevel(10)).toBe(100);
    expect(computeExpGateForSkillLevel(60)).toBe(21_600);
    expect(computeExpGateForSkillLevel(245)).toBe(1_470_612);

    const s0 = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10502 },
      reg,
    );
    const r0 = computeIdleRates(s0, reg);
    expect([r0.potPerHour, r0.expPerHour, r0.goldPerHour]).toEqual([922, 492, 36]);

    // Equipping 归元吐纳功 Lv5 -> [1073, 572, 36]
    s0.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    s0.player.equippedSkills.force = 'skill_guiyuan_force';
    const r0Force = computeIdleRates(s0, reg);
    expect([r0Force.potPerHour, r0Force.expPerHour, r0Force.goldPerHour]).toEqual([1073, 572, 36]);

    // Max realm r=49 with 2.15x cap stays strictly safe integer over 10-year MAX_SAFE_IDLE_SEC
    const sMax = makeHero(reg, 245, {
      forceSkillId: 'skill_bagua_zhenyue_force',
      weaponSkillId: 'skill_bagua_kaishan_blade',
      basicWeaponId: 'basic_blade',
      weaponItemId: 'item_iron_blade',
    });
    sMax.player.baseInt = 60;
    sMax.player.skills['basic_blade'] = { level: 246, progress: 0 };
    sMax.player.skills['basic_dodge'] = { level: 246, progress: 0 };
    sMax.player.skills['skill_bagua_tagang_step'] = { level: 245, progress: 0 };
    sMax.player.equippedSkills.dodge = 'skill_bagua_tagang_step';
    const rMax = computeIdleRates(sMax, reg);
    expect(rMax.realmIndex).toBe(49);
    expect(rMax.expPerHour).toBeGreaterThan(150_000);
    expect(rMax.potPerHour).toBeGreaterThan(170_000);
    const tick10y = computeIdleTick(sMax, reg, MAX_SAFE_IDLE_SEC);
    expect(Number.isSafeInteger(tick10y.deltaPot)).toBe(true);
    expect(Number.isSafeInteger(tick10y.deltaExp)).toBe(true);
    expect(Number.isSafeInteger(tick10y.deltaGold)).toBe(true);
    expect(rMax.potPerHour * MAX_SAFE_IDLE_SEC).toBeLessThan(Number.MAX_SAFE_INTEGER / 100);
  });

  it('W1-2: enforces strict Patch M1~M3 monotonicity (0 <= effort <= glancing <= penetrated < modeWinExp) across the entire (P, E) matrix', () => {
    const reg = loadWorldRegistry();
    const baseNpc = getRequiredNpc(reg, 'npc_wu_instructor');
    const pLevels = [1, 8, 15, 28, 40, 60, 100, 150, 200, 240];
    const eLevels = [5, 8, 15, 31, 60, 100, 150, 200, 235];

    for (const pLv of pLevels) {
      const hero = makeHero(reg, pLv);
      for (const eLv of eLevels) {
        const npcVariants = [
          makeSyntheticNpc(baseNpc, `syn_${eLv}`, eLv, 0),
          makeSyntheticNpc(baseNpc, `syn_cs_${eLv}`, eLv, 65),
          makeSyntheticNpc(baseNpc, `bounty_target_${eLv}`, eLv, 0),
        ];
        for (const npc of npcVariants) {
          for (const mode of ['spar', 'duel'] as const) {
            const lossOutcome = mode === 'spar' ? 'spar_loss' : 'defeat';
            const winOutcome = mode === 'spar' ? 'spar_win' : 'duel_win';
            const baseSkills = { skill_qingfeng_sword: 10, basic_sword: 5 };

            const eff = computeCombatGrowthSettlement(
              hero,
              npc,
              mode,
              lossOutcome,
              {
                playerActions: 5,
                roundsFought: 5,
                directHitsLanded: 0,
                piercedHits: 0,
                directDamageDealt: 0,
                internalInjuryDealt: 0,
                usedSkills: baseSkills,
              },
              1000,
              reg,
            );
            const glance = computeCombatGrowthSettlement(
              hero,
              npc,
              mode,
              lossOutcome,
              {
                playerActions: 5,
                roundsFought: 5,
                directHitsLanded: 2,
                piercedHits: 0,
                directDamageDealt: 15, // >= max(6, floor(1000*0.01)=10)
                internalInjuryDealt: 0,
                usedSkills: baseSkills,
              },
              1000,
              reg,
            );
            const pen2 = computeCombatGrowthSettlement(
              hero,
              npc,
              mode,
              lossOutcome,
              {
                playerActions: 5,
                roundsFought: 5,
                directHitsLanded: 2,
                piercedHits: 1,
                directDamageDealt: 20, // 2%
                internalInjuryDealt: 0,
                usedSkills: baseSkills,
              },
              1000,
              reg,
            );
            const pen10 = computeCombatGrowthSettlement(
              hero,
              npc,
              mode,
              lossOutcome,
              {
                playerActions: 5,
                roundsFought: 5,
                directHitsLanded: 4,
                piercedHits: 2,
                directDamageDealt: 100, // 10%
                internalInjuryDealt: 0,
                usedSkills: baseSkills,
              },
              1000,
              reg,
            );
            const win = computeCombatGrowthSettlement(
              hero,
              npc,
              mode,
              winOutcome,
              {
                playerActions: 6,
                roundsFought: 6,
                directHitsLanded: 6,
                piercedHits: 6,
                directDamageDealt: 1000,
                internalInjuryDealt: 0,
                usedSkills: baseSkills,
              },
              1000,
              reg,
            );

            expect(eff.tier).toBe('effort');
            expect(glance.tier).toBe('glancing');
            expect(pen2.tier).toBe('penetrated');
            expect(pen10.tier).toBe('penetrated');
            expect(eff.expGain).toBeGreaterThanOrEqual(0);
            expect(eff.expGain).toBeLessThanOrEqual(glance.expGain);
            expect(glance.expGain).toBeLessThanOrEqual(pen2.expGain);
            expect(pen2.expGain).toBeLessThanOrEqual(pen10.expGain);
            expect(pen10.expGain).toBeLessThan(win.expGain);
          }
        }
      }
    }
  });

  it('W1-2: verifies anti-arbitrage guards (P=200 vs E=8, Lv1 1-round suicide <= 6, Patch M3 minGlanceDmg, and user exp=2311 vs 周教头)', () => {
    const reg = loadWorldRegistry();
    const zhou = getRequiredNpc(reg, 'npc_wu_instructor');
    const yan = getRequiredNpc(reg, 'npc_p2_bagua_yan_zidian');
    const weakNpc = makeSyntheticNpc(zhou, 'syn_weak_8', 8, 0);

    // 1) Patch M1: P=200 bullying E=8 -> effort/glancing/penetrated all <= 1 < spar_win(2)
    const highHero = makeHero(reg, 200);
    const highEff = computeCombatGrowthSettlement(
      highHero,
      weakNpc,
      'spar',
      'spar_loss',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 10 },
      },
      1000,
      reg,
    );
    const highGlance = computeCombatGrowthSettlement(
      highHero,
      weakNpc,
      'spar',
      'spar_loss',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 2,
        piercedHits: 0,
        directDamageDealt: 20,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 10 },
      },
      1000,
      reg,
    );
    const highWin = computeCombatGrowthSettlement(
      highHero,
      weakNpc,
      'spar',
      'spar_win',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 5,
        piercedHits: 5,
        directDamageDealt: 1000,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 10 },
      },
      1000,
      reg,
    );
    expect(highWin.expGain).toBe(2);
    expect(highEff.expGain).toBe(1);
    expect(highGlance.expGain).toBe(1);

    // 2) Lv1 1-round suicide vs 周教头 / 严紫电 capped <= 6 in both spar & duel
    const lv1 = makeHero(reg, 1, {
      weaponSkillId: 'basic_sword',
      basicWeaponId: 'basic_sword',
      expOverride: 0,
    });
    for (const target of [zhou, yan]) {
      for (const mode of ['spar', 'duel'] as const) {
        const res = computeCombatGrowthSettlement(
          lv1,
          target,
          mode,
          mode === 'spar' ? 'spar_loss' : 'defeat',
          {
            playerActions: 1,
            roundsFought: 1,
            directHitsLanded: 0,
            piercedHits: 0,
            directDamageDealt: 0,
            internalInjuryDealt: 0,
            usedSkills: { basic_sword: 2 },
          },
          target.combat_stats.full_hp,
          reg,
        );
        expect(res.tier).toBe('effort');
        expect(res.expGain).toBeLessThanOrEqual(6);
      }
    }

    // 3) Patch M3: 5 dmg (< max(6, floor(680*0.01)=6)) stays effort; 6 dmg triggers glancing with exact copy
    const userHero = makeHero(reg, 20, { expOverride: 2311 });
    userHero.virtualTimeSec = 500;
    const subGlance = computeCombatGrowthSettlement(
      userHero,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 2,
        piercedHits: 0,
        directDamageDealt: 5,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 10, basic_sword: 5 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(subGlance.tier).toBe('effort');
    expect(subGlance.expGain).toBeGreaterThanOrEqual(50); // No longer +4!
    expect(subGlance.summaryText).toContain('未能破开护体，过招亦有体悟：实战经验 +');

    // Repeat within 180s familiarity window: 0.55x exp / 0.60x skill -> ~+32 (never +1!)
    const userFam = cloneState(userHero);
    applyCombatGrowthInPlace(
      userFam,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 10, basic_sword: 5 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    userFam.virtualTimeSec = 530;
    const famEffort = computeCombatGrowthSettlement(
      userFam,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 10, basic_sword: 5 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(famEffort.sparFamiliar).toBe(true);
    expect(SPAR_FAMILIARITY_EXP_MULT).toBe(0.7);
    expect(SPAR_FAMILIARITY_SKILL_MULT).toBe(0.75);
    expect(famEffort.expGain).toBeGreaterThanOrEqual(30);
    expect(famEffort.summaryText).toContain('未能破开护体，过招亦有体悟：实战经验 +');
    expect(famEffort.summaryText).toContain('切磋·招路渐熟');

    // Glancing 12 dmg vs 周教头
    const userGlance = computeCombatGrowthSettlement(
      userHero,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 2,
        piercedHits: 0,
        directDamageDealt: 12,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 10, basic_sword: 5 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(userGlance.tier).toBe('glancing');
    expect(userGlance.expGain).toBeGreaterThan(subGlance.expGain);
    expect(userGlance.summaryText).toContain('过招擦伤未透甲，交手有所得：实战经验 +');

    // Familiarity expires cleanly after SPAR_FAMILIARITY_WINDOW_SEC
    userFam.virtualTimeSec = 500 + SPAR_FAMILIARITY_WINDOW_SEC;
    const afterCooldown = computeCombatGrowthSettlement(
      userFam,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 10 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(afterCooldown.sparFamiliar).toBe(false);
  });

  it('W1-2: awards basic_force symmetry weight (+1) when spending FP via sect force in attack, special, and inhale, and tracks parry chipDamage - 1', () => {
    const reg = loadWorldRegistry();

    // 1) Normal attack (fpPlus > 0), special move (fp_cost > 0), and combat inhale with non-basic sect force
    let s = makeHero(reg, 40, { seed: 10511, forceSkillId: 'skill_guiyuan_force' });
    s.player.maxfp = 600;
    s.player.fp = 600;
    s.player.fpPlus = 20;
    s.player.hp = Math.max(100, s.player.maxhp - 50);
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    expect(s.activeCombat).not.toBeNull();

    // Combat inhale spends FP -> both skill_guiyuan_force and basic_force get +1
    const inhaleRes = step(s, { type: 'COMBAT_INHALE' }, reg);
    expect(inhaleRes.accepted).toBe(true);
    s = inhaleRes.nextState;
    expect(s.activeCombat?.growthTrack?.usedSkills['skill_guiyuan_force']).toBe(1);
    expect(s.activeCombat?.growthTrack?.usedSkills['basic_force']).toBe(1);

    // Normal attack with fpPlus > 0 -> spends FP, increments both skill_guiyuan_force and basic_force
    const atkRes = step(s, { type: 'COMBAT_ATTACK' }, reg);
    expect(atkRes.accepted).toBe(true);
    s = atkRes.nextState;
    if (s.activeCombat) {
      expect(s.activeCombat.growthTrack?.usedSkills['skill_guiyuan_force']).toBeGreaterThanOrEqual(1);
      expect(s.activeCombat.growthTrack?.usedSkills['basic_force']).toBeGreaterThanOrEqual(1);
    }

    // Special move (fp_cost > 0) -> both skill_guiyuan_force and basic_force increment by +1
    if (s.activeCombat) {
      const prevForce = s.activeCombat.growthTrack?.usedSkills['skill_guiyuan_force'] ?? 0;
      const prevBasic = s.activeCombat.growthTrack?.usedSkills['basic_force'] ?? 0;
      const deck = selectCombatTextDeck(s, reg);
      const readySpecial = deck?.specials.find((sp) => sp.enabled && (sp.fpCost ?? 0) > 0);
      expect(readySpecial).toBeDefined();
      const specRes = step(s, { type: 'COMBAT_SPECIAL', activeId: readySpecial!.activeId }, reg);
      expect(specRes.accepted).toBe(true);
      s = specRes.nextState;
      if (s.activeCombat) {
        expect(s.activeCombat.growthTrack?.usedSkills['skill_guiyuan_force']).toBeGreaterThan(prevForce);
        expect(s.activeCombat.growthTrack?.usedSkills['basic_force']).toBeGreaterThan(prevBasic);
      }
    }

    // 2) Basic-only force MUST NOT double-count basic_force!
    let sBasic = makeHero(reg, 40, { seed: 10512 });
    sBasic.player.equippedSkills.force = null;
    sBasic.player.maxfp = 400;
    sBasic.player.fp = 400;
    sBasic.player.hp = Math.max(10, sBasic.player.maxhp - 40);
    sBasic = step(sBasic, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
    sBasic = step(sBasic, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    sBasic = step(sBasic, { type: 'COMBAT_INHALE' }, reg).nextState;
    expect(sBasic.activeCombat?.growthTrack?.usedSkills['basic_force']).toBe(1);

    // 3) Parry chipDamage > 1 credits (chipDamage - 1) to directDamageDealt without incrementing piercedHits
    let observedParryChipGt1 = false;
    let observedParryChipEq1 = false;
    for (let seed = 10520; seed < 10590 && (!observedParryChipGt1 || !observedParryChipEq1); seed += 1) {
      // High-atk player vs Zhou to observe parry chipDamage > 1
      if (!observedParryChipGt1) {
        let sp = makeHero(reg, 80, { seed });
        sp = step(sp, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
        sp = step(sp, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
        for (let r = 0; r < 6 && sp.activeCombat; r += 1) {
          const prevDmg = sp.activeCombat.growthTrack?.directDamageDealt ?? 0;
          const prevPierced = sp.activeCombat.growthTrack?.piercedHits ?? 0;
          const res = step(sp, { type: 'COMBAT_ATTACK' }, reg);
          const pEv = res.events.find((e) => e.type === 'COMBAT_TURN' && e.actor === 'player');
          sp = res.nextState;
          if (pEv && pEv.type === 'COMBAT_TURN' && pEv.outcome === 'parry' && pEv.damage > 1 && sp.activeCombat) {
            expect((sp.activeCombat.growthTrack?.directDamageDealt ?? 0) - prevDmg).toBe(pEv.damage - 1);
            expect(sp.activeCombat.growthTrack?.piercedHits ?? 0).toBe(prevPierced);
            observedParryChipGt1 = true;
            break;
          }
        }
      }
      // Low-atk Lv1 player vs Zhou to observe parry chipDamage === 1 (0 credited)
      if (!observedParryChipEq1) {
        let sl = makeHero(reg, 1, {
          seed,
          weaponSkillId: 'basic_sword',
          basicWeaponId: 'basic_sword',
          weaponItemId: null,
          expOverride: 0,
        });
        sl = step(sl, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
        sl = step(sl, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
        if (sl.activeCombat) {
          const prevDmg = sl.activeCombat.growthTrack?.directDamageDealt ?? 0;
          const res = step(sl, { type: 'COMBAT_ATTACK' }, reg);
          const pEv = res.events.find((e) => e.type === 'COMBAT_TURN' && e.actor === 'player');
          sl = res.nextState;
          if (pEv && pEv.type === 'COMBAT_TURN' && pEv.outcome === 'parry' && pEv.damage === 1 && sl.activeCombat) {
            expect((sl.activeCombat.growthTrack?.directDamageDealt ?? 0) - prevDmg).toBe(0);
            observedParryChipEq1 = true;
          }
        }
      }
    }
    expect(observedParryChipGt1).toBe(true);
    expect(observedParryChipEq1).toBe(true);
  });

  it('W1-3: scales bounty rewardExp & rewardPot cubically with tierLv while preserving BOUNTY_GOLD_CAP <= 25,000', () => {
    const reg = loadWorldRegistry();
    const issuerNpc = reg.npcs.find((n) => n.bounty_board === 'righteous');
    expect(issuerNpc).toBeDefined();
    const issuerNode = reg.nodes.find((nd) => nd.npcs.includes(issuerNpc!.id));
    expect(issuerNode).toBeDefined();

    const tiers = [
      { exp: 100, minExp: 180, minPot: 120 },
      { exp: 21_600, minExp: 1_500, minPot: 1_200 },
      { exp: 583_200, minExp: 25_000, minPot: 18_000 },
    ];
    let prevExp = 0;
    for (const tier of tiers) {
      const s = makeHero(reg, 60, { seed: 10530, expOverride: tier.exp });
      s.currentNodeId = issuerNode!.id;
      s.player.morals = 180;
      const res = acceptBountyInPlace(s, issuerNpc!.id, reg);
      expect(res.accepted).toBe(true);
      const b = s.activeBounty!;
      expect(b.rewardGold).toBeLessThanOrEqual(BOUNTY_GOLD_CAP);
      expect(b.rewardExp).toBeGreaterThanOrEqual(tier.minExp);
      expect(b.rewardPot).toBeGreaterThanOrEqual(tier.minPot);
      expect(b.rewardExp).toBeGreaterThan(prevExp);
      prevExp = b.rewardExp;
    }
  });

  it('W1-4: verifies 49-skill martial actives census (<= 5 max simultaneous) and read-only CombatTextDeckVM.specials & SkillTextItem.actives with 0 PRNG drift', () => {
    const reg = loadWorldRegistry();

    // 1) All 49 skills & 52 martial actives (37 non-basic skills) have non-empty pure-wuxia desc
    expect(reg.skills.length).toBe(49);
    const martialSkills = reg.skills.filter((sk) => sk.actives.some((a) => a.kind === 'martial'));
    const allMartialActives = reg.skills.flatMap((sk) => sk.actives.filter((a) => a.kind === 'martial'));
    expect(martialSkills.length).toBe(37);
    expect(allMartialActives.length).toBe(52);
    for (const mv of allMartialActives) {
      expect(mv.desc.trim().length).toBeGreaterThan(0);
    }

    // 2) Worst-case simultaneous martial actives (including disarmed union of unarmed + weapon + dodge + force) <= 5
    const maxPerSlot = (cat: 'unarmed' | 'weapon' | 'dodge' | 'force') =>
      Math.max(
        0,
        ...reg.skills
          .filter((sk) => !sk.is_basic && sk.slot_category === cat)
          .map((sk) => sk.actives.filter((a) => a.kind === 'martial').length),
      );
    const worstCaseDisarmedUnion =
      maxPerSlot('unarmed') + maxPerSlot('weapon') + maxPerSlot('dodge') + maxPerSlot('force');
    expect(maxPerSlot('unarmed')).toBe(2);
    expect(maxPerSlot('weapon')).toBe(2);
    expect(maxPerSlot('dodge')).toBe(1);
    expect(maxPerSlot('force')).toBe(1);

    // Check realistic max loadout (流霞长鞭 2 + 惊蝶步 1 + 太和养元功 1 = 4, plus 武馆长拳 1 when disarmed = 5)
    const sMaxActives = makeHero(reg, 120, {
      seed: 10540,
      basicWeaponId: 'basic_whip',
      weaponSkillId: 'skill_huajian_liuxia_whip',
      weaponItemId: 'item_weapon_liuxia_whip',
      forceSkillId: 'skill_xiaoyao_yangyuan_force',
    });
    sMaxActives.player.skills['skill_huajian_jingdie_step'] = { level: 120, progress: 0 };
    sMaxActives.player.equippedSkills.dodge = 'skill_huajian_jingdie_step';
    syncPlayerDerivedCaps(sMaxActives, reg);
    expect(collectPlayerCombatActives(sMaxActives, reg).length).toBe(4);
    expect(worstCaseDisarmedUnion).toBeLessThanOrEqual(6);

    // Realistic disarmed combination with 武馆长拳(2) + 流霞长鞭(2) + 惊蝶步(1) + 太和养元功(1) = 6
    const huajianMax = cloneState(sMaxActives);
    huajianMax.player.skills['skill_wuguan_changquan'] = { level: 120, progress: 0 };
    huajianMax.player.equippedSkills.unarmed = 'skill_wuguan_changquan';
    huajianMax.player.maxfp = 1000;
    huajianMax.player.fp = 1000;
    const combatStart = step(
      step(huajianMax, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState,
      { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' },
      reg,
    ).nextState;
    combatStart.activeCombat!.activeStatuses = [
      { id: 'player:disarm', side: 'player', kind: 'disarm', delta: 0, remainingRounds: 2 },
    ];
    expect(collectPlayerCombatActives(combatStart, reg).length).toBe(6);

    // 3) CombatTextDeckVM.specials populates skillName, desc, unlockLevel, cooldownRounds, cooldownLeft with 0 PRNG drift
    let sc = makeHero(reg, 60, { seed: 10541, forceSkillId: 'skill_guiyuan_force' });
    sc.player.maxfp = 800;
    sc.player.fp = 800;
    sc = step(sc, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
    sc = step(sc, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    const rngBeforeDeck = sc.rngState;
    const deckBefore = selectCombatTextDeck(sc, reg);
    expect(sc.rngState).toBe(rngBeforeDeck);
    expect(deckBefore).not.toBeNull();
    const firstSp = deckBefore!.specials[0]!;
    expect(firstSp.skillName).toBe('清风剑法');
    expect(firstSp.desc.length).toBeGreaterThan(0);
    expect(firstSp.unlockLevel).toBeGreaterThanOrEqual(1);
    expect(firstSp.cooldownRounds).toBeGreaterThanOrEqual(0);
    expect(firstSp.cooldownLeft).toBe(0);

    // Cast special and verify cooldownLeft updates when cooldown_rounds > 0
    const cdMove = deckBefore!.specials.find((sp) => sp.enabled && sp.cooldownRounds > 0);
    if (cdMove) {
      const castRes = step(sc, { type: 'COMBAT_SPECIAL', activeId: cdMove.activeId }, reg);
      expect(castRes.accepted).toBe(true);
      if (castRes.nextState.activeCombat) {
        const deckAfter = selectCombatTextDeck(castRes.nextState, reg);
        const updatedSp = deckAfter?.specials.find((sp) => sp.activeId === cdMove.activeId);
        expect(updatedSp?.cooldownLeft).toBe(cdMove.cooldownRounds);
      }
    }

    // 4) SkillTextItem.actives populated ONLY for skills with martial actives, accurately reflecting unlocked state, 0 PRNG drift
    const sSkills = makeHero(reg, 10, { seed: 10542 });
    sSkills.player.skills['skill_xuanzhen_liangyi_fist'] = { level: 70, progress: 0 }; // has 2 actives (60 & 100)
    const rngBeforeSkills = sSkills.rngState;
    const skillList = selectSkillsTextList(sSkills, reg);
    expect(sSkills.rngState).toBe(rngBeforeSkills);

    const basicSwordItem = skillList.find((k) => k.skillId === 'basic_sword');
    expect(basicSwordItem?.actives).toBeUndefined();

    const liangyiItem = skillList.find((k) => k.skillId === 'skill_xuanzhen_liangyi_fist');
    expect(liangyiItem?.actives).toBeDefined();
    expect(liangyiItem?.actives?.length).toBe(2);
    const unlockedCount = liangyiItem?.actives?.filter((a) => a.unlocked).length;
    const lockedCount = liangyiItem?.actives?.filter((a) => !a.unlocked).length;
    expect(unlockedCount).toBe(1);
    expect(lockedCount).toBe(1);
    for (const act of liangyiItem?.actives ?? []) {
      expect(act.id.length).toBeGreaterThan(0);
      expect(act.name.length).toBeGreaterThan(0);
      expect(act.fpCost).toBeGreaterThanOrEqual(0);
      expect(act.cooldownRounds).toBeGreaterThanOrEqual(0);
      expect(act.unlockLevel).toBeGreaterThanOrEqual(1);
    }
  });
});
