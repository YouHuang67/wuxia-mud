import type { ContentRegistry } from '@wuxia/content-schema';
import { buildPostCombatChoiceBlock } from './combat.js';
import {
  compareValues,
  evaluateCondition,
  explainConditions,
  formatUnmetReason,
} from './conditions.js';
import {
  CROWD_FOLD_THRESHOLD,
  classifyNpcRoleGroup,
  formatAsciiMapBlock,
  formatRoomHeaderBlock,
  getVisibleNodeExits,
  getVisibleNodeNpcs,
} from './formatter.js';
import {
  computeFaceLevel,
  computeSingleSkillRealmIndex,
  computeSkillUpgradeThreshold,
  formatCompactNumber,
  formatShichen,
  MORALS_MIDLINE,
} from './formulas.js';
import type {
  ActionCostTag,
  CharacterTextSheetVM,
  CombatTextDeckVM,
  ConfirmSpec,
  CycleOptionItem,
  DialogueChoiceVM,
  DialogueTextVM,
  FlyAnchorTextItem,
  InventoryTextVM,
  JournalTextVM,
  NpcTextVM,
  RoomQuickExitItem,
  RoomQuickNpcItem,
  RoomQuickSummaryVM,
  SceneTextVM,
  SectAffinityHint,
  SkillTextItem,
  StatusHeaderVM,
  TextBlock,
} from './protocol-types.js';
import type { GameState, InnateStats, SkillSlotKey } from './state-types.js';
import { genderCodeToLabel, isNpcKilled } from './state-utils.js';
import { deriveNpcCombatProfile, derivePlayerStats } from './stats.js';

export function selectStatusHeader(state: GameState, reg: ContentRegistry): StatusHeaderVM {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const node = reg.getNode(state.currentNodeId);
  const locationText = node?.name ?? state.currentNodeId;
  const timeText = formatShichen(state.virtualTimeSec);
  const realmText = d.realmTitle;

  const showMp = p.maxmp > 0 || d.fullMp > 0;
  const compactMode = showMp || p.maxhp >= 10000 || p.maxfp >= 10000 || p.maxmp >= 10000;
  const injuredTag = p.maxhp < d.fullHp ? '(伤)' : '';
  const fpPlusTag = p.fpPlus > 0 ? `(+${p.fpPlus})` : '';
  const mpPlusTag = p.mpPlus > 0 ? `(+${p.mpPlus})` : '';

  const hpText = compactMode
    ? `血${formatCompactNumber(p.hp)}${injuredTag}`
    : `血${p.hp}/${p.maxhp}${injuredTag}`;
  const fpText = compactMode
    ? `内${formatCompactNumber(p.fp)}${fpPlusTag}`
    : `内${p.fp}/${p.maxfp}${fpPlusTag}`;
  const mpText = showMp
    ? `法${formatCompactNumber(p.mp)}${mpPlusTag}`
    : undefined;

  const alerts: string[] = [];
  if (p.food <= 0) {
    alerts.push('饥饿');
  } else if (d.maxFood > 0 && p.food / d.maxFood < reg.balance.cultivation.min_hunger_interrupt_ratio) {
    alerts.push('腹饥');
  }
  if (p.water <= 0) {
    alerts.push('干渴');
  } else if (d.maxWater > 0 && p.water / d.maxWater < reg.balance.cultivation.min_thirst_interrupt_ratio) {
    alerts.push('口渴');
  }
  if (p.maxhp < d.fullHp) {
    alerts.push('内伤');
  }
  if (state.overflowStash.length > 0) {
    alerts.push('暂存待取');
  }

  const vm: StatusHeaderVM = {
    locationText,
    timeText,
    realmText,
    hpText,
    fpText,
    alerts,
  };
  if (mpText !== undefined) {
    vm.mpText = mpText;
  }

  if (state.activeCombat) {
    const enemy = reg.getNpc(state.activeCombat.enemyId);
    const enemyName = enemy?.name ?? state.activeCombat.enemyId;
    const selfParts = [hpText, fpText];
    if (mpText) selfParts.push(mpText);
    const enemyCompact =
      state.activeCombat.enemyMaxHp >= 10000
        ? `血${formatCompactNumber(state.activeCombat.enemyHp)}`
        : `血${state.activeCombat.enemyHp}/${state.activeCombat.enemyMaxHp}`;
    vm.combatHeader = {
      selfLine: `己 ${selfParts.join(' ')}`,
      enemyLine: `敌(${enemyName}) ${enemyCompact}`,
    };
  }

  return vm;
}

