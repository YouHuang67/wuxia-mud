import type {
  BanterAgeTier,
  BanterGapTier,
  BanterMoralsTier,
  BanterRelTag,
  ContentRegistry,
  LeapKind,
  NpcDef,
  PerceptKind,
  SocialAcquaintance,
  SocialDeedDef,
  SocialRelEventKind,
  SocialStance,
} from '@wuxia/content-schema';
import { BOUNTY_ENEMY_ID_PREFIX } from './bounty.js';
import { CUSTOM_WEAPON_ITEM_ID, validateCustomWeaponBaseName } from './forge.js';
import {
  computeApparentAge,
  computeCompositeRealmScore,
  computeEffectiveAgeRealmIndex,
  computeRealmIndex,
} from './formulas.js';
import type { ActiveCombatState, GameState, NpcRuntimeOverride, PlayerState } from './state-types.js';
import {
  computeBestLearnedCombatEffLevels,
  deriveNpcCombatProfile,
  derivePlayerStats,
  type PlayerDerivedStats,
} from './stats.js';

export const MEM_UNSEEN_REALM = 63;
export const MEM_SHOCKED = 0x1000;
export const MEM_LOST_BEFORE = 0x2000;
export const MEM_FORMER_MASTER = 0x4000;
export const MEM_SEEN_FORGE = 0x8000;
export const MEM_SEEN_CROSS_SECT = 0x10000;
export const MEM_SEEN_TOP_REALM = 0x20000;

export const PERCEPT_LIST =
  'beast_instinct know_disciple recognize_victor civilian_alarm see_through_ageless sense_unfathomable accurate_gauge sense_unease underestimate_youth underestimate_elder underestimate_plain'.split(
    ' ',
  ) as unknown as readonly PerceptKind[];

const LEAPS = 'none REALM_TOP ROLE_FLIP REALM_BAND CUSTOM_WEAPON CROSS_SECT'.split(' ').map((x, i) => (i ? `LEAP_${x}` : x)) as unknown as readonly LeapKind[];
const RELS =
  'R0_BEAST R1_BOUNTY_RIGHTEOUS R1_BOUNTY_EVIL R2_ESCORT_BANDIT R3_GUIXU_FINALE R4_ACTIVE_TEACHER_GRAD R4_ACTIVE_TEACHER R5_FORMER_MASTER R6_SAME_SECT_SENIOR R6_SAME_SECT_PEER R7_TOWN_MENTOR R8_MORALS_CLASH R9_CIVILIAN_DUEL R9_GUEST'.split(
    ' ',
  ) as unknown as readonly BanterRelTag[];
const SECTS = ' xuanzhen bagua lingxue huajian chilian xuanying xiaoyao'.split(' ');
const BOSSES = 'yuntai_xuanwei bagua_yan_zidian lingxue_bai_chenshuang huajian_li_qingyi chilian_yu_canglan xuanying_xie_wuying'.split(' ');
const WPN_CH: Record<string, string> = { sword: '剑', blade: '刀', staff: '杖', whip: '鞭' };
const OUT_BT: Record<string, number> = { spar_win: 1, spar_loss: 2, duel_spare: 3, duel_win: 4, duel_kill: 4, defeat: 7 };
const LIU = 'npc_p3_liuling_', ESC = 'npc_p3_escort_bandit_', LEO = 'npc_p2_lingxue_leopard';

export interface DecodedNpcMem {
  seenRealm: number;
  seenSect: number;
  lastBeatType: number;
  wasShocked: boolean;
  lostBefore: boolean;
  formerDirectMaster: boolean;
  seenForgeWeapon: boolean;
  seenCrossSectMove: boolean;
  seenTopRealm: boolean;
}

