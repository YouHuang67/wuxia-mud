import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContentRegistry } from '../packages/content-schema/src/index.js';
import {
  CUSTOM_WEAPON_ITEM_ID,
  MAX_WXM1_LENGTH,
  canHubHearDeed,
  canNpcHearDeed,
  cloneState,
  computeDeedMask,
  createNewGame,
  decodeNpcMem,
  encodeSaveCode,
  reconcileStateWithRegistry,
  resolveCombatBanter,
  resolveDialogueSocialLead,
  resolveLookAttitudeSuffix,
  resolveNpcRelTag,
  resolveNpcSocialContext,
  resolveRoomAmbientQuote,
  resolveSafeFameName,
  resolveSettlementText,
  selectDialogueTextFrame,
  selectNpcTextSheet,
  selectSceneTextView,
  startCombatInPlace,
  step,
} from '../packages/engine/src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const WORLD_BUNDLE_PATH = path.join(ROOT, 'packages/content-schema/dist/wuxia-world.bundle.json');

const args = process.argv.slice(2);
const seedMode = args.includes('--seed-mode');
const sampleIdx = args.indexOf('--sample');
const sampleCount = sampleIdx >= 0 ? Math.max(1, Number(args[sampleIdx + 1] ?? 60)) : 0;

const ZERO_COLON_ID = /^[a-z0-9_]+$/;
const EMOJI_RE = /(?:[\u{2600}-\u{27BF}\u{1F000}-\u{1FFFF}]|\uFE0F)/u;
const HANZI_RE = /\p{Script=Han}/gu;
const countHanzi = (s) => s.match(HANZI_RE)?.length ?? 0;

const RED01_BEAST_FORBIDDEN = /[「」]|我|某|老夫|少侠|你|施主/;
const RED02B_SWAGGER = /乳臭未干|小崽子|不经打|三脚猫|嫩雏儿|小白脸|老骨头|送上门|领死|爷爷|老子/;
const RED02C_AMNESIA = /哪来的|初见|无名小卒|不知天高地厚|小白脸|毛头小子|老骨头/;
const RED03_YOUTH_WORDS = /小娃娃|小毛孩|乳臭未干|少年|雏儿|小丫头/;
const RED04_ELDER_YOUNG = /少侠|(?<!本)姑娘|小子|年轻人|后生/;
const RED04_PRODIGY_AGELESS = /百年老怪|驻颜老前辈|返老还童/;
const RED06_GENDERED = /男|女|少侠|(?<!本)姑娘|女侠|兄台|丫头|汉子|婆娘|老丈|老夫人/;
const RED08_TRAITOR = /叛徒|叛师|欺师灭祖|逐出师门/;
const RED09_CIV_VIOLENT = /杀你|扒皮|看刀|买路银|小崽子|婆娘|蠢货/;
const RED13_SPAR_BAD = /饶命|杀你|买路银|扒皮|留全尸|风紧扯呼/;
const RED13_DUEL_BAD = /让三招|班门弄斧|切磋指点|点到为止/;
const RED14_BAD_FAME = /[A-Za-z0-9]|无名侠客|那位那位|初露锋芒|风华绝代|博古通玄|已处理/;
const CLEANROOM_RE = /魔法|法术|技能|暴击|血条|蓝条|副本|系统|等级|经验值|挂机|伤害值|掉落|\b(?:Boss|HP|MP|NPC|AI|DPS|Buff|Debuff)\b/i;
const POSE_WEAPON_RE = /[剑刀杖鞭枪棍锤斧针爪]/;
const BAD_ADDR_PREFIX = /(?:你这|小|老|臭|好个)\{addr\}/;
const BAD_FAME_PREFIX = /(?:那位|这位)\{fameName\}/;
const DOUBLE_ADDR_WORDS = /老前辈|前辈|少侠|女侠|阁下|老施主|女施主|小施主|施主|道友|老居士|女居士|居士|小友|兄台|大侠|老夫人|小崽子|小丫头|老匹夫|老太婆|老东西|徒儿/;
const DOUBLE_SELF_WORDS = /老夫|老衲|贫道|在下|本座|本阁|本舵主|本寨主|老子|爷爷|小的|奴家|老婆子|某家|洒家|为师/;

const ALL_19_STAGES = [
  'os', 'od', 'ma', 'ms_shock', 'mh', 'mc', 'mp', 'mr', 'ms',
  'esw', 'esl', 'esf', 'edp', 'edw', 'eds', 'edk', 'edm', 'edf', 'edrw',
];
const ALL_13_SETTLEMENTS = [
  'init_sp', 'init_se', 'init_dp', 'init_de',
  'sw', 'sl', 'sf', 'dr', 'dw', 'ds', 'dm', 'df', 'drw',
];
const CIVILIANS = new Set([
  'npc_anping_wang_apo', 'npc_anping_tie_laohan', 'npc_anping_bai_yaoshi', 'npc_anping_zhang_tailor',
  'npc_anping_pawn_boss', 'npc_anping_liu_sanniang', 'npc_anping_gu_xiansheng', 'npc_p2_bagua_chenbo',
]);
const XUANZHEN_NPCS = new Set([
  'npc_p2_yuntai_daotong', 'npc_p2_yuntai_songfeng', 'npc_p2_yuntai_heting', 'npc_p2_yuntai_xuanwei',
  'bty_r_liangyi',
]);
const CORE_NON_HUB_ROOMS = ['anping_yamen', 'anping_wuguan', 'anping_smithy', 'anping_home', 'anping_west'];

const violations = [];
const fail = (layer, code, detail) => {
  if (violations.length < 200) violations.push(`[${layer}][${code}] ${detail}`);
};

const bundle = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8'));
const reg = createContentRegistry(bundle);
const social = reg.jianghuSocial;
const banter = reg.combatBanter;

if (!social || !banter) {
  console.error('[V120-GATE-FAIL] Missing jianghu_social or combat_banter in wuxia-world.bundle.json');
  process.exit(1);
}

// ============================================================================
// Layer 1: Graph Topology, Profile Completeness & Zero-Colon IDs
// ============================================================================
const staticNpcs = reg.npcs;
const bountyArchs = bundle.bounty_pool?.archetypes ?? [];

