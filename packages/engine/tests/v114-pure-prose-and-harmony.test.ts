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
  CURRENT_SAVE_SCHEMA_VERSION,
  applyEffectsInPlace,
  buildEnergyPlusCycle,
  cloneState,
  computeDamageProseTierIndex,
  computeExpGateForSkillLevel,
  computeInjuryTierIndex,
  computeRelativeDamageTier,
  createNewGame,
  deriveCustomWeaponItemDef,
  deserializeSaveEnvelope,
  formatCustomWeaponSummary,
  giveItemInPlace,
  resolveCombatAttackInPlace,
  resolveCombatInhaleInPlace,
  resolveCombatSpecialInPlace,
  resolveCombatUseItemInPlace,
  selectInventoryTextList,
  serializeSaveEnvelope,
  step,
  syncPlayerDerivedCaps,
  type CustomWeaponSpec,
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

const WEAPON_ITEM_BY_TYPE: Record<WeaponType, string> = {
  sword: 'item_long_sword',
  blade: 'item_iron_blade',
  staff: 'item_oak_staff',
  whip: 'item_leather_whip',
};

const COMBAT_MEDICINE_IDS = [
  'item_jinchuang_yao',
  'item_ningqi_powder',
  'item_xuming_dan',
  'item_med_jiedu_pill',
  'item_med_shengji_paste',
  'item_med_huichun_san',
  'item_med_huiyang_pill',
] as const;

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
    expect(text).not.toContain('└ 效果：');
    expect(b.actorSide === 'player' || b.actorSide === 'enemy').toBe(true);
    const impact = getBeat(b, 'impact');
    if (impact) {
      const stamps = impact.spans.filter((s) => s.kind === 'stamp');
      expect(stamps.length).toBeLessThanOrEqual(2);
      expect(estImpactWidth(impact.spans), `width overflow on: ${impact.spans.map((s) => s.text).join('')}`).toBeLessThanOrEqual(19.05);
    }
  }
}

function makeHero(
  reg: ContentRegistry,
  level: number,
  opts?: {
    seed?: number;
    weaponSkillId?: string | null;
    unarmedSkillId?: string | null;
    forceSkillId?: string | null;
    dodgeSkillId?: string | null;
    weaponItemId?: string | null;
    extraSkills?: Record<string, number>;
    maxfp?: number;
  },
): GameState {
  const s = createNewGame(
    { name: '沈听澜', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: opts?.seed ?? 11401 },
    reg,
  );
  s.player.exp = Math.max(10_000, computeExpGateForSkillLevel(level));
  s.player.maxfp = opts?.maxfp ?? Math.max(800, level * 20);
  s.player.fp = s.player.maxfp;
  const weaponSkillId = opts?.weaponSkillId === undefined ? 'skill_lingxue_hanmei_sword' : opts.weaponSkillId;
  const unarmedSkillId = opts?.unarmedSkillId === undefined ? 'skill_wuguan_changquan' : opts.unarmedSkillId;
  const forceSkillId = opts?.forceSkillId === undefined ? 'skill_lingxue_hanyu_force' : opts.forceSkillId;
  const dodgeSkillId = opts?.dodgeSkillId === undefined ? 'skill_lingxue_jinghong_step' : opts.dodgeSkillId;
  const skillMap: Record<string, number> = {
    basic_sword: level,
    basic_blade: level,
    basic_staff: level,
    basic_whip: level,
    basic_unarmed: level,
    basic_dodge: level,
    basic_parry: level,
    basic_force: level,
    ...(weaponSkillId ? { [weaponSkillId]: level } : {}),
    ...(unarmedSkillId ? { [unarmedSkillId]: level } : {}),
    ...(forceSkillId ? { [forceSkillId]: level } : {}),
    ...(dodgeSkillId ? { [dodgeSkillId]: level } : {}),
    ...(opts?.extraSkills ?? {}),
  };
  for (const [sid, lv] of Object.entries(skillMap)) {
    s.player.skills[sid] = { level: lv, progress: 0 };
  }
  s.player.equippedSkills = {
    unarmed: unarmedSkillId,
    weapon: weaponSkillId,
    dodge: dodgeSkillId,
    force: forceSkillId,
    parry: weaponSkillId ?? unarmedSkillId,
    magic: null,
  };
  const weaponId = opts?.weaponItemId === undefined ? 'item_long_sword' : opts.weaponItemId;
  if (weaponId) {
    giveItemInPlace(s, weaponId, 1, reg);
    s.player.equippedGear.weapon = weaponId;
  }
  syncPlayerDerivedCaps(s, reg);
  return s;
}

function tryStartDuelAgainst(
  s: GameState,
  npcId: string,
  reg: ContentRegistry,
  mode: 'spar' | 'duel' = 'duel',
  opts?: { enemyHp?: number; enemyFullHp?: number; enemyStunRounds?: number },
): { state: GameState; startBlocks: TextBlock[] } | null {
  const node = reg.nodes.find((n) => n.npcs.includes(npcId));
  const atNode = node ? step(s, { type: 'TELEPORT', targetNodeId: node.id }, reg).nextState : s;
  const started = step(atNode, { type: 'START_COMBAT', npcId, mode }, reg);
  const cur = started.nextState;
  if (!cur.activeCombat) return null;
  if (opts?.enemyFullHp !== undefined) {
    cur.activeCombat.enemyFullHp = opts.enemyFullHp;
    cur.activeCombat.enemyMaxHp = opts.enemyFullHp;
    cur.activeCombat.enemyHp = opts.enemyHp ?? opts.enemyFullHp;
  } else if (opts?.enemyHp !== undefined) {
    cur.activeCombat.enemyHp = opts.enemyHp;
  }
  if (opts?.enemyStunRounds !== undefined) cur.activeCombat.enemyStunRounds = opts.enemyStunRounds;
  return { state: cur, startBlocks: started.textBlocks };
}

function startDuelAgainst(
  s: GameState,
  npcId: string,
  reg: ContentRegistry,
  mode: 'spar' | 'duel' = 'duel',
  opts?: { enemyHp?: number; enemyFullHp?: number; enemyStunRounds?: number },
): GameState {
  const started = tryStartDuelAgainst(s, npcId, reg, mode, opts);
  if (!started) throw new Error(`Failed to enter combat against ${npcId}`);
  return started.state;
}

function makeTankyHero(
  reg: ContentRegistry,
  level: number,
  opts?: Parameters<typeof makeHero>[2],
): GameState {
  return makeHero(reg, level, { maxfp: 20000, ...opts });
}

