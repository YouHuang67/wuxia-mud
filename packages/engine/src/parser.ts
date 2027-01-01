import type { ContentRegistry, Direction, WeaponType } from '@wuxia/content-schema';
import { evaluateCondition } from './conditions.js';
import { resolvePlayerItemDef } from './forge.js';
import { getVisibleNodeExits, getVisibleNodeNpcs } from './formatter.js';
import type { GameCommand } from './protocol-types.js';
import type { GameState } from './state-types.js';
import { isNpcKilled } from './state-utils.js';

let dirAliasesCache: Record<string, Direction> | null = null;
let simpleVerbsCache: Record<string, GameCommand> | null = null;

function getDirAliases(): Record<string, Direction> {
  if (!dirAliasesCache) {
    dirAliasesCache = Object.create(null) as Record<string, Direction>;
    for (const entry of 'north:n,北|south:s,南|east:e,东|west:w,西|northeast:ne,东北|northwest:nw,西北|southeast:se,东南|southwest:sw,西南|up:u,上|down:d,下|enter:in,进|out:出'.split(
      '|',
    )) {
      const [dir, al] = entry.split(':') as [Direction, string];
      dirAliasesCache[dir] = dir;
      for (const k of al.split(',')) dirAliasesCache[k] = dir;
    }
  }
  return dirAliasesCache;
}

