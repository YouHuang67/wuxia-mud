import type {
  CharacterTextSheetVM,
  CombatBeat,
  CombatTextDeckVM,
  ConfirmSpec,
  GameCommand,
  InventoryTextVM,
  JournalTextVM,
  NpcTextVM,
  SkillTextItem,
  TextBlock,
} from '@wuxia/engine';

export interface NumberedCliAction {
  index: number;
  label: string;
  command: GameCommand;
  confirmSpec?: ConfirmSpec;
  disabledReason?: string;
}

const BEAT_LABELS: Record<CombatBeat['beatKind'], string> = {
  opening: '起势',
  exchange: '拆招',
  impact: '定伤',
  posture: '态势',
};

export function renderTextBlock(
  block: TextBlock,
  menuAccumulator?: NumberedCliAction[],
): string {
  // 1) Pure-fullwidth 14-column ASCII map grid
  if (block.kind === 'ascii_box' && block.gridRows && block.gridRows.length > 0) {
    const lines: string[] = [];
    if (block.asciiHeader) lines.push(block.asciiHeader);
    for (const row of block.gridRows) {
      lines.push(row.join(''));
    }
    if (block.asciiLegend) lines.push(block.asciiLegend);
    return lines.join('\n');
  }

  // 2) Four-beat combat turn narration
  if (block.kind === 'combat_turn' && block.beats && block.beats.length > 0) {
    const lines: string[] = [];
    for (const beat of block.beats) {
      const tag = BEAT_LABELS[beat.beatKind];
      const text = beat.spans.map((sp) => sp.text).join('');
      lines.push(`〔${tag}〕${text}`);
    }
    if (block.frameSnapshot) {
      const snap = block.frameSnapshot;
      const statusPart =
        snap.activeStatusLabels.length > 0
          ? ` | 状态：${snap.activeStatusLabels.join('、')}`
          : '';
      lines.push(
        `  -> 己血 ${snap.actorHp}/${snap.actorMaxHp} 内 ${snap.actorFp}/${snap.actorMaxFp} | 敌血 ${snap.targetHp}/${snap.targetMaxHp}（${snap.targetInjuryText}）${statusPart}`,
      );
    }
    return lines.join('\n');
  }

  // 3) Interactive spans (room_header / prompt_choices / dialogue / narration / system_notice)
  const parts: string[] = [];
  for (const sp of block.spans) {
    if (sp.command && menuAccumulator) {
      const idx = menuAccumulator.length + 1;
      const entry: NumberedCliAction = {
        index: idx,
        label: sp.text,
        command: sp.command,
        ...(sp.confirmSpec ? { confirmSpec: sp.confirmSpec } : {}),
        ...(sp.disabledReason ? { disabledReason: sp.disabledReason } : {}),
      };
      menuAccumulator.push(entry);

      if (sp.disabledReason) {
        parts.push(`[${idx}]${sp.text}(不可选:${sp.disabledReason})`);
      } else if (sp.confirmSpec) {
        parts.push(`[${idx}]${sp.text}(须确认)`);
      } else {
        parts.push(`[${idx}]${sp.text}`);
      }
    } else if (sp.disabledReason) {
      parts.push(`${sp.text}(不可选:${sp.disabledReason})`);
    } else {
      parts.push(sp.text);
    }
  }
  return parts.join('');
}

