import type { ConfirmSpec, GameCommand, TextSpan } from '@wuxia/engine';
import React, { useEffect, useState } from 'react';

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
  externalConfirmRequest?: { seq: number; command: GameCommand; spec: ConfirmSpec } | null;
  initialCooldownMs?: number;
  testIdPrefix?: string;
}

export type TwoStepConfirmPromptProps = DirectConfirmModeProps | SpansPromptModeProps;

export function stripOuterBrackets(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
    (trimmed.startsWith('［') && trimmed.endsWith('］')) ||
    (trimmed.startsWith('【') && trimmed.endsWith('】'))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Dual-400ms lock + single-row left/right split high-risk confirmation prompt (PT-E1-02 #4, PT-D1-01, M0-W3B-E-02):
 * - Cooldown 1 (400ms on initial mount): blocks accidental fast-forward tap spillover.
 * - Cooldown 2 (400ms on morphing into step-2 confirm): blocks rapid double-tap execution.
 * - All clicks inside `.two-step-confirm-box` and its buttons stop propagation so container Voronoi delegation never misfires.
 */
export function TwoStepConfirmPrompt(props: TwoStepConfirmPromptProps): React.JSX.Element {
  const testIdPrefix = props.testIdPrefix ?? 'two-step';
  const initialWaitMs =
    props.mode === 'direct' ? props.confirmSpec.cooldownMs : (props.initialCooldownMs ?? 400);

  const [isInitialLocked, setIsInitialLocked] = useState(true);
  const [activeConfirm, setActiveConfirm] = useState<{
    spec: ConfirmSpec;
    command: GameCommand;
  } | null>(null);
  const [isMorphLocked, setIsMorphLocked] = useState(false);

  const extReq = props.mode === 'spans' ? (props.externalConfirmRequest ?? null) : null;
  const extSeq = extReq?.seq ?? 0;

  useEffect(() => {
    setIsInitialLocked(true);
    const timer = setTimeout(() => {
      setIsInitialLocked(false);
    }, initialWaitMs);
    return () => clearTimeout(timer);
  }, [initialWaitMs]);

  useEffect(() => {
    if (extReq && extSeq > 0) {
      setActiveConfirm({
        spec: extReq.spec,
        command: extReq.command,
      });
    }
  }, [extSeq, extReq]);

  useEffect(() => {
    if (!activeConfirm) {
      setIsMorphLocked(false);
      return;
    }
    setIsMorphLocked(true);
    const timer = setTimeout(() => {
      setIsMorphLocked(false);
    }, activeConfirm.spec.cooldownMs);
    return () => clearTimeout(timer);
  }, [activeConfirm]);

  if (props.mode === 'direct') {
    const { confirmSpec, detailLines, onConfirm, onCancel } = props;
    return (
      <div
        className="two-step-confirm-box"
        data-confirm-control="true"
        data-testid={`${testIdPrefix}-confirm-box`}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <p className="confirm-warning-text">{confirmSpec.warningText}</p>
        {detailLines && detailLines.length > 0 ? (
          <div style={{ marginBottom: '8px', fontSize: '13px', color: 'var(--ink-sub)' }}>
            {detailLines.map((line, idx) => (
              <div key={idx}>{line}</div>
            ))}
          </div>
        ) : null}
        <div className="confirm-actions-row" data-testid={`${testIdPrefix}-actions-row`}>
          <button
            type="button"
            className="confirm-cancel-btn"
            aria-disabled={isInitialLocked ? 'true' : undefined}
            data-testid={`${testIdPrefix}-cancel-btn`}
            onClick={(e) => {
              e.stopPropagation();
              if (isInitialLocked) return;
              onCancel();
            }}
          >
            {stripOuterBrackets(confirmSpec.cancelLabel)}
          </button>
          <button
            type="button"
            className="confirm-danger-btn"
            aria-disabled={isInitialLocked ? 'true' : undefined}
            data-testid={`${testIdPrefix}-accept-btn`}
            onClick={(e) => {
              e.stopPropagation();
              if (isInitialLocked) return;
              onConfirm();
            }}
          >
            {stripOuterBrackets(confirmSpec.confirmLabel)}
          </button>
        </div>
      </div>
    );
  }

  // Mode: 'spans' (post-combat spare/kill prompt or confirmable dialogue choices)
  if (activeConfirm) {
    return (
      <div
        className="two-step-confirm-box"
        data-confirm-control="true"
        data-testid={`${testIdPrefix}-confirm-box`}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <p className="confirm-warning-text">{activeConfirm.spec.warningText}</p>
        <div className="confirm-actions-row" data-testid={`${testIdPrefix}-actions-row`}>
          <button
            type="button"
            className="confirm-cancel-btn"
            aria-disabled={isMorphLocked ? 'true' : undefined}
            data-testid={`${testIdPrefix}-cancel-btn`}
            onClick={(e) => {
              e.stopPropagation();
              if (isMorphLocked) return;
              setActiveConfirm(null);
            }}
          >
            {stripOuterBrackets(activeConfirm.spec.cancelLabel)}
          </button>
          <button
            type="button"
            className="confirm-danger-btn"
            aria-disabled={isMorphLocked ? 'true' : undefined}
            data-testid={`${testIdPrefix}-accept-btn`}
            onClick={(e) => {
              e.stopPropagation();
              if (isMorphLocked) return;
              const cmd = activeConfirm.command;
              setActiveConfirm(null);
              props.onExecuteCommand(cmd);
            }}
          >
            {stripOuterBrackets(activeConfirm.spec.confirmLabel)}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-confirm-control="true"
      data-testid={`${testIdPrefix}-initial`}
      style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      {props.spans.map((span, idx) => {
        if (!span.command) {
          const cleanPlain = span.text.trim();
          if (!cleanPlain) return null;
          return (
            <span key={idx} className="span-plain">
              {span.text}
            </span>
          );
        }
        const label = stripOuterBrackets(span.text);
        if (span.disabledReason) {
          return (
            <span
              key={idx}
              className="span-disabled-link"
              aria-disabled="true"
              data-voronoi-disabled="true"
              onClick={(e) => {
                e.stopPropagation();
              }}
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
            data-testid={
              isDanger ? `${testIdPrefix}-trigger-danger` : `${testIdPrefix}-trigger-safe-${idx}`
            }
            onClick={(e) => {
              e.stopPropagation();
              if (isInitialLocked || !span.command) return;
              if (span.confirmSpec) {
                setActiveConfirm({
                  spec: span.confirmSpec,
                  command: span.command,
                });
              } else {
                props.onExecuteCommand(span.command);
              }
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
