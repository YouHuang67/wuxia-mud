import type {
  CombatStatusKind,
  ContentRegistry,
  EffectExpr,
  ItemDef,
  MaxStatRefKey,
  NodeRestSpot,
} from '@wuxia/content-schema';
import { advanceVirtualTime } from './clock.js';
import { computeEndingEpitaph, resolveEndingTitleAndSummary } from './ending.js';
import { resolvePlayerItemDef } from './forge.js';
import { clampInt } from './formulas.js';
import { nextFloat } from './prng.js';
import type { GameEvent } from './protocol-types.js';
import type { GameState, GearSlotKey } from './state-types.js';
import { markNodeVisited, pushRecentLog } from './state-utils.js';
import {
  autoEquipNewSkillIfSlotEmpty,
  derivePlayerStats,
  isSkillAllowedInSlot,
  syncPlayerDerivedCaps,
} from './stats.js';

export const MAX_EFFECT_BRANCH_DEPTH = 8;

export function canFitInInventory(
  state: GameState,
  itemDef: ItemDef,
  count: number,
  reg: ContentRegistry,
): boolean {
  const safeCount = Math.max(1, Math.floor(count));
  if (itemDef.key_item) {
    return true;
  }
  const maxSlots = reg.balance.character.max_inventory_slots;
  const maxStack = reg.balance.character.max_stack_size;
  const freeSlots = Math.max(0, maxSlots - state.inventory.length);
  if (!itemDef.stackable) {
    return freeSlots >= safeCount;
  }
  let roomInExisting = 0;
  for (const entry of state.inventory) {
    if (entry.itemId === itemDef.id && entry.quantity < maxStack) {
      roomInExisting += maxStack - entry.quantity;
    }
  }
  return roomInExisting + freeSlots * maxStack >= safeCount;
}

export function computePawnSellPrice(itemPrice: number, reg: ContentRegistry): number {
  return Math.max(1, Math.floor(itemPrice * reg.balance.economy.pawn_sell_rate));
}

export function isItemPawnable(
  state: GameState,
  itemDef: ItemDef,
): { ok: boolean; availableQty: number; equippedCount: number; reason?: string } {
  if (itemDef.key_item || !itemDef.sellable || itemDef.price <= 0) {
    return {
      ok: false,
      availableQty: 0,
      equippedCount: 0,
      reason: `【${itemDef.name}】属于贵重信物或不可收购物品，无法典当。`,
    };
  }
  let equippedCount = 0;
  for (const eqId of Object.values(state.player.equippedGear)) {
    if (eqId === itemDef.id) equippedCount += 1;
  }
  let totalQty = 0;
  for (const entry of state.inventory) {
    if (entry.itemId === itemDef.id && entry.quantity > 0) {
      totalQty += entry.quantity;
    }
  }
  const availableQty = Math.max(0, totalQty - equippedCount);
  if (equippedCount > 0 && availableQty <= 0) {
    return {
      ok: false,
      availableQty: 0,
      equippedCount,
      reason: `【${itemDef.name}】正在装备中，请先卸下后再典当。`,
    };
  }
  return { ok: true, availableQty, equippedCount };
}

export interface GiveItemResult {
  added: number;
  toOverflow: number;
  keyCollected: boolean;
  deduplicated: boolean;
}

export function giveItemInPlace(
  state: GameState,
  itemId: string,
  count: number,
  reg: ContentRegistry,
): GiveItemResult {
  const safeCount = Math.max(1, Math.floor(count));
  const itemDef = resolvePlayerItemDef(state.player, reg, itemId);
  if (!itemDef) {
    return { added: 0, toOverflow: 0, keyCollected: false, deduplicated: false };
  }

  // Key items go directly to keyCollectibles (never consume 20-slot inventory) with dedup_key guard.
  if (itemDef.key_item) {
    const alreadyHasExact = state.keyCollectibles.includes(itemId);
    const alreadyHasDedup =
      itemDef.dedup_key != null &&
      state.keyCollectibles.some((existingId) => {
        const existingDef = reg.getItem(existingId);
        return existingDef?.dedup_key === itemDef.dedup_key;
      });

    if (alreadyHasExact || alreadyHasDedup) {
      return { added: 0, toOverflow: 0, keyCollected: false, deduplicated: true };
    }
    state.keyCollectibles.push(itemId);
    return { added: 1, toOverflow: 0, keyCollected: true, deduplicated: false };
  }

  const maxSlots = reg.balance.character.max_inventory_slots;
  const maxStack = reg.balance.character.max_stack_size;
  let remaining = safeCount;
  let added = 0;

  if (itemDef.stackable) {
    for (const entry of state.inventory) {
      if (entry.itemId === itemId && entry.quantity < maxStack) {
        const room = maxStack - entry.quantity;
        const put = Math.min(room, remaining);
        entry.quantity += put;
        added += put;
        remaining -= put;
        if (remaining === 0) break;
      }
    }
    while (remaining > 0 && state.inventory.length < maxSlots) {
      const put = Math.min(maxStack, remaining);
      state.inventory.push({ itemId, quantity: put });
      added += put;
      remaining -= put;
    }
  } else {
    while (remaining > 0 && state.inventory.length < maxSlots) {
      state.inventory.push({ itemId, quantity: 1 });
      added += 1;
      remaining -= 1;
    }
  }

  // Overflow protection: excess items are preserved in overflowStash, never silently dropped.
  let toOverflow = 0;
  if (remaining > 0) {
    const existingOverflow = state.overflowStash.find((e) => e.itemId === itemId);
    if (existingOverflow && itemDef.stackable) {
      existingOverflow.quantity += remaining;
    } else {
      state.overflowStash.push({ itemId, quantity: remaining });
    }
    toOverflow = remaining;
  }

  return { added, toOverflow, keyCollected: false, deduplicated: false };
}

