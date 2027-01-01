import type { ConfirmSpec, GameCommand, TextSpan } from '@wuxia/engine';
import { useEffect, useState } from 'react';
import type React from 'react';
import { bn, dv, dvk, dvt } from './CyclingTextControl.js';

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
  const needsLock =
    props.mode === 'direct' ||
    activeConfirm !== null ||
    props.spans.some((sp) => Boolean(sp.command && sp.confirmSpec && !sp.disabledReason));
  const [locked, setLocked] = useState(needsLock);
  const waitMs = activeConfirm ? activeConfirm.spec.cooldownMs : initialWaitMs;

  useEffect(() => {
    if (!needsLock) {
      setLocked(false);
      return;
    }
    setLocked(true);
    const t = setTimeout(() => setLocked(false), waitMs);
    return () => clearTimeout(t);
  }, [waitMs, activeConfirm, needsLock]);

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
      className="tsb"
      data-confirm-control="true"
      data-testid={`${prefix}-confirm-box`}
      onClick={(e) => stop(e)}
    >
      <p className="cf-msg">{spec.warningText}</p>
      {details && details.length > 0 ? dv('ms gb', details.map((line, idx) => dvk('', idx, line))) : null}
      {dvt(
        'cf-row',
        `${prefix}-actions-row`,
        bn('ccb', stripOuterBrackets(spec.cancelLabel), (e) => stop(e, onCancel), `${prefix}-cancel-btn`),
        bn('cf-ok', stripOuterBrackets(spec.confirmLabel), (e) => stop(e, () => !locked && onAccept()), `${prefix}-accept-btn`, { ad: locked }),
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
      className="rw"
      onClick={(e) => stop(e)}
    >
      {props.spans.map((span, idx) => {
        if (!span.command) {
          return span.text.trim() ? <span key={idx} className="span-plain">{span.text}</span> : null;
        }
        const label = stripOuterBrackets(span.text);
        if (span.disabledReason) {
          return (
            <span key={idx} className="s-ds" aria-disabled="true" data-voronoi-disabled="true" onClick={(e) => stop(e)}>
              {label}（{span.disabledReason}）
            </span>
          );
        }
        const isDanger = Boolean(span.confirmSpec);
        const itemLocked = isDanger && locked;
        return bn(
          'ca-b is-pill',
          label,
          (e) =>
            stop(e, () => {
              if (itemLocked || !span.command) return;
              if (span.confirmSpec) setActiveConfirm({ spec: span.confirmSpec, command: span.command });
              else props.onExecuteCommand(span.command);
            }),
          isDanger ? `${prefix}-trigger-danger` : `${prefix}-trigger-safe-${idx}`,
          { k: idx, c: isDanger ? 'span-damage' : undefined, ad: itemLocked },
        );
      })}
    </div>
  );
}
