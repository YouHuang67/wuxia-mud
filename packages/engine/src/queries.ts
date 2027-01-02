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
import { resolveLookAttitudeSuffix } from './banter.js';
import { BOUNTY_ENEMY_ID_PREFIX, getBountyEligibility, resolveCombatNpc } from './bounty.js';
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
  evalPracticeHardGate,
  formatForceCapMsg,
  getHealInjuryGate,
  getLiteracyHintInfo,
} from './cultivation.js';
import {
  canFitInInventory,
  checkRestSpotState,
  computePawnSellPrice,
  isItemPawnable,
  isOnlyPoisonStatus,
} from './effects.js';
import {
  FORGE_BASE_GOLD_COST,
  FORGE_MIN_EXP,
  SUFFIX_LABELS,
  computeReforgeRequirements,
  formatForgeConditionUnmetReason,
  resolvePlayerItemDef,
  wcExt,
  wcMsg,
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
  clampInt,
  computeApparentAge,
  computeEffectiveAgeRealmIndex,
  computeExpGateForSkillLevel,
  computeFaceLevel,
  computeInhaleOutcome,
  computeMaxFpPlus,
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
import { derivePlayerStats, deriveSkillTier, isActiveSectForce, isUnaffiliatedSect, resolvePerceivedNpcRealm } from './stats.js';

export { deriveSkillTier } from './stats.js';

const dis = (disabledReason?: string) => (disabledReason ? { disabledReason } : {});
const opt = <T extends Record<string, unknown>>(o: T): Partial<T> => {
  const r: Record<string, unknown> = {};
  for (const k in o) if (o[k]) r[k] = o[k];
  return r as Partial<T>;
};
const mkConfirm = (warningText: string, confirmLabel: string, cancelLabel: string): ConfirmSpec => ({
  warningText,
  confirmLabel,
  cancelLabel,
  cooldownMs: 400,
});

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
  const p = state.player, d = derivePlayerStats(p, reg), loc = reg.getNode(state.currentNodeId)?.name ?? state.currentNodeId;
  const fmtR = (k: string, cur: number, max: number, suf = '') => `${k}${max >= 10000 ? `${formatCompactNumber(cur)}/${formatCompactNumber(max)}` : `${cur}/${max}`}${suf}`;
  const hpText = fmtR('血', p.hp, p.maxhp, p.maxhp < d.fullHp ? '(伤)' : ''), fpText = fmtR('内', p.fp, p.maxfp, p.fpPlus > 0 ? `(+${p.fpPlus})` : '');
  const mpText = p.maxmp > 0 || d.fullMp > 0 ? fmtR('法', p.mp, p.maxmp, p.mpPlus > 0 ? `(+${p.mpPlus})` : '') : undefined;
  const c = state.activeCombat, enemy = c ? resolveCombatNpc(state, c.enemyId, reg) : undefined;
  return {
    locationText: loc, timeText: formatShichen(state.virtualTimeSec), realmText: d.realmTitle, hpText, fpText,
    alerts: [...(p.maxhp < d.fullHp ? ['内伤'] : []), ...(state.overflowStash.length > 0 ? ['临时存放'] : [])],
    ...(mpText !== undefined ? { mpText } : {}),
    ...(c ? { combatHeader: { selfLine: `己 ${mpText ? `${hpText} ${fpText} ${mpText}` : `${hpText} ${fpText}`}`, enemyLine: `敌(${enemy?.name ?? c.enemyId}) ${fmtR('血', c.enemyHp, c.enemyMaxHp)}` } } : {}),
  };
}

export function formatCliStatusLine(state: GameState, reg: ContentRegistry): string {
  const h = selectStatusHeader(state, reg);
  return [`【${h.locationText}】`, h.timeText, h.realmText, h.hpText, h.fpText, ...(h.mpText ? [h.mpText] : []), ...(h.alerts.length ? [`〔${h.alerts.join('/')}〕`] : [])].join(' | ');
}

