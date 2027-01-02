import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_CONTENT_DIR, DEFAULT_DIST_DIR, compileContentFromDir } from '../src/cli.js';
import {
  CombatBanterBankDefSchema,
  CombatBanterShardSchema,
  JianghuSocialBankDefSchema,
  JianghuSocialShardSchema,
  createContentRegistry,
  validateBanterPlaceholders,
  validateCombatBanterRefs,
  validateJianghuSocialRefs,
  type ContentValidationIssue,
} from '../src/index.js';

const ANPING_DEMO_FROZEN_SHA256 =
  'BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6';

function withMinimalTempContentDir(fn: (tmpDir: string) => void): void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wuxia-v120-schema-'));
  try {
    fs.cpSync(path.join(DEFAULT_CONTENT_DIR, 'core'), path.join(tmpDir, 'core'), { recursive: true });
    fs.cpSync(path.join(DEFAULT_CONTENT_DIR, 'packs', 'anping_demo'), path.join(tmpDir, 'packs', 'anping_demo'), {
      recursive: true,
    });
    fn(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

describe('v1.2.0 Wave 1 Dual-Stage Social & Banter Schema, 6-Shard Merge & Zero-Zod-Leak Guards', () => {
  let demoRes!: ReturnType<typeof compileContentFromDir>;
  let worldRes!: ReturnType<typeof compileContentFromDir>;

  beforeAll(() => {
    demoRes = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: ['anping_demo'],
      bundleId: 'anping-demo',
    });
    worldRes = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: ['anping_town', 'pack2_sects', 'pack3_jianghu_finale'],
      bundleId: 'wuxia-world',
    });
  }, 30_000);

  it('1) Keeps anping-demo byte-frozen (0 social/banter keys) and mounts full 6-shard social & banter banks on wuxia-world', () => {
    expect(demoRes.ok).toBe(true);
    const demoBundle = demoRes.bundle!;
    expect('jianghu_social' in demoBundle).toBe(false);
    expect('combat_banter' in demoBundle).toBe(false);

    const demoDisk = fs.readFileSync(path.join(DEFAULT_DIST_DIR, 'anping-demo.bundle.json'));
    const sha256 = crypto.createHash('sha256').update(demoDisk).digest('hex').toUpperCase();
    expect(sha256).toBe(ANPING_DEMO_FROZEN_SHA256);

    expect(worldRes.ok).toBe(true);
    const wb = worldRes.bundle!;
    expect(wb.jianghu_social).toBeDefined();
    expect(wb.combat_banter).toBeDefined();

    const social = wb.jianghu_social!;
    const banter = wb.combat_banter!;
    expect(Object.keys(social.nodes)).toHaveLength(63);
    expect(social.ties).toHaveLength(12);
    expect(social.deeds).toHaveLength(20);
    expect(Object.keys(social.hubs)).toHaveLength(10);
    expect(social.minor_echoes).toHaveLength(6);

    expect(Object.keys(banter.meta)).toHaveLength(89);
    expect(Object.keys(banter.addr_table)).toHaveLength(9);
    expect(Object.keys(banter.settlements)).toHaveLength(13);
    expect(Object.keys(banter.voices)).toHaveLength(13);
    expect(Object.keys(banter.overrides).length).toBeGreaterThanOrEqual(22);

    const reg = createContentRegistry(wb);
    expect(reg.socialAdj.get('npc_anping_mingxin')?.some((e) => e.targetId === 'npc_p3_guixu_mingxin' && e.kind === 'E6_ALIAS_OF')).toBe(true);
    expect(reg.socialHubsByNode.size).toBe(10);
    expect((reg.banterRulesByStage.get('os')?.length ?? 0)).toBeGreaterThan(0);

    // Hard zod_leaks=0 guard: registry.ts must only import extractRumorTextMap from ./schemas.js
    const regSrc = fs.readFileSync(path.resolve(DEFAULT_DIST_DIR, '../src/registry.ts'), 'utf8');
    const schemaImports = regSrc.match(/from\s+['"]\.\/schemas\.js['"]/g) ?? [];
    expect(schemaImports).toHaveLength(1);
    expect(regSrc).toContain("import { extractRumorTextMap } from './schemas.js';");
    expect(regSrc).not.toContain("from 'zod'");
  });

  it('2) Enforces zero-colon IDs, 6-slot placeholder whitelist, 『{skill}』 guard, and pose length directly on sub-schemas', () => {
    expect(validateBanterPlaceholders('{addr}接{self}一招！')).toBeNull();
    expect(validateBanterPlaceholders('看{self}这招『{skill}』！')).toBeNull();
    expect(validateBanterPlaceholders('连{refNpc}都败了。')).toBeNull();
    expect(validateBanterPlaceholders('莫非你是{fameName}？')).toBeNull();

    expect(validateBanterPlaceholders('非法占位{unknown}测试')).toMatch(/placeholder/i);
    expect(validateBanterPlaceholders('敌名{enemy}不可入台词')).toMatch(/placeholder/i);
    expect(validateBanterPlaceholders('看招{skill}！')).toMatch(/『\{skill\}』/);

    // Stage & relEvent placeholder guards on CombatBanterShardSchema rules
    const badSkillStage = CombatBanterShardSchema.safeParse({
      rules: [{ id: 'r_bad_sk', stages: ['os'], when: { voice: 'v_bold_hero' }, lines: ['接我『{skill}』！'] }],
    });
    expect(badSkillStage.success).toBe(false);
    const badRefNpcRule = CombatBanterShardSchema.safeParse({
      rules: [{ id: 'r_bad_ref', stages: ['os'], when: { voice: 'v_bold_hero' }, lines: ['连{refNpc}都败了！'] }],
    });
    expect(badRefNpcRule.success).toBe(false);

    // Colon IDs rejected in both partial shards
    const badSocialShard = JianghuSocialShardSchema.safeParse({
      ties: [{ id: 'tie:bad', kind: 'E5_LORE_TIE', a: 'npc_a', b: 'group:liuling' }],
    });
    expect(badSocialShard.success).toBe(false);

    const badBanterShard = CombatBanterShardSchema.safeParse({
      meta: {
        'bty:r_huajian': { voice: 'v_heroine_swift', tp: 'proud_polite', seniority: 'S2' },
      },
    });
    expect(badBanterShard.success).toBe(false);

    // Pose length must be 3..5 chars
    const badPoseShort = CombatBanterShardSchema.safeParse({
      voices: {
        v_bold_hero: {
          tone: 'formal',
          self: '某',
          poses: { neutral: ['微笑'] },
          slots: { os: ['来战吧。'] },
        },
      },
    });
    expect(badPoseShort.success).toBe(false);

    const badPoseLong = CombatBanterShardSchema.safeParse({
      voices: {
        v_bold_hero: {
          tone: 'formal',
          self: '某',
          poses: { neutral: ['拱手抱拳微微一笑'] },
          slots: { os: ['来战吧。'] },
        },
      },
    });
    expect(badPoseLong.success).toBe(false);

    // Bank schemas require all mandatory top-level sections
    expect(JianghuSocialBankDefSchema.safeParse({ nodes: {} }).success).toBe(false);
    expect(CombatBanterBankDefSchema.safeParse({ meta: {} }).success).toBe(false);
  });

  it('3) Validates dangling refs and duplicate IDs/bits via validateJianghuSocialRefs & validateCombatBanterRefs directly', () => {
    const wb = worldRes.bundle!;
    const nodeSet = new Set(wb.nodes.map((n) => n.id));
    const npcSet = new Set(wb.npcs.map((n) => n.id));
    const bountyKeys = new Set([
      ...(wb.bounty_pool?.archetypes.map((a) => `bty_${a.id}`) ?? []),
      'bty_default_r',
      'bty_default_e',
    ]);

    const okSocialIssues: ContentValidationIssue[] = [];
    validateJianghuSocialRefs(wb.jianghu_social!, nodeSet, npcSet, okSocialIssues);
    expect(okSocialIssues).toHaveLength(0);

    const badSocial = structuredClone(wb.jianghu_social!);
    badSocial.nodes['npc_ghost_999'] = {
      circle: 'B',
      seniority: 'S2',
      tp: 'cautious',
      it: 2,
      voice: 'v_bold_hero',
    };
    badSocial.ties.push({
      id: 'tie_01_alias_mingxin',
      kind: 'E5_LORE_TIE',
      a: 'npc_anping_wang_apo',
      b: 'npc_anping_wang_apo',
    });
    badSocial.deeds.push({
      bit: 0,
      id: 'd_dup_bit',
      scope: ['jianghu'],
      min_it: 1,
      pri: 5,
    });
    const badSocialIssues: ContentValidationIssue[] = [];
    validateJianghuSocialRefs(badSocial, nodeSet, npcSet, badSocialIssues);
    expect(badSocialIssues.some((i) => i.code === 'L2A_DANGLING_REF' && i.path.includes('npc_ghost_999'))).toBe(true);
    expect(badSocialIssues.some((i) => i.code === 'L1_DUPLICATE_ID' && i.path.includes('ties'))).toBe(true);
    expect(badSocialIssues.some((i) => i.code === 'L1_DUPLICATE_ID' && i.path.includes('.bit'))).toBe(true);

    const okBanterIssues: ContentValidationIssue[] = [];
    validateCombatBanterRefs(wb.combat_banter!, npcSet, bountyKeys, okBanterIssues);
    expect(okBanterIssues).toHaveLength(0);

    const badBanter = structuredClone(wb.combat_banter!);
    badBanter.meta['bty_nonexistent_arch'] = {
      voice: 'v_bold_hero',
      tp: 'arrogant',
      seniority: 'S2',
    };
    badBanter.overrides['npc_not_in_meta'] = { os: ['一战！'] };
    const badBanterIssues: ContentValidationIssue[] = [];
    validateCombatBanterRefs(badBanter, npcSet, bountyKeys, badBanterIssues);
    expect(badBanterIssues.some((i) => i.path.includes('bty_nonexistent_arch'))).toBe(true);
    expect(badBanterIssues.some((i) => i.path.includes('npc_not_in_meta'))).toBe(true);
  });

  it('4) Rejects duplicate shard keys across YAML shards in compileContentFromDir', () => {
    withMinimalTempContentDir((tmpDir) => {
      const packDir = path.join(tmpDir, 'packs', 'anping_demo');
      fs.writeFileSync(
        path.join(packDir, 'banter_a.yaml'),
        [
          'combat_banter:',
          '  meta:',
          '    npc_wu_instructor: { voice: v_bold_hero, tp: proud_polite, seniority: S2 }',
          '',
        ].join('\n'),
        'utf8',
      );
      fs.writeFileSync(
        path.join(packDir, 'banter_b.yaml'),
        [
          'combat_banter:',
          '  meta:',
          '    npc_wu_instructor: { voice: v_scholar_gentle, tp: cautious, seniority: S3 }',
          '',
        ].join('\n'),
        'utf8',
      );
      const res = compileContentFromDir({
        contentDir: tmpDir,
        packIds: ['anping_demo'],
        bundleId: 'dup-shard-test',
      });
      expect(res.ok).toBe(false);
      expect(res.issues.some((i) => i.code === 'L1_DUPLICATE_ID' && i.path.includes('npc_wu_instructor'))).toBe(true);
    });
  }, 30_000);
});
