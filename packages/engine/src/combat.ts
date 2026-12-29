import type {
  ContentRegistry,
  DamageCategory,
  NpcDef,
  SkillActiveMoveDef,
  SkillDef,
} from '@wuxia/content-schema';
import { advanceVirtualTime } from './clock.js';
import {
  applyEffectsInPlace,
  checkItemUseEffectiveness,
  giveItemInPlace,
  removeItemInPlace,
} from './effects.js';
import {
  clampInt,
  computeDamageProseTierIndex,
  computeInhaleRecoveryCost,
  computeInjuryTierIndex,
  computeKfPower,
  computeKillMoralsDelta,
  computePhysicalDamage,
} from './formulas.js';
import { nextFloat, nextInt, pickOne } from './prng.js';
import type {
  CombatBeat,
  CombatFrameSnapshot,
  ConfirmSpec,
  GameEvent,
  TextBlock,
  TextSpan,
} from './protocol-types.js';
import type { ActiveCombatState, GameState, SkillSlotKey } from './state-types.js';
import { createTextBlock, isNpcKilled, markNodeVisited, pushRecentLog } from './state-utils.js';
import {
  deriveNpcCombatProfile,
  derivePlayerStats,
  isSkillAllowedInSlot,
  syncPlayerDerivedCaps,
} from './stats.js';

export interface CombatActionOutcome {
  accepted: boolean;
  rejectReason?: string;
  events: GameEvent[];
  textBlocks: TextBlock[];
}

function formatProseTemplate(
  template: string,
  actor: string,
  target: string,
  part: string,
  weapon: string,
  moveName = '',
): string {
  return template
    .replaceAll('{attacker}', actor)
    .replaceAll('{actor}', actor)
    .replaceAll('{target}', target)
    .replaceAll('{part}', part)
    .replaceAll('{weapon}', weapon)
    .replaceAll('{move}', moveName);
}

function getInjuryText(hp: number, fullHp: number, reg: ContentRegistry): string {
  const levels = reg.realms.injury_levels;
  if (levels.length === 0) return '气息尚稳';
  const idx = clampInt(computeInjuryTierIndex(hp, fullHp), 0, levels.length - 1);
  return levels[idx]?.external_desc ?? '气息尚稳';
}

function getDamageProse(
  damage: number,
  category: DamageCategory,
  reg: ContentRegistry,
): { word: string; prose: string } {
  const list = reg.realms.damage_words[category] ?? reg.realms.damage_words.generic ?? [];
  if (list.length === 0) {
    return { word: '一击', prose: '击中要害' };
  }
  const idx = clampInt(computeDamageProseTierIndex(damage), 0, list.length - 1);
  const entry = list[idx] ?? list[list.length - 1];
  return {
    word: entry?.word ?? '一击',
    prose: entry?.prose ?? '击中要害',
  };
}

function buildFrameSnapshot(
  state: GameState,
  enemyName: string,
  reg: ContentRegistry,
): CombatFrameSnapshot {
  const p = state.player;
  const c = state.activeCombat;
  const enemyHp = c?.enemyHp ?? 0;
  const enemyMaxHp = c?.enemyMaxHp ?? 1;
  const enemyFullHp = c?.enemyFullHp ?? 1;
  const labels: string[] = [];
  if ((c?.playerStunRounds ?? 0) > 0) {
    labels.push(`自身定身(${c?.playerStunRounds}合)`);
  }
  if ((c?.enemyStunRounds ?? 0) > 0) {
    labels.push(`${enemyName}定身(${c?.enemyStunRounds}合)`);
  }
  return {
    actorHp: p.hp,
    actorMaxHp: p.maxhp,
    actorFullHp: p.fullHp,
    actorFp: p.fp,
    actorMaxFp: p.maxfp,
    actorMp: p.mp,
    actorMaxMp: p.maxmp,
    targetHp: enemyHp,
    targetMaxHp: enemyMaxHp,
    targetFullHp: enemyFullHp,
    targetInjuryText: getInjuryText(enemyHp, enemyFullHp, reg),
    activeStatusLabels: labels,
  };
}

export function buildKillConfirmSpec(state: GameState, npc: NpcDef): ConfirmSpec {
  const rawDelta = Math.trunc(npc.kill_morals_delta);
  const actualDelta = computeKillMoralsDelta(state.player.morals, rawDelta);
  let warningText: string;

  if (rawDelta < 0) {
    warningText = `斩杀正道人物【${npc.name}】将折损侠义（道德 ${actualDelta}），且其人将永久离场，是否确认痛下杀手？`;
  } else if (rawDelta > 0) {
    if (actualDelta > 0) {
      warningText = `斩杀恶徒【${npc.name}】属除暴安良（道德 +${actualDelta}），但其人将永久离场，是否确认痛下杀手？`;
    } else {
      warningText = `你已身入邪道，斩杀【${npc.name}】不再增进侠义（道德 +0），且其人将永久离场，是否确认痛下杀手？`;
    }
  } else {
    warningText = `【${npc.name}】乃江湖中立之辈，斩杀不影响道德（道德 +0），但将永久离场，是否确认痛下杀手？`;
  }

  return {
    warningText,
    confirmLabel: '确认痛下杀手',
    cancelLabel: '手下留情',
    cooldownMs: 400,
  };
}

export function buildPostCombatChoiceBlock(
  state: GameState,
  npc: NpcDef,
): TextBlock {
  const spans: TextSpan[] = [
    {
      kind: 'plain',
      text: `【${npc.name}】踉跄倒地，已无还手之力。你凝视着对方，决断其生死：`,
    },
    {
      kind: 'entity_link',
      text: '［饶他一命］',
      command: { type: 'COMBAT_POST_CHOICE', decision: 'spare' },
    },
    { kind: 'plain', text: '　' },
    {
      kind: 'warning',
      text: '［痛下杀手］',
      command: { type: 'COMBAT_POST_CHOICE', decision: 'kill' },
      confirmSpec: buildKillConfirmSpec(state, npc),
      meta: { severity: 'danger' },
    },
  ];
  return createTextBlock(state, 'prompt_choices', spans);
}

interface ExchangeParams {
  actorSide: 'player' | 'enemy';
  actorName: string;
  targetName: string;
  attackEffLv: number;
  actorHit: number;
  actorAgi: number;
  actorStr: number;
  actorAtk: number;
  actorExp: number;
  actorFp: number;
  actorFpPlus: number;
  actorHasWeapon: boolean;
  actorWeaponName: string;
  actorAttackSkill: SkillDef | null;
  damageCategory: DamageCategory;
  targetDodgeEffLv: number;
  targetParryEffLv: number;
  targetEva: number;
  targetInt: number;
  targetStr: number;
  targetPdef: number;
  targetExp: number;
  targetFpPlus: number;
  targetStunned: boolean;
  targetDodgeSkill: SkillDef | null;
  targetParrySkill: SkillDef | null;
  activeMove?: SkillActiveMoveDef;
}

function joinBeatSpansWithNewlines(beats: CombatBeat[]): TextSpan[] {
  const out: TextSpan[] = [];
  for (let i = 0; i < beats.length; i += 1) {
    if (i > 0) {
      out.push({ kind: 'plain', text: '\n' });
    }
    const beat = beats[i];
    if (beat) {
      out.push(...beat.spans);
    }
  }
  return out;
}

interface SingleStrikeCoreResult {
  outcome: 'hit' | 'dodge' | 'parry' | 'special';
  bodyPart: string;
  openingProse: string;
  missProse: string;
  damageWord: string;
  formattedDamageProse: string;
  hpDamage: number;
  internalInjury: number;
  fpSpent: number;
}

