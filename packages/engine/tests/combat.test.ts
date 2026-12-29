import { describe, expect, it } from 'vitest';
import { createNewGame, step } from '../src/engine.js';
import { giveItemInPlace } from '../src/effects.js';
import {
  selectCombatTextDeck,
  selectNpcTextSheet,
  selectSkillsTextList,
} from '../src/queries.js';
import { derivePlayerStats } from '../src/stats.js';
import { createMockRegistry } from './fixtures.js';

function makeArmedPlayerState(reg = createMockRegistry(), seed = 2026) {
  const s = createNewGame(
    { name: '陆沉', gender: 0, innate: { str: 22, agi: 22, int: 18, bon: 18 }, seed },
    reg,
  );
  s.player.exp = 10000;
  s.player.skills['skill_basic_sword'] = { level: 60, progress: 0 };
  s.player.skills['skill_wind_sword'] = { level: 40, progress: 0 };
  s.player.skills['skill_basic_blade'] = { level: 20, progress: 0 };
  s.player.skills['skill_basic_unarmed'] = { level: 40, progress: 0 };
  s.player.skills['skill_palm_art'] = { level: 30, progress: 0 };
  s.player.skills['skill_basic_dodge'] = { level: 50, progress: 0 };
  s.player.skills['skill_basic_parry'] = { level: 50, progress: 0 };
  s.player.skills['skill_basic_force'] = { level: 60, progress: 0 };
  s.player.skills['skill_inner_qi'] = { level: 40, progress: 0 };
  s.player.equippedSkills = {
    unarmed: 'skill_palm_art',
    weapon: 'skill_wind_sword',
    dodge: 'skill_basic_dodge',
    force: 'skill_inner_qi',
    parry: 'skill_wind_sword',
    magic: null,
  };
  s.player.maxfp = 500;
  s.player.fp = 500;
  s.player.fullHp = 300;
  s.player.maxhp = 300;
  s.player.hp = 300;
  giveItemInPlace(s, 'item_iron_sword', 1, reg);
  giveItemInPlace(s, 'item_iron_blade', 1, reg);
  giveItemInPlace(s, 'item_heal_pill', 3, reg);
  return step(s, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
}

describe('6-Slot Weapon & Parry Mismatch Degradation', () => {
  it('computes full effective level when weapon & parry match, and degrades strictly on mismatch', () => {
    const reg = createMockRegistry();
    const s = makeArmedPlayerState(reg);

    // Matching sword + wind_sword in weapon & parry:
    // weapon effLv = floor(basic_sword 60/2) + 40 = 70
    // parry effLv ALWAYS uses basic_parry: floor(basic_parry 50/2) + 40 = 65 (M0-W2-D-03)
    const dMatch = derivePlayerStats(s.player, reg);
    expect(dMatch.slots.weapon.effectiveLevel).toBe(70);
    expect(dMatch.slots.weapon.degraded).toBe(false);
    expect(dMatch.slots.parry.effectiveLevel).toBe(65);
    expect(dMatch.slots.parry.degraded).toBe(false);

    // Parry degrades when attack slot switches to basic_sword while parry stays wind_sword (ID mismatch!)
    const sAttackMismatch = step(s, { type: 'EQUIP_SKILL', slot: 'weapon', skillId: 'skill_basic_sword' }, reg).nextState;
    const dAttackMismatch = derivePlayerStats(sAttackMismatch.player, reg);
    expect(dAttackMismatch.slots.parry.degraded).toBe(true);
    expect(dAttackMismatch.slots.parry.effectiveLevel).toBe(25); // floor(basic_parry 50 / 2)

    // Parry slot strictly rejects force / dodge / knowledge skills out of combat (M0-W2-D-03)
    expect(step(s, { type: 'EQUIP_SKILL', slot: 'parry', skillId: 'skill_inner_qi' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'EQUIP_SKILL', slot: 'parry', skillId: 'skill_basic_dodge' }, reg).accepted).toBe(false);
    s.player.skills['skill_literacy'] = { level: 10, progress: 0 };
    expect(step(s, { type: 'EQUIP_SKILL', slot: 'parry', skillId: 'skill_literacy' }, reg).accepted).toBe(false);

    // Equip mismatched blade while wind_sword (sword) is in weapon & parry slots -> degrades to basic!
    const sBlade = step(s, { type: 'EQUIP_ITEM', itemId: 'item_iron_blade' }, reg).nextState;
    const dBlade = derivePlayerStats(sBlade.player, reg);
    expect(dBlade.slots.weapon.degraded).toBe(true);
    expect(dBlade.slots.weapon.effectiveLevel).toBe(10); // floor(basic_blade 20 / 2)
    expect(dBlade.slots.parry.degraded).toBe(true);
    expect(dBlade.slots.parry.effectiveLevel).toBe(25); // floor(basic_parry 50 / 2)

    const skillItems = selectSkillsTextList(sBlade, reg);
    expect(skillItems.find((i) => i.skillId === 'skill_wind_sword')?.mismatchWarning).toBeTruthy();

    // Equip unarmed palm_art in parry while holding sword -> degrades to basic_parry
    const sBadParry = step(s, { type: 'EQUIP_SKILL', slot: 'parry', skillId: 'skill_palm_art' }, reg).nextState;
    expect(derivePlayerStats(sBadParry.player, reg).slots.parry.degraded).toBe(true);
  });
});

describe('Combat Modes, Beats, Free-Action Rules, Active Move & No Combat Qi Heal', () => {
  it('supports spar mode with zero drops, zero kill, and no post-combat choice', () => {
    const reg = createMockRegistry();
    let s = makeArmedPlayerState(reg, 101);
    s = step(s, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;

    const start = step(s, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'spar' }, reg);
    expect(start.accepted).toBe(true);
    s = start.nextState;

    let guard = 0;
    while (s.activeCombat && guard < 30) {
      const atk = step(s, { type: 'COMBAT_ATTACK' }, reg);
      expect(atk.accepted).toBe(true);
      for (const blk of atk.textBlocks) {
        const rawText = [
          ...blk.spans.map((sp) => sp.text),
          ...(blk.beats?.flatMap((b) => b.spans.map((sp) => sp.text)) ?? []),
        ].join('');
        // Zero unresolved template placeholders (M0-W2-D-01 / M0-W2-E-01)
        expect(rawText).not.toMatch(/[{}]/);
      }
      const turnBlock = atk.textBlocks.find((b) => b.kind === 'combat_turn');
      if (turnBlock?.beats) {
        expect(turnBlock.beats.length).toBeGreaterThanOrEqual(2);
        expect(turnBlock.beats.some((b) => b.applyFrameAtBeat === true)).toBe(true);
        expect(turnBlock.frameSnapshot).toBeDefined();
      }
      s = atk.nextState;
      guard += 1;
    }

    expect(s.activeCombat).toBeNull();
    expect(s.npcOverrides['npc_bandit']?.killed).not.toBe(true);
    // Zero drops in spar mode -> bandit's key token NOT collected
    expect(s.keyCollectibles).not.toContain('item_key_token');
  });

  it('rejects HEAL_INJURY in combat, enforces balanced vs classic_free action modes, and executes active move with self_stun_rounds', () => {
    const reg = createMockRegistry();
    let s = makeArmedPlayerState(reg, 77);
    s.player.maxhp = 220; // internal injury present
    s.player.hp = 150;
    s = step(s, { type: 'MOVE', targetNodeId: 'node_east' }, reg).nextState;
    // Start duel with mentor on node_hub instead so enemy survives multiple rounds
    s = step(s, { type: 'MOVE', targetNodeId: 'node_hub' }, reg).nextState;

    // npcCombatEntryMode toggle: dual vs single
    expect(selectNpcTextSheet(s, 'npc_mentor', reg)?.actions.map((a) => a.label)).toEqual(['交谈', '切磋', '决斗']);
    const singleCfg = step(s, { type: 'SET_CONFIG', patch: { npcCombatEntryMode: 'single' } }, reg).nextState;
    expect(selectNpcTextSheet(singleCfg, 'npc_mentor', reg)?.actions.map((a) => a.label)).toEqual(['交谈', '战斗']);

    const started = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg);
    s = started.nextState;

    // 1) Combat Qi healing & invalid parry switch strictly rejected
    const badHeal = step(s, { type: 'HEAL_INJURY' }, reg);
    expect(badHeal.accepted).toBe(false);
    expect(badHeal.rejectReason).toContain('不可运功疗伤');
    expect(step(s, { type: 'COMBAT_SWITCH_SKILL', slot: 'parry', skillId: 'skill_inner_qi' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'COMBAT_SWITCH_SKILL', slot: 'parry', skillId: 'skill_basic_dodge' }, reg).accepted).toBe(false);

    // 2) Balanced mode deck tags & 1-per-round item cap
    const deckBalanced = selectCombatTextDeck(s, reg);
    expect(deckBalanced?.itemActionCostTag).toBe('·限1');
    expect(deckBalanced?.inhaleAction.costTag).toBe('耗合');
    expect(deckBalanced?.fpPlusCycle.options.length).toBeLessThanOrEqual(4);
    expect(deckBalanced?.mpPlusCycle).toBeUndefined();

    // First item use succeeds free (round does not advance)
    const roundBefore = s.activeCombat?.round;
    const use1 = step(s, { type: 'COMBAT_USE_ITEM', itemId: 'item_heal_pill' }, reg);
    expect(use1.accepted).toBe(true);
    expect(use1.nextState.activeCombat?.round).toBe(roundBefore);

    // Second item use in same round rejected under balanced mode
    const use2 = step(use1.nextState, { type: 'COMBAT_USE_ITEM', itemId: 'item_heal_pill' }, reg);
    expect(use2.accepted).toBe(false);

    // Switch to classic_free -> multiple items & inhale are free!
    s = step(use1.nextState, { type: 'SET_CONFIG', patch: { combatFreeActionMode: 'classic_free' } }, reg).nextState;
    const deckClassic = selectCombatTextDeck(s, reg);
    expect(deckClassic?.itemActionCostTag).toBe('·免');
    expect(deckClassic?.inhaleAction.costTag).toBe('·免');
    // AUD-14: When already at full HP/maxhp, heal pill is rejected without wasting item
    if (s.player.hp >= s.player.maxhp && s.player.maxhp >= s.player.fullHp) {
      expect(step(s, { type: 'COMBAT_USE_ITEM', itemId: 'item_heal_pill' }, reg).accepted).toBe(false);
    }
    // Lower HP so second same-round pill has actual healing effect under classic_free
    s.player.hp = 150;
    const useFree = step(s, { type: 'COMBAT_USE_ITEM', itemId: 'item_heal_pill' }, reg);
    expect(useFree.accepted).toBe(true);

    // 3) Inhale heals outer HP up to maxhp ONLY, NEVER heals maxhp internal injury
    s = useFree.nextState;
    s.player.maxhp = 200;
    s.player.hp = 120;
    const inhale = step(s, { type: 'COMBAT_INHALE' }, reg);
    expect(inhale.accepted).toBe(true);
    expect(inhale.nextState.player.hp).toBe(200);
    expect(inhale.nextState.player.maxhp).toBe(200);

    // 4) SET_FP_PLUS clamps cleanly & active move triggers self_stun_rounds
    s = step(inhale.nextState, { type: 'SET_FP_PLUS', value: 999 }, reg).nextState;
    expect(s.player.fpPlus).toBe(35); // floor(forceEff 70 / 2)

    const sp = step(s, { type: 'COMBAT_SPECIAL', activeId: 'move_swift_thrust' }, reg);
    expect(sp.accepted).toBe(true);
    for (const blk of sp.textBlocks) {
      const rawText = [
        ...blk.spans.map((spn) => spn.text),
        ...(blk.beats?.flatMap((b) => b.spans.map((spn) => spn.text)) ?? []),
      ].join('');
      expect(rawText).not.toMatch(/[{}]/);
    }
    if (sp.nextState.activeCombat) {
      expect(sp.nextState.activeCombat.playerStunRounds).toBe(1);
      // Next COMBAT_ATTACK spends stun round instead of striking
      const stunnedTurn = step(sp.nextState, { type: 'COMBAT_ATTACK' }, reg);
      expect(stunnedTurn.accepted).toBe(true);
      expect(stunnedTurn.events.some((e) => e.type === 'COMBAT_TURN' && e.actor === 'player' && e.outcome === 'stunned')).toBe(true);
    }

    // 5) Magic move gracefully rejected in M0
    if (s.activeCombat) {
      const badMagic = step(s, { type: 'COMBAT_SPECIAL', activeId: 'move_thunder_bolt' }, reg);
      expect(badMagic.accepted).toBe(false);
    }
  });
});

