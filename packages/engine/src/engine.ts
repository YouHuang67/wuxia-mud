import type { ContentRegistry } from '@wuxia/content-schema';
import { applyAutoEquipBestInPlace, resolveCombatAutoTurnInPlace } from './auto.js';
import { resolveDialogueSocialLead, resolveRoomAmbientQuote } from './banter.js';
import { abandonBountyInPlace, acceptBountyInPlace, claimBountyInPlace } from './bounty.js';
import { advanceVirtualTime, resolveWallIdleInPlace } from './clock.js';
import {
  applySkillSlotEquipInPlace,
  resolveCombatAttackInPlace,
  resolveCombatFleeInPlace,
  resolveCombatInhaleInPlace,
  resolveCombatPostChoiceInPlace,
  resolveCombatSpecialInPlace,
  resolveCombatSwitchSkillInPlace,
  resolveCombatUseItemInPlace,
  startCombatInPlace,
} from './combat.js';
import { evaluateCondition, formatUnmetReason } from './conditions.js';
import {
  autoRecoverInPlace,
  healInjuryInPlace,
  learnSkillInPlace,
  meditateFpInPlace,
  meditateMpInPlace,
  practiceSkillInPlace,
  recoverHpOutOfCombatInPlace,
  studyManualCommandInPlace,
  studyPotSkillCommandInPlace,
} from './cultivation.js';
import {
  applyEffectsInPlace,
  canFitInInventory,
  checkRestSpotState,
  claimOverflowInPlace,
  computePawnSellPrice,
  consumeUsableItemInPlace,
  equipItemInPlace,
  executeRestAtSpotInPlace,
  giveItemInPlace,
  isItemPawnable,
  removeItemInPlace,
} from './effects.js';
import {
  forgeCustomWeaponInPlace,
  reforgeCustomWeaponInPlace,
  resolvePlayerItemDef,
  resolveReforgeInPlace,
  wcExt,
} from './forge.js';
import {
  formatAsciiMapBlock,
  formatDialogueBlock,
  formatDialogueChoicesBlock,
  formatRoomHeaderBlock,
  getVisibleNodeExits,
  getVisibleNodeNpcs,
} from './formatter.js';
import { clampInt, computeFullHp, computeMaxFood, computeMaxFpPlus, computeMaxWater } from './formulas.js';
import { createRngState, nextInt } from './prng.js';
import type {
  CombatQuoteMeta,
  CreateGameOptions,
  EngineStepResult,
  GameCommand,
  GameEvent,
  TextBlock,
} from './protocol-types.js';
import { buildEnergyPlusCycle, evaluateFlyToAnchorEligibility, selectDialogueTextFrame } from './queries.js';
import { CURRENT_SAVE_SCHEMA_VERSION } from './save.js';
import type { GameState, GearSlotKey, SkillSlotKey } from './state-types.js';
import {
  GEAR_SLOT_LABELS_ZH,
  SKILL_SLOT_LABELS_ZH,
  cloneState,
  createNoticeBlock,
  createTextBlock,
  isNpcKilled,
  markNodeVisited,
  pushRecentLog,
} from './state-utils.js';
import { derivePlayerStats, syncPlayerDerivedCaps } from './stats.js';

