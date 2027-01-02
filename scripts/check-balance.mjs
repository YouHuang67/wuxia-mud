import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidContentBundle,
  createContentRegistry,
} from '../packages/content-schema/src/index.ts';
import {
  CUSTOM_WEAPON_ITEM_ID,
  acceptBountyInPlace,
  computeExpGateForSkillLevel,
  createNewGame,
  derivePlayerStats,
  selectCombatTextDeck,
  selectDialogueTextFrame,
  step,
} from '../packages/engine/src/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WORLD_BUNDLE_PATH = path.join(ROOT_DIR, 'packages/content-schema/dist/wuxia-world.bundle.json');

function loadWorldRegistry() {
  const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8'));
  const bundle = assertValidContentBundle(raw, { strictPureWuxiaGates: true });
  return createContentRegistry(bundle);
}

/**
 * Deterministic closed-form expected hit, max hit, and expected internal injury
 * matching packages/engine/src/formulas.ts computePhysicalDamage (zero RNG).
 */
function computeClosedFormStrikeMetrics({
  attackerAtk,
  attackerStr,
  attackerFp,
  attackerFpPlus,
  hasWeapon,
  kfDamage,
  kfForce,
  targetPdef,
  targetFpPlus,
  weaponFpDivisor,
  unarmedInternalInjuryProb,
}) {
  const atk = Math.max(0, Math.floor(attackerAtk));
  const atkN = Math.max(1, atk);
  let sumDmg1 = 0;
  let maxDmg1 = 0;
  for (let r1 = 0; r1 < atkN; r1 += 1) {
    let d1 = Math.floor((r1 + atk) / 2);
    d1 += Math.floor((d1 * kfDamage) / 100);
    sumDmg1 += d1;
    if (d1 > maxDmg1) maxDmg1 = d1;
  }
  const meanDmg1 = sumDmg1 / atkN;

  const fpSpent = Math.min(Math.max(0, Math.floor(attackerFp)), Math.max(0, Math.floor(attackerFpPlus)));
  const remainingFp = Math.max(0, Math.floor(attackerFp) - fpSpent);
  const str = Math.max(1, Math.floor(attackerStr));

  let damage2;
  if (fpSpent === 0) {
    damage2 = str + Math.floor((str * kfForce) / 100);
  } else {
    let fpAdd = hasWeapon ? Math.floor(fpSpent / Math.max(1, weaponFpDivisor)) : fpSpent;
    fpAdd += Math.floor(Math.min(remainingFp, 3000) / 20) - Math.floor(Math.max(0, targetFpPlus) / 25);
    damage2 = fpAdd <= 0 ? str : Math.floor(((str + fpAdd) * (100 + kfForce)) / 100);
  }

  const d2N = Math.max(1, damage2);
  let sumDmg2 = 0;
  let maxDmg2 = 0;
  for (let r2 = 0; r2 < d2N; r2 += 1) {
    const val = Math.floor((r2 + damage2) / 2);
    sumDmg2 += val;
    if (val > maxDmg2) maxDmg2 = val;
  }
  const meanDmg2 = sumDmg2 / d2N;

  const meanHit = Math.max(1, meanDmg1 + meanDmg2);
  const maxHit = Math.max(1, maxDmg1 + maxDmg2);

  const pdef = Math.max(0, Math.floor(targetPdef));
  const hitInt = Math.max(1, Math.round(meanHit));
  const probTrigger = hitInt > pdef ? (hitInt - 1 - pdef) / hitInt : 0;
  const baseInj = Math.max(0, hitInt - pdef);
  const meanInternalInjury = probTrigger * baseInj * (hasWeapon ? 1 : unarmedInternalInjuryProb);

  return { meanHit, maxHit, meanInternalInjury };
}

function equipHeavyEndgameArmor(state) {
  const gear = {
    clothes: 'item_armor_gold_scale',
    vest: 'item_vest_bronze_mirror',
    accessory: 'item_acc_hanyu_amulet',
    shoes: 'item_shoes_zhenyue_boots',
    belt: 'item_belt_rhino_girdle',
    cloak: 'item_cloak_xuanyu_cloak',
    rod: 'item_rod_frost_jade',
  };
  for (const [slot, itemId] of Object.entries(gear)) {
    state.inventory.push({ itemId, quantity: 1 });
    state.player.equippedGear[slot] = itemId;
  }
}

function equipLightEndgameArmor(state) {
  const gear = {
    clothes: 'item_armor_liuyun_raiment',
    vest: 'item_vest_frost_silk',
    accessory: 'item_acc_hanyu_amulet',
    shoes: 'item_shoes_tayun_boots',
    belt: 'item_belt_rhino_girdle',
    cloak: 'item_cloak_xuanyu_cloak',
    rod: 'item_rod_frost_jade',
  };
  for (const [slot, itemId] of Object.entries(gear)) {
    state.inventory.push({ itemId, quantity: 1 });
    state.player.equippedGear[slot] = itemId;
  }
}

function equipMidArmor(state) {
  const gear = {
    clothes: 'item_armor_chain_shirt',
    vest: 'item_vest_cotton_armor',
    accessory: 'item_acc_jade_pendant',
    shoes: 'item_shoes_deerskin_boots',
    belt: 'item_belt_studded_girdle',
    cloak: 'item_cloak_wolf_mantle',
  };
  for (const [slot, itemId] of Object.entries(gear)) {
    state.inventory.push({ itemId, quantity: 1 });
    state.player.equippedGear[slot] = itemId;
  }
}

function equipEarlyArmor(state) {
  const gear = {
    clothes: 'item_qingchou_robe',
    vest: 'item_cotton_vest',
    shoes: 'item_cloth_shoes',
    belt: 'item_leather_belt',
  };
  for (const [slot, itemId] of Object.entries(gear)) {
    state.inventory.push({ itemId, quantity: 1 });
    state.player.equippedGear[slot] = itemId;
  }
}

function attachCustomWeapon(state, weaponType, atk) {
  state.player.customWeapon = {
    id: CUSTOM_WEAPON_ITEM_ID,
    weaponType,
    baseName: '试锋兵',
    prefixIndex: 47,
    prefixName: '无极',
    infixKind: 'zhuixing',
    infixName: '追星',
    infixValue: 12,
    suffixStat: 'agi',
    suffixValue: 4,
    atk,
    reforgeCount: 3,
  };
  state.inventory.push({ itemId: CUSTOM_WEAPON_ITEM_ID, quantity: 1 });
  state.player.equippedGear.weapon = CUSTOM_WEAPON_ITEM_ID;
}

function buildPlayer(reg, cfg, seed) {
  const state = createNewGame(
    {
      name: cfg.label,
      gender: cfg.gender ?? 0,
      innate: cfg.innate,
      seed,
    },
    reg,
  );
  state.player.age = cfg.age ?? 28;
  state.player.exp = cfg.exp ?? 1_600_000;
  state.player.maxfp = cfg.maxfp ?? 5600;
  state.player.fp = state.player.maxfp;
  state.player.fpPlus = cfg.fpPlus ?? 120;
  state.player.sectId = cfg.sectId;

  const basicLv = cfg.basicLv ?? 250;
  const specLv = cfg.specLv ?? 245;

  state.player.skills['basic_force'] = { level: basicLv, progress: 0 };
  state.player.skills['basic_unarmed'] = { level: basicLv, progress: 0 };
  state.player.skills['basic_dodge'] = { level: basicLv, progress: 0 };
  state.player.skills['basic_parry'] = { level: basicLv, progress: 0 };
  if (cfg.basicWeapon) {
    state.player.skills[cfg.basicWeapon] = { level: basicLv, progress: 0 };
  }
  if (cfg.unarmedSkill) {
    state.player.skills[cfg.unarmedSkill] = { level: specLv, progress: 0 };
  }
  if (cfg.weaponSkill) {
    state.player.skills[cfg.weaponSkill] = { level: specLv, progress: 0 };
  }
  state.player.skills[cfg.dodgeSkill] = { level: specLv, progress: 0 };
  state.player.skills[cfg.forceSkill] = { level: specLv, progress: 0 };
  for (const extraSkill of cfg.extraSkills ?? []) {
    state.player.skills[extraSkill.id] = { level: extraSkill.level, progress: 0 };
  }

  // [V100-WC-D1-03] Strictly enforce engine legal skill-level EXP gate on every non-knowledge skill
  for (const [skillId, learned] of Object.entries(state.player.skills)) {
    const skDef = reg.getSkill(skillId);
    if (!skDef || skDef.slot_category === 'knowledge' || learned.level <= 0) continue;
    const reqExp = computeExpGateForSkillLevel(learned.level - 1);
    if (state.player.exp < reqExp) {
      throw new Error(
        `Illegal buildPlayer("${cfg.label}"): skill ${skillId} lv=${learned.level} requires exp >= ${reqExp}, got exp=${state.player.exp}`,
      );
    }
  }
  for (const keyItem of cfg.keyItems ?? []) {
    if (!state.keyCollectibles.includes(keyItem)) {
      state.keyCollectibles.push(keyItem);
    }
  }

  if (cfg.armorTier === 'early') {
    equipEarlyArmor(state);
  } else if (cfg.armorTier === 'mid') {
    equipMidArmor(state);
  } else if (cfg.armorTier === 'light') {
    equipLightEndgameArmor(state);
  } else {
    equipHeavyEndgameArmor(state);
  }

  if (cfg.weaponType && cfg.customWeaponAtk) {
    attachCustomWeapon(state, cfg.weaponType, cfg.customWeaponAtk);
  } else if (cfg.staticWeaponId) {
    state.inventory.push({ itemId: cfg.staticWeaponId, quantity: 1 });
    state.player.equippedGear.weapon = cfg.staticWeaponId;
  }

  state.player.equippedSkills = {
    unarmed: cfg.unarmedSkill ?? 'basic_unarmed',
    weapon: cfg.weaponSkill ?? null,
    dodge: cfg.dodgeSkill,
    force: cfg.forceSkill,
    parry: cfg.weaponSkill ?? cfg.unarmedSkill ?? 'basic_parry',
    magic: null,
  };

  const d = derivePlayerStats(state.player, reg);
  state.player.fullHp = d.fullHp;
  state.player.maxhp = d.fullHp;
  state.player.hp = d.fullHp;
  return state;
}

