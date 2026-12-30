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
  type ConfirmSpec,
  type GameCommand,
  type GameState,
  type LiveResourceOverrides,
  type NpcTextVM,
  type PendingIdlePreview,
  type RoomQuickExitItem,
  type SkillSlotKey,
} from '@wuxia/engine';
import { Fragment, useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  formatIdleRateSummary,
  type InstantBatchInput,
  type NpcDrawerFocusSection,
  type PresentedCombatMeta,
  type QuickDrawerState,
} from '../store/gameStore.js';
import { CyclingTextControl, SegmentedControl } from './CyclingTextControl.js';
import { mkConfirm, TwoStepConfirmPrompt } from './TwoStepConfirmPrompt.js';

export interface ContextQuickTextRowProps {
  state: GameState;
  registry: ContentRegistry;
  quickDrawer: QuickDrawerState;
  batchGranularity: BatchGranularity;
  isPlayingBeats: boolean;
  presentedCombatMeta: PresentedCombatMeta | null;
  autoCombatActive?: boolean;
  autoCombatNotice?: string | null;
  liveIdlePreview?: PendingIdlePreview | null;
  onDispatchCommand: (command: GameCommand, options?: { debounceSave?: boolean }) => void;
  onToggleDrawer: (drawer: QuickDrawerState) => void;
  onSetBatchGranularity: (granularity: BatchGranularity) => void;
  onRunInstantBatch: (plan: InstantBatchInput) => void;
  onFastForwardBeats: () => void;
  onStartAutoCombat?: () => void;
  onStopAutoCombat?: (reason?: string) => void;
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

function DrawerPanel({
  testId,
  panelRef,
  header,
  extra,
  onClose,
  children,
}: {
  testId: string;
  panelRef?: React.RefObject<HTMLDivElement | null>;
  header: React.ReactNode;
  extra?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div ref={panelRef} className="quick-drawer-panel" data-testid={testId}>
      <div className="row-between quick-drawer-header">
        <div>{header}</div>
        <div className="inline-row">
          {extra}
          <button type="button" className="chrome-action-btn drawer-close-btn" onClick={onClose}>
            收起
          </button>
        </div>
      </div>
      {children}
    </div>
  );
}

export function ContextQuickTextRow({
  state,
  registry,
  quickDrawer,
  batchGranularity,
  isPlayingBeats,
  presentedCombatMeta,
  autoCombatActive = false,
  autoCombatNotice = null,
  liveIdlePreview = null,
  onDispatchCommand,
  onToggleDrawer,
  onSetBatchGranularity,
  onRunInstantBatch,
  onFastForwardBeats,
  onStartAutoCombat,
  onStopAutoCombat,
}: ContextQuickTextRowProps): React.JSX.Element | null {
  const [pendingNpcConfirm, setPendingNpcConfirm] = useState<{
    command: GameCommand;
    spec: ConfirmSpec;
  } | null>(null);
  const [forgeWeaponType, setForgeWeaponType] = useState<WeaponType>('sword');
  const [forgeBaseName, setForgeBaseName] = useState('');
  const [pendingReforgeConfirm, setPendingReforgeConfirm] = useState(false);
  const [pendingPawnAll, setPendingPawnAll] = useState<{
    itemId: string;
    name: string;
    quantity: number;
    totalGold: number;
  } | null>(null);

  const activeNpcDrawerId = quickDrawer?.kind === 'npc' ? quickDrawer.npcId : null;
  const activeNpcFocusSection: NpcDrawerFocusSection | undefined =
    quickDrawer?.kind === 'npc' ? quickDrawer.focusSection : undefined;
  const npcDrawerPanelRef = useRef<HTMLDivElement | null>(null);
  const npcFocusSectionRef = useRef<HTMLDivElement | null>(null);
  const currentCustomWeaponType = state.player.customWeapon?.weaponType;
  const hasPendingCustomWeapon = Boolean(state.player.pendingCustomWeapon);
  useEffect(() => {
    setPendingNpcConfirm(null);
    setPendingReforgeConfirm(false);
    setPendingPawnAll(null);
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
          <button type="button" className="chrome-action-btn is-pill" onClick={onFastForwardBeats}>
            跳过动画
          </button>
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
            <span className="sub-note">已击败对手，请在上方选择饶命或击杀</span>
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
            <button
              type="button"
              className="chrome-action-btn is-pill is-active"
              style={{ flex: '0 0 auto', padding: '0 14px' }}
              data-testid="combat-stop-auto-btn"
              onClick={() => onStopAutoCombat?.()}
            >
              停止自动
            </button>
          </div>
        </section>
      );
    }

    const combatItems = selectInventoryTextList(state, registry).items.filter((i) => i.usableInCombat);
    const combatDerived = derivePlayerStats(state.player, registry);
    const switchableSkills = selectSkillsTextList(state, registry).filter((s) => {
      const def = registry.getSkill(s.skillId);
      return Boolean(def && !def.is_basic && s.slotCategory !== 'knowledge');
    });

    const isSparMode = state.activeCombat.mode === 'spar';
    const hasFp = state.player.maxfp > 0 || state.player.fp > 0;
    const hasFpPlus = hasFp && deck.fpPlusCycle.options.length > 1;
    const hasSpecials = deck.specials.length > 0;
    // #394 Redline 5: Tighten direct Row 1 single-special cap to <= 4 chars so 4 buttons never clip at 360px
    const singleSpecial =
      deck.specials.length === 1 && Array.from(deck.specials[0]!.name).length <= 4
        ? deck.specials[0]!
        : null;
    const hasCombatItems = !isSparMode && combatItems.length > 0;
    const hasSwitchSkills = switchableSkills.some((sk) => {
      const slot = sk.slotCategory as SkillSlotKey;
      if (state.player.equippedSkills[slot] !== sk.skillId) return true;
      if (
        (sk.slotCategory === 'weapon' || sk.slotCategory === 'unarmed') &&
        state.player.equippedSkills.parry !== sk.skillId
      ) {
        const def = registry.getSkill(sk.skillId);
        if (!def?.parry_requires_matching_attack || combatDerived.attackSlot.activeSkill?.id === sk.skillId) {
          return true;
        }
      }
      return false;
    });
    const needsRow2 = hasFpPlus || hasCombatItems || hasSwitchSkills || (hasSpecials && hasFp);

    const toggleCombatSub = (kind: 'combat_specials' | 'combat_items' | 'combat_switch') =>
      onToggleDrawer(quickDrawer?.kind === kind ? null : { kind });
    const fleeBtn = (
      <button
        type="button"
        className="chrome-action-btn is-pill"
        disabled={!deck.fleeAction.enabled}
        title={deck.fleeAction.disabledReason}
        data-testid="combat-flee-btn"
        onClick={() => onDispatchCommand(deck.fleeAction.command)}
      >
        {deck.fleeAction.label}
      </button>
    );

    return (
      <>
        {quickDrawer?.kind === 'combat_specials' ? (
          <DrawerPanel testId="combat-specials-drawer" header={<strong>绝招</strong>} onClose={closeDrawer}>
            <div className="row-wrap">
              {deck.specials.map((sp) => {
                const costParts: string[] = [];
                if ((sp.fpCost ?? 0) > 0) costParts.push(`耗${sp.fpCost}内`);
                if ((sp.selfStunRounds ?? 0) > 0) costParts.push(`停${sp.selfStunRounds}合`);
                const costTag = costParts.length > 0 ? `（${costParts.join(' / ')}）` : '';
                return (
                  <button
                    key={sp.activeId}
                    type="button"
                    disabled={!sp.enabled}
                    className="chrome-action-btn is-pill"
                    title={sp.disabledReason}
                    data-testid={`combat-special-item-${sp.activeId}`}
                    onClick={() => onDispatchCommand(sp.command)}
                  >
                    {sp.name}
                    {costTag}
                    {sp.disabledReason ? ` · ${sp.disabledReason}` : ''}
                  </button>
                );
              })}
            </div>
          </DrawerPanel>
        ) : null}

        {quickDrawer?.kind === 'combat_items' ? (
          <DrawerPanel
            testId="combat-items-drawer"
            header={
              <>
                <strong>吃药</strong>{' '}
                <span className="dim-sm">
                  {state.config.combatFreeActionMode === 'balanced' ? '每合限1次 · 不耗回合' : '不耗回合'}
                </span>
              </>
            }
            onClose={closeDrawer}
          >
            <div className="row-wrap">
              {combatItems.map((it) => (
                <button
                  key={it.itemId}
                  type="button"
                  className="chrome-action-btn is-pill"
                  data-testid={`combat-item-${it.itemId}`}
                  onClick={() => onDispatchCommand({ type: 'COMBAT_USE_ITEM', itemId: it.itemId })}
                >
                  {it.name} ×{it.quantity}
                  {it.effectBrief ? ` · ${it.effectBrief}` : ''}
                </button>
              ))}
            </div>
          </DrawerPanel>
        ) : null}

        {quickDrawer?.kind === 'combat_switch' ? (
          <DrawerPanel
            testId="combat-switch-drawer"
            header={
              <>
                <strong>战中换招</strong> <span className="dim-sm">不耗回合</span>
              </>
            }
            onClose={closeDrawer}
          >
            <div className="row-wrap">
              {switchableSkills.map((sk) => {
                const slot = sk.slotCategory as SkillSlotKey;
                const isPrimary = state.player.equippedSkills[slot] === sk.skillId;
                const canParry = sk.slotCategory === 'weapon' || sk.slotCategory === 'unarmed';
                const isParry = state.player.equippedSkills.parry === sk.skillId;

                return (
                  <Fragment key={sk.skillId}>
                    <button
                      type="button"
                      className="chrome-action-btn is-pill"
                      data-testid={`combat-switch-primary-${sk.skillId}`}
                      onClick={() =>
                        onDispatchCommand({
                          type: 'COMBAT_SWITCH_SKILL',
                          slot,
                          skillId: isPrimary ? null : sk.skillId,
                        })
                      }
                    >
                      {isPrimary ? `卸下${sk.name}` : `装配${sk.name}`}
                    </button>
                    {canParry ? (
                      <button
                        type="button"
                        className="chrome-action-btn is-pill"
                        data-testid={`combat-switch-parry-${sk.skillId}`}
                        onClick={() =>
                          onDispatchCommand({
                            type: 'COMBAT_SWITCH_SKILL',
                            slot: 'parry',
                            skillId: isParry ? null : sk.skillId,
                          })
                        }
                      >
                        {isParry ? `卸招架(${sk.name})` : `设招架(${sk.name})`}
                      </button>
                    ) : null}
                  </Fragment>
                );
              })}
            </div>
          </DrawerPanel>
        ) : null}

        <section className="combat-deck" aria-label="战斗指令区" data-testid="combat-command-deck">
          {autoCombatNotice ? (
            <div className="span-damage dim-sm" data-testid="combat-auto-notice">
              {autoCombatNotice}
            </div>
          ) : null}

          <div className="combat-deck-row" data-testid="combat-deck-row-1">
            <button
              type="button"
              className="chrome-action-btn is-pill"
              data-testid="combat-attack-btn"
              onClick={() => onDispatchCommand(deck.attackAction.command)}
            >
              {deck.attackAction.label}
            </button>

            {singleSpecial ? (
              <button
                type="button"
                className="chrome-action-btn is-pill"
                disabled={!singleSpecial.enabled}
                title={singleSpecial.disabledReason}
                data-testid="combat-special-direct-btn"
                onClick={() => onDispatchCommand(singleSpecial.command)}
              >
                {singleSpecial.name}
              </button>
            ) : hasSpecials ? (
              <button
                type="button"
                className={`chrome-action-btn is-pill${quickDrawer?.kind === 'combat_specials' ? ' is-active' : ''}`}
                data-testid="combat-specials-btn"
                onClick={() => toggleCombatSub('combat_specials')}
              >
                绝招
              </button>
            ) : null}

            {hasFp ? (
              <button
                type="button"
                className="chrome-action-btn is-pill"
                disabled={!deck.inhaleAction.enabled}
                title={deck.inhaleAction.disabledReason}
                data-testid="combat-inhale-btn"
                onClick={() => onDispatchCommand(deck.inhaleAction.command)}
              >
                {deck.inhaleAction.label}
              </button>
            ) : null}

            <button
              type="button"
              className="chrome-action-btn is-pill"
              data-testid="combat-auto-btn"
              onClick={() => onStartAutoCombat?.()}
            >
              自动
            </button>

            {!needsRow2 ? fleeBtn : null}
          </div>

          {needsRow2 ? (
            <div className="combat-deck-row" data-testid="combat-deck-row-2">
              {hasFpPlus ? (
                <CyclingTextControl
                  options={deck.fpPlusCycle.options.map((o) => ({ label: o.label, value: o.value }))}
                  currentValue={deck.fpPlusCycle.currentValue}
                  testId="combat-fp-plus-cycle"
                  onSelectImmediate={(value) =>
                    onDispatchCommand({ type: 'SET_FP_PLUS', value }, { debounceSave: true })
                  }
                />
              ) : null}

              {hasCombatItems ? (
                <button
                  type="button"
                  className={`chrome-action-btn is-pill${quickDrawer?.kind === 'combat_items' ? ' is-active' : ''}`}
                  data-testid="combat-items-btn"
                  onClick={() => toggleCombatSub('combat_items')}
                >
                  吃药
                </button>
              ) : null}

              {hasSwitchSkills ? (
                <button
                  type="button"
                  className={`chrome-action-btn is-pill${quickDrawer?.kind === 'combat_switch' ? ' is-active' : ''}`}
                  data-testid="combat-switch-btn"
                  onClick={() => toggleCombatSub('combat_switch')}
                >
                  换招
                </button>
              ) : null}

              {fleeBtn}
            </div>
          ) : null}
        </section>
      </>
    );
  }

