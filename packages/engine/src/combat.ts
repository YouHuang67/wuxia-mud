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
import {
  applyEffectsInPlace,
  checkItemUseEffectiveness,
  giveItemInPlace,
  removeItemInPlace,
} from './effects.js';
import { CUSTOM_WEAPON_ITEM_ID, resolvePlayerItemDef } from './forge.js';
import {
  clampInt,
  computeDamageProseTierIndex,
  computeExpGateForSkillLevel,
  computeInhaleRecoveryCost,
  computeInjuryTierIndex,
  computeKfPower,
  computeKillMoralsDelta,
  computePhysicalDamage,
  computeSkillUpgradeThreshold,
} from './formulas.js';
import { nextFloat, nextInt, pickOne } from './prng.js';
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
  createTextBlock,
  isNpcKilled,
  markNodeVisited,
  pushRecentLog,
} from './state-utils.js';
import {
  deriveNpcCombatProfile,
  derivePlayerStats,
  isSkillAllowedInSlot,
  resolveEffectiveSlotSkill,
  syncPlayerDerivedCaps,
  type EffectiveSlotSkill,
  type PlayerDerivedStats,
} from './stats.js';

export const MAX_STATUS_PDEF_BUFF = 35;
export const SPAR_FAMILIARITY_WINDOW_SEC = 180;
export const SPAR_FAMILIARITY_EXP_MULT = 0.55;
export const SPAR_FAMILIARITY_SKILL_MULT = 0.6;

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
  if (!c.growthTrack) {
    c.growthTrack = createEmptyCombatGrowthTracker();
  }
  return c.growthTrack;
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
  return Math.round(55 + 0.38 * tierLv * tierLv + 0.0022 * tierLv * tierLv * tierLv);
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
 * - Spar win factor 0.55 and 180s same-NPC familiarity decay (0.55x exp >= 1, 0.60x skill proficiency).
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
  const safeTrack = track ?? createEmptyCombatGrowthTracker();
  const fullEnemyHp = Math.max(1, Math.floor(enemyFullHp || npc.combat_stats.full_hp || 1));

  const derived = derivePlayerStats(state.player, reg);
  let topCombatLv = 0;
  for (const [skillId, learned] of Object.entries(state.player.skills)) {
    if (learned.level <= topCombatLv) continue;
    const def = reg.getSkill(skillId);
    if (def && def.slot_category !== 'knowledge') topCombatLv = learned.level;
  }
  const playerRating = Math.max(
    5,
    derived.compositeRealmScore,
    Math.floor(topCombatLv * 0.75),
    expEquivLv(state.player.exp),
  );

  const npcProfile = deriveNpcCombatProfile(npc, reg);
  const enemyRating = Math.max(5, npcProfile.compositeRealmScore, expEquivLv(npc.combat_stats.exp));
  const ratio = enemyRating / playerRating;

  const checkTimeSec = options?.familiarityCheckTimeSec ?? state.virtualTimeSec;
  const sparFamiliar =
    mode === 'spar' && checkTimeSec < (state.cooldowns?.[`spar_fam_${npc.id}`] ?? 0);

  const stomp = ratio < 1 ? Math.max(0.05, Math.pow(ratio, 2.2)) : 1;
  const mWin = ratio >= 1 ? Math.min(1.8, 1 + 0.8 * (ratio - 1)) : stomp;

  const csExpReward = npc.combat_stats.exp_reward ?? 0;
  const isBounty = npc.id.startsWith('bounty_target_');
  const eWinRefDuel = csExpReward > 0 ? enemyRating : Math.min(enemyRating, playerRating * 1.8 + 10);
  const duelWinExp = Math.max(
    1,
    Math.round(resolveBaseDuelExp(eWinRefDuel, csExpReward, isBounty) * mWin),
  );
  const eWinRefSpar = Math.min(enemyRating, playerRating * 1.45 + 6);
  const sparBaseWinExp = Math.max(
    1,
    Math.round(
      Math.max(1, Math.round(resolveBaseDuelExp(eWinRefSpar, csExpReward, isBounty) * mWin)) * 0.55,
    ),
  );
  const modeWinExp = mode === 'duel' ? duelWinExp : sparBaseWinExp;

  const minPenDmg = Math.max(5, Math.floor(fullEnemyHp * 0.02));
  const penetrated =
    safeTrack.piercedHits >= 1 &&
    (safeTrack.directDamageDealt >= minPenDmg || safeTrack.internalInjuryDealt > 0);
  const minGlanceDmg = Math.max(6, Math.floor(fullEnemyHp * 0.01));
  const glanced =
    !penetrated &&
    safeTrack.directDamageDealt >= minGlanceDmg &&
    safeTrack.roundsFought >= 2 &&
    safeTrack.playerActions >= 1;
  const dmgFrac = Math.min(1, Math.max(0, safeTrack.directDamageDealt) / fullEnemyHp);
  const sqrtDmg = Math.sqrt(dmgFrac);

  // Patch M1~M3: explicit monotonic chain 0 <= effVal <= glanceVal <= penVal < modeWinExp
  const maxNonWin = Math.max(0, modeWinExp - 1);
  const penCap =
    maxNonWin > 0
      ? Math.min(maxNonWin, Math.max(1, Math.floor(modeWinExp * (mode === 'duel' ? 0.7 : 0.85))))
      : 0;
  const glanceCap =
    penCap > 0
      ? Math.min(penCap, Math.max(1, Math.floor(modeWinExp * (mode === 'duel' ? 0.32 : 0.37))))
      : 0;
  const effCap =
    glanceCap > 0
      ? Math.min(glanceCap, Math.max(1, Math.floor(modeWinExp * (mode === 'duel' ? 0.24 : 0.3))))
      : 0;

  const baseRef = Math.min(playerRating, enemyRating);
  const basePeer = peerDuelExp(baseRef);
  const roundFactor = Math.min(5, Math.max(1, safeTrack.roundsFought)) / 5;
  const effScale = mode === 'duel' ? 0.18 : 0.14;
  let rawEff = Math.round(basePeer * effScale * (0.35 + 0.65 * roundFactor) * stomp);
  if (safeTrack.roundsFought <= 1 && playerRating <= 8) {
    rawEff = Math.min(rawEff, 6);
  }
  const effVal = effCap > 0 ? clampInt(Math.max(1, rawEff), 1, effCap) : 0;

  const glanceScale = mode === 'duel' ? 0.28 : 0.22;
  const mGlance = ratio >= 1 ? Math.min(1.25, 1 + 0.25 * Math.min(ratio - 1, 1)) : stomp;
  const rawGlance = Math.round(
    basePeer * glanceScale * (0.8 + 0.2 * roundFactor + 0.25 * Math.min(0.4, sqrtDmg)) * mGlance,
  );
  const glanceVal = glanceCap > 0 ? clampInt(rawGlance, effVal, glanceCap) : 0;

  const tRef = Math.min(enemyRating, playerRating * 1.25 + 4);
  const mPen = ratio < 1 ? stomp : Math.min(1.5, 1 + 0.35 * Math.min(ratio - 1, 1.5));
  const penScale = mode === 'duel' ? 0.65 : 0.52;
  const rawPen = Math.round(peerDuelExp(tRef) * penScale * (0.42 + 0.58 * sqrtDmg) * mPen);
  const penVal = penCap > 0 ? clampInt(rawPen, glanceVal, penCap) : 0;

  let tier: CombatGrowthTier;
  let expGain = 0;
  let quality = 0;
  let shallowSuffix = false;

  if (outcome === 'duel_win') {
    tier = 'duel_win';
    expGain = duelWinExp;
    quality = 1;
  } else if (outcome === 'spar_win') {
    tier = 'spar_win';
    expGain = sparBaseWinExp;
    quality = 0.75;
  } else if (
    (outcome === 'fled' && safeTrack.playerActions === 0) ||
    (safeTrack.roundsFought === 0 && safeTrack.playerActions === 0)
  ) {
    tier = 'none';
    shallowSuffix = outcome === 'fled' || outcome === 'draw';
  } else if (penetrated) {
    tier = 'penetrated';
    expGain = penVal;
    quality = 0.3 + 0.45 * sqrtDmg;
  } else if (outcome === 'fled' && (safeTrack.roundsFought < 2 || safeTrack.playerActions < 2)) {
    tier = 'none';
    shallowSuffix = true;
  } else if (glanced) {
    tier = 'glancing';
    expGain = glanceVal;
    quality = 0.24 + 0.1 * Math.min(0.4, sqrtDmg);
  } else {
    tier = 'effort';
    expGain = effVal;
    quality = 0.15;
  }

  if (mode === 'spar' && sparFamiliar && expGain > 0) {
    expGain = Math.max(1, Math.round(expGain * SPAR_FAMILIARITY_EXP_MULT));
  }

  const potGain =
    tier === 'none' || expGain <= 0
      ? 0
      : outcome === 'duel_win'
        ? Math.max(npc.combat_stats.pot_reward ?? 0, Math.round(expGain * 0.65))
        : Math.round(expGain * 0.45);

  const skillGains: CombatGrowthSkillGain[] = [];
  if (quality > 0) {
    const postBattleExp = state.player.exp + expGain;
    const simLevels: Record<string, number> = {};
    for (const [sid, l] of Object.entries(state.player.skills)) simLevels[sid] = l.level;

    const candidates: Array<{ skillId: string; def: SkillDef; uses: number }> = [];
    for (const [skillId, uses] of Object.entries(safeTrack.usedSkills)) {
      if (uses <= 0) continue;
      const def = reg.getSkill(skillId);
      const learned = state.player.skills[skillId];
      if (def && learned && learned.level >= 1 && def.slot_category !== 'knowledge') {
        candidates.push({ skillId, def, uses });
      }
    }
    candidates.sort(
      (a, b) =>
        (a.def.is_basic === b.def.is_basic ? 0 : a.def.is_basic ? -1 : 1) ||
        b.uses - a.uses ||
        a.skillId.localeCompare(b.skillId),
    );

    const intFactor = 0.75 + derived.int / 40;
    const maxSkillLv = reg.balance.character.max_skill_level;

    for (const { skillId, def, uses } of candidates) {
      const learned = state.player.skills[skillId];
      if (!learned) continue;
      const oldLevel = simLevels[skillId] ?? learned.level;
      const curProg = learned.progress;
      const threshold = computeSkillUpgradeThreshold(oldLevel);
      const rSk = enemyRating / Math.max(5, oldLevel);
      const mSk =
        rSk >= 1 ? Math.min(1.6, 1 + 0.45 * (rSk - 1)) : Math.max(0.05, rSk * rSk);
      const rawG = Math.floor(Math.min(16, uses) * 2.4 * intFactor * quality * mSk);
      const effortSkillCap = Math.max(4, Math.min(20, Math.floor(threshold * 0.08)));
      const baseGain =
        tier === 'effort'
          ? Math.min(effortSkillCap, Math.max(rSk >= 0.5 ? 1 : 0, rawG))
          : rawG < 1
            ? rSk >= 0.5
              ? 1
              : 0
            : Math.min(Math.floor(threshold * 0.45) + 4, rawG);
      const gain =
        mode === 'spar' && sparFamiliar ? Math.floor(baseGain * SPAR_FAMILIARITY_SKILL_MULT) : baseGain;
      if (gain <= 0) continue;

      const blockedByMax = oldLevel >= maxSkillLv;
      const blockedByBasic =
        !def.is_basic &&
        Boolean(def.required_basic) &&
        oldLevel >= (simLevels[def.required_basic ?? ''] ?? 0);
      const blockedByExp = postBattleExp < computeExpGateForSkillLevel(oldLevel);

      let newLevel = oldLevel;
      let newProgress = curProg + gain;
      let leveledUp = false;
      let capped = false;
      let capReason: string | undefined;
      let effectiveGain = gain;

      if (newProgress >= threshold) {
        if (!blockedByMax && !blockedByBasic && !blockedByExp) {
          newLevel = oldLevel + 1;
          newProgress = Math.min(newProgress - threshold, computeSkillUpgradeThreshold(newLevel) - 1);
          leveledUp = true;
          simLevels[skillId] = newLevel;
        } else {
          newProgress = threshold - 1;
          capped = true;
          capReason = blockedByMax ? '已满级' : blockedByBasic ? '已追平基本功' : '经验不足';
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
          ...(capReason ? { capReason } : {}),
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
      .map((sk) =>
        sk.leveledUp
          ? `${sk.skillName} +${sk.gain}（突破 ${sk.newLevel} 级！）`
          : sk.capped
            ? `${sk.skillName} +${sk.gain}（已触上限）`
            : `${sk.skillName} +${sk.gain}`,
      );
    const overflowText = displaySkills.length > 3 ? `等${displaySkills.length}门` : '';
    const skPart =
      shownTokens.length > 0
        ? ` · 武功进度：${shownTokens.join('、')}${overflowText}`
        : '';

    const potPart = potGain > 0 ? ` · 潜能 +${potGain}` : '';
    if (tier === 'effort' || tier === 'glancing') {
      const famTag = sparFamiliar ? '（切磋·招路渐熟）' : '';
      const lead = tier === 'glancing' ? '过招擦伤未透甲，交手有所得' : '未能破开护体，过招亦有体悟';
      summaryText = `${lead}：实战经验 +${expGain}${potPart}${famTag}${skPart}`;
    } else {
      const tagParts: string[] = [];
      if (tier === 'penetrated') tagParts.push(ratio >= 1 ? '越级破防' : '破防感悟');
      if (sparFamiliar) tagParts.push(tagParts.length === 0 ? '切磋·招路渐熟' : '招路渐熟');
      const tagStr = tagParts.length > 0 ? `（${tagParts.join('·')}）` : '';
      summaryText = `历练：实战经验 +${expGain}${potPart}${tagStr}${skPart}`;
    }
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

  if (settlement.expGain > 0) {
    state.player.exp += settlement.expGain;
  }
  if (settlement.potGain > 0) {
    state.player.potential += settlement.potGain;
  }

  for (const sk of settlement.skillGains) {
    const learned = state.player.skills[sk.skillId];
    if (learned) {
      learned.level = sk.newLevel;
      learned.progress = sk.newProgress;
    }
  }

  if (mode === 'spar' && (settlement.expGain > 0 || settlement.skillGains.length > 0)) {
    if (!state.cooldowns) {
      state.cooldowns = {};
    }
    state.cooldowns[`spar_fam_${npc.id}`] = state.virtualTimeSec + SPAR_FAMILIARITY_WINDOW_SEC;
  }

  if (settlement.expGain > 0 || settlement.potGain > 0 || settlement.skillGains.length > 0) {
    syncPlayerDerivedCaps(state, reg);
  }

  return settlement;
}

function addForceUseWeight(track: CombatGrowthTracker, forceSlot: EffectiveSlotSkill): void {
  const activeId = forceSlot.activeSkill?.id;
  const basicId = forceSlot.basicSkill?.id;
  if (activeId) {
    addSkillUseWeight(track, activeId, 1);
    if (basicId && basicId !== activeId) {
      addSkillUseWeight(track, basicId, 1);
    }
  } else if (basicId) {
    addSkillUseWeight(track, basicId, 1);
  }
}

function recordPlayerNormalAttackSkills(
  c: ActiveCombatState,
  playerEff: CombatEffectivePlayerProfile,
  fpSpent: number,
): void {
  const track = ensureCombatGrowthTracker(c);
  track.playerActions += 1;
  const atkActiveId = playerEff.attackSlot.activeSkill?.id;
  const atkBasicId = playerEff.attackSlot.basicSkill?.id;
  addSkillUseWeight(track, atkActiveId, 2);
  if (atkBasicId && atkBasicId !== atkActiveId) {
    addSkillUseWeight(track, atkBasicId, 1);
  }
  if (fpSpent > 0) {
    addForceUseWeight(track, playerEff.derived.slots.force);
  }
}

function recordPlayerSpecialSkills(
  c: ActiveCombatState,
  skill: SkillDef,
  playerEff: CombatEffectivePlayerProfile,
  totalFpSpent: number,
  reg: ContentRegistry,
): void {
  const track = ensureCombatGrowthTracker(c);
  track.playerActions += 1;
  addSkillUseWeight(track, skill.id, 3);
  const basicId =
    skill.required_basic ??
    (skill.slot_category === 'weapon' && skill.weapon_type
      ? reg.getBasicSkillForSlot('weapon', skill.weapon_type)?.id
      : skill.slot_category !== 'knowledge'
        ? reg.getBasicSkillForSlot(skill.slot_category)?.id
        : undefined);
  if (basicId && basicId !== skill.id) {
    addSkillUseWeight(track, basicId, 1);
  }
  if (totalFpSpent > 0) {
    addForceUseWeight(track, playerEff.derived.slots.force);
  }
}

function recordPlayerDefenseSkills(
  c: ActiveCombatState,
  playerEff: CombatEffectivePlayerProfile,
  outcome: 'hit' | 'dodge' | 'parry' | 'special',
): void {
  const track = ensureCombatGrowthTracker(c);
  const dodgeActiveId = playerEff.derived.slots.dodge.activeSkill?.id;
  const dodgeBasicId = playerEff.derived.slots.dodge.basicSkill?.id;
  const parryActiveId = playerEff.parrySlot.activeSkill?.id;
  const parryBasicId = playerEff.parrySlot.basicSkill?.id;

  if (outcome === 'dodge') {
    addSkillUseWeight(track, dodgeActiveId, 2);
    if (dodgeBasicId && dodgeBasicId !== dodgeActiveId) {
      addSkillUseWeight(track, dodgeBasicId, 1);
    }
  } else if (outcome === 'parry') {
    addSkillUseWeight(track, parryActiveId, 2);
    if (parryBasicId && parryBasicId !== parryActiveId) {
      addSkillUseWeight(track, parryBasicId, 1);
    }
  } else {
    addSkillUseWeight(track, dodgeActiveId, 1);
    addSkillUseWeight(track, parryActiveId, 1);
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

export function summarizeCombatStatuses(
  statuses: readonly CombatStatusEntry[] | undefined,
  side: 'player' | 'enemy',
): CombatStatusSummary {
  let atkDelta = 0;
  let rawPdefDelta = 0;
  let hitDelta = 0;
  let evaDelta = 0;
  let strDelta = 0;
  let agiDelta = 0;
  let phantomDodge = false;
  let phantomEvaBonus = 0;
  let disarmed = false;
  let poisonDamagePerRound = 0;

  if (statuses) {
    for (const st of statuses) {
      if (st.side !== side || st.remainingRounds <= 0) continue;
      switch (st.kind) {
        case 'atk':
          atkDelta += st.delta;
          break;
        case 'pdef':
          rawPdefDelta += st.delta;
          break;
        case 'hit':
          hitDelta += st.delta;
          break;
        case 'eva':
          evaDelta += st.delta;
          break;
        case 'str':
          strDelta += st.delta;
          break;
        case 'agi':
          agiDelta += st.delta;
          break;
        case 'phantom_dodge':
          phantomDodge = true;
          phantomEvaBonus += Math.max(30, st.delta);
          break;
        case 'disarm':
          disarmed = true;
          break;
        case 'poison':
          poisonDamagePerRound += Math.max(1, st.delta);
          break;
      }
    }
  }

  return {
    atkDelta,
    pdefDelta: rawPdefDelta > 0 ? Math.min(MAX_STATUS_PDEF_BUFF, rawPdefDelta) : rawPdefDelta,
    hitDelta,
    evaDelta: evaDelta + phantomEvaBonus,
    strDelta,
    agiDelta,
    phantomDodge,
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
 * Computes player combat stats with active combat statuses & non-destructive `disarm` fallback ([ENG-V100-05]).
 * NEVER mutates `player.equippedGear.weapon`!
 */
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
    atk: Math.max(0, derived.atk - (ws?.atk ?? 0) + status.atkDelta),
    pdef: Math.max(0, Math.min(255, derived.pdef - (ws?.pdef ?? 0) + status.pdefDelta)),
    hit: Math.max(0, derived.hit - (ws?.hit ?? 0) + status.hitDelta),
    eva: Math.max(0, derived.eva - (ws?.eva ?? 0) + status.evaDelta),
    str: Math.max(1, derived.str - (ws?.str ?? 0) + status.strDelta),
    agi: Math.max(1, derived.agi - (ws?.agi ?? 0) + status.agiDelta),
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
): AvailableCombatActiveEntry[] {
  const eff = resolveCombatEffectivePlayerProfile(state, reg);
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

  pushSkillActives(eff.attackSlot.activeSkill, false);
  pushSkillActives(eff.derived.slots.dodge.activeSkill, false);
  pushSkillActives(eff.derived.slots.force.activeSkill, false);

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

const STATUS_SHORT_LABELS: Partial<Record<CombatStatusKind, readonly [string, string]>> = {
  atk: ['加攻', '降攻'],
  pdef: ['护体', '破防'],
  hit: ['凝神', '目眩'],
  eva: ['身法', '迟缓'],
  str: ['增力', '乏力'],
  agi: ['疾行', '滞步'],
};

function formatStatusEntryLabel(st: CombatStatusEntry, enemyName: string): string {
  const prefix = st.side === 'player' ? '自身' : enemyName;
  const r = st.remainingRounds;
  if (st.kind === 'disarm') return `${prefix}缴械(${r}合)`;
  if (st.kind === 'phantom_dodge') return `${prefix}残影(${r}合)`;
  if (st.kind === 'poison') return `${prefix}中毒(${r}合)`;
  const pair = STATUS_SHORT_LABELS[st.kind];
  return `${prefix}${st.delta >= 0 ? pair?.[0] : pair?.[1]}(${r}合)`;
}

function upsertCombatStatus(
  c: ActiveCombatState,
  side: 'player' | 'enemy',
  kind: CombatStatusKind,
  delta: number,
  remainingRounds: number,
  sourceName?: string,
): void {
  if (!c.activeStatuses) {
    c.activeStatuses = [];
  }
  const safeDelta = kind === 'pdef' && delta > 0 ? Math.min(MAX_STATUS_PDEF_BUFF, delta) : delta;
  const id = `${side}:${kind}`;
  const existing = c.activeStatuses.find((s) => s.side === side && s.kind === kind);
  if (existing) {
    existing.remainingRounds = Math.max(existing.remainingRounds, remainingRounds);
    if (Math.abs(safeDelta) >= Math.abs(existing.delta)) {
      existing.delta = safeDelta;
    }
    if (sourceName) existing.sourceName = sourceName;
  } else {
    c.activeStatuses.push({
      id,
      side,
      kind,
      delta: safeDelta,
      remainingRounds,
      ...(sourceName ? { sourceName } : {}),
    });
  }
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
    if (eff.chance !== undefined && eff.chance < 1) {
      const roll = nextFloat(state.rngState);
      state.rngState = roll.next;
      if (roll.value > eff.chance) continue;
    }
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
    let extraRound = 0;
    if (timingMode === 'enemy_turn') {
      extraRound = eff.kind === 'poison' ? 0 : 1;
    } else if (timingMode === 'player_consumes_turn') {
      const isNextTurnPlayerOffense =
        affectedSide === 'player' &&
        (eff.kind === 'atk' || eff.kind === 'hit' || eff.kind === 'str' || eff.kind === 'agi') &&
        delta > 0;
      const isNextTurnEnemyDefenseDebuff =
        affectedSide === 'enemy' &&
        (eff.kind === 'pdef' || eff.kind === 'eva') &&
        delta < 0;
      if (isNextTurnPlayerOffense || isNextTurnEnemyDefenseDebuff) {
        extraRound = 1;
      }
    }

    const rounds = Math.max(1, eff.duration_rounds) + extraRound;
    upsertCombatStatus(c, affectedSide, eff.kind, delta, rounds, sourceName);

    const who = affectedSide === 'player' ? '己方' : '敌方';
    const dStr = delta >= 0 ? `+${delta}` : String(delta);
    const dur = eff.duration_rounds;
    if (eff.kind === 'disarm') notes.push(`${who}缴械 ${dur} 合`);
    else if (eff.kind === 'phantom_dodge') notes.push(`${who}残影(高闪避) ${dur} 合`);
    else if (eff.kind === 'poison') notes.push(`${who}中毒(${delta}/合·${dur}合)`);
    else if (eff.kind === 'pdef') notes.push(`${who}${delta >= 0 ? `加防+${delta}` : `破防${delta}`}(${dur}合)`);
    else if (eff.kind === 'atk') notes.push(`${who}${delta >= 0 ? `加攻+${delta}` : `降攻${delta}`}(${dur}合)`);
    else {
      const statNames: Partial<Record<CombatStatusKind, string>> = { hit: '命中', eva: '闪避', str: '臂力', agi: '敏捷' };
      notes.push(`${who}${statNames[eff.kind] ?? eff.kind}${dStr}(${dur}合)`);
    }
  }
  return notes;
}

export interface CombatActionOutcome {
  accepted: boolean;
  rejectReason?: string;
  events: GameEvent[];
  textBlocks: TextBlock[];
}

function rejectCombat(rejectReason: string): CombatActionOutcome {
  return { accepted: false, rejectReason, events: [], textBlocks: [] };
}

function appendGrowthText(baseMsg: string, growth: CombatGrowthSettlement, allowShallow = false): string {
  if (growth.summaryText) return `${baseMsg}\n${growth.summaryText}`;
  return allowShallow && growth.shallowSuffix ? `${baseMsg}（过招未深，未获历练）` : baseMsg;
}

function finishSparExitGrowth(
  state: GameState,
  npc: NpcDef,
  outcome: CombatGrowthOutcome,
  c: ActiveCombatState,
  reg: ContentRegistry,
): CombatGrowthSettlement {
  const { preSpar, growthTrack, enemyFullHp } = c;
  const preAdvanceTimeSec = state.virtualTimeSec;
  state.activeCombat = null;
  restoreSparVitalsInPlace(state, preSpar, reg);
  advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
  return applyCombatGrowthInPlace(state, npc, 'spar', outcome, growthTrack, enemyFullHp, reg, {
    familiarityCheckTimeSec: preAdvanceTimeSec,
  });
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
): { word: string; prose: string } {
  const list = reg.realms.damage_words[category] ?? reg.realms.damage_words.generic ?? [];
  if (list.length === 0) {
    return { word: '一击', prose: '击中要害' };
  }
  const idx = clampInt(computeDamageProseTierIndex(damage), 0, list.length - 1);
  const entry = list[idx] ?? list[list.length - 1];
  return {
    word: entry?.word ?? '一击',
    prose: entry?.prose ?? '击中要害',
  };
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
  if ((c?.playerStunRounds ?? 0) > 0) {
    labels.push(`自身定身(${c?.playerStunRounds}合)`);
  }
  if ((c?.enemyStunRounds ?? 0) > 0) {
    labels.push(`${enemyName}定身(${c?.enemyStunRounds}合)`);
  }
  if (c?.activeStatuses) {
    for (const st of c.activeStatuses) {
      if (st.remainingRounds > 0) {
        labels.push(formatStatusEntryLabel(st, enemyName));
      }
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
  let warningText: string;

  if (rawDelta < 0) {
    warningText = `斩杀正道人物【${npc.name}】将折损侠义（道德 ${actualDelta}），且其人将永久离场，是否确认痛下杀手？`;
  } else if (rawDelta > 0) {
    if (actualDelta > 0) {
      warningText = `斩杀恶徒【${npc.name}】属除暴安良（道德 +${actualDelta}），但其人将永久离场，是否确认痛下杀手？`;
    } else {
      warningText = `你已身入邪道，斩杀【${npc.name}】不再增进侠义（道德 +0），且其人将永久离场，是否确认痛下杀手？`;
    }
  } else {
    warningText = `【${npc.name}】乃江湖中立之辈，斩杀不影响道德（道德 +0），但将永久离场，是否确认痛下杀手？`;
  }

  return {
    warningText,
    confirmLabel: '确认痛下杀手',
    cancelLabel: '手下留情',
    cooldownMs: 400,
  };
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

interface ExchangeParams {
  actorSide: 'player' | 'enemy';
  actorName: string;
  targetName: string;
  attackEffLv: number;
  actorHit: number;
  actorAgi: number;
  actorStr: number;
  actorAtk: number;
  actorExp: number;
  actorFp: number;
  actorFpPlus: number;
  actorHasWeapon: boolean;
  actorWeaponName: string;
  actorAttackSkill: SkillDef | null;
  damageCategory: DamageCategory;
  targetDodgeEffLv: number;
  targetParryEffLv: number;
  targetEva: number;
  targetInt: number;
  targetStr: number;
  targetPdef: number;
  targetExp: number;
  targetFpPlus: number;
  targetStunned: boolean;
  targetPhantomDodge?: boolean;
  targetDodgeSkill: SkillDef | null;
  targetParrySkill: SkillDef | null;
  activeMove?: SkillActiveMoveDef;
  passiveLifestealRatio?: number;
  customWeaponInfix?: { kind: 'guiyuan' | 'handu'; value: number } | null;
}

function joinBeatSpansWithNewlines(beats: CombatBeat[]): TextSpan[] {
  const out: TextSpan[] = [];
  for (let i = 0; i < beats.length; i += 1) {
    if (i > 0) {
      out.push({ kind: 'plain', text: '\n' });
    }
    const beat = beats[i];
    if (beat) {
      out.push(...beat.spans);
    }
  }
  return out;
}

interface SingleStrikeCoreResult {
  outcome: 'hit' | 'dodge' | 'parry' | 'special';
  bodyPart: string;
  openingProse: string;
  missProse: string;
  damageWord: string;
  formattedDamageProse: string;
  hpDamage: number;
  internalInjury: number;
  fpSpent: number;
  hitEffectNotes: string[];
}

function resolveSingleStrikeCore(
  state: GameState,
  params: ExchangeParams,
  reg: ContentRegistry,
): SingleStrikeCoreResult {
  const combatCfg = reg.balance.combat;
  const parts = reg.realms.hit_body_parts.length > 0 ? reg.realms.hit_body_parts : ['胸口'];
  const pickedPart = pickOne(state.rngState, parts);
  state.rngState = pickedPart.next;
  const bodyPart = pickedPart.item ?? '胸口';

  const atkMods = params.actorAttackSkill?.combat_modifiers ?? {
    kf_ap: 0,
    kf_dp: 0,
    kf_pp: 0,
    kf_damage: 0,
    kf_force: 0,
  };
  const dodgeMods = params.targetDodgeSkill?.combat_modifiers ?? {
    kf_ap: 0,
    kf_dp: 0,
    kf_pp: 0,
    kf_damage: 0,
    kf_force: 0,
  };
  const parryMods = params.targetParrySkill?.combat_modifiers ?? {
    kf_ap: 0,
    kf_dp: 0,
    kf_pp: 0,
    kf_damage: 0,
    kf_force: 0,
  };

  const hitBonus = params.activeMove?.hit_bonus ?? 0;
  const ap = computeKfPower(
    params.actorHit + params.attackEffLv + atkMods.kf_ap + hitBonus,
    params.actorAgi,
    params.actorExp,
    combatCfg.kf_power_divisor,
  );
  let dp = computeKfPower(
    params.targetEva + params.targetDodgeEffLv + dodgeMods.kf_dp,
    params.targetInt,
    params.targetExp,
    combatCfg.kf_power_divisor,
  );
  let pp = computeKfPower(
    params.targetEva + params.targetParryEffLv + parryMods.kf_pp,
    params.targetStr,
    params.targetExp,
    combatCfg.kf_power_divisor,
  );

  if (params.targetStunned) {
    dp = Math.max(1, Math.floor(dp / Math.max(1, combatCfg.stun_defense_divisor)));
    pp = Math.max(1, Math.floor(pp / Math.max(1, combatCfg.stun_defense_divisor)));
  }

  let openingRaw: string;
  if (params.activeMove) {
    openingRaw = params.activeMove.cast_prose;
  } else if (params.actorAttackSkill?.attack_prose && params.actorAttackSkill.attack_prose.length > 0) {
    const picked = pickOne(state.rngState, params.actorAttackSkill.attack_prose);
    state.rngState = picked.next;
    openingRaw = picked.item ?? `{attacker}身形微动，挥动{weapon}直取{target}的{part}。`;
  } else {
    openingRaw = `{attacker}身形微动，挥动{weapon}直取{target}的{part}。`;
  }
  const openingProse = formatProseTemplate(
    openingRaw,
    params.actorName,
    params.targetName,
    bodyPart,
    params.actorWeaponName,
    params.activeMove?.name ?? '',
  );

  // Single-roll tri-state hit resolution (v0.1.2 U1): 10*AP (direct hit) : 3*DP (dodge) : 2*PP (parry chip)
  const wHit = Math.max(1, 10 * ap);
  const baseDodgeWeight = Math.max(0, 3 * dp);
  const wDodge = params.targetPhantomDodge ? Math.floor(baseDodgeWeight * 1.5) : baseDodgeWeight;
  const wParry = Math.max(0, 2 * pp);
  const totalWeight = Math.max(1, wHit + wDodge + wParry);
  const rollOutcome = nextInt(state.rngState, totalWeight);
  state.rngState = rollOutcome.next;

  // Outcome 1: Light-foot dodge (3*DP) -> strictly 0 damage, 0 internal injury, 0 fpSpent, 0 on-hit effects
  if (rollOutcome.value < wDodge) {
    const dodgePool =
      params.targetDodgeSkill?.dodge_prose && params.targetDodgeSkill.dodge_prose.length > 0
        ? params.targetDodgeSkill.dodge_prose
        : reg.realms.dodge_prose.length > 0
          ? reg.realms.dodge_prose
          : ['{target}足尖轻点，险险避开了这一招。'];
    const pickedDodge = pickOne(state.rngState, dodgePool);
    state.rngState = pickedDodge.next;
    const dodgeText = formatProseTemplate(
      pickedDodge.item ?? '{target}足尖轻点，险险避开了这一招。',
      params.actorName,
      params.targetName,
      bodyPart,
      params.actorWeaponName,
    );
    return {
      outcome: 'dodge',
      bodyPart,
      openingProse,
      missProse: dodgeText,
      damageWord: '',
      formattedDamageProse: '',
      hpDamage: 0,
      internalInjury: 0,
      fpSpent: 0,
      hitEffectNotes: [],
    };
  }

  const ignorePdefPct = Math.min(1, Math.max(0, params.activeMove?.ignore_pdef_pct ?? 0));
  const effectiveTargetPdef = Math.max(0, Math.floor(params.targetPdef * (1 - ignorePdefPct)));
  const physInput = {
    attackerAtk: params.actorAtk,
    attackerStr: params.actorStr,
    attackerFp: params.actorFp,
    attackerFpPlus: params.actorFpPlus,
    hasWeapon: params.actorHasWeapon,
    kfDamage: atkMods.kf_damage,
    kfForce: atkMods.kf_force,
    targetPdef: effectiveTargetPdef,
    targetFpPlus: params.targetFpPlus,
    weaponFpDivisor: combatCfg.weapon_fp_divisor,
    unarmedInternalInjuryProb: combatCfg.unarmed_internal_injury_prob,
    damageMultiplier: params.activeMove?.damage_multiplier ?? 1,
  };

  // Outcome 2: Parry deflection (2*PP) -> strictly 0 internal injury, 25% chip damage, half fpSpent, ZERO on-hit side effects!
  if (rollOutcome.value < wDodge + wParry) {
    const parryPool =
      params.targetParrySkill?.parry_prose && params.targetParrySkill.parry_prose.length > 0
        ? params.targetParrySkill.parry_prose
        : reg.realms.parry_prose.length > 0
          ? reg.realms.parry_prose
          : ['{target}沉肩架住来势，将这一击稳稳化开。'];
    const pickedParry = pickOne(state.rngState, parryPool);
    state.rngState = pickedParry.next;
    const parryText = formatProseTemplate(
      pickedParry.item ?? '{target}沉肩架住来势，将这一击稳稳化开。',
      params.actorName,
      params.targetName,
      bodyPart,
      params.actorWeaponName,
    );

    const dmgRes = computePhysicalDamage(physInput, state.rngState);
    state.rngState = dmgRes.rng;

    const baseDamage = Math.max(1, dmgRes.hpDamage + (params.activeMove?.flat_damage_bonus ?? 0));
    const chipDamage = Math.max(
      1,
      Math.floor(baseDamage * 0.25) - Math.floor(Math.max(0, effectiveTargetPdef) / 4),
    );
    const parryFpSpent = Math.floor(dmgRes.fpSpent / 2);
    const c = state.activeCombat;

    if (params.actorSide === 'player' && c) {
      state.player.fp = Math.max(0, state.player.fp - parryFpSpent);
      c.enemyHp = Math.max(0, Math.min(c.enemyMaxHp, c.enemyHp - chipDamage));
      if (chipDamage > 1) {
        ensureCombatGrowthTracker(c).directDamageDealt += chipDamage - 1;
      }
    } else if (c) {
      c.enemyFp = Math.max(0, c.enemyFp - parryFpSpent);
      state.player.hp = Math.max(0, Math.min(state.player.maxhp, state.player.hp - chipDamage));
    }

    return {
      outcome: 'parry',
      bodyPart,
      openingProse,
      missProse: parryText,
      damageWord: '',
      formattedDamageProse: '',
      hpDamage: chipDamage,
      internalInjury: 0,
      fpSpent: parryFpSpent,
      hitEffectNotes: [],
    };
  }

  // Direct Hit! Compute physical damage & internal injury (AUD-12: spar NEVER causes internal injury!)
  const dmgRes = computePhysicalDamage(physInput, state.rngState);
  state.rngState = dmgRes.rng;

  const totalDamage = Math.max(1, dmgRes.hpDamage + (params.activeMove?.flat_damage_bonus ?? 0));
  const c = state.activeCombat;
  let internalInjury = 0;
  if (c?.mode !== 'spar') {
    const mode = params.activeMove?.internal_injury_mode ?? 'normal';
    if (mode === 'none') {
      internalInjury = 0;
    } else if (mode === 'guaranteed') {
      internalInjury = Math.max(
        Math.floor(totalDamage * 0.15),
        Math.max(0, totalDamage - effectiveTargetPdef),
      );
    } else if (mode === 'enhanced') {
      internalInjury = Math.floor(dmgRes.internalInjury * 1.5);
    } else {
      internalInjury = dmgRes.internalInjury;
    }
  }

  const hitEffectNotes: string[] = [];

  if (params.actorSide === 'player' && c) {
    state.player.fp = Math.max(0, state.player.fp - dmgRes.fpSpent);
    c.enemyMaxHp = Math.max(1, c.enemyMaxHp - internalInjury);
    c.enemyHp = Math.max(0, Math.min(c.enemyMaxHp, c.enemyHp - totalDamage));

    const track = ensureCombatGrowthTracker(c);
    track.directHitsLanded += 1;
    track.directDamageDealt += totalDamage;
    track.internalInjuryDealt += internalInjury;
    if (totalDamage > effectiveTargetPdef || internalInjury > 0) {
      track.piercedHits += 1;
    }

    // Active move fp_drain (direct hit only!)
    const fpDrain = params.activeMove?.fp_drain ?? 0;
    if (fpDrain > 0 && c.enemyFp > 0) {
      const drained = Math.min(c.enemyFp, fpDrain);
      c.enemyFp -= drained;
      if (drained > 0) hitEffectNotes.push(`扣敌内力 ${drained}`);
    }

    // Active move lifesteal_pct (direct hit only!)
    const activeLifesteal = params.activeMove?.lifesteal_pct ?? 0;
    if (activeLifesteal > 0 && state.player.hp < state.player.maxhp) {
      const heal = Math.min(
        state.player.maxhp - state.player.hp,
        Math.max(1, Math.floor(totalDamage * activeLifesteal)),
      );
      if (heal > 0) {
        state.player.hp += heal;
        hitEffectNotes.push(`回血 +${heal}`);
      }
    }

    // Passive lifesteal on normal attacks (direct hit only, capped <= 0.30!)
    if (!params.activeMove && params.passiveLifestealRatio && params.passiveLifestealRatio > 0) {
      const ratio = Math.min(0.3, params.passiveLifestealRatio);
      const heal = Math.min(
        state.player.maxhp - state.player.hp,
        Math.max(1, Math.floor(totalDamage * ratio)),
      );
      if (heal > 0) {
        state.player.hp += heal;
        hitEffectNotes.push(`吸血 +${heal}`);
      }
    }

    // Custom weapon combat infix procs (direct hit only, never when disarmed!)
    if (params.customWeaponInfix) {
      if (params.customWeaponInfix.kind === 'guiyuan' && state.player.maxfp > 0) {
        const gain = Math.min(
          Math.max(0, state.player.maxfp - state.player.fp),
          params.customWeaponInfix.value,
        );
        if (gain > 0) {
          state.player.fp += gain;
          hitEffectNotes.push(`归元回内 +${gain}`);
        }
      } else if (params.customWeaponInfix.kind === 'handu') {
        const roll = nextFloat(state.rngState);
        state.rngState = roll.next;
        if (roll.value < 0.35) {
          upsertCombatStatus(c, 'enemy', 'poison', params.customWeaponInfix.value, 2, '寒毒');
          hitEffectNotes.push(`寒毒蚀体(${params.customWeaponInfix.value}/合)`);
        }
      }
    }
  } else if (c) {
    c.enemyFp = Math.max(0, c.enemyFp - dmgRes.fpSpent);
    state.player.maxhp = Math.max(1, state.player.maxhp - internalInjury);
    state.player.hp = Math.max(0, Math.min(state.player.maxhp, state.player.hp - totalDamage));

    const fpDrain = params.activeMove?.fp_drain ?? 0;
    if (fpDrain > 0 && state.player.fp > 0) {
      const drained = Math.min(state.player.fp, fpDrain);
      state.player.fp -= drained;
      if (drained > 0) hitEffectNotes.push(`被扣内力 ${drained}`);
    }

    const activeLifesteal = params.activeMove?.lifesteal_pct ?? 0;
    if (activeLifesteal > 0 && c.enemyHp < c.enemyMaxHp) {
      const heal = Math.min(
        c.enemyMaxHp - c.enemyHp,
        Math.max(1, Math.floor(totalDamage * activeLifesteal)),
      );
      if (heal > 0) {
        c.enemyHp += heal;
        hitEffectNotes.push(`敌回血 +${heal}`);
      }
    }
  }

  const dmgProse = getDamageProse(totalDamage, params.damageCategory, reg);
  const formattedDamageProse = formatProseTemplate(
    dmgProse.prose,
    params.actorName,
    params.targetName,
    bodyPart,
    params.actorWeaponName,
    params.activeMove?.name ?? '',
  );

  return {
    outcome: params.activeMove ? 'special' : 'hit',
    bodyPart,
    openingProse,
    missProse: '',
    damageWord: dmgProse.word,
    formattedDamageProse,
    hpDamage: totalDamage,
    internalInjury,
    fpSpent: dmgRes.fpSpent,
    hitEffectNotes,
  };
}

function executeSingleStrike(
  state: GameState,
  params: ExchangeParams,
  reg: ContentRegistry,
  enemyName: string,
  options?: {
    extraFpSpent?: number;
    extraNotes?: string[];
    afterStrike?: (landedHit: boolean) => string[];
  },
): {
  outcome: 'hit' | 'dodge' | 'parry' | 'special';
  hpDamage: number;
  internalInjury: number;
  fpSpent: number;
  block: TextBlock;
} {
  const core = resolveSingleStrikeCore(state, params, reg);
  // U1 Redline #8: Parry chip NEVER triggers stun or any on-hit side effect!
  const landedDirectHit = core.outcome === 'hit' || core.outcome === 'special';
  const stunNotes = [
    ...core.hitEffectNotes,
    ...(options?.afterStrike ? options.afterStrike(landedDirectHit) : []),
    ...(options?.extraNotes ?? []),
  ];
  const totalFpSpent = core.fpSpent + (options?.extraFpSpent ?? 0);
  const skillLabel =
    params.actorAttackSkill?.name ?? (params.actorHasWeapon ? '兵刃' : '拳脚');
  const headerText = params.activeMove
    ? `【${params.actorName} → ${params.targetName}】绝招·${skillLabel}「${params.activeMove.name}」`
    : `【${params.actorName} → ${params.targetName}】${skillLabel}`;

  const frame = buildFrameSnapshot(state, enemyName, reg);
  const fpLabelPrefix = params.actorSide === 'player' ? '你耗内' : '敌耗内';

  if (core.outcome === 'dodge') {
    const missLabel = `└ ${params.targetName}：轻功闪避，未受损伤`;
    const extraParts: string[] = [];
    if (totalFpSpent > 0) extraParts.push(`${fpLabelPrefix} ${totalFpSpent}`);
    extraParts.push(...stunNotes);
    const impactText =
      extraParts.length > 0 ? `${missLabel}（${extraParts.join(' · ')}）` : missLabel;

    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
      { beatKind: 'exchange', spans: [{ kind: 'plain', text: `${core.openingProse}${core.missProse}` }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: [{ kind: 'plain', text: impactText }] },
    ];
    const block = createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
      beats,
      frameSnapshot: frame,
    });
    pushRecentLog(state, `${headerText} ${core.missProse}`);
    return {
      outcome: 'dodge',
      hpDamage: 0,
      internalInjury: 0,
      fpSpent: 0,
      block,
    };
  }

  if (core.outcome === 'parry') {
    const c = state.activeCombat;
    const isPlayerHit = params.actorSide === 'enemy';
    const mainParryText = isPlayerHit
      ? `└ 【你】招架卸力，仍受余震：气血 -${core.hpDamage}`
      : `└ ${params.targetName}：招架卸力，仍受余震：气血 -${core.hpDamage}`;

    const remHp = isPlayerHit ? state.player.hp : (c?.enemyHp ?? 0);
    const remMax = isPlayerHit ? state.player.maxhp : (c?.enemyMaxHp ?? 1);
    const remFull = isPlayerHit ? state.player.fullHp : (c?.enemyFullHp ?? 1);
    const fullHint = remMax < remFull ? `，满${remFull}` : '';
    const metaParts: string[] = [`剩 ${remHp}/${remMax}${fullHint}`];
    if (totalFpSpent > 0) metaParts.push(`${fpLabelPrefix} ${totalFpSpent}`);
    metaParts.push(...stunNotes);

    const impactSpans: TextSpan[] = [
      { kind: isPlayerHit ? 'damage' : 'accent', text: mainParryText },
      { kind: 'plain', text: `（${metaParts.join(' · ')}）` },
    ];

    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
      { beatKind: 'exchange', spans: [{ kind: 'plain', text: `${core.openingProse}${core.missProse}` }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: impactSpans },
    ];
    const block = createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
      beats,
      frameSnapshot: frame,
    });
    pushRecentLog(state, `${headerText} ${mainParryText}`);
    return {
      outcome: 'parry',
      hpDamage: core.hpDamage,
      internalInjury: 0,
      fpSpent: core.fpSpent,
      block,
    };
  }

  // Hit! Target-bound dual-color settlement (AUD-01 / AUD-09):
  // Enemy hit -> 'accent'; Player hit -> 'damage' + '【你】受创'
  const c = state.activeCombat;
  const isPlayerHit = params.actorSide === 'enemy';
  const mainDamageText = isPlayerHit
    ? `└ 【你】受创：气血 -${core.hpDamage}${core.internalInjury > 0 ? ` · 血上限 -${core.internalInjury}（内伤）` : ''}`
    : `└ ${params.targetName}：气血 -${core.hpDamage}${core.internalInjury > 0 ? ` · 血上限 -${core.internalInjury}（内伤）` : ''}`;

  const remHp = isPlayerHit ? state.player.hp : (c?.enemyHp ?? 0);
  const remMax = isPlayerHit ? state.player.maxhp : (c?.enemyMaxHp ?? 1);
  const remFull = isPlayerHit ? state.player.fullHp : (c?.enemyFullHp ?? 1);
  const fullHint = remMax < remFull ? `，满${remFull}` : '';
  const metaParts: string[] = [`剩 ${remHp}/${remMax}${fullHint}`];
  if (totalFpSpent > 0) metaParts.push(`${fpLabelPrefix} ${totalFpSpent}`);
  metaParts.push(...stunNotes);

  const impactSpans: TextSpan[] = [
    { kind: isPlayerHit ? 'damage' : 'accent', text: mainDamageText },
    { kind: 'plain', text: `（${metaParts.join(' · ')}）` },
  ];

  const exchangeText = `${core.openingProse}${core.formattedDamageProse}（${core.damageWord}）！`;
  const beats: CombatBeat[] = [
    { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
    { beatKind: 'exchange', spans: [{ kind: 'plain', text: exchangeText }] },
    { beatKind: 'impact', applyFrameAtBeat: true, spans: impactSpans },
  ];
  const block = createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
    beats,
    frameSnapshot: frame,
  });
  pushRecentLog(state, `${headerText} ${mainDamageText}`);

  return {
    outcome: core.outcome,
    hpDamage: core.hpDamage,
    internalInjury: core.internalInjury,
    fpSpent: core.fpSpent,
    block,
  };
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
  const npcProfile = deriveNpcCombatProfile(npc, reg);
  const cs = npc.combat_stats;
  const enemyStatus = summarizeCombatStatuses(state.activeCombat?.activeStatuses, 'enemy');
  const eqWeapon = cs.equipped_weapon_id ? (reg.getItem(cs.equipped_weapon_id) ?? null) : null;
  const disarmActive = enemyStatus.disarmed && npcProfile.hasWeapon;
  const ws = disarmActive ? eqWeapon?.equip_stats : undefined;

  let attackSkill = npcProfile.attackSkill;
  let attackEffLv = npcProfile.attackEffLv;
  let parrySkill = npcProfile.parrySkill;
  let parryEffLv = npcProfile.parryEffLv;

  if (disarmActive) {
    // Disarmed enemy temporarily falls back to unarmed without mutating static NpcDef
    const unarmedBasic = reg.getBasicSkillForSlot('unarmed') ?? null;
    const unarmedEqId = cs.equipped_skills.unarmed ?? null;
    attackSkill = unarmedEqId ? (reg.getSkill(unarmedEqId) ?? unarmedBasic) : unarmedBasic;
    const basicLv = unarmedBasic ? (cs.skill_levels[unarmedBasic.id] ?? 0) : 0;
    const specialLv = attackSkill && !attackSkill.is_basic ? (cs.skill_levels[attackSkill.id] ?? 0) : 0;
    attackEffLv = Math.floor(basicLv / 2) + specialLv;

    // [W1A-E1-01] Symmetrically recompute enemy parry under hasWeapon = false & unarmedSkill
    const basicParry = reg.getBasicSkillForSlot('parry') ?? null;
    const basicParryLv = basicParry ? (cs.skill_levels[basicParry.id] ?? 0) : 0;
    const eqParryId = cs.equipped_skills.parry ?? null;
    const eqParrySkill = eqParryId ? (reg.getSkill(eqParryId) ?? null) : null;
    parrySkill = basicParry;
    parryEffLv = Math.floor(basicParryLv / 2);
    if (eqParrySkill && isSkillAllowedInSlot(eqParrySkill, 'parry')) {
      if (eqParrySkill.is_basic) {
        if (eqParrySkill.slot_category === 'parry') {
          parrySkill = eqParrySkill;
          parryEffLv = Math.floor((cs.skill_levels[eqParrySkill.id] ?? 0) / 2);
        }
      } else if (
        !eqParrySkill.parry_requires_matching_attack ||
        (eqParrySkill.weapon_type === null && eqParrySkill.id === attackSkill?.id)
      ) {
        parrySkill = eqParrySkill;
        parryEffLv = Math.floor(basicParryLv / 2) + (cs.skill_levels[eqParrySkill.id] ?? 0);
      }
    }
  }

  return {
    hasWeapon: disarmActive ? false : npcProfile.hasWeapon,
    weaponName: disarmActive ? '双拳' : (eqWeapon?.name ?? '双拳'),
    attackSkill,
    attackEffLv,
    dodgeEffLv: npcProfile.dodgeEffLv,
    parryEffLv,
    dodgeSkill: npcProfile.dodgeSkill,
    parrySkill,
    forceSkill: npcProfile.forceSkill,
    damageCategory: disarmActive
      ? (attackSkill?.damage_category ?? 'blunt')
      : npcProfile.damageCategory,
    atk: Math.max(0, cs.atk - (ws?.atk ?? 0) + enemyStatus.atkDelta),
    pdef: Math.max(0, Math.min(255, cs.pdef - (ws?.pdef ?? 0) + enemyStatus.pdefDelta)),
    hit: Math.max(0, cs.hit - (ws?.hit ?? 0) + enemyStatus.hitDelta),
    eva: Math.max(0, cs.eva - (ws?.eva ?? 0) + enemyStatus.evaDelta),
    str: Math.max(1, cs.str - (ws?.str ?? 0) + enemyStatus.strDelta),
    agi: Math.max(1, cs.agi - (ws?.agi ?? 0) + enemyStatus.agiDelta),
    int: cs.int,
    status: enemyStatus,
  };
}

function chooseEnemyAiActiveMove(
  state: GameState,
  npc: NpcDef,
  enemyEff: EnemyCombatStatsResolved,
): { skill: SkillDef; move: SkillActiveMoveDef } | null {
  const aiProfile = npc.ai_profile ?? 'basic';
  if (aiProfile === 'basic') return null;

  const c = state.activeCombat;
  if (!c) return null;

  const cs = npc.combat_stats;
  // [V100-WA-D1-01] / [W1A-E1-01]: include forceSkill alongside attack/dodge/parry (deduped by move.id)
  const candidateSkills = [
    enemyEff.attackSkill,
    enemyEff.dodgeSkill,
    enemyEff.forceSkill,
    enemyEff.parrySkill,
  ];
  const seen = new Set<string>();
  const readyMoves: Array<{ skill: SkillDef; move: SkillActiveMoveDef; score: number }> = [];

  const enemyStatuses = c.activeStatuses ?? [];
  const enemyHasBuff = (kind: CombatStatusKind): boolean =>
    enemyStatuses.some((s) => s.side === 'enemy' && s.kind === kind && s.remainingRounds > 0);
  const playerHasStatus = (kind: CombatStatusKind): boolean =>
    enemyStatuses.some((s) => s.side === 'player' && s.kind === kind && s.remainingRounds > 0);

  const isLowHp = c.enemyHp < c.enemyFullHp * 0.5;

  for (const sk of candidateSkills) {
    if (!sk || sk.is_basic) continue;
    if (enemyEff.status.disarmed && sk.slot_category === 'weapon') continue;
    const lv = cs.skill_levels[sk.id] ?? 0;
    for (const move of sk.actives) {
      if (move.kind !== 'martial') continue;
      if (seen.has(move.id)) continue;
      seen.add(move.id);
      if (lv < move.unlock_level) continue;
      if ((c.enemyCooldowns?.[move.id] ?? 0) > 0) continue;
      if (c.enemyFp < move.fp_cost) continue;

      let score = move.hits === 0 ? 40 : move.hits * move.damage_multiplier * 60 + move.flat_damage_bonus;
      if (move.hits === 0) {
        const addsNewSelfBuff = (move.status_effects ?? []).some(
          (se) => se.target === 'self' && !enemyHasBuff(se.kind),
        );
        if (!addsNewSelfBuff) continue;
        score += aiProfile === 'boss' ? 140 : 90;
      }
      if ((move.target_stun_rounds ?? 0) > 0 && c.playerStunRounds === 0) {
        score += aiProfile === 'boss' ? 120 : 80;
      }
      if ((move.ignore_pdef_pct ?? 0) > 0) {
        score += aiProfile === 'boss' ? 95 : 50;
      }
      if (
        (move.status_effects ?? []).some(
          (se) => se.target === 'enemy' && !playerHasStatus(se.kind),
        )
      ) {
        score += aiProfile === 'boss' ? 85 : 55;
      }
      if (aiProfile === 'boss' && isLowHp && move.hits >= 2) {
        score += 110;
      }
      readyMoves.push({ skill: sk, move, score });
    }
  }

  if (readyMoves.length === 0) return null;

  if (aiProfile === 'master') {
    const roll = nextFloat(state.rngState);
    state.rngState = roll.next;
    if (roll.value > 0.55) return null;
  }

  readyMoves.sort((a, b) => b.score - a.score || a.move.id.localeCompare(b.move.id));
  const best = readyMoves[0];
  return best ? { skill: best.skill, move: best.move } : null;
}

function buildEnemyStrikeParams(
  state: GameState,
  npc: NpcDef,
  c: ActiveCombatState,
  playerEff: CombatEffectivePlayerProfile,
  enemyEff: EnemyCombatStatsResolved,
  attackSkill: SkillDef | null,
  activeMove?: SkillActiveMoveDef,
): ExchangeParams {
  return {
    actorSide: 'enemy',
    actorName: npc.name,
    targetName: '你',
    attackEffLv: enemyEff.attackEffLv,
    actorHit: enemyEff.hit,
    actorAgi: enemyEff.agi,
    actorStr: enemyEff.str,
    actorAtk: enemyEff.atk,
    actorExp: npc.combat_stats.exp,
    actorFp: c.enemyFp,
    actorFpPlus: c.enemyFpPlus,
    actorHasWeapon: enemyEff.hasWeapon,
    actorWeaponName: enemyEff.weaponName,
    actorAttackSkill: attackSkill,
    damageCategory: enemyEff.damageCategory,
    targetDodgeEffLv: playerEff.derived.slots.dodge.effectiveLevel,
    targetParryEffLv: playerEff.parrySlot.effectiveLevel,
    targetEva: playerEff.eva,
    targetInt: playerEff.int,
    targetStr: playerEff.str,
    targetPdef: playerEff.pdef,
    targetExp: state.player.exp,
    targetFpPlus: state.player.fpPlus,
    targetStunned: c.playerStunRounds > 0,
    targetPhantomDodge: playerEff.status.phantomDodge,
    targetDodgeSkill: playerEff.derived.slots.dodge.activeSkill,
    targetParrySkill: playerEff.parrySlot.activeSkill,
    ...(activeMove ? { activeMove } : {}),
  };
}

function buildPlayerStrikeParams(
  state: GameState,
  npc: NpcDef,
  c: ActiveCombatState,
  playerEff: CombatEffectivePlayerProfile,
  enemyEff: EnemyCombatStatsResolved,
  effectiveFpPlus: number,
  attackSkill: SkillDef | null,
  damageCategory: DamageCategory,
  activeMove?: SkillActiveMoveDef,
): ExchangeParams {
  const customSpec =
    !playerEff.disarmed &&
    playerEff.weaponItem?.id === CUSTOM_WEAPON_ITEM_ID &&
    state.player.customWeapon
      ? state.player.customWeapon
      : null;
  const customInfix =
    customSpec && (customSpec.infixKind === 'guiyuan' || customSpec.infixKind === 'handu')
      ? { kind: customSpec.infixKind, value: customSpec.infixValue }
      : null;
  return {
    actorSide: 'player',
    actorName: '你',
    targetName: npc.name,
    attackEffLv: playerEff.attackSlot.effectiveLevel,
    actorHit: playerEff.hit,
    actorAgi: playerEff.agi,
    actorStr: playerEff.str,
    actorAtk: playerEff.atk,
    actorExp: state.player.exp,
    actorFp: state.player.fp,
    actorFpPlus: effectiveFpPlus,
    actorHasWeapon: playerEff.hasWeapon,
    actorWeaponName: playerEff.weaponItem?.name ?? '双掌',
    actorAttackSkill: attackSkill,
    damageCategory,
    targetDodgeEffLv: enemyEff.dodgeEffLv,
    targetParryEffLv: enemyEff.parryEffLv,
    targetEva: enemyEff.eva,
    targetInt: enemyEff.int,
    targetStr: enemyEff.str,
    targetPdef: enemyEff.pdef,
    targetExp: npc.combat_stats.exp,
    targetFpPlus: c.enemyFpPlus,
    targetStunned: c.enemyStunRounds > 0,
    targetPhantomDodge: enemyEff.status.phantomDodge,
    targetDodgeSkill: enemyEff.dodgeSkill,
    targetParrySkill: enemyEff.parrySkill,
    passiveLifestealRatio: playerEff.derived.passiveLifestealRatio,
    customWeaponInfix: customInfix,
    ...(activeMove ? { activeMove } : {}),
  };
}

function handleEnemyTurnInPlace(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
  events: GameEvent[],
  blocks: TextBlock[],
): void {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active' || c.enemyHp <= 0 || state.player.hp <= 0) return;

  if (c.enemyStunRounds > 0) {
    c.enemyStunRounds -= 1;
    ensureCombatGrowthTracker(c).roundsFought += 1;
    const headText = `【${npc.name} · 身形受制】气机受封动弹不得，错失出手之机。`;
    const impactText = `└ ${npc.name}：定身跳过本合（余 ${c.enemyStunRounds} 合）`;
    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headText }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: [{ kind: 'plain', text: impactText }] },
    ];
    blocks.push(
      createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
        beats,
        frameSnapshot: buildFrameSnapshot(state, npc.name, reg),
      }),
    );
    events.push({ type: 'COMBAT_TURN', actor: 'enemy', outcome: 'stunned', damage: 0, internalInjury: 0 });
    return;
  }

  const playerEff = resolveCombatEffectivePlayerProfile(state, reg);
  const enemyEff = resolveCombatEffectiveEnemyProfile(state, npc, reg);

  // High-tier NPC AI (master / boss) tactical active move dispatch
  const aiPick = chooseEnemyAiActiveMove(state, npc, enemyEff);
  if (aiPick) {
    const { skill: moveSkill, move } = aiPick;
    c.enemyFp = Math.max(0, c.enemyFp - move.fp_cost);
    if (move.self_hp_cost_pct && move.self_hp_cost_pct > 0) {
      const hpCost = Math.floor(c.enemyFullHp * move.self_hp_cost_pct);
      if (hpCost > 0) {
        c.enemyHp = Math.max(1, c.enemyHp - hpCost);
      }
    }
    if (move.cooldown_rounds > 0) {
      if (!c.enemyCooldowns) c.enemyCooldowns = {};
      c.enemyCooldowns[move.id] = move.cooldown_rounds + 1;
    }

    const totalHits = Math.max(0, move.hits);
    if (totalHits === 0) {
      const statusNotes = applyStatusEffectsInPlace(
        state,
        move.status_effects,
        'enemy',
        true,
        move.name,
        'enemy_turn',
        c.enemyFullHp,
        playerEff.derived.fullHp,
      );
      if (move.self_stun_rounds > 0) {
        c.enemyStunRounds = Math.max(c.enemyStunRounds, move.self_stun_rounds);
        statusNotes.push(`敌自定身 ${move.self_stun_rounds} 合`);
      }
      const castText = formatProseTemplate(
        move.cast_prose,
        npc.name,
        '你',
        '周身',
        enemyEff.weaponName,
        move.name,
      );
      const headerText = `【${npc.name}】运起架势·${moveSkill.name}「${move.name}」`;
      const detail =
        statusNotes.length > 0
          ? `└ 效果：${statusNotes.join(' · ')}${move.fp_cost > 0 ? `（敌耗内 ${move.fp_cost}）` : ''}`
          : `└ 效果：真气运转就绪`;
      const beats: CombatBeat[] = [
        { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
        { beatKind: 'posture', applyFrameAtBeat: true, spans: [{ kind: 'plain', text: `${castText}\n${detail}` }] },
      ];
      blocks.push(
        createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
          beats,
          frameSnapshot: buildFrameSnapshot(state, npc.name, reg),
        }),
      );
      events.push({ type: 'COMBAT_TURN', actor: 'enemy', outcome: 'special', damage: 0, internalInjury: 0 });
      pushRecentLog(state, `${headerText} ${detail}`);
      ensureCombatGrowthTracker(c).roundsFought += 1;
      return;
    }

    const enemyStrikeBase = buildEnemyStrikeParams(state, npc, c, playerEff, enemyEff, moveSkill, move);

    const applyEnemyMovePostEffects = (landedAnyDirectHit: boolean): string[] => {
      const notes = applyStatusEffectsInPlace(
        state,
        move.status_effects,
        'enemy',
        landedAnyDirectHit,
        move.name,
        'enemy_turn',
        c.enemyFullHp,
        playerEff.derived.fullHp,
      );
      if (landedAnyDirectHit && move.target_stun_rounds && move.target_stun_rounds > 0) {
        c.playerStunRounds = Math.max(c.playerStunRounds, move.target_stun_rounds);
        notes.push(`你被定身 ${move.target_stun_rounds} 合`);
      }
      if (move.self_stun_rounds > 0) {
        c.enemyStunRounds = Math.max(c.enemyStunRounds, move.self_stun_rounds);
        notes.push(`敌自身定身 ${move.self_stun_rounds} 合`);
      }
      return notes;
    };

    if (totalHits === 1) {
      const res = executeSingleStrike(state, enemyStrikeBase, reg, npc.name, {
        extraFpSpent: move.fp_cost,
        afterStrike: (landedHit) => applyEnemyMovePostEffects(landedHit),
      });
      ensureCombatGrowthTracker(c).roundsFought += 1;
      recordPlayerDefenseSkills(c, playerEff, res.outcome);
      blocks.push(res.block);
      events.push({
        type: 'COMBAT_TURN',
        actor: 'enemy',
        outcome: res.outcome,
        damage: res.hpDamage,
        internalInjury: res.internalInjury,
      });
      return;
    }

    let landedCount = 0;
    let parryCount = 0;
    let dodgeCount = 0;
    let attemptedCount = 0;
    let totalHpDamage = 0;
    let totalInternalInjury = 0;
    let totalStrikeFpSpent = 0;
    let firstOpeningProse = '';
    const hitSummaries: string[] = [];
    const hitNotes: string[] = [];

    for (let h = 0; h < totalHits; h += 1) {
      if (state.player.hp <= 0) break;
      const core = resolveSingleStrikeCore(
        state,
        { ...enemyStrikeBase, actorFp: c.enemyFp, targetStunned: c.playerStunRounds > 0 },
        reg,
      );
      attemptedCount += 1;
      if (h === 0) firstOpeningProse = core.openingProse;
      totalStrikeFpSpent += core.fpSpent;
      hitNotes.push(...core.hitEffectNotes);
      if (core.outcome === 'hit' || core.outcome === 'special') {
        landedCount += 1;
        totalHpDamage += core.hpDamage;
        totalInternalInjury += core.internalInjury;
        hitSummaries.push(`第${h + 1}击命中（-${core.hpDamage}）`);
      } else if (core.outcome === 'parry') {
        parryCount += 1;
        totalHpDamage += core.hpDamage;
        hitSummaries.push(`第${h + 1}击招架（余震-${core.hpDamage}）`);
      } else {
        dodgeCount += 1;
        hitSummaries.push(`第${h + 1}击闪避`);
      }
      events.push({
        type: 'COMBAT_TURN',
        actor: 'enemy',
        outcome: core.outcome,
        damage: core.hpDamage,
        internalInjury: core.internalInjury,
      });
    }

    const postNotes = [...hitNotes, ...applyEnemyMovePostEffects(landedCount > 0)];
    ensureCombatGrowthTracker(c).roundsFought += 1;
    if (dodgeCount > 0) {
      recordPlayerDefenseSkills(c, playerEff, 'dodge');
    }
    if (parryCount > 0) {
      recordPlayerDefenseSkills(c, playerEff, 'parry');
    }
    if (landedCount > 0 && dodgeCount === 0 && parryCount === 0) {
      recordPlayerDefenseSkills(c, playerEff, 'hit');
    }
    const totalFpUsed = move.fp_cost + totalStrikeFpSpent;
    const headerText = `【${npc.name} → 你】绝招·${moveSkill.name}「${move.name}」（${totalHits}段）`;
    const exchangeText = `${firstOpeningProse}\n· ${hitSummaries.join('；')}。`;
    const metaParts = [`你剩 ${state.player.hp}/${state.player.maxhp}`];
    if (totalFpUsed > 0) metaParts.push(`敌耗内 ${totalFpUsed}`);
    metaParts.push(...postNotes);
    const impactText =
      totalHpDamage > 0
        ? `└ 【你】受创：连中 ${landedCount}/${attemptedCount} 招${parryCount > 0 ? `（招架 ${parryCount} 招）` : ''}，气血 -${totalHpDamage}${totalInternalInjury > 0 ? ` · 血上限 -${totalInternalInjury}（内伤）` : ''}`
        : `└ 【你】身法灵动，${attemptedCount} 招尽数避过`;
    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
      { beatKind: 'exchange', spans: [{ kind: 'plain', text: exchangeText }] },
      {
        beatKind: 'impact',
        applyFrameAtBeat: true,
        spans: [
          { kind: totalHpDamage > 0 ? 'damage' : 'plain', text: impactText },
          { kind: 'plain', text: `（${metaParts.join(' · ')}）` },
        ],
      },
    ];
    blocks.push(
      createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
        beats,
        frameSnapshot: buildFrameSnapshot(state, npc.name, reg),
      }),
    );
    pushRecentLog(state, `${headerText} 气血-${totalHpDamage}`);
    return;
  }

  const res = executeSingleStrike(
    state,
    buildEnemyStrikeParams(state, npc, c, playerEff, enemyEff, enemyEff.attackSkill),
    reg,
    npc.name,
  );

  ensureCombatGrowthTracker(c).roundsFought += 1;
  recordPlayerDefenseSkills(c, playerEff, res.outcome);
  blocks.push(res.block);
  events.push({
    type: 'COMBAT_TURN',
    actor: 'enemy',
    outcome: res.outcome,
    damage: res.hpDamage,
    internalInjury: res.internalInjury,
  });
}

