import type {
  CombatStatusKind,
  ContentRegistry,
  DamageCategory,
  ItemDef,
  NpcDef,
  SkillActiveMoveDef,
  SkillDef,
  WeaponType,
} from '@wuxia/content-schema';
import { resolveCombatBanter, resolveSettlementText } from './banter.js';
import { BOUNTY_ENEMY_ID_PREFIX, resolveCombatNpc } from './bounty.js';
import { advanceVirtualTime } from './clock.js';
import { evaluateCondition } from './conditions.js';
import { consumeUsableItemInPlace, giveItemInPlace } from './effects.js';
import { CUSTOM_WEAPON_ITEM_ID, wcExt } from './forge.js';
import {
  clampInt,
  computeExpGateForSkillLevel,
  computeInhaleOutcome,
  computeInjuryTierIndex,
  computeKfPower,
  computeKillMoralsDelta,
  computeMaxFpPlus,
  computePhysicalDamage,
  computeSkillUpgradeThreshold,
} from './formulas.js';
import type {
  CombatBeat,
  CombatFrameSnapshot,
  CombatQuoteMeta,
  ConfirmSpec,
  GameEvent,
  TextBlock,
  TextSpan,
} from './protocol-types.js';
import { leapName, recordCombatMemoryInPlace, resolveSocialTuple } from './social.js';
import type {
  ActiveCombatState,
  CombatGrowthTracker,
  CombatStatusEntry,
  GameState,
  SkillSlotKey,
} from './state-types.js';
import {
  SKILL_SLOT_LABELS_ZH,
  createNoticeBlock,
  createTextBlock,
  isNpcKilled,
  markNodeVisited,
  pushRecentLog,
  rejectOutcome,
  rollFloat,
  rollInt,
  rollPick,
} from './state-utils.js';
import {
  applyFullHpGrowth,
  deriveNpcCombatProfile,
  derivePlayerStats,
  hasCrossSectCatchup,
  isActiveSectForce,
  isSkillAllowedInSlot,
  resolveEffectiveSlotSkill,
  syncPlayerDerivedCaps,
  type EffectiveSlotSkill,
  type PlayerDerivedStats,
} from './stats.js';

export const MAX_STATUS_PDEF_BUFF = 35;
export const MAX_STATUS_EVA_BUFF = 55;
export const SPAR_FAMILIARITY_WINDOW_SEC = 180;
export const SPAR_FAMILIARITY_EXP_MULT = 0.7;
export const SPAR_FAMILIARITY_SKILL_MULT = 0.75;

export type CombatGrowthOutcome =
  | 'spar_win'
  | 'spar_loss'
  | 'duel_win'
  | 'defeat'
  | 'fled'
  | 'draw';

export type CombatGrowthTier =
  | 'none'
  | 'effort'
  | 'glancing'
  | 'penetrated'
  | 'spar_win'
  | 'duel_win';

export interface CombatGrowthSkillGain {
  skillId: string;
  skillName: string;
  gain: number;
  oldLevel: number;
  newLevel: number;
  newProgress: number;
  leveledUp: boolean;
  capped: boolean;
  capReason?: string;
}

export interface CombatGrowthSettlement {
  outcome: CombatGrowthOutcome;
  mode: 'spar' | 'duel';
  tier: CombatGrowthTier;
  playerRating: number;
  enemyRating: number;
  ratio: number;
  penetrated: boolean;
  sparFamiliar: boolean;
  expGain: number;
  potGain: number;
  skillGains: CombatGrowthSkillGain[];
  summaryText: string;
  shallowSuffix: boolean;
}

export interface CombatGrowthOptions {
  familiarityCheckTimeSec?: number;
}

function createEmptyCombatGrowthTracker(): CombatGrowthTracker {
  return {
    playerActions: 0,
    roundsFought: 0,
    directHitsLanded: 0,
    piercedHits: 0,
    directDamageDealt: 0,
    internalInjuryDealt: 0,
    usedSkills: {},
  };
}

function ensureCombatGrowthTracker(c: ActiveCombatState): CombatGrowthTracker {
  return (c.growthTrack ??= createEmptyCombatGrowthTracker());
}

function addTrackedDamage(c: ActiveCombatState, actualDmg: number, isDirect: boolean): void {
  if (actualDmg <= 0) return;
  const t = ensureCombatGrowthTracker(c);
  t.totalDamageDealt = Math.max(t.totalDamageDealt ?? 0, t.directDamageDealt) + actualDmg;
  if (isDirect) t.directDamageDealt += actualDmg;
}

function addSkillUseWeight(
  track: CombatGrowthTracker,
  skillId: string | null | undefined,
  weight: number,
): void {
  if (!skillId || weight <= 0) return;
  track.usedSkills[skillId] = (track.usedSkills[skillId] ?? 0) + weight;
}

function expEquivLv(exp: number): number {
  return Math.cbrt(10 * Math.max(0, exp));
}

function peerDuelExp(tierLv: number): number {
  return Math.round(55 + 5 * Math.max(0, tierLv - 10) + 0.38 * tierLv * tierLv + 0.0022 * tierLv * tierLv * tierLv);
}

/**
 * Pure closed-form combat growth & skill-proficiency settlement calculator (v1.0.5 Patch M1~M3):
 * - Zero RNG, deterministic from ratings (P/E), mode, outcome, and CombatGrowthTracker.
 * - Strictly monotonic non-win chain: 0 <= effort <= glancing <= penetrated < modeWinExp.
 * - Spar win factor 0.55 and 180s same-NPC familiarity decay (0.70x exp >= 1, 0.75x skill proficiency).
 */
export function computeCombatGrowthSettlement(
  state: GameState,
  npc: NpcDef,
  mode: 'spar' | 'duel',
  outcome: CombatGrowthOutcome,
  track: CombatGrowthTracker | undefined,
  enemyFullHp: number,
  reg: ContentRegistry,
  options?: CombatGrowthOptions,
): CombatGrowthSettlement {
  const t = track ?? createEmptyCombatGrowthTracker(), p = state.player, cs = npc.combat_stats;
  const fullEHp = Math.max(1, Math.floor(enemyFullHp || cs.full_hp || 1)), d = derivePlayerStats(p, reg);
  const topLv = Object.entries(p.skills).reduce((m, [id, l]) => (l.level > m && reg.getSkill(id)?.slot_category !== 'knowledge' ? l.level : m), 0);
  const pR = Math.max(5, d.compositeRealmScore, Math.floor(topLv * 0.75), expEquivLv(p.exp));
  const eR = Math.max(5, deriveNpcCombatProfile(npc, reg).compositeRealmScore, expEquivLv(cs.exp)), ratio = eR / pR;
  const fam = mode === 'spar' && (options?.familiarityCheckTimeSec ?? state.virtualTimeSec) < (state.cooldowns?.[`spar_fam_${npc.id}`] ?? 0);
  const stomp = ratio < 1 ? Math.max(0.05, Math.pow(ratio, 2.2)) : 1, gmF = (r: number) => Math.max(0.85, Math.pow(r, 0.6));
  const csExp = cs.exp_reward ?? 0, isBty = npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || npc.id.startsWith('npc_p3_escort_bandit_');
  const isHiM = eR >= 200 && pR > eR, wMult = isHiM ? gmF(ratio) : ratio >= 1 ? Math.min(1.8, 1 + 0.8 * (ratio - 1)) : stomp;
  const gmRef = Math.min(255, Math.max(eR, Math.min(pR, eR * 1.25)));
  const calcW = (ref: number) => {
    const dyn = peerDuelExp(ref);
    return Math.max(1, Math.round((isBty ? Math.round(dyn * 0.4) : csExp > 0 ? Math.max(Math.round(csExp * 2.5), dyn) : dyn) * wMult));
  };
  const modeWinExp = mode === 'duel'
    ? calcW(isHiM ? gmRef : csExp > 0 ? eR : Math.min(eR, pR * 1.8 + 10))
    : Math.max(1, Math.round(calcW(isHiM ? gmRef : Math.min(eR, pR * 1.45 + 6)) * 0.55));

  const c01 = (x: number) => Math.max(0, Math.min(1, x));
  const totDmg = Math.max(0, t.directDamageDealt, t.totalDamageDealt ?? 0), dmgR = totDmg / fullEHp;
  const overF = dmgR > 1 ? Math.min(0.5, 1 - 1 / dmgR) : 0, rGate = c01((ratio - 0.7) / 0.3), overB = 0.5 * rGate * overF;
  const uEnd = clampInt(Math.min(t.enemyAttacksEndured ?? 0, Math.floor(1.5 * t.playerActions), Math.floor(1.25 * t.roundsFought)) - 6, 0, 24);
  const sEnd = (1.5 * uEnd) / (uEnd + 12), endF = sEnd * (ratio < 1 ? rGate : Math.min(1.5, 1 + 0.5 * (ratio - 1)));
  const winB = Math.min(0.45, overB + 0.2 * endF), effWin = Math.round(modeWinExp * (1 + winB));

  const penetrated = t.piercedHits >= 1 && (totDmg >= Math.max(5, Math.floor(fullEHp * 0.02)) || t.internalInjuryDealt > 0);
  const glanced = !penetrated && totDmg >= Math.max(6, Math.floor(fullEHp * 0.01)) && t.roundsFought >= 2 && t.playerActions >= 1;
  const sqD = Math.sqrt(c01(dmgR));
  const [penM, glM, effM, effS, glS, penS] = mode === 'duel' ? [0.7, 0.32, 0.24, 0.18, 0.28, 0.65] : [0.85, 0.37, 0.3, 0.14, 0.22, 0.52];
  const capT = (prev: number, m: number, base = effWin) => (prev > 0 ? Math.min(prev, Math.max(1, Math.floor(base * m))) : 0);
  const penCap = capT(Math.max(0, modeWinExp - 1), Math.min(0.92, penM * (1 + winB)), modeWinExp);
  const glCap = capT(penCap, glM), effCap = capT(glCap, effM), lossM = 1 + 0.55 * endF;
  const baseP = peerDuelExp(Math.min(pR, eR)), rFac = Math.min(5, Math.max(1, t.roundsFought)) / 5;
  let rawEff = Math.round(baseP * effS * (0.35 + 0.65 * rFac) * stomp * lossM);
  if (t.roundsFought <= 1 && pR <= 8) rawEff = Math.min(rawEff, 6);
  const effV = effCap > 0 ? clampInt(Math.max(1, rawEff), 1, effCap) : 0;
  const glV = glCap > 0 ? clampInt(Math.round(baseP * glS * (0.8 + 0.2 * rFac + 0.25 * Math.min(0.4, sqD)) * (ratio >= 1 ? 1 + 0.25 * Math.min(ratio - 1, 1) : stomp) * (lossM + overB)), effV, glCap) : 0;
  const penV = penCap > 0 ? clampInt(Math.round(peerDuelExp(Math.min(eR, pR * 1.25 + 4)) * penS * (0.42 + 0.58 * sqD) * (ratio < 1 ? stomp : Math.min(1.5, 1 + 0.35 * (ratio - 1))) * (lossM + overB)), glV, penCap) : 0;

  let tier: CombatGrowthTier = 'effort', expGain = 0, qual = 0, shallowSuffix = false;
  if (outcome === 'duel_win' || outcome === 'spar_win') [tier, expGain, qual] = [outcome, effWin, outcome === 'duel_win' ? 1 : 0.75];
  else if ((outcome === 'fled' && !t.playerActions) || (!t.roundsFought && !t.playerActions)) [tier, shallowSuffix] = ['none', outcome === 'fled' || outcome === 'draw'];
  else if (penetrated) [tier, expGain, qual] = ['penetrated', penV, 0.3 + 0.45 * sqD];
  else if (outcome === 'fled' && (t.roundsFought < 2 || t.playerActions < 2)) [tier, shallowSuffix] = ['none', true];
  else if (glanced) [tier, expGain, qual] = ['glancing', glV, 0.24 + 0.1 * Math.min(0.4, sqD)];
  else [expGain, qual] = [effV, 0.15];

  if (mode === 'spar' && fam && expGain > 0) expGain = Math.max(1, Math.round(expGain * SPAR_FAMILIARITY_EXP_MULT));
  const potM = 1 + d.mastery.activePotPct / 100;
  const potGain = tier === 'none' || expGain <= 0 ? 0 : outcome === 'duel_win' ? Math.max(cs.pot_reward ?? 0, Math.round(expGain * 0.65 * potM)) : Math.round(expGain * 0.45 * potM);

  const skillGains: CombatGrowthSkillGain[] = [];
  if (qual > 0) {
    const postExp = p.exp + expGain, simL: Record<string, number> = {}, getL = (sid: string) => simL[sid] ?? p.skills[sid]?.level ?? 0;
    const cands: Array<[string, SkillDef, { level: number; progress: number }, number]> = [];
    let nbF = 0;
    for (const [sid, uses] of Object.entries(t.usedSkills)) {
      if (uses <= 0) continue;
      const def = reg.getSkill(sid), lr = p.skills[sid];
      if (def && lr && lr.level >= 1 && def.slot_category !== 'knowledge') {
        cands.push([sid, def, lr, uses]);
        if (!def.is_basic && def.slot_category === 'force') nbF += uses;
      }
    }
    cands.sort((a, b) => (a[1].is_basic === b[1].is_basic ? 0 : a[1].is_basic ? -1 : 1) || b[3] - a[3] || a[0].localeCompare(b[0]));
    const intF = 0.75 + d.int / 40, maxLv = reg.balance.character.max_skill_level;
    const fpU = (t.fpSpent ?? 0) > 0 && p.maxfp > 0 ? Math.min(12, Math.floor(((t.fpSpent ?? 0) * 16) / Math.max(400, p.maxfp))) : 0;
    const fBon = 0.4 * overF + 0.18 * sEnd;
    for (const [sid, def, lr, uses] of cands) {
      const oldL = getL(sid), th = computeSkillUpgradeThreshold(oldL), rSk = eR / Math.max(5, oldL), isGm = eR >= 200 && oldL > eR;
      const mSk = rSk >= 1 ? Math.min(1.6, 1 + 0.45 * (rSk - 1)) : isGm ? gmF(rSk) : Math.max(0.05, rSk * rSk);
      const uG = isGm ? 1 : c01((rSk - 0.5) * 3), uG2 = uG * uG;
      const roleW = def.is_basic ? 0.65 : def.slot_category === 'force' ? 0.85 : def.slot_category === 'dodge' || def.slot_category === 'parry' ? 0.75 : 1;
      const uRaw = uses + (def.slot_category === 'force' && oldL > 30 ? Math.min(uses, def.is_basic ? fpU : Math.floor((fpU * uses) / Math.max(1, nbF))) : 0);
      const fGate = oldL > 30 && (ratio >= 0.7 || isGm);
      const rawG = Math.floor((uRaw <= 16 ? uRaw : 16 + Math.min(12, (uRaw - 16) * 0.4)) * 2.4 * intF * qual * mSk * (1 + Math.max(0, th / 961 - 1) * 0.52 * roleW * uG2) * (fGate && t.playerActions >= 3 ? 1 + fBon * uG2 : 1));
      const cap = tier === 'effort' ? (fGate && sEnd > 0 ? Math.max(20, Math.floor(th * 0.008 * sEnd * uG2)) : Math.max(4, Math.min(20, Math.floor(th * 0.08)))) : Math.floor(th * 0.45) + 4;
      let bg = Math.min(cap, Math.max(rSk >= 0.5 ? 1 : 0, rawG));
      if (bg > 0 && hasCrossSectCatchup(p, def, oldL, reg)) bg = Math.min(cap, Math.floor((bg * 135) / 100));
      const gain = mode === 'spar' && fam ? Math.floor(bg * SPAR_FAMILIARITY_SKILL_MULT) : bg;
      if (gain <= 0) continue;
      const capReason = oldL >= maxLv ? '已满级' : !def.is_basic && def.required_basic && oldL >= getL(def.required_basic) ? wcExt(reg, 515, '追平基本功') : postExp < computeExpGateForSkillLevel(oldL) ? '经验不足' : undefined;
      let newL = oldL, newP = lr.progress + gain, lvUp = false, capped = false, effG = gain;
      if (newP >= th) {
        if (!capReason) { newL = oldL + 1; newP = Math.min(newP - th, computeSkillUpgradeThreshold(newL) - 1); lvUp = true; simL[sid] = newL; }
        else { newP = th - 1; capped = true; effG = Math.max(0, newP - lr.progress); }
      }
      if (lvUp || effG > 0) skillGains.push({ skillId: sid, skillName: def.name, gain: effG, oldLevel: oldL, newLevel: newL, newProgress: newP, leveledUp: lvUp, capped, ...(capped && capReason ? { capReason } : {}) });
    }
  }

  let summaryText = '';
  if (tier !== 'none') {
    const disp = [...skillGains].sort((a, b) => (+b.leveledUp - +a.leveledUp) || b.gain - a.gain || a.skillId.localeCompare(b.skillId));
    const skPart = disp.length ? wcExt(reg, 513, ' · 进度：{0}{1}', disp.slice(0, 3).map((sk) => `${sk.skillName} +${sk.gain}${sk.leveledUp ? `（突破 ${sk.newLevel} 级！）` : sk.capped ? wcExt(reg, 514, '(触限)') : ''}`).join('、'), disp.length > 3 ? `等${disp.length}门` : '') : '';
    const tags = [...(tier === 'penetrated' ? [ratio >= 1 ? '越级破防' : '破防感悟'] : []), ...(fam ? [tier === 'penetrated' ? '招路渐熟' : wcExt(reg, 458, '招路渐熟')] : [])];
    summaryText = `${tier === 'glancing' ? wcExt(reg, 456, '过招略有所得') : tier === 'effort' ? wcExt(reg, 457, '过招略有体悟') : '历练'}：实战经验 +${expGain}${potGain > 0 ? ` · 潜能 +${potGain}` : ''}${tags.length ? `（${tags.join('·')}）` : ''}${skPart}`;
  }
  return { outcome, mode, tier, playerRating: pR, enemyRating: eR, ratio, penetrated, sparFamiliar: fam, expGain, potGain, skillGains, summaryText, shallowSuffix };
}

