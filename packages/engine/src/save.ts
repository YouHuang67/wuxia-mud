import type { ContentRegistry } from '@wuxia/content-schema';
import { Inflate, deflateSync } from 'fflate';
import { BOUNTY_ENEMY_ID_PREFIX } from './bounty.js';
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
import { applyFullHpGrowth, isUnaffiliatedSect, syncPlayerDerivedCaps } from './stats.js';

export const CURRENT_SAVE_SCHEMA_VERSION = 1;
export const ENGINE_VERSION = '1.2.0';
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

const failSave = (code: Extract<SaveLoadResult, { ok: false }>['code'], message: string): SaveLoadResult => ({ ok: false, code, message });
const failRead = (code: Extract<SaveLoadResult, { ok: false }>['code'], reason: string): SaveLoadResult => failSave(code, `${reason}，无法读取。`);

function finishEnvelopeLoad(
  record: Record<string, unknown>,
  migrations: Record<number, SaveMigrationFn>,
  verifyChecksum: boolean,
): SaveLoadResult {
  const version = record['schema_version'];
  if (!isNonNegInt(version) || version < 1) return failRead('INVALID_ENVELOPE', '存档缺少版本号');

  if (version > CURRENT_SAVE_SCHEMA_VERSION) {
    return { ok: false, code: 'UNSUPPORTED_FUTURE_VERSION', detectedVersion: version, message: `版本(v${version})高于当前游戏(v${CURRENT_SAVE_SCHEMA_VERSION})，已拒覆盖，请更新游戏。` };
  }
  const rawState = record['state'], checksum = record['checksum_sha256'];
  if (!isPlainObject(rawState) || (verifyChecksum && !isStr(checksum))) return failRead('INVALID_ENVELOPE', '缺少进度数据');
  if (verifyChecksum && sha256Hex(JSON.stringify(rawState)) !== checksum) return failRead('CHECKSUM_MISMATCH', '存档已损坏');
  let workingState = rawState, currentVer = version;
  while (currentVer < CURRENT_SAVE_SCHEMA_VERSION) {
    const migrate = migrations[currentVer];
    if (!migrate) return failSave('MIGRATION_FAILED', `暂不支持升级旧版(v${currentVer})存档。`);
    try { workingState = migrate(workingState); currentVer += 1; } catch (err) { return failSave('MIGRATION_FAILED', `升级失败：${err instanceof Error ? err.message : String(err)}`); }
  }
  if (!isValidCoreGameState(workingState)) return failRead('INVALID_ENVELOPE', '核心数据残缺');
  const envelope: SaveEnvelope = {
    schema_version: CURRENT_SAVE_SCHEMA_VERSION, engine_version: isStr(record['engine_version']) ? record['engine_version'] : ENGINE_VERSION,
    content_hash: isStr(record['content_hash']) ? record['content_hash'] : '', slot_id: isStr(record['slot_id']) ? record['slot_id'] : 'slot_1',
    saved_at: isStr(record['saved_at']) ? record['saved_at'] : '', checksum_sha256: sha256Hex(JSON.stringify(workingState)),
    state: workingState, extensions: isPlainObject(record['extensions']) ? { ...record['extensions'] } : {},
  };
  return version < CURRENT_SAVE_SCHEMA_VERSION ? { ok: true, envelope, migratedFrom: version } : { ok: true, envelope };
}

