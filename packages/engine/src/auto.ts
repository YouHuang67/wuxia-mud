import type { ContentRegistry, SkillActiveMoveDef, SkillDef } from '@wuxia/content-schema';
import { resolveCombatNpc } from './bounty.js';
import {
  collectPlayerCombatActives,
  computeActualSelfHpCost,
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
  computeMaxFpPlus,
} from './formulas.js';
import type { GameEvent, TextBlock } from './protocol-types.js';
import type { GameState, SkillSlotKey } from './state-types.js';
import { SKILL_SLOT_LABELS_ZH, createNoticeBlock, pushRecentLog, rejectOutcome, wcExt } from './state-utils.js';
import {
  derivePlayerStats,
  isParryWeaponMatched,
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

const AUTO_SLOTS_ORDER: readonly AutoEquipSlotKey[] = ['unarmed', 'weapon', 'parry', 'dodge', 'force'];

function getLearnedSpecialSkills(state: GameState, reg: ContentRegistry): Array<[SkillDef, number]> {
  const out: Array<[SkillDef, number]> = [];
  for (const [id, l] of Object.entries(state.player.skills)) {
    if (l.level < 1) continue;
    const sk = reg.getSkill(id);
    if (sk && !sk.is_basic) out.push([sk, l.level]);
  }
  return out;
}

export function hasAnyEquippableSpecialSkill(state: GameState, reg: ContentRegistry): boolean {
  return getLearnedSpecialSkills(state, reg).some(([s]) => AUTO_SLOTS_ORDER.includes(s.slot_category as AutoEquipSlotKey));
}

export function selectBestLoadout(state: GameState, reg: ContentRegistry): AutoLoadoutPlan {
  const d = derivePlayerStats(state.player, reg), p = state.player;
  const specials = getLearnedSpecialSkills(state, reg);
  const pickBest = (slot: AutoEquipSlotKey, accept: (s: SkillDef) => boolean, bonusFn: (s: SkillDef, lv: number) => number): SkillDef | null => {
    let best: [SkillDef, number, number] | null = null;
    for (const [sk, lv] of specials) {
      if (!accept(sk)) continue;
      const bid = slot === 'parry' ? reg.getBasicSkillForSlot('parry')?.id : (sk.required_basic ?? reg.getBasicSkillForSlot(slot, sk.weapon_type)?.id);
      const score = computeEffectiveSkillLevel(bid ? (p.skills[bid]?.level ?? 0) : 0, lv) * 100 + bonusFn(sk, lv);
      if (!best || score > best[2] || (score === best[2] && (lv > best[1] || (lv === best[1] && sk.id < best[0].id)))) best = [sk, lv, score];
    }
    return best ? best[0] : null;
  };
  const atkBonus = (s: SkillDef, lv: number) =>
    s.combat_modifiers.kf_ap + s.combat_modifiers.kf_damage + s.combat_modifiers.kf_force +
    (s.actives.some((m) => m.kind === 'martial' && lv >= m.unlock_level) ? 35 : 0);

  const bestUnarmed = pickBest('unarmed', (s) => s.slot_category === 'unarmed', atkBonus);
  const bestWeapon = d.hasWeapon && d.weaponType ? pickBest('weapon', (s) => s.slot_category === 'weapon' && s.weapon_type === d.weaponType, atkBonus) : null;
  const atkId = d.hasWeapon ? (bestWeapon?.id ?? reg.getBasicSkillForSlot('weapon', d.weaponType)?.id ?? null) : (bestUnarmed?.id ?? reg.getBasicSkillForSlot('unarmed')?.id ?? null);
  const slots: Record<AutoEquipSlotKey, string | null> = {
    unarmed: bestUnarmed?.id ?? null,
    weapon: bestWeapon?.id ?? null,
    parry: pickBest('parry', (s) => isSkillAllowedInSlot(s, 'parry') && (!s.parry_requires_matching_attack || (isParryWeaponMatched(s, d.hasWeapon, d.weaponType) && atkId === s.id)), (s) => s.combat_modifiers.kf_pp)?.id ?? null,
    dodge: pickBest('dodge', (s) => s.slot_category === 'dodge', (s) => s.combat_modifiers.kf_dp)?.id ?? null,
    force: pickBest('force', (s) => s.slot_category === 'force', (s) => s.combat_modifiers.kf_force + Math.round((s.idle_rate_bonus ?? 0) * 120))?.id ?? null,
  };
  const changes: AutoLoadoutChange[] = [];
  for (const slot of AUTO_SLOTS_ORDER) if (p.equippedSkills[slot] !== slots[slot]) changes.push({ slot, fromSkillId: p.equippedSkills[slot], toSkillId: slots[slot] });
  return {
    slots,
    changes,
    ...(d.hasWeapon && d.weaponItem && !bestWeapon && bestUnarmed
      ? { weaponBlindSpotWarning: wcExt(reg, 121, '【{0}】卸下兵刃方可施展拳脚', d.weaponItem.name) }
      : {}),
  };
}

export function applyAutoEquipBestInPlace(
  state: GameState,
  reg: ContentRegistry,
): { accepted: boolean; rejectReason?: string; plan?: AutoLoadoutPlan; events: GameEvent[]; textBlocks: TextBlock[] } {
  const err = guardCombatSkillSwitch(state, reg);
  if (err) return rejectOutcome(err);
  const plan = selectBestLoadout(state, reg);
  const warn = plan.weaponBlindSpotWarning ? `（${plan.weaponBlindSpotWarning}）` : '';
  if (!plan.changes.length) {
    const msg = wcExt(reg, 122, '最优方案，无需调整{0}', warn);
    return { accepted: true, plan, events: [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }], textBlocks: [createNoticeBlock(state, msg)] };
  }
  for (const ch of plan.changes) state.player.equippedSkills[ch.slot as SkillSlotKey] = ch.toSkillId;
  if (state.activeCombat) state.activeCombat.switchedSkillThisRound = true;
  syncPlayerDerivedCaps(state, reg);
  const msg = wcExt(
    reg,
    123,
    '自动配招{1}',
    plan.changes.map((c) => `${SKILL_SLOT_LABELS_ZH[c.slot]}→${c.toSkillId ? `【${reg.getSkill(c.toSkillId)?.name ?? c.toSkillId}】` : '默认基本功'}`).join('、'),
    warn,
  );
  pushRecentLog(state, msg);
  return { accepted: true, plan, events: [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }], textBlocks: [createNoticeBlock(state, msg, 'emphasis')] };
}

