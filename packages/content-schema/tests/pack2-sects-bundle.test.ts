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

function compilePack2WorldStandalone(): ContentBundle {
  const targets = loadBundleTargets({
    contentDir: DEFAULT_CONTENT_DIR,
    outDir: DEFAULT_DIST_DIR,
  });
  const worldTarget = targets.find((t) => t.id === 'wuxia-world');
  const compiled = compileContentFromDir({
    contentDir: DEFAULT_CONTENT_DIR,
    packIds: ['anping_town', 'pack2_sects'],
    bundleId: 'pack2-sects-standalone',
    ...(worldTarget?.balanceOverrides ? { balanceOverrides: worldTarget.balanceOverrides } : {}),
  });
  expect(compiled.issues).toEqual([]);
  expect(compiled.ok).toBe(true);
  if (!compiled.bundle) {
    throw new Error('Expected compiled [anping_town, pack2_sects] bundle');
  }
  return compiled.bundle;
}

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

describe('v1.0.0 Wave B Pack 2 (anping_town + pack2_sects) Bundle & Invariants Audit', () => {
  it('keeps anping-demo byte-frozen while wuxia-world mounts pack2_sects with luck_cap=100 and smooth 60..180 tuition tiers', () => {
    const targets = loadBundleTargets({
      contentDir: DEFAULT_CONTENT_DIR,
      outDir: DEFAULT_DIST_DIR,
    });
    const demoTarget = targets.find((t) => t.id === 'anping-demo');
    const worldTarget = targets.find((t) => t.id === 'wuxia-world');

    expect(demoTarget?.packs).toEqual(['anping_demo']);
    expect(demoTarget?.balanceOverrides).toBeUndefined();
    expect(worldTarget?.packs.slice(0, 2)).toEqual(['anping_town', 'pack2_sects']);
    expect(worldTarget?.balanceOverrides?.character?.luck_cap).toBe(100);

    const tiers = worldTarget?.balanceOverrides?.economy?.literacy_tuition_tiers ?? [];
    expect(tiers.some((t) => t.max_level === 60 && t.gold_cost === 50)).toBe(true);
    expect(tiers.some((t) => t.max_level === 80 && t.gold_cost === 150)).toBe(true);
    expect(tiers.some((t) => t.max_level === 100 && t.gold_cost === 400)).toBe(true);
    expect(tiers.some((t) => t.max_level === 120 && t.gold_cost === 900)).toBe(true);
    expect(tiers.some((t) => t.max_level >= 180 && t.gold_cost === 2500)).toBe(true);

    // Frozen anping-demo bundle hash untouched
    const distDemo = JSON.parse(fs.readFileSync(DEMO_BUNDLE_PATH, 'utf8')) as ContentBundle;
    expect(distDemo.content_hash.startsWith('9a356704a90a')).toBe(true);

    // Dist wuxia-world is valid, UTF-8 no BOM, LF-only, within gzip budget
    const worldRaw = fs.readFileSync(WORLD_BUNDLE_PATH);
    expect(worldRaw[0]).not.toBe(0xef);
    expect(worldRaw.toString('utf8').includes('\r\n')).toBe(false);
    const distWorld = assertValidContentBundle(JSON.parse(worldRaw.toString('utf8')) as unknown);
    const gzBytes = zlib.gzipSync(worldRaw, { level: 9 }).byteLength;
    if (distWorld.pack_ids.length === 2) {
      expect(gzBytes).toBeLessThanOrEqual(153_600);
    } else {
      expect(gzBytes).toBeLessThanOrEqual(262_144);
    }
  }, 30_000);

  it('compiles exact 25 nodes, 5 regions, 5 fly anchors, 34 NPCs (<=3/room), synced patches, bidirectional 0-FP graph, and 14-col maps', () => {
    const bundle = compilePack2WorldStandalone();
    const validation = validateContentBundle(bundle, { strictPureWuxiaGates: true });
    expect(validation.ok).toBe(true);
    expect(validation.issues).toEqual([]);
    expect(validation.warnings ?? []).toEqual([]);

    const reg = createContentRegistry(bundle);

    // Exact [anping_town, pack2_sects] counts ([PM-V100-P0-01] isolated from Pack 3!)
    expect(reg.nodes).toHaveLength(25);
    expect(reg.regions).toHaveLength(5);
    expect(reg.npcs).toHaveLength(34);
    expect(reg.skills).toHaveLength(32);

    // 6 fly anchors (including anchor_anping_yamen)
    const anchorIds = [...reg.flyAnchorsById.keys()].sort();
    expect(anchorIds).toEqual([
      'anchor_anping_west',
      'anchor_anping_yamen',
      'anchor_central_crossroads',
      'anchor_hanmei_pass',
      'anchor_yuntai_foot',
      'anchor_zhenyuan_gate',
    ]);

    // Verify cross-pack append-only patches synced to BOTH bundle.nodes AND regions[].nodes
    const anpingRegion = reg.regions.find((r) => r.region_id === 'anping_town');
    expect(anpingRegion).toBeDefined();
    for (const [fromId, toId] of [
      ['anping_south_pond', 'central_crossroads'],
      ['anping_north_road', 'central_north_pass'],
    ] as const) {
      expect(reg.getNode(fromId)?.exits.some((e) => e.target === toId)).toBe(true);
      expect(
        anpingRegion?.nodes.find((n) => n.id === fromId)?.exits.some((e) => e.target === toId),
      ).toBe(true);
    }
    expect(reg.getNode('anping_inn')?.npcs).toContain('npc_p2_lone_hero_chu');
    expect(reg.getNode('anping_inn')?.npcs).toHaveLength(3);
    expect(anpingRegion?.nodes.find((n) => n.id === 'anping_inn')?.npcs).toContain(
      'npc_p2_lone_hero_chu',
    );
    expect(reg.getNpc('npc_anping_chen_butou')?.bounty_board).toBe('righteous');
    expect(reg.getNpc('npc_p2_yan_jiuzhen')?.bounty_board).toBe('evil');
    expect(
      reg
        .getNpc('npc_anping_gu_xiansheng')
        ?.teachable_skills.find((t) => t.skill_id === 'skill_literacy')?.max_level,
    ).toBe(180);
    expect(
      reg
        .getNpc('npc_anping_zhang_tailor')
        ?.shop?.stock?.some((s) => s.item_id === 'item_acc_brass_glasses'),
    ).toBe(true);
    expect(
      reg
        .getNpc('npc_anping_bai_yaoshi')
        ?.shop?.stock?.some((s) => s.item_id === 'item_med_jiedu_pill'),
    ).toBe(true);

    // Every node: 1 <= exits <= 4, <= 3 NPCs, strict bidirectional exits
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
    expect(placedNpcIds.size).toBe(34);

    // 25/25 forward reachable AND 25/25 unconditional 0-FP returnable to anping_home (excluding fly_anchor)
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
    expect(forward.size).toBe(25);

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
    expect(returnable.size).toBe(25);

    // Every region has a valid 14-col pure fullwidth ascii_layout covering 100% of its nodes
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

  it('enforces anti-cutoff 1st-gen mentors, [V1-REC-01] Bagua gender only on join_sect, pure-wuxia skills, Gate-M1..M3, and L1 copy rules', () => {
    const bundle = compilePack2WorldStandalone();
    const reg = createContentRegistry(bundle);

    // 1) All 3 sects' 1st-gen mentors NEVER lock teachable_skills with teacher == self
    for (const entryMentorId of [
      'npc_p2_yuntai_songfeng',
      'npc_p2_bagua_tie_zhenyue',
      'npc_p2_lingxue_lingshuang',
    ]) {
      const mentor = reg.getNpc(entryMentorId)!;
      expect(mentor.teachable_skills.length).toBeGreaterThanOrEqual(8);
      for (const ts of mentor.teachable_skills) {
        expect(conditionLocksTeacherSelf(ts.condition, entryMentorId)).toBe(false);
      }
    }

    // 2) [V1-REC-01] Bagua exits & spar choices have ZERO gender restrictions; gender only appears on join_sect choices
    for (const nodeId of ['zhenyuan_gate', 'zhenyuan_yard', 'zhenyuan_hall']) {
      const node = reg.getNode(nodeId)!;
      for (const ex of node.exits) {
        expect(conditionMentionsGender(ex.visibility_condition)).toBe(false);
        expect(conditionMentionsGender(ex.enable_condition)).toBe(false);
      }
    }
    for (const dlgId of [
      'dlg_p2_bagua_tie_zhenyue',
      'dlg_p2_bagua_han_qianren',
      'dlg_p2_bagua_yan_zidian',
    ]) {
      const dlg = reg.getDialogue(dlgId)!;
      for (const dNode of Object.values(dlg.nodes)) {
        for (const ch of dNode.choices) {
          const isSpar = ch.effects?.some((e) => e.type === 'start_combat' && e.mode === 'spar');
          const isJoin = ch.effects?.some((e) => e.type === 'join_sect');
          if (isSpar) {
            expect(conditionMentionsGender(ch.visibility_condition)).toBe(false);
            expect(conditionMentionsGender(ch.enable_condition)).toBe(false);
          }
          if (isJoin) {
            expect(conditionMentionsGender(ch.enable_condition)).toBe(true);
          }
        }
      }
    }

    // 3) Sect force skills carry exact idle_rate_bonus & all Pack 2 skills obey pure-wuxia prose rules
    expect(reg.getSkill('skill_xuanzhen_liangyi_force')?.idle_rate_bonus).toBe(0.3);
    expect(reg.getSkill('skill_bagua_zhenyue_force')?.idle_rate_bonus).toBe(0.25);
    expect(reg.getSkill('skill_lingxue_hanyu_force')?.idle_rate_bonus).toBe(0.25);
    expect(reg.getSkill('skill_xiaoyao_shixue_jin')?.passive_lifesteal?.max_ratio).toBeLessThanOrEqual(0.3);

    const hanmeiMove = reg
      .getSkill('skill_lingxue_hanmei_sword')
      ?.actives.find((a) => a.id === 'act_lingxue_dianxing');
    expect(hanmeiMove?.hits).toBe(5);
    expect(hanmeiMove?.bonus_hits_when?.bonus_hits).toBe(1);

    for (const sk of reg.skills) {
      expect(sk.slot_category).not.toBe('magic');
      expect(codePointLength(sk.name)).toBeLessThanOrEqual(8);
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

    // 4) Gate-M2/M3: armor caps, manual protection, key item protection, shop anti-arbitrage
    const maxPdefBySlot = new Map<string, number>();
    for (const item of reg.items) {
      expect(codePointLength(item.name)).toBeLessThanOrEqual(10);
      if (item.equip_slot === 'weapon') {
        expect(item.equip_stats?.atk ?? 0).toBeLessThanOrEqual(95);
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
    const chishaMove = reg
      .getSkill('skill_xiaoyao_chisha_claw')
      ?.actives.find((a) => a.id === 'act_chisha_ranmai');
    expect(chishaMove?.self_hp_cost_pct).toBe(0.08);
    expect(chishaMove?.desc).toContain('自损少许精血');
    expect(chishaMove?.desc).not.toContain('%');
    const totalMaxPdef = [...maxPdefBySlot.values()].reduce((acc, v) => acc + v, 0);
    expect(totalMaxPdef).toBeLessThanOrEqual(165);
    expect(reg.getItem('key_p2_hanmei_jade_slip')?.key_item).toBe(true);

    // 5) Strict 360x780 L1 copy discipline, zero Emoji, zero forbidden jargon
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
        }
      }
    }
  });
});
