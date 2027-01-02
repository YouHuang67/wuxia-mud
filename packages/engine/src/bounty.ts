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

export function buildBountyTargetNpc(
  bounty: ActiveBountyState,
  reg: ContentRegistry,
): NpcDef {
  const basicUnarmed = reg.getBasicSkillForSlot('unarmed');
  const basicDodge = reg.getBasicSkillForSlot('dodge');
  const basicParry = reg.getBasicSkillForSlot('parry');
  const basicForce = reg.getBasicSkillForSlot('force');

  const skillLevels: Record<string, number> = {};
  const equippedSkills: NpcDef['combat_stats']['equipped_skills'] = {};

  const targetEffLv = clampInt(bounty.scaledEffLv, 1, 382);
  const tier = resolveBountyTier(targetEffLv);
  // Exact identity split: floor(pairedBasicLv / 2) + pairedSpecialLv === targetEffLv across 1..382
  const pairedSpecialLv = clampInt(Math.ceil((targetEffLv * 2) / 3), 1, 255);
  const pairedBasicLv = clampInt((targetEffLv - pairedSpecialLv) * 2, 1, 255);
  const fallbackBasicLv = clampInt(targetEffLv * 2, 1, 255);

  const assignSlot = (
    slot: 'unarmed' | 'weapon' | 'dodge' | 'parry' | 'force',
    basic: { id: string } | undefined,
    sp: { id: string } | undefined,
  ): void => {
    if (!basic) return;
    if (sp && targetEffLv >= 2) {
      skillLevels[basic.id] = pairedBasicLv;
      skillLevels[sp.id] = pairedSpecialLv;
      equippedSkills[slot] = sp.id;
    } else {
      skillLevels[basic.id] = fallbackBasicLv;
      equippedSkills[slot] = basic.id;
    }
  };

  const pool = reg.bundle.bounty_pool;
  const arch = bounty.archId && pool ? pool.archetypes.find((a) => a.id === bounty.archId) : undefined;
  let equippedWeaponId: string | null = null;
  let atk = bounty.scaledAtk;

  if (arch && pool) {
    const unarmedSp = reg.getSkill(arch.unarmed_skill);
    assignSlot('unarmed', basicUnarmed, unarmedSp);
    if (arch.weapon_type !== null) {
      const basicWeapon = reg.getBasicSkillForSlot('weapon', arch.weapon_type);
      const weaponSp = reg.getSkill(arch.atk_skill);
      assignSlot('weapon', basicWeapon, weaponSp);
      equippedWeaponId = pool.weapons[arch.weapon_type][tier - 1] ?? null;
      const weaponAtk = equippedWeaponId ? (reg.getItem(equippedWeaponId)?.equip_stats?.atk ?? 0) : 0;
      atk = Math.max(bounty.scaledAtk, weaponAtk + 6);
      assignSlot('parry', basicParry, weaponSp ?? unarmedSp);
    } else {
      assignSlot('parry', basicParry, unarmedSp);
    }
    assignSlot('dodge', basicDodge, reg.getSkill(arch.dodge_skill));
    assignSlot('force', basicForce, reg.getSkill(arch.force_skill));
  } else {
    const pickSpecial = (cat: 'unarmed' | 'dodge', basicId?: string) =>
      reg.skills
        .filter((s) => !s.is_basic && s.slot_category === cat && (!s.required_basic || s.required_basic === basicId))
        .sort((a, b) => a.actives.length - b.actives.length || a.id.localeCompare(b.id))[0];
    const specialUnarmed = pickSpecial('unarmed', basicUnarmed?.id);
    const specialDodge = pickSpecial('dodge', basicDodge?.id);
    assignSlot('unarmed', basicUnarmed, specialUnarmed);
    assignSlot('dodge', basicDodge, specialDodge);
    assignSlot('parry', basicParry, specialUnarmed);
  }

  return {
    id: bounty.enemyId,
    name: bounty.targetName,
    title: bounty.targetTitle,
    gender: arch?.gender ?? 'male',
    role_tag: 'hostile',
    alignment: bounty.track === 'righteous' ? 'evil' : 'righteous',
    kill_morals_delta: 0,
    look_desc: wcExt(reg, 6, '{0}【{1}】', bounty.track === 'righteous' ? '通缉要犯' : '暗榜目标', bounty.targetName, bounty.targetTitle),
    killable: false,
    can_spar: false,
    is_boss: false,
    ai_profile: tier >= 2 ? 'master' : 'basic',
    teachable_skills: [],
    drops: [],
    combat_stats: {
      str: bounty.scaledStr,
      agi: bounty.scaledAgi,
      int: bounty.scaledInt,
      bon: bounty.scaledBon,
      hp: bounty.scaledHp,
      maxhp: bounty.scaledHp,
      full_hp: bounty.scaledHp,
      fp: Math.floor(bounty.scaledEffLv * 8),
      maxfp: Math.floor(bounty.scaledEffLv * 8),
      fp_plus: clampInt(Math.floor(bounty.scaledEffLv / 6), 0, 50),
      exp: bounty.scaledExp,
      atk,
      pdef: clampInt(bounty.scaledPdef, 2, 115),
      hit: clampInt(Math.floor(bounty.scaledEffLv / 10), 0, 50),
      eva: clampInt(Math.floor(bounty.scaledEffLv / 12), 0, 50),
      equipped_weapon_id: equippedWeaponId,
      skill_levels: skillLevels,
      equipped_skills: equippedSkills,
      gold_drop: 0,
      exp_reward: 0,
      pot_reward: 0,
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
        ? '已有已完成悬赏待回发榜人处领赏'
        : `已有在身悬赏（目标：${active.targetName}）`,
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

export function acceptBountyInPlace(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
): BountyActionOutcome {
  if (state.activeCombat) return rejectOutcome('战斗中无法接取悬赏。');
  const npc = findLivingStaticRoomNpc(state, npcId, reg);
  const curNode = reg.getNode(state.currentNodeId);
  if (!curNode || !npc) return rejectOutcome('此处并无发榜之人。');
  if (!npc.bounty_board) return rejectOutcome(`【${npc.name}】不负责发榜悬赏。`);

  const elig = getBountyEligibility(state, npc, reg);
  if (!elig.canAccept) return rejectOutcome(elig.disabledReason ?? '当前无法接取该悬赏。');

  const p = state.player;
  const track = npc.bounty_board;
  const d = derivePlayerStats(p, reg);

  const reachableNodeIds = new Set<string>([
    curNode.id,
    ...bfsReachableNodes(state, curNode.id, reg).map((e) => e.node.id),
  ]);
  const visitedSet = new Set(state.visitedNodeIds);
  const nearVisitedAnchorIds = new Set<string>();
  for (const n of reg.nodes) {
    if (!n.fly_anchor || !visitedSet.has(n.id)) continue;
    nearVisitedAnchorIds.add(n.id);
    for (const ex of n.exits) {
      if (
        (!ex.visibility_condition || evaluateCondition(state, ex.visibility_condition, reg)) &&
        (!ex.enable_condition || evaluateCondition(state, ex.enable_condition, reg))
      ) {
        nearVisitedAnchorIds.add(ex.target);
      }
    }
  }
  const hasBossNpc = (n: NodeDef): boolean =>
    n.npcs.some((id) => {
      const x = reg.getNpc(id);
      return x?.is_boss === true || x?.ai_profile === 'boss';
    });
  const otherNodes = reg.nodes.filter((n) => reachableNodeIds.has(n.id) && n.id !== curNode.id);
  const allDanger = otherNodes.filter((n) => n.safe_zone !== true);
  const visitedDanger = allDanger.filter((n) => visitedSet.has(n.id));
  const allOutdoor = allDanger.filter((n) => n.outdoor === true && !hasBossNpc(n));
  const visitedOutdoor = allOutdoor.filter((n) => visitedSet.has(n.id));
  const fastOutdoor = visitedOutdoor.filter((n) => nearVisitedAnchorIds.has(n.id));
  const baseNodePool = [fastOutdoor, visitedOutdoor, allOutdoor, visitedDanger, allDanger, otherNodes, [curNode]].find(
    (a) => a.length > 0,
  )!;
  const lastNodeId = typeof state.vars[BOUNTY_LAST_NODE_VAR_KEY] === 'string' ? state.vars[BOUNTY_LAST_NODE_VAR_KEY] : null;
  const nodePool = lastNodeId && baseNodePool.length > 1 ? baseNodePool.filter((n) => n.id !== lastNodeId) : baseNodePool;
  const targetNode = rollPick(state, nodePool) ?? curNode;

  // Dynamic scaling strictly within 70%..125% of player's experience & combat capability (zero divide-by-zero!)
  const scale = 0.7 + rollFloat(state) * 0.55;

  const baseExp = Math.max(100, p.exp);
  const scaledExp = Math.max(70, Math.floor(baseExp * scale));
  const [bestAtkEff, bestDodgeEff, bestParryEff] = computeBestLearnedCombatEffLevels(p, d, reg);
  const bestComp = computeCompositeRealmScore(bestAtkEff, bestDodgeEff, bestParryEff);
  const expLv = Math.cbrt(10 * Math.max(100, scaledExp));
  const tierLv = Math.max(10, expLv, bestComp * Math.cbrt(scale));
  const equippedAvgEffLv = Math.floor(
    (d.attackSlot.effectiveLevel + d.slots.dodge.effectiveLevel + d.slots.parry.effectiveLevel) / 3,
  );
  const learnedAvgEffLv = Math.floor((bestAtkEff + bestDodgeEff + bestParryEff) / 3);
  const avgEffLv = Math.max(12, equippedAvgEffLv, learnedAvgEffLv, Math.floor(tierLv * 0.9));
  const scaledEffLv = clampInt(Math.floor(avgEffLv * scale), 8, 382);
  const scaledHp = Math.max(60, Math.floor(Math.max(100, d.fullHp) * (0.72 + (scale - 0.7) * 0.75)));

  const tier = resolveBountyTier(scaledEffLv);
  const archPool = reg.bundle.bounty_pool?.archetypes.filter((a) => a.track === track && a.min_tier <= tier) ?? [];
  const lastArchId = typeof state.vars[BOUNTY_LAST_ARCH_VAR_KEY] === 'string' ? state.vars[BOUNTY_LAST_ARCH_VAR_KEY] : null;
  const archCandidates = lastArchId && archPool.length > 1 ? archPool.filter((a) => a.id !== lastArchId) : archPool;
  const pickedArch = archCandidates.length > 0 ? rollPick(state, archCandidates) : undefined;
  const targetName = pickedArch?.name ?? (track === 'righteous' ? '悍匪' : '游侠');
  const targetTitle = pickedArch?.title ?? (track === 'righteous' ? '通缉要犯' : '暗榜目标');

  // Anti-strip floor: consider best owned gear per slot and exp-tier baseline so unequipping gear cannot cheese weak targets.
  // For weapon slot, only count weapons whose weapon_type the player has learned (lv > 0) AND whose effective level >= best unarmed
  // so pure-unarmed builds carrying an undroppable forged weapon or unlearned heavy loot are never penalized.
  let bestUnarmedEff = 0;
  const bestWeaponEffByType: Partial<Record<WeaponType, number>> = {};
  for (const [skillId, learned] of Object.entries(p.skills)) {
    if (learned.level <= 0) continue;
    const sk = reg.getSkill(skillId);
    if (!sk) continue;
    const eff = getLearnedSkillEffLv(p.skills, sk, learned.level);
    if (sk.slot_category === 'unarmed') {
      if (eff > bestUnarmedEff) bestUnarmedEff = eff;
    } else if (sk.slot_category === 'weapon' && sk.weapon_type) {
      if (eff > (bestWeaponEffByType[sk.weapon_type] ?? -1)) bestWeaponEffByType[sk.weapon_type] = eff;
    }
  }
  const bestSlot: [Record<string, number>, Record<string, number>] = [{}, {}];
  for (const entry of state.inventory) {
    const def = resolvePlayerItemDef(p, reg, entry.itemId);
    const slot = def?.equip_slot;
    const es = def?.equip_stats;
    if (!slot || !es) continue;
    if (slot === 'weapon') {
      const wEff = def.weapon_type ? bestWeaponEffByType[def.weapon_type] : undefined;
      if (wEff === undefined || wEff < bestUnarmedEff) continue;
    }
    bestSlot[0][slot] = Math.max(bestSlot[0][slot] ?? 0, es.atk ?? 0);
    bestSlot[1][slot] = Math.max(bestSlot[1][slot] ?? 0, es.pdef ?? 0);
  }
  const sumO = (o: Record<string, number>): number => Object.values(o).reduce((s, v) => s + v, 0);
  const scaledAtk = clampInt(Math.floor(Math.max(8, d.atk, sumO(bestSlot[0]), Math.floor(tierLv * 0.4)) * scale), 6, 160);
  const scaledPdef = clampInt(Math.floor(Math.max(4, d.pdef, sumO(bestSlot[1]), Math.floor(tierLv * 0.35)) * scale * 0.85), 2, 115);
  const scaleAttr = (v: number): number => clampInt(Math.floor(Math.max(12, v) * Math.min(1.15, scale)), 10, 180);

  // Safe integer rewards with *18 baseline, symmetric righteous/evil +15%, 5-ring streak & cap 25,000
  let rawGold = Math.floor((60 + Math.sqrt(Math.max(1, scaledExp)) * 18) * scale);
  if ((track === 'righteous' && p.morals >= 160) || (track === 'evil' && p.morals <= 96)) {
    rawGold = Math.floor(rawGold * 1.15);
  }
  const streak = clampInt(Number(state.vars[BOUNTY_STREAK_VAR_KEY] ?? 0), 0, 4);
  const streakRank = streak + 1;
  rawGold = Math.floor(rawGold * (STREAK_MULTIPLIERS[streak] ?? 1));
  const rewardGold = clampInt(rawGold, 40, BOUNTY_GOLD_CAP);
  const tierLv2 = tierLv * tierLv;
  const tierLv3 = tierLv2 * tierLv;
  const rewardExp = Math.max(180, Math.floor((140 + 0.85 * tierLv2 + 0.0055 * tierLv3) * scale));
  const rewardPot = Math.max(
    120,
    Math.round(Math.floor((110 + 18 * tierLv + 0.7 * tierLv2 + 0.0038 * tierLv3) * scale) * (1 + d.mastery.activePotPct / 100)),
  );
  const idSuffix = `${state.eventSeq + 1}_${rollInt(state, 100_000)}`;
  state.vars[BOUNTY_LAST_NODE_VAR_KEY] = targetNode.id;
  if (pickedArch) state.vars[BOUNTY_LAST_ARCH_VAR_KEY] = pickedArch.id;
  state.activeBounty = {
    id: `bty_${idSuffix}`,
    track,
    issuerNpcId: npc.id,
    targetNodeId: targetNode.id,
    targetNodeName: targetNode.name,
    targetName,
    targetTitle,
    enemyId: `${BOUNTY_ENEMY_ID_PREFIX}${idSuffix}`,
    scaledExp,
    scaledHp,
    scaledAtk,
    scaledPdef,
    scaledStr: scaleAttr(d.str),
    scaledAgi: scaleAttr(d.agi),
    scaledInt: scaleAttr(d.int),
    scaledBon: scaleAttr(d.bon),
    scaledEffLv,
    rewardGold,
    rewardExp,
    rewardPot,
    moralsDelta: track === 'righteous' ? 2 : -2,
    status: 'active',
    ...(pickedArch ? { archId: pickedArch.id } : {}),
    streakRank,
  };

  const boardLabel = track === 'righteous' ? '正道悬赏' : '邪道暗榜';
  return okNotice(
    state,
    wcExt(reg, 9, '{1}', npc.name, boardLabel, streakRank, targetNode.name, targetTitle, targetName, rewardGold, rewardExp, rewardPot),
  );
}

export function abandonBountyInPlace(state: GameState, reg?: ContentRegistry): BountyActionOutcome {
  if (state.activeCombat) return rejectOutcome('战斗中无法放弃悬赏。');
  if (!state.activeBounty) return rejectOutcome('当前并未接取任何悬赏。');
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
  if (state.activeCombat) return rejectOutcome('战斗中无法交付悬赏领赏。');
  const active = state.activeBounty;
  if (!active) return rejectOutcome('当前并无在身悬赏可领赏。');
  const npc = findLivingStaticRoomNpc(state, npcId, reg);
  if (!npc) return rejectOutcome('发榜人并不在此处。');
  if (active.issuerNpcId !== npc.id) {
    const issuerName = reg.getNpc(active.issuerNpcId)?.name ?? active.issuerNpcId;
    return rejectOutcome(`请返回发榜人【${issuerName}】处交付悬赏领赏。`);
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
