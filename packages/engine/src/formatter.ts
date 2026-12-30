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
const FULLWIDTH_L_CURRENT = '【';
const FULLWIDTH_R_CURRENT = '】';
const FULLWIDTH_L_VISITED = '［';
const FULLWIDTH_R_VISITED = '］';
const FULLWIDTH_H_EDGE = '－';
const FULLWIDTH_V_EDGE = '｜';

export function parseInlineInspectableSpans(
  state: GameState,
  node: NodeDef,
  reg: ContentRegistry,
): TextSpan[] {
  const desc = node.desc;
  const candidates = node.inline_inspectables.filter((ins) =>
    evaluateCondition(state, ins.visibility_condition, reg),
  );

  if (candidates.length === 0) {
    return [{ kind: 'plain', text: desc }];
  }

  interface MatchSlice {
    start: number;
    end: number;
    keyword: string;
    actionId: string;
    disabledReason?: string;
  }

  const matches: MatchSlice[] = [];
  for (const ins of candidates) {
    const idx = desc.indexOf(ins.keyword);
    if (idx < 0) continue;
    const enabled = evaluateCondition(state, ins.enable_condition, reg);
    const disabledReason = enabled ? undefined : formatUnmetReason(state, ins.enable_condition, reg);
    matches.push({
      start: idx,
      end: idx + ins.keyword.length,
      keyword: ins.keyword,
      actionId: ins.action_id,
      disabledReason,
    });
  }

  matches.sort((a, b) => a.start - b.start);

  const spans: TextSpan[] = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start < cursor) continue; // skip overlapping defensively
    if (m.start > cursor) {
      spans.push({ kind: 'plain', text: desc.slice(cursor, m.start) });
    }
    const span: TextSpan = {
      kind: 'inspect_link',
      text: m.keyword,
      command: { type: 'INSPECT_SCENE_OBJECT', actionId: m.actionId },
    };
    if (m.disabledReason) {
      span.disabledReason = m.disabledReason;
    }
    spans.push(span);
    cursor = m.end;
  }

  if (cursor < desc.length) {
    spans.push({ kind: 'plain', text: desc.slice(cursor) });
  }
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
        text: `［其余 ${hiddenExits} 处门户 ▾］`,
        command: { type: 'LOOK', expand: 'exits' },
      });
    }
  }

  return createTextBlock(state, 'room_header', spans);
}

const FULLWIDTH_DIGITS = ['０', '１', '２', '３', '４', '５', '６', '７', '８', '９'] as const;

function toFullwidthDigits(num: number): string {
  return String(Math.max(0, Math.floor(num)))
    .split('')
    .map((ch) => FULLWIDTH_DIGITS[Number(ch)] ?? '０')
    .join('');
}

