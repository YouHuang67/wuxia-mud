import type {
  ContentRegistry,
  DamageCategory,
  NpcDef,
  SkillActiveMoveDef,
  SkillDef,
} from '@wuxia/content-schema';
import { advanceVirtualTime } from './clock.js';
import { applyEffectsInPlace, giveItemInPlace, removeItemInPlace } from './effects.js';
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
import type { GameState, SkillSlotKey } from './state-types.js';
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
    labels.push(`自身僵直(${c?.playerStunRounds}合)`);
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

function executeSingleStrike(
  state: GameState,
  params: ExchangeParams,
  reg: ContentRegistry,
  enemyName: string,
): {
  outcome: 'hit' | 'dodge' | 'parry' | 'special';
  hpDamage: number;
  internalInjury: number;
  fpSpent: number;
  block: TextBlock;
} {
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

  // Opening beat prose
  let openingRaw: string;
  if (params.activeMove) {
    openingRaw = params.activeMove.cast_prose;
  } else if (params.actorAttackSkill?.attack_prose && params.actorAttackSkill.attack_prose.length > 0) {
    const picked = pickOne(state.rngState, params.actorAttackSkill.attack_prose);
    state.rngState = picked.next;
    openingRaw = picked.item ?? `{actor}身形微动，挥动{weapon}直取{target}的{part}。`;
  } else {
    openingRaw = `{actor}身形微动，挥动{weapon}直取{target}的{part}。`;
  }
  const openingText = formatProseTemplate(
    openingRaw,
    params.actorName,
    params.targetName,
    bodyPart,
    params.actorWeaponName,
    params.activeMove?.name ?? '',
  );

  // Miss.1: Dodge check
  const rollDodge = nextInt(state.rngState, Math.max(1, ap + dp));
  state.rngState = rollDodge.next;
  if (rollDodge.value < dp) {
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

    const frame = buildFrameSnapshot(state, enemyName, reg);
    const postureText = `${params.targetName}稳住身形，毫发无伤。`;
    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'plain', text: openingText }] },
      { beatKind: 'exchange', spans: [{ kind: 'emphasis', text: dodgeText }] },
      {
        beatKind: 'impact',
        applyFrameAtBeat: true,
        spans: [{ kind: 'plain', text: '这一击落空，未能伤及分毫。' }],
      },
      { beatKind: 'posture', spans: [{ kind: 'plain', text: postureText }] },
    ];
    const flatSpans: TextSpan[] = beats.flatMap((b) => b.spans);
    const block = createTextBlock(state, 'combat_turn', flatSpans, {
      beats,
      frameSnapshot: frame,
    });
    pushRecentLog(state, `${openingText} ${dodgeText}`);
    return { outcome: 'dodge', hpDamage: 0, internalInjury: 0, fpSpent: 0, block };
  }

  // Miss.2: Parry check
  const rollParry = nextInt(state.rngState, Math.max(1, ap + pp));
  state.rngState = rollParry.next;
  if (rollParry.value < pp) {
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

    const frame = buildFrameSnapshot(state, enemyName, reg);
    const postureText = `${params.targetName}气机未乱，借势回防。`;
    const beats: CombatBeat[] = [
      { beatKind: 'opening', spans: [{ kind: 'plain', text: openingText }] },
      { beatKind: 'exchange', spans: [{ kind: 'emphasis', text: parryText }] },
      {
        beatKind: 'impact',
        applyFrameAtBeat: true,
        spans: [{ kind: 'plain', text: '攻势被尽数招架，未造成伤害。' }],
      },
      { beatKind: 'posture', spans: [{ kind: 'plain', text: postureText }] },
    ];
    const flatSpans: TextSpan[] = beats.flatMap((b) => b.spans);
    const block = createTextBlock(state, 'combat_turn', flatSpans, {
      beats,
      frameSnapshot: frame,
    });
    pushRecentLog(state, `${openingText} ${parryText}`);
    return { outcome: 'parry', hpDamage: 0, internalInjury: 0, fpSpent: 0, block };
  }

  // Hit! Compute physical damage & internal injury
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
  const internalInjury = dmgRes.internalInjury;

  // Apply resource & HP deltas to state
  const c = state.activeCombat;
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
  const formattedDmgProse = formatProseTemplate(
    dmgProse.prose,
    params.actorName,
    params.targetName,
    bodyPart,
    params.actorWeaponName,
    params.activeMove?.name ?? '',
  );
  const targetHpAfter = params.actorSide === 'player' ? (c?.enemyHp ?? 0) : state.player.hp;
  const targetFullHp = params.actorSide === 'player' ? (c?.enemyFullHp ?? 1) : state.player.fullHp;
  const targetInjuryDesc = getInjuryText(targetHpAfter, targetFullHp, reg);

  const exchangeText = `${params.targetName}闪避不及，${bodyPart}被结结实实击中！`;
  const impactSpans: TextSpan[] = [
    { kind: 'plain', text: `${formattedDmgProse}（${dmgProse.word}），` },
    { kind: 'damage', text: `气血 -${totalDamage}` },
  ];
  if (internalInjury > 0) {
    impactSpans.push({ kind: 'plain', text: '，' });
    impactSpans.push({ kind: 'damage', text: `内伤 -${internalInjury}` });
  }
  impactSpans.push({ kind: 'plain', text: '。' });

  const postureText = `${params.targetName}此时${targetInjuryDesc}。`;
  const frame = buildFrameSnapshot(state, enemyName, reg);
  const beats: CombatBeat[] = [
    { beatKind: 'opening', spans: [{ kind: 'plain', text: openingText }] },
    { beatKind: 'exchange', spans: [{ kind: 'plain', text: exchangeText }] },
    { beatKind: 'impact', applyFrameAtBeat: true, spans: impactSpans },
    { beatKind: 'posture', spans: [{ kind: 'plain', text: postureText }] },
  ];
  const flatSpans: TextSpan[] = beats.flatMap((b) => b.spans);
  const block = createTextBlock(state, 'combat_turn', flatSpans, {
    beats,
    frameSnapshot: frame,
  });
  pushRecentLog(state, `${openingText} ${params.targetName}气血-${totalDamage}`);

  return {
    outcome: params.activeMove ? 'special' : 'hit',
    hpDamage: totalDamage,
    internalInjury,
    fpSpent: dmgRes.fpSpent,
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
    const text = `【${npc.name}】身形受制，动弹不得，错失本回合出手之机。`;
    blocks.push(
      createTextBlock(state, 'combat_turn', [{ kind: 'emphasis', text }], {
        beats: [
          { beatKind: 'opening', spans: [{ kind: 'emphasis', text }] },
          { beatKind: 'impact', applyFrameAtBeat: true, spans: [{ kind: 'plain', text: '未能攻出。' }] },
        ],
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
      targetName: state.player.name,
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
      const override = state.npcOverrides[npc.id] ?? {};
      override.defeatedCount = (override.defeatedCount ?? 0) + 1;
      state.npcOverrides[npc.id] = override;
      state.player.hp = Math.max(1, state.player.hp);
      state.activeCombat = null;
      advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
      const msg = `切磋点到为止，你略胜【${npc.name}】一筹！双方收招抱拳（切磋无掉落，不伤性命）。`;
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
      state.player.hp = 1;
      state.activeCombat = null;
      advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
      const msg = `你在切磋中不敌【${npc.name}】，对方及时收势，双方点到为止（无死亡惩罚）。`;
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
      const msg = `【${npc.name}】见你一身正气，手下留情未取你性命，你勉力撑起身子喘息。`;
      blocks.push(createTextBlock(state, 'system_notice', [{ kind: 'emphasis', text: msg }]));
      events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'defeat' });
      pushRecentLog(state, msg);
      return true;
    }

    // True defeat -> resurrect at homeNodeId and STRICTLY clear previousNodeId (PT-E1-03)
    state.activeCombat = null;
    state.currentNodeId = state.homeNodeId;
    state.previousNodeId = null;
    markNodeVisited(state, state.homeNodeId);
    syncPlayerDerivedCaps(state, reg);
    state.player.maxhp = state.player.fullHp;
    state.player.hp = 1;
    advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
    const homeName = reg.getNode(state.homeNodeId)?.name ?? '家中';
    const msg = `你眼前一黑，重伤昏迷。恍惚间魂游幽冥，幸得还阳苏醒于【${homeName}】，内伤尽复而气血尚虚。`;
    blocks.push(createTextBlock(state, 'system_notice', [{ kind: 'warning', text: msg, meta: { severity: 'danger' } }]));
    events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'defeat' });
    pushRecentLog(state, msg);
    return true;
  }

  // 3) Max rounds draw cap
  if (c.round >= reg.balance.combat.max_rounds_draw) {
    state.activeCombat = null;
    advanceVirtualTime(state, reg.balance.clock.post_combat_sec, { consumeSurvival: false, advanceAge: true }, reg);
    const msg = `双方大战逾 ${reg.balance.combat.max_rounds_draw} 合仍难分高下，各自收招作罢。`;
    blocks.push(createTextBlock(state, 'system_notice', [{ kind: 'plain', text: msg }]));
    events.push({ type: 'COMBAT_ENDED', enemyId: npc.id, result: 'fled' });
    pushRecentLog(state, msg);
    return true;
  }

  return false;
}