const WEAPON_TYPE_ALIASES: Record<string, WeaponType> = {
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

function lookupWeaponTypeAlias(tok: string): WeaponType | undefined {
  return Object.hasOwn(WEAPON_TYPE_ALIASES, tok) ? WEAPON_TYPE_ALIASES[tok] : undefined;
}

function getSimpleVerbs(): Record<string, GameCommand> {
  if (!simpleVerbsCache) {
    simpleVerbsCache = Object.create(null) as Record<string, GameCommand>;
    for (const [keys, cmd] of [
      ['back,b,退,退回,回', { type: 'GO_BACK' }],
      ['tiaoxi,调息,huifu,恢复', { type: 'AUTO_RECOVER' }],
      ['dazuo,打坐', { type: 'MEDITATE_FP' }],
      ['ningqi,凝气', { type: 'MEDITATE_FP', mode: 'condense' }],
      ['auto,自动', { type: 'COMBAT_AUTO_TURN' }],
      ['liaoshang,疗伤', { type: 'HEAL_INJURY' }],
      ['attack,a,攻,普攻', { type: 'COMBAT_ATTACK' }],
      ['flee,run,逃,逃跑,收手', { type: 'COMBAT_FLEE' }],
      ['spare,饶命,不劈', { type: 'COMBAT_POST_CHOICE', decision: 'spare' }],
      ['kill,斩杀,劈', { type: 'COMBAT_POST_CHOICE', decision: 'kill' }],
    ] as const) {
      for (const k of keys.split(',')) simpleVerbsCache[k] = cmd;
    }
  }
  return simpleVerbsCache;
}

export interface ParsedCommandResult {
  ok: true;
  command: GameCommand;
}

export interface ParsedCommandError {
  ok: false;
  error: string;
}

export type ParseTextCommandResult = ParsedCommandResult | ParsedCommandError;

const ok = (command: GameCommand): ParseTextCommandResult => ({ ok: true, command });
const err = (error: string): ParseTextCommandResult => ({ ok: false, error });

function popTrailingCount(work: string[]): number | undefined {
  const lastTok = work[work.length - 1];
  return work.length >= 2 && lastTok !== undefined && /^\d+$/.test(lastTok)
    ? Math.max(1, Number(work.pop()))
    : undefined;
}

/**
 * Pure MUD short-command parser (for mobile command drawer & CLI playtest harness).
 */
export function parseTextCommand(
  rawInput: string,
  state: GameState,
  reg: ContentRegistry,
): ParseTextCommandResult {
  const trimmed = rawInput.trim();
  if (!trimmed) return err('请输入指令。');

  const parts = trimmed.split(/\s+/);
  const verb = (parts[0] ?? '').toLowerCase();
  const arg = parts.slice(1).join(' ').trim();
  const curNode = () => reg.getNode(state.currentNodeId);
  const roomNpcs = () => {
    const n = curNode();
    return n ? getVisibleNodeNpcs(state, n, reg) : [];
  };
  const findRoomNpc = (tok: string) => roomNpcs().find((n) => n.name === tok || n.id === tok);
  const findInvItem = (tok: string) =>
    state.inventory.find((entry) => {
      const def = resolvePlayerItemDef(state.player, reg, entry.itemId);
      return entry.itemId === tok || def?.name === tok;
    });
  const findSmith = () => roomNpcs().find((n) => !isNpcKilled(state, n.id) && n.forge_smith);

  const mappedDir = getDirAliases()[verb];
  if (mappedDir) {
    const node = curNode();
    const matchedExit = (node ? getVisibleNodeExits(state, node, reg) : []).find((e) => e.dir === mappedDir);
    return matchedExit
      ? ok({ type: 'MOVE', targetNodeId: matchedExit.target, dir: matchedExit.dir })
      : err('此方向并无可行去路。');
  }

  const simple = getSimpleVerbs()[verb];
  if (simple) return ok(simple);

  if (verb === 'l' || verb === 'look' || verb === '看' || verb === '环顾') {
    if (!arg) return ok({ type: 'LOOK' });
    const node = curNode();
    if (node) {
      const ins = node.inline_inspectables.find(
        (i) => (i.keyword === arg || i.action_id === arg) && evaluateCondition(state, i.visibility_condition, reg),
      );
      if (ins) return ok({ type: 'INSPECT_SCENE_OBJECT', actionId: ins.action_id });
      const npc = findRoomNpc(arg);
      if (npc) return ok({ type: 'INTERACT_NPC', npcId: npc.id });
    }
    return err(`此处未找到可查看的目标「${arg}」。`);
  }

  if (verb === 'map' || verb === 'm' || verb === '舆图' || verb === '地图') {
    return ok({ type: 'SHOW_MAP', scope: arg === 'world' || arg === '九州' || arg === '世界' ? 'world' : 'region' });
  }

  if (verb === 'yanxi' || verb === '研习' || verb === '速练') {
    if (!arg) return err('请指明要速练的武功名称，例如：速练 清风剑法。');
    const matched = reg.skills.find((sk) => sk.id === arg || sk.name === arg);
    return matched ? ok({ type: 'STUDY_POT_SKILL', skillId: matched.id }) : err(`未找到武功「${arg}」。`);
  }
  if (verb === 'autoequip' || verb === '自动配招' || (verb === '配招' && !arg)) {
    return ok({ type: 'AUTO_EQUIP_BEST' });
  }

  const isBuy = verb === 'buy' || verb === '买' || verb === '购买';
  const isSell = verb === 'sell' || verb === 'pawn' || verb === '卖' || verb === '当' || verb === '典当';
  if (isBuy || isSell) {
    const tokens = parts.slice(1);
    if (tokens.length === 0) {
      return err(
        isBuy
          ? '用法：买 <物品名> [数量] 或 买 <商人名> <物品名> [数量]。'
          : '用法：卖 <物品名> [数量] 或 卖 <掌柜名> <物品名> [数量]。',
      );
    }
    const modeKey = isBuy ? 'buy' : 'pawn';
    const traders = roomNpcs().filter(
      (n) => !isNpcKilled(state, n.id) && (n.shop?.mode === modeKey || n.shop?.mode === 'both'),
    );
    if (traders.length === 0) {
      return err(isBuy ? '此处并无商铺可购买物品。' : '此处并无当铺可典当物品。');
    }
    const work = [...tokens];
    const count = popTrailingCount(work) ?? 1;
    let npc = traders.find((m) => m.name === work[0] || m.id === work[0]);
    const itemToken = npc && work.length >= 2 ? work.slice(1).join(' ') : ((npc = undefined), work.join(' '));
    if (isBuy) {
      for (const merchant of npc ? [npc] : traders) {
        const stockEntry = merchant.shop?.stock?.find((s) => s.item_id === itemToken || reg.getItem(s.item_id)?.name === itemToken);
        if (stockEntry) return ok({ type: 'BUY_ITEM', npcId: merchant.id, itemId: stockEntry.item_id, count });
      }
      return err(`此处货架未找到「${itemToken}」。`);
    }
    const pawner = npc ?? traders[0];
    if (!pawner) return err('此处并无当铺可典当物品。');
    const invEntry = findInvItem(itemToken);
    return invEntry
      ? ok({ type: 'SELL_ITEM', npcId: pawner.id, itemId: invEntry.itemId, count })
      : err(`背包中未找到「${itemToken}」。`);
  }

  if (verb === 'xiqi' || verb === '吸气') {
    return ok(state.activeCombat ? { type: 'COMBAT_INHALE' } : { type: 'RECOVER_HP' });
  }
  if (verb === 'rest' || verb === '歇息' || verb === '休息') {
    return ok({ type: 'REST_AT_INN', duration: arg === 'overnight' || arg === '宿夜' ? 'overnight' : 'nap' });
  }

  if (verb === 'talk' || verb === '交谈' || verb === '对话') {
    if (!arg) return err('请指明交谈对象，例如：交谈 教头。');
    const npc = findRoomNpc(arg);
    return npc ? ok({ type: 'TALK_NPC', npcId: npc.id }) : err(`此处未见「${arg}」。`);
  }

  if (verb === 'spar' || verb === '切磋' || verb === 'duel' || verb === '决斗') {
    if (!arg) return err('请指明对手姓名。');
    const npc = findRoomNpc(arg);
    return npc
      ? ok({ type: 'START_COMBAT', npcId: npc.id, mode: verb === 'spar' || verb === '切磋' ? 'spar' : 'duel' })
      : err(`此处未见「${arg}」。`);
  }

  if (verb === 'drop' || verb === '舍弃' || verb === '丢弃') {
    if (!arg) return err('请指明要舍弃的物品名称。');
    const matched = findInvItem(arg);
    return matched ? ok({ type: 'DROP_ITEM', itemId: matched.itemId, count: 1 }) : err(`行囊中未找到「${arg}」。`);
  }

  if (verb === 'fly' || verb === '速行' || verb === '轻功速行' || verb === '飞渡' || verb === '轻功飞渡') {
    if (!arg) return err('用法：速行 <地点名>。');
    for (const entry of reg.flyAnchorsById.values()) {
      if (
        entry.anchor.anchor_id === arg ||
        entry.anchor.label === arg ||
        entry.nodeId === arg ||
        reg.getNode(entry.nodeId)?.name === arg
      ) {
        return ok({ type: 'FLY_TO_ANCHOR', anchorId: entry.anchor.anchor_id });
      }
    }
    return err(`未找到轻功速行地点「${arg}」。`);
  }

  if (verb === 'read' || verb === '研读' || verb === '读秘籍') {
    const work = parts.slice(1);
    if (work.length === 0) return err('用法：研读 <秘籍名或ID> [武功名] [次数]。');
    const maxSteps = popTrailingCount(work);
    const itemTok = work[0] ?? '';
    const invEntry = findInvItem(itemTok);
    if (!invEntry) return err(`行囊中未找到秘籍「${itemTok}」。`);
    const skillTok = work.slice(1).join(' ').trim();
    let skillId: string | undefined;
    if (skillTok) {
      const matchedSk = reg.skills.find((sk) => sk.id === skillTok || sk.name === skillTok);
      if (!matchedSk) return err(`未找到武功「${skillTok}」。`);
      skillId = matchedSk.id;
    }
    return ok({
      type: 'STUDY_MANUAL',
      itemId: invEntry.itemId,
      ...(skillId ? { skillId } : {}),
      ...(maxSteps !== undefined ? { maxSteps } : {}),
    });
  }

  if (verb === 'bounty' || verb === '悬赏') {
    const sub = (parts[1] ?? '').toLowerCase();
    if (sub === 'abandon' || sub === '放弃') return ok({ type: 'ABANDON_BOUNTY' });
    const issuer = roomNpcs().find((n) => !isNpcKilled(state, n.id) && n.bounty_board !== undefined);
    if (sub === 'claim' || sub === '领赏' || sub === '领') {
      return issuer ? ok({ type: 'CLAIM_BOUNTY', npcId: issuer.id }) : err('此处并无悬赏发榜人可领赏。');
    }
    if (!issuer) return err('此处并无悬赏发榜人（可用：悬赏 放弃）。');
    const canClaim = state.activeBounty?.issuerNpcId === issuer.id && state.activeBounty.status === 'completed';
    return ok({ type: canClaim ? 'CLAIM_BOUNTY' : 'ACCEPT_BOUNTY', npcId: issuer.id });
  }

  if (verb === 'forge' || verb === '铸剑' || verb === '锻造') {
    const weaponType = lookupWeaponTypeAlias((parts[1] ?? '').toLowerCase());
    const baseName = parts.slice(2).join('').trim();
    if (!weaponType || !baseName) return err('用法：铸剑 <剑|刀|棍|鞭> <2~4字汉字名>。');
    const smith = findSmith();
    return smith
      ? ok({ type: 'FORGE_CUSTOM_WEAPON', npcId: smith.id, weaponType, baseName })
      : err('此处并无铸剑名师可开炉锻兵。');
  }

  if (verb === 'reforge' || verb === '重铸') {
    const sub = (parts[1] ?? '').toLowerCase();
    if (sub === 'keep' || sub === '留旧' || sub === '保留旧兵') return ok({ type: 'RESOLVE_REFORGE', decision: 'keep_old' });
    if (sub === 'new' || sub === '换新' || sub === '换用新兵') return ok({ type: 'RESOLVE_REFORGE', decision: 'use_new' });
    const smith = findSmith();
    if (!smith) return err('此处并无铸剑名师可重铸神兵。');
    const weaponType = sub ? lookupWeaponTypeAlias(sub) : undefined;
    const baseName = parts.slice(weaponType ? 2 : 1).join('').trim();
    return ok({
      type: 'REFORGE_CUSTOM_WEAPON',
      npcId: smith.id,
      ...(weaponType ? { weaponType } : {}),
      ...(baseName ? { baseName } : {}),
    });
  }

  return err(
    `无法识别指令「${trimmed}」。可尝试：北/南/东/西、环顾、地图、速行、研读、悬赏、铸剑、重铸、恢复、打坐、交谈、切磋、买、卖、配招、自动。`,
  );
}
