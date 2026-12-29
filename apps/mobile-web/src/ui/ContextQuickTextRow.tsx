import type { ContentRegistry } from '@wuxia/content-schema';
import {
  derivePlayerStats,
  selectCombatTextDeck,
  selectInventoryTextList,
  selectNpcTextSheet,
  selectRestMenuPreview,
  selectRoomQuickSummary,
  selectSkillsTextList,
  type BatchGranularity,
  type BatchPlan,
  type GameCommand,
  type GameState,
  type SkillSlotKey,
} from '@wuxia/engine';
import { Fragment, useState } from 'react';
import type React from 'react';
import type { UiPreferences } from '../platform/storage.js';
import type { PresentedCombatMeta, QuickDrawerState } from '../store/gameStore.js';
import { CyclingTextControl } from './CyclingTextControl.js';

export interface ContextQuickTextRowProps {
  state: GameState;
  registry: ContentRegistry;
  quickDrawer: QuickDrawerState;
  batchGranularity: BatchGranularity;
  isPlayingBeats: boolean;
  presentedCombatMeta: PresentedCombatMeta | null;
  prefs: UiPreferences;
  onDispatchCommand: (command: GameCommand, options?: { debounceSave?: boolean }) => void;
  onToggleDrawer: (drawer: QuickDrawerState) => void;
  onSetBatchGranularity: (granularity: BatchGranularity) => void;
  onRunInstantBatch: (plan: Omit<BatchPlan, 'granularity'>) => void;
  onSubmitTextCommand: (raw: string) => void;
  onFastForwardBeats: () => void;
}

export const BATCH_GRANULARITY_OPTIONS: ReadonlyArray<{ label: string; value: BatchGranularity }> = [
  { label: '破境', value: 'one_step' },
  { label: '单次', value: 'single' },
  { label: '连修', value: 'until_stop' },
];

const ROLE_GROUP_LABELS: Record<'teacher' | 'merchant' | 'resident' | 'hostile', string> = {
  teacher: '师长',
  merchant: '行商',
  resident: '街坊',
  hostile: '劲敌',
};

function takeInlineBudget<T>(
  items: readonly T[],
  getLen: (item: T) => number,
  maxItems: number,
  maxAllChars: number,
  foldCap: number,
): { inline: T[]; overflowCount: number } {
  const totalChars = items.reduce((s, it) => s + getLen(it), 0);
  if (items.length <= maxItems && totalChars <= maxAllChars) {
    return { inline: [...items], overflowCount: 0 };
  }
  const inline: T[] = [];
  let used = 0;
  for (const it of items) {
    const len = getLen(it);
    if (inline.length >= Math.max(1, maxItems - 1) || (inline.length > 0 && used + len > foldCap)) {
      break;
    }
    inline.push(it);
    used += len;
  }
  return { inline, overflowCount: items.length - inline.length };
}

