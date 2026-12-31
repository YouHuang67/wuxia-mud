import type {
  ConditionExpr,
  ContentRegistry,
  DialogueChoiceDef,
  Direction,
  EffectExpr,
  ItemDef,
  NodeDef,
  NpcDef,
  SkillDef,
  TeachableSkillDef,
} from '@wuxia/content-schema';
import { getBountyEligibility, resolveCombatNpc } from './bounty.js';
import { computeIdleRates } from './clock.js';
import { buildPostCombatChoiceBlock, collectPlayerCombatActives } from './combat.js';
import {
  compareValues,
  evaluateCondition,
  explainConditions,
  formatUnmetReason,
} from './conditions.js';
import {
  computeLearnTuitionCost,
  findLiteracySkillDef,
  findSkillTeacherLocation,
} from './cultivation.js';
import { canFitInInventory, computePawnSellPrice, isItemPawnable } from './effects.js';
import {
  FORGE_BASE_GOLD_COST,
  FORGE_MIN_EXP,
  computeReforgeRequirements,
  formatForgeConditionUnmetReason,
  resolvePlayerItemDef,
} from './forge.js';
import {
  CROWD_FOLD_THRESHOLD,
  classifyNpcRoleGroup,
  formatAsciiMapBlock,
  formatRoomHeaderBlock,
  getVisibleNodeExits,
  getVisibleNodeNpcs,
} from './formatter.js';
import {
  computeApparentAge,
  computeExpGateForSkillLevel,
  computeFaceLevel,
  computeInhaleRecoveryCost,
  computeSingleSkillRealmIndex,
  computeSkillUpgradeThreshold,
  formatAgeDisplayText,
  formatAgelessAuraTag,
  formatApparentAgeTierLabel,
  formatCompactNumber,
  formatShichen,
  MORALS_MIDLINE,
} from './formulas.js';
import type {
  ActionCostTag,
  CharacterTextSheetVM,
  CombatTextDeckVM,
  ConfirmSpec,
  CycleOptionItem,
  DialogueChoiceVM,
  DialogueTextVM,
  EquippedGearEntryVM,
  FlyAnchorTextItem,
  InventoryTextVM,
  JournalTextVM,
  LiveResourceOverrides,
  ManualStudyActionVM,
  NpcForgeVM,
  NpcShopBuyItemVM,
  NpcShopPawnItemVM,
  NpcShopVM,
  NpcTextVM,
  RestMenuPreviewVM,
  RoomQuickExitItem,
  RoomQuickNpcItem,
  RoomQuickSummaryVM,
  SceneTextVM,
  SectAffinityHint,
  SkillTeacherHint,
  SkillTextItem,
  StatusHeaderVM,
  TeachableSkillBlockKind,
  TeachableSkillEvaluation,
  TextBlock,
} from './protocol-types.js';
import type { GameState, GearSlotKey, InnateStats, SkillSlotKey } from './state-types.js';
import { WEAPON_TYPE_LABELS_ZH, genderCodeToLabel, isNpcKilled } from './state-utils.js';
import { derivePlayerStats, resolvePerceivedNpcRealm } from './stats.js';

export function selectStatusHeader(state: GameState, reg: ContentRegistry): StatusHeaderVM {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const node = reg.getNode(state.currentNodeId);
  const locationText = node?.name ?? state.currentNodeId;
  const timeText = formatShichen(state.virtualTimeSec);
  const realmText = d.realmTitle;

  const showMp = p.maxmp > 0 || d.fullMp > 0;
  const injuredTag = p.maxhp < d.fullHp ? '(伤)' : '';
  const fpPlusTag = p.fpPlus > 0 ? `(+${p.fpPlus})` : '';
  const mpPlusTag = p.mpPlus > 0 ? `(+${p.mpPlus})` : '';

  // V11-W1-E-02: Each resource compacts independently at >= 10000 and ALWAYS preserves /max denominator.
  const hpText =
    p.maxhp >= 10000
      ? `血${formatCompactNumber(p.hp)}/${formatCompactNumber(p.maxhp)}${injuredTag}`
      : `血${p.hp}/${p.maxhp}${injuredTag}`;
  const fpText =
    p.maxfp >= 10000
      ? `内${formatCompactNumber(p.fp)}/${formatCompactNumber(p.maxfp)}${fpPlusTag}`
      : `内${p.fp}/${p.maxfp}${fpPlusTag}`;
  const mpText = showMp
    ? p.maxmp >= 10000
      ? `法${formatCompactNumber(p.mp)}/${formatCompactNumber(p.maxmp)}${mpPlusTag}`
      : `法${p.mp}/${p.maxmp}${mpPlusTag}`
    : undefined;

  const alerts: string[] = [];
  if (p.maxhp < d.fullHp) {
    alerts.push('内伤');
  }
  if (state.overflowStash.length > 0) {
    alerts.push('临时存放');
  }

  const vm: StatusHeaderVM = {
    locationText,
    timeText,
    realmText,
    hpText,
    fpText,
    alerts,
  };
  if (mpText !== undefined) {
    vm.mpText = mpText;
  }

  if (state.activeCombat) {
    const enemy = resolveCombatNpc(state, state.activeCombat.enemyId, reg);
    const enemyName = enemy?.name ?? state.activeCombat.enemyId;
    const selfParts = [hpText, fpText];
    if (mpText) selfParts.push(mpText);
    const enemyCompact =
      state.activeCombat.enemyMaxHp >= 10000
        ? `血${formatCompactNumber(state.activeCombat.enemyHp)}/${formatCompactNumber(state.activeCombat.enemyMaxHp)}`
        : `血${state.activeCombat.enemyHp}/${state.activeCombat.enemyMaxHp}`;
    vm.combatHeader = {
      selfLine: `己 ${selfParts.join(' ')}`,
      enemyLine: `敌(${enemyName}) ${enemyCompact}`,
    };
  }

  return vm;
}

export function formatCliStatusLine(state: GameState, reg: ContentRegistry): string {
  const h = selectStatusHeader(state, reg);
  const parts = [`【${h.locationText}】`, h.timeText, h.realmText, h.hpText, h.fpText];
  if (h.mpText) parts.push(h.mpText);
  if (h.alerts.length > 0) parts.push(`〔${h.alerts.join('/')}〕`);
  return parts.join(' | ');
}

export function selectRoomQuickSummary(state: GameState, reg: ContentRegistry): RoomQuickSummaryVM {
  const node = reg.getNode(state.currentNodeId);
  if (!node) {
    return {
      nodeId: state.currentNodeId,
      nodeName: state.currentNodeId,
      exits: [],
      npcs: [],
      backLink: null,
      shouldFoldExits: false,
      shouldFoldNpcs: false,
    };
  }

  const visibleExits = getVisibleNodeExits(state, node, reg);
  const exits: RoomQuickExitItem[] = visibleExits.map((ex) => {
    const enabled = evaluateCondition(state, ex.enable_condition, reg);
    const disabledReason = enabled ? undefined : formatUnmetReason(state, ex.enable_condition, reg);
    const item: RoomQuickExitItem = {
      dir: ex.dir,
      targetNodeId: ex.target,
      label: ex.label,
      enabled,
    };
    if (disabledReason) item.disabledReason = disabledReason;
    return item;
  });

  const visibleNpcs = getVisibleNodeNpcs(state, node, reg);
  const npcs: RoomQuickNpcItem[] = visibleNpcs.map((npc) => {
    const perceived = resolvePerceivedNpcRealm(state.player, npc, reg);
    const item: RoomQuickNpcItem = {
      npcId: npc.id,
      name: npc.name,
      realmName: perceived.displayLabel,
      realmKnown: perceived.known,
      threatLevel: perceived.threatLevel,
      killed: isNpcKilled(state, npc.id),
      roleGroup: classifyNpcRoleGroup(npc),
    };
    if (npc.title) item.title = npc.title;
    if (perceived.detailHint) item.realmHint = perceived.detailHint;
    return item;
  });

  const prevNode = state.previousNodeId ? reg.getNode(state.previousNodeId) : undefined;
  const backLink =
    state.previousNodeId && prevNode
      ? { targetNodeId: state.previousNodeId, label: `← 返回${prevNode.name}` }
      : null;

  return {
    nodeId: node.id,
    nodeName: node.name,
    exits,
    npcs,
    backLink,
    shouldFoldExits: exits.length > CROWD_FOLD_THRESHOLD,
    shouldFoldNpcs: npcs.length > CROWD_FOLD_THRESHOLD,
  };
}

export function selectSceneTextView(
  state: GameState,
  reg: ContentRegistry,
  options?: { forceFull?: boolean },
): SceneTextVM {
  const node = reg.getNode(state.currentNodeId);
  const quickSummary = selectRoomQuickSummary(state, reg);
  if (!node) {
    return {
      nodeId: state.currentNodeId,
      nodeName: state.currentNodeId,
      headerBlock: {
        id: `view_${state.eventSeq}`,
        seq: state.eventSeq,
        kind: 'room_header',
        spans: [{ kind: 'plain', text: `【${state.currentNodeId}】` }],
      },
      quickSummary,
    };
  }
  const brief = options?.forceFull ? false : state.config.briefMode === 'first_full_revisit_brief';
  const headerBlock = formatRoomHeaderBlock(
    { ...state, eventSeq: state.eventSeq },
    node,
    reg,
    { brief },
  );
  return {
    nodeId: node.id,
    nodeName: node.name,
    headerBlock,
    quickSummary,
  };
}

export function selectAsciiMap(
  state: GameState,
  reg: ContentRegistry,
  scope: 'region' | 'world' = 'region',
): TextBlock {
  return formatAsciiMapBlock({ ...state, eventSeq: state.eventSeq }, reg, scope);
}

export interface FlyEligibilityResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Single source of truth for light-foot fly eligibility ([ENG-V100-04]):
 * Used identically by `selectFlyAnchorsTextList` and `step({ type: 'FLY_TO_ANCHOR' })`.
 * - Requires visited node unlock (`state.visitedNodeIds.includes(nodeId)`).
 * - Permits takeoff from outdoor OR safe-zone indoor rooms (reduces town friction while keeping dangerous dungeons locked).
 */
export function evaluateFlyToAnchorEligibility(
  state: GameState,
  anchorId: string,
  reg: ContentRegistry,
): FlyEligibilityResult {
  const entry = reg.flyAnchorsById.get(anchorId);
  if (!entry) {
    return { allowed: false, reason: '未知的轻功速行地点' };
  }
  const { nodeId, anchor } = entry;
  if (!state.visitedNodeIds.includes(nodeId)) {
    return { allowed: false, reason: '尚未踏足该处，无法施展轻功速行' };
  }
  if (state.activeCombat) {
    return { allowed: false, reason: '战斗中无法施展轻功速行' };
  }
  const curNode = reg.getNode(state.currentNodeId);
  const canTakeOff = curNode?.outdoor === true || curNode?.safe_zone === true;
  if (!canTakeOff) {
    return { allowed: false, reason: '险境室内无处借力，须行至室外空旷处或安全区方可起飞' };
  }
  if (nodeId === state.currentNodeId) {
    return { allowed: false, reason: '你已身在此处' };
  }
  const derived = derivePlayerStats(state.player, reg);
  const dodgeEffLv = derived.slots.dodge.effectiveLevel;
  if (dodgeEffLv < anchor.min_dodge_efflv) {
    return {
      allowed: false,
      reason: `轻功修为需 ${anchor.min_dodge_efflv} 级（当前 ${dodgeEffLv} 级，练基本轻功并装配轻功身法可提升）`,
    };
  }
  if (state.player.maxfp < anchor.fp_cost) {
    return {
      allowed: false,
      reason: `内力上限需 ${anchor.fp_cost}（当前 ${state.player.maxfp}，需先学内功心法并打坐提上限）`,
    };
  }
  if (state.player.fp < anchor.fp_cost) {
    return {
      allowed: false,
      reason: `当前内力不足（需 ${anchor.fp_cost}，当前 ${state.player.fp}，可在休整中打坐回气或休息）`,
    };
  }
  return { allowed: true };
}

