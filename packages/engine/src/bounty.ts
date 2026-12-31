import type { ContentRegistry, NpcDef } from '@wuxia/content-schema';
import { evaluateCondition } from './conditions.js';
import { clampInt } from './formulas.js';
import { nextFloat, nextInt, pickOne } from './prng.js';
import type { GameEvent, TextBlock } from './protocol-types.js';
import type { ActiveBountyState, GameState } from './state-types.js';
import { createTextBlock, isNpcKilled, pushRecentLog } from './state-utils.js';
import { derivePlayerStats, syncPlayerDerivedCaps } from './stats.js';

export const BOUNTY_GOLD_CAP = 15_000;
export const BOUNTY_ENEMY_ID_PREFIX = 'bounty_target_';
export const BOUNTY_COMPLETED_VAR_KEY = 'bounties_completed';
export const BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY = 'bounties_righteous';
export const BOUNTY_EVIL_COMPLETED_VAR_KEY = 'bounties_evil';

const RIGHTEOUS_TARGET_NAMES: readonly { name: string; title: string }[] = [
  { name: '厉三刀', title: '流窜悍匪' },
  { name: '独行鼠', title: '江洋惯盗' },
  { name: '铁面枭', title: '恶寨探子' },
  { name: '黑砂鬼', title: '悬赏逃犯' },
  { name: '断魂客', title: '劫道凶徒' },
  { name: '翻山虎', title: '草莽恶霸' },
  { name: '青面豺', title: '马匪头目' },
  { name: '枯骨手', title: '毒掌浪人' },
];

const EVIL_TARGET_NAMES: readonly { name: string; title: string }[] = [
  { name: '铁衣捕头', title: '郡府缉捕' },
  { name: '镇岳镖师', title: '名门护镖' },
  { name: '巡风暗探', title: '官府密探' },
  { name: '义盟游侠', title: '正道巡察' },
  { name: '金刀护院', title: '世家武师' },
  { name: '清风剑卫', title: '名宿门徒' },
  { name: '赤胆校尉', title: '巡城武官' },
  { name: '松鹤义士', title: '护道行者' },
];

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

  const skillLevels: Record<string, number> = {};
  const equippedSkills: NpcDef['combat_stats']['equipped_skills'] = {};

  // [W1A-E1-02] Zero hardcoded skill IDs: select non-basic unarmed & dodge from registry so effectiveLevel scales accurately across 8..300!
  const targetEffLv = clampInt(bounty.scaledEffLv, 1, 300);
  const specialUnarmed = [...reg.skills]
    .filter(
      (s) =>
        !s.is_basic &&
        s.slot_category === 'unarmed' &&
        (!s.required_basic || s.required_basic === basicUnarmed?.id),
    )
    .sort((a, b) => a.actives.length - b.actives.length || a.id.localeCompare(b.id))[0];
  const specialDodge = [...reg.skills]
    .filter(
      (s) =>
        !s.is_basic &&
        s.slot_category === 'dodge' &&
        (!s.required_basic || s.required_basic === basicDodge?.id),
    )
    .sort((a, b) => a.actives.length - b.actives.length || a.id.localeCompare(b.id))[0];

  const pairedBasicLv = clampInt(targetEffLv, 1, 255);
  const pairedSpecialLv = clampInt(targetEffLv - Math.floor(pairedBasicLv / 2), 1, 255);
  const fallbackBasicLv = clampInt(targetEffLv * 2, 1, 255);

  if (basicUnarmed) {
    if (specialUnarmed && targetEffLv >= 2) {
      skillLevels[basicUnarmed.id] = pairedBasicLv;
      skillLevels[specialUnarmed.id] = pairedSpecialLv;
      equippedSkills.unarmed = specialUnarmed.id;
    } else {
      skillLevels[basicUnarmed.id] = fallbackBasicLv;
      equippedSkills.unarmed = basicUnarmed.id;
    }
  }
  if (basicDodge) {
    if (specialDodge && targetEffLv >= 2) {
      skillLevels[basicDodge.id] = pairedBasicLv;
      skillLevels[specialDodge.id] = pairedSpecialLv;
      equippedSkills.dodge = specialDodge.id;
    } else {
      skillLevels[basicDodge.id] = fallbackBasicLv;
      equippedSkills.dodge = basicDodge.id;
    }
  }
  if (basicParry) {
    if (specialUnarmed && targetEffLv >= 2) {
      skillLevels[basicParry.id] = pairedBasicLv;
      skillLevels[specialUnarmed.id] = pairedSpecialLv;
      equippedSkills.parry = specialUnarmed.id;
    } else {
      skillLevels[basicParry.id] = fallbackBasicLv;
      equippedSkills.parry = basicParry.id;
    }
  }

  return {
    id: bounty.enemyId,
    name: bounty.targetName,
    title: bounty.targetTitle,
    gender: 'male',
    role_tag: 'hostile',
    alignment: bounty.track === 'righteous' ? 'evil' : 'righteous',
    kill_morals_delta: 0,
    look_desc:
      bounty.track === 'righteous'
        ? `悬赏通缉的悍匪【${bounty.targetName}】，神色阴鸷，正于此地藏身窥伺。`
        : `暗榜点名的正道好手【${bounty.targetName}】，神态凛然，手按兵刃警惕四周。`,
    killable: false,
    can_spar: false,
    is_boss: false,
    ai_profile: 'basic',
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
      fp: Math.floor(bounty.scaledEffLv * 6),
      maxfp: Math.floor(bounty.scaledEffLv * 6),
      fp_plus: clampInt(Math.floor(bounty.scaledEffLv / 6), 0, 60),
      exp: bounty.scaledExp,
      atk: bounty.scaledAtk,
      pdef: bounty.scaledPdef,
      hit: clampInt(Math.floor(bounty.scaledEffLv / 10), 0, 50),
      eva: clampInt(Math.floor(bounty.scaledEffLv / 12), 0, 50),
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
  const track = npc.bounty_board;
  if (!track) {
    return { canAccept: false, canClaim: false, disabledReason: '此人不发悬赏' };
  }
  const active = state.activeBounty;
  if (active) {
    if (active.issuerNpcId === npc.id && active.status === 'completed') {
      return { canAccept: false, canClaim: true };
    }
    return {
      canAccept: false,
      canClaim: false,
      disabledReason:
        active.status === 'completed'
          ? '已有已完成悬赏待回发榜人处领赏'
          : `已有在身悬赏（目标：${active.targetName}）`,
    };
  }

  const threshold = reg.balance.character.righteous_morals_threshold;
  if (track === 'righteous' && state.player.morals < threshold) {
    return {
      canAccept: false,
      canClaim: false,
      disabledReason: `正道悬赏需道德 ≥ ${threshold}（当前 ${state.player.morals}；布施或除恶可增道德）`,
    };
  }
  if (track === 'evil' && state.player.morals >= threshold) {
    return {
      canAccept: false,
      canClaim: false,
      disabledReason: `邪道暗榜需道德 < ${threshold}（当前 ${state.player.morals}；仅限身入邪途者承接）`,
    };
  }

  return { canAccept: true, canClaim: false };
}

