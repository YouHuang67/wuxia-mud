import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentBundle,
  type ContentRegistry,
  type TeachableSkillDef,
} from '@wuxia/content-schema';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { describe, expect, it } from 'vitest';
import {
  cloneState,
  computeExpGateForSkillLevel,
  computeIdleTick,
  createNewGame,
  evaluateTeachableSkill,
  previewPendingIdle,
  selectDialogueTextFrame,
  selectNextStepHint,
  selectNpcTextSheet,
  step,
  type GameState,
  type IdleCarryTuple,
} from '../src/index.js';
import { createMockBundle, createMockRegistry } from './fixtures.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(
  __dirname,
  '../../content-schema/dist/wuxia-world.bundle.json',
);

let cachedWorld: ContentRegistry | null = null;
function loadWorldRegistry(): ContentRegistry {
  if (!cachedWorld) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as unknown;
    cachedWorld = createContentRegistry(assertValidContentBundle(raw));
  }
  return cachedWorld;
}

function advanceDialogueToChoices(state: GameState, reg: ContentRegistry): GameState {
  let cur = state;
  for (let i = 0; i < 10; i += 1) {
    const vm = selectDialogueTextFrame(cur, reg);
    if (!vm || !vm.hasMoreLines) break;
    cur = step(cur, { type: 'ADVANCE_DIALOGUE' }, reg).nextState;
  }
  return cur;
}

function createConfiguredRegistry(mutator: (bundle: ContentBundle) => void): ContentRegistry {
  const bundle = createMockBundle();
  mutator(bundle);
  return createContentRegistry(assertValidContentBundle(bundle, { strictPureWuxiaGates: false }));
}

