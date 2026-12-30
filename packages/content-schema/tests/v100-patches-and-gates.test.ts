import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONTENT_DIR, compileContentFromDir } from '../src/cli.js';
import {
  createContentRegistry,
  validateContentBundle,
  type ContentBundle,
} from '../src/index.js';

function cloneBundle<T>(value: T): T {
  return structuredClone(value);
}

function getBaseDemoBundle(): ContentBundle {
  const res = compileContentFromDir({
    contentDir: DEFAULT_CONTENT_DIR,
    packIds: ['anping_demo'],
    bundleId: 'anping-demo',
  });
  expect(res.ok).toBe(true);
  if (!res.bundle) throw new Error('Expected compiled bundle');
  return res.bundle;
}

function withTempContentDir(fn: (tmpDir: string) => void): void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wuxia-v100-patch-'));
  try {
    fs.cpSync(DEFAULT_CONTENT_DIR, tmpDir, { recursive: true });
    fn(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

describe('v1.0.0 Cross-Pack pack.yaml / patches.yaml Compiler & Sync Guards', () => {
  it('applies append-only node_patches, dialogue_patches, and npc_patches (set_bounty_board + monotonic max_level) while syncing bundle.nodes and regions[].nodes ([ENG-V100-02], [PM-V100-P0-02])', () => {
    withTempContentDir((tmpDir) => {
      const p2Dir = path.join(tmpDir, 'packs', 'pack2_mock');
      fs.mkdirSync(p2Dir, { recursive: true });

      fs.writeFileSync(
        path.join(p2Dir, 'pack.yaml'),
        [
          'pack_id: pack2_mock',
          'name: 测试扩展包',
          'version: "1.0.0"',
          'depends_on:',
          '  - anping_town',
          '',
        ].join('\n'),
        'utf8',
      );

      fs.writeFileSync(
        path.join(p2Dir, 'maps.yaml'),
        [
          'region_id: central_road',
          'region_name: 中原官道',
          'nodes:',
          '  - id: central_crossroads',
          '    name: 中原驿道',
          '    outdoor: true',
          '    safe_zone: true',
          '    desc: 官道南北通衢，路旁立着茶棚与告示牌。',
          '    inline_inspectables: []',
          '    exits:',
          '      - { dir: north, target: anping_south_pond, label: 安平南郊 }',
          '    npcs:',
          '      - npc_p2_yan_test',
          '',
        ].join('\n'),
        'utf8',
      );

      fs.writeFileSync(
        path.join(p2Dir, 'npcs.yaml'),
        [
          'npcs:',
          '  - id: npc_p2_yan_test',
          '    name: 阎九针',
          '    title: 暗榜接引',
          '    gender: male',
          '    role_tag: quest',
          '    alignment: evil',
          '    kill_morals_delta: 4',
          '    look_desc: 黑衣细目，袖中藏针。',
          '    killable: false',
          '    can_spar: false',
          '    bounty_board: evil',
          '    forge_smith: true',
          '    ai_profile: master',
          '    teachable_skills: []',
          '    drops: []',
          '    combat_stats:',
          '      str: 20',
          '      agi: 20',
          '      int: 20',
          '      bon: 20',
          '      hp: 200',
          '      maxhp: 200',
          '      full_hp: 200',
          '      fp: 100',
          '      maxfp: 100',
          '      fp_plus: 5',
          '      exp: 5000',
          '      atk: 20',
          '      pdef: 10',
          '      hit: 10',
          '      eva: 10',
          '      skill_levels: {}',
          '      equipped_skills: {}',
          '',
        ].join('\n'),
        'utf8',
      );

      fs.writeFileSync(
        path.join(p2Dir, 'patches.yaml'),
        [
          'node_patches:',
          '  - node_id: anping_south_pond',
          '    add_exits:',
          '      - { dir: south, target: central_crossroads, label: 中原驿道 }',
          '    add_npcs:',
          '      - npc_p2_yan_test',
          'dialogue_patches:',
          '  - dialogue_id: dlg_anping_chen_butou',
          '    add_nodes:',
          '      v100_bounty_board_info:',
          '        lines:',
          '          - { speaker_name: 陈捕头, text: 官府新发悬赏榜文，侠士不妨一试。 }',
          '        choices:',
          '          - { id: ch_v100_bounty_back, label: 多谢捕头, end: true }',
          '    append_choices:',
          '      start:',
          '        - id: ch_ask_v100_bounty_info',
          '          label: 打听九州悬赏',
          '          next_node: v100_bounty_board_info',
          'npc_patches:',
          '  - npc_id: npc_anping_chen_butou',
          '    set_bounty_board: righteous',
          '  - npc_id: npc_anping_gu_xiansheng',
          '    add_teachable_skills:',
          '      - { skill_id: skill_literacy, max_level: 180 }',
          '',
        ].join('\n'),
        'utf8',
      );

      const compiled = compileContentFromDir({
        contentDir: tmpDir,
        packIds: ['anping_town', 'pack2_mock'],
        bundleId: 'wuxia-world-p2',
        balanceOverrides: {
          character: {
            starter_node_id: 'anping_home',
            respawn_node_id: 'anping_home',
            max_learned_skills: 30,
            luck_cap: 100,
          },
        },
      });

      expect(compiled.issues).toEqual([]);
      expect(compiled.ok).toBe(true);
      const bundle = compiled.bundle!;
      expect(bundle.balance.character.luck_cap).toBe(100);

      // [ENG-V100-02] Verify BOTH bundle.nodes AND regions[].nodes received the patched exit & NPC!
      const topSouthPond = bundle.nodes.find((n) => n.id === 'anping_south_pond');
      const regionSouthPond = bundle.regions
        .find((r) => r.region_id === 'anping_town')
        ?.nodes.find((n) => n.id === 'anping_south_pond');
      expect(topSouthPond?.exits.some((e) => e.target === 'central_crossroads')).toBe(true);
      expect(regionSouthPond?.exits.some((e) => e.target === 'central_crossroads')).toBe(true);
      expect(topSouthPond?.npcs).toContain('npc_p2_yan_test');
      expect(regionSouthPond?.npcs).toContain('npc_p2_yan_test');

      // [PM-V100-P0-02] Verify set_bounty_board and monotonic skill max_level expansion
      const chen = bundle.npcs.find((n) => n.id === 'npc_anping_chen_butou');
      expect(chen?.bounty_board).toBe('righteous');
      const gu = bundle.npcs.find((n) => n.id === 'npc_anping_gu_xiansheng');
      expect(gu?.teachable_skills.find((t) => t.skill_id === 'skill_literacy')?.max_level).toBe(180);

      const dlgChen = bundle.dialogues.find((d) => d.id === 'dlg_anping_chen_butou');
      expect(dlgChen?.nodes.v100_bounty_board_info).toBeDefined();
      expect(dlgChen?.nodes.start?.choices.some((c) => c.id === 'ch_ask_v100_bounty_info')).toBe(true);

      // Registry extracts static rumorTextById cleanly
      const reg = createContentRegistry(bundle);
      expect(reg.rumorTextById.size).toBeGreaterThan(0);
    });
  });

  it('rejects duplicate IDs, non-monotonic skill shrinking, double set_bounty_board, and unsatisfied depends_on in patches', () => {
    withTempContentDir((tmpDir) => {
      const pBadDir = path.join(tmpDir, 'packs', 'pack_bad');
      fs.mkdirSync(pBadDir, { recursive: true });
      fs.writeFileSync(
        path.join(pBadDir, 'pack.yaml'),
        'pack_id: pack_bad\nname: 异常包\ndepends_on: [nonexistent_pack]\n',
        'utf8',
      );
      fs.writeFileSync(
        path.join(pBadDir, 'patches.yaml'),
        [
          'npc_patches:',
          '  - npc_id: npc_anping_gu_xiansheng',
          '    add_teachable_skills:',
          '      - { skill_id: skill_literacy, max_level: 50 }',
          '  - npc_id: npc_anping_chen_butou',
          '    set_bounty_board: righteous',
          '  - npc_id: npc_anping_chen_butou',
          '    set_bounty_board: evil',
          '',
        ].join('\n'),
        'utf8',
      );

      const res = compileContentFromDir({
        contentDir: tmpDir,
        packIds: ['anping_town', 'pack_bad'],
      });
      expect(res.ok).toBe(false);
      expect(res.issues.some((i) => i.code === 'L2A_DANGLING_REF' && i.path.includes('depends_on'))).toBe(true);
      // After removing depends_on error, patch duplicate checks trigger
      fs.writeFileSync(
        path.join(pBadDir, 'pack.yaml'),
        'pack_id: pack_bad\nname: 异常包\ndepends_on: [anping_town]\n',
        'utf8',
      );
      const res2 = compileContentFromDir({
        contentDir: tmpDir,
        packIds: ['anping_town', 'pack_bad'],
      });
      expect(res2.ok).toBe(false);
      expect(res2.issues.some((i) => i.code === 'L1_DUPLICATE_ID' && i.message.includes('monotonic'))).toBe(true);
      expect(res2.issues.some((i) => i.code === 'L1_DUPLICATE_ID' && i.message.includes('bounty_board'))).toBe(true);
    });
  });
});

describe('v1.0.0 AST Extensions, Rumor Consistency, Zero-FP Graph BFS, and Gate-M1..M3', () => {
  it('validates teacher condition, join_sect / clear_combat_status / trigger_ending effects, and deep active/skill fields', () => {
    const bundle = cloneBundle(getBaseDemoBundle());
    const dlg = bundle.dialogues[0]!;
    dlg.nodes.start!.choices.push({
      id: 'v100_ast_test',
      label: '师承与终局校验',
      visibility_condition: { type: 'teacher', op: '==', value: 'npc_wu_instructor' },
      effects: [
        { type: 'join_sect', sect_id: 'sect_xuanzhen', teacher_id: 'npc_wu_instructor' },
        { type: 'clear_combat_status', status: 'poison' },
        { type: 'trigger_ending', ending_id: 'ending_righteous', title: '正道长存', summary: '侠名留世。' },
      ],
    });
    const sword = bundle.skills.find((s) => s.id === 'skill_qingfeng_sword')!;
    sword.hp_cap_bonus = { min_level: 80, min_age: 20, divisor: 10 };
    sword.passive_lifesteal = { level_divisor: 500, max_ratio: 0.25 };
    sword.actives.push({
      id: 'act_v100_posture',
      name: '凝剑架势',
      desc: '蓄势加攻护体',
      kind: 'martial',
      consumes_turn: false,
      unlock_level: 10,
      fp_cost: 15,
      mp_cost: 0,
      cooldown_rounds: 3,
      hits: 0,
      hit_bonus: 0,
      damage_multiplier: 0,
      flat_damage_bonus: 0,
      status_effects: [
        { target: 'self', kind: 'atk', delta: 12, duration_rounds: 2 },
        { target: 'self', kind: 'pdef', delta: 20, duration_rounds: 2 },
      ],
      self_stun_rounds: 0,
      cast_prose: '{attacker}收剑蓄势，周身剑意隐隐流转。',
    });
    sword.actives.push({
      id: 'act_v100_six_hits',
      name: '落梅六剑',
      desc: '连刺六剑',
      kind: 'martial',
      consumes_turn: true,
      unlock_level: 30,
      fp_cost: 30,
      mp_cost: 0,
      cooldown_rounds: 3,
      hits: 4,
      bonus_hits_when: {
        condition: { type: 'has_key_item', item_id: 'key_wuguan_badge' },
        bonus_hits: 2,
      },
      hit_bonus: 20,
      damage_multiplier: 0.65,
      flat_damage_bonus: 5,
      ignore_pdef_pct: 0.3,
      internal_injury_mode: 'guaranteed',
      fp_drain: 15,
      lifesteal_pct: 0.1,
      status_effects: [{ target: 'enemy', kind: 'disarm', duration_rounds: 2 }],
      self_stun_rounds: 0,
      cast_prose: '{attacker}剑光如雪，连挥数剑直取{target}{part}！',
    });

    const okRes = validateContentBundle(bundle);
    expect(okRes.ok).toBe(true);

    // Rejects hits + bonus_hits > 6 and status pdef > 35 and passive_lifesteal > 0.30
    const badHits = cloneBundle(bundle);
    badHits.skills.find((s) => s.id === 'skill_qingfeng_sword')!.actives[2]!.bonus_hits_when!.bonus_hits = 3;
    expect(validateContentBundle(badHits).ok).toBe(false);

    const badPdefBuff = cloneBundle(bundle);
    badPdefBuff.skills.find((s) => s.id === 'skill_qingfeng_sword')!.actives[1]!.status_effects![1]!.delta = 36;
    expect(validateContentBundle(badPdefBuff).ok).toBe(false);

    const badLifesteal = cloneBundle(bundle);
    badLifesteal.skills.find((s) => s.id === 'skill_qingfeng_sword')!.passive_lifesteal!.max_ratio = 0.31;
    expect(validateContentBundle(badLifesteal).ok).toBe(false);
  });

  it('catches L2A_RUMOR_TEXT_CONFLICT across dialogues/inspectables', () => {
    const bundle = cloneBundle(getBaseDemoBundle());
    bundle.dialogues[0]!.nodes.start!.choices.push({
      id: 'conflict_rumor_choice',
      label: '冲突传闻',
      effects: [{ type: 'add_rumor', rumor_id: 'rumor_anping_well', text: '与老井原传闻截然不同的文本。' }],
    });
    const res = validateContentBundle(bundle);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'L2A_RUMOR_TEXT_CONFLICT')).toBe(true);
  });

  it('catches L2A_GRAPH_UNREACHABLE and L2A_GRAPH_TRAP_NODE strictly excluding fly_anchor ([PM-V100-P1-02])', () => {
    // 1) Trap node: has fly_anchor and conditional return exit, but NO unconditional 0-FP exit back to starter!
    const trapBundle = cloneBundle(getBaseDemoBundle());
    trapBundle.nodes[0]!.exits.push({
      dir: 'west',
      target: 'trap_cave',
      label: '幽暗深窟',
    });
    const trapNode = {
      id: 'trap_cave',
      name: '幽暗深窟',
      region_id: 'anping_town',
      outdoor: true,
      safe_zone: false,
      fly_anchor: {
        anchor_id: 'anchor_trap_cave',
        label: '幽暗深窟',
        min_dodge_efflv: 10,
        fp_cost: 50,
      },
      desc: '四壁绝险的深窟。',
      inline_inspectables: [],
      exits: [
        {
          dir: 'east' as const,
          target: 'anping_west',
          label: '返回西街',
          enable_condition: { type: 'stat' as const, key: 'fp' as const, op: '>=' as const, value: 100 },
        },
      ],
      npcs: [],
    };
    trapBundle.nodes.push(trapNode);
    trapBundle.regions[0]!.nodes.push(trapNode);

    const trapRes = validateContentBundle(trapBundle);
    expect(trapRes.ok).toBe(false);
    expect(trapRes.issues.some((i) => i.code === 'L2A_GRAPH_TRAP_NODE' && i.message.includes('trap_cave'))).toBe(true);

    // 2) Unreachable island node
    const islandBundle = cloneBundle(getBaseDemoBundle());
    const islandNode = {
      id: 'lost_island',
      name: '孤悬荒岛',
      region_id: 'anping_town',
      outdoor: true,
      safe_zone: false,
      desc: '无船可渡的孤岛。',
      inline_inspectables: [],
      exits: [{ dir: 'east' as const, target: 'anping_west', label: '游回西街' }],
      npcs: [],
    };
    islandBundle.nodes.push(islandNode);
    islandBundle.regions[0]!.nodes.push(islandNode);

    const islandRes = validateContentBundle(islandBundle);
    expect(islandRes.ok).toBe(false);
    expect(islandRes.issues.some((i) => i.code === 'L2A_GRAPH_UNREACHABLE' && i.message.includes('lost_island'))).toBe(true);
  });

  it('enforces Gate-M1 (0 magic/maxmp/food/water, whip generic, name caps), Gate-M2 (anti-255), and Gate-M3 (manual lock)', () => {
    // Gate-M1: food mutation rejected
    const badFood = cloneBundle(getBaseDemoBundle());
    badFood.items.find((i) => i.id === 'item_steamed_bun')!.use_effects = [
      { type: 'add_stat', key: 'food', delta: 30 },
    ];
    expect(validateContentBundle(badFood).issues.some((i) => i.code === 'L1_GATE_M1_VIOLATION')).toBe(true);

    // Gate-M1: non-exempt whip with slash damage_category rejected
    const badWhip = cloneBundle(getBaseDemoBundle());
    badWhip.items.push({
      id: 'item_new_whip',
      name: '流霞长鞭',
      desc: '长鞭',
      type: 'weapon',
      key_item: false,
      stackable: false,
      price: 100,
      droppable: true,
      sellable: true,
      burnable: false,
      usable_in_combat: false,
      usable_out_of_combat: false,
      consumable: false,
      equip_slot: 'weapon',
      weapon_type: 'whip',
      damage_category: 'slash',
      equip_stats: { atk: 30 },
    });
    expect(validateContentBundle(badWhip).issues.some((i) => i.code === 'L1_GATE_M1_VIOLATION')).toBe(true);

    // Gate-M2: static weapon atk > 95, single armor pdef > 60, and sum armor pdef > 165 rejected ([V100-WA-D1-06])
    const opWeapon = cloneBundle(getBaseDemoBundle());
    opWeapon.items.find((i) => i.id === 'item_long_sword')!.equip_stats = { atk: 96 };
    expect(validateContentBundle(opWeapon).issues.some((i) => i.code === 'L1_GATE_M2_VIOLATION')).toBe(true);

    const opSingleArmor = cloneBundle(getBaseDemoBundle());
    opSingleArmor.items.push({
      id: 'item_op_robe',
      name: '玄铁重铠',
      desc: '过厚重甲',
      type: 'armor',
      key_item: false,
      stackable: false,
      price: 500,
      droppable: true,
      sellable: true,
      burnable: false,
      usable_in_combat: false,
      usable_out_of_combat: false,
      consumable: false,
      equip_slot: 'clothes',
      equip_stats: { pdef: 61 },
    });
    expect(validateContentBundle(opSingleArmor).issues.some((i) => i.code === 'L1_GATE_M2_VIOLATION')).toBe(true);

    const opSumArmor = cloneBundle(getBaseDemoBundle());
    const armorSlots = ['clothes', 'vest', 'shoes', 'belt'] as const;
    armorSlots.forEach((slot, idx) => {
      opSumArmor.items.push({
        id: `item_sum_armor_${idx}`,
        name: `重甲部件${idx}`,
        desc: '护具',
        type: 'armor',
        key_item: false,
        stackable: false,
        price: 500,
        droppable: true,
        sellable: true,
        burnable: false,
        usable_in_combat: false,
        usable_out_of_combat: false,
        consumable: false,
        equip_slot: slot,
        equip_stats: { pdef: 45 },
      });
    });
    expect(validateContentBundle(opSumArmor).issues.some((i) => i.code === 'L1_GATE_M2_VIOLATION')).toBe(true);

    // Gate-M3: droppable manual rejected
    const badManual = cloneBundle(getBaseDemoBundle());
    badManual.items.push({
      id: 'item_bad_manual',
      name: '破军拳谱',
      desc: '奇书',
      type: 'manual',
      key_item: false,
      stackable: false,
      price: 0,
      droppable: true,
      sellable: false,
      burnable: false,
      usable_in_combat: false,
      usable_out_of_combat: false,
      consumable: false,
      manual_skills: [{ skill_id: 'skill_qingfeng_sword', max_level: 100 }],
    });
    expect(validateContentBundle(badManual).issues.some((i) => i.code === 'L1_GATE_M3_VIOLATION')).toBe(true);
  });

  it('enforces [W1A-E1-04] 360x780 copy hard caps, L2A_DIALOGUE_NO_EXIT, L2A_TEACHER_SOFTLOCK, and forge_condition ref checks', () => {
    // 1) 360x780 mobile copy length caps (node.name > 8, npc.name > 6, exit.label > 6, desc > 160, brief_desc > 45, choice.label > 24, line > 100)
    const longCopy = cloneBundle(getBaseDemoBundle());
    longCopy.nodes[0]!.name = '九个汉字超长地名啊';
    longCopy.npcs[0]!.name = '七个字的超长名';
    longCopy.nodes[0]!.exits[0]!.label = '七字超长去向名';
    longCopy.nodes[0]!.desc = `${longCopy.nodes[0]!.desc}${'江湖风云变幻莫测'.repeat(25)}`;
    longCopy.nodes[0]!.brief_desc = '重访极简描述过长测试文案'.repeat(5);
    longCopy.dialogues[0]!.nodes.start!.lines[0]!.text = '长台词测试'.repeat(22);
    longCopy.dialogues[0]!.nodes.start!.choices[0]!.label = '这是一条超过二十四个汉字长度上限的超长对话选项标签文本';
    const copyRes = validateContentBundle(longCopy);
    expect(copyRes.ok).toBe(false);
    expect(copyRes.issues.filter((i) => i.code === 'L1_GATE_M1_VIOLATION').length).toBeGreaterThanOrEqual(7);

    // 2) L2A_DIALOGUE_NO_EXIT: two nodes looping with zero exit choices
    const loopDlg = cloneBundle(getBaseDemoBundle());
    loopDlg.dialogues[0]!.nodes['loop_a'] = {
      lines: [{ text: '循环甲。' }],
      choices: [{ id: 'to_b', label: '去乙', next_node: 'loop_b' }],
    };
    loopDlg.dialogues[0]!.nodes['loop_b'] = {
      lines: [{ text: '循环乙。' }],
      choices: [{ id: 'to_a', label: '回甲', next_node: 'loop_a' }],
    };
    loopDlg.dialogues[0]!.nodes.start!.choices.push({
      id: 'enter_loop',
      label: '坠入循环',
      next_node: 'loop_a',
    });
    const loopRes = validateContentBundle(loopDlg);
    expect(loopRes.ok).toBe(false);
    expect(loopRes.issues.some((i) => i.code === 'L2A_DIALOGUE_NO_EXIT')).toBe(true);

    // 3) L2A_TEACHER_SOFTLOCK: entry mentor of a >=2 mentor sect locking teachable skill with teacher == self
    const lockMentor = cloneBundle(getBaseDemoBundle());
    const senior = structuredClone(lockMentor.npcs[0]!);
    senior.id = 'npc_xuanzhen_senior';
    senior.name = '玄真长老';
    senior.sect_id = 'sect_xuanzhen';
    senior.teachable_skills = [{ skill_id: 'skill_qingfeng_sword', max_level: 120 }];
    const junior = lockMentor.npcs[0]!;
    junior.sect_id = 'sect_xuanzhen';
    junior.teachable_skills = [
      {
        skill_id: 'basic_sword',
        max_level: 60,
        condition: { type: 'teacher', op: '==', value: junior.id },
      },
    ];
    lockMentor.npcs.push(senior);
    const lockRes = validateContentBundle(lockMentor);
    expect(lockRes.ok).toBe(false);
    expect(lockRes.issues.some((i) => i.code === 'L2A_TEACHER_SOFTLOCK')).toBe(true);

    // 4) L2A_TEACHER_SOFTLOCK: non-basic skill whose required_basic has no teacher/manual source
    const unlearnableBasic = cloneBundle(getBaseDemoBundle());
    for (const npc of unlearnableBasic.npcs) {
      npc.teachable_skills = npc.teachable_skills.filter((t) => t.skill_id !== 'basic_sword');
    }
    const unlearnRes = validateContentBundle(unlearnableBasic);
    expect(unlearnRes.ok).toBe(false);
    expect(unlearnRes.issues.some((i) => i.code === 'L2A_TEACHER_SOFTLOCK')).toBe(true);

    // 5) forge_condition validates referenced flag/item/skill/npc cleanly
    const badForgeCond = cloneBundle(getBaseDemoBundle());
    badForgeCond.npcs[0]!.forge_smith = true;
    badForgeCond.npcs[0]!.forge_condition = { type: 'has_item', item_id: 'item_does_not_exist' };
    const forgeCondRes = validateContentBundle(badForgeCond);
    expect(forgeCondRes.ok).toBe(false);
    expect(forgeCondRes.issues.some((i) => i.code === 'L2A_DANGLING_REF' && i.path.includes('forge_condition'))).toBe(true);
  });
});
