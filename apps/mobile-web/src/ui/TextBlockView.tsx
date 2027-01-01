import type { GameCommand, GameState, TextBlock, TextSpan } from '@wuxia/engine';
import { Fragment } from 'react';
import type React from 'react';
import { renderAsciiGrid } from './AsciiGridBox.js';
import { fr, sn } from './CyclingTextControl.js';
import { renderTextSpan } from './TextSpanButton.js';
import { stripOuterBrackets, TwoStepConfirmPrompt } from './TwoStepConfirmPrompt.js';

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
    let cutoff = sp0.length;
    let isBrief = false;
    for (let i = 0; i < sp0.length; i += 1) {
      const sp = sp0[i];
      if (sp?.kind !== 'plain') continue;
      if (sp.text.startsWith('· 在场 ') || sp.text.startsWith('· 见：')) { isBrief = true; cutoff = i; break; }
      if (sp.text.startsWith('\n此处人物：') || sp.text.startsWith('\n去向：')) { cutoff = i; break; }
    }
    const first = sp0[0];
    const hasTitle = first?.kind === 'emphasis' && !first.command && first.text.startsWith('【') && first.text.endsWith('】');
    const title = hasTitle ? stripOuterBrackets(first!.text) : null;
    const body = sp0.slice(hasTitle ? (sp0[1]?.kind === 'plain' && sp0[1].text === '\n' ? 2 : 1) : 0, cutoff).map((s) => ({ ...s }));
    const briefTxt = isBrief && sp0[cutoff + 1]?.kind === 'plain' && sp0[cutoff + 1]!.text.startsWith('\n')
      ? sp0[cutoff + 1]!.text.slice(1).trim()
      : '';
    if (briefTxt) body.push({ kind: 'plain', text: briefTxt });
    if (!body.length && title) body.push({ kind: 'plain', text: `行至${title}。` });
    for (let i = 0; i < body.length; i += 1) {
      if (body[i]?.kind !== 'inspect_link') continue;
      const pr = body[i - 1];
      const nx = body[i + 1];
      if (pr?.kind === 'plain' && pr.text.endsWith('【')) pr.text = pr.text.slice(0, -1);
      if (nx?.kind === 'plain' && nx.text.startsWith('】')) nx.text = nx.text.slice(1);
    }
    if (isBrief && allow) body.push({ kind: 'plain', text: ' ' }, { kind: 'inspect_link', text: '环顾', command: { type: 'LOOK', expand: 'all' } });
    return wrap(fr(title && !isLatestRoomHeader ? sn('rt-l', title) : null, renderSpans(body, allow)), textFade);
  }

  if (k === 'combat_turn') {
    const vis = block.beats?.length
      ? visibleBeatCount === undefined
        ? block.beats
        : block.beats.slice(0, Math.max(1, visibleBeatCount))
      : null;
    const t0 = sp0[0]?.text ?? '';
    return wrap(
      vis
        ? vis.map((b, bi) => {
            const inner = renderSpans(b.spans, false);
            return (
              <Fragment key={bi}>
                {bi > 0 ? '\n' : null}
                {b.beatKind === 'opening' ? sn('ct-hd', inner) : inner}
              </Fragment>
            );
          })
        : renderSpans(sp0, false),
      textFade,
      block.actorSide === 'player'
        ? 'ct-s'
        : block.actorSide === 'enemy'
          ? 'ct-e'
          : t0.startsWith('【你') || t0.startsWith('└ 你')
            ? 'ct-s'
            : t0.startsWith('【') || (t0.startsWith('└ ') && sp0[0]?.kind === 'damage')
              ? 'ct-e'
              : '',
    );
  }

  const spans = k === 'dialogue' && sp0[0]?.kind === 'emphasis' && sp0[0].text.startsWith('【')
    ? [{ ...sp0[0], text: stripOuterBrackets(sp0[0].text) }, ...sp0.slice(1)]
    : sp0;

  return wrap(renderSpans(spans, !isCombatDisplayActive && !isInDialogue), textFade);
}
