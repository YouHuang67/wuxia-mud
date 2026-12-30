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
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCommitRef = useRef<{ value: T; index: number } | null>(null);
  const onCommitRef = useRef(onCommitDebounced);
  onCommitRef.current = onCommitDebounced;

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearLongPressTimer();
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (pendingCommitRef.current !== null) {
        const pending = pendingCommitRef.current;
        pendingCommitRef.current = null;
        onCommitRef.current?.(pending.value, pending.index);
      }
    };
  }, []);

  const currentIdx = Math.max(
    0,
    cappedOptions.findIndex((o) => o.value === currentValue),
  );
  const currentOption = cappedOptions[currentIdx] ?? cappedOptions[0];

  const applySelection = (idx: number) => {
    const target = cappedOptions[idx];
    if (!target) return;
    onSelectImmediate(target.value, idx);
    if (onCommitRef.current) {
      pendingCommitRef.current = { value: target.value, index: idx };
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        const pending = pendingCommitRef.current;
        pendingCommitRef.current = null;
        debounceTimerRef.current = null;
        if (pending) {
          onCommitRef.current?.(pending.value, pending.index);
        }
      }, debounceMs);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || cappedOptions.length <= 1) return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    longPressFiredRef.current = false;
    clearLongPressTimer();
    longPressTimerRef.current = setTimeout(() => {
      longPressFiredRef.current = true;
      longPressTimerRef.current = null;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(10);
        } catch {
          // Ignore unsupported vibration
        }
      }
      applySelection(0);
    }, longPressMs);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pointerStartRef.current || longPressTimerRef.current === null) return;
    const moved = Math.hypot(
      e.clientX - pointerStartRef.current.x,
      e.clientY - pointerStartRef.current.y,
    );
    if (moved > MOVE_CANCEL_THRESHOLD_PX) {
      clearLongPressTimer();
      pointerStartRef.current = null;
    }
  };

  const handlePointerEnd = () => {
    clearLongPressTimer();
    pointerStartRef.current = null;
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (longPressTimerRef.current !== null || longPressFiredRef.current) {
      e.preventDefault();
    }
  };

  const handleClick = () => {
    if (disabled || cappedOptions.length === 0) return;
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    if (cappedOptions.length === 1) {
      applySelection(0);
      return;
    }
    const nextIdx = (currentIdx + 1) % cappedOptions.length;
    applySelection(nextIdx);
  };

  const displayLabel = currentOption ? currentOption.label : '-';
  const cleanPrefix = prefixLabel ? `${prefixLabel.replace(/[:：\s]+$/, '')} ` : '';

  return (
    <button
      type="button"
      disabled={disabled}
      className={className}
      data-testid={testId}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerLeave={handlePointerEnd}
      onContextMenu={handleContextMenu}
      onClick={handleClick}
    >
      {cleanPrefix ? `${cleanPrefix}${displayLabel}` : displayLabel}
    </button>
  );
}

export function SegmentedControl<T extends string | number>({
  options,
  currentValue,
  onSelect,
  groupTestId,
  itemTestIdPrefix,
  ariaLabel,
  compact = false,
}: {
  options: readonly CyclingOption<T>[];
  currentValue: T;
  onSelect: (value: T) => void;
  groupTestId?: string;
  itemTestIdPrefix?: string;
  ariaLabel?: string;
  compact?: boolean;
}): React.JSX.Element {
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
            data-testid={itemTestIdPrefix ? `${itemTestIdPrefix}-${String(opt.value)}` : undefined}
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
