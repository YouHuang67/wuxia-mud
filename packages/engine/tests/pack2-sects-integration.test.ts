import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentRegistry,
} from '@wuxia/content-schema';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { describe, expect, it } from 'vitest';
import {
  BOUNTY_EVIL_COMPLETED_VAR_KEY,
  BOUNTY_GOLD_CAP,
  BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY,
  CUSTOM_WEAPON_ITEM_ID,
  computeIdleRates,
  createNewGame,
  decodeSaveCode,
  derivePlayerStats,
  deserializeSaveEnvelope,
  encodeSaveCode,
  reconcileStateWithRegistry,
  renderRegionAsciiMapGrid,
  resolvePerceivedNpcRealm,
  selectCombatTextDeck,
  selectDialogueTextFrame,
  selectFlyAnchorsTextList,
  selectJournalTextList,
  sha256Hex,
  step,
  summarizeCombatStatuses,
  type GameState,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(
  __dirname,
  '../../content-schema/dist/wuxia-world.bundle.json',
);

let cachedWorld: ContentRegistry | null = null;
function loadWorldRegistry(): ContentRegistry {
  if (!cachedWorld) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as unknown;
    cachedWorld = createContentRegistry(assertValidContentBundle(raw));
  }
  return cachedWorld;
}

function advanceDialogueToChoices(state: GameState, reg: ContentRegistry): GameState {
  let cur = state;
  for (let i = 0; i < 8; i += 1) {
    const vm = selectDialogueTextFrame(cur, reg);
    if (!vm || !vm.hasMoreLines) break;
    cur = step(cur, { type: 'ADVANCE_DIALOGUE' }, reg).nextState;
  }
  return cur;
}

function talkAndChoose(
  state: GameState,
  npcId: string,
  choiceId: string,
  reg: ContentRegistry,
): { accepted: boolean; nextState: GameState; rejectReason?: string } {
  let s = step(state, { type: 'TALK_NPC', npcId }, reg).nextState;
  s = advanceDialogueToChoices(s, reg);
  const res = step(s, { type: 'CHOOSE_DIALOGUE', choiceId }, reg);
  const endState = res.nextState.activeDialogue
    ? step(res.nextState, { type: 'END_DIALOGUE' }, reg).nextState
    : res.nextState;
  return {
    accepted: res.accepted,
    nextState: endState,
    ...(res.rejectReason ? { rejectReason: res.rejectReason } : {}),
  };
}