function resolveSingleStrikeCore(
  state: GameState,
  params: ExchangeParams,
  reg: ContentRegistry,
): SingleStrikeCoreResult {
  const combatCfg = reg.balance.combat;
  const parts = reg.realms.hit_body_parts.length > 0 ? reg.realms.hit_body_parts : ['胸口'];
  const pickedPart = pickOne(state.rngState, parts);
  state.rngState = pickedPart.next;
  const bodyPart = pickedPart.item ?? '胸口';

  const atkMods = params.actorAttackSkill?.combat_modifiers ?? {
    kf_ap: 0,
    kf_dp: 0,
    kf_pp: 0,
    kf_damage: 0,
    kf_force: 0,
  };
  const dodgeMods = params.targetDodgeSkill?.combat_modifiers ?? {
    kf_ap: 0,
    kf_dp: 0,
    kf_pp: 0,
    kf_damage: 0,
    kf_force: 0,
  };
  const parryMods = params.targetParrySkill?.combat_modifiers ?? {
    kf_ap: 0,
    kf_dp: 0,
    kf_pp: 0,
    kf_damage: 0,
    kf_force: 0,
  };

  const hitBonus = params.activeMove?.hit_bonus ?? 0;
  const ap = computeKfPower(
    params.actorHit + params.attackEffLv + atkMods.kf_ap + hitBonus,
    params.actorAgi,
    params.actorExp,
    combatCfg.kf_power_divisor,
  );
  let dp = computeKfPower(
    params.targetEva + params.targetDodgeEffLv + dodgeMods.kf_dp,
    params.targetInt,
    params.targetExp,
    combatCfg.kf_power_divisor,
  );
  let pp = computeKfPower(
    params.targetEva + params.targetParryEffLv + parryMods.kf_pp,
    params.targetStr,
    params.targetExp,
    combatCfg.kf_power_divisor,
  );

  if (params.targetStunned) {
    dp = Math.max(1, Math.floor(dp / Math.max(1, combatCfg.stun_defense_divisor)));
    pp = Math.max(1, Math.floor(pp / Math.max(1, combatCfg.stun_defense_divisor)));
  }

  let openingRaw: string;
  if (params.activeMove) {
    openingRaw = params.activeMove.cast_prose;
  } else if (params.actorAttackSkill?.attack_prose && params.actorAttackSkill.attack_prose.length > 0) {
    const picked = pickOne(state.rngState, params.actorAttackSkill.attack_prose);
    state.rngState = picked.next;
    openingRaw = picked.item ?? `{attacker}身形微动，挥动{weapon}直取{target}的{part}。`;
  } else {
    openingRaw = `{attacker}身形微动，挥动{weapon}直取{target}的{part}。`;
  }
  const openingProse = formatProseTemplate(
    openingRaw,
    params.actorName,
    params.targetName,
    bodyPart,
    params.actorWeaponName,
    params.activeMove?.name ?? '',
  );

  // Single-roll tri-state hit resolution (v0.1.2 U1): 10*AP (direct hit) : 3*DP (dodge) : 2*PP (parry chip)
  const wHit = Math.max(1, 10 * ap);
  const wDodge = Math.max(0, 3 * dp);
  const wParry = Math.max(0, 2 * pp);
  const totalWeight = Math.max(1, wHit + wDodge + wParry);
  const rollOutcome = nextInt(state.rngState, totalWeight);
  state.rngState = rollOutcome.next;

  // Outcome 1: Light-foot dodge (3*DP) -> strictly 0 damage, 0 internal injury, 0 fpSpent
  if (rollOutcome.value < wDodge) {
    const dodgePool =
      params.targetDodgeSkill?.dodge_prose && params.targetDodgeSkill.dodge_prose.length > 0
        ? params.targetDodgeSkill.dodge_prose
        : reg.realms.dodge_prose.length > 0
          ? reg.realms.dodge_prose
          : ['{target}足尖轻点，险险避开了这一招。'];
    const pickedDodge = pickOne(state.rngState, dodgePool);
    state.rngState = pickedDodge.next;
    const dodgeText = formatProseTemplate(
      pickedDodge.item ?? '{target}足尖轻点，险险避开了这一招。',
      params.actorName,
      params.targetName,
      bodyPart,
      params.actorWeaponName,
    );
    return {
      outcome: 'dodge',
      bodyPart,
      openingProse,
      missProse: dodgeText,
      damageWord: '',
      formattedDamageProse: '',
      hpDamage: 0,
      internalInjury: 0,
      fpSpent: 0,
    };
  }

  // Outcome 2: Parry deflection (2*PP) -> strictly 0 internal injury, 25% chip damage, half fpSpent
  if (rollOutcome.value < wDodge + wParry) {
    const parryPool =
      params.targetParrySkill?.parry_prose && params.targetParrySkill.parry_prose.length > 0
        ? params.targetParrySkill.parry_prose
        : reg.realms.parry_prose.length > 0
          ? reg.realms.parry_prose
          : ['{target}沉肩架住来势，将这一击稳稳化开。'];
    const pickedParry = pickOne(state.rngState, parryPool);
    state.rngState = pickedParry.next;
    const parryText = formatProseTemplate(
      pickedParry.item ?? '{target}沉肩架住来势，将这一击稳稳化开。',
      params.actorName,
      params.targetName,
      bodyPart,
      params.actorWeaponName,
    );

    const dmgRes = computePhysicalDamage(
      {
        attackerAtk: params.actorAtk,
        attackerStr: params.actorStr,
        attackerFp: params.actorFp,
        attackerFpPlus: params.actorFpPlus,
        hasWeapon: params.actorHasWeapon,
        kfDamage: atkMods.kf_damage,
        kfForce: atkMods.kf_force,
        targetPdef: params.targetPdef,
        targetFpPlus: params.targetFpPlus,
        weaponFpDivisor: combatCfg.weapon_fp_divisor,
        unarmedInternalInjuryProb: combatCfg.unarmed_internal_injury_prob,
        damageMultiplier: params.activeMove?.damage_multiplier ?? 1,
      },
      state.rngState,
    );
    state.rngState = dmgRes.rng;

    const baseDamage = Math.max(1, dmgRes.hpDamage + (params.activeMove?.flat_damage_bonus ?? 0));
    const chipDamage = Math.max(
      1,
      Math.floor(baseDamage * 0.25) - Math.floor(Math.max(0, params.targetPdef) / 4),
    );
    const parryFpSpent = Math.floor(dmgRes.fpSpent / 2);
    const c = state.activeCombat;

    if (params.actorSide === 'player' && c) {
      state.player.fp = Math.max(0, state.player.fp - parryFpSpent);
      c.enemyHp = Math.max(0, Math.min(c.enemyMaxHp, c.enemyHp - chipDamage));
    } else if (c) {
      c.enemyFp = Math.max(0, c.enemyFp - parryFpSpent);
      state.player.hp = Math.max(0, Math.min(state.player.maxhp, state.player.hp - chipDamage));
    }

    return {
      outcome: 'parry',
      bodyPart,
      openingProse,
      missProse: parryText,
      damageWord: '',
      formattedDamageProse: '',
      hpDamage: chipDamage,
      internalInjury: 0,
      fpSpent: parryFpSpent,
    };
  }

  // Hit! Compute physical damage & internal injury (AUD-12: spar NEVER causes internal injury!)
  const dmgRes = computePhysicalDamage(
    {
      attackerAtk: params.actorAtk,
      attackerStr: params.actorStr,
      attackerFp: params.actorFp,
      attackerFpPlus: params.actorFpPlus,
      hasWeapon: params.actorHasWeapon,
      kfDamage: atkMods.kf_damage,
      kfForce: atkMods.kf_force,
      targetPdef: params.targetPdef,
      targetFpPlus: params.targetFpPlus,
      weaponFpDivisor: combatCfg.weapon_fp_divisor,
      unarmedInternalInjuryProb: combatCfg.unarmed_internal_injury_prob,
      damageMultiplier: params.activeMove?.damage_multiplier ?? 1,
    },
    state.rngState,
  );
  state.rngState = dmgRes.rng;

  const totalDamage = Math.max(1, dmgRes.hpDamage + (params.activeMove?.flat_damage_bonus ?? 0));
  const c = state.activeCombat;
  const internalInjury = c?.mode === 'spar' ? 0 : dmgRes.internalInjury;

  if (params.actorSide === 'player' && c) {
    state.player.fp = Math.max(0, state.player.fp - dmgRes.fpSpent);
    c.enemyMaxHp = Math.max(1, c.enemyMaxHp - internalInjury);
    c.enemyHp = Math.max(0, Math.min(c.enemyMaxHp, c.enemyHp - totalDamage));
  } else if (c) {
    c.enemyFp = Math.max(0, c.enemyFp - dmgRes.fpSpent);
    state.player.maxhp = Math.max(1, state.player.maxhp - internalInjury);
    state.player.hp = Math.max(0, Math.min(state.player.maxhp, state.player.hp - totalDamage));
  }

  const dmgProse = getDamageProse(totalDamage, params.damageCategory, reg);
  const formattedDamageProse = formatProseTemplate(
    dmgProse.prose,
    params.actorName,
    params.targetName,
    bodyPart,
    params.actorWeaponName,
    params.activeMove?.name ?? '',
  );

  return {
    outcome: params.activeMove ? 'special' : 'hit',
    bodyPart,
    openingProse,
    missProse: '',
    damageWord: dmgProse.word,
    formattedDamageProse,
    hpDamage: totalDamage,
    internalInjury,
    fpSpent: dmgRes.fpSpent,
  };
}

