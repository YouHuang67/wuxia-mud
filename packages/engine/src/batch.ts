import type { ContentRegistry } from '@wuxia/content-schema';
import {
  BATCH_CAP_NOTICE,
  MAX_STUDY_TICKS,
  accumulateCultivationTime,
  applyFullHpGrowth,
  computeMeditateBreakthroughSec,
  learnSkillInPlace,
  meditateFpInPlace,
  practiceSkillInPlace,
  runSkillCultivationBatchInPlace,
  stripTrailingPunctuation,
  studyPotSkillInPlace,
  type CultivationTickOutcome,
} from './cultivation.js';
import { step } from './engine.js';
import { wcExt } from './forge.js';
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
    return { stop: 'encounter', notice: wcExt(reg, 302, '遇敌中断') };
  }

  if (policy.minHpRatio !== undefined && policy.minHpRatio > 0) {
    const d = derivePlayerStats(state.player, reg);
    if (d.fullHp > 0 && state.player.hp / d.fullHp < policy.minHpRatio) {
      return {
        stop: 'hp_low',
        notice: wcExt(reg, 303, '血低中断', state.player.hp, d.fullHp),
      };
    }
  }

  return null;
}

function mergeBatchSummaryWithStop(summary: string, stopNotice: string | null): string {
  const cleanStop = stopNotice ? stripTrailingPunctuation(stopNotice) : '';
  if (!cleanStop) return summary;
  const trimmed = summary.trim();
  return /）[。！]?$/.test(trimmed)
    ? `${trimmed.replace(/）[。！]?$/, '')}；${cleanStop}）。`
    : `${stripTrailingPunctuation(trimmed)}（${cleanStop}）。`;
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
      return wcExt(reg, 110, '修内完成', executedSteps, startMaxFp, endMaxFp, state.player.fullHp);
    }
    if (endMaxFp > startMaxFp) return wcExt(reg, 111, '修内{0}→{1}', startMaxFp, endMaxFp, state.player.fullHp);
    if (endFp > endMaxFp) return wcExt(reg, 221, '打坐聚气{0}/{1}满后上限 +1', endFp, Math.max(10, endMaxFp * reg.balance.cultivation.meditate_breakthrough_multiplier));
    return wcExt(reg, 304, '打坐回气 {0} 次：{1} → {2}/{3}', executedSteps, startFp, endFp, endMaxFp);
  }

  const skillName = plan.skillId ? (reg.getSkill(plan.skillId)?.name ?? plan.skillId) : '武功';
  const endLv = plan.skillId ? (state.player.skills[plan.skillId]?.level ?? 0) : 0;
  const verb = plan.kind === 'learn' ? '学武' : plan.kind === 'study_pot' ? '耗潜能练' : '免费自练';
  if (endLv > startSkillLv) {
    return wcExt(reg, 305, '{0}【{1}】升至{2}级', verb, skillName, endLv, endLv - startSkillLv);
  }
  return wcExt(reg, 306, '{0}【{1}】{2}次', verb, skillName, executedSteps, endLv);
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
      ? bad(wcExt(reg, 210, '目标不存在'))
      : learnSkillInPlace(workState, plan.npcId, plan.skillId, reg, { silentLog: true });
  }
  if (plan.kind === 'practice') {
    return !plan.skillId
      ? bad(wcExt(reg, 211, '目标不存在'))
      : practiceSkillInPlace(workState, plan.skillId, reg, { silentLog: true });
  }
  if (plan.kind === 'study_pot') {
    return !plan.skillId
      ? bad(wcExt(reg, 212, '目标不存在'))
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
      if (finished) return emit(wcExt(reg, 307, '修炼结束'), 'plain', true, lastStopReason);
      if (executedSteps >= effectiveMaxSteps) {
        finished = true;
        lastStopReason = 'completed';
        return emit(wcExt(reg, 308, '行动完毕', executedSteps), 'emphasis', true, 'completed');
      }

      const preCheck = checkStopPolicyBeforeTick(currentState, stopPolicy, reg);
      if (preCheck) return emitStop(preCheck.stop, preCheck.notice);

      if (plan.kind === 'walk_path') {
        const path = plan.pathNodeIds ?? [];
        const targetNodeId = path[executedSteps];
        if (!targetNodeId) {
          finished = true;
          lastStopReason = 'completed';
          return emit(wcExt(reg, 309, '赶路完成', executedSteps), 'emphasis', true, 'completed');
        }
        const res = step(currentState, { type: 'MOVE', targetNodeId }, reg);
        currentState = res.nextState;
        if (!res.accepted) {
          finished = true;
          lastStopReason = executedSteps === 0 ? 'rejected' : 'bottleneck';
          return emit(res.rejectReason ?? wcExt(reg, 310, '去路受阻'), 'warning', true, lastStopReason, res.events);
        }
        executedSteps += 1;
        const hitEnd = executedSteps >= path.length || executedSteps >= effectiveMaxSteps;
        if (hitEnd) {
          finished = true;
          lastStopReason = 'completed';
        }
        const nodeName = reg.getNode(currentState.currentNodeId)?.name ?? currentState.currentNodeId;
        return emit(
          wcExt(reg, 311, '抵达【{2}】', executedSteps, path.length, nodeName),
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
          outcome.rejectReason ?? wcExt(reg, 312, '遇瓶颈停'),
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
export function stepBatch(state: GameState, plan: BatchPlan, stopPolicy: StopPolicy, reg: ContentRegistry): BatchStepResult {
  const ws = cloneState(state), maxS = resolveEffectiveMaxSteps(plan);
  if (plan.kind === 'walk_path') {
    const path = plan.pathNodeIds ?? [], evs: GameEvent[] = [], blks: TextBlock[] = [];
    let cur = ws, steps = 0, why: BatchStopReason = 'completed';
    const pushW = (t: string, k: 'plain' | 'emphasis' | 'warning') => blks.push(makeBatchNoticeBlock(cur, t, k, WALK_REPLACE_KEY));
    while (steps < maxS) {
      const pre = checkStopPolicyBeforeTick(cur, stopPolicy, reg);
      if (pre) { why = pre.stop; evs.push({ type: 'SYSTEM_NOTICE', text: pre.notice, severity: 'warn' }); pushW(pre.notice, 'warning'); break; }
      const tid = path[steps];
      if (!tid) { pushW(wcExt(reg, 309, '赶路完成', steps), 'emphasis'); break; }
      const res = step(cur, { type: 'MOVE', targetNodeId: tid }, reg);
      cur = res.nextState;
      evs.push(...res.events);
      if (!res.accepted) { why = steps ? 'bottleneck' : 'rejected'; pushW(res.rejectReason ?? wcExt(reg, 310, '去路受阻'), 'warning'); break; }
      steps += 1;
      pushW(wcExt(reg, 311, '抵达【{2}】', steps, path.length, reg.getNode(cur.currentNodeId)?.name ?? cur.currentNodeId), 'plain');
      if (steps >= path.length) break;
    }
    return { nextState: cur, events: evs, textBlocks: blks, executedSteps: steps, stoppedBy: why };
  }

  const sMaxFp = state.player.maxfp, sFp = state.player.fp, sLv = plan.skillId ? (state.player.skills[plan.skillId]?.level ?? 0) : 0;
  let exec = 0, why: BatchStopReason = 'completed', anyBt = false, lastSum = '', stopNote: string | null = null;
  const stopOnBt = stopPolicy.stopOnBreakthrough || plan.granularity === 'one_step';
  const capNote = () => (plan.granularity === 'until_stop' || (plan.granularity === 'one_step' && !anyBt) ? BATCH_CAP_NOTICE : null);
  const setStop = (s: BatchStopReason, n: string | null = null) => { why = s; stopNote = n; };

  if (plan.kind !== 'meditate_fp') {
    const [ex, bt, hitCap, sReason, pStop, lSum] = runSkillCultivationBatchInPlace(ws, plan.kind, plan.npcId, plan.skillId, maxS, stopOnBt, reg, () => checkStopPolicyBeforeTick(ws, stopPolicy, reg));
    [exec, anyBt, lastSum] = [ex, bt, lSum];
    if (pStop) setStop(pStop.stop, pStop.notice);
    else if (sReason) setStop(exec ? 'bottleneck' : 'rejected', sReason);
    else if (anyBt && stopOnBt) why = 'breakthrough';
    else if (hitCap) stopNote = capNote();
  } else {
    const pre0 = checkStopPolicyBeforeTick(ws, stopPolicy, reg);
    let anal = Boolean(pre0);
    if (pre0) setStop(pre0.stop, pre0.notice);
    else if ((!plan.meditateMode || plan.meditateMode === 'breakthrough') && !(stopPolicy.minHpRatio && stopPolicy.minHpRatio > 0) && !ws.activeCombat) {
      const p = ws.player, d = derivePlayerStats(p, reg), fs = d.slots.force;
      if (isActiveSectForce(fs) && d.fullFp > 0 && p.maxfp < d.fullFp && reg.getNode(ws.currentNodeId)?.safe_zone && p.maxhp >= d.fullHp) {
        anal = true;
        const unlim = plan.granularity !== 'single' && (plan.maxSteps === undefined || plan.maxSteps >= MAX_BATCH_TICKS);
        const gain = Math.max(5, Math.floor(fs.effectiveLevel / 2) + Math.floor(d.bon / 2));
        const bm = reg.balance.cultivation.meditate_breakthrough_multiplier, perSec = reg.balance.clock.meditate_10cap_sec / 10, fillSec = reg.balance.clock.meditate_fill_only_sec;
        let dSec = 0, iters = 0, partial = false;
        while (p.maxfp < d.fullFp && iters < MAX_BATCH_TICKS) {
          const oldFp = p.fp, oldM = p.maxfp, tgt = Math.max(10, oldM * bm);
          const toBt = Math.max(1, Math.ceil(Math.max(0, tgt - oldFp) / gain)), rem = unlim ? toBt : maxS - exec, ok = toBt <= rem, used = ok ? toBt : rem;
          dSec += computeMeditateBreakthroughSec(oldFp, oldM, tgt, used * gain, fillSec, perSec, ok);
          exec += used;
          if (ok) {
            p.maxfp = Math.min(d.fullFp, oldM + 1);
            p.fp = p.maxfp;
            iters += 1;
            anyBt = true;
            if (stopOnBt) { why = 'breakthrough'; break; }
            if (!unlim && exec >= maxS) { partial = p.maxfp < d.fullFp; break; }
          } else {
            p.fp += used * gain;
            lastSum = wcExt(reg, 221, '打坐聚气{0}/{1}满后上限 +1', p.fp, tgt);
            partial = true;
            break;
          }
        }
        if (anyBt) {
          applyFullHpGrowth(ws, d.fullHp, reg);
          if (exec === 1) lastSum = wcExt(reg, 30, '修内{0}→{1}', sMaxFp, p.maxfp, p.fullHp);
        }
        if (dSec > 0) accumulateCultivationTime(ws, dSec, reg);
        if (partial || (iters >= MAX_BATCH_TICKS && p.maxfp < d.fullFp)) stopNote = capNote();
        else if (!stopOnBt && p.maxfp >= d.fullFp) {
          const chk = meditateFpInPlace(ws, reg, { silentLog: true, mode: 'breakthrough' });
          if (!chk.accepted) setStop('bottleneck', chk.rejectReason ?? wcExt(reg, 312, '遇瓶颈停'));
        }
      }
    }
    if (!anal) {
      const mOpts = { silentLog: true, ...(plan.meditateMode ? { mode: plan.meditateMode } : {}) };
      while (exec < maxS) {
        const pre = checkStopPolicyBeforeTick(ws, stopPolicy, reg);
        if (pre) { setStop(pre.stop, pre.notice); break; }
        const out = meditateFpInPlace(ws, reg, mOpts);
        if (!out.accepted) { setStop(exec ? 'bottleneck' : 'rejected', out.rejectReason ?? wcExt(reg, 312, '遇瓶颈停')); break; }
        exec += 1;
        lastSum = out.summary;
        if (out.breakthrough) { anyBt = true; if (stopOnBt) { why = 'breakthrough'; break; } }
        if (exec >= maxS) { stopNote = capNote(); break; }
      }
    }
  }

  if (!exec) {
    const t = stopNote ?? wcExt(reg, 313, '无法修炼');
    return { nextState: ws, events: [{ type: 'SYSTEM_NOTICE', text: t, severity: 'warn' }], textBlocks: [makeBatchNoticeBlock(ws, t, 'warning', CULTIVATE_REPLACE_KEY)], executedSteps: 0, stoppedBy: why };
  }
  const sum = buildCultivationBatchSummary(plan, ws, exec, sMaxFp, sFp, sLv, reg);
  pushRecentLog(ws, sum);
  const fin = mergeBatchSummaryWithStop(exec > 1 ? sum : lastSum, stopNote);
  const evs: GameEvent[] = [{ type: 'CULTIVATION_PROGRESS', kind: plan.kind, summary: sum, breakthrough: anyBt }];
  if (stopNote) evs.push({ type: 'SYSTEM_NOTICE', text: fin, severity: 'warn' });
  return { nextState: ws, events: evs, textBlocks: [makeBatchNoticeBlock(ws, fin, anyBt || exec > 1 ? 'emphasis' : 'plain', CULTIVATE_REPLACE_KEY)], executedSteps: exec, stoppedBy: why };
}