function grantDuelRewardsInPlace(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
  events: GameEvent[],
): string[] {
  const summaries: string[] = [];
  const cs = npc.combat_stats;
  const override = state.npcOverrides[npc.id] ?? {};
  override.defeatedCount = (override.defeatedCount ?? 0) + 1;
  state.npcOverrides[npc.id] = override;

  if (cs.gold_drop && cs.gold_drop > 0) {
    state.player.gold += cs.gold_drop;
    summaries.push(`银两 +${cs.gold_drop}`);
  }

  for (const drop of npc.drops) {
    const roll = nextFloat(state.rngState);
    state.rngState = roll.next;
    if (roll.value <= drop.chance) {
      const span = Math.max(1, drop.max - drop.min + 1);
      const qtyRoll = nextInt(state.rngState, span);
      state.rngState = qtyRoll.next;
      const qty = drop.min + qtyRoll.value;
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
  span: TextBlock['spans'][number],
  result: Extract<GameEvent, { type: 'COMBAT_ENDED' }>['result'],
  killed?: boolean,
): true {
  blocks.push(createTextBlock(state, 'system_notice', [span]));
  events.push(
    killed !== undefined
      ? { type: 'COMBAT_ENDED', enemyId: npc.id, result, killed }
      : { type: 'COMBAT_ENDED', enemyId: npc.id, result },
  );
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

  // 1) Enemy defeated
  if (c.enemyHp <= 0) {
    if (c.mode === 'spar') {
      const override = state.npcOverrides[npc.id] ?? {};
      override.defeatedCount = (override.defeatedCount ?? 0) + 1;
      state.npcOverrides[npc.id] = override;
      const growth = finishSparExitGrowth(state, npc, 'spar_win', c, reg);
      const gradNote = markTeacherGraduatedInPlace(state, npc, true);
      const msg = `${appendGrowthText(
        `切磋点到为止，你略胜【${npc.name}】一筹！双方收招抱拳，气血内力已如常复原（点到为止，不伤性命）。`,
        growth,
      )}${gradNote}`;
      return pushCombatEndedNotice(state, npc, blocks, events, msg, { kind: 'emphasis', text: msg }, 'spar_win');
    }

    if (npc.killable) {
      c.phase = 'post_combat_choice';
      blocks.push(buildPostCombatChoiceBlock(state, npc));
      return true;
    }

    // Non-killable duel settles directly as spare.
    const { growthTrack, enemyFullHp } = c;
    const rewards = grantDuelRewardsInPlace(state, npc, reg, events);
    const growth = applyCombatGrowthInPlace(state, npc, 'duel', 'duel_win', growthTrack, enemyFullHp, reg);
    state.activeCombat = null;
    advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
    let bountySuffix = '';
    if (
      state.activeBounty &&
      state.activeBounty.enemyId === npc.id &&
      state.activeBounty.status === 'active'
    ) {
      state.activeBounty.status = 'completed';
      const issuerName = reg.getNpc(state.activeBounty.issuerNpcId)?.name ?? state.activeBounty.issuerNpcId;
      bountySuffix = `悬赏目标已伏诛，请回【${issuerName}】处领赏（赏银 ${state.activeBounty.rewardGold} 两）！`;
    }
    const gradNote = markTeacherGraduatedInPlace(state, npc, false);
    const rewardText = rewards.length > 0 ? `战利：${rewards.join('、')}。` : '';
    const msg = `${appendGrowthText(`你击败了【${npc.name}】，对方抱拳退走。${rewardText}${bountySuffix}`, growth)}${gradNote}`;
    return pushCombatEndedNotice(state, npc, blocks, events, msg, { kind: 'emphasis', text: msg }, 'victory', false);
  }

  // 2) Player defeated
  if (state.player.hp <= 0) {
    if (c.mode === 'spar') {
      const growth = finishSparExitGrowth(state, npc, 'spar_loss', c, reg);
      const msg = appendGrowthText(
        `你在切磋中不敌【${npc.name}】，对方及时收势，双方点到为止，气血内力已如常复原（无死亡惩罚）。`,
        growth,
      );
      return pushCombatEndedNotice(state, npc, blocks, events, msg, { kind: 'plain', text: msg }, 'spar_loss');
    }

    const { growthTrack, enemyFullHp } = c;
    // Righteous player vs righteous NPC -> mercy in place
    if (
      state.player.morals >= reg.balance.character.righteous_morals_threshold &&
      npc.alignment === 'righteous'
    ) {
      state.player.hp = 1;
      state.activeCombat = null;
      const growth = applyCombatGrowthInPlace(state, npc, 'duel', 'defeat', growthTrack, enemyFullHp, reg);
      advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
      const msg = appendGrowthText(
        `【${npc.name}】见你品行端正、重义守礼，手下留情未取你性命，你勉力撑起身子喘息。`,
        growth,
      );
      return pushCombatEndedNotice(state, npc, blocks, events, msg, { kind: 'emphasis', text: msg }, 'defeat');
    }

    // True defeat -> resurrect at homeNodeId with full outer HP (QoL-3) and STRICTLY clear previousNodeId (PT-E1-03)
    state.activeCombat = null;
    state.currentNodeId = state.homeNodeId;
    state.previousNodeId = null;
    markNodeVisited(state, state.homeNodeId);
    const growth = applyCombatGrowthInPlace(state, npc, 'duel', 'defeat', growthTrack, enemyFullHp, reg);
    syncPlayerDerivedCaps(state, reg);
    state.player.maxhp = state.player.fullHp;
    state.player.hp = state.player.maxhp;
    advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
    const homeName = reg.getNode(state.homeNodeId)?.name ?? '家中';
    const msg = appendGrowthText(
      `你眼前一黑，重伤昏迷。恍惚间魂游幽冥，幸得还阳苏醒于【${homeName}】，气血内伤均已尽复。`,
      growth,
    );
    return pushCombatEndedNotice(
      state,
      npc,
      blocks,
      events,
      msg,
      { kind: 'warning', text: msg, meta: { severity: 'danger' } },
      'defeat',
    );
  }

  // 3) Max rounds draw cap
  if (c.round >= reg.balance.combat.max_rounds_draw) {
    const wasSpar = c.mode === 'spar';
    let growth: CombatGrowthSettlement;
    if (wasSpar) {
      growth = finishSparExitGrowth(state, npc, 'draw', c, reg);
    } else {
      const { growthTrack, enemyFullHp } = c;
      state.activeCombat = null;
      advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
      growth = applyCombatGrowthInPlace(state, npc, 'duel', 'draw', growthTrack, enemyFullHp, reg);
    }
    const baseMsg = wasSpar
      ? `双方切磋逾 ${reg.balance.combat.max_rounds_draw} 合仍难分高下，各自收招作罢，气血内力已如常复原。`
      : `双方大战逾 ${reg.balance.combat.max_rounds_draw} 合仍难分高下，各自收招作罢。`;
    const msg = appendGrowthText(baseMsg, growth, true);
    return pushCombatEndedNotice(state, npc, blocks, events, msg, { kind: 'plain', text: msg }, 'fled');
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
  if (c.activeStatuses && c.activeStatuses.length > 0) {
    const playerPoison = summarizeCombatStatuses(c.activeStatuses, 'player').poisonDamagePerRound;
    const enemyPoison = summarizeCombatStatuses(c.activeStatuses, 'enemy').poisonDamagePerRound;
    const poisonParts: string[] = [];

    if (enemyPoison > 0 && c.enemyHp > 0) {
      c.enemyHp = Math.max(0, c.enemyHp - enemyPoison);
      poisonParts.push(`${npc.name}毒发气血 -${enemyPoison}（剩 ${c.enemyHp}/${c.enemyMaxHp}）`);
    }
    if (playerPoison > 0 && state.player.hp > 0) {
      state.player.hp = Math.max(0, state.player.hp - playerPoison);
      poisonParts.push(`【你】毒发气血 -${playerPoison}（剩 ${state.player.hp}/${state.player.maxhp}）`);
    }

    // Decrement all status durations and cleanly prune expired statuses
    const nextStatuses: CombatStatusEntry[] = [];
    for (const st of c.activeStatuses) {
      const rem = st.remainingRounds - 1;
      if (rem > 0) {
        nextStatuses.push({ ...st, remainingRounds: rem });
      }
    }
    c.activeStatuses = nextStatuses;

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
      if (checkAndResolveCombatEndInPlace(state, npc, reg, events, blocks)) {
        return;
      }
    }
  }

  c.round += 1;
  c.turn = 'player';
  c.usedItemThisRound = false;
  c.switchedSkillThisRound = false;
  const tickCooldowns = (cds: Record<string, number> | undefined, skip?: string): void => {
    if (!cds) return;
    for (const key of Object.keys(cds)) {
      if (key === skip) continue;
      const cur = cds[key] ?? 0;
      if (cur > 0) cds[key] = cur - 1;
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

  const initRoll = nextInt(state.rngState, 2);
  state.rngState = initRoll.next;
  const playerFirst = initRoll.value === 0;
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

  const textBlocks: TextBlock[] = [
    createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: initText }]),
  ];
  pushRecentLog(state, initText);

  if (!playerFirst) {
    handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
    if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
      state.activeCombat.turn = 'player';
    }
  }

  return { accepted: true, events, textBlocks };
}