export interface NpcSocialContext {
  acquaintance: SocialAcquaintance;
  percept: PerceptKind;
  perceptId: number;
  leap: LeapKind;
  delayedLeap: LeapKind;
  blindGap: number;
  npcRealm: number;
  playerTrueRealm: number;
  apparentAge: number;
  ageTier: BanterAgeTier;
  isConcealedRealm: boolean;
  isVisuallyAgeless: boolean;
  deedMask: number;
  topDeedBit: number;
  topDeedId: string | null;
  topDeedFresh: boolean;
  topDeedUnremarked: boolean;
  relEvent: null | { kind: SocialRelEventKind; refNpcId: string; refNpcLabel: string };
  lastBeatType: number;
  stance: SocialStance;
  isFormerDirectMaster: boolean;
  isAliasResolved: boolean;
  mem: DecodedNpcMem;
}

export type SocTuple = readonly [
  pid: number, li: number, dli: number, gap: number, nr: number, pr: number,
  appAge: number, ageT: BanterAgeTier, ageless: boolean, dMask: number,
  tdBit: number, tdId: string | null, tdFresh: boolean, tdUn: boolean,
  relEv: readonly [SocialRelEventKind, string, string] | null,
  stance: SocialStance, acq: SocialAcquaintance, former: boolean, alias: boolean,
  mBits: number, rel: BanterRelTag,
];

const rawMem = (ov: NpcRuntimeOverride | undefined, nr: number): number =>
  ov?.m || ((ov?.defeatedCount ?? 0) >= 1 ? Math.max(0, Math.min(49, nr | 0)) | 512 | (nr >= 47 ? 0x20000 : 0) : 63);

export const srMask = (s: GameState, k: string): number =>
  (s.extensions['_sr'] as Record<string, number> | undefined)?.[k] ?? 0;

export const decodeNpcMem = (ov: NpcRuntimeOverride | undefined, nr: number): DecodedNpcMem => {
  const m = rawMem(ov, nr);
  return {
    seenRealm: m & 63, seenSect: (m >>> 6) & 7, lastBeatType: (m >>> 9) & 7,
    wasShocked: !!(m & 0x1000), lostBefore: !!(m & 0x2000), formerDirectMaster: !!(m & 0x4000),
    seenForgeWeapon: !!(m & 0x8000), seenCrossSectMove: !!(m & 0x10000), seenTopRealm: !!(m & 0x20000),
  };
};

export const encodeNpcMem = (m: DecodedNpcMem): number =>
  (m.seenRealm & 63) | ((m.seenSect & 7) << 6) | ((m.lastBeatType & 7) << 9) |
  (+m.wasShocked << 12) | (+m.lostBefore << 13) | (+m.formerDirectMaster << 14) |
  (+m.seenForgeWeapon << 15) | (+m.seenCrossSectMove << 16) | (+m.seenTopRealm << 17);

export const sectIdToCode = (s: string | null | undefined): number =>
  Math.max(0, s ? SECTS.indexOf(s.startsWith('sect_') ? s.slice(5) : s) : 0);

export const deriveSkillSectCode = (id: string | null | undefined): number =>
  id ? Math.max(0, SECTS.findIndex((s, i) => i > 0 && id.startsWith(`skill_${s}_`))) : 0;

export const isTransientFoeId = (id: string): boolean => id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || id.startsWith(ESC);
export const isNonMemNpcId = (id: string): boolean => isTransientFoeId(id) || id === LEO;

export function computePlayerTrueRealm(p: PlayerState, reg: ContentRegistry, derived?: PlayerDerivedStats): number {
  const d = derived ?? derivePlayerStats(p, reg);
  const [a, dg, pa] = computeBestLearnedCombatEffLevels(p, d, reg);
  return Math.max(d.realmIndex, computeRealmIndex(computeCompositeRealmScore(a, dg, pa)));
}

export function computeAgeContext(p: PlayerState, r: number, faceBonus: number) {
  const apparentAge = computeApparentAge(p.age, computeEffectiveAgeRealmIndex(r, faceBonus));
  const isVisuallyAgeless = apparentAge <= 34 && p.age - apparentAge >= 12;
  return {
    apparentAge,
    isVisuallyAgeless,
    ageTier: (isVisuallyAgeless ? 'ageless' : apparentAge <= 28 ? 'youth' : apparentAge <= 49 ? 'adult' : 'elder') as BanterAgeTier,
  };
}

