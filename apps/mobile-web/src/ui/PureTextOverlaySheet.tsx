import type { SkillDef, WeaponType } from '@wuxia/content-schema';
import {
  SKILL_SLOT_LABELS_ZH,
  computeFullFp,
  computeFullHp,
  derivePlayerStats,
  deriveSkillTier,
  formatCompactNumber,
  formatShichen,
  planTravelRoute,
  resolveCombatNpc,
  resolvePlayerItemDef,
  selectAsciiMap,
  selectCharacterTextSheet,
  selectEndingSummary,
  selectFlyAnchorsTextList,
  selectInventoryTextList,
  selectMapGuidance,
  selectNpcTextSheet,
  selectQuickLandmarks,
  selectRestMenuPreview,
  selectRoomQuickSummary,
  selectSkillsTextList,
  unpackMap,
  type GameState,
  type ManualStudyActionVM,
  type PendingIdlePreview,
  type SkillSlotKey,
  type SkillTeacherHint,
  type SkillTextItem,
  type SkillTier,
} from '@wuxia/engine';
import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  triggerJsonDownload,
  type BodyFontSizePx,
  type ThemeId,
} from '../platform/storage.js';
import { reloadForAppUpdate } from '../platform/updateCheck.js';
import {
  buildLiveResources,
  formatIdleRateSummary,
  getExternalInjuryShort,
  getInnerQiLabel,
  getInternalInjuryBand,
  getInternalInjuryLabel,
  uiCopy,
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
  pinLandmark,
  renderMoneyGuideBtns,
} from './ContextQuickTextRow.js';
import { bd, bdc, bn, cb, dm, dv, dvk, dvkt, dvt, fr, fsStyle, ib, ir, jn, mkOpts, pb, rb, rw, sb, sc, seg, sl, sn, snt, trunc } from './CyclingTextControl.js';
import { COMBAT_SPEED_OPTIONS, formatActiveMoveMeta, getFpPlusCycle } from './PureTextStatusHeader.js';
import { renderTextBlock } from './TextBlockView.js';
import { realmIndexToTierGroup } from './TextSpanButton.js';
import { stripOuterBrackets, useDirectConfirm } from './TwoStepConfirmPrompt.js';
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

const TAB_TITLES = unpackMap('character:人物属性 skills:武学 inventory:行囊 map:地图 journal:悬赏与传闻 help:玩法指南 settings:存档 more:更多 replay:战报回放 ending:终局卷轴') as Record<OverlayTab, string>;

const SKILL_SLOTS: readonly SkillSlotKey[] = ['unarmed', 'weapon', 'dodge', 'force', 'parry'];

const fcn = formatCompactNumber;

const TIER_ZH = '基础 入门 上乘 绝学'.split(' ');
const STAT_ZH = unpackMap('str:臂力 agi:敏捷 int:悟性 bon:根骨 face:容貌');

function shortenSkillBlockReason(r: string): string {
  if (r.startsWith('已满级')) return '已满级';
  if (r === '潜能不足') return '缺潜能';
  if (r.startsWith('已达师父传授上限')) return '师父已倾囊';
  const m = /(?:实战)?经验需?\s*≥\s*(\d+)|学费需\s*(\d+)\s*两/.exec(r);
  return m?.[1] ? `需经验 ${fcn(+m[1])}` : m?.[2] ? `需${fcn(+m[2])}两` : trunc(r, 10);
}

function fmtTeacherShort(h?: SkillTeacherHint, fb = '找师父学'): string {
  return !h ? fb : h.blockedReason ? shortenSkillBlockReason(h.blockedReason) : `找${h.nodeName}·${h.npcName}`;
}

const slotCh1 = (def: SkillDef | undefined, cat: string) =>
  (cat === 'weapon' && def?.weapon_type
    ? WEAPON_TYPE_LABELS[def.weapon_type]
    : cat === 'knowledge'
      ? '学'
      : cat === 'parry'
        ? '架'
        : SKILL_SLOT_LABELS_ZH[cat as SkillSlotKey])?.[0] ?? '武';

const tierSlotTag = (def: SkillDef | undefined, cat: string, tier: SkillTier) =>
  `[${TIER_ZH[tier]}·${slotCh1(def, cat)}]`;