export function formatCliStatusLine(state: GameState, reg: ContentRegistry): string {
  const h = selectStatusHeader(state, reg);
  const parts = [`【${h.locationText}】`, h.timeText, h.realmText, h.hpText, h.fpText];
  if (h.mpText) parts.push(h.mpText);
  if (h.alerts.length > 0) parts.push(`〔${h.alerts.join('/')}〕`);
  return parts.join(' | ');
}

export function selectRoomQuickSummary(state: GameState, reg: ContentRegistry): RoomQuickSummaryVM {
  const node = reg.getNode(state.currentNodeId);
  if (!node) {
    return {
      nodeId: state.currentNodeId,
      nodeName: state.currentNodeId,
      exits: [],
      npcs: [],
      backLink: null,
      shouldFoldExits: false,
      shouldFoldNpcs: false,
    };
  }

  const visibleExits = getVisibleNodeExits(state, node, reg);
  const exits: RoomQuickExitItem[] = visibleExits.map((ex) => {
    const enabled = evaluateCondition(state, ex.enable_condition, reg);
    const disabledReason = enabled ? undefined : formatUnmetReason(state, ex.enable_condition, reg);
    const item: RoomQuickExitItem = {
      dir: ex.dir,
      targetNodeId: ex.target,
      label: ex.label,
      enabled,
    };
    if (disabledReason) item.disabledReason = disabledReason;
    return item;
  });

  const visibleNpcs = getVisibleNodeNpcs(state, node, reg);
  const npcs: RoomQuickNpcItem[] = visibleNpcs.map((npc) => {
    const profile = deriveNpcCombatProfile(npc, reg);
    const item: RoomQuickNpcItem = {
      npcId: npc.id,
      name: npc.name,
      realmName: profile.realmTitle,
      killed: isNpcKilled(state, npc.id),
      roleGroup: classifyNpcRoleGroup(npc),
    };
    if (npc.title) item.title = npc.title;
    return item;
  });

  const prevNode = state.previousNodeId ? reg.getNode(state.previousNodeId) : undefined;
  const backLink =
    state.previousNodeId && prevNode
      ? { targetNodeId: state.previousNodeId, label: `←退回${prevNode.name}` }
      : null;

  return {
    nodeId: node.id,
    nodeName: node.name,
    exits,
    npcs,
    backLink,
    shouldFoldExits: exits.length > CROWD_FOLD_THRESHOLD,
    shouldFoldNpcs: npcs.length > CROWD_FOLD_THRESHOLD,
  };
}

export function selectSceneTextView(
  state: GameState,
  reg: ContentRegistry,
  options?: { forceFull?: boolean },
): SceneTextVM {
  const node = reg.getNode(state.currentNodeId);
  const quickSummary = selectRoomQuickSummary(state, reg);
  if (!node) {
    return {
      nodeId: state.currentNodeId,
      nodeName: state.currentNodeId,
      headerBlock: {
        id: `view_${state.eventSeq}`,
        seq: state.eventSeq,
        kind: 'room_header',
        spans: [{ kind: 'plain', text: `【${state.currentNodeId}】` }],
      },
      quickSummary,
    };
  }
  const brief = options?.forceFull ? false : state.config.briefMode === 'first_full_revisit_brief';
  const headerBlock = formatRoomHeaderBlock(
    { ...state, eventSeq: state.eventSeq },
    node,
    reg,
    { brief },
  );
  return {
    nodeId: node.id,
    nodeName: node.name,
    headerBlock,
    quickSummary,
  };
}

export function selectAsciiMap(
  state: GameState,
  reg: ContentRegistry,
  scope: 'region' | 'world' = 'region',
): TextBlock {
  return formatAsciiMapBlock({ ...state, eventSeq: state.eventSeq }, reg, scope);
}