export function computeDeedMask(s: GameState): number {
  const { npcOverrides: ov, flags: fl, vars: vr, player: p } = s, vn = (k: string) => Number(vr[k] ?? 0);
  let mask = (vn('jh_d') & 0xf0000) | +Boolean(s.completedEndings?.length), allSt = 1, kills = 0, liuSub = 0, grad = +Boolean(fl['flag_grad_cur']);
  for (let i = 0; i < 6; i += 1) {
    const sc = SECTS[i + 1]!;
    if ((ov[`npc_p${i < 3 ? 2 : 3}_${BOSSES[i]}`]?.defeatedCount ?? 0) >= 1 || fl[`flag_p3_stele_${sc}_claimed`]) mask |= 2 << i;
    if (!s.keyCollectibles.includes(`key_p3_stele_${sc}`)) allSt = 0;
  }
  for (const [k, v] of Object.entries(ov)) {
    if (v.killed) kills += 1;
    if ((v.m ?? 0) & 0x4000) grad = 1;
    if (k.startsWith(LIU) && ((v.defeatedCount ?? 0) >= 1 || v.killed)) { if (k === `${LIU}heifeng_chief`) mask |= 256; else liuSub = 1; }
  }
  const stk = vn('bounty_streak'), tr = s.activeBounty?.track;
  return (mask | (allSt << 7) | (+(!(mask & 256) && liuSub) << 9) | (+Boolean(p.customWeapon) << 10) | (grad << 11) |
    (+(vn('bounties_righteous') >= 10 || (tr === 'righteous' && stk >= 4)) << 12) |
    (+(vn('bounties_evil') >= 10 || (tr === 'evil' && stk >= 4)) << 13) |
    (+(p.morals >= 200 || (p.morals >= 160 && !kills)) << 14) |
    (+(p.morals < 60 || (p.morals < 100 && kills >= 8)) << 15) |
    (+((ov[`${ESC}4`]?.defeatedCount ?? 0) >= 1) << 19)) >>> 0;
}

export function resolveSafeFameName(s: GameState, reg: ContentRegistry, bit: number, r: number): string {
  const raw = s.player.name.trim();
  if (raw !== '无名侠客' && validateCustomWeaponBaseName(raw).ok) return raw;
  const m = s.player.morals;
  if (bit === 10 && s.player.customWeapon) return `百炼${WPN_CH[s.player.customWeapon.weaponType] ?? '兵'}主`;
  const idx = bit === 0 ? +(m >= 100) : bit === 8 ? 2 + +(m >= 100) : bit === 12 || bit === 13 ? bit - 8 : r >= 35 && m < 60 ? 6 : r >= 35 && m >= 200 ? 7 : 8;
  return reg.bundle.world_copy?.x?.[444]?.split(' ')[idx] ?? '神秘高人';
}

export const getNpcRefTitle = (id: string, reg: ContentRegistry): string =>
  reg.jianghuSocial?.nodes[id]?.ref_title ?? reg.getNpc(id)?.name ?? id;

export function resolveBanterMetaKey(s: GameState, npc: NpcDef, reg: ContentRegistry): string {
  const meta = reg.combatBanter?.meta;
  if (meta && npc.id in meta) return npc.id;
  if (npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX)) {
    const k = s.activeBounty?.archId ? `bty_${s.activeBounty.archId}` : '';
    return k && meta && k in meta ? k : s.activeBounty?.track === 'evil' ? 'bty_default_e' : 'bty_default_r';
  }
  return npc.id;
}

