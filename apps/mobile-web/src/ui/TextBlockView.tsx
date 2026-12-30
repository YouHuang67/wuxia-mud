import type { GameCommand, GameState, TextBlock, TextSpan } from '@wuxia/engine';
import type React from 'react';
import { renderAsciiGrid } from './AsciiGridBox.js';
import { renderTextSpan } from './TextSpanButton.js';
import { stripOuterBrackets, TwoStepConfirmPrompt } from './TwoStepConfirmPrompt.js';

function isPromptStillInteractive(block: TextBlock, isLatest: boolean, st: GameState | null): boolean {
  if (!isLatest || !st) return false;
  const types = block.spans.map((s) => s.command?.type).filter(Boolean);
  if (types.length === 0) return false;
  if (types.includes('COMBAT_POST_CHOICE')) return st.activeCombat?.phase === 'post_combat_choice';
  if (types.some((t) => t === 'CHOOSE_DIALOGUE' || t === 'ADVANCE_DIALOGUE' || t === 'END_DIALOGUE')) {
    return st.activeDialogue !== null;
  }
  return true;
}

function declutterRoomHeaderSpans(
  rawSpans: readonly TextSpan[],
  appendRevisitLookLink: boolean,
): { roomTitle: string | null; bodySpans: TextSpan[] } {
  let cutoff = rawSpans.length;
  let isBrief = false;
  for (let i = 0; i < rawSpans.length; i += 1) {
    const sp = rawSpans[i];
    if (sp?.kind !== 'plain') continue;
    if (sp.text.startsWith('· 在场 ') || sp.text.startsWith('· 见：')) {
      isBrief = true;
      cutoff = i;
      break;
    }
    if (sp.text.startsWith('\n此处人物：') || sp.text.startsWith('\n去向：')) {
      cutoff = i;
      break;
    }
  }
  const first = rawSpans[0];
  const hasTitle = Boolean(first?.kind === 'emphasis' && !first.command && first.text.startsWith('【') && first.text.endsWith('】'));
  const roomTitle = hasTitle ? stripOuterBrackets(first!.text) : null;
  const startIdx = hasTitle ? (rawSpans[1]?.kind === 'plain' && rawSpans[1].text === '\n' ? 2 : 1) : 0;
  const sliced = rawSpans.slice(startIdx, cutoff).map((s) => ({ ...s }));
  const briefTxt = isBrief && rawSpans[cutoff + 1]?.kind === 'plain' && rawSpans[cutoff + 1]!.text.startsWith('\n')
    ? rawSpans[cutoff + 1]!.text.slice(1).trim()
    : '';
  if (briefTxt) sliced.push({ kind: 'plain', text: briefTxt });
  if (sliced.length === 0 && roomTitle) sliced.push({ kind: 'plain', text: `行至${roomTitle}。` });
  for (let i = 0; i < sliced.length; i += 1) {
    if (sliced[i]?.kind !== 'inspect_link') continue;
    const prev = sliced[i - 1];
    const next = sliced[i + 1];
    if (prev?.kind === 'plain' && prev.text.endsWith('【')) prev.text = prev.text.slice(0, -1);
    if (next?.kind === 'plain' && next.text.startsWith('】')) next.text = next.text.slice(1);
  }
  if (isBrief && appendRevisitLookLink) {
    sliced.push({ kind: 'plain', text: ' ' }, { kind: 'inspect_link', text: '环顾', command: { type: 'LOOK', expand: 'all' } });
  }
  return { roomTitle, bodySpans: sliced };
}

const KIND_CLASSES: Partial<Record<TextBlock['kind'], string>> = {
  combat_turn: 'text-block is-combat-turn',
  system_notice: 'text-block is-system-notice',
  room_header: 'text-block is-room-header',
  prompt_choices: 'text-block is-prompt-choices',
};

export function renderTextBlock(
  block: TextBlock,
  textFade: boolean,
  isLatestPromptBlock: boolean,
  isLatestRoomHeader: boolean,
  isCombatDisplayActive: boolean,
  committedState: GameState | null,
  onDispatchCommand: (command: GameCommand) => void,
  visibleBeatCount?: number,
): React.JSX.Element {
  const kindClass = KIND_CLASSES[block.kind] ?? 'text-block';
  const wrap = (content: React.ReactNode, fade?: boolean) => (
    <div
      key={block.id}
      className={kindClass}
      data-block-id={block.id}
      data-block-kind={block.kind}
      data-age="0"
      {...(fade !== undefined ? { 'data-fade': fade ? 'true' : 'false' } : {})}
    >
      {content}
    </div>
  );

  const renderSpans = (spans: readonly TextSpan[], interactive: boolean) =>
    spans.map((span, idx) =>
      renderTextSpan(span, idx, `${block.id}__${idx}`, interactive, onDispatchCommand),
    );

  if (block.kind === 'ascii_box' && block.gridRows && block.gridRows.length > 0) {
    return wrap(
      renderAsciiGrid(
        block.gridRows,
        block.asciiHeader ? stripOuterBrackets(block.asciiHeader) : undefined,
        block.asciiLegend,
      ),
      textFade,
    );
  }

  if (block.kind === 'prompt_choices') {
    const active = isPromptStillInteractive(block, isLatestPromptBlock, committedState);
    if (active && block.spans.some((s) => Boolean(s.confirmSpec))) {
      return wrap(
        <TwoStepConfirmPrompt
          mode="spans"
          spans={block.spans}
          onExecuteCommand={onDispatchCommand}
          testIdPrefix={`block-${block.id}`}
        />,
      );
    }
    return wrap(
      renderSpans(
        block.spans.map((sp) => (sp.command ? { ...sp, text: stripOuterBrackets(sp.text) } : sp)),
        active,
      ),
    );
  }

  const isInDialogue = committedState?.activeDialogue !== null;

  if (block.kind === 'room_header') {
    const isStale = !isLatestRoomHeader;
    const allow = !isCombatDisplayActive && !isInDialogue && !isStale;
    const { roomTitle, bodySpans } = declutterRoomHeaderSpans(block.spans, allow);
    return wrap(
      <>
        {roomTitle && isStale ? <span className="room-title-line">{roomTitle}</span> : null}
        {renderSpans(bodySpans, allow)}
      </>,
      textFade,
    );
  }

  let spans: readonly TextSpan[] = block.spans;
  if (block.kind === 'combat_turn' && block.beats && block.beats.length > 0 && visibleBeatCount !== undefined) {
    const joined: TextSpan[] = [];
    block.beats.slice(0, Math.max(1, visibleBeatCount)).forEach((beat, bIdx) => {
      if (bIdx > 0) joined.push({ kind: 'plain', text: '\n' });
      joined.push(...beat.spans);
    });
    spans = joined;
  } else if (block.kind === 'dialogue' && block.spans[0]?.kind === 'emphasis' && block.spans[0].text.startsWith('【')) {
    spans = [{ ...block.spans[0], text: stripOuterBrackets(block.spans[0].text) }, ...block.spans.slice(1)];
  }

  return wrap(renderSpans(spans, !isCombatDisplayActive && !isInDialogue), textFade);
}
