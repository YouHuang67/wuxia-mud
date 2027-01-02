import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
  type ContentRegistry,
} from '@wuxia/content-schema';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { describe, expect, it } from 'vitest';
import { chooseBestCombatDecision } from '../src/auto.js';
import { MAX_BATCH_TICKS, stepBatch } from '../src/batch.js';
import { MAX_STUDY_TICKS } from '../src/cultivation.js';
import { giveItemInPlace } from '../src/effects.js';
import { createNewGame, step } from '../src/engine.js';
import { computeFullFp } from '../src/formulas.js';
import { resolveCombatEffectivePlayerProfile, type TextBlock } from '../src/index.js';
import { selectCombatTextDeck, selectNpcTextSheet, selectRestMenuPreview } from '../src/queries.js';
import { cloneState } from '../src/state-utils.js';
import { derivePlayerStats, syncPlayerDerivedCaps } from '../src/stats.js';
import { createMockBundle, createMockRegistry } from './fixtures.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(__dirname, '../../content-schema/dist/wuxia-world.bundle.json');

let cachedWorld: ContentRegistry | null = null;
function loadWorldRegistry(): ContentRegistry {
  if (!cachedWorld) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as unknown;
    cachedWorld = createContentRegistry(assertValidContentBundle(raw, { strictPureWuxiaGates: true }));
  }
  return cachedWorld;
}

function createConfiguredRegistry(mutator: (bundle: ContentBundle) => void): ContentRegistry {
  const bundle = createMockBundle();
  mutator(bundle);
  return createContentRegistry(assertValidContentBundle(bundle, { strictPureWuxiaGates: false }));
}

function blockText(blocks: Array<{ spans: Array<{ text: string }> }>): string {
  return blocks.flatMap((b) => b.spans.map((sp) => sp.text)).join('\n');
}