export function renderCombatDeckMenu(
  deck: CombatTextDeckVM,
  menuAccumulator: NumberedCliAction[],
): string {
  if (deck.phase === 'post_combat_choice') {
    if (deck.postCombatChoices) {
      return renderTextBlock(deck.postCombatChoices, menuAccumulator);
    }
    return '战后请决断对方生死（输入 spare / kill）。';
  }

  const lines: string[] = [
    `--- 战斗指令（第 ${deck.round} 合 · ${deck.mode === 'spar' ? '切磋' : '决斗'} · 对手：${deck.enemyName}）---`,
  ];

  const pushAction = (
    label: string,
    command: GameCommand,
    costTag: string,
    disabledReason?: string,
  ): string => {
    const idx = menuAccumulator.length + 1;
    menuAccumulator.push({
      index: idx,
      label,
      command,
      ...(disabledReason ? { disabledReason } : {}),
    });
    return disabledReason
      ? `[${idx}] ${label}(${costTag} · 不可用:${disabledReason})`
      : `[${idx}] ${label}(${costTag})`;
  };

  const row1: string[] = [
    pushAction(deck.attackAction.label, deck.attackAction.command, deck.attackAction.costTag),
  ];
  for (const sp of deck.specials) {
    row1.push(pushAction(`绝招·${sp.name}`, sp.command, sp.costTag, sp.disabledReason));
  }
  lines.push(row1.join('  '));

  const row2: string[] = [
    pushAction(
      deck.inhaleAction.label,
      deck.inhaleAction.command,
      deck.inhaleAction.costTag,
      deck.inhaleAction.disabledReason,
    ),
    pushAction(
      deck.fleeAction.label,
      deck.fleeAction.command,
      deck.fleeAction.costTag,
      deck.fleeAction.disabledReason,
    ),
  ];
  lines.push(row2.join('  '));
  const itemTip =
    deck.mode === 'spar'
      ? '切磋无损试招（禁耗伤药，收手必成）'
      : `服药(${deck.itemActionCostTag})输入 use <物品>`;
  lines.push(
    `提示：${itemTip} | 加力当前 ${deck.fpPlusCycle.currentLabel}（输入 fpplus <数值> 调整）`,
  );

  return lines.join('\n');
}

export function renderNpcSheet(
  vm: NpcTextVM,
  menuAccumulator: NumberedCliAction[],
): string {
  const header = vm.title ? `【${vm.title}·${vm.name}】` : `【${vm.name}】`;
  const lines: string[] = [
    `${header}（境界：${vm.realmName}）`,
    vm.lookDesc,
  ];

  if (vm.actions.length > 0) {
    const actParts: string[] = [];
    for (const act of vm.actions) {
      const idx = menuAccumulator.length + 1;
      menuAccumulator.push({
        index: idx,
        label: act.label,
        command: act.command,
        ...(act.disabledReason ? { disabledReason: act.disabledReason } : {}),
      });
      actParts.push(
        act.disabledReason
          ? `[${idx}]${act.label}(${act.disabledReason})`
          : `[${idx}]${act.label}`,
      );
    }
    lines.push(`交互：${actParts.join('  ')}`);
  }

  if (vm.teachableSkills.length > 0) {
    lines.push('可请教武学：');
    for (const sk of vm.teachableSkills) {
      const idx = menuAccumulator.length + 1;
      menuAccumulator.push({
        index: idx,
        label: `请教·${sk.skillName}`,
        command: { type: 'LEARN_SKILL', npcId: vm.npcId, skillId: sk.skillId },
        ...(sk.disabledReason ? { disabledReason: sk.disabledReason } : {}),
      });
      const status = sk.canLearn ? '可请教' : `暂不可(${sk.disabledReason ?? '条件未达'})`;
      lines.push(`  [${idx}] ${sk.skillName}（当前 ${sk.currentLevel}/${sk.maxLevel} 级 · ${status}）`);
    }
  }

  return lines.join('\n');
}

export function renderCharacterSheet(vm: CharacterTextSheetVM): string {
  const lines: string[] = [
    `【人物志】${vm.name}（${vm.genderLabel} · ${vm.age} 岁 · ${vm.sectName}）`,
    `武学境界：${vm.realmName}${vm.nextRealmName ? `（下境：${vm.nextRealmName}）` : ''} | 出手：${vm.hitWeightLabel} | 容貌：${vm.faceLabel}`,
    `侠义道德：${vm.morals}（${vm.moralsLabel}） | 经验：${vm.exp} | 潜能：${vm.potential} | 银两：${vm.gold}`,
    `气血：${vm.hp}/${vm.maxhp}/${vm.fullHp}（健康 ${vm.injuryPct}%） | 内力：${vm.fp}/${vm.maxfp}/${vm.fullFp}`,
    `先天四维：臂${vm.innate.str} 敏${vm.innate.agi} 悟${vm.innate.int} 根${vm.innate.bon}（容${vm.innate.fac} 福${vm.innate.luc}）`,
    `后天属性：臂${vm.derived.str} 敏${vm.derived.agi} 悟${vm.derived.int} 根${vm.derived.bon} | 攻${vm.derived.atk} 防${vm.derived.pdef}`,
  ];
  return lines.join('\n');
}

