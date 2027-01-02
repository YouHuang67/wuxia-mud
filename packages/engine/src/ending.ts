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

  const killedCount = Object.values(state.npcOverrides).filter((o) => o.killed).length;
  const numVar = (k: string): number | undefined => {
    const v = state.vars[k];
    return typeof v === 'number' ? v : undefined;
  };
  const bountiesCompleted = numVar(BOUNTY_COMPLETED_VAR_KEY) ?? 0;
  const rawRighteous = numVar(BOUNTY_RIGHTEOUS_COMPLETED_VAR_KEY);
  const rawEvil = numVar(BOUNTY_EVIL_COMPLETED_VAR_KEY);
  const hasTrack = rawRighteous !== undefined || rawEvil !== undefined;
  const righteousBounties = rawRighteous ?? (!hasTrack && p.morals >= righteousThreshold ? bountiesCompleted : 0);
  const evilBounties = rawEvil ?? (!hasTrack && p.morals < righteousThreshold ? bountiesCompleted : 0);

  let literacyLv = 0;
  for (const [skillId, learned] of Object.entries(p.skills)) {
    const sk = reg.getSkill(skillId);
    if (sk && (sk.tuition_profile === 'literacy' || sk.slot_category === 'knowledge') && learned.level > literacyLv) {
      literacyLv = learned.level;
    }
  }

  const rules: Array<[boolean, string]> = [
    [p.morals < 60 && d.realmIndex >= 35, '绝世魔星'],
    [p.morals >= 200 && d.realmIndex >= 35, '侠之大者'],
    [p.morals >= 160 && killedCount === 0, '仁心隐侠'],
    [evilBounties >= 10 && p.morals < righteousThreshold, '幽影孤客'],
    [righteousBounties >= 10 && p.morals >= righteousThreshold, '铁血名捕'],
    [killedCount >= 15 || p.morals < 100, '修罗煞星'],
    [d.face >= 36, '风华绝代'],
    [state.visitedNodeIds.length >= 35 || d.slots.dodge.effectiveLevel >= 220, '踏云奇侠'],
    [p.customWeapon != null && p.customWeapon.atk >= 110, '百炼剑主'],
    [literacyLv >= 150 || p.sectId === reg.naming.free_practitioner_sect_id, '博古通玄'],
  ];
  const hitIdx = rules.findIndex((r) => r[0]);
  const idx = hitIdx >= 0 ? hitIdx : 10;
  const epitaphTitle = hitIdx >= 0 ? rules[hitIdx]![1] : '初露锋芒';
  return {
    epitaphTitle,
    epitaphDesc: reg.bundle.world_copy?.ed?.[idx] ?? `${epitaphTitle}，威名远播九州江湖。`,
  };
}

const ENDING_TITLES = [
  '正道沧桑·侠名千秋',
  '魔威滔天·独断乾坤',
  '心剑自在·逍遥人间',
  '九州归墟·江湖长歌',
] as const;

export function resolveEndingTitleAndSummary(
  endingId: string,
  overrides?: { title?: string; summary?: string },
  reg?: ContentRegistry,
): { title: string; summary: string } {
  const lower = endingId.toLowerCase();
  const idx = lower.includes('righteous') ? 0 : lower.includes('evil') ? 1 : lower.includes('neutral') ? 2 : 3;
  const defaultTitle = ENDING_TITLES[idx]!;
  return {
    title: overrides?.title ?? defaultTitle,
    summary: overrides?.summary ?? reg?.bundle.world_copy?.es?.[idx] ?? `${defaultTitle}，名传江湖。`,
  };
}

export function selectEndingSummary(
  state: GameState,
  endingId: string,
  reg: ContentRegistry,
  overrides?: { title?: string; summary?: string },
): EndingSummaryVM {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const { epitaphTitle, epitaphDesc } = computeEndingEpitaph(state, reg);
  const { title, summary } = resolveEndingTitleAndSummary(endingId, overrides, reg);
  const rawBounties = state.vars[BOUNTY_COMPLETED_VAR_KEY];
  return {
    endingId,
    title,
    summary,
    epitaphTitle,
    epitaphDesc,
    morals: p.morals,
    moralsLabel: formatMoralsLabel(p.morals),
    realmName: d.realmTitle,
    sectName: p.sectId ? (reg.getSectMeta(p.sectId)?.name ?? p.sectId) : reg.naming.unaffiliated_title,
    teacherName: p.teacherId ? (reg.getNpc(p.teacherId)?.name ?? p.teacherId) : null,
    ageDisplayText: formatAgeDisplayText(p.age, computeEffectiveAgeRealmIndex(d.realmIndex, d.facePassiveBonus)),
    visitedCount: state.visitedNodeIds.length,
    completedEndings: [...(state.completedEndings ?? [])],
    customWeaponName: p.customWeapon ? formatCustomWeaponDisplayName(p.customWeapon) : null,
    bountiesCompleted: typeof rawBounties === 'number' ? rawBounties : 0,
  };
}