function simulateBout(initialState, nodeId, npcId, mode, reg, options = {}) {
  let state = step(initialState, { type: 'TELEPORT', targetNodeId: nodeId }, reg).nextState;
  let startRes;
  if (options.dialogueChoice) {
    state = step(state, { type: 'TALK_NPC', npcId: options.dialogueChoice.npcId }, reg).nextState;
    for (let i = 0; i < 6 && selectDialogueTextFrame(state, reg)?.hasMoreLines; i += 1) {
      state = step(state, { type: 'ADVANCE_DIALOGUE' }, reg).nextState;
    }
    startRes = step(state, { type: 'CHOOSE_DIALOGUE', choiceId: options.dialogueChoice.choiceId }, reg);
  } else {
    startRes = step(state, { type: 'START_COMBAT', npcId, mode }, reg);
  }
  if (!startRes.accepted || !startRes.nextState.activeCombat) {
    throw new Error(`Failed to start ${mode} combat vs ${npcId}: ${startRes.rejectReason ?? 'unknown'}`);
  }
  state = startRes.nextState;

  let rounds = 0;
  let totalPlayerDamage = 0;
  let playerTurns = 0;
  let endedResult = null;
  let anomaly = null;
  // [W1C-E1-02] Allow 3x max_rounds_draw steps so consumes_turn:false buffs never starve round termination
  const maxSteps = Math.max(600, reg.balance.combat.max_rounds_draw * 3);

  for (let i = 0; i < maxSteps && state.activeCombat; i += 1) {
    if (state.activeCombat.phase === 'post_combat_choice') {
      const postRes = step(state, { type: 'COMBAT_POST_CHOICE', decision: 'spare' }, reg);
      state = postRes.nextState;
      endedResult = 'victory';
      break;
    }

    const deck = selectCombatTextDeck(state, reg);
    if (!deck) break;

    if (
      options.usePotions &&
      mode === 'duel' &&
      !state.activeCombat.usedItemThisRound &&
      state.player.hp < state.player.fullHp * 0.45
    ) {
      const medEntry = state.inventory.find((it) => it.itemId === 'item_med_shengji_paste' && it.quantity > 0);
      if (medEntry) {
        const medRes = step(state, { type: 'COMBAT_USE_ITEM', itemId: medEntry.itemId }, reg);
        state = medRes.nextState;
      }
    }

    const readySpecial = deck.specials.find((sp) => sp.enabled);
    const cmd = readySpecial
      ? { type: 'COMBAT_SPECIAL', activeId: readySpecial.activeId }
      : { type: 'COMBAT_ATTACK' };

    const preEnemyHp = state.activeCombat.enemyHp;
    const res = step(state, cmd, reg);
    if (!res.accepted) {
      const fallback = step(state, { type: 'COMBAT_ATTACK' }, reg);
      state = fallback.nextState;
    } else {
      state = res.nextState;
    }

    if (!res.accepted || cmd.type === 'COMBAT_ATTACK' || (readySpecial && readySpecial.costTag !== '·免')) {
      rounds += 1;
      playerTurns += 1;
    }

    const postEnemyHp = state.activeCombat ? state.activeCombat.enemyHp : 0;
    const dealt = Math.max(0, preEnemyHp - postEnemyHp);
    totalPlayerDamage += dealt;

    if (
      Number.isNaN(state.player.hp) ||
      Number.isNaN(state.player.maxhp) ||
      state.player.hp < 0 ||
      (state.activeCombat && (Number.isNaN(state.activeCombat.enemyHp) || state.activeCombat.enemyHp < 0))
    ) {
      anomaly = `NaN or negative HP detected at round ${rounds} vs ${npcId}`;
      break;
    }

    for (const ev of res.events) {
      if (ev.type === 'COMBAT_ENDED') {
        endedResult = ev.result;
      }
    }
  }

  // [W1C-E1-02] Explicit non-termination anomaly detection for Gate-M6 zero-blindspot safety
  if (!anomaly && (state.activeCombat !== null || endedResult === null)) {
    anomaly = `Bout exceeded maxSteps (${maxSteps}) without terminating vs ${npcId} (rounds=${rounds}, endedResult=${String(endedResult)})`;
  }

  const isDraw = endedResult === 'fled' && rounds >= reg.balance.combat.max_rounds_draw - 2;
  const won = endedResult === 'spar_win' || endedResult === 'victory';
  return {
    won,
    isDraw,
    rounds,
    playerTurns: Math.max(1, playerTurns),
    totalPlayerDamage,
    dps: totalPlayerDamage / Math.max(1, playerTurns),
    anomaly,
  };
}

function simulateAutoBout(initialState, nodeId, npcId, mode, freeActionMode, reg) {
  let state = step(initialState, { type: 'SET_CONFIG', patch: { combatFreeActionMode: freeActionMode } }, reg).nextState;
  state = step(state, { type: 'TELEPORT', targetNodeId: nodeId }, reg).nextState;
  const startRes = step(state, { type: 'START_COMBAT', npcId, mode }, reg);
  if (!startRes.accepted) {
    throw new Error(`Failed to start auto ${mode} (${freeActionMode}) vs ${npcId}: ${startRes.rejectReason ?? 'unknown'}`);
  }
  state = startRes.nextState;

  let rounds = 0;
  let endedResult = null;
  let anomaly = null;
  let softPauseEvents = 0;
  let inhaleCount = 0;
  let freeInRound = 0;
  let lastRoundSeen = state.activeCombat?.round ?? 1;
  let minFpObserved = state.player.fp;
  const startMaxFp = Math.max(1, state.player.maxfp);
  const maxSteps = Math.max(800, reg.balance.combat.max_rounds_draw * 5);

  for (let i = 0; i < maxSteps && state.activeCombat; i += 1) {
    if (state.activeCombat.phase === 'post_combat_choice') {
      const postRes = step(state, { type: 'COMBAT_POST_CHOICE', decision: 'spare' }, reg);
      state = postRes.nextState;
      endedResult = 'victory';
      break;
    }

    const preRound = state.activeCombat.round;
    if (preRound !== lastRoundSeen) {
      freeInRound = 0;
      lastRoundSeen = preRound;
    }
    let res = step(state, { type: 'COMBAT_AUTO_TURN' }, reg);
    if (!res.accepted) {
      if (mode === 'spar') {
        anomaly = `Illegal soft_pause in spar (${freeActionMode}) at round ${preRound} vs ${npcId}: ${res.rejectReason ?? ''}`;
        break;
      }
      // Legal duel soft_pause deterministic handoff (Spec v1.1 §4.7.2 / V111-SPEC-ENG-P2-03)
      softPauseEvents += 1;
      const medEntry = state.inventory.find((it) => it.itemId === 'item_med_shengji_paste' && it.quantity > 0);
      if (medEntry && !state.activeCombat.usedItemThisRound) {
        const medRes = step(state, { type: 'COMBAT_USE_ITEM', itemId: medEntry.itemId }, reg);
        if (medRes.accepted) {
          state = medRes.nextState;
          continue;
        }
      }
      // Deterministic turn progression (COMBAT_ATTACK always legal even when stunned -> guaranteed termination)
      res = step(state, { type: 'COMBAT_ATTACK' }, reg);
    }

    state = res.nextState;
    if (state.player.fp < minFpObserved) minFpObserved = state.player.fp;
    if (res.events.some((ev) => ev.type === 'STAT_CHANGED' && ev.summary.startsWith('吸气回复气血'))) {
      inhaleCount += 1;
    }
    if (!state.activeCombat || state.activeCombat.round > preRound || state.activeCombat.phase === 'post_combat_choice') {
      rounds += 1;
      freeInRound = 0;
      lastRoundSeen = state.activeCombat?.round ?? preRound + 1;
    } else {
      freeInRound += 1;
      if (freeInRound >= 5) {
        anomaly = `Auto-AI exceeded 4 free actions in round ${preRound} (${freeActionMode}) vs ${npcId}`;
        break;
      }
    }

    if (
      Number.isNaN(state.player.hp) ||
      Number.isNaN(state.player.maxhp) ||
      state.player.hp < 0 ||
      (state.activeCombat && (Number.isNaN(state.activeCombat.enemyHp) || state.activeCombat.enemyHp < 0))
    ) {
      anomaly = `Auto-AI NaN or negative HP at round ${rounds} vs ${npcId}`;
      break;
    }

    for (const ev of res.events) {
      if (ev.type === 'COMBAT_ENDED') endedResult = ev.result;
    }
  }

  if (!anomaly && (state.activeCombat !== null || endedResult === null)) {
    anomaly = `Auto-AI bout exceeded maxSteps (${maxSteps}) vs ${npcId} (rounds=${rounds}, endedResult=${String(endedResult)})`;
  }

  const isDraw = endedResult === 'fled' && rounds >= reg.balance.combat.max_rounds_draw - 2;
  const won = endedResult === 'spar_win' || endedResult === 'victory';
  return {
    won,
    isDraw,
    rounds,
    softPauseEvents,
    inhaleCount,
    minFpRatio: minFpObserved / startMaxFp,
    anomaly,
  };
}

