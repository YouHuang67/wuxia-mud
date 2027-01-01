import type { ContentRegistry, NpcDef, WeaponType } from '@wuxia/content-schema';
import { bfsReachableNodes } from './conditions.js';
import { resolvePlayerItemDef } from './forge.js';
import { clampInt, computeCompositeRealmScore } from './formulas.js';
import type { GameEvent, TextBlock } from './protocol-types.js';
import type { ActiveBountyState, GameState, GearSlotKey } from './state-types.js';
import {
  createNoticeBlock,
  isNpcKilled,
  pushRecentLog,
  rejectOutcome,
  rollFloat,
  rollInt,
  rollPick,
  unpackPairs,
} from './state-utils.js';
import {
  computeBestLearnedCombatEffLevels,
  derivePlayerStats,
  getLearnedSkillEffLv,
  syncPlayerDerivedCaps,
} from './stats.js';

export const BOUNTY_GOLD_CAP = 15_000;
export const BOUNTY_ENEMY_ID_PREFIX = 'bounty_target_';
export const BOUNTY_COMPLETED_VAR_KEY = 'bounties_completed';
export const BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY = 'bounties_righteous';
export const BOUNTY_EVIL_COMPLETED_VAR_KEY = 'bounties_evil';

const RIGHTEOUS_TARGET_NAMES = unpackPairs(
  '厉三刀:流窜悍匪 独行鼠:江洋惯盗 铁面枭:恶寨探子 黑砂鬼:悬赏逃犯 断魂客:劫道凶徒 翻山虎:草莽恶霸 青面豺:马匪头目 枯骨手:毒掌浪人',
);

const EVIL_TARGET_NAMES = unpackPairs(
  '铁衣捕头:郡府缉捕 镇岳镖师:名门护镖 巡风暗探:官府密探 义盟游侠:正道巡察 金刀护院:世家武师 清风剑卫:名宿门徒 赤胆校尉:巡城武官 松鹤义士:护道行者',
);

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

  // [W1A-E1-02] Zero hardcoded skill IDs: select non-basic unarmed & dodge from registry so effectiveLevel scales accurately across 8..382!
  const targetEffLv = clampInt(bounty.scaledEffLv, 1, 382);
  const pickSpecial = (cat: 'unarmed' | 'dodge', basicId?: string) =>
    reg.skills
      .filter((s) => !s.is_basic && s.slot_category === cat && (!s.required_basic || s.required_basic === basicId))
      .sort((a, b) => a.actives.length - b.actives.length || a.id.localeCompare(b.id))[0];
  const specialUnarmed = pickSpecial('unarmed', basicUnarmed?.id);
  const specialDodge = pickSpecial('dodge', basicDodge?.id);

  const pairedBasicLv = clampInt(targetEffLv, 1, 255);
  const pairedSpecialLv = clampInt(targetEffLv - Math.floor(pairedBasicLv / 2), 1, 255);
  const fallbackBasicLv = clampInt(targetEffLv * 2, 1, 255);

  const assignSlot = (slot: 'unarmed' | 'dodge' | 'parry', basic: { id: string } | undefined, sp: { id: string } | undefined): void => {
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
  assignSlot('unarmed', basicUnarmed, specialUnarmed);
  assignSlot('dodge', basicDodge, specialDodge);
  assignSlot('parry', basicParry, specialUnarmed);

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
    return deny(`正道悬赏需道德 ≥ ${threshold}（当前 ${state.player.morals}；布施或除恶可增道德）`);
  }
  if (track === 'evil' && state.player.morals >= threshold) {
    return deny(`邪道暗榜需道德 < ${threshold}（当前 ${state.player.morals}；仅限身入邪途者承接）`);
  }

  return { canAccept: true, canClaim: false };
}