function advanceRoundBookkeeping(state: GameState): void {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') return;
  c.round += 1;
  c.turn = 'player';
  c.usedItemThisRound = false;
  c.switchedSkillThisRound = false;
  for (const key of Object.keys(c.playerCooldowns)) {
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

  // Close active dialogue when entering combat
  state.activeDialogue = null;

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

export function resolveCombatAttackInPlace(
  state: GameState,
  reg: ContentRegistry,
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
    const msg = '你招式用老、气息未续，本回合陷入僵直，无法出招！';
    textBlocks.push(
      createTextBlock(state, 'combat_turn', [{ kind: 'warning', text: msg }], {
        beats: [
          { beatKind: 'opening', spans: [{ kind: 'warning', text: msg }] },
          { beatKind: 'impact', applyFrameAtBeat: true, spans: [{ kind: 'plain', text: '被迫防守一合。' }] },
        ],
        frameSnapshot: buildFrameSnapshot(state, npc.name, reg),
      }),
    );
    events.push({ type: 'COMBAT_TURN', actor: 'player', outcome: 'stunned', damage: 0, internalInjury: 0 });
  } else {
    const playerStats = derivePlayerStats(state.player, reg);
    const npcProfile = deriveNpcCombatProfile(npc, reg);
    const cs = npc.combat_stats;
    const weaponName = playerStats.weaponItem?.name ?? '双掌';

    const res = executeSingleStrike(
      state,
      {
        actorSide: 'player',
        actorName: state.player.name,
        targetName: npc.name,
        attackEffLv: playerStats.attackSlot.effectiveLevel,
        actorHit: playerStats.hit,
        actorAgi: playerStats.agi,
        actorStr: playerStats.str,
        actorAtk: playerStats.atk,
        actorExp: state.player.exp,
        actorFp: state.player.fp,
        actorFpPlus: state.player.fpPlus,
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
): CombatActionOutcome {
  const c = state.activeCombat;
  if (!c || c.phase !== 'active') {
    return { accepted: false, rejectReason: '当前不在可施展绝招的战斗状态。', events: [], textBlocks: [] };
  }
  if (c.playerStunRounds > 0) {
    return { accepted: false, rejectReason: '你正处于僵直之中，无法施展绝招，请先缓过这一合。', events: [], textBlocks: [] };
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
    c.playerCooldowns[activeId] = move.cooldown_rounds;
  }

  const events: GameEvent[] = [];
  const textBlocks: TextBlock[] = [];
  const npcProfile = deriveNpcCombatProfile(npc, reg);
  const cs = npc.combat_stats;
  const weaponName = playerStats.weaponItem?.name ?? '双掌';

  let landedAnyHit = false;
  const totalHits = Math.max(1, move.hits);
  for (let h = 0; h < totalHits; h += 1) {
    if (c.enemyHp <= 0) break;
    const res = executeSingleStrike(
      state,
      {
        actorSide: 'player',
        actorName: state.player.name,
        targetName: npc.name,
        attackEffLv: playerStats.attackSlot.effectiveLevel,
        actorHit: playerStats.hit,
        actorAgi: playerStats.agi,
        actorStr: playerStats.str,
        actorAtk: playerStats.atk,
        actorExp: state.player.exp,
        actorFp: state.player.fp,
        actorFpPlus: state.player.fpPlus,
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
      },
      reg,
      npc.name,
    );
    textBlocks.push(res.block);
    events.push({
      type: 'COMBAT_TURN',
      actor: 'player',
      outcome: res.outcome,
      damage: res.hpDamage,
      internalInjury: res.internalInjury,
    });
    if (res.hpDamage > 0) landedAnyHit = true;
  }

  // Apply target stun if move landed, and apply self_stun_rounds (classic drawback!)
  if (landedAnyHit && move.target_stun_rounds && move.target_stun_rounds > 0) {
    c.enemyStunRounds = Math.max(c.enemyStunRounds, move.target_stun_rounds);
  }
  if (move.self_stun_rounds > 0) {
    c.playerStunRounds = Math.max(c.playerStunRounds, move.self_stun_rounds);
  }

  if (checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
    return { accepted: true, events, textBlocks };
  }

  if (move.consumes_turn) {
    handleEnemyTurnInPlace(state, npc, reg, events, textBlocks);
    if (!checkAndResolveCombatEndInPlace(state, npc, reg, events, textBlocks)) {
      advanceRoundBookkeeping(state);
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
  const msg = `你深吸一口真气，耗内力 ${spentFp}，外伤气血回复 +${recoveredHp}（当前 ${state.player.hp}/${state.player.maxhp}，内伤上限未变）。`;
  const textBlocks: TextBlock[] = [
    createTextBlock(
      state,
      'combat_turn',
      [
        { kind: 'plain', text: `你深吸一口真气，耗内力 ${spentFp}，` },
        { kind: 'heal', text: `气血 +${recoveredHp}` },
        { kind: 'plain', text: `（当前 ${state.player.hp}/${state.player.maxhp}）。` },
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

  if (item.consumable) {
    removeItemInPlace(state, itemId, 1, reg);
  }
  c.usedItemThisRound = true;

  const events: GameEvent[] = [];
  const outcome = applyEffectsInPlace(state, item.use_effects, reg, events);
  const detail = outcome.narrations.length > 0 ? outcome.narrations.join(' ') : `你服用了【${item.name}】。`;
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
  const failMsg = `你欲抽身退走，却被【${npc.name}】封住退路，脱身失败！`;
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
