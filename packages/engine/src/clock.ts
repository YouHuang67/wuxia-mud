import type { ContentRegistry } from '@wuxia/content-schema';
import { clampInt, computeFullHp } from './formulas.js';
import type { OfflineResolutionResult } from './protocol-types.js';
import type { GameState } from './state-types.js';
import { cloneState, createTextBlock, pushRecentLog } from './state-utils.js';
import { derivePlayerStats, syncPlayerDerivedCaps } from './stats.js';

export interface AdvanceTimeOptions {
  consumeSurvival: boolean;
  advanceAge: boolean;
  intervalSec?: number;
  isCultivation?: boolean;
}

export interface AdvanceTimeSummary {
  hungerTicks: number;
  agedYears: number;
}

/**
 * Advances discrete virtualTimeSec, updates age progress per pace preset, and applies survival digest ticks.
 * Invariant: food/water reaching 0 NEVER deducts HP and NEVER kills the player.
 */
export function advanceVirtualTime(
  state: GameState,
  deltaSec: number,
  options: AdvanceTimeOptions,
  reg: ContentRegistry,
): AdvanceTimeSummary {
  const safeDelta = Math.max(0, Math.floor(deltaSec));
  if (safeDelta === 0) {
    return { hungerTicks: 0, agedYears: 0 };
  }

  state.virtualTimeSec += safeDelta;
  let agedYears = 0;

  if (options.advanceAge) {
    const pacePreset = reg.balance.pace_presets[state.config.paceMode];
    const ageYearSec = Math.max(1, pacePreset.age_year_sec);
    state.player.ageProgressSec += safeDelta;

    while (state.player.ageProgressSec >= ageYearSec) {
      state.player.ageProgressSec -= ageYearSec;
      const oldFullHp = computeFullHp(state.player.maxfp, state.player.age, 0);
      state.player.age += 1;
      agedYears += 1;
      const newFullHp = computeFullHp(state.player.maxfp, state.player.age, 0);
      const hpDelta = Math.max(0, newFullHp - oldFullHp);
      state.player.fullHp = newFullHp;
      if (hpDelta > 0) {
        state.player.maxhp = Math.min(newFullHp, state.player.maxhp + hpDelta);
        state.player.hp = Math.min(state.player.maxhp, state.player.hp + hpDelta);
      }
    }
  }

  let hungerTicks = 0;
  if (options.consumeSurvival) {
    const interval = Math.max(
      1,
      options.intervalSec ??
        (options.isCultivation
          ? reg.balance.clock.cultivation_hunger_interval_sec
          : reg.balance.clock.digest_interval_sec),
    );

    if (options.isCultivation) {
      state.cultivationClockRemSec += safeDelta;
      hungerTicks = Math.floor(state.cultivationClockRemSec / interval);
      state.cultivationClockRemSec %= interval;
    } else {
      state.digestClockRemSec += safeDelta;
      hungerTicks = Math.floor(state.digestClockRemSec / interval);
      state.digestClockRemSec %= interval;
    }

    for (let i = 0; i < hungerTicks; i += 1) {
      const p = state.player;
      // Passive recovery happens ONLY while fed & hydrated and out of combat.
      if (p.food > 0 && p.water > 0 && state.activeCombat === null) {
        p.maxhp = Math.min(p.fullHp, p.maxhp + 1);
        p.hp = Math.min(p.maxhp, p.hp + Math.max(2, Math.floor(p.fullHp / 40)));
        if (p.maxfp > 0 && p.fp < p.maxfp) {
          p.fp = Math.min(p.maxfp, p.fp + Math.max(2, Math.floor(p.maxfp / 30)));
        }
        if (p.maxmp > 0 && p.mp < p.maxmp) {
          p.mp = Math.min(p.maxmp, p.mp + Math.max(2, Math.floor(p.maxmp / 30)));
        }
      }
      // Decrement food & water to floor 0; zero food/water NEVER harms HP.
      p.food = Math.max(0, p.food - 1);
      p.water = Math.max(0, p.water - 1);
    }
  }

  syncPlayerDerivedCaps(state, reg);
  return { hungerTicks, agedYears };
}

