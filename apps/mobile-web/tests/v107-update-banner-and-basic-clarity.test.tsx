import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import {
  LAST_SEEN_VERSION_STORAGE_KEY,
  consumeJustUpdatedVersion,
  ensureControllerWatcher,
  getPendingUpdateResult,
  probeAppUpdateInBackground,
  subscribePendingUpdate,
} from '../src/platform/updateCheck.js';
import { createGameStore } from '../src/store/gameStore.js';
import { renderTextSpan } from '../src/ui/TextSpanButton.js';

const WUXIA_WORLD_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/wuxia-world.bundle.json',
);

function loadRegistry(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(WUXIA_WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(raw);
}

class MockEventTarget {
  readonly listeners = new Map<string, Set<EventListener>>();

  addEventListener(type: string, listener: EventListener): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: EventListener): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string): void {
    for (const fn of [...(this.listeners.get(type) ?? [])]) {
      fn(new Event(type));
    }
  }

  listenerCount(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }
}

class MockServiceWorker extends MockEventTarget {
  state: ServiceWorkerState;
  constructor(initialState: ServiceWorkerState = 'installing') {
    super();
    this.state = initialState;
  }
}

class MockRegistration extends MockEventTarget {
  installing: MockServiceWorker | null = null;
  waiting: MockServiceWorker | null = null;
  active: MockServiceWorker | null = null;
  updateImpl: () => Promise<void> = async () => {};

  update(): Promise<void> {
    return this.updateImpl();
  }
}

class MockServiceWorkerContainer extends MockEventTarget {
  controller: MockServiceWorker | null = null;
  reg: MockRegistration | undefined;

  constructor(reg?: MockRegistration, controller: MockServiceWorker | null = null) {
    super();
    this.reg = reg;
    this.controller = controller;
  }

  async getRegistration(): Promise<MockRegistration | undefined> {
    return this.reg;
  }
}

const origSwDescriptor = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');
const origOnlineDescriptor = Object.getOwnPropertyDescriptor(navigator, 'onLine');
const origVisDescriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');

function setMockServiceWorker(value: unknown): void {
  Object.defineProperty(navigator, 'serviceWorker', {
    value,
    configurable: true,
    writable: true,
  });
}

function setMockOnline(value: boolean): void {
  Object.defineProperty(navigator, 'onLine', {
    value,
    configurable: true,
    writable: true,
  });
}

function setMockVisibility(value: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', {
    value,
    configurable: true,
    writable: true,
  });
}

function walkTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsFiles(full));
    else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.removeItem(LAST_SEEN_VERSION_STORAGE_KEY);
  delete (globalThis as { Capacitor?: unknown }).Capacitor;
  if (origSwDescriptor) {
    Object.defineProperty(navigator, 'serviceWorker', origSwDescriptor);
  } else {
    Reflect.deleteProperty(navigator, 'serviceWorker');
  }
  ensureControllerWatcher();
  if (origOnlineDescriptor) {
    Object.defineProperty(navigator, 'onLine', origOnlineDescriptor);
  } else {
    setMockOnline(true);
  }
  if (origVisDescriptor) {
    Object.defineProperty(document, 'visibilityState', origVisDescriptor);
  } else {
    Reflect.deleteProperty(document, 'visibilityState');
  }
});

