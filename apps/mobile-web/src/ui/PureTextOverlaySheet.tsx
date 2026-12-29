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
  type BriefMode,
  type CombatFreeActionMode,
  type GameCommand,
  type GameState,
  type GearSlotKey,
  type NpcCombatEntryMode,
  type PaceMode,
  type SkillSlotKey,
} from '@wuxia/engine';
import { useEffect, useRef, useState } from 'react';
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
import {
  checkForAppUpdate,
  getAppVersion,
  getPendingUpdateResult,
  reloadForAppUpdate,
  type UpdateCheckStatus,
} from '../platform/updateCheck.js';
import {
  formatIdleRateSummary,
  type CombatReplayRecord,
  type InstantBatchInput,
  type OverlayTab,
} from '../store/gameStore.js';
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
  onRunInstantBatch: (plan: InstantBatchInput) => void;
  onResolveOfflineNow?: () => void;
  onUpdatePrefs: (patch: Partial<UiPreferences>, options?: { debounceSave?: boolean }) => void;
  onSaveManualSlot: (slotId: SaveSlotId) => Promise<{ ok: boolean; message: string }>;
  onLoadSlot: (slotId: SaveSlotId) => Promise<{ ok: boolean; message: string }>;
  onImportWxm1: (rawCode: string) => Promise<{ ok: boolean; message: string }>;
  onImportJson: (rawJson: string) => Promise<{ ok: boolean; message: string }>;
  onExportWxm1: () => string | null;
  onExportJson: (slotId?: string) => string | null;
  onReturnToCreate: () => void;
  onReloadApp?: () => void;
}