function executeSingleStrike(
  state: GameState,
  params: ExchangeParams,
  reg: ContentRegistry,
  enemyName: string,
  options?: {
    extraFpSpent?: number;
    extraNotes?: string[];
    afterStrike?: (landedHit: boolean) => string[];
  },
): {
  outcome: 'hit' | 'dodge' | 'parry' | 'special';
  hpDamage: number;
  internalInjury: number;
  fpSpent: number;
  block: TextBlock;
} {
  const core = resolveSingleStrikeCore(state, params, reg);
  // U1 Redline #8: Parry chip NEVER triggers stun or any on-hit side effect!
  const landedDirectHit = core.outcome === 'hit' || core.outcome === 'special';
  const stunNotes = [
    ...(options?.afterStrike ? options.afterStrike(landedDirectHit) : []),
    ...(options?.extraNotes ?? []),
  ];
  const totalFpSpent = core.fpSpent + (options?.extraFpSpent ?? 0);
  const skillLabel =
    params.actorAttackSkill?.name ?? (params.actorHasWeapon ? '兵刃' : '拳脚');
  const headerText = params.activeMove
    ? `【${params.actorName} → ${params.targetName}】绝招·${skillLabel}「${params.activeMove.name}」`
    : `【${params.actorName} → ${params.targetName}】${skillLabel}`;

  const frame = buildFrameSnapshot(state, enemyName, reg);
  const fpLabelPrefix = params.actorSide === 'player' ? '你耗内' : '敌耗内';

  if (core.outcome === 'dodge') {
    const missLabel = `└ ${params.targetName}：轻功闪避，未受损伤`;
    const extraParts: string[] = [];
    if (totalFpSpent > 0) extraParts.push(`${fpLabelPrefix} ${totalFpSpent}`);
    extraParts.push(...stunNotes);
    const impactText =
      extraParts.length > 0 ? `${missLabel}（${extraParts.join(' · ')}）` : missLabel;

    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
      { beatKind: 'exchange', spans: [{ kind: 'plain', text: `${core.openingProse}${core.missProse}` }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: [{ kind: 'plain', text: impactText }] },
    ];
    const block = createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
      beats,
      frameSnapshot: frame,
    });
    pushRecentLog(state, `${headerText} ${core.missProse}`);
    return {
      outcome: 'dodge',
      hpDamage: 0,
      internalInjury: 0,
      fpSpent: 0,
      block,
    };
  }

  if (core.outcome === 'parry') {
    const c = state.activeCombat;
    const isPlayerHit = params.actorSide === 'enemy';
    const mainParryText = isPlayerHit
      ? `└ 【你】招架卸力，仍受余震：气血 -${core.hpDamage}`
      : `└ ${params.targetName}：招架卸力，仍受余震：气血 -${core.hpDamage}`;

    const remHp = isPlayerHit ? state.player.hp : (c?.enemyHp ?? 0);
    const remMax = isPlayerHit ? state.player.maxhp : (c?.enemyMaxHp ?? 1);
    const remFull = isPlayerHit ? state.player.fullHp : (c?.enemyFullHp ?? 1);
    const fullHint = remMax < remFull ? `，满${remFull}` : '';
    const metaParts: string[] = [`剩 ${remHp}/${remMax}${fullHint}`];
    if (totalFpSpent > 0) metaParts.push(`${fpLabelPrefix} ${totalFpSpent}`);
    metaParts.push(...stunNotes);

    const impactSpans: TextSpan[] = [
      { kind: isPlayerHit ? 'damage' : 'accent', text: mainParryText },
      { kind: 'plain', text: `（${metaParts.join(' · ')}）` },
    ];

    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
      { beatKind: 'exchange', spans: [{ kind: 'plain', text: `${core.openingProse}${core.missProse}` }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: impactSpans },
    ];
    const block = createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
      beats,
      frameSnapshot: frame,
    });
    pushRecentLog(state, `${headerText} ${mainParryText}`);
    return {
      outcome: 'parry',
      hpDamage: core.hpDamage,
      internalInjury: 0,
      fpSpent: core.fpSpent,
      block,
    };
  }

  // Hit! Target-bound dual-color settlement (AUD-01 / AUD-09):
  // Enemy hit -> 'accent'; Player hit -> 'damage' + '【你】受创'
  const c = state.activeCombat;
  const isPlayerHit = params.actorSide === 'enemy';
  const mainDamageText = isPlayerHit
    ? `└ 【你】受创：气血 -${core.hpDamage}${core.internalInjury > 0 ? ` · 内伤上限 -${core.internalInjury}` : ''}`
    : `└ ${params.targetName}：气血 -${core.hpDamage}${core.internalInjury > 0 ? ` · 内伤上限 -${core.internalInjury}` : ''}`;

  const remHp = isPlayerHit ? state.player.hp : (c?.enemyHp ?? 0);
  const remMax = isPlayerHit ? state.player.maxhp : (c?.enemyMaxHp ?? 1);
  const remFull = isPlayerHit ? state.player.fullHp : (c?.enemyFullHp ?? 1);
  const fullHint = remMax < remFull ? `，满${remFull}` : '';
  const metaParts: string[] = [`剩 ${remHp}/${remMax}${fullHint}`];
  if (totalFpSpent > 0) metaParts.push(`${fpLabelPrefix} ${totalFpSpent}`);
  metaParts.push(...stunNotes);

  const impactSpans: TextSpan[] = [
    { kind: isPlayerHit ? 'damage' : 'accent', text: mainDamageText },
    { kind: 'plain', text: `（${metaParts.join(' · ')}）` },
  ];

  const exchangeText = `${core.openingProse}${core.formattedDamageProse}（${core.damageWord}）！`;
  const beats: CombatBeat[] = [
    { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
    { beatKind: 'exchange', spans: [{ kind: 'plain', text: exchangeText }] },
    { beatKind: 'impact', applyFrameAtBeat: true, spans: impactSpans },
  ];
  const block = createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
    beats,
    frameSnapshot: frame,
  });
  pushRecentLog(state, `${headerText} ${mainDamageText}`);

  return {
    outcome: core.outcome,
    hpDamage: core.hpDamage,
    internalInjury: core.internalInjury,
    fpSpent: core.fpSpent,
    block,
  };
}