export function canNpcHearDeed(s: GameState, npc: NpcDef, deed: SocialDeedDef, reg: ContentRegistry): boolean {
  const nm = reg.jianghuSocial?.nodes[npc.id], it = nm ? nm.it : npc.id === LEO ? 0 : 2;
  if (it <= 0 || it < deed.min_it) return false;
  const sc = npc.sect_id, ties = nm?.gossip_ties ?? reg.combatBanter?.meta[resolveBanterMetaKey(s, npc, reg)]?.gossip_ties ?? [];
  return deed.scope.some((t) =>
    t === 'jianghu' || (t === 'local' && it >= 2) || (t === 'hubs' && it >= 3) ||
    (t === 'town' && nm?.circle === 'B' && npc.alignment !== 'evil') ||
    (t === 'weapon_foes' && Boolean(npc.combat_stats.equipped_weapon_id)) ||
    (sc && sc !== 'sect_none' && (t === sc || (t === 'pact' && npc.is_boss) || (t === 'cur_sect' && sc === s.player.sectId))) ||
    (npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) && t === (s.activeBounty?.track === 'evil' ? 'bounty_e' : 'bounty_r')) ||
    ties.includes(t) || (t.startsWith('bty_') && ties.includes(`sect_${t.slice(4)}`)),
  );
}

export function canHubHearDeed(s: GameState, nodeId: string, deed: SocialDeedDef, reg: ContentRegistry): boolean {
  const hub = reg.socialHubsByNode.get(nodeId);
  if (!hub) return false;
  const tags = hub.tags ?? [];
  return deed.scope.some((t) => t === 'jianghu' || t === 'hubs' || t === 'local' || tags.includes(t) || (t === 'cur_sect' && Boolean(s.player.sectId && tags.includes(s.player.sectId)))) ||
    hub.speakers.some((id) => { const n = reg.getNpc(id); return Boolean(n && canNpcHearDeed(s, n, deed, reg)); });
}

export function pickBestDeed(
  deeds: readonly SocialDeedDef[], mask: number, ld: number, sr: number, ok: (d: SocialDeedDef) => boolean,
): readonly [number, string | null, boolean, boolean] {
  let best: SocialDeedDef | null = null, bs = -1;
  for (const d of deeds) {
    if (!(mask & (1 << d.bit)) || !ok(d)) continue;
    const un = !(sr & (1 << d.bit));
    const sc = d.pri * 10 + (d.bit + 1 === ld && un ? 200 : 0) + (un ? 25 : 0);
    if (sc > bs || (sc === bs && best && d.bit < best.bit)) { bs = sc; best = d; }
  }
  return best ? [best.bit, best.id, best.bit + 1 === ld, !(sr & (1 << best.bit))] : [-1, null, false, false];
}

export function findTopDeedForHub(s: GameState, nodeId: string, mask: number, reg: ContentRegistry) {
  const [bit, id, fresh, unremarked] = pickBestDeed(
    reg.jianghuSocial?.deeds ?? [], mask, Number(s.vars['ld'] ?? 0), srMask(s, `hub_${nodeId}`),
    (d) => canHubHearDeed(s, nodeId, d, reg),
  );
  return { bit, id, fresh, unremarked };
}

