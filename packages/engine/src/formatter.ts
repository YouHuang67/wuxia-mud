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
  DialogueTextVM,
  RoomQuickNpcItem,
  TextBlock,
  TextSpan,
} from './protocol-types.js';
import type { GameState } from './state-types.js';
import { createTextBlock, isNpcKilled } from './state-utils.js';

export const CROWD_FOLD_THRESHOLD = 4;

const FULLWIDTH_SPACE = '\u3000';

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
  if (matches.length === 0) return [{ kind: 'plain', text: desc }];
  matches.sort((a, b) => a[0] - b[0]);

  const spans: TextSpan[] = [];
  let cursor = 0;
  for (const [start, end, text, actionId, disabledReason] of matches) {
    if (start < cursor) continue;
    if (start > cursor) spans.push({ kind: 'plain', text: desc.slice(cursor, start) });
    spans.push({
      kind: 'inspect_link',
      text,
      command: { type: 'INSPECT_SCENE_OBJECT', actionId },
      ...(disabledReason ? { disabledReason } : {}),
    });
    cursor = end;
  }
  if (cursor < desc.length) spans.push({ kind: 'plain', text: desc.slice(cursor) });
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
  options: { brief: boolean; expand?: 'npcs' | 'exits' | 'all' },
): TextBlock {
  const visibleExits = getVisibleNodeExits(state, node, reg);
  const visibleNpcs = getVisibleNodeNpcs(state, node, reg);

  if (options.brief) {
    const spans: TextSpan[] = [
      { kind: 'emphasis', text: `【${node.name}】` },
      { kind: 'plain', text: `· 在场 ${visibleNpcs.length} 人 · 去向 ${visibleExits.length} 处` },
    ];
    if (node.brief_desc) {
      spans.push({ kind: 'plain', text: `\n${node.brief_desc}` });
    }
    return createTextBlock(state, 'room_header', spans);
  }

  const spans: TextSpan[] = [
    { kind: 'emphasis', text: `【${node.name}】` },
    { kind: 'plain', text: '\n' },
    ...parseInlineInspectableSpans(state, node, reg),
  ];

  const expandNpcs = options.expand === 'npcs' || options.expand === 'all';
  const expandExits = options.expand === 'exits' || options.expand === 'all';

  // Present NPCs with crowded-room >4 folding (PT-D1-02)
  if (visibleNpcs.length > 0) {
    const sorted = [...visibleNpcs].sort(
      (a, b) => npcPriorityScore(a, isNpcKilled(state, a.id)) - npcPriorityScore(b, isNpcKilled(state, b.id)),
    );
    const shown = expandNpcs ? sorted : sorted.slice(0, CROWD_FOLD_THRESHOLD);
    const hiddenCount = sorted.length - shown.length;

    spans.push({ kind: 'plain', text: '\n此处人物：' });
    for (let i = 0; i < shown.length; i += 1) {
      const npc = shown[i];
      if (!npc) continue;
      const killed = isNpcKilled(state, npc.id);
      if (i > 0) spans.push({ kind: 'plain', text: '　' });
      spans.push({
        kind: killed ? 'warning' : 'entity_link',
        text: killed ? `［${npc.name}·已倒地］` : `［${npc.name}］`,
        command: { type: 'INTERACT_NPC', npcId: npc.id },
      });
    }
    if (hiddenCount > 0) {
      spans.push({ kind: 'plain', text: '　' });
      spans.push({
        kind: 'emphasis',
        text: `［尚有 ${hiddenCount} 位在场人物 ▾］`,
        command: { type: 'LOOK', expand: 'npcs' },
      });
    }
  }

  // Visible exits with crowded-room >4 folding (PT-D1-02)
  if (visibleExits.length > 0) {
    const shownExits = expandExits ? visibleExits : visibleExits.slice(0, CROWD_FOLD_THRESHOLD);
    const hiddenExits = visibleExits.length - shownExits.length;

    spans.push({ kind: 'plain', text: '\n去向：' });
    for (let i = 0; i < shownExits.length; i += 1) {
      const ex = shownExits[i];
      if (!ex) continue;
      if (i > 0) spans.push({ kind: 'plain', text: '　' });
      const enabled = evaluateCondition(state, ex.enable_condition, reg);
      const disabledReason = enabled ? undefined : formatUnmetReason(state, ex.enable_condition, reg);
      const exitSpan: TextSpan = {
        kind: 'exit_link',
        text: `［${ex.label}］`,
        command: { type: 'MOVE', targetNodeId: ex.target, dir: ex.dir },
      };
      if (disabledReason) {
        exitSpan.disabledReason = disabledReason;
      }
      spans.push(exitSpan);
    }
    if (hiddenExits > 0) {
      spans.push({ kind: 'plain', text: '　' });
      spans.push({
        kind: 'emphasis',
        text: `［其余 ${hiddenExits} 处出口 ▾］`,
        command: { type: 'LOOK', expand: 'exits' },
      });
    }
  }

  return createTextBlock(state, 'room_header', spans);
}

function toFullwidthDigits(num: number): string {
  return String(Math.max(0, Math.floor(num))).replace(/\d/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) + 0xfee0),
  );
}