export function renderSkillsList(items: SkillTextItem[]): string {
  if (items.length === 0) {
    return '【武学录】尚未习得任何武学。';
  }
  const lines: string[] = ['【武学录】'];
  for (const sk of items) {
    const eqTag = sk.equippedSlot ? `[已配:${sk.equippedSlot}]` : '';
    const warn = sk.mismatchWarning ? ` 〔警示:${sk.mismatchWarning}〕` : '';
    const prac = sk.canPractice
      ? '可演武'
      : sk.canStudyPot
        ? `可潜能研习（${sk.practiceBlockedReason ?? '未齐演武条件'}）`
        : (sk.practiceBlockedReason ?? '须向师长请教');
    lines.push(
      `  - ${sk.name}（${sk.skillId}） ${sk.level}级（有效${sk.effectiveLevel} · ${sk.singleRealmName}）进度 ${sk.progress}/${sk.nextThreshold} ${eqTag} | ${prac}${warn}`,
    );
  }
  return lines.join('\n');
}

export function renderInventory(vm: InventoryTextVM): string {
  const lines: string[] = [`【行囊】（${vm.usedSlots}/${vm.capacity} 格）`];
  if (vm.items.length === 0) {
    lines.push('  （行囊空空）');
  } else {
    for (const item of vm.items) {
      const eq = item.equipped ? '[已装备]' : '';
      const diff = item.equipDiff && item.equipDiff.length > 0 ? ` (${item.equipDiff.join(' ')})` : '';
      lines.push(`  - ${item.name} ×${item.quantity} ${eq}${diff}：${item.desc}`);
    }
  }
  if (vm.keyCollectibles.length > 0) {
    lines.push('【关键信物匣】（永不丢失、不占背包）：');
    for (const k of vm.keyCollectibles) {
      lines.push(`  - ${k.name}：${k.desc}`);
    }
  }
  if (vm.overflowStash.length > 0) {
    lines.push('【暂存箱】（输入 claim 腾位取回）：');
    for (const o of vm.overflowStash) {
      lines.push(`  - ${o.name} ×${o.quantity}`);
    }
  }
  return lines.join('\n');
}

export function renderJournal(vm: JournalTextVM): string {
  const lines: string[] = [`【江湖录】（已探足迹：${vm.visitedCount} 处）`];
  if (vm.rumors.length > 0) {
    lines.push('江湖传闻：');
    for (const r of vm.rumors) {
      lines.push(`  * ${r}`);
    }
  } else {
    lines.push('江湖传闻：暂无');
  }
  if (vm.recentLogs.length > 0) {
    lines.push('近期履历（末 10 条）：');
    for (const log of vm.recentLogs.slice(-10)) {
      lines.push(`  · ${log}`);
    }
  }
  return lines.join('\n');
}

export function renderHelpText(): string {
  return [
    '【武侠文字坛 · 终端指令表】',
    '  数字编号（1/2/3...）  : 直接点选当前画面带编号的场景意象、人物、去向、对话或战斗动作',
    '  北/南/东/西 (n/s/e/w) : 朝指定方位移动；back / 退回 : 一键退回上一处',
    '  look / l / 环顾       : 查看当前完整景物；看 <目标> : 探查行内意象或打量人物',
    '  map / 舆图 [九州]     : 展开 14 列纯全角区域舆图或九州总览',
    '  talk / 交谈 <人名>    : 开启人物对话；spar / 切磋 <人名>；duel / 决斗 <人名>',
    '  learn / 请教 <师长> <武学> [次数] : 请教武学（支持单拷贝紧循环批量步进）',
    '  practice / 练功 <武学> [次数]     : 零潜能演武练功；研习 <武学> [次数] : 潜能应急研习',
    '  meditate / 打坐 [次数]            : 安全无伤零潜能冲关；凝气 [次数] : 潜能凝气（不增岁）',
    '  tiaoxi / 调息                     : 一键调息（客栈宿歇/运功疗伤/吸气回内全自动）',
    '  xiqi / 吸气                       : 消耗内力平复外伤气血（战内/脱战均可用）',
    '  liaoshang / 疗伤                  : 脱战运功疗伤；rest / 歇息 : 客栈/卧榻休整',
    '  equip / 装备 <物品>               : 穿戴或卸下装备；equipskill / 配招 <槽位> <武学|空>',
    '  use / 使用 <物品>                 : 服药或补给；drop / 舍弃 <物品>；claim / 取回 : 领取暂存箱',
    '  status / 人物 | skills / 武学 | bag / 行囊 | journal / 江湖录',
    '  save [槽位] | load [槽位] | export / 密令 | import <WXM1> | quit / 退出',
  ].join('\n');
}