export function selectFlyAnchorsTextList(
  state: GameState,
  reg: ContentRegistry,
): FlyAnchorTextItem[] {
  const node = reg.getNode(state.currentNodeId);
  const isOutdoor = node?.outdoor === true;
  const derived = derivePlayerStats(state.player, reg);
  const dodgeEffLv = derived.slots.dodge.effectiveLevel;

  const list: FlyAnchorTextItem[] = [];
  for (const entry of reg.flyAnchorsById.values()) {
    const { nodeId, anchor } = entry;
    let enabled = true;
    let disabledReason: string | undefined;

    if (state.activeCombat) {
      enabled = false;
      disabledReason = '战斗中无法施展轻功飞渡';
    } else if (!isOutdoor) {
      enabled = false;
      disabledReason = '室内无法施展轻功，须行至室外空旷处';
    } else if (nodeId === state.currentNodeId) {
      enabled = false;
      disabledReason = '你已身在此处';
    } else if (dodgeEffLv < anchor.min_dodge_efflv) {
      enabled = false;
      disabledReason = `有效轻功需 ≥ ${anchor.min_dodge_efflv} 级（当前 ${dodgeEffLv} 级）`;
    } else if (state.player.fp < anchor.fp_cost) {
      enabled = false;
      disabledReason = `当前内力不足（需 ${anchor.fp_cost}，现有 ${state.player.fp}）`;
    }

    const item: FlyAnchorTextItem = {
      anchorId: anchor.anchor_id,
      nodeId,
      label: anchor.label,
      fpCost: anchor.fp_cost,
      minDodgeEffLv: anchor.min_dodge_efflv,
      enabled,
    };
    if (disabledReason) item.disabledReason = disabledReason;
    list.push(item);
  }
  return list;
}

export function selectNpcTextSheet(
  state: GameState,
  npcId: string,
  reg: ContentRegistry,
): NpcTextVM | null {
  const npc = reg.getNpc(npcId);
  if (!npc) return null;
  const killed = isNpcKilled(state, npcId);
  const profile = deriveNpcCombatProfile(npc, reg);

  const actions: NpcTextVM['actions'] = [];
  if (!killed) {
    if (npc.dialogue_root) {
      actions.push({ label: '交谈', command: { type: 'TALK_NPC', npcId: npc.id } });
    }
    if (state.config.npcCombatEntryMode === 'dual') {
      if (npc.can_spar !== false) {
        actions.push({ label: '切磋', command: { type: 'START_COMBAT', npcId: npc.id, mode: 'spar' } });
      }
      actions.push({ label: '决斗', command: { type: 'START_COMBAT', npcId: npc.id, mode: 'duel' } });
    } else {
      actions.push({ label: '战斗', command: { type: 'START_COMBAT', npcId: npc.id, mode: 'duel' } });
    }
  }

  const teachableSkills: NpcTextVM['teachableSkills'] = killed
    ? []
    : npc.teachable_skills.map((t) => {
        const skillDef = reg.getSkill(t.skill_id);
        const currentLevel = state.player.skills[t.skill_id]?.level ?? 0;
        let canLearn = true;
        let disabledReason: string | undefined;

        if (t.condition && !evaluateCondition(state, t.condition, reg)) {
          canLearn = false;
          disabledReason = formatUnmetReason(state, t.condition, reg);
        } else if (currentLevel >= t.max_level) {
          canLearn = false;
          disabledReason = `已达师长传授上限（${t.max_level} 级）`;
        } else if (state.player.potential < 1) {
          canLearn = false;
          disabledReason = '潜能不足';
        }

        const item: NpcTextVM['teachableSkills'][number] = {
          skillId: t.skill_id,
          skillName: skillDef?.name ?? t.skill_id,
          currentLevel,
          maxLevel: t.max_level,
          canLearn,
        };
        if (disabledReason) item.disabledReason = disabledReason;
        return item;
      });

  const vm: NpcTextVM = {
    npcId: npc.id,
    name: npc.name,
    alignment: npc.alignment,
    realmName: profile.realmTitle,
    lookDesc: killed ? `地上只余【${npc.name}】一具冰冷遗骸。` : npc.look_desc,
    killed,
    actions,
    teachableSkills,
  };
  if (npc.title) vm.title = npc.title;
  return vm;
}

