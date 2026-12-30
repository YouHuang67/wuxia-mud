import type { ContentRegistry, SkillDef } from '@wuxia/content-schema';
import {
  derivePlayerStats,
  formatCompactNumber,
  formatShichen,
  hasAnyEquippableSpecialSkill,
  selectAsciiMap,
  selectCharacterTextSheet,
  selectEndingSummary,
  selectFlyAnchorsTextList,
  selectInventoryTextList,
  selectJournalTextList,
  selectNpcTextSheet,
  selectRestMenuPreview,
  selectRoomQuickSummary,
  selectSkillsTextList,
  type BatchGranularity,
  type EndingSummaryVM,
  type GameCommand,
  type GameState,
  type LiveResourceOverrides,
  type ManualStudyActionVM,
  type PendingIdlePreview,
  type SkillSlotKey,
} from '@wuxia/engine';
import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  triggerJsonDownload,
  type BodyFontSizePx,
  type CombatPlaybackSpeed,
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
  type NpcDrawerFocusSection,
  type OverlayTab,
} from '../store/gameStore.js';
import { AsciiGridBox } from './AsciiGridBox.js';
import {
  BATCH_GRANULARITY_OPTIONS,
  COMPASS_DIR_LABELS,
  LEARN_GRANULARITY_OPTIONS,
} from './ContextQuickTextRow.js';
import { SegmentedControl } from './CyclingTextControl.js';
import { TextBlockView } from './TextBlockView.js';
import { realmIndexToTierGroup } from './TextSpanButton.js';
import { mkConfirm, stripOuterBrackets, TwoStepConfirmPrompt } from './TwoStepConfirmPrompt.js';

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
  activeEnding?: EndingSummaryVM | null;
  noticeBanner: string | null;
  overlayFeedback: string | null;
  liveIdlePreview?: PendingIdlePreview | null;
  onSelectOverlayTab: (tab: OverlayTab) => void;
  onOpenReplay: (battleId: string) => void;
  onOpenEnding?: (endingId: string) => void;
  onOpenNpcSection?: (npcId: string, focusSection?: NpcDrawerFocusSection) => void;
  onClose: () => void;
  onDispatchCommand: (command: GameCommand, options?: { debounceSave?: boolean }) => void;
  onSetBatchGranularity: (g: BatchGranularity) => void;
  onRunInstantBatch: (plan: InstantBatchInput) => void;
  onStudyManualBatch?: (itemId: string, skillId?: string) => void;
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
  character: '人物属性',
  skills: '武学',
  inventory: '行囊',
  map: '地图',
  journal: '悬赏与传闻',
  help: '玩法指南',
  settings: '存档',
  more: '更多',
  replay: '战报回放',
  ending: '终局卷轴',
};

const SKILL_SLOTS: ReadonlyArray<readonly [SkillSlotKey, string]> = [
  ['unarmed', '拳脚'],
  ['weapon', '兵刃'],
  ['dodge', '轻功'],
  ['force', '内功'],
  ['parry', '招架'],
];

const SUB_TABS_UNDER_MORE = new Set<OverlayTab>(['map', 'journal', 'help', 'settings']);

const THEME_OPTIONS: ReadonlyArray<{ label: string; value: ThemeId }> = [
  { label: '宣纸', value: 'paper' },
  { label: '夜墨', value: 'night' },
  { label: '古屏', value: 'terminal' },
];

const FONT_SIZE_OPTIONS: ReadonlyArray<{ label: string; value: BodyFontSizePx }> = [
  { label: '小', value: 15 },
  { label: '中', value: 17 },
  { label: '大', value: 19 },
  { label: '特大', value: 21 },
];

const MORE_SPEED_OPTIONS: ReadonlyArray<{ label: string; value: CombatPlaybackSpeed }> = [
  { label: '慢', value: 'beat' },
  { label: '快', value: 'fast' },
  { label: '极速', value: 'instant' },
];

const HELP_GUIDE_ITEMS: ReadonlyArray<readonly [string, string]> = [
  [
    '一 · 怎么变强',
    '用潜能找师父学武，实战经验决定上限；挂机、义工、悬赏和除恶都能涨经验潜能。学会内功心法并在「武学」装配后，去「休整」免费打坐涨内力与血上限；根基稳固后可出镇拜六大门派，或读秘籍自立「逍遥散人」。',
  ],
  [
    '二 · 回血与疗伤',
    '血量减少是外伤，点「休整」或吃药补回；血上限降低是内伤，需吃金创药、客栈休息，或装配内功心法运功疗伤。',
  ],
  [
    '三 · 切磋与决斗',
    '「切磋」点到为止、战后回满且随时收手；「决斗」分生死，胜可得经验、潜能与战利品，遇看不透深浅的高手莫轻敌。',
  ],
];

const SLOT_CAT_LABELS: Record<string, string> = {
  knowledge: '学识',
  force: '内功',
  dodge: '轻功',
  parry: '招架',
  unarmed: '拳脚',
};
const WEAPON_CAT_LABELS: Record<string, string> = {
  sword: '剑法',
  blade: '刀法',
  staff: '棍杖',
  whip: '鞭法',
};

function fmtStat(label: string, dVal: number, iVal: number): string {
  return dVal === iVal ? `${label} ${dVal}` : `${label} ${dVal}（基础${iVal}）`;
}

