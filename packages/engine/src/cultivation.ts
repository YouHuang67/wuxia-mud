import type { ContentRegistry, SkillDef } from '@wuxia/content-schema';
import { advanceVirtualTime, formatIdleDurationZh } from './clock.js';
import { evaluateCondition, findLivingStaticRoomNpc, formatUnmetReason, getLivingStaticNodeNpcs } from './conditions.js';
import { checkRestSpotState, executeRestAtSpotInPlace, hasInventoryItem } from './effects.js';
import { resolvePlayerItemDef, wcExt, wcMsg } from './forge.js';
import {
  computeExpGateForSkillLevel,
  computeInhaleOutcome,
  computeSkillUpgradeThreshold,
} from './formulas.js';
import { nextIntInPlace } from './prng.js';
import type { BatchStopReason, GameEvent, MeditateFpMode, TextBlock } from './protocol-types.js';
import type { GameState } from './state-types.js';
import {
  WEAPON_TYPE_LABELS_ZH,
  createNoticeBlock,
  pushRecentLog,
  rejectOutcome,
} from './state-utils.js';
import {
  applyFullHpGrowth,
  autoEquipNewSkillIfSlotEmpty,
  derivePlayerStats,
  hasCrossSectCatchup,
  isActiveSectForce,
  isUnaffiliatedSect,
  syncPlayerDerivedCaps,
} from './stats.js';

export { applyFullHpGrowth };

export const MAX_STUDY_TICKS = 1_500_000;
export const MAX_RECOVER_STEPS = 240;
export const BATCH_CAP_NOTICE = '已达单次操作上限，可再点继续';

export interface CultivationTickOptions {
  silentLog?: boolean;
  mode?: MeditateFpMode;
}

export interface CultivationTickOutcome {
  accepted: boolean;
  rejectReason?: string;
  breakthrough: boolean;
  summary: string;
  events: GameEvent[];
  textBlocks: TextBlock[];
}

export type SkillHotLoopResult = [
  executedSteps: number,
  anyBreakthrough: boolean,
  stoppedByCap: boolean,
  stopReason: string | undefined,
  policyStop: { stop: BatchStopReason; notice: string } | null,
  lastSingleSummary: string,
  joinedFreeSectNote: string,
];

const F_NEW = 1;
const F_PRAC = 2;
const F_AUTO = 4;
const F_POT = 8;
const F_MARK = 16;
const F_CATCHUP = 32;

function mkPrep(
  state: GameState,
  skillId: string,
  learned: { level: number; progress: number; tuitionPaidLevel?: number },
  skillDef: SkillDef,
  flags: number,
  goldCost: number,
  reg: ContentRegistry,
  formatSingle: (breakthrough: boolean, joinedNote: string) => string,
  joinFreeSectId?: string,
): LevelStepPrep {
  const derived = derivePlayerStats(state.player, reg);
  return [
    skillId,
    learned,
    flags | (hasCrossSectCatchup(state.player, skillDef, learned.level, reg) ? F_CATCHUP : 0),
    goldCost,
    derived.int,
    derived.luck,
    formatSingle,
    joinFreeSectId,
  ];
}

type LevelStepPrep =
  | string
  | [
      skillId: string,
      learned: { level: number; progress: number; tuitionPaidLevel?: number },
      flags: number,
      goldCost: number,
      intStat: number,
      luckStat: number,
      formatSingle: (breakthrough: boolean, joinedNote: string) => string,
      joinFreeSectId?: string,
    ];

function rejectCult(rejectReason: string): CultivationTickOutcome {
  return { ...rejectOutcome(rejectReason), breakthrough: false, summary: '' };
}

function fmtSkillProg(learned: { level: number; progress: number }): string {
  return `（${learned.level} 级，进度 ${learned.progress}/${computeSkillUpgradeThreshold(learned.level)}）`;
}

function runSkillHotLoopInPlace(
  state: GameState,
  maxSteps: number,
  stopOnBreakthrough: boolean,
  prepareLevel: () => LevelStepPrep,
  reg: ContentRegistry,
  checkStop?: () => { stop: BatchStopReason; notice: string } | null,
): SkillHotLoopResult {
  let exec = 0, anyBt = false, stopReason: string | undefined, pStop: { stop: BatchStopReason; notice: string } | null = null;
  let lastSum = '', joinNote = '';
  const levelSec = reg.balance.clock.cultivation_level_sec, p = state.player;
  while (exec < maxSteps) {
    if (checkStop) { const pre = checkStop(); if (pre) { pStop = pre; break; } }
    const prep = prepareLevel();
    if (typeof prep === 'string') { stopReason = prep; break; }
    const [sid, l, fl, gCost, intS, lucS, fmtSingle, joinSect] = prep;
    const costPot = (fl & F_POT) !== 0, markT = (fl & F_MARK) !== 0, perG = markT ? 0 : gCost;
    let budget = maxSteps - exec;
    if (costPot) budget = Math.min(budget, p.potential);
    if (perG > 0) budget = Math.min(budget, Math.floor(p.gold / perG));
    if (budget < 1) break;
    if (fl & F_NEW) p.skills[sid] = l;
    if (markT) { if (gCost > 0) p.gold -= gCost; l.tuitionPaidLevel = l.level; }
    let lvJoin = '';
    if (joinSect) {
      p.sectId = joinSect;
      lvJoin = wcExt(reg, 194, '拜入【{0}】', reg.getSectMeta(joinSect)?.name ?? joinSect);
      if (!joinNote) joinNote = lvJoin;
    }
    const oldLv = l.level, oldP = l.progress, th = computeSkillUpgradeThreshold(oldLv);
    const rng: [number, number, number, number] = [state.rngState[0], state.rngState[1], state.rngState[2], state.rngState[3]];
    let prog = oldP, steps = 0;
    const intB = Math.max(1, intS), isPrac = (fl & F_PRAC) !== 0, catchup = (fl & F_CATCHUP) !== 0;
    const iBase = Math.floor(intS / 3) + 1, iHalf = Math.floor(intS / 2), lB = Math.max(1, Math.floor(lucS / 5) + 1);
    do {
      const rInt = nextIntInPlace(rng, intB);
      const base = Math.max(1, isPrac ? iBase + Math.floor(rInt / 2) : Math.floor((iHalf + rInt) / 2) + nextIntInPlace(rng, lB));
      prog += catchup ? Math.floor((base * 135) / 100) : base;
      steps += 1;
    } while (steps < budget && prog < th);
    state.rngState = rng;
    if (costPot) p.potential -= steps;
    if (perG > 0) p.gold -= steps * perG;
    const dSec = computeSkillProgressTimeSec(oldP, prog - oldP, oldLv, levelSec);
    let bt = false;
    if (prog >= th) {
      const oldFull = derivePlayerStats(p, reg).fullHp;
      l.progress = prog - th;
      l.level = oldLv + 1;
      bt = anyBt = true;
      if ((fl & F_AUTO) && !oldLv && l.level >= 1) autoEquipNewSkillIfSlotEmpty(state, sid, reg);
      applyFullHpGrowth(state, oldFull, reg);
      syncPlayerDerivedCaps(state, reg);
    } else l.progress = prog;
    accumulateCultivationTime(state, dSec, reg);
    exec += steps;
    if (exec === 1) lastSum = fmtSingle(bt, lvJoin);
    if (bt && stopOnBreakthrough) break;
    if (checkStop && exec < maxSteps) { const post = checkStop(); if (post) { pStop = post; break; } }
  }
  return [exec, anyBt, !stopReason && !pStop && exec >= maxSteps && !(anyBt && stopOnBreakthrough), stopReason, pStop, lastSum, joinNote];
}