export function resolveSocialTuple(
  s: GameState, npc: NpcDef, reg: ContentRegistry, opts?: { moveSkillId?: string; moveUnlockLevel?: number },
): SocTuple {
  const p = s.player, id = npc.id, d = derivePlayerStats(p, reg);
  const pr = computePlayerTrueRealm(p, reg, d), nr = deriveNpcCombatProfile(npc, reg).realmIndex, gap = pr - nr;
  const { apparentAge: appAge, isVisuallyAgeless: ageless, ageTier } = computeAgeContext(p, pr, d.facePassiveBonus);
  const nodes = reg.jianghuSocial?.nodes, nm = nodes?.[id], bm = reg.combatBanter?.meta[resolveBanterMetaKey(s, npc, reg)];
  const tp = nm?.tp ?? bm?.tp ?? 'cautious', sen = nm?.seniority ?? bm?.seniority ?? 'S2';
  const beast = id === LEO || nm?.voice === 'v_beast' || bm?.voice === 'v_beast';
  const trans = isTransientFoeId(id), civ = tp === 'civilian' && !beast;
  const ov = trans ? undefined : s.npcOverrides[id], dc = ov?.defeatedCount ?? 0, m = rawMem(ov, nr);
  const seenR = m & 63, former = !!(m & 0x4000), dMask = computeDeedMask(s);
  const [tdBit, tdId, tdFresh, tdUn] = pickBestDeed(
    reg.jianghuSocial?.deeds ?? [], dMask, Number(s.vars['ld'] ?? 0), srMask(s, id),
    (x) => canNpcHearDeed(s, npc, x, reg),
  );
  const hasS = !!(npc.sect_id && npc.sect_id !== 'sect_none'), tw = nm?.circle === 'B' && npc.alignment !== 'evil';
  const isTownMentor = tw && npc.teachable_skills.some((ts) => (p.skills[ts.skill_id]?.level ?? 0) >= 1);

  let relEv: readonly [SocialRelEventKind, string, string] | null = null;
  if ((nm?.it ?? 2) > 0 && !beast) {
    const adj = reg.socialAdj.get(id) ?? [];
    let bp = 0, bid = '';
    for (const [oid, o] of Object.entries(s.npcOverrides)) {
      if (oid === id || (!o.killed && (o.defeatedCount ?? 0) < 1)) continue;
      const on = reg.getNpc(oid);
      const lore = adj.some((e) => (e.targetId === 'group_liuling' ? oid.startsWith(LIU) : e.kind === 'E5_LORE_TIE' && e.targetId === oid));
      const same = hasS && on?.sect_id === npc.sect_id;
      const pact = !same && hasS && npc.is_boss && on?.is_boss && on.sect_id && on.sect_id !== 'sect_none';
      const liuR = id.startsWith(LIU) && oid.startsWith(LIU);
      if (!lore && !same && !pact && !liuR && !(tw && nodes?.[oid]?.circle === 'B' && on?.alignment !== 'evil')) continue;
      const cp = o.killed ? 4 : !lore && ((same && on?.is_boss && !npc.is_boss) || (liuR && oid === `${LIU}heifeng_chief`)) ? 3 : !lore && pact ? 2 : 1;
      if (cp > bp || (cp === bp && oid < bid)) { bp = cp; bid = oid; }
    }
    if (bp) relEv = [(['ally_defeated', 'rival_beaten', 'master_beaten', 'ally_killed'] as const)[bp - 1]!, bid, nodes?.[bid]?.ref_title ?? reg.getNpc(bid)?.name ?? bid];
  }

  const aliasTag = !!nm?.gossip_ties?.includes('alias');
  const hi = sen === 'S4' || npc.is_boss === true || aliasTag || (sectIdToCode(npc.sect_id) === 4 && tp === 'cautious') || nr >= 36;
  const bt = (m >>> 9) & 7;
  const pid = beast ? 0
    : p.teacherId === id || former || isTownMentor ? 1
    : !trans && (seenR < 63 || dc >= 1)
      ? dc >= 1 || (bt >= 1 && bt <= 5 && bt !== 2) ? 2 : civ ? 3 : hi && ageless ? 4 : pr >= 47 && (hi || tp === 'cautious') ? 5 : gap >= 5 ? 7 : 6
    : civ ? 3
    : hi ? (ageless ? 4 : pr >= 47 || gap >= 8 ? 5 : 6)
    : tp === 'cautious' ? (ageless && nr >= 25 ? 4 : pr >= 47 || gap >= 8 ? 5 : gap >= 5 ? 7 : 6)
    : gap >= 5 || pr >= 47 || (trans && (gap >= 3 || (gap >= 1 && appAge <= 24)))
      ? (appAge <= 28 ? 8 : appAge >= 50 ? 9 : 10)
    : gap >= 3 ? 7 : 6;

  let li = 0, dli = 0;
  if (!trans && !beast && !civ && seenR < 63) {
    const lowD = gap >= 5 && !hi, rl = reg.realms.realms;
    if (pr >= 47 && !(m & 0x20000)) { if (lowD) dli = 1; else li = 1; }
    else if ((m & 0x2000) && !dc && pr >= nr) li = 2;
    else if ((rl[Math.min(49, pr)]?.tier_group ?? 1) - (rl[Math.min(49, seenR)]?.tier_group ?? 1) >= 2 || pr - seenR >= 8) { if (lowD) dli = 3; else li = 3; }
    else if (p.equippedGear.weapon === CUSTOM_WEAPON_ITEM_ID && p.customWeapon && !(m & 0x8000)) li = 4;
    if (opts?.moveSkillId && (opts.moveUnlockLevel ?? 0) >= 60 && !(m & 0x10000) && ((m >>> 6) & 7) >= 1) {
      const cs = deriveSkillSectCode(opts.moveSkillId);
      if (cs >= 1 && cs <= 6 && cs !== sectIdToCode(npc.sect_id) && cs !== ((m >>> 6) & 7)) li = 5;
    }
  }

  const sameS = hasS && npc.sect_id === p.sectId, alias = nm?.circle === 'B' && aliasTag && !!(dMask & 1);
  return [
    pid, li, dli, gap, nr, pr, appAge, ageTier, ageless, dMask, tdBit, tdId, tdFresh, tdUn, relEv,
    alias || (tdBit === 0 && npc.alignment !== 'evil') ? 'reverent'
      : pid === 2 && gap >= 5 && (tp === 'arrogant' || civ) ? 'fearful'
      : relEv?.[0] === 'ally_killed' || trans || (npc.alignment === 'evil' && p.morals >= 160) || (npc.alignment === 'righteous' && p.morals < 100 && !civ) ? 'hostile'
      : pid === 2 || (tdBit >= 0 && npc.alignment !== 'evil') ? (gap >= 10 ? 'reverent' : 'respectful')
      : p.teacherId === id || sameS || tw ? 'warm' : 'cautious',
    (!trans && (seenR < 63 || dc >= 1)) || p.teacherId === id || former || tw || sameS ? 'face_known' : tdBit >= 0 || relEv ? 'name_heard' : 'stranger',
    former, alias, m,
    RELS[
      beast ? 0 : id.startsWith(BOUNTY_ENEMY_ID_PREFIX) ? (s.activeBounty?.track === 'evil' ? 2 : 1)
      : id.startsWith(ESC) ? 3 : nm?.circle === 'D' && aliasTag ? 4
      : p.teacherId === id ? (s.flags['flag_grad_cur'] ? 5 : 6) : former ? 7
      : sameS ? (sen === 'S3' || sen === 'S4' || npc.teachable_skills.length ? 8 : 9)
      : tp === 'civilian' ? 12 : tw && (npc.teachable_skills.length || aliasTag) ? 10
      : (npc.alignment === 'righteous' && p.morals < 100) || (npc.alignment === 'evil' && p.morals >= 160) ? 11 : 13
    ]!,
  ];
}