export function selectDialogueTextFrame(
  state: GameState,
  reg: ContentRegistry,
): DialogueTextVM | null {
  const active = state.activeDialogue;
  if (!active) return null;
  const dlg = reg.getDialogue(active.dialogueId);
  const npc = reg.getNpc(active.npcId);
  if (!dlg || !npc) return null;

  const node = dlg.nodes[active.nodeId];
  if (!node) return null;

  const filteredLines = node.lines.filter((line) => evaluateCondition(state, line.condition, reg));
  const clampedIndex = Math.min(active.lineIndex, Math.max(0, filteredLines.length - 1));
  const visibleLines = filteredLines
    .slice(0, clampedIndex + 1)
    .map((line) => (line.speaker_name ? `${line.speaker_name}：「${line.text}」` : line.text));
  const hasMoreLines = clampedIndex + 1 < filteredLines.length;

  const choices: DialogueChoiceVM[] = [];
  if (!hasMoreLines) {
    for (const ch of node.choices) {
      if (!evaluateCondition(state, ch.visibility_condition, reg)) continue;
      const enabled = evaluateCondition(state, ch.enable_condition, reg);
      const explanations = explainConditions(state, ch.enable_condition, reg);
      const disabledReason = enabled ? undefined : formatUnmetReason(state, ch.enable_condition, reg);

      const vmChoice: DialogueChoiceVM = {
        choiceId: ch.id,
        label: ch.label,
        enabled,
        explanations,
        command: { type: 'CHOOSE_DIALOGUE', choiceId: ch.id },
      };
      if (disabledReason) vmChoice.disabledReason = disabledReason;
      if (ch.requires_confirm) {
        const spec: ConfirmSpec = {
          warningText: ch.confirm_warning ?? `是否确认执行【${ch.label}】？此决定影响深远。`,
          confirmLabel: ch.confirm_label ?? '确认',
          cancelLabel: ch.cancel_label ?? '取消',
          cooldownMs: 400,
        };
        vmChoice.confirmSpec = spec;
      }
      choices.push(vmChoice);
    }
  }

  const vm: DialogueTextVM = {
    dialogueId: dlg.id,
    nodeId: active.nodeId,
    npcId: npc.id,
    speakerName: npc.name,
    lookDesc: npc.look_desc,
    visibleLines,
    hasMoreLines,
    choices,
  };
  if (npc.title) vm.speakerTitle = npc.title;
  return vm;
}

function buildEnergyPlusCycle(
  currentValue: number,
  maxAllowed: number,
  commandType: 'SET_FP_PLUS' | 'SET_MP_PLUS',
  prefix: string,
): { currentLabel: string; currentValue: number; options: CycleOptionItem[] } {
  const safeMax = Math.max(0, Math.floor(maxAllowed));
  const rawSteps = [
    0,
    Math.floor(safeMax / 3),
    Math.floor((safeMax * 2) / 3),
    safeMax,
  ];
  const uniqueSteps: number[] = [];
  for (const s of rawSteps) {
    if (!uniqueSteps.includes(s)) uniqueSteps.push(s);
  }
  const options: CycleOptionItem[] = uniqueSteps.slice(0, 4).map((val) => ({
    label: val === 0 ? `${prefix}0` : `${prefix}+${val}`,
    value: val,
    command: commandType === 'SET_FP_PLUS'
      ? { type: 'SET_FP_PLUS', value: val }
      : { type: 'SET_MP_PLUS', value: val },
  }));

  return {
    currentLabel: currentValue === 0 ? `${prefix}0` : `${prefix}+${currentValue}`,
    currentValue,
    options,
  };
}