  const p = state.player;
  const derived = derivePlayerStats(p, registry);
  const deltaPot = liveIdlePreview?.deltaPot ?? 0;
  const deltaExp = liveIdlePreview?.deltaExp ?? 0;
  const deltaGold = liveIdlePreview?.deltaGold ?? 0;
  const liveExp = p.exp + deltaExp;
  const livePot = p.potential + deltaPot;
  const liveGold = p.gold + deltaGold;
  const liveOverrides: LiveResourceOverrides | undefined =
    deltaPot > 0 || deltaExp > 0 || deltaGold > 0
      ? { exp: liveExp, potential: livePot, gold: liveGold }
      : undefined;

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
    leftDir: 'northwest' | 'southwest',
    midDir: 'north' | 'south',
    rightDir: 'northeast' | 'southeast',
    bandTestId: string,
  ) => {
    const activeSlots = [
      { dir: leftDir, list: exitsByDir[leftDir] ?? [] },
      { dir: midDir, list: exitsByDir[midDir] ?? [] },
      { dir: rightDir, list: exitsByDir[rightDir] ?? [] },
    ].filter((s) => s.list.length > 0);
    if (activeSlots.length === 0) return null;
    if (activeSlots.length === 1) {
      const only = activeSlots[0]!;
      const alignClass =
        only.dir === leftDir ? 'is-left' : only.dir === rightDir ? 'is-right' : 'is-center';
      return (
        <div className={`compass-band ${alignClass}`} data-testid={bandTestId}>
          {renderDirList(only.dir)}
        </div>
      );
    }
    if (activeSlots.length === 2) {
      const first = activeSlots[0]!;
      const second = activeSlots[1]!;
      return (
        <div className="compass-dual-grid" data-testid={bandTestId}>
          <div className={`compass-slot-left${first.dir === midDir ? ' is-center' : ''}`}>
            {renderDirList(first.dir)}
          </div>
          <div className={`compass-slot-right${second.dir === midDir ? ' is-center' : ''}`}>
            {renderDirList(second.dir)}
          </div>
        </div>
      );
    }
    return (
      <div className="compass-band is-spread" data-testid={bandTestId}>
        {renderDirList(leftDir)}
        {renderDirList(midDir)}
        {renderDirList(rightDir)}
      </div>
    );
  };

  const auxDirsPresent = COMPASS_AUX_DIRS.filter((d) => (exitsByDir[d]?.length ?? 0) > 0);
  const unmatchedBackLink =
    roomSummary.backLink &&
    !roomSummary.exits.some((e) => e.targetNodeId === roomSummary.backLink!.targetNodeId)
      ? roomSummary.backLink
      : null;
  const hasAuxBand = auxDirsPresent.length > 0 || Boolean(unmatchedBackLink);

  const isMeditateRefill = restVm.meditate.recommendedMode === 'refill';
  const restRows: Array<{
    testId: string;
    title: string;
    meta: string;
    enabled: boolean;
    onRun: () => void;
  }> = [
    {
      testId: 'quick-auto-recover-btn',
      title: '一键恢复',
      enabled: restVm.autoRecover.enabled,
      meta: restVm.autoRecover.enabled
        ? restVm.autoRecover.usesRestSpot === 'inn'
          ? '客栈免费全满（含内伤）'
          : restVm.autoRecover.usesRestSpot === 'bed'
            ? '床榻免费回满外伤内力'
            : '自动运功回血回内'
        : (restVm.autoRecover.disabledReason ?? '气血内力已满'),
      onRun: () => onDispatchCommand({ type: 'AUTO_RECOVER' }),
    },
    {
      testId: 'quick-meditate-fp-btn',
      title: restVm.hasActiveSectForce && isMeditateRefill ? '打坐回气' : '打坐修内',
      enabled: restVm.hasActiveSectForce && restVm.meditate.enabled,
      meta: !restVm.hasActiveSectForce
        ? '需先学并装配内功心法，如武馆「归元吐纳功」'
        : restVm.meditate.enabled
          ? isMeditateRefill
            ? `免费回满内力 ${restVm.meditate.currentFp}/${restVm.meditate.maxFp}`
            : `上限 ${restVm.meditate.maxFp}→${restVm.meditate.fullFp} · 免费，顺带加血上限`
          : (restVm.meditate.disabledReason ?? ''),
      onRun: () =>
        onRunInstantBatch({
          kind: 'meditate_fp',
          meditateMode: isMeditateRefill ? 'refill' : 'breakthrough',
          maxSteps: 50000,
          granularity: 'until_stop',
        }),
    },
  ];

  if (restVm.rest.spot !== null) {
    restRows.push({
      testId: 'quick-rest-inn-btn',
      title: restVm.rest.spot === 'inn' ? '客栈休息' : '床榻小憩',
      enabled: restVm.rest.enabled,
      meta: restVm.rest.enabled
        ? restVm.rest.spot === 'inn'
          ? '单次休息，回满气血、内伤与内力'
          : '单次休息，回满外伤与内力'
        : (restVm.rest.disabledReason ?? ''),
      onRun: () => onDispatchCommand({ type: 'REST_AT_INN', duration: 'nap' }),
    });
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
      {quickDrawer?.kind === 'npc' && npcSheet ? (
        <DrawerPanel
          testId="quick-npc-sheet"
          panelRef={npcDrawerPanelRef}
          header={
            <>
              <strong>
                {npcSheet.title ? `${npcSheet.title} · ` : ''}
                {npcSheet.name}
              </strong>{' '}
              <span className="sub-note" data-testid="npc-sheet-realm">
                {npcSheet.realmHint ? `${npcSheet.realmName}（${npcSheet.realmHint}）` : npcSheet.realmName}
              </span>
            </>
          }
          onClose={closeDrawer}
        >
          <div className="dim-sm npc-look-note">{npcSheet.lookDesc}</div>
          {npcSheet.actions.length > 0 ? (
            <div
              ref={activeNpcFocusSection === 'bounty' ? npcFocusSectionRef : undefined}
              className={activeNpcFocusSection === 'bounty' ? 'npc-focused-section' : undefined}
            >
              <div className="row-wrap">
                {npcSheet.actions.map((act, idx) => {
                  const isFocusedBounty =
                    activeNpcFocusSection === 'bounty' &&
                    (act.command.type === 'ACCEPT_BOUNTY' || act.command.type === 'CLAIM_BOUNTY');
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={Boolean(act.disabledReason)}
                      title={act.disabledReason}
                      className={`chrome-action-btn is-pill${isFocusedBounty ? ' is-active' : ''}`}
                      data-testid={`npc-action-${act.command.type}`}
                      onClick={() => {
                        if (act.confirmSpec) {
                          setPendingNpcConfirm({ command: act.command, spec: act.confirmSpec });
                        } else {
                          setPendingNpcConfirm(null);
                          onDispatchCommand(act.command);
                        }
                      }}
                    >
                      {act.command.type === 'START_COMBAT' && act.command.mode === 'spar'
                        ? '切磋(不掉血)'
                        : act.label}
                    </button>
                  );
                })}
              </div>
              {npcSheet.actions
                .filter((act) => Boolean(act.disabledReason))
                .map((act, idx) => (
                  <div key={`dis_${idx}`} className="dim-sm" data-testid={`npc-action-reason-${act.command.type}`}>
                    {act.label}：{act.disabledReason}
                  </div>
                ))}
            </div>
          ) : null}

          {pendingNpcConfirm ? (
            <TwoStepConfirmPrompt
              mode="direct"
              testIdPrefix="npc-duel-warn"
              confirmSpec={pendingNpcConfirm.spec}
              onCancel={() => setPendingNpcConfirm(null)}
              onConfirm={() => {
                const cmd = pendingNpcConfirm.command;
                setPendingNpcConfirm(null);
                onDispatchCommand(cmd);
              }}
            />
          ) : null}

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
                <SegmentedControl
                  options={LEARN_GRANULARITY_OPTIONS}
                  currentValue={batchGranularity}
                  onSelect={onSetBatchGranularity}
                  groupTestId="npc-learn-granularity-toggle"
                  itemTestIdPrefix="npc-learn-granularity"
                  ariaLabel="学武方式"
                  compact
                />,
                <>
                  {learnedCount >= 12 ? (
                    <div className="dim-sm" data-testid="npc-learn-cap-hint">
                      提示：上限 {maxLearned} 门（已学 {learnedCount} 门），请优先选主修功法
                    </div>
                  ) : null}
                  {showExpDeficitBanner ? (
                    <div className="npc-exp-banner" data-testid="npc-learn-exp-banner">
                      实战经验不足（当前 {formatCompactNumber(liveExp)}，下级需{' '}
                      {formatCompactNumber(npcSheet.blockedByExpMinReq!)}）：可点上方「交谈」领指点、做义工、除恶，或等自动增长（约 +
                      {Math.max(1, Math.round(liveExpPerHour / 60))}/分）
                    </div>
                  ) : null}
                  {livePot === 0 ? (
                    <div className="dim-sm" data-testid="npc-learn-zero-pot-hint">
                      潜能不足：等待自动增长、做日常义工或击败野外恶徒均可获得潜能
                    </div>
                  ) : null}
                  <div className="row-wrap">
                    {npcSheet.teachableSkills.map((sk) => {
                      const shortReason = sk.canLearn ? '' : formatShortLearnBlockTag(sk);
                      const tuitionTag =
                        sk.canLearn && (sk.tuitionGoldCost ?? 0) > 0
                          ? ` (${formatCompactNumber(sk.tuitionGoldCost!)}两)`
                          : '';
                      return (
                        <button
                          key={sk.skillId}
                          type="button"
                          disabled={!sk.canLearn}
                          className="chrome-action-btn is-pill npc-skill-btn"
                          title={sk.disabledReason}
                          data-testid={`learn-skill-${sk.skillId}`}
                          onClick={() =>
                            onRunInstantBatch({
                              kind: 'learn',
                              npcId: npcSheet.npcId,
                              skillId: sk.skillId,
                              maxSteps: 5000,
                            })
                          }
                        >
                          {sk.canLearn
                            ? `学 · ${sk.skillName} ${sk.currentLevel}/${sk.maxLevel}${tuitionTag}`
                            : `${sk.skillName} ${sk.currentLevel}/${sk.maxLevel}${shortReason ? ` · ${shortReason}` : ''}`}
                        </button>
                      );
                    })}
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
                    <div className="sub-note">重铸已出炉，请比对旧兵与新兵后定夺：</div>
                    <div className="meta-sm" data-testid="forge-compare-old">
                      旧兵：{formatCustomWeaponSummary(forgeVm.currentWeapon)}
                    </div>
                    <div className="meta-sm span-heal" data-testid="forge-compare-new">
                      新兵：{formatCustomWeaponSummary(forgeVm.pendingWeapon)}
                    </div>
                    <div className="row-wrap" style={{ marginTop: '6px' }}>
                      <button
                        type="button"
                        className="chrome-action-btn is-pill"
                        data-testid="forge-keep-old-btn"
                        onClick={() =>
                          onDispatchCommand({ type: 'RESOLVE_REFORGE', decision: 'keep_old' })
                        }
                      >
                        保留旧兵
                      </button>
                      <button
                        type="button"
                        className="chrome-action-btn is-pill is-active"
                        data-testid="forge-use-new-btn"
                        onClick={() =>
                          onDispatchCommand({ type: 'RESOLVE_REFORGE', decision: 'use_new' })
                        }
                      >
                        换用新兵
                      </button>
                    </div>
                  </div>
                ) : (() => {
                  const curWeapon = forgeVm.currentWeapon;
                  const isInit = !forgeVm.hasCustomWeapon || !curWeapon;
                  const trimmed = forgeBaseName.trim();
                  const nameCheck = trimmed.length > 0 ? validateCustomWeaponBaseName(trimmed) : null;
                  const minExp = isInit ? forgeVm.forgeMinExp : forgeVm.reforgeMinExp;
                  const goldCost = isInit ? forgeVm.forgeGoldCost : forgeVm.reforgeGoldCost;
                  const disabledReason = isInit ? forgeVm.forgeDisabledReason : forgeVm.reforgeDisabledReason;
                  const canAction = isInit
                    ? forgeVm.canForge && Boolean(nameCheck?.ok)
                    : forgeVm.canReforge && (trimmed.length === 0 || Boolean(nameCheck?.ok));
                  return (
                    <div className="soft-card">
                      {!isInit ? (
                        <div className="meta-sm" data-testid="forge-current-weapon">
                          当前本命神兵：{formatCustomWeaponSummary(curWeapon)}
                        </div>
                      ) : null}
                      <div className="dim-sm">
                        {isInit ? '初铸条件：' : '重铸可留旧或换新（'}实战经验 ≥ {formatCompactNumber(minExp)} · 费用{' '}
                        {formatCompactNumber(goldCost)} 两{isInit ? '（本名 2~4 汉字）' : '）'}
                      </div>
                      <div className="row-wrap" style={{ alignItems: 'center', margin: '6px 0' }}>
                        <SegmentedControl
                          options={FORGE_WEAPON_TYPE_OPTIONS}
                          currentValue={forgeWeaponType}
                          onSelect={setForgeWeaponType}
                          groupTestId="forge-weapon-type-group"
                          itemTestIdPrefix="forge-weapon-type"
                          ariaLabel="神兵兵种"
                          compact
                        />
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
                      {isInit && trimmed.length === 0 ? (
                        <div className="dim-sm" data-testid="forge-name-empty-hint">
                          请先输入 2~4 个汉字神兵名
                        </div>
                      ) : null}
                      {nameCheck && !nameCheck.ok ? (
                        <div className="span-damage dim-sm" data-testid="forge-name-error">
                          {nameCheck.reason}
                        </div>
                      ) : null}
                      {disabledReason ? (
                        <div className="dim-sm" data-testid="forge-disabled-reason">
                          {disabledReason}
                        </div>
                      ) : null}
                      <button
                        type="button"
                        className="chrome-action-btn is-pill"
                        disabled={!canAction}
                        data-testid={isInit ? 'forge-submit-btn' : 'forge-reforge-btn'}
                        onClick={() => {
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
                            setPendingReforgeConfirm(true);
                          }
                        }}
                      >
                        {isInit ? '铸造' : '重铸'}神兵（{formatCompactNumber(goldCost)}两）
                      </button>
                      {!isInit && pendingReforgeConfirm ? (
                        <TwoStepConfirmPrompt
                          mode="direct"
                          testIdPrefix="forge-reforge-confirm"
                          confirmSpec={mkConfirm(
                            `${
                              forgeWeaponType !== curWeapon.weaponType
                                ? `注意：将从「${WEAPON_TYPE_LABELS[curWeapon.weaponType]}」跨兵种改铸为「${WEAPON_TYPE_LABELS[forgeWeaponType]}」！`
                                : `目标兵种：「${WEAPON_TYPE_LABELS[forgeWeaponType]}」（沿用原兵种）。`
                            }本次重铸需 ${formatCompactNumber(goldCost)} 两（原兵「${formatCustomWeaponDisplayName(curWeapon)}」出炉后可自选留旧或换新；无论留旧或换新均计入重铸次数），确认开炉？`,
                            '暂不重铸',
                            '确认开炉',
                          )}
                          onCancel={() => setPendingReforgeConfirm(false)}
                          onConfirm={() => {
                            setPendingReforgeConfirm(false);
                            onDispatchCommand({
                              type: 'REFORGE_CUSTOM_WEAPON',
                              npcId: npcSheet.npcId,
                              weaponType: forgeWeaponType,
                              ...(nameCheck?.ok ? { baseName: nameCheck.normalized } : {}),
                            });
                            setForgeBaseName('');
                          }}
                        />
                      ) : null}
                    </div>
                  );
                })(),
              );
            }

            if (npcSheet.shop && npcSheet.shop.buyItems.length > 0) {
              wrapSec(
                'shop_buy',
                'shop-buy-section',
                <span className="dim-note">货架</span>,
                <span className="meta-sm">现有银两 {liveGold} 两</span>,
                <div className="rest-cmd-list">
                  {npcSheet.shop.buyItems.map((it) => {
                    const canBuy5 = it.stackable && it.canBuy && liveGold >= it.unitPrice * 5;
                    return (
                      <div key={it.itemId} className="shop-item-row">
                        <div className="shop-item-info">
                          <div>
                            <strong>{it.name}</strong>{' '}
                            <span className="dim-sm">{it.effectBrief}</span>
                          </div>
                          {it.disabledReason ? <div className="dim-sm">{it.disabledReason}</div> : null}
                        </div>
                        <div className="shop-row-actions">
                          <button
                            type="button"
                            className="chrome-action-btn"
                            disabled={!it.canBuy}
                            data-testid={`shop-buy-${it.itemId}`}
                            onClick={() =>
                              onDispatchCommand({
                                type: 'BUY_ITEM',
                                npcId: npcSheet.npcId,
                                itemId: it.itemId,
                                count: 1,
                              })
                            }
                          >
                            {it.unitPrice}两·买
                          </button>
                          {canBuy5 ? (
                            <button
                              type="button"
                              className="chrome-action-btn meta-sm"
                              data-testid={`shop-buy5-${it.itemId}`}
                              onClick={() =>
                                onDispatchCommand({
                                  type: 'BUY_ITEM',
                                  npcId: npcSheet.npcId,
                                  itemId: it.itemId,
                                  count: 5,
                                })
                              }
                            >
                              ×5
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>,
              );
            }

            if (npcSheet.shop?.canPawnSell) {
              wrapSec(
                'shop_pawn',
                'shop-pawn-section',
                <span className="dim-note">典当换银（按原价 7 折收购）</span>,
                <span className="meta-sm">现有 {liveGold} 两</span>,
                <>
                  {npcSheet.shop.pawnItems.length === 0 ? (
                    <div className="dim-sm">
                      背包里暂无可典当的闲置物品（已装备物品与重要信物不会列出）。
                    </div>
                  ) : (
                    <div className="rest-cmd-list">
                      {npcSheet.shop.pawnItems.map((it) => {
                        const totalSellGold = it.unitSellPrice * it.quantity;
                        return (
                          <div key={it.itemId} className="shop-item-row">
                            <div className="shop-item-info">
                              <strong>{it.name}</strong>
                              {it.quantity > 1 ? ` ×${it.quantity}` : ''}
                            </div>
                            <div className="shop-row-actions">
                              <button
                                type="button"
                                className="chrome-action-btn"
                                data-testid={`shop-sell-${it.itemId}`}
                                onClick={() =>
                                  onDispatchCommand({
                                    type: 'SELL_ITEM',
                                    npcId: npcSheet.npcId,
                                    itemId: it.itemId,
                                    count: 1,
                                  })
                                }
                              >
                                当1(+{formatCompactNumber(it.unitSellPrice)}两)
                              </button>
                              {it.quantity > 1 ? (
                                <button
                                  type="button"
                                  className="chrome-action-btn meta-sm"
                                  data-testid={`shop-sell-all-${it.itemId}`}
                                  onClick={() => {
                                    if (it.quantity >= 3 || totalSellGold >= 100) {
                                      setPendingPawnAll({
                                        itemId: it.itemId,
                                        name: it.name,
                                        quantity: it.quantity,
                                        totalGold: totalSellGold,
                                      });
                                    } else {
                                      setPendingPawnAll(null);
                                      onDispatchCommand({
                                        type: 'SELL_ITEM',
                                        npcId: npcSheet.npcId,
                                        itemId: it.itemId,
                                        count: it.quantity,
                                      });
                                    }
                                  }}
                                >
                                  全当(+{formatCompactNumber(totalSellGold)}两)
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {pendingPawnAll ? (
                    <TwoStepConfirmPrompt
                      mode="direct"
                      testIdPrefix="shop-pawn-all-confirm"
                      confirmSpec={mkConfirm(
                        `确认典当全部【${pendingPawnAll.name}】×${pendingPawnAll.quantity}（共得 ${formatCompactNumber(pendingPawnAll.totalGold)} 两）？典当后无法赎回。`,
                        '暂不典当',
                        '确认全当',
                      )}
                      onCancel={() => setPendingPawnAll(null)}
                      onConfirm={() => {
                        const target = pendingPawnAll;
                        setPendingPawnAll(null);
                        onDispatchCommand({
                          type: 'SELL_ITEM',
                          npcId: npcSheet.npcId,
                          itemId: target.itemId,
                          count: target.quantity,
                        });
                      }}
                    />
                  ) : null}
                </>,
              );
            }

            const order: Array<'learn' | 'forge' | 'shop_buy' | 'shop_pawn'> = [
              'learn',
              'forge',
              'shop_buy',
              'shop_pawn',
            ];
            if (activeNpcFocusSection && activeNpcFocusSection !== 'bounty') {
              const fIdx = order.indexOf(activeNpcFocusSection);
              if (fIdx > 0) {
                order.splice(fIdx, 1);
                order.unshift(activeNpcFocusSection);
              }
            }
            return order.map((key) => sectionNodes[key] ?? null);
          })()}
        </DrawerPanel>
      ) : null}

      {quickDrawer?.kind === 'cultivate' ? (
        <DrawerPanel
          testId="quick-cultivate-drawer"
          header={<strong>休整</strong>}
          onClose={closeDrawer}
        >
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
            {restRows.map((row) => (
              <button
                key={row.testId}
                type="button"
                className="rest-cmd-row"
                disabled={!row.enabled}
                data-testid={row.testId}
                onClick={() => {
                  closeDrawer();
                  row.onRun();
                }}
              >
                <span className="rest-cmd-title">{row.title}</span>
                <span className="rest-cmd-meta">{row.meta}</span>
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
                <SegmentedControl
                  options={restFpPlusOptions}
                  currentValue={p.fpPlus}
                  onSelect={(value) => onDispatchCommand({ type: 'SET_FP_PLUS', value }, { debounceSave: true })}
                  groupTestId="rest-fp-plus-group"
                  itemTestIdPrefix="rest-fp-plus"
                  ariaLabel="战外加力"
                  compact
                />
              </div>
              <div className="dim-sm">每次出招多耗内力换额外伤害</div>
            </div>
          ) : null}

          <div className="dim-sm" style={{ marginTop: '6px' }} data-testid="rest-idle-rate-note">
            {idleRateNote}
          </div>
        </DrawerPanel>
      ) : null}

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
                return (
                  <button
                    key={npc.npcId}
                    type="button"
                    className="chrome-action-btn is-pill dock-npc-btn"
                    data-testid={`quick-npc-direct-${npc.npcId}`}
                    onClick={() => onToggleDrawer({ kind: 'npc', npcId: npc.npcId })}
                  >
                    {npc.name}
                    {badge ? <span className="npc-role-badge">·{badge}</span> : null}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className={`chrome-action-btn${hasAnyInjury ? ' span-damage' : ''}`}
              data-testid="quick-cultivate-btn"
              onClick={() => onToggleDrawer({ kind: 'cultivate' })}
            >
              {hasAnyInjury ? '休整·伤' : '休整'}
            </button>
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