function padFullwidthRow(text: string, cols: number): string[] {
  const chars = Array.from(text).slice(0, cols);
  while (chars.length < cols) {
    chars.push(FULLWIDTH_SPACE);
  }
  return chars;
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
  const header = `【${region.region_name}舆图】`;
  const layout = region.ascii_layout;
  if (!layout || layout.cells.length === 0) {
    const fallbackRow = padFullwidthRow('（本区域暂无简图绘制）', 14);
    const legend = '【当前所在】　［已探之地］';
    return {
      header,
      legend,
      gridRows: [fallbackRow],
      plainText: [header, fallbackRow.join('').replace(/\u3000+$/, ''), legend].join('\n'),
    };
  }

  const maxCols = Math.min(14, Math.max(1, layout.max_cols));
  const visibleCells = layout.cells.filter(
    (c) =>
      c.always_visible === true ||
      c.node_id === state.currentNodeId ||
      state.visitedNodeIds.includes(c.node_id),
  );

  if (visibleCells.length === 0) {
    const emptyRow = padFullwidthRow('（尚未探明此地路径）', maxCols);
    return {
      header,
      legend: layout.legend,
      gridRows: [emptyRow],
      plainText: [header, emptyRow.join('').replace(/\u3000+$/, ''), layout.legend].join('\n'),
    };
  }

  const cellById = new Map(visibleCells.map((c) => [c.node_id, c]));
  let maxRow = 0;
  for (const c of visibleCells) {
    if (c.row > maxRow) maxRow = c.row;
  }

  const grid: string[][] = Array.from({ length: maxRow + 1 }, () =>
    Array.from({ length: maxCols }, () => FULLWIDTH_SPACE),
  );

  // Place visible node labels first so edges never overwrite node text
  for (const c of visibleCells) {
    const isCurrent = c.node_id === state.currentNodeId;
    const text = isCurrent
      ? `${FULLWIDTH_L_CURRENT}${c.label}${FULLWIDTH_R_CURRENT}`
      : `${FULLWIDTH_L_VISITED}${c.label}${FULLWIDTH_R_VISITED}`;
    const chars = Array.from(text);
    const rowArr = grid[c.row];
    if (!rowArr) continue;
    for (let i = 0; i < chars.length; i += 1) {
      const colIdx = c.col + i;
      if (colIdx >= 0 && colIdx < maxCols) {
        rowArr[colIdx] = chars[i] ?? FULLWIDTH_SPACE;
      }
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
      const left = a.col <= b.col ? { cell: a, len: aLen } : { cell: b, len: bLen };
      const right = a.col <= b.col ? { cell: b, len: bLen } : { cell: a, len: aLen };
      const rowArr = grid[a.row];
      if (!rowArr) continue;
      for (let col = left.cell.col + left.len; col < right.cell.col; col += 1) {
        if (col >= 0 && col < maxCols && rowArr[col] === FULLWIDTH_SPACE) {
          rowArr[col] = FULLWIDTH_H_EDGE;
        }
      }
    } else {
      const top = a.row < b.row ? { cell: a, len: aLen } : { cell: b, len: bLen };
      const bottom = a.row < b.row ? { cell: b, len: bLen } : { cell: a, len: aLen };
      const overlapStart = Math.max(top.cell.col, bottom.cell.col);
      const overlapEnd = Math.min(top.cell.col + top.len - 1, bottom.cell.col + bottom.len - 1);
      const vCol =
        overlapStart <= overlapEnd
          ? Math.floor((overlapStart + overlapEnd) / 2)
          : top.cell.col + Math.floor(top.len / 2);

      for (let r = top.cell.row + 1; r < bottom.cell.row; r += 1) {
        const rowArr = grid[r];
        if (rowArr && vCol >= 0 && vCol < maxCols && rowArr[vCol] === FULLWIDTH_SPACE) {
          rowArr[vCol] = FULLWIDTH_V_EDGE;
        }
      }
    }
  }

  const bodyLines = grid.map((row) => row.join('').replace(/\u3000+$/, ''));
  return {
    header,
    legend: layout.legend,
    gridRows: grid,
    plainText: [header, ...bodyLines, layout.legend].join('\n'),
  };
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
    const header = '【九州江湖舆图】';
    const legend = '【今】所在区域　［录］已录区域';
    const gridRows: string[][] = [];
    const bodyLines: string[] = [];

    for (const region of reg.regions) {
      const visitedInRegion = region.nodes.filter((n) => state.visitedNodeIds.includes(n.id)).length;
      const isHere = currentRegion?.region_id === region.region_id;
      const tag = isHere ? '【今】' : '［录］';
      const countPart = `${toFullwidthDigits(visitedInRegion)}／${toFullwidthDigits(region.nodes.length)}`;
      const maxNameCols = Math.max(1, 14 - 3 - 1 - Array.from(countPart).length);
      const shortName = Array.from(region.region_name).slice(0, maxNameCols).join('');
      const rowText = `${tag}${shortName}${FULLWIDTH_SPACE}${countPart}`;
      const padded = padFullwidthRow(rowText, 14);
      gridRows.push(padded);
      bodyLines.push(padded.join('').replace(/\u3000+$/, ''));
    }

    if (gridRows.length === 0) {
      const empty = padFullwidthRow('（尚未录得九州舆图）', 14);
      gridRows.push(empty);
      bodyLines.push(empty.join('').replace(/\u3000+$/, ''));
    }

    const fullText = [header, ...bodyLines, legend].join('\n');
    return createTextBlock(state, 'ascii_box', [{ kind: 'plain', text: fullText }], {
      gridRows,
      asciiHeader: header,
      asciiLegend: legend,
    });
  }

  const region = reg.getRegionForNode(state.currentNodeId);
  if (!region) {
    const header = '【舆图】';
    const legend = '【当前所在】　［已探之地］';
    const row = padFullwidthRow('（当前之地未编入舆图）', 14);
    return createTextBlock(
      state,
      'ascii_box',
      [{ kind: 'plain', text: `${header}\n${row.join('').replace(/\u3000+$/, '')}\n${legend}` }],
      { gridRows: [row], asciiHeader: header, asciiLegend: legend },
    );
  }

  const rendered = renderRegionAsciiMapGrid(state, region);
  return createTextBlock(state, 'ascii_box', [{ kind: 'plain', text: rendered.plainText }], {
    gridRows: rendered.gridRows,
    asciiHeader: rendered.header,
    asciiLegend: rendered.legend,
  });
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
