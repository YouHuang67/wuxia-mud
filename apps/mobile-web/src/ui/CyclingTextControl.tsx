import { useEffect, useRef } from 'react';
import type React from 'react';
import { jsx, jsxs } from 'react/jsx-runtime';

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
  const capped = options.slice(0, MAX_CYCLING_STEPS);
  const stRef = useRef<{
    lp: ReturnType<typeof setTimeout> | null;
    db: ReturnType<typeof setTimeout> | null;
    p: readonly [T, number] | null;
    xy: readonly [number, number] | null;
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

  const flush = () => {
    const s = stRef.current;
    const p = s.p;
    s.p = s.db = null;
    if (p) s.cb?.(p[0], p[1]);
  };

  useEffect(
    () => () => {
      stopLp();
      if (stRef.current.db !== null) clearTimeout(stRef.current.db);
      flush();
    },
    [],
  );

  const curIdx = Math.max(0, capped.findIndex((o) => o.value === currentValue));
  const curOpt = capped[curIdx] ?? capped[0];

  const apply = (idx: number) => {
    const target = capped[idx];
    if (!target) return;
    onSelectImmediate(target.value, idx);
    const s = stRef.current;
    if (!s.cb) return;
    s.p = [target.value, idx];
    if (s.db !== null) clearTimeout(s.db);
    s.db = setTimeout(flush, debounceMs);
  };

  const endPtr = () => {
    stopLp();
    stRef.current.xy = null;
  };

  const label = curOpt ? curOpt.label : '-';
  const prefix = prefixLabel ? `${prefixLabel.replace(/[:：\s]+$/, '')} ` : '';

  return (
    <button
      type="button"
      disabled={disabled}
      className={className}
      data-testid={testId}
      onPointerDown={(e) => {
        if (disabled || capped.length <= 1) return;
        const s = stRef.current;
        s.xy = [e.clientX, e.clientY];
        s.fired = false;
        stopLp();
        s.lp = setTimeout(() => {
          s.fired = true;
          s.lp = null;
          try { navigator?.vibrate?.(10); } catch { /* ignore */ }
          apply(0);
        }, longPressMs);
      }}
      onPointerMove={(e) => {
        const s = stRef.current;
        if (s.xy && s.lp !== null && Math.hypot(e.clientX - s.xy[0], e.clientY - s.xy[1]) > 10) endPtr();
      }}
      onPointerUp={endPtr}
      onPointerCancel={endPtr}
      onPointerLeave={endPtr}
      onContextMenu={(e) => {
        if (stRef.current.lp !== null || stRef.current.fired) e.preventDefault();
      }}
      onClick={() => {
        if (disabled || !capped.length) return;
        if (stRef.current.fired) {
          stRef.current.fired = false;
          return;
        }
        apply(capped.length === 1 ? 0 : (curIdx + 1) % capped.length);
      }}
    >
      {prefix ? `${prefix}${label}` : label}
    </button>
  );
}

function mkEl(
  tag: 'div' | 'span' | 'strong',
  className: string,
  tid: string | undefined,
  key: React.Key | undefined,
  ch: React.ReactNode[],
): React.JSX.Element {
  return (ch.length > 1 ? jsxs : jsx)(
    tag,
    { className: className || undefined, 'data-testid': tid, children: ch.length === 1 ? ch[0] : ch },
    key,
  );
}

export function dv(cls: string, ...ch: React.ReactNode[]): React.JSX.Element {
  return mkEl('div', cls, undefined, undefined, ch);
}
export function dvt(cls: string, tid: string, ...ch: React.ReactNode[]): React.JSX.Element {
  return mkEl('div', cls, tid, undefined, ch);
}
export function dvk(cls: string, key: React.Key, ...ch: React.ReactNode[]): React.JSX.Element {
  return mkEl('div', cls, undefined, key, ch);
}
export function sn(cls: string, ...ch: React.ReactNode[]): React.JSX.Element {
  return mkEl('span', cls, undefined, undefined, ch);
}
export function snt(cls: string, tid: string, ...ch: React.ReactNode[]): React.JSX.Element {
  return mkEl('span', cls, tid, undefined, ch);
}
export function bd(...ch: React.ReactNode[]): React.JSX.Element {
  return mkEl('strong', '', undefined, undefined, ch);
}

export interface BtnOpts {
  d?: boolean;
  a?: boolean;
  c?: string;
  k?: React.Key;
  t?: string;
  e?: boolean;
  s?: React.CSSProperties;
}

function mkBtn(
  base: string,
  children: React.ReactNode,
  onClick: () => void,
  testId?: string,
  o?: BtnOpts,
): React.JSX.Element {
  return jsx(
    'button',
    {
      type: 'button',
      disabled: o?.d,
      title: o?.t,
      style: o?.s,
      'aria-expanded': o?.e,
      className: `${base}${o?.a ? ' is-active' : ''}${o?.c ? ` ${o.c}` : ''}`,
      'data-testid': testId,
      onClick,
      children,
    },
    o?.k,
  );
}

export function ib(ch: React.ReactNode, fn: () => void, tid?: string, o?: BtnOpts): React.JSX.Element {
  return mkBtn('overlay-inline-btn', ch, fn, tid, o);
}
export function cb(ch: React.ReactNode, fn: () => void, tid?: string, o?: BtnOpts): React.JSX.Element {
  return mkBtn('chrome-action-btn', ch, fn, tid, o);
}
export function pb(ch: React.ReactNode, fn: () => void, tid?: string, o?: BtnOpts): React.JSX.Element {
  return mkBtn('chrome-action-btn is-pill', ch, fn, tid, o);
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
    <div role="group" aria-label={ariaLabel} className={`seg-group${compact ? ' is-compact' : ''}`} data-testid={groupTestId}>
      {options.map((opt) => {
        const active = opt.value === currentValue;
        return (
          <button
            key={String(opt.value)}
            type="button"
            aria-pressed={active}
            className={`seg-btn${active ? ' is-active' : ''}`}
            data-testid={`${itemTestIdPrefix}-${String(opt.value)}`}
            onClick={() => { if (!active) onSelect(opt.value); }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
