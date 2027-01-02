import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
  type ContentRegistry,
  type SkillActiveMoveDef,
  type SkillDef,
  type WeaponType,
} from '@wuxia/content-schema';
import { describe, expect, it } from 'vitest';
import {
  computeExpGateForSkillLevel,
  computeInhaleOutcome,
  computeInjuryTierIndex,
  createNewGame,
  giveItemInPlace,
  resolveCombatAttackInPlace,
  resolveCombatInhaleInPlace,
  resolveCombatSpecialInPlace,
  step,
  syncPlayerDerivedCaps,
  type GameState,
  type TextBlock,
  type TextSpan,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(
  __dirname,
  '../../content-schema/dist/wuxia-world.bundle.json',
);
const DEMO_BUNDLE_PATH = path.resolve(
  __dirname,
  '../../content-schema/dist/anping-demo.bundle.json',
);
const ANPING_DEMO_FROZEN_SHA256 =
  'BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6';

const WEAPON_ITEM_BY_TYPE: Record<WeaponType, string> = {
  sword: 'item_long_sword',
  blade: 'item_iron_blade',
  staff: 'item_oak_staff',
  whip: 'item_leather_whip',
};

let cachedWorld: ContentRegistry | null = null;
function loadWorldRegistry(): ContentRegistry {
  if (!cachedWorld) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
    cachedWorld = createContentRegistry(assertValidContentBundle(raw, { strictPureWuxiaGates: true }));
  }
  return cachedWorld;
}

