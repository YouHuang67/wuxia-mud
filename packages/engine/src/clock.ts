import type { ContentRegistry } from '@wuxia/content-schema';
import { clampInt } from './formulas.js';
import type {
  GameEvent,
  IdleCarryTuple,
  IdleRateSnapshot,
  IdleRateTuple,
  IdleTickComputation,
  PendingIdlePreview,
  PendingIdlePreviewOptions,
  TextBlock,
} from './protocol-types.js';
import type { GameState } from './state-types.js';
import { createNoticeBlock, pushRecentLog, rejectOutcome } from './state-utils.js';
import { applyFullHpGrowth, derivePlayerStats, isActiveSectForce, syncPlayerDerivedCaps } from './stats.js';

export const IDLE_DENOMINATOR = 3600;
/**
 * 10-year integer overflow guardrail (315,360,000s) when offline_cap_sec === 0 (unlimited):
 * Even at max realm (r=49, 2.15x pot ~184,952/h, exp ~169,856/h), rate * 315_360_000 ~= 5.83e13 << MAX_SAFE_INTEGER (9.01e15).
 */
export const MAX_SAFE_IDLE_SEC = 315_360_000;

export const DEFAULT_REAL_AGE_YEAR_SEC = 6048;

export interface AdvanceTimeOptions {
  consumeSurvival: boolean;
  advanceAge?: boolean;
  intervalSec?: number;
  isCultivation?: boolean;
}

export interface AdvanceTimeSummary {
  hungerTicks: number;
  agedYears: number;
}

/**
 * Advances discrete virtualTimeSec and applies unconditional out-of-combat passive HP/FP recovery.
 * v0.2.0 ([PM-V020-P0-01]): Aging is exclusively anchored to real-time RESOLVE_IDLE;
 * advanceVirtualTime NEVER increments age or ageProgressSec.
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
  const agedYears = 0;

  let hungerTicks = 0;
  if (options.consumeSurvival) {
    const interval = Math.max(
      1,
      options.intervalSec ??
        (options.isCultivation
          ? reg.balance.clock.cultivation_hunger_interval_sec
          : reg.balance.clock.digest_interval_sec),
    );

    const remKey = options.isCultivation ? 'cultivationClockRemSec' : 'digestClockRemSec';
    state[remKey] += safeDelta;
    hungerTicks = Math.floor(state[remKey] / interval);
    state[remKey] %= interval;

    if (hungerTicks > 0 && state.activeCombat === null) {
      const p = state.player;
      const maxHpGain = Math.min(p.fullHp - p.maxhp, hungerTicks);
      if (maxHpGain > 0) {
        p.maxhp = Math.min(p.fullHp, p.maxhp + maxHpGain);
      }
      const hpStep = Math.max(2, Math.floor(p.fullHp / 40));
      p.hp = Math.min(p.maxhp, p.hp + Math.min(p.maxhp - p.hp, hpStep * hungerTicks));
      if (p.maxfp > 0 && p.fp < p.maxfp) {
        const fpStep = Math.max(2, Math.floor(p.maxfp / 30));
        p.fp = Math.min(p.maxfp, p.fp + Math.min(p.maxfp - p.fp, fpStep * hungerTicks));
      }
    }
  }

  syncPlayerDerivedCaps(state, reg);
  return { hungerTicks, agedYears };
}

export function formatIdleDurationZh(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  if (sec < 60) return `${sec}秒`;
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) {
    return `${days}日${hours > 0 ? `${hours}时` : ''}${mins > 0 ? `${mins}分` : ''}`;
  }
  if (hours > 0) {
    return `${hours}时${mins > 0 ? `${mins}分` : ''}`;
  }
  return `${mins}分`;
}

/**
 * Computes deterministic continuous idle rates (per hour) strictly from current GameState (v1.0.5 cubic curve):
 * - basePot/h  = 900 * (1 + 0.35*r + 0.020*r^2 + 0.00025*r^3) * pace
 * - baseExp/h  = 480 * (1 + 0.45*r + 0.032*r^2 + 0.00055*r^3) * pace
 * - baseGold/h = 36  * (1 + 0.30*r) * pace (STRICTLY isolated from M_idle!)
 * - ZHOUTIAN-CR-02: M_force requires non-basic sect force with specialLevel > 0.
 */
