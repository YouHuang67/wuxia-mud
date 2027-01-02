import type { ContentRegistry, NodeDef, NpcDef, WeaponType } from '@wuxia/content-schema';
import { bfsReachableNodes, evaluateCondition, findLivingStaticRoomNpc } from './conditions.js';
import { resolvePlayerItemDef, wcExt } from './forge.js';
import { clampInt, computeCompositeRealmScore } from './formulas.js';
import type { GameEvent, TextBlock } from './protocol-types.js';
import type { ActiveBountyState, GameState } from './state-types.js';
import { okNotice, rejectOutcome, rollFloat, rollInt, rollPick } from './state-utils.js';
import {
  computeBestLearnedCombatEffLevels,
  derivePlayerStats,
  getLearnedSkillEffLv,
  syncPlayerDerivedCaps,
} from './stats.js';

export const BOUNTY_GOLD_CAP = 25_000;
export const BOUNTY_ENEMY_ID_PREFIX = 'bounty_target_';
export const BOUNTY_COMPLETED_VAR_KEY = 'bounties_completed';
export const BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY = 'bounties_righteous';
export const BOUNTY_EVIL_COMPLETED_VAR_KEY = 'bounties_evil';
export const BOUNTY_STREAK_VAR_KEY = 'bounty_streak';

const BOUNTY_LAST_ARCH_VAR_KEY = 'bounty_last_arch';
const BOUNTY_LAST_NODE_VAR_KEY = 'bounty_last_node';
const STREAK_MULTIPLIERS = [1.0, 1.1, 1.2, 1.3, 1.5] as const;

export function resolveBountyTier(scaledEffLv: number): 1 | 2 | 3 | 4 {
  return scaledEffLv < 45 ? 1 : scaledEffLv < 105 ? 2 : scaledEffLv < 180 ? 3 : 4;
}

export interface BountyActionOutcome {
  accepted: boolean;
  rejectReason?: string;
  events: GameEvent[];
  textBlocks: TextBlock[];
}

export function buildBountyTargetNpc(b: ActiveBountyState, reg: ContentRegistry): NpcDef {
  const bU = reg.getBasicSkillForSlot('unarmed'), bD = reg.getBasicSkillForSlot('dodge'), bP = reg.getBasicSkillForSlot('parry');
  const lv = clampInt(b.scaledEffLv, 1, 382), tier = resolveBountyTier(lv);
  const spLv = clampInt(Math.ceil((lv * 2) / 3), 1, 255), bsLv = clampInt((lv - spLv) * 2, 1, 255), fbLv = clampInt(lv * 2, 1, 255);
  const skill_levels: Record<string, number> = {}, equipped_skills: NpcDef['combat_stats']['equipped_skills'] = {};
  const setS = (slot: 'unarmed' | 'weapon' | 'dodge' | 'parry' | 'force', basic: { id: string } | undefined, sp: { id: string } | undefined) => {
    if (!basic) return;
    if (sp && lv >= 2) { skill_levels[basic.id] = bsLv; skill_levels[sp.id] = spLv; equipped_skills[slot] = sp.id; }
    else { skill_levels[basic.id] = fbLv; equipped_skills[slot] = basic.id; }
  };
  const pool = reg.bundle.bounty_pool, arch = b.archId && pool ? pool.archetypes.find((a) => a.id === b.archId) : undefined;
  let eqW: string | null = null, atk = b.scaledAtk;
  if (arch && pool) {
    const uSp = reg.getSkill(arch.unarmed_skill);
    setS('unarmed', bU, uSp);
    if (arch.weapon_type !== null) {
      const wSp = reg.getSkill(arch.atk_skill);
      setS('weapon', reg.getBasicSkillForSlot('weapon', arch.weapon_type), wSp);
      eqW = pool.weapons[arch.weapon_type][tier - 1] ?? null;
      atk = Math.max(b.scaledAtk, (eqW ? (reg.getItem(eqW)?.equip_stats?.atk ?? 0) : 0) + 6);
      setS('parry', bP, wSp ?? uSp);
    } else setS('parry', bP, uSp);
    setS('dodge', bD, reg.getSkill(arch.dodge_skill));
    setS('force', reg.getBasicSkillForSlot('force'), reg.getSkill(arch.force_skill));
  } else {
    const pick = (cat: 'unarmed' | 'dodge', bid?: string) =>
      reg.skills.filter((s) => !s.is_basic && s.slot_category === cat && (!s.required_basic || s.required_basic === bid))
        .sort((x, y) => x.actives.length - y.actives.length || x.id.localeCompare(y.id))[0];
    const sU = pick('unarmed', bU?.id);
    setS('unarmed', bU, sU);
    setS('dodge', bD, pick('dodge', bD?.id));
    setS('parry', bP, sU);
  }
  const fp = Math.floor(b.scaledEffLv * 8);
  return {
    id: b.enemyId, name: b.targetName, title: b.targetTitle, gender: arch?.gender ?? 'male', role_tag: 'hostile',
    alignment: b.track === 'righteous' ? 'evil' : 'righteous', kill_morals_delta: 0,
    look_desc: wcExt(reg, 6, '{0}【{1}】', b.track === 'righteous' ? '通缉要犯' : '暗榜目标', b.targetName, b.targetTitle),
    killable: false, can_spar: false, is_boss: false, ai_profile: tier >= 2 ? 'master' : 'basic', teachable_skills: [], drops: [],
    combat_stats: {
      str: b.scaledStr, agi: b.scaledAgi, int: b.scaledInt, bon: b.scaledBon,
      hp: b.scaledHp, maxhp: b.scaledHp, full_hp: b.scaledHp, fp, maxfp: fp,
      fp_plus: clampInt(Math.floor(b.scaledEffLv / 6), 0, 50), exp: b.scaledExp, atk,
      pdef: clampInt(b.scaledPdef, 2, 115), hit: clampInt(Math.floor(b.scaledEffLv / 10), 0, 50), eva: clampInt(Math.floor(b.scaledEffLv / 12), 0, 50),
      equipped_weapon_id: eqW, skill_levels, equipped_skills, gold_drop: 0, exp_reward: 0, pot_reward: 0,
    },
  };
}

