import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
} from '@wuxia/content-schema';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { describe, expect, it } from 'vitest';
import { stepBatch } from '../src/batch.js';
import { advanceVirtualTime, resolveOfflineSession } from '../src/clock.js';
import { giveItemInPlace } from '../src/effects.js';
import { createNewGame, step } from '../src/engine.js';
import { clampInt } from '../src/formulas.js';
import { selectCombatTextDeck, selectRestMenuPreview, selectStatusHeader } from '../src/queries.js';
import {
  decodeSaveCode,
  deserializeSaveEnvelope,
  encodeSaveCode,
  serializeSaveEnvelope,
} from '../src/save.js';
import { createMockBundle, createMockRegistry } from './fixtures.js';

function makeMultiHitRegistry() {
  const bundle: ContentBundle = structuredClone(createMockBundle());
  const windSword = bundle.skills.find((s) => s.id === 'skill_wind_sword');
  if (!windSword) throw new Error('Missing skill_wind_sword');
  windSword.actives.push({
    id: 'move_triple_slash',
    name: '清风三连刺',
    desc: '连出三剑，命中定身敌人 1 合，冷却 1 合。',
    kind: 'martial',
    consumes_turn: true,
    unlock_level: 10,
    fp_cost: 15,
    mp_cost: 0,
    cooldown_rounds: 1,
    hits: 3,
    hit_bonus: 80,
    damage_multiplier: 1.0,
    flat_damage_bonus: 5,
    self_stun_rounds: 0,
    target_stun_rounds: 1,
    cast_prose: '{attacker}手腕连振，剑气如风卷向{target}的{part}！',
  });
  return createContentRegistry(assertValidContentBundle(bundle));
}

describe('v0.1.1 AUD-11 & AUD-12: Cultivated maxfp/maxmp Preservation & Friendly Spar Safety', () => {
  it('AUD-11: unequipping or switching inner-force/magic skills NEVER clamps cultivated maxfp/maxmp down', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 1101 },
      reg,
    );
    s.player.exp = 100_000;
    s.player.skills['skill_basic_force'] = { level: 60, progress: 0 };
    s.player.skills['skill_inner_qi'] = { level: 40, progress: 0 };
    s.player.skills['skill_basic_magic'] = { level: 40, progress: 0 };
    s.player.skills['skill_tao_chant'] = { level: 30, progress: 0 };
    s.player.equippedSkills.force = 'skill_inner_qi';
    s.player.equippedSkills.magic = 'skill_tao_chant';
    s.player.maxfp = 240;
    s.player.fp = 240;
    s.player.maxmp = 180;
    s.player.mp = 180;
    s.player.fpPlus = 20;

    // Unequip force & magic -> maxfp/maxmp & fp/mp MUST remain intact; fpPlus clamps to basic force!
    s = step(s, { type: 'EQUIP_SKILL', slot: 'force', skillId: null }, reg).nextState;
    s = step(s, { type: 'EQUIP_SKILL', slot: 'magic', skillId: null }, reg).nextState;
    expect(s.player.maxfp).toBe(240);
    expect(s.player.fp).toBe(240);
    expect(s.player.maxmp).toBe(180);
    expect(s.player.mp).toBe(180);
    expect(s.player.fpPlus).toBe(15); // floor(basic_force effLv 30 / 2)

    // In-combat skill switch also preserves maxfp!
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg).nextState;
    s = step(s, { type: 'COMBAT_SWITCH_SKILL', slot: 'force', skillId: 'skill_basic_force' }, reg).nextState;
    expect(s.player.maxfp).toBe(240);
    expect(s.player.fp).toBe(240);
  });

  it('AUD-12: friendly spar with 周教头 causes ZERO internal injury (maxhp untouched even on spar_loss)', () => {
    const reg = loadAnpingDemoRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 16, agi: 16, int: 24, bon: 24 }, seed: 1201 },
      reg,
    );
    const initialFullHp = s.player.fullHp;
    expect(s.player.maxhp).toBe(initialFullHp);

    s = step(s, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    let guard = 0;
    while (s.activeCombat && guard < 40) {
      const res = step(s, { type: 'COMBAT_ATTACK' }, reg);
      expect(res.accepted).toBe(true);
      for (const ev of res.events) {
        if (ev.type === 'COMBAT_TURN') {
          expect(ev.internalInjury).toBe(0);
        }
      }
      s = res.nextState;
      guard += 1;
    }

    expect(s.activeCombat).toBeNull();
    expect(s.player.maxhp).toBe(initialFullHp);
    expect(s.player.hp).toBeGreaterThanOrEqual(1);
  });
});