/**
 * Single source of truth applying combat growth across all 6 combat exits.
 * For spar exits, MUST be invoked AFTER `restoreSparVitalsInPlace` so pre-spar vitals stay intact.
 */
export function applyCombatGrowthInPlace(
  state: GameState, npc: NpcDef, mode: 'spar' | 'duel', outcome: CombatGrowthOutcome,
  track: CombatGrowthTracker | undefined, enemyFullHp: number, reg: ContentRegistry, options?: CombatGrowthOptions,
): CombatGrowthSettlement {
  const st = computeCombatGrowthSettlement(state, npc, mode, outcome, track, enemyFullHp, reg, options), p = state.player;
  if (st.expGain > 0) p.exp += st.expGain;
  if (st.potGain > 0) p.potential += st.potGain;
  const hasS = st.skillGains.length > 0, oldF = hasS ? derivePlayerStats(p, reg).fullHp : p.fullHp;
  for (const sk of st.skillGains) { const l = p.skills[sk.skillId]; if (l) { l.level = sk.newLevel; l.progress = sk.newProgress; } }
  if (mode === 'spar' && (st.expGain > 0 || hasS)) (state.cooldowns ??= {})[`spar_fam_${npc.id}`] = state.virtualTimeSec + SPAR_FAMILIARITY_WINDOW_SEC;
  if (st.expGain > 0 || st.potGain > 0 || hasS) { if (hasS) applyFullHpGrowth(state, oldF, reg); syncPlayerDerivedCaps(state, reg); }
  return st;
}

function addSlotUseWeights(track: CombatGrowthTracker, slot: EffectiveSlotSkill, activeW: number, basicW: number): void {
  const aId = slot.activeSkill?.id;
  const bId = slot.basicSkill?.id;
  addSkillUseWeight(track, aId, activeW);
  if (bId && bId !== aId) addSkillUseWeight(track, bId, basicW);
}

function addForceUseWeight(track: CombatGrowthTracker, forceSlot: EffectiveSlotSkill, fpSpent: number): void {
  if (fpSpent <= 0) return;
  track.fpSpent = (track.fpSpent ?? 0) + fpSpent;
  if (forceSlot.activeSkill?.id) addSlotUseWeights(track, forceSlot, 1, 1);
  else addSkillUseWeight(track, forceSlot.basicSkill?.id, 1);
}

function recordPlayerSpecialSkills(
  c: ActiveCombatState,
  skill: SkillDef,
  playerEff: CombatEffectivePlayerProfile,
  totalFpSpent: number,
  reg: ContentRegistry,
  countsAction = true,
): void {
  const track = ensureCombatGrowthTracker(c);
  if (countsAction) track.playerActions += 1;
  addSkillUseWeight(track, skill.id, 3);
  const basicId =
    skill.required_basic ??
    (skill.slot_category !== 'knowledge'
      ? reg.getBasicSkillForSlot(skill.slot_category, skill.weapon_type)?.id
      : undefined);
  if (basicId && basicId !== skill.id) addSkillUseWeight(track, basicId, 1);
  addForceUseWeight(track, playerEff.derived.slots.force, totalFpSpent);
}

function recordPlayerDefenseSkills(
  c: ActiveCombatState,
  playerEff: CombatEffectivePlayerProfile,
  outcome: 'hit' | 'dodge' | 'parry' | 'special',
): void {
  const track = ensureCombatGrowthTracker(c);
  const dSlot = playerEff.derived.slots.dodge;
  if (outcome === 'dodge') addSlotUseWeights(track, dSlot, 2, 1);
  else if (outcome === 'parry') addSlotUseWeights(track, playerEff.parrySlot, 2, 1);
  else {
    addSkillUseWeight(track, dSlot.activeSkill?.id, 1);
    addSkillUseWeight(track, playerEff.parrySlot.activeSkill?.id, 1);
  }
}

export interface CombatStatusSummary {
  atkDelta: number;
  pdefDelta: number;
  hitDelta: number;
  evaDelta: number;
  strDelta: number;
  agiDelta: number;
  phantomDodge: boolean;
  phantomEvaBonus: number;
  disarmed: boolean;
  poisonDamagePerRound: number;
}

export function hasActiveCombatStatus(
  statuses: readonly CombatStatusEntry[] | undefined,
  side: 'player' | 'enemy',
  kind: string,
  delta = 0,
): boolean {
  return Boolean(
    statuses?.some(
      (st) =>
        st.side === side &&
        st.kind === kind &&
        st.remainingRounds > 0 &&
        (delta < 0 ? st.delta < 0 : st.delta >= 0),
    ),
  );
}

export function summarizeCombatStatuses(statuses: readonly CombatStatusEntry[] | undefined, side: 'player' | 'enemy'): CombatStatusSummary {
  const s = { atk: 0, pdef: 0, hit: 0, str: 0, agi: 0 };
  let posEva = 0, negEva = 0, phantomEvaBonus = 0, disarmed = false, poisonDamagePerRound = 0;
  for (const st of statuses ?? []) {
    if (st.side !== side || st.remainingRounds <= 0) continue;
    if (st.kind === 'phantom_dodge') phantomEvaBonus += Math.max(30, st.delta);
    else if (st.kind === 'disarm') disarmed = true;
    else if (st.kind === 'poison') poisonDamagePerRound += Math.max(1, st.delta);
    else if (st.kind === 'eva') { if (st.delta > 0) posEva += st.delta; else negEva += st.delta; }
    else s[st.kind] += st.delta;
  }
  return {
    atkDelta: s.atk, pdefDelta: s.pdef > 0 ? Math.min(MAX_STATUS_PDEF_BUFF, s.pdef) : s.pdef, hitDelta: s.hit,
    evaDelta: Math.min(MAX_STATUS_EVA_BUFF, posEva + phantomEvaBonus) + negEva, strDelta: s.str, agiDelta: s.agi,
    phantomDodge: phantomEvaBonus > 0, phantomEvaBonus, disarmed, poisonDamagePerRound,
  };
}

export interface CombatEffectivePlayerProfile {
  derived: PlayerDerivedStats;
  status: CombatStatusSummary;
  disarmed: boolean;
  hasWeapon: boolean;
  weaponItem: ItemDef | null;
  weaponType: WeaponType | null;
  attackSlot: EffectiveSlotSkill;
  parrySlot: EffectiveSlotSkill;
  atk: number;
  pdef: number;
  hit: number;
  eva: number;
  str: number;
  agi: number;
  int: number;
  damageCategory: DamageCategory;
}

/**
 * Single source of truth for combat status labels & descriptions (OPT-A3a: shared by engine & mobile-web).
 */
export const COMBAT_STATUS_META: Record<CombatStatusKind, readonly [string, string, string?]> =
  Object.fromEntries(
    'disarm:缴械:兵器暂落 poison:中毒:每合扣血 phantom_dodge:残影:闪避大增 pdef:护体:防御:破防 atk:加攻:攻击:降攻 hit:凝神:命中:目眩 eva:身法:闪避:迟缓 str:增力:臂力:乏力 agi:疾行:敏捷:滞步'
      .split(' ')
      .map((entry) => {
        const [k, pos, desc, neg] = entry.split(':');
        return [k, neg ? [pos, desc, neg] : [pos, desc]];
      }),
  ) as Record<CombatStatusKind, readonly [string, string, string?]>;

function pushCombatTurnEvent(
  events: GameEvent[],
  actor: 'player' | 'enemy',
  outcome: Extract<GameEvent, { type: 'COMBAT_TURN' }>['outcome'],
  damage = 0,
  internalInjury = 0,
): void {
  events.push({ type: 'COMBAT_TURN', actor, outcome, damage, internalInjury });
}

function applyStatusStatDeltas(
  base: { atk: number; pdef: number; hit: number; eva: number; str: number; agi: number },
  ws: ItemDef['equip_stats'] | undefined,
  status: CombatStatusSummary,
): { atk: number; pdef: number; hit: number; eva: number; str: number; agi: number } {
  const adj = (k: 'atk' | 'pdef' | 'hit' | 'eva' | 'str' | 'agi', d: number, min = 0): number =>
    Math.max(min, base[k] - (ws?.[k] ?? 0) + d);
  return {
    atk: adj('atk', status.atkDelta),
    pdef: Math.min(255, adj('pdef', status.pdefDelta)),
    hit: adj('hit', status.hitDelta),
    eva: adj('eva', status.evaDelta),
    str: adj('str', status.strDelta, 1),
    agi: adj('agi', status.agiDelta, 1),
  };
}

export function resolveCombatEffectivePlayerProfile(state: GameState, reg: ContentRegistry): CombatEffectivePlayerProfile {
  const p = state.player, derived = derivePlayerStats(p, reg), status = summarizeCombatStatuses(state.activeCombat?.activeStatuses, 'player');
  const dis = status.disarmed && derived.hasWeapon, ws = dis ? derived.weaponItem?.equip_stats : undefined;
  const attackSlot = dis ? resolveEffectiveSlotSkill(p, 'unarmed', reg, null) : derived.attackSlot;
  return {
    derived, status, disarmed: status.disarmed, hasWeapon: !dis && derived.hasWeapon, weaponItem: dis ? null : derived.weaponItem, weaponType: dis ? null : derived.weaponType,
    attackSlot, parrySlot: dis ? resolveEffectiveSlotSkill(p, 'parry', reg, null, attackSlot.activeSkill) : derived.slots.parry,
    ...applyStatusStatDeltas(derived, ws, status), int: Math.max(1, derived.int - (ws?.int ?? 0)),
    damageCategory: dis ? (attackSlot.activeSkill?.damage_category ?? 'blunt') : derived.damageCategory,
  };
}

