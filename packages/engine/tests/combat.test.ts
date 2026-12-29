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

    const started = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'duel' }, reg);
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

    // Fight until defeated -> resurrected at homeNodeId with previousNodeId === null, maxhp === fullHp, hp === fullHp (QoL-3)
    let guard = 0;
    while (s.activeCombat && guard < 20) {
      s = step(s, { type: 'COMBAT_ATTACK' }, reg).nextState;
      guard += 1;
    }
    expect(s.activeCombat).toBeNull();
    expect(s.currentNodeId).toBe(s.homeNodeId);
    expect(s.previousNodeId).toBeNull();
    expect(s.player.hp).toBe(s.player.fullHp);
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

describe('v0.1.2 U1 (10:3:2 Hit/Dodge/Parry Chip & Zero-Stun Parry) & U3 (preSpar 4-Exit Exact Restore)', () => {
  it('U1: follows 10:3:2 tri-state distribution, deals 25% chip with 0 internal injury & half fpSpent on parry, and NEVER triggers target stun on parry', () => {
    const reg = createMockRegistry();
    // 1) Statistical distribution check across ~600 player attacks at equal AP/DP/PP
    let hitCount = 0;
    let dodgeCount = 0;
    let parryCount = 0;
    let sawEnemyParryChip = false;
    let sawPlayerParryChip = false;

    for (let seed = 1; seed <= 80; seed += 1) {
      let s = createNewGame(
        { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed },
        reg,
      );
      // Equal AP ~= DP ~= PP against npc_mentor (dodgeEffLv=15, parryEffLv=15, eva=5, exp=5000):
      // Player basic_sword=40 (effLv=20, hit=0) -> attr1=20 matches mentor attr1=20!
      s.player.exp = 5000;
      s.player.skills['skill_basic_sword'] = { level: 40, progress: 0 };
      s.player.skills['skill_basic_dodge'] = { level: 30, progress: 0 };
      s.player.skills['skill_basic_parry'] = { level: 30, progress: 0 };
      s.player.skills['skill_basic_force'] = { level: 40, progress: 0 };
      s.player.skills['skill_inner_qi'] = { level: 30, progress: 0 };
      s.player.equippedSkills = {
        unarmed: null,
        weapon: null,
        dodge: 'skill_basic_dodge',
        force: 'skill_inner_qi',
        parry: 'skill_basic_parry',
        magic: null,
      };
      s.player.maxfp = 400;
      s.player.fp = 400;
      s.player.fpPlus = 20;
      s.player.fullHp = 2000;
      s.player.maxhp = 2000;
      s.player.hp = 2000;
      giveItemInPlace(s, 'item_iron_sword', 1, reg);
      s = step(s, { type: 'EQUIP_ITEM', itemId: 'item_iron_sword' }, reg).nextState;
      s = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'duel' }, reg).nextState;
      if (s.activeCombat) {
        s.activeCombat.enemyHp = 5000;
        s.activeCombat.enemyMaxHp = 5000;
        s.activeCombat.enemyFullHp = 5000;
      }
      for (let t = 0; t < 10 && s.activeCombat; t += 1) {
        s.player.maxhp = s.player.fullHp;
        s.player.hp = s.player.fullHp;
        s.player.fp = s.player.maxfp;
        const res = step(s, { type: 'COMBAT_ATTACK' }, reg);
        for (const ev of res.events) {
          if (ev.type === 'COMBAT_TURN' && ev.actor === 'player') {
            if (ev.outcome === 'hit') hitCount += 1;
            else if (ev.outcome === 'dodge') {
              dodgeCount += 1;
              expect(ev.damage).toBe(0);
              expect(ev.internalInjury).toBe(0);
            } else if (ev.outcome === 'parry') {
              parryCount += 1;
              expect(ev.damage).toBeGreaterThanOrEqual(1);
              expect(ev.internalInjury).toBe(0);
              sawEnemyParryChip = true;
            }
          } else if (ev.type === 'COMBAT_TURN' && ev.actor === 'enemy' && ev.outcome === 'parry') {
            expect(ev.damage).toBeGreaterThanOrEqual(1);
            expect(ev.internalInjury).toBe(0);
            sawPlayerParryChip = true;
          }
        }
        // Check dual-color parry spans & applyFrameAtBeat
        for (const blk of res.textBlocks) {
          if (blk.kind === 'combat_turn' && blk.beats) {
            const impact = blk.beats.find((b) => b.beatKind === 'impact');
            const full = blk.spans.map((sp) => sp.text).join('');
            if (full.includes('招架卸力')) {
              expect(impact?.applyFrameAtBeat).toBe(true);
              const firstSpanKind = impact?.spans[0]?.kind;
              if (full.includes('【你】招架卸力')) {
                expect(firstSpanKind).toBe('damage');
              } else {
                expect(firstSpanKind).toBe('accent');
              }
            }
          }
        }
        s = res.nextState;
      }
    }

    const total = hitCount + dodgeCount + parryCount;
    expect(total).toBeGreaterThan(500);
    // Theoretical 10:3:2 at AP ~= DP ~= PP -> ~66.7% hit, ~20.0% dodge, ~13.3% parry
    expect(hitCount / total).toBeGreaterThan(0.58);
    expect(hitCount / total).toBeLessThan(0.76);
    expect(dodgeCount / total).toBeGreaterThan(0.13);
    expect(dodgeCount / total).toBeLessThan(0.28);
    expect(parryCount / total).toBeGreaterThan(0.08);
    expect(parryCount / total).toBeLessThan(0.21);
    expect(sawEnemyParryChip).toBe(true);
    expect(sawPlayerParryChip).toBe(true);

    // 2) Single-hit active move with target_stun_rounds: 1 MUST NOT stun enemy on parry!
    let verifiedSingleParryNoStun = false;
    for (let seed = 1; seed <= 120 && !verifiedSingleParryNoStun; seed += 1) {
      let s = makeArmedPlayerState(reg, seed);
      // Lower hit advantage so parry triggers reliably against mentor
      s.player.skills['skill_basic_sword'] = { level: 15, progress: 0 };
      s.player.skills['skill_wind_sword'] = { level: 10, progress: 0 };
      s.player.exp = 1000;
      s.player.fpPlus = 20;
      s = step(s, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'duel' }, reg).nextState;
      if (!s.activeCombat) continue;
      const fpBefore = s.player.fp;
      const enemyHpBefore = s.activeCombat.enemyHp;
      const res = step(s, { type: 'COMBAT_SPECIAL', activeId: 'move_swift_thrust' }, reg);
      if (!res.accepted) continue;
      const pEv = res.events.find((e) => e.type === 'COMBAT_TURN' && e.actor === 'player');
      if (pEv && pEv.type === 'COMBAT_TURN' && pEv.outcome === 'parry') {
        expect(pEv.damage).toBeGreaterThanOrEqual(1);
        expect(pEv.internalInjury).toBe(0);
        // Enemy MUST NOT have been stunned (enemy took its counter turn rather than stunned skip!)
        const enemyStunEv = res.events.find((e) => e.type === 'COMBAT_TURN' && e.actor === 'enemy' && e.outcome === 'stunned');
        expect(enemyStunEv).toBeUndefined();
        // Half fpSpent: move.fp_cost (20) + floor(fpPlus / 2) (10) = 30
        expect(fpBefore - res.nextState.player.fp).toBe(30);
        expect(enemyHpBefore - (res.nextState.activeCombat?.enemyHp ?? 0)).toBe(pEv.damage);
        verifiedSingleParryNoStun = true;
      }
    }
    expect(verifiedSingleParryNoStun).toBe(true);
  });

  it('U3: restores exact preSpar snapshot across all 4 exits, blocks inhale->flee exploit & spar consumables, and guarantees spar withdraw', () => {
    const reg = createMockRegistry();

    // Exit 1: spar_win restores exact preSpar (even if player spent fp and took damage)
    let sWin = makeArmedPlayerState(reg, 301);
    sWin.player.maxhp = 240; // pre-existing internal injury
    sWin.player.hp = 180;
    sWin.player.fp = 350;
    sWin = step(sWin, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
    const preWinSnap = { hp: sWin.player.hp, maxhp: sWin.player.maxhp, fp: sWin.player.fp };
    sWin = step(sWin, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'spar' }, reg).nextState;
    expect(sWin.activeCombat?.preSpar).toEqual({
      ...preWinSnap,
      mp: sWin.player.mp,
      fpPlus: sWin.player.fpPlus,
    });

    // Spar politely rejects consumables without deducting inventory
    const pillsBefore = sWin.inventory.find((i) => i.itemId === 'item_heal_pill')?.quantity;
    const badPill = step(sWin, { type: 'COMBAT_USE_ITEM', itemId: 'item_heal_pill' }, reg);
    expect(badPill.accepted).toBe(false);
    expect(badPill.rejectReason).toContain('无需白费丹药');
    expect(sWin.inventory.find((i) => i.itemId === 'item_heal_pill')?.quantity).toBe(pillsBefore);

    // Spend fp with special or attack until spar_win
    let guard = 0;
    while (sWin.activeCombat && guard < 30) {
      sWin = step(sWin, { type: 'COMBAT_ATTACK' }, reg).nextState;
      guard += 1;
    }
    expect(sWin.activeCombat).toBeNull();
    expect(sWin.player.hp).toBe(preWinSnap.hp);
    expect(sWin.player.maxhp).toBe(preWinSnap.maxhp);
    expect(sWin.player.fp).toBe(preWinSnap.fp);

    // Exit 2: spar_loss restores exact preSpar (not hp=1!)
    let sLoss = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 10, agi: 10, int: 30, bon: 30 }, seed: 302 },
      reg,
    );
    sLoss.player.hp = 65;
    sLoss.player.maxhp = 90;
    sLoss = step(sLoss, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg).nextState;
    guard = 0;
    while (sLoss.activeCombat && guard < 30) {
      sLoss = step(sLoss, { type: 'COMBAT_ATTACK' }, reg).nextState;
      guard += 1;
    }
    expect(sLoss.activeCombat).toBeNull();
    expect(sLoss.player.hp).toBe(65);
    expect(sLoss.player.maxhp).toBe(90);

    // Exit 3: COMBAT_FLEE (收手) — anti-exploit test (wounded -> combat inhale -> withdraw MUST revert DOWN to exact preSpar!)
    let sExploit = makeArmedPlayerState(reg, 303);
    sExploit.config.combatFreeActionMode = 'classic_free';
    sExploit.player.maxhp = 200; // genuine internal injury (< derived.fullHp = 225)
    sExploit.player.hp = 100;
    sExploit.player.fp = 400;
    sExploit = step(sExploit, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg).nextState;
    const snapBefore = { ...sExploit.activeCombat!.preSpar! };
    // Stun player intentionally and inhale HP up to maxhp (200)
    if (sExploit.activeCombat) {
      sExploit.activeCombat.playerStunRounds = 2;
    }
    const inhaled = step(sExploit, { type: 'COMBAT_INHALE' }, reg);
    expect(inhaled.accepted).toBe(true);
    expect(inhaled.nextState.player.hp).toBe(200);
    expect(inhaled.nextState.player.fp).toBeLessThan(400);

    // Deck labels flee as 收手 and keeps it enabled even while stunned!
    const sparDeck = selectCombatTextDeck(inhaled.nextState, reg);
    expect(sparDeck?.fleeAction.label).toBe('收手');
    expect(sparDeck?.fleeAction.enabled).toBe(true);

    // Withdraw succeeds 100% despite stun, reverts HP DOWN to 100 & FP UP to 400, emits fled, does NOT add defeatedCount!
    const fled = step(inhaled.nextState, { type: 'COMBAT_FLEE' }, reg);
    expect(fled.accepted).toBe(true);
    expect(fled.events.some((e) => e.type === 'COMBAT_ENDED' && e.result === 'fled')).toBe(true);
    expect(fled.nextState.activeCombat).toBeNull();
    expect(fled.nextState.player.hp).toBe(snapBefore.hp);
    expect(fled.nextState.player.maxhp).toBe(snapBefore.maxhp);
    expect(fled.nextState.player.fp).toBe(snapBefore.fp);
    expect(fled.nextState.npcOverrides['npc_mentor']?.defeatedCount ?? 0).toBe(0);

    // Exit 4: max_rounds_draw in spar restores exact preSpar!
    let sDraw = makeArmedPlayerState(reg, 304);
    sDraw.player.hp = 150;
    sDraw.player.fp = 320;
    sDraw = step(sDraw, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg).nextState;
    if (sDraw.activeCombat) {
      sDraw.activeCombat.round = reg.balance.combat.max_rounds_draw;
      sDraw.activeCombat.enemyHp = 9999;
      sDraw.player.hp = 40;
      sDraw.player.fp = 10;
    }
    const drawRes = step(sDraw, { type: 'COMBAT_ATTACK' }, reg);
    expect(drawRes.accepted).toBe(true);
    expect(drawRes.nextState.activeCombat).toBeNull();
    expect(drawRes.nextState.player.hp).toBe(150);
    expect(drawRes.nextState.player.fp).toBe(320);

    // Legacy mid-spar save without preSpar falls back safely (hp >= 1)
    let sLegacy = makeArmedPlayerState(reg, 305);
    sLegacy = step(sLegacy, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, reg).nextState;
    if (sLegacy.activeCombat) {
      delete sLegacy.activeCombat.preSpar;
      sLegacy.player.hp = 0;
    }
    const legacyFlee = step(sLegacy, { type: 'COMBAT_FLEE' }, reg);
    expect(legacyFlee.accepted).toBe(true);
    expect(legacyFlee.nextState.player.hp).toBeGreaterThanOrEqual(1);
  });
});
