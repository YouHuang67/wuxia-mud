import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { createNewGame } from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_UI_PREFERENCES } from '../src/platform/storage.js';
import {
  checkForAppUpdate,
  ensureControllerWatcher,
  getAppVersion,
  getPendingUpdateResult,
  reloadForAppUpdate,
} from '../src/platform/updateCheck.js';
import type { GameStoreState } from '../src/store/gameStore.js';
import { CharacterCreateView } from '../src/ui/CharacterCreateView.js';
import { PureTextOverlaySheet } from '../src/ui/PureTextOverlaySheet.js';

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
  getRegistrationImpl?: () => Promise<MockRegistration | undefined>;

  constructor(reg?: MockRegistration, controller: MockServiceWorker | null = null) {
    super();
    this.reg = reg;
    this.controller = controller;
  }

  async getRegistration(): Promise<MockRegistration | undefined> {
    if (this.getRegistrationImpl) return this.getRegistrationImpl();
    return this.reg;
  }
}

const origSwDescriptor = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');
const origOnlineDescriptor = Object.getOwnPropertyDescriptor(navigator, 'onLine');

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

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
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
});

describe('checkForAppUpdate native Service Worker lifecycle & race safety', () => {
  it('returns unsupported when serviceWorker is unavailable or running inside Capacitor native shell', async () => {
    setMockServiceWorker(undefined);
    const noSw = await checkForAppUpdate();
    expect(noSw).toEqual({ status: 'unsupported', message: '当前客户端暂不支持在线检查更新' });

    setMockServiceWorker(new MockServiceWorkerContainer(new MockRegistration()));
    (globalThis as { Capacitor?: { isNativePlatform: () => boolean } }).Capacitor = {
      isNativePlatform: () => true,
    };
    const capRes = await checkForAppUpdate();
    expect(capRes).toEqual({ status: 'unsupported', message: '当前客户端暂不支持在线检查更新' });
  });

  it('returns offline when navigator.onLine is false', async () => {
    setMockServiceWorker(new MockServiceWorkerContainer(new MockRegistration()));
    setMockOnline(false);

    const res = await checkForAppUpdate();
    expect(res).toEqual({ status: 'offline', message: '当前离线，联网后再检查更新' });
  });

  it('returns unregistered when getRegistration resolves to undefined', async () => {
    setMockServiceWorker(new MockServiceWorkerContainer(undefined));
    setMockOnline(true);

    const res = await checkForAppUpdate();
    expect(res).toEqual({ status: 'unregistered', message: '暂无法检查更新，直接刷新页面即可获取新版' });
  });

  it('returns ready immediately when reg.waiting already exists', async () => {
    const reg = new MockRegistration();
    reg.waiting = new MockServiceWorker('installed');
    const updateSpy = vi.fn(async () => {});
    reg.updateImpl = updateSpy;
    setMockServiceWorker(new MockServiceWorkerContainer(reg));
    setMockOnline(true);

    const res = await checkForAppUpdate();
    expect(res).toEqual({
      status: 'ready',
      message: '发现新版并已准备就绪，点「立即切换」进入新版（存档已自动保留）',
    });
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('returns latest with version & CDN hint when reg.update finishes with no new worker', async () => {
    vi.stubGlobal('__APP_VERSION__', '0.1.2');
    expect(getAppVersion()).toBe('0.1.2');

    const reg = new MockRegistration();
    const sw = new MockServiceWorkerContainer(reg);
    setMockServiceWorker(sw);
    setMockOnline(true);

    const res = await checkForAppUpdate();
    expect(res).toEqual({
      status: 'latest',
      message: '当前已是最新版本（v0.1.2）；若刚发布不久，请过几分钟再试',
    });
    expect(sw.listenerCount('controllerchange')).toBe(1); // Only session watcher remains
    expect(reg.listenerCount('updatefound')).toBe(0);
  });

  it('[V012-D1-01] latches background skipWaiting+clientsClaim controllerchange before check and never downgrades on repeat clicks', async () => {
    const reg = new MockRegistration();
    const oldCtrl = new MockServiceWorker('activated');
    const newCtrl = new MockServiceWorker('activated');
    const sw = new MockServiceWorkerContainer(reg, oldCtrl);
    const updateSpy = vi.fn(async () => {});
    reg.updateImpl = updateSpy;
    setMockServiceWorker(sw);
    setMockOnline(true);

    // Module-level watcher binds while oldCtrl is active
    ensureControllerWatcher();
    expect(getPendingUpdateResult()).toBeNull();

    // Background skipWaiting + clientsClaim promotes newCtrl before user opens Settings (reg.waiting === null!)
    sw.controller = newCtrl;
    sw.dispatch('controllerchange');
    expect(getPendingUpdateResult()?.status).toBe('ready');

    // First click returns ready even with reg.waiting === null and never invokes reg.update()
    const first = await checkForAppUpdate();
    expect(first.status).toBe('ready');
    expect(updateSpy).not.toHaveBeenCalled();

    // Repeated clicks stay ready and never downgrade back to latest
    const second = await checkForAppUpdate();
    expect(second.status).toBe('ready');
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('[V012-D1-01] does NOT false-positive ready on first cold SW install (controller null -> firstWorker), then catches subsequent upgrade', async () => {
    vi.stubGlobal('__APP_VERSION__', '0.1.2');
    const reg = new MockRegistration();
    const sw = new MockServiceWorkerContainer(reg, null);
    setMockServiceWorker(sw);
    setMockOnline(true);

    ensureControllerWatcher();
    expect(getPendingUpdateResult()).toBeNull();

    // First cold install: null -> firstWorker must NOT latch pendingReload
    const firstWorker = new MockServiceWorker('activated');
    sw.controller = firstWorker;
    sw.dispatch('controllerchange');
    expect(getPendingUpdateResult()).toBeNull();

    const afterColdInstall = await checkForAppUpdate();
    expect(afterColdInstall.status).toBe('latest');

    // Subsequent release in same session: firstWorker -> secondWorker MUST latch pendingReload
    const secondWorker = new MockServiceWorker('activated');
    sw.controller = secondWorker;
    sw.dispatch('controllerchange');
    expect(getPendingUpdateResult()?.status).toBe('ready');
    expect((await checkForAppUpdate()).status).toBe('ready');
  });

  it('detects updatefound -> installing -> installed, latches ready for repeat clicks, and cleans up all per-check listeners & timers', async () => {
    vi.useFakeTimers();
    const reg = new MockRegistration();
    const sw = new MockServiceWorkerContainer(reg);
    const worker = new MockServiceWorker('installing');
    reg.updateImpl = async () => {
      reg.installing = worker;
      reg.dispatch('updatefound');
    };
    setMockServiceWorker(sw);
    setMockOnline(true);

    const pending = checkForAppUpdate({ timeoutMs: 6000 });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(sw.listenerCount('controllerchange')).toBe(2); // 1 session watcher + 1 per-check
    expect(worker.listenerCount('statechange')).toBe(1);
    expect(vi.getTimerCount()).toBe(1);

    worker.state = 'installed';
    worker.dispatch('statechange');

    const res = await pending;
    expect(res.status).toBe('ready');
    expect(res.message).toBe('发现新版并已准备就绪，点「立即切换」进入新版（存档已自动保留）');
    expect(sw.listenerCount('controllerchange')).toBe(1); // Per-check listener removed cleanly
    expect(reg.listenerCount('updatefound')).toBe(0);
    expect(worker.listenerCount('statechange')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);

    // Repeat check after worker activated (reg.waiting === null, reg.installing === null) must stay ready!
    reg.installing = null;
    reg.waiting = null;
    reg.updateImpl = async () => {};
    expect((await checkForAppUpdate()).status).toBe('ready');
  });

  it('catches controllerchange fired synchronously during reg.update (skipWaiting + clientsClaim race guard)', async () => {
    vi.useFakeTimers();
    const reg = new MockRegistration();
    const sw = new MockServiceWorkerContainer(reg);
    reg.updateImpl = async () => {
      // Per-check listener + session watcher MUST already be attached before reg.update() executes
      expect(sw.listenerCount('controllerchange')).toBe(2);
      expect(reg.listenerCount('updatefound')).toBe(1);
      sw.dispatch('controllerchange');
    };
    setMockServiceWorker(sw);
    setMockOnline(true);

    const res = await checkForAppUpdate({ timeoutMs: 6000 });
    expect(res.status).toBe('ready');
    expect(sw.listenerCount('controllerchange')).toBe(1);
    expect(reg.listenerCount('updatefound')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('handles reg.update rejection, SRI/install redundant failure, and 6000ms timeout without throwing', async () => {
    vi.useFakeTimers();

    // 1) reg.update() throws
    const regThrow = new MockRegistration();
    regThrow.updateImpl = async () => {
      throw new TypeError('Failed to fetch');
    };
    const swThrow = new MockServiceWorkerContainer(regThrow);
    setMockServiceWorker(swThrow);
    setMockOnline(true);

    const errRes = await checkForAppUpdate();
    expect(errRes).toEqual({ status: 'error', message: '检查失败，请确认网络畅通或稍后再试' });
    expect(swThrow.listenerCount('controllerchange')).toBe(1);
    expect(regThrow.listenerCount('updatefound')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);

    // 2) installing worker transitions to redundant (e.g. SRI integrity rejection on stale CDN HTML)
    const regSri = new MockRegistration();
    const swSri = new MockServiceWorkerContainer(regSri);
    const badWorker = new MockServiceWorker('installing');
    regSri.updateImpl = async () => {
      regSri.installing = badWorker;
      regSri.dispatch('updatefound');
    };
    setMockServiceWorker(swSri);

    const sriPending = checkForAppUpdate({ timeoutMs: 6000 });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    badWorker.state = 'redundant';
    badWorker.dispatch('statechange');

    const sriRes = await sriPending;
    expect(sriRes).toEqual({ status: 'error', message: '检查失败，请确认网络畅通或稍后再试' });
    expect(badWorker.listenerCount('statechange')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);

    // 3) 6000ms timeout when installing worker stalls
    const regHang = new MockRegistration();
    const swHang = new MockServiceWorkerContainer(regHang);
    regHang.updateImpl = () => new Promise<void>(() => {});
    setMockServiceWorker(swHang);

    const timeoutPending = checkForAppUpdate({ timeoutMs: 6000 });
    await Promise.resolve();
    await Promise.resolve();
    vi.advanceTimersByTime(6000);

    const timeoutRes = await timeoutPending;
    expect(timeoutRes).toEqual({ status: 'error', message: '检查失败，请确认网络畅通或稍后再试' });
    expect(swHang.listenerCount('controllerchange')).toBe(1);
    expect(regHang.listenerCount('updatefound')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up per-check listeners and timers immediately on AbortSignal abort', async () => {
    vi.useFakeTimers();
    const reg = new MockRegistration();
    const sw = new MockServiceWorkerContainer(reg);
    const worker = new MockServiceWorker('installing');
    reg.updateImpl = async () => {
      reg.installing = worker;
      reg.dispatch('updatefound');
    };
    setMockServiceWorker(sw);
    setMockOnline(true);

    const ctrl = new AbortController();
    const pending = checkForAppUpdate({ signal: ctrl.signal, timeoutMs: 6000 });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(sw.listenerCount('controllerchange')).toBe(2);
    expect(reg.listenerCount('updatefound')).toBe(1);
    expect(worker.listenerCount('statechange')).toBe(1);
    expect(vi.getTimerCount()).toBe(1);

    ctrl.abort();
    const res = await pending;
    expect(res.status).toBe('aborted');
    expect(sw.listenerCount('controllerchange')).toBe(1);
    expect(reg.listenerCount('updatefound')).toBe(0);
    expect(worker.listenerCount('statechange')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reloadForAppUpdate delegates strictly to explicit reload target', () => {
    const reloadSpy = vi.fn();
    reloadForAppUpdate({ reload: reloadSpy });
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });
});

describe('PureTextOverlaySheet more tab version & update control', () => {
  it('displays version, retains ready across reopen & repeat clicks, never auto-reloads, shows combat save notice, and cleans up on unmount', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('__APP_VERSION__', '0.1.2');

    const reg = loadAnpingDemoRegistry();
    const state = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 42 },
      reg,
    );

    const swReg = new MockRegistration();
    const sw = new MockServiceWorkerContainer(swReg);
    const worker = new MockServiceWorker('installing');
    swReg.updateImpl = async () => {
      swReg.installing = worker;
      swReg.dispatch('updatefound');
    };
    setMockServiceWorker(sw);
    setMockOnline(true);

    const reloadSpy = vi.fn();
    const mockStore = {
      registry: reg,
      prefs: DEFAULT_UI_PREFERENCES,
      activeSlotId: 'auto' as const,
      slotSummaries: [],
      batchGranularity: 'one_step' as const,
      combatReplays: [],
      selectedReplayBattleId: null,
      activeEnding: null,
      noticeBanner: null,
      overlayFeedback: null,
      setActiveOverlay: () => {},
      openReplay: () => {},
      openEndingSummary: () => {},
      openNpcFromDialogue: () => {},
      studyManualBatch: () => {},
      dispatchCommand: () => {},
      setBatchGranularity: () => {},
      runInstantBatch: () => {},
      updatePreferences: () => {},
      saveToManualSlot: async () => ({ ok: true, message: '' }),
      loadFromSlot: async () => ({ ok: true, message: '' }),
      deleteSlot: async () => ({ ok: true, message: '' }),
      importFromWxm1: async () => ({ ok: true, message: '' }),
      importFromJson: async () => ({ ok: true, message: '' }),
      exportCurrentWxm1: () => null,
      exportCurrentJson: () => null,
      returnToCreateScreen: async () => {},
    } as unknown as GameStoreState;
    const baseProps = {
      s: mockStore,
      tab: 'more' as const,
      state,
      isCombatDisplayActive: false,
      onReloadApp: reloadSpy,
    };

    const { container, rerender, unmount } = render(<PureTextOverlaySheet {...baseProps} />);

    // Zero graphics & version number displayed dynamically ([ENG-V020-05])
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);
    expect(screen.getByTestId('app-version-text')).toHaveTextContent(`v${getAppVersion()}`);

    // Click 检查更新 -> enters checking state, does NOT auto-reload
    fireEvent.click(screen.getByTestId('check-update-btn'));
    expect(screen.getByTestId('check-update-btn')).toBeDisabled();
    expect(screen.getByTestId('update-status-text')).toHaveTextContent('正在检查更新…');

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    // Complete worker installation -> shows ready copy & 立即切换 button, still 0 automatic reload!
    await act(async () => {
      worker.state = 'installed';
      worker.dispatch('statechange');
      await Promise.resolve();
    });

    expect(screen.getByTestId('update-status-text')).toHaveTextContent(
      '发现新版并已准备就绪，点「立即切换」进入新版（存档已自动保留）',
    );
    expect(reloadSpy).not.toHaveBeenCalled();

    // Closing and reopening settings preserves ready state & 立即切换 button!
    unmount();
    const reopened = render(<PureTextOverlaySheet {...baseProps} />);
    expect(screen.getByTestId('apply-update-btn')).toBeInTheDocument();

    // Re-clicking 检查更新 after ready keeps 立即切换 intact
    swReg.installing = null;
    swReg.waiting = null;
    swReg.updateImpl = async () => {};
    fireEvent.click(screen.getByTestId('check-update-btn'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('apply-update-btn')).toBeInTheDocument();

    // When in combat, displays extra real-time save assurance while still waiting for user click
    reopened.rerender(<PureTextOverlaySheet {...baseProps} isCombatDisplayActive={true} />);
    expect(screen.getByTestId('update-status-text')).toHaveTextContent('当前战局已实时存盘');
    expect(reloadSpy).not.toHaveBeenCalled();

    // User clicks 立即切换 -> invokes reload exactly once
    fireEvent.click(screen.getByTestId('apply-update-btn'));
    expect(reloadSpy).toHaveBeenCalledTimes(1);
    reopened.unmount();

    // Unmount cleanup while an update check is still in flight -> zero leaked per-check listeners/timers!
    const hangReg = new MockRegistration();
    const hangSw = new MockServiceWorkerContainer(hangReg);
    hangReg.updateImpl = () => new Promise<void>(() => {});
    setMockServiceWorker(hangSw);

    const view2 = render(<PureTextOverlaySheet {...baseProps} />);
    fireEvent.click(screen.getByTestId('check-update-btn'));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(hangSw.listenerCount('controllerchange')).toBe(2);
    expect(hangReg.listenerCount('updatefound')).toBe(1);
    expect(vi.getTimerCount()).toBe(1);

    view2.unmount();
    expect(hangSw.listenerCount('controllerchange')).toBe(1);
    expect(hangReg.listenerCount('updatefound')).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    void rerender;
  });

  it('mounts shared VersionUpdateBar on CharacterCreateView in both 0-save and save-hub states with full update flow', async () => {
    vi.stubGlobal('__APP_VERSION__', '1.0.5');
    const reg = loadAnpingDemoRegistry();
    const swReg = new MockRegistration();
    swReg.waiting = new MockServiceWorker('installed');
    setMockServiceWorker(new MockServiceWorkerContainer(swReg));
    setMockOnline(true);
    const reloadSpy = vi.fn();

    // 0-save state
    const { rerender, unmount } = render(
      <CharacterCreateView
        registry={reg}
        slotSummaries={[]}
        prefs={DEFAULT_UI_PREFERENCES}
        noticeBanner={null}
        onStartNewGame={async () => {}}
        onLoadSlot={async () => ({ ok: true, message: '' })}
        onImportWxm1={async () => ({ ok: true, message: '' })}
        onReloadApp={reloadSpy}
      />,
    );
    expect(screen.getByTestId('entry-version-card')).toBeInTheDocument();
    expect(screen.getByTestId('app-version-text')).toHaveTextContent('v1.0.5');
    fireEvent.click(screen.getByTestId('check-update-btn'));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId('apply-update-btn')).toBeInTheDocument();

    // Save-hub state retains shared VersionUpdateBar & pending ready latch
    rerender(
      <CharacterCreateView
        registry={reg}
        slotSummaries={[
          {
            slotId: 'auto',
            slotLabel: '档位1',
            status: 'ok',
            recoveredFromBackup: false,
            savedAt: '2026-12-30T00:00:00.000Z',
            playerName: '陆沉',
            sectName: '江湖散人',
            locationName: '安平镇西街',
            realmName: '初学乍练',
          },
        ]}
        prefs={DEFAULT_UI_PREFERENCES}
        noticeBanner={null}
        onStartNewGame={async () => {}}
        onLoadSlot={async () => ({ ok: true, message: '' })}
        onImportWxm1={async () => ({ ok: true, message: '' })}
        onReloadApp={reloadSpy}
      />,
    );
    expect(screen.getByTestId('entry-save-hub')).toBeInTheDocument();
    expect(screen.getByTestId('entry-version-card')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('apply-update-btn'));
    expect(reloadSpy).toHaveBeenCalledTimes(1);
    unmount();
  });
});