function runSingleSkillTick(
  state: GameState,
  kind: 'learn' | 'practice' | 'study_pot',
  prepareLevel: () => LevelStepPrep,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
  emphasizeOnJoin = false,
): CultivationTickOutcome {
  const [executed, bt, , stopReason, , lastSummary, joinedNote] = runSkillHotLoopInPlace(
    state,
    1,
    false,
    prepareLevel,
    reg,
  );
  if (executed === 0) return rejectCult(stopReason ?? wcExt(reg, 195, '无法修炼'));
  return okCult(
    state,
    kind,
    lastSummary,
    bt,
    options?.silentLog,
    emphasizeOnJoin ? bt || Boolean(joinedNote) : undefined,
  );
}

function getLiteracyTuitionCost(currentLevel: number, reg: ContentRegistry): number {
  const tiers = reg.balance.economy.literacy_tuition_tiers;
  for (const tier of tiers) {
    if (currentLevel < tier.max_level) {
      return tier.gold_cost;
    }
  }
  return tiers[tiers.length - 1]?.gold_cost ?? 0;
}

/**
 * Single-source-of-truth tuition calculator for literacy skills (supports both per_tick & per_level):
 * - In per_level mode, charges once per level including initial level 0 (tuitionPaidLevel === undefined).
 */
export function computeLearnTuitionCost(
  state: GameState,
  skillDef: SkillDef,
  reg: ContentRegistry,
): { goldCost: number; shouldMarkTuitionLevel: boolean } {
  if (skillDef.tuition_profile !== 'literacy') {
    return { goldCost: 0, shouldMarkTuitionLevel: false };
  }
  const learned = state.player.skills[skillDef.id];
  const currentLevel = learned?.level ?? 0;
  const tuitionMode = reg.balance.economy.tuition_mode ?? 'per_tick';
  const needsCharge =
    tuitionMode === 'per_level'
      ? learned?.tuitionPaidLevel === undefined || currentLevel > learned.tuitionPaidLevel
      : true;
  if (!needsCharge) {
    return { goldCost: 0, shouldMarkTuitionLevel: false };
  }
  return {
    goldCost: getLiteracyTuitionCost(currentLevel, reg),
    shouldMarkTuitionLevel: tuitionMode === 'per_level',
  };
}

/**
 * Telescoping fractional virtual-clock accumulator for cultivation ticks (D-R2-01):
 * Eliminates single-step 15s floor inflation and level-up double counting so that
 * 1 full skill level = exactly cultivation_level_sec (180s), and +10 maxfp = exactly 300s.
 */
export function accumulateCultivationTime(
  state: GameState,
  exactDeltaSec: number,
  reg: ContentRegistry,
): void {
  if (exactDeltaSec <= 0) return;
  state.cultivationTimeFracSec += exactDeltaSec;
  const wholeSec = Math.floor(state.cultivationTimeFracSec);
  if (wholeSec > 0) {
    state.cultivationTimeFracSec -= wholeSec;
    advanceVirtualTime(
      state,
      wholeSec,
      {
        consumeSurvival: true,
        advanceAge: true,
        isCultivation: true,
      },
      reg,
    );
  }
}

function computeSkillProgressTimeSec(
  oldProgress: number,
  gain: number,
  oldLevel: number,
  levelSec: number,
): number {
  const threshold = computeSkillUpgradeThreshold(oldLevel);
  const remaining = Math.max(0, threshold - oldProgress);
  if (gain < remaining) {
    return (levelSec * gain) / Math.max(1, threshold);
  }
  const partCur = (levelSec * remaining) / Math.max(1, threshold);
  const overflow = gain - remaining;
  const nextThreshold = computeSkillUpgradeThreshold(oldLevel + 1);
  const partNext = overflow > 0 ? (levelSec * Math.min(overflow, nextThreshold)) / Math.max(1, nextThreshold) : 0;
  return partCur + partNext;
}