export function computeIdleRates(state: GameState, reg: ContentRegistry): IdleRateSnapshot {
  const d = derivePlayerStats(state.player, reg);
  const r = d.realmIndex;
  const r2 = r * r;
  const r3 = r2 * r;
  const paceScale = state.config.paceMode === 'fast' ? 1.0 : 0.6;

  const basePotPerHour = 900 * (1 + 0.35 * r + 0.02 * r2 + 0.00025 * r3) * paceScale;
  const baseExpPerHour = 480 * (1 + 0.45 * r + 0.032 * r2 + 0.00055 * r3) * paceScale;
  const baseGoldPerHour = 36 * (1 + 0.3 * r) * paceScale;

  const forceSlot = d.slots.force;
  const hasActiveSectForce = isActiveSectForce(forceSlot);
  const activeForceName = hasActiveSectForce ? (forceSlot.activeSkill?.name ?? null) : null;
  const idleRateBonus = hasActiveSectForce ? (forceSlot.activeSkill?.idle_rate_bonus ?? 0) : 0;
  const forceEffectiveLevel = hasActiveSectForce ? forceSlot.effectiveLevel : 0;

  const forceMultiplier = hasActiveSectForce
    ? 1 + Math.min(0.95, idleRateBonus + forceEffectiveLevel / 360)
    : 1.0;
  const intMultiplier = 1 + Math.min(0.2, Math.max(0, d.int - 14) * 0.004);
  const totalMultiplier = Math.min(2.15, forceMultiplier * intMultiplier);
  const bonusPct = Math.round((totalMultiplier - 1) * 100);

  const potPerHour = Math.round(basePotPerHour * totalMultiplier);
  const expPerHour = Math.round(baseExpPerHour * totalMultiplier);
  const goldPerHour = Math.round(baseGoldPerHour);

  return {
    realmIndex: r,
    paceScale,
    hasActiveSectForce,
    activeForceName,
    idleRateBonus,
    forceEffectiveLevel,
    forceMultiplier,
    intMultiplier,
    totalMultiplier,
    bonusPct,
    basePotPerHour,
    baseExpPerHour,
    baseGoldPerHour,
    potPerHour,
    expPerHour,
    goldPerHour,
  };
}

function sanitizeCarry(carry?: IdleCarryTuple): [number, number, number] {
  if (!carry || carry.length !== 3) return [0, 0, 0];
  return [
    clampInt(carry[0], 0, IDLE_DENOMINATOR - 1),
    clampInt(carry[1], 0, IDLE_DENOMINATOR - 1),
    clampInt(carry[2], 0, IDLE_DENOMINATOR - 1),
  ];
}

/**
 * Pure O(1) mod-3600 fixed-point continuous Zhoutian tick calculation (zero wall-clock calls, zero RNG):
 * - 60 x 1s ticks and 1 x 60s tick produce strictly 0 rounding drift.
 * - offline_cap_sec === 0 means unlimited (bounded only by 10-year MAX_SAFE_IDLE_SEC overflow guardrail).
 * - Optional maxRates (ZHOUTIAN-CR-01B) takes element-wise Math.min to block mid-combat rate inflation.
 */
export function computeIdleTick(
  state: GameState,
  reg: ContentRegistry,
  elapsedSec: number,
  carry?: IdleCarryTuple,
  maxRates?: IdleRateTuple,
): IdleTickComputation {
  const safeCarry = sanitizeCarry(carry);
  const rates = computeIdleRates(state, reg);
  const capSec = reg.balance.clock.offline_cap_sec;
  const effectiveCapSec = capSec > 0 ? Math.min(capSec, MAX_SAFE_IDLE_SEC) : MAX_SAFE_IDLE_SEC;

  const capRate = (rate: number, idx: 0 | 1 | 2): number =>
    maxRates && Number.isFinite(maxRates[idx]) && maxRates[idx] >= 0
      ? Math.min(rate, Math.floor(maxRates[idx]))
      : rate;
  const effectiveRates: IdleRateTuple = [
    capRate(rates.potPerHour, 0),
    capRate(rates.expPerHour, 1),
    capRate(rates.goldPerHour, 2),
  ];

  const rawSec = Number.isFinite(elapsedSec) && elapsedSec > 0 ? Math.floor(elapsedSec) : 0;
  const cappedSec = Math.min(rawSec, effectiveCapSec);
  const reachedCap = rawSec > 0 && capSec > 0 && rawSec >= capSec;

  const accPot = safeCarry[0] + effectiveRates[0] * cappedSec;
  const accExp = safeCarry[1] + effectiveRates[1] * cappedSec;
  const accGold = safeCarry[2] + effectiveRates[2] * cappedSec;

  const deltaPot = Math.floor(accPot / IDLE_DENOMINATOR);
  const deltaExp = Math.floor(accExp / IDLE_DENOMINATOR);
  const deltaGold = Math.floor(accGold / IDLE_DENOMINATOR);
  const nextCarry: [number, number, number] = [
    accPot % IDLE_DENOMINATOR,
    accExp % IDLE_DENOMINATOR,
    accGold % IDLE_DENOMINATOR,
  ];

  return {
    rawSec,
    cappedSec,
    reachedCap,
    capSec,
    rates,
    effectiveRates,
    deltaPot,
    deltaExp,
    deltaGold,
    nextCarry,
    hasAnyGain: deltaPot > 0 || deltaExp > 0 || deltaGold > 0,
  };
}

