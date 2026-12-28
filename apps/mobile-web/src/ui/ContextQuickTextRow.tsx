import type { ContentRegistry } from '@wuxia/content-schema';
import {
  formatCompactNumber,
  selectCombatTextDeck,
  selectInventoryTextList,
  selectNpcTextSheet,
  selectRoomQuickSummary,
  selectSkillsTextList,
  type BatchGranularity,
  type BatchKind,
  type BatchPlan,
  type CombatFrameSnapshot,
  type GameCommand,
  type GameState,
  type SkillSlotKey,
} from '@wuxia/engine';
import React, { useState } from 'react';
import type { UiPreferences } from '../platform/storage.js';
import type { PresentedCombatMeta, QuickDrawerState } from '../store/gameStore.js';
import { CyclingTextControl } from './CyclingTextControl.js';

export interface ContextQuickTextRowProps {
  state: GameState;
  registry: ContentRegistry;
  quickDrawer: QuickDrawerState;
  batchGranularity: BatchGranularity;
  activeBatch: { kind: BatchKind; label: string } | null;
  isPlayingBeats: boolean;
  presentedFrame: CombatFrameSnapshot | null;
  presentedCombatMeta: PresentedCombatMeta | null;
  prefs: UiPreferences;
  onDispatchCommand: (command: GameCommand, options?: { debounceSave?: boolean }) => void;
  onToggleDrawer: (drawer: QuickDrawerState) => void;
  onSetBatchGranularity: (granularity: BatchGranularity) => void;
  onStartLiveBatch: (plan: Omit<BatchPlan, 'granularity'>, label: string) => void;
  onStopLiveBatch: () => void;
  onSubmitTextCommand: (raw: string) => void;
  onFastForwardBeats: () => void;
}

const BATCH_GRANULARITY_OPTIONS: ReadonlyArray<{ label: string; value: BatchGranularity }> = [
  { label: '连修', value: 'until_stop' },
  { label: '单次', value: 'single' },
  { label: '破境', value: 'one_step' },
];

const ROLE_GROUP_LABELS: Record<'teacher' | 'merchant' | 'resident' | 'hostile', string> = {
  teacher: '师长',
  merchant: '行商',
  resident: '街坊',
  hostile: '劲敌',
};

function formatVitalsVal(prefix: string, cur: number, max: number, suffix = ''): string {
  return max >= 10000
    ? `${prefix}${formatCompactNumber(cur)}${suffix}`
    : `${prefix}${cur}/${max}${suffix}`;
}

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

