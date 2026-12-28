import type { ContentRegistry } from '@wuxia/content-schema';
import {
  decodeSaveCode,
  deserializeSaveEnvelope,
  encodeSaveCode,
  selectCharacterTextSheet,
  selectStatusHeader,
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
  auto: '自动卷宗',
  slot_1: '卷宗其一',
  slot_2: '卷宗其二',
  slot_3: '卷宗其三',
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
  | {
      status: 'empty';
    }
  | {
      status: 'error';
      error: DeserializeSaveError;
    };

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
  exportWxm1Code(state: GameState, contentHash: string): string;
  importJsonString(rawJson: string): SaveLoadResult;
  importWxm1Code(rawCode: string): SaveLoadResult;
}

/**
 * Forward-compatible empty SyncAdapter (M0 strictly zero accounts, zero network requests).
 */
export const noopSyncAdapter: SyncAdapter = {
  enabled: false,
};

const DB_NAME = 'wuxia_mud_local_v1';
const DB_VERSION = 1;
const STORE_SLOTS = 'slots';
const STORE_SLOTS_BAK = 'slots_bak';
const STORE_PREFS = 'prefs';
const PREFS_KEY = 'ui_preferences_v1';

function isValidTheme(v: unknown): v is ThemeId {
  return v === 'paper' || v === 'night' || v === 'terminal';
}

function isValidBodyFontSize(v: unknown): v is BodyFontSizePx {
  return v === 15 || v === 17 || v === 19 || v === 21;
}

function isValidCombatSpeed(v: unknown): v is CombatPlaybackSpeed {
  return v === 'beat' || v === 'fast' || v === 'instant';
}

function isValidHandMode(v: unknown): v is HandDockMode {
  return v === 'right' || v === 'left';
}