export function selectFlyAnchorsTextList(
  state: GameState,
  reg: ContentRegistry,
): FlyAnchorTextItem[] {
  const list: FlyAnchorTextItem[] = [];
  for (const entry of reg.flyAnchorsById.values()) {
    const { nodeId, anchor } = entry;
    if (!state.visitedNodeIds.includes(nodeId)) continue;
    const check = evaluateFlyToAnchorEligibility(state, anchor.anchor_id, reg);
    const regionName = reg.getRegionForNode(nodeId)?.region_name;

    const item: FlyAnchorTextItem = {
      anchorId: anchor.anchor_id,
      nodeId,
      label: anchor.label,
      ...(regionName ? { regionName } : {}),
      isCurrent: nodeId === state.currentNodeId,
      fpCost: anchor.fp_cost,
      minDodgeEffLv: anchor.min_dodge_efflv,
      enabled: check.allowed,
    };
    if (!check.allowed && check.reason) item.disabledReason = check.reason;
    list.push(item);
  }
  return list;
}

const EQUIP_STAT_LABELS: ReadonlyArray<
  readonly [keyof NonNullable<ItemDef['equip_stats']>, string]
> = [
  ['atk', '攻击'],
  ['pdef', '防御'],
  ['hit', '命中'],
  ['eva', '闪避'],
  ['str', '臂力'],
  ['agi', '敏捷'],
  ['int', '悟性'],
  ['bon', '根骨'],
  ['face', '容貌'],
];

function formatItemEquipStatsBrief(item: ItemDef): string {
  const es = item.equip_stats;
  if (!es) return '';
  const parts: string[] = [];
  for (const [key, label] of EQUIP_STAT_LABELS) {
    const val = es[key];
    if (val) parts.push(`${label}${val > 0 ? `+${val}` : String(val)}`);
  }
  return parts.join(' ');
}

function formatConsumableEffectBrief(item: ItemDef): string {
  if (!item.use_effects || item.use_effects.length === 0) return '';
  const parts: string[] = [];
  let healHpPct = 0;
  let healMaxHpPct = 0;
  let addHp = 0;
  let addMaxHp = 0;
  let addMaxFp = 0;
  let addFp = 0;
  let clearsPoisonOnly = false;
  let clearsOtherDebuff = false;

  for (const eff of item.use_effects) {
    if (eff.type === 'heal_pct') {
      if (eff.target === 'hp') healHpPct += eff.pct_of_full_hp;
      if (eff.target === 'maxhp') healMaxHpPct += eff.pct_of_full_hp;
    } else if (eff.type === 'add_stat' && eff.delta > 0) {
      if (eff.key === 'hp') addHp += eff.delta;
      if (eff.key === 'maxhp') addMaxHp += eff.delta;
      if (eff.key === 'maxfp') addMaxFp += eff.delta;
      if (eff.key === 'fp') addFp += eff.delta;
    } else if (eff.type === 'clear_combat_status') {
      const onlyPoison =
        eff.status === 'poison' ||
        (eff.statuses !== undefined && eff.statuses.length === 1 && eff.statuses[0] === 'poison');
      if (onlyPoison) {
        clearsPoisonOnly = true;
      } else {
        clearsOtherDebuff = true;
      }
    }
  }

  if (healMaxHpPct > 0 && healHpPct > 0) {
    parts.push(`疗内外伤${Math.round(healMaxHpPct * 100)}%`);
  } else {
    if (healMaxHpPct > 0) parts.push(`疗内伤${Math.round(healMaxHpPct * 100)}%`);
    if (healHpPct > 0) parts.push(`气血+${Math.round(healHpPct * 100)}%`);
  }
  if (addMaxHp > 0) parts.push(`疗内伤${addMaxHp}`);
  if (addHp > 0) parts.push(`气血+${addHp}`);
  if (addMaxFp > 0) parts.push(`内力上限+${addMaxFp}`);
  if (addFp > 0) parts.push(`内力+${addFp}`);
  if (clearsOtherDebuff) {
    parts.push('解负面');
  } else if (clearsPoisonOnly) {
    parts.push('解毒');
  }
  return parts.join(' ');
}

function formatShopItemEffectBrief(item: ItemDef): string {
  const equipBrief = formatItemEquipStatsBrief(item);
  if (equipBrief) return equipBrief;
  const useBrief = formatConsumableEffectBrief(item);
  if (useBrief) return useBrief;
  const firstClause = item.desc.split(/[，。！？]/)[0] ?? item.desc;
  return Array.from(firstClause).slice(0, 14).join('');
}

function buildNpcShopVM(
  state: GameState,
  npc: NpcDef,
  killed: boolean,
  reg: ContentRegistry,
): NpcShopVM | undefined {
  if (killed || !npc.shop) return undefined;
  const { mode, stock } = npc.shop;
  const canBuyMode = mode === 'buy' || mode === 'both';
  const canPawnSell = mode === 'pawn' || mode === 'both';

  const buyItems: NpcShopBuyItemVM[] = [];
  if (canBuyMode && stock) {
    for (const entry of stock) {
      const itemDef = reg.getItem(entry.item_id);
      if (!itemDef) continue;
      const unitPrice = entry.price ?? itemDef.price;
      let canBuy = true;
      let disabledReason: string | undefined;
      if (state.player.gold < unitPrice) {
        canBuy = false;
        disabledReason = '银两不足';
      } else if (!canFitInInventory(state, itemDef, 1, reg)) {
        canBuy = false;
        disabledReason = '背包已满';
      }
      const vmItem: NpcShopBuyItemVM = {
        itemId: itemDef.id,
        name: itemDef.name,
        effectBrief: formatShopItemEffectBrief(itemDef),
        unitPrice,
        stackable: itemDef.stackable,
        canBuy,
      };
      if (disabledReason) vmItem.disabledReason = disabledReason;
      buyItems.push(vmItem);
    }
  }

  const pawnItems: NpcShopPawnItemVM[] = [];
  if (canPawnSell) {
    const qtyByItem = new Map<string, number>();
    for (const invEntry of state.inventory) {
      if (invEntry.quantity <= 0) continue;
      qtyByItem.set(invEntry.itemId, (qtyByItem.get(invEntry.itemId) ?? 0) + invEntry.quantity);
    }
    for (const [itemId] of qtyByItem.entries()) {
      const itemDef = resolvePlayerItemDef(state.player, reg, itemId);
      if (!itemDef) continue;
      const pawnCheck = isItemPawnable(state, itemDef);
      if (!pawnCheck.ok || pawnCheck.availableQty <= 0) continue;
      pawnItems.push({
        itemId: itemDef.id,
        name: itemDef.name,
        quantity: pawnCheck.availableQty,
        unitSellPrice: computePawnSellPrice(itemDef.price, reg),
      });
    }
  }

  return {
    mode,
    buyItems,
    canPawnSell,
    pawnItems,
  };
}

function buildNpcForgeVM(
  state: GameState,
  npc: NpcDef,
  killed: boolean,
  reg: ContentRegistry,
): NpcForgeVM | undefined {
  if (killed || !npc.forge_smith) return undefined;
  const current = state.player.customWeapon ?? null;
  const pending = state.player.pendingCustomWeapon ?? null;
  const hasCustomWeapon = current !== null;
  const forgeCondMet = !npc.forge_condition || evaluateCondition(state, npc.forge_condition, reg);
  const forgeCondReason = forgeCondMet
    ? undefined
    : formatForgeConditionUnmetReason(state, npc.forge_condition, reg);

  let canForge = !hasCustomWeapon && state.activeCombat === null && forgeCondMet;
  let forgeDisabledReason: string | undefined;
  if (hasCustomWeapon) {
    canForge = false;
    forgeDisabledReason = '已有本命神兵，请改用重铸';
  } else if (state.activeCombat) {
    canForge = false;
    forgeDisabledReason = '战斗中无法铸兵';
  } else if (!forgeCondMet) {
    canForge = false;
    forgeDisabledReason = forgeCondReason;
  } else if (state.player.exp < FORGE_MIN_EXP) {
    canForge = false;
    forgeDisabledReason = `需实战经验 ≥ ${FORGE_MIN_EXP}（当前 ${state.player.exp}）`;
  } else if (state.player.gold < FORGE_BASE_GOLD_COST) {
    canForge = false;
    forgeDisabledReason = `需银两 ${FORGE_BASE_GOLD_COST} 两（现有 ${state.player.gold} 两）`;
  }

  const reforgeReq = computeReforgeRequirements(current?.reforgeCount ?? 0);
  let canReforge = hasCustomWeapon && pending === null && state.activeCombat === null && forgeCondMet;
  let reforgeDisabledReason: string | undefined;
  if (!hasCustomWeapon) {
    canReforge = false;
    reforgeDisabledReason = '请先初铸本命神兵';
  } else if (pending !== null) {
    canReforge = false;
    reforgeDisabledReason = '请先选择炉中待选新兵';
  } else if (state.activeCombat) {
    canReforge = false;
    reforgeDisabledReason = '战斗中无法重铸';
  } else if (!forgeCondMet) {
    canReforge = false;
    reforgeDisabledReason = forgeCondReason;
  } else if (state.player.exp < reforgeReq.minExp) {
    canReforge = false;
    reforgeDisabledReason = `需实战经验 ≥ ${reforgeReq.minExp}（当前 ${state.player.exp}）`;
  } else if (state.player.gold < reforgeReq.goldCost) {
    canReforge = false;
    reforgeDisabledReason = `需银两 ${reforgeReq.goldCost} 两（现有 ${state.player.gold} 两）`;
  }

  return {
    hasCustomWeapon,
    currentWeapon: current,
    pendingWeapon: pending,
    canForge,
    forgeMinExp: FORGE_MIN_EXP,
    forgeGoldCost: FORGE_BASE_GOLD_COST,
    ...(forgeDisabledReason ? { forgeDisabledReason } : {}),
    canReforge,
    reforgeMinExp: reforgeReq.minExp,
    reforgeGoldCost: reforgeReq.goldCost,
    ...(reforgeDisabledReason ? { reforgeDisabledReason } : {}),
  };
}

function applyLiveResourceOverrides(
  state: GameState,
  liveOverrides?: LiveResourceOverrides,
): { effectiveState: GameState; effExp: number; effPotential: number; effGold: number } {
  const effExp =
    liveOverrides?.exp !== undefined && Number.isFinite(liveOverrides.exp)
      ? Math.max(0, Math.floor(liveOverrides.exp))
      : state.player.exp;
  const effPotential =
    liveOverrides?.potential !== undefined && Number.isFinite(liveOverrides.potential)
      ? Math.max(0, Math.floor(liveOverrides.potential))
      : state.player.potential;
  const effGold =
    liveOverrides?.gold !== undefined && Number.isFinite(liveOverrides.gold)
      ? Math.max(0, Math.floor(liveOverrides.gold))
      : state.player.gold;

  if (
    effExp === state.player.exp &&
    effPotential === state.player.potential &&
    effGold === state.player.gold
  ) {
    return { effectiveState: state, effExp, effPotential, effGold };
  }

  return {
    effectiveState: {
      ...state,
      player: {
        ...state.player,
        exp: effExp,
        potential: effPotential,
        gold: effGold,
      },
    },
    effExp,
    effPotential,
    effGold,
  };
}

