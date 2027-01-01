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
  bfsReachableNodes,
  compareValues,
  evaluateCondition,
  explainConditions,
  formatUnmetReason,
  getLivingStaticNodeNpcs,
} from './conditions.js';
import {
  computeLearnTuitionCost,
  findLiteracySkillDef,
  findSkillTeacherLocation,
  formatForceCapMsg,
  getHealInjuryGate,
} from './cultivation.js';
import { canFitInInventory, checkRestSpotState, computePawnSellPrice, isItemPawnable } from './effects.js';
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
  computeEffectiveAgeRealmIndex,
  computeExpGateForSkillLevel,
  computeFaceLevel,
  computeInhaleOutcome,
  computeSingleSkillRealmIndex,
  computeSkillUpgradeThreshold,
  formatAgeDisplayText,
  formatAgelessAuraTag,
  formatApparentAgeTierLabel,
  formatCompactNumber,
  formatMoralsLabel,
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
  SkillTier,
  StatusHeaderVM,
  TeachableSkillBlockKind,
  TeachableSkillEvaluation,
  TextBlock,
} from './protocol-types.js';
import type { GameState, InnateStats, SkillSlotKey } from './state-types.js';
import { GEAR_SLOT_LABELS_ZH, WEAPON_TYPE_LABELS_ZH, genderCodeToLabel, isNpcKilled, unpackMap, unpackPairs } from './state-utils.js';
import { derivePlayerStats, deriveSkillTier, isActiveSectForce, resolvePerceivedNpcRealm } from './stats.js';

export { deriveSkillTier } from './stats.js';

const NON_BASIC_SLOTS = 'weapon unarmed force dodge parry knowledge'.split(' ');
const BASIC_SKILL_ORDER =
  'basic_force basic_unarmed basic_sword basic_blade basic_staff basic_whip basic_dodge basic_parry skill_literacy'.split(
    ' ',
  );
const BASIC_SLOT_ORDER = 'force unarmed weapon dodge parry'.split(' ');

function getSkillIntrinsicScore(def: SkillDef): number {
  const c = def.combat_modifiers;
  return (
    c.kf_ap +
    c.kf_dp +
    c.kf_pp +
    c.kf_damage +
    c.kf_force +
    def.actives.length * 15 +
    Math.round((def.idle_rate_bonus ?? 0) * 100)
  );
}

function getBasicOrderRank(def: SkillDef, regIndexMap?: ReadonlyMap<string, number>): number {
  const idx = BASIC_SKILL_ORDER.indexOf(def.id);
  if (idx >= 0) return idx;
  const s = BASIC_SLOT_ORDER.indexOf(def.slot_category);
  return 100 + (s < 0 ? 5 : s) * 1000 + (regIndexMap?.get(def.id) ?? 999);
}

function compareSkillRank(a: SkillDef, b: SkillDef, regIndexMap?: ReadonlyMap<string, number>): number {
  const ta = deriveSkillTier(a);
  const tb = deriveSkillTier(b);
  if (ta !== tb) return tb - ta;
  if (ta === 0) return getBasicOrderRank(a, regIndexMap) - getBasicOrderRank(b, regIndexMap);
  const sa = NON_BASIC_SLOTS.indexOf(a.slot_category);
  const sb = NON_BASIC_SLOTS.indexOf(b.slot_category);
  return (sa < 0 ? 9 : sa) - (sb < 0 ? 9 : sb) || getSkillIntrinsicScore(b) - getSkillIntrinsicScore(a);
}

export function compareSkillDefsStatic(
  a: SkillDef,
  b: SkillDef,
  regIndexMap?: ReadonlyMap<string, number>,
): number {
  return (
    compareSkillRank(a, b, regIndexMap) ||
    (a.slot_category === 'knowledge' && regIndexMap
      ? (regIndexMap.get(a.id) ?? 999) - (regIndexMap.get(b.id) ?? 999)
      : 0) ||
    a.id.localeCompare(b.id)
  );
}