describe('v1.0.7 Wave 1: Proactive SW update probe, banner, safe save flush & basic-skill clarity', () => {
  it('supports subscribePendingUpdate, throttled/guarded probeAppUpdateInBackground, and cold-install protection', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-31T08:00:00Z'));

    // 1) Safely skips when no SW, Capacitor native shell, or offline (without consuming throttle)
    setMockServiceWorker(undefined);
    await probeAppUpdateInBackground();
    expect(getPendingUpdateResult()).toBeNull();

    const activeWorker = new MockServiceWorker('activated');
    const reg = new MockRegistration();
    reg.active = activeWorker;
    const updateSpy = vi.fn(async () => {});
    reg.updateImpl = updateSpy;
    const sw = new MockServiceWorkerContainer(reg, activeWorker);
    setMockServiceWorker(sw);

    (globalThis as { Capacitor?: { isNativePlatform: () => boolean } }).Capacitor = {
      isNativePlatform: () => true,
    };
    await probeAppUpdateInBackground();
    expect(updateSpy).not.toHaveBeenCalled();
    delete (globalThis as { Capacitor?: unknown }).Capacitor;

    setMockOnline(false);
    await probeAppUpdateInBackground();
    expect(updateSpy).not.toHaveBeenCalled();
    setMockOnline(true);

    // 2) Runs online probe, throttles repeat calls within 30s, allows probe again at >= 30s
    await probeAppUpdateInBackground();
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(reg.listenerCount('updatefound')).toBe(0);

    vi.advanceTimersByTime(15_000);
    await probeAppUpdateInBackground();
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // At 30s, probe runs again and catches updatefound -> installing -> installed -> notifies subscribers
    const onPending = vi.fn();
    const unsub = subscribePendingUpdate(onPending);
    const incomingWorker = new MockServiceWorker('installing');
    reg.updateImpl = async () => {
      reg.installing = incomingWorker;
      reg.dispatch('updatefound');
    };
    vi.advanceTimersByTime(15_000);
    await probeAppUpdateInBackground();
    expect(reg.listenerCount('updatefound')).toBe(0);
    expect(incomingWorker.listenerCount('statechange')).toBe(1);
    expect(onPending).not.toHaveBeenCalled();

    incomingWorker.state = 'installed';
    incomingWorker.dispatch('statechange');
    expect(onPending).toHaveBeenCalledTimes(1);
    expect(getPendingUpdateResult()?.status).toBe('ready');
    expect(incomingWorker.listenerCount('statechange')).toBe(0);
    unsub();

    // 3) Cold first SW install (no controller and no active worker) must NOT false-positive ready
    const coldReg = new MockRegistration();
    const coldWorker = new MockServiceWorker('installing');
    coldReg.installing = coldWorker;
    const coldUpdateSpy = vi.fn(async () => {});
    coldReg.updateImpl = coldUpdateSpy;
    const coldSw = new MockServiceWorkerContainer(coldReg, null);
    setMockServiceWorker(coldSw);
    ensureControllerWatcher(coldSw as unknown as ServiceWorkerContainer);

    await probeAppUpdateInBackground();
    expect(coldUpdateSpy).not.toHaveBeenCalled();
    coldWorker.state = 'installed';
    coldWorker.dispatch('statechange');
    expect(getPendingUpdateResult()).toBeNull();

    // 4) Waiting SW notifies subscribers immediately without calling reg.update()
    const waitReg = new MockRegistration();
    waitReg.waiting = new MockServiceWorker('installed');
    const waitUpdateSpy = vi.fn(async () => {});
    waitReg.updateImpl = waitUpdateSpy;
    const waitSw = new MockServiceWorkerContainer(waitReg, null);
    setMockServiceWorker(waitSw);
    ensureControllerWatcher(waitSw as unknown as ServiceWorkerContainer);

    const onWaitPending = vi.fn();
    const unsubWait = subscribePendingUpdate(onWaitPending);
    await probeAppUpdateInBackground();
    expect(waitUpdateSpy).not.toHaveBeenCalled();
    expect(onWaitPending).toHaveBeenCalledTimes(1);
    expect(getPendingUpdateResult()?.status).toBe('ready');
    unsubWait();
  });

  it('consumeJustUpdatedVersion stays silent on first/same visit, returns prev once on upgrade, and handles storage errors', () => {
    localStorage.removeItem(LAST_SEEN_VERSION_STORAGE_KEY);
    // First visit: writes version silently and returns null
    expect(consumeJustUpdatedVersion('1.0.6')).toBeNull();
    expect(localStorage.getItem(LAST_SEEN_VERSION_STORAGE_KEY)).toBe('1.0.6');

    // Same version: returns null
    expect(consumeJustUpdatedVersion('1.0.6')).toBeNull();

    // Cross-version upgrade: returns old version once and updates stored version
    expect(consumeJustUpdatedVersion('1.0.7')).toBe('1.0.6');
    expect(localStorage.getItem(LAST_SEEN_VERSION_STORAGE_KEY)).toBe('1.0.7');
    expect(consumeJustUpdatedVersion('1.0.7')).toBeNull();

    // Private-mode storage exception fallback
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(consumeJustUpdatedVersion('1.0.8')).toBeNull();
  });

  it('renders AppUpdateBanner on login & game screens, degrades gently in combat, flushes pending save before reload, and supports dismiss', async () => {
    vi.stubGlobal('__APP_VERSION__', '1.0.7');
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v107_banner_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const oldCtrl = new MockServiceWorker('activated');
    const swReg = new MockRegistration();
    swReg.active = oldCtrl;
    const sw = new MockServiceWorkerContainer(swReg, oldCtrl);
    setMockServiceWorker(sw);
    setMockOnline(true);
    ensureControllerWatcher(sw as unknown as ServiceWorkerContainer);

    const reloadSpy = vi.fn();
    render(<App store={store} onReloadApp={reloadSpy} />);

    // Normal state: 0px placeholder (no banner)
    expect(screen.queryByTestId('app-update-banner')).not.toBeInTheDocument();

    // Background controllerchange while on login screen lights up BOTH AppUpdateBanner AND VersionUpdateBar!
    await act(async () => {
      sw.controller = new MockServiceWorker('activated');
      sw.dispatch('controllerchange');
    });

    const loginBanner = screen.getByTestId('app-update-banner');
    expect(loginBanner).toHaveTextContent('新版本已下载完成');
    expect(screen.getByTestId('banner-reload-update-btn')).toBeInTheDocument();
    expect(screen.getByTestId('banner-dismiss-update-btn')).toBeInTheDocument();
    expect(screen.getByTestId('apply-update-btn')).toBeInTheDocument();
    expect(reloadSpy).not.toHaveBeenCalled();

    // Start game -> banner stays visible on playing screen
    await act(async () => {
      await store.getState().startNewGame({
        name: '青衫客',
        gender: 0,
        innate: { str: 20, agi: 20, int: 20, bon: 20 },
        seed: 10701,
      });
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });
    expect(screen.getByTestId('app-update-banner')).toHaveTextContent('新版本已下载完成');

    // Enter combat -> banner degrades gently (no reload button to disrupt combat!)
    act(() => {
      store.getState().dispatchCommand({ type: 'TELEPORT', targetNodeId: 'anping_wuguan' });
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });
    expect(screen.getByTestId('app-update-banner')).toHaveTextContent('新版已就绪，战后可刷新');
    expect(screen.queryByTestId('banner-reload-update-btn')).not.toBeInTheDocument();
    expect(screen.getByTestId('banner-dismiss-update-btn')).toBeInTheDocument();

    // Exit combat -> restores actionable [立即刷新] button
    act(() => {
      store.getState().dispatchCommand({ type: 'COMBAT_FLEE' });
    });
    await act(async () => {
      await store.getState().flushPendingSaveNow();
    });
    expect(screen.getByTestId('app-update-banner')).toHaveTextContent('新版本已下载完成');
    expect(screen.getByTestId('banner-reload-update-btn')).toBeInTheDocument();

    // Queue a debounced save + block adapter.saveSlot once until we resolve -> reload MUST wait for flush & persist state!
    let resolveSave: (() => void) | null = null;
    const origSaveSlot = adapter.saveSlot.bind(adapter);
    const saveSpy = vi.spyOn(adapter, 'saveSlot').mockImplementationOnce(async (...args) => {
      await new Promise<void>((resolve) => {
        resolveSave = resolve;
      });
      return origSaveSlot(...args);
    });

    act(() => {
      store.getState().dispatchCommand({ type: 'SET_CONFIG', patch: { briefMode: 'always_full' } }, { debounceSave: true });
    });
    expect(saveSpy).not.toHaveBeenCalled();

    // Double-click [立即刷新] -> starts immediate flush, does NOT reload yet, deduplicates second click
    fireEvent.click(screen.getByTestId('banner-reload-update-btn'));
    fireEvent.click(screen.getByTestId('banner-reload-update-btn'));
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledTimes(1);
    });
    expect(reloadSpy).not.toHaveBeenCalled();

    // Finish flushing save -> reload fires exactly once and saved slot has briefMode='always_full'
    await act(async () => {
      resolveSave?.();
      await Promise.resolve();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(reloadSpy).toHaveBeenCalledTimes(1);
    });
    const loaded = await adapter.loadSlot('auto');
    expect(loaded.status === 'ok' && loaded.envelope.state.config.briefMode).toBe('always_full');

    // Clicking [稍后] dismisses banner cleanly
    fireEvent.click(screen.getByTestId('banner-dismiss-update-btn'));
    expect(screen.queryByTestId('app-update-banner')).not.toBeInTheDocument();

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('triggers background probe on visibilitychange === visible and surfaces just-updated confirmation banner once', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T09:00:00Z'));
    vi.stubGlobal('__APP_VERSION__', '1.0.7');
    localStorage.setItem(LAST_SEEN_VERSION_STORAGE_KEY, '1.0.5');

    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v107_updated_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const activeCtrl = new MockServiceWorker('activated');
    const swReg = new MockRegistration();
    swReg.active = activeCtrl;
    const sw = new MockServiceWorkerContainer(swReg, activeCtrl);
    setMockServiceWorker(sw);
    setMockOnline(true);
    ensureControllerWatcher(sw as unknown as ServiceWorkerContainer);

    const { container, unmount } = render(<App store={store} onReloadApp={() => {}} />);

    // State B: shows one-time post-upgrade confirmation with 0 graphics
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);
    const updatedBanner = screen.getByTestId('app-update-banner');
    expect(updatedBanner).toHaveTextContent('已更新至 v1.0.7（存档已保留）');
    expect(localStorage.getItem(LAST_SEEN_VERSION_STORAGE_KEY)).toBe('1.0.7');

    // Dismissing [知道了] hides the banner
    fireEvent.click(screen.getByTestId('banner-dismiss-updated-btn'));
    expect(screen.queryByTestId('app-update-banner')).not.toBeInTheDocument();

    // Advance >= 30s, simulate a waiting worker & foreground visibility return -> banner surfaces automatically!
    vi.setSystemTime(new Date('2026-12-31T09:01:00Z'));
    swReg.waiting = new MockServiceWorker('installed');
    setMockVisibility('visible');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId('app-update-banner')).toHaveTextContent('新版本已下载完成');

    unmount();

    // Remounting without pending reload does NOT re-show State B
    ensureControllerWatcher(new MockServiceWorkerContainer(new MockRegistration()) as unknown as ServiceWorkerContainer);
    render(<App store={store} onReloadApp={() => {}} />);
    expect(screen.queryByTestId('app-update-banner')).not.toBeInTheDocument();

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('aligns basic-skill group title & help guide with Hero Altar rules and keeps all src free of 免耗潜能 / 免潜能', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v107_basic_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '问剑客',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10702,
    });

    // Give player a basic skill so the basic group header renders
    act(() => {
      store.getState().dispatchCommand({ type: 'TELEPORT', targetNodeId: 'anping_wuguan' });
      store.getState().dispatchCommand({ type: 'LEARN_SKILL', npcId: 'npc_wu_instructor', skillId: 'basic_sword' });
    });

    render(<App store={store} onReloadApp={() => {}} />);

    // Skills tab: updated basic group title, zero legacy wording
    fireEvent.click(screen.getByTestId('tab-skills'));
    const skillsText = screen.getByTestId('overlay-sheet-skills').textContent ?? '';
    expect(skillsText).toContain('基本功 · 半数加威力 · 定自练上限');
    expect(skillsText).not.toContain('基本功 · 定门派上限');

    // Help tab: plain Hero Altar explanation & zero 免耗潜能
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-help'));
    const helpText = screen.getByTestId('help-guide-body').textContent ?? '';
    expect(helpText).toContain('最终威力 = 门派武功 + 对应基本功 ÷ 2');
    expect(helpText).toContain('向师父请教不卡基本功');
    expect(helpText).not.toContain('基本功决定门派武功上限');
    expect(helpText).not.toContain('免耗潜能');

    // Source scan across apps/mobile-web/src & packages/engine/src
    const srcDirs = [
      path.resolve(process.cwd(), 'src'),
      path.resolve(process.cwd(), '../../packages/engine/src'),
    ];
    for (const dir of srcDirs) {
      for (const file of walkTsFiles(dir)) {
        const text = fs.readFileSync(file, 'utf8');
        expect(text, `${file} must not contain 免耗潜能`).not.toContain('免耗潜能');
        expect(text, `${file} must not contain 免潜能`).not.toContain('免潜能');
        expect(text, `${file} must not contain 基本功 · 定门派上限`).not.toContain('基本功 · 定门派上限');
        expect(text, `${file} must not contain 基本功决定门派武功上限`).not.toContain('基本功决定门派武功上限');
      }
    }

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('defines every non-plain TextSpanButton span-${kind} class in tokens.css', () => {
    const tokensCss = fs.readFileSync(path.resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');
    const kinds = ['emphasis', 'accent', 'damage', 'heal', 'warning'] as const;
    for (const kind of kinds) {
      const { container, unmount } = render(
        renderTextSpan({ text: `测试-${kind}`, kind }, 0, `v-${kind}`, false, () => {}),
      );
      const cls = container.firstElementChild?.getAttribute('class') ?? '';
      expect(cls).toBe(`span-${kind}`);
      expect(tokensCss, `tokens.css must define .span-${kind}`).toMatch(new RegExp(`\\.span-${kind}\\b`));
      unmount();
    }
  });
});
