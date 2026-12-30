import type { ContentRegistry } from '@wuxia/content-schema';
import { Inflate, deflateSync } from 'fflate';
import { CUSTOM_WEAPON_ITEM_ID, resolvePlayerItemDef } from './forge.js';
import {
  base64UrlToBytes,
  bytesToBase64Url,
  crc32Hex,
  sha256Hex,
  stringToUtf8Bytes,
  utf8BytesToString,
} from './hash.js';
import type { GameState, GearSlotKey, SaveEnvelope, SkillSlotKey } from './state-types.js';
import { cloneState, markNodeVisited } from './state-utils.js';
import { syncPlayerDerivedCaps } from './stats.js';

export const CURRENT_SAVE_SCHEMA_VERSION = 1;
export const ENGINE_VERSION = '1.0.4';
export const WXM1_PREFIX = 'WXM1';
export const MAX_WXM1_LENGTH = 3000;
export const MAX_RAW_WXM1_INPUT_LENGTH = 16_384;
export const MAX_RAW_SAVE_JSON_LENGTH = 2 * 1024 * 1024;
export const MAX_WXM1_DECOMPRESSED_BYTES = 256 * 1024;

export type SaveMigrationFn = (rawState: Record<string, unknown>) => Record<string, unknown>;

export interface DeserializeSaveResult {
  ok: true;
  envelope: SaveEnvelope;
  migratedFrom?: number;
}

export interface DeserializeSaveError {
  ok: false;
  code:
    | 'INVALID_JSON'
    | 'INVALID_ENVELOPE'
    | 'CHECKSUM_MISMATCH'
    | 'UNSUPPORTED_FUTURE_VERSION'
    | 'MIGRATION_FAILED'
    | 'INVALID_CODE_FORMAT'
    | 'CODE_CHECKSUM_MISMATCH'
    | 'DECOMPRESS_FAILED';
  message: string;
  detectedVersion?: number;
}

export type SaveLoadResult = DeserializeSaveResult | DeserializeSaveError;

const DEFAULT_MIGRATIONS: Record<number, SaveMigrationFn> = {};

function canonicalStateJson(state: GameState): string {
  return JSON.stringify(state);
}

export function serializeSaveEnvelope(
  state: GameState,
  options: {
    slotId: string;
    contentHash: string;
    savedAtIso: string;
    extensions?: Record<string, unknown>;
  },
): string {
  const payloadJson = canonicalStateJson(state);
  const envelope: SaveEnvelope = {
    schema_version: CURRENT_SAVE_SCHEMA_VERSION,
    engine_version: ENGINE_VERSION,
    content_hash: options.contentHash,
    slot_id: options.slotId,
    saved_at: options.savedAtIso,
    checksum_sha256: sha256Hex(payloadJson),
    state,
    extensions: options.extensions ? { ...options.extensions } : {},
  };
  return JSON.stringify(envelope);
}

