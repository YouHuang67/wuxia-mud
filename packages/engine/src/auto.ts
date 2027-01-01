import type { ContentRegistry, SkillActiveMoveDef, SkillDef } from '@wuxia/content-schema';
import { resolveCombatNpc } from './bounty.js';
import {
  collectPlayerCombatActives,
  hasActiveCombatStatus,
  resolveCombatAttackInPlace,
  resolveCombatEffectivePlayerProfile,
  resolveCombatInhaleInPlace,
  resolveCombatSpecialInPlace,
  resolveEffectiveActiveMoveHits,
  type CombatActionOutcome,
} from './combat.js';
import {
  clampInt,
  computeEffectiveSkillLevel,
  computeInhaleOutcome,
  computeInhaleRecoveryCost,
} from './formulas.js';
import type { GameEvent, TextBlock } from './protocol-types.js';
import type { GameState, SkillSlotKey } from './state-types.js';
import { SKILL_SLOT_LABELS_ZH, createNoticeBlock, pushRecentLog, rejectOutcome } from './state-utils.js';
import {
  derivePlayerStats,
  isSkillAllowedInSlot,
  resolvePerceivedNpcRealm,
  syncPlayerDerivedCaps,
} from './stats.js';

export type AutoEquipSlotKey = 'unarmed' | 'weapon' | 'dodge' | 'force' | 'parry';

export interface AutoLoadoutChange {
  slot: AutoEquipSlotKey;
  fromSkillId: string | null;
  toSkillId: string | null;
}

export interface AutoLoadoutPlan {
  slots: Record<AutoEquipSlotKey, string | null>;
  changes: AutoLoadoutChange[];
  weaponBlindSpotWarning?: string;
}

export type AutoCombatDecision =
  | { kind: 'soft_pause'; reason: string }
  | { kind: 'inhale' }
  | { kind: 'special'; activeId: string; fpPlusOverride: number }
  | { kind: 'attack'; fpPlusOverride: number };

const AUTO_SLOTS_ORDER: readonly AutoEquipSlotKey[] = [
  'unarmed',
  'weapon',
  'parry',
  'dodge',
  'force',
];

/**
 * Guard for rendering the "自动配招" action button (#394 redline 4):
 * Returns true iff the player has learned at least one non-basic special skill
 * belonging to the 5 martial/force slots (even if all slots are currently empty).
 */
export function hasAnyEquippableSpecialSkill(
  state: GameState,
  reg: ContentRegistry,
): boolean {
  for (const [skillId, learned] of Object.entries(state.player.skills)) {
    if (learned.level < 1) continue;
    const def = reg.getSkill(skillId);
    if (def && !def.is_basic && AUTO_SLOTS_ORDER.includes(def.slot_category as AutoEquipSlotKey)) {
      return true;
    }
  }
  return false;
}

interface ScoredCandidate {
  skill: SkillDef;
  level: number;
  score: number;
}

function pickTopCandidate(candidates: ScoredCandidate[]): SkillDef | null {
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.level !== a.level) return b.level - a.level;
    return a.skill.id.localeCompare(b.skill.id);
  });
  return candidates[0]?.skill ?? null;
}

function getLearnedSpecialSkills(
  state: GameState,
  reg: ContentRegistry,
): Array<{ skill: SkillDef; level: number }> {
  const out: Array<{ skill: SkillDef; level: number }> = [];
  for (const [skillId, learned] of Object.entries(state.player.skills)) {
    if (learned.level < 1) continue;
    const skill = reg.getSkill(skillId);
    if (!skill || skill.is_basic) continue;
    out.push({ skill, level: learned.level });
  }
  return out;
}

function getBasicLevelForSkill(
  state: GameState,
  skill: SkillDef,
  slot: AutoEquipSlotKey,
  reg: ContentRegistry,
): number {
  if (slot === 'parry') {
    const basicParry = reg.getBasicSkillForSlot('parry');
    return basicParry ? (state.player.skills[basicParry.id]?.level ?? 0) : 0;
  }
  if (skill.required_basic) {
    return state.player.skills[skill.required_basic]?.level ?? 0;
  }
  const fallbackBasic =
    slot === 'weapon'
      ? reg.getBasicSkillForSlot('weapon', skill.weapon_type)
      : reg.getBasicSkillForSlot(slot);
  return fallbackBasic ? (state.player.skills[fallbackBasic.id]?.level ?? 0) : 0;
}

