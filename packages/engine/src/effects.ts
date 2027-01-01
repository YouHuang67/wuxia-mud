import type {
  CombatStatusKind,
  ContentRegistry,
  EffectExpr,
  ItemDef,
  MaxStatRefKey,
  NodeRestSpot,
  SkillDef,
} from '@wuxia/content-schema';
import { advanceVirtualTime } from './clock.js';
import { countItemInInventory, readStatValue } from './conditions.js';
import { computeEndingEpitaph, resolveEndingTitleAndSummary } from './ending.js';
import { resolvePlayerItemDef } from './forge.js';
import { clampInt } from './formulas.js';
import type { GameEvent } from './protocol-types.js';
import type { GameState, GearSlotKey } from './state-types.js';
import { markNodeVisited, pushRecentLog, rollFloat } from './state-utils.js';
import {
  applyFullHpGrowth,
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
  const availableQty = Math.max(0, countItemInInventory(state, itemDef.id) - equippedCount);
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
        const put = Math.min(maxStack - entry.quantity, remaining);
        entry.quantity += put;
        added += put;
        remaining -= put;
        if (remaining === 0) break;
      }
    }
  }
  const perSlot = itemDef.stackable ? maxStack : 1;
  while (remaining > 0 && state.inventory.length < maxSlots) {
    const put = Math.min(perSlot, remaining);
    state.inventory.push({ itemId, quantity: put });
    added += put;
    remaining -= put;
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

  if (countItemInInventory(state, itemId) < safeCount) return false;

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

  // QoL-1: Auto-equip sole matching non-basic weapon skill when weapon skill slot is empty
  let autoSkillSuffix = '';
  const eqSk = state.player.equippedSkills;
  if (slot === 'weapon' && itemDef.weapon_type && eqSk.weapon === null) {
    let matchedId: string | undefined;
    let matchedDef: SkillDef | undefined;
    let matchCount = 0;
    for (const [id, learned] of Object.entries(state.player.skills)) {
      if (learned.level < 1) continue;
      const sk = reg.getSkill(id);
      if (sk && !sk.is_basic && sk.slot_category === 'weapon' && sk.weapon_type === itemDef.weapon_type) {
        matchedId = id;
        matchedDef = sk;
        matchCount += 1;
      }
    }
    if (matchCount === 1 && matchedId && matchedDef) {
      eqSk.weapon = matchedId;
      if (eqSk.parry === null && isSkillAllowedInSlot(matchedDef, 'parry')) eqSk.parry = matchedId;
      autoSkillSuffix = `，并自动装配【${matchedDef.name}】`;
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
  return readStatValue(state, ref, reg);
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
  const isNeg = kind === 'poison' || kind === 'disarm' || delta < 0;
  if (statuses && statuses.length > 0) {
    return isNeg && statuses.includes(kind);
  }
  if (status && status !== 'all_negative') {
    return isNeg && kind === status;
  }
  return isNeg;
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
  const sim = {
    hp: p.hp,
    maxhp: p.maxhp,
    fp: p.fp,
    maxfp: p.maxfp,
    mp: p.mp,
    maxmp: p.maxmp,
    food: p.food,
    water: p.water,
  };
  type SimKey = keyof typeof sim;
  type TargetKind = 'hp' | 'fp' | 'mp' | 'food' | 'water';

  let hasRecoveryEffect = false;
  let hasClearStatusEffect = false;
  let matchedClearableStatus = false;
  let totalGain = 0;
  const targetKinds = new Set<TargetKind>();

  const applySim = (
    key: SimKey,
    targetVal: number,
    minV: number,
    maxV: number,
    kind: TargetKind,
    onlyIncrease = false,
  ): void => {
    hasRecoveryEffect = true;
    targetKinds.add(kind);
    if (onlyIncrease && targetVal <= sim[key]) return;
    const next = clampInt(targetVal, minV, maxV);
    totalGain += Math.max(0, next - sim[key]);
    sim[key] = next;
  };

  for (const eff of effects) {
    if (eff.type === 'narrative') continue;

    if (eff.type === 'clear_combat_status') {
      hasClearStatusEffect = true;
      if (
        (state.activeCombat?.activeStatuses ?? []).some(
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
      const amount = Math.max(1, Math.floor(d.fullHp * eff.pct_of_full_hp));
      if (eff.target === 'maxhp') {
        applySim('maxhp', sim.maxhp + amount, 1, d.fullHp, 'hp');
      } else {
        applySim('hp', sim.hp + amount, 0, sim.maxhp, 'hp');
      }
      continue;
    }

    if (eff.type === 'add_stat' || eff.type === 'set_stat') {
      const isSet = eff.type === 'set_stat';
      if (isSet) hasRecoveryEffect = true;
      const rawVal = isSet
        ? eff.value_ref !== undefined
          ? resolveMaxStatRef(state, eff.value_ref, reg)
          : (eff.value ?? 0)
        : Math.trunc(eff.delta);
      if (!isSet && rawVal <= 0) return { effective: true };

      const k = eff.key;
      const spec: [SimKey, number, number, TargetKind] | null =
        k === 'hp'
          ? ['hp', 0, sim.maxhp, 'hp']
          : k === 'maxhp'
            ? ['maxhp', 1, d.fullHp, 'hp']
            : k === 'fp'
              ? ['fp', 0, isSet ? sim.maxfp : Math.max(sim.fp, sim.maxfp), 'fp']
              : k === 'mp'
                ? ['mp', 0, sim.maxmp, 'mp']
                : k === 'food'
                  ? ['food', 0, d.maxFood, 'food']
                  : k === 'water'
                    ? ['water', 0, d.maxWater, 'water']
                    : !isSet && k === 'maxfp'
                      ? ['maxfp', 0, energyCap, 'fp']
                      : !isSet && k === 'maxmp'
                        ? ['maxmp', 0, energyCap, 'mp']
                        : null;
      if (!spec) {
        if (!isSet) return { effective: true };
        continue;
      }
      applySim(spec[0], isSet ? rawVal : sim[spec[0]] + rawVal, spec[1], spec[2], spec[3], isSet);
      continue;
    }

    return { effective: true };
  }

  if (matchedClearableStatus || (!hasRecoveryEffect && !hasClearStatusEffect) || totalGain > 0) {
    return { effective: true };
  }
  const deny = (reason: string): ItemUseEffectivenessResult => ({ effective: false, reason });
  if (hasClearStatusEffect && !hasRecoveryEffect) {
    return deny(`当前并未中毒或受负面状态影响，无需使用【${item.name}】。`);
  }
  if (targetKinds.size === 1) {
    if (targetKinds.has('food')) return deny(`当前饱食已满，无需再食用【${item.name}】。`);
    if (targetKinds.has('water')) return deny(`当前饮水已满，无需再饮用【${item.name}】。`);
    if (targetKinds.has('fp')) {
      return deny(
        p.maxfp === 0
          ? '你当前内力上限为 0，请先学并装配门派内功，再去安全区「打坐修内」。'
          : `当前内力已满（${p.fp}/${p.maxfp}），无需使用【${item.name}】。`,
      );
    }
  }
  return deny(
    targetKinds.has('hp')
      ? `当前气血与内伤均已充盈，无需使用【${item.name}】。`
      : `当前状态已满，无需使用【${item.name}】。`,
  );
}

export const REST_DURATION_SEC = 300;
export const REST_COOLDOWN_SEC = 180;

/**
 * Shared rest-spot eligibility check (OPT-A5: consumed by both engine.ts REST_AT_INN and queries.ts selectRestMenuPreview).
 * Code: 0=ok, 1=combat, 2=noSpot, 3=full, 4=bedInjured, 5=cooldown
 */
export function checkRestSpotState(
  state: GameState,
  fullHp: number,
  reg: ContentRegistry,
): [spot: NodeRestSpot | null, code: 0 | 1 | 2 | 3 | 4 | 5, cooldownRemSec: number] {
  const p = state.player;
  const spot = reg.getNode(state.currentNodeId)?.rest_spot ?? null;
  const cdRem = Math.max(0, (state.restCooldownUntilSec ?? 0) - state.virtualTimeSec);
  const code = state.activeCombat
    ? 1
    : !spot
      ? 2
      : spot === 'inn' && p.hp >= fullHp && p.maxhp >= fullHp && p.fp >= p.maxfp
        ? 3
        : spot === 'bed' && p.hp >= p.maxhp && p.fp >= p.maxfp
          ? p.maxhp < fullHp
            ? 4
            : 3
          : cdRem > 0
            ? 5
            : 0;
  return [spot, code, cdRem];
}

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

export function consumeUsableItemInPlace(
  state: GameState,
  itemId: string,
  inCombat: boolean,
  reg: ContentRegistry,
  events: GameEvent[],
): string | [ItemDef, ApplyEffectsOutcome] {
  const item = resolvePlayerItemDef(state.player, reg, itemId);
  if (!item) return '未找到该物品。';
  if (inCombat ? !item.usable_in_combat : !item.usable_out_of_combat) {
    return inCombat ? `【${item.name}】无法在战斗中使用。` : `【${item.name}】当前无法直接使用。`;
  }
  const c = state.activeCombat;
  if (inCombat && c && state.config.combatFreeActionMode === 'balanced' && c.usedItemThisRound) {
    return '本回合已服药一次（平衡模式每回合限免费 1 次），请出招或下回合再用。';
  }
  if (!state.inventory.some((e) => e.itemId === itemId && e.quantity > 0)) {
    return `行囊中已无【${item.name}】。`;
  }
  const effCheck = checkItemUseEffectiveness(state, item, reg);
  if (!effCheck.effective) {
    return effCheck.reason ?? `当前状态已满，无需使用【${item.name}】。`;
  }
  if (item.consumable) removeItemInPlace(state, itemId, 1, reg);
  if (inCombat && c) c.usedItemThisRound = true;
  return [item, applyEffectsInPlace(state, item.use_effects, reg, events)];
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
        const cap = reg.balance.character.max_energy_cap;
        const applyBounded = (
          prop: 'hp' | 'maxhp' | 'fp' | 'maxfp' | 'mp' | 'maxmp' | 'food' | 'water',
          minV: number,
          maxV: number,
          notePrefix?: string,
        ): number => {
          const before = p[prop];
          p[prop] = clampInt(before + delta, minV, maxV);
          const diff = p[prop] - before;
          if (diff > 0 && notePrefix) {
            recoveryNotes.push(notePrefix === 'maxhp' ? `内伤好转（血上限 +${diff}）` : `${notePrefix} +${diff}`);
          }
          return diff;
        };
        let actualDelta = delta;
        const k = eff.key;
        if (k === 'hp') actualDelta = applyBounded('hp', 0, p.maxhp, '气血');
        else if (k === 'maxhp') {
          actualDelta = applyBounded('maxhp', 1, d.fullHp, 'maxhp');
          p.hp = Math.min(p.hp, p.maxhp);
        } else if (k === 'fp') {
          actualDelta = applyBounded('fp', 0, delta > 0 ? Math.max(p.fp, p.maxfp) : Math.max(d.fullFp > 0 ? 10 : 0, p.maxfp * 2, p.maxfp), '内力');
        } else if (k === 'maxfp') {
          const oldFullHp = d.fullHp;
          actualDelta = applyBounded('maxfp', 0, cap);
          applyFullHpGrowth(state, oldFullHp, reg);
        } else if (k === 'mp') {
          actualDelta = applyBounded('mp', 0, delta > 0 ? Math.max(p.mp, p.maxmp) : Math.max(d.fullMp > 0 ? 10 : 0, p.maxmp * 2, p.maxmp), '法力');
        } else if (k === 'maxmp') actualDelta = applyBounded('maxmp', 0, cap);
        else if (k === 'food') actualDelta = applyBounded('food', 0, d.maxFood, '饱食');
        else if (k === 'water') actualDelta = applyBounded('water', 0, d.maxWater, '饮水');
        else if (k === 'exp') p.exp = Math.max(0, p.exp + delta);
        else if (k === 'pot') p.potential = Math.max(0, p.potential + delta);
        else if (k === 'gold') p.gold = Math.max(0, p.gold + delta);
        else if (k === 'morals') p.morals = clampInt(p.morals + delta, 0, 255);
        else if (k === 'luck') p.baseLuc = clampInt(p.baseLuc + delta, 0, reg.balance.character.luck_cap);
        syncPlayerDerivedCaps(state, reg);
        outEvents.push({ type: 'STAT_CHANGED', summary: `${k} ${actualDelta >= 0 ? '+' : ''}${actualDelta}` });
        break;
      }
      case 'set_stat': {
        const val = eff.value_ref !== undefined ? resolveMaxStatRef(state, eff.value_ref, reg) : (eff.value ?? 0);
        const p = state.player;
        const d = derivePlayerStats(p, reg);
        const k = eff.key;
        if (k === 'hp') p.hp = clampInt(val, 0, p.maxhp);
        else if (k === 'maxhp') {
          p.maxhp = clampInt(val, 1, d.fullHp);
          p.hp = Math.min(p.hp, p.maxhp);
        } else if (k === 'fp') p.fp = clampInt(val, 0, Math.max(p.maxfp * 2, p.maxfp));
        else if (k === 'mp') p.mp = clampInt(val, 0, Math.max(p.maxmp * 2, p.maxmp));
        else if (k === 'food') p.food = clampInt(val, 0, d.maxFood);
        else if (k === 'water') p.water = clampInt(val, 0, d.maxWater);
        syncPlayerDerivedCaps(state, reg);
        outEvents.push({ type: 'STAT_CHANGED', summary: `${k} = ${val}` });
        break;
      }
      case 'heal_pct': {
        const p = state.player;
        const d = derivePlayerStats(p, reg);
        const amount = Math.max(1, Math.floor(d.fullHp * eff.pct_of_full_hp));
        const isMax = eff.target === 'maxhp';
        const before = isMax ? p.maxhp : p.hp;
        if (isMax) p.maxhp = Math.min(d.fullHp, p.maxhp + amount);
        else p.hp = Math.min(p.maxhp, p.hp + amount);
        const actual = (isMax ? p.maxhp : p.hp) - before;
        if (actual > 0) recoveryNotes.push(isMax ? `内伤好转（血上限 +${actual}）` : `气血 +${actual}`);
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
          narrations.push(
            res.toOverflow > 0
              ? `获得【${itemName}】×${cnt}（背包已满，其中 ${res.toOverflow} 件转入临时存放）。`
              : `获得【${itemName}】×${res.added}。`,
          );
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
        const p = state.player;
        const oldFullHp = derivePlayerStats(p, reg).fullHp;
        const targetLv = Math.max(1, eff.level ?? 1);
        const existing = p.skills[eff.skill_id];
        const newlyLearned = !existing || existing.level === 0;
        if (!existing) {
          if (Object.keys(p.skills).length < reg.balance.character.max_learned_skills) {
            p.skills[eff.skill_id] = { level: targetLv, progress: 0 };
            narrations.push(`你习得了【${skillDef.name}】（第 ${targetLv} 级）。`);
          }
        } else if (existing.level < targetLv) {
          existing.level = targetLv;
          narrations.push(`你的【${skillDef.name}】精进至第 ${targetLv} 级。`);
        }
        if (newlyLearned && (p.skills[eff.skill_id]?.level ?? 0) >= 1) {
          autoEquipNewSkillIfSlotEmpty(state, eff.skill_id, reg);
        }
        applyFullHpGrowth(state, oldFullHp, reg);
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
        if (depth >= MAX_EFFECT_BRANCH_DEPTH || eff.branches.length === 0) break;
        const valid = eff.branches.filter((b) => Number.isFinite(b.weight) && b.weight > 0);
        const totalWeight = valid.reduce((s, b) => s + b.weight, 0);
        if (totalWeight <= 0) break;
        const targetWeight = rollFloat(state) * totalWeight;
        let acc = 0;
        let chosen = eff.branches[eff.branches.length - 1];
        for (const b of valid) {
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