export function deserializeSaveEnvelope(rawJson: string, migrations: Record<number, SaveMigrationFn> = DEFAULT_MIGRATIONS): SaveLoadResult {
  if (!isStr(rawJson) || rawJson.length > MAX_RAW_SAVE_JSON_LENGTH) return failRead('INVALID_JSON', '存档过大或无效');
  let parsed: unknown;
  try { parsed = JSON.parse(rawJson); } catch { return failRead('INVALID_JSON', '格式有误'); }
  return isPlainObject(parsed) ? finishEnvelopeLoad(parsed, migrations, true) : failRead('INVALID_ENVELOPE', '结构不完整');
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number => Number.isFinite(v);
const isNonNegNum = (v: unknown): v is number => Number.isFinite(v) && (v as number) >= 0;
const isNonNegInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isStringOrNull = (v: unknown): v is string | null => v === null || isStr(v);
const isOpt = (v: unknown, fn: (x: unknown) => boolean): boolean => v === undefined || fn(v);
const isOptNull = (v: unknown, fn: (x: unknown) => boolean): boolean => v === undefined || v === null || fn(v);
const hasKeys = (o: Record<string, unknown>, keys: string, fn: (x: unknown) => boolean): boolean => keys.split(' ').every((k) => fn(o[k]));
const oneOf = (v: unknown, words: string): boolean => isStr(v) && words.split(' ').includes(v);
const isNonEmptyString = (v: unknown): v is string => isStr(v) && v.length > 0;
const isBit20 = (x: unknown): boolean => isNonNegInt(x) && x < 0x100000;
const isValidStringArray = (v: unknown): boolean => Array.isArray(v) && v.every(isStr);
const isValidInventoryArray = (v: unknown): boolean => Array.isArray(v) && v.every((e) => isPlainObject(e) && isNonEmptyString(e['itemId']) && isNonNegNum(e['quantity']));
const isNumberRecord = (v: unknown, nonNeg = false): boolean => isPlainObject(v) && Object.values(v).every(nonNeg ? isNonNegNum : isFiniteNumber);
const REQUIRED_SKILL_SLOTS = Object.keys(SKILL_SLOT_LABELS_ZH) as SkillSlotKey[];
const REQUIRED_GEAR_SLOTS = GEAR_SLOT_LABELS_ZH.map(([k]) => k) as GearSlotKey[];

const isValidCustomWeaponSpec = (v: unknown): boolean =>
  isPlainObject(v) && hasKeys(v, 'id baseName', isNonEmptyString) && hasKeys(v, 'prefixName infixName', isStr) &&
  oneOf(v['weaponType'], 'sword blade staff whip') && oneOf(v['infixKind'], 'zhuixing liufeng guiyuan handu') && oneOf(v['suffixStat'], 'str agi int bon face') &&
  hasKeys(v, 'prefixIndex infixValue suffixValue atk reforgeCount', isFiniteNumber);

const isValidActiveBounty = (v: unknown): boolean =>
  isPlainObject(v) && oneOf(v['track'], 'righteous evil') && oneOf(v['status'], 'active completed') &&
  hasKeys(v, 'id issuerNpcId targetNodeId targetNodeName targetName targetTitle enemyId', isStr) &&
  hasKeys(v, 'scaledExp scaledHp scaledAtk scaledPdef scaledStr scaledAgi scaledInt scaledBon scaledEffLv rewardGold rewardExp rewardPot moralsDelta', isFiniteNumber) &&
  isOpt(v['archId'], isStr) && isOpt(v['streakRank'], isFiniteNumber);

const isValidActiveCombat = (v: unknown): boolean =>
  isPlainObject(v) && isNonEmptyString(v['enemyId']) && oneOf(v['mode'], 'spar duel') && oneOf(v['turn'], 'player enemy') && oneOf(v['phase'], 'active post_combat_choice') &&
  hasKeys(v, 'round enemyHp enemyMaxHp enemyFullHp enemyFp enemyMaxFp enemyFpPlus playerStunRounds enemyStunRounds escapeFailCount', isFiniteNumber) &&
  hasKeys(v, 'playerStunImmunityRounds enemyStunImmunityRounds', (x) => isOpt(x, isNonNegInt)) &&
  hasKeys(v, 'playerStunFromTarget enemyStunFromTarget', (x) => isOpt(x, isBool)) &&
  hasKeys(v, 'usedItemThisRound switchedSkillThisRound', isBool) &&
  isNumberRecord(v['playerCooldowns']) && isOpt(v['enemyCooldowns'], isNumberRecord) &&
  isOpt(v['activeStatuses'], (a) => Array.isArray(a) && a.every((st) => isPlainObject(st) && isStr(st['id']) && oneOf(st['side'], 'player enemy') && oneOf(st['kind'], 'atk pdef hit eva str agi phantom_dodge disarm poison') && hasKeys(st, 'delta remainingRounds', isFiniteNumber) && isOpt(st['sourceName'], isStr))) &&
  isOpt(v['preSpar'], (s) => isPlainObject(s) && hasKeys(s, 'hp fp mp', isNonNegNum) && isFiniteNumber(s['maxhp']) && s['maxhp'] >= 1 && isOpt(s['fpPlus'], isNonNegNum)) &&
  isOpt(v['growthTrack'], (g) => isPlainObject(g) && hasKeys(g, 'playerActions roundsFought directHitsLanded piercedHits directDamageDealt internalInjuryDealt', isNonNegNum) && hasKeys(g, 'totalDamageDealt fpSpent', (x) => isOpt(x, isNonNegNum)) && isOpt(g['enemyAttacksEndured'], isNonNegInt) && isNumberRecord(g['usedSkills'], true)) &&
  isOpt(v['bM'], isBit20);

function isValidCoreGameState(raw: unknown): raw is GameState {
  if (!isPlainObject(raw)) return false;
  const rng = raw['rngState'], rumors = raw['rumors'], cfg = raw['config'], p = raw['player'];
  return (
    hasKeys(raw, 'schemaVersion virtualTimeSec digestClockRemSec cultivationClockRemSec cultivationTimeFracSec eventSeq', isFiniteNumber) &&
    isOpt(raw['restCooldownUntilSec'], isNonNegNum) && isOpt(raw['cooldowns'], (x) => isNumberRecord(x, true)) &&
    Array.isArray(rng) && rng.length === 4 && rng.every(Number.isInteger) &&
    hasKeys(raw, 'currentNodeId homeNodeId', isNonEmptyString) && isStringOrNull(raw['previousNodeId']) &&
    hasKeys(raw, 'visitedNodeIds inspectedOnceIds keyCollectibles recentLogs', isValidStringArray) &&
    hasKeys(raw, 'inventory overflowStash', isValidInventoryArray) &&
    hasKeys(raw, 'npcOverrides flags vars extensions', isPlainObject) &&
    Object.values(raw['npcOverrides'] as Record<string, unknown>).every((o) => isPlainObject(o) && isOpt(o['m'], isBit20)) &&
    Array.isArray(rumors) && rumors.every((r) => isPlainObject(r) && hasKeys(r, 'id text', isStr) && isOpt(r['status'], (s) => oneOf(s, 'active resolved'))) &&
    isPlainObject(cfg) && oneOf(cfg['paceMode'], 'fast classic') && oneOf(cfg['combatFreeActionMode'], 'balanced classic_free') && oneOf(cfg['npcCombatEntryMode'], 'dual single') && oneOf(cfg['briefMode'], 'first_full_revisit_brief always_full') &&
    isOptNull(raw['activeDialogue'], (v) => isPlainObject(v) && hasKeys(v, 'dialogueId npcId nodeId', isNonEmptyString) && isNonNegNum(v['lineIndex'])) &&
    isOptNull(raw['activeCombat'], isValidActiveCombat) && isOptNull(raw['activeBounty'], isValidActiveBounty) && isOpt(raw['completedEndings'], isValidStringArray) &&
    isOptNull(raw['offlineSession'], (v) => isPlainObject(v) && oneOf(v['kind'], 'meditate_fp practice') && isNonNegNum(v['startedAtUnixMs']) && (v['kind'] === 'practice' ? isNonEmptyString(v['skillId']) : isOpt(v['skillId'], isStr))) &&
    isPlainObject(p) && isStr(p['name']) && (p['gender'] === 0 || p['gender'] === 1 || p['gender'] === 2) &&
    isStringOrNull(p['sectId']) && isOpt(p['teacherId'], isStringOrNull) &&
    hasKeys(p, 'customWeapon pendingCustomWeapon', (x) => isOptNull(x, isValidCustomWeaponSpec)) &&
    hasKeys(p, 'age baseStr baseAgi baseInt baseBon baseFac baseLuc donateTimes hp maxhp fullHp fp maxfp fpPlus mp maxmp mpPlus food water exp potential gold morals', isFiniteNumber) &&
    isOpt(p['ageProgressSec'], isNonNegNum) &&
    isPlainObject(p['skills']) && Object.values(p['skills']).every((e) => isPlainObject(e) && hasKeys(e, 'level progress', isFiniteNumber) && isOpt(e['tuitionPaidLevel'], isNonNegNum)) &&
    isPlainObject(p['equippedSkills']) && REQUIRED_SKILL_SLOTS.every((k) => isStringOrNull((p['equippedSkills'] as Record<string, unknown>)[k])) &&
    isPlainObject(p['equippedGear']) && REQUIRED_GEAR_SLOTS.every((k) => isStringOrNull((p['equippedGear'] as Record<string, unknown>)[k]))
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
  const compactRumors = state.rumors.map((r) =>
    options.rumorTextById?.get(r.id) === r.text ? { id: r.id, text: '', ...(r.status !== undefined ? { status: r.status } : {}) } : { ...r },
  );
  const omit = <T>(o: Record<string, T>, skip: (k: string, v: T) => boolean) =>
    Object.fromEntries(Object.entries(o).filter(([k, v]) => !skip(k, v)));
  const compactOverrides: GameState['npcOverrides'] = {};
  for (const [k, { m, ...rest }] of Object.entries(state.npcOverrides)) {
    if (k.startsWith(BOUNTY_ENEMY_ID_PREFIX)) continue;
    const nxt = m ? { ...rest, m } : rest;
    if (Object.keys(nxt).length) compactOverrides[k] = nxt;
  }
  const delF = (o: Record<string, unknown>, ks: string, nullOnly = false) => {
    for (const k of ks.split(' ')) if (nullOnly ? o[k] === null : !o[k]) delete o[k];
  };
  const compactPlayer = { ...state.player };
  delF(compactPlayer as Record<string, unknown>, 'teacherId customWeapon pendingCustomWeapon', true);
  const compactState: GameState = {
    ...state,
    player: compactPlayer,
    npcOverrides: compactOverrides,
    vars: omit(state.vars, (k, v) => (k === 'jh_d' || k === 'ld') && v === 0),
    extensions: omit(state.extensions, (k) => k === '_br' || k === '_sr' || k === '_srt' || k === '_dq'),
    rumors: compactRumors,
    recentLogs: [],
  };
  if (compactState.cooldowns && !Object.keys(compactState.cooldowns).length) delete compactState.cooldowns;
  if (compactState.activeBounty === null) delete compactState.activeBounty;
  if (compactState.completedEndings && !compactState.completedEndings.length) delete compactState.completedEndings;
  if (compactState.activeCombat) {
    const ac = { ...compactState.activeCombat };
    delF(ac as Record<string, unknown>, 'playerStunImmunityRounds enemyStunImmunityRounds playerStunFromTarget enemyStunFromTarget');
    if (ac.growthTrack) {
      ac.growthTrack = { ...ac.growthTrack };
      delF(ac.growthTrack as unknown as Record<string, unknown>, 'totalDamageDealt enemyAttacksEndured fpSpent');
    }
    compactState.activeCombat = ac;
  }
  const compressed = deflateSync(stringToUtf8Bytes(JSON.stringify({ v: CURRENT_SAVE_SCHEMA_VERSION, h: options.contentHash.slice(0, 16), t: options.savedAtIso, s: compactState })), { level: 9 });
  return `${WXM1_PREFIX}.${bytesToBase64Url(compressed)}.${crc32Hex(compressed)}`;
}

export function decodeSaveCode(rawCode: string, migrations: Record<number, SaveMigrationFn> = DEFAULT_MIGRATIONS): SaveLoadResult {
  const badFmt = (m: string) => failSave('INVALID_CODE_FORMAT', m);
  if (!isStr(rawCode) || rawCode.length > MAX_RAW_WXM1_INPUT_LENGTH) return badFmt(`存档码过长(限${MAX_RAW_WXM1_INPUT_LENGTH}字)。`);
  const parts = rawCode.trim().split('.');
  if (parts.length !== 3 || parts[0] !== WXM1_PREFIX) return badFmt('需以 WXM1. 开头完整粘贴。');
  const encoded = parts[1] ?? '', expectedCrc = (parts[2] ?? '').toLowerCase();
  if (!encoded || !/^[0-9a-f]{8}$/.test(expectedCrc)) return badFmt('存档码不完整，请重复制。');
  let compressed: Uint8Array;
  try { compressed = base64UrlToBytes(encoded); } catch { return badFmt('存档码含多余字符，请重复制。'); }
  if (crc32Hex(compressed) !== expectedCrc) return failSave('CODE_CHECKSUM_MISMATCH', '存档码校验不符，请重复制。');
  const rawBytes = inflateBounded(compressed, MAX_WXM1_DECOMPRESSED_BYTES);
  if (!rawBytes) return failSave('DECOMPRESS_FAILED', '存档码损坏，无法还原。');
  let payload: unknown;
  try { payload = JSON.parse(utf8BytesToString(rawBytes)); } catch { return failRead('INVALID_JSON', '存档码损坏'); }
  if (!isPlainObject(payload)) return failRead('INVALID_ENVELOPE', '格式无效');
  const ver = payload['v'], rawState = payload['s'];
  if (!Number.isInteger(ver) || !isPlainObject(rawState)) return failRead('INVALID_ENVELOPE', '缺少版本或进度');
  return finishEnvelopeLoad({ schema_version: ver, engine_version: ENGINE_VERSION, content_hash: isStr(payload['h']) ? payload['h'] : '', slot_id: 'imported_code', saved_at: isStr(payload['t']) ? payload['t'] : '', state: rawState, extensions: {} }, migrations, false);
}

/**
 * Pure 5-facet save-state reconciler ([ENG-V020-04]):
 * Run AFTER SHA-256 verification when loading/importing saves against a newer ContentRegistry
 * (e.g. migrating v0.1.2 3-node saves into v0.2.0 12-node wuxia-world without crashing or losing progress).
 */
export function reconcileStateWithRegistry(state: GameState, reg: ContentRegistry): GameState {
  const next = cloneState(state), p = next.player, ch = reg.balance.character;
  if (!isFiniteNumber(p.ageProgressSec) || p.ageProgressSec < 0) p.ageProgressSec = 0;
  if (!reg.getNode(next.currentNodeId)) { next.currentNodeId = ch.starter_node_id; next.previousNodeId = null; }
  if (!reg.getNode(next.homeNodeId)) next.homeNodeId = reg.getNode(ch.respawn_node_id) ? ch.respawn_node_id : ch.starter_node_id;
  if (next.previousNodeId !== null && !reg.getNode(next.previousNodeId)) next.previousNodeId = null;
  next.visitedNodeIds = next.visitedNodeIds.filter((id) => reg.getNode(id) !== undefined);
  markNodeVisited(next, next.currentNodeId);
  const validAct = new Set(reg.nodes.flatMap((n) => n.inline_inspectables.map((i) => i.action_id)));
  next.inspectedOnceIds = next.inspectedOnceIds.filter((a) => validAct.has(a));
  if (next.activeDialogue && (!reg.getDialogue(next.activeDialogue.dialogueId)?.nodes[next.activeDialogue.nodeId] || !reg.getNpc(next.activeDialogue.npcId) || !reg.getNode(next.currentNodeId)?.npcs.includes(next.activeDialogue.npcId))) next.activeDialogue = null;
  if (!next.activeDialogue) delete next.extensions['_dq'];
  for (const r of next.rumors) if (!r.text) r.text = reg.rumorTextById.get(r.id) ?? r.text;
  if (next.activeBounty && (!reg.getNode(next.activeBounty.targetNodeId) || !reg.getNpc(next.activeBounty.issuerNpcId))) next.activeBounty = null;
  const prune = (o: Record<string, unknown> | undefined, keep: (k: string) => unknown) => {
    if (o) for (const k of Object.keys(o)) if (!keep(k)) delete o[k];
  };
  prune(next.npcOverrides, (id) => !id.startsWith(BOUNTY_ENEMY_ID_PREFIX) && reg.getNpc(id));
  if (next.activeCombat) {
    const ac = next.activeCombat;
    if (next.activeBounty?.enemyId !== ac.enemyId && !reg.getNpc(ac.enemyId)) next.activeCombat = null;
    else { prune(ac.playerCooldowns, (id) => reg.getActiveMove(id)); prune(ac.enemyCooldowns, (id) => reg.getActiveMove(id)); prune(ac.growthTrack?.usedSkills, (id) => reg.getSkill(id)); }
  }
  if (next.offlineSession?.kind === 'practice' && (!next.offlineSession.skillId || !reg.getSkill(next.offlineSession.skillId))) next.offlineSession = null;
  prune(p.skills, (id) => reg.getSkill(id));
  for (const sl of REQUIRED_SKILL_SLOTS) if (p.equippedSkills[sl] !== null && (!reg.getSkill(p.equippedSkills[sl]!) || !p.skills[p.equippedSkills[sl]!])) p.equippedSkills[sl] = null;
  const hasCW = p.customWeapon?.id === CUSTOM_WEAPON_ITEM_ID;
  const keepInv = (a: typeof next.inventory) => a.filter((e) => e.quantity > 0 && ((hasCW && e.itemId === CUSTOM_WEAPON_ITEM_ID) || reg.getItem(e.itemId) !== undefined));
  next.inventory = keepInv(next.inventory);
  next.overflowStash = keepInv(next.overflowStash);
  next.keyCollectibles = next.keyCollectibles.filter((id) => reg.getItem(id) !== undefined);
  const owned = new Set(next.inventory.map((e) => e.itemId));
  for (const sl of REQUIRED_GEAR_SLOTS) {
    const id = p.equippedGear[sl];
    if (id !== null) { const def = resolvePlayerItemDef(p, reg, id); if (!def || def.equip_slot !== sl || !owned.has(id)) p.equippedGear[sl] = null; }
  }
  if (!isUnaffiliatedSect(p.sectId, reg) && !reg.getSectMeta(p.sectId!)) p.sectId = null;
  if (p.teacherId && !reg.getNpc(p.teacherId)) p.teacherId = null;
  if (p.fullHp > 0 && !next.activeCombat) applyFullHpGrowth(next, p.fullHp, reg);
  syncPlayerDerivedCaps(next, reg);
  if (p.hp <= 0) p.hp = 1;
  return next;
}