export function chooseBestCombatDecision(state: GameState, reg: ContentRegistry): AutoCombatDecision {
  const pause = (reason: string): AutoCombatDecision => ({ kind: 'soft_pause', reason });
  const c = state.activeCombat;
  if (!c) return pause(wcExt(reg, 360, '未在战斗'));
  if (c.phase === 'post_combat_choice') return pause(wcExt(reg, 361, '请选饶命或击杀'));
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  if (!npc) return pause(wcExt(reg, 362, '已停托管'));

  const p = state.player, pe = resolveCombatEffectivePlayerProfile(state, reg), d = pe.derived;
  const fLv = d.slots.force.effectiveLevel, maxFpP = computeMaxFpPlus(p.maxfp, fLv), wDiv = Math.max(1, reg.balance.combat.weapon_fp_divisor);
  const isBal = state.config.combatFreeActionMode === 'balanced', isDuel = c.mode === 'duel';
  const fullHp = Math.max(1, d.fullHp), maxHp = Math.max(1, p.maxhp), hpR = (h: number) => Math.min(h / maxHp, h / fullHp);
  const hr = hpR(p.hp), ehr = c.enemyHp / Math.max(1, c.enemyFullHp), missHp = Math.max(0, p.maxhp - p.hp), pois = pe.status.poisonDamagePerRound;
  const [inhCost, inhRec] = missHp > 0 && p.fp > 0 && !(isBal && c.playerStunRounds > 0) ? computeInhaleOutcome(missHp, p.fp, fLv) : [0, 0];
  const minHeal = Math.max(5, Math.floor(p.maxhp * 0.1));
  const canInh = inhRec >= minHeal && (hr > 0.3 || (p.hp + inhRec) / fullHp > 0.32);
  const fpRes = isDuel && p.maxfp > 0 ? Math.min(Math.floor(p.maxfp * 0.3), computeInhaleRecoveryCost(Math.ceil(p.maxhp * 0.45), fLv)) : 0;
  const perc = resolvePerceivedNpcRealm(p, npc, reg);
  const unkHi = !perc.known || (perc.perceivedRealmIndex ?? 0) > d.realmIndex;
  const kills = (dmg: number) => Math.floor(dmg * (unkHi ? 0.65 : 0.85)) >= c.enemyHp;
  const hasSt = (side: 'player' | 'enemy', kind: string, delta = 0) => hasActiveCombatStatus(c.activeStatuses, side, kind, delta);

  const ready: Array<[SkillDef, SkillActiveMoveDef, number]> = [];
  let minCost = Infinity;
  for (const { skill, move, blockedByDisarm } of collectPlayerCombatActives(state, reg, pe)) {
    if (blockedByDisarm || move.kind !== 'martial' || (p.skills[skill.id]?.level ?? 0) < move.unlock_level || (c.playerCooldowns[move.id] ?? 0) > 0 || p.fp < move.fp_cost) continue;
    if (move.fp_cost < minCost) minCost = move.fp_cost;
    ready.push([skill, move, resolveEffectiveActiveMoveHits(state, move, reg)]);
  }
  if (!Number.isFinite(minCost)) minCost = 0;

  const checkSurv = (): AutoCombatDecision | null => {
    const hf = (pct: number) => inhRec >= Math.floor(p.maxhp * pct);
    if (isDuel) {
      if (pois > 0 && (hr < 0.5 || p.hp - pois <= d.fullHp * 0.3)) return pause(wcExt(reg, 124, '已暂停自动战斗'));
      if (!canInh) return hr <= 0.3 ? pause(wcExt(reg, 125, '已暂停自动战斗')) : p.maxhp < d.fullHp * 0.45 && hr < 0.4 ? pause(wcExt(reg, 126, '已暂停自动战斗')) : null;
      return (!isBal && hr < 0.7 && p.fp - inhCost >= fpRes) || (isBal && c.enemyStunRounds >= 1 && hr < 0.65 && hf(0.15)) || hr < (unkHi ? 0.55 : 0.5) ? { kind: 'inhale' } : null;
    }
    return canInh && ((!isBal && hr < 0.6 && p.fp - inhCost >= minCost) || (isBal && ((c.enemyStunRounds >= 1 && hr < 0.5 && ehr <= 0.85 && hf(0.15)) || (hr < 0.35 && ehr <= 0.75 && hf(0.18)))))
      ? { kind: 'inhale' }
      : null;
  };
  if (c.playerStunRounds > 0) return checkSurv() ?? { kind: 'attack', fpPlusOverride: 0 };

  const atkMods = pe.attackSlot.activeSkill?.combat_modifiers;
  const fpAdd = (sp: number, rem: number) => (pe.hasWeapon ? Math.floor(sp / wDiv) : sp) + Math.floor(Math.min(rem, 3000) / 20);
  const eval1 = (fp: number, hits: number) => (maxFpP >= 1 && fp >= hits && fpAdd(1, fp - hits) > 0 ? 1 : 0);
  const estDmg = (fpP: number, fp0: number, hits: number, mult: number, flat: number, mods = atkMods) => {
    if (hits <= 0) return 0;
    const kf = mods?.kf_force ?? 0, d1 = Math.floor((0.75 * pe.atk * (100 + (mods?.kf_damage ?? 0))) / 100);
    let tot = 0, cur = Math.max(0, fp0);
    for (let h = 0; h < hits; h += 1) {
      const sp = Math.min(cur, Math.max(0, fpP)), rem = Math.max(0, cur - sp), add = sp > 0 ? fpAdd(sp, rem) : 0;
      const d2 = !sp ? pe.str + Math.floor((pe.str * kf) / 100) : add <= 0 ? pe.str : Math.floor(((pe.str + add) * (100 + kf)) / 100);
      tot += Math.max(1, Math.floor((d1 + Math.floor(0.75 * d2)) * mult)) + flat;
      cur = rem;
    }
    return tot;
  };
  const estMv = (sk: SkillDef, mv: SkillActiveMoveDef, hits: number) => {
    const f = Math.max(0, p.fp - mv.fp_cost);
    return estDmg(eval1(f, hits), f, hits, mv.damage_multiplier, mv.flat_damage_bonus, sk.combat_modifiers);
  };
  const hpAfter = (mv: SkillActiveMoveDef) => p.hp - computeActualSelfHpCost(p.hp, d.fullHp, mv.self_hp_cost_pct) - pois;
  const baseNorm = estDmg(eval1(p.fp, 1), p.fp, 1, 1, 0), normKill = kills(baseNorm);

  let cSk: SkillDef | null = null, cMv: SkillActiveMoveDef | null = null, cHits = 1, cLethal = false;
  if (!normKill) {
    let bestD = -1;
    for (const [sk, mv, hits] of ready) {
      const ha = hpAfter(mv);
      if (hits <= 0 || ha <= 0 || (isDuel && (mv.self_hp_cost_pct ?? 0) > 0 && hpR(ha) <= 0.15)) continue;
      const dm = estMv(sk, mv, hits);
      if (!kills(dm)) continue;
      if (!cMv || ((mv.self_stun_rounds === 0) !== (cMv.self_stun_rounds === 0) ? mv.self_stun_rounds === 0 : mv.fp_cost !== cMv.fp_cost ? mv.fp_cost < cMv.fp_cost : dm !== bestD ? dm > bestD : mv.id < cMv.id)) {
        [cSk, cMv, cHits, bestD, cLethal] = [sk, mv, hits, dm, true];
      }
    }
  }

  if (!normKill && !cLethal) {
    const surv = checkSurv();
    if (surv) return surv;
    const belRes = (cost: number) => isDuel && p.fp - cost < fpRes;
    if (ehr > 0.25 && c.enemyHp > baseNorm * 1.5) {
      let bestW = 0;
      for (const [sk, mv, hits] of ready) {
        if (mv.consumes_turn || belRes(mv.fp_cost)) continue;
        let w = 0;
        for (const se of mv.status_effects ?? []) {
          const isS = se.target === 'self';
          if ((!isS && se.kind === 'poison' && ehr <= 0.3) || hasSt(isS ? 'player' : 'enemy', se.kind, se.delta)) continue;
          w += isS ? ('pdef eva phantom_dodge'.includes(se.kind) ? (hr < 0.65 && !c.enemyStunRounds ? 300 : 120) : 180) : se.kind === 'pdef' || se.kind === 'disarm' ? 200 : 160;
        }
        if (w > bestW || (w > 0 && w === bestW && cMv && (mv.fp_cost < cMv.fp_cost || (mv.fp_cost === cMv.fp_cost && mv.id < cMv.id)))) {
          [bestW, cSk, cMv, cHits] = [w, sk, mv, hits];
        }
      }
    }
    if (!cMv) {
      const unit = Math.max(baseNorm, 120), hasSh = pe.status.pdefDelta >= 15 || pe.status.phantomDodge;
      let bestS = -1;
      for (const [sk, mv, hits] of ready) {
        if (!mv.consumes_turn || belRes(mv.fp_cost)) continue;
        let sc = -1;
        if (!hits) {
          if (c.enemyStunRounds > 0 || ehr <= 0.3 || (hr >= 0.75 && c.round > 2) || !(mv.status_effects ?? []).some((se) => !hasSt(se.target === 'self' ? 'player' : 'enemy', se.kind, se.delta))) continue;
          sc = unit * (hr < 0.6 ? 1.45 : 1.15);
        } else {
          if ((isDuel && (mv.self_hp_cost_pct ?? 0) > 0 && hpR(hpAfter(mv)) <= 0.3) || (isDuel && hr < 0.45 && !hasSh && mv.self_stun_rounds > 0 && c.enemyStunRounds < mv.self_stun_rounds)) continue;
          const effD = estMv(sk, mv, hits) * (1 + (mv.ignore_pdef_pct ?? 0) * 0.45 + (mv.internal_injury_mode === 'guaranteed' ? 0.12 : mv.internal_injury_mode === 'enhanced' ? 0.06 : 0)) * (1 + Math.max(-0.15, Math.min(0.25, (mv.hit_bonus ?? 0) * 0.004)));
          const tSt = mv.target_stun_rounds ?? 0, fpDr = mv.fp_drain ?? 0, ls = mv.lifesteal_pct ?? 0;
          const ctrl = tSt > 0 && !c.enemyStunRounds && !(c.enemyStunImmunityRounds ?? 0);
          let sm = 0;
          for (const se of mv.status_effects ?? []) {
            if (se.target === 'self') { if (!hasSt('player', se.kind, se.delta)) sm |= 16; }
            else if (se.kind === 'pdef' && (se.delta ?? 0) < 0) { if (!hasSt('enemy', 'pdef', -1)) sm |= 1; }
            else if (se.kind === 'disarm') { if (!c.enemyStunRounds && !hasSt('enemy', 'disarm')) sm |= 2; }
            else if (se.kind === 'poison') { if (ehr > 0.3 && !hasSt('enemy', 'poison', se.delta)) sm |= 4; }
            else if (!hasSt('enemy', se.kind, se.delta)) sm |= 8;
          }
          if (!ctrl && !sm && !(fpDr >= 60 && c.enemyFp >= 60) && !(ls > 0 && hr < 0.85 && missHp >= minHeal * 0.5) && (effD <= baseNorm * 1.12 || (((tSt > 0 && !ctrl) || (fpDr >= 60 && c.enemyFp < 60)) && hits * mv.damage_multiplier < 1.5))) continue;
          sc = effD + unit * (
            (ctrl ? 0.9 + 0.45 * tSt : 0) + (sm & 1 ? 0.75 : 0) + (sm & 2 ? 0.65 : 0) + (sm & 4 ? 0.45 : 0) + (sm & 8 ? 0.35 : 0) + (sm & 16 ? 0.35 : 0) +
            (ls > 0 && hr < 0.8 ? (0.85 - hr) * 1.2 : 0) + (fpDr >= 60 && c.enemyFp >= 80 && ehr > 0.3 ? 0.35 : 0) +
            (c.enemyStunRounds >= 1 && hits >= 2 ? 0.3 : mv.self_stun_rounds > 0 && (ctrl ? tSt : 0) < mv.self_stun_rounds && !c.enemyStunRounds ? -0.28 * mv.self_stun_rounds : 0)
          );
        }
        if (sc > bestS || (sc === bestS && cMv && mv.id < cMv.id)) [bestS, cSk, cMv, cHits] = [sc, sk, mv, hits];
      }
    }
  }

  if (cMv && !cHits) return { kind: 'special', activeId: cMv.id, fpPlusOverride: 0 };

  const sh = cMv ? Math.max(1, cHits) : 1, mMult = cMv?.damage_multiplier ?? 1, mFlat = cMv?.flat_damage_bonus ?? 0, sMods = cSk?.combat_modifiers ?? atkMods;
  const fpA = Math.max(0, p.fp - (cMv?.fp_cost ?? 0)), maxSafe = Math.min(maxFpP, Math.floor(Math.max(0, fpA - (!isDuel || cLethal || normKill ? 0 : fpRes)) / sh));
  let bestFp = 0, bestD = estDmg(0, fpA, sh, mMult, mFlat, sMods);
  for (const cand of [...new Set([0, 1, wDiv, Math.floor(maxSafe / 3), Math.floor((maxSafe * 2) / 3), maxSafe].map((v) => clampInt(v, 0, maxSafe)))].sort((a, b) => a - b)) {
    if (!cand || fpAdd(cand, Math.max(0, fpA - sh * cand)) <= 0) continue;
    const cd = estDmg(cand, fpA, sh, mMult, mFlat, sMods);
    if (cd <= bestD) continue;
    if (kills(bestD)) break;
    if (kills(cd) || cand === 1 || (cd - bestD) / Math.max(1, (cand - bestFp) * sh) >= 0.25) [bestFp, bestD] = [cand, cd];
  }
  return cMv ? { kind: 'special', activeId: cMv.id, fpPlusOverride: bestFp } : { kind: 'attack', fpPlusOverride: bestFp };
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