function okCult(
  state: GameState,
  kind: 'learn' | 'practice' | 'study_pot' | 'meditate_fp',
  summary: string,
  breakthrough: boolean,
  silentLog?: boolean,
  emphasis?: boolean,
): CultivationTickOutcome {
  if (!silentLog) pushRecentLog(state, summary);
  return {
    accepted: true,
    breakthrough,
    summary,
    events: [{ type: 'CULTIVATION_PROGRESS', kind, summary, breakthrough }],
    textBlocks: [createNoticeBlock(state, summary, (emphasis ?? breakthrough) ? 'emphasis' : 'plain')],
  };
}

function okHeal(
  state: GameState,
  breakthrough: boolean,
  summary: string,
  events: GameEvent[],
  log = true,
): CultivationTickOutcome {
  if (log) pushRecentLog(state, summary);
  return {
    accepted: true,
    breakthrough,
    summary,
    events,
    textBlocks: [createNoticeBlock(state, summary, 'heal')],
  };
}

function applyHealInjuryTick(
  state: GameState,
  fpKfLv: number,
  fullHp: number,
  fpCost: number,
  reg: ContentRegistry,
): number {
  state.player.fp = Math.max(0, state.player.fp - fpCost);
  const recover = 10 + Math.floor(fpKfLv / 5);
  const before = state.player.maxhp;
  state.player.maxhp = Math.min(fullHp, state.player.maxhp + recover);
  state.player.hp = Math.min(state.player.maxhp, state.player.hp + recover);
  syncPlayerDerivedCaps(state, reg);
  return state.player.maxhp - before;
}

export function evalPracticeHardGate(
  state: GameState,
  skillDef: SkillDef,
  lv: number,
  reg: ContentRegistry,
  effExp = state.player.exp,
): string | undefined {
  if (lv >= reg.balance.character.max_skill_level) return '已满级';
  if (skillDef.practice_constraints.allow_practice && !skillDef.is_basic && skillDef.required_basic) {
    const basicLv = state.player.skills[skillDef.required_basic]?.level ?? 0;
    if (lv >= basicLv) {
      const basicName = reg.getSkill(skillDef.required_basic)?.name ?? skillDef.required_basic;
      return wcExt(reg, 196, '已达上限', basicName, basicLv);
    }
  }
  if (skillDef.slot_category !== 'knowledge') {
    const expRequired = computeExpGateForSkillLevel(lv);
    if (effExp < expRequired) return wcExt(reg, 197, '经验不足', expRequired, effExp);
  }
  return undefined;
}

function checkPracticeGates(
  state: GameState,
  skillDef: SkillDef,
  learned: { level: number },
  reg: ContentRegistry,
): string | null {
  if (!skillDef.practice_constraints.allow_practice || skillDef.is_basic) {
    return wcExt(reg, 198, '需找师父学', skillDef.name);
  }
  const maxLv = reg.balance.character.max_skill_level;
  if (learned.level >= maxLv) return `【${skillDef.name}】已满级（${maxLv} 级）。`;
  const gate = evalPracticeHardGate(state, skillDef, learned.level, reg);
  return gate ? `${gate}。` : null;
}

function checkAcquireSkillGates(
  state: GameState,
  skillDef: SkillDef,
  learned: { level: number; progress: number } | undefined,
  maxLevel: number,
  maxMsg: string,
  verb: string,
  reg: ContentRegistry,
): string | null {
  const ch = reg.balance.character;
  if (!learned && Object.keys(state.player.skills).length >= ch.max_learned_skills) {
    return wcExt(reg, 14, '已达上限', ch.max_learned_skills, verb);
  }
  const lv = learned?.level ?? 0;
  if (lv >= maxLevel || lv >= ch.max_skill_level) {
    return maxMsg;
  }
  if (skillDef.slot_category !== 'knowledge') {
    const expRequired = computeExpGateForSkillLevel(lv);
    if (state.player.exp < expRequired) {
      return wcExt(reg, 15, '经验不足', skillDef.name, expRequired, state.player.exp);
    }
  }
  return null;
}

function prepareLearnLevel(
  state: GameState,
  npcId: string,
  skillId: string,
  reg: ContentRegistry,
): LevelStepPrep {
  if (state.activeCombat) return wcExt(reg, 199, '战斗中不可用');
  const npc = findLivingStaticRoomNpc(state, npcId, reg);
  if (!npc) return wcExt(reg, 200, '目标不存在');
  const teachEntry = npc.teachable_skills.find((t) => t.skill_id === skillId);
  const skillDef = reg.getSkill(skillId);
  if (!teachEntry || !skillDef) return wcExt(reg, 201, '不传此技', npc.name);
  if (teachEntry.condition && !evaluateCondition(state, teachEntry.condition, reg)) {
    return formatUnmetReason(state, teachEntry.condition, reg) ?? wcExt(reg, 202, '未满条件');
  }
  if (state.player.potential < 1) return wcExt(reg, 203, '潜能不足');

  const existing = state.player.skills[skillId];
  const gateErr = checkAcquireSkillGates(
    state,
    skillDef,
    existing,
    teachEntry.max_level,
    wcExt(reg, 16, '已达上限', skillDef.name, npc.name, teachEntry.max_level),
    '学',
    reg,
  );
  if (gateErr) return gateErr;

  const tuitionCheck = computeLearnTuitionCost(state, skillDef, reg);
  const tuitionPaid = tuitionCheck.goldCost;
  if (tuitionPaid > 0 && state.player.gold < tuitionPaid) {
    return wcExt(reg, 17, '学费银两不足', tuitionPaid, state.player.gold);
  }

  const learned = existing ?? { level: 0, progress: 0 };
  const tuitionNote = tuitionPaid > 0 ? `，付学费 ${tuitionPaid} 两` : '';
  return mkPrep(
    state,
    skillId,
    learned,
    skillDef,
    (existing ? 0 : F_NEW) | F_AUTO | F_POT | (tuitionCheck.shouldMarkTuitionLevel ? F_MARK : 0),
    tuitionPaid,
    reg,
    (bt) =>
      bt
        ? wcExt(reg, 18, '【{1}】升至{3}级', npc.name, skillDef.name, tuitionNote, learned.level)
        : wcExt(reg, 19, '学【{1}】{3}', npc.name, skillDef.name, tuitionNote, fmtSkillProg(learned)),
  );
}