export function removeItemInPlace(
  state: GameState,
  itemId: string,
  count: number,
  reg: ContentRegistry,
): boolean {
  const safeCount = Math.max(1, Math.floor(count));
  const itemDef = resolvePlayerItemDef(state.player, reg, itemId);
  if (itemDef?.key_item) {
    return false;
  }

  let available = 0;
  for (const entry of state.inventory) {
    if (entry.itemId === itemId) available += entry.quantity;
  }
  if (available < safeCount) return false;

  let toRemove = safeCount;
  for (let i = state.inventory.length - 1; i >= 0 && toRemove > 0; i -= 1) {
    const entry = state.inventory[i];
    if (!entry || entry.itemId !== itemId) continue;
    if (entry.quantity <= toRemove) {
      toRemove -= entry.quantity;
      state.inventory.splice(i, 1);
    } else {
      entry.quantity -= toRemove;
      toRemove = 0;
    }
  }

  // Unequip if no copies remain in inventory.
  const stillHas = state.inventory.some((e) => e.itemId === itemId);
  if (!stillHas) {
    for (const slot of Object.keys(state.player.equippedGear) as GearSlotKey[]) {
      if (state.player.equippedGear[slot] === itemId) {
        state.player.equippedGear[slot] = null;
      }
    }
    syncPlayerDerivedCaps(state, reg);
  }
  return true;
}

export function equipItemInPlace(
  state: GameState,
  itemId: string,
  reg: ContentRegistry,
): { ok: boolean; message: string } {
  const itemDef = resolvePlayerItemDef(state.player, reg, itemId);
  if (!itemDef || !itemDef.equip_slot) {
    return { ok: false, message: '该物品无法穿戴或装备。' };
  }
  const hasItem = state.inventory.some((e) => e.itemId === itemId && e.quantity > 0);
  if (!hasItem) {
    return { ok: false, message: `行囊中未找到【${itemDef.name}】。` };
  }

  const slot = itemDef.equip_slot;
  const current = state.player.equippedGear[slot];
  if (current === itemId) {
    state.player.equippedGear[slot] = null;
    syncPlayerDerivedCaps(state, reg);
    return { ok: true, message: `你卸下了【${itemDef.name}】。` };
  }

  state.player.equippedGear[slot] = itemId;

  // QoL-1: When actively equipping a weapon with empty weapon skill slot and exactly 1 matching
  // learned non-basic weapon skill, auto-equip it (and link empty parry ONLY when weapon slot was filled).
  let autoSkillSuffix = '';
  if (slot === 'weapon' && itemDef.weapon_type && state.player.equippedSkills.weapon === null) {
    const matchingSkillIds = Object.entries(state.player.skills)
      .filter(([id, learned]) => {
        if (learned.level < 1) return false;
        const sk = reg.getSkill(id);
        return Boolean(
          sk &&
            !sk.is_basic &&
            sk.slot_category === 'weapon' &&
            sk.weapon_type === itemDef.weapon_type,
        );
      })
      .map(([id]) => id);

    if (matchingSkillIds.length === 1) {
      const matchedId = matchingSkillIds[0];
      const matchedDef = matchedId ? reg.getSkill(matchedId) : undefined;
      if (matchedId && matchedDef) {
        state.player.equippedSkills.weapon = matchedId;
        if (state.player.equippedSkills.parry === null && isSkillAllowedInSlot(matchedDef, 'parry')) {
          state.player.equippedSkills.parry = matchedId;
        }
        autoSkillSuffix = `，并自动装配【${matchedDef.name}】`;
      }
    }
  }

  syncPlayerDerivedCaps(state, reg);
  return { ok: true, message: `你装备了【${itemDef.name}】${autoSkillSuffix}。` };
}

