import type { ContentRegistry, SkillActiveMoveDef, SkillDef } from '@wuxia/content-schema';
import { resolveCombatNpc } from './bounty.js';
import {
  collectPlayerCombatActives,
  guardCombatSkillSwitch,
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

function getLearnedSpecialSkills(
  state: GameState,
  reg: ContentRegistry,
): Array<[SkillDef, number]> {
  const out: Array<[SkillDef, number]> = [];
  for (const [skillId, learned] of Object.entries(state.player.skills)) {
    if (learned.level < 1) continue;
    const skill = reg.getSkill(skillId);
    if (skill && !skill.is_basic) out.push([skill, learned.level]);
  }
  return out;
}

function getBasicLevelForSkill(
  state: GameState,
  skill: SkillDef,
  slot: AutoEquipSlotKey,
  reg: ContentRegistry,
): number {
  const basicId =
    slot === 'parry'
      ? reg.getBasicSkillForSlot('parry')?.id
      : (skill.required_basic ??
          (slot === 'weapon' ? reg.getBasicSkillForSlot('weapon', skill.weapon_type) : reg.getBasicSkillForSlot(slot))
            ?.id);
  return basicId ? (state.player.skills[basicId]?.level ?? 0) : 0;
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
    let best: [SkillDef, number, number] | null = null;
    for (const [skill, level] of specials) {
      if (!accept(skill)) continue;
      const score =
        computeEffectiveSkillLevel(getBasicLevelForSkill(state, skill, slot, reg), level) * 100 +
        bonusFn(skill, level);
      if (
        !best ||
        score > best[2] ||
        (score === best[2] && (level > best[1] || (level === best[1] && skill.id < best[0].id)))
      ) {
        best = [skill, level, score];
      }
    }
    return best ? best[0] : null;
  };
  const atkBonus = (s: SkillDef, lv: number): number =>
    s.combat_modifiers.kf_ap +
    s.combat_modifiers.kf_damage +
    s.combat_modifiers.kf_force +
    (s.actives.some((m) => m.kind === 'martial' && lv >= m.unlock_level) ? 35 : 0);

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
  const switchErr = guardCombatSkillSwitch(state);
  if (switchErr) {
    return rejectOutcome(switchErr);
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
  const pause = (reason: string): AutoCombatDecision => ({ kind: 'soft_pause', reason });
  const c = state.activeCombat;
  if (!c) return pause('当前不在战斗中。');
  if (c.phase === 'post_combat_choice') return pause('已击败对手，请亲自选择饶命或击杀。');

  const npc = resolveCombatNpc(state, c.enemyId, reg);
  if (!npc) return pause('对手信息缺失，已暂停自动战斗。');

  const p = state.player;
  const playerEff = resolveCombatEffectivePlayerProfile(state, reg);
  const d = playerEff.derived;
  const perceivedEnemy = resolvePerceivedNpcRealm(p, npc, reg);
  const forceEffLv = d.slots.force.effectiveLevel;
  const maxAllowedFpPlus = Math.max(0, Math.min(p.maxfp, Math.floor(forceEffLv / 2)));
  const weaponFpDivisor = Math.max(1, reg.balance.combat.weapon_fp_divisor);
  const isBalanced = state.config.combatFreeActionMode === 'balanced';
  const isDuel = c.mode === 'duel';

  const pStun = c.playerStunRounds;
  const eStun = c.enemyStunRounds;
  const fullHp = Math.max(1, d.fullHp);
  const maxHp = Math.max(1, p.maxhp);
  const hpRatio = Math.min(p.hp / maxHp, p.hp / fullHp);
  const enemyHpRatio = c.enemyHp / Math.max(1, c.enemyFullHp);
  const missingHp = Math.max(0, p.maxhp - p.hp);
  const poisonDmg = playerEff.status.poisonDamagePerRound;
  const canInhaleNow = missingHp > 0 && p.fp > 0 && !(isBalanced && pStun > 0);
  const [inhaleCost, inhaleRecover] = canInhaleNow
    ? computeInhaleOutcome(missingHp, p.fp, forceEffLv)
    : [0, 0];
  const minUsefulHeal = Math.max(5, Math.floor(p.maxhp * 0.1));
  const viableInhale =
    canInhaleNow &&
    inhaleRecover >= minUsefulHeal &&
    (hpRatio > 0.3 || (p.hp + inhaleRecover) / fullHp > 0.32);

  const fpReserve =
    isDuel && p.maxfp > 0
      ? Math.min(Math.floor(p.maxfp * 0.3), computeInhaleRecoveryCost(Math.ceil(p.maxhp * 0.45), forceEffLv))
      : 0;
  const belowReserve = (cost: number): boolean => isDuel && p.fp - cost < fpReserve;

  const unknownOrHigher =
    !perceivedEnemy.known || (perceivedEnemy.perceivedRealmIndex ?? 0) > d.realmIndex;
  const killFactor = unknownOrHigher ? 0.65 : 0.85;
  const kills = (dmg: number): boolean => Math.floor(dmg * killFactor) >= c.enemyHp;
  const hasSt = (side: 'player' | 'enemy', kind: string, delta = 0): boolean =>
    hasActiveCombatStatus(c.activeStatuses, side, kind, delta);

  const readyMoves: Array<[SkillDef, SkillActiveMoveDef, number]> = [];
  let minActiveCost = Infinity;
  for (const { skill, move, blockedByDisarm } of collectPlayerCombatActives(state, reg, playerEff)) {
    if (
      blockedByDisarm ||
      move.kind !== 'martial' ||
      (p.skills[skill.id]?.level ?? 0) < move.unlock_level ||
      (c.playerCooldowns[move.id] ?? 0) > 0 ||
      p.fp < move.fp_cost
    ) {
      continue;
    }
    if (move.fp_cost < minActiveCost) minActiveCost = move.fp_cost;
    readyMoves.push([skill, move, resolveEffectiveActiveMoveHits(state, move, reg)]);
  }
  if (!Number.isFinite(minActiveCost)) minActiveCost = 0;

  const checkSurvival = (): AutoCombatDecision | null => {
    const pauseTail = '，已暂停自动战斗，请亲自';
    if (isDuel) {
      if (poisonDmg > 0 && (hpRatio < 0.5 || p.hp - poisonDmg <= d.fullHp * 0.3)) {
        return pause(`身中剧毒且气血偏低${pauseTail}服用解毒丹或回血！`);
      }
      if (!viableInhale) {
        if (hpRatio <= 0.3) return pause(`气血危急且无法吸气回血${pauseTail}吃药或逃跑！`);
        if (p.maxhp < d.fullHp * 0.45 && hpRatio < 0.4) {
          return pause(`内伤较重无法靠吸气抬血${pauseTail}吃药或逃跑！`);
        }
      } else if (
        (!isBalanced && hpRatio < 0.7 && p.fp - inhaleCost >= fpReserve) ||
        (isBalanced && eStun >= 1 && hpRatio < 0.65 && inhaleRecover >= Math.floor(p.maxhp * 0.15)) ||
        hpRatio < (unknownOrHigher ? 0.55 : 0.5)
      ) {
        return { kind: 'inhale' };
      }
      return null;
    }
    return viableInhale &&
      ((!isBalanced && hpRatio < 0.6 && p.fp - inhaleCost >= minActiveCost) ||
        (isBalanced &&
          ((eStun >= 1 && hpRatio < 0.5 && enemyHpRatio <= 0.85 && inhaleRecover >= Math.floor(p.maxhp * 0.15)) ||
            (hpRatio < 0.35 && enemyHpRatio <= 0.75 && inhaleRecover >= Math.floor(p.maxhp * 0.18)))))
      ? { kind: 'inhale' }
      : null;
  };

  if (pStun > 0) return checkSurvival() ?? { kind: 'attack', fpPlusOverride: 0 };

  const atkMods = playerEff.attackSlot.activeSkill?.combat_modifiers;
  const calcFpAdd = (fpSpent: number, remFp: number): number =>
    (playerEff.hasWeapon ? Math.floor(fpSpent / weaponFpDivisor) : fpSpent) +
    Math.floor(Math.min(remFp, 3000) / 20);
  const evalFpFor = (fpBefore: number, hits: number): number =>
    maxAllowedFpPlus >= 1 && fpBefore >= hits && calcFpAdd(1, fpBefore - hits) > 0 ? 1 : 0;

  const estimateDamage = (
    candFpPlus: number,
    fpBeforeHits: number,
    hits: number,
    mult: number,
    flatBonus: number,
    mods = atkMods,
  ): number => {
    if (hits <= 0) return 0;
    const kfDamage = mods?.kf_damage ?? 0;
    const kfForce = mods?.kf_force ?? 0;
    const dmg1 = Math.floor((0.75 * playerEff.atk * (100 + kfDamage)) / 100);
    let total = 0;
    let curFp = Math.max(0, fpBeforeHits);
    for (let h = 0; h < hits; h += 1) {
      const fpSpent = Math.min(curFp, Math.max(0, candFpPlus));
      const remFp = Math.max(0, curFp - fpSpent);
      let d2: number;
      if (fpSpent === 0) {
        d2 = playerEff.str + Math.floor((playerEff.str * kfForce) / 100);
      } else {
        const fpAdd = calcFpAdd(fpSpent, remFp);
        d2 = fpAdd <= 0 ? playerEff.str : Math.floor(((playerEff.str + fpAdd) * (100 + kfForce)) / 100);
      }
      total += Math.max(1, Math.floor((dmg1 + Math.floor(0.75 * d2)) * mult)) + flatBonus;
      curFp = remFp;
    }
    return total;
  };

  const hpAfterSelfCost = (move: SkillActiveMoveDef): number => {
    const hpCost = move.self_hp_cost_pct ? Math.floor(d.fullHp * move.self_hp_cost_pct) : 0;
    return p.hp - (hpCost > 0 ? Math.min(Math.max(0, p.hp - 1), hpCost) : 0);
  };

  const baseNormalDmgEval = estimateDamage(evalFpFor(p.fp, 1), p.fp, 1, 1, 0);
  const normalCanFinish = kills(baseNormalDmgEval);

  let chosenSkill: SkillDef | null = null;
  let chosenMove: SkillActiveMoveDef | null = null;
  let chosenMoveHits = 1;
  let chosenMoveLethal = false;

  // Stage 1: Lethal finish (same-baseline 1-point fpPlus + skill.combat_modifiers + duel self-cost safety margin)
  if (!normalCanFinish) {
    let bestDmg = -1;
    for (const [skill, move, hits] of readyMoves) {
      const hpAfter = hpAfterSelfCost(move) - poisonDmg;
      if (hits <= 0 || hpAfter <= 0) continue;
      if (isDuel && (move.self_hp_cost_pct ?? 0) > 0 && Math.min(hpAfter / maxHp, hpAfter / fullHp) <= 0.15) {
        continue;
      }
      const fpAfter = Math.max(0, p.fp - move.fp_cost);
      const dmgEval = estimateDamage(
        evalFpFor(fpAfter, hits),
        fpAfter,
        hits,
        move.damage_multiplier,
        move.flat_damage_bonus,
        skill.combat_modifiers,
      );
      if (!kills(dmgEval)) continue;
      const better =
        !chosenMove ||
        ((move.self_stun_rounds === 0) !== (chosenMove.self_stun_rounds === 0)
          ? move.self_stun_rounds === 0
          : move.fp_cost !== chosenMove.fp_cost
            ? move.fp_cost < chosenMove.fp_cost
            : dmgEval !== bestDmg
              ? dmgEval > bestDmg
              : move.id < chosenMove.id);
      if (better) {
        chosenSkill = skill;
        chosenMove = move;
        chosenMoveHits = hits;
        bestDmg = dmgEval;
        chosenMoveLethal = true;
      }
    }
  }

  // Stage 2..4: Survival -> Free opener -> Proportional turn-consuming selection
  if (!normalCanFinish && !chosenMoveLethal) {
    const survival = checkSurvival();
    if (survival) return survival;

    if (enemyHpRatio > 0.25 && c.enemyHp > baseNormalDmgEval * 1.5) {
      let bestWeight = 0;
      const needDefNow = hpRatio < 0.65 && eStun === 0;
      for (const [skill, move, hits] of readyMoves) {
        if (move.consumes_turn || belowReserve(move.fp_cost)) continue;
        let weight = 0;
        for (const se of move.status_effects ?? []) {
          const isSelf = se.target === 'self';
          if (!isSelf && se.kind === 'poison' && enemyHpRatio <= 0.3) continue;
          if (hasSt(isSelf ? 'player' : 'enemy', se.kind, se.delta)) continue;
          weight += isSelf
            ? se.kind === 'pdef' || se.kind === 'eva' || se.kind === 'phantom_dodge'
              ? needDefNow
                ? 300
                : 120
              : 180
            : se.kind === 'pdef' || se.kind === 'disarm'
              ? 200
              : 160;
        }
        if (
          weight > bestWeight ||
          (weight > 0 &&
            weight === bestWeight &&
            chosenMove &&
            (move.fp_cost < chosenMove.fp_cost ||
              (move.fp_cost === chosenMove.fp_cost && move.id < chosenMove.id)))
        ) {
          bestWeight = weight;
          chosenSkill = skill;
          chosenMove = move;
          chosenMoveHits = hits;
        }
      }
    }

    if (!chosenMove) {
      const unit = Math.max(baseNormalDmgEval, 120);
      const hasDefShield = playerEff.status.pdefDelta >= 15 || playerEff.status.phantomDodge;
      let bestScore = -1;

      for (const [skill, move, hits] of readyMoves) {
        if (!move.consumes_turn || belowReserve(move.fp_cost)) continue;
        let score = -1;
        if (hits === 0) {
          if (
            eStun > 0 ||
            enemyHpRatio <= 0.3 ||
            (hpRatio >= 0.75 && c.round > 2) ||
            !(move.status_effects ?? []).some(
              (se) => !hasSt(se.target === 'self' ? 'player' : 'enemy', se.kind, se.delta),
            )
          ) {
            continue;
          }
          score = unit * (hpRatio < 0.6 ? 1.45 : 1.15);
        } else {
          if (isDuel && (move.self_hp_cost_pct ?? 0) > 0) {
            const hpAfter = hpAfterSelfCost(move) - poisonDmg;
            if (Math.min(hpAfter / maxHp, hpAfter / fullHp) <= 0.3) continue;
          }
          if (isDuel && hpRatio < 0.45 && !hasDefShield && move.self_stun_rounds > 0 && eStun < move.self_stun_rounds) {
            continue;
          }

          const fpAfter = Math.max(0, p.fp - move.fp_cost);
          const rawEst = estimateDamage(
            evalFpFor(fpAfter, hits),
            fpAfter,
            hits,
            move.damage_multiplier,
            move.flat_damage_bonus,
            skill.combat_modifiers,
          );
          const injBonus =
            move.internal_injury_mode === 'guaranteed' ? 0.12 : move.internal_injury_mode === 'enhanced' ? 0.06 : 0;
          const effEstDmg =
            rawEst *
            (1 + (move.ignore_pdef_pct ?? 0) * 0.45 + injBonus) *
            (1 + Math.max(-0.15, Math.min(0.25, (move.hit_bonus ?? 0) * 0.004)));

          const grantsControl =
            (move.target_stun_rounds ?? 0) > 0 && eStun === 0 && (c.enemyStunImmunityRounds ?? 0) === 0;
          let stMask = 0;
          for (const se of move.status_effects ?? []) {
            if (se.target === 'self') {
              if (!hasSt('player', se.kind, se.delta)) stMask |= 16;
            } else if (se.kind === 'pdef' && (se.delta ?? 0) < 0) {
              if (!hasSt('enemy', 'pdef', -1)) stMask |= 1;
            } else if (se.kind === 'disarm') {
              if (eStun === 0 && !hasSt('enemy', 'disarm')) stMask |= 2;
            } else if (se.kind === 'poison') {
              if (enemyHpRatio > 0.3 && !hasSt('enemy', 'poison', se.delta)) stMask |= 4;
            } else if (!hasSt('enemy', se.kind, se.delta)) {
              stMask |= 8;
            }
          }
          const usefulDrain = (move.fp_drain ?? 0) >= 60 && c.enemyFp >= 60;
          const usefulLs = (move.lifesteal_pct ?? 0) > 0 && hpRatio < 0.85 && missingHp >= minUsefulHeal * 0.5;
          const wastedUtility =
            ((move.target_stun_rounds ?? 0) > 0 && !grantsControl) ||
            ((move.fp_drain ?? 0) >= 60 && !usefulDrain);
          if (
            !grantsControl &&
            !stMask &&
            !usefulDrain &&
            !usefulLs &&
            (effEstDmg <= baseNormalDmgEval * 1.12 || (wastedUtility && hits * move.damage_multiplier < 1.5))
          ) {
            continue;
          }

          score =
            effEstDmg +
            unit *
              ((grantsControl ? 0.9 + 0.45 * (move.target_stun_rounds ?? 0) : 0) +
                (stMask & 1 ? 0.75 : 0) +
                (stMask & 2 ? 0.65 : 0) +
                (stMask & 4 ? 0.45 : 0) +
                (stMask & 8 ? 0.35 : 0) +
                (stMask & 16 ? 0.35 : 0) +
                ((move.lifesteal_pct ?? 0) > 0 && hpRatio < 0.8 ? (0.85 - hpRatio) * 1.2 : 0) +
                ((move.fp_drain ?? 0) >= 60 && c.enemyFp >= 80 && enemyHpRatio > 0.3 ? 0.35 : 0) +
                (eStun >= 1 && hits >= 2
                  ? 0.3
                  : move.self_stun_rounds > 0 &&
                      (grantsControl ? (move.target_stun_rounds ?? 0) : 0) < move.self_stun_rounds &&
                      eStun === 0
                    ? -0.28 * move.self_stun_rounds
                    : 0));
        }

        if (score > bestScore || (score === bestScore && chosenMove && move.id < chosenMove.id)) {
          bestScore = score;
          chosenSkill = skill;
          chosenMove = move;
          chosenMoveHits = hits;
        }
      }
    }
  }

  if (chosenMove && chosenMoveHits === 0) {
    return { kind: 'special', activeId: chosenMove.id, fpPlusOverride: 0 };
  }

  // Stage 5: Unified efficiency-aware fpPlusOverride
  const strikeHits = chosenMove ? Math.max(1, chosenMoveHits) : 1;
  const moveMult = chosenMove?.damage_multiplier ?? 1;
  const moveFlat = chosenMove?.flat_damage_bonus ?? 0;
  const strikeMods = chosenSkill?.combat_modifiers ?? atkMods;
  const fpAfterMoveCost = Math.max(0, p.fp - (chosenMove?.fp_cost ?? 0));
  const effectiveReserve = !isDuel || chosenMoveLethal || normalCanFinish ? 0 : fpReserve;
  const maxSafeFpPlus = Math.min(maxAllowedFpPlus, Math.floor(Math.max(0, fpAfterMoveCost - effectiveReserve) / strikeHits));

  const candidates = [
    ...new Set(
      [0, 1, weaponFpDivisor, Math.floor(maxSafeFpPlus / 3), Math.floor((maxSafeFpPlus * 2) / 3), maxSafeFpPlus].map(
        (v) => clampInt(v, 0, maxSafeFpPlus),
      ),
    ),
  ].sort((a, b) => a - b);

  let chosenFpPlus = 0;
  let bestDmg = estimateDamage(0, fpAfterMoveCost, strikeHits, moveMult, moveFlat, strikeMods);
  for (const cand of candidates) {
    if (cand === 0) continue;
    if (calcFpAdd(cand, Math.max(0, fpAfterMoveCost - strikeHits * cand)) <= 0) continue;
    const candDmg = estimateDamage(cand, fpAfterMoveCost, strikeHits, moveMult, moveFlat, strikeMods);
    if (candDmg <= bestDmg) continue;
    if (kills(bestDmg)) break;
    if (kills(candDmg) || cand === 1 || (candDmg - bestDmg) / Math.max(1, (cand - chosenFpPlus) * strikeHits) >= 0.25) {
      chosenFpPlus = cand;
      bestDmg = candDmg;
    }
  }

  return chosenMove
    ? { kind: 'special', activeId: chosenMove.id, fpPlusOverride: chosenFpPlus }
    : { kind: 'attack', fpPlusOverride: chosenFpPlus };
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
