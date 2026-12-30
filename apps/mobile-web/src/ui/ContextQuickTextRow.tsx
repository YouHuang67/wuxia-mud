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
import { CyclingTextControl, pb, seg } from './CyclingTextControl.js';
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

function drawerBox(
  testId: string,
  header: React.ReactNode,
  children: React.ReactNode,
  onClose: () => void,
  panelRef?: React.RefObject<HTMLDivElement | null>,
): React.JSX.Element {
  return (
    <div ref={panelRef} className="quick-drawer-panel" data-testid={testId}>
      <div className="row-between quick-drawer-header">
        <div>{header}</div>
        <div className="inline-row">
          <button type="button" className="chrome-action-btn drawer-close-btn" onClick={onClose}>
            收起
          </button>
        </div>
      </div>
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
  const {
    registry,
    quickDrawer,
    batchGranularity,
    isPlayingBeats,
    presentedCombatMeta,
    autoCombatActive,
    autoCombatNotice,
    toggleQuickDrawer: onToggleDrawer,
    setBatchGranularity: onSetBatchGranularity,
    runInstantBatch: onRunInstantBatch,
    fastForwardBeats: onFastForwardBeats,
    startAutoCombat: onStartAutoCombat,
    stopAutoCombat: onStopAutoCombat,
  } = s;
  const onDispatchCommand = (cmd: GameCommand, opts?: { debounceSave?: boolean }) => s.dispatchCommand(cmd, opts);
  const [pendingConfirm, setPendingConfirm] = useState<NpcPendingConfirm>(null);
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
          {pb('跳过动画', onFastForwardBeats)}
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
            {pb('停止自动', () => onStopAutoCombat?.(), 'combat-stop-auto-btn', false, true, undefined, undefined, undefined, { flex: '0 0 auto', padding: '0 14px' })}
          </div>
        </section>
      );
    }

    const combatItems = selectInventoryTextList(state, registry).items.filter((i) => i.usableInCombat);
    const combatDerived = derivePlayerStats(state.player, registry);
    const switchableSkills = selectSkillsTextList(state, registry).filter((s) => !s.isBasic && s.slotCategory !== 'knowledge');
    const isSparMode = state.activeCombat.mode === 'spar';
    const hasFp = state.player.maxfp > 0 || state.player.fp > 0;
    const hasFpPlus = hasFp && deck.fpPlusCycle.options.length > 1;
    const hasSpecials = deck.specials.length > 0;
    const singleSpecial = deck.specials.length === 1 && Array.from(deck.specials[0]!.name).length <= 4 ? deck.specials[0]! : null;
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
    const needsRow2 = hasFpPlus || hasCombatItems || hasSwitchSkills || (hasSpecials && hasFp);

    const toggleCombatSub = (kind: 'combat_specials' | 'combat_items' | 'combat_switch') =>
      onToggleDrawer(quickDrawer?.kind === kind ? null : { kind });
    const fleeBtn = pb(
      deck.fleeAction.label,
      () => onDispatchCommand(deck.fleeAction.command),
      'combat-flee-btn',
      !deck.fleeAction.enabled,
      false,
      deck.fleeAction.disabledReason,
    );

    return (
      <>
        {quickDrawer?.kind === 'combat_specials'
          ? drawerBox(
              'combat-specials-drawer',
              <strong>绝招</strong>,
              <div className="row-wrap">
                {deck.specials.map((sp) => {
                  const parts: string[] = [];
                  if ((sp.fpCost ?? 0) > 0) parts.push(`耗${sp.fpCost}内`);
                  if ((sp.selfStunRounds ?? 0) > 0) parts.push(`停${sp.selfStunRounds}合`);
                  return pb(
                    `${sp.name}${parts.length > 0 ? `（${parts.join(' / ')}）` : ''}${sp.disabledReason ? ` · ${sp.disabledReason}` : ''}`,
                    () => onDispatchCommand(sp.command),
                    `combat-special-item-${sp.activeId}`,
                    !sp.enabled,
                    false,
                    sp.disabledReason,
                    undefined,
                    sp.activeId,
                  );
                })}
              </div>,
              closeDrawer,
            )
          : null}

        {quickDrawer?.kind === 'combat_items'
          ? drawerBox(
              'combat-items-drawer',
              <>
                <strong>吃药</strong>{' '}
                <span className="dim-sm">
                  {state.config.combatFreeActionMode === 'balanced' ? '每合限1次 · 不耗回合' : '不耗回合'}
                </span>
              </>,
              <div className="row-wrap">
                {combatItems.map((it) =>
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
                )}
              </div>,
              closeDrawer,
            )
          : null}

        {quickDrawer?.kind === 'combat_switch'
          ? drawerBox(
              'combat-switch-drawer',
              <>
                <strong>战中换招</strong> <span className="dim-sm">不耗回合</span>
              </>,
              <div className="row-wrap">
                {switchableSkills.map((sk) => {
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
                })}
              </div>,
              closeDrawer,
            )
          : null}

        <section className="combat-deck" aria-label="战斗指令区" data-testid="combat-command-deck">
          {autoCombatNotice ? (
            <div className="span-damage dim-sm" data-testid="combat-auto-notice">
              {autoCombatNotice}
            </div>
          ) : null}

          <div className="combat-deck-row" data-testid="combat-deck-row-1">
            {pb(deck.attackAction.label, () => onDispatchCommand(deck.attackAction.command), 'combat-attack-btn')}
            {singleSpecial
              ? pb(
                  singleSpecial.name,
                  () => onDispatchCommand(singleSpecial.command),
                  'combat-special-direct-btn',
                  !singleSpecial.enabled,
                  false,
                  singleSpecial.disabledReason,
                )
              : hasSpecials
                ? pb('绝招', () => toggleCombatSub('combat_specials'), 'combat-specials-btn', false, quickDrawer?.kind === 'combat_specials')
                : null}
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
            {pb('自动', () => onStartAutoCombat?.(), 'combat-auto-btn')}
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
    if (slots.length === 0) return null;
    if (slots.length === 1) {
      const d = slots[0]!;
      return (
        <div className={`compass-band ${d === l ? 'is-left' : d === r ? 'is-right' : 'is-center'}`} data-testid={tid}>
          {renderDirList(d)}
        </div>
      );
    }
    if (slots.length === 2) {
      return (
        <div className="compass-dual-grid" data-testid={tid}>
          <div className={`compass-slot-left${slots[0] === m ? ' is-center' : ''}`}>{renderDirList(slots[0]!)}</div>
          <div className={`compass-slot-right${slots[1] === m ? ' is-center' : ''}`}>{renderDirList(slots[1]!)}</div>
        </div>
      );
    }
    return (
      <div className="compass-band is-spread" data-testid={tid}>
        {renderDirList(l)}
        {renderDirList(m)}
        {renderDirList(r)}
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
  const restRows: Array<[string, string, string, boolean, () => void]> = [
    [
      'quick-auto-recover-btn',
      '一键恢复',
      restVm.autoRecover.enabled
        ? restVm.autoRecover.usesRestSpot === 'inn'
          ? '客栈免费全满（含内伤）'
          : restVm.autoRecover.usesRestSpot === 'bed'
            ? '床榻回满外伤内力'
            : '自动运功回血回内'
        : (restVm.autoRecover.disabledReason ?? '气血内力已满'),
      restVm.autoRecover.enabled,
      () => onDispatchCommand({ type: 'AUTO_RECOVER' }),
    ],
    [
      'quick-meditate-fp-btn',
      restVm.hasActiveSectForce && isMeditateRefill ? '打坐回气' : '打坐修内',
      !restVm.hasActiveSectForce
        ? '需先装内功心法，如「归元吐纳功」'
        : restVm.meditate.enabled
          ? isMeditateRefill
            ? `回满内力 ${restVm.meditate.currentFp}/${restVm.meditate.maxFp}`
            : `上限 ${restVm.meditate.maxFp}→${restVm.meditate.fullFp} · 免费增血限`
          : (restVm.meditate.disabledReason ?? ''),
      restVm.hasActiveSectForce && restVm.meditate.enabled,
      () =>
        onRunInstantBatch({
          kind: 'meditate_fp',
          meditateMode: isMeditateRefill ? 'refill' : 'breakthrough',
          maxSteps: 50000,
          granularity: 'until_stop',
        }),
    ],
  ];

  if (restVm.rest.spot !== null) {
    restRows.push([
      'quick-rest-inn-btn',
      restVm.rest.spot === 'inn' ? '客栈休息' : '床榻小憩',
      restVm.rest.enabled
        ? restVm.rest.spot === 'inn'
          ? '回满气血、内伤与内力'
          : '回满外伤与内力'
        : (restVm.rest.disabledReason ?? ''),
      restVm.rest.enabled,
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
              <div className="dim-sm npc-look-note">{npcSheet.lookDesc}</div>
              {npcSheet.actions.length > 0 ? (
                <div
                  ref={activeNpcFocusSection === 'bounty' ? npcFocusSectionRef : undefined}
                  className={activeNpcFocusSection === 'bounty' ? 'npc-focused-section' : undefined}
                >
                  <div className="row-wrap">
                    {npcSheet.actions.map((act, idx) =>
                      pb(
                        act.command.type === 'START_COMBAT' && act.command.mode === 'spar' ? '切磋(不掉血)' : act.label,
                        () => {
                          if (act.confirmSpec) setPendingConfirm({ kind: 'npc', command: act.command, spec: act.confirmSpec });
                          else {
                            setPendingConfirm(null);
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
                    )}
                  </div>
                  {npcSheet.actions
                    .filter((act) => Boolean(act.disabledReason))
                    .map((act, idx) => (
                      <div key={`dis_${idx}`} className="dim-sm" data-testid={`npc-action-reason-${act.command.type}`}>
                        {act.label}：{act.disabledReason}
                      </div>
                    ))}
                  {npcSheet.actions.some((act) => act.command.type === 'START_COMBAT' && act.command.mode === 'spar') ? (
                    <div className="dim-sm" data-testid="npc-spar-growth-hint">
                      切磋可获少量实战经验与招式熟练；决斗恶徒奖励更丰厚
                    </div>
                  ) : null}
                </div>
              ) : null}

              {pendingConfirm?.kind === 'npc'
                ? renderDirectConfirm('npc-duel-warn', pendingConfirm.spec, () => setPendingConfirm(null), () => {
                    const cmd = pendingConfirm.command;
                    setPendingConfirm(null);
                    onDispatchCommand(cmd);
                  })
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
                seg(LEARN_GRANULARITY_OPTIONS, batchGranularity, onSetBatchGranularity, 'npc-learn-granularity', '学武方式', true, 'npc-learn-granularity-toggle'),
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
                          onRunInstantBatch({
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
                    <div className="sub-note">重铸已出炉，请比对旧兵与新兵后定夺：</div>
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
                        ? renderDirectConfirm(
                            'forge-reforge-confirm',
                            mkConfirm(
                              `${
                                forgeWeaponType !== curWeapon.weaponType
                                  ? `注意：将从「${WEAPON_TYPE_LABELS[curWeapon.weaponType]}」跨兵种改铸为「${WEAPON_TYPE_LABELS[forgeWeaponType]}」！`
                                  : `目标兵种：「${WEAPON_TYPE_LABELS[forgeWeaponType]}」（沿用原兵种）。`
                              }本次重铸需 ${formatCompactNumber(goldCost)} 两（原兵「${formatCustomWeaponDisplayName(curWeapon)}」出炉后可自选留旧或换新；无论留旧或换新均计入重铸次数），确认开炉？`,
                              '暂不重铸',
                              '确认开炉',
                            ),
                            () => setPendingConfirm(null),
                            () => {
                              setPendingConfirm(null);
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
                        <button
                          type="button"
                          className="chrome-action-btn"
                          disabled={!it.canBuy}
                          data-testid={`shop-buy-${it.itemId}`}
                          onClick={() => buy(it.itemId, 1)}
                        >
                          {it.unitPrice}两·买
                        </button>
                        {it.stackable && it.canBuy && liveGold >= it.unitPrice * 5 ? (
                          <button
                            type="button"
                            className="chrome-action-btn meta-sm"
                            data-testid={`shop-buy5-${it.itemId}`}
                            onClick={() => buy(it.itemId, 5)}
                          >
                            ×5
                          </button>
                        ) : null}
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
                    <div className="dim-sm">
                      背包里暂无可典当的闲置物品（已装备物品与重要信物不会列出）。
                    </div>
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
                              <button
                                type="button"
                                className="chrome-action-btn"
                                data-testid={`shop-sell-${it.itemId}`}
                                onClick={() => sell(it.itemId, 1)}
                              >
                                当1(+{formatCompactNumber(it.unitSellPrice)}两)
                              </button>
                              {it.quantity > 1 ? (
                                <button
                                  type="button"
                                  className="chrome-action-btn meta-sm"
                                  data-testid={`shop-sell-all-${it.itemId}`}
                                  onClick={() => {
                                    if (it.quantity >= 3 || total >= 100) {
                                      setPendingConfirm({ kind: 'pawn', itemId: it.itemId, name: it.name, quantity: it.quantity, totalGold: total });
                                    } else {
                                      setPendingConfirm(null);
                                      sell(it.itemId, it.quantity);
                                    }
                                  }}
                                >
                                  全当(+{formatCompactNumber(total)}两)
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {pendingConfirm?.kind === 'pawn'
                    ? renderDirectConfirm(
                        'shop-pawn-all-confirm',
                        mkConfirm(
                          `确认典当全部【${pendingConfirm.name}】×${pendingConfirm.quantity}（共得 ${formatCompactNumber(pendingConfirm.totalGold)} 两）？典当后无法赎回。`,
                          '暂不典当',
                          '确认全当',
                        ),
                        () => setPendingConfirm(null),
                        () => {
                          const t = pendingConfirm;
                          setPendingConfirm(null);
                          sell(t.itemId, t.quantity);
                        },
                      )
                    : null}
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
