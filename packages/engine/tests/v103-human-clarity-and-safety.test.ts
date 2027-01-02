import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
  type ContentRegistry,
} from '@wuxia/content-schema';
import { describe, expect, it } from 'vitest';
import {
  cloneState,
  createNewGame,
  decodeSaveCode,
  derivePlayerStats,
  deserializeSaveEnvelope,
  encodeSaveCode,
  evaluateFlyToAnchorEligibility,
  formatForgeConditionUnmetReason,
  formatUnmetReason,
  genderCodeToLabel,
  getBountyEligibility,
  giveItemInPlace,
  parseTextCommand,
  selectCharacterTextSheet,
  selectCombatTextDeck,
  selectInventoryTextList,
  selectNextStepHint,
  selectNpcTextSheet,
  selectRestMenuPreview,
  serializeSaveEnvelope,
  step,
} from '../src/index.js';
import { createMockBundle, createMockRegistry } from './fixtures.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(
  __dirname,
  '../../content-schema/dist/wuxia-world.bundle.json',
);
const ENGINE_SRC_DIR = path.resolve(__dirname, '../src');

let cachedWorld: ContentRegistry | null = null;
function loadWorldRegistry(): ContentRegistry {
  if (!cachedWorld) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as unknown;
    cachedWorld = createContentRegistry(assertValidContentBundle(raw));
  }
  return cachedWorld;
}

function createConfiguredRegistry(mutate: (b: ContentBundle) => void): ContentRegistry {
  const bundle = createMockBundle();
  mutate(bundle);
  return createContentRegistry(bundle);
}

