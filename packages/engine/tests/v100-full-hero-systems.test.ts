import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
  type ContentRegistry,
} from '@wuxia/content-schema';
import { describe, expect, it } from 'vitest';
import {
  BOUNTY_EVIL_COMPLETED_VAR_KEY,
  BOUNTY_GOLD_CAP,
  BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY,
  CUSTOM_WEAPON_ITEM_ID,
  ENGINE_VERSION,
  FORGE_MIN_EXP,
  MAX_WXM1_LENGTH,
  REFORGE_EXP_CAP,
  REFORGE_GOLD_CAP,
  buildBountyTargetNpc,
  chooseBestCombatDecision,
  cloneState,
  computeEndingEpitaph,
  computeReforgeRequirements,
  createNewGame,
  decodeSaveCode,
  deriveNpcCombatProfile,
  derivePlayerStats,
  deserializeSaveEnvelope,
  encodeSaveCode,
  evaluateCondition,
  explainConditions,
  formatCustomWeaponDisplayName,
  parseTextCommand,
  reconcileStateWithRegistry,
  resolveCombatEffectiveEnemyProfile,
  resolvePlayerItemDef,
  selectBestLoadout,
  selectCharacterTextSheet,
  selectCombatTextDeck,
  selectEndingSummary,
  selectFlyAnchorsTextList,
  selectInventoryTextList,
  selectJournalTextList,
  selectNpcTextSheet,
  sha256Hex,
  step,
  stepBatch,
  summarizeCombatStatuses,
  validateCustomWeaponBaseName,
  type GameState,
} from '../src/index.js';
import { createMockBundle } from './fixtures.js';

function createV100TestBundle(): ContentBundle {
  const bundle = createMockBundle();

  // Add a dangerous indoor node (outdoor: false, safe_zone: false) to test fly_anchor takeoff restriction
  const dangerIndoor = {
    id: 'node_cave',
    name: '阴风暗窟',
    region_id: 'reg_valley',
    outdoor: false,
    safe_zone: false,
    desc: '潮湿逼仄的暗窟，头顶石壁低矮。',
    inline_inspectables: [],
    exits: [{ dir: 'out' as const, target: 'node_north', label: '出·北山荒径' }],
    npcs: [],
  };
  bundle.nodes.find((n) => n.id === 'node_north')!.exits.push({
    dir: 'enter',
    target: 'node_cave',
    label: '进·暗窟',
  });
  bundle.nodes.push(dangerIndoor);
  if (bundle.regions[0]!.nodes !== bundle.nodes) {
    bundle.regions[0]!.nodes.push(dangerIndoor);
  }

  // Add v1.0.0 declarative NPC roles: righteous bounty board, evil bounty board, forge smith, 2nd-gen master, master/boss AI
  const mentor = bundle.npcs.find((n) => n.id === 'npc_mentor')!;
  mentor.bounty_board = 'righteous';
  mentor.forge_smith = true;
  mentor.teachable_skills.push({
    skill_id: 'skill_palm_art',
    max_level: 80,
    condition: { type: 'sect', op: '==', value: 'sect_test_power' },
  });

  const guard = bundle.npcs.find((n) => n.id === 'npc_neutral_guard')!;
  guard.bounty_board = 'evil';

  const boss = bundle.npcs.find((n) => n.id === 'npc_boss')!;
  boss.ai_profile = 'boss';
  boss.combat_stats.hp = 12_000;
  boss.combat_stats.maxhp = 12_000;
  boss.combat_stats.full_hp = 12_000;
  boss.combat_stats.skill_levels['skill_boss_palm'] = 120;
  boss.combat_stats.skill_levels['skill_phantom_dodge'] = 120;
  boss.combat_stats.equipped_skills.unarmed = 'skill_boss_palm';
  boss.combat_stats.equipped_skills.dodge = 'skill_phantom_dodge';

  // Add v1.0.0 skills: posture dodge, posture force, 6-hit conditional sword, Red Lotus HP passive, Huajian face passive, Evil lifesteal passive, Boss palm with disarm+poison
  bundle.skills.push(
    {
      id: 'skill_phantom_dodge',
      name: '幻影迷踪步',
      desc: '身形化影，闪避倍增。',
      slot_category: 'dodge',
      weapon_type: null,
      is_basic: false,
      required_basic: 'skill_basic_dodge',
      parry_requires_matching_attack: false,
      combat_modifiers: { kf_ap: 0, kf_dp: 25, kf_pp: 0, kf_damage: 0, kf_force: 0 },
      practice_constraints: { allow_practice: true, require_no_internal_injury: true, require_maxfp_ratio: 10 },
      actives: [
        {
          id: 'act_phantom_stance',
          name: '幻影身法',
          desc: '凝神化出残影，持续 2 回合。',
          kind: 'martial',
          consumes_turn: false,
          unlock_level: 10,
          fp_cost: 20,
          mp_cost: 0,
          cooldown_rounds: 3,
          hits: 0,
          hit_bonus: 0,
          damage_multiplier: 0,
          flat_damage_bonus: 0,
          status_effects: [{ target: 'self', kind: 'phantom_dodge', delta: 40, duration_rounds: 2 }],
          self_stun_rounds: 0,
          cast_prose: '{attacker}足踏奇步，身形骤然化作数道残影！',
        },
      ],
    },
    {
      id: 'skill_lotus_body',
      name: '赤莲护元功',
      desc: '年长气厚则血上限倍增。',
      slot_category: 'force',
      weapon_type: null,
      is_basic: false,
      required_basic: 'skill_basic_force',
      parry_requires_matching_attack: false,
      hp_cap_bonus: { min_level: 80, min_age: 20, divisor: 10 },
      combat_modifiers: { kf_ap: 0, kf_dp: 0, kf_pp: 5, kf_damage: 0, kf_force: 20 },
      practice_constraints: { allow_practice: false, require_no_internal_injury: true, require_maxfp_ratio: 0 },
      actives: [
        {
          id: 'act_iron_wall',
          name: '金钟护体',
          desc: '催动内气护体加攻。',
          kind: 'martial',
          consumes_turn: true,
          unlock_level: 10,
          fp_cost: 25,
          mp_cost: 0,
          cooldown_rounds: 3,
          hits: 0,
          hit_bonus: 0,
          damage_multiplier: 0,
          flat_damage_bonus: 0,
          status_effects: [
            { target: 'self', kind: 'pdef', delta: 35, duration_rounds: 2 },
            { target: 'self', kind: 'atk', delta: 15, duration_rounds: 2 },
          ],
          self_stun_rounds: 0,
          cast_prose: '{attacker}沉气运功，周身护体罡气陡升！',
        },
      ],
    },
    {
      id: 'skill_youth_face',
      name: '驻颜清心录',
      desc: '每十级增一点容貌。',
      slot_category: 'knowledge',
      weapon_type: null,
      is_basic: false,
      required_basic: 'skill_basic_force',
      parry_requires_matching_attack: false,
      passive_stat_bonus: { stat: 'face', divisor: 10 },
      combat_modifiers: { kf_ap: 0, kf_dp: 0, kf_pp: 0, kf_damage: 0, kf_force: 10 },
      practice_constraints: { allow_practice: false, require_no_internal_injury: true, require_maxfp_ratio: 0 },
      actives: [],
    },
    {
      id: 'skill_blood_sutra',
      name: '赤煞残经',
      desc: '普攻命中汲取气血。',
      slot_category: 'knowledge',
      weapon_type: null,
      is_basic: false,
      required_basic: 'skill_basic_force',
      parry_requires_matching_attack: false,
      passive_lifesteal: { min_level: 10, level_divisor: 400, max_ratio: 0.3 },
      combat_modifiers: { kf_ap: 0, kf_dp: 0, kf_pp: 0, kf_damage: 0, kf_force: 25 },
      practice_constraints: { allow_practice: false, require_no_internal_injury: true, require_maxfp_ratio: 0 },
      actives: [],
    },
    {
      id: 'skill_plum_sword',
      name: '凌雪梅花剑',
      desc: '持寒梅信物可施六连剑。',
      slot_category: 'weapon',
      weapon_type: 'sword',
      damage_category: 'pierce',
      is_basic: false,
      required_basic: 'skill_basic_sword',
      parry_requires_matching_attack: true,
      combat_modifiers: { kf_ap: 20, kf_dp: 5, kf_pp: 12, kf_damage: 30, kf_force: 15 },
      practice_constraints: { allow_practice: true, require_no_internal_injury: true, require_maxfp_ratio: 10 },
      actives: [
        {
          id: 'act_six_plum',
          name: '六瓣落梅',
          desc: '四剑连发，携信物化作六剑。',
          kind: 'martial',
          consumes_turn: true,
          unlock_level: 20,
          fp_cost: 30,
          mp_cost: 0,
          cooldown_rounds: 2,
          hits: 4,
          bonus_hits_when: {
            condition: { type: 'has_key_item', item_id: 'item_key_token' },
            bonus_hits: 2,
          },
          hit_bonus: 40,
          damage_multiplier: 0.7,
          flat_damage_bonus: 10,
          ignore_pdef_pct: 0.35,
          internal_injury_mode: 'guaranteed',
          fp_drain: 20,
          self_hp_cost_pct: 0.05,
          lifesteal_pct: 0.15,
          status_effects: [
            { target: 'enemy', kind: 'disarm', duration_rounds: 2 },
            { target: 'enemy', kind: 'poison', delta: 18, duration_rounds: 2 },
          ],
          self_stun_rounds: 0,
          cast_prose: '{attacker}剑影纷飞，如寒梅落雪连斩{target}{part}！',
        },
      ],
    },
    {
      id: 'skill_boss_palm',
      name: '夺兵毒掌',
      desc: '刚猛阴毒的掌法，命中可夺敌兵刃并下毒。',
      slot_category: 'unarmed',
      weapon_type: null,
      damage_category: 'blunt',
      is_basic: false,
      required_basic: 'skill_basic_unarmed',
      parry_requires_matching_attack: true,
      combat_modifiers: { kf_ap: 25, kf_dp: 0, kf_pp: 15, kf_damage: 25, kf_force: 25 },
      practice_constraints: { allow_practice: true, require_no_internal_injury: true, require_maxfp_ratio: 10 },
      actives: [
        {
          id: 'act_boss_disarm_poison',
          name: '锁腕夺兵',
          desc: '夺兵兼施寒毒。',
          kind: 'martial',
          consumes_turn: true,
          unlock_level: 20,
          fp_cost: 20,
          mp_cost: 0,
          cooldown_rounds: 2,
          hits: 1,
          hit_bonus: 50,
          damage_multiplier: 1.2,
          flat_damage_bonus: 10,
          status_effects: [
            { target: 'enemy', kind: 'disarm', duration_rounds: 2 },
            { target: 'enemy', kind: 'poison', delta: 22, duration_rounds: 2 },
          ],
          self_stun_rounds: 0,
          cast_prose: '{attacker}反扣手腕，一招「锁腕夺兵」袭向{target}！',
        },
      ],
    },
  );

  // Add manual item & antidote item
  bundle.items.push(
    {
      id: 'item_manual_plum',
      name: '寒梅剑谱',
      desc: '手抄江湖奇书，可研读凌雪梅花剑。',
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
      manual_skills: [{ skill_id: 'skill_plum_sword', max_level: 80, min_literacy: 10 }],
    },
    {
      id: 'item_antidote_pill',
      name: '清心解毒丹',
      desc: '化解战中剧毒。',
      type: 'medicine',
      key_item: false,
      stackable: true,
      price: 50,
      droppable: true,
      sellable: true,
      burnable: true,
      usable_in_combat: true,
      usable_out_of_combat: false,
      consumable: true,
      use_effects: [
        { type: 'clear_combat_status', status: 'poison' },
        { type: 'narrative', text: '清凉药气游走周身，体内毒素顿时消散。' },
      ],
    },
  );

  // Add dialogue choices for join_sect + teacher check + trigger_ending
  const dlg = bundle.dialogues.find((d) => d.id === 'dlg_mentor')!;
  dlg.nodes.start!.choices.push(
    {
      id: 'ch_join_power',
      label: '拜入刚猛宗',
      end: true,
      effects: [{ type: 'join_sect', sect_id: 'sect_test_power', teacher_id: 'npc_mentor' }],
    },
    {
      id: 'ch_teacher_only',
      label: '聆听师尊教诲',
      end: true,
      visibility_condition: { type: 'teacher', op: '==', value: 'npc_mentor' },
      effects: [{ type: 'narrative', text: '林教头颔首道：既为吾徒，当勤修不辍。' }],
    },
    {
      id: 'ch_trigger_ending',
      label: '归墟证道',
      end: true,
      effects: [
        {
          type: 'trigger_ending',
          ending_id: 'ending_righteous',
          title: '正道归墟·大侠传',
          summary: '你平定九州风波，侠名留世。',
        },
      ],
    },
  );

  return bundle;
}