export interface AvailableCombatActiveEntry {
  skill: SkillDef;
  move: SkillActiveMoveDef;
  blockedByDisarm: boolean;
}

export function collectPlayerCombatActives(state: GameState, reg: ContentRegistry, effOverride?: CombatEffectivePlayerProfile): AvailableCombatActiveEntry[] {
  const eff = effOverride ?? resolveCombatEffectivePlayerProfile(state, reg), seen = new Set<string>(), out: AvailableCombatActiveEntry[] = [];
  const add = (sk: SkillDef | null | undefined, blk: boolean) => {
    if (sk && !sk.is_basic) for (const move of sk.actives) if (move.kind === 'martial' && !seen.has(move.id)) { seen.add(move.id); out.push({ skill: sk, move, blockedByDisarm: blk }); }
  };
  for (const sk of [eff.attackSlot.activeSkill, eff.derived.slots.dodge.activeSkill, eff.derived.slots.force.activeSkill]) add(sk, false);
  if (eff.disarmed && eff.derived.hasWeapon) add(eff.derived.slots.weapon.activeSkill, true);
  return out;
}

export function resolveEffectiveActiveMoveHits(
  state: GameState,
  move: SkillActiveMoveDef,
  reg: ContentRegistry,
): number {
  let total = Math.max(0, move.hits);
  if (move.bonus_hits_when && evaluateCondition(state, move.bonus_hits_when.condition, reg)) {
    total = Math.min(6, total + move.bonus_hits_when.bonus_hits);
  }
  return total;
}

function upsertCombatStatus(
  c: ActiveCombatState,
  side: 'player' | 'enemy',
  kind: CombatStatusKind,
  delta: number,
  remainingRounds: number,
  sourceName?: string,
): boolean {
  const list = (c.activeStatuses ??= []);
  const safeDelta = kind === 'pdef' && delta > 0 ? Math.min(MAX_STATUS_PDEF_BUFF, delta) : delta;
  const id = `${side}:${kind}${safeDelta < 0 ? ':neg' : ''}`;
  const existing = list.find((s) => s.id === id);
  if (!existing) {
    list.push({ id, side, kind, delta: safeDelta, remainingRounds, ...(sourceName ? { sourceName } : {}) });
    return true;
  }
  const newAbs = Math.abs(safeDelta);
  const oldAbs = Math.abs(existing.delta);
  if (existing.remainingRounds <= 0 || newAbs > oldAbs || (newAbs === oldAbs && remainingRounds > existing.remainingRounds)) {
    existing.delta = safeDelta;
    existing.remainingRounds = remainingRounds;
    if (sourceName) existing.sourceName = sourceName;
    return true;
  }
  return false;
}

type StatusTimingMode = 'enemy_turn' | 'player_consumes_turn' | 'player_free_turn';
type StampSev = 'info' | 'warn' | 'danger';
type StampItem = readonly [prio: number, text: string, sev: StampSev];

const FX_FB = '回气 滋息 寒毒 震息 燃脉'.split(' ');
const WPN_UNITS: Record<WeaponType, string> = { sword: '剑', blade: '刀', staff: '杖', whip: '鞭' };

const zhR = (r: number): string => ' 一两三四五六'[r]?.trim() || '数';
const sp = (kind: TextSpan['kind'], text: string, meta?: TextSpan['meta']): TextSpan =>
  meta ? { kind, text, meta } : { kind, text };
const pl = (text: string): TextSpan => ({ kind: 'plain', text });
const st = (text: string, severity: StampSev): TextSpan => sp('stamp', text, { severity });
const koText = (isEnemy: boolean): string => (isEnemy ? '颓然委地，再无还手之力' : '眼前一黑，踉跄倒地');
const critStamp = (isEnemy: boolean, tier: number): string =>
  isEnemy ? '敌垂危' : tier >= 9 ? '命悬一线' : '己垂危';

export function computeRelativeDamageTier(
  dmg: number,
  fullHp: number,
  hpAfter: number,
): [relTier: number, wordIdx: number] {
  if (hpAfter <= 0) return [4, 7];
  const r = dmg / Math.max(1, fullHp);
  let w = 0;
  for (const t of [0.015, 0.04, 0.075, 0.11, 0.2, 0.26, 0.32]) if (r >= t) w += 1;
  return [w < 5 ? w >> 1 : w < 7 ? 3 : 4, w];
}

function tpl(s: string, vars: Record<string, string>): string {
  return s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
}

function pickDet(
  pool: readonly string[] | undefined,
  fb: string,
  seq: number,
  round: number,
  hpAfter: number,
  salt = 0,
): string {
  return pool?.length
    ? pool[(((seq + 1) * 31 + (round + 1) * 13 + hpAfter * 7 + salt) >>> 0) % pool.length]!
    : fb;
}

function splitRegexSpans(
  text: string,
  re: RegExp,
  hitKind: TextSpan['kind'],
  baseKind: TextSpan['kind'] = 'plain',
  meta?: TextSpan['meta'],
): TextSpan[] {
  const parts = text.split(re);
  return parts.length < 2
    ? [sp(baseKind, text, meta)]
    : parts.flatMap((t, i) => (t ? [sp(i & 1 ? hitKind : baseKind, t, i & 1 ? undefined : meta)] : []));
}

function buildHeaderSpans(aName: string, skillLabel: string, move?: SkillActiveMoveDef, castText = ''): TextSpan[] {
  return [
    sp('emphasis', `${aName} · ${skillLabel}`),
    ...(move && !castText.includes(`「${move.name}」`) ? [pl(' '), sp('accent', `「${move.name}」`)] : []),
  ];
}

function pickTopStamps(items: readonly StampItem[]): TextSpan[] {
  const seen = new Set<string>();
  return [...items]
    .sort((a, b) => a[0] - b[0])
    .filter((x) => !seen.has(x[1]) && Boolean(seen.add(x[1])))
    .slice(0, 2)
    .map((x) => st(x[1], x[2]));
}

function appendStamps(spans: TextSpan[], stampSpans: readonly TextSpan[]): void {
  for (const s of stampSpans) spans.push(pl(' '), s);
}

export interface CombatActionOutcome {
  accepted: boolean;
  rejectReason?: string;
  events: GameEvent[];
  textBlocks: TextBlock[];
}

const rejectCombat = rejectOutcome;
const okCombat = (events: GameEvent[], textBlocks: TextBlock[]): CombatActionOutcome => ({
  accepted: true,
  events,
  textBlocks,
});

function stunKey<S extends 'StunRounds' | 'StunFromTarget' | 'StunImmunityRounds'>(
  isP: boolean,
  s: S,
): `${'player' | 'enemy'}${S}` {
  return `${isP ? 'player' : 'enemy'}${s}`;
}

function tickStunImmunity(c: ActiveCombatState, isP: boolean): void {
  const k = stunKey(isP, 'StunImmunityRounds');
  if ((c[k] ?? 0) > 1) c[k] = c[k]! - 1;
  else delete c[k];
}

function consumeStunSkip(c: ActiveCombatState, isP: boolean): number {
  const sk = stunKey(isP, 'StunRounds');
  const fk = stunKey(isP, 'StunFromTarget');
  const ik = stunKey(isP, 'StunImmunityRounds');
  c[sk] -= 1;
  if (c[sk] === 0 && c[fk]) {
    c[ik] = 1;
    delete c[fk];
  }
  return c[sk];
}

function applyMoveStatusesAndStuns(
  state: GameState,
  move: SkillActiveMoveDef,
  casterSide: 'player' | 'enemy',
  landed: boolean,
  timing: StatusTimingMode,
  enemyFullHp: number,
  playerFullHp: number,
): [stamps: StampItem[], brokeStance: boolean] {
  const c = state.activeCombat, stamps: StampItem[] = [];
  let broke = false;
  if (!c) return [stamps, false];
  for (const eff of move.status_effects ?? []) {
    if ((eff.target === 'enemy' && !landed) || (eff.chance !== undefined && eff.chance < 1 && rollFloat(state) > eff.chance)) continue;
    const side: 'player' | 'enemy' = eff.target === 'self' ? casterSide : casterSide === 'player' ? 'enemy' : 'player', k = eff.kind;
    const d0 = eff.delta ?? 0;
    const delta = k === 'poison' && d0 <= 0 ? Math.max(10, Math.floor((side === 'player' ? playerFullHp : enemyFullHp) * 0.05)) : k === 'phantom_dodge' && d0 <= 0 ? 35 : k === 'pdef' && d0 > MAX_STATUS_PDEF_BUFF ? MAX_STATUS_PDEF_BUFF : d0;
    const extra = timing === 'enemy_turn' ? +(k !== 'poison') : +(timing === 'player_consumes_turn' && ((side === 'player' && delta > 0 && 'atk hit str agi'.includes(k)) || (side === 'enemy' && delta < 0 && (k === 'pdef' || k === 'eva'))));
    if (!upsertCombatStatus(c, side, k, delta, Math.max(1, eff.duration_rounds) + extra, move.name)) continue;
    const m = COMBAT_STATUS_META[k], deb = k === 'disarm' || k === 'poison' || delta < 0;
    if (eff.target === 'enemy' && (k === 'disarm' || (k === 'pdef' && delta < 0))) broke = true;
    stamps.push([deb ? 2 : 3, k === 'disarm' ? m[0] : k === 'atk' && delta >= 0 ? '气势大盛' : delta < 0 ? (m[2] ?? m[0]) : `${m[0]}·${zhR(eff.duration_rounds)}合`, deb ? 'warn' : 'info']);
  }
  const isE = casterSide === 'enemy';
  if (landed && (move.target_stun_rounds ?? 0) > 0) {
    const sk = stunKey(isE, 'StunRounds');
    if (c[sk] <= 0) {
      if ((c[stunKey(isE, 'StunImmunityRounds')] ?? 0) > 0) stamps.push([2, '回稳', 'info']);
      else {
        c[sk] = move.target_stun_rounds!;
        c[stunKey(isE, 'StunFromTarget')] = true;
        stamps.push([2, isE ? `定身·${zhR(move.target_stun_rounds!)}合` : `敌滞${zhR(move.target_stun_rounds!)}合`, 'warn']);
        if (!isE) broke = true;
      }
    }
  }
  if (move.self_stun_rounds > 0) {
    const sk = stunKey(!isE, 'StunRounds');
    c[sk] = Math.max(c[sk], move.self_stun_rounds);
    stamps.push([2, isE ? `敌滞${zhR(move.self_stun_rounds)}合` : `自滞${zhR(move.self_stun_rounds)}合`, 'warn']);
  }
  return [stamps, broke];
}

function appendGrowthText(baseMsg: string, growth: CombatGrowthSettlement, reg?: ContentRegistry, allowShallow = false): string {
  if (growth.summaryText) return `${baseMsg}\n${growth.summaryText}`;
  return allowShallow && growth.shallowSuffix ? wcExt(reg, 447, '{0}（未获历练）', baseMsg) : baseMsg;
}

function finishCombatExitGrowth(state: GameState, npc: NpcDef, outcome: CombatGrowthOutcome, c: ActiveCombatState, reg: ContentRegistry): CombatGrowthSettlement {
  const { mode, preSpar: ps, growthTrack, enemyFullHp } = c, preTime = state.virtualTimeSec;
  state.activeCombat = null;
  if (mode === 'spar') {
    const p = state.player;
    if (ps) { p.maxhp = ps.maxhp; p.hp = ps.hp; p.fp = ps.fp; p.mp = ps.mp; if (ps.fpPlus !== undefined) p.fpPlus = ps.fpPlus; }
    else p.hp = Math.max(1, p.hp);
    syncPlayerDerivedCaps(state, reg);
  }
  advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
  return applyCombatGrowthInPlace(state, npc, mode, outcome, growthTrack, enemyFullHp, reg, mode === 'spar' ? { familiarityCheckTimeSec: preTime } : undefined);
}

function formatProse(
  template: string,
  actor: string,
  target: string,
  part: string,
  weapon: string,
  move = '',
): string {
  return tpl(template, { attacker: actor, actor, target, part, weapon, move });
}

export function getInjuryText(hp: number, fullHp: number, reg: ContentRegistry): string {
  const levels = reg.realms.injury_levels;
  return levels.length ? (levels[clampInt(computeInjuryTierIndex(hp, fullHp), 0, levels.length - 1)]?.external_desc ?? '气息尚稳') : '气息尚稳';
}

function buildFrameSnapshot(state: GameState, enemyName: string, reg: ContentRegistry, rawPt?: readonly [number, number]): CombatFrameSnapshot {
  const p = state.player, c = state.activeCombat, eHp = c?.enemyHp ?? 0, eMax = c?.enemyMaxHp ?? 1, eFull = c?.enemyFullHp ?? 1, labels: string[] = [];
  if (c) {
    const addS = (pre: string, stn: number, imm: number, ft?: boolean) => { if (stn > 0) labels.push(`${pre}${ft ? '定身' : '自滞'}(${stn}合)`); else if (imm > 0) labels.push(`${pre}回稳(${imm}合)`); };
    addS('自身', c.playerStunRounds, c.playerStunImmunityRounds ?? 0, c.playerStunFromTarget);
    addS(enemyName, c.enemyStunRounds, c.enemyStunImmunityRounds ?? 0, c.enemyStunFromTarget);
    for (const s of c.activeStatuses ?? []) if (s.remainingRounds > 0) {
      const m = COMBAT_STATUS_META[s.kind];
      labels.push(`${s.side === 'player' ? '自身' : enemyName}${s.kind === 'poison' && s.sourceName === '寒毒' ? '寒毒' : s.delta >= 0 ? m[0] : (m[2] ?? m[0])}(${s.remainingRounds}合)`);
    }
  }
  return {
    actorHp: p.hp, actorMaxHp: p.maxhp, actorFullHp: p.fullHp, actorFp: p.fp, actorMaxFp: p.maxfp, actorMp: p.mp, actorMaxMp: p.maxmp,
    targetHp: eHp, targetMaxHp: eMax, targetFullHp: eFull, targetInjuryText: getInjuryText(eHp, eFull, reg), activeStatusLabels: labels,
    ...(rawPt ? { pt: [p.hp <= 0 ? -1 : rawPt[0], eHp <= 0 ? -1 : rawPt[1]] as const } : {}),
  };
}