function buildSkillRegIndexMap(reg: ContentRegistry): Map<string, number> {
  return new Map(reg.skills.map((s, i) => [s.id, i]));
}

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
  const fmtRes = (k: string, cur: number, max: number, suf = ''): string =>
    `${k}${max >= 10000 ? `${formatCompactNumber(cur)}/${formatCompactNumber(max)}` : `${cur}/${max}`}${suf}`;
  const hpText = fmtRes('血', p.hp, p.maxhp, injuredTag);
  const fpText = fmtRes('内', p.fp, p.maxfp, fpPlusTag);
  const mpText = showMp ? fmtRes('法', p.mp, p.maxmp, mpPlusTag) : undefined;

  const alerts = [
    ...(p.maxhp < d.fullHp ? ['内伤'] : []),
    ...(state.overflowStash.length > 0 ? ['临时存放'] : []),
  ];

  const enemy = state.activeCombat ? resolveCombatNpc(state, state.activeCombat.enemyId, reg) : undefined;
  return {
    locationText,
    timeText,
    realmText,
    hpText,
    fpText,
    alerts,
    ...(mpText !== undefined ? { mpText } : {}),
    ...(state.activeCombat
      ? {
          combatHeader: {
            selfLine: `己 ${mpText ? `${hpText} ${fpText} ${mpText}` : `${hpText} ${fpText}`}`,
            enemyLine: `敌(${enemy?.name ?? state.activeCombat.enemyId}) ${fmtRes('血', state.activeCombat.enemyHp, state.activeCombat.enemyMaxHp)}`,
          },
        }
      : {}),
  };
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

  const exits: RoomQuickExitItem[] = getVisibleNodeExits(state, node, reg).map((ex) => {
    const enabled = evaluateCondition(state, ex.enable_condition, reg);
    const disabledReason = enabled ? undefined : formatUnmetReason(state, ex.enable_condition, reg);
    return {
      dir: ex.dir,
      targetNodeId: ex.target,
      label: ex.label,
      enabled,
      ...(disabledReason ? { disabledReason } : {}),
    };
  });

  const npcs: RoomQuickNpcItem[] = getVisibleNodeNpcs(state, node, reg).map((npc) => {
    const perceived = resolvePerceivedNpcRealm(state.player, npc, reg);
    return {
      npcId: npc.id,
      name: npc.name,
      realmName: perceived.displayLabel,
      realmKnown: perceived.known,
      threatLevel: perceived.threatLevel,
      killed: isNpcKilled(state, npc.id),
      roleGroup: classifyNpcRoleGroup(npc),
      ...(npc.title ? { title: npc.title } : {}),
      ...(perceived.detailHint ? { realmHint: perceived.detailHint } : {}),
    };
  });

  const prevNode = state.previousNodeId ? reg.getNode(state.previousNodeId) : undefined;
  return {
    nodeId: node.id,
    nodeName: node.name,
    exits,
    npcs,
    backLink: state.previousNodeId && prevNode ? { targetNodeId: state.previousNodeId, label: `← 返回${prevNode.name}` } : null,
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
  const deny = (reason: string): FlyEligibilityResult => ({ allowed: false, reason });
  const entry = reg.flyAnchorsById.get(anchorId);
  if (!entry) return deny('未知的轻功速行地点');
  const { nodeId, anchor } = entry;
  if (!state.visitedNodeIds.includes(nodeId)) return deny('尚未踏足该处，无法施展轻功速行');
  if (state.activeCombat) return deny('战斗中无法施展轻功速行');
  const curNode = reg.getNode(state.currentNodeId);
  if (!curNode?.outdoor && !curNode?.safe_zone) {
    return deny('险境室内无处借力，须行至室外空旷处或安全区方可起飞');
  }
  if (nodeId === state.currentNodeId) return deny('你已身在此处');
  const dodgeEffLv = derivePlayerStats(state.player, reg).slots.dodge.effectiveLevel;
  if (dodgeEffLv < anchor.min_dodge_efflv) {
    return deny(`轻功修为需 ${anchor.min_dodge_efflv} 级（当前 ${dodgeEffLv} 级，练基本轻功并装配轻功身法可提升）`);
  }
  if (state.player.maxfp < anchor.fp_cost) {
    return deny(`内力上限需 ${anchor.fp_cost}（当前 ${state.player.maxfp}，需先学门派内功并打坐提上限）`);
  }
  if (state.player.fp < anchor.fp_cost) {
    return deny(`当前内力不足（需 ${anchor.fp_cost}，当前 ${state.player.fp}，可在休整中打坐回气或休息）`);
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

const EQUIP_STAT_LABELS = unpackPairs(
  'atk:攻击 pdef:防御 hit:命中 eva:闪避 str:臂力 agi:敏捷 int:悟性 bon:根骨 face:容貌',
) as ReadonlyArray<readonly [keyof NonNullable<ItemDef['equip_stats']>, string]>;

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
  if (!item.use_effects?.length) return '';
  const acc: Record<string, number> = {};
  let clearMode = 0;
  for (const eff of item.use_effects) {
    if (eff.type === 'heal_pct') {
      const k = eff.target === 'hp' ? 'p_hp' : 'p_mhp';
      acc[k] = (acc[k] ?? 0) + eff.pct_of_full_hp;
    } else if (eff.type === 'add_stat' && eff.delta > 0) {
      acc[eff.key] = (acc[eff.key] ?? 0) + eff.delta;
    } else if (eff.type === 'clear_combat_status') {
      const onlyPoison = eff.status === 'poison' || (eff.statuses?.length === 1 && eff.statuses[0] === 'poison');
      clearMode = Math.max(clearMode, onlyPoison ? 1 : 2);
    }
  }
  const parts: string[] = [];
  const pMhp = acc['p_mhp'] ?? 0;
  const pHp = acc['p_hp'] ?? 0;
  if (pMhp > 0 && pHp > 0) parts.push(`疗内外伤${Math.round(pMhp * 100)}%`);
  else {
    if (pMhp > 0) parts.push(`疗内伤${Math.round(pMhp * 100)}%`);
    if (pHp > 0) parts.push(`气血+${Math.round(pHp * 100)}%`);
  }
  for (const [k, label] of [
    ['maxhp', '疗内伤'],
    ['hp', '气血+'],
    ['maxfp', '内力上限+'],
    ['fp', '内力+'],
  ] as const) {
    if ((acc[k] ?? 0) > 0) parts.push(`${label}${acc[k]}`);
  }
  if (clearMode) parts.push(clearMode === 2 ? '解负面' : '解毒');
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
      const disabledReason =
        state.player.gold < unitPrice
          ? '银两不足'
          : !canFitInInventory(state, itemDef, 1, reg)
            ? '背包已满'
            : undefined;
      buyItems.push({
        itemId: itemDef.id,
        name: itemDef.name,
        effectBrief: formatShopItemEffectBrief(itemDef),
        unitPrice,
        stackable: itemDef.stackable,
        canBuy: !disabledReason,
        canBuyFive:
          itemDef.stackable &&
          state.player.gold >= unitPrice * 5 &&
          canFitInInventory(state, itemDef, 5, reg),
        ...(disabledReason ? { disabledReason } : {}),
      });
    }
  }

  const pawnItems: NpcShopPawnItemVM[] = [];
  if (canPawnSell) {
    for (const itemId of new Set(state.inventory.filter((e) => e.quantity > 0).map((e) => e.itemId))) {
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

  const checkCommon = (act: string, minExp: number, cost: number): string | undefined =>
    state.activeCombat
      ? `战斗中无法${act}`
      : !forgeCondMet
        ? (forgeCondReason ?? '条件未达')
        : state.player.exp < minExp
          ? `需实战经验 ≥ ${minExp}（当前 ${state.player.exp}）`
          : state.player.gold < cost
            ? `需银两 ${cost} 两（现有 ${state.player.gold} 两）`
            : undefined;
  const forgeDisabledReason = hasCustomWeapon
    ? '已有本命神兵，请改用重铸'
    : checkCommon('铸兵', FORGE_MIN_EXP, FORGE_BASE_GOLD_COST);
  const reforgeReq = computeReforgeRequirements(current?.reforgeCount ?? 0);
  const reforgeDisabledReason = !hasCustomWeapon
    ? '请先初铸本命神兵'
    : pending !== null
      ? '请先选择炉中待选新兵'
      : checkCommon('重铸', reforgeReq.minExp, reforgeReq.goldCost);

  return {
    hasCustomWeapon,
    currentWeapon: current,
    pendingWeapon: pending,
    canForge: !forgeDisabledReason,
    forgeMinExp: FORGE_MIN_EXP,
    forgeGoldCost: FORGE_BASE_GOLD_COST,
    ...(forgeDisabledReason ? { forgeDisabledReason } : {}),
    canReforge: !reforgeDisabledReason,
    reforgeMinExp: reforgeReq.minExp,
    reforgeGoldCost: reforgeReq.goldCost,
    ...(reforgeDisabledReason ? { reforgeDisabledReason } : {}),
  };
}

function applyLiveResourceOverrides(
  state: GameState,
  liveOverrides?: LiveResourceOverrides,
): [effectiveState: GameState, effExp: number, effPotential: number, effGold: number] {
  const pick = (v: number | undefined, fb: number): number =>
    v !== undefined && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : fb;
  const p = state.player;
  const effExp = pick(liveOverrides?.exp, p.exp);
  const effPotential = pick(liveOverrides?.potential, p.potential);
  const effGold = pick(liveOverrides?.gold, p.gold);
  return [
    effExp === p.exp && effPotential === p.potential && effGold === p.gold
      ? state
      : { ...state, player: { ...p, exp: effExp, potential: effPotential, gold: effGold } },
    effExp,
    effPotential,
    effGold,
  ];
}

export function evaluateTeachableSkill(
  state: GameState,
  teachEntry: TeachableSkillDef,
  reg: ContentRegistry,
  liveOverrides?: LiveResourceOverrides,
): TeachableSkillEvaluation {
  const [effectiveState, effExp, effPotential, effGold] = applyLiveResourceOverrides(state, liveOverrides);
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

  const [blockedBy, blockedReason]: [TeachableSkillBlockKind | null, string | undefined] = !skillDef
    ? ['condition', '未知武学']
    : teachEntry.condition && !evaluateCondition(effectiveState, teachEntry.condition, reg)
      ? ['condition', formatUnmetReason(effectiveState, teachEntry.condition, reg) ?? '尚不满足请教条件']
      : currentLevel >= teachEntry.max_level
        ? ['max_level', `已达师父传授上限（${teachEntry.max_level} 级）`]
        : currentLevel >= globalMaxLevel
          ? ['max_level', `已满级（${globalMaxLevel} 级）`]
          : !learned &&
              Object.keys(effectiveState.player.skills).length >= reg.balance.character.max_learned_skills
            ? ['max_learned_skills', `已学武功已达上限（${reg.balance.character.max_learned_skills} 门）`]
            : effPotential < 1
              ? ['potential', '潜能不足']
              : requiresExpGate && effExp < expReq
                ? ['exp', `实战经验需 ≥ ${expReq}`]
                : tuitionGoldCost > 0 && effGold < tuitionGoldCost
                  ? ['gold', `学费需 ${tuitionGoldCost} 两（现有 ${effGold} 两）`]
                  : [null, undefined];

  return {
    skillId: teachEntry.skill_id,
    skillName: skillDef?.name ?? teachEntry.skill_id,
    currentLevel,
    nextLevel,
    maxLevel: teachEntry.max_level,
    expReq,
    tuitionGoldCost,
    canLearn: blockedBy === null,
    blockedBy,
    ...(blockedReason ? { blockedReason } : {}),
  };
}

export function selectNpcTextSheet(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
  liveOverrides?: LiveResourceOverrides,
): NpcTextVM | null {
  const [effectiveState, effExp, effPotential] = applyLiveResourceOverrides(state, liveOverrides);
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
    if (effectiveState.config.npcCombatEntryMode === 'dual' && npc.can_spar !== false) {
      actions.push({ label: '切磋', command: { type: 'START_COMBAT', npcId: npc.id, mode: 'spar' } });
    }
    actions.push({
      label: effectiveState.config.npcCombatEntryMode === 'dual' ? '决斗' : '战斗',
      command: { type: 'START_COMBAT', npcId: npc.id, mode: 'duel' },
      ...(duelConfirmSpec ? { confirmSpec: duelConfirmSpec } : {}),
    });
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
  const regIndexMap = killed ? null : buildSkillRegIndexMap(reg);
  const teachableSkills: NpcTextVM['teachableSkills'] = killed
    ? []
    : npc.teachable_skills
        .map((t, origIndex): [NpcTextVM['teachableSkills'][number], SkillDef | undefined, number] => {
          const ev = evaluateTeachableSkill(effectiveState, t, reg);
          if (ev.blockedBy === 'exp' && (blockedByExpMinReq === null || ev.expReq < blockedByExpMinReq)) {
            blockedByExpMinReq = ev.expReq;
          }
          const def = reg.getSkill(t.skill_id);
          const tier: SkillTier = def ? deriveSkillTier(def) : 0;
          const { blockedReason, ...base } = ev;
          return [blockedReason ? { ...base, tier, disabledReason: blockedReason } : { ...base, tier }, def, origIndex];
        })
        .sort(
          (a, b) =>
            (a[1] && b[1] ? compareSkillRank(a[1], b[1], regIndexMap!) : 0) ||
            b[0].maxLevel - a[0].maxLevel ||
            a[2] - b[2],
        )
        .map((entry) => entry[0]);

  const shop = buildNpcShopVM(effectiveState, npc, killed, reg);
  const forge = buildNpcForgeVM(effectiveState, npc, killed, reg);
  return {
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
    ...(npc.title ? { title: npc.title } : {}),
    ...(perceived.detailHint ? { realmHint: perceived.detailHint } : {}),
    ...(shop ? { shop } : {}),
    ...(forge ? { forge } : {}),
    ...(npc.bounty_board && !killed ? { bountyBoard: npc.bounty_board } : {}),
  };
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
      const disabledReason = enabled ? undefined : formatUnmetReason(state, ch.enable_condition, reg);
      choices.push({
        choiceId: ch.id,
        label: ch.label,
        enabled,
        explanations: explainConditions(state, ch.enable_condition, reg),
        command: { type: 'CHOOSE_DIALOGUE', choiceId: ch.id },
        ...(disabledReason ? { disabledReason } : {}),
        ...(ch.requires_confirm
          ? {
              confirmSpec: {
                warningText: ch.confirm_warning ?? `是否确认执行【${ch.label}】？此决定影响深远。`,
                confirmLabel: ch.confirm_label ?? '确认',
                cancelLabel: ch.cancel_label ?? '取消',
                cooldownMs: 400,
              },
            }
          : {}),
      });
    }
  }

  return {
    dialogueId: dlg.id,
    nodeId: active.nodeId,
    npcId: npc.id,
    speakerName: npc.name,
    lookDesc: npc.look_desc,
    visibleLines,
    hasMoreLines,
    choices,
    ...(npc.title ? { speakerTitle: npc.title } : {}),
  };
}