export function resolveNpcSocialContext(
  s: GameState, npc: NpcDef, reg: ContentRegistry, opts?: { moveSkillId?: string; moveUnlockLevel?: number },
): NpcSocialContext {
  const t = resolveSocialTuple(s, npc, reg, opts);
  return {
    acquaintance: t[16], percept: PERCEPT_LIST[t[0]]!, perceptId: t[0], leap: LEAPS[t[1]]!, delayedLeap: LEAPS[t[2]]!,
    blindGap: t[3], npcRealm: t[4], playerTrueRealm: t[5], apparentAge: t[6], ageTier: t[7],
    isConcealedRealm: t[5] >= 47, isVisuallyAgeless: t[8], deedMask: t[9], topDeedBit: t[10], topDeedId: t[11],
    topDeedFresh: t[12], topDeedUnremarked: t[13],
    relEvent: t[14] ? { kind: t[14][0], refNpcId: t[14][1], refNpcLabel: t[14][2] } : null,
    lastBeatType: (t[19] >>> 9) & 7, stance: t[15], isFormerDirectMaster: t[17], isAliasResolved: t[18],
    mem: decodeNpcMem({ m: t[19] }, t[4]),
  };
}

export const resolveNpcRelTag = (s: GameState, npc: NpcDef, _ctx: NpcSocialContext, reg: ContentRegistry): BanterRelTag => resolveSocialTuple(s, npc, reg)[20];
export const resolveBanterGapTier = (nr: number, pr: number): BanterGapTier => { const g = nr - pr; return g <= -10 ? 'crush' : g <= -4 ? 'strong_p' : g <= 3 ? 'peer' : g <= 11 ? 'strong_e' : 'overwhelm'; };
export const resolveMoralsTier = (m: number): BanterMoralsTier => (m >= 160 ? 'hero' : m >= 128 ? 'good' : m >= 100 ? 'grey' : 'evil');
export const leapName = (i: number): LeapKind => LEAPS[i]!;