export interface CombatStrikeOptions {
  fpPlusOverride?: number;
}

export function resolveCombatAttackInPlace(
  state: GameState,
  reg: ContentRegistry,
  options?: CombatStrikeOptions,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return rejectCombat('当前不在可出招的战斗状态。');
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  if (!npc) return rejectCombat('对手数据丢失。');

  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];

  if (c.playerStunRounds > 0) {
    c.playerStunRounds -= 1;
    const headText = '【你 · 定身】身形受制，本合暂不能出手、吸气或逃跑。';
    const impactText = `└ 你：定身跳过本合（余 ${c.playerStunRounds} 合）`;
    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'warning', text: headText }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: [{ kind: 'plain', text: impactText }] },
    ];
    textBlocks.push(
      createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
        beats,
        frameSnapshot: buildFrameSnapshot(state, npc.name, reg),
      }),
    );
    events.push({ type: 'COMBAT_TURN', actor: 'player', outcome: 'stunned', damage: 0, internalInjury: 0 });
  } else {
    const playerEff = resolveCombatEffectivePlayerProfile(state, reg);
    const enemyEff = resolveCombatEffectiveEnemyProfile(state, npc, reg);

    const maxAllowedFpPlus = Math.min(
      state.player.maxfp,
      Math.floor(playerEff.derived.slots.force.effectiveLevel / 2),
    );
    const useOverride = options?.fpPlusOverride !== undefined;
    const effectiveFpPlus = useOverride
      ? clampInt(options.fpPlusOverride ?? 0, 0, Math.max(0, maxAllowedFpPlus))
      : state.player.fpPlus;
    const autoNotes = useOverride && effectiveFpPlus > 0 ? [`自动加力 +${effectiveFpPlus}`] : undefined;

    const res = executeSingleStrike(
      state,
      buildPlayerStrikeParams(
        state,
        npc,
        c,
        playerEff,
        enemyEff,
        effectiveFpPlus,
        playerEff.attackSlot.activeSkill,
        playerEff.damageCategory,
      ),
      reg,
      npc.name,
      autoNotes ? { extraNotes: autoNotes } : undefined,
    );
    recordPlayerNormalAttackSkills(c, playerEff, res.fpSpent);
    textBlocks.push(res.block);
    events.push({
      type: 'COMBAT_TURN',
      actor: 'player',
      outcome: res.outcome,
      damage: res.hpDamage,
      internalInjury: res.internalInjury,
    });
  }

  if (checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    return { accepted: true, events, textBlocks };
  }

  handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
  if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    advanceRoundBookkeeping(state, npc, reg, events, textBlocks);
  }
  return { accepted: true, events, textBlocks };
}

