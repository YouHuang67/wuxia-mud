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
  const cs = npc.combat_stats;
  const fullEnemyHp = Math.max(1, Math.floor(enemyFullHp || cs.full_hp || 1));

  const derived = derivePlayerStats(p, reg);
  const topCombatLv = Object.entries(p.skills).reduce(
    (m, [id, l]) => (l.level > m && reg.getSkill(id)?.slot_category !== 'knowledge' ? l.level : m),
    0,
  );
  const playerRating = Math.max(
    5,
    derived.compositeRealmScore,
    Math.floor(topCombatLv * 0.75),
    expEquivLv(p.exp),
  );

  const npcProfile = deriveNpcCombatProfile(npc, reg);
  const enemyRating = Math.max(5, npcProfile.compositeRealmScore, expEquivLv(cs.exp));
  const ratio = enemyRating / playerRating;

  const sparFamiliar =
    mode === 'spar' &&
    (options?.familiarityCheckTimeSec ?? state.virtualTimeSec) < (state.cooldowns?.[`spar_fam_${npc.id}`] ?? 0);

  const stomp = ratio < 1 ? Math.max(0.05, Math.pow(ratio, 2.2)) : 1;
  const mWin = ratio >= 1 ? Math.min(1.8, 1 + 0.8 * (ratio - 1)) : stomp;
  const gmFloor = (r: number): number => Math.max(0.85, Math.pow(r, 0.6));

  const csExpReward = cs.exp_reward ?? 0;
  const isBounty = npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || npc.id.startsWith('npc_p3_escort_bandit_');
  const isHighMasterFloor = enemyRating >= 200 && playerRating > enemyRating;
  const winMult = isHighMasterFloor ? gmFloor(ratio) : mWin;
  const gmRef = Math.min(255, Math.max(enemyRating, Math.min(playerRating, enemyRating * 1.25)));
  const calcWinExp = (ref: number): number => {
    const dyn = peerDuelExp(ref);
    const base = isBounty ? Math.round(dyn * 0.4) : csExpReward > 0 ? Math.max(Math.round(csExpReward * 2.5), dyn) : dyn;
    return Math.max(1, Math.round(base * winMult));
  };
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
        ? Math.max(cs.pot_reward ?? 0, Math.round(expGain * 0.65 * activePotMult))
        : Math.round(expGain * 0.45 * activePotMult);

  const skillGains: CombatGrowthSkillGain[] = [];
  if (quality > 0) {
    const postBattleExp = p.exp + expGain;
    const simLevels: Record<string, number> = {};
    const getSimLv = (sid: string): number => simLevels[sid] ?? p.skills[sid]?.level ?? 0;

    const candidates: Array<[string, SkillDef, { level: number; progress: number }, number]> = [];
    let nbForceUses = 0;
    for (const [skillId, uses] of Object.entries(t.usedSkills)) {
      if (uses <= 0) continue;
      const def = reg.getSkill(skillId);
      const learned = p.skills[skillId];
      if (def && learned && learned.level >= 1 && def.slot_category !== 'knowledge') {
        candidates.push([skillId, def, learned, uses]);
        if (!def.is_basic && def.slot_category === 'force') nbForceUses += uses;
      }
    }
    candidates.sort(
      (a, b) =>
        (a[1].is_basic === b[1].is_basic ? 0 : a[1].is_basic ? -1 : 1) ||
        b[3] - a[3] ||
        a[0].localeCompare(b[0]),
    );

    const intFactor = 0.75 + derived.int / 40;
    const maxSkillLv = reg.balance.character.max_skill_level;
    const fpSpent = t.fpSpent ?? 0;
    const fpUses = fpSpent > 0 && p.maxfp > 0 ? Math.min(12, Math.floor((fpSpent * 16) / Math.max(400, p.maxfp))) : 0;
    const fightBonus = 0.4 * overDmgFrac + 0.18 * sEnd;

    for (const [skillId, def, learned, uses] of candidates) {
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
  const p = state.player;
  const derived = derivePlayerStats(p, reg);
  const status = summarizeCombatStatuses(state.activeCombat?.activeStatuses, 'player');
  const disarmActive = status.disarmed && derived.hasWeapon;
  const ws = disarmActive ? derived.weaponItem?.equip_stats : undefined;
  const attackSlot = disarmActive
    ? resolveEffectiveSlotSkill(p, 'unarmed', reg, null)
    : derived.attackSlot;
  const parrySlot = disarmActive
    ? resolveEffectiveSlotSkill(p, 'parry', reg, null, attackSlot.activeSkill)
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

const FX_FB = '借势回气 归元滋息 寒毒入脉 震散敌息 燃脉自损'.split(' ');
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
  landedDirectHit: boolean,
  timingMode: StatusTimingMode,
  enemyFullHp: number,
  playerFullHp: number,
): [stamps: StampItem[], brokeStance: boolean] {
  const c = state.activeCombat;
  const stamps: StampItem[] = [];
  let brokeStance = false;
  if (!c) return [stamps, false];

  for (const eff of move.status_effects ?? []) {
    if (eff.target === 'enemy' && !landedDirectHit) continue;
    if (eff.chance !== undefined && eff.chance < 1 && rollFloat(state) > eff.chance) continue;
    const affectedSide: 'player' | 'enemy' =
      eff.target === 'self' ? casterSide : casterSide === 'player' ? 'enemy' : 'player';
    const targetFullHp = affectedSide === 'player' ? playerFullHp : enemyFullHp;
    const k = eff.kind;
    const delta =
      k === 'poison' && (eff.delta ?? 0) <= 0
        ? Math.max(10, Math.floor(targetFullHp * 0.05))
        : k === 'phantom_dodge' && (eff.delta ?? 0) <= 0
          ? 35
          : k === 'pdef' && (eff.delta ?? 0) > MAX_STATUS_PDEF_BUFF
            ? MAX_STATUS_PDEF_BUFF
            : (eff.delta ?? 0);
    const extraRound =
      timingMode === 'enemy_turn'
        ? k === 'poison'
          ? 0
          : 1
        : timingMode === 'player_consumes_turn' &&
            ((affectedSide === 'player' && delta > 0 && 'atk hit str agi'.includes(k)) ||
              (affectedSide === 'enemy' && delta < 0 && (k === 'pdef' || k === 'eva')))
          ? 1
          : 0;
    if (!upsertCombatStatus(c, affectedSide, k, delta, Math.max(1, eff.duration_rounds) + extraRound, move.name)) {
      continue;
    }
    const meta = COMBAT_STATUS_META[k];
    const isDeb = k === 'disarm' || k === 'poison' || delta < 0;
    if (eff.target === 'enemy' && (k === 'disarm' || (k === 'pdef' && delta < 0))) brokeStance = true;
    const label =
      k === 'disarm'
        ? meta[0]
        : k === 'atk' && delta >= 0
          ? '气势大盛'
          : delta < 0
            ? (meta[2] ?? meta[0])
            : `${meta[0]}·${zhR(eff.duration_rounds)}合`;
    stamps.push([isDeb ? 2 : 3, label, isDeb ? 'warn' : 'info']);
  }

  const isEnemy = casterSide === 'enemy';
  if (landedDirectHit && move.target_stun_rounds && move.target_stun_rounds > 0) {
    const stK = stunKey(isEnemy, 'StunRounds');
    if (c[stK] <= 0) {
      if ((c[stunKey(isEnemy, 'StunImmunityRounds')] ?? 0) > 0) {
        stamps.push([2, '回稳', 'info']);
      } else {
        c[stK] = move.target_stun_rounds;
        c[stunKey(isEnemy, 'StunFromTarget')] = true;
        const d = zhR(move.target_stun_rounds);
        stamps.push([2, isEnemy ? `定身·${d}合` : `敌滞${d}合`, 'warn']);
        if (!isEnemy) brokeStance = true;
      }
    }
  }
  if (move.self_stun_rounds > 0) {
    const selfK = stunKey(!isEnemy, 'StunRounds');
    c[selfK] = Math.max(c[selfK], move.self_stun_rounds);
    const d = zhR(move.self_stun_rounds);
    stamps.push([2, isEnemy ? `敌滞${d}合` : `自滞${d}合`, 'warn']);
  }
  return [stamps, brokeStance];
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
  if (mode === 'spar') {
    const p = state.player;
    if (preSpar) {
      p.maxhp = preSpar.maxhp;
      p.hp = preSpar.hp;
      p.fp = preSpar.fp;
      p.mp = preSpar.mp;
      if (preSpar.fpPlus !== undefined) p.fpPlus = preSpar.fpPlus;
    } else {
      p.hp = Math.max(1, p.hp);
    }
    syncPlayerDerivedCaps(state, reg);
  }
  advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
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

function buildFrameSnapshot(
  state: GameState,
  enemyName: string,
  reg: ContentRegistry,
  rawPt?: readonly [number, number],
): CombatFrameSnapshot {
  const p = state.player;
  const c = state.activeCombat;
  const enemyHp = c?.enemyHp ?? 0;
  const enemyMaxHp = c?.enemyMaxHp ?? 1;
  const enemyFullHp = c?.enemyFullHp ?? 1;
  const labels: string[] = [];
  const pushStun = (prefix: string, stun: number, imm: number, fromTarget?: boolean): void => {
    if (stun > 0) labels.push(`${prefix}${fromTarget ? '定身' : '自滞'}(${stun}合)`);
    else if (imm > 0) labels.push(`${prefix}回稳(${imm}合)`);
  };
  if (c) {
    pushStun('自身', c.playerStunRounds, c.playerStunImmunityRounds ?? 0, c.playerStunFromTarget);
    pushStun(enemyName, c.enemyStunRounds, c.enemyStunImmunityRounds ?? 0, c.enemyStunFromTarget);
    for (const s of c.activeStatuses ?? []) {
      if (s.remainingRounds > 0) {
        const m = COMBAT_STATUS_META[s.kind];
        const tag = s.kind === 'poison' && s.sourceName === '寒毒' ? '寒毒' : s.delta >= 0 ? m[0] : (m[2] ?? m[0]);
        labels.push(`${s.side === 'player' ? '自身' : enemyName}${tag}(${s.remainingRounds}合)`);
      }
    }
  }
  const pt: readonly [number, number] | undefined = rawPt
    ? [p.hp <= 0 ? -1 : rawPt[0], enemyHp <= 0 ? -1 : rawPt[1]]
    : undefined;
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
    ...(pt ? { pt } : {}),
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

export function buildPostCombatChoiceBlock(state: GameState, npc: NpcDef, reg?: ContentRegistry): TextBlock {
  return createTextBlock(state, 'prompt_choices', [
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
  ]);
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
): void {
  const beats = isBeats ? (spansOrBeats as CombatBeat[]) : undefined;
  const spans = beats
    ? beats.flatMap((b, i) => (i ? [pl('\n'), ...b.spans] : b.spans))
    : (spansOrBeats as TextSpan[]);
  blocks.push(
    createTextBlock(state, 'combat_turn', spans, {
      actorSide,
      ...(beats ? { beats } : {}),
      frameSnapshot: buildFrameSnapshot(state, enemyName, reg, rawPt),
    }),
  );
  pushRecentLog(state, logLine ?? spans.map((s) => s.text).join(''));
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
    { beatKind: 'impact', applyFrameAtBeat: true, spans: [pl('经脉犹滞，本合无暇还手。')] },
  ];
  pushCombatBlock(state, enemyName, reg, 'enemy', beats, true, blocks, `${who}身形受制，本合无暇还手。`);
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
    '{attacker}身形微动，挥动{weapon}直取{target}的{part}。';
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
      pickFormattedDefenseProse(state, dSk?.dodge_prose, reg.realms.dodge_prose, '{target}足尖轻点，险险避开了这一招。', aName, tName, bodyPart, wpn),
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
  targetHpBefore: number,
  fxMask: number,
  postStamps: readonly StampItem[],
  brokeStance: boolean,
  fpSpent: number,
  multi?: readonly [attempted: number, landed: number, unit: string],
): void {
  const [isP, npc, c, playerEff, enemyEff, atkSk, , , move] = ctx;
  const cp = reg.bundle.combat_prose;
  const p = state.player;
  const aName = isP ? '你' : npc.name;
  const skillLabel = atkSk?.name ?? ((isP ? playerEff : enemyEff).hasWeapon ? '兵刃' : '拳脚');
  const targetFullHp = isP ? c.enemyFullHp : playerEff.derived.fullHp;
  const targetHpAfter = isP ? c.enemyHp : p.hp;
  const prevTier = computeInjuryTierIndex(targetHpBefore, targetFullHp);
  const nextTier = computeInjuryTierIndex(targetHpAfter, targetFullHp);
  const [relTier] = computeRelativeDamageTier(hpDmg, targetFullHp, targetHpAfter);
  const heavyParry = mode === 'parry' && hpDmg / Math.max(1, targetFullHp) > 0.015;
  const pick = (pool: readonly string[] | undefined, fb: string, salt: number): string =>
    pickDet(pool, fb, state.eventSeq, c.round, targetHpAfter, salt);
  const injDesc = reg.realms.injury_levels[nextTier]?.external_desc ?? '气息尚稳';
  const isMulti = Boolean(multi);

  const allStamps: StampItem[] = [...postStamps];
  if (mode !== 'dodge' && targetHpAfter > 0 && nextTier >= 8) {
    allStamps.push([1, critStamp(isP, nextTier), 'danger']);
  }
  if (inj > 0) allStamps.push([2, '内伤', 'warn']);
  for (let i = 4; i >= 0; i -= 1) {
    if (fxMask & (1 << i)) {
      allStamps.push([i === 4 ? 3 : 4, (cp?.fx[i + 3] as string | undefined) ?? FX_FB[i]!, i === 4 ? 'danger' : i >= 2 ? 'warn' : 'info']);
    }
  }
  const stampSpans = pickTopStamps(allStamps);

  let slotB: TextSpan;
  let slotC = '';
  let slotCKind: TextSpan['kind'] = 'plain';

  if (mode === 'dodge') {
    slotB = sp('parry', isMulti ? '连招避过' : '轻身避过');
    slotC = pick(cp?.d[isP ? 1 : 0], '毫发未损', 9);
  } else if (mode === 'parry') {
    slotB = sp('parry', '招架卸力');
    if (targetHpAfter <= 0) {
      slotC = koText(isP);
    } else {
      const armed =
        playerEff.hasWeapon &&
        enemyEff.hasWeapon &&
        playerEff.weaponType !== 'whip' &&
        enemyEff.weaponType !== 'whip';
      const baseIdx = heavyParry ? 2 : 0;
      const pool = cp ? (armed ? [...cp.p[baseIdx], ...cp.p[baseIdx + 1]!] : cp.p[baseIdx]) : undefined;
      slotC = pick(pool, heavyParry ? '招架略沉' : '余劲卸去', 2);
    }
  } else {
    const relLabel = (isP ? cp?.rl : cp?.rls)?.[relTier] ?? dmgWord;
    const cnt = multi ? `${zhR(multi[1])}${multi[2]}` : '';
    const bText = multi
      ? `${multi[1] === multi[0] ? `${cnt}尽中` : `${multi[1] > 1 ? '连中' : '命中'}${cnt}`} · ${relLabel}`
      : relLabel;
    const bKind: TextSpan['kind'] = !isP || relTier === 4 ? 'damage' : relTier === 0 ? 'emphasis' : 'accent';
    slotB = sp(bKind, bText);

    if (targetHpAfter <= 0) {
      slotC = koText(isP);
    } else {
      const pvIdx: number =
        isP &&
        p.hp * 10 < playerEff.derived.fullHp * 3 &&
        (relTier >= 2 || (targetHpBefore * 10 >= targetFullHp * 3 && targetHpAfter * 10 < targetFullHp * 3))
          ? 4
          : prevTier < 8 && nextTier >= 8
            ? isP
              ? 1
              : 2
            : isP && brokeStance
              ? 5
              : isP &&
                  targetHpBefore * 2 > targetFullHp &&
                  targetHpAfter * 2 <= targetFullHp &&
                  p.hp * 2 > playerEff.derived.fullHp
                ? 0
                : -1;
      if (pvIdx >= 0) {
        slotC = pick(cp?.pv[pvIdx], injDesc, pvIdx + 4);
      } else if (nextTier > prevTier) {
        slotC = cp?.ts[String(nextTier)] ?? injDesc;
        if (nextTier >= 6 && bKind !== 'damage') slotCKind = 'damage';
      } else if (inj > 0) {
        slotC = pick(cp?.fx[0], '暗劲透脉', 8);
      } else {
        slotC = pickDet(cp?.st[Math.min(2, relTier)], '身形微晃', 0, c.round, 0, isP ? 0 : 1);
      }
    }
  }

  const impactSpans: TextSpan[] = [slotB];
  const estW = (s: string): number => s.length - (s.match(/[ ·]/g)?.length ?? 0) / 2;
  const has2 = stampSpans.length >= 2;
  const over = (t: string): boolean =>
    estW(slotB.text) + 2 + estW(t) + (has2 ? 0 : 1) + stampSpans.reduce((acc, s) => acc + s.text.length * 0.86 + 0.9, 0) > 19;
  if (isMulti && has2) slotC = '';
  else if (slotC && (has2 || over(slotC))) {
    slotC = slotC.slice(slotC.lastIndexOf('，') + 1);
    if (over(slotC)) slotC = '';
  }
  if (slotC) impactSpans.push(pl('——'), sp(slotCKind, slotC), ...(has2 ? [] : [pl('。')]));
  appendStamps(impactSpans, stampSpans);

  const aHp = isP ? p.hp : c.enemyHp;
  const aFullHp = isP ? playerEff.derived.fullHp : c.enemyFullHp;
  const maxFpPlus = isP
    ? computeMaxFpPlus(p.maxfp, playerEff.derived.slots.force.effectiveLevel)
    : computeMaxFpPlus(c.enemyMaxFp, enemyEff.forceEffLv);
  const pv0 = targetHpBefore * 2 > targetFullHp && targetHpAfter * 2 <= targetFullHp && aHp * 2 > aFullHp;
  const aPt =
    mode === 'hit' && aHp * 10 < aFullHp * 3 && relTier >= 2
      ? 1
      : mode === 'hit' && (brokeStance || (move?.ignore_pdef_pct ?? 0) > 0)
        ? 2
        : mode === 'hit' && multi && multi[1] >= 2
          ? 3
          : mode === 'hit' && (relTier >= 3 || pv0)
            ? 4
            : mode === 'hit' && relTier >= 1
              ? 5
              : fpSpent > 0 && maxFpPlus > 0 && fpSpent >= maxFpPlus * 0.67
                ? 8
                : 0;
  const dPt =
    mode === 'dodge'
      ? 11
      : mode === 'parry'
        ? heavyParry
          ? 9
          : 10
        : relTier >= 3 || (prevTier < 6 && nextTier >= 6)
          ? 6
          : relTier === 2 && nextTier < 6
            ? 7
            : 0;
  const rawPt: readonly [number, number] = isP ? [aPt, dPt] : [dPt, aPt];

  const beats: CombatBeat[] = [
    { beatKind: 'opening', spans: buildHeaderSpans(aName, skillLabel, move, open) },
    { beatKind: 'exchange', spans: splitRegexSpans(exchangeText, /(「[^」]+」)/, move ? 'accent' : 'emphasis') },
    { beatKind: 'impact', applyFrameAtBeat: true, spans: impactSpans },
  ];
  pushCombatBlock(state, npc.name, reg, isP ? 'player' : 'enemy', beats, true, blocks, undefined, rawPt);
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

      const ses = move.status_effects ?? [];
      let score = move.hits === 0 ? 40 : move.hits * move.damage_multiplier * 60 + move.flat_damage_bonus;
      if (move.hits === 0) {
        if (!ses.some((se) => !hasSt(se.target === 'self' ? 'enemy' : 'player', se.kind, se.delta))) continue;
        score += isBoss ? 140 : 90;
      }
      if ((move.target_stun_rounds ?? 0) > 0 && c.playerStunRounds === 0 && (c.playerStunImmunityRounds ?? 0) === 0) {
        score += isBoss ? 120 : 80;
      }
      if ((move.ignore_pdef_pct ?? 0) > 0) score += isBoss ? 95 : 50;
      if (ses.some((se) => se.target === 'enemy' && !hasSt('player', se.kind, se.delta))) {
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
  const p = state.player;
  const isP = side === 'player';
  if (isP) p.fp -= move.fp_cost;
  else c.enemyFp = Math.max(0, c.enemyFp - move.fp_cost);
  const selfLoss = computeActualSelfHpCost(
    isP ? p.hp : c.enemyHp,
    isP ? playerEff.derived.fullHp : c.enemyFullHp,
    move.self_hp_cost_pct,
  );
  if (selfLoss > 0) {
    if (isP) p.hp -= selfLoss;
    else c.enemyHp -= selfLoss;
  }
  if (move.cooldown_rounds > 0) {
    (isP ? c.playerCooldowns : (c.enemyCooldowns ??= {}))[move.id] = move.cooldown_rounds + cdBonus;
  }
  const selfBurned = selfLoss > 0;
  const applyPost = (landedAny: boolean): [StampItem[], boolean] =>
    applyMoveStatusesAndStuns(
      state,
      move,
      side,
      landedAny,
      timingMode,
      c.enemyFullHp,
      playerEff.derived.fullHp,
    );

  if (totalHits === 0) {
    const [statusStamps] = applyPost(true);
    if (!isP) tickStunImmunity(c, true);
    const aName = isP ? '你' : npc.name;
    const castProse = formatProse(
      move.cast_prose,
      aName,
      isP ? npc.name : '你',
      '周身',
      isP ? (playerEff.weaponItem?.name ?? '双掌') : enemyEff.weaponName,
      move.name,
    );
    if (isP) recordPlayerSpecialSkills(c, skill, playerEff, move.fp_cost, reg, move.consumes_turn);
    const allStamps: StampItem[] = selfBurned
      ? [...statusStamps, [3, reg.bundle.combat_prose?.fx[7] ?? FX_FB[4]!, 'danger']]
      : statusStamps;
    const effs = move.status_effects ?? [];
    const hasEnemyEff = effs.some((se) => se.target === 'enemy') || (move.target_stun_rounds ?? 0) > 0;
    const postureSpans: TextSpan[] = [
      hasEnemyEff
        ? sp(isP ? 'accent' : 'damage', '暗劲骤发')
        : sp('parry', effs.some((se) => se.target === 'self' && (se.kind === 'pdef' || se.kind === 'phantom_dodge' || se.kind === 'eva')) ? '气机护身' : '蓄势待发'),
    ];
    appendStamps(postureSpans, pickTopStamps(allStamps));
    const castSpans = splitRegexSpans(castProse, /(「[^」]+」)/, 'accent');
    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: buildHeaderSpans(aName, skill.name, move, castProse) },
      ...(hasEnemyEff ? [{ beatKind: 'exchange' as const, spans: castSpans }] : []),
      {
        beatKind: 'posture',
        applyFrameAtBeat: true,
        spans: hasEnemyEff ? postureSpans : [...castSpans, pl('\n'), ...postureSpans],
      },
    ];
    pushCombatBlock(state, npc.name, reg, side, beats, true, blocks, undefined, isP ? [8, 0] : [0, 8]);
    pushCombatTurnEvent(events, side, 'special');
    return;
  }

  const effectiveFpPlus = isP ? resolveEffectiveFpPlus(state, playerEff, options) : c.enemyFpPlus;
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

  const selfBurnBit = selfBurned ? 16 : 0;
  if (totalHits === 1) {
    const [, fpSpent] = executeSingleStrike(
      state,
      strikeCtx,
      reg,
      blocks,
      events,
      selfBurnBit,
      (landedHit) => applyPost(landedHit),
    );
    if (isP) recordPlayerSpecialSkills(c, skill, playerEff, move.fp_cost + fpSpent, reg);
    return;
  }

  const targetHpBefore = isP ? c.enemyHp : p.hp;
  let landed = 0;
  let parry = 0;
  let dodge = 0;
  let attempted = 0;
  let hpDmg = 0;
  let inj = 0;
  let strikeFp = 0;
  let open = '';
  let peakDmg = 0;
  let peakWord = '';
  let fxMask = 0;
  const hitParts: string[] = [];
  for (let h = 0; h < totalHits; h += 1) {
    if (isP ? c.enemyHp <= 0 : p.hp <= 0) break;
    const [out, part, cOpen, , word, , dmg, cInj, fp, cFx] = resolveSingleStrikeCore(state, strikeCtx, reg);
    attempted += 1;
    if (h === 0) open = cOpen;
    strikeFp += fp;
    fxMask |= cFx;
    if (out === 'hit' || out === 'special') {
      landed += 1;
      hpDmg += dmg;
      inj += cInj;
      if (part && !hitParts.includes(part)) hitParts.push(part);
      if (dmg >= peakDmg) {
        peakDmg = dmg;
        peakWord = word;
      }
    } else if (out === 'parry') {
      parry += 1;
      hpDmg += dmg;
    } else {
      dodge += 1;
    }
    pushCombatTurnEvent(events, side, out, dmg, cInj);
  }
  const [postStamps, brokeStance] = applyPost(landed > 0);
  if (!isP) tickStunImmunity(c, true);
  if (isP) {
    recordPlayerSpecialSkills(c, skill, playerEff, move.fp_cost + strikeFp, reg);
  } else {
    if (dodge > 0) recordPlayerDefenseSkills(c, playerEff, 'dodge');
    if (parry > 0) recordPlayerDefenseSkills(c, playerEff, 'parry');
    if (landed > 0 && dodge === 0 && parry === 0) recordPlayerDefenseSkills(c, playerEff, 'hit');
  }

  const atkProf = isP ? playerEff : enemyEff;
  const unit =
    atkProf.hasWeapon && atkProf.weaponType
      ? WPN_UNITS[atkProf.weaponType]
      : skill.damage_category === 'internal'
        ? '掌'
        : '招';
  const cp = reg.bundle.combat_prose;
  const tName = isP ? npc.name : '你';
  const targetHpAfter = isP ? c.enemyHp : p.hp;
  const mIdx =
    landed === attempted
      ? 0
      : landed >= 2 && landed * 2 >= attempted
        ? 1
        : landed > 0
          ? 2
          : parry > 0
            ? 3
            : 4;
  const mFb = mIdx <= 2 ? '{count}{unit}连袭{parts}。' : `{target}${mIdx === 3 ? '架住' : '避过'}{count}{unit}。`;
  const multiTail = tpl(pickDet(cp?.m[mIdx], mFb, state.eventSeq, c.round, targetHpAfter, 5), {
    count: zhR(attempted),
    landed: zhR(landed),
    unit,
    parts: hitParts.slice(0, 2).join('、') || '要害',
    target: tName,
  });
  const mode = landed > 0 ? 'hit' : parry > 0 ? 'parry' : 'dodge';
  emitStrikeTurn(
    state,
    strikeCtx,
    reg,
    blocks,
    mode,
    open,
    `${open}${multiTail}`,
    peakWord,
    hpDmg,
    mode === 'parry' ? 0 : inj,
    targetHpBefore,
    fxMask | selfBurnBit,
    postStamps,
    brokeStance,
    strikeFp,
    [attempted, landed, unit],
  );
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
): true {
  blocks.push(createTextBlock(state, 'system_notice', splitRegexSpans(msg, /(突破 \d+ 级！)/, 'accent', kind, meta)));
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
  const finish = (o: CombatGrowthOutcome) => finishCombatExitGrowth(state, npc, o, c, reg);
  const end = (
    msg: string,
    kind: 'emphasis' | 'plain' | 'warning',
    res: Extract<GameEvent, { type: 'COMBAT_ENDED' }>['result'],
    killed?: boolean,
    meta?: TextSpan['meta'],
  ): true => pushCombatEndedNotice(state, npc, blocks, events, msg, kind, res, killed, meta);

  // 1) Enemy defeated
  if (c.enemyHp <= 0) {
    if (c.mode === 'spar') {
      const override = (state.npcOverrides[npc.id] ??= {});
      override.defeatedCount = (override.defeatedCount ?? 0) + 1;
      return end(
        `${appendGrowthText(wcExt(reg, 56, '切磋点到为止，你胜【{0}】。', npc.name), finish('spar_win'))}${markTeacherGraduatedInPlace(state, npc, true, reg)}`,
        'emphasis',
        'spar_win',
      );
    }

    p.hp = Math.max(1, p.hp);
    if (npc.killable) {
      c.phase = 'post_combat_choice';
      blocks.push(buildPostCombatChoiceBlock(state, npc, reg));
      return true;
    }

    const rewards = grantDuelRewardsInPlace(state, npc, reg, events);
    const rewardText = rewards.length > 0 ? `战利：${rewards.join('、')}。` : '';
    const defeatTail =
      npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || (npc.role_tag === 'hostile' && !npc.is_boss)
        ? `你击溃了【${npc.name}】，对方气尽溃逃。`
        : `你击败了【${npc.name}】，对方抱拳退走。`;
    return end(
      `${appendGrowthText(`${defeatTail}${rewardText}${markActiveBountyCompletedSuffix(state, npc.id, reg, false)}`, finish('duel_win'))}${markTeacherGraduatedInPlace(state, npc, false, reg)}`,
      'emphasis',
      'victory',
      false,
    );
  }

  // 2) Player defeated
  if (p.hp <= 0) {
    if (c.mode === 'spar') {
      return end(
        appendGrowthText(
          wcExt(reg, 57, '切磋不敌【{0}】，点到为止。', npc.name),
          finish('spar_loss'),
        ),
        'plain',
        'spar_loss',
      );
    }

    if (p.morals >= reg.balance.character.righteous_morals_threshold && npc.alignment === 'righteous') {
      p.hp = 1;
      return end(
        appendGrowthText(wcExt(reg, 58, '对手留情', npc.name), finish('defeat')),
        'emphasis',
        'defeat',
      );
    }

    const home = state.homeNodeId;
    state.currentNodeId = home;
    state.previousNodeId = null;
    markNodeVisited(state, home);
    const growth = finish('defeat');
    syncPlayerDerivedCaps(state, reg);
    p.maxhp = p.fullHp;
    p.hp = p.maxhp;
    return end(
      appendGrowthText(wcExt(reg, 59, '已苏醒', reg.getNode(home)?.name ?? '家中'), growth),
      'warning',
      'defeat',
      undefined,
      { severity: 'danger' },
    );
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
    const cp = reg.bundle.combat_prose;
    const enemyHpBefore = c.enemyHp;
    const playerHpBefore = p.hp;
    let enemyTicked = false;
    let playerTicked = false;

    if (enemyPoison > 0 && enemyHpBefore > 0) {
      const actualPoison = Math.min(enemyHpBefore, enemyPoison);
      c.enemyHp -= actualPoison;
      addTrackedDamage(c, actualPoison, false);
      enemyTicked = true;
    }
    if (playerPoison > 0 && playerHpBefore > 0) {
      p.hp = Math.max(0, playerHpBefore - playerPoison);
      playerTicked = true;
    }

    c.activeStatuses = c.activeStatuses.flatMap((stEntry) =>
      stEntry.remainingRounds > 1 ? [{ ...stEntry, remainingRounds: stEntry.remainingRounds - 1 }] : [],
    );

    const emitPoison = (isEnemyTarget: boolean, hpBefore: number, hpAfter: number, fullHp: number): void => {
      const prevT = computeInjuryTierIndex(hpBefore, fullHp);
      const nextT = computeInjuryTierIndex(hpAfter, fullHp);
      const tail =
        hpAfter <= 0
          ? koText(isEnemyTarget)
          : pickDet(
              !isEnemyTarget && prevT < 8 && nextT >= 8 ? cp?.pv[2] : cp?.fx[1],
              '余毒发作',
              state.eventSeq,
              c.round,
              hpAfter,
              isEnemyTarget ? 11 : 13,
            );
      const spans: TextSpan[] = [
        sp(isEnemyTarget ? 'accent' : 'damage', isEnemyTarget ? `${npc.name}余毒发作` : '体内余毒骤发'),
        pl(`——${tail}。`),
      ];
      appendStamps(spans, [
        st('毒发', 'danger'),
        ...(hpAfter > 0 && nextT >= 8 ? [st(critStamp(isEnemyTarget, nextT), 'danger')] : []),
      ]);
      pushCombatBlock(state, npc.name, reg, isEnemyTarget ? 'player' : 'enemy', spans, false, blocks);
    };
    if (enemyTicked) emitPoison(true, enemyHpBefore, c.enemyHp, c.enemyFullHp);
    if (playerTicked) emitPoison(false, playerHpBefore, p.hp, p.fullHp);

    if ((enemyTicked || playerTicked) && checkAndResolveCombatEndInPlace(state, npc, reg, events, blocks)) return;
  }

  // Max rounds draw cap settles only after a full round (player + enemy + round-end poison) has completed.
  if (c.round >= reg.balance.combat.max_rounds_draw) {
    const wasSpar = c.mode === 'spar';
    const growth = finishCombatExitGrowth(state, npc, 'draw', c, reg);
    const baseMsg = wcExt(reg, 60, '战平收招', wasSpar ? '切磋' : '大战', reg.balance.combat.max_rounds_draw, wasSpar ? '，气血内力已如常复原' : '');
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
  const p = state.player;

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
            hp: p.hp,
            maxhp: p.maxhp,
            fp: p.fp,
            mp: p.mp,
            fpPlus: p.fpPlus,
          },
        }
      : {}),
  };

  const events: GameEvent[] = [{ type: 'COMBAT_STARTED', enemyId: npc.id, enemyName: npc.name, mode, playerFirst }];
  const initText = wcExt(reg, 61, '{1}', npc.name, mode === 'spar' ? '切磋较技' : '生死相搏', playerFirst ? '你抢得先机，率先出招。' : '对方先发制人！');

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