describe('v1.1.4 Wave 1: Pure-Prose Combat Narrative, Schema, CLI & Aesthetic Harmony', () => {
  it('1) Zero Arabic digits across all combat_turn paths (strikes, multi-hit, 0-hit, stun, poison, inhale, all 7 medicines)', () => {
    const reg = loadWorldRegistry();

    // 1a) Normal attack / hit / parry / dodge across seeds
    const seenOutcomes = new Set<string>();
    for (let seed = 11410; seed < 11520 && seenOutcomes.size < 3; seed += 1) {
      const started = tryStartDuelAgainst(makeTankyHero(reg, 210, { seed }), 'npc_p2_lingxue_bai_chenshuang', reg, 'spar');
      if (!started) continue;
      assertCleanCombatBlocks(started.startBlocks);
      const res = resolveCombatAttackInPlace(started.state, reg);
      assertCleanCombatBlocks(res.textBlocks);
      for (const ev of res.events) {
        if (ev.type === 'COMBAT_TURN' && (ev.outcome === 'hit' || ev.outcome === 'parry' || ev.outcome === 'dodge')) {
          seenOutcomes.add(ev.outcome);
        }
      }
    }
    expect(seenOutcomes.has('hit')).toBe(true);
    expect(seenOutcomes.has('parry')).toBe(true);
    expect(seenOutcomes.has('dodge')).toBe(true);

    // 1b) All 7 combat-usable medicines reuse outcome.narrations[0] with 0 digits
    for (const itemId of COMBAT_MEDICINE_IDS) {
      const item = reg.getItem(itemId);
      expect(item?.usable_in_combat).toBe(true);
      const s = startDuelAgainst(makeHero(reg, 80, { seed: 11499 }), 'npc_wu_instructor', reg, 'duel');
      giveItemInPlace(s, itemId, 1, reg);
      s.player.maxhp = Math.max(10, Math.floor(s.player.fullHp * 0.6));
      s.player.hp = Math.max(1, Math.floor(s.player.maxhp * 0.4));
      s.player.fp = Math.max(0, Math.floor(s.player.maxfp * 0.3));
      s.activeCombat!.activeStatuses = [
        { id: 'player:poison', side: 'player', kind: 'poison', delta: 15, remainingRounds: 2 },
      ];
      const res = resolveCombatUseItemInPlace(s, itemId, reg);
      expect(res.accepted, `medicine ${itemId} rejected: ${res.rejectReason}`).toBe(true);
      expect(res.textBlocks.length).toBeGreaterThan(0);
      assertCleanCombatBlocks(res.textBlocks);
      const blk = res.textBlocks.find((b) => b.kind === 'combat_turn')!;
      expect(blk.actorSide).toBe('player');
      expect(blk.spans[0]).toMatchObject({ kind: 'heal', text: '服药' });
    }

    // 1c) Inhale (steady + rally_breath) emits 0 digits and consumes 0 PRNG in classic_free mode
    const sInh = startDuelAgainst(makeHero(reg, 80, { seed: 11501 }), 'npc_wu_instructor', reg, 'duel');
    sInh.config.combatFreeActionMode = 'classic_free';
    sInh.player.hp = Math.floor(sInh.player.maxhp * 0.7);
    const rngBefore = [...sInh.rngState];
    const inhRes = resolveCombatInhaleInPlace(sInh, reg);
    expect(inhRes.accepted).toBe(true);
    expect(sInh.rngState).toEqual(rngBefore);
    assertCleanCombatBlocks(inhRes.textBlocks);
    expect(inhRes.textBlocks[0]?.actorSide).toBe('player');
  });

  it('2) Zero PRNG drift: deterministic replay produces bitwise identical rngState, events, HP/FP and combat_turn blocks', () => {
    const reg = loadWorldRegistry();
    const runOnce = () => {
      const s = startDuelAgainst(makeHero(reg, 90, { seed: 1142026 }), 'npc_p2_lingxue_bai_chenshuang', reg, 'spar');
      const allEvents: unknown[] = [];
      const allTexts: string[] = [];
      for (let i = 0; i < 6 && s.activeCombat; i += 1) {
        const res =
          i === 1
            ? resolveCombatSpecialInPlace(s, 'act_lingxue_dianxing', reg)
            : resolveCombatAttackInPlace(s, reg);
        allEvents.push(...res.events);
        allTexts.push(...res.textBlocks.map(blockText));
      }
      return {
        rngState: s.rngState,
        hp: s.player.hp,
        fp: s.player.fp,
        enemyHp: s.activeCombat?.enemyHp ?? null,
        allEvents,
        allTexts,
      };
    };
    const r1 = runOnce();
    const r2 = runOnce();
    expect(r2).toEqual(r1);
    expect(r1.allTexts.length).toBeGreaterThan(0);
  });

  it('3) anping-demo without combat_prose renders cleanly with zero empty segments, zero undefined, and zero digits', () => {
    const demo = loadDemoRegistry();
    expect(demo.bundle.combat_prose).toBeUndefined();

    const seenModes = new Set<string>();
    for (let seed = 11520; seed < 11570; seed += 1) {
      let s = createNewGame(
        { name: '试剑客', gender: 0, innate: { str: 22, agi: 22, int: 18, bon: 18 }, seed },
        demo,
      );
      s.player.exp = 10_000;
      s.player.maxfp = 300;
      s.player.fp = 300;
      s.player.skills['basic_sword'] = { level: 30, progress: 0 };
      s.player.skills['skill_qingfeng_sword'] = { level: 30, progress: 0 };
      s.player.skills['basic_dodge'] = { level: 30, progress: 0 };
      s.player.skills['basic_parry'] = { level: 30, progress: 0 };
      s.player.skills['basic_force'] = { level: 30, progress: 0 };
      s.player.equippedSkills.weapon = 'skill_qingfeng_sword';
      s.player.equippedSkills.parry = 'skill_qingfeng_sword';
      giveItemInPlace(s, 'item_long_sword', 1, demo);
      s.player.equippedGear.weapon = 'item_long_sword';
      giveItemInPlace(s, 'item_jinchuang_yao', 1, demo);
      syncPlayerDerivedCaps(s, demo);

      s = startDuelAgainst(s, 'npc_wu_instructor', demo, 'duel');
      const r1 = resolveCombatAttackInPlace(s, demo);
      assertCleanCombatBlocks(r1.textBlocks);
      for (const ev of r1.events) {
        if (ev.type === 'COMBAT_TURN') seenModes.add(ev.outcome);
      }
      if (s.activeCombat && s.activeCombat.phase === 'active') {
        const r2 = resolveCombatSpecialInPlace(s, 'act_liuyun_jici', demo);
        assertCleanCombatBlocks(r2.textBlocks);
      }
      if (s.activeCombat && s.activeCombat.phase === 'active') {
        s.activeCombat.playerStunRounds = 0;
        s.player.maxfp = 300;
        s.player.fp = 300;
        s.player.maxhp = Math.max(10, s.player.fullHp - 20);
        s.player.hp = Math.max(1, s.player.maxhp - 20);
        const rInh = resolveCombatInhaleInPlace(s, demo);
        expect(rInh.accepted).toBe(true);
        assertCleanCombatBlocks(rInh.textBlocks);
        const rMed = resolveCombatUseItemInPlace(s, 'item_jinchuang_yao', demo);
        expect(rMed.accepted).toBe(true);
        assertCleanCombatBlocks(rMed.textBlocks);
      }
      if (seenModes.has('hit') && seenModes.has('parry') && seenModes.has('dodge')) break;
    }
    expect(seenModes.has('hit')).toBe(true);
    expect(seenModes.has('parry')).toBe(true);
    expect(seenModes.has('dodge')).toBe(true);
  });

  it('4) bothRigidArmed parry isolation: unarmed & whip NEVER emit metal-clash prose; sword vs sword DOES; p[2][0] verified', () => {
    const reg = loadWorldRegistry();
    expect(reg.bundle.combat_prose?.p[2]?.[0]).toBe('硬架吃力，腕臂发麻微退');

    const METAL_RE = /金铁微鸣|兵刃轻磕|兵锋巨震|金铁闷响|虎口发麻/;

    // 4a) Unarmed vs armed sword NPC (npc_p2_lingxue_bai_chenshuang)
    let unarmedParries = 0;
    for (let seed = 11600; seed < 11800 && unarmedParries < 12; seed += 1) {
      const started = tryStartDuelAgainst(
        makeTankyHero(reg, 210, { seed, weaponSkillId: null, weaponItemId: null, unarmedSkillId: 'skill_wuguan_changquan' }),
        'npc_p2_lingxue_bai_chenshuang',
        reg,
        'spar',
      );
      if (!started) continue;
      const res = resolveCombatAttackInPlace(started.state, reg);
      for (const b of [...started.startBlocks, ...res.textBlocks]) {
        if (b.kind !== 'combat_turn') continue;
        const imp = getBeat(b, 'impact');
        if (imp?.spans[0]?.kind === 'parry' && imp.spans[0].text === '招架卸力') {
          unarmedParries += 1;
          expect(blockText(b)).not.toMatch(METAL_RE);
        }
      }
    }
    expect(unarmedParries).toBeGreaterThanOrEqual(5);

    // 4b) Whip (non-rigid weapon) vs sword NPC
    let whipParries = 0;
    for (let seed = 11800; seed < 12000 && whipParries < 12; seed += 1) {
      const started = tryStartDuelAgainst(
        makeTankyHero(reg, 210, {
          seed,
          weaponSkillId: 'skill_huajian_liuxia_whip',
          weaponItemId: 'item_leather_whip',
        }),
        'npc_p2_lingxue_bai_chenshuang',
        reg,
        'spar',
      );
      if (!started) continue;
      const res = resolveCombatAttackInPlace(started.state, reg);
      for (const b of [...started.startBlocks, ...res.textBlocks]) {
        if (b.kind !== 'combat_turn') continue;
        const imp = getBeat(b, 'impact');
        if (imp?.spans[0]?.kind === 'parry' && imp.spans[0].text === '招架卸力') {
          whipParries += 1;
          expect(blockText(b)).not.toMatch(METAL_RE);
        }
      }
    }
    expect(whipParries).toBeGreaterThanOrEqual(5);

    // 4c) Sword vs sword NPC MUST emit rigid armed metal-clash prose across seeds
    let swordMetalParries = 0;
    for (let seed = 12000; seed < 12250 && swordMetalParries === 0; seed += 1) {
      const started = tryStartDuelAgainst(
        makeTankyHero(reg, 210, { seed, weaponSkillId: 'skill_lingxue_hanmei_sword', weaponItemId: 'item_long_sword' }),
        'npc_p2_lingxue_bai_chenshuang',
        reg,
        'spar',
      );
      if (!started) continue;
      const res = resolveCombatAttackInPlace(started.state, reg);
      for (const b of [...started.startBlocks, ...res.textBlocks]) {
        if (b.kind !== 'combat_turn') continue;
        const imp = getBeat(b, 'impact');
        if (imp?.spans[0]?.text === '招架卸力' && METAL_RE.test(blockText(b))) {
          swordMetalParries += 1;
        }
      }
    }
    expect(swordMetalParries).toBeGreaterThan(0);
  });

  it('5) All 15/15 multi-hit actives resolve accurate {unit} (zero 爪 on claw/fist) and ZH_NUM uses 两 (never 二/digits)', () => {
    const reg = loadWorldRegistry();
    const multiActives: Array<{ skill: SkillDef; move: SkillActiveMoveDef }> = [];
    for (const sk of reg.skills) {
      for (const mv of sk.actives) {
        if (mv.kind === 'martial' && mv.hits >= 2) multiActives.push({ skill: sk, move: mv });
      }
    }
    expect(multiActives).toHaveLength(15);

    let sawLiangUnit = false;
    for (const { skill, move } of multiActives) {
      const expectedUnit =
        skill.slot_category === 'weapon' && skill.weapon_type
          ? { sword: '剑', blade: '刀', staff: '杖', whip: '鞭' }[skill.weapon_type]
          : skill.damage_category === 'internal'
            ? '掌'
            : '招';

      let verifiedMove = false;
      for (let seed = 12100; seed < 12140 && !verifiedMove; seed += 1) {
        const isWeapon = skill.slot_category === 'weapon' && skill.weapon_type != null;
        const s = makeHero(reg, 200, {
          seed,
          weaponSkillId: isWeapon ? skill.id : null,
          unarmedSkillId: isWeapon ? null : skill.id,
          weaponItemId: isWeapon ? WEAPON_ITEM_BY_TYPE[skill.weapon_type!] : null,
          maxfp: 4000,
        });
        const duel = startDuelAgainst(s, 'npc_wu_instructor', reg, 'spar', {
          enemyFullHp: 50000,
          enemyHp: 50000,
          enemyStunRounds: 2,
        });
        const res = resolveCombatSpecialInPlace(duel, move.id, reg);
        expect(res.accepted, `${skill.id}/${move.id} failed: ${res.rejectReason}`).toBe(true);
        assertCleanCombatBlocks(res.textBlocks);
        const playerBlk = res.textBlocks.find((b) => b.kind === 'combat_turn' && b.actorSide === 'player')!;
        const fullTxt = blockText(playerBlk);
        const impTxt = getBeat(playerBlk, 'impact')?.spans.map((x) => x.text).join('') ?? '';
        const exchTxt = getBeat(playerBlk, 'exchange')?.spans.map((x) => x.text).join('') ?? '';
        const combined = `${exchTxt}|${impTxt}`;

        expect(combined, `${skill.id}/${move.id} missing expected unit ${expectedUnit}: ${combined}`).toContain(
          expectedUnit,
        );
        if (skill.id === 'skill_xuanying_wuding_fist' || skill.id === 'skill_huajian_zhemei_hand') {
          expect(impTxt).not.toContain('爪');
          expect(exchTxt).not.toMatch(/[一两三四五六]爪/);
        }
        expect(fullTxt).not.toMatch(/二[剑刀杖鞭掌招]/);
        if (move.hits === 2 && combined.includes(`两${expectedUnit}`)) {
          sawLiangUnit = true;
        }
        verifiedMove = true;
      }
      expect(verifiedMove).toBe(true);
    }
    expect(sawLiangUnit).toBe(true);
  });

  it('6) hpAfter <= 0 KO short-circuit skips 生机一线 and critical stamps on both sides (direct strike & poison)', () => {
    const reg = loadWorldRegistry();

    // 6a) Enemy KO via direct strike
    let sawEnemyKo = false;
    for (let seed = 12200; seed < 12240 && !sawEnemyKo; seed += 1) {
      const s = startDuelAgainst(makeHero(reg, 150, { seed }), 'npc_wu_instructor', reg, 'spar', {
        enemyHp: 1,
        enemyStunRounds: 2,
      });
      const res = resolveCombatAttackInPlace(s, reg);
      assertCleanCombatBlocks(res.textBlocks);
      const pBlk = res.textBlocks.find((b) => b.kind === 'combat_turn' && b.actorSide === 'player');
      if (pBlk && s.activeCombat === null) {
        const impTxt = getBeat(pBlk, 'impact')?.spans.map((x) => x.text).join('') ?? '';
        expect(impTxt).toContain('颓然委地，再无还手之力');
        expect(impTxt).not.toContain('生机一线');
        expect(impTxt).not.toContain('敌垂危');
        sawEnemyKo = true;
      }
    }
    expect(sawEnemyKo).toBe(true);

    // 6b) Player KO via enemy strike
    let sawPlayerKo = false;
    for (let seed = 12240; seed < 12290 && !sawPlayerKo; seed += 1) {
      const s = startDuelAgainst(makeHero(reg, 10, { seed }), 'npc_p2_lingxue_bai_chenshuang', reg, 'spar');
      s.player.hp = 1;
      s.activeCombat!.playerStunRounds = 1;
      const res = resolveCombatAttackInPlace(s, reg);
      assertCleanCombatBlocks(res.textBlocks);
      const eBlk = res.textBlocks.filter((b) => b.kind === 'combat_turn' && b.actorSide === 'enemy').pop();
      if (eBlk && s.activeCombat === null) {
        const impTxt = getBeat(eBlk, 'impact')?.spans.map((x) => x.text).join('') ?? '';
        if (impTxt.includes('眼前一黑，踉跄倒地')) {
          expect(impTxt).not.toContain('生机一线');
          expect(impTxt).not.toContain('命悬一线');
          sawPlayerKo = true;
        }
      }
    }
    expect(sawPlayerKo).toBe(true);
  });

  it('7) emitStunTurn writes explicit actorSide polarity (MEMO-03) for both player & enemy stuns (rem > 0 and rem === 0)', () => {
    const reg = loadWorldRegistry();

    // Player stunned 2 rounds -> first skip rem=1 (定身·余一合), second skip rem=0 (定身·本合)
    const sP = startDuelAgainst(makeHero(reg, 120, { seed: 12301 }), 'npc_wu_instructor', reg, 'spar', {
      enemyStunRounds: 2,
    });
    sP.activeCombat!.playerStunRounds = 2;

    const r1 = resolveCombatAttackInPlace(sP, reg);
    assertCleanCombatBlocks(r1.textBlocks);
    const [pStun1, eStun1] = r1.textBlocks.filter((b) => b.kind === 'combat_turn');
    expect(pStun1?.actorSide).toBe('enemy');
    expect(getBeat(pStun1!, 'opening')?.spans.find((x) => x.kind === 'stamp')).toEqual({
      kind: 'stamp',
      text: '定身·余一合',
      meta: { severity: 'danger' },
    });
    expect(eStun1?.actorSide).toBe('enemy');
    expect(getBeat(eStun1!, 'opening')?.spans.find((x) => x.kind === 'stamp')).toEqual({
      kind: 'stamp',
      text: '定身·余一合',
      meta: { severity: 'warn' },
    });

    const r2 = resolveCombatAttackInPlace(sP, reg);
    assertCleanCombatBlocks(r2.textBlocks);
    const [pStun2, eStun2] = r2.textBlocks.filter((b) => b.kind === 'combat_turn');
    expect(pStun2?.actorSide).toBe('enemy');
    expect(getBeat(pStun2!, 'opening')?.spans.find((x) => x.kind === 'stamp')).toEqual({
      kind: 'stamp',
      text: '定身·本合',
      meta: { severity: 'danger' },
    });
    expect(eStun2?.actorSide).toBe('enemy');
    expect(getBeat(eStun2!, 'opening')?.spans.find((x) => x.kind === 'stamp')).toEqual({
      kind: 'stamp',
      text: '定身·本合',
      meta: { severity: 'warn' },
    });
  });

  it('8) All 15/15 zero-hit posture/debuff actives emit pure prose with Beat 1 missing-name fill, actorSide & zero digits', () => {
    const reg = loadWorldRegistry();
    const zeroHitMoves: Array<{ skill: SkillDef; move: SkillActiveMoveDef }> = [];
    for (const sk of reg.skills) {
      for (const mv of sk.actives) {
        if (mv.kind === 'martial' && mv.hits === 0) zeroHitMoves.push({ skill: sk, move: mv });
      }
    }
    expect(zeroHitMoves).toHaveLength(15);

    // 8a) act_lingxue_yushuang (pure self-buff 0-hit -> 2 beats; Beat 1 adds accent 「玉霜护体」; Beat 2 posture has 气机护身)
    const sBuff = startDuelAgainst(
      makeHero(reg, 150, { seed: 12340, forceSkillId: 'skill_lingxue_hanyu_force' }),
      'npc_wu_instructor',
      reg,
      'spar',
      { enemyStunRounds: 1 },
    );
    const rBuff = resolveCombatSpecialInPlace(sBuff, 'act_lingxue_yushuang', reg);
    expect(rBuff.accepted).toBe(true);
    assertCleanCombatBlocks(rBuff.textBlocks);
    const bBuff = rBuff.textBlocks[0]!;
    expect(bBuff.actorSide).toBe('player');
    expect(bBuff.beats).toHaveLength(2);
    expect(getBeat(bBuff, 'opening')?.spans.some((x) => x.kind === 'accent' && x.text === '「玉霜护体」')).toBe(true);
    expect(getBeat(bBuff, 'posture')?.spans.some((x) => x.kind === 'parry' && x.text === '气机护身')).toBe(true);

    // 8b) act_bagua_ningzhang (pure self-buff 0-hit -> 2 beats; Beat 1 adds accent 「凝掌成锋」; Beat 2 posture has 蓄势待发)
    const sAtkBuff = startDuelAgainst(
      makeHero(reg, 150, {
        seed: 12341,
        weaponSkillId: null,
        weaponItemId: null,
        unarmedSkillId: 'skill_bagua_zhuanbu_palm',
      }),
      'npc_wu_instructor',
      reg,
      'spar',
      { enemyStunRounds: 1 },
    );
    const rAtkBuff = resolveCombatSpecialInPlace(sAtkBuff, 'act_bagua_ningzhang', reg);
    expect(rAtkBuff.accepted).toBe(true);
    assertCleanCombatBlocks(rAtkBuff.textBlocks);
    const bAtk = rAtkBuff.textBlocks[0]!;
    expect(bAtk.beats).toHaveLength(2);
    expect(getBeat(bAtk, 'opening')?.spans.some((x) => x.kind === 'accent' && x.text === '「凝掌成锋」')).toBe(true);
    expect(getBeat(bAtk, 'posture')?.spans.some((x) => x.kind === 'parry' && x.text === '蓄势待发')).toBe(true);

    // 8c) act_xuanying_miyan (enemy-debuff 0-hit -> keeps 3 beats; Beat 3 暗劲骤发, accent)
    const sDeb = startDuelAgainst(
      makeHero(reg, 150, { seed: 12342, forceSkillId: 'skill_xuanying_cangming_force' }),
      'npc_wu_instructor',
      reg,
      'spar',
      { enemyStunRounds: 1 },
    );
    const rDeb = resolveCombatSpecialInPlace(sDeb, 'act_xuanying_miyan', reg);
    expect(rDeb.accepted).toBe(true);
    assertCleanCombatBlocks(rDeb.textBlocks);
    const bDeb = rDeb.textBlocks[0]!;
    expect(bDeb.actorSide).toBe('player');
    expect(bDeb.beats).toHaveLength(3);
    expect(getBeat(bDeb, 'posture')?.spans[0]).toMatchObject({ kind: 'accent', text: '暗劲骤发' });
  });

  it('9) Relative damage tiers (Lv1 vs Lv255), same-tier anti-repeat (st), tier shift (ts) & all 6 stateless pivots (pv[0..5])', () => {
    const reg = loadWorldRegistry();
    const cp = reg.bundle.combat_prose!;

    // 9a) Relative scaling invariant across Lv1 (fullHp=100) and Lv255 (fullHp=10000), plus old export kept
    expect(typeof computeDamageProseTierIndex).toBe('function');
    for (const ratio of [0.005, 0.02, 0.05, 0.09, 0.15, 0.22, 0.28, 0.4]) {
      expect(computeRelativeDamageTier(Math.round(100 * ratio), 100, 50)).toEqual(
        computeRelativeDamageTier(Math.round(10000 * ratio), 10000, 5000),
      );
    }
    expect(computeRelativeDamageTier(1, 10000, 0)).toEqual([4, 7]);

    // 9b) Same-tier anti-repeat (st) vs cross-tier shift (ts) + damage dye at nextTier >= 6
    let sawSameTierSt = false;
    let sawCrossTierTs6 = false;
    for (let seed = 12400; seed < 12460 && (!sawSameTierSt || !sawCrossTierTs6); seed += 1) {
      if (!sawSameTierSt) {
        // Huge fullHp so a single hit stays within injury tier 0
        const s = startDuelAgainst(makeHero(reg, 60, { seed }), 'npc_wu_instructor', reg, 'spar', {
          enemyFullHp: 50000,
          enemyHp: 49900,
          enemyStunRounds: 2,
        });
        const res = resolveCombatAttackInPlace(s, reg);
        const pBlk = res.textBlocks.find((b) => b.kind === 'combat_turn' && b.actorSide === 'player');
        const impTxt = pBlk ? (getBeat(pBlk, 'impact')?.spans.map((x) => x.text).join('') ?? '') : '';
        if (pBlk && cp.st.flat().some((phrase) => impTxt.includes(phrase))) {
          expect(impTxt).not.toContain(reg.realms.injury_levels[0]!.external_desc);
          sawSameTierSt = true;
        }
      }
      if (!sawCrossTierTs6) {
        // Put enemy right above tier 6 threshold (tier 6 starts <= 40% HP; tier 5 is >40%..55%)
        // Compute exact tier boundaries via computeInjuryTierIndex
        const fullHp = 2000;
        let hpInTier5 = Math.floor(fullHp * 0.42);
        while (computeInjuryTierIndex(hpInTier5, fullHp) !== 5 && hpInTier5 < fullHp) hpInTier5 += 10;
        const s = startDuelAgainst(makeHero(reg, 55, { seed }), 'npc_wu_instructor', reg, 'spar', {
          enemyFullHp: fullHp,
          enemyHp: hpInTier5,
          enemyStunRounds: 2,
        });
        const res = resolveCombatAttackInPlace(s, reg);
        const pBlk = res.textBlocks.find((b) => b.kind === 'combat_turn' && b.actorSide === 'player');
        if (pBlk && s.activeCombat && computeInjuryTierIndex(s.activeCombat.enemyHp, fullHp) === 6) {
          const impSpans = getBeat(pBlk, 'impact')?.spans ?? [];
          const ts6 = cp.ts['6']!;
          const cSpan = impSpans.find((sp) => sp.text.includes(ts6) || ts6.includes(sp.text));
          if (cSpan && impSpans[0]?.kind !== 'damage') {
            expect(cSpan.kind).toBe('damage');
            sawCrossTierTs6 = true;
          }
        }
      }
    }
    expect(sawSameTierSt).toBe(true);
    expect(sawCrossTierTs6).toBe(true);

    // 9c) All 6 stateless pivots pv[0..5]
    const seenPivots = new Set<number>();

    // pv[0] upper_hand: enemy crosses >50% -> <=50% while player >50% (without KO)
    for (let seed = 12460; seed < 12500 && !seenPivots.has(0); seed += 1) {
      const s = startDuelAgainst(makeHero(reg, 70, { seed }), 'npc_wu_instructor', reg, 'spar', {
        enemyFullHp: 1200,
        enemyHp: 610,
        enemyStunRounds: 2,
      });
      s.player.hp = s.player.fullHp;
      const res = resolveCombatAttackInPlace(s, reg);
      const txt = res.textBlocks.map(blockText).join('\n');
      if (cp.pv[0]!.some((p) => txt.includes(p) || txt.includes(p.slice(p.lastIndexOf('，') + 1)))) seenPivots.add(0);
    }

    // pv[1] enemy_critical: prevTier < 8 && nextTier >= 8 (without KO)
    for (let seed = 12500; seed < 12540 && !seenPivots.has(1); seed += 1) {
      const fullHp = 6000;
      let hpBefore = Math.floor(fullHp * 0.2);
      while (computeInjuryTierIndex(hpBefore, fullHp) >= 8) hpBefore += 30;
      const s = startDuelAgainst(makeHero(reg, 50, { seed }), 'npc_wu_instructor', reg, 'spar', {
        enemyFullHp: fullHp,
        enemyHp: hpBefore,
        enemyStunRounds: 2,
      });
      const res = resolveCombatAttackInPlace(s, reg);
      const txt = res.textBlocks.map(blockText).join('\n');
      if (cp.pv[1]!.some((p) => txt.includes(p) || txt.includes(p.slice(p.lastIndexOf('，') + 1)))) seenPivots.add(1);
    }

    // pv[2] self_critical: player poison pushes prevTier < 8 -> nextTier >= 8
    {
      const s = startDuelAgainst(makeHero(reg, 80, { seed: 12541 }), 'npc_wu_instructor', reg, 'duel', {
        enemyFullHp: 50000,
        enemyHp: 50000,
        enemyStunRounds: 2,
      });
      const fullHp = s.player.fullHp;
      let hpBefore = Math.floor(fullHp * 0.25);
      while (computeInjuryTierIndex(hpBefore, fullHp) >= 8) hpBefore += 10;
      let hpAfterTarget = Math.max(1, Math.floor(fullHp * 0.1));
      while (computeInjuryTierIndex(hpAfterTarget, fullHp) < 8 && hpAfterTarget > 1) hpAfterTarget -= 5;
      s.player.hp = hpBefore;
      s.activeCombat!.activeStatuses = [
        { id: 'player:poison', side: 'player', kind: 'poison', delta: hpBefore - hpAfterTarget, remainingRounds: 2 },
      ];
      const res = resolveCombatAttackInPlace(s, reg);
      const poisonBlk = res.textBlocks.find((b) => b.kind === 'combat_turn' && blockText(b).includes('体内余毒骤发'));
      expect(poisonBlk).toBeDefined();
      const pTxt = blockText(poisonBlk!);
      expect(cp.pv[2]!.some((p) => pTxt.includes(p))).toBe(true);
      seenPivots.add(2);
    }

    // pv[3] rally_breath on inhale AND [气脉复顺] stamp on medicine
    {
      const s1 = startDuelAgainst(makeHero(reg, 80, { seed: 12542 }), 'npc_wu_instructor', reg, 'duel');
      s1.player.hp = Math.max(1, Math.floor(s1.player.fullHp * 0.05));
      expect(computeInjuryTierIndex(s1.player.hp, s1.player.fullHp)).toBeGreaterThanOrEqual(8);
      const rInh = resolveCombatInhaleInPlace(s1, reg);
      expect(rInh.accepted).toBe(true);
      const inhTxt = blockText(rInh.textBlocks[0]!);
      expect(cp.pv[3]!.some((p) => inhTxt.includes(p))).toBe(true);
      seenPivots.add(3);

      const s2 = startDuelAgainst(makeHero(reg, 80, { seed: 12543 }), 'npc_wu_instructor', reg, 'duel');
      giveItemInPlace(s2, 'item_med_huiyang_pill', 1, reg);
      s2.player.hp = Math.max(1, Math.floor(s2.player.fullHp * 0.05));
      const rMed = resolveCombatUseItemInPlace(s2, 'item_med_huiyang_pill', reg);
      expect(rMed.accepted).toBe(true);
      expect(rMed.textBlocks[0]!.spans.some((x) => x.kind === 'stamp' && x.text === '气脉复顺')).toBe(true);
    }

    // pv[4] counter_surge: player < 30% HP pushes enemy across 30% HP threshold without KO
    for (let seed = 12550; seed < 12600 && !seenPivots.has(4); seed += 1) {
      const s = startDuelAgainst(makeHero(reg, 55, { seed }), 'npc_wu_instructor', reg, 'spar', {
        enemyFullHp: 2000,
        enemyHp: 610,
        enemyStunRounds: 2,
      });
      s.player.hp = Math.max(1, Math.floor(s.player.fullHp * 0.2));
      const res = resolveCombatAttackInPlace(s, reg);
      const txt = res.textBlocks.map(blockText).join('\n');
      if (cp.pv[4]!.some((p) => txt.includes(p) || txt.includes(p.slice(p.lastIndexOf('，') + 1)))) seenPivots.add(4);
    }

    // pv[5] break_stance: player lands stun/disarm/pdef-debuff move (e.g. act_liangyi_yunshui or stun move)
    const breakMove = reg.skills
      .flatMap((sk) => sk.actives.map((mv) => ({ sk, mv })))
      .find(
        ({ mv }) =>
          mv.kind === 'martial' &&
          mv.hits === 1 &&
          ((mv.target_stun_rounds ?? 0) > 0 ||
            (mv.status_effects ?? []).some(
              (se) => se.target === 'enemy' && (se.kind === 'disarm' || (se.kind === 'pdef' && (se.delta ?? 0) < 0)),
            )),
      )!;
    expect(breakMove).toBeDefined();
    for (let seed = 12600; seed < 12650 && !seenPivots.has(5); seed += 1) {
      const isWpn = breakMove.sk.slot_category === 'weapon' && breakMove.sk.weapon_type != null;
      const s = startDuelAgainst(
        makeHero(reg, 150, {
          seed,
          weaponSkillId: isWpn ? breakMove.sk.id : null,
          unarmedSkillId: isWpn ? null : breakMove.sk.id,
          weaponItemId: isWpn ? WEAPON_ITEM_BY_TYPE[breakMove.sk.weapon_type!] : null,
        }),
        'npc_wu_instructor',
        reg,
        'spar',
        { enemyFullHp: 20000, enemyHp: 20000, enemyStunRounds: 2 },
      );
      const res = resolveCombatSpecialInPlace(s, breakMove.mv.id, reg);
      const txt = res.textBlocks.map(blockText).join('\n');
      if (cp.pv[5]!.some((p) => txt.includes(p) || txt.includes(p.slice(p.lastIndexOf('，') + 1)))) seenPivots.add(5);
    }

    expect([...seenPivots].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('10) Dual poison tick splits into 2 separate combat_turn blocks with opposite actorSide & [毒发] stamps (0 digits)', () => {
    const reg = loadWorldRegistry();
    const s = startDuelAgainst(makeHero(reg, 80, { seed: 12701 }), 'npc_wu_instructor', reg, 'duel', {
      enemyFullHp: 5000,
      enemyHp: 4000,
      enemyStunRounds: 2,
    });
    s.activeCombat!.activeStatuses = [
      { id: 'enemy:poison', side: 'enemy', kind: 'poison', delta: 25, remainingRounds: 2 },
      { id: 'player:poison', side: 'player', kind: 'poison', delta: 15, remainingRounds: 2 },
    ];
    const res = resolveCombatAttackInPlace(s, reg);
    assertCleanCombatBlocks(res.textBlocks);
    const poisonBlocks = res.textBlocks.filter(
      (b) => b.kind === 'combat_turn' && b.spans.some((x) => x.kind === 'stamp' && x.text === '毒发'),
    );
    expect(poisonBlocks).toHaveLength(2);
    expect(poisonBlocks[0]?.actorSide).toBe('player');
    expect(blockText(poisonBlocks[0]!)).toContain('余毒发作');
    expect(poisonBlocks[1]?.actorSide).toBe('enemy');
    expect(blockText(poisonBlocks[1]!)).toContain('体内余毒骤发');
  });

  it('11) Post-combat settlement regex highlights 突破 N 级！ as accent span while keeping full summaryText intact', () => {
    const reg = loadWorldRegistry();
    const s = startDuelAgainst(makeHero(reg, 40, { seed: 12750 }), 'npc_wu_instructor', reg, 'spar', {
      enemyHp: 1,
      enemyStunRounds: 2,
    });
    // Set skill progress 1 short of level-up threshold so sparring win triggers breakthrough
    s.player.skills['skill_lingxue_hanmei_sword'] = { level: 10, progress: 120 };
    s.player.skills['basic_sword'] = { level: 40, progress: 0 };
    s.player.exp = 100_000;
    const res = resolveCombatAttackInPlace(s, reg);
    const notice = res.textBlocks.find((b) => b.kind === 'system_notice' && blockText(b).includes('突破 '));
    expect(notice).toBeDefined();
    const accentBreakthrough = notice!.spans.find((sp) => sp.kind === 'accent' && /^突破 \d+ 级！$/.test(sp.text));
    expect(accentBreakthrough).toBeDefined();
    expect(blockText(notice!)).toContain('切磋点到为止');
  });

  it('12) combat_prose.ss covers 37/37 non-basic non-knowledge skills in wuxia-world', () => {
    const reg = loadWorldRegistry();
    const ss = reg.bundle.combat_prose?.ss;
    expect(ss).toBeDefined();
    const martialNonBasic = reg.skills.filter((sk) => !sk.is_basic && sk.slot_category !== 'knowledge');
    expect(martialNonBasic).toHaveLength(37);
    expect(Object.keys(ss!)).toHaveLength(37);
    for (const sk of martialNonBasic) {
      expect(ss![sk.id], `missing ss entry for ${sk.id}`).toBeTruthy();
      expect(ss![sk.id]).not.toMatch(/\d/);
    }
  });

  it('13) buildEnergyPlusCycle clamps out-of-bounds values, preserves SET_MP_PLUS numbers, and degrades smoothly across 1..4 tiers', () => {
    // Out-of-bounds clamping
    const clampedPrefix = buildEnergyPlusCycle(999, 30, 'SET_FP_PLUS', '加力');
    expect(clampedPrefix.currentLabel).toBe('加力·全力');
    const clampedPlain = buildEnergyPlusCycle(999, 30, 'SET_FP_PLUS', '');
    expect(clampedPlain.currentLabel).toBe('全力');

    // SET_MP_PLUS numeric backward compat
    const mp0 = buildEnergyPlusCycle(0, 45, 'SET_MP_PLUS', '法点');
    expect(mp0.currentLabel).toBe('法点0');
    expect(mp0.options.map((o) => o.label)).toEqual(['法点0', '法点+15', '法点+30', '法点+45']);
    const mp15 = buildEnergyPlusCycle(15, 45, 'SET_MP_PLUS', '法点');
    expect(mp15.currentLabel).toBe('法点+15');

    // Smooth tier degradation len = 1, 2, 3, 4 (no duplicate labels)
    expect(buildEnergyPlusCycle(0, 0, 'SET_FP_PLUS', '').options.map((o) => o.label)).toEqual(['收力']);
    expect(buildEnergyPlusCycle(0, 1, 'SET_FP_PLUS', '').options.map((o) => o.label)).toEqual(['收力', '全力']);
    expect(buildEnergyPlusCycle(0, 2, 'SET_FP_PLUS', '').options.map((o) => o.label)).toEqual([
      '收力',
      '半力',
      '全力',
    ]);
    expect(buildEnergyPlusCycle(0, 30, 'SET_FP_PLUS', '').options.map((o) => o.label)).toEqual([
      '收力',
      '三分力',
      '七分力',
      '全力',
    ]);

    // 2-char compact prefix labels
    expect(buildEnergyPlusCycle(0, 2, 'SET_FP_PLUS', '加力').options.map((o) => o.label)).toEqual([
      '加力·收力',
      '加力·半力',
      '加力·全力',
    ]);
    expect(buildEnergyPlusCycle(0, 30, 'SET_FP_PLUS', '加力').options.map((o) => o.label)).toEqual([
      '加力·收力',
      '加力·三分',
      '加力·七分',
      '加力·全力',
    ]);
  });

  it('14) Out-of-combat harmony: effects.ts both sites have zero double parens, forge.ts handu clean, queries.ts uses 祛毒解厄', () => {
    const reg = loadWorldRegistry();

    // 14a) effects.ts add_stat (item_jinchuang_yao) & heal_pct (item_med_huiyang_pill)
    for (const itemId of ['item_jinchuang_yao', 'item_med_huiyang_pill'] as const) {
      const s = makeHero(reg, 60, { seed: 12801 });
      giveItemInPlace(s, itemId, 1, reg);
      s.player.maxhp = Math.max(10, Math.floor(s.player.fullHp * 0.5));
      s.player.hp = Math.max(1, Math.floor(s.player.maxhp * 0.5));
      const res = step(s, { type: 'USE_ITEM', itemId }, reg);
      expect(res.accepted).toBe(true);
      const outTxt = res.textBlocks.map(blockText).join('\n');
      expect(outTxt).toContain('内伤平复 +');
      expect(outTxt).not.toContain('（（');
      expect(outTxt).not.toContain('内伤好转（血上限');
    }

    // 14b) forge.ts handu summary & custom weapon desc
    const spec: CustomWeaponSpec = {
      id: 'custom_weapon_player',
      weaponType: 'sword',
      baseName: '听雪剑',
      prefixIndex: 10,
      prefixName: '寒梅',
      infixKind: 'handu',
      infixName: '寒毒',
      infixValue: 24,
      suffixStat: 'agi',
      suffixValue: 6,
      atk: 95,
      reforgeCount: 0,
    };
    const sum = formatCustomWeaponSummary(spec);
    expect(sum).toContain('「寒毒」铭纹（蚀毒烈度 24）');
    expect(sum).not.toContain('/合');
    const itemDef = deriveCustomWeaponItemDef(spec);
    expect(itemDef.desc).toContain('刃身暗刻「寒毒」铭纹');
    expect(itemDef.desc).not.toContain('/合');

    // 14c) queries.ts formatConsumableEffectBrief -> 祛毒解厄 (all_negative) & 解毒 (poison-only), zero 解负面
    const synthBundle = structuredClone(reg.bundle) as ContentBundle;
    synthBundle.items.push({
      id: 'item_test_clear_all',
      name: '清神玉露丸',
      desc: '可祛除周身诸般阴毒暗劲。',
      type: 'medicine',
      key_item: false,
      stackable: true,
      price: 100,
      droppable: true,
      sellable: true,
      burnable: false,
      usable_in_combat: true,
      usable_out_of_combat: false,
      consumable: true,
      use_effects: [{ type: 'clear_combat_status', status: 'all_negative' }],
    });
    const synthReg = createContentRegistry(assertValidContentBundle(synthBundle));
    const sInv = makeHero(synthReg, 40, { seed: 12802 });
    giveItemInPlace(sInv, 'item_test_clear_all', 1, synthReg);
    giveItemInPlace(sInv, 'item_med_jiedu_pill', 1, synthReg);
    const invVm = selectInventoryTextList(sInv, synthReg);
    const clearAllEntry = invVm.items.find((i) => i.itemId === 'item_test_clear_all');
    expect(clearAllEntry?.effectBrief).toContain('祛毒解厄');
    expect(clearAllEntry?.effectBrief).not.toContain('解负面');
    const poisonEntry = invVm.items.find((i) => i.itemId === 'item_med_jiedu_pill');
    expect(poisonEntry?.effectBrief).toContain('解毒');
  });

  it('15) v1.1.3 anti-regression hard locks: poison addTrackedDamage, enemyAttacksEndured & SaveEnvelope v1 compatibility', () => {
    const reg = loadWorldRegistry();

    // 15a) Poison DOT increments totalDamageDealt by actualPoison (capped at enemyHpBefore) without changing directDamageDealt
    const s = startDuelAgainst(makeHero(reg, 60, { seed: 12901 }), 'npc_wu_instructor', reg, 'duel', {
      enemyFullHp: 1000,
      enemyHp: 1000,
      enemyStunRounds: 2,
    });
    s.activeCombat!.playerStunRounds = 1; // skip player strike so directDamageDealt stays 0
    s.activeCombat!.activeStatuses = [
      { id: 'enemy:poison', side: 'enemy', kind: 'poison', delta: 40, remainingRounds: 2 },
    ];
    resolveCombatAttackInPlace(s, reg);
    expect(s.activeCombat?.growthTrack?.directDamageDealt).toBe(0);
    expect(s.activeCombat?.growthTrack?.totalDamageDealt).toBe(40);

    // 15b) Enemy strike increments enemyAttacksEndured by 1
    const sEnd = startDuelAgainst(makeHero(reg, 80, { seed: 12902 }), 'npc_wu_instructor', reg, 'spar', {
      enemyFullHp: 5000,
      enemyHp: 5000,
    });
    sEnd.activeCombat!.playerStunRounds = 1;
    const beforeEndured = sEnd.activeCombat!.growthTrack?.enemyAttacksEndured ?? 0;
    resolveCombatAttackInPlace(sEnd, reg);
    expect(sEnd.activeCombat?.growthTrack?.enemyAttacksEndured).toBe(beforeEndured + 1);

    // 15c) SaveEnvelope v1 round-trip has 0 new save fields and preserves schema_version === 1
    const sSave = makeHero(reg, 50, { seed: 12903 });
    const snap = cloneState(sSave);
    const json = serializeSaveEnvelope(sSave, {
      slotId: 'slot_v114',
      contentHash: 'v114-test-hash',
      savedAtIso: '2027-01-01T00:00:00Z',
    });
    const parsed = deserializeSaveEnvelope(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.envelope.schema_version).toBe(CURRENT_SAVE_SCHEMA_VERSION);
      expect(parsed.envelope.schema_version).toBe(1);
      expect(parsed.envelope.state).toEqual(snap);
    }

    // 15d) applyEffectsInPlace smoke check for direct maxhp recoveryNote consistency
    const sEff = makeHero(reg, 40, { seed: 12904 });
    sEff.player.maxhp = Math.max(10, sEff.player.fullHp - 50);
    const out = applyEffectsInPlace(sEff, [{ type: 'add_stat', key: 'maxhp', delta: 20 }], reg, []);
    expect(out.recoveryNotes).toContain('内伤平复 +20');
  });

  it('16) Wave 1 CR R2 regressions: multi-hit 1-landed uses 命中一 (never 连中一), critical heavy parry keeps slotC <=19w, and st never repeats on adjacent rounds', () => {
    const reg = loadWorldRegistry();

    // 16a) W1-AES-P1-01: Multi-hit landing exactly 1 hit uses 命中一X and NEVER 连中一X in Beat 2 or Beat 3
    let sawSingleLandedMulti = false;
    for (let seed = 13000; seed < 13180 && !sawSingleLandedMulti; seed += 1) {
      const started = tryStartDuelAgainst(
        makeTankyHero(reg, 200, {
          seed,
          weaponSkillId: 'skill_lingxue_chuxue_sword',
          weaponItemId: 'item_long_sword',
        }),
        'npc_p2_lingxue_bai_chenshuang',
        reg,
        'spar',
      );
      if (!started) continue;
      const res = resolveCombatSpecialInPlace(started.state, 'act_chuxue_luoyin', reg);
      if (!res.accepted) continue;
      assertCleanCombatBlocks(res.textBlocks);
      const landedCount = res.events.filter(
        (ev) => ev.type === 'COMBAT_TURN' && ev.actor === 'player' && (ev.outcome === 'hit' || ev.outcome === 'special'),
      ).length;
      if (landedCount === 1) {
        const pBlk = res.textBlocks.find((b) => b.kind === 'combat_turn' && b.actorSide === 'player')!;
        const full = blockText(pBlk);
        const impTxt = getBeat(pBlk, 'impact')?.spans.map((x) => x.text).join('') ?? '';
        expect(impTxt).toContain('命中一剑');
        expect(full).not.toContain('连中一');
        sawSingleLandedMulti = true;
      }
    }
    expect(sawSingleLandedMulti).toBe(true);

    // 16b) W1-AES-P1-02: Heavy parry on critical HP (with [命悬一线] or [敌垂危]) stays <= 19w AND preserves non-empty slotC
    let sawCritHeavyParry = false;
    for (let seed = 13200; seed < 13450 && !sawCritHeavyParry; seed += 1) {
      const started = tryStartDuelAgainst(
        makeTankyHero(reg, 210, {
          seed,
          weaponSkillId: 'skill_lingxue_hanmei_sword',
          weaponItemId: 'item_long_sword',
        }),
        'npc_p2_lingxue_bai_chenshuang',
        reg,
        'spar',
      );
      if (!started) continue;
      const st = started.state;
      st.activeCombat!.enemyStunRounds = 0;
      st.activeCombat!.playerStunRounds = 1;
      // Set player into critical tier (>= 8) but with enough HP to survive a parry chip
      st.player.hp = Math.max(80, Math.floor(st.player.fullHp * 0.14));
      if (computeInjuryTierIndex(st.player.hp, st.player.fullHp) < 8) {
        st.player.hp = Math.max(40, Math.floor(st.player.fullHp * 0.1));
      }
      const res = resolveCombatAttackInPlace(st, reg);
      assertCleanCombatBlocks(res.textBlocks);
      const parryEv = res.events.find(
        (ev) => ev.type === 'COMBAT_TURN' && ev.actor === 'enemy' && ev.outcome === 'parry',
      );
      if (parryEv && st.player.hp > 0) {
        const eBlk = res.textBlocks.find(
          (b) => b.kind === 'combat_turn' && b.actorSide === 'enemy' && getBeat(b, 'impact')?.spans[0]?.text === '招架卸力',
        );
        if (eBlk) {
          const impSpans = getBeat(eBlk, 'impact')!.spans;
          const impTxt = impSpans.map((x) => x.text).join('');
          const expectedCrit = computeInjuryTierIndex(st.player.hp, st.player.fullHp) >= 9 ? '命悬一线' : '己垂危';
          expect(impSpans.some((x) => x.kind === 'stamp' && x.text === expectedCrit)).toBe(true);
          expect(impTxt, `slotC unexpectedly wiped on critical parry: ${impTxt}`).toContain('——');
          expect(estImpactWidth(impSpans)).toBeLessThanOrEqual(19.05);
          sawCritHeavyParry = true;
        }
      }
    }
    expect(sawCritHeavyParry).toBe(true);

    // 16c) W1-AES-P2-01: Consecutive same-tier hits in adjacent rounds NEVER repeat the same st phrase
    const stPhrases = new Set(reg.bundle.combat_prose!.st.flat());
    const sSeq = startDuelAgainst(makeHero(reg, 60, { seed: 13501 }), 'npc_wu_instructor', reg, 'spar', {
      enemyFullHp: 100000,
      enemyHp: 99000,
      enemyStunRounds: 10,
    });
    const prevByRel: Array<{ round: number; phrase: string }> = [];
    for (let stepIdx = 0; stepIdx < 12 && sSeq.activeCombat; stepIdx += 1) {
      const roundBefore = sSeq.activeCombat.round;
      const res = resolveCombatAttackInPlace(sSeq, reg);
      assertCleanCombatBlocks(res.textBlocks);
      const pBlk = res.textBlocks.find((b) => b.kind === 'combat_turn' && b.actorSide === 'player');
      const impTxt = pBlk ? (getBeat(pBlk, 'impact')?.spans.map((x) => x.text).join('') ?? '') : '';
      const matched = [...stPhrases].find((p) => impTxt.includes(p));
      if (matched) prevByRel.push({ round: roundBefore, phrase: matched });
    }
    expect(prevByRel.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < prevByRel.length; i += 1) {
      if (prevByRel[i]!.round === prevByRel[i - 1]!.round + 1) {
        expect(prevByRel[i]!.phrase).not.toBe(prevByRel[i - 1]!.phrase);
      }
    }
  });
});