function handleEnemyTurnInPlace(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
  events: GameEvent[],
  blocks: TextBlock[],
): void {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active' || c.enemyHp <= 0 || state.player.hp <= 0) return;

  if (c.enemyStunRounds > 0) {
    c.enemyStunRounds -= 1;
    const headText = `【${npc.name} · 身形受制】气机受封动弹不得，错失出手之机。`;
    const impactText = `└ ${npc.name}：定身跳过本合（余 ${c.enemyStunRounds} 合）`;
    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headText }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: [{ kind: 'plain', text: impactText }] },
    ];
    blocks.push(
      createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
        beats,
        frameSnapshot: buildFrameSnapshot(state, npc.name, reg),
      }),
    );
    events.push({ type: 'COMBAT_TURN', actor: 'enemy', outcome: 'stunned', damage: 0, internalInjury: 0 });
    return;
  }

  const playerStats = derivePlayerStats(state.player, reg);
  const npcProfile = deriveNpcCombatProfile(npc, reg);
  const cs = npc.combat_stats;
  const npcWeaponName = cs.equipped_weapon_id
    ? (reg.getItem(cs.equipped_weapon_id)?.name ?? '兵刃')
    : '双拳';

  const res = executeSingleStrike(
    state,
    {
      actorSide: 'enemy',
      actorName: npc.name,
      targetName: '你',
      attackEffLv: npcProfile.attackEffLv,
      actorHit: cs.hit,
      actorAgi: cs.agi,
      actorStr: cs.str,
      actorAtk: cs.atk,
      actorExp: cs.exp,
      actorFp: c.enemyFp,
      actorFpPlus: c.enemyFpPlus,
      actorHasWeapon: npcProfile.hasWeapon,
      actorWeaponName: npcWeaponName,
      actorAttackSkill: npcProfile.attackSkill,
      damageCategory: npcProfile.damageCategory,
      targetDodgeEffLv: playerStats.slots.dodge.effectiveLevel,
      targetParryEffLv: playerStats.slots.parry.effectiveLevel,
      targetEva: playerStats.eva,
      targetInt: playerStats.int,
      targetStr: playerStats.str,
      targetPdef: playerStats.pdef,
      targetExp: state.player.exp,
      targetFpPlus: state.player.fpPlus,
      targetStunned: c.playerStunRounds > 0,
      targetDodgeSkill: playerStats.slots.dodge.activeSkill,
      targetParrySkill: playerStats.slots.parry.activeSkill,
    },
    reg,
    npc.name,
  );

  blocks.push(res.block);
  events.push({
    type: 'COMBAT_TURN',
    actor: 'enemy',
    outcome: res.outcome,
    damage: res.hpDamage,
    internalInjury: res.internalInjury,
  });
}

function grantDuelRewardsInPlace(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
  events: GameEvent[],
): string[] {
  const summaries: string[] = [];
  const cs = npc.combat_stats;
  const override = state.npcOverrides[npc.id] ?? {};
  override.defeatedCount = (override.defeatedCount ?? 0) + 1;
  state.npcOverrides[npc.id] = override;

  if (cs.exp_reward && cs.exp_reward > 0) {
    state.player.exp += cs.exp_reward;
    summaries.push(`经验 +${cs.exp_reward}`);
  }
  if (cs.pot_reward && cs.pot_reward > 0) {
    state.player.potential += cs.pot_reward;
    summaries.push(`潜能 +${cs.pot_reward}`);
  }
  if (cs.gold_drop && cs.gold_drop > 0) {
    state.player.gold += cs.gold_drop;
    summaries.push(`银两 +${cs.gold_drop}`);
  }

  for (const drop of npc.drops) {
    const roll = nextFloat(state.rngState);
    state.rngState = roll.next;
    if (roll.value <= drop.chance) {
      const span = Math.max(1, drop.max - drop.min + 1);
      const qtyRoll = nextInt(state.rngState, span);
      state.rngState = qtyRoll.next;
      const qty = drop.min + qtyRoll.value;
      const res = giveItemInPlace(state, drop.item_id, qty, reg);
      const itemName = reg.getItem(drop.item_id)?.name ?? drop.item_id;
      if (res.keyCollected) {
        summaries.push(`关键信物【${itemName}】`);
      } else if (res.added + res.toOverflow > 0) {
        summaries.push(`【${itemName}】×${res.added + res.toOverflow}`);
      }
      events.push({
        type: 'ITEM_CHANGED',
        itemId: drop.item_id,
        delta: res.added + res.toOverflow,
        toOverflow: res.toOverflow > 0,
      });
    }
  }
  syncPlayerDerivedCaps(state, reg);
  return summaries;
}

function restoreSparVitalsInPlace(
  state: GameState,
  preSpar: ActiveCombatState['preSpar'],
  reg: ContentRegistry,
): void {
  if (preSpar) {
    // U3: Exact assignment restore (NEVER Math.max) to block combat-inhale -> flee free HP exploit!
    state.player.maxhp = preSpar.maxhp;
    state.player.hp = preSpar.hp;
    state.player.fp = preSpar.fp;
    state.player.mp = preSpar.mp;
    if (preSpar.fpPlus !== undefined) {
      state.player.fpPlus = preSpar.fpPlus;
    }
  } else {
    state.player.hp = Math.max(1, state.player.hp);
  }
  syncPlayerDerivedCaps(state, reg);
}

function checkAndResolveCombatEndInPlace(
  state: GameState,
  npc: NpcDef,
  reg: ContentRegistry,
  events: GameEvent[],
  blocks: TextBlock[],
): boolean {
  const c = state.activeCombat;
  if (!c) return true;

  // 1) Enemy defeated
  if (c.enemyHp <= 0) {
    if (c.mode === 'spar') {
      const preSpar = c.preSpar;
      const override = state.npcOverrides[npc.id] ?? {};
      override.defeatedCount = (override.defeatedCount ?? 0) + 1;
      state.npcOverrides[npc.id] = override;
      state.activeCombat = null;
      restoreSparVitalsInPlace(state, preSpar, reg);
      advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
      const msg = `切磋点到为止，你略胜【${npc.name}】一筹！双方收招抱拳，气血内力已如常复原（切磋无掉落，不伤性命）。`;
      blocks.push(createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }]));
      events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'spar_win' });
      pushRecentLog(state, msg);
      return true;
    }

    if (npc.killable) {
      c.phase = 'post_combat_choice';
      blocks.push(buildPostCombatChoiceBlock(state, npc));
      return true;
    }

    // Non-killable duel settles directly as spare.
    const rewards = grantDuelRewardsInPlace(state, npc, reg, events);
    state.activeCombat = null;
    advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
    const rewardText = rewards.length > 0 ? `战利：${rewards.join('、')}。` : '';
    const msg = `你击败了【${npc.name}】，对方抱拳退走。${rewardText}`;
    blocks.push(createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }]));
    events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'victory', killed: false });
    pushRecentLog(state, msg);
    return true;
  }

  // 2) Player defeated
  if (state.player.hp <= 0) {
    if (c.mode === 'spar') {
      const preSpar = c.preSpar;
      state.activeCombat = null;
      restoreSparVitalsInPlace(state, preSpar, reg);
      advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
      const msg = `你在切磋中不敌【${npc.name}】，对方及时收势，双方点到为止，气血内力已如常复原（无死亡惩罚）。`;
      blocks.push(createTextBlock(state, 'system_notice', [{ kind: 'plain', text: msg }]));
      events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'spar_loss' });
      pushRecentLog(state, msg);
      return true;
    }

    // Righteous player vs righteous NPC -> mercy in place
    if (
      state.player.morals >= reg.balance.character.righteous_morals_threshold &&
      npc.alignment === 'righteous'
    ) {
      state.player.hp = 1;
      state.activeCombat = null;
      advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
      const msg = `【${npc.name}】见你品行端正、重义守礼，手下留情未取你性命，你勉力撑起身子喘息。`;
      blocks.push(createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }]));
      events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'defeat' });
      pushRecentLog(state, msg);
      return true;
    }

    // True defeat -> resurrect at homeNodeId with full outer HP (QoL-3) and STRICTLY clear previousNodeId (PT-E1-03)
    state.activeCombat = null;
    state.currentNodeId = state.homeNodeId;
    state.previousNodeId = null;
    markNodeVisited(state, state.homeNodeId);
    syncPlayerDerivedCaps(state, reg);
    state.player.maxhp = state.player.fullHp;
    state.player.hp = state.player.maxhp;
    advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
    const homeName = reg.getNode(state.homeNodeId)?.name ?? '家中';
    const msg = `你眼前一黑，重伤昏迷。恍惚间魂游幽冥，幸得还阳苏醒于【${homeName}】，气血内伤均已尽复。`;
    blocks.push(createTextBlock(state, 'system_notice', [{ kind: 'warning', text: msg, meta: { severity: 'danger' } }]));
    events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'defeat' });
    pushRecentLog(state, msg);
    return true;
  }

  // 3) Max rounds draw cap
  if (c.round >= reg.balance.combat.max_rounds_draw) {
    const wasSpar = c.mode === 'spar';
    const preSpar = c.preSpar;
    state.activeCombat = null;
    if (wasSpar) {
      restoreSparVitalsInPlace(state, preSpar, reg);
    }
    advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
    const msg = wasSpar
      ? `双方切磋逾 ${reg.balance.combat.max_rounds_draw} 合仍难分高下，各自收招作罢，气血内力已如常复原。`
      : `双方大战逾 ${reg.balance.combat.max_rounds_draw} 合仍难分高下，各自收招作罢。`;
    blocks.push(createTextBlock(state, 'system_notice', [{ kind: 'plain', text: msg }]));
    events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'fled' });
    pushRecentLog(state, msg);
    return true;
  }

  return false;
}

