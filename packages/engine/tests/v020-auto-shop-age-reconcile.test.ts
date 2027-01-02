import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
  type ContentRegistry,
} from '@wuxia/content-schema';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { describe, expect, it } from 'vitest';
import {
  ENGINE_VERSION,
  advanceVirtualTime,
  applyEffectsInPlace,
  chooseBestCombatDecision,
  cloneState,
  computeApparentAge,
  createNewGame,
  deserializeSaveEnvelope,
  evaluateCondition,
  explainConditions,
  formatAgeDisplayText,
  formatAgelessAuraTag,
  formatApparentAgeTierLabel,
  hasAnyEquippableSpecialSkill,
  parseTextCommand,
  reconcileStateWithRegistry,
  resolvePerceivedNpcRealm,
  selectBestLoadout,
  selectCharacterTextSheet,
  selectJournalTextList,
  selectNextStepHint,
  selectNpcTextSheet,
  selectRoomQuickSummary,
  serializeSaveEnvelope,
  sha256Hex,
  step,
  type GameEvent,
  type GameState,
} from '../src/index.js';
import { createMockBundle, createMockRegistry } from './fixtures.js';

function createConfiguredRegistry(mutator: (bundle: ContentBundle) => void): ContentRegistry {
  const bundle = createMockBundle();
  mutator(bundle);
  return createContentRegistry(assertValidContentBundle(bundle, { strictPureWuxiaGates: false }));
}

function makeTestState(seed: number, reg: ContentRegistry, name = '测试少侠'): GameState {
  return createNewGame(
    {
      name,
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed,
    },
    reg,
  );
}

describe('v0.2.0 SaveEnvelope v1 compatibility & 5-facet reconcileStateWithRegistry ([ENG-V020-04])', () => {
  it('loads legacy v0.1.2 SaveEnvelope without new optional fields and verifies SHA-256 before validation', () => {
    const reg = createMockRegistry();
    const state = makeTestState(20261229, reg, '旧档少侠');
    state.rumors.push({ id: 'rumor_old', text: '旧档传闻' });
    state.player.skills['skill_basic_sword'] = { level: 10, progress: 0 };

    // Strip all v0.2.0 optional fields to simulate an authentic v0.1.2 save
    const rawStateObj = JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
    delete rawStateObj['cooldowns'];
    const rawPlayer = rawStateObj['player'] as Record<string, unknown>;
    delete rawPlayer['ageProgressSec'];

    const envelopeJson = JSON.stringify({
      schema_version: 1,
      engine_version: '0.1.2',
      content_hash: reg.contentHash,
      slot_id: 'slot_legacy',
      saved_at: '2026-12-28T00:00:00Z',
      checksum_sha256: sha256Hex(JSON.stringify(rawStateObj)),
      state: rawStateObj,
      extensions: {},
    });

    const loaded = deserializeSaveEnvelope(envelopeJson);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.envelope.engine_version).toBe('0.1.2');
    expect(loaded.envelope.state.player.ageProgressSec).toBeUndefined();
    expect(loaded.envelope.state.cooldowns).toBeUndefined();

    // Tampered state MUST still fail SHA-256 check
    const tampered = envelopeJson.replace('旧档少侠', '篡改少侠');
    const bad = deserializeSaveEnvelope(tampered);
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.code).toBe('CHECKSUM_MISMATCH');
    }
    expect(ENGINE_VERSION).toBe('1.2.0');
  });

  it('reconciles all 5 facets cleanly including clearing activeDialogue when NPC moved out of current node', () => {
    const reg = createMockRegistry();
    const state = makeTestState(20261229, reg);

    // Construct a dirty save referencing moved/removed entities across all 5 facets
    const dirty = cloneState(state);
    delete dirty.player.ageProgressSec;
    dirty.currentNodeId = 'removed_node';
    dirty.homeNodeId = 'removed_home';
    dirty.previousNodeId = 'removed_prev';
    dirty.visitedNodeIds = ['node_hub', 'removed_node'];
    dirty.inspectedOnceIds = ['ins_sign', 'removed_inspect'];
    dirty.activeDialogue = {
      dialogueId: 'dlg_mentor',
      npcId: 'npc_mentor',
      nodeId: 'start',
      lineIndex: 0,
    };
    dirty.activeCombat = {
      enemyId: 'removed_enemy',
      mode: 'duel',
      turn: 'player',
      phase: 'active',
      round: 2,
      enemyHp: 30,
      enemyMaxHp: 30,
      enemyFullHp: 30,
      enemyFp: 0,
      enemyMaxFp: 0,
      enemyFpPlus: 0,
      playerStunRounds: 0,
      enemyStunRounds: 0,
      escapeFailCount: 0,
      usedItemThisRound: false,
      switchedSkillThisRound: false,
      playerCooldowns: { ghost_move: 2 },
    };
    dirty.offlineSession = { kind: 'practice', skillId: 'removed_skill', startedAtUnixMs: 1000 };
    dirty.player.skills['removed_skill'] = { level: 20, progress: 5 };
    dirty.player.skills['skill_basic_sword'] = { level: 10, progress: 0 };
    dirty.player.equippedSkills.weapon = 'removed_skill';
    dirty.player.equippedSkills.dodge = 'skill_basic_dodge'; // not learned!
    dirty.inventory.push({ itemId: 'removed_item', quantity: 1 });
    dirty.overflowStash.push({ itemId: 'removed_stash', quantity: 2 });
    dirty.keyCollectibles.push('removed_key');
    dirty.player.equippedGear.weapon = 'item_iron_sword'; // not in inventory!
    dirty.player.sectId = 'removed_sect';

    // Run against a registry where npc_mentor is valid, exists in node_east, NOT in starter node_hub
    const shiftedReg = createConfiguredRegistry((b) => {
      const hub = b.nodes.find((n) => n.id === 'node_hub');
      const east = b.nodes.find((n) => n.id === 'node_east');
      if (hub && east) {
        hub.npcs = [];
        east.npcs.push('npc_mentor');
      }
    });

    const beforeSnap = JSON.stringify(dirty);
    const healed = reconcileStateWithRegistry(dirty, shiftedReg);
    // Pure: original state untouched
    expect(JSON.stringify(dirty)).toBe(beforeSnap);

    // Facet 1: Nodes
    expect(healed.currentNodeId).toBe('node_hub');
    expect(healed.homeNodeId).toBe('node_hub');
    expect(healed.previousNodeId).toBeNull();
    expect(healed.visitedNodeIds).toEqual(['node_hub']);
    expect(healed.inspectedOnceIds).toEqual(['ins_sign']);
    expect(healed.player.ageProgressSec).toBe(0);

    // Facet 2: activeDialogue cleared because npc_mentor is NOT in node_hub.npcs!
    expect(healed.activeDialogue).toBeNull();

    // Facet 3 & 4: activeCombat & offlineSession cleared
    expect(healed.activeCombat).toBeNull();
    expect(healed.offlineSession).toBeNull();

    // Facet 5: skills, gear, inventory, stash, collectibles, sect
    expect(healed.player.skills['removed_skill']).toBeUndefined();
    expect(healed.player.skills['skill_basic_sword']?.level).toBe(10);
    expect(healed.player.equippedSkills.weapon).toBeNull();
    expect(healed.player.equippedSkills.dodge).toBeNull();
    expect(healed.inventory.some((i) => i.itemId === 'removed_item')).toBe(false);
    expect(healed.overflowStash).toEqual([]);
    expect(healed.keyCollectibles).toEqual([]);
    expect(healed.player.equippedGear.weapon).toBeNull();
    expect(healed.player.sectId).toBeNull();

    // Positive check: when npc_mentor IS present in node_hub.npcs, activeDialogue is preserved!
    const validDlgState = cloneState(state);
    validDlgState.activeDialogue = {
      dialogueId: 'dlg_mentor',
      npcId: 'npc_mentor',
      nodeId: 'start',
      lineIndex: 1,
    };
    const preserved = reconcileStateWithRegistry(validDlgState, reg);
    expect(preserved.activeDialogue).toEqual(validDlgState.activeDialogue);
  });
});