function preparePracticeLevel(
  state: GameState,
  skillId: string,
  reg: ContentRegistry,
): LevelStepPrep {
  if (state.activeCombat) return wcExt(reg, 204, '战斗中不可用');
  const skillDef = reg.getSkill(skillId);
  const learned = state.player.skills[skillId];
  if (!skillDef || !learned) return wcExt(reg, 205, '未习此武');
  const gateErr = checkPracticeGates(state, skillDef, learned, reg);
  if (gateErr) return gateErr;

  const derived = derivePlayerStats(state.player, reg);
  if (skillDef.practice_constraints.require_no_internal_injury && state.player.maxhp < derived.fullHp) {
    return wcMsg(reg, 8, '身负内伤，请先疗伤');
  }
  if (skillDef.slot_category === 'weapon' && (!derived.hasWeapon || derived.weaponType !== skillDef.weapon_type)) {
    const wLabel = skillDef.weapon_type ? (WEAPON_TYPE_LABELS_ZH[skillDef.weapon_type] ?? '对应') : '对应';
    return wcExt(reg, 20, '条件不足', skillDef.name, wLabel);
  }
  const reqBasicLv = skillDef.required_basic ? (state.player.skills[skillDef.required_basic]?.level ?? 0) : 0;
  const effLv = Math.floor(reqBasicLv / 2) + learned.level;
  const requiredMaxFp = effLv * skillDef.practice_constraints.require_maxfp_ratio;
  if (state.player.maxfp < requiredMaxFp) {
    return wcExt(reg, 21, '内力不足', requiredMaxFp, state.player.maxfp);
  }

  return mkPrep(state, skillId, learned, skillDef, F_PRAC | F_AUTO, 0, reg, (bt) =>
    bt
      ? wcExt(reg, 22, '已升级', skillDef.name, learned.level)
      : wcExt(reg, 206, '演练【{0}】', skillDef.name, fmtSkillProg(learned)),
  );
}

function prepareStudyPotLevel(
  state: GameState,
  skillId: string,
  reg: ContentRegistry,
): LevelStepPrep {
  if (state.activeCombat) return wcExt(reg, 207, '战斗中不可用');
  const skillDef = reg.getSkill(skillId);
  const learned = state.player.skills[skillId];
  if (!skillDef || !learned || learned.level < 1) return wcExt(reg, 208, '未习此武');
  const gateErr = checkPracticeGates(state, skillDef, learned, reg);
  if (gateErr) return gateErr;
  if (state.player.potential < 1) return wcExt(reg, 209, '潜能不足');

  return mkPrep(state, skillId, learned, skillDef, F_POT, 0, reg, (bt) =>
    bt
      ? wcExt(reg, 23, '已升级', skillDef.name, learned.level)
      : `耗潜能练【${skillDef.name}】${fmtSkillProg(learned)}。`,
  );
}

export function runSkillCultivationBatchInPlace(
  state: GameState,
  kind: 'learn' | 'practice' | 'study_pot',
  npcId: string | undefined,
  skillId: string | undefined,
  maxSteps: number,
  stopOnBreakthrough: boolean,
  reg: ContentRegistry,
  checkStop?: () => { stop: BatchStopReason; notice: string } | null,
): SkillHotLoopResult {
  return runSkillHotLoopInPlace(
    state,
    maxSteps,
    stopOnBreakthrough,
    () =>
      kind === 'learn'
        ? !npcId || !skillId
          ? wcExt(reg, 210, '目标不存在')
          : prepareLearnLevel(state, npcId, skillId, reg)
        : !skillId
          ? kind === 'practice'
            ? wcExt(reg, 211, '目标不存在')
            : wcExt(reg, 212, '目标不存在')
          : kind === 'practice'
            ? preparePracticeLevel(state, skillId, reg)
            : prepareStudyPotLevel(state, skillId, reg),
    reg,
    checkStop,
  );
}

export function learnSkillInPlace(
  state: GameState,
  npcId: string,
  skillId: string,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  return runSingleSkillTick(state, 'learn', () => prepareLearnLevel(state, npcId, skillId, reg), reg, options);
}

export function practiceSkillInPlace(
  state: GameState,
  skillId: string,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  return runSingleSkillTick(state, 'practice', () => preparePracticeLevel(state, skillId, reg), reg, options);
}

/**
 * U4 Emergency universal potential study (STUDY_POT_SKILL):
 * - First-line hard lock: allow_practice === true && !is_basic (NEVER bypasses masters for basic/force skills).
 * - Bypasses internal-injury / matching-weapon / maxfp constraints at standard 1 pot -> G_base rate.
 */
export function studyPotSkillInPlace(
  state: GameState,
  skillId: string,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  return runSingleSkillTick(state, 'study_pot', () => prepareStudyPotLevel(state, skillId, reg), reg, options);
}

export function stripTrailingPunctuation(text: string): string {
  return text.trim().replace(/[。！!]+$/, '');
}