/**
 * Single source of truth for evaluating whether a teachable skill can currently be learned.
 * Shared by selectNpcTextSheet and selectNextStepHint; supports optional read-only liveOverrides
 * so live exp/pot idle previews unlock canLearn on the exact second a gate is crossed.
 */
export function evaluateTeachableSkill(
  state: GameState,
  teachEntry: TeachableSkillDef,
  reg: ContentRegistry,
  liveOverrides?: LiveResourceOverrides,
): TeachableSkillEvaluation {
  const { effectiveState, effExp, effPotential, effGold } = applyLiveResourceOverrides(
    state,
    liveOverrides,
  );
  const skillDef = reg.getSkill(teachEntry.skill_id);
  const learned = effectiveState.player.skills[teachEntry.skill_id];
  const currentLevel = learned?.level ?? 0;
  const globalMaxLevel = reg.balance.character.max_skill_level;
  const effectiveMaxLevel = Math.min(teachEntry.max_level, globalMaxLevel);
  const atMax = currentLevel >= effectiveMaxLevel;
  const nextLevel = atMax ? currentLevel : currentLevel + 1;
  const requiresExpGate = Boolean(skillDef && skillDef.slot_category !== 'knowledge');
  const expReq = !atMax && requiresExpGate ? computeExpGateForSkillLevel(currentLevel) : 0;
  const tuitionGoldCost =
    !atMax && skillDef ? computeLearnTuitionCost(effectiveState, skillDef, reg).goldCost : 0;

  let canLearn = true;
  let blockedBy: TeachableSkillBlockKind | null = null;
  let blockedReason: string | undefined;

  if (!skillDef) {
    canLearn = false;
    blockedBy = 'condition';
    blockedReason = '未知武学';
  } else if (teachEntry.condition && !evaluateCondition(effectiveState, teachEntry.condition, reg)) {
    canLearn = false;
    blockedBy = 'condition';
    blockedReason = formatUnmetReason(effectiveState, teachEntry.condition, reg) ?? '尚不满足请教条件';
  } else if (currentLevel >= teachEntry.max_level) {
    canLearn = false;
    blockedBy = 'max_level';
    blockedReason = `已达师父传授上限（${teachEntry.max_level} 级）`;
  } else if (currentLevel >= globalMaxLevel) {
    canLearn = false;
    blockedBy = 'max_level';
    blockedReason = `已满级（${globalMaxLevel} 级）`;
  } else if (
    !learned &&
    Object.keys(effectiveState.player.skills).length >= reg.balance.character.max_learned_skills
  ) {
    canLearn = false;
    blockedBy = 'max_learned_skills';
    blockedReason = `已学武功已达上限（${reg.balance.character.max_learned_skills} 门）`;
  } else if (effPotential < 1) {
    canLearn = false;
    blockedBy = 'potential';
    blockedReason = '潜能不足';
  } else if (requiresExpGate && effExp < expReq) {
    canLearn = false;
    blockedBy = 'exp';
    blockedReason = `实战经验需 ≥ ${expReq}`;
  } else if (tuitionGoldCost > 0 && effGold < tuitionGoldCost) {
    canLearn = false;
    blockedBy = 'gold';
    blockedReason = `学费需 ${tuitionGoldCost} 两（现有 ${effGold} 两）`;
  }

  const evaluation: TeachableSkillEvaluation = {
    skillId: teachEntry.skill_id,
    skillName: skillDef?.name ?? teachEntry.skill_id,
    currentLevel,
    nextLevel,
    maxLevel: teachEntry.max_level,
    expReq,
    tuitionGoldCost,
    canLearn,
    blockedBy,
  };
  if (blockedReason) evaluation.blockedReason = blockedReason;
  return evaluation;
}

export function selectNpcTextSheet(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
  liveOverrides?: LiveResourceOverrides,
): NpcTextVM | null {
  const { effectiveState, effExp, effPotential } = applyLiveResourceOverrides(state, liveOverrides);
  const npc = resolveCombatNpc(effectiveState, npcId, reg);
  if (!npc) return null;
  const killed = isNpcKilled(effectiveState, npcId);
  const perceived = resolvePerceivedNpcRealm(effectiveState.player, npc, reg);
  const duelConfirmSpec: ConfirmSpec | undefined =
    !perceived.known && perceived.duelWarning
      ? {
          warningText: perceived.duelWarning,
          confirmLabel: '仍要决斗',
          cancelLabel: '暂且作罢',
          cooldownMs: 400,
        }
      : undefined;

  const actions: NpcTextVM['actions'] = [];
  if (!killed) {
    if (npc.dialogue_root) {
      actions.push({ label: '交谈', command: { type: 'TALK_NPC', npcId: npc.id } });
    }
    if (effectiveState.config.npcCombatEntryMode === 'dual') {
      if (npc.can_spar !== false) {
        actions.push({ label: '切磋', command: { type: 'START_COMBAT', npcId: npc.id, mode: 'spar' } });
      }
      actions.push({
        label: '决斗',
        command: { type: 'START_COMBAT', npcId: npc.id, mode: 'duel' },
        ...(duelConfirmSpec ? { confirmSpec: duelConfirmSpec } : {}),
      });
    } else {
      actions.push({
        label: '战斗',
        command: { type: 'START_COMBAT', npcId: npc.id, mode: 'duel' },
        ...(duelConfirmSpec ? { confirmSpec: duelConfirmSpec } : {}),
      });
    }
    if (npc.bounty_board) {
      const elig = getBountyEligibility(effectiveState, npc, reg);
      if (elig.canClaim) {
        actions.push({
          label: '领赏',
          command: { type: 'CLAIM_BOUNTY', npcId: npc.id },
        });
      } else {
        actions.push({
          label: npc.bounty_board === 'righteous' ? '接悬赏' : '接暗榜',
          command: { type: 'ACCEPT_BOUNTY', npcId: npc.id },
          ...(!elig.canAccept && elig.disabledReason ? { disabledReason: elig.disabledReason } : {}),
        });
      }
    }
  }

  let blockedByExpMinReq: number | null = null;
  const teachableSkills: NpcTextVM['teachableSkills'] = killed
    ? []
    : npc.teachable_skills.map((t) => {
        const ev = evaluateTeachableSkill(effectiveState, t, reg);
        if (ev.blockedBy === 'exp') {
          if (blockedByExpMinReq === null || ev.expReq < blockedByExpMinReq) {
            blockedByExpMinReq = ev.expReq;
          }
        }
        const item: NpcTextVM['teachableSkills'][number] = {
          skillId: ev.skillId,
          skillName: ev.skillName,
          currentLevel: ev.currentLevel,
          maxLevel: ev.maxLevel,
          nextLevel: ev.nextLevel,
          expReq: ev.expReq,
          tuitionGoldCost: ev.tuitionGoldCost,
          canLearn: ev.canLearn,
          blockedBy: ev.blockedBy,
        };
        if (ev.blockedReason) item.disabledReason = ev.blockedReason;
        return item;
      });

  const shop = buildNpcShopVM(effectiveState, npc, killed, reg);
  const forge = buildNpcForgeVM(effectiveState, npc, killed, reg);
  const vm: NpcTextVM = {
    npcId: npc.id,
    name: npc.name,
    alignment: npc.alignment,
    realmName: perceived.displayLabel,
    realmKnown: perceived.known,
    threatLevel: perceived.threatLevel,
    lookDesc: killed ? `【${npc.name}】已倒地不起。` : npc.look_desc,
    killed,
    actions,
    teachableSkills,
    effectiveExp: effExp,
    effectivePotential: effPotential,
    blockedByExpMinReq,
  };
  if (npc.title) vm.title = npc.title;
  if (perceived.detailHint) vm.realmHint = perceived.detailHint;
  if (shop) vm.shop = shop;
  if (forge) vm.forge = forge;
  if (npc.bounty_board && !killed) vm.bountyBoard = npc.bounty_board;
  return vm;
}

export function selectDialogueTextFrame(
  state: GameState,
  reg: ContentRegistry,
): DialogueTextVM | null {
  const active = state.activeDialogue;
  if (!active) return null;
  const dlg = reg.getDialogue(active.dialogueId);
  const npc = reg.getNpc(active.npcId);
  if (!dlg || !npc) return null;

  const node = dlg.nodes[active.nodeId];
  if (!node) return null;

  const filteredLines = node.lines.filter((line) => evaluateCondition(state, line.condition, reg));
  const clampedIndex = Math.min(active.lineIndex, Math.max(0, filteredLines.length - 1));
  const visibleLines = filteredLines
    .slice(0, clampedIndex + 1)
    .map((line) => (line.speaker_name ? `${line.speaker_name}：「${line.text}」` : line.text));
  const hasMoreLines = clampedIndex + 1 < filteredLines.length;

  const choices: DialogueChoiceVM[] = [];
  if (!hasMoreLines) {
    for (const ch of node.choices) {
      if (!evaluateCondition(state, ch.visibility_condition, reg)) continue;
      const enabled = evaluateCondition(state, ch.enable_condition, reg);
      const explanations = explainConditions(state, ch.enable_condition, reg);
      const disabledReason = enabled ? undefined : formatUnmetReason(state, ch.enable_condition, reg);

      const vmChoice: DialogueChoiceVM = {
        choiceId: ch.id,
        label: ch.label,
        enabled,
        explanations,
        command: { type: 'CHOOSE_DIALOGUE', choiceId: ch.id },
      };
      if (disabledReason) vmChoice.disabledReason = disabledReason;
      if (ch.requires_confirm) {
        const spec: ConfirmSpec = {
          warningText: ch.confirm_warning ?? `是否确认执行【${ch.label}】？此决定影响深远。`,
          confirmLabel: ch.confirm_label ?? '确认',
          cancelLabel: ch.cancel_label ?? '取消',
          cooldownMs: 400,
        };
        vmChoice.confirmSpec = spec;
      }
      choices.push(vmChoice);
    }
  }

  const vm: DialogueTextVM = {
    dialogueId: dlg.id,
    nodeId: active.nodeId,
    npcId: npc.id,
    speakerName: npc.name,
    lookDesc: npc.look_desc,
    visibleLines,
    hasMoreLines,
    choices,
  };
  if (npc.title) vm.speakerTitle = npc.title;
  return vm;
}

function buildEnergyPlusCycle(
  currentValue: number,
  maxAllowed: number,
  commandType: 'SET_FP_PLUS' | 'SET_MP_PLUS',
  prefix: string,
): { currentLabel: string; currentValue: number; options: CycleOptionItem[] } {
  const safeMax = Math.max(0, Math.floor(maxAllowed));
  const rawSteps = [
    0,
    Math.floor(safeMax / 3),
    Math.floor((safeMax * 2) / 3),
    safeMax,
  ];
  const uniqueSteps: number[] = [];
  for (const s of rawSteps) {
    if (!uniqueSteps.includes(s)) uniqueSteps.push(s);
  }
  const options: CycleOptionItem[] = uniqueSteps.slice(0, 4).map((val) => ({
    label: val === 0 ? `${prefix}0` : `${prefix}+${val}`,
    value: val,
    command: commandType === 'SET_FP_PLUS'
      ? { type: 'SET_FP_PLUS', value: val }
      : { type: 'SET_MP_PLUS', value: val },
  }));

  return {
    currentLabel: currentValue === 0 ? `${prefix}0` : `${prefix}+${currentValue}`,
    currentValue,
    options,
  };
}