export function markFormerDirectMasterInPlace(s: GameState, id: string, reg: ContentRegistry): void {
  const npc = reg.getNpc(id);
  if (!npc || isNonMemNpcId(id)) return;
  const ov = (s.npcOverrides[id] ??= {});
  ov.m = rawMem(ov, deriveNpcCombatProfile(npc, reg).realmIndex) | 0x4000;
}

export function recordCombatMemoryInPlace(
  s: GameState,
  npc: NpcDef,
  outcome: 'spar_win' | 'spar_loss' | 'duel_win' | 'duel_spare' | 'duel_kill' | 'defeat' | 'fled' | 'draw',
  c: ActiveCombatState,
  reg: ContentRegistry,
): void {
  const gt = c.growthTrack;
  if ((gt?.playerActions ?? 0) < 1 && (gt?.roundsFought ?? 0) < 1) return;
  const prev = computeDeedMask(s), p = s.player, d = derivePlayerStats(p, reg);
  const pr = computePlayerTrueRealm(p, reg, d), nr = deriveNpcCombatProfile(npc, reg).realmIndex;
  const won = outcome === 'spar_win' || outcome.startsWith('duel_'), one = won && c.round === 1 && (gt?.playerActions ?? 0) <= 1;

  const jh =
    ((Number(s.vars['jh_d'] ?? 0) & 0xf0000) |
      (+(one && nr >= 15) << 16) |
      (+(won && !d.hasWeapon && !!npc.combat_stats.equipped_weapon_id && nr >= 15) << 17) |
      (+(outcome === 'duel_spare' && (npc.id.startsWith(LIU) || nr >= 25)) << 18) |
      (+(won && npc.id === `${ESC}4`) << 19)) >>> 0;
  if (jh) s.vars['jh_d'] = jh;

  if (!isNonMemNpcId(npc.id)) {
    const ov = (s.npcOverrides[npc.id] ??= {}), m = rawMem(ov, nr), oldR = m & 63, bM = c.bM ?? 0;
    let dom = (m >>> 6) & 7, bu = 0;
    for (const [sk, u] of Object.entries(gt?.usedSkills ?? {})) {
      const sc = deriveSkillSectCode(sk);
      if (sc >= 1 && u > bu) { bu = u; dom = sc; }
    }
    ov.m =
      (m & ~0xfff) |
      ((oldR === 63 ? Math.min(49, pr) : Math.max(oldR, Math.min(49, pr))) & 63) |
      ((dom & 7) << 6) | (((one ? 5 : OUT_BT[outcome] ?? 6) & 7) << 9) |
      (bM & 0x40000 ? 0x1000 : 0) | (+(outcome === 'spar_loss' || outcome === 'defeat') << 13) |
      (+(p.equippedGear.weapon === CUSTOM_WEAPON_ITEM_ID && !!p.customWeapon) << 15) |
      (bM & 0x80000 ? 0x10000 : 0) | (+(pr >= 47) << 17);
  }

  const gain = (computeDeedMask(s) & ~prev) >>> 0;
  if (gain) {
    let bb = -1, bp = -1;
    for (const de of reg.jianghuSocial?.deeds ?? []) {
      if ((gain & (1 << de.bit)) && de.pri > bp) { bp = de.pri; bb = de.bit; }
    }
    if (bb < 0) for (let b = 0; b < 20; b += 1) if (gain & (1 << b)) { bb = b; break; }
    if (bb >= 0) s.vars['ld'] = bb + 1;
  }
}
