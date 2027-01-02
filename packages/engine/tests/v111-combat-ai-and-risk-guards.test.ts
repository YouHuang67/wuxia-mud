import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
  type ContentRegistry,
} from '@wuxia/content-schema';
import { describe, expect, it } from 'vitest';
import {
  MAX_STATUS_EVA_BUFF,
  chooseBestCombatDecision,
  cloneState,
  createNewGame,
  decodeSaveCode,
  deriveSkillTier,
  deserializeSaveEnvelope,
  encodeSaveCode,
  selectCombatTextDeck,
  selectNpcTextSheet,
  selectSkillsTextList,
  serializeSaveEnvelope,
  step,
  summarizeCombatStatuses,
  syncPlayerDerivedCaps,
  type GameState,
} from '../src/index.js';

const REPO_ROOT = path.resolve(process.cwd(), '../..');
const WORLD_BUNDLE_PATH = path.join(REPO_ROOT, 'packages/content-schema/dist/wuxia-world.bundle.json');
const DEMO_BUNDLE_PATH = path.join(REPO_ROOT, 'packages/content-schema/dist/anping-demo.bundle.json');
const ANPING_DEMO_FROZEN_SHA256 =
  'BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6';

let cachedWorld: ContentRegistry | null = null;
function loadWorldRegistry(): ContentRegistry {
  if (!cachedWorld) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
    cachedWorld = createContentRegistry(assertValidContentBundle(raw, { strictPureWuxiaGates: true }));
  }
  return cachedWorld;
}