export function selectCombatTextDeck(
  state: GameState,
  reg: ContentRegistry,
): CombatTextDeckVM | null {
  const c = state.activeCombat;
  if (!c) return null;
  const npc = resolveCombatNpc(state, c.enemyId, reg);
  if (!npc) return null;

  const isBalanced = state.config.combatFreeActionMode === 'balanced';
  const inhaleCostTag: ActionCostTag = isBalanced ? '耗合' : '·免';
  const itemCostTag: ActionCostTag = isBalanced ? '·限1' : '·免';
  const switchCostTag: ActionCostTag = '·免';

  const d = derivePlayerStats(state.player, reg);
  const availableActives = collectPlayerCombatActives(state, reg);
  const specials: CombatTextDeckVM['specials'] = [];

  for (const { skill, move, blockedByDisarm } of availableActives) {
    const learnedLv = state.player.skills[skill.id]?.level ?? 0;
    let enabled = true;
    let disabledReason: string | undefined;
    const cd = Math.max(0, c.playerCooldowns[move.id] ?? 0);

    if (blockedByDisarm) {
      enabled = false;
      disabledReason = '已缴械（战后自动取回）';
    } else if (c.playerStunRounds > 0) {
      enabled = false;
      disabledReason = '定身中';
    } else if (learnedLv < move.unlock_level) {
      enabled = false;
      disabledReason = `需${move.unlock_level}级`;
    } else if (cd > 0) {
      enabled = false;
      disabledReason = `冷却${cd}合`;
    } else if (state.player.fp < move.fp_cost) {
      enabled = false;
      disabledReason = `内力需${move.fp_cost}`;
    }

    const item: CombatTextDeckVM['specials'][number] = {
      activeId: move.id,
      name: move.name,
      skillName: skill.name,
      desc: move.desc,
      unlockLevel: move.unlock_level,
      cooldownRounds: move.cooldown_rounds,
      cooldownLeft: cd,
      costTag: move.consumes_turn ? '耗合' : '·免',
      fpCost: move.fp_cost,
      selfStunRounds: move.self_stun_rounds,
      enabled,
      command: { type: 'COMBAT_SPECIAL', activeId: move.id },
    };
    if (disabledReason) item.disabledReason = disabledReason;
    specials.push(item);
  }

  const inhaleBlockedByStun = isBalanced && c.playerStunRounds > 0;
  const inhaleEnabled = !inhaleBlockedByStun && state.player.hp < state.player.maxhp && state.player.fp > 0;
  const inhaleDisabledReason = inhaleBlockedByStun
    ? '定身中'
    : state.player.hp >= state.player.maxhp
      ? '外伤已满'
      : state.player.fp <= 0
        ? '内力不足'
        : undefined;

  const isSpar = c.mode === 'spar';
  const fleeBlockedByStun = !isSpar && c.playerStunRounds > 0;
  const fleeEnabled = isSpar || (!npc.is_boss && !fleeBlockedByStun);
  const fleeDisabledReason = isSpar
    ? undefined
    : npc.is_boss
      ? 'Boss战不可逃跑'
      : fleeBlockedByStun
        ? '定身中'
        : undefined;

  const maxFpPlus = Math.min(state.player.maxfp, Math.floor(d.slots.force.effectiveLevel / 2));
  const fpPlusCycle = buildEnergyPlusCycle(state.player.fpPlus, maxFpPlus, 'SET_FP_PLUS', '加力');

  const deck: CombatTextDeckVM = {
    enemyId: npc.id,
    enemyName: npc.name,
    mode: c.mode,
    phase: c.phase,
    round: c.round,
    playerStunRounds: c.playerStunRounds,
    enemyStunRounds: c.enemyStunRounds,
    attackAction: {
      label: c.playerStunRounds > 0 ? '跳过本合' : '普攻',
      costTag: '耗合',
      command: { type: 'COMBAT_ATTACK' },
    },
    specials,
    inhaleAction: {
      label: '吸气',
      costTag: inhaleCostTag,
      enabled: inhaleEnabled,
      command: { type: 'COMBAT_INHALE' },
      ...(inhaleDisabledReason ? { disabledReason: inhaleDisabledReason } : {}),
    },
    itemActionCostTag: itemCostTag,
    switchActionCostTag: switchCostTag,
    fleeAction: {
      label: isSpar ? '收手' : '逃跑',
      costTag: '耗合',
      enabled: fleeEnabled,
      command: { type: 'COMBAT_FLEE' },
      ...(fleeDisabledReason ? { disabledReason: fleeDisabledReason } : {}),
    },
    fpPlusCycle,
  };

  if (c.phase === 'post_combat_choice') {
    deck.postCombatChoices = buildPostCombatChoiceBlock({ ...state, eventSeq: state.eventSeq }, npc);
  }

  return deck;
}

export function selectCharacterTextSheet(
  state: GameState,
  reg: ContentRegistry,
): CharacterTextSheetVM {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const sectName = p.sectId
    ? (reg.getSectMeta(p.sectId)?.name ?? p.sectId)
    : reg.naming.unaffiliated_title;
  const teacherId = p.teacherId ?? null;
  const teacherName = teacherId ? (reg.getNpc(teacherId)?.name ?? teacherId) : null;

  const moralsLabel =
    p.morals >= 160
      ? '侠肝义胆'
      : p.morals >= MORALS_MIDLINE
        ? '行侠仗义'
        : p.morals >= 100
          ? '亦正亦邪'
          : '心狠手辣';
  const moralsHint =
    p.morals >= 160
      ? '官府悬赏赏银 +15%'
      : p.morals >= MORALS_MIDLINE
        ? '可接正道悬赏'
        : p.morals >= 100
          ? '可接暗榜悬赏'
          : '魔道恶名，可接暗榜悬赏';

  const nextRealmName =
    d.realmIndex + 1 < reg.realmTitles.length
      ? reg.getRealmTitle(d.realmIndex + 1)
      : null;
  const nextRealmMinScore =
    nextRealmName !== null
      ? (reg.realms.realms[d.realmIndex + 1]?.min_score ?? (d.realmIndex + 1) * 5)
      : null;

  const hitWeightLabel = reg.realms.force_levels[d.hitWeightIndex] ?? '极轻';

  // Coordinate Huajian face-passive with youthfulness without altering baseline when facePassiveBonus === 0
  const effectiveAgeRealm =
    d.facePassiveBonus > 0 ? Math.min(43, d.realmIndex + d.facePassiveBonus) : d.realmIndex;
  const apparentAge = computeApparentAge(p.age, effectiveAgeRealm);
  const apparentAgeLabel = formatApparentAgeTierLabel(apparentAge);
  const agelessTag = formatAgelessAuraTag(p.age, apparentAge, effectiveAgeRealm);
  const ageDisplayText = formatAgeDisplayText(p.age, effectiveAgeRealm);

  const faceInfo = computeFaceLevel(d.face, p.age);
  const faceLabel = faceInfo.isChild
    ? reg.realms.appearance.youth_desc
    : (reg.realms.appearance.tiers[faceInfo.level] ?? reg.realms.appearance.tiers[0] ?? '相貌平平');

  const injuryPct = Math.round((p.maxhp * 100) / Math.max(1, d.fullHp));

  return {
    name: p.name,
    genderLabel: genderCodeToLabel(p.gender),
    age: p.age,
    apparentAge,
    apparentAgeLabel,
    agelessTag,
    ageDisplayText,
    sectName,
    sectId: p.sectId,
    teacherId,
    teacherName,
    sectPassives: [...d.passiveSummaries],
    moralsHint,
    morals: p.morals,
    moralsLabel,
    realmIndex: d.realmIndex,
    realmName: d.realmTitle,
    nextRealmName,
    realmScore: d.compositeRealmScore,
    nextRealmMinScore,
    hitWeightLabel,
    faceLabel,
    hp: p.hp,
    maxhp: p.maxhp,
    fullHp: d.fullHp,
    injuryPct,
    fp: p.fp,
    maxfp: p.maxfp,
    fullFp: d.fullFp,
    mp: p.mp,
    maxmp: p.maxmp,
    fullMp: d.fullMp,
    food: p.food,
    maxFood: d.maxFood,
    water: p.water,
    maxWater: d.maxWater,
    exp: p.exp,
    potential: p.potential,
    gold: p.gold,
    innate: {
      str: p.baseStr,
      agi: p.baseAgi,
      int: p.baseInt,
      bon: p.baseBon,
      fac: p.baseFac,
      luc: p.baseLuc,
    },
    derived: {
      str: d.str,
      agi: d.agi,
      int: d.int,
      bon: d.bon,
      atk: d.atk,
      pdef: d.pdef,
      hit: d.hit,
      eva: d.eva,
    },
  };
}