function runMultiStudyInPlace(
  state: GameState,
  kind: 'learn' | 'study_pot',
  skillId: string | undefined,
  maxSteps: number | undefined,
  stopOnBt: boolean,
  prepareLevel: () => LevelStepPrep,
  emptyErr: string,
  label: string,
  reg: ContentRegistry,
  withCapMode?: 'one_step' | 'until_stop',
): CultivationTickOutcome {
  const stepsBudget = Math.max(1, Math.min(MAX_STUDY_TICKS, Math.floor(maxSteps ?? (withCapMode ? MAX_STUDY_TICKS : 1))));
  if (!withCapMode && stepsBudget <= 1) {
    return runSingleSkillTick(state, kind, prepareLevel, reg, undefined, kind === 'learn');
  }
  const startLv = skillId ? (state.player.skills[skillId]?.level ?? 0) : 0;
  const [executed, anyBreakthrough, stoppedByCap, rawStop, , lastSummary, joinPrefix] = runSkillHotLoopInPlace(
    state,
    stepsBudget,
    stopOnBt,
    prepareLevel,
    reg,
  );
  if (executed === 0) return rejectCult(rawStop ?? emptyErr);
  const capStop =
    withCapMode && (withCapMode === 'until_stop' || !anyBreakthrough) && stoppedByCap ? BATCH_CAP_NOTICE : undefined;
  const stopReason = rawStop ?? capStop;
  const cleanStop = stopReason ? stripTrailingPunctuation(stopReason) : '';
  const skillName = skillId ? (reg.getSkill(skillId)?.name ?? skillId) : '武功';
  const endLv = skillId ? (state.player.skills[skillId]?.level ?? startLv) : startLv;
  const stopSemi = cleanStop ? `；${cleanStop}` : '';
  const summary =
    executed === 1 && !capStop
      ? lastSummary
      : kind === 'study_pot'
        ? endLv > startLv
          ? wcExt(reg, 213, '潜练【{0}】', skillName, endLv, endLv - startLv, stopSemi)
          : wcExt(reg, 214, '潜练【{0}】', skillName, executed, endLv, stopSemi)
        : endLv > startLv ? wcExt(reg, 215, '研读【{3}】', joinPrefix, label, executed, skillName, endLv, endLv - startLv, stopSemi) : wcExt(reg, 216, '研读【{3}】', joinPrefix, label, executed, skillName, endLv, cleanStop ? `（${cleanStop}）` : '');
  return okCult(
    state,
    kind,
    summary,
    anyBreakthrough,
    false,
    kind === 'learn' ? anyBreakthrough || Boolean(joinPrefix) : undefined,
  );
}

export function studyPotSkillCommandInPlace(
  state: GameState,
  skillId: string,
  maxSteps: number | undefined,
  reg: ContentRegistry,
): CultivationTickOutcome {
  return runMultiStudyInPlace(
    state,
    'study_pot',
    skillId,
    maxSteps,
    false,
    () => prepareStudyPotLevel(state, skillId, reg),
    wcExt(reg, 217, '无法潜练'),
    '',
    reg,
  );
}

export function getHealInjuryGate(
  p: GameState['player'],
  fullHp: number,
  forceEffLv: number,
  cfg: ContentRegistry['balance']['cultivation'],
): [minMaxHp: number, meetsLvFp: boolean, estimatedRecover: number] {
  return [
    Math.floor(fullHp * cfg.heal_min_maxhp_ratio),
    forceEffLv >= cfg.heal_min_force_lv && p.maxfp >= cfg.heal_min_maxfp,
    Math.min(Math.max(0, fullHp - p.maxhp), 10 + Math.floor(forceEffLv / 5)),
  ];
}

export function formatForceCapMsg(
  maxfp: number,
  fullFp: number,
  fullSentence: boolean,
  capWord = '',
  reg?: ContentRegistry,
): string {
  return maxfp > fullFp
    ? wcExt(reg, 24, '当前所配内功极限为 {0}', fullFp, maxfp, fullSentence ? '。' : '')
    : fullSentence
      ? wcExt(reg, 25, '已达上限', capWord, maxfp, fullFp)
      : wcExt(reg, 218, '已达上限', maxfp, fullFp);
}

export function computeMeditateBreakthroughSec(
  oldFp: number,
  oldMaxFp: number,
  targetBreakthrough: number,
  addedQi: number,
  fillOnlySec: number,
  perCapSec: number,
  fillExact = false,
): number {
  const fillNeed = Math.max(0, oldMaxFp - oldFp);
  const fillUsed = fillExact ? fillNeed : Math.min(addedQi, fillNeed);
  const breakSpan = Math.max(10, targetBreakthrough - oldMaxFp);
  const remainingBreak = Math.max(0, targetBreakthrough - Math.max(oldFp, oldMaxFp));
  const creditedBreak = fillExact ? remainingBreak : Math.min(Math.max(0, addedQi - fillUsed), remainingBreak);
  return (oldMaxFp > 0 ? (fillOnlySec * fillUsed) / oldMaxFp : 0) + (perCapSec * creditedBreak) / breakSpan;
}