function advanceRoundBookkeeping(state: GameState, skipCooldownActiveId?: string): void {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return;
  c.round += 1;
  c.turn = 'player';
  c.usedItemThisRound = false;
  c.switchedSkillThisRound = false;
  for (const key of Object.keys(c.playerCooldowns)) {
    if (key === skipCooldownActiveId) continue;
    const cur = c.playerCooldowns[key] ?? 0;
    if (cur > 0) {
      c.playerCooldowns[key] = cur - 1;
    }
  }
}

export function startCombatInPlace(
  state: GameState,
  npcId: string,
  mode: 'spar' | 'duel',
  reg: ContentRegistry,
): CombatActionOutcome {
  if (state.activeCombat) {
    return { accepted: false, rejectReason: '你已在战斗之中。', events: [], textBlocks: [] };
  }
  const npc = reg.getNpc(npcId);
  if (!npc) {
    return { accepted: false, rejectReason: '目标人物不存在。', events: [], textBlocks: [] };
  }
  if (isNpcKilled(state, npcId)) {
    return { accepted: false, rejectReason: `【${npc.name}】早已身故，只余一具白骨。`, events: [], textBlocks: [] };
  }
  if (mode === 'spar' && npc.can_spar === false) {
    return { accepted: false, rejectReason: `【${npc.name}】拒绝切磋，仅能生死相搏。`, events: [], textBlocks: [] };
  }

  // Close active dialogue when entering combat and ensure vitals are synced before snapshotting preSpar
  state.activeDialogue = null;
  syncPlayerDerivedCaps(state, reg);

  const initRoll = nextInt(state.rngState, 2);
  state.rngState = initRoll.next;
  const playerFirst = initRoll.value === 0;
  const cs = npc.combat_stats;

  state.activeCombat = {
    enemyId: npc.id,
    mode,
    round: 1,
    turn: playerFirst ? 'player' : 'enemy',
    phase: 'active',
    enemyHp: cs.hp,
    enemyMaxHp: cs.maxhp,
    enemyFullHp: cs.full_hp,
    enemyFp: cs.fp,
    enemyMaxFp: cs.maxfp,
    enemyFpPlus: cs.fp_plus,
    playerStunRounds: 0,
    enemyStunRounds: 0,
    playerCooldowns: {},
    escapeFailCount: 0,
    usedItemThisRound: false,
    switchedSkillThisRound: false,
    ...(mode === 'spar'
      ? {
          preSpar: {
            hp: state.player.hp,
            maxhp: state.player.maxhp,
            fp: state.player.fp,
            mp: state.player.mp,
            fpPlus: state.player.fpPlus,
          },
        }
      : {}),
  };

  const events: GameEvent[] = [
    { type: 'COMBAT_STARTED', enemyId: npc.id, enemyName: npc.name, mode, playerFirst },
  ];
  const modeLabel = mode === 'spar' ? '切磋较技' : '生死相搏';
  const initText = playerFirst
    ? `你与【${npc.name}】展开${modeLabel}！你抢得先机，率先出招。`
    : `你与【${npc.name}】展开${modeLabel}！对方先发制人！`;

  const textBlocks: TextBlock[] = [
    createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: initText }]),
  ];
  pushRecentLog(state, initText);

  if (!playerFirst) {
    handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
    if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
      state.activeCombat.turn = 'player';
    }
  }

  return { accepted: true, events, textBlocks };
}

export interface CombatStrikeOptions {
  fpPlusOverride?: number;
}

export function resolveCombatAttackInPlace(
  state: GameState,
  reg: ContentRegistry,
  options?: CombatStrikeOptions,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') {
    return { accepted: false, rejectReason: '当前不在可出招的战斗状态。', events: [], textBlocks: [] };
  }
  const npc = reg.getNpc(c.enemyId);
  if (!npc) {
    return { accepted: false, rejectReason: '对手数据丢失。', events: [], textBlocks: [] };
  }

  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];

  if (c.playerStunRounds > 0) {
    c.playerStunRounds -= 1;
    const headText = '【你 · 无法出招】身形被定住，本合无法出招、吸气或逃跑。';
    const impactText = `└ 你：定身跳过本合（余 ${c.playerStunRounds} 合）`;
    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'warning', text: headText }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: [{ kind: 'plain', text: impactText }] },
    ];
    textBlocks.push(
      createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
        beats,
        frameSnapshot: buildFrameSnapshot(state, npc.name, reg),
      }),
    );
    events.push({ type: 'COMBAT_TURN', actor: 'player', outcome: 'stunned', damage: 0, internalInjury: 0 });
  } else {
    const playerStats = derivePlayerStats(state.player, reg);
    const npcProfile = deriveNpcCombatProfile(npc, reg);
    const cs = npc.combat_stats;
    const weaponName = playerStats.weaponItem?.name ?? '双掌';

    const maxAllowedFpPlus = Math.min(
      state.player.maxfp,
      Math.floor(playerStats.slots.force.effectiveLevel / 2),
    );
    const useOverride = options?.fpPlusOverride !== undefined;
    const effectiveFpPlus = useOverride
      ? clampInt(options.fpPlusOverride ?? 0, 0, Math.max(0, maxAllowedFpPlus))
      : state.player.fpPlus;
    const autoNotes = useOverride && effectiveFpPlus > 0 ? [`自动加力 +${effectiveFpPlus}`] : undefined;

    const res = executeSingleStrike(
      state,
      {
        actorSide: 'player',
        actorName: '你',
        targetName: npc.name,
        attackEffLv: playerStats.attackSlot.effectiveLevel,
        actorHit: playerStats.hit,
        actorAgi: playerStats.agi,
        actorStr: playerStats.str,
        actorAtk: playerStats.atk,
        actorExp: state.player.exp,
        actorFp: state.player.fp,
        actorFpPlus: effectiveFpPlus,
        actorHasWeapon: playerStats.hasWeapon,
        actorWeaponName: weaponName,
        actorAttackSkill: playerStats.attackSlot.activeSkill,
        damageCategory: playerStats.damageCategory,
        targetDodgeEffLv: npcProfile.dodgeEffLv,
        targetParryEffLv: npcProfile.parryEffLv,
        targetEva: cs.eva,
        targetInt: cs.int,
        targetStr: cs.str,
        targetPdef: cs.pdef,
        targetExp: cs.exp,
        targetFpPlus: c.enemyFpPlus,
        targetStunned: c.enemyStunRounds > 0,
        targetDodgeSkill: npcProfile.dodgeSkill,
        targetParrySkill: npcProfile.parrySkill,
      },
      reg,
      npc.name,
      autoNotes ? { extraNotes: autoNotes } : undefined,
    );
    textBlocks.push(res.block);
    events.push({
      type: 'COMBAT_TURN',
      actor: 'player',
      outcome: res.outcome,
      damage: res.hpDamage,
      internalInjury: res.internalInjury,
    });
  }

  if (checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    return { accepted: true, events, textBlocks };
  }

  handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
  if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    advanceRoundBookkeeping(state);
  }
  return { accepted: true, events, textBlocks };
}