describe('v0.1.1 AUD-01, AUD-09 & AUD-13: 3-Beat Newline Combat Prose, Multi-Hit & Combat State Machine', () => {
  it('AUD-01/AUD-09: emits 3-line 3-beat blocks with \\n, player=你, accent vs damage spans, fpSpent & multi-hit aggregation', () => {
    const reg = makeMultiHitRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 24, agi: 22, int: 18, bon: 16 }, seed: 2026 },
      reg,
    );
    s.player.exp = 10_000;
    s.player.skills['skill_basic_sword'] = { level: 60, progress: 0 };
    s.player.skills['skill_wind_sword'] = { level: 40, progress: 0 };
    s.player.skills['skill_basic_force'] = { level: 60, progress: 0 };
    s.player.skills['skill_inner_qi'] = { level: 40, progress: 0 };
    s.player.equippedSkills.weapon = 'skill_wind_sword';
    s.player.equippedSkills.force = 'skill_inner_qi';
    s.player.maxfp = 400;
    s.player.fp = 400;
    s.player.fpPlus = 20;
    giveItemInPlace(s, 'item_iron_sword', 1, reg);
    s = step(s, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;

    // Start duel with mentor (high HP) so we observe player hit, enemy hit, multi-hit, and force spend
    const started = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'duel' }, reg);
    s = started.nextState;

    // 1) Multi-hit active move (`move_triple_slash`, hits=3, cooldown_rounds=1) -> single aggregated combat_turn block!
    const multi = step(s, { type: 'COMBAT_SPECIAL', activeId: 'move_triple_slash' }, reg);
    expect(multi.accepted).toBe(true);
    const playerTurnBlock = multi.textBlocks.find(
      (b) => b.kind === 'combat_turn' && b.spans.some((sp) => sp.text.includes('清风三连刺')),
    );
    expect(playerTurnBlock).toBeDefined();
    expect(playerTurnBlock?.beats?.map((b) => b.beatKind)).toEqual(['opening', 'exchange', 'impact']);
    expect(playerTurnBlock?.beats?.[2]?.applyFrameAtBeat).toBe(true);
    const flatText = playerTurnBlock?.spans.map((sp) => sp.text).join('') ?? '';
    expect(flatText).toContain('\n');
    expect(flatText).toContain('【你 → 林教头】绝招·清风剑诀「清风三连刺」（3段）');
    expect(flatText).toContain('└ 合计：');
    expect(flatText).toContain('你耗内');
    expect(flatText).not.toContain('陆沉');
    expect(flatText).not.toMatch(/[{}]/);

    // 2) AUD-13 cooldown off-by-one: cooldown_rounds=1 MUST remain 1 on the next round!
    s = multi.nextState;
    if (s.activeCombat) {
      expect(s.activeCombat.playerCooldowns['move_triple_slash']).toBe(1);
      expect(step(s, { type: 'COMBAT_SPECIAL', activeId: 'move_triple_slash' }, reg).accepted).toBe(false);

      // Advance 1 normal round -> cooldown decrements from 1 to 0 -> available on Round 3!
      const atk = step(s, { type: 'COMBAT_ATTACK' }, reg);
      expect(atk.accepted).toBe(true);
      for (const blk of atk.textBlocks) {
        if (blk.kind === 'combat_turn' && blk.beats) {
          const joined = blk.spans.map((sp) => sp.text).join('');
          expect(joined).toContain('\n');
          expect(joined).not.toContain('陆沉');
          expect(joined).not.toMatch(/[{}]/);
        }
      }
      if (atk.nextState.activeCombat) {
        expect(atk.nextState.activeCombat.playerCooldowns['move_triple_slash']).toBe(0);
      }
    }
  });

  it('AUD-13: blocks COMBAT_FLEE and balanced COMBAT_INHALE while playerStunRounds > 0, and backfills frameSnapshot stun tags', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 3030 },
      reg,
    );
    s.player.exp = 10_000;
    s.player.skills['skill_basic_sword'] = { level: 60, progress: 0 };
    s.player.skills['skill_wind_sword'] = { level: 40, progress: 0 };
    s.player.skills['skill_basic_force'] = { level: 50, progress: 0 };
    s.player.skills['skill_inner_qi'] = { level: 40, progress: 0 };
    s.player.equippedSkills.weapon = 'skill_wind_sword';
    s.player.equippedSkills.force = 'skill_inner_qi';
    s.player.maxfp = 300;
    s.player.fp = 300;
    giveItemInPlace(s, 'item_iron_sword', 1, reg);
    s = step(s, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg).nextState;

    // Cast move_swift_thrust (cooldown_rounds: 2, self_stun_rounds: 1, target_stun_rounds: 1)
    const sp = step(s, { type: 'COMBAT_SPECIAL', activeId: 'move_swift_thrust' }, reg);
    expect(sp.accepted).toBe(true);
    const spBlock = sp.textBlocks.find(
      (b) => b.kind === 'combat_turn' && b.spans.some((t) => t.text.includes('疾风连刺')),
    );
    expect(spBlock?.frameSnapshot?.activeStatusLabels.some((l) => l.includes('自身僵直'))).toBe(true);

    s = sp.nextState;
    expect(s.activeCombat).not.toBeNull();
    expect(s.activeCombat?.playerStunRounds).toBe(1);
    expect(s.activeCombat?.playerCooldowns['move_swift_thrust']).toBe(2);

    // Lower HP so inhale would otherwise be eligible
    s.player.hp = Math.max(1, s.player.maxhp - 20);

    // Deck marks both flee & balanced inhale disabled due to stun
    const deck = selectCombatTextDeck(s, reg);
    expect(deck?.fleeAction.enabled).toBe(false);
    expect(deck?.fleeAction.disabledReason).toBe('自身僵直中');
    expect(deck?.inhaleAction.enabled).toBe(false);
    expect(deck?.inhaleAction.disabledReason).toBe('自身僵直中');

    // Engine rejects both COMBAT_FLEE and balanced COMBAT_INHALE!
    expect(step(s, { type: 'COMBAT_FLEE' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'COMBAT_INHALE' }, reg).accepted).toBe(false);

    // Spend stunned turn via COMBAT_ATTACK -> emits 2-beat stunned skip block with \n
    const skipped = step(s, { type: 'COMBAT_ATTACK' }, reg);
    expect(skipped.accepted).toBe(true);
    const skipBlock = skipped.textBlocks[0];
    expect(skipBlock?.beats?.map((b) => b.beatKind)).toEqual(['opening', 'impact']);
    expect(skipBlock?.spans.map((spn) => spn.text).join('')).toContain('\n');
    if (skipped.nextState.activeCombat) {
      expect(skipped.nextState.activeCombat.playerCooldowns['move_swift_thrust']).toBe(1);
    }
  });
});

