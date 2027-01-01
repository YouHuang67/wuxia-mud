import type { ContentRegistry } from '@wuxia/content-schema';
import { applyAutoEquipBestInPlace, resolveCombatAutoTurnInPlace } from './auto.js';
import { abandonBountyInPlace, acceptBountyInPlace, claimBountyInPlace } from './bounty.js';
import { advanceVirtualTime, resolveWallIdleInPlace } from './clock.js';
import {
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
  checkItemUseEffectiveness,
  claimOverflowInPlace,
  computePawnSellPrice,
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
} from './forge.js';
import {
  formatAsciiMapBlock,
  formatDialogueBlock,
  formatDialogueChoicesBlock,
  formatRoomHeaderBlock,
  getVisibleNodeExits,
  getVisibleNodeNpcs,
} from './formatter.js';
import { clampInt, computeFullHp, computeMaxFood, computeMaxWater } from './formulas.js';
import { createRngState, nextInt } from './prng.js';
import type {
  CreateGameOptions,
  EngineStepResult,
  GameCommand,
  GameEvent,
  TextBlock,
} from './protocol-types.js';
import { evaluateFlyToAnchorEligibility, selectDialogueTextFrame } from './queries.js';
import { CURRENT_SAVE_SCHEMA_VERSION } from './save.js';
import type { GameState, SkillSlotKey } from './state-types.js';
import {
  SKILL_SLOT_LABELS_ZH,
  cloneState,
  createNoticeBlock,
  createTextBlock,
  isNpcKilled,
  markNodeVisited,
  pushRecentLog,
} from './state-utils.js';
import { derivePlayerStats, isSkillAllowedInSlot, syncPlayerDerivedCaps } from './stats.js';

export function createNewGame(options: CreateGameOptions, reg: ContentRegistry): GameState {
  const cfg = reg.balance.character;
  const { str, agi, int: intStat, bon } = options.innate;
  const statsList = [str, agi, intStat, bon];
  for (const val of statsList) {
    if (!Number.isInteger(val) || val < cfg.innate_stat_min || val > cfg.innate_stat_max) {
      throw new Error(
        `先天属性须为 ${cfg.innate_stat_min}–${cfg.innate_stat_max} 之间的整数，收到：${val}`,
      );
    }
  }
  const sum = str + agi + intStat + bon;
  if (sum !== cfg.innate_stat_sum) {
    throw new Error(`先天四维总和须为 ${cfg.innate_stat_sum}，当前为 ${sum}`);
  }

  const startNodeId = options.startNodeId ?? cfg.starter_node_id;
  if (!reg.getNode(startNodeId)) {
    throw new Error(`起始场景节点不存在：${startNodeId}`);
  }
  const homeNodeId = reg.getNode(cfg.respawn_node_id) ? cfg.respawn_node_id : startNodeId;

  let rng = createRngState(options.seed);
  const rFac = nextInt(rng, 20);
  rng = rFac.next;
  const baseFac = clampInt(rFac.value + 30 - str, 0, 39);

  const rLuc = nextInt(rng, 20);
  rng = rLuc.next;
  const baseLuc = rLuc.value + 10;

  const fullHp = computeFullHp(0, cfg.initial_age, 0);
  const maxFood = computeMaxFood(str);
  const maxWater = computeMaxWater(str);

  const state: GameState = {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    rngState: rng,
    virtualTimeSec: 0,
    digestClockRemSec: 0,
    cultivationClockRemSec: 0,
    cultivationTimeFracSec: 0,
    currentNodeId: startNodeId,
    previousNodeId: null,
    homeNodeId,
    visitedNodeIds: [startNodeId],
    inspectedOnceIds: [],
    player: {
      name: options.name.trim() || '无名侠客',
      gender: options.gender,
      age: cfg.initial_age,
      ageProgressSec: 0,
      baseStr: str,
      baseAgi: agi,
      baseInt: intStat,
      baseBon: bon,
      baseFac,
      baseLuc,
      donateTimes: 0,
      hp: fullHp,
      maxhp: fullHp,
      fullHp,
      fp: 0,
      maxfp: 0,
      fpPlus: 0,
      mp: 0,
      maxmp: 0,
      mpPlus: 0,
      food: Math.min(cfg.initial_food, maxFood),
      water: Math.min(cfg.initial_water, maxWater),
      exp: 0,
      potential: cfg.initial_pot,
      gold: cfg.initial_gold,
      morals: cfg.initial_morals,
      sectId: null,
      skills: {},
      equippedSkills: {
        unarmed: null,
        weapon: null,
        dodge: null,
        force: null,
        parry: null,
        magic: null,
      },
      equippedGear: {
        weapon: null,
        clothes: null,
        vest: null,
        accessory: null,
        shoes: null,
        belt: null,
        cloak: null,
        rod: null,
      },
    },
    inventory: [],
    keyCollectibles: [],
    overflowStash: [],
    npcOverrides: {},
    flags: {},
    vars: {},
    rumors: [],
    recentLogs: [],
    activeDialogue: null,
    activeCombat: null,
    offlineSession: null,
    config: {
      paceMode: options.paceMode ?? reg.balance.pace_presets.default_pace,
      combatFreeActionMode:
        options.combatFreeActionMode ?? reg.balance.combat.default_free_action_mode,
      npcCombatEntryMode:
        options.npcCombatEntryMode ?? reg.balance.combat.default_combat_entry_mode,
      briefMode: options.briefMode ?? reg.balance.display.brief_mode_default,
    },
    eventSeq: 0,
    extensions: {},
  };

  for (const grant of cfg.starter_items) {
    giveItemInPlace(state, grant.item_id, grant.count, reg);
    if (grant.auto_equip) {
      equipItemInPlace(state, grant.item_id, reg);
    }
  }

  syncPlayerDerivedCaps(state, reg);
  return state;
}

