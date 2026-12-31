import { deflateSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  bytesToBase64Url,
  crc32Hex,
  stringToUtf8Bytes,
  utf8BytesToString,
} from '../src/hash.js';
import { createRngState } from '../src/prng.js';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  ENGINE_VERSION,
  MAX_RAW_WXM1_INPUT_LENGTH,
  MAX_WXM1_LENGTH,
  WXM1_PREFIX,
  decodeSaveCode,
  deserializeSaveEnvelope,
  encodeSaveCode,
  serializeSaveEnvelope,
} from '../src/save.js';
import type { GameState } from '../src/state-types.js';

function makeSampleState(): GameState {
  return {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    rngState: createRngState(20261227),
    virtualTimeSec: 12600,
    digestClockRemSec: 0,
    cultivationClockRemSec: 0,
    cultivationTimeFracSec: 0,
    currentNodeId: 'demo_west',
    previousNodeId: 'demo_inn',
    homeNodeId: 'demo_west',
    visitedNodeIds: ['demo_west', 'demo_inn', 'demo_north'],
    inspectedOnceIds: ['box_01'],
    player: {
      name: '陆沉',
      gender: 0,
      age: 18,
      ageProgressSec: 4200,
      baseStr: 22,
      baseAgi: 20,
      baseInt: 20,
      baseBon: 18,
      baseFac: 21,
      baseLuc: 18,
      donateTimes: 0,
      hp: 310,
      maxhp: 340,
      fullHp: 340,
      fp: 520,
      maxfp: 640,
      fpPlus: 30,
      mp: 0,
      maxmp: 0,
      mpPlus: 0,
      food: 300,
      water: 280,
      exp: 210000,
      potential: 4500,
      gold: 1850,
      morals: 142,
      sectId: null,
      skills: {
        basic_sword: { level: 115, progress: 12 },
        basic_dodge: { level: 95, progress: 8 },
        basic_parry: { level: 90, progress: 4 },
        basic_force: { level: 100, progress: 20 },
      },
      equippedSkills: {
        unarmed: null,
        weapon: 'basic_sword',
        dodge: 'basic_dodge',
        force: 'basic_force',
        parry: 'basic_parry',
        magic: null,
      },
      equippedGear: {
        weapon: 'iron_sword',
        clothes: 'cloth_robe',
        vest: null,
        accessory: null,
        shoes: null,
        belt: null,
        cloak: null,
        rod: null,
      },
    },
    inventory: [
      { itemId: 'mantou', quantity: 5 },
      { itemId: 'jinchuang_yao', quantity: 3 },
      { itemId: 'iron_sword', quantity: 1 },
    ],
    keyCollectibles: ['jade_token_1'],
    overflowStash: [],
    npcOverrides: {
      demo_ruffian: { defeatedCount: 2, killed: true },
    },
    flags: { met_instructor: true, opened_box: true },
    vars: { spars_won: 3 },
    rumors: [{ id: 'r1', text: '听说北郊林道夜里有恶徒出没。' }],
    recentLogs: Array.from({ length: 50 }, (_, i) => `第${i + 1}条：你在安平镇街巷缓步而行，微风拂面，听见茶客谈论江湖风波。`),
    activeDialogue: null,
    activeCombat: null,
    offlineSession: null,
    config: {
      paceMode: 'fast',
      combatFreeActionMode: 'balanced',
      npcCombatEntryMode: 'dual',
      briefMode: 'first_full_revisit_brief',
    },
    eventSeq: 88,
    extensions: { customTag: 'keep-me' },
  };
}