export function deserializeSaveEnvelope(
  rawJson: string,
  migrations: Record<number, SaveMigrationFn> = DEFAULT_MIGRATIONS,
): SaveLoadResult {
  if (typeof rawJson !== 'string' || rawJson.length > MAX_RAW_SAVE_JSON_LENGTH) {
    return { ok: false, code: 'INVALID_JSON', message: '存档内容过大或格式无效，无法读取。' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, code: 'INVALID_JSON', message: '存档内容格式有误或已损坏，无法读取。' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, code: 'INVALID_ENVELOPE', message: '存档内容结构不完整，无法读取。' };
  }

  const record = parsed as Record<string, unknown>;
  const version = record['schema_version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, code: 'INVALID_ENVELOPE', message: '存档缺少版本号，无法读取。' };
  }

  if (version > CURRENT_SAVE_SCHEMA_VERSION) {
    return {
      ok: false,
      code: 'UNSUPPORTED_FUTURE_VERSION',
      detectedVersion: version,
      message: `该存档版本（v${version}）高于当前游戏（v${CURRENT_SAVE_SCHEMA_VERSION}），已拒绝覆盖写入以保护进度，请更新游戏后再读档。`,
    };
  }

  const rawState = record['state'];
  const checksum = record['checksum_sha256'];
  if (typeof rawState !== 'object' || rawState === null || Array.isArray(rawState) || typeof checksum !== 'string') {
    return { ok: false, code: 'INVALID_ENVELOPE', message: '存档缺少关键进度数据，无法读取。' };
  }

  const computedChecksum = sha256Hex(JSON.stringify(rawState));
  if (computedChecksum !== checksum) {
    return {
      ok: false,
      code: 'CHECKSUM_MISMATCH',
      message: '存档内容损坏或已被修改，无法读取。',
    };
  }

  let workingState = rawState as Record<string, unknown>;
  let currentVer = version;
  while (currentVer < CURRENT_SAVE_SCHEMA_VERSION) {
    const migrate = migrations[currentVer];
    if (!migrate) {
      return {
        ok: false,
        code: 'MIGRATION_FAILED',
        message: `暂不支持从旧版存档（v${currentVer}）直接升级，请更新游戏后再试。`,
      };
    }
    try {
      workingState = migrate(workingState);
      currentVer += 1;
    } catch (err) {
      return {
        ok: false,
        code: 'MIGRATION_FAILED',
        message: `旧版存档升级失败：${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (!isValidCoreGameState(workingState)) {
    return { ok: false, code: 'INVALID_ENVELOPE', message: '存档核心数据残缺，无法读取。' };
  }

  const validatedState = workingState;

  const preservedExtensions =
    typeof record['extensions'] === 'object' && record['extensions'] !== null && !Array.isArray(record['extensions'])
      ? { ...(record['extensions'] as Record<string, unknown>) }
      : {};

  const envelope: SaveEnvelope = {
    schema_version: CURRENT_SAVE_SCHEMA_VERSION,
    engine_version: typeof record['engine_version'] === 'string' ? record['engine_version'] : ENGINE_VERSION,
    content_hash: typeof record['content_hash'] === 'string' ? record['content_hash'] : '',
    slot_id: typeof record['slot_id'] === 'string' ? record['slot_id'] : 'slot_1',
    saved_at: typeof record['saved_at'] === 'string' ? record['saved_at'] : '',
    checksum_sha256: sha256Hex(JSON.stringify(validatedState)),
    state: validatedState,
    extensions: preservedExtensions,
  };

  return version < CURRENT_SAVE_SCHEMA_VERSION
    ? { ok: true, envelope, migratedFrom: version }
    : { ok: true, envelope };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isStringOrNull(v: unknown): v is string | null {
  return v === null || typeof v === 'string';
}

function isValidInventoryArray(v: unknown): boolean {
  if (!Array.isArray(v)) return false;
  return v.every(
    (entry) =>
      isPlainObject(entry) &&
      typeof entry['itemId'] === 'string' &&
      entry['itemId'].length > 0 &&
      isFiniteNumber(entry['quantity']) &&
      entry['quantity'] >= 0,
  );
}

function isValidStringArray(v: unknown): boolean {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

const REQUIRED_SKILL_SLOTS = ['unarmed', 'weapon', 'dodge', 'force', 'parry', 'magic'] as const;
const REQUIRED_GEAR_SLOTS = [
  'weapon',
  'clothes',
  'vest',
  'accessory',
  'shoes',
  'belt',
  'cloak',
  'rod',
] as const;

const REQUIRED_PLAYER_NUMERIC_FIELDS = [
  'age',
  'baseStr',
  'baseAgi',
  'baseInt',
  'baseBon',
  'baseFac',
  'baseLuc',
  'donateTimes',
  'hp',
  'maxhp',
  'fullHp',
  'fp',
  'maxfp',
  'fpPlus',
  'mp',
  'maxmp',
  'mpPlus',
  'food',
  'water',
  'exp',
  'potential',
  'gold',
  'morals',
] as const;

function isValidOfflineSession(v: unknown): boolean {
  if (!isPlainObject(v)) return false;
  if (v['kind'] !== 'meditate_fp' && v['kind'] !== 'practice') return false;
  if (!isFiniteNumber(v['startedAtUnixMs']) || v['startedAtUnixMs'] < 0) return false;
  if (v['kind'] === 'practice') {
    return typeof v['skillId'] === 'string' && v['skillId'].length > 0;
  }
  return v['skillId'] === undefined || typeof v['skillId'] === 'string';
}

function isValidActiveDialogue(v: unknown): boolean {
  if (!isPlainObject(v)) return false;
  return (
    typeof v['dialogueId'] === 'string' &&
    v['dialogueId'].length > 0 &&
    typeof v['npcId'] === 'string' &&
    v['npcId'].length > 0 &&
    typeof v['nodeId'] === 'string' &&
    v['nodeId'].length > 0 &&
    isFiniteNumber(v['lineIndex']) &&
    v['lineIndex'] >= 0
  );
}

const REQUIRED_ACTIVE_COMBAT_NUMBERS = [
  'round',
  'enemyHp',
  'enemyMaxHp',
  'enemyFullHp',
  'enemyFp',
  'enemyMaxFp',
  'enemyFpPlus',
  'playerStunRounds',
  'enemyStunRounds',
  'escapeFailCount',
] as const;

const VALID_COMBAT_STATUS_KINDS = new Set([
  'atk',
  'pdef',
  'hit',
  'eva',
  'str',
  'agi',
  'phantom_dodge',
  'disarm',
  'poison',
]);

const VALID_WEAPON_TYPES = new Set(['sword', 'blade', 'staff', 'whip']);
const VALID_INFIX_KINDS = new Set(['zhuixing', 'liufeng', 'guiyuan', 'handu']);
const VALID_SUFFIX_STATS = new Set(['str', 'agi', 'int', 'bon', 'face']);

function isValidCustomWeaponSpec(v: unknown): boolean {
  if (!isPlainObject(v)) return false;
  return (
    typeof v['id'] === 'string' &&
    v['id'].length > 0 &&
    typeof v['weaponType'] === 'string' &&
    VALID_WEAPON_TYPES.has(v['weaponType']) &&
    typeof v['baseName'] === 'string' &&
    v['baseName'].length > 0 &&
    isFiniteNumber(v['prefixIndex']) &&
    typeof v['prefixName'] === 'string' &&
    typeof v['infixKind'] === 'string' &&
    VALID_INFIX_KINDS.has(v['infixKind']) &&
    typeof v['infixName'] === 'string' &&
    isFiniteNumber(v['infixValue']) &&
    typeof v['suffixStat'] === 'string' &&
    VALID_SUFFIX_STATS.has(v['suffixStat']) &&
    isFiniteNumber(v['suffixValue']) &&
    isFiniteNumber(v['atk']) &&
    isFiniteNumber(v['reforgeCount'])
  );
}

const ACTIVE_BOUNTY_STRINGS = [
  'id',
  'issuerNpcId',
  'targetNodeId',
  'targetNodeName',
  'targetName',
  'targetTitle',
  'enemyId',
] as const;
const ACTIVE_BOUNTY_NUMBERS = [
  'scaledExp',
  'scaledHp',
  'scaledAtk',
  'scaledPdef',
  'scaledStr',
  'scaledAgi',
  'scaledInt',
  'scaledBon',
  'scaledEffLv',
  'rewardGold',
  'rewardExp',
  'rewardPot',
  'moralsDelta',
] as const;
const GROWTH_TRACK_NUMBERS = [
  'playerActions',
  'roundsFought',
  'directHitsLanded',
  'piercedHits',
  'directDamageDealt',
  'internalInjuryDealt',
] as const;

function isValidActiveBounty(v: unknown): boolean {
  if (!isPlainObject(v)) return false;
  return (
    (v['track'] === 'righteous' || v['track'] === 'evil') &&
    (v['status'] === 'active' || v['status'] === 'completed') &&
    ACTIVE_BOUNTY_STRINGS.every((k) => typeof v[k] === 'string') &&
    ACTIVE_BOUNTY_NUMBERS.every((k) => isFiniteNumber(v[k]))
  );
}

function isValidActiveCombat(v: unknown): boolean {
  if (!isPlainObject(v)) return false;
  if (typeof v['enemyId'] !== 'string' || v['enemyId'].length === 0) return false;
  if (v['mode'] !== 'spar' && v['mode'] !== 'duel') return false;
  if (v['turn'] !== 'player' && v['turn'] !== 'enemy') return false;
  if (v['phase'] !== 'active' && v['phase'] !== 'post_combat_choice') return false;
  for (const key of REQUIRED_ACTIVE_COMBAT_NUMBERS) {
    if (!isFiniteNumber(v[key])) return false;
  }
  if (typeof v['usedItemThisRound'] !== 'boolean' || typeof v['switchedSkillThisRound'] !== 'boolean') {
    return false;
  }
  const cds = v['playerCooldowns'];
  if (!isPlainObject(cds)) return false;
  if (!Object.values(cds).every((cd) => isFiniteNumber(cd))) return false;
  if (v['enemyCooldowns'] !== undefined) {
    const eCds = v['enemyCooldowns'];
    if (!isPlainObject(eCds) || !Object.values(eCds).every((cd) => isFiniteNumber(cd))) {
      return false;
    }
  }
  if (v['activeStatuses'] !== undefined) {
    const statuses = v['activeStatuses'];
    if (
      !Array.isArray(statuses) ||
      !statuses.every(
        (st) =>
          isPlainObject(st) &&
          typeof st['id'] === 'string' &&
          (st['side'] === 'player' || st['side'] === 'enemy') &&
          typeof st['kind'] === 'string' &&
          VALID_COMBAT_STATUS_KINDS.has(st['kind']) &&
          isFiniteNumber(st['delta']) &&
          isFiniteNumber(st['remainingRounds']) &&
          (st['sourceName'] === undefined || typeof st['sourceName'] === 'string'),
      )
    ) {
      return false;
    }
  }
  if (v['preSpar'] !== undefined) {
    const snap = v['preSpar'];
    if (
      !isPlainObject(snap) ||
      !isFiniteNumber(snap['hp']) ||
      !isFiniteNumber(snap['maxhp']) ||
      !isFiniteNumber(snap['fp']) ||
      !isFiniteNumber(snap['mp']) ||
      snap['hp'] < 0 ||
      snap['maxhp'] < 1 ||
      snap['fp'] < 0 ||
      snap['mp'] < 0 ||
      (snap['fpPlus'] !== undefined && (!isFiniteNumber(snap['fpPlus']) || snap['fpPlus'] < 0))
    ) {
      return false;
    }
  }
  if (v['growthTrack'] !== undefined) {
    const gt = v['growthTrack'];
    if (
      !isPlainObject(gt) ||
      !GROWTH_TRACK_NUMBERS.every((k) => isFiniteNumber(gt[k]) && gt[k] >= 0) ||
      !isPlainObject(gt['usedSkills']) ||
      !Object.values(gt['usedSkills']).every((n) => isFiniteNumber(n) && n >= 0)
    ) {
      return false;
    }
  }
  return true;
}

function isValidCoreGameState(raw: unknown): raw is GameState {
  if (!isPlainObject(raw)) return false;

  if (
    !isFiniteNumber(raw['schemaVersion']) ||
    !isFiniteNumber(raw['virtualTimeSec']) ||
    !isFiniteNumber(raw['digestClockRemSec']) ||
    !isFiniteNumber(raw['cultivationClockRemSec']) ||
    !isFiniteNumber(raw['cultivationTimeFracSec']) ||
    !isFiniteNumber(raw['eventSeq'])
  ) {
    return false;
  }

  if (
    raw['restCooldownUntilSec'] !== undefined &&
    (!isFiniteNumber(raw['restCooldownUntilSec']) || raw['restCooldownUntilSec'] < 0)
  ) {
    return false;
  }

  if (raw['cooldowns'] !== undefined) {
    const cds = raw['cooldowns'];
    if (!isPlainObject(cds) || !Object.values(cds).every((v) => isFiniteNumber(v) && v >= 0)) {
      return false;
    }
  }

  const rng = raw['rngState'];
  if (!Array.isArray(rng) || rng.length !== 4 || !rng.every((n) => typeof n === 'number' && Number.isInteger(n))) {
    return false;
  }

  if (
    typeof raw['currentNodeId'] !== 'string' ||
    raw['currentNodeId'].length === 0 ||
    typeof raw['homeNodeId'] !== 'string' ||
    raw['homeNodeId'].length === 0 ||
    !isStringOrNull(raw['previousNodeId'])
  ) {
    return false;
  }

  if (
    !isValidStringArray(raw['visitedNodeIds']) ||
    !isValidStringArray(raw['inspectedOnceIds']) ||
    !isValidStringArray(raw['keyCollectibles']) ||
    !isValidStringArray(raw['recentLogs']) ||
    !isValidInventoryArray(raw['inventory']) ||
    !isValidInventoryArray(raw['overflowStash'])
  ) {
    return false;
  }

  const rumors = raw['rumors'];
  if (
    !Array.isArray(rumors) ||
    !rumors.every(
      (r) =>
        isPlainObject(r) &&
        typeof r['id'] === 'string' &&
        typeof r['text'] === 'string' &&
        (r['status'] === undefined || r['status'] === 'active' || r['status'] === 'resolved'),
    )
  ) {
    return false;
  }

  if (
    !isPlainObject(raw['npcOverrides']) ||
    !isPlainObject(raw['flags']) ||
    !isPlainObject(raw['vars']) ||
    !isPlainObject(raw['extensions'])
  ) {
    return false;
  }

  const cfg = raw['config'];
  if (!isPlainObject(cfg)) return false;
  if (
    (cfg['paceMode'] !== 'fast' && cfg['paceMode'] !== 'classic') ||
    (cfg['combatFreeActionMode'] !== 'balanced' && cfg['combatFreeActionMode'] !== 'classic_free') ||
    (cfg['npcCombatEntryMode'] !== 'dual' && cfg['npcCombatEntryMode'] !== 'single') ||
    (cfg['briefMode'] !== 'first_full_revisit_brief' && cfg['briefMode'] !== 'always_full')
  ) {
    return false;
  }

  if (raw['activeDialogue'] !== null && !isValidActiveDialogue(raw['activeDialogue'])) return false;
  if (raw['activeCombat'] !== null && !isValidActiveCombat(raw['activeCombat'])) return false;
  if (raw['activeBounty'] !== undefined && raw['activeBounty'] !== null && !isValidActiveBounty(raw['activeBounty'])) {
    return false;
  }
  if (raw['completedEndings'] !== undefined && !isValidStringArray(raw['completedEndings'])) {
    return false;
  }
  if (raw['offlineSession'] !== null && !isValidOfflineSession(raw['offlineSession'])) return false;

  const p = raw['player'];
  if (!isPlainObject(p)) return false;
  if (typeof p['name'] !== 'string') return false;
  if (p['gender'] !== 0 && p['gender'] !== 1 && p['gender'] !== 2) return false;
  if (!isStringOrNull(p['sectId'])) return false;
  if (p['teacherId'] !== undefined && !isStringOrNull(p['teacherId'])) return false;
  if (
    p['customWeapon'] !== undefined &&
    p['customWeapon'] !== null &&
    !isValidCustomWeaponSpec(p['customWeapon'])
  ) {
    return false;
  }
  if (
    p['pendingCustomWeapon'] !== undefined &&
    p['pendingCustomWeapon'] !== null &&
    !isValidCustomWeaponSpec(p['pendingCustomWeapon'])
  ) {
    return false;
  }

  for (const field of REQUIRED_PLAYER_NUMERIC_FIELDS) {
    if (!isFiniteNumber(p[field])) return false;
  }
  if (
    p['ageProgressSec'] !== undefined &&
    (!isFiniteNumber(p['ageProgressSec']) || p['ageProgressSec'] < 0)
  ) {
    return false;
  }

  const skills = p['skills'];
  if (!isPlainObject(skills)) return false;
  for (const entry of Object.values(skills)) {
    if (
      !isPlainObject(entry) ||
      !isFiniteNumber(entry['level']) ||
      !isFiniteNumber(entry['progress']) ||
      (entry['tuitionPaidLevel'] !== undefined &&
        (!isFiniteNumber(entry['tuitionPaidLevel']) || entry['tuitionPaidLevel'] < 0))
    ) {
      return false;
    }
  }

  const eqSkills = p['equippedSkills'];
  if (!isPlainObject(eqSkills)) return false;
  for (const slot of REQUIRED_SKILL_SLOTS) {
    if (!isStringOrNull(eqSkills[slot])) return false;
  }

  const eqGear = p['equippedGear'];
  if (!isPlainObject(eqGear)) return false;
  for (const slot of REQUIRED_GEAR_SLOTS) {
    if (!isStringOrNull(eqGear[slot])) return false;
  }

  return true;
}

/**
 * Streaming bounded inflate to completely neutralize deflate zip-bomb OOM attacks.
 */
function inflateBounded(compressed: Uint8Array, maxBytes: number): Uint8Array | null {
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let overflowed = false;

  const inflater = new Inflate((chunk) => {
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      overflowed = true;
      throw new Error('DECOMPRESS_LIMIT_EXCEEDED');
    }
    chunks.push(chunk);
  });

  const CHUNK_SIZE = 1024;
  try {
    for (let offset = 0; offset < compressed.length; offset += CHUNK_SIZE) {
      const end = Math.min(offset + CHUNK_SIZE, compressed.length);
      const isFinal = end === compressed.length;
      inflater.push(compressed.subarray(offset, end), isFinal);
      if (overflowed) return null;
    }
    if (compressed.length === 0) {
      inflater.push(new Uint8Array(0), true);
    }
  } catch {
    return null;
  }

  if (overflowed) return null;
  const out = new Uint8Array(totalBytes);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/**
 * Encode a compact clipboard-safe save code (WXM1.<b64url>.<crc32>).
 * - Strips display-only `recentLogs`
 * - [ENG-V100-01] Strips static rumor text matching `rumorTextById` to empty string `''`
 *   (strictly preserving string type so `isValidCoreGameState` never rejects it; restored by `reconcileStateWithRegistry`).
 */
export function encodeSaveCode(
  state: GameState,
  options: {
    contentHash: string;
    savedAtIso: string;
    rumorTextById?: ReadonlyMap<string, string>;
  },
): string {
  const compactRumors = state.rumors.map((r) => {
    const staticText = options.rumorTextById?.get(r.id);
    if (staticText !== undefined && staticText === r.text) {
      return r.status !== undefined ? { id: r.id, text: '', status: r.status } : { id: r.id, text: '' };
    }
    return { ...r };
  });

  const compactState: GameState = {
    ...state,
    rumors: compactRumors,
    recentLogs: [],
  };
  // Trim empty optional fields for tighter WXM1 payload while keeping every required key intact
  if (compactState.cooldowns && Object.keys(compactState.cooldowns).length === 0) {
    delete compactState.cooldowns;
  }
  if (compactState.activeBounty === null) {
    delete compactState.activeBounty;
  }
  if (compactState.completedEndings && compactState.completedEndings.length === 0) {
    delete compactState.completedEndings;
  }
  const compactPlayer = { ...compactState.player };
  if (compactPlayer.teacherId === null) {
    delete compactPlayer.teacherId;
  }
  if (compactPlayer.customWeapon === null) {
    delete compactPlayer.customWeapon;
  }
  if (compactPlayer.pendingCustomWeapon === null) {
    delete compactPlayer.pendingCustomWeapon;
  }
  compactState.player = compactPlayer;

  const payloadObj = {
    v: CURRENT_SAVE_SCHEMA_VERSION,
    h: options.contentHash.slice(0, 16),
    t: options.savedAtIso,
    s: compactState,
  };
  const rawBytes = stringToUtf8Bytes(JSON.stringify(payloadObj));
  const compressed = deflateSync(rawBytes, { level: 9 });
  const encoded = bytesToBase64Url(compressed);
  const checksum = crc32Hex(compressed);
  return `${WXM1_PREFIX}.${encoded}.${checksum}`;
}

export function decodeSaveCode(
  rawCode: string,
  migrations: Record<number, SaveMigrationFn> = DEFAULT_MIGRATIONS,
): SaveLoadResult {
  if (typeof rawCode !== 'string' || rawCode.length > MAX_RAW_WXM1_INPUT_LENGTH) {
    return {
      ok: false,
      code: 'INVALID_CODE_FORMAT',
      message: `存档码过长（最多 ${MAX_RAW_WXM1_INPUT_LENGTH} 字），请确认没有多粘贴其它内容。`,
    };
  }

  const trimmed = rawCode.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== WXM1_PREFIX) {
    return {
      ok: false,
      code: 'INVALID_CODE_FORMAT',
      message: '存档码格式有误，请确认以 WXM1. 开头并完整粘贴。',
    };
  }

  const encoded = parts[1] ?? '';
  const expectedCrc = (parts[2] ?? '').toLowerCase();
  if (!encoded || !/^[0-9a-f]{8}$/.test(expectedCrc)) {
    return {
      ok: false,
      code: 'INVALID_CODE_FORMAT',
      message: '存档码不完整，可能被截断，请重新完整复制。',
    };
  }

  let compressed: Uint8Array;
  try {
    compressed = base64UrlToBytes(encoded);
  } catch {
    return {
      ok: false,
      code: 'INVALID_CODE_FORMAT',
      message: '存档码粘贴有误或包含多余字符，请重新复制。',
    };
  }

  const actualCrc = crc32Hex(compressed);
  if (actualCrc !== expectedCrc) {
    return {
      ok: false,
      code: 'CODE_CHECKSUM_MISMATCH',
      message: '存档码内容有误或已被改动，请确认完整复制后再试。',
    };
  }

  const rawBytes = inflateBounded(compressed, MAX_WXM1_DECOMPRESSED_BYTES);
  if (!rawBytes) {
    return {
      ok: false,
      code: 'DECOMPRESS_FAILED',
      message: '存档码内容损坏或数据异常，无法还原。',
    };
  }

  let jsonText: string;
  try {
    jsonText = utf8BytesToString(rawBytes);
  } catch {
    return {
      ok: false,
      code: 'DECOMPRESS_FAILED',
      message: '存档码内容损坏，无法读取。',
    };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(jsonText);
  } catch {
    return { ok: false, code: 'INVALID_JSON', message: '存档码内容损坏，无法读取。' };
  }

  if (!isPlainObject(payload)) {
    return { ok: false, code: 'INVALID_ENVELOPE', message: '存档码格式无效，无法读取。' };
  }
  const ver = payload['v'];
  const rawState = payload['s'];
  if (typeof ver !== 'number' || !Number.isInteger(ver) || !isPlainObject(rawState)) {
    return { ok: false, code: 'INVALID_ENVELOPE', message: '存档码缺少版本或进度数据，无法读取。' };
  }

  const wrappedEnvelope = JSON.stringify({
    schema_version: ver,
    engine_version: ENGINE_VERSION,
    content_hash: typeof payload['h'] === 'string' ? payload['h'] : '',
    slot_id: 'imported_code',
    saved_at: typeof payload['t'] === 'string' ? payload['t'] : '',
    checksum_sha256: sha256Hex(JSON.stringify(rawState)),
    state: rawState,
    extensions: {},
  });

  return deserializeSaveEnvelope(wrappedEnvelope, migrations);
}

/**
 * Pure 5-facet save-state reconciler ([ENG-V020-04]):
 * Run AFTER SHA-256 verification when loading/importing saves against a newer ContentRegistry
 * (e.g. migrating v0.1.2 3-node saves into v0.2.0 12-node wuxia-world without crashing or losing progress).
 */
export function reconcileStateWithRegistry(
  state: GameState,
  reg: ContentRegistry,
): GameState {
  const next = cloneState(state);

  // Normalize optional ageProgressSec for legacy saves
  if (!isFiniteNumber(next.player.ageProgressSec) || next.player.ageProgressSec < 0) {
    next.player.ageProgressSec = 0;
  }

  // Facet 1: Nodes & navigation history
  const starterNodeId = reg.balance.character.starter_node_id;
  const respawnNodeId = reg.getNode(reg.balance.character.respawn_node_id)
    ? reg.balance.character.respawn_node_id
    : starterNodeId;

  if (!reg.getNode(next.currentNodeId)) {
    next.currentNodeId = starterNodeId;
    next.previousNodeId = null;
  }
  if (!reg.getNode(next.homeNodeId)) {
    next.homeNodeId = respawnNodeId;
  }
  if (next.previousNodeId !== null && !reg.getNode(next.previousNodeId)) {
    next.previousNodeId = null;
  }
  next.visitedNodeIds = next.visitedNodeIds.filter((id) => reg.getNode(id) !== undefined);
  markNodeVisited(next, next.currentNodeId);

  const validActionIds = new Set<string>();
  for (const node of reg.nodes) {
    for (const ins of node.inline_inspectables) {
      validActionIds.add(ins.action_id);
    }
  }
  next.inspectedOnceIds = next.inspectedOnceIds.filter((aid) => validActionIds.has(aid));

  // Facet 2: Active dialogue (clears if dialogue/node missing OR speaker NPC moved out of current node!)
  if (next.activeDialogue !== null) {
    const curNode = reg.getNode(next.currentNodeId);
    const dlg = reg.getDialogue(next.activeDialogue.dialogueId);
    const npc = reg.getNpc(next.activeDialogue.npcId);
    const npcPresentHere = Boolean(curNode && curNode.npcs.includes(next.activeDialogue.npcId));
    if (!dlg || !dlg.nodes[next.activeDialogue.nodeId] || !npc || !npcPresentHere) {
      next.activeDialogue = null;
    }
  }

  // [ENG-V100-01] Losslessly backfill static rumor texts stripped by WXM1 encodeSaveCode
  for (const r of next.rumors) {
    if (!r.text) {
      const staticText = reg.rumorTextById.get(r.id);
      if (staticText !== undefined) {
        r.text = staticText;
      }
    }
  }

  // Validate activeBounty against current registry (clear if target node or issuer NPC removed)
  if (next.activeBounty) {
    if (
      !reg.getNode(next.activeBounty.targetNodeId) ||
      !reg.getNpc(next.activeBounty.issuerNpcId)
    ) {
      next.activeBounty = null;
    }
  }

  // Facet 3: Active combat (preserve dynamic bounty combat targets as well as static NPCs)
  if (next.activeCombat !== null) {
    const isBountyEnemy =
      next.activeBounty != null && next.activeBounty.enemyId === next.activeCombat.enemyId;
    if (!isBountyEnemy && !reg.getNpc(next.activeCombat.enemyId)) {
      next.activeCombat = null;
    } else {
      for (const moveId of Object.keys(next.activeCombat.playerCooldowns)) {
        if (!reg.getActiveMove(moveId)) {
          delete next.activeCombat.playerCooldowns[moveId];
        }
      }
      if (next.activeCombat.enemyCooldowns) {
        for (const moveId of Object.keys(next.activeCombat.enemyCooldowns)) {
          if (!reg.getActiveMove(moveId)) {
            delete next.activeCombat.enemyCooldowns[moveId];
          }
        }
      }
      if (next.activeCombat.growthTrack) {
        for (const skillId of Object.keys(next.activeCombat.growthTrack.usedSkills)) {
          if (!reg.getSkill(skillId)) {
            delete next.activeCombat.growthTrack.usedSkills[skillId];
          }
        }
      }
    }
  }

  // Facet 4: Legacy offline session
  if (next.offlineSession !== null) {
    if (
      next.offlineSession.kind === 'practice' &&
      (!next.offlineSession.skillId || !reg.getSkill(next.offlineSession.skillId))
    ) {
      next.offlineSession = null;
    }
  }

  // Facet 5: Skills, equipped skills, inventory, keyCollectibles, overflowStash, equippedGear, sect, teacher, customWeapon
  for (const skillId of Object.keys(next.player.skills)) {
    if (!reg.getSkill(skillId)) {
      delete next.player.skills[skillId];
    }
  }
  for (const slot of REQUIRED_SKILL_SLOTS as readonly SkillSlotKey[]) {
    const eqId = next.player.equippedSkills[slot];
    if (eqId !== null && (!reg.getSkill(eqId) || !next.player.skills[eqId])) {
      next.player.equippedSkills[slot] = null;
    }
  }

  // [ENG-V100-03] Resolve items via resolvePlayerItemDef so custom_weapon_player is NEVER pruned!
  const hasValidCustomWeapon =
    next.player.customWeapon != null && next.player.customWeapon.id === CUSTOM_WEAPON_ITEM_ID;
  const isKnownPlayerItem = (itemId: string): boolean =>
    (hasValidCustomWeapon && itemId === CUSTOM_WEAPON_ITEM_ID) || reg.getItem(itemId) !== undefined;

  next.inventory = next.inventory.filter(
    (entry) => isKnownPlayerItem(entry.itemId) && entry.quantity > 0,
  );
  next.overflowStash = next.overflowStash.filter(
    (entry) => isKnownPlayerItem(entry.itemId) && entry.quantity > 0,
  );
  next.keyCollectibles = next.keyCollectibles.filter((id) => reg.getItem(id) !== undefined);

  const ownedItemIds = new Set(next.inventory.map((entry) => entry.itemId));
  for (const slot of REQUIRED_GEAR_SLOTS as readonly GearSlotKey[]) {
    const itemId = next.player.equippedGear[slot];
    if (itemId !== null) {
      const def = resolvePlayerItemDef(next.player, reg, itemId);
      if (!def || def.equip_slot !== slot || !ownedItemIds.has(itemId)) {
        next.player.equippedGear[slot] = null;
      }
    }
  }

  if (
    next.player.sectId !== null &&
    next.player.sectId !== reg.naming.unaffiliated_sect_id &&
    !reg.getSectMeta(next.player.sectId)
  ) {
    next.player.sectId = null;
  }
  if (next.player.teacherId && !reg.getNpc(next.player.teacherId)) {
    next.player.teacherId = null;
  }

  syncPlayerDerivedCaps(next, reg);
  return next;
}