/**
 * Resolves either a static NPC from ContentRegistry or the player's active dynamic bounty target.
 */
export function resolveCombatNpc(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
): NpcDef | undefined {
  const staticNpc = reg.getNpc(npcId);
  if (staticNpc) return staticNpc;
  if (state.activeBounty && state.activeBounty.enemyId === npcId) {
    return buildBountyTargetNpc(state.activeBounty, reg);
  }
  return undefined;
}

export function getBountyEligibility(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
): { canAccept: boolean; canClaim: boolean; disabledReason?: string } {
  const deny = (disabledReason: string) => ({ canAccept: false, canClaim: false, disabledReason });
  const track = npc.bounty_board;
  if (!track) return deny('此人不发悬赏');
  const active = state.activeBounty;
  if (active) {
    if (active.issuerNpcId === npc.id && active.status === 'completed') {
      return { canAccept: false, canClaim: true };
    }
    return deny(
      active.status === 'completed'
        ? wcExt(reg, 342, '悬赏待领')
        : wcExt(reg, 343, '已有悬赏', active.targetName),
    );
  }

  const threshold = reg.balance.character.righteous_morals_threshold;
  if (track === 'righteous' && state.player.morals < threshold) {
    return deny(wcExt(reg, 7, '条件不足', threshold, state.player.morals));
  }
  if (track === 'evil' && state.player.morals >= threshold) {
    return deny(wcExt(reg, 8, '条件不足', threshold, state.player.morals));
  }

  return { canAccept: true, canClaim: false };
}