describe('SaveEnvelope Serialization, Integrity, and Migration', () => {
  it('roundtrips SaveEnvelope with SHA-256 checksum and preserves unknown extensions', () => {
    const state = makeSampleState();
    const raw = serializeSaveEnvelope(state, {
      slotId: 'slot_1',
      contentHash: 'abc1234567890def',
      savedAtIso: '2026-12-28T00:10:00+08:00',
      extensions: { extraMeta: 42 },
    });

    const loaded = deserializeSaveEnvelope(raw);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.envelope.engine_version).toBe(ENGINE_VERSION);
    expect(ENGINE_VERSION).toBe('1.0.10');
    expect(loaded.envelope.state.player.name).toBe('陆沉');
    expect(loaded.envelope.state.recentLogs).toHaveLength(50);
    expect(loaded.envelope.extensions['extraMeta']).toBe(42);
    expect(loaded.envelope.state.extensions['customTag']).toBe('keep-me');
  });

  it('v0.1.2: roundtrips SaveEnvelope.extensions.wallIdle & ActiveCombatState.preSpar while keeping WXM1 free of wall-clock anchors', () => {
    const state = makeSampleState();
    state.activeCombat = {
      enemyId: 'npc_mentor',
      mode: 'spar',
      round: 2,
      turn: 'player',
      phase: 'active',
      enemyHp: 200,
      enemyMaxHp: 260,
      enemyFullHp: 260,
      enemyFp: 180,
      enemyMaxFp: 200,
      enemyFpPlus: 8,
      playerStunRounds: 0,
      enemyStunRounds: 0,
      playerCooldowns: {},
      escapeFailCount: 0,
      usedItemThisRound: false,
      switchedSkillThisRound: false,
      preSpar: { hp: 310, maxhp: 340, fp: 520, mp: 0 },
    };

    const wallIdle = {
      eventSeq: 88,
      lastTickWallMs: 1_735_400_000_000,
      maxSeenWallMs: 1_735_400_000_000,
      carry: [120, 450, 900],
      tabId: 'tab_abc',
    };
    const raw = serializeSaveEnvelope(state, {
      slotId: 'auto',
      contentHash: 'abc1234567890def',
      savedAtIso: '2026-12-29T08:00:00+08:00',
      extensions: { wallIdle },
    });
    const loaded = deserializeSaveEnvelope(raw);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.envelope.extensions['wallIdle']).toEqual(wallIdle);
    expect(loaded.envelope.state.activeCombat?.preSpar).toEqual({ hp: 310, maxhp: 340, fp: 520, mp: 0 });

    // WXM1 export strips extensions.wallIdle (returns empty extensions on import) and keeps preSpar cleanly
    const code = encodeSaveCode(state, {
      contentHash: 'abc1234567890def',
      savedAtIso: '2026-12-29T08:00:00+08:00',
    });
    expect(code.length).toBeLessThanOrEqual(MAX_WXM1_LENGTH);
    const decoded = decodeSaveCode(code);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.envelope.extensions).toEqual({});
    expect(decoded.envelope.state.activeCombat?.preSpar).toEqual({ hp: 310, maxhp: 340, fp: 520, mp: 0 });
  });

  it('rejects corrupt JSON, tampered state checksum, and future schema versions', () => {
    expect(deserializeSaveEnvelope('{bad-json').ok).toBe(false);

    const raw = serializeSaveEnvelope(makeSampleState(), {
      slotId: 'slot_1',
      contentHash: 'hash1',
      savedAtIso: '2026-12-28T00:10:00+08:00',
    });

    const tampered = raw.replace('"gold":1850', '"gold":999999');
    const tamperedRes = deserializeSaveEnvelope(tampered);
    expect(tamperedRes.ok).toBe(false);
    if (!tamperedRes.ok) {
      expect(tamperedRes.code).toBe('CHECKSUM_MISMATCH');
    }

    const futureObj = JSON.parse(raw) as Record<string, unknown>;
    futureObj['schema_version'] = CURRENT_SAVE_SCHEMA_VERSION + 1;
    const futureRes = deserializeSaveEnvelope(JSON.stringify(futureObj));
    expect(futureRes.ok).toBe(false);
    if (!futureRes.ok) {
      expect(futureRes.code).toBe('UNSUPPORTED_FUTURE_VERSION');
      expect(futureRes.detectedVersion).toBe(CURRENT_SAVE_SCHEMA_VERSION + 1);
    }
  });
});

