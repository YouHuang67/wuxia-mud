import type {
  CombatStatusKind,
  ContentRegistry,
  EffectExpr,
  ItemDef,
  NodeRestSpot,
} from '@wuxia/content-schema';
import { advanceVirtualTime } from './clock.js';
import { countItemInInventory, readStatValue } from './conditions.js';
import { computeEndingEpitaph, resolveEndingTitleAndSummary } from './ending.js';
import { resolvePlayerItemDef, wcExt } from './forge.js';
import { clampInt } from './formulas.js';
import type { GameEvent } from './protocol-types.js';
import { markFormerDirectMasterInPlace } from './social.js';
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

export function canFitInInventory(state: GameState, itemDef: ItemDef, count: number, reg: ContentRegistry): boolean {
  const safe = Math.max(1, Math.floor(count)), { max_inventory_slots: ms, max_stack_size: mst } = reg.balance.character, free = Math.max(0, ms - state.inventory.length);
  if (itemDef.key_item) return true;
  if (!itemDef.stackable) return free >= safe;
  let room = free * mst;
  for (const e of state.inventory) if (e.itemId === itemDef.id && e.quantity < mst) room += mst - e.quantity;
  return room >= safe;
}

export function computePawnSellPrice(itemPrice: number, reg: ContentRegistry): number {
  return Math.max(1, Math.floor(itemPrice * reg.balance.economy.pawn_sell_rate));
}

export function isItemPawnable(
  state: GameState,
  itemDef: ItemDef,
  reg?: ContentRegistry,
): { ok: boolean; availableQty: number; equippedCount: number; reason?: string } {
  const deny = (reason: string, equippedCount = 0) => ({ ok: false, availableQty: 0, equippedCount, reason });
  if (itemDef.key_item || !itemDef.sellable || itemDef.price <= 0) {
    return deny(wcExt(reg, 104, '不可典当', itemDef.name));
  }
  let equippedCount = 0;
  for (const eqId of Object.values(state.player.equippedGear)) if (eqId === itemDef.id) equippedCount += 1;
  const availableQty = Math.max(0, countItemInInventory(state, itemDef.id) - equippedCount);
  if (equippedCount > 0 && availableQty <= 0) {
    return deny(wcExt(reg, 105, '请卸下', itemDef.name), equippedCount);
  }
  return { ok: true, availableQty, equippedCount };
}

export interface GiveItemResult {
  added: number;
  toOverflow: number;
  keyCollected: boolean;
  deduplicated: boolean;
}

export function hasInventoryItem(state: GameState, itemId: string): boolean {
  return state.inventory.some((e) => e.itemId === itemId && e.quantity > 0);
}

export function isOnlyPoisonStatus(
  status?: CombatStatusKind | 'all_negative',
  statuses?: readonly CombatStatusKind[],
): boolean {
  return status === 'poison' || (statuses?.length === 1 && statuses[0] === 'poison');
}

export function giveItemInPlace(state: GameState, itemId: string, count: number, reg: ContentRegistry): GiveItemResult {
  const safe = Math.max(1, Math.floor(count)), def = resolvePlayerItemDef(state.player, reg, itemId);
  const res = (added: number, toOverflow = 0, keyCollected = false, deduplicated = false): GiveItemResult => ({ added, toOverflow, keyCollected, deduplicated });
  if (!def) return res(0);
  if (def.key_item) {
    if (state.keyCollectibles.some((id) => id === itemId || (def.dedup_key != null && reg.getItem(id)?.dedup_key === def.dedup_key))) return res(0, 0, false, true);
    state.keyCollectibles.push(itemId);
    return res(1, 0, true);
  }
  const { max_inventory_slots: ms, max_stack_size: mst } = reg.balance.character;
  let rem = safe, added = 0;
  if (def.stackable) for (const e of state.inventory) if (e.itemId === itemId && e.quantity < mst && rem > 0) { const put = Math.min(mst - e.quantity, rem); e.quantity += put; added += put; rem -= put; }
  const per = def.stackable ? mst : 1;
  while (rem > 0 && state.inventory.length < ms) { const put = Math.min(per, rem); state.inventory.push({ itemId, quantity: put }); added += put; rem -= put; }
  if (rem > 0) {
    const ov = def.stackable ? state.overflowStash.find((e) => e.itemId === itemId) : undefined;
    if (ov) ov.quantity += rem; else state.overflowStash.push({ itemId, quantity: rem });
  }
  return res(added, rem);
}