export function resolveCombatSpecialInPlace(
  state: GameState,
  activeId: string,
  reg: ContentRegistry,
  options?: CombatStrikeOptions,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return rejectCombat('当前不在可施展绝招的战斗状态。');
  if (c.playerStunRounds > 0) {
    return rejectCombat(`你正被定身（余 ${c.playerStunRounds} 合），无法施展绝招，点「跳过本合」缓过即可。`);
  }
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  const entry = reg.getActiveMove(activeId);
  if (!npc || !entry) return rejectCombat('未找到该绝招定义。');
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
  const availableActives = collectPlayerCombatActives(state, reg);
  const matchedActive = availableActives.find((a) => a.move.id === activeId);
  if (!matchedActive) {
    return rejectCombat(`需先装配并匹配【${skill.name}】（含对应兵器）才可施展【${move.name}】。`);
  }
  if (matchedActive.blockedByDisarm) {
    return rejectCombat(`你已被缴械，暂无法施展兵刃绝招【${move.name}】（战后自动取回兵刃）。`);
  }

  const cd = c.playerCooldowns[activeId] ?? 0;
  if (cd > 0) return rejectCombat(`【${move.name}】冷却中，还需 ${cd} 回合才可再次施放。`);
  if (state.player.fp < move.fp_cost) {
    const forceSlot = playerEff.derived.slots.force;
    const hasSectForce = Boolean(
      forceSlot.activeSkill && !forceSlot.activeSkill.is_basic && forceSlot.specialLevel > 0,
    );
    const prefix = `【${move.name}】施放需 ${move.fp_cost} 内力`;
    const curFp = `${state.player.fp}/${state.player.maxfp}`;
    if (state.player.maxfp < move.fp_cost) {
      return rejectCombat(
        hasSectForce
          ? `${prefix}（当前上限 ${state.player.maxfp}）：战后去「休整 → 打坐修内」提升内力上限即可施放。`
          : `${prefix}（当前 ${curFp}）：战后在「武学」装配内功心法，再去「休整 → 打坐修内」修出内力即可施放。`,
      );
    }
    return rejectCombat(
      `${prefix}（当前 ${curFp}）：内力已耗，战后在「休整」打坐回气或客栈休息即可回满。`,
    );
  }

  state.player.fp -= move.fp_cost;
  const selfHpCostNotes: string[] = [];
  if (move.self_hp_cost_pct && move.self_hp_cost_pct > 0) {
    const hpCost = Math.floor(playerEff.derived.fullHp * move.self_hp_cost_pct);
    if (hpCost > 0) {
      const actual = Math.min(Math.max(0, state.player.hp - 1), hpCost);
      if (actual > 0) {
        state.player.hp -= actual;
        selfHpCostNotes.push(`自损气血 ${actual}`);
      }
    }
  }
  if (move.cooldown_rounds > 0) {
    // AUD-13: turn-consuming moves skip end-of-same-round decrement; free moves carry +1 so end-of-round leaves exact cooldown_rounds.
    c.playerCooldowns[activeId] = move.cooldown_rounds + (move.consumes_turn ? 0 : 1);
  }

  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];
  const enemyEff = resolveCombatEffectiveEnemyProfile(state, npc, reg);
  const weaponName = playerEff.weaponItem?.name ?? '双掌';

  const totalHits = resolveEffectiveActiveMoveHits(state, move, reg);

  const playerTimingMode: StatusTimingMode = move.consumes_turn
    ? 'player_consumes_turn'
    : 'player_free_turn';

  // [ENG-V100-05] hits === 0 posture/buff move: skips hit/dodge/parry roll & NEVER spends fpPlus!
  if (totalHits === 0) {
    const statusNotes = applyStatusEffectsInPlace(
      state,
      move.status_effects,
      'player',
      true,
      move.name,
      playerTimingMode,
      c.enemyFullHp,
      playerEff.derived.fullHp,
    );
    if (move.target_stun_rounds && move.target_stun_rounds > 0) {
      c.enemyStunRounds = Math.max(c.enemyStunRounds, move.target_stun_rounds);
      statusNotes.push(`敌定身 ${move.target_stun_rounds} 合`);
    }
    if (move.self_stun_rounds > 0) {
      c.playerStunRounds = Math.max(c.playerStunRounds, move.self_stun_rounds);
      statusNotes.push(`自身定身 ${move.self_stun_rounds} 合`);
    }
    const castProse = formatProseTemplate(
      move.cast_prose,
      '你',
      npc.name,
      '周身',
      weaponName,
      move.name,
    );
    const metaParts: string[] = [];
    if (move.fp_cost > 0) metaParts.push(`你耗内 ${move.fp_cost}`);
    metaParts.push(...selfHpCostNotes, ...statusNotes);
    const headerText = `【你】架势·${skill.name}「${move.name}」`;
    const postureLine = `└ 效果：${metaParts.length > 0 ? metaParts.join(' · ') : '蓄势完毕'}`;
    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
      {
        beatKind: 'posture',
        applyFrameAtBeat: true,
        spans: [{ kind: 'plain', text: `${castProse}\n${postureLine}` }],
      },
    ];
    recordPlayerSpecialSkills(c, skill, playerEff, move.fp_cost, reg);
    textBlocks.push(
      createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
        beats,
        frameSnapshot: buildFrameSnapshot(state, npc.name, reg),
      }),
    );
    events.push({ type: 'COMBAT_TURN', actor: 'player', outcome: 'special', damage: 0, internalInjury: 0 });
    pushRecentLog(state, `${headerText} ${postureLine}`);

    if (checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
      return { accepted: true, events, textBlocks };
    }
    if (move.consumes_turn) {
      handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
      if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
        advanceRoundBookkeeping(state, npc, reg, events, textBlocks, move.cooldown_rounds > 0 ? activeId : undefined);
      }
    }
    return { accepted: true, events, textBlocks };
  }

  const applyMovePostEffects = (landedAnyDirectHit: boolean): string[] => {
    const notes: string[] = [
      ...selfHpCostNotes,
      ...applyStatusEffectsInPlace(
        state,
        move.status_effects,
        'player',
        landedAnyDirectHit,
        move.name,
        playerTimingMode,
        c.enemyFullHp,
        playerEff.derived.fullHp,
      ),
    ];
    if (landedAnyDirectHit && move.target_stun_rounds && move.target_stun_rounds > 0) {
      c.enemyStunRounds = Math.max(c.enemyStunRounds, move.target_stun_rounds);
      notes.push(`敌定身 ${move.target_stun_rounds} 合`);
    }
    if (move.self_stun_rounds > 0) {
      c.playerStunRounds = Math.max(c.playerStunRounds, move.self_stun_rounds);
      notes.push(`自身定身 ${move.self_stun_rounds} 合`);
    }
    return notes;
  };

  const maxAllowedFpPlus = Math.min(
    state.player.maxfp,
    Math.floor(playerEff.derived.slots.force.effectiveLevel / 2),
  );
  const useOverride = options?.fpPlusOverride !== undefined;
  const effectiveFpPlus = useOverride
    ? clampInt(options.fpPlusOverride ?? 0, 0, Math.max(0, maxAllowedFpPlus))
    : state.player.fpPlus;
  const autoNotes = useOverride && effectiveFpPlus > 0 ? [`自动加力 +${effectiveFpPlus}`] : [];

  const strikeParamsBase = buildPlayerStrikeParams(
    state,
    npc,
    c,
    playerEff,
    enemyEff,
    effectiveFpPlus,
    skill,
    skill.damage_category ?? playerEff.damageCategory,
    move,
  );

  if (totalHits === 1) {
    const res = executeSingleStrike(
      state,
      { ...strikeParamsBase, actorFp: state.player.fp },
      reg,
      npc.name,
      {
        extraFpSpent: move.fp_cost,
        ...(autoNotes.length > 0 ? { extraNotes: autoNotes } : {}),
        afterStrike: (landedHit) => applyMovePostEffects(landedHit),
      },
    );
    recordPlayerSpecialSkills(c, skill, playerEff, move.fp_cost + res.fpSpent, reg);
    textBlocks.push(res.block);
    events.push({
      type: 'COMBAT_TURN',
      actor: 'player',
      outcome: res.outcome,
      damage: res.hpDamage,
      internalInjury: res.internalInjury,
    });
  } else {
    // Multi-hit active move (hits: 2..6): single shared opening header + compact per-hit lines + aggregated impact!
    let landedCount = 0;
    let parryCount = 0;
    let attemptedCount = 0;
    let totalHpDamage = 0;
    let totalInternalInjury = 0;
    let totalStrikeFpSpent = 0;
    let firstOpeningProse = '';
    const hitSummaries: string[] = [];
    const perHitNotes: string[] = [];

    for (let h = 0; h < totalHits; h += 1) {
      if (c.enemyHp <= 0) break;
      const core = resolveSingleStrikeCore(
        state,
        { ...strikeParamsBase, actorFp: state.player.fp, targetStunned: c.enemyStunRounds > 0 },
        reg,
      );
      attemptedCount += 1;
      if (h === 0) firstOpeningProse = core.openingProse;
      totalStrikeFpSpent += core.fpSpent;
      perHitNotes.push(...core.hitEffectNotes);
      if (core.outcome === 'hit' || core.outcome === 'special') {
        landedCount += 1;
        totalHpDamage += core.hpDamage;
        totalInternalInjury += core.internalInjury;
        hitSummaries.push(
          `第${h + 1}击命中${core.bodyPart}（${core.damageWord}，-${core.hpDamage}${core.internalInjury > 0 ? `/血上限-${core.internalInjury}` : ''}）`,
        );
      } else if (core.outcome === 'parry') {
        parryCount += 1;
        totalHpDamage += core.hpDamage;
        hitSummaries.push(`第${h + 1}击被招架（余震 -${core.hpDamage}）`);
      } else {
        hitSummaries.push(`第${h + 1}击被闪避`);
      }
      events.push({
        type: 'COMBAT_TURN',
        actor: 'player',
        outcome: core.outcome,
        damage: core.hpDamage,
        internalInjury: core.internalInjury,
      });
    }

    // U1 Redline #8: landedCount counts ONLY direct hits; parry chip NEVER triggers target stun/debuffs!
    const stunNotes = [...perHitNotes, ...applyMovePostEffects(landedCount > 0)];
    const totalFpUsed = move.fp_cost + totalStrikeFpSpent;
    recordPlayerSpecialSkills(c, skill, playerEff, totalFpUsed, reg);
    const frame = buildFrameSnapshot(state, npc.name, reg);
    const headerText = `【你 → ${npc.name}】绝招·${skill.name}「${move.name}」（${totalHits}段）`;
    const exchangeText = `${firstOpeningProse}\n· ${hitSummaries.join('；')}。`;

    let impactSpans: TextSpan[];
    if (totalHpDamage > 0) {
      let mainText: string;
      if (landedCount > 0 && parryCount > 0) {
        mainText = `└ 合计：${npc.name} 连中 ${landedCount}/${attemptedCount} 招（另招架 ${parryCount} 招），气血 -${totalHpDamage}${totalInternalInjury > 0 ? ` · 血上限 -${totalInternalInjury}（内伤）` : ''}`;
      } else if (landedCount > 0) {
        mainText = `└ 合计：${npc.name} 连中 ${landedCount}/${attemptedCount} 招，气血 -${totalHpDamage}${totalInternalInjury > 0 ? ` · 血上限 -${totalInternalInjury}（内伤）` : ''}`;
      } else {
        mainText = `└ 合计：${npc.name} 招架卸力 ${parryCount}/${attemptedCount} 招，仍受余震气血 -${totalHpDamage}`;
      }
      const fullHint = c.enemyMaxHp < c.enemyFullHp ? `，满${c.enemyFullHp}` : '';
      const metaParts = [`剩 ${c.enemyHp}/${c.enemyMaxHp}${fullHint}`];
      if (totalFpUsed > 0) metaParts.push(`你耗内 ${totalFpUsed}`);
      metaParts.push(...stunNotes, ...autoNotes);
      impactSpans = [
        { kind: 'accent', text: mainText },
        { kind: 'plain', text: `（${metaParts.join(' · ')}）` },
      ];
    } else {
      const metaParts: string[] = [];
      if (totalFpUsed > 0) metaParts.push(`你耗内 ${totalFpUsed}`);
      metaParts.push(...stunNotes, ...autoNotes);
      const suffix = metaParts.length > 0 ? `（${metaParts.join(' · ')}）` : '';
      impactSpans = [
        { kind: 'plain', text: `└ 合计：${attemptedCount} 招尽数落空，未伤及${npc.name}${suffix}` },
      ];
    }

    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
      { beatKind: 'exchange', spans: [{ kind: 'plain', text: exchangeText }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: impactSpans },
    ];
    textBlocks.push(
      createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
        beats,
        frameSnapshot: frame,
      }),
    );
    pushRecentLog(state, `${headerText} 共损气血-${totalHpDamage}`);
  }

  if (checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    return { accepted: true, events, textBlocks };
  }

  if (move.consumes_turn) {
    handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
    if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
      advanceRoundBookkeeping(state, npc, reg, events, textBlocks, move.cooldown_rounds > 0 ? activeId : undefined);
    }
  }
  return { accepted: true, events, textBlocks };
}

