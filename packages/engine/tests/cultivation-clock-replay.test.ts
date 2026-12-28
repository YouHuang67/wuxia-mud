import { describe, expect, it } from 'vitest';
import { CULTIVATE_REPLACE_KEY, createBatchStepper, stepBatch } from '../src/batch.js';
import { resolveOfflineSession } from '../src/clock.js';
import { createNewGame, step } from '../src/engine.js';
import { giveItemInPlace } from '../src/effects.js';
import { encodeSaveCode } from '../src/save.js';
import { selectCombatTextDeck } from '../src/queries.js';
import { createMockRegistry } from './fixtures.js';

describe('Cultivation Loop (Learn, Practice, Meditate FP/MP, Out-of-Combat Heal)', () => {
  it('supports learning skills with exp gate & literacy tuition, practicing with constraints, meditating fp/mp, and out-of-combat injury healing', () => {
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

    // Equip sword -> practice succeeds!
    s = step(s, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    const prac = step(s, { type: 'PRACTICE_SKILL', skillId: 'skill_wind_sword' }, reg);
    expect(prac.accepted).toBe(true);

    // Internal injury blocks practice, then out-of-combat HEAL_INJURY fixes maxhp!
    s = prac.nextState;
    s.player.fullHp = 200;
    s.player.maxhp = 150;
    s.player.hp = 150;
    expect(step(s, { type: 'PRACTICE_SKILL', skillId: 'skill_wind_sword' }, reg).accepted).toBe(false);

    const healed = step(s, { type: 'HEAL_INJURY' }, reg);
    expect(healed.accepted).toBe(true);
    expect(healed.nextState.player.maxhp).toBeGreaterThan(150);
    expect(healed.nextState.player.fp).toBe(250);

    // Meditate FP accumulates fp up to 2*maxfp and breaks through maxfp + 1
    s = healed.nextState;
    s.player.fp = s.player.maxfp * 2 - 5;
    const beforeMaxFp = s.player.maxfp;
    const med = step(s, { type: 'MEDITATE_FP' }, reg);
    expect(med.accepted).toBe(true);
    expect(med.nextState.player.maxfp).toBe(beforeMaxFp + 1);

    // M0 MP isomorphic stub: rejects without magic skill, works cleanly when magic skill learned & equipped
    expect(step(med.nextState, { type: 'MEDITATE_MP' }, reg).accepted).toBe(false);
    s = med.nextState;
    s.player.skills['skill_basic_magic'] = { level: 30, progress: 0 };
    s.player.skills['skill_tao_chant'] = { level: 20, progress: 0 };
    s.player.equippedSkills.magic = 'skill_tao_chant';
    const medMp = step(s, { type: 'MEDITATE_MP' }, reg);
    expect(medMp.accepted).toBe(true);
    expect(medMp.nextState.player.mp).toBeGreaterThan(0);

    // Verify mpPlusCycle appears in combat deck once maxmp > 0
    s = medMp.nextState;
    s.player.maxmp = 100;
    s.player.mp = 100;
    const combatWithMp = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg).nextState;
    expect(selectCombatTextDeck(combatWithMp, reg)?.mpPlusCycle).toBeDefined();
    const setMp = step(combatWithMp, { type: 'SET_MP_PLUS', value: 10 }, reg);
    expect(setMp.accepted).toBe(true);
    expect(setMp.nextState.player.mpPlus).toBe(10);
  });
});

