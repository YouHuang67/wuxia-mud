import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentRegistry,
} from '@wuxia/content-schema';
import {
  BOUNTY_GOLD_CAP,
  BOUNTY_STREAK_VAR_KEY,
  CUSTOM_WEAPON_ITEM_ID,
  FLY_MIN_SAVED_STEPS,
  FORGE_PREFIXES,
  abandonBountyInPlace,
  acceptBountyInPlace,
  buildBountyTargetNpc,
  claimBountyInPlace,
  computeCombatGrowthSettlement,
  computeEndingEpitaph,
  computeIdleRates,
  createNewGame,
  deserializeSaveEnvelope,
  forgeCustomWeaponInPlace,
  getInjuryText,
  giveItemInPlace,
  planTravelRoute,
  resolveCombatInhaleInPlace,
  resolveCombatNpc,
  resolveCombatSpecialInPlace,
  resolveCombatUseItemInPlace,
  resolveEndingTitleAndSummary,
  resolvePerceivedNpcRealm,
  selectCharacterTextSheet,
  selectDialogueTextFrame,
  selectMapGuidance,
  selectNpcTextSheet,
  selectQuickLandmarks,
  selectSkillsTextList,
  serializeSaveEnvelope,
  startCombatInPlace,
  step,
  stringToUtf8Bytes,
  syncPlayerDerivedCaps,
  utf8BytesToString,
  type ActiveBountyState,
  type GameState,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(__dirname, '../../content-schema/dist/wuxia-world.bundle.json');
const DEMO_BUNDLE_PATH = path.resolve(__dirname, '../../content-schema/dist/anping-demo.bundle.json');

let cachedWorld: ContentRegistry | null = null;
function loadWorld(): ContentRegistry {
  if (!cachedWorld) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as unknown;
    cachedWorld = createContentRegistry(assertValidContentBundle(raw, { strictPureWuxiaGates: true }));
  }
  return cachedWorld;
}

function loadDemo(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(DEMO_BUNDLE_PATH, 'utf8')) as unknown;
  return createContentRegistry(assertValidContentBundle(raw));
}