function withCombatTurn(
  state: GameState,
  reg: ContentRegistry,
  fn: (c: ActiveCombatState, npc: NpcDef, events: GameEvent[], blocks: TextBlock[]) => CombatActionOutcome | void,
  noCombatMsg = '当前不在战斗之中。',
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return rejectCombat(noCombatMsg);
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  if (!npc) return rejectCombat('对手数据丢失。');
  const events: GameEvent[] = [];
  const blocks: TextBlock[] = [];
  return fn(c, npc, events, blocks) ?? okCombat(events, blocks);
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
    '当前不在可出招的战斗状态。',
  );
}

export function resolveCombatSpecialInPlace(
  state: GameState,
  activeId: string,
  reg: ContentRegistry,
  options?: CombatStrikeOptions,
): CombatActionOutcome {
  return withCombatTurn(
    state,
    reg,
    (c, npc, events, textBlocks) => {
      if (c.playerStunRounds > 0) {
        return rejectCombat(wcExt(reg, 62, '定身中不可用', c.playerStunRounds));
      }
      const entry = reg.getActiveMove(activeId);
      if (!entry) return rejectCombat('未找到该绝招定义。');
      const { skill, move } = entry;
      if (move.kind === 'magic') return rejectCombat(wcExt(reg, 63, '暂不可用'));

      const learned = state.player.skills[skill.id];
      if (!learned || learned.level < move.unlock_level) {
        return rejectCombat(wcExt(reg, 64, '条件不足', move.name, skill.name, move.unlock_level, learned?.level ?? 0));
      }

      const playerEff = resolveCombatEffectivePlayerProfile(state, reg);
      const matchedActive = collectPlayerCombatActives(state, reg, playerEff).find((a) => a.move.id === activeId);
      if (!matchedActive) {
        return rejectCombat(wcExt(reg, 65, '条件不足', skill.name, move.name));
      }
      if (matchedActive.blockedByDisarm) {
        return rejectCombat(wcExt(reg, 66, '已缴械', move.name));
      }

      const rawCd = c.playerCooldowns[activeId] ?? 0;
      if (rawCd > 0) {
        const shownCd = move.cooldown_rounds > 0 ? Math.min(move.cooldown_rounds, rawCd) : rawCd;
        return rejectCombat(wcExt(reg, 67, '冷却中', move.name, shownCd));
      }
      const p = state.player;
      if (p.fp < move.fp_cost) {
        const curFp = `${p.fp}/${p.maxfp}`;
        return rejectCombat(
          p.maxfp < move.fp_cost
            ? isActiveSectForce(playerEff.derived.slots.force)
              ? wcExt(reg, 68, '内力不足', move.name, move.fp_cost, p.maxfp)
              : wcExt(reg, 69, '内力不足', move.name, move.fp_cost, curFp)
            : wcExt(reg, 70, '内力不足', move.name, move.fp_cost, curFp),
        );
      }

      executeActiveMoveInPlace(
        state,
        c,
        'player',
        npc,
        skill,
        move,
        playerEff,
        resolveCombatEffectiveEnemyProfile(state, npc, reg),
        move.consumes_turn ? 0 : 1,
        move.consumes_turn ? 'player_consumes_turn' : 'player_free_turn',
        resolveEffectiveActiveMoveHits(state, move, reg),
        reg,
        events,
        textBlocks,
        options,
      );

      if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks) && move.consumes_turn) {
        finishPlayerTurnInPlace(state, npc, reg, events, textBlocks, move.cooldown_rounds > 0 ? activeId : undefined);
      }
    },
    '当前不在可施展绝招的战斗状态。',
  );
}