for (const npc of staticNpcs) {
  if (!social.nodes[npc.id]) fail('L1', 'MISSING_NODE', `jianghu_social.nodes missing ${npc.id}`);
  if (!banter.meta[npc.id]) fail('L1', 'MISSING_META', `combat_banter.meta missing ${npc.id}`);
}
for (const arch of bountyArchs) {
  const k = `bty_${arch.id}`;
  if (!banter.meta[k]) fail('L1', 'MISSING_BTY_META', `combat_banter.meta missing ${k}`);
}
for (const fb of ['bty_default_r', 'bty_default_e']) {
  if (!banter.meta[fb]) fail('L1', 'MISSING_BTY_FB', `combat_banter.meta missing ${fb}`);
}
const allIdTokens = [
  ...Object.keys(social.nodes),
  ...Object.keys(social.hubs),
  ...social.ties.flatMap((t) => [t.id, t.a, t.b]),
  ...social.deeds.flatMap((d) => [d.id, ...d.scope]),
  ...Object.keys(banter.meta),
  ...Object.keys(banter.overrides),
  ...banter.rules.map((r) => r.id),
];
for (const tok of allIdTokens) {
  if (!ZERO_COLON_ID.test(tok)) fail('L1', 'COLON_OR_BAD_ID', `Invalid ID token "${tok}"`);
}
if (social.ties.length !== 12) fail('L1', 'TIE_COUNT', `Expected 12 explicit ties, got ${social.ties.length}`);
const aliasPairs = social.ties.filter((t) => t.kind === 'E6_ALIAS_OF');
if (aliasPairs.length !== 2) fail('L1', 'ALIAS_COUNT', `Expected 2 E6_ALIAS_OF ties, got ${aliasPairs.length}`);
for (const t of social.ties) {
  if (t.a === t.b) fail('L1', 'SELF_LOOP', `Tie ${t.id} self-loops on ${t.a}`);
  if (!(reg.socialAdj.get(t.a)?.some((e) => e.targetId === t.b))) fail('L1', 'ADJ_MISSING', `socialAdj missing ${t.a}->${t.b}`);
  if (t.bi !== false && !(reg.socialAdj.get(t.b)?.some((e) => e.targetId === t.a))) fail('L1', 'ADJ_BI_MISSING', `socialAdj missing ${t.b}->${t.a}`);
}
if (Object.keys(social.hubs).length !== 10) fail('L1', 'HUB_COUNT', `Expected 10 hubs, got ${Object.keys(social.hubs).length}`);
if (social.deeds.length !== 20) fail('L1', 'DEED_COUNT', `Expected 20 deeds, got ${social.deeds.length}`);
const leopardNode = social.nodes['npc_p2_lingxue_leopard'];
const leopardMeta = banter.meta['npc_p2_lingxue_leopard'];
if (!leopardNode || leopardNode.it !== 0 || leopardNode.voice !== 'v_beast' || !leopardMeta?.narration) {
  fail('L1', 'RED01_LEOPARD_META', 'npc_p2_lingxue_leopard must be it=0, v_beast, narration=true');
}
for (const cid of CIVILIANS) {
  const n = social.nodes[cid];
  const m = banter.meta[cid];
  if (n?.tp !== 'civilian' || m?.tp !== 'civilian' || m?.tone !== 'formal') {
    fail('L1', 'RED09_CIV_META', `Civilian ${cid} must have tp=civilian and tone=formal`);
  }
}
if (banter.voices.v_zen_monk.tone !== 'monk') fail('L1', 'RED05_MONK_TONE', 'v_zen_monk must have tone=monk');
if (social.nodes['npc_p3_xuanying_lu_xiaopang']?.voice !== 'v_jianghu_ranger') {
  fail('L1', 'UX_P0_03_XIAOPANG', 'npc_p3_xuanying_lu_xiaopang must use v_jianghu_ranger');
}

// ============================================================================
// Layer 2: Deed Reachability Matrix (20 deeds x 63 static NPCs + 10 hubs = 1,460)
// ============================================================================
const l2Base = createNewGame({ name: '林清风', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 12001 }, reg);
l2Base.player.sectId = 'sect_xuanzhen';
let l2Projections = 0;
for (const deed of social.deeds) {
  let npcReach = 0;
  for (const npc of staticNpcs) {
    l2Projections += 1;
    const heard = canNpcHearDeed(l2Base, npc, deed, reg);
    if (npc.id === 'npc_p2_lingxue_leopard' && heard) {
      fail('L2', 'BEAST_HEARD_DEED', `Leopard heard deed ${deed.id}`);
    }
    if (heard) npcReach += 1;
  }
  for (const nodeId of Object.keys(social.hubs)) {
    l2Projections += 1;
    canHubHearDeed(l2Base, nodeId, deed, reg);
  }
  if (npcReach === 0) fail('L2', 'GHOST_DEED', `Deed ${deed.id} (bit ${deed.bit}) reached 0 NPCs`);
}
const l2Fame = cloneState(l2Base);
l2Fame.completedEndings = ['ending_righteous'];
const strangerCtx = resolveNpcSocialContext(l2Fame, reg.getNpc('npc_p3_liuling_chiyan_chief'), reg);
if (strangerCtx.acquaintance !== 'name_heard') {
  fail('L2', 'NAME_HEARD_FAIL', `Expected name_heard for Guixu hero on chiyan_chief, got ${strangerCtx.acquaintance}`);
}

// ============================================================================
// Layer 3A: 15-Profile Cartesian Sweep (strict 20/24 cap & real room_ambient ctx)
// ============================================================================
const PROFILES = [
  { id: 'P01_novice_m', name: '林清风', gender: 0, age: 16, morals: 130, skillLv: 10, exp: 500, sectId: null },
  { id: 'P02_novice_f', name: '苏婉清', gender: 1, age: 18, morals: 140, skillLv: 20, exp: 3000, sectId: 'sect_huajian', teacherId: 'npc_p3_huajian_su_wanci' },
  { id: 'P03_novice_u', name: '无名侠客', gender: 2, age: 22, morals: 120, skillLv: 35, exp: 15000, sectId: null },
  { id: 'P04_adult_hero_m', name: '林清风', gender: 0, age: 35, morals: 210, skillLv: 120, exp: 350000, sectId: 'sect_bagua', teacherId: 'npc_p2_bagua_yan_zidian', grad: true },
  { id: 'P05_adult_evil_f', name: '夜青霜', gender: 1, age: 33, morals: 40, skillLv: 140, exp: 500000, sectId: 'sect_xuanying' },
  { id: 'P06_adult_u', name: 'Test_001', gender: 2, age: 40, morals: 110, skillLv: 150, exp: 600000, sectId: null, customWeapon: true },
  { id: 'P07_elder_hero_m', name: '沈苍松', gender: 0, age: 62, morals: 220, skillLv: 180, exp: 900000, sectId: 'sect_xuanzhen', teacherId: 'npc_p2_yuntai_xuanwei', grad: true },
  { id: 'P08_elder_evil_f', name: '冷画眉', gender: 1, age: 58, morals: 50, skillLv: 160, exp: 700000, sectId: null },
  { id: 'P09_elder_u', name: '无名侠客', gender: 2, age: 65, morals: 130, skillLv: 60, exp: 40000, sectId: null },
  { id: 'P10_ageless_hero_m', name: '林清风', gender: 0, age: 88, morals: 230, skillLv: 255, exp: 2000000, sectId: 'sect_lingxue', customWeapon: true, guixu: true, liuling: true },
  { id: 'P11_ageless_evil_f', name: '柳轻烟', gender: 1, age: 76, morals: 30, skillLv: 255, exp: 2000000, sectId: 'sect_xuanying', guixu: true },
  { id: 'P12_ageless_u', name: 'Test_001', gender: 2, age: 80, morals: 140, skillLv: 255, exp: 2000000, sectId: null, unarmed: true, guixu: true },
  { id: 'P13_unarmed_master', name: '林清风', gender: 0, age: 26, morals: 180, skillLv: 220, exp: 1400000, sectId: 'sect_chilian', unarmed: true, liuling: true },
  { id: 'P14_aged_novice', name: '老陈头', gender: 0, age: 78, morals: 130, skillLv: 45, exp: 25000, sectId: null },
  { id: 'P15_young_prodigy', name: '林清风', gender: 0, age: 20, morals: 190, skillLv: 255, exp: 2000000, sectId: 'sect_xuanzhen', customWeapon: true, guixu: true },
];