/**
 * In-combat Qi inhale: recovers ONLY outer HP up to maxhp (NEVER heals maxhp internal injury!).
 * Free in 'classic_free', consumes turn in 'balanced'.
 */
export function resolveCombatInhaleInPlace(
  state: GameState,
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return rejectCombat('当前不在战斗之中。');
  // AUD-13: Balanced turn-consuming inhale cannot bypass playerStunRounds.
  if (state.config.combatFreeActionMode === 'balanced' && c.playerStunRounds > 0) {
    return rejectCombat('你正被定身，真气受阻，本回合无法吸气！');
  }
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  if (!npc) return rejectCombat('对手数据丢失。');
  const missingHp = state.player.maxhp - state.player.hp;
  if (missingHp <= 0) {
    return rejectCombat(
      state.player.maxhp < state.player.fullHp
        ? '外伤气血已满，战中吸气无法治愈内伤，请服金创药或脱战后再行疗伤。'
        : '当前气血充盈，无需吸气。',
    );
  }
  if (state.player.fp <= 0) return rejectCombat('内力枯竭，无法吸气回血。');

  const playerStats = derivePlayerStats(state.player, reg);
  const fpKfLv = playerStats.slots.force.effectiveLevel;
  const fullCost = computeInhaleRecoveryCost(missingHp, fpKfLv);

  let recoveredHp: number;
  let spentFp: number;
  if (state.player.fp >= fullCost) {
    recoveredHp = missingHp;
    spentFp = fullCost;
  } else {
    spentFp = state.player.fp;
    recoveredHp = Math.max(1, Math.min(missingHp, Math.floor((missingHp * spentFp) / Math.max(1, fullCost))));
  }

  state.player.fp = Math.max(0, state.player.fp - spentFp);
  state.player.hp = Math.min(state.player.maxhp, state.player.hp + recoveredHp);
  if (spentFp > 0) {
    addForceUseWeight(ensureCombatGrowthTracker(c), playerStats.slots.force);
  }

  const events: GameEvent[] = [{ type: 'STAT_CHANGED', summary: `吸气回复气血 +${recoveredHp}` }];
  const msg = `└ 你：吸气平复，气血 +${recoveredHp}（耗内 ${spentFp} · 现 ${state.player.hp}/${state.player.maxhp}）`;
  const textBlocks: TextBlock[] = [
    createTextBlock(
      state,
      'combat_turn',
      [
        { kind: 'heal', text: `└ 你：吸气平复，气血 +${recoveredHp}` },
        { kind: 'plain', text: `（耗内 ${spentFp} · 现 ${state.player.hp}/${state.player.maxhp}）` },
      ],
      { frameSnapshot: buildFrameSnapshot(state, npc.name, reg) },
    ),
  ];
  pushRecentLog(state, msg);

  if (state.config.combatFreeActionMode === 'balanced') {
    handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
    if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
      advanceRoundBookkeeping(state, npc, reg, events, textBlocks);
    }
  }

  return { accepted: true, events, textBlocks };
}