describe('v1.0.3 Wave 1: Engine Human-Friendly Clarity, Safe Meditate & VM Enrichments', () => {
  it('purges banned jargon from user-facing engine source strings and save error messages while preserving DeserializeSaveError codes', () => {
    const bannedUserFacingTerms = [
      '有效轻功',
      '有效内功',
      '内功心法',
      '心法',
      '周天',
      '轻功飞渡锚点',
      '杂持',
      '无性',
      '江湖密令',
      '状态比例',
      '内伤上限',
      '退化为',
      '无法出招',
    ];

    const srcFiles = fs
      .readdirSync(ENGINE_SRC_DIR)
      .filter((name) => name.endsWith('.ts') && name !== 'hash.ts');

    for (const file of srcFiles) {
      const text = fs.readFileSync(path.join(ENGINE_SRC_DIR, file), 'utf8');
      for (const term of bannedUserFacingTerms) {
        expect(text, `${file} must not leak "${term}"`).not.toContain(term);
      }
    }

    // Save error messages: plain Chinese (zero SHA-256 / JSON / schema_version / 江湖密令 / CRC32 / UTF-8), exact code enum preserved
    const reg = createMockRegistry();
    const state = createNewGame(
      { name: '明月', gender: 2, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10301 },
      reg,
    );
    expect(genderCodeToLabel(state.player.gender)).toBe('隐匿');

    const badJson = deserializeSaveEnvelope('{not-json');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) {
      expect(badJson.code).toBe('INVALID_JSON');
      expect(badJson.message).not.toMatch(/JSON|SHA-256|CRC32|UTF-8|schema_version|江湖密令/);
    }

    const futureEnv = JSON.stringify({
      schema_version: 99,
      engine_version: '9.9.9',
      slot_id: 'slot_1',
      saved_at: '2026-12-30T00:00:00Z',
      content_hash: 'x',
      checksum_sha256: 'y',
      state: {},
      extensions: {},
    });
    const futureRes = deserializeSaveEnvelope(futureEnv);
    expect(futureRes.ok).toBe(false);
    if (!futureRes.ok) {
      expect(futureRes.code).toBe('UNSUPPORTED_FUTURE_VERSION');
      expect(futureRes.message).toContain('高于当前游戏');
      expect(futureRes.message).not.toMatch(/schema_version|JSON|SHA-256/);
    }

    const validJson = serializeSaveEnvelope(state, {
      slotId: 'slot_1',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-30T00:00:00Z',
    });
    const parsedValid = JSON.parse(validJson) as Record<string, unknown>;
    parsedValid['checksum_sha256'] = '0000000000000000000000000000000000000000000000000000000000000000';
    const tamperedRes = deserializeSaveEnvelope(JSON.stringify(parsedValid));
    expect(tamperedRes.ok).toBe(false);
    if (!tamperedRes.ok) {
      expect(tamperedRes.code).toBe('CHECKSUM_MISMATCH');
      expect(tamperedRes.message).not.toMatch(/SHA-256|JSON|江湖密令/);
    }

    const badCode = decodeSaveCode('BAD_PREFIX');
    expect(badCode.ok).toBe(false);
    if (!badCode.ok) {
      expect(badCode.code).toBe('INVALID_CODE_FORMAT');
      expect(badCode.message).toContain('WXM1.');
      expect(badCode.message).not.toMatch(/江湖密令|CRC32|UTF-8|SHA-256/);
    }

    const validCode = encodeSaveCode(state, {
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-30T00:00:00Z',
    });
    const parts = validCode.split('.');
    const badCrc = decodeSaveCode(`${parts[0]}.${parts[1]}.00000000`);
    expect(badCrc.ok).toBe(false);
    if (!badCrc.ok) {
      expect(badCrc.code).toBe('CODE_CHECKSUM_MISMATCH');
      expect(badCrc.message).not.toMatch(/CRC32|SHA-256|江湖密令|UTF-8/);
    }
  });

  it('formats conditions, forge trials, skill mismatch warnings, fly eligibility, fpPlus & slot equip logs in plain Chinese', () => {
    const worldReg = loadWorldRegistry();
    const s = createNewGame(
      { name: '问剑', gender: 2, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10302 },
      worldReg,
    );

    // stat_ratio labels (zero '状态比例')
    const hpRatioReason = formatUnmetReason(
      s,
      { type: 'stat_ratio', key: 'hp_to_maxhp', op: '<=', value: 0.5 },
      worldReg,
    );
    expect(hpRatioReason).toContain('气血比例');
    expect(hpRatioReason).not.toContain('状态比例');

    const maxHpRatioReason = formatUnmetReason(
      s,
      { type: 'stat_ratio', key: 'maxhp_to_full_hp', op: '<=', value: 0.5 },
      worldReg,
    );
    expect(maxHpRatioReason).toContain('内伤健康度');

    // sect & compound teacher conditions
    const sectReason = formatUnmetReason(
      s,
      { type: 'sect', op: '==', value: 'sect_lingxue' },
      worldReg,
    );
    expect(sectReason).toBe('需拜入【凌雪剑派】');

    const multiTeacherReason = formatUnmetReason(
      s,
      {
        any: [
          { type: 'teacher', op: '==', value: 'npc_wu_instructor' },
          { type: 'teacher', op: '==', value: 'npc_anping_gu_xiansheng' },
        ],
      },
      worldReg,
    );
    expect(multiTeacherReason).toBe('需拜【周教头】或【顾先生】为师');

    // Forge condition flag -> explicit trial guidance
    const forgeTrialReason = formatForgeConditionUnmetReason(
      s,
      { type: 'flag', key: 'flag_forge_trial_passed', value: true },
      worldReg,
    );
    expect(forgeTrialReason).toBe('需先通过剑炉试炼（与谷口试剑人交谈并切磋胜出）');

    // Skill mismatch warnings: zero '退化为', actionable guidance
    s.player.skills['basic_sword'] = { level: 20, progress: 0 };
    s.player.skills['skill_qingfeng_sword'] = { level: 20, progress: 0 };
    s.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    s.player.equippedGear.weapon = null;
    const derivedMismatch = derivePlayerStats(s.player, worldReg);
    expect(derivedMismatch.slots.weapon.mismatchWarning).toContain('行囊');
    expect(derivedMismatch.slots.weapon.mismatchWarning).not.toContain('退化为');

    // Fly eligibility splits maxfp vs fp and uses 轻功修为 / 轻功速行
    const firstAnchor = Array.from(worldReg.flyAnchorsById.values())[0]!;
    s.visitedNodeIds.push(firstAnchor.nodeId);
    const takeoffNode = worldReg.nodes.find((n) => n.safe_zone && n.id !== firstAnchor.nodeId)!;
    s.currentNodeId = takeoffNode.id;
    const lowDodge = evaluateFlyToAnchorEligibility(s, firstAnchor.anchor.anchor_id, worldReg);
    expect(lowDodge.allowed).toBe(false);
    expect(lowDodge.reason).toContain('轻功修为');
    expect(lowDodge.reason).not.toContain('有效轻功');

    s.player.skills['basic_dodge'] = { level: 120, progress: 0 };
    s.player.maxfp = 0;
    s.player.fp = 0;
    const lowMaxFp = evaluateFlyToAnchorEligibility(s, firstAnchor.anchor.anchor_id, worldReg);
    expect(lowMaxFp.allowed).toBe(false);
    expect(lowMaxFp.reason).toContain('内力上限需');

    s.player.maxfp = 500;
    s.player.fp = 0;
    const lowCurFp = evaluateFlyToAnchorEligibility(s, firstAnchor.anchor.anchor_id, worldReg);
    expect(lowCurFp.allowed).toBe(false);
    expect(lowCurFp.reason).toContain('当前内力不足');

    // Parser supports both new 速行 and legacy 飞渡
    expect(parseTextCommand(`速行 ${firstAnchor.anchor.label}`, s, worldReg).ok).toBe(true);
    expect(parseTextCommand(`飞渡 ${firstAnchor.anchor.label}`, s, worldReg).ok).toBe(true);
    const flyHelp = parseTextCommand('速行', s, worldReg);
    expect(flyHelp.ok).toBe(false);
    if (!flyHelp.ok) {
      expect(flyHelp.error).not.toContain('锚点');
    }

    // SET_FP_PLUS & EQUIP_SKILL plain logs with slot label
    s.player.skills['basic_force'] = { level: 40, progress: 0 };
    s.player.skills['skill_guiyuan_force'] = { level: 30, progress: 0 };
    const equipRes = step(
      s,
      { type: 'EQUIP_SKILL', slot: 'force', skillId: 'skill_guiyuan_force' },
      worldReg,
    );
    expect(equipRes.accepted).toBe(true);
    expect(equipRes.textBlocks[0]?.spans.map((sp) => sp.text).join('')).toContain('内功槽');

    const fpPlusRes = step(equipRes.nextState, { type: 'SET_FP_PLUS', value: 10 }, worldReg);
    expect(fpPlusRes.accepted).toBe(true);
    const fpPlusLog = fpPlusRes.textBlocks[0]?.spans.map((sp) => sp.text).join('') ?? '';
    expect(fpPlusLog).toContain('运劲调至「');
    expect(fpPlusLog).toContain('每招耗内 10');
    expect(fpPlusLog).toContain('调为「收力」则不耗内力');
  });

  it('prevents selectRestMenuPreview from ever recommending condense in wilderness, injured, or no-force states while keeping explicit MEDITATE_FP condense working', () => {
    const reg = createMockRegistry();
    const base = createNewGame(
      { name: '守心', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10303 },
      reg,
    );
    base.player.potential = 100;

    // 1) No non-basic force equipped
    const noForce = cloneState(base);
    noForce.player.skills['skill_basic_force'] = { level: 20, progress: 0 };
    const noForcePreview = selectRestMenuPreview(noForce, reg);
    expect(noForcePreview.meditate.recommendedMode).not.toBe('condense');
    expect(noForcePreview.meditate.enabled).toBe(false);
    expect(noForcePreview.meditate.disabledReason).toContain('门派/武馆内功');
    expect(noForcePreview.meditate.disabledReason).not.toContain('门派内功');

    // Prepare active inner force below fullFp (sync fullHp so no accidental injury from maxfp bump)
    const withForce = cloneState(noForce);
    withForce.player.skills['skill_inner_qi'] = { level: 20, progress: 0 };
    withForce.player.equippedSkills.force = 'skill_inner_qi';
    withForce.player.maxfp = 10;
    withForce.player.fp = 10;
    const dForce = derivePlayerStats(withForce.player, reg);
    withForce.player.fullHp = dForce.fullHp;
    withForce.player.maxhp = dForce.fullHp;
    withForce.player.hp = dForce.fullHp;

    // 2) Wilderness (non-safe zone, e.g., node_north)
    const wilderness = cloneState(withForce);
    wilderness.currentNodeId = 'node_north';
    const wildPreview = selectRestMenuPreview(wilderness, reg);
    expect(wildPreview.meditate.recommendedMode).not.toBe('condense');
    expect(wildPreview.meditate.enabled).toBe(false);
    expect(wildPreview.meditate.disabledReason).toContain('安全区');

    // 3) Safe zone with internal injury
    const injured = cloneState(withForce);
    injured.currentNodeId = 'node_hub';
    injured.player.maxhp = Math.max(10, injured.player.fullHp - 30);
    injured.player.hp = injured.player.maxhp;
    const injPreview = selectRestMenuPreview(injured, reg);
    expect(injPreview.meditate.recommendedMode).not.toBe('condense');
    expect(injPreview.meditate.enabled).toBe(false);
    expect(injPreview.meditate.disabledReason).toContain('内伤');

    // 4) Safe zone + healthy -> free breakthrough enabled
    const safeHealthy = cloneState(withForce);
    safeHealthy.currentNodeId = 'node_hub';
    const okPreview = selectRestMenuPreview(safeHealthy, reg);
    expect(okPreview.meditate.recommendedMode).toBe('breakthrough');
    expect(okPreview.meditate.enabled).toBe(true);

    // 5) Explicit MEDITATE_FP { mode: 'condense' } still works for backward compatibility
    const explicitCondense = step(wilderness, { type: 'MEDITATE_FP', mode: 'condense' }, reg);
    expect(explicitCondense.accepted).toBe(true);
    expect(explicitCondense.nextState.player.maxfp).toBeGreaterThan(wilderness.player.maxfp);
    expect(explicitCondense.nextState.player.potential).toBe(wilderness.player.potential - 1);
  });

  it('enriches selectInventoryTextList with liveOverrides, full equipStatsBrief, effectBrief, 钓具 slot, and dynamic literacy teacher routing', () => {
    const worldReg = loadWorldRegistry();
    const s = createNewGame(
      { name: '墨客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10304 },
      worldReg,
    );

    // Equip a rod + multi-stat gear + hold consumable & manual
    const rodItem = worldReg.items.find((it) => it.equip_slot === 'rod');
    const manualItem = worldReg.items.find((it) => (it.manual_skills?.length ?? 0) > 0);
    const healItem = worldReg.items.find((it) => it.id === 'item_jinchuang_yao' || (it.use_effects?.some((e) => e.type === 'heal_pct')));
    const multiStatGear = worldReg.items.find((it) => {
      if (!it.equip_stats) return false;
      const nonZero = Object.values(it.equip_stats).filter((v) => typeof v === 'number' && v !== 0);
      return nonZero.length >= 3;
    });

    expect(rodItem).toBeDefined();
    expect(manualItem).toBeDefined();
    expect(healItem).toBeDefined();
    expect(multiStatGear).toBeDefined();

    giveItemInPlace(s, rodItem!.id, 1, worldReg);
    giveItemInPlace(s, manualItem!.id, 1, worldReg);
    giveItemInPlace(s, healItem!.id, 1, worldReg);
    giveItemInPlace(s, multiStatGear!.id, 1, worldReg);
    s.player.equippedGear.rod = rodItem!.id;
    s.player.equippedGear[multiStatGear!.equip_slot!] = multiStatGear!.id;
    s.player.potential = 0;
    s.player.exp = 0;

    // 1) Literacy-blocked manual dynamically points to 安平书院 顾先生
    const invLitBlocked = selectInventoryTextList(s, worldReg);
    expect(invLitBlocked.equippedEntries?.find((e) => e.slot === 'rod')?.label).toBe('钓具');
    const manualRowBlocked = invLitBlocked.items.find((i) => i.itemId === manualItem!.id);
    expect(manualRowBlocked?.manualActions?.[0]?.canStudy).toBe(false);
    expect(manualRowBlocked?.manualActions?.[0]?.disabledReason).toContain('可去安平书院找顾先生学习');

    // STUDY_MANUAL rejectReason also includes dynamic teacher location
    const firstManualSkillId = manualItem!.manual_skills![0]!.skill_id;
    const studyRej = step(
      s,
      { type: 'STUDY_MANUAL', itemId: manualItem!.id, skillId: firstManualSkillId },
      worldReg,
    );
    expect(studyRej.accepted).toBe(false);
    expect(studyRej.rejectReason).toContain('可去安平书院找顾先生学习');

    // 2) Equipped multi-stat gear exposes ALL non-zero stats in equipStatsBrief (no 2-stat truncation)
    const gearRow = invLitBlocked.items.find((i) => i.itemId === multiStatGear!.id);
    expect(gearRow?.equipped).toBe(true);
    expect(gearRow?.equipStatsBrief).toBeDefined();
    expect((gearRow?.equipStatsBrief ?? '').split(' ').length).toBeGreaterThanOrEqual(3);

    // 3) Consumable exposes effectBrief
    const healRow = invLitBlocked.items.find((i) => i.itemId === healItem!.id);
    expect(healRow?.effectBrief).toBeTruthy();

    // 4) liveOverrides unlocks manual study immediately when literacy is met
    s.player.skills['skill_literacy'] = { level: 30, progress: 0 };
    const invZero = selectInventoryTextList(s, worldReg);
    expect(invZero.items.find((i) => i.itemId === manualItem!.id)?.manualActions?.[0]?.canStudy).toBe(false);

    const invLive = selectInventoryTextList(s, worldReg, { potential: 10, exp: 50000 });
    expect(invLive.items.find((i) => i.itemId === manualItem!.id)?.manualActions?.[0]?.canStudy).toBe(true);

    // 5) Mock registry with NO literacy teacher omits location cleanly + shop effectBrief does not truncate to 2 stats
    const mockReg = createConfiguredRegistry((b) => {
      for (const npc of b.npcs) {
        npc.teachable_skills = npc.teachable_skills.filter((t) => t.skill_id !== 'skill_literacy');
      }
      b.items.push({
        id: 'item_three_stat_blade',
        name: '三元钢刀',
        type: 'weapon',
        price: 100,
        stackable: false,
        sellable: true,
        droppable: true,
        burnable: false,
        key_item: false,
        consumable: false,
        usable_in_combat: false,
        usable_out_of_combat: false,
        equip_slot: 'weapon',
        weapon_type: 'blade',
        equip_stats: { atk: 12, hit: 6, str: 3 },
        desc: '三属性精钢刀。',
      });
      b.items.push({
        id: 'item_mock_manual',
        name: '残页剑谱',
        type: 'manual',
        price: 50,
        stackable: false,
        sellable: false,
        droppable: false,
        burnable: false,
        key_item: false,
        consumable: false,
        usable_in_combat: false,
        usable_out_of_combat: false,
        manual_skills: [{ skill_id: 'skill_basic_sword', min_literacy: 5, max_level: 20 }],
        desc: '记载基础剑理。',
      });
      const guard = b.npcs.find((n) => n.id === 'npc_neutral_guard')!;
      guard.shop = {
        mode: 'buy',
        stock: [{ item_id: 'item_three_stat_blade', price: 100 }],
      };
    });
    const ms = createNewGame(
      { name: '无师客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10305 },
      mockReg,
    );
    giveItemInPlace(ms, 'item_mock_manual', 1, mockReg);
    const mockInv = selectInventoryTextList(ms, mockReg);
    const mockReason = mockInv.items.find((i) => i.itemId === 'item_mock_manual')?.manualActions?.[0]?.disabledReason;
    expect(mockReason).toContain('需');
    expect(mockReason).not.toContain('可去');

    const shopVm = selectNpcTextSheet(ms, 'npc_neutral_guard', mockReg);
    const bladeBrief = shopVm?.shop?.buyItems[0]?.effectBrief ?? '';
    expect(bladeBrief).toContain('攻击+12');
    expect(bladeBrief).toContain('命中+6');
    expect(bladeBrief).toContain('臂力+3');
  });

  it('exposes CombatTextDeckVM stun label & special fpCost/selfStunRounds and CharacterTextSheetVM realmScore/nextRealmMinScore/hit/eva', () => {
    const worldReg = loadWorldRegistry();
    let s = createNewGame(
      { name: '剑心', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10306 },
      worldReg,
    );
    const activeWeaponSkill = worldReg.skills.find(
      (sk) => sk.slot_category === 'weapon' && !sk.is_basic && sk.actives.some((m) => m.kind === 'martial'),
    )!;
    const matchingWeapon = worldReg.items.find(
      (it) => it.equip_slot === 'weapon' && it.weapon_type === activeWeaponSkill.weapon_type,
    )!;
    if (activeWeaponSkill.required_basic) {
      s.player.skills[activeWeaponSkill.required_basic] = { level: 30, progress: 0 };
    }
    s.player.skills[activeWeaponSkill.id] = { level: 30, progress: 0 };
    s.player.equippedSkills.weapon = activeWeaponSkill.id;
    giveItemInPlace(s, matchingWeapon.id, 1, worldReg);
    s.player.equippedGear.weapon = matchingWeapon.id;
    s.player.maxfp = 200;
    s.player.fp = 200;

    // CharacterTextSheetVM optional fields
    const sheet = selectCharacterTextSheet(s, worldReg);
    expect(typeof sheet.realmScore).toBe('number');
    expect(typeof sheet.nextRealmMinScore).toBe('number');
    expect(sheet.nextRealmMinScore!).toBeGreaterThan(sheet.realmScore!);
    expect(typeof sheet.derived.hit).toBe('number');
    expect(typeof sheet.derived.eva).toBe('number');

    // CombatTextDeckVM specials fpCost / selfStunRounds + stunned attack label '跳过本合'
    s = step(s, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, worldReg).nextState;
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, worldReg).nextState;
    expect(s.activeCombat).not.toBeNull();
    const deckHealthy = selectCombatTextDeck(s, worldReg)!;
    expect(deckHealthy.attackAction.label).toBe('普攻');
    expect(deckHealthy.specials.length).toBeGreaterThan(0);
    for (const sp of deckHealthy.specials) {
      expect(typeof sp.fpCost).toBe('number');
      expect(typeof sp.selfStunRounds).toBe('number');
    }

    s.activeCombat!.playerStunRounds = 2;
    const deckStunned = selectCombatTextDeck(s, worldReg)!;
    expect(deckStunned.attackAction.label).toBe('跳过本合');
    const stunStep = step(s, { type: 'COMBAT_ATTACK' }, worldReg);
    const stunText = stunStep.textBlocks[0]?.spans.map((sp) => sp.text).join('') ?? '';
    expect(stunText).toContain('定身');
    expect(stunText).not.toContain('无法出招');
  });

  it('closes selectNextStepHint progression gaps and prioritizes them above permanent unresolved rumors', () => {
    const worldReg = loadWorldRegistry();
    const permanentRumor = {
      id: 'rumor_anping_well',
      text: '安平镇东老井常闻铁链异响，似有尘封秘宝。',
      status: 'active' as const,
    };

    const makeBase = (): ReturnType<typeof createNewGame> => {
      const s = createNewGame(
        { name: '行者', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10307 },
        worldReg,
      );
      s.currentNodeId = worldReg.balance.character.starter_node_id;
      s.player.potential = 5;
      s.rumors = [{ ...permanentRumor }];
      return s;
    };

    // 1) Completed active bounty -> beats permanent rumor
    const bountyDone = makeBase();
    bountyDone.player.skills['basic_sword'] = { level: 10, progress: 0 };
    bountyDone.player.skills['skill_guiyuan_force'] = { level: 10, progress: 0 };
    bountyDone.player.equippedSkills.force = 'skill_guiyuan_force';
    bountyDone.player.maxfp = 300;
    bountyDone.player.fp = 300;
    const dBounty = derivePlayerStats(bountyDone.player, worldReg);
    bountyDone.player.fullHp = dBounty.fullHp;
    bountyDone.player.maxhp = dBounty.fullHp;
    bountyDone.player.hp = dBounty.fullHp;
    bountyDone.activeBounty = {
      id: 'bounty_test_1',
      track: 'righteous',
      issuerNpcId: 'npc_anping_chen_butou',
      targetNodeId: 'anping_north_road',
      targetNodeName: '北郊林道',
      targetName: '采花贼',
      targetTitle: '江洋大盗',
      enemyId: 'bounty_enemy_test',
      scaledExp: 500,
      scaledHp: 200,
      scaledAtk: 15,
      scaledPdef: 8,
      scaledStr: 20,
      scaledAgi: 20,
      scaledInt: 20,
      scaledBon: 20,
      scaledEffLv: 20,
      rewardGold: 40,
      rewardExp: 120,
      rewardPot: 80,
      moralsDelta: 2,
      status: 'completed',
    };
    const bountyHint = selectNextStepHint(bountyDone, worldReg);
    expect(bountyHint).toContain('悬赏已完成');
    expect(bountyHint).toContain('陈捕头');
    expect(bountyHint).not.toContain('老井');

    // 2) Basic skills learned but NO non-basic force skill -> guides to learn inner force to unlock meditation
    const noForceYet = makeBase();
    noForceYet.player.skills['basic_force'] = { level: 8, progress: 0 };
    noForceYet.player.skills['basic_sword'] = { level: 8, progress: 0 };
    const noForceHint = selectNextStepHint(noForceYet, worldReg);
    expect(noForceHint).toContain('门派内功');
    expect(noForceHint).toContain('归元吐纳功');
    expect(noForceHint).toContain('打坐修内');
    expect(noForceHint).not.toContain('老井');

    // 3) Learned non-basic force skill but NOT equipped -> guides to equip in 武学 then free meditate
    const unequippedForce = makeBase();
    unequippedForce.player.skills['basic_force'] = { level: 10, progress: 0 };
    unequippedForce.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    unequippedForce.player.equippedSkills.force = null;
    const unequippedHint = selectNextStepHint(unequippedForce, worldReg);
    expect(unequippedHint).toContain('归元吐纳功');
    expect(unequippedHint).toContain('武学');
    expect(unequippedHint).toContain('打坐');
    expect(unequippedHint).not.toContain('老井');

    // 4) Unaffiliated player with solid starter foundation (exp >= 800 or martial lv >= 20) -> guides out of town to seek sects
    const leaveTown = makeBase();
    leaveTown.player.skills['basic_force'] = { level: 20, progress: 0 };
    leaveTown.player.skills['skill_guiyuan_force'] = { level: 20, progress: 0 };
    leaveTown.player.equippedSkills.force = 'skill_guiyuan_force';
    const dLeave = derivePlayerStats(leaveTown.player, worldReg);
    leaveTown.player.maxfp = dLeave.fullFp;
    leaveTown.player.fp = dLeave.fullFp;
    const dLeaveAfter = derivePlayerStats(leaveTown.player, worldReg);
    leaveTown.player.fullHp = dLeaveAfter.fullHp;
    leaveTown.player.maxhp = dLeaveAfter.fullHp;
    leaveTown.player.hp = dLeaveAfter.fullHp;
    leaveTown.player.exp = 900;
    const leaveHint = selectNextStepHint(leaveTown, worldReg);
    expect(leaveHint).toContain('出镇');
    expect(leaveHint).toContain('拜师');
    expect(leaveHint).toContain('江湖总览');
    expect(leaveHint).not.toContain('老井');

    // Already outside starter town -> omits redundant '出镇'
    const starterRegionId = worldReg.getRegionForNode(
      worldReg.balance.character.starter_node_id,
    )?.region_id;
    const outsideNode = worldReg.nodes.find(
      (n) => worldReg.getRegionForNode(n.id)?.region_id !== starterRegionId,
    )!;
    const outsideTown = cloneState(leaveTown);
    outsideTown.currentNodeId = outsideNode.id;
    const outsideHint = selectNextStepHint(outsideTown, worldReg);
    expect(outsideHint).not.toContain('出镇');
    expect(outsideHint).toContain('拜师');
    expect(outsideHint).toContain('江湖总览');
  });

  it('closes Wave 1 CR P1/P2 findings: honest evil-bounty gate, zero phantom condense on injured autoRecover, and maxfp/heal_pct effectBrief', () => {
    const worldReg = loadWorldRegistry();
    const s = createNewGame(
      { name: '清源', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10308 },
      worldReg,
    );

    // [V103-W1-D1-01] Evil bounty gate never gives false '击败正道可降道德' advice
    const evilIssuer = worldReg.npcs.find((n) => n.bounty_board === 'evil')!;
    expect(evilIssuer).toBeDefined();
    s.player.morals = 150;
    const evilElig = getBountyEligibility(s, evilIssuer, worldReg);
    expect(evilElig.canAccept).toBe(false);
    expect(evilElig.disabledReason).toContain('仅限身入邪途者承接');
    expect(evilElig.disabledReason).not.toContain('击败正道可降道德');

    // [V103-W1-D1-02] Injured + maxfp===0 autoRecover guides to 金创药/客栈休息 with zero phantom '潜能修内'
    const sInj = cloneState(s);
    sInj.currentNodeId = 'anping_wuguan';
    sInj.player.skills['basic_force'] = { level: 20, progress: 0 };
    sInj.player.skills['skill_guiyuan_force'] = { level: 10, progress: 0 };
    sInj.player.equippedSkills.force = 'skill_guiyuan_force';
    sInj.player.maxfp = 0;
    sInj.player.fp = 0;
    sInj.player.maxhp = Math.max(10, sInj.player.fullHp - 20);
    sInj.player.hp = sInj.player.maxhp;
    const autoRec = step(sInj, { type: 'AUTO_RECOVER' }, worldReg);
    expect(autoRec.accepted).toBe(false);
    expect(autoRec.rejectReason).toContain('金创药');
    expect(autoRec.rejectReason).not.toContain('潜能修内');
    const restPreview = selectRestMenuPreview(sInj, worldReg);
    expect(restPreview.autoRecover.enabled).toBe(false);
    expect(restPreview.autoRecover.disabledReason).toContain('金创药');
    expect(restPreview.autoRecover.disabledReason).not.toContain('潜能修内');

    // [V103-W1-D1-03] & P2: maxfp pill (九转培元丹) shows 内力上限+80, dual-heal pill shows 疗内外伤X%
    const maxFpPill = worldReg.items.find((it) =>
      it.use_effects?.some((e) => e.type === 'add_stat' && e.key === 'maxfp' && e.delta > 0),
    )!;
    const dualHealPill = worldReg.items.find(
      (it) =>
        it.use_effects?.some((e) => e.type === 'heal_pct' && e.target === 'hp') &&
        it.use_effects?.some((e) => e.type === 'heal_pct' && e.target === 'maxhp'),
    )!;
    expect(maxFpPill).toBeDefined();
    expect(dualHealPill).toBeDefined();
    giveItemInPlace(s, maxFpPill.id, 1, worldReg);
    giveItemInPlace(s, dualHealPill.id, 1, worldReg);
    const inv = selectInventoryTextList(s, worldReg);
    const maxFpBrief = inv.items.find((i) => i.itemId === maxFpPill.id)?.effectBrief ?? '';
    expect(maxFpBrief).toContain('内力上限+80');
    expect(maxFpBrief).toContain('内力+80');
    const dualHealBrief = inv.items.find((i) => i.itemId === dualHealPill.id)?.effectBrief ?? '';
    expect(dualHealBrief).toContain('疗内外伤');
    expect(dualHealBrief).not.toContain('内外伤+');
  });
});
