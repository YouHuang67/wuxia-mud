import { describe, expect, it } from 'vitest';
import { createBatchStepper, stepBatch } from '../src/batch.js';
import { advanceVirtualTime } from '../src/clock.js';
import {
  evaluateCondition,
  explainConditions,
  readStatRatio,
  readStatValue,
} from '../src/conditions.js';
import { applyEffectsInPlace, giveItemInPlace, removeItemInPlace } from '../src/effects.js';
import { createNewGame, step } from '../src/engine.js';
import { parseTextCommand } from '../src/parser.js';
import { createMockRegistry } from './fixtures.js';

describe('Declarative Condition AST & Explanations Full Coverage', () => {
  it('evaluates and explains all 13 ConditionExpr variants and all StatKeys/StatRatioKeys', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '沈青禾', gender: 1, innate: { str: 18, agi: 20, int: 22, bon: 20 }, seed: 707 },
      reg,
    );
    s.player.skills['skill_basic_sword'] = { level: 25, progress: 0 };
    s.flags['quest_a'] = true;
    s.vars['stage'] = 'phase_2';
    s.vars['score'] = 15;
    s.npcOverrides['npc_bandit'] = { killed: true };

    const allStatKeys = [
      'hp', 'maxhp', 'full_hp', 'fp', 'maxfp', 'full_fp', 'mp', 'maxmp', 'full_mp',
      'food', 'max_food', 'water', 'max_water', 'exp', 'pot', 'gold', 'morals', 'age',
      'str', 'agi', 'int', 'bon', 'base_str', 'base_agi', 'base_int', 'base_bon',
      'face', 'luck', 'atk', 'pdef', 'hit', 'eva',
    ] as const;
    for (const key of allStatKeys) {
      expect(typeof readStatValue(s, key, reg)).toBe('number');
    }

    const allRatioKeys = [
      'hp_to_maxhp', 'maxhp_to_full_hp', 'fp_to_maxfp', 'mp_to_maxmp', 'food_ratio', 'water_ratio',
    ] as const;
    for (const key of allRatioKeys) {
      expect(typeof readStatRatio(s, key, reg)).toBe('number');
    }

    expect(evaluateCondition(s, { type: 'stat', key: 'age', op: '==', value: 14 }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'stat', key: 'age', op: '!=', value: 15 }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'stat', key: 'age', op: '<=', value: 14 }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'stat', key: 'age', op: '<', value: 15 }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'stat', key: 'age', op: '>', value: 13 }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'stat_ratio', key: 'hp_to_maxhp', op: '>=', value: 0.9 }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'skill', skill_id: 'skill_basic_sword', op: '>=', value: 25 }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'has_item', item_id: 'item_mantou', count: 2 }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'has_key_item', item_id: 'item_key_token' }, reg)).toBe(false);
    expect(evaluateCondition(s, { type: 'flag', key: 'quest_a', value: true }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'var', key: 'stage', op: '==', value: 'phase_2' }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'var', key: 'score', op: '>=', value: 10 }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'sect', op: '==', value: 'sect_none' }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'gender', op: '==', value: 'female' }, reg)).toBe(true);
    expect(evaluateCondition(s, { type: 'npc_killed', npc_id: 'npc_bandit', value: true }, reg)).toBe(true);

    // Composite all / any / not + explainConditions
    const composite = {
      all: [
        { any: [{ type: 'gender' as const, op: '==' as const, value: 'male' as const }, { type: 'sect' as const, op: '==' as const, value: 'sect_none' }] },
        { not: { type: 'npc_killed' as const, npc_id: 'npc_mentor', value: true } },
        { type: 'stat_ratio' as const, key: 'food_ratio' as const, op: '>=' as const, value: 0.1 },
        { type: 'skill' as const, skill_id: 'skill_basic_sword', op: '>=' as const, value: 10 },
        { type: 'has_item' as const, item_id: 'item_mantou', count: 1 },
        { type: 'has_key_item' as const, item_id: 'item_key_token' },
        { type: 'flag' as const, key: 'quest_a', value: true },
        { type: 'var' as const, key: 'score', op: '>=' as const, value: 10 },
      ],
    };
    const explanations = explainConditions(s, composite, reg);
    expect(explanations.length).toBeGreaterThanOrEqual(7);
    expect(evaluateCondition(s, composite, reg)).toBe(false); // missing key item
  });
});

