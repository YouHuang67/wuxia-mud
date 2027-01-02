import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
  type ContentRegistry,
} from '@wuxia/content-schema';
import {
  BOUNTY_ENEMY_ID_PREFIX,
  CUSTOM_WEAPON_ITEM_ID,
  MAX_WXM1_LENGTH,
  MEM_FORMER_MASTER,
  MEM_LOST_BEFORE,
  MEM_SEEN_CROSS_SECT,
  MEM_SEEN_FORGE,
  MEM_SEEN_TOP_REALM,
  MEM_SHOCKED,
  MEM_UNSEEN_REALM,
  applyEffectsInPlace,
  canNpcHearDeed,
  cloneState,
  computeAgeContext,
  computeDeedMask,
  computePlayerTrueRealm,
  createNewGame,
  decodeNpcMem,
  decodeSaveCode,
  deserializeSaveEnvelope,
  encodeNpcMem,
  encodeSaveCode,
  formatDialogueBlock,
  giveItemInPlace,
  reconcileStateWithRegistry,
  recordCombatMemoryInPlace,
  resolveCombatBanter,
  resolveDialogueSocialLead,
  resolveEffectiveTone,
  resolveNpcRelTag,
  resolveNpcSocialContext,
  resolveRoomAmbientQuote,
  resolveSafeFameName,
  resolveSettlementText,
  selectCombatTextDeck,
  selectDialogueTextFrame,
  selectNpcTextSheet,
  selectSceneTextView,
  serializeSaveEnvelope,
  step,
  syncPlayerDerivedCaps,
  type GameState,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(__dirname, '../../content-schema/dist/wuxia-world.bundle.json');

let cachedWorldBundle: ContentBundle | null = null;
let cachedWorldReg: ContentRegistry | null = null;

function loadWorld(): { bundle: ContentBundle; reg: ContentRegistry } {
  if (!cachedWorldBundle || !cachedWorldReg) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as unknown;
    cachedWorldBundle = assertValidContentBundle(raw, { strictPureWuxiaGates: true });
    cachedWorldReg = createContentRegistry(cachedWorldBundle);
  }
  return { bundle: cachedWorldBundle, reg: cachedWorldReg };
}

function makeMasterHero(
  reg: ContentRegistry,
  opts: {
    name?: string;
    gender?: 0 | 1 | 2;
    age?: number;
    morals?: number;
    lv?: number;
    exp?: number;
    seed?: number;
  } = {},
): GameState {
  const s = createNewGame(
    {
      name: opts.name ?? '林清风',
      gender: opts.gender ?? 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: opts.seed ?? 12001,
    },
    reg,
  );
  const lv = opts.lv ?? 255;
  s.player.age = opts.age ?? 88;
  s.player.morals = opts.morals ?? 210;
  s.player.exp = opts.exp ?? 2_000_000;
  for (const sk of [
    'basic_unarmed',
    'basic_sword',
    'basic_dodge',
    'basic_parry',
    'basic_force',
    'skill_xuanzhen_liangyi_fist',
    'skill_xuanzhen_liangyi_sword',
    'skill_xuanzhen_tayun_step',
    'skill_xuanzhen_liangyi_force',
  ]) {
    s.player.skills[sk] = { level: lv, progress: 0 };
  }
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
  s.player.maxfp = 2400;
  s.player.fp = 2400;
  syncPlayerDerivedCaps(s, reg);
  s.player.hp = s.player.fullHp;
  s.player.maxhp = s.player.fullHp;
  return s;
}

