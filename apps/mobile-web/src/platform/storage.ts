import type { ContentRegistry } from '@wuxia/content-schema';
import {
  decodeSaveCode,
  deserializeSaveEnvelope,
  encodeSaveCode,
  reconcileStateWithRegistry,
  selectCharacterTextSheet,
  serializeSaveEnvelope,
  unpackMap,
  type DeserializeSaveError,
  type GameState,
  type SaveEnvelope,
  type SaveLoadResult,
  type SyncAdapter,
} from '@wuxia/engine';

import { isCap } from './updateCheck.js';

export type SaveSlotId = 'auto' | 'slot_1' | 'slot_2' | 'slot_3';

export const SLOT_DISPLAY_LABELS = unpackMap('auto:档位1 slot_1:档位2 slot_2:档位3 slot_3:档位4') as Record<SaveSlotId, string>;

export const ALL_SAVE_SLOT_IDS: readonly SaveSlotId[] = Object.keys(SLOT_DISPLAY_LABELS) as SaveSlotId[];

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
const nowIso = () => new Date().toISOString();
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

const PREF_ENUMS: Record<string, readonly unknown[]> = {
  theme: 'paper night terminal'.split(' '),
  fontSizeBody: [15, 17, 19, 21],
  combatSpeed: 'beat fast instant'.split(' '),
  handMode: 'right left'.split(' '),
};

function sanitizePreferences(raw: unknown): UiPreferences {
  const res: Record<string, unknown> = { ...DEFAULT_UI_PREFERENCES, extensions: {} };
  if (!isRec(raw)) return res as unknown as UiPreferences;
  const ext: Record<string, unknown> = isRec(raw['extensions']) ? { ...raw['extensions'] } : {};
  for (const [k, v] of Object.entries(raw)) {
    if (!(k in res)) ext[k] = v;
    else if (PREF_ENUMS[k] ? PREF_ENUMS[k]!.includes(v) : typeof res[k] === 'boolean' && typeof v === 'boolean') res[k] = v;
  }
  res['extensions'] = ext;
  return res as unknown as UiPreferences;
}

const FUTURE_VER_CODE = 'UNSUPPORTED_FUTURE_VERSION';

export class FutureVersionProtectedError extends Error {
  readonly code = FUTURE_VER_CODE;
  constructor(message: string) {
    super(message);
    this.name = 'FutureVersionProtectedError';
  }
}

type Ctx = [string, Promise<IDBDatabase> | null, Set<Promise<unknown>>, boolean];

function trackOp<T>(c: Ctx, fn: (c: Ctx) => Promise<T>): Promise<T> {
  const p = fn(c);
  c[2].add(p);
  const done = () => c[2].delete(p);
  p.then(done, done);
  return p;
}

function openDb(c: Ctx): Promise<IDBDatabase> {
  if (c[3]) return Promise.reject(new Error('已关闭'));
  return (c[1] ??= new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('不支持存档'));
    const req = indexedDB.open(c[0], 1);
    req.onupgradeneeded = () => {
      for (const s of [...SLOT_STORES, STORE_PREFS]) {
        if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = db.onversionchange = () => {
        c[1] = null;
        db.close();
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('存档异常'));
  }).catch((e) => {
    c[1] = null;
    throw e;
  }));
}

async function runTx<T>(
  c: Ctx,
  stores: string[],
  mode: IDBTransactionMode,
  setup: (tx: IDBTransaction, finish: (val: T) => void, fail: (err: Error) => void) => void,
): Promise<T> {
  let db = await openDb(c);
  const mkTx = () => db.transaction(stores, mode);
  let tx: IDBTransaction;
  try {
    tx = mkTx();
  } catch {
    c[1] = null;
    db = await openDb(c);
    tx = mkTx();
  }
  return new Promise<T>((resolve, reject) => {
    let result!: T;
    let err: Error | null = null;
    setup(tx, (v) => { result = v; }, (e) => { err = e; tx.abort(); });
    tx.oncomplete = () => resolve(result);
    tx.onabort = tx.onerror = () => reject(err ?? tx.error ?? new Error('读写失败'));
  });
}