describe('v0.2.0 Auto-Loadout (AUTO_EQUIP_BEST) & Auto-Combat (COMBAT_AUTO_TURN) (#394 5 redlines)', () => {
  it('plans optimal 5-slot loadout, guards parry degradation, warns on weapon blind-spot, and gates UI button', () => {
    const reg = createMockRegistry();
    let state = makeTestState(101, reg);

    // Initially no skills -> button hidden
    expect(hasAnyEquippableSpecialSkill(state, reg)).toBe(false);
    state.player.skills['skill_basic_sword'] = { level: 30, progress: 0 };
    state.player.skills['skill_basic_unarmed'] = { level: 30, progress: 0 };
    state.player.skills['skill_basic_parry'] = { level: 30, progress: 0 };
    state.player.skills['skill_basic_force'] = { level: 30, progress: 0 };
    expect(hasAnyEquippableSpecialSkill(state, reg)).toBe(false);

    // Learn special skills (slots still empty) -> button visible!
    state.player.skills['skill_wind_sword'] = { level: 25, progress: 0 };
    state.player.skills['skill_palm_art'] = { level: 25, progress: 0 };
    state.player.skills['skill_inner_qi'] = { level: 25, progress: 0 };
    expect(hasAnyEquippableSpecialSkill(state, reg)).toBe(true);

    // Equip iron sword -> weapon=wind_sword, parry=wind_sword, unarmed=palm_art, force=inner_qi
    state.inventory.push({ itemId: 'item_iron_sword', quantity: 1 });
    state = step(state, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    state.player.equippedSkills = {
      unarmed: null,
      weapon: null,
      dodge: null,
      force: null,
      parry: null,
      magic: null,
    };

    const res1 = step(state, { type: 'AUTO_EQUIP_BEST' }, reg);
    expect(res1.accepted).toBe(true);
    expect(res1.nextState.player.equippedSkills.weapon).toBe('skill_wind_sword');
    expect(res1.nextState.player.equippedSkills.parry).toBe('skill_wind_sword');
    expect(res1.nextState.player.equippedSkills.unarmed).toBe('skill_palm_art');
    expect(res1.nextState.player.equippedSkills.force).toBe('skill_inner_qi');

    // Second call is idempotent
    const res2 = step(res1.nextState, { type: 'AUTO_EQUIP_BEST' }, reg);
    expect(res2.accepted).toBe(true);
    expect(res2.textBlocks[0]?.spans[0]?.text).toContain('无需调整');

    // Weapon blind-spot (#394 redline 4): hold blade with no blade special while knowing palm_art
    const bladeState = cloneState(res1.nextState);
    bladeState.inventory.push({ itemId: 'item_iron_blade', quantity: 1 });
    const armedBlade = step(bladeState, { type: 'EQUIP_ITEM', itemId: 'item_iron_blade' }, reg).nextState;
    const plan = selectBestLoadout(armedBlade, reg);
    expect(plan.slots.weapon).toBeNull();
    expect(plan.slots.parry).toBeNull(); // avoids mismatch degradation!
    expect(plan.slots.unarmed).toBe('skill_palm_art');
    expect(plan.weaponBlindSpotWarning).toContain('厚背钢刀');
    expect(plan.weaponBlindSpotWarning).toContain('卸下兵刃方可施展拳脚');

    const bladeAuto = step(armedBlade, { type: 'AUTO_EQUIP_BEST' }, reg);
    expect(bladeAuto.accepted).toBe(true);
    expect(bladeAuto.textBlocks[0]?.spans[0]?.text).toContain('卸下兵刃方可施展拳脚');
  });

  it('enforces #394 redline 1 & 2: temporary fpPlusOverride never pollutes player.fpPlus, preSpar restores fpPlus, and multi-hit respects fp_cost + hits * fpPlus', () => {
    const reg = createConfiguredRegistry((b) => {
      const sword = b.skills.find((s) => s.id === 'skill_wind_sword');
      if (sword) {
        sword.actives.push({
          id: 'move_triple_slash',
          name: '三叠清风',
          desc: '连续三剑直取要害。',
          kind: 'martial',
          consumes_turn: true,
          unlock_level: 10,
          fp_cost: 20,
          mp_cost: 0,
          cooldown_rounds: 2,
          hits: 3,
          hit_bonus: 40,
          damage_multiplier: 1.2,
          flat_damage_bonus: 10,
          self_stun_rounds: 0,
          cast_prose: '{attacker}剑花三叠，直袭{target}的{part}！',
        });
      }
    });

    let state = makeTestState(202, reg);
    state.currentNodeId = 'node_north';
    state.inventory.push({ itemId: 'item_iron_sword', quantity: 1 });
    state.player.skills['skill_basic_sword'] = { level: 40, progress: 0 };
    state.player.skills['skill_wind_sword'] = { level: 40, progress: 0 };
    state.player.skills['skill_basic_force'] = { level: 60, progress: 0 };
    state.player.skills['skill_inner_qi'] = { level: 60, progress: 0 };
    state.player.maxfp = 300;
    state.player.fp = 300;
    state.player.fpPlus = 0; // Player left fpPlus at 0!
    state = step(state, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    state = step(state, { type: 'AUTO_EQUIP_BEST' }, reg).nextState;

    // Start spar with bandit -> test preSpar.fpPlus snapshot & restore + zero fpPlus pollution
    const sparState = step(state, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'spar' }, reg).nextState;
    expect(sparState.activeCombat?.preSpar?.fpPlus).toBe(0);
    if (sparState.activeCombat) {
      sparState.activeCombat.enemyHp = 400;
      sparState.activeCombat.enemyMaxHp = 400;
      sparState.activeCombat.enemyFullHp = 400;
    }

    const decision = chooseBestCombatDecision(sparState, reg);
    expect(decision.kind === 'special' || decision.kind === 'attack').toBe(true);
    if (decision.kind === 'special' || decision.kind === 'attack') {
      expect(decision.fpPlusOverride).toBeGreaterThan(0);
    }

    const autoTurn = step(sparState, { type: 'COMBAT_AUTO_TURN' }, reg);
    expect(autoTurn.accepted).toBe(true);
    // Player's persistent fpPlus MUST remain 0, fp actually deducted, and no debug telemetry leaked!
    expect(autoTurn.nextState.player.fpPlus).toBe(0);
    expect(autoTurn.nextState.player.fp).toBeLessThan(sparState.player.fp);
    const prose = autoTurn.textBlocks.map((b) => b.spans.map((s) => s.text).join('')).join('\n');
    expect(prose).not.toContain('自动加力 +');

    // Verify preSpar restores manually modified fpPlus upon withdraw
    const modifiedFpPlus = step(autoTurn.nextState, { type: 'SET_FP_PLUS', value: 15 }, reg).nextState;
    expect(modifiedFpPlus.player.fpPlus).toBe(15);
    const fled = step(modifiedFpPlus, { type: 'COMBAT_FLEE' }, reg).nextState;
    expect(fled.activeCombat).toBeNull();
    expect(fled.player.fpPlus).toBe(0);

    // Multi-hit duel reserve test: 3-hit active (fp_cost=20), fp=90, maxfp=200
    const duelState = step(state, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'duel' }, reg).nextState;
    duelState.player.maxfp = 200;
    duelState.player.fp = 90;
    duelState.player.hp = duelState.player.maxhp;
    if (duelState.activeCombat) {
      duelState.activeCombat.enemyHp = 400;
      duelState.activeCombat.enemyMaxHp = 400;
      duelState.activeCombat.enemyFullHp = 400;
      duelState.activeCombat.playerCooldowns['move_swift_thrust'] = 2;
    }
    const duelDec = chooseBestCombatDecision(duelState, reg);
    expect(duelDec.kind).toBe('special');
    if (duelDec.kind === 'special') {
      expect(duelDec.activeId).toBe('move_triple_slash');
      // Verify fp_cost + 3 * fpPlusOverride leaves emergency reserve intact
      expect(20 + 3 * duelDec.fpPlusOverride).toBeLessThanOrEqual(duelState.player.fp);
    }
  });

  it('enforces #394 redline 3 & 5: zero-cheat enemy boundary, armed fpAdd<=0 guard, duel inhale & soft-pause without eating/fleeing/killing', () => {
    // Zero-cheat check: changing hidden enemy pdef/eva/enemyFpPlus cannot change chooseBestCombatDecision
    const regA = createMockRegistry();
    const regB = createConfiguredRegistry((b) => {
      const bandit = b.npcs.find((n) => n.id === 'npc_bandit');
      if (bandit) {
        bandit.combat_stats.pdef = 255;
        bandit.combat_stats.eva = 255;
        bandit.combat_stats.fp_plus = 80;
      }
    });

    const baseState = makeTestState(303, regA);
    baseState.currentNodeId = 'node_north';
    baseState.player.skills['skill_basic_force'] = { level: 30, progress: 0 };
    baseState.player.skills['skill_inner_qi'] = { level: 30, progress: 0 };
    baseState.player.skills['skill_basic_unarmed'] = { level: 30, progress: 0 };
    baseState.player.skills['skill_palm_art'] = { level: 30, progress: 0 };
    baseState.player.equippedSkills.force = 'skill_inner_qi';
    baseState.player.equippedSkills.unarmed = 'skill_palm_art';
    baseState.player.maxfp = 200;
    baseState.player.fp = 180;
    const combatA = step(baseState, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'duel' }, regA).nextState;
    const combatB = cloneState(combatA);
    if (combatB.activeCombat) {
      combatB.activeCombat.enemyFpPlus = 80;
    }
    expect(chooseBestCombatDecision(combatA, regA)).toEqual(chooseBestCombatDecision(combatB, regB));

    // Armed low-fpPlus guard: weapon_fp_divisor = 6, maxAllowedFpPlus = 4, fp = 10 -> fpAdd would be 0, MUST pick fpPlusOverride = 0!
    const lowFpArmed = makeTestState(304, regA);
    lowFpArmed.currentNodeId = 'node_north';
    lowFpArmed.inventory.push({ itemId: 'item_iron_sword', quantity: 1 });
    lowFpArmed.player.skills['skill_basic_sword'] = { level: 10, progress: 0 };
    lowFpArmed.player.skills['skill_basic_force'] = { level: 4, progress: 0 };
    lowFpArmed.player.skills['skill_inner_qi'] = { level: 6, progress: 0 }; // effLv = 8 -> maxAllowedFpPlus = 4 < 6
    lowFpArmed.player.equippedSkills.force = 'skill_inner_qi';
    lowFpArmed.player.maxfp = 50;
    lowFpArmed.player.fp = 10; // remainingFp < 20 -> floor(rem/20) === 0
    const armedReady = step(lowFpArmed, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, regA).nextState;
    const armedSpar = step(armedReady, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'spar' }, regA).nextState;
    const armedDec = chooseBestCombatDecision(armedSpar, regA);
    expect(armedDec).toEqual({ kind: 'attack', fpPlusOverride: 0 });

    // Redline 5: Spar NEVER inhales even at 20% HP
    const lowHpSpar = cloneState(combatA);
    if (lowHpSpar.activeCombat) {
      lowHpSpar.activeCombat.mode = 'spar';
    }
    lowHpSpar.player.hp = Math.floor(lowHpSpar.player.maxhp * 0.2);
    expect(chooseBestCombatDecision(lowHpSpar, regA).kind).not.toBe('inhale');

    // Duel < 45% HP with FP -> chooses inhale
    const midLowDuel = cloneState(combatA);
    midLowDuel.player.hp = Math.floor(midLowDuel.player.maxhp * 0.35);
    expect(chooseBestCombatDecision(midLowDuel, regA)).toEqual({ kind: 'inhale' });

    // Duel < 30% HP with NO FP (even holding 金创药!) -> mandatory soft-pause, NEVER eats medicine or flees!
    const criticalDuel = cloneState(combatA);
    criticalDuel.inventory.push({ itemId: 'item_heal_pill', quantity: 2 });
    criticalDuel.player.hp = Math.max(1, Math.floor(criticalDuel.player.maxhp * 0.2));
    criticalDuel.player.fp = 0;
    const pauseRes = step(criticalDuel, { type: 'COMBAT_AUTO_TURN' }, regA);
    expect(pauseRes.accepted).toBe(false);
    expect(pauseRes.rejectReason).toContain('暂停自动战斗');
    expect(pauseRes.nextState.activeCombat).not.toBeNull();
    expect(pauseRes.nextState.inventory.find((i) => i.itemId === 'item_heal_pill')?.quantity).toBe(2);

    // post_combat_choice -> mandatory soft-pause, NEVER auto-spares or auto-kills!
    const postChoice = cloneState(combatA);
    if (postChoice.activeCombat) {
      postChoice.activeCombat.phase = 'post_combat_choice';
      postChoice.activeCombat.enemyHp = 0;
    }
    const postPause = step(postChoice, { type: 'COMBAT_AUTO_TURN' }, regA);
    expect(postPause.accepted).toBe(false);
    expect(postPause.rejectReason).toContain('饶命或击杀');
    expect(postPause.nextState.activeCombat?.phase).toBe('post_combat_choice');
  });
});