describe('v1.0.2 Wave 1: previewPendingIdle read-only zero-drift parity & guards', () => {
  it('matches real RESOLVE_IDLE settlement with 0 off-by-1 drift across pace, force bonus, carry, maxRates, and caps', () => {
    const worldReg = loadWorldRegistry();
    const base = createNewGame(
      { name: '江迟', gender: 0, innate: { str: 18, agi: 18, int: 24, bon: 20 }, seed: 10201 },
      worldReg,
    );
    base.player.skills['basic_force'] = { level: 40, progress: 0 };
    base.player.skills['skill_guiyuan_force'] = { level: 30, progress: 0 };
    base.player.equippedSkills.force = 'skill_guiyuan_force';

    const cases: Array<{
      paceMode: 'fast' | 'classic';
      lastMs: number;
      nowMs: number;
      carry: IdleCarryTuple;
      maxRates?: readonly [number, number, number];
    }> = [
      { paceMode: 'fast', lastMs: 1_000_000, nowMs: 1_001_000, carry: [0, 0, 0] },
      { paceMode: 'fast', lastMs: 1_000_000, nowMs: 1_007_850, carry: [3550, 3580, 3590] },
      { paceMode: 'classic', lastMs: 2_000_000, nowMs: 2_043_999, carry: [1234, 2345, 3456] },
      {
        paceMode: 'fast',
        lastMs: 5_000_000,
        nowMs: 5_300_250,
        carry: [900, 1800, 2700],
        maxRates: [360, 120, 24],
      },
    ];

    for (const tc of cases) {
      const st = cloneState(base);
      st.config.paceMode = tc.paceMode;
      const beforeJson = JSON.stringify(st);

      const preview = previewPendingIdle(st, worldReg, tc.nowMs, {
        lastWallClockMs: tc.lastMs,
        maxSeenWallMs: tc.lastMs,
        carry: tc.carry,
        ...(tc.maxRates ? { maxRates: tc.maxRates } : {}),
      });

      // Strictly read-only (0 state mutation)
      expect(JSON.stringify(st)).toBe(beforeJson);

      const rawSec = Math.floor((Math.floor(tc.nowMs) - Math.floor(tc.lastMs)) / 1000);
      const settled = step(
        st,
        {
          type: 'RESOLVE_IDLE',
          elapsedSec: rawSec,
          carry: tc.carry,
          ...(tc.maxRates ? { maxRates: tc.maxRates } : {}),
        },
        worldReg,
      );
      expect(settled.accepted).toBe(true);
      const ev = settled.events.find((e) => e.type === 'IDLE_SETTLED');
      expect(ev).toBeDefined();
      if (!ev || ev.type !== 'IDLE_SETTLED') return;

      expect(preview.deltaPot).toBe(ev.deltaPot);
      expect(preview.deltaExp).toBe(ev.deltaExp);
      expect(preview.deltaGold).toBe(ev.deltaGold);
      expect(preview.elapsedSeconds).toBe(ev.cappedSec);
      expect(preview.nextCarry).toEqual(ev.nextCarry);

      // Live preview sums match committed post-settlement resources identically
      expect(st.player.potential + preview.deltaPot).toBe(settled.nextState.player.potential);
      expect(st.player.exp + preview.deltaExp).toBe(settled.nextState.player.exp);
      expect(st.player.gold + preview.deltaGold).toBe(settled.nextState.player.gold);
    }

    // Verify capped bundle (mock bundle offline_cap_sec = 28800) matches computeIdleTick
    const mockReg = createMockRegistry();
    const mockState = createNewGame(
      { name: '测试', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10202 },
      mockReg,
    );
    const cappedPreview = previewPendingIdle(mockState, mockReg, 1_000_000 + 100_000 * 1000, {
      lastWallClockMs: 1_000_000,
    });
    const cappedTick = computeIdleTick(mockState, mockReg, 100_000);
    expect(cappedPreview.reachedCap).toBe(true);
    expect(cappedPreview.elapsedSeconds).toBe(28_800);
    expect(cappedPreview.deltaPot).toBe(cappedTick.deltaPot);
    expect(cappedPreview.deltaExp).toBe(cappedTick.deltaExp);
    expect(cappedPreview.deltaGold).toBe(cappedTick.deltaGold);
  });

  it('safely handles rollback, sub-second, NaN, missing anchor, activeCombat, and legacy offlineSession', () => {
    const worldReg = loadWorldRegistry();
    const st = createNewGame(
      { name: '稳健客', gender: 1, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10203 },
      worldReg,
    );

    const guardCases = [
      previewPendingIdle(st, worldReg, 1000, { lastWallClockMs: 1000 }),
      previewPendingIdle(st, worldReg, 999, { lastWallClockMs: 1000 }),
      previewPendingIdle(st, worldReg, 1999, { lastWallClockMs: 1000 }),
      previewPendingIdle(st, worldReg, 50_000, { lastWallClockMs: 10_000, maxSeenWallMs: 60_000 }),
      previewPendingIdle(st, worldReg, Number.NaN, { lastWallClockMs: 1000 }),
      previewPendingIdle(st, worldReg, 50_000, { lastWallClockMs: Number.NaN }),
      previewPendingIdle(st, worldReg, 50_000, { lastWallClockMs: -5 }),
      previewPendingIdle(st, worldReg, 50_000),
    ];

    for (const p of guardCases) {
      expect(p.deltaPot).toBe(0);
      expect(p.deltaExp).toBe(0);
      expect(p.deltaGold).toBe(0);
      expect(p.elapsedSeconds).toBe(0);
      expect(p.potPerHour).toBeGreaterThan(0);
      expect(p.expPerHour).toBeGreaterThan(0);
      expect(p.goldPerHour).toBeGreaterThan(0);
    }

    // Active combat pauses idle gains in preview identically to resolveWallIdleInPlace
    const inCombat = step(
      step(st, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, worldReg).nextState,
      { type: 'START_COMBAT', npcId: 'npc_evil_ruffian', mode: 'spar' },
      worldReg,
    ).nextState;
    const combatPreview = previewPendingIdle(inCombat, worldReg, 1_060_000, {
      lastWallClockMs: 1_000_000,
    });
    expect(combatPreview.deltaPot).toBe(0);
    expect(combatPreview.deltaExp).toBe(0);
    expect(combatPreview.deltaGold).toBe(0);
    expect(combatPreview.elapsedSeconds).toBe(0);

    // Legacy offlineSession preview matches legacy settlement
    const legacyState = cloneState(st);
    legacyState.offlineSession = { kind: 'meditate_fp', startedAtUnixMs: 1_000_000 };
    const legacyPreview = previewPendingIdle(legacyState, worldReg, 1_120_000);
    const legacySettled = step(
      legacyState,
      { type: 'RESOLVE_IDLE', elapsedSec: 120, carry: [0, 0, 0] },
      worldReg,
    );
    expect(legacyPreview.elapsedSeconds).toBe(120);
    expect(legacyPreview.deltaPot).toBe(legacySettled.nextState.player.potential - legacyState.player.potential);
    expect(legacyPreview.deltaExp).toBe(legacySettled.nextState.player.exp - legacyState.player.exp);
    expect(legacyPreview.deltaGold).toBe(legacySettled.nextState.player.gold - legacyState.player.gold);
  });
});

