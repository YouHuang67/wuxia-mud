import type {
  ActiveStatusEffectDef,
  CombatStatusKind,
  ContentRegistry,
  DamageCategory,
  ItemDef,
  NpcDef,
  SkillActiveMoveDef,
  SkillDef,
  WeaponType,
} from '@wuxia/content-schema';
import { resolveCombatNpc } from './bounty.js';
import { advanceVirtualTime } from './clock.js';
import { evaluateCondition } from './conditions.js';
import { consumeUsableItemInPlace, giveItemInPlace } from './effects.js';
import { CUSTOM_WEAPON_ITEM_ID } from './forge.js';
import {
  clampInt,
  computeDamageProseTierIndex,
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
  ConfirmSpec,
  GameEvent,
  TextBlock,
  TextSpan,
} from './protocol-types.js';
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

function resolveBaseDuelExp(
  eRef: number,
  csExpReward: number,
  isBounty: boolean,
): number {
  const dyn = peerDuelExp(eRef);
  return isBounty
    ? Math.round(dyn * 0.4)
    : csExpReward > 0
      ? Math.max(Math.round(csExpReward * 2.5), dyn)
      : dyn;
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
  const t = track ?? createEmptyCombatGrowthTracker();
  const p = state.player;
  const fullEnemyHp = Math.max(1, Math.floor(enemyFullHp || npc.combat_stats.full_hp || 1));

  const derived = derivePlayerStats(p, reg);
  let topCombatLv = 0;
  for (const [skillId, learned] of Object.entries(p.skills)) {
    if (learned.level > topCombatLv && reg.getSkill(skillId)?.slot_category !== 'knowledge') {
      topCombatLv = learned.level;
    }
  }
  const playerRating = Math.max(
    5,
    derived.compositeRealmScore,
    Math.floor(topCombatLv * 0.75),
    expEquivLv(p.exp),
  );

  const npcProfile = deriveNpcCombatProfile(npc, reg);
  const enemyRating = Math.max(5, npcProfile.compositeRealmScore, expEquivLv(npc.combat_stats.exp));
  const ratio = enemyRating / playerRating;

  const sparFamiliar =
    mode === 'spar' &&
    (options?.familiarityCheckTimeSec ?? state.virtualTimeSec) < (state.cooldowns?.[`spar_fam_${npc.id}`] ?? 0);

  const stomp = ratio < 1 ? Math.max(0.05, Math.pow(ratio, 2.2)) : 1;
  const mWin = ratio >= 1 ? Math.min(1.8, 1 + 0.8 * (ratio - 1)) : stomp;
  const gmFloor = (r: number): number => Math.max(0.85, Math.pow(r, 0.6));

  const csExpReward = npc.combat_stats.exp_reward ?? 0;
  const isBounty = npc.id.startsWith('bounty_target_');
  const isHighMasterFloor = enemyRating >= 200 && playerRating > enemyRating;
  const winMult = isHighMasterFloor ? gmFloor(ratio) : mWin;
  const gmRef = Math.min(255, Math.max(enemyRating, Math.min(playerRating, enemyRating * 1.25)));
  const calcWinExp = (ref: number): number =>
    Math.max(1, Math.round(resolveBaseDuelExp(ref, csExpReward, isBounty) * winMult));
  const duelWinExp = calcWinExp(
    isHighMasterFloor ? gmRef : csExpReward > 0 ? enemyRating : Math.min(enemyRating, playerRating * 1.8 + 10),
  );
  const sparBaseWinExp = Math.max(
    1,
    Math.round(calcWinExp(isHighMasterFloor ? gmRef : Math.min(enemyRating, playerRating * 1.45 + 6)) * 0.55),
  );
  const modeWinExp = mode === 'duel' ? duelWinExp : sparBaseWinExp;

  const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
  const totalDmg = Math.max(0, t.directDamageDealt, t.totalDamageDealt ?? 0);
  const dmgRatio = totalDmg / fullEnemyHp;
  const overDmgFrac = dmgRatio > 1 ? Math.min(0.5, 1 - 1 / dmgRatio) : 0;
  const rGate = clamp01((ratio - 0.7) / 0.3);
  const overDmgBonus = 0.5 * rGate * overDmgFrac;

  const endured = t.enemyAttacksEndured ?? 0;
  const effEx = Math.min(endured, Math.floor(1.5 * t.playerActions), Math.floor(1.25 * t.roundsFought));
  const uEnd = clampInt(effEx - 6, 0, 24);
  const sEnd = (1.5 * uEnd) / (uEnd + 12);
  const endRScale = ratio < 1 ? rGate : Math.min(1.5, 1 + 0.5 * (ratio - 1));
  const enduranceFactor = sEnd * endRScale;

  const winBonus = Math.min(0.45, overDmgBonus + 0.2 * enduranceFactor);
  const effectiveWinExp = Math.round(modeWinExp * (1 + winBonus));

  const penetrated =
    t.piercedHits >= 1 &&
    (totalDmg >= Math.max(5, Math.floor(fullEnemyHp * 0.02)) || t.internalInjuryDealt > 0);
  const glanced =
    !penetrated &&
    totalDmg >= Math.max(6, Math.floor(fullEnemyHp * 0.01)) &&
    t.roundsFought >= 2 &&
    t.playerActions >= 1;
  const sqrtDmg = Math.sqrt(clamp01(dmgRatio));

  const [penM, glM, effM, effS, glS, penS] =
    mode === 'duel' ? [0.7, 0.32, 0.24, 0.18, 0.28, 0.65] : [0.85, 0.37, 0.3, 0.14, 0.22, 0.52];
  const capTier = (prev: number, mult: number, base = effectiveWinExp): number =>
    prev > 0 ? Math.min(prev, Math.max(1, Math.floor(base * mult))) : 0;
  const penCap = capTier(Math.max(0, modeWinExp - 1), Math.min(0.92, penM * (1 + winBonus)), modeWinExp);
  const glanceCap = capTier(penCap, glM);
  const effCap = capTier(glanceCap, effM);

  const lossEndMult = 1 + 0.55 * enduranceFactor;
  const basePeer = peerDuelExp(Math.min(playerRating, enemyRating));
  const roundFactor = Math.min(5, Math.max(1, t.roundsFought)) / 5;
  let rawEff = Math.round(basePeer * effS * (0.35 + 0.65 * roundFactor) * stomp * lossEndMult);
  if (t.roundsFought <= 1 && playerRating <= 8) rawEff = Math.min(rawEff, 6);
  const effVal = effCap > 0 ? clampInt(Math.max(1, rawEff), 1, effCap) : 0;
  const mGlance = ratio >= 1 ? 1 + 0.25 * Math.min(ratio - 1, 1) : stomp;
  const glanceVal =
    glanceCap > 0
      ? clampInt(
          Math.round(
            basePeer *
              glS *
              (0.8 + 0.2 * roundFactor + 0.25 * Math.min(0.4, sqrtDmg)) *
              mGlance *
              (lossEndMult + overDmgBonus),
          ),
          effVal,
          glanceCap,
        )
      : 0;
  const mPen = ratio < 1 ? stomp : Math.min(1.5, 1 + 0.35 * (ratio - 1));
  const penVal =
    penCap > 0
      ? clampInt(
          Math.round(
            peerDuelExp(Math.min(enemyRating, playerRating * 1.25 + 4)) *
              penS *
              (0.42 + 0.58 * sqrtDmg) *
              mPen *
              (lossEndMult + overDmgBonus),
          ),
          glanceVal,
          penCap,
        )
      : 0;

  let tier: CombatGrowthTier = 'effort';
  let expGain = 0;
  let quality = 0;
  let shallowSuffix = false;

  if (outcome === 'duel_win' || outcome === 'spar_win') {
    tier = outcome;
    expGain = effectiveWinExp;
    quality = outcome === 'duel_win' ? 1 : 0.75;
  } else if (
    (outcome === 'fled' && t.playerActions === 0) ||
    (t.roundsFought === 0 && t.playerActions === 0)
  ) {
    tier = 'none';
    shallowSuffix = outcome === 'fled' || outcome === 'draw';
  } else if (penetrated) {
    tier = 'penetrated';
    expGain = penVal;
    quality = 0.3 + 0.45 * sqrtDmg;
  } else if (outcome === 'fled' && (t.roundsFought < 2 || t.playerActions < 2)) {
    tier = 'none';
    shallowSuffix = true;
  } else if (glanced) {
    tier = 'glancing';
    expGain = glanceVal;
    quality = 0.24 + 0.1 * Math.min(0.4, sqrtDmg);
  } else {
    expGain = effVal;
    quality = 0.15;
  }

  if (mode === 'spar' && sparFamiliar && expGain > 0) {
    expGain = Math.max(1, Math.round(expGain * SPAR_FAMILIARITY_EXP_MULT));
  }

  const activePotMult = 1 + derived.mastery.activePotPct / 100;
  const potGain =
    tier === 'none' || expGain <= 0
      ? 0
      : outcome === 'duel_win'
        ? Math.max(npc.combat_stats.pot_reward ?? 0, Math.round(expGain * 0.65 * activePotMult))
        : Math.round(expGain * 0.45 * activePotMult);

  const skillGains: CombatGrowthSkillGain[] = [];
  if (quality > 0) {
    const postBattleExp = p.exp + expGain;
    const simLevels: Record<string, number> = {};
    const getSimLv = (sid: string): number => simLevels[sid] ?? p.skills[sid]?.level ?? 0;

    const candidates: Array<[string, SkillDef, number]> = [];
    let nbForceUses = 0;
    for (const [skillId, uses] of Object.entries(t.usedSkills)) {
      if (uses <= 0) continue;
      const def = reg.getSkill(skillId);
      const learned = p.skills[skillId];
      if (def && learned && learned.level >= 1 && def.slot_category !== 'knowledge') {
        candidates.push([skillId, def, uses]);
        if (!def.is_basic && def.slot_category === 'force') nbForceUses += uses;
      }
    }
    candidates.sort(
      (a, b) =>
        (a[1].is_basic === b[1].is_basic ? 0 : a[1].is_basic ? -1 : 1) ||
        b[2] - a[2] ||
        a[0].localeCompare(b[0]),
    );

    const intFactor = 0.75 + derived.int / 40;
    const maxSkillLv = reg.balance.character.max_skill_level;
    const fpSpent = t.fpSpent ?? 0;
    const fpUses = fpSpent > 0 && p.maxfp > 0 ? Math.min(12, Math.floor((fpSpent * 16) / Math.max(400, p.maxfp))) : 0;
    const fightBonus = 0.4 * overDmgFrac + 0.18 * sEnd;

    for (const [skillId, def, uses] of candidates) {
      const learned = p.skills[skillId];
      if (!learned) continue;
      const oldLevel = getSimLv(skillId);
      const curProg = learned.progress;
      const threshold = computeSkillUpgradeThreshold(oldLevel);
      const rSk = enemyRating / Math.max(5, oldLevel);
      const isGmSk = enemyRating >= 200 && oldLevel > enemyRating;
      const mSk = rSk >= 1 ? Math.min(1.6, 1 + 0.45 * (rSk - 1)) : isGmSk ? gmFloor(rSk) : Math.max(0.05, rSk * rSk);
      const uG = isGmSk ? 1 : clamp01((rSk - 0.5) * 3);
      const uG2 = uG * uG;
      const roleW = def.is_basic
        ? 0.65
        : def.slot_category === 'force'
          ? 0.85
          : def.slot_category === 'dodge' || def.slot_category === 'parry'
            ? 0.75
            : 1;
      const lScale = 1 + Math.max(0, threshold / 961 - 1) * 0.52 * roleW * uG2;
      const fpShare = def.is_basic ? fpUses : Math.floor((fpUses * uses) / Math.max(1, nbForceUses));
      const uRaw = uses + (def.slot_category === 'force' && oldLevel > 30 ? Math.min(uses, fpShare) : 0);
      const uEff = uRaw <= 16 ? uRaw : 16 + Math.min(12, (uRaw - 16) * 0.4);
      const fightGate = oldLevel > 30 && (ratio >= 0.7 || isGmSk);
      const mFight = fightGate && t.playerActions >= 3 ? 1 + fightBonus * uG2 : 1;
      const rawG = Math.floor(uEff * 2.4 * intFactor * quality * mSk * lScale * mFight);
      const cap =
        tier === 'effort'
          ? fightGate && sEnd > 0
            ? Math.max(20, Math.floor(threshold * 0.008 * sEnd * uG2))
            : Math.max(4, Math.min(20, Math.floor(threshold * 0.08)))
          : Math.floor(threshold * 0.45) + 4;
      let baseGain = Math.min(cap, Math.max(rSk >= 0.5 ? 1 : 0, rawG));
      if (baseGain > 0 && hasCrossSectCatchup(p, def, oldLevel, reg)) {
        baseGain = Math.min(cap, Math.floor((baseGain * 135) / 100));
      }
      const gain = mode === 'spar' && sparFamiliar ? Math.floor(baseGain * SPAR_FAMILIARITY_SKILL_MULT) : baseGain;
      if (gain <= 0) continue;

      const capReason =
        oldLevel >= maxSkillLv
          ? '已满级'
          : !def.is_basic && Boolean(def.required_basic) && oldLevel >= getSimLv(def.required_basic ?? '')
            ? '已追平基本功'
            : postBattleExp < computeExpGateForSkillLevel(oldLevel)
              ? '经验不足'
              : undefined;

      let newLevel = oldLevel;
      let newProgress = curProg + gain;
      let leveledUp = false;
      let capped = false;
      let effectiveGain = gain;

      if (newProgress >= threshold) {
        if (!capReason) {
          newLevel = oldLevel + 1;
          newProgress = Math.min(newProgress - threshold, computeSkillUpgradeThreshold(newLevel) - 1);
          leveledUp = true;
          simLevels[skillId] = newLevel;
        } else {
          newProgress = threshold - 1;
          capped = true;
          effectiveGain = Math.max(0, newProgress - curProg);
        }
      }

      if (leveledUp || effectiveGain > 0) {
        skillGains.push({
          skillId,
          skillName: def.name,
          gain: effectiveGain,
          oldLevel,
          newLevel,
          newProgress,
          leveledUp,
          capped,
          ...(capped && capReason ? { capReason } : {}),
        });
      }
    }
  }

  let summaryText = '';
  if (tier !== 'none') {
    const displaySkills = [...skillGains].sort(
      (a, b) =>
        (b.leveledUp ? 1 : 0) - (a.leveledUp ? 1 : 0) ||
        b.gain - a.gain ||
        a.skillId.localeCompare(b.skillId),
    );
    const shownTokens = displaySkills
      .slice(0, 3)
      .map(
        (sk) =>
          `${sk.skillName} +${sk.gain}${sk.leveledUp ? `（突破 ${sk.newLevel} 级！）` : sk.capped ? '（已触上限）' : ''}`,
      );
    const skPart =
      shownTokens.length > 0
        ? ` · 武功进度：${shownTokens.join('、')}${displaySkills.length > 3 ? `等${displaySkills.length}门` : ''}`
        : '';
    const potPart = potGain > 0 ? ` · 潜能 +${potGain}` : '';
    const lead =
      tier === 'glancing'
        ? '过招擦伤未透甲，交手有所得'
        : tier === 'effort'
          ? '未能破开护体，过招亦有体悟'
          : '历练';
    const tagParts: string[] = [];
    if (tier === 'penetrated') tagParts.push(ratio >= 1 ? '越级破防' : '破防感悟');
    if (sparFamiliar) tagParts.push(tagParts.length === 0 ? '切磋·招路渐熟' : '招路渐熟');
    const tagStr = tagParts.length > 0 ? `（${tagParts.join('·')}）` : '';
    summaryText = `${lead}：实战经验 +${expGain}${potPart}${tagStr}${skPart}`;
  }

  return {
    outcome,
    mode,
    tier,
    playerRating,
    enemyRating,
    ratio,
    penetrated,
    sparFamiliar,
    expGain,
    potGain,
    skillGains,
    summaryText,
    shallowSuffix,
  };
}