export function selectSkillsTextList(
  state: GameState,
  reg: ContentRegistry,
  liveOverrides?: LiveResourceOverrides,
): SkillTextItem[] {
  const { effectiveState, effExp, effPotential } = applyLiveResourceOverrides(state, liveOverrides);
  const p = effectiveState.player;
  const d = derivePlayerStats(p, reg);
  const items: SkillTextItem[] = [];
  const maxSkillLevel = reg.balance.character.max_skill_level;

  // Pre-index living visible teachers per skill for O(1) teacherHint lookup
  const teachersBySkill = new Map<
    string,
    Array<{ node: NodeDef; npc: NpcDef; teachEntry: TeachableSkillDef }>
  >();
  for (const node of reg.nodes) {
    for (const npcId of node.npcs) {
      if (isNpcKilled(effectiveState, npcId)) continue;
      const npc = reg.getNpc(npcId);
      if (!npc || !evaluateCondition(effectiveState, npc.spawn_condition, reg)) continue;
      for (const teachEntry of npc.teachable_skills) {
        let arr = teachersBySkill.get(teachEntry.skill_id);
        if (!arr) {
          arr = [];
          teachersBySkill.set(teachEntry.skill_id, arr);
        }
        arr.push({ node, npc, teachEntry });
      }
    }
  }

  const visitedSet = new Set(effectiveState.visitedNodeIds);

  const resolveBestTeacherHint = (skillId: string): SkillTeacherHint | undefined => {
    const candidates = teachersBySkill.get(skillId);
    if (!candidates || candidates.length === 0) return undefined;

    let bestScore = -1;
    let bestHint: SkillTeacherHint | undefined;

    for (const { node, npc, teachEntry } of candidates) {
      const ev = evaluateTeachableSkill(effectiveState, teachEntry, reg);
      const inCurrentRoom = node.id === effectiveState.currentNodeId;
      const openBlock = ev.blockedBy !== 'condition' && ev.blockedBy !== 'max_level';
      const baseTier = ev.canLearn
        ? inCurrentRoom
          ? 500
          : 300
        : openBlock
          ? inCurrentRoom
            ? 400
            : 200
          : ev.blockedBy === 'max_level'
            ? inCurrentRoom
              ? 120
              : 80
            : inCurrentRoom
              ? 60
              : 20;
      const score =
        baseTier +
        (p.teacherId === npc.id ? 25 : 0) +
        (visitedSet.has(node.id) ? 10 : 0) +
        Math.min(9, Math.floor(teachEntry.max_level / 30));

      if (score > bestScore) {
        bestScore = score;
        const canLearnNow = inCurrentRoom && ev.canLearn;
        const blockedReason = canLearnNow || (!inCurrentRoom && ev.canLearn) ? undefined : ev.blockedReason;
        bestHint = {
          npcId: npc.id,
          npcName: npc.name,
          nodeName: node.name,
          inCurrentRoom,
          canLearnNow,
          ...(blockedReason ? { blockedReason } : {}),
        };
      }
    }

    return bestHint;
  };

  for (const [skillId, learned] of Object.entries(p.skills)) {
    const def = reg.getSkill(skillId);
    if (!def) continue;

    let equippedSlot: SkillSlotKey | null = null;
    for (const slot of Object.keys(p.equippedSkills) as SkillSlotKey[]) {
      if (p.equippedSkills[slot] === skillId) {
        equippedSlot = slot;
        break;
      }
    }

    const reqBasicDef = def.required_basic ? reg.getSkill(def.required_basic) : undefined;
    const reqBasicLv = def.required_basic ? (p.skills[def.required_basic]?.level ?? 0) : 0;
    const requiredBasicName = def.required_basic ? (reqBasicDef?.name ?? def.required_basic) : undefined;
    const effectiveLevel = def.is_basic
      ? Math.floor(learned.level / 2)
      : Math.floor(reqBasicLv / 2) + learned.level;

    let mismatchWarning: string | undefined;
    if (equippedSlot) {
      mismatchWarning = d.slots[equippedSlot].mismatchWarning;
    }

    const allowPractice = def.practice_constraints.allow_practice && !def.is_basic;
    const expRequired = computeExpGateForSkillLevel(learned.level);

    // Hard-cap-first priority: max level -> capped by required basic skill -> combat exp gate
    let hardBlockedReason: string | undefined;
    if (learned.level >= maxSkillLevel) {
      hardBlockedReason = '已满级';
    } else if (allowPractice && def.required_basic && learned.level >= reqBasicLv) {
      hardBlockedReason = `已追平【${requiredBasicName}】（${reqBasicLv}级），请先升${requiredBasicName}`;
    } else if (def.slot_category !== 'knowledge' && effExp < expRequired) {
      hardBlockedReason = `需实战经验 ≥ ${expRequired}（当前 ${effExp}）`;
    }

    let canPractice = true;
    let practiceBlockedReason: string | undefined;
    if (!allowPractice) {
      canPractice = false;
      practiceBlockedReason = '需找师父学';
    } else if (hardBlockedReason) {
      canPractice = false;
      practiceBlockedReason = hardBlockedReason;
    } else if (def.practice_constraints.require_no_internal_injury && p.maxhp < d.fullHp) {
      canPractice = false;
      practiceBlockedReason = '有内伤，请先疗伤';
    } else if (def.slot_category === 'weapon' && (!d.hasWeapon || d.weaponType !== def.weapon_type)) {
      const wLabel = def.weapon_type ? (WEAPON_TYPE_LABELS_ZH[def.weapon_type] ?? '对应') : '对应';
      canPractice = false;
      practiceBlockedReason = `缺${wLabel}类兵器`;
    } else if (p.maxfp < effectiveLevel * def.practice_constraints.require_maxfp_ratio) {
      const reqMaxFp = effectiveLevel * def.practice_constraints.require_maxfp_ratio;
      canPractice = false;
      practiceBlockedReason = `内力上限需 ≥ ${reqMaxFp}`;
    }

    let canStudyPot = true;
    let studyPotBlockedReason: string | undefined;
    if (!allowPractice) {
      canStudyPot = false;
      studyPotBlockedReason = '需找师父学';
    } else if (learned.level < 1) {
      canStudyPot = false;
      studyPotBlockedReason = '尚未入门';
    } else if (hardBlockedReason) {
      canStudyPot = false;
      studyPotBlockedReason = hardBlockedReason;
    } else if (effPotential < 1) {
      canStudyPot = false;
      studyPotBlockedReason = '潜能不足';
    }

    const teacherHint = resolveBestTeacherHint(skillId);

    const item: SkillTextItem = {
      skillId,
      name: def.name,
      slotCategory: def.slot_category,
      weaponType: def.weapon_type ?? null,
      level: learned.level,
      progress: learned.progress,
      nextThreshold: computeSkillUpgradeThreshold(learned.level),
      effectiveLevel,
      singleRealmName: reg.getRealmTitle(computeSingleSkillRealmIndex(learned.level)),
      equippedSlot,
      isBasic: def.is_basic,
      allowPractice,
      canPractice,
      canStudyPot,
    };
    if (requiredBasicName !== undefined) {
      item.requiredBasicName = requiredBasicName;
      item.requiredBasicLevel = reqBasicLv;
    }
    if (mismatchWarning) item.mismatchWarning = mismatchWarning;
    if (practiceBlockedReason) item.practiceBlockedReason = practiceBlockedReason;
    if (studyPotBlockedReason) item.studyPotBlockedReason = studyPotBlockedReason;
    if (hardBlockedReason) item.hardBlockedReason = hardBlockedReason;
    if (teacherHint) item.teacherHint = teacherHint;
    const martialActives = def.actives.filter((a) => a.kind === 'martial');
    if (martialActives.length > 0) {
      item.actives = martialActives.map((a) => ({
        id: a.id,
        name: a.name,
        fpCost: a.fp_cost,
        cooldownRounds: a.cooldown_rounds,
        unlockLevel: a.unlock_level,
        unlocked: learned.level >= a.unlock_level,
      }));
    }
    items.push(item);
  }

  return items;
}

export function previewEquipTextDiff(
  state: GameState,
  itemId: string,
  reg: ContentRegistry,
): string[] {
  const item = resolvePlayerItemDef(state.player, reg, itemId);
  if (!item?.equip_slot) return [];
  const slot = item.equip_slot;
  const currentId = state.player.equippedGear[slot];
  if (currentId === itemId) return ['已装备（点击可卸下）'];

  const curItem = currentId ? resolvePlayerItemDef(state.player, reg, currentId) : undefined;
  const nextStats = item.equip_stats ?? {};
  const curStats = curItem?.equip_stats ?? {};

  const diffs: string[] = [];
  for (const [key, label] of EQUIP_STAT_LABELS) {
    const delta = (nextStats[key] ?? 0) - (curStats[key] ?? 0);
    if (delta !== 0) {
      diffs.push(`${label} ${delta > 0 ? `+${delta}` : String(delta)}`);
    }
  }
  return diffs;
}

const GEAR_SLOT_LABELS_ZH: ReadonlyArray<readonly [GearSlotKey, string]> = [
  ['weapon', '兵器'],
  ['clothes', '衣袍'],
  ['vest', '内甲'],
  ['accessory', '饰物'],
  ['shoes', '鞋履'],
  ['belt', '腰带'],
  ['cloak', '披风'],
  ['rod', '钓具'],
];

export function selectInventoryTextList(
  state: GameState,
  reg: ContentRegistry,
  liveOverrides?: LiveResourceOverrides,
): InventoryTextVM {
  const { effectiveState, effExp, effPotential } = applyLiveResourceOverrides(state, liveOverrides);
  const equippedSet = new Set(
    Object.values(effectiveState.player.equippedGear).filter((v): v is string => v !== null),
  );
  const litSkill = findLiteracySkillDef(reg);
  const curLit = litSkill ? (effectiveState.player.skills[litSkill.id]?.level ?? 0) : 0;
  const litLoc = litSkill ? findSkillTeacherLocation(effectiveState, litSkill.id, reg) : null;
  const litWhereHint = litLoc ? `，可去${litLoc.nodeName}找${litLoc.npcName}学习` : '';
  const isUnaffiliated =
    effectiveState.player.sectId === null ||
    effectiveState.player.sectId === reg.naming.unaffiliated_sect_id;

  // [ENG-V100-03] Unified equipped gear entries resolved through resolvePlayerItemDef (covers custom_weapon_player)
  const equippedEntries: EquippedGearEntryVM[] = [];
  for (const [slot, label] of GEAR_SLOT_LABELS_ZH) {
    const itemId = effectiveState.player.equippedGear[slot];
    if (!itemId) continue;
    const def = resolvePlayerItemDef(effectiveState.player, reg, itemId);
    if (!def) continue;
    equippedEntries.push({ slot, label, itemId, name: def.name });
  }

  const items = effectiveState.inventory.map((entry) => {
    const def = resolvePlayerItemDef(effectiveState.player, reg, entry.itemId);
    const equipped = equippedSet.has(entry.itemId);
    const diff = def?.equip_slot ? previewEquipTextDiff(effectiveState, entry.itemId, reg) : undefined;
    const equipStatsBrief = def ? formatItemEquipStatsBrief(def) : '';
    const effectBrief = def && !def.equip_slot ? formatConsumableEffectBrief(def) : '';

    let manualActions: ManualStudyActionVM[] | undefined;
    if (def?.manual_skills && def.manual_skills.length > 0) {
      manualActions = def.manual_skills.map((ms) => {
        const sk = reg.getSkill(ms.skill_id);
        const currentLevel = effectiveState.player.skills[ms.skill_id]?.level ?? 0;
        const minLit = Math.max(1, ms.min_literacy ?? 1);
        let canStudy = effectiveState.activeCombat === null;
        let disabledReason: string | undefined;

        if (effectiveState.activeCombat) {
          canStudy = false;
          disabledReason = '战中不可研读';
        } else if (curLit < minLit) {
          canStudy = false;
          disabledReason = `需${litSkill?.name ?? '读书识字'} ${minLit} 级（当前 ${curLit} 级${litWhereHint}）`;
        } else if (ms.condition && !evaluateCondition(effectiveState, ms.condition, reg)) {
          canStudy = false;
          disabledReason = formatUnmetReason(effectiveState, ms.condition, reg) ?? '条件未达';
        } else if (currentLevel >= ms.max_level) {
          canStudy = false;
          disabledReason = `已研至上限（${ms.max_level} 级）`;
        } else if (effPotential < 1) {
          canStudy = false;
          disabledReason = '潜能不足';
        } else if (sk && sk.slot_category !== 'knowledge') {
          const expReq = computeExpGateForSkillLevel(currentLevel);
          if (effExp < expReq) {
            canStudy = false;
            disabledReason = `需实战经验 ≥ ${expReq}`;
          }
        }

        const act: ManualStudyActionVM = {
          itemId: entry.itemId,
          skillId: ms.skill_id,
          skillName: sk?.name ?? ms.skill_id,
          currentLevel,
          maxLevel: ms.max_level,
          canStudy,
          willJoinFreePractitioner: isUnaffiliated,
        };
        if (disabledReason) act.disabledReason = disabledReason;
        return act;
      });
    }

    const row: InventoryTextVM['items'][number] = {
      itemId: entry.itemId,
      name: def?.name ?? entry.itemId,
      type: def?.type ?? 'misc',
      quantity: entry.quantity,
      desc: def?.desc ?? '',
      equipped,
      droppable: def ? def.droppable && !def.key_item : false,
      usableInCombat: def?.usable_in_combat ?? false,
      usableOutOfCombat: def?.usable_out_of_combat ?? false,
      equippable: Boolean(def?.equip_slot),
    };
    if (diff && diff.length > 0) row.equipDiff = diff;
    if (equipStatsBrief) row.equipStatsBrief = equipStatsBrief;
    if (effectBrief) row.effectBrief = effectBrief;
    if (manualActions && manualActions.length > 0) row.manualActions = manualActions;
    return row;
  });

  const keyCollectibles = state.keyCollectibles.map((id) => {
    const def = reg.getItem(id);
    return {
      itemId: id,
      name: def?.name ?? id,
      desc: def?.desc ?? '',
    };
  });

  const overflowStash = state.overflowStash.map((entry) => {
    const def = resolvePlayerItemDef(state.player, reg, entry.itemId);
    return {
      itemId: entry.itemId,
      name: def?.name ?? entry.itemId,
      quantity: entry.quantity,
    };
  });

  return {
    capacity: reg.balance.character.max_inventory_slots,
    usedSlots: state.inventory.length,
    equippedEntries,
    items,
    keyCollectibles,
    overflowStash,
  };
}

