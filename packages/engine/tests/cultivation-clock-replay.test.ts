import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { describe, expect, it } from 'vitest';
import { CULTIVATE_REPLACE_KEY, createBatchStepper, stepBatch } from '../src/batch.js';
import {
  IDLE_DENOMINATOR,
  MAX_SAFE_IDLE_SEC,
  computeIdleRates,
  computeIdleTick,
  resolveLegacyOfflineSessionSec,
} from '../src/clock.js';
import { MAX_STUDY_TICKS } from '../src/cultivation.js';
import { giveItemInPlace } from '../src/effects.js';
import { createNewGame, step } from '../src/engine.js';
import { selectRestMenuPreview } from '../src/queries.js';
import { encodeSaveCode } from '../src/save.js';
import { createMockRegistry } from './fixtures.js';

describe('Cultivation Loop (Learn, 0-Pot Practice, 3-Mode Meditate FP, Pure-Wuxia MP Stub, Out-of-Combat Heal)', () => {
  it('supports learning with exp gate & literacy tuition, 0-pot practice with constraints, 3-mode meditate_fp, MP rejection stub, and heal', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '沈青禾', gender: 1, innate: { str: 18, agi: 20, int: 22, bon: 20 }, seed: 404 },
      reg,
    );
    s.player.exp = 50000;
    s.player.potential = 50;
    s.player.gold = 200;

    // Learn literacy -> pays tiered gold tuition (10 gold at lv 0)
    const learnLit = step(s, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_literacy' }, reg);
    expect(learnLit.accepted).toBe(true);
    expect(learnLit.nextState.player.gold).toBe(190);
    expect(learnLit.nextState.player.potential).toBe(49);

    // Practice blocked when basic skill or not learned
    expect(step(learnLit.nextState, { type: 'PRACTICE_SKILL', skillId: 'skill_literacy' }, reg).accepted).toBe(false);

    // Setup wind sword & inner qi for practice & meditate
    s = learnLit.nextState;
    s.player.skills['skill_basic_sword'] = { level: 30, progress: 0 };
    s.player.skills['skill_wind_sword'] = { level: 5, progress: 0 };
    s.player.skills['skill_basic_force'] = { level: 50, progress: 0 };
    s.player.skills['skill_inner_qi'] = { level: 40, progress: 0 };
    s.player.equippedSkills.force = 'skill_inner_qi';
    s.player.maxfp = 300;
    s.player.fp = 300;
    s.player.fullHp = 175;
    s.player.maxhp = 175;
    s.player.hp = 175;
    giveItemInPlace(s, 'item_iron_sword', 1, reg);

    // Practice wind sword without sword equipped -> rejected
    expect(step(s, { type: 'PRACTICE_SKILL', skillId: 'skill_wind_sword' }, reg).accepted).toBe(false);

    // Equip sword -> 0-potential practice succeeds even when potential === 0!
    s = step(s, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    s.player.potential = 0;
    const prac = step(s, { type: 'PRACTICE_SKILL', skillId: 'skill_wind_sword' }, reg);
    expect(prac.accepted).toBe(true);
    expect(prac.nextState.player.potential).toBe(0);

    // Internal injury blocks practice and breakthrough meditate, then HEAL_INJURY fixes maxhp!
    s = prac.nextState;
    s.player.fullHp = 175;
    s.player.maxhp = 150;
    s.player.hp = 150;
    expect(step(s, { type: 'PRACTICE_SKILL', skillId: 'skill_wind_sword' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'MEDITATE_FP', mode: 'breakthrough' }, reg).accepted).toBe(false);

    const healed = step(s, { type: 'HEAL_INJURY' }, reg);
    expect(healed.accepted).toBe(true);
    expect(healed.nextState.player.maxhp).toBeGreaterThan(150);
    expect(healed.nextState.player.fp).toBe(250);

    // Finish healing internal injury -> 0-potential MEDITATE_FP breakthrough succeeds in safe zone!
    s = healed.nextState;
    s.player.maxhp = s.player.fullHp;
    s.player.hp = s.player.maxhp;
    s.player.fp = s.player.maxfp * 2 - 5;
    const beforeMaxFp = s.player.maxfp;
    const med = step(s, { type: 'MEDITATE_FP' }, reg);
    expect(med.accepted).toBe(true);
    expect(med.nextState.player.maxfp).toBe(beforeMaxFp + 1);
    expect(med.nextState.player.potential).toBe(0);

    // Pure-wuxia MEDITATE_MP rejection stub always rejects cleanly
    const medMp = step(med.nextState, { type: 'MEDITATE_MP' }, reg);
    expect(medMp.accepted).toBe(false);
    expect(medMp.rejectReason).toContain('无道法冥思');
  });

  it('U4: supports MEDITATE_FP 3 modes (breakthrough / refill / condense) and STUDY_POT_SKILL hard lock + 1 recentLog', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 405 },
      reg,
    );
    s.player.exp = 50_000;
    s.player.potential = 100;
    s.player.skills['skill_basic_force'] = { level: 50, progress: 0 };
    s.player.skills['skill_inner_qi'] = { level: 30, progress: 0 };
    s.player.skills['skill_basic_sword'] = { level: 30, progress: 0 };
    s.player.skills['skill_wind_sword'] = { level: 5, progress: 0 };
    s.player.equippedSkills.force = 'skill_inner_qi';
    s.player.maxfp = 100;
    s.player.fp = 20;

    // Move to wilderness (node_north: safe_zone !== true) with internal injury
    s = step(s, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
    s.player.maxhp = 80;
    s.player.hp = 80;

    // 1) breakthrough rejected in wilderness
    expect(step(s, { type: 'MEDITATE_FP', mode: 'breakthrough' }, reg).accepted).toBe(false);

    // 2) refill ALWAYS succeeds at 0 potential even in wilderness & while injured, capping strictly at maxfp
    const sZeroPot = structuredClone(s);
    sZeroPot.player.potential = 0;
    const refillRes = step(sZeroPot, { type: 'MEDITATE_FP', mode: 'refill' }, reg);
    expect(refillRes.accepted).toBe(true);
    expect(refillRes.nextState.player.fp).toBe(100);
    expect(refillRes.nextState.player.maxfp).toBe(100);
    expect(refillRes.nextState.player.potential).toBe(0);

    // 3) condense works in wilderness & while injured, 1 pot -> max(3, floor(bon/7)) maxfp, 0s time / 0 aging!
    const tBeforeCond = s.virtualTimeSec;
    const ageProgBefore = s.player.ageProgressSec;
    const condRes = step(s, { type: 'MEDITATE_FP', mode: 'condense' }, reg);
    expect(condRes.accepted).toBe(true);
    // baseBon=20 + basic_force(50/10=5) = 25 -> floor(25/7) = 3 -> max(3, 3) = 3
    expect(condRes.nextState.player.maxfp).toBe(103);
    expect(condRes.nextState.player.fp).toBe(103);
    expect(condRes.nextState.player.potential).toBe(99);
    expect(condRes.nextState.virtualTimeSec).toBe(tBeforeCond);
    expect(condRes.nextState.player.ageProgressSec).toBe(ageProgBefore);

    // 4) STUDY_POT_SKILL hard lock: rejects basic skills & allow_practice=false force skills!
    expect(step(s, { type: 'STUDY_POT_SKILL', skillId: 'skill_basic_sword' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'STUDY_POT_SKILL', skillId: 'skill_inner_qi' }, reg).accepted).toBe(false);

    // STUDY_POT_SKILL succeeds on allow_practice && !is_basic even while injured, unarmed, and low maxfp!
    s.player.maxfp = 0;
    s.player.fp = 0;
    const logsBefore = s.recentLogs.length;
    const studyBatch = stepBatch(
      s,
      { kind: 'study_pot', granularity: 'until_stop', maxSteps: MAX_STUDY_TICKS + 5000, skillId: 'skill_wind_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      reg,
    );
    expect(studyBatch.executedSteps).toBe(100); // drained 100 potential
    expect(studyBatch.nextState.player.potential).toBe(0);
    expect(studyBatch.nextState.player.skills['skill_wind_sword']!.level).toBeGreaterThan(5);
    expect(studyBatch.nextState.recentLogs.length).toBe(logsBefore + 1); // AUD-03: exactly 1 log!

    // Direct STUDY_POT_SKILL command with maxSteps also writes at most 1 recentLog
    const sDirect = structuredClone(s);
    const logsDirectBefore = sDirect.recentLogs.length;
    const directStudy = step(sDirect, { type: 'STUDY_POT_SKILL', skillId: 'skill_wind_sword', maxSteps: 20 }, reg);
    expect(directStudy.accepted).toBe(true);
    expect(directStudy.nextState.player.potential).toBe(80);
    expect(directStudy.nextState.recentLogs.length).toBe(logsDirectBefore + 1);
  });

  it('U4: AUTO_RECOVER handles all 7 boundary states cleanly', () => {
    const reg = createMockRegistry();

    // Boundary 1: Full vitals -> 0s early exit
    const sFull = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 501 },
      reg,
    );
    const b1 = step(sFull, { type: 'AUTO_RECOVER' }, reg);
    expect(b1.accepted).toBe(false);
    expect(b1.nextState.virtualTimeSec).toBe(sFull.virtualTimeSec);

    // Boundary 2: Uncooled inn -> direct inn rest (full internal + outer + fp)
    const sInn = step(sFull, { type: 'MOVE', targetNodeId: 'node_east' }, reg).nextState;
    sInn.player.maxhp = 60;
    sInn.player.hp = 30;
    sInn.player.maxfp = 100;
    sInn.player.fp = 10;
    const b2 = step(sInn, { type: 'AUTO_RECOVER' }, reg);
    expect(b2.accepted).toBe(true);
    expect(b2.nextState.player.maxhp).toBe(b2.nextState.player.fullHp);
    expect(b2.nextState.player.hp).toBe(b2.nextState.player.fullHp);
    expect(b2.nextState.player.fp).toBe(100);

    // Boundary 3: Cooled inn -> falls back seamlessly to inner-force heal/inhale/refill tight loop!
    const sInnCd = b2.nextState;
    sInnCd.player.skills['skill_basic_force'] = { level: 60, progress: 0 };
    sInnCd.player.skills['skill_inner_qi'] = { level: 40, progress: 0 };
    sInnCd.player.equippedSkills.force = 'skill_inner_qi';
    sInnCd.player.maxfp = 200;
    sInnCd.player.fp = 10;
    sInnCd.player.fullHp = 150;
    sInnCd.player.maxhp = 110;
    sInnCd.player.hp = 70;
    const logsBeforeB3 = sInnCd.recentLogs.length;
    const b3 = step(sInnCd, { type: 'AUTO_RECOVER' }, reg);
    expect(b3.accepted).toBe(true);
    expect(b3.nextState.player.maxhp).toBe(150);
    expect(b3.nextState.player.hp).toBe(150);
    expect(b3.nextState.player.fp).toBe(200);
    expect(b3.nextState.recentLogs.length).toBe(logsBeforeB3 + 1);

    // Boundary 4: !hasActiveSectForce && fp > 0 -> preserves stock FP inhale (AUD-04/11), both partial and full!
    const sStockPartial = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 502 },
      reg,
    );
    sStockPartial.player.maxfp = 100;
    sStockPartial.player.fp = 80; // full cost for 40 HP at force 0 is 81 -> partial recovery to 99
    sStockPartial.player.fullHp = 125;
    sStockPartial.player.maxhp = 125;
    sStockPartial.player.hp = 85;
    const b4Partial = step(sStockPartial, { type: 'AUTO_RECOVER' }, reg);
    expect(b4Partial.accepted).toBe(true);
    expect(b4Partial.nextState.player.hp).toBe(124);
    expect(b4Partial.nextState.player.fp).toBe(0);

    const sStockFull = structuredClone(sStockPartial);
    sStockFull.player.fp = 90;
    const b4Full = step(sStockFull, { type: 'AUTO_RECOVER' }, reg);
    expect(b4Full.accepted).toBe(true);
    expect(b4Full.nextState.player.hp).toBe(125);
    expect(b4Full.nextState.player.fp).toBe(9);

    // Boundary 5: hasActiveSectForce && maxfp === 0 -> uninjured guides to 打坐修内; internal injury guides to 金创药/客栈 (never phantom 潜能修内)
    const sZeroMaxFp = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 503 },
      reg,
    );
    sZeroMaxFp.player.skills['skill_basic_force'] = { level: 20, progress: 0 };
    sZeroMaxFp.player.skills['skill_inner_qi'] = { level: 10, progress: 0 };
    sZeroMaxFp.player.equippedSkills.force = 'skill_inner_qi';
    sZeroMaxFp.player.hp = 60;
    const b5 = step(sZeroMaxFp, { type: 'AUTO_RECOVER' }, reg);
    expect(b5.accepted).toBe(false);
    expect(b5.rejectReason).toContain('打坐修内');
    expect(selectRestMenuPreview(sZeroMaxFp, reg).autoRecover.disabledReason).toContain('打坐修内');

    const sZeroMaxFpInjured = structuredClone(sZeroMaxFp);
    sZeroMaxFpInjured.player.maxhp = 70;
    sZeroMaxFpInjured.player.hp = 60;
    const b5Inj = step(sZeroMaxFpInjured, { type: 'AUTO_RECOVER' }, reg);
    expect(b5Inj.accepted).toBe(false);
    expect(b5Inj.rejectReason).toContain('身负内伤');
    expect(b5Inj.rejectReason).toContain('金创药');
    expect(b5Inj.rejectReason).toContain('客栈休息');
    expect(b5Inj.rejectReason).not.toContain('潜能修内');
    expect(b5Inj.rejectReason).not.toContain('打坐修内');
    const previewInj = selectRestMenuPreview(sZeroMaxFpInjured, reg);
    expect(previewInj.autoRecover.enabled).toBe(false);
    expect(previewInj.autoRecover.disabledReason).toContain('金创药');
    expect(previewInj.autoRecover.disabledReason).toContain('客栈休息');
    expect(previewInj.autoRecover.disabledReason).not.toContain('潜能修内');
    expect(previewInj.autoRecover.disabledReason).not.toContain('打坐修内');

    // Boundary 6 & 7: Uncooled bed with internal injury restores outer HP/FP first, then cures internal injury via inner-force loop in 1 log!
    const sBed = step(sFull, { type: 'TELEPORT', targetNodeId: 'node_secret' }, reg).nextState; // rest_spot: 'bed'
    sBed.player.skills['skill_basic_force'] = { level: 60, progress: 0 };
    sBed.player.skills['skill_inner_qi'] = { level: 40, progress: 0 };
    sBed.player.equippedSkills.force = 'skill_inner_qi';
    sBed.player.maxfp = 200;
    sBed.player.fp = 0;
    sBed.player.fullHp = 150;
    sBed.player.maxhp = 100;
    sBed.player.hp = 50;
    const logsBeforeBed = sBed.recentLogs.length;
    const b6 = step(sBed, { type: 'AUTO_RECOVER' }, reg);
    expect(b6.accepted).toBe(true);
    expect(b6.nextState.player.maxhp).toBe(150);
    expect(b6.nextState.player.hp).toBe(150);
    expect(b6.nextState.player.fp).toBe(200);
    expect(b6.nextState.recentLogs.length).toBe(logsBeforeBed + 1);
  });

  it('W1-D1-01: preserves breakthrough qi floor (10) at maxfp < 5 for low-bon/Lv-1 meditation without wiping fp or breaking AUD-14 water guard', () => {
    const anping = loadAnpingDemoRegistry();
    const cases: Array<{ bon: number; forceLv: number; startMaxFp: number }> = [
      { bon: 18, forceLv: 1, startMaxFp: 0 },
      { bon: 14, forceLv: 5, startMaxFp: 0 },
      { bon: 12, forceLv: 5, startMaxFp: 0 },
      { bon: 10, forceLv: 1, startMaxFp: 0 },
      { bon: 10, forceLv: 1, startMaxFp: 1 },
      { bon: 10, forceLv: 1, startMaxFp: 2 },
    ];

    for (const tc of cases) {
      const base = createNewGame(
        {
          name: '陆沉',
          gender: 0,
          innate: { str: 20, agi: 20, int: 40 - tc.bon, bon: tc.bon },
          seed: 700 + tc.bon + tc.startMaxFp,
        },
        anping,
      );
      base.player.skills['skill_guiyuan_force'] = { level: tc.forceLv, progress: 0 };
      base.player.equippedSkills.force = 'skill_guiyuan_force';
      base.player.maxfp = tc.startMaxFp;
      base.player.fp = tc.startMaxFp;

      // 1) Single-step MEDITATE_FP breaks through in <= 2 steps without silently zeroing fp
      const step1 = step(base, { type: 'MEDITATE_FP' }, anping);
      expect(step1.accepted).toBe(true);
      expect(step1.nextState.player.fp).toBeGreaterThan(tc.startMaxFp);
      const step2 = step(step1.nextState, { type: 'MEDITATE_FP' }, anping);
      expect(step2.accepted).toBe(true);
      expect(step2.nextState.player.maxfp).toBeGreaterThanOrEqual(tc.startMaxFp + 1);

      // 2) createBatchStepper(one_step) reaches breakthrough within <= 2 steps
      const stepper = createBatchStepper(
        base,
        { kind: 'meditate_fp', granularity: 'one_step', maxSteps: 10 },
        { stopOnEncounter: true, stopOnBreakthrough: true },
        anping,
      );
      let stRes = stepper.nextStep();
      let stSteps = 1;
      while (!stRes.done && stSteps < 5) {
        stRes = stepper.nextStep();
        stSteps += 1;
      }
      expect(stRes.done).toBe(true);
      expect(stRes.stoppedBy).toBe('breakthrough');
      expect(stRes.nextState.player.maxfp).toBe(tc.startMaxFp + 1);
      expect(stSteps).toBeLessThanOrEqual(2);

      // 3) Consecutive stepBatch(single, maxSteps: 1) preserves charge and breaks through cleanly
      const sb1 = stepBatch(
        base,
        { kind: 'meditate_fp', granularity: 'single', maxSteps: 1 },
        { stopOnEncounter: true, stopOnBreakthrough: false },
        anping,
      );
      expect(sb1.nextState.player.fp).toBeGreaterThan(tc.startMaxFp);
      const sb2 = stepBatch(
        sb1.nextState,
        { kind: 'meditate_fp', granularity: 'single', maxSteps: 1 },
        { stopOnEncounter: true, stopOnBreakthrough: false },
        anping,
      );
      expect(sb2.nextState.player.maxfp).toBeGreaterThanOrEqual(tc.startMaxFp + 1);

      // 4) 10 x step(MEDITATE_FP) strictly equals stepBatch(maxSteps: 10)
      let seqState = structuredClone(base);
      for (let i = 0; i < 10; i += 1) {
        const r = step(seqState, { type: 'MEDITATE_FP' }, anping);
        expect(r.accepted).toBe(true);
        seqState = r.nextState;
      }
      const batch10 = stepBatch(
        base,
        { kind: 'meditate_fp', granularity: 'until_stop', maxSteps: 10 },
        { stopOnEncounter: true, stopOnBreakthrough: false },
        anping,
      );
      expect(batch10.nextState.player.maxfp).toBe(seqState.player.maxfp);
      expect(batch10.nextState.player.fp).toBe(seqState.player.fp);
      expect(batch10.nextState.virtualTimeSec).toBe(seqState.virtualTimeSec);
    }

    // 5) Mid-breakthrough (maxfp=0, fp=8) drinking clear water is STILL blocked by AUD-14 & keeps fp=8 intact!
    const sMidCharge = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 28, bon: 12 }, seed: 799 },
      anping,
    );
    sMidCharge.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    sMidCharge.player.equippedSkills.force = 'skill_guiyuan_force';
    giveItemInPlace(sMidCharge, 'item_clear_water', 1, anping);
    const charged = step(sMidCharge, { type: 'MEDITATE_FP' }, anping).nextState;
    expect(charged.player.maxfp).toBe(0);
    expect(charged.player.fp).toBe(8);
    const drinkBlocked = step(charged, { type: 'USE_ITEM', itemId: 'item_clear_water' }, anping);
    expect(drinkBlocked.accepted).toBe(false);
    expect(drinkBlocked.rejectReason).toContain('内力上限为 0');
    expect(drinkBlocked.nextState.player.fp).toBe(8);

    // 6) Zero-force character (derived.fullFp === 0, maxfp === 0) still clamps fp strictly to 0
    const sNoForce = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 800 },
      anping,
    );
    sNoForce.player.fp = 8;
    const afterLook = step(sNoForce, { type: 'EQUIP_SKILL', slot: 'force', skillId: null }, anping);
    expect(afterLook.nextState.player.fp).toBe(0);
  });
});

