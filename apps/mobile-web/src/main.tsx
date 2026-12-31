import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { defaultPlatformAdapter } from './platform/storage.js';
import { loadWorldRegistry } from './platform/worldLoader.js';
import { createGameStore } from './store/gameStore.js';
import './styles/tokens.css';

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
      <div className="soft-card">
        <div className="span-damage gap-b">{err instanceof Error ? err.message : '载入失败，请刷新重试。'}</div>
        <button type="button" className="primary-ink-btn" data-testid="world-retry-btn" onClick={() => void mountWorldApp()}>
          点此重试
        </button>
      </div>,
    );
  }
}

void mountWorldApp();
