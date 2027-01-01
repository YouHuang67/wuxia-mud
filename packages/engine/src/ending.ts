import type { ContentRegistry } from '@wuxia/content-schema';
import {
  BOUNTY_COMPLETED_VAR_KEY,
  BOUNTY_EVIL_COMPLETED_VAR_KEY,
  BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY,
} from './bounty.js';
import { formatCustomWeaponDisplayName } from './forge.js';
import {
  computeEffectiveAgeRealmIndex,
  formatAgeDisplayText,
  formatMoralsLabel,
} from './formulas.js';
import type { EndingSummaryVM } from './protocol-types.js';
import type { GameState } from './state-types.js';
import { derivePlayerStats } from './stats.js';

export interface EndingEpitaphResult {
  epitaphTitle: string;
  epitaphDesc: string;
}

/**
 * 11-tier pure-wuxia ending epitaph resolver (100% data-driven, zero hardcoded content IDs):
 * 绝世魔星 / 侠之大者 / 仁心隐侠 / 幽影孤客 / 铁血名捕 / 修罗煞星 /
 * 风华绝代 / 踏云奇侠 / 百炼剑主 / 博古通玄 / 初露锋芒
 */
export function computeEndingEpitaph(
  state: GameState,
  reg: ContentRegistry,
): EndingEpitaphResult {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const righteousThreshold = reg.balance.character.righteous_morals_threshold;

  let killedCount = 0;
  for (const ov of Object.values(state.npcOverrides)) {
    if (ov.killed) killedCount += 1;
  }

  const rawBounties = state.vars[BOUNTY_COMPLETED_VAR_KEY];
  const bountiesCompleted = typeof rawBounties === 'number' ? rawBounties : 0;
  const rawRighteous = state.vars[BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY];
  const rawEvil = state.vars[BOUNTY_EVIL_COMPLETED_VAR_KEY];
  const hasTrackCounters = typeof rawRighteous === 'number' || typeof rawEvil === 'number';
  const righteousBounties =
    typeof rawRighteous === 'number'
      ? rawRighteous
      : !hasTrackCounters && p.morals >= righteousThreshold
        ? bountiesCompleted
        : 0;
  const evilBounties =
    typeof rawEvil === 'number'
      ? rawEvil
      : !hasTrackCounters && p.morals < righteousThreshold
        ? bountiesCompleted
        : 0;

  let literacyLv = 0;
  for (const [skillId, learned] of Object.entries(p.skills)) {
    const sk = reg.getSkill(skillId);
    if (sk && (sk.tuition_profile === 'literacy' || sk.slot_category === 'knowledge')) {
      if (learned.level > literacyLv) literacyLv = learned.level;
    }
  }

  const rules: Array<[boolean, string, string]> = [
    [p.morals < 60 && d.realmIndex >= 35, '绝世魔星', '武功盖世却行止无忌，一念生杀令九州群豪闻风变色。'],
    [p.morals >= 200 && d.realmIndex >= 35, '侠之大者', '德高望重、武道绝伦，以一身肝胆护佑苍生，留名青史。'],
    [p.morals >= 160 && killedCount === 0, '仁心隐侠', '纵横九州却未曾枉杀一人，以仁厚化干戈，堪称大侠风范。'],
    [evilBounties >= 10 && p.morals < righteousThreshold, '幽影孤客', '独行暗夜、屡摘暗榜悬赏，来去无踪令正邪两道皆暗自忌惮。'],
    [righteousBounties >= 10 && p.morals >= righteousThreshold, '铁血名捕', '屡破大案、缉拿巨盗无数，威名远播九州官民之间。'],
    [killedCount >= 15 || p.morals < 100, '修罗煞星', '一路血雨腥风、杀伐决断，江湖人谈及你的名号无不心惊。'],
    [d.face >= 36, '风华绝代', '容姿出尘、神采照人，所到之处无论敌友皆赞叹难忘。'],
    [state.visitedNodeIds.length >= 35 || d.slots.dodge.effectiveLevel >= 220, '踏云奇侠', '踏遍九州山川秘境，身法如云似风，江湖处处皆留足迹。'],
    [p.customWeapon != null && p.customWeapon.atk >= 110, '百炼剑主', '千锤百炼铸得绝世神兵，人兵合一，锋芒所指无坚不摧。'],
    [literacyLv >= 150 || p.sectId === reg.naming.free_practitioner_sect_id, '博古通玄', '博采奇书、腹有诗书，以过人学识参透诸般高深武学典籍。'],
  ];
  const hit = rules.find((r) => r[0]);
  return {
    epitaphTitle: hit ? hit[1] : '初露锋芒',
    epitaphDesc: hit ? hit[2] : '历经风雨终成一方豪杰，前路漫漫，江湖仍有无数传奇待你续写。',
  };
}

export function resolveEndingTitleAndSummary(
  endingId: string,
  overrides?: { title?: string; summary?: string },
): { title: string; summary: string } {
  const lower = endingId.toLowerCase();
  const [defaultTitle, defaultSummary] = lower.includes('righteous')
    ? ['正道沧桑·侠名千秋', '你以凛然正气荡平归墟暗流，护得九州安宁，江湖群豪共尊大侠。']
    : lower.includes('evil')
      ? ['魔威滔天·独断乾坤', '你以无匹霸道踏破阻拦，登临绝巅，自此江湖顺逆皆由你一言而决。']
      : lower.includes('neutral')
        ? ['心剑自在·逍遥人间', '你不为正邪虚名所缚，洞明本心之后飘然远去，自在游历山河。']
        : ['九州归墟·江湖长歌', '六碑齐聚、旧怨尘埃落定，你的名号从此传遍大江南北。'];
  return { title: overrides?.title ?? defaultTitle, summary: overrides?.summary ?? defaultSummary };
}

export function selectEndingSummary(
  state: GameState,
  endingId: string,
  reg: ContentRegistry,
  overrides?: { title?: string; summary?: string },
): EndingSummaryVM {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const epitaph = computeEndingEpitaph(state, reg);
  const meta = resolveEndingTitleAndSummary(endingId, overrides);

  const sectName = p.sectId
    ? (reg.getSectMeta(p.sectId)?.name ?? p.sectId)
    : reg.naming.unaffiliated_title;
  const teacherName = p.teacherId ? (reg.getNpc(p.teacherId)?.name ?? p.teacherId) : null;
  const moralsLabel = formatMoralsLabel(p.morals);
  const rawBounties = state.vars[BOUNTY_COMPLETED_VAR_KEY];
  const bountiesCompleted = typeof rawBounties === 'number' ? rawBounties : 0;

  return {
    endingId,
    title: meta.title,
    summary: meta.summary,
    epitaphTitle: epitaph.epitaphTitle,
    epitaphDesc: epitaph.epitaphDesc,
    morals: p.morals,
    moralsLabel,
    realmName: d.realmTitle,
    sectName,
    teacherName,
    ageDisplayText: formatAgeDisplayText(
      p.age,
      computeEffectiveAgeRealmIndex(d.realmIndex, d.facePassiveBonus),
    ),
    visitedCount: state.visitedNodeIds.length,
    completedEndings: [...(state.completedEndings ?? [])],
    customWeaponName: p.customWeapon ? formatCustomWeaponDisplayName(p.customWeapon) : null,
    bountiesCompleted,
  };
}