export function meditateFpInPlace(state: GameState, reg: ContentRegistry, options?: CultivationTickOptions): CultivationTickOutcome {
  if (state.activeCombat) return rejectCult(wcExt(reg, 219, '战斗中不可用'));
  const p = state.player, d = derivePlayerStats(p, reg), fs = d.slots.force;
  if (!isActiveSectForce(fs)) return rejectCult(wcExt(reg, 26, '需装门派内功'));
  const clk = reg.balance.clock, mode: MeditateFpMode = options?.mode ?? 'breakthrough';
  const refillMsg = () => wcExt(reg, 27, '内力已满', fs.activeSkill.name, p.fp, p.maxfp);

  if (mode === 'refill') {
    if (p.maxfp <= 0) return rejectCult(wcMsg(reg, 9, '请先打坐修内'));
    if (p.fp >= p.maxfp) return rejectCult(wcExt(reg, 220, '状态已满', p.fp, p.maxfp));
    const sec = (clk.meditate_fill_only_sec * (p.maxfp - p.fp)) / p.maxfp;
    p.fp = p.maxfp;
    accumulateCultivationTime(state, sec, reg);
    return okCult(state, 'meditate_fp', refillMsg(), true, options?.silentLog, true);
  }
  if (d.fullFp <= 0) return rejectCult(wcExt(reg, 28, '条件不足'));
  const oldM = p.maxfp;
  if (mode === 'condense') {
    if (oldM >= d.fullFp) return rejectCult(formatForceCapMsg(p.maxfp, d.fullFp, true, '上限', reg));
    if (p.potential < 1) return rejectCult(wcMsg(reg, 10, '潜能不足'));
    p.potential -= 1;
    p.maxfp = Math.min(d.fullFp, oldM + Math.max(3, Math.floor(d.bon / 7)));
    p.fp = Math.max(p.fp, p.maxfp);
    applyFullHpGrowth(state, d.fullHp, reg);
    syncPlayerDerivedCaps(state, reg);
    return okCult(state, 'meditate_fp', wcExt(reg, 29, '修内完成', p.maxfp - oldM, oldM, p.maxfp, p.fullHp), true, options?.silentLog, true);
  }
  const below = oldM < d.fullFp;
  if (!below && p.fp >= oldM) return rejectCult(formatForceCapMsg(p.maxfp, d.fullFp, true, '', reg));
  if (below) {
    if (!reg.getNode(state.currentNodeId)?.safe_zone) return rejectCult(wcMsg(reg, 11, '非安全区'));
    if (p.maxhp < d.fullHp) return rejectCult(wcMsg(reg, 12, '身负内伤，请先疗伤'));
  }
  const gain = Math.max(5, Math.floor(fs.effectiveLevel / 2) + Math.floor(d.bon / 2)), oldFp = p.fp;
  const tgt = Math.max(10, oldM * reg.balance.cultivation.meditate_breakthrough_multiplier);
  let bt = false, sec: number;
  if (below) {
    sec = computeMeditateBreakthroughSec(oldFp, oldM, tgt, gain, clk.meditate_fill_only_sec, clk.meditate_10cap_sec / 10);
    p.fp += gain;
    if (p.fp >= tgt) { p.maxfp = Math.min(d.fullFp, oldM + 1); p.fp = p.maxfp; applyFullHpGrowth(state, d.fullHp, reg); bt = true; }
  } else {
    p.fp = Math.min(oldM, oldFp + gain);
    sec = oldM > 0 ? (clk.meditate_fill_only_sec * Math.max(0, p.fp - oldFp)) / oldM : 0;
    if (p.fp >= oldM) bt = true;
  }
  accumulateCultivationTime(state, sec, reg);
  return okCult(
    state, 'meditate_fp',
    bt && below ? wcExt(reg, 30, '修内{0}→{1}', oldM, p.maxfp, p.fullHp) : bt ? refillMsg() : below ? wcExt(reg, 221, '打坐聚气{0}/{1}满后上限 +1', p.fp, tgt) : wcExt(reg, 31, '已回气', fs.activeSkill.name, p.fp, p.maxfp),
    bt, options?.silentLog,
  );
}

/**
 * U2 Pure-Wuxia rejection stub (Taoist magic/MP permanently removed).
 */
export function meditateMpInPlace(
  state?: GameState,
  reg?: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  void state;
  void options;
  return rejectCult(wcExt(reg, 32, '无道法冥思'));
}

/**
 * AUD-04: Out-of-combat Qi inhale (RECOVER_HP): recovers outer HP up to maxhp using inner FP.
 * Supports partial recovery when 0 < fp < fullCost; NEVER heals internal injury (maxhp).
 */
export function recoverHpOutOfCombatInPlace(
  state: GameState,
  reg: ContentRegistry,
): CultivationTickOutcome {
  if (state.activeCombat) return rejectCult(wcExt(reg, 222, '战斗中不可用'));
  const p = state.player;
  const derived = derivePlayerStats(p, reg);
  const missingHp = p.maxhp - p.hp;
  if (missingHp <= 0) {
    return rejectCult(
      p.maxhp < derived.fullHp
        ? wcMsg(reg, 13, '外伤满难疗内伤')
        : wcExt(reg, 223, '状态已满'),
    );
  }
  if (p.fp <= 0) return rejectCult(wcMsg(reg, 14, '内力不足'));

  const [spentFp, recoveredHp] = computeInhaleOutcome(missingHp, p.fp, derived.slots.force.effectiveLevel);
  p.fp = Math.max(0, p.fp - spentFp);
  p.hp = Math.min(p.maxhp, p.hp + recoveredHp);
  syncPlayerDerivedCaps(state, reg);

  const injuryHint = p.maxhp < derived.fullHp ? wcExt(reg, 224, '；尚有内伤', p.maxhp, derived.fullHp) : '';
  return okHeal(
    state,
    p.hp >= p.maxhp,
    wcExt(reg, 33, '吸气+{1}({2}/{3}{4})', spentFp, recoveredHp, p.hp, p.maxhp, injuryHint),
    [{ type: 'STAT_CHANGED', summary: `吸气回复气血 +${recoveredHp}` }],
  );
}

export function healInjuryInPlace(
  state: GameState,
  reg: ContentRegistry,
): CultivationTickOutcome {
  if (state.activeCombat) return rejectCult(wcMsg(reg, 15, '战中不可运功疗伤'));
  const p = state.player, cfg = reg.balance.cultivation, derived = derivePlayerStats(p, reg), fpKfLv = derived.slots.force.effectiveLevel;
  const [minMaxHp] = getHealInjuryGate(p, derived.fullHp, fpKfLv, cfg);
  const err =
    p.maxhp >= derived.fullHp ? wcExt(reg, 225, '状态已满')
      : fpKfLv < cfg.heal_min_force_lv ? wcExt(reg, 34, '内功不足({0}/{1})', cfg.heal_min_force_lv, fpKfLv)
      : p.maxfp < cfg.heal_min_maxfp ? wcExt(reg, 35, '内限不足({0}/{1})', cfg.heal_min_maxfp, p.maxfp)
      : p.maxhp < minMaxHp ? wcMsg(reg, 16, '内伤重请服药')
      : p.fp < cfg.heal_min_fp ? wcExt(reg, 36, '内力不足({0}/{1})', cfg.heal_min_fp, p.fp) : null;
  if (err) return rejectCult(err);
  const actual = applyHealInjuryTick(state, fpKfLv, derived.fullHp, cfg.heal_fp_cost, reg);
  return okHeal(state, p.maxhp >= derived.fullHp, wcExt(reg, 37, '疗伤+{1}', cfg.heal_fp_cost, actual, p.hp, p.maxhp, derived.fullHp), [{ type: 'STAT_CHANGED', summary: `运功疗伤 maxhp +${actual}` }]);
}

