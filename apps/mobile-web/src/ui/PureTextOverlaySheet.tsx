import type { ContentRegistry } from '@wuxia/content-schema';
import {
  derivePlayerStats,
  selectAsciiMap,
  selectCharacterTextSheet,
  selectFlyAnchorsTextList,
  selectInventoryTextList,
  selectJournalTextList,
  selectRoomQuickSummary,
  selectSkillsTextList,
  selectStatusHeader,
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
import React, { useState } from 'react';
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
import type { OverlayTab } from '../store/gameStore.js';
import { AsciiGridBox } from './AsciiGridBox.js';
import { CyclingTextControl } from './CyclingTextControl.js';
import { buildTenCellHpGauge } from './PureTextStatusHeader.js';
import { realmIndexToTierGroup } from './TextSpanButton.js';
import { stripOuterBrackets, TwoStepConfirmPrompt } from './TwoStepConfirmPrompt.js';

export interface PureTextOverlaySheetProps {
  tab: OverlayTab;
  state: GameState;
  registry: ContentRegistry;
  prefs: UiPreferences;
  slotSummaries: readonly SlotSummary[];
  batchGranularity: BatchGranularity;
  noticeBanner: string | null;
  overlayFeedback: string | null;
  onSelectOverlayTab: (tab: OverlayTab) => void;
  onClose: () => void;
  onDispatchCommand: (command: GameCommand, options?: { debounceSave?: boolean }) => void;
  onSetBatchGranularity: (g: BatchGranularity) => void;
  onStartLiveBatch: (plan: Omit<BatchPlan, 'granularity'>, label: string) => void;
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
};

const SKILL_SLOT_LABELS: ReadonlyArray<{ slot: SkillSlotKey; label: string }> = [
  { slot: 'unarmed', label: '拳脚' },
  { slot: 'weapon', label: '兵刃' },
  { slot: 'dodge', label: '轻功' },
  { slot: 'force', label: '内功' },
  { slot: 'parry', label: '招架' },
  { slot: 'magic', label: '法术' },
];

const GEAR_SLOT_LABELS: ReadonlyArray<{ slot: GearSlotKey; label: string }> = [
  { slot: 'weapon', label: '兵刃' },
  { slot: 'clothes', label: '衣衫' },
  { slot: 'vest', label: '内甲' },
  { slot: 'accessory', label: '佩饰' },
  { slot: 'shoes', label: '鞋履' },
  { slot: 'belt', label: '束带' },
  { slot: 'cloak', label: '披风' },
  { slot: 'rod', label: '渔具' },
];

const SUB_TABS_UNDER_MORE = new Set<OverlayTab>(['character', 'map', 'journal', 'settings']);

function formatDerivedStat(label: string, derivedVal: number, innateVal: number): string {
  return derivedVal === innateVal
    ? `${label} ${derivedVal}`
    : `${label} ${derivedVal}（先天${innateVal}）`;
}

export function PureTextOverlaySheet({
  tab,
  state,
  registry,
  prefs,
  slotSummaries,
  batchGranularity,
  noticeBanner,
  overlayFeedback,
  onSelectOverlayTab,
  onClose,
  onDispatchCommand,
  onSetBatchGranularity,
  onStartLiveBatch,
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
  const headerVm = selectStatusHeader(state, registry);
  const feedbackMessage = localNotice ?? overlayFeedback ?? noticeBanner;
  const setPref = (patch: Partial<UiPreferences>) =>
    onUpdatePrefs(patch, { debounceSave: true });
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
      options: [
        { label: '逐句', value: 'beat' },
        { label: '疾速', value: 'fast' },
        { label: '瞬出', value: 'instant' },
      ],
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
      label: '刻度',
      options: [
        { label: '隐藏', value: false },
        { label: '显示', value: true },
      ],
      cur: prefs.showCharGauge,
      onPick: (showCharGauge: boolean) => setPref({ showCharGauge }),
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
      aria-label={TAB_TITLES[tab]}
      data-testid={`overlay-sheet-${tab}`}
    >
      <div className="sheet-header">
        <div className="inline-row">
          {SUB_TABS_UNDER_MORE.has(tab) ? (
            <button
              type="button"
              className="chrome-action-btn"
              data-testid="back-to-more-btn"
              onClick={() => onSelectOverlayTab('more')}
            >
              ← 更多
            </button>
          ) : null}
          <span className="sheet-title">{TAB_TITLES[tab]}</span>
        </div>
        <button
          type="button"
          className="chrome-action-btn"
          data-testid="close-overlay-btn"
          onClick={onClose}
        >
          返回
        </button>
      </div>

      {feedbackMessage ? (
        <div className="sub-note" data-testid="overlay-feedback-banner">
          {feedbackMessage}
        </div>
      ) : null}

      {tab === 'more' ? (
        <div>
          {(() => {
            const jVm = selectJournalTextList(state);
            const savedCount = slotSummaries.filter((s) => s.status === 'ok').length;
            const navEntries: ReadonlyArray<{ to: OverlayTab; title: string; meta: string }> = [
              {
                to: 'character',
                title: '人物',
                meta: `${charVm.name} · ${charVm.realmName} · ${headerVm.timeText}`,
              },
              {
                to: 'map',
                title: '舆图',
                meta: `${headerVm.locationText} · 已探 ${jVm.visitedCount} 处`,
              },
              {
                to: 'journal',
                title: '江湖录',
                meta: jVm.rumors.length > 0 ? `传闻 ${jVm.rumors.length} 则` : '行迹与见闻',
              },
              {
                to: 'settings',
                title: '卷宗存档',
                meta: `本地 ${savedCount} 卷 · 密令备份`,
              },
            ];
            return (
              <>
                {navEntries.map((entry) => (
                  <button
                    key={entry.to}
                    type="button"
                    className="more-nav-item"
                    data-testid={`more-open-${entry.to}`}
                    onClick={() => onSelectOverlayTab(entry.to)}
                  >
                    <span className="more-nav-title">{entry.title}</span>
                    <span className="more-nav-meta">{entry.meta}</span>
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
              <span className="meta-sm">{headerVm.timeText}</span>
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
                  <button
                    type="button"
                    className="overlay-inline-btn"
                    onClick={() => onDispatchCommand({ type: 'HEAL_INJURY' })}
                  >
                    运功疗伤
                  </button>
                </>
              ) : null}
            </div>

            {prefs.showCharGauge ? (
              <div className="meta-sm">
                {buildTenCellHpGauge(charVm.hp, charVm.maxhp, charVm.fullHp)}
              </div>
            ) : null}

            {charVm.maxfp > 0 || charVm.fullFp > 0 ? (
              <div>
                内力 {charVm.fp} / {charVm.maxfp}
                {state.player.fpPlus > 0 ? `（加力 +${state.player.fpPlus}）` : ''}
              </div>
            ) : null}

            {charVm.maxmp > 0 || charVm.fullMp > 0 ? (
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
              {formatDerivedStat('膂力', charVm.derived.str, charVm.innate.str)} ·{' '}
              {formatDerivedStat('敏捷', charVm.derived.agi, charVm.innate.agi)}
            </div>
            <div>
              {formatDerivedStat('悟性', charVm.derived.int, charVm.innate.int)} ·{' '}
              {formatDerivedStat('根骨', charVm.derived.bon, charVm.innate.bon)}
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
              if (skillFilter === 'basic')
                return Boolean(def?.is_basic && sk.slotCategory !== 'knowledge');
              if (skillFilter === 'sect')
                return Boolean(!def?.is_basic && sk.slotCategory !== 'knowledge');
              if (skillFilter === 'knowledge') return sk.slotCategory === 'knowledge';
              return true;
            });

            const activeSlotRows = SKILL_SLOT_LABELS.filter(({ slot }) => {
              if (slot === 'magic' && state.player.maxmp <= 0 && !state.player.equippedSkills.magic) {
                return false;
              }
              return Boolean(state.player.equippedSkills[slot]) || derived.slots[slot].effectiveLevel > 0;
            });

            const hasForceSkill =
              state.player.maxfp > 0 ||
              Object.keys(state.player.skills).some(
                (id) => registry.getSkill(id)?.slot_category === 'force',
              );
            const isInjured = state.player.maxhp < derived.fullHp;
            const showCultivationSection =
              hasForceSkill || state.player.maxmp > 0 || Boolean(state.offlineSession);

            if (allSkills.length === 0 && !showCultivationSection) {
              return (
                <div className="dim-note">
                  <div>尚未习得武学。可向镇中武馆师长请教筑基。</div>
                  {isInjured ? (
                    <div className="span-damage meta-sm">
                      身负内伤，可先服伤药或习得内功心法后运功疗伤。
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
                        prefixLabel="批量"
                        options={[
                          { label: '连修', value: 'until_stop' as const },
                          { label: '单次', value: 'single' as const },
                          { label: '破境', value: 'one_step' as const },
                        ]}
                        currentValue={batchGranularity}
                        testId="skills-batch-cycle"
                        onSelectImmediate={(g) => onSetBatchGranularity(g)}
                      />
                    </div>
                    <div className="soft-card" data-testid="equipped-skill-slots">
                      {activeSlotRows.map(({ slot, label }) => {
                        const eqId = state.player.equippedSkills[slot];
                        const eqDef = eqId ? registry.getSkill(eqId) : undefined;
                        const eqLearnedLv = eqId ? (state.player.skills[eqId]?.level ?? 0) : 0;
                        const slotInfo = derived.slots[slot];

                        return (
                          <div
                            key={slot}
                            className="row-between"
                            data-testid={`skill-slot-row-${slot}`}
                          >
                            <div>
                              <span className="sub-note">{label} </span>
                              {eqId && eqDef ? (
                                <>
                                  <strong>{eqDef.name}</strong> {eqLearnedLv}级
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
                                onClick={() =>
                                  onDispatchCommand({ type: 'EQUIP_SKILL', slot, skillId: null })
                                }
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
                        { key: 'all', label: '全部' },
                        { key: 'basic', label: '基本' },
                        { key: 'sect', label: '门派' },
                        { key: 'knowledge', label: '学识' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        className={`chrome-action-btn${skillFilter === f.key ? ' is-active' : ''}`}
                        onClick={() => setSkillFilter(f.key)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                ) : null}

                {filtered.length === 0 ? (
                  <div className="dim-note">尚无此类武学。</div>
                ) : (
                  filtered.map((sk) => {
                    const def = registry.getSkill(sk.skillId);
                    const canEquipPrimary =
                      def && !def.is_basic && sk.slotCategory !== 'knowledge';
                    const primarySlot = (
                      sk.slotCategory === 'weapon' ||
                      sk.slotCategory === 'unarmed' ||
                      sk.slotCategory === 'dodge' ||
                      sk.slotCategory === 'force' ||
                      sk.slotCategory === 'parry' ||
                      sk.slotCategory === 'magic'
                        ? sk.slotCategory
                        : null
                    ) as SkillSlotKey | null;

                    return (
                      <div key={sk.skillId} className="soft-card">
                        <div className="row-between">
                          <div>
                            <strong>{sk.name}</strong> {sk.level}级{' '}
                            <span className="sub-note">{sk.singleRealmName}</span>
                          </div>
                          <span className="meta-sm">
                            有效 {sk.effectiveLevel} · {sk.progress}/{sk.nextThreshold}
                          </span>
                        </div>

                        {canEquipPrimary ? (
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
                                    skillId:
                                      state.player.equippedSkills[primarySlot] === sk.skillId
                                        ? null
                                        : sk.skillId,
                                  })
                                }
                              >
                                {state.player.equippedSkills[primarySlot] === sk.skillId
                                  ? '卸下主槽'
                                  : '激发'}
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
                                    skillId:
                                      state.player.equippedSkills.parry === sk.skillId
                                        ? null
                                        : sk.skillId,
                                  })
                                }
                              >
                                {state.player.equippedSkills.parry === sk.skillId
                                  ? '卸下招架'
                                  : '配为招架'}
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
                                onStartLiveBatch(
                                  { kind: 'practice', skillId: sk.skillId, maxSteps: 40 },
                                  `演练${sk.name}`,
                                );
                              }}
                            >
                              演练
                              {sk.practiceBlockedReason ? `（${sk.practiceBlockedReason}）` : ''}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                )}

                {showCultivationSection ? (
                  <>
                    <div className="section-label">静修与闭关</div>
                    <div className="row-wrap">
                      {hasForceSkill ? (
                        <>
                          <button
                            type="button"
                            className="overlay-inline-btn"
                            onClick={() => {
                              onClose();
                              onStartLiveBatch({ kind: 'meditate_fp', maxSteps: 40 }, '吐纳打坐');
                            }}
                          >
                            盘膝打坐
                          </button>
                          <button
                            type="button"
                            className="overlay-inline-btn"
                            onClick={() => onDispatchCommand({ type: 'HEAL_INJURY' })}
                          >
                            运功疗伤
                          </button>
                        </>
                      ) : null}
                      {state.player.maxmp > 0 ? (
                        <button
                          type="button"
                          className="overlay-inline-btn"
                          onClick={() => {
                            onClose();
                            onStartLiveBatch({ kind: 'meditate_mp', maxSteps: 40 }, '冥思修法');
                          }}
                        >
                          冥思修法
                        </button>
                      ) : null}
                      {state.offlineSession ? (
                        <button
                          type="button"
                          className="overlay-inline-btn"
                          onClick={() => onResolveOfflineNow()}
                        >
                          出关结算
                        </button>
                      ) : hasForceSkill ? (
                        <button
                          type="button"
                          className="overlay-inline-btn"
                          onClick={() =>
                            onDispatchCommand({
                              type: 'START_OFFLINE',
                              kind: 'meditate_fp',
                              startedAtUnixMs: Date.now(),
                            })
                          }
                        >
                          闭关修行
                        </button>
                      ) : null}
                    </div>
                  </>
                ) : isInjured ? (
                  <div className="span-damage meta-sm">
                    身负内伤，可先服伤药或习得内功心法后运功疗伤。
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
            const equippedEntries = GEAR_SLOT_LABELS.flatMap(({ slot, label }) => {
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
                          onClick={() =>
                            onDispatchCommand({ type: 'EQUIP_ITEM', itemId: eq.itemId })
                          }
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
                            onClick={() =>
                              onDispatchCommand({ type: 'EQUIP_ITEM', itemId: it.itemId })
                            }
                          >
                            {it.equipped ? '卸下' : '穿戴'}
                          </button>
                        ) : null}
                        {it.usableOutOfCombat ? (
                          <button
                            type="button"
                            className="overlay-inline-btn"
                            data-testid={`use-item-${it.itemId}`}
                            onClick={() =>
                              onDispatchCommand({ type: 'USE_ITEM', itemId: it.itemId })
                            }
                          >
                            使用
                          </button>
                        ) : null}
                        {it.droppable ? (
                          <button
                            type="button"
                            className="overlay-inline-btn span-damage"
                            data-testid={`drop-item-${it.itemId}`}
                            onClick={() =>
                              onDispatchCommand({
                                type: 'DROP_ITEM',
                                itemId: it.itemId,
                                count: 1,
                              })
                            }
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
            <button
              type="button"
              className={`chrome-action-btn${mapScope === 'region' ? ' is-active' : ''}`}
              data-testid="map-scope-region"
              onClick={() => setMapScope('region')}
            >
              本境街巷
            </button>
            <button
              type="button"
              className={`chrome-action-btn${mapScope === 'world' ? ' is-active' : ''}`}
              data-testid="map-scope-world"
              onClick={() => setMapScope('world')}
            >
              九州大势
            </button>
          </div>

          {(() => {
            const mapBlock = selectAsciiMap(state, registry, mapScope);
            const quickRoom = selectRoomQuickSummary(state, registry);
            const derived = derivePlayerStats(state.player, registry);
            const anchors =
              derived.slots.dodge.effectiveLevel > 0
                ? selectFlyAnchorsTextList(state, registry)
                : [];
            return (
              <>
                <AsciiGridBox
                  {...(mapBlock.asciiHeader
                    ? { header: stripOuterBrackets(mapBlock.asciiHeader) }
                    : {})}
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
                        onDispatchCommand({
                          type: 'MOVE',
                          targetNodeId: ex.targetNodeId,
                          dir: ex.dir,
                        })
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
            return (
              <>
                <div className="sub-note">已探明地界 {jVm.visitedCount} 处</div>

                <div className="section-label">江湖传闻</div>
                {jVm.rumors.length === 0 ? (
                  <div className="dim-note">
                    尚未听闻异事。不妨细察镇上酒旗告示或与师长交谈。
                  </div>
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
                      onClick={async () => {
                        const res = await onLoadSlot(slot.slotId);
                        setLocalNotice(res.message);
                      }}
                    >
                      读档
                    </button>
                  ) : null}

                  {!isAuto && slot.status === 'empty' ? (
                    <button
                      type="button"
                      className="overlay-inline-btn"
                      data-testid={`save-slot-${slot.slotId}`}
                      onClick={async () => {
                        const res = await onSaveManualSlot(slot.slotId);
                        setLocalNotice(res.message);
                      }}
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
                const res = await onSaveManualSlot(targetId);
                setLocalNotice(res.message);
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
                    // Fallback to selectable textarea below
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
                      const text = await file.text();
                      const res = await onImportJson(text);
                      setLocalNotice(res.message);
                      e.target.value = '';
                    }}
                  />
                </label>

                <button
                  type="button"
                  className="overlay-inline-btn"
                  data-testid="wxm1-import-submit-btn"
                  onClick={async () => {
                    const res = await onImportWxm1(pasteCodeInput);
                    setLocalNotice(res.message);
                  }}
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