/**
 * Single source of truth applying combat growth across all 6 combat exits.
 * For spar exits, MUST be invoked AFTER `restoreSparVitalsInPlace` so pre-spar vitals stay intact.
 */
export function applyCombatGrowthInPlace(
  state: GameState,
  npc: NpcDef,
  mode: 'spar' | 'duel',
  outcome: CombatGrowthOutcome,
  track: CombatGrowthTracker | undefined,
  enemyFullHp: number,
  reg: ContentRegistry,
  options?: CombatGrowthOptions,
): CombatGrowthSettlement {
  const settlement = computeCombatGrowthSettlement(
    state,
    npc,
    mode,
    outcome,
    track,
    enemyFullHp,
    reg,
    options,
  );

  const p = state.player;
  if (settlement.expGain > 0) p.exp += settlement.expGain;
  if (settlement.potGain > 0) p.potential += settlement.potGain;

  const hasSkillGains = settlement.skillGains.length > 0;
  const oldFullHp = hasSkillGains ? derivePlayerStats(p, reg).fullHp : p.fullHp;
  for (const sk of settlement.skillGains) {
    const learned = p.skills[sk.skillId];
    if (learned) {
      learned.level = sk.newLevel;
      learned.progress = sk.newProgress;
    }
  }

  if (mode === 'spar' && (settlement.expGain > 0 || hasSkillGains)) {
    (state.cooldowns ??= {})[`spar_fam_${npc.id}`] = state.virtualTimeSec + SPAR_FAMILIARITY_WINDOW_SEC;
  }

  if (settlement.expGain > 0 || settlement.potGain > 0 || hasSkillGains) {
    if (hasSkillGains) applyFullHpGrowth(state, oldFullHp, reg);
    syncPlayerDerivedCaps(state, reg);
  }

  return settlement;
}

function addSlotUseWeights(
  track: CombatGrowthTracker,
  slot: EffectiveSlotSkill,
  activeW: number,
  basicW: number,
): void {
  const activeId = slot.activeSkill?.id;
  const basicId = slot.basicSkill?.id;
  addSkillUseWeight(track, activeId, activeW);
  if (basicId && basicId !== activeId) addSkillUseWeight(track, basicId, basicW);
}

function addForceUseWeight(track: CombatGrowthTracker, forceSlot: EffectiveSlotSkill, fpSpent: number): void {
  if (fpSpent <= 0) return;
  track.fpSpent = (track.fpSpent ?? 0) + fpSpent;
  if (forceSlot.activeSkill?.id) addSlotUseWeights(track, forceSlot, 1, 1);
  else addSkillUseWeight(track, forceSlot.basicSkill?.id, 1);
}