describe('U2 Food/Water Removal & Single-Clone Batch Performance', () => {
  it('removes food/water decrement & interrupts, recovers passively at food=0/water=0, and runs 0->40 learn in < 5ms', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 22, bon: 18 }, seed: 303 },
      reg,
    );
    s.player.exp = 100_000;
    s.player.potential = 50_000;
    s.player.food = 0;
    s.player.water = 0;

    // 1) Stepper stops on breakthrough with replaceKey: 'cultivate_live' even at food=0, water=0!
    const stepper = createBatchStepper(
      s,
      { kind: 'learn', granularity: 'one_step', maxSteps: 20, npcId: 'npc_mentor', skillId: 'skill_basic_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: true },
      reg,
    );
    const tick1 = stepper.nextStep();
    expect(tick1.textBlock.replaceKey).toBe(CULTIVATE_REPLACE_KEY);
    expect(tick1.done).toBe(true);
    expect(tick1.stoppedBy).toBe('breakthrough');
    expect(tick1.nextState.player.skills['skill_basic_sword']?.level).toBe(1);

    // 2) Walking never decrements food/water and passively recovers HP/FP out of combat even at food=0/water=0
    const sWalk = structuredClone(s);
    sWalk.player.food = 50;
    sWalk.player.water = 50;
    sWalk.player.hp = 60;
    const walkRes = stepBatch(
      sWalk,
      { kind: 'walk_path', granularity: 'until_stop', maxSteps: 5, pathNodeIds: ['node_east', 'node_hub', 'node_east'] },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      reg,
    );
    expect(walkRes.executedSteps).toBe(3);
    expect(walkRes.nextState.player.food).toBe(50);
    expect(walkRes.nextState.player.water).toBe(50);
    expect(walkRes.nextState.player.hp).toBeGreaterThan(60);

    // 3) D-R2-01 discrete cultivation clock curve: 0->40 learn via single-clone stepBatch finishes cleanly & fast!
    const sLearn40 = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 22, bon: 18 }, seed: 4242 },
      reg,
    );
    sLearn40.player.exp = 100_000;
    sLearn40.player.potential = 50_000;
    // Cap mentor teachable to 40 by running until level 40 using stepBatch with maxSteps: 5000
    const tStart = performance.now();
    const learnRes = stepBatch(
      sLearn40,
      { kind: 'learn', granularity: 'until_stop', maxSteps: 5000, npcId: 'npc_mentor', skillId: 'skill_basic_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      reg,
    );
    const elapsedMs = performance.now() - tStart;
    expect(learnRes.nextState.player.skills['skill_basic_sword']?.level).toBeGreaterThanOrEqual(40);
    expect(elapsedMs).toBeLessThan(1000); // typically < 5ms locally; generous 1s cap for cold CI VMs

    // Exact telescoping clock check for 0->40 levels
    let sClock = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 22, bon: 18 }, seed: 4242 },
      reg,
    );
    sClock.player.exp = 100_000;
    sClock.player.potential = 50_000;
    let steps = 0;
    while ((sClock.player.skills['skill_basic_sword']?.level ?? 0) < 40 && steps < 5000) {
      sClock = step(sClock, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_basic_sword' }, reg).nextState;
      steps += 1;
    }
    expect(sClock.virtualTimeSec).toBeGreaterThanOrEqual(7200 * 0.85);
    expect(sClock.virtualTimeSec).toBeLessThanOrEqual(7200 * 1.15);

    // 4) Analytical stepBatch meditate_fp: 0 -> fullFp (e.g. 900) in 1 call, exact ~300s per +10 maxfp!
    const sMed = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 5151 },
      reg,
    );
    sMed.player.exp = 500_000;
    sMed.player.skills['skill_basic_force'] = { level: 100, progress: 0 };
    sMed.player.skills['skill_inner_qi'] = { level: 80, progress: 0 };
    sMed.player.equippedSkills.force = 'skill_inner_qi';
    sMed.player.maxfp = 500;
    sMed.player.fp = 500;
    sMed.player.fullHp = 225;
    sMed.player.maxhp = 225;
    sMed.player.hp = 225;
    const t0 = sMed.virtualTimeSec;
    const medBatch = stepBatch(
      sMed,
      { kind: 'meditate_fp', granularity: 'until_stop', maxSteps: 50_000 },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      reg,
    );
    expect(medBatch.nextState.player.maxfp).toBeGreaterThanOrEqual(1800);
    const gainedMaxFp = medBatch.nextState.player.maxfp - 500;
    const secPer10 = ((medBatch.nextState.virtualTimeSec - t0) / gainedMaxFp) * 10;
    expect(secPer10).toBeGreaterThanOrEqual(300 * 0.9);
    expect(secPer10).toBeLessThanOrEqual(300 * 1.1);
  });
});

