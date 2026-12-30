import type { ContentRegistry, SkillDef } from '@wuxia/content-schema';
import { advanceVirtualTime, formatIdleDurationZh } from './clock.js';
import { evaluateCondition, formatUnmetReason } from './conditions.js';
import { executeRestAtSpotInPlace } from './effects.js';
import { resolvePlayerItemDef } from './forge.js';
import {
  computeExpGateForSkillLevel,
  computeInhaleRecoveryCost,
  computeSkillUpgradeThreshold,
} from './formulas.js';
import { nextInt } from './prng.js';
import type { GameEvent, MeditateFpMode, TextBlock } from './protocol-types.js';
import type { GameState } from './state-types.js';
import {
  WEAPON_TYPE_LABELS_ZH,
  createTextBlock,
  isNpcKilled,
  pushRecentLog,
} from './state-utils.js';
import {
  autoEquipNewSkillIfSlotEmpty,
  derivePlayerStats,
  syncPlayerDerivedCaps,
} from './stats.js';

export const MAX_STUDY_TICKS = 20_000;
export const MAX_RECOVER_STEPS = 240;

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

export function learnSkillInPlace(
  state: GameState,
  npcId: string,
  skillId: string,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  if (state.activeCombat) {
    return {
      accepted: false,
      rejectReason: '战斗中无法请教武学。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  const node = reg.getNode(state.currentNodeId);
  const npc = reg.getNpc(npcId);
  if (!node || !npc || !node.npcs.includes(npcId) || isNpcKilled(state, npcId)) {
    return {
      accepted: false,
      rejectReason: '此处并无此位师长可请教。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  const teachEntry = npc.teachable_skills.find((t) => t.skill_id === skillId);
  const skillDef = reg.getSkill(skillId);
  if (!teachEntry || !skillDef) {
    return {
      accepted: false,
      rejectReason: `【${npc.name}】并不传授该门技艺。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (teachEntry.condition && !evaluateCondition(state, teachEntry.condition, reg)) {
    const reason = formatUnmetReason(state, teachEntry.condition, reg) ?? '尚不满足请教条件。';
    return {
      accepted: false,
      rejectReason: reason,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.potential < 1) {
    return {
      accepted: false,
      rejectReason: '潜能不足，请先历练积累潜能。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  let learned = state.player.skills[skillId];
  const isNewSkill = !learned;
  if (!learned) {
    if (Object.keys(state.player.skills).length >= reg.balance.character.max_learned_skills) {
      return {
        accepted: false,
        rejectReason: `已学武功已达上限（${reg.balance.character.max_learned_skills} 门），无法再学新武功。`,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    learned = { level: 0, progress: 0 };
  }

  if (learned.level >= teachEntry.max_level || learned.level >= reg.balance.character.max_skill_level) {
    return {
      accepted: false,
      rejectReason: `你的【${skillDef.name}】已达【${npc.name}】所能传授的上限（${teachEntry.max_level} 级）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  // Experience gate: exp >= floor(lv^3 / 10) for non-knowledge skills
  if (skillDef.slot_category !== 'knowledge') {
    const expRequired = computeExpGateForSkillLevel(learned.level);
    if (state.player.exp < expRequired) {
      return {
        accepted: false,
        rejectReason: `实战经验不足（【${skillDef.name}】升级需实战经验 ≥ ${expRequired}，当前 ${state.player.exp}）。`,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
  }

  // Literacy tiered tuition check (supports per_tick default for anping-demo & per_level for wuxia-world)
  const tuitionCheck = computeLearnTuitionCost(state, skillDef, reg);
  const tuitionPaid = tuitionCheck.goldCost;
  const shouldMarkTuitionLevel = tuitionCheck.shouldMarkTuitionLevel;
  if (tuitionPaid > 0 && state.player.gold < tuitionPaid) {
    return {
      accepted: false,
      rejectReason: `学费银两不足（当前等级需 ${tuitionPaid} 两，现有 ${state.player.gold} 两）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  if (isNewSkill) {
    state.player.skills[skillId] = learned;
  }
  if (tuitionPaid > 0) {
    state.player.gold -= tuitionPaid;
  }
  if (shouldMarkTuitionLevel) {
    learned.tuitionPaidLevel = learned.level;
  }

  const derived = derivePlayerStats(state.player, reg);
  state.player.potential -= 1;

  const rInt = nextInt(state.rngState, Math.max(1, derived.int));
  state.rngState = rInt.next;
  const rLuc = nextInt(state.rngState, Math.max(1, Math.floor(derived.luck / 5) + 1));
  state.rngState = rLuc.next;

  const gain = Math.max(1, Math.floor((Math.floor(derived.int / 2) + rInt.value) / 2) + rLuc.value);
  const oldProgress = learned.progress;
  const oldLevel = learned.level;
  const threshold = computeSkillUpgradeThreshold(oldLevel);
  const exactDeltaSec = computeSkillProgressTimeSec(
    oldProgress,
    gain,
    oldLevel,
    reg.balance.clock.cultivation_level_sec,
  );

  learned.progress += gain;
  let breakthrough = false;

  if (learned.progress >= threshold) {
    learned.progress -= threshold;
    learned.level += 1;
    breakthrough = true;
    // QoL-1: First 0 -> 1 breakthrough on a special skill auto-equips into empty slot.
    if (oldLevel === 0 && learned.level >= 1) {
      autoEquipNewSkillIfSlotEmpty(state, skillId, reg);
    }
  }

  accumulateCultivationTime(state, exactDeltaSec, reg);

  const tuitionNote = tuitionPaid > 0 ? `，付学费 ${tuitionPaid} 两` : '';
  const summary = breakthrough
    ? `你向【${npc.name}】学武【${skillDef.name}】${tuitionNote}，豁然开朗，升至第 ${learned.level} 级！`
    : `你向【${npc.name}】学武【${skillDef.name}】${tuitionNote}，颇有所得（${learned.level} 级，进度 ${learned.progress}/${computeSkillUpgradeThreshold(learned.level)}）。`;

  if (!options?.silentLog) {
    pushRecentLog(state, summary);
  }
  const events: GameEvent[] = [
    { type: 'CULTIVATION_PROGRESS', kind: 'learn', summary, breakthrough },
  ];
  const textBlocks: TextBlock[] = [
    createTextBlock(state, 'system_notice', [{ kind: breakthrough ? 'emphasis' : 'plain', text: summary }]),
  ];
  return { accepted: true, breakthrough, summary, events, textBlocks };
}

export function practiceSkillInPlace(
  state: GameState,
  skillId: string,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  if (state.activeCombat) {
    return {
      accepted: false,
      rejectReason: '战斗中无法演练武学。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  const skillDef = reg.getSkill(skillId);
  const learned = state.player.skills[skillId];
  if (!skillDef || !learned) {
    return {
      accepted: false,
      rejectReason: '尚未习得该武学，无法练功。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (!skillDef.practice_constraints.allow_practice || skillDef.is_basic) {
    return {
      accepted: false,
      rejectReason: `【${skillDef.name}】无法自行练习，需找师父学。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const derived = derivePlayerStats(state.player, reg);
  if (skillDef.practice_constraints.require_no_internal_injury && state.player.maxhp < derived.fullHp) {
    return {
      accepted: false,
      rejectReason: '身负内伤，强行练功恐走火入魔，请先运功疗伤或服药痊愈。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  // Weapon match constraint
  if (skillDef.slot_category === 'weapon') {
    if (!derived.hasWeapon || derived.weaponType !== skillDef.weapon_type) {
      const wLabel = skillDef.weapon_type ? (WEAPON_TYPE_LABELS_ZH[skillDef.weapon_type] ?? '对应') : '对应';
      return {
        accepted: false,
        rejectReason: `演练【${skillDef.name}】需先去「行囊」装备${wLabel}类兵器。`,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
  }

  // Basic skill level cap
  if (skillDef.required_basic) {
    const basicLv = state.player.skills[skillDef.required_basic]?.level ?? 0;
    if (learned.level >= basicLv) {
      const basicName = reg.getSkill(skillDef.required_basic)?.name ?? '对应基本功';
      return {
        accepted: false,
        rejectReason: `【${skillDef.name}】不能超过【${basicName}】（${basicLv} 级），请先学基本功。`,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
  }

  if (learned.level >= reg.balance.character.max_skill_level) {
    return {
      accepted: false,
      rejectReason: `【${skillDef.name}】已满级（${reg.balance.character.max_skill_level} 级）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const expRequired = computeExpGateForSkillLevel(learned.level);
  if (state.player.exp < expRequired) {
    return {
      accepted: false,
      rejectReason: `实战经验不足（需 ≥ ${expRequired}，当前 ${state.player.exp}）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  // Max FP gate: maxfp >= eff_lv * practice_maxfp_per_eff_lv
  const reqBasicLv = skillDef.required_basic ? (state.player.skills[skillDef.required_basic]?.level ?? 0) : 0;
  const effLv = Math.floor(reqBasicLv / 2) + learned.level;
  const requiredMaxFp = effLv * skillDef.practice_constraints.require_maxfp_ratio;
  if (state.player.maxfp < requiredMaxFp) {
    return {
      accepted: false,
      rejectReason: `内力上限不足（演练需 ≥ ${requiredMaxFp}，当前 ${state.player.maxfp}；可点「休整→打坐修内」提升，或找师父用潜能学）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const rInt = nextInt(state.rngState, Math.max(1, derived.int));
  state.rngState = rInt.next;
  const gain = Math.max(1, Math.floor(derived.int / 3) + Math.floor(rInt.value / 2) + 1);
  const oldProgress = learned.progress;
  const oldLevel = learned.level;
  const threshold = computeSkillUpgradeThreshold(oldLevel);
  const exactDeltaSec = computeSkillProgressTimeSec(
    oldProgress,
    gain,
    oldLevel,
    reg.balance.clock.cultivation_level_sec,
  );

  learned.progress += gain;
  let breakthrough = false;
  if (learned.progress >= threshold) {
    learned.progress -= threshold;
    learned.level += 1;
    breakthrough = true;
    // QoL-1: First 0 -> 1 breakthrough on a special skill auto-equips into empty slot.
    if (oldLevel === 0 && learned.level >= 1) {
      autoEquipNewSkillIfSlotEmpty(state, skillId, reg);
    }
  }

  accumulateCultivationTime(state, exactDeltaSec, reg);

  const summary = breakthrough
    ? `你反复拆解演练【${skillDef.name}】，招意贯通，突破至第 ${learned.level} 级！`
    : `你潜心演练【${skillDef.name}】（${learned.level} 级，进度 ${learned.progress}/${computeSkillUpgradeThreshold(learned.level)}）。`;

  if (!options?.silentLog) {
    pushRecentLog(state, summary);
  }
  return {
    accepted: true,
    breakthrough,
    summary,
    events: [{ type: 'CULTIVATION_PROGRESS', kind: 'practice', summary, breakthrough }],
    textBlocks: [
      createTextBlock(state, 'system_notice', [{ kind: breakthrough ? 'emphasis' : 'plain', text: summary }]),
    ],
  };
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
  if (state.activeCombat) {
    return {
      accepted: false,
      rejectReason: '战斗中无法静心速练武学。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  const skillDef = reg.getSkill(skillId);
  const learned = state.player.skills[skillId];
  if (!skillDef || !learned || learned.level < 1) {
    return {
      accepted: false,
      rejectReason: '尚未习得该武学，无法用潜能速练。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  // Hard lock: allow_practice === true && !is_basic
  if (!skillDef.practice_constraints.allow_practice || skillDef.is_basic) {
    return {
      accepted: false,
      rejectReason: `【${skillDef.name}】无法自行练习，需找师父学。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (skillDef.required_basic) {
    const basicLv = state.player.skills[skillDef.required_basic]?.level ?? 0;
    if (learned.level >= basicLv) {
      const basicName = reg.getSkill(skillDef.required_basic)?.name ?? '对应基本功';
      return {
        accepted: false,
        rejectReason: `【${skillDef.name}】不能超过【${basicName}】（${basicLv} 级），请先学基本功。`,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
  }
  if (learned.level >= reg.balance.character.max_skill_level) {
    return {
      accepted: false,
      rejectReason: `【${skillDef.name}】已满级（${reg.balance.character.max_skill_level} 级）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  const expRequired = computeExpGateForSkillLevel(learned.level);
  if (state.player.exp < expRequired) {
    return {
      accepted: false,
      rejectReason: `实战经验不足（需 ≥ ${expRequired}，当前 ${state.player.exp}）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.potential < 1) {
    return {
      accepted: false,
      rejectReason: '潜能不足，请先历练或挂机积累潜能。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const derived = derivePlayerStats(state.player, reg);
  state.player.potential -= 1;

  const rInt = nextInt(state.rngState, Math.max(1, derived.int));
  state.rngState = rInt.next;
  const rLuc = nextInt(state.rngState, Math.max(1, Math.floor(derived.luck / 5) + 1));
  state.rngState = rLuc.next;

  const gain = Math.max(1, Math.floor((Math.floor(derived.int / 2) + rInt.value) / 2) + rLuc.value);
  const oldProgress = learned.progress;
  const oldLevel = learned.level;
  const threshold = computeSkillUpgradeThreshold(oldLevel);
  const exactDeltaSec = computeSkillProgressTimeSec(
    oldProgress,
    gain,
    oldLevel,
    reg.balance.clock.cultivation_level_sec,
  );

  learned.progress += gain;
  let breakthrough = false;
  if (learned.progress >= threshold) {
    learned.progress -= threshold;
    learned.level += 1;
    breakthrough = true;
  }

  accumulateCultivationTime(state, exactDeltaSec, reg);

  const summary = breakthrough
    ? `你用潜能速练【${skillDef.name}】，融会贯通，升至第 ${learned.level} 级！`
    : `你用潜能速练【${skillDef.name}】（${learned.level} 级，进度 ${learned.progress}/${computeSkillUpgradeThreshold(learned.level)}）。`;

  if (!options?.silentLog) {
    pushRecentLog(state, summary);
  }
  return {
    accepted: true,
    breakthrough,
    summary,
    events: [{ type: 'CULTIVATION_PROGRESS', kind: 'study_pot', summary, breakthrough }],
    textBlocks: [
      createTextBlock(state, 'system_notice', [{ kind: breakthrough ? 'emphasis' : 'plain', text: summary }]),
    ],
  };
}

export function studyPotSkillCommandInPlace(
  state: GameState,
  skillId: string,
  maxSteps: number | undefined,
  reg: ContentRegistry,
): CultivationTickOutcome {
  const stepsBudget = Math.max(1, Math.min(MAX_STUDY_TICKS, Math.floor(maxSteps ?? 1)));
  if (stepsBudget <= 1) {
    return studyPotSkillInPlace(state, skillId, reg);
  }

  const startLv = state.player.skills[skillId]?.level ?? 0;
  let executed = 0;
  let anyBreakthrough = false;
  let lastSummary = '';
  let stopReason: string | undefined;

  for (let i = 0; i < stepsBudget; i += 1) {
    const tick = studyPotSkillInPlace(state, skillId, reg, { silentLog: true });
    if (!tick.accepted) {
      stopReason = tick.rejectReason;
      break;
    }
    executed += 1;
    if (tick.breakthrough) anyBreakthrough = true;
    lastSummary = tick.summary;
  }

  if (executed === 0) {
    return {
      accepted: false,
      rejectReason: stopReason ?? '无法用潜能速练该武学。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const skillName = reg.getSkill(skillId)?.name ?? skillId;
  const endLv = state.player.skills[skillId]?.level ?? startLv;
  const summary =
    executed === 1
      ? lastSummary
      : endLv > startLv
        ? `潜能速练【${skillName}】${executed} 次：升至第 ${endLv} 级（+${endLv - startLv} 级）${stopReason ? `（随后停止：${stopReason}）` : ''}。`
        : `潜能速练【${skillName}】${executed} 次（当前第 ${endLv} 级）${stopReason ? `（随后停止：${stopReason}）` : ''}。`;
  pushRecentLog(state, summary);
  return {
    accepted: true,
    breakthrough: anyBreakthrough,
    summary,
    events: [{ type: 'CULTIVATION_PROGRESS', kind: 'study_pot', summary, breakthrough: anyBreakthrough }],
    textBlocks: [
      createTextBlock(state, 'system_notice', [{ kind: anyBreakthrough ? 'emphasis' : 'plain', text: summary }]),
    ],
  };
}

export function meditateFpInPlace(
  state: GameState,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  if (state.activeCombat) {
    return {
      accepted: false,
      rejectReason: '战斗中无法盘膝打坐。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const derived = derivePlayerStats(state.player, reg);
  const forceSlot = derived.slots.force;
  if (!forceSlot.activeSkill || forceSlot.activeSkill.is_basic || forceSlot.specialLevel <= 0) {
    return {
      accepted: false,
      rejectReason: '需先习得并装配一门内功心法（仅学基本内功无法打坐）。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const mode: MeditateFpMode = options?.mode ?? 'breakthrough';

  // Mode 1: 'refill' — ALWAYS 0 potential, works anywhere even while injured; refills fp -> maxfp only.
  if (mode === 'refill') {
    if (state.player.maxfp <= 0) {
      return {
        accepted: false,
        rejectReason: '尚未修出内力上限（当前上限为 0），请先在安全区「打坐修内」。',
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    if (state.player.fp >= state.player.maxfp) {
      return {
        accepted: false,
        rejectReason: `当前内力已满（${state.player.fp}/${state.player.maxfp}），无需回气。`,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    const missing = state.player.maxfp - state.player.fp;
    const exactDeltaSec = (reg.balance.clock.meditate_fill_only_sec * missing) / state.player.maxfp;
    state.player.fp = state.player.maxfp;
    accumulateCultivationTime(state, exactDeltaSec, reg);
    const summary = `你运转【${forceSlot.activeSkill.name}】打坐回气，内力已回满至 ${state.player.fp}/${state.player.maxfp}。`;
    if (!options?.silentLog) {
      pushRecentLog(state, summary);
    }
    return {
      accepted: true,
      breakthrough: true,
      summary,
      events: [{ type: 'CULTIVATION_PROGRESS', kind: 'meditate_fp', summary, breakthrough: true }],
      textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: summary }])],
    };
  }

  if (derived.fullFp <= 0) {
    return {
      accepted: false,
      rejectReason: '当前内功等级尚浅，暂无可提升的内力上限。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  // Mode 2: 'condense' — Emergency universal potential condense (wilderness/injured allowed, 0s time)
  if (mode === 'condense') {
    if (state.player.maxfp >= derived.fullFp) {
      const rejectReason =
        state.player.maxfp > derived.fullFp
          ? `当前所配心法极限为 ${derived.fullFp}（已修内力 ${state.player.maxfp}），暂无法借此心法继续提升。`
          : `当前内力上限已达修为上限（${state.player.maxfp}/${derived.fullFp}），请先升级内功或积累实战经验。`;
      return {
        accepted: false,
        rejectReason,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    if (state.player.potential < 1) {
      return {
        accepted: false,
        rejectReason: '潜能不足，无法潜能修内（回安全区且无内伤可免费打坐修内）。',
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    state.player.potential -= 1;
    const perPot = Math.max(3, Math.floor(derived.bon / 7));
    const oldFullHp = derived.fullHp;
    const oldMaxFp = state.player.maxfp;
    state.player.maxfp = Math.min(derived.fullFp, state.player.maxfp + perPot);
    const actualGain = state.player.maxfp - oldMaxFp;
    state.player.fp = Math.max(state.player.fp, state.player.maxfp);

    const newFullHp = derivePlayerStats(state.player, reg).fullHp;
    const hpGrowth = Math.max(0, newFullHp - oldFullHp);
    if (hpGrowth > 0) {
      state.player.fullHp = newFullHp;
      state.player.maxhp = Math.min(newFullHp, state.player.maxhp + hpGrowth);
      state.player.hp = Math.min(state.player.maxhp, state.player.hp + hpGrowth);
    }
    syncPlayerDerivedCaps(state, reg);

    const summary = `潜能修内完成：消耗 1 点潜能，内力上限 +${actualGain}（${oldMaxFp} → ${state.player.maxfp}），气血上限升至 ${state.player.fullHp}！`;
    if (!options?.silentLog) {
      pushRecentLog(state, summary);
    }
    return {
      accepted: true,
      breakthrough: true,
      summary,
      events: [{ type: 'CULTIVATION_PROGRESS', kind: 'meditate_fp', summary, breakthrough: true }],
      textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: summary }])],
    };
  }

  // Mode 3: 'breakthrough' (default) — 0-potential atomic step
  if (state.player.maxfp >= derived.fullFp && state.player.fp >= state.player.maxfp) {
    const rejectReason =
      state.player.maxfp > derived.fullFp
        ? `当前所配心法极限为 ${derived.fullFp}（已修内力 ${state.player.maxfp}），暂无法借此心法继续提升。`
        : `当前内力已达修为上限（${state.player.maxfp}/${derived.fullFp}），请先升级内功或积累实战经验。`;
    return {
      accepted: false,
      rejectReason,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  if (state.player.maxfp < derived.fullFp) {
    const curNode = reg.getNode(state.currentNodeId);
    if (!curNode?.safe_zone) {
      return {
        accepted: false,
        rejectReason: '此地非安全区，无法免费打坐修内（请先回安全区再免费打坐）。',
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    if (state.player.maxhp < derived.fullHp) {
      return {
        accepted: false,
        rejectReason: '身负内伤，无法免费打坐修内（请先疗伤、吃金创药或去客栈休息）。',
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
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
      const newFullHp = derivePlayerStats(state.player, reg).fullHp;
      const hpGrowth = Math.max(0, newFullHp - oldFullHp);
      if (hpGrowth > 0) {
        state.player.fullHp = newFullHp;
        state.player.maxhp = Math.min(newFullHp, state.player.maxhp + hpGrowth);
        state.player.hp = Math.min(state.player.maxhp, state.player.hp + hpGrowth);
      }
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

  let summary: string;
  if (breakthrough && oldMaxFp < derived.fullFp) {
    summary = `打坐修内完成：内力上限 ${oldMaxFp} → ${state.player.maxfp}，气血上限升至 ${state.player.fullHp}！`;
  } else if (breakthrough) {
    summary = `你运转【${forceSlot.activeSkill.name}】打坐回气，内力已回满至 ${state.player.fp}/${state.player.maxfp}。`;
  } else if (oldMaxFp < derived.fullFp) {
    summary = `打坐聚气：已蓄 ${state.player.fp}/${targetBreakthrough}，满后上限 +1。`;
  } else {
    summary = `你运转【${forceSlot.activeSkill.name}】打坐回气，内力恢复至 ${state.player.fp}/${state.player.maxfp}。`;
  }

  if (!options?.silentLog) {
    pushRecentLog(state, summary);
  }
  return {
    accepted: true,
    breakthrough,
    summary,
    events: [{ type: 'CULTIVATION_PROGRESS', kind: 'meditate_fp', summary, breakthrough }],
    textBlocks: [
      createTextBlock(state, 'system_notice', [{ kind: breakthrough ? 'emphasis' : 'plain', text: summary }]),
    ],
  };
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
  return {
    accepted: false,
    rejectReason: '江湖武学专修内家真气，无道法冥思一脉。',
    breakthrough: false,
    summary: '',
    events: [],
    textBlocks: [],
  };
}

/**
 * AUD-04: Out-of-combat Qi inhale (RECOVER_HP): recovers outer HP up to maxhp using inner FP.
 * Supports partial recovery when 0 < fp < fullCost; NEVER heals internal injury (maxhp).
 */
export function recoverHpOutOfCombatInPlace(
  state: GameState,
  reg: ContentRegistry,
): CultivationTickOutcome {
  if (state.activeCombat) {
    return {
      accepted: false,
      rejectReason: '战斗中请使用战内吸气指令。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const derived = derivePlayerStats(state.player, reg);
  const missingHp = state.player.maxhp - state.player.hp;
  if (missingHp <= 0) {
    return {
      accepted: false,
      rejectReason:
        state.player.maxhp < derived.fullHp
          ? '外伤气血已满，吸气无法治愈内伤，请运功疗伤、吃金创药或去客栈休息。'
          : '当前气血已满，无需吸气补血。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.fp <= 0) {
    return {
      accepted: false,
      rejectReason: '内力枯竭，无法吸气补血（请先打坐聚气或赴客栈歇息）。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const fpKfLv = derived.slots.force.effectiveLevel;
  const fullCost = computeInhaleRecoveryCost(missingHp, fpKfLv);
  let recoveredHp: number;
  let spentFp: number;
  if (state.player.fp >= fullCost) {
    recoveredHp = missingHp;
    spentFp = fullCost;
  } else {
    spentFp = state.player.fp;
    recoveredHp = Math.max(
      1,
      Math.min(missingHp, Math.floor((missingHp * spentFp) / Math.max(1, fullCost))),
    );
  }

  state.player.fp = Math.max(0, state.player.fp - spentFp);
  state.player.hp = Math.min(state.player.maxhp, state.player.hp + recoveredHp);
  syncPlayerDerivedCaps(state, reg);

  const injuryHint =
    state.player.maxhp < derived.fullHp
      ? `，尚余内伤（上限 ${state.player.maxhp}/${derived.fullHp}）`
      : '';
  const summary = `你深吸一口真气平复外伤，耗内力 ${spentFp}，气血回复 +${recoveredHp}（当前 ${state.player.hp}/${state.player.maxhp}${injuryHint}）。`;
  pushRecentLog(state, summary);

  return {
    accepted: true,
    breakthrough: state.player.hp >= state.player.maxhp,
    summary,
    events: [{ type: 'STAT_CHANGED', summary: `吸气回复气血 +${recoveredHp}` }],
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'heal', text: summary }])],
  };
}

/**
 * Out-of-combat internal injury Qi healing (STRICTLY forbidden during combat!).
 */
export function healInjuryInPlace(
  state: GameState,
  reg: ContentRegistry,
): CultivationTickOutcome {
  if (state.activeCombat) {
    return {
      accepted: false,
      rejectReason: '激战正酣，不可运功疗伤！战中请用吸气回血或服药，脱战后再疗内伤。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const cfg = reg.balance.cultivation;
  const derived = derivePlayerStats(state.player, reg);
  const fpKfLv = derived.slots.force.effectiveLevel;

  if (state.player.maxhp >= derived.fullHp) {
    return {
      accepted: false,
      rejectReason: '你并无内伤在身，无需运功疗伤。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (fpKfLv < cfg.heal_min_force_lv) {
    return {
      accepted: false,
      rejectReason: `内功修为不足（需 ≥ ${cfg.heal_min_force_lv} 级，当前 ${fpKfLv} 级；可先吃金创药或去客栈休息）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.maxfp < cfg.heal_min_maxfp) {
    return {
      accepted: false,
      rejectReason: `内力上限不足（需 ≥ ${cfg.heal_min_maxfp}，当前 ${state.player.maxfp}；可吃金创药或去客栈休息）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.maxhp < Math.floor(derived.fullHp * cfg.heal_min_maxhp_ratio)) {
    return {
      accepted: false,
      rejectReason: '内伤过重（上限不足三成），无法自行运功疗伤，请快吃【金创药】或去客栈休息！',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.fp < cfg.heal_min_fp) {
    return {
      accepted: false,
      rejectReason: `当前内力不足（需 ≥ ${cfg.heal_min_fp}，现有 ${state.player.fp}，请先打坐聚气）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  state.player.fp = Math.max(0, state.player.fp - cfg.heal_fp_cost);
  const recover = 10 + Math.floor(fpKfLv / 5);
  const before = state.player.maxhp;
  state.player.maxhp = Math.min(derived.fullHp, state.player.maxhp + recover);
  state.player.hp = Math.min(state.player.maxhp, state.player.hp + recover);
  const actual = state.player.maxhp - before;

  syncPlayerDerivedCaps(state, reg);
  const summary = `你盘膝运功逼出淤血，耗内力 ${cfg.heal_fp_cost}，内伤好转（血上限 +${actual}，当前 ${state.player.hp}/${state.player.maxhp}/${derived.fullHp}）。`;
  pushRecentLog(state, summary);

  return {
    accepted: true,
    breakthrough: state.player.maxhp >= derived.fullHp,
    summary,
    events: [{ type: 'STAT_CHANGED', summary: `运功疗伤 maxhp +${actual}` }],
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'heal', text: summary }])],
  };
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
  if (state.activeCombat) {
    return {
      accepted: false,
      rejectReason: '战斗中无法一键恢复，请使用吸气或吃药。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const p = state.player;
  const d0 = derivePlayerStats(p, reg);

  // Boundary 1: Already full -> 0s early exit
  if (p.hp >= d0.fullHp && p.maxhp >= d0.fullHp && p.fp >= p.maxfp) {
    return {
      accepted: false,
      rejectReason: '你气血和内力均已全满，无需恢复。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const curNode = reg.getNode(state.currentNodeId);
  const spot = curNode?.rest_spot ?? null;
  const restCdRem = Math.max(0, (state.restCooldownUntilSec ?? 0) - state.virtualTimeSec);
  const events: GameEvent[] = [];

  // Boundary 2: Uncooled inn -> direct inn rest
  if (spot === 'inn' && restCdRem === 0) {
    const restRes = executeRestAtSpotInPlace(state, 'inn', reg, events);
    const summary = restRes.narrations.join('\n') || '你在客栈休息片刻，气血、内伤与内力已全部回满。';
    return {
      accepted: true,
      breakthrough: true,
      summary,
      events,
      textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'heal', text: summary }])],
    };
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
      const elapsedSec = state.virtualTimeSec - startTimeSec;
      const summary = `床榻休息完毕（耗时 ${formatIdleDurationZh(elapsedSec)}）：气血与内力已全部恢复，现血 ${p.hp}/${p.maxhp} · 内 ${p.fp}/${p.maxfp}。`;
      pushRecentLog(state, summary);
      return {
        accepted: true,
        breakthrough: true,
        summary,
        events,
        textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'heal', text: summary }])],
      };
    }
  }

  const cfg = reg.balance.cultivation;
  const forceSlot = d0.slots.force;
  const hasActiveSectForce = Boolean(
    forceSlot.activeSkill && !forceSlot.activeSkill.is_basic && forceSlot.specialLevel > 0,
  );
  const fpKfLv = forceSlot.effectiveLevel;

  // Boundary 5: Active sect force with maxfp === 0 (and nothing recovered via bed)
  if (!usedBedRest && hasActiveSectForce && p.maxfp === 0) {
    const rejectReason =
      p.maxhp < d0.fullHp
        ? '身负内伤且内力上限为 0，无法自行恢复，请先吃【金创药】或去客栈休息治好内伤。'
        : '尚未修出内力上限（当前上限为 0），请先在安全区「打坐修内」，或吃伤药/去客栈休息。';
    return {
      accepted: false,
      rejectReason,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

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

    if (canHealByForce) {
      if (p.fp >= cfg.heal_min_fp) {
        p.fp = Math.max(0, p.fp - cfg.heal_fp_cost);
        const recover = 10 + Math.floor(fpKfLv / 5);
        p.maxhp = Math.min(dCur.fullHp, p.maxhp + recover);
        p.hp = Math.min(p.maxhp, p.hp + recover);
        syncPlayerDerivedCaps(state, reg);
      } else if (hasActiveSectForce && p.fp < p.maxfp && p.maxfp >= cfg.heal_min_fp) {
        const ref = meditateFpInPlace(state, reg, { mode: 'refill', silentLog: true });
        if (!ref.accepted) break;
      } else {
        // Cannot heal internal injury further; still try outer HP inhale or FP refill below
        if (p.hp < p.maxhp && p.fp > 0) {
          const missing = p.maxhp - p.hp;
          const fullCost = computeInhaleRecoveryCost(missing, fpKfLv);
          const spent = Math.min(p.fp, fullCost);
          const rec =
            p.fp >= fullCost
              ? missing
              : Math.max(1, Math.min(missing, Math.floor((missing * spent) / Math.max(1, fullCost))));
          p.fp = Math.max(0, p.fp - spent);
          p.hp = Math.min(p.maxhp, p.hp + rec);
          syncPlayerDerivedCaps(state, reg);
        } else if (hasActiveSectForce && p.fp < p.maxfp && p.maxfp > 0) {
          const ref = meditateFpInPlace(state, reg, { mode: 'refill', silentLog: true });
          if (!ref.accepted) break;
        } else {
          break;
        }
      }
    } else if (p.hp < p.maxhp) {
      if (p.fp > 0) {
        const missing = p.maxhp - p.hp;
        const fullCost = computeInhaleRecoveryCost(missing, fpKfLv);
        const spent = Math.min(p.fp, fullCost);
        const rec =
          p.fp >= fullCost
            ? missing
            : Math.max(1, Math.min(missing, Math.floor((missing * spent) / Math.max(1, fullCost))));
        p.fp = Math.max(0, p.fp - spent);
        p.hp = Math.min(p.maxhp, p.hp + rec);
        syncPlayerDerivedCaps(state, reg);
      } else if (hasActiveSectForce && p.maxfp > 0) {
        const ref = meditateFpInPlace(state, reg, { mode: 'refill', silentLog: true });
        if (!ref.accepted) break;
      } else {
        break;
      }
    } else if (hasActiveSectForce && p.maxfp > 0 && p.fp < p.maxfp) {
      const ref = meditateFpInPlace(state, reg, { mode: 'refill', silentLog: true });
      if (!ref.accepted) break;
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
      rejectReason = '尚未装配内功心法且当前内力已空，请先装配内功心法、吃药或去客栈休息。';
    } else if (!hasActiveSectForce && p.fp < p.maxfp) {
      rejectReason = '需先装配内功心法才能打坐回气，或去客栈休息/喝清水补内。';
    } else {
      rejectReason = '当前状态暂无法通过恢复进一步回血，请吃药或去客栈休息。';
    }
    return {
      accepted: false,
      rejectReason,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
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

  pushRecentLog(state, summary);
  events.push({ type: 'STAT_CHANGED', summary: parts.join(' · ') || '恢复完毕' });
  const fullyRecovered = p.hp >= dEnd.fullHp && p.maxhp >= dEnd.fullHp && p.fp >= p.maxfp;
  return {
    accepted: true,
    breakthrough: fullyRecovered,
    summary,
    events,
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'heal', text: summary }])],
  };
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

/**
 * Single-step manual reading (`STUDY_MANUAL`):
 * - Verifies item ownership & manual_skills entry, literacy >= min_literacy (default 1), and optional condition.
 * - If player is unaffiliated (`sectId == null || sectId == unaffiliated_sect_id`), automatically joins
 *   `reg.naming.free_practitioner_sect_id` on first study!
 * - Reuses the exact `learnSkillInPlace` potential + int + luck progress formula.
 */
export function studyManualInPlace(
  state: GameState,
  itemId: string,
  skillId: string | undefined,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  if (state.activeCombat) {
    return {
      accepted: false,
      rejectReason: '战斗中无法静心研读秘籍。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  const hasItem = state.inventory.some((e) => e.itemId === itemId && e.quantity > 0);
  const itemDef = resolvePlayerItemDef(state.player, reg, itemId);
  if (!hasItem || !itemDef) {
    return {
      accepted: false,
      rejectReason: '行囊中未找到该秘籍。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  const manualEntries = itemDef.manual_skills ?? [];
  if (manualEntries.length === 0) {
    return {
      accepted: false,
      rejectReason: `【${itemDef.name}】并非可研读的武学秘籍。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  const entry = skillId
    ? manualEntries.find((m) => m.skill_id === skillId)
    : manualEntries.length === 1
      ? manualEntries[0]
      : undefined;
  if (!entry) {
    return {
      accepted: false,
      rejectReason: `【${itemDef.name}】中未记载该门武学，请指明要研读的篇目。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  const skillDef = reg.getSkill(entry.skill_id);
  if (!skillDef) {
    return {
      accepted: false,
      rejectReason: '秘籍记载的武学数据缺失。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const litSkill = findLiteracySkillDef(reg);
  const minLit = Math.max(1, entry.min_literacy ?? 1);
  const curLit = litSkill ? (state.player.skills[litSkill.id]?.level ?? 0) : 0;
  if (curLit < minLit) {
    const litName = litSkill?.name ?? '读书识字';
    const litLoc = litSkill ? findSkillTeacherLocation(state, litSkill.id, reg) : null;
    const whereHint = litLoc ? `，可去${litLoc.nodeName}找${litLoc.npcName}学习` : '';
    return {
      accepted: false,
      rejectReason: `研读【${itemDef.name}】需【${litName}】≥ ${minLit} 级（当前 ${curLit} 级${whereHint}）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  if (entry.condition && !evaluateCondition(state, entry.condition, reg)) {
    const reason = formatUnmetReason(state, entry.condition, reg) ?? '尚不满足研读此秘籍的条件。';
    return {
      accepted: false,
      rejectReason: reason,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  if (state.player.potential < 1) {
    return {
      accepted: false,
      rejectReason: '潜能不足，请先历练积累潜能。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  let learned = state.player.skills[entry.skill_id];
  const isNewSkill = !learned;
  if (!learned) {
    if (Object.keys(state.player.skills).length >= reg.balance.character.max_learned_skills) {
      return {
        accepted: false,
        rejectReason: `已学武功已达上限（${reg.balance.character.max_learned_skills} 门），无法再研习新武功。`,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    learned = { level: 0, progress: 0 };
  }

  if (learned.level >= entry.max_level || learned.level >= reg.balance.character.max_skill_level) {
    return {
      accepted: false,
      rejectReason: `你的【${skillDef.name}】已研读至【${itemDef.name}】所载上限（${entry.max_level} 级）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  if (skillDef.slot_category !== 'knowledge') {
    const expRequired = computeExpGateForSkillLevel(learned.level);
    if (state.player.exp < expRequired) {
      return {
        accepted: false,
        rejectReason: `实战经验不足（【${skillDef.name}】升级需实战经验 ≥ ${expRequired}，当前 ${state.player.exp}）。`,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
  }

  // Unaffiliated players studying a manual automatically join the free-practitioner sect
  let joinedFreeSectNote = '';
  const isUnaffiliated =
    state.player.sectId === null || state.player.sectId === reg.naming.unaffiliated_sect_id;
  if (isUnaffiliated) {
    const freeSectId = reg.naming.free_practitioner_sect_id;
    state.player.sectId = freeSectId;
    const freeSectName = reg.getSectMeta(freeSectId)?.name ?? freeSectId;
    joinedFreeSectNote = `你借秘籍自悟武道，正式自立【${freeSectName}】！`;
  }

  if (isNewSkill) {
    state.player.skills[entry.skill_id] = learned;
  }

  const derived = derivePlayerStats(state.player, reg);
  state.player.potential -= 1;

  const rInt = nextInt(state.rngState, Math.max(1, derived.int));
  state.rngState = rInt.next;
  const rLuc = nextInt(state.rngState, Math.max(1, Math.floor(derived.luck / 5) + 1));
  state.rngState = rLuc.next;

  const gain = Math.max(1, Math.floor((Math.floor(derived.int / 2) + rInt.value) / 2) + rLuc.value);
  const oldProgress = learned.progress;
  const oldLevel = learned.level;
  const threshold = computeSkillUpgradeThreshold(oldLevel);
  const exactDeltaSec = computeSkillProgressTimeSec(
    oldProgress,
    gain,
    oldLevel,
    reg.balance.clock.cultivation_level_sec,
  );

  learned.progress += gain;
  let breakthrough = false;
  if (learned.progress >= threshold) {
    learned.progress -= threshold;
    learned.level += 1;
    breakthrough = true;
    if (oldLevel === 0 && learned.level >= 1) {
      autoEquipNewSkillIfSlotEmpty(state, entry.skill_id, reg);
    }
  }

  accumulateCultivationTime(state, exactDeltaSec, reg);

  const coreSummary = breakthrough
    ? `你细细研读【${itemDef.name}】，悟透【${skillDef.name}】要义，升至第 ${learned.level} 级！`
    : `你研读【${itemDef.name}】体悟【${skillDef.name}】（${learned.level} 级，进度 ${learned.progress}/${computeSkillUpgradeThreshold(learned.level)}）。`;
  const summary = joinedFreeSectNote ? `${joinedFreeSectNote}${coreSummary}` : coreSummary;

  if (!options?.silentLog) {
    pushRecentLog(state, summary);
  }
  return {
    accepted: true,
    breakthrough,
    summary,
    events: [{ type: 'CULTIVATION_PROGRESS', kind: 'learn', summary, breakthrough }],
    textBlocks: [
      createTextBlock(state, 'system_notice', [{ kind: breakthrough || joinedFreeSectNote ? 'emphasis' : 'plain', text: summary }]),
    ],
  };
}

export function studyManualCommandInPlace(
  state: GameState,
  itemId: string,
  skillId: string | undefined,
  maxSteps: number | undefined,
  reg: ContentRegistry,
): CultivationTickOutcome {
  const stepsBudget = Math.max(1, Math.min(MAX_STUDY_TICKS, Math.floor(maxSteps ?? 1)));
  if (stepsBudget <= 1) {
    return studyManualInPlace(state, itemId, skillId, reg);
  }

  const itemDef = resolvePlayerItemDef(state.player, reg, itemId);
  const targetSkillId =
    skillId ?? (itemDef?.manual_skills?.length === 1 ? itemDef.manual_skills[0]?.skill_id : undefined);
  const startLv = targetSkillId ? (state.player.skills[targetSkillId]?.level ?? 0) : 0;

  let executed = 0;
  let anyBreakthrough = false;
  let lastSummary = '';
  let stopReason: string | undefined;

  for (let i = 0; i < stepsBudget; i += 1) {
    const tick = studyManualInPlace(state, itemId, targetSkillId, reg, { silentLog: true });
    if (!tick.accepted) {
      stopReason = tick.rejectReason;
      break;
    }
    executed += 1;
    if (tick.breakthrough) anyBreakthrough = true;
    lastSummary = tick.summary;
  }

  if (executed === 0) {
    return {
      accepted: false,
      rejectReason: stopReason ?? '无法研读该秘籍。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const skillName = targetSkillId ? (reg.getSkill(targetSkillId)?.name ?? targetSkillId) : '武功';
  const endLv = targetSkillId ? (state.player.skills[targetSkillId]?.level ?? startLv) : startLv;
  const summary =
    executed === 1
      ? lastSummary
      : endLv > startLv
        ? `研读【${itemDef?.name ?? itemId}】${executed} 次：【${skillName}】升至第 ${endLv} 级（+${endLv - startLv} 级）${stopReason ? `（随后停止：${stopReason}）` : ''}。`
        : `研读【${itemDef?.name ?? itemId}】${executed} 次：【${skillName}】当前第 ${endLv} 级${stopReason ? `（随后停止：${stopReason}）` : ''}。`;
  pushRecentLog(state, summary);
  return {
    accepted: true,
    breakthrough: anyBreakthrough,
    summary,
    events: [{ type: 'CULTIVATION_PROGRESS', kind: 'learn', summary, breakthrough: anyBreakthrough }],
    textBlocks: [
      createTextBlock(state, 'system_notice', [{ kind: anyBreakthrough ? 'emphasis' : 'plain', text: summary }]),
    ],
  };
}