export function buildKillConfirmSpec(state: GameState, npc: NpcDef, reg?: ContentRegistry): ConfirmSpec {
  const rawDelta = Math.trunc(npc.kill_morals_delta);
  const actualDelta = computeKillMoralsDelta(state.player.morals, rawDelta);
  const warningText =
    rawDelta < 0
      ? wcExt(reg, 48, '折损侠义', npc.name, actualDelta)
      : rawDelta > 0
        ? actualDelta > 0
          ? wcExt(reg, 49, '除暴安良（道德 +{1}）', npc.name, actualDelta)
          : wcExt(reg, 50, '不再增进侠义', npc.name)
        : wcExt(reg, 51, '江湖中立', npc.name);

  return { warningText, confirmLabel: '确认痛下杀手', cancelLabel: '手下留情', cooldownMs: 400 };
}

export function buildPostCombatChoiceBlock(state: GameState, npc: NpcDef, reg?: ContentRegistry, readOnly = false): TextBlock {
  const quote = reg ? resolveCombatBanter(state, npc, 'edp', reg, { mode: 'duel', readOnly }) : undefined;
  return createTextBlock(
    state,
    'prompt_choices',
    [
      pl(wcExt(reg, 52, '【{0}】倒地：', npc.name)),
      { kind: 'entity_link', text: '［饶他一命］', command: { type: 'COMBAT_POST_CHOICE', decision: 'spare' } },
      pl('　'),
      {
        kind: 'warning',
        text: '［痛下杀手］',
        command: { type: 'COMBAT_POST_CHOICE', decision: 'kill' },
        confirmSpec: buildKillConfirmSpec(state, npc, reg),
        meta: { severity: 'danger' },
      },
    ],
    quote ? { quote } : undefined,
  );
}

type StrikeCtx = readonly [
  isP: boolean,
  npc: NpcDef,
  c: ActiveCombatState,
  playerEff: CombatEffectivePlayerProfile,
  enemyEff: EnemyCombatStatsResolved,
  atkSk: SkillDef | null,
  fpPlus: number,
  dmgCat: DamageCategory,
  move?: SkillActiveMoveDef,
];

function pushCombatBlock(
  state: GameState,
  enemyName: string,
  reg: ContentRegistry,
  actorSide: 'player' | 'enemy',
  spansOrBeats: TextSpan[] | CombatBeat[],
  isBeats: boolean,
  blocks: TextBlock[],
  logLine?: string,
  rawPt: readonly [number, number] = [0, 0],
  quote?: CombatQuoteMeta,
): void {
  const beats = isBeats ? (spansOrBeats as CombatBeat[]) : undefined;
  const spans = beats
    ? beats.flatMap((b, i) => (i ? [pl('\n'), ...b.spans] : b.spans))
    : (spansOrBeats as TextSpan[]);
  blocks.push(
    createTextBlock(state, 'combat_turn', spans, {
      actorSide,
      ...(beats ? { beats } : {}),
      ...(quote ? { quote } : {}),
      frameSnapshot: buildFrameSnapshot(state, enemyName, reg, rawPt),
    }),
  );
  pushRecentLog(state, logLine ?? spans.map((s) => s.text).join(''));
}

function commitCombatBanterBit(c: ActiveCombatState, extraBits: number): void {
  const cur = c.bM ?? 0;
  c.bM = ((cur & ~0x3ff0) | (Math.min(3, ((cur >>> 4) & 3) + 1) << 4) | (Math.min(255, Math.max(0, c.round)) << 6) | extraBits) & 0xfffff;
}

function canMidSpeak(c: ActiveCombatState, npcId: string): boolean {
  const bM = c.bM ?? 0;
  const sp = (bM >>> 4) & 3;
  return sp < (npcId.startsWith('npc_p3_guixu_') ? 3 : 2) && (sp === 0 || c.round - ((bM >>> 6) & 255) >= 2);
}

function evalMidCombatQuote(state: GameState, ctx: StrikeCtx, reg: ContentRegistry, mode: 'hit' | 'parry' | 'dodge', hpDmg: number, relTier: number): CombatQuoteMeta | undefined {
  if (!reg.combatBanter) return undefined;
  const [isP, npc, c, pe, , atkSk, , , move] = ctx, bM = c.bM ?? 0, sp = (bM >>> 4) & 3;
  if (sp >= (npc.id.startsWith('npc_p3_guixu_') ? 3 : 2)) return undefined;
  const canN = !sp || c.round - ((bM >>> 6) & 255) >= 2, pid = (bM >>> 14) & 15, shk = (bM >>> 18) & 1;
  const emit = (st: Parameters<typeof resolveCombatBanter>[2], at: 0 | 1, bits: number, ex?: Parameters<typeof resolveCombatBanter>[4]) => {
    const q = resolveCombatBanter(state, npc, st, reg, { at, ...ex });
    if (q) commitCombatBanterBit(c, bits);
    return q;
  };
  const shkEmit = (bits: number, ex?: Parameters<typeof resolveCombatBanter>[4]) => emit('ms_shock', 1, bits, { shocked: 1, fameRealized: false, ...ex });
  if (isP) {
    const hi = Boolean(move && move.unlock_level >= 60), heavy = (mode === 'hit' && (hpDmg * 4 >= c.enemyFullHp || relTier >= 3)) || hi || c.enemyHp * 10 <= c.enemyFullHp * 6;
    if ((hi && !(bM & 0x80000)) || (!shk && heavy && c.enemyHp > 0)) {
      const sc = resolveSocialTuple(state, npc, reg, move && atkSk ? { moveSkillId: atkSk.id, moveUnlockLevel: move.unlock_level } : undefined);
      if (hi && sc[1] === 5 && !(bM & 0x80000)) {
        if (c.enemyHp > 0) { const q = shkEmit(0xc0000, { leapOverride: leapName(5), socTuple: sc }); if (q) return q; }
        c.bM = ((c.bM ?? 0) | 0x80000) & 0xfffff;
      }
      if (c.enemyHp <= 0) return undefined;
      if (!shk && pid >= 8 && heavy) return shkEmit(0x40000, { fameRealized: sc[16] === 'name_heard' && sc[10] >= 0 && (hi || state.player.customWeapon != null || sc[5] >= 47 || hpDmg * 4 >= c.enemyFullHp), socTuple: sc });
      if (!shk && heavy && sc[2]) return shkEmit(0x40000, { leapOverride: leapName(sc[2]), socTuple: sc });
    }
    if (c.enemyHp <= 0 || !canN) return undefined;
    if (c.enemyHp * 5 <= c.enemyFullHp && !(bM & 2)) return emit('mc', 1, 2);
    if (mode === 'hit' && relTier >= 3 && !(bM & 1)) return emit('mh', 1, 1);
  } else {
    if (move && canN && state.player.hp > 0) return emit('ma', 0, 0, { skillName: move.name });
    if (!shk && c.enemyHp > 0 && (mode === 'dodge' || (mode === 'parry' && hpDmg <= 2))) {
      if (pid >= 8) return shkEmit(0x40000);
      const sc = resolveSocialTuple(state, npc, reg);
      if (sc[2]) return shkEmit(0x40000, { leapOverride: leapName(sc[2]), socTuple: sc });
    }
    if (!canN || state.player.hp <= 0) return undefined;
    if (state.player.hp * 5 <= pe.derived.fullHp && !(bM & 4)) return emit('mp', 1, 4);
    if (c.enemyHp * 10 <= c.enemyFullHp * 3 && mode === 'hit' && relTier >= 2 && !(bM & 8)) return emit('mr', 1, 8);
  }
  return c.round >= 6 && !sp ? emit('ms', 1, 0) : undefined;
}

function endBanter(
  state: GameState,
  npc: NpcDef,
  c: ActiveCombatState,
  reg: ContentRegistry,
  st: Parameters<typeof resolveCombatBanter>[2],
  out: Parameters<typeof recordCombatMemoryInPlace>[2],
  mode: 'spar' | 'duel',
  incDef?: boolean,
): CombatQuoteMeta | undefined {
  const q = resolveCombatBanter(state, npc, st, reg, { mode });
  if (incDef && !npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX)) {
    const ov = (state.npcOverrides[npc.id] ??= {});
    ov.defeatedCount = (ov.defeatedCount ?? 0) + 1;
  }
  recordCombatMemoryInPlace(state, npc, out, c, reg);
  return q;
}

function emitStunTurn(
  state: GameState,
  enemyName: string,
  reg: ContentRegistry,
  side: 'player' | 'enemy',
  remStun: number,
  blocks: TextBlock[],
  events: GameEvent[],
): void {
  const who = side === 'player' ? '你' : enemyName;
  const beats: CombatBeat[] = [
    {
      beatKind: 'opening',
      spans: [
        sp(side === 'player' ? 'warning' : 'emphasis', `${who} · 身形受制`),
        pl(' '),
        st(remStun > 0 ? `定身·余${zhR(remStun)}合` : '定身·本合', side === 'player' ? 'danger' : 'warn'),
      ],
    },
    { beatKind: 'impact', applyFrameAtBeat: true, spans: [pl(wcExt(reg, 238, '经脉受滞'))] },
  ];
  pushCombatBlock(state, enemyName, reg, 'enemy', beats, true, blocks, wcExt(reg, 239, '{0}受制', who));
  pushCombatTurnEvent(events, side, 'stunned');
}

export function computeActualSelfHpCost(curHp: number, fullHp: number, pct?: number): number {
  if (!pct || pct <= 0) return 0;
  const hpCost = Math.floor(fullHp * pct);
  return hpCost > 0 ? clampInt(curHp - 1, 0, hpCost) : 0;
}

type StrikeCore = [
  out: 'hit' | 'dodge' | 'parry' | 'special',
  part: string,
  open: string,
  miss: string,
  word: string,
  dmgProse: string,
  dmg: number,
  inj: number,
  fp: number,
  fxMask: number,
];

const ZERO_COMBAT_MODS = { kf_ap: 0, kf_dp: 0, kf_pp: 0, kf_damage: 0, kf_force: 0 } as const;

function pickFormattedDefenseProse(
  state: GameState,
  skillPool: readonly string[] | undefined,
  realmPool: readonly string[],
  fallback: string,
  aName: string,
  tName: string,
  bodyPart: string,
  wpn: string,
): string {
  const pool =
    skillPool && skillPool.length > 0 ? skillPool : realmPool.length > 0 ? realmPool : [fallback];
  return formatProse(rollPick(state, pool) ?? fallback, aName, tName, bodyPart, wpn);
}