export function claimOverflowInPlace(
  state: GameState,
  reg: ContentRegistry,
): { movedCount: number; remainingEntries: number } {
  if (state.overflowStash.length === 0) {
    return { movedCount: 0, remainingEntries: 0 };
  }
  const pending = [...state.overflowStash];
  state.overflowStash = [];
  let movedCount = 0;

  for (const entry of pending) {
    const res = giveItemInPlace(state, entry.itemId, entry.quantity, reg);
    movedCount += res.added;
  }

  return { movedCount, remainingEntries: state.overflowStash.length };
}

function resolveMaxStatRef(state: GameState, ref: MaxStatRefKey, reg: ContentRegistry): number {
  const d = derivePlayerStats(state.player, reg);
  switch (ref) {
    case 'maxhp':
      return state.player.maxhp;
    case 'full_hp':
      return d.fullHp;
    case 'maxfp':
      return state.player.maxfp;
    case 'full_fp':
      return d.fullFp;
    case 'maxmp':
      return state.player.maxmp;
    case 'full_mp':
      return d.fullMp;
    case 'max_food':
      return d.maxFood;
    case 'max_water':
      return d.maxWater;
  }
}

export interface ApplyEffectsOutcome {
  narrations: string[];
  recoveryNotes: string[];
  pendingCombat?: { npcId: string; mode: 'spar' | 'duel' };
  teleportedTo?: string;
}

export interface ItemUseEffectivenessResult {
  effective: boolean;
  reason?: string;
}

function matchesClearStatusTarget(
  kind: CombatStatusKind,
  delta: number,
  status?: CombatStatusKind | 'all_negative',
  statuses?: CombatStatusKind[],
): boolean {
  if (statuses && statuses.length > 0) {
    return statuses.includes(kind);
  }
  if (status && status !== 'all_negative') {
    return kind === status;
  }
  return kind === 'poison' || kind === 'disarm' || delta < 0;
}

/**
 * AUD-14: Sequentially simulates stat/recovery effects on a lightweight resource snapshot
 * so consumables are NEVER wasted when all target attributes are already full.
 * Also allows antidotes (`clear_combat_status`) whenever the player has a matching combat status!
 */
