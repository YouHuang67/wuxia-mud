import { useEffect, useRef } from 'react';
import type React from 'react';

export interface CyclingOption<T> {
  readonly label: string;
  readonly value: T;
}

export interface CyclingTextControlProps<T> {
  prefixLabel?: string;
  options: readonly CyclingOption<T>[];
  currentValue: T;
  onSelectImmediate: (nextValue: T, nextIndex: number) => void;
  onCommitDebounced?: (committedValue: T, committedIndex: number) => void;
  debounceMs?: number;
  longPressMs?: number;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

export const MAX_CYCLING_STEPS = 4;
const MOVE_CANCEL_THRESHOLD_PX = 10;

/**
 * Pure-text in-place cycling control (PT-E1-04 #2 & M0-W3B-E-07):
 * 1. Hard-capped at <= 4 steps.
 * 2. Long-press 400ms resets straight back to safe index 0; cancels if finger drags > 10px; suppresses contextmenu.
 * 3. Immediate store update + 300ms debounced persistence commit (flushed cleanly on unmount).
 */
export function CyclingTextControl<T>({
  prefixLabel,
  options,
  currentValue,
  onSelectImmediate,
  onCommitDebounced,
  debounceMs = 300,
  longPressMs = 400,
  disabled = false,
  className = 'chrome-action-btn',
  testId,
}: CyclingTextControlProps<T>): React.JSX.Element {
  const cappedOptions = options.slice(0, MAX_CYCLING_STEPS);
  const stRef = useRef<{
    lp: ReturnType<typeof setTimeout> | null;
    db: ReturnType<typeof setTimeout> | null;
    p: { value: T; index: number } | null;
    xy: { x: number; y: number } | null;
    fired: boolean;
    cb: typeof onCommitDebounced;
  }>({ lp: null, db: null, p: null, xy: null, fired: false, cb: onCommitDebounced });
  stRef.current.cb = onCommitDebounced;

  const stopLp = () => {
    const s = stRef.current;
    if (s.lp !== null) {
      clearTimeout(s.lp);
      s.lp = null;
    }
  };

  useEffect(
    () => () => {
      const s = stRef.current;
      stopLp();
      if (s.db !== null) clearTimeout(s.db);
      s.db = null;
      const p = s.p;
      s.p = null;
      if (p) s.cb?.(p.value, p.index);
    },
    [],
  );

  const currentIdx = Math.max(0, cappedOptions.findIndex((o) => o.value === currentValue));
  const currentOption = cappedOptions[currentIdx] ?? cappedOptions[0];

  const apply = (idx: number) => {
    const target = cappedOptions[idx];
    if (!target) return;
    onSelectImmediate(target.value, idx);
    const s = stRef.current;
    if (!s.cb) return;
    s.p = { value: target.value, index: idx };
    if (s.db !== null) clearTimeout(s.db);
    s.db = setTimeout(() => {
      const p = s.p;
      s.p = null;
      s.db = null;
      if (p) s.cb?.(p.value, p.index);
    }, debounceMs);
  };

  const endPtr = () => {
    stopLp();
    stRef.current.xy = null;
  };

  const displayLabel = currentOption ? currentOption.label : '-';
  const cleanPrefix = prefixLabel ? `${prefixLabel.replace(/[:：\s]+$/, '')} ` : '';

  return (
    <button
      type="button"
      disabled={disabled}
      className={className}
      data-testid={testId}
      onPointerDown={(e) => {
        if (disabled || cappedOptions.length <= 1) return;
        const s = stRef.current;
        s.xy = { x: e.clientX, y: e.clientY };
        s.fired = false;
        stopLp();
        s.lp = setTimeout(() => {
          s.fired = true;
          s.lp = null;
          try {
            navigator?.vibrate?.(10);
          } catch {
            /* ignore */
          }
          apply(0);
        }, longPressMs);
      }}
      onPointerMove={(e) => {
        const s = stRef.current;
        if (s.xy && s.lp !== null && Math.hypot(e.clientX - s.xy.x, e.clientY - s.xy.y) > MOVE_CANCEL_THRESHOLD_PX) {
          endPtr();
        }
      }}
      onPointerUp={endPtr}
      onPointerCancel={endPtr}
      onPointerLeave={endPtr}
      onContextMenu={(e) => {
        if (stRef.current.lp !== null || stRef.current.fired) e.preventDefault();
      }}
      onClick={() => {
        if (disabled || cappedOptions.length === 0) return;
        if (stRef.current.fired) {
          stRef.current.fired = false;
          return;
        }
        apply(cappedOptions.length === 1 ? 0 : (currentIdx + 1) % cappedOptions.length);
      }}
    >
      {cleanPrefix ? `${cleanPrefix}${displayLabel}` : displayLabel}
    </button>
  );
}

export function dv(
  className: string,
  children: React.ReactNode,
  testId?: string,
  key?: React.Key,
  style?: React.CSSProperties,
): React.JSX.Element {
  return (
    <div key={key} className={className} data-testid={testId} style={style}>
      {children}
    </div>
  );
}

export function cb(
  children: React.ReactNode,
  onClick: () => void,
  testId?: string,
  disabled?: boolean,
  active?: boolean,
  className?: string,
  ariaExpanded?: boolean,
  key?: React.Key,
  title?: string,
  style?: React.CSSProperties,
): React.JSX.Element {
  return (
    <button
      key={key}
      type="button"
      disabled={disabled}
      title={title}
      style={style}
      aria-expanded={ariaExpanded}
      className={`chrome-action-btn${active ? ' is-active' : ''}${className ? ` ${className}` : ''}`}
      data-testid={testId}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function pb(
  children: React.ReactNode,
  onClick: () => void,
  testId?: string,
  disabled?: boolean,
  active?: boolean,
  title?: string,
  className?: string,
  key?: React.Key,
  style?: React.CSSProperties,
): React.JSX.Element {
  return cb(children, onClick, testId, disabled, active, className ? `is-pill ${className}` : 'is-pill', undefined, key, title, style);
}

export function seg<T extends string | number>(
  options: readonly CyclingOption<T>[],
  currentValue: T,
  onSelect: (value: T) => void,
  itemTestIdPrefix: string,
  ariaLabel: string,
  compact = false,
  groupTestId = `${itemTestIdPrefix}-group`,
): React.JSX.Element {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`seg-group${compact ? ' is-compact' : ''}`}
      data-testid={groupTestId}
    >
      {options.map((opt) => {
        const active = opt.value === currentValue;
        return (
          <button
            key={String(opt.value)}
            type="button"
            aria-pressed={active}
            className={`seg-btn${active ? ' is-active' : ''}`}
            data-testid={`${itemTestIdPrefix}-${String(opt.value)}`}
            onClick={() => {
              if (!active) onSelect(opt.value);
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
