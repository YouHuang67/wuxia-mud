import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { anpingDemoBundle, loadAnpingDemoRegistry } from '../src/bundle.js';
import {
  DEFAULT_CONTENT_DIR,
  compileContentFromDir,
  runCli,
  writeBundleAtomic,
} from '../src/cli.js';
import {
  CONTENT_SCHEMA_VERSION,
  ContentValidationError,
  assertValidContentBundle,
  createContentRegistry,
  validateContentBundle,
  type ContentBundle,
} from '../src/index.js';

function cloneBundle<T>(value: T): T {
  return structuredClone(value);
}

function getCompiledAnpingBundle(): ContentBundle {
  const res = compileContentFromDir({
    contentDir: DEFAULT_CONTENT_DIR,
    packIds: ['anping_demo'],
    bundleId: 'anping-demo',
  });
  expect(res.ok).toBe(true);
  expect(res.issues).toEqual([]);
  if (!res.bundle) {
    throw new Error('Expected compiled ContentBundle');
  }
  return res.bundle;
}

describe('@wuxia/content-schema positive compilation & registry contract', () => {
  it('compiles content/core + content/packs/anping_demo deterministically with zero errors', () => {
    const first = getCompiledAnpingBundle();
    const second = getCompiledAnpingBundle();

    expect(first.schema_version).toBe(CONTENT_SCHEMA_VERSION);
    expect(first.bundle_id).toBe('anping-demo');
    expect(first.pack_ids).toEqual(['anping_demo']);
    expect(first.content_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(first.content_hash).toBe(second.content_hash);
  });

  it('enforces M0 vertical-slice scope (3 nodes, 2 clean-room NPCs, 50 realms, 7 pure-wuxia sectsMeta, 1 active move)', () => {
    const bundle = getCompiledAnpingBundle();
    const reg = createContentRegistry(bundle);

    // 3 interconnected nodes & v0.1.1 rest_spot / starter heal thresholds
    expect(reg.nodes.map((n) => n.id)).toEqual([
      'anping_west',
      'anping_inn',
      'anping_north_road',
    ]);
    expect(reg.getNode('anping_west')?.safe_zone).toBe(true);
    expect(reg.getNode('anping_west')?.rest_spot).toBeUndefined();
    expect(reg.getNode('anping_inn')?.rest_spot).toBe('inn');
    expect(reg.getNode('anping_north_road')?.rest_spot).toBeUndefined();
    expect(reg.balance.cultivation.heal_min_force_lv).toBe(10);
    expect(reg.balance.cultivation.heal_min_maxfp).toBe(30);
    expect(reg.balance.cultivation.heal_min_fp).toBe(20);
    expect(reg.balance.cultivation.heal_fp_cost).toBe(20);
    expect(reg.getRegionForNode('anping_west')?.region_id).toBe('anping_town');
    expect(reg.flyAnchorsById.get('anchor_anping_west')?.nodeId).toBe('anping_west');

    // 2 original NPCs with signed kill_morals_delta
    expect(reg.npcs).toHaveLength(2);
    const instructor = reg.getNpc('npc_wu_instructor');
    const ruffian = reg.getNpc('npc_evil_ruffian');
    expect(instructor?.alignment).toBe('righteous');
    expect(instructor?.kill_morals_delta).toBe(-6);
    expect(ruffian?.alignment).toBe('evil');
    expect(ruffian?.kill_morals_delta).toBe(4);

    // Exact 50-tier realms (0..49) with normalized simplified idioms
    expect(reg.realmTitles).toHaveLength(50);
    expect(reg.getRealmTitle(0)).toBe('不堪一击');
    expect(reg.getRealmTitle(11)).toBe('粗通皮毛');
    expect(reg.getRealmTitle(18)).toBe('青出于蓝');
    expect(reg.getRealmTitle(22)).toBe('了然于胸');
    expect(reg.getRealmTitle(42)).toBe('震古烁今');
    expect(reg.getRealmTitle(43)).toBe('超凡入圣');
    expect(reg.getRealmTitle(49)).toBe('返璞归真');
    expect(reg.getRealmTitle(-5)).toBe('不堪一击');
    expect(reg.getRealmTitle(999)).toBe('返璞归真');

    // Declarative SectMetaDef naming table (v0.1.2 pure-wuxia 6 sects + xiaoyao = 7, traditional gender_lock preserved)
    expect(reg.sectsMeta).toHaveLength(7);
    expect(reg.getSectMeta('sect_tianshi')).toBeUndefined();
    expect(reg.getSectMeta('sect_wanshou')).toBeUndefined();
    const bagua = reg.getSectMeta('sect_bagua');
    const huajian = reg.getSectMeta('sect_huajian');
    expect(bagua?.name).toBe('八卦门');
    expect(bagua?.gender_lock).toBe('male');
    expect(bagua?.style_summary).toContain('仅纳男徒');
    expect(huajian?.name).toBe('花间阁');
    expect(huajian?.gender_lock).toBe('female');
    expect(huajian?.style_summary).toContain('女侠');
    expect(reg.sectsMeta.map((s) => s.id)).toEqual([
      'sect_bagua',
      'sect_huajian',
      'sect_chilian',
      'sect_xuanying',
      'sect_xuanzhen',
      'sect_lingxue',
      'sect_xiaoyao',
    ]);
    expect(reg.balance.clock.offline_cap_sec).toBe(0);
    expect(reg.balance.clock.offline_advances_age).toBe(false);
    expect(reg.getSkill('skill_guiyuan_force')?.idle_rate_bonus).toBe(0.15);

    // Basic skill slot lookups & active martial move with self_stun_rounds
    expect(reg.getBasicSkillForSlot('unarmed')?.id).toBe('basic_unarmed');
    expect(reg.getBasicSkillForSlot('weapon', 'sword')?.id).toBe('basic_sword');
    expect(reg.getBasicSkillForSlot('weapon', 'whip')).toBeUndefined();
    expect(reg.getBasicSkillForSlot('dodge')?.id).toBe('basic_dodge');
    expect(reg.getBasicSkillForSlot('parry')?.id).toBe('basic_parry');
    expect(reg.getBasicSkillForSlot('force')?.id).toBe('basic_force');

    const activeEntry = reg.getActiveMove('act_liuyun_jici');
    expect(activeEntry?.skill.id).toBe('skill_qingfeng_sword');
    expect(activeEntry?.move.kind).toBe('martial');
    expect(activeEntry?.move.self_stun_rounds).toBe(1);

    // Key item & dialogue dual conditions
    const badge = reg.getItem('key_wuguan_badge');
    expect(badge?.key_item).toBe(true);
    expect(badge?.droppable).toBe(false);
    expect(badge?.sellable).toBe(false);
    expect(badge?.burnable).toBe(false);

    const dlg = reg.getDialogue('dlg_wu_instructor');
    const startChoices = dlg?.nodes.start?.choices ?? [];
    expect(startChoices.some((c) => Boolean(c.visibility_condition))).toBe(true);
    expect(startChoices.some((c) => Boolean(c.enable_condition))).toBe(true);

    // M0-W2-D-05 regression guard: ask_sword_essence has one-time flag guard preventing infinite exp/pot farming
    const swordEssenceChoice = startChoices.find((c) => c.id === 'ask_sword_essence');
    expect(swordEssenceChoice).toBeDefined();
    expect(swordEssenceChoice?.visibility_condition).toEqual({
      not: { type: 'flag', key: 'flag_qingfeng_essence_taught', value: true },
    });
    expect(swordEssenceChoice?.effects).toContainEqual({
      type: 'set_flag',
      key: 'flag_qingfeng_essence_taught',
      value: true,
    });
    // Simulate flag state before and after choosing ask_sword_essence once
    const flags: Record<string, boolean> = {};
    const isChoiceVisible = () => {
      const vc = swordEssenceChoice?.visibility_condition;
      if (!vc || !('not' in vc) || !('type' in vc.not) || vc.not.type !== 'flag') return false;
      return (flags[vc.not.key] ?? false) !== (vc.not.value ?? true);
    };
    expect(isChoiceVisible()).toBe(true);
    for (const eff of swordEssenceChoice?.effects ?? []) {
      if (eff.type === 'set_flag') {
        flags[eff.key] = eff.value;
      }
    }
    expect(isChoiceVisible()).toBe(false);

    const reviewChoice = startChoices.find((c) => c.id === 'review_sword_essence');
    expect(reviewChoice).toBeDefined();
    expect(reviewChoice?.effects ?? []).toHaveLength(0);
  });

  it('exposes strongly typed anpingDemoBundle & loadAnpingDemoRegistry from ./bundle entry', () => {
    const reg = loadAnpingDemoRegistry();
    expect(anpingDemoBundle.schema_version).toBe(1);
    expect(reg.bundleId).toBe('anping-demo');
    expect(loadAnpingDemoRegistry()).toBe(reg);
  });
});

describe('@wuxia/content-schema negative L1 / L2a / E-R2-03 / ascii_layout guards', () => {
  it('rejects residual graphic map_coord and image/icon fields (L1_FORBIDDEN_GRAPHIC_FIELD)', () => {
    const badNodeBundle = cloneBundle(getCompiledAnpingBundle()) as unknown as Record<
      string,
      unknown
    >;
    const nodes = badNodeBundle.nodes as Array<Record<string, unknown>>;
    nodes[0] = {
      ...nodes[0],
      map_coord: { x: 12, y: 34 },
    };

    const res = validateContentBundle(badNodeBundle);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'L1_FORBIDDEN_GRAPHIC_FIELD')).toBe(true);
    expect(() => assertValidContentBundle(badNodeBundle)).toThrow(ContentValidationError);

    // Also verify YAML compiler rejects map_coord directly in YAML files
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wuxia-schema-test-'));
    try {
      fs.cpSync(DEFAULT_CONTENT_DIR, tmpRoot, { recursive: true });
      const mapsYamlPath = path.join(tmpRoot, 'packs/anping_demo/maps.yaml');
      const rawYaml = fs.readFileSync(mapsYamlPath, 'utf8');
      fs.writeFileSync(
        mapsYamlPath,
        `${rawYaml}\n  - id: bad_coord_node\n    name: 测试节点\n    outdoor: true\n    map_coord: { x: 1, y: 2 }\n    desc: 测试文本\n    inline_inspectables: []\n    exits: []\n    npcs: []\n`,
        'utf8',
      );
      const yamlRes = compileContentFromDir({
        contentDir: tmpRoot,
        packIds: ['anping_demo'],
      });
      expect(yamlRes.ok).toBe(false);
      expect(yamlRes.issues.some((i) => i.code === 'L1_FORBIDDEN_GRAPHIC_FIELD')).toBe(true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('rejects unsupported newer schema_version and duplicate entity IDs', () => {
    const futureBundle = cloneBundle(getCompiledAnpingBundle());
    futureBundle.schema_version = CONTENT_SCHEMA_VERSION + 1;
    const futureRes = validateContentBundle(futureBundle);
    expect(futureRes.ok).toBe(false);
    expect(futureRes.issues[0]?.code).toBe('L1_UNSUPPORTED_SCHEMA_VERSION');
    expect(() => createContentRegistry(futureBundle)).toThrow(/schema_version/);

    const dupBundle = cloneBundle(getCompiledAnpingBundle());
    const firstNpc = dupBundle.npcs[0];
    if (!firstNpc) throw new Error('Expected at least 1 NPC');
    dupBundle.npcs.push(cloneBundle(firstNpc));
    const dupRes = validateContentBundle(dupBundle);
    expect(dupRes.ok).toBe(false);
    expect(dupRes.issues.some((i) => i.code === 'L1_DUPLICATE_ID')).toBe(true);
  });

  it('rejects dangling L2a cross-entity references across exits, NPCs, skills, items, and dialogues', () => {
    const badExit = cloneBundle(getCompiledAnpingBundle());
    badExit.nodes[0]?.exits.push({
      dir: 'west',
      target: 'non_existent_node',
      label: '虚空断路',
    });
    const exitRes = validateContentBundle(badExit);
    expect(exitRes.ok).toBe(false);
    expect(
      exitRes.issues.some(
        (i) => i.code === 'L2A_DANGLING_REF' && i.path.includes('exits') && i.path.endsWith('target'),
      ),
    ).toBe(true);

    const badNpcRefs = cloneBundle(getCompiledAnpingBundle());
    const npc = badNpcRefs.npcs[0];
    if (!npc) throw new Error('Expected NPC');
    npc.dialogue_root = 'dlg_missing_root';
    npc.teachable_skills.push({ skill_id: 'skill_ghost', max_level: 10 });
    npc.drops.push({ item_id: 'item_ghost', chance: 0.5, min: 1, max: 1 });
    const npcRes = validateContentBundle(badNpcRefs);
    expect(npcRes.ok).toBe(false);
    expect(npcRes.issues.filter((i) => i.code === 'L2A_DANGLING_REF').length).toBeGreaterThanOrEqual(
      3,
    );

    const badDlgRefs = cloneBundle(getCompiledAnpingBundle());
    const dlg = badDlgRefs.dialogues[0];
    const startNode = dlg?.nodes.start;
    if (!startNode) throw new Error('Expected dialogue start node');
    startNode.choices.push({
      id: 'broken_jump',
      label: '跳往悬空对话节点',
      next_node: 'missing_dialogue_step',
      visibility_condition: { type: 'has_key_item', item_id: 'item_coarse_cloth' },
      effects: [{ type: 'teleport', target_node_id: 'missing_teleport_target' }],
    });
    const dlgRes = validateContentBundle(badDlgRefs);
    expect(dlgRes.ok).toBe(false);
    expect(dlgRes.issues.filter((i) => i.code === 'L2A_DANGLING_REF').length).toBeGreaterThanOrEqual(
      3,
    );
  });

  it('rejects E-R2-03 inline_inspectables missing keyword or same-paragraph gap < 4 Hanzi', () => {
    const missingKwBundle = cloneBundle(getCompiledAnpingBundle());
    const westNode = missingKwBundle.nodes[0];
    if (!westNode) throw new Error('Expected westNode');
    westNode.inline_inspectables.push({
      keyword: '不存在的石碑',
      action_id: 'inspect_ghost_stele',
      once: false,
      effects: [{ type: 'narrative', text: '空无一物。' }],
    });
    const missingRes = validateContentBundle(missingKwBundle);
    expect(missingRes.ok).toBe(false);
    expect(missingRes.issues.some((i) => i.code === 'E_R2_03_KEYWORD_MISSING')).toBe(true);

    // Same-paragraph gap < 4 Hanzi (only 2 Hanzi "旁有" between 【旧酒旗】 and 【斑驳木箱】)
    const tightGapBundle = cloneBundle(getCompiledAnpingBundle());
    const innNode = tightGapBundle.nodes.find((n) => n.id === 'anping_inn');
    if (!innNode) throw new Error('Expected innNode');
    innNode.desc = '门前挑着【旧酒旗】，旁有【斑驳木箱】。';
    const tightRes = validateContentBundle(tightGapBundle);
    expect(tightRes.ok).toBe(false);
    expect(tightRes.issues.some((i) => i.code === 'E_R2_03_KEYWORD_SPACING')).toBe(true);

    // Exactly 4 Hanzi gap ("旁边搁着") passes spacing check
    const validFourGapBundle = cloneBundle(getCompiledAnpingBundle());
    const innNodeOk = validFourGapBundle.nodes.find((n) => n.id === 'anping_inn');
    if (!innNodeOk) throw new Error('Expected innNodeOk');
    innNodeOk.desc = '门前挑着【旧酒旗】，旁边搁着【斑驳木箱】。';
    const validGapRes = validateContentBundle(validFourGapBundle);
    expect(validGapRes.ok).toBe(true);
  });

  it('rejects ascii_layout > 14 cols, halfwidth/ambiguous characters, and overlapping cells', () => {
    // 1) max_cols > 14
    const wideBundle = cloneBundle(getCompiledAnpingBundle());
    const region1 = wideBundle.regions[0];
    if (!region1?.ascii_layout) throw new Error('Expected ascii_layout');
    region1.ascii_layout.max_cols = 15;
    const wideRes = validateContentBundle(wideBundle);
    expect(wideRes.ok).toBe(false);

    // 2) Halfwidth ASCII character in cell label
    const halfwidthBundle = cloneBundle(getCompiledAnpingBundle());
    const region2 = halfwidthBundle.regions[0];
    if (!region2?.ascii_layout?.cells[0]) throw new Error('Expected cell 0');
    region2.ascii_layout.cells[0].label = '西街A';
    const halfwidthRes = validateContentBundle(halfwidthBundle);
    expect(halfwidthRes.ok).toBe(false);
    expect(halfwidthRes.issues.some((i) => i.code === 'L1_ASCII_LAYOUT_INVALID')).toBe(true);

    // 3) East Asian ambiguous width character in legend (U+25C6 black diamond)
    const ambiguousBundle = cloneBundle(getCompiledAnpingBundle());
    const region3 = ambiguousBundle.regions[0];
    if (!region3?.ascii_layout) throw new Error('Expected ascii_layout');
    region3.ascii_layout.legend = '◆当前所在';
    const ambiguousRes = validateContentBundle(ambiguousBundle);
    expect(ambiguousRes.ok).toBe(false);
    expect(ambiguousRes.issues.some((i) => i.code === 'L1_ASCII_LAYOUT_INVALID')).toBe(true);

    // 4) Cell overflowing 14-column boundary (col 10 + width 6 = 16 > 14)
    const overflowBundle = cloneBundle(getCompiledAnpingBundle());
    const region4 = overflowBundle.regions[0];
    if (!region4?.ascii_layout?.cells[2]) throw new Error('Expected cell 2');
    region4.ascii_layout.cells[2].col = 10;
    const overflowRes = validateContentBundle(overflowBundle);
    expect(overflowRes.ok).toBe(false);
    expect(overflowRes.issues.some((i) => i.code === 'L1_ASCII_LAYOUT_INVALID')).toBe(true);

    // 5) Overlapping cells on the same row (row 2: [0..5] and [4..9])
    const overlapBundle = cloneBundle(getCompiledAnpingBundle());
    const region5 = overlapBundle.regions[0];
    if (!region5?.ascii_layout?.cells[2]) throw new Error('Expected cell 2');
    region5.ascii_layout.cells[2].col = 4;
    const overlapRes = validateContentBundle(overlapBundle);
    expect(overlapRes.ok).toBe(false);
    expect(
      overlapRes.issues.some(
        (i) => i.code === 'L1_ASCII_LAYOUT_INVALID' && i.message.includes('overlap'),
      ),
    ).toBe(true);

    // 6) M0-W2-E-06: col > 13 or row > 64 upper-bound clamping
    const colOutOfBound = cloneBundle(getCompiledAnpingBundle());
    const region6 = colOutOfBound.regions[0];
    if (!region6?.ascii_layout?.cells[0]) throw new Error('Expected cell 0');
    region6.ascii_layout.cells[0].col = 14;
    expect(validateContentBundle(colOutOfBound).ok).toBe(false);

    const rowOutOfBound = cloneBundle(getCompiledAnpingBundle());
    const region7 = rowOutOfBound.regions[0];
    if (!region7?.ascii_layout?.cells[0]) throw new Error('Expected cell 0');
    region7.ascii_layout.cells[0].row = 65;
    expect(validateContentBundle(rowOutOfBound).ok).toBe(false);
  });

  it('rejects unknown or unclosed prose placeholders (M0-W2-D-07) and incompatible NPC equipped_skills slots (M0-W2-E-06)', () => {
    // 1) Unknown placeholder {unknown_var} & legacy {actor} mismatch
    const badPlaceholderBundle = cloneBundle(getCompiledAnpingBundle());
    const swordSkill = badPlaceholderBundle.skills.find((s) => s.id === 'skill_qingfeng_sword');
    if (!swordSkill) throw new Error('Expected skill_qingfeng_sword');
    swordSkill.attack_prose = ['{unknown_var}挥剑刺向{target}！'];
    const unknownPlaceholderRes = validateContentBundle(badPlaceholderBundle);
    expect(unknownPlaceholderRes.ok).toBe(false);
    expect(
      unknownPlaceholderRes.issues.some(
        (i) => i.code === 'L1_PROSE_TEMPLATE_INVALID' && i.message.includes('{unknown_var}'),
      ),
    ).toBe(true);

    // 2) Unclosed brace "{attacker" or stray "}"
    const unclosedBraceBundle = cloneBundle(getCompiledAnpingBundle());
    const activeMove = unclosedBraceBundle.skills.find((s) => s.id === 'skill_qingfeng_sword')
      ?.actives[0];
    if (!activeMove) throw new Error('Expected activeMove');
    activeMove.cast_prose = '{attacker剑光一闪直刺{target}！';
    const unclosedRes = validateContentBundle(unclosedBraceBundle);
    expect(unclosedRes.ok).toBe(false);
    expect(
      unclosedRes.issues.some(
        (i) => i.code === 'L1_PROSE_TEMPLATE_INVALID' && i.message.includes('Unclosed "{"'),
      ),
    ).toBe(true);

    const strayCloseBundle = cloneBundle(getCompiledAnpingBundle());
    strayCloseBundle.realms.dodge_prose = ['{target}闪身避开}了来招。'];
    const strayCloseRes = validateContentBundle(strayCloseBundle);
    expect(strayCloseRes.ok).toBe(false);
    expect(
      strayCloseRes.issues.some(
        (i) => i.code === 'L1_PROSE_TEMPLATE_INVALID' && i.message.includes('Unmatched "}"'),
      ),
    ).toBe(true);

    // Also verify YAML compileContentFromDir (content:lint pipeline) rejects invalid prose placeholder
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wuxia-prose-lint-'));
    try {
      fs.cpSync(DEFAULT_CONTENT_DIR, tmpRoot, { recursive: true });
      const skillsYamlPath = path.join(tmpRoot, 'core/basic-skills.yaml');
      const rawSkills = fs.readFileSync(skillsYamlPath, 'utf8');
      fs.writeFileSync(
        skillsYamlPath,
        rawSkills.replace('{attacker}沉肩坠肘', '{actor}沉肩坠肘'),
        'utf8',
      );
      const lintRes = compileContentFromDir({
        contentDir: tmpRoot,
        packIds: ['anping_demo'],
      });
      expect(lintRes.ok).toBe(false);
      expect(
        lintRes.issues.some(
          (i) => i.code === 'L1_PROSE_TEMPLATE_INVALID' && i.message.includes('{actor}'),
        ),
      ).toBe(true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }

    // 3) M0-W2-E-06: NPC equipped_skills slot_category compatibility (e.g. dodge/force/knowledge in weapon or parry slot)
    const badNpcSlotBundle = cloneBundle(getCompiledAnpingBundle());
    const instructor = badNpcSlotBundle.npcs.find((n) => n.id === 'npc_wu_instructor');
    if (!instructor) throw new Error('Expected npc_wu_instructor');
    instructor.combat_stats.equipped_skills.weapon = 'basic_dodge';
    instructor.combat_stats.equipped_skills.parry = 'skill_guiyuan_force';
    const slotRes = validateContentBundle(badNpcSlotBundle);
    expect(slotRes.ok).toBe(false);
    const slotMismatches = slotRes.issues.filter((i) => i.code === 'L2A_SLOT_MISMATCH');
    expect(slotMismatches).toHaveLength(2);
  });

  it('validates NodeDef.rest_spot enum (inn/bed allowed, unknown value rejected)', () => {
    const bedBundle = cloneBundle(getCompiledAnpingBundle());
    const west = bedBundle.nodes.find((n) => n.id === 'anping_west');
    if (!west) throw new Error('Expected anping_west');
    west.rest_spot = 'bed';
    expect(validateContentBundle(bedBundle).ok).toBe(true);

    const badSpotBundle = cloneBundle(getCompiledAnpingBundle()) as unknown as Record<string, unknown>;
    const nodes = badSpotBundle.nodes as Array<Record<string, unknown>>;
    nodes[0] = { ...nodes[0], rest_spot: 'street' };
    expect(validateContentBundle(badSpotBundle).ok).toBe(false);
  });

  it('validates v0.1.2 SkillDef.idle_rate_bonus refinement and clock.offline_cap_sec >= 0', () => {
    // Non-basic force skill with idle_rate_bonus in [0, 0.5] passes
    const validBonusBundle = cloneBundle(getCompiledAnpingBundle());
    const forceSk = validBonusBundle.skills.find((s) => s.id === 'skill_guiyuan_force');
    if (!forceSk) throw new Error('Expected skill_guiyuan_force');
    forceSk.idle_rate_bonus = 0.3;
    expect(validateContentBundle(validBonusBundle).ok).toBe(true);

    // Reject idle_rate_bonus > 0.5 or < 0
    const tooHighBundle = cloneBundle(getCompiledAnpingBundle());
    tooHighBundle.skills.find((s) => s.id === 'skill_guiyuan_force')!.idle_rate_bonus = 0.51;
    expect(validateContentBundle(tooHighBundle).ok).toBe(false);

    const negBonusBundle = cloneBundle(getCompiledAnpingBundle());
    negBonusBundle.skills.find((s) => s.id === 'skill_guiyuan_force')!.idle_rate_bonus = -0.05;
    expect(validateContentBundle(negBonusBundle).ok).toBe(false);

    // Reject idle_rate_bonus on basic force skill (is_basic: true)
    const basicForceBundle = cloneBundle(getCompiledAnpingBundle());
    basicForceBundle.skills.find((s) => s.id === 'basic_force')!.idle_rate_bonus = 0.1;
    expect(validateContentBundle(basicForceBundle).ok).toBe(false);

    // Reject idle_rate_bonus on non-force special skill (weapon)
    const weaponSkillBundle = cloneBundle(getCompiledAnpingBundle());
    weaponSkillBundle.skills.find((s) => s.id === 'skill_qingfeng_sword')!.idle_rate_bonus = 0.1;
    expect(validateContentBundle(weaponSkillBundle).ok).toBe(false);

    // Allow offline_cap_sec === 0 (unlimited) and positive values; reject negative
    const capZeroBundle = cloneBundle(getCompiledAnpingBundle());
    capZeroBundle.balance.clock.offline_cap_sec = 0;
    expect(validateContentBundle(capZeroBundle).ok).toBe(true);

    const capNegBundle = cloneBundle(getCompiledAnpingBundle());
    capNegBundle.balance.clock.offline_cap_sec = -1;
    expect(validateContentBundle(capNegBundle).ok).toBe(false);
  });

  it('supports atomic bundle write, path traversal guard, and CLI lint entry', () => {
    const traversalRes = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: ['../core'],
    });
    expect(traversalRes.ok).toBe(false);
    expect(traversalRes.issues[0]?.code).toBe('L1_SCHEMA_INVALID');

    expect(runCli(['unknown'])).toBe(1);
    expect(runCli(['lint'])).toBe(0);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wuxia-atomic-bundle-'));
    try {
      const outPath = path.join(tmpDir, 'test.bundle.json');
      const bundle = getCompiledAnpingBundle();
      writeBundleAtomic(outPath, bundle);

      expect(fs.existsSync(outPath)).toBe(true);
      const rawBytes = fs.readFileSync(outPath);
      // Strict UTF-8 without BOM + LF check
      expect(rawBytes[0]).not.toBe(0xef);
      const text = rawBytes.toString('utf8');
      expect(text.includes('\r\n')).toBe(false);

      const remainingTmp = fs.readdirSync(tmpDir).filter((f) => f.endsWith('.tmp'));
      expect(remainingTmp).toEqual([]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
