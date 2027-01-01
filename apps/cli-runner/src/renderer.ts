import {
  formatCustomWeaponSummary,
  type CharacterTextSheetVM,
  type CombatBeat,
  type CombatTextDeckVM,
  type ConfirmSpec,
  type GameCommand,
  type InventoryTextVM,
  type JournalTextVM,
  type NpcTextVM,
  type SkillTextItem,
  type TextBlock,
  type TextSpan,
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

const renderSpanTxt = (sp: TextSpan): string => (sp.kind === 'stamp' ? `[${sp.text}]` : sp.text);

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
      const text = beat.spans.map(renderSpanTxt).join('');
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
      parts.push(renderSpanTxt(sp));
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
    pushAction('自动', { type: 'COMBAT_AUTO_TURN' }, '智能'),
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
      ? '切磋点到为止（禁耗丹药，收手必成）'
      : `吃药(${deck.itemActionCostTag})输入 use <物品>`;
  lines.push(
    `提示：${itemTip} | 输入 自动 可智能出招 | 加力当前 ${deck.fpPlusCycle.currentLabel}（输入 fpplus <数值> 调整）`,
  );

  return lines.join('\n');
}

export function renderNpcSheet(
  vm: NpcTextVM,
  menuAccumulator: NumberedCliAction[],
): string {
  const header = vm.title ? `【${vm.title}·${vm.name}】` : `【${vm.name}】`;
  const realmDisplay = vm.realmHint ? `${vm.realmName}（${vm.realmHint}）` : vm.realmName;
  const lines: string[] = [
    `${header}（境界：${realmDisplay}）`,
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
        ...(act.confirmSpec ? { confirmSpec: act.confirmSpec } : {}),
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
    lines.push('向师父学武：');
    for (const sk of vm.teachableSkills) {
      const idx = menuAccumulator.length + 1;
      menuAccumulator.push({
        index: idx,
        label: `学武·${sk.skillName}`,
        command: { type: 'LEARN_SKILL', npcId: vm.npcId, skillId: sk.skillId },
        ...(sk.disabledReason ? { disabledReason: sk.disabledReason } : {}),
      });
      const status = sk.canLearn ? '可学' : `暂不可(${sk.disabledReason ?? '条件未达'})`;
      lines.push(`  [${idx}] ${sk.skillName}（当前 ${sk.currentLevel}/${sk.maxLevel} 级 · ${status}）`);
    }
  }

  if (vm.shop) {
    if (vm.shop.buyItems.length > 0) {
      lines.push('货架商品（输入 买 <物品名> [数量]）：');
      for (const item of vm.shop.buyItems) {
        const idx = menuAccumulator.length + 1;
        menuAccumulator.push({
          index: idx,
          label: `买·${item.name}`,
          command: { type: 'BUY_ITEM', npcId: vm.npcId, itemId: item.itemId, count: 1 },
          ...(item.disabledReason ? { disabledReason: item.disabledReason } : {}),
        });
        const status = item.canBuy ? `${item.unitPrice}两` : `${item.unitPrice}两 · ${item.disabledReason ?? '暂不可买'}`;
        lines.push(`  [${idx}] ${item.name}（${item.effectBrief}） · ${status}`);
      }
    }
    if (vm.shop.canPawnSell) {
      lines.push('典当换银（7 折收购，输入 卖 <物品名> [数量]）：');
      if (vm.shop.pawnItems.length === 0) {
        lines.push('  （暂无闲置可典当物品）');
      } else {
        for (const pItem of vm.shop.pawnItems) {
          const idx = menuAccumulator.length + 1;
          menuAccumulator.push({
            index: idx,
            label: `当·${pItem.name}`,
            command: { type: 'SELL_ITEM', npcId: vm.npcId, itemId: pItem.itemId, count: 1 },
          });
          lines.push(`  [${idx}] ${pItem.name} ×${pItem.quantity} · 当1(+${pItem.unitSellPrice}两)`);
        }
      }
    }
  }

  if (vm.forge) {
    lines.push('剑炉神兵锻造：');
    if (vm.forge.currentWeapon) {
      lines.push(`  当前神兵：${formatCustomWeaponSummary(vm.forge.currentWeapon)}`);
    }
    if (vm.forge.pendingWeapon) {
      lines.push(`  待定新兵：${formatCustomWeaponSummary(vm.forge.pendingWeapon)}`);
      const idxKeep = menuAccumulator.length + 1;
      menuAccumulator.push({
        index: idxKeep,
        label: '保留旧兵',
        command: { type: 'RESOLVE_REFORGE', decision: 'keep_old' },
      });
      const idxNew = menuAccumulator.length + 1;
      menuAccumulator.push({
        index: idxNew,
        label: '换用新兵',
        command: { type: 'RESOLVE_REFORGE', decision: 'use_new' },
      });
      lines.push(`  定夺：[${idxKeep}]保留旧兵  [${idxNew}]换用新兵`);
    } else if (!vm.forge.hasCustomWeapon) {
      lines.push(
        vm.forge.canForge
          ? `  可初铸（需经验 ${vm.forge.forgeMinExp} · 银 ${vm.forge.forgeGoldCost} 两；输入 铸剑 <剑|刀|棍|鞭> <2~4字>）`
          : `  初铸暂不可用：${vm.forge.forgeDisabledReason ?? '条件未达'}`,
      );
    } else {
      lines.push(
        vm.forge.canReforge
          ? `  可重铸（需经验 ${vm.forge.reforgeMinExp} · 银 ${vm.forge.reforgeGoldCost} 两；输入 重铸 [兵种] [2~4字]）`
          : `  重铸暂不可用：${vm.forge.reforgeDisabledReason ?? '条件未达'}`,
      );
    }
  }

  return lines.join('\n');
}