export function resolveCombatSpecialInPlace(
  state: GameState,
  activeId: string,
  reg: ContentRegistry,
  options?: CombatStrikeOptions,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') {
    return { accepted: false, rejectReason: '当前不在可施展绝招的战斗状态。', events: [], textBlocks: [] };
  }
  if (c.playerStunRounds > 0) {
    return { accepted: false, rejectReason: '你正被定身，无法施展绝招，请先缓过这一合。', events: [], textBlocks: [] };
  }
  const npc = reg.getNpc(c.enemyId);
  const entry = reg.getActiveMove(activeId);
  if (!npc || !entry) {
    return { accepted: false, rejectReason: '未找到该绝招定义。', events: [], textBlocks: [] };
  }
  const { skill, move } = entry;
  if (move.kind === 'magic') {
    return { accepted: false, rejectReason: '法术施展与内力反弹机制将在后续版本开放。', events: [], textBlocks: [] };
  }

  const learned = state.player.skills[skill.id];
  if (!learned || learned.level < move.unlock_level) {
    return {
      accepted: false,
      rejectReason: `【${skill.name}】需达 ${move.unlock_level} 级方可施展【${move.name}】。`,
      events: [],
      textBlocks: [],
    };
  }

  const playerStats = derivePlayerStats(state.player, reg);
  if (playerStats.attackSlot.activeSkill?.id !== skill.id) {
    return {
      accepted: false,
      rejectReason: `需先装配并匹配【${skill.name}】（含对应兵器）才可施展【${move.name}】。`,
      events: [],
      textBlocks: [],
    };
  }

  const cd = c.playerCooldowns[activeId] ?? 0;
  if (cd > 0) {
    return { accepted: false, rejectReason: `【${move.name}】冷却中，还需 ${cd} 回合。`, events: [], textBlocks: [] };
  }
  if (state.player.fp < move.fp_cost) {
    return { accepted: false, rejectReason: `内力不足（需 ${move.fp_cost}，当前 ${state.player.fp}）。`, events: [], textBlocks: [] };
  }

  state.player.fp -= move.fp_cost;
  if (move.cooldown_rounds > 0) {
    // AUD-13: turn-consuming moves skip end-of-same-round decrement; free moves carry +1 so end-of-round leaves exact cooldown_rounds.
    c.playerCooldowns[activeId] = move.cooldown_rounds + (move.consumes_turn ? 0 : 1);
  }

  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];
  const npcProfile = deriveNpcCombatProfile(npc, reg);
  const cs = npc.combat_stats;
  const weaponName = playerStats.weaponItem?.name ?? '双掌';

  const applyMoveStuns = (landedAnyHit: boolean): string[] => {
    const notes: string[] = [];
    if (landedAnyHit && move.target_stun_rounds && move.target_stun_rounds > 0) {
      c.enemyStunRounds = Math.max(c.enemyStunRounds, move.target_stun_rounds);
      notes.push(`敌定身 ${move.target_stun_rounds} 合`);
    }
    if (move.self_stun_rounds > 0) {
      c.playerStunRounds = Math.max(c.playerStunRounds, move.self_stun_rounds);
      notes.push(`自身定身 ${move.self_stun_rounds} 合`);
    }
    return notes;
  };

  const maxAllowedFpPlus = Math.min(
    state.player.maxfp,
    Math.floor(playerStats.slots.force.effectiveLevel / 2),
  );
  const useOverride = options?.fpPlusOverride !== undefined;
  const effectiveFpPlus = useOverride
    ? clampInt(options.fpPlusOverride ?? 0, 0, Math.max(0, maxAllowedFpPlus))
    : state.player.fpPlus;
  const autoNotes = useOverride && effectiveFpPlus > 0 ? [`自动加力 +${effectiveFpPlus}`] : [];

  const strikeParamsBase = {
    actorSide: 'player' as const,
    actorName: '你',
    targetName: npc.name,
    attackEffLv: playerStats.attackSlot.effectiveLevel,
    actorHit: playerStats.hit,
    actorAgi: playerStats.agi,
    actorStr: playerStats.str,
    actorAtk: playerStats.atk,
    actorExp: state.player.exp,
    actorFpPlus: effectiveFpPlus,
    actorHasWeapon: playerStats.hasWeapon,
    actorWeaponName: weaponName,
    actorAttackSkill: skill,
    damageCategory: playerStats.damageCategory,
    targetDodgeEffLv: npcProfile.dodgeEffLv,
    targetParryEffLv: npcProfile.parryEffLv,
    targetEva: cs.eva,
    targetInt: cs.int,
    targetStr: cs.str,
    targetPdef: cs.pdef,
    targetExp: cs.exp,
    targetFpPlus: c.enemyFpPlus,
    targetStunned: c.enemyStunRounds > 0,
    targetDodgeSkill: npcProfile.dodgeSkill,
    targetParrySkill: npcProfile.parrySkill,
    activeMove: move,
  };

  const totalHits = Math.max(1, move.hits);
  if (totalHits === 1) {
    const res = executeSingleStrike(
      state,
      { ...strikeParamsBase, actorFp: state.player.fp },
      reg,
      npc.name,
      {
        extraFpSpent: move.fp_cost,
        ...(autoNotes.length > 0 ? { extraNotes: autoNotes } : {}),
        afterStrike: (landedHit) => applyMoveStuns(landedHit),
      },
    );
    textBlocks.push(res.block);
    events.push({
      type: 'COMBAT_TURN',
      actor: 'player',
      outcome: res.outcome,
      damage: res.hpDamage,
      internalInjury: res.internalInjury,
    });
  } else {
    // Multi-hit active move (hits: 2..6): single shared opening header + compact per-hit lines + aggregated impact!
    let landedCount = 0;
    let parryCount = 0;
    let attemptedCount = 0;
    let totalHpDamage = 0;
    let totalInternalInjury = 0;
    let totalStrikeFpSpent = 0;
    let firstOpeningProse = '';
    const hitSummaries: string[] = [];

    for (let h = 0; h < totalHits; h += 1) {
      if (c.enemyHp <= 0) break;
      const core = resolveSingleStrikeCore(
        state,
        { ...strikeParamsBase, actorFp: state.player.fp, targetStunned: c.enemyStunRounds > 0 },
        reg,
      );
      attemptedCount += 1;
      if (h === 0) firstOpeningProse = core.openingProse;
      totalStrikeFpSpent += core.fpSpent;
      if (core.outcome === 'hit' || core.outcome === 'special') {
        landedCount += 1;
        totalHpDamage += core.hpDamage;
        totalInternalInjury += core.internalInjury;
        hitSummaries.push(
          `第${h + 1}击命中${core.bodyPart}（${core.damageWord}，-${core.hpDamage}${core.internalInjury > 0 ? `/内伤-${core.internalInjury}` : ''}）`,
        );
      } else if (core.outcome === 'parry') {
        parryCount += 1;
        totalHpDamage += core.hpDamage;
        hitSummaries.push(`第${h + 1}击被招架（余震 -${core.hpDamage}）`);
      } else {
        hitSummaries.push(`第${h + 1}击被闪避`);
      }
      events.push({
        type: 'COMBAT_TURN',
        actor: 'player',
        outcome: core.outcome,
        damage: core.hpDamage,
        internalInjury: core.internalInjury,
      });
    }

    // U1 Redline #8: landedCount counts ONLY direct hits; parry chip NEVER triggers target stun!
    const stunNotes = applyMoveStuns(landedCount > 0);
    const totalFpUsed = move.fp_cost + totalStrikeFpSpent;
    const frame = buildFrameSnapshot(state, npc.name, reg);
    const headerText = `【你 → ${npc.name}】绝招·${skill.name}「${move.name}」（${totalHits}段）`;
    const exchangeText = `${firstOpeningProse}\n· ${hitSummaries.join('；')}。`;

    let impactSpans: TextSpan[];
    if (totalHpDamage > 0) {
      let mainText: string;
      if (landedCount > 0 && parryCount > 0) {
        mainText = `└ 合计：${npc.name} 连中 ${landedCount}/${attemptedCount} 招（另招架 ${parryCount} 招），气血 -${totalHpDamage}${totalInternalInjury > 0 ? ` · 内伤上限 -${totalInternalInjury}` : ''}`;
      } else if (landedCount > 0) {
        mainText = `└ 合计：${npc.name} 连中 ${landedCount}/${attemptedCount} 招，气血 -${totalHpDamage}${totalInternalInjury > 0 ? ` · 内伤上限 -${totalInternalInjury}` : ''}`;
      } else {
        mainText = `└ 合计：${npc.name} 招架卸力 ${parryCount}/${attemptedCount} 招，仍受余震气血 -${totalHpDamage}`;
      }
      const fullHint = c.enemyMaxHp < c.enemyFullHp ? `，满${c.enemyFullHp}` : '';
      const metaParts = [`剩 ${c.enemyHp}/${c.enemyMaxHp}${fullHint}`];
      if (totalFpUsed > 0) metaParts.push(`你耗内 ${totalFpUsed}`);
      metaParts.push(...stunNotes, ...autoNotes);
      impactSpans = [
        { kind: 'accent', text: mainText },
        { kind: 'plain', text: `（${metaParts.join(' · ')}）` },
      ];
    } else {
      const metaParts: string[] = [];
      if (totalFpUsed > 0) metaParts.push(`你耗内 ${totalFpUsed}`);
      metaParts.push(...stunNotes, ...autoNotes);
      const suffix = metaParts.length > 0 ? `（${metaParts.join(' · ')}）` : '';
      impactSpans = [
        { kind: 'plain', text: `└ 合计：${attemptedCount} 招尽数落空，未伤及${npc.name}${suffix}` },
      ];
    }

    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'emphasis', text: headerText }] },
      { beatKind: 'exchange', spans: [{ kind: 'plain', text: exchangeText }] },
      { beatKind: 'impact', applyFrameAtBeat: true, spans: impactSpans },
    ];
    textBlocks.push(
      createTextBlock(state, 'combat_turn', joinBeatSpansWithNewlines(beats), {
        beats,
        frameSnapshot: frame,
      }),
    );
    pushRecentLog(state, `${headerText} 共损气血-${totalHpDamage}`);
  }

  if (checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    return { accepted: true, events, textBlocks };
  }

  if (move.consumes_turn) {
    handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
    if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
      advanceRoundBookkeeping(state, move.cooldown_rounds > 0 ? activeId : undefined);
    }
  }
  return { accepted: true, events, textBlocks };
}