export function acceptBountyInPlace(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
): BountyActionOutcome {
  if (state.activeCombat) {
    return { accepted: false, rejectReason: '战斗中无法接取悬赏。', events: [], textBlocks: [] };
  }
  const curNode = reg.getNode(state.currentNodeId);
  const npc = reg.getNpc(npcId);
  if (!curNode || !npc || !curNode.npcs.includes(npcId) || isNpcKilled(state, npcId)) {
    return { accepted: false, rejectReason: '此处并无发榜之人。', events: [], textBlocks: [] };
  }
  if (!npc.bounty_board) {
    return { accepted: false, rejectReason: `【${npc.name}】不负责发榜悬赏。`, events: [], textBlocks: [] };
  }

  const elig = getBountyEligibility(state, npc, reg);
  if (!elig.canAccept) {
    return {
      accepted: false,
      rejectReason: elig.disabledReason ?? '当前无法接取该悬赏。',
      events: [],
      textBlocks: [],
    };
  }

  const track = npc.bounty_board;
  const d = derivePlayerStats(state.player, reg);

  // [V100-WA-D1-04] Conditionally reachable BFS from currentNodeId so bounty NEVER spawns behind locked exits!
  const reachableNodeIds = new Set<string>([curNode.id]);
  const bfsQueue: string[] = [curNode.id];
  while (bfsQueue.length > 0) {
    const nid = bfsQueue.shift()!;
    const nd = reg.getNode(nid);
    if (!nd) continue;
    for (const ex of nd.exits) {
      if (!evaluateCondition(state, ex.visibility_condition, reg)) continue;
      if (!evaluateCondition(state, ex.enable_condition, reg)) continue;
      if (reg.getNode(ex.target) && !reachableNodeIds.has(ex.target)) {
        reachableNodeIds.add(ex.target);
        bfsQueue.push(ex.target);
      }
    }
  }

  // Pick a target location strictly from currently reachable nodes: prefer visited non-safe, then reachable non-safe, then other reachable
  const visitedDangerNodes = state.visitedNodeIds
    .filter((id) => reachableNodeIds.has(id))
    .map((id) => reg.getNode(id))
    .filter((n): n is NonNullable<typeof n> => Boolean(n && n.safe_zone !== true && n.id !== state.currentNodeId));
  const allDangerNodes = reg.nodes.filter(
    (n) => reachableNodeIds.has(n.id) && n.safe_zone !== true && n.id !== state.currentNodeId,
  );
  const otherNodes = reg.nodes.filter((n) => reachableNodeIds.has(n.id) && n.id !== state.currentNodeId);
  const nodePool =
    visitedDangerNodes.length > 0
      ? visitedDangerNodes
      : allDangerNodes.length > 0
        ? allDangerNodes
        : otherNodes.length > 0
          ? otherNodes
          : [curNode];

  const pickedNode = pickOne(state.rngState, nodePool);
  state.rngState = pickedNode.next;
  const targetNode = pickedNode.item ?? curNode;

  const namePool = track === 'righteous' ? RIGHTEOUS_TARGET_NAMES : EVIL_TARGET_NAMES;
  const pickedName = pickOne(state.rngState, namePool);
  state.rngState = pickedName.next;
  const chosenIdentity = pickedName.item ?? namePool[0]!;

  // Dynamic scaling strictly within 70%..125% of player's experience & combat capability (zero divide-by-zero!)
  const rScale = nextFloat(state.rngState);
  state.rngState = rScale.next;
  const scale = 0.7 + rScale.value * 0.55;

  const baseExp = Math.max(100, state.player.exp);
  const scaledExp = Math.max(70, Math.floor(baseExp * scale));
  const avgEffLv = Math.max(
    12,
    Math.floor(
      (d.attackSlot.effectiveLevel + d.slots.dodge.effectiveLevel + d.slots.parry.effectiveLevel) / 3,
    ),
  );
  const scaledEffLv = clampInt(Math.floor(avgEffLv * scale), 8, 300);
  const scaledHp = Math.max(60, Math.floor(Math.max(100, d.fullHp) * (0.72 + (scale - 0.7) * 0.75)));
  const scaledAtk = clampInt(Math.floor(Math.max(8, d.atk) * scale), 6, 160);
  const scaledPdef = clampInt(Math.floor(Math.max(4, d.pdef) * scale * 0.85), 2, 140);
  const scaledStr = clampInt(Math.floor(Math.max(12, d.str) * Math.min(1.15, scale)), 10, 180);
  const scaledAgi = clampInt(Math.floor(Math.max(12, d.agi) * Math.min(1.15, scale)), 10, 180);
  const scaledInt = clampInt(Math.floor(Math.max(12, d.int) * Math.min(1.15, scale)), 10, 180);
  const scaledBon = clampInt(Math.floor(Math.max(12, d.bon) * Math.min(1.15, scale)), 10, 180);

  // Safe integer rewards with zero divide-by-zero & hard gold cap <= 15,000
  const sqrtExp = Math.sqrt(Math.max(1, scaledExp));
  let rawGold = Math.floor((60 + sqrtExp * 18) * scale);
  if (track === 'righteous' && state.player.morals >= 160) {
    rawGold = Math.floor(rawGold * 1.15);
  }
  const rewardGold = clampInt(rawGold, 40, BOUNTY_GOLD_CAP);
  const tierLv = Math.max(10, Math.cbrt(10 * Math.max(100, scaledExp)));
  const tierLv2 = tierLv * tierLv;
  const tierLv3 = tierLv2 * tierLv;
  const rewardExp = Math.max(180, Math.floor((140 + 0.85 * tierLv2 + 0.0055 * tierLv3) * scale));
  const rewardPot = Math.max(
    120,
    Math.floor((110 + 18 * tierLv + 0.7 * tierLv2 + 0.0038 * tierLv3) * scale),
  );
  const moralsDelta = track === 'righteous' ? 2 : -2;

  const seqRoll = nextInt(state.rngState, 100_000);
  state.rngState = seqRoll.next;
  const bountyId = `bty_${state.eventSeq + 1}_${seqRoll.value}`;
  const enemyId = `${BOUNTY_ENEMY_ID_PREFIX}${state.eventSeq + 1}_${seqRoll.value}`;

  const bounty: ActiveBountyState = {
    id: bountyId,
    track,
    issuerNpcId: npc.id,
    targetNodeId: targetNode.id,
    targetNodeName: targetNode.name,
    targetName: chosenIdentity.name,
    targetTitle: chosenIdentity.title,
    enemyId,
    scaledExp,
    scaledHp,
    scaledAtk,
    scaledPdef,
    scaledStr,
    scaledAgi,
    scaledInt,
    scaledBon,
    scaledEffLv,
    rewardGold,
    rewardExp,
    rewardPot,
    moralsDelta,
    status: 'active',
  };
  state.activeBounty = bounty;

  const boardLabel = track === 'righteous' ? '正道悬赏' : '邪道暗榜';
  const msg = `你从【${npc.name}】处接下${boardLabel}：前往【${targetNode.name}】缉拿「${chosenIdentity.title}·${chosenIdentity.name}」（赏银 ${rewardGold} 两 · 实战经验 ${rewardExp} · 潜能 ${rewardPot}，无时限催迫）。`;
  pushRecentLog(state, msg);

  return {
    accepted: true,
    events: [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }],
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }])],
  };
}

