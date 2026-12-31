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

export function AppViewportShell({
  s,
  tabs,
  ov,
  open,
  onEsc,
  children,
}: AppViewportShellProps): React.JSX.Element {
  const theme = s.prefs.theme;
  const closeRef = useRef(onEsc);
  closeRef.current = onEsc;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const syncVh = () => {
      const h = window.visualViewport?.height ?? window.innerHeight;
      if (h > 0) document.documentElement.style.setProperty('--app-vh', `${Math.round(h)}px`);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && closeRef.current()) e.preventDefault(); };
    const onPop = () => { closeRef.current(); };
    syncVh();
    window.addEventListener('resize', syncVh);
    window.visualViewport?.addEventListener('resize', syncVh);
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('resize', syncVh);
      window.visualViewport?.removeEventListener('resize', syncVh);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPop);
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_META_COLOR[theme]);
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined' || !open) return;
    try {
      if (!(window.history.state as { wuxiaOverlayLayer?: boolean } | null)?.wuxiaOverlayLayer) {
        window.history.pushState({ wuxiaOverlayLayer: true }, '');
      }
    } catch { /* ignore */ }
  }, [open]);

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
