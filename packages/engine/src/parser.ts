import type { ContentRegistry, Direction } from '@wuxia/content-schema';
import { evaluateCondition } from './conditions.js';
import { getVisibleNodeExits, getVisibleNodeNpcs } from './formatter.js';
import type { GameCommand } from './protocol-types.js';
import type { GameState } from './state-types.js';

const DIR_ALIASES: Record<string, Direction> = {
  n: 'north',
  north: 'north',
  北: 'north',
  s: 'south',
  south: 'south',
  南: 'south',
  e: 'east',
  east: 'east',
  东: 'east',
  w: 'west',
  west: 'west',
  西: 'west',
  ne: 'northeast',
  northeast: 'northeast',
  东北: 'northeast',
  nw: 'northwest',
  northwest: 'northwest',
  西北: 'northwest',
  se: 'southeast',
  southeast: 'southeast',
  东南: 'southeast',
  sw: 'southwest',
  southwest: 'southwest',
  西南: 'southwest',
  u: 'up',
  up: 'up',
  上: 'up',
  d: 'down',
  down: 'down',
  下: 'down',
  in: 'enter',
  enter: 'enter',
  进: 'enter',
  out: 'out',
  出: 'out',
};

export interface ParsedCommandResult {
  ok: true;
  command: GameCommand;
}

export interface ParsedCommandError {
  ok: false;
  error: string;
}

export type ParseTextCommandResult = ParsedCommandResult | ParsedCommandError;

/**
 * Pure MUD short-command parser (for mobile command drawer & CLI playtest harness).
 */
