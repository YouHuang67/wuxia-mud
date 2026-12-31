import type { ContentRegistry, WeaponType } from '@wuxia/content-schema';
import {
  derivePlayerStats,
  formatCompactNumber,
  formatCustomWeaponDisplayName,
  formatCustomWeaponSummary,
  resolveCombatNpc,
  selectCombatTextDeck,
  selectInventoryTextList,
  selectNextStepHint,
  selectNpcTextSheet,
  selectRestMenuPreview,
  selectRoomQuickSummary,
  selectSkillsTextList,
  validateCustomWeaponBaseName,
  type BatchGranularity,
  type CombatTextDeckVM,
  type ConfirmSpec,
  type GameCommand,
  type GameState,
  type NpcTextVM,
  type PendingIdlePreview,
  type RoomQuickExitItem,
  type SkillSlotKey,
} from '@wuxia/engine';
import { Fragment, useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  buildLiveResources,
  formatIdleRateSummary,
  type GameStoreState,
  type NpcDrawerFocusSection,
} from '../store/gameStore.js';
import { CyclingTextControl, bd, cb, dv, dvk, dvt, pb, seg, sn, snt } from './CyclingTextControl.js';
import { collectCombatStatusItems } from './PureTextStatusHeader.js';
import { renderDirectConfirm } from './TwoStepConfirmPrompt.js';

export interface ContextQuickTextRowProps {
  s: GameStoreState;
  state: GameState;
  liveIdlePreview?: PendingIdlePreview | null;
}

export const LEARN_GRANULARITY_OPTIONS: ReadonlyArray<{ label: string; value: BatchGranularity }> = [
  { label: '学满', value: 'until_stop' },
  { label: '升1级', value: 'one_step' },
];

export const BATCH_GRANULARITY_OPTIONS: ReadonlyArray<{ label: string; value: BatchGranularity }> = [
  { label: '连升', value: 'until_stop' },
  { label: '升1级', value: 'one_step' },
];

const WEAPON_TYPE_LABELS: Record<WeaponType, string> = {
  sword: '剑',
  blade: '刀',
  staff: '棍杖',
  whip: '鞭',
};

const FORGE_WEAPON_TYPE_OPTIONS: ReadonlyArray<{ label: string; value: WeaponType }> = Object.entries(
  WEAPON_TYPE_LABELS,
).map(([value, label]) => ({ label, value: value as WeaponType }));

export const COMPASS_DIR_LABELS: Record<string, string> = {
  north: '北',
  south: '南',
  east: '东',
  west: '西',
  northeast: '东北',
  northwest: '西北',
  southeast: '东南',
  southwest: '西南',
  enter: '进',
  out: '出',
  up: '上',
  down: '下',
};

const COMPASS_AUX_DIRS = ['enter', 'out', 'up', 'down'] as const;

function getNpcRoleBadge(
  npc: { npcId: string; killed: boolean; roleGroup: 'teacher' | 'merchant' | 'resident' | 'hostile' },
  state: GameState,
  registry: ContentRegistry,
): string {
  if (npc.killed) return '倒';
  const def = resolveCombatNpc(state, npc.npcId, registry);
  if (def?.forge_smith) return '锻';
  if (def?.bounty_board) return '赏';
  if ((def?.teachable_skills.length ?? 0) > 0) return '师';
  if (def?.shop?.mode === 'pawn') return '当';
  if (def?.shop) return '商';
  if (def?.role_tag === 'hostile' || npc.roleGroup === 'hostile') return '敌';
  return '';
}

const LEARN_SHORT_TAGS: Partial<Record<NonNullable<NpcTextVM['teachableSkills'][number]['blockedBy']>, string>> = {
  potential: '缺潜能',
  max_level: '已学满',
  max_learned_skills: '门数已满',
};

const fcn = formatCompactNumber;

function formatShortLearnBlockTag(sk: NpcTextVM['teachableSkills'][number]): string {
  if (sk.blockedBy === 'exp') return sk.expReq ? `需经验${fcn(sk.expReq)}` : '经验不足';
  if (sk.blockedBy === 'gold') return sk.tuitionGoldCost ? `需${fcn(sk.tuitionGoldCost)}两` : '银两不足';
  if (sk.blockedBy && LEARN_SHORT_TAGS[sk.blockedBy]) return LEARN_SHORT_TAGS[sk.blockedBy]!;
  const chars = Array.from(sk.disabledReason ?? '');
  return chars.length > 9 ? `${chars.slice(0, 8).join('')}…` : chars.join('');
}

function buildRestFpPlusOptions(maxAllowed: number): Array<{ label: string; value: number }> {
  const safeMax = Math.max(0, Math.floor(maxAllowed));
  return [...new Set([0, Math.floor(safeMax / 3), Math.floor((safeMax * 2) / 3), safeMax])]
    .slice(0, 4)
    .map((v) => ({ label: v === 0 ? '0' : `+${v}`, value: v }));
}

function fmtSpCost(sp: CombatTextDeckVM['specials'][number]): string {
  return [sp.fpCost ? `${sp.fpCost}内` : '', sp.costTag === '·免' ? '免' : '', sp.selfStunRounds ? `停${sp.selfStunRounds}` : '']
    .filter(Boolean)
    .join('·');
}

function fmtSpecialMeta(sp: CombatTextDeckVM['specials'][number]): string {
  if (sp.enabled) return fmtSpCost(sp);
  const r = sp.disabledReason ?? '';
  return r.startsWith('已缴械') ? '已缴械' : r.replace(/^冷却/, '冷');
}

