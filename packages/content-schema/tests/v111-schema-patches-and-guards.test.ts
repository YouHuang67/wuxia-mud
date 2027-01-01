import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONTENT_DIR, DEFAULT_DIST_DIR, compileContentFromDir } from '../src/cli.js';
import { validateContentBundle, type ContentBundle, type SkillActiveMoveDef } from '../src/index.js';

const ANPING_DEMO_FROZEN_SHA256 =
  'BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6';

function withTempContentDir(fn: (tmpDir: string) => void): void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wuxia-v111-schema-'));
  try {
    fs.cpSync(DEFAULT_CONTENT_DIR, tmpDir, { recursive: true });
    fn(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function makeBaseMove(overrides: Partial<SkillActiveMoveDef> = {}): SkillActiveMoveDef {
  return {
    id: 'act_test_guard',
    name: '测试绝招',
    desc: '用于验证复杂战斗校验规则的测试招式。',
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
    self_stun_rounds: 0,
    cast_prose: '{attacker}运起架势，周身气机凝然！',
    ...overrides,
  };
}

describe('v1.1.1 Schema Guards (RISK-CBT-01..04), skill_patches.add_actives & ui_guide', () => {
  it('enforces RISK-CBT-02/03/04 active move safety invariants in SkillActiveMoveDefSchema', () => {
    const compiled = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: ['anping_demo'],
      bundleId: 'anping-demo',
    });
    expect(compiled.ok).toBe(true);
    const baseBundle = compiled.bundle!;

    const runWithMove = (move: SkillActiveMoveDef) => {
      const b: ContentBundle = structuredClone(baseBundle);
      b.skills.find((s) => s.id === 'skill_qingfeng_sword')!.actives.push(move);
      return validateContentBundle(b);
    };

    // Valid free posture with cd >= 1 and enemy pdef == -15 passes
    expect(
      runWithMove(
        makeBaseMove({
          status_effects: [{ target: 'enemy', kind: 'pdef', delta: -15, duration_rounds: 2 }],
        }),
      ).ok,
    ).toBe(true);

    // 1) consumes_turn=false + cooldown_rounds=0 -> REJECT
    const rFreeZeroCd = runWithMove(makeBaseMove({ consumes_turn: false, cooldown_rounds: 0 }));
    expect(rFreeZeroCd.ok).toBe(false);
    expect(rFreeZeroCd.issues.some((i) => i.message.includes('cooldown_rounds >= 1'))).toBe(true);

    // 2) consumes_turn=false + self_stun_rounds>0 -> REJECT
    const rFreeSelfStun = runWithMove(makeBaseMove({ consumes_turn: false, self_stun_rounds: 1 }));
    expect(rFreeSelfStun.ok).toBe(false);
    expect(rFreeSelfStun.issues.some((i) => i.message.includes('self_stun_rounds'))).toBe(true);

    // 3) hits=0 + target_stun_rounds>0 -> REJECT
    const rZeroHitStun = runWithMove(
      makeBaseMove({ consumes_turn: true, hits: 0, target_stun_rounds: 1 }),
    );
    expect(rZeroHitStun.ok).toBe(false);
    expect(rZeroHitStun.issues.some((i) => i.message.includes('target_stun_rounds'))).toBe(true);

    // 4a) hits=0 + enemy disarm -> REJECT
    const rZeroHitDisarm = runWithMove(
      makeBaseMove({
        consumes_turn: true,
        hits: 0,
        status_effects: [{ target: 'enemy', kind: 'disarm', duration_rounds: 2 }],
      }),
    );
    expect(rZeroHitDisarm.ok).toBe(false);
    expect(rZeroHitDisarm.issues.some((i) => i.message.includes('disarm'))).toBe(true);

    // 4b) hits=0 + enemy pdef < -15 -> REJECT
    const rZeroHitHeavyPdef = runWithMove(
      makeBaseMove({
        consumes_turn: true,
        hits: 0,
        status_effects: [{ target: 'enemy', kind: 'pdef', delta: -16, duration_rounds: 2 }],
      }),
    );
    expect(rZeroHitHeavyPdef.ok).toBe(false);
    expect(rZeroHitHeavyPdef.issues.some((i) => i.message.includes('pdef'))).toBe(true);
  });

  it('merges ui_guide deterministically by pack order, rejects duplicate add_actives, and omits ui_guide key from anping-demo', () => {
    // Compiled anping-demo omits ui_guide completely and matches frozen SHA-256
    const demoPath = path.join(DEFAULT_DIST_DIR, 'anping-demo.bundle.json');
    const demoBytes = fs.readFileSync(demoPath);
    const demoSha = crypto.createHash('sha256').update(demoBytes).digest('hex').toUpperCase();
    expect(demoSha).toBe(ANPING_DEMO_FROZEN_SHA256);

    const demoParsed = JSON.parse(demoBytes.toString('utf8')) as Record<string, unknown>;
    expect('ui_guide' in demoParsed).toBe(false);
    // In-memory compiled anping-demo bundle also omits ui_guide key completely
    const demoInMem = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: ['anping_demo'],
      bundleId: 'anping-demo',
    });
    expect(demoInMem.ok).toBe(true);
    expect('ui_guide' in (demoInMem.bundle as unknown as Record<string, unknown>)).toBe(false);

    // Compiled wuxia-world contains ui_guide and all 52 martial actives (37 non-basic skills)
    const worldCompiled = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: ['anping_town', 'pack2_sects', 'pack3_jianghu_finale'],
      bundleId: 'wuxia-world',
    });
    expect(worldCompiled.ok).toBe(true);
    const world = worldCompiled.bundle!;
    expect(world.ui_guide).toBeDefined();
    expect(world.ui_guide).toContain('一 · 四维属性与资历');
    expect(world.ui_guide).toContain('六 · 多档存档与热更新');
    expect(world.skills.find((s) => s.id === 'skill_guiyuan_force')?.actives.some((a) => a.id === 'act_guiyuan_ningqi')).toBe(true);

    const martialSkills = world.skills.filter((s) => s.actives.some((a) => a.kind === 'martial'));
    const allMartialActives = world.skills.flatMap((s) => s.actives.filter((a) => a.kind === 'martial'));
    expect(martialSkills).toHaveLength(37);
    expect(allMartialActives).toHaveLength(52);
    expect(world.skills.find((s) => s.id === 'skill_bagua_dingyue_palm')?.actives[1]?.name).toBe('定岳双推');

    // Later pack ui_guide deterministically overrides earlier pack; standalone ui_guide patch file is recognized
    withTempContentDir((tmpDir) => {
      const overrideDir = path.join(tmpDir, 'packs', 'pack_guide_override');
      fs.mkdirSync(overrideDir, { recursive: true });
      fs.writeFileSync(
        path.join(overrideDir, 'pack.yaml'),
        'pack_id: pack_guide_override\nname: 指南覆写测试\ndepends_on: [anping_town]\n',
        'utf8',
      );
      fs.writeFileSync(
        path.join(overrideDir, 'guide_override.yaml'),
        'ui_guide: "覆盖版玩法指南测试"\n',
        'utf8',
      );
      const ovRes = compileContentFromDir({
        contentDir: tmpDir,
        packIds: ['anping_town', 'pack_guide_override'],
        bundleId: 'test-override',
      });
      expect(ovRes.ok).toBe(true);
      expect(ovRes.bundle?.ui_guide).toBe('覆盖版玩法指南测试');

      // Standalone skill_patches file (not named patches.yaml) is recognized and applied
      fs.writeFileSync(
        path.join(overrideDir, 'extra_skill_patches.yaml'),
        [
          'skill_patches:',
          '  - skill_id: skill_guiyuan_force',
          '    add_actives:',
          '      - id: act_test_standalone_patch',
          '        name: 独立补招',
          '        desc: 验证独立 skill_patches 文件自动识别。',
          '        kind: martial',
          '        consumes_turn: false',
          '        unlock_level: 20',
          '        fp_cost: 20',
          '        mp_cost: 0',
          '        cooldown_rounds: 3',
          '        hits: 0',
          '        hit_bonus: 0',
          '        damage_multiplier: 0',
          '        flat_damage_bonus: 0',
          '        self_stun_rounds: 0',
          '        cast_prose: "{attacker}默运真气，稳固丹田。"',
          '',
        ].join('\n'),
        'utf8',
      );
      const standaloneRes = compileContentFromDir({
        contentDir: tmpDir,
        packIds: ['anping_town', 'pack_guide_override'],
        bundleId: 'test-standalone-skill-patch',
      });
      expect(standaloneRes.ok).toBe(true);
      expect(
        standaloneRes.bundle?.skills
          .find((s) => s.id === 'skill_guiyuan_force')
          ?.actives.some((a) => a.id === 'act_test_standalone_patch'),
      ).toBe(true);
      fs.unlinkSync(path.join(overrideDir, 'extra_skill_patches.yaml'));

      // Duplicate active ID in skill_patches.add_actives is rejected
      fs.writeFileSync(
        path.join(overrideDir, 'patches.yaml'),
        [
          'skill_patches:',
          '  - skill_id: skill_guiyuan_force',
          '    add_actives:',
          '      - id: act_guiyuan_ningqi',
          '        name: 重复招名',
          '        desc: 重复测试。',
          '        kind: martial',
          '        consumes_turn: false',
          '        unlock_level: 15',
          '        fp_cost: 18',
          '        mp_cost: 0',
          '        cooldown_rounds: 4',
          '        hits: 0',
          '        hit_bonus: 0',
          '        damage_multiplier: 0',
          '        flat_damage_bonus: 0',
          '        self_stun_rounds: 0',
          '        cast_prose: "{attacker}凝气蓄势。"',
          '',
        ].join('\n'),
        'utf8',
      );
      const dupRes = compileContentFromDir({
        contentDir: tmpDir,
        packIds: ['anping_town', 'pack_guide_override'],
        bundleId: 'test-dup',
      });
      expect(dupRes.ok).toBe(false);
      expect(dupRes.issues.some((i) => i.code === 'L1_DUPLICATE_ID')).toBe(true);
    });
  });
});