/**
 * In-combat Qi inhale: recovers ONLY outer HP up to maxhp (NEVER heals maxhp internal injury!).
 * Free in 'classic_free', consumes turn in 'balanced'.
 */
export function resolveCombatInhaleInPlace(
  state: GameState,
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') {
    return { accepted: false, rejectReason: '当前不在战斗之中。', events: [], textBlocks: [] };
  }
  // AUD-13: Balanced turn-consuming inhale cannot bypass playerStunRounds.
  if (state.config.combatFreeActionMode === 'balanced' && c.playerStunRounds > 0) {
    return {
      accepted: false,
      rejectReason: '你正被定身，真气受阻，本回合无法吸气！',
      events: [],
      textBlocks: [],
    };
  }
  const npc = reg.getNpc(c.enemyId);
  if (!npc) {
    return { accepted: false, rejectReason: '对手数据丢失。', events: [], textBlocks: [] };
  }
  const missingHp = state.player.maxhp - state.player.hp;
  if (missingHp <= 0) {
    return {
      accepted: false,
      rejectReason:
        state.player.maxhp < state.player.fullHp
          ? '外伤气血已满，战中吸气无法治愈内伤，请服金创药或脱战后再行疗伤。'
          : '当前气血充盈，无需吸气。',
      events: [],
      textBlocks: [],
    };
  }
  if (state.player.fp <= 0) {
    return { accepted: false, rejectReason: '内力枯竭，无法吸气回血。', events: [], textBlocks: [] };
  }

  const playerStats = derivePlayerStats(state.player, reg);
  const fpKfLv = playerStats.slots.force.effectiveLevel;
  const fullCost = computeInhaleRecoveryCost(missingHp, fpKfLv);

  let recoveredHp: number;
  let spentFp: number;
  if (state.player.fp >= fullCost) {
    recoveredHp = missingHp;
    spentFp = fullCost;
  } else {
    spentFp = state.player.fp;
    recoveredHp = Math.max(1, Math.min(missingHp, Math.floor((missingHp * spentFp) / Math.max(1, fullCost))));
  }

  state.player.fp = Math.max(0, state.player.fp - spentFp);
  state.player.hp = Math.min(state.player.maxhp, state.player.hp + recoveredHp);

  const events: GameEvent[] = [{ type: 'STAT_CHANGED', summary: `吸气回复气血 +${recoveredHp}` }];
  const msg = `└ 你：吸气平复，气血 +${recoveredHp}（耗内 ${spentFp} · 现 ${state.player.hp}/${state.player.maxhp}）`;
  const textBlocks: TextBlock[] = [
    createTextBlock(
      state,
      'combat_turn',
      [
        { kind: 'heal', text: `└ 你：吸气平复，气血 +${recoveredHp}` },
        { kind: 'plain', text: `（耗内 ${spentFp} · 现 ${state.player.hp}/${state.player.maxhp}）` },
      ],
      { frameSnapshot: buildFrameSnapshot(state, npc.name, reg) },
    ),
  ];
  pushRecentLog(state, msg);

  if (state.config.combatFreeActionMode === 'balanced') {
    handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
    if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
      advanceRoundBookkeeping(state);
    }
  }

  return { accepted: true, events, textBlocks };
}