/**
 * Legacy v0.1.0 / v0.1.1 compatibility shim (~8 lines):
 * Converts a non-null legacy `state.offlineSession` into elapsed seconds for one-shot RESOLVE_IDLE migration.
 */
export function resolveLegacyOfflineSessionSec(
  state: GameState,
  nowUnixMs: number,
): number | null {
  const legacy = state.offlineSession;
  if (!legacy || !Number.isFinite(nowUnixMs) || !Number.isFinite(legacy.startedAtUnixMs)) {
    return null;
  }
  const diffSec = Math.floor((nowUnixMs - legacy.startedAtUnixMs) / 1000);
  return diffSec > 0 ? diffSec : 0;
}

/**
 * Pure read-only preview of pending real-time idle gains (0 state mutation, 0 RNG, 0 wall-clock calls).
 * Mirrors settleWallIdleOnState / resolveWallIdleInPlace identically via floor((nowMs - lastWallClockMs) / 1000)
 * and computeIdleTick mod-3600 fixed-point arithmetic so live exp/pot previews match real settlement with 0 drift.
 */
export function previewPendingIdle(
  state: GameState,
  reg: ContentRegistry,
  nowMs: number,
  options?: PendingIdlePreviewOptions,
): PendingIdlePreview {
  const toPreview = (tick: IdleTickComputation): PendingIdlePreview => ({
    deltaPot: tick.deltaPot,
    deltaExp: tick.deltaExp,
    deltaGold: tick.deltaGold,
    potPerHour: tick.effectiveRates[0],
    expPerHour: tick.effectiveRates[1],
    goldPerHour: tick.effectiveRates[2],
    elapsedSeconds: tick.cappedSec,
    nextCarry: tick.nextCarry,
    reachedCap: tick.reachedCap,
    hasAnyGain: tick.hasAnyGain,
  });

  const previewSec = (sec: number, carry = options?.carry, maxR = options?.maxRates): PendingIdlePreview =>
    toPreview(computeIdleTick(state, reg, sec, carry, maxR));

  if (state.activeCombat !== null || !Number.isFinite(nowMs)) return previewSec(0);
  const safeNowMs = Math.floor(nowMs);
  if (state.offlineSession !== null) {
    return previewSec(resolveLegacyOfflineSessionSec(state, safeNowMs) ?? 0, [0, 0, 0], undefined);
  }
  const lastMsRaw = options?.lastWallClockMs;
  if (lastMsRaw === undefined || !Number.isFinite(lastMsRaw) || lastMsRaw < 0) return previewSec(0);
  const safeLastMs = Math.floor(lastMsRaw);
  if (
    options?.maxSeenWallMs !== undefined &&
    (!Number.isFinite(options.maxSeenWallMs) ||
      options.maxSeenWallMs < 0 ||
      safeNowMs < Math.floor(options.maxSeenWallMs))
  ) {
    return previewSec(0);
  }
  const rawSec = safeNowMs > safeLastMs ? Math.floor((safeNowMs - safeLastMs) / 1000) : 0;
  return previewSec(rawSec > 0 ? rawSec : 0);
}

export interface ResolveIdleOptions {
  elapsedSec: number;
  carry?: IdleCarryTuple;
  quiet?: boolean;
  allowVitalRecovery?: boolean;
  maxRates?: IdleRateTuple;
}

export interface ResolveIdleOutcome {
  accepted: boolean;
  rejectReason?: string;
  events: GameEvent[];
  textBlocks: TextBlock[];
}