export function ContextQuickTextRow({
  state,
  registry,
  quickDrawer,
  batchGranularity,
  activeBatch,
  isPlayingBeats,
  presentedFrame,
  presentedCombatMeta,
  prefs,
  onDispatchCommand,
  onToggleDrawer,
  onSetBatchGranularity,
  onStartLiveBatch,
  onStopLiveBatch,
  onSubmitTextCommand,
  onFastForwardBeats,
}: ContextQuickTextRowProps): React.JSX.Element | null {
  const [cmdText, setCmdText] = useState('');

  if (state.activeDialogue !== null) {
    return null;
  }

  const renderCommandInputBar = () =>
    prefs.showCmdInput ? (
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
          placeholder="短令（如 北 / 环顾 / 舆图 / 打坐）"
          aria-label="经典短指令输入"
        />
        <button type="submit" className="chrome-action-btn">
          发送
        </button>
      </form>
    ) : null;

  const renderCombatStatusStrip = (enemyId: string) => {
    const enemyName = registry.getNpc(enemyId)?.name ?? enemyId;
    const ac = state.activeCombat;
    const p = state.player;
    const aHp = presentedFrame ? presentedFrame.actorHp : p.hp;
    const aMaxHp = presentedFrame ? presentedFrame.actorMaxHp : p.maxhp;
    const aFullHp = presentedFrame ? presentedFrame.actorFullHp : p.fullHp;
    const aFp = presentedFrame ? presentedFrame.actorFp : p.fp;
    const aMaxFp = presentedFrame ? presentedFrame.actorMaxFp : p.maxfp;
    const aMp = presentedFrame ? presentedFrame.actorMp : p.mp;
    const aMaxMp = presentedFrame ? presentedFrame.actorMaxMp : p.maxmp;
    const tHp = presentedFrame ? presentedFrame.targetHp : (ac?.enemyHp ?? 0);
    const tMaxHp = presentedFrame ? presentedFrame.targetMaxHp : (ac?.enemyMaxHp ?? 1);
    const tFullHp = presentedFrame ? presentedFrame.targetFullHp : (ac?.enemyFullHp ?? 1);

    const selfParts = [formatVitalsVal('血', aHp, aMaxHp, aMaxHp < aFullHp ? '伤' : '')];
    if (aMaxFp > 0 || aFp > 0) {
      selfParts.push(formatVitalsVal('内', aFp, aMaxFp, p.fpPlus > 0 ? `+${p.fpPlus}` : ''));
    }
    if (aMaxMp > 0) {
      selfParts.push(`法${formatCompactNumber(aMp)}`);
    }

    return (
      <div className="combat-status-strip">
        <span data-testid="combat-self-line">己 {selfParts.join(' · ')}</span>
        <span data-testid="combat-enemy-line">
          {enemyName} {formatVitalsVal('血', tHp, tMaxHp, tMaxHp < tFullHp ? '伤' : '')}
        </span>
      </div>
    );
  };

  if (state.activeCombat === null && isPlayingBeats && presentedCombatMeta !== null) {
    return (
      <section className="combat-deck" aria-label="战报演进中" data-testid="combat-finishing-deck">
        {renderCombatStatusStrip(presentedCombatMeta.enemyId)}
        <div className="combat-deck-row">
          <span className="sub-note">招式余韵未歇…</span>
          <button
            type="button"
            className="chrome-action-btn is-pill"
            onClick={onFastForwardBeats}
          >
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
          {renderCommandInputBar()}
        </>
      );
    }

    const combatItems = selectInventoryTextList(state, registry).items.filter(
      (i) => i.usableInCombat,
    );
    const switchableSkills = selectSkillsTextList(state, registry).filter((s) => {
      const def = registry.getSkill(s.skillId);
      return Boolean(def && !def.is_basic && s.slotCategory !== 'knowledge');
    });

    const hasFp = state.player.maxfp > 0 || state.player.fp > 0;
    const hasFpPlus = hasFp && deck.fpPlusCycle.options.length > 1;
    const hasMpPlus = Boolean(deck.mpPlusCycle && state.player.maxmp > 0);
    const hasSpecials = deck.specials.length > 0;
    const hasCombatItems = combatItems.length > 0;
    const hasSwitchSkills = switchableSkills.length > 0;
    const needsSecondaryRow =
      hasFpPlus || hasMpPlus || hasCombatItems || hasSwitchSkills || (hasSpecials && hasFp);

    return (
      <>
        {quickDrawer?.kind === 'combat_specials' ? (
          <div className="quick-drawer-panel" data-testid="combat-specials-drawer">
            <div className="row-between">
              <strong>绝招</strong>
              <button type="button" className="chrome-action-btn" onClick={() => onToggleDrawer(null)}>
                收起
              </button>
            </div>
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
          </div>
        ) : null}

        {quickDrawer?.kind === 'combat_items' ? (
          <div className="quick-drawer-panel" data-testid="combat-items-drawer">
            <div className="row-between">
              <div>
                <strong>丹药</strong>{' '}
                <span className="dim-sm">
                  {state.config.combatFreeActionMode === 'balanced'
                    ? '每合限一 · 不耗回合'
                    : '不耗回合'}
                </span>
              </div>
              <button type="button" className="chrome-action-btn" onClick={() => onToggleDrawer(null)}>
                收起
              </button>
            </div>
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
          </div>
        ) : null}

        {quickDrawer?.kind === 'combat_switch' ? (
          <div className="quick-drawer-panel" data-testid="combat-switch-drawer">
            <div className="row-between">
              <div>
                <strong>临阵调招</strong> <span className="dim-sm">不耗回合</span>
              </div>
              <button type="button" className="chrome-action-btn" onClick={() => onToggleDrawer(null)}>
                收起
              </button>
            </div>
            <div className="row-wrap">
              {switchableSkills.map((sk) => {
                const targetSlot = (
                  sk.slotCategory === 'knowledge' ? 'unarmed' : sk.slotCategory
                ) as SkillSlotKey;
                const isPrimaryEquipped = state.player.equippedSkills[targetSlot] === sk.skillId;
                const canAlsoParry = sk.slotCategory === 'weapon' || sk.slotCategory === 'unarmed';
                const isParryEquipped = state.player.equippedSkills.parry === sk.skillId;

                return (
                  <React.Fragment key={sk.skillId}>
                    <button
                      type="button"
                      className="chrome-action-btn is-pill"
                      data-testid={`combat-switch-primary-${sk.skillId}`}
                      onClick={() =>
                        onDispatchCommand({
                          type: 'COMBAT_SWITCH_SKILL',
                          slot: targetSlot,
                          skillId: isPrimaryEquipped ? null : sk.skillId,
                        })
                      }
                    >
                      {isPrimaryEquipped ? `卸下${sk.name}` : `激发${sk.name}`}
                    </button>
                    {canAlsoParry ? (
                      <button
                        type="button"
                        className="chrome-action-btn is-pill"
                        data-testid={`combat-switch-parry-${sk.skillId}`}
                        onClick={() =>
                          onDispatchCommand({
                            type: 'COMBAT_SWITCH_SKILL',
                            slot: 'parry',
                            skillId: isParryEquipped ? null : sk.skillId,
                          })
                        }
                      >
                        {isParryEquipped ? `卸招架(${sk.name})` : `配招架(${sk.name})`}
                      </button>
                    ) : null}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        ) : null}

        <section className="combat-deck" aria-label="战斗指令区" data-testid="combat-command-deck">
          {renderCombatStatusStrip(state.activeCombat.enemyId)}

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
                onClick={() =>
                  onToggleDrawer(
                    quickDrawer?.kind === 'combat_specials' ? null : { kind: 'combat_specials' },
                  )
                }
              >
                绝招
              </button>
            ) : null}

            {hasFp ? (
              <button
                type="button"
                className="chrome-action-btn is-pill"
                disabled={!deck.inhaleAction.enabled}
                title={
                  deck.inhaleAction.disabledReason ??
                  (state.config.combatFreeActionMode === 'balanced'
                    ? '吸气回血（耗一回合）'
                    : '吸气回血（不耗回合）')
                }
                data-testid="combat-inhale-btn"
                onClick={() => onDispatchCommand(deck.inhaleAction.command)}
              >
                {deck.inhaleAction.label}
              </button>
            ) : null}

            {!needsSecondaryRow ? (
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

          {needsSecondaryRow ? (
            <div className="combat-deck-row" data-testid="combat-deck-row-2">
              {hasFpPlus ? (
                <CyclingTextControl
                  options={deck.fpPlusCycle.options.map((o) => ({ label: o.label, value: o.value }))}
                  currentValue={deck.fpPlusCycle.currentValue}
                  testId="combat-fp-plus-cycle"
                  onSelectImmediate={(val) =>
                    onDispatchCommand({ type: 'SET_FP_PLUS', value: val }, { debounceSave: true })
                  }
                />
              ) : null}

              {hasMpPlus && deck.mpPlusCycle ? (
                <CyclingTextControl
                  options={deck.mpPlusCycle.options.map((o) => ({ label: o.label, value: o.value }))}
                  currentValue={deck.mpPlusCycle.currentValue}
                  testId="combat-mp-plus-cycle"
                  onSelectImmediate={(val) =>
                    onDispatchCommand({ type: 'SET_MP_PLUS', value: val }, { debounceSave: true })
                  }
                />
              ) : null}

              {hasCombatItems ? (
                <button
                  type="button"
                  className={`chrome-action-btn is-pill${quickDrawer?.kind === 'combat_items' ? ' is-active' : ''}`}
                  data-testid="combat-items-btn"
                  onClick={() =>
                    onToggleDrawer(
                      quickDrawer?.kind === 'combat_items' ? null : { kind: 'combat_items' },
                    )
                  }
                >
                  服药
                </button>
              ) : null}

              {hasSwitchSkills ? (
                <button
                  type="button"
                  className={`chrome-action-btn is-pill${quickDrawer?.kind === 'combat_switch' ? ' is-active' : ''}`}
                  data-testid="combat-switch-btn"
                  onClick={() =>
                    onToggleDrawer(
                      quickDrawer?.kind === 'combat_switch' ? null : { kind: 'combat_switch' },
                    )
                  }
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
        {renderCommandInputBar()}
      </>
    );
  }

  const roomSummary = selectRoomQuickSummary(state, registry);
  const currentNode = registry.getNode(state.currentNodeId);
  const npcSheet =
    quickDrawer?.kind === 'npc'
      ? selectNpcTextSheet(state, quickDrawer.npcId, registry)
      : null;

  const hasForceSkill =
    state.player.maxfp > 0 ||
    Object.keys(state.player.skills).some(
      (id) => registry.getSkill(id)?.slot_category === 'force',
    );
  const isInjured = state.player.maxhp < state.player.fullHp;
  const isSafeZone = Boolean(currentNode?.safe_zone);
  const needsRestInSafeZone =
    isSafeZone &&
    (state.player.hp < state.player.maxhp ||
      (state.player.maxfp > 0 && state.player.fp < state.player.maxfp));
  const canShowCultivate =
    hasForceSkill || state.player.maxmp > 0 || isInjured || needsRestInSafeZone;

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

  const npcPartition = takeInlineBudget(
    roomSummary.npcs,
    (n) => Array.from(n.name).length,
    canShowCultivate ? 2 : 3,
    canShowCultivate ? 10 : 14,
    canShowCultivate ? 7 : 10,
  );
  const showEntityRow = roomSummary.npcs.length > 0 || canShowCultivate;

  return (
    <>
      {activeBatch ? (
        <div className="quick-drawer-panel" data-testid="live-batch-bar">
          <div className="row-between">
            <span>正在{activeBatch.label}…</span>
            <button
              type="button"
              className="chrome-action-btn span-damage"
              data-testid="stop-batch-btn"
              onClick={onStopLiveBatch}
            >
              收功
            </button>
          </div>
        </div>
      ) : null}

      {quickDrawer?.kind === 'exits' ? (
        <div className="quick-drawer-panel" data-testid="quick-exits-drawer">
          <div className="row-between">
            <strong>全部去向</strong>
            <button type="button" className="chrome-action-btn" onClick={() => onToggleDrawer(null)}>
              收起
            </button>
          </div>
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
        </div>
      ) : null}

      {quickDrawer?.kind === 'npcs' ? (
        <div className="quick-drawer-panel" data-testid="quick-npcs-drawer">
          <div className="row-between">
            <strong>在场人物</strong>
            <button type="button" className="chrome-action-btn" onClick={() => onToggleDrawer(null)}>
              收起
            </button>
          </div>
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
        </div>
      ) : null}

      {quickDrawer?.kind === 'npc' && npcSheet ? (
        <div className="quick-drawer-panel" data-testid="quick-npc-sheet">
          <div className="row-between">
            <div>
              <strong>
                {npcSheet.title ? `${npcSheet.title} · ` : ''}
                {npcSheet.name}
              </strong>{' '}
              <span className="sub-note">{npcSheet.realmName}</span>
            </div>
            <button type="button" className="chrome-action-btn" onClick={() => onToggleDrawer(null)}>
              收起
            </button>
          </div>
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
                  prefixLabel="批量"
                  options={BATCH_GRANULARITY_OPTIONS}
                  currentValue={batchGranularity}
                  onSelectImmediate={(g) => onSetBatchGranularity(g)}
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
                      onStartLiveBatch(
                        {
                          kind: 'learn',
                          npcId: npcSheet.npcId,
                          skillId: sk.skillId,
                          maxSteps: 40,
                        },
                        `向${npcSheet.name}请教${sk.skillName}`,
                      )
                    }
                  >
                    {sk.skillName} {sk.currentLevel}/{sk.maxLevel}
                    {sk.disabledReason ? ` · ${sk.disabledReason}` : ''}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {quickDrawer?.kind === 'cultivate' ? (
        <div className="quick-drawer-panel" data-testid="quick-cultivate-drawer">
          <div className="row-between">
            <strong>调息休整</strong>
            <div className="inline-row">
              {hasForceSkill || state.player.maxmp > 0 ? (
                <CyclingTextControl
                  prefixLabel="批量"
                  options={BATCH_GRANULARITY_OPTIONS}
                  currentValue={batchGranularity}
                  onSelectImmediate={(g) => onSetBatchGranularity(g)}
                />
              ) : null}
              <button type="button" className="chrome-action-btn" onClick={() => onToggleDrawer(null)}>
                收起
              </button>
            </div>
          </div>
          <div className="row-wrap">
            {hasForceSkill ? (
              <button
                type="button"
                className="chrome-action-btn is-pill"
                data-testid="quick-meditate-fp-btn"
                onClick={() => {
                  onToggleDrawer(null);
                  onStartLiveBatch({ kind: 'meditate_fp', maxSteps: 40 }, '吐纳打坐');
                }}
              >
                吐纳打坐
              </button>
            ) : null}

            {isInjured ? (
              <button
                type="button"
                className="chrome-action-btn is-pill"
                data-testid="quick-heal-injury-btn"
                onClick={() => {
                  onToggleDrawer(null);
                  onDispatchCommand({ type: 'HEAL_INJURY' });
                }}
              >
                运功疗伤
              </button>
            ) : null}

            {state.player.maxmp > 0 ? (
              <button
                type="button"
                className="chrome-action-btn is-pill"
                onClick={() => {
                  onToggleDrawer(null);
                  onStartLiveBatch({ kind: 'meditate_mp', maxSteps: 40 }, '冥思修法');
                }}
              >
                冥思修法
              </button>
            ) : null}

            {isSafeZone ? (
              <button
                type="button"
                className="chrome-action-btn is-pill"
                data-testid="quick-rest-inn-btn"
                onClick={() => {
                  onToggleDrawer(null);
                  onDispatchCommand({ type: 'REST_AT_INN', duration: 'nap' });
                }}
              >
                小憩歇息
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="context-dock">
        {showEntityRow ? (
          <div className="context-quick-row" data-testid="exploration-entity-row">
            <span className="dock-row-label">{roomSummary.npcs.length > 0 ? '人物' : '静修'}</span>
            <div className="dock-row-items">
              {npcPartition.inline.map((npc) => {
                const isSelected =
                  quickDrawer?.kind === 'npc' && quickDrawer.npcId === npc.npcId;
                return (
                  <button
                    key={npc.npcId}
                    type="button"
                    className={`chrome-action-btn is-pill${isSelected ? ' is-active' : ''}`}
                    data-testid={`quick-npc-direct-${npc.npcId}`}
                    onClick={() =>
                      onToggleDrawer(isSelected ? null : { kind: 'npc', npcId: npc.npcId })
                    }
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
                  onClick={() =>
                    onToggleDrawer(quickDrawer?.kind === 'npcs' ? null : { kind: 'npcs' })
                  }
                >
                  更多({npcPartition.overflowCount})
                </button>
              ) : null}
            </div>

            {canShowCultivate ? (
              <button
                type="button"
                className={`chrome-action-btn${quickDrawer?.kind === 'cultivate' ? ' is-active' : ''}`}
                data-testid="quick-cultivate-btn"
                onClick={() =>
                  onToggleDrawer(
                    quickDrawer?.kind === 'cultivate' ? null : { kind: 'cultivate' },
                  )
                }
              >
                {isInjured ? '疗伤' : hasForceSkill ? '调息' : '歇息'}
              </button>
            ) : null}
          </div>
        ) : null}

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
              const isBackExit = ex.targetNodeId === backTargetId;
              return (
                <button
                  key={`${ex.dir}_${ex.targetNodeId}`}
                  type="button"
                  disabled={!ex.enabled}
                  className="chrome-action-btn is-pill"
                  title={ex.disabledReason}
                  data-testid={isBackExit ? 'quick-back-btn' : `quick-exit-${ex.targetNodeId}`}
                  onClick={() =>
                    isBackExit
                      ? onDispatchCommand({ type: 'GO_BACK' })
                      : onDispatchCommand({
                          type: 'MOVE',
                          targetNodeId: ex.targetNodeId,
                          dir: ex.dir,
                        })
                  }
                >
                  {isBackExit ? `← ${ex.label}` : ex.label}
                </button>
              );
            })}

            {exitPartition.overflowCount > 0 ? (
              <button
                type="button"
                className={`chrome-action-btn${quickDrawer?.kind === 'exits' ? ' is-active' : ''}`}
                data-testid="quick-exits-btn"
                onClick={() =>
                  onToggleDrawer(quickDrawer?.kind === 'exits' ? null : { kind: 'exits' })
                }
              >
                更多({exitPartition.overflowCount})
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {renderCommandInputBar()}
    </>
  );
}