describe('v0.1.1 AUD-04, AUD-05 & AUD-07: Out-of-Combat RECOVER_HP, Lowered HEAL_INJURY, and rest_spot REST_AT_INN', () => {
  it('supports out-of-combat RECOVER_HP (full & partial), lowered 10-lv HEAL_INJURY, and inn/bed rest_spot + cooldown', () => {
    const reg = loadAnpingDemoRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 4050 },
      reg,
    );
    s.player.skills['basic_force'] = { level: 10, progress: 0 };
    s.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    s.player.equippedSkills.force = 'skill_guiyuan_force';
    s.player.maxfp = 40;
    s.player.fp = 40;
    s.player.fullHp = 110;
    s.player.maxhp = 85;
    s.player.hp = 60;

    // 1) Preview VM reflects all 5 commands accurately
    const preview = selectRestMenuPreview(s, reg);
    expect(preview.hasActiveSectForce).toBe(true);
    expect(preview.inhale.enabled).toBe(true);
    expect(preview.inhale.recoveredHp).toBeGreaterThan(0);
    expect(preview.heal.enabled).toBe(true);
    expect(preview.heal.fpCost).toBe(20);
    expect(preview.rest.enabled).toBe(false); // anping_west has no rest_spot!

    // 2) Out-of-combat RECOVER_HP partial recovery when 0 < fp < fullCost
    s.player.fp = 5;
    const partialPreview = selectRestMenuPreview(s, reg);
    expect(partialPreview.inhale.enabled).toBe(true);
    expect(partialPreview.inhale.partial).toBe(true);
    const partialRes = step(s, { type: 'RECOVER_HP' }, reg);
    expect(partialRes.accepted).toBe(true);
    expect(partialRes.nextState.player.fp).toBe(0);
    expect(partialRes.nextState.player.hp).toBeGreaterThan(60);
    expect(partialRes.nextState.player.maxhp).toBe(85); // never cures internal injury

    // 3) Out-of-combat RECOVER_HP full recovery
    s = partialRes.nextState;
    s.player.maxfp = 60;
    s.player.fp = 60;
    const fullInhale = step(s, { type: 'RECOVER_HP' }, reg);
    expect(fullInhale.accepted).toBe(true);
    expect(fullInhale.nextState.player.hp).toBe(85);
    // Calling again when hp === maxhp rejects with internal injury hint
    const redundantInhale = step(fullInhale.nextState, { type: 'RECOVER_HP' }, reg);
    expect(redundantInhale.accepted).toBe(false);
    expect(redundantInhale.rejectReason).toContain('内伤');

    // 4) AUD-05: HEAL_INJURY succeeds at effLv=10, maxfp=40, fp=20!
    s = fullInhale.nextState;
    s.player.fp = 25;
    const healRes = step(s, { type: 'HEAL_INJURY' }, reg);
    expect(healRes.accepted).toBe(true);
    expect(healRes.nextState.player.fp).toBe(5); // 25 - 20
    expect(healRes.nextState.player.maxhp).toBeGreaterThan(85);

    // 5) AUD-07: REST_AT_INN rejected on anping_west (safe_zone without rest_spot), accepted on anping_inn
    s = healRes.nextState;
    expect(step(s, { type: 'REST_AT_INN', duration: 'nap' }, reg).accepted).toBe(false);
    s = step(s, { type: 'MOVE', targetNodeId: 'anping_inn' }, reg).nextState;
    s.player.maxhp = 70;
    s.player.hp = 40;
    s.player.fp = 0;
    s.player.food = 55;
    s.player.water = 45;
    const ageBefore = s.player.age;
    const ageProgBefore = s.player.ageProgressSec;
    const tBefore = s.virtualTimeSec;

    const restOk = step(s, { type: 'REST_AT_INN', duration: 'nap' }, reg);
    expect(restOk.accepted).toBe(true);
    const afterRest = restOk.nextState;
    expect(afterRest.virtualTimeSec).toBe(tBefore + 300);
    expect(afterRest.player.age).toBe(ageBefore);
    expect(afterRest.player.ageProgressSec).toBe(ageProgBefore);
    expect(afterRest.player.maxhp).toBe(afterRest.player.fullHp);
    expect(afterRest.player.hp).toBe(afterRest.player.fullHp);
    expect(afterRest.player.fp).toBe(afterRest.player.maxfp);
    expect(afterRest.player.food).toBe(55); // NO free food refill!
    expect(afterRest.player.water).toBe(45); // NO free water refill!
    expect(afterRest.restCooldownUntilSec).toBe(afterRest.virtualTimeSec + 180);

    // Immediate re-rest blocked by cooldown even if damaged again!
    afterRest.player.hp = 30;
    const cdBlocked = step(afterRest, { type: 'REST_AT_INN', duration: 'nap' }, reg);
    expect(cdBlocked.accepted).toBe(false);
    expect(cdBlocked.rejectReason).toContain('180');

    // After 180s elapsed, rest unlocks cleanly!
    advanceVirtualTime(afterRest, 180, { consumeSurvival: false, advanceAge: false }, reg);
    const restUnlocked = step(afterRest, { type: 'REST_AT_INN', duration: 'nap' }, reg);
    expect(restUnlocked.accepted).toBe(true);
  });

  it('AUD-07 bed spot: restores outer hp/fp ONLY without curing internal injury and rejects full outer/fp cleanly', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 4051 },
      reg,
    );
    s = step(s, { type: 'TELEPORT', targetNodeId: 'node_secret' }, reg).nextState; // rest_spot: 'bed'
    s.player.maxhp = 80; // internal injury (fullHp=100)
    s.player.hp = 50;
    s.player.maxfp = 40;
    s.player.fp = 10;

    const bedRest = step(s, { type: 'REST_AT_INN', duration: 'nap' }, reg);
    expect(bedRest.accepted).toBe(true);
    expect(bedRest.nextState.player.hp).toBe(80);
    expect(bedRest.nextState.player.maxhp).toBe(80); // bed does NOT cure internal injury
    expect(bedRest.nextState.player.fp).toBe(40);

    // When outer hp & fp are full (even with internal injury), bed rest rejects with clear guidance!
    advanceVirtualTime(bedRest.nextState, 200, { consumeSurvival: false, advanceAge: false }, reg);
    const bedReject = step(bedRest.nextState, { type: 'REST_AT_INN', duration: 'nap' }, reg);
    expect(bedReject.accepted).toBe(false);
    expect(bedReject.rejectReason).toContain('卧榻小憩无法治愈内伤');
  });
});

