import type { ContentRegistry } from '@wuxia/content-schema';
import {
  advanceVirtualTime,
  resolveOfflineSession,
  validateOfflineStart,
} from './clock.js';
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
  healInjuryInPlace,
  learnSkillInPlace,
  meditateFpInPlace,
  meditateMpInPlace,
  practiceSkillInPlace,
  recoverHpOutOfCombatInPlace,
} from './cultivation.js';
import {
  applyEffectsInPlace,
  checkItemUseEffectiveness,
  claimOverflowInPlace,
  equipItemInPlace,
  executeRestAtSpotInPlace,
  giveItemInPlace,
  removeItemInPlace,
} from './effects.js';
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
import { selectDialogueTextFrame } from './queries.js';
import { CURRENT_SAVE_SCHEMA_VERSION } from './save.js';
import type { GameState, SkillSlotKey } from './state-types.js';
import {
  cloneState,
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
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'warning', text: reason, meta: { severity: 'warn' } }])],
    accepted: false,
    rejectReason: reason,
  };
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

const OFFLINE_ALLOWED_COMMANDS: ReadonlySet<GameCommand['type']> = new Set([
  'LOOK',
  'SHOW_MAP',
  'SET_CONFIG',
  'RESOLVE_OFFLINE',
]);

export function step(
  state: GameState,
  command: GameCommand,
  reg: ContentRegistry,
): EngineStepResult {
  const next = cloneState(state);
  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];

  // AUD-06: Deterministic single-point offline meditation/practice lock (zero Date.now() in step()).
  if (next.offlineSession !== null && !OFFLINE_ALLOWED_COMMANDS.has(command.type)) {
    return rejectStep(next, '你正在闭关修行中，请先出关结算后再行他事。');
  }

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
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'MOVE': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法随意走动，请先分出胜负或尝试逃跑。');
      const curNode = reg.getNode(next.currentNodeId);
      if (!curNode) return rejectStep(next, '当前场景数据缺失。');
      const visibleExits = getVisibleNodeExits(next, curNode, reg);
      const matched = visibleExits.find(
        (ex) =>
          ex.target === command.targetNodeId &&
          (command.dir === undefined || ex.dir === command.dir),
      );
      if (!matched) {
        return rejectStep(next, '此处并无通往该地的去路。');
      }
      if (!evaluateCondition(next, matched.enable_condition, reg)) {
        return rejectStep(
          next,
          formatUnmetReason(next, matched.enable_condition, reg) ?? '此去路暂不可通行。',
        );
      }
      if (!reg.getNode(matched.target)) {
        return rejectStep(next, '目标场景尚未连通。');
      }

      const oldNodeId = next.currentNodeId;
      // PT-E1-03: one_way exits strictly clear previousNodeId!
      const nextPrev = matched.one_way ? null : oldNodeId;
      advanceVirtualTime(
        next,
        reg.balance.clock.walk_step_sec,
        { consumeSurvival: true, advanceAge: true },
        reg,
      );
      enterNodeAndEmit(next, matched.target, nextPrev, reg, events, textBlocks);
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'GO_BACK': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法退回上一处。');
      if (!next.previousNodeId) {
        return rejectStep(next, '当前无可一键退回的来路。');
      }
      const targetId = next.previousNodeId;
      if (!reg.getNode(targetId)) {
        next.previousNodeId = null;
        return rejectStep(next, '来路场景已不可达。');
      }
      const oldNodeId = next.currentNodeId;
      advanceVirtualTime(
        next,
        reg.balance.clock.walk_step_sec,
        { consumeSurvival: true, advanceAge: true },
        reg,
      );
      enterNodeAndEmit(next, targetId, oldNodeId, reg, events, textBlocks);
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'TELEPORT': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法传送。');
      if (!reg.getNode(command.targetNodeId)) {
        return rejectStep(next, '传送目标节点不存在。');
      }
      // PT-E1-03: teleport strictly clears previousNodeId!
      enterNodeAndEmit(next, command.targetNodeId, null, reg, events, textBlocks);
      return { nextState: next, events, textBlocks, accepted: true };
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
        return rejectStep(
          next,
          formatUnmetReason(next, ins.enable_condition, reg) ?? '当前尚无法探查此处。',
        );
      }
      if (ins.once && next.inspectedOnceIds.includes(ins.action_id)) {
        const repeatText = ins.already_inspected_text ?? `你再次打量了【${ins.keyword}】，未发现新的线索。`;
        events.push({ type: 'SCENE_INSPECTED', actionId: ins.action_id, text: repeatText });
        textBlocks.push(createTextBlock(next, 'narration', [{ kind: 'plain', text: repeatText }]));
        return { nextState: next, events, textBlocks, accepted: true };
      }

      if (ins.once) {
        next.inspectedOnceIds.push(ins.action_id);
      }
      const outcome = applyEffectsInPlace(next, ins.effects, reg, events);
      const combined = outcome.narrations.join('\n') || `你仔细查看了【${ins.keyword}】。`;
      events.push({ type: 'SCENE_INSPECTED', actionId: ins.action_id, text: combined });
      textBlocks.push(createTextBlock(next, 'narration', [{ kind: 'plain', text: combined }]));

      if (outcome.teleportedTo) {
        const dest = reg.getNode(outcome.teleportedTo);
        if (dest) {
          events.push({ type: 'SCENE_ENTERED', nodeId: dest.id, nodeName: dest.name, brief: false });
          textBlocks.push(formatRoomHeaderBlock(next, dest, reg, { brief: false }));
        }
      }
      if (outcome.pendingCombat) {
        const combatRes = startCombatInPlace(
          next,
          outcome.pendingCombat.npcId,
          outcome.pendingCombat.mode,
          reg,
        );
        events.push(...combatRes.events);
        textBlocks.push(...combatRes.textBlocks);
      }
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'INTERACT_NPC': {
      const node = reg.getNode(next.currentNodeId);
      const visible = node ? getVisibleNodeNpcs(next, node, reg) : [];
      const npc = visible.find((n) => n.id === command.npcId);
      if (!npc) return rejectStep(next, '此处并无此人。');
      const killed = isNpcKilled(next, npc.id);
      const text = killed
        ? `你看着地上【${npc.name}】的遗骸，微风吹过，令人唏嘘。`
        : `【${npc.title ? `${npc.title}·` : ''}${npc.name}】${npc.look_desc}`;
      textBlocks.push(createTextBlock(next, 'narration', [{ kind: 'plain', text }]));
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'TALK_NPC': {
      if (next.activeCombat) return rejectStep(next, '交战正酣，无暇闲谈。');
      const node = reg.getNode(next.currentNodeId);
      const visible = node ? getVisibleNodeNpcs(next, node, reg) : [];
      const npc = visible.find((n) => n.id === command.npcId);
      if (!npc) return rejectStep(next, '此处并无此人可交谈。');
      if (isNpcKilled(next, npc.id)) return rejectStep(next, `【${npc.name}】早已离世，无法交谈。`);
      if (!npc.dialogue_root) return rejectStep(next, `【${npc.name}】沉默不语，似乎无话可说。`);
      const dlg = reg.getDialogue(npc.dialogue_root);
      if (!dlg) return rejectStep(next, '对话脚本缺失。');

      const entryNodeId = dlg.entry_node ?? 'start';
      if (!dlg.nodes[entryNodeId]) return rejectStep(next, '对话入口节点缺失。');

      next.activeDialogue = {
        dialogueId: dlg.id,
        npcId: npc.id,
        nodeId: entryNodeId,
        lineIndex: 0,
      };
      const vm = selectDialogueTextFrame(next, reg);
      if (vm) {
        textBlocks.push(formatDialogueBlock(next, vm));
        textBlocks.push(formatDialogueChoicesBlock(next, vm));
      }
      events.push({
        type: 'DIALOGUE_UPDATED',
        npcId: npc.id,
        dialogueId: dlg.id,
        nodeId: entryNodeId,
      });
      return { nextState: next, events, textBlocks, accepted: true };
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
      const vm = selectDialogueTextFrame(next, reg);
      if (vm) {
        textBlocks.push(formatDialogueBlock(next, vm));
        textBlocks.push(formatDialogueChoicesBlock(next, vm));
      }
      return { nextState: next, events, textBlocks, accepted: true };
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
        return rejectStep(
          next,
          formatUnmetReason(next, choice.enable_condition, reg) ?? '尚不满足该选项条件。',
        );
      }

      const outcome = applyEffectsInPlace(next, choice.effects, reg, events);
      if (outcome.narrations.length > 0) {
        textBlocks.push(
          createTextBlock(next, 'narration', [{ kind: 'plain', text: outcome.narrations.join('\n') }]),
        );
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
        const vm = selectDialogueTextFrame(next, reg);
        if (vm) {
          textBlocks.push(formatDialogueBlock(next, vm));
          textBlocks.push(formatDialogueChoicesBlock(next, vm));
        }
        events.push({
          type: 'DIALOGUE_UPDATED',
          npcId: next.activeDialogue.npcId,
          dialogueId: dlg.id,
          nodeId: choice.next_node,
        });
      }

      if (outcome.teleportedTo) {
        next.activeDialogue = null;
        const dest = reg.getNode(outcome.teleportedTo);
        if (dest) {
          events.push({ type: 'SCENE_ENTERED', nodeId: dest.id, nodeName: dest.name, brief: false });
          textBlocks.push(formatRoomHeaderBlock(next, dest, reg, { brief: false }));
        }
      }

      if (outcome.pendingCombat) {
        const combatRes = startCombatInPlace(
          next,
          outcome.pendingCombat.npcId,
          outcome.pendingCombat.mode,
          reg,
        );
        events.push(...combatRes.events);
        textBlocks.push(...combatRes.textBlocks);
      }
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'END_DIALOGUE': {
      next.activeDialogue = null;
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'START_COMBAT': {
      const node = reg.getNode(next.currentNodeId);
      const visible = node ? getVisibleNodeNpcs(next, node, reg) : [];
      if (!visible.some((n) => n.id === command.npcId)) {
        return rejectStep(next, '此处并无此对手。');
      }
      const res = startCombatInPlace(next, command.npcId, command.mode, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '无法开战。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'COMBAT_ATTACK': {
      const res = resolveCombatAttackInPlace(next, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '无法普攻。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'COMBAT_SPECIAL': {
      const res = resolveCombatSpecialInPlace(next, command.activeId, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '无法施展绝招。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'COMBAT_INHALE': {
      const res = resolveCombatInhaleInPlace(next, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '无法吸气。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'COMBAT_USE_ITEM': {
      const res = resolveCombatUseItemInPlace(next, command.itemId, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '战中无法使用该物。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'COMBAT_SWITCH_SKILL': {
      const res = resolveCombatSwitchSkillInPlace(next, command.slot, command.skillId, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '战中调招失败。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'COMBAT_FLEE': {
      const res = resolveCombatFleeInPlace(next, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '无法逃跑。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'COMBAT_POST_CHOICE': {
      const res = resolveCombatPostChoiceInPlace(next, command.decision, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '战后决断失败。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'SET_FP_PLUS': {
      const derived = derivePlayerStats(next.player, reg);
      const maxAllowed = Math.min(next.player.maxfp, Math.floor(derived.slots.force.effectiveLevel / 2));
      next.player.fpPlus = clampInt(command.value, 0, Math.max(0, maxAllowed));
      const msg = `内力加力已调至 ${next.player.fpPlus}（上限 ${Math.max(0, maxAllowed)}）。`;
      textBlocks.push(createTextBlock(next, 'system_notice', [{ kind: 'plain', text: msg }]));
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'SET_MP_PLUS': {
      const derived = derivePlayerStats(next.player, reg);
      const maxAllowed = Math.min(next.player.maxmp, Math.floor(derived.slots.magic.effectiveLevel / 2));
      next.player.mpPlus = clampInt(command.value, 0, Math.max(0, maxAllowed));
      const msg = `法力法点已调至 ${next.player.mpPlus}（上限 ${Math.max(0, maxAllowed)}）。`;
      textBlocks.push(createTextBlock(next, 'system_notice', [{ kind: 'plain', text: msg }]));
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'LEARN_SKILL': {
      const res = learnSkillInPlace(next, command.npcId, command.skillId, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '无法请教。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'PRACTICE_SKILL': {
      const res = practiceSkillInPlace(next, command.skillId, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '无法练功。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'MEDITATE_FP': {
      const res = meditateFpInPlace(next, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '无法打坐。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'MEDITATE_MP': {
      const res = meditateMpInPlace(next, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '无法冥思。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'RECOVER_HP': {
      const res = recoverHpOutOfCombatInPlace(next, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '无法吸气补血。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'HEAL_INJURY': {
      const res = healInjuryInPlace(next, reg);
      if (!res.accepted) return rejectStep(next, res.rejectReason ?? '无法疗伤。');
      return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
    }

    case 'EQUIP_SKILL': {
      if (next.activeCombat) {
        const res = resolveCombatSwitchSkillInPlace(next, command.slot, command.skillId, reg);
        if (!res.accepted) return rejectStep(next, res.rejectReason ?? '调招失败。');
        return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
      }
      const slot: SkillSlotKey = command.slot;
      if (command.skillId !== null) {
        const def = reg.getSkill(command.skillId);
        if (!def || !next.player.skills[command.skillId]) {
          return rejectStep(next, '尚未习得该武学，无法装配。');
        }
        if (def.slot_category === 'knowledge') {
          return rejectStep(next, `【${def.name}】为学识类技艺，无需装配槽位。`);
        }
        if (!isSkillAllowedInSlot(def, slot)) {
          return rejectStep(next, `【${def.name}】不适配该武学槽位。`);
        }
      }
      next.player.equippedSkills[slot] = command.skillId;
      syncPlayerDerivedCaps(next, reg);
      const label = command.skillId ? `【${reg.getSkill(command.skillId)?.name ?? command.skillId}】` : '空';
      const msg = `已将武学槽位调整为 ${label}。`;
      textBlocks.push(createTextBlock(next, 'system_notice', [{ kind: 'plain', text: msg }]));
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'EQUIP_ITEM': {
      if (next.activeCombat && next.config.combatFreeActionMode === 'balanced') {
        return rejectStep(next, '平衡模式下不可在战斗中更换全身装备。');
      }
      const res = equipItemInPlace(next, command.itemId, reg);
      if (!res.ok) return rejectStep(next, res.message);
      textBlocks.push(createTextBlock(next, 'system_notice', [{ kind: 'plain', text: res.message }]));
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'USE_ITEM': {
      if (next.activeCombat) {
        const res = resolveCombatUseItemInPlace(next, command.itemId, reg);
        if (!res.accepted) return rejectStep(next, res.rejectReason ?? '战中无法使用该物。');
        return { nextState: next, events: res.events, textBlocks: res.textBlocks, accepted: true };
      }
      const item = reg.getItem(command.itemId);
      if (!item) return rejectStep(next, '未找到该物品。');
      if (!item.usable_out_of_combat) {
        return rejectStep(next, `【${item.name}】当前无法直接使用。`);
      }
      const hasItem = next.inventory.some((e) => e.itemId === command.itemId && e.quantity > 0);
      if (!hasItem) return rejectStep(next, `行囊中已无【${item.name}】。`);

      // AUD-14: Prevent wasting consumables when all target stats are already full.
      const effCheck = checkItemUseEffectiveness(next, item, reg);
      if (!effCheck.effective) {
        return rejectStep(next, effCheck.reason ?? `当前状态已满，无需使用【${item.name}】。`);
      }

      if (item.consumable) {
        removeItemInPlace(next, command.itemId, 1, reg);
      }
      const outcome = applyEffectsInPlace(next, item.use_effects, reg, events);
      const baseText = outcome.narrations.join('\n') || `你使用了【${item.name}】。`;
      const deltaSuffix =
        outcome.recoveryNotes.length > 0 ? `（${outcome.recoveryNotes.join('，')}）` : '';
      textBlocks.push(createTextBlock(next, 'system_notice', [{ kind: 'heal', text: `${baseText}${deltaSuffix}` }]));
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'DROP_ITEM': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法整理行囊舍弃物品。');
      const item = reg.getItem(command.itemId);
      if (!item) return rejectStep(next, '未找到该物品。');
      if (item.key_item || !item.droppable) {
        return rejectStep(next, `【${item.name}】为关键信物或不可丢弃之物，无法舍弃。`);
      }
      const qty = Math.max(1, Math.floor(command.count ?? 1));
      if (!removeItemInPlace(next, command.itemId, qty, reg)) {
        return rejectStep(next, `行囊中【${item.name}】数量不足，无法舍弃。`);
      }
      events.push({ type: 'ITEM_CHANGED', itemId: command.itemId, delta: -qty });
      const msg = `你舍弃了【${item.name}】×${qty}。`;
      pushRecentLog(next, msg);
      textBlocks.push(createTextBlock(next, 'system_notice', [{ kind: 'plain', text: msg }]));
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'REST_AT_INN': {
      if (next.activeCombat) return rejectStep(next, '战斗中无法歇息。');
      const curNode = reg.getNode(next.currentNodeId);
      const spot = curNode?.rest_spot;
      if (!spot) {
        return rejectStep(next, '此处并无床榻客舍可供安歇，请前往客栈或自家卧榻休整。');
      }
      const d = derivePlayerStats(next.player, reg);
      if (spot === 'inn') {
        if (
          next.player.hp >= d.fullHp &&
          next.player.maxhp >= d.fullHp &&
          next.player.fp >= next.player.maxfp
        ) {
          return rejectStep(next, '你气血充盈、内息饱满，无需歇息。');
        }
      } else if (next.player.hp >= next.player.maxhp && next.player.fp >= next.player.maxfp) {
        return rejectStep(
          next,
          next.player.maxhp < d.fullHp
            ? '你外伤与内力均已充盈，卧榻小憩无法治愈内伤，请运功疗伤、服金创药或赴客栈宿歇。'
            : '你气血充盈、内息饱满，无需歇息。',
        );
      }
      const cdUntil = next.restCooldownUntilSec ?? 0;
      if (next.virtualTimeSec < cdUntil) {
        const remain = cdUntil - next.virtualTimeSec;
        return rejectStep(next, `你方才刚歇息过，尚无睡意（约需再过 ${remain} 秒后方可再歇）。`);
      }

      const outcome = executeRestAtSpotInPlace(next, spot, reg, events);
      textBlocks.push(
        createTextBlock(next, 'system_notice', [
          { kind: 'heal', text: outcome.narrations.join('\n') || '休整完毕。' },
        ]),
      );
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'START_OFFLINE': {
      if (!Number.isFinite(command.startedAtUnixMs) || command.startedAtUnixMs < 0) {
        return rejectStep(next, '闭关时间戳无效，无法开启离线闭关。');
      }
      const err = validateOfflineStart(next, command.kind, command.skillId, reg);
      if (err) return rejectStep(next, err);
      next.offlineSession = {
        kind: command.kind,
        startedAtUnixMs: command.startedAtUnixMs,
        ...(command.skillId ? { skillId: command.skillId } : {}),
      };
      const msg =
        command.kind === 'meditate_fp'
          ? '你已盘膝进入深度闭关打坐（闭关期间锁定行动、冻结食水与年岁，满 1 分钟起计，最长结算 8 小时）。'
          : '你已进入深度闭关练功（闭关期间锁定行动、冻结食水与年岁，满 1 分钟起计，最长结算 8 小时）。';
      textBlocks.push(createTextBlock(next, 'system_notice', [{ kind: 'emphasis', text: msg }]));
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'RESOLVE_OFFLINE': {
      if (!Number.isFinite(command.nowUnixMs) || command.nowUnixMs < 0) {
        return rejectStep(next, '当前结算时间戳无效，请检查设备时钟。');
      }
      if (next.offlineSession === null) {
        return rejectStep(next, '当前没有进行中的离线闭关。');
      }
      const resolved = resolveOfflineSession(next, command.nowUnixMs, reg);
      return {
        nextState: resolved.nextState,
        events: [
          {
            type: 'SYSTEM_NOTICE',
            text: resolved.summaryText,
            severity: resolved.rollbackDetected ? 'warn' : 'info',
          },
        ],
        textBlocks: [resolved.noticeBlock],
        accepted: true,
      };
    }

    case 'SHOW_MAP': {
      textBlocks.push(formatAsciiMapBlock(next, reg, command.scope));
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'SET_CONFIG': {
      next.config = {
        ...next.config,
        ...command.patch,
      };
      textBlocks.push(createTextBlock(next, 'system_notice', [{ kind: 'plain', text: '偏好设置已更新。' }]));
      return { nextState: next, events, textBlocks, accepted: true };
    }

    case 'CLAIM_OVERFLOW': {
      const res = claimOverflowInPlace(next, reg);
      const msg =
        res.movedCount > 0
          ? `已从暂存箱取出 ${res.movedCount} 件物品${res.remainingEntries > 0 ? `（仍有 ${res.remainingEntries} 项待取）` : ''}。`
          : '暂存箱当前为空或行囊仍无空位。';
      textBlocks.push(createTextBlock(next, 'system_notice', [{ kind: 'plain', text: msg }]));
      return { nextState: next, events, textBlocks, accepted: true };
    }
  }
}
