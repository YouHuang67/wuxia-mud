import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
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
  let sharedDemoRes!: ReturnType<typeof compileContentFromDir>;
  let sharedWorldRes!: ReturnType<typeof compileContentFromDir>;

  beforeAll(() => {
    sharedDemoRes = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: ['anping_demo'],
      bundleId: 'anping-demo',
    });
    sharedWorldRes = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: ['anping_town', 'pack2_sects', 'pack3_jianghu_finale'],
      bundleId: 'wuxia-world',
    });
  }, 30_000);

  it('enforces RISK-CBT-02/03/04 active move safety invariants in SkillActiveMoveDefSchema', () => {
    const compiled = sharedDemoRes;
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
  }, 15_000);

  it('merges ui_guide deterministically by pack order, rejects duplicate add_actives, and omits ui_guide key from anping-demo', () => {
    // Compiled anping-demo omits ui_guide completely and matches frozen SHA-256
    const demoPath = path.join(DEFAULT_DIST_DIR, 'anping-demo.bundle.json');
    const demoBytes = fs.readFileSync(demoPath);
    const demoSha = crypto.createHash('sha256').update(demoBytes).digest('hex').toUpperCase();
    expect(demoSha).toBe(ANPING_DEMO_FROZEN_SHA256);

    const demoParsed = JSON.parse(demoBytes.toString('utf8')) as Record<string, unknown>;
    expect('ui_guide' in demoParsed).toBe(false);
    // In-memory compiled anping-demo bundle also omits ui_guide key completely
    const demoInMem = sharedDemoRes;
    expect(demoInMem.ok).toBe(true);
    expect('ui_guide' in (demoInMem.bundle as unknown as Record<string, unknown>)).toBe(false);

    // Compiled wuxia-world contains ui_guide and all 52 martial actives (37 non-basic skills)
    const worldCompiled = sharedWorldRes;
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
  }, 30_000);

  it('v1.1.4/v1.1.5 combat_prose: omits combat_prose from anping-demo, compiles & validates wuxia-world 14-key bank + 37 ss, and guards placeholders/digits/emoji/tuples', () => {
    const demoPath = path.join(DEFAULT_DIST_DIR, 'anping-demo.bundle.json');
    const demoBytes = fs.readFileSync(demoPath);
    const demoSha = crypto.createHash('sha256').update(demoBytes).digest('hex').toUpperCase();
    expect(demoSha).toBe(ANPING_DEMO_FROZEN_SHA256);
    const demoParsed = JSON.parse(demoBytes.toString('utf8')) as Record<string, unknown>;
    expect('combat_prose' in demoParsed).toBe(false);

    const demoInMem = sharedDemoRes;
    expect(demoInMem.ok).toBe(true);
    const demoRec = demoInMem.bundle as unknown as Record<string, unknown>;
    expect('combat_prose' in demoRec).toBe(false);
    expect('world_copy' in demoRec).toBe(false);
    expect('bounty_pool' in demoRec).toBe(false);
    expect('rumor_guides' in demoRec).toBe(false);

    const worldRes = sharedWorldRes;
    expect(worldRes.ok).toBe(true);
    const cp = worldRes.bundle!.combat_prose!;
    expect(cp).toBeDefined();
    expect(Object.keys(cp).sort()).toEqual([
      'd',
      'ft',
      'fx',
      'hp',
      'ih',
      'in',
      'm',
      'p',
      'pt',
      'pv',
      'rl',
      'rls',
      'ss',
      'st',
      'ts',
    ]);
    expect(cp.pt).toHaveLength(12);
    expect(cp.pt![0]).toEqual(['背水反扑', '危血反击，攻势骤烈', 'a']);
    expect(cp.pt![11]).toEqual(['吐纳调息', '吐纳归元，气息渐复', 'p']);
    expect(worldRes.bundle!.world_copy?.ed).toHaveLength(11);
    expect(worldRes.bundle!.world_copy?.es).toHaveLength(4);
    expect(worldRes.bundle!.world_copy?.fp).toHaveLength(50);
    expect(worldRes.bundle!.world_copy?.ui).toHaveLength(13);
    expect(worldRes.bundle!.world_copy?.m).toHaveLength(26);
    expect(worldRes.bundle!.bounty_pool?.archetypes).toHaveLength(24);
    expect(Object.keys(worldRes.bundle!.rumor_guides ?? {})).toHaveLength(29);
    expect(cp.hp).toEqual([
      '毫发无伤',
      '略受微伤',
      '轻伤在身',
      '伤势不轻',
      '身负重伤',
      '伤重垂危',
      '命悬一线',
      '已落败',
    ]);
    expect(cp.in).toEqual(['轻内伤', '内伤颇重', '内伤沉重', '吸气已满']);
    expect(cp.ft).toEqual(['气海枯竭', '丹田将空', '真气不济', '真气半耗', '真气尚足', '真气充盈']);
    expect(cp.ih).toEqual(['真气见底，仅略缓伤势', '外伤已平，内伤犹存']);
    expect(cp.ts['9']).toBe('气若游丝，难支数合');
    expect(Object.keys(cp.ss ?? {})).toHaveLength(37);

    // Rejects invalid multi placeholder -> L1_PROSE_TEMPLATE_INVALID
    const badPh = structuredClone(worldRes.bundle!);
    badPh.combat_prose!.m[0] = ['{count}{bad_token}连袭{parts}。'];
    const badPhRes = validateContentBundle(badPh);
    expect(badPhRes.ok).toBe(false);
    expect(badPhRes.issues.some((i) => i.code === 'L1_PROSE_TEMPLATE_INVALID')).toBe(true);

    // Rejects Arabic digits / Emoji / empty string / wrong tuple length in combat_prose -> L1_SCHEMA_INVALID
    const badDigit = structuredClone(worldRes.bundle!);
    badDigit.combat_prose!.rl[0] = '轻掠1未深';
    expect(validateContentBundle(badDigit).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    const badHpDigit = structuredClone(worldRes.bundle!);
    badHpDigit.combat_prose!.hp![1] = '微伤1分';
    expect(validateContentBundle(badHpDigit).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    const badInEmoji = structuredClone(worldRes.bundle!);
    badInEmoji.combat_prose!.in![0] = '轻内伤\u{1F525}';
    expect(validateContentBundle(badInEmoji).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    const badIhEmpty = structuredClone(worldRes.bundle!);
    badIhEmpty.combat_prose!.ih![0] = '   ';
    expect(validateContentBundle(badIhEmpty).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    const badIhZero = structuredClone(worldRes.bundle!);
    badIhZero.combat_prose!.ih![1] = '';
    expect(validateContentBundle(badIhZero).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    const badFtShort = structuredClone(worldRes.bundle!);
    (badFtShort.combat_prose!.ft as unknown as string[]) = ['气海枯竭', '丹田将空', '真气不济', '真气半耗', '真气充盈'];
    expect(validateContentBundle(badFtShort).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    const badHpShort = structuredClone(worldRes.bundle!);
    (badHpShort.combat_prose!.hp as unknown as string[]) = ['毫发无伤', '略受微伤', '轻伤在身', '伤势不轻', '身负重伤', '伤重垂危', '命悬一线'];
    expect(validateContentBundle(badHpShort).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);
  }, 30_000);

  it('v1.1.4/v1.1.5 combat_prose: supports optional omit, guards ts/ss refs, and supports deterministic standalone override', () => {
    const worldRes = sharedWorldRes;
    expect(worldRes.ok).toBe(true);
    const cp = worldRes.bundle!.combat_prose!;

    // Optional hp/in/ih may be omitted cleanly in a custom bank
    const optionalOmitted = structuredClone(worldRes.bundle!);
    delete optionalOmitted.combat_prose!.hp;
    delete optionalOmitted.combat_prose!.in;
    delete optionalOmitted.combat_prose!.ih;
    expect(validateContentBundle(optionalOmitted).ok).toBe(true);

    // Rejects out-of-range ts key -> L1_SCHEMA_INVALID
    const badTsKey = structuredClone(worldRes.bundle!);
    badTsKey.combat_prose!.ts['11'] = '越界档位';
    const badTsRes = validateContentBundle(badTsKey);
    expect(badTsRes.ok).toBe(false);
    expect(badTsRes.issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    // Rejects unknown or basic skill_id in ss
    const badSsUnknown = structuredClone(worldRes.bundle!);
    badSsUnknown.combat_prose!.ss!['skill_nonexistent_foo'] = '未知流派';
    expect(validateContentBundle(badSsUnknown).issues.some((i) => i.code === 'L2A_DANGLING_REF')).toBe(true);

    const badSsBasic = structuredClone(worldRes.bundle!);
    badSsBasic.combat_prose!.ss!['basic_sword'] = '基础剑法';
    expect(validateContentBundle(badSsBasic).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    // Standalone combat_prose YAML file (not named patches.yaml) is recognized and overrides earlier pack
    withTempContentDir((tmpDir) => {
      const ovDir = path.join(tmpDir, 'packs', 'pack_prose_override');
      fs.mkdirSync(ovDir, { recursive: true });
      fs.writeFileSync(
        path.join(ovDir, 'pack.yaml'),
        'pack_id: pack_prose_override\nname: 词库覆写测试\ndepends_on: [anping_town]\n',
        'utf8',
      );
      const customCp = structuredClone(cp);
      customCp.rl = ['覆写轻掠', '覆写入肉', '覆写重创', '覆写剧震', '覆写倾颓'];
      delete customCp.ss;
      fs.writeFileSync(
        path.join(ovDir, 'combat_prose_override.yaml'),
        `combat_prose: ${JSON.stringify(customCp)}\n`,
        'utf8',
      );
      const ovRes = compileContentFromDir({
        contentDir: tmpDir,
        packIds: ['anping_town', 'pack_prose_override'],
        bundleId: 'test-prose-override',
      });
      expect(ovRes.ok).toBe(true);
      expect(ovRes.bundle?.combat_prose?.rl[0]).toBe('覆写轻掠');
    });
  }, 30_000);

  it('v1.1.6 schema guards: rejects invalid pt, world_copy, bounty_pool & rumor_guides negative cases', () => {
    const worldRes = sharedWorldRes;
    expect(worldRes.ok).toBe(true);

    // Rejects invalid pt length / bad word length / digit in pt
    const badPtShort = structuredClone(worldRes.bundle!);
    badPtShort.combat_prose!.pt = badPtShort.combat_prose!.pt!.slice(0, 11);
    expect(validateContentBundle(badPtShort).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    const badPtLongWord = structuredClone(worldRes.bundle!);
    badPtLongWord.combat_prose!.pt![0] = ['五个字超长', '危血反击，攻势骤烈', 'a'];
    expect(validateContentBundle(badPtLongWord).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    // Rejects invalid world_copy length / Emoji
    const badWcLen = structuredClone(worldRes.bundle!);
    badWcLen.world_copy!.m = badWcLen.world_copy!.m.slice(0, 25);
    expect(validateContentBundle(badWcLen).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    const badWcEmoji = structuredClone(worldRes.bundle!);
    badWcEmoji.world_copy!.ui[0] = '带表情\u{1F525}';
    expect(validateContentBundle(badWcEmoji).issues.some((i) => i.code === 'L1_SCHEMA_INVALID')).toBe(true);

    // Rejects bounty_pool dangling skill & weapon slot mismatch
    const badBountySkill = structuredClone(worldRes.bundle!);
    badBountySkill.bounty_pool!.archetypes[0]!.atk_skill = 'skill_nonexistent_x';
    expect(validateContentBundle(badBountySkill).issues.some((i) => i.code === 'L2A_DANGLING_REF')).toBe(true);

    const badBountyWeapon = structuredClone(worldRes.bundle!);
    badBountyWeapon.bounty_pool!.weapons.sword[0] = 'item_iron_blade';
    expect(validateContentBundle(badBountyWeapon).issues.some((i) => i.code === 'L2A_SLOT_MISMATCH')).toBe(true);

    // Rejects rumor_guides unknown rumor_id / unknown node_id / title > 8 chars
    const badRumorKey = structuredClone(worldRes.bundle!);
    badRumorKey.rumor_guides!['rumor_nonexistent_foo'] = {
      title: '测试',
      steps: [{ node_id: 'anping_yamen', hint: '测试' }],
    };
    expect(validateContentBundle(badRumorKey).issues.some((i) => i.code === 'L2A_DANGLING_REF')).toBe(true);

    const badRumorTitle = structuredClone(worldRes.bundle!);
    badRumorTitle.rumor_guides!['rumor_wuguan_badge']!.title = '九个汉字超长标题了';
    expect(validateContentBundle(badRumorTitle).issues.some((i) => i.code === 'L1_GATE_M1_VIOLATION')).toBe(true);
  }, 30_000);
});