function resolveSingleStrikeCore(
  state: GameState,
  ctx: StrikeCtx,
  reg: ContentRegistry,
): StrikeCore {
  const [isP, npc, c, playerEff, enemyEff, atkSk, fpPlus, dmgCat, move] = ctx;
  if (!isP) {
    const gt = ensureCombatGrowthTracker(c);
    gt.enemyAttacksEndured = (gt.enemyAttacksEndured ?? 0) + 1;
  }
  const p = state.player;
  const [a, t, aName, tName, wpn, dSk, pSk, aExp, tExp, atkLv, dLv, pLv, tStun] = isP
    ? ([
        playerEff,
        enemyEff,
        '你',
        npc.name,
        playerEff.weaponItem?.name ?? '双掌',
        enemyEff.dodgeSkill,
        enemyEff.parrySkill,
        p.exp,
        npc.combat_stats.exp,
        playerEff.attackSlot.effectiveLevel,
        enemyEff.dodgeEffLv,
        enemyEff.parryEffLv,
        c.enemyStunRounds,
      ] as const)
    : ([
        enemyEff,
        playerEff,
        npc.name,
        '你',
        enemyEff.weaponName,
        playerEff.derived.slots.dodge.activeSkill,
        playerEff.parrySlot.activeSkill,
        npc.combat_stats.exp,
        p.exp,
        enemyEff.attackEffLv,
        playerEff.derived.slots.dodge.effectiveLevel,
        playerEff.parrySlot.effectiveLevel,
        c.playerStunRounds,
      ] as const);
  const combatCfg = reg.balance.combat;
  const bodyPart = rollPick(state, reg.realms.hit_body_parts) ?? '胸口';

  const atkMods = atkSk?.combat_modifiers ?? ZERO_COMBAT_MODS;
  const dodgeMods = dSk?.combat_modifiers ?? ZERO_COMBAT_MODS;
  const parryMods = pSk?.combat_modifiers ?? ZERO_COMBAT_MODS;
  const div = combatCfg.kf_power_divisor;

  const ap = computeKfPower(a.hit + atkLv + atkMods.kf_ap + (move?.hit_bonus ?? 0), a.agi, aExp, div);
  let dp = computeKfPower(t.eva + dLv + dodgeMods.kf_dp, t.int, tExp, div);
  let pp = computeKfPower(t.eva + pLv + parryMods.kf_pp, t.str, tExp, div);

  if (tStun > 0) {
    const sDiv = Math.max(1, combatCfg.stun_defense_divisor);
    dp = Math.max(1, Math.floor(dp / sDiv));
    pp = Math.max(1, Math.floor(pp / sDiv));
  }

  const openingRaw =
    move?.cast_prose ??
    (atkSk?.attack_prose?.length ? rollPick(state, atkSk.attack_prose) : undefined) ??
    wcExt(reg, 445, '{attacker}攻向{target}。');
  const openingProse = formatProse(openingRaw, aName, tName, bodyPart, wpn, move?.name ?? '');

  const wHit = Math.max(1, 10 * ap);
  const wDodge = Math.floor(Math.max(0, 3 * dp) * (t.status.phantomDodge ? 1.5 : 1));
  const wParry = Math.max(0, 2 * pp);
  const rollVal = rollInt(state, Math.max(1, wHit + wDodge + wParry));

  if (rollVal < wDodge) {
    return [
      'dodge',
      bodyPart,
      openingProse,
      pickFormattedDefenseProse(state, dSk?.dodge_prose, reg.realms.dodge_prose, wcExt(reg, 240, '{target}避过此招'), aName, tName, bodyPart, wpn),
      '',
      '',
      0,
      0,
      0,
      0,
    ];
  }

  const effectiveTargetPdef = Math.max(0, Math.floor(t.pdef * (1 - Math.min(1, Math.max(0, move?.ignore_pdef_pct ?? 0)))));
  const runPhys = () => {
    const r = computePhysicalDamage(
      {
        attackerAtk: a.atk,
        attackerStr: a.str,
        attackerFp: isP ? p.fp : c.enemyFp,
        attackerFpPlus: fpPlus,
        hasWeapon: a.hasWeapon,
        kfDamage: atkMods.kf_damage,
        kfForce: atkMods.kf_force,
        targetPdef: effectiveTargetPdef,
        targetFpPlus: isP ? c.enemyFpPlus : p.fpPlus,
        weaponFpDivisor: combatCfg.weapon_fp_divisor,
        unarmedInternalInjuryProb: combatCfg.unarmed_internal_injury_prob,
        damageMultiplier: move?.damage_multiplier ?? 1,
      },
      state.rngState,
    );
    state.rngState = r.rng;
    return r;
  };

  if (rollVal < wDodge + wParry) {
    const parryText = pickFormattedDefenseProse(state, pSk?.parry_prose, reg.realms.parry_prose, wcExt(reg, 241, '{target}架住此招'), aName, tName, bodyPart, wpn);
    const dmgRes = runPhys();
    const chipDamage = Math.max(
      1,
      Math.floor(Math.max(1, dmgRes.hpDamage + (move?.flat_damage_bonus ?? 0)) * 0.25) -
        Math.floor(effectiveTargetPdef / 4),
    );
    const parryFpSpent = Math.floor(dmgRes.fpSpent / 2);

    if (isP) {
      p.fp = Math.max(0, p.fp - parryFpSpent);
      const preHp = c.enemyHp;
      c.enemyHp = clampInt(preHp - chipDamage, 0, c.enemyMaxHp);
      if (chipDamage > 1) addTrackedDamage(c, Math.min(preHp - c.enemyHp, chipDamage - 1), true);
    } else {
      c.enemyFp = Math.max(0, c.enemyFp - parryFpSpent);
      p.hp = clampInt(p.hp - chipDamage, 0, p.maxhp);
    }

    return ['parry', bodyPart, openingProse, parryText, '', '', chipDamage, 0, parryFpSpent, 0];
  }

  const dmgRes = runPhys();
  const totalDamage = Math.max(1, dmgRes.hpDamage + (move?.flat_damage_bonus ?? 0));
  const injMode = c.mode === 'spar' ? 'none' : (move?.internal_injury_mode ?? 'normal');
  const internalInjury =
    injMode === 'none'
      ? 0
      : injMode === 'guaranteed'
        ? Math.max(Math.floor(totalDamage * 0.15), Math.max(0, totalDamage - effectiveTargetPdef))
        : injMode === 'enhanced'
          ? Math.floor(dmgRes.internalInjury * 1.5)
          : dmgRes.internalInjury;

  let fxMask = 0;
  const fpDrain = move?.fp_drain ?? 0;
  const activeLifesteal = move?.lifesteal_pct ?? 0;
  const tryHeal = (cur: number, max: number, ratio: number): number => {
    if (ratio <= 0 || cur >= max) return cur;
    const heal = Math.min(max - cur, Math.max(1, Math.floor(totalDamage * ratio)));
    if (heal > 0) fxMask |= 1;
    return cur + heal;
  };
  const drainTargetFp = (curFp: number): number => {
    const drained = fpDrain > 0 && curFp > 0 ? Math.min(curFp, fpDrain) : 0;
    if (drained > 0) fxMask |= 8;
    return curFp - drained;
  };

  if (isP) {
    p.fp = Math.max(0, p.fp - dmgRes.fpSpent);
    const preHp = c.enemyHp;
    c.enemyMaxHp = Math.max(1, c.enemyMaxHp - internalInjury);
    c.enemyHp = clampInt(preHp - totalDamage, 0, c.enemyMaxHp);
    const actualDmg = Math.max(0, preHp - c.enemyHp);

    const track = ensureCombatGrowthTracker(c);
    track.directHitsLanded += 1;
    addTrackedDamage(c, actualDmg, true);
    track.internalInjuryDealt += internalInjury;
    if (totalDamage > effectiveTargetPdef || internalInjury > 0) track.piercedHits += 1;

    c.enemyFp = drainTargetFp(c.enemyFp);
    p.hp = tryHeal(p.hp, p.maxhp, activeLifesteal);
    if (!move && playerEff.derived.passiveLifestealRatio > 0) {
      p.hp = tryHeal(p.hp, p.maxhp, Math.min(0.3, playerEff.derived.passiveLifestealRatio));
    }
    const customSpec = !playerEff.disarmed && playerEff.weaponItem?.id === CUSTOM_WEAPON_ITEM_ID ? p.customWeapon : null;
    if (customSpec) {
      if (customSpec.infixKind === 'guiyuan' && p.maxfp > 0) {
        const gain = clampInt(p.maxfp - p.fp, 0, customSpec.infixValue);
        if (gain > 0) {
          p.fp += gain;
          fxMask |= 2;
        }
      } else if (
        customSpec.infixKind === 'handu' &&
        rollFloat(state) < 0.35 &&
        upsertCombatStatus(c, 'enemy', 'poison', customSpec.infixValue, 2, '寒毒')
      ) {
        fxMask |= 4;
      }
    }
  } else {
    c.enemyFp = Math.max(0, c.enemyFp - dmgRes.fpSpent);
    p.maxhp = Math.max(1, p.maxhp - internalInjury);
    p.hp = clampInt(p.hp - totalDamage, 0, p.maxhp);
    p.fp = drainTargetFp(p.fp);
    c.enemyHp = tryHeal(c.enemyHp, c.enemyMaxHp, activeLifesteal);
  }

  const targetFullHp = isP ? c.enemyFullHp : playerEff.derived.fullHp;
  const hpAfter = isP ? c.enemyHp : p.hp;
  const [, wordIdx] = computeRelativeDamageTier(totalDamage, targetFullHp, hpAfter);
  const wList = reg.realms.damage_words[dmgCat] ?? reg.realms.damage_words.generic ?? [];
  const wEntry = wList[clampInt(wordIdx, 0, Math.max(0, wList.length - 1))];
  return [
    move ? 'special' : 'hit',
    bodyPart,
    openingProse,
    '',
    wEntry?.word ?? '受创',
    formatProse(wEntry?.prose ?? '击中要害', aName, tName, bodyPart, wpn, move?.name ?? ''),
    totalDamage,
    internalInjury,
    dmgRes.fpSpent,
    fxMask,
  ];
}

function emitStrikeTurn(
  state: GameState,
  ctx: StrikeCtx,
  reg: ContentRegistry,
  blocks: TextBlock[],
  mode: 'hit' | 'parry' | 'dodge',
  open: string,
  exchangeText: string,
  dmgWord: string,
  hpDmg: number,
  inj: number,
  tHp0: number,
  fxMask: number,
  postStamps: readonly StampItem[],
  broke: boolean,
  fpSpent: number,
  multi?: readonly [attempted: number, landed: number, unit: string],
): void {
  const [isP, npc, c, pe, ee, atkSk, , , move] = ctx, cp = reg.bundle.combat_prose, p = state.player;
  const aName = isP ? '你' : npc.name, skLbl = atkSk?.name ?? ((isP ? pe : ee).hasWeapon ? '兵刃' : '拳脚');
  const tFull = isP ? c.enemyFullHp : pe.derived.fullHp, tHp1 = isP ? c.enemyHp : p.hp;
  const prevT = computeInjuryTierIndex(tHp0, tFull), nextT = computeInjuryTierIndex(tHp1, tFull);
  const [relT] = computeRelativeDamageTier(hpDmg, tFull, tHp1), heavyP = mode === 'parry' && hpDmg / Math.max(1, tFull) > 0.015;
  const pick = (pool: readonly string[] | undefined, fb: string, salt: number) => pickDet(pool, fb, state.eventSeq, c.round, tHp1, salt);
  const injDesc = reg.realms.injury_levels[nextT]?.external_desc ?? '气息尚稳', isM = Boolean(multi);

  const allSt: StampItem[] = [...postStamps];
  if (mode !== 'dodge' && tHp1 > 0 && nextT >= 8) allSt.push([1, critStamp(isP, nextT), 'danger']);
  if (inj > 0) allSt.push([2, '内伤', 'warn']);
  for (let i = 4; i >= 0; i -= 1) if (fxMask & (1 << i)) allSt.push([i === 4 ? 3 : 4, (cp?.fx[i + 3] as string | undefined) ?? FX_FB[i]!, i === 4 ? 'danger' : i >= 2 ? 'warn' : 'info']);
  const stampSpans = pickTopStamps(allSt);

  let slotB: TextSpan, slotC = '', slotCK: TextSpan['kind'] = 'plain';
  if (mode === 'dodge') { slotB = sp('parry', isM ? '连招避过' : '轻身避过'); slotC = pick(cp?.d[+isP], '毫发未损', 9); }
  else if (mode === 'parry') {
    slotB = sp('parry', '招架卸力');
    if (tHp1 <= 0) slotC = koText(isP);
    else {
      const bi = heavyP ? 2 : 0, armed = pe.hasWeapon && ee.hasWeapon && pe.weaponType !== 'whip' && ee.weaponType !== 'whip';
      slotC = pick(cp ? (armed ? [...cp.p[bi], ...cp.p[bi + 1]!] : cp.p[bi]) : undefined, heavyP ? '招架略沉' : '余劲卸去', 2);
    }
  } else {
    const rl = (isP ? cp?.rl : cp?.rls)?.[relT] ?? dmgWord;
    const bKind: TextSpan['kind'] = !isP || relT === 4 ? 'damage' : relT === 0 ? 'emphasis' : 'accent';
    slotB = sp(bKind, multi ? `${multi[1] === multi[0] ? `${zhR(multi[1])}${multi[2]}尽中` : `${multi[1] > 1 ? '连中' : '命中'}${zhR(multi[1])}${multi[2]}`} · ${rl}` : rl);
    if (tHp1 <= 0) slotC = koText(isP);
    else {
      const pv: 0 | 1 | 2 | 4 | 5 | null = isP && p.hp * 10 < pe.derived.fullHp * 3 && (relT >= 2 || (tHp0 * 10 >= tFull * 3 && tHp1 * 10 < tFull * 3)) ? 4
        : prevT < 8 && nextT >= 8 ? (isP ? 1 : 2)
        : isP && broke ? 5
        : isP && tHp0 * 2 > tFull && tHp1 * 2 <= tFull && p.hp * 2 > pe.derived.fullHp ? 0 : null;
      if (pv !== null) slotC = pick(cp?.pv[pv], injDesc, pv + 4);
      else if (nextT > prevT) { slotC = cp?.ts[String(nextT)] ?? injDesc; if (nextT >= 6 && bKind !== 'damage') slotCK = 'damage'; }
      else slotC = inj > 0 ? pick(cp?.fx[0], '暗劲透脉', 8) : pickDet(cp?.st[Math.min(2, relT)], '身形微晃', 0, c.round, 0, +!isP);
    }
  }

  const imp: TextSpan[] = [slotB], estW = (s: string) => s.length - (s.match(/[ ·]/g)?.length ?? 0) / 2, has2 = stampSpans.length >= 2;
  const over = (t: string) => estW(slotB.text) + 2 + estW(t) + +!has2 + stampSpans.reduce((a, s) => a + s.text.length * 0.86 + 0.9, 0) > 19;
  if (isM && has2) slotC = '';
  else if (slotC && (has2 || over(slotC))) { slotC = slotC.slice(slotC.lastIndexOf('，') + 1); if (over(slotC)) slotC = ''; }
  if (slotC) imp.push(pl('——'), sp(slotCK, slotC), ...(has2 ? [] : [pl('。')]));
  appendStamps(imp, stampSpans);

  const aHp = isP ? p.hp : c.enemyHp, aFull = isP ? pe.derived.fullHp : c.enemyFullHp;
  const maxFpP = isP ? computeMaxFpPlus(p.maxfp, pe.derived.slots.force.effectiveLevel) : computeMaxFpPlus(c.enemyMaxFp, ee.forceEffLv);
  const aPt = mode === 'hit' && aHp * 10 < aFull * 3 && relT >= 2 ? 1 : mode === 'hit' && (broke || (move?.ignore_pdef_pct ?? 0) > 0) ? 2 : mode === 'hit' && multi && multi[1] >= 2 ? 3 : mode === 'hit' && (relT >= 3 || (tHp0 * 2 > tFull && tHp1 * 2 <= tFull && aHp * 2 > aFull)) ? 4 : mode === 'hit' && relT >= 1 ? 5 : fpSpent > 0 && maxFpP > 0 && fpSpent >= maxFpP * 0.67 ? 8 : 0;
  const dPt = mode === 'dodge' ? 11 : mode === 'parry' ? (heavyP ? 9 : 10) : relT >= 3 || (prevT < 6 && nextT >= 6) ? 6 : relT === 2 && nextT < 6 ? 7 : 0;
  pushCombatBlock(
    state, npc.name, reg, isP ? 'player' : 'enemy',
    [
      { beatKind: 'opening', spans: buildHeaderSpans(aName, skLbl, move, open) },
      { beatKind: 'exchange', spans: splitRegexSpans(exchangeText, /(「[^」]+」)/, move ? 'accent' : 'emphasis') },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: imp },
    ],
    true, blocks, undefined, isP ? [aPt, dPt] : [dPt, aPt],
    evalMidCombatQuote(state, ctx, reg, mode, hpDmg, relT),
  );
}