describe('Effects Pipeline, Item Removal Protection & Out-of-Combat Use', () => {
  it('applies all EffectExpr types cleanly and protects key items from removal', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 808 },
      reg,
    );
    s.player.skills['skill_basic_force'] = { level: 50, progress: 0 };
    s.player.skills['skill_inner_qi'] = { level: 40, progress: 0 };
    s.player.equippedSkills.force = 'skill_inner_qi';
    s.player.skills['skill_basic_magic'] = { level: 30, progress: 0 };
    s.player.skills['skill_tao_chant'] = { level: 20, progress: 0 };
    s.player.equippedSkills.magic = 'skill_tao_chant';

    const events: Parameters<typeof applyEffectsInPlace>[3] = [];
    const out = applyEffectsInPlace(
      s,
      [
        { type: 'add_stat', key: 'exp', delta: 5000 },
        { type: 'add_stat', key: 'pot', delta: 20 },
        { type: 'add_stat', key: 'gold', delta: 50 },
        { type: 'add_stat', key: 'morals', delta: 5 },
        { type: 'add_stat', key: 'luck', delta: 3 },
        { type: 'add_stat', key: 'maxfp', delta: 40 },
        { type: 'add_stat', key: 'fp', delta: 20 },
        { type: 'add_stat', key: 'maxmp', delta: 40 },
        { type: 'add_stat', key: 'mp', delta: 20 },
        { type: 'add_stat', key: 'maxhp', delta: -10 },
        { type: 'add_stat', key: 'hp', delta: -10 },
        { type: 'heal_pct', target: 'hp', pct_of_full_hp: 0.2 },
        { type: 'set_stat', key: 'hp', value_ref: 'maxhp' },
        { type: 'set_stat', key: 'maxhp', value_ref: 'full_hp' },
        { type: 'set_stat', key: 'fp', value_ref: 'maxfp' },
        { type: 'set_stat', key: 'mp', value_ref: 'maxmp' },
        { type: 'set_stat', key: 'food', value_ref: 'max_food' },
        { type: 'set_stat', key: 'water', value_ref: 'max_water' },
        { type: 'set_var', key: 'note', value: 'hello' },
        { type: 'learn_skill', skill_id: 'skill_basic_sword', level: 5 },
        { type: 'learn_skill', skill_id: 'skill_basic_sword', level: 12 },
        { type: 'give_item', item_id: 'item_key_token', count: 1 },
        { type: 'remove_item', item_id: 'item_mantou', count: 1 },
        { type: 'start_combat', npc_id: 'npc_mentor', mode: 'spar' },
      ],
      reg,
      events,
    );

    expect(out.pendingCombat).toEqual({ npcId: 'npc_mentor', mode: 'spar' });
    expect(s.player.skills['skill_basic_sword']?.level).toBe(12);
    expect(s.vars['note']).toBe('hello');
    expect(removeItemInPlace(s, 'item_key_token', 1, reg)).toBe(false);
    // Removing equipped armor auto-unequips it
    expect(removeItemInPlace(s, 'item_cloth_tunic', 1, reg)).toBe(true);
    expect(s.player.equippedGear.clothes).toBeNull();

    // Out-of-combat USE_ITEM (food) & un-usable item rejection
    s.player.food = 50;
    const eat = step(s, { type: 'USE_ITEM', itemId: 'item_mantou' }, reg);
    expect(eat.accepted).toBe(true);
    expect(eat.nextState.player.food).toBe(110);
    expect(step(eat.nextState, { type: 'USE_ITEM', itemId: 'item_rock' }, reg).accepted).toBe(false);
  });
});