export function selectCombatTextDeck(
  state: GameState,
  reg: ContentRegistry,
): CombatTextDeckVM | null {
  const c = state.activeCombat;
  if (!c) return null;
  const npc = reg.getNpc(c.enemyId);
  if (!npc) return null;

  const isBalanced = state.config.combatFreeActionMode === 'balanced';
  const inhaleCostTag: ActionCostTag = isBalanced ? '耗合' : '·免';
  const itemCostTag: ActionCostTag = isBalanced ? '·限1' : '·免';
  const switchCostTag: ActionCostTag = '·免';

  const d = derivePlayerStats(state.player, reg);
  const attackSkill = d.attackSlot.activeSkill;
  const specials: CombatTextDeckVM['specials'] = [];

  if (attackSkill && !attackSkill.is_basic) {
    const learnedLv = state.player.skills[attackSkill.id]?.level ?? 0;
    for (const move of attackSkill.actives) {
      if (move.kind !== 'martial') continue;
      let enabled = true;
      let disabledReason: string | undefined;
      const cd = c.playerCooldowns[move.id] ?? 0;

      if (c.playerStunRounds > 0) {
        enabled = false;
        disabledReason = '自身僵直中';
      } else if (learnedLv < move.unlock_level) {
        enabled = false;
        disabledReason = `需${move.unlock_level}级`;
      } else if (cd > 0) {
        enabled = false;
        disabledReason = `冷却${cd}合`;
      } else if (state.player.fp < move.fp_cost) {
        enabled = false;
        disabledReason = `内力需${move.fp_cost}`;
      }

      const item: CombatTextDeckVM['specials'][number] = {
        activeId: move.id,
        name: move.name,
        costTag: move.consumes_turn ? '耗合' : '·免',
        enabled,
        command: { type: 'COMBAT_SPECIAL', activeId: move.id },
      };
      if (disabledReason) item.disabledReason = disabledReason;
      specials.push(item);
    }
  }

  const inhaleEnabled = state.player.hp < state.player.maxhp && state.player.fp > 0;
  const inhaleDisabledReason =
    state.player.hp >= state.player.maxhp
      ? '外伤已满'
      : state.player.fp <= 0
        ? '内力不足'
        : undefined;

  const fleeEnabled = !npc.is_boss;
  const fleeDisabledReason = npc.is_boss ? 'Boss战不可逃跑' : undefined;

  const maxFpPlus = Math.min(state.player.maxfp, Math.floor(d.slots.force.effectiveLevel / 2));
  const fpPlusCycle = buildEnergyPlusCycle(state.player.fpPlus, maxFpPlus, 'SET_FP_PLUS', '加力');

  const deck: CombatTextDeckVM = {
    enemyId: npc.id,
    enemyName: npc.name,
    mode: c.mode,
    phase: c.phase,
    round: c.round,
    playerStunRounds: c.playerStunRounds,
    enemyStunRounds: c.enemyStunRounds,
    attackAction: {
      label: c.playerStunRounds > 0 ? '僵直受制' : '普攻',
      costTag: '耗合',
      command: { type: 'COMBAT_ATTACK' },
    },
    specials,
    inhaleAction: {
      label: '吸气',
      costTag: inhaleCostTag,
      enabled: inhaleEnabled,
      command: { type: 'COMBAT_INHALE' },
      ...(inhaleDisabledReason ? { disabledReason: inhaleDisabledReason } : {}),
    },
    itemActionCostTag: itemCostTag,
    switchActionCostTag: switchCostTag,
    fleeAction: {
      label: '逃跑',
      costTag: '耗合',
      enabled: fleeEnabled,
      command: { type: 'COMBAT_FLEE' },
      ...(fleeDisabledReason ? { disabledReason: fleeDisabledReason } : {}),
    },
    fpPlusCycle,
  };

  if (state.player.maxmp > 0) {
    const maxMpPlus = Math.min(state.player.maxmp, Math.floor(d.slots.magic.effectiveLevel / 2));
    deck.mpPlusCycle = buildEnergyPlusCycle(state.player.mpPlus, maxMpPlus, 'SET_MP_PLUS', '法点');
  }

  if (c.phase === 'post_combat_choice') {
    deck.postCombatChoices = buildPostCombatChoiceBlock({ ...state, eventSeq: state.eventSeq }, npc);
  }

  return deck;
}