export function checkItemUseEffectiveness(
  state: GameState,
  item: ItemDef,
  reg: ContentRegistry,
): ItemUseEffectivenessResult {
  const effects = item.use_effects;
  if (!effects || effects.length === 0) {
    return { effective: true };
  }

  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const energyCap = reg.balance.character.max_energy_cap;

  let simHp = p.hp;
  let simMaxHp = p.maxhp;
  let simFp = p.fp;
  let simMaxFp = p.maxfp;
  let simMp = p.mp;
  let simMaxMp = p.maxmp;
  let simFood = p.food;
  let simWater = p.water;

  let hasRecoveryEffect = false;
  let hasClearStatusEffect = false;
  let matchedClearableStatus = false;
  let totalGain = 0;
  const targetKinds = new Set<'hp' | 'fp' | 'mp' | 'food' | 'water'>();

  for (const eff of effects) {
    if (eff.type === 'narrative') continue;

    if (eff.type === 'clear_combat_status') {
      hasClearStatusEffect = true;
      const activeStatuses = state.activeCombat?.activeStatuses ?? [];
      if (
        activeStatuses.some(
          (st) =>
            st.side === 'player' &&
            st.remainingRounds > 0 &&
            matchesClearStatusTarget(st.kind, st.delta, eff.status, eff.statuses),
        )
      ) {
        matchedClearableStatus = true;
      }
      continue;
    }

    if (eff.type === 'heal_pct') {
      hasRecoveryEffect = true;
      targetKinds.add('hp');
      const amount = Math.max(1, Math.floor(d.fullHp * eff.pct_of_full_hp));
      if (eff.target === 'maxhp') {
        const next = Math.min(d.fullHp, simMaxHp + amount);
        totalGain += Math.max(0, next - simMaxHp);
        simMaxHp = next;
      } else {
        const next = Math.min(simMaxHp, simHp + amount);
        totalGain += Math.max(0, next - simHp);
        simHp = next;
      }
      continue;
    }

    if (eff.type === 'add_stat') {
      const delta = Math.trunc(eff.delta);
      if (delta <= 0) {
        return { effective: true };
      }
      switch (eff.key) {
        case 'hp': {
          hasRecoveryEffect = true;
          targetKinds.add('hp');
          const next = clampInt(simHp + delta, 0, simMaxHp);
          totalGain += Math.max(0, next - simHp);
          simHp = next;
          break;
        }
        case 'maxhp': {
          hasRecoveryEffect = true;
          targetKinds.add('hp');
          const next = clampInt(simMaxHp + delta, 1, d.fullHp);
          totalGain += Math.max(0, next - simMaxHp);
          simMaxHp = next;
          break;
        }
        case 'fp': {
          hasRecoveryEffect = true;
          targetKinds.add('fp');
          const next = clampInt(simFp + delta, 0, Math.max(simFp, simMaxFp));
          totalGain += Math.max(0, next - simFp);
          simFp = next;
          break;
        }
        case 'maxfp': {
          hasRecoveryEffect = true;
          targetKinds.add('fp');
          const next = clampInt(simMaxFp + delta, 0, energyCap);
          totalGain += Math.max(0, next - simMaxFp);
          simMaxFp = next;
          break;
        }
        case 'mp': {
          hasRecoveryEffect = true;
          targetKinds.add('mp');
          const next = clampInt(simMp + delta, 0, simMaxMp);
          totalGain += Math.max(0, next - simMp);
          simMp = next;
          break;
        }
        case 'maxmp': {
          hasRecoveryEffect = true;
          targetKinds.add('mp');
          const next = clampInt(simMaxMp + delta, 0, energyCap);
          totalGain += Math.max(0, next - simMaxMp);
          simMaxMp = next;
          break;
        }
        case 'food': {
          hasRecoveryEffect = true;
          targetKinds.add('food');
          const next = clampInt(simFood + delta, 0, d.maxFood);
          totalGain += Math.max(0, next - simFood);
          simFood = next;
          break;
        }
        case 'water': {
          hasRecoveryEffect = true;
          targetKinds.add('water');
          const next = clampInt(simWater + delta, 0, d.maxWater);
          totalGain += Math.max(0, next - simWater);
          simWater = next;
          break;
        }
        default:
          // exp / pot / gold / morals / luck are always effective
          return { effective: true };
      }
      continue;
    }

    if (eff.type === 'set_stat') {
      hasRecoveryEffect = true;
      const val =
        eff.value_ref !== undefined
          ? resolveMaxStatRef(state, eff.value_ref, reg)
          : (eff.value ?? 0);
      switch (eff.key) {
        case 'hp':
          targetKinds.add('hp');
          if (val > simHp) {
            const next = clampInt(val, 0, simMaxHp);
            totalGain += Math.max(0, next - simHp);
            simHp = next;
          }
          break;
        case 'maxhp':
          targetKinds.add('hp');
          if (val > simMaxHp) {
            const next = clampInt(val, 1, d.fullHp);
            totalGain += Math.max(0, next - simMaxHp);
            simMaxHp = next;
          }
          break;
        case 'fp':
          targetKinds.add('fp');
          if (val > simFp) {
            const next = clampInt(val, 0, simMaxFp);
            totalGain += Math.max(0, next - simFp);
            simFp = next;
          }
          break;
        case 'mp':
          targetKinds.add('mp');
          if (val > simMp) {
            const next = clampInt(val, 0, simMaxMp);
            totalGain += Math.max(0, next - simMp);
            simMp = next;
          }
          break;
        case 'food':
          targetKinds.add('food');
          if (val > simFood) {
            const next = clampInt(val, 0, d.maxFood);
            totalGain += Math.max(0, next - simFood);
            simFood = next;
          }
          break;
        case 'water':
          targetKinds.add('water');
          if (val > simWater) {
            const next = clampInt(val, 0, d.maxWater);
            totalGain += Math.max(0, next - simWater);
            simWater = next;
          }
          break;
      }
      continue;
    }

    // Any non-recovery functional effect (give_item, set_flag, learn_skill, etc.) is always allowed.
    return { effective: true };
  }

  if (matchedClearableStatus || (!hasRecoveryEffect && !hasClearStatusEffect) || totalGain > 0) {
    return { effective: true };
  }
  if (hasClearStatusEffect && !hasRecoveryEffect) {
    return { effective: false, reason: `当前并未中毒或受负面状态影响，无需使用【${item.name}】。` };
  }

  if (targetKinds.size === 1 && targetKinds.has('food')) {
    return { effective: false, reason: `当前饱食已满，无需再食用【${item.name}】。` };
  }
  if (targetKinds.size === 1 && targetKinds.has('water')) {
    return { effective: false, reason: `当前饮水已满，无需再饮用【${item.name}】。` };
  }
  if (targetKinds.size === 1 && targetKinds.has('fp')) {
    if (p.maxfp === 0) {
      return {
        effective: false,
        reason: `你当前内力上限为 0，请先学并装配门派内功，再去安全区「打坐修内」。`,
      };
    }
    return {
      effective: false,
      reason: `当前内力已满（${p.fp}/${p.maxfp}），无需使用【${item.name}】。`,
    };
  }
  if (targetKinds.has('hp')) {
    return { effective: false, reason: `当前气血与内伤均已充盈，无需使用【${item.name}】。` };
  }
  return { effective: false, reason: `当前状态已满，无需使用【${item.name}】。` };
}