describe('v0.1.1 AUD-03, AUD-06, AUD-14 & AUD-15: Batch Log Cap, Hunger Guard, Deterministic Offline Lock & Item Guards', () => {
  it('AUD-03 & AUD-15: uses breakthrough charge prose, writes only 1 recentLog per batch, and applies 20% hunger stop ONLY to until_stop', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 5050 },
      reg,
    );
    s.player.exp = 10_000;
    s.player.skills['skill_basic_force'] = { level: 40, progress: 0 };
    s.player.skills['skill_inner_qi'] = { level: 30, progress: 0 };
    s.player.equippedSkills.force = 'skill_inner_qi';
    s.player.maxfp = 60;
    s.player.fp = 60;

    // 1) Non-breakthrough overcharge prose explicitly says 蓄力冲关 / 破境需
    const singleMed = step(s, { type: 'MEDITATE_FP' }, reg);
    expect(singleMed.accepted).toBe(true);
    const medText = singleMed.textBlocks[0]?.spans.map((sp) => sp.text).join('') ?? '';
    expect(medText).toContain('蓄力冲关');
    expect(medText).toContain('破境需 120');

    // 2) Batch meditation writes EXACTLY 1 summary entry to recentLogs (NOT 10!)
    const logsBefore = s.recentLogs.length;
    const batchMed = stepBatch(
      s,
      { kind: 'meditate_fp', granularity: 'until_stop', maxSteps: 10 },
      { stopOnEncounter: true, stopOnBreakthrough: false, minHungerRatio: 0.2, minThirstRatio: 0.2 },
      reg,
    );
    expect(batchMed.executedSteps).toBe(10);
    expect(batchMed.nextState.recentLogs.length).toBe(logsBefore + 1);

    // 3) AUD-15: at 15% food (> 0, < 20%), 'single' and 'one_step' SUCCEED while 'until_stop' STOPS!
    const lowFoodState = structuredClone(s);
    lowFoodState.player.food = 50; // maxFood = 375 -> 13.3% (< 20%)
    const singleAtLowFood = stepBatch(
      lowFoodState,
      { kind: 'meditate_fp', granularity: 'single', maxSteps: 1 },
      { stopOnEncounter: true, stopOnBreakthrough: false, minHungerRatio: 0.2, minThirstRatio: 0.2 },
      reg,
    );
    expect(singleAtLowFood.executedSteps).toBe(1);

    const oneStepAtLowFood = stepBatch(
      lowFoodState,
      { kind: 'meditate_fp', granularity: 'one_step', maxSteps: 20 },
      { stopOnEncounter: true, stopOnBreakthrough: true, minHungerRatio: 0.2, minThirstRatio: 0.2 },
      reg,
    );
    expect(oneStepAtLowFood.executedSteps).toBeGreaterThanOrEqual(1);
    expect(oneStepAtLowFood.stoppedBy).toBe('breakthrough');

    const untilStopAtLowFood = stepBatch(
      lowFoodState,
      { kind: 'meditate_fp', granularity: 'until_stop', maxSteps: 20 },
      { stopOnEncounter: true, stopOnBreakthrough: false, minHungerRatio: 0.2, minThirstRatio: 0.2 },
      reg,
    );
    expect(untilStopAtLowFood.executedSteps).toBe(0);
    expect(untilStopAtLowFood.stoppedBy).toBe('hunger_low');
  });

  it('AUD-06: enforces START_OFFLINE pre-qualification, deterministic offline lock, RESOLVE_OFFLINE <60s notice & v1 save compatibility', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 6060 },
      reg,
    );
    const t0 = 1_700_000_000_000;

    // 1) START_OFFLINE rejected without active sect force (even with basic_force learned!)
    s.player.skills['skill_basic_force'] = { level: 30, progress: 0 };
    s.player.equippedSkills.force = 'skill_basic_force';
    expect(
      step(s, { type: 'START_OFFLINE', kind: 'meditate_fp', startedAtUnixMs: t0 }, reg).accepted,
    ).toBe(false);

    // 2) Equip sect force -> START_OFFLINE accepted!
    s.player.exp = 10_000;
    s.player.skills['skill_inner_qi'] = { level: 20, progress: 0 };
    s.player.equippedSkills.force = 'skill_inner_qi';
    const started = step(s, { type: 'START_OFFLINE', kind: 'meditate_fp', startedAtUnixMs: t0 }, reg);
    expect(started.accepted).toBe(true);
    s = started.nextState;

    // 3) Re-entry START_OFFLINE & ALL mutating commands are rejected while locked!
    expect(step(s, { type: 'START_OFFLINE', kind: 'meditate_fp', startedAtUnixMs: t0 + 1000 }, reg).accepted).toBe(false);
    expect(step(s, { type: 'MOVE', targetNodeId: 'node_east' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'TALK_NPC', npcId: 'npc_mentor' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'MEDITATE_FP' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'USE_ITEM', itemId: 'item_mantou' }, reg).accepted).toBe(false);
    expect(
      stepBatch(
        s,
        { kind: 'meditate_fp', granularity: 'single', maxSteps: 1 },
        { stopOnEncounter: true, stopOnBreakthrough: false },
        reg,
      ).stoppedBy,
    ).toBe('rejected');

    // Read-only commands remain allowed while offline!
    expect(step(s, { type: 'LOOK' }, reg).accepted).toBe(true);
    expect(step(s, { type: 'SHOW_MAP', scope: 'region' }, reg).accepted).toBe(true);

    // 4) RESOLVE_OFFLINE < 60s clears lock and explains clearly
    const shortRes = step(s, { type: 'RESOLVE_OFFLINE', nowUnixMs: t0 + 30_000 }, reg);
    expect(shortRes.accepted).toBe(true);
    expect(shortRes.nextState.offlineSession).toBeNull();
    const shortText = shortRes.textBlocks[0]?.spans.map((sp) => sp.text).join('') ?? '';
    expect(shortText).toContain('未满 1 分钟');
    expect(shortText).toContain('30 秒');

    // 5) Mid-charge offline meditation reports 蓄力冲关 X / 破境需 Y (not raw 37/25!)
    const sMid = structuredClone(shortRes.nextState);
    sMid.player.maxfp = 25;
    sMid.player.fp = 25;
    const sMidOff = step(sMid, { type: 'START_OFFLINE', kind: 'meditate_fp', startedAtUnixMs: t0 }, reg).nextState;
    const midRes = resolveOfflineSession(sMidOff, t0 + 60_000, reg);
    expect(midRes.summaryText).toContain('蓄力冲关');
    expect(midRes.summaryText).toContain('破境需 50');

    // 6) v1 save compatibility with and without restCooldownUntilSec
    const withCd = structuredClone(shortRes.nextState);
    withCd.restCooldownUntilSec = 480;
    const envJson = serializeSaveEnvelope(withCd, {
      slotId: 'slot_cd',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-29T00:00:00Z',
    });
    const loaded = deserializeSaveEnvelope(envJson);
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.envelope.state.restCooldownUntilSec).toBe(480);
    }
    const wxm = encodeSaveCode(withCd, {
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-29T00:00:00Z',
    });
    expect(decodeSaveCode(wxm).ok).toBe(true);

    // Negative restCooldownUntilSec rejected cleanly
    const badState = structuredClone(withCd);
    badState.restCooldownUntilSec = -5;
    const badJson = serializeSaveEnvelope(badState, {
      slotId: 'slot_bad',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-29T00:00:00Z',
    });
    expect(deserializeSaveEnvelope(badJson).ok).toBe(false);
  });

  it('AUD-14: rejects full-state consumables without deducting inventory and reports exact after-before deltas', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 7070 },
      reg,
    );
    giveItemInPlace(s, 'item_heal_pill', 2, reg);
    s.player.food = 375; // full
    s.player.water = 360; // full

    // Full food, water, hp/maxhp -> all rejected & zero inventory loss!
    const bunBefore = s.inventory.find((e) => e.itemId === 'item_mantou')?.quantity;
    expect(step(s, { type: 'USE_ITEM', itemId: 'item_mantou' }, reg).accepted).toBe(false);
    expect(s.inventory.find((e) => e.itemId === 'item_mantou')?.quantity).toBe(bunBefore);

    expect(step(s, { type: 'USE_ITEM', itemId: 'item_water_gourd' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'USE_ITEM', itemId: 'item_heal_pill' }, reg).accepted).toBe(false);

    // Partial injury (maxhp missing 10, hp missing 15) -> reports exact actual +10 / +15 (NOT theoretical +30)!
    s.player.maxhp = 90;
    s.player.hp = 85;
    const used = step(s, { type: 'USE_ITEM', itemId: 'item_heal_pill' }, reg);
    expect(used.accepted).toBe(true);
    const text = used.textBlocks[0]?.spans.map((sp) => sp.text).join('') ?? '';
    expect(text).toContain('内伤上限 +10');
    expect(text).toContain('气血 +15');
  });

  it('V11-W1-D-01 & V11-W1-D-02: cap-full refill finishes one_step cleanly, mid-batch stop keeps summary, dialogue blocks offline & maxfp>fullFp message is clear', () => {
    const anping = loadAnpingDemoRegistry();
    const sCap = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 8080 },
      anping,
    );
    sCap.player.skills['basic_force'] = { level: 10, progress: 0 };
    sCap.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    sCap.player.equippedSkills.force = 'skill_guiyuan_force';
    // fullFp = 100; already at maxfp = 100, drained fp = 10 after combat
    sCap.player.maxfp = 100;
    sCap.player.fp = 10;

    // 1) V11-W1-D-01a: one_step refills 10 -> 100/100 and ends gracefully (emphasis summary, NOT bottleneck warning!)
    const refillRes = stepBatch(
      sCap,
      { kind: 'meditate_fp', granularity: 'one_step', maxSteps: 40 },
      { stopOnEncounter: true, stopOnBreakthrough: true },
      anping,
    );
    expect(refillRes.nextState.player.fp).toBe(100);
    expect(refillRes.stoppedBy).toBe('breakthrough');
    const lastRefillBlock = refillRes.textBlocks[refillRes.textBlocks.length - 1];
    expect(lastRefillBlock?.spans[0]?.kind).toBe('emphasis');
    const refillText = lastRefillBlock?.spans.map((sp) => sp.text).join('') ?? '';
    expect(refillText).toContain('10 → 100/100');
    expect(refillText).not.toContain('瓶颈');

    // 2) V11-W1-D-01b: mid-batch interruption after executedSteps >= 1 preserves actual progress summary alongside stop reason
    const sStarve = structuredClone(sCap);
    sStarve.player.maxfp = 60;
    sStarve.player.fp = 60;
    sStarve.player.food = 1;
    sStarve.cultivationClockRemSec = 55;
    const starveRes = stepBatch(
      sStarve,
      { kind: 'meditate_fp', granularity: 'one_step', maxSteps: 40 },
      { stopOnEncounter: true, stopOnBreakthrough: true },
      anping,
    );
    expect(starveRes.executedSteps).toBeGreaterThanOrEqual(1);
    expect(starveRes.stoppedBy).toBe('bottleneck');
    const lastStarveBlock = starveRes.textBlocks[starveRes.textBlocks.length - 1];
    const starveText = lastStarveBlock?.spans.map((sp) => sp.text).join('') ?? '';
    expect(starveText).toContain('打坐');
    expect(starveText).toContain('随后中断');

    // 3) V11-W1-D-02a: START_OFFLINE rejected while activeDialogue !== null
    const talking = step(sCap, { type: 'TALK_NPC', npcId: 'npc_wu_instructor' }, anping).nextState;
    expect(talking.activeDialogue).not.toBeNull();
    const offInDlg = step(
      talking,
      { type: 'START_OFFLINE', kind: 'meditate_fp', startedAtUnixMs: 1_700_000_000_000 },
      anping,
    );
    expect(offInDlg.accepted).toBe(false);
    expect(offInDlg.rejectReason).toContain('交谈进行中');

    // 4) V11-W1-D-02b: maxfp > derived.fullFp (after AUD-11 switching to lower force) uses clear phrasing instead of "(240/100)"
    const sOverCap = structuredClone(sCap);
    sOverCap.player.maxfp = 240;
    sOverCap.player.fp = 240;
    const medOver = step(sOverCap, { type: 'MEDITATE_FP' }, anping);
    expect(medOver.accepted).toBe(false);
    expect(medOver.rejectReason).toContain('当前所配心法极限为 100');
    expect(medOver.rejectReason).not.toContain('240/100');

    const previewOver = selectRestMenuPreview(sOverCap, anping);
    expect(previewOver.meditate.enabled).toBe(false);
    expect(previewOver.meditate.disabledReason).toContain('当前所配心法极限为 100');
    expect(previewOver.offline.canMeditateFp).toBe(false);
    expect(previewOver.offline.disabledReason).toContain('当前所配心法极限为 100');
  });

  it('V11-W1-E-01 & V11-W1-E-02: guards clampInt(NaN), rejects NaN offline timestamps & malformed runtime sub-objects in saves, and dual-compacts >=10000 enemy HP', () => {
    const reg = createMockRegistry();

    // 1) clampInt(NaN / Infinity / -Infinity) never leaks NaN
    expect(clampInt(Number.NaN, 0, 100)).toBe(0);
    expect(clampInt(Number.POSITIVE_INFINITY, 5, 100)).toBe(5);
    expect(clampInt(Number.NEGATIVE_INFINITY, 5, 100)).toBe(5);

    // 2) START_OFFLINE & RESOLVE_OFFLINE reject non-finite or negative timestamps
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 9091 },
      reg,
    );
    s.player.exp = 10_000;
    s.player.skills['skill_basic_force'] = { level: 30, progress: 0 };
    s.player.skills['skill_inner_qi'] = { level: 20, progress: 0 };
    s.player.equippedSkills.force = 'skill_inner_qi';

    expect(
      step(s, { type: 'START_OFFLINE', kind: 'meditate_fp', startedAtUnixMs: Number.NaN }, reg).accepted,
    ).toBe(false);
    expect(
      step(s, { type: 'START_OFFLINE', kind: 'meditate_fp', startedAtUnixMs: -100 }, reg).accepted,
    ).toBe(false);

    const validOff = step(
      s,
      { type: 'START_OFFLINE', kind: 'meditate_fp', startedAtUnixMs: 1_700_000_000_000 },
      reg,
    ).nextState;
    expect(
      step(validOff, { type: 'RESOLVE_OFFLINE', nowUnixMs: Number.NaN }, reg).accepted,
    ).toBe(false);
    expect(
      step(validOff, { type: 'RESOLVE_OFFLINE', nowUnixMs: Number.POSITIVE_INFINITY }, reg).accepted,
    ).toBe(false);
    // Direct resolveOfflineSession call with NaN also stays safe (0 gain, rollbackDetected=true, no "NaN" text)
    const directNan = resolveOfflineSession(validOff, Number.NaN, reg);
    expect(directNan.rollbackDetected).toBe(true);
    expect(directNan.gainedSteps).toBe(0);
    expect(directNan.summaryText).not.toContain('NaN');

    // 3) save.ts rejects malformed non-null offlineSession / activeDialogue / activeCombat
    const wrapSigned = (mutatedState: unknown) =>
      serializeSaveEnvelope(mutatedState as typeof s, {
        slotId: 'slot_malformed',
        contentHash: reg.contentHash,
        savedAtIso: '2026-12-29T01:00:00Z',
      });

    const badOffline = structuredClone(s) as unknown as Record<string, unknown>;
    badOffline['offlineSession'] = { kind: 'meditate_fp', startedAtUnixMs: 'not_a_number' };
    expect(deserializeSaveEnvelope(wrapSigned(badOffline)).ok).toBe(false);

    const badOfflinePractice = structuredClone(s) as unknown as Record<string, unknown>;
    badOfflinePractice['offlineSession'] = { kind: 'practice', startedAtUnixMs: 1_700_000_000_000 };
    expect(deserializeSaveEnvelope(wrapSigned(badOfflinePractice)).ok).toBe(false);

    const badDialogue = structuredClone(s) as unknown as Record<string, unknown>;
    badDialogue['activeDialogue'] = { dialogueId: '', npcId: 'npc_mentor', nodeId: 'start', lineIndex: 0 };
    expect(deserializeSaveEnvelope(wrapSigned(badDialogue)).ok).toBe(false);

    const badCombat = structuredClone(s) as unknown as Record<string, unknown>;
    badCombat['activeCombat'] = {};
    expect(deserializeSaveEnvelope(wrapSigned(badCombat)).ok).toBe(false);

    // Valid non-null offlineSession / activeDialogue / activeCombat roundtrip cleanly
    expect(deserializeSaveEnvelope(wrapSigned(validOff)).ok).toBe(true);
    const inDlg = step(s, { type: 'TALK_NPC', npcId: 'npc_mentor' }, reg).nextState;
    expect(deserializeSaveEnvelope(wrapSigned(inDlg)).ok).toBe(true);
    const inCombat = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg).nextState;
    expect(deserializeSaveEnvelope(wrapSigned(inCombat)).ok).toBe(true);

    // 4) V11-W1-E-02: enemy >= 10000 HP preserves cur/max denominator in combatHeader
    if (inCombat.activeCombat) {
      inCombat.activeCombat.enemyHp = 12300;
      inCombat.activeCombat.enemyMaxHp = 15800;
      inCombat.activeCombat.enemyFullHp = 16000;
    }
    const combatStatus = selectStatusHeader(inCombat, reg);
    expect(combatStatus.combatHeader?.enemyLine).toContain('血1.2万/1.5万');
  });
});