function putOne(c: Ctx, store: string, key: string, val: string): Promise<void> {
  return runTx<void>(c, [store], 'readwrite', (tx, finish) => {
    tx.objectStore(store).put(val, key);
    finish();
  });
}

function slotTx<T>(
  c: Ctx,
  mode: IDBTransactionMode,
  slotId: SaveSlotId,
  fn: (pStore: IDBObjectStore, bStore: IDBObjectStore, pVal: unknown, bVal: unknown, finish: (v: T) => void, fail: (e: Error) => void) => void,
): Promise<T> {
  return runTx<T>(c, SLOT_STORES, mode, (tx, finish, fail) => {
    const pStore = tx.objectStore(STORE_SLOTS);
    const bStore = tx.objectStore(STORE_SLOTS_BAK);
    const pReq = pStore.get(slotId);
    const bReq = bStore.get(slotId);
    bReq.onsuccess = () => fn(pStore, bStore, pReq.result, bReq.result, finish, fail);
  });
}

function withSlotWrite(
  c: Ctx,
  slotId: SaveSlotId,
  fn: (pStore: IDBObjectStore, bStore: IDBObjectStore, pCur: unknown, pOk: boolean) => void,
): Promise<void> {
  return slotTx<void>(c, 'readwrite', slotId, (pStore, bStore, pCur, bCur, finish, fail) => {
    const inspect = (raw: unknown): number => {
      if (!isStr(raw)) return 0;
      const r = deserializeSaveEnvelope(raw);
      if (!r.ok && r.code === FUTURE_VER_CODE) {
        fail(new FutureVersionProtectedError(r.message));
        return -1;
      }
      return r.ok ? 1 : 2;
    };
    const pSt = inspect(pCur);
    if (pSt < 0 || inspect(bCur) < 0) return;
    fn(pStore, bStore, pCur, pSt === 1);
    finish();
  });
}

export class WebPlatformAdapter implements PlatformAdapter {
  readonly sync: SyncAdapter = noopSyncAdapter;
  readonly metaStorageKey: string;
  private readonly c: Ctx;

  constructor(dbName = DB_NAME) {
    this.c = [dbName, null, new Set(), false];
    this.metaStorageKey = dbName === DB_NAME ? 'wuxia_auto_meta_v1' : `wuxia_auto_meta_v1:${dbName}`;
  }

  async close(): Promise<void> {
    const c = this.c;
    c[3] = true;
    while (c[2].size > 0) await Promise.allSettled([...c[2]]);
    if (c[1]) {
      const p = c[1];
      c[1] = null;
      await p.then((d) => d.close(), () => {});
    }
  }

