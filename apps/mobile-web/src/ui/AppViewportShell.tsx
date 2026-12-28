import React, { useEffect } from 'react';
import type { ThemeId } from '../platform/storage.js';
import type { OverlayTab, QuickDrawerState } from '../store/gameStore.js';

const THEME_META_COLOR: Record<ThemeId, string> = {
  paper: '#F6F2E9',
  night: '#141615',
  terminal: '#0F1310',
};

const MORE_GROUP_TABS = new Set<OverlayTab | null>([
  'more',
  'character',
  'map',
  'journal',
  'settings',
]);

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
  // Progressive 100vh -> 100dvh -> var(--app-vh) fallback for older Android WebViews
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const syncViewportHeight = () => {
      const h = window.visualViewport?.height ?? window.innerHeight;
      if (h > 0) {
        document.documentElement.style.setProperty('--app-vh', `${Math.round(h)}px`);
      }
    };
    syncViewportHeight();
    window.addEventListener('resize', syncViewportHeight);
    window.visualViewport?.addEventListener('resize', syncViewportHeight);
    return () => {
      window.removeEventListener('resize', syncViewportHeight);
      window.visualViewport?.removeEventListener('resize', syncViewportHeight);
    };
  }, []);

  // Sync theme attribute on <html> and <meta name="theme-color">
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', THEME_META_COLOR[theme]);
    }
  }, [theme]);

  // Single-sentinel History popstate interception for Android swipe-back / system Back button (M0-W3B-E-06)
  const hasOpenLayer = activeOverlay !== null || quickDrawer !== null;
  useEffect(() => {
    if (typeof window === 'undefined' || !hasOpenLayer) return;
    try {
      const curState = window.history.state as { wuxiaOverlayLayer?: boolean } | null;
      if (!curState?.wuxiaOverlayLayer) {
        window.history.pushState({ wuxiaOverlayLayer: true }, '');
      }
    } catch {
      // Ignore restricted History API environments
    }
  }, [hasOpenLayer]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const consumed = onCloseTopLayer();
        if (consumed) {
          e.preventDefault();
        }
      }
    };
    const handlePopState = () => {
      onCloseTopLayer();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [onCloseTopLayer]);

  const navItems: ReadonlyArray<{ key: OverlayTab | null; label: string; testId: string }> = [
    { key: null, label: '江湖', testId: 'tab-jianghu' },
    { key: 'skills', label: '武学', testId: 'tab-skills' },
    { key: 'inventory', label: '行囊', testId: 'tab-inventory' },
    { key: 'more', label: '更多', testId: 'tab-more' },
  ];

  return (
    <div
      className="app-shell"
      data-theme={theme}
      data-testid="app-viewport-shell"
    >
      {children}

      {showBottomTabs ? (
        <nav className="bottom-tab-nav" aria-label="主视图页签" data-testid="bottom-tab-nav">
          {navItems.map((item) => {
            const isActive =
              item.key === 'more'
                ? MORE_GROUP_TABS.has(activeOverlay)
                : activeOverlay === item.key;
            return (
              <button
                key={item.testId}
                type="button"
                className={`chrome-action-btn${isActive ? ' is-active' : ''}`}
                style={{ flex: '1 1 0' }}
                data-testid={item.testId}
                onClick={() =>
                  onSelectTab(
                    item.key !== null && isActive && activeOverlay === item.key ? null : item.key,
                  )
                }
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
