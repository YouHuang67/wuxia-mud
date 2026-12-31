export type UpdateCheckStatus =
  | 'idle'
  | 'checking'
  | 'ready'
  | 'latest'
  | 'offline'
  | 'unsupported'
  | 'unregistered'
  | 'error'
  | 'aborted';

export interface UpdateCheckResult {
  status: Exclude<UpdateCheckStatus, 'idle' | 'checking'>;
  message: string;
}

export interface CheckUpdateOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  version?: string;
}

export const LAST_SEEN_VERSION_STORAGE_KEY = 'wuxia_last_seen_ver_v1';

function mk(status: UpdateCheckResult['status'], message: string): UpdateCheckResult {
  return { status, message };
}
const READY = mk('ready', '发现新版并已准备就绪，点「立即切换」进入新版（存档已自动保留）');
const ERR = mk('error', '检查失败，请确认网络畅通或稍后再试');
const ABORTED = mk('aborted', '');

let watchedSw: ServiceWorkerContainer | null = null;
let prevCtrl: ServiceWorker | null = null;
let pendingReload = false;
let lastProbeAt = -30_000;
let bgCtrl: AbortController | null = null;
const pendingListeners = new Set<() => void>();

export function isCap(): boolean {
  return Boolean(
    (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
  );
}

const swOf = () => (typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined);
const ev = (t: EventTarget | null | undefined, n: string, f: EventListener, on?: boolean) =>
  (on ? t?.addEventListener : t?.removeEventListener)?.call(t, n, f);

function setPending(): void {
  if (pendingReload) return;
  pendingReload = true;
  bgCtrl?.abort();
  bgCtrl = null;
  for (const fn of [...pendingListeners]) fn();
}

function onSessionCtrlChange(): void {
  const next = watchedSw?.controller ?? null;
  if (prevCtrl && next !== prevCtrl) setPending();
  prevCtrl = next;
}

export function ensureControllerWatcher(sw?: ServiceWorkerContainer): void {
  const target = sw ?? swOf();
  if (target === watchedSw) return;
  ev(watchedSw, 'controllerchange', onSessionCtrlChange);
  bgCtrl?.abort();
  bgCtrl = null;
  watchedSw = target ?? null;
  prevCtrl = target?.controller ?? null;
  pendingReload = false;
  lastProbeAt = -30_000;
  ev(target, 'controllerchange', onSessionCtrlChange, true);
}

export function subscribePendingUpdate(listener: () => void): () => void {
  ensureControllerWatcher();
  pendingListeners.add(listener);
  return () => {
    pendingListeners.delete(listener);
  };
}

export function getPendingUpdateResult(): UpdateCheckResult | null {
  if (isCap()) return null;
  ensureControllerWatcher();
  return pendingReload ? READY : null;
}

ensureControllerWatcher();

export function getAppVersion(): string {
  return typeof __APP_VERSION__ === 'string' && __APP_VERSION__ ? __APP_VERSION__ : '0.0.0';
}

export function consumeJustUpdatedVersion(ver = getAppVersion()): string | null {
  try {
    const prev = localStorage.getItem(LAST_SEEN_VERSION_STORAGE_KEY);
    if (ver && prev !== ver) localStorage.setItem(LAST_SEEN_VERSION_STORAGE_KEY, ver);
    return prev && prev !== ver ? prev : null;
  } catch {
    return null;
  }
}

async function runCheck(
  options: CheckUpdateOptions = {},
  bg = false,
): Promise<UpdateCheckResult> {
  let { signal } = options;
  const { timeoutMs = 6000, version = getAppVersion() } = options;
  if (signal?.aborted) return ABORTED;

  const sw = swOf();
  if (isCap() || typeof sw?.getRegistration !== 'function') {
    return mk('unsupported', '当前客户端暂不支持在线检查更新');
  }
  ensureControllerWatcher(sw);
  if (pendingReload) return READY;
  if (navigator.onLine === false) return mk('offline', '当前离线，联网后再检查更新');

  if (bg) {
    const now = Date.now();
    if (now >= lastProbeAt && now - lastProbeAt < 30_000) return ABORTED;
    lastProbeAt = now;
    bgCtrl?.abort();
    bgCtrl = new AbortController();
    signal = bgCtrl.signal;
  }

  let reg: ServiceWorkerRegistration | undefined;
  try {
    reg = await sw.getRegistration();
  } catch {
    return ERR;
  }
  if (signal?.aborted) return ABORTED;
  if (!reg) return mk('unregistered', '暂无法检查更新，直接刷新页面即可获取新版');
  if (reg.waiting) return (setPending(), READY);
  if (bg && !prevCtrl && !sw.controller && !reg.active) return ABORTED;

  return new Promise<UpdateCheckResult>((resolve) => {
    let done = false;
    let watched: ServiceWorker | null = null;
    let sawUpdate = false;

    const finish = (res: UpdateCheckResult) => {
      if (done) return;
      done = true;
      if (res === READY) setPending();
      clearTimeout(timer);
      ev(signal, 'abort', onAbort);
      if (!bg) ev(sw, 'controllerchange', onReady);
      ev(reg, 'updatefound', onUpdateFound);
      ev(watched, 'statechange', onState);
      resolve(res);
    };

    const onAbort = () => finish(ABORTED);
    const onReady = () => finish(READY);
    const onState = () => {
      const st = watched?.state;
      if (st === 'installed' || st === 'activated') finish(READY);
      else if (st === 'redundant') finish(ERR);
    };

    const watch = (w: ServiceWorker | null | undefined) => {
      if (!w || w === watched) return;
      ev(watched, 'statechange', onState);
      watched = w;
      sawUpdate = true;
      onState();
      if (!done) ev(w, 'statechange', onState, true);
    };

    const onUpdateFound = () => {
      sawUpdate = true;
      if (reg.waiting) finish(READY);
      else watch(reg.installing);
    };

    const timer = bg ? undefined : setTimeout(() => finish(ERR), timeoutMs);
    ev(signal, 'abort', onAbort, true);
    if (!bg) ev(sw, 'controllerchange', onReady, true);
    ev(reg, 'updatefound', onUpdateFound, true);
    watch(reg.installing);
    if (done) return;

    Promise.resolve()
      .then(() => reg.update())
      .then(() => {
        if (done) return;
        if (pendingReload || reg.waiting) finish(READY);
        else if (reg.installing) {
          watch(reg.installing);
          if (bg) {
            ev(reg, 'updatefound', onUpdateFound);
            resolve(ABORTED);
          }
        } else if (bg) {
          finish(ABORTED);
        } else if (!sawUpdate) {
          finish(mk('latest', `当前已是最新版本（v${version}）；若刚发布不久，请过几分钟再试`));
        }
      })
      .catch(() => finish(ERR));
  });
}

export async function probeAppUpdateInBackground(): Promise<void> {
  await runCheck({}, true);
}

export function checkForAppUpdate(options: CheckUpdateOptions = {}): Promise<UpdateCheckResult> {
  return runCheck(options, false);
}

export function reloadForAppUpdate(loc?: { reload: () => void }): void {
  (loc ?? (typeof window !== 'undefined' ? window.location : undefined))?.reload();
}