function main() {
  const reg = loadWorldRegistry();
  const failures = [];
  let totalSimulatedBouts = 0;
  let totalDraws = 0;
  let totalAnomalies = 0;

  console.log('=== Wuxia-MUD v1.0.0 Automated Balance Gate (Gate-M4 / Gate-M5 / Gate-M6) ===');
  console.log(
    `Loaded wuxia-world: nodes=${reg.nodes.length}, npcs=${reg.npcs.length}, skills=${reg.skills.length}, items=${reg.items.length}`,
  );

  // ============================================================================
  // GATE-M4A: Closed-Form Defense Ratio & Anti-Stall / Anti-Oneshot Invariants
  // ============================================================================
  const refBoss = reg.getNpc('npc_p3_guixu_shadow');
  const bossSkill = reg.getSkill('skill_xuanzhen_liangyi_sword');
  const heavyState = buildPlayer(
    reg,
    {
      label: '重甲标尺',
      sectId: 'sect_bagua',
      innate: { str: 24, agi: 18, int: 18, bon: 20 },
      basicWeapon: 'basic_blade',
      weaponSkill: 'skill_bagua_kaishan_blade',
      dodgeSkill: 'skill_bagua_tagang_step',
      forceSkill: 'skill_bagua_zhenyue_force',
      weaponType: 'blade',
      customWeaponAtk: 130,
      armorTier: 'heavy',
    },
    4001,
  );
  const heavyDerived = derivePlayerStats(heavyState.player, reg);
  const lightState = buildPlayer(
    reg,
    {
      label: '轻灵标尺',
      sectId: 'sect_huajian',
      gender: 1,
      innate: { str: 16, agi: 26, int: 20, bon: 18 },
      basicWeapon: 'basic_whip',
      weaponSkill: 'skill_huajian_liuxia_whip',
      dodgeSkill: 'skill_huajian_jingdie_step',
      forceSkill: 'skill_huajian_fanghua_force',
      weaponType: 'whip',
      customWeaponAtk: 130,
      armorTier: 'light',
    },
    4002,
  );
  const lightDerived = derivePlayerStats(lightState.player, reg);

  const strikeVsHeavy = computeClosedFormStrikeMetrics({
    attackerAtk: refBoss.combat_stats.atk,
    attackerStr: refBoss.combat_stats.str,
    attackerFp: refBoss.combat_stats.fp,
    attackerFpPlus: refBoss.combat_stats.fp_plus,
    hasWeapon: true,
    kfDamage: bossSkill.combat_modifiers.kf_damage,
    kfForce: bossSkill.combat_modifiers.kf_force,
    targetPdef: heavyDerived.pdef,
    targetFpPlus: heavyState.player.fpPlus,
    weaponFpDivisor: reg.balance.combat.weapon_fp_divisor,
    unarmedInternalInjuryProb: reg.balance.combat.unarmed_internal_injury_prob,
  });

  const rhoHeavy = heavyDerived.pdef / strikeVsHeavy.meanHit;
  const rhoLight = lightDerived.pdef / strikeVsHeavy.meanHit;
  const buffedPdef = heavyDerived.pdef + 35;
  const maxHitCap = 0.92 * strikeVsHeavy.maxHit;
  const injPct = strikeVsHeavy.meanInternalInjury / heavyDerived.fullHp;

  console.log(
    `[Gate-M4 Closed-Form] heavyPdef=${heavyDerived.pdef}, lightPdef=${lightDerived.pdef}, bossMeanHit=${strikeVsHeavy.meanHit.toFixed(1)}, bossMaxHit=${strikeVsHeavy.maxHit.toFixed(1)}, rhoHeavy=${rhoHeavy.toFixed(3)}, rhoLight=${rhoLight.toFixed(3)}, buffedPdef=${buffedPdef} <= ${maxHitCap.toFixed(1)}, meanInj/fullHp=${(injPct * 100).toFixed(2)}%`,
  );

  if (heavyDerived.pdef > 165) {
    failures.push(`Gate-M2 heavy armor pdef cap exceeded: ${heavyDerived.pdef} > 165`);
  }
  if (rhoHeavy < 0.48 || rhoHeavy > 0.92) {
    failures.push(`Gate-M4 rhoHeavy out of [0.48, 0.92]: got ${rhoHeavy.toFixed(3)}`);
  }
  if (rhoLight < 0.35 || rhoLight > 0.75) {
    failures.push(`Gate-M4 rhoLight out of [0.35, 0.75]: got ${rhoLight.toFixed(3)}`);
  }
  if (buffedPdef > maxHitCap) {
    failures.push(`Gate-M4 anti-stall failed: pdef+35 (${buffedPdef}) > 0.92*MaxHit (${maxHitCap.toFixed(1)})`);
  }
  if (injPct > 0.18) {
    failures.push(`Gate-M4 anti-oneshot failed: meanInj/fullHp (${(injPct * 100).toFixed(2)}%) > 18%`);
  }

  // ============================================================================
  // GATE-M4B: 6 Great Sects + Free Practitioner Same-Tier DPS Symmetry (<= ±18%)
  // ============================================================================
  const archetypes = [
    {
      label: '玄真观·两仪玄剑',
      sectId: 'sect_xuanzhen',
      innate: { str: 18, agi: 20, int: 22, bon: 20 },
      basicWeapon: 'basic_sword',
      weaponSkill: 'skill_xuanzhen_liangyi_sword',
      unarmedSkill: 'skill_xuanzhen_liangyi_fist',
      dodgeSkill: 'skill_xuanzhen_tayun_step',
      forceSkill: 'skill_xuanzhen_liangyi_force',
      weaponType: 'sword',
      customWeaponAtk: 130,
      armorTier: 'heavy',
    },
    {
      label: '八卦门·开山劈风刀',
      sectId: 'sect_bagua',
      innate: { str: 24, agi: 18, int: 18, bon: 20 },
      basicWeapon: 'basic_blade',
      weaponSkill: 'skill_bagua_kaishan_blade',
      unarmedSkill: 'skill_bagua_dingyue_palm',
      dodgeSkill: 'skill_bagua_tagang_step',
      forceSkill: 'skill_bagua_zhenyue_force',
      weaponType: 'blade',
      customWeaponAtk: 130,
      armorTier: 'heavy',
    },
    {
      label: '凌雪剑派·寒梅剑法',
      sectId: 'sect_lingxue',
      innate: { str: 18, agi: 24, int: 18, bon: 20 },
      basicWeapon: 'basic_sword',
      weaponSkill: 'skill_lingxue_hanmei_sword',
      unarmedSkill: 'skill_lingxue_shuofeng_claw',
      dodgeSkill: 'skill_lingxue_jinghong_step',
      forceSkill: 'skill_lingxue_hanyu_force',
      weaponType: 'sword',
      customWeaponAtk: 130,
      armorTier: 'light',
      keyItems: ['key_p2_hanmei_jade_slip'],
    },
    {
      label: '花间阁·流霞长鞭',
      sectId: 'sect_huajian',
      gender: 1,
      innate: { str: 18, agi: 24, int: 20, bon: 18 },
      basicWeapon: 'basic_whip',
      weaponSkill: 'skill_huajian_liuxia_whip',
      unarmedSkill: 'skill_huajian_zhemei_hand',
      dodgeSkill: 'skill_huajian_jingdie_step',
      forceSkill: 'skill_huajian_fanghua_force',
      weaponType: 'whip',
      customWeaponAtk: 130,
      armorTier: 'light',
    },
    {
      label: '赤莲教·疾风铁杖法',
      sectId: 'sect_chilian',
      innate: { str: 24, agi: 18, int: 18, bon: 20 },
      basicWeapon: 'basic_staff',
      weaponSkill: 'skill_chilian_jifeng_staff',
      unarmedSkill: 'skill_chilian_pozhen_fist',
      dodgeSkill: 'skill_chilian_yunhe_step',
      forceSkill: 'skill_chilian_huyuan_force',
      extraSkills: [{ id: 'skill_chilian_xiayi_lore', level: 200 }],
      weaponType: 'staff',
      customWeaponAtk: 130,
      armorTier: 'heavy',
    },
    {
      label: '玄影门·断潮快刀',
      sectId: 'sect_xuanying',
      innate: { str: 20, agi: 24, int: 18, bon: 18 },
      basicWeapon: 'basic_blade',
      weaponSkill: 'skill_xuanying_duanchao_blade',
      unarmedSkill: 'skill_xuanying_wuding_fist',
      dodgeSkill: 'skill_xuanying_mizong_step',
      forceSkill: 'skill_xuanying_cangming_force',
      weaponType: 'blade',
      customWeaponAtk: 130,
      armorTier: 'light',
    },
    {
      label: '逍遥散人·惊澜断潮刀',
      sectId: 'sect_xiaoyao',
      innate: { str: 20, agi: 20, int: 22, bon: 18 },
      basicWeapon: 'basic_blade',
      weaponSkill: 'skill_xiaoyao_jinglan_blade',
      unarmedSkill: 'skill_xiaoyao_pojun_fist',
      dodgeSkill: 'skill_xiaoyao_liufeng_step',
      forceSkill: 'skill_xiaoyao_yangyuan_force',
      weaponType: 'blade',
      customWeaponAtk: 130,
      armorTier: 'heavy',
    },
  ];

  const DPS_SEEDS = 32;
  const archetypeResults = [];
  for (let aIdx = 0; aIdx < archetypes.length; aIdx += 1) {
    const arch = archetypes[aIdx];
    let dpsSum = 0;
    let winCount = 0;
    let roundsSum = 0;
    for (let s = 0; s < DPS_SEEDS; s += 1) {
      const playerState = buildPlayer(reg, arch, 10_000 + aIdx * 100 + s);
      const res = simulateBout(playerState, 'anping_inn', 'npc_p2_lone_hero_chu', 'spar', reg);
      totalSimulatedBouts += 1;
      if (res.isDraw) totalDraws += 1;
      if (res.anomaly) {
        totalAnomalies += 1;
        failures.push(res.anomaly);
      }
      dpsSum += res.dps;
      roundsSum += res.rounds;
      if (res.won) winCount += 1;
    }
    archetypeResults.push({
      label: arch.label,
      avgDps: dpsSum / DPS_SEEDS,
      avgRounds: roundsSum / DPS_SEEDS,
      winRate: winCount / DPS_SEEDS,
    });
  }

  const sortedDps = [...archetypeResults].map((r) => r.avgDps).sort((a, b) => a - b);
  const medianDps = sortedDps[Math.floor(sortedDps.length / 2)];
  console.log(`[Gate-M4 7-Archetype DPS vs 楚寒江] medianDPS=${medianDps.toFixed(1)}`);
  for (const r of archetypeResults) {
    const devPct = ((r.avgDps - medianDps) / medianDps) * 100;
    console.log(
      `  - ${r.label}: avgDPS=${r.avgDps.toFixed(1)} (${devPct >= 0 ? '+' : ''}${devPct.toFixed(1)}%), winRate=${(r.winRate * 100).toFixed(0)}%, avgRounds=${r.avgRounds.toFixed(1)}`,
    );
    if (Math.abs(devPct) > 18) {
      failures.push(`Gate-M4 DPS spread violation on ${r.label}: ${devPct.toFixed(1)}% exceeds ±18%`);
    }
  }

  // ============================================================================
  // GATE-M5A: Pack 3 Act-2 Sect Trials & Sword Furnace Four-Weapon Trial
  // ============================================================================
  const pack3Trials = [
    {
      nodeId: 'huajian_path',
      npcId: 'npc_p3_huajian_qingmo',
      name: '侍墨清墨(花间试手)',
      cfg: {
        label: '花间试手弟子',
        gender: 1,
        sectId: 'sect_huajian',
        innate: { str: 18, agi: 22, int: 20, bon: 20 },
        age: 17,
        exp: 25_000,
        basicLv: 55,
        specLv: 50,
        maxfp: 600,
        fpPlus: 20,
        basicWeapon: 'basic_blade',
        weaponSkill: 'skill_huajian_qingliu_blade',
        unarmedSkill: 'skill_huajian_zhemei_hand',
        dodgeSkill: 'skill_huajian_jingdie_step',
        forceSkill: 'skill_huajian_fanghua_force',
        staticWeaponId: 'item_steel_blade',
        armorTier: 'early',
      },
    },
    {
      nodeId: 'chilian_post',
      npcId: 'npc_p3_chilian_bully',
      name: '伪冒恶霸(赤莲试炼)',
      cfg: {
        label: '赤莲试炼弟子',
        sectId: 'sect_chilian',
        innate: { str: 22, agi: 18, int: 18, bon: 22 },
        age: 17,
        exp: 25_000,
        basicLv: 55,
        specLv: 50,
        maxfp: 600,
        fpPlus: 20,
        basicWeapon: 'basic_staff',
        weaponSkill: 'skill_chilian_jifeng_staff',
        unarmedSkill: 'skill_chilian_pozhen_fist',
        dodgeSkill: 'skill_chilian_yunhe_step',
        forceSkill: 'skill_chilian_huyuan_force',
        staticWeaponId: 'item_oak_staff',
        armorTier: 'early',
      },
    },
    {
      nodeId: 'xuanying_ferry',
      npcId: 'npc_p3_xuanying_pirate',
      name: '海寇暗哨(玄影试炼)',
      cfg: {
        label: '玄影试炼弟子',
        sectId: 'sect_xuanying',
        innate: { str: 20, agi: 24, int: 18, bon: 18 },
        age: 17,
        exp: 25_000,
        basicLv: 55,
        specLv: 50,
        maxfp: 600,
        fpPlus: 20,
        unarmedSkill: 'skill_xuanying_wuding_fist',
        dodgeSkill: 'skill_xuanying_mizong_step',
        forceSkill: 'skill_xuanying_cangming_force',
        armorTier: 'early',
      },
    },
  ];

  console.log('[Gate-M5 Pack 3 Act-2 Trials]');
  for (let tIdx = 0; tIdx < pack3Trials.length; tIdx += 1) {
    const tr = pack3Trials[tIdx];
    let wins = 0;
    let roundsSum = 0;
    const BOUTS = 10;
    for (let s = 0; s < BOUTS; s += 1) {
      const ps = buildPlayer(reg, tr.cfg, 15_000 + tIdx * 100 + s);
      const res = simulateBout(ps, tr.nodeId, tr.npcId, 'spar', reg);
      totalSimulatedBouts += 1;
      if (res.isDraw) totalDraws += 1;
      if (res.anomaly) {
        totalAnomalies += 1;
        failures.push(res.anomaly);
      }
      if (res.won) wins += 1;
      roundsSum += res.rounds;
    }
    const winRate = wins / BOUTS;
    const avgRounds = roundsSum / BOUTS;
    console.log(`  - ${tr.name}: winRate=${(winRate * 100).toFixed(0)}%, avgRounds=${avgRounds.toFixed(1)}`);
    if (winRate < 0.5) {
      failures.push(`Gate-M5 Trial ${tr.name} winRate ${(winRate * 100).toFixed(0)}% < 50%`);
    }
  }

  // [V100-WC-D1-03] Jianlu Four-Weapon Trial (沈青霜) tested across ALL 7 archetypes at legal exp=150k (lv 114)
  const midWeaponByType = {
    sword: 'item_weapon_hanmei_sword',
    blade: 'item_weapon_zhenyuan_blade',
    whip: 'item_weapon_silver_whip',
    staff: 'item_weapon_panlong_staff',
  };
  console.log('[Gate-M5 Jianlu Trial 沈青霜 Across All 7 Archetypes (Legal exp=150k / lv114)]');
  for (let aIdx = 0; aIdx < archetypes.length; aIdx += 1) {
    const arch = archetypes[aIdx];
    let wins = 0;
    let roundsSum = 0;
    const BOUTS = 12;
    for (let s = 0; s < BOUTS; s += 1) {
      const ps = buildPlayer(
        reg,
        {
          ...arch,
          age: 20,
          exp: 150_000,
          basicLv: 114,
          specLv: 110,
          maxfp: 1450,
          fpPlus: 34,
          customWeaponAtk: null,
          staticWeaponId: midWeaponByType[arch.weaponType],
          armorTier: 'mid',
          extraSkills: arch.extraSkills?.map((ex) => ({ id: ex.id, level: Math.min(ex.level, 100) })),
        },
        17_000 + aIdx * 100 + s,
      );
      const res = simulateBout(ps, 'jianlu_gate', 'npc_p3_jianlu_shen_qingshuang', 'spar', reg);
      totalSimulatedBouts += 1;
      if (res.isDraw) totalDraws += 1;
      if (res.anomaly) {
        totalAnomalies += 1;
        failures.push(res.anomaly);
      }
      if (res.won) wins += 1;
      roundsSum += res.rounds;
    }
    const winRate = wins / BOUTS;
    const avgRounds = roundsSum / BOUTS;
    console.log(`  - ${arch.label}: winRate=${(winRate * 100).toFixed(0)}%, avgRounds=${avgRounds.toFixed(1)}`);
    if (winRate < 0.55) {
      failures.push(`Gate-M5 Jianlu Trial 沈青霜 ${arch.label} winRate ${(winRate * 100).toFixed(0)}% < 55%`);
    }
  }

  // ============================================================================
  // GATE-M5B: All 6 Sect Grandmasters Winnability (No-Item Spar, 6-Stele Path)
  // ============================================================================
  const grandmasters = [
    ['yuntai_hall', 'npc_p2_yuntai_xuanwei', '玄微真人'],
    ['zhenyuan_hall', 'npc_p2_bagua_yan_zidian', '严紫电'],
    ['hanmei_hall', 'npc_p2_lingxue_bai_chenshuang', '白沉霜'],
    ['huajian_chamber', 'npc_p3_huajian_li_qingyi', '李清漪'],
    ['chilian_hall', 'npc_p3_chilian_yu_canglan', '余沧澜'],
    ['xuanying_hall', 'npc_p3_xuanying_xie_wuying', '谢无影'],
  ];

  console.log('[Gate-M5 6-Sect Grandmasters No-Item Spar]');
  for (let gIdx = 0; gIdx < grandmasters.length; gIdx += 1) {
    const [nodeId, npcId, name] = grandmasters[gIdx];
    let wins = 0;
    let roundsSum = 0;
    const BOUTS = 10;
    for (let s = 0; s < BOUTS; s += 1) {
      const ps = buildPlayer(
        reg,
        {
          ...archetypes[s % archetypes.length],
          customWeaponAtk: 135,
        },
        20_000 + gIdx * 100 + s,
      );
      const res = simulateBout(ps, nodeId, npcId, 'spar', reg);
      totalSimulatedBouts += 1;
      if (res.isDraw) totalDraws += 1;
      if (res.anomaly) {
        totalAnomalies += 1;
        failures.push(res.anomaly);
      }
      if (res.won) wins += 1;
      roundsSum += res.rounds;
    }
    const avgRounds = roundsSum / BOUTS;
    const winRate = wins / BOUTS;
    console.log(`  - ${name} (${npcId}): winRate=${(winRate * 100).toFixed(0)}%, avgRounds=${avgRounds.toFixed(1)}`);
    if (winRate < 0.5) {
      failures.push(`Gate-M5 Grandmaster ${name} winRate ${(winRate * 100).toFixed(0)}% < 50%`);
    }
    if (avgRounds < 5 || avgRounds > 28) {
      failures.push(`Gate-M5 Grandmaster ${name} avgRounds ${avgRounds.toFixed(1)} outside [5, 28]`);
    }
  }

  // ============================================================================
  // GATE-M5C: All 6 Six-Ridge Elite Chiefs Progression Check (Legal EXP + Real Duel)
  // ============================================================================
  const ridgeChecks = [
    { nodeId: 'hanya_ridge', npcId: 'npc_p3_liuling_hanya_chief', name: '1·鸦羽寨主', exp: 220_000, basicLv: 130, specLv: 122, maxfp: 1700, fpPlus: 38, armorTier: 'mid', staticWeaponId: 'item_weapon_zhenyuan_blade', customWeaponAtk: null },
    { nodeId: 'chiyan_fort', npcId: 'npc_p3_liuling_chiyan_chief', name: '2·赤岩悍首', exp: 360_000, basicLv: 152, specLv: 144, maxfp: 2200, fpPlus: 50, armorTier: 'mid', staticWeaponId: 'item_weapon_zhenyuan_blade', customWeaponAtk: null },
    { nodeId: 'duanhun_ravine', npcId: 'npc_p3_liuling_duanhun_chief', name: '3·断魂刀魁', exp: 560_000, basicLv: 176, specLv: 168, maxfp: 2900, fpPlus: 65, armorTier: 'heavy', staticWeaponId: 'item_weapon_duanchao_blade', customWeaponAtk: null },
    { nodeId: 'tieji_slope', npcId: 'npc_p3_liuling_tieji_chief', name: '4·铁棘重锤', exp: 800_000, basicLv: 198, specLv: 190, maxfp: 3600, fpPlus: 80, armorTier: 'heavy', staticWeaponId: 'item_weapon_duanchao_blade', customWeaponAtk: null },
    { nodeId: 'shuanglang_cove', npcId: 'npc_p3_liuling_shuanglang_chief', name: '5·霜狼毒手', exp: 1_100_000, basicLv: 220, specLv: 212, maxfp: 4400, fpPlus: 96, armorTier: 'heavy', staticWeaponId: null, customWeaponAtk: 115 },
    { nodeId: 'heifeng_stronghold', npcId: 'npc_p3_liuling_heifeng_chief', name: '6·黑风总舵主', exp: 1_500_000, basicLv: 244, specLv: 236, maxfp: 5400, fpPlus: 115, armorTier: 'heavy', staticWeaponId: null, customWeaponAtk: 135 },
  ];

  console.log('[Gate-M5 All 6 Six-Ridge Elite Chiefs Real-Duel Progression Check]');
  for (let rIdx = 0; rIdx < ridgeChecks.length; rIdx += 1) {
    const rc = ridgeChecks[rIdx];
    let wins = 0;
    let roundsSum = 0;
    const BOUTS = 10;
    for (let s = 0; s < BOUTS; s += 1) {
      const ps = buildPlayer(
        reg,
        {
          label: '六岭讨匪客',
          sectId: 'sect_bagua',
          innate: { str: 22, agi: 20, int: 18, bon: 20 },
          exp: rc.exp,
          basicLv: rc.basicLv,
          specLv: rc.specLv,
          maxfp: rc.maxfp,
          fpPlus: rc.fpPlus,
          basicWeapon: 'basic_blade',
          weaponSkill: 'skill_bagua_kaishan_blade',
          unarmedSkill: 'skill_bagua_dingyue_palm',
          dodgeSkill: 'skill_bagua_tagang_step',
          forceSkill: 'skill_bagua_zhenyue_force',
          weaponType: rc.customWeaponAtk ? 'blade' : null,
          customWeaponAtk: rc.customWeaponAtk,
          staticWeaponId: rc.staticWeaponId,
          armorTier: rc.armorTier,
        },
        30_000 + rIdx * 100 + s,
      );
      ps.inventory.push({ itemId: 'item_med_shengji_paste', quantity: 2 });
      const res = simulateBout(ps, rc.nodeId, rc.npcId, 'duel', reg, { usePotions: true });
      totalSimulatedBouts += 1;
      if (res.isDraw) totalDraws += 1;
      if (res.anomaly) {
        totalAnomalies += 1;
        failures.push(res.anomaly);
      }
      if (res.won) wins += 1;
      roundsSum += res.rounds;
    }
    const avgRounds = roundsSum / BOUTS;
    const winRate = wins / BOUTS;
    console.log(`  - ${rc.name} (${rc.npcId}): winRate=${(winRate * 100).toFixed(0)}%, avgRounds=${avgRounds.toFixed(1)}`);
    if (winRate < 0.5) {
      failures.push(`Gate-M5 Ridge Chief ${rc.name} winRate ${(winRate * 100).toFixed(0)}% < 50%`);
    }
    if (avgRounds < 4 || avgRounds > 28) {
      failures.push(`Gate-M5 Ridge Chief ${rc.name} avgRounds ${avgRounds.toFixed(1)} outside [4, 28]`);
    }
  }

  // ============================================================================
  // GATE-M5D: Finale Bosses (黑衣剑尊 & 明心禅师大宗师, >=28 bouts & per-archetype >=50%)
  // ============================================================================
  const finaleBosses = [
    ['guixu_altar', 'npc_p3_guixu_shadow', '黑衣剑尊'],
    ['guixu_altar', 'npc_p3_guixu_mingxin', '明心禅师·归墟大宗师'],
  ];

  console.log('[Gate-M5 Finale Bosses (Endgame Grandmaster + Forged Weapon, 28 bouts each)]');
  for (let bIdx = 0; bIdx < finaleBosses.length; bIdx += 1) {
    const [nodeId, npcId, name] = finaleBosses[bIdx];
    let wins = 0;
    let roundsSum = 0;
    const BOUTS_PER_ARCH = 4;
    const TOTAL_BOUTS = archetypes.length * BOUTS_PER_ARCH;
    const perArchWins = new Array(archetypes.length).fill(0);

    for (let aIdx = 0; aIdx < archetypes.length; aIdx += 1) {
      for (let s = 0; s < BOUTS_PER_ARCH; s += 1) {
        const ps = buildPlayer(
          reg,
          {
            ...archetypes[aIdx],
            customWeaponAtk: 120,
          },
          40_000 + bIdx * 1000 + aIdx * 50 + s,
        );
        ps.player.morals = npcId === 'npc_p3_guixu_mingxin' ? 60 : 180;
        ps.inventory.push({ itemId: 'item_med_shengji_paste', quantity: 3 });
        const res = simulateBout(ps, nodeId, npcId, 'duel', reg, { usePotions: true });
        totalSimulatedBouts += 1;
        if (res.isDraw) totalDraws += 1;
        if (res.anomaly) {
          totalAnomalies += 1;
          failures.push(res.anomaly);
        }
        if (res.won) {
          wins += 1;
          perArchWins[aIdx] += 1;
        }
        roundsSum += res.rounds;
      }
    }

    const avgRounds = roundsSum / TOTAL_BOUTS;
    const winRate = wins / TOTAL_BOUTS;
    const minArchRate = Math.min(...perArchWins.map((w) => w / BOUTS_PER_ARCH));
    console.log(
      `  - ${name} (${npcId}): winRate=${(winRate * 100).toFixed(0)}% (minSect=${(minArchRate * 100).toFixed(0)}%), avgRounds=${avgRounds.toFixed(1)}`,
    );
    if (winRate < 0.65) {
      failures.push(`Gate-M5 Finale Boss ${name} winRate ${(winRate * 100).toFixed(0)}% < 65%`);
    }
    for (let aIdx = 0; aIdx < archetypes.length; aIdx += 1) {
      const archRate = perArchWins[aIdx] / BOUTS_PER_ARCH;
      if (archRate < 0.5) {
        failures.push(
          `Gate-M5 Finale Boss ${name} archetype ${archetypes[aIdx].label} winRate ${(archRate * 100).toFixed(0)}% < 50%`,
        );
      }
    }
    if (avgRounds < 12 || avgRounds > 40) {
      failures.push(`Gate-M5 Finale Boss ${name} avgRounds ${avgRounds.toFixed(1)} outside [12, 40]`);
    }
  }

  // ============================================================================
  // GATE-M5E (v1.0.9): Cross-Sect Maxed Grandmaster Regression vs 6 Masters & Guixu Bosses
  // ============================================================================
  const crossSectGrandmasters = [
    {
      label: '跨派满配宗师A·寒梅六剑+赤莲侠义录+嗜血劲+两仪内功',
      sectId: 'sect_lingxue',
      innate: { str: 18, agi: 24, int: 18, bon: 20 },
      basicWeapon: 'basic_sword',
      weaponSkill: 'skill_lingxue_hanmei_sword',
      unarmedSkill: 'skill_xuanzhen_liangyi_fist',
      dodgeSkill: 'skill_xuanying_mizong_step',
      forceSkill: 'skill_xuanzhen_liangyi_force',
      extraSkills: [
        { id: 'skill_chilian_xiayi_lore', level: 200 },
        { id: 'skill_xiaoyao_shixue_jin', level: 150 },
      ],
      keyItems: ['key_p2_hanmei_jade_slip'],
      weaponType: 'sword',
      customWeaponAtk: 135,
      armorTier: 'heavy',
    },
    {
      label: '跨派满配宗师B·八卦开山刀+赤莲侠义录+嗜血劲+赤莲护元功',
      sectId: 'sect_bagua',
      innate: { str: 24, agi: 20, int: 16, bon: 20 },
      basicWeapon: 'basic_blade',
      weaponSkill: 'skill_bagua_kaishan_blade',
      unarmedSkill: 'skill_bagua_dingyue_palm',
      dodgeSkill: 'skill_huajian_jingdie_step',
      forceSkill: 'skill_chilian_huyuan_force',
      extraSkills: [
        { id: 'skill_chilian_xiayi_lore', level: 200 },
        { id: 'skill_xiaoyao_shixue_jin', level: 150 },
      ],
      weaponType: 'blade',
      customWeaponAtk: 135,
      armorTier: 'heavy',
    },
    {
      label: 'v1.1.2 P3三派宗师(18余功·Lv245)',
      sectId: 'sect_lingxue',
      innate: { str: 18, agi: 24, int: 18, bon: 20 },
      basicWeapon: 'basic_sword',
      weaponSkill: 'skill_lingxue_hanmei_sword',
      unarmedSkill: 'skill_lingxue_shuofeng_claw',
      dodgeSkill: 'skill_lingxue_jinghong_step',
      forceSkill: 'skill_lingxue_hanyu_force',
      extraSkills: [
        { id: 'skill_guiyuan_force', level: 60 },
        { id: 'skill_qingfeng_sword', level: 60 },
        { id: 'skill_wuguan_changquan', level: 60 },
        { id: 'skill_wuguan_yanhui_step', level: 60 },
        { id: 'skill_lingxue_chuxue_sword', level: 160 },
        { id: 'skill_xuanzhen_liangyi_force', level: 245 },
        { id: 'skill_xuanzhen_liangyi_fist', level: 245 },
        { id: 'skill_xuanzhen_liangyi_sword', level: 245 },
        { id: 'skill_xuanzhen_tayun_step', level: 245 },
        { id: 'skill_xuanzhen_qingshuang_blade', level: 180 },
        { id: 'skill_bagua_zhenyue_force', level: 245 },
        { id: 'skill_bagua_dingyue_palm', level: 245 },
        { id: 'skill_bagua_kaishan_blade', level: 245 },
        { id: 'skill_bagua_tagang_step', level: 245 },
        { id: 'skill_xiaoyao_yangyuan_force', level: 245 },
        { id: 'skill_xiaoyao_pojun_fist', level: 245 },
        { id: 'skill_xiaoyao_jinglan_blade', level: 245 },
        { id: 'skill_xiaoyao_liufeng_step', level: 220 },
      ],
      keyItems: ['key_p2_hanmei_jade_slip'],
      weaponType: 'sword',
      customWeaponAtk: 135,
      armorTier: 'heavy',
    },
    {
      label: 'v1.1.2 P5五派32门满修@Lv255(含双被动)',
      sectId: 'sect_lingxue',
      gender: 0,
      innate: { str: 18, agi: 24, int: 18, bon: 20 },
      exp: 1_700_000,
      basicLv: 255,
      specLv: 255,
      maxfp: 6400,
      fpPlus: 120,
      basicWeapon: 'basic_sword',
      weaponSkill: 'skill_lingxue_hanmei_sword',
      unarmedSkill: 'skill_lingxue_shuofeng_claw',
      dodgeSkill: 'skill_lingxue_jinghong_step',
      forceSkill: 'skill_lingxue_hanyu_force',
      extraSkills: [
        { id: 'skill_guiyuan_force', level: 60 },
        { id: 'skill_qingfeng_sword', level: 60 },
        { id: 'skill_wuguan_changquan', level: 60 },
        { id: 'skill_wuguan_yanhui_step', level: 60 },
        { id: 'skill_lingxue_chuxue_sword', level: 160 },
        { id: 'skill_xuanzhen_liangyi_force', level: 255 },
        { id: 'skill_xuanzhen_liangyi_fist', level: 255 },
        { id: 'skill_xuanzhen_liangyi_sword', level: 255 },
        { id: 'skill_xuanzhen_tayun_step', level: 255 },
        { id: 'skill_xuanzhen_qingshuang_blade', level: 180 },
        { id: 'skill_bagua_zhenyue_force', level: 255 },
        { id: 'skill_bagua_zhuanbu_palm', level: 180 },
        { id: 'skill_bagua_dingyue_palm', level: 255 },
        { id: 'skill_bagua_kaishan_blade', level: 255 },
        { id: 'skill_bagua_tagang_step', level: 255 },
        { id: 'skill_chilian_huyuan_force', level: 255 },
        { id: 'skill_chilian_pozhen_fist', level: 255 },
        { id: 'skill_chilian_jifeng_staff', level: 255 },
        { id: 'skill_chilian_yunhe_step', level: 255 },
        { id: 'skill_xuanying_cangming_force', level: 255 },
        { id: 'skill_xuanying_wuding_fist', level: 255 },
        { id: 'skill_xuanying_duanchao_blade', level: 255 },
        { id: 'skill_xuanying_mizong_step', level: 255 },
        { id: 'skill_xiaoyao_yangyuan_force', level: 255 },
        { id: 'skill_xiaoyao_pojun_fist', level: 255 },
        { id: 'skill_xiaoyao_chisha_claw', level: 255 },
        { id: 'skill_xiaoyao_jinglan_blade', level: 255 },
        { id: 'skill_xiaoyao_liufeng_step', level: 220 },
        { id: 'skill_chilian_xiayi_lore', level: 200 },
        { id: 'skill_xiaoyao_shixue_jin', level: 150 },
      ],
      keyItems: ['key_p2_hanmei_jade_slip'],
      weaponType: 'sword',
      customWeaponAtk: 135,
      armorTier: 'heavy',
    },
  ];

  console.log('[Gate-M5E v1.0.9/v1.1.2 Cross-Sect Maxed Grandmaster Regression (4 Builds incl. P3 & P5@Lv255 vs 6 Masters + 2 Guixu Bosses)]');
  for (let cIdx = 0; cIdx < crossSectGrandmasters.length; cIdx += 1) {
    const csCfg = crossSectGrandmasters[cIdx];

    // 1) Against all 6 Sect Grandmasters (spar, 6 seeds each -> 36 bouts/build)
    let gmWins = 0;
    let gmRounds = 0;
    let gmBouts = 0;
    for (let gIdx = 0; gIdx < grandmasters.length; gIdx += 1) {
      const [nodeId, npcId] = grandmasters[gIdx];
      for (let s = 0; s < 6; s += 1) {
        const ps = buildPlayer(reg, csCfg, 50_000 + cIdx * 1000 + gIdx * 30 + s);
        const res = simulateBout(ps, nodeId, npcId, 'spar', reg);
        totalSimulatedBouts += 1;
        gmBouts += 1;
        if (res.isDraw) totalDraws += 1;
        if (res.anomaly) {
          totalAnomalies += 1;
          failures.push(res.anomaly);
        }
        if (res.won) gmWins += 1;
        gmRounds += res.rounds;
      }
    }
    const gmWinRate = gmWins / gmBouts;
    const gmAvgRounds = gmRounds / gmBouts;
    console.log(
      `  - ${csCfg.label} vs 6大掌门: winRate=${(gmWinRate * 100).toFixed(0)}%, avgRounds=${gmAvgRounds.toFixed(1)} (${gmBouts} bouts)`,
    );
    if (gmWinRate < 0.7) {
      failures.push(`Gate-M5E ${csCfg.label} vs 6-Masters winRate ${(gmWinRate * 100).toFixed(0)}% < 70%`);
    }
    if (gmAvgRounds < 4 || gmAvgRounds > 28) {
      failures.push(`Gate-M5E ${csCfg.label} vs 6-Masters avgRounds ${gmAvgRounds.toFixed(1)} outside [4, 28]`);
    }

    // 2) Against both Guixu Finale Bosses (duel, 6 seeds each -> 12 bouts/build)
    for (let bIdx = 0; bIdx < finaleBosses.length; bIdx += 1) {
      const [nodeId, npcId, bName] = finaleBosses[bIdx];
      let bWins = 0;
      let bRounds = 0;
      const BOUTS = 6;
      for (let s = 0; s < BOUTS; s += 1) {
        const ps = buildPlayer(
          reg,
          { ...csCfg, customWeaponAtk: 120 },
          55_000 + cIdx * 1000 + bIdx * 100 + s,
        );
        ps.player.morals = npcId === 'npc_p3_guixu_mingxin' ? 60 : 180;
        ps.inventory.push({ itemId: 'item_med_shengji_paste', quantity: 3 });
        const res = simulateBout(ps, nodeId, npcId, 'duel', reg, { usePotions: true });
        totalSimulatedBouts += 1;
        if (res.isDraw) totalDraws += 1;
        if (res.anomaly) {
          totalAnomalies += 1;
          failures.push(res.anomaly);
        }
        if (res.won) bWins += 1;
        bRounds += res.rounds;
      }
      const bWinRate = bWins / BOUTS;
      const bAvgRounds = bRounds / BOUTS;
      console.log(
        `  - ${csCfg.label} vs ${bName}: winRate=${(bWinRate * 100).toFixed(0)}%, avgRounds=${bAvgRounds.toFixed(1)} (${BOUTS} bouts)`,
      );
      if (bWinRate < 0.65) {
        failures.push(`Gate-M5E ${csCfg.label} vs ${bName} winRate ${(bWinRate * 100).toFixed(0)}% < 65%`);
      }
      if (bAvgRounds < 8 || bAvgRounds > 40) {
        failures.push(`Gate-M5E ${csCfg.label} vs ${bName} avgRounds ${bAvgRounds.toFixed(1)} outside [8, 40]`);
      }
    }
  }

  // ============================================================================
  // GATE-M6A (v1.1.1): COMBAT_AUTO_TURN Smart AI Full-Archetype Regression
  // Covers all 7 armed archetypes + 1 pure-unarmed archetype x (spar/duel) x (balanced/classic_free),
  // verifies draws=0, anomalies=0 (incl. freeInRound<5), win-rate floors, effective spar inhale, and armed FP preservation.
  // ============================================================================
  console.log('[Gate-M6A v1.1.1 COMBAT_AUTO_TURN Smart AI Regression (8 Archetypes incl. Pure Unarmed x Spar/Duel x Balanced/ClassicFree)]');
  const autoArchetypes = [
    ...archetypes,
    {
      label: '玄真观·两仪柔拳(纯空手)',
      sectId: 'sect_xuanzhen',
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      weaponType: null,
      basicWeapon: null,
      weaponSkill: null,
      unarmedSkill: 'skill_xuanzhen_liangyi_fist',
      dodgeSkill: 'skill_xuanzhen_tayun_step',
      forceSkill: 'skill_xuanzhen_liangyi_force',
      extraSkills: [{ id: 'skill_xiaoyao_shixue_jin', level: 120 }],
    },
  ];
  let autoBouts = 0;
  let autoWins = 0;
  let autoDraws = 0;
  let autoAnomalies = 0;
  let autoSoftPauses = 0;
  let autoSparInhales = 0;
  let autoArmedSparMinFpRatioSum = 0;
  let autoArmedSparBouts = 0;

  const autoMatrix = [
    { label: 'spar·balanced vs 楚寒江', nodeId: 'anping_inn', npcId: 'npc_p2_lone_hero_chu', mode: 'spar', freeMode: 'balanced', seeds: 4, potions: 0, atk: 130, midTier: false },
    { label: 'spar·classic_free vs 沈青霜', nodeId: 'jianlu_gate', npcId: 'npc_p3_jianlu_shen_qingshuang', mode: 'spar', freeMode: 'classic_free', seeds: 2, potions: 0, atk: null, midTier: true },
    { label: 'duel·balanced vs 黑衣剑尊', nodeId: 'guixu_altar', npcId: 'npc_p3_guixu_shadow', mode: 'duel', freeMode: 'balanced', seeds: 2, potions: 3, atk: 120, midTier: false },
    { label: 'duel·classic_free vs 明心禅师', nodeId: 'guixu_altar', npcId: 'npc_p3_guixu_mingxin', mode: 'duel', freeMode: 'classic_free', seeds: 2, potions: 3, atk: 120, midTier: false },
  ];

  for (let mIdx = 0; mIdx < autoMatrix.length; mIdx += 1) {
    const scenario = autoMatrix[mIdx];
    let scWins = 0;
    let scBouts = 0;
    let scInhales = 0;
    let scSoftPauses = 0;
    let scMinFpRatio = 1;
    for (let aIdx = 0; aIdx < autoArchetypes.length; aIdx += 1) {
      const arch = autoArchetypes[aIdx];
      for (let s = 0; s < scenario.seeds; s += 1) {
        const cfg = scenario.midTier
          ? {
              ...arch,
              age: 20,
              exp: 150_000,
              basicLv: 114,
              specLv: 110,
              maxfp: 1450,
              fpPlus: 34,
              customWeaponAtk: null,
              staticWeaponId: arch.weaponType ? midWeaponByType[arch.weaponType] : null,
              armorTier: 'mid',
              extraSkills: arch.extraSkills?.map((ex) => ({ id: ex.id, level: Math.min(ex.level, 100) })),
            }
          : {
              ...arch,
              customWeaponAtk: arch.weaponType ? scenario.atk : null,
            };
        const ps = buildPlayer(reg, cfg, 60_000 + mIdx * 1000 + aIdx * 30 + s);
        if (scenario.npcId === 'npc_p3_guixu_mingxin') ps.player.morals = 60;
        if (scenario.potions > 0) {
          ps.inventory.push({ itemId: 'item_med_shengji_paste', quantity: scenario.potions });
        }
        const res = simulateAutoBout(ps, scenario.nodeId, scenario.npcId, scenario.mode, scenario.freeMode, reg);
        totalSimulatedBouts += 1;
        autoBouts += 1;
        scBouts += 1;
        if (res.isDraw) {
          totalDraws += 1;
          autoDraws += 1;
        }
        if (res.anomaly) {
          totalAnomalies += 1;
          autoAnomalies += 1;
          failures.push(res.anomaly);
        }
        if (res.won) {
          autoWins += 1;
          scWins += 1;
        }
        autoSoftPauses += res.softPauseEvents;
        scSoftPauses += res.softPauseEvents;
        scInhales += res.inhaleCount;
        if (res.minFpRatio < scMinFpRatio) scMinFpRatio = res.minFpRatio;
        if (scenario.mode === 'spar') {
          autoSparInhales += res.inhaleCount;
          if (arch.weaponType) {
            autoArmedSparMinFpRatioSum += res.minFpRatio;
            autoArmedSparBouts += 1;
          }
        }
      }
    }
    const scWinRate = scWins / Math.max(1, scBouts);
    console.log(
      `  - ${scenario.label}: winRate=${(scWinRate * 100).toFixed(0)}% (${scWins}/${scBouts}), inhales=${scInhales}, softPauses=${scSoftPauses}, worstMinFp=${(scMinFpRatio * 100).toFixed(0)}%`,
    );
    if (scWinRate < 0.7) {
      failures.push(`Gate-M6A scenario "${scenario.label}" winRate ${(scWinRate * 100).toFixed(1)}% < 70%`);
    }
  }
  const autoWinRate = autoWins / Math.max(1, autoBouts);
  const avgSparMinFpPct = autoArmedSparBouts > 0 ? (autoArmedSparMinFpRatioSum / autoArmedSparBouts) * 100 : 0;
  console.log(
    `  [Gate-M6A Summary] bouts=${autoBouts}, winRate=${(autoWinRate * 100).toFixed(1)}%, draws=${autoDraws}, anomalies=${autoAnomalies}, sparInhales=${autoSparInhales}, avgArmedSparMinFp=${avgSparMinFpPct.toFixed(1)}%, duelSoftPauses=${autoSoftPauses}`,
  );
  if (autoDraws > 0) failures.push(`Gate-M6A detected ${autoDraws} draw(s)`);
  if (autoAnomalies > 0) failures.push(`Gate-M6A detected ${autoAnomalies} anomaly(ies)`);
  if (autoWinRate < 0.75) failures.push(`Gate-M6A aggregate winRate ${(autoWinRate * 100).toFixed(1)}% < 75%`);
  if (autoSparInhales < 1) failures.push('Gate-M6A expected >= 1 effective spar inhale across smart AI scenarios');
  if (avgSparMinFpPct < 25) failures.push(`Gate-M6A armed spar avg minFpRatio ${avgSparMinFpPct.toFixed(1)}% < 25% (FP drain regression)`);

  // ============================================================================
  // GATE-M6: Aggregate Draw Rate (< 0.5%), Zero Anomalies & Economy Solvability
  // ============================================================================
  const drawRatePct = totalSimulatedBouts > 0 ? (totalDraws / totalSimulatedBouts) * 100 : 0;
  console.log(
    `[Gate-M6 Aggregate] bouts=${totalSimulatedBouts}, draws=${totalDraws} (${drawRatePct.toFixed(2)}%), anomalies=${totalAnomalies}`,
  );
  if (totalSimulatedBouts < 100) {
    failures.push(`Gate-M6 requires >= 100 simulated bouts, got ${totalSimulatedBouts}`);
  }
  if (drawRatePct >= 0.5) {
    failures.push(`Gate-M6 draw rate ${drawRatePct.toFixed(2)}% >= 0.5%`);
  }
  if (totalAnomalies > 0) {
    failures.push(`Gate-M6 detected ${totalAnomalies} NaN/negative-HP anomalies`);
  }

  let totalLiteracyGold = 0;
  const tiers = reg.balance.economy.literacy_tuition_tiers;
  for (let lv = 0; lv < 180; lv += 1) {
    const tier = tiers.find((t) => lv < t.max_level) ?? tiers[tiers.length - 1];
    totalLiteracyGold += tier.gold_cost;
  }
  console.log(
    `[Gate-M6 Economy] literacy 0->180 total gold=${totalLiteracyGold} (tuition_mode=${reg.balance.economy.tuition_mode})`,
  );
  if (totalLiteracyGold > 250_000) {
    failures.push(`Gate-M6 literacy tuition 0->180 (${totalLiteracyGold}) exceeds 250,000 gold ceiling`);
  }

  // ============================================================================
  // GATE-M5F (v1.1.6): 4-Tier Dynamic Bounty Archetypes & 4-Tier Escort Bandits
  // Runs after Gate-M6 so original 786/0/0 aggregate stays bit-for-bit untouched.
  // ============================================================================
  console.log('[Gate-M5F v1.1.6 4-Tier Dynamic Bounty & 4-Tier Escort Bandits Real-Duel Check]');
  let m5fBouts = 0;
  let m5fDraws = 0;
  let m5fAnomalies = 0;

  const bountyTiers = [
    {
      label: '悬赏T1(1.5万)',
      exp: 15_000,
      basicLv: 36,
      specLv: 32,
      maxfp: 320,
      fpPlus: 12,
      armorTier: 'early',
      staticWeaponId: 'item_long_sword',
      customWeaponAtk: null,
      potions: 1,
    },
    {
      label: '悬赏T2(9万)',
      exp: 90_000,
      basicLv: 88,
      specLv: 78,
      maxfp: 1050,
      fpPlus: 26,
      armorTier: 'mid',
      staticWeaponId: 'item_weapon_hanmei_sword',
      customWeaponAtk: null,
      potions: 2,
    },
    {
      label: '悬赏T3(42万)',
      exp: 420_000,
      basicLv: 155,
      specLv: 145,
      maxfp: 3200,
      fpPlus: 52,
      armorTier: 'mid',
      staticWeaponId: 'item_weapon_hanmei_sword',
      customWeaponAtk: null,
      potions: 2,
    },
    {
      label: '悬赏T4(120万)',
      exp: 1_200_000,
      basicLv: 225,
      specLv: 215,
      maxfp: 5200,
      fpPlus: 92,
      armorTier: 'heavy',
      staticWeaponId: null,
      customWeaponAtk: 115,
      potions: 2,
    },
  ];
  for (let tIdx = 0; tIdx < bountyTiers.length; tIdx += 1) {
    const bt = bountyTiers[tIdx];
    let wins = 0;
    let roundsSum = 0;
    const BOUTS = 8;
    for (let s = 0; s < BOUTS; s += 1) {
      const ps = buildPlayer(
        reg,
        {
          label: bt.label,
          sectId: 'sect_xuanzhen',
          innate: { str: 20, agi: 20, int: 20, bon: 20 },
          exp: bt.exp,
          basicLv: bt.basicLv,
          specLv: bt.specLv,
          maxfp: bt.maxfp,
          fpPlus: bt.fpPlus,
          basicWeapon: 'basic_sword',
          weaponSkill: 'skill_xuanzhen_liangyi_sword',
          unarmedSkill: 'skill_xuanzhen_liangyi_fist',
          dodgeSkill: 'skill_xuanzhen_tayun_step',
          forceSkill: 'skill_xuanzhen_liangyi_force',
          weaponType: bt.customWeaponAtk ? 'sword' : null,
          customWeaponAtk: bt.customWeaponAtk,
          staticWeaponId: bt.staticWeaponId,
          armorTier: bt.armorTier,
        },
        70_000 + tIdx * 100 + s,
      );
      const isEvil = s % 2 === 1;
      ps.player.morals = isEvil ? 80 : 180;
      ps.currentNodeId = isEvil ? 'central_crossroads' : 'anping_yamen';
      for (const nid of ['anping_north_road', 'anping_market', 'central_crossroads', 'yuntai_foot', 'zhenyuan_gate']) {
        if (!ps.visitedNodeIds.includes(nid)) ps.visitedNodeIds.push(nid);
      }
      const acc = acceptBountyInPlace(ps, isEvil ? 'npc_p2_yan_jiuzhen' : 'npc_anping_chen_butou', reg);
      if (!acc.accepted || !ps.activeBounty) {
        m5fAnomalies += 1;
        failures.push(`Gate-M5F ${bt.label} failed to accept bounty: ${acc.rejectReason ?? 'unknown'}`);
        continue;
      }
      ps.inventory.push({ itemId: 'item_med_shengji_paste', quantity: bt.potions });
      const res = simulateBout(ps, ps.activeBounty.targetNodeId, ps.activeBounty.enemyId, 'duel', reg, {
        usePotions: true,
      });
      m5fBouts += 1;
      if (res.isDraw) m5fDraws += 1;
      if (res.anomaly) {
        m5fAnomalies += 1;
        failures.push(res.anomaly);
      }
      if (res.won) wins += 1;
      roundsSum += res.rounds;
    }
    const winRate = wins / BOUTS;
    const avgRounds = roundsSum / BOUTS;
    console.log(`  - ${bt.label}: winRate=${(winRate * 100).toFixed(0)}%, avgRounds=${avgRounds.toFixed(1)}`);
    if (winRate < 0.65) {
      failures.push(`Gate-M5F ${bt.label} winRate ${(winRate * 100).toFixed(0)}% < 65%`);
    }
    if (avgRounds < 5 || avgRounds > 20) {
      failures.push(`Gate-M5F ${bt.label} avgRounds ${avgRounds.toFixed(1)} outside [5, 20]`);
    }
  }

  const escortChecks = [
    {
      npcId: 'npc_p3_escort_bandit_1',
      choiceId: 'p3_escort_tier_1',
      name: '初镖·拦路山魁(宜1万)',
      exp: 16_000,
      basicLv: 52,
      specLv: 48,
      maxfp: 420,
      fpPlus: 16,
      armorTier: 'early',
      staticWeaponId: 'item_steel_blade',
      customWeaponAtk: null,
      minRounds: 5,
      maxRounds: 20,
    },
    {
      npcId: 'npc_p3_escort_bandit_2',
      choiceId: 'p3_escort_tier_2',
      name: '中镖·赤风刀魁(宜10万)',
      exp: 120_000,
      basicLv: 106,
      specLv: 102,
      maxfp: 1350,
      fpPlus: 32,
      armorTier: 'mid',
      staticWeaponId: 'item_weapon_zhenyuan_blade',
      customWeaponAtk: null,
      minRounds: 5,
      maxRounds: 20,
    },
    {
      npcId: 'npc_p3_escort_bandit_3',
      choiceId: 'p3_escort_tier_3',
      name: '重镖·寒鸦毒首(宜40万)',
      exp: 420_000,
      basicLv: 160,
      specLv: 154,
      maxfp: 2500,
      fpPlus: 58,
      armorTier: 'heavy',
      staticWeaponId: 'item_weapon_duanchao_blade',
      customWeaponAtk: null,
      minRounds: 5,
      maxRounds: 20,
    },
    {
      npcId: 'npc_p3_escort_bandit_4',
      choiceId: 'p3_escort_tier_4',
      name: '大镖·沧溟总魁(宜100万)',
      exp: 1_050_000,
      basicLv: 218,
      specLv: 210,
      maxfp: 4800,
      fpPlus: 96,
      armorTier: 'heavy',
      staticWeaponId: null,
      customWeaponAtk: 120,
      minRounds: 5,
      maxRounds: 20,
    },
    {
      npcId: 'npc_p3_escort_bandit_4',
      choiceId: 'p3_escort_tier_4',
      name: '满级235.8万 vs 大镖·沧溟总魁',
      exp: 2_358_000,
      basicLv: 245,
      specLv: 240,
      maxfp: 5600,
      fpPlus: 115,
      armorTier: 'heavy',
      staticWeaponId: null,
      customWeaponAtk: 130,
      minRounds: 6,
      maxRounds: 20,
    },
  ];
  for (let eIdx = 0; eIdx < escortChecks.length; eIdx += 1) {
    const ec = escortChecks[eIdx];
    let wins = 0;
    let roundsSum = 0;
    const BOUTS = 12;
    for (let s = 0; s < BOUTS; s += 1) {
      const arch = archetypes[s % archetypes.length];
      const ps = buildPlayer(
        reg,
        {
          ...arch,
          label: ec.name,
          exp: ec.exp,
          basicLv: ec.basicLv,
          specLv: ec.specLv,
          maxfp: ec.maxfp,
          fpPlus: ec.fpPlus,
          customWeaponAtk: ec.customWeaponAtk,
          staticWeaponId: ec.customWeaponAtk ? null : (ec.staticWeaponId ? midWeaponByType[arch.weaponType] : null),
          armorTier: ec.armorTier,
          extraSkills: arch.extraSkills?.map((ex) => ({ id: ex.id, level: Math.min(ex.level, ec.specLv) })),
        },
        75_000 + eIdx * 100 + s,
      );
      ps.inventory.push({ itemId: 'item_med_shengji_paste', quantity: 2 });
      const res = simulateBout(ps, 'central_crossroads', ec.npcId, 'duel', reg, {
        usePotions: true,
        dialogueChoice: { npcId: 'npc_p2_shen_shaoyou', choiceId: ec.choiceId },
      });
      m5fBouts += 1;
      if (res.isDraw) m5fDraws += 1;
      if (res.anomaly) {
        m5fAnomalies += 1;
        failures.push(res.anomaly);
      }
      if (res.won) wins += 1;
      roundsSum += res.rounds;
    }
    const winRate = wins / BOUTS;
    const avgRounds = roundsSum / BOUTS;
    console.log(`  - ${ec.name}: winRate=${(winRate * 100).toFixed(0)}%, avgRounds=${avgRounds.toFixed(1)}`);
    if (winRate < 0.65) {
      failures.push(`Gate-M5F ${ec.name} winRate ${(winRate * 100).toFixed(0)}% < 65%`);
    }
    if (avgRounds < ec.minRounds || avgRounds > ec.maxRounds) {
      failures.push(
        `Gate-M5F ${ec.name} avgRounds ${avgRounds.toFixed(1)} outside [${ec.minRounds}, ${ec.maxRounds}]`,
      );
    }
  }
  console.log(`  [Gate-M5F Summary] bouts=${m5fBouts}, draws=${m5fDraws}, anomalies=${m5fAnomalies}`);
  if (m5fDraws > 0) failures.push(`Gate-M5F detected ${m5fDraws} draw(s)`);
  if (m5fAnomalies > 0) failures.push(`Gate-M5F detected ${m5fAnomalies} anomaly(ies)`);

  if (failures.length > 0) {
    console.error(`[BALANCE-GATE-FAIL] ${failures.length} failure(s):`);
    for (const f of failures) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }

  console.log('[BALANCE-GATE-OK] Gate-M4 / Gate-M5 / Gate-M5F / Gate-M6 all passed!');
}

main();
