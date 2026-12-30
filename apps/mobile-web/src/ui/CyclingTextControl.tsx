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
  const lpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dbTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ value: T; index: number } | null>(null);
  const onCommitRef = useRef(onCommitDebounced);
  onCommitRef.current = onCommitDebounced;
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);

  const stopLp = () => {
    if (lpTimer.current !== null) {
      clearTimeout(lpTimer.current);
      lpTimer.current = null;
    }
  };

  useEffect(
    () => () => {
      stopLp();
      if (dbTimer.current !== null) clearTimeout(dbTimer.current);
      dbTimer.current = null;
      const p = pendingRef.current;
      pendingRef.current = null;
      if (p) onCommitRef.current?.(p.value, p.index);
    },
    [],
  );

  const currentIdx = Math.max(0, cappedOptions.findIndex((o) => o.value === currentValue));
  const currentOption = cappedOptions[currentIdx] ?? cappedOptions[0];

  const apply = (idx: number) => {
    const target = cappedOptions[idx];
    if (!target) return;
    onSelectImmediate(target.value, idx);
    if (!onCommitRef.current) return;
    pendingRef.current = { value: target.value, index: idx };
    if (dbTimer.current !== null) clearTimeout(dbTimer.current);
    dbTimer.current = setTimeout(() => {
      const p = pendingRef.current;
      pendingRef.current = null;
      dbTimer.current = null;
      if (p) onCommitRef.current?.(p.value, p.index);
    }, debounceMs);
  };

  const endPtr = () => {
    stopLp();
    startRef.current = null;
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
        startRef.current = { x: e.clientX, y: e.clientY };
        firedRef.current = false;
        stopLp();
        lpTimer.current = setTimeout(() => {
          firedRef.current = true;
          lpTimer.current = null;
          try {
            navigator?.vibrate?.(10);
          } catch {
            /* ignore */
          }
          apply(0);
        }, longPressMs);
      }}
      onPointerMove={(e) => {
        if (startRef.current && lpTimer.current !== null && Math.hypot(e.clientX - startRef.current.x, e.clientY - startRef.current.y) > MOVE_CANCEL_THRESHOLD_PX) {
          endPtr();
        }
      }}
      onPointerUp={endPtr}
      onPointerCancel={endPtr}
      onPointerLeave={endPtr}
      onContextMenu={(e) => {
        if (lpTimer.current !== null || firedRef.current) e.preventDefault();
      }}
      onClick={() => {
        if (disabled || cappedOptions.length === 0) return;
        if (firedRef.current) {
          firedRef.current = false;
          return;
        }
        apply(cappedOptions.length === 1 ? 0 : (currentIdx + 1) % cappedOptions.length);
      }}
    >
      {cleanPrefix ? `${cleanPrefix}${displayLabel}` : displayLabel}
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
  return (
    <button
      key={key}
      type="button"
      disabled={disabled}
      title={title}
      style={style}
      className={`chrome-action-btn is-pill${active ? ' is-active' : ''}${className ? ` ${className}` : ''}`}
      data-testid={testId}
      onClick={onClick}
    >
      {children}
    </button>
  );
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