export function removeItemInPlace(state: GameState, itemId: string, count: number, reg: ContentRegistry): boolean {
  const safe = Math.max(1, Math.floor(count));
  if (resolvePlayerItemDef(state.player, reg, itemId)?.key_item || countItemInInventory(state, itemId) < safe) return false;
  let rem = safe;
  for (let i = state.inventory.length - 1; i >= 0 && rem > 0; i -= 1) {
    const e = state.inventory[i];
    if (!e || e.itemId !== itemId) continue;
    if (e.quantity <= rem) { rem -= e.quantity; state.inventory.splice(i, 1); } else { e.quantity -= rem; rem = 0; }
  }
  if (!state.inventory.some((e) => e.itemId === itemId)) {
    for (const sl of Object.keys(state.player.equippedGear) as GearSlotKey[]) if (state.player.equippedGear[sl] === itemId) state.player.equippedGear[sl] = null;
    syncPlayerDerivedCaps(state, reg);
  }
  return true;
}

export function equipItemInPlace(state: GameState, itemId: string, reg: ContentRegistry): { ok: boolean; message: string } {
  const def = resolvePlayerItemDef(state.player, reg, itemId);
  if (!def?.equip_slot) return { ok: false, message: wcExt(reg, 318, '无法穿戴') };
  if (!hasInventoryItem(state, itemId)) return { ok: false, message: wcExt(reg, 319, '目标不存在', def.name) };
  const sl = def.equip_slot, eqG = state.player.equippedGear;
  if (eqG[sl] === itemId) { eqG[sl] = null; syncPlayerDerivedCaps(state, reg); return { ok: true, message: wcExt(reg, 320, '已卸{0}', def.name) }; }
  eqG[sl] = itemId;
  let suf = '';
  const eqSk = state.player.equippedSkills;
  if (sl === 'weapon' && def.weapon_type && eqSk.weapon === null) {
    const matched = Object.entries(state.player.skills).flatMap(([id, lv]) => {
      const sk = lv.level >= 1 ? reg.getSkill(id) : undefined;
      return sk && !sk.is_basic && sk.slot_category === 'weapon' && sk.weapon_type === def.weapon_type ? [sk] : [];
    });
    if (matched.length === 1) {
      eqSk.weapon = matched[0]!.id;
      if (eqSk.parry === null && isSkillAllowedInSlot(matched[0]!, 'parry')) eqSk.parry = matched[0]!.id;
      suf = wcExt(reg, 321, '，已装备', matched[0]!.name);
    }
  }
  syncPlayerDerivedCaps(state, reg);
  return { ok: true, message: wcExt(reg, 322, '装备了【{0}】', def.name, suf) };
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

function readStatEffectVal(
  state: GameState,
  eff: Extract<EffectExpr, { type: 'add_stat' | 'set_stat' }>,
  reg: ContentRegistry,
): number {
  return eff.type === 'set_stat'
    ? eff.value_ref !== undefined
      ? readStatValue(state, eff.value_ref, reg)
      : (eff.value ?? 0)
    : Math.trunc(eff.delta);
}

type VitalKey = 'hp' | 'maxhp' | 'fp' | 'maxfp' | 'mp' | 'maxmp' | 'food' | 'water';
type TargetKind = 'hp' | 'fp' | 'mp' | 'food' | 'water';

function resolveVitalSpec(
  k: string,
  isSet: boolean,
  val: number,
  s: Record<VitalKey, number>,
  d: ReturnType<typeof derivePlayerStats>,
  cap: number,
  forSim: boolean,
): [VitalKey, number, number, TargetKind, string] | null {
  const eMax = (cur: number, max: number, full: number, isMp: boolean): number =>
    forSim
      ? isMp || isSet
        ? max
        : Math.max(cur, max)
      : isSet
        ? Math.max(max * 2, max)
        : val > 0
          ? Math.max(cur, max)
          : Math.max(full > 0 ? 10 : 0, max * 2, max);
  if (k === 'hp') return ['hp', 0, s.maxhp, 'hp', '气血'];
  if (k === 'maxhp') return ['maxhp', 1, d.fullHp, 'hp', '内伤平复'];
  if (k === 'fp') return ['fp', 0, eMax(s.fp, s.maxfp, d.fullFp, false), 'fp', '内力'];
  if (k === 'mp') return ['mp', 0, eMax(s.mp, s.maxmp, d.fullMp, true), 'mp', '法力'];
  if (k === 'food') return ['food', 0, d.maxFood, 'food', '饱食'];
  if (k === 'water') return ['water', 0, d.maxWater, 'water', '饮水'];
  if (!isSet && (k === 'maxfp' || k === 'maxmp')) return [k, 0, cap, k === 'maxfp' ? 'fp' : 'mp', ''];
  return null;
}

/**
 * AUD-14: Sequentially simulates stat/recovery effects on a lightweight resource snapshot
 * so consumables are NEVER wasted when all target attributes are already full.
 * Also allows antidotes (`clear_combat_status`) whenever the player has a matching combat status!
 */
export function checkItemUseEffectiveness(state: GameState, item: ItemDef, reg: ContentRegistry): ItemUseEffectivenessResult {
  const effects = item.use_effects;
  if (!effects?.length) return { effective: true };
  const p = state.player, d = derivePlayerStats(p, reg), cap = reg.balance.character.max_energy_cap;
  const sim: Record<VitalKey, number> = { hp: p.hp, maxhp: p.maxhp, fp: p.fp, maxfp: p.maxfp, mp: p.mp, maxmp: p.maxmp, food: p.food, water: p.water };
  let hasRec = false, hasClr = false, hitClr = false, gain = 0;
  const kinds = new Set<TargetKind>();
  const apply = (k: VitalKey, tv: number, mn: number, mx: number, kind: TargetKind, incOnly = false) => {
    hasRec = true;
    kinds.add(kind);
    if (incOnly && tv <= sim[k]) return;
    const nxt = clampInt(tv, mn, mx);
    gain += Math.max(0, nxt - sim[k]);
    sim[k] = nxt;
  };
  for (const eff of effects) {
    if (eff.type === 'narrative') continue;
    if (eff.type === 'clear_combat_status') {
      hasClr = true;
      if ((state.activeCombat?.activeStatuses ?? []).some((st) => st.side === 'player' && st.remainingRounds > 0 && matchesClearStatusTarget(st.kind, st.delta, eff.status, eff.statuses))) hitClr = true;
    } else if (eff.type === 'heal_pct') {
      const a = Math.max(1, Math.floor(d.fullHp * eff.pct_of_full_hp));
      if (eff.target === 'maxhp') apply('maxhp', sim.maxhp + a, 1, d.fullHp, 'hp');
      else apply('hp', sim.hp + a, 0, sim.maxhp, 'hp');
    } else if (eff.type === 'add_stat' || eff.type === 'set_stat') {
      const isSet = eff.type === 'set_stat', val = readStatEffectVal(state, eff, reg);
      if (isSet) hasRec = true;
      else if (val <= 0) return { effective: true };
      const spec = resolveVitalSpec(eff.key, isSet, val, sim, d, cap, true);
      if (!spec) { if (!isSet) return { effective: true }; }
      else apply(spec[0], isSet ? val : sim[spec[0]] + val, spec[1], spec[2], spec[3], isSet);
    } else return { effective: true };
  }
  if (hitClr || (!hasRec && !hasClr) || gain > 0) return { effective: true };
  const noUse = (s: string, verb = '使用'): ItemUseEffectivenessResult => ({ effective: false, reason: `${s}，无需${verb}【${item.name}】。` });
  if (hasClr && !hasRec) return noUse(wcExt(reg, 323, '状态已满'));
  if (kinds.size === 1) {
    if (kinds.has('food')) return noUse('当前饱食已满', '再食用');
    if (kinds.has('water')) return noUse('当前饮水已满', '再饮用');
    if (kinds.has('fp')) return !p.maxfp ? { effective: false, reason: wcExt(reg, 106, '内力上限为 0') } : noUse(wcExt(reg, 324, '状态已满', p.fp, p.maxfp));
  }
  return noUse(kinds.has('hp') ? wcExt(reg, 325, '状态已满') : '当前状态已满');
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

  const text = spot === 'inn' ? wcExt(reg, 38, '客栈歇妥') : wcExt(reg, 107, '床榻已复原');
  if (!silentLog) {
    pushRecentLog(state, text);
  }
  outEvents.push({
    type: 'STAT_CHANGED',
    summary: spot === 'inn' ? wcExt(reg, 326, '客栈歇妥') : wcExt(reg, 327, '床榻歇妥'),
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
    return wcExt(reg, inCombat ? 328 : 329, '暂不可用', item.name);
  }
  const c = state.activeCombat;
  if (inCombat && c && state.config.combatFreeActionMode === 'balanced' && c.usedItemThisRound) {
    return wcExt(reg, 108, '暂不可用');
  }
  if (!hasInventoryItem(state, itemId)) {
    return wcExt(reg, 330, '行囊无此物', item.name);
  }
  const effCheck = checkItemUseEffectiveness(state, item, reg);
  if (!effCheck.effective) {
    return effCheck.reason ?? wcExt(reg, 331, '状态已满', item.name);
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
  const narrations: string[] = [], recoveryNotes: string[] = [], p = state.player;
  let pendingCombat: { npcId: string; mode: 'spar' | 'duel' } | undefined, teleportedTo: string | undefined;
  const statEv = (summary: string) => outEvents.push({ type: 'STAT_CHANGED', summary });
  if (!effects?.length) return { narrations, recoveryNotes };

  for (const eff of effects) {
    switch (eff.type) {
      case 'narrative':
        narrations.push(eff.text);
        pushRecentLog(state, eff.text);
        break;
      case 'add_stat':
      case 'set_stat': {
        const isSet = eff.type === 'set_stat', d = derivePlayerStats(p, reg), val = readStatEffectVal(state, eff, reg), k = eff.key;
        const spec = resolveVitalSpec(k, isSet, val, p, d, reg.balance.character.max_energy_cap, false);
        let actual = val;
        if (spec) {
          const [prop, mn, mx, , note] = spec, before = p[prop];
          p[prop] = clampInt(isSet ? val : before + val, mn, mx);
          actual = p[prop] - before;
          if (!isSet && actual > 0 && note) recoveryNotes.push(`${note} +${actual}`);
          if (prop === 'maxhp') p.hp = Math.min(p.hp, p.maxhp);
          if (prop === 'maxfp') applyFullHpGrowth(state, d.fullHp, reg);
        } else if (!isSet) {
          if (k === 'exp') p.exp = Math.max(0, p.exp + val);
          else if (k === 'pot') p.potential = Math.max(0, p.potential + val);
          else if (k === 'gold') p.gold = Math.max(0, p.gold + val);
          else if (k === 'morals') p.morals = clampInt(p.morals + val, 0, 255);
          else if (k === 'luck') p.baseLuc = clampInt(p.baseLuc + val, 0, reg.balance.character.luck_cap);
        }
        syncPlayerDerivedCaps(state, reg);
        statEv(isSet ? `${k} = ${val}` : `${k} ${actual >= 0 ? '+' : ''}${actual}`);
        break;
      }
      case 'heal_pct': {
        const d = derivePlayerStats(p, reg), isMax = eff.target === 'maxhp', k = isMax ? 'maxhp' : 'hp', before = p[k];
        p[k] = Math.min(isMax ? d.fullHp : p.maxhp, before + Math.max(1, Math.floor(d.fullHp * eff.pct_of_full_hp)));
        const actual = p[k] - before;
        if (actual > 0) recoveryNotes.push(`${isMax ? '内伤平复' : '气血'} +${actual}`);
        statEv(`${eff.target} +${actual}`);
        break;
      }
      case 'give_item': {
        const cnt = eff.count ?? 1, res = giveItemInPlace(state, eff.item_id, cnt, reg), name = reg.getItem(eff.item_id)?.name ?? eff.item_id, tot = res.added + res.toOverflow;
        if (res.keyCollected) {
          narrations.push(wcExt(reg, 332, '获信物{0}', name));
          outEvents.push({ type: 'ITEM_CHANGED', itemId: eff.item_id, delta: 1 });
        } else if (tot > 0) {
          narrations.push(res.toOverflow > 0 ? wcExt(reg, 109, '已存入临时存放', name, cnt, res.toOverflow) : `获得【${name}】×${res.added}。`);
          outEvents.push({ type: 'ITEM_CHANGED', itemId: eff.item_id, delta: tot, toOverflow: res.toOverflow > 0 });
        }
        break;
      }
      case 'remove_item': {
        const cnt = eff.count ?? 1;
        if (removeItemInPlace(state, eff.item_id, cnt, reg)) outEvents.push({ type: 'ITEM_CHANGED', itemId: eff.item_id, delta: -cnt });
        break;
      }
      case 'set_flag': state.flags[eff.key] = eff.value; break;
      case 'add_var': state.vars[eff.key] = (typeof state.vars[eff.key] === 'number' ? (state.vars[eff.key] as number) : 0) + eff.delta; break;
      case 'set_var': state.vars[eff.key] = eff.value; break;
      case 'learn_skill': {
        const sk = reg.getSkill(eff.skill_id);
        if (!sk) break;
        const oldFull = derivePlayerStats(p, reg).fullHp, tLv = Math.max(1, eff.level ?? 1), ex = p.skills[eff.skill_id], isNew = !ex || !ex.level;
        if (!ex) {
          if (Object.keys(p.skills).length < reg.balance.character.max_learned_skills) {
            p.skills[eff.skill_id] = { level: tLv, progress: 0 };
            narrations.push(wcExt(reg, 333, '习得{0}', sk.name, tLv));
          }
        } else if (ex.level < tLv) {
          ex.level = tLv;
          narrations.push(wcExt(reg, 334, '{0}升级', sk.name, tLv));
        }
        if (isNew && (p.skills[eff.skill_id]?.level ?? 0) >= 1) autoEquipNewSkillIfSlotEmpty(state, eff.skill_id, reg);
        applyFullHpGrowth(state, oldFull, reg);
        syncPlayerDerivedCaps(state, reg);
        break;
      }
      case 'add_rumor':
        if (!state.rumors.some((r) => r.id === eff.rumor_id)) {
          state.rumors.push({ id: eff.rumor_id, text: eff.text, status: 'active' });
          narrations.push(`〔江湖传闻〕${eff.text}`);
        }
        break;
      case 'resolve_rumor': {
        const r = state.rumors.find((x) => x.id === eff.rumor_id);
        if (r) r.status = 'resolved';
        break;
      }
      case 'random_branch': {
        if (depth >= MAX_EFFECT_BRANCH_DEPTH || !eff.branches.length) break;
        const valid = eff.branches.filter((b) => Number.isFinite(b.weight) && b.weight > 0);
        const tot = valid.reduce((s, b) => s + b.weight, 0);
        if (tot <= 0) break;
        const tgt = rollFloat(state) * tot;
        let acc = 0;
        const chosen = valid.find((b) => tgt < (acc += b.weight)) ?? eff.branches[eff.branches.length - 1];
        if (chosen) {
          const sub = applyEffectsInPlace(state, chosen.effects, reg, outEvents, depth + 1);
          narrations.push(...sub.narrations);
          recoveryNotes.push(...sub.recoveryNotes);
          if (sub.pendingCombat) pendingCombat = sub.pendingCombat;
          if (sub.teleportedTo) teleportedTo = sub.teleportedTo;
        }
        break;
      }
      case 'mark_cooldown':
        (state.cooldowns ??= {})[eff.key] = state.virtualTimeSec + Math.max(1, Math.round(eff.duration_sec * reg.balance.pace_presets[state.config.paceMode].cooldown_scale));
        break;
      case 'advance_time':
        advanceVirtualTime(state, eff.duration_sec, { consumeSurvival: false, advanceAge: false }, reg);
        break;
      case 'start_combat': pendingCombat = { npcId: eff.npc_id, mode: eff.mode }; break;
      case 'teleport':
        if (reg.getNode(eff.target_node_id)) {
          state.currentNodeId = eff.target_node_id;
          state.previousNodeId = null;
          markNodeVisited(state, eff.target_node_id);
          teleportedTo = eff.target_node_id;
        }
        break;
      case 'rest_inn':
        narrations.push(...executeRestAtSpotInPlace(state, 'inn', reg, outEvents, eff.duration_sec).narrations);
        break;
      case 'join_sect': {
        const prevT = p.teacherId;
        p.sectId = eff.sect_id;
        if (eff.teacher_id !== undefined) {
          p.teacherId = eff.teacher_id;
          if (prevT && eff.teacher_id !== prevT && state.flags['flag_grad_cur']) markFormerDirectMasterInPlace(state, prevT, reg);
          if (eff.teacher_id && eff.teacher_id !== prevT) delete state.flags['flag_grad_cur'];
        }
        const sn = eff.sect_id === reg.naming.unaffiliated_sect_id ? reg.naming.unaffiliated_title : (reg.getSectMeta(eff.sect_id)?.name ?? eff.sect_id);
        const tn = eff.teacher_id ? (reg.getNpc(eff.teacher_id)?.name ?? eff.teacher_id) : null;
        const msg = tn ? wcExt(reg, 335, '拜入【{0}】', sn, tn) : wcExt(reg, 336, '拜入【{0}】', sn);
        narrations.push(msg);
        pushRecentLog(state, msg);
        statEv(tn ? `join_sect:${sn}:${tn}` : `join_sect:${sn}`);
        break;
      }
      case 'clear_combat_status': {
        const c = state.activeCombat;
        if (c?.activeStatuses?.length) {
          const n0 = c.activeStatuses.length;
          c.activeStatuses = c.activeStatuses.filter((st) => st.side !== 'player' || !matchesClearStatusTarget(st.kind, st.delta, eff.status, eff.statuses));
          if (c.activeStatuses.length < n0) {
            const lb = isOnlyPoisonStatus(eff.status, eff.statuses) ? '解除中毒' : '清除负面状态';
            recoveryNotes.push(lb);
            statEv(lb);
          }
        }
        break;
      }
      case 'trigger_ending': {
        const ends = (state.completedEndings ??= []), isFirstClear = !ends.includes(eff.ending_id);
        if (isFirstClear) ends.push(eff.ending_id);
        const { epitaphTitle, epitaphDesc } = computeEndingEpitaph(state, reg);
        const { title, summary } = resolveEndingTitleAndSummary(eff.ending_id, { ...(eff.title !== undefined ? { title: eff.title } : {}), ...(eff.summary !== undefined ? { summary: eff.summary } : {}) });
        narrations.push(wcExt(reg, 337, '终局【{0}】', title, summary, epitaphTitle, epitaphDesc));
        pushRecentLog(state, wcExt(reg, 338, '终局【{0}】', title, epitaphTitle));
        outEvents.push({ type: 'ENDING_TRIGGERED', endingId: eff.ending_id, title, summary, epitaphTitle, epitaphDesc, isFirstClear });
        break;
      }
    }
  }
  return { narrations, recoveryNotes, pendingCombat, teleportedTo };
}