function makeHero(reg: ContentRegistry, seed = 11601, exp = 200_000, lv = 115): GameState {
  const s = createNewGame(
    { name: '测试侠客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed },
    reg,
  );
  s.player.exp = exp;
  s.player.gold = 50_000;
  s.player.morals = 180;
  s.player.skills['basic_unarmed'] = { level: lv, progress: 0 };
  s.player.skills['basic_sword'] = { level: lv, progress: 0 };
  s.player.skills['basic_dodge'] = { level: lv, progress: 0 };
  s.player.skills['basic_parry'] = { level: lv, progress: 0 };
  s.player.skills['basic_force'] = { level: lv, progress: 0 };
  s.player.skills['skill_xuanzhen_liangyi_sword'] = { level: lv, progress: 0 };
  s.player.skills['skill_xuanzhen_liangyi_fist'] = { level: lv, progress: 0 };
  s.player.skills['skill_xuanzhen_tayun_step'] = { level: lv, progress: 0 };
  s.player.skills['skill_xuanzhen_liangyi_force'] = { level: lv, progress: 0 };
  s.player.equippedSkills = {
    unarmed: 'skill_xuanzhen_liangyi_fist',
    weapon: 'skill_xuanzhen_liangyi_sword',
    dodge: 'skill_xuanzhen_tayun_step',
    force: 'skill_xuanzhen_liangyi_force',
    parry: 'skill_xuanzhen_liangyi_sword',
    magic: null,
  };
  giveItemInPlace(s, 'item_weapon_liangyi_sword', 1, reg);
  s.player.equippedGear.weapon = 'item_weapon_liangyi_sword';
  s.player.maxfp = 2000;
  s.player.fp = 2000;
  s.player.fpPlus = 40;
  syncPlayerDerivedCaps(s, reg);
  s.player.hp = s.player.fullHp;
  s.player.maxhp = s.player.fullHp;
  return s;
}

describe('v1.1.6 Wave 1: Step 0 slimming, 24-archetype bounty, 4-tier escort, BFS navigation & 12 posture tags', () => {
  it('1) Step 0: hash.ts preserves UTF-8 BOM & throws on invalid bytes; world_copy & FORGE_PREFIXES lastIdx=49 stay exact', () => {
    const bomStr = '\uFEFF江湖夜雨十年灯_abc_123';
    const bytes = stringToUtf8Bytes(bomStr);
    expect(bytes[0]).toBe(0xef);
    expect(bytes[1]).toBe(0xbb);
    expect(bytes[2]).toBe(0xbf);
    expect(utf8BytesToString(bytes)).toBe(bomStr);
    expect(() => utf8BytesToString(new Uint8Array([0xff]))).toThrow();
    expect(() => utf8BytesToString(new Uint8Array([0xe4, 0xb8]))).toThrow();

    expect(FORGE_PREFIXES).toEqual(['青锋']);

    const world = loadWorld();
    const demo = loadDemo();
    expect(world.bundle.world_copy?.fp).toHaveLength(50);
    expect(demo.bundle.world_copy).toBeUndefined();

    // Forging on wuxia-world resolves world_copy.fp[prefixIndex] with lastIdx=49
    const s = makeHero(world, 11610, 500_000, 150);
    s.currentNodeId = 'jianlu_furnace';
    s.flags['flag_p3_jianlu_trial_done'] = true;
    const fRes = forgeCustomWeaponInPlace(s, 'npc_p3_jianlu_feng_bailian', 'sword', '寒星', world, syncPlayerDerivedCaps);
    expect(fRes.accepted).toBe(true);
    const cw = s.player.customWeapon!;
    expect(cw.id).toBe(CUSTOM_WEAPON_ITEM_ID);
    expect(cw.prefixIndex).toBeGreaterThanOrEqual(0);
    expect(cw.prefixIndex).toBeLessThanOrEqual(49);
    expect(cw.prefixName).toBe(world.bundle.world_copy!.fp[cw.prefixIndex]);
    expect(cw.atk).toBe(55 + Math.round((cw.prefixIndex / 49) * 90));

    // Ending copy works on both wuxia-world (exact world_copy) and demo (fallback)
    const epWorld = computeEndingEpitaph(s, world);
    expect(world.bundle.world_copy!.ed).toContain(epWorld.epitaphDesc);
    const endWorld = resolveEndingTitleAndSummary('ending_righteous', undefined, world);
    expect(endWorld.summary).toBe(world.bundle.world_copy!.es[0]);
    const endDemo = resolveEndingTitleAndSummary('ending_righteous', undefined, demo);
    expect(endDemo.title).toBe('正道沧桑·侠名千秋');
    expect(endDemo.summary.length).toBeGreaterThan(0);

    // getInjuryText export works cleanly
    expect(getInjuryText(100, 100, world)).toBeTruthy();
    expect(getInjuryText(1, 100, world)).toBeTruthy();
  });

  it('2) Pillar 1a: 24 bounty archetypes, exact 2/3 identity across 1..382, mandatory unarmed, 4-tier weapons, min_tier=3 & master AI', () => {
    const world = loadWorld();
    const pool = world.bundle.bounty_pool!;
    expect(pool.archetypes).toHaveLength(24);
    expect(pool.archetypes.find((a) => a.id === 'r_liuxia')?.min_tier).toBe(3);
    expect(pool.archetypes.find((a) => a.id === 'e_liuxia')?.min_tier).toBe(3);

    // Exact mathematical identity across every integer 1..382
    for (let eff = 1; eff <= 382; eff += 1) {
      const sp = Math.min(255, Math.max(1, Math.ceil((eff * 2) / 3)));
      const b = Math.min(255, Math.max(1, (eff - sp) * 2));
      expect(Math.floor(b / 2) + sp).toBe(eff);
    }

    // Build every single one of the 24 archetypes at each tier
    const tierSamples: Array<[tier: 1 | 2 | 3 | 4, eff: number]> = [
      [1, 30],
      [2, 75],
      [3, 140],
      [4, 240],
    ];
    for (const arch of pool.archetypes) {
      for (const [tier, eff] of tierSamples) {
        if (tier < arch.min_tier) continue;
        const stub: ActiveBountyState = {
          id: `bty_${arch.id}_${tier}`,
          track: arch.track,
          issuerNpcId: arch.track === 'righteous' ? 'npc_anping_chen_butou' : 'npc_p2_yan_jiuzhen',
          targetNodeId: 'anping_north_road',
          targetNodeName: '北郊林道',
          targetName: arch.name,
          targetTitle: arch.title,
          enemyId: `bounty_target_${arch.id}_${tier}`,
          scaledExp: tier * 100_000,
          scaledHp: tier * 500,
          scaledAtk: 20,
          scaledPdef: 140,
          scaledStr: 30,
          scaledAgi: 30,
          scaledInt: 30,
          scaledBon: 30,
          scaledEffLv: eff,
          rewardGold: 1000,
          rewardExp: 1000,
          rewardPot: 1000,
          moralsDelta: arch.track === 'righteous' ? 2 : -2,
          status: 'active',
          archId: arch.id,
          streakRank: 1,
        };
        const npc = buildBountyTargetNpc(stub, world);
        expect(npc.can_spar).toBe(false);
        expect(npc.ai_profile).toBe(tier >= 2 ? 'master' : 'basic');
        expect(npc.combat_stats.fp).toBe(eff * 8);
        expect(npc.combat_stats.maxfp).toBe(eff * 8);
        expect(npc.combat_stats.fp_plus).toBeLessThanOrEqual(50);
        expect(npc.combat_stats.pdef).toBeLessThanOrEqual(115);

        // Mandatory unarmed slot populated with exact identity
        const unarmedId = npc.combat_stats.equipped_skills.unarmed!;
        expect(unarmedId).toBe(arch.unarmed_skill);
        expect(
          Math.floor((npc.combat_stats.skill_levels['basic_unarmed'] ?? 0) / 2) +
            (npc.combat_stats.skill_levels[unarmedId] ?? 0),
        ).toBe(eff);

        if (arch.weapon_type !== null) {
          const expectedWpnId = pool.weapons[arch.weapon_type][tier - 1]!;
          expect(npc.combat_stats.equipped_weapon_id).toBe(expectedWpnId);
          expect(npc.combat_stats.equipped_skills.weapon).toBe(arch.atk_skill);
          const wAtk = world.getItem(expectedWpnId)?.equip_stats?.atk ?? 0;
          expect(npc.combat_stats.atk).toBeGreaterThanOrEqual(wAtk + 6);
        } else {
          expect(npc.combat_stats.equipped_weapon_id).toBeNull();
        }
      }
    }

    // Tier 2/3 bounty opponent with master AI actually triggers sect active moves in combat
    let sawEnemySpecial = false;
    for (let seed = 0; seed < 12 && !sawEnemySpecial; seed += 1) {
      const s = makeHero(world, 11620 + seed, 450_000, 150);
      s.currentNodeId = 'anping_yamen';
      acceptBountyInPlace(s, 'npc_anping_chen_butou', world);
      const b = s.activeBounty!;
      s.currentNodeId = b.targetNodeId;
      const startRes = startCombatInPlace(s, b.enemyId, 'duel', world);
      expect(startRes.accepted).toBe(true);
      for (let r = 0; r < 14 && s.activeCombat; r += 1) {
        const atkRes = step(s, { type: 'COMBAT_ATTACK' }, world);
        if (atkRes.events.some((e) => e.type === 'COMBAT_TURN' && e.actor === 'enemy' && e.outcome === 'special')) {
          sawEnemySpecial = true;
          break;
        }
      }
    }
    expect(sawEnemySpecial).toBe(true);
  });

  it('3) Pillar 1b: 7-outdoor fast pool, anti-repeat, 5-ring streak, symmetric righteous/evil +15%, 25k cap, duelConfirm exemption & idle gold', () => {
    const world = loadWorld();
    const s = makeHero(world, 11630, 1_500_000, 220);
    // Visit all 44 nodes including deep caves & guixu_altar
    s.visitedNodeIds = world.nodes.map((n) => n.id);
    s.currentNodeId = 'anping_yamen';

    const forbiddenNodes = new Set([
      'hanya_ridge',
      'chiyan_fort',
      'duanhun_ravine',
      'tieji_slope',
      'shuanglang_cove',
      'heifeng_stronghold',
      'guixu_altar',
    ]);
    let prevNode: string | null = null;
    let prevArch: string | null = null;
    for (let i = 0; i < 12; i += 1) {
      const acc = acceptBountyInPlace(s, 'npc_anping_chen_butou', world);
      expect(acc.accepted).toBe(true);
      const b = s.activeBounty!;
      expect(forbiddenNodes.has(b.targetNodeId)).toBe(false);
      expect(world.getNode(b.targetNodeId)?.outdoor).toBe(true);
      if (prevNode) expect(b.targetNodeId).not.toBe(prevNode);
      if (prevArch) expect(b.archId).not.toBe(prevArch);
      prevNode = b.targetNodeId;
      prevArch = b.archId ?? null;
      expect(b.rewardGold).toBeLessThanOrEqual(BOUNTY_GOLD_CAP);
      expect(b.streakRank).toBe((i % 5) + 1);

      // Bounty target exempt from duelConfirmSpec even if player is weak
      const weakView = makeHero(world, 11631, 100, 5);
      weakView.activeBounty = structuredClone(b);
      const sheet = selectNpcTextSheet(weakView, b.enemyId, world);
      const duelAct = sheet?.actions.find((a) => a.command.type === 'START_COMBAT' && a.command.mode === 'duel');
      expect(duelAct?.confirmSpec).toBeUndefined();

      // Complete & claim -> advances streak 0->1->2->3->4->0
      b.status = 'completed';
      const cl = claimBountyInPlace(s, 'npc_anping_chen_butou', world);
      expect(cl.accepted).toBe(true);
      expect(s.vars[BOUNTY_STREAK_VAR_KEY]).toBe((i + 1) % 5);
    }

    // Abandon resets streak to 0
    s.vars[BOUNTY_STREAK_VAR_KEY] = 3;
    expect(acceptBountyInPlace(s, 'npc_anping_chen_butou', world).accepted).toBe(true);
    expect(s.activeBounty!.streakRank).toBe(4);
    expect(abandonBountyInPlace(s).accepted).toBe(true);
    expect(s.vars[BOUNTY_STREAK_VAR_KEY]).toBe(0);

    // Symmetric evil +15% morals bonus & character sheet hint
    const sEvilBonus = makeHero(world, 11640, 100_000, 80);
    sEvilBonus.currentNodeId = 'central_crossroads';
    sEvilBonus.player.morals = 96;
    const sEvilBase = structuredClone(sEvilBonus);
    sEvilBase.player.morals = 110;
    acceptBountyInPlace(sEvilBonus, 'npc_p2_yan_jiuzhen', world);
    acceptBountyInPlace(sEvilBase, 'npc_p2_yan_jiuzhen', world);
    expect(sEvilBonus.activeBounty!.rewardGold).toBeGreaterThan(sEvilBase.activeBounty!.rewardGold);
    expect(selectCharacterTextSheet(sEvilBonus, world).moralsHint).toBe('魔道恶名，暗榜悬赏赏银 +15%');
    expect(selectCharacterTextSheet(sEvilBase, world).moralsHint).toBe('可接暗榜悬赏');

    // Idle gold quadratic curve: r=0 stays 36, high realm grows smoothly
    const newbie = createNewGame({ name: '新人', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 1 }, world);
    expect(computeIdleRates(newbie, world).goldPerHour).toBe(36);
    const highRates = computeIdleRates(s, world);
    expect(highRates.goldPerHour).toBeGreaterThan(36 * (1 + 0.3 * highRates.realmIndex));
  });

  it('4) Pillar 1c: Shen Shaoyou mode=both pawn + 4-tier escort bounds, 0.4x growth & hostile !is_boss defeat text', () => {
    const world = loadWorld();
    const shen = world.getNpc('npc_p2_shen_shaoyou')!;
    expect(shen.shop?.mode).toBe('both');

    // Verify pawnable loot items at Shen Shaoyou (70% resale)
    const s = makeHero(world, 11650, 100_000, 80);
    s.currentNodeId = 'central_crossroads';
    giveItemInPlace(s, 'item_misc_stolen_ingot', 1, world);
    giveItemInPlace(s, 'item_misc_tribute_jade', 1, world);
    const shenSheet = selectNpcTextSheet(s, shen.id, world)!;
    expect(shenSheet.shop?.canPawnSell).toBe(true);
    expect(shenSheet.shop?.pawnItems.find((i) => i.itemId === 'item_misc_stolen_ingot')?.unitSellPrice).toBe(1050);
    expect(shenSheet.shop?.pawnItems.find((i) => i.itemId === 'item_misc_tribute_jade')?.unitSellPrice).toBe(2800);

    // Check 4-tier escort choice visibility bounds
    const visibleEscortsAtExp = (exp: number): string[] => {
      const st = makeHero(world, 11651, exp, 80);
      st.currentNodeId = 'central_crossroads';
      let talked = step(st, { type: 'TALK_NPC', npcId: shen.id }, world).nextState;
      for (let i = 0; i < 5 && selectDialogueTextFrame(talked, world)?.hasMoreLines; i += 1) {
        talked = step(talked, { type: 'ADVANCE_DIALOGUE' }, world).nextState;
      }
      const view = selectDialogueTextFrame(talked, world)!;
      return view.choices.map((c) => c.choiceId).filter((id) => id.startsWith('p3_escort_tier_'));
    };
    expect(visibleEscortsAtExp(1_000)).toEqual([]);
    expect(visibleEscortsAtExp(10_000)).toEqual(['p3_escort_tier_1']);
    expect(visibleEscortsAtExp(100_000)).toEqual(['p3_escort_tier_1', 'p3_escort_tier_2']);
    expect(visibleEscortsAtExp(300_000)).toEqual(['p3_escort_tier_2', 'p3_escort_tier_3']);
    expect(visibleEscortsAtExp(1_100_000)).toEqual(['p3_escort_tier_3', 'p3_escort_tier_4']);
    expect(visibleEscortsAtExp(1_500_000)).toEqual(['p3_escort_tier_4']);

    // can_spar=false NPC high-gap duelWarning NEVER mentions 切磋试探
    const bandit4 = world.getNpc('npc_p3_escort_bandit_4')!;
    const weakPlayer = createNewGame({ name: '弱侠', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 2 }, world).player;
    const perceivedBandit = resolvePerceivedNpcRealm(weakPlayer, bandit4, world);
    expect(perceivedBandit.duelWarning).toBeTruthy();
    expect(perceivedBandit.duelWarning).not.toContain('切磋试探');

    // Escort bandit shares 0.4x growth scaling with bounties
    const bandit1 = world.getNpc('npc_p3_escort_bandit_1')!;
    const peerHero = makeHero(world, 11652, 12_000, 45);
    const track = {
      playerActions: 6,
      roundsFought: 6,
      directHitsLanded: 6,
      piercedHits: 6,
      directDamageDealt: 500,
      internalInjuryDealt: 0,
      usedSkills: { skill_xuanzhen_liangyi_sword: 6 },
    };
    const escortGrowth = computeCombatGrowthSettlement(peerHero, bandit1, 'duel', 'duel_win', track, 420, world);
    const clonedRegular = { ...bandit1, id: 'npc_regular_clone_test' };
    const regularGrowth = computeCombatGrowthSettlement(peerHero, clonedRegular, 'duel', 'duel_win', track, 420, world);
    expect(escortGrowth.expGain).toBeLessThan(regularGrowth.expGain * 0.5);

    // Defeating escort bandit (hostile && !is_boss) prints 击溃...气尽溃逃, while Guixu boss (is_boss: true) preserves 抱拳退走
    const strong = makeHero(world, 11653, 1_500_000, 240);
    strong.currentNodeId = 'central_crossroads';
    startCombatInPlace(strong, 'npc_p3_escort_bandit_1', 'duel', world);
    strong.activeCombat!.enemyHp = 1;
    let banditDefeatMsg = '';
    for (let i = 0; i < 10 && strong.activeCombat; i += 1) {
      const r = step(strong, { type: 'COMBAT_ATTACK' }, world);
      banditDefeatMsg += r.textBlocks.flatMap((b) => b.spans.map((sp) => sp.text)).join('');
      if (!r.nextState.activeCombat) break;
    }
    expect(banditDefeatMsg).toContain('击溃了【拦路山魁】，对方气尽溃逃');

    const bossTest = makeHero(world, 11654, 1_500_000, 240);
    bossTest.currentNodeId = 'guixu_altar';
    startCombatInPlace(bossTest, 'npc_p3_guixu_shadow', 'duel', world);
    bossTest.activeCombat!.enemyHp = 1;
    let bossDefeatMsg = '';
    for (let i = 0; i < 10 && bossTest.activeCombat; i += 1) {
      const r = step(bossTest, { type: 'COMBAT_ATTACK' }, world);
      bossDefeatMsg += r.textBlocks.flatMap((b) => b.spans.map((sp) => sp.text)).join('');
      if (!r.nextState.activeCombat) break;
    }
    expect(bossDefeatMsg).toContain('击败了【黑衣剑尊】，对方抱拳退走');
  });

  it('5) Pillar 2: planTravelRoute (walk/fly/indoor-step-out/unreachable), selectMapGuidance priority, all 29 rumor_guides, landmarks & teacherHint.nodeId', () => {
    const world = loadWorld();
    const s = makeHero(world, 11660, 500_000, 150);
    s.visitedNodeIds = world.nodes.map((n) => n.id);

    // Arrived
    s.currentNodeId = 'anping_yamen';
    expect(planTravelRoute(s, 'anping_yamen', world)?.mode).toBe('arrived');

    // Direct fly with FLY_MIN_SAVED_STEPS=2: anping_north_road -> anping_yamen is 3 walk steps, fly saves 2 -> 速行即达
    s.currentNodeId = 'anping_north_road';
    const flyToYamen = planTravelRoute(s, 'anping_yamen', world)!;
    expect(FLY_MIN_SAVED_STEPS).toBe(2);
    expect(flyToYamen.mode).toBe('fly');
    expect(flyToYamen.fly?.anchorId).toBe('anchor_anping_yamen');
    expect(flyToYamen.stepSummary).toBe('速行即达');

    // 1-step neighbor prefers walk over fly
    s.currentNodeId = 'anping_east';
    const walkToYamen = planTravelRoute(s, 'anping_yamen', world)!;
    expect(walkToYamen.mode).toBe('walk');
    expect(walkToYamen.firstDir).toBe('east');
    expect(walkToYamen.stepSummary).toBe('往东1步');

    // Indoor non-safe node (guixu_altar) -> step out first before flying to distant anping_yamen
    s.currentNodeId = 'guixu_altar';
    const indoorOut = planTravelRoute(s, 'anping_yamen', world)!;
    expect(indoorOut.mode).toBe('walk');
    expect(indoorOut.fly).toBeNull();
    expect(indoorOut.firstDir).toBe('out');
    expect(indoorOut.stepSummary).toContain('出门可飞');

    // Locked unreachable node (heifeng_stronghold without maps)
    const fresh = createNewGame({ name: '初入', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 5 }, world);
    const unreach = planTravelRoute(fresh, 'heifeng_stronghold', world)!;
    expect(unreach.mode).toBe('unreachable');
    expect(unreach.stepSummary).toBe('暂未通路，需先寻前置信物');

    // Empty guidance -> null active
    expect(selectMapGuidance(fresh, world)).toEqual({ targets: [], active: null });

    // Priority P0 pinned > P1 activeBounty > P2 latest rumor
    s.currentNodeId = 'anping_yamen';
    acceptBountyInPlace(s, 'npc_anping_chen_butou', world);
    s.rumors.push({ id: 'rumor_wuguan_badge', text: '武馆内功', status: 'active' });
    const gAll = selectMapGuidance(s, world, {
      pinned: { id: 'pin:inn', title: '悦来客栈', nodeId: 'anping_inn', npcId: 'npc_anping_liu_sanniang' },
    });
    expect(gAll.targets.map((t) => t.kind)).toEqual(['pin', 'bounty', 'rumor']);
    expect(gAll.targets.map((t) => t.badge)).toEqual(['引', '赏', '任']);
    expect(gAll.active?.kind).toBe('pin');

    // All 29 rumor_guides evaluate cleanly; verify key multi-stage transitions
    expect(world.rumorGuidesById.size).toBe(29);
    for (const [rumorId] of world.rumorGuidesById) {
      const st = makeHero(world, 11661, 200_000, 100);
      st.rumors = [{ id: rumorId, text: world.rumorTextById.get(rumorId) ?? rumorId, status: 'active' }];
      const gm = selectMapGuidance(st, world);
      expect(gm.targets).toHaveLength(1);
      expect(gm.active?.nodeId).toBeTruthy();
    }

    // Multi-stage check: rumor_anping_six_steles splits final target by morals < 100 vs >= 100
    const steleState = makeHero(world, 11662, 1_500_000, 220);
    steleState.keyCollectibles = [
      'key_p3_stele_xuanzhen',
      'key_p3_stele_bagua',
      'key_p3_stele_lingxue',
      'key_p3_stele_huajian',
      'key_p3_stele_chilian',
      'key_p3_stele_xuanying',
    ];
    steleState.rumors = [{ id: 'rumor_anping_six_steles', text: '六碑', status: 'active' }];
    steleState.player.morals = 180;
    expect(selectMapGuidance(steleState, world).active?.npcId).toBe('npc_p3_guixu_shadow');
    steleState.player.morals = 80;
    expect(selectMapGuidance(steleState, world).active?.npcId).toBe('npc_p3_guixu_mingxin');

    // Quick landmarks & SkillTeacherHint.nodeId
    const lmsRighteous = selectQuickLandmarks(s, world);
    expect(lmsRighteous.map((l) => l.category)).toEqual(['teacher', 'bounty', 'escort', 'pawn', 'inn', 'forge']);
    expect(lmsRighteous.find((l) => l.category === 'bounty')?.npcId).toBe('npc_anping_chen_butou');
    s.player.morals = 80;
    expect(selectQuickLandmarks(s, world).find((l) => l.category === 'bounty')?.npcId).toBe('npc_p2_yan_jiuzhen');

    const skillList = selectSkillsTextList(s, world);
    const withTeacher = skillList.find((sk) => sk.teacherHint !== undefined);
    expect(withTeacher?.teacherHint?.nodeId).toBeTruthy();
    expect(world.getNode(withTeacher!.teacherHint!.nodeId)).toBeDefined();
  });

  it('6) Pillar 3: 12-code tri-state pt, inhale/item=12, 0-hit=8, fpSpent guard, KO=-1, 寒毒/自滞 labels & SaveEnvelope compat', () => {
    const world = loadWorld();
    const s = makeHero(world, 11670, 500_000, 150);
    s.currentNodeId = 'anping_inn';
    giveItemInPlace(s, 'item_jinchuang_yao', 2, world);
    startCombatInPlace(s, 'npc_p2_lone_hero_chu', 'duel', world);

    // 0-hit active posture move (act_guiyuan_ningqi) -> [8, 0]
    s.player.skills['skill_guiyuan_force'] = { level: 60, progress: 0 };
    s.player.equippedSkills.force = 'skill_guiyuan_force';
    const postureRes = resolveCombatSpecialInPlace(s, 'act_guiyuan_ningqi', world);
    expect(postureRes.accepted).toBe(true);
    expect(postureRes.textBlocks[0]?.frameSnapshot?.pt).toEqual([8, 0]);

    // Inhale -> [12, 0]
    s.player.hp = Math.max(1, s.player.maxhp - 80);
    const inhRes = resolveCombatInhaleInPlace(s, world);
    expect(inhRes.accepted).toBe(true);
    expect(inhRes.textBlocks[0]?.frameSnapshot?.pt).toEqual([12, 0]);

    // Use item in combat -> [12, 0]
    s.player.hp = Math.max(1, s.player.maxhp - 80);
    s.activeCombat!.usedItemThisRound = false;
    const itemRes = resolveCombatUseItemInPlace(s, 'item_jinchuang_yao', world);
    expect(itemRes.accepted).toBe(true);
    expect(itemRes.textBlocks[0]?.frameSnapshot?.pt).toEqual([12, 0]);

    // Zero maxFpPlus guard: fpSpent=0 / maxFpPlus=0 MUST NEVER emit code 8 on normal attack
    const noFpState = makeHero(world, 11671, 200_000, 100);
    noFpState.player.maxfp = 0;
    noFpState.player.fp = 0;
    noFpState.player.fpPlus = 0;
    startCombatInPlace(noFpState, 'npc_wu_instructor', 'spar', world);
    for (let i = 0; i < 6 && noFpState.activeCombat; i += 1) {
      const r = step(noFpState, { type: 'COMBAT_ATTACK' }, world);
      const pBlock = r.textBlocks.find((b) => b.kind === 'combat_turn' && b.actorSide === 'player');
      if (pBlock?.frameSnapshot?.pt) {
        expect(pBlock.frameSnapshot.pt[0]).not.toBe(8);
      }
    }

    // 寒毒 status label & KO -> pt[1] === -1
    const koState = makeHero(world, 11672, 1_500_000, 240);
    startCombatInPlace(koState, 'npc_p3_escort_bandit_1', 'duel', world);
    koState.activeCombat!.activeStatuses = [
      { id: 'st_handu', side: 'enemy', kind: 'poison', delta: 20, remainingRounds: 2, sourceName: '寒毒' },
    ];
    koState.activeCombat!.playerStunRounds = 1;
    koState.activeCombat!.playerStunFromTarget = false;
    koState.activeCombat!.enemyStunRounds = 1;
    koState.activeCombat!.enemyStunFromTarget = true;
    const stunTurn = step(koState, { type: 'COMBAT_ATTACK' }, world);
    const stunSnap = stunTurn.textBlocks[0]?.frameSnapshot;
    expect(stunSnap?.pt).toEqual([0, 0]);
    expect(stunSnap?.activeStatusLabels.some((l) => l.includes('寒毒(2合)'))).toBe(true);
    expect(stunSnap?.activeStatusLabels.some((l) => l.includes('自身自滞'))).toBe(false); // consumed on skip
    expect(stunSnap?.activeStatusLabels.some((l) => l.includes('定身(1合)'))).toBe(true);

    koState.activeCombat!.enemyHp = 1;
    koState.activeCombat!.playerStunRounds = 0;
    let sawKoClear = false;
    for (let i = 0; i < 8 && koState.activeCombat; i += 1) {
      const r = step(koState, { type: 'COMBAT_ATTACK' }, world);
      for (const blk of r.textBlocks) {
        if (blk.frameSnapshot && blk.frameSnapshot.targetHp <= 0) {
          expect(blk.frameSnapshot.pt?.[1]).toBe(-1);
          sawKoClear = true;
        }
      }
      if (!r.nextState.activeCombat) break;
    }
    expect(sawKoClear).toBe(true);

    // SaveEnvelope v1 compatibility: new optional archId/streakRank AND legacy bounty without them
    const saveState = makeHero(world, 11675, 200_000, 100);
    saveState.currentNodeId = 'anping_yamen';
    acceptBountyInPlace(saveState, 'npc_anping_chen_butou', world);
    expect(saveState.activeBounty?.archId).toBeTruthy();
    expect(saveState.activeBounty?.streakRank).toBe(1);
    const envJson = serializeSaveEnvelope(saveState, {
      slotId: 'slot_1',
      contentHash: world.contentHash,
      savedAtIso: '2027-01-02T00:00:00.000Z',
    });
    const loadedNew = deserializeSaveEnvelope(envJson);
    expect(loadedNew.ok).toBe(true);
    if (!loadedNew.ok) throw new Error(loadedNew.message);
    expect(loadedNew.envelope.state.activeBounty?.archId).toBe(saveState.activeBounty?.archId);

    // Legacy v1.1.5 bounty without archId/streakRank still loads & resolves combat NPC cleanly
    const legacyState = structuredClone(saveState);
    delete legacyState.activeBounty!.archId;
    delete legacyState.activeBounty!.streakRank;
    const legacyJson = serializeSaveEnvelope(legacyState, {
      slotId: 'slot_1',
      contentHash: world.contentHash,
      savedAtIso: '2027-01-02T00:00:00.000Z',
    });
    const loadedLegacy = deserializeSaveEnvelope(legacyJson);
    expect(loadedLegacy.ok).toBe(true);
    if (!loadedLegacy.ok) throw new Error(loadedLegacy.message);
    const legacyNpc = resolveCombatNpc(loadedLegacy.envelope.state, legacyState.activeBounty!.enemyId, world);
    expect(legacyNpc).toBeDefined();
    expect(legacyNpc!.combat_stats.equipped_skills.unarmed).toBeTruthy();
  });
});
