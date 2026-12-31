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
import { useEffect, useState } from 'react';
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
} from './ContextQuickTextRow.js';
import { bd, cb, dv, dvk, dvt, ib, pb, seg, sn, snt } from './CyclingTextControl.js';
import { COMBAT_SPEED_OPTIONS } from './PureTextStatusHeader.js';
import { renderTextBlock } from './TextBlockView.js';
import { realmIndexToTierGroup } from './TextSpanButton.js';
import { renderDirectConfirm, stripOuterBrackets } from './TwoStepConfirmPrompt.js';
import {
  VersionUpdateBar,
  Wxm1ImportBox,
  formatSlotConfirmText,
  formatSlotSummaryLine,
} from './VersionUpdateBar.js';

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

const fcn = formatCompactNumber;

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
  ['一 · 怎么变强', '找师父学基本功（基本功决定门派武功上限），门派功可自练，经验定总上限；装内功打坐涨内力血限，可拜六派或读秘籍自立「逍遥散人」。'],
  ['二 · 回血与疗伤', '血少为外伤，「休整」或吃药补回；上限降为内伤，吃金创药、住客栈或运功疗伤。'],
  ['三 · 切磋与决斗', '「切磋」点到为止、战后回满，亦长实战经验与武功进度（免耗潜能），越级破防感悟更深；「决斗」分生死，胜恶徒赏更丰。'],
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
  return slotCategory === 'weapon'
    ? (WEAPON_CAT_LABELS[def?.weapon_type ?? ''] ?? '兵刃')
    : (SLOT_CAT_LABELS[slotCategory] ?? '武学');
}

type OverlayPendingConfirm =
  | null
  | { kind: 'xiaoyao'; manual: ManualStudyActionVM }
  | { kind: 'drop'; itemId: string; name: string }
  | { kind: 'bounty' }
  | { kind: 'restart' }
  | { kind: 'overwrite'; slot: SlotSummary }
  | { kind: 'delete'; slot: SlotSummary };