describe('Post-Combat Signed kill_morals_delta, Dynamic Confirm Prose, Flee & Defeat Resurrection', () => {
  it('computes dynamic confirmSpec prose and signed morals delta for evil (righteous vs evil protagonist), righteous, and neutral NPCs', () => {
    const reg = createMockRegistry();

    // Case A: Righteous protagonist kills evil bandit (+4 morals, confirm prose = 除暴安良)
    let s = makeArmedPlayerState(reg, 202);
    s = step(s, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'duel' }, reg).nextState;
    while (s.activeCombat && s.activeCombat.phase === 'active') {
      s = step(s, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    expect(s.activeCombat?.phase).toBe('post_combat_choice');
    const deckEvil = selectCombatTextDeck(s, reg);
    const killSpanEvil = deckEvil?.postCombatChoices?.spans.find((sp) => sp.confirmSpec !== undefined);
    expect(killSpanEvil?.confirmSpec?.warningText).toContain('除暴安良');

    const killedBandit = step(s, { type: 'COMBAT_POST_CHOICE', decision: 'kill' }, reg);
    expect(killedBandit.accepted).toBe(true);
    expect(killedBandit.nextState.player.morals).toBe(132); // 128 + 4
    expect(killedBandit.nextState.npcOverrides['npc_bandit']?.killed).toBe(true);
    expect(killedBandit.nextState.keyCollectibles).toContain('item_key_token');

    // Case B: Evil protagonist (<128) killing evil bandit gets +0 (no whitewashing!)
    let sEvilActor = makeArmedPlayerState(reg, 203);
    sEvilActor.player.morals = 90;
    sEvilActor = step(sEvilActor, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
    sEvilActor = step(sEvilActor, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'duel' }, reg).nextState;
    while (sEvilActor.activeCombat && sEvilActor.activeCombat.phase === 'active') {
      sEvilActor = step(sEvilActor, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    const deckNoWhitewash = selectCombatTextDeck(sEvilActor, reg);
    expect(
      deckNoWhitewash?.postCombatChoices?.spans.find((sp) => sp.confirmSpec)?.confirmSpec?.warningText,
    ).toContain('不再增进侠义');
    const resNoWhitewash = step(sEvilActor, { type: 'COMBAT_POST_CHOICE', decision: 'kill' }, reg);
    expect(resNoWhitewash.nextState.player.morals).toBe(90);

    // Case C: Neutral guard -> 0 delta & neutral confirm prose; testing spare keeps NPC alive
    let sNeutral = makeArmedPlayerState(reg, 204);
    sNeutral = step(sNeutral, { type: 'MOVE', targetNodeId: 'node_east' }, reg).nextState;
    sNeutral = step(sNeutral, { type: 'START_COMBAT', npcId: 'npc_neutral_guard', mode: 'duel' }, reg).nextState;
    while (sNeutral.activeCombat && sNeutral.activeCombat.phase === 'active') {
      sNeutral = step(sNeutral, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    const deckNeutral = selectCombatTextDeck(sNeutral, reg);
    expect(
      deckNeutral?.postCombatChoices?.spans.find((sp) => sp.confirmSpec)?.confirmSpec?.warningText,
    ).toContain('江湖中立');
    const spared = step(sNeutral, { type: 'COMBAT_POST_CHOICE', decision: 'spare' }, reg);
    expect(spared.nextState.npcOverrides['npc_neutral_guard']?.killed).not.toBe(true);
    expect(spared.nextState.player.morals).toBe(128);
  });

  it('blocks fleeing from boss and resurrects defeated player at homeNodeId with previousNodeId cleared', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 555 },
      reg,
    );
    s.player.exp = 500;
    s = step(s, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
    s = step(s, { type: 'MOVE', targetNodeId: 'node_boss_lair' }, reg).nextState;
    expect(s.previousNodeId).toBe('node_north');

    // Boss rejects spar
    expect(step(s, { type: 'START_COMBAT', npcId: 'npc_boss', mode: 'spar' }, reg).accepted).toBe(false);

    // Enter boss duel -> flee strictly rejected
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_boss', mode: 'duel' }, reg).nextState;
    if (s.activeCombat) {
      const fleeRes = step(s, { type: 'COMBAT_FLEE' }, reg);
      expect(fleeRes.accepted).toBe(false);
      expect(fleeRes.rejectReason).toContain('无法逃脱');
    }

    // Fight until defeated -> resurrected at homeNodeId with previousNodeId === null, maxhp === fullHp, hp === 1
    let guard = 0;
    while (s.activeCombat && guard < 20) {
      s = step(s, { type: 'COMBAT_ATTACK' }, reg).nextState;
      guard += 1;
    }
    expect(s.activeCombat).toBeNull();
    expect(s.currentNodeId).toBe(s.homeNodeId);
    expect(s.previousNodeId).toBeNull();
    expect(s.player.hp).toBe(1);
    expect(s.player.maxhp).toBe(s.player.fullHp);
  });

  it('allows fleeing from regular enemies and grants righteous mercy vs righteous NPC', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 10, agi: 30, int: 20, bon: 20 }, seed: 888 },
      reg,
    );
    s = step(s, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'duel' }, reg).nextState;
    let fled = false;
    for (let i = 0; i < 10 && s.activeCombat; i += 1) {
      const res = step(s, { type: 'COMBAT_FLEE' }, reg);
      s = res.nextState;
      if (res.events.some((e) => e.type === 'COMBAT_ENDED' && e.result === 'fled')) {
        fled = true;
        break;
      }
    }
    expect(fled).toBe(true);

    // Righteous player defeated by righteous mentor -> stays in place with hp = 1
    let s2 = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 10, agi: 10, int: 30, bon: 30 }, seed: 999 },
      reg,
    );
    s2 = step(s2, { type: 'MOVE', targetNodeId: 'node_crowd' }, reg).nextState; // mentor also here
    s2.player.hp = 5;
    s2 = step(s2, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'duel' }, reg).nextState;
    for (let i = 0; i < 20 && s2.activeCombat; i += 1) {
      s2 = step(s2, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    expect(s2.activeCombat).toBeNull();
    expect(s2.currentNodeId).toBe('node_crowd');
    expect(s2.player.hp).toBe(1);
  });
});