/**
 * In-combat Qi inhale: recovers ONLY outer HP up to maxhp (NEVER heals maxhp internal injury!).
 * Free in 'classic_free', consumes turn in 'balanced'.
 */
export function resolveCombatInhaleInPlace(
  state: GameState,
  reg: ContentRegistry,
): CombatActionOutcome {
  return withCombatTurn(state, reg, (c, npc, events, textBlocks) => {
    const p = state.player;
    if (state.config.combatFreeActionMode === 'balanced' && c.playerStunRounds > 0) {
      return rejectCombat('你正被定身，真气受阻，本回合无法吸气！');
    }
    const missingHp = p.maxhp - p.hp;
    if (missingHp <= 0) {
      return rejectCombat(
        p.maxhp < p.fullHp
          ? wcExt(reg, 71, '外伤已满，吸气不疗内伤')
          : '当前气血充盈，无需吸气。',
      );
    }
    if (p.fp <= 0) return rejectCombat('内力枯竭，无法吸气回血。');

    const playerStats = derivePlayerStats(p, reg);
    const prevTier = computeInjuryTierIndex(p.hp, playerStats.fullHp);
    const [spentFp, recoveredHp, partial] = computeInhaleOutcome(missingHp, p.fp, playerStats.slots.force.effectiveLevel);

    p.fp = Math.max(0, p.fp - spentFp);
    p.hp = Math.min(p.maxhp, p.hp + recoveredHp);
    if (spentFp > 0) addForceUseWeight(ensureCombatGrowthTracker(c), playerStats.slots.force, spentFp);

    const nextTier = computeInjuryTierIndex(p.hp, playerStats.fullHp);
    const cp = reg.bundle.combat_prose;
    const tail = pickDet(
      prevTier >= 8 && nextTier < 8
        ? cp?.pv[3]
        : partial && p.hp < p.maxhp
          ? cp?.ih?.slice(0, 1)
          : p.hp >= p.maxhp && p.maxhp < playerStats.fullHp
            ? cp?.ih?.slice(1, 2)
            : cp?.fx[2],
      '气息渐稳',
      state.eventSeq,
      c.round,
      p.hp,
      14,
    );
    events.push({ type: 'STAT_CHANGED', summary: `吸气回复气血 +${recoveredHp}` });
    pushCombatBlock(state, npc.name, reg, 'player', [sp('heal', '吸气平复'), pl(`——${tail}。`)], false, textBlocks, undefined, [12, 0]);

    if (state.config.combatFreeActionMode === 'balanced') {
      finishPlayerTurnInPlace(state, npc, reg, events, textBlocks);
    }
  });
}