export const REST_DURATION_SEC = 300;
export const REST_COOLDOWN_SEC = 180;

/**
 * AUD-07: Executes rest at an inn or bed spot.
 * - Advances 300s (1 shichen) WITHOUT aging and WITHOUT free food/water refill.
 * - 'inn' restores internal injury (maxhp -> fullHp), outer hp, and fp/mp.
 * - 'bed' restores outer hp and fp/mp (does NOT cure internal injury).
 * - Sets restCooldownUntilSec AFTER advancing virtualTimeSec to prevent deadlock/bypass.
 */
export function executeRestAtSpotInPlace(
  state: GameState,
  spot: NodeRestSpot,
  reg: ContentRegistry,
  outEvents: GameEvent[],
  durationSec = REST_DURATION_SEC,
  silentLog = false,
): { narrations: string[] } {
  advanceVirtualTime(
    state,
    durationSec,
    { consumeSurvival: false, advanceAge: false },
    reg,
  );
  const d = derivePlayerStats(state.player, reg);
  if (spot === 'inn') {
    state.player.maxhp = d.fullHp;
  }
  state.player.hp = state.player.maxhp;
  state.player.fp = Math.max(state.player.fp, state.player.maxfp);
  state.player.mp = Math.max(state.player.mp, state.player.maxmp);
  syncPlayerDerivedCaps(state, reg);
  state.restCooldownUntilSec = state.virtualTimeSec + REST_COOLDOWN_SEC;

  const text =
    spot === 'inn'
      ? '你在客栈休息片刻，气血、内伤与内力已全部回满。'
      : '你在床榻小憩片刻，外伤气血与内力已恢复（内伤需运功疗伤、吃金创药或去客栈休息）。';
  if (!silentLog) {
    pushRecentLog(state, text);
  }
  outEvents.push({
    type: 'STAT_CHANGED',
    summary: spot === 'inn' ? '客栈休息完毕（气血、内伤与内力全满）' : '床榻小憩完毕（外伤与内力恢复）',
  });
  return { narrations: [text] };
}

