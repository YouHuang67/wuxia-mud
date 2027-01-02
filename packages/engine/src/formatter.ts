import type {
  ContentRegistry,
  NodeDef,
  NodeExitDef,
  NpcDef,
  RegionMapDef,
} from '@wuxia/content-schema';
import { buildBountyTargetNpc } from './bounty.js';
import { evaluateCondition, formatUnmetReason } from './conditions.js';
import type {
  CombatQuoteMeta,
  DialogueTextVM,
  RoomQuickNpcItem,
  TextBlock,
  TextSpan,
} from './protocol-types.js';
import type { GameState } from './state-types.js';
import { createTextBlock, isNpcKilled, wcExt } from './state-utils.js';

export const CROWD_FOLD_THRESHOLD = 4;

const FULLWIDTH_SPACE = '\u3000';

const pl = (text: string): TextSpan => ({ kind: 'plain', text });

export function parseInlineInspectableSpans(
  state: GameState,
  node: NodeDef,
  reg: ContentRegistry,
): TextSpan[] {
  const desc = node.desc;
  const matches: Array<[number, number, string, string, string | undefined]> = [];
  for (const ins of node.inline_inspectables) {
    if (!evaluateCondition(state, ins.visibility_condition, reg)) continue;
    const idx = desc.indexOf(ins.keyword);
    if (idx < 0) continue;
    const disabledReason = evaluateCondition(state, ins.enable_condition, reg)
      ? undefined
      : formatUnmetReason(state, ins.enable_condition, reg);
    matches.push([idx, idx + ins.keyword.length, ins.keyword, ins.action_id, disabledReason]);
  }
  if (!matches.length) return [pl(desc)];
  matches.sort((a, b) => a[0] - b[0]);

  const spans: TextSpan[] = [];
  let cursor = 0;
  for (const [start, end, text, actionId, disabledReason] of matches) {
    if (start < cursor) continue;
    if (start > cursor) spans.push(pl(desc.slice(cursor, start)));
    spans.push({
      kind: 'inspect_link',
      text,
      command: { type: 'INSPECT_SCENE_OBJECT', actionId },
      ...(disabledReason ? { disabledReason } : {}),
    });
    cursor = end;
  }
  if (cursor < desc.length) spans.push(pl(desc.slice(cursor)));
  return spans;
}

export function getVisibleNodeExits(
  state: GameState,
  node: NodeDef,
  reg: ContentRegistry,
): NodeExitDef[] {
  return node.exits.filter((exit) => evaluateCondition(state, exit.visibility_condition, reg));
}

export function getVisibleNodeNpcs(
  state: GameState,
  node: NodeDef,
  reg: ContentRegistry,
): NpcDef[] {
  const result: NpcDef[] = [];
  for (const npcId of node.npcs) {
    const npc = reg.getNpc(npcId);
    if (!npc) continue;
    if (!evaluateCondition(state, npc.spawn_condition, reg)) continue;
    result.push(npc);
  }
  if (
    state.activeBounty &&
    state.activeBounty.status === 'active' &&
    state.activeBounty.targetNodeId === node.id
  ) {
    result.push(buildBountyTargetNpc(state.activeBounty, reg));
  }
  return result;
}

export function classifyNpcRoleGroup(npc: NpcDef): RoomQuickNpcItem['roleGroup'] {
  if (npc.role_tag === 'teacher' || npc.teachable_skills.length > 0) return 'teacher';
  if (npc.role_tag === 'merchant') return 'merchant';
  if (npc.role_tag === 'hostile' || npc.alignment === 'evil') return 'hostile';
  return 'resident';
}

function npcPriorityScore(npc: NpcDef, killed: boolean): number {
  if (killed) return 99;
  if (npc.role_tag === 'quest') return 1;
  if (npc.role_tag === 'teacher' || npc.teachable_skills.length > 0) return 2;
  if (npc.role_tag === 'merchant') return 3;
  if (npc.role_tag === 'hostile') return 4;
  return 5;
}

