import type { ContentRegistry } from '@wuxia/content-schema';
import {
  BATCH_CAP_NOTICE,
  MAX_STUDY_TICKS,
  accumulateCultivationTime,
  applyFullHpGrowth,
  learnSkillInPlace,
  meditateFpInPlace,
  practiceSkillInPlace,
  runSkillCultivationBatchInPlace,
  studyPotSkillInPlace,
  type CultivationTickOutcome,
} from './cultivation.js';
import { step } from './engine.js';
import type {
  BatchPlan,
  BatchStepResult,
  BatchStepper,
  BatchStopReason,
  BatchTickResult,
  GameEvent,
  StopPolicy,
  TextBlock,
} from './protocol-types.js';
import type { GameState } from './state-types.js';
import { cloneState, createNoticeBlock, pushRecentLog, rejectOutcome } from './state-utils.js';
import { derivePlayerStats, isActiveSectForce } from './stats.js';

export const CULTIVATE_REPLACE_KEY = 'cultivate_live';
export const WALK_REPLACE_KEY = 'walk_live';
export const MAX_BATCH_TICKS = 1_500_000;

function checkStopPolicyBeforeTick(
  state: GameState,
  policy: StopPolicy,
  reg: ContentRegistry,
): { stop: BatchStopReason; notice: string } | null {
  if (policy.stopOnEncounter && state.activeCombat !== null) {
    return { stop: 'encounter', notice: '突遇强敌交战，已自动中断当前行动！' };
  }

  if (policy.minHpRatio !== undefined && policy.minHpRatio > 0) {
    const d = derivePlayerStats(state.player, reg);
    if (d.fullHp > 0 && state.player.hp / d.fullHp < policy.minHpRatio) {
      return {
        stop: 'hp_low',
        notice: `气血偏低（当前 ${state.player.hp}/${d.fullHp}），已自动中断行动。`,
      };
    }
  }

  return null;
}

function stripTrailingPunctuation(text: string): string {
  return text.trim().replace(/[。！!]+$/, '');
}

function mergeBatchSummaryWithStop(summary: string, stopNotice: string | null): string {
  if (!stopNotice) return summary;
  const cleanStop = stripTrailingPunctuation(stopNotice);
  if (!cleanStop) return summary;
  const trimmed = summary.trim();
  if (trimmed.endsWith('）。') || trimmed.endsWith('）！')) {
    return `${trimmed.slice(0, -2)}；${cleanStop}）。`;
  }
  if (trimmed.endsWith('）')) {
    return `${trimmed.slice(0, -1)}；${cleanStop}）。`;
  }
  const cleanSummary = stripTrailingPunctuation(trimmed);
  return `${cleanSummary}（${cleanStop}）。`;
}

function buildCultivationBatchSummary(
  plan: BatchPlan,
  state: GameState,
  executedSteps: number,
  startMaxFp: number,
  startFp: number,
  startSkillLv: number,
  reg: ContentRegistry,
): string {
  if (plan.kind === 'meditate_fp') {
    const endMaxFp = state.player.maxfp;
    const endFp = state.player.fp;
    if (plan.meditateMode === 'condense') {
      return `潜能修内完成（${executedSteps} 次）：内力上限 ${startMaxFp} → ${endMaxFp}，气血上限升至 ${state.player.fullHp}。`;
    }
    if (endMaxFp > startMaxFp) {
      return `打坐修内完成：内力上限 ${startMaxFp} → ${endMaxFp}，气血上限升至 ${state.player.fullHp}。`;
    }
    if (endFp > endMaxFp) {
      const target = Math.max(
        10,
        endMaxFp * reg.balance.cultivation.meditate_breakthrough_multiplier,
      );
      return `打坐聚气：已蓄 ${endFp}/${target}，满后上限 +1。`;
    }
    return `打坐回气 ${executedSteps} 次：内力 ${startFp} → ${endFp}/${endMaxFp}。`;
  }

  const skillName = plan.skillId ? (reg.getSkill(plan.skillId)?.name ?? plan.skillId) : '武功';
  const endLv = plan.skillId ? (state.player.skills[plan.skillId]?.level ?? 0) : 0;
  const verb = plan.kind === 'learn' ? '学武' : plan.kind === 'study_pot' ? '耗潜能练' : '免费自练';
  if (endLv > startSkillLv) {
    return `${verb}【${skillName}】升至 ${endLv} 级（+${endLv - startSkillLv} 级）。`;
  }
  return `${verb}【${skillName}】${executedSteps} 次（当前 ${endLv} 级）。`;
}

