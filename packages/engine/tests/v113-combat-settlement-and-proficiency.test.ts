import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
  type ContentRegistry,
  type NpcDef,
} from '@wuxia/content-schema';
import { describe, expect, it } from 'vitest';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  MAX_WXM1_LENGTH,
  SPAR_FAMILIARITY_EXP_MULT,
  SPAR_FAMILIARITY_SKILL_MULT,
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
  hasCrossSectCatchup,
  learnSkillInPlace,
  practiceSkillInPlace,
  resolveCombatSpecialInPlace,
  selectCombatTextDeck,
  serializeSaveEnvelope,
  step,
  stepBatch,
  studyManualCommandInPlace,
  studyManualInPlace,
  studyPotSkillInPlace,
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

let cachedWorld: ContentRegistry | null = null;
function loadWorldRegistry(): ContentRegistry {
  if (!cachedWorld) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
    cachedWorld = createContentRegistry(assertValidContentBundle(raw, { strictPureWuxiaGates: true }));
  }
  return cachedWorld;
}

function getNpc(reg: ContentRegistry, id: string): NpcDef {
  const npc = reg.getNpc(id);
  if (!npc) throw new Error(`Missing NPC: ${id}`);
  return npc;
}

function makeLingxueHero(
  reg: ContentRegistry,
  level: number,
  opts?: {
    seed?: number;
    intStat?: number;
    expOverride?: number;
    maxfp?: number;
    weaponItemId?: string | null;
    hpOverride?: number;
    skillOverrides?: Record<string, number>;
    extraSkills?: Record<string, number>;
  },
): GameState {
  const intStat = opts?.intStat ?? 24;
  const baseInt = Math.min(30, Math.max(10, intStat));
  const rem = 80 - baseInt;
  const str = Math.floor(rem / 3);
  const agi = Math.floor((rem - str) / 2);
  const bon = rem - str - agi;
  const s = createNewGame(
    { name: '雪剑客', gender: 0, innate: { str, agi, int: baseInt, bon }, seed: opts?.seed ?? 11301 },
    reg,
  );
  // Adjust baseInt directly if caller requested intStat > 30 (derived.int = baseInt + equip + mastery)
  if (intStat > 30) s.player.baseInt = intStat;
  s.player.exp = opts?.expOverride ?? computeExpGateForSkillLevel(level);
  s.player.maxfp = opts?.maxfp ?? Math.max(400, level * 15);
  s.player.fp = s.player.maxfp;
  const skills: Record<string, number> = {
    basic_sword: level,
    basic_dodge: level,
    basic_parry: level,
    basic_force: level,
    basic_unarmed: level,
    skill_lingxue_hanmei_sword: level,
    skill_lingxue_hanyu_force: level,
    skill_lingxue_jinghong_step: level,
    ...(opts?.skillOverrides ?? {}),
    ...(opts?.extraSkills ?? {}),
  };
  for (const [sid, lv] of Object.entries(skills)) {
    s.player.skills[sid] = { level: lv, progress: 0 };
  }
  s.player.equippedSkills = {
    unarmed: null,
    weapon: 'skill_lingxue_hanmei_sword',
    dodge: 'skill_lingxue_jinghong_step',
    force: 'skill_lingxue_hanyu_force',
    parry: 'skill_lingxue_hanmei_sword',
    magic: null,
  };
  const weaponId = opts?.weaponItemId === undefined ? 'item_weapon_hanmei_sword' : opts.weaponItemId;
  if (weaponId) {
    giveItemInPlace(s, weaponId, 1, reg);
    s.player.equippedGear.weapon = weaponId;
  }
  if (opts?.hpOverride) {
    s.player.maxfp = Math.max(s.player.maxfp, opts.hpOverride * 4);
    s.player.fp = s.player.maxfp;
    syncPlayerDerivedCaps(s, reg);
    s.player.maxhp = s.player.fullHp;
    s.player.hp = s.player.fullHp;
  } else {
    syncPlayerDerivedCaps(s, reg);
  }
  return s;
}

function makeSyntheticNpc(base: NpcDef, id: string, level: number, fullHp = 2200): NpcDef {
  return {
    ...base,
    id,
    name: `演武木桩_${level}`,
    killable: false,
    can_spar: true,
    combat_stats: {
      ...base.combat_stats,
      hp: fullHp,
      maxhp: fullHp,
      full_hp: fullHp,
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
      exp_reward: 0,
      pot_reward: 0,
    },
  };
}