function loadDemoRegistry(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(DEMO_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(assertValidContentBundle(raw));
}

function makeHero(reg: ContentRegistry, seed = 11101): GameState {
  const st = createNewGame(
    { name: '试剑客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed },
    reg,
  );
  st.currentNodeId = 'anping_wuguan';
  st.player.exp = 500_000;
  st.player.maxfp = 2000;
  st.player.fp = 2000;
  st.player.skills['basic_force'] = { level: 150, progress: 0 };
  st.player.skills['basic_unarmed'] = { level: 150, progress: 0 };
  st.player.skills['basic_sword'] = { level: 150, progress: 0 };
  st.player.skills['basic_blade'] = { level: 150, progress: 0 };
  st.player.skills['basic_whip'] = { level: 150, progress: 0 };
  st.player.skills['basic_dodge'] = { level: 150, progress: 0 };
  st.player.skills['basic_parry'] = { level: 150, progress: 0 };
  syncPlayerDerivedCaps(st, reg);
  st.player.maxhp = st.player.fullHp;
  st.player.hp = st.player.fullHp;
  return st;
}

function startActiveDuel(st: GameState, enemyId: string, reg: ContentRegistry, mode: 'spar' | 'duel' = 'duel'): GameState {
  const npc = reg.getNpc(enemyId)!;
  const cs = npc.combat_stats;
  const next = cloneState(st);
  next.activeCombat = {
    enemyId,
    mode,
    round: 1,
    turn: 'player',
    phase: 'active',
    enemyHp: cs.hp,
    enemyMaxHp: cs.maxhp,
    enemyFullHp: cs.full_hp,
    enemyFp: cs.fp,
    enemyMaxFp: cs.maxfp,
    enemyFpPlus: cs.fp_plus,
    playerStunRounds: 0,
    enemyStunRounds: 0,
    playerCooldowns: {},
    escapeFailCount: 0,
    usedItemThisRound: false,
    switchedSkillThisRound: false,
  };
  return next;
}

describe('v1.1.1 Wave 1: RISK-CBT-01..08, 6-Stage Smart Auto AI, 52 Actives & deriveSkillTier', () => {
  it('T-CBT-01a/b: enforces 1-round stun immunity, blocks stun extension & self-stun free immunity, decrements across all 4 player paths, and locks switch/AUTO_EQUIP_BEST', () => {
    const reg = loadWorldRegistry();

    // 1) Cross-sect 3-stun unarmed switching cannot permastun; enemy gets 1-round immunity after target stun expires
    const base = makeHero(reg, 11102);
    base.player.skills['skill_xuanzhen_liangyi_fist'] = { level: 140, progress: 0 };
    base.player.skills['skill_lingxue_shuofeng_claw'] = { level: 140, progress: 0 };
    base.player.skills['skill_xiaoyao_pojun_fist'] = { level: 140, progress: 0 };
    base.player.skills['skill_xuanzhen_liangyi_force'] = { level: 140, progress: 0 };
    base.player.equippedSkills.unarmed = 'skill_xiaoyao_pojun_fist';
    base.player.equippedSkills.force = 'skill_xuanzhen_liangyi_force';
    syncPlayerDerivedCaps(base, reg);
    base.player.hp = base.player.maxhp = base.player.fullHp;

    // Force a direct-hit seed for act_pojun_zhenyue (1-round stun) vs 玄微真人
    const st = startActiveDuel(base, 'npc_p2_yuntai_xuanwei', reg, 'spar');
    st.activeCombat!.enemyHp = 9000;
    st.activeCombat!.enemyMaxHp = 9000;
    st.activeCombat!.enemyFullHp = 9000;
    // Set high player hit via status so direct hit is guaranteed
    st.activeCombat!.activeStatuses = [
      { id: 'player:hit', side: 'player', kind: 'hit', delta: 500, remainingRounds: 10 },
    ];

    let r1 = step(st, { type: 'COMBAT_SPECIAL', activeId: 'act_pojun_zhenyue' }, reg);
    // Find a seed where hit lands cleanly (non-dodge, non-parry)
    for (
      let s = 1;
      s <= 40 && !r1.textBlocks.some((b) => b.spans.some((sp) => sp.kind === 'stamp' && sp.text.includes('敌滞')));
      s += 1
    ) {
      const alt = cloneState(st);
      alt.rngState = [s, s + 7, s + 13, s + 29];
      r1 = step(alt, { type: 'COMBAT_SPECIAL', activeId: 'act_pojun_zhenyue' }, reg);
    }
    expect(r1.accepted).toBe(true);
    expect(r1.textBlocks.some((b) => b.spans.some((sp) => sp.kind === 'stamp' && sp.text === '敌滞一合'))).toBe(true);
    // Enemy skipped R1 turn -> enemyStunRounds 1->0, enemyStunImmunityRounds=1, enemyStunFromTarget deleted!
    expect(r1.nextState.activeCombat!.enemyStunRounds).toBe(0);
    expect(r1.nextState.activeCombat!.enemyStunImmunityRounds).toBe(1);
    expect(r1.nextState.activeCombat!.enemyStunFromTarget).toBeUndefined();
    // #937 guardrail: activeStatusLabels uses `${enemyName}回稳(1合)` (NOT literal '敌回稳(1合)')
    const enemySkipBlock = r1.textBlocks.find((b) => b.frameSnapshot?.activeStatusLabels.some((l) => l.includes('回稳')));
    expect(enemySkipBlock?.frameSnapshot?.activeStatusLabels).toContain('玄微真人回稳(1合)');
    expect(enemySkipBlock?.frameSnapshot?.activeStatusLabels).not.toContain('敌回稳(1合)');

    // R2: switch to 朔风擒拿手 and try 踏雪反擒 (target_stun_rounds=2) -> blocked by enemyStunImmunityRounds!
    const sw1 = step(r1.nextState, { type: 'COMBAT_SWITCH_SKILL', slot: 'unarmed', skillId: 'skill_lingxue_shuofeng_claw' }, reg);
    expect(sw1.accepted).toBe(true);
    // In balanced mode, a 2nd switch in the same round MUST be rejected, AND AUTO_EQUIP_BEST MUST be rejected!
    expect(selectCombatTextDeck(sw1.nextState, reg)?.switchActionCostTag).toBe('·限1');
    const sw2 = step(sw1.nextState, { type: 'COMBAT_SWITCH_SKILL', slot: 'unarmed', skillId: 'skill_xuanzhen_liangyi_fist' }, reg);
    expect(sw2.accepted).toBe(false);
    expect(sw2.rejectReason).toContain('本回合已更换过武学架势');
    const autoEqBlocked = step(sw1.nextState, { type: 'AUTO_EQUIP_BEST' }, reg);
    expect(autoEqBlocked.accepted).toBe(false);
    expect(autoEqBlocked.rejectReason).toContain('本回合已更换过武学架势');

    // Now cast 踏雪反擒 on immune enemy -> direct hit lands, enemy stays unstunned, stamp says '[回稳]',
    // and then enemy normal turn decrements enemyStunImmunityRounds 1 -> 0 (deleted)
    let r2 = step(sw1.nextState, { type: 'COMBAT_SPECIAL', activeId: 'act_lingxue_fanqin' }, reg);
    for (
      let s = 1;
      s <= 40 && !r2.textBlocks.some((b) => b.spans.some((sp) => sp.kind === 'stamp' && sp.text === '回稳'));
      s += 1
    ) {
      const alt = cloneState(sw1.nextState);
      alt.rngState = [s + 100, s + 17, s + 31, s + 53];
      r2 = step(alt, { type: 'COMBAT_SPECIAL', activeId: 'act_lingxue_fanqin' }, reg);
    }
    expect(r2.accepted).toBe(true);
    expect(r2.textBlocks.some((b) => b.spans.some((sp) => sp.kind === 'stamp' && sp.text === '回稳'))).toBe(true);
    expect(r2.nextState.activeCombat!.enemyStunRounds).toBe(0);
    expect(r2.nextState.activeCombat!.enemyStunImmunityRounds).toBeUndefined();

    // 2) Stunned player CANNOT COMBAT_SWITCH_SKILL or AUTO_EQUIP_BEST (even in classic_free)
    const stunnedState = cloneState(st);
    stunnedState.config.combatFreeActionMode = 'classic_free';
    stunnedState.activeCombat!.playerStunRounds = 1;
    expect(selectCombatTextDeck(stunnedState, reg)?.switchActionCostTag).toBe('·免');
    const swStun = step(stunnedState, { type: 'COMBAT_SWITCH_SKILL', slot: 'unarmed', skillId: 'skill_lingxue_shuofeng_claw' }, reg);
    expect(swStun.accepted).toBe(false);
    expect(swStun.rejectReason).toContain('定身中无法更换武学架势');
    const eqStun = step(stunnedState, { type: 'AUTO_EQUIP_BEST' }, reg);
    expect(eqStun.accepted).toBe(false);
    expect(eqStun.rejectReason).toContain('定身中无法更换武学架势');

    // 3) Real self-stun E2E (cast 寒梅点星 self_stun_rounds=1) NEVER grants playerStunFromTarget or immunity!
    const selfStunHero = cloneState(base);
    selfStunHero.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    selfStunHero.player.equippedGear.weapon = 'item_long_sword';
    selfStunHero.player.skills['skill_lingxue_hanmei_sword'] = { level: 150, progress: 0 };
    selfStunHero.player.equippedSkills.weapon = 'skill_lingxue_hanmei_sword';
    syncPlayerDerivedCaps(selfStunHero, reg);
    selfStunHero.player.hp = selfStunHero.player.maxhp = selfStunHero.player.fullHp;
    const selfStunCombat = startActiveDuel(selfStunHero, 'npc_p3_guixu_mingxin', reg, 'spar');
    selfStunCombat.player.hp = 9000;
    selfStunCombat.player.maxhp = 9000;
    selfStunCombat.player.fullHp = 9000;
    selfStunCombat.activeCombat!.enemyHp = 9000;
    selfStunCombat.activeCombat!.enemyMaxHp = 9000;
    selfStunCombat.activeCombat!.enemyFullHp = 9000;
    selfStunCombat.activeCombat!.enemyStunRounds = 1; // let enemy skip R1 so R2 cleanly tests player self-stun skip
    const rSelfCast = step(selfStunCombat, { type: 'COMBAT_SPECIAL', activeId: 'act_lingxue_dianxing' }, reg);
    expect(rSelfCast.accepted).toBe(true);
    expect(rSelfCast.nextState.activeCombat!.playerStunRounds).toBe(1);
    expect(rSelfCast.nextState.activeCombat!.playerStunFromTarget).toBeUndefined();
    // Next turn: player skips self-stun -> NO immunity granted -> 明心禅师 can legally stun player with 破军震岳 on that very turn!
    let selfStunThenEnemyStun = step(rSelfCast.nextState, { type: 'COMBAT_ATTACK' }, reg);
    for (
      let s = 1;
      s <= 40 && !selfStunThenEnemyStun.textBlocks.some((b) => b.spans.some((sp) => sp.kind === 'stamp' && sp.text === '定身·一合'));
      s += 1
    ) {
      const alt = cloneState(rSelfCast.nextState);
      alt.activeCombat!.activeStatuses = [
        { id: 'enemy:hit', side: 'enemy', kind: 'hit', delta: 500, remainingRounds: 5 },
      ];
      alt.rngState = [s + 11, s + 23, s + 37, s + 59];
      selfStunThenEnemyStun = step(alt, { type: 'COMBAT_ATTACK' }, reg);
    }
    expect(selfStunThenEnemyStun.textBlocks[0]!.frameSnapshot?.activeStatusLabels).not.toContain('自身回稳(1合)');
    expect(
      selfStunThenEnemyStun.textBlocks.some((b) => b.spans.some((sp) => sp.kind === 'stamp' && sp.text === '定身·一合')),
    ).toBe(true);
    expect(selfStunThenEnemyStun.nextState.activeCombat!.playerStunRounds).toBe(1);
    expect(selfStunThenEnemyStun.nextState.activeCombat!.playerStunFromTarget).toBe(true);

    // 4) [V111-ADV-P1-01] Real enemy stun -> player skip grants 自身回稳(1合) for R2 enemy turn, blocks enemy re-stun,
    //    AND clears BEFORE enemy frameSnapshot so R3 decision state has 0 ghost 自身回稳(1合) & 0 dead WXM1 field!
    const rEnemyStunned = selfStunThenEnemyStun.nextState;
    const mingxinNpc = reg.getNpc('npc_p3_guixu_mingxin')!;
    const forceZhenyueCds: Record<string, number> = {};
    for (const skId of Object.keys(mingxinNpc.combat_stats.skill_levels)) {
      for (const mv of reg.getSkill(skId)?.actives ?? []) {
        if (mv.id !== 'act_pojun_zhenyue') forceZhenyueCds[mv.id] = 4;
      }
    }
    rEnemyStunned.activeCombat!.enemyCooldowns = { ...forceZhenyueCds }; // force 明心禅师 to cast 破军震岳 into immunity!
    let rSkipBlock = step(rEnemyStunned, { type: 'COMBAT_ATTACK' }, reg);
    for (
      let s = 1;
      s <= 40 && !rSkipBlock.textBlocks.some((b) => b.spans.some((sp) => sp.kind === 'stamp' && sp.text === '回稳'));
      s += 1
    ) {
      const alt = cloneState(rEnemyStunned);
      alt.activeCombat!.enemyCooldowns = { ...forceZhenyueCds };
      alt.activeCombat!.activeStatuses = [
        { id: 'enemy:hit', side: 'enemy', kind: 'hit', delta: 500, remainingRounds: 5 },
      ];
      alt.rngState = [s + 41, s + 53, s + 67, s + 79];
      rSkipBlock = step(alt, { type: 'COMBAT_ATTACK' }, reg);
    }
    expect(rSkipBlock.accepted).toBe(true);
    expect(rSkipBlock.textBlocks[0]!.frameSnapshot?.activeStatusLabels).toContain('自身回稳(1合)');
    expect(rSkipBlock.textBlocks.some((b) => b.spans.some((sp) => sp.kind === 'stamp' && sp.text === '回稳'))).toBe(true);
    // Enemy block snapshot & R3 state MUST already have cleared playerStunImmunityRounds (zero ghost label!)
    expect(rSkipBlock.textBlocks[1]!.frameSnapshot?.activeStatusLabels).not.toContain('自身回稳(1合)');
    expect(rSkipBlock.nextState.activeCombat!.playerStunRounds).toBe(0);
    expect(rSkipBlock.nextState.activeCombat!.playerStunImmunityRounds).toBeUndefined();
    expect(rSkipBlock.nextState.activeCombat!.playerStunFromTarget).toBeUndefined();

    // 4b) [V111-ADV-P1-01] !playerFirst opening enemy stun -> R1 player skip -> R1 enemy acts -> R2 has 0 ghost immunity!
    let firstStrikeStunned: GameState | null = null;
    for (let s = 1; s <= 60; s += 1) {
      const h = makeHero(reg, 12000 + s);
      h.currentNodeId = 'guixu_altar';
      h.player.morals = 50; // satisfies npc_p3_guixu_mingxin spawn_condition (morals < 100)
      h.player.exp = 15_000_000;
      h.player.age = 29;
      h.player.skills['basic_force'] = { level: 250, progress: 0 };
      h.player.skills['skill_bagua_zhenyue_force'] = { level: 250, progress: 0 };
      h.player.equippedSkills.force = 'skill_bagua_zhenyue_force';
      h.player.maxfp = 20_000;
      h.player.fp = 20_000;
      h.player.baseAgi = 1;
      h.player.skills['basic_dodge'] = { level: 0, progress: 0 };
      h.player.skills['basic_parry'] = { level: 0, progress: 0 };
      syncPlayerDerivedCaps(h, reg);
      h.player.hp = h.player.maxhp = h.player.fullHp;
      const startRes = step(h, { type: 'START_COMBAT', npcId: 'npc_p3_guixu_mingxin', mode: 'spar' }, reg);
      if (
        startRes.accepted &&
        startRes.events.some((e) => e.type === 'COMBAT_STARTED' && !e.playerFirst) &&
        startRes.nextState.activeCombat &&
        startRes.nextState.activeCombat.playerStunRounds > 0 &&
        startRes.nextState.activeCombat.playerStunFromTarget === true
      ) {
        firstStrikeStunned = startRes.nextState;
        break;
      }
    }
    expect(firstStrikeStunned).not.toBeNull();
    const afterFirstStrikeSkip = step(firstStrikeStunned!, { type: 'COMBAT_ATTACK' }, reg);
    expect(afterFirstStrikeSkip.accepted).toBe(true);
    expect(afterFirstStrikeSkip.textBlocks[0]!.frameSnapshot?.activeStatusLabels).toContain('自身回稳(1合)');
    expect(afterFirstStrikeSkip.nextState.activeCombat?.playerStunImmunityRounds).toBeUndefined();

    // 4c) [V111-ADV-P1-01 Path B] If enemy stun-skips on the round player recovers from target stun,
    //     player's immunity is PRESERVED (not wasted!) until the next actual enemy action across all 4 player paths,
    //     while a free posture move keeps immunity intact!
    const pathBSt = startActiveDuel(base, 'npc_wu_instructor', reg, 'duel');
    pathBSt.activeCombat!.enemyHp = 9000;
    pathBSt.activeCombat!.enemyMaxHp = 9000;
    pathBSt.activeCombat!.enemyFullHp = 9000;
    pathBSt.activeCombat!.playerStunRounds = 1;
    pathBSt.activeCombat!.playerStunFromTarget = true;
    pathBSt.activeCombat!.enemyStunRounds = 1; // enemy skips this turn (e.g. enemy self-stunned)
    const afterPathBSkip = step(pathBSt, { type: 'COMBAT_ATTACK' }, reg);
    expect(afterPathBSkip.accepted).toBe(true);
    expect(afterPathBSkip.nextState.activeCombat!.playerStunImmunityRounds).toBe(1);
    expect(afterPathBSkip.nextState.activeCombat!.enemyStunImmunityRounds).toBeUndefined(); // enemy self-stun gave 0 immunity!
    expect(afterPathBSkip.textBlocks[1]!.frameSnapshot?.activeStatusLabels).toContain('自身回稳(1合)');

    const immState = afterPathBSkip.nextState;
    // Free posture move does NOT clear player immunity before enemy acts!
    const freeState = cloneState(immState);
    freeState.player.skills['skill_xiaoyao_liufeng_step'] = { level: 100, progress: 0 };
    freeState.player.equippedSkills.dodge = 'skill_xiaoyao_liufeng_step';
    const afterFree = step(freeState, { type: 'COMBAT_SPECIAL', activeId: 'act_xiaoyao_huixue' }, reg);
    expect(afterFree.accepted).toBe(true);
    expect(afterFree.nextState.activeCombat!.playerStunImmunityRounds).toBe(1);

    // All 4 player turn-consuming paths let enemy act & then clear player immunity cleanly
    expect(step(cloneState(immState), { type: 'COMBAT_ATTACK' }, reg).nextState.activeCombat?.playerStunImmunityRounds).toBeUndefined();
    expect(
      step(cloneState(immState), { type: 'COMBAT_SPECIAL', activeId: 'act_pojun_chongzhen' }, reg).nextState.activeCombat?.playerStunImmunityRounds,
    ).toBeUndefined();
    const inhState = cloneState(immState);
    inhState.player.hp = Math.max(1, inhState.player.maxhp - 100);
    expect(step(inhState, { type: 'COMBAT_INHALE' }, reg).nextState.activeCombat?.playerStunImmunityRounds).toBeUndefined();
    let failedFleeState: GameState | null = null;
    for (let s = 1; s <= 50; s += 1) {
      const f = cloneState(immState);
      f.player.baseAgi = 1;
      f.player.skills['basic_dodge'] = { level: 0, progress: 0 };
      f.rngState = [s, s + 3, s + 7, s + 11];
      const fRes = step(f, { type: 'COMBAT_FLEE' }, reg);
      if (fRes.accepted && fRes.nextState.activeCombat) {
        failedFleeState = fRes.nextState;
        break;
      }
    }
    expect(failedFleeState).not.toBeNull();
    expect(failedFleeState!.activeCombat!.playerStunImmunityRounds).toBeUndefined();

    // 5) [V111-W1-ENG-P2-01 / V111-ADV-P1-03] REAL execution proving Boss AI senses playerStunImmunityRounds:
    //    明心禅师 (boss AI) has 破军震岳 (stun +120 -> 244) vs 破军冲阵 (pierce -> 212.6).
    //    With immunity=0 -> casts 破军震岳; with immunity=1 -> drops +120 stun bonus and casts 破军冲阵!
    const bossBase = startActiveDuel(base, 'npc_p3_guixu_mingxin', reg, 'spar');
    bossBase.activeCombat!.enemyHp = 9000;
    bossBase.activeCombat!.enemyMaxHp = 9000;
    bossBase.activeCombat!.enemyFullHp = 9000;
    const bossNoImm = step(cloneState(bossBase), { type: 'COMBAT_ATTACK' }, reg);
    expect(bossNoImm.textBlocks[1]!.spans.map((sp) => sp.text).join('')).toContain('破军震岳');

    const bossWithImm = cloneState(bossBase);
    bossWithImm.activeCombat!.playerStunImmunityRounds = 1;
    const bossImmRes = step(bossWithImm, { type: 'COMBAT_ATTACK' }, reg);
    expect(bossImmRes.textBlocks[1]!.spans.map((sp) => sp.text).join('')).toContain('破军冲阵');
    expect(bossImmRes.textBlocks[1]!.spans.map((sp) => sp.text).join('')).not.toContain('破军震岳');
    expect(bossImmRes.nextState.activeCombat!.playerStunImmunityRounds).toBeUndefined();
  });

  it('T-CBT-02d: clamps free active cooldown display to exact cooldown_rounds on cast turn (no 冷5合 glitch)', () => {
    const reg = loadWorldRegistry();
    const st = makeHero(reg, 11103);
    st.player.skills['skill_guiyuan_force'] = { level: 30, progress: 0 };
    st.player.equippedSkills.force = 'skill_guiyuan_force';
    syncPlayerDerivedCaps(st, reg);
    const combatSt = startActiveDuel(st, 'npc_wu_instructor', reg, 'spar');

    const castRes = step(combatSt, { type: 'COMBAT_SPECIAL', activeId: 'act_guiyuan_ningqi' }, reg);
    expect(castRes.accepted).toBe(true);
    // Internal cooldown carries +1 compensation (=5), but deck & reject message display exact cooldown_rounds (=4)
    expect(castRes.nextState.activeCombat!.playerCooldowns['act_guiyuan_ningqi']).toBe(5);
    const deck = selectCombatTextDeck(castRes.nextState, reg)!;
    const sp = deck.specials.find((s) => s.activeId === 'act_guiyuan_ningqi')!;
    expect(sp.cooldownLeft).toBe(4);
    expect(sp.disabledReason).toBe('冷却4合');
    const recasting = step(castRes.nextState, { type: 'COMBAT_SPECIAL', activeId: 'act_guiyuan_ningqi' }, reg);
    expect(recasting.accepted).toBe(false);
    expect(recasting.rejectReason).toContain('还需 4 回合');
  });

  it('T-CBT-03a/b/c/d: enforces non-degrading status upsert, MAX_STATUS_EVA_BUFF=55 positive-only cap, and 6-status coexistence', () => {
    const reg = loadWorldRegistry();
    const st = makeHero(reg, 11104);
    st.player.skills['skill_huajian_fanghua_force'] = { level: 120, progress: 0 };
    st.player.skills['skill_wuguan_changquan'] = { level: 120, progress: 0 };
    st.player.equippedSkills.force = 'skill_huajian_fanghua_force';
    st.player.equippedSkills.unarmed = 'skill_wuguan_changquan';
    syncPlayerDerivedCaps(st, reg);
    st.player.hp = st.player.maxhp = st.player.fullHp;

    // 1) Positive-only EVA cap (55) NEVER swallows negative EVA debuff
    const evaSummary = summarizeCombatStatuses(
      [
        { id: 'player:eva', side: 'player', kind: 'eva', delta: 30, remainingRounds: 2 },
        { id: 'player:phantom_dodge', side: 'player', kind: 'phantom_dodge', delta: 35, remainingRounds: 2 },
        { id: 'player:eva:neg', side: 'player', kind: 'eva', delta: -16, remainingRounds: 2 },
      ],
      'player',
    );
    expect(MAX_STATUS_EVA_BUFF).toBe(55);
    expect(evaSummary.evaDelta).toBe(39); // min(55, 30+35) + (-16) = 39

    // 2) Strong short pdef+30 (1 round, 太和护脉) is NOT downgraded or extended by weak longer pdef+16 (2 rounds, 芳华润脉)
    const cSt = startActiveDuel(st, 'npc_p2_yuntai_xuanwei', reg, 'spar');
    cSt.activeCombat!.enemyHp = 9000;
    cSt.activeCombat!.enemyMaxHp = 9000;
    cSt.activeCombat!.enemyFullHp = 9000;
    cSt.activeCombat!.activeStatuses = [
      { id: 'player:pdef', side: 'player', kind: 'pdef', delta: 30, remainingRounds: 2, sourceName: '太和护脉' },
      { id: 'enemy:pdef:neg', side: 'enemy', kind: 'pdef', delta: -16, remainingRounds: 2, sourceName: '惊澜破岸' },
      { id: 'player:hit', side: 'player', kind: 'hit', delta: 500, remainingRounds: 10 },
    ];
    const findSpecialHit = (src: GameState, activeId: string, seedBase: number) => {
      let res = step(src, { type: 'COMBAT_SPECIAL', activeId }, reg);
      for (
        let s = 1;
        s <= 40 && !res.events.some((e) => e.type === 'COMBAT_TURN' && e.actor === 'player' && e.outcome === 'special');
        s += 1
      ) {
        const alt = cloneState(src);
        alt.rngState = [s + seedBase, s + 19, s + 37, s + 71];
        res = step(alt, { type: 'COMBAT_SPECIAL', activeId }, reg);
      }
      expect(res.events.some((e) => e.type === 'COMBAT_TURN' && e.actor === 'player' && e.outcome === 'special')).toBe(
        true,
      );
      return res;
    };

    // 2a) Weak longer pdef+16 (2r, 芳华润脉) IGNORED by strong short pdef+30 (2r, 太和护脉)
    const resFang = findSpecialHit(cSt, 'act_fanghua_runmai', 20);
    const pdefEntry = resFang.nextState.activeCombat!.activeStatuses!.find((s) => s.id === 'player:pdef')!;
    expect(pdefEntry.delta).toBe(30);
    expect(pdefEntry.remainingRounds).toBe(1);
    expect(pdefEntry.sourceName).toBe('太和护脉');
    expect(resFang.textBlocks[0]!.spans.map((sp) => sp.text).join('')).not.toContain('己方加防+16');

    // 2b) Same strength + equal/shorter duration (pdef+16@3r vs pdef+16@2r) IGNORED (no fake note, keeps sourceName)
    const sameShorter = cloneState(cSt);
    sameShorter.activeCombat!.activeStatuses = [
      { id: 'player:pdef', side: 'player', kind: 'pdef', delta: 16, remainingRounds: 3, sourceName: '旧护体' },
      { id: 'player:hit', side: 'player', kind: 'hit', delta: 500, remainingRounds: 10 },
    ];
    const resSameIgnore = findSpecialHit(sameShorter, 'act_fanghua_runmai', 50);
    const pdefSameIgnore = resSameIgnore.nextState.activeCombat!.activeStatuses!.find((s) => s.id === 'player:pdef')!;
    expect(pdefSameIgnore.remainingRounds).toBe(2); // 3 -> 2
    expect(pdefSameIgnore.sourceName).toBe('旧护体');
    expect(resSameIgnore.textBlocks[0]!.spans.map((sp) => sp.text).join('')).not.toContain('护体·两合');

    // 2c) Same strength + longer duration (pdef+16@1r vs pdef+16@2r) REFRESHED (extends duration, updates sourceName & note)
    const sameLonger = cloneState(cSt);
    sameLonger.activeCombat!.activeStatuses = [
      { id: 'player:pdef', side: 'player', kind: 'pdef', delta: 16, remainingRounds: 1, sourceName: '旧护体' },
      { id: 'player:hit', side: 'player', kind: 'hit', delta: 500, remainingRounds: 10 },
    ];
    const resSameRefresh = findSpecialHit(sameLonger, 'act_fanghua_runmai', 80);
    const pdefRefresh = resSameRefresh.nextState.activeCombat!.activeStatuses!.find((s) => s.id === 'player:pdef')!;
    expect(pdefRefresh.delta).toBe(16);
    expect(pdefRefresh.remainingRounds).toBe(1); // refreshed to 2 then ticked 2 -> 1
    expect(pdefRefresh.sourceName).toBe('芳华润脉');
    expect(
      resSameRefresh.textBlocks[0]!.spans.some((sp) => sp.kind === 'stamp' && sp.text === '护体·两合'),
    ).toBe(true);

    // 2d) Stronger overwrites weaker (pdef+10@4r replaced by pdef+16@2r) AND opposite-sign coexistence (:neg bucket)
    const weakLong = cloneState(cSt);
    weakLong.activeCombat!.activeStatuses = [
      { id: 'player:pdef', side: 'player', kind: 'pdef', delta: 10, remainingRounds: 4, sourceName: '弱护体' },
      { id: 'player:pdef:neg', side: 'player', kind: 'pdef', delta: -12, remainingRounds: 3, sourceName: '破甲' },
      { id: 'player:hit', side: 'player', kind: 'hit', delta: 500, remainingRounds: 10 },
    ];
    const resUpgrade = findSpecialHit(weakLong, 'act_fanghua_runmai', 110);
    const pdefUp = resUpgrade.nextState.activeCombat!.activeStatuses!.find((s) => s.id === 'player:pdef')!;
    const pdefNeg = resUpgrade.nextState.activeCombat!.activeStatuses!.find((s) => s.id === 'player:pdef:neg')!;
    expect(pdefUp.delta).toBe(16);
    expect(pdefUp.sourceName).toBe('芳华润脉');
    expect(pdefNeg.delta).toBe(-12);
    expect(summarizeCombatStatuses(resUpgrade.nextState.activeCombat!.activeStatuses, 'player').pdefDelta).toBe(4);

    // 3) Strong short enemy pdef-16 (2 rounds, 惊澜破岸) NOT downgraded/extended by weak longer pdef-8 (崩拳破势)
    const resBeng = findSpecialHit(cSt, 'act_wuguan_bengshou', 200);
    const enemyPdefEntry = resBeng.nextState.activeCombat!.activeStatuses!.find((s) => s.id === 'enemy:pdef:neg')!;
    expect(enemyPdefEntry.delta).toBe(-16);
    expect(enemyPdefEntry.remainingRounds).toBe(1);
    expect(enemyPdefEntry.sourceName).toBe('惊澜破岸');
    expect(resBeng.textBlocks[0]!.spans.map((sp) => sp.text).join('')).not.toContain('敌方破防-8');

    // 4) 6 simultaneous statuses tick down accurately across rounds with 0 NaN
    let multi = startActiveDuel(st, 'npc_p2_yuntai_xuanwei', reg, 'spar');
    multi.activeCombat!.enemyHp = 9000;
    multi.activeCombat!.enemyMaxHp = 9000;
    multi.activeCombat!.enemyFullHp = 9000;
    multi.activeCombat!.enemyStunRounds = 2;
    multi.activeCombat!.activeStatuses = [
      { id: 'enemy:pdef:neg', side: 'enemy', kind: 'pdef', delta: -15, remainingRounds: 3 },
      { id: 'enemy:poison', side: 'enemy', kind: 'poison', delta: 24, remainingRounds: 3 },
      { id: 'player:pdef', side: 'player', kind: 'pdef', delta: 22, remainingRounds: 3 },
      { id: 'player:eva', side: 'player', kind: 'eva', delta: 16, remainingRounds: 3 },
      { id: 'enemy:disarm', side: 'enemy', kind: 'disarm', delta: 0, remainingRounds: 2 },
    ];
    for (let r = 0; r < 4 && multi.activeCombat; r += 1) {
      multi = step(multi, { type: 'COMBAT_ATTACK' }, reg).nextState;
      expect(Number.isNaN(multi.player.hp)).toBe(false);
      expect(Number.isNaN(multi.activeCombat?.enemyHp ?? 0)).toBe(false);
    }
    expect(multi.activeCombat?.activeStatuses?.length ?? 0).toBe(0);
  });

  it('T-CBT-04a/b & T-CBT-07a/b/c/d: verifies dual-active independent CDs, self-HP+poison guard, 1-HP self-cost floor, multi-hit short-circuit, and maxhp cap', () => {
    const reg = loadWorldRegistry();
    const st = makeHero(reg, 11105);
    st.player.skills['skill_xiaoyao_chisha_claw'] = { level: 120, progress: 0 };
    st.player.skills['skill_bagua_dingyue_palm'] = { level: 120, progress: 0 };
    st.player.skills['skill_lingxue_hanmei_sword'] = { level: 120, progress: 0 };
    st.player.skills['skill_xuanzhen_liangyi_force'] = { level: 120, progress: 0 };
    st.player.equippedSkills.unarmed = 'skill_xiaoyao_chisha_claw';
    st.player.equippedSkills.force = 'skill_xuanzhen_liangyi_force';
    syncPlayerDerivedCaps(st, reg);
    st.player.hp = st.player.maxhp = st.player.fullHp;

    // T-CBT-07a: Uninjured 52% HP + 15% poison -> Stage 2 does NOT pause/inhale, Stage 4 directly blocks act_chisha_ranmai (52% - 8% - 15% = 29% <= 30%)
    const poisonSelf = startActiveDuel(st, 'npc_p3_guixu_shadow', reg, 'duel');
    poisonSelf.player.hp = Math.floor(poisonSelf.player.fullHp * 0.52);
    poisonSelf.player.maxhp = poisonSelf.player.fullHp;
    poisonSelf.activeCombat!.enemyHp = 9000;
    poisonSelf.activeCombat!.enemyMaxHp = 9000;
    poisonSelf.activeCombat!.enemyFullHp = 9000;
    poisonSelf.activeCombat!.activeStatuses = [
      { id: 'player:poison', side: 'player', kind: 'poison', delta: Math.ceil(poisonSelf.player.fullHp * 0.15), remainingRounds: 2 },
    ];
    const decPoisonSelf = chooseBestCombatDecision(poisonSelf, reg);
    expect(decPoisonSelf.kind).not.toBe('soft_pause');
    expect(decPoisonSelf.kind === 'special' ? decPoisonSelf.activeId : '').not.toBe('act_chisha_ranmai');

    // T-CBT-07a (36% HP + 10% poison in duel) -> refuses act_chisha_ranmai
    const poison36 = cloneState(poisonSelf);
    poison36.player.hp = Math.floor(poison36.player.fullHp * 0.36);
    poison36.activeCombat!.activeStatuses = [
      { id: 'player:poison', side: 'player', kind: 'poison', delta: Math.ceil(poison36.player.fullHp * 0.1), remainingRounds: 2 },
    ];
    const dec36 = chooseBestCombatDecision(poison36, reg);
    expect(dec36.kind).toBe('soft_pause');

    // T-CBT-07b: 1 HP casting self_hp_cost_pct move loses 0 HP from self-cost (never self-kills)
    const oneHp = startActiveDuel(st, 'npc_wu_instructor', reg, 'spar');
    oneHp.player.hp = 1;
    oneHp.activeCombat!.enemyHp = 1;
    const oneHpRes = step(oneHp, { type: 'COMBAT_SPECIAL', activeId: 'act_chisha_ranmai' }, reg);
    expect(oneHpRes.accepted).toBe(true);
    expect(oneHpRes.nextState.player.hp).toBeGreaterThanOrEqual(1);
    expect(oneHpRes.textBlocks[0]!.spans.map((sp) => sp.text).join('')).not.toContain('自损气血');

    // T-CBT-07b2: Self-HP cost + round-end mutual poison KO NEVER creates a 0-HP zombie state
    const mutualPoison = startActiveDuel(st, 'npc_p3_liuling_hanya_chief', reg, 'duel');
    mutualPoison.player.hp = 10;
    mutualPoison.activeCombat!.enemyHp = 10;
    mutualPoison.activeCombat!.activeStatuses = [
      { id: 'player:poison', side: 'player', kind: 'poison', delta: 200, remainingRounds: 2 },
      { id: 'enemy:poison', side: 'enemy', kind: 'poison', delta: 200, remainingRounds: 2 },
      { id: 'enemy:eva', side: 'enemy', kind: 'eva', delta: 800, remainingRounds: 2 },
    ];
    let mutRes = step(mutualPoison, { type: 'COMBAT_SPECIAL', activeId: 'act_chisha_ranmai' }, reg);
    for (let s = 1; s <= 30 && mutRes.events.some((e) => e.type === 'COMBAT_TURN' && e.actor === 'player' && e.outcome === 'special'); s += 1) {
      const alt = cloneState(mutualPoison);
      alt.rngState = [s + 400, s + 9, s + 21, s + 33];
      mutRes = step(alt, { type: 'COMBAT_SPECIAL', activeId: 'act_chisha_ranmai' }, reg);
    }
    expect(mutRes.nextState.player.hp).toBeGreaterThanOrEqual(1);
    expect(
      mutRes.nextState.activeCombat === null || mutRes.nextState.activeCombat.phase === 'post_combat_choice',
    ).toBe(true);

    // T-CBT-07c: 5-hit 寒梅点星 kills 1 HP enemy on hit 1 and short-circuits (only spends 1 hit of fpPlus)
    const fiveHit = cloneState(st);
    fiveHit.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    fiveHit.player.equippedGear.weapon = 'item_long_sword';
    fiveHit.player.equippedSkills.weapon = 'skill_lingxue_hanmei_sword';
    fiveHit.player.fpPlus = 50;
    fiveHit.player.fp = 1000;
    const fiveCombat = startActiveDuel(fiveHit, 'npc_wu_instructor', reg, 'duel');
    fiveCombat.activeCombat!.enemyHp = 1;
    fiveCombat.activeCombat!.activeStatuses = [
      { id: 'player:hit', side: 'player', kind: 'hit', delta: 500, remainingRounds: 5 },
    ];
    let fiveRes = step(fiveCombat, { type: 'COMBAT_SPECIAL', activeId: 'act_lingxue_dianxing' }, reg);
    for (let s = 1; s <= 30 && fiveRes.events.filter((e) => e.type === 'COMBAT_TURN' && e.actor === 'player').length !== 1; s += 1) {
      const alt = cloneState(fiveCombat);
      alt.rngState = [s + 300, s + 5, s + 11, s + 17];
      fiveRes = step(alt, { type: 'COMBAT_SPECIAL', activeId: 'act_lingxue_dianxing' }, reg);
    }
    expect(fiveRes.events.filter((e) => e.type === 'COMBAT_TURN' && e.actor === 'player')).toHaveLength(1);
    // Spent only move.fp_cost (70) + 1 * fpPlus (50) = 120 (NOT 70 + 5*50 = 320)
    expect(fiveRes.nextState.player.fp).toBe(1000 - 70 - 50);

    // T-CBT-07d: Internal injury strictly caps BOTH inhale AND active/passive lifesteal at maxhp < fullHp!
    const injured = startActiveDuel(st, 'npc_wu_instructor', reg, 'duel');
    injured.player.skills['skill_xiaoyao_shixue_jin'] = { level: 120, progress: 0 };
    injured.player.maxhp = Math.floor(injured.player.fullHp * 0.5);
    injured.player.hp = injured.player.maxhp - 20;
    const inhRes = step(injured, { type: 'COMBAT_INHALE' }, reg);
    expect(inhRes.nextState.player.hp).toBeLessThanOrEqual(injured.player.maxhp);
    expect(injured.player.maxhp).toBeLessThan(injured.player.fullHp);

    // Active lifesteal (血煞燃脉 50% lifesteal) capped at maxhp
    const lsCombat = cloneState(injured);
    lsCombat.player.fpPlus = 150;
    lsCombat.player.hp = lsCombat.player.maxhp - 5;
    lsCombat.activeCombat!.enemyHp = 9000;
    lsCombat.activeCombat!.enemyMaxHp = 9000;
    lsCombat.activeCombat!.enemyFullHp = 9000;
    lsCombat.activeCombat!.enemyStunRounds = 2; // enemy skips so we observe exact post-lifesteal HP
    lsCombat.activeCombat!.activeStatuses = [
      { id: 'player:hit', side: 'player', kind: 'hit', delta: 500, remainingRounds: 5 },
    ];
    let lsRes = step(lsCombat, { type: 'COMBAT_SPECIAL', activeId: 'act_chisha_ranmai' }, reg);
    for (let s = 1; s <= 30 && !lsRes.events.some((e) => e.type === 'COMBAT_TURN' && e.actor === 'player' && e.outcome === 'special'); s += 1) {
      const alt = cloneState(lsCombat);
      alt.rngState = [s + 500, s + 13, s + 27, s + 41];
      lsRes = step(alt, { type: 'COMBAT_SPECIAL', activeId: 'act_chisha_ranmai' }, reg);
    }
    expect(lsRes.events.some((e) => e.type === 'COMBAT_TURN' && e.actor === 'player' && e.outcome === 'special')).toBe(true);
    expect(
      lsRes.textBlocks.some((b) =>
        b.spans.some((sp) => sp.kind === 'stamp' && (sp.text === '借势回气' || sp.text === '燃脉自损')),
      ),
    ).toBe(true);
    expect(lsRes.nextState.player.hp).toBe(lsCombat.player.maxhp);
    expect(lsRes.nextState.player.hp).toBeLessThan(lsCombat.player.fullHp);

    // Passive lifesteal (嗜血劲 normal hit) capped at maxhp
    let passiveLsRes = step(lsCombat, { type: 'COMBAT_ATTACK' }, reg);
    for (let s = 1; s <= 30 && !passiveLsRes.events.some((e) => e.type === 'COMBAT_TURN' && e.actor === 'player' && e.outcome === 'hit'); s += 1) {
      const alt = cloneState(lsCombat);
      alt.rngState = [s + 600, s + 17, s + 31, s + 47];
      passiveLsRes = step(alt, { type: 'COMBAT_ATTACK' }, reg);
    }
    expect(passiveLsRes.events.some((e) => e.type === 'COMBAT_TURN' && e.actor === 'player' && e.outcome === 'hit')).toBe(true);
    expect(passiveLsRes.textBlocks.some((b) => b.spans.some((sp) => sp.kind === 'stamp' && sp.text === '借势回气'))).toBe(true);
    expect(passiveLsRes.nextState.player.hp).toBe(lsCombat.player.maxhp);
    expect(passiveLsRes.nextState.player.hp).toBeLessThan(lsCombat.player.fullHp);

    // T-CBT-04a: Dual-active independent CDs preserved across switch
    const dual = cloneState(st);
    dual.player.equippedSkills.unarmed = 'skill_bagua_dingyue_palm';
    const dCombat = startActiveDuel(dual, 'npc_p2_yuntai_xuanwei', reg, 'spar');
    dCombat.activeCombat!.enemyHp = 9000;
    dCombat.activeCombat!.enemyMaxHp = 9000;
    dCombat.activeCombat!.enemyFullHp = 9000;
    const cast1 = step(dCombat, { type: 'COMBAT_SPECIAL', activeId: 'act_bagua_lieshi' }, reg);
    expect(cast1.nextState.activeCombat!.playerCooldowns['act_bagua_lieshi']).toBe(3);
    expect(cast1.nextState.activeCombat!.playerCooldowns['act_bagua_zhenshan'] ?? 0).toBe(0);
    const swOut = step(cast1.nextState, { type: 'COMBAT_SWITCH_SKILL', slot: 'unarmed', skillId: 'skill_xiaoyao_chisha_claw' }, reg);
    expect(swOut.nextState.activeCombat!.playerCooldowns['act_bagua_lieshi']).toBe(3);
  });

  it('T-CBT-05a/d & §4.5: verifies 6-stage smart auto AI (zero RNG, lethal-first, spar 3-window inhale, free opener, utility rescue, armed FP efficiency)', () => {
    const reg = loadWorldRegistry();
    const st = makeHero(reg, 11106);
    st.player.skills['skill_bagua_kaishan_blade'] = { level: 140, progress: 0 };
    st.player.skills['skill_bagua_zhenyue_force'] = { level: 140, progress: 0 };
    st.player.skills['skill_bagua_tagang_step'] = { level: 140, progress: 0 };
    st.player.skills['skill_xuanzhen_liangyi_force'] = { level: 140, progress: 0 };
    st.player.equippedSkills.weapon = 'skill_bagua_kaishan_blade';
    st.player.equippedSkills.force = 'skill_bagua_zhenyue_force';
    st.player.equippedSkills.dodge = 'skill_bagua_tagang_step';
    st.inventory.push({ itemId: 'item_steel_blade', quantity: 1 });
    st.player.equippedGear.weapon = 'item_steel_blade';
    syncPlayerDerivedCaps(st, reg);
    st.player.hp = st.player.maxhp = st.player.fullHp;

    // 1) T-CBT-05a: zero RNG & pure determinism
    const c1 = startActiveDuel(st, 'npc_p2_yuntai_xuanwei', reg, 'spar');
    c1.activeCombat!.enemyHp = 9000;
    c1.activeCombat!.enemyMaxHp = 9000;
    c1.activeCombat!.enemyFullHp = 9000;
    const rngSnap = [...c1.rngState];
    const decA = chooseBestCombatDecision(c1, reg);
    const decB = chooseBestCombatDecision(c1, reg);
    expect(decA).toEqual(decB);
    expect(c1.rngState).toEqual(rngSnap);

    // 2) Stage 3: Free opener ladder chooses free buff BEFORE 3-hit burst!
    expect(decA.kind).toBe('special');
    if (decA.kind === 'special') {
      expect(['act_bagua_tiebi', 'act_bagua_cuobu']).toContain(decA.activeId);
      expect(decA.fpPlusOverride).toBe(0);
    }

    // 3) Stage 5: Armed spar uses efficiency-aware fpPlusOverride = 1 (NOT maxAllowedFpPlus!)
    const armedAttackOnly = cloneState(c1);
    armedAttackOnly.activeCombat!.playerCooldowns = {
      act_bagua_tiebi: 4,
      act_bagua_cuobu: 4,
      act_bagua_huifeng: 2,
      act_bagua_bafang: 3,
    };
    const decArmed = chooseBestCombatDecision(armedAttackOnly, reg);
    expect(decArmed).toEqual({ kind: 'attack', fpPlusOverride: 1 });

    // 4) Stage 1: Lethal finish BEFORE inhale & BEFORE non-lethal poison soft_pause!
    const lethalDuel = startActiveDuel(st, 'npc_wu_instructor', reg, 'duel');
    lethalDuel.player.hp = Math.floor(lethalDuel.player.fullHp * 0.35);
    lethalDuel.activeCombat!.enemyHp = 1;
    lethalDuel.activeCombat!.activeStatuses = [
      { id: 'player:poison', side: 'player', kind: 'poison', delta: 20, remainingRounds: 2 },
    ];
    const decLethal = chooseBestCombatDecision(lethalDuel, reg);
    expect(decLethal.kind).toBe('attack');

    // 5) Stage 2: Spar 3-window smart inhale (mid/late comeback, enemy stunned, classic_free with empty active set -> minActiveCost=0!)
    const sparLate = cloneState(c1);
    sparLate.player.hp = Math.floor(sparLate.player.maxhp * 0.3);
    sparLate.activeCombat!.enemyHp = Math.floor(sparLate.activeCombat!.enemyFullHp * 0.7);
    expect(chooseBestCombatDecision(sparLate, reg)).toEqual({ kind: 'inhale' });

    const sparStunWin = cloneState(c1);
    sparStunWin.player.hp = Math.floor(sparStunWin.player.maxhp * 0.45);
    sparStunWin.activeCombat!.enemyHp = Math.floor(sparStunWin.activeCombat!.enemyFullHp * 0.8);
    sparStunWin.activeCombat!.enemyStunRounds = 1;
    expect(chooseBestCombatDecision(sparStunWin, reg)).toEqual({ kind: 'inhale' });

    const noviceClassicSpar = makeHero(reg, 11107);
    noviceClassicSpar.config.combatFreeActionMode = 'classic_free';
    noviceClassicSpar.player.equippedSkills = { unarmed: null, weapon: null, dodge: null, force: null, parry: null, magic: null };
    const nCombat = startActiveDuel(noviceClassicSpar, 'npc_p2_yuntai_xuanwei', reg, 'spar');
    nCombat.player.hp = Math.floor(nCombat.player.maxhp * 0.5);
    nCombat.activeCombat!.enemyHp = 9000;
    nCombat.activeCombat!.enemyMaxHp = 9000;
    nCombat.activeCombat!.enemyFullHp = 9000;
    // Empty active list -> minActiveCost=0 (NOT Infinity!) -> inhales cleanly!
    expect(chooseBestCombatDecision(nCombat, reg)).toEqual({ kind: 'inhale' });

    // 6) Stage 4: Utility rescue for 化气卸锋 (fp_drain: 140) when enemy has FP >= 80, AND holds when enemyFp === 0!
    const drainHero = makeHero(reg, 11108);
    drainHero.player.skills['skill_xuanzhen_liangyi_force'] = { level: 120, progress: 0 };
    drainHero.player.equippedSkills.force = 'skill_xuanzhen_liangyi_force';
    syncPlayerDerivedCaps(drainHero, reg);
    drainHero.player.hp = drainHero.player.maxhp = drainHero.player.fullHp;
    const drainCombat = startActiveDuel(drainHero, 'npc_p2_yuntai_xuanwei', reg, 'spar');
    drainCombat.activeCombat!.enemyHp = 9000;
    drainCombat.activeCombat!.enemyMaxHp = 9000;
    drainCombat.activeCombat!.enemyFullHp = 9000;
    drainCombat.activeCombat!.enemyFp = 500;
    const decDrain = chooseBestCombatDecision(drainCombat, reg);
    expect(decDrain.kind).toBe('special');
    if (decDrain.kind === 'special') expect(decDrain.activeId).toBe('act_liangyi_huaqi');

    // [V111-ADV-P1-02] When enemyFp === 0: MUST NOT waste 化气卸锋 (both unarmed & armed with 清风剑法)
    const zeroEnemyFpUnarmed = cloneState(drainCombat);
    zeroEnemyFpUnarmed.activeCombat!.enemyFp = 0;
    expect(chooseBestCombatDecision(zeroEnemyFpUnarmed, reg).kind).toBe('attack');

    const zeroEnemyFpArmed = cloneState(zeroEnemyFpUnarmed);
    zeroEnemyFpArmed.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    zeroEnemyFpArmed.player.equippedGear.weapon = 'item_long_sword';
    zeroEnemyFpArmed.player.skills['skill_qingfeng_sword'] = { level: 120, progress: 0 };
    zeroEnemyFpArmed.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    zeroEnemyFpArmed.activeCombat!.playerCooldowns = { act_liuyun_jici: 2 };
    expect(chooseBestCombatDecision(zeroEnemyFpArmed, reg).kind).toBe('attack');

    // 7) [V111-ADV-P1-02] Unarmed control moves (圆转牵丝 / 踏雪反擒) hold during enemyStunImmunityRounds=1,
    //    AND when enemy is NOT immune, 2-round stun 圆转牵丝 beats pure-damage 柔劲暗涌;
    //    AND unarmed 5000-FP hero kills 120-HP enemy in Stage 1 instead of wasting a turn inhaling!
    const unarmedHero = makeHero(reg, 11110);
    unarmedHero.player.skills['skill_xuanzhen_liangyi_fist'] = { level: 140, progress: 0 };
    unarmedHero.player.skills['skill_xuanzhen_liangyi_force'] = { level: 140, progress: 0 };
    unarmedHero.player.equippedSkills.unarmed = 'skill_xuanzhen_liangyi_fist';
    unarmedHero.player.equippedSkills.force = 'skill_xuanzhen_liangyi_force';
    unarmedHero.player.maxfp = 5000;
    unarmedHero.player.fp = 5000;
    syncPlayerDerivedCaps(unarmedHero, reg);
    unarmedHero.player.hp = unarmedHero.player.maxhp = unarmedHero.player.fullHp;

    const immEnemyCombat = startActiveDuel(unarmedHero, 'npc_p2_yuntai_xuanwei', reg, 'spar');
    immEnemyCombat.activeCombat!.enemyHp = 9000;
    immEnemyCombat.activeCombat!.enemyMaxHp = 9000;
    immEnemyCombat.activeCombat!.enemyFullHp = 9000;
    immEnemyCombat.activeCombat!.enemyFp = 0;
    immEnemyCombat.activeCombat!.playerCooldowns = { act_liangyi_anyong: 3 };
    immEnemyCombat.activeCombat!.enemyStunImmunityRounds = 1;
    // Immune enemy -> holds 圆转牵丝!
    expect(chooseBestCombatDecision(immEnemyCombat, reg).kind).toBe('attack');

    // Non-immune enemy with both 柔劲暗涌 & 圆转牵丝 ready -> picks 圆转牵丝 (full unit weight from baseNormalDmgEval!)
    const nonImmBoth = cloneState(immEnemyCombat);
    delete nonImmBoth.activeCombat!.enemyStunImmunityRounds;
    nonImmBoth.activeCombat!.playerCooldowns = {};
    const decCtrl = chooseBestCombatDecision(nonImmBoth, reg);
    expect(decCtrl.kind).toBe('special');
    if (decCtrl.kind === 'special') expect(decCtrl.activeId).toBe('act_liangyi_qiansi');

    // Unarmed 5000-FP duel at 45% HP vs 120-HP enemy -> Stage 1 lethal normal attack (NOT inhale!)
    const unarmedFinish = startActiveDuel(unarmedHero, 'npc_wu_instructor', reg, 'duel');
    unarmedFinish.player.hp = Math.floor(unarmedFinish.player.fullHp * 0.45);
    unarmedFinish.activeCombat!.enemyHp = 120;
    const decUnarmedFinish = chooseBestCombatDecision(unarmedFinish, reg);
    expect(decUnarmedFinish).toEqual({ kind: 'attack', fpPlusOverride: 1 });

    // 8) [V111-ADV-P2-02] Stage 1 duel safety margin: at 12% HP without poison, refuses self_hp_cost_pct 血煞燃脉
    const lowHpSelfCost = makeHero(reg, 11111);
    lowHpSelfCost.player.skills['skill_xiaoyao_chisha_claw'] = { level: 120, progress: 0 };
    lowHpSelfCost.player.equippedSkills.unarmed = 'skill_xiaoyao_chisha_claw';
    syncPlayerDerivedCaps(lowHpSelfCost, reg);
    const lowSelfDuel = startActiveDuel(lowHpSelfCost, 'npc_wu_instructor', reg, 'duel');
    lowSelfDuel.player.hp = Math.floor(lowSelfDuel.player.fullHp * 0.12);
    lowSelfDuel.player.fp = 80; // can cast 血煞燃脉 (55 fp), too low to kill with normal attack
    lowSelfDuel.activeCombat!.enemyHp = 220;
    lowSelfDuel.activeCombat!.playerCooldowns = { act_chisha_shigu: 3 };
    const decLowSelf = chooseBestCombatDecision(lowSelfDuel, reg);
    expect(decLowSelf.kind === 'special' ? decLowSelf.activeId : '').not.toBe('act_chisha_ranmai');

    // 9) Disarmed, 0-FP, full outer HP w/ internal injury, and zero-cheat hidden-stat invariance
    const disarmedSt = cloneState(c1);
    disarmedSt.player.skills['skill_wuguan_changquan'] = { level: 120, progress: 0 };
    disarmedSt.player.equippedSkills.unarmed = 'skill_wuguan_changquan';
    disarmedSt.activeCombat!.activeStatuses = [
      { id: 'player:disarm', side: 'player', kind: 'disarm', delta: 0, remainingRounds: 2 },
    ];
    const decDisarm = chooseBestCombatDecision(disarmedSt, reg);
    if (decDisarm.kind === 'special') {
      expect(['act_bagua_huifeng', 'act_bagua_bafang']).not.toContain(decDisarm.activeId);
    }
    expect(step(disarmedSt, { type: 'COMBAT_AUTO_TURN' }, reg).accepted).toBe(true);

    const zeroFpSpar = cloneState(c1);
    zeroFpSpar.player.fp = 0;
    expect(chooseBestCombatDecision(zeroFpSpar, reg)).toEqual({ kind: 'attack', fpPlusOverride: 0 });
    const zeroFpDuelLow = startActiveDuel(st, 'npc_p2_yuntai_xuanwei', reg, 'duel');
    zeroFpDuelLow.player.fp = 0;
    zeroFpDuelLow.player.hp = Math.floor(zeroFpDuelLow.player.fullHp * 0.2);
    zeroFpDuelLow.activeCombat!.enemyHp = 9000;
    expect(chooseBestCombatDecision(zeroFpDuelLow, reg).kind).toBe('soft_pause');

    const fullOuterInj = startActiveDuel(st, 'npc_p2_yuntai_xuanwei', reg, 'duel');
    fullOuterInj.activeCombat!.enemyHp = 9000;
    fullOuterInj.player.maxhp = Math.floor(fullOuterInj.player.fullHp * 0.38);
    fullOuterInj.player.hp = fullOuterInj.player.maxhp;
    expect(chooseBestCombatDecision(fullOuterInj, reg).kind).toBe('soft_pause');

    // Zero-cheat invariance: mutating hidden enemy pdef/eva/atk/hit/fp_plus produces strictly identical decision
    const mutatedBundle: ContentBundle = structuredClone(reg.bundle);
    const chu = mutatedBundle.npcs.find((n) => n.id === 'npc_p2_lone_hero_chu')!;
    chu.combat_stats.pdef = 250;
    chu.combat_stats.eva = 250;
    chu.combat_stats.atk = 250;
    chu.combat_stats.hit = 250;
    chu.combat_stats.fp_plus = 250;
    const mutatedReg = createContentRegistry(mutatedBundle);
    const chuBase = startActiveDuel(st, 'npc_p2_lone_hero_chu', reg, 'spar');
    chuBase.activeCombat!.enemyHp = 9000;
    chuBase.activeCombat!.enemyMaxHp = 9000;
    chuBase.activeCombat!.enemyFullHp = 9000;
    expect(chooseBestCombatDecision(chuBase, reg)).toEqual(chooseBestCombatDecision(chuBase, mutatedReg));
  });

  it('verifies 49-skill deriveSkillTier (9/6/14/20), static T0/non-T0 sort, save.ts strict validation & WXM1 zero-omission, and anping-demo SHA-256 freeze', () => {
    const world = loadWorldRegistry();
    const demo = loadDemoRegistry();

    // 1) Frozen anping-demo SHA-256 & ui_guide isolation
    const demoBytes = fs.readFileSync(DEMO_BUNDLE_PATH);
    expect(crypto.createHash('sha256').update(demoBytes).digest('hex').toUpperCase()).toBe(ANPING_DEMO_FROZEN_SHA256);
    expect(demo.bundle.ui_guide).toBeUndefined();
    expect(world.bundle.ui_guide).toContain('一 · 四维属性与资历');

    // 2) Exact 49-skill tier distribution (9 / 6 / 14 / 20) & anping-demo (6 / 2 / 0 / 0)
    const countTiers = (r: ContentRegistry) => {
      const c = [0, 0, 0, 0];
      for (const sk of r.skills) c[deriveSkillTier(sk)]! += 1;
      return c;
    };
    expect(countTiers(world)).toEqual([9, 6, 14, 20]);
    expect(countTiers(demo)).toEqual([6, 2, 0, 0]);
    expect(deriveSkillTier(world.getSkill('skill_wuguan_yanhui_step')!)).toBe(1);
    expect(deriveSkillTier(world.getSkill('skill_guiyuan_force')!)).toBe(1);
    expect(deriveSkillTier(world.getSkill('skill_huajian_fanghua_force')!)).toBe(3);

    // 3) Static sort in selectSkillsTextList & selectNpcTextSheet with unified T0 classic order
    const s = makeHero(world, 11109);
    s.player.skills['skill_qingfeng_sword'] = { level: 40, progress: 0 }; // T1
    s.player.skills['skill_lingxue_hanmei_sword'] = { level: 10, progress: 0 }; // T3
    s.player.skills['skill_xuanzhen_tayun_step'] = { level: 50, progress: 0 }; // T2
    s.player.skills['skill_literacy'] = { level: 30, progress: 0 }; // T0
    s.player.skills['skill_xiaoyao_shixue_jin'] = { level: 20, progress: 0 }; // T2 knowledge
    s.player.skills['basic_staff'] = { level: 10, progress: 0 };
    const list = selectSkillsTextList(s, world);
    const sectIds = list.filter((x) => !x.isBasic && x.slotCategory !== 'knowledge').map((x) => x.skillId);
    expect(sectIds).toEqual([
      'skill_lingxue_hanmei_sword',
      'skill_xuanzhen_tayun_step',
      'skill_qingfeng_sword',
    ]);
    const basicIds = list.filter((x) => x.isBasic && x.slotCategory !== 'knowledge').map((x) => x.skillId);
    expect(basicIds).toEqual([
      'basic_force',
      'basic_unarmed',
      'basic_sword',
      'basic_blade',
      'basic_staff',
      'basic_whip',
      'basic_dodge',
      'basic_parry',
    ]);
    const knowIds = list.filter((x) => x.slotCategory === 'knowledge').map((x) => x.skillId);
    expect(knowIds).toEqual(['skill_xiaoyao_shixue_jin', 'skill_literacy']);

    // 周教头 NPC drawer: 清风剑法 first (T1 weapon), followed by T1 unarmed/force/dodge, then T0 classic order
    const wuSheet = selectNpcTextSheet(s, 'npc_wu_instructor', world)!;
    expect(wuSheet.teachableSkills[0]!.skillId).toBe('skill_qingfeng_sword');
    expect(wuSheet.teachableSkills[0]!.tier).toBe(1);
    const wuT0 = wuSheet.teachableSkills.filter((x) => x.tier === 0).map((x) => x.skillId);
    expect(wuT0).toEqual([
      'basic_force',
      'basic_unarmed',
      'basic_sword',
      'basic_blade',
      'basic_staff',
      'basic_whip',
      'basic_dodge',
      'basic_parry',
    ]);

    // 玄微真人 NPC drawer: T3 (weapon -> unarmed -> force) -> T2 -> T1 -> T0 classic order
    const xwSheet = selectNpcTextSheet(s, 'npc_p2_yuntai_xuanwei', world)!;
    expect(xwSheet.teachableSkills.slice(0, 5).map((x) => x.skillId)).toEqual([
      'skill_xuanzhen_liangyi_sword',
      'skill_xuanzhen_liangyi_fist',
      'skill_xuanzhen_liangyi_force',
      'skill_xuanzhen_tayun_step',
      'skill_xuanzhen_qingshuang_blade',
    ]);

    // 4) save.ts strict integer/boolean validation + WXM1 zero/false omission + legacy compatibility
    const saveSt = startActiveDuel(s, 'npc_wu_instructor', world, 'spar');
    saveSt.activeCombat!.playerStunImmunityRounds = 0;
    saveSt.activeCombat!.enemyStunImmunityRounds = 0;
    saveSt.activeCombat!.playerStunFromTarget = false;
    saveSt.activeCombat!.enemyStunFromTarget = false;
    const wxmZero = encodeSaveCode(saveSt, { contentHash: world.contentHash, savedAtIso: '2027-01-01T00:00:00Z' });
    const decZero = decodeSaveCode(wxmZero);
    expect(decZero.ok).toBe(true);
    if (decZero.ok) {
      expect('playerStunImmunityRounds' in decZero.envelope.state.activeCombat!).toBe(false);
      expect('enemyStunImmunityRounds' in decZero.envelope.state.activeCombat!).toBe(false);
      expect('playerStunFromTarget' in decZero.envelope.state.activeCombat!).toBe(false);
      expect('enemyStunFromTarget' in decZero.envelope.state.activeCombat!).toBe(false);
    }

    // Non-zero/true values round-trip cleanly
    saveSt.activeCombat!.enemyStunImmunityRounds = 1;
    saveSt.activeCombat!.playerStunFromTarget = true;
    const wxmActive = encodeSaveCode(saveSt, { contentHash: world.contentHash, savedAtIso: '2027-01-01T00:00:00Z' });
    const decActive = decodeSaveCode(wxmActive);
    expect(decActive.ok).toBe(true);
    if (decActive.ok) {
      expect(decActive.envelope.state.activeCombat!.enemyStunImmunityRounds).toBe(1);
      expect(decActive.envelope.state.activeCombat!.playerStunFromTarget).toBe(true);
    }

    // Reject float / negative / non-boolean injection
    const badFloat = cloneState(saveSt);
    badFloat.activeCombat!.playerStunImmunityRounds = 1.5;
    const envFloat = serializeSaveEnvelope(badFloat, { slotId: 's1', contentHash: world.contentHash, savedAtIso: '2027-01-01T00:00:00Z' });
    expect(deserializeSaveEnvelope(envFloat).ok).toBe(false);

    const badNeg = cloneState(saveSt);
    badNeg.activeCombat!.enemyStunImmunityRounds = -1;
    const envNeg = serializeSaveEnvelope(badNeg, { slotId: 's1', contentHash: world.contentHash, savedAtIso: '2027-01-01T00:00:00Z' });
    expect(deserializeSaveEnvelope(envNeg).ok).toBe(false);

    const badBool = cloneState(saveSt);
    (badBool.activeCombat as unknown as Record<string, unknown>)['playerStunFromTarget'] = 'true';
    const envBool = serializeSaveEnvelope(badBool, { slotId: 's1', contentHash: world.contentHash, savedAtIso: '2027-01-01T00:00:00Z' });
    expect(deserializeSaveEnvelope(envBool).ok).toBe(false);
  });
});