export function acceptBountyInPlace(state: GameState, npcId: string, reg: ContentRegistry): BountyActionOutcome {
  if (state.activeCombat) return rejectOutcome(wcExt(reg, 344, '战斗中不可用'));
  const npc = findLivingStaticRoomNpc(state, npcId, reg), cur = reg.getNode(state.currentNodeId);
  if (!cur || !npc) return rejectOutcome(wcExt(reg, 345, '目标不存在'));
  if (!npc.bounty_board) return rejectOutcome(wcExt(reg, 346, '不发悬赏', npc.name));
  const elig = getBountyEligibility(state, npc, reg);
  if (!elig.canAccept) return rejectOutcome(elig.disabledReason ?? wcExt(reg, 347, '无法接赏'));

  const p = state.player, track = npc.bounty_board, d = derivePlayerStats(p, reg);
  const reach = new Set([cur.id, ...bfsReachableNodes(state, cur.id, reg).map((e) => e.node.id)]);
  const vis = new Set(state.visitedNodeIds), near = new Set<string>();
  for (const n of reg.nodes) {
    if (!n.fly_anchor || !vis.has(n.id)) continue;
    near.add(n.id);
    for (const ex of n.exits) {
      if ((!ex.visibility_condition || evaluateCondition(state, ex.visibility_condition, reg)) && (!ex.enable_condition || evaluateCondition(state, ex.enable_condition, reg))) near.add(ex.target);
    }
  }
  const hasBoss = (n: NodeDef) => n.npcs.some((id) => { const x = reg.getNpc(id); return x?.is_boss === true || x?.ai_profile === 'boss'; });
  const other = reg.nodes.filter((n) => reach.has(n.id) && n.id !== cur.id), danger = other.filter((n) => n.safe_zone !== true);
  const outdoor = danger.filter((n) => n.outdoor === true && !hasBoss(n)), visOut = outdoor.filter((n) => vis.has(n.id));
  const basePool = [visOut.filter((n) => near.has(n.id)), visOut, outdoor, danger.filter((n) => vis.has(n.id)), danger, other, [cur]].find((a) => a.length > 0)!;
  const lastN = typeof state.vars[BOUNTY_LAST_NODE_VAR_KEY] === 'string' ? state.vars[BOUNTY_LAST_NODE_VAR_KEY] : null;
  const targetNode = rollPick(state, lastN && basePool.length > 1 ? basePool.filter((n) => n.id !== lastN) : basePool) ?? cur;

  const scale = 0.7 + rollFloat(state) * 0.55;
  const scaledExp = Math.max(70, Math.floor(Math.max(100, p.exp) * scale));
  const [bA, bD, bP] = computeBestLearnedCombatEffLevels(p, d, reg);
  const tierLv = Math.max(10, Math.cbrt(10 * Math.max(100, scaledExp)), computeCompositeRealmScore(bA, bD, bP) * Math.cbrt(scale));
  const scaledEffLv = clampInt(Math.floor(Math.max(12, Math.floor((d.attackSlot.effectiveLevel + d.slots.dodge.effectiveLevel + d.slots.parry.effectiveLevel) / 3), Math.floor((bA + bD + bP) / 3), Math.floor(tierLv * 0.9)) * scale), 8, 382);
  const scaledHp = Math.max(60, Math.floor(Math.max(100, d.fullHp) * (0.72 + (scale - 0.7) * 0.75)));

  const tier = resolveBountyTier(scaledEffLv);
  const archPool = reg.bundle.bounty_pool?.archetypes.filter((a) => a.track === track && a.min_tier <= tier) ?? [];
  const lastA = typeof state.vars[BOUNTY_LAST_ARCH_VAR_KEY] === 'string' ? state.vars[BOUNTY_LAST_ARCH_VAR_KEY] : null;
  const archCands = lastA && archPool.length > 1 ? archPool.filter((a) => a.id !== lastA) : archPool;
  const picked = archCands.length ? rollPick(state, archCands) : undefined;
  const targetName = picked?.name ?? (track === 'righteous' ? '悍匪' : '游侠');
  const targetTitle = picked?.title ?? (track === 'righteous' ? '通缉要犯' : '暗榜目标');

  let bestU = 0;
  const bestW: Partial<Record<WeaponType, number>> = {};
  for (const [sid, l] of Object.entries(p.skills)) {
    if (l.level <= 0) continue;
    const sk = reg.getSkill(sid);
    if (!sk) continue;
    const eff = getLearnedSkillEffLv(p.skills, sk, l.level);
    if (sk.slot_category === 'unarmed') bestU = Math.max(bestU, eff);
    else if (sk.slot_category === 'weapon' && sk.weapon_type) bestW[sk.weapon_type] = Math.max(bestW[sk.weapon_type] ?? -1, eff);
  }
  const bs: [Record<string, number>, Record<string, number>] = [{}, {}];
  for (const e of state.inventory) {
    const def = resolvePlayerItemDef(p, reg, e.itemId), sl = def?.equip_slot, es = def?.equip_stats;
    if (!sl || !es || (sl === 'weapon' && ((def.weapon_type ? bestW[def.weapon_type] : undefined) ?? -1) < bestU)) continue;
    bs[0][sl] = Math.max(bs[0][sl] ?? 0, es.atk ?? 0);
    bs[1][sl] = Math.max(bs[1][sl] ?? 0, es.pdef ?? 0);
  }
  const sumO = (o: Record<string, number>) => Object.values(o).reduce((a, v) => a + v, 0);
  const scaledAtk = clampInt(Math.floor(Math.max(8, d.atk, sumO(bs[0]), Math.floor(tierLv * 0.4)) * scale), 6, 160);
  const scaledPdef = clampInt(Math.floor(Math.max(4, d.pdef, sumO(bs[1]), Math.floor(tierLv * 0.35)) * scale * 0.85), 2, 115);
  const scA = (v: number) => clampInt(Math.floor(Math.max(12, v) * Math.min(1.15, scale)), 10, 180);

  let rawG = Math.floor((60 + Math.sqrt(Math.max(1, scaledExp)) * 18) * scale);
  if ((track === 'righteous' && p.morals >= 160) || (track === 'evil' && p.morals <= 96)) rawG = Math.floor(rawG * 1.15);
  const streak = clampInt(Number(state.vars[BOUNTY_STREAK_VAR_KEY] ?? 0), 0, 4);
  const rewardGold = clampInt(Math.floor(rawG * (STREAK_MULTIPLIERS[streak] ?? 1)), 40, BOUNTY_GOLD_CAP);
  const t2 = tierLv * tierLv, t3 = t2 * tierLv;
  const rewardExp = Math.max(180, Math.floor((140 + 0.85 * t2 + 0.0055 * t3) * scale));
  const rewardPot = Math.max(120, Math.round(Math.floor((110 + 18 * tierLv + 0.7 * t2 + 0.0038 * t3) * scale) * (1 + d.mastery.activePotPct / 100)));
  const idSuf = `${state.eventSeq + 1}_${rollInt(state, 100_000)}`;
  state.vars[BOUNTY_LAST_NODE_VAR_KEY] = targetNode.id;
  if (picked) state.vars[BOUNTY_LAST_ARCH_VAR_KEY] = picked.id;
  state.activeBounty = {
    id: `bty_${idSuf}`, track, issuerNpcId: npc.id, targetNodeId: targetNode.id, targetNodeName: targetNode.name,
    targetName, targetTitle, enemyId: `${BOUNTY_ENEMY_ID_PREFIX}${idSuf}`, scaledExp, scaledHp, scaledAtk, scaledPdef,
    scaledStr: scA(d.str), scaledAgi: scA(d.agi), scaledInt: scA(d.int), scaledBon: scA(d.bon), scaledEffLv,
    rewardGold, rewardExp, rewardPot, moralsDelta: track === 'righteous' ? 2 : -2, status: 'active',
    ...(picked ? { archId: picked.id } : {}), streakRank: streak + 1,
  };
  return okNotice(state, wcExt(reg, 9, '{1}', npc.name, track === 'righteous' ? '正道悬赏' : '邪道暗榜', streak + 1, targetNode.name, targetTitle, targetName, rewardGold, rewardExp, rewardPot));
}

