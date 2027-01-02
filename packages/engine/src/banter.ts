import type {
  AddrTone,
  BanterAgeTier,
  BanterGapTier,
  BanterGenderTag,
  BanterMoralsTier,
  BanterRelTag,
  BanterRuleDef,
  BanterStage,
  BanterVoiceId,
  ContentRegistry,
  LeapKind,
  NpcDef,
  NpcSeniority,
  PerceptKind,
  SettlementKey,
  SocialLineRuleDef,
  SocialRelEventKind,
} from '@wuxia/content-schema';
import type { CombatQuoteMeta } from './protocol-types.js';
import {
  PERCEPT_LIST,
  canHubHearDeed,
  computeDeedMask,
  leapName,
  pickBestDeed,
  resolveBanterGapTier,
  resolveBanterMetaKey,
  resolveMoralsTier,
  resolveSafeFameName,
  resolveSocialTuple,
  srMask,
  type SocTuple,
} from './social.js';
import type { GameState } from './state-types.js';
import { isNpcKilled } from './state-utils.js';

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function mix32(x: number): number {
  let h = x >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function pickLine(s: GameState, list: readonly string[], key: string, salt: number, ro?: boolean): string | undefined {
  if (!list.length) return undefined;
  const base = mix32((s.rngState[0] >>> 0) ^ hashStr(key) ^ (salt >>> 0));
  if (ro) return list[base % list.length];
  const br = Array.isArray(s.extensions['_br']) ? [...(s.extensions['_br'] as number[])] : [];
  let chosen = list[base % list.length]!;
  for (let i = 0; i < list.length; i += 1) {
    const l = list[(base + i) % list.length]!;
    if (!br.includes(hashStr(l))) { chosen = l; break; }
  }
  br.push(hashStr(chosen));
  if (br.length > 8) br.splice(0, br.length - 8);
  s.extensions['_br'] = br;
  return chosen;
}

export const pickReadOnlyLine = (s: GameState, list: readonly string[], key: string, salt = 0) => pickLine(s, list, key, salt, true);
export const pickFreshLine = (s: GameState, list: readonly string[], key: string, salt = 0) => pickLine(s, list, key, salt, false);

export interface BanterCtx {
  npc: string;
  relEvent: SocialRelEventKind | null;
  rel: BanterRelTag;
  leap: LeapKind;
  percept: PerceptKind;
  shocked: 0 | 1;
  gap: BanterGapTier;
  deed: string | null;
  age: BanterAgeTier;
  morals: BanterMoralsTier;
  voice: BanterVoiceId;
  rematch: 0 | 1 | 2;
  unarmed: boolean;
  gender: BanterGenderTag;
  mode: 'spar' | 'duel';
}

const mkW = (s: string) => s.split(' ').map((p) => { const [k, w] = p.split(':'); return [k!, +w!] as const; });
const COMMON_W = 'npc:16 morals:5 voice:4 gender:2';
const RULE_W = mkW(`${COMMON_W} relEvent:13 rel:10 leap:10 percept:9 shocked:8 gap:7 deed:6 age:6 rematch:3 unarmed:3 mode:2`);
const SOC_W = mkW(`${COMMON_W} alias:15 node:12 relEvent:11 deed:10 rel:9 percept:8 stance:7 acquaintance:5 age:5 fresh:3`);
const AWE_ST = new Set('ms_shock edp eds esw edw'.split(' '));
const byCh = (soc: NonNullable<ContentRegistry['jianghuSocial']>, ch: SocialLineRuleDef['channel']) => soc.social_lines.filter((r) => r.channel === ch);

function evalScore(w: Record<string, unknown> | undefined, ctx: Record<string, unknown>, weights: ReadonlyArray<readonly [string, number]>, pri = 0, s?: GameState): number {
  if (!w) return pri;
  let sc = pri;
  for (const [k, wt] of weights) {
    const c = w[k];
    if (c === undefined) continue;
    const v = ctx[k];
    if (v == null || (Array.isArray(c) ? !c.includes(v) : c !== v)) return -Infinity;
    sc += wt;
  }
  if (s) {
    for (const [k, b, ok] of [['flag', 8, (x: string) => Boolean(s.flags[x])], ['ending', 12, (x: string) => (s.completedEndings ?? []).includes(x)]] as const) {
      const c = w[k];
      if (c === undefined) continue;
      if (!(Array.isArray(c) ? c : [c]).some((x) => ok(String(x)))) return -Infinity;
      sc += b;
    }
  }
  return sc;
}

export const scoreBanterRule = (rule: BanterRuleDef, ctx: BanterCtx): number =>
  evalScore(rule.when as Record<string, unknown>, ctx as unknown as Record<string, unknown>, RULE_W, rule.pri);

export function resolveEffectiveTone(
  rt: AddrTone | undefined, mt: AddrTone | undefined, vt: AddrTone,
  rel: BanterRelTag, stage: BanterStage | 'out', shocked: 0 | 1,
  gap: BanterGapTier, sen: NpcSeniority, age: BanterAgeTier, civ: boolean,
): AddrTone {
  if (vt === 'none' || mt === 'none') return 'none';
  let t: AddrTone = rt ?? mt ?? vt;
  if (!rt) {
    if (rel === 'R4_ACTIVE_TEACHER' || rel === 'R4_ACTIVE_TEACHER_GRAD') t = 'mentor';
    else if (civ) t = 'formal';
    else if ((t === 'rough' || t === 'sinister') && (shocked === 1 || AWE_ST.has(stage) || (gap === 'crush' && stage === 'edk'))) t = 'awe';
  }
  return (sen === 'S3' || sen === 'S4') && age === 'elder' && (t === 'formal' || t === 'peer' || t === 'awe') && gap !== 'crush' && gap !== 'strong_p' ? 'senior' : t;
}

export const resolveAddr = (reg: ContentRegistry, t: AddrTone, g: BanterGenderTag, a: BanterAgeTier): string =>
  t === 'none' ? '' : (reg.combatBanter?.addr_table[t]?.[g]?.[a] ?? '阁下');

export const renderBanterTemplate = (tpl: string, v: Record<string, string | undefined>): string =>
  tpl.replace(/\{(addr|self|skill|enemy|refNpc|fameName)\}/g, (_, k: string) => v[k] ?? '');

const pAgeTier = (s: GameState, sc: SocTuple | null): BanterAgeTier =>
  sc ? sc[7] : s.player.age <= 28 ? 'youth' : s.player.age <= 49 ? 'adult' : 'elder';

function pickBest<R extends { lines: string[]; when?: unknown; pri?: number }>(
  s: GameState, rules: readonly R[], sc: SocTuple | null, extra: Record<string, unknown>,
  weights: ReadonlyArray<readonly [string, number]>, key: string, salt: number, ro?: boolean, socState?: GameState,
): readonly [number, R, string] | null {
  const ctx: Record<string, unknown> = {
    relEvent: sc?.[14]?.[0] ?? null, rel: sc?.[20], percept: sc ? PERCEPT_LIST[sc[0]] : undefined,
    deed: sc?.[11] ?? null, age: pAgeTier(s, sc), morals: resolveMoralsTier(s.player.morals),
    gender: 'mfu'[s.player.gender] ?? 'u', stance: sc?.[15], acquaintance: sc?.[16],
    alias: !!sc?.[18], fresh: !!sc?.[12], ...extra,
  };
  let score = -Infinity, best: R[] = [];
  for (const r of rules) {
    const cur = evalScore(r.when as Record<string, unknown> | undefined, ctx, weights, r.pri ?? 0, socState);
    if (cur > score) { score = cur; best = [r]; }
    else if (cur === score && cur > -Infinity) best.push(r);
  }
  if (!best.length) return null;
  const es = best.flatMap((r) => r.lines.map((l) => [r, l] as const));
  const picked = pickLine(s, es.map((e) => e[1]), key, salt, ro);
  const hit = picked ? (es.find((e) => e[1] === picked) ?? es[0]) : undefined;
  return hit ? [score, hit[0], hit[1]] : null;
}

const fmtLine = (s: GameState, reg: ContentRegistry, raw: string, tone: AddrTone, self: string, sc: SocTuple | null, deedBit: number, skill?: string, shocked?: 0 | 1): string =>
  renderBanterTemplate(raw, {
    addr: resolveAddr(reg, tone, ('mfu'[s.player.gender] ?? 'u') as BanterGenderTag, sc && sc[7] === 'ageless' && sc[0] !== 4 && sc[0] !== 5 && sc[0] !== 2 && !shocked ? (sc[6] <= 28 ? 'youth' : 'adult') : pAgeTier(s, sc)),
    self, skill, refNpc: sc?.[14]?.[2], fameName: resolveSafeFameName(s, reg, deedBit, sc ? sc[5] : 0),
  });

function markSr(s: GameState, key: string, bit: number): void {
  const cur = s.extensions['_sr'];
  const sr = cur && typeof cur === 'object' ? { ...(cur as Record<string, number>) } : {};
  sr[key] = ((sr[key] ?? 0) | (1 << bit)) >>> 0;
  s.extensions['_sr'] = sr;
}

const fmtOut = (
  s: GameState, reg: ContentRegistry, raw: string, rt: AddrTone | undefined,
  nm: { tone?: AddrTone; voice: BanterVoiceId; seniority: NpcSeniority; tp: string; self?: string } | undefined,
  sc: SocTuple | null, bit: number, rSelf?: string, fbSelf = '我',
): string =>
  fmtLine(s, reg, raw, resolveEffectiveTone(
    rt, nm?.tone, nm ? (reg.combatBanter?.voices[nm.voice]?.tone ?? 'formal') : 'formal',
    sc ? sc[20] : 'R9_GUEST', 'out', 0, sc ? resolveBanterGapTier(sc[4], sc[5]) : 'peer',
    nm?.seniority ?? 'S2', pAgeTier(s, sc), nm?.tp === 'civilian',
  ), rSelf ?? nm?.self ?? fbSelf, sc, bit);

export function resolveCombatBanter(
  s: GameState, npc: NpcDef, stage: BanterStage, reg: ContentRegistry,
  ex?: {
    mode?: 'spar' | 'duel'; shocked?: 0 | 1; fameRealized?: boolean; leapOverride?: LeapKind;
    skillName?: string; unarmed?: boolean; at?: 0 | 1; salt?: number; socTuple?: SocTuple; readOnly?: boolean;
  },
): CombatQuoteMeta | undefined {
  const bank = reg.combatBanter;
  if (!bank) return undefined;
  const mk = resolveBanterMetaKey(s, npc, reg), meta = bank.meta[mk], voice = meta ? bank.voices[meta.voice] : undefined;
  if (!meta || !voice) return undefined;
  const sc = ex?.socTuple ?? resolveSocialTuple(s, npc, reg);
  const shocked: 0 | 1 = ex?.shocked ?? (stage === 'ms_shock' || Boolean((s.activeCombat?.bM ?? 0) & 0x40000) ? 1 : 0);
  const gap = resolveBanterGapTier(sc[4], sc[5]), dc = s.npcOverrides[npc.id]?.defeatedCount ?? 0;
  const l2 = bank.overrides[mk]?.[stage], salt = (ex?.salt ?? 0) ^ (s.activeCombat?.round ?? 0) ^ s.eventSeq, pk = `${mk}_${stage}`;
  const top = pickBest(
    s, reg.banterRulesByStage.get(stage) ?? [], sc,
    {
      npc: mk, leap: ex?.leapOverride ?? leapName(sc[1]), shocked, gap,
      deed: stage === 'ms_shock' && ex?.fameRealized === false ? null : sc[11],
      voice: meta.voice, rematch: dc === 0 ? 0 : dc <= 2 ? 1 : 2,
      unarmed: ex?.unarmed ?? (!s.player.equippedGear.weapon && Boolean(npc.combat_stats.equipped_weapon_id)),
      mode: ex?.mode ?? s.activeCombat?.mode ?? 'spar',
    },
    RULE_W, pk, salt, ex?.readOnly,
  );
  let raw: string | undefined, mood: string | undefined, rt: AddrTone | undefined, rs: string | undefined, nar = Boolean(meta.narration || voice.narration);
  const tw = top?.[1].when;
  if (top && (!l2 || (top[0] >= 8 && ((top[1].pri ?? 0) >= 0 || stage === 'ms_shock' || tw?.leap || tw?.relEvent || String(tw?.rel ?? '').startsWith('R4_ACTIVE_TEACHER') || String(tw?.percept ?? '').includes('underestimate_'))))) {
    [raw, mood, rt, rs] = [top[2], top[1].m, top[1].tone, top[1].self];
    if (top[1].narration !== undefined) nar = top[1].narration;
  } else {
    const pool = l2 ?? voice.slots[stage];
    if (pool) { raw = pickLine(s, Array.isArray(pool) ? pool : pool.l, pk, salt, ex?.readOnly); mood = Array.isArray(pool) ? undefined : pool.m; }
  }
  if (!raw) return undefined;
  const tone = resolveEffectiveTone(rt, meta.tone, voice.tone, sc[20], stage, shocked, gap, meta.seniority, sc[7], meta.tp === 'civilian');
  let self = rs ?? meta.self ?? voice.self ?? '我';
  if (tone === 'awe' && (self === '爷爷' || self === '老子')) self = '小的';
  const text = fmtLine(s, reg, raw, tone, self, sc, sc[10], ex?.skillName, shocked);
  let pose: string | undefined;
  if (!nar && mood && voice.poses?.[mood]?.length) {
    const ps = voice.poses[mood]!, c0 = Array.from(text)[0] ?? '';
    const ok = ps.filter((x) => !c0 || (!x.includes(c0) && !(x.includes('抱拳') && text.includes('抱拳'))));
    pose = pickLine(s, ok.length ? ok : ps, `${pk}_p`, salt, true);
  }
  return { ...(nar ? { narration: true } : { sp: npc.name }), ...(pose ? { pose } : {}), text, ...(ex?.at !== undefined ? { at: ex.at } : {}) };
}

export function resolveSettlementText(s: GameState, npc: NpcDef, key: SettlementKey, reg: ContentRegistry, ro = false): string | undefined {
  const pool = reg.combatBanter?.settlements[key];
  const raw = pool?.length ? pickLine(s, pool, `st_${key}`, s.eventSeq, ro) : undefined;
  return raw ? renderBanterTemplate(raw, { enemy: npc.name }) : undefined;
}

const pickSoc = (
  s: GameState, rules: readonly SocialLineRuleDef[], sc: SocTuple | null,
  ex: Record<string, unknown>, key: string, salt: number, ro?: boolean,
) => pickBest(s, rules, sc, ex, SOC_W, key, salt, ro, s);

export function resolveRoomAmbientQuote(s: GameState, nodeId: string, reg: ContentRegistry, ro = false): CombatQuoteMeta | undefined {
  const soc = reg.jianghuSocial;
  if (!soc) return undefined;
  const hub = reg.socialHubsByNode.get(nodeId), nd = reg.getNode(nodeId), amb = byCh(soc, 'room_ambient');
  let spNpc: NpcDef | undefined, sc: SocTuple | null = null, tdBit = -1, tdId: string | null = null, tdFresh = false, srKey = '';
  if (!hub) {
    for (const id of nd?.npcs ?? []) {
      const nm = soc.nodes[id], n = !isNpcKilled(s, id) ? reg.getNpc(id) : undefined;
      if (!nm || !n || !nm.it || nm.voice === 'v_beast') continue;
      const t = resolveSocialTuple(s, n, reg);
      if (t[10] >= 0 && t[13]) { [spNpc, sc, tdBit, tdId, tdFresh, srKey] = [n, t, t[10], t[11], t[12], id]; break; }
    }
    if (!spNpc) return undefined;
  } else {
    let tdUn = false;
    [tdBit, tdId, tdFresh, tdUn] = pickBestDeed(soc.deeds, computeDeedMask(s), Number(s.vars['ld'] ?? 0), srMask(s, `hub_${nodeId}`), (d) => canHubHearDeed(s, nodeId, d, reg));
    const hasNew = tdBit >= 0 && tdUn;
    if (!hasNew && (s.virtualTimeSec - Number(s.extensions['_srt'] ?? -1e9) < 300 || mix32(hashStr(nodeId) ^ Math.floor(s.virtualTimeSec / 300)) % 6 !== 0)) return undefined;
    if (hasNew) srKey = `hub_${nodeId}`;
    spNpc = hub.speakers.map((id) => (nd?.npcs.includes(id) && !isNpcKilled(s, id) ? reg.getNpc(id) : undefined)).find(Boolean);
    sc = spNpc ? resolveSocialTuple(s, spNpc, reg) : null;
  }
  const nm = spNpc ? soc.nodes[spNpc.id] : undefined;
  const hit = pickSoc(s, hub ? amb : amb.filter((r) => Boolean(r.when?.deed)), sc, { npc: spNpc?.id, node: nodeId, deed: tdId, voice: nm?.voice, fresh: tdFresh }, `a_${nodeId}_${tdId ?? 'd'}`, s.virtualTimeSec, ro);
  if (!hit) return undefined;
  if (!ro) { if (srKey) markSr(s, srKey, tdBit); s.extensions['_srt'] = s.virtualTimeSec; }
  return { sp: spNpc?.name ?? hub!.sp, text: fmtOut(s, reg, hit[2], hit[1].tone, nm, sc, tdBit, hit[1].self, '在下') };
}

export function resolveDialogueSocialLead(s: GameState, npc: NpcDef, reg: ContentRegistry, ro = false): CombatQuoteMeta | undefined {
  const soc = reg.jianghuSocial, nm = soc?.nodes[npc.id];
  if (!soc || !nm || !nm.it) return undefined;
  const sc = resolveSocialTuple(s, npc, reg), sr = srMask(s, npc.id);
  const echoes = soc.minor_echoes ?? [];
  for (let i = 0; i < echoes.length; i += 1) {
    const e = echoes[i]!, bit = 24 + (i % 6);
    if (e.channel === 'talk_open' && e.npcs.includes(npc.id) && e.flags.some((f) => s.flags[f]) && !(sr & (1 << bit))) {
      const raw = pickLine(s, e.lines, `me_${e.id}`, s.eventSeq, ro);
      if (raw) { if (!ro) markSr(s, npc.id, bit); return { sp: npc.name, text: fmtOut(s, reg, raw, undefined, nm, sc, sc[10]) }; }
    }
  }
  if (!sc[18] && !(sc[10] >= 0 && sc[13]) && !sc[14] && sc[0] !== 2 && !sc[17]) return undefined;
  const pool = byCh(soc, 'talk_open').filter((r) => !(!r.replace_opening && r.when?.deed && !r.when.percept && !r.when.rel && !r.when.relEvent && !r.when.alias && !sc[13]));
  const hit = pickSoc(s, pool, sc, { npc: npc.id, node: s.currentNodeId, voice: nm.voice }, `t_${npc.id}_${sc[11] ?? sc[15]}`, s.eventSeq, ro);
  if (!hit) return undefined;
  const [, r, raw] = hit;
  if (!ro && sc[10] >= 0 && r.when?.deed) markSr(s, npc.id, sc[10]);
  return { sp: npc.name, text: fmtOut(s, reg, raw, r.tone, nm, sc, sc[10], r.self), ...(r.replace_opening ? { replaceOpeningLine: r.replace_opening } : {}) };
}

export function resolveLookAttitudeSuffix(s: GameState, npc: NpcDef, reg: ContentRegistry): string | undefined {
  const soc = reg.jianghuSocial;
  if (!soc) return undefined;
  const mk = resolveBanterMetaKey(s, npc, reg), nm = soc.nodes[npc.id], bm = reg.combatBanter?.meta[mk];
  if ((!nm && !bm) || (nm?.it ?? 2) === 0 || nm?.voice === 'v_beast' || bm?.voice === 'v_beast') return undefined;
  const sc = resolveSocialTuple(s, npc, reg);
  return pickSoc(s, byCh(soc, 'look_suffix'), sc, { npc: mk, node: s.currentNodeId, voice: nm?.voice ?? bm?.voice }, `l_${mk}_${sc[0]}`, hashStr(npc.id), true)?.[2];
}