export function applyEffectsInPlace(
  state: GameState,
  effects: readonly EffectExpr[] | undefined,
  reg: ContentRegistry,
  outEvents: GameEvent[],
  depth = 0,
): ApplyEffectsOutcome {
  const narrations: string[] = [];
  const recoveryNotes: string[] = [];
  let pendingCombat: { npcId: string; mode: 'spar' | 'duel' } | undefined;
  let teleportedTo: string | undefined;

  if (!effects || effects.length === 0) {
    return { narrations, recoveryNotes };
  }

  for (const eff of effects) {
    switch (eff.type) {
      case 'narrative': {
        narrations.push(eff.text);
        pushRecentLog(state, eff.text);
        break;
      }
      case 'add_stat': {
        const p = state.player;
        const d = derivePlayerStats(p, reg);
        const delta = Math.trunc(eff.delta);
        let actualDelta = delta;
        switch (eff.key) {
          case 'hp': {
            const before = p.hp;
            p.hp = clampInt(p.hp + delta, 0, p.maxhp);
            actualDelta = p.hp - before;
            if (actualDelta > 0) recoveryNotes.push(`气血 +${actualDelta}`);
            break;
          }
          case 'maxhp': {
            const before = p.maxhp;
            p.maxhp = clampInt(p.maxhp + delta, 1, d.fullHp);
            p.hp = Math.min(p.hp, p.maxhp);
            actualDelta = p.maxhp - before;
            if (actualDelta > 0) recoveryNotes.push(`内伤好转（血上限 +${actualDelta}）`);
            break;
          }
          case 'fp': {
            const before = p.fp;
            const fpFloor = d.fullFp > 0 ? 10 : 0;
            const upper =
              delta > 0 ? Math.max(p.fp, p.maxfp) : Math.max(fpFloor, p.maxfp * 2, p.maxfp);
            p.fp = clampInt(p.fp + delta, 0, upper);
            actualDelta = p.fp - before;
            if (actualDelta > 0) recoveryNotes.push(`内力 +${actualDelta}`);
            break;
          }
          case 'maxfp': {
            const oldFullHp = d.fullHp;
            const before = p.maxfp;
            p.maxfp = clampInt(p.maxfp + delta, 0, reg.balance.character.max_energy_cap);
            actualDelta = p.maxfp - before;
            const newFullHp = derivePlayerStats(p, reg).fullHp;
            const hpGrowth = Math.max(0, newFullHp - oldFullHp);
            if (hpGrowth > 0) {
              p.fullHp = newFullHp;
              p.maxhp = Math.min(newFullHp, p.maxhp + hpGrowth);
              p.hp = Math.min(p.maxhp, p.hp + hpGrowth);
            }
            break;
          }
          case 'mp': {
            const before = p.mp;
            const mpFloor = d.fullMp > 0 ? 10 : 0;
            const upper =
              delta > 0 ? Math.max(p.mp, p.maxmp) : Math.max(mpFloor, p.maxmp * 2, p.maxmp);
            p.mp = clampInt(p.mp + delta, 0, upper);
            actualDelta = p.mp - before;
            if (actualDelta > 0) recoveryNotes.push(`法力 +${actualDelta}`);
            break;
          }
          case 'maxmp': {
            const before = p.maxmp;
            p.maxmp = clampInt(p.maxmp + delta, 0, reg.balance.character.max_energy_cap);
            actualDelta = p.maxmp - before;
            break;
          }
          case 'food': {
            const before = p.food;
            p.food = clampInt(p.food + delta, 0, d.maxFood);
            actualDelta = p.food - before;
            if (actualDelta > 0) recoveryNotes.push(`饱食 +${actualDelta}`);
            break;
          }
          case 'water': {
            const before = p.water;
            p.water = clampInt(p.water + delta, 0, d.maxWater);
            actualDelta = p.water - before;
            if (actualDelta > 0) recoveryNotes.push(`饮水 +${actualDelta}`);
            break;
          }
          case 'exp':
            p.exp = Math.max(0, p.exp + delta);
            break;
          case 'pot':
            p.potential = Math.max(0, p.potential + delta);
            break;
          case 'gold':
            p.gold = Math.max(0, p.gold + delta);
            break;
          case 'morals':
            p.morals = clampInt(p.morals + delta, 0, 255);
            break;
          case 'luck':
            p.baseLuc = clampInt(p.baseLuc + delta, 0, reg.balance.character.luck_cap);
            break;
        }
        syncPlayerDerivedCaps(state, reg);
        outEvents.push({
          type: 'STAT_CHANGED',
          summary: `${eff.key} ${actualDelta >= 0 ? '+' : ''}${actualDelta}`,
        });
        break;
      }
      case 'set_stat': {
        const val =
          eff.value_ref !== undefined
            ? resolveMaxStatRef(state, eff.value_ref, reg)
            : (eff.value ?? 0);
        const p = state.player;
        const d = derivePlayerStats(p, reg);
        switch (eff.key) {
          case 'hp':
            p.hp = clampInt(val, 0, p.maxhp);
            break;
          case 'maxhp':
            p.maxhp = clampInt(val, 1, d.fullHp);
            p.hp = Math.min(p.hp, p.maxhp);
            break;
          case 'fp':
            p.fp = clampInt(val, 0, Math.max(p.maxfp * 2, p.maxfp));
            break;
          case 'mp':
            p.mp = clampInt(val, 0, Math.max(p.maxmp * 2, p.maxmp));
            break;
          case 'food':
            p.food = clampInt(val, 0, d.maxFood);
            break;
          case 'water':
            p.water = clampInt(val, 0, d.maxWater);
            break;
        }
        syncPlayerDerivedCaps(state, reg);
        outEvents.push({ type: 'STAT_CHANGED', summary: `${eff.key} = ${val}` });
        break;
      }
      case 'heal_pct': {
        const d = derivePlayerStats(state.player, reg);
        const amount = Math.max(1, Math.floor(d.fullHp * eff.pct_of_full_hp));
        let actual = 0;
        if (eff.target === 'maxhp') {
          const before = state.player.maxhp;
          state.player.maxhp = Math.min(d.fullHp, state.player.maxhp + amount);
          actual = state.player.maxhp - before;
          if (actual > 0) recoveryNotes.push(`内伤好转（血上限 +${actual}）`);
        } else {
          const before = state.player.hp;
          state.player.hp = Math.min(state.player.maxhp, state.player.hp + amount);
          actual = state.player.hp - before;
          if (actual > 0) recoveryNotes.push(`气血 +${actual}`);
        }
        outEvents.push({ type: 'STAT_CHANGED', summary: `${eff.target} +${actual}` });
        break;
      }
      case 'give_item': {
        const cnt = eff.count ?? 1;
        const res = giveItemInPlace(state, eff.item_id, cnt, reg);
        const itemName = reg.getItem(eff.item_id)?.name ?? eff.item_id;
        if (res.keyCollected) {
          narrations.push(`获得关键信物【${itemName}】，已收入信物匣。`);
          outEvents.push({ type: 'ITEM_CHANGED', itemId: eff.item_id, delta: 1 });
        } else if (res.added > 0 || res.toOverflow > 0) {
          if (res.toOverflow > 0) {
            narrations.push(`获得【${itemName}】×${cnt}（背包已满，其中 ${res.toOverflow} 件转入临时存放）。`);
          } else {
            narrations.push(`获得【${itemName}】×${res.added}。`);
          }
          outEvents.push({
            type: 'ITEM_CHANGED',
            itemId: eff.item_id,
            delta: res.added + res.toOverflow,
            toOverflow: res.toOverflow > 0,
          });
        }
        break;
      }
      case 'remove_item': {
        const cnt = eff.count ?? 1;
        if (removeItemInPlace(state, eff.item_id, cnt, reg)) {
          outEvents.push({ type: 'ITEM_CHANGED', itemId: eff.item_id, delta: -cnt });
        }
        break;
      }
      case 'set_flag': {
        state.flags[eff.key] = eff.value;
        break;
      }
      case 'add_var': {
        const cur = state.vars[eff.key];
        const base = typeof cur === 'number' ? cur : 0;
        state.vars[eff.key] = base + eff.delta;
        break;
      }
      case 'set_var': {
        state.vars[eff.key] = eff.value;
        break;
      }
      case 'learn_skill': {
        const skillDef = reg.getSkill(eff.skill_id);
        if (!skillDef) break;
        const targetLv = Math.max(1, eff.level ?? 1);
        const existing = state.player.skills[eff.skill_id];
        const newlyLearned = !existing || existing.level === 0;
        if (!existing) {
          if (Object.keys(state.player.skills).length < reg.balance.character.max_learned_skills) {
            state.player.skills[eff.skill_id] = { level: targetLv, progress: 0 };
            narrations.push(`你习得了【${skillDef.name}】（第 ${targetLv} 级）。`);
          }
        } else if (existing.level < targetLv) {
          existing.level = targetLv;
          narrations.push(`你的【${skillDef.name}】精进至第 ${targetLv} 级。`);
        }
        if (newlyLearned && state.player.skills[eff.skill_id] && state.player.skills[eff.skill_id]!.level >= 1) {
          autoEquipNewSkillIfSlotEmpty(state, eff.skill_id, reg);
        }
        syncPlayerDerivedCaps(state, reg);
        break;
      }
      case 'add_rumor': {
        if (!state.rumors.some((r) => r.id === eff.rumor_id)) {
          state.rumors.push({ id: eff.rumor_id, text: eff.text, status: 'active' });
          narrations.push(`〔江湖传闻〕${eff.text}`);
        }
        break;
      }
      case 'resolve_rumor': {
        const targetRumor = state.rumors.find((r) => r.id === eff.rumor_id);
        if (targetRumor) {
          targetRumor.status = 'resolved';
        }
        break;
      }
      case 'random_branch': {
        if (depth >= MAX_EFFECT_BRANCH_DEPTH || eff.branches.length === 0) {
          break;
        }
        let totalWeight = 0;
        for (const b of eff.branches) {
          if (Number.isFinite(b.weight) && b.weight > 0) {
            totalWeight += b.weight;
          }
        }
        if (totalWeight <= 0) break;
        const roll = nextFloat(state.rngState);
        state.rngState = roll.next;
        const targetWeight = roll.value * totalWeight;
        let acc = 0;
        let chosen = eff.branches[eff.branches.length - 1];
        for (const b of eff.branches) {
          if (!Number.isFinite(b.weight) || b.weight <= 0) continue;
          acc += b.weight;
          if (targetWeight < acc) {
            chosen = b;
            break;
          }
        }
        if (chosen) {
          const sub = applyEffectsInPlace(state, chosen.effects, reg, outEvents, depth + 1);
          narrations.push(...sub.narrations);
          recoveryNotes.push(...sub.recoveryNotes);
          if (sub.pendingCombat) pendingCombat = sub.pendingCombat;
          if (sub.teleportedTo) teleportedTo = sub.teleportedTo;
        }
        break;
      }
      case 'mark_cooldown': {
        const pace = reg.balance.pace_presets[state.config.paceMode];
        const scaledSec = Math.max(1, Math.round(eff.duration_sec * pace.cooldown_scale));
        if (!state.cooldowns) {
          state.cooldowns = {};
        }
        state.cooldowns[eff.key] = state.virtualTimeSec + scaledSec;
        break;
      }
      case 'advance_time': {
        advanceVirtualTime(
          state,
          eff.duration_sec,
          { consumeSurvival: false, advanceAge: false },
          reg,
        );
        break;
      }
      case 'start_combat': {
        pendingCombat = { npcId: eff.npc_id, mode: eff.mode };
        break;
      }
      case 'teleport': {
        if (reg.getNode(eff.target_node_id)) {
          state.currentNodeId = eff.target_node_id;
          // PT-E1-03 invariant: teleport strictly clears previousNodeId!
          state.previousNodeId = null;
          markNodeVisited(state, eff.target_node_id);
          teleportedTo = eff.target_node_id;
        }
        break;
      }
      case 'rest_inn': {
        const restRes = executeRestAtSpotInPlace(state, 'inn', reg, outEvents, eff.duration_sec);
        narrations.push(...restRes.narrations);
        break;
      }
      case 'join_sect': {
        const prevTeacher = state.player.teacherId;
        state.player.sectId = eff.sect_id;
        if (eff.teacher_id !== undefined) {
          state.player.teacherId = eff.teacher_id;
          if (eff.teacher_id && eff.teacher_id !== prevTeacher) {
            delete state.flags['flag_grad_cur'];
          }
        }
        const sectName =
          eff.sect_id === reg.naming.unaffiliated_sect_id
            ? reg.naming.unaffiliated_title
            : (reg.getSectMeta(eff.sect_id)?.name ?? eff.sect_id);
        const teacherName = eff.teacher_id ? (reg.getNpc(eff.teacher_id)?.name ?? eff.teacher_id) : null;
        const msg = teacherName
          ? `你正式拜入【${sectName}】，师从【${teacherName}】！`
          : `你已归入【${sectName}】门下！`;
        narrations.push(msg);
        pushRecentLog(state, msg);
        outEvents.push({
          type: 'STAT_CHANGED',
          summary: teacherName ? `join_sect:${sectName}:${teacherName}` : `join_sect:${sectName}`,
        });
        break;
      }
      case 'clear_combat_status': {
        const c = state.activeCombat;
        if (c?.activeStatuses && c.activeStatuses.length > 0) {
          const beforeCount = c.activeStatuses.length;
          c.activeStatuses = c.activeStatuses.filter(
            (st) =>
              st.side !== 'player' ||
              !matchesClearStatusTarget(st.kind, st.delta, eff.status, eff.statuses),
          );
          const cleared = beforeCount - c.activeStatuses.length;
          if (cleared > 0) {
            const label = eff.status === 'poison' || (eff.statuses?.length === 1 && eff.statuses[0] === 'poison')
              ? '解除中毒'
              : '清除负面状态';
            recoveryNotes.push(label);
            outEvents.push({ type: 'STAT_CHANGED', summary: label });
          }
        }
        break;
      }
      case 'trigger_ending': {
        if (!state.completedEndings) {
          state.completedEndings = [];
        }
        const isFirstClear = !state.completedEndings.includes(eff.ending_id);
        if (isFirstClear) {
          state.completedEndings.push(eff.ending_id);
        }
        const epitaph = computeEndingEpitaph(state, reg);
        const meta = resolveEndingTitleAndSummary(eff.ending_id, {
          ...(eff.title !== undefined ? { title: eff.title } : {}),
          ...(eff.summary !== undefined ? { summary: eff.summary } : {}),
        });
        const msg = `【终局卷轴·${meta.title}】${meta.summary} 江湖留评：「${epitaph.epitaphTitle}」——${epitaph.epitaphDesc}`;
        narrations.push(msg);
        pushRecentLog(state, `达成结局【${meta.title}】· 江湖评语「${epitaph.epitaphTitle}」`);
        outEvents.push({
          type: 'ENDING_TRIGGERED',
          endingId: eff.ending_id,
          title: meta.title,
          summary: meta.summary,
          epitaphTitle: epitaph.epitaphTitle,
          epitaphDesc: epitaph.epitaphDesc,
          isFirstClear,
        });
        break;
      }
    }
  }

  return { narrations, recoveryNotes, pendingCombat, teleportedTo };
}
