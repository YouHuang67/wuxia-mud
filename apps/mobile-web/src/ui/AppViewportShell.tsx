import { useEffect } from 'react';
import type React from 'react';
import type { ThemeId } from '../platform/storage.js';
import type { GameStoreState, OverlayTab } from '../store/gameStore.js';
import { cb } from './CyclingTextControl.js';

const THEME_META_COLOR: Record<ThemeId, string> = {
  paper: '#F6F2E9',
  night: '#141615',
  terminal: '#0F1310',
};

const MORE_GROUP_TABS = new Set<OverlayTab | null>([
  'more',
  'map',
  'journal',
  'help',
  'settings',
]);

const NAV_ITEMS: ReadonlyArray<readonly [OverlayTab | null, string, string]> = [
  [null, '江湖', 'tab-jianghu'],
  ['character', '人物', 'tab-character'],
  ['skills', '武学', 'tab-skills'],
  ['inventory', '行囊', 'tab-inventory'],
  ['more', '更多', 'tab-more'],
];

export interface AppViewportShellProps {
  s: GameStoreState;
  showBottomTabs: boolean;
  activeOverlay: OverlayTab | null;
  isPlaying: boolean;
  onCloseTopLayer: () => boolean;
  children: React.ReactNode;
}

export function AppViewportShell({
  s,
  showBottomTabs,
  activeOverlay,
  isPlaying,
  onCloseTopLayer,
  children,
}: AppViewportShellProps): React.JSX.Element {
  const theme = s.prefs.theme;
  const hasOpenLayer = activeOverlay !== null || (isPlaying && s.quickDrawer !== null);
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

  useEffect(() => {
    if (typeof window === 'undefined' || !hasOpenLayer) return;
    try {
      const cur = window.history.state as { wuxiaOverlayLayer?: boolean } | null;
      if (!cur?.wuxiaOverlayLayer) window.history.pushState({ wuxiaOverlayLayer: true }, '');
    } catch {
      // Ignore restricted History API
    }
  }, [hasOpenLayer]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onCloseTopLayer()) e.preventDefault();
    };
    const onPop = () => {
      onCloseTopLayer();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPop);
    };
  }, [onCloseTopLayer]);

  return (
    <div className="app-shell" data-theme={theme} data-testid="app-viewport-shell">
      {children}
      {showBottomTabs ? (
        <nav className="bottom-tab-nav" aria-label="主视图页签" data-testid="bottom-tab-nav">
          {NAV_ITEMS.map(([key, label, testId]) => {
            const isActive = key === 'more' ? MORE_GROUP_TABS.has(activeOverlay) : activeOverlay === key;
            return cb(
              label,
              () => s.setActiveOverlay(key !== null && isActive && activeOverlay === key ? null : key),
              testId,
              false,
              isActive,
              undefined,
              undefined,
              testId,
              undefined,
              { flex: '1 1 0' },
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
