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
const nowIso = () => new Date().toISOString();

function sanitizePreferences(raw: unknown): UiPreferences {
  const d = DEFAULT_UI_PREFERENCES;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ...d, extensions: {} };
  const r = raw as Record<string, unknown>;
  const extRaw = r['extensions'];
  const ext: Record<string, unknown> =
    typeof extRaw === 'object' && extRaw !== null && !Array.isArray(extRaw)
      ? { ...(extRaw as Record<string, unknown>) }
      : {};
  for (const [k, v] of Object.entries(r)) if (!(k in d)) ext[k] = v;
  const pick = <T>(v: unknown, vals: readonly T[], fb: T): T =>
    vals.includes(v as T) ? (v as T) : fb;
  const b = (k: 'textFade' | 'showCharGauge' | 'showCmdInput') =>
    typeof r[k] === 'boolean' ? (r[k] as boolean) : d[k];
  return {
    schemaVersion: 1,
    theme: pick(r['theme'], ['paper', 'night', 'terminal'] as const, d.theme),
    fontSizeBody: pick(r['fontSizeBody'], [15, 17, 19, 21] as const, d.fontSizeBody),
    combatSpeed: pick(r['combatSpeed'], ['beat', 'fast', 'instant'] as const, d.combatSpeed),
    textFade: b('textFade'),
    handMode: pick(r['handMode'], ['right', 'left'] as const, d.handMode),
    showCharGauge: b('showCharGauge'),
    showCmdInput: b('showCmdInput'),
    extensions: ext,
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

  private trackOp<T>(fn: () => Promise<T>): Promise<T> {
    const p = fn();
    this.inflight.add(p);
    const done = () => this.inflight.delete(p);
    p.then(done, done);
    return p;
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.isClosed) return Promise.reject(new Error('连接已关闭'));
    return (
      this.dbPromise ??
      (this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
        if (typeof indexedDB === 'undefined') return reject(new Error('不支持本地存档'));
        const req = indexedDB.open(this.dbName, DB_VERSION);
        req.onupgradeneeded = () => {
          for (const s of [STORE_SLOTS, STORE_SLOTS_BAK, STORE_PREFS]) {
            if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('打开存档失败'));
      }))
    );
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
    } catch {
      /* ignore */
    }
    try {
      if (window.isSecureContext) await navigator.storage?.persist?.();
    } catch {
      /* ignore */
    }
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
      const [pRaw, bRaw] = await this.runTx<[unknown, unknown]>(
        [STORE_SLOTS, STORE_SLOTS_BAK],
        'readonly',
        (tx, finish) => {
          const pReq = tx.objectStore(STORE_SLOTS).get(slotId);
          const bReq = tx.objectStore(STORE_SLOTS_BAK).get(slotId);
          bReq.onsuccess = () => finish([pReq.result, bReq.result]);
        },
      );
      const hasP = typeof pRaw === 'string' && pRaw.length > 0;
      const hasB = typeof bRaw === 'string' && bRaw.length > 0;
      if (!hasP && !hasB) return { status: 'empty' };
      const tryBak = (msg: string): LoadSlotOutcome => {
        const bRes = deserializeSaveEnvelope(bRaw as string);
        return bRes.ok
          ? { status: 'ok', envelope: bRes.envelope, recoveredFromBackup: true, warningMessage: msg }
          : { status: 'error', error: bRes };
      };
      if (hasP) {
        const pRes = deserializeSaveEnvelope(pRaw);
        if (pRes.ok) return { status: 'ok', envelope: pRes.envelope, recoveredFromBackup: false };
        if (pRes.code !== 'UNSUPPORTED_FUTURE_VERSION' && hasB) {
          const bak = tryBak('主存档异常，已从备份恢复。');
          if (bak.status === 'ok') return bak;
        }
        return { status: 'error', error: pRes };
      }
      return tryBak('主存档缺失，已从备份恢复。');
    });
  }

  async listSlots(reg: ContentRegistry): Promise<SlotSummary[]> {
    const out: SlotSummary[] = [];
    for (const slotId of ALL_SAVE_SLOT_IDS) {
      const base = { slotId, slotLabel: SLOT_DISPLAY_LABELS[slotId], recoveredFromBackup: false, savedAt: '' };
      const loaded = await this.loadSlot(slotId);
      if (loaded.status === 'empty') {
        out.push({ ...base, status: 'empty' });
      } else if (loaded.status === 'error') {
        out.push({
          ...base,
          status: loaded.error.code === 'UNSUPPORTED_FUTURE_VERSION' ? 'future_locked' : 'corrupt',
          warningMessage: loaded.error.message,
        });
      } else {
        const st = reconcileStateWithRegistry(loaded.envelope.state, reg);
        const charVm = selectCharacterTextSheet(st, reg);
        out.push({
          ...base,
          status: 'ok',
          recoveredFromBackup: loaded.recoveredFromBackup,
          savedAt: loaded.envelope.saved_at,
          playerName: charVm.name,
          realmName: charVm.realmName,
          age: charVm.age,
          locationName: reg.getNode(st.currentNodeId)?.name ?? st.currentNodeId,
          virtualTimeSec: st.virtualTimeSec,
          ...(loaded.warningMessage ? { warningMessage: loaded.warningMessage } : {}),
        });
      }
    }
    return out;
  }

  loadPreferences(): Promise<UiPreferences> {
    return this.trackOp(async () => {
      try {
        const raw = await this.runTx<unknown>([STORE_PREFS], 'readonly', (tx, finish) => {
          const req = tx.objectStore(STORE_PREFS).get(PREFS_KEY);
          req.onsuccess = () => finish(req.result);
        });
        if (typeof raw === 'string') return sanitizePreferences(JSON.parse(raw));
        if (raw && typeof raw === 'object') return sanitizePreferences(raw);
      } catch {
        /* ignore */
      }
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