const TAB_TITLES: Record<OverlayTab, string> = {
  character: '人物',
  skills: '武学',
  inventory: '行囊',
  map: '舆图',
  journal: '江湖录',
  help: '江湖指南',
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

const SUB_TABS_UNDER_MORE = new Set<OverlayTab>(['character', 'map', 'journal', 'help', 'settings']);

const HELP_GUIDE_ITEMS: ReadonlyArray<readonly [string, string]> = [
  [
    '一 · 五项资粮与内伤',
    '气血分外伤（调息/吃肉包可复）与内伤（上限低于满值，须疗伤/金创药/宿客栈）；内力驱绝招与调息；潜能为通用成长燃料；经验定境界与等级墙；银两行市井交易。',
  ],
  [
    '二 · 持续周天（不限时长 · 不增岁）',
    '离线与日常操作均按真实时间持续积攒潜能、经验与银两，不设封顶且不增年岁；激发门派内功心法与读书识字可提速（银两独立稳定），主动历练仍远快于静候。',
  ],
  [
    '三 · 修炼与休整分工',
    '「休整」内可一键调息；安全无伤「打坐冲关」与条件齐备「演武练功」均严格 0 潜能；通用潜能主投师长「请教」，险地或未齐条件时亦可用「潜能凝气」「潜能研习」应急直通。',
  ],
  [
    '四 · 切磋试招 vs 生死决斗',
    '「切磋」点到为止，战后精确复原气血内力且随时必成收手；「决斗」见生死，胜后斩杀或饶命影响善恶道德，高危操作均带二次防误触确认。',
  ],
  [
    '五 · 本地卷宗、密令与更新',
    '纯离线实时存入【自动卷宗】；「卷宗存档」可手存三份定格卷宗、复制 WXM1 密令或导出 JSON 备份，并随时点「检查更新」安全升级。',
  ],
];

function fmtStat(label: string, dVal: number, iVal: number): string {
  return dVal === iVal ? `${label} ${dVal}` : `${label} ${dVal}（先天${iVal}）`;
}

function InlineBtn({
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>): React.JSX.Element {
  return (
    <button
      type="button"
      className={className ? `overlay-inline-btn ${className}` : 'overlay-inline-btn'}
      {...props}
    />
  );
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
  onUpdatePrefs,
  onSaveManualSlot,
  onLoadSlot,
  onImportWxm1,
  onImportJson,
  onExportWxm1,
  onExportJson,
  onReturnToCreate,
  onReloadApp = reloadForAppUpdate,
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
  const [updateState, setUpdateState] = useState<{ status: UpdateCheckStatus; message: string }>(
    () => getPendingUpdateResult() ?? { status: 'idle', message: '' },
  );
  const updateAbortRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      updateAbortRef.current?.abort();
    },
    [],
  );

  const handleCheckUpdate = () => {
    if (updateState.status === 'checking') return;
    updateAbortRef.current?.abort();
    const ctrl = new AbortController();
    updateAbortRef.current = ctrl;
    setUpdateState({ status: 'checking', message: '正在检查更新…' });
    void checkForAppUpdate({ signal: ctrl.signal }).then((res) => {
      if (ctrl.signal.aborted || res.status === 'aborted') return;
      setUpdateState(res);
    });
  };

  const charVm = selectCharacterTextSheet(state, registry);
  const locationText = registry.getNode(state.currentNodeId)?.name ?? state.currentNodeId;
  const timeText = formatShichen(state.virtualTimeSec);
  const restVm = selectRestMenuPreview(state, registry);
  const idleRateText = formatIdleRateSummary(
    restVm.idleRates,
    registry.balance.clock.offline_cap_sec,
  );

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
  const noticeOf = (p: Promise<{ message: string }>) => {
    void p.then((r) => setLocalNotice(r.message));
  };
  const runBatch = (plan: InstantBatchInput) => {
    onClose();
    onRunInstantBatch(plan);
  };
  const setPref = (patch: Partial<UiPreferences>) => onUpdatePrefs(patch, { debounceSave: true });
  const setCfg = (patch: Partial<GameState['config']>) =>
    onDispatchCommand({ type: 'SET_CONFIG', patch }, { debounceSave: true });

  type PrefRow = readonly [
    string,
    ReadonlyArray<{ label: string; value: unknown }>,
    unknown,
    (v: never) => void,
    string?,
  ];
  const opts = (pairs: ReadonlyArray<readonly [string, unknown]>) =>
    pairs.map(([label, value]) => ({ label, value }));
  const renderPrefRows = (rows: ReadonlyArray<PrefRow>) => (
    <div className="soft-card row-wrap">
      {rows.map(([label, options, cur, onPick, testId]) => (
        <CyclingTextControl
          key={label}
          prefixLabel={label}
          options={options}
          currentValue={cur}
          {...(testId ? { testId } : {})}
          onSelectImmediate={(v) => onPick(v as never)}
        />
      ))}
    </div>
  );

  const basicPrefRows: ReadonlyArray<PrefRow> = [
    ['纸色', opts([['宣纸', 'paper'], ['夜墨', 'night'], ['古屏', 'terminal']]), prefs.theme, (theme: ThemeId) => setPref({ theme }), 'pref-theme-cycle'],
    ['字号', opts([['标准17', 17], ['舒朗19', 19], ['特大21', 21], ['紧凑15', 15]]), prefs.fontSizeBody, (fontSizeBody: BodyFontSizePx) => setPref({ fontSizeBody }), 'pref-fontsize-cycle'],
    ['战报', COMBAT_SPEED_OPTIONS, prefs.combatSpeed, (combatSpeed: CombatPlaybackSpeed) => setPref({ combatSpeed }), 'pref-speed-cycle'],
  ];

  const advPrefRows: ReadonlyArray<PrefRow> = [
    ['走图', opts([['熟路简景', 'first_full_revisit_brief'], ['常驻详景', 'always_full']]), state.config.briefMode, (briefMode: BriefMode) => setCfg({ briefMode })],
    ['交锋', opts([['切磋决斗', 'dual'], ['单战斗', 'single']]), state.config.npcCombatEntryMode, (npcCombatEntryMode: NpcCombatEntryMode) => setCfg({ npcCombatEntryMode })],
    ['规则', opts([['均衡', 'balanced'], ['经典', 'classic_free']]), state.config.combatFreeActionMode, (combatFreeActionMode: CombatFreeActionMode) => setCfg({ combatFreeActionMode })],
    ['节奏', opts([['流畅', 'fast'], ['原速', 'classic']]), state.config.paceMode, (paceMode: PaceMode) => setCfg({ paceMode })],
    ['落字', opts([['淡入', true], ['直出', false]]), prefs.textFade, (textFade: boolean) => setPref({ textFade })],
    ['停靠', opts([['右手', 'right'], ['左手', 'left']]), prefs.handMode, (handMode: HandDockMode) => setPref({ handMode })],
    ['短令栏', opts([['隐藏', false], ['开启', true]]), prefs.showCmdInput, (showCmdInput: boolean) => setPref({ showCmdInput })],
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
              ['help', '江湖指南', '资粮 · 周天 · 修炼 · 存档'],
              ['settings', '卷宗存档', `本地 ${savedCount} 卷 · v${getAppVersion()}`],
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
                {renderPrefRows(basicPrefRows)}
                <InlineBtn
                  className="sub-note"
                  data-testid="toggle-advanced-prefs-btn"
                  onClick={() => setShowAdvancedPrefs((v) => !v)}
                >
                  {showAdvancedPrefs ? '收起进阶选项' : '进阶规则与极客选项'}
                </InlineBtn>
                {showAdvancedPrefs ? renderPrefRows(advPrefRows) : null}
              </>
            );
          })()}
        </div>
      ) : null}

      {tab === 'help' ? (
        <div data-testid="help-guide-body">
          {HELP_GUIDE_ITEMS.map(([title, body]) => (
            <div key={title} className="soft-card">
              <div>
                <strong>{title}</strong>
              </div>
              <div className="sub-note">{body}</div>
            </div>
          ))}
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
              <InlineBtn
                className="meta-sm"
                style={{ paddingRight: 0 }}
                onClick={() => setShowAllRealms((v) => !v)}
              >
                {showAllRealms ? '收起名录' : '五十阶名录'}
              </InlineBtn>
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
                    <InlineBtn onClick={() => onDispatchCommand({ type: 'HEAL_INJURY' })}>
                      疗伤 · 修复内伤
                    </InlineBtn>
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
            <div>
              经验 {charVm.exp} · 潜能 {charVm.potential} · 银两 {charVm.gold} 两
            </div>
            <div className="dim-sm" data-testid="char-idle-rate-line">
              {idleRateText}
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

            const activeSlotRows = SKILL_SLOTS.filter(
              ([slot]) =>
                Boolean(state.player.equippedSkills[slot]) || derived.slots[slot].effectiveLevel > 0,
            );

            const isInjured = state.player.maxhp < derived.fullHp;

            if (allSkills.length === 0) {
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
                    <div className="section-label">激发槽位</div>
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
                              <InlineBtn
                                onClick={() => onDispatchCommand({ type: 'EQUIP_SKILL', slot, skillId: null })}
                              >
                                卸下
                              </InlineBtn>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : null}

                <div className="row-between">
                  <span className="section-label">
                    所习武学（{allSkills.length}）· 潜能 {state.player.potential}
                  </span>
                  <CyclingTextControl
                    options={BATCH_GRANULARITY_OPTIONS}
                    currentValue={batchGranularity}
                    testId="skills-batch-cycle"
                    onSelectImmediate={onSetBatchGranularity}
                  />
                </div>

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
                              <InlineBtn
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
                              </InlineBtn>
                            ) : null}
                            {sk.slotCategory === 'weapon' || sk.slotCategory === 'unarmed' ? (
                              <InlineBtn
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
                              </InlineBtn>
                            ) : null}
                            {!sk.allowPractice ? (
                              <span className="dim-sm" style={{ alignSelf: 'center' }}>
                                须向师长请教
                              </span>
                            ) : sk.canPractice ? (
                              <InlineBtn
                                title="条件齐备 · 0潜能自练"
                                data-testid={`practice-skill-${sk.skillId}`}
                                onClick={() =>
                                  runBatch({ kind: 'practice', skillId: sk.skillId, maxSteps: 20000 })
                                }
                              >
                                演武练功
                              </InlineBtn>
                            ) : sk.canStudyPot ? (
                              <InlineBtn
                                title={
                                  sk.practiceBlockedReason
                                    ? `${sk.practiceBlockedReason} · 改耗潜能研习`
                                    : '耗潜能研习'
                                }
                                data-testid={`study-pot-skill-${sk.skillId}`}
                                onClick={() =>
                                  runBatch({ kind: 'study_pot', skillId: sk.skillId, maxSteps: 20000 })
                                }
                              >
                                潜能研习
                              </InlineBtn>
                            ) : (
                              <>
                                <InlineBtn
                                  disabled
                                  title={sk.practiceBlockedReason ?? sk.studyPotBlockedReason}
                                  data-testid={`practice-skill-${sk.skillId}`}
                                >
                                  演武练功
                                </InlineBtn>
                                {sk.practiceBlockedReason ? (
                                  <span className="dim-sm" style={{ alignSelf: 'center' }}>
                                    {sk.practiceBlockedReason}
                                  </span>
                                ) : null}
                              </>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                )}

                {isInjured ? (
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
                      <InlineBtn onClick={() => onDispatchCommand({ type: 'CLAIM_OVERFLOW' })}>
                        取回至行囊
                      </InlineBtn>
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
                          <InlineBtn
                            data-testid={`equip-item-${it.itemId}`}
                            onClick={() => onDispatchCommand({ type: 'EQUIP_ITEM', itemId: it.itemId })}
                          >
                            {it.equipped ? '卸下' : '穿戴'}
                          </InlineBtn>
                        ) : null}
                        {it.usableOutOfCombat ? (
                          <InlineBtn
                            data-testid={`use-item-${it.itemId}`}
                            onClick={() => onDispatchCommand({ type: 'USE_ITEM', itemId: it.itemId })}
                          >
                            使用
                          </InlineBtn>
                        ) : null}
                        {it.droppable ? (
                          <InlineBtn
                            className="span-damage"
                            data-testid={`drop-item-${it.itemId}`}
                            onClick={() => onDispatchCommand({ type: 'DROP_ITEM', itemId: it.itemId, count: 1 })}
                          >
                            舍弃
                          </InlineBtn>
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
                  <strong>{slot.slotLabel}</strong>{' '}
                  <span className="dim-sm">{isAuto ? '（实时）' : '（定格）'}</span>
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
                    <InlineBtn
                      data-testid={`load-slot-${slot.slotId}`}
                      onClick={() => noticeOf(onLoadSlot(slot.slotId))}
                    >
                      读档
                    </InlineBtn>
                  ) : null}
                  {!isAuto && slot.status === 'empty' ? (
                    <InlineBtn
                      data-testid={`save-slot-${slot.slotId}`}
                      onClick={() => noticeOf(onSaveManualSlot(slot.slotId))}
                    >
                      录档
                    </InlineBtn>
                  ) : null}
                  {!isAuto && slot.status !== 'empty' ? (
                    <InlineBtn
                      disabled={slot.status === 'future_locked'}
                      className="span-damage"
                      data-testid={`overwrite-slot-${slot.slotId}`}
                      onClick={() => setPendingOverwriteSlot(slot)}
                    >
                      {slot.status === 'future_locked' ? '高版本受保护' : '覆写'}
                    </InlineBtn>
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
              onConfirm={() => {
                const targetId = pendingOverwriteSlot.slotId;
                setPendingOverwriteSlot(null);
                noticeOf(onSaveManualSlot(targetId));
              }}
            />
          ) : null}

          <div className="section-label">跨机备份与密令</div>
          <div className="row-wrap">
            <InlineBtn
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
            </InlineBtn>
            <InlineBtn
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
            </InlineBtn>
            <InlineBtn
              data-testid="toggle-import-panel-btn"
              onClick={() => setShowImportPanel((v) => !v)}
            >
              {showImportPanel ? '收起恢复' : '恢复密令或文件'}
            </InlineBtn>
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
                      noticeOf(onImportJson(await file.text()));
                      e.target.value = '';
                    }}
                  />
                </label>
                <InlineBtn
                  data-testid="wxm1-import-submit-btn"
                  onClick={() => noticeOf(onImportWxm1(pasteCodeInput))}
                >
                  核验恢复
                </InlineBtn>
              </div>
            </div>
          ) : null}

          <div className="item-row">
            <InlineBtn
              className="sub-note"
              data-testid="return-create-screen-btn"
              onClick={onReturnToCreate}
            >
              返回初入江湖页
            </InlineBtn>
          </div>

          <div className="section-label">版本与更新</div>
          <div className="soft-card" data-testid="settings-version-card">
            <div className="row-between">
              <div>
                <strong>当前版本</strong>{' '}
                <span className="sub-note" data-testid="app-version-text">
                  v{getAppVersion()}
                </span>
              </div>
              <InlineBtn
                disabled={updateState.status === 'checking'}
                data-testid="check-update-btn"
                onClick={handleCheckUpdate}
              >
                {updateState.status === 'checking' ? '检查中…' : '检查更新'}
              </InlineBtn>
            </div>
            {updateState.message ? (
              <div
                role="status"
                className={`sub-note${
                  updateState.status === 'ready'
                    ? ' span-heal'
                    : updateState.status === 'error'
                      ? ' span-damage'
                      : ''
                }`}
                data-testid="update-status-text"
              >
                {updateState.message}
                {updateState.status === 'ready' && (isCombatDisplayActive || state.activeCombat)
                  ? '（当前战局已实时存盘）'
                  : null}
              </div>
            ) : null}
            {updateState.status === 'ready' ? (
              <InlineBtn data-testid="apply-update-btn" onClick={onReloadApp}>
                立即切换
              </InlineBtn>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