describe('v0.1.2 U5 Continuous Zhoutian Idle (Unlimited Cap, Mod-3600 Zero Drift, Force Multiplier & Guards)', () => {
  it('matches MASTER-BLUEPRINT exact rates, enforces ZHOUTIAN-CR-02 basic_force guard, and isolates gold from M_idle', () => {
    const anping = loadAnpingDemoRegistry();
    const s0 = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 601 },
      anping,
    );

    // 1) Newbie without sect force (r=0, int=20, fast): v1.0.5 cubic curve -> 922 / 492 / 36
    const rNoForce = computeIdleRates(s0, anping);
    expect(rNoForce.hasActiveSectForce).toBe(false);
    expect(rNoForce.forceMultiplier).toBe(1.0);
    expect(rNoForce.potPerHour).toBe(922);
    expect(rNoForce.expPerHour).toBe(492);
    expect(rNoForce.goldPerHour).toBe(36);

    // 2) ZHOUTIAN-CR-02: equipping basic_force ONLY MUST NOT grant sect force multiplier!
    s0.player.skills['basic_force'] = { level: 80, progress: 0 };
    s0.player.equippedSkills.force = 'basic_force';
    const rBasicOnly = computeIdleRates(s0, anping);
    expect(rBasicOnly.hasActiveSectForce).toBe(false);
    expect(rBasicOnly.forceMultiplier).toBe(1.0);
    expect(rBasicOnly.potPerHour).toBe(922);

    // 3) Newbie with 归元吐纳功 Lv5 (r=0, eff=5, +0.15, int=20, fast): 1073 / 572 / 36
    s0.player.skills['basic_force'] = { level: 0, progress: 0 };
    s0.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    s0.player.equippedSkills.force = 'skill_guiyuan_force';
    const rGuiyuan5 = computeIdleRates(s0, anping);
    expect(rGuiyuan5.hasActiveSectForce).toBe(true);
    expect(rGuiyuan5.activeForceName).toBe('归元吐纳功');
    expect(rGuiyuan5.bonusPct).toBe(19);
    expect(rGuiyuan5.potPerHour).toBe(1073);
    expect(rGuiyuan5.expPerHour).toBe(572);
    expect(rGuiyuan5.goldPerHour).toBe(36); // Gold strictly isolated from M_idle!

    // 4) 2h15m (8100s) return -> exact +2414 pot, +1287 exp, +81 gold & plain Chinese summary prose
    const res2h15m = step(s0, { type: 'RESOLVE_IDLE', elapsedSec: 8100 }, anping);
    expect(res2h15m.accepted).toBe(true);
    expect(res2h15m.nextState.player.potential - s0.player.potential).toBe(2414);
    expect(res2h15m.nextState.player.exp - s0.player.exp).toBe(1287);
    expect(res2h15m.nextState.player.gold - s0.player.gold).toBe(81);
    expect(res2h15m.nextState.player.age).toBe(s0.player.age); // offline_advances_age: false on anping-demo
    const summaryText = res2h15m.textBlocks[0]?.spans.map((sp) => sp.text).join('') ?? '';
    expect(summaryText).toContain('挂机收益（2时15分）：潜能 +2414 · 经验 +1287 · 银两 +81两（归元吐纳功 +19% · 离线不限时）');
    expect(summaryText).not.toContain('不增年岁');
  });

  it('enforces mod-3600 zero drift, unlimited duration with 10-year overflow guardrail, combat/maxRates guards, vital recovery notes & legacy offlineSession clear', () => {
    const anping = loadAnpingDemoRegistry();
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 602 },
      anping,
    );
    s.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    s.player.equippedSkills.force = 'skill_guiyuan_force';

    // 1) Mod-3600 zero-drift proof: 60 x 1s ticks === 1 x 60s tick strictly!
    let carry: [number, number, number] = [0, 0, 0];
    let sumPot = 0;
    let sumExp = 0;
    let sumGold = 0;
    for (let i = 0; i < 60; i += 1) {
      const t = computeIdleTick(s, anping, 1, carry);
      sumPot += t.deltaPot;
      sumExp += t.deltaExp;
      sumGold += t.deltaGold;
      carry = t.nextCarry;
    }
    const oneShot = computeIdleTick(s, anping, 60, [0, 0, 0]);
    expect(sumPot).toBe(oneShot.deltaPot);
    expect(sumExp).toBe(oneShot.deltaExp);
    expect(sumGold).toBe(oneShot.deltaGold);
    expect(carry).toEqual(oneShot.nextCarry);
    expect(carry.every((r) => r >= 0 && r < IDLE_DENOMINATOR)).toBe(true);

    // 2) Unlimited offline_cap_sec === 0: 30 days (2,592,000s) pays full 720h without 8h cap!
    const thirtyDaysSec = 30 * 86_400;
    const tick30d = computeIdleTick(s, anping, thirtyDaysSec);
    expect(tick30d.reachedCap).toBe(false);
    expect(tick30d.cappedSec).toBe(thirtyDaysSec);
    expect(tick30d.deltaPot).toBe(1073 * 720);
    expect(tick30d.deltaExp).toBe(572 * 720);
    expect(tick30d.deltaGold).toBe(36 * 720);

    // 20-year extreme value bounded cleanly by 10-year MAX_SAFE_IDLE_SEC guardrail (zero overflow!)
    const tick20y = computeIdleTick(s, anping, MAX_SAFE_IDLE_SEC * 2);
    expect(tick20y.cappedSec).toBe(MAX_SAFE_IDLE_SEC);
    expect(Number.isSafeInteger(tick20y.deltaPot)).toBe(true);
    expect(Number.isSafeInteger(tick20y.deltaExp)).toBe(true);

    // 3) maxRates (ZHOUTIAN-CR-01B) takes element-wise Math.min
    const tickCapped = computeIdleTick(s, anping, 3600, [0, 0, 0], [922, 492, 36]);
    expect(tickCapped.deltaPot).toBe(922);
    expect(tickCapped.deltaExp).toBe(492);
    expect(tickCapped.deltaGold).toBe(36);

    // 4) Vital recovery tail notes: restores outer hp/fp ONLY, NEVER cures internal injury!
    const sInj = structuredClone(s);
    sInj.player.maxhp = 80;
    sInj.player.hp = 40;
    sInj.player.maxfp = 50;
    sInj.player.fp = 10;
    const injIdle = step(sInj, { type: 'RESOLVE_IDLE', elapsedSec: 3600, allowVitalRecovery: true }, anping);
    expect(injIdle.accepted).toBe(true);
    expect(injIdle.nextState.player.hp).toBe(80);
    expect(injIdle.nextState.player.maxhp).toBe(80); // internal injury untouched!
    expect(injIdle.nextState.player.fp).toBe(50);
    const injText = injIdle.textBlocks[0]?.spans.map((sp) => sp.text).join('') ?? '';
    expect(injText).toContain('气血内力已回满');
    expect(injText).toContain('尚有内伤');

    // Uninjured outer damage -> only '气血内力已回满' (no '尚有内伤')
    const sOuter = structuredClone(s);
    sOuter.player.hp = 50;
    const outerIdle = step(sOuter, { type: 'RESOLVE_IDLE', elapsedSec: 3600, allowVitalRecovery: true }, anping);
    const outerText = outerIdle.textBlocks[0]?.spans.map((sp) => sp.text).join('') ?? '';
    expect(outerText).toContain('气血内力已回满');
    expect(outerText).not.toContain('尚有内伤');

    // Quiet foreground micro-tick (< 60s) -> 0 textBlocks & 0 recentLogs!
    const logsBeforeQuiet = s.recentLogs.length;
    const quietIdle = step(s, { type: 'RESOLVE_IDLE', elapsedSec: 20, carry: [3500, 3500, 3500], quiet: true, allowVitalRecovery: false }, anping);
    expect(quietIdle.accepted).toBe(true);
    expect(quietIdle.textBlocks).toHaveLength(0);
    expect(quietIdle.nextState.recentLogs.length).toBe(logsBeforeQuiet);

    // 5) Legacy offlineSession compatibility shim + idempotent null clear
    const sLegacy = structuredClone(s);
    sLegacy.offlineSession = { kind: 'meditate_fp', startedAtUnixMs: 1_700_000_000_000 };
    expect(resolveLegacyOfflineSessionSec(sLegacy, 1_700_000_600_000)).toBe(600);
    expect(resolveLegacyOfflineSessionSec(sLegacy, 1_699_999_000_000)).toBe(0);
    const migrated = step(sLegacy, { type: 'RESOLVE_IDLE', elapsedSec: 600 }, anping);
    expect(migrated.accepted).toBe(true);
    expect(migrated.nextState.offlineSession).toBeNull();

    // 6) Combat rejects RESOLVE_IDLE (ZHOUTIAN-CR-01B)
    const inCombat = step(s, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, anping).nextState;
    expect(step(inCombat, { type: 'RESOLVE_IDLE', elapsedSec: 3600 }, anping).accepted).toBe(false);
  });
});

