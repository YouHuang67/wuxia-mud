import type { SkillDef, WeaponType } from '@wuxia/content-schema';
import {
  derivePlayerStats,
  formatCompactNumber,
  formatShichen,
  resolvePlayerItemDef,
  selectAsciiMap,
  selectCharacterTextSheet,
  selectEndingSummary,
  selectFlyAnchorsTextList,
  selectInventoryTextList,
  selectNpcTextSheet,
  selectRestMenuPreview,
  selectRoomQuickSummary,
  selectSkillsTextList,
  type GameState,
  type ManualStudyActionVM,
  type PendingIdlePreview,
  type SkillSlotKey,
  type SkillTeacherHint,
  type SkillTextItem,
} from '@wuxia/engine';
import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  triggerJsonDownload,
  type BodyFontSizePx,
  type CombatPlaybackSpeed,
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
  buildLiveResources,
  formatIdleRateSummary,
  type GameStoreState,
  type InstantBatchInput,
  type OverlayTab,
} from '../store/gameStore.js';
import { renderAsciiGrid } from './AsciiGridBox.js';
import {
  BATCH_GRANULARITY_OPTIONS,
  COMPASS_DIR_LABELS,
  LEARN_GRANULARITY_OPTIONS,
} from './ContextQuickTextRow.js';
import { cb, dv, pb, seg } from './CyclingTextControl.js';
import { COMBAT_SPEED_OPTIONS } from './PureTextStatusHeader.js';
import { renderTextBlock } from './TextBlockView.js';
import { realmIndexToTierGroup } from './TextSpanButton.js';
import { mkConfirm, renderDirectConfirm, stripOuterBrackets } from './TwoStepConfirmPrompt.js';