export function acceptBountyInPlace(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
): BountyActionOutcome {
  if (state.activeCombat) return rejectOutcome('战斗中无法接取悬赏。');
  const curNode = reg.getNode(state.currentNodeId);
  const npc = reg.getNpc(npcId);
  if (!curNode || !npc || !curNode.npcs.includes(npcId) || isNpcKilled(state, npcId)) {
    return rejectOutcome('此处并无发榜之人。');
  }
  if (!npc.bounty_board) return rejectOutcome(`【${npc.name}】不负责发榜悬赏。`);

  const elig = getBountyEligibility(state, npc, reg);
  if (!elig.canAccept) return rejectOutcome(elig.disabledReason ?? '当前无法接取该悬赏。');

  const track = npc.bounty_board;
  const d = derivePlayerStats(state.player, reg);

  const reachableNodeIds = new Set<string>([
    curNode.id,
    ...bfsReachableNodes(state, curNode.id, reg).map((e) => e.node.id),
  ]);
  const visitedSet = new Set(state.visitedNodeIds);
  const otherNodes = reg.nodes.filter((n) => reachableNodeIds.has(n.id) && n.id !== curNode.id);
  const allDanger = otherNodes.filter((n) => n.safe_zone !== true);
  const visitedDanger = allDanger.filter((n) => visitedSet.has(n.id));
  const nodePool = [visitedDanger, allDanger, otherNodes, [curNode]].find((a) => a.length > 0)!;

  const targetNode = rollPick(state, nodePool) ?? curNode;
  const namePool = track === 'righteous' ? RIGHTEOUS_TARGET_NAMES : EVIL_TARGET_NAMES;
  const [targetName, targetTitle] = rollPick(state, namePool) ?? namePool[0]!;

  // Dynamic scaling strictly within 70%..125% of player's experience & combat capability (zero divide-by-zero!)
  const scale = 0.7 + rollFloat(state) * 0.55;

  const baseExp = Math.max(100, state.player.exp);
  const scaledExp = Math.max(70, Math.floor(baseExp * scale));
  const [bestAtkEff, bestDodgeEff, bestParryEff] = computeBestLearnedCombatEffLevels(state.player, d, reg);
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

  // Anti-strip floor: consider best owned gear per slot and exp-tier baseline so unequipping gear cannot cheese weak targets.
  // For weapon slot, only count weapons whose weapon_type the player has learned (lv > 0) AND whose effective level >= best unarmed
  // so pure-unarmed builds carrying an undroppable forged weapon or unlearned heavy loot are never penalized.
  let bestUnarmedEff = 0;
  const bestWeaponEffByType: Partial<Record<WeaponType, number>> = {};
  for (const [skillId, learned] of Object.entries(state.player.skills)) {
    if (learned.level <= 0) continue;
    const sk = reg.getSkill(skillId);
    if (!sk) continue;
    const eff = getLearnedSkillEffLv(state.player.skills, sk, learned.level);
    if (sk.slot_category === 'unarmed') {
      if (eff > bestUnarmedEff) bestUnarmedEff = eff;
    } else if (sk.slot_category === 'weapon' && sk.weapon_type) {
      if (eff > (bestWeaponEffByType[sk.weapon_type] ?? -1)) bestWeaponEffByType[sk.weapon_type] = eff;
    }
  }
  const bestSlotAtk: Partial<Record<GearSlotKey, number>> = {};
  const bestSlotPdef: Partial<Record<GearSlotKey, number>> = {};
  for (const entry of state.inventory) {
    const def = resolvePlayerItemDef(state.player, reg, entry.itemId);
    const slot = def?.equip_slot;
    if (!slot || !def.equip_stats) continue;
    if (slot === 'weapon') {
      const wEff = def.weapon_type ? bestWeaponEffByType[def.weapon_type] : undefined;
      if (wEff === undefined || wEff < bestUnarmedEff) continue;
    }
    const atkVal = def.equip_stats.atk ?? 0;
    const pdefVal = def.equip_stats.pdef ?? 0;
    if (atkVal > (bestSlotAtk[slot] ?? 0)) bestSlotAtk[slot] = atkVal;
    if (pdefVal > (bestSlotPdef[slot] ?? 0)) bestSlotPdef[slot] = pdefVal;
  }
  const sumVals = (o: Partial<Record<GearSlotKey, number>>): number =>
    Object.values(o).reduce((s, v) => s + (v ?? 0), 0);
  const baseAtkFloor = Math.max(8, d.atk, sumVals(bestSlotAtk), Math.floor(tierLv * 0.4));
  const basePdefFloor = Math.max(4, d.pdef, sumVals(bestSlotPdef), Math.floor(tierLv * 0.35));
  const scaledAtk = clampInt(Math.floor(baseAtkFloor * scale), 6, 160);
  const scaledPdef = clampInt(Math.floor(basePdefFloor * scale * 0.85), 2, 140);
  const attrMult = Math.min(1.15, scale);
  const scaleAttr = (v: number): number => clampInt(Math.floor(Math.max(12, v) * attrMult), 10, 180);
  const scaledStr = scaleAttr(d.str);
  const scaledAgi = scaleAttr(d.agi);
  const scaledInt = scaleAttr(d.int);
  const scaledBon = scaleAttr(d.bon);

  // Safe integer rewards with zero divide-by-zero & hard gold cap <= 15,000
  const sqrtExp = Math.sqrt(Math.max(1, scaledExp));
  let rawGold = Math.floor((60 + sqrtExp * 18) * scale);
  if (track === 'righteous' && state.player.morals >= 160) {
    rawGold = Math.floor(rawGold * 1.15);
  }
  const rewardGold = clampInt(rawGold, 40, BOUNTY_GOLD_CAP);
  const tierLv2 = tierLv * tierLv;
  const tierLv3 = tierLv2 * tierLv;
  const rewardExp = Math.max(180, Math.floor((140 + 0.85 * tierLv2 + 0.0055 * tierLv3) * scale));
  const rawPot = Math.floor((110 + 18 * tierLv + 0.7 * tierLv2 + 0.0038 * tierLv3) * scale);
  const rewardPot = Math.max(120, Math.round(rawPot * (1 + d.mastery.activePotPct / 100)));
  const moralsDelta = track === 'righteous' ? 2 : -2;

  const seqVal = rollInt(state, 100_000);
  const idSuffix = `${state.eventSeq + 1}_${seqVal}`;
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

  const boardLabel = track === 'righteous' ? '正道悬赏' : '邪道暗榜';
  const msg = `你从【${npc.name}】处接下${boardLabel}：前往【${targetNode.name}】缉拿「${targetTitle}·${targetName}」（赏银 ${rewardGold} 两 · 实战经验 ${rewardExp} · 潜能 ${rewardPot}，无时限催迫）。`;
  pushRecentLog(state, msg);

  return {
    accepted: true,
    events: [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }],
    textBlocks: [createNoticeBlock(state, msg, 'emphasis')],
  };
}

