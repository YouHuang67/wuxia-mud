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
  cloneState,
  computeCombatGrowthSettlement,
  computeExpGateForSkillLevel,
  createNewGame,
  decodeSaveCode,
  derivePlayerStats,
  deserializeSaveEnvelope,
  encodeSaveCode,
  giveItemInPlace,
  selectCombatTextDeck,
  selectNextStepHint,
  serializeSaveEnvelope,
  step,
  syncPlayerDerivedCaps,
  type GameState,
} from '../src/index.js';
import { createMockBundle } from './fixtures.js';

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
  if (!npc) throw new Error(`Missing NPC: ${npcId}`);
  return npc;
}

function makeQingfengDuelist(
  reg: ContentRegistry,
  opts?: {
    seed?: number;
    swordLv?: number;
    forceSkillId?: string | null;
    forceLv?: number;
    equipForce?: boolean;
    maxfp?: number;
    fp?: number;
  },
): GameState {
  const lv = opts?.swordLv ?? 10;
  let s = createNewGame(
    { name: '试锋客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: opts?.seed ?? 10601 },
    reg,
  );
  s.player.exp = Math.max(100, computeExpGateForSkillLevel(lv));
  s.player.skills['basic_sword'] = { level: lv, progress: 0 };
  s.player.skills['skill_qingfeng_sword'] = { level: lv, progress: 0 };
  s.player.skills['basic_dodge'] = { level: lv, progress: 0 };
  s.player.skills['basic_parry'] = { level: lv, progress: 0 };
  s.player.equippedSkills.weapon = 'skill_qingfeng_sword';
  s.player.equippedSkills.parry = 'skill_qingfeng_sword';
  giveItemInPlace(s, 'item_long_sword', 1, reg);
  s.player.equippedGear.weapon = 'item_long_sword';

  if (opts?.forceSkillId) {
    const forceLv = opts.forceLv ?? 10;
    s.player.skills['basic_force'] = { level: forceLv, progress: 0 };
    s.player.skills[opts.forceSkillId] = { level: forceLv, progress: 0 };
    if (opts.equipForce !== false) {
      s.player.equippedSkills.force = opts.forceSkillId;
    }
  }
  s.player.maxfp = opts?.maxfp ?? 0;
  s.player.fp = opts?.fp ?? 0;
  syncPlayerDerivedCaps(s, reg);
  s.player.maxhp = s.player.fullHp;
  s.player.hp = s.player.fullHp;
  s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
  return s;
}

describe('v1.0.6 Wave 1 (R1): Special FP label, 7-case actionable rejection guidance & concise inner-force hint', () => {
  it('formats low-FP disabledReason as 内力fp/fpCost, preserves priority order, and keeps engine src free of 内力需 / 内需 / 熟练：', () => {
    const reg = loadWorldRegistry();

    // Source-level regression guard across all packages/engine/src/*.ts
    const bannedTokens = ['内力需', '内需', '熟练：', '免耗潜能', '免潜能'];
    const srcFiles = fs.readdirSync(ENGINE_SRC_DIR).filter((name) => name.endsWith('.ts'));
    for (const file of srcFiles) {
      const text = fs.readFileSync(path.join(ENGINE_SRC_DIR, file), 'utf8');
      for (const token of bannedTokens) {
        expect(text, `${file} must not contain "${token}"`).not.toContain(token);
      }
    }

    // 1) Screenshot-2 scenario: 清风剑法 Lv10 (流云疾刺 fp_cost=20), fp=0/0 -> 内力0/20
    let s = makeQingfengDuelist(reg, { seed: 10602, swordLv: 10, maxfp: 0, fp: 0 });
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    const deck0 = selectCombatTextDeck(s, reg)!;
    const sp0 = deck0.specials.find((sp) => sp.activeId === 'act_liuyun_jici')!;
    expect(sp0.enabled).toBe(false);
    expect(sp0.disabledReason).toBe('内力0/20');

    // Partial FP (12/20) -> 内力12/20
    const sPartial = cloneState(s);
    sPartial.player.maxfp = 100;
    sPartial.player.fp = 12;
    const spPartial = selectCombatTextDeck(sPartial, reg)!.specials.find(
      (sp) => sp.activeId === 'act_liuyun_jici',
    )!;
    expect(spPartial.enabled).toBe(false);
    expect(spPartial.disabledReason).toBe('内力12/20');

    // 2) Strict priority order: disarm > stun > unlock_level > cooldown > fp
    const sPriority = cloneState(s);
    sPriority.player.skills['skill_qingfeng_sword'] = { level: 3, progress: 0 }; // < 5
    sPriority.activeCombat!.playerCooldowns['act_liuyun_jici'] = 2;
    sPriority.activeCombat!.playerStunRounds = 1;
    sPriority.activeCombat!.activeStatuses = [
      { id: 'player:disarm', side: 'player', kind: 'disarm', delta: 0, remainingRounds: 2 },
    ];
    expect(
      selectCombatTextDeck(sPriority, reg)!.specials.find((sp) => sp.activeId === 'act_liuyun_jici')
        ?.disabledReason,
    ).toBe('已缴械（战后自动取回）');

    sPriority.activeCombat!.activeStatuses = [];
    expect(
      selectCombatTextDeck(sPriority, reg)!.specials.find((sp) => sp.activeId === 'act_liuyun_jici')
        ?.disabledReason,
    ).toBe('定身中');

    sPriority.activeCombat!.playerStunRounds = 0;
    expect(
      selectCombatTextDeck(sPriority, reg)!.specials.find((sp) => sp.activeId === 'act_liuyun_jici')
        ?.disabledReason,
    ).toBe('需5级');

    sPriority.player.skills['skill_qingfeng_sword'] = { level: 10, progress: 0 };
    expect(
      selectCombatTextDeck(sPriority, reg)!.specials.find((sp) => sp.activeId === 'act_liuyun_jici')
        ?.disabledReason,
    ).toBe('冷却2合');

    sPriority.activeCombat!.playerCooldowns['act_liuyun_jici'] = 0;
    expect(
      selectCombatTextDeck(sPriority, reg)!.specials.find((sp) => sp.activeId === 'act_liuyun_jici')
        ?.disabledReason,
    ).toBe('内力0/20');
  });

  it('emits actionable single-source guidance for all 7 resolveCombatSpecialInPlace rejection cases with zero state/PRNG side effects', () => {
    const reg = loadWorldRegistry();

    const assertRejectedCleanly = (state: GameState, activeId: string): string => {
      const snapBefore = JSON.stringify(state);
      const res = step(state, { type: 'COMBAT_SPECIAL', activeId }, reg);
      expect(res.accepted).toBe(false);
      expect(res.rejectReason).toBeTruthy();
      expect(res.events).toEqual([
        { type: 'SYSTEM_NOTICE', text: res.rejectReason, severity: 'warn' },
      ]);
      expect(JSON.stringify(state)).toBe(snapBefore);
      expect(res.nextState.rngState).toEqual(state.rngState);
      expect(res.nextState.virtualTimeSec).toBe(state.virtualTimeSec);
      expect(res.nextState.player).toEqual(state.player);
      expect(res.nextState.activeCombat).toEqual(state.activeCombat);
      return res.rejectReason!;
    };

    // Case 1: FP insufficient, maxfp < fpCost, NO non-basic force equipped (force=null and force=basic_force)
    let sNoForce = makeQingfengDuelist(reg, { seed: 10603, maxfp: 0, fp: 0 });
    sNoForce = step(sNoForce, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    const rNoForce = assertRejectedCleanly(sNoForce, 'act_liuyun_jici');
    expect(rNoForce).toBe(
      '【流云疾刺】施放需 20 内力（当前 0/0）：战后在「武学」装配门派内功，再去「休整 → 打坐修内」修出内力即可施放。',
    );

    const sBasicForceOnly = cloneState(sNoForce);
    sBasicForceOnly.player.skills['basic_force'] = { level: 10, progress: 0 };
    sBasicForceOnly.player.equippedSkills.force = 'basic_force';
    const rBasicOnly = assertRejectedCleanly(sBasicForceOnly, 'act_liuyun_jici');
    expect(rBasicOnly).toBe(rNoForce);

    // Case 2: FP insufficient, maxfp < fpCost, HAS non-basic force equipped (归元吐纳功)
    let sHasForceLowCap = makeQingfengDuelist(reg, {
      seed: 10604,
      forceSkillId: 'skill_guiyuan_force',
      forceLv: 10,
      equipForce: true,
      maxfp: 10,
      fp: 10,
    });
    sHasForceLowCap = step(
      sHasForceLowCap,
      { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' },
      reg,
    ).nextState;
    const rLowCap = assertRejectedCleanly(sHasForceLowCap, 'act_liuyun_jici');
    expect(rLowCap).toBe(
      '【流云疾刺】施放需 20 内力（当前上限 10）：战后去「休整 → 打坐修内」提升内力上限即可施放。',
    );

    // Case 3: FP insufficient, maxfp >= fpCost, current fp depleted (12/100)
    const sDepleted = cloneState(sHasForceLowCap);
    sDepleted.player.maxfp = 100;
    sDepleted.player.fp = 12;
    const rDepleted = assertRejectedCleanly(sDepleted, 'act_liuyun_jici');
    expect(rDepleted).toBe(
      '【流云疾刺】施放需 20 内力（当前 12/100）：内力已耗，战后在「休整」打坐回气或客栈休息即可回满。',
    );

    // Case 4: Stunned
    const sStunned = cloneState(sDepleted);
    sStunned.player.fp = 100;
    sStunned.activeCombat!.playerStunRounds = 2;
    const rStunned = assertRejectedCleanly(sStunned, 'act_liuyun_jici');
    expect(rStunned).toBe('你正被定身（余 2 合），无法施展绝招，点「跳过本合」缓过即可。');

    // Case 5: Under-level
    const sLowLv = cloneState(sDepleted);
    sLowLv.player.fp = 100;
    sLowLv.player.skills['skill_qingfeng_sword'] = { level: 3, progress: 0 };
    const rLowLv = assertRejectedCleanly(sLowLv, 'act_liuyun_jici');
    expect(rLowLv).toBe('【流云疾刺】需【清风剑法】达 5 级解锁（当前 3 级）。');

    // Case 6: Disarmed
    const sDisarmed = cloneState(sDepleted);
    sDisarmed.player.fp = 100;
    sDisarmed.activeCombat!.activeStatuses = [
      { id: 'player:disarm', side: 'player', kind: 'disarm', delta: 0, remainingRounds: 2 },
    ];
    const rDisarmed = assertRejectedCleanly(sDisarmed, 'act_liuyun_jici');
    expect(rDisarmed).toBe('你已被缴械，暂无法施展兵刃绝招【流云疾刺】（战后自动取回兵刃）。');

    // Case 7: Cooldown
    const sCooldown = cloneState(sDepleted);
    sCooldown.player.fp = 100;
    sCooldown.activeCombat!.playerCooldowns['act_liuyun_jici'] = 2;
    const rCooldown = assertRejectedCleanly(sCooldown, 'act_liuyun_jici');
    expect(rCooldown).toBe('【流云疾刺】冷却中，还需 2 回合才可再次施放。');
  });

  it('provides concise 1-line inner-force guidance in selectNextStepHint when unlocked special needs FP, without preempting higher-priority hints', () => {
    const reg = loadWorldRegistry();

    // Base: learned 清风剑法 Lv5 (流云疾刺 fp_cost=20), maxfp=0, potential=5 (<20 so priority 4 does not preempt)
    const base = makeQingfengDuelist(reg, { seed: 10605, swordLv: 5, maxfp: 0, fp: 0 });
    base.player.potential = 5;

    // 1) No non-basic force learned, same room as 周教头
    expect(selectNextStepHint(base, reg)).toBe(
      '提示：绝招需内力，点「周教头」学「归元吐纳功」即可开启打坐修内',
    );

    // 2) No non-basic force learned, away from 周教头
    const away = step(base, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, reg).nextState;
    expect(selectNextStepHint(away, reg)).toBe(
      '提示：绝招需内力，可去「安平武馆」找周教头学「归元吐纳功」开启打坐修内',
    );

    // 3) No non-basic force learned & no available force teacher in registry -> generic fallback
    const noForceTeacherBundle: ContentBundle = createMockBundle();
    for (const npc of noForceTeacherBundle.npcs) {
      npc.teachable_skills = npc.teachable_skills.filter((t) => t.skill_id !== 'skill_inner_qi');
    }
    const noForceTeacherReg = createContentRegistry(noForceTeacherBundle);
    const sNoTeacher = createNewGame(
      { name: '独行客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10606 },
      noForceTeacherReg,
    );
    sNoTeacher.player.potential = 5;
    sNoTeacher.player.skills['skill_basic_sword'] = { level: 20, progress: 0 };
    sNoTeacher.player.skills['skill_wind_sword'] = { level: 20, progress: 0 };
    sNoTeacher.player.maxfp = 0;
    expect(selectNextStepHint(sNoTeacher, noForceTeacherReg)).toBe(
      '提示：绝招需内力，先学门派内功再打坐修内',
    );

    // 4) Learned non-basic force (归元吐纳功) but NOT equipped
    const learnedUnequipped = cloneState(base);
    learnedUnequipped.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    learnedUnequipped.player.equippedSkills.force = null;
    expect(selectNextStepHint(learnedUnequipped, reg)).toBe(
      '提示：绝招需内力，已学门派内功【归元吐纳功】，点「武学」装配后即可在「休整」免费打坐修出内力',
    );

    // 5) Equipped non-basic force, maxfp < 20 <= fullFp, safe zone vs non-safe zone
    const equippedSafe = makeQingfengDuelist(reg, {
      seed: 10607,
      swordLv: 5,
      forceSkillId: 'skill_guiyuan_force',
      forceLv: 5,
      equipForce: true,
      maxfp: 0,
      fp: 0,
    });
    equippedSafe.player.potential = 5;
    expect(selectNextStepHint(equippedSafe, reg)).toBe(
      '提示：绝招需内力，点右下「休整 → 打坐修内」免费拉满内力与血上限',
    );

    const equippedWild = step(equippedSafe, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, reg).nextState;
    expect(selectNextStepHint(equippedWild, reg)).toBe(
      '提示：绝招需内力，回安全区点右下「休整 → 打坐修内」即可修出内力',
    );

    // 6) Equipped non-basic force at Lv1 where fullFp (10) < 20 and maxfp === fullFp -> honest level-up guidance
    const lowCapForce = makeQingfengDuelist(reg, {
      seed: 10608,
      swordLv: 5,
      forceSkillId: 'skill_guiyuan_force',
      forceLv: 1,
      equipForce: true,
      maxfp: 0,
      fp: 0,
    });
    lowCapForce.player.skills['basic_force'] = { level: 0, progress: 0 };
    const dLow = derivePlayerStats(lowCapForce.player, reg);
    expect(dLow.fullFp).toBeLessThan(20);
    lowCapForce.player.maxfp = dLow.fullFp;
    lowCapForce.player.fp = dLow.fullFp;
    syncPlayerDerivedCaps(lowCapForce, reg);
    lowCapForce.player.maxhp = lowCapForce.player.fullHp;
    lowCapForce.player.hp = lowCapForce.player.fullHp;
    lowCapForce.player.potential = 5;
    expect(selectNextStepHint(lowCapForce, reg)).toBe(
      '提示：绝招需内力，先升内功再打坐修内',
    );

    // 7) Higher-priority hints (HP injury, potential >= 20 with learnable teacher) MUST NOT be preempted
    const withPot = cloneState(base);
    withPot.player.potential = 30;
    withPot.player.exp = 500;
    expect(selectNextStepHint(withPot, reg)).toBe('提示：现有 30 潜能，点「周教头」可学武升级');

    const injured = cloneState(base);
    injured.player.hp = Math.max(1, injured.player.maxhp - 20);
    expect(selectNextStepHint(injured, reg)).toContain('气血有损');

    // 8) Special still locked by skill level (清风剑法 Lv3 < 5) -> standard force hint, not 绝招需内力
    const lockedSpecial = makeQingfengDuelist(reg, { seed: 10609, swordLv: 3, maxfp: 0, fp: 0 });
    lockedSpecial.player.potential = 5;
    expect(selectNextStepHint(lockedSpecial, reg)).toContain('尚未学会门派内功');
    expect(selectNextStepHint(lockedSpecial, reg)).not.toContain('绝招需内力');

    // 9) Once maxfp >= 20 and maxed to fullFp -> special FP hint disappears cleanly
    const readyFp = cloneState(equippedSafe);
    const dReady = derivePlayerStats(readyFp.player, reg);
    readyFp.player.maxfp = dReady.fullFp;
    readyFp.player.fp = dReady.fullFp;
    syncPlayerDerivedCaps(readyFp, reg);
    readyFp.player.maxhp = readyFp.player.fullHp;
    readyFp.player.hp = readyFp.player.fullHp;
    readyFp.rumors = [];
    expect(selectNextStepHint(readyFp, reg)).toBeNull();
  });
});

describe('v1.0.6 Wave 1 (R3) + v1.0.7: Plain 武功进度 settlement wording across all tiers & SaveEnvelope v1 parity', () => {
  it('unifies 武功进度： across effort, glancing, penetrated, spar_win, duel_win, breakthrough, cap, overflow, and 0-skill cases', () => {
    const reg = loadWorldRegistry();
    const zhou = getRequiredNpc(reg, 'npc_wu_instructor');
    const han = getRequiredNpc(reg, 'npc_p2_bagua_han_qianren');
    const ruffian = getRequiredNpc(reg, 'npc_evil_ruffian');

    const hero = makeQingfengDuelist(reg, {
      seed: 10610,
      swordLv: 15,
      forceSkillId: 'skill_guiyuan_force',
      forceLv: 15,
      maxfp: 200,
      fp: 200,
    });
    hero.player.skills['basic_unarmed'] = { level: 15, progress: 0 };

    // 1) effort tier
    const rEffort = computeCombatGrowthSettlement(
      hero,
      han,
      'spar',
      'spar_loss',
      {
        playerActions: 4,
        roundsFought: 4,
        directHitsLanded: 0,
        piercedHits: 0,
        directDamageDealt: 0,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 8, basic_sword: 4 },
      },
      han.combat_stats.full_hp,
      reg,
    );
    expect(rEffort.tier).toBe('effort');
    expect(rEffort.summaryText).toContain('未能破开护体，过招亦有体悟：实战经验 +');
    expect(rEffort.summaryText).toContain(' · 武功进度：');
    expect(rEffort.summaryText).not.toContain('免耗潜能');
    expect(rEffort.summaryText).not.toContain('熟练：');

    // 2) glancing tier
    const rGlance = computeCombatGrowthSettlement(
      hero,
      han,
      'spar',
      'spar_loss',
      {
        playerActions: 4,
        roundsFought: 4,
        directHitsLanded: 2,
        piercedHits: 0,
        directDamageDealt: 30,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 8, basic_sword: 4 },
      },
      han.combat_stats.full_hp,
      reg,
    );
    expect(rGlance.tier).toBe('glancing');
    expect(rGlance.summaryText).toContain('过招擦伤未透甲，交手有所得：实战经验 +');
    expect(rGlance.summaryText).toContain(' · 武功进度：');
    expect(rGlance.summaryText).not.toContain('熟练：');

    // 3) penetrated tier with >3 skills overflow (等4门)
    const rPen = computeCombatGrowthSettlement(
      hero,
      zhou,
      'spar',
      'spar_loss',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 3,
        piercedHits: 2,
        directDamageDealt: 120,
        internalInjuryDealt: 0,
        usedSkills: {
          skill_qingfeng_sword: 10,
          basic_sword: 5,
          basic_dodge: 4,
          basic_parry: 4,
        },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(rPen.tier).toBe('penetrated');
    expect(rPen.skillGains.length).toBe(4);
    expect(rPen.summaryText).toContain('历练：实战经验 +');
    expect(rPen.summaryText).toContain('（越级破防） · 武功进度：');
    expect(rPen.summaryText).toContain('等4门');
    expect(rPen.summaryText).not.toContain('熟练：');
    expect(rPen.summaryText).not.toContain('））');

    // 4) spar_win & duel_win tiers
    const rSparWin = computeCombatGrowthSettlement(
      hero,
      zhou,
      'spar',
      'spar_win',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 5,
        piercedHits: 5,
        directDamageDealt: zhou.combat_stats.full_hp,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 10, basic_sword: 5 },
      },
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(rSparWin.tier).toBe('spar_win');
    expect(rSparWin.summaryText).toContain(' · 武功进度：');
    expect(rSparWin.summaryText).not.toContain('熟练：');

    const rDuelWin = computeCombatGrowthSettlement(
      hero,
      ruffian,
      'duel',
      'duel_win',
      {
        playerActions: 3,
        roundsFought: 3,
        directHitsLanded: 3,
        piercedHits: 3,
        directDamageDealt: ruffian.combat_stats.full_hp,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 6, basic_sword: 3 },
      },
      ruffian.combat_stats.full_hp,
      reg,
    );
    expect(rDuelWin.tier).toBe('duel_win');
    expect(rDuelWin.summaryText).toContain(' · 武功进度：');
    expect(rDuelWin.summaryText).not.toContain('熟练：');

    // 5) Zero skill gains (high-level bullying weak foe) cleanly omits 武功进度 prefix
    const bully = makeQingfengDuelist(reg, { seed: 10611, swordLv: 60 });
    const rNoSkill = computeCombatGrowthSettlement(
      bully,
      ruffian,
      'duel',
      'duel_win',
      {
        playerActions: 1,
        roundsFought: 1,
        directHitsLanded: 1,
        piercedHits: 1,
        directDamageDealt: ruffian.combat_stats.full_hp,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 2 },
      },
      ruffian.combat_stats.full_hp,
      reg,
    );
    expect(rNoSkill.skillGains).toHaveLength(0);
    expect(rNoSkill.summaryText).not.toContain('武功进度');
    expect(rNoSkill.summaryText).not.toContain('熟练：');

    // 6) SaveEnvelope v1 & WXM1 roundtrip integrity strictly unchanged
    expect(CURRENT_SAVE_SCHEMA_VERSION).toBe(1);
    const raw = serializeSaveEnvelope(hero, {
      slotId: 'slot_1',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-31T03:30:00Z',
    });
    const decodedEnv = deserializeSaveEnvelope(raw);
    expect(decodedEnv.ok).toBe(true);
    if (decodedEnv.ok) {
      expect(decodedEnv.envelope.schema_version).toBe(1);
      expect(decodedEnv.envelope.state.player.skills['skill_qingfeng_sword']).toEqual(
        hero.player.skills['skill_qingfeng_sword'],
      );
    }
    const wxm1 = encodeSaveCode(hero, {
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-31T03:30:00Z',
    });
    expect(decodeSaveCode(wxm1).ok).toBe(true);
  });
});