export function buildEnergyPlusCycle(
  currentValue: number,
  maxAllowed: number,
  commandType: 'SET_FP_PLUS' | 'SET_MP_PLUS',
  prefix: string,
): { currentLabel: string; currentValue: number; options: CycleOptionItem[] } {
  const safeMax = Math.max(0, Math.floor(maxAllowed));
  const uniqueSteps = [...new Set([0, Math.floor(safeMax / 3), Math.floor((safeMax * 2) / 3), safeMax])];
  if (currentValue > 0 && currentValue <= safeMax && !uniqueSteps.includes(currentValue)) {
    let bestIdx = -1;
    let bestDiff = Infinity;
    for (let i = 1; i < uniqueSteps.length; i += 1) {
      const diff = Math.abs(uniqueSteps[i]! - currentValue);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    if (bestIdx > 0) uniqueSteps[bestIdx] = currentValue;
  }
  const fmt = (v: number): string => (v === 0 ? `${prefix}0` : `${prefix}+${v}`);
  return {
    currentLabel: fmt(currentValue),
    currentValue,
    options: uniqueSteps.slice(0, 4).map((val) => ({
      label: fmt(val),
      value: val,
      command: { type: commandType, value: val },
    })),
  };
}

export function selectCombatTextDeck(
  state: GameState,
  reg: ContentRegistry,
): CombatTextDeckVM | null {
  const c = state.activeCombat;
  const npc = c ? resolveCombatNpc(state, c.enemyId, reg) : undefined;
  if (!c || !npc) return null;

  const p = state.player;
  const isBalanced = state.config.combatFreeActionMode === 'balanced';
  const d = derivePlayerStats(p, reg);
  const specials: CombatTextDeckVM['specials'] = [];

  for (const { skill, move, blockedByDisarm } of collectPlayerCombatActives(state, reg)) {
    const learnedLv = p.skills[skill.id]?.level ?? 0;
    const rawCd = Math.max(0, c.playerCooldowns[move.id] ?? 0);
    const cd = move.cooldown_rounds > 0 ? Math.min(move.cooldown_rounds, rawCd) : rawCd;
    const disabledReason = blockedByDisarm
      ? '已缴械（战后自动取回）'
      : c.playerStunRounds > 0
        ? '定身中'
        : learnedLv < move.unlock_level
          ? `需${move.unlock_level}级`
          : cd > 0
            ? `冷却${cd}合`
            : p.fp < move.fp_cost
              ? `内力${p.fp}/${move.fp_cost}`
              : undefined;

    specials.push({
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
      enabled: !disabledReason,
      command: { type: 'COMBAT_SPECIAL', activeId: move.id },
      ...(disabledReason ? { disabledReason } : {}),
    });
  }

  const inhaleDisabledReason =
    isBalanced && c.playerStunRounds > 0
      ? '定身中'
      : p.hp >= p.maxhp
        ? '外伤已满'
        : p.fp <= 0
          ? '内力不足'
          : undefined;

  const isSpar = c.mode === 'spar';
  const fleeDisabledReason = isSpar
    ? undefined
    : npc.is_boss
      ? 'Boss战不可逃跑'
      : c.playerStunRounds > 0
        ? '定身中'
        : undefined;

  const limTag: ActionCostTag = isBalanced ? '·限1' : '·免';
  return {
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
      costTag: isBalanced ? '耗合' : '·免',
      enabled: !inhaleDisabledReason,
      command: { type: 'COMBAT_INHALE' },
      ...(inhaleDisabledReason ? { disabledReason: inhaleDisabledReason } : {}),
    },
    itemActionCostTag: limTag,
    switchActionCostTag: limTag,
    fleeAction: {
      label: isSpar ? '收手' : '逃跑',
      costTag: '耗合',
      enabled: !fleeDisabledReason,
      command: { type: 'COMBAT_FLEE' },
      ...(fleeDisabledReason ? { disabledReason: fleeDisabledReason } : {}),
    },
    fpPlusCycle: buildEnergyPlusCycle(
      p.fpPlus,
      Math.min(p.maxfp, Math.floor(d.slots.force.effectiveLevel / 2)),
      'SET_FP_PLUS',
      '加力',
    ),
    ...(c.phase === 'post_combat_choice'
      ? { postCombatChoices: buildPostCombatChoiceBlock({ ...state, eventSeq: state.eventSeq }, npc) }
      : {}),
  };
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

  const moralsLabel = formatMoralsLabel(p.morals);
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

  // Coordinate Huajian face-passive with youthfulness without regressing realms >= 44 or altering baseline when 0
  const effectiveAgeRealm = computeEffectiveAgeRealmIndex(d.realmIndex, d.facePassiveBonus);
  const apparentAge = computeApparentAge(p.age, effectiveAgeRealm);
  const apparentAgeLabel = formatApparentAgeTierLabel(apparentAge);
  const agelessTag = formatAgelessAuraTag(p.age, apparentAge, effectiveAgeRealm);
  const ageDisplayText = formatAgeDisplayText(p.age, effectiveAgeRealm);

  const faceInfo = computeFaceLevel(d.face, p.age);
  const faceLabel = faceInfo.isChild
    ? reg.realms.appearance.youth_desc
    : (reg.realms.appearance.tiers[faceInfo.level] ?? reg.realms.appearance.tiers[0] ?? '相貌平平');

  const injuryPct = Math.round((p.maxhp * 100) / Math.max(1, d.fullHp));

  const m = d.mastery;
  const masteryLines: string[] = [];
  if (m.excessCount > 0) {
    const pushLine = (prefix: string, items: Array<[string, number, string?]>): void => {
      const text = items
        .filter(([, v]) => v > 0)
        .map(([k, v, suf]) => `${k}+${v}${suf ?? ''}`)
        .join(' · ');
      if (text) masteryLines.push(prefix + text);
    };
    pushLine(`武学底蕴（兼修${m.excessCount}门）：`, [
      ['根骨', m.bon],
      ['敏捷', m.agi],
      ['臂力', m.str],
      ['悟性', m.int],
    ]);
    pushLine('底蕴增幅：', [
      ['气血', m.extraFullHp],
      ['内限', m.extraFullFp],
      ['潜能', m.idlePotPct, '%'],
    ]);
  }
  const masterySkillLine =
    masteryLines.length > 0
      ? `博采众长（兼修${m.excessCount}门生效）：已汇入人物四维血内${m.idlePotPct > 0 ? ` · 潜能+${m.idlePotPct}%` : ''} · 同系追赶+35%`
      : undefined;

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
    ...(masteryLines.length > 0 ? { masteryLines } : {}),
    ...(masterySkillLine ? { masterySkillLine } : {}),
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
  const [effectiveState, effExp, effPotential] = applyLiveResourceOverrides(state, liveOverrides);
  const p = effectiveState.player;
  const d = derivePlayerStats(p, reg);
  const items: SkillTextItem[] = [];
  const maxSkillLevel = reg.balance.character.max_skill_level;

  const teachersBySkill = new Map<string, Array<[NodeDef, NpcDef, TeachableSkillDef]>>();
  for (const node of reg.nodes) {
    for (const npc of getLivingStaticNodeNpcs(effectiveState, node, reg)) {
      for (const teachEntry of npc.teachable_skills) {
        let arr = teachersBySkill.get(teachEntry.skill_id);
        if (!arr) teachersBySkill.set(teachEntry.skill_id, (arr = []));
        arr.push([node, npc, teachEntry]);
      }
    }
  }

  const visitedSet = new Set(effectiveState.visitedNodeIds);

  const resolveBestTeacherHint = (skillId: string): SkillTeacherHint | undefined => {
    const candidates = teachersBySkill.get(skillId);
    if (!candidates?.length) return undefined;

    let bestScore = -1;
    let bestHint: SkillTeacherHint | undefined;

    for (const [node, npc, teachEntry] of candidates) {
      const ev = evaluateTeachableSkill(effectiveState, teachEntry, reg);
      const inCurrentRoom = node.id === effectiveState.currentNodeId;
      const openBlock = ev.blockedBy !== 'condition' && ev.blockedBy !== 'max_level';
      const baseTier =
        (ev.canLearn ? 300 : openBlock ? 200 : ev.blockedBy === 'max_level' ? 80 : 20) +
        (inCurrentRoom ? (ev.canLearn || openBlock ? 200 : 40) : 0);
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
    let mismatchWarning: string | undefined;
    for (const slot of Object.keys(p.equippedSkills) as SkillSlotKey[]) {
      if (p.equippedSkills[slot] === skillId) {
        if (!equippedSlot) equippedSlot = slot;
        if (!mismatchWarning && d.slots[slot].mismatchWarning) {
          mismatchWarning = d.slots[slot].mismatchWarning;
        }
      }
    }

    const reqBasicDef = def.required_basic ? reg.getSkill(def.required_basic) : undefined;
    const reqBasicLv = def.required_basic ? (p.skills[def.required_basic]?.level ?? 0) : 0;
    const requiredBasicName = def.required_basic ? (reqBasicDef?.name ?? def.required_basic) : undefined;
    const effectiveLevel = def.is_basic
      ? Math.floor(learned.level / 2)
      : Math.floor(reqBasicLv / 2) + learned.level;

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

    const reqMaxFp = effectiveLevel * def.practice_constraints.require_maxfp_ratio;
    const practiceBlockedReason = !allowPractice
      ? '需找师父学'
      : hardBlockedReason ??
        (def.practice_constraints.require_no_internal_injury && p.maxhp < d.fullHp
          ? '有内伤，请先疗伤'
          : def.slot_category === 'weapon' && (!d.hasWeapon || d.weaponType !== def.weapon_type)
            ? `缺${def.weapon_type ? (WEAPON_TYPE_LABELS_ZH[def.weapon_type] ?? '对应') : '对应'}类兵器`
            : p.maxfp < reqMaxFp
              ? `内力上限需 ≥ ${reqMaxFp}`
              : undefined);

    const studyPotBlockedReason = !allowPractice
      ? '需找师父学'
      : learned.level < 1
        ? '尚未入门'
        : hardBlockedReason ?? (effPotential < 1 ? '潜能不足' : undefined);

    const teacherHint = resolveBestTeacherHint(skillId);

    const martialActives = def.actives.filter((a) => a.kind === 'martial');
    items.push({
      skillId,
      name: def.name,
      tier: deriveSkillTier(def),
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
      canPractice: !practiceBlockedReason,
      canStudyPot: !studyPotBlockedReason,
      ...(requiredBasicName !== undefined ? { requiredBasicName, requiredBasicLevel: reqBasicLv } : {}),
      ...(mismatchWarning ? { mismatchWarning } : {}),
      ...(practiceBlockedReason ? { practiceBlockedReason } : {}),
      ...(studyPotBlockedReason ? { studyPotBlockedReason } : {}),
      ...(hardBlockedReason ? { hardBlockedReason } : {}),
      ...(teacherHint ? { teacherHint } : {}),
      ...(martialActives.length > 0
        ? {
            actives: martialActives.map((a) => ({
              id: a.id,
              name: a.name,
              fpCost: a.fp_cost,
              cooldownRounds: a.cooldown_rounds,
              unlockLevel: a.unlock_level,
              unlocked: learned.level >= a.unlock_level,
            })),
          }
        : {}),
    });
  }

  const regIndexMap = buildSkillRegIndexMap(reg);
  items.sort((a, b) => compareSkillDefsStatic(reg.getSkill(a.skillId)!, reg.getSkill(b.skillId)!, regIndexMap));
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

export function selectInventoryTextList(
  state: GameState,
  reg: ContentRegistry,
  liveOverrides?: LiveResourceOverrides,
): InventoryTextVM {
  const [effectiveState, effExp, effPotential] = applyLiveResourceOverrides(state, liveOverrides);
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
        const expReq = sk && sk.slot_category !== 'knowledge' ? computeExpGateForSkillLevel(currentLevel) : 0;
        const disabledReason = effectiveState.activeCombat
          ? '战中不可研读'
          : curLit < minLit
            ? `需${litSkill?.name ?? '读书识字'} ${minLit} 级（当前 ${curLit} 级${litWhereHint}）`
            : ms.condition && !evaluateCondition(effectiveState, ms.condition, reg)
              ? (formatUnmetReason(effectiveState, ms.condition, reg) ?? '条件未达')
              : currentLevel >= ms.max_level
                ? `已研至上限（${ms.max_level} 级）`
                : effPotential < 1
                  ? '潜能不足'
                  : expReq > 0 && effExp < expReq
                    ? `需实战经验 ≥ ${expReq}`
                    : undefined;

        return {
          itemId: entry.itemId,
          skillId: ms.skill_id,
          skillName: sk?.name ?? ms.skill_id,
          currentLevel,
          maxLevel: ms.max_level,
          canStudy: !disabledReason,
          willJoinFreePractitioner: isUnaffiliated,
          ...(disabledReason ? { disabledReason } : {}),
        };
      });
    }

    return {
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
      ...(diff?.length ? { equipDiff: diff } : {}),
      ...(equipStatsBrief ? { equipStatsBrief } : {}),
      ...(effectBrief ? { effectBrief } : {}),
      ...(manualActions?.length ? { manualActions } : {}),
    };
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

    const fit: SectAffinityHint['fit'] =
      rules.length === 0 || metCount === rules.length
        ? 'ideal'
        : sect.hard_innate_gate || metCount === 0
          ? 'mismatch'
          : 'possible';
    const hint = fit === 'mismatch' ? (sect.gate_warning_hint ?? sect.affinity_hint) : sect.affinity_hint;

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
 * (一键调息 / 三态打坐 / 宿歇 / 挂机修内速率) consumed by mobile-web & CLI.
 */