export function abandonBountyInPlace(state: GameState, reg?: ContentRegistry): BountyActionOutcome {
  if (state.activeCombat) return rejectOutcome(wcExt(reg, 348, '战斗中不可用'));
  if (!state.activeBounty) return rejectOutcome(wcExt(reg, 349, '未接悬赏'));
  const name = state.activeBounty.targetName;
  const prevStreak = clampInt(Number(state.vars[BOUNTY_STREAK_VAR_KEY] ?? 0), 0, 4);
  state.vars[BOUNTY_STREAK_VAR_KEY] = 0;
  state.activeBounty = null;
  return okNotice(state, wcExt(reg, prevStreak > 0 ? 11 : 10, '已放弃', name), undefined, 'plain');
}

export function claimBountyInPlace(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
): BountyActionOutcome {
  if (state.activeCombat) return rejectOutcome(wcExt(reg, 350, '战斗中不可用'));
  const active = state.activeBounty;
  if (!active) return rejectOutcome(wcExt(reg, 351, '无赏可领'));
  const npc = findLivingStaticRoomNpc(state, npcId, reg);
  if (!npc) return rejectOutcome(wcExt(reg, 352, '目标不存在'));
  if (active.issuerNpcId !== npc.id) {
    const issuerName = reg.getNpc(active.issuerNpcId)?.name ?? active.issuerNpcId;
    return rejectOutcome(wcExt(reg, 353, '回发榜领赏', issuerName));
  }
  if (active.status !== 'completed') {
    return rejectOutcome(wcExt(reg, 12, '条件不足', active.targetName, active.targetNodeName));
  }

  const p = state.player;
  const goldGain = clampInt(active.rewardGold, 0, BOUNTY_GOLD_CAP);
  p.gold += goldGain;
  p.exp += active.rewardExp;
  p.potential += active.rewardPot;
  p.morals = clampInt(p.morals + active.moralsDelta, 0, 255);

  const incVar = (k: string): void => {
    const cur = state.vars[k];
    state.vars[k] = (typeof cur === 'number' ? cur : 0) + 1;
  };
  incVar(BOUNTY_COMPLETED_VAR_KEY);
  incVar(active.track === 'righteous' ? BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY : BOUNTY_EVIL_COMPLETED_VAR_KEY);
  const curStreak = clampInt(Number(state.vars[BOUNTY_STREAK_VAR_KEY] ?? 0), 0, 4);
  state.vars[BOUNTY_STREAK_VAR_KEY] = (curStreak + 1) % 5;
  state.activeBounty = null;
  syncPlayerDerivedCaps(state, reg);

  const moralsStr = `道德 ${active.moralsDelta >= 0 ? '+' : ''}${active.moralsDelta}`;
  return okNotice(
    state,
    wcExt(reg, 13, '悬赏已完成', npc.name, active.targetName, goldGain, active.rewardExp, active.rewardPot, moralsStr),
    [{ type: 'STAT_CHANGED', summary: `bounty claimed: gold +${goldGain}, exp +${active.rewardExp}, pot +${active.rewardPot}` }],
  );
}
