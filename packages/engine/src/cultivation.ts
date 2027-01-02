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
  let executedSteps = 0;
  let anyBreakthrough = false;
  let stopReason: string | undefined;
  let policyStop: { stop: BatchStopReason; notice: string } | null = null;
  let lastSingleSummary = '';
  let joinedFreeSectNote = '';
  const levelSec = reg.balance.clock.cultivation_level_sec;

  while (executedSteps < maxSteps) {
    if (checkStop) {
      const pre = checkStop();
      if (pre) {
        policyStop = pre;
        break;
      }
    }

    const prep = prepareLevel();
    if (typeof prep === 'string') {
      stopReason = prep;
      break;
    }

    const [skillId, learned, flags, goldCost, intStat, luckStat, formatSingle, joinFreeSectId] = prep;
    const costPot = (flags & F_POT) !== 0;
    const markTuition = (flags & F_MARK) !== 0;
    const perTickGold = markTuition ? 0 : goldCost;

    let tickBudget = maxSteps - executedSteps;
    if (costPot) tickBudget = Math.min(tickBudget, state.player.potential);
    if (perTickGold > 0) tickBudget = Math.min(tickBudget, Math.floor(state.player.gold / perTickGold));
    if (tickBudget < 1) break;

    if ((flags & F_NEW) !== 0) state.player.skills[skillId] = learned;
    if (markTuition && goldCost > 0) state.player.gold -= goldCost;
    if (markTuition) learned.tuitionPaidLevel = learned.level;

    let levelJoinedNote = '';
    if (joinFreeSectId) {
      state.player.sectId = joinFreeSectId;
      const freeSectName = reg.getSectMeta(joinFreeSectId)?.name ?? joinFreeSectId;
      levelJoinedNote = `你借秘籍自悟武道，正式自立【${freeSectName}】！`;
      if (!joinedFreeSectNote) joinedFreeSectNote = levelJoinedNote;
    }

    const oldLevel = learned.level;
    const oldProgress = learned.progress;
    const threshold = computeSkillUpgradeThreshold(oldLevel);
    const rng: [number, number, number, number] = [
      state.rngState[0],
      state.rngState[1],
      state.rngState[2],
      state.rngState[3],
    ];

    let progress = oldProgress;
    let stepsInLevel = 0;
    const intBound = Math.max(1, intStat);
    const isPrac = (flags & F_PRAC) !== 0;
    const catchup = (flags & F_CATCHUP) !== 0;
    const intBase = Math.floor(intStat / 3) + 1;
    const intHalf = Math.floor(intStat / 2);
    const lucBound = Math.max(1, Math.floor(luckStat / 5) + 1);
    do {
      const rInt = nextIntInPlace(rng, intBound);
      const baseGain = Math.max(
        1,
        isPrac ? intBase + Math.floor(rInt / 2) : Math.floor((intHalf + rInt) / 2) + nextIntInPlace(rng, lucBound),
      );
      progress += catchup ? Math.floor((baseGain * 135) / 100) : baseGain;
      stepsInLevel += 1;
    } while (stepsInLevel < tickBudget && progress < threshold);

    state.rngState = rng;
    if (costPot) state.player.potential -= stepsInLevel;
    if (perTickGold > 0) state.player.gold -= stepsInLevel * perTickGold;

    const exactDeltaSec = computeSkillProgressTimeSec(oldProgress, progress - oldProgress, oldLevel, levelSec);
    let breakthrough = false;
    if (progress >= threshold) {
      const oldFullHp = derivePlayerStats(state.player, reg).fullHp;
      learned.progress = progress - threshold;
      learned.level = oldLevel + 1;
      breakthrough = true;
      anyBreakthrough = true;
      if ((flags & F_AUTO) !== 0 && oldLevel === 0 && learned.level >= 1) {
        autoEquipNewSkillIfSlotEmpty(state, skillId, reg);
      }
      applyFullHpGrowth(state, oldFullHp, reg);
      syncPlayerDerivedCaps(state, reg);
    } else {
      learned.progress = progress;
    }

    accumulateCultivationTime(state, exactDeltaSec, reg);
    executedSteps += stepsInLevel;

    if (executedSteps === 1) {
      lastSingleSummary = formatSingle(breakthrough, levelJoinedNote);
    }

    if (breakthrough && stopOnBreakthrough) break;

    if (checkStop && executedSteps < maxSteps) {
      const post = checkStop();
      if (post) {
        policyStop = post;
        break;
      }
    }
  }

  return [
    executedSteps,
    anyBreakthrough,
    !stopReason && !policyStop && executedSteps >= maxSteps && !(anyBreakthrough && stopOnBreakthrough),
    stopReason,
    policyStop,
    lastSingleSummary,
    joinedFreeSectNote,
  ];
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
  if (executed === 0) return rejectCult(stopReason ?? '无法执行本次修炼。');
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
      return `已追平【${basicName}】（${basicLv}级），请先升${basicName}`;
    }
  }
  if (skillDef.slot_category !== 'knowledge') {
    const expRequired = computeExpGateForSkillLevel(lv);
    if (effExp < expRequired) return `需实战经验 ≥ ${expRequired}（当前 ${effExp}）`;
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
    return `【${skillDef.name}】无法自行练习，需找师父学。`;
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
  if (state.activeCombat) return '战斗中无法请教武学。';
  const npc = findLivingStaticRoomNpc(state, npcId, reg);
  if (!npc) return '此处并无此位师长可请教。';
  const teachEntry = npc.teachable_skills.find((t) => t.skill_id === skillId);
  const skillDef = reg.getSkill(skillId);
  if (!teachEntry || !skillDef) return `【${npc.name}】并不传授该门技艺。`;
  if (teachEntry.condition && !evaluateCondition(state, teachEntry.condition, reg)) {
    return formatUnmetReason(state, teachEntry.condition, reg) ?? '尚不满足请教条件。';
  }
  if (state.player.potential < 1) return '潜能不足，请先历练积累潜能。';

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
        ? wcExt(reg, 18, '学武【{1}】升至 {3} 级！', npc.name, skillDef.name, tuitionNote, learned.level)
        : wcExt(reg, 19, '学武【{1}】{3}。', npc.name, skillDef.name, tuitionNote, fmtSkillProg(learned)),
  );
}