export function selectCharacterTextSheet(
  state: GameState,
  reg: ContentRegistry,
): CharacterTextSheetVM {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const sectName = p.sectId
    ? (reg.getSectMeta(p.sectId)?.name ?? p.sectId)
    : reg.naming.unaffiliated_title;

  const moralsLabel =
    p.morals >= 160
      ? '侠肝义胆'
      : p.morals >= MORALS_MIDLINE
        ? '行侠仗义'
        : p.morals >= 100
          ? '亦正亦邪'
          : '心狠手辣';

  const nextRealmName =
    d.realmIndex + 1 < reg.realmTitles.length
      ? reg.getRealmTitle(d.realmIndex + 1)
      : null;

  const hitWeightLabel = reg.realms.force_levels[d.hitWeightIndex] ?? '极轻';

  const faceInfo = computeFaceLevel(d.face, p.age);
  const faceLabel = faceInfo.isChild
    ? reg.realms.appearance.youth_desc
    : (reg.realms.appearance.tiers[faceInfo.level] ?? reg.realms.appearance.tiers[0] ?? '相貌平平');

  const injuryPct = Math.round((p.maxhp * 100) / Math.max(1, d.fullHp));

  return {
    name: p.name,
    genderLabel: genderCodeToLabel(p.gender),
    age: p.age,
    sectName,
    morals: p.morals,
    moralsLabel,
    realmIndex: d.realmIndex,
    realmName: d.realmTitle,
    nextRealmName,
    hitWeightLabel,
    faceLabel,
    hp: p.hp,
    maxhp: p.maxhp,
    fullHp: d.fullHp,
    injuryPct,
    fp: p.fp,
    maxfp: p.maxfp,
    fullFp: d.fullFp,
    mp: p.mp,
    maxmp: p.maxmp,
    fullMp: d.fullMp,
    food: p.food,
    maxFood: d.maxFood,
    water: p.water,
    maxWater: d.maxWater,
    exp: p.exp,
    potential: p.potential,
    gold: p.gold,
    innate: {
      str: p.baseStr,
      agi: p.baseAgi,
      int: p.baseInt,
      bon: p.baseBon,
      fac: p.baseFac,
      luc: p.baseLuc,
    },
    derived: {
      str: d.str,
      agi: d.agi,
      int: d.int,
      bon: d.bon,
      atk: d.atk,
      pdef: d.pdef,
    },
  };
}

export function selectSkillsTextList(state: GameState, reg: ContentRegistry): SkillTextItem[] {
  const p = state.player;
  const d = derivePlayerStats(p, reg);
  const items: SkillTextItem[] = [];

  for (const [skillId, learned] of Object.entries(p.skills)) {
    const def = reg.getSkill(skillId);
    if (!def) continue;

    let equippedSlot: SkillSlotKey | null = null;
    for (const slot of Object.keys(p.equippedSkills) as SkillSlotKey[]) {
      if (p.equippedSkills[slot] === skillId) {
        equippedSlot = slot;
        break;
      }
    }

    const reqBasicLv = def.required_basic ? (p.skills[def.required_basic]?.level ?? 0) : 0;
    const effectiveLevel = def.is_basic
      ? Math.floor(learned.level / 2)
      : Math.floor(reqBasicLv / 2) + learned.level;

    let mismatchWarning: string | undefined;
    if (equippedSlot) {
      mismatchWarning = d.slots[equippedSlot].mismatchWarning;
    }

    let canPractice = true;
    let practiceBlockedReason: string | undefined;
    if (!def.practice_constraints.allow_practice || def.is_basic) {
      canPractice = false;
      practiceBlockedReason = '不可自练，须向师长请教';
    } else if (def.practice_constraints.require_no_internal_injury && p.maxhp < d.fullHp) {
      canPractice = false;
      practiceBlockedReason = '身负内伤，须先疗伤';
    } else if (def.slot_category === 'weapon' && (!d.hasWeapon || d.weaponType !== def.weapon_type)) {
      canPractice = false;
      practiceBlockedReason = '须装备对应类型兵器';
    } else if (def.required_basic && learned.level >= reqBasicLv) {
      canPractice = false;
      practiceBlockedReason = '已追平对应基本功';
    } else if (p.maxfp < effectiveLevel * def.practice_constraints.require_maxfp_ratio) {
      canPractice = false;
      practiceBlockedReason = `内力上限需 ≥ ${effectiveLevel * def.practice_constraints.require_maxfp_ratio}`;
    }

    const item: SkillTextItem = {
      skillId,
      name: def.name,
      slotCategory: def.slot_category,
      level: learned.level,
      progress: learned.progress,
      nextThreshold: computeSkillUpgradeThreshold(learned.level),
      effectiveLevel,
      singleRealmName: reg.getRealmTitle(computeSingleSkillRealmIndex(learned.level)),
      equippedSlot,
      canPractice,
    };
    if (mismatchWarning) item.mismatchWarning = mismatchWarning;
    if (practiceBlockedReason) item.practiceBlockedReason = practiceBlockedReason;
    items.push(item);
  }

  return items;
}

