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
import { GEAR_SLOT_LABELS_ZH, SKILL_SLOT_LABELS_ZH, cloneState, markNodeVisited } from './state-utils.js';
import { syncPlayerDerivedCaps } from './stats.js';

export const CURRENT_SAVE_SCHEMA_VERSION = 1;
export const ENGINE_VERSION = '1.1.1';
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

function failSave(
  code: Extract<SaveLoadResult, { ok: false }>['code'],
  message: string,
): SaveLoadResult {
  return { ok: false, code, message };
}

function finishEnvelopeLoad(
  record: Record<string, unknown>,
  migrations: Record<number, SaveMigrationFn>,
  verifyChecksum: boolean,
): SaveLoadResult {
  const version = record['schema_version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return failSave('INVALID_ENVELOPE', '存档缺少版本号，无法读取。');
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
  if (!isPlainObject(rawState) || (verifyChecksum && typeof checksum !== 'string')) {
    return failSave('INVALID_ENVELOPE', '存档缺少关键进度数据，无法读取。');
  }
  if (verifyChecksum && sha256Hex(JSON.stringify(rawState)) !== checksum) {
    return failSave('CHECKSUM_MISMATCH', '存档内容损坏或已被修改，无法读取。');
  }

  let workingState = rawState;
  let currentVer = version;
  while (currentVer < CURRENT_SAVE_SCHEMA_VERSION) {
    const migrate = migrations[currentVer];
    if (!migrate) {
      return failSave('MIGRATION_FAILED', `暂不支持从旧版存档（v${currentVer}）直接升级，请更新游戏后再试。`);
    }
    try {
      workingState = migrate(workingState);
      currentVer += 1;
    } catch (err) {
      return failSave('MIGRATION_FAILED', `旧版存档升级失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (!isValidCoreGameState(workingState)) {
    return failSave('INVALID_ENVELOPE', '存档核心数据残缺，无法读取。');
  }

  const envelope: SaveEnvelope = {
    schema_version: CURRENT_SAVE_SCHEMA_VERSION,
    engine_version: isStr(record['engine_version']) ? record['engine_version'] : ENGINE_VERSION,
    content_hash: isStr(record['content_hash']) ? record['content_hash'] : '',
    slot_id: isStr(record['slot_id']) ? record['slot_id'] : 'slot_1',
    saved_at: isStr(record['saved_at']) ? record['saved_at'] : '',
    checksum_sha256: sha256Hex(JSON.stringify(workingState)),
    state: workingState,
    extensions: isPlainObject(record['extensions']) ? { ...record['extensions'] } : {},
  };

  return version < CURRENT_SAVE_SCHEMA_VERSION
    ? { ok: true, envelope, migratedFrom: version }
    : { ok: true, envelope };
}

export function deserializeSaveEnvelope(
  rawJson: string,
  migrations: Record<number, SaveMigrationFn> = DEFAULT_MIGRATIONS,
): SaveLoadResult {
  if (!isStr(rawJson) || rawJson.length > MAX_RAW_SAVE_JSON_LENGTH) {
    return failSave('INVALID_JSON', '存档内容过大或格式无效，无法读取。');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return failSave('INVALID_JSON', '存档内容格式有误或已损坏，无法读取。');
  }
  if (!isPlainObject(parsed)) {
    return failSave('INVALID_ENVELOPE', '存档内容结构不完整，无法读取。');
  }
  return finishEnvelopeLoad(parsed, migrations, true);
}

function isStr(v: unknown): v is string {
  return typeof v === 'string';
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isNonNegNum(v: unknown): v is number {
  return isFiniteNumber(v) && v >= 0;
}

function isNonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function isBool(v: unknown): v is boolean {
  return typeof v === 'boolean';
}

function isStringOrNull(v: unknown): v is string | null {
  return v === null || isStr(v);
}

function isOpt(v: unknown, fn: (x: unknown) => boolean): boolean {
  return v === undefined || fn(v);
}

function isOptNull(v: unknown, fn: (x: unknown) => boolean): boolean {
  return v === undefined || v === null || fn(v);
}

function hasKeys(o: Record<string, unknown>, keys: string, fn: (x: unknown) => boolean): boolean {
  return keys.split(' ').every((k) => fn(o[k]));
}

function oneOf(v: unknown, words: string): boolean {
  return isStr(v) && words.split(' ').includes(v);
}

function isValidInventoryArray(v: unknown): boolean {
  return (
    Array.isArray(v) &&
    v.every((e) => isPlainObject(e) && isNonEmptyString(e['itemId']) && isNonNegNum(e['quantity']))
  );
}

function isValidStringArray(v: unknown): boolean {
  return Array.isArray(v) && v.every(isStr);
}

const REQUIRED_SKILL_SLOTS = Object.keys(SKILL_SLOT_LABELS_ZH) as SkillSlotKey[];
const REQUIRED_GEAR_SLOTS = GEAR_SLOT_LABELS_ZH.map(([k]) => k) as GearSlotKey[];

function isValidOfflineSession(v: unknown): boolean {
  return (
    isPlainObject(v) &&
    oneOf(v['kind'], 'meditate_fp practice') &&
    isNonNegNum(v['startedAtUnixMs']) &&
    (v['kind'] === 'practice' ? isNonEmptyString(v['skillId']) : isOpt(v['skillId'], isStr))
  );
}

function isValidActiveDialogue(v: unknown): boolean {
  return isPlainObject(v) && hasKeys(v, 'dialogueId npcId nodeId', isNonEmptyString) && isNonNegNum(v['lineIndex']);
}

function isNumberRecord(v: unknown, nonNeg = false): boolean {
  return isPlainObject(v) && Object.values(v).every(nonNeg ? isNonNegNum : isFiniteNumber);
}

function isNonEmptyString(v: unknown): v is string {
  return isStr(v) && v.length > 0;
}

function isValidCustomWeaponSpec(v: unknown): boolean {
  return (
    isPlainObject(v) &&
    hasKeys(v, 'id baseName', isNonEmptyString) &&
    hasKeys(v, 'prefixName infixName', isStr) &&
    oneOf(v['weaponType'], 'sword blade staff whip') &&
    oneOf(v['infixKind'], 'zhuixing liufeng guiyuan handu') &&
    oneOf(v['suffixStat'], 'str agi int bon face') &&
    hasKeys(v, 'prefixIndex infixValue suffixValue atk reforgeCount', isFiniteNumber)
  );
}

function isValidActiveBounty(v: unknown): boolean {
  return (
    isPlainObject(v) &&
    oneOf(v['track'], 'righteous evil') &&
    oneOf(v['status'], 'active completed') &&
    hasKeys(v, 'id issuerNpcId targetNodeId targetNodeName targetName targetTitle enemyId', isStr) &&
    hasKeys(
      v,
      'scaledExp scaledHp scaledAtk scaledPdef scaledStr scaledAgi scaledInt scaledBon scaledEffLv rewardGold rewardExp rewardPot moralsDelta',
      isFiniteNumber,
    )
  );
}

function isValidActiveCombat(v: unknown): boolean {
  return (
    isPlainObject(v) &&
    isNonEmptyString(v['enemyId']) &&
    oneOf(v['mode'], 'spar duel') &&
    oneOf(v['turn'], 'player enemy') &&
    oneOf(v['phase'], 'active post_combat_choice') &&
    hasKeys(
      v,
      'round enemyHp enemyMaxHp enemyFullHp enemyFp enemyMaxFp enemyFpPlus playerStunRounds enemyStunRounds escapeFailCount',
      isFiniteNumber,
    ) &&
    hasKeys(v, 'playerStunImmunityRounds enemyStunImmunityRounds', (x) => isOpt(x, isNonNegInt)) &&
    hasKeys(v, 'playerStunFromTarget enemyStunFromTarget', (x) => isOpt(x, isBool)) &&
    isBool(v['usedItemThisRound']) &&
    isBool(v['switchedSkillThisRound']) &&
    isNumberRecord(v['playerCooldowns']) &&
    isOpt(v['enemyCooldowns'], isNumberRecord) &&
    isOpt(
      v['activeStatuses'],
      (statuses) =>
        Array.isArray(statuses) &&
        statuses.every(
          (st) =>
            isPlainObject(st) &&
            isStr(st['id']) &&
            oneOf(st['side'], 'player enemy') &&
            oneOf(st['kind'], 'atk pdef hit eva str agi phantom_dodge disarm poison') &&
            isFiniteNumber(st['delta']) &&
            isFiniteNumber(st['remainingRounds']) &&
            isOpt(st['sourceName'], isStr),
        ),
    ) &&
    isOpt(
      v['preSpar'],
      (snap) =>
        isPlainObject(snap) &&
        hasKeys(snap, 'hp fp mp', isNonNegNum) &&
        isFiniteNumber(snap['maxhp']) &&
        snap['maxhp'] >= 1 &&
        isOpt(snap['fpPlus'], isNonNegNum),
    ) &&
    isOpt(
      v['growthTrack'],
      (gt) =>
        isPlainObject(gt) &&
        hasKeys(gt, 'playerActions roundsFought directHitsLanded piercedHits directDamageDealt internalInjuryDealt', isNonNegNum) &&
        isNumberRecord(gt['usedSkills'], true),
    )
  );
}

function isValidCoreGameState(raw: unknown): raw is GameState {
  if (!isPlainObject(raw)) return false;
  const rng = raw['rngState'];
  const rumors = raw['rumors'];
  const cfg = raw['config'];
  const p = raw['player'];
  if (
    !hasKeys(raw, 'schemaVersion virtualTimeSec digestClockRemSec cultivationClockRemSec cultivationTimeFracSec eventSeq', isFiniteNumber) ||
    !isOpt(raw['restCooldownUntilSec'], isNonNegNum) ||
    !isOpt(raw['cooldowns'], (x) => isNumberRecord(x, true)) ||
    !Array.isArray(rng) ||
    rng.length !== 4 ||
    !rng.every((n) => typeof n === 'number' && Number.isInteger(n)) ||
    !hasKeys(raw, 'currentNodeId homeNodeId', isNonEmptyString) ||
    !isStringOrNull(raw['previousNodeId']) ||
    !hasKeys(raw, 'visitedNodeIds inspectedOnceIds keyCollectibles recentLogs', isValidStringArray) ||
    !isValidInventoryArray(raw['inventory']) ||
    !isValidInventoryArray(raw['overflowStash']) ||
    !hasKeys(raw, 'npcOverrides flags vars extensions', isPlainObject) ||
    !Array.isArray(rumors) ||
    !rumors.every((r) => isPlainObject(r) && isStr(r['id']) && isStr(r['text']) && isOpt(r['status'], (s) => oneOf(s, 'active resolved'))) ||
    !isPlainObject(cfg) ||
    !oneOf(cfg['paceMode'], 'fast classic') ||
    !oneOf(cfg['combatFreeActionMode'], 'balanced classic_free') ||
    !oneOf(cfg['npcCombatEntryMode'], 'dual single') ||
    !oneOf(cfg['briefMode'], 'first_full_revisit_brief always_full') ||
    (raw['activeDialogue'] !== null && !isValidActiveDialogue(raw['activeDialogue'])) ||
    (raw['activeCombat'] !== null && !isValidActiveCombat(raw['activeCombat'])) ||
    !isOptNull(raw['activeBounty'], isValidActiveBounty) ||
    !isOpt(raw['completedEndings'], isValidStringArray) ||
    (raw['offlineSession'] !== null && !isValidOfflineSession(raw['offlineSession'])) ||
    !isPlainObject(p) ||
    !isStr(p['name']) ||
    (p['gender'] !== 0 && p['gender'] !== 1 && p['gender'] !== 2) ||
    !isStringOrNull(p['sectId']) ||
    !isOpt(p['teacherId'], isStringOrNull) ||
    !isOptNull(p['customWeapon'], isValidCustomWeaponSpec) ||
    !isOptNull(p['pendingCustomWeapon'], isValidCustomWeaponSpec) ||
    !hasKeys(
      p,
      'age baseStr baseAgi baseInt baseBon baseFac baseLuc donateTimes hp maxhp fullHp fp maxfp fpPlus mp maxmp mpPlus food water exp potential gold morals',
      isFiniteNumber,
    ) ||
    !isOpt(p['ageProgressSec'], isNonNegNum)
  ) {
    return false;
  }

  const skills = p['skills'];
  const eqSkills = p['equippedSkills'];
  const eqGear = p['equippedGear'];
  return (
    isPlainObject(skills) &&
    Object.values(skills).every(
      (e) =>
        isPlainObject(e) &&
        isFiniteNumber(e['level']) &&
        isFiniteNumber(e['progress']) &&
        isOpt(e['tuitionPaidLevel'], isNonNegNum),
    ) &&
    isPlainObject(eqSkills) &&
    REQUIRED_SKILL_SLOTS.every((k) => isStringOrNull(eqSkills[k])) &&
    isPlainObject(eqGear) &&
    REQUIRED_GEAR_SLOTS.every((k) => isStringOrNull(eqGear[k]))
  );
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
  if (compactState.activeCombat) {
    const ac = { ...compactState.activeCombat };
    for (const k of [
      'playerStunImmunityRounds',
      'enemyStunImmunityRounds',
      'playerStunFromTarget',
      'enemyStunFromTarget',
    ] as const) {
      if (!ac[k]) delete ac[k];
    }
    compactState.activeCombat = ac;
  }
  const compactPlayer = { ...compactState.player };
  for (const k of ['teacherId', 'customWeapon', 'pendingCustomWeapon'] as const) {
    if (compactPlayer[k] === null) delete compactPlayer[k];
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
    return failSave(
      'INVALID_CODE_FORMAT',
      `存档码过长（最多 ${MAX_RAW_WXM1_INPUT_LENGTH} 字），请确认没有多粘贴其它内容。`,
    );
  }

  const trimmed = rawCode.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== WXM1_PREFIX) {
    return failSave('INVALID_CODE_FORMAT', '存档码格式有误，请确认以 WXM1. 开头并完整粘贴。');
  }

  const encoded = parts[1] ?? '';
  const expectedCrc = (parts[2] ?? '').toLowerCase();
  if (!encoded || !/^[0-9a-f]{8}$/.test(expectedCrc)) {
    return failSave('INVALID_CODE_FORMAT', '存档码不完整，可能被截断，请重新完整复制。');
  }

  let compressed: Uint8Array;
  try {
    compressed = base64UrlToBytes(encoded);
  } catch {
    return failSave('INVALID_CODE_FORMAT', '存档码粘贴有误或包含多余字符，请重新复制。');
  }

  const actualCrc = crc32Hex(compressed);
  if (actualCrc !== expectedCrc) {
    return failSave('CODE_CHECKSUM_MISMATCH', '存档码内容有误或已被改动，请确认完整复制后再试。');
  }

  const rawBytes = inflateBounded(compressed, MAX_WXM1_DECOMPRESSED_BYTES);
  if (!rawBytes) {
    return failSave('DECOMPRESS_FAILED', '存档码内容损坏或数据异常，无法还原。');
  }

  let jsonText: string;
  try {
    jsonText = utf8BytesToString(rawBytes);
  } catch {
    return failSave('DECOMPRESS_FAILED', '存档码内容损坏，无法读取。');
  }

  let payload: unknown;
  try {
    payload = JSON.parse(jsonText);
  } catch {
    return failSave('INVALID_JSON', '存档码内容损坏，无法读取。');
  }

  if (!isPlainObject(payload)) {
    return failSave('INVALID_ENVELOPE', '存档码格式无效，无法读取。');
  }
  const ver = payload['v'];
  const rawState = payload['s'];
  if (typeof ver !== 'number' || !Number.isInteger(ver) || !isPlainObject(rawState)) {
    return failSave('INVALID_ENVELOPE', '存档码缺少版本或进度数据，无法读取。');
  }

  return finishEnvelopeLoad(
    {
      schema_version: ver,
      engine_version: ENGINE_VERSION,
      content_hash: isStr(payload['h']) ? payload['h'] : '',
      slot_id: 'imported_code',
      saved_at: isStr(payload['t']) ? payload['t'] : '',
      state: rawState,
      extensions: {},
    },
    migrations,
    false,
  );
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

  const validActionIds = new Set(
    reg.nodes.flatMap((n) => n.inline_inspectables.map((ins) => ins.action_id)),
  );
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

  const pruneKeys = (obj: Record<string, unknown> | undefined, keep: (k: string) => unknown): void => {
    if (!obj) return;
    for (const k of Object.keys(obj)) {
      if (!keep(k)) delete obj[k];
    }
  };

  // Facet 3: Active combat (preserve dynamic bounty combat targets as well as static NPCs)
  if (next.activeCombat !== null) {
    const isBountyEnemy =
      next.activeBounty != null && next.activeBounty.enemyId === next.activeCombat.enemyId;
    if (!isBountyEnemy && !reg.getNpc(next.activeCombat.enemyId)) {
      next.activeCombat = null;
    } else {
      pruneKeys(next.activeCombat.playerCooldowns, (id) => reg.getActiveMove(id));
      pruneKeys(next.activeCombat.enemyCooldowns, (id) => reg.getActiveMove(id));
      pruneKeys(next.activeCombat.growthTrack?.usedSkills, (id) => reg.getSkill(id));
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
  const p = next.player;
  pruneKeys(p.skills, (id) => reg.getSkill(id));
  for (const slot of REQUIRED_SKILL_SLOTS) {
    const eqId = p.equippedSkills[slot];
    if (eqId !== null && (!reg.getSkill(eqId) || !p.skills[eqId])) p.equippedSkills[slot] = null;
  }

  const hasValidCustomWeapon = p.customWeapon?.id === CUSTOM_WEAPON_ITEM_ID;
  const keepKnownInv = (arr: typeof next.inventory) =>
    arr.filter((e) => e.quantity > 0 && ((hasValidCustomWeapon && e.itemId === CUSTOM_WEAPON_ITEM_ID) || reg.getItem(e.itemId) !== undefined));
  next.inventory = keepKnownInv(next.inventory);
  next.overflowStash = keepKnownInv(next.overflowStash);
  next.keyCollectibles = next.keyCollectibles.filter((id) => reg.getItem(id) !== undefined);

  const ownedItemIds = new Set(next.inventory.map((e) => e.itemId));
  for (const slot of REQUIRED_GEAR_SLOTS) {
    const itemId = p.equippedGear[slot];
    if (itemId !== null) {
      const def = resolvePlayerItemDef(p, reg, itemId);
      if (!def || def.equip_slot !== slot || !ownedItemIds.has(itemId)) p.equippedGear[slot] = null;
    }
  }

  if (p.sectId !== null && p.sectId !== reg.naming.unaffiliated_sect_id && !reg.getSectMeta(p.sectId)) p.sectId = null;
  if (p.teacherId && !reg.getNpc(p.teacherId)) p.teacherId = null;

  syncPlayerDerivedCaps(next, reg);
  if (p.hp <= 0) p.hp = 1;
  return next;
}