export function abandonBountyInPlace(state: GameState): BountyActionOutcome {
  if (state.activeCombat) return rejectOutcome('战斗中无法放弃悬赏。');
  if (!state.activeBounty) return rejectOutcome('当前并未接取任何悬赏。');
  const name = state.activeBounty.targetName;
  state.activeBounty = null;
  const msg = `你已放弃追缉【${name}】的悬赏榜文。`;
  pushRecentLog(state, msg);
  return {
    accepted: true,
    events: [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }],
    textBlocks: [createNoticeBlock(state, msg)],
  };
}

export function claimBountyInPlace(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
): BountyActionOutcome {
  if (state.activeCombat) return rejectOutcome('战斗中无法交付悬赏领赏。');
  const active = state.activeBounty;
  if (!active) return rejectOutcome('当前并无在身悬赏可领赏。');
  const curNode = reg.getNode(state.currentNodeId);
  const npc = reg.getNpc(npcId);
  if (!curNode || !npc || !curNode.npcs.includes(npcId) || isNpcKilled(state, npcId)) {
    return rejectOutcome('发榜人并不在此处。');
  }
  if (active.issuerNpcId !== npc.id) {
    const issuerName = reg.getNpc(active.issuerNpcId)?.name ?? active.issuerNpcId;
    return rejectOutcome(`请返回发榜人【${issuerName}】处交付悬赏领赏。`);
  }
  if (active.status !== 'completed') {
    return rejectOutcome(`尚未击败目标【${active.targetName}】（出没于【${active.targetNodeName}】）。`);
  }

  const goldGain = clampInt(active.rewardGold, 0, BOUNTY_GOLD_CAP);
  state.player.gold += goldGain;
  state.player.exp += active.rewardExp;
  state.player.potential += active.rewardPot;
  state.player.morals = clampInt(state.player.morals + active.moralsDelta, 0, 255);

  const incVar = (k: string): void => {
    const cur = state.vars[k];
    state.vars[k] = (typeof cur === 'number' ? cur : 0) + 1;
  };
  incVar(BOUNTY_COMPLETED_VAR_KEY);
  incVar(active.track === 'righteous' ? BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY : BOUNTY_EVIL_COMPLETED_VAR_KEY);
  state.activeBounty = null;
  syncPlayerDerivedCaps(state, reg);

  const moralsStr = `道德 ${active.moralsDelta >= 0 ? '+' : ''}${active.moralsDelta}`;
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
    textBlocks: [createNoticeBlock(state, msg, 'emphasis')],
  };
}