export function PureTextOverlaySheet({
  s,
  tab,
  state,
  isCombatDisplayActive,
  liveIdlePreview = null,
  onReloadApp = reloadForAppUpdate,
}: PureTextOverlaySheetProps): React.JSX.Element {
  const { registry, prefs, slotSummaries, combatReplays } = s;
  const send = s.dispatchCommand;
  const onSelectOverlayTab = s.setActiveOverlay;
  const onClose = () => s.setActiveOverlay(null);
  const [mapScope, setMapScope] = useState<'region' | 'world'>('region');
  const [showResolvedRumors, setShowResolvedRumors] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<OverlayPendingConfirm>(null);
  const [exportedCode, setExportedCode] = useState<string | null>(null);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  useEffect(() => setPendingConfirm(null), [tab]);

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
      [warn, cancel, ok],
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
    (s.selectedReplayBattleId ? combatReplays.find((r) => r.battleId === s.selectedReplayBattleId) : undefined) ??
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

  const feedbackMessage = localNotice ?? s.overlayFeedback ?? s.noticeBanner;
  const noticeOf = (pr: Promise<{ message: string }>) => {
    void pr.then((r) => setLocalNotice(r.message));
  };
  const runBatch = (plan: InstantBatchInput) => {
    setLocalNotice(null);
    s.runInstantBatch(plan);
  };
  const setPref = (patch: Partial<UiPreferences>) => s.updatePreferences(patch, { debounceSave: true });
  const rb = (left: React.ReactNode, right: React.ReactNode) => dv('row-between', left, right);

  const equipItem = (itemId: string) => send({ type: 'EQUIP_ITEM', itemId });
  const equipSkill = (slot: SkillSlotKey, skillId: string | null) => send({ type: 'EQUIP_SKILL', slot, skillId });

  const renderBody = (): React.ReactNode => {
    if (tab === 'replay') {
      return dvt(
        '',
        'combat-replay-body',
        !targetReplay || targetReplay.rounds.length === 0
          ? dvt('dim-note', 'combat-replay-empty', isCombatDisplayActive ? '战局续接中，出招后记录。' : '暂无战报。')
          : [...targetReplay.rounds].reverse().map((r) => (
              <div key={`rep_${targetReplay.battleId}_r${r.round}`} className="soft-card" data-testid={`replay-round-${r.round}`}>
                {dv('meta-sm span-emphasis gap-b', `── 第 ${r.round} 合${r.note ? `（${r.note}）` : ''} ──`)}
                {r.blocks.map((blk) => renderTextBlock(blk, false, false, false, true, state, () => {}))}
              </div>
            )),
      );
    }

    if (tab === 'more') {
      const savedCount = slotSummaries.filter((sl) => sl.status === 'ok').length;
      const activeRumorCount = state.rumors.filter((r) => r.status !== 'resolved').length;
      const endCount = state.completedEndings?.length ?? 0;
      const journalMeta = state.activeBounty
        ? `悬赏：${state.activeBounty.targetName}`
        : [endCount > 0 ? `已通${endCount}结局` : '', activeRumorCount > 0 ? `传闻${activeRumorCount}条` : ''].filter(Boolean).join(' · ') || '悬赏 · 传闻';
      const navEntries: ReadonlyArray<readonly [OverlayTab, string]> = [
        ['map', `${locationText} · 已去过 ${state.visitedNodeIds.length} 处`],
        ['journal', journalMeta],
        ['help', '变强 · 疗伤 · 切磋与决斗'],
        ['settings', `本地${savedCount}份 · 导入导出`],
      ];
      return (
        <>
          <VersionUpdateBar cardTestId="more-version-card" inCombat={isCombatDisplayActive || Boolean(state.activeCombat)} onReloadApp={onReloadApp} />
          {navEntries.map(([to, meta]) => (
            <button key={to} type="button" className="more-nav-item" data-testid={`more-open-${to}`} onClick={() => onSelectOverlayTab(to)}>
              {sn('more-nav-title', TAB_TITLES[to])}
              {sn('more-nav-meta', meta)}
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
              dvk('pref-seg-row', pfx, sn('sub-note', lb), seg(opts as readonly { label: string; value: string | number }[], cur, onSel as (v: string | number) => void, pfx, lb)),
            ),
          )}
          {pb('切换角色（返回登录页）', () => void s.returnToCreateScreen(), 'more-switch-character-btn', { c: 'more-switch-btn' })}
        </>
      );
    }

    if (tab === 'help') {
      return dvt('', 'help-guide-body', HELP_GUIDE_ITEMS.map(([title, body]) => dvk('soft-card', title, dv('', bd(title)), dv('sub-note', body))));
    }

    if (tab === 'character') {
      const restVm = selectRestMenuPreview(state, registry);
      const c = charVm;
      const d = c.derived;
      const inn = c.innate;
      const sg = (n: number | undefined, lb: string) => (n ? ` · ${lb} ${n > 0 ? `+${n}` : n}` : '');
      return (
        <>
          {dv(
            'soft-card',
            rb(bd(c.name), sn('sub-note nowrap', `${c.sectName}${c.teacherName ? ` · 师从${c.teacherName}` : ''}`)),
            dvt('sub-note', 'char-age-line', `${c.genderLabel} · ${c.ageDisplayText} · ${c.faceLabel} · ${formatShichen(state.virtualTimeSec)}`),
            dv(
              '',
              '境界 ',
              sn(`realm-tier-${realmIndexToTierGroup(c.realmIndex)}`, c.realmName),
              ' ',
              snt(
                'sub-note',
                'char-realm-next',
                c.nextRealmName
                  ? c.realmScore !== undefined && c.nextRealmMinScore != null
                    ? `· 下一阶 ${c.nextRealmName}（修为 ${c.realmScore}/${c.nextRealmMinScore}）`
                    : `· 下一阶 ${c.nextRealmName}`
                  : '· 最高境界',
              ),
            ),
          )}
          {dv('section-label', '状态')}
          {dv(
            'soft-card',
            dv(
              '',
              `气血 ${c.hp} / ${c.maxhp}`,
              c.maxhp < c.fullHp ? (
                <>
                  {' '}
                  {sn('span-damage', `内伤（满血上限 ${c.fullHp}）`)}{' '}
                  {restVm.heal.enabled ? ib('运功疗伤', () => send({ type: 'HEAL_INJURY' })) : sn('dim-sm', `（${restVm.heal.disabledReason}）`)}
                </>
              ) : null,
            ),
            c.maxfp > 0 || c.fullFp > 0
              ? dv('', `内力 ${c.fp} / ${c.maxfp}${p.fpPlus > 0 ? `（加力 +${p.fpPlus}）` : ''}`)
              : null,
            dvt('dim-sm', 'char-idle-rate-line', formatIdleRateSummary(restVm.idleRates, registry.balance.clock.offline_cap_sec, registry.balance.clock.offline_advances_age)),
          )}
          {dv('section-label', '角色属性')}
          {dv(
            'soft-card',
            dv('row-wrap', fmtStat('臂力', d.str, inn.str), sn('dim-sm', '·'), fmtStat('敏捷', d.agi, inn.agi)),
            dv('row-wrap', fmtStat('悟性', d.int, inn.int), sn('dim-sm', '·'), fmtStat('根骨', d.bon, inn.bon)),
            dvt('sub-note', 'char-gear-bonus-line', `装备加成：攻击 ${d.atk} · 防御 ${d.pdef}${sg(d.hit, '命中')}${sg(d.eva, '闪避')}`),
            dvt('sub-note', 'char-morals-line', `道德 ${c.morals}（${c.moralsLabel}${c.moralsHint ? ` · ${c.moralsHint}` : ''}）`),
            dv('dim-sm', '侠义：≥128正道悬赏 / <128暗榜'),
            c.sectPassives?.length ? dvt('span-heal dim-sm', 'char-sect-passives', `门派被动：${c.sectPassives.join(' · ')}`) : null,
          )}
        </>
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
                  'dim-sm',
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
        ib('请教', () => runBatch({ kind: 'learn', npcId: sk.teacherHint!.npcId, skillId: sk.skillId, maxSteps: 5000 }), `inline-learn-${sk.skillId}`, { c: 'nowrap' });

      const injuryNote = p.maxhp < derived.fullHp ? dv('span-damage meta-sm', '身负内伤：吃金创药、客栈休息或运功疗伤。') : null;
      if (!allSkills.length) return dv('dim-note', dv('', '尚未学武，去武馆找师父。'), teacherNode, injuryNote);

      const equippedSlotRows = SKILL_SLOTS.filter(([slot]) => Boolean(p.equippedSkills[slot]));
      const parryCapableCount = sectSkills.filter((sk) => sk.slotCategory === 'weapon' || sk.slotCategory === 'unarmed').length;

      return (
        <>
          {!sectSkills.some((sk) => sk.level >= 1) ? (
            dvt('soft-card sub-note', 'skills-basic-only-note', '当前均以基本功应敌；学门派武功或内功后可装配')
          ) : (
            <>
              {rb(sn('section-label', '上场配招'), ib('自动配招', () => send({ type: 'AUTO_EQUIP_BEST' }), 'skills-auto-equip-btn'))}
              {equippedSlotRows.length > 0
                ? dvt(
                    'soft-card pref-seg-card',
                    'equipped-skill-slots',
                    equippedSlotRows.map(([slot, label]) => {
                      const eqId = p.equippedSkills[slot]!;
                      const eqDef = registry.getSkill(eqId);
                      const slotInfo = derived.slots[slot];
                      const isW = slot === 'weapon' && slotInfo.degraded;
                      return (
                        <div key={slot} className="compact-list-row" data-testid={`skill-slot-row-${slot}`}>
                          {dv(
                            'shop-item-info',
                            rb(dv('', sn('sub-note', `${label} `), bd(eqDef?.name ?? eqId), ` ${p.skills[eqId]?.level ?? 0}级`), ib('卸下', () => equipSkill(slot, null))),
                            slotInfo.degraded
                              ? rb(
                                  <span className="span-damage dim-sm" title={slotInfo.mismatchWarning}>
                                    {isW ? `未生效：${derived.hasWeapon ? '兵刃不配套' : '缺配套兵刃'}` : slot === 'parry' ? '未配妥：暂按基本招架' : '未生效：槽位不配套'}
                                  </span>,
                                  isW ? renderWeaponBtn(eqDef?.weapon_type, 'skill-slot') : null,
                                )
                              : null,
                          )}
                        </div>
                      );
                    }),
                    equippedSlotRows.length < SKILL_SLOTS.length ? dvt('compact-list-row dim-sm', 'skills-empty-slots-summary', '其余槽位暂按基本功应敌') : null,
                  )
                : null}
            </>
          )}

          {rb(
            snt('section-label', 'skills-list-header', `已学武功（${allSkills.length}）`),
            allSkills.some((sk) => sk.canPractice || sk.canStudyPot || Boolean(sk.teacherHint?.canLearnNow))
              ? seg(BATCH_GRANULARITY_OPTIONS, s.batchGranularity, s.setBatchGranularity, 'skills-batch', '练功方式', true, 'skills-batch-toggle')
              : null,
          )}
          {teacherNode}

          {sectSkills.length > 0 ? (
            <>
              {dv('section-label', '门派武功')}
              {sectSkills.map((sk) => {
                const { skillId, name, level, progress, nextThreshold, slotCategory, teacherHint, hardBlockedReason } = sk;
                const def = registry.getSkill(skillId);
                const slot = slotCategory as SkillSlotKey;
                const isEq = p.equippedSkills[slot] === skillId;
                const isParry = p.equippedSkills.parry === skillId;
                const showParry = (slot === 'weapon' || slot === 'unarmed') && parryCapableCount >= 2 && !isParry;
                const needW =
                  sk.allowPractice && !hardBlockedReason && !sk.canPractice && slot === 'weapon' && Boolean(sk.weaponType) && (!derived.hasWeapon || derived.weaponType !== sk.weaponType);
                const forceNote = slotCategory === 'force' ? '装后可在「休整」免费打坐涨内力' : '';

                return dvk(
                  'soft-card',
                  skillId,
                  rb(
                    dv('', bd(name), ` ${level}级 `, sn('dim-sm', `[${getSkillCategoryTag(def, slotCategory)}]`), isEq || isParry ? sn('span-heal dim-sm', ' [已装配]') : null),
                    sn('meta-sm nowrap', `进度 ${progress}/${nextThreshold}`),
                  ),
                  sk.actives?.length
                    ? dvt(
                        'dim-sm',
                        `skill-actives-line-${skillId}`,
                        `绝招：${sk.actives.map((a) => `${a.name}（${a.unlocked ? (a.fpCost ? `耗${a.fpCost}内` : '不耗内') : `${a.unlockLevel}级解锁`} · 装配即上场）`).join(' / ')}`,
                      )
                    : null,
                  !isEq || showParry
                    ? dv(
                        'row-wrap',
                        !isEq
                          ? ib(
                              '装配',
                              () => {
                                equipSkill(slot, skillId);
                                const ok = slot === 'weapon' ? derived.hasWeapon && def?.weapon_type === derived.weaponType : slot === 'unarmed' && !derived.hasWeapon;
                                const curP = p.equippedSkills.parry;
                                if (ok && (!curP || (curP !== skillId && (registry.getSkill(curP)?.parry_requires_matching_attack || derived.slots.parry.degraded)))) {
                                  equipSkill('parry', skillId);
                                }
                              },
                              `equip-skill-${skillId}`,
                            )
                          : null,
                        showParry ? ib('设为招架', () => equipSkill('parry', skillId), `equip-parry-${skillId}`) : null,
                      )
                    : null,
                  hardBlockedReason
                    ? dvt('dim-sm', `skill-hard-blocked-${skillId}`, `${hardBlockedReason}${!sk.allowPractice && forceNote ? ` · ${forceNote}` : ''}`)
                    : sk.allowPractice
                      ? sk.canPractice
                        ? ib('免费自练', () => runBatch({ kind: 'practice', skillId, maxSteps: 20000 }), `practice-skill-${skillId}`)
                        : rb(
                            dv('row-wrap', snt('dim-sm', `practice-reason-${skillId}`, `免费自练：${sk.practiceBlockedReason}`), needW ? renderWeaponBtn(sk.weaponType, `sect-${skillId}`) : null),
                            sk.canStudyPot ? ib('耗潜能练', () => runBatch({ kind: 'study_pot', skillId, maxSteps: 20000 }), `study-pot-skill-${skillId}`, { c: 'sub-note nowrap' }) : null,
                          )
                      : rb(
                          sn('dim-sm', teacherHint?.canLearnNow ? forceNote || '师父在场可请教' : `${fmtTeacherShort(teacherHint, '需找师父学')}${forceNote ? ` · ${forceNote}` : ''}`),
                          teacherHint?.canLearnNow ? renderLearnBtn(sk) : null,
                        ),
                );
              })}
            </>
          ) : null}

          {(
            [
              ['基本功 · 定门派上限', basicSkills, 'skills-basic-group-card', 'basic-skill-row'],
              ['学识', knowledgeSkills, 'skills-knowledge-group-card', 'knowledge-skill-row'],
            ] as const
          ).map(([title, list, gid, rpfx]) =>
            list.length > 0
              ? dvk(
                  '',
                  gid,
                  dv('section-label', title),
                  dvt(
                    'soft-card pref-seg-card',
                    gid,
                    list.map((sk) => (
                      <div key={sk.skillId} className="compact-list-row" data-testid={`${rpfx}-${sk.skillId}`}>
                        {dv('shop-item-info', bd(sk.name), ` ${sk.level}级 `, sn('dim-sm nowrap', `· 进度 ${sk.progress}/${sk.nextThreshold}`))}
                        {sk.hardBlockedReason ? (
                          <span className="dim-sm nowrap" title={sk.hardBlockedReason}>{shortenSkillBlockReason(sk.hardBlockedReason)}</span>
                        ) : sk.teacherHint?.canLearnNow ? (
                          renderLearnBtn(sk)
                        ) : (
                          <span className="dim-sm nowrap" title={sk.teacherHint?.blockedReason}>{fmtTeacherShort(sk.teacherHint)}</span>
                        )}
                      </div>
                    )),
                  ),
                )
              : null,
          )}
          {injuryNote}
        </>
      );
    }

    if (tab === 'inventory') {
      const invVm = selectInventoryTextList(state, registry, liveOverrides);
      const equippedEntries = invVm.equippedEntries ?? [];
      const hasManuals = invVm.items.some((it) => (it.manualActions?.length ?? 0) > 0);
      const studyManual = (m: ManualStudyActionVM) => s.studyManualBatch(m.itemId, m.skillId);

      return (
        <>
          {invVm.overflowStash.length > 0
            ? dvt(
                'soft-card',
                'inv-overflow-section',
                rb(bd(`临时存放（${invVm.overflowStash.length}）`), ib('全部领回', () => send({ type: 'CLAIM_OVERFLOW' }))),
                dv('sub-note', invVm.overflowStash.map((ov) => `${ov.name} ×${ov.quantity}`).join('、')),
              )
            : null}

          {equippedEntries.length > 0 ? (
            <>
              {dv('section-label', '已装备')}
              {dv('soft-card row-wrap', equippedEntries.map((eq) => pb(`${eq.label} · ${eq.name}（卸）`, () => equipItem(eq.itemId), undefined, { k: eq.slot })))}
            </>
          ) : null}

          {rb(
            sn('section-label', `背包物品（${invVm.usedSlots} / ${invVm.capacity}）`, hasManuals ? snt('dim-sm', 'inventory-manual-pot-line', ` · 潜能 ${displayPot}`) : null),
            hasManuals ? seg(LEARN_GRANULARITY_OPTIONS, s.batchGranularity, s.setBatchGranularity, 'inventory-manual-granularity', '研读方式', true, 'inventory-manual-granularity-toggle') : null,
          )}

          {invVm.items.length === 0
            ? dv('dim-note', '行囊空空。')
            : invVm.items.map((it) => {
                const { itemId, name, quantity, equipped, manualActions } = it;
                const reasons: Record<string, string[]> = {};
                for (const m of manualActions ?? []) {
                  if (!m.canStudy && m.disabledReason) (reasons[m.disabledReason] ??= []).push(`《${m.skillName}》`);
                }
                const canEq = it.equippable && !equipped;
                const canDrop = it.droppable && !equipped;
                return dvk(
                  'soft-card',
                  itemId,
                  dv('', bd(name), quantity > 1 ? ` ×${quantity}` : '', equipped ? sn('dim-sm', ' 已装备') : null),
                  it.equipDiff?.length && !equipped
                    ? dvt(
                        'meta-sm',
                        `equip-diff-${itemId}`,
                        '对比：',
                        it.equipDiff.map((t, i) => (
                          <span key={i} className={/-\d/.test(t) ? 'span-damage' : /\+\d/.test(t) ? 'span-heal' : undefined}>
                            {i > 0 ? ' ' : ''}{t}
                          </span>
                        )),
                      )
                    : null,
                  it.equipStatsBrief ? dvt('dim-sm', `equip-stats-${itemId}`, `属性：${it.equipStatsBrief}`) : null,
                  it.effectBrief ? dvt('dim-sm', `item-effect-${itemId}`, `效果：${it.effectBrief}`) : null,
                  dv('sub-note', it.desc),
                  canEq || it.usableOutOfCombat || (manualActions?.length ?? 0) > 0 || canDrop
                    ? dv(
                        'row-wrap',
                        canEq ? ib('穿戴', () => equipItem(itemId), `equip-item-${itemId}`) : null,
                        it.usableOutOfCombat ? ib('使用', () => send({ type: 'USE_ITEM', itemId }), `use-item-${itemId}`) : null,
                        manualActions?.map((m) =>
                          ib(
                            `研读《${m.skillName}》${m.currentLevel}/${m.maxLevel}`,
                            () => (m.willJoinFreePractitioner ? setPendingConfirm({ kind: 'xiaoyao', manual: m }) : studyManual(m)),
                            `study-manual-${itemId}-${m.skillId}`,
                            { d: !m.canStudy, k: `${itemId}_${m.skillId}` },
                          ),
                        ),
                        canDrop ? ib('丢弃', () => setPendingConfirm({ kind: 'drop', itemId, name }), `drop-item-${itemId}`, { c: 'span-damage' }) : null,
                      )
                    : null,
                  Object.entries(reasons).map(([reason, names], idx) =>
                    dvk(
                      'dim-sm',
                      `m_dis_${idx}`,
                      manualActions && names.length === manualActions.length && names.length > 1 ? `研读受阻：${reason}` : `研读${names.join('、')}：${reason}`,
                    ),
                  ),
                  pendingConfirm?.kind === 'drop' && pendingConfirm.itemId === itemId
                    ? confirmBox('drop-item-confirm', `丢弃【${pendingConfirm.name}】×1？（可去当铺换银）`, '保留', '确认丢弃', () => send({ type: 'DROP_ITEM', itemId: pendingConfirm.itemId, count: 1 }))
                    : null,
                  pendingConfirm?.kind === 'xiaoyao' && pendingConfirm.manual.itemId === itemId
                    ? confirmBox(
                        'study-manual-xiaoyao',
                        `未拜师研读《${pendingConfirm.manual.skillName}》将自立「逍遥散人」（不拜六派），确认？`,
                        '取消',
                        '确认研读',
                        () => studyManual(pendingConfirm.manual),
                      )
                    : null,
                );
              })}

          {invVm.keyCollectibles.length > 0
            ? dvt('', 'inv-keys-section', dv('section-label', '重要信物'), invVm.keyCollectibles.map((k) => dvk('soft-card', k.itemId, bd(k.name), dv('sub-note', k.desc))))
            : null}
        </>
      );
    }

    if (tab === 'map') {
      const quickRoom = selectRoomQuickSummary(state, registry);
      const anchors = selectFlyAnchorsTextList(state, registry);
      const currentRegion = registry.getRegionForNode(state.currentNodeId);
      const visitedSet = new Set(state.visitedNodeIds);
      const mapBlock = mapScope === 'region' ? selectAsciiMap(state, registry, 'region') : null;
      return (
        <>
          {dv(
            'inline-row',
            ([['region', '当前区域'], ['world', '江湖总览']] as const).map(([sc, lb]) => cb(lb, () => setMapScope(sc), `map-scope-${sc}`, { a: mapScope === sc, k: sc })),
          )}
          {mapBlock ? (
            <>
              {renderAsciiGrid(mapBlock.gridRows ?? [], mapBlock.asciiHeader ? stripOuterBrackets(mapBlock.asciiHeader) : undefined, '【当前】 ［已去过］', 'overlay-ascii-grid-box')}
              {dv('section-label', `相邻地点（${quickRoom.nodeName}）`)}
              {dv(
                'row-wrap',
                quickRoom.exits.map((ex, idx) =>
                  cb(
                    <>{sn('compass-dir-tag', `${COMPASS_DIR_LABELS[ex.dir] ?? ex.dir}·`)}{ex.label}</>,
                    () => send({ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir }),
                    `map-exit-${ex.targetNodeId}`,
                    { d: !ex.enabled, c: 'compass-btn', k: `${ex.dir}_${ex.targetNodeId}_${idx}` },
                  ),
                ),
              )}
            </>
          ) : (
            dvt(
              '',
              'world-region-list',
              dv('section-label', '江湖区域'),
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
                return (
                  <div key={region.region_id} className="fly-anchor-row" data-testid={`world-region-${region.region_id}`}>
                    {dv(
                      '',
                      dv('', bd(region.region_name), currentRegion?.region_id === region.region_id ? sn('span-accent dim-sm', ' · 当前在此') : null),
                      sects.length > 0 ? dv('dim-sm', `门派：${sects.join('、')}`) : null,
                    )}
                    {sn('meta-sm nowrap', `已去过 ${visited}/${region.nodes.length} 处`)}
                  </div>
                );
              }),
            )
          )}
          {anchors.length > 0
            ? dvt(
                '',
                'fly-anchor-list',
                dv('section-label', `轻功速行（已去过 ${anchors.length} 处）`),
                anchors.map((a) => {
                  const reqNote = `需轻功 ${a.minDodgeEffLv} 级 · 耗 ${a.fpCost} 内力`;
                  return dvk(
                    'fly-anchor-row',
                    a.anchorId,
                    dv('shop-item-info', dv('', bd(a.label), a.regionName ? sn('dim-sm', ` · ${a.regionName}`) : null), dv('dim-sm', a.isCurrent ? '当前所在' : a.enabled ? reqNote : (a.disabledReason ?? reqNote))),
                    pb(a.isCurrent ? '当前所在' : '前往', () => send({ type: 'FLY_TO_ANCHOR', anchorId: a.anchorId }), `fly-anchor-${a.anchorId}`, { d: !a.enabled }),
                  );
                }),
              )
            : null}
        </>
      );
    }

    if (tab === 'journal') {
      const replays = combatReplays.filter((r) => r.rounds.length > 0);
      const activeRumors = state.rumors.filter((r) => r.status !== 'resolved');
      const resolvedRumors = state.rumors.filter((r) => r.status === 'resolved');
      const steleCount = state.keyCollectibles.filter((id) => id.includes('stele')).length;
      const knowsSixSteles = steleCount > 0 || state.rumors.some((r) => r.text.includes('玄岳古碑'));
      const bounty = state.activeBounty ?? null;
      const bountyIssuerName = bounty ? (registry.getNpc(bounty.issuerNpcId)?.name ?? bounty.issuerNpcId) : '';
      const bountyTargetRegion = bounty ? registry.getRegionForNode(bounty.targetNodeId)?.region_name : undefined;
      const completedEndings = state.completedEndings ?? [];

      return (
        <>
          {rb(sn('sub-note', `已访 ${state.visitedNodeIds.length} 处`), knowsSixSteles ? snt('meta-sm span-emphasis', 'journal-steles-progress', `玄岳古碑 ${steleCount} / 6`) : null)}
          {bounty
            ? dvt(
                'soft-card gap-t',
                'journal-active-bounty-card',
                rb(
                  bd(`${bounty.track === 'righteous' ? '官府通缉' : '暗榜悬赏'} · ${bounty.targetTitle} ${bounty.targetName}`),
                  ib('放弃悬赏', () => setPendingConfirm({ kind: 'bounty' }), 'journal-abandon-bounty-btn', { c: 'span-damage meta-sm' }),
                ),
                dv('sub-note', `地点：${bountyTargetRegion ? `${bountyTargetRegion}·` : ''}${bounty.targetNodeName} · ${bounty.status === 'completed' ? `已击败，回【${bountyIssuerName}】领赏` : '追缉中'}`),
                dv('dim-sm', `奖励：银两 ${bounty.rewardGold} 两 · 实战经验 ${bounty.rewardExp} · 潜能 ${bounty.rewardPot}`),
                pendingConfirm?.kind === 'bounty'
                  ? confirmBox('abandon-bounty', `放弃【${bounty.targetName}】悬赏？（${bounty.status === 'completed' ? '将失奖励！' : '可重接'}）`, '继续', '确认放弃', () => send({ type: 'ABANDON_BOUNTY' }))
                  : null,
              )
            : null}
          {completedEndings.length > 0
            ? dvt(
                '',
                'journal-endings-section',
                dv('section-label', '已达成终局'),
                dv('row-wrap', completedEndings.map((eid) => pb(`重温 · ${selectEndingSummary(state, eid, registry).title}`, () => s.openEndingSummary(eid), `journal-ending-${eid}`, { k: eid }))),
              )
            : null}
          {dv('section-label', '江湖传闻')}
          {state.rumors.length === 0 ? (
            dv('dim-note', '暂无传闻。')
          ) : (
            <>
              {activeRumors.length > 0 ? dvt('soft-card', 'journal-active-rumors', activeRumors.map((r) => dvk('', r.id, r.text))) : dv('dim-note', '无新传闻。')}
              {resolvedRumors.length > 0
                ? dv(
                    '',
                    ib(`${showResolvedRumors ? '收起' : '展开'}已完成传闻（${resolvedRumors.length}）`, () => setShowResolvedRumors((v) => !v), 'journal-toggle-resolved-rumors', { c: 'dim-sm' }),
                    showResolvedRumors ? dvt('soft-card', 'journal-resolved-rumors', resolvedRumors.map((r) => dvk('dim-sm', r.id, `${r.text}（已完成）`))) : null,
                  )
                : null}
            </>
          )}
          {replays.length > 0
            ? dvt(
                '',
                'journal-replays-section',
                dv('section-label', '战报回放'),
                dv('row-wrap', replays.map((rep) => pb(`对阵${rep.enemyName}（${rep.rounds.length}合）`, () => s.openReplay(rep.battleId), `journal-replay-${rep.battleId}`, { k: rep.battleId }))),
              )
            : null}
        </>
      );
    }

    if (tab === 'ending') {
      const fallbackId = state.completedEndings?.[state.completedEndings.length - 1];
      const evm = s.activeEnding ?? (fallbackId ? selectEndingSummary(state, fallbackId, registry) : null);
      return dvt(
        '',
        'ending-scroll-body',
        !evm ? (
          dv('dim-note', '暂无终局记录。')
        ) : (
          <>
            {dv('ending-scroll-banner', dvt('ending-scroll-title', 'ending-title', evm.title), dvt('sub-note', 'ending-summary', evm.summary))}
            {dv('ending-epitaph-card', dv('dim-sm', '江湖评语'), dvt('ending-epitaph-title', 'ending-epitaph-title', `【${evm.epitaphTitle}】`), dvt('sub-note', 'ending-epitaph-desc', evm.epitaphDesc))}
            {dv('section-label', '一生履历')}
            {dv(
              'soft-card',
              dv('', bd(charVm.name), ` · ${evm.ageDisplayText}`),
              dv('sub-note', `境界：${evm.realmName} · 门派：${evm.sectName}${evm.teacherName ? `（师从${evm.teacherName}）` : ''}`),
              dv('sub-note', `道德：${evm.morals}（${evm.moralsLabel}） · 实战经验：${charVm.exp}`),
              evm.customWeaponName ? dv('sub-note', `本命神兵：${evm.customWeaponName}`) : null,
              dv('dim-sm', `足迹：${evm.visitedCount} 处 · 悬赏：${evm.bountiesCompleted} 次`),
            )}
            {dv(
              'ending-actions-row',
              <button type="button" className="primary-ink-btn" data-testid="ending-continue-btn" onClick={onClose}>继续游历江湖</button>,
              pb('再开一局', () => setPendingConfirm({ kind: 'restart' }), 'ending-restart-btn'),
            )}
            {pendingConfirm?.kind === 'restart'
              ? confirmBox('ending-restart-confirm', '返回登录页开新局？（当前已存档）', '留下', '确认重开', () => void s.returnToCreateScreen())
              : null}
          </>
        ),
      );
    }

    return (
      <>
        {dv('section-label', '本地存档')}
        {slotSummaries.map((slot) => {
          const { slotId, slotLabel, status: st } = slot;
          const isCurrent = s.activeSlotId === slotId;
          return dvk(
            'soft-card row-between',
            slotId,
            dv(
              'shop-item-info',
              dv('', bd(slotLabel), isCurrent ? snt('span-heal dim-sm', `active-slot-badge-${slotId}`, ' 当前使用中') : null),
              dv('sub-note', st === 'empty' ? sn('dim-note', '空') : st === 'ok' ? formatSlotSummaryLine(slot, true) : sn('span-damage', slot.warningMessage)),
            ),
            dv(
              'inline-row',
              st === 'ok' && !isCurrent ? ib('切换', () => noticeOf(s.loadFromSlot(slotId)), `load-slot-${slotId}`) : null,
              st === 'empty' || isCurrent ? ib('保存', () => noticeOf(s.saveToManualSlot(slotId)), `save-slot-${slotId}`) : null,
              st !== 'empty' && !isCurrent
                ? ib(st === 'future_locked' ? '高版本' : '覆盖', () => setPendingConfirm({ kind: 'overwrite', slot }), `overwrite-slot-${slotId}`, { c: 'span-damage', d: st === 'future_locked' })
                : null,
              st !== 'empty' && st !== 'future_locked'
                ? ib('删除', () => setPendingConfirm({ kind: 'delete', slot }), `delete-slot-${slotId}`, { c: 'span-damage dim-sm' })
                : null,
            ),
          );
        })}

        {pendingConfirm?.kind === 'overwrite'
          ? confirmBox(
              'overwrite-slot',
              `覆盖${pendingConfirm.slot.slotLabel}，请核对：`,
              '取消',
              '确认覆盖',
              () => noticeOf(s.saveToManualSlot(pendingConfirm.slot.slotId)),
              [`原：${pendingConfirm.slot.playerName ?? '未知'} · ${pendingConfirm.slot.realmName ?? ''}`, `新：${charVm.name} · ${charVm.realmName}`],
            )
          : null}

        {pendingConfirm?.kind === 'delete'
          ? confirmBox('delete-slot', formatSlotConfirmText('删除', pendingConfirm.slot), '取消', '确认删除', () => noticeOf(s.deleteSlot(pendingConfirm.slot.slotId)))
          : null}

        {dv('section-label', '跨设备备份')}
        {dv(
          'row-wrap',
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
        )}

        {exportedCode ? (
          <textarea readOnly rows={3} className="code-textarea" value={exportedCode} aria-label="已生成存档码" data-testid="wxm1-export-output" onFocus={(e) => e.currentTarget.select()} />
        ) : null}

        {showImportPanel ? (
          <Wxm1ImportBox
            inputTestId="wxm1-import-input"
            submitTestId="wxm1-import-submit-btn"
            ariaLabel="粘贴存档码恢复"
            onImportCode={(code) => noticeOf(s.importFromWxm1(code))}
            onImportJsonFile={(txt) => noticeOf(s.importFromJson(txt))}
          />
        ) : null}

        {dv('item-row', ib('返回首页（可开新档）', () => void s.returnToCreateScreen(), 'return-create-screen-btn', { c: 'sub-note' }))}
      </>
    );
  };

  return (
    <section
      className="overlay-sheet"
      style={{ ['--font-size-body' as string]: `${prefs.fontSizeBody}px` }}
      aria-label={headerTitle}
      data-testid={`overlay-sheet-${tab}`}
    >
      {dv(
        'sheet-header',
        dv('inline-row', !isCombatDisplayActive && SUB_TABS_UNDER_MORE.has(tab) ? cb('← 更多', () => onSelectOverlayTab('more'), 'back-to-more-btn') : null, sn('sheet-title', headerTitle)),
        cb(tab === 'replay' && isCombatDisplayActive ? '返回战局' : '返回', onClose, 'close-overlay-btn'),
      )}
      {feedbackMessage && tab !== 'replay' && tab !== 'ending' ? dvt('sub-note', 'overlay-feedback-banner', feedbackMessage) : null}
      {renderBody()}
    </section>
  );
}