export function selectJournalTextList(state: GameState): JournalTextVM {
  return {
    rumors: state.rumors.map((r) => (r.status === 'resolved' ? `【已结】${r.text}` : r.text)),
    recentLogs: [...state.recentLogs],
    visitedCount: state.visitedNodeIds.length,
    activeBounty: state.activeBounty ?? null,
    completedEndings: [...(state.completedEndings ?? [])],
  };
}

/**
 * 100% data-driven sect affinity hints read from reg.sectsMeta (zero hardcoded sect IDs!).
 */
export function selectSectAffinityHints(
  innateStats: InnateStats,
  reg: ContentRegistry,
): SectAffinityHint[] {
  const hints: SectAffinityHint[] = [];

  for (const sect of reg.sectsMeta) {
    const rules = sect.affinity_rules;
    let metCount = 0;
    for (const rule of rules) {
      const val = innateStats[rule.stat];
      if (compareValues(val, rule.op, rule.value)) {
        metCount += 1;
      }
    }

    let fit: SectAffinityHint['fit'];
    let hint: string;
    if (rules.length === 0 || metCount === rules.length) {
      fit = 'ideal';
      hint = sect.affinity_hint;
    } else if (sect.hard_innate_gate) {
      fit = 'mismatch';
      hint = sect.gate_warning_hint ?? sect.affinity_hint;
    } else if (metCount > 0) {
      fit = 'possible';
      hint = sect.affinity_hint;
    } else {
      fit = 'mismatch';
      hint = sect.gate_warning_hint ?? sect.affinity_hint;
    }

    hints.push({
      sectId: sect.id,
      sectName: sect.name,
      fit,
      hint,
    });
  }

  return hints;
}

/**
 * Single-source-of-truth preview VM for rest/cultivation commands
 * (一键调息 / 三态打坐 / 宿歇 / 周天速率) consumed by mobile-web & CLI.
 */
export function selectRestMenuPreview(
  state: GameState,
  reg: ContentRegistry,
): RestMenuPreviewVM {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const cfg = reg.balance.cultivation;
  const inCombat = state.activeCombat !== null;
  const forceSlot = d.slots.force;
  const hasActiveSectForce = Boolean(
    forceSlot.activeSkill && !forceSlot.activeSkill.is_basic && forceSlot.specialLevel > 0,
  );
  const activeForceName = hasActiveSectForce ? (forceSlot.activeSkill?.name ?? null) : null;
  const curNode = reg.getNode(state.currentNodeId);
  const spot = curNode?.rest_spot ?? null;
  const cooldownRemainingSec = Math.max(0, (state.restCooldownUntilSec ?? 0) - state.virtualTimeSec);
  const isSafeZone = curNode?.safe_zone === true;
  const hasInternalInjury = p.maxhp < d.fullHp;

  // 1) Inhale (RECOVER_HP)
  const missingHp = Math.max(0, p.maxhp - p.hp);
  const fullInhaleCost = missingHp > 0 ? computeInhaleRecoveryCost(missingHp, forceSlot.effectiveLevel) : 0;
  let inhaleFpCost = 0;
  let inhaleRecoveredHp = 0;
  let inhalePartial = false;
  let inhaleEnabled = false;
  let inhaleDisabledReason: string | undefined;

  if (inCombat) {
    inhaleDisabledReason = '请使用战内吸气';
  } else if (missingHp <= 0) {
    inhaleDisabledReason = hasInternalInjury ? '外伤已满（内伤请疗伤或服药）' : '气血充盈';
  } else if (p.fp <= 0) {
    inhaleDisabledReason = '内力不足';
  } else {
    inhaleEnabled = true;
    if (p.fp >= fullInhaleCost) {
      inhaleFpCost = fullInhaleCost;
      inhaleRecoveredHp = missingHp;
    } else {
      inhalePartial = true;
      inhaleFpCost = p.fp;
      inhaleRecoveredHp = Math.max(
        1,
        Math.min(missingHp, Math.floor((missingHp * p.fp) / Math.max(1, fullInhaleCost))),
      );
    }
  }

  // 2) Heal internal injury (HEAL_INJURY)
  const fpKfLv = forceSlot.effectiveLevel;
  const estimatedRecover = Math.min(Math.max(0, d.fullHp - p.maxhp), 10 + Math.floor(fpKfLv / 5));
  let healEnabled = false;
  let healDisabledReason: string | undefined;
  if (inCombat) {
    healDisabledReason = '战中不可运功疗伤';
  } else if (!hasInternalInjury) {
    healDisabledReason = '无内伤';
  } else if (fpKfLv < cfg.heal_min_force_lv || p.maxfp < cfg.heal_min_maxfp) {
    healDisabledReason = `需内功修为${cfg.heal_min_force_lv}级·内力上限${cfg.heal_min_maxfp}；可先吃金创药或去客栈休息`;
  } else if (p.maxhp < Math.floor(d.fullHp * cfg.heal_min_maxhp_ratio)) {
    healDisabledReason = '内伤过重（上限不足三成），请快吃【金创药】或去客栈休息';
  } else if (p.fp < cfg.heal_min_fp) {
    healDisabledReason = `当前内力不足${cfg.heal_min_fp}（请先打坐回气）`;
  } else {
    healEnabled = true;
  }

  // 3) Rest at inn / bed (REST_AT_INN)
  let restEnabled = false;
  let restDisabledReason: string | undefined;
  if (inCombat) {
    restDisabledReason = '战中不可休息';
  } else if (!spot) {
    restDisabledReason = '需去客栈或床榻';
  } else if (spot === 'inn' && p.hp >= d.fullHp && p.maxhp >= d.fullHp && p.fp >= p.maxfp) {
    restDisabledReason = '气血与内力已满，无需休息';
  } else if (spot === 'bed' && p.hp >= p.maxhp && p.fp >= p.maxfp) {
    restDisabledReason = hasInternalInjury
      ? '床榻仅复外伤与内力，内伤请疗伤或去客栈休息'
      : '气血与内力已满，无需休息';
  } else if (cooldownRemainingSec > 0) {
    restDisabledReason = `刚休息过，还需 ${cooldownRemainingSec} 秒`;
  } else {
    restEnabled = true;
  }

  // 4) Auto recover (AUTO_RECOVER) preview matching all 7 boundaries
  let autoRecoverEnabled = false;
  let autoRecoverSpot: 'inn' | 'bed' | null = null;
  let autoRecoverDisabledReason: string | undefined;
  const isFullVitals = p.hp >= d.fullHp && p.maxhp >= d.fullHp && p.fp >= p.maxfp;
  if (inCombat) {
    autoRecoverDisabledReason = '战中请用吸气或吃药';
  } else if (isFullVitals) {
    autoRecoverDisabledReason = '气血与内力均已全满';
  } else if (spot === 'inn' && cooldownRemainingSec === 0) {
    autoRecoverEnabled = true;
    autoRecoverSpot = 'inn';
  } else if (spot === 'bed' && cooldownRemainingSec === 0 && (p.hp < p.maxhp || p.fp < p.maxfp)) {
    autoRecoverEnabled = true;
    autoRecoverSpot = 'bed';
  } else if (hasActiveSectForce && p.maxfp === 0) {
    autoRecoverDisabledReason = hasInternalInjury
      ? '有内伤且内力上限为 0，请先吃金创药或去客栈休息治好内伤'
      : '内力上限为 0，请先打坐修内';
  } else {
    const canHealLoop =
      hasInternalInjury &&
      fpKfLv >= cfg.heal_min_force_lv &&
      p.maxfp >= cfg.heal_min_maxfp &&
      p.maxhp >= Math.floor(d.fullHp * cfg.heal_min_maxhp_ratio) &&
      (p.fp >= cfg.heal_min_fp || (hasActiveSectForce && p.maxfp >= cfg.heal_min_fp));
    const canInhaleLoop = p.hp < p.maxhp && (p.fp > 0 || (hasActiveSectForce && p.maxfp > 0));
    const canRefillLoop = hasActiveSectForce && p.maxfp > 0 && p.fp < p.maxfp;

    if (canHealLoop || canInhaleLoop || canRefillLoop) {
      autoRecoverEnabled = true;
    } else if (hasInternalInjury && p.maxhp < Math.floor(d.fullHp * cfg.heal_min_maxhp_ratio)) {
      autoRecoverDisabledReason = '内伤过重，请吃【金创药】或去客栈休息';
    } else if (hasInternalInjury) {
      autoRecoverDisabledReason = `疗伤需内功修为${cfg.heal_min_force_lv}级·内力上限${cfg.heal_min_maxfp}；可先吃金创药或去客栈休息`;
    } else {
      autoRecoverDisabledReason = '需装配内功心法或去客栈休息';
    }
  }

  // 5) Safe free-meditate preview (MEDITATE_FP): NEVER silently recommends potential-burning 'condense'!
  const breakthroughTarget = Math.max(10, p.maxfp * cfg.meditate_breakthrough_multiplier);
  const condensePerPot = Math.max(3, Math.floor(d.bon / 7));
  const missingMaxFp = Math.max(0, d.fullFp - p.maxfp);
  const condenseNeededPot = missingMaxFp > 0 ? Math.ceil(missingMaxFp / condensePerPot) : 0;

  let recommendedMode: RestMenuPreviewVM['meditate']['recommendedMode'] = 'breakthrough';
  let canBreakthrough = false;
  let canCondense = false;
  let meditateEnabled = false;
  let meditateDisabledReason: string | undefined;

  if (inCombat) {
    meditateDisabledReason = '战中不可打坐';
  } else if (!hasActiveSectForce) {
    meditateDisabledReason = '需先学并装配一门内功心法（仅学基本内功无法打坐）';
  } else if (d.fullFp <= 0) {
    meditateDisabledReason = '内功等级尚浅';
  } else if (p.maxfp < d.fullFp) {
    canCondense = p.potential >= 1;
    if (isSafeZone && !hasInternalInjury) {
      recommendedMode = 'breakthrough';
      canBreakthrough = true;
      meditateEnabled = true;
    } else {
      recommendedMode = 'breakthrough';
      canBreakthrough = false;
      meditateEnabled = false;
      if (!isSafeZone && hasInternalInjury) {
        meditateDisabledReason = '此地非安全区且身负内伤，请先治好内伤并回安全区免费打坐';
      } else if (hasInternalInjury) {
        meditateDisabledReason = '身负内伤，请先疗伤、吃金创药或去客栈休息后再免费打坐';
      } else {
        meditateDisabledReason = '此地非安全区，请先回安全区免费打坐修内';
      }
    }
  } else if (p.fp < p.maxfp && p.maxfp > 0) {
    recommendedMode = 'refill';
    meditateEnabled = true;
  } else {
    meditateDisabledReason =
      p.maxfp > d.fullFp
        ? `当前所配心法极限为 ${d.fullFp}（已修内力 ${p.maxfp}），暂无法借此心法继续提升`
        : `已达当前修为上限（${p.maxfp}/${d.fullFp}）`;
  }

  return {
    inCombat,
    hasActiveSectForce,
    activeForceName,
    autoRecover: {
      enabled: autoRecoverEnabled,
      usesRestSpot: autoRecoverSpot,
      ...(autoRecoverDisabledReason ? { disabledReason: autoRecoverDisabledReason } : {}),
    },
    inhale: {
      enabled: inhaleEnabled,
      missingHp,
      fpCost: inhaleFpCost,
      recoveredHp: inhaleRecoveredHp,
      partial: inhalePartial,
      ...(inhaleDisabledReason ? { disabledReason: inhaleDisabledReason } : {}),
    },
    heal: {
      enabled: healEnabled,
      fpCost: cfg.heal_fp_cost,
      estimatedRecover,
      ...(healDisabledReason ? { disabledReason: healDisabledReason } : {}),
    },
    meditate: {
      enabled: meditateEnabled,
      recommendedMode,
      canBreakthrough,
      canCondense,
      condensePerPot,
      condenseNeededPot,
      currentFp: p.fp,
      maxFp: p.maxfp,
      fullFp: d.fullFp,
      breakthroughTarget,
      ...(meditateDisabledReason ? { disabledReason: meditateDisabledReason } : {}),
    },
    rest: {
      enabled: restEnabled,
      spot,
      cooldownRemainingSec,
      ...(restDisabledReason ? { disabledReason: restDisabledReason } : {}),
    },
    idleRates: computeIdleRates(state, reg),
  };
}