export function createNewGame(options: CreateGameOptions, reg: ContentRegistry): GameState {
  const cfg = reg.balance.character;
  const { str, agi, int: intStat, bon } = options.innate;
  const statsList = [str, agi, intStat, bon];
  for (const val of statsList) {
    if (!Number.isInteger(val) || val < cfg.innate_stat_min || val > cfg.innate_stat_max) {
      throw new Error(
        wcExt(reg, 138, '属性超限', cfg.innate_stat_min, cfg.innate_stat_max, val),
      );
    }
  }
  const sum = str + agi + intStat + bon;
  if (sum !== cfg.innate_stat_sum) {
    throw new Error(wcExt(reg, 139, '总和有误', cfg.innate_stat_sum, sum));
  }

  const startNodeId = options.startNodeId ?? cfg.starter_node_id;
  if (!reg.getNode(startNodeId)) {
    throw new Error(wcExt(reg, 140, '目标不存在', startNodeId));
  }
  const homeNodeId = reg.getNode(cfg.respawn_node_id) ? cfg.respawn_node_id : startNodeId;

  let rng = createRngState(options.seed);
  const rFac = nextInt(rng, 20), rLuc = nextInt(rFac.next, 20);
  rng = rLuc.next;
  const fullHp = computeFullHp(0, cfg.initial_age, 0);

  const state: GameState = {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION, rngState: rng, virtualTimeSec: 0, digestClockRemSec: 0,
    cultivationClockRemSec: 0, cultivationTimeFracSec: 0, currentNodeId: startNodeId, previousNodeId: null,
    homeNodeId, visitedNodeIds: [startNodeId], inspectedOnceIds: [],
    player: {
      name: options.name.trim() || '无名侠客', gender: options.gender, age: cfg.initial_age, ageProgressSec: 0,
      baseStr: str, baseAgi: agi, baseInt: intStat, baseBon: bon, baseFac: clampInt(rFac.value + 30 - str, 0, 39),
      baseLuc: rLuc.value + 10, donateTimes: 0, hp: fullHp, maxhp: fullHp, fullHp, fp: 0, maxfp: 0, fpPlus: 0,
      mp: 0, maxmp: 0, mpPlus: 0, food: Math.min(cfg.initial_food, computeMaxFood(str)),
      water: Math.min(cfg.initial_water, computeMaxWater(str)), exp: 0, potential: cfg.initial_pot,
      gold: cfg.initial_gold, morals: cfg.initial_morals, sectId: null, skills: {},
      equippedSkills: Object.fromEntries(Object.keys(SKILL_SLOT_LABELS_ZH).map((k) => [k, null])) as Record<SkillSlotKey, null>,
      equippedGear: Object.fromEntries(GEAR_SLOT_LABELS_ZH.map(([k]) => [k, null])) as Record<GearSlotKey, null>,
    },
    inventory: [], keyCollectibles: [], overflowStash: [], npcOverrides: {}, flags: {}, vars: {}, rumors: [], recentLogs: [],
    activeDialogue: null, activeCombat: null, offlineSession: null,
    config: {
      paceMode: options.paceMode ?? reg.balance.pace_presets.default_pace,
      combatFreeActionMode: options.combatFreeActionMode ?? reg.balance.combat.default_free_action_mode,
      npcCombatEntryMode: options.npcCombatEntryMode ?? reg.balance.combat.default_combat_entry_mode,
      briefMode: options.briefMode ?? reg.balance.display.brief_mode_default,
    },
    eventSeq: 0, extensions: {},
  };
  for (const g of cfg.starter_items) {
    giveItemInPlace(state, g.item_id, g.count, reg);
    if (g.auto_equip) equipItemInPlace(state, g.item_id, reg);
  }
  syncPlayerDerivedCaps(state, reg);
  return state;
}

function emitSceneEntered(
  state: GameState,
  node: NonNullable<ReturnType<ContentRegistry['getNode']>>,
  reg: ContentRegistry,
  events: GameEvent[],
  textBlocks: TextBlock[],
  brief: boolean,
  quote?: CombatQuoteMeta,
): void {
  events.push({ type: 'SCENE_ENTERED', nodeId: node.id, nodeName: node.name, brief });
  textBlocks.push(formatRoomHeaderBlock(state, node, reg, { brief, ...(quote ? { quote } : {}) }));
}

function enterNodeAndEmit(
  state: GameState,
  targetNodeId: string,
  previousNodeIdAfterMove: string | null,
  reg: ContentRegistry,
  events: GameEvent[],
  textBlocks: TextBlock[],
  forceFull = false,
): void {
  const targetNode = reg.getNode(targetNodeId);
  if (!targetNode) return;
  const alreadyVisited = state.visitedNodeIds.includes(targetNodeId);
  state.currentNodeId = targetNodeId;
  state.previousNodeId = previousNodeIdAfterMove;
  state.activeDialogue = null;
  delete state.extensions['_dq'];
  markNodeVisited(state, targetNodeId);
  const quote = resolveRoomAmbientQuote(state, targetNodeId, reg);
  emitSceneEntered(
    state,
    targetNode,
    reg,
    events,
    textBlocks,
    !forceFull && alreadyVisited && state.config.briefMode === 'first_full_revisit_brief',
    quote,
  );
  pushRecentLog(state, `行至【${targetNode.name}】。`);
}

