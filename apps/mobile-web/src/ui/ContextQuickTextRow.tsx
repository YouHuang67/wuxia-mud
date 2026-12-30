import type { ContentRegistry, WeaponType } from '@wuxia/content-schema';
import {
  derivePlayerStats,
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
  type RoomQuickExitItem,
  type SkillSlotKey,
} from '@wuxia/engine';
import { Fragment, useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { UiPreferences } from '../platform/storage.js';
import {
  formatIdleRateSummary,
  type IdlePotDeltaFlash,
  type InstantBatchInput,
  type NpcDrawerFocusSection,
  type PresentedCombatMeta,
  type QuickDrawerState,
} from '../store/gameStore.js';
import { CyclingTextControl } from './CyclingTextControl.js';
import { TwoStepConfirmPrompt } from './TwoStepConfirmPrompt.js';

export interface ContextQuickTextRowProps {
  state: GameState;
  registry: ContentRegistry;
  quickDrawer: QuickDrawerState;
  batchGranularity: BatchGranularity;
  isPlayingBeats: boolean;
  presentedCombatMeta: PresentedCombatMeta | null;
  autoCombatActive?: boolean;
  autoCombatNotice?: string | null;
  lastIdlePotDelta?: IdlePotDeltaFlash | null;
  getPendingIdlePot?: () => number;
  prefs: UiPreferences;
  onDispatchCommand: (command: GameCommand, options?: { debounceSave?: boolean }) => void;
  onToggleDrawer: (drawer: QuickDrawerState) => void;
  onSetBatchGranularity: (granularity: BatchGranularity) => void;
  onRunInstantBatch: (plan: InstantBatchInput) => void;
  onSubmitTextCommand: (raw: string) => void;
  onFastForwardBeats: () => void;
  onStartAutoCombat?: () => void;
  onStopAutoCombat?: (reason?: string) => void;
}

export const BATCH_GRANULARITY_OPTIONS: ReadonlyArray<{ label: string; value: BatchGranularity }> = [
  { label: '学满', value: 'until_stop' },
  { label: '升1级', value: 'one_step' },
];

const FORGE_WEAPON_TYPE_OPTIONS: ReadonlyArray<{ label: string; value: WeaponType }> = [
  { label: '剑', value: 'sword' },
  { label: '刀', value: 'blade' },
  { label: '棍杖', value: 'staff' },
  { label: '鞭', value: 'whip' },
];

const WEAPON_TYPE_LABELS: Record<WeaponType, string> = {
  sword: '剑',
  blade: '刀',
  staff: '棍杖',
  whip: '鞭',
};

const COMPASS_DIR_LABELS: Record<string, string> = {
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
  lastIdlePotDelta = null,
  getPendingIdlePot,
  prefs,
  onDispatchCommand,
  onToggleDrawer,
  onSetBatchGranularity,
  onRunInstantBatch,
  onSubmitTextCommand,
  onFastForwardBeats,
  onStartAutoCombat,
  onStopAutoCombat,
}: ContextQuickTextRowProps): React.JSX.Element | null {
  const [cmdText, setCmdText] = useState('');
  const [pendingNpcConfirm, setPendingNpcConfirm] = useState<{
    command: GameCommand;
    spec: ConfirmSpec;
  } | null>(null);
  const [forgeWeaponType, setForgeWeaponType] = useState<WeaponType>('sword');
  const [forgeBaseName, setForgeBaseName] = useState('');
  const [pendingReforgeConfirm, setPendingReforgeConfirm] = useState(false);
  const [livePendingPot, setLivePendingPot] = useState(0);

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

  // #399 Redline 1: Read-only 1s memory preview only while NPC or rest drawer is open (0 step / 0 IDB write)
  const shouldPollPot =
    state.activeCombat === null &&
    state.activeDialogue === null &&
    (quickDrawer?.kind === 'npc' || quickDrawer?.kind === 'cultivate') &&
    Boolean(getPendingIdlePot);
  useEffect(() => {
    if (!shouldPollPot || !getPendingIdlePot) {
      setLivePendingPot(0);
      return;
    }
    const refresh = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setLivePendingPot(getPendingIdlePot());
    };
    refresh();
    const timer = setInterval(refresh, 1000);
    return () => clearInterval(timer);
  }, [shouldPollPot, getPendingIdlePot, state.eventSeq]);

  if (state.activeDialogue !== null) return null;

  const closeDrawer = () => onToggleDrawer(null);

  const cmdInputBar = prefs.showCmdInput ? (
    <form
      className="cmd-input-bar"
      data-testid="cmd-input-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!cmdText.trim()) return;
        onSubmitTextCommand(cmdText);
        setCmdText('');
      }}
    >
      <span aria-hidden="true">&gt;</span>
      <input
        type="text"
        className="cmd-input-field"
        value={cmdText}
        onChange={(e) => setCmdText(e.target.value)}
        placeholder="短令（如 北 / 环顾 / 吸气 / 打坐）"
        aria-label="经典短指令输入"
      />
      <button type="submit" className="chrome-action-btn">
        发送
      </button>
    </form>
  ) : null;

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
        <>
          <div className="context-dock">
            <div className="context-quick-row" data-testid="post-combat-footer-hint">
              <span className="sub-note">已击败对手，请在上方选择饶命或击杀</span>
            </div>
          </div>
          {cmdInputBar}
        </>
      );
    }

    // #394 Redline 5: Active auto-combat collapses deck into a single 44px thumb-zone stop strip
    if (autoCombatActive && deck.phase === 'active') {
      return (
        <>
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
                暂停手操
              </button>
            </div>
          </section>
          {cmdInputBar}
        </>
      );
    }

    const combatItems = selectInventoryTextList(state, registry).items.filter((i) => i.usableInCombat);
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
    const hasSwitchSkills = switchableSkills.length > 0;
    const needsRow2 = hasFpPlus || hasCombatItems || hasSwitchSkills || (hasSpecials && hasFp);

    const toggleCombatSub = (kind: 'combat_specials' | 'combat_items' | 'combat_switch') =>
      onToggleDrawer(quickDrawer?.kind === kind ? null : { kind });

    return (
      <>
        {quickDrawer?.kind === 'combat_specials' ? (
          <DrawerPanel testId="combat-specials-drawer" header={<strong>绝招</strong>} onClose={closeDrawer}>
            <div className="row-wrap">
              {deck.specials.map((sp) => (
                <button
                  key={sp.activeId}
                  type="button"
                  disabled={!sp.enabled}
                  className="chrome-action-btn is-pill"
                  title={sp.disabledReason}
                  onClick={() => onDispatchCommand(sp.command)}
                >
                  {sp.name}
                  {sp.disabledReason ? ` · ${sp.disabledReason}` : ''}
                </button>
              ))}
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
                  onClick={() => onDispatchCommand({ type: 'COMBAT_USE_ITEM', itemId: it.itemId })}
                >
                  {it.name} ×{it.quantity}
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
                const slot = (sk.slotCategory === 'knowledge' ? 'unarmed' : sk.slotCategory) as SkillSlotKey;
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
              {deck.playerStunRounds > 0 ? '无法出招' : deck.attackAction.label}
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

            {!needsRow2 ? (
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
            ) : null}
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
            </div>
          ) : null}
        </section>
        {cmdInputBar}
      </>
    );
  }

  const p = state.player;
  const derived = derivePlayerStats(p, registry);
  const roomSummary = selectRoomQuickSummary(state, registry);
  const restVm = selectRestMenuPreview(state, registry);
  const nextStepHint = selectNextStepHint(state, registry);
  const npcSheet =
    quickDrawer?.kind === 'npc' ? selectNpcTextSheet(state, quickDrawer.npcId, registry) : null;
  const hasAnyInjury = p.hp < p.maxhp || p.maxhp < derived.fullHp;
  const livePot = p.potential + livePendingPot;
  const potBadge = livePendingPot > 0 ? livePendingPot : (lastIdlePotDelta?.amount ?? 0);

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
        className="chrome-action-btn is-pill compass-btn"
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

  const westExits = exitsByDir['west'] ?? [];
  const eastExits = exitsByDir['east'] ?? [];
  const hasWestEastBand = westExits.length > 0 || eastExits.length > 0;
  const auxDirsPresent = COMPASS_AUX_DIRS.filter((d) => (exitsByDir[d]?.length ?? 0) > 0);
  const unmatchedBackLink =
    roomSummary.backLink &&
    !roomSummary.exits.some((e) => e.targetNodeId === roomSummary.backLink!.targetNodeId)
      ? roomSummary.backLink
      : null;
  const hasAuxBand = auxDirsPresent.length > 0 || Boolean(unmatchedBackLink);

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
            ? '床榻回满外伤与内力'
            : '用内力自动回血回内'
        : (restVm.autoRecover.disabledReason ?? '气血内力已满'),
      onRun: () => onDispatchCommand({ type: 'AUTO_RECOVER' }),
    },
  ];

  if (restVm.hasActiveSectForce) {
    const isCondense = restVm.meditate.recommendedMode === 'condense';
    const isRefill = restVm.meditate.recommendedMode === 'refill';
    restRows.push({
      testId: 'quick-meditate-fp-btn',
      title: isCondense ? '潜能修内' : isRefill ? '打坐回气' : '打坐修内',
      enabled: restVm.meditate.enabled,
      meta: restVm.meditate.enabled
        ? isCondense
          ? `野外/带伤可用 · 每1潜能 +${restVm.meditate.condensePerPot} 上限`
          : isRefill
            ? `免费回满内力 ${restVm.meditate.currentFp}/${restVm.meditate.maxFp}`
            : `上限 ${restVm.meditate.maxFp}→${restVm.meditate.fullFp} · 免费，顺带加血上限`
        : (restVm.meditate.disabledReason ?? ''),
      onRun: () =>
        onRunInstantBatch({
          kind: 'meditate_fp',
          meditateMode: restVm.meditate.recommendedMode,
          maxSteps: isCondense ? 5000 : 50000,
          granularity: 'until_stop',
        }),
    });
  }

  if (restVm.rest.spot !== null) {
    restRows.push({
      testId: 'quick-rest-inn-btn',
      title: restVm.rest.spot === 'inn' ? '客栈休息' : '床榻小憩',
      enabled: restVm.rest.enabled,
      meta: restVm.rest.enabled
        ? restVm.rest.spot === 'inn'
          ? '免费回满气血、内伤与内力'
          : '免费回满外伤与内力'
        : (restVm.rest.disabledReason ?? ''),
      onRun: () => onDispatchCommand({ type: 'REST_AT_INN', duration: 'nap' }),
    });
  }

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

            if (npcSheet.teachableSkills.length > 0) {
              const isFocused = activeNpcFocusSection === 'learn';
              sectionNodes.learn = (
                <div
                  key="learn"
                  className={`item-row${isFocused ? ' npc-focused-section' : ''}`}
                  data-testid="npc-learn-section"
                >
                  <div
                    ref={isFocused ? npcFocusSectionRef : undefined}
                    className="row-between"
                    style={{ marginBottom: '6px' }}
                  >
                    <span className="sub-note span-emphasis" data-testid="npc-learn-pot-line">
                      向师父学武（潜能 {livePot}
                      {potBadge > 0 ? <span className="span-heal"> (+{potBadge})</span> : null}）
                    </span>
                    <CyclingTextControl
                      prefixLabel="单次"
                      className="chrome-action-btn meta-sm"
                      options={BATCH_GRANULARITY_OPTIONS}
                      currentValue={batchGranularity}
                      testId="npc-learn-granularity-cycle"
                      onSelectImmediate={onSetBatchGranularity}
                    />
                  </div>
                  {livePot === 0 ? (
                    <div className="dim-sm" style={{ margin: '2px 0 6px' }} data-testid="npc-learn-zero-pot-hint">
                      潜能不足：挂机、切磋或打败强盗均可获得潜能
                    </div>
                  ) : null}
                  <div className="row-wrap">
                    {npcSheet.teachableSkills.map((sk) => (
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
                          ? `学 · ${sk.skillName} ${sk.currentLevel}/${sk.maxLevel}`
                          : `${sk.skillName} ${sk.currentLevel}/${sk.maxLevel}${sk.disabledReason ? ` · ${sk.disabledReason}` : ''}`}
                      </button>
                    ))}
                  </div>
                </div>
              );
            }

            if (npcSheet.forge) {
              const isFocused = activeNpcFocusSection === 'forge';
              sectionNodes.forge = (
                <div
                  key="forge"
                  className={`item-row${isFocused ? ' npc-focused-section' : ''}`}
                  data-testid="npc-forge-section"
                >
                  <div
                    ref={isFocused ? npcFocusSectionRef : undefined}
                    className="row-between"
                    style={{ marginBottom: '4px' }}
                  >
                    <span className="dim-note">剑炉神兵</span>
                    <span className="meta-sm">现有银两 {p.gold} 两</span>
                  </div>
                  {npcSheet.forge.pendingWeapon && npcSheet.forge.currentWeapon ? (
                    <div className="soft-card" data-testid="forge-compare-box">
                      <div className="sub-note">重铸已出炉，请比对旧兵与新兵后定夺：</div>
                      <div className="meta-sm" data-testid="forge-compare-old">
                        旧兵：{formatCustomWeaponSummary(npcSheet.forge.currentWeapon)}
                      </div>
                      <div className="meta-sm span-heal" data-testid="forge-compare-new">
                        新兵：{formatCustomWeaponSummary(npcSheet.forge.pendingWeapon)}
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
                  ) : !npcSheet.forge.hasCustomWeapon ? (
                    (() => {
                      const forgeVm = npcSheet.forge;
                      const trimmed = forgeBaseName.trim();
                      const nameCheck = trimmed.length > 0 ? validateCustomWeaponBaseName(trimmed) : null;
                      const canSubmit = forgeVm.canForge && Boolean(nameCheck?.ok);
                      return (
                        <div className="soft-card">
                          <div className="dim-sm" style={{ marginBottom: '6px' }}>
                            初铸条件：经验 ≥ {forgeVm.forgeMinExp} · 费用 {forgeVm.forgeGoldCost} 两（本名 2~4 纯简体汉字）
                          </div>
                          <div className="row-wrap" style={{ alignItems: 'center', marginBottom: '6px' }}>
                            <CyclingTextControl
                              prefixLabel="兵种"
                              options={FORGE_WEAPON_TYPE_OPTIONS}
                              currentValue={forgeWeaponType}
                              testId="forge-weapon-type-cycle"
                              onSelectImmediate={setForgeWeaponType}
                            />
                            <input
                              type="text"
                              className="forge-name-input"
                              maxLength={4}
                              value={forgeBaseName}
                              onChange={(e) => setForgeBaseName(e.target.value)}
                              placeholder="如：青霜"
                              aria-label="神兵本名（2至4汉字）"
                              data-testid="forge-name-input"
                            />
                          </div>
                          {nameCheck && !nameCheck.ok ? (
                            <div className="span-damage dim-sm" data-testid="forge-name-error">
                              {nameCheck.reason}
                            </div>
                          ) : null}
                          {forgeVm.forgeDisabledReason ? (
                            <div className="dim-sm" data-testid="forge-disabled-reason">
                              {forgeVm.forgeDisabledReason}
                            </div>
                          ) : null}
                          <button
                            type="button"
                            className="chrome-action-btn is-pill"
                            disabled={!canSubmit}
                            data-testid="forge-submit-btn"
                            onClick={() => {
                              if (!canSubmit || !nameCheck?.ok) return;
                              onDispatchCommand({
                                type: 'FORGE_CUSTOM_WEAPON',
                                npcId: npcSheet.npcId,
                                weaponType: forgeWeaponType,
                                baseName: nameCheck.normalized,
                              });
                              setForgeBaseName('');
                            }}
                          >
                            铸造神兵（{forgeVm.forgeGoldCost}两）
                          </button>
                        </div>
                      );
                    })()
                  ) : (
                    (() => {
                      const forgeVm = npcSheet.forge;
                      const curWeapon = forgeVm.currentWeapon!;
                      const trimmed = forgeBaseName.trim();
                      const nameCheck = trimmed.length > 0 ? validateCustomWeaponBaseName(trimmed) : null;
                      const nameValid = trimmed.length === 0 || Boolean(nameCheck?.ok);
                      const canStartReforge = forgeVm.canReforge && nameValid;
                      return (
                        <div className="soft-card">
                          <div className="meta-sm" data-testid="forge-current-weapon">
                            当前本命神兵：{formatCustomWeaponSummary(curWeapon)}
                          </div>
                          <div className="dim-sm" style={{ margin: '4px 0 6px' }}>
                            重铸可自由保留旧兵或换用新兵（需经验 ≥ {forgeVm.reforgeMinExp} · 费用 {forgeVm.reforgeGoldCost} 两）
                          </div>
                          <div className="row-wrap" style={{ alignItems: 'center', marginBottom: '6px' }}>
                            <CyclingTextControl
                              prefixLabel="兵种"
                              options={FORGE_WEAPON_TYPE_OPTIONS}
                              currentValue={forgeWeaponType}
                              testId="forge-weapon-type-cycle"
                              onSelectImmediate={setForgeWeaponType}
                            />
                            <input
                              type="text"
                              className="forge-name-input"
                              maxLength={4}
                              value={forgeBaseName}
                              onChange={(e) => setForgeBaseName(e.target.value)}
                              placeholder={`留空沿用「${curWeapon.baseName}」`}
                              aria-label="重铸新名（可留空，2至4汉字）"
                              data-testid="forge-name-input"
                            />
                          </div>
                          {nameCheck && !nameCheck.ok ? (
                            <div className="span-damage dim-sm" data-testid="forge-name-error">
                              {nameCheck.reason}
                            </div>
                          ) : null}
                          {forgeVm.reforgeDisabledReason ? (
                            <div className="dim-sm" data-testid="forge-disabled-reason">
                              {forgeVm.reforgeDisabledReason}
                            </div>
                          ) : null}
                          <button
                            type="button"
                            className="chrome-action-btn is-pill"
                            disabled={!canStartReforge}
                            data-testid="forge-reforge-btn"
                            onClick={() => setPendingReforgeConfirm(true)}
                          >
                            重铸神兵（{forgeVm.reforgeGoldCost}两）
                          </button>
                          {pendingReforgeConfirm ? (
                            <TwoStepConfirmPrompt
                              mode="direct"
                              testIdPrefix="forge-reforge-confirm"
                              confirmSpec={{
                                warningText: (() => {
                                  const oldTypeLabel = WEAPON_TYPE_LABELS[curWeapon.weaponType];
                                  const targetTypeLabel = WEAPON_TYPE_LABELS[forgeWeaponType];
                                  const crossTypeWarn =
                                    forgeWeaponType !== curWeapon.weaponType
                                      ? `注意：本次将从「${oldTypeLabel}」跨兵种改铸为「${targetTypeLabel}」！`
                                      : `目标兵种：「${targetTypeLabel}」（沿用原兵种）。`;
                                  return `${crossTypeWarn}本次重铸需花费 ${forgeVm.reforgeGoldCost} 两（原兵「${formatCustomWeaponDisplayName(curWeapon)}」将在新兵出炉后由你亲自比对留旧或换新），确认开炉？`;
                                })(),
                                cancelLabel: '暂不重铸',
                                confirmLabel: '确认开炉',
                                cooldownMs: 400,
                              }}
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
                    })()
                  )}
                </div>
              );
            }

            if (npcSheet.shop && npcSheet.shop.buyItems.length > 0) {
              const isFocused = activeNpcFocusSection === 'shop_buy';
              sectionNodes.shop_buy = (
                <div
                  key="shop_buy"
                  className={`item-row${isFocused ? ' npc-focused-section' : ''}`}
                  data-testid="shop-buy-section"
                >
                  <div
                    ref={isFocused ? npcFocusSectionRef : undefined}
                    className="row-between"
                    style={{ marginBottom: '4px' }}
                  >
                    <span className="dim-note">货架</span>
                    <span className="meta-sm">现有银两 {p.gold} 两</span>
                  </div>
                  <div className="rest-cmd-list">
                    {npcSheet.shop.buyItems.map((it) => {
                      const canBuy5 = it.stackable && it.canBuy && p.gold >= it.unitPrice * 5;
                      return (
                        <div key={it.itemId} className="shop-item-row">
                          <div className="shop-item-info">
                            <div>
                              <strong>{it.name}</strong>{' '}
                              <span className="dim-sm">{it.effectBrief}</span>
                            </div>
                            {it.disabledReason ? (
                              <div className="dim-sm">{it.disabledReason}</div>
                            ) : null}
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
                  </div>
                </div>
              );
            }

            if (npcSheet.shop?.canPawnSell) {
              const isFocused = activeNpcFocusSection === 'shop_pawn';
              sectionNodes.shop_pawn = (
                <div
                  key="shop_pawn"
                  className={`item-row${isFocused ? ' npc-focused-section' : ''}`}
                  data-testid="shop-pawn-section"
                >
                  <div
                    ref={isFocused ? npcFocusSectionRef : undefined}
                    className="row-between"
                    style={{ marginBottom: '4px' }}
                  >
                    <span className="dim-note">典当换银（按原价 7 折收购）</span>
                    <span className="meta-sm">现有 {p.gold} 两</span>
                  </div>
                  {npcSheet.shop.pawnItems.length === 0 ? (
                    <div className="dim-sm">
                      背包里暂无可典当的闲置物品（已装备物品与重要信物不会列出）。
                    </div>
                  ) : (
                    <div className="rest-cmd-list">
                      {npcSheet.shop.pawnItems.map((it) => (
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
                              当1(+{it.unitSellPrice}两)
                            </button>
                            {it.quantity > 1 ? (
                              <button
                                type="button"
                                className="chrome-action-btn meta-sm"
                                data-testid={`shop-sell-all-${it.itemId}`}
                                onClick={() =>
                                  onDispatchCommand({
                                    type: 'SELL_ITEM',
                                    npcId: npcSheet.npcId,
                                    itemId: it.itemId,
                                    count: it.quantity,
                                  })
                                }
                              >
                                全当
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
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
            {potBadge > 0 ? <span className="span-heal"> (+{potBadge})</span> : null}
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

          <div className="dim-sm" style={{ marginTop: '6px' }} data-testid="rest-idle-rate-note">
            {idleRateNote}
          </div>
        </DrawerPanel>
      ) : null}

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
              const isSel = quickDrawer?.kind === 'npc' && quickDrawer.npcId === npc.npcId;
              const badge = getNpcRoleBadge(npc, state, registry);
              return (
                <button
                  key={npc.npcId}
                  type="button"
                  className={`chrome-action-btn is-pill dock-npc-btn${isSel ? ' is-active' : ''}`}
                  data-testid={`quick-npc-direct-${npc.npcId}`}
                  onClick={() => onToggleDrawer(isSel ? null : { kind: 'npc', npcId: npc.npcId })}
                >
                  {npc.name}
                  {badge ? <span className="npc-role-badge">·{badge}</span> : null}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className={`chrome-action-btn${quickDrawer?.kind === 'cultivate' ? ' is-active' : hasAnyInjury ? ' span-damage' : ''}`}
            data-testid="quick-cultivate-btn"
            onClick={() =>
              onToggleDrawer(quickDrawer?.kind === 'cultivate' ? null : { kind: 'cultivate' })
            }
          >
            {hasAnyInjury ? '休整·伤' : '休整'}
          </button>
        </div>

        <div className="compass-dock" aria-label="去向罗盘" data-testid="exploration-quick-row">
          {renderTriBand('northwest', 'north', 'northeast', 'compass-band-north')}
          {hasWestEastBand ? (
            <div className="compass-dual-grid" data-testid="compass-band-we">
              {westExits.length > 0 ? (
                <div className="compass-slot-left">{renderDirList('west')}</div>
              ) : null}
              {eastExits.length > 0 ? (
                <div className="compass-slot-right">{renderDirList('east')}</div>
              ) : null}
            </div>
          ) : null}
          {renderTriBand('southwest', 'south', 'southeast', 'compass-band-south')}
          {hasAuxBand ? (
            <div className="compass-band is-center" data-testid="compass-band-aux">
              {auxDirsPresent.map((d) => (
                <Fragment key={d}>{renderDirList(d)}</Fragment>
              ))}
              {unmatchedBackLink ? (
                <button
                  type="button"
                  className="chrome-action-btn is-pill compass-btn"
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

      {cmdInputBar}
    </>
  );
}