export function selectRestMenuPreview(
  state: GameState,
  reg: ContentRegistry,
  liveOverrides?: LiveResourceOverrides,
): RestMenuPreviewVM {
  const [effectiveState] = applyLiveResourceOverrides(state, liveOverrides);
  const p = effectiveState.player;
  const d = derivePlayerStats(p, reg);
  const cfg = reg.balance.cultivation;
  const inCombat = state.activeCombat !== null;
  const forceSlot = d.slots.force;
  const hasActiveSectForce = isActiveSectForce(forceSlot);
  const curNode = reg.getNode(state.currentNodeId);
  const isSafeZone = curNode?.safe_zone === true;
  const hasInternalInjury = p.maxhp < d.fullHp;
  const [spot, restCode, cooldownRemainingSec] = checkRestSpotState(effectiveState, d.fullHp, reg);

  const missingHp = Math.max(0, p.maxhp - p.hp);
  const inhaleDisabledReason = inCombat
    ? '请使用战内吸气'
    : missingHp <= 0
      ? hasInternalInjury
        ? '外伤已满（内伤请疗伤或服药）'
        : '气血充盈'
      : p.fp <= 0
        ? '内力不足'
        : undefined;
  const [inhaleFpCost, inhaleRecoveredHp, inhalePartial] = inhaleDisabledReason
    ? [0, 0, false]
    : computeInhaleOutcome(missingHp, p.fp, forceSlot.effectiveLevel);

  const [minHealMaxHp, meetsHealLvFp, estimatedRecover] = getHealInjuryGate(p, d.fullHp, forceSlot.effectiveLevel, cfg);
  const healReqStr = `内功修为${cfg.heal_min_force_lv}级·内力上限${cfg.heal_min_maxfp}；可先吃金创药或去客栈休息`;
  const healDisabledReason = inCombat
    ? '战中不可运功疗伤'
    : !hasInternalInjury
      ? '无内伤'
      : !meetsHealLvFp
        ? `需${healReqStr}`
        : p.maxhp < minHealMaxHp
          ? '内伤过重（上限不足三成），请快吃【金创药】或去客栈休息'
          : p.fp < cfg.heal_min_fp
            ? `当前内力不足${cfg.heal_min_fp}（请先打坐回气）`
            : undefined;

  const restDisabledReason = restCode
    ? [
        '战中不可休息',
        '需去客栈或床榻',
        '气血与内力已满，无需休息',
        '床榻仅复外伤与内力，内伤请疗伤或去客栈休息',
        `刚休息过，还需 ${cooldownRemainingSec} 秒`,
      ][restCode - 1]
    : undefined;

  const canHealByForce = hasInternalInjury && meetsHealLvFp && p.maxhp >= minHealMaxHp;
  let autoRecoverSpot: 'inn' | 'bed' | null = null;
  let autoRecoverDisabledReason: string | undefined;
  if (inCombat) autoRecoverDisabledReason = '战中请用吸气或吃药';
  else if (p.hp >= d.fullHp && p.maxhp >= d.fullHp && p.fp >= p.maxfp) {
    autoRecoverDisabledReason = '气血与内力均已全满';
  } else if (spot === 'inn' && cooldownRemainingSec === 0) autoRecoverSpot = 'inn';
  else if (spot === 'bed' && cooldownRemainingSec === 0 && (p.hp < p.maxhp || p.fp < p.maxfp)) autoRecoverSpot = 'bed';
  else if (hasActiveSectForce && p.maxfp === 0) {
    autoRecoverDisabledReason = hasInternalInjury
      ? '有内伤且内力上限为 0，请先吃金创药或去客栈休息治好内伤'
      : '内力上限为 0，请先打坐修内';
  } else if (
    !(
      (canHealByForce && (p.fp >= cfg.heal_min_fp || (hasActiveSectForce && p.maxfp >= cfg.heal_min_fp))) ||
      (p.hp < p.maxhp && (p.fp > 0 || (hasActiveSectForce && p.maxfp > 0))) ||
      (hasActiveSectForce && p.maxfp > 0 && p.fp < p.maxfp)
    )
  ) {
    autoRecoverDisabledReason =
      hasInternalInjury && p.maxhp < minHealMaxHp
        ? '内伤过重，请吃【金创药】或去客栈休息'
        : hasInternalInjury
          ? `疗伤需${healReqStr}`
          : '需装配门派内功或去客栈休息';
  }

  const condensePerPot = Math.max(3, Math.floor(d.bon / 7));
  const missingMaxFp = Math.max(0, d.fullFp - p.maxfp);
  let recommendedMode: RestMenuPreviewVM['meditate']['recommendedMode'] = 'breakthrough';
  let canBreakthrough = false;
  let canCondense = false;
  let meditateDisabledReason: string | undefined;

  if (inCombat) meditateDisabledReason = '战中不可打坐';
  else if (!hasActiveSectForce) meditateDisabledReason = '需先学并装配门派/武馆内功（仅基本内功不能打坐）';
  else if (d.fullFp <= 0) meditateDisabledReason = '内功等级尚浅';
  else if (p.maxfp < d.fullFp) {
    canCondense = p.potential >= 1;
    if (isSafeZone && !hasInternalInjury) canBreakthrough = true;
    else {
      meditateDisabledReason =
        !isSafeZone && hasInternalInjury
          ? '此地非安全区且身负内伤，请先治好内伤并回安全区免费打坐'
          : hasInternalInjury
            ? '身负内伤，请先疗伤、吃金创药或去客栈休息后再免费打坐'
            : '此地非安全区，请先回安全区免费打坐修内';
    }
  } else if (p.fp < p.maxfp && p.maxfp > 0) recommendedMode = 'refill';
  else meditateDisabledReason = formatForceCapMsg(p.maxfp, d.fullFp, false);

  const dis = (r?: string) => (r ? { disabledReason: r } : {});
  return {
    inCombat,
    hasActiveSectForce,
    activeForceName: hasActiveSectForce ? (forceSlot.activeSkill?.name ?? null) : null,
    autoRecover: { enabled: !autoRecoverDisabledReason, usesRestSpot: autoRecoverSpot, ...dis(autoRecoverDisabledReason) },
    inhale: {
      enabled: !inhaleDisabledReason,
      missingHp,
      fpCost: inhaleFpCost,
      recoveredHp: inhaleRecoveredHp,
      partial: inhalePartial,
      ...dis(inhaleDisabledReason),
    },
    heal: { enabled: !healDisabledReason, fpCost: cfg.heal_fp_cost, estimatedRecover, ...dis(healDisabledReason) },
    meditate: {
      enabled: !meditateDisabledReason,
      recommendedMode,
      canBreakthrough,
      canCondense,
      condensePerPot,
      condenseNeededPot: missingMaxFp > 0 ? Math.ceil(missingMaxFp / condensePerPot) : 0,
      currentFp: p.fp,
      maxFp: p.maxfp,
      fullFp: d.fullFp,
      breakthroughTarget: Math.max(10, p.maxfp * cfg.meditate_breakthrough_multiplier),
      ...dis(meditateDisabledReason),
    },
    rest: { enabled: !restDisabledReason, spot, cooldownRemainingSec, ...dis(restDisabledReason) },
    idleRates: computeIdleRates(effectiveState, reg),
  };
}

