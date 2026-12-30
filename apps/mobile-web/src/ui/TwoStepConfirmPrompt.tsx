import type { ConfirmSpec, GameCommand, TextSpan } from '@wuxia/engine';
import { useEffect, useState } from 'react';
import type React from 'react';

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

export function mkConfirm(
  warningText: string,
  cancelLabel: string,
  confirmLabel: string,
): ConfirmSpec {
  return { warningText, cancelLabel, confirmLabel, cooldownMs: 400 };
}

export function renderDirectConfirm(
  testIdPrefix: string,
  confirmSpec: ConfirmSpec,
  onCancel: () => void,
  onConfirm: () => void,
  detailLines?: readonly string[],
): React.JSX.Element {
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

  const [isInitialLocked, setIsInitialLocked] = useState(true);
  const [activeConfirm, setActiveConfirm] = useState<{
    spec: ConfirmSpec;
    command: GameCommand;
  } | null>(null);
  const [isMorphLocked, setIsMorphLocked] = useState(false);

  useEffect(() => {
    setIsInitialLocked(true);
    const t = setTimeout(() => setIsInitialLocked(false), initialWaitMs);
    return () => clearTimeout(t);
  }, [initialWaitMs]);

  useEffect(() => {
    setIsMorphLocked(Boolean(activeConfirm));
    if (!activeConfirm) return;
    const t = setTimeout(() => setIsMorphLocked(false), activeConfirm.spec.cooldownMs);
    return () => clearTimeout(t);
  }, [activeConfirm]);

  const stop = (e: React.MouseEvent, fn?: () => void) => {
    e.stopPropagation();
    fn?.();
  };

  const renderConfirmBox = (
    spec: ConfirmSpec,
    locked: boolean,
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
      {details && details.length > 0 ? (
        <div className="meta-sm" style={{ marginBottom: '8px' }}>
          {details.map((line, idx) => (
            <div key={idx}>{line}</div>
          ))}
        </div>
      ) : null}
      <div className="confirm-actions-row" data-testid={`${prefix}-actions-row`}>
        <button
          type="button"
          className="confirm-cancel-btn"
          data-testid={`${prefix}-cancel-btn`}
          onClick={(e) => stop(e, onCancel)}
        >
          {stripOuterBrackets(spec.cancelLabel)}
        </button>
        <button
          type="button"
          className="confirm-danger-btn"
          aria-disabled={locked ? 'true' : undefined}
          data-testid={`${prefix}-accept-btn`}
          onClick={(e) => stop(e, () => !locked && onAccept())}
        >
          {stripOuterBrackets(spec.confirmLabel)}
        </button>
      </div>
    </div>
  );

  if (props.mode === 'direct') {
    return renderConfirmBox(
      props.confirmSpec,
      isInitialLocked,
      props.onCancel,
      props.onConfirm,
      props.detailLines,
    );
  }

  if (activeConfirm) {
    return renderConfirmBox(
      activeConfirm.spec,
      isMorphLocked,
      () => setActiveConfirm(null),
      () => {
        const cmd = activeConfirm.command;
        setActiveConfirm(null);
        props.onExecuteCommand(cmd);
      },
    );
  }

  return (
    <div
      data-confirm-control="true"
      data-testid={`${prefix}-initial`}
      style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}
      onClick={(e) => e.stopPropagation()}
    >
      {props.spans.map((span, idx) => {
        if (!span.command) {
          return span.text.trim() ? (
            <span key={idx} className="span-plain">
              {span.text}
            </span>
          ) : null;
        }
        const label = stripOuterBrackets(span.text);
        if (span.disabledReason) {
          return (
            <span
              key={idx}
              className="span-disabled-link"
              aria-disabled="true"
              data-voronoi-disabled="true"
              onClick={(e) => e.stopPropagation()}
            >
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
            aria-disabled={isInitialLocked ? 'true' : undefined}
            data-testid={isDanger ? `${prefix}-trigger-danger` : `${prefix}-trigger-safe-${idx}`}
            onClick={(e) => {
              e.stopPropagation();
              if (isInitialLocked || !span.command) return;
              if (span.confirmSpec) setActiveConfirm({ spec: span.confirmSpec, command: span.command });
              else props.onExecuteCommand(span.command);
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