function buildProfileState(spec) {
  const s = createNewGame({ name: spec.name, gender: spec.gender, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 12010 }, reg);
  s.player.age = spec.age;
  s.player.morals = spec.morals;
  s.player.exp = spec.exp;
  s.player.sectId = spec.sectId;
  if (spec.teacherId) s.player.teacherId = spec.teacherId;
  if (spec.grad) s.flags['flag_grad_cur'] = true;
  if (spec.guixu) s.completedEndings = ['ending_righteous'];
  if (spec.liuling) s.npcOverrides['npc_p3_liuling_heifeng_chief'] = { defeatedCount: 1 };
  const lv = spec.skillLv;
  for (const sk of [
    'basic_unarmed', 'basic_sword', 'basic_dodge', 'basic_parry', 'basic_force',
    'skill_xuanzhen_liangyi_fist', 'skill_xuanzhen_liangyi_sword', 'skill_xuanzhen_tayun_step',
    'skill_xuanzhen_liangyi_force', 'skill_lingxue_hanmei_sword',
  ]) {
    s.player.skills[sk] = { level: lv, progress: 0 };
  }
  s.player.equippedSkills.unarmed = 'skill_xuanzhen_liangyi_fist';
  s.player.equippedSkills.dodge = 'skill_xuanzhen_tayun_step';
  s.player.equippedSkills.parry = 'skill_xuanzhen_liangyi_sword';
  s.player.equippedSkills.force = 'skill_xuanzhen_liangyi_force';
  if (!spec.unarmed) {
    s.player.equippedSkills.weapon = 'skill_xuanzhen_liangyi_sword';
    if (spec.customWeapon) {
      s.player.customWeapon = {
        id: CUSTOM_WEAPON_ITEM_ID, weaponType: 'blade', baseName: '断水', prefixIndex: 0, prefixName: '青锋',
        infixKind: 'zhuixing', infixName: '追星', infixValue: 18, suffixStat: 'str', suffixValue: 5, atk: 120, reforgeCount: 0,
      };
      s.inventory.push({ itemId: CUSTOM_WEAPON_ITEM_ID, quantity: 1 });
      s.player.equippedGear.weapon = CUSTOM_WEAPON_ITEM_ID;
    } else {
      s.inventory.push({ itemId: 'item_sword_iron', quantity: 1 });
      s.player.equippedGear.weapon = 'item_sword_iron';
    }
  } else {
    s.player.equippedGear.weapon = null;
  }
  return s;
}

const bountyDummyNpcs = bountyArchs.map((arch) => ({
  arch,
  npc: {
    ...reg.getNpc('npc_evil_ruffian'),
    id: `bounty_target_${arch.id}`,
    name: arch.name,
    title: arch.title,
    gender: arch.gender,
    alignment: arch.track === 'righteous' ? 'evil' : 'righteous',
    can_spar: false,
    is_boss: false,
    sect_id: null,
  },
}));

const SWEEP_STAGES = ['os', 'od', 'ms_shock', 'esw', 'edp', 'edw'];
let l3aCount = 0;

function auditRenderedText(
  layer, tag, text, maxHanzi, minHanzi, gender, ageTier, apparentAge,
  npcId, rel, stage, mode, shocked, seniority, gap, isLeopard, isProdigy, percept = '',
) {
  if (!text || text.trim().length === 0) fail(layer, 'G01_EMPTY', `${tag} empty`);
  if (text.includes('{') || text.includes('}')) fail(layer, 'G01_SLOT', `${tag} unresolved slot: ${text}`);
  if (/\d/.test(text)) fail(layer, 'G07_DIGIT', `${tag} contains digit: ${text}`);
  if (EMOJI_RE.test(text)) fail(layer, 'G08_EMOJI', `${tag} contains emoji: ${text}`);
  if (/[A-Za-z]/.test(text)) fail(layer, 'RED14_ASCII', `${tag} contains ASCII: ${text}`);
  if (CLEANROOM_RE.test(text)) fail(layer, 'CLEANROOM', `${tag} cleanroom hit: ${text}`);
  if (/[「」]/.test(text)) fail(layer, 'RED10_NESTED_QUOTE', `${tag} nested quote brackets: ${text}`);
  const hz = countHanzi(text);
  if (hz > maxHanzi) fail(layer, 'G07_MAX_LEN', `${tag} ${hz}>${maxHanzi}: ${text}`);
  if (hz < minHanzi) fail(layer, 'G07_MIN_LEN', `${tag} ${hz}<${minHanzi}: ${text}`);
  if (isLeopard && RED01_BEAST_FORBIDDEN.test(text)) fail(layer, 'RED01_BEAST', `${tag} beast spoke: ${text}`);
  if ((stage === 'os' || stage === 'od') && !shocked && percept.startsWith('underestimate_')) {
    const badRe = percept === 'underestimate_elder' ? /怪胎|妖女|高人|高手/ : /怪胎|妖女|高人|高手|前辈/;
    if (badRe.test(text)) fail(layer, 'RED02A_AGELESS_ADDR_LEAK', `${tag} (${percept}) leaked ageless addr: ${text}`);
  }
  if (gender === 2 && !isLeopard && RED06_GENDERED.test(text)) fail(layer, 'RED06_GENDER_U', `${tag} gendered for u: ${text}`);
  if ((ageTier === 'adult' || ageTier === 'elder') && RED03_YOUTH_WORDS.test(text)) fail(layer, 'RED03_ADULT_YOUTH', `${tag} youth word on ${ageTier}: ${text}`);
  if (apparentAge >= 50 && RED04_ELDER_YOUNG.test(text)) fail(layer, 'RED04_ELDER_YOUNG', `${tag} young addr on apparentAge=${apparentAge}: ${text}`);
  if (isProdigy && RED04_PRODIGY_AGELESS.test(text)) fail(layer, 'RED04_PRODIGY', `${tag} ageless elder word on prodigy: ${text}`);
  if ((seniority === 'S3' || seniority === 'S4') && ageTier === 'elder' && gap !== 'crush' && gap !== 'strong_p' && text.includes('老前辈')) {
    fail(layer, 'RED05_SENIOR_ELDER', `${tag} S3/S4 called weak elder 老前辈: ${text}`);
  }
  if (!XUANZHEN_NPCS.has(npcId) && text.includes('道友')) fail(layer, 'RED05_DAO_YOU', `${tag} non-Xuanzhen said 道友: ${text}`);
  if ((rel === 'R4_ACTIVE_TEACHER_GRAD' || rel === 'R5_FORMER_MASTER') && RED08_TRAITOR.test(text)) fail(layer, 'RED08_TRAITOR', `${tag} traitor word: ${text}`);
  if (CIVILIANS.has(npcId) && RED09_CIV_VIOLENT.test(text)) fail(layer, 'RED09_CIVILIAN', `${tag} violent civilian: ${text}`);
  if ((shocked === 1 || stage === 'esw' || stage === 'edp' || stage === 'edw' || stage === 'eds' || stage === 'edk') && RED02B_SWAGGER.test(text)) {
    fail(layer, 'RED02B_SWAGGER', `${tag} swagger when shocked/defeated: ${text}`);
  }
  if (mode === 'spar' && RED13_SPAR_BAD.test(text)) fail(layer, 'RED13_SPAR', `${tag} duel slang in spar: ${text}`);
  if (mode === 'duel' && RED13_DUEL_BAD.test(text)) fail(layer, 'RED13_DUEL', `${tag} spar slang in duel: ${text}`);
  if (RED14_BAD_FAME.test(text)) fail(layer, 'RED14_FAME', `${tag} bad fameName: ${text}`);
}

