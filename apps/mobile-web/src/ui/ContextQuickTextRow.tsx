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
import { CyclingTextControl, cb, dv, pb, seg } from './CyclingTextControl.js';
import { describeCombatStatus, mapStatusKindWord } from './PureTextStatusHeader.js';
import { mkConfirm, renderDirectConfirm } from './TwoStepConfirmPrompt.js';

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

const FORGE_WEAPON_TYPE_OPTIONS: ReadonlyArray<{ label: string; value: WeaponType }> = (
  ['sword', 'blade', 'staff', 'whip'] as const
).map((value) => ({ label: WEAPON_TYPE_LABELS[value], value }));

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

function formatShortLearnBlockTag(sk: NpcTextVM['teachableSkills'][number]): string {
  if (sk.blockedBy === 'exp') return sk.expReq ? `需经验${formatCompactNumber(sk.expReq)}` : '经验不足';
  if (sk.blockedBy === 'gold') return sk.tuitionGoldCost ? `需${formatCompactNumber(sk.tuitionGoldCost)}两` : '银两不足';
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
  return r.startsWith('已缴械') ? '已缴械' : r.replace(/^冷却/, '冷').replace(/^内力需/, '内需');
}

function helpList(tid: string, title: string, rows: ReadonlyArray<readonly [string, string]>): React.JSX.Element {
  return dv(
    '',
    <>
      {dv('section-label', title)}
      {rows.map(([k, v], i) => dv('dim-sm', <><strong>{k}</strong>：{v}</>, undefined, i))}
    </>,
    tid,
  );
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
      {dv(
        'row-between quick-drawer-header',
        <>
          <div>{header}</div>
          {dv('inline-row', cb('收起', onClose, undefined, false, false, 'drawer-close-btn'))}
        </>,
      )}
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
  const { registry, quickDrawer, batchGranularity, isPlayingBeats, presentedCombatMeta, autoCombatActive, autoCombatNotice } = s;
  const onToggleDrawer = s.toggleQuickDrawer;
  const onDispatchCommand = (cmd: GameCommand, opts?: { debounceSave?: boolean }) => s.dispatchCommand(cmd, opts);
  const [pendingConfirm, setPendingConfirm] = useState<NpcPendingConfirm>(null);
  const clrConfirm = () => setPendingConfirm(null);
  const confirmBox = (pfx: string, spec: ConfirmSpec, onOk: () => void) =>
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
    if (npcDrawerPanelRef.current) {
      npcDrawerPanelRef.current.scrollTop = 0;
    }
    if (activeNpcFocusSection && npcFocusSectionRef.current) {
      npcFocusSectionRef.current.scrollIntoView?.({ block: 'nearest' });
    }
  }, [activeNpcDrawerId, activeNpcFocusSection]);

  if (state.activeDialogue !== null) return null;

  const closeDrawer = () => onToggleDrawer(null);

  if (state.activeCombat === null && isPlayingBeats && presentedCombatMeta !== null) {
    return (
      <section className="combat-deck" aria-label="招式播放中" data-testid="combat-finishing-deck">
        <div className="combat-deck-row">
          <span className="sub-note">招式播放中…</span>
          {pb('跳过动画', s.fastForwardBeats)}
        </div>
      </section>
    );
  }

  if (state.activeCombat !== null) {
    const deck = selectCombatTextDeck(state, registry);
    if (!deck) return null;

    if (deck.phase === 'post_combat_choice' && !isPlayingBeats) {
      return (
        <div className="context-dock">
          <div className="context-quick-row" data-testid="post-combat-footer-hint">
            <span className="sub-note">已败对手，请在上方选饶命或击杀</span>
          </div>
        </div>
      );
    }

    // #394 Redline 5: Active auto-combat collapses deck into a single 44px thumb-zone stop strip
    if (autoCombatActive && deck.phase === 'active') {
      return (
        <section className="combat-deck" aria-label="自动战斗托管中" data-testid="combat-command-deck">
          <div className="combat-deck-row" style={{ alignItems: 'center' }} data-testid="combat-auto-bar">
            <span className="sub-note" style={{ flex: '1 1 auto' }}>
              托管出招中 · 第 {presentedCombatMeta?.round ?? deck.round} 合
            </span>
            {pb('停止自动', () => s.stopAutoCombat(), 'combat-stop-auto-btn', false, true, undefined, undefined, undefined, { flex: '0 0 auto', padding: '0 14px' })}
          </div>
        </section>
      );
    }

    const ac = state.activeCombat;
    const combatItems = selectInventoryTextList(state, registry).items.filter((i) => i.usableInCombat);
    const combatDerived = derivePlayerStats(state.player, registry);
    const switchableSkills = selectSkillsTextList(state, registry).filter((s) => !s.isBasic && s.slotCategory !== 'knowledge');
    const isSparMode = ac.mode === 'spar';
    const isBal = state.config.combatFreeActionMode === 'balanced';
    const hasFp = state.player.maxfp > 0 || state.player.fp > 0;
    const hasFpPlus = hasFp && deck.fpPlusCycle.options.length > 1;
    const hasSpecials = deck.specials.length > 0;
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
    const fleeBtn = pb(
      deck.fleeAction.label,
      () => onDispatchCommand(deck.fleeAction.command),
      'combat-flee-btn',
      !deck.fleeAction.enabled,
      false,
      deck.fleeAction.disabledReason,
    );

    const renderCombatHelpDrawer = () => {
      const ctrlNotes: Array<readonly [string, string]> = [
        [deck.attackAction.label, deck.playerStunRounds > 0 ? '定身跳过本合' : '用已装招式出招'],
      ];
      if (hasFp) ctrlNotes.push(['吸气', `耗内回血·${isBal ? '耗合' : '免合'}`]);
      ctrlNotes.push(['自动', '托管出招，遇险暂停']);
      if (hasFpPlus) ctrlNotes.push(['加力', '增伤耗内，长按归零']);
      if (hasCombatItems) ctrlNotes.push(['吃药', `服药疗伤·${isBal ? '每合限1' : '免合'}`]);
      if (hasSwitchSkills) ctrlNotes.push(['换招', '战中切招·免合']);
      ctrlNotes.push([deck.fleeAction.label, isSparMode ? '随时收手回满' : '脱战(首领/定身不可)']);
      ctrlNotes.push([`${isPlayingBeats ? '快进/' : ''}回放/速度`, '看战报/切速度']);

      const statusNotes: Array<readonly [string, string]> = [];
      if (ac.playerStunRounds > 0) statusNotes.push([`自身停手(${ac.playerStunRounds}合)`, '无法出招']);
      if (ac.enemyStunRounds > 0) statusNotes.push([`${deck.enemyName}定身(${ac.enemyStunRounds}合)`, '暂难反击']);
      for (const st of ac.activeStatuses ?? []) {
        if (st.remainingRounds > 0) {
          statusNotes.push([
            `${st.side === 'player' ? '自身' : deck.enemyName}${mapStatusKindWord(st)}(${st.remainingRounds}合)`,
            describeCombatStatus(st),
          ]);
        }
      }

      return drawerBox(
        'combat-help-drawer',
        <strong>战斗说明</strong>,
        <>
          <div data-testid="combat-help-specials">
            {dv('section-label', '本战绝招')}
            {hasSpecials
              ? deck.specials.map((sp) =>
                  dv(
                    'item-row',
                    <>
                      <div>
                        <span className="special-tag">绝</span> <strong>{sp.name}</strong>{' '}
                        <span className="dim-sm">（{sp.skillName}）</span>
                      </div>
                      {dv(
                        'dim-sm',
                        [
                          fmtSpCost(sp) || '不耗内',
                          sp.cooldownRounds > 0 ? `冷${sp.cooldownRounds}合` : '无冷',
                          sp.enabled ? '可用' : (sp.disabledReason ?? ''),
                        ]
                          .filter(Boolean)
                          .join(' · '),
                      )}
                      {dv('sub-note', sp.desc)}
                    </>,
                    undefined,
                    sp.activeId,
                  ),
                )
              : dv('dim-sm', '当前未装配带绝招的门派武功，在「武学」装配门派招式即自动上场。')}
          </div>
          {helpList('combat-help-controls', '本战操作', ctrlNotes)}
          {statusNotes.length > 0 ? helpList('combat-help-statuses', '当前状态', statusNotes) : null}
        </>,
        closeDrawer,
      );
    };

    return (
      <>
        {quickDrawer?.kind === 'combat_help' ? renderCombatHelpDrawer() : null}

        {quickDrawer?.kind === 'combat_items'
          ? drawerBox(
              'combat-items-drawer',
              <>
                <strong>吃药</strong>{' '}
                <span className="dim-sm">{isBal ? '每合限1次 · 不耗回合' : '不耗回合'}</span>
              </>,
              dv(
                'row-wrap',
                combatItems.map((it) =>
                  pb(
                    `${it.name} ×${it.quantity}${it.effectBrief ? ` · ${it.effectBrief}` : ''}`,
                    () => onDispatchCommand({ type: 'COMBAT_USE_ITEM', itemId: it.itemId }),
                    `combat-item-${it.itemId}`,
                    false,
                    false,
                    undefined,
                    undefined,
                    it.itemId,
                  ),
                ),
              ),
              closeDrawer,
            )
          : null}

        {quickDrawer?.kind === 'combat_switch'
          ? drawerBox(
              'combat-switch-drawer',
              <>
                <strong>战中换招</strong> <span className="dim-sm">不耗回合</span>
              </>,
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
                        () => onDispatchCommand({ type: 'COMBAT_SWITCH_SKILL', slot, skillId: isPrimary ? null : sk.skillId }),
                        `combat-switch-primary-${sk.skillId}`,
                      )}
                      {canParry
                        ? pb(
                            isParry ? `卸招架(${sk.name})` : `设招架(${sk.name})`,
                            () => onDispatchCommand({ type: 'COMBAT_SWITCH_SKILL', slot: 'parry', skillId: isParry ? null : sk.skillId }),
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
          {autoCombatNotice ? dv('span-damage dim-sm', autoCombatNotice, 'combat-auto-notice') : null}

          {hasSpecials ? (
            <div
              className={`combat-specials-grid${deck.specials.length === 1 ? ' is-single' : ''}`}
              data-testid="combat-specials-row"
              onContextMenu={openCombatHelp}
            >
              {deck.specials.map((sp) => {
                const meta = fmtSpecialMeta(sp);
                return (
                  <button
                    key={sp.activeId}
                    type="button"
                    disabled={!sp.enabled}
                    title={sp.disabledReason ?? sp.desc}
                    className="chrome-action-btn"
                    data-testid={`combat-special-item-${sp.activeId}`}
                    onClick={() => onDispatchCommand(sp.command)}
                    onContextMenu={openCombatHelp}
                  >
                    <span className="inline-row">
                      <span className="special-tag">绝</span>
                      <strong>{sp.name}</strong>
                    </span>
                    {meta ? <span className="dim-sm">{meta}</span> : null}
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="combat-deck-row" data-testid="combat-deck-row-1">
            {pb(deck.attackAction.label, () => onDispatchCommand(deck.attackAction.command), 'combat-attack-btn')}
            {hasFp
              ? pb(
                  deck.inhaleAction.label,
                  () => onDispatchCommand(deck.inhaleAction.command),
                  'combat-inhale-btn',
                  !deck.inhaleAction.enabled,
                  false,
                  deck.inhaleAction.disabledReason,
                )
              : null}
            {pb('自动', s.startAutoCombat, 'combat-auto-btn')}
            {!needsRow2 ? fleeBtn : null}
          </div>

          {needsRow2 ? (
            <div className="combat-deck-row" data-testid="combat-deck-row-2">
              {hasFpPlus ? (
                <CyclingTextControl
                  options={deck.fpPlusCycle.options.map((o) => ({ label: o.label, value: o.value }))}
                  currentValue={deck.fpPlusCycle.currentValue}
                  className="chrome-action-btn is-pill"
                  testId="combat-fp-plus-cycle"
                  onSelectImmediate={(value) =>
                    onDispatchCommand({ type: 'SET_FP_PLUS', value }, { debounceSave: true })
                  }
                />
              ) : null}
              {hasCombatItems
                ? pb('吃药', () => toggleCombatSub('combat_items'), 'combat-items-btn', false, quickDrawer?.kind === 'combat_items')
                : null}
              {hasSwitchSkills
                ? pb('换招', () => toggleCombatSub('combat_switch'), 'combat-switch-btn', false, quickDrawer?.kind === 'combat_switch')
                : null}
              {fleeBtn}
            </div>
          ) : null}
        </section>
      </>
    );
  }

  const p = state.player;
  const derived = derivePlayerStats(p, registry);
  const { exp: liveExp, pot: livePot, gold: liveGold, overrides: liveOverrides } =
    buildLiveResources(p, liveIdlePreview);

  const roomSummary = selectRoomQuickSummary(state, registry);
  const restVm = selectRestMenuPreview(state, registry);
  const nextStepHint = selectNextStepHint(state, registry, liveOverrides);
  const npcSheet =
    quickDrawer?.kind === 'npc'
      ? selectNpcTextSheet(state, quickDrawer.npcId, registry, liveOverrides)
      : null;
  const hasAnyInjury = p.hp < p.maxhp || p.maxhp < derived.fullHp;
  const liveExpPerHour = liveIdlePreview?.expPerHour ?? restVm.idleRates.expPerHour;
  const isExploreDrawerOpen =
    (quickDrawer?.kind === 'npc' && Boolean(npcSheet)) || quickDrawer?.kind === 'cultivate';

  const backTargetId = roomSummary.backLink?.targetNodeId;
  const exitsByDir: Record<string, RoomQuickExitItem[]> = {};
  for (const ex of roomSummary.exits) {
    const bucket = exitsByDir[ex.dir];
    if (bucket) bucket.push(ex);
    else exitsByDir[ex.dir] = [ex];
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
    const testId = isFirstForTarget
      ? `quick-exit-${ex.targetNodeId}`
      : `quick-exit-${ex.targetNodeId}-${ex.dir}-${idx}`;
    return (
      <button
        key={`${ex.dir}_${ex.targetNodeId}_${idx}`}
        type="button"
        disabled={!ex.enabled}
        className="chrome-action-btn compass-btn"
        title={ex.disabledReason}
        data-testid={testId}
        data-dir={ex.dir}
        data-back={isBack ? 'true' : undefined}
        onClick={() =>
          onDispatchCommand({ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir })
        }
      >
        <span className="compass-dir-tag">{dirPrefix}·</span>
        {ex.label}
        {isBack ? <span className="compass-dir-tag">(回)</span> : null}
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
      return dv(
        'compass-dual-grid',
        <>
          {dv(`compass-slot-left${slots[0] === m ? ' is-center' : ''}`, renderDirList(slots[0]!))}
          {dv(`compass-slot-right${slots[1] === m ? ' is-center' : ''}`, renderDirList(slots[1]!))}
        </>,
        tid,
      );
    }
    const cls = slots.length === 1 ? (slots[0] === l ? 'is-left' : slots[0] === r ? 'is-right' : 'is-center') : 'is-spread';
    return dv(`compass-band ${cls}`, slots.map((d) => <Fragment key={d}>{renderDirList(d)}</Fragment>), tid);
  };

  const auxDirsPresent = COMPASS_AUX_DIRS.filter((d) => (exitsByDir[d]?.length ?? 0) > 0);
  const unmatchedBackLink =
    roomSummary.backLink &&
    !roomSummary.exits.some((e) => e.targetNodeId === roomSummary.backLink!.targetNodeId)
      ? roomSummary.backLink
      : null;
  const hasAuxBand = auxDirsPresent.length > 0 || Boolean(unmatchedBackLink);

  const { autoRecover: ar, meditate: md, rest: rs } = restVm;
  const isMeditateRefill = md.recommendedMode === 'refill';
  const restRows: Array<[string, string, string, boolean, () => void]> = [
    [
      'quick-auto-recover-btn',
      '一键恢复',
      ar.enabled
        ? ar.usesRestSpot === 'inn'
          ? '客栈免费全满（含内伤）'
          : ar.usesRestSpot === 'bed'
            ? '床榻回满外伤内力'
            : '自动运功回血回内'
        : (ar.disabledReason ?? '气血内力已满'),
      ar.enabled,
      () => onDispatchCommand({ type: 'AUTO_RECOVER' }),
    ],
    [
      'quick-meditate-fp-btn',
      restVm.hasActiveSectForce && isMeditateRefill ? '打坐回气' : '打坐修内',
      !restVm.hasActiveSectForce
        ? '需先装内功，如「归元吐纳功」'
        : md.enabled
          ? isMeditateRefill
            ? `回满内力 ${md.currentFp}/${md.maxFp}`
            : `上限 ${md.maxFp}→${md.fullFp} · 免费增血限`
          : (md.disabledReason ?? ''),
      restVm.hasActiveSectForce && md.enabled,
      () =>
        s.runInstantBatch({
          kind: 'meditate_fp',
          meditateMode: isMeditateRefill ? 'refill' : 'breakthrough',
          maxSteps: 50000,
          granularity: 'until_stop',
        }),
    ],
  ];

  if (rs.spot !== null) {
    const isInn = rs.spot === 'inn';
    restRows.push([
      'quick-rest-inn-btn',
      isInn ? '客栈休息' : '床榻小憩',
      rs.enabled ? (isInn ? '回满气血、内伤与内力' : '回满外伤与内力') : (rs.disabledReason ?? ''),
      rs.enabled,
      () => onDispatchCommand({ type: 'REST_AT_INN', duration: 'nap' }),
    ]);
  }

  const maxRestFpPlus = Math.min(p.maxfp, Math.floor(derived.slots.force.effectiveLevel / 2));
  const restFpPlusOptions = p.maxfp > 0 ? buildRestFpPlusOptions(maxRestFpPlus) : [];

  const idleRateNote = formatIdleRateSummary(
    restVm.idleRates,
    registry.balance.clock.offline_cap_sec,
    registry.balance.clock.offline_advances_age,
  );

  return (
    <>
      {quickDrawer?.kind === 'npc' && npcSheet
        ? drawerBox(
            'quick-npc-sheet',
            <>
              <strong>
                {npcSheet.title ? `${npcSheet.title} · ` : ''}
                {npcSheet.name}
              </strong>{' '}
              <span className="sub-note" data-testid="npc-sheet-realm">
                {npcSheet.realmHint ? `${npcSheet.realmName}（${npcSheet.realmHint}）` : npcSheet.realmName}
              </span>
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
                            onDispatchCommand(act.command);
                          }
                        },
                        `npc-action-${act.command.type}`,
                        Boolean(act.disabledReason),
                        activeNpcFocusSection === 'bounty' &&
                          (act.command.type === 'ACCEPT_BOUNTY' || act.command.type === 'CLAIM_BOUNTY'),
                        act.disabledReason,
                        undefined,
                        idx,
                      ),
                    ),
                  )}
                  {npcSheet.actions
                    .filter((act) => Boolean(act.disabledReason))
                    .map((act, idx) =>
                      dv('dim-sm', `${act.label}：${act.disabledReason}`, `npc-action-reason-${act.command.type}`, idx),
                    )}
                  {npcSheet.actions.some((act) => act.command.type === 'START_COMBAT' && act.command.mode === 'spar')
                    ? dv('dim-sm', '切磋可获少量实战经验与招式熟练；决斗恶徒奖励更丰厚', 'npc-spar-growth-hint')
                    : null}
                </div>
              ) : null}

              {pendingConfirm?.kind === 'npc'
                ? confirmBox('npc-duel-warn', pendingConfirm.spec, () => onDispatchCommand(pendingConfirm.command))
                : null}

          {(() => {
            const sectionNodes: Partial<Record<'learn' | 'forge' | 'shop_buy' | 'shop_pawn', React.JSX.Element>> = {};
            const wrapSec = (
              key: 'learn' | 'forge' | 'shop_buy' | 'shop_pawn',
              testId: string,
              left: React.ReactNode,
              right: React.ReactNode,
              body: React.ReactNode,
              wrapHeader = false,
            ) => {
              const focused = activeNpcFocusSection === key;
              sectionNodes[key] = (
                <div
                  key={key}
                  className={`item-row${focused ? ' npc-focused-section' : ''}`}
                  data-testid={testId}
                >
                  <div
                    ref={focused ? npcFocusSectionRef : undefined}
                    className="row-between"
                    style={wrapHeader ? { marginBottom: '6px', flexWrap: 'wrap', rowGap: '4px' } : { marginBottom: '4px' }}
                  >
                    {left}
                    {right}
                  </div>
                  {body}
                </div>
              );
            };

            if (npcSheet.teachableSkills.length > 0) {
              const learnedCount = Object.keys(p.skills).length;
              const maxLearned = registry.balance.character.max_learned_skills;
              const hasTuition = npcSheet.teachableSkills.some((sk) => (sk.tuitionGoldCost ?? 0) > 0);
              const showExpDeficitBanner =
                !npcSheet.teachableSkills.some((sk) => sk.canLearn) &&
                npcSheet.blockedByExpMinReq != null;
              const condFootnotes = Array.from(
                new Set(
                  npcSheet.teachableSkills
                    .filter(
                      (sk) =>
                        !sk.canLearn &&
                        sk.blockedBy === 'condition' &&
                        Boolean(sk.disabledReason) &&
                        Array.from(sk.disabledReason!).length > 9,
                    )
                    .map((sk) => sk.disabledReason!),
                ),
              );
              wrapSec(
                'learn',
                'npc-learn-section',
                <span className="meta-sm span-emphasis" data-testid="npc-learn-pot-line">
                  向师父学武（实战经验 {formatCompactNumber(liveExp)} · 潜能 {formatCompactNumber(livePot)}
                  {hasTuition ? ` · 银两 ${formatCompactNumber(liveGold)}两` : ''} · 已学 {learnedCount}/
                  {maxLearned} 门）
                </span>,
                seg(LEARN_GRANULARITY_OPTIONS, batchGranularity, s.setBatchGranularity, 'npc-learn-granularity', '学武方式', true, 'npc-learn-granularity-toggle'),
                <>
                  {learnedCount >= 12
                    ? dv('dim-sm', `已学 ${learnedCount}/${maxLearned} 门，请优先主修`, 'npc-learn-cap-hint')
                    : null}
                  {showExpDeficitBanner ? (
                    <div className="npc-exp-banner" data-testid="npc-learn-exp-banner">
                      实战经验不足（当前 {formatCompactNumber(liveExp)}，下级需{' '}
                      {formatCompactNumber(npcSheet.blockedByExpMinReq!)}）：可「交谈」、义工、除恶，或等自动增长（约 +
                      {Math.max(1, Math.round(liveExpPerHour / 60))}/分）
                    </div>
                  ) : null}
                  {livePot === 0 ? (
                    <div className="dim-sm" data-testid="npc-learn-zero-pot-hint">
                      潜能不足：等待自动增长、做日常义工或击败野外恶徒均可获得潜能
                    </div>
                  ) : null}
                  <div className="row-wrap">
                    {npcSheet.teachableSkills.map((sk) =>
                      pb(
                        sk.canLearn
                          ? `学 · ${sk.skillName} ${sk.currentLevel}/${sk.maxLevel}${
                              (sk.tuitionGoldCost ?? 0) > 0 ? ` (${formatCompactNumber(sk.tuitionGoldCost!)}两)` : ''
                            }`
                          : `${sk.skillName} ${sk.currentLevel}/${sk.maxLevel}${
                              formatShortLearnBlockTag(sk) ? ` · ${formatShortLearnBlockTag(sk)}` : ''
                            }`,
                        () =>
                          s.runInstantBatch({
                            kind: 'learn',
                            npcId: npcSheet.npcId,
                            skillId: sk.skillId,
                            maxSteps: 5000,
                          }),
                        `learn-skill-${sk.skillId}`,
                        !sk.canLearn,
                        false,
                        sk.disabledReason,
                        'npc-skill-btn',
                        sk.skillId,
                      ),
                    )}
                  </div>
                  {condFootnotes.length > 0 ? (
                    <div className="dim-sm">解锁条件：{condFootnotes.join('；')}</div>
                  ) : null}
                </>,
                true,
              );
            }

            if (npcSheet.forge) {
              const forgeVm = npcSheet.forge;
              wrapSec(
                'forge',
                'npc-forge-section',
                <span className="dim-note">剑炉神兵</span>,
                <span className="meta-sm">现有银两 {formatCompactNumber(liveGold)} 两</span>,
                forgeVm.pendingWeapon && forgeVm.currentWeapon ? (
                  <div className="soft-card" data-testid="forge-compare-box">
                    <div className="sub-note">重铸出炉，请比对定夺：</div>
                    <div className="meta-sm" data-testid="forge-compare-old">
                      旧兵：{formatCustomWeaponSummary(forgeVm.currentWeapon)}
                    </div>
                    <div className="meta-sm span-heal" data-testid="forge-compare-new">
                      新兵：{formatCustomWeaponSummary(forgeVm.pendingWeapon)}
                    </div>
                      <div className="row-wrap" style={{ marginTop: '6px' }}>
                        {pb('保留旧兵', () => onDispatchCommand({ type: 'RESOLVE_REFORGE', decision: 'keep_old' }), 'forge-keep-old-btn')}
                        {pb('换用新兵', () => onDispatchCommand({ type: 'RESOLVE_REFORGE', decision: 'use_new' }), 'forge-use-new-btn', false, true)}
                      </div>
                  </div>
                ) : (() => {
                  const curWeapon = forgeVm.currentWeapon;
                  const isInit = !forgeVm.hasCustomWeapon || !curWeapon;
                  const trimmed = forgeBaseName.trim();
                  const nameCheck = trimmed ? validateCustomWeaponBaseName(trimmed) : null;
                  const [minExp, goldCost, disabledReason, canAction] = isInit
                    ? [forgeVm.forgeMinExp, forgeVm.forgeGoldCost, forgeVm.forgeDisabledReason, forgeVm.canForge && Boolean(nameCheck?.ok)]
                    : [forgeVm.reforgeMinExp, forgeVm.reforgeGoldCost, forgeVm.reforgeDisabledReason, forgeVm.canReforge && (!trimmed || Boolean(nameCheck?.ok))];
                  return (
                    <div className="soft-card">
                      {!isInit ? dv('meta-sm', `当前本命神兵：${formatCustomWeaponSummary(curWeapon)}`, 'forge-current-weapon') : null}
                      {dv(
                        'dim-sm',
                        `${isInit ? '初铸条件：' : '重铸可留旧或换新（'}实战经验 ≥ ${formatCompactNumber(minExp)} · 费用 ${formatCompactNumber(goldCost)} 两${isInit ? '（本名 2~4 汉字）' : '）'}`,
                      )}
                      <div className="row-wrap" style={{ alignItems: 'center', margin: '6px 0' }}>
                        {seg(FORGE_WEAPON_TYPE_OPTIONS, forgeWeaponType, setForgeWeaponType, 'forge-weapon-type', '神兵兵种', true)}
                        <input
                          type="text"
                          className="forge-name-input"
                          maxLength={4}
                          value={forgeBaseName}
                          onChange={(e) => setForgeBaseName(e.target.value)}
                          placeholder={isInit ? '如：青霜' : `留空沿用「${curWeapon.baseName}」`}
                          aria-label="神兵名（2至4汉字）"
                          data-testid="forge-name-input"
                        />
                      </div>
                      {isInit && !trimmed ? dv('dim-sm', '请先输入 2~4 个汉字神兵名', 'forge-name-empty-hint') : null}
                      {nameCheck && !nameCheck.ok ? dv('span-damage dim-sm', nameCheck.reason, 'forge-name-error') : null}
                      {disabledReason ? dv('dim-sm', disabledReason, 'forge-disabled-reason') : null}
                      {pb(
                        `${isInit ? '铸造' : '重铸'}神兵（${formatCompactNumber(goldCost)}两）`,
                        () => {
                          if (isInit) {
                            if (!canAction || !nameCheck?.ok) return;
                            onDispatchCommand({
                              type: 'FORGE_CUSTOM_WEAPON',
                              npcId: npcSheet.npcId,
                              weaponType: forgeWeaponType,
                              baseName: nameCheck.normalized,
                            });
                            setForgeBaseName('');
                          } else {
                            setPendingConfirm({ kind: 'reforge' });
                          }
                        },
                        isInit ? 'forge-submit-btn' : 'forge-reforge-btn',
                        !canAction,
                      )}
                      {!isInit && pendingConfirm?.kind === 'reforge'
                        ? confirmBox(
                            'forge-reforge-confirm',
                            mkConfirm(
                              `${
                                forgeWeaponType !== curWeapon.weaponType
                                  ? `将从「${WEAPON_TYPE_LABELS[curWeapon.weaponType]}」跨兵种改铸为「${WEAPON_TYPE_LABELS[forgeWeaponType]}」！`
                                  : `沿用原兵种「${WEAPON_TYPE_LABELS[forgeWeaponType]}」。`
                              }重铸需 ${formatCompactNumber(goldCost)} 两（原兵「${formatCustomWeaponDisplayName(curWeapon)}」出炉可留旧或换新，均计入重铸次数），确认开炉？`,
                              '暂不重铸',
                              '确认开炉',
                            ),
                            () => {
                              onDispatchCommand({
                                type: 'REFORGE_CUSTOM_WEAPON',
                                npcId: npcSheet.npcId,
                                weaponType: forgeWeaponType,
                                ...(nameCheck?.ok ? { baseName: nameCheck.normalized } : {}),
                              });
                              setForgeBaseName('');
                            },
                          )
                        : null}
                    </div>
                  );
                })(),
              );
            }

            if (npcSheet.shop && npcSheet.shop.buyItems.length > 0) {
              const buy = (itemId: string, count: number) =>
                onDispatchCommand({ type: 'BUY_ITEM', npcId: npcSheet.npcId, itemId, count });
              wrapSec(
                'shop_buy',
                'shop-buy-section',
                <span className="dim-note">货架</span>,
                <span className="meta-sm">现有银两 {liveGold} 两</span>,
                <div className="rest-cmd-list">
                  {npcSheet.shop.buyItems.map((it) => (
                    <div key={it.itemId} className="shop-item-row">
                      <div className="shop-item-info">
                        <div>
                          <strong>{it.name}</strong> <span className="dim-sm">{it.effectBrief}</span>
                        </div>
                        {it.disabledReason ? <div className="dim-sm">{it.disabledReason}</div> : null}
                      </div>
                      <div className="shop-row-actions">
                        {cb(`${it.unitPrice}两·买`, () => buy(it.itemId, 1), `shop-buy-${it.itemId}`, !it.canBuy)}
                        {it.stackable && it.canBuy && liveGold >= it.unitPrice * 5
                          ? cb('×5', () => buy(it.itemId, 5), `shop-buy5-${it.itemId}`, false, false, 'meta-sm')
                          : null}
                      </div>
                    </div>
                  ))}
                </div>,
              );
            }

            if (npcSheet.shop?.canPawnSell) {
              const sell = (itemId: string, count: number) =>
                onDispatchCommand({ type: 'SELL_ITEM', npcId: npcSheet.npcId, itemId, count });
              wrapSec(
                'shop_pawn',
                'shop-pawn-section',
                <span className="dim-note">典当换银（按原价 7 折收购）</span>,
                <span className="meta-sm">现有 {liveGold} 两</span>,
                <>
                  {npcSheet.shop.pawnItems.length === 0 ? (
                    <div className="dim-sm">暂无可典当闲置物品（已装备与信物不列）。</div>
                  ) : (
                    <div className="rest-cmd-list">
                      {npcSheet.shop.pawnItems.map((it) => {
                        const total = it.unitSellPrice * it.quantity;
                        return (
                          <div key={it.itemId} className="shop-item-row">
                            <div className="shop-item-info">
                              <strong>{it.name}</strong>
                              {it.quantity > 1 ? ` ×${it.quantity}` : ''}
                            </div>
                            <div className="shop-row-actions">
                              {cb(`当1(+${formatCompactNumber(it.unitSellPrice)}两)`, () => sell(it.itemId, 1), `shop-sell-${it.itemId}`)}
                              {it.quantity > 1
                                ? cb(
                                    `全当(+${formatCompactNumber(total)}两)`,
                                    () => {
                                      if (it.quantity >= 3 || total >= 100) {
                                        setPendingConfirm({ kind: 'pawn', itemId: it.itemId, name: it.name, quantity: it.quantity, totalGold: total });
                                      } else {
                                        clrConfirm();
                                        sell(it.itemId, it.quantity);
                                      }
                                    },
                                    `shop-sell-all-${it.itemId}`,
                                    false,
                                    false,
                                    'meta-sm',
                                  )
                                : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {pendingConfirm?.kind === 'pawn'
                    ? confirmBox(
                        'shop-pawn-all-confirm',
                        mkConfirm(
                          `确认典当全部【${pendingConfirm.name}】×${pendingConfirm.quantity}（得 ${formatCompactNumber(pendingConfirm.totalGold)} 两）？典当不可赎回。`,
                          '暂不典当',
                          '确认全当',
                        ),
                        () => sell(pendingConfirm.itemId, pendingConfirm.quantity),
                      )
                    : null}
                </>,
              );
            }

            return (['learn', 'forge', 'shop_buy', 'shop_pawn'] as const)
              .slice()
              .sort((a, b) => (a === activeNpcFocusSection ? -1 : b === activeNpcFocusSection ? 1 : 0))
              .map((key) => sectionNodes[key] ?? null);
          })()}
            </>,
            closeDrawer,
            npcDrawerPanelRef,
          )
        : null}

      {quickDrawer?.kind === 'cultivate'
        ? drawerBox(
            'quick-cultivate-drawer',
            <strong>休整</strong>,
            <>
              <div className="meta-sm">
                气血 {p.hp}/{p.maxhp}
                {p.maxhp < derived.fullHp ? (
                  <span className="span-damage">
                    （满值 {derived.fullHp} · 内伤 -{derived.fullHp - p.maxhp}）
                  </span>
                ) : null}
                {p.maxfp > 0 || restVm.hasActiveSectForce ? ` · 内力 ${p.fp}/${p.maxfp}` : ''}
                {` · 潜能 ${livePot}`}
              </div>

              <div className="rest-cmd-list">
                {restRows.map(([testId, title, meta, enabled, onRun]) => (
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
                    <span className="rest-cmd-title">{title}</span>
                    <span className="rest-cmd-meta">{meta}</span>
                  </button>
                ))}
              </div>

              {p.maxfp > 0 ? (
                <div className="rest-fp-plus-box" data-testid="rest-fp-plus-section">
                  <div className="row-between">
                    <span className="meta-sm">
                      <strong>加力</strong>
                      {p.fpPlus > 0 ? `（当前 +${p.fpPlus}）` : ''}
                    </span>
                    {seg(
                      restFpPlusOptions,
                      p.fpPlus,
                      (value) => onDispatchCommand({ type: 'SET_FP_PLUS', value }, { debounceSave: true }),
                      'rest-fp-plus',
                      '战外加力',
                      true,
                    )}
                  </div>
                  <div className="dim-sm">每次出招多耗内力换额外伤害</div>
                </div>
              ) : null}

              <div className="dim-sm" style={{ marginTop: '6px' }} data-testid="rest-idle-rate-note">
                {idleRateNote}
              </div>
            </>,
            closeDrawer,
          )
        : null}

      {!isExploreDrawerOpen ? (
        <div className="context-dock">
          {nextStepHint ? (
            <div className="next-step-hint" data-testid="next-step-hint">
              {nextStepHint}
            </div>
          ) : null}

          <div className="context-quick-row" data-testid="exploration-entity-row">
            <span className="dock-row-label">{roomSummary.npcs.length > 0 ? '人物' : '静修'}</span>
            <div className="dock-row-items">
              {roomSummary.npcs.map((npc) => {
                const badge = getNpcRoleBadge(npc, state, registry);
                return pb(
                  <>
                    {npc.name}
                    {badge ? <span className="npc-role-badge">·{badge}</span> : null}
                  </>,
                  () => onToggleDrawer({ kind: 'npc', npcId: npc.npcId }),
                  `quick-npc-direct-${npc.npcId}`,
                  false,
                  false,
                  undefined,
                  'dock-npc-btn',
                  npc.npcId,
                );
              })}
            </div>

            {cb(
              hasAnyInjury ? '休整·伤' : '休整',
              () => onToggleDrawer({ kind: 'cultivate' }),
              'quick-cultivate-btn',
              false,
              false,
              hasAnyInjury ? 'span-damage' : undefined,
            )}
          </div>

          <div className="compass-dock" aria-label="去向罗盘" data-testid="exploration-quick-row">
            {renderTriBand('northwest', 'north', 'northeast', 'compass-band-north')}
            <div className="compass-center-grid" data-testid="compass-band-we">
              <div className="compass-slot-left">{renderDirList('west')}</div>
              <span className="compass-center-anchor" data-testid="compass-center-anchor">
                · {roomSummary.nodeName} ·
              </span>
              <div className="compass-slot-right">{renderDirList('east')}</div>
            </div>
            {renderTriBand('southwest', 'south', 'southeast', 'compass-band-south')}
            {hasAuxBand ? (
              <div className="compass-band is-center" data-testid="compass-band-aux">
                {auxDirsPresent.map((d) => (
                  <Fragment key={d}>{renderDirList(d)}</Fragment>
                ))}
                {unmatchedBackLink ? (
                  <button
                    type="button"
                    className="chrome-action-btn compass-btn"
                    data-testid={`quick-exit-${unmatchedBackLink.targetNodeId}`}
                    data-back="true"
                    onClick={() => onDispatchCommand({ type: 'GO_BACK' })}
                  >
                    <span className="compass-dir-tag">返回·</span>
                    {unmatchedBackLink.label.replace(/^(?:←\s*)?返回\s*/, '')}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