  async initEnv(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      if (isCap() && 'serviceWorker' in navigator) await Promise.all((await navigator.serviceWorker.getRegistrations()).map((r) => r.unregister()));
    } catch { /* ignore */ }
    try {
      if (window.isSecureContext) await navigator.storage?.persist?.();
    } catch { /* ignore */ }
  }

  saveSlot(
    slotId: SaveSlotId,
    state: GameState,
    options: { contentHash: string; savedAtIso?: string; extensions?: Record<string, unknown> },
  ): Promise<string> {
    return trackOp(this.c, async (c) => {
      const nextJson = serializeSaveEnvelope(state, {
        slotId,
        contentHash: options.contentHash,
        savedAtIso: options.savedAtIso ?? nowIso(),
        ...(options.extensions ? { extensions: options.extensions } : {}),
      });
      if (!c[3]) {
        await withSlotWrite(c, slotId, (p, b, cur, ok) => {
          if (ok) b.put(cur, slotId);
          p.put(nextJson, slotId);
        });
      }
      return nextJson;
    });
  }

  deleteSlot(slotId: SaveSlotId): Promise<void> {
    return trackOp(this.c, async (c) => {
      if (!c[3]) await withSlotWrite(c, slotId, (p, b) => { p.delete(slotId); b.delete(slotId); });
    });
  }

  async writeRawSlotForTesting(slotId: SaveSlotId, rawJson: string, target: 'primary' | 'backup' = 'primary'): Promise<void> {
    await putOne(this.c, target === 'primary' ? STORE_SLOTS : STORE_SLOTS_BAK, slotId, rawJson);
  }

  loadSlot(slotId: SaveSlotId): Promise<LoadSlotOutcome> {
    return trackOp(this.c, async (c) => {
      if (c[3]) return { status: 'empty' };
      const [pRaw, bRaw] = await slotTx<[unknown, unknown]>(c, 'readonly', slotId, (_p, _b, pv, bv, finish) => finish([pv, bv]));
      const hasP = isStr(pRaw);
      if (!hasP && !isStr(bRaw)) return { status: 'empty' };
      const tryBak = (reason: string): LoadSlotOutcome => {
        const r = deserializeSaveEnvelope(bRaw as string);
        return r.ok ? { status: 'ok', envelope: r.envelope, recoveredFromBackup: true, warningMessage: `主存档${reason}，已从备份恢复。` } : { status: 'error', error: r };
      };
      if (!hasP) return tryBak('缺失');
      const pRes = deserializeSaveEnvelope(pRaw);
      if (pRes.ok) return { status: 'ok', envelope: pRes.envelope, recoveredFromBackup: false };
      if (pRes.code !== FUTURE_VER_CODE && isStr(bRaw)) {
        const bak = tryBak('异常');
        if (bak.status === 'ok' || (bak.status === 'error' && bak.error.code === FUTURE_VER_CODE)) return bak;
      }
      return { status: 'error', error: pRes };
    });
  }

  async listSlots(reg: ContentRegistry): Promise<SlotSummary[]> {
    return Promise.all(
      ALL_SAVE_SLOT_IDS.map(async (slotId): Promise<SlotSummary> => {
        const base = { slotId, slotLabel: SLOT_DISPLAY_LABELS[slotId], recoveredFromBackup: false, savedAt: '' };
        const loaded = await this.loadSlot(slotId);
        if (loaded.status !== 'ok') {
          return loaded.status === 'empty'
            ? { ...base, status: 'empty' }
            : { ...base, status: loaded.error.code === FUTURE_VER_CODE ? 'future_locked' : 'corrupt', warningMessage: loaded.error.message };
        }
        const st = reconcileStateWithRegistry(loaded.envelope.state, reg);
        const { name: playerName, sectName, realmName, age } = selectCharacterTextSheet(st, reg);
        return {
          ...base,
          status: 'ok',
          recoveredFromBackup: loaded.recoveredFromBackup,
          savedAt: loaded.envelope.saved_at,
          playerName,
          sectName,
          realmName,
          age,
          locationName: reg.getNode(st.currentNodeId)?.name ?? st.currentNodeId,
          virtualTimeSec: st.virtualTimeSec,
          ...(loaded.warningMessage ? { warningMessage: loaded.warningMessage } : {}),
        };
      }),
    );
  }

  loadPreferences(): Promise<UiPreferences> {
    return trackOp(this.c, async (c) => {
      try {
        const raw = await runTx<unknown>(c, [STORE_PREFS], 'readonly', (tx, finish) => {
          const req = tx.objectStore(STORE_PREFS).get(PREFS_KEY);
          req.onsuccess = () => finish(req.result);
        });
        if (typeof raw === 'string' || isRec(raw)) return sanitizePreferences(typeof raw === 'string' ? JSON.parse(raw) : raw);
      } catch { /* ignore */ }
      return { ...DEFAULT_UI_PREFERENCES, extensions: {} };
    });
  }

  savePreferences(prefs: UiPreferences): Promise<void> {
    return trackOp(this.c, async (c) => {
      if (!c[3]) await putOne(c, STORE_PREFS, PREFS_KEY, JSON.stringify(sanitizePreferences(prefs)));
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
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const defaultPlatformAdapter = new WebPlatformAdapter();