for (const prof of PROFILES) {
  const st = buildProfileState(prof);
  const isProdigy = prof.id === 'P15_young_prodigy';
  const targets = [
    ...staticNpcs.map((npc) => ({ npc, btyTrack: null, archId: undefined })),
    ...bountyDummyNpcs.map(({ arch, npc }) => ({ npc, btyTrack: arch.track, archId: arch.id })),
  ];
  for (const { npc, btyTrack, archId } of targets) {
    const cur = btyTrack
      ? { ...st, activeBounty: { id: 'b1', track: btyTrack, issuerNpcId: 'npc_anping_chen_butou', targetNodeId: 'anping_market', targetNodeName: '青石集市', targetName: npc.name, targetTitle: npc.title ?? '', enemyId: npc.id, scaledExp: 1000, scaledHp: 500, scaledAtk: 30, scaledPdef: 15, scaledStr: 20, scaledAgi: 20, scaledInt: 20, scaledBon: 20, scaledEffLv: 30, rewardGold: 100, rewardExp: 100, rewardPot: 50, moralsDelta: 2, status: 'active', archId } }
      : st;
    const sCtx = resolveNpcSocialContext(cur, npc, reg);
    const rel = resolveNpcRelTag(cur, npc, sCtx, reg);
    const mk = btyTrack ? `bty_${archId}` : npc.id;
    const meta = banter.meta[mk];
    const isLeopard = npc.id === 'npc_p2_lingxue_leopard';
    const isHighOrCautious =
      meta?.seniority === 'S4' || npc.is_boss || (npc.sect_id === 'sect_huajian' && meta?.tp === 'cautious') || meta?.tp === 'cautious';
    if (isHighOrCautious && sCtx.percept.startsWith('underestimate_')) {
      fail('L3A', 'RED02D_HIGH_UNDER', `${prof.id} vs ${mk} produced ${sCtx.percept}`);
    }
    if (sCtx.percept === 'underestimate_youth' && sCtx.apparentAge > 28) fail('L3A', 'RED02A', `${prof.id} vs ${mk} youth on ${sCtx.apparentAge}`);
    if (sCtx.percept === 'underestimate_elder' && sCtx.apparentAge < 50) fail('L3A', 'RED02A', `${prof.id} vs ${mk} elder on ${sCtx.apparentAge}`);
    if (sCtx.percept === 'underestimate_plain' && (sCtx.apparentAge <= 28 || sCtx.apparentAge >= 50)) fail('L3A', 'RED02A', `${prof.id} vs ${mk} plain on ${sCtx.apparentAge}`);
    if (isProdigy && sCtx.percept === 'see_through_ageless') {
      fail('L3A', 'RED04_PRODIGY_PERCEPT', `P15_young_prodigy hit see_through_ageless on ${mk}`);
    }
    const gapTier = sCtx.npcRealm - sCtx.playerTrueRealm <= -10 ? 'crush' : sCtx.npcRealm - sCtx.playerTrueRealm <= -4 ? 'strong_p' : 'peer';
    for (const stage of SWEEP_STAGES) {
      l3aCount += 1;
      const mode = stage === 'os' || stage === 'esw' ? 'spar' : 'duel';
      const shocked = stage === 'ms_shock' ? 1 : 0;
      const q = resolveCombatBanter(cur, npc, stage, reg, { mode, shocked, readOnly: true });
      if (!q) {
        fail('L3A', 'G01_MISSING_QUOTE', `${prof.id} vs ${mk} stage=${stage} returned undefined`);
        continue;
      }
      if (isLeopard && !q.narration) fail('L3A', 'RED01_NAR', `Leopard stage=${stage} missing narration=true`);
      auditRenderedText(
        'L3A', `${prof.id}/${mk}/${stage}`, q.text, q.pose ? 20 : 24, 2, prof.gender, sCtx.ageTier,
        sCtx.apparentAge, npc.id, rel, stage, mode, shocked, meta?.seniority ?? 'S2', gapTier, isLeopard, isProdigy, sCtx.percept,
      );
    }
  }
  for (const npc of staticNpcs) {
    l3aCount += 2;
    const sCtx = resolveNpcSocialContext(st, npc, reg);
    const rel = resolveNpcRelTag(st, npc, sCtx, reg);
    const isLeopard = npc.id === 'npc_p2_lingxue_leopard';
    const talk = resolveDialogueSocialLead(st, npc, reg, true);
    if (talk) {
      auditRenderedText('L3A', `${prof.id}/${npc.id}/talk`, talk.text, 34, 2, prof.gender, sCtx.ageTier, sCtx.apparentAge, npc.id, rel, 'out', 'out', 0, social.nodes[npc.id]?.seniority ?? 'S2', 'peer', isLeopard, isProdigy, sCtx.percept);
    }
    const look = resolveLookAttitudeSuffix(st, npc, reg);
    if (isLeopard && look) fail('L3A', 'RED01_LOOK', `Leopard got lookAttitude: ${look}`);
    if (look) {
      auditRenderedText('L3A', `${prof.id}/${npc.id}/look`, look, 14, 8, prof.gender, sCtx.ageTier, sCtx.apparentAge, npc.id, rel, 'out', 'out', 0, social.nodes[npc.id]?.seniority ?? 'S2', 'peer', isLeopard, isProdigy, sCtx.percept);
    }
  }
  for (const nodeId of [...Object.keys(social.hubs), ...CORE_NON_HUB_ROOMS]) {
    l3aCount += 1;
    const ambSt = { ...st, virtualTimeSec: 3000 };
    const amb = resolveRoomAmbientQuote(ambSt, nodeId, reg, true);
    if (amb) {
      const nd = reg.getNode(nodeId);
      const spNpc = nd?.npcs.map((id) => reg.getNpc(id)).find((n) => n && n.name === amb.sp);
      const spCtx = spNpc ? resolveNpcSocialContext(ambSt, spNpc, reg) : null;
      const spRel = spNpc && spCtx ? resolveNpcRelTag(ambSt, spNpc, spCtx, reg) : 'R9_GUEST';
      const spSen = spNpc ? (social.nodes[spNpc.id]?.seniority ?? 'S2') : 'S2';
      const spGap = spCtx ? (spCtx.npcRealm - spCtx.playerTrueRealm <= -10 ? 'crush' : spCtx.npcRealm - spCtx.playerTrueRealm <= -4 ? 'strong_p' : 'peer') : 'peer';
      const pAgeT = spCtx ? spCtx.ageTier : prof.age <= 28 ? 'youth' : prof.age <= 49 ? 'adult' : 'elder';
      const pAppAge = spCtx ? spCtx.apparentAge : prof.age;
      auditRenderedText('L3A', `${prof.id}/${nodeId}/amb`, amb.text, 22, 4, prof.gender, pAgeT, pAppAge, spNpc?.id ?? '', spRel, 'out', 'out', 0, spSen, spGap, false, isProdigy, spCtx?.percept ?? '');
    }
  }
}

// ============================================================================
// Layer 3B: 19-Stage Exhaustive Static Pool + Tone x 3 Gender x 4 Age Audit
// ============================================================================
let l3bTemplates = 0;
const GENDERS = ['m', 'f', 'u'];
const AGES = ['youth', 'adult', 'elder', 'ageless'];
const TONES = Object.keys(banter.addr_table);