export function resolveWallIdleInPlace(
  state: GameState,
  options: ResolveIdleOptions,
  reg: ContentRegistry,
): ResolveIdleOutcome {
  if (!Number.isFinite(options.elapsedSec) || options.elapsedSec < 0) {
    return rejectOutcome('挂机结算时长异常，本次未入账。');
  }
  if (state.activeCombat !== null) {
    return rejectOutcome('战斗中暂缓挂机结算，待脱战后自动入账。');
  }

  // Idempotently clear any legacy v0.1.0/v0.1.1 offlineSession so old saves never double-settle.
  state.offlineSession = null;

  const tick = computeIdleTick(
    state,
    reg,
    options.elapsedSec,
    options.carry,
    options.maxRates,
  );

  state.player.potential += tick.deltaPot;
  state.player.exp += tick.deltaExp;
  state.player.gold += tick.deltaGold;

  let agedYears = 0;
  if (tick.cappedSec > 0) {
    advanceVirtualTime(
      state,
      tick.cappedSec,
      {
        consumeSurvival: false,
        advanceAge: false,
      },
      reg,
    );

    // Real-time O(1) aging exclusively anchored to RESOLVE_IDLE (1 week = 100 years => 6,048s = +1 year)
    if (reg.balance.clock.offline_advances_age) {
      const yearSec = Math.max(1, reg.balance.clock.real_age_year_sec ?? DEFAULT_REAL_AGE_YEAR_SEC);
      const prevProgress =
        typeof state.player.ageProgressSec === 'number' &&
        Number.isFinite(state.player.ageProgressSec) &&
        state.player.ageProgressSec >= 0
          ? Math.floor(state.player.ageProgressSec)
          : 0;
      const totalAgeSec = prevProgress + tick.cappedSec;
      agedYears = Math.floor(totalAgeSec / yearSec);
      state.player.ageProgressSec = totalAgeSec % yearSec;

      if (agedYears > 0) {
        const oldFullHp = derivePlayerStats(state.player, reg).fullHp;
        state.player.age += agedYears;
        applyFullHpGrowth(state, oldFullHp, reg);
      }
    }
  }

  const allowVitals = options.allowVitalRecovery ?? tick.cappedSec >= 60;
  let vitalsRecovered = false;
  if (allowVitals && tick.cappedSec > 0) {
    const hpBefore = state.player.hp;
    const fpBefore = state.player.fp;
    // Restore ONLY outer HP (hp = maxhp) and current FP (fp = max(fp, maxfp)); NEVER cure internal injury!
    state.player.hp = state.player.maxhp;
    state.player.fp = Math.max(state.player.fp, state.player.maxfp);
    vitalsRecovered = state.player.hp > hpBefore || state.player.fp > fpBefore;
  }

  const derivedAfter = syncPlayerDerivedCaps(state, reg);
  const quiet = options.quiet ?? tick.cappedSec < 60;

  const events: GameEvent[] = [
    {
      type: 'IDLE_SETTLED',
      elapsedSec: tick.rawSec,
      cappedSec: tick.cappedSec,
      deltaPot: tick.deltaPot,
      deltaExp: tick.deltaExp,
      deltaGold: tick.deltaGold,
      nextCarry: tick.nextCarry,
      vitalsRecovered,
      quiet,
    },
  ];

  const textBlocks: TextBlock[] = [];
  if (!quiet && (tick.hasAnyGain || vitalsRecovered || agedYears > 0)) {
    const metaParts: string[] = [];
    const rateNotCappedBelowCurrent = tick.effectiveRates[0] >= tick.rates.potPerHour;
    if (
      rateNotCappedBelowCurrent &&
      tick.rates.hasActiveSectForce &&
      tick.rates.activeForceName &&
      tick.rates.bonusPct > 0
    ) {
      metaParts.push(`${tick.rates.activeForceName} +${tick.rates.bonusPct}%`);
    }
    if (tick.reachedCap) {
      metaParts.push(`已达 ${Math.floor(tick.capSec / 3600)} 小时封顶`);
    } else if (tick.capSec <= 0) {
      metaParts.push('离线不限时');
    }
    if (agedYears > 0) {
      metaParts.push(`年长 +${agedYears} 岁`);
    }

    const vitalTail = vitalsRecovered
      ? state.player.maxhp < derivedAfter.fullHp
        ? ' · 气血内力已回满 · 尚有内伤'
        : ' · 气血内力已回满'
      : '';

    const metaPart = metaParts.length > 0 ? `（${metaParts.join(' · ')}）` : '';
    const summary = `挂机收益（${formatIdleDurationZh(tick.cappedSec)}）：潜能 +${tick.deltaPot} · 经验 +${tick.deltaExp} · 银两 +${tick.deltaGold}两${metaPart}${vitalTail}`;
    pushRecentLog(state, summary);
    textBlocks.push(createNoticeBlock(state, summary, 'emphasis'));
  }

  return { accepted: true, events, textBlocks };
}
