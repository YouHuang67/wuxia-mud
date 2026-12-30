import type { ContentRegistry } from '@wuxia/content-schema';
import {
  decodeSaveCode,
  deserializeSaveEnvelope,
  encodeSaveCode,
  formatShichen,
  reconcileStateWithRegistry,
  selectCharacterTextSheet,
  serializeSaveEnvelope,
  type DeserializeSaveError,
  type GameState,
  type SaveEnvelope,
  type SaveLoadResult,
  type SyncAdapter,
} from '@wuxia/engine';

export type SaveSlotId = 'auto' | 'slot_1' | 'slot_2' | 'slot_3';

export const ALL_SAVE_SLOT_IDS: readonly SaveSlotId[] = [
  'auto',
  'slot_1',
  'slot_2',
  'slot_3',
] as const;

export const SLOT_DISPLAY_LABELS: Record<SaveSlotId, string> = {
  auto: '自动存档',
  slot_1: '手动档1',
  slot_2: '手动档2',
  slot_3: '手动档3',
};

export type ThemeId = 'paper' | 'night' | 'terminal';
export type BodyFontSizePx = 15 | 17 | 19 | 21;
export type CombatPlaybackSpeed = 'beat' | 'fast' | 'instant';
export type HandDockMode = 'right' | 'left';

export interface UiPreferences {
  schemaVersion: 1;
  theme: ThemeId;
  fontSizeBody: BodyFontSizePx;
  combatSpeed: CombatPlaybackSpeed;
  textFade: boolean;
  handMode: HandDockMode;
  showCharGauge: boolean;
  showCmdInput: boolean;
  extensions: Record<string, unknown>;
}

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  schemaVersion: 1,
  theme: 'paper',
  fontSizeBody: 17,
  combatSpeed: 'beat',
  textFade: true,
  handMode: 'right',
  showCharGauge: false,
  showCmdInput: false,
  extensions: {},
};

export type LoadSlotOutcome =
  | {
      status: 'ok';
      envelope: SaveEnvelope;
      recoveredFromBackup: boolean;
      warningMessage?: string;
    }
  | { status: 'empty' }
  | { status: 'error'; error: DeserializeSaveError };

export interface SlotSummary {
  slotId: SaveSlotId;
  slotLabel: string;
  status: 'empty' | 'ok' | 'future_locked' | 'corrupt';
  recoveredFromBackup: boolean;
  savedAt: string;
  playerName?: string;
  sectName?: string;
  realmName?: string;
  age?: number;
  locationName?: string;
  timeText?: string;
  virtualTimeSec?: number;
  warningMessage?: string;
}

export interface PlatformAdapter {
  readonly sync: SyncAdapter;
  readonly metaStorageKey?: string;
  initEnv(): Promise<void>;
  saveSlot(
    slotId: SaveSlotId,
    state: GameState,
    options: { contentHash: string; savedAtIso?: string; extensions?: Record<string, unknown> },
  ): Promise<string>;
  writeRawSlotForTesting(slotId: SaveSlotId, rawJson: string, target?: 'primary' | 'backup'): Promise<void>;
  loadSlot(slotId: SaveSlotId): Promise<LoadSlotOutcome>;
  listSlots(reg: ContentRegistry): Promise<SlotSummary[]>;
  loadPreferences(): Promise<UiPreferences>;
  savePreferences(prefs: UiPreferences): Promise<void>;
  exportJsonString(state: GameState, slotId: string, contentHash: string): string;
  exportWxm1Code(
    state: GameState,
    contentHash: string,
    rumorTextById?: ReadonlyMap<string, string>,
  ): string;
  importJsonString(rawJson: string): SaveLoadResult;
  importWxm1Code(rawCode: string): SaveLoadResult;
}

export const noopSyncAdapter: SyncAdapter = { enabled: false };

const DB_NAME = 'wuxia_mud_local_v1';
const DB_VERSION = 1;
const STORE_SLOTS = 'slots';
const STORE_SLOTS_BAK = 'slots_bak';
const STORE_PREFS = 'prefs';
const PREFS_KEY = 'ui_preferences_v1';

