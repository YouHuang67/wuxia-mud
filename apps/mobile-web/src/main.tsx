import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { App } from './App.js';
import { defaultPlatformAdapter } from './platform/storage.js';
import { loadWorldRegistry } from './platform/worldLoader.js';
import { createGameStore } from './store/gameStore.js';
import './styles/tokens.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root container #root not found in index.html');
}

const root: Root = createRoot(rootEl);

function renderLoading() {
  root.render(
    <div className="app-shell" data-theme="paper" data-testid="world-loading-screen">
      <main className="overlay-sheet">正在展开安平江湖…</main>
    </div>,
  );
}

function renderLoadError(message: string) {
  root.render(
    <div className="app-shell" data-theme="paper" data-testid="world-error-screen">
      <main className="overlay-sheet">
        <div className="soft-card">
          <div className="span-damage" style={{ marginBottom: '8px' }}>
            {message}
          </div>
          <button
            type="button"
            className="primary-ink-btn"
            data-testid="world-retry-btn"
            onClick={() => void mountWorldApp()}
          >
            点此重试
          </button>
        </div>
      </main>
    </div>,
  );
}

async function mountWorldApp(): Promise<void> {
  renderLoading();
  try {
    const registry = await loadWorldRegistry();
    const store = createGameStore(defaultPlatformAdapter, registry);
    root.render(
      <StrictMode>
        <App store={store} />
      </StrictMode>,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : '载入世界数据失败，请检查网络或刷新重试。';
    renderLoadError(msg);
  }
}

void mountWorldApp();
