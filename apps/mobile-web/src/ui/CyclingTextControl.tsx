import { Fragment, useEffect, useRef } from 'react';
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
  className = 'ca-b',
  testId,
}: CyclingTextControlProps<T>): React.JSX.Element {
  const capped = options.slice(0, MAX_CYCLING_STEPS);
  const stRef = useRef<[
    ReturnType<typeof setTimeout> | null,
    ReturnType<typeof setTimeout> | null,
    readonly [T, number] | null,
    readonly [number, number] | null,
    boolean,
    typeof onCommitDebounced,
  ]>([null, null, null, null, false, onCommitDebounced]);
  stRef.current[5] = onCommitDebounced;

  const stopLp = () => {
    const s = stRef.current;
    if (s[0] !== null) {
      clearTimeout(s[0]);
      s[0] = null;
    }
  };

  const flush = () => {
    const s = stRef.current;
    const p = s[2];
    s[2] = s[1] = null;
    if (p) s[5]?.(p[0], p[1]);
  };

  useEffect(
    () => () => {
      stopLp();
      if (stRef.current[1] !== null) clearTimeout(stRef.current[1]);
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
    if (!s[5]) return;
    s[2] = [target.value, idx];
    if (s[1] !== null) clearTimeout(s[1]);
    s[1] = setTimeout(flush, debounceMs);
  };

  const endPtr = () => {
    stopLp();
    stRef.current[3] = null;
  };

  return (
    <button
      type="button"
      disabled={disabled}
      className={className}
      data-testid={testId}
      onPointerDown={(e) => {
        if (disabled || capped.length <= 1) return;
        const s = stRef.current;
        s[3] = [e.clientX, e.clientY];
        s[4] = false;
        stopLp();
        s[0] = setTimeout(() => {
          s[4] = true;
          s[0] = null;
          try { navigator?.vibrate?.(10); } catch { /* ignore */ }
          apply(0);
        }, longPressMs);
      }}
      onPointerMove={(e) => {
        const s = stRef.current;
        if (s[3] && s[0] !== null && Math.hypot(e.clientX - s[3][0], e.clientY - s[3][1]) > 10) endPtr();
      }}
      onPointerUp={endPtr}
      onPointerCancel={endPtr}
      onPointerLeave={endPtr}
      onContextMenu={(e) => {
        if (stRef.current[0] !== null || stRef.current[4]) e.preventDefault();
      }}
      onClick={() => {
        if (disabled || !capped.length) return;
        if (stRef.current[4]) {
          stRef.current[4] = false;
          return;
        }
        apply(capped.length === 1 ? 0 : (curIdx + 1) % capped.length);
      }}
    >
      {`${prefixLabel ? `${prefixLabel.replace(/[:：\s]+$/, '')} ` : ''}${curOpt ? curOpt.label : '-'}`}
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
export function dvkt(cls: string, key: React.Key, tid: string, ...ch: React.ReactNode[]): React.JSX.Element {
  return mkEl('div', cls, tid, key, ch);
}
export function mkOpts<T>(pairs: ReadonlyArray<readonly [string, T]>): ReadonlyArray<CyclingOption<T>> {
  return pairs.map(([label, value]) => ({ label, value }));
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
export function bdc(cls: string, ...ch: React.ReactNode[]): React.JSX.Element {
  return mkEl('strong', cls, undefined, undefined, ch);
}
export const jn = (parts: readonly (string | false | null | undefined)[], sep = ' · '): string => parts.filter(Boolean).join(sep);
export const trunc = (s: string, n: number): string => {
  const c = Array.from(s);
  return c.length > n ? `${c.slice(0, n - 1).join('')}…` : s;
};
export const fsStyle = (px: number, hidden?: boolean): React.CSSProperties => ({
  ['--font-size-body' as string]: `${px}px`,
  ...(hidden ? { display: 'none' } : {}),
});
export const rb = (...ch: React.ReactNode[]) => dv('rb', ...ch);
export const ir = (...ch: React.ReactNode[]) => dv('ir', ...ch);
export const rw = (...ch: React.ReactNode[]) => dv('rw', ...ch);
export const sc = (...ch: React.ReactNode[]) => dv('soft-card', ...ch);
export const sl = (...ch: React.ReactNode[]) => dv('sc-l', ...ch);
export const dm = (...ch: React.ReactNode[]) => dv('ds', ...ch);
export const sb = (...ch: React.ReactNode[]) => dv('sn', ...ch);
export const fr = (...ch: React.ReactNode[]) => jsxs(Fragment, { children: ch });

export interface BtnOpts {
  d?: boolean;
  a?: boolean;
  c?: string;
  k?: React.Key;
  t?: string;
  e?: boolean;
  p?: boolean;
  ad?: boolean;
  al?: string;
  s?: React.CSSProperties;
}

export function bn(
  base: string,
  children: React.ReactNode,
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void,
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
      'aria-pressed': o?.p,
      'aria-disabled': o?.ad ? 'true' : undefined,
      'aria-label': o?.al,
      className: `${base}${o?.a ? ' is-active' : ''}${o?.c ? ` ${o.c}` : ''}`,
      'data-testid': testId,
      onClick,
      children,
    },
    o?.k,
  );
}

export function ib(ch: React.ReactNode, fn: () => void, tid?: string, o?: BtnOpts): React.JSX.Element {
  return bn('ol-b', ch, fn, tid, o);
}
export function cb(ch: React.ReactNode, fn: () => void, tid?: string, o?: BtnOpts): React.JSX.Element {
  return bn('ca-b', ch, fn, tid, o);
}
export function pb(ch: React.ReactNode, fn: () => void, tid?: string, o?: BtnOpts): React.JSX.Element {
  return bn('ca-b is-pill', ch, fn, tid, o);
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
    <div role="group" aria-label={ariaLabel} className={`sgg${compact ? ' is-compact' : ''}`} data-testid={groupTestId}>
      {options.map((opt) => {
        const active = opt.value === currentValue;
        const v = String(opt.value);
        return bn('sgb', opt.label, () => { if (!active) onSelect(opt.value); }, `${itemTestIdPrefix}-${v}`, { k: v, a: active, p: active });
      })}
    </div>
  );
}