function executeSingleStrike(
  state: GameState,
  ctx: StrikeCtx,
  reg: ContentRegistry,
  blocks: TextBlock[],
  events: GameEvent[],
  extraFxMask = 0,
  afterStrike?: (landedHit: boolean) => [StampItem[], boolean],
): [outcome: 'hit' | 'dodge' | 'parry' | 'special', fpSpent: number] {
  const [isP, , c, playerEff] = ctx;
  const targetHpBefore = isP ? c.enemyHp : state.player.hp;
  const [out, , open, miss, word, dmgProse, dmg, inj, fp, fxMask] = resolveSingleStrikeCore(state, ctx, reg);
  const landedDirectHit = out === 'hit' || out === 'special';
  const [postStamps, brokeStance] = afterStrike ? afterStrike(landedDirectHit) : [[], false];
  if (!isP) {
    tickStunImmunity(c, true);
    recordPlayerDefenseSkills(c, playerEff, out);
  }

  const mode = out === 'dodge' ? 'dodge' : out === 'parry' ? 'parry' : 'hit';
  const realInj = mode === 'parry' ? 0 : inj;
  emitStrikeTurn(
    state,
    ctx,
    reg,
    blocks,
    mode,
    open,
    mode === 'hit' ? `${open}${dmgProse}。` : `${open}${miss}`,
    word,
    dmg,
    realInj,
    targetHpBefore,
    fxMask | extraFxMask,
    postStamps,
    brokeStance,
    fp,
  );
  pushCombatTurnEvent(events, isP ? 'player' : 'enemy', out, dmg, realInj);
  return [out, fp];
}

interface EnemyCombatStatsResolved {
  hasWeapon: boolean;
  weaponType: WeaponType | null;
  weaponName: string;
  attackSkill: SkillDef | null;
  attackEffLv: number;
  dodgeEffLv: number;
  parryEffLv: number;
  forceEffLv: number;
  dodgeSkill: SkillDef | null;
  parrySkill: SkillDef | null;
  forceSkill: SkillDef | null;
  damageCategory: DamageCategory;
  atk: number;
  pdef: number;
  hit: number;
  eva: number;
  str: number;
  agi: number;
  int: number;
  status: CombatStatusSummary;
}

export function resolveCombatEffectiveEnemyProfile(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
): EnemyCombatStatsResolved {
  const cs = npc.combat_stats;
  const enemyStatus = summarizeCombatStatuses(state.activeCombat?.activeStatuses, 'enemy');
  const eqWeapon = cs.equipped_weapon_id ? (reg.getItem(cs.equipped_weapon_id) ?? null) : null;
  const disarmActive = enemyStatus.disarmed && eqWeapon?.weapon_type != null;
  const npcProfile = deriveNpcCombatProfile(npc, reg, disarmActive);
  const ws = disarmActive ? eqWeapon?.equip_stats : undefined;

  return {
    ...npcProfile,
    weaponName: disarmActive ? '双拳' : (eqWeapon?.name ?? '双拳'),
    ...applyStatusStatDeltas(cs, ws, enemyStatus),
    int: cs.int,
    status: enemyStatus,
  };
}

function chooseEnemyAiActiveMove(state: GameState, npc: NpcDef, ee: EnemyCombatStatsResolved): [SkillDef, SkillActiveMoveDef] | null {
  const ai = npc.ai_profile ?? 'basic', c = state.activeCombat;
  if (ai === 'basic' || !c) return null;
  const boss = ai === 'boss', cs = npc.combat_stats, seen = new Set<string>(), low = c.enemyHp < c.enemyFullHp * 0.5;
  const hasSt = (side: 'player' | 'enemy', kind: CombatStatusKind, d = 0) => hasActiveCombatStatus(c.activeStatuses, side, kind, d);
  let bestS = -1, pick: [SkillDef, SkillActiveMoveDef] | null = null;
  for (const sk of [ee.attackSkill, ee.dodgeSkill, ee.forceSkill, ee.parrySkill]) {
    if (!sk || sk.is_basic || (ee.status.disarmed && sk.slot_category === 'weapon')) continue;
    const lv = cs.skill_levels[sk.id] ?? 0;
    for (const mv of sk.actives) {
      if (mv.kind !== 'martial' || seen.has(mv.id) || lv < mv.unlock_level || (c.enemyCooldowns?.[mv.id] ?? 0) > 0 || c.enemyFp < mv.fp_cost) continue;
      seen.add(mv.id);
      const ses = mv.status_effects ?? [];
      let sc = !mv.hits ? 40 : mv.hits * mv.damage_multiplier * 60 + mv.flat_damage_bonus;
      if (!mv.hits) { if (!ses.some((se) => !hasSt(se.target === 'self' ? 'enemy' : 'player', se.kind, se.delta))) continue; sc += boss ? 140 : 90; }
      if ((mv.target_stun_rounds ?? 0) > 0 && !c.playerStunRounds && !(c.playerStunImmunityRounds ?? 0)) sc += boss ? 120 : 80;
      if ((mv.ignore_pdef_pct ?? 0) > 0) sc += boss ? 95 : 50;
      if (ses.some((se) => se.target === 'enemy' && !hasSt('player', se.kind, se.delta))) sc += boss ? 85 : 55;
      if (boss && low && mv.hits >= 2) sc += 110;
      if (sc > bestS || (sc === bestS && pick && mv.id.localeCompare(pick[1].id) < 0)) [bestS, pick] = [sc, [sk, mv]];
    }
  }
  return pick && (ai !== 'master' || rollFloat(state) <= 0.55) ? pick : null;
}

function resolveEffectiveFpPlus(
  state: GameState,
  playerEff: CombatEffectivePlayerProfile,
  options?: CombatStrikeOptions,
): number {
  const maxAllowed = computeMaxFpPlus(state.player.maxfp, playerEff.derived.slots.force.effectiveLevel);
  return options?.fpPlusOverride !== undefined
    ? clampInt(options.fpPlusOverride ?? 0, 0, maxAllowed)
    : state.player.fpPlus;
}

function executeActiveMoveInPlace(
  state: GameState,
  c: ActiveCombatState,
  side: 'player' | 'enemy',
  npc: NpcDef,
  skill: SkillDef,
  move: SkillActiveMoveDef,
  pe: CombatEffectivePlayerProfile,
  ee: EnemyCombatStatsResolved,
  cdBonus: number,
  timing: StatusTimingMode,
  totalHits: number,
  reg: ContentRegistry,
  events: GameEvent[],
  blocks: TextBlock[],
  options?: CombatStrikeOptions,
): void {
  const p = state.player, isP = side === 'player';
  if (isP) p.fp -= move.fp_cost; else c.enemyFp = Math.max(0, c.enemyFp - move.fp_cost);
  const selfLoss = computeActualSelfHpCost(isP ? p.hp : c.enemyHp, isP ? pe.derived.fullHp : c.enemyFullHp, move.self_hp_cost_pct);
  if (selfLoss > 0) { if (isP) p.hp -= selfLoss; else c.enemyHp -= selfLoss; }
  if (move.cooldown_rounds > 0) (isP ? c.playerCooldowns : (c.enemyCooldowns ??= {}))[move.id] = move.cooldown_rounds + cdBonus;
  const applyPost = (landed: boolean) => applyMoveStatusesAndStuns(state, move, side, landed, timing, c.enemyFullHp, pe.derived.fullHp);

  if (!totalHits) {
    const [stSt] = applyPost(true);
    if (!isP) tickStunImmunity(c, true);
    const aName = isP ? '你' : npc.name;
    const cast = formatProse(move.cast_prose, aName, isP ? npc.name : '你', '周身', isP ? (pe.weaponItem?.name ?? '双掌') : ee.weaponName, move.name);
    if (isP) recordPlayerSpecialSkills(c, skill, pe, move.fp_cost, reg, move.consumes_turn);
    const effs = move.status_effects ?? [], hasE = effs.some((se) => se.target === 'enemy') || (move.target_stun_rounds ?? 0) > 0;
    const pos: TextSpan[] = [hasE ? sp(isP ? 'accent' : 'damage', '暗劲骤发') : sp('parry', effs.some((se) => se.target === 'self' && 'pdef phantom_dodge eva'.includes(se.kind)) ? '气机护身' : '蓄势待发')];
    appendStamps(pos, pickTopStamps(selfLoss > 0 ? [...stSt, [3, reg.bundle.combat_prose?.fx[7] ?? FX_FB[4]!, 'danger']] : stSt));
    const cs = splitRegexSpans(cast, /(「[^」]+」)/, 'accent');
    let q: CombatQuoteMeta | undefined;
    if (!isP && reg.combatBanter && p.hp > 0 && canMidSpeak(c, npc.id)) {
      q = resolveCombatBanter(state, npc, 'ma', reg, { at: 0, skillName: move.name });
      if (q) commitCombatBanterBit(c, 0);
    }
    pushCombatBlock(
      state, npc.name, reg, side,
      [{ beatKind: 'opening', spans: buildHeaderSpans(aName, skill.name, move, cast) }, ...(hasE ? [{ beatKind: 'exchange' as const, spans: cs }] : []), { beatKind: 'posture', applyFrameAtBeat: true, spans: hasE ? pos : [...cs, pl('\n'), ...pos] }],
      true, blocks, undefined, isP ? [8, 0] : [0, 8], q,
    );
    pushCombatTurnEvent(events, side, 'special');
    return;
  }

  const strikeCtx: StrikeCtx = [isP, npc, c, pe, ee, skill, isP ? resolveEffectiveFpPlus(state, pe, options) : c.enemyFpPlus, isP ? (skill.damage_category ?? pe.damageCategory) : ee.damageCategory, move];
  const burnBit = selfLoss > 0 ? 16 : 0;
  if (totalHits === 1) {
    const [, fpSpent] = executeSingleStrike(state, strikeCtx, reg, blocks, events, burnBit, applyPost);
    if (isP) recordPlayerSpecialSkills(c, skill, pe, move.fp_cost + fpSpent, reg);
    return;
  }

  const tHp0 = isP ? c.enemyHp : p.hp, hitParts: string[] = [];
  let landed = 0, parry = 0, dodge = 0, att = 0, hpDmg = 0, inj = 0, sFp = 0, open = '', peakD = 0, peakW = '', fxM = 0;
  for (let h = 0; h < totalHits; h += 1) {
    if (isP ? c.enemyHp <= 0 : p.hp <= 0) break;
    const [out, part, cOpen, , word, , dmg, cInj, fp, cFx] = resolveSingleStrikeCore(state, strikeCtx, reg);
    att += 1;
    if (!h) open = cOpen;
    sFp += fp; fxM |= cFx;
    if (out === 'hit' || out === 'special') {
      landed += 1; hpDmg += dmg; inj += cInj;
      if (part && !hitParts.includes(part)) hitParts.push(part);
      if (dmg >= peakD) [peakD, peakW] = [dmg, word];
    } else if (out === 'parry') { parry += 1; hpDmg += dmg; }
    else dodge += 1;
    pushCombatTurnEvent(events, side, out, dmg, cInj);
  }
  const [postSt, broke] = applyPost(landed > 0);
  if (isP) recordPlayerSpecialSkills(c, skill, pe, move.fp_cost + sFp, reg);
  else {
    tickStunImmunity(c, true);
    if (dodge) recordPlayerDefenseSkills(c, pe, 'dodge');
    if (parry) recordPlayerDefenseSkills(c, pe, 'parry');
    if (landed && !dodge && !parry) recordPlayerDefenseSkills(c, pe, 'hit');
  }
  const prof = isP ? pe : ee, unit = prof.hasWeapon && prof.weaponType ? WPN_UNITS[prof.weaponType] : skill.damage_category === 'internal' ? '掌' : '招';
  const mIdx = landed === att ? 0 : landed >= 2 && landed * 2 >= att ? 1 : landed > 0 ? 2 : parry > 0 ? 3 : 4;
  const tail = tpl(pickDet(reg.bundle.combat_prose?.m[mIdx], mIdx <= 2 ? '{count}{unit}连袭{parts}。' : `{target}${mIdx === 3 ? '架住' : '避过'}{count}{unit}。`, state.eventSeq, c.round, isP ? c.enemyHp : p.hp, 5), {
    count: zhR(att), landed: zhR(landed), unit, parts: hitParts.slice(0, 2).join('、') || '要害', target: isP ? npc.name : '你',
  });
  const mode = landed > 0 ? 'hit' : parry > 0 ? 'parry' : 'dodge';
  emitStrikeTurn(state, strikeCtx, reg, blocks, mode, open, `${open}${tail}`, peakW, hpDmg, mode === 'parry' ? 0 : inj, tHp0, fxM | burnBit, postSt, broke, sFp, [att, landed, unit]);
}

function finishPlayerTurnInPlace(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
  events: GameEvent[],
  textBlocks: TextBlock[],
  skipCooldownActiveId?: string,
): void {
  handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
  if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    advanceRoundBookkeeping(state, npc, reg, events, textBlocks, skipCooldownActiveId);
  }
}

function markActiveBountyCompletedSuffix(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
  killableStyle: boolean,
): string {
  const b = state.activeBounty;
  if (!b || b.enemyId !== npcId || b.status !== 'active') return '';
  b.status = 'completed';
  const issuerName = reg.getNpc(b.issuerNpcId)?.name ?? (killableStyle ? '发榜人' : b.issuerNpcId);
  return killableStyle
    ? wcExt(reg, 53, '（悬赏已完成）', issuerName)
    : wcExt(reg, 54, '悬赏已完成', issuerName, b.rewardGold);
}