const DIR_HINT_ZH = unpackMap(
  'north:北 south:南 east:东 west:西 northeast:东北 northwest:西北 southeast:东南 southwest:西南 up:上 down:下 enter:内 out:外',
) as Record<Direction, string>;

function extractGuaranteedExpGain(effects: readonly EffectExpr[] | undefined, depth = 0): number {
  if (!effects || depth > 4) return 0;
  let total = 0;
  for (const eff of effects) {
    if (eff.type === 'add_stat' && eff.key === 'exp' && eff.delta > 0) total += eff.delta;
    else if (eff.type === 'random_branch') {
      const m = Math.min(...eff.branches.map((b) => extractGuaranteedExpGain(b.effects, depth + 1)));
      if (Number.isFinite(m) && m > 0) total += m;
    }
  }
  return total;
}

function hasMatchingEffect(
  effects: readonly EffectExpr[] | undefined,
  pred: (eff: EffectExpr) => boolean,
  depth = 0,
): boolean {
  return Boolean(
    effects &&
      depth <= 4 &&
      effects.some(
        (eff) =>
          pred(eff) ||
          (eff.type === 'random_branch' && eff.branches.some((b) => hasMatchingEffect(b.effects, pred, depth + 1))),
      ),
  );
}

function hasRiskyOrCostlyEffect(effects: readonly EffectExpr[] | undefined, disallowRemoveItem = false): boolean {
  return hasMatchingEffect(
    effects,
    (eff) =>
      eff.type === 'start_combat' ||
      eff.type === 'join_sect' ||
      eff.type === 'trigger_ending' ||
      (disallowRemoveItem && eff.type === 'remove_item') ||
      (eff.type === 'add_stat' && eff.delta < 0),
  );
}

