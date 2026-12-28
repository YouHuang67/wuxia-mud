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
  isLatestPromptBlock: boolean,
  committedState: GameState | null,
): boolean {
  if (!isLatestPromptBlock || !committedState) return false;
  const cmdTypes = block.spans
    .map((s) => s.command?.type)
    .filter((t): t is GameCommand['type'] => Boolean(t));
  if (cmdTypes.length === 0) return false;

  if (cmdTypes.includes('COMBAT_POST_CHOICE')) {
    return committedState.activeCombat?.phase === 'post_combat_choice';
  }
  if (
    cmdTypes.includes('CHOOSE_DIALOGUE') ||
    cmdTypes.includes('ADVANCE_DIALOGUE') ||
    cmdTypes.includes('END_DIALOGUE')
  ) {
    return committedState.activeDialogue !== null;
  }
  return true;
}

/**
 * Presentation-only decluttering for room_header blocks:
 * 1. Strips duplicated trailing NPC / Exit lists (since they live in the unified bottom contextual dock).
 * 2. Removes heavy 【】 brackets around room titles and inline inspectable keywords.
 */
function declutterRoomHeaderSpans(
  rawSpans: readonly TextSpan[],
  appendRevisitLookLink: boolean,
): {
  roomTitle: string | null;
  bodySpans: TextSpan[];
} {
  let cutoff = rawSpans.length;
  let isBriefRevisit = false;
  for (let i = 0; i < rawSpans.length; i += 1) {
    const sp = rawSpans[i];
    if (!sp) continue;
    if (sp.kind === 'plain') {
      if (sp.text.startsWith('· 见：')) {
        isBriefRevisit = true;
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
  if (
    first &&
    first.kind === 'emphasis' &&
    !first.command &&
    first.text.startsWith('【') &&
    first.text.endsWith('】')
  ) {
    roomTitle = stripOuterBrackets(first.text);
    startIdx = 1;
    if (rawSpans[1]?.kind === 'plain' && rawSpans[1].text === '\n') {
      startIdx = 2;
    }
  }

  const sliced = rawSpans.slice(startIdx, cutoff).map((s) => ({ ...s }));
  if (cutoff < rawSpans.length && isBriefRevisit) {
    const maybeBriefDesc = rawSpans[cutoff + 1];
    if (maybeBriefDesc?.kind === 'plain' && maybeBriefDesc.text.startsWith('\n')) {
      const cleanBrief = maybeBriefDesc.text.slice(1).trim();
      if (cleanBrief.length > 0) {
        sliced.push({ kind: 'plain', text: cleanBrief });
      }
    }
  }

  // Fallback for nodes without brief_desc so revisit never renders an empty 0-char block
  if (sliced.length === 0 && roomTitle) {
    sliced.push({ kind: 'plain', text: `行至${roomTitle}。` });
  }

  // Strip flanking 【 and 】 immediately surrounding inline inspect_link spans
  for (let i = 0; i < sliced.length; i += 1) {
    if (sliced[i]?.kind === 'inspect_link') {
      const prev = sliced[i - 1];
      const next = sliced[i + 1];
      if (prev && prev.kind === 'plain' && prev.text.endsWith('【')) {
        prev.text = prev.text.slice(0, -1);
      }
      if (next && next.kind === 'plain' && next.text.startsWith('】')) {
        next.text = next.text.slice(1);
      }
    }
  }

  // Only on the latest brief-revisit room block, append a subtle inline 环顾 link (0 extra buttons on first visit or dock!)
  if (isBriefRevisit && appendRevisitLookLink) {
    sliced.push({ kind: 'plain', text: ' ' });
    sliced.push({
      kind: 'inspect_link',
      text: '环顾',
      command: { type: 'LOOK', expand: 'all' },
    });
  }

  return { roomTitle, bodySpans: sliced };
}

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
  const kindClass =
    block.kind === 'combat_turn'
      ? 'text-block is-combat-turn'
      : block.kind === 'system_notice'
        ? 'text-block is-system-notice'
        : block.kind === 'room_header'
          ? 'text-block is-room-header'
          : block.kind === 'prompt_choices'
            ? 'text-block is-prompt-choices'
            : 'text-block';

  // 1. Pure Fullwidth 14-Column ASCII Map Block
  if (block.kind === 'ascii_box' && block.gridRows && block.gridRows.length > 0) {
    return (
      <div
        className={kindClass}
        data-block-id={block.id}
        data-block-kind={block.kind}
        data-age={String(ageTier)}
        data-fade={textFade ? 'true' : 'false'}
      >
        <AsciiGridBox
          {...(block.asciiHeader ? { header: stripOuterBrackets(block.asciiHeader) } : {})}
          gridRows={block.gridRows}
          {...(block.asciiLegend ? { legend: block.asciiLegend } : {})}
        />
      </div>
    );
  }

  // 2. Prompt Choices Block (with TwoStepConfirmPrompt when any choice carries confirmSpec)
  if (block.kind === 'prompt_choices') {
    const active = isPromptStillInteractive(block, isLatestPromptBlock, committedState);
    const hasConfirmableSpan = block.spans.some((s) => Boolean(s.confirmSpec));

    if (active && hasConfirmableSpan) {
      return (
        <div
          className={kindClass}
          data-block-id={block.id}
          data-block-kind={block.kind}
          data-age={String(ageTier)}
        >
          <TwoStepConfirmPrompt
            mode="spans"
            spans={block.spans}
            onExecuteCommand={onDispatchCommand}
            {...(externalConfirmRequest ? { externalConfirmRequest } : {})}
            testIdPrefix={`block-${block.id}`}
          />
        </div>
      );
    }

    const cleanPromptSpans = block.spans.map((sp) =>
      sp.command ? { ...sp, text: stripOuterBrackets(sp.text) } : sp,
    );

    return (
      <div
        className={kindClass}
        data-block-id={block.id}
        data-block-kind={block.kind}
        data-age={String(ageTier)}
      >
        {cleanPromptSpans.map((span, idx) => (
          <TextSpanButton
            key={idx}
            span={span}
            voronoiId={`${block.id}__${idx}`}
            interactive={active}
            onTriggerCommand={(cmd) => onDispatchCommand(cmd)}
          />
        ))}
      </div>
    );
  }

  // 3. Room Header Block (clean book prose without repeated NPC/Exit lists or heavy 【】)
  if (block.kind === 'room_header') {
    const isStaleRoomHeader = !isLatestRoomHeader;
    const isInDialogue = committedState?.activeDialogue !== null;
    const allowSpanLinks = !isCombatDisplayActive && !isInDialogue && !isStaleRoomHeader;
    const { roomTitle, bodySpans } = declutterRoomHeaderSpans(block.spans, allowSpanLinks);

    return (
      <div
        className={kindClass}
        data-block-id={block.id}
        data-block-kind={block.kind}
        data-age={String(ageTier)}
        data-fade={textFade && ageTier === 0 ? 'true' : 'false'}
      >
        {roomTitle && isStaleRoomHeader ? (
          <span className="room-title-line">{roomTitle}</span>
        ) : null}
        {bodySpans.map((span, idx) => (
          <TextSpanButton
            key={idx}
            span={span}
            voronoiId={`${block.id}__${idx}`}
            interactive={allowSpanLinks}
            onTriggerCommand={(cmd) => onDispatchCommand(cmd)}
          />
        ))}
      </div>
    );
  }

  // 4. Combat Turn / Dialogue / Narration Block
  let spansToRender: readonly TextSpan[] = block.spans;
  if (
    block.kind === 'combat_turn' &&
    block.beats &&
    block.beats.length > 0 &&
    visibleBeatCount !== undefined
  ) {
    const visibleBeats = block.beats.slice(0, Math.max(1, visibleBeatCount));
    const joined: TextSpan[] = [];
    visibleBeats.forEach((beat, bIdx) => {
      if (bIdx > 0) {
        joined.push({ kind: 'plain', text: '\n' });
      }
      joined.push(...beat.spans);
    });
    spansToRender = joined;
  } else if (
    block.kind === 'dialogue' &&
    block.spans[0]?.kind === 'emphasis' &&
    block.spans[0].text.startsWith('【')
  ) {
    spansToRender = [
      { ...block.spans[0], text: stripOuterBrackets(block.spans[0].text) },
      ...block.spans.slice(1),
    ];
  }

  const isInDialogue = committedState?.activeDialogue !== null;
  const allowSpanLinks = !isCombatDisplayActive && !isInDialogue;

  return (
    <div
      className={kindClass}
      data-block-id={block.id}
      data-block-kind={block.kind}
      data-age={String(ageTier)}
      data-fade={textFade && ageTier === 0 ? 'true' : 'false'}
    >
      {spansToRender.map((span, idx) => (
        <TextSpanButton
          key={idx}
          span={span}
          voronoiId={`${block.id}__${idx}`}
          interactive={allowSpanLinks}
          onTriggerCommand={(cmd) => onDispatchCommand(cmd)}
        />
      ))}
    </div>
  );
}
