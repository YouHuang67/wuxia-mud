import { useEffect } from 'react';
import type React from 'react';
import type { ThemeId } from '../platform/storage.js';
import type { OverlayTab, QuickDrawerState } from '../store/gameStore.js';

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
  theme: ThemeId;
  showBottomTabs: boolean;
  activeOverlay: OverlayTab | null;
  quickDrawer: QuickDrawerState;
  onSelectTab: (tab: OverlayTab | null) => void;
  onCloseTopLayer: () => boolean;
  children: React.ReactNode;
}

export function AppViewportShell({
  theme,
  showBottomTabs,
  activeOverlay,
  quickDrawer,
  onSelectTab,
  onCloseTopLayer,
  children,
}: AppViewportShellProps): React.JSX.Element {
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

  const hasOpenLayer = activeOverlay !== null || quickDrawer !== null;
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
            return (
              <button
                key={testId}
                type="button"
                className={`chrome-action-btn${isActive ? ' is-active' : ''}`}
                style={{ flex: '1 1 0' }}
                data-testid={testId}
                onClick={() => onSelectTab(key !== null && isActive && activeOverlay === key ? null : key)}
              >
                {label}
              </button>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