function getSkillCategoryTag(def: SkillDef | undefined, slotCategory: string): string {
  return slotCategory === 'weapon'
    ? (WEAPON_CAT_LABELS[def?.weapon_type ?? ''] ?? '兵刃')
    : (SLOT_CAT_LABELS[slotCategory] ?? '武学');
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
  activeEnding = null,
  noticeBanner,
  overlayFeedback,
  liveIdlePreview = null,
  onSelectOverlayTab,
  onOpenReplay,
  onOpenEnding,
  onOpenNpcSection,
  onClose,
  onDispatchCommand,
  onSetBatchGranularity,
  onRunInstantBatch,
  onStudyManualBatch,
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
  const [skillFilter, setSkillFilter] = useState<'all' | 'basic' | 'sect' | 'knowledge'>('all');
  const [mapScope, setMapScope] = useState<'region' | 'world'>('region');
  const [showResolvedRumors, setShowResolvedRumors] = useState(false);
  const [pendingXiaoyaoManual, setPendingXiaoyaoManual] = useState<ManualStudyActionVM | null>(null);
  const [pendingDropItem, setPendingDropItem] = useState<{ itemId: string; name: string } | null>(null);
  const [pendingAbandonBounty, setPendingAbandonBounty] = useState(false);
  const [pendingEndingRestart, setPendingEndingRestart] = useState(false);
  const [pendingOverwriteSlot, setPendingOverwriteSlot] = useState<SlotSummary | null>(null);
  const [exportedCode, setExportedCode] = useState<string | null>(null);
  const [showImportPanel, setShowImportPanel] = useState(false);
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

  useEffect(() => {
    setPendingXiaoyaoManual(null);
    setPendingDropItem(null);
    setPendingAbandonBounty(false);
    setPendingEndingRestart(false);
  }, [tab]);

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
    registry.balance.clock.offline_advances_age,
  );
  const liveDeltaExp = liveIdlePreview?.deltaExp ?? 0;
  const liveDeltaPot = liveIdlePreview?.deltaPot ?? 0;
  const liveDeltaGold = liveIdlePreview?.deltaGold ?? 0;
  const displayExp = charVm.exp + liveDeltaExp;
  const displayPot = charVm.potential + liveDeltaPot;
  const displayGold = charVm.gold + liveDeltaGold;
  const liveOverrides: LiveResourceOverrides | undefined =
    liveDeltaPot > 0 || liveDeltaExp > 0 || liveDeltaGold > 0
      ? { exp: displayExp, potential: displayPot, gold: displayGold }
      : undefined;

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
    setLocalNotice(null);
    onRunInstantBatch(plan);
  };
  const setPref = (patch: Partial<UiPreferences>) => onUpdatePrefs(patch, { debounceSave: true });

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

      {feedbackMessage && tab !== 'replay' && tab !== 'ending' ? (
        <div className="sub-note" data-testid="overlay-feedback-banner">
          {feedbackMessage}
        </div>
      ) : null}

      {tab === 'replay' ? (
        <div data-testid="combat-replay-body">
          {!targetReplay || targetReplay.rounds.length === 0 ? (
            <div className="dim-note" data-testid="combat-replay-empty">
              {isCombatDisplayActive
                ? '本场战斗从存档续接，未记录刷新前的旧回合（继续出招后自动记录）。'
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
            const activeRumorCount = state.rumors.filter((r) => r.status !== 'resolved').length;
            const journalMeta = jVm.activeBounty
              ? `悬赏：${jVm.activeBounty.targetName}`
              : (jVm.completedEndings?.length ?? 0) > 0
                ? `已通 ${jVm.completedEndings!.length} 结局 · 传闻 ${activeRumorCount} 条`
                : activeRumorCount > 0
                  ? `传闻 ${activeRumorCount} 条`
                  : '悬赏 · 传闻 · 战报';
            const navEntries: ReadonlyArray<readonly [OverlayTab, string, string]> = [
              ['map', '地图', `${locationText} · 已去过 ${jVm.visitedCount} 处`],
              ['journal', '悬赏与传闻', journalMeta],
              ['help', '玩法指南', '变强 · 疗伤 · 切磋与决斗'],
              ['settings', '存档', `本地 ${savedCount} 份 · 导入/导出`],
            ];
            return (
              <>
                <div className="soft-card" data-testid="more-version-card">
                  <div className="row-between">
                    <div>
                      <strong>当前版本</strong>{' '}
                      <span className="sub-note" data-testid="app-version-text">
                        v{getAppVersion()}
                      </span>
                    </div>
                    <div className="inline-row">
                      {updateState.status === 'ready' ? (
                        <button
                          type="button"
                          className="chrome-action-btn is-pill is-active"
                          data-testid="apply-update-btn"
                          onClick={onReloadApp}
                        >
                          立即切换
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="chrome-action-btn is-pill"
                        disabled={updateState.status === 'checking'}
                        data-testid="check-update-btn"
                        onClick={handleCheckUpdate}
                      >
                        {updateState.status === 'checking' ? '检查中…' : '检查更新'}
                      </button>
                    </div>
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
                      style={{ marginTop: '4px' }}
                      data-testid="update-status-text"
                    >
                      {updateState.message}
                      {updateState.status === 'ready' && (isCombatDisplayActive || state.activeCombat)
                        ? '（当前战局已实时存盘）'
                        : null}
                    </div>
                  ) : null}
                </div>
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
                <div className="section-label">常用设置</div>
                <div className="soft-card pref-seg-card">
                  <div className="pref-seg-row">
                    <span className="sub-note">配色</span>
                    <SegmentedControl
                      options={THEME_OPTIONS}
                      currentValue={prefs.theme}
                      onSelect={(theme) => setPref({ theme })}
                      groupTestId="pref-theme-group"
                      itemTestIdPrefix="pref-theme"
                      ariaLabel="配色"
                    />
                  </div>
                  <div className="pref-seg-row">
                    <span className="sub-note">字号</span>
                    <SegmentedControl
                      options={FONT_SIZE_OPTIONS}
                      currentValue={prefs.fontSizeBody}
                      onSelect={(fontSizeBody) => setPref({ fontSizeBody })}
                      groupTestId="pref-fontsize-group"
                      itemTestIdPrefix="pref-fontsize"
                      ariaLabel="字号"
                    />
                  </div>
                  <div className="pref-seg-row">
                    <span className="sub-note">战斗速度</span>
                    <SegmentedControl
                      options={MORE_SPEED_OPTIONS}
                      currentValue={prefs.combatSpeed}
                      onSelect={(combatSpeed) => setPref({ combatSpeed })}
                      groupTestId="pref-speed-group"
                      itemTestIdPrefix="pref-speed"
                      ariaLabel="战斗速度"
                    />
                  </div>
                </div>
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
              <strong>{charVm.name}</strong>
              <span className="sub-note nowrap">
                {charVm.sectName}
                {charVm.teacherName ? ` · 师从${charVm.teacherName}` : ''}
              </span>
            </div>
            <div className="sub-note" data-testid="char-age-line">
              {charVm.genderLabel} · {charVm.ageDisplayText} · {charVm.faceLabel} · {timeText}
            </div>
            <div>
              境界{' '}
              <span className={`realm-tier-${realmIndexToTierGroup(charVm.realmIndex)}`}>
                {charVm.realmName}
              </span>{' '}
              <span className="sub-note" data-testid="char-realm-next">
                {charVm.nextRealmName
                  ? charVm.realmScore !== undefined && charVm.nextRealmMinScore != null
                    ? `· 下一阶 ${charVm.nextRealmName}（修为 ${charVm.realmScore}/${charVm.nextRealmMinScore}）`
                    : `· 下一阶 ${charVm.nextRealmName}`
                  : '· 最高境界'}
              </span>
            </div>
          </div>

          <div className="section-label">状态与资源</div>
          <div className="soft-card">
            <div>
              气血 {charVm.hp} / {charVm.maxhp}
              {charVm.maxhp < charVm.fullHp ? (
                <>
                  {' '}
                  <span className="span-damage">有内伤（满血上限 {charVm.fullHp}）</span>{' '}
                  {restVm.heal.enabled ? (
                    <InlineBtn onClick={() => onDispatchCommand({ type: 'HEAL_INJURY' })}>
                      运功疗伤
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
              实战经验 {displayExp} · 潜能 {displayPot} · 银两 {displayGold} 两
            </div>
            <div className="dim-sm" data-testid="char-idle-rate-line">
              {idleRateText}
            </div>
          </div>

          <div className="section-label">角色属性</div>
          <div className="soft-card">
            <div>
              {fmtStat('臂力', charVm.derived.str, charVm.innate.str)} ·{' '}
              {fmtStat('敏捷', charVm.derived.agi, charVm.innate.agi)}
            </div>
            <div>
              {fmtStat('悟性', charVm.derived.int, charVm.innate.int)} ·{' '}
              {fmtStat('根骨', charVm.derived.bon, charVm.innate.bon)}
            </div>
            <div className="sub-note" data-testid="char-gear-bonus-line">
              装备加成：攻击 {charVm.derived.atk} · 防御 {charVm.derived.pdef}
              {(
                [
                  ['命中', charVm.derived.hit],
                  ['闪避', charVm.derived.eva],
                ] as const
              ).map(([lb, v]) => (v ? ` · ${lb} ${v > 0 ? `+${v}` : v}` : ''))}
            </div>
            <div className="sub-note" data-testid="char-morals-line">
              道德 {charVm.morals}（{charVm.moralsLabel}
              {charVm.moralsHint ? ` · ${charVm.moralsHint}` : ''}）
            </div>
            <div className="dim-sm">侠义分界：≥128正道悬赏 / &lt;128暗榜</div>
            {charVm.sectPassives && charVm.sectPassives.length > 0 ? (
              <div className="span-heal dim-sm" data-testid="char-sect-passives">
                门派被动：{charVm.sectPassives.join(' · ')}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === 'skills' ? (
        <div>
          {(() => {
            const derived = derivePlayerStats(state.player, registry);
            const allSkills = selectSkillsTextList(state, registry);
            const hasEquippable = hasAnyEquippableSpecialSkill(state, registry);
            const hasActionableSkill = allSkills.some((s) => s.canPractice || s.canStudyPot);
            const roomTeacher = selectRoomQuickSummary(state, registry).npcs.find(
              (n) => !n.killed && n.roleGroup === 'teacher',
            );
            const teacherSheet = roomTeacher
              ? selectNpcTextSheet(state, roomTeacher.npcId, registry, liveOverrides)
              : null;
            const teachList = teacherSheet?.teachableSkills ?? [];
            const learnableCount = teachList.filter((t) => t.canLearn).length;
            const openTeacherLearn = (npcId: string) => {
              if (onOpenNpcSection) onOpenNpcSection(npcId, 'learn');
              else onDispatchCommand({ type: 'INTERACT_NPC', npcId });
            };
            const teacherShortcutNode =
              roomTeacher && teachList.length > 0 ? (
                learnableCount > 0 ? (
                  <InlineBtn
                    data-testid="skills-goto-teacher-btn"
                    onClick={() => openTeacherLearn(roomTeacher.npcId)}
                  >
                    去向【{roomTeacher.name}】学武（可学 {learnableCount} 门）→
                  </InlineBtn>
                ) : (
                  <div className="dim-sm" data-testid="skills-teacher-blocked-note">
                    在场【{roomTeacher.name}】暂无可直学武功：
                    {displayPot < 1 && teachList.some((t) => t.blockedBy === 'potential')
                      ? '潜能不足'
                      : teacherSheet?.blockedByExpMinReq != null
                        ? `实战经验需 ≥ ${formatCompactNumber(teacherSheet.blockedByExpMinReq)}`
                        : teachList.every((t) => t.blockedBy === 'max_level')
                          ? '所授武功均已学满'
                          : (teachList.find((t) => t.disabledReason)?.disabledReason ?? '未达条件')}
                  </div>
                )
              ) : null;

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

            const injuryNote =
              state.player.maxhp < derived.fullHp ? (
                <div className="span-damage meta-sm">
                  当前身负内伤（血上限偏低）：吃金创药、去客栈休息，或装配内功心法后点「休整」恢复。
                </div>
              ) : null;

            if (allSkills.length === 0) {
              return (
                <div className="dim-note">
                  <div>尚未学会武功。现有潜能 {displayPot}，可去武馆找师父交谈并学武。</div>
                  {teacherShortcutNode}
                  {injuryNote}
                </div>
              );
            }

            return (
              <>
                {!hasEquippable ? (
                  <div className="soft-card sub-note" data-testid="skills-basic-only-note">
                    当前均以基本功应敌；学会门派武功或内功心法后可在此装配
                  </div>
                ) : (
                  <>
                    <div className="row-between">
                      <span className="section-label">当前装配</span>
                      <InlineBtn
                        data-testid="skills-auto-equip-btn"
                        onClick={() => onDispatchCommand({ type: 'AUTO_EQUIP_BEST' })}
                      >
                        自动配招
                      </InlineBtn>
                    </div>
                    {activeSlotRows.length > 0 ? (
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
                                    {slotInfo.degraded ? (
                                      <span className="span-damage dim-sm" title={slotInfo.mismatchWarning}>
                                        {' '}
                                        {slot === 'weapon'
                                          ? derived.hasWeapon
                                            ? '未生效：兵刃不配套'
                                            : '未生效：缺配套兵刃'
                                          : slot === 'parry'
                                            ? '未配妥：暂按基本招架'
                                            : '未生效：与槽位不配套'}
                                      </span>
                                    ) : null}
                                  </>
                                ) : (
                                  <span className="sub-note">仅用基本功</span>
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
                    ) : null}
                  </>
                )}

                <div className="row-between">
                  <span className="section-label" data-testid="skills-list-header">
                    已学武功（{allSkills.length}）· 潜能 {displayPot}
                  </span>
                  {hasActionableSkill ? (
                    <SegmentedControl
                      options={BATCH_GRANULARITY_OPTIONS}
                      currentValue={batchGranularity}
                      onSelect={onSetBatchGranularity}
                      groupTestId="skills-batch-toggle"
                      itemTestIdPrefix="skills-batch"
                      ariaLabel="练功方式"
                      compact
                    />
                  ) : null}
                </div>

                {teacherShortcutNode ??
                  (displayPot > 0 ? (
                    <div className="dim-sm" data-testid="skills-pot-hint">
                      潜能用途：找师父「学武」、在「武学」耗潜能练武，或在「行囊」研读秘籍
                    </div>
                  ) : null)}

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
                  <div className="dim-note">尚无此类武功。</div>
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
                    const catTag = getSkillCategoryTag(def, sk.slotCategory);

                    return (
                      <div key={sk.skillId} className="soft-card">
                        <div className="row-between">
                          <div>
                            <strong>{sk.name}</strong> {sk.level}级{' '}
                            <span className="dim-sm">[{catTag}]</span>
                            {isEqPrimary || isEqParry ? (
                              <span className="span-heal dim-sm"> [已装配]</span>
                            ) : null}
                          </div>
                          <span className="meta-sm nowrap">
                            进度 {sk.progress}/{sk.nextThreshold}
                          </span>
                        </div>
                        {canEquip ? (
                          <>
                            <div className="row-wrap">
                              {primarySlot ? (
                                <InlineBtn
                                  data-testid={`equip-skill-${sk.skillId}`}
                                  onClick={() => {
                                    const nextId = isEqPrimary ? null : sk.skillId;
                                    onDispatchCommand({ type: 'EQUIP_SKILL', slot: primarySlot, skillId: nextId });
                                    const activeMatch =
                                      (primarySlot === 'weapon' && derived.hasWeapon && def?.weapon_type === derived.weaponType) ||
                                      (primarySlot === 'unarmed' && !derived.hasWeapon);
                                    const curP = state.player.equippedSkills.parry;
                                    if (
                                      nextId &&
                                      activeMatch &&
                                      (!curP ||
                                        (curP !== nextId &&
                                          (registry.getSkill(curP)?.parry_requires_matching_attack ||
                                            derived.slots.parry.degraded)))
                                    ) {
                                      onDispatchCommand({ type: 'EQUIP_SKILL', slot: 'parry', skillId: nextId });
                                    }
                                  }}
                                >
                                  {isEqPrimary ? '卸下' : '装配'}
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
                                  {isEqParry ? '卸招架' : '设为招架'}
                                </InlineBtn>
                              ) : null}
                              {!sk.allowPractice ? (
                                <span className="dim-sm">需找师父学</span>
                              ) : sk.canPractice ? (
                                <InlineBtn
                                  data-testid={`practice-skill-${sk.skillId}`}
                                  onClick={() =>
                                    runBatch({ kind: 'practice', skillId: sk.skillId, maxSteps: 20000 })
                                  }
                                >
                                  免费自练
                                </InlineBtn>
                              ) : sk.canStudyPot ? (
                                <InlineBtn
                                  data-testid={`study-pot-skill-${sk.skillId}`}
                                  onClick={() =>
                                    runBatch({ kind: 'study_pot', skillId: sk.skillId, maxSteps: 20000 })
                                  }
                                >
                                  耗潜能练
                                </InlineBtn>
                              ) : (
                                <InlineBtn disabled data-testid={`practice-skill-${sk.skillId}`}>
                                  免费自练
                                </InlineBtn>
                              )}
                            </div>
                            {sk.allowPractice && !sk.canPractice && sk.practiceBlockedReason ? (
                              <div className="dim-sm" data-testid={`practice-reason-${sk.skillId}`}>
                                免费自练受阻：{sk.practiceBlockedReason}
                              </div>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    );
                  })
                )}

                {injuryNote}
              </>
            );
          })()}
        </div>
      ) : null}

      {tab === 'inventory' ? (
        <div>
          {(() => {
            const invVm = selectInventoryTextList(state, registry, liveOverrides);
            const equippedEntries = invVm.equippedEntries ?? [];
            const hasManuals = invVm.items.some((it) => (it.manualActions?.length ?? 0) > 0);
            const studyManual = (m: ManualStudyActionVM) => {
              if (onStudyManualBatch) onStudyManualBatch(m.itemId, m.skillId);
              else {
                onDispatchCommand({
                  type: 'STUDY_MANUAL',
                  itemId: m.itemId,
                  skillId: m.skillId,
                  maxSteps: 20_000,
                });
              }
            };

            return (
              <>
                {invVm.overflowStash.length > 0 ? (
                  <div className="soft-card" data-testid="inv-overflow-section">
                    <div className="row-between">
                      <strong>临时存放（{invVm.overflowStash.length}）</strong>
                      <InlineBtn onClick={() => onDispatchCommand({ type: 'CLAIM_OVERFLOW' })}>
                        全部领回
                      </InlineBtn>
                    </div>
                    <div className="sub-note">
                      {invVm.overflowStash.map((ov) => `${ov.name} ×${ov.quantity}`).join('、')}
                    </div>
                  </div>
                ) : null}

                {equippedEntries.length > 0 ? (
                  <>
                    <div className="section-label">已装备</div>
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

                <div className="row-between">
                  <span className="section-label">
                    背包物品（{invVm.usedSlots} / {invVm.capacity}）
                    {hasManuals ? (
                      <span className="dim-sm" data-testid="inventory-manual-pot-line">
                        {' '}
                        · 潜能 {displayPot}
                      </span>
                    ) : null}
                  </span>
                  {hasManuals ? (
                    <SegmentedControl
                      options={LEARN_GRANULARITY_OPTIONS}
                      currentValue={batchGranularity}
                      onSelect={onSetBatchGranularity}
                      groupTestId="inventory-manual-granularity-toggle"
                      itemTestIdPrefix="inventory-manual-granularity"
                      ariaLabel="研读方式"
                      compact
                    />
                  ) : null}
                </div>

                {invVm.items.length === 0 ? (
                  <div className="dim-note">背包里空空如也。</div>
                ) : (
                  invVm.items.map((it) => {
                    const blockedManuals =
                      it.manualActions?.filter((m) => !m.canStudy && Boolean(m.disabledReason)) ?? [];
                    const groupedManualReasons = new Map<string, string[]>();
                    for (const m of blockedManuals) {
                      const r = m.disabledReason!;
                      const arr = groupedManualReasons.get(r);
                      if (arr) arr.push(`《${m.skillName}》`);
                      else groupedManualReasons.set(r, [`《${m.skillName}》`]);
                    }
                    return (
                      <div key={it.itemId} className="soft-card">
                        <div>
                          <strong>{it.name}</strong>
                          {it.quantity > 1 ? ` ×${it.quantity}` : ''}
                          {it.equipped ? <span className="dim-sm"> 已装备</span> : null}
                        </div>
                        {it.equipDiff && it.equipDiff.length > 0 && !it.equipped ? (
                          <div className="meta-sm" data-testid={`equip-diff-${it.itemId}`}>
                            对比已装：
                            {it.equipDiff.map((t, i) => (
                              <span
                                key={i}
                                className={/-\d/.test(t) ? 'span-damage' : /\+\d/.test(t) ? 'span-heal' : undefined}
                              >
                                {i > 0 ? ' ' : ''}
                                {t}
                              </span>
                            ))}
                          </div>
                        ) : null}
                        {it.equipStatsBrief ? (
                          <div className="dim-sm" data-testid={`equip-stats-${it.itemId}`}>
                            属性：{it.equipStatsBrief}
                          </div>
                        ) : null}
                        {it.effectBrief ? (
                          <div className="dim-sm" data-testid={`item-effect-${it.itemId}`}>
                            效果：{it.effectBrief}
                          </div>
                        ) : null}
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
                          {it.manualActions && it.manualActions.length > 0
                            ? it.manualActions.map((m) => (
                                <InlineBtn
                                  key={`${it.itemId}_${m.skillId}`}
                                  disabled={!m.canStudy}
                                  data-testid={`study-manual-${it.itemId}-${m.skillId}`}
                                  onClick={() => {
                                    if (m.willJoinFreePractitioner) setPendingXiaoyaoManual(m);
                                    else studyManual(m);
                                  }}
                                >
                                  研读《{m.skillName}》{m.currentLevel}/{m.maxLevel}
                                </InlineBtn>
                              ))
                            : null}
                          {it.droppable && !it.equipped ? (
                            <InlineBtn
                              className="span-damage"
                              data-testid={`drop-item-${it.itemId}`}
                              onClick={() => setPendingDropItem({ itemId: it.itemId, name: it.name })}
                            >
                              丢弃
                            </InlineBtn>
                          ) : null}
                        </div>
                        {[...groupedManualReasons.entries()].map(([reason, names], idx) => (
                          <div key={`m_dis_${idx}`} className="dim-sm">
                            {it.manualActions && names.length === it.manualActions.length && names.length > 1
                              ? `研读受阻：${reason}`
                              : `研读${names.join('、')}：${reason}`}
                          </div>
                        ))}
                        {pendingDropItem && pendingDropItem.itemId === it.itemId ? (
                          <TwoStepConfirmPrompt
                            mode="direct"
                            testIdPrefix="drop-item-confirm"
                            confirmSpec={mkConfirm(
                              `确认丢弃【${pendingDropItem.name}】×1？丢弃无法找回（闲置可去当铺换银两）。`,
                              '保留物品',
                              '确认丢弃',
                            )}
                            onCancel={() => setPendingDropItem(null)}
                            onConfirm={() => {
                              const targetId = pendingDropItem.itemId;
                              setPendingDropItem(null);
                              onDispatchCommand({ type: 'DROP_ITEM', itemId: targetId, count: 1 });
                            }}
                          />
                        ) : null}
                        {pendingXiaoyaoManual && pendingXiaoyaoManual.itemId === it.itemId ? (
                          <TwoStepConfirmPrompt
                            mode="direct"
                            testIdPrefix="study-manual-xiaoyao"
                            confirmSpec={mkConfirm(
                              `尚未拜师即研读《${pendingXiaoyaoManual.skillName}》，将自立为「逍遥散人」（此后无法再拜入六大门派；若想拜六派请先拜师再读），确认研读？`,
                              '暂不研读',
                              '确认研读',
                            )}
                            onCancel={() => setPendingXiaoyaoManual(null)}
                            onConfirm={() => {
                              const target = pendingXiaoyaoManual;
                              setPendingXiaoyaoManual(null);
                              studyManual(target);
                            }}
                          />
                        ) : null}
                      </div>
                    );
                  })
                )}

                {invVm.keyCollectibles.length > 0 ? (
                  <div data-testid="inv-keys-section">
                    <div className="section-label">重要信物（不占背包）</div>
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
                ['region', '当前区域'],
                ['world', '江湖总览'],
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
            const quickRoom = selectRoomQuickSummary(state, registry);
            const anchors = selectFlyAnchorsTextList(state, registry);
            const currentRegion = registry.getRegionForNode(state.currentNodeId);
            const visitedSet = new Set(state.visitedNodeIds);
            return (
              <>
                {mapScope === 'region' ? (
                  (() => {
                    const mapBlock = selectAsciiMap(state, registry, 'region');
                    return (
                      <>
                        <AsciiGridBox
                          {...(mapBlock.asciiHeader ? { header: stripOuterBrackets(mapBlock.asciiHeader) } : {})}
                          gridRows={mapBlock.gridRows ?? []}
                          legend="【当前】 ［已去过］"
                          testId="overlay-ascii-grid-box"
                        />
                        <div className="section-label">相邻地点（{quickRoom.nodeName}）</div>
                        <div className="row-wrap">
                          {quickRoom.exits.map((ex, idx) => (
                            <button
                              key={`${ex.dir}_${ex.targetNodeId}_${idx}`}
                              type="button"
                              disabled={!ex.enabled}
                              className="chrome-action-btn compass-btn"
                              data-testid={`map-exit-${ex.targetNodeId}`}
                              onClick={() =>
                                onDispatchCommand({ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir })
                              }
                            >
                              <span className="compass-dir-tag">{COMPASS_DIR_LABELS[ex.dir] ?? ex.dir}·</span>
                              {ex.label}
                            </button>
                          ))}
                        </div>
                      </>
                    );
                  })()
                ) : (
                  <div data-testid="world-region-list">
                    <div className="section-label">江湖区域</div>
                    {registry.regions.map((region) => {
                      const visitedInRegion = region.nodes.filter((n) => visitedSet.has(n.id)).length;
                      const isHere = currentRegion?.region_id === region.region_id;
                      const regionSectIds = new Set<string>();
                      for (const node of region.nodes) {
                        for (const npcId of node.npcs) {
                          const sid = registry.getNpc(npcId)?.sect_id;
                          if (sid && sid !== registry.naming.unaffiliated_sect_id) regionSectIds.add(sid);
                        }
                      }
                      const regionSectNames = registry.sectsMeta
                        .filter((s) => regionSectIds.has(s.id))
                        .map((s) => s.name);
                      return (
                        <div
                          key={region.region_id}
                          className="fly-anchor-row"
                          data-testid={`world-region-${region.region_id}`}
                        >
                          <div>
                            <div>
                              <strong>{region.region_name}</strong>
                              {isHere ? <span className="span-accent dim-sm"> · 当前在此</span> : null}
                            </div>
                            {regionSectNames.length > 0 ? (
                              <div className="dim-sm">门派：{regionSectNames.join('、')}</div>
                            ) : null}
                          </div>
                          <span className="meta-sm nowrap">
                            已去过 {visitedInRegion}/{region.nodes.length} 处
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {anchors.length > 0 ? (
                  <div data-testid="fly-anchor-list">
                    <div className="section-label">轻功速行（已去过 {anchors.length} 处）</div>
                    {anchors.map((a) => {
                      const reqNote = `需轻功 ${a.minDodgeEffLv} 级 · 耗 ${a.fpCost} 内力`;
                      return (
                        <div key={a.anchorId} className="fly-anchor-row">
                          <div className="shop-item-info">
                            <div>
                              <strong>{a.label}</strong>
                              {a.regionName ? <span className="dim-sm"> · {a.regionName}</span> : null}
                            </div>
                            <div className="dim-sm">
                              {a.isCurrent ? '当前所在地点' : a.enabled ? reqNote : (a.disabledReason ?? reqNote)}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="chrome-action-btn is-pill"
                            disabled={!a.enabled}
                            data-testid={`fly-anchor-${a.anchorId}`}
                            onClick={() => onDispatchCommand({ type: 'FLY_TO_ANCHOR', anchorId: a.anchorId })}
                          >
                            {a.isCurrent ? '当前所在' : '前往'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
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
            const activeRumors = state.rumors.filter((r) => r.status !== 'resolved');
            const resolvedRumors = state.rumors.filter((r) => r.status === 'resolved');
            const steleCount = state.keyCollectibles.filter((id) => id.includes('stele')).length;
            const knowsSixSteles =
              steleCount > 0 || state.rumors.some((r) => r.text.includes('玄岳古碑'));
            const bounty = jVm.activeBounty ?? null;
            const bountyIssuerName = bounty
              ? (registry.getNpc(bounty.issuerNpcId)?.name ?? bounty.issuerNpcId)
              : '';
            const bountyTargetRegion = bounty
              ? registry.getRegionForNode(bounty.targetNodeId)?.region_name
              : undefined;
            const completedEndings = jVm.completedEndings ?? [];

            return (
              <>
                <div className="row-between">
                  <span className="sub-note">已探索 {jVm.visitedCount} 个地点</span>
                  {knowsSixSteles ? (
                    <span className="meta-sm span-emphasis" data-testid="journal-steles-progress">
                      玄岳古碑 {steleCount} / 6
                    </span>
                  ) : null}
                </div>

                {bounty ? (
                  <div className="soft-card" style={{ marginTop: '8px' }} data-testid="journal-active-bounty-card">
                    <div className="row-between">
                      <strong>
                        {bounty.track === 'righteous' ? '官府通缉' : '暗榜悬赏'} · {bounty.targetTitle} {bounty.targetName}
                      </strong>
                      <InlineBtn
                        className="span-damage meta-sm"
                        data-testid="journal-abandon-bounty-btn"
                        onClick={() => setPendingAbandonBounty(true)}
                      >
                        放弃悬赏
                      </InlineBtn>
                    </div>
                    <div className="sub-note">
                      出没地点：{bountyTargetRegion ? `${bountyTargetRegion}·` : ''}
                      {bounty.targetNodeName} ·{' '}
                      {bounty.status === 'completed'
                        ? `已击败，速回【${bountyIssuerName}】处领赏`
                        : '追缉进行中'}
                    </div>
                    <div className="dim-sm">
                      奖励：银两 {bounty.rewardGold} 两 · 实战经验 {bounty.rewardExp} · 潜能 {bounty.rewardPot}
                    </div>
                    {pendingAbandonBounty ? (
                      <TwoStepConfirmPrompt
                        mode="direct"
                        testIdPrefix="abandon-bounty"
                        confirmSpec={mkConfirm(
                          `确认放弃对【${bounty.targetName}】的悬赏？（${bounty.status === 'completed' ? '已击败待领赏，放弃将失去本次奖励！' : '无惩罚，可随时重新接榜'}）`,
                          '继续追缉',
                          '确认放弃',
                        )}
                        onCancel={() => setPendingAbandonBounty(false)}
                        onConfirm={() => {
                          setPendingAbandonBounty(false);
                          onDispatchCommand({ type: 'ABANDON_BOUNTY' });
                        }}
                      />
                    ) : null}
                  </div>
                ) : null}

                {completedEndings.length > 0 ? (
                  <div data-testid="journal-endings-section">
                    <div className="section-label">已达成终局</div>
                    <div className="row-wrap">
                      {completedEndings.map((eid) => {
                        const preview = selectEndingSummary(state, eid, registry);
                        return (
                          <button
                            key={eid}
                            type="button"
                            className="chrome-action-btn is-pill"
                            data-testid={`journal-ending-${eid}`}
                            onClick={() => onOpenEnding?.(eid)}
                          >
                            重温 · {preview.title}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <div className="section-label">江湖传闻</div>
                {state.rumors.length === 0 ? (
                  <div className="dim-note">尚未听闻传闻。不妨查看镇上告示景物或与镇民交谈。</div>
                ) : (
                  <>
                    {activeRumors.length > 0 ? (
                      <div className="soft-card" data-testid="journal-active-rumors">
                        {activeRumors.map((r) => (
                          <div key={r.id}>{r.text}</div>
                        ))}
                      </div>
                    ) : (
                      <div className="dim-note">当前无进行中的江湖传闻。</div>
                    )}
                    {resolvedRumors.length > 0 ? (
                      <div style={{ marginTop: '6px' }}>
                        <InlineBtn
                          className="dim-sm"
                          data-testid="journal-toggle-resolved-rumors"
                          onClick={() => setShowResolvedRumors((v) => !v)}
                        >
                          {showResolvedRumors
                            ? `收起已完成传闻（${resolvedRumors.length}）`
                            : `展开已完成传闻（${resolvedRumors.length}）`}
                        </InlineBtn>
                        {showResolvedRumors ? (
                          <div className="soft-card" data-testid="journal-resolved-rumors">
                            {resolvedRumors.map((r) => (
                              <div key={r.id} className="dim-sm">
                                {r.text}（已完成）
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                )}

                {replays.length > 0 ? (
                  <div data-testid="journal-replays-section">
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
                  </div>
                ) : null}
              </>
            );
          })()}
        </div>
      ) : null}

      {tab === 'ending' ? (
        <div data-testid="ending-scroll-body">
          {(() => {
            const fallbackId = state.completedEndings?.[state.completedEndings.length - 1];
            const endingVm =
              activeEnding ??
              (fallbackId ? selectEndingSummary(state, fallbackId, registry) : null);
            if (!endingVm) {
              return <div className="dim-note">尚未触发终局卷轴。</div>;
            }
            return (
              <>
                <div className="ending-scroll-banner">
                  <div className="ending-scroll-title" data-testid="ending-title">
                    {endingVm.title}
                  </div>
                  <div className="sub-note" data-testid="ending-summary">
                    {endingVm.summary}
                  </div>
                </div>

                <div className="ending-epitaph-card">
                  <div className="dim-sm">江湖评语</div>
                  <div className="ending-epitaph-title" data-testid="ending-epitaph-title">
                    【{endingVm.epitaphTitle}】
                  </div>
                  <div className="sub-note" data-testid="ending-epitaph-desc">
                    {endingVm.epitaphDesc}
                  </div>
                </div>

                <div className="section-label">一生履历</div>
                <div className="soft-card">
                  <div>
                    <strong>{charVm.name}</strong> · {endingVm.ageDisplayText}
                  </div>
                  <div className="sub-note">
                    武学境界：{endingVm.realmName} · 门派：{endingVm.sectName}
                    {endingVm.teacherName ? `（师从${endingVm.teacherName}）` : ''}
                  </div>
                  <div className="sub-note">
                    道德：{endingVm.morals}（{endingVm.moralsLabel}） · 实战经验：{charVm.exp}
                  </div>
                  {endingVm.customWeaponName ? (
                    <div className="sub-note">本命神兵：{endingVm.customWeaponName}</div>
                  ) : null}
                  <div className="dim-sm">
                    足迹：{endingVm.visitedCount} 处地点 · 完成悬赏：{endingVm.bountiesCompleted} 次
                  </div>
                </div>

                <div className="ending-actions-row">
                  <button
                    type="button"
                    className="primary-ink-btn"
                    data-testid="ending-continue-btn"
                    onClick={onClose}
                  >
                    继续游历江湖
                  </button>
                  <button
                    type="button"
                    className="chrome-action-btn is-pill"
                    data-testid="ending-restart-btn"
                    onClick={() => setPendingEndingRestart(true)}
                  >
                    再开一局
                  </button>
                </div>

                {pendingEndingRestart ? (
                  <TwoStepConfirmPrompt
                    mode="direct"
                    testIdPrefix="ending-restart-confirm"
                    confirmSpec={mkConfirm(
                      '将返回创角界面开启新局（当前通关进度已自动保存，随时可读档续游），确认返回？',
                      '留在此局',
                      '确认重开',
                    )}
                    onCancel={() => setPendingEndingRestart(false)}
                    onConfirm={() => {
                      setPendingEndingRestart(false);
                      onReturnToCreate();
                    }}
                  />
                ) : null}
              </>
            );
          })()}
        </div>
      ) : null}

      {tab === 'settings' ? (
        <div>
          <div className="section-label">本地存档</div>
          {slotSummaries.map((slot) => {
            const isAuto = slot.slotId === 'auto';
            return (
              <div key={slot.slotId} className="soft-card row-between">
                <div>
                  <strong>{slot.slotLabel}</strong>
                  <div className="sub-note">
                    {slot.status === 'empty' ? (
                      <span className="dim-note">空</span>
                    ) : slot.status === 'ok' ? (
                      <span>
                        {slot.playerName} · {slot.locationName} · {slot.realmName}
                        {slot.recoveredFromBackup ? ' · 已自动修复' : ''}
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
                      读取
                    </InlineBtn>
                  ) : null}
                  {!isAuto && slot.status === 'empty' ? (
                    <InlineBtn
                      data-testid={`save-slot-${slot.slotId}`}
                      onClick={() => noticeOf(onSaveManualSlot(slot.slotId))}
                    >
                      保存
                    </InlineBtn>
                  ) : null}
                  {!isAuto && slot.status !== 'empty' ? (
                    <InlineBtn
                      disabled={slot.status === 'future_locked'}
                      className="span-damage"
                      data-testid={`overwrite-slot-${slot.slotId}`}
                      onClick={() => setPendingOverwriteSlot(slot)}
                    >
                      {slot.status === 'future_locked' ? '需更新后读取' : '覆盖'}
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
              confirmSpec={mkConfirm(
                `原${pendingOverwriteSlot.slotLabel}进度将被永久覆盖，请核对新旧记录：`,
                '保留原存档',
                '确认覆盖',
              )}
              detailLines={[
                `原存档：${pendingOverwriteSlot.playerName ?? '未知'} · ${pendingOverwriteSlot.realmName ?? ''}`,
                `新存档：${charVm.name} · ${charVm.realmName}`,
              ]}
              onCancel={() => setPendingOverwriteSlot(null)}
              onConfirm={() => {
                const targetId = pendingOverwriteSlot.slotId;
                setPendingOverwriteSlot(null);
                noticeOf(onSaveManualSlot(targetId));
              }}
            />
          ) : null}

          <div className="section-label">跨设备备份</div>
          <div className="row-wrap">
            <InlineBtn
              data-testid="export-wxm1-btn"
              onClick={async () => {
                const code = onExportWxm1();
                if (!code) return;
                setExportedCode(code);
                let copied = false;
                try {
                  await navigator.clipboard?.writeText(code);
                  copied = Boolean(navigator.clipboard?.writeText);
                } catch {
                  // Fallback to textarea
                }
                setLocalNotice(
                  copied
                    ? `已复制存档码（${code.length} 字）。`
                    : `已生成存档码（${code.length} 字），请长按全选复制。`,
                );
              }}
            >
              复制存档码
            </InlineBtn>
            <InlineBtn
              data-testid="export-json-btn"
              onClick={() => {
                const json = onExportJson('manual_export');
                if (json) {
                  triggerJsonDownload(`wuxia-${charVm.name}.json`, json);
                  setLocalNotice('已保存存档文件。');
                }
              }}
            >
              导出存档文件
            </InlineBtn>
            <InlineBtn
              data-testid="toggle-import-panel-btn"
              onClick={() => setShowImportPanel((v) => !v)}
            >
              {showImportPanel ? '收起导入' : '导入存档'}
            </InlineBtn>
          </div>

          {exportedCode ? (
            <textarea
              readOnly
              rows={3}
              className="code-textarea"
              value={exportedCode}
              aria-label="已生成存档码"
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
                placeholder="粘贴之前复制的存档码"
                aria-label="粘贴存档码恢复"
                data-testid="wxm1-import-input"
              />
              <div className="row-between">
                <label className="overlay-inline-btn">
                  从文件导入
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
                  读取存档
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
              返回首页（可开新档）
            </InlineBtn>
          </div>
        </div>
      ) : null}
    </section>
  );
}
