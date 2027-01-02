import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
} from '@wuxia/content-schema';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { describe, expect, it } from 'vitest';
import { stepBatch } from '../src/batch.js';
import { advanceVirtualTime, computeIdleTick } from '../src/clock.js';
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
  return createContentRegistry(assertValidContentBundle(bundle, { strictPureWuxiaGates: false }));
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
    expect(playerTurnBlock?.actorSide).toBe('player');
    expect(flatText).toContain('你 · 清风剑诀');
    expect(
      playerTurnBlock?.spans.some((sp) => sp.kind === 'accent' && sp.text.includes('「清风三连刺」')),
    ).toBe(true);
    expect(flatText).not.toContain('└');
    expect(flatText).not.toContain('(-');
    expect(multi.nextState.player.fp).toBeLessThan(s.player.fp);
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
    // 3) U1 Multi-hit all-parry regression: 0 direct hits -> NEVER triggers target_stun_rounds, emits 招架卸力 with real damage & no empty ()
    let verifiedMultiAllParry = false;
    for (let seed = 1; seed <= 200 && !verifiedMultiAllParry; seed += 1) {
      let sm = createNewGame(
        { name: '陆沉', gender: 0, innate: { str: 20, agi: 18, int: 20, bon: 22 }, seed },
        reg,
      );
      sm.player.exp = 1000;
      sm.player.skills['skill_basic_sword'] = { level: 12, progress: 0 };
      sm.player.skills['skill_wind_sword'] = { level: 10, progress: 0 };
      sm.player.skills['skill_basic_force'] = { level: 40, progress: 0 };
      sm.player.skills['skill_inner_qi'] = { level: 20, progress: 0 };
      sm.player.equippedSkills.weapon = 'skill_wind_sword';
      sm.player.equippedSkills.force = 'skill_inner_qi';
      sm.player.maxfp = 200;
      sm.player.fp = 200;
      sm.player.fullHp = 150;
      sm.player.maxhp = 150;
      sm.player.hp = 150;
      giveItemInPlace(sm, 'item_iron_sword', 1, reg);
      sm = step(sm, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
      sm = step(sm, { type: 'TELEPORT', targetNodeId: 'node_boss_lair' }, reg).nextState;
      sm = step(sm, { type: 'START_COMBAT', npcId: 'npc_boss', mode: 'duel' }, reg).nextState;
      if (!sm.activeCombat) continue;
      sm.player.hp = 150;
      const res = step(sm, { type: 'COMBAT_SPECIAL', activeId: 'move_triple_slash' }, reg);
      if (!res.accepted) continue;
      const playerTurns = res.events.filter((e) => e.type === 'COMBAT_TURN' && e.actor === 'player');
      const hasDirectHit = playerTurns.some(
        (e) => e.type === 'COMBAT_TURN' && (e.outcome === 'hit' || e.outcome === 'special'),
      );
      const parryTurns = playerTurns.filter((e) => e.type === 'COMBAT_TURN' && e.outcome === 'parry');
      if (!hasDirectHit && parryTurns.length > 0) {
        const enemyStunned = res.events.some(
          (e) => e.type === 'COMBAT_TURN' && e.actor === 'enemy' && e.outcome === 'stunned',
        );
        expect(enemyStunned).toBe(false);
        const multiBlk = res.textBlocks.find(
          (b) => b.kind === 'combat_turn' && b.spans.some((sp) => sp.text.includes('清风三连刺')),
        );
        const text = multiBlk?.spans.map((sp) => sp.text).join('') ?? '';
        expect(text).toContain('招架卸力');
        expect(text).not.toContain('（）');
        expect(text).not.toContain('()');
        verifiedMultiAllParry = true;
      }
    }
    expect(verifiedMultiAllParry).toBe(true);
  });

  it('AUD-13: blocks COMBAT_FLEE and balanced COMBAT_INHALE while playerStunRounds > 0 in duel, allows spar withdraw while stunned, and backfills frameSnapshot stun tags', () => {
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
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'duel' }, reg).nextState;

    // Cast move_swift_thrust (cooldown_rounds: 2, self_stun_rounds: 1, target_stun_rounds: 1)
    const sp = step(s, { type: 'COMBAT_SPECIAL', activeId: 'move_swift_thrust' }, reg);
    expect(sp.accepted).toBe(true);
    const spBlock = sp.textBlocks.find(
      (b) => b.kind === 'combat_turn' && b.spans.some((t) => t.text.includes('疾风连刺')),
    );
    expect(spBlock?.frameSnapshot?.activeStatusLabels.some((l) => l.includes('自身自滞'))).toBe(true);

    s = sp.nextState;
    expect(s.activeCombat).not.toBeNull();
    expect(s.activeCombat?.playerStunRounds).toBe(1);
    expect(s.activeCombat?.playerCooldowns['move_swift_thrust']).toBe(2);

    // Lower HP so inhale would otherwise be eligible
    s.player.hp = Math.max(1, s.player.maxhp - 20);

    // Deck marks both flee & balanced inhale disabled due to stun
    const deck = selectCombatTextDeck(s, reg);
    expect(deck?.fleeAction.enabled).toBe(false);
    expect(deck?.fleeAction.disabledReason).toBe('定身中');
    expect(deck?.inhaleAction.enabled).toBe(false);
    expect(deck?.inhaleAction.disabledReason).toBe('定身中');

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
    expect(bedReject.rejectReason).toContain('床榻小憩无法治愈内伤');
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
    s.player.fullHp = 115;
    s.player.maxhp = 115;
    s.player.hp = 115;

    // 1) Non-breakthrough overcharge prose uses plain Chinese 打坐聚气 / 满后上限 +1
    const singleMed = step(s, { type: 'MEDITATE_FP' }, reg);
    expect(singleMed.accepted).toBe(true);
    const medText = singleMed.textBlocks[0]?.spans.map((sp) => sp.text).join('') ?? '';
    expect(medText).toContain('打坐聚气');
    expect(medText).toContain('/120');
    expect(medText).toContain('满后上限 +1');

    // 2) Batch meditation writes EXACTLY 1 summary entry to recentLogs (NOT 10!) & respects maxSteps=10
    const logsBefore = s.recentLogs.length;
    const batchMed = stepBatch(
      s,
      { kind: 'meditate_fp', granularity: 'until_stop', maxSteps: 10 },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      reg,
    );
    expect(batchMed.executedSteps).toBe(10);
    expect(batchMed.nextState.recentLogs.length).toBe(logsBefore + 1);

    // 3) Zero-potential non-deadlock guarantee: safe-zone breakthrough & wild refill both work at potential === 0!
    const sZeroPot = structuredClone(s);
    sZeroPot.player.potential = 0;
    sZeroPot.player.food = 0;
    sZeroPot.player.water = 0;
    const breakAtZero = stepBatch(
      sZeroPot,
      { kind: 'meditate_fp', granularity: 'one_step', maxSteps: 20 },
      { stopOnEncounter: true, stopOnBreakthrough: true },
      reg,
    );
    expect(breakAtZero.executedSteps).toBeGreaterThanOrEqual(1);
    expect(breakAtZero.stoppedBy).toBe('breakthrough');
    expect(breakAtZero.nextState.player.maxfp).toBe(61);

    const sWildRefill = step(sZeroPot, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
    sWildRefill.player.fp = 10;
    const wildRefill = step(sWildRefill, { type: 'MEDITATE_FP', mode: 'refill' }, reg);
    expect(wildRefill.accepted).toBe(true);
    expect(wildRefill.nextState.player.fp).toBe(60);
  });

  it('U5 & v1 save compatibility: RESOLVE_IDLE clears legacy offlineSession idempotently and validates restCooldownUntilSec', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 6060 },
      reg,
    );
    s.offlineSession = { kind: 'meditate_fp', startedAtUnixMs: 1_700_000_000_000 };

    // Legacy offlineSession no longer locks normal gameplay commands
    expect(step(s, { type: 'LOOK' }, reg).accepted).toBe(true);
    expect(step(s, { type: 'MOVE', targetNodeId: 'node_east' }, reg).accepted).toBe(true);

    // RESOLVE_IDLE clears offlineSession to null and awards idle resources
    const settled = step(s, { type: 'RESOLVE_IDLE', elapsedSec: 3600 }, reg);
    expect(settled.accepted).toBe(true);
    expect(settled.nextState.offlineSession).toBeNull();
    expect(settled.nextState.player.potential).toBeGreaterThan(s.player.potential);

    // v1 save compatibility with and without restCooldownUntilSec
    const withCd = structuredClone(settled.nextState);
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

  it('AUD-14 & U2: rejects full-state consumables, caps positive add_stat fp at Math.max(fp, maxfp), and gives dedicated maxfp===0 clear-water hint', () => {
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
    expect(text).toContain('内伤平复 +10');
    expect(text).toContain('气血 +15');

    // U2 Anping real item_clear_water (+35 fp) & item_steamed_bun (+45 hp):
    const anping = loadAnpingDemoRegistry();
    const sa = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 7071 },
      anping,
    );
    giveItemInPlace(sa, 'item_clear_water', 3, anping);
    giveItemInPlace(sa, 'item_steamed_bun', 2, anping);

    // 1) maxfp === 0 -> dedicated AUD-14 hint (does NOT consume item!)
    const waterAtZero = step(sa, { type: 'USE_ITEM', itemId: 'item_clear_water' }, anping);
    expect(waterAtZero.accepted).toBe(false);
    expect(waterAtZero.rejectReason).toContain('内力上限为 0');
    expect(sa.inventory.find((e) => e.itemId === 'item_clear_water')?.quantity).toBe(3);

    // 2) Positive add_stat: fp caps strictly at maxfp (never breaks into 2*maxfp overcharge zone!)
    sa.player.maxfp = 50;
    sa.player.fp = 40;
    const waterRefill = step(sa, { type: 'USE_ITEM', itemId: 'item_clear_water' }, anping);
    expect(waterRefill.accepted).toBe(true);
    expect(waterRefill.nextState.player.fp).toBe(50); // capped at maxfp, NOT 75!

    // 3) Already full fp (or mid-breakthrough fp > maxfp) -> rejected without wasting water or losing overcharge!
    expect(step(waterRefill.nextState, { type: 'USE_ITEM', itemId: 'item_clear_water' }, anping).accepted).toBe(false);
    const saOver = structuredClone(waterRefill.nextState);
    saOver.player.fp = 80; // mid-breakthrough overcharge > maxfp (50)
    const waterOver = step(saOver, { type: 'USE_ITEM', itemId: 'item_clear_water' }, anping);
    expect(waterOver.accepted).toBe(false);
    expect(waterOver.nextState.player.fp).toBe(80);

    // 4) item_steamed_bun restores outer hp (+45) out of combat!
    sa.player.hp = 40;
    const bunRes = step(sa, { type: 'USE_ITEM', itemId: 'item_steamed_bun' }, anping);
    expect(bunRes.accepted).toBe(true);
    expect(bunRes.nextState.player.hp).toBe(85);
  });

  it('V11-W1-D-01 & V11-W1-D-02: cap-full refill finishes one_step cleanly, mid-batch stop keeps summary & maxfp>fullFp message is clear', () => {
    const anping = loadAnpingDemoRegistry();
    const sCap = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 8080 },
      anping,
    );
    sCap.player.skills['basic_force'] = { level: 10, progress: 0 };
    sCap.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    sCap.player.equippedSkills.force = 'skill_guiyuan_force';
    // fullFp = 100; already at maxfp = 100, drained fp = 10 after combat (uninjured: fullHp = 125)
    sCap.player.maxfp = 100;
    sCap.player.fp = 10;
    sCap.player.fullHp = 125;
    sCap.player.maxhp = 125;
    sCap.player.hp = 125;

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
    const sShortPot = structuredClone(sCap);
    sShortPot.player.exp = 1000;
    sShortPot.player.potential = 2;
    const potStopRes = stepBatch(
      sShortPot,
      { kind: 'learn', granularity: 'until_stop', maxSteps: 20, npcId: 'npc_wu_instructor', skillId: 'basic_sword' },
      { stopOnEncounter: true, stopOnBreakthrough: false },
      anping,
    );
    expect(potStopRes.executedSteps).toBe(2);
    expect(potStopRes.stoppedBy).toBe('bottleneck');
    const lastPotBlock = potStopRes.textBlocks[potStopRes.textBlocks.length - 1];
    const potText = lastPotBlock?.spans.map((sp) => sp.text).join('') ?? '';
    expect(potText).toContain('学武');
    expect(potText).toContain('潜能不足');
    expect(potText).not.toContain('随后中断');

    // 3) V11-W1-D-02b: maxfp > derived.fullFp (after AUD-11 switching to lower force) uses clear phrasing instead of "(240/100)"
    const sOverCap = structuredClone(sCap);
    sOverCap.player.maxfp = 240;
    sOverCap.player.fp = 240;
    sOverCap.player.fullHp = 160;
    sOverCap.player.maxhp = 160;
    sOverCap.player.hp = 160;
    const medOver = step(sOverCap, { type: 'MEDITATE_FP' }, anping);
    expect(medOver.accepted).toBe(false);
    expect(medOver.rejectReason).toContain('当前所配内功极限为 100');
    expect(medOver.rejectReason).not.toContain('240/100');

    const previewOver = selectRestMenuPreview(sOverCap, anping);
    expect(previewOver.meditate.enabled).toBe(false);
    expect(previewOver.meditate.disabledReason).toContain('当前所配内功极限为 100');
    expect(previewOver.autoRecover.enabled).toBe(false);
    expect(previewOver.idleRates.potPerHour).toBeGreaterThan(0);
  });

  it('V11-W1-E-01 & V11-W1-E-02: guards clampInt(NaN), rejects NaN/negative RESOLVE_IDLE elapsedSec & malformed runtime sub-objects in saves, and dual-compacts >=10000 enemy HP', () => {
    const reg = createMockRegistry();

    // 1) clampInt(NaN / Infinity / -Infinity) never leaks NaN
    expect(clampInt(Number.NaN, 0, 100)).toBe(0);
    expect(clampInt(Number.POSITIVE_INFINITY, 5, 100)).toBe(5);
    expect(clampInt(Number.NEGATIVE_INFINITY, 5, 100)).toBe(5);

    // 2) RESOLVE_IDLE rejects non-finite or negative elapsedSec & computeIdleTick stays NaN-safe
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 9091 },
      reg,
    );
    s.player.exp = 10_000;
    s.player.skills['skill_basic_force'] = { level: 30, progress: 0 };
    s.player.skills['skill_inner_qi'] = { level: 20, progress: 0 };
    s.player.equippedSkills.force = 'skill_inner_qi';

    expect(step(s, { type: 'RESOLVE_IDLE', elapsedSec: Number.NaN }, reg).accepted).toBe(false);
    expect(step(s, { type: 'RESOLVE_IDLE', elapsedSec: Number.POSITIVE_INFINITY }, reg).accepted).toBe(false);
    expect(step(s, { type: 'RESOLVE_IDLE', elapsedSec: -100 }, reg).accepted).toBe(false);

    const directNan = computeIdleTick(s, reg, Number.NaN, [Number.NaN, -5, 99999]);
    expect(directNan.deltaPot).toBe(0);
    expect(directNan.nextCarry).toEqual([0, 0, 3599]);

    // 3) save.ts rejects malformed non-null offlineSession / activeDialogue / activeCombat / preSpar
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

    const inCombat = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg).nextState;
    const badPreSpar = structuredClone(inCombat) as unknown as { activeCombat: Record<string, unknown> };
    badPreSpar.activeCombat['preSpar'] = { hp: -1, maxhp: 100, fp: 0, mp: 0 };
    expect(deserializeSaveEnvelope(wrapSigned(badPreSpar)).ok).toBe(false);

    // Valid legacy offlineSession / activeDialogue / activeCombat (with preSpar) roundtrip cleanly
    const validLegacyOff = structuredClone(s);
    validLegacyOff.offlineSession = { kind: 'meditate_fp', startedAtUnixMs: 1_700_000_000_000 };
    expect(deserializeSaveEnvelope(wrapSigned(validLegacyOff)).ok).toBe(true);
    const inDlg = step(s, { type: 'TALK_NPC', npcId: 'npc_mentor' }, reg).nextState;
    expect(deserializeSaveEnvelope(wrapSigned(inDlg)).ok).toBe(true);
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