function padFullwidthRow(text: string, cols: number): string[] {
  const chars = Array.from(text).slice(0, cols);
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
  return createTextBlock(state, 'ascii_box', [{ kind: 'plain', text: g.plainText }], {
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
export function renderRegionAsciiMapGrid(
  state: GameState,
  region: RegionMapDef,
): RenderedAsciiGrid {
  const header = `【${region.region_name}地图】`;
  const layout = region.ascii_layout;
  if (!layout || layout.cells.length === 0) {
    return buildAsciiGridResult(header, '【当前所在】　［已探之地］', [padFullwidthRow('（本区域暂无简图绘制）', 14)]);
  }

  const maxCols = Math.min(14, Math.max(1, layout.max_cols));
  const visibleCells = layout.cells.filter(
    (c) =>
      c.always_visible === true ||
      c.node_id === state.currentNodeId ||
      state.visitedNodeIds.includes(c.node_id),
  );

  if (visibleCells.length === 0) {
    return buildAsciiGridResult(header, layout.legend, [padFullwidthRow('（尚未探明此地路径）', maxCols)]);
  }

  const cellById = new Map(visibleCells.map((c) => [c.node_id, c]));
  let maxRow = 0;
  for (const c of visibleCells) {
    if (c.row > maxRow) maxRow = c.row;
  }

  const grid: string[][] = Array.from({ length: maxRow + 1 }, () =>
    Array.from({ length: maxCols }, () => FULLWIDTH_SPACE),
  );

  for (const c of visibleCells) {
    const chars = Array.from(c.node_id === state.currentNodeId ? `【${c.label}】` : `［${c.label}］`);
    const rowArr = grid[c.row];
    if (!rowArr) continue;
    for (let i = 0; i < chars.length; i += 1) {
      const colIdx = c.col + i;
      if (colIdx >= 0 && colIdx < maxCols) rowArr[colIdx] = chars[i] ?? FULLWIDTH_SPACE;
    }
  }

  // Draw edges ONLY when BOTH endpoints are visible (zero dangling edges!)
  for (const edge of layout.edges) {
    const a = cellById.get(edge.from);
    const b = cellById.get(edge.to);
    if (!a || !b) continue;
    const aLen = Array.from(a.label).length + 2;
    const bLen = Array.from(b.label).length + 2;

    if (a.row === b.row) {
      const [lc, ll, rc] = a.col <= b.col ? [a, aLen, b] : [b, bLen, a];
      const rowArr = grid[a.row];
      if (!rowArr) continue;
      for (let col = lc.col + ll; col < rc.col; col += 1) {
        if (col >= 0 && col < maxCols && rowArr[col] === FULLWIDTH_SPACE) rowArr[col] = '－';
      }
    } else {
      const [tc, tl, bc, bl] = a.row < b.row ? [a, aLen, b, bLen] : [b, bLen, a, aLen];
      const ovS = Math.max(tc.col, bc.col);
      const ovE = Math.min(tc.col + tl - 1, bc.col + bl - 1);
      const vCol = ovS <= ovE ? Math.floor((ovS + ovE) / 2) : tc.col + Math.floor(tl / 2);
      for (let r = tc.row + 1; r < bc.row; r += 1) {
        const rowArr = grid[r];
        if (rowArr && vCol >= 0 && vCol < maxCols && rowArr[vCol] === FULLWIDTH_SPACE) rowArr[vCol] = '｜';
      }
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
      const shortName = Array.from(region.region_name)
        .slice(0, Math.max(1, 10 - Array.from(countPart).length))
        .join('');
      return padFullwidthRow(`${tag}${shortName}${FULLWIDTH_SPACE}${countPart}`, 14);
    });
    if (gridRows.length === 0) gridRows.push(padFullwidthRow('（尚未录得九州地图）', 14));
    return makeAsciiBoxBlock(
      state,
      buildAsciiGridResult('【九州江湖地图】', '【今】所在区域　［录］已录区域', gridRows),
    );
  }

  const region = reg.getRegionForNode(state.currentNodeId);
  return makeAsciiBoxBlock(
    state,
    region
      ? renderRegionAsciiMapGrid(state, region)
      : buildAsciiGridResult('【地图】', '【当前所在】　［已探之地］', [padFullwidthRow('（当前之地未编入地图）', 14)]),
  );
}

export function formatDialogueBlock(
  state: GameState,
  vm: DialogueTextVM,
): TextBlock {
  const header = vm.speakerTitle ? `【${vm.speakerTitle}·${vm.speakerName}】` : `【${vm.speakerName}】`;
  const spans: TextSpan[] = [
    { kind: 'emphasis', text: header },
    { kind: 'plain', text: '\n' },
    { kind: 'plain', text: vm.visibleLines.join('\n') },
  ];
  return createTextBlock(state, 'dialogue', spans, {
    replaceKey: `dlg_${vm.dialogueId}_${vm.nodeId}`,
  });
}

export function formatDialogueChoicesBlock(
  state: GameState,
  vm: DialogueTextVM,
): TextBlock {
  const replaceKey = `dlg_choices_${vm.dialogueId}_${vm.nodeId}`;
  if (vm.hasMoreLines) {
    return createTextBlock(
      state,
      'prompt_choices',
      [
        {
          kind: 'entity_link',
          text: '［继续］',
          command: { type: 'ADVANCE_DIALOGUE' },
        },
      ],
      { replaceKey },
    );
  }

  const spans: TextSpan[] = [];
  for (let i = 0; i < vm.choices.length; i += 1) {
    const ch = vm.choices[i];
    if (!ch) continue;
    if (i > 0) spans.push({ kind: 'plain', text: '\n' });
    const span: TextSpan = {
      kind: ch.confirmSpec ? 'warning' : 'entity_link',
      text: `［${ch.label}］`,
      command: ch.command,
    };
    if (ch.disabledReason) {
      span.disabledReason = ch.disabledReason;
    }
    if (ch.confirmSpec) {
      span.confirmSpec = ch.confirmSpec;
    }
    spans.push(span);
  }

  if (spans.length === 0) {
    spans.push({
      kind: 'entity_link',
      text: '［结束交谈］',
      command: { type: 'END_DIALOGUE' },
    });
  }

  return createTextBlock(state, 'prompt_choices', spans, { replaceKey });
}