function loadDemoRegistry(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(DEMO_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(assertValidContentBundle(raw));
}

function blockText(b: TextBlock): string {
  return b.spans.map((s) => s.text).join('');
}

function getBeat(b: TextBlock, kind: 'opening' | 'exchange' | 'impact' | 'posture') {
  return b.beats?.find((bt) => bt.beatKind === kind);
}

function estImpactWidth(spans: readonly TextSpan[]): number {
  const estW = (s: string): number => s.length - (s.match(/[ ·]/g)?.length ?? 0) / 2;
  let w = 0;
  for (const s of spans) {
    if (s.kind === 'stamp') w += s.text.length * 0.86 + 0.9;
    else if (s.text === ' ') continue;
    else w += estW(s.text);
  }
  return w;
}

function assertCleanCombatBlocks(blocks: readonly TextBlock[]): void {
  for (const b of blocks) {
    if (b.kind !== 'combat_turn') continue;
    const text = blockText(b);
    expect(text, `digits found in combat_turn: ${text}`).not.toMatch(/\d/);
    expect(text, `raw template token in combat_turn: ${text}`).not.toMatch(/\{[a-z_]+\}/i);
    expect(text).not.toContain('undefined');
    expect(text).not.toContain('——。');
    expect(b.actorSide === 'player' || b.actorSide === 'enemy').toBe(true);
    const impact = getBeat(b, 'impact');
    if (impact) {
      const stamps = impact.spans.filter((s) => s.kind === 'stamp');
      expect(stamps.length).toBeLessThanOrEqual(2);
      expect(estImpactWidth(impact.spans)).toBeLessThanOrEqual(19.05);
    }
  }
}

function makeHero(
  reg: ContentRegistry,
  level: number,
  opts: {
    seed?: number;
    weaponSkillId?: string | null;
    weaponItemId?: string | null;
    unarmedSkillId?: string;
    dodgeSkillId?: string;
    forceSkillId?: string;
  } = {},
): GameState {
  const state = createNewGame(
    { name: '试剑客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: opts.seed ?? 11500 },
    reg,
  );
  state.player.exp = Math.max(50_000, computeExpGateForSkillLevel(level + 20) + 10_000);
  state.player.maxfp = Math.max(800, level * 20);
  state.player.fp = state.player.maxfp;
  state.player.age = 20;
  for (const bid of [
    'basic_unarmed',
    'basic_sword',
    'basic_blade',
    'basic_staff',
    'basic_whip',
    'basic_dodge',
    'basic_parry',
    'basic_force',
    'basic_literate',
  ]) {
    if (reg.getSkill(bid)) state.player.skills[bid] = { level, progress: 0 };
  }
  const forceId = opts.forceSkillId ?? 'skill_guiyuan_force';
  const dodgeId = opts.dodgeSkillId ?? 'skill_wuguan_yanhui_step';
  const unarmedId = opts.unarmedSkillId ?? 'skill_wuguan_changquan';
  for (const sid of [forceId, dodgeId, unarmedId]) {
    if (reg.getSkill(sid)) state.player.skills[sid] = { level, progress: 0 };
  }
  state.player.equippedSkills.force = forceId;
  state.player.equippedSkills.dodge = dodgeId;
  state.player.equippedSkills.unarmed = unarmedId;

  const wSkill = opts.weaponSkillId === undefined ? 'skill_qingfeng_sword' : opts.weaponSkillId;
  const wItem = opts.weaponItemId === undefined ? 'item_long_sword' : opts.weaponItemId;
  if (wSkill && reg.getSkill(wSkill)) {
    state.player.skills[wSkill] = { level, progress: 0 };
    state.player.equippedSkills.weapon = wSkill;
    state.player.equippedSkills.parry = wSkill;
  } else {
    state.player.equippedSkills.weapon = null;
    state.player.equippedSkills.parry = unarmedId;
  }
  if (wItem && reg.getItem(wItem)) {
    giveItemInPlace(state, wItem, 1, reg);
    state.player.equippedGear.weapon = wItem;
  } else {
    state.player.equippedGear.weapon = null;
  }
  syncPlayerDerivedCaps(state, reg);
  state.player.hp = state.player.fullHp;
  state.player.maxhp = state.player.fullHp;
  state.player.fp = state.player.maxfp;
  state.player.mp = state.player.maxmp;
  return state;
}

function startDuelAgainst(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
  mode: 'spar' | 'duel' = 'duel',
  overrides?: Partial<{
    enemyHp: number;
    enemyMaxHp: number;
    enemyFullHp: number;
    enemyStunRounds: number;
    playerStunRounds: number;
  }>,
): GameState {
  const node = reg.nodes.find((n) => n.npcs.includes(npcId));
  expect(node, `missing node for npc ${npcId}`).toBeDefined();
  const atNode = step(state, { type: 'TELEPORT', targetNodeId: node!.id }, reg).nextState;
  const res = step(atNode, { type: 'START_COMBAT', npcId, mode }, reg);
  expect(res.accepted, `START_COMBAT rejected: ${res.rejectReason}`).toBe(true);
  const next = res.nextState;
  const c = next.activeCombat!;
  expect(c).toBeTruthy();
  if (overrides?.enemyFullHp !== undefined) {
    c.enemyFullHp = overrides.enemyFullHp;
    c.enemyMaxHp = overrides.enemyMaxHp ?? overrides.enemyFullHp;
  } else if (overrides?.enemyMaxHp !== undefined) {
    c.enemyMaxHp = overrides.enemyMaxHp;
  }
  if (overrides?.enemyHp !== undefined) c.enemyHp = overrides.enemyHp;
  if (overrides?.enemyStunRounds !== undefined) c.enemyStunRounds = overrides.enemyStunRounds;
  if (overrides?.playerStunRounds !== undefined) c.playerStunRounds = overrides.playerStunRounds;
  return next;
}

function equipForMove(state: GameState, sk: SkillDef, reg: ContentRegistry): void {
  state.player.skills[sk.id] = { level: 180, progress: 0 };
  if (sk.slot_category === 'force') {
    state.player.equippedSkills.force = sk.id;
  } else if (sk.slot_category === 'dodge') {
    state.player.equippedSkills.dodge = sk.id;
  } else if (sk.slot_category === 'unarmed') {
    state.player.equippedSkills.unarmed = sk.id;
    state.player.equippedSkills.weapon = null;
    state.player.equippedGear.weapon = null;
    state.player.equippedSkills.parry = sk.id;
  } else if (sk.slot_category === 'weapon' && sk.weapon_type) {
    state.player.equippedSkills.weapon = sk.id;
    state.player.equippedSkills.parry = sk.id;
    const itemId = WEAPON_ITEM_BY_TYPE[sk.weapon_type];
    giveItemInPlace(state, itemId, 1, reg);
    state.player.equippedGear.weapon = itemId;
  }
  syncPlayerDerivedCaps(state, reg);
  state.player.hp = state.player.fullHp;
  state.player.maxhp = state.player.fullHp;
  state.player.fp = state.player.maxfp;
}

describe('v1.1.5 Wave 1: 14-key realistic lexicon, critStamp dual-channel, inhale branches, 2-beat self-buff & 0 PRNG drift', () => {
  it('1) Compiled wuxia-world exposes 14-key realistic lexicon & updated ui_guide; anping-demo keeps frozen SHA-256 and safe fallback', () => {
    const demoBytes = fs.readFileSync(DEMO_BUNDLE_PATH);
    const demoSha = crypto.createHash('sha256').update(demoBytes).digest('hex').toUpperCase();
    expect(demoSha).toBe(ANPING_DEMO_FROZEN_SHA256);

    const demo = loadDemoRegistry();
    expect('combat_prose' in (demo.bundle as unknown as Record<string, unknown>)).toBe(false);

    const reg = loadWorldRegistry();
    const cp = reg.bundle.combat_prose!;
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

    const guide = reg.bundle.ui_guide ?? '';
    expect(guide).toContain('（毫发无伤→轻伤在身→伤势不轻→身负重伤→命悬一线）');
    expect(guide).toContain('内伤吸气已满须服药或战后运功疗伤');
    expect(guide).not.toContain('血条');
    expect(guide).not.toContain('内力条');
  });

  it('2) Dual-channel critStamp (direct strike + emitPoison): player 10..19% -> [己垂危], 1..9% -> [命悬一线] + ts["9"] 气若游丝; enemy always [敌垂危]', () => {
    const reg = loadWorldRegistry();
    const cp = reg.bundle.combat_prose!;

    // 2a) Direct strike on player landing in tier 8 (10..19%) -> [己垂危] (NOT [命悬一线])
    let sawStrikeSelfTier8 = false;
    let sawStrikeSelfTier9 = false;
    let sawStrikeSelfTs9 = false;
    for (let seed = 15000; seed < 15220 && (!sawStrikeSelfTier8 || !sawStrikeSelfTier9 || !sawStrikeSelfTs9); seed += 1) {
      if (!sawStrikeSelfTier8) {
        const s = startDuelAgainst(makeHero(reg, 120, { seed }), 'npc_wu_instructor', reg, 'spar', {
          enemyFullHp: 50000,
          enemyHp: 50000,
          playerStunRounds: 1,
        });
        const fullHp = s.player.fullHp;
        // Put player at 19% HP (tier 8) against weak instructor so hit stays in tier 8 (10..19%)
        s.player.hp = Math.floor(fullHp * 0.19);
        expect(computeInjuryTierIndex(s.player.hp, fullHp)).toBe(8);
        const res = resolveCombatAttackInPlace(s, reg);
        assertCleanCombatBlocks(res.textBlocks);
        const eBlk = res.textBlocks.find(
          (b) => b.kind === 'combat_turn' && b.actorSide === 'enemy' && getBeat(b, 'exchange') && getBeat(b, 'impact'),
        );
        const impact = eBlk ? getBeat(eBlk, 'impact')! : undefined;
        if (impact && !impact.spans[0]?.text.includes('避过') && s.player.hp > 0 && computeInjuryTierIndex(s.player.hp, fullHp) === 8) {
          const stampTexts = impact.spans.filter((x) => x.kind === 'stamp').map((x) => x.text);
          expect(stampTexts).toContain('己垂危');
          expect(stampTexts).not.toContain('命悬一线');
          sawStrikeSelfTier8 = true;
        }
      }

      if (!sawStrikeSelfTier9 || !sawStrikeSelfTs9) {
        const hero9 = makeHero(reg, 120, { seed: seed + 500 });
        hero9.player.maxfp = 10000;
        hero9.player.fp = 10000;
        syncPlayerDerivedCaps(hero9, reg);
        hero9.player.maxhp = hero9.player.fullHp;
        hero9.player.hp = hero9.player.fullHp;
        const s = startDuelAgainst(hero9, 'npc_wu_instructor', reg, 'spar', {
          enemyFullHp: 50000,
          enemyHp: 50000,
          playerStunRounds: 1,
        });
        const fullHp = s.player.fullHp;
        // Put player right at 10% (tier 8 bottom) with high fullHp so a direct hit lands cleanly in tier 9 (5..9%)
        s.player.hp = Math.ceil(fullHp * 0.1);
        expect(computeInjuryTierIndex(s.player.hp, fullHp)).toBe(8);
        const res = resolveCombatAttackInPlace(s, reg);
        assertCleanCombatBlocks(res.textBlocks);
        const eBlk = res.textBlocks.find(
          (b) => b.kind === 'combat_turn' && b.actorSide === 'enemy' && getBeat(b, 'exchange') && getBeat(b, 'impact'),
        );
        const impact = eBlk ? getBeat(eBlk, 'impact')! : undefined;
        const afterTier = computeInjuryTierIndex(s.player.hp, fullHp);
        if (impact && !impact.spans[0]?.text.includes('避过') && s.player.hp > 0 && afterTier >= 9) {
          const stampTexts = impact.spans.filter((x) => x.kind === 'stamp').map((x) => x.text);
          expect(stampTexts).toContain('命悬一线');
          expect(stampTexts).not.toContain('己垂危');
          sawStrikeSelfTier9 = true;
          if (afterTier === 9 && impact.spans[0]?.text !== '招架卸力') {
            const impTxt = impact.spans.map((x) => x.text).join('');
            const ts9Tail = cp.ts['9']!.slice(cp.ts['9']!.lastIndexOf('，') + 1);
            expect(impTxt).not.toContain('伤重垂危');
            expect(impTxt.includes(cp.ts['9']!) || impTxt.includes(ts9Tail)).toBe(true);
            sawStrikeSelfTs9 = true;
          }
        }
      }
    }
    expect(sawStrikeSelfTier8).toBe(true);
    expect(sawStrikeSelfTier9).toBe(true);
    expect(sawStrikeSelfTs9).toBe(true);

    // 2b) Poison tick (emitPoison) on player: tier 8 (10..19%) -> [毒发][己垂危], tier >= 9 (1..9%) -> [毒发][命悬一线]
    {
      const s8 = startDuelAgainst(makeHero(reg, 80, { seed: 15301 }), 'npc_wu_instructor', reg, 'duel', {
        enemyFullHp: 50000,
        enemyHp: 50000,
        enemyStunRounds: 2,
      });
      const fullHp = s8.player.fullHp;
      const startHp = Math.floor(fullHp * 0.18);
      const targetHp = Math.floor(fullHp * 0.14);
      expect(computeInjuryTierIndex(targetHp, fullHp)).toBe(8);
      s8.player.hp = startHp;
      s8.activeCombat!.activeStatuses = [
        { id: 'player:poison', side: 'player', kind: 'poison', delta: startHp - targetHp, remainingRounds: 2 },
      ];
      const r8 = resolveCombatAttackInPlace(s8, reg);
      assertCleanCombatBlocks(r8.textBlocks);
      const pBlk8 = r8.textBlocks.find((b) => b.kind === 'combat_turn' && blockText(b).includes('体内余毒骤发'));
      expect(pBlk8).toBeDefined();
      const stamps8 = pBlk8!.spans.filter((x) => x.kind === 'stamp').map((x) => x.text);
      expect(stamps8).toEqual(['毒发', '己垂危']);
    }
    {
      const s9 = startDuelAgainst(makeHero(reg, 80, { seed: 15302 }), 'npc_wu_instructor', reg, 'duel', {
        enemyFullHp: 50000,
        enemyHp: 50000,
        enemyStunRounds: 2,
      });
      const fullHp = s9.player.fullHp;
      const startHp = Math.floor(fullHp * 0.14);
      const targetHp = Math.max(1, Math.floor(fullHp * 0.07));
      expect(computeInjuryTierIndex(targetHp, fullHp)).toBe(9);
      s9.player.hp = startHp;
      s9.activeCombat!.activeStatuses = [
        { id: 'player:poison', side: 'player', kind: 'poison', delta: startHp - targetHp, remainingRounds: 2 },
      ];
      const r9 = resolveCombatAttackInPlace(s9, reg);
      assertCleanCombatBlocks(r9.textBlocks);
      const pBlk9 = r9.textBlocks.find((b) => b.kind === 'combat_turn' && blockText(b).includes('体内余毒骤发'));
      expect(pBlk9).toBeDefined();
      const stamps9 = pBlk9!.spans.filter((x) => x.kind === 'stamp').map((x) => x.text);
      expect(stamps9).toEqual(['毒发', '命悬一线']);
    }

    // 2c) Enemy poison tick at both tier 8 and tier 9 -> always [毒发][敌垂危]
    for (const ratio of [0.15, 0.06]) {
      const sE = startDuelAgainst(makeHero(reg, 40, { seed: 15310 }), 'npc_wu_instructor', reg, 'duel', {
        enemyFullHp: 10000,
        enemyMaxHp: 10000,
        enemyHp: Math.floor(10000 * (ratio + 0.01)),
        enemyStunRounds: 2,
        playerStunRounds: 1,
      });
      sE.activeCombat!.activeStatuses = [
        { id: 'enemy:poison', side: 'enemy', kind: 'poison', delta: 100, remainingRounds: 2 },
      ];
      const rE = resolveCombatAttackInPlace(sE, reg);
      assertCleanCombatBlocks(rE.textBlocks);
      const ePoison = rE.textBlocks.find((b) => b.kind === 'combat_turn' && blockText(b).includes('余毒发作'));
      expect(ePoison).toBeDefined();
      const eStamps = ePoison!.spans.filter((x) => x.kind === 'stamp').map((x) => x.text);
      expect(eStamps).toEqual(['毒发', '敌垂危']);
    }
  });

  it('3) Inhale branches (rally pv[3], partial ih[0], 1-pt outer injury boundary, internal-cap ih[1], normal fx[2], anping-demo fallback) with 0 PRNG drift', () => {
    const reg = loadWorldRegistry();
    const cp = reg.bundle.combat_prose!;

    // 3a) Partial inhale with FP depleted before HP reaches maxhp (non-critical) -> cp.ih[0]
    {
      const s = startDuelAgainst(makeHero(reg, 80, { seed: 15401 }), 'npc_wu_instructor', reg, 'duel');
      s.config.combatFreeActionMode = 'classic_free';
      s.player.maxhp = s.player.fullHp;
      s.player.hp = Math.floor(s.player.maxhp * 0.5);
      s.player.fp = 1;
      const rngBefore = [...s.rngState];
      const res = resolveCombatInhaleInPlace(s, reg);
      expect(res.accepted).toBe(true);
      expect(s.rngState).toEqual(rngBefore);
      expect(s.player.hp).toBeLessThan(s.player.maxhp);
      expect(s.player.fp).toBe(0);
      expect(blockText(res.textBlocks[0]!)).toBe(`吸气平复——${cp.ih![0]}。`);
    }

    // 3b) Partial inhale starting in critical tier (>=8) AND remaining critical (>=8) -> STILL cp.ih[0] (not fx[2])
    {
      const s = startDuelAgainst(makeHero(reg, 80, { seed: 15402 }), 'npc_wu_instructor', reg, 'duel');
      s.config.combatFreeActionMode = 'classic_free';
      s.player.hp = Math.max(1, Math.floor(s.player.fullHp * 0.05));
      s.player.fp = 1;
      const rngBefore = [...s.rngState];
      const res = resolveCombatInhaleInPlace(s, reg);
      expect(res.accepted).toBe(true);
      expect(s.rngState).toEqual(rngBefore);
      expect(computeInjuryTierIndex(s.player.hp, s.player.fullHp)).toBeGreaterThanOrEqual(8);
      expect(s.player.hp).toBeLessThan(s.player.maxhp);
      expect(blockText(res.textBlocks[0]!)).toBe(`吸气平复——${cp.ih![0]}。`);
    }

    // 3c) ENG-SPEC-P2-02: 1-point outer injury boundary (missingHp === 1, fp === 1 < fullCost -> partial === true BUT hp reaches maxhp)
    {
      const sNoIn = startDuelAgainst(makeHero(reg, 20, { seed: 15403 }), 'npc_wu_instructor', reg, 'duel');
      sNoIn.config.combatFreeActionMode = 'classic_free';
      sNoIn.player.maxhp = sNoIn.player.fullHp;
      sNoIn.player.hp = sNoIn.player.maxhp - 1;
      sNoIn.player.fp = 1;
      const [, rec1, partial1] = computeInhaleOutcome(1, 1, 30);
      expect(rec1).toBe(1);
      expect(partial1).toBe(true);
      const rngBefore = [...sNoIn.rngState];
      const rNoIn = resolveCombatInhaleInPlace(sNoIn, reg);
      expect(rNoIn.accepted).toBe(true);
      expect(sNoIn.rngState).toEqual(rngBefore);
      expect(sNoIn.player.hp).toBe(sNoIn.player.maxhp);
      const txtNoIn = blockText(rNoIn.textBlocks[0]!);
      expect(txtNoIn).not.toContain(cp.ih![0]);
      expect(cp.fx[2].some((p) => txtNoIn.includes(p))).toBe(true);

      // Same 1-point outer boundary when maxhp < fullHp -> emits cp.ih[1] (NOT cp.ih[0])
      const sWithIn = startDuelAgainst(makeHero(reg, 20, { seed: 15404 }), 'npc_wu_instructor', reg, 'duel');
      sWithIn.config.combatFreeActionMode = 'classic_free';
      sWithIn.player.maxhp = Math.floor(sWithIn.player.fullHp * 0.7);
      sWithIn.player.hp = sWithIn.player.maxhp - 1;
      sWithIn.player.fp = 1;
      const rWithIn = resolveCombatInhaleInPlace(sWithIn, reg);
      expect(rWithIn.accepted).toBe(true);
      expect(sWithIn.player.hp).toBe(sWithIn.player.maxhp);
      expect(blockText(rWithIn.textBlocks[0]!)).toBe(`吸气平复——${cp.ih![1]}。`);
    }

    // 3d) Full outer heal hitting internal injury ceiling (hp >= maxhp && maxhp < fullHp) -> cp.ih[1]
    {
      const s = startDuelAgainst(makeHero(reg, 80, { seed: 15405 }), 'npc_wu_instructor', reg, 'duel');
      s.config.combatFreeActionMode = 'classic_free';
      s.player.maxhp = Math.floor(s.player.fullHp * 0.65);
      s.player.hp = Math.floor(s.player.maxhp * 0.5);
      s.player.fp = s.player.maxfp;
      const rngBefore = [...s.rngState];
      const res = resolveCombatInhaleInPlace(s, reg);
      expect(res.accepted).toBe(true);
      expect(s.rngState).toEqual(rngBefore);
      expect(s.player.hp).toBe(s.player.maxhp);
      expect(blockText(res.textBlocks[0]!)).toBe(`吸气平复——${cp.ih![1]}。`);
    }

    // 3e) Rally from critical (prevTier >= 8 -> nextTier < 8) keeps priority over internal-injury cap -> cp.pv[3]
    {
      const s = startDuelAgainst(makeHero(reg, 80, { seed: 15406 }), 'npc_wu_instructor', reg, 'duel');
      s.config.combatFreeActionMode = 'classic_free';
      s.player.maxhp = Math.floor(s.player.fullHp * 0.7);
      s.player.hp = Math.max(1, Math.floor(s.player.fullHp * 0.08));
      s.player.fp = s.player.maxfp;
      const res = resolveCombatInhaleInPlace(s, reg);
      expect(res.accepted).toBe(true);
      const txt = blockText(res.textBlocks[0]!);
      expect(cp.pv[3].some((p) => txt.includes(p))).toBe(true);
    }

    // 3f) anping-demo safe fallback (no combat_prose) for both partial and internal-cap inhale -> 气息渐稳
    {
      const demo = loadDemoRegistry();
      const s = createNewGame(
        { name: '试剑客', gender: 0, innate: { str: 22, agi: 22, int: 18, bon: 18 }, seed: 15407 },
        demo,
      );
      s.player.exp = 10_000;
      s.player.maxfp = 300;
      s.player.fp = 300;
      s.player.skills['basic_force'] = { level: 30, progress: 0 };
      syncPlayerDerivedCaps(s, demo);
      const d = startDuelAgainst(s, 'npc_wu_instructor', demo, 'duel');
      d.config.combatFreeActionMode = 'classic_free';

      // Partial inhale on anping-demo
      d.player.hp = Math.floor(d.player.maxhp * 0.4);
      d.player.fp = 1;
      const rPart = resolveCombatInhaleInPlace(d, demo);
      expect(rPart.accepted).toBe(true);
      expect(blockText(rPart.textBlocks[0]!)).toBe('吸气平复——气息渐稳。');

      // Internal-injury-cap inhale on anping-demo
      d.player.maxhp = Math.floor(d.player.fullHp * 0.7);
      d.player.hp = Math.floor(d.player.maxhp * 0.5);
      d.player.fp = 300;
      const rCap = resolveCombatInhaleInPlace(d, demo);
      expect(rCap.accepted).toBe(true);
      expect(blockText(rCap.textBlocks[0]!)).toBe('吸气平复——气息渐稳。');
    }
  });

  it('4) All 15 zero-hit posture moves: 14 pure self-buff compress to 2 beats (0 PRNG, identical spans/recentLog) vs act_xuanying_miyan keeps 3 beats', () => {
    const reg = loadWorldRegistry();
    const zeroHitEntries: Array<{ sk: SkillDef; mv: SkillActiveMoveDef; hasEnemyEff: boolean }> = [];
    for (const sk of reg.skills) {
      for (const mv of sk.actives) {
        if (mv.kind === 'martial' && mv.hits === 0) {
          const effs = mv.status_effects ?? [];
          const hasEnemyEff = effs.some((se) => se.target === 'enemy') || (mv.target_stun_rounds ?? 0) > 0;
          zeroHitEntries.push({ sk, mv, hasEnemyEff });
        }
      }
    }

    const selfBuffs = zeroHitEntries.filter((e) => !e.hasEnemyEff);
    const enemyDebuffs = zeroHitEntries.filter((e) => e.hasEnemyEff);
    expect(zeroHitEntries).toHaveLength(15);
    expect(selfBuffs).toHaveLength(14);
    expect(enemyDebuffs.map((e) => e.mv.id)).toEqual(['act_xuanying_miyan']);
    expect(selfBuffs.some((e) => e.mv.name === '掠雪惊鸿')).toBe(true);

    for (let i = 0; i < zeroHitEntries.length; i += 1) {
      const { sk, mv, hasEnemyEff } = zeroHitEntries[i]!;
      const hero = makeHero(reg, 180, { seed: 15500 + i });
      equipForMove(hero, sk, reg);
      const st = startDuelAgainst(hero, 'npc_wu_instructor', reg, 'spar', { enemyStunRounds: 2 });
      st.config.combatFreeActionMode = 'classic_free';
      const rngBefore = [...st.rngState];

      const res = resolveCombatSpecialInPlace(st, mv.id, reg);
      expect(res.accepted, `${mv.id} rejected: ${res.rejectReason}`).toBe(true);
      assertCleanCombatBlocks(res.textBlocks);

      const blk = res.textBlocks[0]!;
      const fullTxt = blockText(blk);
      expect(fullTxt).not.toContain('\n\n');
      expect(fullTxt.split('\n')).toHaveLength(3);
      expect(st.recentLogs).toContain(fullTxt);

      if (!hasEnemyEff) {
        expect(blk.beats?.map((b) => b.beatKind)).toEqual(['opening', 'posture']);
        expect(blk.beats?.[1]?.applyFrameAtBeat).toBe(true);
        expect(blk.beats?.[1]?.spans.some((s) => s.text === '\n')).toBe(true);
        expect(
          blk.beats?.[1]?.spans.some((s) => s.kind === 'parry' && (s.text === '气机护身' || s.text === '蓄势待发')),
        ).toBe(true);
        // Deterministic self-buff without chance < 1 consumes 0 PRNG
        if ((mv.status_effects ?? []).every((se) => se.chance === undefined || se.chance >= 1)) {
          expect(st.rngState).toEqual(rngBefore);
        }
      } else {
        expect(blk.beats?.map((b) => b.beatKind)).toEqual(['opening', 'exchange', 'posture']);
        expect(blk.beats?.[2]?.applyFrameAtBeat).toBe(true);
        expect(blk.beats?.[2]?.spans[0]).toMatchObject({ kind: 'accent', text: '暗劲骤发' });
      }
    }
  });

  it('5) Zero PRNG drift across multi-turn combat exercising 2-beat self-buff, 3-beat debuff, strikes, poison & inhale', () => {
    const reg = loadWorldRegistry();
    const runReplay = () => {
      const hero = makeHero(reg, 150, {
        seed: 1152027,
        forceSkillId: 'skill_lingxue_hanyu_force',
        dodgeSkillId: 'skill_lingxue_jinghong_step',
        weaponSkillId: 'skill_lingxue_hanmei_sword',
        weaponItemId: 'item_long_sword',
      });
      const s = startDuelAgainst(hero, 'npc_p2_lingxue_bai_chenshuang', reg, 'duel');
      s.config.combatFreeActionMode = 'classic_free';
      const texts: string[] = [];
      const events: unknown[] = [];

      // Round 1: free 2-beat self-buff + attack
      const rBuff = resolveCombatSpecialInPlace(s, 'act_lingxue_yushuang', reg);
      texts.push(...rBuff.textBlocks.map(blockText));
      events.push(...rBuff.events);

      for (let i = 0; i < 4 && s.activeCombat; i += 1) {
        if (i === 2 && s.player.hp < s.player.maxhp && s.player.fp > 0) {
          const rInh = resolveCombatInhaleInPlace(s, reg);
          texts.push(...rInh.textBlocks.map(blockText));
          events.push(...rInh.events);
        }
        const rAtk = resolveCombatAttackInPlace(s, reg);
        texts.push(...rAtk.textBlocks.map(blockText));
        events.push(...rAtk.events);
      }
      return {
        rngState: s.rngState,
        hp: s.player.hp,
        maxhp: s.player.maxhp,
        fp: s.player.fp,
        enemyHp: s.activeCombat?.enemyHp ?? null,
        texts,
        events,
      };
    };

    const run1 = runReplay();
    const run2 = runReplay();
    expect(run2).toEqual(run1);
    expect(run1.texts.length).toBeGreaterThan(0);
  });
});
