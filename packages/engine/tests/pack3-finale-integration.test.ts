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
  CUSTOM_WEAPON_ITEM_ID,
  MAX_WXM1_LENGTH,
  computeEndingEpitaph,
  computeIdleRates,
  createNewGame,
  decodeSaveCode,
  derivePlayerStats,
  deserializeSaveEnvelope,
  encodeSaveCode,
  reconcileStateWithRegistry,
  renderRegionAsciiMapGrid,
  resolvePlayerItemDef,
  selectDialogueTextFrame,
  selectEndingSummary,
  selectFlyAnchorsTextList,
  selectSceneTextView,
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

function talkAndChoose(
  state: GameState,
  npcId: string,
  choiceId: string,
  reg: ContentRegistry,
): {
  accepted: boolean;
  nextState: GameState;
  events: ReturnType<typeof step>['events'];
  rejectReason?: string;
} {
  let s = step(state, { type: 'TALK_NPC', npcId }, reg).nextState;
  s = advanceDialogueToChoices(s, reg);
  const res = step(s, { type: 'CHOOSE_DIALOGUE', choiceId }, reg);
  const endState = res.nextState.activeDialogue
    ? step(res.nextState, { type: 'END_DIALOGUE' }, reg).nextState
    : res.nextState;
  return {
    accepted: res.accepted,
    nextState: endState,
    events: res.events,
    ...(res.rejectReason ? { rejectReason: res.rejectReason } : {}),
  };
}