function hasUnlockedMartialActive(skill: SkillDef, level: number): boolean {
  return skill.actives.some((m) => m.kind === 'martial' && level >= m.unlock_level);
}

/**
 * Pure deterministic 5-slot optimal loadout planner (#394):
 * - Recomputes unarmed / weapon / parry / dodge / force based on current weapon state.
 * - Prevents parry degradation by matching attack skill when parry_requires_matching_attack is true.
 * - Balances effective level and idle_rate_bonus for inner force.
 * - Emits a clear blind-spot warning when holding a weapon with no matching weapon skill while knowing unarmed specials.
 */
export function selectBestLoadout(
  state: GameState,
  reg: ContentRegistry,
): AutoLoadoutPlan {
  const derived = derivePlayerStats(state.player, reg);
  const specials = getLearnedSpecialSkills(state, reg);

  const pickBest = (
    slot: AutoEquipSlotKey,
    accept: (s: SkillDef) => boolean,
    bonusFn: (s: SkillDef, lv: number) => number,
  ): SkillDef | null => {
    const cands: ScoredCandidate[] = [];
    for (const { skill, level } of specials) {
      if (!accept(skill)) continue;
      const effLv = computeEffectiveSkillLevel(getBasicLevelForSkill(state, skill, slot, reg), level);
      cands.push({ skill, level, score: effLv * 100 + bonusFn(skill, level) });
    }
    return pickTopCandidate(cands);
  };
  const atkBonus = (s: SkillDef, lv: number): number =>
    s.combat_modifiers.kf_ap + s.combat_modifiers.kf_damage + s.combat_modifiers.kf_force + (hasUnlockedMartialActive(s, lv) ? 35 : 0);

  const bestUnarmed = pickBest('unarmed', (s) => s.slot_category === 'unarmed', atkBonus);
  const bestWeapon =
    derived.hasWeapon && derived.weaponType
      ? pickBest('weapon', (s) => s.slot_category === 'weapon' && s.weapon_type === derived.weaponType, atkBonus)
      : null;

  const resultingAttackSkillId = derived.hasWeapon
    ? (bestWeapon?.id ??
        (derived.weaponType ? reg.getBasicSkillForSlot('weapon', derived.weaponType)?.id ?? null : null))
    : (bestUnarmed?.id ?? reg.getBasicSkillForSlot('unarmed')?.id ?? null);

  const bestParry = pickBest(
    'parry',
    (s) => {
      if (!isSkillAllowedInSlot(s, 'parry')) return false;
      if (s.parry_requires_matching_attack) {
        const needsUnarmed = s.weapon_type === null;
        if (needsUnarmed ? derived.hasWeapon : !derived.hasWeapon || s.weapon_type !== derived.weaponType) {
          return false;
        }
        if (resultingAttackSkillId !== s.id) return false;
      }
      return true;
    },
    (s) => s.combat_modifiers.kf_pp,
  );
  const bestDodge = pickBest('dodge', (s) => s.slot_category === 'dodge', (s) => s.combat_modifiers.kf_dp);
  const bestForce = pickBest(
    'force',
    (s) => s.slot_category === 'force',
    (s) => s.combat_modifiers.kf_force + Math.round((s.idle_rate_bonus ?? 0) * 120),
  );

  const slots: Record<AutoEquipSlotKey, string | null> = {
    unarmed: bestUnarmed?.id ?? null,
    weapon: bestWeapon?.id ?? null,
    parry: bestParry?.id ?? null,
    dodge: bestDodge?.id ?? null,
    force: bestForce?.id ?? null,
  };

  const changes: AutoLoadoutChange[] = [];
  for (const slot of AUTO_SLOTS_ORDER) {
    const curId = state.player.equippedSkills[slot];
    const nextId = slots[slot];
    if (curId !== nextId) changes.push({ slot, fromSkillId: curId, toSkillId: nextId });
  }

  let weaponBlindSpotWarning: string | undefined;
  if (derived.hasWeapon && derived.weaponItem && bestWeapon === null && bestUnarmed !== null) {
    weaponBlindSpotWarning = `当前持【${derived.weaponItem.name}】尚无匹配武学，卸下兵刃方可施展拳脚`;
  }

  return {
    slots,
    changes,
    ...(weaponBlindSpotWarning ? { weaponBlindSpotWarning } : {}),
  };
}