export function previewEquipTextDiff(
  state: GameState,
  itemId: string,
  reg: ContentRegistry,
): string[] {
  const item = reg.getItem(itemId);
  if (!item?.equip_slot) return [];
  const slot = item.equip_slot;
  const currentId = state.player.equippedGear[slot];
  if (currentId === itemId) return ['已装备（点击可卸下）'];

  const curItem = currentId ? reg.getItem(currentId) : undefined;
  const nextStats = item.equip_stats ?? {};
  const curStats = curItem?.equip_stats ?? {};

  const keys: Array<{ key: keyof typeof nextStats; label: string }> = [
    { key: 'atk', label: '攻击' },
    { key: 'pdef', label: '防御' },
    { key: 'hit', label: '命中' },
    { key: 'eva', label: '闪避' },
    { key: 'str', label: '臂力' },
    { key: 'agi', label: '敏捷' },
    { key: 'int', label: '悟性' },
    { key: 'bon', label: '根骨' },
    { key: 'face', label: '容貌' },
  ];

  const diffs: string[] = [];
  for (const { key, label } of keys) {
    const delta = (nextStats[key] ?? 0) - (curStats[key] ?? 0);
    if (delta !== 0) {
      diffs.push(`${label} ${delta > 0 ? `+${delta}` : String(delta)}`);
    }
  }
  return diffs;
}

export function selectInventoryTextList(
  state: GameState,
  reg: ContentRegistry,
): InventoryTextVM {
  const equippedSet = new Set(
    Object.values(state.player.equippedGear).filter((v): v is string => v !== null),
  );

  const items = state.inventory.map((entry) => {
    const def = reg.getItem(entry.itemId);
    const equipped = equippedSet.has(entry.itemId);
    const diff = def?.equip_slot ? previewEquipTextDiff(state, entry.itemId, reg) : undefined;
    const row: InventoryTextVM['items'][number] = {
      itemId: entry.itemId,
      name: def?.name ?? entry.itemId,
      type: def?.type ?? 'misc',
      quantity: entry.quantity,
      desc: def?.desc ?? '',
      equipped,
      droppable: def ? def.droppable && !def.key_item : false,
      usableInCombat: def?.usable_in_combat ?? false,
      usableOutOfCombat: def?.usable_out_of_combat ?? false,
      equippable: Boolean(def?.equip_slot),
    };
    if (diff && diff.length > 0) row.equipDiff = diff;
    return row;
  });

  const keyCollectibles = state.keyCollectibles.map((id) => {
    const def = reg.getItem(id);
    return {
      itemId: id,
      name: def?.name ?? id,
      desc: def?.desc ?? '',
    };
  });

  const overflowStash = state.overflowStash.map((entry) => {
    const def = reg.getItem(entry.itemId);
    return {
      itemId: entry.itemId,
      name: def?.name ?? entry.itemId,
      quantity: entry.quantity,
    };
  });

  return {
    capacity: reg.balance.character.max_inventory_slots,
    usedSlots: state.inventory.length,
    items,
    keyCollectibles,
    overflowStash,
  };
}

export function selectJournalTextList(state: GameState): JournalTextVM {
  return {
    rumors: state.rumors.map((r) => r.text),
    recentLogs: [...state.recentLogs],
    visitedCount: state.visitedNodeIds.length,
  };
}

/**
 * 100% data-driven sect affinity hints read from reg.sectsMeta (zero hardcoded sect IDs!).
 */
export function selectSectAffinityHints(
  innateStats: InnateStats,
  reg: ContentRegistry,
): SectAffinityHint[] {
  const hints: SectAffinityHint[] = [];

  for (const sect of reg.sectsMeta) {
    const rules = sect.affinity_rules;
    let metCount = 0;
    for (const rule of rules) {
      const val = innateStats[rule.stat];
      if (compareValues(val, rule.op, rule.value)) {
        metCount += 1;
      }
    }

    let fit: SectAffinityHint['fit'];
    let hint: string;
    if (rules.length === 0 || metCount === rules.length) {
      fit = 'ideal';
      hint = sect.affinity_hint;
    } else if (sect.hard_innate_gate) {
      fit = 'mismatch';
      hint = sect.gate_warning_hint ?? sect.affinity_hint;
    } else if (metCount > 0) {
      fit = 'possible';
      hint = sect.affinity_hint;
    } else {
      fit = 'mismatch';
      hint = sect.gate_warning_hint ?? sect.affinity_hint;
    }

    hints.push({
      sectId: sect.id,
      sectName: sect.name,
      fit,
      hint,
    });
  }

  return hints;
}

export { explainConditions };
