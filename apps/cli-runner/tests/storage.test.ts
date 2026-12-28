import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { createNewGame } from '@wuxia/engine';
import { afterEach, describe, expect, it } from 'vitest';
import {
  loadSlotWithBackupFallback,
  resolveSafeSlotPaths,
  saveSlotAtomically,
  validateSlotId,
} from '../src/storage.js';

const tempDirs: string[] = [];

function makeTempSaveDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'wuxia-cli-saves-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('CLI Atomic Save Storage & Path Traversal Guards', () => {
  it('rejects illegal slot IDs and path traversal attempts', () => {
    const dir = makeTempSaveDir();
    expect(validateSlotId('slot_1')).toBe(true);
    expect(validateSlotId('auto-backup_02')).toBe(true);
    expect(validateSlotId('../escape')).toBe(false);
    expect(validateSlotId('a/b')).toBe(false);
    expect(validateSlotId('a\\b')).toBe(false);
    expect(validateSlotId('')).toBe(false);
    expect(resolveSafeSlotPaths(dir, '../evil')).toBeNull();
  });

  it('writes saves atomically, maintains .bak backup, and auto-recovers when primary is corrupted', () => {
    const dir = makeTempSaveDir();
    const reg = loadAnpingDemoRegistry();
    const s1 = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 22, bon: 18 }, seed: 101 },
      reg,
    );
    s1.player.gold = 123;

    const w1 = saveSlotAtomically(s1, {
      saveDir: dir,
      slotId: 'slot_1',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-28T01:00:00Z',
    });
    expect(w1.ok).toBe(true);
    if (!w1.ok) return;
    expect(w1.backupPath).toBeUndefined();

    // Second save creates .bak from first valid primary
    const s2 = { ...s1, player: { ...s1.player, gold: 456 } };
    const w2 = saveSlotAtomically(s2, {
      saveDir: dir,
      slotId: 'slot_1',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-28T01:05:00Z',
    });
    expect(w2.ok).toBe(true);
    if (!w2.ok) return;
    expect(w2.backupPath).toBeDefined();

    // Normal load returns latest primary (gold=456)
    const rOk = loadSlotWithBackupFallback({ saveDir: dir, slotId: 'slot_1' });
    expect(rOk.ok).toBe(true);
    if (!rOk.ok) return;
    expect(rOk.recoveredFromBackup).toBe(false);
    expect(rOk.envelope.state.player.gold).toBe(456);

    // Corrupt primary file -> load auto-falls back to .bak (gold=123)!
    writeFileSync(w2.filePath, '{corrupt-truncated-json', 'utf8');
    const rBak = loadSlotWithBackupFallback({ saveDir: dir, slotId: 'slot_1' });
    expect(rBak.ok).toBe(true);
    if (!rBak.ok) return;
    expect(rBak.recoveredFromBackup).toBe(true);
    expect(rBak.envelope.state.player.gold).toBe(123);
  });

  it('refuses to overwrite or downgrade a future schema_version save', () => {
    const dir = makeTempSaveDir();
    const reg = loadAnpingDemoRegistry();
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 22, bon: 18 }, seed: 202 },
      reg,
    );
    const w1 = saveSlotAtomically(s, {
      saveDir: dir,
      slotId: 'future_slot',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-28T01:00:00Z',
    });
    expect(w1.ok).toBe(true);
    if (!w1.ok) return;

    // Tamper schema_version to v99 (future version)
    const raw = JSON.parse(readFileSync(w1.filePath, 'utf8')) as Record<string, unknown>;
    raw['schema_version'] = 99;
    writeFileSync(w1.filePath, JSON.stringify(raw), 'utf8');

    const loadRes = loadSlotWithBackupFallback({ saveDir: dir, slotId: 'future_slot' });
    expect(loadRes.ok).toBe(false);
    if (!loadRes.ok) {
      expect(loadRes.code).toBe('UNSUPPORTED_FUTURE_VERSION');
    }

    const overwriteRes = saveSlotAtomically(s, {
      saveDir: dir,
      slotId: 'future_slot',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-28T01:10:00Z',
    });
    expect(overwriteRes.ok).toBe(false);
  });
});