export function parseTextCommand(
  rawInput: string,
  state: GameState,
  reg: ContentRegistry,
): ParseTextCommandResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: '请输入指令。' };
  }

  const parts = trimmed.split(/\s+/);
  const verb = (parts[0] ?? '').toLowerCase();
  const arg = parts.slice(1).join(' ').trim();

  // Direct direction shortcuts
  const mappedDir = DIR_ALIASES[verb];
  if (mappedDir) {
    const node = reg.getNode(state.currentNodeId);
    const exits = node ? getVisibleNodeExits(state, node, reg) : [];
    const matchedExit = exits.find((e) => e.dir === mappedDir);
    if (!matchedExit) {
      return { ok: false, error: '此方向并无可行去路。' };
    }
    return { ok: true, command: { type: 'MOVE', targetNodeId: matchedExit.target, dir: matchedExit.dir } };
  }

  if (verb === 'back' || verb === 'b' || verb === '退' || verb === '退回' || verb === '回') {
    return { ok: true, command: { type: 'GO_BACK' } };
  }

  if (verb === 'l' || verb === 'look' || verb === '看' || verb === '环顾') {
    if (!arg) {
      return { ok: true, command: { type: 'LOOK' } };
    }
    const node = reg.getNode(state.currentNodeId);
    if (node) {
      const ins = node.inline_inspectables.find(
        (i) =>
          (i.keyword === arg || i.action_id === arg) &&
          evaluateCondition(state, i.visibility_condition, reg),
      );
      if (ins) {
        return { ok: true, command: { type: 'INSPECT_SCENE_OBJECT', actionId: ins.action_id } };
      }
      const npc = getVisibleNodeNpcs(state, node, reg).find((n) => n.name === arg || n.id === arg);
      if (npc) {
        return { ok: true, command: { type: 'INTERACT_NPC', npcId: npc.id } };
      }
    }
    return { ok: false, error: `此处未找到可查看的目标「${arg}」。` };
  }

  if (verb === 'map' || verb === 'm' || verb === '舆图' || verb === '地图') {
    const scope = arg === 'world' || arg === '九州' || arg === '世界' ? 'world' : 'region';
    return { ok: true, command: { type: 'SHOW_MAP', scope } };
  }

  if (verb === 'tiaoxi' || verb === '调息') {
    return { ok: true, command: { type: 'AUTO_RECOVER' } };
  }
  if (verb === 'dazuo' || verb === '打坐') {
    return { ok: true, command: { type: 'MEDITATE_FP' } };
  }
  if (verb === 'ningqi' || verb === '凝气') {
    return { ok: true, command: { type: 'MEDITATE_FP', mode: 'condense' } };
  }
  if (verb === 'yanxi' || verb === '研习') {
    if (!arg) return { ok: false, error: '请指明要研习的武学名称，例如：研习 清风剑法。' };
    const matched = reg.skills.find((sk) => sk.id === arg || sk.name === arg);
    if (!matched) return { ok: false, error: `未找到武学「${arg}」。` };
    return { ok: true, command: { type: 'STUDY_POT_SKILL', skillId: matched.id } };
  }
  if (verb === 'liaoshang' || verb === '疗伤') {
    return { ok: true, command: { type: 'HEAL_INJURY' } };
  }
  if (verb === 'xiqi' || verb === '吸气') {
    return {
      ok: true,
      command: state.activeCombat ? { type: 'COMBAT_INHALE' } : { type: 'RECOVER_HP' },
    };
  }
  if (verb === 'attack' || verb === 'a' || verb === '攻' || verb === '普攻') {
    return { ok: true, command: { type: 'COMBAT_ATTACK' } };
  }
  if (verb === 'flee' || verb === 'run' || verb === '逃' || verb === '逃跑' || verb === '收手') {
    return { ok: true, command: { type: 'COMBAT_FLEE' } };
  }
  if (verb === 'spare' || verb === '饶命' || verb === '不劈') {
    return { ok: true, command: { type: 'COMBAT_POST_CHOICE', decision: 'spare' } };
  }
  if (verb === 'kill' || verb === '斩杀' || verb === '劈') {
    return { ok: true, command: { type: 'COMBAT_POST_CHOICE', decision: 'kill' } };
  }
  if (verb === 'rest' || verb === '歇息' || verb === '休息') {
    const duration = arg === 'overnight' || arg === '宿夜' ? 'overnight' : 'nap';
    return { ok: true, command: { type: 'REST_AT_INN', duration } };
  }

  if (verb === 'talk' || verb === '交谈' || verb === '对话') {
    if (!arg) return { ok: false, error: '请指明交谈对象，例如：交谈 教头。' };
    const node = reg.getNode(state.currentNodeId);
    const npc = node ? getVisibleNodeNpcs(state, node, reg).find((n) => n.name === arg || n.id === arg) : undefined;
    if (!npc) return { ok: false, error: `此处未见「${arg}」。` };
    return { ok: true, command: { type: 'TALK_NPC', npcId: npc.id } };
  }

  if (verb === 'spar' || verb === '切磋' || verb === 'duel' || verb === '决斗') {
    if (!arg) return { ok: false, error: '请指明对手姓名。' };
    const node = reg.getNode(state.currentNodeId);
    const npc = node ? getVisibleNodeNpcs(state, node, reg).find((n) => n.name === arg || n.id === arg) : undefined;
    if (!npc) return { ok: false, error: `此处未见「${arg}」。` };
    const mode = verb === 'spar' || verb === '切磋' ? 'spar' : 'duel';
    return { ok: true, command: { type: 'START_COMBAT', npcId: npc.id, mode } };
  }

  if (verb === 'drop' || verb === '舍弃' || verb === '丢弃') {
    if (!arg) return { ok: false, error: '请指明要舍弃的物品名称。' };
    const matched = state.inventory.find((entry) => {
      const def = reg.getItem(entry.itemId);
      return entry.itemId === arg || def?.name === arg;
    });
    if (!matched) return { ok: false, error: `行囊中未找到「${arg}」。` };
    return { ok: true, command: { type: 'DROP_ITEM', itemId: matched.itemId, count: 1 } };
  }

  return {
    ok: false,
    error: `无法识别指令「${trimmed}」。可尝试：北/南/东/西、环顾、舆图、调息、吸气、打坐、凝气、疗伤、研习、交谈、切磋。`,
  };
}