function createV100Registry(): ContentRegistry {
  return createContentRegistry(
    assertValidContentBundle(createV100TestBundle(), { strictPureWuxiaGates: false }),
  );
}

function makeTestState(seed: number, reg: ContentRegistry): GameState {
  return createNewGame(
    {
      name: '沈青霜',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed,
    },
    reg,
  );
}

describe('v1.0.0 Full Hero Altar 8 Core Systems', () => {
  it('1) Sects & teacher hierarchy: join_sect, teacher condition, anti-cutoff 1st-gen sect teaching, CharacterSheetVM', () => {
    const reg = createV100Registry();
    let s = makeTestState(1001, reg);
    expect(evaluateCondition(s, { type: 'teacher', op: '==', value: 'none' }, reg)).toBe(true);
    expect(explainConditions(s, { type: 'teacher', op: '==', value: 'npc_mentor' }, reg)[0]?.label).toContain('林教头');

    // Join sect via dialogue
    s = step(s, { type: 'TALK_NPC', npcId: 'npc_mentor' }, reg).nextState;
    s = step(s, { type: 'ADVANCE_DIALOGUE' }, reg).nextState;
    const joined = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'ch_join_power' }, reg);
    expect(joined.accepted).toBe(true);
    s = joined.nextState;
    expect(s.player.sectId).toBe('sect_test_power');
    expect(s.player.teacherId).toBe('npc_mentor');
    expect(evaluateCondition(s, { type: 'teacher', op: '==', value: 'npc_mentor' }, reg)).toBe(true);

    // Upgrade to 2nd-gen master while keeping sect -> 1st-gen mentor's sect-locked skill stays learnable!
    s.player.teacherId = 'npc_neutral_guard';
    s.player.exp = 10_000;
    s.player.potential = 50;
    const learnRes = step(s, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_palm_art' }, reg);
    expect(learnRes.accepted).toBe(true);

    const sheet = selectCharacterTextSheet(learnRes.nextState, reg);
    expect(sheet.sectName).toBe('刚猛宗');
    expect(sheet.teacherName).toBe('店小二');
    expect(sheet.moralsHint).toContain('悬赏');
  });

  it('2) Light-foot fly (FLY_TO_ANCHOR [ENG-V100-04]): visited unlock, safe indoor takeoff OK, danger indoor blocked, clears previousNodeId', () => {
    const reg = createV100Registry();
    let s = makeTestState(1002, reg);
    s.player.skills['skill_basic_dodge'] = { level: 80, progress: 0 };
    s.player.maxfp = 500;
    s.player.fp = 500;

    // Unvisited anc_north is hidden and rejected
    expect(selectFlyAnchorsTextList(s, reg).map((a) => a.anchorId)).toEqual(['anc_hub']);
    expect(step(s, { type: 'FLY_TO_ANCHOR', anchorId: 'anc_north' }, reg).accepted).toBe(false);

    // Visit node_north -> anc_north unlocks; move into safe indoor node_east -> CAN take off!
    s = step(s, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
    s = step(s, { type: 'MOVE', targetNodeId: 'node_hub' }, reg).nextState;
    s = step(s, { type: 'MOVE', targetNodeId: 'node_east' }, reg).nextState;
    expect(reg.getNode('node_east')?.outdoor).toBe(false);
    expect(reg.getNode('node_east')?.safe_zone).toBe(true);

    const anchorsFromSafeIndoor = selectFlyAnchorsTextList(s, reg);
    expect(anchorsFromSafeIndoor.find((a) => a.anchorId === 'anc_north')?.enabled).toBe(true);

    const flyRes = step(s, { type: 'FLY_TO_ANCHOR', anchorId: 'anc_north' }, reg);
    expect(flyRes.accepted).toBe(true);
    s = flyRes.nextState;
    expect(s.currentNodeId).toBe('node_north');
    expect(s.previousNodeId).toBeNull();
    expect(s.player.fp).toBe(300);
    expect(step(s, { type: 'GO_BACK' }, reg).accepted).toBe(false);

    // Move into dangerous indoor node_cave -> CANNOT take off!
    s = step(s, { type: 'MOVE', targetNodeId: 'node_cave' }, reg).nextState;
    expect(selectFlyAnchorsTextList(s, reg).every((a) => !a.enabled)).toBe(true);
    const badFly = step(s, { type: 'FLY_TO_ANCHOR', anchorId: 'anc_hub' }, reg);
    expect(badFly.accepted).toBe(false);
    expect(badFly.rejectReason).toContain('险境室内');
  });

  it('3) Free-practitioner manual study (STUDY_MANUAL): literacy gate, manualActions[], auto-joins free_practitioner_sect_id', () => {
    const reg = createV100Registry();
    let s = makeTestState(1003, reg);
    s.inventory.push({ itemId: 'item_manual_plum', quantity: 1 });
    s.player.exp = 50_000;
    s.player.potential = 200;

    // Literacy < 10 blocked in both VM & command
    const invBefore = selectInventoryTextList(s, reg);
    const manualRow = invBefore.items.find((i) => i.itemId === 'item_manual_plum');
    expect(manualRow?.manualActions?.[0]?.canStudy).toBe(false);
    expect(manualRow?.manualActions?.[0]?.willJoinFreePractitioner).toBe(true);
    expect(step(s, { type: 'STUDY_MANUAL', itemId: 'item_manual_plum' }, reg).accepted).toBe(false);

    // Raise literacy >= 10 -> studying auto-joins free_practitioner_sect_id and levels up skill!
    s.player.skills['skill_literacy'] = { level: 20, progress: 0 };
    const invReady = selectInventoryTextList(s, reg);
    expect(invReady.items.find((i) => i.itemId === 'item_manual_plum')?.manualActions?.[0]?.canStudy).toBe(true);

    const studyRes = step(s, { type: 'STUDY_MANUAL', itemId: 'item_manual_plum', maxSteps: 10 }, reg);
    expect(studyRes.accepted).toBe(true);
    s = studyRes.nextState;
    expect(s.player.sectId).toBe(reg.naming.free_practitioner_sect_id);
    expect(s.player.skills['skill_plum_sword']?.level ?? 0).toBeGreaterThanOrEqual(1);
  });

  it('4) Deep combat statuses, 3-slot actives, 0-hit posture, 6-hit bonus, disarm fallback, poison+antidote, parry 0-side-effect, Boss AI & auto.ts ([V1-REC-04], [ENG-V100-05])', () => {
    const reg = createV100Registry();
    let s = makeTestState(1004, reg);
    s.player.exp = 1_000_000;
    s.player.maxfp = 2000;
    s.player.fp = 2000;
    s.player.fpPlus = 30;
    s.player.skills['skill_basic_sword'] = { level: 120, progress: 0 };
    s.player.skills['skill_plum_sword'] = { level: 100, progress: 0 };
    s.player.skills['skill_basic_dodge'] = { level: 120, progress: 0 };
    s.player.skills['skill_phantom_dodge'] = { level: 80, progress: 0 };
    s.player.skills['skill_basic_force'] = { level: 120, progress: 0 };
    s.player.skills['skill_lotus_body'] = { level: 80, progress: 0 };
    s.player.skills['skill_basic_unarmed'] = { level: 100, progress: 0 };
    s.player.skills['skill_palm_art'] = { level: 80, progress: 0 };
    s.player.equippedSkills = {
      unarmed: 'skill_palm_art',
      weapon: 'skill_plum_sword',
      dodge: 'skill_phantom_dodge',
      force: 'skill_lotus_body',
      parry: 'skill_plum_sword',
      magic: null,
    };
    s.inventory.push({ itemId: 'item_iron_sword', quantity: 1 });
    s.inventory.push({ itemId: 'item_antidote_pill', quantity: 2 });
    s.player.equippedGear.weapon = 'item_iron_sword';
    s.keyCollectibles.push('item_key_token'); // activates +2 bonus hits -> 6 hits!
    const derived4 = derivePlayerStats(s.player, reg);
    s.player.fullHp = derived4.fullHp;
    s.player.maxhp = derived4.fullHp;
    s.player.hp = derived4.fullHp;

    // Move to boss lair & start duel
    s = step(s, { type: 'TELEPORT', targetNodeId: 'node_boss_lair' }, reg).nextState;
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_boss', mode: 'duel' }, reg).nextState;
    expect(s.activeCombat).not.toBeNull();

    // 3-slot actives ALL appear in deck: weapon (act_six_plum), dodge (act_phantom_stance), force (act_iron_wall)
    const deck = selectCombatTextDeck(s, reg)!;
    const deckIds = deck.specials.map((sp) => sp.activeId);
    expect(deckIds).toContain('act_six_plum');
    expect(deckIds).toContain('act_phantom_stance');
    expect(deckIds).toContain('act_iron_wall');

    // Cast 0-hit free posture move (act_phantom_stance): spends ONLY fp_cost (20), NEVER fpPlus (30), emits 'posture' beat!
    const fpBeforePosture = s.player.fp;
    const postureRes = step(s, { type: 'COMBAT_SPECIAL', activeId: 'act_phantom_stance' }, reg);
    expect(postureRes.accepted).toBe(true);
    s = postureRes.nextState;
    expect(s.player.fp).toBe(fpBeforePosture - 20);
    expect(postureRes.textBlocks[0]?.beats?.some((b) => b.beatKind === 'posture')).toBe(true);
    expect(summarizeCombatStatuses(s.activeCombat?.activeStatuses, 'player').phantomDodge).toBe(true);

    // Cast 6-hit bonus move (act_six_plum) -> 6 segments executed!
    const sixRes = step(s, { type: 'COMBAT_SPECIAL', activeId: 'act_six_plum' }, reg);
    expect(sixRes.accepted).toBe(true);
    const playerTurnEvents = sixRes.events.filter((e) => e.type === 'COMBAT_TURN' && e.actor === 'player');
    expect(playerTurnEvents.length).toBe(6);
    s = sixRes.nextState;

    // Antidote works at 100% FULL HP when poisoned, and rejects when NOT poisoned!
    s.player.hp = s.player.maxhp;
    s.activeCombat!.activeStatuses = [
      { id: 'player:poison', side: 'player', kind: 'poison', delta: 20, remainingRounds: 2 },
      { id: 'player:disarm', side: 'player', kind: 'disarm', delta: 0, remainingRounds: 2 },
    ];
    s.activeCombat!.usedItemThisRound = false;

    // While disarmed: weapon stays in player.equippedGear.weapon, weapon actives disabled with plain reason, auto.ts never picks weapon active!
    expect(s.player.equippedGear.weapon).toBe('item_iron_sword');
    const disarmedDeck = selectCombatTextDeck(s, reg)!;
    const plumEntry = disarmedDeck.specials.find((sp) => sp.activeId === 'act_six_plum');
    expect(plumEntry?.enabled).toBe(false);
    expect(plumEntry?.disabledReason).toContain('已缴械');
    expect(step(s, { type: 'COMBAT_SPECIAL', activeId: 'act_six_plum' }, reg).accepted).toBe(false);

    // auto.ts when poisoned & low HP -> soft_pause (NEVER auto-consumes antidote!)
    const lowHpPoisonState = cloneState(s);
    lowHpPoisonState.player.hp = Math.floor(lowHpPoisonState.player.maxhp * 0.4);
    const autoDec = chooseBestCombatDecision(lowHpPoisonState, reg);
    expect(autoDec.kind).toBe('soft_pause');

    // Manual antidote succeeds at 100% HP and clears poison
    const cureRes = step(s, { type: 'COMBAT_USE_ITEM', itemId: 'item_antidote_pill' }, reg);
    expect(cureRes.accepted).toBe(true);
    s = cureRes.nextState;
    expect(summarizeCombatStatuses(s.activeCombat?.activeStatuses, 'player').poisonDamagePerRound).toBe(0);

    // Second antidote when NOT poisoned is rejected (AUD-14)!
    s.activeCombat!.usedItemThisRound = false;
    expect(step(s, { type: 'COMBAT_USE_ITEM', itemId: 'item_antidote_pill' }, reg).accepted).toBe(false);

    // Verify Boss AI executes active moves and records enemyCooldowns
    let bossUsedSpecial = false;
    let cur = cloneState(s);
    cur.activeCombat!.activeStatuses = [];
    for (let i = 0; i < 6 && cur.activeCombat; i += 1) {
      cur.player.hp = cur.player.maxhp;
      const r = step(cur, { type: 'COMBAT_ATTACK' }, reg);
      cur = r.nextState;
      if (cur.activeCombat?.enemyCooldowns && Object.keys(cur.activeCombat.enemyCooldowns).length > 0) {
        bossUsedSpecial = true;
        break;
      }
    }
    expect(bossUsedSpecial).toBe(true);

    // Verify PARRY ZERO-SIDE-EFFECT REDLINE across seeds: when every hit is parried, ZERO enemy status/stun/drain/lifesteal!
    let verifiedParrySample = false;
    for (let seed = 1; seed <= 80 && !verifiedParrySample; seed += 1) {
      let ps = makeTestState(seed, reg);
      ps.player.exp = 100;
      ps.player.maxfp = 500;
      ps.player.fp = 500;
      ps.player.hp = 50;
      ps.player.maxhp = 200;
      ps.player.skills['skill_basic_sword'] = { level: 30, progress: 0 };
      ps.player.skills['skill_plum_sword'] = { level: 30, progress: 0 };
      ps.player.skills['skill_blood_sutra'] = { level: 100, progress: 0 };
      ps.player.equippedSkills.weapon = 'skill_plum_sword';
      ps.inventory.push({ itemId: 'item_iron_sword', quantity: 1 });
      ps.player.equippedGear.weapon = 'item_iron_sword';
      ps = step(ps, { type: 'TELEPORT', targetNodeId: 'node_boss_lair' }, reg).nextState;
      ps = step(ps, { type: 'START_COMBAT', npcId: 'npc_boss', mode: 'duel' }, reg).nextState;
      if (!ps.activeCombat) continue;
      ps.activeCombat.activeStatuses = [];
      ps.activeCombat.enemyCooldowns = { act_phantom_stance: 5, act_boss_disarm_poison: 5 };
      ps.activeCombat.enemyFpPlus = 0;
      ps.player.fullHp = 2000;
      ps.player.maxhp = 2000;
      ps.player.hp = 1500;
      const beforeEnemyFp = ps.activeCombat.enemyFp;
      const atkRes = step(ps, { type: 'COMBAT_ATTACK' }, reg);
      const firstPlayerEvt = atkRes.events.find((e) => e.type === 'COMBAT_TURN' && e.actor === 'player');
      if (firstPlayerEvt && firstPlayerEvt.type === 'COMBAT_TURN' && firstPlayerEvt.outcome === 'parry') {
        verifiedParrySample = true;
        expect(firstPlayerEvt.internalInjury).toBe(0);
        // Right after player's parried strike: ZERO passive lifesteal heal (actorHp === 1500)!
        const playerTurnBlock = atkRes.textBlocks.find((b) => b.kind === 'combat_turn');
        expect(playerTurnBlock?.frameSnapshot?.actorHp).toBe(1500);
        expect(atkRes.nextState.activeCombat).not.toBeNull();
        expect(atkRes.nextState.activeCombat?.enemyFp).toBe(beforeEnemyFp);
        const enemyStatuses = (atkRes.nextState.activeCombat?.activeStatuses ?? []).filter(
          (st) => st.side === 'enemy',
        );
        expect(enemyStatuses).toHaveLength(0);
      }
    }
    expect(verifiedParrySample).toBe(true);
  });

  it('5) Three sect/evil passives: hp_cap_bonus (preserved on aging/meditate), face_bonus, passive_lifesteal (<= 0.30)', () => {
    const reg = createV100Registry();
    const s = makeTestState(1005, reg);
    s.player.age = 20;
    s.player.baseBon = 20;
    s.player.skills['skill_lotus_body'] = { level: 80, progress: 0 }; // floor(80*20/10) = +160 fullHp!
    s.player.skills['skill_youth_face'] = { level: 100, progress: 0 }; // +10 face!
    s.player.skills['skill_blood_sutra'] = { level: 200, progress: 0 }; // min(0.30, 200/400) = 0.30!

    const d = derivePlayerStats(s.player, reg);
    expect(d.sectHpBonus).toBe(160);
    expect(d.fullHp).toBe(100 + (20 - 14) * 20 + 160);
    expect(d.facePassiveBonus).toBe(10);
    expect(d.passiveLifestealRatio).toBeCloseTo(0.3, 5);

    const sheet = selectCharacterTextSheet(s, reg);
    expect(sheet.sectPassives?.some((p) => p.includes('气血上限 +160'))).toBe(true);
    expect(sheet.sectPassives?.some((p) => p.includes('容貌 +10'))).toBe(true);
    expect(sheet.sectPassives?.some((p) => p.includes('普攻吸血 30%'))).toBe(true);

    // Preserved across batch meditate breakthrough!
    s.player.skills['skill_basic_force'] = { level: 60, progress: 0 };
    s.player.equippedSkills.force = 'skill_lotus_body';
    s.player.exp = 200_000;
    s.player.fullHp = d.fullHp;
    s.player.maxhp = d.fullHp;
    s.player.hp = d.fullHp;
    const medRes = stepBatch(
      s,
      { kind: 'meditate_fp', granularity: 'one_step', maxSteps: 200 },
      { stopOnEncounter: true, stopOnBreakthrough: true },
      reg,
    );
    expect(medRes.nextState.player.fullHp).toBeGreaterThanOrEqual(d.fullHp);
  });

  it('6) Dual-track bounty (ACCEPT_BOUNTY / ABANDON_BOUNTY / CLAIM_BOUNTY): morals gates, 0 divide-by-zero, 25,000 gold cap, no 20-min timeout', () => {
    const reg = createV100Registry();
    let s = makeTestState(1006, reg);
    s.player.exp = 0; // Edge case: exp=0 must NOT divide by zero!
    s.player.morals = 165;

    // Righteous player can accept at npc_mentor, cannot accept evil board at npc_neutral_guard
    expect(selectNpcTextSheet(s, 'npc_mentor', reg)?.actions.some((a) => a.label === '接悬赏')).toBe(true);
    const accRes = step(s, { type: 'ACCEPT_BOUNTY', npcId: 'npc_mentor' }, reg);
    expect(accRes.accepted).toBe(true);
    s = accRes.nextState;
    expect(s.activeBounty).not.toBeNull();
    expect(s.activeBounty!.rewardGold).toBeGreaterThanOrEqual(40);
    expect(s.activeBounty!.rewardGold).toBeLessThanOrEqual(BOUNTY_GOLD_CAP);

    // Advance 3,600s (> 20 min) -> bounty MUST NOT expire or clear!
    s = step(s, { type: 'RESOLVE_IDLE', elapsedSec: 3600 }, reg).nextState;
    expect(s.activeBounty).not.toBeNull();

    // Travel to target node, defeat bounty target, return to issuer & claim!
    const targetNodeId = s.activeBounty!.targetNodeId;
    const enemyId = s.activeBounty!.enemyId;
    s = step(s, { type: 'TELEPORT', targetNodeId }, reg).nextState;
    s.player.skills['skill_basic_unarmed'] = { level: 120, progress: 0 };
    s.player.exp = 500_000;
    s = step(s, { type: 'START_COMBAT', npcId: enemyId, mode: 'duel' }, reg).nextState;
    for (let i = 0; i < 40 && s.activeCombat; i += 1) {
      s = step(s, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    expect(s.activeCombat).toBeNull();
    expect(s.activeBounty?.status).toBe('completed');

    s = step(s, { type: 'TELEPORT', targetNodeId: 'node_hub' }, reg).nextState;
    const goldBeforeClaim = s.player.gold;
    const claimRes = step(s, { type: 'CLAIM_BOUNTY', npcId: 'npc_mentor' }, reg);
    expect(claimRes.accepted).toBe(true);
    s = claimRes.nextState;
    expect(s.activeBounty).toBeNull();
    expect(s.player.gold).toBeGreaterThan(goldBeforeClaim);
    expect(s.vars['bounties_completed']).toBe(1);

    // Endgame huge exp (50,000,000) rewardGold MUST clamp strictly <= 25,000!
    s.player.exp = 50_000_000;
    s.player.morals = 90; // evil track!
    expect(step(s, { type: 'ACCEPT_BOUNTY', npcId: 'npc_mentor' }, reg).accepted).toBe(false);
    s = step(s, { type: 'MOVE', targetNodeId: 'node_east' }, reg).nextState;
    const evilAcc = step(s, { type: 'ACCEPT_BOUNTY', npcId: 'npc_neutral_guard' }, reg);
    expect(evilAcc.accepted).toBe(true);
    expect(evilAcc.nextState.activeBounty!.track).toBe('evil');
    expect(evilAcc.nextState.activeBounty!.rewardGold).toBeLessThanOrEqual(BOUNTY_GOLD_CAP);

    const abRes = step(evilAcc.nextState, { type: 'ABANDON_BOUNTY' }, reg);
    expect(abRes.accepted).toBe(true);
    expect(abRes.nextState.activeBounty).toBeNull();
  });

  it('7) Sword forge custom weapon (FORGE / REFORGE / RESOLVE) + resolvePlayerItemDef across all 6 sites ([V1-REC-02], [ENG-V100-03])', () => {
    const reg = createV100Registry();
    let s = makeTestState(1007, reg);
    s.player.exp = 200_000;
    s.player.gold = 300_000;
    s.player.skills['skill_basic_sword'] = { level: 100, progress: 0 };
    s.player.skills['skill_plum_sword'] = { level: 80, progress: 0 };

    // Invalid names rejected (too short, too long, ASCII, blocked IP substring)
    expect(step(s, { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'sword', baseName: '剑' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'sword', baseName: '五字太长剑' }, reg).accepted).toBe(false);
    expect(step(s, { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'sword', baseName: 'ab剑' }, reg).accepted).toBe(false);
    expect(
      step(s, {
        type: 'FORGE_CUSTOM_WEAPON',
        npcId: 'npc_mentor',
        weaponType: 'blade',
        baseName: String.fromCharCode(0x5c60, 0x9f99, 0x5200),
      }, reg).accepted,
    ).toBe(false);

    // Valid 2~4 Hanzi forge succeeds
    const forgeRes = step(
      s,
      { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'sword', baseName: '青霜剑' },
      reg,
    );
    expect(forgeRes.accepted).toBe(true);
    s = forgeRes.nextState;
    expect(s.player.customWeapon).not.toBeNull();
    const spec = s.player.customWeapon!;
    expect(spec.atk).toBeGreaterThanOrEqual(55);
    expect(spec.atk).toBeLessThanOrEqual(145);
    expect(Array.from(formatCustomWeaponDisplayName(spec)).length).toBeLessThanOrEqual(10);
    expect(s.player.equippedGear.weapon).toBe(CUSTOM_WEAPON_ITEM_ID);

    // Site 1-5 checks: resolvePlayerItemDef -> stats, inventory equippedEntries, auto loadout, drop protection
    expect(resolvePlayerItemDef(s.player, reg, CUSTOM_WEAPON_ITEM_ID)?.equip_stats?.atk).toBe(spec.atk);
    expect(derivePlayerStats(s.player, reg).atk).toBeGreaterThanOrEqual(spec.atk);
    expect(selectInventoryTextList(s, reg).equippedEntries?.some((e) => e.itemId === CUSTOM_WEAPON_ITEM_ID)).toBe(true);
    expect(selectBestLoadout(s, reg).slots.weapon).toBe('skill_plum_sword');
    expect(step(s, { type: 'DROP_ITEM', itemId: CUSTOM_WEAPON_ITEM_ID }, reg).accepted).toBe(false);

    // Site 6: reconcileStateWithRegistry preserves custom_weapon_player!
    const reconciled = reconcileStateWithRegistry(s, reg);
    expect(reconciled.player.equippedGear.weapon).toBe(CUSTOM_WEAPON_ITEM_ID);
    expect(reconciled.inventory.some((i) => i.itemId === CUSTOM_WEAPON_ITEM_ID)).toBe(true);

    // Crash-safe reforge: pendingCustomWeapon survives save/reload & caps at 900k exp / 180k gold
    expect(computeReforgeRequirements(99)).toEqual({ minExp: REFORGE_EXP_CAP, goldCost: REFORGE_GOLD_CAP });
    const refRes = step(
      s,
      { type: 'REFORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'sword', baseName: '听雪剑' },
      reg,
    );
    expect(refRes.accepted).toBe(true);
    s = refRes.nextState;
    expect(s.player.pendingCustomWeapon).not.toBeNull();
    expect(selectNpcTextSheet(s, 'npc_mentor', reg)?.forge?.pendingWeapon).not.toBeNull();

    // Choose use_new
    const resolveRes = step(s, { type: 'RESOLVE_REFORGE', decision: 'use_new' }, reg);
    expect(resolveRes.accepted).toBe(true);
    s = resolveRes.nextState;
    expect(s.player.pendingCustomWeapon).toBeNull();
    expect(s.player.customWeapon?.baseName).toBe('听雪剑');
  });

  it('8) Finale scroll (trigger_ending) & all 11 pure-wuxia epitaphs + roam-after-clear', () => {
    const reg = createV100Registry();
    let s = makeTestState(1008, reg);

    // Trigger via dialogue effect
    s = step(s, { type: 'TALK_NPC', npcId: 'npc_mentor' }, reg).nextState;
    s = step(s, { type: 'ADVANCE_DIALOGUE' }, reg).nextState;
    const endRes = step(s, { type: 'CHOOSE_DIALOGUE', choiceId: 'ch_trigger_ending' }, reg);
    expect(endRes.accepted).toBe(true);
    const endingEvent = endRes.events.find((e) => e.type === 'ENDING_TRIGGERED');
    expect(endingEvent?.type).toBe('ENDING_TRIGGERED');
    s = endRes.nextState;
    expect(s.completedEndings).toEqual(['ending_righteous']);
    expect(selectJournalTextList(s).completedEndings).toEqual(['ending_righteous']);
    expect(selectEndingSummary(s, 'ending_righteous', reg).epitaphTitle).toBe('初露锋芒');

    // Player can continue roaming freely after ending!
    expect(step(s, { type: 'MOVE', targetNodeId: 'node_east' }, reg).accepted).toBe(true);

    // Verify all 11 pure-wuxia epitaphs are reachable
    const makeHighRealmState = (): GameState => {
      const st = makeTestState(1009, reg);
      st.player.skills['skill_basic_unarmed'] = { level: 255, progress: 0 };
      st.player.skills['skill_palm_art'] = { level: 255, progress: 0 };
      st.player.skills['skill_basic_dodge'] = { level: 255, progress: 0 };
      st.player.skills['skill_phantom_dodge'] = { level: 255, progress: 0 };
      st.player.skills['skill_basic_parry'] = { level: 255, progress: 0 };
      st.player.equippedSkills.unarmed = 'skill_palm_art';
      st.player.equippedSkills.dodge = 'skill_phantom_dodge';
      st.player.equippedSkills.parry = 'skill_palm_art';
      return st;
    };

    const s1 = makeHighRealmState();
    s1.player.morals = 40;
    expect(computeEndingEpitaph(s1, reg).epitaphTitle).toBe('绝世魔星');

    const s2 = makeHighRealmState();
    s2.player.morals = 210;
    expect(computeEndingEpitaph(s2, reg).epitaphTitle).toBe('侠之大者');

    const s3 = makeTestState(1010, reg);
    s3.player.morals = 170;
    expect(computeEndingEpitaph(s3, reg).epitaphTitle).toBe('仁心隐侠');

    const s4 = makeHighRealmState();
    s4.player.morals = 110;
    s4.vars[BOUNTY_EVIL_COMPLETED_VAR_KEY] = 10;
    expect(computeEndingEpitaph(s4, reg).epitaphTitle).toBe('幽影孤客');

    const s5 = makeTestState(1011, reg);
    s5.player.morals = 140;
    s5.vars[BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY] = 12;
    expect(computeEndingEpitaph(s5, reg).epitaphTitle).toBe('铁血名捕');

    const s6 = makeTestState(1012, reg);
    s6.player.morals = 80;
    expect(computeEndingEpitaph(s6, reg).epitaphTitle).toBe('修罗煞星');

    const s7 = makeTestState(1013, reg);
    s7.player.morals = 140;
    s7.player.baseFac = 38;
    expect(computeEndingEpitaph(s7, reg).epitaphTitle).toBe('风华绝代');

    const s8 = makeTestState(1014, reg);
    s8.player.morals = 140;
    s8.visitedNodeIds = Array.from({ length: 36 }, (_, i) => `n_${i}`);
    expect(computeEndingEpitaph(s8, reg).epitaphTitle).toBe('踏云奇侠');

    const s9 = makeTestState(1015, reg);
    s9.player.morals = 140;
    s9.player.customWeapon = {
      id: CUSTOM_WEAPON_ITEM_ID,
      weaponType: 'sword',
      baseName: '无尘剑',
      prefixIndex: 45,
      prefixName: '太虚',
      infixKind: 'zhuixing',
      infixName: '追星',
      infixValue: 18,
      suffixStat: 'str',
      suffixValue: 6,
      atk: 138,
      reforgeCount: 2,
    };
    expect(computeEndingEpitaph(s9, reg).epitaphTitle).toBe('百炼剑主');

    const s10 = makeTestState(1016, reg);
    s10.player.morals = 140;
    s10.player.skills['skill_literacy'] = { level: 160, progress: 0 };
    expect(computeEndingEpitaph(s10, reg).epitaphTitle).toBe('博古通玄');

    // Free practitioner without higher-priority tags also reaches 博古通玄 ([V100-WA-D1-05])
    const s10Free = makeTestState(1016, reg);
    s10Free.player.morals = 140;
    s10Free.player.sectId = reg.naming.free_practitioner_sect_id;
    expect(computeEndingEpitaph(s10Free, reg).epitaphTitle).toBe('博古通玄');
  });

  it('9) SaveEnvelope v1 compatibility + 44-node / 30-rumor simulated full endgame WXM1 <= 3,000 chars with lossless rumor backfill ([ENG-V100-01])', () => {
    const reg = createV100Registry();
    expect(ENGINE_VERSION).toBe('1.2.0');

    // A) Legacy v0.1.2 / v0.2.0 save without ANY v1.0.0 optional fields loads cleanly
    const legacy = makeTestState(1017, reg);
    const rawLegacy = JSON.parse(JSON.stringify(legacy)) as Record<string, unknown>;
    delete rawLegacy['activeBounty'];
    delete rawLegacy['completedEndings'];
    const rawLegacyPlayer = rawLegacy['player'] as Record<string, unknown>;
    delete rawLegacyPlayer['teacherId'];
    delete rawLegacyPlayer['customWeapon'];
    delete rawLegacyPlayer['pendingCustomWeapon'];
    const envJson = JSON.stringify({
      schema_version: 1,
      engine_version: '0.2.0',
      content_hash: reg.contentHash,
      slot_id: 'legacy_v020',
      saved_at: '2026-12-29T00:00:00Z',
      checksum_sha256: sha256Hex(JSON.stringify(rawLegacy)),
      state: rawLegacy,
      extensions: {},
    });
    const loadedLegacy = deserializeSaveEnvelope(envJson);
    expect(loadedLegacy.ok).toBe(true);

    // B) Simulated 44-node + 30-rumor + 30-skill + 20-item + 14-keyItem + customWeapon + activeBounty + completedEndings full endgame save!
    const rumorTextById = new Map<string, string>();
    const fullEndgame = makeTestState(1018, reg);
    fullEndgame.visitedNodeIds = Array.from({ length: 44 }, (_, i) => `world_node_${String(i + 1).padStart(2, '0')}`);
    fullEndgame.inspectedOnceIds = Array.from({ length: 18 }, (_, i) => `ins_once_${i + 1}`);
    fullEndgame.rumors = Array.from({ length: 30 }, (_, i) => {
      const id = `rumor_world_${String(i + 1).padStart(2, '0')}`;
      const text = `九州传闻第${i + 1}则：据传玄岳古碑与六岭密图暗藏归墟秘辛，江湖豪杰竞相奔赴查探。`;
      rumorTextById.set(id, text);
      return { id, text, status: i < 20 ? ('resolved' as const) : ('active' as const) };
    });
    for (let i = 0; i < 30; i += 1) {
      fullEndgame.player.skills[`skill_sim_${String(i + 1).padStart(2, '0')}`] = {
        level: 120 + (i % 80),
        progress: 45,
      };
    }
    fullEndgame.inventory = [
      { itemId: CUSTOM_WEAPON_ITEM_ID, quantity: 1 },
      ...Array.from({ length: 19 }, (_, i) => ({
        itemId: `item_sim_${String(i + 1).padStart(2, '0')}`,
        quantity: i + 1,
      })),
    ];
    fullEndgame.keyCollectibles = Array.from({ length: 14 }, (_, i) => `key_stele_map_${i + 1}`);
    fullEndgame.flags = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`flag_q_${i + 1}`, true]));
    fullEndgame.vars = { bounties_completed: 14, total_sparring: 28 };
    fullEndgame.player.teacherId = 'npc_mentor';
    fullEndgame.player.customWeapon = {
      id: CUSTOM_WEAPON_ITEM_ID,
      weaponType: 'sword',
      baseName: '听雪剑',
      prefixIndex: 48,
      prefixName: '天罡',
      infixKind: 'guiyuan',
      infixName: '归元',
      infixValue: 16,
      suffixStat: 'agi',
      suffixValue: 7,
      atk: 143,
      reforgeCount: 3,
    };
    fullEndgame.completedEndings = ['ending_righteous', 'ending_neutral'];

    const wxm1 = encodeSaveCode(fullEndgame, {
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-30T01:00:00+08:00',
      rumorTextById,
    });
    expect(wxm1.length).toBeLessThanOrEqual(MAX_WXM1_LENGTH);

    // Decoded state keeps text: '' string (passes isValidCoreGameState!), then reconcileStateWithRegistry restores ALL 30 rumor texts!
    const decoded = decodeSaveCode(wxm1);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.envelope.state.rumors.every((r) => r.text === '')).toBe(true);

    // Reconcile against a registry containing those 30 static rumors
    const mockRegWithRumors: ContentRegistry = {
      ...reg,
      rumorTextById,
    };
    const restored = reconcileStateWithRegistry(decoded.envelope.state, mockRegWithRumors);
    expect(restored.rumors).toHaveLength(30);
    for (const r of restored.rumors) {
      expect(r.text).toBe(rumorTextById.get(r.id));
    }
    expect(restored.player.customWeapon?.baseName).toBe('听雪剑');
    expect(restored.completedEndings).toEqual(['ending_righteous', 'ending_neutral']);
  });

  it('10) v1.0.0 parser verbs, forge/bounty/manual/save guards & auto.ts disarmed/posture paths', () => {
    const reg = createV100Registry();

    // A) Parser verbs: fly / study / bounty / forge / reforge / unknown
    const s = makeTestState(1020, reg);
    s.visitedNodeIds.push('node_north');
    expect(parseTextCommand('飞渡', s, reg).ok).toBe(false);
    expect(parseTextCommand('飞渡 不存在锚点', s, reg).ok).toBe(false);
    const pFly = parseTextCommand('飞渡 北山荒径', s, reg);
    expect(pFly.ok && pFly.command.type === 'FLY_TO_ANCHOR' && pFly.command.anchorId === 'anc_north').toBe(true);

    s.inventory.push({ itemId: 'item_manual_plum', quantity: 1 });
    expect(parseTextCommand('研读', s, reg).ok).toBe(false);
    expect(parseTextCommand('研读 空气秘籍', s, reg).ok).toBe(false);
    expect(parseTextCommand('研读 寒梅剑谱 未知武功', s, reg).ok).toBe(false);
    const pStudy = parseTextCommand('研读 寒梅剑谱 凌雪梅花剑 5', s, reg);
    expect(pStudy.ok && pStudy.command.type === 'STUDY_MANUAL' && pStudy.command.maxSteps === 5).toBe(true);

    const pBountyAcc = parseTextCommand('悬赏', s, reg);
    expect(pBountyAcc.ok && pBountyAcc.command.type === 'ACCEPT_BOUNTY').toBe(true);
    expect(parseTextCommand('悬赏 放弃', s, reg).ok).toBe(true);
    expect(parseTextCommand('悬赏 领赏', s, reg).ok).toBe(true);

    expect(parseTextCommand('铸剑', s, reg).ok).toBe(false);
    const pForge = parseTextCommand('铸剑 刀 饮血刀', s, reg);
    expect(pForge.ok && pForge.command.type === 'FORGE_CUSTOM_WEAPON' && pForge.command.weaponType === 'blade').toBe(true);
    const pReforge = parseTextCommand('重铸 棍 镇岳棍', s, reg);
    expect(pReforge.ok && pReforge.command.type === 'REFORGE_CUSTOM_WEAPON').toBe(true);
    const pKeep = parseTextCommand('重铸 留旧', s, reg);
    expect(pKeep.ok && pKeep.command.type === 'RESOLVE_REFORGE' && pKeep.command.decision === 'keep_old').toBe(true);
    const pNew = parseTextCommand('重铸 换新', s, reg);
    expect(pNew.ok && pNew.command.type === 'RESOLVE_REFORGE' && pNew.command.decision === 'use_new').toBe(true);
    expect(parseTextCommand('完全胡言乱语指令', s, reg).ok).toBe(false);

    // Move to node_north (no bounty board, no forge smith) -> parser rejects cleanly
    const sNorth = step(s, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
    expect(parseTextCommand('悬赏', sNorth, reg).ok).toBe(false);
    expect(parseTextCommand('悬赏 领赏', sNorth, reg).ok).toBe(false);
    expect(parseTextCommand('铸剑 剑 断水', sNorth, reg).ok).toBe(false);
    expect(parseTextCommand('重铸 剑 断水', sNorth, reg).ok).toBe(false);

    // B) Forge edge guards + keep_old + overflow stash
    expect(validateCustomWeaponBaseName('一').ok).toBe(false);
    expect(validateCustomWeaponBaseName('五个字太长').ok).toBe(false);
    expect(validateCustomWeaponBaseName('ab12').ok).toBe(false);
    // Cleanroom blocked weapon term built from code points (zero literal IP terms in source)
    const blockedSword = String.fromCharCode(0x501a, 0x5929);
    expect(validateCustomWeaponBaseName(blockedSword).ok).toBe(false);

    let sf = makeTestState(1021, reg);
    expect(step(sf, { type: 'REFORGE_CUSTOM_WEAPON', npcId: 'npc_mentor' }, reg).accepted).toBe(false);
    expect(step(sf, { type: 'RESOLVE_REFORGE', decision: 'keep_old' }, reg).accepted).toBe(false);
    // Insufficient exp / gold
    expect(step(sf, { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'sword', baseName: '听雪' }, reg).accepted).toBe(false);
    sf.player.exp = 500_000;
    expect(step(sf, { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'sword', baseName: '听雪' }, reg).accepted).toBe(false);
    sf.player.gold = 200_000;
    // Fill inventory to max_inventory_slots so forged weapon routes cleanly to overflowStash
    const maxSlots = reg.balance.character.max_inventory_slots;
    while (sf.inventory.length < maxSlots) {
      sf.inventory.push({ itemId: `item_pad_${sf.inventory.length}`, quantity: 1 });
    }
    const forgeOverflow = step(sf, { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'whip', baseName: '游龙鞭' }, reg);
    expect(forgeOverflow.accepted).toBe(true);
    sf = forgeOverflow.nextState;
    expect(sf.overflowStash.some((e) => e.itemId === CUSTOM_WEAPON_ITEM_ID)).toBe(true);
    // Duplicate forge rejected
    expect(step(sf, { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'sword', baseName: '青冥' }, reg).accepted).toBe(false);
    // Reforge -> pending lock -> invalid rename rejected -> keep_old keeps old weapon and increments reforgeCount
    expect(step(sf, { type: 'REFORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', baseName: 'bad!' }, reg).accepted).toBe(false);
    const rf1 = step(sf, { type: 'REFORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'staff', baseName: '伏魔杖' }, reg);
    expect(rf1.accepted).toBe(true);
    sf = rf1.nextState;
    expect(step(sf, { type: 'REFORGE_CUSTOM_WEAPON', npcId: 'npc_mentor' }, reg).accepted).toBe(false);
    const oldBase = sf.player.customWeapon?.baseName;
    const keepRes = step(sf, { type: 'RESOLVE_REFORGE', decision: 'keep_old' }, reg);
    expect(keepRes.accepted).toBe(true);
    expect(keepRes.nextState.player.customWeapon?.baseName).toBe(oldBase);
    expect(keepRes.nextState.player.customWeapon?.reforgeCount).toBe(1);
    expect(keepRes.nextState.player.pendingCustomWeapon).toBeNull();

    // C) Bounty full lifecycle guards + defeat target + claim reward
    let sb = makeTestState(1022, reg);
    sb.player.exp = 50_000;
    sb.player.morals = 170;
    expect(step(sb, { type: 'ABANDON_BOUNTY' }, reg).accepted).toBe(false);
    expect(step(sb, { type: 'CLAIM_BOUNTY', npcId: 'npc_mentor' }, reg).accepted).toBe(false);
    const accB = step(sb, { type: 'ACCEPT_BOUNTY', npcId: 'npc_mentor' }, reg);
    expect(accB.accepted).toBe(true);
    sb = accB.nextState;
    expect(step(sb, { type: 'ACCEPT_BOUNTY', npcId: 'npc_mentor' }, reg).accepted).toBe(false);
    expect(step(sb, { type: 'CLAIM_BOUNTY', npcId: 'npc_mentor' }, reg).accepted).toBe(false);
    // Synthesize bounty NPC and complete claim after marking completed
    const synth = buildBountyTargetNpc(sb.activeBounty!, reg);
    expect(synth.id).toBe(sb.activeBounty!.enemyId);
    sb.activeBounty!.status = 'completed';
    const parseClaimAuto = parseTextCommand('悬赏', sb, reg);
    expect(parseClaimAuto.ok && parseClaimAuto.command.type === 'CLAIM_BOUNTY').toBe(true);
    const goldBeforeClaim = sb.player.gold;
    const claimRes = step(sb, { type: 'CLAIM_BOUNTY', npcId: 'npc_mentor' }, reg);
    expect(claimRes.accepted).toBe(true);
    expect(claimRes.nextState.activeBounty).toBeNull();
    expect(claimRes.nextState.player.gold).toBeGreaterThan(goldBeforeClaim);
    expect(claimRes.nextState.vars['bounties_completed']).toBe(1);

    // D) STUDY_MANUAL edge guards (missing item, non-manual, unknown skill, insufficient potential, max level)
    const sm = makeTestState(1023, reg);
    expect(step(sm, { type: 'STUDY_MANUAL', itemId: 'item_nonexistent' }, reg).accepted).toBe(false);
    sm.inventory.push({ itemId: 'item_iron_sword', quantity: 1 });
    expect(step(sm, { type: 'STUDY_MANUAL', itemId: 'item_iron_sword' }, reg).accepted).toBe(false);
    sm.inventory.push({ itemId: 'item_manual_plum', quantity: 1 });
    sm.player.skills['skill_literacy'] = { level: 30, progress: 0 };
    expect(step(sm, { type: 'STUDY_MANUAL', itemId: 'item_manual_plum', skillId: 'skill_nope' }, reg).accepted).toBe(false);
    sm.player.potential = 0;
    expect(step(sm, { type: 'STUDY_MANUAL', itemId: 'item_manual_plum' }, reg).accepted).toBe(false);
    sm.player.potential = 500;
    sm.player.skills['skill_plum_sword'] = { level: 60, progress: 0 };
    expect(step(sm, { type: 'STUDY_MANUAL', itemId: 'item_manual_plum' }, reg).accepted).toBe(false);

    // E) auto.ts disarmed fallback & posture preference
    let sa = makeTestState(1024, reg);
    sa.player.exp = 500_000;
    sa.player.maxfp = 1000;
    sa.player.fp = 1000;
    sa.player.skills['skill_basic_sword'] = { level: 100, progress: 0 };
    sa.player.skills['skill_plum_sword'] = { level: 80, progress: 0 };
    sa.player.skills['skill_basic_dodge'] = { level: 100, progress: 0 };
    sa.player.skills['skill_phantom_dodge'] = { level: 80, progress: 0 };
    sa.player.skills['skill_basic_unarmed'] = { level: 80, progress: 0 };
    sa.player.skills['skill_palm_art'] = { level: 60, progress: 0 };
    sa.player.equippedSkills = {
      unarmed: 'skill_palm_art',
      weapon: 'skill_plum_sword',
      dodge: 'skill_phantom_dodge',
      force: 'skill_basic_force',
      parry: 'skill_plum_sword',
      magic: null,
    };
    sa.inventory.push({ itemId: 'item_iron_sword', quantity: 1 });
    sa.player.equippedGear.weapon = 'item_iron_sword';
    const dAuto = derivePlayerStats(sa.player, reg);
    sa.player.fullHp = dAuto.fullHp;
    sa.player.maxhp = dAuto.fullHp;
    sa.player.hp = dAuto.fullHp;
    sa = step(sa, { type: 'TELEPORT', targetNodeId: 'node_boss_lair' }, reg).nextState;
    sa = step(sa, { type: 'START_COMBAT', npcId: 'npc_boss', mode: 'duel' }, reg).nextState;
    // Disarmed + full HP -> auto.ts MUST NOT pick weapon active act_six_plum, and picks posture or unarmed!
    sa.activeCombat!.activeStatuses = [
      { id: 'player:disarm', side: 'player', kind: 'disarm', delta: 0, remainingRounds: 2 },
    ];
    const decDisarmed = chooseBestCombatDecision(sa, reg);
    expect(decDisarmed.kind === 'special' && decDisarmed.activeId === 'act_six_plum').toBe(false);
    const autoTurnRes = step(sa, { type: 'COMBAT_AUTO_TURN' }, reg);
    expect(autoTurnRes.accepted).toBe(true);

    // F) reconcileStateWithRegistry clears invalid teacherId & invalid activeBounty issuer/node
    const sr = makeTestState(1025, reg);
    sr.player.teacherId = 'npc_deleted_forever';
    sr.activeBounty = {
      id: 'bty_stale',
      track: 'righteous',
      issuerNpcId: 'npc_deleted_forever',
      targetNodeId: 'node_deleted_forever',
      targetNodeName: '虚无处',
      targetName: '残影',
      targetTitle: '逃犯',
      enemyId: 'bounty_target_stale',
      scaledExp: 100,
      scaledHp: 100,
      scaledAtk: 10,
      scaledPdef: 5,
      scaledStr: 15,
      scaledAgi: 15,
      scaledInt: 15,
      scaledBon: 15,
      scaledEffLv: 15,
      rewardGold: 100,
      rewardExp: 100,
      rewardPot: 50,
      moralsDelta: 2,
      status: 'active',
    };
    const reconciled = reconcileStateWithRegistry(sr, reg);
    expect(reconciled.player.teacherId).toBeNull();
    expect(reconciled.activeBounty).toBeNull();
  });

  it('11) Round 2 CR regressions: Boss force AI + disarmed parry, consumes_turn status timing, forge curve+condition+combat lock, bounty BFS+effLv 260+killable sync', () => {
    // A) [V100-WA-D1-01] & [W1A-E1-01]: Boss AI casts force-slot active move & armed boss disarmed degrades parryEffLv
    const forceBossBundle = createV100TestBundle();
    const bossNpc = forceBossBundle.npcs.find((n) => n.id === 'npc_boss')!;
    bossNpc.combat_stats.equipped_weapon_id = 'item_iron_sword';
    bossNpc.combat_stats.skill_levels['skill_basic_sword'] = 120;
    bossNpc.combat_stats.skill_levels['skill_plum_sword'] = 120;
    bossNpc.combat_stats.skill_levels['skill_basic_force'] = 120;
    bossNpc.combat_stats.skill_levels['skill_lotus_body'] = 120;
    bossNpc.combat_stats.equipped_skills = {
      unarmed: 'skill_basic_unarmed',
      weapon: 'skill_plum_sword',
      dodge: 'skill_basic_dodge',
      force: 'skill_lotus_body',
      parry: 'skill_plum_sword',
    };
    const forceBossReg = createContentRegistry(
      assertValidContentBundle(forceBossBundle, { strictPureWuxiaGates: false }),
    );
    const bossProfile = deriveNpcCombatProfile(bossNpc, forceBossReg);
    expect(bossProfile.forceSkill?.id).toBe('skill_lotus_body');
    expect(bossProfile.parryEffLv).toBe(180); // floor(120/2) + 120

    let sb = makeTestState(2001, forceBossReg);
    sb.player.baseAgi = 90;
    sb.player.baseBon = 90;
    sb.player.maxfp = 4000;
    sb.player.fp = 4000;
    const dSb = derivePlayerStats(sb.player, forceBossReg);
    sb.player.fullHp = dSb.fullHp;
    sb.player.maxhp = dSb.fullHp;
    sb.player.hp = dSb.fullHp;
    sb = step(sb, { type: 'TELEPORT', targetNodeId: 'node_boss_lair' }, forceBossReg).nextState;
    const startSb = step(sb, { type: 'START_COMBAT', npcId: 'npc_boss', mode: 'duel' }, forceBossReg);
    expect(startSb.accepted).toBe(true);
    sb = startSb.nextState;
    expect(sb.activeCombat).not.toBeNull();
    // Put weapon active on cooldown so Boss MUST cast its force-slot active act_iron_wall!
    sb.activeCombat!.enemyCooldowns = { act_six_plum: 9 };
    const bossTurn = step(sb, { type: 'COMBAT_ATTACK' }, forceBossReg);
    expect(bossTurn.nextState.activeCombat?.enemyCooldowns?.['act_iron_wall']).toBeGreaterThan(0);
    expect(summarizeCombatStatuses(bossTurn.nextState.activeCombat?.activeStatuses, 'enemy').pdefDelta).toBe(35);

    // Enemy disarmed symmetrically degrades weapon-matched parry to basic parry (floor(120/2) = 60, NOT 180!)
    sb.activeCombat!.activeStatuses = [
      { id: 'enemy:disarm', side: 'enemy', kind: 'disarm', delta: 0, remainingRounds: 2 },
    ];
    const disarmedEnemyEff = resolveCombatEffectiveEnemyProfile(sb, bossNpc, forceBossReg);
    expect(disarmedEnemyEff.hasWeapon).toBe(false);
    expect(disarmedEnemyEff.parryEffLv).toBe(60);

    // B) [V100-WA-D1-02]: consumes_turn:true offensive +atk (1 round) persists to next player attack, while defensive +pdef (2 rounds) expires after exactly 2 enemy turns
    const timingBundle = createV100TestBundle();
    timingBundle.skills.find((sk) => sk.id === 'skill_lotus_body')!.actives.push({
      id: 'act_one_turn_surge',
      name: '一合激昂',
      desc: '耗合蓄力，下合加攻 1 合。',
      kind: 'martial',
      consumes_turn: true,
      unlock_level: 10,
      fp_cost: 15,
      mp_cost: 0,
      cooldown_rounds: 3,
      hits: 0,
      hit_bonus: 0,
      damage_multiplier: 0,
      flat_damage_bonus: 0,
      status_effects: [{ target: 'self', kind: 'atk', delta: 25, duration_rounds: 1 }],
      self_stun_rounds: 0,
      cast_prose: '{attacker}运劲蓄势！',
    });
    const timingReg = createContentRegistry(
      assertValidContentBundle(timingBundle, { strictPureWuxiaGates: false }),
    );
    let st = makeTestState(2002, timingReg);
    st.player.exp = 500_000;
    st.player.baseAgi = 90;
    st.player.baseBon = 90;
    st.player.maxfp = 4000;
    st.player.fp = 4000;
    st.player.skills['skill_basic_force'] = { level: 100, progress: 0 };
    st.player.skills['skill_lotus_body'] = { level: 80, progress: 0 };
    st.player.equippedSkills.force = 'skill_lotus_body';
    const dSt = derivePlayerStats(st.player, timingReg);
    st.player.fullHp = dSt.fullHp;
    st.player.maxhp = dSt.fullHp;
    st.player.hp = dSt.fullHp;
    st = step(st, { type: 'TELEPORT', targetNodeId: 'node_boss_lair' }, timingReg).nextState;
    st = step(st, { type: 'START_COMBAT', npcId: 'npc_boss', mode: 'duel' }, timingReg).nextState;
    st.activeCombat!.enemyCooldowns = { act_phantom_stance: 9, act_boss_disarm_poison: 9 };

    // Cast duration_rounds=1 +atk consumes_turn=true -> MUST STILL be remainingRounds=1 at start of next player turn!
    st = step(st, { type: 'COMBAT_SPECIAL', activeId: 'act_one_turn_surge' }, timingReg).nextState;
    expect(st.activeCombat).not.toBeNull();
    expect(summarizeCombatStatuses(st.activeCombat?.activeStatuses, 'player').atkDelta).toBe(25);
    // Attack once -> after that round's bookkeeping, 1-round +atk expires to 0!
    st.player.hp = st.player.maxhp;
    st = step(st, { type: 'COMBAT_ATTACK' }, timingReg).nextState;
    expect(st.activeCombat).not.toBeNull();
    expect(summarizeCombatStatuses(st.activeCombat?.activeStatuses, 'player').atkDelta).toBe(0);

    // Cast act_iron_wall (consumes_turn=true, pdef +35 for 2 rounds, atk +15 for 2 rounds):
    // End of cast round (after 1st enemy attack): pdef rem=1 (1 enemy attack left), atk rem=2 (2 player attacks left)
    st.player.hp = st.player.maxhp;
    st = step(st, { type: 'COMBAT_SPECIAL', activeId: 'act_iron_wall' }, timingReg).nextState;
    expect(st.activeCombat).not.toBeNull();
    expect(st.activeCombat?.activeStatuses?.find((x) => x.side === 'player' && x.kind === 'pdef')?.remainingRounds).toBe(1);
    expect(st.activeCombat?.activeStatuses?.find((x) => x.side === 'player' && x.kind === 'atk')?.remainingRounds).toBe(2);
    // After 1st follow-up attack (2nd enemy attack): pdef expires (exactly 2 enemy attacks!), atk rem=1 (1 player attack left)
    st.player.hp = st.player.maxhp;
    st = step(st, { type: 'COMBAT_ATTACK' }, timingReg).nextState;
    expect(st.activeCombat).not.toBeNull();
    expect(summarizeCombatStatuses(st.activeCombat?.activeStatuses, 'player').pdefDelta).toBe(0);
    expect(summarizeCombatStatuses(st.activeCombat?.activeStatuses, 'player').atkDelta).toBe(15);
    // After 2nd follow-up attack: atk expires (exactly 2 player attacks!)
    st.player.hp = st.player.maxhp;
    st = step(st, { type: 'COMBAT_ATTACK' }, timingReg).nextState;
    expect(st.activeCombat).not.toBeNull();
    expect(summarizeCombatStatuses(st.activeCombat?.activeStatuses, 'player').atkDelta).toBe(0);

    // C) [V100-WA-D1-03] & [W1A-E1-03]: FORGE_MIN_EXP=150k, bounded 50-seed curve, forge_condition gate, & combat lock on RESOLVE_REFORGE
    expect(FORGE_MIN_EXP).toBe(150_000);
    const forgeCondBundle = createV100TestBundle();
    forgeCondBundle.npcs.find((n) => n.id === 'npc_mentor')!.forge_condition = {
      type: 'flag',
      key: 'flag_forge_trial_done',
      value: true,
    };
    const forgeCondReg = createContentRegistry(
      assertValidContentBundle(forgeCondBundle, { strictPureWuxiaGates: false }),
    );
    const sCond = makeTestState(2003, forgeCondReg);
    sCond.player.exp = 150_000;
    sCond.player.gold = 200_000;
    // Unmet forge_condition blocks BOTH VM and command!
    expect(selectNpcTextSheet(sCond, 'npc_mentor', forgeCondReg)?.forge?.canForge).toBe(false);
    expect(
      step(sCond, { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'sword', baseName: '青霜剑' }, forgeCondReg).accepted,
    ).toBe(false);

    // Unlock forge_condition -> 50 seeds at 150k exp NEVER roll >= 105 atk; 1.5M exp reforge reaches >= 120!
    let maxEarlyAtk = 0;
    for (let seed = 1; seed <= 50; seed += 1) {
      const sf = makeTestState(seed, forgeCondReg);
      sf.flags['flag_forge_trial_done'] = true;
      sf.player.exp = 150_000;
      sf.player.gold = 100_000;
      const res = step(
        sf,
        { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'sword', baseName: '流云剑' },
        forgeCondReg,
      );
      expect(res.accepted).toBe(true);
      const atk = res.nextState.player.customWeapon?.atk ?? 0;
      if (atk > maxEarlyAtk) maxEarlyAtk = atk;
    }
    expect(maxEarlyAtk).toBeLessThan(105);

    // Endgame 1.5M exp + reforgeCount=3 reaches >= 120 atk, and RESOLVE_REFORGE is blocked inside activeCombat!
    let sfEnd = makeTestState(2004, forgeCondReg);
    sfEnd.flags['flag_forge_trial_done'] = true;
    sfEnd.player.exp = 1_500_000;
    sfEnd.player.gold = 500_000;
    sfEnd = step(
      sfEnd,
      { type: 'FORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'sword', baseName: '青霜剑' },
      forgeCondReg,
    ).nextState;
    sfEnd.player.customWeapon!.reforgeCount = 3;
    sfEnd = step(
      sfEnd,
      { type: 'REFORGE_CUSTOM_WEAPON', npcId: 'npc_mentor', weaponType: 'blade', baseName: '沧澜刀' },
      forgeCondReg,
    ).nextState;
    expect(sfEnd.player.pendingCustomWeapon?.atk ?? 0).toBeGreaterThanOrEqual(120);
    // Enter combat with pendingCustomWeapon -> RESOLVE_REFORGE MUST be rejected ([W1A-E1-03])!
    const sfInCombat = step(sfEnd, { type: 'START_COMBAT', npcId: 'npc_mentor', mode: 'spar' }, forgeCondReg).nextState;
    expect(step(sfInCombat, { type: 'RESOLVE_REFORGE', decision: 'use_new' }, forgeCondReg).accepted).toBe(false);

    // D) [V100-WA-D1-04] & [W1A-E1-02] & [W1A-E1-05]: Bounty BFS excludes locked nodes, effLv=260 scales accurately, killable post-choice completes bounty
    const lockedBountyBundle = createV100TestBundle();
    const lockedLair = {
      id: 'node_locked_lair',
      name: '密图险寨',
      region_id: 'reg_valley',
      outdoor: true,
      safe_zone: false,
      desc: '须持密图方可踏入的险寨。',
      inline_inspectables: [],
      exits: [{ dir: 'south' as const, target: 'node_north', label: '南·山径' }],
      npcs: [],
    };
    lockedBountyBundle.nodes.find((n) => n.id === 'node_north')!.exits.push({
      dir: 'east',
      target: 'node_locked_lair',
      label: '东·密寨',
      visibility_condition: { type: 'has_key_item', item_id: 'item_key_token' },
    });
    lockedBountyBundle.nodes.push(lockedLair);
    if (lockedBountyBundle.regions[0]!.nodes !== lockedBountyBundle.nodes) {
      lockedBountyBundle.regions[0]!.nodes.push(lockedLair);
    }
    const lockedBountyReg = createContentRegistry(
      assertValidContentBundle(lockedBountyBundle, { strictPureWuxiaGates: false }),
    );
    // Without item_key_token or found_secret, 50 seeds from node_hub NEVER spawn in locked danger node_locked_lair or node_secret!
    for (let seed = 1; seed <= 50; seed += 1) {
      const sBty = makeTestState(seed, lockedBountyReg);
      sBty.player.exp = 0;
      sBty.player.morals = 150;
      const rBty = step(sBty, { type: 'ACCEPT_BOUNTY', npcId: 'npc_mentor' }, lockedBountyReg);
      expect(rBty.accepted).toBe(true);
      const tNode = rBty.nextState.activeBounty!.targetNodeId;
      expect(tNode).not.toBe('node_locked_lair');
      expect(tNode).not.toBe('node_secret');
    }
    const reg = createV100Registry();

    // [W1A-E1-02] buildBountyTargetNpc at scaledEffLv=260 produces exact effLv=260 (not capped at 127!)
    const highBountyNpc = buildBountyTargetNpc(
      {
        id: 'bty_high',
        track: 'righteous',
        issuerNpcId: 'npc_mentor',
        targetNodeId: 'node_north',
        targetNodeName: '北山荒径',
        targetName: '厉三刀',
        targetTitle: '悍匪',
        enemyId: 'bounty_target_high',
        scaledExp: 1_000_000,
        scaledHp: 4000,
        scaledAtk: 110,
        scaledPdef: 90,
        scaledStr: 90,
        scaledAgi: 90,
        scaledInt: 60,
        scaledBon: 80,
        scaledEffLv: 260,
        rewardGold: 12000,
        rewardExp: 5000,
        rewardPot: 2500,
        moralsDelta: 2,
        status: 'active',
      },
      reg,
    );
    const highProfile = deriveNpcCombatProfile(highBountyNpc, reg);
    expect(highProfile.attackEffLv).toBe(260);
    expect(highProfile.dodgeEffLv).toBe(260);
    expect(highProfile.parryEffLv).toBe(260);

    // [W1A-E1-05] Killable duel post-combat choice also marks matching activeBounty as completed!
    let sKillBty = makeTestState(2005, reg);
    sKillBty.activeBounty = {
      id: 'bty_killable',
      track: 'righteous',
      issuerNpcId: 'npc_mentor',
      targetNodeId: 'node_north',
      targetNodeName: '北山荒径',
      targetName: '山贼头目',
      targetTitle: '悍匪',
      enemyId: 'npc_bandit',
      scaledExp: 500,
      scaledHp: 100,
      scaledAtk: 10,
      scaledPdef: 5,
      scaledStr: 15,
      scaledAgi: 15,
      scaledInt: 15,
      scaledBon: 15,
      scaledEffLv: 20,
      rewardGold: 200,
      rewardExp: 200,
      rewardPot: 100,
      moralsDelta: 2,
      status: 'active',
    };
    sKillBty = step(sKillBty, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
    sKillBty = step(sKillBty, { type: 'START_COMBAT', npcId: 'npc_bandit', mode: 'duel' }, reg).nextState;
    sKillBty.activeCombat!.phase = 'post_combat_choice';
    sKillBty.activeCombat!.enemyHp = 0;
    const postRes = step(sKillBty, { type: 'COMBAT_POST_CHOICE', decision: 'spare' }, reg);
    expect(postRes.accepted).toBe(true);
    expect(postRes.nextState.activeBounty?.status).toBe('completed');
  });
});