describe('WXM1 Compact Save Code (fflate + CRC32)', () => {
  it('strips recentLogs, stays strictly <= 3,000 chars, and roundtrips cleanly', () => {
    const state = makeSampleState();
    const code = encodeSaveCode(state, {
      contentHash: 'deadbeefcafebabe',
      savedAtIso: '2026-12-28T00:10:00+08:00',
    });

    expect(code.startsWith('WXM1.')).toBe(true);
    expect(code.length).toBeLessThanOrEqual(MAX_WXM1_LENGTH);

    const decoded = decodeSaveCode(code);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.envelope.state.player.name).toBe('陆沉');
    expect(decoded.envelope.state.player.exp).toBe(210000);
    expect(decoded.envelope.state.recentLogs).toEqual([]);
  });

  it('rejects truncated or single-character tampered WXM1 codes', () => {
    const code = encodeSaveCode(makeSampleState(), {
      contentHash: 'deadbeef',
      savedAtIso: '2026-12-28T00:10:00+08:00',
    });

    const truncated = decodeSaveCode(code.slice(0, -1));
    expect(truncated.ok).toBe(false);

    const parts = code.split('.');
    const mid = parts[1] ?? '';
    const flippedChar = mid[0] === 'A' ? 'B' : 'A';
    const tampered = `${parts[0]}.${flippedChar}${mid.slice(1)}.${parts[2]}`;
    const tamperedRes = decodeSaveCode(tampered);
    expect(tamperedRes.ok).toBe(false);
    if (!tamperedRes.ok) {
      expect(tamperedRes.code).toBe('CODE_CHECKSUM_MISMATCH');
    }

    const badFormat = decodeSaveCode('INVALID_CODE');
    expect(badFormat.ok).toBe(false);
  });

  it('blocks deflate zip-bomb payloads, oversized inputs, truncated state payloads, and malformed UTF-8 continuation bytes (M0-W2-E-03 / E-05)', () => {
    // 1) Deflate zip-bomb: small valid-CRC WXM1 code decompressing to 1.5 MB -> MUST be rejected safely!
    const bombJson = JSON.stringify({ v: 1, h: 'bomb', t: 'now', s: { pad: 'A'.repeat(1_500_000) } });
    const bombCompressed = deflateSync(stringToUtf8Bytes(bombJson), { level: 9 });
    const bombCode = `${WXM1_PREFIX}.${bytesToBase64Url(bombCompressed)}.${crc32Hex(bombCompressed)}`;
    expect(bombCode.length).toBeLessThan(3000);
    const bombRes = decodeSaveCode(bombCode);
    expect(bombRes.ok).toBe(false);
    if (!bombRes.ok) {
      expect(bombRes.code).toBe('DECOMPRESS_FAILED');
    }

    // 2) Valid-CRC truncated state missing player.skills / inventory / config -> MUST return ok:false!
    const shallowPayload = JSON.stringify({
      v: 1,
      h: 'test',
      t: 'now',
      s: {
        currentNodeId: 'node_hub',
        rngState: [1, 2, 3, 4],
        player: { name: '残缺', hp: 100 },
      },
    });
    const shallowCompressed = deflateSync(stringToUtf8Bytes(shallowPayload), { level: 9 });
    const shallowCode = `${WXM1_PREFIX}.${bytesToBase64Url(shallowCompressed)}.${crc32Hex(shallowCompressed)}`;
    const shallowRes = decodeSaveCode(shallowCode);
    expect(shallowRes.ok).toBe(false);
    if (!shallowRes.ok) {
      expect(shallowRes.code).toBe('INVALID_ENVELOPE');
    }

    // 3) Oversized raw code rejected before decode
    const hugeRes = decodeSaveCode(`${WXM1_PREFIX}.${'A'.repeat(MAX_RAW_WXM1_INPUT_LENGTH)}.deadbeef`);
    expect(hugeRes.ok).toBe(false);

    // 4) Malformed UTF-8 continuation byte throws cleanly
    expect(() => utf8BytesToString(new Uint8Array([0xc2, 0x20]))).toThrow();
    expect(() => utf8BytesToString(new Uint8Array([0xe4, 0x20, 0x80]))).toThrow();
    expect(() => utf8BytesToString(new Uint8Array([0xf0, 0x90, 0x20, 0x80]))).toThrow();
  });
});
