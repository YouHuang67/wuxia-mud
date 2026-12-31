import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { defaultPlatformAdapter } from './platform/storage.js';
import { loadWorldRegistry } from './platform/worldLoader.js';
import { createGameStore } from './store/gameStore.js';
import './styles/tokens.css';
import { bn, dv } from './ui/CyclingTextControl.js';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('#root not found');
const root = createRoot(rootEl);

const showShell = (tid: string, body: React.ReactNode) =>
  root.render(
    <div className="app-shell" data-theme="paper" data-testid={tid}>
      <main className="overlay-sheet">{body}</main>
    </div>,
  );

async function mountWorldApp(): Promise<void> {
  showShell('world-loading-screen', '正在展开安平江湖…');
  try {
    const store = createGameStore(defaultPlatformAdapter, await loadWorldRegistry());
    root.render(<StrictMode><App store={store} /></StrictMode>);
  } catch (err) {
    showShell(
      'world-error-screen',
      dv(
        'soft-card',
        dv('span-damage gap-b', err instanceof Error ? err.message : '载入失败，请刷新重试。'),
        bn('pi-b', '点此重试', () => void mountWorldApp(), 'world-retry-btn'),
      ),
    );
  }
}

void mountWorldApp();