describe('v0.2.0 Shop Buy (BUY_ITEM), 70% Pawn Sell (SELL_ITEM) & Parser Short Commands', () => {
  it('supports buying, 70% pawning, inventory cap guard, equipped/key_item rejection, and NpcTextVM.shop', () => {
    const reg = createConfiguredRegistry((b) => {
      const merchant = b.npcs.find((n) => n.id === 'npc_neutral_guard');
      if (merchant) {
        merchant.shop = {
          mode: 'both',
          stock: [
            { item_id: 'item_mantou' },
            { item_id: 'item_heal_pill', price: 40 },
          ],
        };
      }
      b.balance.character.max_inventory_slots = 4;
    });

    let state = makeTestState(404, reg);
    state = step(state, { type: 'MOVE', targetNodeId: 'node_east', dir: 'east' }, reg).nextState;
    state.inventory.push({ itemId: 'item_rock', quantity: 1 });
    state.keyCollectibles.push('item_key_token');

    const sheet = selectNpcTextSheet(state, 'npc_neutral_guard', reg);
    expect(sheet?.shop?.mode).toBe('both');
    expect(sheet?.shop?.buyItems).toHaveLength(2);
    expect(sheet?.shop?.buyItems[1]?.unitPrice).toBe(40);
    // Pawn list excludes equipped cloth tunic, includes mantou (floor(10*0.7)=7) and rock (floor(2*0.7)=1)
    expect(sheet?.shop?.pawnItems.some((i) => i.itemId === 'item_cloth_tunic')).toBe(false);
    expect(sheet?.shop?.pawnItems.find((i) => i.itemId === 'item_mantou')?.unitSellPrice).toBe(7);
    expect(sheet?.shop?.pawnItems.find((i) => i.itemId === 'item_rock')?.unitSellPrice).toBe(1);

    // Buy item_heal_pill rejected when bag is full (4/4 slots used) without spilling to overflowStash
    expect(state.inventory.length).toBe(4);
    const fullBagBuy = step(
      state,
      { type: 'BUY_ITEM', npcId: 'npc_neutral_guard', itemId: 'item_heal_pill', count: 1 },
      reg,
    );
    expect(fullBagBuy.accepted).toBe(false);
    expect(fullBagBuy.rejectReason).toContain('背包已满');
    expect(fullBagBuy.nextState.overflowStash).toEqual([]);

    // Buying stackable existing item_mantou fits into existing stack even at 4/4 slots!
    const buyMantou = step(
      state,
      { type: 'BUY_ITEM', npcId: 'npc_neutral_guard', itemId: 'item_mantou', count: 3 },
      reg,
    );
    expect(buyMantou.accepted).toBe(true);
    expect(buyMantou.nextState.player.gold).toBe(state.player.gold - 30);
    expect(buyMantou.nextState.inventory.find((i) => i.itemId === 'item_mantou')?.quantity).toBe(5);

    // Sell item_rock -> frees a slot & pays 1 gold
    const sellRock = step(
      buyMantou.nextState,
      { type: 'SELL_ITEM', npcId: 'npc_neutral_guard', itemId: 'item_rock', count: 1 },
      reg,
    );
    expect(sellRock.accepted).toBe(true);
    expect(sellRock.nextState.player.gold).toBe(buyMantou.nextState.player.gold + 1);
    expect(sellRock.nextState.inventory.some((i) => i.itemId === 'item_rock')).toBe(false);

    // Now buy item_heal_pill succeeds (3/4 -> 4/4)
    const buyPill = step(
      sellRock.nextState,
      { type: 'BUY_ITEM', npcId: 'npc_neutral_guard', itemId: 'item_heal_pill', count: 2 },
      reg,
    );
    expect(buyPill.accepted).toBe(true);
    expect(buyPill.nextState.player.gold).toBe(sellRock.nextState.player.gold - 80);

    // Reject selling equipped cloth tunic when only 1 copy is owned
    const sellEquipped = step(
      buyPill.nextState,
      { type: 'SELL_ITEM', npcId: 'npc_neutral_guard', itemId: 'item_cloth_tunic', count: 1 },
      reg,
    );
    expect(sellEquipped.accepted).toBe(false);
    expect(sellEquipped.rejectReason).toContain('卸下');

    // [V020-W1-D1-03] Owning 2 copies of equipped cloth tunic allows pawning the 1 spare copy while preserving equipped gear
    const spareState = cloneState(buyPill.nextState);
    spareState.inventory.push({ itemId: 'item_cloth_tunic', quantity: 1 });
    const spareSheet = selectNpcTextSheet(spareState, 'npc_neutral_guard', reg);
    expect(spareSheet?.shop?.pawnItems.find((i) => i.itemId === 'item_cloth_tunic')?.quantity).toBe(1);
    const sellTooMany = step(
      spareState,
      { type: 'SELL_ITEM', npcId: 'npc_neutral_guard', itemId: 'item_cloth_tunic', count: 2 },
      reg,
    );
    expect(sellTooMany.accepted).toBe(false);
    expect(sellTooMany.rejectReason).toContain('闲置');
    const sellSpare = step(
      spareState,
      { type: 'SELL_ITEM', npcId: 'npc_neutral_guard', itemId: 'item_cloth_tunic', count: 1 },
      reg,
    );
    expect(sellSpare.accepted).toBe(true);
    expect(sellSpare.nextState.player.equippedGear.clothes).toBe('item_cloth_tunic');
    expect(sellSpare.nextState.player.gold).toBe(spareState.player.gold + Math.floor(30 * 0.7));

    // Reject buying with insufficient gold
    const brokeState = cloneState(buyPill.nextState);
    brokeState.player.gold = 5;
    const tooPoor = step(
      brokeState,
      { type: 'BUY_ITEM', npcId: 'npc_neutral_guard', itemId: 'item_heal_pill', count: 1 },
      reg,
    );
    expect(tooPoor.accepted).toBe(false);
    expect(tooPoor.rejectReason).toContain('银两不足');

    // Parser coverage for v0.2.0 short commands
    expect(parseTextCommand('买 热肉包 2', buyPill.nextState, reg)).toEqual({
      ok: true,
      command: { type: 'BUY_ITEM', npcId: 'npc_neutral_guard', itemId: 'item_mantou', count: 2 },
    });
    expect(parseTextCommand('当 热肉包 1', buyPill.nextState, reg)).toEqual({
      ok: true,
      command: { type: 'SELL_ITEM', npcId: 'npc_neutral_guard', itemId: 'item_mantou', count: 1 },
    });
    expect(parseTextCommand('配招', buyPill.nextState, reg)).toEqual({
      ok: true,
      command: { type: 'AUTO_EQUIP_BEST' },
    });
    expect(parseTextCommand('恢复', buyPill.nextState, reg)).toEqual({
      ok: true,
      command: { type: 'AUTO_RECOVER' },
    });
  });
});