export function selectRoomQuickSummary(state: GameState, reg: ContentRegistry): RoomQuickSummaryVM {
  const node = reg.getNode(state.currentNodeId);
  if (!node) return { nodeId: state.currentNodeId, nodeName: state.currentNodeId, exits: [], npcs: [], backLink: null, shouldFoldExits: false, shouldFoldNpcs: false };
  const exits: RoomQuickExitItem[] = getVisibleNodeExits(state, node, reg).map((ex) => {
    const enabled = evaluateCondition(state, ex.enable_condition, reg);
    return { dir: ex.dir, targetNodeId: ex.target, label: ex.label, enabled, ...dis(enabled ? undefined : formatUnmetReason(state, ex.enable_condition, reg)) };
  });
  const npcs: RoomQuickNpcItem[] = getVisibleNodeNpcs(state, node, reg).map((npc) => {
    const pv = resolvePerceivedNpcRealm(state.player, npc, reg);
    return { npcId: npc.id, name: npc.name, realmName: pv.displayLabel, realmKnown: pv.known, threatLevel: pv.threatLevel, killed: isNpcKilled(state, npc.id), roleGroup: classifyNpcRoleGroup(npc), ...opt({ title: npc.title, realmHint: pv.detailHint }) };
  });
  const prev = state.previousNodeId ? reg.getNode(state.previousNodeId) : undefined;
  return { nodeId: node.id, nodeName: node.name, exits, npcs, backLink: state.previousNodeId && prev ? { targetNodeId: state.previousNodeId, label: `← 返回${prev.name}` } : null, shouldFoldExits: exits.length > CROWD_FOLD_THRESHOLD, shouldFoldNpcs: npcs.length > CROWD_FOLD_THRESHOLD };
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
  const headerBlock = formatRoomHeaderBlock(
    { ...state },
    node,
    reg,
    { brief: options?.forceFull ? false : state.config.briefMode === 'first_full_revisit_brief' },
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
  return formatAsciiMapBlock({ ...state }, reg, scope);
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
export function evaluateFlyToAnchorEligibility(state: GameState, anchorId: string, reg: ContentRegistry): FlyEligibilityResult {
  const deny = (reason: string): FlyEligibilityResult => ({ allowed: false, reason }), entry = reg.flyAnchorsById.get(anchorId);
  if (!entry) return deny(wcExt(reg, 261, '目标不存在'));
  const { nodeId, anchor: a } = entry, cur = reg.getNode(state.currentNodeId), p = state.player;
  if (!state.visitedNodeIds.includes(nodeId)) return deny(wcExt(reg, 262, '未踏足此地'));
  if (state.activeCombat) return deny(wcExt(reg, 263, '战斗中不可用'));
  if (!cur?.outdoor && !cur?.safe_zone) return deny(wcMsg(reg, 22, '险境室内禁飞'));
  if (nodeId === state.currentNodeId) return deny('你已身在此处');
  const dLv = derivePlayerStats(p, reg).slots.dodge.effectiveLevel;
  return dLv < a.min_dodge_efflv ? deny(wcExt(reg, 79, '条件不足', a.min_dodge_efflv, dLv)) : p.maxfp < a.fp_cost ? deny(wcExt(reg, 80, '内力不足', a.fp_cost, p.maxfp)) : p.fp < a.fp_cost ? deny(wcExt(reg, 81, '内力不足', a.fp_cost, p.fp)) : { allowed: true };
}

export function selectFlyAnchorsTextList(state: GameState, reg: ContentRegistry): FlyAnchorTextItem[] {
  const list: FlyAnchorTextItem[] = [];
  for (const { nodeId, anchor: a } of reg.flyAnchorsById.values()) {
    if (!state.visitedNodeIds.includes(nodeId)) continue;
    const ck = evaluateFlyToAnchorEligibility(state, a.anchor_id, reg);
    list.push({ anchorId: a.anchor_id, nodeId, label: a.label, isCurrent: nodeId === state.currentNodeId, fpCost: a.fp_cost, minDodgeEffLv: a.min_dodge_efflv, enabled: ck.allowed, ...opt({ regionName: reg.getRegionForNode(nodeId)?.region_name, disabledReason: ck.allowed ? undefined : ck.reason }) });
  }
  return list;
}

const EQUIP_STAT_LABELS = [...unpackPairs('atk:攻击 pdef:防御 hit:命中 eva:闪避'), ...Object.entries(SUFFIX_LABELS)] as ReadonlyArray<readonly [keyof NonNullable<ItemDef['equip_stats']>, string]>;

function formatItemEquipStatsBrief(item: ItemDef): string {
  const es = item.equip_stats;
  return es ? EQUIP_STAT_LABELS.flatMap(([k, l]) => (es[k] ? [`${l}${es[k]! > 0 ? `+${es[k]}` : es[k]}`] : [])).join(' ') : '';
}

function formatConsumableEffectBrief(item: ItemDef): string {
  if (!item.use_effects?.length) return '';
  const acc: Record<string, number> = {};
  let clr = 0;
  for (const e of item.use_effects) {
    if (e.type === 'heal_pct') { const k = e.target === 'hp' ? 'p_hp' : 'p_mhp'; acc[k] = (acc[k] ?? 0) + e.pct_of_full_hp; }
    else if (e.type === 'add_stat' && e.delta > 0) acc[e.key] = (acc[e.key] ?? 0) + e.delta;
    else if (e.type === 'clear_combat_status') clr = Math.max(clr, isOnlyPoisonStatus(e.status, e.statuses) ? 1 : 2);
  }
  const pm = acc['p_mhp'] ?? 0, ph = acc['p_hp'] ?? 0;
  return [
    ...(pm > 0 ? [`${ph > 0 ? '疗内外伤' : '疗内伤'}${Math.round(pm * 100)}%`] : ph > 0 ? [`气血+${Math.round(ph * 100)}%`] : []),
    ...unpackPairs('maxhp:疗内伤 hp:气血+ maxfp:内力上限+ fp:内力+').flatMap(([k, l]) => ((acc[k] ?? 0) > 0 ? [`${l}${acc[k]}`] : [])),
    ...(clr ? [clr === 2 ? '祛毒解厄' : '解毒'] : []),
  ].join(' ');
}

function formatShopItemEffectBrief(item: ItemDef): string {
  const equipBrief = formatItemEquipStatsBrief(item);
  if (equipBrief) return equipBrief;
  const useBrief = formatConsumableEffectBrief(item);
  if (useBrief) return useBrief;
  const firstClause = item.desc.split(/[，。！？]/)[0] ?? item.desc;
  return Array.from(firstClause).slice(0, 14).join('');
}

function buildNpcShopVM(state: GameState, npc: NpcDef, killed: boolean, reg: ContentRegistry): NpcShopVM | undefined {
  if (killed || !npc.shop) return undefined;
  const { mode, stock } = npc.shop, canBuyM = mode === 'buy' || mode === 'both', canPawn = mode === 'pawn' || mode === 'both';
  const buyItems: NpcShopBuyItemVM[] = [], pawnItems: NpcShopPawnItemVM[] = [];
  if (canBuyM && stock) {
    for (const e of stock) {
      const def = reg.getItem(e.item_id);
      if (!def) continue;
      const pr = e.price ?? def.price, dr = state.player.gold < pr ? '银两不足' : !canFitInInventory(state, def, 1, reg) ? '背包已满' : undefined;
      buyItems.push({ itemId: def.id, name: def.name, effectBrief: formatShopItemEffectBrief(def), unitPrice: pr, stackable: def.stackable, canBuy: !dr, canBuyFive: def.stackable && state.player.gold >= pr * 5 && canFitInInventory(state, def, 5, reg), ...dis(dr) });
    }
  }
  if (canPawn) {
    const seen = new Set<string>();
    for (const { itemId, quantity } of state.inventory) {
      if (quantity <= 0 || seen.has(itemId)) continue;
      seen.add(itemId);
      const def = resolvePlayerItemDef(state.player, reg, itemId), ck = def ? isItemPawnable(state, def) : null;
      if (def && ck?.ok && ck.availableQty > 0) pawnItems.push({ itemId: def.id, name: def.name, quantity: ck.availableQty, unitSellPrice: computePawnSellPrice(def.price, reg) });
    }
  }
  return { mode, buyItems, canPawnSell: canPawn, pawnItems };
}

function buildNpcForgeVM(state: GameState, npc: NpcDef, killed: boolean, reg: ContentRegistry): NpcForgeVM | undefined {
  if (killed || !npc.forge_smith) return undefined;
  const cur = state.player.customWeapon ?? null, pend = state.player.pendingCustomWeapon ?? null, hasW = cur !== null;
  const condOk = !npc.forge_condition || evaluateCondition(state, npc.forge_condition, reg);
  const condR = condOk ? undefined : formatForgeConditionUnmetReason(state, npc.forge_condition, reg);
  const chk = (act: string, me: number, cost: number) =>
    state.activeCombat ? `战斗中无法${act}` : !condOk ? (condR ?? '条件未达') : state.player.exp < me ? wcExt(reg, 197, '经验不足', me, state.player.exp) : state.player.gold < cost ? wcExt(reg, 264, '银两不足', cost, state.player.gold) : undefined;
  const fDis = hasW ? wcExt(reg, 265, '已有神兵') : chk('铸兵', FORGE_MIN_EXP, FORGE_BASE_GOLD_COST);
  const rReq = computeReforgeRequirements(cur?.reforgeCount ?? 0);
  const rDis = !hasW ? wcExt(reg, 266, '请先初铸') : pend !== null ? wcExt(reg, 267, '请选新兵') : chk('重铸', rReq.minExp, rReq.goldCost);
  return { hasCustomWeapon: hasW, currentWeapon: cur, pendingWeapon: pend, canForge: !fDis, forgeMinExp: FORGE_MIN_EXP, forgeGoldCost: FORGE_BASE_GOLD_COST, canReforge: !rDis, reforgeMinExp: rReq.minExp, reforgeGoldCost: rReq.goldCost, ...opt({ forgeDisabledReason: fDis, reforgeDisabledReason: rDis }) };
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
      ? ['condition', formatUnmetReason(effectiveState, teachEntry.condition, reg) ?? wcExt(reg, 268, '未满条件')]
      : currentLevel >= teachEntry.max_level
        ? ['max_level', wcExt(reg, 269, '已达上限', teachEntry.max_level)]
        : currentLevel >= globalMaxLevel
          ? ['max_level', wcExt(reg, 270, '已满级', globalMaxLevel)]
          : !learned &&
              Object.keys(effectiveState.player.skills).length >= reg.balance.character.max_learned_skills
            ? ['max_learned_skills', wcExt(reg, 271, '武功已满', reg.balance.character.max_learned_skills)]
            : effPotential < 1
              ? ['potential', '潜能不足']
              : requiresExpGate && effExp < expReq
                ? ['exp', `实战经验需 ≥ ${expReq}`]
                : tuitionGoldCost > 0 && effGold < tuitionGoldCost
                  ? ['gold', wcExt(reg, 272, '学费需 {0} 两', tuitionGoldCost, effGold)]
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
    ...opt({ blockedReason }),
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
    !npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) && !perceived.known && perceived.duelWarning
      ? mkConfirm(perceived.duelWarning, '仍要决斗', '暂且作罢')
      : undefined;

  const actions: NpcTextVM['actions'] = [];
  if (!killed) {
    const pushAct = (label: string, command: NpcTextVM['actions'][number]['command'], extra?: object) =>
      actions.push({ label, command, ...extra });
    if (npc.dialogue_root) pushAct('交谈', { type: 'TALK_NPC', npcId: npc.id });
    if (effectiveState.config.npcCombatEntryMode === 'dual' && npc.can_spar !== false) {
      pushAct('切磋', { type: 'START_COMBAT', npcId: npc.id, mode: 'spar' });
    }
    pushAct(
      effectiveState.config.npcCombatEntryMode === 'dual' ? '决斗' : '战斗',
      { type: 'START_COMBAT', npcId: npc.id, mode: 'duel' },
      opt({ confirmSpec: duelConfirmSpec }),
    );
    if (npc.bounty_board) {
      const elig = getBountyEligibility(effectiveState, npc, reg);
      if (elig.canClaim) pushAct('领赏', { type: 'CLAIM_BOUNTY', npcId: npc.id });
      else {
        pushAct(
          npc.bounty_board === 'righteous' ? '接悬赏' : '接暗榜',
          { type: 'ACCEPT_BOUNTY', npcId: npc.id },
          dis(!elig.canAccept ? elig.disabledReason : undefined),
        );
      }
    }
  }

  let blockedByExpMinReq: number | null = null;
  const regIndexMap = killed ? null : buildSkillRegIndexMap(reg);
  const teachableSkills: NpcTextVM['teachableSkills'] = killed
    ? []
    : npc.teachable_skills
        .map((t) => {
          const ev = evaluateTeachableSkill(effectiveState, t, reg);
          if (ev.blockedBy === 'exp' && (blockedByExpMinReq === null || ev.expReq < blockedByExpMinReq)) {
            blockedByExpMinReq = ev.expReq;
          }
          const def = reg.getSkill(t.skill_id);
          const { blockedReason, ...base } = ev;
          return { ...base, tier: (def ? deriveSkillTier(def) : 0) as SkillTier, ...dis(blockedReason) };
        })
        .sort((a, b) => {
          const da = reg.getSkill(a.skillId);
          const db = reg.getSkill(b.skillId);
          return (da && db ? compareSkillRank(da, db, regIndexMap!) : 0) || b.maxLevel - a.maxLevel;
        });

  const shop = buildNpcShopVM(effectiveState, npc, killed, reg);
  const forge = buildNpcForgeVM(effectiveState, npc, killed, reg);
  const lookAttitude = killed ? undefined : resolveLookAttitudeSuffix(effectiveState, npc, reg);
  return {
    npcId: npc.id,
    name: npc.name,
    alignment: npc.alignment,
    realmName: perceived.displayLabel,
    realmKnown: perceived.known,
    threatLevel: perceived.threatLevel,
    lookDesc: killed ? wcExt(reg, 273, '目标不存在', npc.name) : npc.look_desc,
    killed,
    actions,
    teachableSkills,
    effectiveExp: effExp,
    effectivePotential: effPotential,
    blockedByExpMinReq,
    ...opt({
      title: npc.title,
      realmHint: perceived.detailHint,
      lookAttitude,
      shop,
      forge,
      bountyBoard: !killed ? npc.bounty_board : undefined,
    }),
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
        ...opt({
          disabledReason,
          confirmSpec: ch.requires_confirm
            ? mkConfirm(
                ch.confirm_warning ?? wcExt(reg, 274, '确认执行？', ch.label),
                ch.confirm_label ?? '确认',
                ch.cancel_label ?? '取消',
              )
            : undefined,
        }),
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
    ...opt({ speakerTitle: npc.title }),
  };
}

const FP_TIERS = ['收力', '收力,全力', '收力,半力,全力', '收力,三分力,七分力,全力'];

export function buildEnergyPlusCycle(
  currentValue: number,
  maxAllowed: number,
  commandType: 'SET_FP_PLUS' | 'SET_MP_PLUS',
  prefix: string,
): { currentLabel: string; currentValue: number; options: CycleOptionItem[] } {
  const safeMax = Math.max(0, Math.floor(maxAllowed));
  const clamped = clampInt(currentValue, 0, safeMax);
  const steps = [...new Set([0, Math.floor(safeMax / 3), Math.floor((safeMax * 2) / 3), safeMax])];
  if (clamped > 0 && !steps.includes(clamped)) {
    let bestIdx = 1;
    for (let i = 2; i < steps.length; i += 1) {
      if (Math.abs(steps[i]! - clamped) < Math.abs(steps[bestIdx]! - clamped)) bestIdx = i;
    }
    if (bestIdx < steps.length) steps[bestIdx] = clamped;
  }
  const tiers = (FP_TIERS[steps.length - 1] ?? '收力').split(',');
  const fmt = (val: number, idx: number): string => {
    if (commandType === 'SET_MP_PLUS') return `${prefix}${val ? `+${val}` : 0}`;
    const name = tiers[idx] ?? '全力';
    return prefix ? `${prefix}·${name.slice(0, 2)}` : name;
  };
  const curIdx = steps.indexOf(clamped);
  return {
    currentLabel: fmt(currentValue, curIdx >= 0 ? curIdx : steps.length - 1),
    currentValue,
    options: steps.map((val, idx) => ({ label: fmt(val, idx), value: val, command: { type: commandType, value: val } })),
  };
}

export function selectCombatTextDeck(state: GameState, reg: ContentRegistry): CombatTextDeckVM | null {
  const c = state.activeCombat, npc = c ? resolveCombatNpc(state, c.enemyId, reg) : undefined;
  if (!c || !npc) return null;
  const p = state.player, bal = state.config.combatFreeActionMode === 'balanced', d = derivePlayerStats(p, reg), spar = c.mode === 'spar';
  const specials: CombatTextDeckVM['specials'] = collectPlayerCombatActives(state, reg).map(({ skill, move, blockedByDisarm }) => {
    const rawCd = Math.max(0, c.playerCooldowns[move.id] ?? 0), cd = move.cooldown_rounds > 0 ? Math.min(move.cooldown_rounds, rawCd) : rawCd;
    const dr = blockedByDisarm ? wcExt(reg, 461, '已缴械') : c.playerStunRounds > 0 ? '定身中' : (p.skills[skill.id]?.level ?? 0) < move.unlock_level ? `需${move.unlock_level}级` : cd > 0 ? `冷却${cd}合` : p.fp < move.fp_cost ? `内力${p.fp}/${move.fp_cost}` : undefined;
    return { activeId: move.id, name: move.name, skillName: skill.name, desc: move.desc, unlockLevel: move.unlock_level, cooldownRounds: move.cooldown_rounds, cooldownLeft: cd, costTag: move.consumes_turn ? '耗合' : '·免', fpCost: move.fp_cost, selfStunRounds: move.self_stun_rounds, enabled: !dr, command: { type: 'COMBAT_SPECIAL', activeId: move.id }, ...dis(dr) };
  });
  const lim: ActionCostTag = bal ? '·限1' : '·免';
  const mk = <C>(label: string, costTag: ActionCostTag, command: C, dr?: string) => ({ label, costTag, enabled: !dr, command, ...dis(dr) });
  return {
    enemyId: npc.id, enemyName: npc.name, mode: c.mode, phase: c.phase, round: c.round, playerStunRounds: c.playerStunRounds, enemyStunRounds: c.enemyStunRounds,
    attackAction: { label: c.playerStunRounds > 0 ? '跳过本合' : '普攻', costTag: '耗合', command: { type: 'COMBAT_ATTACK' } },
    specials,
    inhaleAction: mk('吸气', bal ? '耗合' : '·免', { type: 'COMBAT_INHALE' as const }, bal && c.playerStunRounds > 0 ? '定身中' : p.hp >= p.maxhp ? '外伤已满' : p.fp <= 0 ? '内力不足' : undefined),
    itemActionCostTag: lim, switchActionCostTag: lim,
    fleeAction: mk(spar ? '收手' : '逃跑', '耗合', { type: 'COMBAT_FLEE' as const }, spar ? undefined : npc.is_boss ? wcExt(reg, 462, '首领禁逃') : c.playerStunRounds > 0 ? '定身中' : undefined),
    fpPlusCycle: buildEnergyPlusCycle(p.fpPlus, computeMaxFpPlus(p.maxfp, d.slots.force.effectiveLevel), 'SET_FP_PLUS', '加力'),
    ...opt({ postCombatChoices: c.phase === 'post_combat_choice' ? buildPostCombatChoiceBlock({ ...state }, npc, reg, true) : undefined }),
  };
}

export function selectCharacterTextSheet(state: GameState, reg: ContentRegistry): CharacterTextSheetVM {
  const p = state.player, d = derivePlayerStats(p, reg), tid = p.teacherId ?? null;
  const nxtName = d.realmIndex + 1 < reg.realmTitles.length ? reg.getRealmTitle(d.realmIndex + 1) : null;
  const effAgeR = computeEffectiveAgeRealmIndex(d.realmIndex, d.facePassiveBonus), appAge = computeApparentAge(p.age, effAgeR);
  const fInfo = computeFaceLevel(d.face, p.age), m = d.mastery, masteryLines: string[] = [];
  if (m.excessCount > 0) {
    const pushL = (pfx: string, xs: ReadonlyArray<readonly [string, number, string?]>) => {
      const t = xs.filter((x) => x[1] > 0).map((x) => `${x[0]}+${x[1]}${x[2] ?? ''}`).join(' · ');
      if (t) masteryLines.push(pfx + t);
    };
    pushL(wcExt(reg, 275, '武学底蕴：', m.excessCount), [['根骨', m.bon], ['敏捷', m.agi], ['臂力', m.str], ['悟性', m.int]]);
    pushL('底蕴增幅：', [['气血', m.extraFullHp], ['内限', m.extraFullFp], ['潜能', m.idlePotPct, '%']]);
  }
  return {
    name: p.name, genderLabel: genderCodeToLabel(p.gender), age: p.age, apparentAge: appAge,
    apparentAgeLabel: formatApparentAgeTierLabel(appAge), agelessTag: formatAgelessAuraTag(p.age, appAge, effAgeR),
    ageDisplayText: formatAgeDisplayText(p.age, effAgeR),
    sectName: p.sectId ? (reg.getSectMeta(p.sectId)?.name ?? p.sectId) : reg.naming.unaffiliated_title,
    sectId: p.sectId, teacherId: tid, teacherName: tid ? (reg.getNpc(tid)?.name ?? tid) : null,
    sectPassives: [...d.passiveSummaries],
    ...opt({ masteryLines: masteryLines.length ? masteryLines : undefined, masterySkillLine: masteryLines.length ? wcExt(reg, 137, '博采众长', m.excessCount, m.idlePotPct > 0 ? ` · 潜能+${m.idlePotPct}%` : '') : undefined }),
    moralsHint: p.morals >= 160 ? wcExt(reg, 452, '正道赏银+15%') : p.morals >= MORALS_MIDLINE ? '可接正道悬赏' : p.morals <= 96 ? wcExt(reg, 460, '暗榜赏银+15%') : '可接暗榜悬赏',
    morals: p.morals, moralsLabel: formatMoralsLabel(p.morals), realmIndex: d.realmIndex, realmName: d.realmTitle,
    nextRealmName: nxtName, realmScore: d.compositeRealmScore,
    nextRealmMinScore: nxtName !== null ? (reg.realms.realms[d.realmIndex + 1]?.min_score ?? (d.realmIndex + 1) * 5) : null,
    hitWeightLabel: reg.realms.force_levels[d.hitWeightIndex] ?? '极轻',
    faceLabel: fInfo.isChild ? reg.realms.appearance.youth_desc : (reg.realms.appearance.tiers[fInfo.level] ?? reg.realms.appearance.tiers[0] ?? '相貌平平'),
    hp: p.hp, maxhp: p.maxhp, fullHp: d.fullHp, injuryPct: Math.round((p.maxhp * 100) / Math.max(1, d.fullHp)),
    fp: p.fp, maxfp: p.maxfp, fullFp: d.fullFp, mp: p.mp, maxmp: p.maxmp, fullMp: d.fullMp,
    food: p.food, maxFood: d.maxFood, water: p.water, maxWater: d.maxWater, exp: p.exp, potential: p.potential, gold: p.gold,
    innate: { str: p.baseStr, agi: p.baseAgi, int: p.baseInt, bon: p.baseBon, fac: p.baseFac, luc: p.baseLuc },
    derived: { str: d.str, agi: d.agi, int: d.int, bon: d.bon, atk: d.atk, pdef: d.pdef, hit: d.hit, eva: d.eva },
  };
}

export function selectSkillsTextList(state: GameState, reg: ContentRegistry, liveOverrides?: LiveResourceOverrides): SkillTextItem[] {
  const [es, effExp, effPot] = applyLiveResourceOverrides(state, liveOverrides), p = es.player, d = derivePlayerStats(p, reg);
  const items: SkillTextItem[] = [], bySk = new Map<string, Array<[NodeDef, NpcDef, TeachableSkillDef]>>();
  for (const node of reg.nodes) {
    for (const npc of getLivingStaticNodeNpcs(es, node, reg)) {
      for (const ts of npc.teachable_skills) {
        if (!p.skills[ts.skill_id]) continue;
        const a = bySk.get(ts.skill_id) ?? (bySk.set(ts.skill_id, []), bySk.get(ts.skill_id)!);
        a.push([node, npc, ts]);
      }
    }
  }
  const vis = new Set(es.visitedNodeIds);
  for (const [sid, l] of Object.entries(p.skills)) {
    const def = reg.getSkill(sid);
    if (!def) continue;
    let eqSlot: SkillSlotKey | null = null, mismatchWarning: string | undefined;
    for (const sl of Object.keys(p.equippedSkills) as SkillSlotKey[]) if (p.equippedSkills[sl] === sid) { eqSlot ??= sl; mismatchWarning ??= d.slots[sl].mismatchWarning; }
    const reqBLv = def.required_basic ? (p.skills[def.required_basic]?.level ?? 0) : 0;
    const reqBName = def.required_basic ? (reg.getSkill(def.required_basic)?.name ?? def.required_basic) : undefined;
    const effLv = def.is_basic ? Math.floor(l.level / 2) : Math.floor(reqBLv / 2) + l.level;
    const allowP = def.practice_constraints.allow_practice && !def.is_basic;
    const hardB = evalPracticeHardGate(es, def, l.level, reg, effExp), reqFp = effLv * def.practice_constraints.require_maxfp_ratio;
    const pracB = !allowP ? '需找师父学' : hardB ?? (def.practice_constraints.require_no_internal_injury && p.maxhp < d.fullHp ? wcExt(reg, 465, '有内伤请疗伤') : def.slot_category === 'weapon' && (!d.hasWeapon || d.weaponType !== def.weapon_type) ? wcExt(reg, 276, '缺{0}兵器', def.weapon_type ? (WEAPON_TYPE_LABELS_ZH[def.weapon_type] ?? '对应') : '对应') : p.maxfp < reqFp ? `内力上限需 ≥ ${reqFp}` : undefined);
    const potB = !allowP ? '需找师父学' : l.level < 1 ? '尚未入门' : hardB ?? (effPot < 1 ? '潜能不足' : undefined);

    let bestS = -1, teacherHint: SkillTeacherHint | undefined;
    for (const [node, npc, ts] of bySk.get(sid) ?? []) {
      const ev = evaluateTeachableSkill(es, ts, reg), inR = node.id === es.currentNodeId, openB = ev.blockedBy !== 'condition' && ev.blockedBy !== 'max_level';
      const sc = (ev.canLearn ? 300 : openB ? 200 : ev.blockedBy === 'max_level' ? 80 : 20) + (inR ? (ev.canLearn || openB ? 200 : 40) : 0) + (p.teacherId === npc.id ? 25 : 0) + (vis.has(node.id) ? 10 : 0) + Math.min(9, Math.floor(ts.max_level / 30));
      if (sc > bestS) { bestS = sc; teacherHint = { npcId: npc.id, npcName: npc.name, nodeId: node.id, nodeName: node.name, inCurrentRoom: inR, canLearnNow: inR && ev.canLearn, ...opt({ blockedReason: ev.canLearn ? undefined : ev.blockedReason }) }; }
    }
    const acts = def.actives.filter((a) => a.kind === 'martial');
    items.push({
      skillId: sid, name: def.name, tier: deriveSkillTier(def), slotCategory: def.slot_category, weaponType: def.weapon_type ?? null,
      level: l.level, progress: l.progress, nextThreshold: computeSkillUpgradeThreshold(l.level), effectiveLevel: effLv,
      singleRealmName: reg.getRealmTitle(computeSingleSkillRealmIndex(l.level)), equippedSlot: eqSlot, isBasic: def.is_basic,
      allowPractice: allowP, canPractice: !pracB, canStudyPot: !potB,
      ...(reqBName !== undefined ? { requiredBasicName: reqBName, requiredBasicLevel: reqBLv } : {}),
      ...opt({
        mismatchWarning, practiceBlockedReason: pracB, studyPotBlockedReason: potB, hardBlockedReason: hardB, teacherHint,
        actives: acts.length ? acts.map((a) => ({ id: a.id, name: a.name, fpCost: a.fp_cost, cooldownRounds: a.cooldown_rounds, unlockLevel: a.unlock_level, unlocked: l.level >= a.unlock_level })) : undefined,
      }),
    });
  }
  const idxMap = buildSkillRegIndexMap(reg);
  return items.sort((a, b) => compareSkillDefsStatic(reg.getSkill(a.skillId)!, reg.getSkill(b.skillId)!, idxMap));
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
  if (currentId === itemId) return [wcExt(reg, 277, '已装备')];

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

export function selectInventoryTextList(state: GameState, reg: ContentRegistry, liveOverrides?: LiveResourceOverrides): InventoryTextVM {
  const [es, effExp, effPot] = applyLiveResourceOverrides(state, liveOverrides), [litName, curLit, litWhere] = getLiteracyHintInfo(es, reg);
  const unaff = isUnaffiliatedSect(es.player.sectId, reg), eqSet = new Set<string>(), equippedEntries: EquippedGearEntryVM[] = [];
  for (const [slot, label] of GEAR_SLOT_LABELS_ZH) {
    const id = es.player.equippedGear[slot];
    if (!id) continue;
    eqSet.add(id);
    const def = resolvePlayerItemDef(es.player, reg, id);
    if (def) equippedEntries.push({ slot, label, itemId: id, name: def.name });
  }
  const items = es.inventory.map((e) => {
    const def = resolvePlayerItemDef(es.player, reg, e.itemId), diff = def?.equip_slot ? previewEquipTextDiff(es, e.itemId, reg) : undefined;
    const manualActions: ManualStudyActionVM[] | undefined = def?.manual_skills?.length
      ? def.manual_skills.map((ms) => {
          const sk = reg.getSkill(ms.skill_id), lv = es.player.skills[ms.skill_id]?.level ?? 0, minL = Math.max(1, ms.min_literacy ?? 1);
          const expReq = sk && sk.slot_category !== 'knowledge' ? computeExpGateForSkillLevel(lv) : 0;
          const dr = es.activeCombat ? wcExt(reg, 463, '战中禁读') : curLit < minL ? wcExt(reg, 278, '需{0}{1}级', litName, minL, curLit, litWhere) : ms.condition && !evaluateCondition(es, ms.condition, reg) ? (formatUnmetReason(es, ms.condition, reg) ?? '条件未达') : lv >= ms.max_level ? wcExt(reg, 279, '已达上限', ms.max_level) : effPot < 1 ? '潜能不足' : expReq > 0 && effExp < expReq ? `需实战经验 ≥ ${expReq}` : undefined;
          return { itemId: e.itemId, skillId: ms.skill_id, skillName: sk?.name ?? ms.skill_id, currentLevel: lv, maxLevel: ms.max_level, canStudy: !dr, willJoinFreePractitioner: unaff, ...dis(dr) };
        })
      : undefined;
    return {
      itemId: e.itemId, name: def?.name ?? e.itemId, type: def?.type ?? 'misc', quantity: e.quantity, desc: def?.desc ?? '',
      equipped: eqSet.has(e.itemId), droppable: Boolean(def && def.droppable && !def.key_item),
      usableInCombat: def?.usable_in_combat ?? false, usableOutOfCombat: def?.usable_out_of_combat ?? false, equippable: Boolean(def?.equip_slot),
      ...opt({ equipDiff: diff?.length ? diff : undefined, equipStatsBrief: def ? formatItemEquipStatsBrief(def) : '', effectBrief: def && !def.equip_slot ? formatConsumableEffectBrief(def) : '', manualActions: manualActions?.length ? manualActions : undefined }),
    };
  });
  return {
    capacity: reg.balance.character.max_inventory_slots, usedSlots: state.inventory.length, equippedEntries, items,
    keyCollectibles: state.keyCollectibles.map((id) => ({ itemId: id, name: reg.getItem(id)?.name ?? id, desc: reg.getItem(id)?.desc ?? '' })),
    overflowStash: state.overflowStash.map(({ itemId, quantity }) => ({ itemId, name: resolvePlayerItemDef(state.player, reg, itemId)?.name ?? itemId, quantity })),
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
export function selectSectAffinityHints(innateStats: InnateStats, reg: ContentRegistry): SectAffinityHint[] {
  return reg.sectsMeta.map((s) => {
    const met = s.affinity_rules.filter((r) => compareValues(innateStats[r.stat], r.op, r.value)).length;
    const fit: SectAffinityHint['fit'] = !s.affinity_rules.length || met === s.affinity_rules.length ? 'ideal' : s.hard_innate_gate || !met ? 'mismatch' : 'possible';
    return { sectId: s.id, sectName: s.name, fit, hint: fit === 'mismatch' ? (s.gate_warning_hint ?? s.affinity_hint) : s.affinity_hint };
  });
}

/**
 * Single-source-of-truth preview VM for rest/cultivation commands
 * (一键调息 / 三态打坐 / 宿歇 / 挂机修内速率) consumed by mobile-web & CLI.
 */
export function selectRestMenuPreview(state: GameState, reg: ContentRegistry, liveOverrides?: LiveResourceOverrides): RestMenuPreviewVM {
  const [es] = applyLiveResourceOverrides(state, liveOverrides), p = es.player, d = derivePlayerStats(p, reg), cfg = reg.balance.cultivation;
  const inC = state.activeCombat !== null, fs = d.slots.force, hasF = isActiveSectForce(fs);
  const safe = reg.getNode(state.currentNodeId)?.safe_zone === true, inj = p.maxhp < d.fullHp;
  const [spot, rCode, cdRem] = checkRestSpotState(es, d.fullHp, reg), missHp = Math.max(0, p.maxhp - p.hp);
  const inhDis = inC ? wcExt(reg, 453, '战内吸气') : missHp <= 0 ? (inj ? wcExt(reg, 280, '状态已满') : '气血充盈') : p.fp <= 0 ? '内力不足' : undefined;
  const [inhFp, inhRec, inhPart] = inhDis ? [0, 0, false] : computeInhaleOutcome(missHp, p.fp, fs.effectiveLevel);
  const [minH, okH, estRec] = getHealInjuryGate(p, d.fullHp, fs.effectiveLevel, cfg);
  const hReq = wcExt(reg, 82, '内功{0}级·内限{1}', cfg.heal_min_force_lv, cfg.heal_min_maxfp);
  const healDis = inC ? wcExt(reg, 281, '战斗中不可用') : !inj ? '无内伤' : !okH ? `需${hReq}` : p.maxhp < minH ? wcExt(reg, 83, '内伤重请服药') : p.fp < cfg.heal_min_fp ? wcExt(reg, 282, '内力不足', cfg.heal_min_fp) : undefined;
  const restDis = rCode ? ['战中不可休息', wcExt(reg, 454, '需客栈或床'), wcExt(reg, 283, '状态已满'), wcExt(reg, 84, '床榻不疗内伤'), wcExt(reg, 284, '冷却中({0}秒)', cdRem)][rCode - 1] : undefined;
  const full = p.hp >= d.fullHp && p.maxhp >= d.fullHp && p.fp >= p.maxfp;
  const arSpot: 'inn' | 'bed' | null = inC || full || cdRem > 0 ? null : spot === 'inn' ? 'inn' : spot === 'bed' && (p.hp < p.maxhp || p.fp < p.maxfp) ? 'bed' : null;
  const arDis = inC ? wcExt(reg, 285, '战斗中不可用') : full ? wcExt(reg, 286, '状态已满') : arSpot ? undefined
    : hasF && !p.maxfp ? (inj ? wcExt(reg, 85, '有内伤，请吃金创药或客栈休息') : wcExt(reg, 487, '内限为 0，请打坐修内'))
    : (inj && okH && p.maxhp >= minH && (p.fp >= cfg.heal_min_fp || (hasF && p.maxfp >= cfg.heal_min_fp))) || (p.hp < p.maxhp && (p.fp > 0 || (hasF && p.maxfp > 0))) || (hasF && p.maxfp > 0 && p.fp < p.maxfp) ? undefined
    : inj && p.maxhp < minH ? wcExt(reg, 287, '内伤请疗伤') : inj ? `疗伤需${hReq}` : wcExt(reg, 288, '需配内功');
  const cPot = Math.max(3, Math.floor(d.bon / 7)), mFp = Math.max(0, d.fullFp - p.maxfp), canG = !inC && hasF && d.fullFp > 0 && p.maxfp < d.fullFp;
  const canBt = canG && safe && !inj, recM: RestMenuPreviewVM['meditate']['recommendedMode'] = !inC && hasF && d.fullFp > 0 && p.maxfp >= d.fullFp && p.fp < p.maxfp && p.maxfp > 0 ? 'refill' : 'breakthrough';
  const medDis = inC ? '战中不可打坐' : !hasF ? wcExt(reg, 86, '需装门派/武馆内功') : d.fullFp <= 0 ? '内功等级尚浅'
    : p.maxfp < d.fullFp ? (canBt ? undefined : !safe && inj ? wcMsg(reg, 23, '内伤且非安全区') : inj ? wcMsg(reg, 24, '有内伤请疗伤') : wcMsg(reg, 25, '回安全区打坐'))
    : recM === 'refill' ? undefined : formatForceCapMsg(p.maxfp, d.fullFp, false, '', reg);
  const en = <T extends object>(reason: string | undefined, extra: T) => ({ enabled: !reason, ...extra, ...dis(reason) });
  return {
    inCombat: inC, hasActiveSectForce: hasF, activeForceName: hasF ? (fs.activeSkill?.name ?? null) : null,
    autoRecover: en(arDis, { usesRestSpot: arSpot }), inhale: en(inhDis, { missingHp: missHp, fpCost: inhFp, recoveredHp: inhRec, partial: inhPart }),
    heal: en(healDis, { fpCost: cfg.heal_fp_cost, estimatedRecover: estRec }),
    meditate: en(medDis, { recommendedMode: recM, canBreakthrough: canBt, canCondense: canG && p.potential >= 1, condensePerPot: cPot, condenseNeededPot: mFp > 0 ? Math.ceil(mFp / cPot) : 0, currentFp: p.fp, maxFp: p.maxfp, fullFp: d.fullFp, breakthroughTarget: Math.max(10, p.maxfp * cfg.meditate_breakthrough_multiplier) }),
    rest: en(restDis, { spot, cooldownRemainingSec: cdRem }), idleRates: computeIdleRates(es, reg),
  };
}

export const DIR_HINT_ZH = unpackMap(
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
export function selectNextStepHint(state: GameState, reg: ContentRegistry, liveOverrides?: LiveResourceOverrides): string | null {
  if (state.activeCombat || state.activeDialogue) return null;
  const [es, effExp, effPot] = applyLiveResourceOverrides(state, liveOverrides), p = es.player, d = derivePlayerStats(p, reg), cur = reg.getNode(es.currentNodeId);
  const tip = (s: string) => `提示：${s}`, evC = (c: ConditionExpr | null | undefined) => evaluateCondition(es, c, reg);
  const entryCh = (npc: NpcDef): readonly DialogueChoiceDef[] => {
    const dlg = npc.dialogue_root ? reg.getDialogue(npc.dialogue_root) : undefined;
    return dlg?.nodes[dlg.entry_node ?? 'start']?.choices ?? [];
  };
  if (p.hp < d.fullHp || p.maxhp < d.fullHp) {
    if (cur?.rest_spot === 'inn') return tip(wcExt(reg, 87, '客栈休息'));
    const inn = reg.nodes.find((n) => n.rest_spot === 'inn');
    return tip(inn ? wcExt(reg, 88, '去{0}', inn.name) : wcExt(reg, 289, '气血有损'));
  }
  if (es.activeBounty?.status === 'completed') {
    const iid = es.activeBounty.issuerNpcId, iName = reg.getNpc(iid)?.name ?? '发榜人', iNode = reg.nodes.find((n) => n.npcs.includes(iid));
    return tip(wcExt(reg, 290, '悬赏待领', iNode?.id === es.currentNodeId ? `点「${iName}」` : `${iNode ? `回「${iNode.name}」` : '回去'}找${iName}`));
  }

  let skCnt = 0, nbForce: SkillDef | null = null, minFp = 0, maxMLv = 0;
  for (const [id, e] of Object.entries(p.skills)) {
    if (e.level <= 0) continue;
    skCnt += 1;
    const def = reg.getSkill(id);
    if (!def) continue;
    if (def.slot_category !== 'knowledge' && e.level > maxMLv) maxMLv = e.level;
    if (def.is_basic) continue;
    if (!nbForce && def.slot_category === 'force') nbForce = def;
    for (const mv of def.actives) if (mv.kind === 'martial' && mv.fp_cost > 0 && e.level >= mv.unlock_level && (!minFp || mv.fp_cost < minFp)) minFp = mv.fp_cost;
  }

  if (!skCnt) {
    let tInfo: [NodeDef, NpcDef] | null = null;
    outer: for (const n of reg.nodes) {
      for (const npc of getLivingStaticNodeNpcs(es, n, reg)) {
        if (npc.role_tag !== 'teacher') continue;
        tInfo ??= [n, npc];
        if (npc.teachable_skills.some((ts) => (reg.getSkill(ts.skill_id)?.slot_category ?? 'knowledge') !== 'knowledge')) { tInfo = [n, npc]; break outer; }
      }
    }
    if (tInfo) {
      const [tn, tNpc] = tInfo;
      if (tn.id === es.currentNodeId) return tip(wcExt(reg, 291, '找{0}学武', tNpc.name));
      const dest = `去「${tn.name}」找${tNpc.name}`, hit = bfsReachableNodes(es, es.currentNodeId, reg, Infinity, tn.id)[0], fh = hit ? reg.getNode(hit.firstHopId) : undefined;
      return tip(hit && fh ? wcExt(reg, 292, '往{0}{1}{2}学武', DIR_HINT_ZH[hit.firstDir], hit.hops === 1 ? '' : `经${fh.name}`, dest) : wcExt(reg, 293, '{0}学武', dest));
    }
  }

  if (effPot >= 20 && cur) {
    const pres = getVisibleNodeNpcs(es, cur, reg).filter((n) => !isNpcKilled(es, n.id));
    let minExp: number | null = null;
    for (const t of pres) {
      for (const ts of t.teachable_skills) {
        const ev = evaluateTeachableSkill(es, ts, reg);
        if (ev.canLearn) return tip(wcExt(reg, 294, '现有 {0} 潜能，点「{1}」学武', effPot, t.name));
        if (ev.blockedBy === 'exp' && (minExp === null || ev.expReq < minExp)) minExp = ev.expReq;
      }
    }
    if (minExp !== null) {
      const expL = wcExt(reg, 295, '经验不足', effExp, minExp);
      const isSafe = (ch: DialogueChoiceDef, noR = false) => !ch.requires_confirm && evC(ch.visibility_condition) && !hasRiskyOrCostlyEffect(ch.effects, noR) && extractGuaranteedExpGain(ch.effects) > 0;
      let bestD: [NpcDef, DialogueChoiceDef, SkillDef | null, [string, number] | null, number] | null = null;
      scan: for (const npc of pres) {
        for (const ch of entryCh(npc)) {
          if (!isSafe(ch) || !evC(ch.enable_condition)) continue;
          const le = ch.effects?.find((e) => e.type === 'learn_skill'), ds = le?.type === 'learn_skill' ? (reg.getSkill(le.skill_id) ?? null) : null;
          const tr = ds ? 1 : !ch.effects?.some((e) => e.type === 'mark_cooldown') ? 2 : 3;
          if (!bestD || tr < bestD[4]) { bestD = [npc, ch, ds, extractPrimarySkillCondition(ch.enable_condition), tr]; if (tr === 1) break scan; }
        }
      }
      if (bestD) {
        const [dn, dc, ds, dCond] = bestD;
        return tip(ds ? (dCond ? wcExt(reg, 89, '交谈可领', reg.getSkill(dCond[0])?.name ?? dCond[0], dCond[1], dn.name, ds.name) : wcExt(reg, 90, '交谈可领', dn.name, dc.label, ds.name)) : wcExt(reg, 91, '交谈可得经验', expL, dn.name, dc.label));
      }
      let rChore: [NodeDef, NpcDef, DialogueChoiceDef] | null = null, cdChore: [NodeDef, NpcDef, DialogueChoiceDef] | null = null, foe: [NodeDef, NpcDef] | null = null;
      for (const { node } of bfsReachableNodes(es, es.currentNodeId, reg, 4)) {
        for (const npc of getVisibleNodeNpcs(es, node, reg)) {
          if (isNpcKilled(es, npc.id)) continue;
          if (!rChore) {
            for (const ch of entryCh(npc)) {
              if (!isSafe(ch, true) || !hasMatchingEffect(ch.effects, (e) => e.type === 'mark_cooldown')) continue;
              const el = isChoreEnableConditionEligible(es, ch.enable_condition, reg);
              if (el === 2) { rChore = [node, npc, ch]; break; }
              if (el === 1) cdChore ??= [node, npc, ch];
            }
          }
          if (!foe && npc.alignment === 'evil' && npc.killable !== false && !npc.is_boss && (npc.combat_stats.exp_reward ?? 0) > 0 && resolvePerceivedNpcRealm(p, npc, reg).threatLevel === 'normal') foe = [node, npc];
        }
        if (rChore && foe) break;
      }
      const ch = rChore ?? cdChore;
      const ways = [...(ch ? [`去${ch[0].name}找${ch[1].name}${ch[2].label.includes('义工') ? '做义工' : ch[2].label.includes('打工') ? '打工' : ch[2].label.includes('抄') ? '代抄书卷' : '做杂活'}`] : []), ...(foe ? [`去${foe[0].name}除恶`] : [])];
      return tip(ways.length ? wcExt(reg, 296, '{0}：可{1}', expL, ways.join('、')) : wcExt(reg, 297, '{0}可历练', expL));
    }
  }

  const hasF = isActiveSectForce(d.slots.force), needFp = minFp > 0 && p.maxfp < minFp, spL = needFp ? '绝招需内力，' : '';
  if (!nbForce && skCnt > 0) {
    for (const node of cur ? [cur, ...reg.nodes.filter((n) => n.id !== cur.id)] : reg.nodes) {
      for (const npc of getLivingStaticNodeNpcs(es, node, reg)) {
        for (const ts of npc.teachable_skills) {
          const sk = reg.getSkill(ts.skill_id);
          if (sk && sk.slot_category === 'force' && !sk.is_basic && evC(ts.condition)) {
            const same = node.id === es.currentNodeId;
            return tip(wcExt(reg, 298, '学{2}修内', spL || wcExt(reg, 488, '未学内功，'), same ? `点「${npc.name}」` : `可去「${node.name}」找${npc.name}`, sk.name, same ? '即可' : ''));
          }
        }
      }
    }
    if (needFp) return tip(wcExt(reg, 466, '{0}先学门派内功再打坐修内', spL));
  }
  if (nbForce && !hasF) return tip(wcExt(reg, 92, '去武学装内功', spL, nbForce.name));
  const mTip = wcExt(reg, 464, '去休整打坐');
  if (hasF) {
    if (p.maxfp < d.fullFp) {
      if (cur?.safe_zone === true) return tip(wcExt(reg, 299, '打坐修内', spL, mTip));
      if (needFp) return tip(wcExt(reg, 300, '回安全区', spL, mTip));
    } else if (needFp) return tip(wcExt(reg, 301, '先升内功', spL));
  }
  if (isUnaffiliatedSect(p.sectId, reg) && reg.regions.length > 1 && (effExp >= 800 || maxMLv >= 20)) {
    const sr = reg.getRegionForNode(reg.balance.character.starter_node_id)?.region_id;
    return tip(wcExt(reg, 93, '前往中原拜师', sr !== undefined && reg.getRegionForNode(es.currentNodeId)?.region_id === sr ? '出镇' : ''));
  }
  for (let i = es.rumors.length - 1; i >= 0; i -= 1) if (es.rumors[i] && es.rumors[i]!.status !== 'resolved') return `传闻：${es.rumors[i]!.text}`;
  return null;
}

export { explainConditions };