export interface PureTextOverlaySheetProps {
  s: GameStoreState;
  tab: OverlayTab;
  state: GameState;
  isCombatDisplayActive: boolean;
  liveIdlePreview?: PendingIdlePreview | null;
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

const HELP_GUIDE_ITEMS: ReadonlyArray<readonly [string, string]> = [
  [
    '一 · 怎么变强',
    '找师父学基本功，基本功决定门派武功上限；门派功可免费自练，实战经验定总上限。装内功可在「休整」打坐涨内力血限；稳固后可拜六派或读秘籍自立「逍遥散人」。',
  ],
  [
    '二 · 回血与疗伤',
    '血少为外伤，点「休整」或吃药补回；血上限降为内伤，吃金创药、客栈休息或装内功疗伤。',
  ],
  [
    '三 · 切磋与决斗',
    '「切磋」点到为止、战后回满，亦长实战经验与招式熟练，越级破防感悟更深；「决斗」分生死，胜恶徒赏更丰。',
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

function fmtStat(label: string, dVal: number, iVal: number): React.JSX.Element {
  return (
    <span className="nowrap">
      {label} {dVal}
      {dVal === iVal ? '' : `（基础${iVal}）`}
    </span>
  );
}

function shortenSkillBlockReason(r: string): string {
  if (r.startsWith('已满级')) return '已满级';
  if (r === '潜能不足') return '缺潜能';
  if (r.startsWith('已达师父传授上限')) return '师父已倾囊';
  const m = /(?:实战)?经验需?\s*≥\s*(\d+)|学费需\s*(\d+)\s*两/.exec(r);
  if (m?.[1]) return `需经验 ${formatCompactNumber(Number(m[1]))}`;
  if (m?.[2]) return `需${formatCompactNumber(Number(m[2]))}两`;
  const ch = Array.from(r);
  return ch.length > 10 ? `${ch.slice(0, 9).join('')}…` : r;
}

function fmtTeacherShort(h?: SkillTeacherHint, fb = '找师父学'): string {
  return !h ? fb : h.blockedReason ? shortenSkillBlockReason(h.blockedReason) : `找${h.nodeName}·${h.npcName}`;
}

function getSkillCategoryTag(def: SkillDef | undefined, slotCategory: string): string {
  return slotCategory === 'weapon'
    ? (WEAPON_CAT_LABELS[def?.weapon_type ?? ''] ?? '兵刃')
    : (SLOT_CAT_LABELS[slotCategory] ?? '武学');
}

function ib(
  children: React.ReactNode,
  onClick: () => void,
  testId?: string,
  className?: string,
  disabled?: boolean,
  key?: React.Key,
): React.JSX.Element {
  return (
    <button
      key={key}
      type="button"
      disabled={disabled}
      className={className ? `overlay-inline-btn ${className}` : 'overlay-inline-btn'}
      data-testid={testId}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

type OverlayPendingConfirm =
  | null
  | { kind: 'xiaoyao'; manual: ManualStudyActionVM }
  | { kind: 'drop'; itemId: string; name: string }
  | { kind: 'bounty' }
  | { kind: 'restart' }
  | { kind: 'overwrite'; slot: SlotSummary };

export function PureTextOverlaySheet({
  s,
  tab,
  state,
  isCombatDisplayActive,
  liveIdlePreview = null,
  onReloadApp = reloadForAppUpdate,
}: PureTextOverlaySheetProps): React.JSX.Element {
  const { registry, prefs, slotSummaries, batchGranularity, combatReplays, selectedReplayBattleId, activeEnding = null, noticeBanner, overlayFeedback } = s;
  const send = s.dispatchCommand;
  const onSelectOverlayTab = s.setActiveOverlay;
  const onClose = () => s.setActiveOverlay(null);
  const [mapScope, setMapScope] = useState<'region' | 'world'>('region');
  const [showResolvedRumors, setShowResolvedRumors] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<OverlayPendingConfirm>(null);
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
    setPendingConfirm(null);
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

  const p = state.player;
  const clrConfirm = () => setPendingConfirm(null);
  const confirmBox = (
    pfx: string,
    warn: string,
    cancel: string,
    ok: string,
    onOk: () => void,
    details?: readonly string[],
  ) =>
    renderDirectConfirm(
      pfx,
      mkConfirm(warn, cancel, ok),
      clrConfirm,
      () => {
        clrConfirm();
        onOk();
      },
      details,
    );
  const charVm = selectCharacterTextSheet(state, registry);
  const locationText = registry.getNode(state.currentNodeId)?.name ?? state.currentNodeId;
  const { pot: displayPot, overrides: liveOverrides } = buildLiveResources(p, liveIdlePreview);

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
    s.runInstantBatch(plan);
  };
  const setPref = (patch: Partial<UiPreferences>) => s.updatePreferences(patch, { debounceSave: true });

  return (
    <section
      className="overlay-sheet"
      style={{ ['--font-size-body' as string]: `${prefs.fontSizeBody}px` }}
      aria-label={headerTitle}
      data-testid={`overlay-sheet-${tab}`}
    >
      <div className="sheet-header">
        <div className="inline-row">
          {!isCombatDisplayActive && SUB_TABS_UNDER_MORE.has(tab)
            ? cb('← 更多', () => onSelectOverlayTab('more'), 'back-to-more-btn')
            : null}
          <span className="sheet-title">{headerTitle}</span>
        </div>
        {cb(tab === 'replay' && isCombatDisplayActive ? '返回战局' : '返回', onClose, 'close-overlay-btn')}
      </div>

      {feedbackMessage && tab !== 'replay' && tab !== 'ending'
        ? dv('sub-note', feedbackMessage, 'overlay-feedback-banner')
        : null}

      {tab === 'replay'
        ? dv(
            '',
            !targetReplay || targetReplay.rounds.length === 0
              ? dv('dim-note', isCombatDisplayActive ? '战局续接中，出招后自动记录。' : '暂无近期战报。', 'combat-replay-empty')
              : [...targetReplay.rounds].reverse().map((r) =>
                  dv(
                    'soft-card',
                    <>
                      {dv(
                        'meta-sm span-emphasis',
                        `── 第 ${r.round} 合${r.note ? `（${r.note}）` : ''} ──`,
                        undefined,
                        undefined,
                        { marginBottom: '4px' },
                      )}
                      {r.blocks.map((blk) =>
                        renderTextBlock(blk, false, false, false, true, state, () => {}),
                      )}
                    </>,
                    `replay-round-${r.round}`,
                    `rep_${targetReplay.battleId}_r${r.round}`,
                  ),
                ),
            'combat-replay-body',
          )
        : null}

      {tab === 'more' ? (
        <div>
          {(() => {
            const savedCount = slotSummaries.filter((s) => s.status === 'ok').length;
            const activeRumorCount = state.rumors.filter((r) => r.status !== 'resolved').length;
            const endCount = state.completedEndings?.length ?? 0;
            const journalMeta = state.activeBounty
              ? `悬赏：${state.activeBounty.targetName}`
              : endCount > 0
                ? `已通 ${endCount} 结局 · 传闻 ${activeRumorCount} 条`
                : activeRumorCount > 0
                  ? `传闻 ${activeRumorCount} 条`
                  : '悬赏 · 传闻 · 战报';
            const navEntries: ReadonlyArray<readonly [OverlayTab, string]> = [
              ['map', `${locationText} · 已去过 ${state.visitedNodeIds.length} 处`],
              ['journal', journalMeta],
              ['help', '变强 · 疗伤 · 切磋与决斗'],
              ['settings', `本地 ${savedCount} 份 · 导入/导出`],
            ];
            const uSt = updateState.status;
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
                      {uSt === 'ready' ? pb('立即切换', onReloadApp, 'apply-update-btn', false, true) : null}
                      {pb(uSt === 'checking' ? '检查中…' : '检查更新', handleCheckUpdate, 'check-update-btn', uSt === 'checking')}
                    </div>
                  </div>
                  {updateState.message ? (
                    <div
                      role="status"
                      className={`sub-note${uSt === 'ready' ? ' span-heal' : uSt === 'error' ? ' span-damage' : ''}`}
                      style={{ marginTop: '4px' }}
                      data-testid="update-status-text"
                    >
                      {updateState.message}
                      {uSt === 'ready' && (isCombatDisplayActive || state.activeCombat) ? '（当前战局已实时存盘）' : null}
                    </div>
                  ) : null}
                </div>
                {navEntries.map(([to, meta]) => (
                  <button
                    key={to}
                    type="button"
                    className="more-nav-item"
                    data-testid={`more-open-${to}`}
                    onClick={() => onSelectOverlayTab(to)}
                  >
                    <span className="more-nav-title">{TAB_TITLES[to]}</span>
                    <span className="more-nav-meta">{meta}</span>
                  </button>
                ))}
                {dv('section-label', '常用设置')}
                {dv(
                  'soft-card pref-seg-card',
                  (
                    [
                      ['配色', THEME_OPTIONS, prefs.theme, (theme: ThemeId) => setPref({ theme }), 'pref-theme'],
                      ['字号', FONT_SIZE_OPTIONS, prefs.fontSizeBody, (fontSizeBody: BodyFontSizePx) => setPref({ fontSizeBody }), 'pref-fontsize'],
                      ['战斗速度', COMBAT_SPEED_OPTIONS, prefs.combatSpeed, (combatSpeed: CombatPlaybackSpeed) => setPref({ combatSpeed }), 'pref-speed'],
                    ] as const
                  ).map(([lb, opts, cur, onSel, pfx]) =>
                    dv(
                      'pref-seg-row',
                      <>
                        <span className="sub-note">{lb}</span>
                        {seg(opts as readonly { label: string; value: string | number }[], cur, onSel as (v: string | number) => void, pfx, lb)}
                      </>,
                      undefined,
                      pfx,
                    ),
                  ),
                )}
              </>
            );
          })()}
        </div>
      ) : null}

      {tab === 'help'
        ? dv(
            '',
            HELP_GUIDE_ITEMS.map(([title, body]) =>
              dv(
                'soft-card',
                <>
                  <div>
                    <strong>{title}</strong>
                  </div>
                  {dv('sub-note', body)}
                </>,
                undefined,
                title,
              ),
            ),
            'help-guide-body',
          )
        : null}

      {tab === 'character' ? (
        (() => {
          const restVm = selectRestMenuPreview(state, registry);
          return (
            <div>
              {dv(
                'soft-card',
                <>
                  {dv(
                    'row-between',
                    <>
                      <strong>{charVm.name}</strong>
                      <span className="sub-note nowrap">
                        {charVm.sectName}
                        {charVm.teacherName ? ` · 师从${charVm.teacherName}` : ''}
                      </span>
                    </>,
                  )}
                  {dv(
                    'sub-note',
                    `${charVm.genderLabel} · ${charVm.ageDisplayText} · ${charVm.faceLabel} · ${formatShichen(state.virtualTimeSec)}`,
                    'char-age-line',
                  )}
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
                </>,
              )}

              {dv('section-label', '状态')}
              {dv(
                'soft-card',
                <>
                  <div>
                    气血 {charVm.hp} / {charVm.maxhp}
                    {charVm.maxhp < charVm.fullHp ? (
                      <>
                        {' '}
                        <span className="span-damage">有内伤（满血上限 {charVm.fullHp}）</span>{' '}
                        {restVm.heal.enabled ? (
                          ib('运功疗伤', () => send({ type: 'HEAL_INJURY' }))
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
                  {dv(
                    'dim-sm',
                    formatIdleRateSummary(
                      restVm.idleRates,
                      registry.balance.clock.offline_cap_sec,
                      registry.balance.clock.offline_advances_age,
                    ),
                    'char-idle-rate-line',
                  )}
                </>,
              )}

              {dv('section-label', '角色属性')}
              {dv(
                'soft-card',
                <>
                  {dv(
                    'row-wrap',
                    <>
                      {fmtStat('臂力', charVm.derived.str, charVm.innate.str)}
                      <span className="dim-sm">·</span>
                      {fmtStat('敏捷', charVm.derived.agi, charVm.innate.agi)}
                    </>,
                  )}
                  {dv(
                    'row-wrap',
                    <>
                      {fmtStat('悟性', charVm.derived.int, charVm.innate.int)}
                      <span className="dim-sm">·</span>
                      {fmtStat('根骨', charVm.derived.bon, charVm.innate.bon)}
                    </>,
                  )}
                  {dv(
                    'sub-note',
                    `装备加成：攻击 ${charVm.derived.atk} · 防御 ${charVm.derived.pdef}${
                      charVm.derived.hit ? ` · 命中 ${charVm.derived.hit > 0 ? `+${charVm.derived.hit}` : charVm.derived.hit}` : ''
                    }${
                      charVm.derived.eva ? ` · 闪避 ${charVm.derived.eva > 0 ? `+${charVm.derived.eva}` : charVm.derived.eva}` : ''
                    }`,
                    'char-gear-bonus-line',
                  )}
                  {dv(
                    'sub-note',
                    `道德 ${charVm.morals}（${charVm.moralsLabel}${charVm.moralsHint ? ` · ${charVm.moralsHint}` : ''}）`,
                    'char-morals-line',
                  )}
                  {dv('dim-sm', '侠义分界：≥128正道悬赏 / <128暗榜')}
                  {charVm.sectPassives && charVm.sectPassives.length > 0
                    ? dv('span-heal dim-sm', `门派被动：${charVm.sectPassives.join(' · ')}`, 'char-sect-passives')
                    : null}
                </>,
              )}
            </div>
          );
        })()
      ) : null}

      {tab === 'skills' ? (
        <div>
          {(() => {
            const derived = derivePlayerStats(p, registry);
            const allSkills = selectSkillsTextList(state, registry, liveOverrides);
            const sectSkills = allSkills.filter((sk) => !sk.isBasic && sk.slotCategory !== 'knowledge');
            const basicSkills = allSkills.filter((sk) => sk.isBasic && sk.slotCategory !== 'knowledge');
            const knowledgeSkills = allSkills.filter((sk) => sk.slotCategory === 'knowledge');
            const roomTeacher = selectRoomQuickSummary(state, registry).npcs.find(
              (n) => !n.killed && n.roleGroup === 'teacher',
            );
            const teacherSheet = roomTeacher
              ? selectNpcTextSheet(state, roomTeacher.npcId, registry, liveOverrides)
              : null;
            const teachList = teacherSheet?.teachableSkills ?? [];
            const unlearnedOk = teachList.filter((t) => t.canLearn && t.currentLevel === 0).length;
            const teacherNode =
              roomTeacher && teachList.length > 0 ? (
                unlearnedOk > 0 ? (
                  ib(
                    `去向【${roomTeacher.name}】学武（可学 ${unlearnedOk} 门）→`,
                    () =>
                      s.openNpcFromDialogue
                        ? s.openNpcFromDialogue(roomTeacher.npcId, 'learn')
                        : send({ type: 'INTERACT_NPC', npcId: roomTeacher.npcId }),
                    'skills-goto-teacher-btn',
                  )
                ) : !teachList.some((t) => t.canLearn) ? (
                  <div className="dim-sm" data-testid="skills-teacher-blocked-note">
                    在场【{roomTeacher.name}】暂无可直学武功：
                    {displayPot < 1 && teachList.some((t) => t.blockedBy === 'potential')
                      ? '潜能不足'
                      : teacherSheet?.blockedByExpMinReq != null
                        ? `需经验 ${formatCompactNumber(teacherSheet.blockedByExpMinReq)}`
                        : (teachList.find((t) => t.disabledReason)?.disabledReason ?? '未达条件')}
                  </div>
                ) : null
              ) : null;

            const renderWeaponBtn = (wType: WeaponType | null | undefined, pfx: string) => {
              let best: { id: string; name: string; atk: number } | null = null;
              if (wType) {
                for (const e of state.inventory) {
                  if (e.quantity <= 0 || p.equippedGear.weapon === e.itemId) continue;
                  const d = resolvePlayerItemDef(p, registry, e.itemId);
                  if (d?.equip_slot === 'weapon' && d.weapon_type === wType && (!best || (d.equip_stats?.atk ?? 0) > best.atk)) {
                    best = { id: e.itemId, name: d.name, atk: d.equip_stats?.atk ?? 0 };
                  }
                }
              }
              return best
                ? ib(`装备${best.name}`, () => send({ type: 'EQUIP_ITEM', itemId: best!.id }), `${pfx}-equip-${best.id}`, 'nowrap')
                : ib('去行囊', () => onSelectOverlayTab('inventory'), `${pfx}-goto-inventory`, 'nowrap');
            };

            const renderLearnBtn = (sk: SkillTextItem) =>
              ib(
                '请教',
                () => runBatch({ kind: 'learn', npcId: sk.teacherHint!.npcId, skillId: sk.skillId, maxSteps: 5000 }),
                `inline-learn-${sk.skillId}`,
                'nowrap',
              );

            const injuryNote =
              p.maxhp < derived.fullHp ? (
                <div className="span-damage meta-sm">
                  身负内伤：吃金创药、客栈休息，或装内功后点「休整」恢复。
                </div>
              ) : null;

            if (allSkills.length === 0) {
              return dv(
                'dim-note',
                <>
                  <div>尚未学武，可去武馆找师父。</div>
                  {teacherNode}
                  {injuryNote}
                </>,
              );
            }

            const equippedSlotRows = SKILL_SLOTS.filter(([slot]) => Boolean(p.equippedSkills[slot]));
            const parryCapableCount = sectSkills.filter(
              (sk) => sk.slotCategory === 'weapon' || sk.slotCategory === 'unarmed',
            ).length;

            return (
              <>
                {!sectSkills.some((sk) => sk.level >= 1) ? (
                  <div className="soft-card sub-note" data-testid="skills-basic-only-note">
                    当前均以基本功应敌；学会门派武功或内功心法后可在此装配
                  </div>
                ) : (
                  <>
                    <div className="row-between">
                      <span className="section-label">上场配招</span>
                      {ib('自动配招', () => send({ type: 'AUTO_EQUIP_BEST' }), 'skills-auto-equip-btn')}
                    </div>
                    {equippedSlotRows.length > 0 ? (
                      <div className="soft-card pref-seg-card" data-testid="equipped-skill-slots">
                        {equippedSlotRows.map(([slot, label]) => {
                          const eqId = p.equippedSkills[slot]!;
                          const eqDef = registry.getSkill(eqId);
                          const slotInfo = derived.slots[slot];
                          const isW = slot === 'weapon' && slotInfo.degraded;
                          return (
                            <div key={slot} className="compact-list-row" data-testid={`skill-slot-row-${slot}`}>
                              <div className="shop-item-info">
                                <div className="row-between">
                                  <div>
                                    <span className="sub-note">{label} </span>
                                    <strong>{eqDef?.name ?? eqId}</strong> {p.skills[eqId]?.level ?? 0}级
                                  </div>
                                  {ib('卸下', () => send({ type: 'EQUIP_SKILL', slot, skillId: null }))}
                                </div>
                                {slotInfo.degraded ? (
                                  <div className="row-between">
                                    <span className="span-damage dim-sm" title={slotInfo.mismatchWarning}>
                                      {isW
                                        ? `未生效：${derived.hasWeapon ? '兵刃不配套' : '缺配套兵刃'}`
                                        : slot === 'parry'
                                          ? '未配妥：暂按基本招架'
                                          : '未生效：槽位不配套'}
                                    </span>
                                    {isW ? renderWeaponBtn(eqDef?.weapon_type, 'skill-slot') : null}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                        {equippedSlotRows.length < SKILL_SLOTS.length ? (
                          <div className="compact-list-row dim-sm" data-testid="skills-empty-slots-summary">
                            其余槽位暂按基本功应敌
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                )}

                <div className="row-between">
                  <span className="section-label" data-testid="skills-list-header">
                    已学武功（{allSkills.length}）
                  </span>
                  {allSkills.some((s) => s.canPractice || s.canStudyPot || Boolean(s.teacherHint?.canLearnNow))
                    ? seg(BATCH_GRANULARITY_OPTIONS, batchGranularity, s.setBatchGranularity, 'skills-batch', '练功方式', true, 'skills-batch-toggle')
                    : null}
                </div>

                {teacherNode}

                {sectSkills.length > 0 ? (
                  <>
                    <div className="section-label">门派武功</div>
                    {sectSkills.map((sk) => {
                      const def = registry.getSkill(sk.skillId);
                      const slot = sk.slotCategory as SkillSlotKey;
                      const isEq = p.equippedSkills[slot] === sk.skillId;
                      const isParry = p.equippedSkills.parry === sk.skillId;
                      const showParry =
                        (slot === 'weapon' || slot === 'unarmed') && parryCapableCount >= 2 && !isParry;
                      const needW =
                        sk.allowPractice &&
                        !sk.hardBlockedReason &&
                        !sk.canPractice &&
                        slot === 'weapon' &&
                        Boolean(sk.weaponType) &&
                        (!derived.hasWeapon || derived.weaponType !== sk.weaponType);
                      const forceNote = sk.slotCategory === 'force' ? '装后可在「休整」免费打坐涨内力' : '';

                      return (
                        <div key={sk.skillId} className="soft-card">
                          <div className="row-between">
                            <div>
                              <strong>{sk.name}</strong> {sk.level}级{' '}
                              <span className="dim-sm">[{getSkillCategoryTag(def, sk.slotCategory)}]</span>
                              {isEq || isParry ? <span className="span-heal dim-sm"> [已装配]</span> : null}
                            </div>
                            <span className="meta-sm nowrap">
                              进度 {sk.progress}/{sk.nextThreshold}
                            </span>
                          </div>

                          {sk.actives?.length
                            ? dv(
                                'dim-sm',
                                `绝招：${sk.actives
                                  .map(
                                    (a) =>
                                      `${a.name}（${a.unlocked ? (a.fpCost ? `耗${a.fpCost}内` : '不耗内') : `${a.unlockLevel}级解锁`} · 装配即上场）`,
                                  )
                                  .join(' / ')}`,
                                `skill-actives-line-${sk.skillId}`,
                              )
                            : null}

                          {!isEq || showParry ? (
                            <div className="row-wrap">
                              {!isEq
                                ? ib(
                                    '装配',
                                    () => {
                                      send({ type: 'EQUIP_SKILL', slot, skillId: sk.skillId });
                                      const ok =
                                        slot === 'weapon'
                                          ? derived.hasWeapon && def?.weapon_type === derived.weaponType
                                          : slot === 'unarmed' && !derived.hasWeapon;
                                      const curP = p.equippedSkills.parry;
                                      if (
                                        ok &&
                                        (!curP ||
                                          (curP !== sk.skillId &&
                                            (registry.getSkill(curP)?.parry_requires_matching_attack ||
                                              derived.slots.parry.degraded)))
                                      ) {
                                        send({ type: 'EQUIP_SKILL', slot: 'parry', skillId: sk.skillId });
                                      }
                                    },
                                    `equip-skill-${sk.skillId}`,
                                  )
                                : null}
                              {showParry
                                ? ib('设为招架', () => send({ type: 'EQUIP_SKILL', slot: 'parry', skillId: sk.skillId }), `equip-parry-${sk.skillId}`)
                                : null}
                            </div>
                          ) : null}

                          {sk.hardBlockedReason ? (
                            <div className="dim-sm" data-testid={`skill-hard-blocked-${sk.skillId}`}>
                              {sk.hardBlockedReason}
                              {!sk.allowPractice && forceNote ? ` · ${forceNote}` : ''}
                            </div>
                          ) : sk.allowPractice ? (
                            sk.canPractice ? (
                              ib(
                                '免费自练',
                                () => runBatch({ kind: 'practice', skillId: sk.skillId, maxSteps: 20000 }),
                                `practice-skill-${sk.skillId}`,
                              )
                            ) : (
                              <div className="row-between">
                                <div className="row-wrap" style={{ alignItems: 'center' }}>
                                  <span className="dim-sm" data-testid={`practice-reason-${sk.skillId}`}>
                                    免费自练：{sk.practiceBlockedReason}
                                  </span>
                                  {needW ? renderWeaponBtn(sk.weaponType, `sect-${sk.skillId}`) : null}
                                </div>
                                {sk.canStudyPot
                                  ? ib(
                                      '耗潜能练',
                                      () => runBatch({ kind: 'study_pot', skillId: sk.skillId, maxSteps: 20000 }),
                                      `study-pot-skill-${sk.skillId}`,
                                      'sub-note nowrap',
                                    )
                                  : null}
                              </div>
                            )
                          ) : (
                            <div className="row-between">
                              <span className="dim-sm">
                                {sk.teacherHint?.canLearnNow
                                  ? forceNote || '师父在场可请教'
                                  : `${fmtTeacherShort(sk.teacherHint, '需找师父学')}${forceNote ? ` · ${forceNote}` : ''}`}
                              </span>
                              {sk.teacherHint?.canLearnNow ? renderLearnBtn(sk) : null}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </>
                ) : null}

                {(
                  [
                    ['基本功 · 找师父学，决定门派武功上限', basicSkills, 'skills-basic-group-card', 'basic-skill-row'],
                    ['学识', knowledgeSkills, 'skills-knowledge-group-card', 'knowledge-skill-row'],
                  ] as const
                ).map(([title, list, gid, rpfx]) =>
                  list.length > 0 ? (
                    <div key={gid}>
                      <div className="section-label">{title}</div>
                      <div className="soft-card pref-seg-card" data-testid={gid}>
                        {list.map((sk) => (
                          <div key={sk.skillId} className="compact-list-row" data-testid={`${rpfx}-${sk.skillId}`}>
                            <div className="shop-item-info">
                              <strong>{sk.name}</strong> {sk.level}级{' '}
                              <span className="dim-sm nowrap">
                                · 进度 {sk.progress}/{sk.nextThreshold}
                              </span>
                            </div>
                            {sk.hardBlockedReason ? (
                              <span className="dim-sm nowrap" title={sk.hardBlockedReason}>
                                {shortenSkillBlockReason(sk.hardBlockedReason)}
                              </span>
                            ) : sk.teacherHint?.canLearnNow ? (
                              renderLearnBtn(sk)
                            ) : (
                              <span className="dim-sm nowrap" title={sk.teacherHint?.blockedReason}>
                                {fmtTeacherShort(sk.teacherHint)}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null,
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
              if (s.studyManualBatch) s.studyManualBatch(m.itemId, m.skillId);
              else send({ type: 'STUDY_MANUAL', itemId: m.itemId, skillId: m.skillId, maxSteps: 20_000 });
            };

            return (
              <>
                {invVm.overflowStash.length > 0 ? (
                  <div className="soft-card" data-testid="inv-overflow-section">
                    <div className="row-between">
                      <strong>临时存放（{invVm.overflowStash.length}）</strong>
                      {ib('全部领回', () => send({ type: 'CLAIM_OVERFLOW' }))}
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
                      {equippedEntries.map((eq) =>
                        pb(`${eq.label} · ${eq.name}（卸）`, () => send({ type: 'EQUIP_ITEM', itemId: eq.itemId }), undefined, false, false, undefined, undefined, eq.slot),
                      )}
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
                  {hasManuals
                    ? seg(LEARN_GRANULARITY_OPTIONS, batchGranularity, s.setBatchGranularity, 'inventory-manual-granularity', '研读方式', true, 'inventory-manual-granularity-toggle')
                    : null}
                </div>

                {invVm.items.length === 0 ? dv('dim-note', '行囊空空。') : (
                  invVm.items.map((it) => {
                    const reasons = new Map<string, string[]>();
                    for (const m of it.manualActions ?? []) {
                      if (!m.canStudy && m.disabledReason) {
                        const arr = reasons.get(m.disabledReason) ?? [];
                        arr.push(`《${m.skillName}》`);
                        reasons.set(m.disabledReason, arr);
                      }
                    }
                    const canEq = it.equippable && !it.equipped;
                    const canDrop = it.droppable && !it.equipped;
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
                              <span key={i} className={/-\d/.test(t) ? 'span-damage' : /\+\d/.test(t) ? 'span-heal' : undefined}>
                                {i > 0 ? ' ' : ''}{t}
                              </span>
                            ))}
                          </div>
                        ) : null}
                        {it.equipStatsBrief ? dv('dim-sm', `属性：${it.equipStatsBrief}`, `equip-stats-${it.itemId}`) : null}
                        {it.effectBrief ? dv('dim-sm', `效果：${it.effectBrief}`, `item-effect-${it.itemId}`) : null}
                        {dv('sub-note', it.desc)}
                        {canEq || it.usableOutOfCombat || (it.manualActions?.length ?? 0) > 0 || canDrop ? (
                          <div className="row-wrap">
                            {canEq ? ib('穿戴', () => send({ type: 'EQUIP_ITEM', itemId: it.itemId }), `equip-item-${it.itemId}`) : null}
                            {it.usableOutOfCombat ? ib('使用', () => send({ type: 'USE_ITEM', itemId: it.itemId }), `use-item-${it.itemId}`) : null}
                            {it.manualActions?.map((m) =>
                              ib(
                                `研读《${m.skillName}》${m.currentLevel}/${m.maxLevel}`,
                                () => (m.willJoinFreePractitioner ? setPendingConfirm({ kind: 'xiaoyao', manual: m }) : studyManual(m)),
                                `study-manual-${it.itemId}-${m.skillId}`,
                                undefined,
                                !m.canStudy,
                                `${it.itemId}_${m.skillId}`,
                              ),
                            )}
                            {canDrop ? ib('丢弃', () => setPendingConfirm({ kind: 'drop', itemId: it.itemId, name: it.name }), `drop-item-${it.itemId}`, 'span-damage') : null}
                          </div>
                        ) : null}
                        {[...reasons.entries()].map(([reason, names], idx) => (
                          <div key={`m_dis_${idx}`} className="dim-sm">
                            {it.manualActions && names.length === it.manualActions.length && names.length > 1
                              ? `研读受阻：${reason}`
                              : `研读${names.join('、')}：${reason}`}
                          </div>
                        ))}
                        {pendingConfirm?.kind === 'drop' && pendingConfirm.itemId === it.itemId
                          ? confirmBox(
                              'drop-item-confirm',
                              `确认丢弃【${pendingConfirm.name}】×1？（闲置可去当铺换银两）`,
                              '保留物品',
                              '确认丢弃',
                              () => send({ type: 'DROP_ITEM', itemId: pendingConfirm.itemId, count: 1 }),
                            )
                          : null}
                        {pendingConfirm?.kind === 'xiaoyao' && pendingConfirm.manual.itemId === it.itemId
                          ? confirmBox(
                              'study-manual-xiaoyao',
                              `未拜师即研读《${pendingConfirm.manual.skillName}》将自立「逍遥散人」（不再拜六派），确认研读？`,
                              '暂不研读',
                              '确认研读',
                              () => studyManual(pendingConfirm.manual),
                            )
                          : null}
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
            ).map(([sc, lb]) =>
              cb(lb, () => setMapScope(sc), `map-scope-${sc}`, false, mapScope === sc, undefined, undefined, sc),
            )}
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
                        {renderAsciiGrid(
                          mapBlock.gridRows ?? [],
                          mapBlock.asciiHeader ? stripOuterBrackets(mapBlock.asciiHeader) : undefined,
                          '【当前】 ［已去过］',
                          'overlay-ascii-grid-box',
                        )}
                        <div className="section-label">相邻地点（{quickRoom.nodeName}）</div>
                        <div className="row-wrap">
                          {quickRoom.exits.map((ex, idx) =>
                            cb(
                              <>
                                <span className="compass-dir-tag">{COMPASS_DIR_LABELS[ex.dir] ?? ex.dir}·</span>
                                {ex.label}
                              </>,
                              () => send({ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir }),
                              `map-exit-${ex.targetNodeId}`,
                              !ex.enabled,
                              false,
                              'compass-btn',
                              undefined,
                              `${ex.dir}_${ex.targetNodeId}_${idx}`,
                            ),
                          )}
                        </div>
                      </>
                    );
                  })()
                ) : (
                  <div data-testid="world-region-list">
                    <div className="section-label">江湖区域</div>
                    {registry.regions.map((region) => {
                      const sids = new Set<string>();
                      let visited = 0;
                      for (const n of region.nodes) {
                        if (visitedSet.has(n.id)) visited += 1;
                        for (const id of n.npcs) {
                          const sid = registry.getNpc(id)?.sect_id;
                          if (sid && sid !== registry.naming.unaffiliated_sect_id) sids.add(sid);
                        }
                      }
                      const sects = registry.sectsMeta.filter((m) => sids.has(m.id)).map((m) => m.name);
                      return (
                        <div key={region.region_id} className="fly-anchor-row" data-testid={`world-region-${region.region_id}`}>
                          <div>
                            <div>
                              <strong>{region.region_name}</strong>
                              {currentRegion?.region_id === region.region_id ? <span className="span-accent dim-sm"> · 当前在此</span> : null}
                            </div>
                            {sects.length > 0 ? dv('dim-sm', `门派：${sects.join('、')}`) : null}
                          </div>
                          <span className="meta-sm nowrap">
                            已去过 {visited}/{region.nodes.length} 处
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
                              {a.isCurrent ? '当前所在' : a.enabled ? reqNote : (a.disabledReason ?? reqNote)}
                            </div>
                          </div>
                          {pb(
                            a.isCurrent ? '当前所在' : '前往',
                            () => send({ type: 'FLY_TO_ANCHOR', anchorId: a.anchorId }),
                            `fly-anchor-${a.anchorId}`,
                            !a.enabled,
                          )}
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
            const replays = combatReplays.filter((r) => r.rounds.length > 0);
            const activeRumors = state.rumors.filter((r) => r.status !== 'resolved');
            const resolvedRumors = state.rumors.filter((r) => r.status === 'resolved');
            const steleCount = state.keyCollectibles.filter((id) => id.includes('stele')).length;
            const knowsSixSteles =
              steleCount > 0 || state.rumors.some((r) => r.text.includes('玄岳古碑'));
            const bounty = state.activeBounty ?? null;
            const bountyIssuerName = bounty
              ? (registry.getNpc(bounty.issuerNpcId)?.name ?? bounty.issuerNpcId)
              : '';
            const bountyTargetRegion = bounty
              ? registry.getRegionForNode(bounty.targetNodeId)?.region_name
              : undefined;
            const completedEndings = state.completedEndings ?? [];

            return (
              <>
                <div className="row-between">
                  <span className="sub-note">已访 {state.visitedNodeIds.length} 处</span>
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
                      {ib('放弃悬赏', () => setPendingConfirm({ kind: 'bounty' }), 'journal-abandon-bounty-btn', 'span-damage meta-sm')}
                    </div>
                    <div className="sub-note">
                      出没地点：{bountyTargetRegion ? `${bountyTargetRegion}·` : ''}
                      {bounty.targetNodeName} ·{' '}
                      {bounty.status === 'completed'
                        ? `已击败，回【${bountyIssuerName}】领赏`
                        : '追缉中'}
                    </div>
                    <div className="dim-sm">
                      奖励：银两 {bounty.rewardGold} 两 · 实战经验 {bounty.rewardExp} · 潜能 {bounty.rewardPot}
                    </div>
                    {pendingConfirm?.kind === 'bounty'
                      ? confirmBox(
                          'abandon-bounty',
                          `确认放弃对【${bounty.targetName}】的悬赏？（${bounty.status === 'completed' ? '已击败，放弃将失奖励！' : '无惩罚，可重接'}）`,
                          '继续追缉',
                          '确认放弃',
                          () => send({ type: 'ABANDON_BOUNTY' }),
                        )
                      : null}
                  </div>
                ) : null}

                {completedEndings.length > 0 ? (
                  <div data-testid="journal-endings-section">
                    <div className="section-label">已达成终局</div>
                    <div className="row-wrap">
                      {completedEndings.map((eid) =>
                        pb(`重温 · ${selectEndingSummary(state, eid, registry).title}`, () => s.openEndingSummary?.(eid), `journal-ending-${eid}`, false, false, undefined, undefined, eid),
                      )}
                    </div>
                  </div>
                ) : null}

                <div className="section-label">江湖传闻</div>
                {state.rumors.length === 0 ? (
                  <div className="dim-note">暂无传闻，可查景物或与镇民交谈。</div>
                ) : (
                  <>
                    {activeRumors.length > 0 ? (
                      <div className="soft-card" data-testid="journal-active-rumors">
                        {activeRumors.map((r) => <div key={r.id}>{r.text}</div>)}
                      </div>
                    ) : (
                      <div className="dim-note">无进行中传闻。</div>
                    )}
                    {resolvedRumors.length > 0 ? (
                      <div>
                        {ib(
                          `${showResolvedRumors ? '收起' : '展开'}已完成传闻（${resolvedRumors.length}）`,
                          () => setShowResolvedRumors((v) => !v),
                          'journal-toggle-resolved-rumors',
                          'dim-sm',
                        )}
                        {showResolvedRumors ? (
                          <div className="soft-card" data-testid="journal-resolved-rumors">
                            {resolvedRumors.map((r) => <div key={r.id} className="dim-sm">{r.text}（已完成）</div>)}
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
                      {replays.map((rep) =>
                        pb(`对阵${rep.enemyName}（${rep.rounds.length}合）`, () => s.openReplay(rep.battleId), `journal-replay-${rep.battleId}`, false, false, undefined, undefined, rep.battleId),
                      )}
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
            if (!endingVm) return dv('dim-note', '暂无终局记录。');
            return (
              <>
                {dv(
                  'ending-scroll-banner',
                  <>
                    {dv('ending-scroll-title', endingVm.title, 'ending-title')}
                    {dv('sub-note', endingVm.summary, 'ending-summary')}
                  </>,
                )}

                {dv(
                  'ending-epitaph-card',
                  <>
                    {dv('dim-sm', '江湖评语')}
                    {dv('ending-epitaph-title', `【${endingVm.epitaphTitle}】`, 'ending-epitaph-title')}
                    {dv('sub-note', endingVm.epitaphDesc, 'ending-epitaph-desc')}
                  </>,
                )}

                {dv('section-label', '一生履历')}
                {dv(
                  'soft-card',
                  <>
                    <div>
                      <strong>{charVm.name}</strong> · {endingVm.ageDisplayText}
                    </div>
                    {dv(
                      'sub-note',
                      `武学境界：${endingVm.realmName} · 门派：${endingVm.sectName}${endingVm.teacherName ? `（师从${endingVm.teacherName}）` : ''}`,
                    )}
                    {dv('sub-note', `道德：${endingVm.morals}（${endingVm.moralsLabel}） · 实战经验：${charVm.exp}`)}
                    {endingVm.customWeaponName ? dv('sub-note', `本命神兵：${endingVm.customWeaponName}`) : null}
                    {dv('dim-sm', `足迹：${endingVm.visitedCount} 处地点 · 完成悬赏：${endingVm.bountiesCompleted} 次`)}
                  </>,
                )}

                <div className="ending-actions-row">
                  <button
                    type="button"
                    className="primary-ink-btn"
                    data-testid="ending-continue-btn"
                    onClick={onClose}
                  >
                    继续游历江湖
                  </button>
                  {pb('再开一局', () => setPendingConfirm({ kind: 'restart' }), 'ending-restart-btn')}
                </div>

                {pendingConfirm?.kind === 'restart'
                  ? confirmBox(
                      'ending-restart-confirm',
                      '返回创角开新局？（当前进度已存，随时可读档）',
                      '留在此局',
                      '确认重开',
                      s.returnToCreateScreen,
                    )
                  : null}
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
            const st = slot.status;
            return (
              <div key={slot.slotId} className="soft-card row-between">
                <div>
                  <strong>{slot.slotLabel}</strong>
                  <div className="sub-note">
                    {st === 'empty' ? (
                      <span className="dim-note">空</span>
                    ) : st === 'ok' ? (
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
                  {st === 'ok' ? ib('读取', () => noticeOf(s.loadFromSlot(slot.slotId)), `load-slot-${slot.slotId}`) : null}
                  {!isAuto && st === 'empty' ? ib('保存', () => noticeOf(s.saveToManualSlot(slot.slotId)), `save-slot-${slot.slotId}`) : null}
                  {!isAuto && st !== 'empty'
                    ? ib(
                        st === 'future_locked' ? '需更新后读取' : '覆盖',
                        () => setPendingConfirm({ kind: 'overwrite', slot }),
                        `overwrite-slot-${slot.slotId}`,
                        'span-damage',
                        st === 'future_locked',
                      )
                    : null}
                </div>
              </div>
            );
          })}

          {pendingConfirm?.kind === 'overwrite'
            ? confirmBox(
                'overwrite-slot',
                `原${pendingConfirm.slot.slotLabel}将被覆盖，请核对：`,
                '保留原存档',
                '确认覆盖',
                () => noticeOf(s.saveToManualSlot(pendingConfirm.slot.slotId)),
                [
                  `原：${pendingConfirm.slot.playerName ?? '未知'} · ${pendingConfirm.slot.realmName ?? ''}`,
                  `新：${charVm.name} · ${charVm.realmName}`,
                ],
              )
            : null}

          <div className="section-label">跨设备备份</div>
          <div className="row-wrap">
            {ib(
              '复制存档码',
              async () => {
                const code = s.exportCurrentWxm1();
                if (!code) return;
                setExportedCode(code);
                let copied = false;
                try {
                  if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(code);
                    copied = true;
                  }
                } catch {
                  /* ignore */
                }
                setLocalNotice(`已${copied ? '复制' : '生成'}存档码（${code.length} 字）${copied ? '。' : '，请长按复制。'}`);
              },
              'export-wxm1-btn',
            )}
            {ib(
              '导出存档文件',
              () => {
                const json = s.exportCurrentJson('manual_export');
                if (json) {
                  triggerJsonDownload(`wuxia-${charVm.name}.json`, json);
                  setLocalNotice('已导出存档。');
                }
              },
              'export-json-btn',
            )}
            {ib(showImportPanel ? '收起导入' : '导入存档', () => setShowImportPanel((v) => !v), 'toggle-import-panel-btn')}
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
                      noticeOf(s.importFromJson(await file.text()));
                      e.target.value = '';
                    }}
                  />
                </label>
                {ib('读取存档', () => noticeOf(s.importFromWxm1(pasteCodeInput)), 'wxm1-import-submit-btn')}
              </div>
            </div>
          ) : null}

          <div className="item-row">
            {ib('返回首页（可开新档）', s.returnToCreateScreen, 'return-create-screen-btn', 'sub-note')}
          </div>
        </div>
      ) : null}
    </section>
  );
}
