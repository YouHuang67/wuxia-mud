import type { ContentRegistry, SkillDef } from '@wuxia/content-schema';
import { advanceVirtualTime, formatIdleDurationZh } from './clock.js';
import { evaluateCondition, formatUnmetReason } from './conditions.js';
import { executeRestAtSpotInPlace } from './effects.js';
import { resolvePlayerItemDef } from './forge.js';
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
  isNpcKilled,
  pushRecentLog,
  rejectOutcome,
} from './state-utils.js';
import {
  applyFullHpGrowth,
  autoEquipNewSkillIfSlotEmpty,
  derivePlayerStats,
  isActiveSectForce,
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
    if ((flags & F_PRAC) !== 0) {
      const intBase = Math.floor(intStat / 3) + 1;
      do {
        progress += Math.max(1, intBase + Math.floor(nextIntInPlace(rng, intBound) / 2));
        stepsInLevel += 1;
      } while (stepsInLevel < tickBudget && progress < threshold);
    } else {
      const intHalf = Math.floor(intStat / 2);
      const lucBound = Math.max(1, Math.floor(luckStat / 5) + 1);
      do {
        const rInt = nextIntInPlace(rng, intBound);
        const rLuc = nextIntInPlace(rng, lucBound);
        progress += Math.max(1, Math.floor((intHalf + rInt) / 2) + rLuc);
        stepsInLevel += 1;
      } while (stepsInLevel < tickBudget && progress < threshold);
    }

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

function checkPracticeGates(
  state: GameState,
  skillDef: SkillDef,
  learned: { level: number },
  reg: ContentRegistry,
): string | null {
  if (!skillDef.practice_constraints.allow_practice || skillDef.is_basic) {
    return `【${skillDef.name}】无法自行练习，需找师父学。`;
  }
  if (learned.level >= reg.balance.character.max_skill_level) {
    return `【${skillDef.name}】已满级（${reg.balance.character.max_skill_level} 级）。`;
  }
  if (skillDef.required_basic) {
    const basicLv = state.player.skills[skillDef.required_basic]?.level ?? 0;
    if (learned.level >= basicLv) {
      const basicName = reg.getSkill(skillDef.required_basic)?.name ?? '对应基本功';
      return `已追平【${basicName}】（${basicLv}级），请先升${basicName}。`;
    }
  }
  const expRequired = computeExpGateForSkillLevel(learned.level);
  if (state.player.exp < expRequired) {
    return `需实战经验 ≥ ${expRequired}（当前 ${state.player.exp}）。`;
  }
  return null;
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
    return `已学武功已达上限（${ch.max_learned_skills} 门），无法再${verb}新武功。`;
  }
  const lv = learned?.level ?? 0;
  if (lv >= maxLevel || lv >= ch.max_skill_level) {
    return maxMsg;
  }
  if (skillDef.slot_category !== 'knowledge') {
    const expRequired = computeExpGateForSkillLevel(lv);
    if (state.player.exp < expRequired) {
      return `实战经验不足（【${skillDef.name}】升级需实战经验 ≥ ${expRequired}，当前 ${state.player.exp}）。`;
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
  const node = reg.getNode(state.currentNodeId);
  const npc = reg.getNpc(npcId);
  if (!node || !npc || !node.npcs.includes(npcId) || isNpcKilled(state, npcId)) {
    return '此处并无此位师长可请教。';
  }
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
    `你的【${skillDef.name}】已达【${npc.name}】所能传授的上限（${teachEntry.max_level} 级）。`,
    '学',
    reg,
  );
  if (gateErr) return gateErr;

  const tuitionCheck = computeLearnTuitionCost(state, skillDef, reg);
  const tuitionPaid = tuitionCheck.goldCost;
  if (tuitionPaid > 0 && state.player.gold < tuitionPaid) {
    return `学费银两不足（当前等级需 ${tuitionPaid} 两，现有 ${state.player.gold} 两）。`;
  }

  const learned = existing ?? { level: 0, progress: 0 };
  const derived = derivePlayerStats(state.player, reg);
  const tuitionNote = tuitionPaid > 0 ? `，付学费 ${tuitionPaid} 两` : '';
  const flags =
    (existing ? 0 : F_NEW) | F_AUTO | F_POT | (tuitionCheck.shouldMarkTuitionLevel ? F_MARK : 0);
  return [
    skillId,
    learned,
    flags,
    tuitionPaid,
    derived.int,
    derived.luck,
    (bt) =>
      bt
        ? `你向【${npc.name}】学武【${skillDef.name}】${tuitionNote}，豁然开朗，升至第 ${learned.level} 级！`
        : `你向【${npc.name}】学武【${skillDef.name}】${tuitionNote}，颇有所得${fmtSkillProg(learned)}。`,
  ];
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
    return '身负内伤，强行练功恐走火入魔，请先运功疗伤或服药痊愈。';
  }
  if (skillDef.slot_category === 'weapon' && (!derived.hasWeapon || derived.weaponType !== skillDef.weapon_type)) {
    const wLabel = skillDef.weapon_type ? (WEAPON_TYPE_LABELS_ZH[skillDef.weapon_type] ?? '对应') : '对应';
    return `演练【${skillDef.name}】需先去「行囊」装备${wLabel}类兵器。`;
  }
  const reqBasicLv = skillDef.required_basic ? (state.player.skills[skillDef.required_basic]?.level ?? 0) : 0;
  const effLv = Math.floor(reqBasicLv / 2) + learned.level;
  const requiredMaxFp = effLv * skillDef.practice_constraints.require_maxfp_ratio;
  if (state.player.maxfp < requiredMaxFp) {
    return `内力上限不足（演练需 ≥ ${requiredMaxFp}，当前 ${state.player.maxfp}；可点「休整→打坐修内」提升，或找师父用潜能学）。`;
  }

  return [
    skillId,
    learned,
    F_PRAC | F_AUTO,
    0,
    derived.int,
    derived.luck,
    (bt) =>
      bt
        ? `你反复拆解演练【${skillDef.name}】，招意贯通，突破至第 ${learned.level} 级！`
        : `你潜心演练【${skillDef.name}】${fmtSkillProg(learned)}。`,
  ];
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

  const derived = derivePlayerStats(state.player, reg);
  return [
    skillId,
    learned,
    F_POT,
    0,
    derived.int,
    derived.luck,
    (bt) =>
      bt
        ? `耗潜能练【${skillDef.name}】，融会贯通，升至 ${learned.level} 级！`
        : `耗潜能练【${skillDef.name}】${fmtSkillProg(learned)}。`,
  ];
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

export function studyPotSkillCommandInPlace(
  state: GameState,
  skillId: string,
  maxSteps: number | undefined,
  reg: ContentRegistry,
): CultivationTickOutcome {
  const stepsBudget = Math.max(1, Math.min(MAX_STUDY_TICKS, Math.floor(maxSteps ?? 1)));
  if (stepsBudget <= 1) return studyPotSkillInPlace(state, skillId, reg);

  const startLv = state.player.skills[skillId]?.level ?? 0;
  const [executed, anyBreakthrough, , stopReason, , lastSummary] = runSkillHotLoopInPlace(
    state,
    stepsBudget,
    false,
    () => prepareStudyPotLevel(state, skillId, reg),
    reg,
  );
  if (executed === 0) return rejectCult(stopReason ?? '无法耗潜能练该武学。');

  const cleanStop = stopReason ? stopReason.trim().replace(/[。！!]+$/, '') : '';
  const skillName = reg.getSkill(skillId)?.name ?? skillId;
  const endLv = state.player.skills[skillId]?.level ?? startLv;
  const summary =
    executed === 1
      ? lastSummary
      : endLv > startLv
        ? `耗潜能练【${skillName}】升至 ${endLv} 级（+${endLv - startLv} 级${cleanStop ? `；${cleanStop}` : ''}）。`
        : `耗潜能练【${skillName}】${executed} 次（当前 ${endLv} 级${cleanStop ? `；${cleanStop}` : ''}）。`;
  return okCult(state, 'study_pot', summary, anyBreakthrough);
}

export function meditateFpInPlace(
  state: GameState,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  if (state.activeCombat) return rejectCult('战斗中无法盘膝打坐。');

  const derived = derivePlayerStats(state.player, reg);
  const forceSlot = derived.slots.force;
  if (!isActiveSectForce(forceSlot)) {
    return rejectCult('需先习得并装配门派/武馆内功（仅基本内功不能打坐）。');
  }

  const mode: MeditateFpMode = options?.mode ?? 'breakthrough';
  const refillDoneMsg = (): string =>
    `你运转【${forceSlot.activeSkill.name}】打坐回气，内力已回满至 ${state.player.fp}/${state.player.maxfp}。`;

  // Mode 1: 'refill' — ALWAYS 0 potential, works anywhere even while injured; refills fp -> maxfp only.
  if (mode === 'refill') {
    if (state.player.maxfp <= 0) {
      return rejectCult('尚未修出内力上限（当前上限为 0），请先在安全区「打坐修内」。');
    }
    if (state.player.fp >= state.player.maxfp) {
      return rejectCult(`当前内力已满（${state.player.fp}/${state.player.maxfp}），无需回气。`);
    }
    const missing = state.player.maxfp - state.player.fp;
    const exactDeltaSec = (reg.balance.clock.meditate_fill_only_sec * missing) / state.player.maxfp;
    state.player.fp = state.player.maxfp;
    accumulateCultivationTime(state, exactDeltaSec, reg);
    return okCult(state, 'meditate_fp', refillDoneMsg(), true, options?.silentLog, true);
  }

  if (derived.fullFp <= 0) return rejectCult('当前内功等级尚浅，暂无可提升的内力上限。');

  const rejectFpCap = (capWord: string): CultivationTickOutcome =>
    rejectCult(
      state.player.maxfp > derived.fullFp
        ? `当前所配内功极限为 ${derived.fullFp}（已修内力 ${state.player.maxfp}），暂无法借此内功继续提升。`
        : `当前内力${capWord}已达修为上限（${state.player.maxfp}/${derived.fullFp}），请先升级内功或积累实战经验。`,
    );

  // Mode 2: 'condense' — Emergency universal potential condense (wilderness/injured allowed, 0s time)
  if (mode === 'condense') {
    if (state.player.maxfp >= derived.fullFp) {
      return rejectFpCap('上限');
    }
    if (state.player.potential < 1) {
      return rejectCult('潜能不足，无法潜能修内（回安全区且无内伤可免费打坐修内）。');
    }
    state.player.potential -= 1;
    const perPot = Math.max(3, Math.floor(derived.bon / 7));
    const oldFullHp = derived.fullHp;
    const oldMaxFp = state.player.maxfp;
    state.player.maxfp = Math.min(derived.fullFp, state.player.maxfp + perPot);
    const actualGain = state.player.maxfp - oldMaxFp;
    state.player.fp = Math.max(state.player.fp, state.player.maxfp);

    applyFullHpGrowth(state, oldFullHp, reg);
    syncPlayerDerivedCaps(state, reg);

    const summary = `潜能修内完成：消耗 1 点潜能，内力上限 +${actualGain}（${oldMaxFp} → ${state.player.maxfp}），气血上限升至 ${state.player.fullHp}！`;
    return okCult(state, 'meditate_fp', summary, true, options?.silentLog, true);
  }

  // Mode 3: 'breakthrough' (default) — 0-potential atomic step
  if (state.player.maxfp >= derived.fullFp && state.player.fp >= state.player.maxfp) {
    return rejectFpCap('');
  }

  if (state.player.maxfp < derived.fullFp) {
    const curNode = reg.getNode(state.currentNodeId);
    if (!curNode?.safe_zone) {
      return rejectCult('此地非安全区，无法免费打坐修内（请先回安全区再免费打坐）。');
    }
    if (state.player.maxhp < derived.fullHp) {
      return rejectCult('身负内伤，无法免费打坐修内（请先疗伤、吃金创药或去客栈休息）。');
    }
  }

  const gain = Math.max(5, Math.floor(forceSlot.effectiveLevel / 2) + Math.floor(derived.bon / 2));
  const oldFp = state.player.fp;
  const oldMaxFp = state.player.maxfp;
  const targetBreakthrough = Math.max(
    10,
    oldMaxFp * reg.balance.cultivation.meditate_breakthrough_multiplier,
  );
  let breakthrough = false;
  let exactDeltaSec: number;

  if (oldMaxFp < derived.fullFp) {
    const perCapSec = reg.balance.clock.meditate_10cap_sec / 10; // 30s per +1 maxfp
    const fillNeed = Math.max(0, oldMaxFp - oldFp);
    const fillUsed = Math.min(gain, fillNeed);
    const breakGain = Math.max(0, gain - fillUsed);
    const breakSpan = Math.max(10, targetBreakthrough - oldMaxFp);
    const remainingBreak = Math.max(0, targetBreakthrough - Math.max(oldFp, oldMaxFp));
    const creditedBreak = Math.min(breakGain, remainingBreak);

    const fillSec =
      oldMaxFp > 0
        ? (reg.balance.clock.meditate_fill_only_sec * fillUsed) / oldMaxFp
        : 0;
    const breakSec = (perCapSec * creditedBreak) / breakSpan;
    exactDeltaSec = fillSec + breakSec;

    state.player.fp += gain;
    if (state.player.fp >= targetBreakthrough) {
      const oldFullHp = derived.fullHp;
      state.player.maxfp = Math.min(derived.fullFp, state.player.maxfp + 1);
      state.player.fp = state.player.maxfp;
      applyFullHpGrowth(state, oldFullHp, reg);
      breakthrough = true;
    }
  } else {
    const actualAdded = Math.min(gain, Math.max(0, oldMaxFp - oldFp));
    state.player.fp = Math.min(oldMaxFp, oldFp + gain);
    exactDeltaSec =
      oldMaxFp > 0
        ? (reg.balance.clock.meditate_fill_only_sec * actualAdded) / oldMaxFp
        : 0;
    // V11-W1-D-01: Completing a refill at fullFp cap ends one_step cleanly without hitting a bottleneck warning.
    if (state.player.fp >= oldMaxFp) {
      breakthrough = true;
    }
  }

  accumulateCultivationTime(state, exactDeltaSec, reg);

  const summary =
    breakthrough && oldMaxFp < derived.fullFp
      ? `打坐修内完成：内力上限 ${oldMaxFp} → ${state.player.maxfp}，气血上限升至 ${state.player.fullHp}！`
      : breakthrough
        ? refillDoneMsg()
        : oldMaxFp < derived.fullFp
          ? `打坐聚气：已蓄 ${state.player.fp}/${targetBreakthrough}，满后上限 +1。`
          : `你运转【${forceSlot.activeSkill.name}】打坐回气，内力恢复至 ${state.player.fp}/${state.player.maxfp}。`;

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
  void reg;
  void options;
  return rejectCult('江湖武学专修内家真气，无道法冥思一脉。');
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

  const derived = derivePlayerStats(state.player, reg);
  const missingHp = state.player.maxhp - state.player.hp;
  if (missingHp <= 0) {
    return rejectCult(
      state.player.maxhp < derived.fullHp
        ? '外伤气血已满，吸气无法治愈内伤，请运功疗伤、吃金创药或去客栈休息。'
        : '当前气血已满，无需吸气补血。',
    );
  }
  if (state.player.fp <= 0) return rejectCult('内力枯竭，无法吸气补血（请先打坐聚气或赴客栈歇息）。');

  const [spentFp, recoveredHp] = computeInhaleOutcome(missingHp, state.player.fp, derived.slots.force.effectiveLevel);

  state.player.fp = Math.max(0, state.player.fp - spentFp);
  state.player.hp = Math.min(state.player.maxhp, state.player.hp + recoveredHp);
  syncPlayerDerivedCaps(state, reg);

  const injuryHint =
    state.player.maxhp < derived.fullHp
      ? `，尚余内伤（上限 ${state.player.maxhp}/${derived.fullHp}）`
      : '';
  const summary = `你深吸一口真气平复外伤，耗内力 ${spentFp}，气血回复 +${recoveredHp}（当前 ${state.player.hp}/${state.player.maxhp}${injuryHint}）。`;
  return okHeal(state, state.player.hp >= state.player.maxhp, summary, [
    { type: 'STAT_CHANGED', summary: `吸气回复气血 +${recoveredHp}` },
  ]);
}

/**
 * Out-of-combat internal injury Qi healing (STRICTLY forbidden during combat!).
 */
export function healInjuryInPlace(
  state: GameState,
  reg: ContentRegistry,
): CultivationTickOutcome {
  if (state.activeCombat) return rejectCult('激战正酣，不可运功疗伤！战中请用吸气回血或服药，脱战后再疗内伤。');

  const cfg = reg.balance.cultivation;
  const derived = derivePlayerStats(state.player, reg);
  const fpKfLv = derived.slots.force.effectiveLevel;

  if (state.player.maxhp >= derived.fullHp) return rejectCult('你并无内伤在身，无需运功疗伤。');
  if (fpKfLv < cfg.heal_min_force_lv) {
    return rejectCult(`内功修为不足（需 ≥ ${cfg.heal_min_force_lv} 级，当前 ${fpKfLv} 级；可先吃金创药或去客栈休息）。`);
  }
  if (state.player.maxfp < cfg.heal_min_maxfp) {
    return rejectCult(`内力上限不足（需 ≥ ${cfg.heal_min_maxfp}，当前 ${state.player.maxfp}；可吃金创药或去客栈休息）。`);
  }
  if (state.player.maxhp < Math.floor(derived.fullHp * cfg.heal_min_maxhp_ratio)) {
    return rejectCult('内伤过重（上限不足三成），无法自行运功疗伤，请快吃【金创药】或去客栈休息！');
  }
  if (state.player.fp < cfg.heal_min_fp) {
    return rejectCult(`当前内力不足（需 ≥ ${cfg.heal_min_fp}，现有 ${state.player.fp}，请先打坐聚气）。`);
  }

  const actual = applyHealInjuryTick(state, fpKfLv, derived.fullHp, cfg.heal_fp_cost, reg);
  const summary = `你盘膝运功逼出淤血，耗内力 ${cfg.heal_fp_cost}，内伤好转（血上限 +${actual}，当前 ${state.player.hp}/${state.player.maxhp}/${derived.fullHp}）。`;
  return okHeal(state, state.player.maxhp >= derived.fullHp, summary, [
    { type: 'STAT_CHANGED', summary: `运功疗伤 maxhp +${actual}` },
  ]);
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
  if (state.activeCombat) return rejectCult('战斗中无法一键恢复，请使用吸气或吃药。');

  const p = state.player;
  const d0 = derivePlayerStats(p, reg);

  // Boundary 1: Already full -> 0s early exit
  if (p.hp >= d0.fullHp && p.maxhp >= d0.fullHp && p.fp >= p.maxfp) {
    return rejectCult('你气血和内力均已全满，无需恢复。');
  }

  const curNode = reg.getNode(state.currentNodeId);
  const spot = curNode?.rest_spot ?? null;
  const restCdRem = Math.max(0, (state.restCooldownUntilSec ?? 0) - state.virtualTimeSec);
  const events: GameEvent[] = [];

  // Boundary 2: Uncooled inn -> direct inn rest
  if (spot === 'inn' && restCdRem === 0) {
    const restRes = executeRestAtSpotInPlace(state, 'inn', reg, events);
    return okHeal(state, true, restRes.narrations.join('\n') || '你在客栈休息片刻，气血、内伤与内力已全部回满。', events, false);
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
      const summary = `床榻休息完毕（耗时 ${formatIdleDurationZh(state.virtualTimeSec - startTimeSec)}）：气血与内力已全部恢复，现血 ${p.hp}/${p.maxhp} · 内 ${p.fp}/${p.maxfp}。`;
      return okHeal(state, true, summary, events);
    }
  }

  const cfg = reg.balance.cultivation;
  const forceSlot = d0.slots.force;
  const hasActiveSectForce = isActiveSectForce(forceSlot);
  const fpKfLv = forceSlot.effectiveLevel;

  // Boundary 5: Active sect force with maxfp === 0 (and nothing recovered via bed)
  if (!usedBedRest && hasActiveSectForce && p.maxfp === 0) {
    return rejectCult(
      p.maxhp < d0.fullHp
        ? '身负内伤且内力上限为 0，无法自行恢复，请先吃【金创药】或去客栈休息治好内伤。'
        : '尚未修出内力上限（当前上限为 0），请先在安全区「打坐修内」，或吃伤药/去客栈休息。',
    );
  }

  const inhaleOnce = (): void => {
    const [spent, rec] = computeInhaleOutcome(p.maxhp - p.hp, p.fp, fpKfLv);
    p.fp = Math.max(0, p.fp - spent);
    p.hp = Math.min(p.maxhp, p.hp + rec);
    syncPlayerDerivedCaps(state, reg);
  };

  const refillFp = (): boolean => meditateFpInPlace(state, reg, { mode: 'refill', silentLog: true }).accepted;

  // Boundaries 3, 4, 7: Tight inner-force recovery loop (heal injury -> inhale outer HP -> refill FP)
  for (let stepIdx = 0; stepIdx < MAX_RECOVER_STEPS; stepIdx += 1) {
    const prevHp = p.hp;
    const prevMaxHp = p.maxhp;
    const prevFp = p.fp;
    const prevTime = state.virtualTimeSec;
    const dCur = derivePlayerStats(p, reg);

    const canHealByForce =
      p.maxhp < dCur.fullHp &&
      fpKfLv >= cfg.heal_min_force_lv &&
      p.maxfp >= cfg.heal_min_maxfp &&
      p.maxhp >= Math.floor(dCur.fullHp * cfg.heal_min_maxhp_ratio);

    if (canHealByForce && p.fp >= cfg.heal_min_fp) {
      applyHealInjuryTick(state, fpKfLv, dCur.fullHp, cfg.heal_fp_cost, reg);
    } else if (canHealByForce && hasActiveSectForce && p.fp < p.maxfp && p.maxfp >= cfg.heal_min_fp) {
      if (!refillFp()) break;
    } else if (p.hp < p.maxhp && p.fp > 0) {
      inhaleOnce();
    } else if (hasActiveSectForce && p.maxfp > 0 && p.fp < p.maxfp) {
      if (!refillFp()) break;
    } else {
      break;
    }

    // Strict progress guard against zero-progress loop
    if (
      p.hp === prevHp &&
      p.maxhp === prevMaxHp &&
      p.fp === prevFp &&
      state.virtualTimeSec === prevTime
    ) {
      break;
    }
  }

  const dEnd = syncPlayerDerivedCaps(state, reg);
  const didRecover = usedBedRest || p.hp > startHp || p.maxhp > startMaxHp || p.fp > startFp;

  if (!didRecover) {
    let rejectReason: string;
    if (p.maxhp < dEnd.fullHp && p.maxhp < Math.floor(dEnd.fullHp * cfg.heal_min_maxhp_ratio)) {
      rejectReason = '内伤过重（上限不足三成），无法自行运功疗伤，请快吃【金创药】或去客栈休息。';
    } else if (
      p.maxhp < dEnd.fullHp &&
      (fpKfLv < cfg.heal_min_force_lv || p.maxfp < cfg.heal_min_maxfp)
    ) {
      rejectReason =
        spot === 'inn' && restCdRem > 0
          ? `客栈刚休息过（还需 ${restCdRem} 秒），且当前内功尚不足以自行疗伤，请吃【金创药】或稍候再歇。`
          : `内功修为不足（疗伤需内功修为 ≥ ${cfg.heal_min_force_lv} 级且内力上限 ≥ ${cfg.heal_min_maxfp}；可先吃【金创药】或去客栈休息）。`;
    } else if (!hasActiveSectForce && p.fp <= 0) {
      rejectReason = '尚未装配门派内功且当前内力已空，请先装配门派内功、吃药或去客栈休息。';
    } else if (!hasActiveSectForce && p.fp < p.maxfp) {
      rejectReason = '需先装配门派内功才能打坐回气，或去客栈休息/喝清水补内。';
    } else {
      rejectReason = '当前状态暂无法通过恢复进一步回血，请吃药或去客栈休息。';
    }
    return rejectCult(rejectReason);
  }

  const elapsedSec = state.virtualTimeSec - startTimeSec;
  const parts: string[] = [];
  if (p.maxhp > startMaxHp) parts.push(`内伤好转（血上限 +${p.maxhp - startMaxHp}）`);
  if (p.hp > startHp) parts.push(`气血 +${p.hp - startHp}`);
  if (p.fp > startFp) {
    parts.push(`内力 +${p.fp - startFp}`);
  } else if (p.fp < startFp) {
    parts.push(`耗内 ${startFp - p.fp}`);
  }
  const timeTag = elapsedSec > 0 ? `（耗时 ${formatIdleDurationZh(elapsedSec)}）` : '';
  const caveat =
    p.maxhp < dEnd.fullHp
      ? `；尚有内伤（${p.maxhp}/${dEnd.fullHp}），可吃金创药或去客栈休息`
      : '';
  const prefix = usedBedRest ? '床榻恢复完毕' : '恢复完毕';
  const summary = `${prefix}${timeTag}：${parts.join(' · ')}，现血 ${p.hp}/${p.maxhp} · 内 ${p.fp}/${p.maxfp}${caveat}。`;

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
    for (const npcId of node.npcs) {
      if (isNpcKilled(state, npcId)) continue;
      const npc = reg.getNpc(npcId);
      if (!npc || !evaluateCondition(state, npc.spawn_condition, reg)) continue;
      if (npc.teachable_skills.some((ts) => ts.skill_id === skillId)) {
        return { nodeName: node.name, npcName: npc.name };
      }
    }
  }
  return null;
}