export function applyAutoEquipBestInPlace(
  state: GameState,
  reg: ContentRegistry,
): {
  accepted: boolean;
  rejectReason?: string;
  plan?: AutoLoadoutPlan;
  events: GameEvent[];
  textBlocks: TextBlock[];
} {
  if (state.activeCombat?.phase === 'post_combat_choice') {
    return rejectOutcome('胜负已分，请先决定饶命或击杀。');
  }

  const plan = selectBestLoadout(state, reg);
  const warningSuffix = plan.weaponBlindSpotWarning ? `（${plan.weaponBlindSpotWarning}）` : '';

  if (plan.changes.length === 0) {
    const msg = `当前装配已是最优方案，无需调整。${warningSuffix}`;
    return {
      accepted: true,
      plan,
      events: [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }],
      textBlocks: [createNoticeBlock(state, msg)],
    };
  }

  for (const ch of plan.changes) {
    state.player.equippedSkills[ch.slot as SkillSlotKey] = ch.toSkillId;
  }
  if (state.activeCombat) {
    state.activeCombat.switchedSkillThisRound = true;
  }
  syncPlayerDerivedCaps(state, reg);

  const changeDescs = plan.changes.map((ch) => {
    const targetName = ch.toSkillId ? `【${reg.getSkill(ch.toSkillId)?.name ?? ch.toSkillId}】` : '默认基本功';
    return `${SKILL_SLOT_LABELS_ZH[ch.slot]}→${targetName}`;
  });
  const msg = `自动配招完成：${changeDescs.join('、')}。${warningSuffix}`;
  pushRecentLog(state, msg);

  return {
    accepted: true,
    plan,
    events: [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }],
    textBlocks: [createNoticeBlock(state, msg, 'emphasis')],
  };
}

/**
 * Pure zero-cheat deterministic combat auto-turn decision (#394 all 5 redlines):
 * - NEVER reads enemy hidden combat stats (pdef/eva/atk/str/agi/int/bon/exp/enemyFpPlus).
 * - Uses only player panel stats, public combat header (mode/hp/stun/cooldowns), and public enemy realm.
 * - Computes primary action FIRST, then safe temporary fpPlusOverride honoring `fp_cost + hits * fpPlus`.
 * - NEVER auto-uses finite medicines, NEVER auto-flees, NEVER auto-decides spare/kill.
 */