const DIR_HINT_ZH: Record<Direction, string> = {
  north: '北',
  south: '南',
  east: '东',
  west: '西',
  northeast: '东北',
  northwest: '西北',
  southeast: '东南',
  southwest: '西南',
  up: '上',
  down: '下',
  enter: '内',
  out: '外',
};

function findPrimaryTeacherNode(
  state: GameState,
  reg: ContentRegistry,
): { node: NodeDef; npc: NpcDef } | null {
  let fallback: { node: NodeDef; npc: NpcDef } | null = null;
  for (const node of reg.nodes) {
    for (const npc of getVisibleNodeNpcs(state, node, reg)) {
      if (isNpcKilled(state, npc.id)) continue;
      if (npc.role_tag !== 'teacher') continue;
      const teachesMartial = npc.teachable_skills.some((ts) => {
        const sk = reg.getSkill(ts.skill_id);
        return Boolean(sk && sk.slot_category !== 'knowledge');
      });
      if (teachesMartial) {
        return { node, npc };
      }
      if (!fallback) {
        fallback = { node, npc };
      }
    }
  }
  return fallback;
}

function findBfsFirstStep(
  state: GameState,
  startNodeId: string,
  targetNodeId: string,
  reg: ContentRegistry,
): { dir: Direction; firstHopNode: NodeDef; hops: number } | null {
  if (startNodeId === targetNodeId) return null;
  const visited = new Set<string>([startNodeId]);
  const queue: Array<{ nodeId: string; firstDir: Direction; firstHopId: string; hops: number }> = [];

  const startNode = reg.getNode(startNodeId);
  if (!startNode) return null;
  for (const ex of getVisibleNodeExits(state, startNode, reg)) {
    if (!evaluateCondition(state, ex.enable_condition, reg)) continue;
    if (visited.has(ex.target)) continue;
    if (ex.target === targetNodeId) {
      const hop = reg.getNode(ex.target);
      return hop ? { dir: ex.dir, firstHopNode: hop, hops: 1 } : null;
    }
    visited.add(ex.target);
    queue.push({ nodeId: ex.target, firstDir: ex.dir, firstHopId: ex.target, hops: 1 });
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    if (!cur) break;
    const node = reg.getNode(cur.nodeId);
    if (!node) continue;
    for (const ex of getVisibleNodeExits(state, node, reg)) {
      if (!evaluateCondition(state, ex.enable_condition, reg)) continue;
      if (visited.has(ex.target)) continue;
      if (ex.target === targetNodeId) {
        const firstHopNode = reg.getNode(cur.firstHopId);
        return firstHopNode
          ? { dir: cur.firstDir, firstHopNode, hops: cur.hops + 1 }
          : null;
      }
      visited.add(ex.target);
      queue.push({
        nodeId: ex.target,
        firstDir: cur.firstDir,
        firstHopId: cur.firstHopId,
        hops: cur.hops + 1,
      });
    }
  }

  return null;
}

function extractGuaranteedExpGain(effects: readonly EffectExpr[] | undefined, depth = 0): number {
  if (!effects || depth > 4) return 0;
  let total = 0;
  for (const eff of effects) {
    if (eff.type === 'add_stat' && eff.key === 'exp' && eff.delta > 0) {
      total += eff.delta;
    } else if (eff.type === 'random_branch') {
      let minBranchExp = Number.POSITIVE_INFINITY;
      for (const branch of eff.branches) {
        const bExp = extractGuaranteedExpGain(branch.effects, depth + 1);
        if (bExp < minBranchExp) minBranchExp = bExp;
      }
      if (Number.isFinite(minBranchExp) && minBranchExp > 0) {
        total += minBranchExp;
      }
    }
  }
  return total;
}

function hasRiskyOrCostlyEffect(
  effects: readonly EffectExpr[] | undefined,
  options: { disallowRemoveItem?: boolean } = {},
  depth = 0,
): boolean {
  if (!effects || depth > 4) return false;
  for (const eff of effects) {
    if (
      eff.type === 'start_combat' ||
      eff.type === 'join_sect' ||
      eff.type === 'trigger_ending'
    ) {
      return true;
    }
    if (options.disallowRemoveItem && eff.type === 'remove_item') {
      return true;
    }
    if (eff.type === 'add_stat' && eff.delta < 0) {
      return true;
    }
    if (eff.type === 'random_branch') {
      if (eff.branches.some((b) => hasRiskyOrCostlyEffect(b.effects, options, depth + 1))) {
        return true;
      }
    }
  }
  return false;
}

function extractLearnedSkillDef(
  effects: readonly EffectExpr[] | undefined,
  reg: ContentRegistry,
): SkillDef | null {
  if (!effects) return null;
  for (const eff of effects) {
    if (eff.type === 'learn_skill') {
      const def = reg.getSkill(eff.skill_id);
      if (def) return def;
    }
  }
  return null;
}

function extractPrimarySkillCondition(
  cond: ConditionExpr | null | undefined,
): { skillId: string; value: number } | null {
  if (!cond) return null;
  if ('type' in cond && cond.type === 'skill' && (cond.op === '>=' || cond.op === '==')) {
    return { skillId: cond.skill_id, value: cond.value };
  }
  if ('all' in cond) {
    for (const child of cond.all) {
      const found = extractPrimarySkillCondition(child);
      if (found) return found;
    }
  }
  return null;
}

interface AvailableExpDialogueMatch {
  npc: NpcDef;
  choice: DialogueChoiceDef;
  learnedSkill: SkillDef | null;
  skillCond: { skillId: string; value: number } | null;
  tier: number;
}

function findAvailableExpDialogueChoice(
  state: GameState,
  presentNpcs: readonly NpcDef[],
  reg: ContentRegistry,
): AvailableExpDialogueMatch | null {
  let best: AvailableExpDialogueMatch | null = null;
  for (const npc of presentNpcs) {
    if (!npc.dialogue_root) continue;
    const dlg = reg.getDialogue(npc.dialogue_root);
    const entryNode = dlg?.nodes[dlg.entry_node ?? 'start'];
    if (!entryNode) continue;

    for (const choice of entryNode.choices) {
      if (choice.requires_confirm) continue;
      if (!evaluateCondition(state, choice.visibility_condition, reg)) continue;
      if (!evaluateCondition(state, choice.enable_condition, reg)) continue;
      if (hasRiskyOrCostlyEffect(choice.effects)) continue;
      if (extractGuaranteedExpGain(choice.effects) <= 0) continue;

      const learnedSkill = extractLearnedSkillDef(choice.effects, reg);
      const skillCond = extractPrimarySkillCondition(choice.enable_condition);
      const isRepeatable = Boolean(choice.effects?.some((e) => e.type === 'mark_cooldown'));
      const tier = learnedSkill ? 1 : !isRepeatable ? 2 : 3;

      if (!best || tier < best.tier) {
        best = { npc, choice, learnedSkill, skillCond, tier };
        if (tier === 1) return best;
      }
    }
  }
  return best;
}

function hasMarkCooldownEffect(effects: readonly EffectExpr[] | undefined, depth = 0): boolean {
  if (!effects || depth > 4) return false;
  for (const eff of effects) {
    if (eff.type === 'mark_cooldown') return true;
    if (
      eff.type === 'random_branch' &&
      eff.branches.some((b) => hasMarkCooldownEffect(b.effects, depth + 1))
    ) {
      return true;
    }
  }
  return false;
}

function isChoreEnableConditionEligible(
  state: GameState,
  cond: ConditionExpr | null | undefined,
  reg: ContentRegistry,
): 'ready' | 'cooldown' | 'blocked' {
  if (!cond || evaluateCondition(state, cond, reg)) return 'ready';
  if ('type' in cond && cond.type === 'cooldown_ready') return 'cooldown';
  if ('all' in cond) {
    let sawCooldown = false;
    for (const child of cond.all) {
      const childStatus = isChoreEnableConditionEligible(state, child, reg);
      if (childStatus === 'blocked') return 'blocked';
      if (childStatus === 'cooldown') sawCooldown = true;
    }
    return sawCooldown ? 'cooldown' : 'ready';
  }
  return 'blocked';
}

function collectNearbyReachableNodes(
  state: GameState,
  startNodeId: string,
  maxHops: number,
  reg: ContentRegistry,
): Array<{ node: NodeDef; hops: number }> {
  const results: Array<{ node: NodeDef; hops: number }> = [];
  const visited = new Set<string>([startNodeId]);
  const queue: Array<{ nodeId: string; hops: number }> = [{ nodeId: startNodeId, hops: 0 }];

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    if (!cur || cur.hops >= maxHops) continue;
    const node = reg.getNode(cur.nodeId);
    if (!node) continue;
    for (const ex of getVisibleNodeExits(state, node, reg)) {
      if (!evaluateCondition(state, ex.enable_condition, reg)) continue;
      if (visited.has(ex.target)) continue;
      const targetNode = reg.getNode(ex.target);
      if (!targetNode) continue;
      visited.add(ex.target);
      const nextHops = cur.hops + 1;
      results.push({ node: targetNode, hops: nextHops });
      queue.push({ nodeId: ex.target, hops: nextHops });
    }
  }
  return results;
}

function findNearbyExpSources(
  state: GameState,
  reg: ContentRegistry,
): {
  chore: { node: NodeDef; npc: NpcDef; choice: DialogueChoiceDef } | null;
  hostile: { node: NodeDef; npc: NpcDef } | null;
} {
  const reachable = collectNearbyReachableNodes(state, state.currentNodeId, 4, reg);
  let readyChore: { node: NodeDef; npc: NpcDef; choice: DialogueChoiceDef } | null = null;
  let cooldownChore: { node: NodeDef; npc: NpcDef; choice: DialogueChoiceDef } | null = null;
  let hostile: { node: NodeDef; npc: NpcDef } | null = null;

  for (const { node } of reachable) {
    const npcs = getVisibleNodeNpcs(state, node, reg).filter((n) => !isNpcKilled(state, n.id));
    for (const npc of npcs) {
      if (!readyChore && npc.dialogue_root) {
        const dlg = reg.getDialogue(npc.dialogue_root);
        const entryNode = dlg?.nodes[dlg.entry_node ?? 'start'];
        if (entryNode) {
          for (const choice of entryNode.choices) {
            if (choice.requires_confirm) continue;
            if (!evaluateCondition(state, choice.visibility_condition, reg)) continue;
            if (!hasMarkCooldownEffect(choice.effects)) continue;
            if (hasRiskyOrCostlyEffect(choice.effects, { disallowRemoveItem: true })) continue;
            if (extractGuaranteedExpGain(choice.effects) <= 0) continue;
            const elig = isChoreEnableConditionEligible(state, choice.enable_condition, reg);
            if (elig === 'ready') {
              readyChore = { node, npc, choice };
              break;
            }
            if (elig === 'cooldown' && !cooldownChore) {
              cooldownChore = { node, npc, choice };
            }
          }
        }
      }

      if (
        !hostile &&
        npc.alignment === 'evil' &&
        npc.killable !== false &&
        !npc.is_boss &&
        (npc.combat_stats.exp_reward ?? 0) > 0 &&
        resolvePerceivedNpcRealm(state.player, npc, reg).threatLevel === 'normal'
      ) {
        hostile = { node, npc };
      }
    }
    if (readyChore && hostile) break;
  }

  return {
    chore: readyChore ?? cooldownChore,
    hostile,
  };
}