function rejectStep(state: GameState, reason: string): EngineStepResult {
  return {
    nextState: state,
    events: [{ type: 'SYSTEM_NOTICE', text: reason, severity: 'warn' }],
    textBlocks: [createNoticeBlock(state, reason, 'warning', { severity: 'warn' })],
    accepted: false,
    rejectReason: reason,
  };
}

function wrapActionOutcome(
  next: GameState,
  res: { accepted: boolean; rejectReason?: string; events: GameEvent[]; textBlocks: TextBlock[] },
  fallbackReason: string,
): EngineStepResult {
  if (!res.accepted) return rejectStep(next, res.rejectReason ?? fallbackReason);
  return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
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
  markNodeVisited(state, targetNodeId);

  const brief =
    !forceFull &&
    alreadyVisited &&
    state.config.briefMode === 'first_full_revisit_brief';

  events.push({
    type: 'SCENE_ENTERED',
    nodeId: targetNode.id,
    nodeName: targetNode.name,
    brief,
  });
  textBlocks.push(formatRoomHeaderBlock(state, targetNode, reg, { brief }));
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
  const ok = (): EngineStepResult => ({ nextState: next, events, textBlocks, accepted: true });
  const notice = (text: string, kind: 'plain' | 'emphasis' | 'heal' = 'plain'): void => {
    textBlocks.push(createNoticeBlock(next, text, kind));
  };
  const findVisibleNpc = (npcId: string) => {
    const n = reg.getNode(next.currentNodeId);
    return n ? getVisibleNodeNpcs(next, n, reg).find((x) => x.id === npcId) : undefined;
  };
  const emitDialogue = (): void => {
    const vm = selectDialogueTextFrame(next, reg);
    if (vm) {
      textBlocks.push(formatDialogueBlock(next, vm));
      textBlocks.push(formatDialogueChoicesBlock(next, vm));
    }
  };
  const applyFollowups = (
    outcome: { teleportedTo?: string; pendingCombat?: { npcId: string; mode: 'spar' | 'duel' } },
    clearDlg: boolean,
  ): void => {
    if (outcome.teleportedTo) {
      if (clearDlg) next.activeDialogue = null;
      const dest = reg.getNode(outcome.teleportedTo);
      if (dest) {
        events.push({ type: 'SCENE_ENTERED', nodeId: dest.id, nodeName: dest.name, brief: false });
        textBlocks.push(formatRoomHeaderBlock(next, dest, reg, { brief: false }));
      }
    }
    if (outcome.pendingCombat) {
      const combatRes = startCombatInPlace(next, outcome.pendingCombat.npcId, outcome.pendingCombat.mode, reg);
      events.push(...combatRes.events);
      textBlocks.push(...combatRes.textBlocks);
    }
  };
  const wrap = (
    res: { accepted: boolean; rejectReason?: string; events: GameEvent[]; textBlocks: TextBlock[] },
    fb: string,
  ): EngineStepResult => wrapActionOutcome(next, res, fb);

  switch (command.type) {
    case 'LOOK': {
      const node = reg.getNode(next.currentNodeId);
      if (!node) return rejectStep(next, '当前场景不存在。');
      textBlocks.push(
        formatRoomHeaderBlock(next, node, reg, {
          brief: false,
          ...(command.expand ? { expand: command.expand } : {}),
        }),
      );
      return ok();
    }

    case 'MOVE': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法随意走动，请先分出胜负或尝试逃跑。');
      const curNode = reg.getNode(next.currentNodeId);
      if (!curNode) return rejectStep(next, '当前场景数据缺失。');
      const matched = getVisibleNodeExits(next, curNode, reg).find(
        (ex) => ex.target === command.targetNodeId && (command.dir === undefined || ex.dir === command.dir),
      );
      if (!matched) return rejectStep(next, '此处并无通往该地的去路。');
      if (!evaluateCondition(next, matched.enable_condition, reg)) {
        return rejectStep(next, formatUnmetReason(next, matched.enable_condition, reg) ?? '此去路暂不可通行。');
      }
      if (!reg.getNode(matched.target)) return rejectStep(next, '目标场景尚未连通。');

      const oldNodeId = next.currentNodeId;
      advanceVirtualTime(next, reg.balance.clock.walk_step_sec, { consumeSurvival: true, advanceAge: true }, reg);
      enterNodeAndEmit(next, matched.target, matched.one_way ? null : oldNodeId, reg, events, textBlocks);
      return ok();
    }

    case 'GO_BACK': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法退回上一处。');
      if (!next.previousNodeId) return rejectStep(next, '当前无可一键退回的来路。');
      const targetId = next.previousNodeId;
      if (!reg.getNode(targetId)) {
        next.previousNodeId = null;
        return rejectStep(next, '来路场景已不可达。');
      }
      const oldNodeId = next.currentNodeId;
      advanceVirtualTime(next, reg.balance.clock.walk_step_sec, { consumeSurvival: true, advanceAge: true }, reg);
      enterNodeAndEmit(next, targetId, oldNodeId, reg, events, textBlocks);
      return ok();
    }

    case 'TELEPORT': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法传送。');
      if (!reg.getNode(command.targetNodeId)) return rejectStep(next, '传送目标节点不存在。');
      enterNodeAndEmit(next, command.targetNodeId, null, reg, events, textBlocks);
      return ok();
    }

    case 'INSPECT_SCENE_OBJECT': {
      if (next.activeCombat) return rejectStep(next, '激战之中无暇细察周遭景物。');
      const node = reg.getNode(next.currentNodeId);
      if (!node) return rejectStep(next, '当前场景不存在。');
      const ins = node.inline_inspectables.find((i) => i.action_id === command.actionId);
      if (!ins || !evaluateCondition(next, ins.visibility_condition, reg)) {
        return rejectStep(next, '此处并无此景可察。');
      }
      if (!evaluateCondition(next, ins.enable_condition, reg)) {
        return rejectStep(next, formatUnmetReason(next, ins.enable_condition, reg) ?? '当前尚无法探查此处。');
      }
      if (ins.once && next.inspectedOnceIds.includes(ins.action_id)) {
        const repeatText = ins.already_inspected_text ?? `你再次打量了【${ins.keyword}】，未发现新的线索。`;
        events.push({ type: 'SCENE_INSPECTED', actionId: ins.action_id, text: repeatText });
        textBlocks.push(createTextBlock(next, 'narration', [{ kind: 'plain', text: repeatText }]));
        return ok();
      }
      if (ins.once) next.inspectedOnceIds.push(ins.action_id);
      const outcome = applyEffectsInPlace(next, ins.effects, reg, events);
      const combined = outcome.narrations.join('\n') || `你仔细查看了【${ins.keyword}】。`;
      events.push({ type: 'SCENE_INSPECTED', actionId: ins.action_id, text: combined });
      textBlocks.push(createTextBlock(next, 'narration', [{ kind: 'plain', text: combined }]));
      applyFollowups(outcome, false);
      return ok();
    }

    case 'INTERACT_NPC': {
      const npc = findVisibleNpc(command.npcId);
      if (!npc) return rejectStep(next, '此处并无此人。');
      const text = isNpcKilled(next, npc.id)
        ? `你看着倒地的【${npc.name}】，对方已无生息。`
        : `【${npc.title ? `${npc.title}·` : ''}${npc.name}】${npc.look_desc}`;
      textBlocks.push(createTextBlock(next, 'narration', [{ kind: 'plain', text }]));
      return ok();
    }

    case 'TALK_NPC': {
      if (next.activeCombat) return rejectStep(next, '交战正酣，无暇闲谈。');
      const npc = findVisibleNpc(command.npcId);
      if (!npc) return rejectStep(next, '此处并无此人可交谈。');
      if (isNpcKilled(next, npc.id)) return rejectStep(next, `【${npc.name}】早已离世，无法交谈。`);
      if (!npc.dialogue_root) return rejectStep(next, `【${npc.name}】沉默不语，似乎无话可说。`);
      const dlg = reg.getDialogue(npc.dialogue_root);
      if (!dlg) return rejectStep(next, '对话脚本缺失。');
      const entryNodeId = dlg.entry_node ?? 'start';
      if (!dlg.nodes[entryNodeId]) return rejectStep(next, '对话入口节点缺失。');

      next.activeDialogue = { dialogueId: dlg.id, npcId: npc.id, nodeId: entryNodeId, lineIndex: 0 };
      emitDialogue();
      events.push({ type: 'DIALOGUE_UPDATED', npcId: npc.id, dialogueId: dlg.id, nodeId: entryNodeId });
      return ok();
    }

    case 'ADVANCE_DIALOGUE': {
      if (!next.activeDialogue) return rejectStep(next, '当前并无进行中的对话。');
      const dlg = reg.getDialogue(next.activeDialogue.dialogueId);
      const dlgNode = dlg?.nodes[next.activeDialogue.nodeId];
      if (!dlg || !dlgNode) {
        next.activeDialogue = null;
        return rejectStep(next, '对话状态失效，已退出对话。');
      }
      const validLines = dlgNode.lines.filter((l) => evaluateCondition(next, l.condition, reg));
      if (next.activeDialogue.lineIndex + 1 < validLines.length) {
        next.activeDialogue.lineIndex += 1;
      }
      emitDialogue();
      return ok();
    }

    case 'CHOOSE_DIALOGUE': {
      if (!next.activeDialogue) return rejectStep(next, '当前并无进行中的对话。');
      const dlg = reg.getDialogue(next.activeDialogue.dialogueId);
      const dlgNode = dlg?.nodes[next.activeDialogue.nodeId];
      if (!dlg || !dlgNode) {
        next.activeDialogue = null;
        return rejectStep(next, '对话状态失效。');
      }
      const choice = dlgNode.choices.find((c) => c.id === command.choiceId);
      if (!choice || !evaluateCondition(next, choice.visibility_condition, reg)) {
        return rejectStep(next, '无效的对话选项。');
      }
      if (!evaluateCondition(next, choice.enable_condition, reg)) {
        return rejectStep(next, formatUnmetReason(next, choice.enable_condition, reg) ?? '尚不满足该选项条件。');
      }

      const outcome = applyEffectsInPlace(next, choice.effects, reg, events);
      if (outcome.narrations.length > 0) {
        textBlocks.push(createTextBlock(next, 'narration', [{ kind: 'plain', text: outcome.narrations.join('\n') }]));
      }

      if (choice.end || !choice.next_node || !dlg.nodes[choice.next_node]) {
        next.activeDialogue = null;
      } else {
        next.activeDialogue = {
          dialogueId: dlg.id,
          npcId: next.activeDialogue.npcId,
          nodeId: choice.next_node,
          lineIndex: 0,
        };
        emitDialogue();
        events.push({ type: 'DIALOGUE_UPDATED', npcId: next.activeDialogue.npcId, dialogueId: dlg.id, nodeId: choice.next_node });
      }
      applyFollowups(outcome, true);
      return ok();
    }

    case 'END_DIALOGUE':
      next.activeDialogue = null;
      return ok();

    case 'START_COMBAT':
      if (!findVisibleNpc(command.npcId)) return rejectStep(next, '此处并无此对手。');
      return wrap(startCombatInPlace(next, command.npcId, command.mode, reg), '无法开战。');

    case 'COMBAT_ATTACK':
      return wrap(resolveCombatAttackInPlace(next, reg), '无法普攻。');

    case 'COMBAT_SPECIAL':
      return wrap(resolveCombatSpecialInPlace(next, command.activeId, reg), '无法施展绝招。');

    case 'COMBAT_INHALE':
      return wrap(resolveCombatInhaleInPlace(next, reg), '无法吸气。');

    case 'COMBAT_USE_ITEM':
      return wrap(resolveCombatUseItemInPlace(next, command.itemId, reg), '战中无法使用该物。');

    case 'COMBAT_SWITCH_SKILL':
      return wrap(resolveCombatSwitchSkillInPlace(next, command.slot, command.skillId, reg), '战中调招失败。');

    case 'COMBAT_FLEE':
      return wrap(resolveCombatFleeInPlace(next, reg), '无法逃跑。');

    case 'COMBAT_POST_CHOICE':
      return wrap(resolveCombatPostChoiceInPlace(next, command.decision, reg), '战后决断失败。');

    case 'COMBAT_AUTO_TURN':
      return wrap(resolveCombatAutoTurnInPlace(next, reg), '已暂停自动战斗。');

    case 'AUTO_EQUIP_BEST':
      return wrap(applyAutoEquipBestInPlace(next, reg), '无法自动配招。');

    case 'BUY_ITEM': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法买卖物品。');
      const qty = Math.floor(command.count ?? 1);
      if (!Number.isFinite(qty) || qty < 1) return rejectStep(next, '购买数量无效。');
      const npc = findVisibleNpc(command.npcId);
      if (!npc || isNpcKilled(next, npc.id)) return rejectStep(next, '此处并无此商人。');
      if (!npc.shop || (npc.shop.mode !== 'buy' && npc.shop.mode !== 'both')) {
        return rejectStep(next, `【${npc.name}】并不出售商品。`);
      }
      const stockEntry = npc.shop.stock?.find((entry) => entry.item_id === command.itemId);
      const itemDef = stockEntry ? reg.getItem(stockEntry.item_id) : undefined;
      if (!stockEntry || !itemDef) return rejectStep(next, `【${npc.name}】的货架上并无此商品。`);
      const totalCost = (stockEntry.price ?? itemDef.price) * qty;
      if (next.player.gold < totalCost) {
        return rejectStep(next, `银两不足（需 ${totalCost} 两，现有 ${next.player.gold} 两）。`);
      }
      if (!canFitInInventory(next, itemDef, qty, reg)) {
        return rejectStep(next, '背包已满，请先清理空位后再购买。');
      }
      next.player.gold -= totalCost;
      giveItemInPlace(next, itemDef.id, qty, reg);
      events.push(
        { type: 'ITEM_CHANGED', itemId: itemDef.id, delta: qty },
        { type: 'STAT_CHANGED', summary: `gold -${totalCost}` },
      );
      const msg = `花费 ${totalCost} 两，向【${npc.name}】购得【${itemDef.name}】×${qty}（余银 ${next.player.gold} 两）。`;
      pushRecentLog(next, msg);
      notice(msg, 'emphasis');
      return ok();
    }

    case 'SELL_ITEM': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法典当物品。');
      const qty = Math.floor(command.count ?? 1);
      if (!Number.isFinite(qty) || qty < 1) return rejectStep(next, '典当数量无效。');
      const npc = findVisibleNpc(command.npcId);
      if (!npc || isNpcKilled(next, npc.id)) return rejectStep(next, '此处并无此当铺掌柜。');
      if (!npc.shop || (npc.shop.mode !== 'pawn' && npc.shop.mode !== 'both')) {
        return rejectStep(next, `【${npc.name}】不收典当物品。`);
      }
      const itemDef = resolvePlayerItemDef(next.player, reg, command.itemId);
      if (!itemDef) return rejectStep(next, '未找到该物品。');
      const pawnCheck = isItemPawnable(next, itemDef);
      if (!pawnCheck.ok) return rejectStep(next, pawnCheck.reason ?? `【${itemDef.name}】不可典当。`);
      if (qty > pawnCheck.availableQty) {
        return rejectStep(
          next,
          pawnCheck.equippedCount > 0
            ? `背包中可典当的闲置【${itemDef.name}】仅余 ${pawnCheck.availableQty} 件（装备中不可典当）。`
            : `背包中【${itemDef.name}】数量不足。`,
        );
      }
      if (!removeItemInPlace(next, itemDef.id, qty, reg)) {
        return rejectStep(next, `背包中【${itemDef.name}】数量不足。`);
      }
      const totalGain = computePawnSellPrice(itemDef.price, reg) * qty;
      next.player.gold += totalGain;
      events.push(
        { type: 'ITEM_CHANGED', itemId: itemDef.id, delta: -qty },
        { type: 'STAT_CHANGED', summary: `gold +${totalGain}` },
      );
      const msg = `将【${itemDef.name}】×${qty} 典当给【${npc.name}】，换得 ${totalGain} 两银子（现有 ${next.player.gold} 两）。`;
      pushRecentLog(next, msg);
      notice(msg, 'emphasis');
      return ok();
    }

    case 'SET_FP_PLUS': {
      const derived = derivePlayerStats(next.player, reg);
      const maxAllowed = Math.max(0, Math.min(next.player.maxfp, Math.floor(derived.slots.force.effectiveLevel / 2)));
      next.player.fpPlus = clampInt(command.value, 0, maxAllowed);
      notice(`加力设为 ${next.player.fpPlus}（每次出招多耗 ${next.player.fpPlus} 内力换额外伤害；设 0 不耗内力，上限 ${maxAllowed}）。`);
      return ok();
    }

    case 'SET_MP_PLUS': {
      const derived = derivePlayerStats(next.player, reg);
      const maxAllowed = Math.max(0, Math.min(next.player.maxmp, Math.floor(derived.slots.magic.effectiveLevel / 2)));
      next.player.mpPlus = clampInt(command.value, 0, maxAllowed);
      notice(`法力法点已调至 ${next.player.mpPlus}（上限 ${maxAllowed}）。`);
      return ok();
    }

    case 'LEARN_SKILL':
      return wrap(learnSkillInPlace(next, command.npcId, command.skillId, reg), '无法请教。');

    case 'PRACTICE_SKILL':
      return wrap(practiceSkillInPlace(next, command.skillId, reg), '无法练功。');

    case 'STUDY_POT_SKILL':
      return wrap(studyPotSkillCommandInPlace(next, command.skillId, command.maxSteps, reg), '无法耗潜能练该武学。');

    case 'MEDITATE_FP':
      return wrap(meditateFpInPlace(next, reg, command.mode ? { mode: command.mode } : undefined), '无法打坐。');

    case 'MEDITATE_MP':
      return wrap(meditateMpInPlace(next, reg), '无法冥思。');

    case 'AUTO_RECOVER':
      return wrap(autoRecoverInPlace(next, reg), '当前无需调息。');

    case 'RECOVER_HP':
      return wrap(recoverHpOutOfCombatInPlace(next, reg), '无法吸气补血。');

    case 'HEAL_INJURY':
      return wrap(healInjuryInPlace(next, reg), '无法疗伤。');

    case 'EQUIP_SKILL': {
      if (next.activeCombat) {
        return wrap(resolveCombatSwitchSkillInPlace(next, command.slot, command.skillId, reg), '调招失败。');
      }
      const slot: SkillSlotKey = command.slot;
      if (command.skillId !== null) {
        const def = reg.getSkill(command.skillId);
        if (!def || !next.player.skills[command.skillId]) return rejectStep(next, '尚未习得该武学，无法装配。');
        if (def.slot_category === 'knowledge') return rejectStep(next, `【${def.name}】为学识类技艺，无需装配槽位。`);
        if (!isSkillAllowedInSlot(def, slot)) return rejectStep(next, `【${def.name}】不适配该武学槽位。`);
      }
      next.player.equippedSkills[slot] = command.skillId;
      syncPlayerDerivedCaps(next, reg);
      const label = command.skillId ? `【${reg.getSkill(command.skillId)?.name ?? command.skillId}】` : '默认基本功';
      notice(`已将${SKILL_SLOT_LABELS_ZH[slot]}槽调整为 ${label}。`);
      return ok();
    }

    case 'EQUIP_ITEM': {
      if (next.activeCombat && next.config.combatFreeActionMode === 'balanced') {
        return rejectStep(next, '平衡模式下不可在战斗中更换全身装备。');
      }
      const res = equipItemInPlace(next, command.itemId, reg);
      if (!res.ok) return rejectStep(next, res.message);
      notice(res.message);
      return ok();
    }

    case 'USE_ITEM': {
      if (next.activeCombat) {
        return wrap(resolveCombatUseItemInPlace(next, command.itemId, reg), '战中无法使用该物。');
      }
      const item = resolvePlayerItemDef(next.player, reg, command.itemId);
      if (!item) return rejectStep(next, '未找到该物品。');
      if (!item.usable_out_of_combat) return rejectStep(next, `【${item.name}】当前无法直接使用。`);
      if (!next.inventory.some((e) => e.itemId === command.itemId && e.quantity > 0)) {
        return rejectStep(next, `行囊中已无【${item.name}】。`);
      }
      const effCheck = checkItemUseEffectiveness(next, item, reg);
      if (!effCheck.effective) {
        return rejectStep(next, effCheck.reason ?? `当前状态已满，无需使用【${item.name}】。`);
      }
      if (item.consumable) removeItemInPlace(next, command.itemId, 1, reg);
      const outcome = applyEffectsInPlace(next, item.use_effects, reg, events);
      const baseText = outcome.narrations.join('\n') || `你使用了【${item.name}】。`;
      const deltaSuffix = outcome.recoveryNotes.length > 0 ? `（${outcome.recoveryNotes.join('，')}）` : '';
      notice(`${baseText}${deltaSuffix}`, 'heal');
      return ok();
    }

    case 'DROP_ITEM': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法整理背包丢弃物品。');
      const item = resolvePlayerItemDef(next.player, reg, command.itemId);
      if (!item) return rejectStep(next, '未找到该物品。');
      if (item.key_item || !item.droppable) {
        return rejectStep(next, `【${item.name}】为重要信物或不可丢弃物品，无法丢弃。`);
      }
      const qty = Math.max(1, Math.floor(command.count ?? 1));
      if (!removeItemInPlace(next, command.itemId, qty, reg)) {
        return rejectStep(next, `背包中【${item.name}】数量不足，无法丢弃。`);
      }
      events.push({ type: 'ITEM_CHANGED', itemId: command.itemId, delta: -qty });
      const msg = `你丢弃了【${item.name}】×${qty}。`;
      pushRecentLog(next, msg);
      notice(msg);
      return ok();
    }

    case 'REST_AT_INN': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法休息。');
      const spot = reg.getNode(next.currentNodeId)?.rest_spot;
      if (!spot) return rejectStep(next, '此处没有床榻或客栈可供休息，请前往客栈或自家小院。');
      const d = derivePlayerStats(next.player, reg);
      if (spot === 'inn') {
        if (next.player.hp >= d.fullHp && next.player.maxhp >= d.fullHp && next.player.fp >= next.player.maxfp) {
          return rejectStep(next, '你气血和内力均已全满，无需休息。');
        }
      } else if (next.player.hp >= next.player.maxhp && next.player.fp >= next.player.maxfp) {
        return rejectStep(
          next,
          next.player.maxhp < d.fullHp
            ? '外伤与内力均已回满，床榻小憩无法治愈内伤，请运功疗伤、吃金创药或去客栈休息。'
            : '你气血和内力均已全满，无需休息。',
        );
      }
      const cdUntil = next.restCooldownUntilSec ?? 0;
      if (next.virtualTimeSec < cdUntil) {
        return rejectStep(next, `你刚刚休息过，还需等待 ${cdUntil - next.virtualTimeSec} 秒后才能再休息。`);
      }
      const outcome = executeRestAtSpotInPlace(next, spot, reg, events);
      notice(outcome.narrations.join('\n') || '休息完毕。', 'heal');
      return ok();
    }

    case 'RESOLVE_IDLE':
      return wrap(
        resolveWallIdleInPlace(
          next,
          {
            elapsedSec: command.elapsedSec,
            ...(command.carry !== undefined ? { carry: command.carry } : {}),
            ...(command.quiet !== undefined ? { quiet: command.quiet } : {}),
            ...(command.allowVitalRecovery !== undefined ? { allowVitalRecovery: command.allowVitalRecovery } : {}),
            ...(command.maxRates !== undefined ? { maxRates: command.maxRates } : {}),
          },
          reg,
        ),
        '挂机结算失败。',
      );

    case 'SHOW_MAP':
      textBlocks.push(formatAsciiMapBlock(next, reg, command.scope));
      return ok();

    case 'SET_CONFIG':
      next.config = { ...next.config, ...command.patch };
      notice('偏好设置已更新。');
      return ok();

    case 'CLAIM_OVERFLOW': {
      const res = claimOverflowInPlace(next, reg);
      notice(
        res.movedCount > 0
          ? `已从临时存放取出 ${res.movedCount} 件物品${res.remainingEntries > 0 ? `（仍有 ${res.remainingEntries} 项待取）` : ''}。`
          : '临时存放当前为空或背包仍无空位。',
      );
      return ok();
    }

    case 'FLY_TO_ANCHOR': {
      const check = evaluateFlyToAnchorEligibility(next, command.anchorId, reg);
      if (!check.allowed) return rejectStep(next, check.reason ?? '当前无法施展轻功速行。');
      const entry = reg.flyAnchorsById.get(command.anchorId);
      if (!entry) return rejectStep(next, '未知的轻功速行地点。');
      const targetNode = reg.getNode(entry.nodeId);
      if (!targetNode) return rejectStep(next, '轻功速行目标地点不存在。');
      advanceVirtualTime(next, reg.balance.clock.walk_step_sec, { consumeSurvival: false }, reg);
      next.player.fp = Math.max(0, next.player.fp - entry.anchor.fp_cost);
      const flyMsg = `你施展轻功速行，耗内 ${entry.anchor.fp_cost}，须臾飞渡至【${targetNode.name}】！`;
      notice(flyMsg, 'emphasis');
      pushRecentLog(next, flyMsg);
      events.push({ type: 'STAT_CHANGED', summary: `fp -${entry.anchor.fp_cost}` });
      enterNodeAndEmit(next, entry.nodeId, null, reg, events, textBlocks);
      return ok();
    }

    case 'STUDY_MANUAL':
      return wrap(
        studyManualCommandInPlace(next, command.itemId, command.skillId, command.maxSteps, reg, command.mode),
        '无法研读该秘籍。',
      );

    case 'ACCEPT_BOUNTY':
      return wrap(acceptBountyInPlace(next, command.npcId, reg), '无法接取悬赏。');

    case 'ABANDON_BOUNTY':
      return wrap(abandonBountyInPlace(next), '无法放弃悬赏。');

    case 'CLAIM_BOUNTY':
      return wrap(claimBountyInPlace(next, command.npcId, reg), '无法交付领赏。');

    case 'FORGE_CUSTOM_WEAPON':
      return wrap(
        forgeCustomWeaponInPlace(next, command.npcId, command.weaponType, command.baseName, reg, syncPlayerDerivedCaps),
        '铸剑失败。',
      );

    case 'REFORGE_CUSTOM_WEAPON':
      return wrap(
        reforgeCustomWeaponInPlace(next, command.npcId, command.weaponType, command.baseName, reg),
        '重铸失败。',
      );

    case 'RESOLVE_REFORGE':
      return wrap(resolveReforgeInPlace(next, command.decision, reg, syncPlayerDerivedCaps), '重铸选择失败。');
  }
}