export function renderCharacterSheet(vm: CharacterTextSheetVM): string {
  const teacherPart = vm.teacherName ? `（师从${vm.teacherName}）` : '';
  const moralsNote = vm.moralsHint ? ` · ${vm.moralsHint}` : '';
  const lines: string[] = [
    `【角色属性】${vm.name}（${vm.genderLabel} · ${vm.ageDisplayText} · ${vm.sectName}${teacherPart}）`,
    `武学境界：${vm.realmName}${vm.nextRealmName ? `（下境：${vm.nextRealmName}）` : ''} | 力道：${vm.hitWeightLabel} | 容貌：${vm.faceLabel}`,
    `道德：${vm.morals}（${vm.moralsLabel}${moralsNote}） | 经验：${vm.exp} | 潜能：${vm.potential} | 银两：${vm.gold}`,
    `气血：${vm.hp}/${vm.maxhp}/${vm.fullHp}（健康 ${vm.injuryPct}%） | 内力：${vm.fp}/${vm.maxfp}/${vm.fullFp}`,
    `初始属性：臂${vm.innate.str} 敏${vm.innate.agi} 悟${vm.innate.int} 根${vm.innate.bon}（容${vm.innate.fac} 福${vm.innate.luc}）`,
    `当前属性：臂${vm.derived.str} 敏${vm.derived.agi} 悟${vm.derived.int} 根${vm.derived.bon} | 攻${vm.derived.atk} 防${vm.derived.pdef}`,
  ];
  if (vm.sectPassives && vm.sectPassives.length > 0) {
    lines.push(`门派被动：${vm.sectPassives.join(' · ')}`);
  }
  return lines.join('\n');
}

export function renderSkillsList(items: SkillTextItem[]): string {
  if (items.length === 0) {
    return '【已学武功】尚未习得任何武功。';
  }
  const lines: string[] = ['【已学武功】'];
  for (const sk of items) {
    const eqTag = sk.equippedSlot ? `[已装:${sk.equippedSlot}]` : '';
    const warn = sk.mismatchWarning ? ` 〔警示:${sk.mismatchWarning}〕` : '';
    const prac = sk.canPractice
      ? '可免费自练'
      : sk.canStudyPot
        ? `可潜能速练（${sk.practiceBlockedReason ?? '未齐自练条件'}）`
        : (sk.practiceBlockedReason ?? '需找师父学');
    lines.push(
      `  - ${sk.name}（${sk.skillId}） ${sk.level}级（有效${sk.effectiveLevel} · ${sk.singleRealmName}）进度 ${sk.progress}/${sk.nextThreshold} ${eqTag} | ${prac}${warn}`,
    );
  }
  return lines.join('\n');
}