const KNOWN_PREF_KEYS = new Set([
  'schemaVersion',
  'theme',
  'fontSizeBody',
  'combatSpeed',
  'textFade',
  'handMode',
  'showCharGauge',
  'showCmdInput',
  'extensions',
]);

function sanitizePreferences(raw: unknown): UiPreferences {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_UI_PREFERENCES, extensions: {} };
  }
  const rec = raw as Record<string, unknown>;
  const extRaw = rec['extensions'];
  const preservedExt: Record<string, unknown> =
    typeof extRaw === 'object' && extRaw !== null && !Array.isArray(extRaw)
      ? { ...(extRaw as Record<string, unknown>) }
      : {};
  for (const [k, val] of Object.entries(rec)) {
    if (!KNOWN_PREF_KEYS.has(k)) preservedExt[k] = val;
  }

  const d = DEFAULT_UI_PREFERENCES;
  const th = rec['theme'];
  const fs = rec['fontSizeBody'];
  const cs = rec['combatSpeed'];
  const hm = rec['handMode'];

  return {
    schemaVersion: 1,
    theme: th === 'paper' || th === 'night' || th === 'terminal' ? th : d.theme,
    fontSizeBody: fs === 15 || fs === 17 || fs === 19 || fs === 21 ? fs : d.fontSizeBody,
    combatSpeed: cs === 'beat' || cs === 'fast' || cs === 'instant' ? cs : d.combatSpeed,
    textFade: typeof rec['textFade'] === 'boolean' ? rec['textFade'] : d.textFade,
    handMode: hm === 'right' || hm === 'left' ? hm : d.handMode,
    showCharGauge: typeof rec['showCharGauge'] === 'boolean' ? rec['showCharGauge'] : d.showCharGauge,
    showCmdInput: typeof rec['showCmdInput'] === 'boolean' ? rec['showCmdInput'] : d.showCmdInput,
    extensions: preservedExt,
  };
}

export class FutureVersionProtectedError extends Error {
  readonly code = 'UNSUPPORTED_FUTURE_VERSION';
  constructor(message: string) {
    super(message);
    this.name = 'FutureVersionProtectedError';
  }
}

export class WebPlatformAdapter implements PlatformAdapter {
  readonly sync: SyncAdapter = noopSyncAdapter;
  readonly metaStorageKey: string;
  private readonly dbName: string;
  private dbPromise: Promise<IDBDatabase> | null = null;
  private readonly inflight = new Set<Promise<unknown>>();
  private isClosed = false;

  constructor(dbName = DB_NAME) {
    this.dbName = dbName;
    this.metaStorageKey = dbName === DB_NAME ? 'wuxia_auto_meta_v1' : `wuxia_auto_meta_v1:${dbName}`;
  }