/**
 * U4 One-Tap Auto Recover (AUTO_RECOVER) covering all 7 boundary states:
 * 1) Already full vitals -> 0s early exit.
 * 2) Uncooled 'inn' rest_spot -> direct inn rest (full internal + outer HP + FP).
 * 3) Cooled 'inn' rest_spot -> seamlessly falls back to inner-force recovery loop.
 * 4) !hasActiveSectForce && fp > 0 -> preserves stock FP inhale/heal (guards AUD-04/11).
 * 5) hasActiveSectForce && maxfp === 0 -> clear guidance to meditate breakthrough first.
 * 6) Uncooled 'bed' rest_spot -> restores outer HP & FP first, then heals internal injury in loop if injured.
 * 7) Tight-loop progress guard (MAX_RECOVER_STEPS = 240) + single-line duration/delta summary.
 */
export function autoRecoverInPlace(state: GameState, reg: ContentRegistry): CultivationTickOutcome {
  if (state.activeCombat) return rejectCult(wcMsg(reg, 17, '战中不可恢复'));
  const p = state.player, d0 = derivePlayerStats(p, reg);
  if (p.hp >= d0.fullHp && p.maxhp >= d0.fullHp && p.fp >= p.maxfp) return rejectCult(wcExt(reg, 226, '状态已满'));
  const [spot, , cdRem] = checkRestSpotState(state, d0.fullHp, reg), events: GameEvent[] = [];
  if (spot === 'inn' && !cdRem) {
    return okHeal(state, true, executeRestAtSpotInPlace(state, 'inn', reg, events).narrations.join('\n') || wcExt(reg, 38, '客栈歇妥'), events, false);
  }
  const [t0, h0, mh0, f0] = [state.virtualTimeSec, p.hp, p.maxhp, p.fp];
  let bed = false;
  if (spot === 'bed' && !cdRem && (p.hp < p.maxhp || p.fp < p.maxfp)) {
    executeRestAtSpotInPlace(state, 'bed', reg, events, undefined, true);
    bed = true;
    if (p.maxhp >= derivePlayerStats(p, reg).fullHp) {
      return okHeal(state, true, wcExt(reg, 39, '床榻恢复：血{1}/{2}', formatIdleDurationZh(state.virtualTimeSec - t0), p.hp, p.maxhp, p.fp, p.maxfp), events);
    }
  }
  const cfg = reg.balance.cultivation, fs = d0.slots.force, hasF = isActiveSectForce(fs), fLv = fs.effectiveLevel;
  if (!bed && hasF && !p.maxfp) {
    return rejectCult(p.maxhp < d0.fullHp ? wcExt(reg, 40, '身负内伤，请吃金创药或客栈休息') : wcMsg(reg, 18, '请先打坐修内'));
  }
  const refill = () => meditateFpInPlace(state, reg, { mode: 'refill', silentLog: true }).accepted;
  for (let i = 0; i < MAX_RECOVER_STEPS; i += 1) {
    const [ph, pm, pf, pt] = [p.hp, p.maxhp, p.fp, state.virtualTimeSec], dc = derivePlayerStats(p, reg);
    const [minM, okLv] = getHealInjuryGate(p, dc.fullHp, fLv, cfg), canH = p.maxhp < dc.fullHp && okLv && p.maxhp >= minM;
    if (canH && p.fp >= cfg.heal_min_fp) applyHealInjuryTick(state, fLv, dc.fullHp, cfg.heal_fp_cost, reg);
    else if (canH && hasF && p.fp < p.maxfp && p.maxfp >= cfg.heal_min_fp) { if (!refill()) break; }
    else if (p.hp < p.maxhp && p.fp > 0) {
      const [sp, rec] = computeInhaleOutcome(p.maxhp - p.hp, p.fp, fLv);
      p.fp = Math.max(0, p.fp - sp); p.hp = Math.min(p.maxhp, p.hp + rec); syncPlayerDerivedCaps(state, reg);
    } else if (hasF && p.maxfp > 0 && p.fp < p.maxfp) { if (!refill()) break; }
    else break;
    if (p.hp === ph && p.maxhp === pm && p.fp === pf && state.virtualTimeSec === pt) break;
  }
  const dEnd = syncPlayerDerivedCaps(state, reg);
  if (!bed && p.hp <= h0 && p.maxhp <= mh0 && p.fp <= f0) {
    const [minM, okLv] = getHealInjuryGate(p, dEnd.fullHp, fLv, cfg), inj = p.maxhp < dEnd.fullHp;
    return rejectCult(
      inj && p.maxhp < minM ? wcExt(reg, 41, '内伤重请服药')
      : inj && !okLv ? (spot === 'inn' && cdRem > 0 ? wcExt(reg, 42, '冷却中', cdRem) : wcExt(reg, 43, '条件不足', cfg.heal_min_force_lv, cfg.heal_min_maxfp))
      : !hasF && p.fp <= 0 ? wcMsg(reg, 19, '请先装门派内功')
      : !hasF && p.fp < p.maxfp ? wcMsg(reg, 20, '需装门派内功')
      : wcMsg(reg, 21, '请吃药或休息'),
    );
  }
  const dt = state.virtualTimeSec - t0;
  const parts = [
    ...(p.maxhp > mh0 ? [wcExt(reg, 227, '内伤好转', p.maxhp - mh0)] : []),
    ...(p.hp > h0 ? [`气血 +${p.hp - h0}`] : []),
    ...(p.fp > f0 ? [`内力 +${p.fp - f0}`] : p.fp < f0 ? [`耗内 ${f0 - p.fp}`] : []),
  ];
  events.push({ type: 'STAT_CHANGED', summary: parts.join(' · ') || '恢复完毕' });
  return okHeal(
    state, p.hp >= dEnd.fullHp && p.maxhp >= dEnd.fullHp && p.fp >= p.maxfp,
    wcExt(reg, 229, '{0}：{2}({3}/{4}{7})', bed ? '床榻恢复完毕' : '恢复完毕', dt > 0 ? `（耗时 ${formatIdleDurationZh(dt)}）` : '', parts.join(' · '), p.hp, p.maxhp, p.fp, p.maxfp, p.maxhp < dEnd.fullHp ? wcExt(reg, 228, '；尚有内伤', p.maxhp, dEnd.fullHp) : ''),
    events,
  );
}

