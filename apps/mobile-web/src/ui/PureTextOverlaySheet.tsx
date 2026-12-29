import type { ContentRegistry } from '@wuxia/content-schema';
import {
  derivePlayerStats,
  formatShichen,
  selectAsciiMap,
  selectCharacterTextSheet,
  selectFlyAnchorsTextList,
  selectInventoryTextList,
  selectJournalTextList,
  selectRestMenuPreview,
  selectRoomQuickSummary,
  selectSkillsTextList,
  type BatchGranularity,
  type BatchPlan,
  type BriefMode,
  type CombatFreeActionMode,
  type GameCommand,
  type GameState,
  type GearSlotKey,
  type NpcCombatEntryMode,
  type PaceMode,
  type SkillSlotKey,
} from '@wuxia/engine';
import { useState } from 'react';
import type React from 'react';
import {
  triggerJsonDownload,
  type BodyFontSizePx,
  type CombatPlaybackSpeed,
  type HandDockMode,
  type SaveSlotId,
  type SlotSummary,
  type ThemeId,
  type UiPreferences,
} from '../platform/storage.js';
import type { CombatReplayRecord, OverlayTab } from '../store/gameStore.js';
import { AsciiGridBox } from './AsciiGridBox.js';
import { BATCH_GRANULARITY_OPTIONS } from './ContextQuickTextRow.js';
import { CyclingTextControl } from './CyclingTextControl.js';
import { COMBAT_SPEED_OPTIONS } from './PureTextStatusHeader.js';
import { TextBlockView } from './TextBlockView.js';
import { realmIndexToTierGroup } from './TextSpanButton.js';
import { stripOuterBrackets, TwoStepConfirmPrompt } from './TwoStepConfirmPrompt.js';

export interface PureTextOverlaySheetProps {
  tab: OverlayTab;
  state: GameState;
  registry: ContentRegistry;
  prefs: UiPreferences;
  slotSummaries: readonly SlotSummary[];
  batchGranularity: BatchGranularity;
  isCombatDisplayActive: boolean;
  combatReplays: readonly CombatReplayRecord[];
  selectedReplayBattleId: string | null;
  noticeBanner: string | null;
  overlayFeedback: string | null;
  onSelectOverlayTab: (tab: OverlayTab) => void;
  onOpenReplay: (battleId: string) => void;
  onClose: () => void;
  onDispatchCommand: (command: GameCommand, options?: { debounceSave?: boolean }) => void;
  onSetBatchGranularity: (g: BatchGranularity) => void;
  onRunInstantBatch: (plan: Omit<BatchPlan, 'granularity'>) => void;
  onResolveOfflineNow: () => void;
  onUpdatePrefs: (patch: Partial<UiPreferences>, options?: { debounceSave?: boolean }) => void;
  onSaveManualSlot: (slotId: SaveSlotId) => Promise<{ ok: boolean; message: string }>;
  onLoadSlot: (slotId: SaveSlotId) => Promise<{ ok: boolean; message: string }>;
  onImportWxm1: (rawCode: string) => Promise<{ ok: boolean; message: string }>;
  onImportJson: (rawJson: string) => Promise<{ ok: boolean; message: string }>;
  onExportWxm1: () => string | null;
  onExportJson: (slotId?: string) => string | null;
  onReturnToCreate: () => void;
}

const TAB_TITLES: Record<OverlayTab, string> = {
  character: '人物',
  skills: '武学',
  inventory: '行囊',
  map: '舆图',
  journal: '江湖录',
  settings: '卷宗存档',
  more: '更多',
  replay: '战报回放',
};

const SKILL_SLOTS: ReadonlyArray<readonly [SkillSlotKey, string]> = [
  ['unarmed', '拳脚'],
  ['weapon', '兵刃'],
  ['dodge', '轻功'],
  ['force', '内功'],
  ['parry', '招架'],
  ['magic', '法术'],
];

const GEAR_SLOTS: ReadonlyArray<readonly [GearSlotKey, string]> = [
  ['weapon', '兵刃'],
  ['clothes', '衣衫'],
  ['vest', '内甲'],
  ['accessory', '佩饰'],
  ['shoes', '鞋履'],
  ['belt', '束带'],
  ['cloak', '披风'],
  ['rod', '渔具'],
];

const SUB_TABS_UNDER_MORE = new Set<OverlayTab>(['character', 'map', 'journal', 'settings']);

function fmtStat(label: string, dVal: number, iVal: number): string {
  return dVal === iVal ? `${label} ${dVal}` : `${label} ${dVal}（先天${iVal}）`;
}