function preparePracticeLevel(
  state: GameState,
  skillId: string,
  reg: ContentRegistry,
): LevelStepPrep {
  if (state.activeCombat) return '战斗中无法演练武学。';
  const skillDef = reg.getSkill(skillId);
  const learned = state.player.skills[skillId];
  if (!skillDef || !learned) return '尚未习得该武学，无法练功。';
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
      : `你潜心演练【${skillDef.name}】${fmtSkillProg(learned)}。`,
  );
}

function prepareStudyPotLevel(
  state: GameState,
  skillId: string,
  reg: ContentRegistry,
): LevelStepPrep {
  if (state.activeCombat) return '战斗中无法耗潜能练武。';
  const skillDef = reg.getSkill(skillId);
  const learned = state.player.skills[skillId];
  if (!skillDef || !learned || learned.level < 1) return '尚未习得该武学，无法耗潜能练。';
  const gateErr = checkPracticeGates(state, skillDef, learned, reg);
  if (gateErr) return gateErr;
  if (state.player.potential < 1) return '潜能不足，请先历练或挂机积累潜能。';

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
          ? '缺少请教对象或武学目标。'
          : prepareLearnLevel(state, npcId, skillId, reg)
        : !skillId
          ? kind === 'practice'
            ? '缺少练功目标武学。'
            : '缺少耗潜能练目标武学。'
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
          ? `耗潜能练【${skillName}】升至 ${endLv} 级（+${endLv - startLv} 级${stopSemi}）。`
          : `耗潜能练【${skillName}】${executed} 次（当前 ${endLv} 级${stopSemi}）。`
        : `${joinPrefix}研读【${label}】${executed} 次：【${skillName}】${
            endLv > startLv
              ? `升至 ${endLv} 级（+${endLv - startLv} 级${stopSemi}）。`
              : `当前 ${endLv} 级${cleanStop ? `（${cleanStop}）` : ''}。`
          }`;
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
    '无法耗潜能练该武学。',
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
      : `已达当前修为上限（${maxfp}/${fullFp}）`;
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

export function meditateFpInPlace(
  state: GameState,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  if (state.activeCombat) return rejectCult('战斗中无法盘膝打坐。');

  const p = state.player;
  const derived = derivePlayerStats(p, reg);
  const forceSlot = derived.slots.force;
  if (!isActiveSectForce(forceSlot)) {
    return rejectCult(wcExt(reg, 26, '需装门派/武馆内功'));
  }

  const clk = reg.balance.clock;
  const mode: MeditateFpMode = options?.mode ?? 'breakthrough';
  const refillDoneMsg = (): string =>
    wcExt(reg, 27, '内力已满', forceSlot.activeSkill.name, p.fp, p.maxfp);

  if (mode === 'refill') {
    if (p.maxfp <= 0) return rejectCult(wcMsg(reg, 9, '请先打坐修内'));
    if (p.fp >= p.maxfp) return rejectCult(`当前内力已满（${p.fp}/${p.maxfp}），无需回气。`);
    const exactDeltaSec = (clk.meditate_fill_only_sec * (p.maxfp - p.fp)) / p.maxfp;
    p.fp = p.maxfp;
    accumulateCultivationTime(state, exactDeltaSec, reg);
    return okCult(state, 'meditate_fp', refillDoneMsg(), true, options?.silentLog, true);
  }

  if (derived.fullFp <= 0) return rejectCult(wcExt(reg, 28, '条件不足'));

  const rejectFpCap = (capWord: string): CultivationTickOutcome =>
    rejectCult(formatForceCapMsg(p.maxfp, derived.fullFp, true, capWord, reg));
  const oldMaxFp = p.maxfp;

  if (mode === 'condense') {
    if (oldMaxFp >= derived.fullFp) return rejectFpCap('上限');
    if (p.potential < 1) return rejectCult(wcMsg(reg, 10, '潜能不足'));
    p.potential -= 1;
    p.maxfp = Math.min(derived.fullFp, oldMaxFp + Math.max(3, Math.floor(derived.bon / 7)));
    p.fp = Math.max(p.fp, p.maxfp);
    applyFullHpGrowth(state, derived.fullHp, reg);
    syncPlayerDerivedCaps(state, reg);
    return okCult(
      state,
      'meditate_fp',
      wcExt(reg, 29, '修内完成', p.maxfp - oldMaxFp, oldMaxFp, p.maxfp, p.fullHp),
      true,
      options?.silentLog,
      true,
    );
  }

  const belowCap = oldMaxFp < derived.fullFp;
  if (!belowCap && p.fp >= oldMaxFp) return rejectFpCap('');
  if (belowCap) {
    if (!reg.getNode(state.currentNodeId)?.safe_zone) {
      return rejectCult(wcMsg(reg, 11, '非安全区'));
    }
    if (p.maxhp < derived.fullHp) {
      return rejectCult(wcMsg(reg, 12, '身负内伤，请先疗伤'));
    }
  }

  const gain = Math.max(5, Math.floor(forceSlot.effectiveLevel / 2) + Math.floor(derived.bon / 2));
  const oldFp = p.fp;
  const targetBreakthrough = Math.max(10, oldMaxFp * reg.balance.cultivation.meditate_breakthrough_multiplier);
  let breakthrough = false;
  let exactDeltaSec: number;

  if (belowCap) {
    exactDeltaSec = computeMeditateBreakthroughSec(oldFp, oldMaxFp, targetBreakthrough, gain, clk.meditate_fill_only_sec, clk.meditate_10cap_sec / 10);
    p.fp += gain;
    if (p.fp >= targetBreakthrough) {
      p.maxfp = Math.min(derived.fullFp, oldMaxFp + 1);
      p.fp = p.maxfp;
      applyFullHpGrowth(state, derived.fullHp, reg);
      breakthrough = true;
    }
  } else {
    p.fp = Math.min(oldMaxFp, oldFp + gain);
    exactDeltaSec = oldMaxFp > 0 ? (clk.meditate_fill_only_sec * Math.max(0, p.fp - oldFp)) / oldMaxFp : 0;
    if (p.fp >= oldMaxFp) breakthrough = true;
  }

  accumulateCultivationTime(state, exactDeltaSec, reg);

  const summary =
    breakthrough && belowCap
      ? wcExt(reg, 30, '打坐修内：{0}→{1}，血限{2}', oldMaxFp, p.maxfp, p.fullHp)
      : breakthrough
        ? refillDoneMsg()
        : belowCap
          ? `打坐聚气：已蓄 ${p.fp}/${targetBreakthrough}，满后上限 +1。`
          : wcExt(reg, 31, '已回气', forceSlot.activeSkill.name, p.fp, p.maxfp);

  return okCult(state, 'meditate_fp', summary, breakthrough, options?.silentLog);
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
  if (state.activeCombat) return rejectCult('战斗中请使用战内吸气指令。');
  const p = state.player;
  const derived = derivePlayerStats(p, reg);
  const missingHp = p.maxhp - p.hp;
  if (missingHp <= 0) {
    return rejectCult(
      p.maxhp < derived.fullHp
        ? wcMsg(reg, 13, '外伤已满，无法疗内伤')
        : '当前气血已满，无需吸气补血。',
    );
  }
  if (p.fp <= 0) return rejectCult(wcMsg(reg, 14, '内力不足'));

  const [spentFp, recoveredHp] = computeInhaleOutcome(missingHp, p.fp, derived.slots.force.effectiveLevel);
  p.fp = Math.max(0, p.fp - spentFp);
  p.hp = Math.min(p.maxhp, p.hp + recoveredHp);
  syncPlayerDerivedCaps(state, reg);

  const injuryHint = p.maxhp < derived.fullHp ? `，尚余内伤（上限 ${p.maxhp}/${derived.fullHp}）` : '';
  return okHeal(
    state,
    p.hp >= p.maxhp,
    wcExt(reg, 33, '吸气耗内{0}回血+{1}({2}/{3}{4})', spentFp, recoveredHp, p.hp, p.maxhp, injuryHint),
    [{ type: 'STAT_CHANGED', summary: `吸气回复气血 +${recoveredHp}` }],
  );
}

export function healInjuryInPlace(
  state: GameState,
  reg: ContentRegistry,
): CultivationTickOutcome {
  if (state.activeCombat) return rejectCult(wcMsg(reg, 15, '战中不可运功疗伤'));
  const p = state.player;
  const cfg = reg.balance.cultivation;
  const derived = derivePlayerStats(p, reg);
  const fpKfLv = derived.slots.force.effectiveLevel;
  const [minMaxHp] = getHealInjuryGate(p, derived.fullHp, fpKfLv, cfg);

  const err =
    p.maxhp >= derived.fullHp
      ? '你并无内伤在身，无需运功疗伤。'
      : fpKfLv < cfg.heal_min_force_lv
        ? wcExt(reg, 34, '内功不足({0}/{1})', cfg.heal_min_force_lv, fpKfLv)
        : p.maxfp < cfg.heal_min_maxfp
          ? wcExt(reg, 35, '内力上限不足({0}/{1})', cfg.heal_min_maxfp, p.maxfp)
          : p.maxhp < minMaxHp
            ? wcMsg(reg, 16, '内伤过重，请服药')
            : p.fp < cfg.heal_min_fp
              ? wcExt(reg, 36, '内力不足({0}/{1})', cfg.heal_min_fp, p.fp)
              : null;
  if (err) return rejectCult(err);

  const actual = applyHealInjuryTick(state, fpKfLv, derived.fullHp, cfg.heal_fp_cost, reg);
  return okHeal(
    state,
    p.maxhp >= derived.fullHp,
    wcExt(reg, 37, '疗伤+{1}({2}/{3}/{4})', cfg.heal_fp_cost, actual, p.hp, p.maxhp, derived.fullHp),
    [{ type: 'STAT_CHANGED', summary: `运功疗伤 maxhp +${actual}` }],
  );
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
export function autoRecoverInPlace(
  state: GameState,
  reg: ContentRegistry,
): CultivationTickOutcome {
  if (state.activeCombat) return rejectCult(wcMsg(reg, 17, '战中不可恢复'));

  const p = state.player;
  const d0 = derivePlayerStats(p, reg);

  // Boundary 1: Already full -> 0s early exit
  if (p.hp >= d0.fullHp && p.maxhp >= d0.fullHp && p.fp >= p.maxfp) {
    return rejectCult('你气血和内力均已全满，无需恢复。');
  }

  const [spot, , restCdRem] = checkRestSpotState(state, d0.fullHp, reg);
  const events: GameEvent[] = [];

  // Boundary 2: Uncooled inn -> direct inn rest
  if (spot === 'inn' && restCdRem === 0) {
    const restRes = executeRestAtSpotInPlace(state, 'inn', reg, events);
    return okHeal(state, true, restRes.narrations.join('\n') || wcExt(reg, 38, '客栈休息已全满'), events, false);
  }

  const startTimeSec = state.virtualTimeSec;
  const startHp = p.hp;
  const startMaxHp = p.maxhp;
  const startFp = p.fp;
  let usedBedRest = false;

  // Boundary 6: Uncooled bed -> first restore outer HP & FP, then fall through if internal injury remains
  if (spot === 'bed' && restCdRem === 0 && (p.hp < p.maxhp || p.fp < p.maxfp)) {
    executeRestAtSpotInPlace(state, 'bed', reg, events, undefined, true);
    usedBedRest = true;
    const dAfterBed = derivePlayerStats(p, reg);
    if (p.maxhp >= dAfterBed.fullHp) {
      const summary = wcExt(
        reg,
        39,
        '床榻恢复({0})：血{1}/{2} 内{3}/{4}',
        formatIdleDurationZh(state.virtualTimeSec - startTimeSec),
        p.hp,
        p.maxhp,
        p.fp,
        p.maxfp,
      );
      return okHeal(state, true, summary, events);
    }
  }

  const cfg = reg.balance.cultivation;
  const forceSlot = d0.slots.force;
  const hasActiveSectForce = isActiveSectForce(forceSlot);
  const fpKfLv = forceSlot.effectiveLevel;

  if (!usedBedRest && hasActiveSectForce && p.maxfp === 0) {
    return rejectCult(
      p.maxhp < d0.fullHp
        ? wcExt(reg, 40, '身负内伤，请吃金创药或客栈休息')
        : wcMsg(reg, 18, '请先打坐修内'),
    );
  }

  const refillFp = (): boolean => meditateFpInPlace(state, reg, { mode: 'refill', silentLog: true }).accepted;

  for (let stepIdx = 0; stepIdx < MAX_RECOVER_STEPS; stepIdx += 1) {
    const [prevHp, prevMaxHp, prevFp, prevTime] = [p.hp, p.maxhp, p.fp, state.virtualTimeSec];
    const dCur = derivePlayerStats(p, reg);
    const [minMaxHp, meetsLvFp] = getHealInjuryGate(p, dCur.fullHp, fpKfLv, cfg);
    const canHealByForce = p.maxhp < dCur.fullHp && meetsLvFp && p.maxhp >= minMaxHp;

    if (canHealByForce && p.fp >= cfg.heal_min_fp) {
      applyHealInjuryTick(state, fpKfLv, dCur.fullHp, cfg.heal_fp_cost, reg);
    } else if (canHealByForce && hasActiveSectForce && p.fp < p.maxfp && p.maxfp >= cfg.heal_min_fp) {
      if (!refillFp()) break;
    } else if (p.hp < p.maxhp && p.fp > 0) {
      const [spent, rec] = computeInhaleOutcome(p.maxhp - p.hp, p.fp, fpKfLv);
      p.fp = Math.max(0, p.fp - spent);
      p.hp = Math.min(p.maxhp, p.hp + rec);
      syncPlayerDerivedCaps(state, reg);
    } else if (hasActiveSectForce && p.maxfp > 0 && p.fp < p.maxfp) {
      if (!refillFp()) break;
    } else break;

    if (p.hp === prevHp && p.maxhp === prevMaxHp && p.fp === prevFp && state.virtualTimeSec === prevTime) break;
  }

  const dEnd = syncPlayerDerivedCaps(state, reg);
  if (!usedBedRest && p.hp <= startHp && p.maxhp <= startMaxHp && p.fp <= startFp) {
    const [endMinMaxHp, endMeetsLvFp] = getHealInjuryGate(p, dEnd.fullHp, fpKfLv, cfg);
    const injured = p.maxhp < dEnd.fullHp;
    return rejectCult(
      injured && p.maxhp < endMinMaxHp
        ? wcExt(reg, 41, '内伤过重，请吃金创药或客栈')
        : injured && !endMeetsLvFp
          ? spot === 'inn' && restCdRem > 0
            ? wcExt(reg, 42, '冷却中', restCdRem)
            : wcExt(reg, 43, '条件不足', cfg.heal_min_force_lv, cfg.heal_min_maxfp)
          : !hasActiveSectForce && p.fp <= 0
            ? wcMsg(reg, 19, '请先装门派内功')
            : !hasActiveSectForce && p.fp < p.maxfp
              ? wcMsg(reg, 20, '需装门派内功')
              : wcMsg(reg, 21, '请吃药或休息'),
    );
  }

  const elapsedSec = state.virtualTimeSec - startTimeSec;
  const parts = [
    ...(p.maxhp > startMaxHp ? [`内伤好转（血上限 +${p.maxhp - startMaxHp}）`] : []),
    ...(p.hp > startHp ? [`气血 +${p.hp - startHp}`] : []),
    ...(p.fp > startFp ? [`内力 +${p.fp - startFp}`] : p.fp < startFp ? [`耗内 ${startFp - p.fp}`] : []),
  ];
  const summary = `${usedBedRest ? '床榻恢复完毕' : '恢复完毕'}${elapsedSec > 0 ? `（耗时 ${formatIdleDurationZh(elapsedSec)}）` : ''}：${parts.join(' · ')}，现血 ${p.hp}/${p.maxhp} · 内 ${p.fp}/${p.maxfp}${p.maxhp < dEnd.fullHp ? `；尚有内伤（${p.maxhp}/${dEnd.fullHp}），可吃金创药或去客栈休息` : ''}。`;

  events.push({ type: 'STAT_CHANGED', summary: parts.join(' · ') || '恢复完毕' });
  return okHeal(state, p.hp >= dEnd.fullHp && p.maxhp >= dEnd.fullHp && p.fp >= p.maxfp, summary, events);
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
  return [litSkill?.name ?? '读书识字', curLit, litLoc ? `，可去${litLoc.nodeName}找${litLoc.npcName}学习` : ''];
}

function prepareStudyManualLevel(
  state: GameState,
  itemId: string,
  skillId: string | undefined,
  reg: ContentRegistry,
): LevelStepPrep {
  if (state.activeCombat) return '战斗中无法静心研读秘籍。';
  const itemDef = resolvePlayerItemDef(state.player, reg, itemId);
  if (!hasInventoryItem(state, itemId) || !itemDef) return '行囊中未找到该秘籍。';
  const manualEntries = itemDef.manual_skills ?? [];
  if (manualEntries.length === 0) return `【${itemDef.name}】并非可研读的武学秘籍。`;
  const entry = skillId
    ? manualEntries.find((m) => m.skill_id === skillId)
    : manualEntries.length === 1
      ? manualEntries[0]
      : undefined;
  if (!entry) return wcExt(reg, 44, '暂不可用', itemDef.name);
  const skillDef = reg.getSkill(entry.skill_id);
  if (!skillDef) return '秘籍记载的武学数据缺失。';

  const [litName, curLit, whereHint] = getLiteracyHintInfo(state, reg);
  const minLit = Math.max(1, entry.min_literacy ?? 1);
  if (curLit < minLit) {
    return wcExt(reg, 45, '条件不足', itemDef.name, litName, minLit, curLit, whereHint);
  }
  if (entry.condition && !evaluateCondition(state, entry.condition, reg)) {
    return formatUnmetReason(state, entry.condition, reg) ?? '尚不满足研读此秘籍的条件。';
  }
  if (state.player.potential < 1) return '潜能不足，请先历练积累潜能。';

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
        : `你研读【${itemDef.name}】体悟【${skillDef.name}】${fmtSkillProg(learned)}。`;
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
    '无法研读该秘籍。',
    itemDef?.name ?? itemId,
    reg,
    mode,
  );
}