/**
 * Find the knowledge/literacy skill dynamically from ContentRegistry (zero hardcoded skill IDs).
 */
export function findLiteracySkillDef(reg: ContentRegistry): SkillDef | undefined {
  return (
    reg.skills.find((s) => s.tuition_profile === 'literacy') ??
    reg.skills.find((s) => s.slot_category === 'knowledge')
  );
}

/**
 * Dynamically locates the first living visible NPC teaching a given skill (zero hardcoded NPC/node IDs).
 */
export function findSkillTeacherLocation(
  state: GameState,
  skillId: string,
  reg: ContentRegistry,
): { nodeName: string; npcName: string } | null {
  for (const node of reg.nodes) {
    for (const npc of getLivingStaticNodeNpcs(state, node, reg)) {
      if (npc.teachable_skills.some((ts) => ts.skill_id === skillId)) {
        return { nodeName: node.name, npcName: npc.name };
      }
    }
  }
  return null;
}

export function getLiteracyHintInfo(
  state: GameState,
  reg: ContentRegistry,
): [litName: string, curLit: number, whereHint: string] {
  const litSkill = findLiteracySkillDef(reg);
  const curLit = litSkill ? (state.player.skills[litSkill.id]?.level ?? 0) : 0;
  const litLoc = litSkill ? findSkillTeacherLocation(state, litSkill.id, reg) : null;
  return [litSkill?.name ?? '读书识字', curLit, litLoc ? wcExt(reg, 230, '，找{1}学', litLoc.nodeName, litLoc.npcName) : ''];
}

function prepareStudyManualLevel(
  state: GameState,
  itemId: string,
  skillId: string | undefined,
  reg: ContentRegistry,
): LevelStepPrep {
  if (state.activeCombat) return wcExt(reg, 231, '战斗中不可用');
  const itemDef = resolvePlayerItemDef(state.player, reg, itemId);
  if (!hasInventoryItem(state, itemId) || !itemDef) return wcExt(reg, 232, '目标不存在');
  const manualEntries = itemDef.manual_skills ?? [];
  if (manualEntries.length === 0) return wcExt(reg, 233, '非秘籍', itemDef.name);
  const entry = skillId
    ? manualEntries.find((m) => m.skill_id === skillId)
    : manualEntries.length === 1
      ? manualEntries[0]
      : undefined;
  if (!entry) return wcExt(reg, 44, '暂不可用', itemDef.name);
  const skillDef = reg.getSkill(entry.skill_id);
  if (!skillDef) return wcExt(reg, 234, '目标不存在');

  const [litName, curLit, whereHint] = getLiteracyHintInfo(state, reg);
  const minLit = Math.max(1, entry.min_literacy ?? 1);
  if (curLit < minLit) {
    return wcExt(reg, 45, '条件不足', itemDef.name, litName, minLit, curLit, whereHint);
  }
  if (entry.condition && !evaluateCondition(state, entry.condition, reg)) {
    return formatUnmetReason(state, entry.condition, reg) ?? wcExt(reg, 235, '未满条件');
  }
  if (state.player.potential < 1) return wcExt(reg, 203, '潜能不足');

  const existing = state.player.skills[entry.skill_id];
  const gateErr = checkAcquireSkillGates(
    state,
    skillDef,
    existing,
    entry.max_level,
    wcExt(reg, 46, '已达上限', skillDef.name, itemDef.name, entry.max_level),
    '研习',
    reg,
  );
  if (gateErr) return gateErr;

  const learned = existing ?? { level: 0, progress: 0 };
  return mkPrep(
    state,
    entry.skill_id,
    learned,
    skillDef,
    (existing ? 0 : F_NEW) | F_AUTO | F_POT,
    0,
    reg,
    (bt, joinedNote) => {
      const core = bt
        ? wcExt(reg, 47, '已升级', itemDef.name, skillDef.name, learned.level)
        : wcExt(reg, 236, '研读【{1}】', itemDef.name, skillDef.name, fmtSkillProg(learned));
      return joinedNote ? `${joinedNote}${core}` : core;
    },
    isUnaffiliatedSect(state.player.sectId, reg) ? reg.naming.free_practitioner_sect_id : undefined,
  );
}

export function studyManualInPlace(
  state: GameState,
  itemId: string,
  skillId: string | undefined,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  return runSingleSkillTick(
    state,
    'learn',
    () => prepareStudyManualLevel(state, itemId, skillId, reg),
    reg,
    options,
    true,
  );
}

export function studyManualCommandInPlace(
  state: GameState,
  itemId: string,
  skillId: string | undefined,
  maxSteps: number | undefined,
  reg: ContentRegistry,
  mode?: 'one_step' | 'until_stop',
): CultivationTickOutcome {
  const itemDef = resolvePlayerItemDef(state.player, reg, itemId);
  const targetSkillId =
    skillId ?? (itemDef?.manual_skills?.length === 1 ? itemDef.manual_skills[0]?.skill_id : undefined);
  return runMultiStudyInPlace(
    state,
    'learn',
    targetSkillId,
    maxSteps,
    mode === 'one_step',
    () => prepareStudyManualLevel(state, itemId, targetSkillId, reg),
    wcExt(reg, 237, '无法研读'),
    itemDef?.name ?? itemId,
    reg,
    mode,
  );
}
