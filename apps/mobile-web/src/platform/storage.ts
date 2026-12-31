import type { ContentRegistry } from '@wuxia/content-schema';
import {
  decodeSaveCode,
  deserializeSaveEnvelope,
  encodeSaveCode,
  reconcileStateWithRegistry,
  selectCharacterTextSheet,
  serializeSaveEnvelope,
  type DeserializeSaveError,
  type GameState,
  type SaveEnvelope,
  type SaveLoadResult,
  type SyncAdapter,
} from '@wuxia/engine';

import { isCap } from './updateCheck.js';

export type SaveSlotId = 'auto' | 'slot_1' | 'slot_2' | 'slot_3';

export const ALL_SAVE_SLOT_IDS: readonly SaveSlotId[] = [
  'auto',
  'slot_1',
  'slot_2',
  'slot_3',
] as const;

export const SLOT_DISPLAY_LABELS: Record<SaveSlotId, string> = {
  auto: '档位1',
  slot_1: '档位2',
  slot_2: '档位3',
  slot_3: '档位4',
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
  deleteSlot(slotId: SaveSlotId): Promise<void>;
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
const STORE_SLOTS = 'slots';
const STORE_SLOTS_BAK = 'slots_bak';
const STORE_PREFS = 'prefs';
const PREFS_KEY = 'ui_preferences_v1';
const SLOT_STORES = [STORE_SLOTS, STORE_SLOTS_BAK];
function nowIso(): string {
  return new Date().toISOString();
}
function isRec(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function isNonEmptyStr(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

const PREF_ENUMS: Record<string, readonly unknown[]> = {
  theme: ['paper', 'night', 'terminal'],
  fontSizeBody: [15, 17, 19, 21],
  combatSpeed: ['beat', 'fast', 'instant'],
  handMode: ['right', 'left'],
};

function sanitizePreferences(raw: unknown): UiPreferences {
  const res: Record<string, unknown> = { ...DEFAULT_UI_PREFERENCES, extensions: {} };
  if (!isRec(raw)) return res as unknown as UiPreferences;
  const ext: Record<string, unknown> = isRec(raw['extensions']) ? { ...raw['extensions'] } : {};
  for (const [k, v] of Object.entries(raw)) {
    if (!(k in res)) ext[k] = v;
    else if (k in PREF_ENUMS) { if (PREF_ENUMS[k]!.includes(v)) res[k] = v; }
    else if (typeof res[k] === 'boolean' && typeof v === 'boolean') res[k] = v;
  }
  res['extensions'] = ext;
  return res as unknown as UiPreferences;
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

  private trackOp<T>(fn: () => Promise<T>): Promise<T> {
    const p = fn();
    this.inflight.add(p);
    const done = () => this.inflight.delete(p);
    p.then(done, done);
    return p;
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.isClosed) return Promise.reject(new Error('已关闭'));
    return (this.dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('不支持存档'));
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        for (const s of [STORE_SLOTS, STORE_SLOTS_BAK, STORE_PREFS]) {
          if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('存档异常'));
    }));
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
      let err: Error | null = null;
      setup(
        tx,
        (v) => {
          result = v;
        },
        (e) => {
          err = e;
          tx.abort();
        },
      );
      tx.oncomplete = () => resolve(result);
      tx.onabort = tx.onerror = () => reject(err ?? tx.error ?? new Error('读写失败'));
    });
  }

  async close(): Promise<void> {
    this.isClosed = true;
    while (this.inflight.size > 0) await Promise.allSettled([...this.inflight]);
    if (this.dbPromise) {
      (await this.dbPromise).close();
      this.dbPromise = null;
    }
  }

  async initEnv(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      if (isCap() && 'serviceWorker' in navigator) {
        await Promise.all((await navigator.serviceWorker.getRegistrations()).map((r) => r.unregister()));
      }
    } catch { /* ignore */ }
    try {
      if (window.isSecureContext) await navigator.storage?.persist?.();
    } catch { /* ignore */ }
  }

  private withSlotWrite(
    slotId: SaveSlotId,
    fn: (pStore: IDBObjectStore, bStore: IDBObjectStore, pCur: unknown, pOk: boolean) => void,
  ): Promise<void> {
    return this.runTx<void>(SLOT_STORES, 'readwrite', (tx, finish, fail) => {
      const pStore = tx.objectStore(STORE_SLOTS);
      const bStore = tx.objectStore(STORE_SLOTS_BAK);
      const pReq = pStore.get(slotId);
      const bReq = bStore.get(slotId);
      const inspect = (raw: unknown): number => {
        if (!isNonEmptyStr(raw)) return 0;
        const r = deserializeSaveEnvelope(raw);
        if (!r.ok && r.code === 'UNSUPPORTED_FUTURE_VERSION') {
          fail(new FutureVersionProtectedError(r.message));
          return -1;
        }
        return r.ok ? 1 : 2;
      };
      bReq.onsuccess = () => {
        const pSt = inspect(pReq.result);
        if (pSt < 0 || (pSt === 0 && inspect(bReq.result) < 0)) return;
        fn(pStore, bStore, pReq.result, pSt === 1);
        finish();
      };
    });
  }

  saveSlot(
    slotId: SaveSlotId,
    state: GameState,
    options: { contentHash: string; savedAtIso?: string; extensions?: Record<string, unknown> },
  ): Promise<string> {
    return this.trackOp(async () => {
      const nextJson = serializeSaveEnvelope(state, {
        slotId,
        contentHash: options.contentHash,
        savedAtIso: options.savedAtIso ?? nowIso(),
        ...(options.extensions ? { extensions: options.extensions } : {}),
      });
      if (!this.isClosed) {
        await this.withSlotWrite(slotId, (pStore, bStore, pCur, pOk) => {
          if (pOk) bStore.put(pCur, slotId);
          pStore.put(nextJson, slotId);
        });
      }
      return nextJson;
    });
  }

  deleteSlot(slotId: SaveSlotId): Promise<void> {
    return this.trackOp(async () => {
      if (this.isClosed) return;
      await this.withSlotWrite(slotId, (pStore, bStore) => {
        pStore.delete(slotId);
        bStore.delete(slotId);
      });
    });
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

  loadSlot(slotId: SaveSlotId): Promise<LoadSlotOutcome> {
    return this.trackOp(async () => {
      if (this.isClosed) return { status: 'empty' };
      const [pRaw, bRaw] = await this.runTx<[unknown, unknown]>(SLOT_STORES, 'readonly', (tx, finish) => {
        const pReq = tx.objectStore(STORE_SLOTS).get(slotId);
        const bReq = tx.objectStore(STORE_SLOTS_BAK).get(slotId);
        bReq.onsuccess = () => finish([pReq.result, bReq.result]);
      });
      const hasP = isNonEmptyStr(pRaw);
      const hasB = isNonEmptyStr(bRaw);
      if (!hasP && !hasB) return { status: 'empty' };
      const tryBak = (reason: string): LoadSlotOutcome => {
        const r = deserializeSaveEnvelope(bRaw as string);
        return r.ok ? { status: 'ok', envelope: r.envelope, recoveredFromBackup: true, warningMessage: `主存档${reason}，已从备份恢复。` } : { status: 'error', error: r };
      };
      if (!hasP) return tryBak('缺失');
      const pRes = deserializeSaveEnvelope(pRaw);
      if (pRes.ok) return { status: 'ok', envelope: pRes.envelope, recoveredFromBackup: false };
      if (pRes.code !== 'UNSUPPORTED_FUTURE_VERSION' && hasB) {
        const bak = tryBak('异常');
        if (bak.status === 'ok') return bak;
      }
      return { status: 'error', error: pRes };
    });
  }

  async listSlots(reg: ContentRegistry): Promise<SlotSummary[]> {
    return Promise.all(
      ALL_SAVE_SLOT_IDS.map(async (slotId): Promise<SlotSummary> => {
        const base = { slotId, slotLabel: SLOT_DISPLAY_LABELS[slotId], recoveredFromBackup: false, savedAt: '' };
        const loaded = await this.loadSlot(slotId);
        if (loaded.status === 'empty') return { ...base, status: 'empty' };
        if (loaded.status === 'error') {
          return {
            ...base,
            status: loaded.error.code === 'UNSUPPORTED_FUTURE_VERSION' ? 'future_locked' : 'corrupt',
            warningMessage: loaded.error.message,
          };
        }
        const st = reconcileStateWithRegistry(loaded.envelope.state, reg);
        const charVm = selectCharacterTextSheet(st, reg);
        return {
          ...base,
          status: 'ok',
          recoveredFromBackup: loaded.recoveredFromBackup,
          savedAt: loaded.envelope.saved_at,
          playerName: charVm.name,
          sectName: charVm.sectName,
          realmName: charVm.realmName,
          age: charVm.age,
          locationName: reg.getNode(st.currentNodeId)?.name ?? st.currentNodeId,
          virtualTimeSec: st.virtualTimeSec,
          ...(loaded.warningMessage ? { warningMessage: loaded.warningMessage } : {}),
        };
      }),
    );
  }

  loadPreferences(): Promise<UiPreferences> {
    return this.trackOp(async () => {
      try {
        const raw = await this.runTx<unknown>([STORE_PREFS], 'readonly', (tx, finish) => {
          const req = tx.objectStore(STORE_PREFS).get(PREFS_KEY);
          req.onsuccess = () => finish(req.result);
        });
        if (typeof raw === 'string') return sanitizePreferences(JSON.parse(raw));
        if (isRec(raw)) return sanitizePreferences(raw);
      } catch { /* ignore */ }
      return { ...DEFAULT_UI_PREFERENCES, extensions: {} };
    });
  }

  savePreferences(prefs: UiPreferences): Promise<void> {
    return this.trackOp(async () => {
      if (this.isClosed) return;
      await this.runTx<void>([STORE_PREFS], 'readwrite', (tx, finish) => {
        tx.objectStore(STORE_PREFS).put(JSON.stringify(sanitizePreferences(prefs)), PREFS_KEY);
        finish();
      });
    });
  }

  exportJsonString(state: GameState, slotId: string, contentHash: string): string {
    return serializeSaveEnvelope(state, { slotId, contentHash, savedAtIso: nowIso() });
  }

  exportWxm1Code(state: GameState, contentHash: string, rumorTextById?: ReadonlyMap<string, string>): string {
    return encodeSaveCode(state, { contentHash, savedAtIso: nowIso(), ...(rumorTextById ? { rumorTextById } : {}) });
  }

  importJsonString = deserializeSaveEnvelope;
  importWxm1Code = decodeSaveCode;
}

export function triggerJsonDownload(filename: string, jsonContent: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const url = URL.createObjectURL(new Blob([jsonContent], { type: 'application/json;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const defaultPlatformAdapter = new WebPlatformAdapter();
