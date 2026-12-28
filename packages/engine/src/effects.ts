import type { ContentRegistry, EffectExpr, MaxStatRefKey } from '@wuxia/content-schema';
import { advanceVirtualTime } from './clock.js';
import { clampInt } from './formulas.js';
import type { GameEvent } from './protocol-types.js';
import type { GameState, GearSlotKey } from './state-types.js';
import { markNodeVisited, pushRecentLog } from './state-utils.js';
import { derivePlayerStats, syncPlayerDerivedCaps } from './stats.js';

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
  const itemDef = reg.getItem(itemId);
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
  const itemDef = reg.getItem(itemId);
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
  const itemDef = reg.getItem(itemId);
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
  syncPlayerDerivedCaps(state, reg);
  return { ok: true, message: `你装备了【${itemDef.name}】。` };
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
  pendingCombat?: { npcId: string; mode: 'spar' | 'duel' };
  teleportedTo?: string;
}

export function applyEffectsInPlace(
  state: GameState,
  effects: readonly EffectExpr[] | undefined,
  reg: ContentRegistry,
  outEvents: GameEvent[],
): ApplyEffectsOutcome {
  const narrations: string[] = [];
  let pendingCombat: { npcId: string; mode: 'spar' | 'duel' } | undefined;
  let teleportedTo: string | undefined;

  if (!effects || effects.length === 0) {
    return { narrations };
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
        switch (eff.key) {
          case 'hp':
            p.hp = clampInt(p.hp + delta, 0, p.maxhp);
            break;
          case 'maxhp':
            p.maxhp = clampInt(p.maxhp + delta, 1, d.fullHp);
            p.hp = Math.min(p.hp, p.maxhp);
            break;
          case 'fp':
            p.fp = clampInt(p.fp + delta, 0, Math.max(p.maxfp * 2, p.maxfp));
            break;
          case 'maxfp': {
            const oldFullHp = d.fullHp;
            p.maxfp = clampInt(p.maxfp + delta, 0, reg.balance.character.max_energy_cap);
            const newFullHp = derivePlayerStats(p, reg).fullHp;
            const hpGrowth = Math.max(0, newFullHp - oldFullHp);
            if (hpGrowth > 0) {
              p.fullHp = newFullHp;
              p.maxhp = Math.min(newFullHp, p.maxhp + hpGrowth);
              p.hp = Math.min(p.maxhp, p.hp + hpGrowth);
            }
            break;
          }
          case 'mp':
            p.mp = clampInt(p.mp + delta, 0, Math.max(p.maxmp * 2, p.maxmp));
            break;
          case 'maxmp':
            p.maxmp = clampInt(p.maxmp + delta, 0, reg.balance.character.max_energy_cap);
            break;
          case 'food':
            p.food = clampInt(p.food + delta, 0, d.maxFood);
            break;
          case 'water':
            p.water = clampInt(p.water + delta, 0, d.maxWater);
            break;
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
        outEvents.push({ type: 'STAT_CHANGED', summary: `${eff.key} ${delta >= 0 ? '+' : ''}${delta}` });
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
        if (eff.target === 'maxhp') {
          state.player.maxhp = Math.min(d.fullHp, state.player.maxhp + amount);
        } else {
          state.player.hp = Math.min(state.player.maxhp, state.player.hp + amount);
        }
        outEvents.push({ type: 'STAT_CHANGED', summary: `${eff.target} +${amount}` });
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
            narrations.push(`获得【${itemName}】×${cnt}（行囊已满，其中 ${res.toOverflow} 件转入暂存箱）。`);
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
        if (!existing) {
          if (Object.keys(state.player.skills).length < reg.balance.character.max_learned_skills) {
            state.player.skills[eff.skill_id] = { level: targetLv, progress: 0 };
            narrations.push(`你习得了【${skillDef.name}】（第 ${targetLv} 级）。`);
          }
        } else if (existing.level < targetLv) {
          existing.level = targetLv;
          narrations.push(`你的【${skillDef.name}】精进至第 ${targetLv} 级。`);
        }
        syncPlayerDerivedCaps(state, reg);
        break;
      }
      case 'add_rumor': {
        if (!state.rumors.some((r) => r.id === eff.rumor_id)) {
          state.rumors.push({ id: eff.rumor_id, text: eff.text });
          narrations.push(`〔江湖传闻〕${eff.text}`);
        }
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
        advanceVirtualTime(
          state,
          eff.duration_sec,
          { consumeSurvival: false, advanceAge: true },
          reg,
        );
        const d = derivePlayerStats(state.player, reg);
        state.player.hp = state.player.maxhp;
        state.player.fp = Math.max(state.player.fp, state.player.maxfp);
        state.player.mp = Math.max(state.player.mp, state.player.maxmp);
        state.player.food = d.maxFood;
        state.player.water = d.maxWater;
        narrations.push('你在客栈歇息片刻，精神大振，气血与食水均已恢复。');
        outEvents.push({ type: 'STAT_CHANGED', summary: '客栈休整完毕' });
        break;
      }
    }
  }

  return { narrations, pendingCombat, teleportedTo };
}
