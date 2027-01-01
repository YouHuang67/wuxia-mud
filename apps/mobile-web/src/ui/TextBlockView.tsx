import type { GameCommand, GameState, TextBlock, TextSpan } from '@wuxia/engine';
import type React from 'react';
import { renderAsciiGrid } from './AsciiGridBox.js';
import { fr } from './CyclingTextControl.js';
import { renderTextSpan } from './TextSpanButton.js';
import { stripOuterBrackets, TwoStepConfirmPrompt } from './TwoStepConfirmPrompt.js';

function declutterRoomHeaderSpans(
  rawSpans: readonly TextSpan[],
  appendRevisitLookLink: boolean,
): { roomTitle: string | null; bodySpans: TextSpan[] } {
  let cutoff = rawSpans.length;
  let isBrief = false;
  for (let i = 0; i < rawSpans.length; i += 1) {
    const sp = rawSpans[i];
    if (sp?.kind !== 'plain') continue;
    if (sp.text.startsWith('· 在场 ') || sp.text.startsWith('· 见：')) { isBrief = true; cutoff = i; break; }
    if (sp.text.startsWith('\n此处人物：') || sp.text.startsWith('\n去向：')) { cutoff = i; break; }
  }
  const first = rawSpans[0];
  const hasTitle = first?.kind === 'emphasis' && !first.command && first.text.startsWith('【') && first.text.endsWith('】');
  const roomTitle = hasTitle ? stripOuterBrackets(first!.text) : null;
  const sliced = rawSpans.slice(hasTitle ? (rawSpans[1]?.kind === 'plain' && rawSpans[1].text === '\n' ? 2 : 1) : 0, cutoff).map((s) => ({ ...s }));
  const briefTxt = isBrief && rawSpans[cutoff + 1]?.kind === 'plain' && rawSpans[cutoff + 1]!.text.startsWith('\n')
    ? rawSpans[cutoff + 1]!.text.slice(1).trim()
    : '';
  if (briefTxt) sliced.push({ kind: 'plain', text: briefTxt });
  if (!sliced.length && roomTitle) sliced.push({ kind: 'plain', text: `行至${roomTitle}。` });
  for (let i = 0; i < sliced.length; i += 1) {
    if (sliced[i]?.kind !== 'inspect_link') continue;
    const pr = sliced[i - 1];
    const nx = sliced[i + 1];
    if (pr?.kind === 'plain' && pr.text.endsWith('【')) pr.text = pr.text.slice(0, -1);
    if (nx?.kind === 'plain' && nx.text.startsWith('】')) nx.text = nx.text.slice(1);
  }
  if (isBrief && appendRevisitLookLink) sliced.push({ kind: 'plain', text: ' ' }, { kind: 'inspect_link', text: '环顾', command: { type: 'LOOK', expand: 'all' } });
  return { roomTitle, bodySpans: sliced };
}

const KIND_CLASSES: Partial<Record<TextBlock['kind'], string>> = {
  combat_turn: 'tbk i-ct',
  system_notice: 'tbk i-sn',
  room_header: 'tbk is-room-header',
  prompt_choices: 'tbk i-pc',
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
  const k = block.kind;
  const sp0 = block.spans;
  const kindClass = KIND_CLASSES[k] ?? 'tbk';
  const wrap = (content: React.ReactNode, fade?: boolean, extraCls?: string) => (
    <div
      key={block.id}
      className={extraCls ? `${kindClass} ${extraCls}` : kindClass}
      data-block-id={block.id}
      data-block-kind={k}
      data-age="0"
      data-fade={fade === undefined ? undefined : String(fade)}
    >
      {content}
    </div>
  );

  const renderSpans = (spans: readonly TextSpan[], interactive: boolean) =>
    spans.map((span, idx) =>
      renderTextSpan(span, idx, `${block.id}__${idx}`, interactive, onDispatchCommand),
    );

  if (k === 'ascii_box' && block.gridRows?.length) {
    return wrap(
      renderAsciiGrid(
        block.gridRows,
        block.asciiHeader ? stripOuterBrackets(block.asciiHeader) : undefined,
        block.asciiLegend,
      ),
      textFade,
    );
  }

  if (k === 'prompt_choices') {
    const types = isLatestPromptBlock && committedState ? sp0.map((s) => s.command?.type).filter(Boolean) : [];
    const active =
      types.length > 0 &&
      (types.includes('COMBAT_POST_CHOICE')
        ? committedState!.activeCombat?.phase === 'post_combat_choice'
        : types.some((t) => t!.endsWith('_DIALOGUE'))
          ? committedState!.activeDialogue !== null
          : true);
    if (active && sp0.some((s) => s.confirmSpec)) {
      return wrap(
        <TwoStepConfirmPrompt
          mode="spans"
          spans={sp0}
          onExecuteCommand={onDispatchCommand}
          testIdPrefix={`block-${block.id}`}
        />,
      );
    }
    return wrap(renderSpans(sp0.map((sp) => (sp.command ? { ...sp, text: stripOuterBrackets(sp.text) } : sp)), active));
  }

  const isInDialogue = committedState?.activeDialogue !== null;

  if (k === 'room_header') {
    const allow = !isCombatDisplayActive && !isInDialogue && isLatestRoomHeader;
    const { roomTitle, bodySpans } = declutterRoomHeaderSpans(sp0, allow);
    return wrap(fr(roomTitle && !isLatestRoomHeader ? <span className="rt-l">{roomTitle}</span> : null, renderSpans(bodySpans, allow)), textFade);
  }

  if (k === 'combat_turn') {
    const spans = block.beats?.length && visibleBeatCount !== undefined
      ? block.beats.slice(0, Math.max(1, visibleBeatCount)).flatMap((b, i) => (i ? [{ kind: 'plain' as const, text: '\n' }, ...b.spans] : b.spans))
      : sp0;
    const t0 = spans[0]?.text ?? '';
    let sub = false;
    const fmt = (txt: string) =>
      txt.includes('（') ? txt.split(/( · )/).map((s, j) => (s === ' · ' || s.length > 14 ? s : <span key={j} className="nowrap">{s}</span>)) : txt;
    return wrap(
      spans.map((sp, i) => {
        const cut = !sub ? sp.text.indexOf('\n└ ') : -1;
        if (cut >= 0) {
          sub = true;
          return <span key={i} className="span-plain">{sp.text.slice(0, cut + 1)}<span className="ct-sub">{fmt(sp.text.slice(cut + 1))}</span></span>;
        }
        if (sp.text.startsWith('└ ')) sub = true;
        return !sub
          ? renderTextSpan(sp, i, `${block.id}__${i}`, false, onDispatchCommand)
          : <span key={i} className={`span-${sp.kind} ct-sub`}>{sp.kind === 'plain' ? fmt(sp.text) : sp.text}</span>;
      }),
      textFade,
      t0.startsWith('【你') || t0.startsWith('└ 你') ? 'ct-s' : t0.startsWith('【') || (t0.startsWith('└ ') && spans[0]?.kind === 'damage') ? 'ct-e' : '',
    );
  }

  const spans = k === 'dialogue' && sp0[0]?.kind === 'emphasis' && sp0[0].text.startsWith('【')
    ? [{ ...sp0[0], text: stripOuterBrackets(sp0[0].text) }, ...sp0.slice(1)]
    : sp0;

  return wrap(renderSpans(spans, !isCombatDisplayActive && !isInDialogue), textFade);
}