describe('Interruptible Batch Stepper, <20% Survival Stop & Hunger=0 Never Kills', () => {
  it('emits replaceKey cultivate_live ticks, stops on breakthrough & <20% hunger, and never harms HP at food=0', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 22, bon: 18 }, seed: 303 },
      reg,
    );
    s.player.exp = 10000;
    s.player.potential = 100;

    // 1) Stepper stops on breakthrough with replaceKey: 'cultivate_live'
    const stepper = createBatchStepper(
      s,
      { kind: 'learn', granularity: 'one_step', maxSteps: 20, npcId: 'npc_mentor', skillId: 'skill_basic_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: true, minHungerRatio: 0.2, minThirstRatio: 0.2 },
      reg,
    );
    const tick1 = stepper.nextStep();
    expect(tick1.textBlock.replaceKey).toBe(CULTIVATE_REPLACE_KEY);
    expect(tick1.done).toBe(true);
    expect(tick1.stoppedBy).toBe('breakthrough');
    expect(tick1.nextState.player.skills['skill_basic_sword']?.level).toBe(1);

    // 2) Stops immediately with hunger_low when food < 20%
    s = tick1.nextState;
    s.player.food = 10; // maxFood = (20+5)*15 = 375 -> 10/375 < 0.20
    const hungerStop = stepBatch(
      s,
      { kind: 'learn', granularity: 'until_stop', maxSteps: 50, npcId: 'npc_mentor', skillId: 'skill_basic_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false, minHungerRatio: 0.2, minThirstRatio: 0.2 },
      reg,
    );
    expect(hungerStop.stoppedBy).toBe('hunger_low');
    expect(hungerStop.executedSteps).toBe(0);

    // 3) Hunger & water reaching 0 during walking NEVER deducts HP or kills player!
    s.player.food = 1;
    s.player.water = 1;
    const hpBefore = s.player.hp;
    const walkRes = stepBatch(
      s,
      { kind: 'walk_path', granularity: 'until_stop', maxSteps: 5, pathNodeIds: ['node_east', 'node_hub', 'node_east'] },
      { stopOnEncounter: true, stopOnBreakthrough: false, minHungerRatio: 0, minThirstRatio: 0 },
      reg,
    );
    expect(walkRes.executedSteps).toBe(3);
    expect(walkRes.nextState.player.food).toBe(0);
    expect(walkRes.nextState.player.water).toBe(0);
    expect(walkRes.nextState.player.hp).toBe(hpBefore);

    // Foreground learn blocked cleanly at food=0
    expect(
      step(walkRes.nextState, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_basic_sword' }, reg).accepted,
    ).toBe(false);
  });
});

