import { useEffect, useRef } from 'react';
import type React from 'react';
import type { ThemeId } from '../platform/storage.js';
import type { GameStoreState, OverlayTab } from '../store/gameStore.js';
import { cb } from './CyclingTextControl.js';

const THEME_META_COLOR: Record<ThemeId, string> = {
  paper: '#F6F2E9',
  night: '#141615',
  terminal: '#0F1310',
};

export const SUB_TABS_UNDER_MORE = new Set<OverlayTab | null>(['map', 'journal', 'help', 'settings']);

const NAV_ITEMS: ReadonlyArray<readonly [OverlayTab | null, string, string]> = [
  [null, '江湖', 'tab-jianghu'],
  ['character', '人物', 'tab-character'],
  ['skills', '武学', 'tab-skills'],
  ['inventory', '行囊', 'tab-inventory'],
  ['more', '更多', 'tab-more'],
];

export interface AppViewportShellProps {
  s: GameStoreState;
  tabs: boolean;
  ov: OverlayTab | null;
  open: boolean;
  onEsc: () => boolean;
  children: React.ReactNode;
}

let pendingSelfBacks = 0;
let swallowedPopEvent: Event | null = null;
let selfBackTimer: ReturnType<typeof setTimeout> | null = null;

function clrSelfBackTimer() {
  if (selfBackTimer !== null) {
    clearTimeout(selfBackTimer);
    selfBackTimer = null;
  }
}

export function useOverlayBackLayer(open: boolean, onBack: () => boolean, dep?: unknown): void {
  const closeRef = useRef(onBack);
  closeRef.current = onBack;
  const openRef = useRef(false);
  const fromPopRef = useRef(false);
  const hasLayer = () => Boolean((window.history.state as { wuxiaOverlayLayer?: boolean } | null)?.wuxiaOverlayLayer);
  const pushLayer = () => {
    try {
      if (!hasLayer()) {
        pendingSelfBacks = 0;
        clrSelfBackTimer();
        window.history.pushState({ wuxiaOverlayLayer: true }, '');
      }
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && openRef.current && closeRef.current()) e.preventDefault(); };
    const onPop = (e: PopStateEvent) => {
      if (swallowedPopEvent === e) {
        if (openRef.current) pushLayer();
        return;
      }
      if (pendingSelfBacks > 0) {
        pendingSelfBacks -= 1;
        if (!pendingSelfBacks) clrSelfBackTimer();
        swallowedPopEvent = e;
        if (openRef.current) pushLayer();
        return;
      }
      if (!openRef.current) return;
      fromPopRef.current = true;
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPop);
    return () => {
      openRef.current = false;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPop);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const wasOpen = openRef.current;
    openRef.current = open;
    const fromPop = fromPopRef.current;
    fromPopRef.current = false;
    if (open) pushLayer();
    else if (wasOpen && !fromPop && hasLayer()) {
      pendingSelfBacks += 1;
      clrSelfBackTimer();
      selfBackTimer = setTimeout(() => { pendingSelfBacks = 0; selfBackTimer = null; }, 500);
      try { window.history.back(); } catch { pendingSelfBacks = Math.max(0, pendingSelfBacks - 1); }
    }
  }, [open, dep]);
}

export function AppViewportShell({
  s,
  tabs,
  ov,
  open,
  onEsc,
  children,
}: AppViewportShellProps): React.JSX.Element {
  const theme = s.prefs.theme;
  useOverlayBackLayer(open, onEsc, ov);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const syncVh = () => {
      const h = window.visualViewport?.height ?? window.innerHeight;
      if (h > 0) document.documentElement.style.setProperty('--app-vh', `${Math.round(h)}px`);
    };
    syncVh();
    window.addEventListener('resize', syncVh);
    window.visualViewport?.addEventListener('resize', syncVh);
    return () => {
      window.removeEventListener('resize', syncVh);
      window.visualViewport?.removeEventListener('resize', syncVh);
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_META_COLOR[theme]);
  }, [theme]);

  return (
    <div className="ash" data-theme={theme} data-testid="app-viewport-shell">
      {children}
      {tabs ? (
        <nav className="btn" aria-label="主视图页签" data-testid="bottom-tab-nav">
          {NAV_ITEMS.map(([key, label, testId]) => {
            const isActive =
              key === 'more' ? ov === 'more' || SUB_TABS_UNDER_MORE.has(ov) : ov === key;
            return cb(label, () => s.setActiveOverlay(key !== null && isActive && ov === key ? null : key), testId, { a: isActive, k: testId });
          })}
        </nav>
      ) : null}
    </div>
  );
}