export function formatRoomHeaderBlock(
  state: GameState,
  node: NodeDef,
  reg: ContentRegistry,
  options: { brief: boolean; expand?: 'npcs' | 'exits' | 'all'; quote?: CombatQuoteMeta },
): TextBlock {
  const visibleExits = getVisibleNodeExits(state, node, reg);
  const visibleNpcs = getVisibleNodeNpcs(state, node, reg);
  const qOpt = options.quote ? { quote: options.quote } : undefined;

  if (options.brief) {
    const spans: TextSpan[] = [
      { kind: 'emphasis', text: `【${node.name}】` },
      pl(`· 在场 ${visibleNpcs.length} 人 · 去向 ${visibleExits.length} 处`),
      ...(node.brief_desc ? [pl(`\n${node.brief_desc}`)] : []),
    ];
    return createTextBlock(state, 'room_header', spans, qOpt);
  }

  const spans: TextSpan[] = [
    { kind: 'emphasis', text: `【${node.name}】` },
    pl('\n'),
    ...parseInlineInspectableSpans(state, node, reg),
  ];

  const appendFolded = <T>(
    label: string,
    list: readonly T[],
    expanded: boolean,
    moreText: (hidden: number) => string,
    expandKey: 'npcs' | 'exits',
    toSpan: (item: T) => TextSpan,
  ): void => {
    if (!list.length) return;
    const shown = expanded ? list : list.slice(0, CROWD_FOLD_THRESHOLD);
    const hidden = list.length - shown.length;
    spans.push(pl(label));
    shown.forEach((item, i) => {
      if (i > 0) spans.push(pl('　'));
      spans.push(toSpan(item));
    });
    if (hidden > 0) {
      spans.push(pl('　'), { kind: 'emphasis', text: moreText(hidden), command: { type: 'LOOK', expand: expandKey } });
    }
  };

  // Present NPCs & visible exits with crowded-room >4 folding (PT-D1-02)
  appendFolded(
    '\n此处人物：',
    [...visibleNpcs].sort(
      (a, b) => npcPriorityScore(a, isNpcKilled(state, a.id)) - npcPriorityScore(b, isNpcKilled(state, b.id)),
    ),
    options.expand === 'npcs' || options.expand === 'all',
    (n) => `［尚有 ${n} 位在场人物 ▾］`,
    'npcs',
    (npc) => {
      const killed = isNpcKilled(state, npc.id);
      return {
        kind: killed ? 'warning' : 'entity_link',
        text: killed ? `［${npc.name}·已倒地］` : `［${npc.name}］`,
        command: { type: 'INTERACT_NPC', npcId: npc.id },
      };
    },
  );
  appendFolded(
    '\n去向：',
    visibleExits,
    options.expand === 'exits' || options.expand === 'all',
    (n) => `［其余 ${n} 处出口 ▾］`,
    'exits',
    (ex) => {
      const disabledReason = evaluateCondition(state, ex.enable_condition, reg)
        ? undefined
        : formatUnmetReason(state, ex.enable_condition, reg);
      return {
        kind: 'exit_link',
        text: `［${ex.label}］`,
        command: { type: 'MOVE', targetNodeId: ex.target, dir: ex.dir },
        ...(disabledReason ? { disabledReason } : {}),
      };
    },
  );

  return createTextBlock(state, 'room_header', spans, qOpt);
}

function toFullwidthDigits(num: number): string {
  return String(Math.max(0, Math.floor(num))).replace(/\d/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) + 0xfee0),
  );
}

function padFullwidthRow(text: string, cols: number): string[] {
  const chars = [...text].slice(0, cols);
  while (chars.length < cols) chars.push(FULLWIDTH_SPACE);
  return chars;
}

const trimRow = (row: string[]): string => row.join('').replace(/\u3000+$/, '');

function buildAsciiGridResult(header: string, legend: string, gridRows: string[][]): RenderedAsciiGrid {
  return {
    header,
    legend,
    gridRows,
    plainText: [header, ...gridRows.map(trimRow), legend].join('\n'),
  };
}

function makeAsciiBoxBlock(state: GameState, g: RenderedAsciiGrid): TextBlock {
  return createTextBlock(state, 'ascii_box', [pl(g.plainText)], {
    gridRows: g.gridRows,
    asciiHeader: g.header,
    asciiLegend: g.legend,
  });
}

export interface RenderedAsciiGrid {
  header: string;
  legend: string;
  gridRows: string[][];
  plainText: string;
}

/**
 * Dynamically renders pure fullwidth ASCII map (<= 14 fullwidth columns) with strict fog-of-war:
 * - Zero ambiguous East-Asian width symbols
 * - Current node rendered as 【地名】, discovered nodes as ［地名］ (exact same width -> zero shift)
 * - Undiscovered nodes and any edge touching an undiscovered node are completely omitted
 * - Produces equal-length `gridRows: string[][]` for Web CSS Grid `repeat(N, 1em)`
 */
export function renderRegionAsciiMapGrid(state: GameState, region: RegionMapDef, reg?: ContentRegistry): RenderedAsciiGrid {
  const header = `【${region.region_name}地图】`, layout = region.ascii_layout;
  if (!layout?.cells.length) return buildAsciiGridResult(header, '【当前所在】　［已探之地］', [padFullwidthRow(wcExt(reg, 449, '暂无简图'), 14)]);
  const maxCols = Math.min(14, Math.max(1, layout.max_cols));
  const vis = layout.cells.filter((c) => c.always_visible === true || c.node_id === state.currentNodeId || state.visitedNodeIds.includes(c.node_id));
  if (!vis.length) return buildAsciiGridResult(header, layout.legend, [padFullwidthRow(wcExt(reg, 450, '未探路径'), maxCols)]);
  const byId = new Map(vis.map((c) => [c.node_id, c]));
  const grid: string[][] = Array.from({ length: Math.max(...vis.map((c) => c.row)) + 1 }, () => Array<string>(maxCols).fill(FULLWIDTH_SPACE));
  for (const c of vis) {
    const row = grid[c.row];
    if (row) [...(c.node_id === state.currentNodeId ? `【${c.label}】` : `［${c.label}］`)].forEach((ch, i) => { if (c.col + i >= 0 && c.col + i < maxCols) row[c.col + i] = ch; });
  }
  for (const edge of layout.edges) {
    const a = byId.get(edge.from), b = byId.get(edge.to);
    if (!a || !b) continue;
    const al = [...a.label].length + 2, bl = [...b.label].length + 2;
    if (a.row === b.row) {
      const [lc, ll, rc] = a.col <= b.col ? [a, al, b] : [b, bl, a], row = grid[a.row];
      if (row) for (let col = lc.col + ll; col < rc.col; col += 1) if (col >= 0 && col < maxCols && row[col] === FULLWIDTH_SPACE) row[col] = '－';
    } else {
      const [tc, tl, bc, bln] = a.row < b.row ? [a, al, b, bl] : [b, bl, a, al];
      const os = Math.max(tc.col, bc.col), oe = Math.min(tc.col + tl - 1, bc.col + bln - 1);
      const vc = os <= oe ? Math.floor((os + oe) / 2) : tc.col + Math.floor(tl / 2);
      for (let r = tc.row + 1; r < bc.row; r += 1) if (grid[r] && vc >= 0 && vc < maxCols && grid[r]![vc] === FULLWIDTH_SPACE) grid[r]![vc] = '｜';
    }
  }
  return buildAsciiGridResult(header, layout.legend, grid);
}

