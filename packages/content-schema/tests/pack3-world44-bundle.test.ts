import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONTENT_DIR,
  DEFAULT_DIST_DIR,
  compileContentFromDir,
  loadBundleTargets,
} from '../src/cli.js';
import {
  assertValidContentBundle,
  codePointLength,
  countHanzi,
  createContentRegistry,
  findFirstNonFullwidthChar,
  validateContentBundle,
  type ConditionExpr,
  type ContentBundle,
  type Direction,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(__dirname, '../dist/wuxia-world.bundle.json');
const DEMO_BUNDLE_PATH = path.resolve(__dirname, '../dist/anping-demo.bundle.json');

const OPPOSITE_DIR: Partial<Record<Direction, Direction>> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
  northeast: 'southwest',
  southwest: 'northeast',
  northwest: 'southeast',
  southeast: 'northwest',
  up: 'down',
  down: 'up',
  enter: 'out',
  out: 'enter',
};

function conditionMentionsGender(cond: ConditionExpr | null | undefined): boolean {
  if (!cond) return false;
  if ('all' in cond) return cond.all.some((sub) => conditionMentionsGender(sub));
  if ('any' in cond) return cond.any.some((sub) => conditionMentionsGender(sub));
  if ('not' in cond) return conditionMentionsGender(cond.not);
  return cond.type === 'gender';
}

function conditionLocksTeacherSelf(cond: ConditionExpr | null | undefined, npcId: string): boolean {
  if (!cond) return false;
  if ('all' in cond) return cond.all.some((sub) => conditionLocksTeacherSelf(sub, npcId));
  if ('any' in cond) return cond.any.some((sub) => conditionLocksTeacherSelf(sub, npcId));
  if ('not' in cond) return conditionLocksTeacherSelf(cond.not, npcId);
  return cond.type === 'teacher' && cond.op === '==' && cond.value === npcId;
}