function resolveEffectiveMaxSteps(plan: BatchPlan): number {
  const hardCap = plan.kind === 'study_pot' ? MAX_STUDY_TICKS : MAX_BATCH_TICKS;
  return plan.granularity === 'single'
    ? 1
    : Math.min(hardCap, Math.max(1, Math.floor(plan.maxSteps ?? hardCap)));
}

function makeBatchNoticeBlock(
  state: GameState,
  text: string,
  kind: 'plain' | 'emphasis' | 'warning',
  replaceKey: string,
): TextBlock {
  return createNoticeBlock(state, text, kind, kind === 'warning' ? { severity: 'warn' } : undefined, {
    replaceKey,
  });
}

function runSingleCultivationTickInPlace(
  workState: GameState,
  plan: BatchPlan,
  reg: ContentRegistry,
): CultivationTickOutcome {
  const bad = (r: string): CultivationTickOutcome => ({ ...rejectOutcome(r), breakthrough: false, summary: '' });
  if (plan.kind === 'learn') {
    return !plan.npcId || !plan.skillId
      ? bad('缺少请教对象或武学目标。')
      : learnSkillInPlace(workState, plan.npcId, plan.skillId, reg, { silentLog: true });
  }
  if (plan.kind === 'practice') {
    return !plan.skillId
      ? bad('缺少练功目标武学。')
      : practiceSkillInPlace(workState, plan.skillId, reg, { silentLog: true });
  }
  if (plan.kind === 'study_pot') {
    return !plan.skillId
      ? bad('缺少耗潜能练目标武学。')
      : studyPotSkillInPlace(workState, plan.skillId, reg, { silentLog: true });
  }
  return meditateFpInPlace(workState, reg, {
    silentLog: true,
    ...(plan.meditateMode ? { mode: plan.meditateMode } : {}),
  });
}