describe('v0.2.0 Real-Time O(1) Aging, 3-Branch computeApparentAge ([PM-V020-P0-01]) & Per-Level Tuition', () => {
  it('anchors aging exclusively to RESOLVE_IDLE (O(1) 6048s/year) while advanceVirtualTime never ages', () => {
    const reg = createConfiguredRegistry((b) => {
      b.balance.clock.offline_cap_sec = 0;
      b.balance.clock.offline_advances_age = true;
      b.balance.clock.real_age_year_sec = 6048;
    });

    const state = makeTestState(505, reg);
    expect(state.player.age).toBe(14);

    // advanceVirtualTime and advance_time effect NEVER age
    const effEvents: GameEvent[] = [];
    advanceVirtualTime(state, 100_000, { consumeSurvival: false, advanceAge: true }, reg);
    applyEffectsInPlace(state, [{ type: 'advance_time', duration_sec: 100_000 }], reg, effEvents);
    expect(state.player.age).toBe(14);
    expect(state.player.ageProgressSec).toBe(0);

    // Partial real-time carryover: 3024s + 3024s = exactly +1 year
    const r1 = step(state, { type: 'RESOLVE_IDLE', elapsedSec: 3024, quiet: true }, reg).nextState;
    expect(r1.player.age).toBe(14);
    expect(r1.player.ageProgressSec).toBe(3024);

    const r2 = step(r1, { type: 'RESOLVE_IDLE', elapsedSec: 3024, quiet: false }, reg);
    expect(r2.nextState.player.age).toBe(15);
    expect(r2.nextState.player.ageProgressSec).toBe(0);
    expect(r2.textBlocks[0]?.spans[0]?.text).toContain('年长 +1 岁');

    // 1 real week (604,800s) -> exactly +100 years!
    const rWeek = step(state, { type: 'RESOLVE_IDLE', elapsedSec: 604_800, quiet: false }, reg);
    expect(rWeek.nextState.player.age).toBe(114);
    expect(rWeek.nextState.player.ageProgressSec).toBe(0);
    expect(rWeek.textBlocks[0]?.spans[0]?.text).toContain('年长 +100 岁');

    // 10-year overflow guardrail executes in O(1)
    const r10y = step(state, { type: 'RESOLVE_IDLE', elapsedSec: 999_999_999, quiet: true }, reg);
    expect(r10y.nextState.player.age).toBe(14 + Math.floor(315_360_000 / 6048));
  });

  it('implements exact 3-branch computeApparentAge, 7-tier labels, ageless tags, and CharacterTextSheetVM fields', () => {
    // Branch 2: age <= 28 -> age
    expect(computeApparentAge(14, 0)).toBe(14);
    expect(computeApparentAge(28, 20)).toBe(28);
    expect(computeApparentAge(20, 49)).toBe(20);

    // Branch 1: r >= 43 -> Math.min(age, 22 + (49 - r))
    expect(computeApparentAge(80, 43)).toBe(28);
    expect(computeApparentAge(80, 46)).toBe(25);
    expect(computeApparentAge(80, 49)).toBe(22);
    expect(computeApparentAge(18, 49)).toBe(18);

    // Branch 3: age > 28 && r < 43 -> round(28 + (age - 28) * ((43 - r)/43)^1.4)
    expect(computeApparentAge(60, 0)).toBe(60);
    expect(computeApparentAge(60, 21)).toBe(Math.round(28 + 32 * Math.pow(22 / 43, 1.4)));
    expect(computeApparentAge(100, 42)).toBe(Math.round(28 + 72 * Math.pow(1 / 43, 1.4)));

    // 7-tier labels
    expect(formatApparentAgeTierLabel(14)).toBe('青涩少年');
    expect(formatApparentAgeTierLabel(22)).toBe('风华弱冠');
    expect(formatApparentAgeTierLabel(32)).toBe('英姿青年');
    expect(formatApparentAgeTierLabel(48)).toBe('沉稳中年');
    expect(formatApparentAgeTierLabel(60)).toBe('霜鬓长者');
    expect(formatApparentAgeTierLabel(72)).toBe('银发老者');
    expect(formatApparentAgeTierLabel(85)).toBe('鹤发耄耋');

    // Ageless aura tags & formatted display text
    expect(formatAgelessAuraTag(30, 30, 0)).toBeNull();
    expect(formatAgelessAuraTag(60, 41, 21)).toBe('驻颜有术');
    expect(formatAgelessAuraTag(80, 28, 43)).toBe('驻颜不老');
    expect(formatAgelessAuraTag(80, 22, 49)).toBe('返璞归真');
    expect(formatAgeDisplayText(80, 49)).toBe('80岁（貌若22岁·返璞归真）');
    expect(formatAgeDisplayText(20, 0)).toBe('20岁 · 风华弱冠');

    const reg = createMockRegistry();
    const state = makeTestState(506, reg);
    state.player.age = 70;
    const sheet = selectCharacterTextSheet(state, reg);
    expect(sheet.age).toBe(70);
    expect(sheet.apparentAge).toBe(70);
    expect(sheet.apparentAgeLabel).toBe('银发老者');
    expect(sheet.ageDisplayText).toContain('70岁');
  });

  it('supports tuition_mode=per_level charging once per level from level 0 (no free 0->1), syncs NpcTextVM guards, and persists tuitionPaidLevel', () => {
    const reg = createConfiguredRegistry((b) => {
      b.balance.economy.tuition_mode = 'per_level';
    });

    // [V020-W1-D1-01 / W1-E1-01]: Brand-new unlearned skill_literacy (level 0) MUST reject when gold === 0!
    const brokeNovice = makeTestState(605, reg);
    brokeNovice.player.gold = 0;
    brokeNovice.player.potential = 50;
    const brokeSheet = selectNpcTextSheet(brokeNovice, 'npc_mentor', reg);
    const litEntry = brokeSheet?.teachableSkills.find((s) => s.skillId === 'skill_literacy');
    expect(litEntry?.canLearn).toBe(false);
    expect(litEntry?.disabledReason).toContain('学费需 10 两');

    const brokeLearn = step(
      brokeNovice,
      { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_literacy' },
      reg,
    );
    expect(brokeLearn.accepted).toBe(false);
    expect(brokeLearn.rejectReason).toContain('学费银两不足');
    expect(brokeLearn.nextState.player.skills['skill_literacy']).toBeUndefined();

    // [W1-E1-03]: NpcTextVM teachableSkills also reflects exp gate for non-knowledge skills
    const expGated = makeTestState(605, reg);
    expGated.player.exp = 0;
    expGated.player.skills['skill_basic_sword'] = { level: 3, progress: 0 }; // exp gate = floor(27/10) = 2 > 0
    const expSheet = selectNpcTextSheet(expGated, 'npc_mentor', reg);
    const swordEntry = expSheet?.teachableSkills.find((s) => s.skillId === 'skill_basic_sword');
    expect(swordEntry?.canLearn).toBe(false);
    expect(swordEntry?.disabledReason).toContain('实战经验需 ≥ 2');

    // Full 0 -> 1 -> 2 progression charges once at level 0 and once at level 1 (zero double charge inside same level)
    let prog = makeTestState(606, reg);
    prog.player.gold = 500;
    prog.player.potential = 500;
    prog.player.exp = 50_000;

    // Level 0 -> 1 (threshold = 1, 1 tick upgrades 0 -> 1 and deducts 10 gold for level 0)
    const lv0Res = step(prog, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_literacy' }, reg);
    expect(lv0Res.accepted).toBe(true);
    expect(lv0Res.nextState.player.gold).toBe(490);
    expect(lv0Res.nextState.player.skills['skill_literacy']?.level).toBe(1);
    expect(lv0Res.nextState.player.skills['skill_literacy']?.tuitionPaidLevel).toBe(0);

    // Level 1 -> 2 (charges 10 gold once for level 1)
    const lv1Res = step(lv0Res.nextState, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_literacy' }, reg);
    expect(lv1Res.accepted).toBe(true);
    expect(lv1Res.nextState.player.gold).toBe(480);
    expect(lv1Res.nextState.player.skills['skill_literacy']?.tuitionPaidLevel).toBe(1);

    // Multi-tick level 5 charges once and does NOT double-charge second tick at level 5
    prog = cloneState(lv1Res.nextState);
    prog.player.skills['skill_literacy'] = { level: 5, progress: 0, tuitionPaidLevel: 4 };
    const goldBeforeLv5 = prog.player.gold;
    const tick1 = step(prog, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_literacy' }, reg);
    expect(tick1.accepted).toBe(true);
    expect(tick1.nextState.player.gold).toBe(goldBeforeLv5 - 10);
    expect(tick1.nextState.player.skills['skill_literacy']?.tuitionPaidLevel).toBe(5);

    const tick2 = step(
      tick1.nextState,
      { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_literacy' },
      reg,
    );
    expect(tick2.accepted).toBe(true);
    if (tick2.nextState.player.skills['skill_literacy']?.level === 5) {
      expect(tick2.nextState.player.gold).toBe(goldBeforeLv5 - 10);
    }

    // Roundtrip tuitionPaidLevel via SaveEnvelope
    const json = serializeSaveEnvelope(tick1.nextState, {
      slotId: 'slot_tuition',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-29T00:00:00Z',
    });
    const restored = deserializeSaveEnvelope(json);
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.envelope.state.player.skills['skill_literacy']?.tuitionPaidLevel).toBe(5);
    }
  });
});

describe('v0.2.0 New Conditions/Effects & Pure Data-Driven selectNextStepHint ([ENG-V020-03])', () => {
  it('evaluates realm_index, has_rumor/resolve_rumor, npc_defeated, mark_cooldown/cooldown_ready, and deterministic random_branch', () => {
    const reg = createMockRegistry();
    const state = makeTestState(707, reg);

    expect(evaluateCondition(state, { type: 'stat', key: 'realm_index', op: '>=', value: 0 }, reg)).toBe(true);
    expect(evaluateCondition(state, { type: 'stat', key: 'realm_index', op: '>=', value: 5 }, reg)).toBe(false);

    // Rumor lifecycle & [V020-W1-D1-02] Journal 【已结】 prefix
    const events: GameEvent[] = [];
    applyEffectsInPlace(state, [{ type: 'add_rumor', rumor_id: 'r_test', text: '测试传闻' }], reg, events);
    expect(selectJournalTextList(state).rumors).toEqual(['测试传闻']);
    expect(evaluateCondition(state, { type: 'has_rumor', rumor_id: 'r_test', status: 'active' }, reg)).toBe(true);
    expect(evaluateCondition(state, { type: 'has_rumor', rumor_id: 'r_test', status: 'resolved' }, reg)).toBe(false);
    applyEffectsInPlace(state, [{ type: 'resolve_rumor', rumor_id: 'r_test' }], reg, events);
    expect(selectJournalTextList(state).rumors).toEqual(['【已结】测试传闻']);
    expect(evaluateCondition(state, { type: 'has_rumor', rumor_id: 'r_test', status: 'active' }, reg)).toBe(false);
    expect(evaluateCondition(state, { type: 'has_rumor', rumor_id: 'r_test', status: 'resolved' }, reg)).toBe(true);
    expect(evaluateCondition(state, { type: 'has_rumor', rumor_id: 'r_test' }, reg)).toBe(true);

    // npc_defeated (works for both defeatedCount and legacy killed: true)
    expect(evaluateCondition(state, { type: 'npc_defeated', npc_id: 'npc_bandit' }, reg)).toBe(false);
    state.npcOverrides['npc_bandit'] = { killed: true };
    expect(evaluateCondition(state, { type: 'npc_defeated', npc_id: 'npc_bandit' }, reg)).toBe(true);
    state.npcOverrides['npc_bandit'] = { defeatedCount: 2 };
    expect(evaluateCondition(state, { type: 'npc_defeated', npc_id: 'npc_bandit', min_count: 2 }, reg)).toBe(true);

    // mark_cooldown & cooldown_ready (fast pace => cooldown_scale = 0.5 => 120s * 0.5 = 60s)
    expect(evaluateCondition(state, { type: 'cooldown_ready', key: 'cd_errand' }, reg)).toBe(true);
    applyEffectsInPlace(state, [{ type: 'mark_cooldown', key: 'cd_errand', duration_sec: 120 }], reg, events);
    expect(evaluateCondition(state, { type: 'cooldown_ready', key: 'cd_errand' }, reg)).toBe(false);
    const explains = explainConditions(state, { type: 'cooldown_ready', key: 'cd_errand' }, reg);
    expect(explains[0]?.met).toBe(false);
    expect(explains[0]?.label).toContain('冷却中');
    applyEffectsInPlace(state, [{ type: 'advance_time', duration_sec: 60 }], reg, events);
    expect(evaluateCondition(state, { type: 'cooldown_ready', key: 'cd_errand' }, reg)).toBe(true);

    // Deterministic random_branch under identical seed
    const sA = makeTestState(808, reg);
    const sB = makeTestState(808, reg);
    const branchEff = [
      {
        type: 'random_branch' as const,
        branches: [
          { weight: 1, effects: [{ type: 'add_stat' as const, key: 'gold' as const, delta: 11 }] },
          { weight: 2, effects: [{ type: 'add_stat' as const, key: 'gold' as const, delta: 22 }] },
          { weight: 3, effects: [{ type: 'add_stat' as const, key: 'gold' as const, delta: 33 }] },
        ],
      },
    ];
    applyEffectsInPlace(sA, branchEff, reg, []);
    applyEffectsInPlace(sB, branchEff, reg, []);
    expect(sA.player.gold).toBe(sB.player.gold);
    expect([211, 222, 233]).toContain(sA.player.gold);
  });

  it('computes pure data-driven selectNextStepHint with BFS routing across mock graph & anping-demo', () => {
    const reg = createMockRegistry();
    const state = makeTestState(909, reg);

    // Novice in same room as teacher -> direct talk hint
    expect(selectNextStepHint(state, reg)).toContain('林教头');

    // Novice 1 hop away (node_east -> west -> node_hub)
    const eastState = cloneState(state);
    eastState.currentNodeId = 'node_east';
    const eastHint = selectNextStepHint(eastState, reg);
    expect(eastHint).toContain('往西去「清溪广场」找林教头');

    // Novice 2 hops away (node_boss_lair -> south -> node_north -> south -> node_hub)
    const lairState = cloneState(state);
    lairState.currentNodeId = 'node_boss_lair';
    const lairHint = selectNextStepHint(lairState, reg);
    expect(lairHint).toContain('往南经北山荒径去「清溪广场」找林教头');

    // Injured at inn vs non-inn
    const injuredHub = cloneState(state);
    injuredHub.player.hp = 50;
    expect(selectNextStepHint(injuredHub, reg)).toContain('悦来客舍');

    const injuredInn = cloneState(eastState);
    injuredInn.player.hp = 50;
    expect(selectNextStepHint(injuredInn, reg)).toContain('客栈休息');

    // Potential >= 20 with teacher in room
    const learnedState = cloneState(state);
    learnedState.player.skills['skill_basic_sword'] = { level: 5, progress: 0 };
    learnedState.player.potential = 35;
    expect(selectNextStepHint(learnedState, reg)).toContain('35 潜能');

    // Active sect force in safe zone with maxfp < fullFp
    const meditateState = cloneState(learnedState);
    meditateState.player.potential = 0;
    meditateState.player.skills['skill_basic_force'] = { level: 10, progress: 0 };
    meditateState.player.skills['skill_inner_qi'] = { level: 10, progress: 0 };
    meditateState.player.equippedSkills.force = 'skill_inner_qi';
    meditateState.player.maxfp = 0;
    expect(selectNextStepHint(meditateState, reg)).toContain('打坐修内');

    // Unresolved rumor vs resolved rumor
    const rumorState = cloneState(meditateState);
    rumorState.currentNodeId = 'node_north'; // not safe_zone
    rumorState.rumors.push({ id: 'r1', text: '旧事已了', status: 'resolved' });
    expect(selectNextStepHint(rumorState, reg)).toBeNull();
    rumorState.rumors.push({ id: 'r2', text: '山道异动', status: 'active' });
    expect(selectNextStepHint(rumorState, reg)).toBe('传闻：山道异动');

    // Works seamlessly on real anping-demo bundle too
    const anpingReg = loadAnpingDemoRegistry();
    const anpingState = makeTestState(910, anpingReg);
    expect(selectNextStepHint(anpingState, anpingReg)).toContain('周教头');
  });
});

describe('v0.2.0 Perceived NPC Realm Fog (resolvePerceivedNpcRealm) (#411/#412 [FOG-E-01..04])', () => {
  it('conceals high-gap & overwhelming NPCs, guards low-tier civilians (realmGap >= 2), and avoids #47/#48 real titles', () => {
    const anpingReg = loadAnpingDemoRegistry();
    const novice = makeTestState(1001, anpingReg);

    const ruffian = anpingReg.getNpc('npc_evil_ruffian')!;
    const instructor = anpingReg.getNpc('npc_wu_instructor')!;

    // Novice r=0 clearly sees 疤面恶徒 (r=0) -> normal & exact title
    const perceivedRuffian = resolvePerceivedNpcRealm(novice.player, ruffian, anpingReg);
    expect(perceivedRuffian.known).toBe(true);
    expect(perceivedRuffian.threatLevel).toBe('normal');
    expect(perceivedRuffian.displayLabel).toBe('不堪一击');
    expect(perceivedRuffian.perceivedRealmIndex).toBe(0);
    expect(perceivedRuffian.duelWarning).toBeUndefined();

    // Novice r=0 vs 周教头 (r=4, powerRatio ~25x) -> high_gap (看不透深浅), strictly null perceivedRealmIndex!
    const perceivedInstructor = resolvePerceivedNpcRealm(novice.player, instructor, anpingReg);
    expect(perceivedInstructor.known).toBe(false);
    expect(perceivedInstructor.threatLevel).toBe('high_gap');
    expect(perceivedInstructor.displayLabel).toBe('看不透深浅');
    expect(perceivedInstructor.perceivedRealmIndex).toBeNull();
    expect(perceivedInstructor.detailHint).toBe('实力远高于你');
    expect(perceivedInstructor.duelWarning).toContain('生死决斗');
    expect(perceivedInstructor.displayLabel).not.toContain('深不可测');
    expect(perceivedInstructor.displayLabel).not.toContain('深藏不露');

    // [FOG-E-01] Low-innate player vs same-tier/gap<=1 civilian stays normal (never false-positive fog!)
    const lowInnate = createNewGame(
      { name: '低资少侠', gender: 0, innate: { str: 10, agi: 10, int: 30, bon: 30 }, seed: 1002 },
      anpingReg,
    );
    expect(resolvePerceivedNpcRealm(lowInnate.player, ruffian, anpingReg).known).toBe(true);

    // [FOG-E-01] Overwhelming (realmGap >= 12 / powerRatio >= 50) -> 不可估量
    const mockReg = createMockRegistry();
    const mockNovice = makeTestState(1003, mockReg);
    const boss = mockReg.getNpc('npc_boss')!;
    const perceivedBoss = resolvePerceivedNpcRealm(mockNovice.player, boss, mockReg);
    expect(perceivedBoss.known).toBe(false);
    expect(perceivedBoss.threatLevel).toBe('overwhelming');
    expect(perceivedBoss.displayLabel).toBe('不可估量');
    expect(perceivedBoss.perceivedRealmIndex).toBeNull();
    expect(perceivedBoss.detailHint).toBe('实力悬殊，远非敌手');
    expect(perceivedBoss.displayLabel).not.toContain('深不可测');
    expect(perceivedBoss.displayLabel).not.toContain('深藏不露');

    // [FOG-E-01] Mid-tier player facing +5 realm gap (powerRatio < 50) -> 看不透深浅
    const midPlayer = makeTestState(1003, mockReg);
    midPlayer.player.exp = 1000;
    midPlayer.player.skills['skill_basic_unarmed'] = { level: 30, progress: 0 };
    midPlayer.player.skills['skill_palm_art'] = { level: 25, progress: 0 };
    midPlayer.player.skills['skill_basic_dodge'] = { level: 30, progress: 0 };
    midPlayer.player.skills['skill_basic_parry'] = { level: 30, progress: 0 };
    midPlayer.player.equippedSkills.unarmed = 'skill_palm_art';
    const highGapReg = createConfiguredRegistry((b) => {
      const mentor = b.npcs.find((n) => n.id === 'npc_mentor')!;
      mentor.combat_stats.exp = 8000;
      mentor.combat_stats.skill_levels = {
        skill_basic_sword: 80,
        skill_wind_sword: 80,
        skill_basic_dodge: 80,
        skill_basic_parry: 80,
      };
    });
    const highMentor = highGapReg.getNpc('npc_mentor')!;
    const perceivedHigh = resolvePerceivedNpcRealm(midPlayer.player, highMentor, highGapReg);
    expect(perceivedHigh.known).toBe(false);
    expect(perceivedHigh.threatLevel).toBe('high_gap');
    expect(perceivedHigh.displayLabel).toBe('看不透深浅');
    expect(perceivedHigh.perceivedRealmIndex).toBeNull();
    expect(perceivedHigh.detailHint).toBe('实力远高于你');
  });

  it('prevents sudden blindness when unequipping weapons ([FOG-E-01]) and wires ViewModels & duel-only confirmSpec ([FOG-E-04])', () => {
    const reg = createMockRegistry();
    let state = makeTestState(1004, reg);
    state.player.exp = 5000;
    state.player.skills['skill_basic_sword'] = { level: 50, progress: 0 };
    state.player.skills['skill_wind_sword'] = { level: 40, progress: 0 };
    state.player.skills['skill_basic_dodge'] = { level: 40, progress: 0 };
    state.player.skills['skill_basic_parry'] = { level: 40, progress: 0 };
    state.inventory.push({ itemId: 'item_iron_sword', quantity: 1 });
    state = step(state, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    state = step(state, { type: 'AUTO_EQUIP_BEST' }, reg).nextState;

    const mentor = reg.getNpc('npc_mentor')!;
    const armedPerceived = resolvePerceivedNpcRealm(state.player, mentor, reg);
    expect(armedPerceived.known).toBe(true);

    // Unequip weapon -> insight floor preserves realm perception (NO sudden blindness!)
    const unarmedState = step(state, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
    expect(unarmedState.player.equippedGear.weapon).toBeNull();
    const unarmedPerceived = resolvePerceivedNpcRealm(unarmedState.player, mentor, reg);
    expect(unarmedPerceived.known).toBe(true);
    expect(unarmedPerceived.displayLabel).toBe(armedPerceived.displayLabel);

    // ViewModels: novice sees concealed mentor in RoomQuickSummary & NpcTextVM with duel-only confirmSpec
    const novice = makeTestState(1005, reg);
    const quick = selectRoomQuickSummary(novice, reg);
    const quickMentor = quick.npcs.find((n) => n.npcId === 'npc_mentor');
    expect(quickMentor?.realmKnown).toBe(false);
    expect(quickMentor?.realmName).toBe('看不透深浅');
    expect(quickMentor?.threatLevel).toBe('high_gap');

    const sheet = selectNpcTextSheet(novice, 'npc_mentor', reg);
    expect(sheet?.realmKnown).toBe(false);
    expect(sheet?.realmName).toBe('看不透深浅');
    expect(sheet?.realmHint).toBe('实力远高于你');
    const sparAct = sheet?.actions.find((a) => a.command.type === 'START_COMBAT' && a.command.mode === 'spar');
    const duelAct = sheet?.actions.find((a) => a.command.type === 'START_COMBAT' && a.command.mode === 'duel');
    expect(sparAct?.confirmSpec).toBeUndefined();
    expect(duelAct?.confirmSpec?.confirmLabel).toBe('仍要决斗');
    expect(duelAct?.confirmSpec?.cancelLabel).toBe('暂且作罢');
    expect(duelAct?.confirmSpec?.cooldownMs).toBe(400);

    // Overwhelming boss at node_boss_lair exposes 不可估量 in NpcTextVM
    const bossSheet = selectNpcTextSheet(novice, 'npc_boss', reg);
    expect(bossSheet?.realmKnown).toBe(false);
    expect(bossSheet?.realmName).toBe('不可估量');
    expect(bossSheet?.realmHint).toBe('实力悬殊，远非敌手');
    expect(bossSheet?.threatLevel).toBe('overwhelming');

    // Normal opponent (bandit at node_north) has NO confirmSpec on duel
    const northNovice = cloneState(novice);
    northNovice.currentNodeId = 'node_north';
    const banditSheet = selectNpcTextSheet(northNovice, 'npc_bandit', reg);
    expect(banditSheet?.realmKnown).toBe(true);
    const banditDuel = banditSheet?.actions.find((a) => a.command.type === 'START_COMBAT' && a.command.mode === 'duel');
    expect(banditDuel?.confirmSpec).toBeUndefined();

    // Player's own CharacterTextSheetVM ALWAYS shows exact realm
    expect(selectCharacterTextSheet(novice, reg).realmName).toBe('不堪一击');
  });
});