describe('v1.0.0 Wave C Pack 3 (Remaining 3 Sects + Jianlu Forge + Six Ridges + Guixu 3 Endings) Integration', () => {
  it('completes Huajian, Chilian, Xuanying 3-act hierarchies, verifies [V1-REC-01] male Huajian spar/stele, face/HP passives, disarm & phantom_dodge', () => {
    const reg = loadWorldRegistry();

    // --- 1. 花间阁：女弟子三幕升拜 + 驻颜清心录容貌加成 + 流霞长鞭临时缴械 ---
    let hj = createNewGame(
      { name: '栖霞女侠', gender: 1, innate: { str: 16, agi: 24, int: 22, bon: 18 }, seed: 302601 },
      reg,
    );
    hj.player.exp = 350_000;
    hj.player.potential = 500;
    hj.player.maxfp = 1200;
    hj.player.fp = 1200;

    hj = step(hj, { type: 'TELEPORT', targetNodeId: 'central_crossroads' }, reg).nextState;
    hj = step(hj, { type: 'MOVE', targetNodeId: 'central_south_road' }, reg).nextState;
    hj = step(hj, { type: 'MOVE', targetNodeId: 'huajian_path' }, reg).nextState;

    const joinHj = talkAndChoose(hj, 'npc_p3_huajian_meipopo', 'join_huajian', reg);
    expect(joinHj.accepted).toBe(true);
    hj = joinHj.nextState;
    expect(hj.player.sectId).toBe('sect_huajian');
    expect(hj.player.teacherId).toBe('npc_p3_huajian_meipopo');

    // Act 2: Defeat 侍墨清墨 -> report to 苏晚词 -> promote to 桑飞虹 -> 1st-gen 梅婆婆 still teaches!
    hj.npcOverrides['npc_p3_huajian_qingmo'] = { defeatedCount: 1 };
    hj.player.skills['skill_huajian_zhemei_hand'] = { level: 60, progress: 0 };
    hj.player.skills['skill_huajian_fanghua_force'] = { level: 100, progress: 0 };
    hj.player.skills['skill_literacy'] = { level: 40, progress: 0 };
    hj.player.equippedSkills.force = 'skill_huajian_fanghua_force';
    hj = step(hj, { type: 'MOVE', targetNodeId: 'huajian_pavilion' }, reg).nextState;
    hj = talkAndChoose(hj, 'npc_p3_huajian_su_wanci', 'report_huajian_trial', reg).nextState;
    expect(hj.rumors.find((r) => r.id === 'rumor_p3_huajian_trial')?.status).toBe('resolved');
    hj.flags['flag_grad_cur'] = true;
    hj = talkAndChoose(hj, 'npc_p3_huajian_sang_feihong', 'promote_sang', reg).nextState;
    expect(hj.player.teacherId).toBe('npc_p3_huajian_sang_feihong');

    // Anti-cutoff: return to huajian_path and learn basic skill from 梅婆婆
    hj = step(hj, { type: 'MOVE', targetNodeId: 'huajian_path' }, reg).nextState;
    expect(
      step(hj, { type: 'LEARN_SKILL', npcId: 'npc_p3_huajian_meipopo', skillId: 'skill_huajian_qingliu_blade' }, reg)
        .accepted,
    ).toBe(true);

    // Act 3: Move to huajian_chamber -> graduate from 桑飞虹 -> promote to 李清漪
    hj = step(hj, { type: 'MOVE', targetNodeId: 'huajian_pavilion' }, reg).nextState;
    hj = step(hj, { type: 'MOVE', targetNodeId: 'huajian_chamber' }, reg).nextState;
    hj.flags['flag_grad_cur'] = true;
    const promLi = talkAndChoose(hj, 'npc_p3_huajian_li_qingyi', 'promote_li', reg);
    expect(promLi.accepted).toBe(true);
    hj = promLi.nextState;
    expect(hj.player.teacherId).toBe('npc_p3_huajian_li_qingyi');
    expect(computeIdleRates(hj, reg).idleRateBonus).toBe(0.3);

    // Verify 驻颜清心录 passive face bonus (+10 at lv 100)
    const faceBefore = derivePlayerStats(hj.player, reg).face;
    hj.player.skills['skill_huajian_zhuyan_art'] = { level: 100, progress: 0 };
    expect(derivePlayerStats(hj.player, reg).face).toBe(faceBefore + 10);

    // Verify 流霞长鞭 长袖拂兵 temporary disarm (never destroys target weapon)
    hj.player.skills['basic_whip'] = { level: 220, progress: 0 };
    hj.player.skills['skill_huajian_liuxia_whip'] = { level: 200, progress: 0 };
    hj.player.skills['basic_dodge'] = { level: 200, progress: 0 };
    hj.player.skills['skill_huajian_jingdie_step'] = { level: 180, progress: 0 };
    hj.player.equippedSkills.weapon = 'skill_huajian_liuxia_whip';
    hj.player.equippedSkills.parry = 'skill_huajian_liuxia_whip';
    hj.player.equippedSkills.dodge = 'skill_huajian_jingdie_step';
    hj.inventory.push({ itemId: 'item_weapon_liuxia_whip', quantity: 1 });
    hj.player.equippedGear.weapon = 'item_weapon_liuxia_whip';
    hj.player.maxfp = 3000;
    hj.player.fp = 3000;
    const dHj = derivePlayerStats(hj.player, reg);
    hj.player.fullHp = dHj.fullHp;
    hj.player.maxhp = dHj.fullHp;
    hj.player.hp = dHj.fullHp;

    let disarmedAtLeastOnce = false;
    for (let seed = 1; seed <= 8 && !disarmedAtLeastOnce; seed += 1) {
      const testState = structuredClone(hj);
      testState.rngState = [seed, seed + 17, seed + 53, seed + 97];
      let c = step(testState, { type: 'START_COMBAT', npcId: 'npc_p3_huajian_li_qingyi', mode: 'spar' }, reg).nextState;
      if (c.activeCombat) {
        c.activeCombat.playerStunRounds = 0;
        const r = step(c, { type: 'COMBAT_SPECIAL', activeId: 'act_huajian_fubing' }, reg);
        c = r.nextState;
        if (summarizeCombatStatuses(c.activeCombat?.activeStatuses, 'enemy').disarmed) {
          disarmedAtLeastOnce = true;
        }
      }
    }
    expect(disarmedAtLeastOnce).toBe(true);

    // [V1-REC-01] Male traveler visits Huajian: blocked from join_huajian, yet freely enters huajian_chamber, spars 李清漪, and claims 栖霞玄岳碑!
    let maleGuest = createNewGame(
      { name: '南疆男客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 302602 },
      reg,
    );
    maleGuest.player.exp = 850_000;
    maleGuest.player.maxfp = 2500;
    maleGuest.player.fp = 2500;
    maleGuest.player.fullHp = 2200;
    maleGuest.player.maxhp = 2200;
    maleGuest.player.hp = 2200;
    maleGuest = step(maleGuest, { type: 'TELEPORT', targetNodeId: 'huajian_path' }, reg).nextState;
    expect(talkAndChoose(maleGuest, 'npc_p3_huajian_meipopo', 'join_huajian', reg).accepted).toBe(false);
    expect(maleGuest.player.sectId).toBeNull();
    maleGuest = step(maleGuest, { type: 'MOVE', targetNodeId: 'huajian_pavilion' }, reg).nextState;
    maleGuest = step(maleGuest, { type: 'MOVE', targetNodeId: 'huajian_chamber' }, reg).nextState;
    const sparLi = talkAndChoose(maleGuest, 'npc_p3_huajian_li_qingyi', 'spar_li', reg);
    expect(sparLi.accepted).toBe(true);
    expect(
      sparLi.events.some(
        (e) => e.type === 'COMBAT_STARTED' && e.enemyId === 'npc_p3_huajian_li_qingyi',
      ),
    ).toBe(true);
    expect(sparLi.nextState.activeCombat?.enemyId).toBe('npc_p3_huajian_li_qingyi');
    maleGuest.npcOverrides['npc_p3_huajian_li_qingyi'] = { defeatedCount: 1 };
    const maleStele = talkAndChoose(maleGuest, 'npc_p3_huajian_li_qingyi', 'claim_stele_huajian', reg);
    expect(maleStele.accepted).toBe(true);
    expect(maleStele.nextState.keyCollectibles).toContain('key_p3_stele_huajian');

    // --- 2. 赤莲教：三幕升拜 + 赤莲侠义录 hp_cap_bonus 验证 ---
    let cl = createNewGame(
      { name: '赤莲豪杰', gender: 0, innate: { str: 24, agi: 16, int: 18, bon: 22 }, seed: 302603 },
      reg,
    );
    cl.player.age = 24;
    cl.player.exp = 350_000;
    cl.player.potential = 500;
    cl.player.maxfp = 1200;
    cl.player.fp = 1200;
    cl = step(cl, { type: 'TELEPORT', targetNodeId: 'central_south_road' }, reg).nextState;
    cl = step(cl, { type: 'MOVE', targetNodeId: 'chilian_post' }, reg).nextState;
    cl = step(cl, { type: 'MOVE', targetNodeId: 'chilian_square' }, reg).nextState;
    cl = talkAndChoose(cl, 'npc_p3_chilian_fang_zhishi', 'join_chilian', reg).nextState;
    expect(cl.player.sectId).toBe('sect_chilian');

    cl.npcOverrides['npc_p3_chilian_bully'] = { defeatedCount: 1 };
    cl.player.skills['skill_chilian_jifeng_staff'] = { level: 100, progress: 0 };
    cl.player.skills['basic_unarmed'] = { level: 30, progress: 0 }; // str = 24 + 3 = 27 >= 26
    // Act-2 promotion to 赤莲堂主 still requires reporting the bully trial; Act-3 余沧澜 aligns with the other 5 sect masters.
    const clPreTrial = structuredClone(cl);
    clPreTrial.flags['flag_grad_cur'] = true;
    expect(talkAndChoose(clPreTrial, 'npc_p3_chilian_tangzhu', 'promote_tangzhu', reg).accepted).toBe(false);

    cl = talkAndChoose(cl, 'npc_p3_chilian_tangzhu', 'report_chilian_trial', reg).nextState;
    cl.flags['flag_grad_cur'] = true;
    cl = talkAndChoose(cl, 'npc_p3_chilian_tangzhu', 'promote_tangzhu', reg).nextState;
    expect(cl.player.teacherId).toBe('npc_p3_chilian_tangzhu');
    expect(
      step(cl, { type: 'LEARN_SKILL', npcId: 'npc_p3_chilian_fang_zhishi', skillId: 'skill_chilian_pozhen_fist' }, reg)
        .accepted,
    ).toBe(true);

    cl = step(cl, { type: 'MOVE', targetNodeId: 'chilian_hall' }, reg).nextState;
    cl.flags['flag_grad_cur'] = true;
    cl = talkAndChoose(cl, 'npc_p3_chilian_yu_canglan', 'promote_yu', reg).nextState;
    expect(cl.player.teacherId).toBe('npc_p3_chilian_yu_canglan');

    const hpBeforeLore = derivePlayerStats(cl.player, reg).fullHp;
    cl.player.skills['skill_chilian_xiayi_lore'] = { level: 150, progress: 0 };
    const hpAfterLore = derivePlayerStats(cl.player, reg).fullHp;
    expect(hpAfterLore).toBe(hpBeforeLore + Math.floor((150 * 22) / 10));

    // --- 3. 玄影门：三幕升拜 + 幻影迷踪步 phantom_dodge 残影验证 ---
    let xy = createNewGame(
      { name: '东海孤影', gender: 1, innate: { str: 18, agi: 26, int: 18, bon: 18 }, seed: 302604 },
      reg,
    );
    xy.player.exp = 350_000;
    xy.player.potential = 500;
    xy.player.maxfp = 1200;
    xy.player.fp = 1200;
    xy = step(xy, { type: 'TELEPORT', targetNodeId: 'central_crossroads' }, reg).nextState;
    xy = step(xy, { type: 'MOVE', targetNodeId: 'xuanying_ferry' }, reg).nextState;
    xy = step(xy, { type: 'MOVE', targetNodeId: 'xuanying_cliff' }, reg).nextState;
    xy = talkAndChoose(xy, 'npc_p3_xuanying_chenyuan', 'join_xuanying', reg).nextState;
    expect(xy.player.sectId).toBe('sect_xuanying');

    xy.npcOverrides['npc_p3_xuanying_pirate'] = { defeatedCount: 1 };
    xy.player.skills['skill_xuanying_wuding_fist'] = { level: 60, progress: 0 };
    xy.player.skills['skill_xuanying_duanchao_blade'] = { level: 100, progress: 0 };
    xy.player.skills['skill_xuanying_mizong_step'] = { level: 120, progress: 0 };
    xy.player.skills['basic_dodge'] = { level: 120, progress: 0 };
    xy.player.equippedSkills.dodge = 'skill_xuanying_mizong_step';
    xy = talkAndChoose(xy, 'npc_p3_xuanying_shen_moyi', 'report_xuanying_trial', reg).nextState;
    xy.flags['flag_grad_cur'] = true;
    xy = talkAndChoose(xy, 'npc_p3_xuanying_shen_moyi', 'promote_shen_moyi', reg).nextState;
    expect(
      step(xy, { type: 'LEARN_SKILL', npcId: 'npc_p3_xuanying_chenyuan', skillId: 'skill_xuanying_wuding_fist' }, reg)
        .accepted,
    ).toBe(true);
    xy = step(xy, { type: 'MOVE', targetNodeId: 'xuanying_hall' }, reg).nextState;
    xy.flags['flag_grad_cur'] = true;
    xy = talkAndChoose(xy, 'npc_p3_xuanying_xie_wuying', 'promote_xie', reg).nextState;
    expect(xy.player.teacherId).toBe('npc_p3_xuanying_xie_wuying');

    xy.player.skills['basic_force'] = { level: 180, progress: 0 };
    xy.player.skills['skill_xuanying_cangming_force'] = { level: 180, progress: 0 };
    xy.player.equippedSkills.force = 'skill_xuanying_cangming_force';
    xy.player.maxfp = 2400;
    xy.player.fp = 2400;
    const dXy = derivePlayerStats(xy.player, reg);
    xy.player.fullHp = dXy.fullHp;
    xy.player.maxhp = dXy.fullHp;
    xy.player.hp = dXy.fullHp;

    const xyCombat = step(xy, { type: 'START_COMBAT', npcId: 'npc_p3_xuanying_xie_wuying', mode: 'spar' }, reg).nextState;
    expect(xyCombat.activeCombat).not.toBeNull();
    xyCombat.activeCombat!.playerStunRounds = 0;
    const phantomRes = step(xyCombat, { type: 'COMBAT_SPECIAL', activeId: 'act_xuanying_taying' }, reg);
    expect(phantomRes.accepted).toBe(true);
    expect(summarizeCombatStatuses(phantomRes.nextState.activeCombat?.activeStatuses, 'player').phantomDodge).toBe(
      true,
    );
  });

  it('completes Quests #7-#10, Jianlu forge/reforge comparison, and flies across all 9 anchors + renders all 11 14-col region maps', () => {
    const reg = loadWorldRegistry();
    let s = createNewGame(
      { name: '九州行侠', gender: 0, innate: { str: 20, agi: 22, int: 20, bon: 18 }, seed: 302605 },
      reg,
    );
    s.player.exp = 400_000;
    s.player.gold = 250_000;
    s.player.potential = 800;
    s.player.maxfp = 3000;
    s.player.fp = 3000;
    s.player.skills['skill_literacy'] = { level: 100, progress: 0 };
    s.player.skills['basic_dodge'] = { level: 120, progress: 0 };
    s.player.skills['skill_wuguan_yanhui_step'] = { level: 60, progress: 0 };
    s.player.equippedSkills.dodge = 'skill_wuguan_yanhui_step';

    // --- Quest #7: 剑炉四兵试炼 -> 自铸神兵 -> 重铸对比 ---
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_smithy' }, reg).nextState;
    s = talkAndChoose(s, 'npc_anping_tie_laohan', 'p3_ask_jianlu_valley', reg).nextState;
    expect(s.rumors.some((r) => r.id === 'rumor_p3_jianlu_valley' && r.status === 'active')).toBe(true);

    s = step(s, { type: 'TELEPORT', targetNodeId: 'central_north_pass' }, reg).nextState;
    s = step(s, { type: 'MOVE', targetNodeId: 'jianlu_gate' }, reg).nextState;
    s = step(s, { type: 'MOVE', targetNodeId: 'jianlu_furnace' }, reg).nextState;

    // Before passing 沈青霜 trial, forging is gated by forge_condition
    const blockedForge = step(
      s,
      { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_p3_jianlu_feng_bailian', weaponType: 'sword', baseName: '听雪剑' },
      reg,
    );
    expect(blockedForge.accepted).toBe(false);

    // Complete 沈青霜 trial at jianlu_gate
    s = step(s, { type: 'MOVE', targetNodeId: 'jianlu_gate' }, reg).nextState;
    s.npcOverrides['npc_p3_jianlu_shen_qingshuang'] = { defeatedCount: 1 };
    const passTrial = talkAndChoose(s, 'npc_p3_jianlu_shen_qingshuang', 'verify_jianlu_trial', reg);
    expect(passTrial.accepted).toBe(true);
    s = passTrial.nextState;
    expect(s.flags['flag_p3_jianlu_trial_done']).toBe(true);
    expect(s.rumors.find((r) => r.id === 'rumor_p3_jianlu_valley')?.status).toBe('resolved');

    // Forge custom weapon at 风百炼 -> reforge -> adopt new!
    s = step(s, { type: 'MOVE', targetNodeId: 'jianlu_furnace' }, reg).nextState;
    const forgeRes = step(
      s,
      { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_p3_jianlu_feng_bailian', weaponType: 'sword', baseName: '听雪剑' },
      reg,
    );
    expect(forgeRes.accepted).toBe(true);
    s = forgeRes.nextState;
    expect(s.player.customWeapon?.baseName).toBe('听雪剑');
    expect(resolvePlayerItemDef(s.player, reg, CUSTOM_WEAPON_ITEM_ID)?.name).toContain('听雪剑');

    const reforgeRes = step(
      s,
      { type: 'REFORGE_CUSTOM_WEAPON', npcId: 'npc_p3_jianlu_feng_bailian', weaponType: 'blade', baseName: '断云刀' },
      reg,
    );
    expect(reforgeRes.accepted).toBe(true);
    s = reforgeRes.nextState;
    expect(s.player.pendingCustomWeapon?.baseName).toBe('断云刀');

    const adoptRes = step(s, { type: 'RESOLVE_REFORGE', decision: 'use_new' }, reg);
    expect(adoptRes.accepted).toBe(true);
    s = adoptRes.nextState;
    expect(s.player.customWeapon?.baseName).toBe('断云刀');
    expect(s.player.pendingCustomWeapon).toBeNull();

    // --- Quest #8: 顾先生诗谜紫毫毛笔 -> 侍墨清墨换《养元吐纳录》 ---
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_academy' }, reg).nextState;
    s = step(s, { type: 'TALK_NPC', npcId: 'npc_anping_gu_xiansheng' }, reg).nextState;
    s = advanceDialogueToChoices(s, reg);
    s = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'p3_ask_zihao_riddle' }, reg).nextState;
    s = advanceDialogueToChoices(s, reg);
    s = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'p3_answer_zihao_riddle' }, reg).nextState;
    s = step(s, { type: 'END_DIALOGUE' }, reg).nextState;
    expect(s.inventory.some((i) => i.itemId === 'item_misc_zihao_brush')).toBe(true);

    s = step(s, { type: 'TELEPORT', targetNodeId: 'huajian_path' }, reg).nextState;
    s = talkAndChoose(s, 'npc_p3_huajian_qingmo', 'deliver_zihao_brush', reg).nextState;
    expect(s.inventory.some((i) => i.itemId === 'item_manual_yangyuan_tome')).toBe(true);
    expect(s.rumors.find((r) => r.id === 'rumor_p3_q8_zihao')?.status).toBe('resolved');
    const studyYangyuan = step(
      s,
      { type: 'STUDY_MANUAL', itemId: 'item_manual_yangyuan_tome', skillId: 'skill_xiaoyao_yangyuan_force', maxSteps: 10 },
      reg,
    );
    expect(studyYangyuan.accepted).toBe(true);
    s = studyYangyuan.nextState;
    expect(s.player.sectId).toBe('sect_xiaoyao');
    expect(s.player.skills['skill_xiaoyao_yangyuan_force']?.level ?? 0).toBeGreaterThanOrEqual(1);

    // --- Quest #9: 10 热肉包 -> 陆小胖换《断潮刀诀》 ---
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_inn' }, reg).nextState;
    s = step(s, { type: 'BUY_ITEM', npcId: 'npc_anping_liu_sanniang', itemId: 'item_steamed_bun', count: 10 }, reg).nextState;
    s = step(s, { type: 'TELEPORT', targetNodeId: 'xuanying_ferry' }, reg).nextState;
    s = talkAndChoose(s, 'npc_p3_xuanying_lu_xiaopang', 'deliver_steamed_buns', reg).nextState;
    expect(s.inventory.some((i) => i.itemId === 'item_manual_duanchao_manual')).toBe(true);
    expect(s.rumors.find((r) => r.id === 'rumor_p3_q9_duanchao')?.status).toBe('resolved');
    const studyDuanchao = step(
      s,
      { type: 'STUDY_MANUAL', itemId: 'item_manual_duanchao_manual', skillId: 'skill_xiaoyao_jinglan_blade', maxSteps: 10 },
      reg,
    );
    expect(studyDuanchao.accepted).toBe(true);
    s = studyDuanchao.nextState;

    // --- Quest #10A & #10B: 暗礁木箱培元丹换金纹细鳞甲 & 紫竹玉笛换流霞长鞭 ---
    s.npcOverrides['npc_p3_xuanying_pirate'] = { defeatedCount: 1 };
    const chestRes = step(s, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_xuanying_chest' }, reg);
    expect(chestRes.accepted).toBe(true);
    s = chestRes.nextState;
    expect(s.inventory.some((i) => i.itemId === 'item_med_peiyuan_pill')).toBe(true);
    expect(s.inventory.some((i) => i.itemId === 'item_rod_frost_jade')).toBe(true);

    s = step(s, { type: 'TELEPORT', targetNodeId: 'chilian_post' }, reg).nextState;
    s.npcOverrides['npc_p3_chilian_bully'] = { defeatedCount: 1 };
    s = talkAndChoose(s, 'npc_p3_chilian_yishi', 'claim_purple_flute', reg).nextState;
    s = talkAndChoose(s, 'npc_p3_chilian_yishi', 'trade_peiyuan_armor', reg).nextState;
    expect(s.inventory.some((i) => i.itemId === 'item_armor_gold_scale')).toBe(true);
    expect(s.rumors.find((r) => r.id === 'rumor_p3_q10_gold_scale')?.status).toBe('resolved');

    s = step(s, { type: 'TELEPORT', targetNodeId: 'huajian_pavilion' }, reg).nextState;
    s = talkAndChoose(s, 'npc_p3_huajian_sang_feihong', 'trade_flute_whip', reg).nextState;
    expect(s.inventory.some((i) => i.itemId === 'item_weapon_liuxia_whip')).toBe(true);
    expect(s.rumors.find((r) => r.id === 'rumor_p3_q10_liuxia_whip')?.status).toBe('resolved');

    // --- All 10 Fly Anchors & All 11 Regions 14-Col Pure Fullwidth Maps ---
    const allAnchorNodes = [
      'anping_west',
      'anping_yamen',
      'central_crossroads',
      'yuntai_foot',
      'zhenyuan_gate',
      'hanmei_pass',
      'huajian_path',
      'chilian_post',
      'xuanying_ferry',
      'jianlu_gate',
    ];
    for (const nid of allAnchorNodes) {
      s = step(s, { type: 'TELEPORT', targetNodeId: nid }, reg).nextState;
    }
    expect(selectFlyAnchorsTextList(s, reg)).toHaveLength(10);

    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_west' }, reg).nextState;
    const flyToJianlu = step(s, { type: 'FLY_TO_ANCHOR', anchorId: 'anchor_jianlu_gate' }, reg);
    expect(flyToJianlu.accepted).toBe(true);
    expect(flyToJianlu.nextState.currentNodeId).toBe('jianlu_gate');

    for (const region of reg.regions) {
      const grid = renderRegionAsciiMapGrid(s, region);
      for (const row of grid.gridRows) {
        expect(row).toHaveLength(14);
      }
    }
  });

  it('progresses sequentially through all 6 Six-Ridge bandit strongholds with 0-FP return path and resolves the campaign rumor', () => {
    const reg = loadWorldRegistry();
    let s = createNewGame(
      { name: '六岭除恶侠', gender: 0, innate: { str: 22, agi: 20, int: 18, bon: 20 }, seed: 302606 },
      reg,
    );
    s.player.exp = 100_000;

    // Before claiming 寒鸦岭密图, north road cannot enter hanya_ridge
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, reg).nextState;
    expect(step(s, { type: 'MOVE', targetNodeId: 'hanya_ridge' }, reg).accepted).toBe(false);

    // Claim 寒鸦岭密图 from 陈捕头
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_yamen' }, reg).nextState;
    s = talkAndChoose(s, 'npc_anping_chen_butou', 'p3_claim_hanya_map', reg).nextState;
    expect(s.keyCollectibles).toContain('key_p3_map_hanya');

    // Step through all 6 ridges sequentially
    const ridges = [
      { nodeId: 'hanya_ridge', chiefId: 'npc_p3_liuling_hanya_chief', boxId: 'inspect_hanya_box', nextMap: 'key_p3_map_chiyan' },
      { nodeId: 'chiyan_fort', chiefId: 'npc_p3_liuling_chiyan_chief', boxId: 'inspect_chiyan_box', nextMap: 'key_p3_map_duanhun' },
      { nodeId: 'duanhun_ravine', chiefId: 'npc_p3_liuling_duanhun_chief', boxId: 'inspect_duanhun_box', nextMap: 'key_p3_map_tieji' },
      { nodeId: 'tieji_slope', chiefId: 'npc_p3_liuling_tieji_chief', boxId: 'inspect_tieji_box', nextMap: 'key_p3_map_shuanglang' },
      { nodeId: 'shuanglang_cove', chiefId: 'npc_p3_liuling_shuanglang_chief', boxId: 'inspect_shuanglang_box', nextMap: 'key_p3_map_heifeng' },
      { nodeId: 'heifeng_stronghold', chiefId: 'npc_p3_liuling_heifeng_chief', boxId: 'inspect_heifeng_box', nextMap: null },
    ] as const;

    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, reg).nextState;
    for (const r of ridges) {
      const moveRes = step(s, { type: 'MOVE', targetNodeId: r.nodeId }, reg);
      expect(moveRes.accepted).toBe(true);
      s = moveRes.nextState;

      // Box locked until chief defeated
      expect(step(s, { type: 'INSPECT_SCENE_OBJECT', actionId: r.boxId }, reg).accepted).toBe(false);
      s.npcOverrides[r.chiefId] = { defeatedCount: 1 };
      const openBox = step(s, { type: 'INSPECT_SCENE_OBJECT', actionId: r.boxId }, reg);
      expect(openBox.accepted).toBe(true);
      s = openBox.nextState;
      if (r.nextMap) {
        expect(s.keyCollectibles).toContain(r.nextMap);
      }
    }

    expect(s.rumors.find((r) => r.id === 'rumor_p3_liuling_campaign')?.status).toBe('resolved');
    expect(s.player.gold).toBeGreaterThanOrEqual(280_000);

    // 0-FP safe retreat walk all the way from heifeng_stronghold back to anping_home!
    s.player.fp = 0;
    for (const backId of [
      'shuanglang_cove',
      'tieji_slope',
      'duanhun_ravine',
      'chiyan_fort',
      'hanya_ridge',
      'anping_north_road',
      'anping_west',
      'anping_home',
    ]) {
      const ret = step(s, { type: 'MOVE', targetNodeId: backId }, reg);
      expect(ret.accepted).toBe(true);
      s = ret.nextState;
    }
    expect(s.currentNodeId).toBe('anping_home');
  });

  it('collects all 6 XuanYue steles, opens Guixu Altar, completes all 3 mutually exclusive morals endings + epitaphs, and allows free post-clear play', () => {
    const reg = loadWorldRegistry();
    let s = createNewGame(
      { name: '归墟证道人', gender: 0, innate: { str: 20, agi: 22, int: 20, bon: 18 }, seed: 302607 },
      reg,
    );
    s.player.exp = 1_200_000;
    s.player.skills['basic_sword'] = { level: 250, progress: 0 };
    s.player.skills['skill_lingxue_hanmei_sword'] = { level: 245, progress: 0 };
    s.player.skills['basic_dodge'] = { level: 250, progress: 0 };
    s.player.skills['skill_lingxue_jinghong_step'] = { level: 245, progress: 0 };
    s.player.skills['basic_parry'] = { level: 250, progress: 0 };
    s.player.equippedSkills.weapon = 'skill_lingxue_hanmei_sword';
    s.player.equippedSkills.dodge = 'skill_lingxue_jinghong_step';
    s.player.equippedSkills.parry = 'skill_lingxue_hanmei_sword';
    s.inventory.push({ itemId: 'item_weapon_liangyi_sword', quantity: 1 });
    s.player.equippedGear.weapon = 'item_weapon_liangyi_sword';

    // Before collecting all 6 steles, central_south_road CANNOT enter guixu_altar
    s = step(s, { type: 'TELEPORT', targetNodeId: 'central_south_road' }, reg).nextState;
    expect(step(s, { type: 'MOVE', targetNodeId: 'guixu_altar' }, reg).accepted).toBe(false);

    // Collect all 6 steles via patched Pack 2 & Pack 3 Grandmaster dialogues after spar victory
    const steleSources = [
      ['yuntai_hall', 'npc_p2_yuntai_xuanwei', 'p3_claim_stele_xuanzhen', 'key_p3_stele_xuanzhen'],
      ['zhenyuan_hall', 'npc_p2_bagua_yan_zidian', 'p3_claim_stele_bagua', 'key_p3_stele_bagua'],
      ['hanmei_hall', 'npc_p2_lingxue_bai_chenshuang', 'p3_claim_stele_lingxue', 'key_p3_stele_lingxue'],
      ['huajian_chamber', 'npc_p3_huajian_li_qingyi', 'claim_stele_huajian', 'key_p3_stele_huajian'],
      ['chilian_hall', 'npc_p3_chilian_yu_canglan', 'claim_stele_chilian', 'key_p3_stele_chilian'],
      ['xuanying_hall', 'npc_p3_xuanying_xie_wuying', 'claim_stele_xuanying', 'key_p3_stele_xuanying'],
    ] as const;

    for (const [nodeId, npcId, choiceId, steleId] of steleSources) {
      s = step(s, { type: 'TELEPORT', targetNodeId: nodeId }, reg).nextState;
      s.npcOverrides[npcId] = { defeatedCount: 1 };
      const claimRes = talkAndChoose(s, npcId, choiceId, reg);
      expect(claimRes.accepted).toBe(true);
      s = claimRes.nextState;
      expect(s.keyCollectibles).toContain(steleId);
    }

    // Enter Guixu Altar from central_south_road!
    s = step(s, { type: 'TELEPORT', targetNodeId: 'central_south_road' }, reg).nextState;
    const enterGuixu = step(s, { type: 'MOVE', targetNodeId: 'guixu_altar' }, reg);
    expect(enterGuixu.accepted).toBe(true);
    s = enterGuixu.nextState;

    // 1) Righteous Domain (morals >= 160): ONLY npc_p3_guixu_shadow visible -> triggers ending_righteous + 侠之大者
    let sRight = structuredClone(s);
    sRight.player.morals = 210;
    const viewRight = selectSceneTextView(sRight, reg);
    expect(viewRight.quickSummary.npcs.map((n) => n.npcId)).toEqual(['npc_p3_guixu_shadow']);
    sRight.npcOverrides['npc_p3_guixu_shadow'] = { defeatedCount: 1 };
    const rightEnd = talkAndChoose(sRight, 'npc_p3_guixu_shadow', 'trigger_ending_righteous', reg);
    expect(rightEnd.accepted).toBe(true);
    expect(rightEnd.events.some((e) => e.type === 'ENDING_TRIGGERED' && e.endingId === 'ending_righteous')).toBe(true);
    sRight = rightEnd.nextState;
    expect(sRight.completedEndings).toContain('ending_righteous');
    expect(sRight.rumors.find((r) => r.id === 'rumor_anping_six_steles')?.status).toBe('resolved');
    expect(computeEndingEpitaph(sRight, reg).epitaphTitle).toBe('侠之大者');
    expect(selectEndingSummary(sRight, 'ending_righteous', reg).moralsLabel).toBe('侠肝义胆');
    // Post-clear continue exploring!
    const exitAfterEnd = step(sRight, { type: 'MOVE', targetNodeId: 'central_south_road' }, reg);
    expect(exitAfterEnd.accepted).toBe(true);
    expect(exitAfterEnd.nextState.currentNodeId).toBe('central_south_road');

    // 2) Neutral Domain (100 <= morals < 160): ONLY npc_p3_guixu_shadow visible -> triggers ending_neutral
    let sNeut = structuredClone(s);
    sNeut.player.morals = 128;
    expect(selectSceneTextView(sNeut, reg).quickSummary.npcs.map((n) => n.npcId)).toEqual([
      'npc_p3_guixu_shadow',
    ]);
    sNeut.npcOverrides['npc_p3_guixu_shadow'] = { defeatedCount: 1 };
    const neutEnd = talkAndChoose(sNeut, 'npc_p3_guixu_shadow', 'trigger_ending_neutral', reg);
    expect(neutEnd.accepted).toBe(true);
    expect(neutEnd.events.some((e) => e.type === 'ENDING_TRIGGERED' && e.endingId === 'ending_neutral')).toBe(true);
    sNeut = neutEnd.nextState;
    expect(sNeut.completedEndings).toContain('ending_neutral');

    // 3) Evil Domain (morals < 100): ONLY npc_p3_guixu_mingxin visible -> triggers ending_evil + 绝世魔星
    let sEvil = structuredClone(s);
    sEvil.player.morals = 45;
    expect(selectSceneTextView(sEvil, reg).quickSummary.npcs.map((n) => n.npcId)).toEqual([
      'npc_p3_guixu_mingxin',
    ]);
    sEvil.npcOverrides['npc_p3_guixu_mingxin'] = { defeatedCount: 1 };
    const evilEnd = talkAndChoose(sEvil, 'npc_p3_guixu_mingxin', 'trigger_ending_evil', reg);
    expect(evilEnd.accepted).toBe(true);
    expect(evilEnd.events.some((e) => e.type === 'ENDING_TRIGGERED' && e.endingId === 'ending_evil')).toBe(true);
    sEvil = evilEnd.nextState;
    expect(sEvil.completedEndings).toContain('ending_evil');
    expect(computeEndingEpitaph(sEvil, reg).epitaphTitle).toBe('绝世魔星');
  });

  it('round-trips a real 44-node all-collected full endgame save within WXM1 <= 3,000 chars and migrates v0.1.2 / v0.2.0 legacy saves', () => {
    const worldReg = loadWorldRegistry();
    const demoReg = loadAnpingDemoRegistry();

    // 1) Full 44-node all-collected endgame state WXM1 <= 3,000 round-trip!
    let full = createNewGame(
      { name: '九州大宗师', gender: 1, innate: { str: 20, agi: 22, int: 20, bon: 18 }, seed: 302609 },
      worldReg,
    );
    full.player.age = 29;
    full.player.exp = 1_500_000;
    full.player.potential = 25_000;
    full.player.gold = 320_000;
    full.player.maxfp = 5600;
    full.player.fp = 5600;
    full.player.fpPlus = 120;
    full.player.morals = 210;
    full.player.sectId = 'sect_huajian';
    full.player.teacherId = 'npc_p3_huajian_li_qingyi';
    full.player.customWeapon = {
      id: CUSTOM_WEAPON_ITEM_ID,
      weaponType: 'whip',
      baseName: '流云鞭',
      prefixIndex: 49,
      prefixName: '无极',
      infixKind: 'zhuixing',
      infixName: '追星',
      infixValue: 18,
      suffixStat: 'agi',
      suffixValue: 7,
      atk: 145,
      reforgeCount: 5,
    };
    full.visitedNodeIds = worldReg.nodes.map((n) => n.id);
    full.keyCollectibles = worldReg.items.filter((i) => i.key_item).map((i) => i.id);
    full.completedEndings = ['ending_righteous', 'ending_neutral', 'ending_evil'];

    // Populate 14 endgame skills + 12 inventory items + 8 equipped slots + ALL static rumors!
    for (const sid of [
      'basic_force',
      'basic_unarmed',
      'basic_sword',
      'basic_blade',
      'basic_staff',
      'basic_whip',
      'basic_dodge',
      'basic_parry',
      'skill_literacy',
      'skill_huajian_zhemei_hand',
      'skill_huajian_liuxia_whip',
      'skill_huajian_jingdie_step',
      'skill_huajian_fanghua_force',
      'skill_huajian_zhuyan_art',
    ]) {
      full.player.skills[sid] = { level: 245, progress: 0 };
    }
    full.inventory = [
      { itemId: CUSTOM_WEAPON_ITEM_ID, quantity: 1 },
      { itemId: 'item_armor_gold_scale', quantity: 1 },
      { itemId: 'item_vest_bronze_mirror', quantity: 1 },
      { itemId: 'item_acc_hanyu_amulet', quantity: 1 },
      { itemId: 'item_shoes_zhenyue_boots', quantity: 1 },
      { itemId: 'item_belt_rhino_girdle', quantity: 1 },
      { itemId: 'item_cloak_xuanyu_cloak', quantity: 1 },
      { itemId: 'item_rod_frost_jade', quantity: 1 },
      { itemId: 'item_med_huiyang_pill', quantity: 3 },
      { itemId: 'item_manual_yangyuan_tome', quantity: 1 },
      { itemId: 'item_manual_duanchao_manual', quantity: 1 },
      { itemId: 'item_manual_pojun_fist', quantity: 1 },
    ];
    full.player.equippedGear = {
      weapon: CUSTOM_WEAPON_ITEM_ID,
      clothes: 'item_armor_gold_scale',
      vest: 'item_vest_bronze_mirror',
      accessory: 'item_acc_hanyu_amulet',
      shoes: 'item_shoes_zhenyue_boots',
      belt: 'item_belt_rhino_girdle',
      cloak: 'item_cloak_xuanyu_cloak',
      rod: 'item_rod_frost_jade',
    };

    const allRumors = [...worldReg.rumorTextById.entries()];
    expect(allRumors.length).toBeGreaterThanOrEqual(25);
    full.rumors = allRumors.map(([id, text], idx) => ({
      id,
      text,
      status: idx < allRumors.length - 3 ? 'resolved' : 'active',
    }));

    full = step(full, { type: 'TELEPORT', targetNodeId: 'anping_yamen' }, worldReg).nextState;
    full = step(full, { type: 'ACCEPT_BOUNTY', npcId: 'npc_anping_chen_butou' }, worldReg).nextState;

    const code = encodeSaveCode(full, {
      contentHash: worldReg.contentHash,
      savedAtIso: '2026-12-30T10:00:00Z',
      rumorTextById: worldReg.rumorTextById,
    });
    expect(code.startsWith('WXM1.')).toBe(true);
    expect(code.length).toBeLessThanOrEqual(MAX_WXM1_LENGTH);

    const decoded = decodeSaveCode(code);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    const restored = reconcileStateWithRegistry(decoded.envelope.state, worldReg);
    expect(restored.visitedNodeIds).toHaveLength(44);
    expect(restored.keyCollectibles).toHaveLength(14);
    expect(restored.completedEndings).toEqual(['ending_righteous', 'ending_neutral', 'ending_evil']);
    expect(restored.player.customWeapon?.baseName).toBe('流云鞭');
    expect(restored.rumors).toHaveLength(allRumors.length);
    for (const [id, expectedText] of allRumors) {
      expect(restored.rumors.find((r) => r.id === id)?.text).toBe(expectedText);
    }

    // 2) Legacy v0.1.2 & v0.2.0 save migration into 44-node wuxia-world
    const makeLegacyEnvelope = (state: GameState, ver: string, hash: string): string => {
      const rawObj = JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
      delete (rawObj['player'] as Record<string, unknown>)['teacherId'];
      delete (rawObj['player'] as Record<string, unknown>)['customWeapon'];
      delete rawObj['activeBounty'];
      delete rawObj['completedEndings'];
      if (ver === '0.1.2') {
        delete rawObj['cooldowns'];
        delete (rawObj['player'] as Record<string, unknown>)['ageProgressSec'];
      }
      return JSON.stringify({
        schema_version: 1,
        engine_version: ver,
        content_hash: hash,
        slot_id: `legacy_${ver}`,
        saved_at: '2026-12-28T00:00:00Z',
        checksum_sha256: sha256Hex(JSON.stringify(rawObj)),
        state: rawObj,
        extensions: {},
      });
    };

    const s012 = createNewGame(
      { name: '旧档零一二', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 9012 },
      demoReg,
    );
    const p012 = deserializeSaveEnvelope(makeLegacyEnvelope(s012, '0.1.2', demoReg.contentHash));
    expect(p012.ok).toBe(true);
    if (!p012.ok) return;
    let h012 = reconcileStateWithRegistry(p012.envelope.state, worldReg);
    h012 = step(h012, { type: 'TELEPORT', targetNodeId: 'central_crossroads' }, worldReg).nextState;
    expect(step(h012, { type: 'MOVE', targetNodeId: 'central_south_road' }, worldReg).accepted).toBe(true);

    const s020 = createNewGame(
      { name: '旧档零二零', gender: 1, innate: { str: 18, agi: 22, int: 22, bon: 18 }, seed: 9020 },
      worldReg,
    );
    s020.player.exp = 200_000;
    const p020 = deserializeSaveEnvelope(
      makeLegacyEnvelope(s020, '0.2.0', 'a212aada7d710000000000000000000000000000000000000000000000000000'),
    );
    expect(p020.ok).toBe(true);
    if (!p020.ok) return;
    let h020 = reconcileStateWithRegistry(p020.envelope.state, worldReg);
    h020 = step(h020, { type: 'TELEPORT', targetNodeId: 'central_north_pass' }, worldReg).nextState;
    expect(step(h020, { type: 'MOVE', targetNodeId: 'jianlu_gate' }, worldReg).accepted).toBe(true);
  });

  it('closes Wave C Round 1 CR regressions ([V100-WC-D1-01/D1-02], [W1C-E1-01]): duel-stele closure, Mingxin warning on all endings, and self-consumed Peiyuan pill closure', () => {
    const reg = loadWorldRegistry();

    // 1) [V100-WC-D1-01] / [W1C-E1-01](a): ask_stele -> real duel win -> claim_stele resolves rumor & grants +1200 exp / +800 pot with 0 duplicate steles
    const duelSteleCases = [
      ['yuntai_hall', 'npc_p2_yuntai_xuanwei', 'p3_ask_stele_test_xuanzhen', 'p3_duel_xuanwei', 'p3_claim_stele_xuanzhen', 'key_p3_stele_xuanzhen', 'rumor_p3_stele_xuanzhen'],
      ['huajian_chamber', 'npc_p3_huajian_li_qingyi', 'ask_stele_huajian', 'duel_li', 'claim_stele_huajian', 'key_p3_stele_huajian', 'rumor_p3_stele_huajian'],
    ] as const;

    let dState = createNewGame(
      { name: '夺碑证道侠', gender: 0, innate: { str: 24, agi: 22, int: 18, bon: 16 }, seed: 302611 },
      reg,
    );
    dState.player.exp = 1_600_000;
    dState.player.maxfp = 5600;
    dState.player.fp = 5600;
    dState.player.skills['basic_sword'] = { level: 250, progress: 0 };
    dState.player.skills['basic_force'] = { level: 250, progress: 0 };
    dState.player.skills['basic_dodge'] = { level: 250, progress: 0 };
    dState.player.skills['basic_parry'] = { level: 250, progress: 0 };
    dState.player.skills['skill_lingxue_hanmei_sword'] = { level: 245, progress: 0 };
    dState.player.skills['skill_lingxue_jinghong_step'] = { level: 245, progress: 0 };
    dState.player.skills['skill_lingxue_hanyu_force'] = { level: 245, progress: 0 };
    dState.player.equippedSkills = {
      unarmed: 'basic_unarmed',
      weapon: 'skill_lingxue_hanmei_sword',
      dodge: 'skill_lingxue_jinghong_step',
      force: 'skill_lingxue_hanyu_force',
      parry: 'skill_lingxue_hanmei_sword',
      magic: null,
    };
    dState.inventory.push({ itemId: 'item_weapon_liangyi_sword', quantity: 1 });
    dState.player.equippedGear.weapon = 'item_weapon_liangyi_sword';
    const dDerived = derivePlayerStats(dState.player, reg);
    dState.player.fullHp = dDerived.fullHp;
    dState.player.maxhp = dDerived.fullHp;
    dState.player.hp = dDerived.fullHp;

    for (const [nodeId, npcId, askId, duelId, claimId, steleId, rumorId] of duelSteleCases) {
      dState = step(dState, { type: 'TELEPORT', targetNodeId: nodeId }, reg).nextState;
      const askRes = talkAndChoose(dState, npcId, askId, reg);
      expect(askRes.accepted).toBe(true);
      dState = step(askRes.nextState, { type: 'END_DIALOGUE' }, reg).nextState;
      expect(dState.rumors.find((r) => r.id === rumorId)?.status).toBe('active');

      // Real duel victory against killable:false Grandmaster
      const duelStart = talkAndChoose(dState, npcId, duelId, reg);
      expect(duelStart.accepted).toBe(true);
      dState = duelStart.nextState;
      expect(dState.activeCombat?.mode).toBe('duel');
      dState.activeCombat!.enemyHp = 1;
      for (let i = 0; i < 6 && dState.activeCombat; i += 1) {
        dState.activeCombat.playerStunRounds = 0;
        dState = step(dState, { type: 'COMBAT_ATTACK' }, reg).nextState;
      }
      expect(dState.activeCombat).toBeNull();
      expect(dState.npcOverrides[npcId]?.defeatedCount ?? 0).toBeGreaterThanOrEqual(1);
      // Stele is handed over in claim dialogue (no premature drop hiding claim_stele!)
      expect(dState.keyCollectibles).not.toContain(steleId);

      const expBefore = dState.player.exp;
      const potBefore = dState.player.potential;
      const claimRes = talkAndChoose(dState, npcId, claimId, reg);
      expect(claimRes.accepted).toBe(true);
      dState = claimRes.nextState;
      expect(dState.keyCollectibles.filter((k) => k === steleId)).toHaveLength(1);
      expect(dState.player.exp).toBe(expBefore + 1200);
      expect(dState.player.potential).toBe(potBefore + 800);
      expect(dState.rumors.find((r) => r.id === rumorId)?.status).toBe('resolved');
    }

    // 2) [V100-WC-D1-02](a): rumor_p3_mingxin_guixu resolves on righteous & neutral endings when asked, and is NOT spuriously added when unasked
    let mState = createNewGame(
      { name: '明心因果验', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 302612 },
      reg,
    );
    mState.keyCollectibles.push(
      'key_p3_stele_xuanzhen',
      'key_p3_stele_bagua',
      'key_p3_stele_lingxue',
      'key_p3_stele_huajian',
      'key_p3_stele_chilian',
      'key_p3_stele_xuanying',
    );
    mState = step(mState, { type: 'TELEPORT', targetNodeId: 'guixu_altar' }, reg).nextState;
    mState.npcOverrides['npc_p3_guixu_shadow'] = { defeatedCount: 1 };

    // Unasked -> righteous ending must NOT create rumor_p3_mingxin_guixu
    const unaskedRight = structuredClone(mState);
    unaskedRight.player.morals = 190;
    const unaskedRes = talkAndChoose(unaskedRight, 'npc_p3_guixu_shadow', 'trigger_ending_righteous', reg);
    expect(unaskedRes.accepted).toBe(true);
    expect(unaskedRes.nextState.rumors.some((r) => r.id === 'rumor_p3_mingxin_guixu')).toBe(false);

    // Asked at anping_west -> righteous & neutral endings BOTH resolve rumor_p3_mingxin_guixu
    let askedBase = step(mState, { type: 'TELEPORT', targetNodeId: 'anping_west' }, reg).nextState;
    askedBase = talkAndChoose(askedBase, 'npc_anping_mingxin', 'p3_ask_demon_warning', reg).nextState;
    askedBase = step(askedBase, { type: 'END_DIALOGUE' }, reg).nextState;
    expect(askedBase.rumors.find((r) => r.id === 'rumor_p3_mingxin_guixu')?.status).toBe('active');
    askedBase = step(askedBase, { type: 'TELEPORT', targetNodeId: 'guixu_altar' }, reg).nextState;

    const askedRight = structuredClone(askedBase);
    askedRight.player.morals = 195;
    const askedRightRes = talkAndChoose(askedRight, 'npc_p3_guixu_shadow', 'trigger_ending_righteous', reg);
    expect(askedRightRes.accepted).toBe(true);
    expect(askedRightRes.nextState.rumors.find((r) => r.id === 'rumor_p3_mingxin_guixu')?.status).toBe('resolved');

    const askedNeut = structuredClone(askedBase);
    askedNeut.player.morals = 130;
    const askedNeutRes = talkAndChoose(askedNeut, 'npc_p3_guixu_shadow', 'trigger_ending_neutral', reg);
    expect(askedNeutRes.accepted).toBe(true);
    expect(askedNeutRes.nextState.rumors.find((r) => r.id === 'rumor_p3_mingxin_guixu')?.status).toBe('resolved');

    // 3) [V100-WC-D1-02](b) / [W1C-E1-01](b): Self-consuming unique 九转培元丹 closes rumor_p3_q10_gold_scale via 南疆义士
    let pState = createNewGame(
      { name: '自服培元侠', gender: 1, innate: { str: 18, agi: 22, int: 20, bon: 20 }, seed: 302613 },
      reg,
    );
    const pillDef = reg.getItem('item_med_peiyuan_pill');
    expect(pillDef?.droppable).toBe(false);
    expect(pillDef?.sellable).toBe(false);

    pState = step(pState, { type: 'TELEPORT', targetNodeId: 'xuanying_ferry' }, reg).nextState;
    pState.npcOverrides['npc_p3_xuanying_pirate'] = { defeatedCount: 1 };
    const openChest = step(pState, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_xuanying_chest' }, reg);
    expect(openChest.accepted).toBe(true);
    pState = openChest.nextState;
    expect(pState.flags['flag_p3_xuanying_chest_opened']).toBe(true);
    expect(pState.rumors.find((r) => r.id === 'rumor_p3_q10_gold_scale')?.status).toBe('active');

    const maxFpBefore = pState.player.maxfp;
    const eatPill = step(pState, { type: 'USE_ITEM', itemId: 'item_med_peiyuan_pill' }, reg);
    expect(eatPill.accepted).toBe(true);
    pState = eatPill.nextState;
    expect(pState.player.maxfp).toBe(maxFpBefore + 80);
    expect(pState.inventory.some((i) => i.itemId === 'item_med_peiyuan_pill')).toBe(false);

    pState = step(pState, { type: 'TELEPORT', targetNodeId: 'chilian_post' }, reg).nextState;
    const closeSelfUsed = talkAndChoose(pState, 'npc_p3_chilian_yishi', 'close_peiyuan_self_used', reg);
    expect(closeSelfUsed.accepted).toBe(true);
    pState = closeSelfUsed.nextState;
    expect(pState.flags['flag_p3_q10_armor_done']).toBe(true);
    expect(pState.rumors.find((r) => r.id === 'rumor_p3_q10_gold_scale')?.status).toBe('resolved');
  });
});