describe('v1.2.0 Wave 1 Living Jianghu Social Graph, Memory, Banter Scorer & CQRS Engine', () => {
  it('1) Encodes/decodes 20-bit NpcRuntimeOverride.m, supports legacy fallback, validates bounds, prunes bounty_target_*, and keeps saturated WXM1 <= 3,000', () => {
    const { reg } = loadWorld();
    const rawMem = {
      seenRealm: 49,
      seenSect: 6,
      lastBeatType: 5,
      wasShocked: true,
      lostBefore: true,
      formerDirectMaster: true,
      seenForgeWeapon: true,
      seenCrossSectMove: true,
      seenTopRealm: true,
    };
    const bits = encodeNpcMem(rawMem);
    expect(bits).toBeLessThan(0x100000);
    expect(bits & MEM_SHOCKED).toBeTruthy();
    expect(bits & MEM_LOST_BEFORE).toBeTruthy();
    expect(bits & MEM_FORMER_MASTER).toBeTruthy();
    expect(bits & MEM_SEEN_FORGE).toBeTruthy();
    expect(bits & MEM_SEEN_CROSS_SECT).toBeTruthy();
    expect(bits & MEM_SEEN_TOP_REALM).toBeTruthy();
    expect(decodeNpcMem({ m: bits }, 10)).toEqual(rawMem);

    // Unseen default & legacy defeatedCount>=1 lazy fallback
    expect(decodeNpcMem(undefined, 22).seenRealm).toBe(MEM_UNSEEN_REALM);
    const legacy = decodeNpcMem({ defeatedCount: 2 }, 32);
    expect(legacy.seenRealm).toBe(32);
    expect(legacy.lastBeatType).toBe(1);
    expect(legacy.seenTopRealm).toBe(false);

    // Save validation rejects out-of-range m and bM >= 0x100000
    const s = makeMasterHero(reg);
    const envBadM = JSON.parse(
      serializeSaveEnvelope(s, { slotId: 'slot_1', contentHash: reg.contentHash, savedAtIso: '2027-01-02T00:00:00Z' }),
    ) as { state: GameState };
    envBadM.state.npcOverrides['npc_wu_instructor'] = { m: 0x100000 };
    expect(deserializeSaveEnvelope(JSON.stringify(envBadM)).ok).toBe(false);

    const envBadBm = JSON.parse(
      serializeSaveEnvelope(s, { slotId: 'slot_1', contentHash: reg.contentHash, savedAtIso: '2027-01-02T00:00:00Z' }),
    ) as { state: GameState };
    envBadBm.state.activeCombat = {
      enemyId: 'npc_wu_instructor',
      mode: 'spar',
      round: 1,
      turn: 'player',
      phase: 'active',
      enemyHp: 100,
      enemyMaxHp: 100,
      enemyFullHp: 100,
      enemyFp: 0,
      enemyMaxFp: 0,
      enemyFpPlus: 0,
      playerStunRounds: 0,
      enemyStunRounds: 0,
      playerCooldowns: {},
      escapeFailCount: 0,
      usedItemThisRound: false,
      switchedSkillThisRound: false,
      bM: 0x100000,
    };
    expect(deserializeSaveEnvelope(JSON.stringify(envBadBm)).ok).toBe(false);

    // reconcileStateWithRegistry prunes bounty_target_* & unknown NPCs idempotently
    const dirty = makeMasterHero(reg);
    dirty.npcOverrides[`${BOUNTY_ENEMY_ID_PREFIX}old_1`] = { defeatedCount: 1 };
    dirty.npcOverrides['npc_removed_from_pack'] = { defeatedCount: 3, m: 42 };
    dirty.npcOverrides['npc_wu_instructor'] = { defeatedCount: 1, m: bits };
    const clean1 = reconcileStateWithRegistry(dirty, reg);
    expect(`${BOUNTY_ENEMY_ID_PREFIX}old_1` in clean1.npcOverrides).toBe(false);
    expect('npc_removed_from_pack' in clean1.npcOverrides).toBe(false);
    expect(clean1.npcOverrides['npc_wu_instructor']?.m).toBe(bits);
    expect(reconcileStateWithRegistry(clean1, reg)).toEqual(clean1);

    // Saturated full-exploration state WXM1 strips _br/_sr/_srt/_dq & stays <= 3,000 chars
    const sat = makeMasterHero(reg);
    sat.visitedNodeIds = reg.nodes.map((n) => n.id);
    for (const npc of reg.npcs) {
      sat.npcOverrides[npc.id] = { defeatedCount: 2, m: bits };
    }
    sat.keyCollectibles = [
      'key_p3_stele_xuanzhen',
      'key_p3_stele_bagua',
      'key_p3_stele_lingxue',
      'key_p3_stele_huajian',
      'key_p3_stele_chilian',
      'key_p3_stele_xuanying',
    ];
    sat.completedEndings = ['ending_righteous'];
    sat.vars['jh_d'] = 0xf0000;
    sat.vars['ld'] = 1;
    sat.extensions['_br'] = [1, 2, 3, 4, 5, 6, 7, 8];
    sat.extensions['_sr'] = { npc_wu_instructor: 0xfffff, hub_anping_inn: 0xfffff };
    sat.extensions['_srt'] = 99999;
    sat.extensions['_dq'] = { sp: '明心禅师', text: '临时开场白' };
    const wxm = encodeSaveCode(sat, {
      contentHash: reg.contentHash,
      savedAtIso: '2027-01-02T00:00:00Z',
      rumorTextById: reg.rumorTextById,
    });
    expect(wxm.length).toBeLessThanOrEqual(MAX_WXM1_LENGTH);
    expect(wxm.length).toBeLessThanOrEqual(3000);
  });

  it('2) Computes playerTrueRealm without exp inflation, distinguishes ageless vs young prodigy, and enforces all 5 LEAP_* + own-sect guard + Red-11 bit sync', () => {
    const { reg } = loadWorld();
    const hero = makeMasterHero(reg, { age: 88, lv: 255, exp: 2_000_000 });
    const fullTrueRealm = computePlayerTrueRealm(hero.player, reg);
    expect(fullTrueRealm).toBeGreaterThanOrEqual(47);

    // Unequipping weapon & skills does not fool playerTrueRealm
    const naked = cloneState(hero);
    naked.player.equippedGear.weapon = null;
    naked.player.equippedSkills = { unarmed: null, weapon: null, dodge: null, force: null, parry: null, magic: null };
    expect(computePlayerTrueRealm(naked.player, reg)).toBe(fullTrueRealm);

    // Exp alone without skills does not inflate playerTrueRealm
    const expOnly = createNewGame({ name: '林清风', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 1 }, reg);
    expOnly.player.exp = 5_000_000;
    expect(computePlayerTrueRealm(expOnly.player, reg)).toBeLessThan(10);

    // Ageless (age=88, r=49) vs P15_young_prodigy (age=20, r=49)
    const agelessAge = computeAgeContext(hero.player, 49, 0);
    expect(agelessAge.isVisuallyAgeless).toBe(true);
    expect(agelessAge.ageTier).toBe('ageless');
    const boss = reg.getNpc('npc_p2_yuntai_xuanwei')!;
    expect(resolveNpcSocialContext(hero, boss, reg).percept).toBe('see_through_ageless');

    const prodigy = makeMasterHero(reg, { age: 20, lv: 255 });
    const prodigyAge = computeAgeContext(prodigy.player, 49, 0);
    expect(prodigyAge.isVisuallyAgeless).toBe(false);
    expect(prodigyAge.ageTier).toBe('youth');
    expect(resolveNpcSocialContext(prodigy, boss, reg).percept).not.toBe('see_through_ageless');

    // All 5 leaps + own-sect guard
    const yan = reg.getNpc('npc_p2_bagua_yan_zidian')!;
    expect(resolveNpcSocialContext(hero, yan, reg).leap).toBe('none');

    // LEAP_REALM_TOP
    hero.npcOverrides[yan.id] = { defeatedCount: 1, m: encodeNpcMem({ seenRealm: 20, seenSect: 1, lastBeatType: 1, wasShocked: false, lostBefore: false, formerDirectMaster: false, seenForgeWeapon: false, seenCrossSectMove: false, seenTopRealm: false }) };
    expect(resolveNpcSocialContext(hero, yan, reg).leap).toBe('LEAP_REALM_TOP');

    // LEAP_ROLE_FLIP
    const midHero = makeMasterHero(reg, { age: 35, lv: 220, exp: 1_200_000 });
    midHero.npcOverrides[yan.id] = { defeatedCount: 0, m: encodeNpcMem({ seenRealm: 35, seenSect: 1, lastBeatType: 2, wasShocked: false, lostBefore: true, formerDirectMaster: false, seenForgeWeapon: false, seenCrossSectMove: false, seenTopRealm: false }) };
    expect(resolveNpcSocialContext(midHero, yan, reg).leap).toBe('LEAP_ROLE_FLIP');

    // LEAP_REALM_BAND
    midHero.npcOverrides[yan.id] = { defeatedCount: 1, m: encodeNpcMem({ seenRealm: 10, seenSect: 1, lastBeatType: 1, wasShocked: false, lostBefore: false, formerDirectMaster: false, seenForgeWeapon: false, seenCrossSectMove: false, seenTopRealm: false }) };
    expect(resolveNpcSocialContext(midHero, yan, reg).leap).toBe('LEAP_REALM_BAND');

    // LEAP_CUSTOM_WEAPON
    midHero.player.customWeapon = {
      id: CUSTOM_WEAPON_ITEM_ID,
      weaponType: 'sword',
      baseName: '听雪',
      prefixIndex: 0,
      prefixName: '青锋',
      infixKind: 'zhuixing',
      infixName: '追星',
      infixValue: 10,
      suffixStat: 'str',
      suffixValue: 4,
      atk: 90,
      reforgeCount: 0,
    };
    midHero.inventory.push({ itemId: CUSTOM_WEAPON_ITEM_ID, quantity: 1 });
    midHero.player.equippedGear.weapon = CUSTOM_WEAPON_ITEM_ID;
    midHero.npcOverrides[yan.id] = { defeatedCount: 1, m: encodeNpcMem({ seenRealm: 42, seenSect: 1, lastBeatType: 1, wasShocked: false, lostBefore: false, formerDirectMaster: false, seenForgeWeapon: false, seenCrossSectMove: false, seenTopRealm: true }) };
    expect(resolveNpcSocialContext(midHero, yan, reg).leap).toBe('LEAP_CUSTOM_WEAPON');

    // LEAP_CROSS_SECT: own-sect rejected, cross-sect accepted
    midHero.npcOverrides[yan.id] = { defeatedCount: 1, m: encodeNpcMem({ seenRealm: 42, seenSect: 3, lastBeatType: 1, wasShocked: false, lostBefore: false, formerDirectMaster: false, seenForgeWeapon: true, seenCrossSectMove: false, seenTopRealm: true }) };
    expect(
      resolveNpcSocialContext(midHero, yan, reg, { moveSkillId: 'skill_bagua_lieshi_palm', moveUnlockLevel: 60 }).leap,
    ).toBe('none');
    expect(
      resolveNpcSocialContext(midHero, yan, reg, { moveSkillId: 'skill_xuanzhen_liangyi_sword', moveUnlockLevel: 60 }).leap,
    ).toBe('LEAP_CROSS_SECT');

    // Red-11 single-trigger post-combat sync clears all observed leaps
    recordCombatMemoryInPlace(
      hero,
      yan,
      'spar_win',
      {
        enemyId: yan.id,
        mode: 'spar',
        round: 1,
        turn: 'player',
        phase: 'active',
        enemyHp: 0,
        enemyMaxHp: 100,
        enemyFullHp: 100,
        enemyFp: 0,
        enemyMaxFp: 0,
        enemyFpPlus: 0,
        playerStunRounds: 0,
        enemyStunRounds: 0,
        playerCooldowns: {},
        escapeFailCount: 0,
        usedItemThisRound: false,
        switchedSkillThisRound: false,
        growthTrack: { playerActions: 1, roundsFought: 0, directHitsLanded: 1, piercedHits: 0, directDamageDealt: 100, internalInjuryDealt: 0, usedSkills: { skill_xuanzhen_liangyi_sword: 1 } },
      },
      reg,
    );
    const afterSync = resolveNpcSocialContext(hero, yan, reg);
    expect(afterSync.leap).toBe('none');
    expect(afterSync.delayedLeap).toBe('none');
  });

  it('3) Resolves safe fame names, civilian precedence, former master b14, draw->6, unarmed disarm immunity, non-mem guards & 0 PRNG drift', () => {
    const { bundle, reg } = loadWorld();
    const s = makeMasterHero(reg, { name: 'Test_001', morals: 40 });
    expect(resolveSafeFameName(s, reg, 0, 49)).toBe('归墟魔尊');
    s.player.morals = 210;
    expect(resolveSafeFameName(s, reg, 0, 49)).toBe('归墟高人');
    s.player.customWeapon = {
      id: CUSTOM_WEAPON_ITEM_ID,
      weaponType: 'staff',
      baseName: '伏龙',
      prefixIndex: 0,
      prefixName: '青锋',
      infixKind: 'zhuixing',
      infixName: '追星',
      infixValue: 10,
      suffixStat: 'bon',
      suffixValue: 4,
      atk: 80,
      reforgeCount: 0,
    };
    expect(resolveSafeFameName(s, reg, 10, 40)).toBe('百炼杖主');
    expect(resolveSafeFameName(s, reg, 12, 30)).toBe('铁血名捕');
    expect(resolveSafeFameName(s, reg, 13, 30)).toBe('幽影孤客');
    s.player.name = '无名侠客';
    expect(resolveSafeFameName(s, reg, -1, 10)).toBe('神秘高人');
    s.player.name = '林清风';
    expect(resolveSafeFameName(s, reg, 0, 49)).toBe('林清风');

    // R9_CIVILIAN_DUEL precedes R8_MORALS_CLASH even for evil player
    const evil = makeMasterHero(reg, { morals: 20 });
    const apo = reg.getNpc('npc_anping_wang_apo')!;
    const apoCtx = resolveNpcSocialContext(evil, apo, reg);
    expect(resolveNpcRelTag(evil, apo, apoCtx, reg)).toBe('R9_CIVILIAN_DUEL');

    // S3/S4 senior never calls weak elder 老前辈
    expect(resolveEffectiveTone(undefined, undefined, 'rough', 'R9_GUEST', 'esw', 1, 'strong_e', 'S4', 'elder', false)).toBe('senior');

    // join_sect after graduating sets MEM_FORMER_MASTER on previous teacher
    const sec = createNewGame({ name: '林清风', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 42 }, reg);
    sec.player.sectId = 'sect_xuanzhen';
    sec.player.teacherId = 'npc_p2_yuntai_songfeng';
    sec.flags['flag_grad_cur'] = true;
    applyEffectsInPlace(sec, [{ type: 'join_sect', sect_id: 'sect_bagua', teacher_id: 'npc_p2_bagua_tie_zhenyue' }], reg, []);
    expect((sec.npcOverrides['npc_p2_yuntai_songfeng']?.m ?? 0) & MEM_FORMER_MASTER).toBeTruthy();

    // draw writes lastBeatType=6; escort_bandit_4 & leopard skip writing m; 0-action flee skips m
    const zhou = reg.getNpc('npc_wu_instructor')!;
    const fakeCombat = (enemyId: string, actions: number, rounds: number) => ({
      enemyId,
      mode: 'spar' as const,
      round: Math.max(1, rounds),
      turn: 'player' as const,
      phase: 'active' as const,
      enemyHp: 100,
      enemyMaxHp: 100,
      enemyFullHp: 100,
      enemyFp: 0,
      enemyMaxFp: 0,
      enemyFpPlus: 0,
      playerStunRounds: 0,
      enemyStunRounds: 0,
      playerCooldowns: {},
      escapeFailCount: 0,
      usedItemThisRound: false,
      switchedSkillThisRound: false,
      growthTrack: { playerActions: actions, roundsFought: rounds, directHitsLanded: actions, piercedHits: 0, directDamageDealt: 0, internalInjuryDealt: 0, usedSkills: {} },
    });
    const memTest = makeMasterHero(reg);
    recordCombatMemoryInPlace(memTest, zhou, 'fled', fakeCombat(zhou.id, 0, 0), reg);
    expect(memTest.npcOverrides[zhou.id]).toBeUndefined();
    recordCombatMemoryInPlace(memTest, zhou, 'draw', fakeCombat(zhou.id, 1, 1), reg);
    expect(decodeNpcMem(memTest.npcOverrides[zhou.id], 10).lastBeatType).toBe(6);

    const escort4 = reg.getNpc('npc_p3_escort_bandit_4')!;
    recordCombatMemoryInPlace(memTest, escort4, 'duel_win', fakeCombat(escort4.id, 1, 1), reg);
    expect(memTest.npcOverrides[escort4.id]?.m).toBeUndefined();
    expect(computeDeedMask(memTest) & (1 << 19)).toBeTruthy();

    const leopard = reg.getNpc('npc_p2_lingxue_leopard')!;
    recordCombatMemoryInPlace(memTest, leopard, 'duel_win', fakeCombat(leopard.id, 1, 1), reg);
    expect(memTest.npcOverrides[leopard.id]?.m).toBeUndefined();
    expect(reg.jianghuSocial!.deeds.every((d) => !canNpcHearDeed(memTest, leopard, d, reg))).toBe(true);

    // 0 PRNG drift vs stripped bundle
    const stripped = { ...bundle };
    delete stripped.jianghu_social;
    delete stripped.combat_banter;
    const strippedReg = createContentRegistry(stripped);
    let a = createNewGame({ name: '林清风', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 7777 }, reg);
    let b = createNewGame({ name: '林清风', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 7777 }, strippedReg);
    a.currentNodeId = 'anping_wuguan';
    b.currentNodeId = 'anping_wuguan';
    a = step(a, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    b = step(b, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, strippedReg).nextState;
    for (let i = 0; i < 4 && a.activeCombat && b.activeCombat; i += 1) {
      a = step(a, { type: 'COMBAT_ATTACK' }, reg).nextState;
      b = step(b, { type: 'COMBAT_ATTACK' }, strippedReg).nextState;
    }
    expect(a.rngState).toEqual(b.rngState);
  });

  it('4) Enforces strict CQRS (pure read-only selectors, _dq lifecycle + replaceOpeningLine, lookAttitude static+bounty, >=80% daily silence)', () => {
    const { reg } = loadWorld();
    const s = makeMasterHero(reg);
    s.currentNodeId = 'anping_inn';
    s.completedEndings = ['ending_righteous'];

    // Read-only selectors never mutate GameState
    const snapBefore = JSON.stringify(s);
    selectSceneTextView(s, reg);
    const npcSheet = selectNpcTextSheet(s, 'npc_anping_mysterious_guest', reg);
    expect(npcSheet?.lookAttitude).toBeTruthy();
    expect(npcSheet!.lookAttitude!.length).toBeGreaterThanOrEqual(8);
    expect(npcSheet!.lookAttitude!.length).toBeLessThanOrEqual(16);
    expect(JSON.stringify(s)).toBe(snapBefore);

    // Leopard has no lookAttitude
    const leoState = cloneState(s);
    leoState.currentNodeId = 'lingxue_stele_cavern';
    expect(selectNpcTextSheet(leoState, 'npc_p2_lingxue_leopard', reg)?.lookAttitude).toBeUndefined();

    // Bounty target gets lookAttitude too
    const bState = cloneState(s);
    bState.currentNodeId = 'anping_market';
    bState.activeBounty = {
      id: 'b_test',
      track: 'righteous',
      issuerNpcId: 'npc_anping_chen_butou',
      targetNodeId: 'anping_market',
      targetNodeName: '青石集市',
      targetName: '采花贼',
      targetTitle: '江洋采花贼',
      enemyId: `${BOUNTY_ENEMY_ID_PREFIX}b_test`,
      scaledExp: 50_000,
      scaledHp: 600,
      scaledAtk: 40,
      scaledPdef: 20,
      scaledStr: 20,
      scaledAgi: 20,
      scaledInt: 20,
      scaledBon: 20,
      scaledEffLv: 40,
      rewardGold: 200,
      rewardExp: 300,
      rewardPot: 120,
      moralsDelta: 3,
      status: 'active',
      archId: 'r_huajian',
    };
    const bSheet = selectNpcTextSheet(bState, `${BOUNTY_ENEMY_ID_PREFIX}b_test`, reg);
    expect(bSheet?.lookAttitude).toBeTruthy();

    // TALK_NPC writes _dq with replaceOpeningLine='mysterious_stale'; formatDialogueBlock strips stale line without mutating VM; END_DIALOGUE deletes _dq
    const talkRes = step(s, { type: 'TALK_NPC', npcId: 'npc_anping_mysterious_guest' }, reg);
    expect(talkRes.nextState.extensions['_dq']).toBeDefined();
    expect(talkRes.textBlocks[0]?.quote?.replaceOpeningLine).toBe('mysterious_stale');
    const dlgSnap = JSON.stringify(talkRes.nextState);
    const frame = selectDialogueTextFrame(talkRes.nextState, reg)!;
    expect(JSON.stringify(talkRes.nextState)).toBe(dlgSnap);
    const formatted = formatDialogueBlock(talkRes.nextState, frame, talkRes.textBlocks[0]?.quote);
    expect(formatted.spans.map((sp) => sp.text).join('')).not.toMatch(/初露锋芒|根基尚浅/);

    const endRes = step(talkRes.nextState, { type: 'END_DIALOGUE' }, reg);
    expect(endRes.nextState.extensions['_dq']).toBeUndefined();

    // Daily ambient silence >= 80%
    const amb = createNewGame({ name: '林清风', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 12099 }, reg);
    let spoke = 0;
    for (let i = 0; i < 100; i += 1) {
      amb.virtualTimeSec += 300;
      if (resolveRoomAmbientQuote(amb, 'anping_inn', reg)) spoke += 1;
    }
    expect(spoke).toBeLessThanOrEqual(20);

    // Non-empty combat banter on valid NPC
    const q = resolveCombatBanter(s, reg.getNpc('npc_wu_instructor')!, 'os', reg, { mode: 'spar' });
    expect(q?.text.length).toBeGreaterThan(0);
  });

  it('5) R2 regressions: exact 4-key save stripping, ms!==awe, non-hub room_ambient, post_combat_choice reload with reg, settlements dr/dw/drw, know_disciple/huajian/b16/talk_open fixes', () => {
    const { bundle, reg } = loadWorld();

    // W1-PM-P0-02(a): stage === 'ms' must NOT match 'ms_shock' substring into 'awe'
    expect(
      resolveEffectiveTone(undefined, undefined, 'rough', 'R9_GUEST', 'ms', 0, 'peer', 'S2', 'youth', false),
    ).toBe('rough');
    expect(
      resolveEffectiveTone(undefined, undefined, 'rough', 'R9_GUEST', 'ms_shock', 0, 'peer', 'S2', 'youth', false),
    ).toBe('awe');

    // W1-PM-P0-02(b): encodeSaveCode strips ONLY exact 4 keys (_br/_sr/_srt/_dq), preserving _s / br
    const sExt = makeMasterHero(reg);
    sExt.extensions['_s'] = 42;
    sExt.extensions['br'] = 99;
    sExt.extensions['_br'] = [1, 2];
    sExt.extensions['_sr'] = { npc_wu_instructor: 1 };
    sExt.extensions['_srt'] = 300;
    sExt.extensions['_dq'] = { sp: '周教头', text: '临时' };
    const code = encodeSaveCode(sExt, {
      contentHash: reg.contentHash,
      savedAtIso: '2027-01-02T00:00:00Z',
      rumorTextById: reg.rumorTextById,
    });
    const decoded = decodeSaveCode(code);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.envelope.state.extensions['_s']).toBe(42);
      expect(decoded.envelope.state.extensions['br']).toBe(99);
      expect(decoded.envelope.state.extensions['_br']).toBeUndefined();
      expect(decoded.envelope.state.extensions['_sr']).toBeUndefined();
      expect(decoded.envelope.state.extensions['_srt']).toBeUndefined();
      expect(decoded.envelope.state.extensions['_dq']).toBeUndefined();
    }

    // W1-CR-P0-02 / W1-PM-P0-01: resolveSafeFameName without world_copy never returns '已处理'
    const noCopyBundle = { ...bundle };
    delete noCopyBundle.world_copy;
    const noCopyReg = createContentRegistry(noCopyBundle);
    const evilNameless = makeMasterHero(noCopyReg, { name: '无名侠客', morals: 40 });
    expect(resolveSafeFameName(evilNameless, noCopyReg, 0, 49)).toBe('神秘高人');

    // W1-PM-P0-03: non-hub core rooms (anping_yamen / anping_wuguan) emit on unremarked new deed, then silent
    const heroHome = makeMasterHero(reg);
    heroHome.npcOverrides['npc_p3_liuling_heifeng_chief'] = { defeatedCount: 1 };
    const yamenQ = resolveRoomAmbientQuote(heroHome, 'anping_yamen', reg, false);
    expect(yamenQ?.sp).toBe('陈捕头');
    expect(yamenQ?.text.length).toBeGreaterThan(4);
    expect(resolveRoomAmbientQuote(heroHome, 'anping_yamen', reg, false)).toBeUndefined();
    const heroWuguan = makeMasterHero(reg);
    heroWuguan.npcOverrides['npc_p2_lingxue_bai_chenshuang'] = { defeatedCount: 1 };
    const wuguanQ = resolveRoomAmbientQuote(heroWuguan, 'anping_wuguan', reg, false);
    expect(wuguanQ?.sp).toBe('周教头');
    expect(wuguanQ?.text.length).toBeGreaterThan(4);
    expect(resolveRoomAmbientQuote(heroWuguan, 'anping_wuguan', reg, false)).toBeUndefined();

    // W1-CR-P0-03: selectCombatTextDeck passes reg so post_combat_choice reload keeps edp quote & readable warning
    const pcc = makeMasterHero(reg);
    pcc.currentNodeId = 'anping_wuguan';
    pcc.activeCombat = {
      enemyId: 'npc_wu_instructor',
      mode: 'duel',
      round: 2,
      turn: 'player',
      phase: 'post_combat_choice',
      enemyHp: 0,
      enemyMaxHp: 100,
      enemyFullHp: 100,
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
    const beforePccExt = JSON.stringify(pcc.extensions);
    const deck = selectCombatTextDeck(pcc, reg);
    const deck2 = selectCombatTextDeck(pcc, reg);
    expect(deck?.postCombatChoices?.quote?.text.length).toBeGreaterThan(2);
    expect(deck2?.postCombatChoices?.quote?.text).toBe(deck?.postCombatChoices?.quote?.text);
    // W1-PM-R2-P1-01 / W1-CR-R2-P1-01: selectCombatTextDeck must remain 100% pure read-only CQRS (no _br mutation)
    expect(JSON.stringify(pcc.extensions)).toBe(beforePccExt);
    expect(pcc.extensions['_br']).toBeUndefined();
    const killSpan = deck?.postCombatChoices?.spans.find((sp) => sp.confirmSpec?.warningText);
    expect(killSpan?.confirmSpec?.warningText).toBeTruthy();
    expect(killSpan?.confirmSpec?.warningText).not.toBe('暂不可用');

    // W1-PM-R2-P0-01 / W1-CR-R2-P0-01: unshocked underestimate_* NPCs never leak ageless addr (怪胎/高人/高手/前辈)
    const butcher = reg.npcs.find((n) => n.name === '孙二屠夫')!;
    const heifengBandit = reg.getNpc('npc_anping_heifeng_bandit')!;
    const lingshuang = reg.getNpc('npc_p2_lingxue_lingshuang')!;
    for (const gender of [0, 1, 2] as const) {
      const ageHero = makeMasterHero(reg, { age: 88, lv: 255, gender });
      for (const npc of [heifengBandit, lingshuang, butcher]) {
        const ctx = resolveNpcSocialContext(ageHero, npc, reg);
        expect(ctx.percept.startsWith('underestimate_')).toBe(true);
        for (const stg of ['os', 'od'] as const) {
          const q = resolveCombatBanter(ageHero, npc, stg, reg, { mode: stg === 'os' ? 'spar' : 'duel', shocked: 0, readOnly: true });
          expect(q?.text).toBeTruthy();
          expect(q!.text).not.toMatch(/怪胎|高人|高手|前辈/);
        }
      }
      // High-eye see_through_ageless NPC & shocked ms_shock still recognize ageless / awe
      const su = reg.getNpc('npc_p3_huajian_su_wanci')!;
      expect(resolveNpcSocialContext(ageHero, su, reg).percept).toBe('see_through_ageless');
      const shockQ = resolveCombatBanter(ageHero, heifengBandit, 'ms_shock', reg, { mode: 'duel', shocked: 1, readOnly: true });
      expect(shockQ?.text.length).toBeGreaterThan(2);
    }

    // W1-CR-P0-03: settlements dr / dw / drw resolve cleanly
    const zhou = reg.getNpc('npc_wu_instructor')!;
    expect(resolveSettlementText(heroHome, zhou, 'dr', reg, true)).toContain('击溃');
    expect(resolveSettlementText(heroHome, zhou, 'dw', reg, true)).toContain('击败');
    expect(resolveSettlementText(heroHome, zhou, 'drw', reg, true)).toBeTruthy();

    // W1-CR-P1-01 #2: old remarked deed does NOT suppress recognize_victor / formerDirectMaster talk_open
    const talkRec = makeMasterHero(reg);
    talkRec.completedEndings = ['ending_righteous'];
    talkRec.npcOverrides['npc_p2_yuntai_songfeng'] = {
      defeatedCount: 1,
      m: encodeNpcMem({
        seenRealm: 40,
        seenSect: 1,
        lastBeatType: 1,
        wasShocked: false,
        lostBefore: false,
        formerDirectMaster: true,
        seenForgeWeapon: false,
        seenCrossSectMove: false,
        seenTopRealm: false,
      }),
    };
    talkRec.extensions['_sr'] = { npc_p2_yuntai_songfeng: 0xfffff };
    const songfeng = reg.getNpc('npc_p2_yuntai_songfeng')!;
    const lead = resolveDialogueSocialLead(talkRec, songfeng, reg, true);
    expect(lead?.text.length).toBeGreaterThan(4);

    // W1-PM-P1-01: know_disciple covers town mentor & former master; qingmo NOT see_through_ageless while su_wanci IS
    const mentee = makeMasterHero(reg, { age: 88, lv: 255 });
    expect(resolveNpcSocialContext(mentee, zhou, reg).percept).toBe('know_disciple');
    expect(resolveNpcSocialContext(talkRec, songfeng, reg).percept).toBe('know_disciple');
    expect(resolveNpcSocialContext(mentee, reg.getNpc('npc_p3_huajian_qingmo')!, reg).percept).not.toBe('see_through_ageless');
    expect(resolveNpcSocialContext(mentee, reg.getNpc('npc_p3_huajian_su_wanci')!, reg).percept).toBe('see_through_ageless');

    // W1-CR-P1-01 #3: normal cross-sect attack does NOT set MEM_SEEN_CROSS_SECT (b16)
    const yan = reg.getNpc('npc_p2_bagua_yan_zidian')!;
    const b16State = makeMasterHero(reg, { lv: 120 });
    b16State.npcOverrides[yan.id] = {
      defeatedCount: 1,
      m: encodeNpcMem({
        seenRealm: 30,
        seenSect: 3,
        lastBeatType: 1,
        wasShocked: false,
        lostBefore: false,
        formerDirectMaster: false,
        seenForgeWeapon: false,
        seenCrossSectMove: false,
        seenTopRealm: false,
      }),
    };
    recordCombatMemoryInPlace(
      b16State,
      yan,
      'spar_win',
      {
        enemyId: yan.id,
        mode: 'spar',
        round: 1,
        turn: 'player',
        phase: 'active',
        enemyHp: 0,
        enemyMaxHp: 100,
        enemyFullHp: 100,
        enemyFp: 0,
        enemyMaxFp: 0,
        enemyFpPlus: 0,
        playerStunRounds: 0,
        enemyStunRounds: 0,
        playerCooldowns: {},
        escapeFailCount: 0,
        usedItemThisRound: false,
        switchedSkillThisRound: false,
        bM: 0,
        growthTrack: {
          playerActions: 1,
          roundsFought: 1,
          directHitsLanded: 1,
          piercedHits: 0,
          directDamageDealt: 100,
          internalInjuryDealt: 0,
          usedSkills: { skill_xuanzhen_liangyi_sword: 2 },
        },
      },
      reg,
    );
    expect((b16State.npcOverrides[yan.id]?.m ?? 0) & MEM_SEEN_CROSS_SECT).toBe(0);
  });
});