function sanitizePreferences(raw: unknown): UiPreferences {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_UI_PREFERENCES, extensions: {} };
  }
  const rec = raw as Record<string, unknown>;
  const knownKeys = new Set([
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
  const preservedExt: Record<string, unknown> =
    typeof rec['extensions'] === 'object' && rec['extensions'] !== null && !Array.isArray(rec['extensions'])
      ? { ...(rec['extensions'] as Record<string, unknown>) }
      : {};
  for (const [k, val] of Object.entries(rec)) {
    if (!knownKeys.has(k)) {
      preservedExt[k] = val;
    }
  }

  return {
    schemaVersion: 1,
    theme: isValidTheme(rec['theme']) ? rec['theme'] : DEFAULT_UI_PREFERENCES.theme,
    fontSizeBody: isValidBodyFontSize(rec['fontSizeBody'])
      ? rec['fontSizeBody']
      : DEFAULT_UI_PREFERENCES.fontSizeBody,
    combatSpeed: isValidCombatSpeed(rec['combatSpeed'])
      ? rec['combatSpeed']
      : DEFAULT_UI_PREFERENCES.combatSpeed,
    textFade: typeof rec['textFade'] === 'boolean' ? rec['textFade'] : DEFAULT_UI_PREFERENCES.textFade,
    handMode: isValidHandMode(rec['handMode']) ? rec['handMode'] : DEFAULT_UI_PREFERENCES.handMode,
    showCharGauge:
      typeof rec['showCharGauge'] === 'boolean'
        ? rec['showCharGauge']
        : DEFAULT_UI_PREFERENCES.showCharGauge,
    showCmdInput:
      typeof rec['showCmdInput'] === 'boolean'
        ? rec['showCmdInput']
        : DEFAULT_UI_PREFERENCES.showCmdInput,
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
  private readonly dbName: string;
  private dbPromise: Promise<IDBDatabase> | null = null;
  private readonly inflight = new Set<Promise<unknown>>();
  private isClosed = false;

  constructor(dbName = DB_NAME) {
    this.dbName = dbName;
  }

  private trackOp<T>(promise: Promise<T>): Promise<T> {
    this.inflight.add(promise);
    const cleanup = () => {
      this.inflight.delete(promise);
    };
    promise.then(cleanup, cleanup);
    return promise;
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.isClosed) {
      return Promise.reject(new Error('存档连接已关闭。'));
    }
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('当前运行环境不支持 IndexedDB 本地存储。'));
        return;
      }
      const req = indexedDB.open(this.dbName, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SLOTS)) {
          db.createObjectStore(STORE_SLOTS);
        }
        if (!db.objectStoreNames.contains(STORE_SLOTS_BAK)) {
          db.createObjectStore(STORE_SLOTS_BAK);
        }
        if (!db.objectStoreNames.contains(STORE_PREFS)) {
          db.createObjectStore(STORE_PREFS);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('打开本地存档库失败。'));
    });
    return this.dbPromise;
  }

  async close(): Promise<void> {
    this.isClosed = true;
    while (this.inflight.size > 0) {
      await Promise.allSettled([...this.inflight]);
    }
    if (!this.dbPromise) return;
    const db = await this.dbPromise;
    db.close();
    this.dbPromise = null;
  }

  async initEnv(): Promise<void> {
    if (typeof window === 'undefined') return;

    // Capacitor native guard: actively unregister any stale Service Workers in native container
    const maybeCap = (
      window as unknown as {
        Capacitor?: { isNativePlatform?: () => boolean };
      }
    ).Capacitor;
    if (maybeCap?.isNativePlatform?.() && 'serviceWorker' in navigator) {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      } catch {
        // Silent fallback in restricted WebView
      }
    }

    // Quietly request persistent storage on HTTPS / localhost; silent fallback on non-HTTPS
    if (window.isSecureContext && navigator.storage && typeof navigator.storage.persist === 'function') {
      try {
        await navigator.storage.persist();
      } catch {
        // Silent fallback
      }
    }
  }

  /**
   * Single-transaction atomic dual-table save:
   * 1. Reads current primary slot synchronously inside IDB readwrite transaction.
   * 2. Blocks overwriting if existing slot has a higher schema_version (future-version safety).
   * 3. Rotates verified valid primary payload to `slots_bak[slotId]`.
   * 4. Writes new serialized envelope to `slots[slotId]`.
   */
  async saveSlot(
    slotId: SaveSlotId,
    state: GameState,
    options: { contentHash: string; savedAtIso?: string; extensions?: Record<string, unknown> },
  ): Promise<string> {
    return this.trackOp(this.saveSlotInternal(slotId, state, options));
  }

  private async saveSlotInternal(
    slotId: SaveSlotId,
    state: GameState,
    options: { contentHash: string; savedAtIso?: string; extensions?: Record<string, unknown> },
  ): Promise<string> {
    const savedAtIso = options.savedAtIso ?? new Date().toISOString();
    const nextEnvelopeJson = serializeSaveEnvelope(state, {
      slotId,
      contentHash: options.contentHash,
      savedAtIso,
      ...(options.extensions ? { extensions: options.extensions } : {}),
    });
    if (this.isClosed) return nextEnvelopeJson;

    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_SLOTS, STORE_SLOTS_BAK], 'readwrite');
      const primaryStore = tx.objectStore(STORE_SLOTS);
      const backupStore = tx.objectStore(STORE_SLOTS_BAK);
      let futureErr: FutureVersionProtectedError | null = null;

      const getExistingReq = primaryStore.get(slotId);
      getExistingReq.onsuccess = () => {
        const existingRaw = getExistingReq.result;
        if (typeof existingRaw === 'string' && existingRaw.length > 0) {
          const check = deserializeSaveEnvelope(existingRaw);
          if (!check.ok && check.code === 'UNSUPPORTED_FUTURE_VERSION') {
            futureErr = new FutureVersionProtectedError(check.message);
            tx.abort();
            return;
          }
          if (check.ok) {
            backupStore.put(existingRaw, slotId);
          }
        }
        primaryStore.put(nextEnvelopeJson, slotId);
      };

      tx.oncomplete = () => resolve();
      tx.onabort = () => {
        if (futureErr) {
          reject(futureErr);
        } else {
          reject(tx.error ?? new Error('存档写入事务已中止。'));
        }
      };
      tx.onerror = () => {
        if (futureErr) {
          reject(futureErr);
        } else {
          reject(tx.error ?? new Error('存档写入本地数据库失败。'));
        }
      };
    });

    return nextEnvelopeJson;
  }

  async writeRawSlotForTesting(
    slotId: SaveSlotId,
    rawJson: string,
    target: 'primary' | 'backup' = 'primary',
  ): Promise<void> {
    const db = await this.openDb();
    const storeName = target === 'primary' ? STORE_SLOTS : STORE_SLOTS_BAK;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([storeName], 'readwrite');
      tx.objectStore(storeName).put(rawJson, slotId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('写入测试原始槽位失败。'));
    });
  }

  async loadSlot(slotId: SaveSlotId): Promise<LoadSlotOutcome> {
    return this.trackOp(this.loadSlotInternal(slotId));
  }

  private async loadSlotInternal(slotId: SaveSlotId): Promise<LoadSlotOutcome> {
    if (this.isClosed) return { status: 'empty' };
    const db = await this.openDb();
    const { primaryRaw, backupRaw } = await new Promise<{
      primaryRaw: unknown;
      backupRaw: unknown;
    }>((resolve, reject) => {
      const tx = db.transaction([STORE_SLOTS, STORE_SLOTS_BAK], 'readonly');
      const pReq = tx.objectStore(STORE_SLOTS).get(slotId);
      const bReq = tx.objectStore(STORE_SLOTS_BAK).get(slotId);
      tx.oncomplete = () =>
        resolve({
          primaryRaw: pReq.result,
          backupRaw: bReq.result,
        });
      tx.onerror = () => reject(tx.error ?? new Error('读取本地存档失败。'));
    });

    const hasPrimary = typeof primaryRaw === 'string' && primaryRaw.length > 0;
    const hasBackup = typeof backupRaw === 'string' && backupRaw.length > 0;

    if (!hasPrimary && !hasBackup) {
      return { status: 'empty' };
    }

    if (hasPrimary) {
      const primaryRes = deserializeSaveEnvelope(primaryRaw);
      if (primaryRes.ok) {
        return {
          status: 'ok',
          envelope: primaryRes.envelope,
          recoveredFromBackup: false,
        };
      }
      if (primaryRes.code === 'UNSUPPORTED_FUTURE_VERSION') {
        return {
          status: 'error',
          error: primaryRes,
        };
      }

      // Primary is corrupted -> attempt transparent fallback to verified .bak
      if (hasBackup) {
        const bakRes = deserializeSaveEnvelope(backupRaw);
        if (bakRes.ok) {
          return {
            status: 'ok',
            envelope: bakRes.envelope,
            recoveredFromBackup: true,
            warningMessage: '主卷宗校验异常，已自动回退至上一份完好备份卷宗（.bak）。',
          };
        }
      }

      return {
        status: 'error',
        error: primaryRes,
      };
    }

    // Primary missing but backup exists
    const bakRes = deserializeSaveEnvelope(backupRaw as string);
    if (bakRes.ok) {
      return {
        status: 'ok',
        envelope: bakRes.envelope,
        recoveredFromBackup: true,
        warningMessage: '主卷宗缺失，已自动从备份卷宗（.bak）恢复。',
      };
    }
    return {
      status: 'error',
      error: bakRes,
    };
  }

  async listSlots(reg: ContentRegistry): Promise<SlotSummary[]> {
    const summaries: SlotSummary[] = [];
    for (const slotId of ALL_SAVE_SLOT_IDS) {
      const label = SLOT_DISPLAY_LABELS[slotId];
      const loaded = await this.loadSlot(slotId);
      if (loaded.status === 'empty') {
        summaries.push({
          slotId,
          slotLabel: label,
          status: 'empty',
          recoveredFromBackup: false,
          savedAt: '',
        });
        continue;
      }

      if (loaded.status === 'error') {
        summaries.push({
          slotId,
          slotLabel: label,
          status: loaded.error.code === 'UNSUPPORTED_FUTURE_VERSION' ? 'future_locked' : 'corrupt',
          recoveredFromBackup: false,
          savedAt: '',
          warningMessage: loaded.error.message,
        });
        continue;
      }

      const st = loaded.envelope.state;
      const charVm = selectCharacterTextSheet(st, reg);
      const headerVm = selectStatusHeader(st, reg);
      const item: SlotSummary = {
        slotId,
        slotLabel: label,
        status: 'ok',
        recoveredFromBackup: loaded.recoveredFromBackup,
        savedAt: loaded.envelope.saved_at,
        playerName: charVm.name,
        sectName: charVm.sectName,
        realmName: charVm.realmName,
        age: charVm.age,
        locationName: headerVm.locationText,
        timeText: headerVm.timeText,
        virtualTimeSec: st.virtualTimeSec,
      };
      if (loaded.warningMessage) {
        item.warningMessage = loaded.warningMessage;
      }
      summaries.push(item);
    }
    return summaries;
  }

  async loadPreferences(): Promise<UiPreferences> {
    return this.trackOp(this.loadPreferencesInternal());
  }

  private async loadPreferencesInternal(): Promise<UiPreferences> {
    try {
      const db = await this.openDb();
      const raw = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction([STORE_PREFS], 'readonly');
        const req = tx.objectStore(STORE_PREFS).get(PREFS_KEY);
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error ?? new Error('读取界面偏好失败。'));
      });
      if (typeof raw === 'string') {
        return sanitizePreferences(JSON.parse(raw));
      }
      if (typeof raw === 'object' && raw !== null) {
        return sanitizePreferences(raw);
      }
    } catch {
      // Fallback safely to default reading preferences
    }
    return { ...DEFAULT_UI_PREFERENCES, extensions: {} };
  }

  async savePreferences(prefs: UiPreferences): Promise<void> {
    return this.trackOp(this.savePreferencesInternal(prefs));
  }

  private async savePreferencesInternal(prefs: UiPreferences): Promise<void> {
    if (this.isClosed) return;
    const db = await this.openDb();
    const payload = JSON.stringify(sanitizePreferences(prefs));
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_PREFS], 'readwrite');
      tx.objectStore(STORE_PREFS).put(payload, PREFS_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('保存界面偏好失败。'));
    });
  }

  exportJsonString(state: GameState, slotId: string, contentHash: string): string {
    return serializeSaveEnvelope(state, {
      slotId,
      contentHash,
      savedAtIso: new Date().toISOString(),
    });
  }

  exportWxm1Code(state: GameState, contentHash: string): string {
    return encodeSaveCode(state, {
      contentHash,
      savedAtIso: new Date().toISOString(),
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
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const defaultPlatformAdapter = new WebPlatformAdapter();