export function renderInventory(vm: InventoryTextVM): string {
  const lines: string[] = [`【背包】（${vm.usedSlots}/${vm.capacity} 格）`];
  if (vm.items.length === 0) {
    lines.push('  （背包空空）');
  } else {
    for (const item of vm.items) {
      const eq = item.equipped ? '[已装备]' : '';
      const diff = item.equipDiff && item.equipDiff.length > 0 ? ` (${item.equipDiff.join(' ')})` : '';
      const manualHint =
        item.manualActions && item.manualActions.length > 0
          ? ` [可研读:${item.manualActions.map((m) => m.skillName).join('/')}]`
          : '';
      lines.push(`  - ${item.name} ×${item.quantity} ${eq}${diff}${manualHint}：${item.desc}`);
    }
  }
  if (vm.keyCollectibles.length > 0) {
    lines.push('【重要信物】（不占背包、永不丢失）：');
    for (const k of vm.keyCollectibles) {
      lines.push(`  - ${k.name}：${k.desc}`);
    }
  }
  if (vm.overflowStash.length > 0) {
    lines.push('【临时存放】（输入 claim 腾位取回）：');
    for (const o of vm.overflowStash) {
      lines.push(`  - ${o.name} ×${o.quantity}`);
    }
  }
  return lines.join('\n');
}

export function renderJournal(vm: JournalTextVM): string {
  const lines: string[] = [`【江湖录】（已探足迹：${vm.visitedCount} 处）`];
  if (vm.activeBounty) {
    const b = vm.activeBounty;
    const track = b.track === 'righteous' ? '正道悬赏' : '邪道暗榜';
    const st = b.status === 'completed' ? '已击败待领赏' : `出没于【${b.targetNodeName}】`;
    lines.push(`当前${track}：${b.targetTitle}·${b.targetName}（${st} · 赏银 ${b.rewardGold} 两）`);
  }
  if (vm.completedEndings && vm.completedEndings.length > 0) {
    lines.push(`已通结局：${vm.completedEndings.join('、')}`);
  }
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
    '  数字编号（1/2/3...）  : 直接点选当前画面带编号的景物、人物、去向、对话或战斗动作',
    '  北/南/东/西 (n/s/e/w) : 朝指定方向移动；back / 退回 : 一键返回上一处',
    '  look / l / 环顾       : 查看当前完整景物；看 <目标> : 查看景物或人物',
    '  map / 地图 [九州]     : 展开 14 列纯全角区域地图或江湖总览',
    '  fly / 飞渡 [锚点]     : 查看已解锁锚点并施展轻功跨区飞渡',
    '  read / 研读 <秘籍> [武功] [次数] : 研读江湖秘籍残卷',
    '  bounty / 悬赏 [接|领|放弃]       : 接取、交付或放弃正邪动态悬赏',
    '  forge / 铸剑 <剑|刀|棍|鞭> <本名> : 在剑炉自铸 2~4 字本命神兵',
    '  reforge / 重铸 [留旧|换新|<兵种> <本名>] : 重铸并比对神兵属性',
    '  talk / 交谈 <人名>    : 开启人物对话；spar / 切磋 <人名>；duel / 决斗 <人名>',
    '  买 <物品> [数量]      : 向在场商铺购买商品；卖 <物品> [数量] : 在当铺 7 折典当',
    '  配招                  : 一键自动配招（配招 <槽位> <武功|空> 可手调单槽）',
    '  自动 [回合数]         : 战斗中自动按最优策略出招（危血无内/生死抉择自动暂停）',
    '  learn / 请教 <师父> <武功> [次数] : 向师父学武（支持连续修炼）',
    '  practice / 练功 <武功> [次数]     : 免费自练；速练 / 研习 <武功> [次数] : 潜能速练',
    '  meditate / 打坐 [次数]            : 安全无伤免费打坐修内；凝气 [次数] : 潜能修内',
    '  恢复 / 调息 / tiaoxi              : 一键恢复（客栈休息/运功疗伤/吸气回内全自动）',
    '  xiqi / 吸气                       : 用内力回外伤气血（战内/脱战均可用）',
    '  liaoshang / 疗伤                  : 脱战运功疗伤；rest / 休息 : 客栈/床榻休息',
    '  equip / 装备 <物品>               : 穿戴或卸下装备；use / 使用 <物品> : 吃药补给',
    '  drop / 丢弃 <物品>                : 丢弃物品；claim / 取回 : 领取临时存放物品',
    '  status / 人物 | skills / 武学 | bag / 背包 | journal / 江湖录',
    '  save [槽位] | load [槽位] | export / 密令 | import <WXM1> | quit / 退出',
  ].join('\n');
}
