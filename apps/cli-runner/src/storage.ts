import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  deserializeSaveEnvelope,
  serializeSaveEnvelope,
  type GameState,
  type SaveEnvelope,
} from '@wuxia/engine';

const SLOT_ID_PATTERN = /^[a-zA-Z0-9_-]{1,32}$/;

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_CLI_SAVE_DIR = resolve(MODULE_DIR, '..', '.saves');

export interface SaveSlotWriteResult {
  ok: true;
  filePath: string;
  backupPath?: string;
}

export interface SaveSlotWriteError {
  ok: false;
  error: string;
}

export interface SaveSlotReadResult {
  ok: true;
  envelope: SaveEnvelope;
  filePath: string;
  recoveredFromBackup: boolean;
}

export interface SaveSlotReadError {
  ok: false;
  error: string;
  code?: string;
}

export function validateSlotId(slotId: string): boolean {
  return SLOT_ID_PATTERN.test(slotId);
}

export function resolveSafeSlotPaths(
  saveDir: string,
  slotId: string,
): { primaryPath: string; backupPath: string; resolvedDir: string } | null {
  if (!validateSlotId(slotId)) {
    return null;
  }
  const resolvedDir = resolve(saveDir);
  const primaryPath = resolve(resolvedDir, `${slotId}.json`);
  const backupPath = resolve(resolvedDir, `${slotId}.json.bak`);
  const dirPrefix = resolvedDir.endsWith(sep) ? resolvedDir : `${resolvedDir}${sep}`;

  if (!primaryPath.startsWith(dirPrefix) || !backupPath.startsWith(dirPrefix)) {
    return null;
  }
  return { primaryPath, backupPath, resolvedDir };
}

/**
 * Atomic file write: write temp -> fsync -> atomic rename (cleans up temp on error).
 */
function atomicWriteUtf8(targetPath: string, content: string): void {
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Math.floor(performance.now() * 1000)}`;
  let fd: number | null = null;
  try {
    fd = openSync(tmpPath, 'w', 0o644);
    writeFileSync(fd, content, { encoding: 'utf8' });
    fsyncSync(fd);
    closeSync(fd);
    fd = null;
    renameSync(tmpPath, targetPath);
  } catch (err) {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // ignore close failure on unwind
      }
    }
    if (existsSync(tmpPath)) {
      try {
        unlinkSync(tmpPath);
      } catch {
        // ignore cleanup failure
      }
    }
    throw err;
  }
}

export function saveSlotAtomically(
  state: GameState,
  options: {
    saveDir: string;
    slotId: string;
    contentHash: string;
    savedAtIso: string;
  },
): SaveSlotWriteResult | SaveSlotWriteError {
  const paths = resolveSafeSlotPaths(options.saveDir, options.slotId);
  if (!paths) {
    return {
      ok: false,
      error: `非法存档槽位标识「${options.slotId}」（仅允许 1–32 位字母、数字、下划线或短横线，禁止路径穿越）。`,
    };
  }

  try {
    mkdirSync(paths.resolvedDir, { recursive: true });

    let backupWritten = false;
    if (existsSync(paths.primaryPath)) {
      const existingRaw = readFileSync(paths.primaryPath, 'utf8');
      const existingCheck = deserializeSaveEnvelope(existingRaw);
      if (!existingCheck.ok && existingCheck.code === 'UNSUPPORTED_FUTURE_VERSION') {
        return {
          ok: false,
          error: existingCheck.message,
        };
      }
      if (existingCheck.ok) {
        atomicWriteUtf8(paths.backupPath, existingRaw);
        backupWritten = true;
      }
    }

    const serialized = serializeSaveEnvelope(state, {
      slotId: options.slotId,
      contentHash: options.contentHash,
      savedAtIso: options.savedAtIso,
    });
    atomicWriteUtf8(paths.primaryPath, serialized);

    return backupWritten
      ? { ok: true, filePath: paths.primaryPath, backupPath: paths.backupPath }
      : { ok: true, filePath: paths.primaryPath };
  } catch (err) {
    return {
      ok: false,
      error: `写入存档失败：${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export function loadSlotWithBackupFallback(options: {
  saveDir: string;
  slotId: string;
}): SaveSlotReadResult | SaveSlotReadError {
  const paths = resolveSafeSlotPaths(options.saveDir, options.slotId);
  if (!paths) {
    return {
      ok: false,
      error: `非法存档槽位标识「${options.slotId}」（仅允许 1–32 位字母、数字、下划线或短横线，禁止路径穿越）。`,
    };
  }

  let primaryError: string | undefined;
  let primaryErrorCode: string | undefined;

  if (existsSync(paths.primaryPath)) {
    try {
      const raw = readFileSync(paths.primaryPath, 'utf8');
      const res = deserializeSaveEnvelope(raw);
      if (res.ok) {
        return {
          ok: true,
          envelope: res.envelope,
          filePath: paths.primaryPath,
          recoveredFromBackup: false,
        };
      }
      primaryError = res.message;
      primaryErrorCode = res.code;
      // Never silently downgrade a future-version save using an older .bak!
      if (res.code === 'UNSUPPORTED_FUTURE_VERSION') {
        return { ok: false, error: res.message, code: res.code };
      }
    } catch (err) {
      primaryError = err instanceof Error ? err.message : String(err);
    }
  }

  if (existsSync(paths.backupPath)) {
    try {
      const bakRaw = readFileSync(paths.backupPath, 'utf8');
      const bakRes = deserializeSaveEnvelope(bakRaw);
      if (bakRes.ok) {
        return {
          ok: true,
          envelope: bakRes.envelope,
          filePath: paths.backupPath,
          recoveredFromBackup: true,
        };
      }
      return {
        ok: false,
        error: `主存档与备份存档均已损坏（主档：${primaryError ?? '缺失'}；备档：${bakRes.message}）。`,
        code: bakRes.code,
      };
    } catch (err) {
      return {
        ok: false,
        error: `读取备份存档失败：${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  return {
    ok: false,
    error: primaryError
      ? `主存档校验失败且无可用备份：${primaryError}`
      : `未找到存档槽位「${options.slotId}」。`,
    ...(primaryErrorCode ? { code: primaryErrorCode } : {}),
  };
}