export function resolveCombatUseItemInPlace(
  state: GameState,
  itemId: string,
  reg: ContentRegistry,
): CombatActionOutcome {
  return withCombatTurn(state, reg, (c, npc, events, textBlocks) => {
    if (c.mode === 'spar') return rejectCombat(wcExt(reg, 72, '切磋点到为止，无需白费丹药'));
    const p = state.player;
    const prevTier = computeInjuryTierIndex(p.hp, p.fullHp);
    const used = consumeUsableItemInPlace(state, itemId, true, reg, events);
    if (typeof used === 'string') return rejectCombat(used);
    const [item, outcome] = used;
    const nextTier = computeInjuryTierIndex(p.hp, p.fullHp);
    const narr = outcome.narrations[0] ?? `你服下【${item.name}】，药力缓缓化开。`;
    const spans: TextSpan[] = [sp('heal', '服药'), pl(`——${narr}`)];
    if (prevTier >= 8 && nextTier < 8) appendStamps(spans, [st('气脉复顺', 'info')]);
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
  const msg = wcExt(reg, 73, '已切换', res[0], res[1]);
  return okCombat([{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }], [createNoticeBlock(state, msg)]);
}

export function resolveCombatFleeInPlace(
  state: GameState,
  reg: ContentRegistry,
): CombatActionOutcome {
  return withCombatTurn(state, reg, (c, npc, events, textBlocks) => {
    if (c.mode === 'spar') {
      const growth = finishCombatExitGrowth(state, npc, 'fled', c, reg);
      const stem = wcExt(reg, 74, '向【{0}】止招（气血内力已复原', npc.name);
      const msg = growth.summaryText
        ? `${stem}）。\n${growth.summaryText}`
        : `${stem}${growth.shallowSuffix ? '；过招未深，未获历练' : ''}）。`;
      pushCombatEndedNotice(state, npc, textBlocks, events, msg, 'emphasis', 'fled');
      return;
    }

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
      const msg = appendGrowthText(wcExt(reg, 75, '已脱离战斗', npc.name), finishCombatExitGrowth(state, npc, 'fled', c, reg), true);
      pushCombatEndedNotice(state, npc, textBlocks, events, msg, 'emphasis', 'fled');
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
    msg = wcExt(reg, 77, '{1}', npc.name, moralsText, state.player.morals, rewardSummary);
  } else {
    msg = wcExt(reg, 78, '已饶命', npc.name, rewardSummary);
  }

  state.player.hp = Math.max(1, state.player.hp);
  state.activeCombat = null;
  advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
  const finalMsg = appendGrowthText(`${msg}${markActiveBountyCompletedSuffix(state, npc.id, reg, true)}`, growth);
  const textBlocks: TextBlock[] = [];
  pushCombatEndedNotice(state, npc, textBlocks, events, finalMsg, 'emphasis', 'victory', isKill);
  return okCombat(events, textBlocks);
}