export function createBatchStepper(
  initialState: GameState,
  plan: BatchPlan,
  stopPolicy: StopPolicy,
  reg: ContentRegistry,
): BatchStepper {
  let currentState = cloneState(initialState);
  let executedSteps = 0;
  let finished = false;
  let lastStopReason: BatchStopReason = 'completed';
  let summaryLogged = false;

  const isCultivation = plan.kind !== 'walk_path';
  const replaceKey = isCultivation ? CULTIVATE_REPLACE_KEY : WALK_REPLACE_KEY;
  const effectiveMaxSteps = resolveEffectiveMaxSteps(plan);

  const startMaxFp = initialState.player.maxfp;
  const startFp = initialState.player.fp;
  const startSkillLv = plan.skillId ? (initialState.player.skills[plan.skillId]?.level ?? 0) : 0;

  const commitBatchSummaryLog = (): string | null => {
    if (!isCultivation || executedSteps <= 0 || summaryLogged) return null;
    summaryLogged = true;
    const summary = buildCultivationBatchSummary(
      plan,
      currentState,
      executedSteps,
      startMaxFp,
      startFp,
      startSkillLv,
      reg,
    );
    pushRecentLog(currentState, summary);
    return summary;
  };

  const emit = (
    text: string,
    kind: 'plain' | 'emphasis' | 'warning',
    done: boolean,
    stoppedBy?: BatchStopReason,
    events: GameEvent[] = [],
  ): BatchTickResult => ({
    nextState: cloneState(currentState),
    events,
    textBlock: makeBatchNoticeBlock(currentState, text, kind, replaceKey),
    executedSteps,
    done,
    ...(stoppedBy ? { stoppedBy } : {}),
  });

  const emitStop = (stop: BatchStopReason, notice: string): BatchTickResult => {
    finished = true;
    lastStopReason = stop;
    const summary = commitBatchSummaryLog();
    const combined = summary ? mergeBatchSummaryWithStop(summary, notice) : notice;
    return emit(combined, summary ? 'emphasis' : 'warning', true, stop, [
      { type: 'SYSTEM_NOTICE', text: combined, severity: 'warn' },
    ]);
  };

  return {
    nextStep(): BatchTickResult {
      if (finished) return emit('本次连续修炼已结束。', 'plain', true, lastStopReason);
      if (executedSteps >= effectiveMaxSteps) {
        finished = true;
        lastStopReason = 'completed';
        return emit(`已完成预定 ${executedSteps} 步行动。`, 'emphasis', true, 'completed');
      }

      const preCheck = checkStopPolicyBeforeTick(currentState, stopPolicy, reg);
      if (preCheck) return emitStop(preCheck.stop, preCheck.notice);

      if (plan.kind === 'walk_path') {
        const path = plan.pathNodeIds ?? [];
        const targetNodeId = path[executedSteps];
        if (!targetNodeId) {
          finished = true;
          lastStopReason = 'completed';
          return emit(`赶路完成，共行进 ${executedSteps} 步。`, 'emphasis', true, 'completed');
        }
        const res = step(currentState, { type: 'MOVE', targetNodeId }, reg);
        currentState = res.nextState;
        if (!res.accepted) {
          finished = true;
          lastStopReason = executedSteps === 0 ? 'rejected' : 'bottleneck';
          return emit(res.rejectReason ?? '去路受阻，已停止赶路。', 'warning', true, lastStopReason, res.events);
        }
        executedSteps += 1;
        const hitEnd = executedSteps >= path.length || executedSteps >= effectiveMaxSteps;
        if (hitEnd) {
          finished = true;
          lastStopReason = 'completed';
        }
        const nodeName = reg.getNode(currentState.currentNodeId)?.name ?? currentState.currentNodeId;
        return emit(
          `赶路中（第 ${executedSteps}/${path.length} 步）：抵达【${nodeName}】。`,
          'plain',
          hitEnd,
          hitEnd ? 'completed' : undefined,
          res.events,
        );
      }

      const workState = cloneState(currentState);
      const outcome = runSingleCultivationTickInPlace(workState, plan, reg);
      if (!outcome.accepted) {
        return emitStop(
          executedSteps === 0 ? 'rejected' : 'bottleneck',
          outcome.rejectReason ?? '修炼达到瓶颈，已自动停止。',
        );
      }

      currentState = workState;
      executedSteps += 1;

      let done = false;
      let stoppedBy: BatchStopReason | undefined;
      let postStopNotice: string | null = null;

      if (outcome.breakthrough && (stopPolicy.stopOnBreakthrough || plan.granularity === 'one_step')) {
        done = true;
        stoppedBy = 'breakthrough';
      } else if (executedSteps >= effectiveMaxSteps) {
        done = true;
        stoppedBy = 'completed';
      } else {
        const postCheck = checkStopPolicyBeforeTick(currentState, stopPolicy, reg);
        if (postCheck) {
          done = true;
          stoppedBy = postCheck.stop;
          postStopNotice = postCheck.notice;
        }
      }

      let finalBatchSummary: string | null = null;
      if (done && stoppedBy) {
        finished = true;
        lastStopReason = stoppedBy;
        finalBatchSummary = commitBatchSummaryLog();
      }
      const liveText = mergeBatchSummaryWithStop(
        done && executedSteps > 1 && finalBatchSummary ? finalBatchSummary : outcome.summary,
        postStopNotice,
      );
      return emit(liveText, outcome.breakthrough ? 'emphasis' : 'plain', done, stoppedBy, outcome.events);
    },
  };
}

