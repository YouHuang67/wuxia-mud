import type { ContentRegistry } from '@wuxia/content-schema';
import { advanceVirtualTime } from './clock.js';
import { evaluateCondition, formatUnmetReason } from './conditions.js';
import {
  computeExpGateForSkillLevel,
  computeInhaleRecoveryCost,
  computeSkillUpgradeThreshold,
} from './formulas.js';
import { nextInt } from './prng.js';
import type { GameEvent, TextBlock } from './protocol-types.js';
import type { GameState } from './state-types.js';
import { createTextBlock, isNpcKilled, pushRecentLog } from './state-utils.js';
import { derivePlayerStats, syncPlayerDerivedCaps } from './stats.js';

export interface CultivationTickOptions {
  silentLog?: boolean;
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
 * Telescoping fractional virtual-clock accumulator for cultivation ticks (D-R2-01):
 * Eliminates single-step 15s floor inflation and level-up double counting so that
 * 1 full skill level = exactly cultivation_level_sec (180s), and +10 maxfp = exactly 300s.
 */
function accumulateCultivationTime(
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
  if (state.player.food <= 0 || state.player.water <= 0) {
    return {
      accepted: false,
      rejectReason: '饥渴难耐，精力难以为继，请先饮食补给后再行请教。',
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
  if (!learned) {
    if (Object.keys(state.player.skills).length >= reg.balance.character.max_learned_skills) {
      return {
        accepted: false,
        rejectReason: `已学武学已达上限（${reg.balance.character.max_learned_skills} 门），无法再学新艺。`,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    learned = { level: 0, progress: 0 };
    state.player.skills[skillId] = learned;
  }

  if (learned.level >= teachEntry.max_level || learned.level >= reg.balance.character.max_skill_level) {
    return {
      accepted: false,
      rejectReason: `你的【${skillDef.name}】已达【${npc.name}】倾囊所能传授之境（${teachEntry.max_level} 级）。`,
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
        rejectReason: `实战经验不足（【${skillDef.name}】精进需经验 ≥ ${expRequired}，当前 ${state.player.exp}）。`,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
  }

  // Literacy tiered tuition check
  let tuitionPaid = 0;
  if (skillDef.tuition_profile === 'literacy') {
    tuitionPaid = getLiteracyTuitionCost(learned.level, reg);
    if (state.player.gold < tuitionPaid) {
      return {
        accepted: false,
        rejectReason: `束脩银两不足（当前等级请教需 ${tuitionPaid} 两，身怀 ${state.player.gold} 两）。`,
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    state.player.gold -= tuitionPaid;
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

  const tuitionNote = tuitionPaid > 0 ? `，付束脩 ${tuitionPaid} 两` : '';
  const summary = breakthrough
    ? `你向【${npc.name}】请教【${skillDef.name}】${tuitionNote}，豁然开朗，升至第 ${learned.level} 级！`
    : `你向【${npc.name}】请教【${skillDef.name}】${tuitionNote}，颇有所得（${learned.level} 级，进度 ${learned.progress}/${computeSkillUpgradeThreshold(learned.level)}）。`;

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
      rejectReason: `【${skillDef.name}】无法自行演练，须向师长请教。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.food <= 0 || state.player.water <= 0) {
    return {
      accepted: false,
      rejectReason: '腹中空空、唇干舌燥，请先补给食水后再行练功。',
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
      return {
        accepted: false,
        rejectReason: `演练【${skillDef.name}】须先装备对应类型兵器。`,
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
        rejectReason: `【${skillDef.name}】已追平【${basicName}】（${basicLv} 级），须先提升基本功方可继续练功。`,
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
      rejectReason: `【${skillDef.name}】已臻化境（${reg.balance.character.max_skill_level} 级）。`,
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
      rejectReason: `内力修为不足（演练此境需内力上限 ≥ ${requiredMaxFp}，当前 ${state.player.maxfp}）。`,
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
  if (state.player.food <= 0 || state.player.water <= 0) {
    return {
      accepted: false,
      rejectReason: '饥渴交加，气海难聚，请先饮食补给后再行打坐。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const derived = derivePlayerStats(state.player, reg);
  const forceSlot = derived.slots.force;
  if (!forceSlot.activeSkill || forceSlot.activeSkill.is_basic) {
    return {
      accepted: false,
      rejectReason: '须先习得并装配一门门派内功心法，方可打坐吐纳。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (derived.fullFp <= 0) {
    return {
      accepted: false,
      rejectReason: '当前内功造诣尚浅，暂无可凝炼的内力空间。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.maxfp >= derived.fullFp && state.player.fp >= state.player.maxfp) {
    const rejectReason =
      state.player.maxfp > derived.fullFp
        ? `当前所配心法极限为 ${derived.fullFp}（已修内力 ${state.player.maxfp}），暂无法借此心法继续突破。`
        : `当前内力已达修为瓶颈（${state.player.maxfp}/${derived.fullFp}），请先精进内功或历练经验。`;
    return {
      accepted: false,
      rejectReason,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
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
    summary = `你运起【${forceSlot.activeSkill.name}】周天搬运，丹田一震，内力上限突破至 ${state.player.maxfp}/${derived.fullFp}！`;
  } else if (breakthrough) {
    summary = `你盘膝运起【${forceSlot.activeSkill.name}】凝神聚气，内力已回复充盈至 ${state.player.fp}/${state.player.maxfp}。`;
  } else if (oldMaxFp < derived.fullFp) {
    summary =
      state.player.fp > state.player.maxfp
        ? `你盘膝运起【${forceSlot.activeSkill.name}】蓄力冲关：当前真气 ${state.player.fp} / 破境需 ${targetBreakthrough}（内力上限 ${state.player.maxfp}，满 ${targetBreakthrough} 破境 +1）。`
        : `你盘膝运起【${forceSlot.activeSkill.name}】聚气蓄力：当前内力 ${state.player.fp}/${state.player.maxfp}（蓄满 ${targetBreakthrough} 可破境 +1）。`;
  } else {
    summary = `你盘膝运起【${forceSlot.activeSkill.name}】凝神聚气，内力回复至 ${state.player.fp}/${state.player.maxfp}。`;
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
 * M0 isomorphic stub for MP meditation (full Taoist magic loop unlocks in M1).
 */
export function meditateMpInPlace(
  state: GameState,
  reg: ContentRegistry,
  options?: CultivationTickOptions,
): CultivationTickOutcome {
  if (state.activeCombat) {
    return {
      accepted: false,
      rejectReason: '战斗中无法静心冥思。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  const derived = derivePlayerStats(state.player, reg);
  const magicSlot = derived.slots.magic;
  if (!magicSlot.activeSkill || magicSlot.activeSkill.is_basic) {
    return {
      accepted: false,
      rejectReason: '尚未习得道法心诀，无法冥思聚法（完整道法体系将于后续章节开放）。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.food <= 0 || state.player.water <= 0) {
    return {
      accepted: false,
      rejectReason: '饥渴难耐，神识难凝，请先补给食水。',
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.maxmp >= derived.fullMp && state.player.mp >= state.player.maxmp) {
    const rejectReason =
      state.player.maxmp > derived.fullMp
        ? `当前所配道法极限为 ${derived.fullMp}（已修法力 ${state.player.maxmp}），暂无法借此法诀继续突破。`
        : `当前法力已达瓶顶（${state.player.maxmp}/${derived.fullMp}）。`;
    return {
      accepted: false,
      rejectReason,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }

  const gain = Math.max(5, Math.floor(magicSlot.effectiveLevel / 2) + Math.floor(derived.int / 2));
  const oldMp = state.player.mp;
  const oldMaxMp = state.player.maxmp;
  const threshold = Math.max(10, oldMaxMp * reg.balance.cultivation.meditate_breakthrough_multiplier);
  let breakthrough = false;
  let exactDeltaSec: number;

  if (oldMaxMp < derived.fullMp) {
    const perCapSec = reg.balance.clock.meditate_10cap_sec / 10;
    const breakSpan = Math.max(10, threshold - oldMaxMp);
    const remainingBreak = Math.max(0, threshold - Math.max(oldMp, oldMaxMp));
    const credited = Math.min(gain, remainingBreak);
    exactDeltaSec = (perCapSec * credited) / breakSpan;
    state.player.mp += gain;
    if (state.player.mp >= threshold) {
      state.player.maxmp = Math.min(derived.fullMp, state.player.maxmp + 1);
      state.player.mp = state.player.maxmp;
      breakthrough = true;
    }
  } else {
    const actualAdded = Math.min(gain, Math.max(0, oldMaxMp - oldMp));
    state.player.mp = Math.min(oldMaxMp, oldMp + gain);
    exactDeltaSec =
      oldMaxMp > 0
        ? (reg.balance.clock.meditate_fill_only_sec * actualAdded) / oldMaxMp
        : 0;
    if (state.player.mp >= oldMaxMp) {
      breakthrough = true;
    }
  }

  accumulateCultivationTime(state, exactDeltaSec, reg);
  let summary: string;
  if (breakthrough && oldMaxMp < derived.fullMp) {
    summary = `你凝神冥思，灵台清明，法力上限突破至 ${state.player.maxmp}/${derived.fullMp}！`;
  } else if (breakthrough) {
    summary = `你静坐冥思，法力已回复充盈至 ${state.player.mp}/${state.player.maxmp}。`;
  } else if (oldMaxMp < derived.fullMp && state.player.mp > state.player.maxmp) {
    summary = `你静坐冥思蓄力冲关：当前法力 ${state.player.mp} / 破境需 ${threshold}（法力上限 ${state.player.maxmp}）。`;
  } else {
    summary = `你静坐冥思，法力汇入灵台（${state.player.mp}/${state.player.maxmp}）。`;
  }
  if (!options?.silentLog) {
    pushRecentLog(state, summary);
  }

  return {
    accepted: true,
    breakthrough,
    summary,
    events: [{ type: 'CULTIVATION_PROGRESS', kind: 'meditate_mp', summary, breakthrough }],
    textBlocks: [
      createTextBlock(state, 'system_notice', [{ kind: breakthrough ? 'emphasis' : 'plain', text: summary }]),
    ],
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
          ? '外伤气血已满，吸气无法治愈内伤，请运功疗伤、服金创药或赴客栈宿歇。'
          : '当前气血充盈，无需吸气补血。',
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
      rejectReason: `有效内功不足（需 ≥ ${cfg.heal_min_force_lv} 级，当前 ${fpKfLv} 级；可服金创药或赴客栈宿歇）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.maxfp < cfg.heal_min_maxfp) {
    return {
      accepted: false,
      rejectReason: `内力上限不足（需 ≥ ${cfg.heal_min_maxfp}，当前 ${state.player.maxfp}；可服金创药或赴客栈宿歇）。`,
      breakthrough: false,
      summary: '',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.maxhp < Math.floor(derived.fullHp * cfg.heal_min_maxhp_ratio)) {
    return {
      accepted: false,
      rejectReason: '内伤过重（上限不足三成），无法自行运功疗伤，请速服【金创药】或赴客栈宿歇！',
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
  const summary = `你盘膝运功逼出淤血，耗内力 ${cfg.heal_fp_cost}，内伤上限恢复 +${actual}（当前 ${state.player.hp}/${state.player.maxhp}/${derived.fullHp}）。`;
  pushRecentLog(state, summary);

  return {
    accepted: true,
    breakthrough: state.player.maxhp >= derived.fullHp,
    summary,
    events: [{ type: 'STAT_CHANGED', summary: `运功疗伤 maxhp +${actual}` }],
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'heal', text: summary }])],
  };
}