describe('v1.0.0 Wave B Pack 2 (Three Sects + Crossroads + Free-Practitioner + Dual Bounties) End-to-End', () => {
  it('completes all 3 sects 3-act hierarchy, verifies 1st-gen anti-cutoff, idle_rate_bonus, and [V1-REC-01] Bagua gender rules', () => {
    const reg = loadWorldRegistry();

    // --- 1. 玄真观（云台山 · 三幕升拜 + 一代防断学 + 心法挂机加成 0.30） ---
    let xz = createNewGame(
      { name: '云台女侠', gender: 1, innate: { str: 16, agi: 18, int: 24, bon: 22 }, seed: 202621 },
      reg,
    );
    xz.player.exp = 300_000;
    xz.player.potential = 500;
    xz.player.maxfp = 1200;
    xz.player.fp = 1200;

    // Walk naturally from anping_home -> ... -> anping_south_pond -> central_crossroads -> yuntai_foot -> yuntai_courtyard
    xz = step(xz, { type: 'TELEPORT', targetNodeId: 'anping_south_pond' }, reg).nextState;
    xz = step(xz, { type: 'MOVE', targetNodeId: 'central_crossroads' }, reg).nextState;
    xz = step(xz, { type: 'MOVE', targetNodeId: 'yuntai_foot' }, reg).nextState;
    xz = step(xz, { type: 'MOVE', targetNodeId: 'yuntai_courtyard' }, reg).nextState;

    // Act 1: Join 松风道人
    const joinXz = talkAndChoose(xz, 'npc_p2_yuntai_songfeng', 'join_xuanzhen', reg);
    expect(joinXz.accepted).toBe(true);
    xz = joinXz.nextState;
    expect(xz.player.sectId).toBe('sect_xuanzhen');
    expect(xz.player.teacherId).toBe('npc_p2_yuntai_songfeng');
    expect(xz.rumors.some((r) => r.id === 'rumor_p2_xuanzhen_trial' && r.status === 'active')).toBe(true);

    // Act 2: Defeat 叛门剑匪 -> report to 鹤亭道人 -> promote to 2nd master
    xz.npcOverrides['npc_p2_yuntai_traitor'] = { defeatedCount: 1 };
    xz.player.skills['skill_xuanzhen_liangyi_force'] = { level: 100, progress: 0 };
    xz.player.skills['basic_force'] = { level: 60, progress: 0 };
    xz.player.equippedSkills.force = 'skill_xuanzhen_liangyi_force';
    const trialXz = talkAndChoose(xz, 'npc_p2_yuntai_heting', 'report_xuanzhen_trial', reg);
    expect(trialXz.accepted).toBe(true);
    xz = trialXz.nextState;
    expect(xz.rumors.find((r) => r.id === 'rumor_p2_xuanzhen_trial')?.status).toBe('resolved');

    // Before sparring current master (松风道人), cannot promote to 鹤亭道人
    expect(talkAndChoose(xz, 'npc_p2_yuntai_heting', 'promote_heting', reg).accepted).toBe(false);
    xz.flags['flag_grad_cur'] = true;
    const promHeting = talkAndChoose(xz, 'npc_p2_yuntai_heting', 'promote_heting', reg);
    expect(promHeting.accepted).toBe(true);
    xz = promHeting.nextState;
    expect(xz.player.teacherId).toBe('npc_p2_yuntai_heting');
    expect(xz.flags['flag_grad_cur']).toBeUndefined();

    // CRITICAL anti-cutoff: after promoting to 鹤亭道人, 1st-gen 松风道人 STILL teaches入门基础武学!
    const learnFromSongfeng = step(
      xz,
      { type: 'LEARN_SKILL', npcId: 'npc_p2_yuntai_songfeng', skillId: 'skill_xuanzhen_liangyi_fist' },
      reg,
    );
    expect(learnFromSongfeng.accepted).toBe(true);
    xz = learnFromSongfeng.nextState;

    // Act 3: Move to yuntai_hall -> graduate from 鹤亭道人 -> promote to 玄微真人 (int >= 26 via literacy/innate)
    xz.player.skills['skill_literacy'] = { level: 30, progress: 0 };
    xz = step(xz, { type: 'MOVE', targetNodeId: 'yuntai_hall' }, reg).nextState;
    expect(talkAndChoose(xz, 'npc_p2_yuntai_xuanwei', 'promote_xuanwei', reg).accepted).toBe(false);
    xz.flags['flag_grad_cur'] = true;
    const promXuanwei = talkAndChoose(xz, 'npc_p2_yuntai_xuanwei', 'promote_xuanwei', reg);
    expect(promXuanwei.accepted).toBe(true);
    xz = promXuanwei.nextState;
    expect(xz.player.teacherId).toBe('npc_p2_yuntai_xuanwei');
    expect(
      step(
        xz,
        { type: 'LEARN_SKILL', npcId: 'npc_p2_yuntai_xuanwei', skillId: 'skill_xuanzhen_liangyi_sword' },
        reg,
      ).accepted,
    ).toBe(true);
    // Verify idle_rate_bonus = 0.30 actively boosts computeIdleRates
    const rates = computeIdleRates(xz, reg);
    expect(rates.idleRateBonus).toBe(0.3);
    expect(rates.bonusPct).toBeGreaterThanOrEqual(30);

    // --- 2. 八卦门（北境堡寨 · [V1-REC-01] 男三幕升拜 + 女侠自由进堂切磋不软锁） ---
    let bgMale = createNewGame(
      { name: '镇远男儿', gender: 0, innate: { str: 26, agi: 18, int: 16, bon: 20 }, seed: 202622 },
      reg,
    );
    bgMale.player.exp = 300_000;
    bgMale.player.potential = 500;
    bgMale.player.maxfp = 1000;
    bgMale.player.fp = 1000;

    bgMale = step(bgMale, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, reg).nextState;
    bgMale = step(bgMale, { type: 'MOVE', targetNodeId: 'central_north_pass' }, reg).nextState;
    bgMale = step(bgMale, { type: 'MOVE', targetNodeId: 'zhenyuan_gate' }, reg).nextState;
    bgMale = step(bgMale, { type: 'MOVE', targetNodeId: 'zhenyuan_yard' }, reg).nextState;

    const joinBg = talkAndChoose(bgMale, 'npc_p2_bagua_tie_zhenyue', 'join_bagua', reg);
    expect(joinBg.accepted).toBe(true);
    bgMale = joinBg.nextState;
    expect(bgMale.player.sectId).toBe('sect_bagua');

    bgMale.npcOverrides['npc_p2_bagua_traitor'] = { defeatedCount: 1 };
    bgMale.player.skills['skill_bagua_kaishan_blade'] = { level: 100, progress: 0 };
    bgMale = talkAndChoose(bgMale, 'npc_p2_bagua_han_qianren', 'report_bagua_trial', reg).nextState;
    bgMale.flags['flag_grad_cur'] = true;
    bgMale = talkAndChoose(bgMale, 'npc_p2_bagua_han_qianren', 'promote_han', reg).nextState;
    expect(bgMale.player.teacherId).toBe('npc_p2_bagua_han_qianren');
    // 1st-gen anti-cutoff
    expect(
      step(
        bgMale,
        { type: 'LEARN_SKILL', npcId: 'npc_p2_bagua_tie_zhenyue', skillId: 'skill_bagua_zhuanbu_palm' },
        reg,
      ).accepted,
    ).toBe(true);

    bgMale = step(bgMale, { type: 'MOVE', targetNodeId: 'zhenyuan_hall' }, reg).nextState;
    bgMale.flags['flag_grad_cur'] = true;
    const promYan = talkAndChoose(bgMale, 'npc_p2_bagua_yan_zidian', 'promote_yan', reg);
    expect(promYan.accepted).toBe(true);
    expect(promYan.nextState.player.teacherId).toBe('npc_p2_bagua_yan_zidian');

    // Female traveler visits Bagua fort: CANNOT join_bagua, CAN walk into zhenyuan_hall & spar 严紫电!
    let bgFemale = createNewGame(
      { name: '寒玉女剑', gender: 1, innate: { str: 20, agi: 22, int: 20, bon: 18 }, seed: 202623 },
      reg,
    );
    bgFemale = step(bgFemale, { type: 'TELEPORT', targetNodeId: 'zhenyuan_gate' }, reg).nextState;
    const enterYard = step(bgFemale, { type: 'MOVE', targetNodeId: 'zhenyuan_yard' }, reg);
    expect(enterYard.accepted).toBe(true);
    bgFemale = enterYard.nextState;

    const joinBlocked = talkAndChoose(bgFemale, 'npc_p2_bagua_tie_zhenyue', 'join_bagua', reg);
    expect(joinBlocked.accepted).toBe(false);
    expect(bgFemale.player.sectId).toBeNull();

    const enterHall = step(bgFemale, { type: 'MOVE', targetNodeId: 'zhenyuan_hall' }, reg);
    expect(enterHall.accepted).toBe(true);
    bgFemale = enterHall.nextState;
    const sparYan = talkAndChoose(bgFemale, 'npc_p2_bagua_yan_zidian', 'spar_yan', reg);
    expect(sparYan.accepted).toBe(true);
    expect(sparYan.nextState.activeCombat?.enemyId).toBe('npc_p2_bagua_yan_zidian');
    expect(sparYan.nextState.activeCombat?.mode).toBe('spar');

    // --- 3. 凌雪剑派（寒玉山寨 · 三幕升拜 + 一代防断学） ---
    let lx = createNewGame(
      { name: '雪岭少侠', gender: 0, innate: { str: 16, agi: 24, int: 18, bon: 22 }, seed: 202624 },
      reg,
    );
    lx.player.exp = 300_000;
    lx.player.potential = 500;
    lx.player.maxfp = 1000;
    lx.player.fp = 1000;
    lx.player.skills['basic_force'] = { level: 50, progress: 0 }; // bon = 22 + 5 = 27 >= 26

    lx = step(lx, { type: 'TELEPORT', targetNodeId: 'central_north_pass' }, reg).nextState;
    lx = step(lx, { type: 'MOVE', targetNodeId: 'hanmei_pass' }, reg).nextState;
    lx = step(lx, { type: 'MOVE', targetNodeId: 'hanmei_garden' }, reg).nextState;
    lx = talkAndChoose(lx, 'npc_p2_lingxue_lingshuang', 'join_lingxue', reg).nextState;
    expect(lx.player.sectId).toBe('sect_lingxue');

    lx.npcOverrides['npc_p2_lingxue_bandit'] = { defeatedCount: 1 };
    lx.player.skills['skill_lingxue_chuxue_sword'] = { level: 60, progress: 0 };
    lx = talkAndChoose(lx, 'npc_p2_lingxue_qin_fengjian', 'report_lingxue_trial', reg).nextState;
    expect(lx.rumors.find((r) => r.id === 'rumor_p2_lingxue_trial')?.status).toBe('resolved');
    lx.flags['flag_grad_cur'] = true;
    lx = talkAndChoose(lx, 'npc_p2_lingxue_qin_fengjian', 'promote_qin', reg).nextState;
    expect(lx.player.teacherId).toBe('npc_p2_lingxue_qin_fengjian');
    // 1st-gen anti-cutoff
    expect(
      step(
        lx,
        { type: 'LEARN_SKILL', npcId: 'npc_p2_lingxue_lingshuang', skillId: 'skill_lingxue_shuofeng_claw' },
        reg,
      ).accepted,
    ).toBe(true);

    lx.player.skills['skill_lingxue_hanmei_sword'] = { level: 100, progress: 0 };
    lx = step(lx, { type: 'MOVE', targetNodeId: 'hanmei_hall' }, reg).nextState;
    lx.flags['flag_grad_cur'] = true;
    const promBai = talkAndChoose(lx, 'npc_p2_lingxue_bai_chenshuang', 'promote_bai', reg);
    expect(promBai.accepted).toBe(true);
    expect(promBai.nextState.player.teacherId).toBe('npc_p2_lingxue_bai_chenshuang');
  });

  it('flies across all 5 light-foot anchors after visiting and renders all 5 regions 14-col maps cleanly', () => {
    const reg = loadWorldRegistry();
    let s = createNewGame(
      { name: '踏云客', gender: 0, innate: { str: 18, agi: 26, int: 18, bon: 18 }, seed: 202625 },
      reg,
    );
    s.player.skills['basic_dodge'] = { level: 80, progress: 0 };
    s.player.skills['skill_wuguan_yanhui_step'] = { level: 40, progress: 0 };
    s.player.equippedSkills.dodge = 'skill_wuguan_yanhui_step';
    s.player.maxfp = 2000;
    s.player.fp = 2000;

    // Unvisited anchor is locked/hidden
    expect(step(s, { type: 'FLY_TO_ANCHOR', anchorId: 'anchor_hanmei_pass' }, reg).accepted).toBe(false);

    // Visit all 5 anchor nodes
    const anchorNodes = [
      'anping_west',
      'central_crossroads',
      'yuntai_foot',
      'zhenyuan_gate',
      'hanmei_pass',
    ];
    for (const nid of anchorNodes) {
      s = step(s, { type: 'TELEPORT', targetNodeId: nid }, reg).nextState;
    }

    const anchors = selectFlyAnchorsTextList(s, reg);
    expect(anchors).toHaveLength(5);

    // Move indoors into a safe room (anping_inn) and fly across all 4 other anchors sequentially
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_inn' }, reg).nextState;
    for (const anchorId of [
      'anchor_central_crossroads',
      'anchor_yuntai_foot',
      'anchor_zhenyuan_gate',
      'anchor_hanmei_pass',
      'anchor_anping_west',
    ]) {
      const fpBefore = s.player.fp;
      const flyRes = step(s, { type: 'FLY_TO_ANCHOR', anchorId }, reg);
      expect(flyRes.accepted).toBe(true);
      s = flyRes.nextState;
      expect(s.player.fp).toBe(fpBefore - 200);
      expect(s.previousNodeId).toBeNull();
      expect(step(s, { type: 'GO_BACK' }, reg).accepted).toBe(false);
    }

    // Verify all 5 regions render strict 14-col pure fullwidth grids
    for (const region of reg.regions) {
      const grid = renderRegionAsciiMapGrid(s, region);
      for (const row of grid.gridRows) {
        expect(row).toHaveLength(14);
      }
    }
  });

  it('runs righteous (陈捕头) and evil (阎九针) dual-track dynamic bounties plus 顾先生 180 & 楚寒江 250 mentorship', () => {
    const reg = loadWorldRegistry();
    let s = createNewGame(
      { name: '双轨行者', gender: 0, innate: { str: 22, agi: 20, int: 20, bon: 18 }, seed: 202626 },
      reg,
    );
    s.player.exp = 250_000;
    s.player.potential = 500;
    s.player.gold = 10_000;
    s.player.skills['basic_unarmed'] = { level: 160, progress: 0 };
    s.player.skills['basic_dodge'] = { level: 160, progress: 0 };
    s.player.skills['basic_parry'] = { level: 160, progress: 0 };
    s.player.skills['skill_wuguan_changquan'] = { level: 120, progress: 0 };
    s.player.equippedSkills.unarmed = 'skill_wuguan_changquan';
    s.player.equippedSkills.parry = 'skill_wuguan_changquan';

    // 1) Righteous bounty at 陈捕头 (morals = 128)
    s.player.exp = 15_000;
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_yamen' }, reg).nextState;
    const accRight = step(s, { type: 'ACCEPT_BOUNTY', npcId: 'npc_anping_chen_butou' }, reg);
    expect(accRight.accepted).toBe(true);
    s = accRight.nextState;
    expect(s.activeBounty?.track).toBe('righteous');
    expect(s.activeBounty!.rewardGold).toBeLessThanOrEqual(BOUNTY_GOLD_CAP);

    const rTargetNode = s.activeBounty!.targetNodeId;
    const rEnemyId = s.activeBounty!.enemyId;
    s.player.exp = 500_000;
    s.player.skills['basic_force'] = { level: 160, progress: 0 };
    s.player.maxfp = 2000;
    s.player.fp = 2000;
    s.player.fpPlus = 60;
    const dr = derivePlayerStats(s.player, reg);
    s.player.fullHp = dr.fullHp;
    s.player.maxhp = dr.fullHp;
    s.player.hp = dr.fullHp;
    s = step(s, { type: 'TELEPORT', targetNodeId: rTargetNode }, reg).nextState;
    s = step(s, { type: 'START_COMBAT', npcId: rEnemyId, mode: 'duel' }, reg).nextState;
    for (let i = 0; i < 60 && s.activeCombat; i += 1) {
      s.player.maxhp = dr.fullHp;
      s.player.hp = dr.fullHp;
      s = step(s, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    expect(s.activeBounty?.status).toBe('completed');
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_yamen' }, reg).nextState;
    const claimRight = step(s, { type: 'CLAIM_BOUNTY', npcId: 'npc_anping_chen_butou' }, reg);
    expect(claimRight.accepted).toBe(true);
    s = claimRight.nextState;
    expect(s.vars[BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY]).toBe(1);

    // 2) Evil dark bounty at 阎九针 (central_crossroads)
    s.player.exp = 15_000;
    s = step(s, { type: 'TELEPORT', targetNodeId: 'central_crossroads' }, reg).nextState;
    expect(step(s, { type: 'ACCEPT_BOUNTY', npcId: 'npc_p2_yan_jiuzhen' }, reg).accepted).toBe(false);
    s.player.morals = 90;
    const accEvil = step(s, { type: 'ACCEPT_BOUNTY', npcId: 'npc_p2_yan_jiuzhen' }, reg);
    expect(accEvil.accepted).toBe(true);
    s = accEvil.nextState;
    expect(s.activeBounty?.track).toBe('evil');

    const eTargetNode = s.activeBounty!.targetNodeId;
    const eEnemyId = s.activeBounty!.enemyId;
    s.player.exp = 800_000;
    s.player.skills['basic_unarmed'] = { level: 240, progress: 0 };
    s.player.skills['skill_xiaoyao_pojun_fist'] = { level: 200, progress: 0 };
    s.player.equippedSkills.unarmed = 'skill_xiaoyao_pojun_fist';
    const de = derivePlayerStats(s.player, reg);
    s.player.fullHp = de.fullHp;
    s.player.maxhp = de.fullHp;
    s.player.hp = de.fullHp;
    s.player.fp = s.player.maxfp;
    s = step(s, { type: 'TELEPORT', targetNodeId: eTargetNode }, reg).nextState;
    const startEvil = step(s, { type: 'START_COMBAT', npcId: eEnemyId, mode: 'duel' }, reg);
    expect(startEvil.accepted).toBe(true);
    s = startEvil.nextState;
    for (let i = 0; i < 60 && s.activeCombat; i += 1) {
      s.player.maxhp = s.player.fullHp;
      s.player.hp = s.player.fullHp;
      s.player.fp = s.player.maxfp;
      s = step(s, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    expect(s.activeBounty?.status).toBe('completed');
    s = step(s, { type: 'TELEPORT', targetNodeId: 'central_crossroads' }, reg).nextState;
    const claimEvil = step(s, { type: 'CLAIM_BOUNTY', npcId: 'npc_p2_yan_jiuzhen' }, reg);
    expect(claimEvil.accepted).toBe(true);
    s = claimEvil.nextState;
    expect(s.vars[BOUNTY_EVIL_COMPLETED_VAR_KEY]).toBe(1);

    // 3) 顾先生 monotonic literacy expansion 60 -> 180 (tier 60..79 charges 150 gold per level)
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_academy' }, reg).nextState;
    s.player.skills['skill_literacy'] = { level: 60, progress: 0, tuitionPaidLevel: 59 };
    const goldPreLit = s.player.gold;
    const learnLit60 = step(
      s,
      { type: 'LEARN_SKILL', npcId: 'npc_anping_gu_xiansheng', skillId: 'skill_literacy' },
      reg,
    );
    expect(learnLit60.accepted).toBe(true);
    expect(learnLit60.nextState.player.gold).toBe(goldPreLit - 150);

    // 4) 楚寒江 at anping_inn teaches all 8 basic skills up to 250 when exp >= 200,000
    s = step(learnLit60.nextState, { type: 'TELEPORT', targetNodeId: 'anping_inn' }, reg).nextState;
    s.player.skills['basic_sword'] = { level: 180, progress: 0 };
    s.player.exp = 100_000;
    expect(
      step(s, { type: 'LEARN_SKILL', npcId: 'npc_p2_lone_hero_chu', skillId: 'basic_sword' }, reg).accepted,
    ).toBe(false);
    s.player.exp = 700_000; // >= floor(180^3 / 10) = 583,200 AND >= 200,000
    expect(
      step(s, { type: 'LEARN_SKILL', npcId: 'npc_p2_lone_hero_chu', skillId: 'basic_sword' }, reg).accepted,
    ).toBe(true);
  });

  it('completes Quests #4, #5, #6 (including 6-hit 寒梅点星 unlock), free-practitioner manuals (sect_xiaoyao), and 铜框老花镜 anti-softlock', () => {
    const reg = loadWorldRegistry();

    // --- Quest #4 (陈伯残卷换破军拳谱 + 研读归入 sect_xiaoyao + 防误交确认与借阅兜底) ---
    let q4 = createNewGame(
      { name: '逍遥散人', gender: 1, innate: { str: 18, agi: 20, int: 24, bon: 18 }, seed: 202627 },
      reg,
    );
    q4.player.exp = 200_000;
    q4.player.potential = 500;
    q4.player.skills['skill_literacy'] = { level: 100, progress: 0 };
    q4 = step(q4, { type: 'TELEPORT', targetNodeId: 'zhenyuan_gate' }, reg).nextState;
    q4.npcOverrides['npc_p2_bagua_traitor'] = { defeatedCount: 1 };

    const recScroll = talkAndChoose(q4, 'npc_p2_bagua_chenbo', 'recover_shenfa_scroll', reg);
    expect(recScroll.accepted).toBe(true);
    q4 = recScroll.nextState;
    expect(q4.inventory.some((i) => i.itemId === 'item_manual_shenfa_scroll')).toBe(true);

    // Before reading scroll, 陈伯 warns with confirmSpec!
    let warnView = step(q4, { type: 'TALK_NPC', npcId: 'npc_p2_bagua_chenbo' }, reg).nextState;
    warnView = advanceDialogueToChoices(warnView, reg);
    const warnChoice = selectDialogueTextFrame(warnView, reg)?.choices.find(
      (c) => c.choiceId === 'trade_scroll_warn',
    );
    expect(warnChoice?.confirmSpec?.confirmLabel).toBe('仍要立刻交换');
    q4 = step(warnView, { type: 'END_DIALOGUE' }, reg).nextState;

    // Study 《泛黄身法残卷》 -> auto-joins sect_xiaoyao & learns 流风回雪步!
    const studyScroll = step(
      q4,
      { type: 'STUDY_MANUAL', itemId: 'item_manual_shenfa_scroll', skillId: 'skill_xiaoyao_liufeng_step', maxSteps: 10 },
      reg,
    );
    expect(studyScroll.accepted).toBe(true);
    q4 = studyScroll.nextState;
    expect(q4.player.sectId).toBe('sect_xiaoyao');
    expect(q4.player.skills['skill_xiaoyao_liufeng_step']?.level ?? 0).toBeGreaterThanOrEqual(1);

    // Trade scroll safely for 《破军拳谱》 & resolve rumor_p2_q4_chenbo
    const tradePojun = talkAndChoose(q4, 'npc_p2_bagua_chenbo', 'trade_scroll_safe', reg);
    expect(tradePojun.accepted).toBe(true);
    q4 = tradePojun.nextState;
    expect(q4.inventory.some((i) => i.itemId === 'item_manual_pojun_fist')).toBe(true);
    expect(q4.inventory.some((i) => i.itemId === 'item_manual_shenfa_scroll')).toBe(false);
    expect(selectJournalTextList(q4).rumors.some((r) => r.startsWith('【已结】') && r.includes('陈伯'))).toBe(true);

    const studyPojun = step(
      q4,
      { type: 'STUDY_MANUAL', itemId: 'item_manual_pojun_fist', skillId: 'skill_xiaoyao_pojun_fist', maxSteps: 10 },
      reg,
    );
    expect(studyPojun.accepted).toBe(true);
    expect(studyPojun.nextState.player.skills['skill_xiaoyao_pojun_fist']?.level ?? 0).toBeGreaterThanOrEqual(1);

    // --- 幽谷《赤煞残经》+ 铜框老花镜平替防软锁 + 嗜血劲被动 ---
    q4.player.gold = 1000;
    q4 = step(q4, { type: 'TELEPORT', targetNodeId: 'anping_market' }, reg).nextState;
    const buyBrass = step(
      q4,
      { type: 'BUY_ITEM', npcId: 'npc_anping_zhang_tailor', itemId: 'item_acc_brass_glasses', count: 1 },
      reg,
    );
    expect(buyBrass.accepted).toBe(true);
    q4 = buyBrass.nextState;

    q4 = step(q4, { type: 'TELEPORT', targetNodeId: 'yuntai_hollow' }, reg).nextState;
    // Righteous player cannot decipher 《赤煞残经》 yet
    expect(step(q4, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_yuntai_hollow_wall' }, reg).accepted).toBe(false);
    q4.player.morals = 95;
    const hollowRes = step(q4, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_yuntai_hollow_wall' }, reg);
    expect(hollowRes.accepted).toBe(true);
    q4 = hollowRes.nextState;
    expect(q4.inventory.some((i) => i.itemId === 'item_manual_chisha_remnant')).toBe(true);
    expect(q4.rumors.find((r) => r.id === 'rumor_p2_yuntai_hollow')?.status).toBe('resolved');

    const studyBlood = step(
      q4,
      { type: 'STUDY_MANUAL', itemId: 'item_manual_chisha_remnant', skillId: 'skill_xiaoyao_shixue_jin', maxSteps: 80 },
      reg,
    );
    expect(studyBlood.accepted).toBe(true);
    q4 = studyBlood.nextState;
    q4.player.skills['skill_xiaoyao_shixue_jin'] = { level: 100, progress: 0 };
    expect(derivePlayerStats(q4.player, reg).passiveLifestealRatio).toBeCloseTo(0.2, 5);

    // --- Quest #5 (10 桂花米糕换青烟轻罗衫，幂等结传闻) ---
    q4 = step(q4, { type: 'TELEPORT', targetNodeId: 'anping_inn' }, reg).nextState;
    const buyCakes = step(
      q4,
      { type: 'BUY_ITEM', npcId: 'npc_anping_liu_sanniang', itemId: 'item_osmanthus_cake', count: 10 },
      reg,
    );
    expect(buyCakes.accepted).toBe(true);
    q4 = step(buyCakes.nextState, { type: 'TELEPORT', targetNodeId: 'central_crossroads' }, reg).nextState;
    const q5Res = talkAndChoose(q4, 'npc_p2_shen_shaoyou', 'deliver_osmanthus_cakes', reg);
    expect(q5Res.accepted).toBe(true);
    q4 = q5Res.nextState;
    expect(q4.inventory.some((i) => i.itemId === 'item_armor_qingyan_robe')).toBe(true);
    expect(q4.rumors.find((r) => r.id === 'rumor_p2_q5_qingyan')?.status).toBe('resolved');

    // --- Quest #6 (雪崖剑碑取【寒梅玉简】补全寒梅点星 5->6 剑连刺) + 清心解毒丹 ---
    let q6 = createNewGame(
      { name: '寒梅剑主', gender: 1, innate: { str: 18, agi: 26, int: 18, bon: 18 }, seed: 202628 },
      reg,
    );
    q6.player.exp = 800_000;
    q6.player.maxfp = 2500;
    q6.player.fp = 2500;
    q6.player.skills['basic_sword'] = { level: 180, progress: 0 };
    q6.player.skills['skill_lingxue_hanmei_sword'] = { level: 150, progress: 0 };
    q6.player.skills['basic_dodge'] = { level: 160, progress: 0 };
    q6.player.skills['skill_lingxue_jinghong_step'] = { level: 140, progress: 0 };
    q6.player.skills['basic_force'] = { level: 160, progress: 0 };
    q6.player.skills['skill_lingxue_hanyu_force'] = { level: 140, progress: 0 };
    q6.player.skills['basic_parry'] = { level: 160, progress: 0 };
    q6.player.equippedSkills = {
      unarmed: null,
      weapon: 'skill_lingxue_hanmei_sword',
      dodge: 'skill_lingxue_jinghong_step',
      force: 'skill_lingxue_hanyu_force',
      parry: 'skill_lingxue_hanmei_sword',
      magic: null,
    };
    q6.inventory.push({ itemId: 'item_weapon_hanmei_sword', quantity: 1 });
    q6.inventory.push({ itemId: 'item_med_jiedu_pill', quantity: 1 });
    q6.player.equippedGear.weapon = 'item_weapon_hanmei_sword';
    const d6 = derivePlayerStats(q6.player, reg);
    q6.player.fullHp = d6.fullHp;
    q6.player.maxhp = d6.fullHp;
    q6.player.hp = d6.fullHp;

    // Before getting 寒梅玉简: 寒梅点星 fires 5 hits; 玉霜护体 adds +30 pdef; 清心解毒丹 clears poison at full HP!
    q6.player.age = 29;
    const d6Adult = derivePlayerStats(q6.player, reg);
    q6.player.fullHp = d6Adult.fullHp;
    q6.player.maxhp = d6Adult.fullHp;
    q6.player.hp = d6Adult.fullHp;
    q6 = step(q6, { type: 'TELEPORT', targetNodeId: 'hanmei_hall' }, reg).nextState;
    let cBefore = step(q6, { type: 'START_COMBAT', npcId: 'npc_p2_lingxue_bai_chenshuang', mode: 'spar' }, reg).nextState;
    expect(cBefore.activeCombat).not.toBeNull();
    cBefore.activeCombat!.playerStunRounds = 0;
    const frostGuard = step(cBefore, { type: 'COMBAT_SPECIAL', activeId: 'act_lingxue_yushuang' }, reg);
    expect(frostGuard.accepted).toBe(true);
    cBefore = frostGuard.nextState;
    expect(summarizeCombatStatuses(cBefore.activeCombat?.activeStatuses, 'player').pdefDelta).toBe(30);

    // Inject poison at full HP and verify 清心解毒丹 cures it
    cBefore.player.hp = cBefore.player.maxhp;
    cBefore.activeCombat!.activeStatuses = [
      ...(cBefore.activeCombat!.activeStatuses ?? []),
      { id: 'player:poison', side: 'player', kind: 'poison', delta: 15, remainingRounds: 2 },
    ];
    cBefore.activeCombat!.usedItemThisRound = false;
    cBefore.activeCombat!.playerStunRounds = 0;
    cBefore.activeCombat!.mode = 'duel'; // spar forbids item use; duel allows antidote
    const cured = step(cBefore, { type: 'COMBAT_USE_ITEM', itemId: 'item_med_jiedu_pill' }, reg);
    expect(cured.accepted).toBe(true);
    expect(summarizeCombatStatuses(cured.nextState.activeCombat?.activeStatuses, 'player').poisonDamagePerRound).toBe(0);

    const fiveHitRes = step(cured.nextState, { type: 'COMBAT_SPECIAL', activeId: 'act_lingxue_dianxing' }, reg);
    expect(fiveHitRes.accepted).toBe(true);
    expect(fiveHitRes.events.filter((e) => e.type === 'COMBAT_TURN' && e.actor === 'player')).toHaveLength(5);

    // Now go to hanmei_cliff, defeat leopard, inspect 雪崖剑碑 -> receive key_p2_hanmei_jade_slip!
    q6 = step(q6, { type: 'TELEPORT', targetNodeId: 'hanmei_cliff' }, reg).nextState;
    expect(step(q6, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_hanmei_stele' }, reg).accepted).toBe(false);
    q6.npcOverrides['npc_p2_lingxue_leopard'] = { defeatedCount: 1 };
    const steleRes = step(q6, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_hanmei_stele' }, reg);
    expect(steleRes.accepted).toBe(true);
    q6 = steleRes.nextState;
    expect(q6.keyCollectibles).toContain('key_p2_hanmei_jade_slip');
    expect(q6.rumors.find((r) => r.id === 'rumor_p2_q6_hanmei_cliff')?.status).toBe('resolved');

    // Return to 白沉霜: verify jade slip & cast 寒梅点星 -> NOW fires 6 hits!
    q6 = step(q6, { type: 'TELEPORT', targetNodeId: 'hanmei_hall' }, reg).nextState;
    const verifySlip = talkAndChoose(q6, 'npc_p2_lingxue_bai_chenshuang', 'verify_jade_slip', reg);
    expect(verifySlip.accepted).toBe(true);
    q6 = verifySlip.nextState;

    const cAfter = step(q6, { type: 'START_COMBAT', npcId: 'npc_p2_lingxue_bai_chenshuang', mode: 'spar' }, reg).nextState;
    expect(cAfter.activeCombat).not.toBeNull();
    cAfter.activeCombat!.playerStunRounds = 0;
    const sixHitRes = step(cAfter, { type: 'COMBAT_SPECIAL', activeId: 'act_lingxue_dianxing' }, reg);
    expect(sixHitRes.accepted).toBe(true);
    expect(sixHitRes.events.filter((e) => e.type === 'COMBAT_TURN' && e.actor === 'player')).toHaveLength(6);
  });

  it('migrates both v0.1.2 (anping-demo) and v0.2.0 (anping_town) legacy saves into Pack 2 wuxia-world with zero errors', () => {
    const demoReg = loadAnpingDemoRegistry();
    const worldReg = loadWorldRegistry();

    const makeEnvelope = (state: GameState, engineVersion: string, hash: string): string => {
      const rawObj = JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
      if (engineVersion === '0.1.2') {
        delete rawObj['cooldowns'];
        delete (rawObj['player'] as Record<string, unknown>)['ageProgressSec'];
      }
      delete (rawObj['player'] as Record<string, unknown>)['teacherId'];
      delete rawObj['activeBounty'];
      return JSON.stringify({
        schema_version: 1,
        engine_version: engineVersion,
        content_hash: hash,
        slot_id: `legacy_${engineVersion}`,
        saved_at: '2026-12-29T12:00:00Z',
        checksum_sha256: sha256Hex(JSON.stringify(rawObj)),
        state: rawObj,
        extensions: {},
      });
    };

    // 1) v0.1.2 save -> heals and walks directly into Pack 2 crossroads & yuntai
    const s012 = createNewGame(
      { name: '旧档甲', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 2026012 },
      demoReg,
    );
    const parsed012 = deserializeSaveEnvelope(makeEnvelope(s012, '0.1.2', demoReg.contentHash));
    expect(parsed012.ok).toBe(true);
    if (!parsed012.ok) return;
    let h012 = reconcileStateWithRegistry(parsed012.envelope.state, worldReg);
    h012 = step(h012, { type: 'TELEPORT', targetNodeId: 'anping_south_pond' }, worldReg).nextState;
    expect(step(h012, { type: 'MOVE', targetNodeId: 'central_crossroads' }, worldReg).accepted).toBe(true);

    // 2) v0.2.0 save (Quest #1 already finished & item_old_glasses consumed, literacy=60) -> seamlessly upgrades!
    let s020 = createNewGame(
      { name: '旧档乙', gender: 1, innate: { str: 18, agi: 22, int: 22, bon: 18 }, seed: 2026020 },
      worldReg,
    );
    s020.flags['flag_anping_q1_robe'] = true;
    s020.player.skills['skill_literacy'] = { level: 60, progress: 0, tuitionPaidLevel: 59 };
    s020.player.gold = 2000;
    s020.player.potential = 200;
    s020 = step(s020, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, worldReg).nextState;

    const parsed020 = deserializeSaveEnvelope(makeEnvelope(s020, '0.2.0', 'a212aada7d710000000000000000000000000000000000000000000000000000'));
    expect(parsed020.ok).toBe(true);
    if (!parsed020.ok) return;
    let h020 = reconcileStateWithRegistry(parsed020.envelope.state, worldReg);
    expect(step(h020, { type: 'MOVE', targetNodeId: 'central_north_pass' }, worldReg).accepted).toBe(true);
    h020 = step(h020, { type: 'TELEPORT', targetNodeId: 'anping_market' }, worldReg).nextState;
    expect(
      step(
        h020,
        { type: 'BUY_ITEM', npcId: 'npc_anping_zhang_tailor', itemId: 'item_acc_brass_glasses', count: 1 },
        worldReg,
      ).accepted,
    ).toBe(true);
    h020 = step(h020, { type: 'TELEPORT', targetNodeId: 'anping_academy' }, worldReg).nextState;
    expect(
      step(
        h020,
        { type: 'LEARN_SKILL', npcId: 'npc_anping_gu_xiansheng', skillId: 'skill_literacy' },
        worldReg,
      ).accepted,
    ).toBe(true);
    h020 = step(h020, { type: 'TELEPORT', targetNodeId: 'anping_yamen' }, worldReg).nextState;
    expect(
      step(h020, { type: 'ACCEPT_BOUNTY', npcId: 'npc_anping_chen_butou' }, worldReg).accepted,
    ).toBe(true);
  });

  it('closes [W1B-E1-01]: affiliated sect disciple keeps original sectId on STUDY_MANUAL, and sect_xiaoyao hits dedicated mentor lines', () => {
    const reg = loadWorldRegistry();

    // 1) Already-joined sect_bagua disciple studying 《泛黄身法残卷》 preserves sectId === 'sect_bagua'
    let bagua = createNewGame(
      { name: '镇远门生', gender: 0, innate: { str: 24, agi: 18, int: 20, bon: 18 }, seed: 202631 },
      reg,
    );
    bagua.player.exp = 100_000;
    bagua.player.potential = 200;
    bagua.player.skills['skill_literacy'] = { level: 40, progress: 0 };
    bagua = step(bagua, { type: 'TELEPORT', targetNodeId: 'zhenyuan_yard' }, reg).nextState;
    bagua = talkAndChoose(bagua, 'npc_p2_bagua_tie_zhenyue', 'join_bagua', reg).nextState;
    expect(bagua.player.sectId).toBe('sect_bagua');

    bagua.inventory.push({ itemId: 'item_manual_shenfa_scroll', quantity: 1 });
    const studyRes = step(
      bagua,
      { type: 'STUDY_MANUAL', itemId: 'item_manual_shenfa_scroll', skillId: 'skill_xiaoyao_liufeng_step', maxSteps: 5 },
      reg,
    );
    expect(studyRes.accepted).toBe(true);
    expect(studyRes.nextState.player.sectId).toBe('sect_bagua');
    expect(studyRes.nextState.player.skills['skill_xiaoyao_liufeng_step']?.level ?? 0).toBeGreaterThanOrEqual(1);

    // 2) sect_xiaoyao traveler visits all 3 entry mentors and receives dedicated 逍遥散人 dialogue lines
    let xy = createNewGame(
      { name: '云游散人', gender: 1, innate: { str: 18, agi: 20, int: 24, bon: 18 }, seed: 202632 },
      reg,
    );
    xy.player.sectId = 'sect_xiaoyao';
    for (const [nodeId, npcId] of [
      ['yuntai_courtyard', 'npc_p2_yuntai_songfeng'],
      ['zhenyuan_yard', 'npc_p2_bagua_tie_zhenyue'],
      ['hanmei_garden', 'npc_p2_lingxue_lingshuang'],
    ] as const) {
      xy = step(xy, { type: 'TELEPORT', targetNodeId: nodeId }, reg).nextState;
      const talked = step(xy, { type: 'TALK_NPC', npcId }, reg).nextState;
      const vm = selectDialogueTextFrame(talked, reg);
      const joinedLines = (vm?.visibleLines ?? []).join('');
      expect(joinedLines).toContain('逍遥散人');
      expect(joinedLines).not.toContain('另有师承');
      expect(joinedLines).not.toContain('外派侠士');
      xy = step(talked, { type: 'END_DIALOGUE' }, reg).nextState;
    }
  });

  it('closes [V100-WB-D1-01]: deterministic fixed-seed spar winnability across Act-2 trials, 雪豹, and 3 Grandmasters while preserving 不可估量 realm fog', () => {
    const reg = loadWorldRegistry();

    const simulateDeterministicSpar = (
      initState: GameState,
      nodeId: string,
      npcId: string,
    ): { won: boolean; rounds: number } => {
      let cur = step(initState, { type: 'TELEPORT', targetNodeId: nodeId }, reg).nextState;
      const start = step(cur, { type: 'START_COMBAT', npcId, mode: 'spar' }, reg);
      expect(start.accepted).toBe(true);
      cur = start.nextState;
      let won = false;
      let rounds = 0;
      for (let i = 0; i < 80 && cur.activeCombat; i += 1) {
        rounds += 1;
        const deck = selectCombatTextDeck(cur, reg);
        const readySpecial = deck?.specials.find((sp) => sp.enabled);
        const cmd = readySpecial
          ? ({ type: 'COMBAT_SPECIAL', activeId: readySpecial.activeId } as const)
          : ({ type: 'COMBAT_ATTACK' } as const);
        const res = step(cur, cmd, reg);
        if (res.events.some((e) => e.type === 'COMBAT_ENDED' && e.result === 'spar_win')) {
          won = true;
        }
        cur = res.nextState;
      }
      return { won, rounds };
    };

    const equipArmorPack2 = (s: GameState): void => {
      const gear = [
        'item_armor_chain_shirt',
        'item_vest_cotton_armor',
        'item_shoes_deerskin_boots',
        'item_belt_studded_girdle',
        'item_cloak_wolf_mantle',
        'item_acc_jade_pendant',
      ];
      for (const id of gear) {
        s.inventory.push({ itemId: id, quantity: 1 });
      }
      s.player.equippedGear.clothes = 'item_armor_chain_shirt';
      s.player.equippedGear.vest = 'item_vest_cotton_armor';
      s.player.equippedGear.shoes = 'item_shoes_deerskin_boots';
      s.player.equippedGear.belt = 'item_belt_studded_girdle';
      s.player.equippedGear.cloak = 'item_cloak_wolf_mantle';
      s.player.equippedGear.accessory = 'item_acc_jade_pendant';
    };

    // 1) 50-level sect disciples vs Act-2 trial foes (fixed seeds -> deterministic victories)
    const trialConfigs = [
      {
        nodeId: 'yuntai_foot',
        npcId: 'npc_p2_yuntai_traitor',
        weaponId: 'item_long_sword',
        basicWeapon: 'basic_sword',
        specialWeapon: 'skill_qingfeng_sword',
        dodge: 'skill_xuanzhen_tayun_step',
        force: 'skill_xuanzhen_liangyi_force',
      },
      {
        nodeId: 'zhenyuan_gate',
        npcId: 'npc_p2_bagua_traitor',
        weaponId: 'item_steel_blade',
        basicWeapon: 'basic_blade',
        specialWeapon: 'skill_bagua_kaishan_blade',
        dodge: 'skill_bagua_tagang_step',
        force: 'skill_bagua_zhenyue_force',
      },
      {
        nodeId: 'hanmei_pass',
        npcId: 'npc_p2_lingxue_bandit',
        weaponId: 'item_qiushui_sword',
        basicWeapon: 'basic_sword',
        specialWeapon: 'skill_lingxue_chuxue_sword',
        dodge: 'skill_lingxue_jinghong_step',
        force: 'skill_lingxue_hanyu_force',
      },
    ] as const;

    for (const cfg of trialConfigs) {
      let wins = 0;
      for (const seed of [101, 202, 303, 404, 505, 606]) {
        const s = createNewGame(
          { name: '试炼弟子', gender: 0, innate: { str: 20, agi: 22, int: 18, bon: 20 }, seed },
          reg,
        );
        s.player.age = 17;
        s.player.exp = 25_000;
        s.player.maxfp = 600;
        s.player.fp = 600;
        s.player.fpPlus = 20;
        s.player.skills[cfg.basicWeapon] = { level: 55, progress: 0 };
        s.player.skills[cfg.specialWeapon] = { level: 50, progress: 0 };
        s.player.skills['basic_dodge'] = { level: 55, progress: 0 };
        s.player.skills[cfg.dodge] = { level: 50, progress: 0 };
        s.player.skills['basic_parry'] = { level: 55, progress: 0 };
        s.player.skills['basic_force'] = { level: 55, progress: 0 };
        s.player.skills[cfg.force] = { level: 50, progress: 0 };
        s.inventory.push({ itemId: cfg.weaponId, quantity: 1 });
        s.inventory.push({ itemId: 'item_qingchou_robe', quantity: 1 });
        s.player.equippedGear.weapon = cfg.weaponId;
        s.player.equippedGear.clothes = 'item_qingchou_robe';
        s.player.equippedSkills = {
          unarmed: null,
          weapon: cfg.specialWeapon,
          dodge: cfg.dodge,
          force: cfg.force,
          parry: cfg.specialWeapon,
          magic: null,
        };
        const d = derivePlayerStats(s.player, reg);
        s.player.fullHp = d.fullHp;
        s.player.maxhp = d.fullHp;
        s.player.hp = d.fullHp;
        if (simulateDeterministicSpar(s, cfg.nodeId, cfg.npcId).won) wins += 1;
      }
      expect(wins).toBeGreaterThanOrEqual(2);
    }

    // 2) 150-level Lingxue disciple vs 守碑雪豹 (Quest #6 unlockable via no-item spar!)
    let leopardWins = 0;
    for (const seed of [1101, 1102, 1103, 1104, 1105, 1106]) {
      const s = createNewGame(
        { name: '雪崖剑客', gender: 1, innate: { str: 18, agi: 24, int: 18, bon: 20 }, seed },
        reg,
      );
      s.player.age = 20;
      s.player.exp = 180_000;
      s.player.maxfp = 2100;
      s.player.fp = 2100;
      s.player.fpPlus = 50;
      s.player.skills['basic_sword'] = { level: 150, progress: 0 };
      s.player.skills['skill_lingxue_hanmei_sword'] = { level: 150, progress: 0 };
      s.player.skills['basic_dodge'] = { level: 150, progress: 0 };
      s.player.skills['skill_lingxue_jinghong_step'] = { level: 140, progress: 0 };
      s.player.skills['basic_parry'] = { level: 150, progress: 0 };
      s.player.skills['basic_force'] = { level: 150, progress: 0 };
      s.player.skills['skill_lingxue_hanyu_force'] = { level: 140, progress: 0 };
      s.inventory.push({ itemId: 'item_weapon_hanmei_sword', quantity: 1 });
      equipArmorPack2(s);
      s.player.equippedGear.weapon = 'item_weapon_hanmei_sword';
      s.player.equippedSkills = {
        unarmed: null,
        weapon: 'skill_lingxue_hanmei_sword',
        dodge: 'skill_lingxue_jinghong_step',
        force: 'skill_lingxue_hanyu_force',
        parry: 'skill_lingxue_hanmei_sword',
        magic: null,
      };
      const d = derivePlayerStats(s.player, reg);
      s.player.fullHp = d.fullHp;
      s.player.maxhp = d.fullHp;
      s.player.hp = d.fullHp;
      if (simulateDeterministicSpar(s, 'hanmei_cliff', 'npc_p2_lingxue_leopard').won) {
        leopardWins += 1;
      }
    }
    expect(leopardWins).toBeGreaterThanOrEqual(2);

    // 3) 245/250 endgame grandmaster with forged atk 135 custom weapon vs all 3 sect Grandmasters (no-item spar)
    for (const [nodeId, npcId] of [
      ['yuntai_hall', 'npc_p2_yuntai_xuanwei'],
      ['zhenyuan_hall', 'npc_p2_bagua_yan_zidian'],
      ['hanmei_hall', 'npc_p2_lingxue_bai_chenshuang'],
    ] as const) {
      let masterWins = 0;
      for (const seed of [2201, 2202, 2203, 2204, 2205]) {
        const s = createNewGame(
          { name: '返璞剑宗', gender: 0, innate: { str: 20, agi: 24, int: 18, bon: 18 }, seed },
          reg,
        );
        s.player.age = 28;
        s.player.exp = 1_200_000;
        s.player.maxfp = 5600;
        s.player.fp = 5600;
        s.player.fpPlus = 120;
        s.player.skills['basic_sword'] = { level: 250, progress: 0 };
        s.player.skills['skill_lingxue_hanmei_sword'] = { level: 245, progress: 0 };
        s.player.skills['basic_dodge'] = { level: 250, progress: 0 };
        s.player.skills['skill_lingxue_jinghong_step'] = { level: 245, progress: 0 };
        s.player.skills['basic_parry'] = { level: 250, progress: 0 };
        s.player.skills['basic_force'] = { level: 250, progress: 0 };
        s.player.skills['skill_lingxue_hanyu_force'] = { level: 245, progress: 0 };
        s.player.customWeapon = {
          id: CUSTOM_WEAPON_ITEM_ID,
          weaponType: 'sword',
          baseName: '听雪剑',
          prefixIndex: 47,
          prefixName: '无双',
          infixKind: 'zhuixing',
          infixName: '追星',
          infixValue: 12,
          suffixStat: 'agi',
          suffixValue: 4,
          atk: 135,
          reforgeCount: 3,
        };
        s.inventory.push({ itemId: CUSTOM_WEAPON_ITEM_ID, quantity: 1 });
        equipArmorPack2(s);
        s.player.equippedGear.weapon = CUSTOM_WEAPON_ITEM_ID;
        s.player.equippedSkills = {
          unarmed: null,
          weapon: 'skill_lingxue_hanmei_sword',
          dodge: 'skill_lingxue_jinghong_step',
          force: 'skill_lingxue_hanyu_force',
          parry: 'skill_lingxue_hanmei_sword',
          magic: null,
        };
        const d = derivePlayerStats(s.player, reg);
        s.player.fullHp = d.fullHp;
        s.player.maxhp = d.fullHp;
        s.player.hp = d.fullHp;
        if (simulateDeterministicSpar(s, nodeId, npcId).won) masterWins += 1;
      }
      expect(masterWins).toBeGreaterThanOrEqual(2);
    }

    // 4) Realm fog preserved: novice & lv50 mid-tier still see all 3 Grandmasters + 楚寒江 as 不可估量
    const novice = createNewGame(
      { name: '初客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 99 },
      reg,
    );
    const mid = createNewGame(
      { name: '中阶', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 100 },
      reg,
    );
    mid.player.exp = 25_000;
    mid.player.skills['basic_sword'] = { level: 55, progress: 0 };
    mid.player.skills['skill_qingfeng_sword'] = { level: 50, progress: 0 };
    mid.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    for (const masterId of [
      'npc_p2_lone_hero_chu',
      'npc_p2_yuntai_xuanwei',
      'npc_p2_bagua_yan_zidian',
      'npc_p2_lingxue_bai_chenshuang',
    ]) {
      const npc = reg.getNpc(masterId)!;
      expect(resolvePerceivedNpcRealm(novice.player, npc, reg)).toMatchObject({
        known: false,
        threatLevel: 'overwhelming',
        displayLabel: '不可估量',
      });
      expect(resolvePerceivedNpcRealm(mid.player, npc, reg)).toMatchObject({
        known: false,
        threatLevel: 'overwhelming',
        displayLabel: '不可估量',
      });
    }
  });

  it('closes [W1B-E1-02]: Pack 2 25-node + 15-rumor full state WXM1 export/import stays <= 2400 chars and losslessly restores rumor texts', () => {
    const reg = loadWorldRegistry();
    let s = createNewGame(
      { name: '密令行者', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 202639 },
      reg,
    );

    const pack2NodeIds = [
      'anping_home', 'anping_west', 'anping_wuguan', 'anping_smithy', 'anping_north_road',
      'anping_pharmacy', 'anping_market', 'anping_inn', 'anping_academy', 'anping_east',
      'anping_yamen', 'anping_south_pond', 'central_crossroads', 'central_north_pass',
      'yuntai_foot', 'yuntai_courtyard', 'yuntai_hall', 'yuntai_hollow',
      'zhenyuan_gate', 'zhenyuan_yard', 'zhenyuan_hall',
      'hanmei_pass', 'hanmei_garden', 'hanmei_hall', 'hanmei_cliff',
    ];
    s.visitedNodeIds = [...pack2NodeIds];
    s.keyCollectibles = ['key_wuguan_badge', 'key_p2_hanmei_jade_slip'];
    s.inventory.push(
      { itemId: 'item_weapon_hanmei_sword', quantity: 1 },
      { itemId: 'item_armor_qingyan_robe', quantity: 1 },
      { itemId: 'item_acc_brass_glasses', quantity: 1 },
      { itemId: 'item_manual_pojun_fist', quantity: 1 },
    );
    s.player.equippedGear.weapon = 'item_weapon_hanmei_sword';
    s.player.equippedGear.clothes = 'item_armor_qingyan_robe';
    s.player.equippedGear.accessory = 'item_acc_brass_glasses';
    s.player.sectId = 'sect_lingxue';
    s.player.teacherId = 'npc_p2_lingxue_bai_chenshuang';

    const rumorEntries = [...reg.rumorTextById.entries()].slice(0, 15);
    expect(rumorEntries.length).toBeGreaterThanOrEqual(13);
    s.rumors = rumorEntries.map(([id, text], idx) => ({
      id,
      text,
      status: idx % 2 === 0 ? 'resolved' : 'active',
    }));

    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_yamen' }, reg).nextState;
    s = step(s, { type: 'ACCEPT_BOUNTY', npcId: 'npc_anping_chen_butou' }, reg).nextState;
    expect(s.activeBounty).not.toBeNull();

    const code = encodeSaveCode(s, {
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-30T09:00:00Z',
      rumorTextById: reg.rumorTextById,
    });
    expect(code.startsWith('WXM1.')).toBe(true);
    expect(code.length).toBeLessThanOrEqual(2400);

    const decoded = decodeSaveCode(code);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    const restored = reconcileStateWithRegistry(decoded.envelope.state, reg);
    expect(restored.visitedNodeIds).toHaveLength(25);
    expect(restored.rumors).toHaveLength(rumorEntries.length);
    for (const [id, expectedText] of rumorEntries) {
      expect(restored.rumors.find((r) => r.id === id)?.text).toBe(expectedText);
    }
    expect(restored.activeBounty?.issuerNpcId).toBe('npc_anping_chen_butou');
  });
});