function extractPrimarySkillCondition(cond: ConditionExpr | null | undefined): [string, number] | null {
  if (!cond) return null;
  if ('type' in cond && cond.type === 'skill' && (cond.op === '>=' || cond.op === '==')) {
    return [cond.skill_id, cond.value];
  }
  if ('all' in cond) {
    for (const child of cond.all) {
      const found = extractPrimarySkillCondition(child);
      if (found) return found;
    }
  }
  return null;
}

function isChoreEnableConditionEligible(
  state: GameState,
  cond: ConditionExpr | null | undefined,
  reg: ContentRegistry,
): 0 | 1 | 2 {
  if (!cond || evaluateCondition(state, cond, reg)) return 2;
  if ('type' in cond && cond.type === 'cooldown_ready') return 1;
  if ('all' in cond) {
    let sawCd = false;
    for (const child of cond.all) {
      const st = isChoreEnableConditionEligible(state, child, reg);
      if (st === 0) return 0;
      if (st === 1) sawCd = true;
    }
    return sawCd ? 1 : 2;
  }
  return 0;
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
  if (state.activeCombat || state.activeDialogue) return null;

  const [es, effExp, effPotential] = applyLiveResourceOverrides(state, liveOverrides);
  const p = es.player;
  const d = derivePlayerStats(p, reg);
  const curNode = reg.getNode(es.currentNodeId);
  const tip = (s: string): string => `提示：${s}`;
  const evCond = (c: ConditionExpr | null | undefined): boolean => evaluateCondition(es, c, reg);
  const entryChoices = (npc: NpcDef): readonly DialogueChoiceDef[] => {
    const dlg = npc.dialogue_root ? reg.getDialogue(npc.dialogue_root) : undefined;
    return dlg?.nodes[dlg.entry_node ?? 'start']?.choices ?? [];
  };

  // 1) HP or internal injury damaged
  if (p.hp < d.fullHp || p.maxhp < d.fullHp) {
    if (curNode?.rest_spot === 'inn') return tip('气血有损，点右下「休整 → 客栈休息」免费回满');
    const innNode = reg.nodes.find((n) => n.rest_spot === 'inn');
    return tip(innNode ? `气血有损，点右下「休整」恢复，或去${innNode.name}免费休息` : '气血有损，点右下「休整」恢复气血');
  }

  // 2) Completed active bounty -> guide back to issuer NPC to claim reward (prioritized above rumors)
  if (es.activeBounty?.status === 'completed') {
    const issuerNpcId = es.activeBounty.issuerNpcId;
    const issuerName = reg.getNpc(issuerNpcId)?.name ?? '发榜人';
    const issuerNode = reg.nodes.find((n) => n.npcs.includes(issuerNpcId));
    return tip(
      issuerNode?.id === es.currentNodeId
        ? `悬赏已完成，点「${issuerName}」交付领赏`
        : issuerNode
          ? `悬赏已完成，回「${issuerNode.name}」找${issuerName}交付领赏`
          : `悬赏已完成，回去找${issuerName}交付领赏`,
    );
  }

  // 3) Single skill scan for novice check, inner-force unlock, special FP needs & unaffiliated growth
  let learnedSkillCount = 0;
  let learnedNonBasicForce: SkillDef | null = null;
  let minSpecialFpCost = 0;
  let maxMartialLv = 0;
  for (const [id, entry] of Object.entries(p.skills)) {
    if (entry.level <= 0) continue;
    learnedSkillCount += 1;
    const def = reg.getSkill(id);
    if (!def) continue;
    if (def.slot_category !== 'knowledge' && entry.level > maxMartialLv) maxMartialLv = entry.level;
    if (def.is_basic) continue;
    if (!learnedNonBasicForce && def.slot_category === 'force') learnedNonBasicForce = def;
    for (const mv of def.actives) {
      if (mv.kind === 'martial' && mv.fp_cost > 0 && entry.level >= mv.unlock_level) {
        if (minSpecialFpCost === 0 || mv.fp_cost < minSpecialFpCost) minSpecialFpCost = mv.fp_cost;
      }
    }
  }

  if (learnedSkillCount === 0) {
    let teacherInfo: [NodeDef, NpcDef] | null = null;
    for (const node of reg.nodes) {
      for (const npc of getLivingStaticNodeNpcs(es, node, reg)) {
        if (npc.role_tag !== 'teacher') continue;
        if (npc.teachable_skills.some((ts) => (reg.getSkill(ts.skill_id)?.slot_category ?? 'knowledge') !== 'knowledge')) {
          teacherInfo = [node, npc];
          break;
        }
        teacherInfo ??= [node, npc];
      }
      if (teacherInfo && teacherInfo[1].teachable_skills.some((ts) => (reg.getSkill(ts.skill_id)?.slot_category ?? 'knowledge') !== 'knowledge')) break;
    }
    if (teacherInfo) {
      const [tNode, tNpc] = teacherInfo;
      if (tNode.id === es.currentNodeId) return tip(`点「${tNpc.name}」交谈，领取入门装备并学武`);
      const dest = `去「${tNode.name}」找${tNpc.name}`;
      const hit = bfsReachableNodes(es, es.currentNodeId, reg, Infinity, tNode.id)[0];
      const firstHop = hit ? reg.getNode(hit.firstHopId) : undefined;
      return tip(
        hit && firstHop
          ? `往${DIR_HINT_ZH[hit.firstDir]}${hit.hops === 1 ? '' : `经${firstHop.name}`}${dest}，领入门装备并学武`
          : `${dest}交谈，领入门装备并学武`,
      );
    }
  }

  // 4) Potential >= 20 with live teacher(s) in the current room — evaluated via shared evaluateTeachableSkill truth
  if (effPotential >= 20 && curNode) {
    const presentNpcs = getVisibleNodeNpcs(es, curNode, reg).filter((n) => !isNpcKilled(es, n.id));
    let minExpReq: number | null = null;
    for (const teacher of presentNpcs) {
      if (teacher.role_tag !== 'teacher' && teacher.teachable_skills.length === 0) continue;
      for (const ts of teacher.teachable_skills) {
        const ev = evaluateTeachableSkill(es, ts, reg);
        if (ev.canLearn) return tip(`现有 ${effPotential} 潜能，点「${teacher.name}」可学武升级`);
        if (ev.blockedBy === 'exp' && (minExpReq === null || ev.expReq < minExpReq)) minExpReq = ev.expReq;
      }
    }

    if (minExpReq !== null) {
      const expLead = `实战经验不足（当前 ${effExp}，下级需 ${minExpReq}）`;
      let bestDlg: [NpcDef, DialogueChoiceDef, SkillDef | null, [string, number] | null, number] | null = null;
      for (const npc of presentNpcs) {
        for (const ch of entryChoices(npc)) {
          if (
            ch.requires_confirm ||
            !evCond(ch.visibility_condition) ||
            !evCond(ch.enable_condition) ||
            hasRiskyOrCostlyEffect(ch.effects) ||
            extractGuaranteedExpGain(ch.effects) <= 0
          ) {
            continue;
          }
          const learnEff = ch.effects?.find((e) => e.type === 'learn_skill');
          const dSkill = learnEff && learnEff.type === 'learn_skill' ? (reg.getSkill(learnEff.skill_id) ?? null) : null;
          const tier = dSkill ? 1 : !ch.effects?.some((e) => e.type === 'mark_cooldown') ? 2 : 3;
          if (!bestDlg || tier < bestDlg[4]) {
            bestDlg = [npc, ch, dSkill, extractPrimarySkillCondition(ch.enable_condition), tier];
            if (tier === 1) break;
          }
        }
        if (bestDlg?.[4] === 1) break;
      }
      if (bestDlg) {
        const [dNpc, dChoice, dSkill, dCond] = bestDlg;
        if (dCond && dSkill) {
          return tip(`「${reg.getSkill(dCond[0])?.name ?? dCond[0]}」已达 ${dCond[1]} 级，点「${dNpc.name}」交谈可领${dSkill.name}与实战经验`);
        }
        return tip(
          dSkill
            ? `点「${dNpc.name}」交谈「${dChoice.label}」，可领${dSkill.name}与实战经验`
            : `${expLead}，点「${dNpc.name}」交谈「${dChoice.label}」可得实战经验`,
        );
      }

      let readyChore: [NodeDef, NpcDef, DialogueChoiceDef] | null = null;
      let cooldownChore: [NodeDef, NpcDef, DialogueChoiceDef] | null = null;
      let hostile: [NodeDef, NpcDef] | null = null;
      for (const { node } of bfsReachableNodes(es, es.currentNodeId, reg, 4)) {
        for (const npc of getVisibleNodeNpcs(es, node, reg)) {
          if (isNpcKilled(es, npc.id)) continue;
          if (!readyChore) {
            for (const ch of entryChoices(npc)) {
              if (
                ch.requires_confirm ||
                !evCond(ch.visibility_condition) ||
                !hasMatchingEffect(ch.effects, (e) => e.type === 'mark_cooldown') ||
                hasRiskyOrCostlyEffect(ch.effects, true) ||
                extractGuaranteedExpGain(ch.effects) <= 0
              ) {
                continue;
              }
              const elig = isChoreEnableConditionEligible(es, ch.enable_condition, reg);
              if (elig === 2) {
                readyChore = [node, npc, ch];
                break;
              }
              if (elig === 1 && !cooldownChore) cooldownChore = [node, npc, ch];
            }
          }
          if (
            !hostile &&
            npc.alignment === 'evil' &&
            npc.killable !== false &&
            !npc.is_boss &&
            (npc.combat_stats.exp_reward ?? 0) > 0 &&
            resolvePerceivedNpcRealm(p, npc, reg).threatLevel === 'normal'
          ) {
            hostile = [node, npc];
          }
        }
        if (readyChore && hostile) break;
      }
      const chore = readyChore ?? cooldownChore;
      const ways: string[] = [];
      if (chore) {
        const lb = chore[2].label;
        const verb = lb.includes('义工') ? '做义工' : lb.includes('打工') ? '打工' : lb.includes('抄') ? '代抄书卷' : '做杂活';
        ways.push(`去${chore[0].name}找${chore[1].name}${verb}`);
      }
      if (hostile) ways.push(`去${hostile[0].name}除恶`);
      return tip(
        ways.length > 0
          ? `${expLead}：可${ways.join('、')}，或等待自动增长`
          : `${expLead}：可通过历练除恶或等待自动增长获取`,
      );
    }
  }

  // 5) Inner-force unlock, equip & free meditation progression (prioritized above rumors)
  const hasActiveSectForce = isActiveSectForce(d.slots.force);
  const needsSpecialFp = minSpecialFpCost > 0 && p.maxfp < minSpecialFpCost;
  const spLead = needsSpecialFp ? '绝招需内力，' : '';

  if (!learnedNonBasicForce && learnedSkillCount > 0) {
    const orderedNodes = curNode ? [curNode, ...reg.nodes.filter((n) => n.id !== curNode.id)] : reg.nodes;
    for (const node of orderedNodes) {
      for (const npc of getLivingStaticNodeNpcs(es, node, reg)) {
        for (const ts of npc.teachable_skills) {
          const sk = reg.getSkill(ts.skill_id);
          if (sk && sk.slot_category === 'force' && !sk.is_basic && evCond(ts.condition)) {
            const lead = spLead || '尚未学会门派内功，';
            return tip(
              node.id === es.currentNodeId
                ? `${lead}点「${npc.name}」学「${sk.name}」即可开启打坐修内`
                : `${lead}可去「${node.name}」找${npc.name}学「${sk.name}」开启打坐修内`,
            );
          }
        }
      }
    }
    if (needsSpecialFp) return tip(`${spLead}先学门派内功再打坐修内`);
  }

  if (learnedNonBasicForce && !hasActiveSectForce) {
    return tip(`${spLead}已学门派内功【${learnedNonBasicForce.name}】，点「武学」装配后即可在「休整」免费打坐修出内力`);
  }

  if (hasActiveSectForce) {
    if (p.maxfp < d.fullFp) {
      if (curNode?.safe_zone === true) return tip(`${spLead}点右下「休整 → 打坐修内」免费拉满内力与血上限`);
      if (needsSpecialFp) return tip(`${spLead}回安全区点右下「休整 → 打坐修内」即可修出内力`);
    } else if (needsSpecialFp) {
      return tip(`${spLead}先升内功再打坐修内`);
    }
  }

  // 6) Unaffiliated player with solid starter foundation on multi-region world -> guide out of town to join sects
  if (
    (p.sectId === null || p.sectId === reg.naming.unaffiliated_sect_id) &&
    reg.regions.length > 1 &&
    (effExp >= 800 || maxMartialLv >= 20)
  ) {
    const starterRegionId = reg.getRegionForNode(reg.balance.character.starter_node_id)?.region_id;
    const leavePrefix =
      starterRegionId !== undefined && reg.getRegionForNode(es.currentNodeId)?.region_id === starterRegionId
        ? '出镇'
        : '';
    return tip(`根基已成，可${leavePrefix}前往中原各处寻访门派拜师，或研读秘籍成散人（点左上地名可看江湖总览）`);
  }

  // 7) Latest unresolved rumor
  for (let i = es.rumors.length - 1; i >= 0; i -= 1) {
    const rumor = es.rumors[i];
    if (rumor && rumor.status !== 'resolved') return `传闻：${rumor.text}`;
  }

  return null;
}

export { explainConditions };
