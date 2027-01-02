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
  createNewGame,
  decodeSaveCode,
  derivePlayerStats,
  deserializeSaveEnvelope,
  encodeSaveCode,
  formatUnmetReason,
  reconcileStateWithRegistry,
  selectCombatTextDeck,
  selectDialogueTextFrame,
  sha256Hex,
  step,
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
    cachedWorld = createContentRegistry(assertValidContentBundle(raw, { strictPureWuxiaGates: true }));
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

function getDialogueChoices(state: GameState, npcId: string, reg: ContentRegistry) {
  let s = step(state, { type: 'TALK_NPC', npcId }, reg).nextState;
  s = advanceDialogueToChoices(s, reg);
  const vm = selectDialogueTextFrame(s, reg);
  const ended = step(s, { type: 'END_DIALOGUE' }, reg).nextState;
  return { vm, state: ended };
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

function defeatNpcInCombat(
  state: GameState,
  npcId: string,
  mode: 'spar' | 'duel',
  reg: ContentRegistry,
): { nextState: GameState; won: boolean; noticeText: string } {
  let cur = step(state, { type: 'START_COMBAT', npcId, mode }, reg).nextState;
  expect(cur.activeCombat).not.toBeNull();
  let won = false;
  let noticeText = '';
  for (let i = 0; i < 80 && cur.activeCombat; i += 1) {
    // Keep player topped up in deterministic graduation fixture bouts
    cur.player.hp = cur.player.maxhp;
    cur.player.fp = cur.player.maxfp;
    cur.activeCombat.playerStunRounds = 0;
    const deck = selectCombatTextDeck(cur, reg);
    const readySpecial = deck?.specials.find((sp) => sp.enabled);
    const cmd = readySpecial
      ? ({ type: 'COMBAT_SPECIAL', activeId: readySpecial.activeId } as const)
      : ({ type: 'COMBAT_ATTACK' } as const);
    const res = step(cur, cmd, reg);
    cur = res.nextState;
    if (res.events.some((e) => e.type === 'COMBAT_ENDED' && (e.result === 'spar_win' || e.result === 'victory'))) {
      won = true;
      noticeText = res.textBlocks
        .flatMap((b) => b.spans.map((sp) => sp.text))
        .join('\n');
    }
  }
  return { nextState: cur, won, noticeText };
}

function makeStrongFighter(reg: ContentRegistry, gender: 0 | 1, seed: number): GameState {
  const s = createNewGame(
    { name: gender === 0 ? '青蓝少侠' : '青蓝女侠', gender, innate: { str: 22, agi: 20, int: 20, bon: 18 }, seed },
    reg,
  );
  s.player.age = 26;
  s.player.exp = 1_500_000;
  s.player.potential = 50_000;
  s.player.gold = 50_000;
  s.player.maxfp = 4000;
  s.player.fp = 4000;
  s.player.fpPlus = 100;
  s.player.skills['basic_unarmed'] = { level: 240, progress: 0 };
  s.player.skills['basic_sword'] = { level: 240, progress: 0 };
  s.player.skills['basic_blade'] = { level: 240, progress: 0 };
  s.player.skills['basic_dodge'] = { level: 240, progress: 0 };
  s.player.skills['basic_parry'] = { level: 240, progress: 0 };
  s.player.skills['basic_force'] = { level: 240, progress: 0 };
  s.player.skills['skill_literacy'] = { level: 120, progress: 0 };
  s.player.skills['skill_xiaoyao_pojun_fist'] = { level: 230, progress: 0 };
  s.player.skills['skill_xiaoyao_liufeng_step'] = { level: 230, progress: 0 };
  s.player.skills['skill_xiaoyao_yangyuan_force'] = { level: 230, progress: 0 };
  s.player.equippedSkills = {
    unarmed: 'skill_xiaoyao_pojun_fist',
    weapon: null,
    dodge: 'skill_xiaoyao_liufeng_step',
    force: 'skill_xiaoyao_yangyuan_force',
    parry: 'skill_xiaoyao_pojun_fist',
    magic: null,
  };
  const d = derivePlayerStats(s.player, reg);
  s.player.fullHp = d.fullHp;
  s.player.maxhp = d.fullHp;
  s.player.hp = d.fullHp;
  return s;
}

describe('v1.0.9: Sect Graduation by Sparring Master, Same-Sect Promotion & Cross-Sect Transfer', () => {
  it('allows unaffiliated and sect_xiaoyao players to join 6 sects tier-1 masters directly while keeping Bagua/Huajian gender locks', () => {
    const reg = loadWorldRegistry();
    let s = makeStrongFighter(reg, 0, 10901);
    delete s.player.skills['skill_xiaoyao_liufeng_step'];
    s.player.equippedSkills.dodge = 'basic_dodge';
    s.inventory.push({ itemId: 'item_manual_shenfa_scroll', quantity: 1 });

    // Study manual while unaffiliated -> becomes sect_xiaoyao with teacherId === null
    const studyRes = step(
      s,
      { type: 'STUDY_MANUAL', itemId: 'item_manual_shenfa_scroll', skillId: 'skill_xiaoyao_liufeng_step', maxSteps: 2 },
      reg,
    );
    expect(studyRes.accepted).toBe(true);
    s = studyRes.nextState;
    expect(s.player.sectId).toBe('sect_xiaoyao');
    expect(s.player.teacherId ?? null).toBeNull();

    // Male sect_xiaoyao cannot join Huajian (female-only)
    s = step(s, { type: 'TELEPORT', targetNodeId: 'huajian_path' }, reg).nextState;
    const hjChoices = getDialogueChoices(s, 'npc_p3_huajian_meipopo', reg).vm?.choices ?? [];
    const hjJoin = hjChoices.find((c) => c.choiceId === 'join_huajian');
    expect(hjJoin).toBeDefined();
    expect(hjJoin?.enabled).toBe(false);
    expect(hjJoin?.disabledReason).toContain('性别需为女');
    expect(talkAndChoose(s, 'npc_p3_huajian_meipopo', 'join_huajian', reg).accepted).toBe(false);

    // Male sect_xiaoyao CAN directly join Xuanzhen tier-1 (松风道人) with clean non-lock warning!
    s = step(s, { type: 'TELEPORT', targetNodeId: 'yuntai_courtyard' }, reg).nextState;
    const xzVm = getDialogueChoices(s, 'npc_p2_yuntai_songfeng', reg).vm;
    expect((xzVm?.visibleLines ?? []).join('')).toContain('逍遥散人');
    const xzJoin = xzVm?.choices.find((c) => c.choiceId === 'join_xuanzhen');
    expect(xzJoin?.enabled).toBe(true);
    expect(xzJoin?.confirmSpec?.warningText).not.toContain('不可再转投');
    expect(xzJoin?.confirmSpec?.warningText).toContain('已学武学保留');

    const joined = talkAndChoose(s, 'npc_p2_yuntai_songfeng', 'join_xuanzhen', reg);
    expect(joined.accepted).toBe(true);
    expect(joined.nextState.player.sectId).toBe('sect_xuanzhen');
    expect(joined.nextState.player.teacherId).toBe('npc_p2_yuntai_songfeng');

    // Female sect_xiaoyao cannot join Bagua (male-only), CAN join Huajian
    let fem = makeStrongFighter(reg, 1, 10902);
    fem.player.sectId = 'sect_xiaoyao';
    fem = step(fem, { type: 'TELEPORT', targetNodeId: 'zhenyuan_yard' }, reg).nextState;
    expect(talkAndChoose(fem, 'npc_p2_bagua_tie_zhenyue', 'join_bagua', reg).accepted).toBe(false);
    fem = step(fem, { type: 'TELEPORT', targetNodeId: 'huajian_path' }, reg).nextState;
    const joinHj = talkAndChoose(fem, 'npc_p3_huajian_meipopo', 'join_huajian', reg);
    expect(joinHj.accepted).toBe(true);
    expect(joinHj.nextState.player.sectId).toBe('sect_huajian');
  });

  it('prevents pre-apprenticeship defeat anti-cheat, sets flag_grad_cur on spar_win & duel_win, and explains unmet graduation in plain Chinese', () => {
    const reg = loadWorldRegistry();
    let s = makeStrongFighter(reg, 0, 10903);
    s = step(s, { type: 'TELEPORT', targetNodeId: 'yuntai_courtyard' }, reg).nextState;

    // 1) Defeat 松风道人 BEFORE joining him -> defeatedCount increments, flag_grad_cur stays unset!
    const preSpar = defeatNpcInCombat(s, 'npc_p2_yuntai_songfeng', 'spar', reg);
    expect(preSpar.won).toBe(true);
    expect(preSpar.noticeText).not.toContain('出师印证');
    s = preSpar.nextState;
    expect(s.npcOverrides['npc_p2_yuntai_songfeng']?.defeatedCount).toBe(1);
    expect(s.flags['flag_grad_cur']).toBeUndefined();

    // 2) Join 松风道人 -> historical win does NOT auto-graduate!
    s = talkAndChoose(s, 'npc_p2_yuntai_songfeng', 'join_xuanzhen', reg).nextState;
    expect(s.player.teacherId).toBe('npc_p2_yuntai_songfeng');
    expect(s.flags['flag_grad_cur']).toBeUndefined();

    // Plain-Chinese unmet reason for flag_grad_cur names current master, never exposes raw key
    const reason = formatUnmetReason(s, { type: 'flag', key: 'flag_grad_cur', value: true }, reg);
    expect(reason).toBe('需先切磋胜过现任师父【松风道人】出师');
    expect(reason).not.toContain('flag_grad_cur');

    // 3) Defeating another NPC (鹤亭道人) does NOT graduate you from 松风道人
    const otherSpar = defeatNpcInCombat(s, 'npc_p2_yuntai_heting', 'spar', reg);
    expect(otherSpar.won).toBe(true);
    expect(otherSpar.noticeText).not.toContain('出师印证');
    s = otherSpar.nextState;
    expect(s.flags['flag_grad_cur']).toBeUndefined();

    // 4) Fleeing a spar vs current master does NOT graduate
    let fleeing = step(s, { type: 'START_COMBAT', npcId: 'npc_p2_yuntai_songfeng', mode: 'spar' }, reg).nextState;
    fleeing = step(fleeing, { type: 'COMBAT_FLEE' }, reg).nextState;
    expect(fleeing.flags['flag_grad_cur']).toBeUndefined();

    // 5) Winning spar vs current master sets flag_grad_cur = true and appends graduation notice
    const gradSpar = defeatNpcInCombat(s, 'npc_p2_yuntai_songfeng', 'spar', reg);
    expect(gradSpar.won).toBe(true);
    expect(gradSpar.noticeText).toContain('【出师印证】已切磋胜过师尊【松风道人】出师，可升拜高师或改投他派！');
    s = gradSpar.nextState;
    expect(s.flags['flag_grad_cur']).toBe(true);

    // 6) Winning a second spar vs same already-graduated master does not spam graduation notice
    const repeatSpar = defeatNpcInCombat(s, 'npc_p2_yuntai_songfeng', 'spar', reg);
    expect(repeatSpar.won).toBe(true);
    expect(repeatSpar.noticeText).not.toContain('出师印证');

    // 7) Non-killable duel_win vs current master (e.g. 玄微真人) also triggers graduation!
    let dState = makeStrongFighter(reg, 0, 10904);
    dState.player.sectId = 'sect_xuanzhen';
    dState.player.teacherId = 'npc_p2_yuntai_xuanwei';
    dState = step(dState, { type: 'TELEPORT', targetNodeId: 'yuntai_hall' }, reg).nextState;
    const duelGrad = defeatNpcInCombat(dState, 'npc_p2_yuntai_xuanwei', 'duel', reg);
    expect(duelGrad.won).toBe(true);
    expect(duelGrad.nextState.flags['flag_grad_cur']).toBe(true);
    expect(duelGrad.noticeText).toContain('【出师印证】已胜过师尊【玄微真人】出师，可升拜高师或改投他派！');
  });

  it('enforces tier-2/tier-3 promotion gates (grad + trial + skill + exp + maxfp + stat) and Huajian dual-elder lateral transfer', () => {
    const reg = loadWorldRegistry();

    // --- Xuanzhen tier-2 (鹤亭) & tier-3 (玄微) gate-by-gate ---
    let s = makeStrongFighter(reg, 0, 10905);
    s = step(s, { type: 'TELEPORT', targetNodeId: 'yuntai_courtyard' }, reg).nextState;
    s = talkAndChoose(s, 'npc_p2_yuntai_songfeng', 'join_xuanzhen', reg).nextState;
    s.npcOverrides['npc_p2_yuntai_traitor'] = { defeatedCount: 1 };
    s = talkAndChoose(s, 'npc_p2_yuntai_heting', 'report_xuanzhen_trial', reg).nextState;

    // Missing graduation -> blocked with plain Chinese reason
    s.player.skills['skill_xuanzhen_liangyi_force'] = { level: 50, progress: 0 };
    s.player.exp = 30_000;
    const hChoiceBefore = getDialogueChoices(s, 'npc_p2_yuntai_heting', reg).vm?.choices.find(
      (c) => c.choiceId === 'promote_heting',
    );
    expect(hChoiceBefore?.enabled).toBe(false);
    expect(hChoiceBefore?.disabledReason).toContain('需先切磋胜过现任师父【松风道人】出师');
    expect(talkAndChoose(s, 'npc_p2_yuntai_heting', 'promote_heting', reg).accepted).toBe(false);

    // Graduated, but exp < 30,000 -> blocked
    s.flags['flag_grad_cur'] = true;
    s.player.exp = 29_999;
    expect(talkAndChoose(s, 'npc_p2_yuntai_heting', 'promote_heting', reg).accepted).toBe(false);

    // Meet all tier-2 requirements -> succeeds and clears flag_grad_cur
    s.player.exp = 30_000;
    const prom2 = talkAndChoose(s, 'npc_p2_yuntai_heting', 'promote_heting', reg);
    expect(prom2.accepted).toBe(true);
    s = prom2.nextState;
    expect(s.player.teacherId).toBe('npc_p2_yuntai_heting');
    expect(s.flags['flag_grad_cur']).toBeUndefined();

    // Tier-3 (玄微真人): missing grad or exp < 120,000 -> blocked
    s = step(s, { type: 'MOVE', targetNodeId: 'yuntai_hall' }, reg).nextState;
    s.player.skills['skill_xuanzhen_liangyi_force'] = { level: 100, progress: 0 };
    s.player.maxfp = 1000;
    s.player.exp = 119_999;
    s.flags['flag_grad_cur'] = true;
    expect(talkAndChoose(s, 'npc_p2_yuntai_xuanwei', 'promote_xuanwei', reg).accepted).toBe(false);

    s.player.exp = 120_000;
    delete s.flags['flag_grad_cur'];
    const xChoiceLocked = getDialogueChoices(s, 'npc_p2_yuntai_xuanwei', reg).vm?.choices.find(
      (c) => c.choiceId === 'promote_xuanwei',
    );
    expect(xChoiceLocked?.enabled).toBe(false);
    expect(xChoiceLocked?.disabledReason).toContain('需先切磋胜过现任师父【鹤亭道人】出师');

    s.flags['flag_grad_cur'] = true;
    const prom3 = talkAndChoose(s, 'npc_p2_yuntai_xuanwei', 'promote_xuanwei', reg);
    expect(prom3.accepted).toBe(true);
    expect(prom3.nextState.player.teacherId).toBe('npc_p2_yuntai_xuanwei');
    expect(prom3.nextState.flags['flag_grad_cur']).toBeUndefined();

    // --- Huajian dual-elder lateral transfer (苏晚词 <-> 桑飞虹) ---
    let hj = makeStrongFighter(reg, 1, 10906);
    hj = step(hj, { type: 'TELEPORT', targetNodeId: 'huajian_path' }, reg).nextState;
    hj = talkAndChoose(hj, 'npc_p3_huajian_meipopo', 'join_huajian', reg).nextState;
    hj.npcOverrides['npc_p3_huajian_qingmo'] = { defeatedCount: 1 };
    hj.player.skills['skill_huajian_zhemei_hand'] = { level: 60, progress: 0 };
    hj = step(hj, { type: 'MOVE', targetNodeId: 'huajian_pavilion' }, reg).nextState;
    hj = talkAndChoose(hj, 'npc_p3_huajian_su_wanci', 'report_huajian_trial', reg).nextState;
    hj.flags['flag_grad_cur'] = true;
    hj = talkAndChoose(hj, 'npc_p3_huajian_su_wanci', 'promote_su', reg).nextState;
    expect(hj.player.teacherId).toBe('npc_p3_huajian_su_wanci');
    expect(hj.flags['flag_grad_cur']).toBeUndefined();

    // [v1.1.0 P1-3] Huajian dual elders (苏晚词 / 桑飞虹) share teachable skills and are mutually exclusive for promotion,
    // so graduating from 苏晚词 cannot accidentally re-promote to 桑飞虹 and wipe flag_grad_cur.
    expect(talkAndChoose(hj, 'npc_p3_huajian_sang_feihong', 'promote_sang', reg).accepted).toBe(false);
    const beatSu = defeatNpcInCombat(hj, 'npc_p3_huajian_su_wanci', 'spar', reg);
    expect(beatSu.won).toBe(true);
    hj = beatSu.nextState;
    expect(hj.flags['flag_grad_cur']).toBe(true);

    const lateral = talkAndChoose(hj, 'npc_p3_huajian_sang_feihong', 'promote_sang', reg);
    expect(lateral.accepted).toBe(false);
    expect(hj.player.teacherId).toBe('npc_p3_huajian_su_wanci');
    expect(hj.flags['flag_grad_cur']).toBe(true);
    const learnWhipFromSang = step(
      hj,
      { type: 'LEARN_SKILL', npcId: 'npc_p3_huajian_sang_feihong', skillId: 'skill_huajian_liuxia_whip' },
      reg,
    );
    expect(learnWhipFromSang.accepted).toBe(true);
  });

  it('blocks cross-sect tier skipping, preserves old skills, stops old mentors from teaching, supports >20 learned skills (cap=50), and allows returning alumni re-apprenticeship', () => {
    const reg = loadWorldRegistry();
    expect(reg.balance.character.max_learned_skills).toBe(50);

    let s = makeStrongFighter(reg, 0, 10907);
    // 1) Full Xuanzhen journey: join -> trial -> graduate -> 鹤亭 -> graduate -> 玄微
    s = step(s, { type: 'TELEPORT', targetNodeId: 'yuntai_courtyard' }, reg).nextState;
    s = talkAndChoose(s, 'npc_p2_yuntai_songfeng', 'join_xuanzhen', reg).nextState;
    // Learn Xuanzhen skills
    const learnFist = step(s, { type: 'LEARN_SKILL', npcId: 'npc_p2_yuntai_songfeng', skillId: 'skill_xuanzhen_liangyi_fist' }, reg);
    expect(learnFist.accepted).toBe(true);
    s = learnFist.nextState;
    s.player.skills['skill_xuanzhen_liangyi_force'] = { level: 120, progress: 0 };
    s.player.skills['skill_xuanzhen_liangyi_sword'] = { level: 120, progress: 0 };
    s.player.skills['skill_xuanzhen_tayun_step'] = { level: 80, progress: 0 };
    const dXuan = derivePlayerStats(s.player, reg);
    s.player.fullHp = dXuan.fullHp;
    s.player.maxhp = dXuan.fullHp;
    s.player.hp = dXuan.fullHp;
    s.npcOverrides['npc_p2_yuntai_traitor'] = { defeatedCount: 1 };
    s = talkAndChoose(s, 'npc_p2_yuntai_heting', 'report_xuanzhen_trial', reg).nextState;
    s = defeatNpcInCombat(s, 'npc_p2_yuntai_songfeng', 'spar', reg).nextState;
    s = talkAndChoose(s, 'npc_p2_yuntai_heting', 'promote_heting', reg).nextState;
    s = defeatNpcInCombat(s, 'npc_p2_yuntai_heting', 'spar', reg).nextState;
    s = step(s, { type: 'MOVE', targetNodeId: 'yuntai_hall' }, reg).nextState;
    s = talkAndChoose(s, 'npc_p2_yuntai_xuanwei', 'promote_xuanwei', reg).nextState;
    expect(s.player.teacherId).toBe('npc_p2_yuntai_xuanwei');

    // 2) Before graduating from 玄微, cannot transfer to Lingxue tier-1 (greyed out with plain reason)
    s = step(s, { type: 'TELEPORT', targetNodeId: 'hanmei_garden' }, reg).nextState;
    const lxChoicesBlocked = getDialogueChoices(s, 'npc_p2_lingxue_lingshuang', reg).vm?.choices ?? [];
    expect(lxChoicesBlocked.some((c) => c.choiceId === 'join_lingxue')).toBe(false);
    const lxTransBlocked = lxChoicesBlocked.find((c) => c.choiceId === 'transfer_lingxue');
    expect(lxTransBlocked?.enabled).toBe(false);
    expect(lxTransBlocked?.disabledReason).toContain('需先切磋胜过现任师父【玄微真人】出师');
    expect(talkAndChoose(s, 'npc_p2_lingxue_lingshuang', 'transfer_lingxue', reg).accepted).toBe(false);

    // 3) Graduate from 玄微真人 -> still CANNOT skip to Lingxue tier-2 (秦封剑) or tier-3 (白沉霜)!
    s = step(s, { type: 'TELEPORT', targetNodeId: 'yuntai_hall' }, reg).nextState;
    s = defeatNpcInCombat(s, 'npc_p2_yuntai_xuanwei', 'spar', reg).nextState;
    expect(s.flags['flag_grad_cur']).toBe(true);

    s = step(s, { type: 'TELEPORT', targetNodeId: 'hanmei_garden' }, reg).nextState;
    expect(
      getDialogueChoices(s, 'npc_p2_lingxue_qin_fengjian', reg).vm?.choices.some((c) => c.choiceId === 'promote_qin'),
    ).toBe(false);
    s = step(s, { type: 'MOVE', targetNodeId: 'hanmei_hall' }, reg).nextState;
    expect(
      getDialogueChoices(s, 'npc_p2_lingxue_bai_chenshuang', reg).vm?.choices.some((c) => c.choiceId === 'promote_bai'),
    ).toBe(false);

    // 4) Transfer legally to Lingxue tier-1 (凌霜教习)
    s = step(s, { type: 'MOVE', targetNodeId: 'hanmei_garden' }, reg).nextState;
    const lxTransChoice = getDialogueChoices(s, 'npc_p2_lingxue_lingshuang', reg).vm?.choices.find(
      (c) => c.choiceId === 'transfer_lingxue',
    );
    expect(lxTransChoice?.enabled).toBe(true);
    expect(lxTransChoice?.confirmSpec?.confirmLabel).toBe('确认改投');

    const transferred = talkAndChoose(s, 'npc_p2_lingxue_lingshuang', 'transfer_lingxue', reg);
    expect(transferred.accepted).toBe(true);
    s = transferred.nextState;
    expect(s.player.sectId).toBe('sect_lingxue');
    expect(s.player.teacherId).toBe('npc_p2_lingxue_lingshuang');
    expect(s.flags['flag_grad_cur']).toBeUndefined();

    // 5) Old Xuanzhen skills 100% preserved: can equip, practice, and cast actives; old Xuanzhen masters STOP teaching!
    expect(s.player.skills['skill_xuanzhen_liangyi_sword']?.level).toBe(120);
    s.inventory.push({ itemId: 'item_weapon_liangyi_sword', quantity: 1 });
    s.player.equippedGear.weapon = 'item_weapon_liangyi_sword';
    expect(step(s, { type: 'EQUIP_SKILL', slot: 'weapon', skillId: 'skill_xuanzhen_liangyi_sword' }, reg).accepted).toBe(true);
    s = step(s, { type: 'EQUIP_SKILL', slot: 'weapon', skillId: 'skill_xuanzhen_liangyi_sword' }, reg).nextState;
    expect(step(s, { type: 'PRACTICE_SKILL', skillId: 'skill_xuanzhen_liangyi_sword' }, reg).accepted).toBe(true);
    // Cast Xuanzhen active in spar while belonging to Lingxue!
    const sparCast = step(s, { type: 'START_COMBAT', npcId: 'npc_p2_lingxue_lingshuang', mode: 'spar' }, reg).nextState;
    sparCast.activeCombat!.playerStunRounds = 0;
    const deck = selectCombatTextDeck(sparCast, reg);
    const xuanzhenAct = deck?.specials.find((sp) => sp.skillName === '两仪玄剑' && sp.enabled);
    expect(xuanzhenAct).toBeDefined();
    expect(step(sparCast, { type: 'COMBAT_SPECIAL', activeId: xuanzhenAct!.activeId }, reg).accepted).toBe(true);

    // Old Xuanzhen tier-1/2/3 masters refuse LEARN_SKILL now
    let checkOld = step(s, { type: 'TELEPORT', targetNodeId: 'yuntai_courtyard' }, reg).nextState;
    expect(
      step(checkOld, { type: 'LEARN_SKILL', npcId: 'npc_p2_yuntai_songfeng', skillId: 'skill_xuanzhen_liangyi_fist' }, reg).accepted,
    ).toBe(false);
    expect(
      step(checkOld, { type: 'LEARN_SKILL', npcId: 'npc_p2_yuntai_heting', skillId: 'skill_xuanzhen_liangyi_sword' }, reg).accepted,
    ).toBe(false);
    checkOld = step(checkOld, { type: 'MOVE', targetNodeId: 'yuntai_hall' }, reg).nextState;
    expect(
      step(checkOld, { type: 'LEARN_SKILL', npcId: 'npc_p2_yuntai_xuanwei', skillId: 'skill_xuanzhen_liangyi_sword' }, reg).accepted,
    ).toBe(false);

    // 6) Break past old 20-skill cap (learn > 22 skills seamlessly under max_learned_skills = 50)
    const fillerSkills = reg.skills
      .filter((sk) => !s.player.skills[sk.id] && sk.id !== 'skill_lingxue_chuxue_sword' && sk.id !== 'skill_lingxue_shuofeng_claw')
      .slice(0, 12);
    for (const sk of fillerSkills) {
      s.player.skills[sk.id] = { level: 1, progress: 0 };
    }
    expect(Object.keys(s.player.skills).length).toBeGreaterThanOrEqual(22);
    const learnPast20 = step(
      s,
      { type: 'LEARN_SKILL', npcId: 'npc_p2_lingxue_lingshuang', skillId: 'skill_lingxue_chuxue_sword' },
      reg,
    );
    expect(learnPast20.accepted).toBe(true);
    s = learnPast20.nextState;
    expect(s.player.skills['skill_lingxue_chuxue_sword']).toBeDefined();

    // 7) Returning alumnus re-apprenticeship: returning to Xuanzhen can directly re-apprentice 玄微真人 after beating 凌霜教习!
    // Before beating 凌霜教习 -> visible (because flag_p2_xuanzhen_trial_done is preserved) but disabled!
    const retBefore = step(s, { type: 'TELEPORT', targetNodeId: 'yuntai_hall' }, reg).nextState;
    const retChoiceLocked = getDialogueChoices(retBefore, 'npc_p2_yuntai_xuanwei', reg).vm?.choices.find(
      (c) => c.choiceId === 'promote_xuanwei',
    );
    expect(retChoiceLocked).toBeDefined();
    expect(retChoiceLocked?.enabled).toBe(false);
    expect(retChoiceLocked?.disabledReason).toContain('需先切磋胜过现任师父【凌霜教习】出师');
    expect(talkAndChoose(retBefore, 'npc_p2_yuntai_xuanwei', 'promote_xuanwei', reg).accepted).toBe(false);

    // Beat 凌霜教习 -> graduate -> return directly to 玄微真人!
    s = defeatNpcInCombat(s, 'npc_p2_lingxue_lingshuang', 'spar', reg).nextState;
    expect(s.flags['flag_grad_cur']).toBe(true);
    s = step(s, { type: 'TELEPORT', targetNodeId: 'yuntai_hall' }, reg).nextState;
    const retOk = talkAndChoose(s, 'npc_p2_yuntai_xuanwei', 'promote_xuanwei', reg);
    expect(retOk.accepted).toBe(true);
    expect(retOk.nextState.player.sectId).toBe('sect_xuanzhen');
    expect(retOk.nextState.player.teacherId).toBe('npc_p2_yuntai_xuanwei');
    expect(retOk.nextState.flags['flag_grad_cur']).toBeUndefined();
  });

  it('maintains 100% SaveEnvelope v1 & WXM1 backward compatibility for legacy saves without flag_grad_cur', () => {
    const worldReg = loadWorldRegistry();
    const demoReg = loadAnpingDemoRegistry();

    // 1) Legacy v1.0.8 save with active master (no flag_grad_cur key)
    let legacyDisciple = makeStrongFighter(worldReg, 0, 10908);
    legacyDisciple.player.sectId = 'sect_xuanzhen';
    legacyDisciple.player.teacherId = 'npc_p2_yuntai_songfeng';
    legacyDisciple = step(legacyDisciple, { type: 'TELEPORT', targetNodeId: 'yuntai_courtyard' }, worldReg).nextState;
    delete legacyDisciple.flags['flag_grad_cur'];

    const envelopeJson = JSON.stringify({
      schema_version: 1,
      engine_version: '1.0.8',
      content_hash: worldReg.contentHash,
      slot_id: 'legacy_v108',
      saved_at: '2026-12-30T00:00:00Z',
      checksum_sha256: sha256Hex(JSON.stringify(legacyDisciple)),
      state: legacyDisciple,
      extensions: {},
    });
    const parsed = deserializeSaveEnvelope(envelopeJson);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    let restored = reconcileStateWithRegistry(parsed.envelope.state, worldReg);

    // Shows plain Chinese prompt to beat 松风道人 first; winning spar seamlessly unlocks transfer
    const blockedTransfer = step(restored, { type: 'TELEPORT', targetNodeId: 'hanmei_garden' }, worldReg).nextState;
    const trChoice = getDialogueChoices(blockedTransfer, 'npc_p2_lingxue_lingshuang', worldReg).vm?.choices.find(
      (c) => c.choiceId === 'transfer_lingxue',
    );
    expect(trChoice?.enabled).toBe(false);
    expect(trChoice?.disabledReason).toContain('需先切磋胜过现任师父【松风道人】出师');

    restored = defeatNpcInCombat(restored, 'npc_p2_yuntai_songfeng', 'spar', worldReg).nextState;
    expect(restored.flags['flag_grad_cur']).toBe(true);

    // WXM1 round-trip preserves flag_grad_cur!
    const wxm1 = encodeSaveCode(restored, {
      contentHash: worldReg.contentHash,
      savedAtIso: '2026-12-31T00:00:00Z',
      rumorTextById: worldReg.rumorTextById,
    });
    const decoded = decodeSaveCode(wxm1);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.envelope.state.flags['flag_grad_cur']).toBe(true);

    // 2) Legacy v0.1.2 unaffiliated save still reconciles and can join a sect directly
    const s012 = createNewGame(
      { name: '旧档散侠', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10909 },
      demoReg,
    );
    const raw012 = JSON.parse(JSON.stringify(s012)) as Record<string, unknown>;
    delete raw012['cooldowns'];
    delete (raw012['player'] as Record<string, unknown>)['teacherId'];
    const parsed012 = deserializeSaveEnvelope(
      JSON.stringify({
        schema_version: 1,
        engine_version: '0.1.2',
        content_hash: demoReg.contentHash,
        slot_id: 'legacy_v012',
        saved_at: '2026-12-28T00:00:00Z',
        checksum_sha256: sha256Hex(JSON.stringify(raw012)),
        state: raw012,
        extensions: {},
      }),
    );
    expect(parsed012.ok).toBe(true);
    if (!parsed012.ok) return;
    let migrated = reconcileStateWithRegistry(parsed012.envelope.state, worldReg);
    migrated = step(migrated, { type: 'TELEPORT', targetNodeId: 'yuntai_courtyard' }, worldReg).nextState;
    const join012 = talkAndChoose(migrated, 'npc_p2_yuntai_songfeng', 'join_xuanzhen', worldReg);
    expect(join012.accepted).toBe(true);
  });
});
