import type { ContentRegistry } from '@wuxia/content-schema';
import {
  learnSkillInPlace,
  meditateFpInPlace,
  meditateMpInPlace,
  practiceSkillInPlace,
  type CultivationTickOutcome,
} from './cultivation.js';
import { step } from './engine.js';
import type {
  BatchGranularity,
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

function checkStopPolicyBeforeTick(
  state: GameState,
  policy: StopPolicy,
  reg: ContentRegistry,
  isCultivation: boolean,
  granularity: BatchGranularity,
): { stop: BatchStopReason; notice: string } | null {
  if (state.offlineSession !== null) {
    return { stop: 'rejected', notice: '你正在闭关修行中，请先出关结算后再行修炼。' };
  }
  if (policy.stopOnEncounter && state.activeCombat !== null) {
    return { stop: 'encounter', notice: '突遇强敌交战，已自动中断当前行动！' };
  }

  const d = derivePlayerStats(state.player, reg);
  // AUD-15: 20% hunger/thirst auto-stop applies ONLY to continuous 'until_stop' batching.
  // 'single' and 'one_step' rely on the food<=0 || water<=0 hard floor inside cultivation.ts.
  const applySurvivalInterrupt = !isCultivation || granularity === 'until_stop';
  const minHunger = applySurvivalInterrupt
    ? (policy.minHungerRatio ??
      (isCultivation ? reg.balance.cultivation.min_hunger_interrupt_ratio : 0))
    : 0;
  const minThirst = applySurvivalInterrupt
    ? (policy.minThirstRatio ??
      (isCultivation ? reg.balance.cultivation.min_thirst_interrupt_ratio : 0))
    : 0;

  if (minHunger > 0 && d.maxFood > 0 && state.player.food / d.maxFood < minHunger) {
    return {
      stop: 'hunger_low',
      notice: `饱食度低于 ${Math.round(minHunger * 100)}%（当前 ${state.player.food}/${d.maxFood}），已自动停歇，请先饮食用膳。`,
    };
  }
  if (minThirst > 0 && d.maxWater > 0 && state.player.water / d.maxWater < minThirst) {
    return {
      stop: 'thirst_low',
      notice: `饮水度低于 ${Math.round(minThirst * 100)}%（当前 ${state.player.water}/${d.maxWater}），已自动停歇，请先饮水补给。`,
    };
  }
  if (
    policy.minHpRatio !== undefined &&
    policy.minHpRatio > 0 &&
    d.fullHp > 0 &&
    state.player.hp / d.fullHp < policy.minHpRatio
  ) {
    return {
      stop: 'hp_low',
      notice: `气血偏低（当前 ${state.player.hp}/${d.fullHp}），已自动中断行动。`,
    };
  }

  return null;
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
  const effectiveMaxSteps =
    plan.granularity === 'single'
      ? Math.min(1, Math.max(1, plan.maxSteps))
      : Math.max(1, plan.maxSteps);

  const startMaxFp = initialState.player.maxfp;
  const startFp = initialState.player.fp;
  const startMaxMp = initialState.player.maxmp;
  const startMp = initialState.player.mp;
  const startSkillLv = plan.skillId ? (initialState.player.skills[plan.skillId]?.level ?? 0) : 0;

  const buildCultivationBatchSummary = (state: GameState): string => {
    if (plan.kind === 'meditate_fp') {
      const endMaxFp = state.player.maxfp;
      const endFp = state.player.fp;
      if (endMaxFp > startMaxFp) {
        return `打坐 ${executedSteps} 次：内力上限 ${startMaxFp} → ${endMaxFp}（当前 ${endFp}/${endMaxFp}）。`;
      }
      if (endFp > endMaxFp) {
        const target = Math.max(
          10,
          endMaxFp * reg.balance.cultivation.meditate_breakthrough_multiplier,
        );
        return `打坐 ${executedSteps} 次：蓄力冲关 ${endFp} / 破境需 ${target}（内力上限 ${endMaxFp}）。`;
      }
      return `打坐 ${executedSteps} 次：内力 ${startFp} → ${endFp}/${endMaxFp}。`;
    }
    if (plan.kind === 'meditate_mp') {
      const endMaxMp = state.player.maxmp;
      const endMp = state.player.mp;
      if (endMaxMp > startMaxMp) {
        return `冥思 ${executedSteps} 次：法力上限 ${startMaxMp} → ${endMaxMp}（当前 ${endMp}/${endMaxMp}）。`;
      }
      return `冥思 ${executedSteps} 次：法力 ${startMp} → ${endMp}/${endMaxMp}。`;
    }
    const skillName = plan.skillId ? (reg.getSkill(plan.skillId)?.name ?? plan.skillId) : '武学';
    const endLv = plan.skillId ? (state.player.skills[plan.skillId]?.level ?? 0) : 0;
    const verb = plan.kind === 'learn' ? '请教' : '演练';
    if (endLv > startSkillLv) {
      return `${verb}【${skillName}】${executedSteps} 次：升至第 ${endLv} 级（+${endLv - startSkillLv} 级）。`;
    }
    return `${verb}【${skillName}】${executedSteps} 次（当前第 ${endLv} 级）。`;
  };

  const commitBatchSummaryLog = (): string | null => {
    if (!isCultivation || executedSteps <= 0 || summaryLogged) return null;
    summaryLogged = true;
    const summary = buildCultivationBatchSummary(currentState);
    pushRecentLog(currentState, summary);
    return summary;
  };

  return {
    nextStep(): BatchTickResult {
      if (finished) {
        const msg = '本次批量行动已结束。';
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

      const preCheck = checkStopPolicyBeforeTick(
        currentState,
        stopPolicy,
        reg,
        isCultivation,
        plan.granularity,
      );
      if (preCheck) {
        finished = true;
        lastStopReason = preCheck.stop;
        const summary = commitBatchSummaryLog();
        const combinedText = summary ? `${summary}（随后中断：${preCheck.notice}）` : preCheck.notice;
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

      // Cultivation modes: learn / practice / meditate_fp / meditate_mp (AUD-03: silent per-tick logs)
      const workState = cloneState(currentState);
      let outcome: CultivationTickOutcome;
      if (plan.kind === 'learn') {
        if (!plan.npcId || !plan.skillId) {
          outcome = {
            accepted: false,
            rejectReason: '缺少请教对象或武学目标。',
            breakthrough: false,
            summary: '',
            events: [],
            textBlocks: [],
          };
        } else {
          outcome = learnSkillInPlace(workState, plan.npcId, plan.skillId, reg, { silentLog: true });
        }
      } else if (plan.kind === 'practice') {
        if (!plan.skillId) {
          outcome = {
            accepted: false,
            rejectReason: '缺少练功目标武学。',
            breakthrough: false,
            summary: '',
            events: [],
            textBlocks: [],
          };
        } else {
          outcome = practiceSkillInPlace(workState, plan.skillId, reg, { silentLog: true });
        }
      } else if (plan.kind === 'meditate_fp') {
        outcome = meditateFpInPlace(workState, reg, { silentLog: true });
      } else {
        outcome = meditateMpInPlace(workState, reg, { silentLog: true });
      }

      if (!outcome.accepted) {
        finished = true;
        lastStopReason = executedSteps === 0 ? 'rejected' : 'bottleneck';
        const summary = commitBatchSummaryLog();
        const reason = outcome.rejectReason ?? '修炼达到瓶颈，已自动停止。';
        const combinedText = summary ? `${summary}（随后中断：${reason}）` : reason;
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
        const postCheck = checkStopPolicyBeforeTick(
          currentState,
          stopPolicy,
          reg,
          true,
          plan.granularity,
        );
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
          : `[第 ${executedSteps} 次] ${outcome.summary}`;
      const liveText = postStopNotice ? `${baseLiveText}（随后中断：${postStopNotice}）` : baseLiveText;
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
 * Synchronous convenience wrapper around createBatchStepper (ideal for CLI, tests, and one-shot fast batches).
 */
export function stepBatch(
  state: GameState,
  plan: BatchPlan,
  stopPolicy: StopPolicy,
  reg: ContentRegistry,
): BatchStepResult {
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