/**
 * High-performance synchronous batch executor (v0.1.2 U4):
 * - Performs a SINGLE `cloneState` at entry and runs an in-place tight memory loop.
 * - `meditate_fp` (breakthrough mode) uses exact analytical +1 maxfp stepping with `remainingTicks` budget
 *   so 0 -> fullFp finishes in < 1ms while remaining 100% compatible with maxSteps: 2/10 and CLI `打坐 12`.
 * - Writes at most 1 summary entry to `recentLogs` (AUD-03).
 */
export function stepBatch(
  state: GameState,
  plan: BatchPlan,
  stopPolicy: StopPolicy,
  reg: ContentRegistry,
): BatchStepResult {
  const workState = cloneState(state);
  const effectiveMaxSteps = resolveEffectiveMaxSteps(plan);

  if (plan.kind === 'walk_path') {
    const path = plan.pathNodeIds ?? [];
    let cur = workState;
    const allEvents: GameEvent[] = [];
    const allBlocks: TextBlock[] = [];
    let walkSteps = 0;
    let walkStop: BatchStopReason = 'completed';
    const pushWalk = (text: string, kind: 'plain' | 'emphasis' | 'warning'): void => {
      allBlocks.push(makeBatchNoticeBlock(cur, text, kind, WALK_REPLACE_KEY));
    };
    while (walkSteps < effectiveMaxSteps) {
      const pre = checkStopPolicyBeforeTick(cur, stopPolicy, reg);
      if (pre) {
        walkStop = pre.stop;
        allEvents.push({ type: 'SYSTEM_NOTICE', text: pre.notice, severity: 'warn' });
        pushWalk(pre.notice, 'warning');
        break;
      }
      const targetNodeId = path[walkSteps];
      if (!targetNodeId) {
        pushWalk(`赶路完成，共行进 ${walkSteps} 步。`, 'emphasis');
        break;
      }
      const res = step(cur, { type: 'MOVE', targetNodeId }, reg);
      cur = res.nextState;
      allEvents.push(...res.events);
      if (!res.accepted) {
        walkStop = walkSteps === 0 ? 'rejected' : 'bottleneck';
        pushWalk(res.rejectReason ?? '去路受阻，已停止赶路。', 'warning');
        break;
      }
      walkSteps += 1;
      const nodeName = reg.getNode(cur.currentNodeId)?.name ?? cur.currentNodeId;
      pushWalk(`赶路中（第 ${walkSteps}/${path.length} 步）：抵达【${nodeName}】。`, 'plain');
      if (walkSteps >= path.length) break;
    }
    return { nextState: cur, events: allEvents, textBlocks: allBlocks, executedSteps: walkSteps, stoppedBy: walkStop };
  }

  const startMaxFp = state.player.maxfp;
  const startFp = state.player.fp;
  const startSkillLv = plan.skillId ? (state.player.skills[plan.skillId]?.level ?? 0) : 0;

  let executedSteps = 0;
  let stoppedBy: BatchStopReason = 'completed';
  let anyBreakthrough = false;
  let lastTickSummary = '';
  let stopNotice: string | null = null;
  const lastEventKind: 'learn' | 'practice' | 'study_pot' | 'meditate_fp' = plan.kind;
  const stopOnBreak = stopPolicy.stopOnBreakthrough || plan.granularity === 'one_step';

  const capNotice = (): string | null =>
    plan.granularity === 'until_stop' || (plan.granularity === 'one_step' && !anyBreakthrough)
      ? BATCH_CAP_NOTICE
      : null;

  if (plan.kind === 'learn' || plan.kind === 'practice' || plan.kind === 'study_pot') {
    const [exec, bt, hitCap, stopReason, policyStop, lastSum] = runSkillCultivationBatchInPlace(
      workState,
      plan.kind,
      plan.npcId,
      plan.skillId,
      effectiveMaxSteps,
      stopOnBreak,
      reg,
      () => checkStopPolicyBeforeTick(workState, stopPolicy, reg),
    );
    executedSteps = exec;
    anyBreakthrough = bt;
    lastTickSummary = lastSum;
    if (policyStop) {
      stoppedBy = policyStop.stop;
      stopNotice = policyStop.notice;
    } else if (stopReason) {
      stoppedBy = executedSteps === 0 ? 'rejected' : 'bottleneck';
      stopNotice = stopReason;
    } else if (anyBreakthrough && stopOnBreak) {
      stoppedBy = 'breakthrough';
    } else {
      stoppedBy = 'completed';
      if (hitCap) stopNotice = capNotice();
    }
  } else {
    const isAnalyticalBreakthroughMed =
      (plan.meditateMode === undefined || plan.meditateMode === 'breakthrough') &&
      !(stopPolicy.minHpRatio !== undefined && stopPolicy.minHpRatio > 0);
    let handledAnalytical = false;

    if (isAnalyticalBreakthroughMed && workState.activeCombat === null) {
      const preCheck = checkStopPolicyBeforeTick(workState, stopPolicy, reg);
      if (preCheck) {
        stoppedBy = preCheck.stop;
        stopNotice = preCheck.notice;
        handledAnalytical = true;
      } else {
        const derived = derivePlayerStats(workState.player, reg);
        const forceSlot = derived.slots.force;
        if (
          isActiveSectForce(forceSlot) &&
          derived.fullFp > 0 &&
          workState.player.maxfp < derived.fullFp &&
          reg.getNode(workState.currentNodeId)?.safe_zone &&
          workState.player.maxhp >= derived.fullHp
        ) {
          handledAnalytical = true;
          const unlimitedVirtualTicks =
            plan.granularity !== 'single' && (plan.maxSteps === undefined || plan.maxSteps >= MAX_BATCH_TICKS);
          const gain = Math.max(5, Math.floor(forceSlot.effectiveLevel / 2) + Math.floor(derived.bon / 2));
          const breakMult = reg.balance.cultivation.meditate_breakthrough_multiplier;
          const perCapSec = reg.balance.clock.meditate_10cap_sec / 10;
          const fillOnlySec = reg.balance.clock.meditate_fill_only_sec;
          const targetFullFp = derived.fullFp;
          let totalDeltaSec = 0;
          let realIters = 0;
          let hitPartialCap = false;

          while (workState.player.maxfp < targetFullFp && realIters < MAX_BATCH_TICKS) {
            const oldFp = workState.player.fp;
            const oldMaxFp = workState.player.maxfp;
            const targetBreakthrough = Math.max(10, oldMaxFp * breakMult);
            const ticksToBreak = Math.max(1, Math.ceil(Math.max(0, targetBreakthrough - oldFp) / gain));
            const remainingTicks = unlimitedVirtualTicks ? ticksToBreak : effectiveMaxSteps - executedSteps;
            const fillNeed = Math.max(0, oldMaxFp - oldFp);
            const breakSpan = Math.max(10, targetBreakthrough - oldMaxFp);
            const remainingBreak = Math.max(0, targetBreakthrough - Math.max(oldFp, oldMaxFp));
            const reached = ticksToBreak <= remainingTicks;
            const usedTicks = reached ? ticksToBreak : remainingTicks;
            const fillUsed = reached ? fillNeed : Math.min(usedTicks * gain, fillNeed);
            const creditedBreak = reached ? remainingBreak : Math.min(Math.max(0, usedTicks * gain - fillUsed), remainingBreak);
            totalDeltaSec += (oldMaxFp > 0 ? (fillOnlySec * fillUsed) / oldMaxFp : 0) + (perCapSec * creditedBreak) / breakSpan;
            executedSteps += usedTicks;

            if (reached) {
              workState.player.maxfp = Math.min(targetFullFp, oldMaxFp + 1);
              workState.player.fp = workState.player.maxfp;
              realIters += 1;
              anyBreakthrough = true;
              if (stopOnBreak) {
                stoppedBy = 'breakthrough';
                break;
              }
              if (!unlimitedVirtualTicks && executedSteps >= effectiveMaxSteps) {
                stoppedBy = 'completed';
                hitPartialCap = workState.player.maxfp < targetFullFp;
                break;
              }
            } else {
              workState.player.fp += usedTicks * gain;
              lastTickSummary = `打坐聚气：已蓄 ${workState.player.fp}/${targetBreakthrough}，满后上限 +1。`;
              stoppedBy = 'completed';
              hitPartialCap = true;
              break;
            }
          }

          if (anyBreakthrough) {
            applyFullHpGrowth(workState, derived.fullHp, reg);
            if (executedSteps === 1) {
              lastTickSummary = `打坐修内完成：内力上限 ${startMaxFp} → ${workState.player.maxfp}，气血上限升至 ${workState.player.fullHp}！`;
            }
          }
          if (totalDeltaSec > 0) accumulateCultivationTime(workState, totalDeltaSec, reg);
          if (realIters >= MAX_BATCH_TICKS && workState.player.maxfp < targetFullFp) {
            stoppedBy = 'completed';
            hitPartialCap = true;
          }
          if (hitPartialCap) {
            stopNotice = capNotice();
          } else if (!stopOnBreak && workState.player.maxfp >= targetFullFp) {
            const capCheck = meditateFpInPlace(workState, reg, { silentLog: true, mode: 'breakthrough' });
            if (!capCheck.accepted) {
              stoppedBy = 'bottleneck';
              stopNotice = capCheck.rejectReason ?? '修炼达到瓶颈，已自动停止。';
            }
          }
        }
      }
    }

    if (!handledAnalytical) {
      while (executedSteps < effectiveMaxSteps) {
        const preCheck = checkStopPolicyBeforeTick(workState, stopPolicy, reg);
        if (preCheck) {
          stoppedBy = preCheck.stop;
          stopNotice = preCheck.notice;
          break;
        }
        const outcome = meditateFpInPlace(workState, reg, {
          silentLog: true,
          ...(plan.meditateMode ? { mode: plan.meditateMode } : {}),
        });
        if (!outcome.accepted) {
          stoppedBy = executedSteps === 0 ? 'rejected' : 'bottleneck';
          stopNotice = outcome.rejectReason ?? '修炼达到瓶颈，已自动停止。';
          break;
        }
        executedSteps += 1;
        lastTickSummary = outcome.summary;
        if (outcome.breakthrough) {
          anyBreakthrough = true;
          if (stopOnBreak) {
            stoppedBy = 'breakthrough';
            break;
          }
        }
        if (executedSteps >= effectiveMaxSteps) {
          stoppedBy = 'completed';
          stopNotice = capNotice();
          break;
        }
        const postCheck = checkStopPolicyBeforeTick(workState, stopPolicy, reg);
        if (postCheck) {
          stoppedBy = postCheck.stop;
          stopNotice = postCheck.notice;
          break;
        }
      }
    }
  }

  let finalText: string;
  const events: GameEvent[] = [];

  if (executedSteps === 0) {
    finalText = stopNotice ?? '未能执行本次修炼。';
    events.push({ type: 'SYSTEM_NOTICE', text: finalText, severity: 'warn' });
    return {
      nextState: workState,
      events,
      textBlocks: [makeBatchNoticeBlock(workState, finalText, 'warning', CULTIVATE_REPLACE_KEY)],
      executedSteps: 0,
      stoppedBy,
    };
  }

  const batchSummary = buildCultivationBatchSummary(
    plan,
    workState,
    executedSteps,
    startMaxFp,
    startFp,
    startSkillLv,
    reg,
  );
  pushRecentLog(workState, batchSummary);

  const baseLiveText = executedSteps > 1 ? batchSummary : lastTickSummary;
  finalText = mergeBatchSummaryWithStop(baseLiveText, stopNotice);

  events.push({
    type: 'CULTIVATION_PROGRESS',
    kind: lastEventKind,
    summary: batchSummary,
    breakthrough: anyBreakthrough,
  });
  if (stopNotice) {
    events.push({ type: 'SYSTEM_NOTICE', text: finalText, severity: 'warn' });
  }

  return {
    nextState: workState,
    events,
    textBlocks: [
      makeBatchNoticeBlock(
        workState,
        finalText,
        anyBreakthrough || executedSteps > 1 ? 'emphasis' : 'plain',
        CULTIVATE_REPLACE_KEY,
      ),
    ],
    executedSteps,
    stoppedBy,
  };
}