function prepareStudyManualLevel(
  state: GameState,
  itemId: string,
  skillId: string | undefined,
  reg: ContentRegistry,
): LevelStepPrep {
  if (state.activeCombat) return '战斗中无法静心研读秘籍。';
  const hasItem = state.inventory.some((e) => e.itemId === itemId && e.quantity > 0);
  const itemDef = resolvePlayerItemDef(state.player, reg, itemId);
  if (!hasItem || !itemDef) return '行囊中未找到该秘籍。';
  const manualEntries = itemDef.manual_skills ?? [];
  if (manualEntries.length === 0) return `【${itemDef.name}】并非可研读的武学秘籍。`;
  const entry = skillId
    ? manualEntries.find((m) => m.skill_id === skillId)
    : manualEntries.length === 1
      ? manualEntries[0]
      : undefined;
  if (!entry) return `【${itemDef.name}】中未记载该门武学，请指明要研读的篇目。`;
  const skillDef = reg.getSkill(entry.skill_id);
  if (!skillDef) return '秘籍记载的武学数据缺失。';

  const litSkill = findLiteracySkillDef(reg);
  const minLit = Math.max(1, entry.min_literacy ?? 1);
  const curLit = litSkill ? (state.player.skills[litSkill.id]?.level ?? 0) : 0;
  if (curLit < minLit) {
    const litName = litSkill?.name ?? '读书识字';
    const litLoc = litSkill ? findSkillTeacherLocation(state, litSkill.id, reg) : null;
    const whereHint = litLoc ? `，可去${litLoc.nodeName}找${litLoc.npcName}学习` : '';
    return `研读【${itemDef.name}】需【${litName}】≥ ${minLit} 级（当前 ${curLit} 级${whereHint}）。`;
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
    `你的【${skillDef.name}】已研读至【${itemDef.name}】所载上限（${entry.max_level} 级）。`,
    '研习',
    reg,
  );
  if (gateErr) return gateErr;

  const learned = existing ?? { level: 0, progress: 0 };
  const derived = derivePlayerStats(state.player, reg);
  const isUnaffiliated =
    state.player.sectId === null || state.player.sectId === reg.naming.unaffiliated_sect_id;

  return [
    entry.skill_id,
    learned,
    (existing ? 0 : F_NEW) | F_AUTO | F_POT,
    0,
    derived.int,
    derived.luck,
    (bt, joinedNote) => {
      const core = bt
        ? `你细细研读【${itemDef.name}】，悟透【${skillDef.name}】要义，升至第 ${learned.level} 级！`
        : `你研读【${itemDef.name}】体悟【${skillDef.name}】${fmtSkillProg(learned)}。`;
      return joinedNote ? `${joinedNote}${core}` : core;
    },
    isUnaffiliated ? reg.naming.free_practitioner_sect_id : undefined,
  ];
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
  const stepsBudget = Math.max(1, Math.min(MAX_STUDY_TICKS, Math.floor(maxSteps ?? (mode ? MAX_STUDY_TICKS : 1))));
  if (!mode && stepsBudget <= 1) return studyManualInPlace(state, itemId, skillId, reg);

  const itemDef = resolvePlayerItemDef(state.player, reg, itemId);
  const targetSkillId =
    skillId ?? (itemDef?.manual_skills?.length === 1 ? itemDef.manual_skills[0]?.skill_id : undefined);
  const startLv = targetSkillId ? (state.player.skills[targetSkillId]?.level ?? 0) : 0;

  const [executed, anyBreakthrough, stoppedByCap, stopReason, , lastSummary, joinPrefix] = runSkillHotLoopInPlace(
    state,
    stepsBudget,
    mode === 'one_step',
    () => prepareStudyManualLevel(state, itemId, targetSkillId, reg),
    reg,
  );
  if (executed === 0) return rejectCult(stopReason ?? '无法研读该秘籍。');

  const capStop =
    (mode === 'until_stop' || (mode === 'one_step' && !anyBreakthrough)) && stoppedByCap
      ? BATCH_CAP_NOTICE
      : undefined;
  const rawStop = stopReason ?? capStop;
  const cleanStop = rawStop ? rawStop.trim().replace(/[。！!]+$/, '') : '';
  const skillName = targetSkillId ? (reg.getSkill(targetSkillId)?.name ?? targetSkillId) : '武功';
  const endLv = targetSkillId ? (state.player.skills[targetSkillId]?.level ?? startLv) : startLv;
  const summary =
    executed === 1 && !capStop
      ? lastSummary
      : endLv > startLv
        ? `${joinPrefix}研读【${itemDef?.name ?? itemId}】${executed} 次：【${skillName}】升至 ${endLv} 级（+${endLv - startLv} 级${cleanStop ? `；${cleanStop}` : ''}）。`
        : `${joinPrefix}研读【${itemDef?.name ?? itemId}】${executed} 次：【${skillName}】当前 ${endLv} 级${cleanStop ? `（${cleanStop}）` : ''}。`;
  return okCult(state, 'learn', summary, anyBreakthrough, false, anyBreakthrough || Boolean(joinPrefix));
}