const fmtDelta = (d: number) => (d ? sn(d > 0 ? 'span-heal' : 'span-damage', `(${d > 0 ? `+${d}` : d})`) : null);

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
  const [ask, clrConfirm, cf] = useDirectConfirm();
  const [exportedCode, setExportedCode] = useState<string | null>(null);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const send: typeof s.dispatchCommand = (cmd, opts) => {
    setLocalNotice(null);
    s.dispatchCommand(cmd, opts);
  };

  useEffect(() => {
    if (oshRef.current) oshRef.current.scrollTop = 0;
    clrConfirm();
    setLocalNotice(null);
    setExportedCode(null);
    setShowImportPanel(false);
  }, [tab]);

  const p = state.player;
  const charVm = selectCharacterTextSheet(state, registry);
  const derived = tab === 'character' || tab === 'skills' ? derivePlayerStats(p, registry) : null;
  const locationText = registry.getNode(state.currentNodeId)?.name ?? state.currentNodeId;
  const [, displayPot, , liveOverrides] = buildLiveResources(p, idle);

  const targetReplay =
    (s.selectedReplayBattleId ? combatReplays.find((r) => r.battleId === s.selectedReplayBattleId) : undefined) ??
    combatReplays[0];
  const repEnemy =
    targetReplay?.enemyName ??
    (state.activeCombat ? resolveCombatNpc(state, state.activeCombat.enemyId, registry)?.name : '');
  const headerTitle = tab === 'replay' ? (repEnemy ? `战报回放 · 对阵${repEnemy}` : '战报回放') : TAB_TITLES[tab];

  const noticeOf = (pr: Promise<{ message: string }>) => {
    void pr.then((r) => setLocalNotice(r.message));
  };
  const runBatch = (plan: InstantBatchInput) => {
    setLocalNotice(null);
    s.runInstantBatch(plan);
  };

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
        ['help', uiCopy(registry, 7, '属性·武学·战斗')],
        ['map', `${locationText} · 已去过 ${state.visitedNodeIds.length} 处`],
        [
          'journal',
          state.activeBounty
            ? `悬赏：${state.activeBounty.targetName}`
            : jn([endCount > 0 && `已通${endCount}结局`, activeRumorCount > 0 && `传闻${activeRumorCount}条`]) || '悬赏 · 传闻',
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
              ['配色', mkOpts<ThemeId>([['宣纸', 'paper'], ['夜墨', 'night'], ['古屏', 'terminal']]), 'theme', 'pref-theme'],
              ['字号', mkOpts<BodyFontSizePx>([['小', 15], ['中', 17], ['大', 19], ['特大', 21]]), 'fontSizeBody', 'pref-fontsize'],
              ['战斗速度', COMBAT_SPEED_OPTIONS, 'combatSpeed', 'pref-speed'],
            ] as const
          ).map(([lb, opts, k, pfx]) =>
            dvk('psr', pfx, sn('sn', lb), seg(opts as readonly { label: string; value: string | number }[], prefs[k], (v) => s.updatePreferences({ [k]: v }, { debounceSave: true }), pfx, lb)),
          ),
        ),
        pb('切换角色（返回登录页）', () => void s.returnToCreateScreen(), 'more-switch-character-btn', { c: 'mr-sw' }),
      );
    }

    if (tab === 'help') return <WuxiaGuideBody raw={registry.bundle.ui_guide} />;

    if (tab === 'character') {
      const restVm = selectRestMenuPreview(state, registry);
      const { derived: d, innate: inn } = charVm;
      const sg = (n: number | undefined, lb: string) => (n ? ` · ${lb} ${n > 0 ? `+${n}` : n}` : '');
      const fpTier = charVm.maxfp > 0 ? getFpPlusCycle(p, derived!).currentLabel : '';
      const charInBand = getInternalInjuryBand(charVm.maxhp, charVm.fullHp);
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
                ? `· 下一阶 ${charVm.nextRealmName}${charVm.realmScore !== undefined && charVm.nextRealmMinScore != null ? `（修为 ${charVm.realmScore}/${charVm.nextRealmMinScore}）` : ''}`
                : '· 最高境界',
            ),
          ),
        ),
        sl('状态'),
        sc(
          dv(
            '',
            `气血 ${getExternalInjuryShort(charVm.hp, charVm.fullHp, registry)}（${charVm.hp}/${charVm.maxhp}）`,
            charInBand
              ? fr(' ', sn(charInBand === 3 ? 'span-damage' : 'span-accent', `${getInternalInjuryLabel(charVm.maxhp, charVm.fullHp, registry)}（满血上限 ${charVm.fullHp}）`), ' ', restVm.heal.enabled ? ib('运功疗伤', () => send({ type: 'HEAL_INJURY' })) : sn('ds', `（${restVm.heal.disabledReason}）`))
              : null,
          ),
          charVm.maxfp > 0 || charVm.fullFp > 0
            ? dv('', `内力 ${getInnerQiLabel(charVm.fp, charVm.maxfp, registry)}（${charVm.fp}/${charVm.maxfp}）${fpTier ? ` · 运劲：${fpTier}` : ''}`)
            : null,
          dvt('ds', 'char-idle-rate-line', formatIdleRateSummary(restVm.idleRates, registry.balance.clock)),
        ),
        sl('角色属性'),
        sc(
          ...([['str', 'agi'], ['int', 'bon']] as const).map((pair) =>
            rw(...pair.map((k) => sn('nowrap', `${STAT_ZH[k]} ${d[k]}`, d[k] === inn[k] ? null : sn('ds', `（基础${inn[k]}）`)))),
          ),
          dvt('sn', 'char-gear-bonus-line', `装备加成：攻击 ${d.atk} · 防御 ${d.pdef}${sg(d.hit, '命中')}${sg(d.eva, '闪避')} · 出手${charVm.hitWeightLabel}`),
          dvt('sn', 'char-morals-line', `道德 ${charVm.morals}（${charVm.moralsLabel}${charVm.moralsHint ? ` · ${charVm.moralsHint}` : ''}）`),
          dm('正邪分界：侠义满 128 行正道，未满入暗榜'),
          charVm.sectPassives?.length ? dvt('span-heal ds', 'char-sect-passives', `门派被动：${charVm.sectPassives.join(' · ')}`) : null,
          charVm.masteryLines?.length
            ? dvt('span-heal ds', 'char-mastery-lines', charVm.masteryLines.map((ln, i) => dvk('', i, ln)))
            : null,
        ),
      );
    }

    if (tab === 'skills') {
      const d = derived!;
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
            const itDef = resolvePlayerItemDef(p, registry, e.itemId);
            if (itDef?.equip_slot === 'weapon' && itDef.weapon_type === wType && (!best || (itDef.equip_stats?.atk ?? 0) > best.atk)) {
              best = { id: e.itemId, name: itDef.name, atk: itDef.equip_stats?.atk ?? 0 };
            }
          }
        }
        return best
          ? ib(`装备${best.name}`, () => equipItem(best!.id), `${pfx}-equip-${best.id}`, { c: 'nowrap' })
          : ib('去行囊', () => onSelectOverlayTab('inventory'), `${pfx}-goto-inventory`, { c: 'nowrap' });
      };

      const renderLearnBtn = (sk: SkillTextItem) =>
        ib('请教', () => runBatch({ kind: 'learn', npcId: sk.teacherHint!.npcId, skillId: sk.skillId }), `inline-learn-${sk.skillId}`, { c: 'nowrap' });
      const guideTeacherBtn = (sk: SkillTextItem, cls = 'ds nowrap') => {
        const h = sk.teacherHint;
        return h && !h.inCurrentRoom && !h.canLearnNow && !h.blockedReason && h.nodeId
          ? ib(
              fmtTeacherShort(h),
              () => s.pinMapGuide({ id: `teacher:${h.npcId}`, title: h.npcName, nodeId: h.nodeId, npcId: h.npcId, hint: '向师父请教' }),
              `skill-guide-teacher-${sk.skillId}`,
              { c: cls },
            )
          : null;
      };

      const injuryNote = p.maxhp < d.fullHp ? dv('span-damage ms', uiCopy(registry, 8, '身负内伤，请先疗伤')) : null;
      if (!allSkills.length) return dv('dn', dv('', '尚未学武，去武馆找师父。'), teacherNode, injuryNote);

      const eq = p.equippedSkills;
      const newBadge = (id: string) => (s.newSkills.includes(id) ? fr(' ', sn('sk-new nowrap', '[新]')) : null);
      const equippedSlotRows = SKILL_SLOTS.filter((slot) => Boolean(eq[slot]));
      const curCapFp = eq.force ? d.fullFp : p.maxfp;

      return fr(
        !sectSkills.some((sk) => sk.level >= 1)
          ? dvt('soft-card sn', 'skills-basic-only-note', uiCopy(registry, 9, '暂按基本功应敌'))
          : fr(
              rb(sn('sc-l', '上场配招'), ib('自动配招', () => send({ type: 'AUTO_EQUIP_BEST' }), 'skills-auto-equip-btn')),
              equippedSlotRows.length > 0
                ? dvt(
                    'soft-card pf-cd',
                    'equipped-skill-slots',
                    equippedSlotRows.map((slot) => {
                      const eqId = eq[slot]!;
                      const eqDef = registry.getSkill(eqId);
                      const slotInfo = d.slots[slot];
                      const isW = slot === 'weapon' && slotInfo.degraded;
                      return dvkt(
                        'cl-row',
                        slot,
                        `skill-slot-row-${slot}`,
                        dv(
                          'sh-inf',
                          rb(
                            dv(
                              '',
                              sn('sn', `${SKILL_SLOT_LABELS_ZH[slot]} `),
                              bdc(`sk-t${eqDef ? deriveSkillTier(eqDef) : 0}`, eqDef?.name ?? eqId),
                              ` ${p.skills[eqId]?.level ?? 0}级`,
                              !slotInfo.degraded ? sn('ds', ` · 有效${slotInfo.effectiveLevel}`) : null,
                            ),
                            ib('卸下', () => equipSkill(slot, null)),
                          ),
                          slotInfo.degraded
                            ? rb(
                                <span className="span-damage ds" title={slotInfo.mismatchWarning}>
                                  {isW ? `未生效：${d.hasWeapon ? '兵刃不配套' : '缺配套兵刃'}` : slot === 'parry' ? '未配妥：暂按基本招架' : '未生效：槽位不配套'}
                                </span>,
                                isW ? renderWeaponBtn(eqDef?.weapon_type, 'skill-slot') : null,
                              )
                            : null,
                        ),
                      );
                    }),
                    equippedSlotRows.length < SKILL_SLOTS.length ? dvt('cl-row ds', 'skills-empty-slots-summary', uiCopy(registry, 10, '暂按基本功应敌')) : null,
                  )
                : dv('soft-card ds', uiCopy(registry, 11, '暂按基本功应敌')),
            ),
        rb(
          snt('sc-l', 'skills-list-header', `已学武功（${allSkills.length}）`),
          allSkills.some((sk) => sk.canPractice || sk.canStudyPot || Boolean(sk.teacherHint?.canLearnNow))
            ? seg(BATCH_GRANULARITY_OPTIONS, batchGranularity, setBatchGranularity, 'skills-batch', '练功方式', true, 'skills-batch-toggle')
            : null,
        ),
        charVm.masterySkillLine ? dvt('soft-card ds', 'skills-mastery-summary', charVm.masterySkillLine) : null,
        teacherNode,
        sectSkills.length > 0
          ? fr(
              sl('门派武功'),
              sectSkills.map((sk) => {
                const sid = sk.skillId;
                const def = registry.getSkill(sid);
                const slot = sk.slotCategory as SkillSlotKey;
                const isEq = eq[slot] === sid;
                const isParry = eq.parry === sid;
                const showParry = (slot === 'weapon' || slot === 'unarmed') && !isParry && sectSkills.filter((x) => x.slotCategory === 'weapon' || x.slotCategory === 'unarmed').length >= 2;
                const forceNote = slot === 'force' ? '装后可在「休整」免费打坐涨内力' : '';
                const canPot = !sk.hardBlockedReason && sk.allowPractice && !sk.canPractice && sk.canStudyPot;
                const canLearn = sk.teacherHint?.canLearnNow;
                const isCapBlk = sk.allowPractice && sk.hardBlockedReason?.startsWith('已追平');
                const cm = def?.combat_modifiers;
                const ss = registry.bundle.combat_prose?.ss?.[sid];
                const st = cm && (slot === 'weapon' || slot === 'unarmed') ? cm.kf_damage + cm.kf_ap + cm.kf_force + cm.kf_dp + cm.kf_pp : 0;
                const styleSeg = ss && st ? ` · ${ss}（招势 ${st}）` : ss ? ` · ${ss}` : st ? ` · 招势 ${st}` : null;
                const martialActives = def?.actives.filter((a) => a.kind === 'martial') ?? [];
                const wMiss = slot === 'weapon' && (!d.hasWeapon || def?.weapon_type !== d.weaponType);
                let pv: React.ReactNode[];
                if (slot === 'force') {
                  const pFp = computeFullFp(sk.effectiveLevel, p.exp, p.age, p.baseBon, d.mastery.extraFullFp);
                  const pHp = computeFullHp(Math.max(p.maxfp, pFp), p.age, d.sectHpBonus);
                  const idlePct = Math.round((def?.idle_rate_bonus ?? 0) * 100);
                  const capped = p.maxfp > 0 && pFp <= p.maxfp;
                  pv = [
                    `${capped ? '' : '可修'}内限${fcn(pFp)}`,
                    fmtDelta(isEq ? 0 : pFp - curCapFp),
                    capped ? `（已修${fcn(p.maxfp)}）` : null,
                    ` · 满血可达${fcn(pHp)}`,
                    fmtDelta(isEq ? 0 : pHp - computeFullHp(Math.max(p.maxfp, curCapFp), p.age, d.sectHpBonus)),
                    idlePct > 0 ? ` · 挂机+${idlePct}%` : null,
                    styleSeg,
                  ];
                } else {
                  pv = [
                    `有效修为 ${sk.effectiveLevel}`,
                    fmtDelta(isEq || wMiss ? 0 : sk.effectiveLevel - d.slots[slot].effectiveLevel),
                    styleSeg,
                    wMiss ? ` · 需持${slotCh1(def, slot)}` : null,
                    !isEq && slot === 'dodge' && sk.effectiveLevel >= 30 && d.slots.dodge.effectiveLevel < 30 ? ' · 解锁速行' : null,
                  ];
                }

                return dvk(
                  sk.tier >= 2 ? `soft-card sk-c${sk.tier}` : 'soft-card',
                  sid,
                  rb(
                    dv(
                      '',
                      bdc(`sk-t${sk.tier}`, sk.name),
                      ` ${sk.level}级 `,
                      sn(`ds nowrap sk-t${sk.tier}`, tierSlotTag(def, slot, sk.tier)),
                      newBadge(sid),
                      isEq || isParry ? fr(' ', sn('span-heal ds nowrap', '[已装配]')) : null,
                    ),
                    sn('ms nowrap', `进度 ${sk.progress}/${sk.nextThreshold}`),
                  ),
                  dm(isEq ? '生效：' : '装后：', ...pv),
                  martialActives.length > 0
                    ? dvt(
                        'ds',
                        `skill-actives-line-${sid}`,
                        martialActives.map((a) =>
                          dvk(
                            'sk-act',
                            a.id,
                            dv(
                              '',
                              bd(`绝招·${a.name}`),
                              `（${formatActiveMoveMeta(a.fp_cost, a.cooldown_rounds, a.consumes_turn === false, a.self_stun_rounds, sk.level < a.unlock_level ? a.unlock_level : 0)}）`,
                            ),
                            dv('', a.desc),
                          ),
                        ),
                      )
                    : null,
                  !isEq || showParry
                    ? rw(
                        !isEq
                          ? ib(
                              '装配',
                              () => {
                                equipSkill(slot, sid);
                                if (
                                  (slot === 'weapon' ? !wMiss : slot === 'unarmed' && !d.hasWeapon) &&
                                  (!eq.parry || (eq.parry !== sid && (registry.getSkill(eq.parry)?.parry_requires_matching_attack || d.slots.parry.degraded)))
                                ) {
                                  equipSkill('parry', sid);
                                }
                              },
                              `equip-skill-${sid}`,
                            )
                          : null,
                        showParry ? ib('设为招架', () => equipSkill('parry', sid), `equip-parry-${sid}`) : null,
                      )
                    : null,
                  dv(
                    'sk-a',
                    sk.hardBlockedReason
                      ? dvt(
                          'ds sh-inf',
                          `skill-hard-blocked-${sid}`,
                          `${isCapBlk ? '自练：' : ''}${sk.hardBlockedReason}`,
                          isCapBlk && !canLearn && sk.teacherHint
                            ? fr(' · 请教：', guideTeacherBtn(sk, 'ds') ?? fmtTeacherShort(sk.teacherHint))
                            : !sk.allowPractice && forceNote
                              ? ` · ${forceNote}`
                              : null,
                        )
                      : sk.allowPractice
                        ? sk.canPractice
                          ? ib('免费自练', () => runBatch({ kind: 'practice', skillId: sid }), `practice-skill-${sid}`)
                          : rw(
                              snt('ds', `practice-reason-${sid}`, `免费自练：${sk.practiceBlockedReason}`),
                              wMiss && sk.weaponType ? renderWeaponBtn(sk.weaponType, `sect-${sid}`) : null,
                            )
                        : sn(
                            'ds sh-inf',
                            canLearn
                              ? forceNote || '师父在场可请教'
                              : fr(guideTeacherBtn(sk, 'ds') ?? fmtTeacherShort(sk.teacherHint, '需找师父学'), forceNote ? ` · ${forceNote}` : null),
                          ),
                    canPot || canLearn
                      ? ir(
                          canPot ? ib('耗潜能练', () => runBatch({ kind: 'study_pot', skillId: sid }), `study-pot-skill-${sid}`, { c: 'sn nowrap' }) : null,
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
                    const sid = sk.skillId;
                    const def = registry.getSkill(sid);
                    const canLearn = Boolean(sk.teacherHint?.canLearnNow && !sk.hardBlockedReason);
                    const tBtn = !canLearn && !sk.hardBlockedReason ? guideTeacherBtn(sk) : null;
                    const rawReason = sk.hardBlockedReason ?? sk.teacherHint?.blockedReason;
                    const shortTag = sk.hardBlockedReason ? shortenSkillBlockReason(sk.hardBlockedReason) : fmtTeacherShort(sk.teacherHint);
                    const isLong = !canLearn && !tBtn && (shortTag.length > 7 || shortTag.endsWith('…'));
                    const prog = `进度 ${sk.progress}/${sk.nextThreshold}`;
                    const ps = def?.passive_stat_bonus;
                    const hc = def?.hp_cap_bonus;
                    const ls = def?.passive_lifesteal;
                    const [ok, txt] = ps?.divisor
                      ? [true, Math.floor(sk.level / ps.divisor) > 0 ? `${STAT_ZH[ps.stat]}+${Math.floor(sk.level / ps.divisor)}` : '']
                      : hc?.divisor
                        ? ((b) => [b > 0, b > 0 ? `满血+${b}` : `${hc.min_level}级${hc.min_age}岁增满血`] as const)(sk.level >= hc.min_level && p.age >= hc.min_age ? Math.floor((sk.level * p.baseBon) / hc.divisor) : 0)
                        : ls?.level_divisor
                          ? ((ml, pct) => [pct > 0, pct > 0 ? `吸血${pct}%` : `${ml}级起吸血`] as const)(ls.min_level ?? 1, sk.level >= (ls.min_level ?? 1) ? Math.round(Math.min(0.3, ls.max_ratio, sk.level / ls.level_divisor) * 100) : 0)
                          : [true, ''];
                    const pas = txt ? sn(ok ? 'ds span-heal nowrap' : 'ds nowrap', ` · ${txt}`) : null;
                    return dvkt(
                      'cl-row',
                      sid,
                      `${rpfx}-${sid}`,
                      dv(
                        'sh-inf',
                        dv(
                          '',
                          bdc(`sk-t${sk.tier}`, sk.name),
                          ` ${sk.level}级`,
                          sk.tier ? fr(' ', sn(`ds nowrap sk-t${sk.tier}`, tierSlotTag(def, sk.slotCategory, sk.tier))) : null,
                          newBadge(sid),
                          sk.tier ? null : fr(' ', sn('ds nowrap', `· ${prog}`), pas),
                        ),
                        sk.tier ? dm(prog, pas) : null,
                        isLong ? dm(rawReason ?? shortTag) : null,
                      ),
                      canLearn ? renderLearnBtn(sk) : tBtn ?? (isLong ? null : <span className="ds nowrap" title={rawReason}>{shortTag}</span>),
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
              const acts: React.ReactNode[] = [];
              if (it.equippable && !it.equipped) acts.push(ib('穿戴', () => equipItem(it.itemId), `equip-item-${it.itemId}`));
              if (it.usableOutOfCombat) acts.push(ib('使用', () => send({ type: 'USE_ITEM', itemId: it.itemId }), `use-item-${it.itemId}`));
              for (const m of it.manualActions ?? []) {
                acts.push(
                  ib(
                    `研读《${m.skillName}》${m.currentLevel}/${m.maxLevel}`,
                    () => (m.willJoinFreePractitioner ? ask(`m_${it.itemId}`, 'study-manual-xiaoyao', [`未拜师研读《${m.skillName}》将自立「逍遥散人」（日后仍可拜入六派），确认？`, '取消', '确认研读'], () => studyManual(m)) : studyManual(m)),
                    `study-manual-${it.itemId}-${m.skillId}`,
                    { d: !m.canStudy, k: `${it.itemId}_${m.skillId}` },
                  ),
                );
              }
              if (it.droppable && !it.equipped) acts.push(ib('丢弃', () => ask(`d_${it.itemId}`, 'drop-item-confirm', [`丢弃【${it.name}】×1？（可去当铺换银）`, '保留', '确认丢弃'], () => send({ type: 'DROP_ITEM', itemId: it.itemId, count: 1 })), `drop-item-${it.itemId}`, { c: 'span-damage' }));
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
                sb(it.effectBrief ? it.desc.replace(/（\+[^）]+）(?=。?$)/, '') : it.desc),
                acts.length ? rw(...acts) : null,
                Object.entries(reasons).map(([reason, names], idx) =>
                  dvk(
                    'ds',
                    `m_dis_${idx}`,
                    it.manualActions && names.length === it.manualActions.length && names.length > 1 ? `研读受阻：${reason}` : `研读${names.join('、')}：${reason}`,
                  ),
                ),
                cf(`d_${it.itemId}`),
                cf(`m_${it.itemId}`),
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
      const landmarks = selectQuickLandmarks(state, registry);
      const recFlyAnchorId = selectMapGuidance(state, registry, { pinned: s.pinnedGuide, activeGuideId: s.activeGuideId }).active?.route.fly?.anchorId ?? null;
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
                    fr(sn('cp-d', `${COMPASS_DIR_LABELS[ex.dir] ?? ex.dir}·`), sn('cp-n', ex.label)),
                    () => send({ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir }),
                    `map-exit-${ex.targetNodeId}`,
                    { d: !ex.enabled, t: ex.disabledReason, c: 'compass-btn', k: `${ex.dir}_${ex.targetNodeId}_${idx}` },
                  ),
                ),
              ),
            )
          : (() => {
              const curRegId = registry.getRegionForNode(state.currentNodeId)?.region_id;
              return dvt(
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
                  const sects = registry.sectsMeta.flatMap((m) => (sids.has(m.id) ? [m.name] : []));
                  const isCurReg = curRegId === region.region_id;
                  const targetNode = region.nodes.find((n) => n.fly_anchor) ?? region.nodes[0];
                  const regRoute = !isCurReg && targetNode ? planTravelRoute(state, targetNode.id, registry) : null;
                  return dvkt(
                    'fl-row',
                    region.region_id,
                    `world-region-${region.region_id}`,
                    dv(
                      'sh-inf',
                      dv('', bd(region.region_name), isCurReg ? sn('span-accent ds', ' · 当前在此') : null),
                      sects.length > 0 ? dm(`门派：${sects.join('、')}`) : null,
                    ),
                    dv(
                      'sh-act',
                      sn('ms nowrap', `已去过 ${visited}/${region.nodes.length} 处`),
                      isCurReg || !targetNode
                        ? null
                        : regRoute?.mode === 'unreachable'
                          ? sn('ds nowrap', '暂未通路')
                          : ib('引路', () => s.pinMapGuide({ id: `reg:${region.region_id}`, title: region.region_name, nodeId: targetNode.id }), `world-region-guide-${region.region_id}`, { c: 'nowrap' }),
                    ),
                  );
                }),
              );
            })(),
        landmarks.length > 0
          ? dvt(
              '',
              'map-quick-landmarks',
              sl('常用地标'),
              rw(
                landmarks.map((lm) => {
                  const isCur = lm.nodeId === state.currentNodeId;
                  return pb(
                    `${lm.label}${isCur ? '·当前' : ''}`,
                    () => pinLandmark(s, lm),
                    `map-landmark-${lm.id}`,
                    { k: lm.id, d: isCur, a: s.pinnedGuide?.id === `lm:${lm.id}`, t: `${lm.nodeName}（${lm.route.stepSummary}）` },
                  );
                }),
              ),
            )
          : null,
        anchors.length > 0
          ? dvt(
              '',
              'fly-anchor-list',
              sl(`轻功速行（已去过 ${anchors.length} 处）`),
              anchors.map((a) => {
                const req = `需轻功 ${a.minDodgeEffLv} 级 · 耗 ${a.fpCost} 内力`;
                const isRec = Boolean(!a.isCurrent && a.enabled && recFlyAnchorId === a.anchorId);
                return dvk(
                  isRec ? 'fl-row is-guide' : 'fl-row',
                  a.anchorId,
                  dv('sh-inf', dv('', bd(a.label), a.regionName ? sn('ds', ` · ${a.regionName}`) : null, isRec ? sn('span-accent ds', ' · 推荐') : null), dm(a.isCurrent ? '当前所在' : a.enabled ? req : (a.disabledReason ?? req))),
                  pb(a.isCurrent ? '当前所在' : '前往', () => send({ type: 'FLY_TO_ANCHOR', anchorId: a.anchorId }), `fly-anchor-${a.anchorId}`, { d: !a.enabled }),
                );
              }),
            )
          : null,
      );
    }

    if (tab === 'journal') {
      const replays = combatReplays.filter((r) => r.rounds.length > 0);
      const activeRumors: typeof state.rumors = [];
      const resolvedRumors: typeof state.rumors = [];
      for (const r of state.rumors) (r.status === 'resolved' ? resolvedRumors : activeRumors).push(r);
      const steleCount = state.keyCollectibles.filter((id) => id.includes('stele')).length;
      const bounty = state.activeBounty ?? null;
      const completedEndings = state.completedEndings ?? [];
      const guidance = selectMapGuidance(state, registry, { pinned: s.pinnedGuide, activeGuideId: s.activeGuideId });
      const bountyTarget = guidance.targets.find((t) => t.kind === 'bounty') ?? null;
      const rumorGuideById = new Map(guidance.targets.filter((t) => t.kind === 'rumor').map((t) => [t.id.slice(6), t]));
      const emptyBtns = !bounty ? renderMoneyGuideBtns(s, state, 'journal-guide') : [];
      const hasStreak = Boolean(bounty && (Number(state.vars['bounty_streak'] ?? 0) > 0 || (bounty.streakRank ?? 1) > 1));
      const trackBtn = (id: string, tid: string) =>
        guidance.active?.id === id
          ? snt('span-accent ds nowrap', `${tid}-tracking`, '追踪中')
          : ib('引路', () => s.cycleMapGuide(id), tid, { c: 'nowrap' });

      return fr(
        rb(sn('sn', `已访 ${state.visitedNodeIds.length} 处`), steleCount > 0 || state.rumors.some((r) => r.text.includes('玄岳古碑')) ? snt('ms span-emphasis', 'journal-steles-progress', `玄岳古碑 ${steleCount} / 6`) : null),
        bounty
          ? dvt(
              'soft-card gt',
              'journal-active-bounty-card',
              rb(
                bd(`${bounty.track === 'righteous' ? '官府通缉' : '暗榜悬赏'}（第${bounty.streakRank ?? 1}/5环） · ${bounty.targetTitle} ${bounty.targetName}`),
                ir(
                  bountyTarget ? trackBtn(bountyTarget.id, 'journal-bounty-guide') : null,
                  ib('放弃悬赏', () => ask('b', 'abandon-bounty', [`放弃【${bounty.targetName}】悬赏？（${bounty.status === 'completed' ? '将失奖励！' : '可重接'}${hasStreak ? '，且将重置连缉至第1环' : ''}）`, '继续', '确认放弃'], () => send({ type: 'ABANDON_BOUNTY' })), 'journal-abandon-bounty-btn', { c: 'span-damage ms nowrap' }),
                ),
              ),
              sb(`地点：${((rn) => (rn ? `${rn}·` : ''))(registry.getRegionForNode(bounty.targetNodeId)?.region_name)}${bounty.targetNodeName} · ${bounty.status === 'completed' ? `已击败，回【${registry.getNpc(bounty.issuerNpcId)?.name ?? bounty.issuerNpcId}】领赏` : '追缉中'}${bountyTarget ? ` · ${bountyTarget.stepSummary}` : ''}`),
              dm(`奖励：银两 ${bounty.rewardGold} 两 · 实战经验 ${bounty.rewardExp} · 潜能 ${bounty.rewardPot}`),
              cf('b'),
            )
          : emptyBtns.length
            ? dvt('soft-card gt rb', 'journal-empty-bounty-guide', sn('sn', '暂无悬赏'), ir(...emptyBtns))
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
              activeRumors.length > 0
                ? dvt(
                    'soft-card pf-cd',
                    'journal-active-rumors',
                    activeRumors.map((r) => {
                      const rg = rumorGuideById.get(r.id);
                      return dvk(
                        'cl-row',
                        r.id,
                        dv('sh-inf', dv('', r.text), rg ? dm(`${rg.title} · ${rg.nodeName} · ${rg.stepSummary}`) : null),
                        rg ? trackBtn(rg.id, `journal-rumor-guide-${r.id}`) : null,
                      );
                    }),
                  )
                : dv('dn', '无新传闻。'),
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
      const evm = s.activeEnding ?? (state.completedEndings?.at(-1) ? selectEndingSummary(state, state.completedEndings.at(-1)!, registry) : null);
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
                sb(`道德：${evm.morals}（${evm.moralsLabel}） · 实战经验：${fcn(charVm.exp)}`),
                evm.customWeaponName ? sb(`本命神兵：${evm.customWeaponName}`) : null,
                dm(`足迹：${evm.visitedCount} 处 · 悬赏：${evm.bountiesCompleted} 次`),
              ),
              dv('ed-act', bn('pi-b', '继续游历江湖', onClose, 'ending-continue-btn'), pb('再开一局', () => ask('e', 'ending-restart-confirm', ['返回登录页开新局？', '留下', '确认重开'], () => void s.returnToCreateScreen()), 'ending-restart-btn')),
              cf('e'),
            ),
      );
    }

    return fr(
      sl('本地存档'),
      slotSummaries.map((slot) => {
        const { slotId, slotLabel, status: st } = slot;
        const isCurrent = s.activeSlotId === slotId;
        const isEmpty = st === 'empty';
        const isLock = st === 'future_locked';
        return dvk(
          'soft-card rb',
          slotId,
          dv(
            'sh-inf',
            dv('', bd(slotLabel), isCurrent ? snt('span-heal ds', `active-slot-badge-${slotId}`, ' 当前使用中') : null),
            sb(isEmpty ? sn('dn', '空') : st === 'ok' ? formatSlotSummaryLine(slot, true) : sn('span-damage', slot.warn)),
          ),
          dv(
            'ir sl-a',
            st === 'ok' && !isCurrent ? ib('切换', () => noticeOf(s.loadFromSlot(slotId)), `load-slot-${slotId}`) : null,
            isEmpty || isCurrent ? ib('保存', () => noticeOf(s.saveToManualSlot(slotId)), `save-slot-${slotId}`) : null,
            !isEmpty && !isCurrent
              ? ib(
                  isLock ? '高版本' : '覆盖',
                  () => ask('s', 'overwrite-slot', [`覆盖${slotLabel}，请核对：`, '取消', '确认覆盖'], () => noticeOf(s.saveToManualSlot(slotId)), [`原：${jn([slot.playerName ?? '未知', slot.realmName])}`, `新：${charVm.name} · ${charVm.realmName}`]),
                  `overwrite-slot-${slotId}`,
                  { c: 'span-damage', d: isLock },
                )
              : null,
            !isEmpty && !isLock
              ? ib('删除', () => ask('s', 'delete-slot', [formatSlotConfirmText('删除', slot), '取消', '确认删除'], () => noticeOf(s.deleteSlot(slotId))), `delete-slot-${slotId}`, { c: 'span-damage ds' })
              : null,
          ),
        );
      }),
      cf('s'),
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
      style={fsStyle(prefs.fontSizeBody)}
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
        (localNotice ?? s.overlayFeedback ?? s.noticeBanner) && tab !== 'replay' && tab !== 'ending'
          ? dvt('ofb', 'overlay-feedback-banner', localNotice ?? s.overlayFeedback ?? s.noticeBanner)
          : null,
      )}
      {renderBody()}
    </section>
  );
}