  private trackOp<T>(promise: Promise<T>): Promise<T> {
    this.inflight.add(promise);
    const done = () => this.inflight.delete(promise);
    promise.then(done, done);
    return promise;
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.isClosed) return Promise.reject(new Error('存档连接已关闭。'));
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('不支持 IndexedDB'));
        return;
      }
      const req = indexedDB.open(this.dbName, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of [STORE_SLOTS, STORE_SLOTS_BAK, STORE_PREFS]) {
          if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('打开存档库失败'));
    });
    return this.dbPromise;
  }

  private async runTx<T>(
    stores: string[],
    mode: IDBTransactionMode,
    setup: (tx: IDBTransaction, finish: (val: T) => void, fail: (err: Error) => void) => void,
  ): Promise<T> {
    const db = await this.openDb();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let result!: T;
      let customErr: Error | null = null;
      setup(
        tx,
        (val) => {
          result = val;
        },
        (err) => {
          customErr = err;
          tx.abort();
        },
      );
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(customErr ?? tx.error ?? new Error('存档事务中止'));
      tx.onerror = () => reject(customErr ?? tx.error ?? new Error('存档读写失败'));
    });
  }

  async close(): Promise<void> {
    this.isClosed = true;
    while (this.inflight.size > 0) {
      await Promise.allSettled([...this.inflight]);
    }
    if (!this.dbPromise) return;
    (await this.dbPromise).close();
    this.dbPromise = null;
  }

  async initEnv(): Promise<void> {
    if (typeof window === 'undefined') return;
    const maybeCap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
      .Capacitor;
    if (maybeCap?.isNativePlatform?.() && 'serviceWorker' in navigator) {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      } catch {
        // Silent fallback
      }
    }
    if (window.isSecureContext && typeof navigator.storage?.persist === 'function') {
      try {
        await navigator.storage.persist();
      } catch {
        // Silent fallback
      }
    }
  }

  async saveSlot(
    slotId: SaveSlotId,
    state: GameState,
    options: { contentHash: string; savedAtIso?: string; extensions?: Record<string, unknown> },
  ): Promise<string> {
    return this.trackOp(
      (async () => {
        const nextJson = serializeSaveEnvelope(state, {
          slotId,
          contentHash: options.contentHash,
          savedAtIso: options.savedAtIso ?? new Date().toISOString(),
          ...(options.extensions ? { extensions: options.extensions } : {}),
        });
        if (this.isClosed) return nextJson;
        await this.runTx<void>([STORE_SLOTS, STORE_SLOTS_BAK], 'readwrite', (tx, finish, fail) => {
          const pStore = tx.objectStore(STORE_SLOTS);
          const bStore = tx.objectStore(STORE_SLOTS_BAK);
          const req = pStore.get(slotId);
          req.onsuccess = () => {
            const cur = req.result;
            if (typeof cur === 'string' && cur.length > 0) {
              const check = deserializeSaveEnvelope(cur);
              if (!check.ok && check.code === 'UNSUPPORTED_FUTURE_VERSION') {
                fail(new FutureVersionProtectedError(check.message));
                return;
              }
              if (check.ok) bStore.put(cur, slotId);
            }
            pStore.put(nextJson, slotId);
            finish();
          };
        });
        return nextJson;
      })(),
    );
  }

  async writeRawSlotForTesting(
    slotId: SaveSlotId,
    rawJson: string,
    target: 'primary' | 'backup' = 'primary',
  ): Promise<void> {
    const s = target === 'primary' ? STORE_SLOTS : STORE_SLOTS_BAK;
    await this.runTx<void>([s], 'readwrite', (tx, finish) => {
      tx.objectStore(s).put(rawJson, slotId);
      finish();
    });
  }

  async loadSlot(slotId: SaveSlotId): Promise<LoadSlotOutcome> {
    return this.trackOp(
      (async () => {
        if (this.isClosed) return { status: 'empty' };
        const { pRaw, bRaw } = await this.runTx<{ pRaw: unknown; bRaw: unknown }>(
          [STORE_SLOTS, STORE_SLOTS_BAK],
          'readonly',
          (tx, finish) => {
            const pReq = tx.objectStore(STORE_SLOTS).get(slotId);
            const bReq = tx.objectStore(STORE_SLOTS_BAK).get(slotId);
            bReq.onsuccess = () => finish({ pRaw: pReq.result, bRaw: bReq.result });
          },
        );

        const hasP = typeof pRaw === 'string' && pRaw.length > 0;
        const hasB = typeof bRaw === 'string' && bRaw.length > 0;
        if (!hasP && !hasB) return { status: 'empty' };

        if (hasP) {
          const pRes = deserializeSaveEnvelope(pRaw);
          if (pRes.ok) {
            return { status: 'ok', envelope: pRes.envelope, recoveredFromBackup: false };
          }
          if (pRes.code === 'UNSUPPORTED_FUTURE_VERSION') {
            return { status: 'error', error: pRes };
          }
          if (hasB) {
            const bRes = deserializeSaveEnvelope(bRaw);
            if (bRes.ok) {
              return {
                status: 'ok',
                envelope: bRes.envelope,
                recoveredFromBackup: true,
                warningMessage: '主存档校验异常，已自动从备份恢复。',
              };
            }
          }
          return { status: 'error', error: pRes };
        }

        const bRes = deserializeSaveEnvelope(bRaw as string);
        return bRes.ok
          ? {
              status: 'ok',
              envelope: bRes.envelope,
              recoveredFromBackup: true,
              warningMessage: '主存档缺失，已自动从备份恢复。',
            }
          : { status: 'error', error: bRes };
      })(),
    );
  }

  async listSlots(reg: ContentRegistry): Promise<SlotSummary[]> {
    const out: SlotSummary[] = [];
    for (const slotId of ALL_SAVE_SLOT_IDS) {
      const slotLabel = SLOT_DISPLAY_LABELS[slotId];
      const loaded = await this.loadSlot(slotId);
      if (loaded.status === 'empty') {
        out.push({ slotId, slotLabel, status: 'empty', recoveredFromBackup: false, savedAt: '' });
      } else if (loaded.status === 'error') {
        out.push({
          slotId,
          slotLabel,
          status: loaded.error.code === 'UNSUPPORTED_FUTURE_VERSION' ? 'future_locked' : 'corrupt',
          recoveredFromBackup: false,
          savedAt: '',
          warningMessage: loaded.error.message,
        });
      } else {
        const st = reconcileStateWithRegistry(loaded.envelope.state, reg);
        const charVm = selectCharacterTextSheet(st, reg);
        out.push({
          slotId,
          slotLabel,
          status: 'ok',
          recoveredFromBackup: loaded.recoveredFromBackup,
          savedAt: loaded.envelope.saved_at,
          playerName: charVm.name,
          sectName: charVm.sectName,
          realmName: charVm.realmName,
          age: charVm.age,
          locationName: reg.getNode(st.currentNodeId)?.name ?? st.currentNodeId,
          timeText: formatShichen(st.virtualTimeSec),
          virtualTimeSec: st.virtualTimeSec,
          ...(loaded.warningMessage ? { warningMessage: loaded.warningMessage } : {}),
        });
      }
    }
    return out;
  }

  async loadPreferences(): Promise<UiPreferences> {
    return this.trackOp(
      (async () => {
        try {
          const raw = await this.runTx<unknown>([STORE_PREFS], 'readonly', (tx, finish) => {
            const req = tx.objectStore(STORE_PREFS).get(PREFS_KEY);
            req.onsuccess = () => finish(req.result);
          });
          if (typeof raw === 'string') return sanitizePreferences(JSON.parse(raw));
          if (typeof raw === 'object' && raw !== null) return sanitizePreferences(raw);
        } catch {
          // Fallback to default prefs
        }
        return { ...DEFAULT_UI_PREFERENCES, extensions: {} };
      })(),
    );
  }

  async savePreferences(prefs: UiPreferences): Promise<void> {
    return this.trackOp(
      (async () => {
        if (this.isClosed) return;
        const payload = JSON.stringify(sanitizePreferences(prefs));
        await this.runTx<void>([STORE_PREFS], 'readwrite', (tx, finish) => {
          tx.objectStore(STORE_PREFS).put(payload, PREFS_KEY);
          finish();
        });
      })(),
    );
  }

  exportJsonString(state: GameState, slotId: string, contentHash: string): string {
    return serializeSaveEnvelope(state, {
      slotId,
      contentHash,
      savedAtIso: new Date().toISOString(),
    });
  }

  exportWxm1Code(
    state: GameState,
    contentHash: string,
    rumorTextById?: ReadonlyMap<string, string>,
  ): string {
    return encodeSaveCode(state, {
      contentHash,
      savedAtIso: new Date().toISOString(),
      ...(rumorTextById ? { rumorTextById } : {}),
    });
  }

  importJsonString(rawJson: string): SaveLoadResult {
    return deserializeSaveEnvelope(rawJson);
  }

  importWxm1Code(rawCode: string): SaveLoadResult {
    return decodeSaveCode(rawCode);
  }
}

export function triggerJsonDownload(filename: string, jsonContent: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const url = URL.createObjectURL(new Blob([jsonContent], { type: 'application/json;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const defaultPlatformAdapter = new WebPlatformAdapter();