function DrawerPanel({
  testId,
  header,
  extra,
  onClose,
  children,
}: {
  testId: string;
  header: React.ReactNode;
  extra?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="quick-drawer-panel" data-testid={testId}>
      <div className="row-between">
        <div>{header}</div>
        <div className="inline-row">
          {extra}
          <button type="button" className="chrome-action-btn" onClick={onClose}>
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
  prefs,
  onDispatchCommand,
  onToggleDrawer,
  onSetBatchGranularity,
  onRunInstantBatch,
  onSubmitTextCommand,
  onFastForwardBeats,
}: ContextQuickTextRowProps): React.JSX.Element | null {
  const [cmdText, setCmdText] = useState('');

  if (state.activeDialogue !== null) return null;

  const hasMagicSystem =
    registry.skills.some((s) => s.slot_category === 'magic') || state.player.maxmp > 0;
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
      <section className="combat-deck" aria-label="战报演进中" data-testid="combat-finishing-deck">
        <div className="combat-deck-row">
          <span className="sub-note">招式余韵未歇…</span>
          <button type="button" className="chrome-action-btn is-pill" onClick={onFastForwardBeats}>
            瞬出本合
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
              <span className="sub-note">胜负已分，请于上方定夺生死</span>
            </div>
          </div>
          {cmdInputBar}
        </>
      );
    }

    const combatItems = selectInventoryTextList(state, registry).items.filter((i) => i.usableInCombat);
    const switchableSkills = selectSkillsTextList(state, registry).filter((s) => {
      const def = registry.getSkill(s.skillId);
      return Boolean(def && !def.is_basic && s.slotCategory !== 'knowledge');
    });

    const hasFp = state.player.maxfp > 0 || state.player.fp > 0;
    const hasFpPlus = hasFp && deck.fpPlusCycle.options.length > 1;
    const hasMpPlus = hasMagicSystem && Boolean(deck.mpPlusCycle && state.player.maxmp > 0);
    const hasSpecials = deck.specials.length > 0;
    const hasCombatItems = combatItems.length > 0;
    const hasSwitchSkills = switchableSkills.length > 0;
    const needsRow2 = hasFpPlus || hasMpPlus || hasCombatItems || hasSwitchSkills || (hasSpecials && hasFp);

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
                <strong>丹药</strong>{' '}
                <span className="dim-sm">
                  {state.config.combatFreeActionMode === 'balanced' ? '每合限一 · 不耗回合' : '不耗回合'}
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
                <strong>临阵调招</strong> <span className="dim-sm">不耗回合</span>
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
                      {isPrimary ? `卸下${sk.name}` : `激发${sk.name}`}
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
                        {isParry ? `卸招架(${sk.name})` : `配招架(${sk.name})`}
                      </button>
                    ) : null}
                  </Fragment>
                );
              })}
            </div>
          </DrawerPanel>
        ) : null}

        <section className="combat-deck" aria-label="战斗指令区" data-testid="combat-command-deck">
          <div className="combat-deck-row" data-testid="combat-deck-row-1">
            <button
              type="button"
              className="chrome-action-btn is-pill"
              data-testid="combat-attack-btn"
              onClick={() => onDispatchCommand(deck.attackAction.command)}
            >
              {deck.attackAction.label}
            </button>

            {hasSpecials ? (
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

              {hasMpPlus && deck.mpPlusCycle ? (
                <CyclingTextControl
                  options={deck.mpPlusCycle.options.map((o) => ({ label: o.label, value: o.value }))}
                  currentValue={deck.mpPlusCycle.currentValue}
                  testId="combat-mp-plus-cycle"
                  onSelectImmediate={(value) =>
                    onDispatchCommand({ type: 'SET_MP_PLUS', value }, { debounceSave: true })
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
                  服药
                </button>
              ) : null}

              {hasSwitchSkills ? (
                <button
                  type="button"
                  className={`chrome-action-btn is-pill${quickDrawer?.kind === 'combat_switch' ? ' is-active' : ''}`}
                  data-testid="combat-switch-btn"
                  onClick={() => toggleCombatSub('combat_switch')}
                >
                  调招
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
  const npcSheet =
    quickDrawer?.kind === 'npc' ? selectNpcTextSheet(state, quickDrawer.npcId, registry) : null;
  const hasAnyInjury = p.hp < p.maxhp || p.maxhp < derived.fullHp;

  const backTargetId = roomSummary.backLink?.targetNodeId;
  const orderedExits = [...roomSummary.exits];
  if (backTargetId) {
    const bIdx = orderedExits.findIndex((e) => e.targetNodeId === backTargetId);
    if (bIdx > 0) {
      const [b] = orderedExits.splice(bIdx, 1);
      if (b) orderedExits.unshift(b);
    }
  }
  const exitPartition = takeInlineBudget(
    orderedExits,
    (e) => Array.from(e.label).length + (e.targetNodeId === backTargetId ? 1 : 0),
    3,
    14,
    9,
  );
  const backIncludedInInline =
    Boolean(backTargetId) && exitPartition.inline.some((e) => e.targetNodeId === backTargetId);
  const npcPartition = takeInlineBudget(roomSummary.npcs, (n) => Array.from(n.name).length, 2, 10, 7);

  const restRows: Array<{
    testId: string;
    title: string;
    meta: string;
    enabled: boolean;
    onRun: () => void;
  }> = [
    {
      testId: 'quick-recover-hp-btn',
      title: '吸气 · 内力补血',
      enabled: restVm.inhale.enabled,
      meta: restVm.inhale.enabled
        ? `${restVm.inhale.partial ? '余内不足：' : ''}耗${restVm.inhale.fpCost}内 → 气血+${restVm.inhale.recoveredHp}`
        : (restVm.inhale.disabledReason ?? '气血充盈'),
      onRun: () => onDispatchCommand({ type: 'RECOVER_HP' }),
    },
    {
      testId: 'quick-heal-injury-btn',
      title: '疗伤 · 修复内伤',
      enabled: restVm.heal.enabled,
      meta: restVm.heal.enabled
        ? `耗${restVm.heal.fpCost}内 → 上限+${restVm.heal.estimatedRecover}`
        : (restVm.heal.disabledReason ?? '无内伤'),
      onRun: () => onDispatchCommand({ type: 'HEAL_INJURY' }),
    },
  ];

  if (restVm.hasActiveSectForce) {
    restRows.push({
      testId: 'quick-meditate-fp-btn',
      title: '打坐 · 修炼内力',
      enabled: restVm.meditate.enabled,
      meta: restVm.meditate.enabled
        ? restVm.meditate.maxFp >= restVm.meditate.fullFp
          ? `回气聚力 ${restVm.meditate.currentFp}/${restVm.meditate.maxFp}`
          : `蓄力冲关 ${restVm.meditate.currentFp} / 破境需 ${restVm.meditate.breakthroughTarget}`
        : (restVm.meditate.disabledReason ?? ''),
      onRun: () => onRunInstantBatch({ kind: 'meditate_fp', maxSteps: 80 }),
    });
  }

  if (restVm.rest.spot !== null) {
    restRows.push({
      testId: 'quick-rest-inn-btn',
      title: '歇息 · 安全宿歇',
      enabled: restVm.rest.enabled,
      meta: restVm.rest.enabled
        ? restVm.rest.spot === 'inn'
          ? '客栈宿歇 · 全复气血与内伤'
          : '卧榻小憩 · 恢复外伤与内力'
        : (restVm.rest.disabledReason ?? ''),
      onRun: () => onDispatchCommand({ type: 'REST_AT_INN', duration: 'nap' }),
    });
  }

  if (restVm.hasActiveSectForce || restVm.offlineActive) {
    restRows.push({
      testId: 'quick-offline-btn',
      title: restVm.offlineActive ? '出关 · 结算修为' : '闭关 · 离线修行',
      enabled: restVm.offlineActive || restVm.offline.canMeditateFp,
      meta: restVm.offlineActive
        ? '闭关中 · 点击即刻出关结算'
        : restVm.offline.canMeditateFp
          ? '1m~8h · 冻结食水与年岁'
          : (restVm.offline.disabledReason ?? ''),
      onRun: () =>
        restVm.offlineActive
          ? onDispatchCommand({ type: 'RESOLVE_OFFLINE', nowUnixMs: Date.now() })
          : onDispatchCommand({ type: 'START_OFFLINE', kind: 'meditate_fp', startedAtUnixMs: Date.now() }),
    });
  }

  if (hasMagicSystem && p.maxmp > 0) {
    restRows.push({
      testId: 'quick-meditate-mp-btn',
      title: '冥思 · 修炼法力',
      enabled: true,
      meta: `法力 ${p.mp}/${p.maxmp}`,
      onRun: () => onRunInstantBatch({ kind: 'meditate_mp', maxSteps: 40 }),
    });
  }

  return (
    <>
      {state.offlineSession ? (
        <div className="quick-drawer-panel" data-testid="offline-seclusion-bar">
          <div className="row-between">
            <span className="span-emphasis">闭关修行中（食水与年岁已冻结）</span>
            <button
              type="button"
              className="chrome-action-btn is-pill"
              data-testid="resolve-offline-btn"
              onClick={() => onDispatchCommand({ type: 'RESOLVE_OFFLINE', nowUnixMs: Date.now() })}
            >
              出关结算
            </button>
          </div>
        </div>
      ) : null}

      {quickDrawer?.kind === 'exits' ? (
        <DrawerPanel testId="quick-exits-drawer" header={<strong>全部去向</strong>} onClose={closeDrawer}>
          <div className="row-wrap">
            {roomSummary.exits.map((ex) => (
              <button
                key={`${ex.dir}_${ex.targetNodeId}`}
                type="button"
                disabled={!ex.enabled}
                className="chrome-action-btn is-pill"
                title={ex.disabledReason}
                onClick={() =>
                  onDispatchCommand({ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir })
                }
              >
                {ex.targetNodeId === backTargetId ? `← ${ex.label}` : ex.label}
                {ex.disabledReason ? ` · ${ex.disabledReason}` : ''}
              </button>
            ))}
          </div>
        </DrawerPanel>
      ) : null}

      {quickDrawer?.kind === 'npcs' ? (
        <DrawerPanel testId="quick-npcs-drawer" header={<strong>在场人物</strong>} onClose={closeDrawer}>
          {roomSummary.shouldFoldNpcs ? (
            (['teacher', 'merchant', 'resident', 'hostile'] as const).map((group) => {
              const members = roomSummary.npcs.filter((n) => n.roleGroup === group);
              if (members.length === 0) return null;
              return (
                <div key={group} className="row-wrap">
                  <span className="dim-note">{ROLE_GROUP_LABELS[group]}</span>
                  {members.map((npc) => (
                    <button
                      key={npc.npcId}
                      type="button"
                      className="chrome-action-btn is-pill"
                      onClick={() => onToggleDrawer({ kind: 'npc', npcId: npc.npcId })}
                    >
                      {npc.name}
                      {npc.killed ? ' · 遗骸' : ''}
                    </button>
                  ))}
                </div>
              );
            })
          ) : (
            <div className="row-wrap">
              {roomSummary.npcs.map((npc) => (
                <button
                  key={npc.npcId}
                  type="button"
                  className="chrome-action-btn is-pill"
                  onClick={() => onToggleDrawer({ kind: 'npc', npcId: npc.npcId })}
                >
                  {npc.name}
                  {npc.killed ? ' · 遗骸' : ` · ${npc.realmName}`}
                </button>
              ))}
            </div>
          )}
        </DrawerPanel>
      ) : null}

      {quickDrawer?.kind === 'npc' && npcSheet ? (
        <DrawerPanel
          testId="quick-npc-sheet"
          header={
            <>
              <strong>
                {npcSheet.title ? `${npcSheet.title} · ` : ''}
                {npcSheet.name}
              </strong>{' '}
              <span className="sub-note">{npcSheet.realmName}</span>
            </>
          }
          onClose={closeDrawer}
        >
          <div className="sub-note">{npcSheet.lookDesc}</div>
          {npcSheet.actions.length > 0 ? (
            <div className="row-wrap">
              {npcSheet.actions.map((act, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={Boolean(act.disabledReason)}
                  className="chrome-action-btn is-pill"
                  data-testid={`npc-action-${act.command.type}`}
                  onClick={() => onDispatchCommand(act.command)}
                >
                  {act.label}
                </button>
              ))}
            </div>
          ) : null}
          {npcSheet.teachableSkills.length > 0 ? (
            <div className="item-row">
              <div className="row-between">
                <span className="dim-note">请教武艺（潜能 {state.player.potential}）</span>
                <CyclingTextControl
                  prefixLabel="粒度"
                  options={BATCH_GRANULARITY_OPTIONS}
                  currentValue={batchGranularity}
                  onSelectImmediate={onSetBatchGranularity}
                />
              </div>
              <div className="row-wrap">
                {npcSheet.teachableSkills.map((sk) => (
                  <button
                    key={sk.skillId}
                    type="button"
                    disabled={!sk.canLearn}
                    className="chrome-action-btn is-pill"
                    title={sk.disabledReason}
                    data-testid={`learn-skill-${sk.skillId}`}
                    onClick={() =>
                      onRunInstantBatch({
                        kind: 'learn',
                        npcId: npcSheet.npcId,
                        skillId: sk.skillId,
                        maxSteps: 40,
                      })
                    }
                  >
                    {sk.skillName} {sk.currentLevel}/{sk.maxLevel}
                    {sk.disabledReason ? ` · ${sk.disabledReason}` : ''}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </DrawerPanel>
      ) : null}

      {quickDrawer?.kind === 'cultivate' ? (
        <DrawerPanel
          testId="quick-cultivate-drawer"
          header={<strong>休整与修炼</strong>}
          extra={
            restVm.hasActiveSectForce ? (
              <CyclingTextControl
                prefixLabel="粒度"
                options={BATCH_GRANULARITY_OPTIONS}
                currentValue={batchGranularity}
                testId="rest-granularity-cycle"
                onSelectImmediate={onSetBatchGranularity}
              />
            ) : null
          }
          onClose={closeDrawer}
        >
          <div className="meta-sm">
            <div>
              气血 {p.hp}/{p.maxhp}
              {p.maxhp < derived.fullHp ? (
                <span className="span-damage">
                  （健康满值 {derived.fullHp} · 内伤 -{derived.fullHp - p.maxhp}）
                </span>
              ) : null}
            </div>
            <div>
              {p.maxfp > 0 || restVm.hasActiveSectForce ? `内力 ${p.fp}/${p.maxfp} · ` : ''}
              饱食 {p.food}/{derived.maxFood} · 饮水 {p.water}/{derived.maxWater}
            </div>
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
        </DrawerPanel>
      ) : null}

      <div className="context-dock">
        <div className="context-quick-row" data-testid="exploration-entity-row">
          <span className="dock-row-label">{roomSummary.npcs.length > 0 ? '人物' : '静修'}</span>
          <div className="dock-row-items">
            {npcPartition.inline.map((npc) => {
              const isSel = quickDrawer?.kind === 'npc' && quickDrawer.npcId === npc.npcId;
              return (
                <button
                  key={npc.npcId}
                  type="button"
                  className={`chrome-action-btn is-pill${isSel ? ' is-active' : ''}`}
                  data-testid={`quick-npc-direct-${npc.npcId}`}
                  onClick={() => onToggleDrawer(isSel ? null : { kind: 'npc', npcId: npc.npcId })}
                >
                  {npc.name}
                  {npc.killed ? '·遗骸' : ''}
                </button>
              );
            })}
            {npcPartition.overflowCount > 0 ? (
              <button
                type="button"
                className={`chrome-action-btn${quickDrawer?.kind === 'npcs' ? ' is-active' : ''}`}
                data-testid="quick-npcs-btn"
                onClick={() => onToggleDrawer(quickDrawer?.kind === 'npcs' ? null : { kind: 'npcs' })}
              >
                更多({npcPartition.overflowCount})
              </button>
            ) : null}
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

        <div className="context-quick-row" data-testid="exploration-quick-row">
          <span className="dock-row-label">去向</span>
          <div className="dock-row-items">
            {roomSummary.backLink && !backIncludedInInline ? (
              <button
                type="button"
                className="chrome-action-btn is-pill"
                data-testid="quick-back-btn"
                title={roomSummary.backLink.label}
                onClick={() => onDispatchCommand({ type: 'GO_BACK' })}
              >
                ← 来路
              </button>
            ) : null}

            {exitPartition.inline.map((ex) => {
              const isBack = ex.targetNodeId === backTargetId;
              return (
                <button
                  key={`${ex.dir}_${ex.targetNodeId}`}
                  type="button"
                  disabled={!ex.enabled}
                  className="chrome-action-btn is-pill"
                  title={ex.disabledReason}
                  data-testid={isBack ? 'quick-back-btn' : `quick-exit-${ex.targetNodeId}`}
                  onClick={() =>
                    onDispatchCommand(
                      isBack
                        ? { type: 'GO_BACK' }
                        : { type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir },
                    )
                  }
                >
                  {isBack ? `← ${ex.label}` : ex.label}
                </button>
              );
            })}

            {exitPartition.overflowCount > 0 ? (
              <button
                type="button"
                className={`chrome-action-btn${quickDrawer?.kind === 'exits' ? ' is-active' : ''}`}
                data-testid="quick-exits-btn"
                onClick={() => onToggleDrawer(quickDrawer?.kind === 'exits' ? null : { kind: 'exits' })}
              >
                更多({exitPartition.overflowCount})
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {cmdInputBar}
    </>
  );
}