describe('v0.1.2 U6 QoL-1 Auto-Equip New Special Skills & Weapon Link Guard', () => {
  it('auto-equips special skills on 0->1 learn & active weapon equip while protecting unarmed builds and non-empty weapon slots', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 701 },
      reg,
    );
    s.player.exp = 10_000;
    s.player.potential = 100;

    // 1) Learning basic_sword (0->1) does NOT occupy equippedSkills.weapon (leaves slot free for special skill!)
    s = step(s, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_basic_sword' }, reg).nextState;
    expect(s.player.skills['skill_basic_sword']?.level).toBe(1);
    expect(s.player.equippedSkills.weapon).toBeNull();

    // 2) Learning special force skill_inner_qi (0->1) auto-equips into empty force slot!
    s = step(s, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_inner_qi' }, reg).nextState;
    expect(s.player.equippedSkills.force).toBe('skill_inner_qi');

    // 3) Unarmed protection: learning skill_wind_sword while NOT holding a sword leaves weapon & parry empty!
    s = step(s, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_wind_sword' }, reg).nextState;
    expect(s.player.skills['skill_wind_sword']?.level).toBe(1);
    expect(s.player.equippedSkills.weapon).toBeNull();
    expect(s.player.equippedSkills.parry).toBeNull();

    // 4) Pickup (giveItemInPlace) NEVER auto-equips weapon!
    giveItemInPlace(s, 'item_iron_sword', 1, reg);
    expect(s.player.equippedGear.weapon).toBeNull();
    expect(s.player.equippedSkills.weapon).toBeNull();

    // 5) Hard lock: if weapon slot ALREADY holds skill_basic_sword, equipping sword MUST NOT overwrite weapon OR write empty parry!
    const sHasBasic = step(s, { type: 'EQUIP_SKILL', slot: 'weapon', skillId: 'skill_basic_sword' }, reg).nextState;
    const sEquippedLocked = step(sHasBasic, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    expect(sEquippedLocked.player.equippedSkills.weapon).toBe('skill_basic_sword');
    expect(sEquippedLocked.player.equippedSkills.parry).toBeNull();

    // 6) Active EQUIP_ITEM sword with empty weapon slot & exactly 1 learned matching sword skill auto-equips weapon + empty parry!
    const sEquippedAuto = step(s, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    expect(sEquippedAuto.player.equippedSkills.weapon).toBe('skill_wind_sword');
    expect(sEquippedAuto.player.equippedSkills.parry).toBe('skill_wind_sword');
  });
});

describe('Deterministic Golden Replay (Same Seed + Same Command Stream === Byte-Identical State)', () => {
  it('produces identical final state and WXM1 save code across repeated runs', () => {
    const reg = createMockRegistry();

    const runPlaythrough = () => {
      let s = createNewGame(
        { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 22, bon: 18 }, seed: 20261228 },
        reg,
      );
      s = step(s, { type: 'INSPECT_SCENE_OBJECT', actionId: 'ins_sign' }, reg).nextState;
      s = step(s, { type: 'TALK_NPC', npcId: 'npc_mentor' }, reg).nextState;
      s = step(s, { type: 'ADVANCE_DIALOGUE' }, reg).nextState;
      s = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'ch_gift' }, reg).nextState;
      s = step(s, { type: 'END_DIALOGUE' }, reg).nextState;
      s = step(s, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
      s = step(s, { type: 'EQUIP_SKILL', slot: 'weapon', skillId: 'skill_basic_sword' }, reg).nextState;
      s = step(s, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_basic_sword' }, reg).nextState;
      s = step(s, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
      s = step(s, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'spar' }, reg).nextState;
      for (let i = 0; i < 15 && s.activeCombat; i += 1) {
        s = step(s, { type: 'COMBAT_ATTACK' }, reg).nextState;
      }
      s = step(s, { type: 'GO_BACK' }, reg).nextState;
      s = step(s, { type: 'RESOLVE_IDLE', elapsedSec: 3600 }, reg).nextState;
      return s;
    };

    const runA = runPlaythrough();
    const runB = runPlaythrough();

    expect(JSON.stringify(runA)).toBe(JSON.stringify(runB));
    const codeA = encodeSaveCode(runA, { contentHash: reg.contentHash, savedAtIso: '2026-12-28T00:00:00Z' });
    const codeB = encodeSaveCode(runB, { contentHash: reg.contentHash, savedAtIso: '2026-12-28T00:00:00Z' });
    expect(codeA).toBe(codeB);
  });
});
