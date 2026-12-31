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

function mk(status: UpdateCheckResult['status'], message: string): UpdateCheckResult {
  return { status, message };
}
const READY = mk('ready', '发现新版并已准备就绪，点「立即切换」进入新版（存档已自动保留）');
const ERR = mk('error', '检查失败，请确认网络畅通或稍后再试');
const ABORTED = mk('aborted', '');

let watchedSw: ServiceWorkerContainer | null = null;
let prevCtrl: ServiceWorker | null = null;
let pendingReload = false;

export function isCap(): boolean {
  return Boolean(
    (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
  );
}

function onSessionCtrlChange(): void {
  const next = watchedSw?.controller ?? null;
  if (prevCtrl && next !== prevCtrl) pendingReload = true;
  prevCtrl = next;
}

export function ensureControllerWatcher(sw?: ServiceWorkerContainer): void {
  const target = sw ?? (typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined);
  if (target === watchedSw) return;
  watchedSw?.removeEventListener?.('controllerchange', onSessionCtrlChange);
  watchedSw = target ?? null;
  prevCtrl = target?.controller ?? null;
  pendingReload = false;
  target?.addEventListener?.('controllerchange', onSessionCtrlChange);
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

export async function checkForAppUpdate(
  options: CheckUpdateOptions = {},
): Promise<UpdateCheckResult> {
  const { signal, timeoutMs = 6000, version = getAppVersion() } = options;
  if (signal?.aborted) return ABORTED;

  const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
  if (isCap() || typeof sw?.getRegistration !== 'function') {
    return mk('unsupported', '当前客户端暂不支持在线检查更新');
  }
  ensureControllerWatcher(sw);
  if (pendingReload) return READY;
  if (navigator.onLine === false) return mk('offline', '当前离线，联网后再检查更新');

  let reg: ServiceWorkerRegistration | undefined;
  try {
    reg = await sw.getRegistration();
  } catch {
    return ERR;
  }
  if (signal?.aborted) return ABORTED;
  if (!reg) return mk('unregistered', '暂无法检查更新，直接刷新页面即可获取新版');
  if (reg.waiting) return ((pendingReload = true), READY);

  return new Promise<UpdateCheckResult>((resolve) => {
    let done = false;
    let watched: ServiceWorker | null = null;
    let sawUpdate = false;

    const finish = (res: UpdateCheckResult) => {
      if (done) return;
      done = true;
      if (res === READY) pendingReload = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      sw.removeEventListener?.('controllerchange', onReady);
      reg.removeEventListener?.('updatefound', onUpdateFound);
      watched?.removeEventListener?.('statechange', onState);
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
      watched?.removeEventListener?.('statechange', onState);
      watched = w;
      sawUpdate = true;
      onState();
      if (!done) w.addEventListener?.('statechange', onState);
    };

    const onUpdateFound = () => {
      sawUpdate = true;
      if (reg.waiting) finish(READY);
      else watch(reg.installing);
    };

    const timer = setTimeout(() => finish(ERR), timeoutMs);
    signal?.addEventListener('abort', onAbort);
    sw.addEventListener?.('controllerchange', onReady);
    reg.addEventListener?.('updatefound', onUpdateFound);
    watch(reg.installing);
    if (done) return;

    Promise.resolve()
      .then(() => reg.update())
      .then(() => {
        if (done) return;
        if (pendingReload || reg.waiting) finish(READY);
        else if (reg.installing) watch(reg.installing);
        else if (!sawUpdate) {
          finish(mk('latest', `当前已是最新版本（v${version}）；若刚发布不久，请过几分钟再试`));
        }
      })
      .catch(() => finish(ERR));
  });
}

export function reloadForAppUpdate(loc?: { reload: () => void }): void {
  (loc ?? (typeof window !== 'undefined' ? window.location : undefined))?.reload();
}