function helpList(tid: string, title: string, rows: ReadonlyArray<readonly [string, string]>) {
  return dvt('', tid, dv('section-label', title), rows.map(([k, v], i) => dvk('dim-sm', i, bd(k), `：${v}`)));
}

function drawerBox(
  testId: string,
  header: React.ReactNode,
  children: React.ReactNode,
  onClose: () => void,
  panelRef?: React.RefObject<HTMLDivElement | null>,
): React.JSX.Element {
  return (
    <div ref={panelRef} className="quick-drawer-panel" data-testid={testId}>
      {dv('row-between quick-drawer-header', dv('', header), dv('inline-row', cb('收起', onClose, undefined, { c: 'drawer-close-btn' })))}
      {children}
    </div>
  );
}

type NpcPendingConfirm =
  | null
  | { kind: 'npc'; command: GameCommand; spec: ConfirmSpec }
  | { kind: 'reforge' }
  | { kind: 'pawn'; itemId: string; name: string; quantity: number; totalGold: number };

export function ContextQuickTextRow({
  s,
  state,
  liveIdlePreview = null,
}: ContextQuickTextRowProps): React.JSX.Element | null {
  const { registry, quickDrawer, batchGranularity, isPlayingBeats, presentedCombatMeta, autoCombatActive, autoCombatNotice, toggleQuickDrawer: onToggleDrawer } = s;
  const send = (cmd: GameCommand, opts?: { debounceSave?: boolean }) => s.dispatchCommand(cmd, opts);
  const [pendingConfirm, setPendingConfirm] = useState<NpcPendingConfirm>(null);
  const clrConfirm = () => setPendingConfirm(null);
  const confirmBox = (pfx: string, spec: ConfirmSpec | readonly [string, string, string], onOk: () => void) =>
    renderDirectConfirm(pfx, spec, clrConfirm, () => {
      clrConfirm();
      onOk();
    });
  const [forgeWeaponType, setForgeWeaponType] = useState<WeaponType>('sword');
  const [forgeBaseName, setForgeBaseName] = useState('');

  const activeNpcDrawerId = quickDrawer?.kind === 'npc' ? quickDrawer.npcId : null;
  const activeNpcFocusSection: NpcDrawerFocusSection | undefined =
    quickDrawer?.kind === 'npc' ? quickDrawer.focusSection : undefined;
  const npcDrawerPanelRef = useRef<HTMLDivElement | null>(null);
  const npcFocusSectionRef = useRef<HTMLDivElement | null>(null);
  const currentCustomWeaponType = state.player.customWeapon?.weaponType;
  const hasPendingCustomWeapon = Boolean(state.player.pendingCustomWeapon);

  useEffect(() => {
    setPendingConfirm(null);
    setForgeBaseName('');
    setForgeWeaponType(currentCustomWeaponType ?? 'sword');
  }, [activeNpcDrawerId, currentCustomWeaponType, hasPendingCustomWeapon]);

  useEffect(() => {
    if (!activeNpcDrawerId) return;
    if (npcDrawerPanelRef.current) npcDrawerPanelRef.current.scrollTop = 0;
    if (activeNpcFocusSection && npcFocusSectionRef.current) npcFocusSectionRef.current.scrollIntoView?.({ block: 'nearest' });
  }, [activeNpcDrawerId, activeNpcFocusSection]);

  if (state.activeDialogue !== null) return null;

  const closeDrawer = () => onToggleDrawer(null);

  if (state.activeCombat === null && isPlayingBeats && presentedCombatMeta !== null) {
    return (
      <section className="combat-deck" aria-label="招式播放中" data-testid="combat-finishing-deck">
        {dv('combat-deck-row', sn('sub-note', '招式播放中…'), pb('跳过动画', s.fastForwardBeats))}
      </section>
    );
  }

  if (state.activeCombat !== null) {
    const deck = selectCombatTextDeck(state, registry);
    if (!deck) return null;

    if (deck.phase === 'post_combat_choice' && !isPlayingBeats) {
      return dv('context-dock', dvt('context-quick-row', 'post-combat-footer-hint', sn('sub-note', '对手已败，请选饶命/击杀')));
    }

    // #394 Redline 5: Active auto-combat collapses deck into a single 44px thumb-zone stop strip
    if (autoCombatActive && deck.phase === 'active') {
      return (
        <section className="combat-deck" aria-label="自动战斗托管中" data-testid="combat-command-deck">
          <div className="combat-deck-row" style={{ alignItems: 'center' }} data-testid="combat-auto-bar">
            {sn('sub-note shop-item-info', `托管出招中 · 第 ${presentedCombatMeta?.round ?? deck.round} 合`)}
            {pb('停止自动', () => s.stopAutoCombat(), 'combat-stop-auto-btn', { a: true, s: { flex: '0 0 auto', padding: '0 14px' } })}
          </div>
        </section>
      );
    }

    const { specials, attackAction, fleeAction } = deck;
    const ac = state.activeCombat;
    const combatItems = selectInventoryTextList(state, registry).items.filter((i) => i.usableInCombat);
    const combatDerived = derivePlayerStats(state.player, registry);
    const switchableSkills = selectSkillsTextList(state, registry).filter((sk) => !sk.isBasic && sk.slotCategory !== 'knowledge');
    const isSparMode = ac.mode === 'spar';
    const isBal = state.config.combatFreeActionMode === 'balanced';
    const hasFp = state.player.maxfp > 0 || state.player.fp > 0;
    const hasFpPlus = hasFp && deck.fpPlusCycle.options.length > 1;
    const hasSpecials = specials.length > 0;
    const hasCombatItems = !isSparMode && combatItems.length > 0;
    const hasSwitchSkills = switchableSkills.some((sk) => {
      const slot = sk.slotCategory as SkillSlotKey;
      if (state.player.equippedSkills[slot] !== sk.skillId) return true;
      if ((slot === 'weapon' || slot === 'unarmed') && state.player.equippedSkills.parry !== sk.skillId) {
        const def = registry.getSkill(sk.skillId);
        return !def?.parry_requires_matching_attack || combatDerived.attackSlot.activeSkill?.id === sk.skillId;
      }
      return false;
    });
    const needsRow2 = hasFpPlus || hasCombatItems || hasSwitchSkills;

    const toggleCombatSub = (kind: 'combat_items' | 'combat_switch') =>
      onToggleDrawer(quickDrawer?.kind === kind ? null : { kind });
    const openCombatHelp = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (quickDrawer?.kind !== 'combat_help') onToggleDrawer({ kind: 'combat_help' });
    };
    const fleeBtn = pb(fleeAction.label, () => send(fleeAction.command), 'combat-flee-btn', { d: !fleeAction.enabled, t: fleeAction.disabledReason });

    let combatHelpNode: React.JSX.Element | null = null;
    if (quickDrawer?.kind === 'combat_help') {
      const ctrlNotes = (
        [
          [attackAction.label, deck.playerStunRounds > 0 ? '定身跳过' : '已装招出招'],
          hasFp && ['吸气', `耗内回血·${isBal ? '耗合' : '免合'}`],
          ['自动', '托管，遇险停'],
          hasFpPlus && ['加力', '增伤耗内，长按归0'],
          hasCombatItems && ['吃药', `疗伤·${isBal ? '每合限1' : '免合'}`],
          hasSwitchSkills && ['换招', '战中切招·免合'],
          [fleeAction.label, isSparMode ? '收手回满' : '脱战(首领/定身禁)'],
          [`${isPlayingBeats ? '快进/' : ''}回放/速度`, '战报/切速'],
        ] as Array<false | readonly [string, string]>
      ).filter((x): x is readonly [string, string] => Boolean(x));
      const statusNotes = collectCombatStatusItems(ac, deck.enemyName, '停手');
      combatHelpNode = drawerBox(
        'combat-help-drawer',
        bd('战斗说明'),
        <>
          {dvt(
            '',
            'combat-help-specials',
            dv('section-label', '本战绝招'),
            dvt(
              'dim-sm',
              'combat-help-special-howto',
              '用法：在「武学」装配门派武功自动上场，内力够即点施放；缺内力战后「休整→打坐修内」（点虚线招可看缺项）。',
            ),
            hasSpecials
              ? specials.map((sp) =>
                  dvk(
                    'item-row',
                    sp.activeId,
                    dv('', sn('special-tag', '绝'), ' ', bd(sp.name), ' ', sn('dim-sm', `（${sp.skillName}）`)),
                    dv(
                      'dim-sm',
                      [fmtSpCost(sp) || '不耗内', sp.cooldownRounds > 0 ? `冷${sp.cooldownRounds}合` : '无冷', sp.enabled ? '可用' : (sp.disabledReason ?? '')]
                        .filter(Boolean)
                        .join(' · '),
                    ),
                    dv('sub-note', sp.desc),
                  ),
                )
              : dv('dim-sm', '当前未装配带绝招的门派武功，在「武学」装配门派招式即自动上场。'),
          )}
          {helpList('combat-help-controls', '本战操作', ctrlNotes)}
          {statusNotes.length > 0 ? helpList('combat-help-statuses', '当前状态', statusNotes) : null}
        </>,
        closeDrawer,
      );
    }

    return (
      <>
        {combatHelpNode}

        {quickDrawer?.kind === 'combat_items'
          ? drawerBox(
              'combat-items-drawer',
              <>{bd('吃药')} {sn('dim-sm', isBal ? '每合限1次 · 不耗回合' : '不耗回合')}</>,
              dv(
                'row-wrap',
                combatItems.map((it) =>
                  pb(
                    `${it.name} ×${it.quantity}${it.effectBrief ? ` · ${it.effectBrief}` : ''}`,
                    () => send({ type: 'COMBAT_USE_ITEM', itemId: it.itemId }),
                    `combat-item-${it.itemId}`,
                    { k: it.itemId },
                  ),
                ),
              ),
              closeDrawer,
            )
          : null}

        {quickDrawer?.kind === 'combat_switch'
          ? drawerBox(
              'combat-switch-drawer',
              <>{bd('战中换招')} {sn('dim-sm', '不耗回合')}</>,
              dv(
                'row-wrap',
                switchableSkills.map((sk) => {
                  const slot = sk.slotCategory as SkillSlotKey;
                  const isPrimary = state.player.equippedSkills[slot] === sk.skillId;
                  const canParry = sk.slotCategory === 'weapon' || sk.slotCategory === 'unarmed';
                  const isParry = state.player.equippedSkills.parry === sk.skillId;
                  return (
                    <Fragment key={sk.skillId}>
                      {pb(
                        isPrimary ? `卸下${sk.name}` : `装配${sk.name}`,
                        () => send({ type: 'COMBAT_SWITCH_SKILL', slot, skillId: isPrimary ? null : sk.skillId }),
                        `combat-switch-primary-${sk.skillId}`,
                      )}
                      {canParry
                        ? pb(
                            isParry ? `卸招架(${sk.name})` : `设招架(${sk.name})`,
                            () => send({ type: 'COMBAT_SWITCH_SKILL', slot: 'parry', skillId: isParry ? null : sk.skillId }),
                            `combat-switch-parry-${sk.skillId}`,
                          )
                        : null}
                    </Fragment>
                  );
                }),
              ),
              closeDrawer,
            )
          : null}

        <section className="combat-deck" aria-label="战斗指令区" data-testid="combat-command-deck">
          {autoCombatNotice ? dvt('span-damage dim-sm', 'combat-auto-notice', autoCombatNotice) : null}

          {hasSpecials ? (
            <div
              className={`combat-specials-grid${specials.length === 1 ? ' is-single' : ''}`}
              data-testid="combat-specials-row"
              onContextMenu={openCombatHelp}
            >
              {specials.map((sp) => {
                const meta = fmtSpecialMeta(sp);
                return (
                  <button
                    key={sp.activeId}
                    type="button"
                    aria-disabled={!sp.enabled || undefined}
                    title={sp.disabledReason ?? sp.desc}
                    className="chrome-action-btn"
                    data-testid={`combat-special-item-${sp.activeId}`}
                    onClick={() => send(sp.command)}
                    onContextMenu={openCombatHelp}
                  >
                    {sn('inline-row', sn('special-tag', '绝'), bd(sp.name))}
                    {meta ? sn('dim-sm', meta) : null}
                  </button>
                );
              })}
            </div>
          ) : null}

          {dvt(
            'combat-deck-row',
            'combat-deck-row-1',
            pb(attackAction.label, () => send(attackAction.command), 'combat-attack-btn'),
            hasFp
              ? pb(deck.inhaleAction.label, () => send(deck.inhaleAction.command), 'combat-inhale-btn', { d: !deck.inhaleAction.enabled, t: deck.inhaleAction.disabledReason })
              : null,
            pb('自动', s.startAutoCombat, 'combat-auto-btn'),
            !needsRow2 ? fleeBtn : null,
          )}

          {needsRow2
            ? dvt(
                'combat-deck-row',
                'combat-deck-row-2',
                hasFpPlus ? (
                  <CyclingTextControl
                    options={deck.fpPlusCycle.options.map((o) => ({ label: o.label, value: o.value }))}
                    currentValue={deck.fpPlusCycle.currentValue}
                    className="chrome-action-btn is-pill"
                    testId="combat-fp-plus-cycle"
                    onSelectImmediate={(value) => send({ type: 'SET_FP_PLUS', value }, { debounceSave: true })}
                  />
                ) : null,
                hasCombatItems ? pb('吃药', () => toggleCombatSub('combat_items'), 'combat-items-btn', { a: quickDrawer?.kind === 'combat_items' }) : null,
                hasSwitchSkills ? pb('换招', () => toggleCombatSub('combat_switch'), 'combat-switch-btn', { a: quickDrawer?.kind === 'combat_switch' }) : null,
                fleeBtn,
              )
            : null}
        </section>
      </>
    );
  }

  const p = state.player;
  const derived = derivePlayerStats(p, registry);
  const { exp: liveExp, pot: livePot, gold: liveGold, overrides: liveOverrides } = buildLiveResources(p, liveIdlePreview);

  const roomSummary = selectRoomQuickSummary(state, registry);
  const restVm = selectRestMenuPreview(state, registry);
  const nextStepHint = selectNextStepHint(state, registry, liveOverrides);
  const npcSheet = quickDrawer?.kind === 'npc' ? selectNpcTextSheet(state, quickDrawer.npcId, registry, liveOverrides) : null;
  const hasAnyInjury = p.hp < p.maxhp || p.maxhp < derived.fullHp;
  const liveExpPerHour = liveIdlePreview?.expPerHour ?? restVm.idleRates.expPerHour;
  const isExploreDrawerOpen = (quickDrawer?.kind === 'npc' && Boolean(npcSheet)) || quickDrawer?.kind === 'cultivate';

  const backTargetId = roomSummary.backLink?.targetNodeId;
  const exitsByDir: Record<string, RoomQuickExitItem[]> = {};
  for (const ex of roomSummary.exits) {
    (exitsByDir[ex.dir] ??= []).push(ex);
  }

  const seenExitTargets = new Set<string>();
  let backMarked = false;

  const renderExitBtn = (ex: RoomQuickExitItem, idx: number, dirCount: number) => {
    const isFirstForTarget = !seenExitTargets.has(ex.targetNodeId);
    seenExitTargets.add(ex.targetNodeId);
    const isBack = !backMarked && ex.targetNodeId === backTargetId;
    if (isBack) backMarked = true;
    const dirWord = COMPASS_DIR_LABELS[ex.dir] ?? ex.dir;
    const dirPrefix = dirCount >= 2 ? `${dirWord}${idx + 1}` : dirWord;
    return (
      <button
        key={`${ex.dir}_${ex.targetNodeId}_${idx}`}
        type="button"
        disabled={!ex.enabled}
        className="chrome-action-btn compass-btn"
        title={ex.disabledReason}
        data-testid={isFirstForTarget ? `quick-exit-${ex.targetNodeId}` : `quick-exit-${ex.targetNodeId}-${ex.dir}-${idx}`}
        data-dir={ex.dir}
        data-back={isBack ? 'true' : undefined}
        onClick={() => send({ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir })}
      >
        {sn('compass-dir-tag', `${dirPrefix}·`)}
        {ex.label}
        {isBack ? sn('compass-dir-tag', '(回)') : null}
      </button>
    );
  };

  const renderDirList = (dir: string) => {
    const list = exitsByDir[dir] ?? [];
    return list.map((ex, idx) => renderExitBtn(ex, idx, list.length));
  };

  const renderTriBand = (
    l: 'northwest' | 'southwest',
    m: 'north' | 'south',
    r: 'northeast' | 'southeast',
    tid: string,
  ) => {
    const slots = [l, m, r].filter((d) => (exitsByDir[d]?.length ?? 0) > 0);
    if (!slots.length) return null;
    if (slots.length === 2) {
      return dvt(
        'compass-dual-grid',
        tid,
        dv(`compass-slot-left${slots[0] === m ? ' is-center' : ''}`, renderDirList(slots[0]!)),
        dv(`compass-slot-right${slots[1] === m ? ' is-center' : ''}`, renderDirList(slots[1]!)),
      );
    }
    const cls = slots.length === 1 ? (slots[0] === l ? 'is-left' : slots[0] === r ? 'is-right' : 'is-center') : 'is-spread';
    return dvt(`compass-band ${cls}`, tid, slots.map((d) => <Fragment key={d}>{renderDirList(d)}</Fragment>));
  };

  const auxDirsPresent = COMPASS_AUX_DIRS.filter((d) => (exitsByDir[d]?.length ?? 0) > 0);
  const unmatchedBackLink =
    roomSummary.backLink && !roomSummary.exits.some((e) => e.targetNodeId === roomSummary.backLink!.targetNodeId)
      ? roomSummary.backLink
      : null;
  const hasAuxBand = auxDirsPresent.length > 0 || Boolean(unmatchedBackLink);

  const { autoRecover: ar, meditate: md, rest: rs, hasActiveSectForce: hasForce } = restVm;
  const isMeditateRefill = md.recommendedMode === 'refill';
  const restRows: Array<[string, string, string, boolean, () => void]> = [
    [
      'quick-auto-recover-btn',
      '一键恢复',
      ar.enabled
        ? ar.usesRestSpot === 'inn'
          ? '客栈全满（含内伤）'
          : ar.usesRestSpot === 'bed'
            ? '床榻回外伤内力'
            : '运功回血回内'
        : (ar.disabledReason ?? '气血内力已满'),
      ar.enabled,
      () => send({ type: 'AUTO_RECOVER' }),
    ],
    [
      'quick-meditate-fp-btn',
      hasForce && isMeditateRefill ? '打坐回气' : '打坐修内',
      !hasForce
        ? '需先装内功，如「归元吐纳功」'
        : md.enabled
          ? isMeditateRefill
            ? `回满内力 ${md.currentFp}/${md.maxFp}`
            : `上限 ${md.maxFp}→${md.fullFp} · 增血限`
          : (md.disabledReason ?? ''),
      hasForce && md.enabled,
      () => s.runInstantBatch({ kind: 'meditate_fp', meditateMode: isMeditateRefill ? 'refill' : 'breakthrough', maxSteps: 50000, granularity: 'until_stop' }),
    ],
  ];

  if (rs.spot !== null) {
    const isInn = rs.spot === 'inn';
    restRows.push([
      'quick-rest-inn-btn',
      isInn ? '客栈休息' : '床榻小憩',
      rs.enabled ? (isInn ? '回满血、内伤与内力' : '回外伤与内力') : (rs.disabledReason ?? ''),
      rs.enabled,
      () => send({ type: 'REST_AT_INN', duration: 'nap' }),
    ]);
  }

  const maxRestFpPlus = Math.min(p.maxfp, Math.floor(derived.slots.force.effectiveLevel / 2));
  const restFpPlusOptions = p.maxfp > 0 ? buildRestFpPlusOptions(maxRestFpPlus) : [];

  const npcSecs: React.JSX.Element[] = [];
  if (npcSheet) {
    const wrapSec = (
      key: 'learn' | 'forge' | 'shop_buy' | 'shop_pawn',
      testId: string,
      left: React.ReactNode,
      right: React.ReactNode,
      body: React.ReactNode,
      wrapHeader = false,
    ) => {
      const focused = activeNpcFocusSection === key;
      const el = (
        <div key={key} className={`item-row${focused ? ' npc-focused-section' : ''}`} data-testid={testId}>
          <div ref={focused ? npcFocusSectionRef : undefined} className={wrapHeader ? 'row-between row-wrap gap-b' : 'row-between'}>
            {left}
            {right}
          </div>
          {body}
        </div>
      );
      if (focused) npcSecs.unshift(el);
      else npcSecs.push(el);
    };

    if (npcSheet.teachableSkills.length > 0) {
      const learnedCount = Object.keys(p.skills).length;
      const maxLearned = registry.balance.character.max_learned_skills;
      const hasTuition = npcSheet.teachableSkills.some((sk) => (sk.tuitionGoldCost ?? 0) > 0);
      const showExpDeficitBanner = !npcSheet.teachableSkills.some((sk) => sk.canLearn) && npcSheet.blockedByExpMinReq != null;
      const condFootnotes = [
        ...new Set(
          npcSheet.teachableSkills
            .filter((sk) => !sk.canLearn && sk.blockedBy === 'condition' && sk.disabledReason && Array.from(sk.disabledReason).length > 9)
            .map((sk) => sk.disabledReason!),
        ),
      ];
      wrapSec(
        'learn',
        'npc-learn-section',
        snt(
          'meta-sm span-emphasis',
          'npc-learn-pot-line',
          `向师父学武（实战经验 ${fcn(liveExp)} · 潜能 ${fcn(livePot)}${hasTuition ? ` · 银两 ${fcn(liveGold)}两` : ''} · 已学 ${learnedCount}/${maxLearned} 门）`,
        ),
        seg(LEARN_GRANULARITY_OPTIONS, batchGranularity, s.setBatchGranularity, 'npc-learn-granularity', '学武方式', true, 'npc-learn-granularity-toggle'),
        <>
          {learnedCount >= 12 ? dvt('dim-sm', 'npc-learn-cap-hint', `已学 ${learnedCount}/${maxLearned} 门，宜主修`) : null}
          {showExpDeficitBanner
            ? dvt(
                'npc-exp-banner',
                'npc-learn-exp-banner',
                `实战经验不足（当前 ${fcn(liveExp)}，下级需 ${fcn(npcSheet.blockedByExpMinReq!)}）：交谈、义工、除恶或自动增长（约 +${Math.max(1, Math.round(liveExpPerHour / 60))}/分）`,
              )
            : null}
          {livePot === 0 ? dvt('dim-sm', 'npc-learn-zero-pot-hint', '潜能不足：等待自动增长、做日常义工或击败野外恶徒均可获得潜能') : null}
          {dv(
            'row-wrap',
            npcSheet.teachableSkills.map((sk) =>
              pb(
                sk.canLearn
                  ? `学 · ${sk.skillName} ${sk.currentLevel}/${sk.maxLevel}${(sk.tuitionGoldCost ?? 0) > 0 ? ` (${fcn(sk.tuitionGoldCost!)}两)` : ''}`
                  : `${sk.skillName} ${sk.currentLevel}/${sk.maxLevel}${formatShortLearnBlockTag(sk) ? ` · ${formatShortLearnBlockTag(sk)}` : ''}`,
                () => s.runInstantBatch({ kind: 'learn', npcId: npcSheet.npcId, skillId: sk.skillId, maxSteps: 5000 }),
                `learn-skill-${sk.skillId}`,
                { d: !sk.canLearn, t: sk.disabledReason, c: 'npc-skill-btn', k: sk.skillId },
              ),
            ),
          )}
          {condFootnotes.length > 0 ? dv('dim-sm', `解锁条件：${condFootnotes.join('；')}`) : null}
        </>,
        true,
      );
    }

    if (npcSheet.forge) {
      const f = npcSheet.forge;
      const curW = f.currentWeapon;
      const isInit = !f.hasCustomWeapon || !curW;
      const trimmed = forgeBaseName.trim();
      const nameCheck = trimmed ? validateCustomWeaponBaseName(trimmed) : null;
      const [minExp, goldCost, disabledReason, canAction] = isInit
        ? [f.forgeMinExp, f.forgeGoldCost, f.forgeDisabledReason, f.canForge && Boolean(nameCheck?.ok)]
        : [f.reforgeMinExp, f.reforgeGoldCost, f.reforgeDisabledReason, f.canReforge && (!trimmed || Boolean(nameCheck?.ok))];
      wrapSec(
        'forge',
        'npc-forge-section',
        sn('dim-note', '剑炉神兵'),
        sn('meta-sm', `银两 ${fcn(liveGold)} 两`),
        f.pendingWeapon && curW
          ? dvt(
              'soft-card',
              'forge-compare-box',
              dv('sub-note', '重铸出炉，请定夺：'),
              dvt('meta-sm', 'forge-compare-old', `旧兵：${formatCustomWeaponSummary(curW)}`),
              dvt('meta-sm span-heal', 'forge-compare-new', `新兵：${formatCustomWeaponSummary(f.pendingWeapon)}`),
              dv(
                'row-wrap gap-t',
                pb('保留旧兵', () => send({ type: 'RESOLVE_REFORGE', decision: 'keep_old' }), 'forge-keep-old-btn'),
                pb('换用新兵', () => send({ type: 'RESOLVE_REFORGE', decision: 'use_new' }), 'forge-use-new-btn', { a: true }),
              ),
            )
          : dv(
              'soft-card',
              !isInit ? dvt('meta-sm', 'forge-current-weapon', `当前神兵：${formatCustomWeaponSummary(curW)}`) : null,
              dv('dim-sm', `${isInit ? '初铸：' : '重铸（'}实战经验 ≥ ${fcn(minExp)} · ${fcn(goldCost)} 两${isInit ? '（2~4汉字）' : '）'}`),
              dv(
                'row-wrap gap-t gap-b',
                seg(FORGE_WEAPON_TYPE_OPTIONS, forgeWeaponType, setForgeWeaponType, 'forge-weapon-type', '神兵兵种', true),
                <input
                  type="text"
                  className="forge-name-input"
                  maxLength={4}
                  value={forgeBaseName}
                  onChange={(e) => setForgeBaseName(e.target.value)}
                  placeholder={isInit ? '如：青霜' : `留空沿用「${curW.baseName}」`}
                  aria-label="神兵名"
                  data-testid="forge-name-input"
                />,
              ),
              isInit && !trimmed ? dvt('dim-sm', 'forge-name-empty-hint', '请先输入 2~4 个汉字神兵名') : null,
              nameCheck && !nameCheck.ok ? dvt('span-damage dim-sm', 'forge-name-error', nameCheck.reason) : null,
              disabledReason ? dvt('dim-sm', 'forge-disabled-reason', disabledReason) : null,
              pb(
                `${isInit ? '铸造' : '重铸'}神兵（${fcn(goldCost)}两）`,
                () => {
                  if (isInit) {
                    if (!canAction || !nameCheck?.ok) return;
                    send({ type: 'FORGE_CUSTOM_WEAPON', npcId: npcSheet.npcId, weaponType: forgeWeaponType, baseName: nameCheck.normalized });
                    setForgeBaseName('');
                  } else {
                    setPendingConfirm({ kind: 'reforge' });
                  }
                },
                isInit ? 'forge-submit-btn' : 'forge-reforge-btn',
                { d: !canAction },
              ),
              !isInit && pendingConfirm?.kind === 'reforge'
                ? confirmBox(
                    'forge-reforge-confirm',
                    [
                      `${
                        forgeWeaponType !== curW.weaponType
                          ? `从「${WEAPON_TYPE_LABELS[curW.weaponType]}」跨兵种改铸为「${WEAPON_TYPE_LABELS[forgeWeaponType]}」！`
                          : `沿用原兵种「${WEAPON_TYPE_LABELS[forgeWeaponType]}」。`
                      }需 ${fcn(goldCost)} 两（${formatCustomWeaponDisplayName(curW)}出炉可留旧或换新，均计入重铸次数），确认？`,
                      '取消',
                      '确认开炉',
                    ],
                    () => {
                      send({
                        type: 'REFORGE_CUSTOM_WEAPON',
                        npcId: npcSheet.npcId,
                        weaponType: forgeWeaponType,
                        ...(nameCheck?.ok ? { baseName: nameCheck.normalized } : {}),
                      });
                      setForgeBaseName('');
                    },
                  )
                : null,
            ),
      );
    }

    const shopRow = (k: string, info: React.ReactNode, ...acts: React.ReactNode[]) =>
      dvk('shop-item-row', k, dv('shop-item-info', info), dv('shop-row-actions', ...acts));

    if (npcSheet.shop && npcSheet.shop.buyItems.length > 0) {
      const buy = (itemId: string, count: number) => send({ type: 'BUY_ITEM', npcId: npcSheet.npcId, itemId, count });
      wrapSec(
        'shop_buy',
        'shop-buy-section',
        sn('dim-note', '货架'),
        sn('meta-sm', `银两 ${liveGold} 两`),
        dv(
          'rest-cmd-list',
          npcSheet.shop.buyItems.map((it) =>
            shopRow(
              it.itemId,
              <>{dv('', bd(it.name), ' ', sn('dim-sm', it.effectBrief))}{it.disabledReason ? dv('dim-sm', it.disabledReason) : null}</>,
              cb(`${it.unitPrice}两·买`, () => buy(it.itemId, 1), `shop-buy-${it.itemId}`, { d: !it.canBuy }),
              it.stackable && it.canBuy && liveGold >= it.unitPrice * 5
                ? cb('×5', () => buy(it.itemId, 5), `shop-buy5-${it.itemId}`, { c: 'meta-sm' })
                : null,
            ),
          ),
        ),
      );
    }

    if (npcSheet.shop?.canPawnSell) {
      const sell = (itemId: string, count: number) => send({ type: 'SELL_ITEM', npcId: npcSheet.npcId, itemId, count });
      wrapSec(
        'shop_pawn',
        'shop-pawn-section',
        sn('dim-note', '典当换银（7折）'),
        sn('meta-sm', `现有 ${liveGold} 两`),
        <>
          {npcSheet.shop.pawnItems.length === 0
            ? dv('dim-sm', '暂无可典当物品。')
            : dv(
                'rest-cmd-list',
                npcSheet.shop.pawnItems.map((it) => {
                  const total = it.unitSellPrice * it.quantity;
                  return shopRow(
                    it.itemId,
                    <>{bd(it.name)}{it.quantity > 1 ? ` ×${it.quantity}` : ''}</>,
                    cb(`当1(+${fcn(it.unitSellPrice)}两)`, () => sell(it.itemId, 1), `shop-sell-${it.itemId}`),
                    it.quantity > 1
                      ? cb(
                          `全当(+${fcn(total)}两)`,
                          () => {
                            if (it.quantity >= 3 || total >= 100) {
                              setPendingConfirm({ kind: 'pawn', itemId: it.itemId, name: it.name, quantity: it.quantity, totalGold: total });
                            } else {
                              clrConfirm();
                              sell(it.itemId, it.quantity);
                            }
                          },
                          `shop-sell-all-${it.itemId}`,
                          { c: 'meta-sm' },
                        )
                      : null,
                  );
                }),
              )}
          {pendingConfirm?.kind === 'pawn'
            ? confirmBox(
                'shop-pawn-all-confirm',
                [`全当【${pendingConfirm.name}】×${pendingConfirm.quantity}（得 ${fcn(pendingConfirm.totalGold)} 两）？不可赎回。`, '取消', '确认全当'],
                () => sell(pendingConfirm.itemId, pendingConfirm.quantity),
              )
            : null}
        </>,
      );
    }
  }

  return (
    <>
      {quickDrawer?.kind === 'npc' && npcSheet
        ? drawerBox(
            'quick-npc-sheet',
            <>
              {bd(`${npcSheet.title ? `${npcSheet.title} · ` : ''}${npcSheet.name}`)}{' '}
              {snt('sub-note', 'npc-sheet-realm', npcSheet.realmHint ? `${npcSheet.realmName}（${npcSheet.realmHint}）` : npcSheet.realmName)}
            </>,
            <>
              {dv('dim-sm npc-look-note', npcSheet.lookDesc)}
              {npcSheet.actions.length > 0 ? (
                <div
                  ref={activeNpcFocusSection === 'bounty' ? npcFocusSectionRef : undefined}
                  className={activeNpcFocusSection === 'bounty' ? 'npc-focused-section' : undefined}
                >
                  {dv(
                    'row-wrap',
                    npcSheet.actions.map((act, idx) =>
                      pb(
                        act.command.type === 'START_COMBAT' && act.command.mode === 'spar' ? '切磋(不掉血)' : act.label,
                        () => {
                          if (act.confirmSpec) setPendingConfirm({ kind: 'npc', command: act.command, spec: act.confirmSpec });
                          else {
                            clrConfirm();
                            send(act.command);
                          }
                        },
                        `npc-action-${act.command.type}`,
                        {
                          d: Boolean(act.disabledReason),
                          a: activeNpcFocusSection === 'bounty' && (act.command.type === 'ACCEPT_BOUNTY' || act.command.type === 'CLAIM_BOUNTY'),
                          t: act.disabledReason,
                          k: idx,
                        },
                      ),
                    ),
                  )}
                  {npcSheet.actions
                    .filter((act) => Boolean(act.disabledReason))
                    .map((act, idx) =>
                      dvk('dim-sm', idx, snt('', `npc-action-reason-${act.command.type}`, `${act.label}：${act.disabledReason}`)),
                    )}
                  {npcSheet.actions.some((act) => act.command.type === 'START_COMBAT' && act.command.mode === 'spar')
                    ? dvt('dim-sm', 'npc-spar-growth-hint', '切磋可获少量实战经验与武功进度（免耗潜能）；决斗恶徒奖励更丰厚')
                    : null}
                </div>
              ) : null}

              {pendingConfirm?.kind === 'npc'
                ? confirmBox('npc-duel-warn', pendingConfirm.spec, () => send(pendingConfirm.command))
                : null}

              {npcSecs}
            </>,
            closeDrawer,
            npcDrawerPanelRef,
          )
        : null}

      {quickDrawer?.kind === 'cultivate'
        ? drawerBox(
            'quick-cultivate-drawer',
            bd('休整'),
            <>
              {dv(
                'meta-sm',
                `气血 ${p.hp}/${p.maxhp}`,
                p.maxhp < derived.fullHp ? sn('span-damage', `（满${derived.fullHp} · 内伤-${derived.fullHp - p.maxhp}）`) : null,
                p.maxfp > 0 || hasForce ? ` · 内力 ${p.fp}/${p.maxfp}` : '',
                ` · 潜能 ${livePot}`,
              )}

              {dv(
                'rest-cmd-list',
                restRows.map(([testId, title, meta, enabled, onRun]) => (
                  <button
                    key={testId}
                    type="button"
                    className="rest-cmd-row"
                    disabled={!enabled}
                    data-testid={testId}
                    onClick={() => {
                      closeDrawer();
                      onRun();
                    }}
                  >
                    {sn('rest-cmd-title', title)}
                    {sn('rest-cmd-meta', meta)}
                  </button>
                )),
              )}

              {p.maxfp > 0
                ? dvt(
                    'rest-fp-plus-box',
                    'rest-fp-plus-section',
                    dv(
                      'row-between',
                      sn('meta-sm', bd('加力'), p.fpPlus > 0 ? `（当前 +${p.fpPlus}）` : ''),
                      seg(
                        restFpPlusOptions,
                        p.fpPlus,
                        (value) => send({ type: 'SET_FP_PLUS', value }, { debounceSave: true }),
                        'rest-fp-plus',
                        '战外加力',
                        true,
                      ),
                    ),
                    dv('dim-sm', '每次出招多耗内力换额外伤害'),
                  )
                : null}

              {dvt('dim-sm gap-t', 'rest-idle-rate-note', formatIdleRateSummary(restVm.idleRates, registry.balance.clock.offline_cap_sec, registry.balance.clock.offline_advances_age))}
            </>,
            closeDrawer,
          )
        : null}

      {!isExploreDrawerOpen
        ? dv(
            'context-dock',
            nextStepHint ? dvt('next-step-hint', 'next-step-hint', nextStepHint) : null,
            dvt(
              'context-quick-row',
              'exploration-entity-row',
              sn('dock-row-label', roomSummary.npcs.length > 0 ? '人物' : '静修'),
              dv(
                'dock-row-items',
                roomSummary.npcs.map((npc) => {
                  const badge = getNpcRoleBadge(npc, state, registry);
                  return pb(
                    <>{npc.name}{badge ? sn('npc-role-badge', `·${badge}`) : null}</>,
                    () => onToggleDrawer({ kind: 'npc', npcId: npc.npcId }),
                    `quick-npc-direct-${npc.npcId}`,
                    { c: 'dock-npc-btn', k: npc.npcId },
                  );
                }),
              ),
              cb(
                hasAnyInjury ? '休整·伤' : '休整',
                () => onToggleDrawer({ kind: 'cultivate' }),
                'quick-cultivate-btn',
                hasAnyInjury ? { c: 'span-damage' } : undefined,
              ),
            ),
            <div className="compass-dock" aria-label="去向罗盘" data-testid="exploration-quick-row">
              {renderTriBand('northwest', 'north', 'northeast', 'compass-band-north')}
              {dvt(
                'compass-center-grid',
                'compass-band-we',
                dv('compass-slot-left', renderDirList('west')),
                snt('compass-center-anchor', 'compass-center-anchor', `· ${roomSummary.nodeName} ·`),
                dv('compass-slot-right', renderDirList('east')),
              )}
              {renderTriBand('southwest', 'south', 'southeast', 'compass-band-south')}
              {hasAuxBand
                ? dvt(
                    'compass-band is-center',
                    'compass-band-aux',
                    auxDirsPresent.map((d) => <Fragment key={d}>{renderDirList(d)}</Fragment>),
                    unmatchedBackLink ? (
                      <button
                        type="button"
                        className="chrome-action-btn compass-btn"
                        data-testid={`quick-exit-${unmatchedBackLink.targetNodeId}`}
                        data-back="true"
                        onClick={() => send({ type: 'GO_BACK' })}
                      >
                        {sn('compass-dir-tag', '返回·')}
                        {unmatchedBackLink.label.replace(/^(?:←\s*)?返回\s*/, '')}
                      </button>
                    ) : null,
                  )
                : null}
            </div>,
          )
        : null}
    </>
  );
}
