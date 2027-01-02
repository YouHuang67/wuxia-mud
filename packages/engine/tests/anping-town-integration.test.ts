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
  deserializeSaveEnvelope,
  reconcileStateWithRegistry,
  renderRegionAsciiMapGrid,
  resolvePerceivedNpcRealm,
  selectDialogueTextFrame,
  selectJournalTextList,
  selectNextStepHint,
  selectNpcTextSheet,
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

describe('Real wuxia-world (anping_town 12-node) End-to-End Integration', () => {
  it('boots at anping_home, renders 14-col 12-node map, distinguishes bed vs inn rest, and keeps well folklore-only', () => {
    const reg = loadWorldRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 20261229 },
      reg,
    );

    expect(s.currentNodeId).toBe('anping_home');
    expect(s.homeNodeId).toBe('anping_home');
    expect(selectNextStepHint(s, reg)).toContain('往东经安平镇西街去「安平武馆」找周教头');

    // Render 14-col pure fullwidth ASCII map covering all 12 nodes
    const grid = renderRegionAsciiMapGrid(s, reg.regions[0]!);
    expect(grid.gridRows).toHaveLength(9);
    for (const row of grid.gridRows) {
      expect(row).toHaveLength(14);
    }
    expect(grid.plainText).toContain('【小院】－［西街］－［武馆］');
    expect(grid.plainText).toContain('［药铺］－［集市］－［客栈］');
    expect(grid.plainText).toContain('［书院］－［东街］－［县衙］');
    expect(grid.plainText).toContain('［南郊］');
    expect(grid.plainText).toContain('［北郊］');
    expect(grid.plainText).toContain('［铁铺］');

    // Bed rest at anping_home restores outer HP only (does NOT heal internal injury)
    s.player.maxhp = 70;
    s.player.hp = 40;
    const bedRest = step(s, { type: 'REST_AT_INN', duration: 'nap' }, reg);
    expect(bedRest.accepted).toBe(true);
    expect(bedRest.nextState.player.hp).toBe(70);
    expect(bedRest.nextState.player.maxhp).toBe(70);
    s = bedRest.nextState;

    // Move east to anping_west and inspect 青石老井 -> pure folklore rumor, zero hp/fp/food/water change
    s = step(s, { type: 'MOVE', targetNodeId: 'anping_west' }, reg).nextState;
    const snapBeforeWell = {
      hp: s.player.hp,
      maxhp: s.player.maxhp,
      fp: s.player.fp,
      food: s.player.food,
      water: s.player.water,
    };
    const wellRes = step(s, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_anping_well' }, reg);
    expect(wellRes.accepted).toBe(true);
    expect(wellRes.nextState.rumors.some((r) => r.id === 'rumor_anping_well')).toBe(true);
    expect({
      hp: wellRes.nextState.player.hp,
      maxhp: wellRes.nextState.player.maxhp,
      fp: wellRes.nextState.player.fp,
      food: wellRes.nextState.player.food,
      water: wellRes.nextState.player.water,
    }).toEqual(snapBeforeWell);

    // Move south -> market -> east -> inn, wait cooldown via virtual time, inn rest cures internal injury!
    s = step(wellRes.nextState, { type: 'MOVE', targetNodeId: 'anping_market' }, reg).nextState;
    s = step(s, { type: 'MOVE', targetNodeId: 'anping_inn' }, reg).nextState;
    s.restCooldownUntilSec = 0;
    const innRest = step(s, { type: 'REST_AT_INN', duration: 'nap' }, reg);
    expect(innRest.accepted).toBe(true);
    expect(innRest.nextState.player.maxhp).toBe(innRest.nextState.player.fullHp);
    expect(innRest.nextState.player.hp).toBe(innRest.nextState.player.fullHp);

    // Real-time aging in wuxia-world: 1 real week (604,800s) -> +100 years in O(1)
    const aged = step(
      innRest.nextState,
      { type: 'RESOLVE_IDLE', elapsedSec: 604_800, quiet: false },
      reg,
    );
    expect(aged.accepted).toBe(true);
    expect(aged.nextState.player.age).toBe(114);
  });

  it('completes all 3 barter quests with rumor resolution, one-time guards, shop buy, and 70% pawn protection', () => {
    const reg = loadWorldRegistry();
    let s = createNewGame(
      { name: '沈青禾', gender: 1, innate: { str: 18, agi: 22, int: 22, bon: 18 }, seed: 8888 },
      reg,
    );
    s.player.gold = 500;

    // --- Quest 1: 冰糖葫芦 (客栈) -> 旧老花镜 (书院, unpawnable) -> 细织青绸劲装 (集市张裁缝) ---
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_inn' }, reg).nextState;
    const buyTanghulu = step(
      s,
      { type: 'BUY_ITEM', npcId: 'npc_anping_liu_sanniang', itemId: 'item_tanghulu', count: 1 },
      reg,
    );
    expect(buyTanghulu.accepted).toBe(true);
    expect(buyTanghulu.nextState.player.gold).toBe(485);

    s = step(buyTanghulu.nextState, { type: 'TELEPORT', targetNodeId: 'anping_academy' }, reg).nextState;
    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_gu_xiansheng' }, reg).nextState,
      reg,
    );
    const tradeGlasses = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'trade_tanghulu_glasses' }, reg);
    expect(tradeGlasses.accepted).toBe(true);
    s = step(tradeGlasses.nextState, { type: 'END_DIALOGUE' }, reg).nextState;
    expect(s.inventory.some((e) => e.itemId === 'item_old_glasses')).toBe(true);
    expect(s.inventory.some((e) => e.itemId === 'item_tanghulu')).toBe(false);

    // Anti-softlock guard: item_old_glasses cannot be pawned or dropped!
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_market' }, reg).nextState;
    const pawnSheet = selectNpcTextSheet(s, 'npc_anping_pawn_boss', reg);
    expect(pawnSheet?.shop?.mode).toBe('pawn');
    expect(pawnSheet?.shop?.pawnItems.some((p) => p.itemId === 'item_old_glasses')).toBe(false);
    expect(
      step(s, { type: 'SELL_ITEM', npcId: 'npc_anping_pawn_boss', itemId: 'item_old_glasses', count: 1 }, reg)
        .accepted,
    ).toBe(false);
    expect(step(s, { type: 'DROP_ITEM', itemId: 'item_old_glasses' }, reg).accepted).toBe(false);

    // Deliver glasses to 张裁缝 -> get 细织青绸劲装 & resolve rumor
    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_zhang_tailor' }, reg).nextState,
      reg,
    );
    const robeRes = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'return_glasses' }, reg);
    expect(robeRes.accepted).toBe(true);
    s = step(robeRes.nextState, { type: 'END_DIALOGUE' }, reg).nextState;
    expect(s.inventory.some((e) => e.itemId === 'item_qingchou_robe')).toBe(true);
    expect(s.inventory.some((e) => e.itemId === 'item_old_glasses')).toBe(false);
    expect(selectJournalTextList(s).rumors.some((r) => r.startsWith('【已结】') && r.includes('老花镜'))).toBe(true);

    // Verify Quest 1 cannot be claimed twice
    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_zhang_tailor' }, reg).nextState,
      reg,
    );
    expect(selectDialogueTextFrame(s, reg)?.choices.some((c) => c.choiceId === 'return_glasses')).toBe(false);
    s = step(s, { type: 'END_DIALOGUE' }, reg).nextState;

    // --- Quest 2: 鲜猪肉 (集市孙二) -> 精钢厚背刀 (铁铺铁老汉) ---
    const buyPork = step(
      s,
      { type: 'BUY_ITEM', npcId: 'npc_anping_sun_butcher', itemId: 'item_fresh_pork', count: 1 },
      reg,
    );
    expect(buyPork.accepted).toBe(true);
    s = step(buyPork.nextState, { type: 'TELEPORT', targetNodeId: 'anping_smithy' }, reg).nextState;
    s = step(s, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_smithy_furnace' }, reg).nextState;
    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_tie_laohan' }, reg).nextState,
      reg,
    );
    const bladeRes = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'deliver_fresh_pork' }, reg);
    expect(bladeRes.accepted).toBe(true);
    s = step(bladeRes.nextState, { type: 'END_DIALOGUE' }, reg).nextState;
    expect(s.inventory.some((e) => e.itemId === 'item_steel_blade')).toBe(true);
    expect(selectJournalTextList(s).rumors.some((r) => r.startsWith('【已结】') && r.includes('鲜猪肉'))).toBe(true);

    // --- Quest 3: 青竹钓竿 + random_branch 垂钓青鲤 + 70% 当铺(14两/尾) + 15尾换秋水青锋剑 ---
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_south_pond' }, reg).nextState;
    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_old_angler' }, reg).nextState,
      reg,
    );
    s = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_free_rod' }, reg).nextState;
    s = step(s, { type: 'END_DIALOGUE' }, reg).nextState;
    expect(s.inventory.some((e) => e.itemId === 'item_bamboo_rod')).toBe(true);

    // Run deterministic fishing loop (random_branch + cooldown) until >= 16 qingli collected
    let casts = 0;
    let sawNonFishBranch = false;
    while (casts < 80) {
      const fishCount = s.inventory.find((e) => e.itemId === 'item_qingli')?.quantity ?? 0;
      if (fishCount >= 16) break;
      const beforeFish = fishCount;
      s = advanceDialogueToChoices(
        step(s, { type: 'TALK_NPC', npcId: 'npc_anping_old_angler' }, reg).nextState,
        reg,
      );
      const fishRes = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'go_fishing' }, reg);
      expect(fishRes.accepted).toBe(true);
      s = step(fishRes.nextState, { type: 'END_DIALOGUE' }, reg).nextState;
      const afterFish = s.inventory.find((e) => e.itemId === 'item_qingli')?.quantity ?? 0;
      if (afterFish === beforeFish) sawNonFishBranch = true;
      // Advance virtual time via RESOLVE_IDLE to clear 15s fishing cooldown cleanly
      s = step(s, { type: 'RESOLVE_IDLE', elapsedSec: 30, quiet: true }, reg).nextState;
      casts += 1;
    }
    expect(s.inventory.find((e) => e.itemId === 'item_qingli')?.quantity ?? 0).toBeGreaterThanOrEqual(16);
    expect(sawNonFishBranch).toBe(true);

    // Pawn 1 qingli at 聚宝当铺 -> exact 70% of 20 = 14 gold!
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_market' }, reg).nextState;
    const goldBeforePawn = s.player.gold;
    const pawnFish = step(
      s,
      { type: 'SELL_ITEM', npcId: 'npc_anping_pawn_boss', itemId: 'item_qingli', count: 1 },
      reg,
    );
    expect(pawnFish.accepted).toBe(true);
    expect(pawnFish.nextState.player.gold).toBe(goldBeforePawn + 14);

    // Deliver 15 qingli to 老沈 -> 秋水青锋剑 & resolve rumor
    s = step(pawnFish.nextState, { type: 'TELEPORT', targetNodeId: 'anping_south_pond' }, reg).nextState;
    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_old_angler' }, reg).nextState,
      reg,
    );
    const swordRes = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'trade_qingli_sword' }, reg);
    expect(swordRes.accepted).toBe(true);
    s = step(swordRes.nextState, { type: 'END_DIALOGUE' }, reg).nextState;
    expect(s.inventory.some((e) => e.itemId === 'item_qiushui_sword')).toBe(true);
    expect(selectJournalTextList(s).rumors.some((r) => r.startsWith('【已结】') && r.includes('青鲤'))).toBe(true);
  });

  it('verifies Wang Apo chores (random_branch + cooldown), per-level literacy tuition, and Chen Butou bounties', () => {
    const reg = loadWorldRegistry();
    let s = createNewGame(
      { name: '周小安', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 2026 },
      reg,
    );

    // 1) 王阿婆 chore succeeds, then immediately blocked by cooldown, then succeeds after idle time
    const goldBefore = s.player.gold;
    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_wang_apo' }, reg).nextState,
      reg,
    );
    const chore1 = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'chore_sweep' }, reg);
    expect(chore1.accepted).toBe(true);
    expect(chore1.nextState.player.gold).toBeGreaterThan(goldBefore);
    s = step(chore1.nextState, { type: 'END_DIALOGUE' }, reg).nextState;

    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_wang_apo' }, reg).nextState,
      reg,
    );
    const choreBlocked = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'chore_water' }, reg);
    expect(choreBlocked.accepted).toBe(false);
    expect(choreBlocked.rejectReason).toContain('冷却中');
    s = step(s, { type: 'END_DIALOGUE' }, reg).nextState;

    s = step(s, { type: 'RESOLVE_IDLE', elapsedSec: 120, quiet: true }, reg).nextState;
    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_wang_apo' }, reg).nextState,
      reg,
    );
    expect(step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'chore_water' }, reg).accepted).toBe(true);
    s = step(s, { type: 'END_DIALOGUE' }, reg).nextState;

    // 2) Per-level literacy tuition at 书院顾先生 (5两 per level once, not per tick)
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_academy' }, reg).nextState;
    s.player.gold = 50;
    s.player.potential = 200;
    const learn0 = step(s, { type: 'LEARN_SKILL', npcId: 'npc_anping_gu_xiansheng', skillId: 'skill_literacy' }, reg);
    expect(learn0.accepted).toBe(true);
    expect(learn0.nextState.player.gold).toBe(45); // level 0 charged 5 gold once

    // Level 5 multi-tick: first tick charges 5 gold, second tick at same level charges 0 gold
    const midLit = learn0.nextState;
    midLit.player.skills['skill_literacy'] = { level: 5, progress: 0, tuitionPaidLevel: 4 };
    const t1 = step(midLit, { type: 'LEARN_SKILL', npcId: 'npc_anping_gu_xiansheng', skillId: 'skill_literacy' }, reg);
    expect(t1.accepted).toBe(true);
    expect(t1.nextState.player.gold).toBe(40);
    const t2 = step(t1.nextState, { type: 'LEARN_SKILL', npcId: 'npc_anping_gu_xiansheng', skillId: 'skill_literacy' }, reg);
    expect(t2.accepted).toBe(true);
    if (t2.nextState.player.skills['skill_literacy']?.level === 5) {
      expect(t2.nextState.player.gold).toBe(40);
    }

    // 3) 县衙陈捕头 bounties require npc_defeated & resolve rumor
    s = step(t2.nextState, { type: 'TELEPORT', targetNodeId: 'anping_yamen' }, reg).nextState;
    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_chen_butou' }, reg).nextState,
      reg,
    );
    expect(step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_bounty_ruffian' }, reg).accepted).toBe(false);
    s = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'ask_bounty_info' }, reg).nextState;
    s = step(s, { type: 'END_DIALOGUE' }, reg).nextState;

    // Simulate defeating both北郊 foes and verify bounty payout + rumor resolution
    s.npcOverrides['npc_evil_ruffian'] = { defeatedCount: 1 };
    s.npcOverrides['npc_anping_heifeng_bandit'] = { defeatedCount: 1 };
    const goldPreBounty = s.player.gold;
    const moralsPreBounty = s.player.morals;
    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_chen_butou' }, reg).nextState,
      reg,
    );
    const b1 = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_bounty_ruffian' }, reg);
    expect(b1.accepted).toBe(true);
    s = step(b1.nextState, { type: 'END_DIALOGUE' }, reg).nextState;
    s = advanceDialogueToChoices(
      step(s, { type: 'TALK_NPC', npcId: 'npc_anping_chen_butou' }, reg).nextState,
      reg,
    );
    const b2 = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_bounty_heifeng' }, reg);
    expect(b2.accepted).toBe(true);
    s = step(b2.nextState, { type: 'END_DIALOGUE' }, reg).nextState;

    expect(s.player.gold).toBe(goldPreBounty + 120 + 350);
    expect(s.player.morals).toBe(moralsPreBounty + 4 + 8);
    const rumors = selectJournalTextList(s).rumors;
    expect(rumors.some((r) => r.startsWith('【已结】') && r.includes('疤面恶徒'))).toBe(true);
    expect(rumors.some((r) => r.startsWith('【已结】') && r.includes('黑风悍匪'))).toBe(true);
  });

  it('matches the 4-tier progressive realm fog ladder (#411/#412) from novice through town-cap to post-town', () => {
    const reg = loadWorldRegistry();

    const makeTier = (lv: number, exp: number): GameState => {
      const s = createNewGame(
        { name: `阶${lv}`, gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 77 },
        reg,
      );
      s.player.exp = exp;
      if (lv > 0) {
        s.player.skills['basic_sword'] = { level: lv, progress: 0 };
        s.player.skills['skill_qingfeng_sword'] = { level: lv, progress: 0 };
        s.player.skills['basic_dodge'] = { level: lv, progress: 0 };
        s.player.skills['skill_wuguan_yanhui_step'] = { level: lv, progress: 0 };
        s.player.skills['basic_parry'] = { level: lv, progress: 0 };
        s.player.skills['basic_force'] = { level: lv, progress: 0 };
        s.player.skills['skill_guiyuan_force'] = { level: lv, progress: 0 };
        s.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
        s.player.equippedGear.weapon = 'item_long_sword';
        s.player.equippedSkills.weapon = 'skill_qingfeng_sword';
        s.player.equippedSkills.dodge = 'skill_wuguan_yanhui_step';
        s.player.equippedSkills.parry = 'skill_qingfeng_sword';
        s.player.equippedSkills.force = 'skill_guiyuan_force';
      }
      return s;
    };

    const ruffian = reg.getNpc('npc_evil_ruffian')!;
    const heifeng = reg.getNpc('npc_anping_heifeng_bandit')!;
    const chen = reg.getNpc('npc_anping_chen_butou')!;
    const wu = reg.getNpc('npc_wu_instructor')!;
    const guest = reg.getNpc('npc_anping_mysterious_guest')!;

    // Tier 0 Novice: ruffian clear; heifeng high_gap; wu/chen/guest overwhelming; civilians clear
    const novice = makeTier(0, 0);
    expect(resolvePerceivedNpcRealm(novice.player, ruffian, reg)).toMatchObject({
      known: true,
      displayLabel: '不堪一击',
    });
    expect(resolvePerceivedNpcRealm(novice.player, heifeng, reg)).toMatchObject({
      known: false,
      threatLevel: 'high_gap',
      displayLabel: '看不透深浅',
      perceivedRealmIndex: null,
    });
    expect(resolvePerceivedNpcRealm(novice.player, wu, reg)).toMatchObject({
      known: false,
      threatLevel: 'overwhelming',
      displayLabel: '不可估量',
      perceivedRealmIndex: null,
    });
    expect(resolvePerceivedNpcRealm(novice.player, guest, reg)).toMatchObject({
      known: false,
      threatLevel: 'overwhelming',
      displayLabel: '不可估量',
      perceivedRealmIndex: null,
    });
    for (const civId of [
      'npc_anping_wang_apo',
      'npc_anping_zhang_tailor',
      'npc_anping_pawn_boss',
      'npc_anping_gu_xiansheng',
      'npc_anping_bai_yaoshi',
      'npc_anping_liu_sanniang',
      'npc_anping_tie_laohan',
      'npc_anping_sun_butcher',
    ]) {
      expect(resolvePerceivedNpcRealm(novice.player, reg.getNpc(civId)!, reg).known).toBe(true);
    }

    // Tier 1 Lv15 (r=2): heifeng clears to 勉勉强强; chen & wu show 看不透深浅
    const lv15 = makeTier(15, 500);
    expect(resolvePerceivedNpcRealm(lv15.player, heifeng, reg)).toMatchObject({
      known: true,
      displayLabel: '勉勉强强',
    });
    expect(resolvePerceivedNpcRealm(lv15.player, chen, reg).displayLabel).toBe('看不透深浅');
    expect(resolvePerceivedNpcRealm(lv15.player, wu, reg).displayLabel).toBe('看不透深浅');

    // Tier 2 Lv30 (r=6): chen & wu clear; mysterious guest still hidden
    const lv30 = makeTier(30, 4000);
    expect(resolvePerceivedNpcRealm(lv30.player, chen, reg)).toMatchObject({
      known: true,
      displayLabel: '略知一二',
    });
    expect(resolvePerceivedNpcRealm(lv30.player, wu, reg)).toMatchObject({
      known: true,
      displayLabel: '平平常常',
    });
    expect(resolvePerceivedNpcRealm(lv30.player, guest, reg).known).toBe(false);

    // Tier 3 Town-cap Lv60 (r=12): mysterious guest (r=17) STILL hidden (gap = +5)!
    const lv60 = makeTier(60, 40_000);
    expect(resolvePerceivedNpcRealm(lv60.player, guest, reg)).toMatchObject({
      known: false,
      threatLevel: 'high_gap',
      displayLabel: '看不透深浅',
      perceivedRealmIndex: null,
    });

    // Tier 4 Post-town Lv66 (r=13): mysterious guest finally revealed as 驾轻就熟
    const lv66 = makeTier(66, 65_000);
    expect(resolvePerceivedNpcRealm(lv66.player, guest, reg)).toMatchObject({
      known: true,
      displayLabel: '驾轻就熟',
    });
  });

  it('migrates real v0.1.2 anping-demo saves (mid-dialogue at west, inn, north_road) into wuxia-world with zero errors', () => {
    const demoReg = loadAnpingDemoRegistry();
    const worldReg = loadWorldRegistry();

    const serializeAsV012Envelope = (state: GameState): string => {
      const rawObj = JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
      delete rawObj['cooldowns'];
      const rawPlayer = rawObj['player'] as Record<string, unknown>;
      delete rawPlayer['ageProgressSec'];
      return JSON.stringify({
        schema_version: 1,
        engine_version: '0.1.2',
        content_hash: demoReg.contentHash,
        slot_id: 'slot_v012',
        saved_at: '2026-12-28T12:00:00Z',
        checksum_sha256: sha256Hex(JSON.stringify(rawObj)),
        state: rawObj,
        extensions: {},
      });
    };

    // Case A: v0.1.2 save at anping_west mid-dialogue with npc_wu_instructor (who moved to anping_wuguan in v0.2.0!)
    let demoA = createNewGame(
      { name: '老档剑客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 20261228 },
      demoReg,
    );
    demoA = advanceDialogueToChoices(
      step(demoA, { type: 'TALK_NPC', npcId: 'npc_wu_instructor' }, demoReg).nextState,
      demoReg,
    );
    demoA = step(demoA, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_starter_gear' }, demoReg).nextState;
    expect(demoA.currentNodeId).toBe('anping_west');
    expect(demoA.activeDialogue?.npcId).toBe('npc_wu_instructor');
    expect(demoA.keyCollectibles).toContain('key_wuguan_badge');

    const loadedA = deserializeSaveEnvelope(serializeAsV012Envelope(demoA));
    expect(loadedA.ok).toBe(true);
    if (!loadedA.ok) return;

    const healedA = reconcileStateWithRegistry(loadedA.envelope.state, worldReg);
    expect(healedA.currentNodeId).toBe('anping_west');
    // Crucial self-healing: 周教头 moved from anping_west -> anping_wuguan, so stale activeDialogue MUST clear!
    expect(healedA.activeDialogue).toBeNull();
    expect(healedA.keyCollectibles).toContain('key_wuguan_badge');
    expect(healedA.inventory.some((e) => e.itemId === 'item_long_sword')).toBe(true);
    expect(healedA.flags['flag_got_wuguan_starter']).toBe(true);
    expect(step(healedA, { type: 'LOOK' }, worldReg).accepted).toBe(true);

    // Walk east to anping_wuguan and continue talking to 周教头 seamlessly (no double starter claim!)
    const movedToWuguan = step(healedA, { type: 'MOVE', targetNodeId: 'anping_wuguan' }, worldReg);
    expect(movedToWuguan.accepted).toBe(true);
    const talkedAgain = advanceDialogueToChoices(
      step(movedToWuguan.nextState, { type: 'TALK_NPC', npcId: 'npc_wu_instructor' }, worldReg).nextState,
      worldReg,
    );
    expect(selectDialogueTextFrame(talkedAgain, worldReg)?.choices.some((c) => c.choiceId === 'claim_starter_gear')).toBe(false);

    // Case B: v0.1.2 save at anping_inn with stale inspectedOnceIds ('open_inn_wooden_chest')
    let demoB = createNewGame(
      { name: '老档客栈客', gender: 1, innate: { str: 18, agi: 22, int: 20, bon: 20 }, seed: 20261229 },
      demoReg,
    );
    demoB = step(demoB, { type: 'MOVE', targetNodeId: 'anping_inn' }, demoReg).nextState;
    demoB = step(demoB, { type: 'INSPECT_SCENE_OBJECT', actionId: 'open_inn_wooden_chest' }, demoReg).nextState;
    const loadedB = deserializeSaveEnvelope(serializeAsV012Envelope(demoB));
    expect(loadedB.ok).toBe(true);
    if (!loadedB.ok) return;
    const healedB = reconcileStateWithRegistry(loadedB.envelope.state, worldReg);
    expect(healedB.currentNodeId).toBe('anping_inn');
    expect(healedB.inspectedOnceIds).not.toContain('open_inn_wooden_chest');
    healedB.player.hp = 60;
    expect(step(healedB, { type: 'REST_AT_INN', duration: 'nap' }, worldReg).accepted).toBe(true);

    // Case C: v0.1.2 save at anping_north_road mid-combat with npc_evil_ruffian
    let demoC = createNewGame(
      { name: '老档北郊客', gender: 0, innate: { str: 22, agi: 20, int: 18, bon: 20 }, seed: 20261230 },
      demoReg,
    );
    demoC = step(demoC, { type: 'MOVE', targetNodeId: 'anping_north_road' }, demoReg).nextState;
    demoC = step(demoC, { type: 'START_COMBAT', npcId: 'npc_evil_ruffian', mode: 'spar' }, demoReg).nextState;
    const loadedC = deserializeSaveEnvelope(serializeAsV012Envelope(demoC));
    expect(loadedC.ok).toBe(true);
    if (!loadedC.ok) return;
    const healedC = reconcileStateWithRegistry(loadedC.envelope.state, worldReg);
    expect(healedC.currentNodeId).toBe('anping_north_road');
    expect(healedC.activeCombat?.enemyId).toBe('npc_evil_ruffian');
    expect(step(healedC, { type: 'COMBAT_FLEE' }, worldReg).accepted).toBe(true);
  });

  it('closes Wave 2 CR regressions: badge/out-of-order rumor resolution ([V020-W2-D1-01]), continuous in-dialogue fishing ([W2-E1-01]), and bandit duel confirmSpec ([W2-E1-02])', () => {
    const reg = loadWorldRegistry();

    // 1) [V020-W2-D1-01] show_badge_secret resolves rumor_wuguan_badge so selectNextStepHint never stays stuck on it
    let s1 = createNewGame(
      { name: '闭环剑客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 202601 },
      reg,
    );
    s1 = step(s1, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
    s1 = advanceDialogueToChoices(
      step(s1, { type: 'TALK_NPC', npcId: 'npc_wu_instructor' }, reg).nextState,
      reg,
    );
    s1 = step(s1, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_starter_gear' }, reg).nextState;
    expect(s1.rumors.find((r) => r.id === 'rumor_wuguan_badge')?.status).toBe('active');
    s1 = advanceDialogueToChoices(s1, reg);
    s1 = step(s1, { type: 'CHOOSE_DIALOGUE', choiceId: 'back_to_start' }, reg).nextState;
    s1 = advanceDialogueToChoices(s1, reg);
    const badgeSecret = step(s1, { type: 'CHOOSE_DIALOGUE', choiceId: 'show_badge_secret' }, reg);
    expect(badgeSecret.accepted).toBe(true);
    s1 = step(badgeSecret.nextState, { type: 'END_DIALOGUE' }, reg).nextState;
    expect(s1.rumors.find((r) => r.id === 'rumor_wuguan_badge')?.status).toBe('resolved');
    // Move to non-safe zone with zero potential so selectNextStepHint falls through to unresolved rumors
    s1.player.potential = 0;
    s1 = step(s1, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, reg).nextState;
    expect(selectNextStepHint(s1, reg) ?? '').not.toContain('归元吐纳');

    // 2) [V020-W2-D1-01] Out-of-order Quest 2 (pork before furnace) & Bounties (bounty before notice) never resurrect ghost active rumors
    let s2 = createNewGame(
      { name: '乱序侠客', gender: 1, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 202602 },
      reg,
    );
    s2.inventory.push({ itemId: 'item_fresh_pork', quantity: 1 });
    s2 = step(s2, { type: 'TELEPORT', targetNodeId: 'anping_smithy' }, reg).nextState;
    s2 = advanceDialogueToChoices(
      step(s2, { type: 'TALK_NPC', npcId: 'npc_anping_tie_laohan' }, reg).nextState,
      reg,
    );
    s2 = step(s2, { type: 'CHOOSE_DIALOGUE', choiceId: 'deliver_fresh_pork' }, reg).nextState;
    s2 = step(s2, { type: 'END_DIALOGUE' }, reg).nextState;
    expect(s2.rumors.find((r) => r.id === 'rumor_anping_q2_pork')?.status).toBe('resolved');
    // Inspect furnace AFTER finishing quest -> rumor MUST remain resolved!
    s2 = step(s2, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_smithy_furnace' }, reg).nextState;
    expect(s2.rumors.find((r) => r.id === 'rumor_anping_q2_pork')?.status).toBe('resolved');

    // Out-of-order Yamen bounties before inspecting east street notice
    s2.npcOverrides['npc_evil_ruffian'] = { defeatedCount: 1 };
    s2.npcOverrides['npc_anping_heifeng_bandit'] = { defeatedCount: 1 };
    s2 = step(s2, { type: 'TELEPORT', targetNodeId: 'anping_yamen' }, reg).nextState;
    s2 = advanceDialogueToChoices(
      step(s2, { type: 'TALK_NPC', npcId: 'npc_anping_chen_butou' }, reg).nextState,
      reg,
    );
    s2 = step(s2, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_bounty_ruffian' }, reg).nextState;
    s2 = step(s2, { type: 'END_DIALOGUE' }, reg).nextState;
    s2 = advanceDialogueToChoices(
      step(s2, { type: 'TALK_NPC', npcId: 'npc_anping_chen_butou' }, reg).nextState,
      reg,
    );
    s2 = step(s2, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_bounty_heifeng' }, reg).nextState;
    s2 = step(s2, { type: 'END_DIALOGUE' }, reg).nextState;
    s2 = step(s2, { type: 'TELEPORT', targetNodeId: 'anping_east' }, reg).nextState;
    s2 = step(s2, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_east_notice' }, reg).nextState;
    expect(s2.rumors.find((r) => r.id === 'rumor_anping_bounty_ruffian')?.status).toBe('resolved');
    expect(s2.rumors.find((r) => r.id === 'rumor_anping_bounty_heifeng')?.status).toBe('resolved');

    // 3) [W2-E1-01] Continuous in-dialogue fishing loop works seamlessly under BOTH fast & classic pace WITHOUT END_DIALOGUE/RESOLVE_IDLE
    for (const paceMode of ['fast', 'classic'] as const) {
      let sf = createNewGame(
        { name: `钓客_${paceMode}`, gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 202603, paceMode },
        reg,
      );
      sf = step(sf, { type: 'TELEPORT', targetNodeId: 'anping_south_pond' }, reg).nextState;
      sf = advanceDialogueToChoices(
        step(sf, { type: 'TALK_NPC', npcId: 'npc_anping_old_angler' }, reg).nextState,
        reg,
      );
      sf = step(sf, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_free_rod' }, reg).nextState;
      sf = advanceDialogueToChoices(sf, reg);
      sf = step(sf, { type: 'CHOOSE_DIALOGUE', choiceId: 'back_from_rod' }, reg).nextState;

      // Cast 3 consecutive times strictly inside the dialogue loop (go_fishing -> back_from_fish -> go_fishing)
      const ageBefore = sf.player.age;
      for (let i = 0; i < 3; i += 1) {
        sf = advanceDialogueToChoices(sf, reg);
        const cast = step(sf, { type: 'CHOOSE_DIALOGUE', choiceId: 'go_fishing' }, reg);
        expect(cast.accepted).toBe(true);
        sf = advanceDialogueToChoices(cast.nextState, reg);
        const restLoop = step(sf, { type: 'CHOOSE_DIALOGUE', choiceId: 'back_from_fish' }, reg);
        expect(restLoop.accepted).toBe(true);
        sf = restLoop.nextState;
      }
      expect(sf.player.age).toBe(ageBefore); // advance_time never ages!

      // Bypassing back_from_fish by closing dialogue immediately STILL enforces cd_anping_fishing!
      sf = advanceDialogueToChoices(sf, reg);
      const castExit = step(sf, { type: 'CHOOSE_DIALOGUE', choiceId: 'go_fishing' }, reg);
      expect(castExit.accepted).toBe(true);
      sf = step(castExit.nextState, { type: 'END_DIALOGUE' }, reg).nextState;
      sf = advanceDialogueToChoices(
        step(sf, { type: 'TALK_NPC', npcId: 'npc_anping_old_angler' }, reg).nextState,
        reg,
      );
      const blockedCast = step(sf, { type: 'CHOOSE_DIALOGUE', choiceId: 'go_fishing' }, reg);
      expect(blockedCast.accepted).toBe(false);
      expect(blockedCast.rejectReason).toContain('冷却中');
    }

    // 4) [W2-E1-02] Heifeng Bandit dialogue duel requires confirmSpec; spar & ruffian stay zero-popup
    let sb = createNewGame(
      { name: '试锋新手', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 202604 },
      reg,
    );
    sb = step(sb, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, reg).nextState;
    sb = advanceDialogueToChoices(
      step(sb, { type: 'TALK_NPC', npcId: 'npc_anping_heifeng_bandit' }, reg).nextState,
      reg,
    );
    const heifengVm = selectDialogueTextFrame(sb, reg);
    const heifengDuel = heifengVm?.choices.find((c) => c.choiceId === 'fight_heifeng_duel');
    const heifengSpar = heifengVm?.choices.find((c) => c.choiceId === 'fight_heifeng_spar');
    expect(heifengDuel?.confirmSpec?.confirmLabel).toBe('仍要决斗');
    expect(heifengDuel?.confirmSpec?.cancelLabel).toBe('暂且作罢');
    expect(heifengDuel?.confirmSpec?.cooldownMs).toBe(400);
    expect(heifengSpar?.confirmSpec).toBeUndefined();

    sb = step(sb, { type: 'END_DIALOGUE' }, reg).nextState;
    sb = advanceDialogueToChoices(
      step(sb, { type: 'TALK_NPC', npcId: 'npc_evil_ruffian' }, reg).nextState,
      reg,
    );
    const ruffianVm = selectDialogueTextFrame(sb, reg);
    expect(ruffianVm?.choices.find((c) => c.choiceId === 'fight_duel')?.confirmSpec).toBeUndefined();
  });
});
