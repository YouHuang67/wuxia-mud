import type { ContentRegistry, Direction, WeaponType } from '@wuxia/content-schema';
import { evaluateCondition } from './conditions.js';
import { resolvePlayerItemDef } from './forge.js';
import { getVisibleNodeExits, getVisibleNodeNpcs } from './formatter.js';
import type { GameCommand } from './protocol-types.js';
import type { GameState } from './state-types.js';
import { isNpcKilled } from './state-utils.js';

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

  if (verb === 'tiaoxi' || verb === '调息' || verb === 'huifu' || verb === '恢复') {
    return { ok: true, command: { type: 'AUTO_RECOVER' } };
  }
  if (verb === 'dazuo' || verb === '打坐') {
    return { ok: true, command: { type: 'MEDITATE_FP' } };
  }
  if (verb === 'ningqi' || verb === '凝气') {
    return { ok: true, command: { type: 'MEDITATE_FP', mode: 'condense' } };
  }
  if (verb === 'yanxi' || verb === '研习' || verb === '速练') {
    if (!arg) return { ok: false, error: '请指明要速练的武功名称，例如：速练 清风剑法。' };
    const matched = reg.skills.find((sk) => sk.id === arg || sk.name === arg);
    if (!matched) return { ok: false, error: `未找到武功「${arg}」。` };
    return { ok: true, command: { type: 'STUDY_POT_SKILL', skillId: matched.id } };
  }
  if (verb === 'autoequip' || verb === '自动配招' || (verb === '配招' && !arg)) {
    return { ok: true, command: { type: 'AUTO_EQUIP_BEST' } };
  }
  if (verb === 'auto' || verb === '自动') {
    return { ok: true, command: { type: 'COMBAT_AUTO_TURN' } };
  }
  if (verb === 'buy' || verb === '买' || verb === '购买') {
    const tokens = parts.slice(1);
    if (tokens.length === 0) {
      return { ok: false, error: '用法：买 <物品名> [数量] 或 买 <商人名> <物品名> [数量]。' };
    }
    const node = reg.getNode(state.currentNodeId);
    const merchants = node
      ? getVisibleNodeNpcs(state, node, reg).filter(
          (n) =>
            !isNpcKilled(state, n.id) &&
            (n.shop?.mode === 'buy' || n.shop?.mode === 'both'),
        )
      : [];
    if (merchants.length === 0) {
      return { ok: false, error: '此处并无商铺可购买物品。' };
    }
    let count = 1;
    const work = [...tokens];
    const lastTok = work[work.length - 1];
    if (work.length >= 2 && lastTok !== undefined && /^\d+$/.test(lastTok)) {
      count = Math.max(1, Number(work.pop()));
    }
    let npc = merchants.find((m) => m.name === work[0] || m.id === work[0]);
    let itemToken: string;
    if (npc && work.length >= 2) {
      itemToken = work.slice(1).join(' ');
    } else {
      npc = undefined;
      itemToken = work.join(' ');
    }
    const candidates = npc ? [npc] : merchants;
    for (const merchant of candidates) {
      const stockEntry = merchant.shop?.stock?.find((s) => {
        const def = reg.getItem(s.item_id);
        return s.item_id === itemToken || def?.name === itemToken;
      });
      if (stockEntry) {
        return {
          ok: true,
          command: { type: 'BUY_ITEM', npcId: merchant.id, itemId: stockEntry.item_id, count },
        };
      }
    }
    return { ok: false, error: `此处货架未找到「${itemToken}」。` };
  }
  if (verb === 'sell' || verb === 'pawn' || verb === '卖' || verb === '当' || verb === '典当') {
    const tokens = parts.slice(1);
    if (tokens.length === 0) {
      return { ok: false, error: '用法：卖 <物品名> [数量] 或 卖 <掌柜名> <物品名> [数量]。' };
    }
    const node = reg.getNode(state.currentNodeId);
    const pawners = node
      ? getVisibleNodeNpcs(state, node, reg).filter(
          (n) =>
            !isNpcKilled(state, n.id) &&
            (n.shop?.mode === 'pawn' || n.shop?.mode === 'both'),
        )
      : [];
    if (pawners.length === 0) {
      return { ok: false, error: '此处并无当铺可典当物品。' };
    }
    let count = 1;
    const work = [...tokens];
    const lastTok = work[work.length - 1];
    if (work.length >= 2 && lastTok !== undefined && /^\d+$/.test(lastTok)) {
      count = Math.max(1, Number(work.pop()));
    }
    let npc = pawners.find((m) => m.name === work[0] || m.id === work[0]);
    let itemToken: string;
    if (npc && work.length >= 2) {
      itemToken = work.slice(1).join(' ');
    } else {
      npc = pawners[0];
      itemToken = work.join(' ');
    }
    if (!npc) {
      return { ok: false, error: '此处并无当铺可典当物品。' };
    }
    const invEntry = state.inventory.find((entry) => {
      const def = resolvePlayerItemDef(state.player, reg, entry.itemId);
      return entry.itemId === itemToken || def?.name === itemToken;
    });
    if (!invEntry) {
      return { ok: false, error: `背包中未找到「${itemToken}」。` };
    }
    return {
      ok: true,
      command: { type: 'SELL_ITEM', npcId: npc.id, itemId: invEntry.itemId, count },
    };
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
      const def = resolvePlayerItemDef(state.player, reg, entry.itemId);
      return entry.itemId === arg || def?.name === arg;
    });
    if (!matched) return { ok: false, error: `行囊中未找到「${arg}」。` };
    return { ok: true, command: { type: 'DROP_ITEM', itemId: matched.itemId, count: 1 } };
  }

  if (verb === 'fly' || verb === '速行' || verb === '轻功速行' || verb === '飞渡' || verb === '轻功飞渡') {
    if (!arg) return { ok: false, error: '用法：速行 <地点名>。' };
    for (const entry of reg.flyAnchorsById.values()) {
      const targetNode = reg.getNode(entry.nodeId);
      if (
        entry.anchor.anchor_id === arg ||
        entry.anchor.label === arg ||
        entry.nodeId === arg ||
        targetNode?.name === arg
      ) {
        return { ok: true, command: { type: 'FLY_TO_ANCHOR', anchorId: entry.anchor.anchor_id } };
      }
    }
    return { ok: false, error: `未找到轻功速行地点「${arg}」。` };
  }

  if (verb === 'read' || verb === '研读' || verb === '读秘籍') {
    const tokens = parts.slice(1);
    if (tokens.length === 0) {
      return { ok: false, error: '用法：研读 <秘籍名或ID> [武功名] [次数]。' };
    }
    const work = [...tokens];
    let maxSteps: number | undefined;
    const lastTok = work[work.length - 1];
    if (work.length >= 2 && lastTok !== undefined && /^\d+$/.test(lastTok)) {
      maxSteps = Math.max(1, Number(work.pop()));
    }
    const itemTok = work[0] ?? '';
    const invEntry = state.inventory.find((entry) => {
      const def = resolvePlayerItemDef(state.player, reg, entry.itemId);
      return entry.itemId === itemTok || def?.name === itemTok;
    });
    if (!invEntry) {
      return { ok: false, error: `行囊中未找到秘籍「${itemTok}」。` };
    }
    const skillTok = work.slice(1).join(' ').trim();
    let skillId: string | undefined;
    if (skillTok) {
      const matchedSk = reg.skills.find((sk) => sk.id === skillTok || sk.name === skillTok);
      if (!matchedSk) {
        return { ok: false, error: `未找到武功「${skillTok}」。` };
      }
      skillId = matchedSk.id;
    }
    return {
      ok: true,
      command: {
        type: 'STUDY_MANUAL',
        itemId: invEntry.itemId,
        ...(skillId ? { skillId } : {}),
        ...(maxSteps !== undefined ? { maxSteps } : {}),
      },
    };
  }

  if (verb === 'bounty' || verb === '悬赏') {
    const sub = (parts[1] ?? '').toLowerCase();
    if (sub === 'abandon' || sub === '放弃') {
      return { ok: true, command: { type: 'ABANDON_BOUNTY' } };
    }
    const node = reg.getNode(state.currentNodeId);
    const issuers = node
      ? getVisibleNodeNpcs(state, node, reg).filter(
          (n) => !isNpcKilled(state, n.id) && n.bounty_board !== undefined,
        )
      : [];
    const issuer = issuers[0];
    if (sub === 'claim' || sub === '领赏' || sub === '领') {
      if (!issuer) return { ok: false, error: '此处并无悬赏发榜人可领赏。' };
      return { ok: true, command: { type: 'CLAIM_BOUNTY', npcId: issuer.id } };
    }
    if (!issuer) return { ok: false, error: '此处并无悬赏发榜人（可用：悬赏 放弃）。' };
    if (
      state.activeBounty &&
      state.activeBounty.issuerNpcId === issuer.id &&
      state.activeBounty.status === 'completed'
    ) {
      return { ok: true, command: { type: 'CLAIM_BOUNTY', npcId: issuer.id } };
    }
    return { ok: true, command: { type: 'ACCEPT_BOUNTY', npcId: issuer.id } };
  }

  if (verb === 'forge' || verb === '铸剑' || verb === '锻造') {
    const typeAliases: Record<string, WeaponType> = {
      sword: 'sword',
      剑: 'sword',
      blade: 'blade',
      刀: 'blade',
      staff: 'staff',
      棍: 'staff',
      杖: 'staff',
      whip: 'whip',
      鞭: 'whip',
    };
    const rawType = (parts[1] ?? '').toLowerCase();
    const weaponType = typeAliases[rawType];
    const baseName = parts.slice(2).join('').trim();
    if (!weaponType || !baseName) {
      return { ok: false, error: '用法：铸剑 <剑|刀|棍|鞭> <2~4字汉字名>。' };
    }
    const node = reg.getNode(state.currentNodeId);
    const smith = node
      ? getVisibleNodeNpcs(state, node, reg).find((n) => !isNpcKilled(state, n.id) && n.forge_smith)
      : undefined;
    if (!smith) {
      return { ok: false, error: '此处并无铸剑名师可开炉锻兵。' };
    }
    return {
      ok: true,
      command: { type: 'FORGE_CUSTOM_WEAPON', npcId: smith.id, weaponType, baseName },
    };
  }

  if (verb === 'reforge' || verb === '重铸') {
    const sub = (parts[1] ?? '').toLowerCase();
    if (sub === 'keep' || sub === '留旧' || sub === '保留旧兵') {
      return { ok: true, command: { type: 'RESOLVE_REFORGE', decision: 'keep_old' } };
    }
    if (sub === 'new' || sub === '换新' || sub === '换用新兵') {
      return { ok: true, command: { type: 'RESOLVE_REFORGE', decision: 'use_new' } };
    }
    const node = reg.getNode(state.currentNodeId);
    const smith = node
      ? getVisibleNodeNpcs(state, node, reg).find((n) => !isNpcKilled(state, n.id) && n.forge_smith)
      : undefined;
    if (!smith) {
      return { ok: false, error: '此处并无铸剑名师可重铸神兵。' };
    }
    const typeAliases: Record<string, WeaponType> = {
      sword: 'sword',
      剑: 'sword',
      blade: 'blade',
      刀: 'blade',
      staff: 'staff',
      棍: 'staff',
      杖: 'staff',
      whip: 'whip',
      鞭: 'whip',
    };
    const weaponType = sub ? typeAliases[sub] : undefined;
    const baseName = weaponType ? parts.slice(2).join('').trim() : parts.slice(1).join('').trim();
    return {
      ok: true,
      command: {
        type: 'REFORGE_CUSTOM_WEAPON',
        npcId: smith.id,
        ...(weaponType ? { weaponType } : {}),
        ...(baseName ? { baseName } : {}),
      },
    };
  }

  return {
    ok: false,
    error: `无法识别指令「${trimmed}」。可尝试：北/南/东/西、环顾、地图、速行、研读、悬赏、铸剑、重铸、恢复、打坐、交谈、切磋、买、卖、配招、自动。`,
  };
}