export function resolveCombatUseItemInPlace(
  state: GameState,
  itemId: string,
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') {
    return { accepted: false, rejectReason: '当前不在战斗之中。', events: [], textBlocks: [] };
  }
  if (c.mode === 'spar') {
    return {
      accepted: false,
      rejectReason: '切磋点到为止且战后自动复原，无需白费丹药。',
      events: [],
      textBlocks: [],
    };
  }
  const npc = reg.getNpc(c.enemyId);
  const item = reg.getItem(itemId);
  if (!npc || !item) {
    return { accepted: false, rejectReason: '未找到该物品。', events: [], textBlocks: [] };
  }
  if (!item.usable_in_combat) {
    return { accepted: false, rejectReason: `【${item.name}】无法在战斗中使用。`, events: [], textBlocks: [] };
  }
  if (state.config.combatFreeActionMode === 'balanced' && c.usedItemThisRound) {
    return {
      accepted: false,
      rejectReason: '本回合已服药一次（平衡模式每回合限免费 1 次），请出招或下回合再用。',
      events: [],
      textBlocks: [],
    };
  }
  const hasItem = state.inventory.some((e) => e.itemId === itemId && e.quantity > 0);
  if (!hasItem) {
    return { accepted: false, rejectReason: `行囊中已无【${item.name}】。`, events: [], textBlocks: [] };
  }
  // AUD-14: Prevent wasting consumables when all target stats are already full.
  const effCheck = checkItemUseEffectiveness(state, item, reg);
  if (!effCheck.effective) {
    return {
      accepted: false,
      rejectReason: effCheck.reason ?? `当前状态已满，无需使用【${item.name}】。`,
      events: [],
      textBlocks: [],
    };
  }

  if (item.consumable) {
    removeItemInPlace(state, itemId, 1, reg);
  }
  c.usedItemThisRound = true;

  const events: GameEvent[] = [];
  const outcome = applyEffectsInPlace(state, item.use_effects, reg, events);
  const detail =
    outcome.recoveryNotes.length > 0
      ? `└ 你：服【${item.name}】，${outcome.recoveryNotes.join(' · ')}（现 ${state.player.hp}/${state.player.maxhp}）`
      : outcome.narrations.length > 0
        ? outcome.narrations.join(' ')
        : `你服用了【${item.name}】。`;
  const textBlocks: TextBlock[] = [
    createTextBlock(
      state,
      'combat_turn',
      [{ kind: 'heal', text: detail }],
      { frameSnapshot: buildFrameSnapshot(state, npc.name, reg) },
    ),
  ];
  pushRecentLog(state, detail);
  return { accepted: true, events, textBlocks };
}

export function resolveCombatSwitchSkillInPlace(
  state: GameState,
  slot: SkillSlotKey,
  skillId: string | null,
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') {
    return { accepted: false, rejectReason: '当前不在战斗之中。', events: [], textBlocks: [] };
  }
  if (skillId !== null) {
    const def = reg.getSkill(skillId);
    if (!def || !state.player.skills[skillId]) {
      return { accepted: false, rejectReason: '尚未习得该武学，无法装配。', events: [], textBlocks: [] };
    }
    if (!isSkillAllowedInSlot(def, slot)) {
      return { accepted: false, rejectReason: `【${def.name}】无法装配至该武学槽位。`, events: [], textBlocks: [] };
    }
  }
  state.player.equippedSkills[slot] = skillId;
  c.switchedSkillThisRound = true;
  syncPlayerDerivedCaps(state, reg);

  const label = skillId ? `【${reg.getSkill(skillId)?.name ?? skillId}】` : '空（退回基本功）';
  const msg = `你在战中迅速调整架势，将武学切换为 ${label}。`;
  return {
    accepted: true,
    events: [{ type: 'SYSTEM_NOTICE', text: msg, severity: 'info' }],
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'plain', text: msg }])],
  };
}

export function resolveCombatFleeInPlace(
  state: GameState,
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') {
    return { accepted: false, rejectReason: '当前不在战斗之中。', events: [], textBlocks: [] };
  }
  const npc = reg.getNpc(c.enemyId);
  if (!npc) {
    return { accepted: false, rejectReason: '对手数据丢失。', events: [], textBlocks: [] };
  }

  // U3: Friendly spar withdrawal ("收手") is 100% guaranteed (bypasses stun/boss/RNG),
  // restores exact preSpar snapshot, emits result: 'fled', and NEVER increments defeatedCount.
  if (c.mode === 'spar') {
    const preSpar = c.preSpar;
    state.activeCombat = null;
    restoreSparVitalsInPlace(state, preSpar, reg);
    advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
    const msg = `你收势抱拳，向【${npc.name}】拱手致意，就此止招（气血内力已如常复原）。`;
    pushRecentLog(state, msg);
    return {
      accepted: true,
      events: [{ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'fled' }],
      textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }])],
    };
  }

  // AUD-13: Stunned player cannot flee to bypass self_stun_rounds in a real duel.
  if (c.playerStunRounds > 0) {
    return {
      accepted: false,
      rejectReason: '你正被定身，步履受阻，无法趁隙逃跑！',
      events: [],
      textBlocks: [],
    };
  }
  if (npc.is_boss) {
    return { accepted: false, rejectReason: `【${npc.name}】气机锁定四周，此战无法逃脱！`, events: [], textBlocks: [] };
  }

  const playerStats = derivePlayerStats(state.player, reg);
  const escapeRange = Math.max(
    1,
    playerStats.agi +
      reg.balance.combat.escape_base_factor +
      c.escapeFailCount * reg.balance.combat.escape_fail_increment,
  );
  const roll = nextInt(state.rngState, escapeRange);
  state.rngState = roll.next;

  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];

  if (roll.value >= npc.combat_stats.agi) {
    state.activeCombat = null;
    advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
    const msg = `你虚晃一招，借势抽身，成功脱离了与【${npc.name}】的缠斗！`;
    textBlocks.push(createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }]));
    events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'fled' });
    pushRecentLog(state, msg);
    return { accepted: true, events, textBlocks };
  }

  c.escapeFailCount += 1;
  const failMsg = `【你 · 抽身欲退】${npc.name}横步封死退路，脱身失败！`;
  textBlocks.push(createTextBlock(state, 'system_notice', [{ kind: 'warning', text: failMsg }]));
  pushRecentLog(state, failMsg);

  handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
  if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    advanceRoundBookkeeping(state);
  }
  return { accepted: true, events, textBlocks };
}

export function resolveCombatPostChoiceInPlace(
  state: GameState,
  decision: 'spare' | 'kill',
  reg: ContentRegistry,
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'post_combat_choice') {
    return { accepted: false, rejectReason: '当前无需进行战后生死决断。', events: [], textBlocks: [] };
  }
  const npc = reg.getNpc(c.enemyId);
  if (!npc) {
    return { accepted: false, rejectReason: '对手数据丢失。', events: [], textBlocks: [] };
  }

  const events: GameEvent[] = [];
  const rewards = grantDuelRewardsInPlace(state, npc, reg, events);
  const rewardSummary = rewards.length > 0 ? `收获：${rewards.join('、')}。` : '';

  let msg: string;
  if (decision === 'kill') {
    const override = state.npcOverrides[npc.id] ?? {};
    override.killed = true;
    state.npcOverrides[npc.id] = override;

    const moralsDelta = computeKillMoralsDelta(state.player.morals, npc.kill_morals_delta);
    state.player.morals = clampInt(state.player.morals + moralsDelta, 0, 255);
    const moralsText =
      moralsDelta > 0
        ? `道德 +${moralsDelta}`
        : moralsDelta < 0
          ? `道德 ${moralsDelta}`
          : '道德未变';

    msg = `你手起招落，斩杀了【${npc.name}】（${moralsText}，当前道德 ${state.player.morals}）。${rewardSummary}`;
    events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'victory', killed: true });
  } else {
    msg = `你收势饶过【${npc.name}】一命，对方狼狈退走。${rewardSummary}`;
    events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'victory', killed: false });
  }

  state.activeCombat = null;
  advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
  pushRecentLog(state, msg);

  return {
    accepted: true,
    events,
    textBlocks: [createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }])],
  };
}