/**
 * Resolves an offline meditation / practice session against wall clock nowUnixMs.
 * Enforces:
 * - Rollback guard (nowUnixMs < startedAtUnixMs -> 0 gain + warning)
 * - Hard 8h cap (reg.balance.clock.offline_cap_sec)
 * - Frozen survival (offline_freezes_survival) & frozen age (offline_advances_age)
 */
export function resolveOfflineSession(
  state: GameState,
  nowUnixMs: number,
  reg: ContentRegistry,
): OfflineResolutionResult {
  const nextState = cloneState(state);
  const session = nextState.offlineSession;

  if (!session) {
    const summaryText = '当前没有进行中的离线闭关。';
    return {
      nextState,
      elapsedSec: 0,
      cappedSec: 0,
      rollbackDetected: false,
      gainedSteps: 0,
      summaryText,
      noticeBlock: createTextBlock(nextState, 'system_notice', [{ kind: 'plain', text: summaryText }]),
    };
  }

  const rawElapsedSec = Math.floor((nowUnixMs - session.startedAtUnixMs) / 1000);
  nextState.offlineSession = null;

  if (rawElapsedSec < 0) {
    const summaryText = '检测到设备时钟回拨，本次离线闭关收益已作废，请先校准系统时间。';
    pushRecentLog(nextState, summaryText);
    return {
      nextState,
      elapsedSec: rawElapsedSec,
      cappedSec: 0,
      rollbackDetected: true,
      gainedSteps: 0,
      summaryText,
      noticeBlock: createTextBlock(nextState, 'system_notice', [
        { kind: 'warning', text: summaryText, meta: { severity: 'warn' } },
      ]),
    };
  }

  const capSec = reg.balance.clock.offline_cap_sec;
  const cappedSec = clampInt(rawElapsedSec, 0, capSec);
  const consumeSurvival = !reg.balance.clock.offline_freezes_survival;
  const advanceAge = reg.balance.clock.offline_advances_age;

  let gainedSteps = 0;
  let detail = '';

  if (session.kind === 'meditate_fp') {
    const derived = derivePlayerStats(nextState.player, reg);
    const forceSlot = derived.slots.force;
    const stepUnitSec = 60;
    const maxPossibleSteps = Math.floor(cappedSec / stepUnitSec);
    if (forceSlot.activeSkill && !forceSlot.activeSkill.is_basic && derived.fullFp > 0) {
      const startMaxFp = nextState.player.maxfp;
      const gainPerStep = Math.max(1, Math.floor(forceSlot.effectiveLevel / 10) + 1);
      for (let i = 0; i < maxPossibleSteps; i += 1) {
        if (nextState.player.maxfp >= derived.fullFp && nextState.player.fp >= nextState.player.maxfp) {
          break;
        }
        gainedSteps += 1;
        nextState.player.fp += gainPerStep * 4;
        const threshold = Math.max(10, nextState.player.maxfp * reg.balance.cultivation.meditate_breakthrough_multiplier);
        if (nextState.player.fp >= threshold && nextState.player.maxfp < derived.fullFp) {
          nextState.player.maxfp = Math.min(derived.fullFp, nextState.player.maxfp + 1);
          nextState.player.fp = nextState.player.maxfp;
        } else if (nextState.player.maxfp >= derived.fullFp) {
          nextState.player.fp = Math.min(nextState.player.maxfp, nextState.player.fp);
        }
      }
      const gainedMaxFp = nextState.player.maxfp - startMaxFp;
      const newFullHp = computeFullHp(nextState.player.maxfp, nextState.player.age, 0);
      const hpGrowth = Math.max(0, newFullHp - derived.fullHp);
      if (hpGrowth > 0) {
        nextState.player.fullHp = newFullHp;
        nextState.player.maxhp = Math.min(newFullHp, nextState.player.maxhp + hpGrowth);
        nextState.player.hp = Math.min(nextState.player.maxhp, nextState.player.hp + hpGrowth);
      }
      detail = `闭关打坐共结算 ${Math.floor(cappedSec / 60)} 分钟（封顶 ${Math.floor(capSec / 3600)} 小时），内力上限提升 +${gainedMaxFp}（当前 ${nextState.player.fp}/${nextState.player.maxfp}），食水与年岁未受损耗。`;
    } else {
      detail = '未装配门派内功，本次离线闭关未能凝炼内力。';
    }
  } else {
    const skillId = session.skillId;
    const skillDef = skillId ? reg.getSkill(skillId) : undefined;
    const learned = skillId ? nextState.player.skills[skillId] : undefined;
    const derived = derivePlayerStats(nextState.player, reg);
    const stepUnitSec = 60;
    const maxPossibleSteps = Math.floor(cappedSec / stepUnitSec);

    if (!skillId || !skillDef || !learned) {
      detail = '离线练功目标无效，未产生额外收益。';
    } else if (!skillDef.practice_constraints.allow_practice || skillDef.is_basic) {
      detail = `【${skillDef.name}】无法自行演练（须向师长请教），本次离线练功未产生收益。`;
    } else if (
      skillDef.practice_constraints.require_no_internal_injury &&
      nextState.player.maxhp < derived.fullHp
    ) {
      detail = `身负内伤无法演练【${skillDef.name}】，本次离线练功未产生收益。`;
    } else if (
      skillDef.slot_category === 'weapon' &&
      (!derived.hasWeapon || derived.weaponType !== skillDef.weapon_type)
    ) {
      detail = `未装备匹配兵器，无法离线演练【${skillDef.name}】。`;
    } else {
      const basicLv = skillDef.required_basic
        ? (nextState.player.skills[skillDef.required_basic]?.level ?? 0)
        : reg.balance.character.max_skill_level;
      const startLv = learned.level;
      for (let i = 0; i < maxPossibleSteps; i += 1) {
        if (learned.level >= basicLv || learned.level >= reg.balance.character.max_skill_level) {
          break;
        }
        const expNeeded = Math.floor((learned.level ** 3) / reg.balance.cultivation.exp_gate_divisor);
        if (nextState.player.exp < expNeeded) {
          break;
        }
        const reqBasicForEff = skillDef.required_basic
          ? (nextState.player.skills[skillDef.required_basic]?.level ?? 0)
          : 0;
        const effLv = Math.floor(reqBasicForEff / 2) + learned.level;
        const requiredMaxFp = effLv * skillDef.practice_constraints.require_maxfp_ratio;
        if (nextState.player.maxfp < requiredMaxFp) {
          break;
        }

        gainedSteps += 1;
        learned.progress += Math.max(2, Math.floor(derived.int / 4));
        const threshold = (learned.level + 1) ** 2;
        if (learned.progress >= threshold) {
          learned.progress -= threshold;
          learned.level += 1;
        }
      }
      const gainedLv = learned.level - startLv;
      detail =
        gainedSteps > 0
          ? `闭关练功【${skillDef.name}】共结算 ${Math.floor(cappedSec / 60)} 分钟，精进 +${gainedLv} 级（现 ${learned.level} 级），食水与年岁未受损耗。`
          : `【${skillDef.name}】受限于当前基本功、经验或内力修为门槛，本次离线练功未产生额外精进。`;
    }
  }

  if (cappedSec > 0) {
    advanceVirtualTime(
      nextState,
      cappedSec,
      { consumeSurvival, advanceAge, isCultivation: true },
      reg,
    );
  } else {
    syncPlayerDerivedCaps(nextState, reg);
  }

  pushRecentLog(nextState, detail);
  return {
    nextState,
    elapsedSec: rawElapsedSec,
    cappedSec,
    rollbackDetected: false,
    gainedSteps,
    summaryText: detail,
    noticeBlock: createTextBlock(nextState, 'system_notice', [{ kind: 'emphasis', text: detail }]),
  };
}