function handleEnemyTurnInPlace(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
  events: GameEvent[],
  blocks: TextBlock[],
  isFirstStrike = false,
): void {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active' || c.enemyHp <= 0 || state.player.hp <= 0) return;
  ensureCombatGrowthTracker(c).roundsFought += 1;

  if (c.enemyStunRounds > 0) {
    const remStun = consumeStunSkip(c, false);
    emitStunTurn(state, npc.name, reg, 'enemy', remStun, blocks, events);
    return;
  }

  tickStunImmunity(c, false);

  const playerEff = resolveCombatEffectivePlayerProfile(state, reg);
  const enemyEff = resolveCombatEffectiveEnemyProfile(state, npc, reg);

  const aiPick = chooseEnemyAiActiveMove(state, npc, enemyEff);
  if (aiPick) {
    executeActiveMoveInPlace(
      state,
      c,
      'enemy',
      npc,
      aiPick[0],
      aiPick[1],
      playerEff,
      enemyEff,
      isFirstStrike ? 0 : 1,
      isFirstStrike ? 'player_free_turn' : 'enemy_turn',
      Math.max(0, aiPick[1].hits),
      reg,
      events,
      blocks,
    );
    return;
  }

  executeSingleStrike(
    state,
    [false, npc, c, playerEff, enemyEff, enemyEff.attackSkill, c.enemyFpPlus, enemyEff.damageCategory],
    reg,
    blocks,
    events,
  );
}

function grantDuelRewardsInPlace(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
  events: GameEvent[],
): string[] {
  const summaries: string[] = [];
  const cs = npc.combat_stats;
  if (!npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX)) {
    const override = (state.npcOverrides[npc.id] ??= {});
    override.defeatedCount = (override.defeatedCount ?? 0) + 1;
  }

  if (cs.gold_drop && cs.gold_drop > 0) {
    state.player.gold += cs.gold_drop;
    summaries.push(`银两 +${cs.gold_drop}`);
  }

  for (const drop of npc.drops) {
    if (rollFloat(state) <= drop.chance) {
      const qty = drop.min + rollInt(state, Math.max(1, drop.max - drop.min + 1));
      const res = giveItemInPlace(state, drop.item_id, qty, reg);
      const itemName = reg.getItem(drop.item_id)?.name ?? drop.item_id;
      const tot = res.added + res.toOverflow;
      if (res.keyCollected) summaries.push(`关键信物【${itemName}】`);
      else if (tot > 0) summaries.push(`【${itemName}】×${tot}`);
      events.push({ type: 'ITEM_CHANGED', itemId: drop.item_id, delta: tot, toOverflow: res.toOverflow > 0 });
    }
  }
  syncPlayerDerivedCaps(state, reg);
  return summaries;
}

function markTeacherGraduatedInPlace(state: GameState, npc: NpcDef, isSpar: boolean, reg: ContentRegistry): string {
  if (state.player.teacherId !== npc.id || state.flags['flag_grad_cur']) return '';
  state.flags['flag_grad_cur'] = true;
  return wcExt(reg, 55, '\n已出师', isSpar ? '切磋' : '', npc.name);
}

function pushCombatEndedNotice(
  state: GameState,
  npc: NpcDef,
  blocks: TextBlock[],
  events: GameEvent[],
  msg: string,
  kind: 'emphasis' | 'plain' | 'warning',
  result: Extract<GameEvent, { type: 'COMBAT_ENDED' }>['result'],
  killed?: boolean,
  meta?: TextSpan['meta'],
  quote?: CombatQuoteMeta,
): true {
  blocks.push(
    createTextBlock(
      state,
      'system_notice',
      splitRegexSpans(msg, /(突破 \d+ 级！)/, 'accent', kind, meta),
      quote ? { quote } : undefined,
    ),
  );
  events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result, ...(killed !== undefined ? { killed } : {}) });
  pushRecentLog(state, msg);
  return true;
}

function checkAndResolveCombatEndInPlace(state: GameState, npc: NpcDef, reg: ContentRegistry, events: GameEvent[], blocks: TextBlock[]): boolean {
  const c = state.activeCombat;
  if (!c) return true;
  const p = state.player, finish = (o: CombatGrowthOutcome) => finishCombatExitGrowth(state, npc, o, c, reg);
  const end = (msg: string, kind: 'emphasis' | 'plain' | 'warning', res: Extract<GameEvent, { type: 'COMBAT_ENDED' }>['result'], killed?: boolean, meta?: TextSpan['meta'], quote?: CombatQuoteMeta): true =>
    pushCombatEndedNotice(state, npc, blocks, events, msg, kind, res, killed, meta, quote);

  if (c.enemyHp <= 0) {
    if (c.mode === 'spar') {
      const q = endBanter(state, npc, c, reg, 'esw', 'spar_win', 'spar', true);
      return end(`${appendGrowthText(resolveSettlementText(state, npc, 'sw', reg) ?? wcExt(reg, 56, '切磋点到为止，你胜【{0}】。', npc.name), finish('spar_win'))}${markTeacherGraduatedInPlace(state, npc, true, reg)}`, 'emphasis', 'spar_win', undefined, undefined, q);
    }
    p.hp = Math.max(1, p.hp);
    if (npc.killable) { c.phase = 'post_combat_choice'; blocks.push(buildPostCombatChoiceBlock(state, npc, reg)); return true; }
    const rew = grantDuelRewardsInPlace(state, npc, reg, events), q = endBanter(state, npc, c, reg, 'edw', 'duel_win', 'duel');
    const isRout = npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || (npc.role_tag === 'hostile' && !npc.is_boss);
    const tail = resolveSettlementText(state, npc, isRout ? 'dr' : 'dw', reg) ?? (isRout ? `你击溃了【${npc.name}】，对方气尽溃逃。` : `你击败了【${npc.name}】，对方抱拳退走。`);
    return end(`${appendGrowthText(`${tail}${rew.length ? `战利：${rew.join('、')}。` : ''}${markActiveBountyCompletedSuffix(state, npc.id, reg, false)}`, finish('duel_win'))}${markTeacherGraduatedInPlace(state, npc, false, reg)}`, 'emphasis', 'victory', false, undefined, q);
  }
  if (p.hp <= 0) {
    if (c.mode === 'spar') {
      const q = endBanter(state, npc, c, reg, 'esl', 'spar_loss', 'spar');
      return end(appendGrowthText(resolveSettlementText(state, npc, 'sl', reg) ?? wcExt(reg, 57, '切磋不敌【{0}】，点到为止。', npc.name), finish('spar_loss')), 'plain', 'spar_loss', undefined, undefined, q);
    }
    if (p.morals >= reg.balance.character.righteous_morals_threshold && npc.alignment === 'righteous') {
      const q = endBanter(state, npc, c, reg, 'edm', 'defeat', 'duel');
      p.hp = 1;
      return end(appendGrowthText(resolveSettlementText(state, npc, 'dm', reg) ?? wcExt(reg, 58, '对手留情', npc.name), finish('defeat')), 'emphasis', 'defeat', undefined, undefined, q);
    }
    recordCombatMemoryInPlace(state, npc, 'defeat', c, reg);
    state.currentNodeId = state.homeNodeId; state.previousNodeId = null; markNodeVisited(state, state.homeNodeId);
    const g = finish('defeat');
    syncPlayerDerivedCaps(state, reg);
    p.hp = p.maxhp = p.fullHp;
    return end(appendGrowthText(wcExt(reg, 59, '已苏醒', reg.getNode(state.homeNodeId)?.name ?? '家中'), g), 'warning', 'defeat', undefined, { severity: 'danger' });
  }
  return false;
}

function advanceRoundBookkeeping(state: GameState, npc: NpcDef, reg: ContentRegistry, events: GameEvent[], blocks: TextBlock[], skipCd?: string): void {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return;
  if (c.activeStatuses?.length) {
    const p = state.player, cp = reg.bundle.combat_prose, eHp0 = c.enemyHp, pHp0 = p.hp;
    const eP = summarizeCombatStatuses(c.activeStatuses, 'enemy').poisonDamagePerRound;
    const pP = summarizeCombatStatuses(c.activeStatuses, 'player').poisonDamagePerRound;
    let eT = false, pT = false;
    if (eP > 0 && eHp0 > 0) { const a = Math.min(eHp0, eP); c.enemyHp -= a; addTrackedDamage(c, a, false); eT = true; }
    if (pP > 0 && pHp0 > 0) { p.hp = Math.max(0, pHp0 - pP); pT = true; }
    c.activeStatuses = c.activeStatuses.flatMap((s) => (s.remainingRounds > 1 ? [{ ...s, remainingRounds: s.remainingRounds - 1 }] : []));
    const emitP = (isE: boolean, h0: number, h1: number, full: number) => {
      const t0 = computeInjuryTierIndex(h0, full), t1 = computeInjuryTierIndex(h1, full);
      const tail = h1 <= 0 ? koText(isE) : pickDet(!isE && t0 < 8 && t1 >= 8 ? cp?.pv[2] : cp?.fx[1], '余毒发作', state.eventSeq, c.round, h1, isE ? 11 : 13);
      const spans: TextSpan[] = [sp(isE ? 'accent' : 'damage', isE ? `${npc.name}余毒发作` : '体内余毒骤发'), pl(`——${tail}。`)];
      appendStamps(spans, [st('毒发', 'danger'), ...(h1 > 0 && t1 >= 8 ? [st(critStamp(isE, t1), 'danger')] : [])]);
      pushCombatBlock(state, npc.name, reg, isE ? 'player' : 'enemy', spans, false, blocks);
    };
    if (eT) emitP(true, eHp0, c.enemyHp, c.enemyFullHp);
    if (pT) emitP(false, pHp0, p.hp, p.fullHp);
    if ((eT || pT) && checkAndResolveCombatEndInPlace(state, npc, reg, events, blocks)) return;
  }
  if (c.round >= reg.balance.combat.max_rounds_draw) {
    const spar = c.mode === 'spar', q = endBanter(state, npc, c, reg, 'edrw', 'draw', c.mode);
    const g = finishCombatExitGrowth(state, npc, 'draw', c, reg), drw = resolveSettlementText(state, npc, 'drw', reg);
    const base = drw ? `${spar ? '切磋' : '大战'}逾 ${reg.balance.combat.max_rounds_draw} 合，${drw}${spar ? wcExt(reg, 522, '（已如常复原）') : ''}` : wcExt(reg, 60, '战平收招', spar ? '切磋' : '大战', reg.balance.combat.max_rounds_draw, spar ? '，气血内力已如常复原' : '');
    pushCombatEndedNotice(state, npc, blocks, events, appendGrowthText(base, g, reg, true), 'plain', 'fled', undefined, undefined, q);
    return;
  }
  c.round += 1; c.turn = 'player'; c.usedItemThisRound = c.switchedSkillThisRound = false;
  for (const [cds, sk] of [[c.playerCooldowns, skipCd], [c.enemyCooldowns, undefined]] as const) {
    for (const k in cds) if (k !== sk && (cds[k] ?? 0) > 0) cds[k] = cds[k]! - 1;
  }
}

export function startCombatInPlace(state: GameState, npcId: string, mode: 'spar' | 'duel', reg: ContentRegistry): CombatActionOutcome {
  if (state.activeCombat) return rejectCombat(wcExt(reg, 242, '战斗中不可用'));
  const npc = resolveCombatNpc(state, npcId, reg);
  if (!npc) return rejectCombat(wcExt(reg, 243, '目标不存在'));
  if (isNpcKilled(state, npcId)) return rejectCombat(wcExt(reg, 244, '目标不存在', npc.name));
  if (mode === 'spar' && npc.can_spar === false) return rejectCombat(wcExt(reg, 245, '拒绝切磋', npc.name));
  state.activeDialogue = null;
  delete state.extensions['_dq'];
  syncPlayerDerivedCaps(state, reg);
  const playerFirst = !rollInt(state, 2), cs = npc.combat_stats, p = state.player, openSc = reg.combatBanter ? resolveSocialTuple(state, npc, reg) : undefined;
  state.activeCombat = {
    enemyId: npc.id, mode, round: 1, turn: playerFirst ? 'player' : 'enemy', phase: 'active',
    enemyHp: cs.hp, enemyMaxHp: cs.maxhp, enemyFullHp: cs.full_hp, enemyFp: cs.fp, enemyMaxFp: cs.maxfp, enemyFpPlus: cs.fp_plus,
    playerStunRounds: 0, enemyStunRounds: 0, playerCooldowns: {}, escapeFailCount: 0, usedItemThisRound: false, switchedSkillThisRound: false,
    growthTrack: createEmptyCombatGrowthTracker(),
    ...(openSc ? { bM: (openSc[0] & 0xf) << 14 } : {}),
    ...(mode === 'spar' ? { preSpar: { hp: p.hp, maxhp: p.maxhp, fp: p.fp, mp: p.mp, fpPlus: p.fpPlus } } : {}),
  };
  const events: GameEvent[] = [{ type: 'COMBAT_STARTED', enemyId: npc.id, enemyName: npc.name, mode, playerFirst }];
  const initText = resolveSettlementText(state, npc, mode === 'spar' ? (playerFirst ? 'init_sp' : 'init_se') : (playerFirst ? 'init_dp' : 'init_de'), reg) ??
    wcExt(reg, 61, '{1}', npc.name, mode === 'spar' ? '切磋较技' : '生死相搏', playerFirst ? wcExt(reg, 523, '先手出招') : wcExt(reg, 524, '敌先出手'));
  const openQ = openSc ? resolveCombatBanter(state, npc, mode === 'spar' ? 'os' : 'od', reg, { mode, socTuple: openSc }) : undefined;
  const textBlocks: TextBlock[] = [createNoticeBlock(state, initText, 'emphasis', undefined, openQ ? { quote: openQ } : undefined)];
  pushRecentLog(state, initText);
  if (!playerFirst) {
    handleEnemyTurnInPlace(state, npc, reg, events, textBlocks, true);
    if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) state.activeCombat.turn = 'player';
  }
  return okCombat(events, textBlocks);
}

