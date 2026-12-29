import type { ContentRegistry } from '@wuxia/content-schema';
import {
  derivePlayerStats,
  formatShichen,
  hasAnyEquippableSpecialSkill,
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
  type IdlePotDeltaFlash,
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
  lastIdlePotDelta?: IdlePotDeltaFlash | null;
  getPendingIdlePot?: () => number;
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
  map: '地图',
  journal: '江湖录',
  help: '新手帮助',
  settings: '存档与设置',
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
    '一 · 怎么玩（极简上手）',
    '点正文里带下划线的景物可查看或触发奇遇；点下方「人物」交谈、学武或买卖；点「去向」在安平古镇 12 处街巷走动；探索栏顶部会随当前进度给出 1 行简明提示。',
  ],
  [
    '二 · 血、内、潜能、经验与银两',
    '气血分外伤（吸气/吃肉包恢复）与内伤（血上限降低，吃金创药、客栈休息或运功疗伤恢复）；内力放绝招、加力并抬高血上限；潜能用来找师父学武；经验决定武功等级上限与境界；银两在商铺买卖，闲置物品可去当铺按 7 折换银。',
  ],
  [
    '三 · 打坐修内、免费自练与自动配招',
    '点「休整 → 打坐修内」在安全无伤时免费拉满内力与血上限；门派招式条件齐备可「免费自练」，缺条件时可「潜能速练」直通；在「武学」页点「自动配招」可一键配齐当前最优武功。',
  ],
  [
    '四 · 切磋、决斗、自动战斗与境界迷雾',
    '「切磋（不掉血）」点到为止、战后满复且随时必成收手；「决斗」分生死，遇实力远高于己的对手会显示「看不透深浅 / 不可估量」并弹出警示；战中点「自动」可智能托管，危血或胜负抉择必自动暂停交还手操。',
  ],
  [
    '五 · 挂机收益、真实年龄驻颜与存档',
    '离线与日常操作均持续按时累积潜能、经验与银两，不限时长；真实时间约 1 周推进 100 岁，武功越高衰老越慢，修至「超凡入圣」后驻颜不老；进度自动实时存档，可在「存档与设置」备份存档码或点「检查更新」升级。',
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
  lastIdlePotDelta = null,
  getPendingIdlePot,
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
  const [livePendingPot, setLivePendingPot] = useState(0);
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

  // #399 Redline 1: Read-only 1s memory preview on skills/character sheets (0 step / 0 IDB write)
  const shouldPollPot =
    !isCombatDisplayActive &&
    state.activeCombat === null &&
    state.activeDialogue === null &&
    (tab === 'skills' || tab === 'character') &&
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
  const displayPot = state.player.potential + livePendingPot;
  const potDeltaBadge = livePendingPot > 0 ? livePendingPot : (lastIdlePotDelta?.amount ?? 0);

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
    ['主题', opts([['宣纸', 'paper'], ['夜墨', 'night'], ['古屏', 'terminal']]), prefs.theme, (theme: ThemeId) => setPref({ theme }), 'pref-theme-cycle'],
    ['字号', opts([['标准17', 17], ['舒朗19', 19], ['特大21', 21], ['紧凑15', 15]]), prefs.fontSizeBody, (fontSizeBody: BodyFontSizePx) => setPref({ fontSizeBody }), 'pref-fontsize-cycle'],
    ['速度', COMBAT_SPEED_OPTIONS, prefs.combatSpeed, (combatSpeed: CombatPlaybackSpeed) => setPref({ combatSpeed }), 'pref-speed-cycle'],
  ];

  const advPrefRows: ReadonlyArray<PrefRow> = [
    ['移动简述', opts([['熟路简景', 'first_full_revisit_brief'], ['每次详述', 'always_full']]), state.config.briefMode, (briefMode: BriefMode) => setCfg({ briefMode })],
    ['交手入口', opts([['切磋+决斗', 'dual'], ['仅决斗', 'single']]), state.config.npcCombatEntryMode, (npcCombatEntryMode: NpcCombatEntryMode) => setCfg({ npcCombatEntryMode })],
    ['战中规则', opts([['均衡', 'balanced'], ['经典', 'classic_free']]), state.config.combatFreeActionMode, (combatFreeActionMode: CombatFreeActionMode) => setCfg({ combatFreeActionMode })],
    ['节奏', opts([['流畅', 'fast'], ['原速', 'classic']]), state.config.paceMode, (paceMode: PaceMode) => setCfg({ paceMode })],
    ['文字淡入', opts([['开启', true], ['关闭', false]]), prefs.textFade, (textFade: boolean) => setPref({ textFade })],
    ['单手位置', opts([['右手', 'right'], ['左手', 'left']]), prefs.handMode, (handMode: HandDockMode) => setPref({ handMode })],
    ['命令输入框', opts([['隐藏', false], ['开启', true]]), prefs.showCmdInput, (showCmdInput: boolean) => setPref({ showCmdInput })],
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
                ? '本场战斗从存档续接，刷新前的回合记录未载入内存（继续出招后自动记录）。'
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
              ['character', '人物', `${charVm.name} · ${charVm.realmName} · ${charVm.age}岁`],
              ['map', '地图', `${locationText} · 已探索 ${jVm.visitedCount} 处`],
              ['journal', '江湖录', jVm.rumors.length > 0 ? `传闻 ${jVm.rumors.length} 条` : '日志与战报回放'],
              ['help', '新手帮助', '上手 · 练功 · 战斗 · 挂机驻颜'],
              ['settings', '存档与设置', `本地 ${savedCount} 份 · v${getAppVersion()}`],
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
                <div className="section-label">阅读设置</div>
                {renderPrefRows(basicPrefRows)}
                <InlineBtn
                  className="sub-note"
                  data-testid="toggle-advanced-prefs-btn"
                  onClick={() => setShowAdvancedPrefs((v) => !v)}
                >
                  {showAdvancedPrefs ? '收起进阶选项' : '进阶规则与操作选项'}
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
                <span className="sub-note" data-testid="char-age-line">
                  {charVm.genderLabel} · {charVm.ageDisplayText} · {charVm.sectName}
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
                  {charVm.nextRealmName ? `· 下一阶 ${charVm.nextRealmName}` : '· 最高境界'}
                </span>
              </div>
              <InlineBtn
                className="meta-sm"
                style={{ paddingRight: 0 }}
                onClick={() => setShowAllRealms((v) => !v)}
              >
                {showAllRealms ? '收起境界' : '境界一览'}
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

          <div className="section-label">状态与资源</div>
          <div className="soft-card">
            <div>
              气血 {charVm.hp} / {charVm.maxhp}
              {charVm.maxhp < charVm.fullHp ? (
                <>
                  {' '}
                  <span className="span-damage">有内伤（正常血上限 {charVm.fullHp}）</span>{' '}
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
              经验 {charVm.exp} · 潜能 {displayPot}
              {potDeltaBadge > 0 ? <span className="span-heal"> (+{potDeltaBadge})</span> : null} · 银两{' '}
              {charVm.gold} 两
            </div>
            <div className="dim-sm" data-testid="char-idle-rate-line">
              {idleRateText}
            </div>
          </div>

          <div className="section-label">角色属性</div>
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
              攻击 {charVm.derived.atk} · 防御 {charVm.derived.pdef} · 力道{charVm.hitWeightLabel}
            </div>
            <div className="sub-note">
              道德 {charVm.morals}（{charVm.moralsLabel}） · 容貌{charVm.faceLabel}
            </div>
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
                  <div>尚未学会武功。现有潜能 {displayPot}，可去武馆找师父交谈并学武。</div>
                  {roomTeacher ? (
                    <InlineBtn
                      data-testid="skills-goto-teacher-btn"
                      onClick={() => onDispatchCommand({ type: 'INTERACT_NPC', npcId: roomTeacher.npcId })}
                    >
                      去向【{roomTeacher.name}】学武（消耗潜能）→
                    </InlineBtn>
                  ) : null}
                  {isInjured ? (
                    <div className="span-damage meta-sm">
                      当前身负内伤（血上限偏低）：吃金创药、去客栈休息，或装配门派内功后点「休整」恢复。
                    </div>
                  ) : null}
                </div>
              );
            }

            return (
              <>
                {activeSlotRows.length > 0 || hasEquippable ? (
                  <>
                    <div className="row-between">
                      <span className="section-label">当前装配</span>
                      {hasEquippable ? (
                        <InlineBtn
                          data-testid="skills-auto-equip-btn"
                          onClick={() => onDispatchCommand({ type: 'AUTO_EQUIP_BEST' })}
                        >
                          自动配招
                        </InlineBtn>
                      ) : null}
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
                                    <span className="sub-note">（有效 {slotInfo.effectiveLevel}）</span>
                                    {slotInfo.mismatchWarning ? (
                                      <span className="span-damage"> {slotInfo.mismatchWarning}</span>
                                    ) : null}
                                  </>
                                ) : (
                                  <span className="sub-note">仅用基本功（有效 {slotInfo.effectiveLevel}）</span>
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
                ) : null}

                <div className="row-between">
                  <span className="section-label" data-testid="skills-list-header">
                    已学武功（{allSkills.length}）· 潜能 {displayPot}
                    {potDeltaBadge > 0 ? <span className="span-heal"> (+{potDeltaBadge})</span> : null}
                  </span>
                  {hasActionableSkill ? (
                    <CyclingTextControl
                      prefixLabel="单次"
                      className="chrome-action-btn meta-sm"
                      options={BATCH_GRANULARITY_OPTIONS}
                      currentValue={batchGranularity}
                      testId="skills-batch-cycle"
                      onSelectImmediate={onSetBatchGranularity}
                    />
                  ) : null}
                </div>

                {roomTeacher ? (
                  <div style={{ marginBottom: '6px' }}>
                    <InlineBtn
                      data-testid="skills-goto-teacher-btn"
                      onClick={() => onDispatchCommand({ type: 'INTERACT_NPC', npcId: roomTeacher.npcId })}
                    >
                      去向【{roomTeacher.name}】学武（消耗潜能）→
                    </InlineBtn>
                  </div>
                ) : displayPot > 0 ? (
                  <div className="dim-sm" style={{ marginBottom: '8px' }} data-testid="skills-pot-hint">
                    潜能用途：去武馆/门派找师父「学武」，或在「休整」用潜能提内力上限
                  </div>
                ) : null}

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
                              <span className="dim-sm" style={{ alignSelf: 'center' }}>
                                需找师父学
                              </span>
                            ) : sk.canPractice ? (
                              <InlineBtn
                                title="条件齐备 · 不花潜能自练"
                                data-testid={`practice-skill-${sk.skillId}`}
                                onClick={() =>
                                  runBatch({ kind: 'practice', skillId: sk.skillId, maxSteps: 20000 })
                                }
                              >
                                免费自练
                              </InlineBtn>
                            ) : sk.canStudyPot ? (
                              <InlineBtn
                                title={
                                  sk.practiceBlockedReason
                                    ? `${sk.practiceBlockedReason} · 可花潜能直接练`
                                    : '花潜能直接升级'
                                }
                                data-testid={`study-pot-skill-${sk.skillId}`}
                                onClick={() =>
                                  runBatch({ kind: 'study_pot', skillId: sk.skillId, maxSteps: 20000 })
                                }
                              >
                                潜能速练
                              </InlineBtn>
                            ) : (
                              <>
                                <InlineBtn
                                  disabled
                                  title={sk.practiceBlockedReason ?? sk.studyPotBlockedReason}
                                  data-testid={`practice-skill-${sk.skillId}`}
                                >
                                  免费自练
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
                    当前身负内伤（血上限偏低）：吃金创药、去客栈休息，或装配门派内功后点「休整」恢复。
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

                <div className="section-label">
                  背包物品（{invVm.usedSlots} / {invVm.capacity}）
                </div>

                {invVm.items.length === 0 ? (
                  <div className="dim-note">背包里空空如也。</div>
                ) : (
                  invVm.items.map((it) => (
                    <div key={it.itemId} className="soft-card">
                      <div className="row-between">
                        <div>
                          <strong>{it.name}</strong>
                          {it.quantity > 1 ? ` ×${it.quantity}` : ''}
                          {it.equipped ? <span className="dim-sm"> 已装备</span> : null}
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
                            丢弃
                          </InlineBtn>
                        ) : null}
                      </div>
                    </div>
                  ))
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
                ['region', '本镇地图'],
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
                <div className="section-label">相邻地点（{quickRoom.nodeName}）</div>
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
                    <div className="section-label">轻功传送点</div>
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
                <div className="sub-note">已探索 {jVm.visitedCount} 个地点</div>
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
                {state.rumors.length === 0 ? (
                  <div className="dim-note">尚未听闻传闻。不妨查看镇上告示景物或与镇民交谈。</div>
                ) : (
                  <div className="soft-card">
                    {state.rumors.map((r) => (
                      <div key={r.id} className={r.status === 'resolved' ? 'dim-sm' : undefined}>
                        {r.text}
                        {r.status === 'resolved' ? '（已了结）' : ''}
                      </div>
                    ))}
                  </div>
                )}
                {jVm.recentLogs.length > 0 ? (
                  <>
                    <div className="section-label">近期日志</div>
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
          <div className="section-label">本地存档</div>
          {slotSummaries.map((slot) => {
            const isAuto = slot.slotId === 'auto';
            return (
              <div key={slot.slotId} className="soft-card row-between">
                <div>
                  <strong>{slot.slotLabel}</strong>{' '}
                  <span className="dim-sm">{isAuto ? '（实时）' : '（手动）'}</span>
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
                      {slot.status === 'future_locked' ? '高版本受保护' : '覆盖'}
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
                warningText: `原${pendingOverwriteSlot.slotLabel}进度将被永久覆盖，请核对新旧记录：`,
                cancelLabel: '保留原存档',
                confirmLabel: '确认覆盖',
                cooldownMs: 400,
              }}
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
                if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                  try {
                    await navigator.clipboard.writeText(code);
                    setLocalNotice(`已复制存档码（${code.length} 字）。`);
                    return;
                  } catch {
                    // Fallback to textarea
                  }
                }
                setLocalNotice(`已生成存档码（${code.length} 字），请长按全选复制。`);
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
                  setLocalNotice('已导出 .json 存档文件。');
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
                placeholder="粘贴 WXM1.<载荷>.<校验> 存档码恢复"
                aria-label="粘贴存档码恢复"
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
              返回开始界面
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