export function step(
  state: GameState,
  command: GameCommand,
  reg: ContentRegistry,
): EngineStepResult {
  const next = cloneState(state);
  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];
  const wx = (i: number, fb: string, ...a: (string | number)[]) => wcExt(reg, i, fb, ...a);
  const ok = (): EngineStepResult => ({ nextState: next, events, textBlocks, accepted: true });
  const rej = (reason: string): EngineStepResult => ({
    nextState: next, events: [{ type: 'SYSTEM_NOTICE', text: reason, severity: 'warn' }],
    textBlocks: [createNoticeBlock(next, reason, 'warning', { severity: 'warn' })], accepted: false, rejectReason: reason,
  });
  const notice = (text: string, kind: 'plain' | 'emphasis' | 'heal' = 'plain') => { textBlocks.push(createNoticeBlock(next, text, kind)); };
  const logNoticeOk = (msg: string, kind: 'plain' | 'emphasis' | 'heal' = 'plain') => (pushRecentLog(next, msg), notice(msg, kind), ok());
  const findVisibleNpc = (npcId: string) => { const n = reg.getNode(next.currentNodeId); return n ? getVisibleNodeNpcs(next, n, reg).find((x) => x.id === npcId) : undefined; };
  const narr = (text: string) => { textBlocks.push(createTextBlock(next, 'narration', [{ kind: 'plain', text }])); };
  const emitDialogue = () => {
    const vm = selectDialogueTextFrame(next, reg);
    if (!vm) return;
    const dq = vm.nodeId === (reg.getDialogue(vm.dialogueId)?.entry_node ?? 'start') ? (next.extensions['_dq'] as CombatQuoteMeta | undefined) : undefined;
    textBlocks.push(formatDialogueBlock(next, vm, dq), formatDialogueChoicesBlock(next, vm));
  };
  const clrDlg = () => { next.activeDialogue = null; delete next.extensions['_dq']; };
  const openDlgNode = (dialogueId: string, npcId: string, nodeId: string, keepDq = false) => {
    if (!keepDq) delete next.extensions['_dq'];
    next.activeDialogue = { dialogueId, npcId, nodeId, lineIndex: 0 };
    emitDialogue();
    events.push({ type: 'DIALOGUE_UPDATED', npcId, dialogueId, nodeId });
  };
  const checkUnmet = (cond: Parameters<typeof evaluateCondition>[1], fb: string) => evaluateCondition(next, cond, reg) ? null : (formatUnmetReason(next, cond, reg) ?? fb);
  const applyFollowups = (outcome: { teleportedTo?: string; pendingCombat?: { npcId: string; mode: 'spar' | 'duel' } }, clearDlg: boolean) => {
    if (outcome.teleportedTo) {
      if (clearDlg) clrDlg();
      const dest = reg.getNode(outcome.teleportedTo);
      if (dest) emitSceneEntered(next, dest, reg, events, textBlocks, false);
    }
    if (outcome.pendingCombat) {
      const cr = startCombatInPlace(next, outcome.pendingCombat.npcId, outcome.pendingCombat.mode, reg);
      events.push(...cr.events); textBlocks.push(...cr.textBlocks);
    }
  };
  const walkTo = (targetId: string, prevAfter: string | null) => {
    advanceVirtualTime(next, reg.balance.clock.walk_step_sec, { consumeSurvival: true, advanceAge: true }, reg);
    enterNodeAndEmit(next, targetId, prevAfter, reg, events, textBlocks);
    return ok();
  };
  const getActiveDlg = (missingMsg: string) => {
    if (!next.activeDialogue) return wx(141, '无对话');
    const dlg = reg.getDialogue(next.activeDialogue.dialogueId), dlgNode = dlg?.nodes[next.activeDialogue.nodeId];
    if (!dlg || !dlgNode) { clrDlg(); return missingMsg; }
    return [dlg, dlgNode] as const;
  };
  const wrap = (res: { accepted: boolean; rejectReason?: string; events: GameEvent[]; textBlocks: TextBlock[] }): EngineStepResult =>
    res.accepted ? { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true } : rej(res.rejectReason ?? '操作无法执行。');

  switch (command.type) {
    case 'LOOK': {
      const node = reg.getNode(next.currentNodeId);
      if (!node) return rej(wx(142, '目标不存在'));
      textBlocks.push(formatRoomHeaderBlock(next, node, reg, { brief: false, ...(command.expand ? { expand: command.expand } : {}) }));
      return ok();
    }
    case 'MOVE': {
      if (next.activeCombat) return rej(wx(94, '战中禁行'));
      const curNode = reg.getNode(next.currentNodeId);
      if (!curNode) return rej(wx(143, '目标不存在'));
      const matched = getVisibleNodeExits(next, curNode, reg).find((ex) => ex.target === command.targetNodeId && (command.dir === undefined || ex.dir === command.dir));
      if (!matched) return rej(wx(144, '无去路'));
      const err = checkUnmet(matched.enable_condition, wx(145, '此路不通'));
      if (err) return rej(err);
      return reg.getNode(matched.target) ? walkTo(matched.target, matched.one_way ? null : next.currentNodeId) : rej(wx(146, '目标未通'));
    }
    case 'GO_BACK': {
      if (next.activeCombat) return rej(wx(147, '战斗中不可用'));
      if (!next.previousNodeId) return rej(wx(148, '无可退来路'));
      if (!reg.getNode(next.previousNodeId)) { next.previousNodeId = null; return rej(wx(149, '来路不通')); }
      return walkTo(next.previousNodeId, next.currentNodeId);
    }
    case 'TELEPORT':
      if (next.activeCombat) return rej(wx(150, '战斗中不可用'));
      if (!reg.getNode(command.targetNodeId)) return rej(wx(151, '目标不存在'));
      enterNodeAndEmit(next, command.targetNodeId, null, reg, events, textBlocks);
      return ok();
    case 'INSPECT_SCENE_OBJECT': {
      if (next.activeCombat) return rej(wx(152, '战斗中不可用'));
      const node = reg.getNode(next.currentNodeId);
      if (!node) return rej(wx(142, '目标不存在'));
      const ins = node.inline_inspectables.find((i) => i.action_id === command.actionId);
      if (!ins || !evaluateCondition(next, ins.visibility_condition, reg)) return rej(wx(153, '目标不存在'));
      const err = checkUnmet(ins.enable_condition, wx(154, '无法探查'));
      if (err) return rej(err);
      if (ins.once && next.inspectedOnceIds.includes(ins.action_id)) {
        const rep = ins.already_inspected_text ?? wx(95, '无新线索', ins.keyword);
        events.push({ type: 'SCENE_INSPECTED', actionId: ins.action_id, text: rep }); narr(rep);
      } else {
        if (ins.once) next.inspectedOnceIds.push(ins.action_id);
        const out = applyEffectsInPlace(next, ins.effects, reg, events), comb = out.narrations.join('\n') || wx(155, '查看{0}', ins.keyword);
        events.push({ type: 'SCENE_INSPECTED', actionId: ins.action_id, text: comb }); narr(comb); applyFollowups(out, false);
      }
      return ok();
    }
    case 'INTERACT_NPC': {
      const npc = findVisibleNpc(command.npcId);
      if (!npc) return rej('此处并无此人。');
      narr(isNpcKilled(next, npc.id) ? wx(156, '目标不存在', npc.name) : `【${npc.title ? `${npc.title}·` : ''}${npc.name}】${npc.look_desc}`);
      return ok();
    }
    case 'TALK_NPC': {
      if (next.activeCombat) return rej(wx(157, '战斗中不可用'));
      const npc = findVisibleNpc(command.npcId);
      if (!npc) return rej(wx(158, '目标不存在'));
      if (isNpcKilled(next, npc.id)) return rej(wx(159, '目标不存在', npc.name));
      if (!npc.dialogue_root) return rej(wx(160, '无话可说', npc.name));
      const dlg = reg.getDialogue(npc.dialogue_root);
      if (!dlg) return rej('对话脚本缺失。');
      const en = dlg.entry_node ?? 'start';
      if (!dlg.nodes[en]) return rej(wx(161, '对话缺失'));
      const dq = resolveDialogueSocialLead(next, npc, reg);
      if (dq) next.extensions['_dq'] = dq; else delete next.extensions['_dq'];
      openDlgNode(dlg.id, npc.id, en, true);
      return ok();
    }
    case 'ADVANCE_DIALOGUE': {
      const dr = getActiveDlg(wx(162, '对话失效'));
      if (typeof dr === 'string') return rej(dr);
      if (next.activeDialogue!.lineIndex + 1 < dr[1].lines.filter((l) => evaluateCondition(next, l.condition, reg)).length) next.activeDialogue!.lineIndex += 1;
      emitDialogue();
      return ok();
    }
    case 'CHOOSE_DIALOGUE': {
      const dr = getActiveDlg('对话状态失效。');
      if (typeof dr === 'string') return rej(dr);
      const [dlg, dn] = dr, ch = dn.choices.find((c) => c.id === command.choiceId);
      if (!ch || !evaluateCondition(next, ch.visibility_condition, reg)) return rej(wx(163, '无效选项'));
      const err = checkUnmet(ch.enable_condition, wx(164, '未满条件'));
      if (err) return rej(err);
      const out = applyEffectsInPlace(next, ch.effects, reg, events);
      if (out.narrations.length) narr(out.narrations.join('\n'));
      if (ch.end || !ch.next_node || !dlg.nodes[ch.next_node]) clrDlg();
      else openDlgNode(dlg.id, next.activeDialogue!.npcId, ch.next_node);
      applyFollowups(out, true);
      return ok();
    }
    case 'END_DIALOGUE': clrDlg(); return ok();
    case 'START_COMBAT': return findVisibleNpc(command.npcId) ? wrap(startCombatInPlace(next, command.npcId, command.mode, reg)) : rej(wx(165, '目标不存在'));
    case 'COMBAT_ATTACK': return wrap(resolveCombatAttackInPlace(next, reg));
    case 'COMBAT_SPECIAL': return wrap(resolveCombatSpecialInPlace(next, command.activeId, reg));
    case 'COMBAT_INHALE': return wrap(resolveCombatInhaleInPlace(next, reg));
    case 'COMBAT_USE_ITEM': return wrap(resolveCombatUseItemInPlace(next, command.itemId, reg));
    case 'COMBAT_SWITCH_SKILL': return wrap(resolveCombatSwitchSkillInPlace(next, command.slot, command.skillId, reg));
    case 'COMBAT_FLEE': return wrap(resolveCombatFleeInPlace(next, reg));
    case 'COMBAT_POST_CHOICE': return wrap(resolveCombatPostChoiceInPlace(next, command.decision, reg));
    case 'COMBAT_AUTO_TURN': return wrap(resolveCombatAutoTurnInPlace(next, reg));
    case 'AUTO_EQUIP_BEST': return wrap(applyAutoEquipBestInPlace(next, reg));
    case 'BUY_ITEM':
    case 'SELL_ITEM': {
      const isBuy = command.type === 'BUY_ITEM';
      if (next.activeCombat) return rej(wx(isBuy ? 166 : 167, '战斗中不可用'));
      const qty = Math.floor(command.count ?? 1);
      if (!Number.isFinite(qty) || qty < 1) return rej(wx(isBuy ? 168 : 169, '暂不可用'));
      const npc = findVisibleNpc(command.npcId);
      if (!npc || isNpcKilled(next, npc.id)) return rej(wx(isBuy ? 170 : 171, '目标不存在'));
      if (!npc.shop || (npc.shop.mode !== (isBuy ? 'buy' : 'pawn') && npc.shop.mode !== 'both')) return rej(wx(isBuy ? 172 : 173, '暂不可用', npc.name));
      let itemDef, gd: number;
      if (isBuy) {
        const se = npc.shop.stock?.find((e) => e.item_id === command.itemId);
        itemDef = se ? reg.getItem(se.item_id) : undefined;
        if (!se || !itemDef) return rej(wx(174, '目标不存在', npc.name));
        const cost = (se.price ?? itemDef.price) * qty;
        if (next.player.gold < cost) return rej(wx(175, '银两不足', cost, next.player.gold));
        if (!canFitInInventory(next, itemDef, qty, reg)) return rej(wx(176, '背包已满'));
        next.player.gold -= cost; giveItemInPlace(next, itemDef.id, qty, reg); gd = -cost;
      } else {
        itemDef = resolvePlayerItemDef(next.player, reg, command.itemId);
        if (!itemDef) return rej('未找到该物品。');
        const ck = isItemPawnable(next, itemDef, reg);
        if (!ck.ok) return rej(ck.reason ?? `【${itemDef.name}】不可典当。`);
        const lack = wx(177, '数量不足', itemDef.name);
        if (qty > ck.availableQty) return rej(ck.equippedCount > 0 ? wx(96, '闲置不足', itemDef.name, ck.availableQty) : lack);
        if (!removeItemInPlace(next, itemDef.id, qty, reg)) return rej(lack);
        gd = computePawnSellPrice(itemDef.price, reg) * qty; next.player.gold += gd;
      }
      events.push({ type: 'ITEM_CHANGED', itemId: itemDef.id, delta: isBuy ? qty : -qty }, { type: 'STAT_CHANGED', summary: `gold ${gd >= 0 ? '+' : ''}${gd}` });
      return logNoticeOk(isBuy ? wx(97, '已购买', -gd, npc.name, itemDef.name, qty, next.player.gold) : wx(98, '已典当', itemDef.name, qty, npc.name, gd, next.player.gold), 'emphasis');
    }
    case 'SET_FP_PLUS':
    case 'SET_MP_PLUS': {
      const isFp = command.type === 'SET_FP_PLUS', d = derivePlayerStats(next.player, reg);
      const mx = computeMaxFpPlus(isFp ? next.player.maxfp : next.player.maxmp, (isFp ? d.slots.force : d.slots.magic).effectiveLevel);
      const v = clampInt(command.value, 0, mx);
      if (isFp) next.player.fpPlus = v; else next.player.mpPlus = v;
      notice(isFp ? wx(99, '已调整', buildEnergyPlusCycle(v, mx, 'SET_FP_PLUS', '').currentLabel, v, mx) : wx(178, '法点已调', v, mx));
      return ok();
    }
    case 'LEARN_SKILL': return wrap(learnSkillInPlace(next, command.npcId, command.skillId, reg));
    case 'PRACTICE_SKILL': return wrap(practiceSkillInPlace(next, command.skillId, reg));
    case 'STUDY_POT_SKILL': return wrap(studyPotSkillCommandInPlace(next, command.skillId, command.maxSteps, reg));
    case 'MEDITATE_FP': return wrap(meditateFpInPlace(next, reg, command.mode ? { mode: command.mode } : undefined));
    case 'MEDITATE_MP': return wrap(meditateMpInPlace(next, reg));
    case 'AUTO_RECOVER': return wrap(autoRecoverInPlace(next, reg));
    case 'RECOVER_HP': return wrap(recoverHpOutOfCombatInPlace(next, reg));
    case 'HEAL_INJURY': return wrap(healInjuryInPlace(next, reg));
    case 'EQUIP_SKILL': {
      if (next.activeCombat) return wrap(resolveCombatSwitchSkillInPlace(next, command.slot, command.skillId, reg));
      const r = applySkillSlotEquipInPlace(next, command.slot, command.skillId, reg, false);
      return typeof r === 'string' ? rej(r) : (notice(wx(179, '槽位已调', r[0], r[1])), ok());
    }
    case 'EQUIP_ITEM': {
      if (next.activeCombat && next.config.combatFreeActionMode === 'balanced') return rej(wx(100, '暂不可用'));
      const r = equipItemInPlace(next, command.itemId, reg);
      return r.ok ? (notice(r.message), ok()) : rej(r.message);
    }
    case 'USE_ITEM': {
      if (next.activeCombat) return wrap(resolveCombatUseItemInPlace(next, command.itemId, reg));
      const u = consumeUsableItemInPlace(next, command.itemId, false, reg, events);
      if (typeof u === 'string') return rej(u);
      notice(`${u[1].narrations.join('\n') || wx(180, '已用{0}', u[0].name)}${u[1].recoveryNotes.length ? `（${u[1].recoveryNotes.join('，')}）` : ''}`, 'heal');
      return ok();
    }
    case 'DROP_ITEM': {
      if (next.activeCombat) return rej(wx(181, '战斗中不可用'));
      const it = resolvePlayerItemDef(next.player, reg, command.itemId);
      if (!it) return rej('未找到该物品。');
      if (it.key_item || !it.droppable) return rej(wx(101, '不可丢弃', it.name));
      const qty = Math.max(1, Math.floor(command.count ?? 1));
      if (!removeItemInPlace(next, command.itemId, qty, reg)) return rej(wx(182, '数量不足', it.name));
      events.push({ type: 'ITEM_CHANGED', itemId: command.itemId, delta: -qty });
      return logNoticeOk(wx(183, '已弃{0}', it.name, qty));
    }
    case 'REST_AT_INN': {
      const [spot, code, cdRem] = checkRestSpotState(next, derivePlayerStats(next.player, reg).fullHp, reg);
      if (code || !spot) return rej([wx(184, '战斗中不可用'), wx(102, '此处无法休息。'), wx(185, '状态已满'), wx(186, '床榻小憩无法治愈内伤'), wx(187, '冷却中({0}秒)', cdRem)][(code || 2) - 1]!);
      notice(executeRestAtSpotInPlace(next, spot, reg, events).narrations.join('\n') || '休息完毕。', 'heal');
      return ok();
    }
    case 'RESOLVE_IDLE': return wrap(resolveWallIdleInPlace(next, command, reg));
    case 'SHOW_MAP': textBlocks.push(formatAsciiMapBlock(next, reg, command.scope)); return ok();
    case 'SET_CONFIG': next.config = { ...next.config, ...command.patch }; notice(wx(188, '设置已更')); return ok();
    case 'CLAIM_OVERFLOW': {
      const r = claimOverflowInPlace(next, reg);
      notice(r.movedCount > 0 ? wx(r.remainingEntries > 0 ? 190 : 189, '已取{0}件', r.movedCount, r.remainingEntries) : wx(191, '临时存放为空'));
      return ok();
    }
    case 'FLY_TO_ANCHOR': {
      const ck = evaluateFlyToAnchorEligibility(next, command.anchorId, reg);
      if (!ck.allowed) return rej(ck.reason ?? wx(192, '无法速行'));
      const ent = reg.flyAnchorsById.get(command.anchorId), tgt = ent ? reg.getNode(ent.nodeId) : undefined;
      if (!ent || !tgt) return rej(wx(193, '目标不存在'));
      advanceVirtualTime(next, reg.balance.clock.walk_step_sec, { consumeSurvival: false }, reg);
      next.player.fp = Math.max(0, next.player.fp - ent.anchor.fp_cost);
      const msg = wx(103, '飞渡至【{1}】', ent.anchor.fp_cost, tgt.name);
      notice(msg, 'emphasis'); pushRecentLog(next, msg); events.push({ type: 'STAT_CHANGED', summary: `fp -${ent.anchor.fp_cost}` });
      enterNodeAndEmit(next, ent.nodeId, null, reg, events, textBlocks);
      return ok();
    }
    case 'STUDY_MANUAL': return wrap(studyManualCommandInPlace(next, command.itemId, command.skillId, command.maxSteps, reg, command.mode));
    case 'ACCEPT_BOUNTY': return wrap(acceptBountyInPlace(next, command.npcId, reg));
    case 'ABANDON_BOUNTY': return wrap(abandonBountyInPlace(next, reg));
    case 'CLAIM_BOUNTY': return wrap(claimBountyInPlace(next, command.npcId, reg));
    case 'FORGE_CUSTOM_WEAPON': return wrap(forgeCustomWeaponInPlace(next, command.npcId, command.weaponType, command.baseName, reg, syncPlayerDerivedCaps));
    case 'REFORGE_CUSTOM_WEAPON': return wrap(reforgeCustomWeaponInPlace(next, command.npcId, command.weaponType, command.baseName, reg));
    case 'RESOLVE_REFORGE': return wrap(resolveReforgeInPlace(next, command.decision, reg, syncPlayerDerivedCaps));
  }
}