function checkRawTemplate(tag, tpl, opts = {}) {
  const { isPose = false, stage = undefined, maxHanzi = 24, minHanzi = 2, toneList = ['formal'], selfWord = '老夫', genderFilter = null } = opts;
  l3bTemplates += 1;
  if (/\d/.test(tpl)) fail('L3B', 'DIGIT', `${tag}: ${tpl}`);
  if (EMOJI_RE.test(tpl)) fail('L3B', 'EMOJI', `${tag}: ${tpl}`);
  const slotStripped = tpl.replace(/\{(addr|self|skill|enemy|refNpc|fameName)\}/g, '');
  if (CLEANROOM_RE.test(slotStripped)) fail('L3B', 'CLEANROOM', `${tag}: ${tpl}`);
  if (/[「」]/.test(tpl)) fail('L3B', 'NESTED_QUOTE', `${tag}: ${tpl}`);
  if (BAD_ADDR_PREFIX.test(tpl)) fail('L3B', 'BAD_ADDR_PREFIX', `${tag}: ${tpl}`);
  if (BAD_FAME_PREFIX.test(tpl)) fail('L3B', 'BAD_FAME_PREFIX', `${tag}: ${tpl}`);
  if (tpl.includes('{skill}') && (!tpl.includes('『{skill}』') || stage !== 'ma')) {
    fail('L3B', 'BAD_SKILL_SLOT', `${tag}: ${tpl}`);
  }
  if (tpl.includes('{addr}')) {
    const stem = tpl.replace(/\{addr\}/g, '');
    if (DOUBLE_ADDR_WORDS.test(stem)) fail('L3B', 'DOUBLE_ADDR', `${tag} mixes {addr} with literal address: ${tpl}`);
  }
  if (tpl.includes('{self}')) {
    const stem = tpl.replace(/\{self\}/g, '');
    if (DOUBLE_SELF_WORDS.test(stem)) fail('L3B', 'DOUBLE_SELF', `${tag} mixes {self} with literal self: ${tpl}`);
  }
  if (isPose) {
    const len = Array.from(tpl).length;
    if (len < 3 || len > 5) fail('L3B', 'POSE_LEN', `${tag} len=${len}: ${tpl}`);
    if (POSE_WEAPON_RE.test(tpl)) fail('L3B', 'POSE_WEAPON', `${tag}: ${tpl}`);
    return;
  }
  const tonesToCheck = tpl.includes('{addr}') ? toneList : ['formal'];
  const gendersToCheck = tpl.includes('{addr}') ? (genderFilter ? [genderFilter] : GENDERS) : ['u'];
  const agesToCheck = tpl.includes('{addr}') ? AGES : ['adult'];
  for (const t of tonesToCheck) {
    for (const g of gendersToCheck) {
      for (const a of agesToCheck) {
        const addr = t === 'none' ? '' : (banter.addr_table[t]?.[g]?.[a] ?? '阁下');
        const expanded = tpl
          .replace(/\{addr\}/g, addr)
          .replace(/\{self\}/g, selfWord)
          .replace(/\{skill\}/g, '两仪剑法')
          .replace(/\{refNpc\}/g, '玄微掌门')
          .replace(/\{fameName\}/g, '神秘高人')
          .replace(/\{enemy\}/g, '黑风寨主');
        if (expanded.includes('{') || expanded.includes('}')) {
          fail('L3B', 'UNRESOLVED_SLOT', `${tag}: ${expanded}`);
        }
        const hz = countHanzi(expanded);
        if (hz > maxHanzi) {
          fail('L3B', 'EXPANDED_MAX_LEN', `${tag} [${t}/${g}/${a}] ${hz}>${maxHanzi}: ${expanded}`);
          return;
        }
        if (hz < minHanzi) {
          fail('L3B', 'EXPANDED_MIN_LEN', `${tag} [${t}/${g}/${a}] ${hz}<${minHanzi}: ${expanded}`);
          return;
        }
        if (g === 'u' && !tag.includes('v_beast') && !genderFilter && RED06_GENDERED.test(expanded)) {
          fail('L3B', 'RED06_STATIC_U', `${tag} [${t}/u/${a}] gendered: ${expanded}`);
          return;
        }
      }
    }
  }
}

for (const [vid, voice] of Object.entries(banter.voices)) {
  const voiceTones = voice.tone === 'none' ? ['none'] : [voice.tone];
  for (const [mood, poses] of Object.entries(voice.poses ?? {})) {
    const firstChars = new Set();
    for (const p of poses) {
      checkRawTemplate(`voice.${vid}.poses.${mood}`, p, { isPose: true });
      firstChars.add(Array.from(p)[0] ?? '');
    }
    if (poses.length >= 2 && firstChars.size < 2) {
      fail('L3B', 'POSE_FIRST_CHAR_DUP', `voice.${vid}.poses.${mood} shares identical opening char across all poses`);
    }
  }
  for (const stg of ALL_19_STAGES) {
    const pool = voice.slots[stg];
    if (!pool) {
      fail('L3B', 'MISSING_VOICE_STAGE', `voice.${vid}.slots missing stage ${stg}`);
      continue;
    }
    const lines = Array.isArray(pool) ? pool : pool.l;
    const hasPose = !Array.isArray(pool) && Boolean(pool.m && voice.poses?.[pool.m]?.length) && !voice.narration;
    for (const l of lines) {
      checkRawTemplate(`voice.${vid}.${stg}`, l, {
        stage: stg,
        maxHanzi: hasPose ? 20 : 24,
        toneList: voiceTones,
        selfWord: voice.self ?? '我',
      });
    }
  }
}
for (const [oid, slots] of Object.entries(banter.overrides)) {
  const meta = banter.meta[oid];
  const voice = meta ? banter.voices[meta.voice] : undefined;
  const toneList = meta?.tone ? [meta.tone] : voice ? [voice.tone] : ['formal'];
  for (const [stg, pool] of Object.entries(slots)) {
    const lines = Array.isArray(pool) ? pool : pool.l;
    const hasPose = !Array.isArray(pool) && Boolean(pool.m && voice?.poses?.[pool.m]?.length) && !(meta?.narration || voice?.narration);
    for (const l of lines) {
      checkRawTemplate(`override.${oid}.${stg}`, l, {
        stage: stg,
        maxHanzi: hasPose ? 20 : 24,
        toneList,
        selfWord: meta?.self ?? voice?.self ?? '我',
      });
    }
  }
}
for (const rule of banter.rules) {
  const ruleTones = rule.tone ? [rule.tone] : TONES.filter((t) => t !== 'none');
  const ruleGender = typeof rule.when.gender === 'string' ? rule.when.gender : null;
  for (const l of rule.lines) {
    checkRawTemplate(`rule.${rule.id}`, l, {
      stage: rule.stages[0],
      maxHanzi: rule.m ? 20 : 24,
      toneList: ruleTones,
      selfWord: rule.self ?? '老夫',
      genderFilter: ruleGender,
    });
    if (rule.when.mode === 'spar' && RED13_SPAR_BAD.test(l)) fail('L3B', 'RED13_RULE_SPAR', `${rule.id}: ${l}`);
    if (rule.when.mode === 'duel' && RED13_DUEL_BAD.test(l)) fail('L3B', 'RED13_RULE_DUEL', `${rule.id}: ${l}`);
  }
}
for (const sl of social.social_lines) {
  const isAmb = sl.channel === 'room_ambient';
  const isLook = sl.channel === 'look_suffix';
  const slTones = sl.tone ? [sl.tone] : ['formal', 'senior', 'peer', 'taoist', 'monk'];
  for (const l of sl.lines) {
    checkRawTemplate(`social.${sl.id}`, l, {
      maxHanzi: isAmb ? 22 : isLook ? 14 : 34,
      minHanzi: isLook ? 8 : 2,
      toneList: slTones,
      selfWord: sl.self ?? '在下',
    });
  }
}
for (const me of social.minor_echoes ?? []) {
  for (const l of me.lines) {
    checkRawTemplate(`minor_echo.${me.id}`, l, {
      maxHanzi: me.channel === 'room_ambient' ? 22 : 34,
      minHanzi: 4,
      toneList: ['formal', 'senior', 'peer'],
      selfWord: '老夫',
    });
  }
}
for (const swLine of banter.settlements.sw) {
  if (!swLine.includes('切磋点到为止') || !swLine.includes('如常复原') || swLine.includes('切磋无掉落')) {
    fail('L3B', 'SETTLE_SW_ANCHOR', `settlements.sw violated Scheme A: ${swLine}`);
  }
}
if (!banter.settlements.dr.every((l) => l.includes('你击溃了【{enemy}】，对方气尽溃逃'))) {
  fail('L3B', 'SETTLE_DR_ANCHOR', 'settlements.dr violated Scheme A');
}
if (!banter.settlements.dw.every((l) => l.includes('你击败了【{enemy}】，对方抱拳退走'))) {
  fail('L3B', 'SETTLE_DW_ANCHOR', 'settlements.dw violated Scheme A');
}
if (!seedMode && l3bTemplates < 1050) {
  fail('L3B', 'WAVE2_QUOTA', `Full mode requires >= 1050 lines, found ${l3bTemplates}`);
}

// ============================================================================
// Layer 4: >= 400 Real Engine Cross-Combat & State Simulations
// ============================================================================
let l4Bouts = 0;