describe('Cultivation Guards, Batch Stepper Edge Cases, Aging Clock & Offline Practice', () => {
  it('validates all learn/practice/meditate/heal guard rails and batch stop conditions', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 909 },
      reg,
    );

    // Learn guards: wrong NPC, wrong skill, no potential, exp gate, no gold for literacy
    expect(step(s, { type: 'LEARN_SKILL', npcId: 'npc_bandit', skillId: 'skill_basic_sword' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_tao_chant' }, reg).accepted).toBe(false);
    s.player.potential = 0;
    expect(step(s, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_basic_sword' }, reg).accepted).toBe(false);
    s.player.potential = 50;
    s.player.skills['skill_basic_sword'] = { level: 20, progress: 0 };
    s.player.exp = 10; // needs floor(20^3/10) = 800
    expect(step(s, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_basic_sword' }, reg).accepted).toBe(false);
    s.player.gold = 0;
    expect(step(s, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_literacy' }, reg).accepted).toBe(false);

    // Practice guards: unlearned, basic level cap, exp gate, maxfp gate
    expect(step(s, { type: 'PRACTICE_SKILL', skillId: 'skill_wind_sword' }, reg).accepted).toBe(false);
    s.player.skills['skill_wind_sword'] = { level: 20, progress: 0 };
    giveItemInPlace(s, 'item_iron_sword', 1, reg);
    s = step(s, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    expect(step(s, { type: 'PRACTICE_SKILL', skillId: 'skill_wind_sword' }, reg).accepted).toBe(false); // >= basicLv 20
    s.player.skills['skill_basic_sword'] = { level: 30, progress: 0 };
    expect(step(s, { type: 'PRACTICE_SKILL', skillId: 'skill_wind_sword' }, reg).accepted).toBe(false); // exp gate
    s.player.exp = 50000;
    expect(step(s, { type: 'PRACTICE_SKILL', skillId: 'skill_wind_sword' }, reg).accepted).toBe(false); // maxfp gate

    // Heal injury guards: uninjured, low force lv, low maxfp, low fp, severe injury (< 1/3 fullHp)
    expect(step(s, { type: 'HEAL_INJURY' }, reg).accepted).toBe(false);
    s.player.maxhp = 80;
    expect(step(s, { type: 'HEAL_INJURY' }, reg).accepted).toBe(false); // force lv < 45
    s.player.skills['skill_basic_force'] = { level: 60, progress: 0 };
    s.player.skills['skill_inner_qi'] = { level: 40, progress: 0 };
    s.player.equippedSkills.force = 'skill_inner_qi';
    expect(step(s, { type: 'HEAL_INJURY' }, reg).accepted).toBe(false); // maxfp < 150
    s.player.maxfp = 200;
    s.player.fp = 50;
    expect(step(s, { type: 'HEAL_INJURY' }, reg).accepted).toBe(false); // fp < 100
    s.player.fp = 200;
    s.player.fullHp = 150;
    s.player.maxhp = 20; // < 1/3 of 150
    expect(step(s, { type: 'HEAL_INJURY' }, reg).accepted).toBe(false);

    // Batch stepper: practice, meditate_fp, meditate_mp, thirst_low, hp_low, single, done re-call
    s.player.maxfp = 500;
    s.player.fp = 500;
    s.player.fullHp = 225;
    s.player.maxhp = 225;
    s.player.hp = 225;
    const bPractice = stepBatch(
      s,
      { kind: 'practice', granularity: 'single', maxSteps: 5, skillId: 'skill_wind_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      reg,
    );
    expect(bPractice.executedSteps).toBe(1);
    expect(bPractice.stoppedBy).toBe('completed');

    const bMedFp = stepBatch(
      s,
      { kind: 'meditate_fp', granularity: 'until_stop', maxSteps: 2 },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      reg,
    );
    expect(bMedFp.executedSteps).toBe(2);

    // HP low stop & post-done nextStep() idempotency
    const sLowHp = { ...s, player: { ...s.player, hp: 5 } };
    const stepperLowHp = createBatchStepper(
      sLowHp,
      { kind: 'meditate_fp', granularity: 'until_stop', maxSteps: 5 },
      { stopOnEncounter: true, stopOnBreakthrough: false, minHpRatio: 0.5 },
      reg,
    );
    const t1 = stepperLowHp.nextStep();
    expect(t1.done).toBe(true);
    expect(t1.stoppedBy).toBe('hp_low');
    const t2 = stepperLowHp.nextStep();
    expect(t2.done).toBe(true);

    // v0.2.0: advanceVirtualTime NEVER ages (aging is exclusively anchored to real-time RESOLVE_IDLE!)
    const beforeAge = s.player.age;
    const beforeFullHp = s.player.fullHp;
    const clockSummary = advanceVirtualTime(s, 21600, { consumeSurvival: true, advanceAge: true }, reg);
    expect(clockSummary.agedYears).toBe(0);
    expect(s.player.age).toBe(beforeAge);
    expect(s.player.fullHp).toBe(beforeFullHp);

    // Continuous RESOLVE_IDLE awards pot/exp/gold (offline_advances_age: false on mock fixture keeps age intact)
    const potBeforeIdle = s.player.potential;
    const ageBeforeIdle = s.player.age;
    const idleRes = step(s, { type: 'RESOLVE_IDLE', elapsedSec: 3600 }, reg);
    expect(idleRes.accepted).toBe(true);
    expect(idleRes.nextState.player.potential).toBeGreaterThan(potBeforeIdle);
    expect(idleRes.nextState.player.age).toBe(ageBeforeIdle);
  });

  it('parses all MUD command aliases and rejects malformed inputs cleanly', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11 },
      reg,
    );

    expect(parseTextCommand('', s, reg).ok).toBe(false);
    expect(parseTextCommand('s', s, reg).ok).toBe(false);
    expect(parseTextCommand('看 林教头', s, reg)).toEqual({
      ok: true,
      command: { type: 'INTERACT_NPC', npcId: 'npc_mentor' },
    });
    expect(parseTextCommand('看 不存在', s, reg).ok).toBe(false);
    expect(parseTextCommand('舆图 九州', s, reg)).toEqual({
      ok: true,
      command: { type: 'SHOW_MAP', scope: 'world' },
    });
    expect(parseTextCommand('冥思', s, reg).ok).toBe(false);
    expect(parseTextCommand('闭关', s, reg).ok).toBe(false);
    expect(parseTextCommand('出关', s, reg).ok).toBe(false);
    expect(parseTextCommand('调息', s, reg)).toEqual({ ok: true, command: { type: 'AUTO_RECOVER' } });
    expect(parseTextCommand('凝气', s, reg)).toEqual({ ok: true, command: { type: 'MEDITATE_FP', mode: 'condense' } });
    expect(parseTextCommand('研习 清风剑诀', s, reg)).toEqual({
      ok: true,
      command: { type: 'STUDY_POT_SKILL', skillId: 'skill_wind_sword' },
    });
    expect(parseTextCommand('研习', s, reg).ok).toBe(false);
    expect(parseTextCommand('收手', s, reg)).toEqual({ ok: true, command: { type: 'COMBAT_FLEE' } });
    expect(parseTextCommand('疗伤', s, reg)).toEqual({ ok: true, command: { type: 'HEAL_INJURY' } });
    // AUD-04: xiqi / 吸气 dispatches RECOVER_HP out of combat and COMBAT_INHALE in combat
    expect(parseTextCommand('吸气', s, reg)).toEqual({ ok: true, command: { type: 'RECOVER_HP' } });
    const inCombatState = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg).nextState;
    expect(parseTextCommand('吸气', inCombatState, reg)).toEqual({ ok: true, command: { type: 'COMBAT_INHALE' } });
    expect(parseTextCommand('普攻', s, reg)).toEqual({ ok: true, command: { type: 'COMBAT_ATTACK' } });
    expect(parseTextCommand('逃跑', s, reg)).toEqual({ ok: true, command: { type: 'COMBAT_FLEE' } });
    expect(parseTextCommand('饶命', s, reg)).toEqual({
      ok: true,
      command: { type: 'COMBAT_POST_CHOICE', decision: 'spare' },
    });
    expect(parseTextCommand('劈', s, reg)).toEqual({
      ok: true,
      command: { type: 'COMBAT_POST_CHOICE', decision: 'kill' },
    });
    expect(parseTextCommand('歇息 宿夜', s, reg)).toEqual({
      ok: true,
      command: { type: 'REST_AT_INN', duration: 'overnight' },
    });
    expect(parseTextCommand('切磋 林教头', s, reg)).toEqual({
      ok: true,
      command: { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' },
    });
    expect(parseTextCommand('决斗 林教头', s, reg)).toEqual({
      ok: true,
      command: { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'duel' },
    });
    expect(parseTextCommand('交谈', s, reg).ok).toBe(false);
    expect(parseTextCommand('切磋', s, reg).ok).toBe(false);
    expect(parseTextCommand('切磋 空气', s, reg).ok).toBe(false);
  });
});
