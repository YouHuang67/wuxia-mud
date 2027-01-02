import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
  type ContentRegistry,
  type WeaponType,
} from '@wuxia/content-schema';
import { describe, expect, it } from 'vitest';
import { chooseBestCombatDecision } from '../src/auto.js';
import { resolveWallIdleInPlace } from '../src/clock.js';
import { applyCombatGrowthInPlace, summarizeCombatStatuses } from '../src/combat.js';
import { applyEffectsInPlace, giveItemInPlace } from '../src/effects.js';
import { selectEndingSummary } from '../src/ending.js';
import { createNewGame, step } from '../src/engine.js';
import { CUSTOM_WEAPON_ITEM_ID } from '../src/forge.js';
import { computeSkillUpgradeThreshold } from '../src/formulas.js';
import { buildEnergyPlusCycle } from '../src/index.js';
import { parseTextCommand } from '../src/parser.js';
import {
  selectCharacterTextSheet,
  selectDialogueTextFrame,
  selectSkillsTextList,
} from '../src/queries.js';
import {
  deserializeSaveEnvelope,
  reconcileStateWithRegistry,
  serializeSaveEnvelope,
} from '../src/save.js';
import { cloneState } from '../src/state-utils.js';
import { derivePlayerStats, syncPlayerDerivedCaps } from '../src/stats.js';
import { createMockBundle } from './fixtures.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(__dirname, '../../content-schema/dist/wuxia-world.bundle.json');
const ANPING_DEMO_BUNDLE_PATH = path.resolve(__dirname, '../../content-schema/dist/anping-demo.bundle.json');
const ANPING_DEMO_FROZEN_SHA256 = 'bbe50409ecedd22a8b3374c32732b2bcd81912ed871b691e52cb15b646038cb6';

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

function advanceToChoices(
  state: ReturnType<typeof createNewGame>,
  reg: ContentRegistry,
): ReturnType<typeof createNewGame> {
  let cur = state;
  for (let i = 0; i < 8; i += 1) {
    const vm = selectDialogueTextFrame(cur, reg);
    if (!vm || !vm.hasMoreLines) break;
    cur = step(cur, { type: 'ADVANCE_DIALOGUE' }, reg).nextState;
  }
  return cur;
}