describe('v1.1.3 Wave 1: Cumulative Damage, Bout Endurance Settlement & Quadratic Combat Skill Proficiency', () => {
  it('1) Tracks actual HP lost without overkill overflow, caps parry chip >1 cleanly, ignores chip=1, and guards low-value totalDamageDealt', () => {
    const reg = loadWorldRegistry();

    // 1a) Overkill direct hit: enemy has 10 HP left, player hits for >>10 -> totalDamageDealt increments strictly by +10
    let observedOverkill = false;
    for (let seed = 11310; seed < 11360 && !observedOverkill; seed += 1) {
      let s = makeLingxueHero(reg, 150, { seed });
      s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
      s = step(s, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
      if (!s.activeCombat) continue;
      s.activeCombat.enemyHp = 10;
      s.activeCombat.enemyStunRounds = 2;
      s.activeCombat.growthTrack = {
        playerActions: 0,
        roundsFought: 0,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: {},
      };
      const res = step(s, { type: 'COMBAT_ATTACK' }, reg);
      const pEv = res.events.find((e) => e.type === 'COMBAT_TURN' && e.actor === 'player');
      if (pEv && pEv.type === 'COMBAT_TURN' && pEv.outcome === 'hit' && pEv.damage > 30 && !res.nextState.activeCombat) {
        // Verify direct overkill did not trigger over-damage bonus vs exact fullHp=680
        const zhou = getNpc(reg, 'npc_wu_instructor');
        const exact = computeCombatGrowthSettlement(
          s,
          zhou,
          'spar',
          'spar_win',
          {
            playerActions: 1,
            roundsFought: 1,
            directHitsLanded: 1,
            piercedHits: 1,
            directDamageDealt: 680,
            totalDamageDealt: 680,
            internalInjuryDealt: 0,
            usedSkills: { skill_lingxue_hanmei_sword: 2 },
          },
          zhou.combat_stats.full_hp,
          reg,
        );
        const partial = computeCombatGrowthSettlement(
          s,
          zhou,
          'spar',
          'spar_win',
          {
            playerActions: 1,
            roundsFought: 1,
            directHitsLanded: 1,
            piercedHits: 1,
            directDamageDealt: 10,
            totalDamageDealt: 10,
            internalInjuryDealt: 0,
            usedSkills: { skill_lingxue_hanmei_sword: 2 },
          },
          zhou.combat_stats.full_hp,
          reg,
        );
        expect(partial.expGain).toBe(exact.expGain);
        observedOverkill = true;
      }
    }
    expect(observedOverkill).toBe(true);

    // 1b) Direct hit mid-fight with malformed low totalDamageDealt (direct=300, total=0) preserves 300 + actualDmg
    let observedLowValueGuard = false;
    for (let seed = 11360; seed < 11410 && !observedLowValueGuard; seed += 1) {
      let s = makeLingxueHero(reg, 60, { seed });
      s = step(s, { type: 'TELEPORT', targetNodeId: 'hanmei_hall' }, reg).nextState;
      s = step(s, { type: 'START_COMBAT', npcId: 'npc_p2_lingxue_bai_chenshuang', mode: 'spar' }, reg).nextState;
      if (!s.activeCombat) continue;
      s.activeCombat.enemyStunRounds = 2;
      s.activeCombat.growthTrack = {
        playerActions: 3,
        roundsFought: 3,
        directHitsLanded: 2,
        piercedHits: 2,
        directDamageDealt: 300,
        totalDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_lingxue_hanmei_sword: 4 },
      };
      const preHp = s.activeCombat.enemyHp;
      const res = step(s, { type: 'COMBAT_ATTACK' }, reg);
      const pEv = res.events.find((e) => e.type === 'COMBAT_TURN' && e.actor === 'player');
      if (pEv && pEv.type === 'COMBAT_TURN' && pEv.outcome === 'hit' && res.nextState.activeCombat) {
        const actual = preHp - res.nextState.activeCombat.enemyHp;
        expect(actual).toBeGreaterThan(0);
        expect(res.nextState.activeCombat.growthTrack?.directDamageDealt).toBe(300 + actual);
        expect(res.nextState.activeCombat.growthTrack?.totalDamageDealt).toBe(300 + actual);
        observedLowValueGuard = true;
      }
    }
    expect(observedLowValueGuard).toBe(true);

    // 1c) Parry chip > 1 credits min(actualHpLost, chip - 1) and chip === 1 credits 0
    let observedChipGt1 = false;
    let observedChipEq1 = false;
    let observedLethalChipCap = false;
    for (let seed = 11410; seed < 11520 && (!observedChipGt1 || !observedChipEq1 || !observedLethalChipCap); seed += 1) {
      if (!observedChipGt1 || !observedLethalChipCap) {
        let s = makeLingxueHero(reg, 90, { seed });
        s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
        s = step(s, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
        for (let r = 0; r < 6 && s.activeCombat; r += 1) {
          if (!observedLethalChipCap && r === 0) {
            const probe = cloneState(s);
            probe.activeCombat!.enemyHp = 2;
            const probeRes = step(probe, { type: 'COMBAT_ATTACK' }, reg);
            const probeEv = probeRes.events.find((e) => e.type === 'COMBAT_TURN' && e.actor === 'player');
            if (probeEv && probeEv.type === 'COMBAT_TURN' && probeEv.outcome === 'parry' && probeEv.damage >= 5) {
              // Enemy had 2 HP, parry chip >= 5 -> actual loss is 2, never chip - 1
              expect(probeRes.nextState.activeCombat).toBeNull();
              observedLethalChipCap = true;
            }
          }
          const prevDirect = s.activeCombat.growthTrack?.directDamageDealt ?? 0;
          const prevTotal = s.activeCombat.growthTrack?.totalDamageDealt ?? 0;
          const preHp = s.activeCombat.enemyHp;
          const res = step(s, { type: 'COMBAT_ATTACK' }, reg);
          const pEv = res.events.find((e) => e.type === 'COMBAT_TURN' && e.actor === 'player');
          s = res.nextState;
          if (pEv && pEv.type === 'COMBAT_TURN' && pEv.outcome === 'parry' && pEv.damage > 1 && s.activeCombat) {
            const expectedDelta = Math.min(preHp - s.activeCombat.enemyHp, pEv.damage - 1);
            expect((s.activeCombat.growthTrack?.directDamageDealt ?? 0) - prevDirect).toBe(expectedDelta);
            expect((s.activeCombat.growthTrack?.totalDamageDealt ?? 0) - prevTotal).toBe(expectedDelta);
            observedChipGt1 = true;
            break;
          }
        }
      }
      if (!observedChipEq1) {
        let sLow = makeLingxueHero(reg, 5, { seed, intStat: 20, weaponItemId: null, hpOverride: 5000 });
        sLow = step(sLow, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
        sLow = step(sLow, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
        for (let r = 0; r < 8 && sLow.activeCombat; r += 1) {
          const prevDirect = sLow.activeCombat.growthTrack?.directDamageDealt ?? 0;
          const prevTotal = sLow.activeCombat.growthTrack?.totalDamageDealt ?? 0;
          const res = step(sLow, { type: 'COMBAT_ATTACK' }, reg);
          const pEv = res.events.find((e) => e.type === 'COMBAT_TURN' && e.actor === 'player');
          sLow = res.nextState;
          if (pEv && pEv.type === 'COMBAT_TURN' && pEv.outcome === 'parry' && pEv.damage === 1 && sLow.activeCombat) {
            expect((sLow.activeCombat.growthTrack?.directDamageDealt ?? 0) - prevDirect).toBe(0);
            expect((sLow.activeCombat.growthTrack?.totalDamageDealt ?? 0) - prevTotal).toBe(0);
            observedChipEq1 = true;
            break;
          }
        }
      }
    }
    expect(observedChipGt1).toBe(true);
    expect(observedChipEq1).toBe(true);
  });

  it('2) Credits round-end enemy poison DOT (clamped to remaining HP) to totalDamageDealt only, supports glancing poison builds, and excludes enemy self_hp_cost_pct', () => {
    const reg = loadWorldRegistry();

    // 2a) E2E poison DOT adds actualPoison to totalDamageDealt without inflating directDamageDealt
    let s = makeLingxueHero(reg, 80, { seed: 11320, hpOverride: 10_000 });
    s = step(s, { type: 'TELEPORT', targetNodeId: 'hanmei_hall' }, reg).nextState;
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_p2_lingxue_bai_chenshuang', mode: 'spar' }, reg).nextState;
    expect(s.activeCombat).not.toBeNull();
    s.activeCombat!.enemyStunRounds = 2;
    s.activeCombat!.playerStunRounds = 1; // Player skips attack -> 0 direct damage this round, poison ticks at end of round!
    s.activeCombat!.activeStatuses = [
      { id: 'enemy:poison', side: 'enemy', kind: 'poison', delta: 24, remainingRounds: 2, sourceName: '迷烟障目' },
    ];
    s.activeCombat!.growthTrack = {
      playerActions: 1,
      roundsFought: 1,
      directHitsLanded: 0,
      piercedHits: 0,
      directDamageDealt: 0,
      totalDamageDealt: 0,
      internalInjuryDealt: 0,
      usedSkills: {},
    };
    const hpBefore = s.activeCombat!.enemyHp;
    const afterDot = step(s, { type: 'COMBAT_ATTACK' }, reg).nextState;
    expect(afterDot.activeCombat).not.toBeNull();
    expect(hpBefore - afterDot.activeCombat!.enemyHp).toBe(24);
    expect(afterDot.activeCombat!.growthTrack?.directDamageDealt).toBe(0);
    expect(afterDot.activeCombat!.growthTrack?.totalDamageDealt).toBe(24);

    // 2b) Poison-only non-pierced build with playerActions >= 1 elevates to glancing; zero-action flee stays none
    const bai = getNpc(reg, 'npc_p2_lingxue_bai_chenshuang');
    const poisonGlancing = computeCombatGrowthSettlement(
      s,
      bai,
      'spar',
      'spar_loss',
      {
        playerActions: 2,
        roundsFought: 4,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        totalDamageDealt: 180,
        internalInjuryDealt: 0,
        usedSkills: { skill_xuanying_cangming_force: 3, skill_lingxue_hanmei_sword: 2 },
      },
      bai.combat_stats.full_hp,
      reg,
    );
    expect(poisonGlancing.tier).toBe('glancing');

    // Free 0-hit poison posture act_xuanying_miyan does NOT increment playerActions
    let sMiyan = makeLingxueHero(reg, 120, {
      seed: 11321,
      hpOverride: 10_000,
      extraSkills: { skill_xuanying_cangming_force: 120 },
    });
    sMiyan.player.equippedSkills.force = 'skill_xuanying_cangming_force';
    syncPlayerDerivedCaps(sMiyan, reg);
    sMiyan = step(sMiyan, { type: 'TELEPORT', targetNodeId: 'hanmei_hall' }, reg).nextState;
    sMiyan = step(sMiyan, { type: 'START_COMBAT', npcId: 'npc_p2_lingxue_bai_chenshuang', mode: 'spar' }, reg).nextState;
    sMiyan.activeCombat!.playerStunRounds = 0;
    const miyanRes = resolveCombatSpecialInPlace(sMiyan, 'act_xuanying_miyan', reg);
    expect(miyanRes.accepted).toBe(true);
    expect(sMiyan.activeCombat!.growthTrack?.playerActions).toBe(0);
    expect(sMiyan.activeCombat!.growthTrack?.fpSpent).toBeGreaterThan(0);

    // 2c) Enemy self_hp_cost_pct (霜狼毒手 血煞燃脉 8%) strictly adds +0 to totalDamageDealt
    let observedEnemySelfCost = false;
    for (let seed = 11325; seed < 11385 && !observedEnemySelfCost; seed += 1) {
      let sWolf = makeLingxueHero(reg, 180, { seed, hpOverride: 10_000 });
      sWolf = step(sWolf, { type: 'TELEPORT', targetNodeId: 'shuanglang_cove' }, reg).nextState;
      sWolf = step(sWolf, { type: 'START_COMBAT', npcId: 'npc_p3_liuling_shuanglang_chief', mode: 'spar' }, reg).nextState;
      if (!sWolf.activeCombat) continue;
      for (let r = 0; r < 12 && sWolf.activeCombat; r += 1) {
        // Put enemy's other actives on cooldown so AI cleanly picks 血煞燃脉 (self_hp_cost_pct=0.08)
        sWolf.activeCombat.enemyCooldowns = {
          act_chisha_shigu: 5,
          act_xuanying_miyan: 5,
          act_xuanying_mizong: 5,
        };
        sWolf.activeCombat.playerStunRounds = 1;
        const preTotal = sWolf.activeCombat.growthTrack?.totalDamageDealt ?? 0;
        const preDirect = sWolf.activeCombat.growthTrack?.directDamageDealt ?? 0;
        const stepRes = step(sWolf, { type: 'COMBAT_ATTACK' }, reg);
        const logText = stepRes.textBlocks.flatMap((b) => b.spans.map((sp) => sp.text)).join('');
        sWolf = stepRes.nextState;
        if (logText.includes('血煞燃脉') && logText.includes('燃脉自损') && sWolf.activeCombat) {
          // Math.floor(2050 * 0.08) = 164 self HP lost upfront; even if lifesteal heals back, self-harm MUST add +0 to tracked damage!
          expect(
            stepRes.textBlocks.some((b) => b.spans.some((sp) => sp.kind === 'stamp' && sp.text === '燃脉自损')),
          ).toBe(true);
          expect(sWolf.activeCombat.growthTrack?.totalDamageDealt ?? 0).toBe(preTotal);
          expect(sWolf.activeCombat.growthTrack?.directDamageDealt ?? 0).toBe(preDirect);
          observedEnemySelfCost = true;
          break;
        }
      }
    }
    expect(observedEnemySelfCost).toBe(true);
  });

  it('3) Rewards breaking through healing bosses (李清漪 142% > 100%) and hard-caps over-damage strictly at 2.0x (500% === 200%)', () => {
    const reg = loadWorldRegistry();
    const li = getNpc(reg, 'npc_p3_huajian_li_qingyi');
    const hero = makeLingxueHero(reg, 190, { intStat: 38 });
    const fullHp = li.combat_stats.full_hp;

    const runAtDmg = (mult: number, outcome: 'spar_win' | 'spar_loss', effEx = 24) =>
      computeCombatGrowthSettlement(
        hero,
        li,
        'spar',
        outcome,
        {
          playerActions: 20,
          roundsFought: 20,
          directHitsLanded: 16,
          piercedHits: 12,
          directDamageDealt: Math.round(fullHp * mult),
          totalDamageDealt: Math.round(fullHp * mult),
          enemyAttacksEndured: effEx,
          fpSpent: 1600,
          internalInjuryDealt: 0,
          usedSkills: { skill_lingxue_hanmei_sword: 44, basic_sword: 16, skill_lingxue_hanyu_force: 18 },
        },
        fullHp,
        reg,
      );

    const w100 = runAtDmg(1.0, 'spar_win', 6);
    const w142 = runAtDmg(1.42, 'spar_win', 6);
    const w200 = runAtDmg(2.0, 'spar_win', 6);
    const w500 = runAtDmg(5.0, 'spar_win', 6);
    expect(w142.expGain).toBeGreaterThan(w100.expGain);
    expect(w200.expGain).toBeGreaterThan(w142.expGain);
    expect(w500.expGain).toBe(w200.expGain);
    expect(w500.potGain).toBe(w200.potGain);
    expect(w500.skillGains).toEqual(w200.skillGains);
    // Exact +25% cap at 2.0x when enduranceFactor = 0 (effEx = 6)
    expect(w200.expGain).toBe(Math.round(w100.expGain * 1.25));

    // Combined win bonus hard-caps at +45% (200% & 500% at effEx=30..200 strictly equal)
    const wMax200 = runAtDmg(2.0, 'spar_win', 30);
    const wMax500 = runAtDmg(5.0, 'spar_win', 150);
    expect(wMax500.expGain).toBe(wMax200.expGain);
    expect(wMax500.skillGains).toEqual(wMax200.skillGains);
    expect(wMax200.expGain).toBeLessThanOrEqual(Math.round(w100.expGain * 1.45));

    // Loss: at effEx=6 (before endurance saturates penCap 0.92x), 142% strictly beats 100%; at effEx=24, 500% === 200% < base modeWinExp
    const l100Short = runAtDmg(1.0, 'spar_loss', 6);
    const l142Short = runAtDmg(1.42, 'spar_loss', 6);
    expect(l142Short.expGain).toBeGreaterThan(l100Short.expGain);

    const l200 = runAtDmg(2.0, 'spar_loss', 24);
    const l500 = runAtDmg(5.0, 'spar_loss', 24);
    expect(l200.expGain).toBeGreaterThan(l100Short.expGain);
    expect(l500.expGain).toBe(l200.expGain);
    expect(l500.expGain).toBeLessThan(w100.expGain);
  });

  it('4) Counts enemyAttacksEndured only on live enemy strikes (0 on enemy stun & 0-hit posture) and keeps free 0-hit posture from inflating playerActions', () => {
    const reg = loadWorldRegistry();

    // 4a) Free 0-hit posture (act_guiyuan_ningqi, consumes_turn=false, hits=0) does NOT increment playerActions; immediate flee -> tier='none', 0 exp
    let sFree = makeLingxueHero(reg, 60, {
      seed: 11340,
      extraSkills: { skill_guiyuan_force: 60 },
    });
    sFree.player.equippedSkills.force = 'skill_guiyuan_force';
    syncPlayerDerivedCaps(sFree, reg);
    sFree = step(sFree, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
    sFree = step(sFree, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    expect(sFree.activeCombat).not.toBeNull();
    sFree.activeCombat!.playerStunRounds = 0;
    const freeRes = step(sFree, { type: 'COMBAT_SPECIAL', activeId: 'act_guiyuan_ningqi' }, reg);
    expect(freeRes.accepted).toBe(true);
    sFree = freeRes.nextState;
    expect(sFree.activeCombat!.growthTrack?.playerActions).toBe(0);
    expect(sFree.activeCombat!.growthTrack?.fpSpent).toBeGreaterThan(0);
    expect(sFree.activeCombat!.growthTrack?.usedSkills['skill_guiyuan_force']).toBeGreaterThan(0);
    const expBeforeFlee = sFree.player.exp;
    const potBeforeFlee = sFree.player.potential;
    const fleeRes = step(sFree, { type: 'COMBAT_FLEE' }, reg);
    expect(fleeRes.nextState.activeCombat).toBeNull();
    expect(fleeRes.nextState.player.exp).toBe(expBeforeFlee);
    expect(fleeRes.nextState.player.potential).toBe(potBeforeFlee);

    // 4b) Enemy stunned turn: roundsFought +1, enemyAttacksEndured +0
    let sStun = makeLingxueHero(reg, 80, { seed: 11341 });
    sStun = step(sStun, { type: 'TELEPORT', targetNodeId: 'hanmei_hall' }, reg).nextState;
    sStun = step(sStun, { type: 'START_COMBAT', npcId: 'npc_p2_lingxue_bai_chenshuang', mode: 'spar' }, reg).nextState;
    sStun.activeCombat!.enemyStunRounds = 2;
    sStun.activeCombat!.playerStunRounds = 0;
    const preRounds = sStun.activeCombat!.growthTrack?.roundsFought ?? 0;
    const preEndured = sStun.activeCombat!.growthTrack?.enemyAttacksEndured ?? 0;
    const afterStun = step(sStun, { type: 'COMBAT_ATTACK' }, reg).nextState;
    expect(afterStun.activeCombat!.growthTrack?.roundsFought).toBe(preRounds + 1);
    expect(afterStun.activeCombat!.growthTrack?.enemyAttacksEndured ?? 0).toBe(preEndured);

    // 4c) Enemy live strike (normal / 1-hit / multi-hit): enemyAttacksEndured increments by exact enemy strike events
    let observedEnemyLiveStrike = false;
    for (let seed = 11342; seed < 11360 && !observedEnemyLiveStrike; seed += 1) {
      let sLive = makeLingxueHero(reg, 100, { seed });
      sLive = step(sLive, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
      sLive = step(sLive, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
      if (!sLive.activeCombat) continue;
      const beforeEnd = sLive.activeCombat.growthTrack?.enemyAttacksEndured ?? 0;
      const res = step(sLive, { type: 'COMBAT_ATTACK' }, reg);
      const enemyStrikeEvents = res.events.filter(
        (e) => e.type === 'COMBAT_TURN' && e.actor === 'enemy' && e.outcome !== 'stunned',
      );
      if (enemyStrikeEvents.length > 0 && res.nextState.activeCombat) {
        expect((res.nextState.activeCombat.growthTrack?.enemyAttacksEndured ?? 0) - beforeEnd).toBe(
          enemyStrikeEvents.length,
        );
        observedEnemyLiveStrike = true;
      }
    }
    expect(observedEnemyLiveStrike).toBe(true);
  });

  it('5) Blocks idle-inhale, high-tier stomping, 梅婆婆 sub-skill farming, stun-cheese, and proves strict EXP/round decay across N=6..200', () => {
    const reg = loadWorldRegistry();
    const zhou = getNpc(reg, 'npc_wu_instructor');
    const ruffian = getNpc(reg, 'npc_evil_ruffian');
    const meipopo = getNpc(reg, 'npc_p3_huajian_meipopo');
    const li = getNpc(reg, 'npc_p3_huajian_li_qingyi');

    // 5a) Lv15 1 punch + 29 rounds inhale idle -> effEx=1 <= 6 -> 0 endurance bonus
    const lv15 = makeLingxueHero(reg, 15, { intStat: 20 });
    const idle30 = computeCombatGrowthSettlement(
      lv15,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 1,
        roundsFought: 30,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        enemyAttacksEndured: 30,
        internalInjuryDealt: 0,
        usedSkills: { skill_lingxue_hanmei_sword: 2 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    const noEndure = computeCombatGrowthSettlement(
      lv15,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 1,
        roundsFought: 30,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        enemyAttacksEndured: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_lingxue_hanmei_sword: 2 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(idle30.expGain).toBe(noEndure.expGain);
    expect(idle30.potGain).toBe(noEndure.potGain);

    // 5b) Max-level Lv250 stomping ruffian (r < 0.7) for 30 rounds & 500% HP -> strictly +0.0% bonus
    const lv250 = makeLingxueHero(reg, 250, { intStat: 38 });
    const stompBase = computeCombatGrowthSettlement(
      lv250,
      ruffian,
      'duel',
      'duel_win',
      {
        playerActions: 3,
        roundsFought: 3,
        directHitsLanded: 3,
        piercedHits: 3,
        directDamageDealt: ruffian.combat_stats.full_hp,
        totalDamageDealt: ruffian.combat_stats.full_hp,
        enemyAttacksEndured: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_lingxue_hanmei_sword: 6 },
      },
      ruffian.combat_stats.full_hp,
      reg,
    );
    const stompFarm = computeCombatGrowthSettlement(
      lv250,
      ruffian,
      'duel',
      'duel_win',
      {
        playerActions: 30,
        roundsFought: 30,
        directHitsLanded: 30,
        piercedHits: 30,
        directDamageDealt: ruffian.combat_stats.full_hp * 5,
        totalDamageDealt: ruffian.combat_stats.full_hp * 5,
        enemyAttacksEndured: 30,
        internalInjuryDealt: 0,
        usedSkills: { skill_lingxue_hanmei_sword: 6 },
      },
      ruffian.combat_stats.full_hp,
      reg,
    );
    expect(stompFarm.expGain).toBe(stompBase.expGain);
    expect(stompFarm.potGain).toBe(stompBase.potGain);

    // 5c) P=240 hero carrying Lv 60..120 cross-sect sub-skill farming weak 梅婆婆 (r < 0.7): mFight === 1 & effort <= 20 (ADV-SPEC-P1-04)
    const lv240WithSub = makeLingxueHero(reg, 240, {
      intStat: 38,
      extraSkills: { skill_xuanzhen_liangyi_sword: 90 },
    });
    const meiBase = computeCombatGrowthSettlement(
      lv240WithSub,
      meipopo,
      'spar',
      'spar_win',
      {
        playerActions: 10,
        roundsFought: 10,
        directHitsLanded: 10,
        piercedHits: 10,
        directDamageDealt: meipopo.combat_stats.full_hp,
        totalDamageDealt: meipopo.combat_stats.full_hp,
        enemyAttacksEndured: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_xuanzhen_liangyi_sword: 16 },
      },
      meipopo.combat_stats.full_hp,
      reg,
    );
    const meiFarm = computeCombatGrowthSettlement(
      lv240WithSub,
      meipopo,
      'spar',
      'spar_win',
      {
        playerActions: 24,
        roundsFought: 24,
        directHitsLanded: 24,
        piercedHits: 24,
        directDamageDealt: meipopo.combat_stats.full_hp * 5,
        totalDamageDealt: meipopo.combat_stats.full_hp * 5,
        enemyAttacksEndured: 30,
        internalInjuryDealt: 0,
        usedSkills: { skill_xuanzhen_liangyi_sword: 16 },
      },
      meipopo.combat_stats.full_hp,
      reg,
    );
    expect(meiFarm.expGain).toBe(meiBase.expGain);
    expect(meiFarm.skillGains).toEqual(meiBase.skillGains);

    const meiEffort = computeCombatGrowthSettlement(
      lv240WithSub,
      meipopo,
      'spar',
      'spar_loss',
      {
        playerActions: 24,
        roundsFought: 24,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        enemyAttacksEndured: 30,
        internalInjuryDealt: 0,
        usedSkills: { skill_xuanzhen_liangyi_sword: 16 },
      },
      meipopo.combat_stats.full_hp,
      reg,
    );
    expect(meiEffort.tier).toBe('effort');
    expect(meiEffort.skillGains[0]?.gain ?? 0).toBeLessThanOrEqual(20);

    // 5d) Stun-lock cheese 15 rounds (enemyAttacksEndured=0) -> 0 endurance bonus
    const lv190 = makeLingxueHero(reg, 190, { intStat: 28 });
    const stunCheese = computeCombatGrowthSettlement(
      lv190,
      li,
      'spar',
      'spar_win',
      {
        playerActions: 15,
        roundsFought: 15,
        directHitsLanded: 15,
        piercedHits: 15,
        directDamageDealt: li.combat_stats.full_hp,
        totalDamageDealt: li.combat_stats.full_hp,
        enemyAttacksEndured: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_lingxue_hanmei_sword: 20 },
      },
      li.combat_stats.full_hp,
      reg,
    );
    const shortWin = computeCombatGrowthSettlement(
      lv190,
      li,
      'spar',
      'spar_win',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 5,
        piercedHits: 5,
        directDamageDealt: li.combat_stats.full_hp,
        totalDamageDealt: li.combat_stats.full_hp,
        enemyAttacksEndured: 5,
        internalInjuryDealt: 0,
        usedSkills: { skill_lingxue_hanmei_sword: 20 },
      },
      li.combat_stats.full_hp,
      reg,
    );
    expect(stunCheese.expGain).toBe(shortWin.expGain);

    // 5e) Continuous N=6..200 strict EXP/round decay (0 upticks) & 0 incremental EXP for N=30..200
    for (const outcome of ['spar_win', 'duel_win', 'spar_loss'] as const) {
      const mode = outcome === 'duel_win' ? 'duel' : 'spar';
      let prevRate = Infinity;
      let expAt30 = 0;
      for (let n = 6; n <= 200; n += 1) {
        const res = computeCombatGrowthSettlement(
          lv190,
          li,
          mode,
          outcome,
          {
            playerActions: n,
            roundsFought: n,
            directHitsLanded: outcome === 'spar_loss' ? 5 : n,
            piercedHits: outcome === 'spar_loss' ? 3 : n,
            directDamageDealt: outcome === 'spar_loss' ? 1200 : li.combat_stats.full_hp,
            totalDamageDealt: outcome === 'spar_loss' ? 1200 : li.combat_stats.full_hp,
            enemyAttacksEndured: n,
            internalInjuryDealt: 0,
            usedSkills: { skill_lingxue_hanmei_sword: 20 },
          },
          li.combat_stats.full_hp,
          reg,
        );
        const rate = res.expGain / n;
        expect(rate).toBeLessThan(prevRate);
        prevRate = rate;
        if (n === 30) expAt30 = res.expGain;
        if (n > 30) expect(res.expGain).toBe(expAt30);
      }
    }
  });

  it('6) Enforces global monotonic tier chain 0 <= effort <= glancing <= penetrated < modeWinExp <= effectiveWinExp and spar < duel across full matrix', () => {
    const reg = loadWorldRegistry();
    const npcs = [
      getNpc(reg, 'npc_evil_ruffian'),
      getNpc(reg, 'npc_wu_instructor'),
      getNpc(reg, 'npc_p3_liuling_duanhun_chief'),
      getNpc(reg, 'npc_p2_lingxue_bai_chenshuang'),
      getNpc(reg, 'npc_p3_guixu_shadow'),
      makeSyntheticNpc(getNpc(reg, 'npc_wu_instructor'), 'bounty_target_test_180', 180, 2000),
    ];

    for (const pLv of [1, 15, 60, 150, 210, 250]) {
      const hero = makeLingxueHero(reg, pLv, { intStat: 28 });
      for (const npc of npcs) {
        const fullHp = npc.combat_stats.full_hp;
        for (const dMult of [0.25, 1.0, 1.5, 2.0, 5.0]) {
          for (const effEx of [0, 6, 15, 30, 80]) {
            const rounds = Math.max(4, effEx);
            const mk = (overrides: Partial<CombatGrowthTracker>): CombatGrowthTracker => ({
              playerActions: rounds,
              roundsFought: rounds,
              directHitsLanded: 0,
              piercedHits: 0,
              directDamageDealt: 0,
              totalDamageDealt: 0,
              enemyAttacksEndured: effEx,
              internalInjuryDealt: 0,
              usedSkills: { skill_lingxue_hanmei_sword: 12 },
              ...overrides,
            });
            const dmg = Math.max(20, Math.round(fullHp * dMult));

            const results: Record<'spar' | 'duel', { eff: number; gl: number; pen: number; baseWin: number; win: number; pot: number }> = {
              spar: { eff: 0, gl: 0, pen: 0, baseWin: 0, win: 0, pot: 0 },
              duel: { eff: 0, gl: 0, pen: 0, baseWin: 0, win: 0, pot: 0 },
            };

            for (const mode of ['spar', 'duel'] as const) {
              const loseOutcome = mode === 'duel' ? 'defeat' : 'spar_loss';
              const winOutcome = mode === 'duel' ? 'duel_win' : 'spar_win';
              const rEff = computeCombatGrowthSettlement(hero, npc, mode, loseOutcome, mk({}), fullHp, reg);
              const rGl = computeCombatGrowthSettlement(
                hero,
                npc,
                mode,
                loseOutcome,
                mk({ directDamageDealt: dmg, totalDamageDealt: dmg, directHitsLanded: 2 }),
                fullHp,
                reg,
              );
              const rPen = computeCombatGrowthSettlement(
                hero,
                npc,
                mode,
                loseOutcome,
                mk({ directDamageDealt: dmg, totalDamageDealt: dmg, directHitsLanded: 4, piercedHits: 3 }),
                fullHp,
                reg,
              );
              const rBaseWin = computeCombatGrowthSettlement(
                hero,
                npc,
                mode,
                winOutcome,
                mk({
                  directDamageDealt: fullHp,
                  totalDamageDealt: fullHp,
                  directHitsLanded: 6,
                  piercedHits: 6,
                  enemyAttacksEndured: 0,
                }),
                fullHp,
                reg,
              );
              const rWin = computeCombatGrowthSettlement(
                hero,
                npc,
                mode,
                winOutcome,
                mk({ directDamageDealt: dmg, totalDamageDealt: dmg, directHitsLanded: 6, piercedHits: 6 }),
                fullHp,
                reg,
              );

              expect(rEff.tier).toBe('effort');
              expect(rGl.tier).toBe('glancing');
              expect(rPen.tier).toBe('penetrated');
              expect(rEff.expGain).toBeGreaterThanOrEqual(0);
              expect(rEff.expGain).toBeLessThanOrEqual(rGl.expGain);
              expect(rGl.expGain).toBeLessThanOrEqual(rPen.expGain);
              expect(rPen.expGain).toBeLessThan(rBaseWin.expGain);
              expect(rBaseWin.expGain).toBeLessThanOrEqual(rWin.expGain);

              results[mode] = {
                eff: rEff.expGain,
                gl: rGl.expGain,
                pen: rPen.expGain,
                baseWin: rBaseWin.expGain,
                win: rWin.expGain,
                pot: rWin.potGain,
              };
            }

            expect(results.spar.win).toBeLessThan(results.duel.win);
            expect(results.spar.pot).toBeLessThan(results.duel.pot);
          }
        }
      }
    }
  });

  it('7) Delivers 4.3%~6.0% primary progression across Lv 60..250 (7-skill total <= 4% of pot value) and 0 regression across Lv 240..254 vs all 9 grandmasters & E=200', () => {
    const reg = loadWorldRegistry();
    const zhou = getNpc(reg, 'npc_wu_instructor');
    const duanhun = getNpc(reg, 'npc_p3_liuling_duanhun_chief');
    const bai = getNpc(reg, 'npc_p2_lingxue_bai_chenshuang');
    const yan = getNpc(reg, 'npc_p2_bagua_yan_zidian');
    const mingxin = getNpc(reg, 'npc_p3_guixu_mingxin');

    // 7a) 6 high/mid-tier anchors (Lv 60..250)
    const anchors: Array<[lv: number, npc: NpcDef, intStat: number]> = [
      [60, zhou, 26],
      [100, makeSyntheticNpc(zhou, 'peer_100', 105, 1200), 30],
      [150, duanhun, 35],
      [190, bai, 28],
      [240, yan, 38],
      [250, bai, 38],
      [250, mingxin, 38],
    ];
    for (const [lv, npc, intStat] of anchors) {
      const hero = makeLingxueHero(reg, lv, { intStat, maxfp: Math.max(800, lv * 15) });
      const res = computeCombatGrowthSettlement(
        hero,
        npc,
        'spar',
        'spar_win',
        {
          playerActions: 16,
          roundsFought: 16,
          directHitsLanded: 12,
          piercedHits: 12,
          directDamageDealt: npc.combat_stats.full_hp,
          totalDamageDealt: npc.combat_stats.full_hp,
          enemyAttacksEndured: 20,
          fpSpent: Math.round(hero.player.maxfp * 0.54),
          internalInjuryDealt: 0,
          usedSkills: {
            skill_lingxue_hanmei_sword: 44,
            skill_lingxue_hanyu_force: 20,
            skill_lingxue_jinghong_step: 20,
            basic_force: 18,
            basic_sword: 14,
            basic_dodge: 6,
            basic_parry: 4,
          },
        },
        npc.combat_stats.full_hp,
        reg,
      );
      const thr = computeSkillUpgradeThreshold(lv);
      const primary = res.skillGains.find((g) => g.skillId === 'skill_lingxue_hanmei_sword')?.gain ?? 0;
      const ratioPct = (primary / thr) * 100;
      expect(ratioPct).toBeGreaterThanOrEqual(4.3);
      expect(ratioPct).toBeLessThanOrEqual(6.0);

      // Total 7-skill combat progress vs same-bout potential purchasing power (<=4% at Lv 150..250, <=7% at Lv 60..100 long-bout)
      const totalProg = res.skillGains.reduce((acc, g) => acc + g.gain, 0);
      const avgProgPerPot = (Math.floor(intStat / 2) + (intStat - 1) / 2) / 2 + Math.floor(hero.player.baseLuc / 5) / 2;
      const potPurchasingProg = res.potGain * Math.max(12, avgProgPerPot);
      expect(totalProg / potPurchasingProg).toBeLessThanOrEqual(lv >= 150 ? 0.04 : 0.07);
    }

    // 7b) Lv 240..254 monotonic non-decreasing against ALL 9 grandmasters + E=200 boundary (ADV-SPEC-P1-03)
    const grandmasters: NpcDef[] = [
      getNpc(reg, 'npc_p2_lone_hero_chu'),
      getNpc(reg, 'npc_p3_jianlu_feng_bailian'),
      getNpc(reg, 'npc_p2_yuntai_xuanwei'),
      getNpc(reg, 'npc_p3_huajian_li_qingyi'),
      getNpc(reg, 'npc_p3_liuling_heifeng_chief'),
      getNpc(reg, 'npc_p2_lingxue_bai_chenshuang'),
      getNpc(reg, 'npc_p3_xuanying_xie_wuying'),
      getNpc(reg, 'npc_p2_bagua_yan_zidian'),
      getNpc(reg, 'npc_p3_guixu_shadow'),
      makeSyntheticNpc(bai, 'gm_floor_e200', 200, 2200),
    ];
    for (const gm of grandmasters) {
      let prevGain = -1;
      for (const lv of [240, 250, 251, 252, 253, 254]) {
        const hero = makeLingxueHero(reg, lv, { intStat: 38, expOverride: computeExpGateForSkillLevel(255) });
        const res = computeCombatGrowthSettlement(
          hero,
          gm,
          'spar',
          'spar_win',
          {
            playerActions: 16,
            roundsFought: 16,
            directHitsLanded: 12,
            piercedHits: 12,
            directDamageDealt: gm.combat_stats.full_hp,
            totalDamageDealt: gm.combat_stats.full_hp,
            enemyAttacksEndured: 20,
            fpSpent: 1500,
            internalInjuryDealt: 0,
            usedSkills: { skill_lingxue_hanmei_sword: 44 },
          },
          gm.combat_stats.full_hp,
          reg,
        );
        const gain = res.skillGains.find((g) => g.skillId === 'skill_lingxue_hanmei_sword')?.gain ?? 0;
        expect(gain).toBeGreaterThanOrEqual(prevGain);
        prevGain = gain;
      }
    }
  });

  it('8) Reproduces exact Table 3-1 21:02 白沉霜 16-round benchmark across int=24/28/38 and fixes primary-sword > force > dodge ordering even at unequal levels', () => {
    const reg = loadWorldRegistry();
    const bai = getNpc(reg, 'npc_p2_lingxue_bai_chenshuang');
    const screenshotTrack: CombatGrowthTracker = {
      playerActions: 16,
      roundsFought: 16,
      directHitsLanded: 12,
      piercedHits: 12,
      directDamageDealt: bai.combat_stats.full_hp,
      totalDamageDealt: bai.combat_stats.full_hp,
      enemyAttacksEndured: 20,
      fpSpent: 1500,
      internalInjuryDealt: 0,
      usedSkills: {
        skill_lingxue_hanmei_sword: 47,
        skill_lingxue_hanyu_force: 20,
        skill_lingxue_jinghong_step: 20,
        basic_force: 18,
        basic_sword: 14,
        basic_dodge: 6,
        basic_parry: 4,
      },
    };

    const expectedByInt: Record<number, Record<string, number>> = {
      24: {
        skill_lingxue_hanmei_sword: 1651,
        skill_lingxue_hanyu_force: 1051,
        skill_lingxue_jinghong_step: 791,
        basic_force: 787,
        basic_sword: 551,
        basic_dodge: 236,
        basic_parry: 157,
      },
      28: {
        skill_lingxue_hanmei_sword: 1773,
        skill_lingxue_hanyu_force: 1129,
        skill_lingxue_jinghong_step: 850,
        basic_force: 845,
        basic_sword: 591,
        basic_dodge: 253,
        basic_parry: 169,
      },
      38: {
        skill_lingxue_hanmei_sword: 2079,
        skill_lingxue_hanyu_force: 1324,
        skill_lingxue_jinghong_step: 996,
        basic_force: 991,
        basic_sword: 693,
        basic_dodge: 297,
        basic_parry: 198,
      },
    };

    for (const [intStr, expMap] of Object.entries(expectedByInt)) {
      const intStat = Number(intStr);
      // Pre-battle exp=939_600 (P=211.015) -> +24,603 / +11,071 (+16.0% over v1.1.2 21,215 / 9,547)
      const heroPre = makeLingxueHero(reg, 190, { intStat, expOverride: 939_600, maxfp: 2800 });
      const resPre = computeCombatGrowthSettlement(heroPre, bai, 'spar', 'spar_win', screenshotTrack, bai.combat_stats.full_hp, reg);
      expect(resPre.expGain).toBe(24_603);
      expect(resPre.potGain).toBe(11_071);
      for (const [sid, expectedGain] of Object.entries(expMap)) {
        expect(resPre.skillGains.find((g) => g.skillId === sid)?.gain).toBe(expectedGain);
      }

      // Post-battle screenshot exp=960_000 (P=212.532) -> +24,859 / +11,187 (+15.6% over v1.1.2 21,507 / 9,678)
      const heroPost = makeLingxueHero(reg, 190, { intStat, expOverride: 960_000, maxfp: 2800 });
      const resPost = computeCombatGrowthSettlement(heroPost, bai, 'spar', 'spar_win', screenshotTrack, bai.combat_stats.full_hp, reg);
      expect(resPost.expGain).toBe(24_859);
      expect(resPost.potGain).toBe(11_187);
      for (const [sid, expectedGain] of Object.entries(expMap)) {
        expect(resPost.skillGains.find((g) => g.skillId === sid)?.gain).toBe(expectedGain);
      }
    }

    // Unequal-level stress: 惊鸿 175 / 寒梅 195 / 寒玉 190 / 基内 200 (int=24) -> 寒梅 > 寒玉 > 基内 > 惊鸿 > 基剑
    const heroUnequal = makeLingxueHero(reg, 190, {
      intStat: 24,
      expOverride: 939_600,
      maxfp: 2800,
      skillOverrides: {
        skill_lingxue_jinghong_step: 175,
        skill_lingxue_hanmei_sword: 195,
        skill_lingxue_hanyu_force: 190,
        basic_force: 200,
        basic_sword: 195,
      },
    });
    const resU = computeCombatGrowthSettlement(heroUnequal, bai, 'spar', 'spar_win', screenshotTrack, bai.combat_stats.full_hp, reg);
    const g = (sid: string) => resU.skillGains.find((x) => x.skillId === sid)?.gain ?? 0;
    expect(g('skill_lingxue_hanmei_sword')).toBe(1715);
    expect(g('skill_lingxue_hanyu_force')).toBe(1051);
    expect(g('basic_force')).toBe(847);
    expect(g('skill_lingxue_jinghong_step')).toBe(704);
    expect(g('basic_sword')).toBe(571);
    expect(g('skill_lingxue_hanmei_sword')).toBeGreaterThan(g('skill_lingxue_hanyu_force'));
    expect(g('skill_lingxue_hanyu_force')).toBeGreaterThan(g('basic_force'));
    expect(g('basic_force')).toBeGreaterThan(g('skill_lingxue_jinghong_step'));
    expect(g('skill_lingxue_jinghong_step')).toBeGreaterThan(g('basic_sword'));
  });

  it('9) Verifies FP-spend sensitivity, E2E fpSpent across attack/special/inhale, 8-force rotation 0-cloning, and 1-round burst-flee self-cap (ADV-SPEC-P1-01)', () => {
    const reg = loadWorldRegistry();
    const bai = getNpc(reg, 'npc_p2_lingxue_bai_chenshuang');
    const hero = makeLingxueHero(reg, 190, { intStat: 28, maxfp: 2800 });

    // 9a) Higher fpSpent yields higher force gain at identical uses
    const mkForceTrack = (fpSpent: number): CombatGrowthTracker => ({
      playerActions: 16,
      roundsFought: 16,
      directHitsLanded: 12,
      piercedHits: 12,
      directDamageDealt: bai.combat_stats.full_hp,
      totalDamageDealt: bai.combat_stats.full_hp,
      enemyAttacksEndured: 20,
      fpSpent,
      internalInjuryDealt: 0,
      usedSkills: { skill_lingxue_hanmei_sword: 40, skill_lingxue_hanyu_force: 16, basic_force: 16 },
    });
    const highFp = computeCombatGrowthSettlement(hero, bai, 'spar', 'spar_win', mkForceTrack(1500), bai.combat_stats.full_hp, reg);
    const lowFp = computeCombatGrowthSettlement(hero, bai, 'spar', 'spar_win', mkForceTrack(100), bai.combat_stats.full_hp, reg);
    expect(highFp.skillGains.find((g) => g.skillId === 'skill_lingxue_hanyu_force')!.gain).toBeGreaterThan(
      lowFp.skillGains.find((g) => g.skillId === 'skill_lingxue_hanyu_force')!.gain,
    );

    // 9b) E2E combat inhale, normal attack with fpPlus, and special move all accumulate fpSpent while keeping v105 usedSkills symmetry
    let sE2E = makeLingxueHero(reg, 120, { seed: 11390, hpOverride: 10_000 });
    sE2E.player.fpPlus = 20;
    sE2E.player.hp = sE2E.player.maxhp - 60;
    sE2E = step(sE2E, { type: 'TELEPORT', targetNodeId: 'hanmei_hall' }, reg).nextState;
    sE2E = step(sE2E, { type: 'START_COMBAT', npcId: 'npc_p2_lingxue_bai_chenshuang', mode: 'spar' }, reg).nextState;
    expect(sE2E.activeCombat).not.toBeNull();
    sE2E.activeCombat!.enemyStunRounds = 4;
    sE2E.activeCombat!.playerStunRounds = 0;

    sE2E = step(sE2E, { type: 'COMBAT_INHALE' }, reg).nextState;
    const fpAfterInhale = sE2E.activeCombat!.growthTrack?.fpSpent ?? 0;
    expect(fpAfterInhale).toBeGreaterThan(0);
    expect(sE2E.activeCombat!.growthTrack?.usedSkills['skill_lingxue_hanyu_force']).toBe(1);
    expect(sE2E.activeCombat!.growthTrack?.usedSkills['basic_force']).toBe(1);

    // Run normal attacks until one lands or parries (spends fpPlus)
    let fpAfterAtk = fpAfterInhale;
    for (let i = 0; i < 6 && sE2E.activeCombat && fpAfterAtk === fpAfterInhale; i += 1) {
      sE2E.activeCombat.enemyStunRounds = 4;
      sE2E = step(sE2E, { type: 'COMBAT_ATTACK' }, reg).nextState;
      fpAfterAtk = sE2E.activeCombat?.growthTrack?.fpSpent ?? fpAfterAtk;
    }
    expect(fpAfterAtk).toBeGreaterThan(fpAfterInhale);

    const deck = selectCombatTextDeck(sE2E, reg);
    const sp = deck?.specials.find((x) => x.enabled && (x.fpCost ?? 0) > 0);
    expect(sp).toBeDefined();
    sE2E = step(sE2E, { type: 'COMBAT_SPECIAL', activeId: sp!.activeId }, reg).nextState;
    expect(sE2E.activeCombat?.growthTrack?.fpSpent ?? 0).toBeGreaterThan(fpAfterAtk);

    // 9c) 8-force switch anti-clone (ADV-SPEC-P1-01): 7 1-use forces get 0 cloned fpUses
    const all8Forces = [
      'skill_lingxue_hanyu_force',
      'skill_xuanzhen_liangyi_force',
      'skill_bagua_zhenyue_force',
      'skill_huajian_fanghua_force',
      'skill_chilian_huyuan_force',
      'skill_xuanying_cangming_force',
      'skill_xiaoyao_yangyuan_force',
      'skill_guiyuan_force',
    ];
    const extraForces: Record<string, number> = {};
    for (const f of all8Forces) extraForces[f] = 190;
    const multiForceHero = makeLingxueHero(reg, 190, { intStat: 24, maxfp: 2800, extraSkills: extraForces });
    const used8: Record<string, number> = {
      skill_lingxue_hanmei_sword: 24,
      skill_lingxue_hanyu_force: 20,
      basic_force: 20,
    };
    for (const f of all8Forces.slice(1)) used8[f] = 1;
    const res8WithFp = computeCombatGrowthSettlement(
      multiForceHero,
      bai,
      'spar',
      'spar_win',
      {
        playerActions: 16,
        roundsFought: 16,
        directHitsLanded: 12,
        piercedHits: 12,
        directDamageDealt: bai.combat_stats.full_hp,
        totalDamageDealt: bai.combat_stats.full_hp,
        enemyAttacksEndured: 20,
        fpSpent: 2100,
        internalInjuryDealt: 0,
        usedSkills: used8,
      },
      bai.combat_stats.full_hp,
      reg,
    );
    const res8NoFp = computeCombatGrowthSettlement(
      multiForceHero,
      bai,
      'spar',
      'spar_win',
      {
        playerActions: 16,
        roundsFought: 16,
        directHitsLanded: 12,
        piercedHits: 12,
        directDamageDealt: bai.combat_stats.full_hp,
        totalDamageDealt: bai.combat_stats.full_hp,
        enemyAttacksEndured: 20,
        fpSpent: 0,
        internalInjuryDealt: 0,
        usedSkills: used8,
      },
      bai.combat_stats.full_hp,
      reg,
    );
    for (const f of all8Forces.slice(1)) {
      // floor(12 * 1 / 27) = 0 -> strictly identical to 0 fpSpent!
      expect(res8WithFp.skillGains.find((x) => x.skillId === f)?.gain).toBe(
        res8NoFp.skillGains.find((x) => x.skillId === f)?.gain,
      );
    }

    // 9d) First-round burst-and-flee self-limit: maxfp=1000, fpSpent=822 (fpUses=12), uses=2 -> min(uses, fpShare)=2
    const lowMaxFpHero = makeLingxueHero(reg, 190, { intStat: 28, maxfp: 1000 });
    const burstFleeHuge = computeCombatGrowthSettlement(
      lowMaxFpHero,
      bai,
      'spar',
      'fled',
      {
        playerActions: 1,
        roundsFought: 1,
        directHitsLanded: 5,
        piercedHits: 3,
        directDamageDealt: 600,
        totalDamageDealt: 600,
        enemyAttacksEndured: 1,
        fpSpent: 822,
        internalInjuryDealt: 0,
        usedSkills: { skill_lingxue_hanmei_sword: 3, skill_lingxue_hanyu_force: 2, basic_force: 2 },
      },
      bai.combat_stats.full_hp,
      reg,
    );
    // fpSpent=125 gives fpUses = floor(125*16/1000) = 2 -> must produce identical force gain to fpSpent=822!
    const burstFleeCapped = computeCombatGrowthSettlement(
      lowMaxFpHero,
      bai,
      'spar',
      'fled',
      {
        playerActions: 1,
        roundsFought: 1,
        directHitsLanded: 5,
        piercedHits: 3,
        directDamageDealt: 600,
        totalDamageDealt: 600,
        enemyAttacksEndured: 1,
        fpSpent: 125,
        internalInjuryDealt: 0,
        usedSkills: { skill_lingxue_hanmei_sword: 3, skill_lingxue_hanyu_force: 2, basic_force: 2 },
      },
      bai.combat_stats.full_hp,
      reg,
    );
    expect(burstFleeHuge.skillGains.find((g) => g.skillId === 'skill_lingxue_hanyu_force')?.gain).toBe(
      burstFleeCapped.skillGains.find((g) => g.skillId === 'skill_lingxue_hanyu_force')?.gain,
    );
  });

  it('10) Ensures Lv 29..32 smoothness, rSk/effEx continuity without cliffs, and 0 cross-sect effort cap breaches across Lv 1..255', () => {
    const reg = loadWorldRegistry();
    const bai = getNpc(reg, 'npc_p2_lingxue_bai_chenshuang');

    // 10a) 4 roles across Lv 29 -> 30 -> 31 -> 32 against peer opponent (E = lv, fixed rSk = 1.0): zero downward drops
    const roles = ['skill_lingxue_hanmei_sword', 'skill_lingxue_hanyu_force', 'skill_lingxue_jinghong_step', 'basic_sword'];
    const prevByRole: Record<string, number> = {};
    for (const lv of [29, 30, 31, 32]) {
      const peer = makeSyntheticNpc(bai, `peer_${lv}`, lv, 800);
      const hero = makeLingxueHero(reg, lv, { intStat: 24, maxfp: 800 });
      const res = computeCombatGrowthSettlement(
        hero,
        peer,
        'spar',
        'spar_win',
        {
          playerActions: 10,
          roundsFought: 10,
          directHitsLanded: 8,
          piercedHits: 8,
          directDamageDealt: 800,
          totalDamageDealt: 800,
          enemyAttacksEndured: 10,
          fpSpent: 300,
          internalInjuryDealt: 0,
          usedSkills: {
            skill_lingxue_hanmei_sword: 16,
            skill_lingxue_hanyu_force: 12,
            skill_lingxue_jinghong_step: 12,
            basic_sword: 10,
          },
        },
        800,
        reg,
      );
      for (const sid of roles) {
        const gain = res.skillGains.find((g) => g.skillId === sid)?.gain ?? 0;
        if (prevByRole[sid] !== undefined) expect(gain).toBeGreaterThanOrEqual(prevByRole[sid]!);
        prevByRole[sid] = gain;
      }
    }

    // 10b) rSk smoothness across 0.49..0.52 and 0.74..0.81 (no +39% or 18x cliff!)
    const hero100 = makeLingxueHero(reg, 100, { intStat: 28 });
    const gainAtE = (eLv: number) => {
      const npc = makeSyntheticNpc(bai, `smooth_e_${eLv}`, eLv, 2000);
      const res = computeCombatGrowthSettlement(
        hero100,
        npc,
        'spar',
        'spar_win',
        {
          playerActions: 16,
          roundsFought: 16,
          directHitsLanded: 12,
          piercedHits: 12,
          directDamageDealt: 4000,
          totalDamageDealt: 4000,
          enemyAttacksEndured: 30,
          internalInjuryDealt: 0,
          usedSkills: { skill_lingxue_hanmei_sword: 30 },
        },
        2000,
        reg,
      );
      return res.skillGains.find((g) => g.skillId === 'skill_lingxue_hanmei_sword')?.gain ?? 0;
    };
    const g50 = gainAtE(50);
    const g51 = gainAtE(51);
    expect(g51 - g50).toBeLessThan(Math.max(10, g50 * 0.2));
    const g74 = gainAtE(74);
    const g75 = gainAtE(75);
    const g76 = gainAtE(76);
    expect(g75 / Math.max(1, g74)).toBeLessThan(1.15);
    expect(g76 / Math.max(1, g75)).toBeLessThan(1.15);

    // 10c) effEx = 5..30 smooth effort cap ramp at Lv 250 (no 18x cliff between effEx=7 and effEx=8)
    const lv250 = makeLingxueHero(reg, 250, { intStat: 38 });
    const peer250 = makeSyntheticNpc(bai, 'peer_250_eff', 250, 3000);
    const effGains = [5, 6, 7, 8, 10, 15, 20, 30].map((effEx) => {
      const r = computeCombatGrowthSettlement(
        lv250,
        peer250,
        'spar',
        'spar_loss',
        {
          playerActions: Math.max(6, effEx),
          roundsFought: Math.max(6, effEx),
          directHitsLanded: 0,
          piercedHits: 0,
          directDamageDealt: 0,
          enemyAttacksEndured: effEx,
          internalInjuryDealt: 0,
          usedSkills: { skill_lingxue_hanmei_sword: 44 },
        },
        3000,
        reg,
      );
      return r.skillGains[0]?.gain ?? 0;
    });
    expect(effGains[0]).toBeLessThanOrEqual(20); // effEx=5
    expect(effGains[1]).toBeLessThanOrEqual(20); // effEx=6
    expect(effGains[2]).toBeGreaterThan(20); // effEx=7 starts smooth ramp
    expect(effGains[3]! / effGains[2]!).toBeLessThan(2.5); // effEx=7->8 strictly smooth, never 18x!
    for (let i = 1; i < effGains.length; i += 1) {
      expect(effGains[i]!).toBeGreaterThanOrEqual(effGains[i - 1]!);
    }
    expect(effGains[effGains.length - 1]).toBeLessThanOrEqual(Math.floor(computeSkillUpgradeThreshold(250) * 0.008));

    // 10d) Cross-sect catchup (+35%) strictly obeys effort cap across ALL Lv 1..255 (ADV-SPEC-P1-02 / V113-SPEC-ENG-P1-01)
    for (let lv = 1; lv <= 255; lv += 1) {
      const heroCatch = makeLingxueHero(reg, lv, {
        intStat: 38,
        expOverride: computeExpGateForSkillLevel(255),
        extraSkills: {
          basic_sword: 255,
          skill_xuanzhen_liangyi_sword: Math.min(255, lv + 1),
        },
      });
      const peer = makeSyntheticNpc(bai, `catch_peer_${lv}`, Math.max(lv, 20), 3000);
      const thr = computeSkillUpgradeThreshold(lv);
      const stdEffCap = Math.max(4, Math.min(20, Math.floor(thr * 0.08)));

      for (const effEx of [5, 15, 30]) {
        const res = computeCombatGrowthSettlement(
          heroCatch,
          peer,
          'spar',
          'spar_loss',
          {
            playerActions: effEx,
            roundsFought: effEx,
            directHitsLanded: 0,
            piercedHits: 0,
            directDamageDealt: 0,
            enemyAttacksEndured: effEx,
            internalInjuryDealt: 0,
            usedSkills: { skill_lingxue_hanmei_sword: 44 },
          },
          3000,
          reg,
        );
        expect(res.tier).toBe('effort');
        const gain = res.skillGains[0]?.gain ?? 0;
        if (effEx <= 6 || lv <= 30) {
          expect(gain).toBeLessThanOrEqual(stdEffCap);
          expect(gain).toBeLessThanOrEqual(20);
        } else {
          expect(gain).toBeLessThanOrEqual(Math.max(20, Math.floor(thr * 0.008)));
        }
      }
    }
  });

  it('11) Validates in-combat cross-sect catchup (+35%), 4 hard gates, spar familiarity 0.75x, and 4-mode cultivation PRNG bit-equivalence', () => {
    const reg = loadWorldRegistry();
    const bai = getNpc(reg, 'npc_p2_lingxue_bai_chenshuang');

    // 11a) +35% catchup activates only for non-basic skill strictly below same-category peer, turns off when equal, never triggers for basic
    const baseHero = makeLingxueHero(reg, 100, { intStat: 28, expOverride: computeExpGateForSkillLevel(200) });
    const catchHero = makeLingxueHero(reg, 100, {
      intStat: 28,
      expOverride: computeExpGateForSkillLevel(200),
      extraSkills: { skill_xuanzhen_liangyi_sword: 150 },
    });
    const equalHero = makeLingxueHero(reg, 100, {
      intStat: 28,
      expOverride: computeExpGateForSkillLevel(200),
      extraSkills: { skill_xuanzhen_liangyi_sword: 100 },
    });
    expect(hasCrossSectCatchup(baseHero.player, reg.getSkill('skill_lingxue_hanmei_sword')!, 100, reg)).toBe(false);
    expect(hasCrossSectCatchup(catchHero.player, reg.getSkill('skill_lingxue_hanmei_sword')!, 100, reg)).toBe(true);
    expect(hasCrossSectCatchup(equalHero.player, reg.getSkill('skill_lingxue_hanmei_sword')!, 100, reg)).toBe(false);
    expect(hasCrossSectCatchup(catchHero.player, reg.getSkill('basic_sword')!, 100, reg)).toBe(false);

    const track: CombatGrowthTracker = {
      playerActions: 10,
      roundsFought: 10,
      directHitsLanded: 8,
      piercedHits: 8,
      directDamageDealt: bai.combat_stats.full_hp,
      totalDamageDealt: bai.combat_stats.full_hp,
      enemyAttacksEndured: 10,
      internalInjuryDealt: 0,
      usedSkills: { skill_lingxue_hanmei_sword: 16, basic_sword: 10 },
    };
    const rNoCatch = computeCombatGrowthSettlement(baseHero, bai, 'spar', 'spar_win', track, bai.combat_stats.full_hp, reg);
    const rCatch = computeCombatGrowthSettlement(catchHero, bai, 'spar', 'spar_win', track, bai.combat_stats.full_hp, reg);
    const rEqual = computeCombatGrowthSettlement(equalHero, bai, 'spar', 'spar_win', track, bai.combat_stats.full_hp, reg);

    const gBase = rNoCatch.skillGains.find((g) => g.skillId === 'skill_lingxue_hanmei_sword')!.gain;
    const gCatch = rCatch.skillGains.find((g) => g.skillId === 'skill_lingxue_hanmei_sword')!.gain;
    const gEqual = rEqual.skillGains.find((g) => g.skillId === 'skill_lingxue_hanmei_sword')!.gain;
    // catchHero & equalHero share identical cross-sect mastery.int bonus (excess=100), so gCatch is strictly floor(gEqual * 135 / 100)
    expect(gCatch).toBe(Math.floor((gEqual * 135) / 100));
    expect(gCatch).toBeGreaterThan(gEqual);
    expect(gEqual).toBeGreaterThanOrEqual(gBase);
    // Basic sword never gets +35% (identical between catchHero and equalHero at identical derived.int)
    expect(rCatch.skillGains.find((g) => g.skillId === 'basic_sword')!.gain).toBe(
      rEqual.skillGains.find((g) => g.skillId === 'basic_sword')!.gain,
    );

    // 11b) 180s spar familiarity applies 0.70x exp & 0.75x skill proficiency
    const famHero = cloneState(baseHero);
    famHero.cooldowns = { [`spar_fam_${bai.id}`]: famHero.virtualTimeSec + 180 };
    const rFam = computeCombatGrowthSettlement(famHero, bai, 'spar', 'spar_win', track, bai.combat_stats.full_hp, reg);
    expect(rFam.sparFamiliar).toBe(true);
    expect(rFam.expGain).toBe(Math.max(1, Math.round(rNoCatch.expGain * SPAR_FAMILIARITY_EXP_MULT)));
    expect(rFam.skillGains.find((g) => g.skillId === 'skill_lingxue_hanmei_sword')!.gain).toBe(
      Math.floor(gBase * SPAR_FAMILIARITY_SKILL_MULT),
    );

    // 11c) Four hard gates: max_skill_level=255, required_basic, ExpGate, single-bout max +1 level
    const gatedHero = makeLingxueHero(reg, 255, {
      intStat: 38,
      expOverride: computeExpGateForSkillLevel(255) + 100_000,
    });
    gatedHero.player.skills['skill_lingxue_hanmei_sword'] = { level: 255, progress: 256 * 256 - 2 };
    const rMax = computeCombatGrowthSettlement(gatedHero, bai, 'duel', 'duel_win', track, bai.combat_stats.full_hp, reg);
    const maxEntry = rMax.skillGains.find((g) => g.skillId === 'skill_lingxue_hanmei_sword');
    expect(maxEntry?.leveledUp).toBe(false);
    expect(maxEntry?.capped).toBe(true);
    expect(maxEntry?.capReason).toBe('已满级');

    const basicGateHero = makeLingxueHero(reg, 120, {
      intStat: 38,
      expOverride: computeExpGateForSkillLevel(200),
      skillOverrides: { basic_sword: 120, skill_lingxue_hanmei_sword: 120 },
    });
    basicGateHero.player.skills['skill_lingxue_hanmei_sword'] = { level: 120, progress: 121 * 121 - 2 };
    const rBasicGate = computeCombatGrowthSettlement(basicGateHero, bai, 'duel', 'duel_win', { ...track, usedSkills: { skill_lingxue_hanmei_sword: 20 } }, bai.combat_stats.full_hp, reg);
    expect(rBasicGate.skillGains[0]?.capped).toBe(true);
    expect(rBasicGate.skillGains[0]?.capReason).toBe('已追平基本功');

    const expGateHero = makeLingxueHero(reg, 120, {
      intStat: 38,
      expOverride: 0,
      skillOverrides: { basic_sword: 130, skill_lingxue_hanmei_sword: 120 },
    });
    expGateHero.player.skills['skill_lingxue_hanmei_sword'] = { level: 120, progress: 121 * 121 - 2 };
    const rExpGate = computeCombatGrowthSettlement(expGateHero, bai, 'spar', 'spar_win', { ...track, usedSkills: { skill_lingxue_hanmei_sword: 20 } }, bai.combat_stats.full_hp, reg);
    expect(rExpGate.skillGains[0]?.capped).toBe(true);
    expect(rExpGate.skillGains[0]?.capReason).toBe('经验不足');

    const oneLvHero = makeLingxueHero(reg, 120, {
      intStat: 38,
      expOverride: computeExpGateForSkillLevel(200),
      skillOverrides: { basic_sword: 150, skill_lingxue_hanmei_sword: 120 },
    });
    oneLvHero.player.skills['skill_lingxue_hanmei_sword'] = { level: 120, progress: 121 * 121 - 1 };
    applyCombatGrowthInPlace(oneLvHero, bai, 'duel', 'duel_win', track, bai.combat_stats.full_hp, reg);
    expect(oneLvHero.player.skills['skill_lingxue_hanmei_sword']?.level).toBe(121);

    // 11d) 4-mode cultivation PRNG single-step vs batch bit-equivalence with hasCrossSectCatchup active
    const makeCultHero = (seed: number): GameState => {
      const s = makeLingxueHero(reg, 40, {
        seed,
        intStat: 24,
        expOverride: 500_000,
        maxfp: 1200,
        extraSkills: {
          basic_sword: 80,
          skill_xuanzhen_liangyi_sword: 80,
          skill_qingfeng_sword: 25,
          skill_literacy: 80,
        },
      });
      s.player.potential = 500;
      s.player.gold = 5000;
      s.currentNodeId = 'anping_wuguan';
      return s;
    };

    // Mode 1: learn
    const sLearn1 = makeCultHero(11391);
    const sLearnB = cloneState(sLearn1);
    for (let i = 0; i < 12; i += 1) learnSkillInPlace(sLearn1, 'npc_wu_instructor', 'skill_qingfeng_sword', reg);
    const resLearnB = stepBatch(
      sLearnB,
      { kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'skill_qingfeng_sword', granularity: 'until_stop', maxSteps: 12 },
      { stopOnBreakthrough: false, stopOnEncounter: false },
      reg,
    );
    expect(resLearnB.nextState.rngState).toEqual(sLearn1.rngState);
    expect(resLearnB.nextState.player.skills['skill_qingfeng_sword']).toEqual(sLearn1.player.skills['skill_qingfeng_sword']);
    expect(resLearnB.nextState.player.potential).toBe(sLearn1.player.potential);

    // Mode 2: practice
    const sPrac1 = makeCultHero(11392);
    const sPracB = cloneState(sPrac1);
    for (let i = 0; i < 12; i += 1) practiceSkillInPlace(sPrac1, 'skill_qingfeng_sword', reg);
    const resPracB = stepBatch(
      sPracB,
      { kind: 'practice', skillId: 'skill_qingfeng_sword', granularity: 'until_stop', maxSteps: 12 },
      { stopOnBreakthrough: false, stopOnEncounter: false },
      reg,
    );
    expect(resPracB.nextState.rngState).toEqual(sPrac1.rngState);
    expect(resPracB.nextState.player.skills['skill_qingfeng_sword']).toEqual(sPrac1.player.skills['skill_qingfeng_sword']);

    // Mode 3: study_pot
    const sPot1 = makeCultHero(11393);
    const sPotB = cloneState(sPot1);
    for (let i = 0; i < 12; i += 1) studyPotSkillInPlace(sPot1, 'skill_qingfeng_sword', reg);
    const resPotB = stepBatch(
      sPotB,
      { kind: 'study_pot', skillId: 'skill_qingfeng_sword', granularity: 'until_stop', maxSteps: 12 },
      { stopOnBreakthrough: false, stopOnEncounter: false },
      reg,
    );
    expect(resPotB.nextState.rngState).toEqual(sPot1.rngState);
    expect(resPotB.nextState.player.skills['skill_qingfeng_sword']).toEqual(sPot1.player.skills['skill_qingfeng_sword']);

    // Mode 4: study_manual
    const manualItem = reg.items.find((it) =>
      it.manual_skills?.some((m) => {
        const sk = reg.getSkill(m.skill_id);
        return sk && !sk.is_basic && sk.slot_category === 'weapon';
      }),
    );
    expect(manualItem).toBeDefined();
    const manualSkillId = manualItem!.manual_skills!.find((m) => reg.getSkill(m.skill_id)?.slot_category === 'weapon')!.skill_id;
    const sMan1 = makeCultHero(11394);
    giveItemInPlace(sMan1, manualItem!.id, 1, reg);
    sMan1.player.skills[manualSkillId] = { level: 10, progress: 0 };
    const sManB = cloneState(sMan1);
    for (let i = 0; i < 8; i += 1) studyManualInPlace(sMan1, manualItem!.id, manualSkillId, reg);
    studyManualCommandInPlace(sManB, manualItem!.id, manualSkillId, 8, reg, 'until_stop');
    expect(sManB.rngState).toEqual(sMan1.rngState);
    expect(sManB.player.skills[manualSkillId]).toEqual(sMan1.player.skills[manualSkillId]);
  });

  it('12) Preserves SaveEnvelope v1 / WXM1 backward compatibility, omits 0 fields without mutating input, never falls back to roundsFought, and rejects malformed values', () => {
    const reg = loadWorldRegistry();
    const bai = getNpc(reg, 'npc_p2_lingxue_bai_chenshuang');

    // 12a) Legacy save missing all 3 optional fields roundtrips cleanly
    let sLegacy = makeLingxueHero(reg, 120, { seed: 11395, hpOverride: 10_000 });
    sLegacy = step(sLegacy, { type: 'TELEPORT', targetNodeId: 'hanmei_hall' }, reg).nextState;
    sLegacy = step(sLegacy, { type: 'START_COMBAT', npcId: bai.id, mode: 'spar' }, reg).nextState;
    expect(sLegacy.activeCombat).not.toBeNull();
    sLegacy.activeCombat!.growthTrack = {
      playerActions: 6,
      roundsFought: 6,
      directHitsLanded: 4,
      piercedHits: 3,
      directDamageDealt: 500,
      internalInjuryDealt: 0,
      usedSkills: { skill_lingxue_hanmei_sword: 10 },
    };
    const legacyEnv = serializeSaveEnvelope(sLegacy, {
      slotId: 'slot_1',
      contentHash: 'v113legacyhash',
      savedAtIso: '2027-01-01T00:00:00Z',
    });
    const legacyLoaded = deserializeSaveEnvelope(legacyEnv);
    expect(legacyLoaded.ok).toBe(true);
    if (!legacyLoaded.ok) return;
    expect(legacyLoaded.envelope.schema_version).toBe(CURRENT_SAVE_SCHEMA_VERSION);
    expect(legacyLoaded.envelope.state.activeCombat?.growthTrack?.totalDamageDealt).toBeUndefined();
    expect(legacyLoaded.envelope.state.activeCombat?.growthTrack?.enemyAttacksEndured).toBeUndefined();
    expect(legacyLoaded.envelope.state.activeCombat?.growthTrack?.fpSpent).toBeUndefined();

    // 12b) Active combat WXM1 lossless roundtrip for positive values + zero-omission without mutating input + never falls back to roundsFought
    const sPos = cloneState(sLegacy);
    sPos.activeCombat!.growthTrack = {
      playerActions: 16,
      roundsFought: 16,
      directHitsLanded: 12,
      piercedHits: 12,
      directDamageDealt: 2200,
      totalDamageDealt: 2650,
      enemyAttacksEndured: 20,
      fpSpent: 1500,
      internalInjuryDealt: 0,
      usedSkills: { skill_lingxue_hanmei_sword: 30, skill_lingxue_hanyu_force: 16 },
    };
    const posCode = encodeSaveCode(sPos, { contentHash: 'v113pos', savedAtIso: '2027-01-01T00:00:00Z' });
    expect(posCode.length).toBeLessThanOrEqual(MAX_WXM1_LENGTH);
    const posDecoded = decodeSaveCode(posCode);
    expect(posDecoded.ok).toBe(true);
    if (!posDecoded.ok) return;
    expect(posDecoded.envelope.state.activeCombat?.growthTrack?.totalDamageDealt).toBe(2650);
    expect(posDecoded.envelope.state.activeCombat?.growthTrack?.enemyAttacksEndured).toBe(20);
    expect(posDecoded.envelope.state.activeCombat?.growthTrack?.fpSpent).toBe(1500);

    // Zero enemyAttacksEndured (stun-lock fight, roundsFought=15) omitted on encode, input NOT mutated, decoded settles as endured=0!
    const sZero = cloneState(sLegacy);
    sZero.activeCombat!.growthTrack = {
      playerActions: 15,
      roundsFought: 15,
      directHitsLanded: 15,
      piercedHits: 15,
      directDamageDealt: 2200,
      totalDamageDealt: 0,
      enemyAttacksEndured: 0,
      fpSpent: 0,
      internalInjuryDealt: 0,
      usedSkills: { skill_lingxue_hanmei_sword: 24 },
    };
    const zeroCode = encodeSaveCode(sZero, { contentHash: 'v113zero', savedAtIso: '2027-01-01T00:00:00Z' });
    // Caller state MUST NOT be mutated!
    expect(sZero.activeCombat!.growthTrack.enemyAttacksEndured).toBe(0);
    expect(sZero.activeCombat!.growthTrack.totalDamageDealt).toBe(0);
    expect(sZero.activeCombat!.growthTrack.fpSpent).toBe(0);

    const zeroDecoded = decodeSaveCode(zeroCode);
    expect(zeroDecoded.ok).toBe(true);
    if (!zeroDecoded.ok) return;
    expect(zeroDecoded.envelope.state.activeCombat?.growthTrack?.enemyAttacksEndured).toBeUndefined();
    const settledAfterDecode = computeCombatGrowthSettlement(
      zeroDecoded.envelope.state,
      bai,
      'spar',
      'spar_win',
      zeroDecoded.envelope.state.activeCombat?.growthTrack,
      bai.combat_stats.full_hp,
      reg,
    );
    const settledWithEndured0 = computeCombatGrowthSettlement(
      sZero,
      bai,
      'spar',
      'spar_win',
      sZero.activeCombat!.growthTrack,
      bai.combat_stats.full_hp,
      reg,
    );
    const settledWithEndured15 = computeCombatGrowthSettlement(
      sZero,
      bai,
      'spar',
      'spar_win',
      { ...sZero.activeCombat!.growthTrack, enemyAttacksEndured: 15 },
      bai.combat_stats.full_hp,
      reg,
    );
    expect(settledAfterDecode.expGain).toBe(settledWithEndured0.expGain);
    expect(settledAfterDecode.expGain).toBeLessThan(settledWithEndured15.expGain);

    // 12c) Rejects negative totalDamageDealt / fpSpent / enemyAttacksEndured and fractional enemyAttacksEndured
    const badCases: Array<Partial<CombatGrowthTracker>> = [
      { totalDamageDealt: -1 },
      { fpSpent: -5 },
      { enemyAttacksEndured: -1 },
      { enemyAttacksEndured: 2.5 },
    ];
    for (const badPatch of badCases) {
      const sBad = cloneState(sLegacy);
      sBad.activeCombat!.growthTrack = {
        ...sBad.activeCombat!.growthTrack!,
        ...badPatch,
      };
      const rawBad = serializeSaveEnvelope(sBad, {
        slotId: 'slot_1',
        contentHash: 'v113bad',
        savedAtIso: '2027-01-01T00:00:00Z',
      });
      const loadedBad = deserializeSaveEnvelope(rawBad);
      expect(loadedBad.ok).toBe(false);
      if (!loadedBad.ok) expect(loadedBad.code).toBe('INVALID_ENVELOPE');

      const codeBad = encodeSaveCode(sBad, { contentHash: 'v113bad', savedAtIso: '2027-01-01T00:00:00Z' });
      const decodedBad = decodeSaveCode(codeBad);
      expect(decodedBad.ok).toBe(false);
      if (!decodedBad.ok) expect(decodedBad.code).toBe('INVALID_ENVELOPE');
    }
  });
});
