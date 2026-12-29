import type { ConfirmSpec, GameCommand, GameState, TextBlock, TextSpan } from '@wuxia/engine';
import type React from 'react';
import { AsciiGridBox } from './AsciiGridBox.js';
import { TextSpanButton } from './TextSpanButton.js';
import { stripOuterBrackets, TwoStepConfirmPrompt } from './TwoStepConfirmPrompt.js';

export interface TextBlockViewProps {
  block: TextBlock;
  ageTier: 0 | 1 | 2;
  textFade: boolean;
  visibleBeatCount?: number;
  isLatestPromptBlock: boolean;
  isLatestRoomHeader: boolean;
  isCombatDisplayActive: boolean;
  committedState: GameState | null;
  externalConfirmRequest?: { seq: number; command: GameCommand; spec: ConfirmSpec } | null;
  onDispatchCommand: (command: GameCommand) => void;
}

function isPromptStillInteractive(
  block: TextBlock,
  isLatest: boolean,
  st: GameState | null,
): boolean {
  if (!isLatest || !st) return false;
  const types = block.spans.map((s) => s.command?.type).filter(Boolean);
  if (types.length === 0) return false;
  if (types.includes('COMBAT_POST_CHOICE')) return st.activeCombat?.phase === 'post_combat_choice';
  if (
    types.includes('CHOOSE_DIALOGUE') ||
    types.includes('ADVANCE_DIALOGUE') ||
    types.includes('END_DIALOGUE')
  ) {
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
    if (sp?.kind === 'plain') {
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
  }

  let startIdx = 0;
  let roomTitle: string | null = null;
  const first = rawSpans[0];
  if (first?.kind === 'emphasis' && !first.command && first.text.startsWith('【') && first.text.endsWith('】')) {
    roomTitle = stripOuterBrackets(first.text);
    startIdx = rawSpans[1]?.kind === 'plain' && rawSpans[1].text === '\n' ? 2 : 1;
  }

  const sliced = rawSpans.slice(startIdx, cutoff).map((s) => ({ ...s }));
  if (cutoff < rawSpans.length && isBrief) {
    const maybeBrief = rawSpans[cutoff + 1];
    if (maybeBrief?.kind === 'plain' && maybeBrief.text.startsWith('\n')) {
      const clean = maybeBrief.text.slice(1).trim();
      if (clean) sliced.push({ kind: 'plain', text: clean });
    }
  }

  if (sliced.length === 0 && roomTitle) {
    sliced.push({ kind: 'plain', text: `行至${roomTitle}。` });
  }

  for (let i = 0; i < sliced.length; i += 1) {
    if (sliced[i]?.kind === 'inspect_link') {
      const prev = sliced[i - 1];
      const next = sliced[i + 1];
      if (prev?.kind === 'plain' && prev.text.endsWith('【')) prev.text = prev.text.slice(0, -1);
      if (next?.kind === 'plain' && next.text.startsWith('】')) next.text = next.text.slice(1);
    }
  }

  if (isBrief && appendRevisitLookLink) {
    sliced.push(
      { kind: 'plain', text: ' ' },
      { kind: 'inspect_link', text: '环顾', command: { type: 'LOOK', expand: 'all' } },
    );
  }

  return { roomTitle, bodySpans: sliced };
}

const KIND_CLASSES: Partial<Record<TextBlock['kind'], string>> = {
  combat_turn: 'text-block is-combat-turn',
  system_notice: 'text-block is-system-notice',
  room_header: 'text-block is-room-header',
  prompt_choices: 'text-block is-prompt-choices',
};

export function TextBlockView({
  block,
  ageTier,
  textFade,
  visibleBeatCount,
  isLatestPromptBlock,
  isLatestRoomHeader,
  isCombatDisplayActive,
  committedState,
  externalConfirmRequest,
  onDispatchCommand,
}: TextBlockViewProps): React.JSX.Element {
  const kindClass = KIND_CLASSES[block.kind] ?? 'text-block';
  const wrap = (content: React.ReactNode, fade?: boolean) => (
    <div
      className={kindClass}
      data-block-id={block.id}
      data-block-kind={block.kind}
      data-age={String(ageTier)}
      {...(fade !== undefined ? { 'data-fade': fade ? 'true' : 'false' } : {})}
    >
      {content}
    </div>
  );

  const renderSpans = (spans: readonly TextSpan[], interactive: boolean) =>
    spans.map((span, idx) => (
      <TextSpanButton
        key={idx}
        span={span}
        voronoiId={`${block.id}__${idx}`}
        interactive={interactive}
        onTriggerCommand={(cmd) => onDispatchCommand(cmd)}
      />
    ));

  if (block.kind === 'ascii_box' && block.gridRows && block.gridRows.length > 0) {
    return wrap(
      <AsciiGridBox
        {...(block.asciiHeader ? { header: stripOuterBrackets(block.asciiHeader) } : {})}
        gridRows={block.gridRows}
        {...(block.asciiLegend ? { legend: block.asciiLegend } : {})}
      />,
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
          {...(externalConfirmRequest ? { externalConfirmRequest } : {})}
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
      textFade && ageTier === 0,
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

  return wrap(renderSpans(spans, !isCombatDisplayActive && !isInDialogue), textFade && ageTier === 0);
}