export function abandonBountyInPlace(state: GameState): BountyActionOutcome {
  if (state.activeCombat) {
    return { accepted: false, rejectReason: '战斗中无法放弃悬赏。', events: [], textBlocks: [] };
  }
  if (!state.activeBounty) {
    return { accepted: false, rejectReason: '当前并未接取任何悬赏。', events: [], textBlocks: [] };
  }
  const name = state.activeBounty.targetName;
  state.activeBounty = null;
  const msg = `你已放弃追缉【${name}】的悬赏榜文。`;
  pushRecentLog(state, msg);
  return {
    accepted: true,
    events: [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }],
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'plain', text: msg }])],
  };
}

export function claimBountyInPlace(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
): BountyActionOutcome {
  if (state.activeCombat) {
    return { accepted: false, rejectReason: '战斗中无法交付悬赏领赏。', events: [], textBlocks: [] };
  }
  const active = state.activeBounty;
  if (!active) {
    return { accepted: false, rejectReason: '当前并无在身悬赏可领赏。', events: [], textBlocks: [] };
  }
  const curNode = reg.getNode(state.currentNodeId);
  const npc = reg.getNpc(npcId);
  if (!curNode || !npc || !curNode.npcs.includes(npcId) || isNpcKilled(state, npcId)) {
    return { accepted: false, rejectReason: '发榜人并不在此处。', events: [], textBlocks: [] };
  }
  if (active.issuerNpcId !== npc.id) {
    const issuerName = reg.getNpc(active.issuerNpcId)?.name ?? active.issuerNpcId;
    return {
      accepted: false,
      rejectReason: `请返回发榜人【${issuerName}】处交付悬赏领赏。`,
      events: [],
      textBlocks: [],
    };
  }
  if (active.status !== 'completed') {
    return {
      accepted: false,
      rejectReason: `尚未击败目标【${active.targetName}】（出没于【${active.targetNodeName}】）。`,
      events: [],
      textBlocks: [],
    };
  }

  const goldGain = clampInt(active.rewardGold, 0, BOUNTY_GOLD_CAP);
  state.player.gold += goldGain;
  state.player.exp += active.rewardExp;
  state.player.potential += active.rewardPot;
  state.player.morals = clampInt(state.player.morals + active.moralsDelta, 0, 255);

  const prevCount = state.vars[BOUNTY_COMPLETED_VAR_KEY];
  state.vars[BOUNTY_COMPLETED_VAR_KEY] = (typeof prevCount === 'number' ? prevCount : 0) + 1;
  const trackVarKey =
    active.track === 'righteous'
      ? BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY
      : BOUNTY_EVIL_COMPLETED_VAR_KEY;
  const prevTrackCount = state.vars[trackVarKey];
  state.vars[trackVarKey] = (typeof prevTrackCount === 'number' ? prevTrackCount : 0) + 1;
  state.activeBounty = null;
  syncPlayerDerivedCaps(state, reg);

  const moralsStr = active.moralsDelta >= 0 ? `道德 +${active.moralsDelta}` : `道德 ${active.moralsDelta}`;
  const msg = `你向【${npc.name}】交付【${active.targetName}】悬赏，领得赏银 ${goldGain} 两、实战经验 +${active.rewardExp}、潜能 +${active.rewardPot}（${moralsStr}）！`;
  pushRecentLog(state, msg);

  return {
    accepted: true,
    events: [
      {
        type: 'STAT_CHANGED',
        summary: `bounty claimed: gold +${goldGain}, exp +${active.rewardExp}, pot +${active.rewardPot}`,
      },
    ],
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }])],
  };
}