describe('v1.1.0 Wave 2.5 — Engine 10 Deep Bugfixes (#868)', () => {
  it('P0-1: simultaneous round-end poison duel victory floors player.hp >= 1 (killable & non-killable) and reconcile repairs legacy 0-HP saves', () => {
    const reg = createConfiguredRegistry((b) => {
      const base = b.npcs[0]!;
      b.npcs.push({
        ...base,
        id: 'npc_nonkillable_poison',
        name: '毒试桩',
        killable: false,
      });
      b.nodes[0]!.npcs.push('npc_nonkillable_poison');
    });

    const killableNpc = reg.npcs.find((n) => n.killable)!;
    const baseState = createNewGame(
      { name: '沈默', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11001 },
      reg,
    );

    // 1A) Killable NPC simultaneous poison to 0 HP -> post_combat_choice keeps player.hp === 1
    const sKillable = cloneState(baseState);
    sKillable.player.hp = 10;
    sKillable.activeCombat = {
      enemyId: killableNpc.id,
      mode: 'duel',
      round: 3,
      turn: 'player',
      phase: 'active',
      enemyHp: 10,
      enemyMaxHp: 100,
      enemyFullHp: 100,
      enemyFp: 0,
      enemyMaxFp: 0,
      enemyFpPlus: 0,
      playerStunRounds: 1,
      enemyStunRounds: 1,
      playerCooldowns: {},
      escapeFailCount: 0,
      usedItemThisRound: false,
      switchedSkillThisRound: false,
      activeStatuses: [
        { id: 'player:poison', side: 'player', kind: 'poison', delta: 20, remainingRounds: 1 },
        { id: 'enemy:poison', side: 'enemy', kind: 'poison', delta: 20, remainingRounds: 1 },
      ],
    };
    const rChoice = step(sKillable, { type: 'COMBAT_ATTACK' }, reg);
    expect(rChoice.accepted).toBe(true);
    expect(rChoice.nextState.activeCombat?.phase).toBe('post_combat_choice');
    expect(rChoice.nextState.player.hp).toBe(1);

    const rSpare = step(rChoice.nextState, { type: 'COMBAT_POST_CHOICE', decision: 'spare' }, reg);
    expect(rSpare.accepted).toBe(true);
    expect(rSpare.nextState.activeCombat).toBeNull();
    expect(rSpare.nextState.player.hp).toBe(1);

    // Also guard direct post_combat_choice with legacy hp === 0
    const sLegacyChoice = cloneState(rChoice.nextState);
    sLegacyChoice.player.hp = 0;
    const rKill = step(sLegacyChoice, { type: 'COMBAT_POST_CHOICE', decision: 'kill' }, reg);
    expect(rKill.accepted).toBe(true);
    expect(rKill.nextState.player.hp).toBe(1);

    // 1B) Non-killable NPC direct duel win -> exits combat with player.hp === 1
    const sNonKill = cloneState(baseState);
    sNonKill.player.hp = 10;
    sNonKill.activeCombat = {
      ...sKillable.activeCombat,
      enemyId: 'npc_nonkillable_poison',
      activeStatuses: [
        { id: 'player:poison', side: 'player', kind: 'poison', delta: 20, remainingRounds: 1 },
        { id: 'enemy:poison', side: 'enemy', kind: 'poison', delta: 20, remainingRounds: 1 },
      ],
    };
    const rDirect = step(sNonKill, { type: 'COMBAT_ATTACK' }, reg);
    expect(rDirect.accepted).toBe(true);
    expect(rDirect.nextState.activeCombat).toBeNull();
    expect(rDirect.nextState.player.hp).toBe(1);

    // 1C) reconcileStateWithRegistry repairs legacy out-of-combat / post_combat_choice hp === 0 saves
    const brokenOut = cloneState(baseState);
    brokenOut.activeCombat = null;
    brokenOut.player.hp = 0;
    expect(reconcileStateWithRegistry(brokenOut, reg).player.hp).toBe(1);

    const brokenPost = cloneState(rChoice.nextState);
    brokenPost.player.hp = 0;
    expect(reconcileStateWithRegistry(brokenPost, reg).player.hp).toBe(1);

    // ADV-W25-P2-01: malformed active-combat hp === 0 save also floors to 1
    const brokenActive = cloneState(sKillable);
    brokenActive.player.hp = 0;
    expect(reconcileStateWithRegistry(brokenActive, reg).player.hp).toBe(1);
  });

  it('P1-1: hits === 0 enemy-debuff moves (act_xuanying_miyan) are cast by both enemy AI and player auto-combat', () => {
    const world = loadWorldRegistry();

    // Enemy AI test: 谢无影 (master AI with skill_xuanying_cangming_force -> act_xuanying_miyan)
    // Round 1 uses act_xuanying_sandie (score 242.8 > 185); subsequent rounds cast act_xuanying_miyan (score 185)
    let enemyCastMiyan = false;
    for (let seed = 11010; seed < 11025 && !enemyCastMiyan; seed += 1) {
      let st = createNewGame(
        { name: '探招客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed },
        world,
      );
      st.currentNodeId = 'xuanying_hall';
      st.player.hp = 20_000;
      st.player.maxhp = 20_000;
      st.player.fullHp = 20_000;
      st.activeCombat = {
        enemyId: 'npc_p3_xuanying_xie_wuying',
        mode: 'spar',
        round: 1,
        turn: 'player',
        phase: 'active',
        enemyHp: 20_000,
        enemyMaxHp: 20_000,
        enemyFullHp: 20_000,
        enemyFp: 1500,
        enemyMaxFp: 1500,
        enemyFpPlus: 0,
        playerStunRounds: 1,
        enemyStunRounds: 0,
        playerCooldowns: {},
        enemyCooldowns: {},
        escapeFailCount: 0,
        usedItemThisRound: false,
        switchedSkillThisRound: false,
      };
      for (let t = 0; t < 6 && st.activeCombat && !enemyCastMiyan; t += 1) {
        st.activeCombat.playerStunRounds = 1;
        const res = step(st, { type: 'COMBAT_ATTACK' }, world);
        st = res.nextState;
        if (
          blockText(res.textBlocks).includes('迷烟障目') &&
          st.activeCombat?.activeStatuses?.some((s) => s.id === 'player:hit:neg')
        ) {
          enemyCastMiyan = true;
        }
      }
    }
    expect(enemyCastMiyan).toBe(true);

    // Player auto-combat test
    const pst = createNewGame(
      { name: '玄影徒', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11050 },
      world,
    );
    pst.currentNodeId = 'xuanying_hall';
    pst.player.skills['basic_force'] = { level: 100, progress: 0 };
    pst.player.skills['skill_xuanying_cangming_force'] = { level: 100, progress: 0 };
    pst.player.equippedSkills.force = 'skill_xuanying_cangming_force';
    pst.player.maxfp = 1000;
    pst.player.fp = 1000;
    syncPlayerDerivedCaps(pst, world);
    pst.activeCombat = {
      enemyId: 'npc_p3_xuanying_xie_wuying',
      mode: 'spar',
      round: 1,
      turn: 'player',
      phase: 'active',
      enemyHp: 8000,
      enemyMaxHp: 8000,
      enemyFullHp: 8000,
      enemyFp: 500,
      enemyMaxFp: 500,
      enemyFpPlus: 0,
      playerStunRounds: 0,
      enemyStunRounds: 0,
      playerCooldowns: {},
      escapeFailCount: 0,
      usedItemThisRound: false,
      switchedSkillThisRound: false,
    };
    const decFresh = chooseBestCombatDecision(pst, world);
    expect(decFresh).toEqual({ kind: 'special', activeId: 'act_xuanying_miyan', fpPlusOverride: 0 });

    // Once enemy already has both hit:neg and poison, auto-combat does not re-cast act_xuanying_miyan
    pst.activeCombat.activeStatuses = [
      { id: 'enemy:hit:neg', side: 'enemy', kind: 'hit', delta: -20, remainingRounds: 2 },
      { id: 'enemy:poison', side: 'enemy', kind: 'poison', delta: 24, remainingRounds: 2 },
    ];
    const decAlready = chooseBestCombatDecision(pst, world);
    expect(decAlready.kind === 'special' ? decAlready.activeId : '').not.toBe('act_xuanying_miyan');
  });

  it('P1-2: upsertCombatStatus separates positive and negative buckets so self hit buff never extends enemy hit debuff', () => {
    const world = loadWorldRegistry();
    const st = createNewGame(
      { name: '赤莲客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11060 },
      world,
    );
    st.currentNodeId = 'anping_wuguan';
    st.player.skills['basic_force'] = { level: 100, progress: 0 };
    st.player.skills['skill_chilian_huyuan_force'] = { level: 100, progress: 0 };
    st.player.equippedSkills.force = 'skill_chilian_huyuan_force';
    st.player.maxfp = 1000;
    st.player.fp = 1000;
    syncPlayerDerivedCaps(st, world);
    st.activeCombat = {
      enemyId: 'npc_wu_instructor',
      mode: 'spar',
      round: 1,
      turn: 'player',
      phase: 'active',
      enemyHp: 5000,
      enemyMaxHp: 5000,
      enemyFullHp: 5000,
      enemyFp: 0,
      enemyMaxFp: 0,
      enemyFpPlus: 0,
      playerStunRounds: 0,
      enemyStunRounds: 1,
      playerCooldowns: {},
      escapeFailCount: 0,
      usedItemThisRound: false,
      switchedSkillThisRound: false,
      activeStatuses: [
        { id: 'player:hit:neg', side: 'player', kind: 'hit', delta: -20, remainingRounds: 1 },
      ],
    };

    // Cast act_chilian_chiyan (consumes_turn: false, self hit +16 for 3 rounds)
    const rBuff = step(st, { type: 'COMBAT_SPECIAL', activeId: 'act_chilian_chiyan' }, world);
    expect(rBuff.accepted).toBe(true);
    const statusesAfterBuff = rBuff.nextState.activeCombat?.activeStatuses ?? [];
    const negHit = statusesAfterBuff.find((s) => s.id === 'player:hit:neg');
    const posHit = statusesAfterBuff.find((s) => s.id === 'player:hit');
    expect(negHit?.delta).toBe(-20);
    expect(negHit?.remainingRounds).toBe(1); // NOT extended to 3!
    expect(posHit?.delta).toBe(16);
    expect(posHit?.remainingRounds).toBe(3);
    expect(summarizeCombatStatuses(statusesAfterBuff, 'player').hitDelta).toBe(-4);

    // Advance 1 round -> debuff expires cleanly while +16 buff persists!
    const rTurn = step(rBuff.nextState, { type: 'COMBAT_ATTACK' }, world);
    expect(rTurn.accepted).toBe(true);
    expect(summarizeCombatStatuses(rTurn.nextState.activeCombat?.activeStatuses, 'player').hitDelta).toBe(16);
  });

  it('P1-3: leveling hp_cap_bonus skill (skill_chilian_xiayi_lore 79->80+) via learn, learn_skill effect, and combat growth causes zero fake internal injury', () => {
    const world = loadWorldRegistry();
    const mkChilian = () => {
      const s = createNewGame(
        { name: '侠义士', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11070 },
        world,
      );
      s.currentNodeId = 'chilian_square';
      s.player.sectId = 'sect_chilian';
      s.player.age = 22;
      s.player.exp = 500_000;
      s.player.potential = 500;
      s.player.skills['basic_force'] = { level: 100, progress: 0 };
      s.player.skills['skill_chilian_huyuan_force'] = { level: 100, progress: 0 };
      s.player.equippedSkills.force = 'skill_chilian_huyuan_force';
      s.player.skills['skill_chilian_xiayi_lore'] = {
        level: 79,
        progress: computeSkillUpgradeThreshold(79) - 1,
      };
      syncPlayerDerivedCaps(s, world);
      s.player.maxhp = s.player.fullHp;
      s.player.hp = s.player.fullHp;
      return s;
    };

    // 3A) LEARN_SKILL (cultivation hot loop)
    const sLearn = mkChilian();
    const oldFull = derivePlayerStats(sLearn.player, world).fullHp;
    const rLearn = step(
      sLearn,
      { type: 'LEARN_SKILL', npcId: 'npc_p3_chilian_fang_zhishi', skillId: 'skill_chilian_xiayi_lore' },
      world,
    );
    expect(rLearn.accepted).toBe(true);
    expect(rLearn.nextState.player.skills['skill_chilian_xiayi_lore']?.level).toBe(80);
    const newFullLearn = derivePlayerStats(rLearn.nextState.player, world).fullHp;
    expect(newFullLearn).toBeGreaterThan(oldFull);
    expect(rLearn.nextState.player.maxhp).toBe(newFullLearn);
    expect(rLearn.nextState.player.hp).toBe(newFullLearn);
    // Free meditation must NOT be blocked by fake internal injury
    const rMed = step(rLearn.nextState, { type: 'MEDITATE_FP' }, world);
    expect(rMed.accepted).toBe(true);

    // 3B) learn_skill effect
    const sEff = mkChilian();
    applyEffectsInPlace(sEff, [{ type: 'learn_skill', skill_id: 'skill_chilian_xiayi_lore', level: 85 }], world, []);
    const newFullEff = derivePlayerStats(sEff.player, world).fullHp;
    expect(newFullEff).toBeGreaterThan(oldFull);
    expect(sEff.player.maxhp).toBe(newFullEff);
    expect(sEff.player.hp).toBe(newFullEff);

    // 3C) Combat growth
    const sGrow = mkChilian();
    const targetNpc = world.getNpc('npc_p3_chilian_fang_zhishi')!;
    applyCombatGrowthInPlace(
      sGrow,
      targetNpc,
      'duel',
      'duel_win',
      {
        playerActions: 5,
        roundsFought: 5,
        directHitsLanded: 5,
        piercedHits: 5,
        directDamageDealt: 1000,
        internalInjuryDealt: 100,
        usedSkills: { skill_chilian_xiayi_lore: 5 },
      },
      targetNpc.combat_stats.full_hp,
      world,
    );
    if ((sGrow.player.skills['skill_chilian_xiayi_lore']?.level ?? 79) >= 80) {
      const newFullGrow = derivePlayerStats(sGrow.player, world).fullHp;
      expect(sGrow.player.maxhp).toBe(newFullGrow);
      expect(sGrow.player.hp).toBe(newFullGrow);
    } else {
      // Knowledge skills are excluded from combat growth; verify with a mock martial skill having hp_cap_bonus
      const mockReg = createConfiguredRegistry((b) => {
        b.skills[0]!.hp_cap_bonus = { min_level: 10, min_age: 14, divisor: 1 };
      });
      const sm = createNewGame(
        { name: '练体客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11071 },
        mockReg,
      );
      const skId = mockReg.skills[0]!.id;
      sm.player.exp = 100_000;
      sm.player.skills[skId] = { level: 9, progress: computeSkillUpgradeThreshold(9) - 1 };
      syncPlayerDerivedCaps(sm, mockReg);
      sm.player.maxhp = sm.player.fullHp;
      sm.player.hp = sm.player.fullHp;
      const beforeFull = sm.player.fullHp;
      const mockNpc = mockReg.npcs[0]!;
      applyCombatGrowthInPlace(
        sm,
        mockNpc,
        'duel',
        'duel_win',
        {
          playerActions: 5,
          roundsFought: 5,
          directHitsLanded: 5,
          piercedHits: 5,
          directDamageDealt: 500,
          internalInjuryDealt: 50,
          usedSkills: { [skId]: 8 },
        },
        mockNpc.combat_stats.full_hp,
        mockReg,
      );
      expect(sm.player.skills[skId]!.level).toBe(10);
      expect(sm.player.fullHp).toBeGreaterThan(beforeFull);
      expect(sm.player.maxhp).toBe(sm.player.fullHp);
      expect(sm.player.hp).toBe(sm.player.fullHp);
    }

    // 3D) ADV-W25-P2-02: STUDY_MANUAL leveling an hp_cap_bonus skill causes zero fake internal injury
    const manReg = createConfiguredRegistry((b) => {
      const targetSk = b.skills.find((sk) => !sk.is_basic) ?? b.skills[0]!;
      targetSk.hp_cap_bonus = { min_level: 10, min_age: 14, divisor: 1 };
      b.items.push({
        id: 'item_test_hp_manual',
        name: '炼体古卷',
        desc: '记载炼体固元之法的测试古卷。',
        type: 'manual',
        key_item: false,
        stackable: false,
        price: 0,
        droppable: false,
        sellable: false,
        burnable: false,
        usable_in_combat: false,
        usable_out_of_combat: false,
        consumable: false,
        equip_slot: null,
        weapon_type: null,
        manual_skills: [
          {
            skill_id: targetSk.id,
            min_literacy: 1,
            max_level: 20,
          },
        ],
      });
    });
    const manSkId = (manReg.skills.find((sk) => !sk.is_basic) ?? manReg.skills[0]!).id;
    const sMan = createNewGame(
      { name: '读卷客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11072 },
      manReg,
    );
    sMan.player.exp = 100_000;
    sMan.player.potential = 200;
    sMan.player.skills['skill_literacy'] = { level: 10, progress: 0 };
    sMan.player.skills[manSkId] = { level: 9, progress: computeSkillUpgradeThreshold(9) - 1 };
    giveItemInPlace(sMan, 'item_test_hp_manual', 1, manReg);
    syncPlayerDerivedCaps(sMan, manReg);
    sMan.player.maxhp = sMan.player.fullHp;
    sMan.player.hp = sMan.player.fullHp;
    const beforeManFull = sMan.player.fullHp;
    const rMan = step(sMan, { type: 'STUDY_MANUAL', itemId: 'item_test_hp_manual', maxSteps: 1 }, manReg);
    expect(rMan.accepted).toBe(true);
    expect(rMan.nextState.player.skills[manSkId]?.level).toBe(10);
    expect(rMan.nextState.player.fullHp).toBeGreaterThan(beforeManFull);
    expect(rMan.nextState.player.maxhp).toBe(rMan.nextState.player.fullHp);
    expect(rMan.nextState.player.hp).toBe(rMan.nextState.player.fullHp);
  });

  it('P1-4: auto-combat duel survival soft-pauses on 1-FP low HP and tiny-gap severe injury, and guards non-lethal self_hp_cost_pct', () => {
    const world = loadWorldRegistry();
    const mkDuel = () => {
      const s = createNewGame(
        { name: '慎战者', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11080 },
        world,
      );
      s.currentNodeId = 'shuanglang_cove';
      s.player.skills['basic_unarmed'] = { level: 120, progress: 0 };
      s.player.skills['skill_xiaoyao_chisha_claw'] = { level: 120, progress: 0 };
      s.player.skills['basic_force'] = { level: 120, progress: 0 };
      s.player.skills['skill_guiyuan_force'] = { level: 120, progress: 0 };
      s.player.equippedSkills.unarmed = 'skill_xiaoyao_chisha_claw';
      s.player.equippedSkills.force = 'skill_guiyuan_force';
      s.player.maxfp = 2000;
      syncPlayerDerivedCaps(s, world);
      s.activeCombat = {
        enemyId: 'npc_p3_liuling_shuanglang_chief',
        mode: 'duel',
        round: 2,
        turn: 'player',
        phase: 'active',
        enemyHp: 9000,
        enemyMaxHp: 9000,
        enemyFullHp: 9000,
        enemyFp: 500,
        enemyMaxFp: 500,
        enemyFpPlus: 0,
        playerStunRounds: 0,
        enemyStunRounds: 0,
        playerCooldowns: {},
        escapeFailCount: 0,
        usedItemThisRound: false,
        switchedSkillThisRound: false,
      };
      return s;
    };

    // 4A) 15% HP + 1 FP -> MUST soft_pause (cannot bypass 30% threshold with 1 FP)
    const sLowFp = mkDuel();
    sLowFp.player.maxhp = sLowFp.player.fullHp;
    sLowFp.player.hp = Math.floor(sLowFp.player.fullHp * 0.15);
    sLowFp.player.fp = 1;
    expect(chooseBestCombatDecision(sLowFp, world).kind).toBe('soft_pause');

    // 4B) Heavy internal injury (maxhp = 25% fullHp, hp = maxhp - 2, fp = 500) -> MUST soft_pause (not inhale +2 HP)
    const sInj = mkDuel();
    sInj.player.maxhp = Math.floor(sInj.player.fullHp * 0.25);
    sInj.player.hp = sInj.player.maxhp - 2;
    sInj.player.fp = 500;
    expect(chooseBestCombatDecision(sInj, world).kind).toBe('soft_pause');

    // 4C) 31% HP -> MUST skip non-lethal self_hp_cost_pct move (act_chisha_ranmai costs 8% fullHp -> 23% <= 30%)
    const sSelfCost = mkDuel();
    sSelfCost.player.maxhp = sSelfCost.player.fullHp;
    sSelfCost.player.hp = Math.ceil(sSelfCost.player.fullHp * 0.31);
    sSelfCost.player.fp = 2000;
    // Set hp = 46% would not trigger inhale; at 31% with full fp it would inhale first, so set maxhp === hp (no inhale possible!)
    // Actually when hp = 31% fullHp and maxhp = hp (internal injury down to 31%), inhale cannot run, testing self_hp_cost_pct guard directly!
    sSelfCost.player.maxhp = sSelfCost.player.hp;
    const decSelfCost = chooseBestCombatDecision(sSelfCost, world);
    expect(decSelfCost.kind === 'special' ? decSelfCost.activeId : '').not.toBe('act_chisha_ranmai');
  });

  it('P1-5: bounty generation uses anti-strip floors so stripping gear and unequipping skills never spawns weak targets', () => {
    const world = loadWorldRegistry();
    const issuerNpc = world.npcs.find((n) => n.bounty_board === 'righteous')!;
    const issuerNode = world.nodes.find((n) => n.npcs.includes(issuerNpc.id))!;
    const mkRich = () => {
      const s = createNewGame(
        { name: '捕快友', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11090 },
        world,
      );
      s.currentNodeId = issuerNode.id;
      s.player.exp = 1_000_000;
      s.player.morals = 180;
      s.player.skills['basic_sword'] = { level: 180, progress: 0 };
      s.player.skills['skill_xuanzhen_liangyi_sword'] = { level: 180, progress: 0 };
      s.player.skills['basic_dodge'] = { level: 180, progress: 0 };
      s.player.skills['skill_xuanzhen_tayun_step'] = { level: 180, progress: 0 };
      s.player.skills['basic_parry'] = { level: 180, progress: 0 };
      s.player.equippedSkills.weapon = 'skill_xuanzhen_liangyi_sword';
      s.player.equippedSkills.dodge = 'skill_xuanzhen_tayun_step';
      s.player.equippedSkills.parry = 'skill_xuanzhen_liangyi_sword';
      giveItemInPlace(s, 'item_weapon_hanmei_sword', 1, world);
      giveItemInPlace(s, 'item_armor_chain_shirt', 1, world);
      s.player.equippedGear.weapon = 'item_weapon_hanmei_sword';
      s.player.equippedGear.clothes = 'item_armor_chain_shirt';
      syncPlayerDerivedCaps(s, world);
      return s;
    };

    const sArmed = mkRich();
    const rArmed = step(sArmed, { type: 'ACCEPT_BOUNTY', npcId: issuerNpc.id }, world);
    expect(rArmed.accepted).toBe(true);
    const bArmed = rArmed.nextState.activeBounty!;

    const sStripped = mkRich();
    sStripped.player.equippedGear.weapon = null;
    sStripped.player.equippedGear.clothes = null;
    sStripped.player.equippedSkills.weapon = null;
    sStripped.player.equippedSkills.dodge = null;
    sStripped.player.equippedSkills.parry = null;
    syncPlayerDerivedCaps(sStripped, world);
    const rStripped = step(sStripped, { type: 'ACCEPT_BOUNTY', npcId: issuerNpc.id }, world);
    expect(rStripped.accepted).toBe(true);
    const bStripped = rStripped.nextState.activeBounty!;

    expect(bStripped.scaledEffLv).toBe(bArmed.scaledEffLv);
    expect(bStripped.scaledAtk).toBe(bArmed.scaledAtk);
    expect(bStripped.scaledPdef).toBe(bArmed.scaledPdef);
    expect(bStripped.scaledEffLv).toBeGreaterThanOrEqual(150);

    // ADV-W25-P1-01: pure-unarmed build carrying undroppable forged sword + unlearned heavy staff does NOT inflate scaledAtk
    const mkUnarmed = () => {
      const s = createNewGame(
        { name: '空手侠', gender: 1, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11091 },
        world,
      );
      s.currentNodeId = issuerNode.id;
      s.player.exp = 800_000;
      s.player.morals = 180;
      s.player.equippedGear.weapon = null;
      s.player.skills['basic_unarmed'] = { level: 180, progress: 0 };
      s.player.skills['skill_huajian_zhemei_hand'] = { level: 180, progress: 0 };
      s.player.skills['basic_dodge'] = { level: 180, progress: 0 };
      s.player.skills['skill_huajian_jingdie_step'] = { level: 180, progress: 0 };
      s.player.skills['basic_parry'] = { level: 180, progress: 0 };
      s.player.skills['basic_sword'] = { level: 60, progress: 0 };
      s.player.equippedSkills.unarmed = 'skill_huajian_zhemei_hand';
      s.player.equippedSkills.dodge = 'skill_huajian_jingdie_step';
      s.player.equippedSkills.parry = 'skill_huajian_zhemei_hand';
      syncPlayerDerivedCaps(s, world);
      return s;
    };
    const rUnarmedClean = step(mkUnarmed(), { type: 'ACCEPT_BOUNTY', npcId: issuerNpc.id }, world);
    expect(rUnarmedClean.accepted).toBe(true);
    const sUnarmedHeavyBag = mkUnarmed();
    sUnarmedHeavyBag.player.customWeapon = {
      id: CUSTOM_WEAPON_ITEM_ID,
      weaponType: 'sword',
      baseName: '旧剑',
      prefixIndex: 0,
      prefixName: '青锋',
      infixKind: 'zhuixing',
      infixName: '追星',
      infixValue: 18,
      suffixStat: 'agi',
      suffixValue: 4,
      atk: 135,
      reforgeCount: 0,
    };
    sUnarmedHeavyBag.inventory.push({ itemId: CUSTOM_WEAPON_ITEM_ID, quantity: 1 });
    giveItemInPlace(sUnarmedHeavyBag, 'item_weapon_panlong_staff', 1, world);
    const rUnarmedHeavy = step(sUnarmedHeavyBag, { type: 'ACCEPT_BOUNTY', npcId: issuerNpc.id }, world);
    expect(rUnarmedHeavy.accepted).toBe(true);
    expect(rUnarmedHeavy.nextState.activeBounty!.scaledAtk).toBe(rUnarmedClean.nextState.activeBounty!.scaledAtk);
  });

  it('P1-6: skill_huajian_zhuyan_art never regresses high-realm (r=49) apparentAge and matches between character sheet and ending summary', () => {
    const world = loadWorldRegistry();

    // High realm r=49 with facePassiveBonus (+15): stays 貌若22岁·返璞归真 (never regresses to 28)
    const sTop = createNewGame(
      { name: '返璞客', gender: 1, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11100 },
      world,
    );
    sTop.player.age = 60;
    sTop.player.equippedGear.weapon = null;
    sTop.player.skills['basic_unarmed'] = { level: 255, progress: 0 };
    sTop.player.skills['skill_huajian_zhemei_hand'] = { level: 255, progress: 0 };
    sTop.player.skills['basic_dodge'] = { level: 255, progress: 0 };
    sTop.player.skills['skill_huajian_jingdie_step'] = { level: 255, progress: 0 };
    sTop.player.skills['basic_parry'] = { level: 255, progress: 0 };
    sTop.player.skills['skill_huajian_zhuyan_art'] = { level: 150, progress: 0 };
    sTop.player.equippedSkills.unarmed = 'skill_huajian_zhemei_hand';
    sTop.player.equippedSkills.dodge = 'skill_huajian_jingdie_step';
    sTop.player.equippedSkills.parry = 'skill_huajian_zhemei_hand';
    const sheetTop = selectCharacterTextSheet(sTop, world);
    const endingTop = selectEndingSummary(sTop, 'ending_neutral', world);
    expect(sheetTop.realmIndex).toBe(49);
    expect(sheetTop.apparentAge).toBe(22);
    expect(sheetTop.ageDisplayText).toContain('貌若22岁·返璞归真');
    expect(endingTop.ageDisplayText).toBe(sheetTop.ageDisplayText);

    // Mid-high realm r=30 with facePassiveBonus (+15): locks at 28 on BOTH character sheet and ending summary
    const sMid = cloneState(sTop);
    for (const k of ['basic_unarmed', 'skill_huajian_zhemei_hand', 'basic_dodge', 'skill_huajian_jingdie_step', 'basic_parry']) {
      sMid.player.skills[k] = { level: 150, progress: 0 };
    }
    const sheetMid = selectCharacterTextSheet(sMid, world);
    const endingMid = selectEndingSummary(sMid, 'ending_neutral', world);
    expect(sheetMid.realmIndex).toBeGreaterThanOrEqual(28);
    expect(sheetMid.realmIndex).toBeLessThan(43);
    expect(sheetMid.apparentAge).toBe(28);
    expect(sheetMid.ageDisplayText).toContain('貌若28岁·驻颜不老');
    expect(endingMid.ageDisplayText).toBe(sheetMid.ageDisplayText);
  });

  it('P1-7: selectSkillsTextList surfaces parry mismatchWarning even when same unarmed skill is equipped in unarmed slot first', () => {
    const world = loadWorldRegistry();
    const st = createNewGame(
      { name: '持剑拳师', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11110 },
      world,
    );
    st.player.skills['basic_unarmed'] = { level: 40, progress: 0 };
    st.player.skills['skill_wuguan_changquan'] = { level: 40, progress: 0 };
    st.player.equippedSkills.unarmed = 'skill_wuguan_changquan';
    st.player.equippedSkills.parry = 'skill_wuguan_changquan';
    giveItemInPlace(st, 'item_long_sword', 1, world);
    st.player.equippedGear.weapon = 'item_long_sword';
    syncPlayerDerivedCaps(st, world);

    const list = selectSkillsTextList(st, world);
    const changquan = list.find((item) => item.skillId === 'skill_wuguan_changquan');
    expect(changquan?.mismatchWarning).toContain('手持兵刃时无法用空手武功招架');
  });

  it('P2-1: max_rounds_draw settles only after a full round (not mid-round after consumes_turn: false move)', () => {
    const world = loadWorldRegistry();
    const st = createNewGame(
      { name: '久战客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11120 },
      world,
    );
    st.currentNodeId = 'anping_wuguan';
    st.player.skills['basic_force'] = { level: 100, progress: 0 };
    st.player.skills['skill_xiaoyao_yangyuan_force'] = { level: 100, progress: 0 };
    st.player.equippedSkills.force = 'skill_xiaoyao_yangyuan_force';
    st.player.maxfp = 500;
    st.player.fp = 500;
    syncPlayerDerivedCaps(st, world);
    st.activeCombat = {
      enemyId: 'npc_wu_instructor',
      mode: 'spar',
      round: world.balance.combat.max_rounds_draw,
      turn: 'player',
      phase: 'active',
      enemyHp: 5000,
      enemyMaxHp: 5000,
      enemyFullHp: 5000,
      enemyFp: 0,
      enemyMaxFp: 0,
      enemyFpPlus: 0,
      playerStunRounds: 0,
      enemyStunRounds: 0,
      playerCooldowns: {},
      escapeFailCount: 0,
      usedItemThisRound: false,
      switchedSkillThisRound: false,
    };

    // Free action on round 200 must NOT prematurely draw
    const rFree = step(st, { type: 'COMBAT_SPECIAL', activeId: 'act_taihe_guiyuan' }, world);
    expect(rFree.accepted).toBe(true);
    expect(rFree.nextState.activeCombat).not.toBeNull();
    expect(rFree.nextState.activeCombat?.round).toBe(world.balance.combat.max_rounds_draw);

    // Completing the full round via attack -> enemy turn -> bookkeeping settles draw cleanly
    const rFull = step(rFree.nextState, { type: 'COMBAT_ATTACK' }, world);
    expect(rFull.accepted).toBe(true);
    expect(rFull.nextState.activeCombat).toBeNull();
    expect(blockText(rFull.textBlocks)).toContain(`逾 ${world.balance.combat.max_rounds_draw} 合`);
  });

  it('P2-2: resolveWallIdleInPlace only prints 离线不限时 when offline_cap_sec <= 0', () => {
    const cappedReg = createConfiguredRegistry((b) => {
      b.balance.clock.offline_cap_sec = 3600;
    });
    const sCapped = createNewGame(
      { name: '限时客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11130 },
      cappedReg,
    );
    const rCapped = resolveWallIdleInPlace(sCapped, { elapsedSec: 600, quiet: false }, cappedReg);
    expect(rCapped.accepted).toBe(true);
    const cappedText = blockText(rCapped.textBlocks);
    expect(cappedText).not.toContain('离线不限时');
    expect(cappedText).not.toContain('（）');

    const world = loadWorldRegistry();
    const sUnlimited = createNewGame(
      { name: '自由客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11131 },
      world,
    );
    const rUnlimited = resolveWallIdleInPlace(sUnlimited, { elapsedSec: 600, quiet: false }, world);
    expect(rUnlimited.accepted).toBe(true);
    expect(blockText(rUnlimited.textBlocks)).toContain('离线不限时');
  });

  it('Wave 2.5 R2 hardening: parser/forge prototype injection, clear_combat_status polarity, and buildEnergyPlusCycle export', () => {
    const world = loadWorldRegistry();
    const smith = world.npcs.find((n) => n.forge_smith)!;
    const smithNode = world.nodes.find((n) => n.npcs.includes(smith.id))!;

    // W25-ENG-P2-01: prototype property names are rejected by parser & forge/reforge without gold loss or save corruption
    const st = createNewGame(
      { name: '铸剑客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11140 },
      world,
    );
    st.currentNodeId = smithNode.id;
    st.player.exp = 300_000;
    st.player.gold = 50_000;
    st.flags['flag_p3_jianlu_trial_done'] = true;

    expect(parseTextCommand('铸剑 constructor 青霜', st, world).ok).toBe(false);
    expect(parseTextCommand('toString', st, world).ok).toBe(false);
    expect(parseTextCommand('__proto__', st, world).ok).toBe(false);

    const rBadForge = step(
      st,
      { type: 'FORGE_CUSTOM_WEAPON', npcId: smith.id, weaponType: 'constructor' as unknown as WeaponType, baseName: '青霜' },
      world,
    );
    expect(rBadForge.accepted).toBe(false);
    expect(rBadForge.nextState.player.gold).toBe(50_000);
    expect(rBadForge.nextState.player.customWeapon ?? null).toBeNull();
    expect(
      deserializeSaveEnvelope(
        serializeSaveEnvelope(rBadForge.nextState, {
          slotId: 'slot_r2',
          contentHash: world.contentHash,
          savedAtIso: '2027-01-01T00:00:00.000Z',
        }),
      ).ok,
    ).toBe(true);

    const sHasWpn = cloneState(st);
    sHasWpn.player.customWeapon = {
      id: CUSTOM_WEAPON_ITEM_ID,
      weaponType: 'sword',
      baseName: '青霜',
      prefixIndex: 1,
      prefixName: '冷月',
      infixKind: 'zhuixing',
      infixName: '追星',
      infixValue: 10,
      suffixStat: 'agi',
      suffixValue: 2,
      atk: 80,
      reforgeCount: 0,
    };
    const rBadReforge = step(
      sHasWpn,
      { type: 'REFORGE_CUSTOM_WEAPON', npcId: smith.id, weaponType: 'toString' as unknown as WeaponType },
      world,
    );
    expect(rBadReforge.accepted).toBe(false);
    expect(rBadReforge.nextState.player.gold).toBe(50_000);

    // W25-ENG-P2-03: clear_combat_status with explicit status/statuses only clears negative debuffs, keeping positive buffs
    const mkStatusState = () => {
      const s = cloneState(st);
      s.activeCombat = {
        enemyId: 'npc_wu_instructor',
        mode: 'spar',
        round: 2,
        turn: 'player',
        phase: 'active',
        enemyHp: 500,
        enemyMaxHp: 500,
        enemyFullHp: 500,
        enemyFp: 0,
        enemyMaxFp: 0,
        enemyFpPlus: 0,
        playerStunRounds: 0,
        enemyStunRounds: 0,
        playerCooldowns: {},
        escapeFailCount: 0,
        usedItemThisRound: false,
        switchedSkillThisRound: false,
        activeStatuses: [
          { id: 'player:hit', side: 'player', kind: 'hit', delta: 16, remainingRounds: 3 },
          { id: 'player:hit:neg', side: 'player', kind: 'hit', delta: -20, remainingRounds: 2 },
          { id: 'player:poison', side: 'player', kind: 'poison', delta: 24, remainingRounds: 2 },
        ],
      };
      return s;
    };
    const sOne = mkStatusState();
    applyEffectsInPlace(sOne, [{ type: 'clear_combat_status', status: 'hit' }], world, []);
    expect(sOne.activeCombat?.activeStatuses?.map((e) => e.id)).toEqual(['player:hit', 'player:poison']);

    const sMulti = mkStatusState();
    applyEffectsInPlace(sMulti, [{ type: 'clear_combat_status', statuses: ['hit', 'poison'] }], world, []);
    expect(sMulti.activeCombat?.activeStatuses?.map((e) => e.id)).toEqual(['player:hit']);

    // ADV-W25-P2-01: buildEnergyPlusCycle exported from public barrel
    const cyc = buildEnergyPlusCycle(20, 60, 'SET_FP_PLUS', '加力');
    expect(cyc.currentValue).toBe(20);
    expect(cyc.currentLabel).toBe('加力·三分');
    expect(cyc.options.map((o) => o.value)).toEqual([0, 20, 40, 60]);
  });
});

describe('v1.1.0 Wave 2.5 — Content 9 Deep Bugfixes (#869, anping-demo frozen)', () => {
  it('verifies anping-demo.bundle.json remains strictly byte-frozen (SHA-256 unchanged)', () => {
    const buf = fs.readFileSync(ANPING_DEMO_BUNDLE_PATH);
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    expect(sha).toBe(ANPING_DEMO_FROZEN_SHA256);
  });

  it('Content P1-1: recover_shenfa_scroll cannot be farmed twice even when bag is full (20/20 -> overflowStash)', () => {
    const world = loadWorldRegistry();
    const st = createNewGame(
      { name: '藏书客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11201 },
      world,
    );
    st.currentNodeId = 'zhenyuan_gate';
    st.npcOverrides['npc_p2_bagua_traitor'] = { defeatedCount: 1 };
    // Fill all 20 inventory slots with non-stackable swords
    st.inventory = Array.from({ length: world.balance.character.max_inventory_slots }, () => ({
      itemId: 'item_long_sword',
      quantity: 1,
    }));

    const rTalk1 = step(st, { type: 'TALK_NPC', npcId: 'npc_p2_bagua_chenbo' }, world);
    expect(rTalk1.accepted).toBe(true);
    const dlg1 = advanceToChoices(rTalk1.nextState, world);
    const frame1 = selectDialogueTextFrame(dlg1, world)!;
    expect(frame1.choices.some((c) => c.choiceId === 'recover_shenfa_scroll' && c.enabled)).toBe(true);

    const rPick = step(dlg1, { type: 'CHOOSE_DIALOGUE', choiceId: 'recover_shenfa_scroll' }, world);
    expect(rPick.accepted).toBe(true);
    expect(rPick.nextState.flags['flag_p2_got_shenfa_scroll']).toBe(true);
    expect(rPick.nextState.overflowStash.some((e) => e.itemId === 'item_manual_shenfa_scroll')).toBe(true);

    const sClosed = step(rPick.nextState, { type: 'END_DIALOGUE' }, world).nextState;
    const rTalk2 = step(sClosed, { type: 'TALK_NPC', npcId: 'npc_p2_bagua_chenbo' }, world);
    const dlg2 = advanceToChoices(rTalk2.nextState, world);
    const frame2 = selectDialogueTextFrame(dlg2, world)!;
    expect(frame2.choices.some((c) => c.choiceId === 'recover_shenfa_scroll')).toBe(false);
  });

  it('Content P1-2: item_rod_frost_jade enables go_fishing and hides rebuy_rod without item_bamboo_rod', () => {
    const world = loadWorldRegistry();
    const st = createNewGame(
      { name: '寒玉钓客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11202 },
      world,
    );
    st.currentNodeId = 'anping_south_pond';
    st.flags['flag_anping_got_rod'] = true;
    giveItemInPlace(st, 'item_rod_frost_jade', 1, world);

    const rTalk = step(st, { type: 'TALK_NPC', npcId: 'npc_anping_old_angler' }, world);
    expect(rTalk.accepted).toBe(true);
    const dlg = advanceToChoices(rTalk.nextState, world);
    const frame = selectDialogueTextFrame(dlg, world)!;
    const goFish = frame.choices.find((c) => c.choiceId === 'go_fishing');
    expect(goFish?.enabled).toBe(true);
    expect(frame.choices.some((c) => c.choiceId === 'rebuy_rod')).toBe(false);

    // Without either rod (and flag_anping_got_rod set), rebuy_rod reappears and go_fishing is disabled
    const stNoRod = cloneState(st);
    stNoRod.inventory = [];
    const rTalk2 = step(stNoRod, { type: 'TALK_NPC', npcId: 'npc_anping_old_angler' }, world);
    const frame2 = selectDialogueTextFrame(advanceToChoices(rTalk2.nextState, world), world)!;
    expect(frame2.choices.some((c) => c.choiceId === 'rebuy_rod')).toBe(true);
    expect(frame2.choices.find((c) => c.choiceId === 'go_fishing')?.enabled).toBe(false);
  });

  it('Content P1-3: Huajian dual elders (promote_su & promote_sang) are mutually exclusive', () => {
    const world = loadWorldRegistry();
    const mkHuajian = (teacherId: string) => {
      const s = createNewGame(
        { name: '花涧弟子', gender: 1, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11203 },
        world,
      );
      s.currentNodeId = 'huajian_pavilion';
      s.player.sectId = 'sect_huajian';
      s.player.teacherId = teacherId;
      s.flags['flag_grad_cur'] = true;
      return s;
    };

    const rSang = step(mkHuajian('npc_p3_huajian_su_wanci'), { type: 'TALK_NPC', npcId: 'npc_p3_huajian_sang_feihong' }, world);
    const frameSang = selectDialogueTextFrame(rSang.nextState, world)!;
    expect(frameSang.choices.some((c) => c.choiceId === 'promote_sang')).toBe(false);

    const rSu = step(mkHuajian('npc_p3_huajian_sang_feihong'), { type: 'TALK_NPC', npcId: 'npc_p3_huajian_su_wanci' }, world);
    const frameSu = selectDialogueTextFrame(rSu.nextState, world)!;
    expect(frameSu.choices.some((c) => c.choiceId === 'promote_su')).toBe(false);
  });

  it('Content P1-4: all 6 sect leader stele duel choices warn honestly of duel risk with requires_confirm and lossless spar hint', () => {
    const world = loadWorldRegistry();
    const targets: Array<[dlgId: string, choiceId: string]> = [
      ['dlg_p3_huajian_li_qingyi', 'duel_li'],
      ['dlg_p3_chilian_yu_canglan', 'duel_yu'],
      ['dlg_p3_xuanying_xie_wuying', 'duel_xie'],
      ['dlg_p2_yuntai_xuanwei', 'p3_duel_xuanwei'],
      ['dlg_p2_bagua_yan_zidian', 'p3_duel_yan'],
      ['dlg_p2_lingxue_bai_chenshuang', 'p3_duel_bai'],
    ];
    for (const [dlgId, choiceId] of targets) {
      const dlg = world.getDialogue(dlgId);
      const choice = dlg?.nodes['start']?.choices.find((c) => c.id === choiceId);
      expect(choice, `${dlgId}:${choiceId}`).toBeDefined();
      expect(choice?.requires_confirm).toBe(true);
      expect(choice?.label).toContain('决斗');
      expect(choice?.label).not.toContain('不伤性命');
      expect(choice?.confirm_warning).toContain('切磋');
    }
  });

  it('Content P1-5: promote_yu aligns with other 5 sect masters (no hidden flag_p3_chilian_trial_done gate)', () => {
    const world = loadWorldRegistry();
    const st = createNewGame(
      { name: '赤莲升师客', gender: 0, innate: { str: 26, agi: 18, int: 18, bon: 18 }, seed: 11205 },
      world,
    );
    st.currentNodeId = 'chilian_hall';
    st.player.sectId = 'sect_chilian';
    st.player.teacherId = 'npc_p3_chilian_tangzhu';
    st.flags['flag_grad_cur'] = true;
    st.player.exp = 120_000;
    st.player.maxfp = 900;
    st.player.skills['skill_chilian_jifeng_staff'] = { level: 100, progress: 0 };
    syncPlayerDerivedCaps(st, world);

    const rTalk = step(st, { type: 'TALK_NPC', npcId: 'npc_p3_chilian_yu_canglan' }, world);
    const dlg = advanceToChoices(rTalk.nextState, world);
    const frame = selectDialogueTextFrame(dlg, world)!;
    const promoteYu = frame.choices.find((c) => c.choiceId === 'promote_yu');
    expect(promoteYu?.enabled).toBe(true);

    const rProm = step(dlg, { type: 'CHOOSE_DIALOGUE', choiceId: 'promote_yu' }, world);
    expect(rProm.accepted).toBe(true);
    expect(rProm.nextState.player.teacherId).toBe('npc_p3_chilian_yu_canglan');
  });

  it('Content P2-2..P2-5: peiyuan confirm, 4 hub descriptions, 4 active descriptions/hit_bonus, ruffian flag & tie_zhenyue unknown gender', () => {
    const world = loadWorldRegistry();

    // P2-2: close_peiyuan_self_used confirm warning mentions 临时存放
    const peiyuanChoice = world
      .getDialogue('dlg_p3_chilian_yishi')
      ?.nodes['start']?.choices.find((c) => c.id === 'close_peiyuan_self_used');
    expect(peiyuanChoice?.requires_confirm).toBe(true);
    expect(peiyuanChoice?.confirm_warning).toContain('临时存放');

    // P2-3: 4 traffic hub node descriptions reflect patched exits
    const northPass = world.getNode('central_north_pass')!;
    expect(northPass.desc).toContain('剑炉谷口');
    expect(northPass.brief_desc).toContain('剑炉谷口');
    expect(northPass.inline_inspectables.some((i) => i.keyword === '北境路碑')).toBe(true);
    expect(world.getNode('central_crossroads')!.desc).toContain('南');
    expect(world.getNode('anping_north_road')!.desc).toContain('北境古道');
    expect(world.getNode('anping_south_pond')!.desc).toContain('中原驿道');

    // P2-4: active move descriptions & act_xuanying_miyan.hit_bonus === 0
    expect(world.getActiveMove('act_lingxue_dianxing')?.move.desc).toContain('定身');
    expect(world.getActiveMove('act_huajian_luoxia')?.move.desc).toContain('定身');
    expect(world.getActiveMove('act_taihe_guiyuan')?.move.desc).toContain('不占出招回合');
    expect(world.getActiveMove('act_xuanying_miyan')?.move.hit_bonus).toBe(0);

    // P2-5a: dlg_evil_ruffian checks flag_got_wuguan_starter (both positive & negative branches on real substring)
    const sRuffFresh = createNewGame(
      { name: '新秀', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11206 },
      world,
    );
    sRuffFresh.currentNodeId = 'anping_north_road';
    const rRuffFresh = step(sRuffFresh, { type: 'TALK_NPC', npcId: 'npc_evil_ruffian' }, world);
    const frameRuffFresh = selectDialogueTextFrame(advanceToChoices(rRuffFresh.nextState, world), world)!;
    expect(frameRuffFresh.visibleLines.join('\n')).toContain('领柄青钢长剑');

    const sRuffDone = cloneState(sRuffFresh);
    sRuffDone.flags['flag_got_wuguan_starter'] = true;
    const rRuffDone = step(sRuffDone, { type: 'TALK_NPC', npcId: 'npc_evil_ruffian' }, world);
    const frameRuffDone = selectDialogueTextFrame(advanceToChoices(rRuffDone.nextState, world), world)!;
    expect(frameRuffDone.visibleLines.join('\n')).not.toContain('领柄青钢长剑');

    // P2-5b: dlg_p2_bagua_tie_zhenyue addresses gender: 2 (unknown) as 侠客 and gender: 1 (female) as 女侠
    const sUnk = createNewGame(
      { name: '隐侠', gender: 2, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11207 },
      world,
    );
    sUnk.currentNodeId = 'zhenyuan_yard';
    const rUnk = step(sUnk, { type: 'TALK_NPC', npcId: 'npc_p2_bagua_tie_zhenyue' }, world);
    const linesUnk = selectDialogueTextFrame(rUnk.nextState, world)!.visibleLines.join('\n');
    expect(linesUnk).toContain('侠客');
    expect(linesUnk).not.toContain('女侠');

    const sFem = createNewGame(
      { name: '女侠客', gender: 1, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11208 },
      world,
    );
    sFem.currentNodeId = 'zhenyuan_yard';
    const rFem = step(sFem, { type: 'TALK_NPC', npcId: 'npc_p2_bagua_tie_zhenyue' }, world);
    const linesFem = selectDialogueTextFrame(rFem.nextState, world)!.visibleLines.join('\n');
    expect(linesFem).toContain('女侠');
  });
});