// 4.1 4-Act Bandit Memory & Rematch No-Amnesia
{
  const baseHero = buildProfileState(PROFILES[9]);
  const bandit = reg.getNpc('npc_anping_heifeng_bandit');
  baseHero.currentNodeId = 'anping_north_road';

  let s = cloneState(baseHero);
  const start1 = step(s, { type: 'START_COMBAT', npcId: bandit.id, mode: 'spar' }, reg);
  s = start1.nextState;
  const open1Percept = ((s.activeCombat?.bM ?? 0) >>> 14) & 15;
  if (open1Percept !== 8) fail('L4', 'ACT1_UNDER', `Expected underestimate_youth (8) on heifeng_bandit, got ${open1Percept}`);
  while (s.activeCombat) {
    s = step(s, { type: 'COMBAT_ATTACK' }, reg).nextState;
  }
  l4Bouts += 1;
  const mem1 = decodeNpcMem(s.npcOverrides[bandit.id], 5);
  if (mem1.seenRealm === 63) fail('L4', 'KO_MEM_MISSING', '1-round KO failed to write NpcRuntimeOverride.m');

  const start2 = step(s, { type: 'START_COMBAT', npcId: bandit.id, mode: 'spar' }, reg);
  const open2Percept = ((start2.nextState.activeCombat?.bM ?? 0) >>> 14) & 15;
  if (open2Percept !== 2) fail('L4', 'RED02C_REMATCH', `Expected recognize_victor (2) on rematch, got ${open2Percept}`);
  const open2Text = start2.textBlocks[0]?.quote?.text ?? '';
  if (RED02C_AMNESIA.test(open2Text)) fail('L4', 'RED02C_TEXT', `Amnesia text on rematch: ${open2Text}`);
  l4Bouts += 1;
}

// 4.2 Leaps + Own-Sect Guard + Red-11 Single-Trigger Sync + Legacy v1.1.6 Awakening
{
  const zhou = reg.getNpc('npc_wu_instructor');
  const yan = reg.getNpc('npc_p2_bagua_yan_zidian');
  const s = buildProfileState(PROFILES[9]);
  if (resolveNpcSocialContext(s, zhou, reg).leap !== 'none') fail('L4', 'RED11_FIRST_LEAP', 'First meeting triggered leap');
  s.npcOverrides[zhou.id] = { defeatedCount: 1, m: 5 | (1 << 6) | (1 << 9) };
  const ctxZhou = resolveNpcSocialContext(s, zhou, reg);
  if (ctxZhou.leap !== 'LEAP_REALM_TOP' && ctxZhou.delayedLeap !== 'LEAP_REALM_TOP') {
    fail('L4', 'LEAP_TOP_FAIL', `Expected LEAP_REALM_TOP, got leap=${ctxZhou.leap} delayed=${ctxZhou.delayedLeap}`);
  }
  s.npcOverrides[yan.id] = { defeatedCount: 1, m: 48 | (3 << 6) | (1 << 9) | (1 << 17) | (1 << 15) };
  const ownSectCtx = resolveNpcSocialContext(s, yan, reg, { moveSkillId: 'skill_bagua_lieshi_palm', moveUnlockLevel: 60 });
  if (ownSectCtx.leap === 'LEAP_CROSS_SECT') fail('L4', 'LEAP_OWN_SECT', 'Own-sect move falsely triggered LEAP_CROSS_SECT');
  const crossSectCtx = resolveNpcSocialContext(s, yan, reg, { moveSkillId: 'skill_xuanzhen_liangyi_sword', moveUnlockLevel: 60 });
  if (crossSectCtx.leap !== 'LEAP_CROSS_SECT') fail('L4', 'LEAP_CROSS_SECT_FAIL', `Expected LEAP_CROSS_SECT, got ${crossSectCtx.leap}`);

  s.currentNodeId = 'anping_wuguan';
  let cur = step(s, { type: 'START_COMBAT', npcId: zhou.id, mode: 'spar' }, reg).nextState;
  if (!cur.activeCombat) fail('L4', 'RED11_START_FAIL', 'Failed to start rematch combat with zhou at anping_wuguan');
  while (cur.activeCombat) cur = step(cur, { type: 'COMBAT_ATTACK' }, reg).nextState;
  l4Bouts += 1;
  const afterCtx = resolveNpcSocialContext(cur, zhou, reg);
  if (afterCtx.leap !== 'none' || afterCtx.delayedLeap !== 'none') {
    fail('L4', 'RED11_REPEAT_LEAP', `Unchanged rematch repeated leap: ${afterCtx.leap}/${afterCtx.delayedLeap}`);
  }

  // Legacy v1.1.6 save (m === undefined, defeatedCount >= 1) lazy awakening
  const legAwake = buildProfileState(PROFILES[9]);
  const band = reg.getNpc('npc_anping_heifeng_bandit');
  legAwake.npcOverrides[band.id] = { defeatedCount: 2 };
  const wakeCtx = resolveNpcSocialContext(legAwake, band, reg);
  if (wakeCtx.percept !== 'recognize_victor' || wakeCtx.mem.seenRealm === 63) {
    fail('L4', 'LEGACY_WAKE', `Legacy v1.1.6 save failed to wake recognize_victor: ${wakeCtx.percept}/${wakeCtx.mem.seenRealm}`);
  }
  if (wakeCtx.leap !== 'LEAP_REALM_TOP' && wakeCtx.delayedLeap !== 'LEAP_REALM_TOP') {
    fail('L4', 'LEGACY_WAKE_LEAP', `Legacy v1.1.6 save failed to trigger LEAP_REALM_TOP on top realm`);
  }
}