function findStarterForceTeacher(
  state: GameState,
  reg: ContentRegistry,
): { node: NodeDef; npc: NpcDef; skill: SkillDef } | null {
  const curNode = reg.getNode(state.currentNodeId);
  const orderedNodes = curNode
    ? [curNode, ...reg.nodes.filter((n) => n.id !== curNode.id)]
    : reg.nodes;
  for (const node of orderedNodes) {
    for (const npc of getVisibleNodeNpcs(state, node, reg)) {
      if (isNpcKilled(state, npc.id)) continue;
      for (const ts of npc.teachable_skills) {
        const sk = reg.getSkill(ts.skill_id);
        if (!sk || sk.slot_category !== 'force' || sk.is_basic) continue;
        if (ts.condition && !evaluateCondition(state, ts.condition, reg)) continue;
        return { node, npc, skill: sk };
      }
    }
  }
  return null;
}

/**
 * Pure data-driven 1-line next-step exploration hint ([ENG-V020-03], zero hardcoded pack IDs or NPC names).
 * Self-consistent on both 3-node anping-demo and 12-node wuxia-world maps.
 * Supports optional read-only liveOverrides so live idle exp/pot previews update hints identically to selectNpcTextSheet.
 */
export function selectNextStepHint(
  state: GameState,
  reg: ContentRegistry,
  liveOverrides?: LiveResourceOverrides,
): string | null {
  if (state.activeCombat || state.activeDialogue) {
    return null;
  }

  const { effectiveState, effExp, effPotential } = applyLiveResourceOverrides(state, liveOverrides);
  const p = effectiveState.player;
  const d = derivePlayerStats(p, reg);
  const curNode = reg.getNode(effectiveState.currentNodeId);

  // 1) HP or internal injury damaged
  if (p.hp < d.fullHp || p.maxhp < d.fullHp) {
    if (curNode?.rest_spot === 'inn') {
      return '提示：气血有损，点右下「休整 → 客栈休息」免费回满';
    }
    const innNode = reg.nodes.find((n) => n.rest_spot === 'inn');
    return innNode
      ? `提示：气血有损，点右下「休整」恢复，或去${innNode.name}免费休息`
      : '提示：气血有损，点右下「休整」恢复气血';
  }

  // 2) Completed active bounty -> guide back to issuer NPC to claim reward (prioritized above rumors)
  if (effectiveState.activeBounty?.status === 'completed') {
    const issuerNpcId = effectiveState.activeBounty.issuerNpcId;
    const issuerNpc = reg.getNpc(issuerNpcId);
    const issuerNode = reg.nodes.find((n) => n.npcs.includes(issuerNpcId));
    const issuerName = issuerNpc?.name ?? '发榜人';
    if (issuerNode && issuerNode.id === effectiveState.currentNodeId) {
      return `提示：悬赏已完成，点「${issuerName}」交付领赏`;
    }
    return issuerNode
      ? `提示：悬赏已完成，回「${issuerNode.name}」找${issuerName}交付领赏`
      : `提示：悬赏已完成，回去找${issuerName}交付领赏`;
  }

  // 3) Novice has not learned any martial/force skill yet -> guide dynamically to primary teacher
  const learnedSkillCount = Object.values(p.skills).filter((s) => s.level > 0).length;
  if (learnedSkillCount === 0) {
    const teacherInfo = findPrimaryTeacherNode(effectiveState, reg);
    if (teacherInfo) {
      if (teacherInfo.node.id === effectiveState.currentNodeId) {
        return `提示：点「${teacherInfo.npc.name}」交谈，领取入门装备并学武`;
      }
      const route = findBfsFirstStep(
        effectiveState,
        effectiveState.currentNodeId,
        teacherInfo.node.id,
        reg,
      );
      if (route) {
        const dirZh = DIR_HINT_ZH[route.dir];
        if (route.hops === 1) {
          return `提示：往${dirZh}去「${teacherInfo.node.name}」找${teacherInfo.npc.name}，领入门装备并学武`;
        }
        return `提示：往${dirZh}经${route.firstHopNode.name}去「${teacherInfo.node.name}」找${teacherInfo.npc.name}，领入门装备并学武`;
      }
      return `提示：去「${teacherInfo.node.name}」找${teacherInfo.npc.name}交谈，领入门装备并学武`;
    }
  }

  // 4) Potential >= 20 with live teacher(s) in the current room — evaluated via shared evaluateTeachableSkill truth
  if (effPotential >= 20 && curNode) {
    const presentNpcs = getVisibleNodeNpcs(effectiveState, curNode, reg).filter(
      (npc) => !isNpcKilled(effectiveState, npc.id),
    );
    const presentTeachers = presentNpcs.filter(
      (npc) => npc.role_tag === 'teacher' || npc.teachable_skills.length > 0,
    );

    let learnableTeacher: NpcDef | null = null;
    let minExpReq: number | null = null;

    for (const teacher of presentTeachers) {
      let teacherCanLearnAny = false;
      for (const ts of teacher.teachable_skills) {
        const ev = evaluateTeachableSkill(effectiveState, ts, reg);
        if (ev.canLearn) {
          teacherCanLearnAny = true;
          break;
        }
        if (ev.blockedBy === 'exp') {
          if (minExpReq === null || ev.expReq < minExpReq) {
            minExpReq = ev.expReq;
          }
        }
      }
      if (teacherCanLearnAny) {
        learnableTeacher = teacher;
        break;
      }
    }

    if (learnableTeacher) {
      return `提示：现有 ${effPotential} 潜能，点「${learnableTeacher.name}」可学武升级`;
    }

    // No present teacher has any learnable skill and at least one skill is exp-gated -> never show a false learn hint
    if (minExpReq !== null) {
      const dlgMatch = findAvailableExpDialogueChoice(effectiveState, presentNpcs, reg);
      if (dlgMatch) {
        if (dlgMatch.skillCond && dlgMatch.learnedSkill) {
          const reqSkillName = reg.getSkill(dlgMatch.skillCond.skillId)?.name ?? dlgMatch.skillCond.skillId;
          return `提示：「${reqSkillName}」已达 ${dlgMatch.skillCond.value} 级，点「${dlgMatch.npc.name}」交谈可领${dlgMatch.learnedSkill.name}与实战经验`;
        }
        if (dlgMatch.learnedSkill) {
          return `提示：点「${dlgMatch.npc.name}」交谈「${dlgMatch.choice.label}」，可领${dlgMatch.learnedSkill.name}与实战经验`;
        }
        return `提示：实战经验不足（当前 ${effExp}，下级需 ${minExpReq}），点「${dlgMatch.npc.name}」交谈「${dlgMatch.choice.label}」可得实战经验`;
      }

      const nearby = findNearbyExpSources(effectiveState, reg);
      const ways: string[] = [];
      if (nearby.chore) {
        const choreVerb = nearby.chore.choice.label.includes('义工')
          ? '做义工'
          : nearby.chore.choice.label.includes('打工')
            ? '打工'
            : nearby.chore.choice.label.includes('抄')
              ? '代抄书卷'
              : '做杂活';
        ways.push(`去${nearby.chore.node.name}找${nearby.chore.npc.name}${choreVerb}`);
      }
      if (nearby.hostile) {
        ways.push(`去${nearby.hostile.node.name}除恶`);
      }
      if (ways.length > 0) {
        return `提示：实战经验不足（当前 ${effExp}，下级需 ${minExpReq}）：可${ways.join('、')}，或等待自动增长`;
      }
      return `提示：实战经验不足（当前 ${effExp}，下级需 ${minExpReq}）：可通过历练除恶或等待自动增长获取`;
    }
  }

  // 5) Inner-force unlock, equip & free meditation progression (prioritized above rumors)
  const forceSlot = d.slots.force;
  const hasActiveSectForce = Boolean(
    forceSlot.activeSkill && !forceSlot.activeSkill.is_basic && forceSlot.specialLevel > 0,
  );
  const learnedNonBasicForce = Object.entries(p.skills)
    .map(([id, entry]) => ({ def: reg.getSkill(id), level: entry.level }))
    .find((x) => x.level > 0 && x.def && x.def.slot_category === 'force' && !x.def.is_basic);

  if (!learnedNonBasicForce && learnedSkillCount > 0) {
    const forceTeacher = findStarterForceTeacher(effectiveState, reg);
    if (forceTeacher) {
      if (forceTeacher.node.id === effectiveState.currentNodeId) {
        return `提示：尚未学会内功心法，点「${forceTeacher.npc.name}」学「${forceTeacher.skill.name}」即可开启打坐修内`;
      }
      return `提示：尚未学会内功心法，可去「${forceTeacher.node.name}」找${forceTeacher.npc.name}学「${forceTeacher.skill.name}」开启打坐修内`;
    }
  }

  if (learnedNonBasicForce?.def && !hasActiveSectForce) {
    return `提示：已学内功心法【${learnedNonBasicForce.def.name}】，点「武学」装配后即可在「休整」免费打坐修出内力`;
  }

  if (hasActiveSectForce && p.maxfp < d.fullFp && curNode?.safe_zone === true) {
    return '提示：点右下「休整 → 打坐修内」免费拉满内力与血上限';
  }

  // 6) Unaffiliated player with solid starter foundation on multi-region world -> guide out of town to join sects
  const isUnaffiliated =
    p.sectId === null || p.sectId === reg.naming.unaffiliated_sect_id;
  if (isUnaffiliated && reg.regions.length > 1) {
    let maxMartialLv = 0;
    for (const [id, entry] of Object.entries(p.skills)) {
      const def = reg.getSkill(id);
      if (def && def.slot_category !== 'knowledge' && entry.level > maxMartialLv) {
        maxMartialLv = entry.level;
      }
    }
    if (effExp >= 800 || maxMartialLv >= 20) {
      const starterRegionId = reg.getRegionForNode(reg.balance.character.starter_node_id)?.region_id;
      const curRegionId = reg.getRegionForNode(effectiveState.currentNodeId)?.region_id;
      const leavePrefix =
        starterRegionId !== undefined && curRegionId === starterRegionId ? '出镇' : '';
      return `提示：根基已成，可${leavePrefix}前往中原各处寻访门派拜师，或研读秘籍成散人（点左上地名可看江湖总览）`;
    }
  }

  // 7) Latest unresolved rumor
  for (let i = effectiveState.rumors.length - 1; i >= 0; i -= 1) {
    const rumor = effectiveState.rumors[i];
    if (rumor && rumor.status !== 'resolved') {
      return `传闻：${rumor.text}`;
    }
  }

  return null;
}

export { explainConditions };
