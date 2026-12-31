import type { ConfirmSpec, GameCommand, TextSpan } from '@wuxia/engine';
import { useEffect, useState } from 'react';
import type React from 'react';
import { dv, dvk, dvt } from './CyclingTextControl.js';

export interface DirectConfirmModeProps {
  mode: 'direct';
  confirmSpec: ConfirmSpec;
  detailLines?: readonly string[];
  onConfirm: () => void;
  onCancel: () => void;
  testIdPrefix?: string;
}

export interface SpansPromptModeProps {
  mode: 'spans';
  spans: readonly TextSpan[];
  onExecuteCommand: (command: GameCommand) => void;
  initialCooldownMs?: number;
  testIdPrefix?: string;
}

export type TwoStepConfirmPromptProps = DirectConfirmModeProps | SpansPromptModeProps;

export function renderDirectConfirm(
  testIdPrefix: string,
  spec: ConfirmSpec | readonly [string, string, string],
  onCancel: () => void,
  onConfirm: () => void,
  detailLines?: readonly string[],
): React.JSX.Element {
  const confirmSpec: ConfirmSpec = Array.isArray(spec)
    ? { warningText: spec[0], cancelLabel: spec[1], confirmLabel: spec[2], cooldownMs: 400 }
    : (spec as ConfirmSpec);
  return (
    <TwoStepConfirmPrompt
      mode="direct"
      testIdPrefix={testIdPrefix}
      confirmSpec={confirmSpec}
      {...(detailLines ? { detailLines } : {})}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

export function stripOuterBrackets(raw: string): string {
  const t = raw.trim();
  return (t.startsWith('[') && t.endsWith(']')) ||
    (t.startsWith('［') && t.endsWith('］')) ||
    (t.startsWith('【') && t.endsWith('】'))
    ? t.slice(1, -1).trim()
    : t;
}

export function TwoStepConfirmPrompt(props: TwoStepConfirmPromptProps): React.JSX.Element {
  const prefix = props.testIdPrefix ?? 'two-step';
  const initialWaitMs =
    props.mode === 'direct' ? props.confirmSpec.cooldownMs : (props.initialCooldownMs ?? 400);

  const [activeConfirm, setActiveConfirm] = useState<{
    spec: ConfirmSpec;
    command: GameCommand;
  } | null>(null);
  const [locked, setLocked] = useState(true);
  const waitMs = activeConfirm ? activeConfirm.spec.cooldownMs : initialWaitMs;

  useEffect(() => {
    setLocked(true);
    const t = setTimeout(() => setLocked(false), waitMs);
    return () => clearTimeout(t);
  }, [waitMs, activeConfirm]);

  const stop = (e: React.MouseEvent, fn?: () => void) => {
    e.stopPropagation();
    fn?.();
  };

  const renderConfirmBox = (
    spec: ConfirmSpec,
    onCancel: () => void,
    onAccept: () => void,
    details?: readonly string[],
  ) => (
    <div
      className="two-step-confirm-box"
      data-confirm-control="true"
      data-testid={`${prefix}-confirm-box`}
      onClick={(e) => stop(e)}
    >
      <p className="confirm-warning-text">{spec.warningText}</p>
      {details && details.length > 0 ? dv('meta-sm gap-b', details.map((line, idx) => dvk('', idx, line))) : null}
      {dvt(
        'confirm-actions-row',
        `${prefix}-actions-row`,
        <button type="button" className="confirm-cancel-btn" data-testid={`${prefix}-cancel-btn`} onClick={(e) => stop(e, onCancel)}>
          {stripOuterBrackets(spec.cancelLabel)}
        </button>,
        <button
          type="button"
          className="confirm-danger-btn"
          aria-disabled={locked ? 'true' : undefined}
          data-testid={`${prefix}-accept-btn`}
          onClick={(e) => stop(e, () => !locked && onAccept())}
        >
          {stripOuterBrackets(spec.confirmLabel)}
        </button>,
      )}
    </div>
  );

  if (props.mode === 'direct') {
    return renderConfirmBox(props.confirmSpec, props.onCancel, props.onConfirm, props.detailLines);
  }

  if (activeConfirm) {
    return renderConfirmBox(activeConfirm.spec, () => setActiveConfirm(null), () => {
      const cmd = activeConfirm.command;
      setActiveConfirm(null);
      props.onExecuteCommand(cmd);
    });
  }

  return (
    <div
      data-confirm-control="true"
      data-testid={`${prefix}-initial`}
      className="row-wrap"
      onClick={(e) => stop(e)}
    >
      {props.spans.map((span, idx) => {
        if (!span.command) {
          return span.text.trim() ? <span key={idx} className="span-plain">{span.text}</span> : null;
        }
        const label = stripOuterBrackets(span.text);
        if (span.disabledReason) {
          return (
            <span key={idx} className="span-disabled-link" aria-disabled="true" data-voronoi-disabled="true" onClick={(e) => stop(e)}>
              {label}（{span.disabledReason}）
            </span>
          );
        }
        const isDanger = Boolean(span.confirmSpec);
        return (
          <button
            key={idx}
            type="button"
            className={`chrome-action-btn is-pill${isDanger ? ' span-damage' : ''}`}
            aria-disabled={locked ? 'true' : undefined}
            data-testid={isDanger ? `${prefix}-trigger-danger` : `${prefix}-trigger-safe-${idx}`}
            onClick={(e) =>
              stop(e, () => {
                if (locked || !span.command) return;
                if (span.confirmSpec) setActiveConfirm({ spec: span.confirmSpec, command: span.command });
                else props.onExecuteCommand(span.command);
              })
            }
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
