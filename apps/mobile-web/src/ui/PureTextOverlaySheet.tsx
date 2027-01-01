import type { SkillDef, WeaponType } from '@wuxia/content-schema';
import {
  derivePlayerStats,
  formatCompactNumber,
  formatShichen,
  resolveCombatNpc,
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
import { reloadForAppUpdate } from '../platform/updateCheck.js';
import {
  buildLiveResources,
  formatIdleRateSummary,
  type GameStoreState,
  type InstantBatchInput,
  type OverlayTab,
} from '../store/gameStore.js';
import { SUB_TABS_UNDER_MORE } from './AppViewportShell.js';
import { renderAsciiGrid } from './AsciiGridBox.js';
import {
  BATCH_GRANULARITY_OPTIONS,
  COMPASS_DIR_LABELS,
  LEARN_GRANULARITY_OPTIONS,
  WEAPON_TYPE_LABELS,
} from './ContextQuickTextRow.js';
import { bd, bn, cb, dm, dv, dvk, dvkt, dvt, fr, ib, ir, mkOpts, pb, rb, rw, sb, sc, seg, sl, sn, snt } from './CyclingTextControl.js';
import { COMBAT_SPEED_OPTIONS } from './PureTextStatusHeader.js';
import { renderTextBlock } from './TextBlockView.js';
import { realmIndexToTierGroup } from './TextSpanButton.js';
import { renderDirectConfirm, stripOuterBrackets } from './TwoStepConfirmPrompt.js';
import {
  VersionUpdateBar,
  WuxiaGuideBody,
  Wxm1ImportBox,
  formatSlotConfirmText,
  formatSlotSummaryLine,
} from './VersionUpdateBar.js';

export interface PureTextOverlaySheetProps {
  s: GameStoreState;
  tab: OverlayTab;
  state: GameState;
  isCombatDisplayActive: boolean;
  idle?: PendingIdlePreview | null;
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

const fcn = formatCompactNumber;

const THEME_OPTIONS = mkOpts<ThemeId>([['宣纸', 'paper'], ['夜墨', 'night'], ['古屏', 'terminal']]);
const FONT_SIZE_OPTIONS = mkOpts<BodyFontSizePx>([['小', 15], ['中', 17], ['大', 19], ['特大', 21]]);

const SLOT_CAT_LABELS: Record<string, string> = Object.fromEntries([...SKILL_SLOTS, ['knowledge', '学识']]);

function fmtStat(label: string, dVal: number, iVal: number) {
  return sn('nowrap', `${label} ${dVal}${dVal === iVal ? '' : `（基础${iVal}）`}`);
}

function shortenSkillBlockReason(r: string): string {
  if (r.startsWith('已满级')) return '已满级';
  if (r === '潜能不足') return '缺潜能';
  if (r.startsWith('已达师父传授上限')) return '师父已倾囊';
  const m = /(?:实战)?经验需?\s*≥\s*(\d+)|学费需\s*(\d+)\s*两/.exec(r);
  if (m?.[1]) return `需经验 ${fcn(Number(m[1]))}`;
  if (m?.[2]) return `需${fcn(Number(m[2]))}两`;
  const ch = Array.from(r);
  return ch.length > 10 ? `${ch.slice(0, 9).join('')}…` : r;
}

function fmtTeacherShort(h?: SkillTeacherHint, fb = '找师父学'): string {
  return !h ? fb : h.blockedReason ? shortenSkillBlockReason(h.blockedReason) : `找${h.nodeName}·${h.npcName}`;
}

function getSkillCategoryTag(def: SkillDef | undefined, slotCategory: string): string {
  if (slotCategory === 'weapon') {
    const w = def?.weapon_type ? WEAPON_TYPE_LABELS[def.weapon_type] : undefined;
    return w ? (w.length > 1 ? w : `${w}法`) : '兵刃';
  }
  return SLOT_CAT_LABELS[slotCategory] ?? '武学';
}

type OverlayPendingConfirm =
  | null
  | readonly [0, ManualStudyActionVM]
  | readonly [1, string, string]
  | readonly [2]
  | readonly [3]
  | readonly [4, SlotSummary]
  | readonly [5, SlotSummary];

export function PureTextOverlaySheet({
  s,
  tab,
  state,
  isCombatDisplayActive,
  idle = null,
  onReloadApp = reloadForAppUpdate,
}: PureTextOverlaySheetProps): React.JSX.Element {
  const { registry, prefs, slotSummaries, combatReplays, setActiveOverlay: onSelectOverlayTab, batchGranularity, setBatchGranularity } = s;
  const oshRef = useRef<HTMLElement | null>(null);
  const onClose = () => onSelectOverlayTab(null);
  const [mapScope, setMapScope] = useState<'region' | 'world'>('region');
  const [showResolvedRumors, setShowResolvedRumors] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<OverlayPendingConfirm>(null);
  const [exportedCode, setExportedCode] = useState<string | null>(null);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const send: typeof s.dispatchCommand = (cmd, opts) => {
    setLocalNotice(null);
    s.dispatchCommand(cmd, opts);
  };

  useEffect(() => {
    if (oshRef.current) oshRef.current.scrollTop = 0;
    setPendingConfirm(null);
    setLocalNotice(null);
    setExportedCode(null);
    setShowImportPanel(false);
  }, [tab]);

  const p = state.player;
  const clrConfirm = () => setPendingConfirm(null);
  const confirmBox = (pfx: string, spec: readonly [string, string, string], onOk: () => void, details?: readonly string[]) =>
    renderDirectConfirm(pfx, spec, clrConfirm, () => { clrConfirm(); onOk(); }, details);
  const charVm = selectCharacterTextSheet(state, registry);
  const locationText = registry.getNode(state.currentNodeId)?.name ?? state.currentNodeId;
  const { pot: displayPot, overrides: liveOverrides } = buildLiveResources(p, idle);

  const targetReplay =
    (s.selectedReplayBattleId ? combatReplays.find((r) => r.battleId === s.selectedReplayBattleId) : undefined) ??
    combatReplays[0];
  const replayEnemyName =
    targetReplay?.enemyName ??
    (state.activeCombat ? resolveCombatNpc(state, state.activeCombat.enemyId, registry)?.name : undefined);
  const headerTitle =
    tab === 'replay'
      ? replayEnemyName
        ? `战报回放 · 对阵${replayEnemyName}`
        : '战报回放'
      : TAB_TITLES[tab];

  const feedbackMessage = localNotice ?? s.overlayFeedback ?? s.noticeBanner;
  const noticeOf = (pr: Promise<{ message: string }>) => {
    void pr.then((r) => setLocalNotice(r.message));
  };
  const runBatch = (plan: InstantBatchInput) => {
    setLocalNotice(null);
    s.runInstantBatch(plan);
  };
  const setPref = (patch: Partial<UiPreferences>) => s.updatePreferences(patch, { debounceSave: true });

  const equipItem = (itemId: string) => send({ type: 'EQUIP_ITEM', itemId });
  const equipSkill = (slot: SkillSlotKey, skillId: string | null) => send({ type: 'EQUIP_SKILL', slot, skillId });

  const renderBody = (): React.ReactNode => {
    if (tab === 'replay') {
      return dvt(
        '',
        'combat-replay-body',
        !targetReplay || targetReplay.rounds.length === 0
          ? dvt('dn', 'combat-replay-empty', isCombatDisplayActive ? '出招后记录。' : '暂无战报。')
          : [...targetReplay.rounds].reverse().map((r) =>
              dvkt(
                'soft-card',
                `rep_${targetReplay.battleId}_r${r.round}`,
                `replay-round-${r.round}`,
                dv('ms span-emphasis gb', `── 第 ${r.round} 合${r.note ? `（${r.note}）` : ''} ──`),
                r.blocks.map((blk) => renderTextBlock(blk, false, false, false, true, state, () => {})),
              ),
            ),
      );
    }

    if (tab === 'more') {
      const activeRumorCount = state.rumors.filter((r) => r.status !== 'resolved').length;
      const endCount = state.completedEndings?.length ?? 0;
      const navEntries: ReadonlyArray<readonly [OverlayTab, string]> = [
        ['help', '属性 · 基本功 · 打坐 · 加力 · 战斗速查'],
        ['map', `${locationText} · 已去过 ${state.visitedNodeIds.length} 处`],
        [
          'journal',
          state.activeBounty
            ? `悬赏：${state.activeBounty.targetName}`
            : [endCount > 0 ? `已通${endCount}结局` : '', activeRumorCount > 0 ? `传闻${activeRumorCount}条` : ''].filter(Boolean).join(' · ') || '悬赏 · 传闻',
        ],
        ['settings', `本地${slotSummaries.filter((sl) => sl.status === 'ok').length}份 · 导入导出`],
      ];
      return fr(
        <VersionUpdateBar tid="more-version-card" ic={isCombatDisplayActive || Boolean(state.activeCombat)} onRl={onReloadApp} />,
        navEntries.map(([to, meta]) =>
          bn('more-nav-item', fr(sn('mr-tt', TAB_TITLES[to]), sn('mr-mt', meta)), () => onSelectOverlayTab(to), `more-open-${to}`, { k: to, c: to === 'help' ? 'gd-m' : undefined }),
        ),
        sl('常用设置'),
        dv(
          'soft-card pf-cd',
          (
            [
              ['配色', THEME_OPTIONS, prefs.theme, (theme: ThemeId) => setPref({ theme }), 'pref-theme'],
              ['字号', FONT_SIZE_OPTIONS, prefs.fontSizeBody, (fontSizeBody: BodyFontSizePx) => setPref({ fontSizeBody }), 'pref-fontsize'],
              ['战斗速度', COMBAT_SPEED_OPTIONS, prefs.combatSpeed, (combatSpeed: CombatPlaybackSpeed) => setPref({ combatSpeed }), 'pref-speed'],
            ] as const
          ).map(([lb, opts, cur, onSel, pfx]) =>
            dvk('psr', pfx, sn('sn', lb), seg(opts as readonly { label: string; value: string | number }[], cur, onSel as (v: string | number) => void, pfx, lb)),
          ),
        ),
        pb('切换角色（返回登录页）', () => void s.returnToCreateScreen(), 'more-switch-character-btn', { c: 'mr-sw' }),
      );
    }

    if (tab === 'help') return <WuxiaGuideBody />;

    if (tab === 'character') {
      const restVm = selectRestMenuPreview(state, registry);
      const { derived: d, innate: inn } = charVm;
      const sg = (n: number | undefined, lb: string) => (n ? ` · ${lb} ${n > 0 ? `+${n}` : n}` : '');
      return fr(
        sc(
          rb(bd(charVm.name), sn('sn nowrap', `${charVm.sectName}${charVm.teacherName ? ` · 师从${charVm.teacherName}` : ''}`)),
          dvt('sn', 'char-age-line', `${charVm.genderLabel} · ${charVm.ageDisplayText} · ${charVm.faceLabel} · ${formatShichen(state.virtualTimeSec)}`),
          dv(
            '',
            '境界 ',
            sn(`realm-tier-${realmIndexToTierGroup(charVm.realmIndex)}`, charVm.realmName),
            ' ',
            snt(
              'sn',
              'char-realm-next',
              charVm.nextRealmName
                ? charVm.realmScore !== undefined && charVm.nextRealmMinScore != null
                  ? `· 下一阶 ${charVm.nextRealmName}（修为 ${charVm.realmScore}/${charVm.nextRealmMinScore}）`
                  : `· 下一阶 ${charVm.nextRealmName}`
                : '· 最高境界',
            ),
          ),
        ),
        sl('状态'),
        sc(
          dv(
            '',
            `气血 ${charVm.hp} / ${charVm.maxhp}`,
            charVm.maxhp < charVm.fullHp
              ? fr(' ', sn('span-damage', `内伤（满血上限 ${charVm.fullHp}）`), ' ', restVm.heal.enabled ? ib('运功疗伤', () => send({ type: 'HEAL_INJURY' })) : sn('ds', `（${restVm.heal.disabledReason}）`))
              : null,
          ),
          charVm.maxfp > 0 || charVm.fullFp > 0
            ? dv('', `内力 ${charVm.fp} / ${charVm.maxfp}${p.fpPlus > 0 ? `（加力 +${p.fpPlus}）` : ''}`)
            : null,
          dvt('ds', 'char-idle-rate-line', formatIdleRateSummary(restVm.idleRates, registry.balance.clock)),
        ),
        sl('角色属性'),
        sc(
          rw(fmtStat('臂力', d.str, inn.str), sn('ds', '·'), fmtStat('敏捷', d.agi, inn.agi)),
          rw(fmtStat('悟性', d.int, inn.int), sn('ds', '·'), fmtStat('根骨', d.bon, inn.bon)),
          dvt('sn', 'char-gear-bonus-line', `装备加成：攻击 ${d.atk} · 防御 ${d.pdef}${sg(d.hit, '命中')}${sg(d.eva, '闪避')}`),
          dvt('sn', 'char-morals-line', `道德 ${charVm.morals}（${charVm.moralsLabel}${charVm.moralsHint ? ` · ${charVm.moralsHint}` : ''}）`),
          dm('侠义：≥128正道悬赏 / <128暗榜'),
          charVm.sectPassives?.length ? dvt('span-heal ds', 'char-sect-passives', `门派被动：${charVm.sectPassives.join(' · ')}`) : null,
        ),
      );
    }

    if (tab === 'skills') {
      const derived = derivePlayerStats(p, registry);
      const allSkills = selectSkillsTextList(state, registry, liveOverrides);
      const sectSkills: SkillTextItem[] = [];
      const basicSkills: SkillTextItem[] = [];
      const knowledgeSkills: SkillTextItem[] = [];
      for (const sk of allSkills) (sk.slotCategory === 'knowledge' ? knowledgeSkills : sk.isBasic ? basicSkills : sectSkills).push(sk);
      const roomTeacher = selectRoomQuickSummary(state, registry).npcs.find((n) => !n.killed && n.roleGroup === 'teacher');
      const teacherSheet = roomTeacher ? selectNpcTextSheet(state, roomTeacher.npcId, registry, liveOverrides) : null;
      const teachList = teacherSheet?.teachableSkills ?? [];
      const unlearnedOk = teachList.filter((t) => t.canLearn && t.currentLevel === 0).length;
      const teacherNode =
        roomTeacher && teachList.length > 0
          ? unlearnedOk > 0
            ? ib(`去向【${roomTeacher.name}】学武（可学 ${unlearnedOk} 门）→`, () => s.openNpcFromDialogue(roomTeacher.npcId, 'learn'), 'skills-goto-teacher-btn')
            : !teachList.some((t) => t.canLearn)
              ? dvt(
                  'ds',
                  'skills-teacher-blocked-note',
                  `【${roomTeacher.name}】暂无可直学武功：${
                    displayPot < 1 && teachList.some((t) => t.blockedBy === 'potential')
                      ? '潜能不足'
                      : teacherSheet?.blockedByExpMinReq != null
                        ? `需经验 ${fcn(teacherSheet.blockedByExpMinReq)}`
                        : (teachList.find((t) => t.disabledReason)?.disabledReason ?? '未达条件')
                  }`,
                )
              : null
          : null;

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
          ? ib(`装备${best.name}`, () => equipItem(best!.id), `${pfx}-equip-${best.id}`, { c: 'nowrap' })
          : ib('去行囊', () => onSelectOverlayTab('inventory'), `${pfx}-goto-inventory`, { c: 'nowrap' });
      };

      const renderLearnBtn = (sk: SkillTextItem) =>
        ib('请教', () => runBatch({ kind: 'learn', npcId: sk.teacherHint!.npcId, skillId: sk.skillId }), `inline-learn-${sk.skillId}`, { c: 'nowrap' });

      const injuryNote = p.maxhp < derived.fullHp ? dv('span-damage ms', '身负内伤：吃金创药、客栈休息或运功疗伤。') : null;
      if (!allSkills.length) return dv('dn', dv('', '尚未学武，去武馆找师父。'), teacherNode, injuryNote);

      const eq = p.equippedSkills;
      const equippedSlotRows = SKILL_SLOTS.filter(([slot]) => Boolean(eq[slot]));
      const parryCapableCount = sectSkills.filter((sk) => sk.slotCategory === 'weapon' || sk.slotCategory === 'unarmed').length;

      return fr(
        !sectSkills.some((sk) => sk.level >= 1)
          ? dvt('soft-card sn', 'skills-basic-only-note', '当前均以基本功应敌；学门派武功或内功后可装配')
          : fr(
              rb(sn('sc-l', '上场配招'), ib('自动配招', () => send({ type: 'AUTO_EQUIP_BEST' }), 'skills-auto-equip-btn')),
              equippedSlotRows.length > 0
                ? dvt(
                    'soft-card pf-cd',
                    'equipped-skill-slots',
                    equippedSlotRows.map(([slot, label]) => {
                      const eqId = eq[slot]!;
                      const eqDef = registry.getSkill(eqId);
                      const slotInfo = derived.slots[slot];
                      const isW = slot === 'weapon' && slotInfo.degraded;
                      return dvkt(
                        'cl-row',
                        slot,
                        `skill-slot-row-${slot}`,
                        dv(
                          'sh-inf',
                          rb(dv('', sn('sn', `${label} `), bd(eqDef?.name ?? eqId), ` ${p.skills[eqId]?.level ?? 0}级`), ib('卸下', () => equipSkill(slot, null))),
                          slotInfo.degraded
                            ? rb(
                                <span className="span-damage ds" title={slotInfo.mismatchWarning}>
                                  {isW ? `未生效：${derived.hasWeapon ? '兵刃不配套' : '缺配套兵刃'}` : slot === 'parry' ? '未配妥：暂按基本招架' : '未生效：槽位不配套'}
                                </span>,
                                isW ? renderWeaponBtn(eqDef?.weapon_type, 'skill-slot') : null,
                              )
                            : null,
                        ),
                      );
                    }),
                    equippedSlotRows.length < SKILL_SLOTS.length ? dvt('cl-row ds', 'skills-empty-slots-summary', '其余槽位暂按基本功应敌') : null,
                  )
                : dv('soft-card ds', '未配门派招式，当前暂按基本功应敌'),
            ),
        rb(
          snt('sc-l', 'skills-list-header', `已学武功（${allSkills.length}）`),
          allSkills.some((sk) => sk.canPractice || sk.canStudyPot || Boolean(sk.teacherHint?.canLearnNow))
            ? seg(BATCH_GRANULARITY_OPTIONS, batchGranularity, setBatchGranularity, 'skills-batch', '练功方式', true, 'skills-batch-toggle')
            : null,
        ),
        teacherNode,
        sectSkills.length > 0
          ? fr(
              sl('门派武功'),
              sectSkills.map((sk) => {
                const def = registry.getSkill(sk.skillId);
                const slot = sk.slotCategory as SkillSlotKey;
                const isEq = eq[slot] === sk.skillId;
                const isParry = eq.parry === sk.skillId;
                const showParry = (slot === 'weapon' || slot === 'unarmed') && parryCapableCount >= 2 && !isParry;
                const forceNote = sk.slotCategory === 'force' ? '装后可在「休整」免费打坐涨内力' : '';
                const canPot = !sk.hardBlockedReason && sk.allowPractice && !sk.canPractice && sk.canStudyPot;
                const canLearn = Boolean(sk.teacherHint?.canLearnNow);
                const isCapBlk = Boolean(sk.allowPractice && sk.hardBlockedReason?.startsWith('已追平'));

                return dvk(
                  'soft-card',
                  sk.skillId,
                  rb(
                    dv('', bd(sk.name), ` ${sk.level}级 `, sn('ds nowrap', `[${getSkillCategoryTag(def, sk.slotCategory)}]`), isEq || isParry ? fr(' ', sn('span-heal ds nowrap', '[已装配]')) : null),
                    sn('ms nowrap', `进度 ${sk.progress}/${sk.nextThreshold}`),
                  ),
                  sk.actives?.length
                    ? dvt(
                        'ds',
                        `skill-actives-line-${sk.skillId}`,
                        `绝招：${sk.actives.map((a) => `${a.name}（${a.unlocked ? (a.fpCost ? `耗${a.fpCost}内` : '不耗内') : `${a.unlockLevel}级解锁`} · 装配即上场）`).join(' / ')}`,
                      )
                    : null,
                  !isEq || showParry
                    ? rw(
                        !isEq
                          ? ib(
                              '装配',
                              () => {
                                equipSkill(slot, sk.skillId);
                                if (
                                  (slot === 'weapon' ? derived.hasWeapon && def?.weapon_type === derived.weaponType : slot === 'unarmed' && !derived.hasWeapon) &&
                                  (!eq.parry || (eq.parry !== sk.skillId && (registry.getSkill(eq.parry)?.parry_requires_matching_attack || derived.slots.parry.degraded)))
                                ) {
                                  equipSkill('parry', sk.skillId);
                                }
                              },
                              `equip-skill-${sk.skillId}`,
                            )
                          : null,
                        showParry ? ib('设为招架', () => equipSkill('parry', sk.skillId), `equip-parry-${sk.skillId}`) : null,
                      )
                    : null,
                  dv(
                    'sk-a',
                    sk.hardBlockedReason
                      ? dvt(
                          'ds sh-inf',
                          `skill-hard-blocked-${sk.skillId}`,
                          `${isCapBlk ? '自练：' : ''}${sk.hardBlockedReason}${
                            isCapBlk && !canLearn && sk.teacherHint
                              ? ` · 请教：${fmtTeacherShort(sk.teacherHint)}`
                              : !sk.allowPractice && forceNote
                                ? ` · ${forceNote}`
                                : ''
                          }`,
                        )
                      : sk.allowPractice
                        ? sk.canPractice
                          ? ib('免费自练', () => runBatch({ kind: 'practice', skillId: sk.skillId }), `practice-skill-${sk.skillId}`)
                          : rw(
                              snt('ds', `practice-reason-${sk.skillId}`, `免费自练：${sk.practiceBlockedReason}`),
                              slot === 'weapon' && sk.weaponType && (!derived.hasWeapon || derived.weaponType !== sk.weaponType) ? renderWeaponBtn(sk.weaponType, `sect-${sk.skillId}`) : null,
                            )
                        : sn(
                            'ds sh-inf',
                            canLearn
                              ? forceNote || '师父在场可请教'
                              : `${fmtTeacherShort(sk.teacherHint, '需找师父学')}${forceNote ? ` · ${forceNote}` : ''}`,
                          ),
                    canPot || canLearn
                      ? ir(
                          canPot ? ib('耗潜能练', () => runBatch({ kind: 'study_pot', skillId: sk.skillId }), `study-pot-skill-${sk.skillId}`, { c: 'sn nowrap' }) : null,
                          canLearn ? renderLearnBtn(sk) : null,
                        )
                      : null,
                  ),
                );
              }),
            )
          : null,
        (
          [
            ['基本功 · 半数加威力 · 定自练上限', basicSkills, 'skills-basic-group-card', 'basic-skill-row'],
            ['学识与被动', knowledgeSkills, 'skills-knowledge-group-card', 'knowledge-skill-row'],
          ] as const
        ).map(([title, list, gid, rpfx]) =>
          list.length > 0
            ? dvk(
                '',
                gid,
                sl(title),
                dvt(
                  'soft-card pf-cd',
                  gid,
                  list.map((sk) => {
                    const canLearn = Boolean(sk.teacherHint?.canLearnNow && !sk.hardBlockedReason);
                    const rawReason = sk.hardBlockedReason ?? sk.teacherHint?.blockedReason;
                    const shortTag = sk.hardBlockedReason ? shortenSkillBlockReason(sk.hardBlockedReason) : fmtTeacherShort(sk.teacherHint);
                    const isLong = !canLearn && (Array.from(shortTag).length > 7 || shortTag.endsWith('…'));
                    return dvkt(
                      'cl-row',
                      sk.skillId,
                      `${rpfx}-${sk.skillId}`,
                      dv(
                        'sh-inf',
                        dv('', bd(sk.name), ` ${sk.level}级 `, sn('ds nowrap', `· 进度 ${sk.progress}/${sk.nextThreshold}`)),
                        isLong ? dm(rawReason ?? shortTag) : null,
                      ),
                      canLearn ? renderLearnBtn(sk) : isLong ? null : <span className="ds nowrap" title={rawReason}>{shortTag}</span>,
                    );
                  }),
                ),
              )
            : null,
        ),
        injuryNote,
      );
    }

    if (tab === 'inventory') {
      const { overflowStash, equippedEntries = [], items, usedSlots, capacity, keyCollectibles } = selectInventoryTextList(state, registry, liveOverrides);
      const hasManuals = items.some((it) => (it.manualActions?.length ?? 0) > 0);
      const studyManual = (m: ManualStudyActionVM) =>
        send({
          type: 'STUDY_MANUAL',
          itemId: m.itemId,
          ...(m.skillId ? { skillId: m.skillId } : {}),
          mode: batchGranularity === 'one_step' ? 'one_step' : 'until_stop',
        });

      return fr(
        overflowStash.length > 0
          ? dvt(
              'soft-card',
              'inv-overflow-section',
              rb(bd(`临时存放（${overflowStash.length}）`), ib('全部领回', () => send({ type: 'CLAIM_OVERFLOW' }))),
              sb(overflowStash.map((ov) => `${ov.name} ×${ov.quantity}`).join('、')),
            )
          : null,
        equippedEntries.length > 0
          ? fr(sl('已装备'), dv('soft-card rw', equippedEntries.map((eq) => pb(`${eq.label} · ${eq.name}（卸）`, () => equipItem(eq.itemId), undefined, { k: eq.slot }))))
          : null,
        rb(
          sn('sc-l', `背包物品（${usedSlots} / ${capacity}）`, hasManuals ? snt('ds', 'inventory-manual-pot-line', ` · 潜能 ${displayPot}`) : null),
          hasManuals ? seg(LEARN_GRANULARITY_OPTIONS, batchGranularity, setBatchGranularity, 'inventory-manual-granularity', '研读方式', true, 'inventory-manual-granularity-toggle') : null,
        ),
        items.length === 0
          ? dv('dn', '行囊空空。')
          : items.map((it) => {
              const reasons: Record<string, string[]> = {};
              for (const m of it.manualActions ?? []) {
                if (!m.canStudy && m.disabledReason) (reasons[m.disabledReason] ??= []).push(`《${m.skillName}》`);
              }
              return dvk(
                'soft-card',
                it.itemId,
                dv('', bd(it.name), it.quantity > 1 ? ` ×${it.quantity}` : '', it.equipped ? sn('ds', ' 已装备') : null),
                it.equipDiff?.length && !it.equipped
                  ? dvt(
                      'ms',
                      `equip-diff-${it.itemId}`,
                      '对比：',
                      it.equipDiff.map((t, i) => (
                        <span key={i} className={/-\d/.test(t) ? 'span-damage' : /\+\d/.test(t) ? 'span-heal' : undefined}>
                          {i > 0 ? ' ' : ''}{t}
                        </span>
                      )),
                    )
                  : null,
                it.equipStatsBrief ? dvt('ds', `equip-stats-${it.itemId}`, `属性：${it.equipStatsBrief}`) : null,
                it.effectBrief ? dvt('ds', `item-effect-${it.itemId}`, `效果：${it.effectBrief}`) : null,
                sb(it.desc),
                (it.equippable && !it.equipped) || it.usableOutOfCombat || (it.manualActions?.length ?? 0) > 0 || (it.droppable && !it.equipped)
                  ? rw(
                      it.equippable && !it.equipped ? ib('穿戴', () => equipItem(it.itemId), `equip-item-${it.itemId}`) : null,
                      it.usableOutOfCombat ? ib('使用', () => send({ type: 'USE_ITEM', itemId: it.itemId }), `use-item-${it.itemId}`) : null,
                      it.manualActions?.map((m) =>
                        ib(
                          `研读《${m.skillName}》${m.currentLevel}/${m.maxLevel}`,
                          () => (m.willJoinFreePractitioner ? setPendingConfirm([0, m]) : studyManual(m)),
                          `study-manual-${it.itemId}-${m.skillId}`,
                          { d: !m.canStudy, k: `${it.itemId}_${m.skillId}` },
                        ),
                      ),
                      it.droppable && !it.equipped ? ib('丢弃', () => setPendingConfirm([1, it.itemId, it.name]), `drop-item-${it.itemId}`, { c: 'span-damage' }) : null,
                    )
                  : null,
                Object.entries(reasons).map(([reason, names], idx) =>
                  dvk(
                    'ds',
                    `m_dis_${idx}`,
                    it.manualActions && names.length === it.manualActions.length && names.length > 1 ? `研读受阻：${reason}` : `研读${names.join('、')}：${reason}`,
                  ),
                ),
                pendingConfirm?.[0] === 1 && pendingConfirm[1] === it.itemId
                  ? confirmBox('drop-item-confirm', [`丢弃【${pendingConfirm[2]}】×1？（可去当铺换银）`, '保留', '确认丢弃'], () => send({ type: 'DROP_ITEM', itemId: pendingConfirm[1], count: 1 }))
                  : null,
                pendingConfirm?.[0] === 0 && pendingConfirm[1].itemId === it.itemId
                  ? confirmBox(
                      'study-manual-xiaoyao',
                      [`未拜师研读《${pendingConfirm[1].skillName}》将自立「逍遥散人」（日后仍可拜入六派），确认？`, '取消', '确认研读'],
                      () => studyManual(pendingConfirm[1]),
                    )
                  : null,
              );
            }),
        keyCollectibles.length > 0
          ? dvt('', 'inv-keys-section', sl('重要信物'), keyCollectibles.map((k) => dvk('soft-card', k.itemId, bd(k.name), sb(k.desc))))
          : null,
      );
    }

    if (tab === 'map') {
      const quickRoom = selectRoomQuickSummary(state, registry);
      const anchors = selectFlyAnchorsTextList(state, registry);
      const currentRegion = registry.getRegionForNode(state.currentNodeId);
      const visitedSet = new Set(state.visitedNodeIds);
      const mapBlock = mapScope === 'region' ? selectAsciiMap(state, registry, 'region') : null;
      return fr(
        ir(([['region', '当前区域'], ['world', '江湖总览']] as const).map(([sc, lb]) => cb(lb, () => setMapScope(sc), `map-scope-${sc}`, { a: mapScope === sc, k: sc }))),
        mapBlock
          ? fr(
              renderAsciiGrid(mapBlock.gridRows ?? [], mapBlock.asciiHeader ? stripOuterBrackets(mapBlock.asciiHeader) : undefined, '【当前】 ［已去过］', 'overlay-ascii-grid-box'),
              sl(`相邻地点（${quickRoom.nodeName}）`),
              rw(
                quickRoom.exits.map((ex, idx) =>
                  cb(
                    fr(sn('cp-d', `${COMPASS_DIR_LABELS[ex.dir] ?? ex.dir}·`), ex.label),
                    () => send({ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir }),
                    `map-exit-${ex.targetNodeId}`,
                    { d: !ex.enabled, t: ex.disabledReason, c: 'compass-btn', k: `${ex.dir}_${ex.targetNodeId}_${idx}` },
                  ),
                ),
              ),
            )
          : dvt(
              '',
              'world-region-list',
              sl('江湖区域'),
              registry.regions.map((region) => {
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
                return dvkt(
                  'fl-row',
                  region.region_id,
                  `world-region-${region.region_id}`,
                  dv(
                    '',
                    dv('', bd(region.region_name), currentRegion?.region_id === region.region_id ? sn('span-accent ds', ' · 当前在此') : null),
                    sects.length > 0 ? dm(`门派：${sects.join('、')}`) : null,
                  ),
                  sn('ms nowrap', `已去过 ${visited}/${region.nodes.length} 处`),
                );
              }),
            ),
        anchors.length > 0
          ? dvt(
              '',
              'fly-anchor-list',
              sl(`轻功速行（已去过 ${anchors.length} 处）`),
              anchors.map((a) => {
                const req = `需轻功 ${a.minDodgeEffLv} 级 · 耗 ${a.fpCost} 内力`;
                return dvk(
                  'fl-row',
                  a.anchorId,
                  dv('sh-inf', dv('', bd(a.label), a.regionName ? sn('ds', ` · ${a.regionName}`) : null), dm(a.isCurrent ? '当前所在' : a.enabled ? req : (a.disabledReason ?? req))),
                  pb(a.isCurrent ? '当前所在' : '前往', () => send({ type: 'FLY_TO_ANCHOR', anchorId: a.anchorId }), `fly-anchor-${a.anchorId}`, { d: !a.enabled }),
                );
              }),
            )
          : null,
      );
    }

    if (tab === 'journal') {
      const replays = combatReplays.filter((r) => r.rounds.length > 0);
      const activeRumors = state.rumors.filter((r) => r.status !== 'resolved');
      const resolvedRumors = state.rumors.filter((r) => r.status === 'resolved');
      const steleCount = state.keyCollectibles.filter((id) => id.includes('stele')).length;
      const bounty = state.activeBounty ?? null;
      const completedEndings = state.completedEndings ?? [];

      return fr(
        rb(sn('sn', `已访 ${state.visitedNodeIds.length} 处`), steleCount > 0 || state.rumors.some((r) => r.text.includes('玄岳古碑')) ? snt('ms span-emphasis', 'journal-steles-progress', `玄岳古碑 ${steleCount} / 6`) : null),
        bounty
          ? dvt(
              'soft-card gt',
              'journal-active-bounty-card',
              rb(
                bd(`${bounty.track === 'righteous' ? '官府通缉' : '暗榜悬赏'} · ${bounty.targetTitle} ${bounty.targetName}`),
                ib('放弃悬赏', () => setPendingConfirm([2]), 'journal-abandon-bounty-btn', { c: 'span-damage ms' }),
              ),
              sb(`地点：${registry.getRegionForNode(bounty.targetNodeId)?.region_name ? `${registry.getRegionForNode(bounty.targetNodeId)!.region_name}·` : ''}${bounty.targetNodeName} · ${bounty.status === 'completed' ? `已击败，回【${registry.getNpc(bounty.issuerNpcId)?.name ?? bounty.issuerNpcId}】领赏` : '追缉中'}`),
              dm(`奖励：银两 ${bounty.rewardGold} 两 · 实战经验 ${bounty.rewardExp} · 潜能 ${bounty.rewardPot}`),
              pendingConfirm?.[0] === 2
                ? confirmBox('abandon-bounty', [`放弃【${bounty.targetName}】悬赏？（${bounty.status === 'completed' ? '将失奖励！' : '可重接'}）`, '继续', '确认放弃'], () => send({ type: 'ABANDON_BOUNTY' }))
                : null,
            )
          : null,
        completedEndings.length > 0
          ? dvt(
              '',
              'journal-endings-section',
              sl('已达成终局'),
              rw(completedEndings.map((eid) => pb(`重温 · ${selectEndingSummary(state, eid, registry).title}`, () => s.openEndingSummary(eid), `journal-ending-${eid}`, { k: eid }))),
            )
          : null,
        sl('江湖传闻'),
        state.rumors.length === 0
          ? dv('dn', '暂无传闻。')
          : fr(
              activeRumors.length > 0 ? dvt('soft-card', 'journal-active-rumors', activeRumors.map((r) => dvk('', r.id, r.text))) : dv('dn', '无新传闻。'),
              resolvedRumors.length > 0
                ? dv(
                    '',
                    ib(`${showResolvedRumors ? '收起' : '展开'}已完成传闻（${resolvedRumors.length}）`, () => setShowResolvedRumors((v) => !v), 'journal-toggle-resolved-rumors', { c: 'ds' }),
                    showResolvedRumors ? dvt('soft-card', 'journal-resolved-rumors', resolvedRumors.map((r) => dvk('ds', r.id, `${r.text}（已完成）`))) : null,
                  )
                : null,
            ),
        replays.length > 0
          ? dvt(
              '',
              'journal-replays-section',
              sl('战报回放'),
              rw(replays.map((rep) => pb(`对阵${rep.enemyName}（${rep.rounds.length}合）`, () => s.openReplay(rep.battleId), `journal-replay-${rep.battleId}`, { k: rep.battleId }))),
            )
          : null,
      );
    }

    if (tab === 'ending') {
      const evm = s.activeEnding ?? (state.completedEndings?.length ? selectEndingSummary(state, state.completedEndings[state.completedEndings.length - 1]!, registry) : null);
      return dvt(
        '',
        'ending-scroll-body',
        !evm
          ? dv('dn', '暂无终局记录。')
          : fr(
              dv('ed-bn', dvt('ed-tt', 'ending-title', evm.title), dvt('sn', 'ending-summary', evm.summary)),
              dv('ending-epitaph-card', dm('江湖评语'), dvt('eet', 'ending-epitaph-title', `【${evm.epitaphTitle}】`), dvt('sn', 'ending-epitaph-desc', evm.epitaphDesc)),
              sl('一生履历'),
              sc(
                dv('', bd(charVm.name), ` · ${evm.ageDisplayText}`),
                sb(`境界：${evm.realmName} · 门派：${evm.sectName}${evm.teacherName ? `（师从${evm.teacherName}）` : ''}`),
                sb(`道德：${evm.morals}（${evm.moralsLabel}） · 实战经验：${charVm.exp}`),
                evm.customWeaponName ? sb(`本命神兵：${evm.customWeaponName}`) : null,
                dm(`足迹：${evm.visitedCount} 处 · 悬赏：${evm.bountiesCompleted} 次`),
              ),
              dv('ed-act', bn('pi-b', '继续游历江湖', onClose, 'ending-continue-btn'), pb('再开一局', () => setPendingConfirm([3]), 'ending-restart-btn')),
              pendingConfirm?.[0] === 3
                ? confirmBox('ending-restart-confirm', ['返回登录页开新局？', '留下', '确认重开'], () => void s.returnToCreateScreen())
                : null,
            ),
      );
    }

    return fr(
      sl('本地存档'),
      slotSummaries.map((slot) => {
        const { slotId, slotLabel, status: st } = slot;
        const isCurrent = s.activeSlotId === slotId;
        return dvk(
          'soft-card rb',
          slotId,
          dv(
            'sh-inf',
            dv('', bd(slotLabel), isCurrent ? snt('span-heal ds', `active-slot-badge-${slotId}`, ' 当前使用中') : null),
            sb(st === 'empty' ? sn('dn', '空') : st === 'ok' ? formatSlotSummaryLine(slot, true) : sn('span-damage', slot.warningMessage)),
          ),
          dv(
            'ir sl-a',
            st === 'ok' && !isCurrent ? ib('切换', () => noticeOf(s.loadFromSlot(slotId)), `load-slot-${slotId}`) : null,
            st === 'empty' || isCurrent ? ib('保存', () => noticeOf(s.saveToManualSlot(slotId)), `save-slot-${slotId}`) : null,
            st !== 'empty' && !isCurrent
              ? ib(st === 'future_locked' ? '高版本' : '覆盖', () => setPendingConfirm([4, slot]), `overwrite-slot-${slotId}`, { c: 'span-damage', d: st === 'future_locked' })
              : null,
            st !== 'empty' && st !== 'future_locked'
              ? ib('删除', () => setPendingConfirm([5, slot]), `delete-slot-${slotId}`, { c: 'span-damage ds' })
              : null,
          ),
        );
      }),
      pendingConfirm?.[0] === 4
        ? confirmBox(
            'overwrite-slot',
            [`覆盖${pendingConfirm[1].slotLabel}，请核对：`, '取消', '确认覆盖'],
            () => noticeOf(s.saveToManualSlot(pendingConfirm[1].slotId)),
            [`原：${[pendingConfirm[1].playerName ?? '未知', pendingConfirm[1].realmName].filter(Boolean).join(' · ')}`, `新：${charVm.name} · ${charVm.realmName}`],
          )
        : null,
      pendingConfirm?.[0] === 5
        ? confirmBox('delete-slot', [formatSlotConfirmText('删除', pendingConfirm[1]), '取消', '确认删除'], () => noticeOf(s.deleteSlot(pendingConfirm[1].slotId)))
        : null,
      sl('跨设备备份'),
      rw(
        ib(
          '复制存档码',
          async () => {
            const code = s.exportCurrentWxm1();
            if (!code) return;
            setExportedCode(code);
            const copied = await navigator.clipboard?.writeText(code).then(() => true, () => false);
            setLocalNotice(`已${copied ? '复制' : '生成'}存档码（${code.length}字）`);
          },
          'export-wxm1-btn',
        ),
        ib(
          '导出存档文件',
          () => {
            const json = s.exportCurrentJson('manual_export');
            if (json) {
              triggerJsonDownload(`wuxia-${charVm.name}.json`, json);
              setLocalNotice('已导出存档。');
            }
          },
          'export-json-btn',
        ),
        ib(showImportPanel ? '收起导入' : '导入存档', () => setShowImportPanel((v) => !v), 'toggle-import-panel-btn'),
      ),
      exportedCode ? (
        <textarea readOnly rows={3} className="cd-ta" value={exportedCode} aria-label="已生成存档码" data-testid="wxm1-export-output" onFocus={(e) => e.currentTarget.select()} />
      ) : null,
      showImportPanel ? (
        <Wxm1ImportBox
          inId="wxm1-import-input"
          okId="wxm1-import-submit-btn"
          al="粘贴存档码恢复"
          onCode={(code) => noticeOf(s.importFromWxm1(code))}
          onFile={(txt) => noticeOf(s.importFromJson(txt))}
        />
      ) : null,
      dv('it', ib('返回首页（可开新档）', () => void s.returnToCreateScreen(), 'return-create-screen-btn', { c: 'sn' })),
    );
  };

  return (
    <section
      ref={oshRef}
      className="osh"
      style={{ ['--font-size-body' as string]: `${prefs.fontSizeBody}px` }}
      aria-label={headerTitle}
      data-testid={`overlay-sheet-${tab}`}
    >
      {dv(
        'osh-hd',
        dv(
          'shh',
          ir(!isCombatDisplayActive && SUB_TABS_UNDER_MORE.has(tab) ? cb('← 更多', () => onSelectOverlayTab('more'), 'back-to-more-btn') : null, sn('sht', headerTitle)),
          ir(
            tab === 'skills' || tab === 'character' ? cb('指南', () => onSelectOverlayTab('help'), 'sheet-guide-btn', { c: 'gd-b' }) : null,
            cb(tab === 'replay' && isCombatDisplayActive ? '返回战局' : '返回', onClose, 'close-overlay-btn'),
          ),
        ),
        feedbackMessage && tab !== 'replay' && tab !== 'ending' ? dvt('ofb', 'overlay-feedback-banner', feedbackMessage) : null,
      )}
      {renderBody()}
    </section>
  );
}
