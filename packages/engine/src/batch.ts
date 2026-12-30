import type { ContentRegistry } from '@wuxia/content-schema';
import {
  MAX_STUDY_TICKS,
  accumulateCultivationTime,
  learnSkillInPlace,
  meditateFpInPlace,
  practiceSkillInPlace,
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
import { cloneState, createTextBlock, pushRecentLog } from './state-utils.js';
import { derivePlayerStats } from './stats.js';

export const CULTIVATE_REPLACE_KEY = 'cultivate_live';
export const WALK_REPLACE_KEY = 'walk_live';
export const MAX_BATCH_TICKS = 50_000;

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

function runSingleCultivationTickInPlace(
  workState: GameState,
  plan: BatchPlan,
  reg: ContentRegistry,
): CultivationTickOutcome {
  if (plan.kind === 'learn') {
    if (!plan.npcId || !plan.skillId) {
      return {
        accepted: false,
        rejectReason: '缺少请教对象或武学目标。',
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    return learnSkillInPlace(workState, plan.npcId, plan.skillId, reg, { silentLog: true });
  }
  if (plan.kind === 'practice') {
    if (!plan.skillId) {
      return {
        accepted: false,
        rejectReason: '缺少练功目标武学。',
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    return practiceSkillInPlace(workState, plan.skillId, reg, { silentLog: true });
  }
  if (plan.kind === 'study_pot') {
    if (!plan.skillId) {
      return {
        accepted: false,
        rejectReason: '缺少耗潜能练目标武学。',
        breakthrough: false,
        summary: '',
        events: [],
        textBlocks: [],
      };
    }
    return studyPotSkillInPlace(workState, plan.skillId, reg, { silentLog: true });
  }
  return meditateFpInPlace(workState, reg, {
    silentLog: true,
    ...(plan.meditateMode ? { mode: plan.meditateMode } : {}),
  });
}

/**
 * Interruptible foreground batch stepper (supports single / one_step / until_stop).
 * Every cultivation tick writes a TextBlock with shared `replaceKey: 'cultivate_live'`
 * so the UI updates one line cleanly in place and the player can stop on any tick.
 */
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
  const hardCap = plan.kind === 'study_pot' ? MAX_STUDY_TICKS : MAX_BATCH_TICKS;
  const effectiveMaxSteps =
    plan.granularity === 'single'
      ? 1
      : Math.min(hardCap, Math.max(1, Math.floor(plan.maxSteps)));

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

  return {
    nextStep(): BatchTickResult {
      if (finished) {
        const msg = '本次连续修炼已结束。';
        return {
          nextState: cloneState(currentState),
          events: [],
          textBlock: createTextBlock(currentState, 'system_notice', [{ kind: 'plain', text: msg }], {
            replaceKey,
          }),
          executedSteps,
          done: true,
          stoppedBy: lastStopReason,
        };
      }

      if (executedSteps >= effectiveMaxSteps) {
        finished = true;
        lastStopReason = 'completed';
        const msg = `已完成预定 ${executedSteps} 步行动。`;
        return {
          nextState: cloneState(currentState),
          events: [],
          textBlock: createTextBlock(currentState, 'system_notice', [{ kind: 'emphasis', text: msg }], {
            replaceKey,
          }),
          executedSteps,
          done: true,
          stoppedBy: 'completed',
        };
      }

      const preCheck = checkStopPolicyBeforeTick(currentState, stopPolicy, reg);
      if (preCheck) {
        finished = true;
        lastStopReason = preCheck.stop;
        const summary = commitBatchSummaryLog();
        const combinedText = summary ? mergeBatchSummaryWithStop(summary, preCheck.notice) : preCheck.notice;
        return {
          nextState: cloneState(currentState),
          events: [{ type: 'SYSTEM_NOTICE', text: combinedText, severity: 'warn' }],
          textBlock: createTextBlock(
            currentState,
            'system_notice',
            [
              summary
                ? { kind: 'emphasis', text: combinedText }
                : { kind: 'warning', text: combinedText, meta: { severity: 'warn' } },
            ],
            { replaceKey },
          ),
          executedSteps,
          done: true,
          stoppedBy: preCheck.stop,
        };
      }

      // Walk path mode
      if (plan.kind === 'walk_path') {
        const path = plan.pathNodeIds ?? [];
        const targetNodeId = path[executedSteps];
        if (!targetNodeId) {
          finished = true;
          lastStopReason = 'completed';
          const msg = `赶路完成，共行进 ${executedSteps} 步。`;
          return {
            nextState: cloneState(currentState),
            events: [],
            textBlock: createTextBlock(currentState, 'system_notice', [{ kind: 'emphasis', text: msg }], {
              replaceKey,
            }),
            executedSteps,
            done: true,
            stoppedBy: 'completed',
          };
        }

        const res = step(currentState, { type: 'MOVE', targetNodeId }, reg);
        currentState = res.nextState;
        if (!res.accepted) {
          finished = true;
          lastStopReason = executedSteps === 0 ? 'rejected' : 'bottleneck';
          return {
            nextState: cloneState(currentState),
            events: res.events,
            textBlock: createTextBlock(
              currentState,
              'system_notice',
              [{ kind: 'warning', text: res.rejectReason ?? '去路受阻，已停止赶路。' }],
              { replaceKey },
            ),
            executedSteps,
            done: true,
            stoppedBy: lastStopReason,
          };
        }

        executedSteps += 1;
        const hitEnd = executedSteps >= path.length || executedSteps >= effectiveMaxSteps;
        if (hitEnd) {
          finished = true;
          lastStopReason = 'completed';
        }
        const nodeName = reg.getNode(currentState.currentNodeId)?.name ?? currentState.currentNodeId;
        const walkText = `赶路中（第 ${executedSteps}/${path.length} 步）：抵达【${nodeName}】。`;
        return {
          nextState: cloneState(currentState),
          events: res.events,
          textBlock: createTextBlock(currentState, 'system_notice', [{ kind: 'plain', text: walkText }], {
            replaceKey,
          }),
          executedSteps,
          done: hitEnd,
          ...(hitEnd ? { stoppedBy: 'completed' as const } : {}),
        };
      }

      // Cultivation modes: learn / practice / study_pot / meditate_fp (AUD-03: silent per-tick logs)
      const workState = cloneState(currentState);
      const outcome = runSingleCultivationTickInPlace(workState, plan, reg);

      if (!outcome.accepted) {
        finished = true;
        lastStopReason = executedSteps === 0 ? 'rejected' : 'bottleneck';
        const summary = commitBatchSummaryLog();
        const reason = outcome.rejectReason ?? '修炼达到瓶颈，已自动停止。';
        const combinedText = summary ? mergeBatchSummaryWithStop(summary, reason) : reason;
        return {
          nextState: cloneState(currentState),
          events: [{ type: 'SYSTEM_NOTICE', text: combinedText, severity: 'warn' }],
          textBlock: createTextBlock(
            currentState,
            'system_notice',
            [
              summary
                ? { kind: 'emphasis', text: combinedText }
                : { kind: 'warning', text: combinedText, meta: { severity: 'warn' } },
            ],
            { replaceKey },
          ),
          executedSteps,
          done: true,
          stoppedBy: lastStopReason,
        };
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

      const baseLiveText =
        done && executedSteps > 1 && finalBatchSummary
          ? finalBatchSummary
          : outcome.summary;
      const liveText = mergeBatchSummaryWithStop(baseLiveText, postStopNotice);
      return {
        nextState: cloneState(currentState),
        events: outcome.events,
        textBlock: createTextBlock(
          currentState,
          'system_notice',
          [{ kind: outcome.breakthrough ? 'emphasis' : 'plain', text: liveText }],
          { replaceKey },
        ),
        executedSteps,
        done,
        ...(stoppedBy ? { stoppedBy } : {}),
      };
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
  // Walk path keeps per-step room events via createBatchStepper
  if (plan.kind === 'walk_path') {
    const stepper = createBatchStepper(state, plan, stopPolicy, reg);
    const allEvents: GameEvent[] = [];
    const allBlocks: TextBlock[] = [];
    let latest: BatchTickResult;
    const safetyCap = Math.max(1, plan.maxSteps) + 2;
    let guard = 0;
    do {
      latest = stepper.nextStep();
      allEvents.push(...latest.events);
      allBlocks.push(latest.textBlock);
      guard += 1;
    } while (!latest.done && guard < safetyCap);

    return {
      nextState: latest.nextState,
      events: allEvents,
      textBlocks: allBlocks,
      executedSteps: latest.executedSteps,
      stoppedBy: latest.stoppedBy ?? 'completed',
    };
  }

  const workState = cloneState(state);
  const hardCap = plan.kind === 'study_pot' ? MAX_STUDY_TICKS : MAX_BATCH_TICKS;
  const effectiveMaxSteps =
    plan.granularity === 'single'
      ? 1
      : Math.min(hardCap, Math.max(1, Math.floor(plan.maxSteps)));

  const startMaxFp = state.player.maxfp;
  const startFp = state.player.fp;
  const startSkillLv = plan.skillId ? (state.player.skills[plan.skillId]?.level ?? 0) : 0;

  let executedSteps = 0;
  let stoppedBy: BatchStopReason = 'completed';
  let anyBreakthrough = false;
  let lastTickSummary = '';
  let stopNotice: string | null = null;
  const lastEventKind: 'learn' | 'practice' | 'study_pot' | 'meditate_fp' = plan.kind;

  const isAnalyticalBreakthroughMed =
    plan.kind === 'meditate_fp' &&
    (plan.meditateMode === undefined || plan.meditateMode === 'breakthrough') &&
    !(stopPolicy.minHpRatio !== undefined && stopPolicy.minHpRatio > 0);

  while (executedSteps < effectiveMaxSteps) {
    const preCheck = checkStopPolicyBeforeTick(workState, stopPolicy, reg);
    if (preCheck) {
      stoppedBy = preCheck.stop;
      stopNotice = preCheck.notice;
      break;
    }

    // Analytical +1 maxfp breakthrough stepping with remainingTicks budget
    if (isAnalyticalBreakthroughMed && workState.activeCombat === null) {
      const derived = derivePlayerStats(workState.player, reg);
      const forceSlot = derived.slots.force;
      const curNode = reg.getNode(workState.currentNodeId);
      const canFastBreak =
        Boolean(forceSlot.activeSkill && !forceSlot.activeSkill.is_basic && forceSlot.specialLevel > 0) &&
        derived.fullFp > 0 &&
        workState.player.maxfp < derived.fullFp &&
        Boolean(curNode?.safe_zone) &&
        workState.player.maxhp >= derived.fullHp;

      if (canFastBreak) {
        const gain = Math.max(5, Math.floor(forceSlot.effectiveLevel / 2) + Math.floor(derived.bon / 2));
        const oldFp = workState.player.fp;
        const oldMaxFp = workState.player.maxfp;
        const targetBreakthrough = Math.max(
          10,
          oldMaxFp * reg.balance.cultivation.meditate_breakthrough_multiplier,
        );
        const fpNeeded = Math.max(0, targetBreakthrough - oldFp);
        const ticksToBreak = Math.max(1, Math.ceil(fpNeeded / gain));
        const remainingTicks = effectiveMaxSteps - executedSteps;
        const perCapSec = reg.balance.clock.meditate_10cap_sec / 10;
        const fillNeed = Math.max(0, oldMaxFp - oldFp);
        const breakSpan = Math.max(10, targetBreakthrough - oldMaxFp);
        const remainingBreak = Math.max(0, targetBreakthrough - Math.max(oldFp, oldMaxFp));

        if (ticksToBreak <= remainingTicks) {
          const fillSec =
            oldMaxFp > 0
              ? (reg.balance.clock.meditate_fill_only_sec * fillNeed) / oldMaxFp
              : 0;
          const breakSec = (perCapSec * remainingBreak) / breakSpan;
          const oldFullHp = derived.fullHp;
          workState.player.maxfp = Math.min(derived.fullFp, oldMaxFp + 1);
          workState.player.fp = workState.player.maxfp;
          const newFullHp = derivePlayerStats(workState.player, reg).fullHp;
          const hpGrowth = Math.max(0, newFullHp - oldFullHp);
          if (hpGrowth > 0) {
            workState.player.fullHp = newFullHp;
            workState.player.maxhp = Math.min(newFullHp, workState.player.maxhp + hpGrowth);
            workState.player.hp = Math.min(workState.player.maxhp, workState.player.hp + hpGrowth);
          }
          accumulateCultivationTime(workState, fillSec + breakSec, reg);
          executedSteps += ticksToBreak;
          anyBreakthrough = true;
          lastTickSummary = `打坐修内完成：内力上限 ${oldMaxFp} → ${workState.player.maxfp}，气血上限升至 ${workState.player.fullHp}！`;
          if (stopPolicy.stopOnBreakthrough || plan.granularity === 'one_step') {
            stoppedBy = 'breakthrough';
            break;
          }
          continue;
        }

        // Not enough ticks remaining to reach breakthrough -> advance exact remainingTicks cleanly
        const totalGain = remainingTicks * gain;
        const fillUsed = Math.min(totalGain, fillNeed);
        const breakGain = Math.max(0, totalGain - fillUsed);
        const creditedBreak = Math.min(breakGain, remainingBreak);
        const fillSec =
          oldMaxFp > 0
            ? (reg.balance.clock.meditate_fill_only_sec * fillUsed) / oldMaxFp
            : 0;
        const breakSec = (perCapSec * creditedBreak) / breakSpan;
        workState.player.fp += totalGain;
        accumulateCultivationTime(workState, fillSec + breakSec, reg);
        executedSteps += remainingTicks;
        lastTickSummary = `打坐聚气：已蓄 ${workState.player.fp}/${targetBreakthrough}，满后上限 +1。`;
        stoppedBy = 'completed';
        break;
      }
    }

    const outcome = runSingleCultivationTickInPlace(workState, plan, reg);
    if (!outcome.accepted) {
      stoppedBy = executedSteps === 0 ? 'rejected' : 'bottleneck';
      stopNotice = outcome.rejectReason ?? '修炼达到瓶颈，已自动停止。';
      break;
    }

    executedSteps += 1;
    lastTickSummary = outcome.summary;
    if (outcome.breakthrough) {
      anyBreakthrough = true;
      if (stopPolicy.stopOnBreakthrough || plan.granularity === 'one_step') {
        stoppedBy = 'breakthrough';
        break;
      }
    }
    if (executedSteps >= effectiveMaxSteps) {
      stoppedBy = 'completed';
      break;
    }
    const postCheck = checkStopPolicyBeforeTick(workState, stopPolicy, reg);
    if (postCheck) {
      stoppedBy = postCheck.stop;
      stopNotice = postCheck.notice;
      break;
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
      textBlocks: [
        createTextBlock(
          workState,
          'system_notice',
          [{ kind: 'warning', text: finalText, meta: { severity: 'warn' } }],
          { replaceKey: CULTIVATE_REPLACE_KEY },
        ),
      ],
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
      createTextBlock(
        workState,
        'system_notice',
        [{ kind: anyBreakthrough || executedSteps > 1 ? 'emphasis' : 'plain', text: finalText }],
        { replaceKey: CULTIVATE_REPLACE_KEY },
      ),
    ],
    executedSteps,
    stoppedBy,
  };
}