export function chooseBestCombatDecision(
  state: GameState,
  reg: ContentRegistry,
): AutoCombatDecision {
  const c = state.activeCombat;
  if (!c) {
    return { kind: 'soft_pause', reason: '当前不在战斗中。' };
  }
  if (c.phase === 'post_combat_choice') {
    return { kind: 'soft_pause', reason: '已击败对手，请亲自选择饶命或击杀。' };
  }

  const npc = resolveCombatNpc(state, c.enemyId, reg);
  if (!npc) {
    return { kind: 'soft_pause', reason: '对手信息缺失，已暂停自动战斗。' };
  }

  const p = state.player;
  const playerEff = resolveCombatEffectivePlayerProfile(state, reg);
  const d = playerEff.derived;
  const perceivedEnemy = resolvePerceivedNpcRealm(p, npc, reg);
  const forceEffLv = d.slots.force.effectiveLevel;
  const maxAllowedFpPlus = Math.max(0, Math.min(p.maxfp, Math.floor(forceEffLv / 2)));
  const weaponFpDivisor = Math.max(1, reg.balance.combat.weapon_fp_divisor);
  const isBalanced = state.config.combatFreeActionMode === 'balanced';

  const hpRatio = Math.min(p.hp / Math.max(1, p.maxhp), p.hp / Math.max(1, d.fullHp));
  const missingHp = Math.max(0, p.maxhp - p.hp);

  // 1) Duel survival check (spar restores exact preSpar vitals automatically, so NEVER waste turns inhaling!)
  // [V1-REC-04] Strictly zero automatic medicine/pill consumption: hand control back on critical low HP or poison danger!
  if (c.mode === 'duel') {
    if (playerEff.status.poisonDamagePerRound > 0 && hpRatio < 0.5) {
      return {
        kind: 'soft_pause',
        reason: '身中剧毒且气血偏低，已暂停自动战斗，请亲自服用解毒丹或回血！',
      };
    }

    const canInhaleNow = missingHp > 0 && p.fp > 0 && !(isBalanced && c.playerStunRounds > 0);
    const inhaleRecover = canInhaleNow ? computeInhaleOutcome(missingHp, p.fp, forceEffLv)[1] : 0;
    const minUsefulHeal = Math.max(5, Math.floor(p.maxhp * 0.1));
    const viableInhale =
      canInhaleNow &&
      inhaleRecover >= minUsefulHeal &&
      (hpRatio > 0.3 || (p.hp + inhaleRecover) / Math.max(1, d.fullHp) > 0.32);

    // Critical low HP without viable inhale -> mandatory soft-pause handoff to player!
    if (hpRatio <= 0.3 && !viableInhale) {
      return {
        kind: 'soft_pause',
        reason: '气血危急且无法吸气回血，已暂停自动战斗，请亲自吃药或逃跑！',
      };
    }

    if (hpRatio < 0.45 && viableInhale) {
      return { kind: 'inhale' };
    }
  }

  // 2) Stunned turn: cleanly spend turn via attack with 0 extra force
  if (c.playerStunRounds > 0) {
    return { kind: 'attack', fpPlusOverride: 0 };
  }

  const attackSkill = playerEff.attackSlot.activeSkill;
  const kfDamage = attackSkill?.combat_modifiers.kf_damage ?? 0;
  const kfForce = attackSkill?.combat_modifiers.kf_force ?? 0;

  // Player-only expected damage estimator (strictly targetFpPlus = 0, zero hidden enemy stat reads!)
  const estimateDamage = (
    candFpPlus: number,
    fpBeforeHits: number,
    hits: number,
    mult: number,
    flatBonus: number,
  ): number => {
    if (hits <= 0) return 0;
    const damage1 = Math.floor((0.75 * playerEff.atk * (100 + kfDamage)) / 100);
    let total = 0;
    let curFp = Math.max(0, fpBeforeHits);
    for (let h = 0; h < hits; h += 1) {
      const fpSpent = Math.min(curFp, Math.max(0, candFpPlus));
      const remainingFp = Math.max(0, curFp - fpSpent);
      let damage2: number;
      if (fpSpent === 0) {
        damage2 = playerEff.str + Math.floor((playerEff.str * kfForce) / 100);
      } else {
        const fpAdd =
          (playerEff.hasWeapon ? Math.floor(fpSpent / weaponFpDivisor) : fpSpent) +
          Math.floor(Math.min(remainingFp, 3000) / 20);
        damage2 =
          fpAdd <= 0
            ? playerEff.str
            : Math.floor(((playerEff.str + fpAdd) * (100 + kfForce)) / 100);
      }
      const rawDamage = damage1 + Math.floor(0.75 * damage2);
      total += Math.max(1, Math.floor(rawDamage * mult)) + flatBonus;
      curFp = remainingFp;
    }
    return total;
  };

  // Emergency FP reserve in duel mode (spar has 0 reserve since vitals restore after spar)
  const fpReserve =
    c.mode === 'duel' && p.maxfp > 0
      ? Math.min(
          Math.floor(p.maxfp * 0.35),
          computeInhaleRecoveryCost(Math.ceil(p.maxhp * 0.45), forceEffLv),
        )
      : 0;

  // Conservative normal-attack lethal threshold (#394 redline 3 + [FOG-E-03] zero-cheat alignment)
  const killFactor =
    !perceivedEnemy.known || (perceivedEnemy.perceivedRealmIndex ?? 0) > d.realmIndex ? 0.65 : 0.85;
  const baseNormalDmg0 = estimateDamage(0, p.fp, 1, 1, 0);
  const conservativeNormalKill = Math.floor(baseNormalDmg0 * killFactor);
  const normalCanFinish = c.enemyHp <= conservativeNormalKill;

  // 3) Choose primary offensive/posture action across all 3 slots [effectiveAttackSlot, dodge, force] ([ENG-V100-05])
  let chosenMove: SkillActiveMoveDef | null = null;
  let chosenMoveHits = 1;
  let chosenMoveLethal = false;

  const hasMatchingStatus = (side: 'player' | 'enemy', kind: string, delta = 0): boolean =>
    hasActiveCombatStatus(c.activeStatuses, side, kind, delta);

  if (!normalCanFinish) {
    const candidateActives = collectPlayerCombatActives(state, reg);
    let bestScore = -1;

    for (const { skill, move, blockedByDisarm } of candidateActives) {
      if (blockedByDisarm) continue;
      if (move.kind !== 'martial') continue;
      const learnedLv = p.skills[skill.id]?.level ?? 0;
      if (learnedLv < move.unlock_level) continue;
      if ((c.playerCooldowns[move.id] ?? 0) > 0) continue;
      if (p.fp < move.fp_cost) continue;

      const hits = resolveEffectiveActiveMoveHits(state, move, reg);
      const isPosture = hits === 0;

      if (isPosture) {
        if (c.mode === 'duel' && p.fp - move.fp_cost < fpReserve) continue;
        const grantsFreshEffect = (move.status_effects ?? []).some(
          (se) =>
            (se.target === 'self' && !hasMatchingStatus('player', se.kind, se.delta)) ||
            (se.target === 'enemy' && !hasMatchingStatus('enemy', se.kind, se.delta)),
        );
        if (!grantsFreshEffect) continue;

        let postureScore = Math.max(baseNormalDmg0 * 1.25, 160);
        if (!move.consumes_turn) postureScore += 140;
        if (postureScore > bestScore) {
          bestScore = postureScore;
          chosenMove = move;
          chosenMoveHits = 0;
          chosenMoveLethal = false;
        }
        continue;
      }

      const estMoveDmg = estimateDamage(
        0,
        p.fp - move.fp_cost,
        hits,
        move.damage_multiplier,
        move.flat_damage_bonus,
      );
      const moveLikelyLethal = Math.floor(estMoveDmg * killFactor) >= c.enemyHp;

      // Duel FP reserve check (allow dipping into reserve ONLY for likely lethal finish)
      if (c.mode === 'duel' && !moveLikelyLethal && p.fp - move.fp_cost < fpReserve) {
        continue;
      }

      // Duel low-HP self-HP-cost restraint (avoid burning HP down to <= 30% unless likely lethal)
      const selfHpCostPct = move.self_hp_cost_pct ?? 0;
      if (c.mode === 'duel' && selfHpCostPct > 0 && !moveLikelyLethal) {
        const hpCost = Math.floor(d.fullHp * selfHpCostPct);
        const selfLoss = hpCost > 0 ? Math.min(Math.max(0, p.hp - 1), hpCost) : 0;
        const hpAfter = p.hp - selfLoss;
        if (Math.min(hpAfter / Math.max(1, p.maxhp), hpAfter / Math.max(1, d.fullHp)) <= 0.3) {
          continue;
        }
      }

      // Duel low-HP self-stun restraint (avoid self-stunning below 55% HP unless lethal or enemy already stunned)
      if (
        c.mode === 'duel' &&
        hpRatio < 0.55 &&
        move.self_stun_rounds > 0 &&
        c.enemyStunRounds < move.self_stun_rounds &&
        !moveLikelyLethal
      ) {
        continue;
      }

      const grantsControl = (move.target_stun_rounds ?? 0) > 0 && c.enemyStunRounds === 0;
      const addsMeaningfulDmg = estMoveDmg > baseNormalDmg0 * 1.15;
      const addsUsefulStatus = (move.status_effects ?? []).some(
        (se) => se.target === 'enemy' || (se.target === 'self' && !hasMatchingStatus('player', se.kind, se.delta)),
      );
      if (!grantsControl && !addsMeaningfulDmg && !addsUsefulStatus && move.consumes_turn) {
        continue;
      }

      let score = estMoveDmg;
      if (grantsControl) {
        score += 220 + (move.target_stun_rounds ?? 0) * 80;
      }
      if (addsUsefulStatus) {
        score += 80;
      }
      if (!move.consumes_turn) {
        score += 140;
      }
      if (moveLikelyLethal) {
        score += 120;
      }
      if (
        move.self_stun_rounds > 0 &&
        !moveLikelyLethal &&
        (move.target_stun_rounds ?? 0) < move.self_stun_rounds &&
        c.enemyStunRounds === 0
      ) {
        score -= 60 * move.self_stun_rounds;
      }

      if (score > bestScore) {
        bestScore = score;
        chosenMove = move;
        chosenMoveHits = hits;
        chosenMoveLethal = moveLikelyLethal;
      }
    }
  }

  // 0-hit posture move NEVER spends fpPlus!
  if (chosenMove && chosenMoveHits === 0) {
    return {
      kind: 'special',
      activeId: chosenMove.id,
      fpPlusOverride: 0,
    };
  }

  // 4) Compute safe temporary fpPlusOverride AFTER primary action (#394 redlines 1, 2, 3)
  const strikeHits = chosenMove ? Math.max(1, chosenMoveHits) : 1;
  const moveFpCost = chosenMove ? chosenMove.fp_cost : 0;
  const moveMult = chosenMove ? chosenMove.damage_multiplier : 1;
  const moveFlat = chosenMove ? chosenMove.flat_damage_bonus : 0;
  const fpAfterMoveCost = Math.max(0, p.fp - moveFpCost);

  const allowZeroReserve = c.mode === 'spar' || chosenMoveLethal || normalCanFinish;
  const effectiveReserve = allowZeroReserve ? 0 : fpReserve;
  const fpBudgetForPlus = Math.max(0, fpAfterMoveCost - effectiveReserve);
  const maxSafeFpPlus = Math.min(maxAllowedFpPlus, Math.floor(fpBudgetForPlus / strikeHits));

  const candidates = [
    ...new Set(
      [
        0,
        1,
        weaponFpDivisor,
        Math.floor(maxSafeFpPlus / 3),
        Math.floor((maxSafeFpPlus * 2) / 3),
        maxSafeFpPlus,
      ].map((val) => clampInt(val, 0, maxSafeFpPlus)),
    ),
  ].sort((a, b) => a - b);

  const dmgAtZero = estimateDamage(0, fpAfterMoveCost, strikeHits, moveMult, moveFlat);
  let chosenFpPlus = 0;
  let bestDmg = dmgAtZero;

  for (const cand of candidates) {
    if (cand === 0) continue;
    // Redline 3 guard: explicitly ensure armed low-fpPlus does NOT suffer fpAdd <= 0 degradation
    const worstRemFp = Math.max(0, fpAfterMoveCost - strikeHits * cand);
    const worstFpAdd =
      (playerEff.hasWeapon ? Math.floor(cand / weaponFpDivisor) : cand) +
      Math.floor(Math.min(worstRemFp, 3000) / 20);
    if (worstFpAdd <= 0) continue;

    const candDmg = estimateDamage(cand, fpAfterMoveCost, strikeHits, moveMult, moveFlat);
    if (candDmg <= bestDmg) continue;

    // If previous best already conservatively kills enemy, stop spending extra FP!
    if (Math.floor(bestDmg * killFactor) >= c.enemyHp) {
      break;
    }

    if (c.mode === 'spar') {
      chosenFpPlus = cand;
      bestDmg = candDmg;
    } else {
      const extraFp = (cand - chosenFpPlus) * strikeHits;
      const dmgGain = candDmg - bestDmg;
      const finishesEnemy = Math.floor(candDmg * killFactor) >= c.enemyHp;
      if (finishesEnemy || cand === 1 || dmgGain / Math.max(1, extraFp) >= 0.25) {
        chosenFpPlus = cand;
        bestDmg = candDmg;
      }
    }
  }

  if (chosenMove) {
    return {
      kind: 'special',
      activeId: chosenMove.id,
      fpPlusOverride: chosenFpPlus,
    };
  }
  return {
    kind: 'attack',
    fpPlusOverride: chosenFpPlus,
  };
}

export function resolveCombatAutoTurnInPlace(
  state: GameState,
  reg: ContentRegistry,
): CombatActionOutcome {
  const decision = chooseBestCombatDecision(state, reg);
  switch (decision.kind) {
    case 'soft_pause':
      return rejectOutcome(decision.reason);
    case 'inhale':
      return resolveCombatInhaleInPlace(state, reg);
    case 'special':
      return resolveCombatSpecialInPlace(state, decision.activeId, reg, {
        fpPlusOverride: decision.fpPlusOverride,
      });
    case 'attack':
      return resolveCombatAttackInPlace(state, reg, {
        fpPlusOverride: decision.fpPlusOverride,
      });
  }
}