export interface CombatStrikeOptions {
  fpPlusOverride?: number;
}

function withCombatTurn(
  state: GameState,
  reg: ContentRegistry,
  fn: (c: ActiveCombatState, npc: NpcDef, events: GameEvent[], blocks: TextBlock[]) => CombatActionOutcome | void,
  noCombatMsg = wcExt(reg, 246, '未在战斗'),
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return rejectCombat(noCombatMsg);
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  if (!npc) return rejectCombat(wcExt(reg, 459, '对手缺失'));
  const events: GameEvent[] = [], blocks: TextBlock[] = [];
  return fn(c, npc, events, blocks) ?? okCombat(events, blocks);
}

export function guardCombatSkillSwitch(state: GameState, reg?: ContentRegistry): string | null {
  const c = state.activeCombat;
  return !c ? null : c.phase !== 'active' ? wcExt(reg, 446, '请先决断生死') : c.playerStunRounds > 0 ? wcExt(reg, 485, '定身难换招') : state.config.combatFreeActionMode === 'balanced' && c.switchedSkillThisRound ? wcExt(reg, 486, '本合已换招') : null;
}

export function resolveCombatAttackInPlace(
  state: GameState,
  reg: ContentRegistry,
  options?: CombatStrikeOptions,
): CombatActionOutcome {
  return withCombatTurn(
    state,
    reg,
    (c, npc, events, textBlocks) => {
      if (c.playerStunRounds > 0) {
        emitStunTurn(state, npc.name, reg, 'player', consumeStunSkip(c, true), textBlocks, events);
      } else {
        const playerEff = resolveCombatEffectivePlayerProfile(state, reg);
        const enemyEff = resolveCombatEffectiveEnemyProfile(state, npc, reg);
        const [, fpSpent] = executeSingleStrike(
          state,
          [true, npc, c, playerEff, enemyEff, playerEff.attackSlot.activeSkill, resolveEffectiveFpPlus(state, playerEff, options), playerEff.damageCategory],
          reg,
          textBlocks,
          events,
        );
        const track = ensureCombatGrowthTracker(c);
        track.playerActions += 1;
        addSlotUseWeights(track, playerEff.attackSlot, 2, 1);
        addForceUseWeight(track, playerEff.derived.slots.force, fpSpent);
      }
      if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
        finishPlayerTurnInPlace(state, npc, reg, events, textBlocks);
      }
    },
    wcExt(reg, 247, '未在战斗'),
  );
}

export function resolveCombatSpecialInPlace(state: GameState, activeId: string, reg: ContentRegistry, options?: CombatStrikeOptions): CombatActionOutcome {
  return withCombatTurn(state, reg, (c, npc, events, textBlocks) => {
    if (c.playerStunRounds > 0) return rejectCombat(wcExt(reg, 62, '定身中不可用', c.playerStunRounds));
    const entry = reg.getActiveMove(activeId);
    if (!entry) return rejectCombat(wcExt(reg, 248, '目标不存在'));
    const { skill, move } = entry;
    if (move.kind === 'magic') return rejectCombat(wcExt(reg, 63, '暂不可用'));
    const p = state.player, learned = p.skills[skill.id];
    if (!learned || learned.level < move.unlock_level) return rejectCombat(wcExt(reg, 64, '条件不足', move.name, skill.name, move.unlock_level, learned?.level ?? 0));
    const pe = resolveCombatEffectivePlayerProfile(state, reg), match = collectPlayerCombatActives(state, reg, pe).find((a) => a.move.id === activeId);
    if (!match) return rejectCombat(wcExt(reg, 65, '条件不足', skill.name, move.name));
    if (match.blockedByDisarm) return rejectCombat(wcExt(reg, 66, '已缴械', move.name));
    const rawCd = c.playerCooldowns[activeId] ?? 0;
    if (rawCd > 0) return rejectCombat(wcExt(reg, 67, '冷却中', move.name, move.cooldown_rounds > 0 ? Math.min(move.cooldown_rounds, rawCd) : rawCd));
    if (p.fp < move.fp_cost) {
      const cf = `${p.fp}/${p.maxfp}`;
      return rejectCombat(p.maxfp < move.fp_cost ? (isActiveSectForce(pe.derived.slots.force) ? wcExt(reg, 68, '内力不足', move.name, move.fp_cost, p.maxfp) : wcExt(reg, 69, '内力不足', move.name, move.fp_cost, cf)) : wcExt(reg, 70, '内力不足', move.name, move.fp_cost, cf));
    }
    executeActiveMoveInPlace(state, c, 'player', npc, skill, move, pe, resolveCombatEffectiveEnemyProfile(state, npc, reg), +!move.consumes_turn, move.consumes_turn ? 'player_consumes_turn' : 'player_free_turn', resolveEffectiveActiveMoveHits(state, move, reg), reg, events, textBlocks, options);
    if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks) && move.consumes_turn) finishPlayerTurnInPlace(state, npc, reg, events, textBlocks, move.cooldown_rounds > 0 ? activeId : undefined);
  }, wcExt(reg, 249, '无法施招'));
}

/**
 * In-combat Qi inhale: recovers ONLY outer HP up to maxhp (NEVER heals maxhp internal injury!).
 * Free in 'classic_free', consumes turn in 'balanced'.
 */
export function resolveCombatInhaleInPlace(state: GameState, reg: ContentRegistry): CombatActionOutcome {
  return withCombatTurn(state, reg, (c, npc, events, textBlocks) => {
    const p = state.player, bal = state.config.combatFreeActionMode === 'balanced', miss = p.maxhp - p.hp;
    if (bal && c.playerStunRounds > 0) return rejectCombat(wcExt(reg, 250, '定身难吸气'));
    if (miss <= 0) return rejectCombat(p.maxhp < p.fullHp ? wcExt(reg, 71, '外伤满难疗内伤') : wcExt(reg, 251, '状态已满'));
    if (p.fp <= 0) return rejectCombat(wcExt(reg, 252, '内力不足'));
    const d = derivePlayerStats(p, reg), t0 = computeInjuryTierIndex(p.hp, d.fullHp), [sfp, rec, part] = computeInhaleOutcome(miss, p.fp, d.slots.force.effectiveLevel);
    p.fp = Math.max(0, p.fp - sfp); p.hp = Math.min(p.maxhp, p.hp + rec);
    if (sfp > 0) addForceUseWeight(ensureCombatGrowthTracker(c), d.slots.force, sfp);
    const cp = reg.bundle.combat_prose, tail = pickDet(t0 >= 8 && computeInjuryTierIndex(p.hp, d.fullHp) < 8 ? cp?.pv[3] : part && p.hp < p.maxhp ? cp?.ih?.slice(0, 1) : p.hp >= p.maxhp && p.maxhp < d.fullHp ? cp?.ih?.slice(1, 2) : cp?.fx[2], '气息渐稳', state.eventSeq, c.round, p.hp, 14);
    events.push({ type: 'STAT_CHANGED', summary: `吸气回复气血 +${rec}` });
    pushCombatBlock(state, npc.name, reg, 'player', [sp('heal', '吸气平复'), pl(`——${tail}。`)], false, textBlocks, undefined, [12, 0]);
    if (bal) finishPlayerTurnInPlace(state, npc, reg, events, textBlocks);
  });
}

export function resolveCombatUseItemInPlace(state: GameState, itemId: string, reg: ContentRegistry): CombatActionOutcome {
  return withCombatTurn(state, reg, (c, npc, events, textBlocks) => {
    if (c.mode === 'spar') return rejectCombat(wcExt(reg, 72, '切磋点到为止，无需白费丹药'));
    const p = state.player, t0 = computeInjuryTierIndex(p.hp, p.fullHp), used = consumeUsableItemInPlace(state, itemId, true, reg, events);
    if (typeof used === 'string') return rejectCombat(used);
    const spans: TextSpan[] = [sp('heal', '服药'), pl(`——${used[1].narrations[0] ?? wcExt(reg, 253, '服下{0}', used[0].name)}`)];
    if (t0 >= 8 && computeInjuryTierIndex(p.hp, p.fullHp) < 8) appendStamps(spans, [st('气脉复顺', 'info')]);
    pushCombatBlock(state, npc.name, reg, 'player', spans, false, textBlocks, undefined, [12, 0]);
  });
}

export function applySkillSlotEquipInPlace(
  state: GameState,
  slot: SkillSlotKey,
  skillId: string | null,
  reg: ContentRegistry,
  inCombat: boolean,
): string | [string, string] {
  if (skillId !== null) {
    const def = reg.getSkill(skillId);
    if (!def || !state.player.skills[skillId]) return wcExt(reg, 254, '未习难配');
    if (!inCombat && def.slot_category === 'knowledge') return wcExt(reg, 255, '无需装配', def.name);
    if (!isSkillAllowedInSlot(def, slot)) {
      return wcExt(reg, inCombat ? 256 : 257, '暂不可用', def.name);
    }
  }
  state.player.equippedSkills[slot] = skillId;
  if (inCombat && state.activeCombat) state.activeCombat.switchedSkillThisRound = true;
  syncPlayerDerivedCaps(state, reg);
  return [SKILL_SLOT_LABELS_ZH[slot], skillId ? `【${reg.getSkill(skillId)?.name ?? skillId}】` : '默认基本功'];
}

export function resolveCombatSwitchSkillInPlace(
  state: GameState,
  slot: SkillSlotKey,
  skillId: string | null,
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return rejectCombat(wcExt(reg, 246, '未在战斗'));
  const switchErr = guardCombatSkillSwitch(state, reg);
  if (switchErr) return rejectCombat(switchErr);
  const res = applySkillSlotEquipInPlace(state, slot, skillId, reg, true);
  if (typeof res === 'string') return rejectCombat(res);
  const msg = wcExt(reg, 73, '已切换', res[0], res[1]);
  return okCombat([{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }], [createNoticeBlock(state, msg)]);
}

export function resolveCombatFleeInPlace(state: GameState, reg: ContentRegistry): CombatActionOutcome {
  return withCombatTurn(state, reg, (c, npc, events, textBlocks) => {
    if (c.mode === 'spar') {
      const q = endBanter(state, npc, c, reg, 'esf', 'fled', 'spar'), sf = resolveSettlementText(state, npc, 'sf', reg), g = finishCombatExitGrowth(state, npc, 'fled', c, reg);
      const stem = wcExt(reg, 74, '向【{0}】收手（已如常复原', npc.name);
      pushCombatEndedNotice(state, npc, textBlocks, events, sf ? appendGrowthText(sf, g, reg, true) : g.summaryText ? `${stem}）。\n${g.summaryText}` : `${stem}${g.shallowSuffix ? wcExt(reg, 448, '；未获历练') : ''}）。`, 'emphasis', 'fled', undefined, undefined, q);
      return;
    }
    if (c.playerStunRounds > 0) return rejectCombat(wcExt(reg, 258, '定身难逃'));
    if (npc.is_boss) return rejectCombat(wcExt(reg, 259, '无法逃脱', npc.name));
    if (rollInt(state, Math.max(1, resolveCombatEffectivePlayerProfile(state, reg).agi + reg.balance.combat.escape_base_factor + c.escapeFailCount * reg.balance.combat.escape_fail_increment)) >= npc.combat_stats.agi) {
      const q = endBanter(state, npc, c, reg, 'edf', 'fled', 'duel');
      pushCombatEndedNotice(state, npc, textBlocks, events, appendGrowthText(resolveSettlementText(state, npc, 'df', reg) ?? wcExt(reg, 75, '已脱离战斗', npc.name), finishCombatExitGrowth(state, npc, 'fled', c, reg), reg, true), 'emphasis', 'fled', undefined, undefined, q);
      return;
    }
    c.escapeFailCount += 1;
    const failMsg = wcExt(reg, 76, '脱身失败', npc.name);
    textBlocks.push(createNoticeBlock(state, failMsg, 'warning'));
    pushRecentLog(state, failMsg);
    finishPlayerTurnInPlace(state, npc, reg, events, textBlocks);
  });
}

export function resolveCombatPostChoiceInPlace(
  state: GameState,
  decision: 'spare' | 'kill',
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'post_combat_choice') return rejectCombat(wcExt(reg, 260, '无需决断'));
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  if (!npc) return rejectCombat(wcExt(reg, 459, '对手缺失'));
  const events: GameEvent[] = [], rew = grantDuelRewardsInPlace(state, npc, reg, events);
  const growth = applyCombatGrowthInPlace(state, npc, 'duel', 'duel_win', c.growthTrack, c.enemyFullHp, reg);
  const rSum = rew.length ? `收获：${rew.join('、')}。` : '', isKill = decision === 'kill';
  const q = resolveCombatBanter(state, npc, isKill ? 'edk' : 'eds', reg, { mode: 'duel' });
  let msg: string;
  if (isKill) {
    if (!npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX)) (state.npcOverrides[npc.id] ??= {}).killed = true;
    const md = computeKillMoralsDelta(state.player.morals, npc.kill_morals_delta);
    state.player.morals = clampInt(state.player.morals + md, 0, 255);
    msg = wcExt(reg, 77, '{1}', npc.name, !md ? '道德未变' : `道德 ${md > 0 ? '+' : ''}${md}`, state.player.morals, rSum);
  } else {
    const ds = resolveSettlementText(state, npc, 'ds', reg);
    msg = ds ? `${ds}${rSum}` : wcExt(reg, 78, '已饶命', npc.name, rSum);
  }
  recordCombatMemoryInPlace(state, npc, isKill ? 'duel_kill' : 'duel_spare', c, reg);
  state.player.hp = Math.max(1, state.player.hp); state.activeCombat = null;
  advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
  const textBlocks: TextBlock[] = [];
  pushCombatEndedNotice(state, npc, textBlocks, events, appendGrowthText(`${msg}${markActiveBountyCompletedSuffix(state, npc.id, reg, true)}`, growth), 'emphasis', 'victory', isKill, undefined, q);
  return okCombat(events, textBlocks);
}