export function resolveCombatUseItemInPlace(
  state: GameState,
  itemId: string,
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return rejectCombat('当前不在战斗之中。');
  if (c.mode === 'spar') return rejectCombat('切磋点到为止且战后自动复原，无需白费丹药。');
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  const item = resolvePlayerItemDef(state.player, reg, itemId);
  if (!npc || !item) return rejectCombat('未找到该物品。');
  if (!item.usable_in_combat) return rejectCombat(`【${item.name}】无法在战斗中使用。`);
  if (state.config.combatFreeActionMode === 'balanced' && c.usedItemThisRound) {
    return rejectCombat('本回合已服药一次（平衡模式每回合限免费 1 次），请出招或下回合再用。');
  }
  if (!state.inventory.some((e) => e.itemId === itemId && e.quantity > 0)) {
    return rejectCombat(`行囊中已无【${item.name}】。`);
  }
  // AUD-14: Prevent wasting consumables when all target stats are already full.
  const effCheck = checkItemUseEffectiveness(state, item, reg);
  if (!effCheck.effective) {
    return rejectCombat(effCheck.reason ?? `当前状态已满，无需使用【${item.name}】。`);
  }

  if (item.consumable) {
    removeItemInPlace(state, itemId, 1, reg);
  }
  c.usedItemThisRound = true;

  const events: GameEvent[] = [];
  const outcome = applyEffectsInPlace(state, item.use_effects, reg, events);
  const detail =
    outcome.recoveryNotes.length > 0
      ? `└ 你：服【${item.name}】，${outcome.recoveryNotes.join(' · ')}（现 ${state.player.hp}/${state.player.maxhp}）`
      : outcome.narrations.length > 0
        ? outcome.narrations.join(' ')
        : `你服用了【${item.name}】。`;
  const textBlocks: TextBlock[] = [
    createTextBlock(
      state,
      'combat_turn',
      [{ kind: 'heal', text: detail }],
      { frameSnapshot: buildFrameSnapshot(state, npc.name, reg) },
    ),
  ];
  pushRecentLog(state, detail);
  return { accepted: true, events, textBlocks };
}