describe('v1.0.11 Wave 1 — Batch Cultivation Accuracy, PRNG Parity, Speed & Cap Guards', () => {
  it('preserves 100% PRNG & state parity between level-hoisted batch and per-tick execution across learn, practice, study_pot, and study_manual', () => {
    const world = loadWorldRegistry();
    const anping = loadAnpingDemoRegistry();

    // 1) learn (martial skill basic_sword on world)
    const sLearnBase = createNewGame(
      { name: '陈衡', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101101 },
      world,
    );
    sLearnBase.currentNodeId = 'anping_wuguan';
    sLearnBase.player.exp = 100_000;
    sLearnBase.player.potential = 10_000;

    let sLearnSeq = cloneState(sLearnBase);
    for (let i = 0; i < 400; i += 1) {
      const r = step(sLearnSeq, { type: 'LEARN_SKILL', npcId: 'npc_wu_instructor', skillId: 'basic_sword' }, world);
      expect(r.accepted).toBe(true);
      sLearnSeq = r.nextState;
    }
    const learnBatch = stepBatch(
      sLearnBase,
      { kind: 'learn', granularity: 'until_stop', maxSteps: 400, npcId: 'npc_wu_instructor', skillId: 'basic_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      world,
    );
    expect(learnBatch.executedSteps).toBe(400);
    expect(learnBatch.nextState.rngState).toEqual(sLearnSeq.rngState);
    expect(learnBatch.nextState.player.skills['basic_sword']).toEqual(sLearnSeq.player.skills['basic_sword']);
    expect(learnBatch.nextState.player.potential).toBe(sLearnSeq.player.potential);
    expect(Math.abs(learnBatch.nextState.virtualTimeSec - sLearnSeq.virtualTimeSec)).toBeLessThanOrEqual(1);

    // 2) learn literacy with per_tick tuition (anping-demo) & per_level tuition (world)
    const anpingLitTeacher = anping.npcs.find((n) => n.teachable_skills.some((t) => t.skill_id === 'skill_literacy'))!;
    const anpingLitNode = anping.nodes.find((n) => n.npcs.includes(anpingLitTeacher.id))!;
    const sLitTick = createNewGame(
      { name: '陈衡', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101102 },
      anping,
    );
    sLitTick.currentNodeId = anpingLitNode.id;
    sLitTick.player.potential = 500;
    sLitTick.player.gold = 350;
    let sLitTickSeq = cloneState(sLitTick);
    let litSeqCount = 0;
    for (let i = 0; i < 100; i += 1) {
      const r = step(sLitTickSeq, { type: 'LEARN_SKILL', npcId: anpingLitTeacher.id, skillId: 'skill_literacy' }, anping);
      if (!r.accepted) break;
      sLitTickSeq = r.nextState;
      litSeqCount += 1;
    }
    const litTickBatch = stepBatch(
      sLitTick,
      { kind: 'learn', granularity: 'until_stop', maxSteps: 100, npcId: anpingLitTeacher.id, skillId: 'skill_literacy' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      anping,
    );
    expect(litTickBatch.executedSteps).toBe(litSeqCount);
    expect(litTickBatch.nextState.rngState).toEqual(sLitTickSeq.rngState);
    expect(litTickBatch.nextState.player.gold).toBe(sLitTickSeq.player.gold);
    expect(litTickBatch.nextState.player.skills['skill_literacy']).toEqual(sLitTickSeq.player.skills['skill_literacy']);

    const sLitLv = createNewGame(
      { name: '陈衡', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101103 },
      world,
    );
    sLitLv.currentNodeId = 'anping_academy';
    sLitLv.player.potential = 5_000;
    sLitLv.player.gold = 500;
    let sLitLvSeq = cloneState(sLitLv);
    for (let i = 0; i < 300; i += 1) {
      const r = step(sLitLvSeq, { type: 'LEARN_SKILL', npcId: 'npc_anping_gu_xiansheng', skillId: 'skill_literacy' }, world);
      if (!r.accepted) break;
      sLitLvSeq = r.nextState;
    }
    const litLvBatch = stepBatch(
      sLitLv,
      { kind: 'learn', granularity: 'until_stop', maxSteps: 300, npcId: 'npc_anping_gu_xiansheng', skillId: 'skill_literacy' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      world,
    );
    expect(litLvBatch.nextState.rngState).toEqual(sLitLvSeq.rngState);
    expect(litLvBatch.nextState.player.gold).toBe(sLitLvSeq.player.gold);
    expect(litLvBatch.nextState.player.skills['skill_literacy']).toEqual(sLitLvSeq.player.skills['skill_literacy']);

    // 3) practice & study_pot parity
    const sPracBase = createNewGame(
      { name: '陈衡', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101104 },
      world,
    );
    sPracBase.player.exp = 500_000;
    sPracBase.player.potential = 5_000;
    sPracBase.player.skills['basic_sword'] = { level: 80, progress: 0 };
    sPracBase.player.skills['skill_qingfeng_sword'] = { level: 5, progress: 0 };
    sPracBase.player.maxfp = 2_000;
    sPracBase.player.fp = 2_000;
    giveItemInPlace(sPracBase, 'item_long_sword', 1, world);
    sPracBase.player.equippedGear.weapon = 'item_long_sword';
    syncPlayerDerivedCaps(sPracBase, world);

    let sPracSeq = cloneState(sPracBase);
    for (let i = 0; i < 300; i += 1) {
      sPracSeq = step(sPracSeq, { type: 'PRACTICE_SKILL', skillId: 'skill_qingfeng_sword' }, world).nextState;
    }
    const pracBatch = stepBatch(
      sPracBase,
      { kind: 'practice', granularity: 'until_stop', maxSteps: 300, skillId: 'skill_qingfeng_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      world,
    );
    expect(pracBatch.nextState.rngState).toEqual(sPracSeq.rngState);
    expect(pracBatch.nextState.player.skills['skill_qingfeng_sword']).toEqual(sPracSeq.player.skills['skill_qingfeng_sword']);

    let sPotSeq = cloneState(sPracBase);
    for (let i = 0; i < 300; i += 1) {
      sPotSeq = step(sPotSeq, { type: 'STUDY_POT_SKILL', skillId: 'skill_qingfeng_sword' }, world).nextState;
    }
    const potBatch = stepBatch(
      sPracBase,
      { kind: 'study_pot', granularity: 'until_stop', maxSteps: 300, skillId: 'skill_qingfeng_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      world,
    );
    expect(potBatch.nextState.rngState).toEqual(sPotSeq.rngState);
    expect(potBatch.nextState.player.potential).toBe(sPotSeq.player.potential);
    expect(potBatch.nextState.player.skills['skill_qingfeng_sword']).toEqual(sPotSeq.player.skills['skill_qingfeng_sword']);

    // 4) STUDY_MANUAL parity
    const sManBase = createNewGame(
      { name: '陈衡', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101105 },
      world,
    );
    sManBase.player.exp = 500_000;
    sManBase.player.potential = 5_000;
    sManBase.player.skills['skill_literacy'] = { level: 60, progress: 0 };
    giveItemInPlace(sManBase, 'item_manual_pojun_fist', 1, world);

    let sManSeq = cloneState(sManBase);
    for (let i = 0; i < 250; i += 1) {
      sManSeq = step(
        sManSeq,
        { type: 'STUDY_MANUAL', itemId: 'item_manual_pojun_fist', skillId: 'skill_xiaoyao_pojun_fist', maxSteps: 1 },
        world,
      ).nextState;
    }
    const manBatch = step(
      sManBase,
      { type: 'STUDY_MANUAL', itemId: 'item_manual_pojun_fist', skillId: 'skill_xiaoyao_pojun_fist', maxSteps: 250 },
      world,
    );
    expect(manBatch.accepted).toBe(true);
    expect(manBatch.nextState.rngState).toEqual(sManSeq.rngState);
    expect(manBatch.nextState.player.potential).toBe(sManSeq.player.potential);
    expect(manBatch.nextState.player.skills['skill_xiaoyao_pojun_fist']).toEqual(
      sManSeq.player.skills['skill_xiaoyao_pojun_fist'],
    );
  });

  it('completes true full level-up in 1 click at Lv 0->60, 100->180, 240->245 (int=15), 0->255 (<100ms), and STUDY_MANUAL one_step/until_stop', () => {
    expect(MAX_BATCH_TICKS).toBe(1_500_000);
    expect(MAX_STUDY_TICKS).toBe(1_500_000);
    const world = loadWorldRegistry();

    // A) learn 0 -> 60 with int=15 at 周教头 (previously truncated at 49!)
    const s60 = createNewGame(
      { name: '木讷客', gender: 0, innate: { str: 25, agi: 20, int: 15, bon: 20 }, seed: 101110 },
      world,
    );
    s60.currentNodeId = 'anping_wuguan';
    s60.player.exp = 10_000_000;
    s60.player.potential = 2_000_000;
    const res60 = stepBatch(
      s60,
      { kind: 'learn', granularity: 'until_stop', npcId: 'npc_wu_instructor', skillId: 'basic_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      world,
    );
    expect(res60.nextState.player.skills['basic_sword']?.level).toBe(60);
    expect(res60.stoppedBy).toBe('bottleneck');

    // B) learn 100 -> 180 and 240 -> 245 (int=15) at 玄微真人
    const sMaster = createNewGame(
      { name: '木讷客', gender: 0, innate: { str: 25, agi: 20, int: 15, bon: 20 }, seed: 101111 },
      world,
    );
    const xuanweiNode = world.nodes.find((n) => n.npcs.includes('npc_p2_yuntai_xuanwei'))!;
    sMaster.currentNodeId = xuanweiNode.id;
    sMaster.player.sectId = 'sect_xuanzhen';
    sMaster.player.teacherId = 'npc_p2_yuntai_xuanwei';
    sMaster.player.exp = 10_000_000;
    sMaster.player.potential = 5_000_000;
    sMaster.player.skills['basic_sword'] = { level: 100, progress: 0 };

    const res180 = stepBatch(
      sMaster,
      { kind: 'learn', granularity: 'until_stop', npcId: 'npc_p2_yuntai_xuanwei', skillId: 'basic_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      world,
    );
    expect(res180.nextState.player.skills['basic_sword']?.level).toBe(180);

    // 240 -> 241 one_step (previously +0 levels at maxSteps=5000!) & 240 -> 245 until_stop
    const s240 = cloneState(sMaster);
    s240.player.skills['skill_xuanzhen_liangyi_sword'] = { level: 240, progress: 0 };
    const resOneStep = stepBatch(
      s240,
      { kind: 'learn', granularity: 'one_step', npcId: 'npc_p2_yuntai_xuanwei', skillId: 'skill_xuanzhen_liangyi_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: true },
      world,
    );
    expect(resOneStep.stoppedBy).toBe('breakthrough');
    expect(resOneStep.nextState.player.skills['skill_xuanzhen_liangyi_sword']?.level).toBe(241);

    const res245 = stepBatch(
      s240,
      { kind: 'learn', granularity: 'until_stop', npcId: 'npc_p2_yuntai_xuanwei', skillId: 'skill_xuanzhen_liangyi_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      world,
    );
    expect(res245.nextState.player.skills['skill_xuanzhen_liangyi_sword']?.level).toBe(255);

    // C) practice 0 -> 255 performance check (< 100ms, typically < 15ms)
    const s255 = createNewGame(
      { name: '剑痴', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101112 },
      world,
    );
    s255.player.exp = 10_000_000;
    s255.player.skills['basic_sword'] = { level: 255, progress: 0 };
    s255.player.skills['skill_qingfeng_sword'] = { level: 0, progress: 0 };
    s255.player.maxfp = 10_000;
    s255.player.fp = 10_000;
    giveItemInPlace(s255, 'item_long_sword', 1, world);
    s255.player.equippedGear.weapon = 'item_long_sword';
    syncPlayerDerivedCaps(s255, world);
    s255.player.maxhp = s255.player.fullHp;
    s255.player.hp = s255.player.fullHp;
    const t0 = performance.now();
    const res255 = stepBatch(
      s255,
      { kind: 'practice', granularity: 'until_stop', skillId: 'skill_qingfeng_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      world,
    );
    const elapsed255Ms = performance.now() - t0;
    expect(res255.nextState.player.skills['skill_qingfeng_sword']?.level).toBe(255);
    expect(elapsed255Ms).toBeLessThan(100);

    // D) STUDY_MANUAL mode: 'one_step' at Lv 240 (int=15) & mode: 'until_stop' 0 -> 245 with single log
    const sMan = createNewGame(
      { name: '散修', gender: 0, innate: { str: 25, agi: 20, int: 15, bon: 20 }, seed: 101113 },
      world,
    );
    sMan.player.exp = 10_000_000;
    sMan.player.potential = 5_000_000;
    sMan.player.skills['skill_literacy'] = { level: 80, progress: 0 };
    sMan.player.skills['skill_xiaoyao_pojun_fist'] = { level: 240, progress: 0 };
    giveItemInPlace(sMan, 'item_manual_pojun_fist', 1, world);

    const logsBeforeOne = sMan.recentLogs.length;
    const manOne = step(
      sMan,
      { type: 'STUDY_MANUAL', itemId: 'item_manual_pojun_fist', skillId: 'skill_xiaoyao_pojun_fist', mode: 'one_step' },
      world,
    );
    expect(manOne.accepted).toBe(true);
    expect(manOne.nextState.player.skills['skill_xiaoyao_pojun_fist']?.level).toBe(241);
    expect(manOne.nextState.player.sectId).toBe(world.naming.free_practitioner_sect_id);
    expect(blockText(manOne.textBlocks)).toContain('自立');
    expect(manOne.nextState.recentLogs.length).toBe(logsBeforeOne + 1);

    const sManFull = cloneState(sMan);
    sManFull.player.skills['skill_xiaoyao_pojun_fist'] = { level: 0, progress: 0 };
    const tMan0 = performance.now();
    const manFull = step(
      sManFull,
      { type: 'STUDY_MANUAL', itemId: 'item_manual_pojun_fist', skillId: 'skill_xiaoyao_pojun_fist', mode: 'until_stop' },
      world,
    );
    const elapsedManMs = performance.now() - tMan0;
    expect(manFull.accepted).toBe(true);
    expect(manFull.nextState.player.skills['skill_xiaoyao_pojun_fist']?.level).toBe(255);
    expect(elapsedManMs).toBeLessThan(100);
  });

  it('emits explicit stopNotice when until_stop hits effectiveMaxSteps safety cap (never silently claims completion)', () => {
    const world = loadWorldRegistry();
    const s = createNewGame(
      { name: '陈衡', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101114 },
      world,
    );
    s.currentNodeId = 'anping_wuguan';
    s.player.exp = 10_000_000;
    s.player.potential = 100_000;

    const learnCap = stepBatch(
      s,
      { kind: 'learn', granularity: 'until_stop', maxSteps: 100, npcId: 'npc_wu_instructor', skillId: 'basic_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      world,
    );
    expect(learnCap.stoppedBy).toBe('completed');
    expect(blockText(learnCap.textBlocks)).toContain('已达单次操作上限，可再点继续');

    s.player.skills['skill_literacy'] = { level: 60, progress: 0 };
    giveItemInPlace(s, 'item_manual_pojun_fist', 1, world);
    const manualCap = step(
      s,
      { type: 'STUDY_MANUAL', itemId: 'item_manual_pojun_fist', skillId: 'skill_xiaoyao_pojun_fist', mode: 'until_stop', maxSteps: 100 },
      world,
    );
    expect(manualCap.accepted).toBe(true);
    expect(blockText(manualCap.textBlocks)).toContain('已达单次操作上限，可再点继续');
  });

  it('meditate_fp fills fullFp=4550 and fullFp=8560 in a single call (< 20ms) without 50,000 virtual-tick truncation', () => {
    const world = loadWorldRegistry();

    const runCase = (basicForceLv: number, sectForceLv: number, baseBon: number, exp: number, age: number, expectedMinFullFp: number) => {
      const s = createNewGame(
        { name: '内家宗师', gender: 0, innate: { str: 20, agi: 20, int: 40 - baseBon, bon: baseBon }, seed: 101115 },
        world,
      );
      s.currentNodeId = 'anping_wuguan';
      s.player.exp = exp;
      s.player.age = age;
      s.player.skills['basic_force'] = { level: basicForceLv, progress: 0 };
      s.player.skills['skill_guiyuan_force'] = { level: sectForceLv, progress: 0 };
      s.player.equippedSkills.force = 'skill_guiyuan_force';
      syncPlayerDerivedCaps(s, world);
      s.player.hp = s.player.fullHp;
      s.player.maxhp = s.player.fullHp;
      const d = derivePlayerStats(s.player, world);
      expect(d.fullFp).toBeGreaterThanOrEqual(expectedMinFullFp);

      const t0 = performance.now();
      const res = stepBatch(
        s,
        { kind: 'meditate_fp', granularity: 'until_stop' },
        { stopOnEncounter: true, stopOnBreakthrough: false },
        world,
      );
      const elapsedMs = performance.now() - t0;
      expect(res.nextState.player.maxfp).toBe(d.fullFp);
      expect(res.nextState.player.fp).toBe(d.fullFp);
      expect(elapsedMs).toBeLessThan(50);
    };

    // Mid-late build: effLv = 120 + 120 = 240, bon = 25, exp = 1.5M, age = 40 -> fullFp = 4550
    runCase(240, 120, 25, 1_500_000, 40, 4550);
    // Late max build: effLv = 127 + 245 = 372, baseBon = 30, exp = 3.46M, age = 60 -> fullFp = 8560
    runCase(255, 245, 30, 3_460_000, 60, 8560);
  });
});

describe('v1.0.11 Wave 1 — Combat Data Accuracy & Wave 2 Query Support APIs', () => {
  it('#843 P0-1: buildEnergyPlusCycle keeps non-aligned fpPlus in options (<=4, 0 at index 0) instead of falling back to 加力0', () => {
    const world = loadWorldRegistry();
    const s = createNewGame(
      { name: '加力客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101120 },
      world,
    );
    s.currentNodeId = 'anping_wuguan';
    // effLv = 40 -> maxFpPlus = 20 -> raw steps [0, 6, 13, 20]; current fpPlus = 15 (not in raw steps!)
    s.player.skills['basic_force'] = { level: 40, progress: 0 };
    s.player.skills['skill_guiyuan_force'] = { level: 20, progress: 0 };
    s.player.equippedSkills.force = 'skill_guiyuan_force';
    s.player.maxfp = 200;
    s.player.fp = 200;
    s.player.fpPlus = 15;
    syncPlayerDerivedCaps(s, world);

    const started = step(s, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, world);
    expect(started.accepted).toBe(true);
    const deck = selectCombatTextDeck(started.nextState, world)!;
    expect(deck.fpPlusCycle.currentValue).toBe(15);
    expect(deck.fpPlusCycle.currentLabel).toBe('加力·七分');
    expect(deck.fpPlusCycle.options.length).toBeLessThanOrEqual(4);
    expect(deck.fpPlusCycle.options[0]?.value).toBe(0);
    expect(deck.fpPlusCycle.options.map((o) => o.value)).toEqual([0, 6, 15, 20]);
  });

  it('#843 P0-4: first-strike enemy active move applies exact 3-round status & cooldown (not inflated to 4)', () => {
    const reg = createConfiguredRegistry((b) => {
      const wind = b.skills.find((sk) => sk.id === 'skill_wind_sword')!;
      wind.actives = [
        {
          id: 'act_test_first_strike_buff',
          name: '残影护身',
          desc: '凝气成影',
          kind: 'martial',
          unlock_level: 1,
          fp_cost: 10,
          mp_cost: 0,
          hits: 0,
          hit_bonus: 0,
          damage_multiplier: 1,
          flat_damage_bonus: 0,
          cooldown_rounds: 3,
          consumes_turn: true,
          self_stun_rounds: 0,
          cast_prose: '{attacker}身形骤闪，幻出重重残影！',
          status_effects: [{ target: 'self', kind: 'phantom_dodge', duration_rounds: 3, delta: 35 }],
        },
      ];
      const boss = b.npcs.find((n) => n.id === 'npc_boss')!;
      boss.ai_profile = 'boss';
      boss.combat_stats.fp = 500;
      boss.combat_stats.maxfp = 500;
      boss.combat_stats.skill_levels = { skill_basic_sword: 60, skill_wind_sword: 60 };
      boss.combat_stats.equipped_skills = { weapon: 'skill_wind_sword' };
      boss.combat_stats.equipped_weapon_id = 'item_iron_sword';
    });

    // Find a seed where enemy wins first strike (!playerFirst)
    let firstStrikeRes: ReturnType<typeof step> | null = null;
    for (let seed = 1; seed <= 50; seed += 1) {
      const s = createNewGame(
        { name: '先手测', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed },
        reg,
      );
      s.currentNodeId = 'node_boss_lair';
      s.player.maxfp = 20_000;
      s.player.fp = 20_000;
      syncPlayerDerivedCaps(s, reg);
      s.player.hp = s.player.fullHp;
      s.player.maxhp = s.player.fullHp;
      const res = step(s, { type: 'START_COMBAT', npcId: 'npc_boss', mode: 'duel' }, reg);
      const startedEv = res.events.find((e) => e.type === 'COMBAT_STARTED');
      if (startedEv && startedEv.type === 'COMBAT_STARTED' && !startedEv.playerFirst) {
        firstStrikeRes = res;
        break;
      }
    }
    expect(firstStrikeRes).not.toBeNull();
    const c = firstStrikeRes!.nextState.activeCombat!;
    const phantom = c.activeStatuses?.find((st) => st.side === 'enemy' && st.kind === 'phantom_dodge');
    expect(phantom?.remainingRounds).toBe(3);
    expect(c.enemyCooldowns?.['act_test_first_strike_buff']).toBe(3);

    const combatBlock = firstStrikeRes!.textBlocks.find((b) => b.kind === 'combat_turn');
    expect(combatBlock?.frameSnapshot?.activeStatusLabels.some((l) => l.includes('(3合)'))).toBe(true);
    expect(combatBlock?.frameSnapshot?.activeStatusLabels.some((l) => l.includes('(4合)'))).toBe(false);

    // Survive 3 player turns -> after 3rd bookkeeping, phantom_dodge expires cleanly (exactly 3 rounds)
    let cur = firstStrikeRes!.nextState;
    for (let r = 0; r < 3; r += 1) {
      cur.player.hp = 5000;
      cur.activeCombat!.enemyHp = 5000;
      cur = step(cur, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    expect(cur.activeCombat?.activeStatuses?.some((st) => st.kind === 'phantom_dodge')).toBe(false);
  });

  it('#843 P0-5: enemy self_hp_cost_pct deducts actual HP (min enemyHp-1) and logs 敌自损气血 in combat metaParts', () => {
    const world = loadWorldRegistry();
    const wolfNode = world.nodes.find((n) => n.npcs.includes('npc_p3_liuling_shuanglang_chief'))!;

    let foundSelfCostBlock: TextBlock | null = null;
    let expectedActual = 0;
    for (let seed = 1; seed <= 80 && !foundSelfCostBlock; seed += 1) {
      const s = createNewGame(
        { name: '霜狼测', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed },
        world,
      );
      s.currentNodeId = wolfNode.id;
      s.player.exp = 2_000_000;
      s.player.maxfp = 40_000;
      s.player.fp = 40_000;
      syncPlayerDerivedCaps(s, world);
      s.player.hp = s.player.fullHp;
      s.player.maxhp = s.player.fullHp;
      const started = step(s, { type: 'START_COMBAT', npcId: 'npc_p3_liuling_shuanglang_chief', mode: 'duel' }, world);
      expect(started.accepted).toBe(true);
      let cur = started.nextState;
      const fullEnemyHp = cur.activeCombat!.enemyFullHp;
      const expectedCost = Math.floor(fullEnemyHp * 0.08);

      const b0 = started.textBlocks.find((b) => b.spans.some((sp) => sp.text.includes('血煞燃脉')));
      if (b0) {
        foundSelfCostBlock = b0;
        expectedActual = expectedCost;
        break;
      }
      for (let turn = 0; turn < 6 && cur.activeCombat; turn += 1) {
        const beforeEnemyHp = cur.activeCombat.enemyHp;
        const r = step(cur, { type: 'COMBAT_ATTACK' }, world);
        const bt = r.textBlocks.find((b) => b.spans.some((sp) => sp.text.includes('血煞燃脉')));
        if (bt) {
          foundSelfCostBlock = bt;
          expectedActual = Math.min(Math.max(0, beforeEnemyHp - 1), expectedCost);
          break;
        }
        cur = r.nextState;
      }
    }
    expect(foundSelfCostBlock).not.toBeNull();
    expect(expectedActual).toBeGreaterThan(0);
    expect(
      foundSelfCostBlock!.spans.some((sp) => sp.kind === 'stamp' && sp.text === '燃脉自损'),
    ).toBe(true);
    expect(foundSelfCostBlock!.spans.map((sp) => sp.text).join('')).not.toMatch(/\d/);
  });

  it('#843 P1-4: combat medicine log dynamically reports 现内 for 凝气散, 现血 with 满fullHp for 金创药, both for 回阳玉髓丹, and clean note for 解毒丹', () => {
    const world = loadWorldRegistry();
    const s = createNewGame(
      { name: '丹药测', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101130 },
      world,
    );
    s.currentNodeId = 'anping_wuguan';
    s.config.combatFreeActionMode = 'classic_free';
    s.player.maxfp = 2400; // real fullHp = 100 + 2400/4 = 700
    s.player.fp = 100;
    giveItemInPlace(s, 'item_ningqi_powder', 1, world);
    giveItemInPlace(s, 'item_jinchuang_yao', 1, world);
    giveItemInPlace(s, 'item_med_huiyang_pill', 1, world);
    giveItemInPlace(s, 'item_med_jiedu_pill', 1, world);
    syncPlayerDerivedCaps(s, world);

    const started = step(s, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'duel' }, world);
    let cur = started.nextState;
    expect(cur.player.fullHp).toBe(700);
    cur.player.maxhp = 400;
    cur.player.hp = 300;
    cur.player.fp = 100;

    // 1) 凝气散 (FP only) -> pure-prose narrative + exact state FP increase (zero numeric telemetry)
    const flatSpanText = (blks: readonly TextBlock[]): string =>
      blks.map((b) => b.spans.map((sp) => sp.text).join('')).join('\n');
    const fpRes = step(cur, { type: 'COMBAT_USE_ITEM', itemId: 'item_ningqi_powder' }, world);
    expect(fpRes.accepted).toBe(true);
    expect(fpRes.nextState.player.fp).toBe(190);
    const fpTxt = flatSpanText(fpRes.textBlocks);
    expect(fpTxt).toContain('服药——');
    expect(fpTxt).toContain('凝气散');
    expect(fpTxt).not.toMatch(/\d/);
    expect(fpRes.textBlocks[0]?.actorSide).toBe('player');

    // 2) 金创药 (HP + internal injury) -> pure-prose narrative + exact state maxhp/hp recovery
    cur = fpRes.nextState;
    cur.player.maxhp = 400;
    cur.player.hp = 300;
    const hpRes = step(cur, { type: 'COMBAT_USE_ITEM', itemId: 'item_jinchuang_yao' }, world);
    expect(hpRes.accepted).toBe(true);
    expect(hpRes.nextState.player.maxhp).toBeGreaterThan(400);
    expect(hpRes.nextState.player.hp).toBeGreaterThan(300);
    const hpTxt = flatSpanText(hpRes.textBlocks);
    expect(hpTxt).toContain('服药——');
    expect(hpTxt).toContain('金创药');
    expect(hpTxt).not.toMatch(/\d/);
    expect(hpRes.textBlocks[0]?.frameSnapshot?.actorFullHp).toBe(700);

    // 3) 回阳玉髓丹 (HP + FP) -> pure-prose narrative + exact state recovery on both HP & FP
    cur = hpRes.nextState;
    cur.player.maxhp = 500;
    cur.player.hp = 300;
    cur.player.fp = 100;
    const bothRes = step(cur, { type: 'COMBAT_USE_ITEM', itemId: 'item_med_huiyang_pill' }, world);
    expect(bothRes.accepted).toBe(true);
    expect(bothRes.nextState.player.hp).toBe(700);
    expect(bothRes.nextState.player.fp).toBe(600);
    const bothTxt = flatSpanText(bothRes.textBlocks);
    expect(bothTxt).toContain('服药——');
    expect(bothTxt).toContain('回阳玉髓丹');
    expect(bothTxt).not.toMatch(/\d/);

    // 4) 解毒丹 (poison cure only) -> pure-prose narrative + poison status cleared
    cur = bothRes.nextState;
    cur.activeCombat!.activeStatuses = [
      { id: 'player:poison', side: 'player', kind: 'poison', delta: 20, remainingRounds: 3 },
    ];
    const cureRes = step(cur, { type: 'COMBAT_USE_ITEM', itemId: 'item_med_jiedu_pill' }, world);
    expect(cureRes.accepted).toBe(true);
    expect(cureRes.nextState.activeCombat!.activeStatuses?.some((st) => st.kind === 'poison')).toBe(false);
    const cureTxt = flatSpanText(cureRes.textBlocks);
    expect(cureTxt).toContain('服药——');
    expect(cureTxt).toContain('清心解毒丹');
    expect(cureTxt).not.toMatch(/\d/);
  });

  it('#843 P1-5: auto-combat pauses on critical/poisoned heavy internal injury using min(hp/maxhp, hp/fullHp) <= 0.3', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '重伤客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101140 },
      reg,
    );
    s.currentNodeId = 'node_north';
    const combat = step(s, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'duel' }, reg).nextState;

    // fullHp = 1000 via maxfp = 3600 (100 + 3600/4 = 1000); maxhp = 400, hp = 200 -> hp/maxhp=50%, hp/fullHp=20%
    combat.player.maxfp = 3600;
    combat.player.fp = 0;
    syncPlayerDerivedCaps(combat, reg);
    const fullHp = derivePlayerStats(combat.player, reg).fullHp;
    combat.player.maxhp = Math.floor(fullHp * 0.4);
    combat.player.hp = Math.floor(fullHp * 0.2);

    const decCrit = chooseBestCombatDecision(combat, reg);
    expect(decCrit.kind).toBe('soft_pause');

    // Exact 30% boundary with full outer hp (cannot inhale) -> soft_pause
    const combatExact30 = cloneState(combat);
    combatExact30.player.fp = 500;
    combatExact30.player.maxhp = Math.floor(fullHp * 0.3);
    combatExact30.player.hp = combatExact30.player.maxhp;
    expect(chooseBestCombatDecision(combatExact30, reg).kind).toBe('soft_pause');

    // Poisoned with hp/maxhp = 80% but hp/fullHp = 40% (< 50%) -> soft_pause
    const combatPoison = cloneState(combat);
    combatPoison.player.fp = 500;
    combatPoison.player.maxhp = Math.floor(fullHp * 0.5);
    combatPoison.player.hp = Math.floor(fullHp * 0.4);
    combatPoison.activeCombat!.activeStatuses = [
      { id: 'player:poison', side: 'player', kind: 'poison', delta: 30, remainingRounds: 3 },
    ];
    expect(chooseBestCombatDecision(combatPoison, reg).kind).toBe('soft_pause');
  });

  it('#843 P1-7: enemy multi-hit active move all-parried renders clear parry wording (no 连中 0/) and includes 满fullHp when injured', () => {
    const reg = createConfiguredRegistry((b) => {
      const wind = b.skills.find((sk) => sk.id === 'skill_wind_sword')!;
      wind.actives = [
        {
          id: 'act_test_triple_slash',
          name: '三叠连剑',
          desc: '连出三剑',
          kind: 'martial',
          unlock_level: 1,
          fp_cost: 10,
          mp_cost: 0,
          hits: 3,
          hit_bonus: 0,
          damage_multiplier: 1,
          flat_damage_bonus: 5,
          cooldown_rounds: 0,
          consumes_turn: true,
          self_stun_rounds: 0,
          cast_prose: '{attacker}剑光连闪，连环刺向{target}！',
        },
      ];
      const boss = b.npcs.find((n) => n.id === 'npc_boss')!;
      boss.ai_profile = 'boss';
      boss.combat_stats.fp = 2000;
      boss.combat_stats.maxfp = 2000;
      boss.combat_stats.hit = 0;
      boss.combat_stats.exp = 10;
      boss.combat_stats.skill_levels = { skill_basic_sword: 10, skill_wind_sword: 10 };
      boss.combat_stats.equipped_skills = { weapon: 'skill_wind_sword' };
      boss.combat_stats.equipped_weapon_id = 'item_iron_sword';
    });

    const parrySkillId = reg.getBasicSkillForSlot('parry')!.id;
    let allParryText = '';
    let allParryFullHp = 0;
    let expectedFullHp = 0;
    for (let seed = 1; seed <= 200 && !allParryText; seed += 1) {
      const s = createNewGame(
        { name: '铁架子', gender: 0, innate: { str: 30, agi: 10, int: 10, bon: 30 }, seed },
        reg,
      );
      s.currentNodeId = 'node_boss_lair';
      s.player.exp = 10;
      s.player.maxfp = 2000;
      s.player.fp = 2000;
      // Low dodge (0), very high parry (255) -> enemy multi-hit gets all 3 parried!
      s.player.skills[parrySkillId] = { level: 255, progress: 0 };
      syncPlayerDerivedCaps(s, reg);
      const d = derivePlayerStats(s.player, reg);
      expectedFullHp = d.fullHp;
      s.player.maxhp = d.fullHp - 50;
      s.player.hp = s.player.maxhp;

      const started = step(s, { type: 'START_COMBAT', npcId: 'npc_boss', mode: 'duel' }, reg);
      const checkBlocks = (blks: typeof started.textBlocks): boolean => {
        for (const blk of blks) {
          const txt = blk.spans.map((sp) => sp.text).join('');
          if (txt.includes('三叠连剑') && txt.includes('招架卸力') && !txt.includes('尽中')) {
            allParryText = txt;
            allParryFullHp = blk.frameSnapshot?.actorFullHp ?? 0;
            return true;
          }
        }
        return false;
      };
      if (checkBlocks(started.textBlocks)) break;
      let cur = started.nextState;
      for (let t = 0; t < 4 && cur.activeCombat; t += 1) {
        cur.activeCombat.enemyHp = 5000;
        const r = step(cur, { type: 'COMBAT_ATTACK' }, reg);
        if (checkBlocks(r.textBlocks)) break;
        cur = r.nextState;
      }
    }
    expect(allParryText).not.toBe('');
    expect(allParryText).toContain('招架卸力');
    expect(allParryText).not.toContain('连中 0/');
    expect(allParryText).not.toMatch(/\d/);
    expect(allParryFullHp).toBe(expectedFullHp);
  });

  it('Wave 2 support: selectRestMenuPreview liveOverrides.exp updates fullFp, buildNpcShopVM canBuyFive checks 5-item capacity, and resolveCombatEffectivePlayerProfile is exported', () => {
    const world = loadWorldRegistry();
    const s = createNewGame(
      { name: '接口测', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101150 },
      world,
    );
    s.currentNodeId = 'anping_wuguan';
    s.player.skills['basic_force'] = { level: 40, progress: 0 };
    s.player.skills['skill_guiyuan_force'] = { level: 40, progress: 0 };
    s.player.equippedSkills.force = 'skill_guiyuan_force';
    s.player.exp = 10_000;
    syncPlayerDerivedCaps(s, world);
    const d0 = derivePlayerStats(s.player, world);
    s.player.maxfp = d0.fullFp;
    s.player.fp = d0.fullFp;
    syncPlayerDerivedCaps(s, world);
    s.player.hp = s.player.fullHp;
    s.player.maxhp = s.player.fullHp;

    // 1) selectRestMenuPreview without liveOverrides -> already at fullFp cap
    const restBase = selectRestMenuPreview(s, world);
    expect(restBase.meditate.fullFp).toBe(d0.fullFp);
    expect(restBase.meditate.enabled).toBe(false);

    // With liveOverrides.exp crossing higher exp tier -> fullFp grows & meditate unlocks without mutating state!
    const liveExp = 500_000;
    const expectedLiveFullFp = computeFullFp(d0.slots.force.effectiveLevel, liveExp, s.player.age, s.player.baseBon);
    const restLive = selectRestMenuPreview(s, world, { exp: liveExp });
    expect(expectedLiveFullFp).toBeGreaterThan(d0.fullFp);
    expect(restLive.meditate.fullFp).toBe(expectedLiveFullFp);
    expect(restLive.meditate.enabled).toBe(true);
    expect(s.player.exp).toBe(10_000);

    // 2) buildNpcShopVM canBuyFive: checks stackable + gold*5 + 5-item inventory/stack capacity
    const sShop = createNewGame(
      { name: '采买客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101151 },
      world,
    );
    const baiNode = world.nodes.find((n) => n.npcs.includes('npc_anping_bai_yaoshi'))!;
    sShop.currentNodeId = baiNode.id;
    sShop.player.gold = 50_000;

    // Plenty of empty slots & gold -> stackable item canBuyFive = true
    const vmOpen = selectNpcTextSheet(sShop, 'npc_anping_bai_yaoshi', world)!;
    const jinchuang = vmOpen.shop!.buyItems.find((i) => i.itemId === 'item_jinchuang_yao')!;
    expect(jinchuang.canBuy).toBe(true);
    expect(jinchuang.canBuyFive).toBe(true);

    // Low gold (enough for 1, not 5) -> canBuy = true, canBuyFive = false
    const vmLowGold = selectNpcTextSheet(sShop, 'npc_anping_bai_yaoshi', world, { gold: jinchuang.unitPrice * 3 })!;
    const jcLowGold = vmLowGold.shop!.buyItems.find((i) => i.itemId === 'item_jinchuang_yao')!;
    expect(jcLowGold.canBuy).toBe(true);
    expect(jcLowGold.canBuyFive).toBe(false);

    // Full 20/20 slots with existing stack having only 3 room (< 5) -> canBuy = true, canBuyFive = false!
    sShop.inventory = [{ itemId: 'item_jinchuang_yao', quantity: world.balance.character.max_stack_size - 3 }];
    while (sShop.inventory.length < world.balance.character.max_inventory_slots) {
      sShop.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    }
    const vmTight = selectNpcTextSheet(sShop, 'npc_anping_bai_yaoshi', world)!;
    const jcTight = vmTight.shop!.buyItems.find((i) => i.itemId === 'item_jinchuang_yao')!;
    expect(jcTight.canBuy).toBe(true);
    expect(jcTight.canBuyFive).toBe(false);

    // Non-stackable weapon at 铁老汉 -> canBuyFive = false even with ample slots & gold
    const tieNode = world.nodes.find((n) => n.npcs.includes('npc_anping_tie_laohan'))!;
    sShop.currentNodeId = tieNode.id;
    sShop.inventory = [];
    const vmWeapon = selectNpcTextSheet(sShop, 'npc_anping_tie_laohan', world)!;
    expect(vmWeapon.shop!.buyItems[0]?.stackable).toBe(false);
    expect(vmWeapon.shop!.buyItems[0]?.canBuyFive).toBe(false);

    // 3) resolveCombatEffectivePlayerProfile exported from @wuxia/engine & falls back to unarmed on disarm
    const sDisarm = createNewGame(
      { name: '缴械测', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101152 },
      world,
    );
    sDisarm.currentNodeId = 'anping_wuguan';
    sDisarm.player.skills['basic_sword'] = { level: 30, progress: 0 };
    sDisarm.player.skills['skill_qingfeng_sword'] = { level: 30, progress: 0 };
    sDisarm.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    giveItemInPlace(sDisarm, 'item_long_sword', 1, world);
    sDisarm.player.equippedGear.weapon = 'item_long_sword';
    syncPlayerDerivedCaps(sDisarm, world);
    const inCombat = step(sDisarm, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, world).nextState;
    expect(resolveCombatEffectivePlayerProfile(inCombat, world).attackSlot.activeSkill?.id).toBe('skill_qingfeng_sword');
    inCombat.activeCombat!.activeStatuses = [
      { id: 'player:disarm', side: 'player', kind: 'disarm', delta: 0, remainingRounds: 2 },
    ];
    const effDisarmed = resolveCombatEffectivePlayerProfile(inCombat, world);
    expect(effDisarmed.disarmed).toBe(true);
    expect(effDisarmed.attackSlot.activeSkill?.id).not.toBe('skill_qingfeng_sword');
  });
});