// 4.3 Escort Bandit 1..4 Transient Exemption (LAW-120-02, isolated dialogue-triggered NPCs)
{
  const hero = buildProfileState(PROFILES[9]);
  hero.player.maxfp = hero.player.fp = 8000;
  hero.player.fpPlus = 150;
  hero.player.baseStr = hero.player.baseAgi = hero.player.baseBon = 30;
  if (hero.player.customWeapon) hero.player.customWeapon.weaponType = 'sword';
  let escortChecked = 0;
  for (let i = 1; i <= 4; i += 1) {
    const eid = `npc_p3_escort_bandit_${i}`;
    const enpc = reg.getNpc(eid);
    if (!enpc) {
      fail('L4', 'ESCORT_MISSING', `Missing isolated escort NPC ${eid}`);
      continue;
    }
    let cur = cloneState(hero);
    cur.player.fullHp = cur.player.maxhp = cur.player.hp = 6000;
    const startRes = startCombatInPlace(cur, eid, 'duel', reg);
    if (!startRes.accepted || !cur.activeCombat) {
      fail('L4', 'ESCORT_START_FAIL', `Failed to start duel with ${eid}: ${startRes.rejectReason}`);
      continue;
    }
    let guard = 0;
    while (cur.activeCombat && guard < 120) {
      guard += 1;
      const cmd =
        cur.activeCombat.phase === 'post_combat_choice'
          ? { type: 'COMBAT_POST_CHOICE', decision: 'spare' }
          : { type: 'COMBAT_AUTO_TURN' };
      const r = step(cur, cmd, reg);
      cur = r.accepted ? r.nextState : step(cur, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    if (cur.activeCombat) fail('L4', 'ESCORT_STUCK', `${eid} duel did not finish in 120 turns`);
    escortChecked += 1;
    l4Bouts += 1;
    if ((cur.npcOverrides[eid]?.defeatedCount ?? 0) < 1) {
      fail('L4', 'ESCORT_NOT_WON', `${eid} duel did not end in player victory`);
    }
    if (cur.npcOverrides[eid]?.m !== undefined) {
      fail('L4', 'ESCORT_MEM_LEAK', `${eid} wrote persistent m=${cur.npcOverrides[eid]?.m}`);
    }
    const nextCtx = resolveNpcSocialContext(cur, enpc, reg);
    if (nextCtx.percept === 'recognize_victor') {
      fail('L4', 'ESCORT_LOCKED', `${eid} falsely locked to recognize_victor after transient duel`);
    }
    if (i === 4 && (computeDeedMask(cur) & (1 << 19)) === 0) {
      fail('L4', 'ESCORT4_DEED_BIT19', `${eid} victory failed to set deed bit 19`);
    }
  }
  if (escortChecked !== 4) fail('L4', 'ESCORT_COUNT', `Expected 4 escort bouts checked, got ${escortChecked}`);
}

// 4.4 1-Hop relEvent {refNpc} E2E + Red-12 Zero-Spoiler + All 13 Settlements
{
  const relSt = buildProfileState(PROFILES[9]);
  relSt.npcOverrides['npc_p2_lingxue_bai_chenshuang'] = { defeatedCount: 1 };
  const lingshuang = reg.getNpc('npc_p2_lingxue_lingshuang');
  const lsCtx = resolveNpcSocialContext(relSt, lingshuang, reg);
  if (lsCtx.relEvent?.kind !== 'master_beaten' || !lsCtx.relEvent.refNpcLabel) {
    fail('L4', 'RELEVENT_1HOP', `Expected master_beaten on lingshuang, got ${JSON.stringify(lsCtx.relEvent)}`);
  }
  const lsLead = resolveDialogueSocialLead(relSt, lingshuang, reg, true);
  if (!lsLead || !lsLead.text.includes(lsCtx.relEvent.refNpcLabel)) {
    fail('L4', 'RELEVENT_RENDER', `1-hop talk_open did not render refNpc "${lsCtx.relEvent?.refNpcLabel}": ${lsLead?.text}`);
  }

  // Red-12: 0-deed fresh save zero spoiler
  const fresh = createNewGame({ name: '林清风', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 12055 }, reg);
  for (const rId of CORE_NON_HUB_ROOMS) {
    if (resolveRoomAmbientQuote(fresh, rId, reg, true)) {
      fail('L4', 'RED12_NONHUB_SPOILER', `0-deed player got non-hub ambient in ${rId}`);
    }
  }
  for (const npc of staticNpcs) {
    const t = resolveDialogueSocialLead(fresh, npc, reg, true);
    if (t) fail('L4', 'RED12_TALK_SPOILER', `0-deed player got talk_open spoiler from ${npc.id}: ${t.text}`);
  }

  // All 13 settlement keys render cleanly without unresolved slots
  const zhou = reg.getNpc('npc_wu_instructor');
  for (const sk of ALL_13_SETTLEMENTS) {
    const txt = resolveSettlementText(relSt, zhou, sk, reg, true);
    if (!txt || txt.includes('{') || txt.includes('}')) {
      fail('L4', 'SETTLE_KEY_FAIL', `Settlement key ${sk} failed: ${txt}`);
    }
  }
}

// 4.5 400 Real Engine Bouts: 0 PRNG Drift vs Stripped Bundle
{
  const strippedBundle = { ...bundle };
  delete strippedBundle.jianghu_social;
  delete strippedBundle.combat_banter;
  const strippedReg = createContentRegistry(strippedBundle);

  const sparPool = staticNpcs.filter((n) => n.can_spar !== false && n.id !== 'npc_p2_lingxue_leopard').slice(0, 20);
  for (let i = 0; i < 400; i += 1) {
    const npc = sparPool[i % sparPool.length];
    const node = reg.nodes.find((nd) => nd.npcs.includes(npc.id));
    if (!node) continue;
    let sFull = createNewGame({ name: '林清风', gender: i % 3, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 20000 + i }, reg);
    let sBare = createNewGame({ name: '林清风', gender: i % 3, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 20000 + i }, strippedReg);
    sFull.currentNodeId = node.id;
    sBare.currentNodeId = node.id;
    sFull.player.skills['basic_unarmed'] = { level: 60, progress: 0 };
    sBare.player.skills['basic_unarmed'] = { level: 60, progress: 0 };

    sFull = step(sFull, { type: 'START_COMBAT', npcId: npc.id, mode: 'spar' }, reg).nextState;
    sBare = step(sBare, { type: 'START_COMBAT', npcId: npc.id, mode: 'spar' }, strippedReg).nextState;
    for (let turn = 0; turn < 3 && sFull.activeCombat && sBare.activeCombat; turn += 1) {
      sFull = step(sFull, { type: 'COMBAT_ATTACK' }, reg).nextState;
      sBare = step(sBare, { type: 'COMBAT_ATTACK' }, strippedReg).nextState;
    }
    if (sFull.activeCombat) sFull = step(sFull, { type: 'COMBAT_FLEE' }, reg).nextState;
    if (sBare.activeCombat) sBare = step(sBare, { type: 'COMBAT_FLEE' }, strippedReg).nextState;
    l4Bouts += 1;
    if (sFull.rngState.join(',') !== sBare.rngState.join(',')) {
      fail('L4', 'PRNG_DRIFT', `Bout #${i} (${npc.id}) rngState drifted: ${sFull.rngState} vs ${sBare.rngState}`);
      break;
    }
  }

  // 4.6 Red-15: choices 100% identity across all 4 replaceOpeningLine dialogues
  const replaceTargets = [
    ['anping_west', 'npc_anping_mingxin'],
    ['anping_inn', 'npc_anping_mysterious_guest'],
    ['anping_home', 'npc_anping_wang_apo'],
    ['anping_south_pond', 'npc_anping_old_angler'],
  ];
  for (const [nodeId, npcId] of replaceTargets) {
    const sFull = buildProfileState(PROFILES[9]);
    const sBare = buildProfileState(PROFILES[9]);
    sFull.currentNodeId = nodeId;
    sBare.currentNodeId = nodeId;
    const tFull = step(sFull, { type: 'TALK_NPC', npcId }, reg);
    const tBare = step(sBare, { type: 'TALK_NPC', npcId }, strippedReg);
    if (!tFull.textBlocks[0]?.quote?.replaceOpeningLine) {
      fail('L4', 'REPLACE_OPEN_MISSING', `${npcId} did not emit replaceOpeningLine`);
    }
    const fFull = selectDialogueTextFrame(tFull.nextState, reg);
    const fBare = selectDialogueTextFrame(tBare.nextState, strippedReg);
    if (JSON.stringify(fFull?.choices) !== JSON.stringify(fBare?.choices)) {
      fail('L4', 'RED15_CHOICES_DIFF', `${npcId} dialogue choices diverged under replaceOpeningLine`);
    }
  }
}

// 4.7 Legacy Prune, Fame Fallbacks, CQRS Read-Only, WXM1 Cap, Daily Silence >= 80%
{
  const leg = buildProfileState(PROFILES[9]);
  leg.npcOverrides['bounty_target_old_1'] = { defeatedCount: 1 };
  leg.npcOverrides['npc_nonexistent_legacy'] = { defeatedCount: 2 };
  const rec = reconcileStateWithRegistry(leg, reg);
  if ('bounty_target_old_1' in rec.npcOverrides || 'npc_nonexistent_legacy' in rec.npcOverrides) {
    fail('L4', 'LEGACY_PRUNE', 'reconcileStateWithRegistry failed to prune bounty_target_* / unknown npcOverrides');
  }
  if (resolveSafeFameName(buildProfileState(PROFILES[5]), reg, -1, 10) !== '神秘高人') {
    fail('L4', 'RED14_ASCII_NAME', 'Test_001 did not fall back to 神秘高人');
  }
  if (resolveSafeFameName(buildProfileState(PROFILES[9]), reg, 0, 49) !== '林清风') {
    fail('L4', 'RED14_VALID_NAME', '林清风 was not preserved');
  }
  if (resolveSafeFameName(buildProfileState(PROFILES[5]), reg, 10, 40) !== '百炼刀主') {
    fail('L4', 'RED14_WPN_TYPE', 'blade custom weapon did not map to 百炼刀主');
  }
  const cq = cloneState(rec);
  cq.currentNodeId = 'anping_inn';
  const beforeJson = JSON.stringify(cq);
  selectSceneTextView(cq, reg);
  selectNpcTextSheet(cq, 'npc_anping_mysterious_guest', reg);
  if (JSON.stringify(cq) !== beforeJson) fail('L4', 'RED15_CQRS_MUT', 'Read-only selectors mutated GameState!');

  const talkRes = step(cq, { type: 'TALK_NPC', npcId: 'npc_anping_mysterious_guest' }, reg);
  const dlgBefore = JSON.stringify(talkRes.nextState);
  const frame = selectDialogueTextFrame(talkRes.nextState, reg);
  if (JSON.stringify(talkRes.nextState) !== dlgBefore) fail('L4', 'RED15_DLG_MUT', 'selectDialogueTextFrame mutated GameState!');
  if (!frame || !talkRes.textBlocks[0]?.quote?.replaceOpeningLine) {
    fail('L4', 'ALIAS_REPLACE_OPENING', 'Guixu clear mysterious_guest missing replaceOpeningLine');
  }
  const wxm = encodeSaveCode(talkRes.nextState, { contentHash: reg.contentHash, savedAtIso: '2027-01-02T00:00:00Z', rumorTextById: reg.rumorTextById });
  if (wxm.length > MAX_WXM1_LENGTH) fail('L4', 'WXM1_CAP', `WXM1 length ${wxm.length} > ${MAX_WXM1_LENGTH}`);

  const ambState = createNewGame({ name: '林清风', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 12099 }, reg);
  let spoke = 0;
  for (let i = 0; i < 100; i += 1) {
    ambState.virtualTimeSec += 300;
    const q = resolveRoomAmbientQuote(ambState, 'anping_inn', reg);
    if (q) spoke += 1;
  }
  if (spoke > 20) fail('L4', 'RED15_SILENCE', `Daily ambient spoke ${spoke}/100 (>20%, silence < 80%)`);
}

// ============================================================================
// Layer 5: Stratified --sample N blind-review printout (respecting can_spar)
// ============================================================================
if (sampleCount > 0) {
  console.log(`\n=== Layer 5 Literary Blind-Review Samples (${sampleCount}, stratified) ===`);
  const hero = buildProfileState(PROFILES[9]);
  const youth = buildProfileState(PROFILES[14]);
  const novice = buildProfileState(PROFILES[0]);
  const rematchHero = cloneState(hero);
  rematchHero.npcOverrides['npc_anping_heifeng_bandit'] = { defeatedCount: 1, m: 49 | (1 << 6) | (1 << 9) };
  const leapHero = cloneState(hero);
  leapHero.npcOverrides['npc_p2_bagua_yan_zidian'] = { defeatedCount: 1, m: 12 | (1 << 6) | (1 << 9) };
  const btyState = { ...hero, activeBounty: { id: 'bs', track: 'righteous', issuerNpcId: 'npc_anping_chen_butou', targetNodeId: 'anping_market', targetNodeName: '青石集市', targetName: '断魂刀客', targetTitle: '凶徒', enemyId: bountyDummyNpcs[0].npc.id, scaledExp: 1000, scaledHp: 500, scaledAtk: 30, scaledPdef: 15, scaledStr: 20, scaledAgi: 20, scaledInt: 20, scaledBon: 20, scaledEffLv: 30, rewardGold: 100, rewardExp: 100, rewardPot: 50, moralsDelta: 2, status: 'active', archId: bountyDummyNpcs[0].arch.id } };

  const buckets = [
    () => ({ tag: '掌门开战', q: resolveCombatBanter(hero, reg.getNpc('npc_p2_yuntai_xuanwei'), 'os', reg, { mode: 'spar', readOnly: true }) }),
    () => ({ tag: '反派轻敌', q: resolveCombatBanter(youth, reg.getNpc('npc_anping_heifeng_bandit'), 'od', reg, { mode: 'duel', readOnly: true }) }),
    () => ({ tag: '反派震惊', q: resolveCombatBanter(youth, reg.getNpc('npc_anping_heifeng_bandit'), 'ms_shock', reg, { mode: 'duel', shocked: 1, readOnly: true }) }),
    () => ({ tag: '反派求饶', q: resolveCombatBanter(youth, reg.getNpc('npc_anping_heifeng_bandit'), 'edp', reg, { mode: 'duel', shocked: 1, readOnly: true }) }),
    () => ({ tag: '反派复战', q: resolveCombatBanter(rematchHero, reg.getNpc('npc_anping_heifeng_bandit'), 'os', reg, { mode: 'spar', readOnly: true }) }),
    () => ({ tag: '跃迁再惊', q: resolveCombatBanter(leapHero, reg.getNpc('npc_p2_bagua_yan_zidian'), 'os', reg, { mode: 'spar', readOnly: true }) }),
    () => ({ tag: '悬赏凶徒', q: resolveCombatBanter(btyState, bountyDummyNpcs[0].npc, 'od', reg, { mode: 'duel', readOnly: true }) }),
    () => ({ tag: '安平良民', q: resolveCombatBanter(novice, reg.getNpc('npc_anping_wang_apo'), 'od', reg, { mode: 'duel', readOnly: true }) }),
    () => ({ tag: '异兽雪豹', q: resolveCombatBanter(hero, reg.getNpc('npc_p2_lingxue_leopard'), 'od', reg, { mode: 'duel', readOnly: true }) }),
    () => ({ tag: '衣锦进房', q: resolveRoomAmbientQuote({ ...hero, virtualTimeSec: 3600 }, 'anping_yamen', reg, true) }),
    () => ({ tag: '对话引子', q: resolveDialogueSocialLead(hero, reg.getNpc('npc_anping_mysterious_guest'), reg, true) }),
    () => ({ tag: '掌门绝招', q: resolveCombatBanter(hero, reg.getNpc('npc_p2_lingxue_bai_chenshuang'), 'ma', reg, { mode: 'spar', skillName: '寒梅剑法', readOnly: true }) }),
  ];

  let printed = 0;
  for (let i = 0; i < buckets.length && printed < sampleCount; i += 1) {
    const res = buckets[i]();
    if (res.q) {
      printed += 1;
      const q = res.q;
      console.log(`#${String(printed).padStart(2, '0')} [${res.tag}] ${q.narration ? q.text : `${q.sp}${q.pose ?? ''}：「${q.text}」`}`);
    }
  }
  for (let i = 0; printed < sampleCount && i < staticNpcs.length * 4; i += 1) {
    const npc = staticNpcs[i % staticNpcs.length];
    const allowSpar = npc.can_spar !== false;
    const stages = allowSpar ? ['os', 'od', 'ms_shock', 'esw', 'edw'] : ['od', 'ms_shock', 'edw'];
    const stg = stages[Math.floor(i / staticNpcs.length) % stages.length];
    const mode = stg === 'os' || stg === 'esw' ? 'spar' : 'duel';
    const q = resolveCombatBanter(PROFILES[i % PROFILES.length] ? buildProfileState(PROFILES[i % PROFILES.length]) : hero, npc, stg, reg, { mode, readOnly: true });
    if (q) {
      printed += 1;
      console.log(`#${String(printed).padStart(2, '0')} [${npc.name}/${stg}] ${q.narration ? q.text : `${q.sp}${q.pose ?? ''}：「${q.text}」`}`);
    }
  }
}

if (violations.length > 0) {
  console.error(`[V120-GATE-FAIL] Found ${violations.length} violation(s):`);
  for (const v of violations.slice(0, 60)) console.error(`  - ${v}`);
  process.exit(1);
}

console.log(
  `[V120-GATE-OK] mode=${seedMode ? 'seed' : 'full'}; L1=63+24+2/12ties/20deeds/10hubs OK; L2=${l2Projections} projections (0 ghost); L3A=${l3aCount} scenarios (0 Red-01..15); L3B=${l3bTemplates} templates/19 stages; L4=${l4Bouts} real bouts (0 PRNG drift, escort+1hop+Red12+Red15+legacy+13settle+CQRS+WXM1+silence OK).`,
);