describe('Offline Session Resolution (8h Cap, Frozen Survival/Age, Rollback Guard)', () => {
  it('caps offline meditation at 8h, freezes food/water & age, and rejects clock rollback', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 606 },
      reg,
    );
    s.player.exp = 10000;
    s.player.skills['skill_basic_force'] = { level: 50, progress: 0 };
    s.player.skills['skill_inner_qi'] = { level: 40, progress: 0 };
    s.player.equippedSkills.force = 'skill_inner_qi';
    s.player.food = 120;
    s.player.water = 110;
    const startMs = 1_700_000_000_000;

    s = step(s, { type: 'START_OFFLINE', kind: 'meditate_fp', startedAtUnixMs: startMs }, reg).nextState;

    // 1) Clock rollback -> 0 gain + rollbackDetected: true
    const rollbackRes = resolveOfflineSession(s, startMs - 60_000, reg);
    expect(rollbackRes.rollbackDetected).toBe(true);
    expect(rollbackRes.cappedSec).toBe(0);
    expect(rollbackRes.gainedSteps).toBe(0);
    expect(rollbackRes.nextState.offlineSession).toBeNull();

    // 2) 24h elapsed -> capped strictly at 8h (28,800s), food/water & age 100% frozen!
    const okRes = resolveOfflineSession(s, startMs + 24 * 3600 * 1000, reg);
    expect(okRes.rollbackDetected).toBe(false);
    expect(okRes.cappedSec).toBe(28800);
    expect(okRes.nextState.player.maxfp).toBeGreaterThan(0);
    expect(okRes.nextState.player.food).toBe(120);
    expect(okRes.nextState.player.water).toBe(110);
    expect(okRes.nextState.player.age).toBe(14);
  });

  it('enforces D-R2-01 discrete cultivation clock curve (0->40 stays <18y; +10 maxfp ~300s) and all 4 offline practice constraints (M0-W2-D-04)', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 22, bon: 18 }, seed: 4242 },
      reg,
    );
    s.player.exp = 100_000;
    s.player.potential = 50_000;
    s.player.food = 375;
    s.player.water = 360;

    // Learn basic_sword from 0 -> 40 levels: exact telescoping clock must be ~7,200s (40 * 180s), within +-15%!
    let steps = 0;
    while ((s.player.skills['skill_basic_sword']?.level ?? 0) < 40 && steps < 5000) {
      if (s.player.food < 100) s.player.food = 375;
      if (s.player.water < 100) s.player.water = 360;
      const res = step(s, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_basic_sword' }, reg);
      expect(res.accepted).toBe(true);
      s = res.nextState;
      steps += 1;
    }
    expect(s.player.skills['skill_basic_sword']?.level).toBe(40);
    // 40 * 180s = 7,200s; 6 skills * 7,200s = 43,200s -> +2 years (14 -> 16 < 18!)
    expect(s.virtualTimeSec).toBeGreaterThanOrEqual(7200 * 0.85);
    expect(s.virtualTimeSec).toBeLessThanOrEqual(7200 * 1.15);
    expect(s.player.age).toBe(14);

    // High-maxfp meditation (+10 cap: 500 -> 510) must take ~300s (NOT 10,000s!)
    let sMed = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 5151 },
      reg,
    );
    sMed.player.exp = 500_000;
    sMed.player.skills['skill_basic_force'] = { level: 100, progress: 0 };
    sMed.player.skills['skill_inner_qi'] = { level: 80, progress: 0 };
    sMed.player.equippedSkills.force = 'skill_inner_qi';
    sMed.player.maxfp = 500;
    sMed.player.fp = 500;
    const t0 = sMed.virtualTimeSec;
    let medGuard = 0;
    while (sMed.player.maxfp < 510 && medGuard < 2000) {
      if (sMed.player.food < 100) sMed.player.food = 375;
      if (sMed.player.water < 100) sMed.player.water = 360;
      const res = step(sMed, { type: 'MEDITATE_FP' }, reg);
      expect(res.accepted).toBe(true);
      sMed = res.nextState;
      medGuard += 1;
    }
    expect(sMed.player.maxfp).toBe(510);
    const medElapsed = sMed.virtualTimeSec - t0;
    expect(medElapsed).toBeGreaterThanOrEqual(300 * 0.85);
    expect(medElapsed).toBeLessThanOrEqual(300 * 1.15);

    // Offline practice must reject all 4 constraint violations:
    const baseMs = 1_700_000_000_000;
    const laterMs = baseMs + 3600 * 1000;
    const makeOfflineBase = () => {
      const st = createNewGame(
        { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 6161 },
        reg,
      );
      st.player.exp = 50_000;
      st.player.skills['skill_basic_sword'] = { level: 40, progress: 0 };
      st.player.skills['skill_wind_sword'] = { level: 10, progress: 0 };
      st.player.skills['skill_basic_force'] = { level: 50, progress: 0 };
      st.player.skills['skill_inner_qi'] = { level: 20, progress: 0 };
      st.player.equippedSkills.force = 'skill_inner_qi';
      st.player.maxfp = 400;
      st.player.fp = 400;
      st.player.fullHp = 200;
      st.player.maxhp = 200;
      st.player.hp = 200;
      giveItemInPlace(st, 'item_iron_sword', 1, reg);
      return step(st, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    };

    // 1) allow_practice: false (force skill) -> 0 steps
    const sNoAllow = step(
      makeOfflineBase(),
      { type: 'START_OFFLINE', kind: 'practice', skillId: 'skill_inner_qi', startedAtUnixMs: baseMs },
      reg,
    ).nextState;
    expect(resolveOfflineSession(sNoAllow, laterMs, reg).gainedSteps).toBe(0);

    // 2) Internal injury -> 0 steps
    const sInjured = makeOfflineBase();
    sInjured.player.maxhp = 120;
    sInjured.player.hp = 120;
    const sInjOff = step(
      sInjured,
      { type: 'START_OFFLINE', kind: 'practice', skillId: 'skill_wind_sword', startedAtUnixMs: baseMs },
      reg,
    ).nextState;
    expect(resolveOfflineSession(sInjOff, laterMs, reg).gainedSteps).toBe(0);

    // 3) Unarmed / mismatched weapon -> 0 steps
    const sUnarmed = step(makeOfflineBase(), { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    const sUnarmOff = step(
      sUnarmed,
      { type: 'START_OFFLINE', kind: 'practice', skillId: 'skill_wind_sword', startedAtUnixMs: baseMs },
      reg,
    ).nextState;
    expect(resolveOfflineSession(sUnarmOff, laterMs, reg).gainedSteps).toBe(0);

    // 4) Insufficient maxfp -> 0 steps
    const sLowFp = makeOfflineBase();
    sLowFp.player.maxfp = 10;
    sLowFp.player.fp = 10;
    sLowFp.player.fullHp = 102;
    sLowFp.player.maxhp = 102;
    sLowFp.player.hp = 102;
    const sLowFpOff = step(
      sLowFp,
      { type: 'START_OFFLINE', kind: 'practice', skillId: 'skill_wind_sword', startedAtUnixMs: baseMs },
      reg,
    ).nextState;
    expect(resolveOfflineSession(sLowFpOff, laterMs, reg).gainedSteps).toBe(0);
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
      s = step(s, { type: 'REST_AT_INN', duration: 'nap' }, reg).nextState;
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