describe('v1.0.2 Wave 1: shared evaluateTeachableSkill single source of truth & liveOverrides unlock', () => {
  it('evaluates all teachable constraints (condition, max_level, max_learned_skills, potential, exp, gold) identically to LEARN_SKILL', () => {
    const reg = createConfiguredRegistry((b) => {
      b.balance.economy.tuition_mode = 'per_level';
      b.balance.character.max_learned_skills = 2;
    });
    const base = createNewGame(
      { name: '明辨', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10204 },
      reg,
    );

    // 1) Condition gate (including stat: exp unlocked by liveOverrides)
    const condEntry: TeachableSkillDef = {
      skill_id: 'skill_wind_sword',
      max_level: 60,
      condition: { type: 'stat', key: 'exp', op: '>=', value: 100 },
    };
    const condBlocked = evaluateTeachableSkill(base, condEntry, reg);
    expect(condBlocked.canLearn).toBe(false);
    expect(condBlocked.blockedBy).toBe('condition');
    const condLiveUnlocked = evaluateTeachableSkill(base, condEntry, reg, { exp: 100 });
    expect(condLiveUnlocked.canLearn).toBe(true);
    expect(condLiveUnlocked.blockedBy).toBeNull();

    // 2) max_level gate
    const maxedState = cloneState(base);
    maxedState.player.skills['skill_basic_sword'] = { level: 80, progress: 0 };
    const maxedEv = evaluateTeachableSkill(maxedState, { skill_id: 'skill_basic_sword', max_level: 80 }, reg);
    expect(maxedEv.canLearn).toBe(false);
    expect(maxedEv.blockedBy).toBe('max_level');
    expect(maxedEv.nextLevel).toBe(80);
    expect(maxedEv.expReq).toBe(0);

    // 3) max_learned_skills gate
    const capState = cloneState(base);
    capState.player.skills['skill_basic_sword'] = { level: 1, progress: 0 };
    capState.player.skills['skill_basic_dodge'] = { level: 1, progress: 0 };
    const newSkillBlocked = evaluateTeachableSkill(
      capState,
      { skill_id: 'skill_basic_parry', max_level: 80 },
      reg,
    );
    expect(newSkillBlocked.canLearn).toBe(false);
    expect(newSkillBlocked.blockedBy).toBe('max_learned_skills');
    expect(step(capState, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_basic_parry' }, reg).accepted).toBe(false);
    // Already learned skill still allowed
    expect(evaluateTeachableSkill(capState, { skill_id: 'skill_basic_sword', max_level: 80 }, reg).canLearn).toBe(true);

    // 4) Exp gate (exact floor(lv^3 / 10)) + liveOverrides unlock on exact threshold
    const expState = cloneState(base);
    expState.player.exp = 50;
    expState.player.potential = 30;
    expState.player.skills['skill_basic_sword'] = { level: 8, progress: 0 }; // floor(8^3 / 10) = 51
    expect(computeExpGateForSkillLevel(8)).toBe(51);

    const beforeSnap = JSON.stringify(expState);
    const expBlockedSheet = selectNpcTextSheet(expState, 'npc_mentor', reg);
    const swordBefore = expBlockedSheet?.teachableSkills.find((s) => s.skillId === 'skill_basic_sword');
    expect(swordBefore?.canLearn).toBe(false);
    expect(swordBefore?.blockedBy).toBe('exp');
    expect(swordBefore?.expReq).toBe(51);
    expect(swordBefore?.nextLevel).toBe(9);
    expect(swordBefore?.disabledReason).toContain('实战经验需 ≥ 51');
    expect(expBlockedSheet?.effectiveExp).toBe(50);
    expect(expBlockedSheet?.blockedByExpMinReq).toBe(51);
    expect(step(expState, { type: 'LEARN_SKILL', npcId: 'npc_mentor', skillId: 'skill_basic_sword' }, reg).accepted).toBe(false);

    // Live idle tick brings exp from 50 -> 51: canLearn flips to true immediately without mutating state
    const expUnlockedSheet = selectNpcTextSheet(expState, 'npc_mentor', reg, { exp: 51, potential: 31 });
    const swordLive = expUnlockedSheet?.teachableSkills.find((s) => s.skillId === 'skill_basic_sword');
    expect(swordLive?.canLearn).toBe(true);
    expect(swordLive?.blockedBy).toBeNull();
    expect(swordLive?.disabledReason).toBeUndefined();
    expect(expUnlockedSheet?.effectiveExp).toBe(51);
    expect(expUnlockedSheet?.effectivePotential).toBe(31);
    expect(expUnlockedSheet?.blockedByExpMinReq).toBeNull();
    expect(JSON.stringify(expState)).toBe(beforeSnap);

    // 5) Potential gate unlocked via liveOverrides.potential
    const zeroPotState = cloneState(base);
    zeroPotState.player.potential = 0;
    const potBlocked = selectNpcTextSheet(zeroPotState, 'npc_mentor', reg);
    expect(potBlocked?.teachableSkills.find((s) => s.skillId === 'skill_basic_sword')?.blockedBy).toBe('potential');
    const potLive = selectNpcTextSheet(zeroPotState, 'npc_mentor', reg, { potential: 1 });
    expect(potLive?.teachableSkills.find((s) => s.skillId === 'skill_basic_sword')?.canLearn).toBe(true);

    // 6) Gold tuition gate for knowledge skill (exempt from exp gate)
    const brokeState = cloneState(base);
    brokeState.player.gold = 0;
    brokeState.player.exp = 0;
    const litEv = evaluateTeachableSkill(brokeState, { skill_id: 'skill_literacy', max_level: 60 }, reg);
    expect(litEv.expReq).toBe(0);
    expect(litEv.tuitionGoldCost).toBe(10);
    expect(litEv.canLearn).toBe(false);
    expect(litEv.blockedBy).toBe('gold');
  });
});

describe('v1.0.2 Wave 1: selectNextStepHint exp-wall truth & Zhou +50 starter exp onboarding', () => {
  it('never emits false learn hints when all present teacher skills are exp-blocked; guides to Zhou Qingfeng dialogue or nearby exp sources; responds to liveOverrides', () => {
    const reg = loadWorldRegistry();
    const wu = reg.getNpc('npc_wu_instructor')!;
    let st = createNewGame(
      { name: '问剑', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10205 },
      reg,
    );
    st = step(st, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
    st.player.potential = 45;
    st.player.exp = 10;

    // Set all of Zhou's teachable skills to lv 5 (expReq = floor(125/10) = 12 > 10)
    for (const ts of wu.teachable_skills) {
      st.player.skills[ts.skill_id] = { level: 5, progress: 0 };
    }
    st.flags['flag_got_wuguan_starter'] = true;

    // Case 1: basic_sword >= 5 and flag_qingfeng_essence_taught is unset -> guides directly to Zhou's Qingfeng Sword dialogue (+50 exp)!
    const qingfengHint = selectNextStepHint(st, reg);
    expect(qingfengHint).not.toBeNull();
    expect(qingfengHint).not.toContain('可学武升级');
    expect(qingfengHint).toContain('基本剑法');
    expect(qingfengHint).toContain('5 级');
    expect(qingfengHint).toContain('周教头');
    expect(qingfengHint).toContain('清风剑法');

    // Case 2: Both starter gear & Qingfeng essence already claimed -> guides accurately to Wang Apo / North Road / auto-growth!
    const afterClaimed = cloneState(st);
    afterClaimed.flags['flag_qingfeng_essence_taught'] = true;
    const expWallHint = selectNextStepHint(afterClaimed, reg);
    expect(expWallHint).not.toBeNull();
    expect(expWallHint).not.toContain('可学武升级');
    expect(expWallHint).toContain('实战经验不足');
    expect(expWallHint).toContain('当前 10');
    expect(expWallHint).toContain('下级需 12');
    expect(expWallHint).toContain('安平小院');
    expect(expWallHint).toContain('王阿婆');
    expect(expWallHint).toContain('北郊林道');
    expect(expWallHint).toContain('自动增长');

    // Case 3: liveOverrides crosses exp threshold (10 -> 12) -> immediately restores real learnable hint!
    const liveHint = selectNextStepHint(afterClaimed, reg, { exp: 12, potential: 48 });
    expect(liveHint).toBe('提示：现有 48 潜能，点「周教头」可学武升级');

    // Case 4: Starter gear unclaimed & basic_sword < 5 (e.g. lv 3, expReq = 2, exp = 0) -> guides to starter gear dialogue (+50 exp)!
    const unclaimedStarter = cloneState(st);
    delete unclaimedStarter.flags['flag_got_wuguan_starter'];
    unclaimedStarter.player.exp = 0;
    for (const ts of wu.teachable_skills) {
      unclaimedStarter.player.skills[ts.skill_id] = { level: 3, progress: 0 };
    }
    const starterDlgHint = selectNextStepHint(unclaimedStarter, reg);
    expect(starterDlgHint).not.toContain('可学武升级');
    expect(starterDlgHint).toContain('周教头');
    expect(starterDlgHint).toContain('领受武馆木牌与练手青钢剑');

    // Case 5: Teacher with only gold-blocked literacy (顾先生, gold = 0) never emits false learn or false exp hint
    const brokeAcademy = step(afterClaimed, { type: 'TELEPORT', targetNodeId: 'anping_academy' }, reg).nextState;
    brokeAcademy.player.gold = 0;
    brokeAcademy.rumors = [];
    const academyHint = selectNextStepHint(brokeAcademy, reg);
    expect(academyHint ?? '').not.toContain('可学武升级');
    expect(academyHint ?? '').not.toContain('实战经验不足');

    // Case 6: Teacher whose skills are all maxed never emits false learn or false exp hint
    const maxedWuguan = cloneState(afterClaimed);
    for (const ts of wu.teachable_skills) {
      maxedWuguan.player.skills[ts.skill_id] = { level: ts.max_level, progress: 0 };
    }
    maxedWuguan.rumors = [];
    const maxedHint = selectNextStepHint(maxedWuguan, reg);
    expect(maxedHint ?? '').not.toContain('可学武升级');
    expect(maxedHint ?? '').not.toContain('实战经验不足');
    // Once force is equipped & full (with synced fullHp) and player has joined a sect, hint cleanly returns null
    maxedWuguan.player.equippedSkills.force = 'skill_guiyuan_force';
    maxedWuguan.player.maxfp = 9999;
    maxedWuguan.player.fp = 9999;
    maxedWuguan.player.fullHp = 99999;
    maxedWuguan.player.maxhp = 99999;
    maxedWuguan.player.hp = 99999;
    maxedWuguan.player.sectId = 'sect_lingxue';
    expect(selectNextStepHint(maxedWuguan, reg)).toBeNull();
  });

  it('grants +50 starter exp idempotently on Zhou claim_starter_gear with plain rule note and keeps anping_demo unpolluted', () => {
    const worldReg = loadWorldRegistry();
    let st = createNewGame(
      { name: '初出茅庐', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10206 },
      worldReg,
    );
    expect(st.player.exp).toBe(0);

    st = step(st, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, worldReg).nextState;
    st = advanceDialogueToChoices(
      step(st, { type: 'TALK_NPC', npcId: 'npc_wu_instructor' }, worldReg).nextState,
      worldReg,
    );

    const claimRes = step(st, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_starter_gear' }, worldReg);
    expect(claimRes.accepted).toBe(true);
    expect(claimRes.nextState.player.exp).toBe(50);
    expect(claimRes.nextState.flags['flag_got_wuguan_starter']).toBe(true);
    expect(claimRes.nextState.inventory.some((i) => i.itemId === 'item_long_sword')).toBe(true);
    expect(claimRes.nextState.keyCollectibles).toContain('key_wuguan_badge');

    // Verify plain onboarding rule note in starter_granted lines
    const afterAdvance = advanceDialogueToChoices(claimRes.nextState, worldReg);
    const frame = selectDialogueTextFrame(afterAdvance, worldReg);
    const joinedLines = (frame?.visibleLines ?? []).join('\n');
    expect(joinedLines).toContain('实战经验');
    expect(joinedLines).toContain('潜能');
    expect(joinedLines).toContain('王阿婆');

    // Verify idempotency: returning to start hides claim_starter_gear and direct re-claim is rejected
    const backStart = advanceDialogueToChoices(
      step(afterAdvance, { type: 'CHOOSE_DIALOGUE', choiceId: 'back_to_start' }, worldReg).nextState,
      worldReg,
    );
    expect(
      selectDialogueTextFrame(backStart, worldReg)?.choices.some((c) => c.choiceId === 'claim_starter_gear'),
    ).toBe(false);
    const reclaim = step(backStart, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_starter_gear' }, worldReg);
    expect(reclaim.accepted).toBe(false);
    expect(reclaim.nextState.player.exp).toBe(50);

    // With +50 starter exp, original floor(lv^3/10) formula lets novice learn basic_sword smoothly past lv 5 up to lv 8
    const outDlg = step(backStart, { type: 'END_DIALOGUE' }, worldReg).nextState;
    outDlg.player.potential = 500;
    let cur = outDlg;
    for (let i = 0; i < 400; i += 1) {
      const lv = cur.player.skills['basic_sword']?.level ?? 0;
      if (lv >= 8) break;
      const r = step(cur, { type: 'LEARN_SKILL', npcId: 'npc_wu_instructor', skillId: 'basic_sword' }, worldReg);
      if (!r.accepted) break;
      cur = r.nextState;
    }
    expect(cur.player.skills['basic_sword']?.level).toBe(8);
    // Lv 8 -> 9 still enforces original floor(8^3 / 10) = 51 exp gate!
    const blockedAt8 = step(
      cur,
      { type: 'LEARN_SKILL', npcId: 'npc_wu_instructor', skillId: 'basic_sword' },
      worldReg,
    );
    expect(blockedAt8.accepted).toBe(false);
    expect(blockedAt8.rejectReason).toContain('51');

    // Verify anping_demo bundle remains 100% unpolluted (zero +50 exp injected into anping_demo)
    const demoReg = loadAnpingDemoRegistry();
    let demo = createNewGame(
      { name: '演示少侠', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10207 },
      demoReg,
    );
    demo = advanceDialogueToChoices(
      step(demo, { type: 'TALK_NPC', npcId: 'npc_wu_instructor' }, demoReg).nextState,
      demoReg,
    );
    const demoClaim = step(demo, { type: 'CHOOSE_DIALOGUE', choiceId: 'claim_starter_gear' }, demoReg);
    expect(demoClaim.accepted).toBe(true);
    expect(demoClaim.nextState.player.exp).toBe(0);
  });

  it('closes Wave 1 CR regressions ([V102-W1-D1-01], [V102-W1-D2-01], [V102-W1-D2-02]): never mislabels one-shot rewards/grandmasters as chores, unfolds all+cooldown_ready chores, and restricts 除恶 to killable evil non-bosses', () => {
    const reg = loadWorldRegistry();
    const wu = reg.getNpc('npc_wu_instructor')!;

    // 1) [V102-W1-D1-01] Anping Wuguan: Wang Apo on 120s cooldown + ruffian defeated (Chen Butou bounty ready)
    // MUST NOT suggest "找陈捕头做杂活"; guides to ready repeatable chore (老沈打工) and falls back to 王阿婆义工 if 老沈 also cooling!
    let wuguanSt = createNewGame(
      { name: '试锋', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10208 },
      reg,
    );
    wuguanSt = step(wuguanSt, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
    wuguanSt.player.potential = 45;
    wuguanSt.player.exp = 10;
    for (const ts of wu.teachable_skills) {
      wuguanSt.player.skills[ts.skill_id] = { level: 5, progress: 0 };
    }
    wuguanSt.flags['flag_got_wuguan_starter'] = true;
    wuguanSt.flags['flag_qingfeng_essence_taught'] = true;
    wuguanSt.cooldowns = { cd_anping_chores: wuguanSt.virtualTimeSec + 120 };
    wuguanSt.npcOverrides['npc_evil_ruffian'] = { defeatedCount: 1 };

    const anpingHint = selectNextStepHint(wuguanSt, reg);
    expect(anpingHint).not.toBeNull();
    expect(anpingHint).not.toContain('陈捕头');
    expect(anpingHint).not.toContain('做杂活');
    expect(anpingHint).toContain('南郊清塘');
    expect(anpingHint).toContain('钓叟老沈');
    expect(anpingHint).toContain('打工');

    const bothCooldownSt = cloneState(wuguanSt);
    bothCooldownSt.cooldowns = {
      cd_anping_chores: bothCooldownSt.virtualTimeSec + 120,
      cd_anping_carry_stone: bothCooldownSt.virtualTimeSec + 120,
    };
    const bothCooldownHint = selectNextStepHint(bothCooldownSt, reg);
    expect(bothCooldownHint).not.toBeNull();
    expect(bothCooldownHint).not.toContain('陈捕头');
    expect(bothCooldownHint).not.toContain('做杂活');
    expect(bothCooldownHint).toContain('安平小院');
    expect(bothCooldownHint).toContain('王阿婆');
    expect(bothCooldownHint).toContain('做义工');

    // 2) [V102-W1-D2-01] Compound all:[skill_literacy>=5, cooldown_ready] for 顾先生 copy_books_job:
    // When skill_literacy >= 5 and Wang Apo is on cooldown while Gu Xiansheng is ready -> picks Gu Xiansheng!
    const litReadySt = cloneState(wuguanSt);
    litReadySt.player.skills['skill_literacy'] = { level: 5, progress: 0 };
    const litReadyHint = selectNextStepHint(litReadySt, reg);
    expect(litReadyHint).toContain('安平书院');
    expect(litReadyHint).toContain('顾先生');
    expect(litReadyHint).toContain('代抄书卷');

    // When standing 1 hop from a node whose ONLY repeatable chore uses all:[skill, cooldown_ready]:
    // recognized during cooldown iff skill condition is met, and blocked when skill condition is unmet!
    const allCondReg = createConfiguredRegistry((b) => {
      const east = b.nodes.find((n) => n.id === 'node_east')!;
      const north = b.nodes.find((n) => n.id === 'node_north')!;
      east.npcs = ['npc_neutral_guard'];
      north.npcs = [];
      const guard = b.npcs.find((n) => n.id === 'npc_neutral_guard')!;
      guard.dialogue_root = 'dlg_copy_chore';
      b.dialogues.push({
        id: 'dlg_copy_chore',
        speaker: 'npc_neutral_guard',
        entry_node: 'start',
        nodes: {
          start: {
            lines: [{ text: '铺里正缺人抄账。' }],
            choices: [
              {
                id: 'copy_ledger',
                label: '帮小二代抄账册（日常打工）',
                enable_condition: {
                  all: [
                    { type: 'skill', skill_id: 'skill_literacy', op: '>=', value: 5 },
                    { type: 'cooldown_ready', key: 'cd_copy_ledger' },
                  ],
                },
                end: true,
                effects: [
                  { type: 'mark_cooldown', key: 'cd_copy_ledger', duration_sec: 120 },
                  { type: 'add_stat', key: 'exp', delta: 25 },
                ],
              },
            ],
          },
        },
      });
    });
    const allCondState = createNewGame(
      { name: '书生', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10209 },
      allCondReg,
    );
    allCondState.player.potential = 40;
    allCondState.player.exp = 0;
    allCondState.player.gold = 0; // block literacy tuition so all mentor skills are non-learnable
    for (const ts of allCondReg.getNpc('npc_mentor')!.teachable_skills) {
      if (ts.skill_id !== 'skill_literacy') {
        allCondState.player.skills[ts.skill_id] = { level: 3, progress: 0 };
      }
    }
    allCondState.cooldowns = { cd_copy_ledger: allCondState.virtualTimeSec + 120 };
    // Unmet skill_literacy < 5 -> NOT suggested
    expect(selectNextStepHint(allCondState, allCondReg)).not.toContain('店小二');
    // Met skill_literacy >= 5 while on cooldown -> recursive all+cooldown_ready STILL recognizes chore!
    const allCondMet = cloneState(allCondState);
    allCondMet.player.skills['skill_literacy'] = { level: 5, progress: 0 };
    const allCondHint = selectNextStepHint(allCondMet, allCondReg);
    expect(allCondHint).toContain('悦来客舍');
    expect(allCondHint).toContain('店小二');
    expect(allCondHint).toContain('打工');

    // 3) [V102-W1-D1-01] + [V102-W1-D2-02] Sect halls: hanmei_garden (holding jade slip) & yuntai_courtyard (defeated Xuanwei)
    // MUST NEVER suggest "找白沉霜做杂活", "找玄微真人做杂活", or "雪崖剑碑除恶"!
    let hanmeiSt = createNewGame(
      { name: '凌雪客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10210 },
      reg,
    );
    hanmeiSt = step(hanmeiSt, { type: 'TELEPORT', targetNodeId: 'hanmei_garden' }, reg).nextState;
    hanmeiSt.player.sectId = 'sect_lingxue';
    hanmeiSt.player.potential = 50;
    hanmeiSt.player.exp = 10;
    hanmeiSt.keyCollectibles.push('key_p2_hanmei_jade_slip');
    for (const npcId of reg.getNode('hanmei_garden')!.npcs) {
      for (const ts of reg.getNpc(npcId)!.teachable_skills) {
        hanmeiSt.player.skills[ts.skill_id] = { level: 5, progress: 0 };
      }
    }
    // Remove nearby evil bandit so neutral snow leopard at hanmei_cliff would be the only nearby hostile
    hanmeiSt.npcOverrides['npc_p2_lingxue_bandit'] = { killed: true };
    const hanmeiHint = selectNextStepHint(hanmeiSt, reg);
    expect(hanmeiHint).not.toBeNull();
    expect(hanmeiHint).not.toContain('白沉霜');
    expect(hanmeiHint).not.toContain('做杂活');
    expect(hanmeiHint).not.toContain('雪崖剑碑除恶');

    let yuntaiSt = createNewGame(
      { name: '玄真客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10211 },
      reg,
    );
    yuntaiSt = step(yuntaiSt, { type: 'TELEPORT', targetNodeId: 'yuntai_courtyard' }, reg).nextState;
    yuntaiSt.player.sectId = 'sect_xuanzhen';
    yuntaiSt.player.potential = 50;
    yuntaiSt.player.exp = 10;
    yuntaiSt.npcOverrides['npc_p2_yuntai_xuanwei'] = { defeatedCount: 1 };
    for (const npcId of reg.getNode('yuntai_courtyard')!.npcs) {
      for (const ts of reg.getNpc(npcId)!.teachable_skills) {
        yuntaiSt.player.skills[ts.skill_id] = { level: 5, progress: 0 };
      }
    }
    const yuntaiHint = selectNextStepHint(yuntaiSt, reg);
    expect(yuntaiHint).not.toBeNull();
    expect(yuntaiHint).not.toContain('玄微真人');
    expect(yuntaiHint).not.toContain('做杂活');

    // 4) [V102-W1-D2-02] Hostile filter excludes is_boss, killable===false, and non-evil NPCs
    const variants: Array<{
      label: string;
      mutate: (npc: ContentBundle['npcs'][number]) => void;
      expectSuggested: boolean;
    }> = [
      { label: 'evil normal', mutate: () => {}, expectSuggested: true },
      { label: 'is_boss=true', mutate: (n) => { n.is_boss = true; }, expectSuggested: false },
      { label: 'killable=false', mutate: (n) => { n.killable = false; }, expectSuggested: false },
      { label: 'alignment=neutral', mutate: (n) => { n.alignment = 'neutral'; }, expectSuggested: false },
      { label: 'alignment=righteous', mutate: (n) => { n.alignment = 'righteous'; }, expectSuggested: false },
    ];
    for (const v of variants) {
      const vReg = createConfiguredRegistry((b) => {
        const bandit = b.npcs.find((n) => n.id === 'npc_bandit')!;
        v.mutate(bandit);
      });
      const vSt = createNewGame(
        { name: v.label, gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10212 },
        vReg,
      );
      vSt.player.potential = 40;
      vSt.player.exp = 0;
      vSt.player.gold = 0;
      for (const ts of vReg.getNpc('npc_mentor')!.teachable_skills) {
        if (ts.skill_id !== 'skill_literacy') {
          vSt.player.skills[ts.skill_id] = { level: 3, progress: 0 };
        }
      }
      const h = selectNextStepHint(vSt, vReg);
      if (v.expectSuggested) {
        expect(h).toContain('北山荒径除恶');
      } else {
        expect(h ?? '').not.toContain('北山荒径除恶');
      }
    }
  });
});