export function renderRegionAsciiMap(
  state: GameState,
  region: RegionMapDef,
): string {
  return renderRegionAsciiMapGrid(state, region).plainText;
}

export function formatAsciiMapBlock(
  state: GameState,
  reg: ContentRegistry,
  scope: 'region' | 'world',
): TextBlock {
  if (scope === 'world') {
    const currentRegion = reg.getRegionForNode(state.currentNodeId);
    const gridRows: string[][] = reg.regions.map((region) => {
      const visitedInRegion = region.nodes.filter((n) => state.visitedNodeIds.includes(n.id)).length;
      const tag = currentRegion?.region_id === region.region_id ? '【今】' : '［录］';
      const countPart = `${toFullwidthDigits(visitedInRegion)}／${toFullwidthDigits(region.nodes.length)}`;
      const shortName = [...region.region_name].slice(0, Math.max(1, 10 - [...countPart].length)).join('');
      return padFullwidthRow(`${tag}${shortName}${FULLWIDTH_SPACE}${countPart}`, 14);
    });
    if (gridRows.length === 0) gridRows.push(padFullwidthRow(wcExt(reg, 339, '暂无地图'), 14));
    return makeAsciiBoxBlock(
      state,
      buildAsciiGridResult('【九州江湖地图】', wcExt(reg, 340, '【今】所在［录］已录'), gridRows),
    );
  }

  const region = reg.getRegionForNode(state.currentNodeId);
  return makeAsciiBoxBlock(
    state,
    region
      ? renderRegionAsciiMapGrid(state, region, reg)
      : buildAsciiGridResult('【地图】', '【当前所在】　［已探之地］', [padFullwidthRow(wcExt(reg, 341, '未入地图'), 14)]),
  );
}

export function formatDialogueBlock(
  state: GameState,
  vm: DialogueTextVM,
  quote?: CombatQuoteMeta,
): TextBlock {
  let lines = vm.visibleLines;
  if (quote?.replaceOpeningLine === 'first') {
    lines = lines.slice(1);
  } else if (quote?.replaceOpeningLine === 'mysterious_stale') {
    lines = lines.filter((l) => !/初露锋芒|根基尚浅/.test(l));
  }
  const spans: TextSpan[] = [
    { kind: 'emphasis', text: `【${vm.speakerTitle ? `${vm.speakerTitle}·` : ''}${vm.speakerName}】` },
    ...(lines.length > 0 ? [pl(`\n${lines.join('\n')}`)] : []),
  ];
  return createTextBlock(state, 'dialogue', spans, {
    replaceKey: `dlg_${vm.dialogueId}_${vm.nodeId}`,
    ...(quote ? { quote } : {}),
  });
}

export function formatDialogueChoicesBlock(state: GameState, vm: DialogueTextVM): TextBlock {
  const replaceKey = `dlg_choices_${vm.dialogueId}_${vm.nodeId}`;
  if (vm.hasMoreLines) {
    return createTextBlock(state, 'prompt_choices', [{ kind: 'entity_link', text: '［继续］', command: { type: 'ADVANCE_DIALOGUE' } }], { replaceKey });
  }
  const spans: TextSpan[] = [];
  vm.choices.forEach((ch, i) => {
    if (i > 0) spans.push(pl('\n'));
    spans.push({
      kind: ch.confirmSpec ? 'warning' : 'entity_link',
      text: `［${ch.label}］`,
      command: ch.command,
      ...(ch.disabledReason ? { disabledReason: ch.disabledReason } : {}),
      ...(ch.confirmSpec ? { confirmSpec: ch.confirmSpec } : {}),
    });
  });
  return createTextBlock(
    state,
    'prompt_choices',
    spans.length ? spans : [{ kind: 'entity_link', text: '［结束交谈］', command: { type: 'END_DIALOGUE' } }],
    { replaceKey },
  );
}