function recordPlayerNormalAttackSkills(
  c: ActiveCombatState,
  playerEff: CombatEffectivePlayerProfile,
  fpSpent: number,
): void {
  const track = ensureCombatGrowthTracker(c);
  track.playerActions += 1;
  addSlotUseWeights(track, playerEff.attackSlot, 2, 1);
  addForceUseWeight(track, playerEff.derived.slots.force, fpSpent);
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
  if (outcome === 'dodge') {
    addSlotUseWeights(track, playerEff.derived.slots.dodge, 2, 1);
  } else if (outcome === 'parry') {
    addSlotUseWeights(track, playerEff.parrySlot, 2, 1);
  } else {
    addSkillUseWeight(track, playerEff.derived.slots.dodge.activeSkill?.id, 1);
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

export function summarizeCombatStatuses(
  statuses: readonly CombatStatusEntry[] | undefined,
  side: 'player' | 'enemy',
): CombatStatusSummary {
  const s = { atk: 0, pdef: 0, hit: 0, str: 0, agi: 0 };
  let posEva = 0;
  let negEva = 0;
  let phantomEvaBonus = 0;
  let disarmed = false;
  let poisonDamagePerRound = 0;

  for (const st of statuses ?? []) {
    if (st.side !== side || st.remainingRounds <= 0) continue;
    if (st.kind === 'phantom_dodge') {
      phantomEvaBonus += Math.max(30, st.delta);
    } else if (st.kind === 'disarm') {
      disarmed = true;
    } else if (st.kind === 'poison') {
      poisonDamagePerRound += Math.max(1, st.delta);
    } else if (st.kind === 'eva') {
      if (st.delta > 0) posEva += st.delta;
      else negEva += st.delta;
    } else {
      s[st.kind] += st.delta;
    }
  }

  return {
    atkDelta: s.atk,
    pdefDelta: s.pdef > 0 ? Math.min(MAX_STATUS_PDEF_BUFF, s.pdef) : s.pdef,
    hitDelta: s.hit,
    evaDelta: Math.min(MAX_STATUS_EVA_BUFF, posEva + phantomEvaBonus) + negEva,
    strDelta: s.str,
    agiDelta: s.agi,
    phantomDodge: phantomEvaBonus > 0,
    phantomEvaBonus,
    disarmed,
    poisonDamagePerRound,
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

export function resolveCombatEffectivePlayerProfile(
  state: GameState,
  reg: ContentRegistry,
): CombatEffectivePlayerProfile {
  const derived = derivePlayerStats(state.player, reg);
  const status = summarizeCombatStatuses(state.activeCombat?.activeStatuses, 'player');
  const disarmActive = status.disarmed && derived.hasWeapon;
  const ws = disarmActive ? derived.weaponItem?.equip_stats : undefined;
  const attackSlot = disarmActive
    ? resolveEffectiveSlotSkill(state.player, 'unarmed', reg, null)
    : derived.attackSlot;
  const parrySlot = disarmActive
    ? resolveEffectiveSlotSkill(state.player, 'parry', reg, null, attackSlot.activeSkill)
    : derived.slots.parry;

  return {
    derived,
    status,
    disarmed: status.disarmed,
    hasWeapon: disarmActive ? false : derived.hasWeapon,
    weaponItem: disarmActive ? null : derived.weaponItem,
    weaponType: disarmActive ? null : derived.weaponType,
    attackSlot,
    parrySlot,
    ...applyStatusStatDeltas(derived, ws, status),
    int: Math.max(1, derived.int - (ws?.int ?? 0)),
    damageCategory: disarmActive
      ? (attackSlot.activeSkill?.damage_category ?? 'blunt')
      : derived.damageCategory,
  };
}

export interface AvailableCombatActiveEntry {
  skill: SkillDef;
  move: SkillActiveMoveDef;
  blockedByDisarm: boolean;
}

/**
 * Single source of truth for collecting 3-slot martial active moves ([effectiveAttackSlot, dodge, force])
 * used identically by combat.ts, queries.ts, and auto.ts ([ENG-V100-05]).
 */
export function collectPlayerCombatActives(
  state: GameState,
  reg: ContentRegistry,
  effOverride?: CombatEffectivePlayerProfile,
): AvailableCombatActiveEntry[] {
  const eff = effOverride ?? resolveCombatEffectivePlayerProfile(state, reg);
  const seen = new Set<string>();
  const out: AvailableCombatActiveEntry[] = [];

  const pushSkillActives = (skill: SkillDef | null | undefined, blockedByDisarm: boolean): void => {
    if (!skill || skill.is_basic) return;
    for (const move of skill.actives) {
      if (move.kind !== 'martial') continue;
      if (seen.has(move.id)) continue;
      seen.add(move.id);
      out.push({ skill, move, blockedByDisarm });
    }
  };

  for (const sk of [eff.attackSlot.activeSkill, eff.derived.slots.dodge.activeSkill, eff.derived.slots.force.activeSkill]) {
    pushSkillActives(sk, false);
  }

  // When disarmed, surface equipped weapon skill moves as disabled so UI can show clear explanation
  if (eff.disarmed && eff.derived.hasWeapon) {
    pushSkillActives(eff.derived.slots.weapon.activeSkill, true);
  }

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

function formatStatusEntryLabel(st: CombatStatusEntry, enemyName: string): string {
  const m = COMBAT_STATUS_META[st.kind];
  return `${st.side === 'player' ? '自身' : enemyName}${st.delta >= 0 ? m[0] : (m[2] ?? m[0])}(${st.remainingRounds}合)`;
}

type StatusUpsertResult = 'applied' | 'refreshed' | 'ignored';

function upsertCombatStatus(
  c: ActiveCombatState,
  side: 'player' | 'enemy',
  kind: CombatStatusKind,
  delta: number,
  remainingRounds: number,
  sourceName?: string,
): StatusUpsertResult {
  if (!c.activeStatuses) c.activeStatuses = [];
  const safeDelta = kind === 'pdef' && delta > 0 ? Math.min(MAX_STATUS_PDEF_BUFF, delta) : delta;
  const id = `${side}:${kind}${safeDelta < 0 ? ':neg' : ''}`;
  const existing = c.activeStatuses.find((s) => s.id === id);
  if (!existing) {
    c.activeStatuses.push({
      id,
      side,
      kind,
      delta: safeDelta,
      remainingRounds,
      ...(sourceName ? { sourceName } : {}),
    });
    return 'applied';
  }
  const newAbs = Math.abs(safeDelta);
  const oldAbs = Math.abs(existing.delta);
  if (existing.remainingRounds <= 0 || newAbs > oldAbs) {
    existing.delta = safeDelta;
    existing.remainingRounds = remainingRounds;
    if (sourceName) existing.sourceName = sourceName;
    return 'applied';
  }
  if (newAbs === oldAbs && remainingRounds > existing.remainingRounds) {
    existing.remainingRounds = remainingRounds;
    if (sourceName) existing.sourceName = sourceName;
    return 'refreshed';
  }
  return 'ignored';
}

type StatusTimingMode = 'enemy_turn' | 'player_consumes_turn' | 'player_free_turn';

function applyStatusEffectsInPlace(
  state: GameState,
  effects: readonly ActiveStatusEffectDef[] | undefined,
  casterSide: 'player' | 'enemy',
  landedDirectHit: boolean,
  sourceName: string,
  timingMode: StatusTimingMode,
  enemyFullHp: number,
  playerFullHp: number,
): string[] {
  const c = state.activeCombat;
  if (!c || !effects || effects.length === 0) return [];
  const notes: string[] = [];

  for (const eff of effects) {
    // Parry / dodge redline: enemy-targeted statuses NEVER proc unless a direct hit landed!
    if (eff.target === 'enemy' && !landedDirectHit) {
      continue;
    }
    if (eff.chance !== undefined && eff.chance < 1 && rollFloat(state) > eff.chance) continue;
    const affectedSide: 'player' | 'enemy' =
      eff.target === 'self' ? casterSide : casterSide === 'player' ? 'enemy' : 'player';
    const targetFullHp = affectedSide === 'player' ? playerFullHp : enemyFullHp;

    let delta = eff.delta ?? 0;
    if (eff.kind === 'poison' && delta <= 0) {
      delta = Math.max(10, Math.floor(targetFullHp * 0.05));
    } else if (eff.kind === 'phantom_dodge' && delta <= 0) {
      delta = 35;
    } else if (eff.kind === 'pdef' && delta > MAX_STATUS_PDEF_BUFF) {
      delta = MAX_STATUS_PDEF_BUFF;
    }

    // [V100-WA-D1-02] Precise end-of-round decrement compensation:
    // - enemy_turn: +1 for non-poison statuses (enemy acts right before bookkeeping); poison ticks at end of same round (+0).
    // - player_free_turn: +0 (player still attacks this round).
    // - player_consumes_turn: +1 ONLY for next-turn-only effects (player offensive buffs & enemy defense debuffs);
    //   defensive buffs (pdef/eva/phantom_dodge) and same-round enemy debuffs (disarm/poison/atk/hit/str/agi) already apply this round (+0).
    const extraRound =
      timingMode === 'enemy_turn'
        ? eff.kind === 'poison'
          ? 0
          : 1
        : timingMode === 'player_consumes_turn' &&
            ((affectedSide === 'player' && delta > 0 && 'atk hit str agi'.split(' ').includes(eff.kind)) ||
              (affectedSide === 'enemy' && delta < 0 && (eff.kind === 'pdef' || eff.kind === 'eva')))
          ? 1
          : 0;

    const rounds = Math.max(1, eff.duration_rounds) + extraRound;
    if (upsertCombatStatus(c, affectedSide, eff.kind, delta, rounds, sourceName) === 'ignored') {
      continue;
    }

    const who = affectedSide === 'player' ? '己方' : '敌方';
    const dur = eff.duration_rounds;
    const dStr = delta >= 0 ? `+${delta}` : String(delta);
    const note =
      eff.kind === 'disarm'
        ? `缴械 ${dur} 合`
        : eff.kind === 'phantom_dodge'
          ? `残影(高闪避) ${dur} 合`
          : eff.kind === 'poison'
            ? `中毒(${delta}/合·${dur}合)`
            : `${eff.kind === 'pdef' ? (delta >= 0 ? '加防' : '破防') : eff.kind === 'atk' ? (delta >= 0 ? '加攻' : '降攻') : COMBAT_STATUS_META[eff.kind][1]}${dStr}(${dur}合)`;
    notes.push(`${who}${note}`);
  }
  return notes;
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

function advancePostCombatTime(state: GameState, reg: ContentRegistry): void {
  advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
}

function stunKey<S extends 'StunRounds' | 'StunFromTarget' | 'StunImmunityRounds'>(
  isP: boolean,
  s: S,
): `${'player' | 'enemy'}${S}` {
  return `${isP ? 'player' : 'enemy'}${s}`;
}

function applyMoveStatusesAndStuns(
  state: GameState,
  move: SkillActiveMoveDef,
  casterSide: 'player' | 'enemy',
  landedDirectHit: boolean,
  timingMode: StatusTimingMode,
  enemyFullHp: number,
  playerFullHp: number,
  prefixNotes: readonly string[],
): string[] {
  const c = state.activeCombat;
  const notes = [
    ...prefixNotes,
    ...applyStatusEffectsInPlace(
      state,
      move.status_effects,
      casterSide,
      landedDirectHit,
      move.name,
      timingMode,
      enemyFullHp,
      playerFullHp,
    ),
  ];
  if (!c) return notes;
  const isEnemy = casterSide === 'enemy';
  if (landedDirectHit && move.target_stun_rounds && move.target_stun_rounds > 0) {
    const who = isEnemy ? '你' : '敌';
    const stK = stunKey(isEnemy, 'StunRounds');
    const frK = stunKey(isEnemy, 'StunFromTarget');
    const imK = stunKey(isEnemy, 'StunImmunityRounds');
    if (c[stK] > 0) notes.push(`${who}已定身，未再续期`);
    else if ((c[imK] ?? 0) > 0) notes.push(`${who}气机回稳，暂免定身`);
    else {
      c[stK] = move.target_stun_rounds;
      c[frK] = true;
      notes.push(`${isEnemy ? '你被定身' : '敌定身'} ${move.target_stun_rounds} 合`);
    }
  }
  if (move.self_stun_rounds > 0) {
    const selfK = stunKey(!isEnemy, 'StunRounds');
    c[selfK] = Math.max(c[selfK], move.self_stun_rounds);
    notes.push(`${isEnemy ? '敌自' : '自身'}定身 ${move.self_stun_rounds} 合`);
  }
  return notes;
}

function appendGrowthText(baseMsg: string, growth: CombatGrowthSettlement, allowShallow = false): string {
  if (growth.summaryText) return `${baseMsg}\n${growth.summaryText}`;
  return allowShallow && growth.shallowSuffix ? `${baseMsg}（过招未深，未获历练）` : baseMsg;
}

function finishCombatExitGrowth(
  state: GameState,
  npc: NpcDef,
  outcome: CombatGrowthOutcome,
  c: ActiveCombatState,
  reg: ContentRegistry,
): CombatGrowthSettlement {
  const { mode, preSpar, growthTrack, enemyFullHp } = c;
  const preTime = state.virtualTimeSec;
  state.activeCombat = null;
  if (mode === 'spar') restoreSparVitalsInPlace(state, preSpar, reg);
  advancePostCombatTime(state, reg);
  return applyCombatGrowthInPlace(
    state,
    npc,
    mode,
    outcome,
    growthTrack,
    enemyFullHp,
    reg,
    mode === 'spar' ? { familiarityCheckTimeSec: preTime } : undefined,
  );
}

function formatProseTemplate(
  template: string,
  actor: string,
  target: string,
  part: string,
  weapon: string,
  moveName = '',
): string {
  return template
    .replaceAll('{attacker}', actor)
    .replaceAll('{actor}', actor)
    .replaceAll('{target}', target)
    .replaceAll('{part}', part)
    .replaceAll('{weapon}', weapon)
    .replaceAll('{move}', moveName);
}

function getInjuryText(hp: number, fullHp: number, reg: ContentRegistry): string {
  const levels = reg.realms.injury_levels;
  if (levels.length === 0) return '气息尚稳';
  const idx = clampInt(computeInjuryTierIndex(hp, fullHp), 0, levels.length - 1);
  return levels[idx]?.external_desc ?? '气息尚稳';
}

function getDamageProse(
  damage: number,
  category: DamageCategory,
  reg: ContentRegistry,
): [word: string, prose: string] {
  const list = reg.realms.damage_words[category] ?? reg.realms.damage_words.generic ?? [];
  const entry = list[clampInt(computeDamageProseTierIndex(damage), 0, Math.max(0, list.length - 1))];
  return [entry?.word ?? '一击', entry?.prose ?? '击中要害'];
}

function buildFrameSnapshot(
  state: GameState,
  enemyName: string,
  reg: ContentRegistry,
): CombatFrameSnapshot {
  const p = state.player;
  const c = state.activeCombat;
  const enemyHp = c?.enemyHp ?? 0;
  const enemyMaxHp = c?.enemyMaxHp ?? 1;
  const enemyFullHp = c?.enemyFullHp ?? 1;
  const labels: string[] = [];
  const pushStun = (prefix: string, stun: number, imm: number): void => {
    if (stun > 0) labels.push(`${prefix}定身(${stun}合)`);
    else if (imm > 0) labels.push(`${prefix}回稳(${imm}合)`);
  };
  if (c) {
    pushStun('自身', c.playerStunRounds, c.playerStunImmunityRounds ?? 0);
    pushStun(enemyName, c.enemyStunRounds, c.enemyStunImmunityRounds ?? 0);
    for (const st of c.activeStatuses ?? []) {
      if (st.remainingRounds > 0) labels.push(formatStatusEntryLabel(st, enemyName));
    }
  }
  return {
    actorHp: p.hp,
    actorMaxHp: p.maxhp,
    actorFullHp: p.fullHp,
    actorFp: p.fp,
    actorMaxFp: p.maxfp,
    actorMp: p.mp,
    actorMaxMp: p.maxmp,
    targetHp: enemyHp,
    targetMaxHp: enemyMaxHp,
    targetFullHp: enemyFullHp,
    targetInjuryText: getInjuryText(enemyHp, enemyFullHp, reg),
    activeStatusLabels: labels,
  };
}

export function buildKillConfirmSpec(state: GameState, npc: NpcDef): ConfirmSpec {
  const rawDelta = Math.trunc(npc.kill_morals_delta);
  const actualDelta = computeKillMoralsDelta(state.player.morals, rawDelta);
  const tail = '将永久离场，是否确认痛下杀手？';
  const warningText =
    rawDelta < 0
      ? `斩杀正道人物【${npc.name}】将折损侠义（道德 ${actualDelta}），且其人${tail}`
      : rawDelta > 0
        ? actualDelta > 0
          ? `斩杀恶徒【${npc.name}】属除暴安良（道德 +${actualDelta}），但其人${tail}`
          : `你已身入邪道，斩杀【${npc.name}】不再增进侠义（道德 +0），且其人${tail}`
        : `【${npc.name}】乃江湖中立之辈，斩杀不影响道德（道德 +0），但${tail}`;

  return { warningText, confirmLabel: '确认痛下杀手', cancelLabel: '手下留情', cooldownMs: 400 };
}

export function buildPostCombatChoiceBlock(
  state: GameState,
  npc: NpcDef,
): TextBlock {
  const spans: TextSpan[] = [
    {
      kind: 'plain',
      text: `【${npc.name}】踉跄倒地，已无还手之力。你凝视着对方，决断其生死：`,
    },
    {
      kind: 'entity_link',
      text: '［饶他一命］',
      command: { type: 'COMBAT_POST_CHOICE', decision: 'spare' },
    },
    { kind: 'plain', text: '　' },
    {
      kind: 'warning',
      text: '［痛下杀手］',
      command: { type: 'COMBAT_POST_CHOICE', decision: 'kill' },
      confirmSpec: buildKillConfirmSpec(state, npc),
      meta: { severity: 'danger' },
    },
  ];
  return createTextBlock(state, 'prompt_choices', spans);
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

function fmtHpRem(hp: number, max: number, full: number): string {
  return `${hp}/${max}${max < full ? `，满${full}` : ''}`;
}

function fmtTargetHp(state: GameState, c: ActiveCombatState, isEnemyTarget: boolean): string {
  return isEnemyTarget
    ? fmtHpRem(c.enemyHp, c.enemyMaxHp, c.enemyFullHp)
    : fmtHpRem(state.player.hp, state.player.maxhp, state.player.fullHp);
}

function fmtMeta(parts: readonly string[]): string {
  return parts.length > 0 ? `（${parts.join(' · ')}）` : '';
}

function fpTag(isP: boolean, fp: number): string[] {
  return fp > 0 ? [`${isP ? '你' : '敌'}耗内 ${fp}`] : [];
}

function emitStunTurn(
  state: GameState,
  enemyName: string,
  reg: ContentRegistry,
  side: 'player' | 'enemy',
  openKind: 'emphasis' | 'warning',
  openText: string,
  impactText: string,
  blocks: TextBlock[],
  events: GameEvent[],
): void {
  blocks.push(
    makeCombatTurnBlock(state, enemyName, reg, [
      { beatKind: 'opening', spans: [{ kind: openKind, text: openText }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: [{ kind: 'plain', text: impactText }] },
    ]),
  );
  pushCombatTurnEvent(events, side, 'stunned');
}

function makeCombatTurnBlock(
  state: GameState,
  enemyName: string,
  reg: ContentRegistry,
  beats: CombatBeat[],
  frame?: CombatFrameSnapshot,
): TextBlock {
  return createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
    beats,
    frameSnapshot: frame ?? buildFrameSnapshot(state, enemyName, reg),
  });
}

function makeThreeBeatTurnBlock(
  state: GameState,
  enemyName: string,
  reg: ContentRegistry,
  headerText: string,
  exchangeText: string,
  impactSpans: TextSpan[],
  frame?: CombatFrameSnapshot,
): TextBlock {
  return makeCombatTurnBlock(
    state,
    enemyName,
    reg,
    [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
      { beatKind: 'exchange', spans: [{ kind: 'plain', text: exchangeText }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: impactSpans },
    ],
    frame,
  );
}

export function computeActualSelfHpCost(curHp: number, fullHp: number, pct?: number): number {
  if (!pct || pct <= 0) return 0;
  const hpCost = Math.floor(fullHp * pct);
  return hpCost > 0 ? clampInt(curHp - 1, 0, hpCost) : 0;
}

function joinBeatSpansWithNewlines(beats: CombatBeat[]): TextSpan[] {
  return beats.flatMap((b, i) => (i > 0 ? [{ kind: 'plain' as const, text: '\n' }, ...b.spans] : b.spans));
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
  notes: string[],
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
  return formatProseTemplate(rollPick(state, pool) ?? fallback, aName, tName, bodyPart, wpn);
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
    '{attacker}身形微动，挥动{weapon}直取{target}的{part}。';
  const openingProse = formatProseTemplate(openingRaw, aName, tName, bodyPart, wpn, move?.name ?? '');

  const wHit = Math.max(1, 10 * ap);
  const wDodge = Math.floor(Math.max(0, 3 * dp) * (t.status.phantomDodge ? 1.5 : 1));
  const wParry = Math.max(0, 2 * pp);
  const rollVal = rollInt(state, Math.max(1, wHit + wDodge + wParry));

  if (rollVal < wDodge) {
    return [
      'dodge',
      bodyPart,
      openingProse,
      pickFormattedDefenseProse(state, dSk?.dodge_prose, reg.realms.dodge_prose, '{target}足尖轻点，险险避开了这一招。', aName, tName, bodyPart, wpn),
      '',
      '',
      0,
      0,
      0,
      [],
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
    const parryText = pickFormattedDefenseProse(state, pSk?.parry_prose, reg.realms.parry_prose, '{target}沉肩架住来势，将这一击稳稳化开。', aName, tName, bodyPart, wpn);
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

    return ['parry', bodyPart, openingProse, parryText, '', '', chipDamage, 0, parryFpSpent, []];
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

  const hitEffectNotes: string[] = [];
  const fpDrain = move?.fp_drain ?? 0;
  const activeLifesteal = move?.lifesteal_pct ?? 0;
  const tryHeal = (cur: number, max: number, ratio: number, label: string): number => {
    if (ratio <= 0 || cur >= max) return cur;
    const heal = Math.min(max - cur, Math.max(1, Math.floor(totalDamage * ratio)));
    if (heal > 0) hitEffectNotes.push(`${label} +${heal}`);
    return cur + heal;
  };
  const drainTargetFp = (curFp: number, label: string): number => {
    const drained = fpDrain > 0 && curFp > 0 ? Math.min(curFp, fpDrain) : 0;
    if (drained > 0) hitEffectNotes.push(`${label} ${drained}`);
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

    c.enemyFp = drainTargetFp(c.enemyFp, '扣敌内力');
    p.hp = tryHeal(p.hp, p.maxhp, activeLifesteal, '回血');
    if (!move && playerEff.derived.passiveLifestealRatio > 0) {
      p.hp = tryHeal(p.hp, p.maxhp, Math.min(0.3, playerEff.derived.passiveLifestealRatio), '吸血');
    }
    const customSpec = !playerEff.disarmed && playerEff.weaponItem?.id === CUSTOM_WEAPON_ITEM_ID ? p.customWeapon : null;
    if (customSpec) {
      if (customSpec.infixKind === 'guiyuan' && p.maxfp > 0) {
        const gain = clampInt(p.maxfp - p.fp, 0, customSpec.infixValue);
        if (gain > 0) {
          p.fp += gain;
          hitEffectNotes.push(`归元回内 +${gain}`);
        }
      } else if (
        customSpec.infixKind === 'handu' &&
        rollFloat(state) < 0.35 &&
        upsertCombatStatus(c, 'enemy', 'poison', customSpec.infixValue, 2, '寒毒') !== 'ignored'
      ) {
        hitEffectNotes.push(`寒毒蚀体(${customSpec.infixValue}/合)`);
      }
    }
  } else {
    c.enemyFp = Math.max(0, c.enemyFp - dmgRes.fpSpent);
    p.maxhp = Math.max(1, p.maxhp - internalInjury);
    p.hp = clampInt(p.hp - totalDamage, 0, p.maxhp);
    p.fp = drainTargetFp(p.fp, '被扣内力');
    c.enemyHp = tryHeal(c.enemyHp, c.enemyMaxHp, activeLifesteal, '敌回血');
  }

  const [dmgWord, dmgProse] = getDamageProse(totalDamage, dmgCat, reg);
  return [
    move ? 'special' : 'hit',
    bodyPart,
    openingProse,
    '',
    dmgWord,
    formatProseTemplate(dmgProse, aName, tName, bodyPart, wpn, move?.name ?? ''),
    totalDamage,
    internalInjury,
    dmgRes.fpSpent,
    hitEffectNotes,
  ];
}

function executeSingleStrike(
  state: GameState,
  ctx: StrikeCtx,
  reg: ContentRegistry,
  extraFpSpent = 0,
  extraNotes: readonly string[] = [],
  afterStrike?: (landedHit: boolean) => string[],
): [outcome: 'hit' | 'dodge' | 'parry' | 'special', hpDamage: number, internalInjury: number, fpSpent: number, block: TextBlock] {
  const [isP, npc, c, playerEff, enemyEff, atkSk, , , move] = ctx;
  const [out, , open, miss, word, dmgProse, dmg, inj, fp, notes] = resolveSingleStrikeCore(state, ctx, reg);
  const aName = isP ? '你' : npc.name;
  const tName = isP ? npc.name : '你';
  const landedDirectHit = out === 'hit' || out === 'special';
  const stunNotes = [...notes, ...(afterStrike ? afterStrike(landedDirectHit) : []), ...extraNotes];
  if (!isP) tickStunImmunity(c, true);
  const totalFpSpent = fp + extraFpSpent;
  const skillLabel = atkSk?.name ?? ((isP ? playerEff : enemyEff).hasWeapon ? '兵刃' : '拳脚');
  const headerText = move
    ? `【${aName} → ${tName}】绝招·${skillLabel}「${move.name}」`
    : `【${aName} → ${tName}】${skillLabel}`;

  const frame = buildFrameSnapshot(state, npc.name, reg);

  if (out === 'dodge') {
    const impactText = `└ ${tName}：轻功闪避，未受损伤${fmtMeta([...fpTag(isP, totalFpSpent), ...stunNotes])}`;
    const block = makeThreeBeatTurnBlock(state, npc.name, reg, headerText, `${open}${miss}`, [{ kind: 'plain', text: impactText }], frame);
    pushRecentLog(state, `${headerText} ${miss}`);
    return ['dodge', 0, 0, 0, block];
  }

  const isPlayerHit = !isP;
  const isParry = out === 'parry';
  const mainText = isParry
    ? `${isPlayerHit ? '└ 【你】' : `└ ${tName}：`}招架卸力，仍受余震：气血 -${dmg}`
    : `${isPlayerHit ? '└ 【你】受创：' : `└ ${tName}：`}气血 -${dmg}${inj > 0 ? ` · 血上限 -${inj}（内伤）` : ''}`;

  const metaParts = [`剩 ${fmtTargetHp(state, c, isP)}`, ...fpTag(isP, totalFpSpent), ...stunNotes];
  const exchangeText = isParry ? `${open}${miss}` : `${open}${dmgProse}（${word}）！`;
  const block = makeThreeBeatTurnBlock(
    state,
    npc.name,
    reg,
    headerText,
    exchangeText,
    [
      { kind: isPlayerHit ? 'damage' : 'accent', text: mainText },
      { kind: 'plain', text: fmtMeta(metaParts) },
    ],
    frame,
  );
  pushRecentLog(state, `${headerText} ${mainText}`);
  return [out, dmg, isParry ? 0 : inj, fp, block];
}

interface EnemyCombatStatsResolved {
  hasWeapon: boolean;
  weaponName: string;
  attackSkill: SkillDef | null;
  attackEffLv: number;
  dodgeEffLv: number;
  parryEffLv: number;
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

function chooseEnemyAiActiveMove(
  state: GameState,
  npc: NpcDef,
  enemyEff: EnemyCombatStatsResolved,
): [SkillDef, SkillActiveMoveDef] | null {
  const aiProfile = npc.ai_profile ?? 'basic';
  const c = state.activeCombat;
  if (aiProfile === 'basic' || !c) return null;

  const isBoss = aiProfile === 'boss';
  const cs = npc.combat_stats;
  const seen = new Set<string>();
  const hasSt = (side: 'player' | 'enemy', kind: CombatStatusKind, delta = 0): boolean =>
    hasActiveCombatStatus(c.activeStatuses, side, kind, delta);
  const isLowHp = c.enemyHp < c.enemyFullHp * 0.5;
  let bestScore = -1;
  let bestPick: [SkillDef, SkillActiveMoveDef] | null = null;

  for (const sk of [enemyEff.attackSkill, enemyEff.dodgeSkill, enemyEff.forceSkill, enemyEff.parrySkill]) {
    if (!sk || sk.is_basic || (enemyEff.status.disarmed && sk.slot_category === 'weapon')) continue;
    const lv = cs.skill_levels[sk.id] ?? 0;
    for (const move of sk.actives) {
      if (
        move.kind !== 'martial' ||
        seen.has(move.id) ||
        lv < move.unlock_level ||
        (c.enemyCooldowns?.[move.id] ?? 0) > 0 ||
        c.enemyFp < move.fp_cost
      ) {
        continue;
      }
      seen.add(move.id);

      let score = move.hits === 0 ? 40 : move.hits * move.damage_multiplier * 60 + move.flat_damage_bonus;
      if (move.hits === 0) {
        if (
          !(move.status_effects ?? []).some(
            (se) => !hasSt(se.target === 'self' ? 'enemy' : 'player', se.kind, se.delta),
          )
        ) {
          continue;
        }
        score += isBoss ? 140 : 90;
      }
      if ((move.target_stun_rounds ?? 0) > 0 && c.playerStunRounds === 0 && (c.playerStunImmunityRounds ?? 0) === 0) {
        score += isBoss ? 120 : 80;
      }
      if ((move.ignore_pdef_pct ?? 0) > 0) score += isBoss ? 95 : 50;
      if ((move.status_effects ?? []).some((se) => se.target === 'enemy' && !hasSt('player', se.kind, se.delta))) {
        score += isBoss ? 85 : 55;
      }
      if (isBoss && isLowHp && move.hits >= 2) score += 110;
      if (score > bestScore || (score === bestScore && bestPick && move.id.localeCompare(bestPick[1].id) < 0)) {
        bestScore = score;
        bestPick = [sk, move];
      }
    }
  }

  if (!bestPick) return null;
  if (aiProfile === 'master' && rollFloat(state) > 0.55) return null;
  return bestPick;
}

function resolveEffectiveFpPlus(
  state: GameState,
  playerEff: CombatEffectivePlayerProfile,
  options?: CombatStrikeOptions,
): [number, string[]] {
  const maxAllowed = computeMaxFpPlus(state.player.maxfp, playerEff.derived.slots.force.effectiveLevel);
  const useOverride = options?.fpPlusOverride !== undefined;
  const effectiveFpPlus = useOverride
    ? clampInt(options.fpPlusOverride ?? 0, 0, maxAllowed)
    : state.player.fpPlus;
  return [effectiveFpPlus, useOverride && effectiveFpPlus > 0 ? [`自动加力 +${effectiveFpPlus}`] : []];
}

function runMultiHitLoop(
  state: GameState,
  totalHits: number,
  ctx: StrikeCtx,
  reg: ContentRegistry,
  events: GameEvent[],
): [
  landed: number,
  parry: number,
  dodge: number,
  attempted: number,
  hpDmg: number,
  inj: number,
  fpSpent: number,
  open: string,
  summaries: string[],
  notes: string[],
] {
  const [isPlayer, , c] = ctx;
  const actorSide = isPlayer ? 'player' : 'enemy';
  let landed = 0;
  let parry = 0;
  let dodge = 0;
  let attempted = 0;
  let hpDmg = 0;
  let inj = 0;
  let fpSpent = 0;
  let open = '';
  const summaries: string[] = [];
  const notes: string[] = [];

  for (let h = 0; h < totalHits; h += 1) {
    if (isPlayer ? c.enemyHp <= 0 : state.player.hp <= 0) break;
    const [out, part, cOpen, , word, , dmg, cInj, fp, cNotes] = resolveSingleStrikeCore(state, ctx, reg);
    attempted += 1;
    if (h === 0) open = cOpen;
    fpSpent += fp;
    notes.push(...cNotes);
    const pre = `第${h + 1}击`;
    if (out === 'hit' || out === 'special') {
      landed += 1;
      hpDmg += dmg;
      inj += cInj;
      summaries.push(
        `${pre}命中${isPlayer ? `${part}（${word}，-${dmg}${cInj > 0 ? `/血上限-${cInj}` : ''}）` : `（-${dmg}）`}`,
      );
    } else if (out === 'parry') {
      parry += 1;
      hpDmg += dmg;
      summaries.push(`${pre}${isPlayer ? `被招架（余震 -${dmg}）` : `招架（余震-${dmg}）`}`);
    } else {
      dodge += 1;
      summaries.push(`${pre}${isPlayer ? '被闪避' : '闪避'}`);
    }
    pushCombatTurnEvent(events, actorSide, out, dmg, cInj);
  }
  return [landed, parry, dodge, attempted, hpDmg, inj, fpSpent, open, summaries, notes];
}

function emitPostureTurn(
  state: GameState,
  npcName: string,
  reg: ContentRegistry,
  actor: 'player' | 'enemy',
  headerText: string,
  castProse: string,
  detailLine: string,
  blocks: TextBlock[],
  events: GameEvent[],
): void {
  blocks.push(
    makeCombatTurnBlock(state, npcName, reg, [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
      { beatKind: 'posture', applyFrameAtBeat: true, spans: [{ kind: 'plain', text: `${castProse}\n${detailLine}` }] },
    ]),
  );
  pushCombatTurnEvent(events, actor, 'special');
  pushRecentLog(state, `${headerText} ${detailLine}`);
}

function applyActiveMoveUpfrontCosts(
  state: GameState,
  c: ActiveCombatState,
  side: 'player' | 'enemy',
  move: SkillActiveMoveDef,
  fullHp: number,
  cdBonus: number,
): string[] {
  const isP = side === 'player';
  if (isP) state.player.fp -= move.fp_cost;
  else c.enemyFp = Math.max(0, c.enemyFp - move.fp_cost);
  const notes: string[] = [];
  const selfLoss = computeActualSelfHpCost(isP ? state.player.hp : c.enemyHp, fullHp, move.self_hp_cost_pct);
  if (selfLoss > 0) {
    if (isP) state.player.hp -= selfLoss;
    else c.enemyHp -= selfLoss;
    notes.push(`${isP ? '' : '敌'}自损气血 ${selfLoss}`);
  }
  if (move.cooldown_rounds > 0) {
    const cds = isP ? c.playerCooldowns : (c.enemyCooldowns ??= {});
    cds[move.id] = move.cooldown_rounds + cdBonus;
  }
  return notes;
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

function emitMultiHitActiveSummary(
  state: GameState,
  c: ActiveCombatState,
  isP: boolean,
  npcName: string,
  moveSkillName: string,
  move: SkillActiveMoveDef,
  totalHits: number,
  loopRes: ReturnType<typeof runMultiHitLoop>,
  postNotes: readonly string[],
  autoNotes: readonly string[],
  reg: ContentRegistry,
  blocks: TextBlock[],
): void {
  const [landed, parry, , attempted, hpDmg, inj, strikeFp, open, hitSums] = loopRes;
  const totalFpUsed = move.fp_cost + strikeFp;
  const headerText = `【${isP ? `你 → ${npcName}` : `${npcName} → 你`}】绝招·${moveSkillName}「${move.name}」（${totalHits}段）`;
  const exchangeText = `${open}\n· ${hitSums.join('；')}。`;
  const metaStr = fmtMeta([
    ...(hpDmg > 0 || !isP ? [`${isP ? '剩 ' : '你剩 '}${fmtTargetHp(state, c, isP)}`] : []),
    ...fpTag(isP, totalFpUsed),
    ...postNotes,
    ...autoNotes,
  ]);
  const parryTag = parry > 0 ? `（${isP ? '另' : ''}招架 ${parry} 招）` : '';
  const injTag = inj > 0 ? ` · 血上限 -${inj}（内伤）` : '';
  let impactSpans: TextSpan[];
  if (hpDmg > 0) {
    const mainText =
      landed > 0
        ? `${isP ? `└ 合计：${npcName} ` : '└ 【你】受创：'}连中 ${landed}/${attempted} 招${parryTag}，气血 -${hpDmg}${injTag}`
        : `${isP ? `└ 合计：${npcName} ` : '└ 【你】'}招架卸力 ${parry}/${attempted} 招，仍受余震${isP ? '' : '：'}气血 -${hpDmg}`;
    impactSpans = [
      { kind: isP ? 'accent' : 'damage', text: mainText },
      { kind: 'plain', text: metaStr },
    ];
  } else {
    impactSpans = isP
      ? [{ kind: 'plain', text: `└ 合计：${attempted} 招尽数落空，未伤及${npcName}${metaStr}` }]
      : [
          { kind: 'plain', text: `└ 【你】身法灵动，${attempted} 招尽数避过` },
          { kind: 'plain', text: metaStr },
        ];
  }
  blocks.push(makeThreeBeatTurnBlock(state, npcName, reg, headerText, exchangeText, impactSpans));
  pushRecentLog(state, `${headerText} ${isP ? '共损气血' : '气血'}-${hpDmg}`);
}

function executeActiveMoveInPlace(
  state: GameState,
  c: ActiveCombatState,
  side: 'player' | 'enemy',
  npc: NpcDef,
  skill: SkillDef,
  move: SkillActiveMoveDef,
  playerEff: CombatEffectivePlayerProfile,
  enemyEff: EnemyCombatStatsResolved,
  cdBonus: number,
  timingMode: StatusTimingMode,
  totalHits: number,
  reg: ContentRegistry,
  events: GameEvent[],
  blocks: TextBlock[],
  options?: CombatStrikeOptions,
): void {
  const isP = side === 'player';
  const selfHpNotes = applyActiveMoveUpfrontCosts(
    state,
    c,
    side,
    move,
    isP ? playerEff.derived.fullHp : c.enemyFullHp,
    cdBonus,
  );
  const applyPost = (landedAny: boolean, includeSelfHp = true): string[] =>
    applyMoveStatusesAndStuns(
      state,
      move,
      side,
      landedAny,
      timingMode,
      c.enemyFullHp,
      playerEff.derived.fullHp,
      includeSelfHp ? selfHpNotes : [],
    );

  if (totalHits === 0) {
    const statusNotes = applyPost(true, !isP);
    if (!isP) tickStunImmunity(c, true);
    const castProse = formatProseTemplate(
      move.cast_prose,
      isP ? '你' : npc.name,
      isP ? npc.name : '你',
      '周身',
      isP ? (playerEff.weaponItem?.name ?? '双掌') : enemyEff.weaponName,
      move.name,
    );
    const headerText = isP ? `【你】架势·${skill.name}「${move.name}」` : `【${npc.name}】运起架势·${skill.name}「${move.name}」`;
    let detail: string;
    if (isP) {
      const metaParts = [...fpTag(true, move.fp_cost), ...selfHpNotes, ...statusNotes];
      detail = `└ 效果：${metaParts.length > 0 ? metaParts.join(' · ') : '蓄势完毕'}`;
      recordPlayerSpecialSkills(c, skill, playerEff, move.fp_cost, reg, move.consumes_turn);
    } else {
      detail =
        statusNotes.length > 0
          ? `└ 效果：${statusNotes.join(' · ')}${move.fp_cost > 0 ? `（敌耗内 ${move.fp_cost}）` : ''}`
          : '└ 效果：真气运转就绪';
    }
    emitPostureTurn(state, npc.name, reg, side, headerText, castProse, detail, blocks, events);
    return;
  }

  const [effectiveFpPlus, autoNotes] = isP
    ? resolveEffectiveFpPlus(state, playerEff, options)
    : [c.enemyFpPlus, [] as string[]];
  const strikeCtx: StrikeCtx = [
    isP,
    npc,
    c,
    playerEff,
    enemyEff,
    skill,
    effectiveFpPlus,
    isP ? (skill.damage_category ?? playerEff.damageCategory) : enemyEff.damageCategory,
    move,
  ];

  if (totalHits === 1) {
    const [out, hpDmg, inj, fpSpent, block] = executeSingleStrike(
      state,
      strikeCtx,
      reg,
      move.fp_cost,
      autoNotes,
      (landedHit) => applyPost(landedHit),
    );
    if (isP) {
      recordPlayerSpecialSkills(c, skill, playerEff, move.fp_cost + fpSpent, reg);
    } else {
      recordPlayerDefenseSkills(c, playerEff, out);
    }
    blocks.push(block);
    pushCombatTurnEvent(events, side, out, hpDmg, inj);
    return;
  }

  const loopRes = runMultiHitLoop(state, totalHits, strikeCtx, reg, events);
  const [landed, parry, dodge, , , , strikeFp, , , hitNotes] = loopRes;
  const postNotes = [...hitNotes, ...applyPost(landed > 0)];
  if (!isP) tickStunImmunity(c, true);
  if (isP) {
    recordPlayerSpecialSkills(c, skill, playerEff, move.fp_cost + strikeFp, reg);
  } else {
    if (dodge > 0) recordPlayerDefenseSkills(c, playerEff, 'dodge');
    if (parry > 0) recordPlayerDefenseSkills(c, playerEff, 'parry');
    if (landed > 0 && dodge === 0 && parry === 0) recordPlayerDefenseSkills(c, playerEff, 'hit');
  }
  emitMultiHitActiveSummary(state, c, isP, npc.name, skill.name, move, totalHits, loopRes, postNotes, autoNotes, reg, blocks);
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
    ? `（悬赏目标已伏诛，请返回【${issuerName}】处领赏！）`
    : `悬赏目标已伏诛，请回【${issuerName}】处领赏（赏银 ${b.rewardGold} 两）！`;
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
    emitStunTurn(
      state,
      npc.name,
      reg,
      'enemy',
      'emphasis',
      `【${npc.name} · 身形受制】气机受封动弹不得，错失出手之机。`,
      `└ ${npc.name}：定身跳过本合（余 ${remStun} 合）`,
      blocks,
      events,
    );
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

  const [out, hpDmg, inj, , block] = executeSingleStrike(
    state,
    [false, npc, c, playerEff, enemyEff, enemyEff.attackSkill, c.enemyFpPlus, enemyEff.damageCategory],
    reg,
  );

  recordPlayerDefenseSkills(c, playerEff, out);
  blocks.push(block);
  pushCombatTurnEvent(events, 'enemy', out, hpDmg, inj);
}

function grantDuelRewardsInPlace(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
  events: GameEvent[],
): string[] {
  const summaries: string[] = [];
  const cs = npc.combat_stats;
  const override = (state.npcOverrides[npc.id] ??= {});
  override.defeatedCount = (override.defeatedCount ?? 0) + 1;

  if (cs.gold_drop && cs.gold_drop > 0) {
    state.player.gold += cs.gold_drop;
    summaries.push(`银两 +${cs.gold_drop}`);
  }

  for (const drop of npc.drops) {
    if (rollFloat(state) <= drop.chance) {
      const qty = drop.min + rollInt(state, Math.max(1, drop.max - drop.min + 1));
      const res = giveItemInPlace(state, drop.item_id, qty, reg);
      const itemName = reg.getItem(drop.item_id)?.name ?? drop.item_id;
      if (res.keyCollected) {
        summaries.push(`关键信物【${itemName}】`);
      } else if (res.added + res.toOverflow > 0) {
        summaries.push(`【${itemName}】×${res.added + res.toOverflow}`);
      }
      events.push({
        type: 'ITEM_CHANGED',
        itemId: drop.item_id,
        delta: res.added + res.toOverflow,
        toOverflow: res.toOverflow > 0,
      });
    }
  }
  syncPlayerDerivedCaps(state, reg);
  return summaries;
}

function restoreSparVitalsInPlace(
  state: GameState,
  preSpar: ActiveCombatState['preSpar'],
  reg: ContentRegistry,
): void {
  if (preSpar) {
    // U3: Exact assignment restore (NEVER Math.max) to block combat-inhale -> flee free HP exploit!
    state.player.maxhp = preSpar.maxhp;
    state.player.hp = preSpar.hp;
    state.player.fp = preSpar.fp;
    state.player.mp = preSpar.mp;
    if (preSpar.fpPlus !== undefined) {
      state.player.fpPlus = preSpar.fpPlus;
    }
  } else {
    state.player.hp = Math.max(1, state.player.hp);
  }
  syncPlayerDerivedCaps(state, reg);
}

function markTeacherGraduatedInPlace(state: GameState, npc: NpcDef, isSpar: boolean): string {
  if (state.player.teacherId !== npc.id || state.flags['flag_grad_cur']) return '';
  state.flags['flag_grad_cur'] = true;
  return `\n【出师印证】已${isSpar ? '切磋' : ''}胜过师尊【${npc.name}】出师，可升拜高师或改投他派！`;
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
): true {
  blocks.push(createNoticeBlock(state, msg, kind, meta));
  events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result, ...(killed !== undefined ? { killed } : {}) });
  pushRecentLog(state, msg);
  return true;
}

function checkAndResolveCombatEndInPlace(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
  events: GameEvent[],
  blocks: TextBlock[],
): boolean {
  const c = state.activeCombat;
  if (!c) return true;
  const p = state.player;

  // 1) Enemy defeated
  if (c.enemyHp <= 0) {
    if (c.mode === 'spar') {
      const override = (state.npcOverrides[npc.id] ??= {});
      override.defeatedCount = (override.defeatedCount ?? 0) + 1;
      const growth = finishCombatExitGrowth(state, npc, 'spar_win', c, reg);
      const msg = `${appendGrowthText(
        `切磋点到为止，你略胜【${npc.name}】一筹！双方收招抱拳，气血内力已如常复原（点到为止，不伤性命）。`,
        growth,
      )}${markTeacherGraduatedInPlace(state, npc, true)}`;
      return pushCombatEndedNotice(state, npc, blocks, events, msg, 'emphasis', 'spar_win');
    }

    p.hp = Math.max(1, p.hp);
    if (npc.killable) {
      c.phase = 'post_combat_choice';
      blocks.push(buildPostCombatChoiceBlock(state, npc));
      return true;
    }

    const rewards = grantDuelRewardsInPlace(state, npc, reg, events);
    const growth = finishCombatExitGrowth(state, npc, 'duel_win', c, reg);
    const rewardText = rewards.length > 0 ? `战利：${rewards.join('、')}。` : '';
    const msg = `${appendGrowthText(`你击败了【${npc.name}】，对方抱拳退走。${rewardText}${markActiveBountyCompletedSuffix(state, npc.id, reg, false)}`, growth)}${markTeacherGraduatedInPlace(state, npc, false)}`;
    return pushCombatEndedNotice(state, npc, blocks, events, msg, 'emphasis', 'victory', false);
  }

  // 2) Player defeated
  if (p.hp <= 0) {
    if (c.mode === 'spar') {
      const msg = appendGrowthText(
        `你在切磋中不敌【${npc.name}】，对方及时收势，双方点到为止，气血内力已如常复原（无死亡惩罚）。`,
        finishCombatExitGrowth(state, npc, 'spar_loss', c, reg),
      );
      return pushCombatEndedNotice(state, npc, blocks, events, msg, 'plain', 'spar_loss');
    }

    if (p.morals >= reg.balance.character.righteous_morals_threshold && npc.alignment === 'righteous') {
      p.hp = 1;
      const msg = appendGrowthText(
        `【${npc.name}】见你品行端正、重义守礼，手下留情未取你性命，你勉力撑起身子喘息。`,
        finishCombatExitGrowth(state, npc, 'defeat', c, reg),
      );
      return pushCombatEndedNotice(state, npc, blocks, events, msg, 'emphasis', 'defeat');
    }

    state.currentNodeId = state.homeNodeId;
    state.previousNodeId = null;
    markNodeVisited(state, state.homeNodeId);
    const growth = finishCombatExitGrowth(state, npc, 'defeat', c, reg);
    syncPlayerDerivedCaps(state, reg);
    p.maxhp = p.fullHp;
    p.hp = p.maxhp;
    const msg = appendGrowthText(
      `你眼前一黑，重伤昏迷。恍惚间魂游幽冥，幸得还阳苏醒于【${reg.getNode(state.homeNodeId)?.name ?? '家中'}】，气血内伤均已尽复。`,
      growth,
    );
    return pushCombatEndedNotice(state, npc, blocks, events, msg, 'warning', 'defeat', undefined, { severity: 'danger' });
  }

  return false;
}

function advanceRoundBookkeeping(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
  events: GameEvent[],
  blocks: TextBlock[],
  skipCooldownActiveId?: string,
): void {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return;

  // Tick poison DOTs before decrementing status durations
  if (c.activeStatuses?.length) {
    const p = state.player;
    const playerPoison = summarizeCombatStatuses(c.activeStatuses, 'player').poisonDamagePerRound;
    const enemyPoison = summarizeCombatStatuses(c.activeStatuses, 'enemy').poisonDamagePerRound;
    const poisonParts: string[] = [];

    if (enemyPoison > 0 && c.enemyHp > 0) {
      const actualPoison = Math.min(c.enemyHp, enemyPoison);
      c.enemyHp -= actualPoison;
      addTrackedDamage(c, actualPoison, false);
      poisonParts.push(`${npc.name}毒发气血 -${enemyPoison}（剩 ${c.enemyHp}/${c.enemyMaxHp}）`);
    }
    if (playerPoison > 0 && p.hp > 0) {
      p.hp = Math.max(0, p.hp - playerPoison);
      poisonParts.push(`【你】毒发气血 -${playerPoison}（剩 ${p.hp}/${p.maxhp}）`);
    }

    c.activeStatuses = c.activeStatuses.flatMap((st) =>
      st.remainingRounds > 1 ? [{ ...st, remainingRounds: st.remainingRounds - 1 }] : [],
    );

    if (poisonParts.length > 0) {
      const poisonText = `└ 毒素发作：${poisonParts.join(' · ')}`;
      blocks.push(
        createTextBlock(
          state,
          'combat_turn',
          [{ kind: playerPoison > 0 ? 'damage' : 'accent', text: poisonText }],
          { frameSnapshot: buildFrameSnapshot(state, npc.name, reg) },
        ),
      );
      pushRecentLog(state, poisonText);
      if (checkAndResolveCombatEndInPlace(state, npc, reg, events, blocks)) return;
    }
  }

  // Max rounds draw cap settles only after a full round (player + enemy + round-end poison) has completed.
  if (c.round >= reg.balance.combat.max_rounds_draw) {
    const wasSpar = c.mode === 'spar';
    const growth = finishCombatExitGrowth(state, npc, 'draw', c, reg);
    const baseMsg = `双方${wasSpar ? '切磋' : '大战'}逾 ${reg.balance.combat.max_rounds_draw} 合仍难分高下，各自收招作罢${wasSpar ? '，气血内力已如常复原' : ''}。`;
    pushCombatEndedNotice(state, npc, blocks, events, appendGrowthText(baseMsg, growth, true), 'plain', 'fled');
    return;
  }

  c.round += 1;
  c.turn = 'player';
  c.usedItemThisRound = false;
  c.switchedSkillThisRound = false;
  const tickCooldowns = (cds: Record<string, number> | undefined, skip?: string): void => {
    for (const key in cds) {
      if (key !== skip && (cds[key] ?? 0) > 0) cds[key] = cds[key]! - 1;
    }
  };
  tickCooldowns(c.playerCooldowns, skipCooldownActiveId);
  tickCooldowns(c.enemyCooldowns);
}

export function startCombatInPlace(
  state: GameState,
  npcId: string,
  mode: 'spar' | 'duel',
  reg: ContentRegistry,
): CombatActionOutcome {
  if (state.activeCombat) return rejectCombat('你已在战斗之中。');
  const npc = resolveCombatNpc(state, npcId, reg);
  if (!npc) return rejectCombat('目标人物不存在。');
  if (isNpcKilled(state, npcId)) return rejectCombat(`【${npc.name}】早已身故，只余一具白骨。`);
  if (mode === 'spar' && npc.can_spar === false) {
    return rejectCombat(`【${npc.name}】拒绝切磋，仅能生死相搏。`);
  }

  // Close active dialogue when entering combat and ensure vitals are synced before snapshotting preSpar
  state.activeDialogue = null;
  syncPlayerDerivedCaps(state, reg);

  const playerFirst = rollInt(state, 2) === 0;
  const cs = npc.combat_stats;

  state.activeCombat = {
    enemyId: npc.id,
    mode,
    round: 1,
    turn: playerFirst ? 'player' : 'enemy',
    phase: 'active',
    enemyHp: cs.hp,
    enemyMaxHp: cs.maxhp,
    enemyFullHp: cs.full_hp,
    enemyFp: cs.fp,
    enemyMaxFp: cs.maxfp,
    enemyFpPlus: cs.fp_plus,
    playerStunRounds: 0,
    enemyStunRounds: 0,
    playerCooldowns: {},
    escapeFailCount: 0,
    usedItemThisRound: false,
    switchedSkillThisRound: false,
    growthTrack: createEmptyCombatGrowthTracker(),
    ...(mode === 'spar'
      ? {
          preSpar: {
            hp: state.player.hp,
            maxhp: state.player.maxhp,
            fp: state.player.fp,
            mp: state.player.mp,
            fpPlus: state.player.fpPlus,
          },
        }
      : {}),
  };

  const events: GameEvent[] = [
    { type: 'COMBAT_STARTED', enemyId: npc.id, enemyName: npc.name, mode, playerFirst },
  ];
  const modeLabel = mode === 'spar' ? '切磋较技' : '生死相搏';
  const initText = playerFirst
    ? `你与【${npc.name}】展开${modeLabel}！你抢得先机，率先出招。`
    : `你与【${npc.name}】展开${modeLabel}！对方先发制人！`;

  const textBlocks: TextBlock[] = [createNoticeBlock(state, initText, 'emphasis')];
  pushRecentLog(state, initText);

  if (!playerFirst) {
    handleEnemyTurnInPlace(state, npc, reg, events, textBlocks, true);
    if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
      state.activeCombat.turn = 'player';
    }
  }

  return okCombat(events, textBlocks);
}

export interface CombatStrikeOptions {
  fpPlusOverride?: number;
}

function requireCombatTurnContext(
  state: GameState,
  reg: ContentRegistry,
  noCombatMsg = '当前不在战斗之中。',
): [ActiveCombatState, NpcDef] | CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return rejectCombat(noCombatMsg);
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  return npc ? [c, npc] : rejectCombat('对手数据丢失。');
}

export function guardCombatSkillSwitch(state: GameState): string | null {
  const c = state.activeCombat;
  if (!c) return null;
  if (c.phase !== 'active') return '胜负已分，请先决定饶命或击杀。';
  if (c.playerStunRounds > 0) return '定身中无法更换武学架势。';
  if (state.config.combatFreeActionMode === 'balanced' && c.switchedSkillThisRound) {
    return '本回合已更换过武学架势，待下回合再行调整。';
  }
  return null;
}

export function resolveCombatAttackInPlace(
  state: GameState,
  reg: ContentRegistry,
  options?: CombatStrikeOptions,
): CombatActionOutcome {
  const ctx = requireCombatTurnContext(state, reg, '当前不在可出招的战斗状态。');
  if (!Array.isArray(ctx)) return ctx;
  const [c, npc] = ctx;

  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];

  if (c.playerStunRounds > 0) {
    const remStun = consumeStunSkip(c, true);
    emitStunTurn(
      state,
      npc.name,
      reg,
      'player',
      'warning',
      '【你 · 定身】身形受制，本合暂不能出手、吸气或逃跑。',
      `└ 你：定身跳过本合（余 ${remStun} 合）`,
      textBlocks,
      events,
    );
  } else {
    const playerEff = resolveCombatEffectivePlayerProfile(state, reg);
    const enemyEff = resolveCombatEffectiveEnemyProfile(state, npc, reg);

    const [effectiveFpPlus, autoNotes] = resolveEffectiveFpPlus(state, playerEff, options);
    const [out, hpDmg, inj, fpSpent, block] = executeSingleStrike(
      state,
      [true, npc, c, playerEff, enemyEff, playerEff.attackSlot.activeSkill, effectiveFpPlus, playerEff.damageCategory],
      reg,
      0,
      autoNotes,
    );
    recordPlayerNormalAttackSkills(c, playerEff, fpSpent);
    textBlocks.push(block);
    pushCombatTurnEvent(events, 'player', out, hpDmg, inj);
  }

  if (checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    return okCombat(events, textBlocks);
  }

  finishPlayerTurnInPlace(state, npc, reg, events, textBlocks);
  return okCombat(events, textBlocks);
}

export function resolveCombatSpecialInPlace(
  state: GameState,
  activeId: string,
  reg: ContentRegistry,
  options?: CombatStrikeOptions,
): CombatActionOutcome {
  const ctx = requireCombatTurnContext(state, reg, '当前不在可施展绝招的战斗状态。');
  if (!Array.isArray(ctx)) return ctx;
  const [c, npc] = ctx;
  if (c.playerStunRounds > 0) {
    return rejectCombat(`你正被定身（余 ${c.playerStunRounds} 合），无法施展绝招，点「跳过本合」缓过即可。`);
  }
  const entry = reg.getActiveMove(activeId);
  if (!entry) return rejectCombat('未找到该绝招定义。');
  const { skill, move } = entry;
  if (move.kind === 'magic') return rejectCombat('法术施展与内力反弹机制将在后续版本开放。');

  const learned = state.player.skills[skill.id];
  if (!learned || learned.level < move.unlock_level) {
    return rejectCombat(
      `【${move.name}】需【${skill.name}】达 ${move.unlock_level} 级解锁（当前 ${learned?.level ?? 0} 级）。`,
    );
  }

  // [ENG-V100-05] Collect across all 3 active slots: [effectiveAttackSlot, dodge, force]
  const playerEff = resolveCombatEffectivePlayerProfile(state, reg);
  const matchedActive = collectPlayerCombatActives(state, reg, playerEff).find((a) => a.move.id === activeId);
  if (!matchedActive) {
    return rejectCombat(`需先装配并匹配【${skill.name}】（含对应兵器）才可施展【${move.name}】。`);
  }
  if (matchedActive.blockedByDisarm) {
    return rejectCombat(`你已被缴械，暂无法施展兵刃绝招【${move.name}】（战后自动取回兵刃）。`);
  }

  const rawCd = c.playerCooldowns[activeId] ?? 0;
  if (rawCd > 0) {
    const shownCd = move.cooldown_rounds > 0 ? Math.min(move.cooldown_rounds, rawCd) : rawCd;
    return rejectCombat(`【${move.name}】冷却中，还需 ${shownCd} 回合才可再次施放。`);
  }
  const p = state.player;
  if (p.fp < move.fp_cost) {
    const prefix = `【${move.name}】施放需 ${move.fp_cost} 内力`;
    const curFp = `${p.fp}/${p.maxfp}`;
    return rejectCombat(
      p.maxfp < move.fp_cost
        ? isActiveSectForce(playerEff.derived.slots.force)
          ? `${prefix}（当前上限 ${p.maxfp}）：战后去「休整 → 打坐修内」提升内力上限即可施放。`
          : `${prefix}（当前 ${curFp}）：战后在「武学」装配门派内功，再去「休整 → 打坐修内」修出内力即可施放。`
        : `${prefix}（当前 ${curFp}）：内力已耗，战后在「休整」打坐回气或客栈休息即可回满。`,
    );
  }

  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];
  const enemyEff = resolveCombatEffectiveEnemyProfile(state, npc, reg);
  executeActiveMoveInPlace(
    state,
    c,
    'player',
    npc,
    skill,
    move,
    playerEff,
    enemyEff,
    move.consumes_turn ? 0 : 1,
    move.consumes_turn ? 'player_consumes_turn' : 'player_free_turn',
    resolveEffectiveActiveMoveHits(state, move, reg),
    reg,
    events,
    textBlocks,
    options,
  );

  if (checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    return okCombat(events, textBlocks);
  }

  if (move.consumes_turn) {
    finishPlayerTurnInPlace(state, npc, reg, events, textBlocks, move.cooldown_rounds > 0 ? activeId : undefined);
  }
  return okCombat(events, textBlocks);
}

/**
 * In-combat Qi inhale: recovers ONLY outer HP up to maxhp (NEVER heals maxhp internal injury!).
 * Free in 'classic_free', consumes turn in 'balanced'.
 */
export function resolveCombatInhaleInPlace(
  state: GameState,
  reg: ContentRegistry,
): CombatActionOutcome {
  const ctx = requireCombatTurnContext(state, reg);
  if (!Array.isArray(ctx)) return ctx;
  const [c, npc] = ctx;
  const p = state.player;
  if (state.config.combatFreeActionMode === 'balanced' && c.playerStunRounds > 0) {
    return rejectCombat('你正被定身，真气受阻，本回合无法吸气！');
  }
  const missingHp = p.maxhp - p.hp;
  if (missingHp <= 0) {
    return rejectCombat(
      p.maxhp < p.fullHp
        ? '外伤气血已满，战中吸气无法治愈内伤，请服金创药或脱战后再行疗伤。'
        : '当前气血充盈，无需吸气。',
    );
  }
  if (p.fp <= 0) return rejectCombat('内力枯竭，无法吸气回血。');

  const playerStats = derivePlayerStats(p, reg);
  const [spentFp, recoveredHp] = computeInhaleOutcome(missingHp, p.fp, playerStats.slots.force.effectiveLevel);

  p.fp = Math.max(0, p.fp - spentFp);
  p.hp = Math.min(p.maxhp, p.hp + recoveredHp);
  if (spentFp > 0) addForceUseWeight(ensureCombatGrowthTracker(c), playerStats.slots.force, spentFp);

  const events: GameEvent[] = [{ type: 'STAT_CHANGED', summary: `吸气回复气血 +${recoveredHp}` }];
  const head = `└ 你：吸气平复，气血 +${recoveredHp}`;
  const tail = `（耗内 ${spentFp} · 现 ${p.hp}/${p.maxhp}）`;
  const textBlocks: TextBlock[] = [
    createTextBlock(state, 'combat_turn', [{ kind: 'heal', text: head }, { kind: 'plain', text: tail }], {
      frameSnapshot: buildFrameSnapshot(state, npc.name, reg),
    }),
  ];
  pushRecentLog(state, `${head}${tail}`);

  if (state.config.combatFreeActionMode === 'balanced') {
    finishPlayerTurnInPlace(state, npc, reg, events, textBlocks);
  }

  return okCombat(events, textBlocks);
}

export function resolveCombatUseItemInPlace(
  state: GameState,
  itemId: string,
  reg: ContentRegistry,
): CombatActionOutcome {
  const ctx = requireCombatTurnContext(state, reg);
  if (!Array.isArray(ctx)) return ctx;
  const [c, npc] = ctx;
  if (c.mode === 'spar') return rejectCombat('切磋点到为止且战后自动复原，无需白费丹药。');
  const events: GameEvent[] = [];
  const used = consumeUsableItemInPlace(state, itemId, true, reg, events);
  if (typeof used === 'string') return rejectCombat(used);
  const [item, outcome] = used;
  const p = state.player;
  const notes = outcome.recoveryNotes;
  const tail = fmtMeta([
    ...(notes.some((n) => n.startsWith('气血') || n.startsWith('内伤')) ? [`现血 ${fmtTargetHp(state, c, false)}`] : []),
    ...(notes.some((n) => n.startsWith('内力')) ? [`现内 ${p.fp}/${p.maxfp}`] : []),
  ]);
  const detail =
    notes.length > 0
      ? `└ 你：服【${item.name}】，${notes.join(' · ')}${tail}`
      : outcome.narrations.length > 0
        ? outcome.narrations.join(' ')
        : `你服用了【${item.name}】。`;
  const textBlocks: TextBlock[] = [
    createTextBlock(state, 'combat_turn', [{ kind: 'heal', text: detail }], {
      frameSnapshot: buildFrameSnapshot(state, npc.name, reg),
    }),
  ];
  pushRecentLog(state, detail);
  return okCombat(events, textBlocks);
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
    if (!def || !state.player.skills[skillId]) return '尚未习得该武学，无法装配。';
    if (!inCombat && def.slot_category === 'knowledge') return `【${def.name}】为学识类技艺，无需装配槽位。`;
    if (!isSkillAllowedInSlot(def, slot)) {
      return `【${def.name}】${inCombat ? '无法装配至' : '不适配'}该武学槽位。`;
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
  if (!c || c.phase !== 'active') return rejectCombat('当前不在战斗之中。');
  const switchErr = guardCombatSkillSwitch(state);
  if (switchErr) return rejectCombat(switchErr);
  const res = applySkillSlotEquipInPlace(state, slot, skillId, reg, true);
  if (typeof res === 'string') return rejectCombat(res);
  const msg = `你在战中迅速调整架势，将${res[0]}槽切换为 ${res[1]}。`;
  return okCombat([{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }], [createNoticeBlock(state, msg)]);
}

export function resolveCombatFleeInPlace(
  state: GameState,
  reg: ContentRegistry,
): CombatActionOutcome {
  const ctx = requireCombatTurnContext(state, reg);
  if (!Array.isArray(ctx)) return ctx;
  const [c, npc] = ctx;

  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];
  if (c.mode === 'spar') {
    const growth = finishCombatExitGrowth(state, npc, 'fled', c, reg);
    const stem = `你收势抱拳，向【${npc.name}】拱手致意，就此止招（气血内力已如常复原`;
    const msg = growth.summaryText
      ? `${stem}）。\n${growth.summaryText}`
      : `${stem}${growth.shallowSuffix ? '；过招未深，未获历练' : ''}）。`;
    pushCombatEndedNotice(state, npc, textBlocks, events, msg, 'emphasis', 'fled');
    return okCombat(events, textBlocks);
  }

  // AUD-13: Stunned player cannot flee to bypass self_stun_rounds in a real duel.
  if (c.playerStunRounds > 0) return rejectCombat('你正被定身，步履受阻，无法趁隙逃跑！');
  if (npc.is_boss) return rejectCombat(`【${npc.name}】气机锁定四周，此战无法逃脱！`);

  const playerEff = resolveCombatEffectivePlayerProfile(state, reg);
  const escapeRange = Math.max(
    1,
    playerEff.agi +
      reg.balance.combat.escape_base_factor +
      c.escapeFailCount * reg.balance.combat.escape_fail_increment,
  );
  if (rollInt(state, escapeRange) >= npc.combat_stats.agi) {
    const msg = appendGrowthText(
      `你虚晃一招，借势抽身，成功脱离了与【${npc.name}】的缠斗！`,
      finishCombatExitGrowth(state, npc, 'fled', c, reg),
      true,
    );
    pushCombatEndedNotice(state, npc, textBlocks, events, msg, 'emphasis', 'fled');
    return okCombat(events, textBlocks);
  }

  c.escapeFailCount += 1;
  const failMsg = `【你 · 抽身欲退】${npc.name}横步封死退路，脱身失败！`;
  textBlocks.push(createNoticeBlock(state, failMsg, 'warning'));
  pushRecentLog(state, failMsg);

  finishPlayerTurnInPlace(state, npc, reg, events, textBlocks);
  return okCombat(events, textBlocks);
}

export function resolveCombatPostChoiceInPlace(
  state: GameState,
  decision: 'spare' | 'kill',
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'post_combat_choice') return rejectCombat('当前无需进行战后生死决断。');
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  if (!npc) return rejectCombat('对手数据丢失。');

  const growthTrack = c.growthTrack;
  const enemyFullHp = c.enemyFullHp;
  const events: GameEvent[] = [];
  const rewards = grantDuelRewardsInPlace(state, npc, reg, events);
  const growth = applyCombatGrowthInPlace(
    state,
    npc,
    'duel',
    'duel_win',
    growthTrack,
    enemyFullHp,
    reg,
  );
  const rewardSummary = rewards.length > 0 ? `收获：${rewards.join('、')}。` : '';

  const isKill = decision === 'kill';
  let msg: string;
  if (isKill) {
    (state.npcOverrides[npc.id] ??= {}).killed = true;
    const moralsDelta = computeKillMoralsDelta(state.player.morals, npc.kill_morals_delta);
    state.player.morals = clampInt(state.player.morals + moralsDelta, 0, 255);
    const moralsText = moralsDelta === 0 ? '道德未变' : `道德 ${moralsDelta > 0 ? '+' : ''}${moralsDelta}`;
    msg = `你手起招落，斩杀了【${npc.name}】（${moralsText}，当前道德 ${state.player.morals}）。${rewardSummary}`;
  } else {
    msg = `你收势饶过【${npc.name}】一命，对方狼狈退走。${rewardSummary}`;
  }

  state.player.hp = Math.max(1, state.player.hp);
  state.activeCombat = null;
  advancePostCombatTime(state, reg);
  const finalMsg = appendGrowthText(`${msg}${markActiveBountyCompletedSuffix(state, npc.id, reg, true)}`, growth);
  const textBlocks: TextBlock[] = [];
  pushCombatEndedNotice(state, npc, textBlocks, events, finalMsg, 'emphasis', 'victory', isKill);
  return okCombat(events, textBlocks);
}