export function PureTextOverlaySheet({
  tab,
  state,
  registry,
  prefs,
  slotSummaries,
  batchGranularity,
  isCombatDisplayActive,
  combatReplays,
  selectedReplayBattleId,
  noticeBanner,
  overlayFeedback,
  onSelectOverlayTab,
  onOpenReplay,
  onClose,
  onDispatchCommand,
  onSetBatchGranularity,
  onRunInstantBatch,
  onResolveOfflineNow,
  onUpdatePrefs,
  onSaveManualSlot,
  onLoadSlot,
  onImportWxm1,
  onImportJson,
  onExportWxm1,
  onExportJson,
  onReturnToCreate,
}: PureTextOverlaySheetProps): React.JSX.Element {
  const [showAllRealms, setShowAllRealms] = useState(false);
  const [skillFilter, setSkillFilter] = useState<'all' | 'basic' | 'sect' | 'knowledge'>('all');
  const [mapScope, setMapScope] = useState<'region' | 'world'>('region');
  const [pendingOverwriteSlot, setPendingOverwriteSlot] = useState<SlotSummary | null>(null);
  const [exportedCode, setExportedCode] = useState<string | null>(null);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [showAdvancedPrefs, setShowAdvancedPrefs] = useState(false);
  const [pasteCodeInput, setPasteCodeInput] = useState('');
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  const charVm = selectCharacterTextSheet(state, registry);
  const locationText = registry.getNode(state.currentNodeId)?.name ?? state.currentNodeId;
  const timeText = formatShichen(state.virtualTimeSec);
  const restVm = selectRestMenuPreview(state, registry);
  const hasMagic =
    registry.skills.some((s) => s.slot_category === 'magic') || charVm.maxmp > 0 || charVm.fullMp > 0;

  const targetReplay =
    (selectedReplayBattleId ? combatReplays.find((r) => r.battleId === selectedReplayBattleId) : undefined) ??
    combatReplays[0];
  const activeEnemyName =
    targetReplay?.enemyName ??
    (state.activeCombat ? registry.getNpc(state.activeCombat.enemyId)?.name : undefined);
  const headerTitle =
    tab === 'replay'
      ? activeEnemyName
        ? `战报回放 · 对阵${activeEnemyName}`
        : '战报回放'
      : TAB_TITLES[tab];

  const feedbackMessage = localNotice ?? overlayFeedback ?? noticeBanner;
  const setPref = (patch: Partial<UiPreferences>) => onUpdatePrefs(patch, { debounceSave: true });
  const setCfg = (patch: Partial<GameState['config']>) =>
    onDispatchCommand({ type: 'SET_CONFIG', patch }, { debounceSave: true });

  const basicPrefRows: ReadonlyArray<{
    label: string;
    options: ReadonlyArray<{ label: string; value: unknown }>;
    cur: unknown;
    testId: string;
    onPick: (v: never) => void;
  }> = [
    {
      label: '纸色',
      options: [
        { label: '宣纸', value: 'paper' },
        { label: '夜墨', value: 'night' },
        { label: '古屏', value: 'terminal' },
      ],
      cur: prefs.theme,
      testId: 'pref-theme-cycle',
      onPick: (theme: ThemeId) => setPref({ theme }),
    },
    {
      label: '字号',
      options: [
        { label: '标准17', value: 17 },
        { label: '舒朗19', value: 19 },
        { label: '特大21', value: 21 },
        { label: '紧凑15', value: 15 },
      ],
      cur: prefs.fontSizeBody,
      testId: 'pref-fontsize-cycle',
      onPick: (fontSizeBody: BodyFontSizePx) => setPref({ fontSizeBody }),
    },
    {
      label: '战报',
      options: COMBAT_SPEED_OPTIONS,
      cur: prefs.combatSpeed,
      testId: 'pref-speed-cycle',
      onPick: (combatSpeed: CombatPlaybackSpeed) => setPref({ combatSpeed }),
    },
  ];

  const advPrefRows: ReadonlyArray<{
    label: string;
    options: ReadonlyArray<{ label: string; value: unknown }>;
    cur: unknown;
    onPick: (v: never) => void;
  }> = [
    {
      label: '走图',
      options: [
        { label: '熟路简景', value: 'first_full_revisit_brief' },
        { label: '常驻详景', value: 'always_full' },
      ],
      cur: state.config.briefMode,
      onPick: (briefMode: BriefMode) => setCfg({ briefMode }),
    },
    {
      label: '交锋',
      options: [
        { label: '切磋决斗', value: 'dual' },
        { label: '单战斗', value: 'single' },
      ],
      cur: state.config.npcCombatEntryMode,
      onPick: (npcCombatEntryMode: NpcCombatEntryMode) => setCfg({ npcCombatEntryMode }),
    },
    {
      label: '规则',
      options: [
        { label: '均衡', value: 'balanced' },
        { label: '经典', value: 'classic_free' },
      ],
      cur: state.config.combatFreeActionMode,
      onPick: (combatFreeActionMode: CombatFreeActionMode) => setCfg({ combatFreeActionMode }),
    },
    {
      label: '节奏',
      options: [
        { label: '流畅', value: 'fast' },
        { label: '原速', value: 'classic' },
      ],
      cur: state.config.paceMode,
      onPick: (paceMode: PaceMode) => setCfg({ paceMode }),
    },
    {
      label: '落字',
      options: [
        { label: '淡入', value: true },
        { label: '直出', value: false },
      ],
      cur: prefs.textFade,
      onPick: (textFade: boolean) => setPref({ textFade }),
    },
    {
      label: '停靠',
      options: [
        { label: '右手', value: 'right' },
        { label: '左手', value: 'left' },
      ],
      cur: prefs.handMode,
      onPick: (handMode: HandDockMode) => setPref({ handMode }),
    },
    {
      label: '短令栏',
      options: [
        { label: '隐藏', value: false },
        { label: '开启', value: true },
      ],
      cur: prefs.showCmdInput,
      onPick: (showCmdInput: boolean) => setPref({ showCmdInput }),
    },
  ];

  return (
    <section
      className="overlay-sheet"
      style={{ ['--font-size-body' as string]: `${prefs.fontSizeBody}px` }}
      aria-label={headerTitle}
      data-testid={`overlay-sheet-${tab}`}
    >
      <div className="sheet-header">
        <div className="inline-row">
          {!isCombatDisplayActive && SUB_TABS_UNDER_MORE.has(tab) ? (
            <button
              type="button"
              className="chrome-action-btn"
              data-testid="back-to-more-btn"
              onClick={() => onSelectOverlayTab('more')}
            >
              ← 更多
            </button>
          ) : null}
          <span className="sheet-title">{headerTitle}</span>
        </div>
        <button
          type="button"
          className="chrome-action-btn"
          data-testid="close-overlay-btn"
          onClick={onClose}
        >
          {tab === 'replay' && isCombatDisplayActive ? '返回战局' : '返回'}
        </button>
      </div>

      {feedbackMessage && tab !== 'replay' ? (
        <div className="sub-note" data-testid="overlay-feedback-banner">
          {feedbackMessage}
        </div>
      ) : null}

      {tab === 'replay' ? (
        <div data-testid="combat-replay-body">
          {!targetReplay || targetReplay.rounds.length === 0 ? (
            <div className="dim-note" data-testid="combat-replay-empty">
              {isCombatDisplayActive
                ? '本局自中途展卷续接，刷新前的交锋记录未载入内存（新回合出招后自动记录）。'
                : '当前尚无可回放的近期战报。'}
            </div>
          ) : (
            [...targetReplay.rounds].reverse().map((r) => (
              <div
                key={`rep_${targetReplay.battleId}_r${r.round}`}
                className="soft-card"
                data-testid={`replay-round-${r.round}`}
              >
                <div className="meta-sm span-emphasis" style={{ marginBottom: '4px' }}>
                  ── 第 {r.round} 合{r.note ? `（${r.note}）` : ''} ──
                </div>
                {r.blocks.map((blk) => (
                  <TextBlockView
                    key={blk.id}
                    block={blk}
                    ageTier={0}
                    textFade={false}
                    isLatestPromptBlock={false}
                    isLatestRoomHeader={false}
                    isCombatDisplayActive={true}
                    committedState={state}
                    onDispatchCommand={() => {}}
                  />
                ))}
              </div>
            ))
          )}
        </div>
      ) : null}

      {tab === 'more' ? (
        <div>
          {(() => {
            const jVm = selectJournalTextList(state);
            const savedCount = slotSummaries.filter((s) => s.status === 'ok').length;
            const navEntries: ReadonlyArray<readonly [OverlayTab, string, string]> = [
              ['character', '人物', `${charVm.name} · ${charVm.realmName} · ${timeText}`],
              ['map', '舆图', `${locationText} · 已探 ${jVm.visitedCount} 处`],
              ['journal', '江湖录', jVm.rumors.length > 0 ? `传闻 ${jVm.rumors.length} 则` : '行迹与战报回放'],
              ['settings', '卷宗存档', `本地 ${savedCount} 卷 · 密令备份`],
            ];
            return (
              <>
                {navEntries.map(([to, title, meta]) => (
                  <button
                    key={to}
                    type="button"
                    className="more-nav-item"
                    data-testid={`more-open-${to}`}
                    onClick={() => onSelectOverlayTab(to)}
                  >
                    <span className="more-nav-title">{title}</span>
                    <span className="more-nav-meta">{meta}</span>
                  </button>
                ))}
                <div className="section-label">阅读外观</div>
                <div className="soft-card row-wrap">
                  {basicPrefRows.map((p) => (
                    <CyclingTextControl
                      key={p.label}
                      prefixLabel={p.label}
                      options={p.options}
                      currentValue={p.cur}
                      testId={p.testId}
                      onSelectImmediate={(v) => p.onPick(v as never)}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="overlay-inline-btn sub-note"
                  data-testid="toggle-advanced-prefs-btn"
                  onClick={() => setShowAdvancedPrefs((v) => !v)}
                >
                  {showAdvancedPrefs ? '收起进阶选项' : '进阶规则与极客选项'}
                </button>
                {showAdvancedPrefs ? (
                  <div className="soft-card row-wrap">
                    {advPrefRows.map((p) => (
                      <CyclingTextControl
                        key={p.label}
                        prefixLabel={p.label}
                        options={p.options}
                        currentValue={p.cur}
                        onSelectImmediate={(v) => p.onPick(v as never)}
                      />
                    ))}
                  </div>
                ) : null}
              </>
            );
          })()}
        </div>
      ) : null}

      {tab === 'character' ? (
        <div>
          <div className="soft-card">
            <div className="row-between">
              <div>
                <strong>{charVm.name}</strong>{' '}
                <span className="sub-note">
                  {charVm.genderLabel} · {charVm.age}岁 · {charVm.sectName}
                </span>
              </div>
              <span className="meta-sm">{timeText}</span>
            </div>
            <div className="row-between">
              <div>
                境界{' '}
                <span className={`realm-tier-${realmIndexToTierGroup(charVm.realmIndex)}`}>
                  {charVm.realmName}
                </span>{' '}
                <span className="sub-note">
                  {charVm.nextRealmName ? `· 下一阶 ${charVm.nextRealmName}` : '· 至臻极境'}
                </span>
              </div>
              <button
                type="button"
                className="overlay-inline-btn meta-sm"
                style={{ paddingRight: 0 }}
                onClick={() => setShowAllRealms((v) => !v)}
              >
                {showAllRealms ? '收起名录' : '五十阶名录'}
              </button>
            </div>
          </div>

          {showAllRealms ? (
            <div className="soft-card row-wrap meta-sm" data-testid="fifty-realms-directory">
              {registry.realms.realms.map((r) => (
                <span key={r.index} className={`realm-tier-${realmIndexToTierGroup(r.index)}`}>
                  {r.index}.{r.title}
                </span>
              ))}
            </div>
          ) : null}

          <div className="section-label">状态与资粮</div>
          <div className="soft-card">
            <div>
              气血 {charVm.hp} / {charVm.maxhp}
              {charVm.maxhp < charVm.fullHp ? (
                <>
                  {' '}
                  <span className="span-damage">内伤（满值 {charVm.fullHp}）</span>{' '}
                  {restVm.heal.enabled ? (
                    <button
                      type="button"
                      className="overlay-inline-btn"
                      onClick={() => onDispatchCommand({ type: 'HEAL_INJURY' })}
                    >
                      疗伤 · 修复内伤
                    </button>
                  ) : (
                    <span className="dim-sm">（{restVm.heal.disabledReason}）</span>
                  )}
                </>
              ) : null}
            </div>
            {charVm.maxfp > 0 || charVm.fullFp > 0 ? (
              <div>
                内力 {charVm.fp} / {charVm.maxfp}
                {state.player.fpPlus > 0 ? `（加力 +${state.player.fpPlus}）` : ''}
              </div>
            ) : null}
            {hasMagic && (charVm.maxmp > 0 || charVm.fullMp > 0) ? (
              <div>
                法力 {charVm.mp} / {charVm.maxmp}
                {state.player.mpPlus > 0 ? `（法点 +${state.player.mpPlus}）` : ''}
              </div>
            ) : null}
            <div>
              饱食 {charVm.food}/{charVm.maxFood} · 饮水 {charVm.water}/{charVm.maxWater}
            </div>
            <div>
              阅历 {charVm.exp} · 潜能 {charVm.potential}
              {charVm.gold > 0 ? ` · 纹银 ${charVm.gold} 两` : ''}
            </div>
          </div>

          <div className="section-label">根骨禀赋</div>
          <div className="soft-card">
            <div>
              {fmtStat('膂力', charVm.derived.str, charVm.innate.str)} ·{' '}
              {fmtStat('敏捷', charVm.derived.agi, charVm.innate.agi)}
            </div>
            <div>
              {fmtStat('悟性', charVm.derived.int, charVm.innate.int)} ·{' '}
              {fmtStat('根骨', charVm.derived.bon, charVm.innate.bon)}
            </div>
            <div className="sub-note">
              攻势 {charVm.derived.atk} · 守御 {charVm.derived.pdef} · 出手{charVm.hitWeightLabel}
            </div>
            <div className="sub-note">
              道德 {charVm.morals}（{charVm.moralsLabel}） · 姿容{charVm.faceLabel}
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'skills' ? (
        <div>
          {(() => {
            const derived = derivePlayerStats(state.player, registry);
            const allSkills = selectSkillsTextList(state, registry);
            const filtered = allSkills.filter((sk) => {
              const def = registry.getSkill(sk.skillId);
              if (skillFilter === 'basic') return Boolean(def?.is_basic && sk.slotCategory !== 'knowledge');
              if (skillFilter === 'sect') return Boolean(!def?.is_basic && sk.slotCategory !== 'knowledge');
              if (skillFilter === 'knowledge') return sk.slotCategory === 'knowledge';
              return true;
            });

            const activeSlotRows = SKILL_SLOTS.filter(([slot]) => {
              if (slot === 'magic' && (!hasMagic || (state.player.maxmp <= 0 && !state.player.equippedSkills.magic))) {
                return false;
              }
              return Boolean(state.player.equippedSkills[slot]) || derived.slots[slot].effectiveLevel > 0;
            });

            const hasActiveSectForce = restVm.hasActiveSectForce;
            const isInjured = state.player.maxhp < derived.fullHp;
            const showCultivate =
              hasActiveSectForce || (hasMagic && state.player.maxmp > 0) || Boolean(state.offlineSession);

            if (allSkills.length === 0 && !showCultivate) {
              return (
                <div className="dim-note">
                  <div>尚未习得武学。可向镇中武馆师长请教筑基。</div>
                  {isInjured ? (
                    <div className="span-damage meta-sm">
                      身负内伤，可先服伤药、赴客栈宿歇或习得门派内功后运功疗伤。
                    </div>
                  ) : null}
                </div>
              );
            }

            return (
              <>
                {activeSlotRows.length > 0 ? (
                  <>
                    <div className="row-between">
                      <span className="section-label">激发槽位</span>
                      <CyclingTextControl
                        prefixLabel="粒度"
                        options={BATCH_GRANULARITY_OPTIONS}
                        currentValue={batchGranularity}
                        testId="skills-batch-cycle"
                        onSelectImmediate={onSetBatchGranularity}
                      />
                    </div>
                    <div className="soft-card" data-testid="equipped-skill-slots">
                      {activeSlotRows.map(([slot, label]) => {
                        const eqId = state.player.equippedSkills[slot];
                        const eqDef = eqId ? registry.getSkill(eqId) : undefined;
                        const eqLv = eqId ? (state.player.skills[eqId]?.level ?? 0) : 0;
                        const slotInfo = derived.slots[slot];
                        return (
                          <div key={slot} className="row-between" data-testid={`skill-slot-row-${slot}`}>
                            <div>
                              <span className="sub-note">{label} </span>
                              {eqId && eqDef ? (
                                <>
                                  <strong>{eqDef.name}</strong> {eqLv}级
                                  <span className="sub-note">（有效 {slotInfo.effectiveLevel}）</span>
                                  {slotInfo.mismatchWarning ? (
                                    <span className="span-damage"> {slotInfo.mismatchWarning}</span>
                                  ) : null}
                                </>
                              ) : (
                                <span className="sub-note">基本功（有效 {slotInfo.effectiveLevel}）</span>
                              )}
                            </div>
                            {eqId ? (
                              <button
                                type="button"
                                className="overlay-inline-btn"
                                onClick={() => onDispatchCommand({ type: 'EQUIP_SKILL', slot, skillId: null })}
                              >
                                卸下
                              </button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : null}

                <div className="section-label">所习武学（{allSkills.length}）</div>

                {allSkills.length >= 4 ? (
                  <div className="inline-row">
                    {(
                      [
                        ['all', '全部'],
                        ['basic', '基本'],
                        ['sect', '门派'],
                        ['knowledge', '学识'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className={`chrome-action-btn${skillFilter === key ? ' is-active' : ''}`}
                        onClick={() => setSkillFilter(key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                ) : null}

                {filtered.length === 0 ? (
                  <div className="dim-note">尚无此类武学。</div>
                ) : (
                  filtered.map((sk) => {
                    const def = registry.getSkill(sk.skillId);
                    const canEquip = Boolean(def && !def.is_basic && sk.slotCategory !== 'knowledge');
                    const primarySlot =
                      canEquip && sk.slotCategory !== 'knowledge'
                        ? (sk.slotCategory as SkillSlotKey)
                        : null;
                    const isEqPrimary = primarySlot ? state.player.equippedSkills[primarySlot] === sk.skillId : false;
                    const isEqParry = state.player.equippedSkills.parry === sk.skillId;

                    return (
                      <div key={sk.skillId} className="soft-card">
                        <div className="row-between">
                          <div>
                            <strong>{sk.name}</strong> {sk.level}级 <span className="sub-note">{sk.singleRealmName}</span>
                          </div>
                          <span className="meta-sm">
                            有效 {sk.effectiveLevel} · {sk.progress}/{sk.nextThreshold}
                          </span>
                        </div>
                        {canEquip ? (
                          <div className="row-wrap">
                            {primarySlot ? (
                              <button
                                type="button"
                                className="overlay-inline-btn"
                                data-testid={`equip-skill-${sk.skillId}`}
                                onClick={() =>
                                  onDispatchCommand({
                                    type: 'EQUIP_SKILL',
                                    slot: primarySlot,
                                    skillId: isEqPrimary ? null : sk.skillId,
                                  })
                                }
                              >
                                {isEqPrimary ? '卸下主槽' : '激发'}
                              </button>
                            ) : null}
                            {sk.slotCategory === 'weapon' || sk.slotCategory === 'unarmed' ? (
                              <button
                                type="button"
                                className="overlay-inline-btn"
                                data-testid={`equip-parry-${sk.skillId}`}
                                onClick={() =>
                                  onDispatchCommand({
                                    type: 'EQUIP_SKILL',
                                    slot: 'parry',
                                    skillId: isEqParry ? null : sk.skillId,
                                  })
                                }
                              >
                                {isEqParry ? '卸下招架' : '配为招架'}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={!sk.canPractice}
                              className="overlay-inline-btn"
                              title={sk.practiceBlockedReason}
                              data-testid={`practice-skill-${sk.skillId}`}
                              onClick={() => {
                                onClose();
                                onRunInstantBatch({ kind: 'practice', skillId: sk.skillId, maxSteps: 40 });
                              }}
                            >
                              演练{sk.practiceBlockedReason ? `（${sk.practiceBlockedReason}）` : ''}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                )}

                {showCultivate ? (
                  <>
                    <div className="section-label">静修与闭关</div>
                    <div className="row-wrap">
                      {hasActiveSectForce ? (
                        <>
                          <button
                            type="button"
                            disabled={!restVm.meditate.enabled}
                            title={restVm.meditate.disabledReason}
                            className="overlay-inline-btn"
                            onClick={() => {
                              onClose();
                              onRunInstantBatch({ kind: 'meditate_fp', maxSteps: 80 });
                            }}
                          >
                            打坐 · 修炼内力
                          </button>
                          <button
                            type="button"
                            disabled={!restVm.heal.enabled}
                            title={restVm.heal.disabledReason}
                            className="overlay-inline-btn"
                            onClick={() => onDispatchCommand({ type: 'HEAL_INJURY' })}
                          >
                            疗伤 · 修复内伤
                          </button>
                        </>
                      ) : null}
                      {hasMagic && state.player.maxmp > 0 ? (
                        <button
                          type="button"
                          className="overlay-inline-btn"
                          onClick={() => {
                            onClose();
                            onRunInstantBatch({ kind: 'meditate_mp', maxSteps: 40 });
                          }}
                        >
                          冥思 · 修炼法力
                        </button>
                      ) : null}
                      {state.offlineSession ? (
                        <button type="button" className="overlay-inline-btn" onClick={onResolveOfflineNow}>
                          出关结算
                        </button>
                      ) : hasActiveSectForce ? (
                        <button
                          type="button"
                          disabled={!restVm.offline.canMeditateFp}
                          title={restVm.offline.disabledReason}
                          className="overlay-inline-btn"
                          onClick={() =>
                            onDispatchCommand({
                              type: 'START_OFFLINE',
                              kind: 'meditate_fp',
                              startedAtUnixMs: Date.now(),
                            })
                          }
                        >
                          闭关 · 离线修行
                        </button>
                      ) : null}
                    </div>
                  </>
                ) : isInjured ? (
                  <div className="span-damage meta-sm">
                    身负内伤，可先服伤药、赴客栈宿歇或习得并激发门派内功后运功疗伤。
                  </div>
                ) : null}
              </>
            );
          })()}
        </div>
      ) : null}

      {tab === 'inventory' ? (
        <div>
          {(() => {
            const invVm = selectInventoryTextList(state, registry);
            const equippedEntries = GEAR_SLOTS.flatMap(([slot, label]) => {
              const itemId = state.player.equippedGear[slot];
              const itemDef = itemId ? registry.getItem(itemId) : undefined;
              return itemId && itemDef ? [{ slot, label, itemId, name: itemDef.name }] : [];
            });

            return (
              <>
                {invVm.overflowStash.length > 0 ? (
                  <div className="soft-card" data-testid="inv-overflow-section">
                    <div className="row-between">
                      <strong>满包暂存（{invVm.overflowStash.length}）</strong>
                      <button
                        type="button"
                        className="overlay-inline-btn"
                        onClick={() => onDispatchCommand({ type: 'CLAIM_OVERFLOW' })}
                      >
                        取回至行囊
                      </button>
                    </div>
                    <div className="sub-note">
                      {invVm.overflowStash.map((ov) => `${ov.name} ×${ov.quantity}`).join('、')}
                    </div>
                  </div>
                ) : null}

                {equippedEntries.length > 0 ? (
                  <>
                    <div className="section-label">已穿戴披挂</div>
                    <div className="soft-card row-wrap">
                      {equippedEntries.map((eq) => (
                        <button
                          key={eq.slot}
                          type="button"
                          className="chrome-action-btn is-pill"
                          onClick={() => onDispatchCommand({ type: 'EQUIP_ITEM', itemId: eq.itemId })}
                        >
                          {eq.label} · {eq.name}（卸）
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}

                <div className="section-label">
                  随身物件（{invVm.usedSlots} / {invVm.capacity}）
                </div>

                {invVm.items.length === 0 ? (
                  <div className="dim-note">行囊空空如也。</div>
                ) : (
                  invVm.items.map((it) => (
                    <div key={it.itemId} className="soft-card">
                      <div className="row-between">
                        <div>
                          <strong>{it.name}</strong>
                          {it.quantity > 1 ? ` ×${it.quantity}` : ''}
                          {it.equipped ? <span className="dim-sm"> 已穿戴</span> : null}
                        </div>
                        {it.equipDiff && it.equipDiff.length > 0 && !it.equipped ? (
                          <span className="span-heal meta-sm">{it.equipDiff.join(' ')}</span>
                        ) : null}
                      </div>
                      <div className="sub-note">{it.desc}</div>
                      <div className="row-wrap">
                        {it.equippable ? (
                          <button
                            type="button"
                            className="overlay-inline-btn"
                            data-testid={`equip-item-${it.itemId}`}
                            onClick={() => onDispatchCommand({ type: 'EQUIP_ITEM', itemId: it.itemId })}
                          >
                            {it.equipped ? '卸下' : '穿戴'}
                          </button>
                        ) : null}
                        {it.usableOutOfCombat ? (
                          <button
                            type="button"
                            className="overlay-inline-btn"
                            data-testid={`use-item-${it.itemId}`}
                            onClick={() => onDispatchCommand({ type: 'USE_ITEM', itemId: it.itemId })}
                          >
                            使用
                          </button>
                        ) : null}
                        {it.droppable ? (
                          <button
                            type="button"
                            className="overlay-inline-btn span-damage"
                            data-testid={`drop-item-${it.itemId}`}
                            onClick={() => onDispatchCommand({ type: 'DROP_ITEM', itemId: it.itemId, count: 1 })}
                          >
                            舍弃
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))
                )}

                {invVm.keyCollectibles.length > 0 ? (
                  <div data-testid="inv-keys-section">
                    <div className="section-label">随身信物</div>
                    {invVm.keyCollectibles.map((k) => (
                      <div key={k.itemId} className="soft-card">
                        <strong>{k.name}</strong>
                        <div className="sub-note">{k.desc}</div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            );
          })()}
        </div>
      ) : null}

      {tab === 'map' ? (
        <div>
          <div className="inline-row">
            {(
              [
                ['region', '本境街巷'],
                ['world', '九州大势'],
              ] as const
            ).map(([sc, lb]) => (
              <button
                key={sc}
                type="button"
                className={`chrome-action-btn${mapScope === sc ? ' is-active' : ''}`}
                data-testid={`map-scope-${sc}`}
                onClick={() => setMapScope(sc)}
              >
                {lb}
              </button>
            ))}
          </div>
          {(() => {
            const mapBlock = selectAsciiMap(state, registry, mapScope);
            const quickRoom = selectRoomQuickSummary(state, registry);
            const anchors =
              derivePlayerStats(state.player, registry).slots.dodge.effectiveLevel > 0
                ? selectFlyAnchorsTextList(state, registry)
                : [];
            return (
              <>
                <AsciiGridBox
                  {...(mapBlock.asciiHeader ? { header: stripOuterBrackets(mapBlock.asciiHeader) } : {})}
                  gridRows={mapBlock.gridRows ?? []}
                  {...(mapBlock.asciiLegend ? { legend: mapBlock.asciiLegend } : {})}
                  testId="overlay-ascii-grid-box"
                />
                <div className="section-label">邻接去向（{quickRoom.nodeName}）</div>
                <div className="row-wrap">
                  {quickRoom.exits.map((ex) => (
                    <button
                      key={`${ex.dir}_${ex.targetNodeId}`}
                      type="button"
                      disabled={!ex.enabled}
                      className="chrome-action-btn is-pill"
                      onClick={() =>
                        onDispatchCommand({ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir })
                      }
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
                {anchors.length > 0 ? (
                  <>
                    <div className="section-label">轻功落点</div>
                    {anchors.map((a) => (
                      <div key={a.anchorId} className="sub-note">
                        {a.label}（轻功 ≥{a.minDodgeEffLv} · 内力 {a.fpCost}）
                      </div>
                    ))}
                  </>
                ) : null}
              </>
            );
          })()}
        </div>
      ) : null}

      {tab === 'journal' ? (
        <div>
          {(() => {
            const jVm = selectJournalTextList(state);
            const replays = combatReplays.filter((r) => r.rounds.length > 0);
            return (
              <>
                <div className="sub-note">已探明地界 {jVm.visitedCount} 处</div>
                {replays.length > 0 ? (
                  <>
                    <div className="section-label">近期战报回放</div>
                    <div className="row-wrap">
                      {replays.map((rep) => (
                        <button
                          key={rep.battleId}
                          type="button"
                          className="chrome-action-btn is-pill"
                          data-testid={`journal-replay-${rep.battleId}`}
                          onClick={() => onOpenReplay(rep.battleId)}
                        >
                          对阵{rep.enemyName}（{rep.rounds.length}合）
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}
                <div className="section-label">江湖传闻</div>
                {jVm.rumors.length === 0 ? (
                  <div className="dim-note">尚未听闻异事。不妨细察镇上酒旗告示或与师长交谈。</div>
                ) : (
                  <div className="soft-card">
                    {jVm.rumors.map((r, idx) => (
                      <div key={idx}>{r}</div>
                    ))}
                  </div>
                )}
                {jVm.recentLogs.length > 0 ? (
                  <>
                    <div className="section-label">近期行迹</div>
                    <div className="soft-card">
                      {[...jVm.recentLogs].reverse().map((log, idx) => (
                        <div key={idx} className="sub-note">
                          {log}
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}
              </>
            );
          })()}
        </div>
      ) : null}

      {tab === 'settings' ? (
        <div>
          <div className="section-label">本地卷宗</div>
          {slotSummaries.map((slot) => {
            const isAuto = slot.slotId === 'auto';
            return (
              <div key={slot.slotId} className="soft-card row-between">
                <div>
                  <strong>{slot.slotLabel}</strong>
                  <div className="sub-note">
                    {slot.status === 'empty' ? (
                      <span className="dim-note">空置</span>
                    ) : slot.status === 'ok' ? (
                      <span>
                        {slot.playerName} · {slot.locationName} · {slot.realmName}
                        {slot.recoveredFromBackup ? '（自备份恢复）' : ''}
                      </span>
                    ) : (
                      <span className="span-damage">{slot.warningMessage}</span>
                    )}
                  </div>
                </div>
                <div className="inline-row">
                  {slot.status === 'ok' ? (
                    <button
                      type="button"
                      className="overlay-inline-btn"
                      data-testid={`load-slot-${slot.slotId}`}
                      onClick={async () => setLocalNotice((await onLoadSlot(slot.slotId)).message)}
                    >
                      读档
                    </button>
                  ) : null}
                  {!isAuto && slot.status === 'empty' ? (
                    <button
                      type="button"
                      className="overlay-inline-btn"
                      data-testid={`save-slot-${slot.slotId}`}
                      onClick={async () => setLocalNotice((await onSaveManualSlot(slot.slotId)).message)}
                    >
                      录档
                    </button>
                  ) : null}
                  {!isAuto && slot.status !== 'empty' ? (
                    <button
                      type="button"
                      disabled={slot.status === 'future_locked'}
                      className="overlay-inline-btn span-damage"
                      data-testid={`overwrite-slot-${slot.slotId}`}
                      onClick={() => setPendingOverwriteSlot(slot)}
                    >
                      {slot.status === 'future_locked' ? '高版本受保护' : '覆写'}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}

          {pendingOverwriteSlot ? (
            <TwoStepConfirmPrompt
              mode="direct"
              testIdPrefix="overwrite-slot"
              confirmSpec={{
                warningText: `原${pendingOverwriteSlot.slotLabel}履历将永久覆写，请核对新旧记录：`,
                cancelLabel: '保留原卷',
                confirmLabel: '确认覆写',
                cooldownMs: 400,
              }}
              detailLines={[
                `原卷：${pendingOverwriteSlot.playerName ?? '未知'} · ${pendingOverwriteSlot.realmName ?? ''}`,
                `新卷：${charVm.name} · ${charVm.realmName}`,
              ]}
              onCancel={() => setPendingOverwriteSlot(null)}
              onConfirm={async () => {
                const targetId = pendingOverwriteSlot.slotId;
                setPendingOverwriteSlot(null);
                setLocalNotice((await onSaveManualSlot(targetId)).message);
              }}
            />
          ) : null}

          <div className="section-label">跨机备份与密令</div>
          <div className="row-wrap">
            <button
              type="button"
              className="overlay-inline-btn"
              data-testid="export-wxm1-btn"
              onClick={async () => {
                const code = onExportWxm1();
                if (!code) return;
                setExportedCode(code);
                if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                  try {
                    await navigator.clipboard.writeText(code);
                    setLocalNotice(`已复制江湖密令（${code.length} 字）。`);
                    return;
                  } catch {
                    // Fallback to textarea
                  }
                }
                setLocalNotice(`已生成江湖密令（${code.length} 字），请长按全选复制。`);
              }}
            >
              复制江湖密令
            </button>
            <button
              type="button"
              className="overlay-inline-btn"
              data-testid="export-json-btn"
              onClick={() => {
                const json = onExportJson('manual_export');
                if (json) {
                  triggerJsonDownload(`wuxia-${charVm.name}.json`, json);
                  setLocalNotice('已导出 .json 卷宗文件。');
                }
              }}
            >
              导出文件
            </button>
            <button
              type="button"
              className="overlay-inline-btn"
              data-testid="toggle-import-panel-btn"
              onClick={() => setShowImportPanel((v) => !v)}
            >
              {showImportPanel ? '收起恢复' : '恢复密令或文件'}
            </button>
          </div>

          {exportedCode ? (
            <textarea
              readOnly
              rows={3}
              className="code-textarea"
              value={exportedCode}
              aria-label="已生成江湖密令"
              data-testid="wxm1-export-output"
              onFocus={(e) => e.currentTarget.select()}
            />
          ) : null}

          {showImportPanel ? (
            <div className="soft-card">
              <textarea
                rows={2}
                className="code-textarea"
                value={pasteCodeInput}
                onChange={(e) => setPasteCodeInput(e.target.value)}
                placeholder="粘贴 WXM1.<载荷>.<校验> 密令还原"
                aria-label="粘贴江湖密令恢复"
                data-testid="wxm1-import-input"
              />
              <div className="row-between">
                <label className="overlay-inline-btn">
                  导入 .json 文件
                  <input
                    type="file"
                    accept=".json,application/json"
                    data-testid="import-json-input"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setLocalNotice((await onImportJson(await file.text())).message);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="overlay-inline-btn"
                  data-testid="wxm1-import-submit-btn"
                  onClick={async () => setLocalNotice((await onImportWxm1(pasteCodeInput)).message)}
                >
                  核验恢复
                </button>
              </div>
            </div>
          ) : null}

          <div className="item-row">
            <button
              type="button"
              className="overlay-inline-btn sub-note"
              data-testid="return-create-screen-btn"
              onClick={onReturnToCreate}
            >
              返回初入江湖页
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