describe('v1.0.0 Wave C Full 44-Node Jianghu World (Pack 1+2+3) Bundle Audit', () => {
  it('mounts all 3 packs in wuxia-world, keeps anping-demo byte-frozen, and satisfies <= 256 KiB gzip-9 budget', () => {
    const targets = loadBundleTargets({
      contentDir: DEFAULT_CONTENT_DIR,
      outDir: DEFAULT_DIST_DIR,
    });
    const demoTarget = targets.find((t) => t.id === 'anping-demo');
    const worldTarget = targets.find((t) => t.id === 'wuxia-world');

    expect(demoTarget?.packs).toEqual(['anping_demo']);
    expect(worldTarget?.packs).toEqual(['anping_town', 'pack2_sects', 'pack3_jianghu_finale']);
    expect(worldTarget?.balanceOverrides?.character?.luck_cap).toBe(100);
    expect(worldTarget?.balanceOverrides?.economy?.tuition_mode).toBe('per_level');

    // Byte-frozen anping-demo check
    const distDemo = JSON.parse(fs.readFileSync(DEMO_BUNDLE_PATH, 'utf8')) as ContentBundle;
    expect(distDemo.content_hash.startsWith('9a356704a90a')).toBe(true);

    // Fresh compilation matches dist wuxia-world hash deterministically
    const compiled = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: worldTarget!.packs,
      bundleId: worldTarget!.id,
      ...(worldTarget?.balanceOverrides ? { balanceOverrides: worldTarget.balanceOverrides } : {}),
    });
    expect(compiled.ok).toBe(true);
    expect(compiled.issues).toEqual([]);
    expect(compiled.warnings ?? []).toEqual([]);

    const rawBytes = fs.readFileSync(WORLD_BUNDLE_PATH);
    expect(rawBytes[0]).not.toBe(0xef);
    expect(rawBytes.toString('utf8').includes('\r\n')).toBe(false);

    const distWorld = assertValidContentBundle(JSON.parse(rawBytes.toString('utf8')) as unknown, {
      strictPureWuxiaGates: true,
    });
    expect(distWorld.content_hash).toBe(compiled.bundle?.content_hash);

    const gzBytes = zlib.gzipSync(rawBytes, { level: 9 }).byteLength;
    expect(gzBytes).toBeLessThanOrEqual(262_144);
  }, 30_000);

  it('verifies exact 44 nodes, 11 regions, 10 fly anchors, 63 NPCs (59 placed <=3/room + 4 isolated escort), 49 skills, 14 key items, bidirectional 0-FP graph, and 14-col maps', () => {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as unknown;
    const validation = validateContentBundle(raw, { strictPureWuxiaGates: true });
    expect(validation.ok).toBe(true);
    expect(validation.issues).toEqual([]);
    expect(validation.warnings ?? []).toEqual([]);

    const reg = createContentRegistry(validation.bundle!);

    expect(reg.nodes).toHaveLength(44);
    expect(reg.regions).toHaveLength(11);
    expect(reg.npcs).toHaveLength(63);
    expect(reg.skills).toHaveLength(49);

    // Exact 10 fly anchors (including anchor_anping_yamen; Six Ridges & Guixu Altar deliberately have NO fly anchors)
    const anchorIds = [...reg.flyAnchorsById.keys()].sort();
    expect(anchorIds).toEqual([
      'anchor_anping_west',
      'anchor_anping_yamen',
      'anchor_central_crossroads',
      'anchor_chilian_post',
      'anchor_hanmei_pass',
      'anchor_huajian_path',
      'anchor_jianlu_gate',
      'anchor_xuanying_ferry',
      'anchor_yuntai_foot',
      'anchor_zhenyuan_gate',
    ]);
    for (const noAnchorId of [
      'hanya_ridge',
      'chiyan_fort',
      'duanhun_ravine',
      'tieji_slope',
      'shuanglang_cove',
      'heifeng_stronghold',
      'guixu_altar',
    ]) {
      expect(reg.getNode(noAnchorId)?.fly_anchor ?? null).toBeNull();
    }

    // Exact 14 key items (all with dedup_key)
    const keyItems = reg.items.filter((i) => i.key_item);
    expect(keyItems).toHaveLength(14);
    for (const ki of keyItems) {
      expect(ki.dedup_key).toBeTruthy();
      expect(ki.droppable).toBe(false);
      expect(ki.sellable).toBe(false);
      expect(ki.burnable).toBe(false);
    }

    // Cross-pack append-only patches synced to BOTH bundle.nodes AND regions[].nodes
    const hubExitPairs = [
      ['anping_north_road', 'hanya_ridge'],
      ['central_north_pass', 'jianlu_gate'],
      ['central_crossroads', 'central_south_road'],
      ['central_crossroads', 'xuanying_ferry'],
      ['central_south_road', 'huajian_path'],
      ['central_south_road', 'chilian_post'],
      ['central_south_road', 'guixu_altar'],
    ] as const;
    for (const [fromId, toId] of hubExitPairs) {
      expect(reg.getNode(fromId)?.exits.some((e) => e.target === toId)).toBe(true);
      const region = reg.regions.find((r) => r.nodes.some((n) => n.id === fromId));
      expect(region?.nodes.find((n) => n.id === fromId)?.exits.some((e) => e.target === toId)).toBe(true);
    }

    // Every node: 1 <= exits <= 4, <= 3 NPCs, strict opposite-direction bidirectional exits
    const placedNpcIds = new Set<string>();
    for (const node of reg.nodes) {
      expect(node.exits.length).toBeGreaterThanOrEqual(1);
      expect(node.exits.length).toBeLessThanOrEqual(4);
      expect(node.npcs.length).toBeLessThanOrEqual(3);
      for (const npcId of node.npcs) placedNpcIds.add(npcId);

      for (const ex of node.exits) {
        const target = reg.getNode(ex.target);
        expect(target).toBeDefined();
        const opp = OPPOSITE_DIR[ex.dir];
        const hasReverse = target?.exits.some(
          (rev) => rev.target === node.id && (!opp || rev.dir === opp),
        );
        expect(hasReverse).toBe(true);
      }
    }
    expect(placedNpcIds.size).toBe(59);

    // 44/44 forward reachable AND 44/44 0-FP unconditional walking returnable to anping_home (excluding fly_anchor)
    const forward = new Set<string>(['anping_home']);
    const fq = ['anping_home'];
    while (fq.length > 0) {
      const cur = reg.getNode(fq.shift()!)!;
      for (const ex of cur.exits) {
        if (!forward.has(ex.target)) {
          forward.add(ex.target);
          fq.push(ex.target);
        }
      }
    }
    expect(forward.size).toBe(44);

    const revAdj = new Map<string, string[]>();
    for (const node of reg.nodes) {
      for (const ex of node.exits) {
        if (!ex.visibility_condition && !ex.enable_condition) {
          const list = revAdj.get(ex.target) ?? [];
          list.push(node.id);
          revAdj.set(ex.target, list);
        }
      }
    }
    const returnable = new Set<string>(['anping_home']);
    const rq = ['anping_home'];
    while (rq.length > 0) {
      const cur = rq.shift()!;
      for (const prev of revAdj.get(cur) ?? []) {
        if (!returnable.has(prev)) {
          returnable.add(prev);
          rq.push(prev);
        }
      }
    }
    expect(returnable.size).toBe(44);

    // All 11 regions have valid 14-col pure fullwidth ascii_layout covering 100% of region nodes
    for (const region of reg.regions) {
      const layout = region.ascii_layout;
      expect(layout).toBeDefined();
      expect(layout?.max_cols).toBe(14);
      expect(findFirstNonFullwidthChar(layout!.legend)).toBeNull();
      const cellIds = new Set(layout!.cells.map((c) => c.node_id));
      expect(cellIds.size).toBe(region.nodes.length);
      for (const node of region.nodes) {
        expect(cellIds.has(node.id)).toBe(true);
      }
      for (const cell of layout!.cells) {
        expect(findFirstNonFullwidthChar(cell.label)).toBeNull();
        expect(cell.col + codePointLength(cell.label) + 2).toBeLessThanOrEqual(14);
      }
    }
  });

  it('enforces [V1-REC-01] Huajian female lock only on join_sect, 6-sect anti-cutoff, pure-wuxia Gate-M1..M3, and L1 copy rules', () => {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as unknown;
    const reg = createContentRegistry(assertValidContentBundle(raw, { strictPureWuxiaGates: true }));

    // 1) All 6 sects' 1st-gen entry mentors NEVER lock teachable_skills with teacher == self
    for (const entryMentorId of [
      'npc_p2_yuntai_songfeng',
      'npc_p2_bagua_tie_zhenyue',
      'npc_p2_lingxue_lingshuang',
      'npc_p3_huajian_meipopo',
      'npc_p3_chilian_fang_zhishi',
      'npc_p3_xuanying_chenyuan',
    ]) {
      const mentor = reg.getNpc(entryMentorId)!;
      expect(mentor.teachable_skills.length).toBeGreaterThanOrEqual(8);
      for (const ts of mentor.teachable_skills) {
        expect(conditionLocksTeacherSelf(ts.condition, entryMentorId)).toBe(false);
      }
    }

    // 2) [V1-REC-01] Huajian exits, spar choices, and stele claim choices have ZERO gender restrictions
    for (const nodeId of ['huajian_path', 'huajian_pavilion', 'huajian_chamber']) {
      const node = reg.getNode(nodeId)!;
      for (const ex of node.exits) {
        expect(conditionMentionsGender(ex.visibility_condition)).toBe(false);
        expect(conditionMentionsGender(ex.enable_condition)).toBe(false);
      }
    }
    for (const dlgId of [
      'dlg_p3_huajian_meipopo',
      'dlg_p3_huajian_su_wanci',
      'dlg_p3_huajian_sang_feihong',
      'dlg_p3_huajian_li_qingyi',
    ]) {
      const dlg = reg.getDialogue(dlgId)!;
      for (const dNode of Object.values(dlg.nodes)) {
        for (const ch of dNode.choices) {
          const isSpar = ch.effects?.some((e) => e.type === 'start_combat');
          const isStele = ch.effects?.some(
            (e) => e.type === 'give_item' && e.item_id === 'key_p3_stele_huajian',
          );
          const isJoin = ch.effects?.some((e) => e.type === 'join_sect');
          if (isSpar || isStele) {
            expect(conditionMentionsGender(ch.visibility_condition)).toBe(false);
            expect(conditionMentionsGender(ch.enable_condition)).toBe(false);
          }
          if (isJoin) {
            expect(conditionMentionsGender(ch.enable_condition)).toBe(true);
          }
        }
      }
    }

    // 3) Pack 3 force idle_rate_bonus, sect passives, and pure-wuxia prose rules
    expect(reg.getSkill('skill_huajian_fanghua_force')?.idle_rate_bonus).toBe(0.3);
    expect(reg.getSkill('skill_chilian_huyuan_force')?.idle_rate_bonus).toBe(0.25);
    expect(reg.getSkill('skill_xuanying_cangming_force')?.idle_rate_bonus).toBe(0.25);
    expect(reg.getSkill('skill_xiaoyao_yangyuan_force')?.idle_rate_bonus).toBe(0.3);
    expect(reg.getSkill('skill_huajian_zhuyan_art')?.passive_stat_bonus).toEqual({
      stat: 'face',
      divisor: 10,
    });
    expect(reg.getSkill('skill_chilian_xiayi_lore')?.hp_cap_bonus).toEqual({
      min_level: 80,
      min_age: 20,
      divisor: 10,
    });

    for (const sk of reg.skills) {
      expect(sk.slot_category).not.toBe('magic');
      expect(codePointLength(sk.name)).toBeLessThanOrEqual(8);
      if (sk.weapon_type === 'whip' && sk.id !== 'basic_whip') {
        expect(sk.damage_category).toBe('generic');
      }
      for (const act of sk.actives) {
        expect(act.kind).toBe('martial');
        expect(act.mp_cost).toBe(0);
        expect(codePointLength(act.name)).toBeLessThanOrEqual(8);
        expect(/[。！]$/.test(act.cast_prose)).toBe(true);
        if (sk.slot_category === 'unarmed') {
          expect(act.cast_prose).not.toContain('{weapon}');
        }
        if (
          sk.slot_category === 'weapon' &&
          !sk.is_basic &&
          !sk.id.startsWith('skill_qingfeng') &&
          act.hits > 0
        ) {
          expect(act.cast_prose).toContain('{weapon}');
        }
      }
      for (const p of sk.attack_prose ?? []) {
        expect(/[。！]$/.test(p)).toBe(true);
        if (sk.slot_category === 'unarmed') expect(p).not.toContain('{weapon}');
        if (sk.slot_category === 'weapon' && !sk.is_basic && !sk.id.startsWith('skill_qingfeng')) {
          expect(p).toContain('{weapon}');
        }
      }
      for (const p of [...(sk.dodge_prose ?? []), ...(sk.parry_prose ?? [])]) {
        expect(/[。！]$/.test(p)).toBe(true);
      }
    }

    // 4) Gate-M2 & Gate-M3: armor caps (sum == 152 <= 165), static weapon <= 95, all 5 manuals protected & warn about 逍遥散人
    const maxPdefBySlot = new Map<string, number>();
    const manuals = reg.items.filter((i) => i.type === 'manual');
    expect(manuals).toHaveLength(5);
    for (const item of reg.items) {
      expect(codePointLength(item.name)).toBeLessThanOrEqual(10);
      if (item.equip_slot === 'weapon') {
        expect(item.equip_stats?.atk ?? 0).toBeLessThanOrEqual(95);
        if (item.weapon_type === 'whip' && item.id !== 'item_leather_whip') {
          expect(item.damage_category).toBe('generic');
        }
      } else if (item.equip_slot) {
        const pdef = item.equip_stats?.pdef ?? 0;
        expect(pdef).toBeLessThanOrEqual(60);
        maxPdefBySlot.set(item.equip_slot, Math.max(maxPdefBySlot.get(item.equip_slot) ?? 0, pdef));
      }
      if (item.type === 'manual') {
        expect(item.key_item).toBe(false);
        expect(item.droppable).toBe(false);
        expect(item.sellable).toBe(false);
        expect(item.burnable).toBe(false);
        expect((item.manual_skills ?? []).length).toBeGreaterThanOrEqual(2);
        expect(item.desc).toContain('逍遥散人');
      }
    }
    const totalMaxPdef = [...maxPdefBySlot.values()].reduce((acc, v) => acc + v, 0);
    expect(totalMaxPdef).toBe(152);
    expect(totalMaxPdef).toBeLessThanOrEqual(165);

    // 5) Sword furnace smith & Guixu mutually exclusive morals spawn conditions
    expect(reg.getNpc('npc_p3_jianlu_feng_bailian')?.forge_smith).toBe(true);
    expect(reg.getNpc('npc_p3_jianlu_feng_bailian')?.forge_condition).toBeTruthy();
    expect(reg.getNpc('npc_p3_guixu_shadow')?.spawn_condition).toEqual({
      type: 'stat',
      key: 'morals',
      op: '>=',
      value: 100,
    });
    expect(reg.getNpc('npc_p3_guixu_mingxin')?.spawn_condition).toEqual({
      type: 'stat',
      key: 'morals',
      op: '<',
      value: 100,
    });

    // 6) L1 360x780 copy discipline across all 44 nodes, 59 NPCs, and 59 dialogues
    const forbiddenJargon = [
      '正气',
      '束脩',
      '微醺',
      '醒酒',
      '饱食',
      '饮水',
      '打坐冲关',
      '潜能凝气',
      '暂存箱',
      '暂存待取',
      '卷宗',
      'flag_p1_tipsy',
    ];
    const emojiRegex = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const node of reg.nodes) {
      expect(codePointLength(node.name)).toBeLessThanOrEqual(8);
      expect(codePointLength(node.desc.trim())).toBeLessThanOrEqual(160);
      if (node.brief_desc) expect(codePointLength(node.brief_desc.trim())).toBeLessThanOrEqual(45);
      expect(node.inline_inspectables.length).toBeLessThanOrEqual(2);
      expect(emojiRegex.test(node.desc)).toBe(false);
      for (const term of forbiddenJargon) expect(node.desc).not.toContain(term);
      for (const ins of node.inline_inspectables) {
        for (const eff of ins.effects ?? []) {
          if (eff.type === 'narrative' || eff.type === 'add_rumor') {
            expect(emojiRegex.test(eff.text)).toBe(false);
            for (const term of forbiddenJargon) expect(eff.text).not.toContain(term);
          }
        }
      }
      for (const ex of node.exits) {
        expect(codePointLength(ex.label)).toBeLessThanOrEqual(6);
      }
      if (node.inline_inspectables.length === 2) {
        const [a, b] = node.inline_inspectables;
        const idxA = node.desc.indexOf(a!.keyword);
        const idxB = node.desc.indexOf(b!.keyword);
        const firstEnd = Math.min(idxA, idxB) + (idxA < idxB ? a!.keyword.length : b!.keyword.length);
        const secondStart = Math.max(idxA, idxB);
        expect(countHanzi(node.desc.slice(firstEnd, secondStart))).toBeGreaterThanOrEqual(4);
      }
    }

    for (const npc of reg.npcs) {
      expect(codePointLength(npc.name)).toBeLessThanOrEqual(6);
      expect(npc.combat_stats.mp ?? 0).toBe(0);
      expect(npc.combat_stats.maxmp ?? 0).toBe(0);
    }

    for (const dlg of reg.dialogues) {
      for (const dNode of Object.values(dlg.nodes)) {
        for (const line of dNode.lines) {
          expect(codePointLength(line.text.trim())).toBeLessThanOrEqual(75);
          expect(emojiRegex.test(line.text)).toBe(false);
          for (const term of forbiddenJargon) expect(line.text).not.toContain(term);
        }
        for (const ch of dNode.choices) {
          expect(codePointLength(ch.label)).toBeLessThanOrEqual(24);
          expect(emojiRegex.test(ch.label)).toBe(false);
          for (const term of forbiddenJargon) expect(ch.label).not.toContain(term);
          for (const eff of ch.effects ?? []) {
            if (eff.type === 'narrative' || eff.type === 'add_rumor') {
              expect(emojiRegex.test(eff.text)).toBe(false);
              for (const term of forbiddenJargon) expect(eff.text).not.toContain(term);
            } else if (eff.type === 'trigger_ending') {
              const titleText = eff.title ?? '';
              const summaryText = eff.summary ?? '';
              expect(emojiRegex.test(titleText)).toBe(false);
              expect(emojiRegex.test(summaryText)).toBe(false);
              for (const term of forbiddenJargon) {
                expect(titleText).not.toContain(term);
                expect(summaryText).not.toContain(term);
              }
            }
          }
        }
      }
    }
  });
});