export function resolveCombatSwitchSkillInPlace(
  state: GameState,
  slot: SkillSlotKey,
  skillId: string | null,
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return rejectCombat('当前不在战斗之中。');
  if (skillId !== null) {
    const def = reg.getSkill(skillId);
    if (!def || !state.player.skills[skillId]) return rejectCombat('尚未习得该武学，无法装配。');
    if (!isSkillAllowedInSlot(def, slot)) return rejectCombat(`【${def.name}】无法装配至该武学槽位。`);
  }
  state.player.equippedSkills[slot] = skillId;
  c.switchedSkillThisRound = true;
  syncPlayerDerivedCaps(state, reg);

  const slotLabel = SKILL_SLOT_LABELS_ZH[slot];
  const label = skillId ? `【${reg.getSkill(skillId)?.name ?? skillId}】` : '默认基本功';
  const msg = `你在战中迅速调整架势，将${slotLabel}槽切换为 ${label}。`;
  return {
    accepted: true,
    events: [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }],
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'plain', text: msg }])],
  };
}

export function resolveCombatFleeInPlace(
  state: GameState,
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return rejectCombat('当前不在战斗之中。');
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  if (!npc) return rejectCombat('对手数据丢失。');

  // U3: Friendly spar withdrawal ("收手") is 100% guaranteed (bypasses stun/boss/RNG),
  // restores exact preSpar snapshot, emits result: 'fled', and NEVER increments defeatedCount.
  if (c.mode === 'spar') {
    const growth = finishSparExitGrowth(state, npc, 'fled', c, reg);
    const msg = growth.summaryText
      ? `你收势抱拳，向【${npc.name}】拱手致意，就此止招（气血内力已如常复原）。\n${growth.summaryText}`
      : growth.shallowSuffix
        ? `你收势抱拳，向【${npc.name}】拱手致意，就此止招（气血内力已如常复原；过招未深，未获历练）。`
        : `你收势抱拳，向【${npc.name}】拱手致意，就此止招（气血内力已如常复原）。`;
    pushRecentLog(state, msg);
    return {
      accepted: true,
      events: [{ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'fled' }],
      textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }])],
    };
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
  const roll = nextInt(state.rngState, escapeRange);
  state.rngState = roll.next;

  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];

  if (roll.value >= npc.combat_stats.agi) {
    const { growthTrack, enemyFullHp } = c;
    state.activeCombat = null;
    advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
    const growth = applyCombatGrowthInPlace(state, npc, 'duel', 'fled', growthTrack, enemyFullHp, reg);
    const msg = appendGrowthText(`你虚晃一招，借势抽身，成功脱离了与【${npc.name}】的缠斗！`, growth, true);
    textBlocks.push(createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }]));
    events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'fled' });
    pushRecentLog(state, msg);
    return { accepted: true, events, textBlocks };
  }

  c.escapeFailCount += 1;
  const failMsg = `【你 · 抽身欲退】${npc.name}横步封死退路，脱身失败！`;
  textBlocks.push(createTextBlock(state, 'system_notice', [{ kind: 'warning', text: failMsg }]));
  pushRecentLog(state, failMsg);

  handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
  if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    advanceRoundBookkeeping(state, npc, reg, events, textBlocks);
  }
  return { accepted: true, events, textBlocks };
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

  let msg: string;
  if (decision === 'kill') {
    const override = state.npcOverrides[npc.id] ?? {};
    override.killed = true;
    state.npcOverrides[npc.id] = override;

    const moralsDelta = computeKillMoralsDelta(state.player.morals, npc.kill_morals_delta);
    state.player.morals = clampInt(state.player.morals + moralsDelta, 0, 255);
    const moralsText =
      moralsDelta > 0
        ? `道德 +${moralsDelta}`
        : moralsDelta < 0
          ? `道德 ${moralsDelta}`
          : '道德未变';

    msg = `你手起招落，斩杀了【${npc.name}】（${moralsText}，当前道德 ${state.player.morals}）。${rewardSummary}`;
    events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'victory', killed: true });
  } else {
    msg = `你收势饶过【${npc.name}】一命，对方狼狈退走。${rewardSummary}`;
    events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'victory', killed: false });
  }

  state.activeCombat = null;
  advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
  // [W1A-E1-05] Sync activeBounty completion on killable duel resolution as well
  let bountySuffix = '';
  if (
    state.activeBounty &&
    state.activeBounty.status === 'active' &&
    state.activeBounty.enemyId === npc.id
  ) {
    state.activeBounty.status = 'completed';
    const issuerName = reg.getNpc(state.activeBounty.issuerNpcId)?.name ?? '发榜人';
    bountySuffix = `（悬赏目标已伏诛，请返回【${issuerName}】处领赏！）`;
  }
  const baseFinalMsg = `${msg}${bountySuffix}`;
  const finalMsg = growth.summaryText ? `${baseFinalMsg}\n${growth.summaryText}` : baseFinalMsg;
  pushRecentLog(state, finalMsg);

  return {
    accepted: true,
    events,
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: finalMsg }])],
  };
}
