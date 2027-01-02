import type { WeaponType } from '@wuxia/content-schema';
import {
  DIR_HINT_ZH,
  WEAPON_TYPE_LABELS_ZH,
  derivePlayerStats,
  formatCompactNumber,
  formatCustomWeaponSummary,
  resolveCombatNpc,
  selectCombatTextDeck,
  selectInventoryTextList,
  selectMapGuidance,
  selectNextStepHint,
  selectNpcTextSheet,
  selectQuickLandmarks,
  selectRestMenuPreview,
  selectRoomQuickSummary,
  selectSkillsTextList,
  validateCustomWeaponBaseName,
  wcExt,
  type BatchGranularity,
  type GameCommand,
  type GameState,
  type PendingIdlePreview,
  type QuickLandmarkVM,
  type RoomQuickExitItem,
  type SkillSlotKey,
} from '@wuxia/engine';
import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  buildLiveResources,
  formatIdleRateSummary,
  mergePt,
  uiCopy,
  type GameStoreState,
  type NpcDrawerFocusSection,
} from '../store/gameStore.js';
import { CyclingTextControl, bd, bn, cb, dm, dv, dvk, dvt, fr, ib, ir, jn, mkOpts, pb, rb, rw, sb, sc, seg, sl, sn, snt, trunc } from './CyclingTextControl.js';
import { collectCombatStatusItems, formatActiveMoveMeta, getFpPlusCycle } from './PureTextStatusHeader.js';
import { useDirectConfirm } from './TwoStepConfirmPrompt.js';

export interface ContextQuickTextRowProps {
  s: GameStoreState;
  state: GameState;
  idle?: PendingIdlePreview | null;
}

export const LEARN_GRANULARITY_OPTIONS = mkOpts<BatchGranularity>([['学满', 'until_stop'], ['升1级', 'one_step']]);
export const BATCH_GRANULARITY_OPTIONS = mkOpts<BatchGranularity>([['连升', 'until_stop'], ['升1级', 'one_step']]);

export const WEAPON_TYPE_LABELS = WEAPON_TYPE_LABELS_ZH;

const FORGE_WEAPON_TYPE_OPTIONS: ReadonlyArray<{ label: string; value: WeaponType }> = Object.entries(
  WEAPON_TYPE_LABELS,
).map(([value, label]) => ({ label, value: value as WeaponType }));

export const COMPASS_DIR_LABELS: Record<string, string> = { ...DIR_HINT_ZH, enter: '进', out: '出' };

const TIER_SHORT = ['', '入·', '上·', '绝·'] as const;

const fcn = formatCompactNumber;

export const pinLandmark = (s: GameStoreState, lm: QuickLandmarkVM) =>
  s.pinMapGuide({ id: `lm:${lm.id}`, title: lm.label, nodeId: lm.nodeId, npcId: lm.npcId });

export function renderMoneyGuideBtns(
  s: GameStoreState,
  state: GameState,
  pfx: string,
): React.JSX.Element[] {
  const lms = selectQuickLandmarks(state, s.registry);
  const b = lms.find((l) => l.category === 'bounty');
  const e = lms.find((l) => l.category === 'escort');
  return [
    b ? ib('引路接悬赏', () => pinLandmark(s, b), `${pfx}-bounty-btn`, { c: 'nowrap', k: 'b' }) : null,
    e ? ib('引路去护镖', () => pinLandmark(s, e), `${pfx}-escort-btn`, { c: 'nowrap', k: 'e' }) : null,
  ].filter(Boolean) as React.JSX.Element[];
}

function helpList(tid: string, title: string, rows: ReadonlyArray<false | null | undefined | readonly [string, string]>) {
  return dvt('', tid, sl(title), rows.flatMap((r, i) => (r ? [dvk('ds', i, bd(r[0]), `：${r[1]}`)] : [])));
}

function drawerBox(
  testId: string,
  header: React.ReactNode,
  children: React.ReactNode,
  onClose: () => void,
  panelRef?: React.RefObject<HTMLDivElement | null>,
  extraAct?: React.ReactNode,
): React.JSX.Element {
  return (
    <div ref={panelRef} className="qd-box" data-testid={testId}>
      {dv('rb qd-hd', dv('', header), ir( extraAct, cb('收起', onClose, undefined, { c: 'drawer-close-btn' })))}
      {children}
    </div>
  );
}

export function ContextQuickTextRow({
  s,
  state,
  idle = null,
}: ContextQuickTextRowProps): React.JSX.Element | null {
  const { registry, quickDrawer, batchGranularity, isPlayingBeats, pMeta, autoCombatActive, acMsg, toggleQuickDrawer: onToggleDrawer } = s;
  const wx = (i: number, fb: string, ...a: (string | number)[]) => wcExt(registry, i, fb, ...a);
  const uc = (i: number, fb: string) => uiCopy(registry, i, fb);
  const send = (cmd: GameCommand, opts?: { debounceSave?: boolean }) => s.dispatchCommand(cmd, opts);
  const [ask, clrConfirm, cf] = useDirectConfirm();
  const [forgeWeaponType, setForgeWeaponType] = useState<WeaponType>('sword');
  const [forgeBaseName, setForgeBaseName] = useState('');
  const [showSparPicker, setShowSparPicker] = useState(false);

  const p = state.player;
  const eq = p.equippedSkills;
  const qk = quickDrawer?.kind;
  const npcDrawer = quickDrawer?.kind === 'npc' ? quickDrawer : null;
  const activeNpcDrawerId = npcDrawer?.npcId ?? null;
  const activeNpcFocusSection: NpcDrawerFocusSection | undefined = npcDrawer?.focusSection;
  const npcDrawerPanelRef = useRef<HTMLDivElement | null>(null);
  const npcFocusSectionRef = useRef<HTMLDivElement | null>(null);
  const currentCustomWeaponType = p.customWeapon?.weaponType;

  useEffect(() => {
    clrConfirm();
    setShowSparPicker(false);
    setForgeBaseName('');
    setForgeWeaponType(currentCustomWeaponType ?? 'sword');
  }, [activeNpcDrawerId, currentCustomWeaponType, Boolean(p.pendingCustomWeapon)]);

  useEffect(() => {
    if (!activeNpcDrawerId) return;
    if (npcDrawerPanelRef.current) npcDrawerPanelRef.current.scrollTop = 0;
    if (activeNpcFocusSection && npcFocusSectionRef.current) npcFocusSectionRef.current.scrollIntoView?.({ block: 'nearest' });
  }, [activeNpcDrawerId, activeNpcFocusSection]);

  if (state.activeDialogue !== null) return null;

  const ac = state.activeCombat;
  const closeDrawer = () => onToggleDrawer(null);
  const sr = s.sparRun;
  const sparWl = (r: NonNullable<typeof sr>) => `胜${r.wins} 负${r.losses}${r.draws ? ` 平${r.draws}` : ''}`;
  const stopBtn = (label: string, onClick: () => void, tid: string, active = true) =>
    pb(label, onClick, tid, { a: active, c: 's-b' });
  const barSec = (al: string, tid: string, rowTid: string | undefined, text: string, ...btns: React.ReactNode[]) => (
    <section className="cdk" aria-label={al} data-testid={tid}>
      {rowTid ? dvt('cdr', rowTid, sn('sn sh-inf nsh', text), ...btns) : dv('cdr', sn('sn sh-inf nsh', text), ...btns)}
    </section>
  );

  if ((ac === null || ac.phase === 'post_combat_choice') && isPlayingBeats && pMeta !== null) {
    return barSec('招式播放中', 'combat-finishing-deck', undefined, wx(506, '播招中…'), stopBtn('跳过动画', s.fastForwardBeats, 'combat-skip-beats-btn', false), sr ? stopBtn('停止连磋', () => s.stopContinuousSpar(), 'combat-stop-spar-btn') : null);
  }
  if (ac === null && sr !== null) {
    return barSec(wx(518, '连磋中'), 'combat-command-deck', 'combat-spar-between-bar', wx(407, '连磋中', sr.done, sr.target, sparWl(sr)), stopBtn('停止连磋', () => s.stopContinuousSpar(), 'combat-stop-spar-btn'));
  }

  const derived = derivePlayerStats(p, registry);
  if (ac !== null) {
    const deck = selectCombatTextDeck(state, registry);
    if (!deck) return null;
    if (deck.phase === 'post_combat_choice') return dv('context-dock', dvt('cq-r', 'post-combat-footer-hint', sn('sn', wx(408, '请选生死'))));
    if (autoCombatActive && deck.phase === 'active') {
      return barSec(
        sr ? wx(519, '连磋中') : wx(505, '自动托管'), 'combat-command-deck', 'combat-auto-bar',
        sr ? wx(409, '连磋中', sr.current, sr.target, sr.done > 0 ? sparWl(sr) : '自动出招中') : wx(410, '托管中', pMeta?.round ?? deck.round),
        sr ? stopBtn('停止连磋', () => s.stopContinuousSpar(), 'combat-stop-spar-btn') : stopBtn('停止自动', () => s.stopAutoCombat(), 'combat-stop-auto-btn'),
      );
    }
    const { specials, attackAction, fleeAction } = deck, isSparMode = ac.mode === 'spar', isBal = state.config.combatFreeActionMode === 'balanced';
    const combatItems = isSparMode ? [] : selectInventoryTextList(state, registry).items.filter((i) => i.usableInCombat);
    const switchableSkills = selectSkillsTextList(state, registry).filter((sk) => !sk.isBasic && sk.slotCategory !== 'knowledge');
    const hasFp = p.maxfp > 0 || p.fp > 0, hasFpPlus = hasFp && deck.fpPlusCycle.options.length > 1;
    const hasSwitchSkills = switchableSkills.some((sk) => {
      const slot = sk.slotCategory as SkillSlotKey;
      return eq[slot] !== sk.skillId || ((slot === 'weapon' || slot === 'unarmed') && eq.parry !== sk.skillId && (!registry.getSkill(sk.skillId)?.parry_requires_matching_attack || derived.attackSlot.activeSkill?.id === sk.skillId));
    });
    const needsRow2 = hasFpPlus || combatItems.length > 0 || hasSwitchSkills;
    const toggleCombatSub = (kind: 'combat_items' | 'combat_switch') => onToggleDrawer(qk === kind ? null : { kind });
    const fleeBtn = pb(fleeAction.label, () => send(fleeAction.command), 'combat-flee-btn', { ad: !fleeAction.enabled, t: fleeAction.disabledReason });
    const freeActDesc = isBal ? wx(475, '每合限1') : '不耗回合';
    let combatHelpNode: React.JSX.Element | null = null;
    if (qk === 'combat_help') {
      const pf = isPlayingBeats ? s.pFrame : null;
      const [hHp, hMaxHp, cFullHp, hFp, hMaxFp] = pf ? [pf.actorHp, pf.actorMaxHp, pf.actorFullHp, pf.actorFp, pf.actorMaxFp] : [p.hp, p.maxhp, derived.fullHp, p.fp, p.maxfp];
      const ctrlNotes: ReadonlyArray<false | readonly [string, string]> = [
        [attackAction.label, deck.playerStunRounds > 0 ? '定身跳过' : '已装招出招'],
        hasFp && ['吸气', wx(isBal ? 411 : 412, '耗内回血')],
        ['自动', wx(479, '自动托管')],
        hasFpPlus && ['加力', wx(474, '加力增伤')],
        combatItems.length > 0 && ['吃药', wx(isBal ? 413 : 414, '服药回血')],
        hasSwitchSkills && ['换招', wx(476, '战中切招', isBal ? '每合限1' : '免合')],
        [fleeAction.label, wx(isSparMode ? 415 : 416, isSparMode ? '收手复原' : '撤出此战')],
        [`${isPlayingBeats ? '快进/' : ''}回放/速度`, '战报/切速'],
      ];
      const statusNotes = collectCombatStatusItems(ac, deck.enemyName, pf ? pf.activeStatusLabels : null), postureNotes: Array<readonly [string, string]> = [], ptBank = registry.bundle.combat_prose?.pt;
      if (ptBank) {
        const curPt = mergePt(s.lastPt, pf), tHp = pf ? pf.targetHp : ac.enemyHp;
        for (const [code, hp, pfx] of [[curPt[0], hHp, '自身'], [curPt[1], tHp, deck.enemyName]] as const) if (hp > 0 && code >= 1 && code <= ptBank.length) { const [w, d] = ptBank[code - 1]!; postureNotes.push([`${pfx}${w}`, d]); }
      }
      combatHelpNode = drawerBox(
        'combat-help-drawer', bd('战斗说明'),
        fr(
          dvt('ms', 'combat-help-vitals', wx(417, '气血{0}/{1}', hHp, hMaxHp, hMaxHp < cFullHp ? `（全盛 ${cFullHp}）` : '', hFp, hMaxFp)),
          dvt('', 'combat-help-specials', sl('本战绝招'), dvt('ds', 'combat-help-special-howto', uc(0, '武学装配招式')), specials.length ? specials.map((sp) => dvk('it', sp.activeId, dv('', sn('special-tag', '绝'), ' ', bd(sp.name), ' ', sn('ds', `（${sp.skillName}）`)), dm(formatActiveMoveMeta(sp.fpCost, sp.cooldownRounds, sp.costTag === '·免', sp.selfStunRounds, 0, sp.enabled ? '可用' : sp.disabledReason)), sb(sp.desc))) : dm(uc(1, '未装门派武功'))),
          helpList('combat-help-controls', '本战操作', ctrlNotes),
          statusNotes.length ? helpList('combat-help-statuses', '当前状态', statusNotes) : null,
          postureNotes.length ? helpList('combat-help-postures', '当前态势', postureNotes) : null,
        ),
        closeDrawer,
      );
    }

    return fr(
      combatHelpNode,
      qk === 'combat_items' ? drawerBox('combat-items-drawer', fr(bd('吃药'), ' ', sn('ds', freeActDesc)), rw(combatItems.map((it) => pb(`${it.name} ×${it.quantity}${it.effectBrief ? ` · ${it.effectBrief}` : ''}`, () => send({ type: 'COMBAT_USE_ITEM', itemId: it.itemId }), `combat-item-${it.itemId}`, { k: it.itemId }))), closeDrawer) : null,
      qk === 'combat_switch' ? drawerBox('combat-switch-drawer', fr(bd('战中换招'), ' ', sn('ds', freeActDesc)), rw(switchableSkills.flatMap((sk) => { const slot = sk.slotCategory as SkillSlotKey, isP = eq[slot] === sk.skillId, isR = eq.parry === sk.skillId; return [pb(isP ? `卸下${sk.name}` : `装配${sk.name}`, () => send({ type: 'COMBAT_SWITCH_SKILL', slot, skillId: isP ? null : sk.skillId }), `combat-switch-primary-${sk.skillId}`, { k: `p_${sk.skillId}` }), sk.slotCategory === 'weapon' || sk.slotCategory === 'unarmed' ? pb(isR ? `卸招架(${sk.name})` : `设招架(${sk.name})`, () => send({ type: 'COMBAT_SWITCH_SKILL', slot: 'parry', skillId: isR ? null : sk.skillId }), `combat-switch-parry-${sk.skillId}`, { k: `r_${sk.skillId}` }) : null]; })), closeDrawer) : null,
      <section className="cdk" aria-label={wx(520, '战斗指令')} data-testid="combat-command-deck">
        {acMsg ? dvt('span-damage ds', 'combat-auto-notice', acMsg) : null}
        {specials.length > 0 ? (
          <div className={`cs-g${specials.length === 1 ? ' is-single' : ''}`} data-testid="combat-specials-row" onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); if (qk !== 'combat_help') onToggleDrawer({ kind: 'combat_help' }); }}>
            {specials.map((sp) => {
              const { activeId: aid, enabled, disabledReason, name, command, desc } = sp, dr = disabledReason ?? '';
              const meta = enabled ? jn([sp.fpCost ? `${sp.fpCost}内` : '', sp.costTag === '·免' && '免合', sp.selfStunRounds ? `自定${sp.selfStunRounds}合` : ''], '·') : dr.startsWith('已缴械') ? '已缴械' : dr.replace(/^冷却/, '冷');
              return cb(fr(sn('ir', sn('special-tag', '绝'), bd(name)), meta ? sn('ds', meta) : null), () => send(command), `combat-special-item-${aid}`, { k: aid, ad: !enabled, t: disabledReason ?? desc });
            })}
          </div>
        ) : null}
        {dvt('cdr', 'combat-deck-row-1', pb(attackAction.label, () => send(attackAction.command), 'combat-attack-btn'), hasFp ? pb(deck.inhaleAction.label, () => send(deck.inhaleAction.command), 'combat-inhale-btn', { ad: !deck.inhaleAction.enabled, t: deck.inhaleAction.disabledReason }) : null, pb('自动', s.startAutoCombat, 'combat-auto-btn'), !needsRow2 ? fleeBtn : null)}
        {needsRow2 ? dvt('cdr', 'combat-deck-row-2', hasFpPlus ? <CyclingTextControl options={deck.fpPlusCycle.options} currentValue={deck.fpPlusCycle.currentValue} className="ca-b is-pill" testId="combat-fp-plus-cycle" onSelectImmediate={(value) => send({ type: 'SET_FP_PLUS', value }, { debounceSave: true })} /> : null, combatItems.length > 0 ? pb('吃药', () => toggleCombatSub('combat_items'), 'combat-items-btn', { a: qk === 'combat_items' }) : null, hasSwitchSkills ? pb('换招', () => toggleCombatSub('combat_switch'), 'combat-switch-btn', { a: qk === 'combat_switch' }) : null, fleeBtn) : null}
      </section>,
    );
  }

  const [liveExp, livePot, liveGold, liveOverrides] = buildLiveResources(p, idle);

  const roomSummary = selectRoomQuickSummary(state, registry);
  const restVm = selectRestMenuPreview(state, registry, liveOverrides);
  const nextStepHint = selectNextStepHint(state, registry, liveOverrides);
  const guidance = selectMapGuidance(state, registry, { pinned: s.pinnedGuide, activeGuideId: s.activeGuideId });
  const guide = guidance.active && (guidance.active.kind === 'pin' || p.hp * 100 >= derived.fullHp * 40) ? guidance.active : null;
  const npcSheet = npcDrawer ? selectNpcTextSheet(state, npcDrawer.npcId, registry, liveOverrides) : null;
  const hasAnyInjury = p.hp < p.maxhp || p.maxhp < derived.fullHp;
  const openHelp = () => s.setActiveOverlay('help');

  const exitsByDir: Record<string, RoomQuickExitItem[]> = {};
  for (const ex of roomSummary.exits) (exitsByDir[ex.dir] ??= []).push(ex);

  const seenExitTargets = new Set<string>();
  let backMarked = false;

  const compassBtn = (
    key: string,
    tid: string,
    label: React.ReactNode,
    onClick: () => void,
    isBack?: boolean,
    dir?: string,
    disabled?: boolean,
    title?: string,
    isGuide?: boolean,
    ariaLabel?: string,
  ) => (
    <button
      key={key}
      type="button"
      disabled={disabled}
      className={isGuide ? 'ca-b compass-btn is-guide' : 'ca-b compass-btn'}
      title={title}
      aria-label={ariaLabel}
      data-testid={tid}
      data-dir={dir}
      data-back={isBack ? 'true' : undefined}
      onClick={onClick}
    >
      {label}
    </button>
  );

  const renderDirList = (dir: string) => {
    const list = exitsByDir[dir] ?? [];
    return list.map((ex, idx) => {
      const first = !seenExitTargets.has(ex.targetNodeId);
      seenExitTargets.add(ex.targetNodeId);
      const isBack = !backMarked && ex.targetNodeId === roomSummary.backLink?.targetNodeId;
      if (isBack) backMarked = true;
      const w = COMPASS_DIR_LABELS[ex.dir] ?? ex.dir;
      const isGuide = Boolean(guide?.route.mode === 'walk' && guide.route.firstDir === ex.dir && guide.route.firstHopId === ex.targetNodeId);
      return compassBtn(
        `${ex.dir}_${ex.targetNodeId}_${idx}`,
        first ? `quick-exit-${ex.targetNodeId}` : `quick-exit-${ex.targetNodeId}-${ex.dir}-${idx}`,
        fr(
          sn('cp-d', `${list.length >= 2 ? `${w}${idx + 1}` : w}·`),
          sn('cp-n', ex.label),
          isBack && !isGuide ? sn('cp-d', '(回)') : null,
          isGuide ? sn('cp-g', guide!.badge) : null,
        ),
        () => send({ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir }),
        isBack,
        ex.dir,
        !ex.enabled,
        ex.disabledReason,
        isGuide,
        isGuide ? `${w}·${ex.label}，${guide!.badge}指引方向` : undefined,
      );
    });
  };

  const renderTriBand = (
    l: 'northwest' | 'southwest',
    m: 'north' | 'south',
    r: 'northeast' | 'southeast',
    tid: string,
  ) => {
    const slots = [l, m, r].filter((d) => exitsByDir[d]?.length);
    return !slots.length
      ? null
      : slots.length === 2
        ? dvt(
            'compass-dual-grid',
            tid,
            dv(`cp-l${slots[0] === m ? ' is-center' : ''}`, renderDirList(slots[0]!)),
            dv(`compass-slot-right${slots[1] === m ? ' is-center' : ''}`, renderDirList(slots[1]!)),
          )
        : dvt(
            `cpb ${slots.length === 1 ? (slots[0] === l ? 'is-left' : slots[0] === r ? 'is-right' : 'is-center') : 'is-spread'}`,
            tid,
            slots.flatMap(renderDirList),
          );
  };

  const auxDirsPresent = (['enter', 'out', 'up', 'down'] as const).filter((d) => exitsByDir[d]?.length);
  const unmatchedBackLink =
    roomSummary.backLink && !roomSummary.exits.some((e) => e.targetNodeId === roomSummary.backLink!.targetNodeId)
      ? roomSummary.backLink
      : null;

  const { autoRecover: ar, meditate: md, rest: rs, hasActiveSectForce: hasForce } = restVm;
  const isMeditateRefill = md.recommendedMode === 'refill';
  const restRows: Array<[string, string, string, boolean, () => void]> = [
    ['quick-auto-recover-btn', '一键恢复', ar.enabled ? (ar.usesRestSpot === 'inn' ? wx(477, '客栈回满') : wx(ar.usesRestSpot === 'bed' ? 418 : 419, '恢复血内')) : (ar.disabledReason ?? wx(516, '状态已满')), ar.enabled, () => send({ type: 'AUTO_RECOVER' })],
    ['quick-meditate-fp-btn', hasForce && isMeditateRefill ? '打坐回气' : '打坐修内', !hasForce ? uc(2, '需装归元吐纳功') : md.enabled ? (isMeditateRefill ? wx(504, '回内 {0}/{1}', md.currentFp, md.maxFp) : wx(420, '增满血', md.maxFp, md.fullFp)) : (md.disabledReason ?? ''), hasForce && md.enabled, () => s.runInstantBatch({ kind: 'meditate_fp', meditateMode: isMeditateRefill ? 'refill' : 'breakthrough', granularity: 'until_stop' })],
    ...(rs.spot !== null ? [['quick-rest-inn-btn', rs.spot === 'inn' ? '客栈休息' : '床榻小憩', rs.enabled ? wx(rs.spot === 'inn' ? 421 : 422, '恢复血内') : (rs.disabledReason ?? ''), rs.enabled, () => send({ type: 'REST_AT_INN', duration: 'nap' })] as [string, string, string, boolean, () => void]] : []),
  ];

  const restFpCycle = p.maxfp > 0 ? getFpPlusCycle(p, derived) : null;

  const npcSecs: React.JSX.Element[] = [];
  if (npcSheet) {
    const { npcId, teachableSkills, forge, shop } = npcSheet;
    const wrapSec = (
      key: 'learn' | 'forge' | 'shop_buy' | 'shop_pawn',
      testId: string,
      left: React.ReactNode,
      right: React.ReactNode,
      body: React.ReactNode,
    ) => {
      const focused = activeNpcFocusSection === key;
      const el = (
        <div key={key} className={`it${focused ? ' npc-fc' : ''}`} data-testid={testId}>
          <div ref={focused ? npcFocusSectionRef : undefined} className="rb">
            {left}
            {right}
          </div>
          {body}
        </div>
      );
      if (focused) npcSecs.unshift(el);
      else npcSecs.push(el);
    };

    if (teachableSkills.length > 0) {
      const learnedCount = Object.keys(p.skills).length;
      const maxLearned = registry.balance.character.max_learned_skills;
      const hasTuition = teachableSkills.some((sk) => (sk.tuitionGoldCost ?? 0) > 0);
      const showExpDeficitBanner = !teachableSkills.some((sk) => sk.canLearn) && npcSheet.blockedByExpMinReq != null;
      const condFootnotes = [
        ...new Set(
          teachableSkills.flatMap((sk) =>
            !sk.canLearn && sk.blockedBy === 'condition' && sk.disabledReason && sk.disabledReason.length > 9
              ? [sk.disabledReason]
              : [],
          ),
        ),
      ];
      wrapSec(
        'learn',
        'npc-learn-section',
        sn('ms span-emphasis', '向师父学武'),
        seg(LEARN_GRANULARITY_OPTIONS, batchGranularity, s.setBatchGranularity, 'npc-learn-granularity', '学武方式', true, 'npc-learn-granularity-toggle'),
        fr(
          dvt(
            'nsh',
            'npc-learn-pot-line',
            wx(423, '实战经验 {0}', fcn(liveExp), fcn(livePot), hasTuition ? ` · 银两 ${fcn(liveGold)}两` : '', learnedCount, maxLearned),
          ),
          dv(
            'rs-ls',
            teachableSkills.map((sk) =>
              bn(
                'rcr',
                fr(
                  sn(
                    'rs-tt',
                    sk.canLearn ? (sk.tier > 0 ? '学 ' : '学 · ') : null,
                    sn(`sk-t${sk.tier}`, `${TIER_SHORT[sk.tier]}${sk.skillName}`),
                    ` ${sk.currentLevel}/${sk.maxLevel}`,
                  ),
                  sn(
                    'rs-mt',
                    sk.canLearn
                      ? (sk.tuitionGoldCost ?? 0) > 0
                        ? `${fcn(sk.tuitionGoldCost!)}两`
                        : '可学'
                      : sk.blockedBy === 'exp'
                        ? sk.expReq ? `需经验${fcn(sk.expReq)}` : '经验不足'
                        : sk.blockedBy === 'gold'
                          ? sk.tuitionGoldCost ? `需${fcn(sk.tuitionGoldCost)}两` : '银两不足'
                          : sk.blockedBy === 'potential'
                            ? '缺潜能'
                            : sk.blockedBy === 'max_level'
                              ? '已学满'
                              : sk.blockedBy === 'max_learned_skills'
                                ? '门数已满'
                                : trunc(sk.disabledReason ?? '', 9),
                  ),
                ),
                () => s.runInstantBatch({ kind: 'learn', npcId, skillId: sk.skillId }),
                `learn-skill-${sk.skillId}`,
                { d: !sk.canLearn, t: sk.disabledReason, k: sk.skillId },
              ),
            ),
          ),
          learnedCount >= 12 ? dvt('ds gt', 'npc-learn-cap-hint', `已学 ${learnedCount}/${maxLearned} 门`) : null,
          showExpDeficitBanner
            ? dvt(
                'npc-eb',
                'npc-learn-exp-banner',
                wx(424, '经验不足', fcn(liveExp), fcn(npcSheet.blockedByExpMinReq!), Math.max(1, Math.round((idle?.expPerHour ?? restVm.idleRates.expPerHour) / 60))),
              )
            : null,
          livePot === 0 ? dvt('ds gt', 'npc-learn-zero-pot-hint', uc(3, '潜能不足')) : null,
          condFootnotes.length > 0 ? dm(wx(503, '条件：{0}', condFootnotes.join('；'))) : null,
        ),
      );
    }

    if (forge) {
      const { currentWeapon: curW, pendingWeapon } = forge;
      const isInit = !forge.hasCustomWeapon || !curW;
      const trimmed = forgeBaseName.trim();
      const nc = trimmed ? validateCustomWeaponBaseName(trimmed) : null;
      const [minExp, goldCost, disabledReason, canAction] = isInit
        ? [forge.forgeMinExp, forge.forgeGoldCost, forge.forgeDisabledReason, forge.canForge && Boolean(nc?.ok)]
        : [forge.reforgeMinExp, forge.reforgeGoldCost, forge.reforgeDisabledReason, forge.canReforge && (!trimmed || Boolean(nc?.ok))];
      const fMoneyBtns = !pendingWeapon && liveGold < goldCost ? renderMoneyGuideBtns(s, state, 'forge-guide') : [];
      wrapSec(
        'forge',
        'npc-forge-section',
        sn('dn', '剑炉神兵'),
        sn('ms', `银两 ${fcn(liveGold)} 两`),
        pendingWeapon && curW
          ? dvt(
              'soft-card',
              'forge-compare-box',
              sb(wx(425, '重铸出炉')),
              dvt('ms', 'forge-compare-old', `旧兵：${formatCustomWeaponSummary(curW)}`),
              dvt('ms span-heal', 'forge-compare-new', `新兵：${formatCustomWeaponSummary(pendingWeapon)}`),
              dv(
                'rw gt',
                pb('保留旧兵', () => send({ type: 'RESOLVE_REFORGE', decision: 'keep_old' }), 'forge-keep-old-btn'),
                pb('换用新兵', () => send({ type: 'RESOLVE_REFORGE', decision: 'use_new' }), 'forge-use-new-btn', { a: true }),
              ),
            )
          : sc(
              !isInit ? dvt('ms', 'forge-current-weapon', wx(500, '神兵：{0}', formatCustomWeaponSummary(curW))) : null,
              dm(wx(isInit ? 426 : 427, '实战经验不足', fcn(minExp), fcn(goldCost))),
              dv(
                'rw gt gb',
                seg(FORGE_WEAPON_TYPE_OPTIONS, forgeWeaponType, (v) => { clrConfirm(); setForgeWeaponType(v); }, 'forge-weapon-type', '神兵兵种', true),
                <input
                  type="text"
                  className="fni"
                  maxLength={4}
                  value={forgeBaseName}
                  onChange={(e) => { clrConfirm(); setForgeBaseName(e.target.value); }}
                  placeholder={isInit ? '如：青霜' : wx(501, '留空沿用', curW.baseName)}
                  aria-label="神兵名"
                  data-testid="forge-name-input"
                />,
              ),
              isInit && !trimmed ? dvt('ds', 'forge-name-empty-hint', uc(4, '2~4汉字')) : null,
              nc && !nc.ok ? dvt('span-damage ds', 'forge-name-error', nc.reason) : null,
              disabledReason ? dvt('ds', 'forge-disabled-reason', disabledReason) : null,
              fMoneyBtns.length ? dvt('rw', 'forge-gold-guide-row', sn('ds', '缺银：'), ...fMoneyBtns) : null,
              pb(
                wx(502, '{0}({1}两)', isInit ? '铸造' : '重铸', fcn(goldCost)),
                () => {
                  const go = (type: 'FORGE_CUSTOM_WEAPON' | 'REFORGE_CUSTOM_WEAPON', baseName?: string) => {
                    send({ type, npcId, weaponType: forgeWeaponType, ...(baseName ? { baseName } : {}) } as GameCommand);
                    setForgeBaseName('');
                  };
                  if (!isInit) {
                    const wLbl = WEAPON_TYPE_LABELS[forgeWeaponType];
                    return ask(
                      1,
                      'forge-reforge-confirm',
                      [
                        forgeWeaponType !== curW.weaponType
                          ? wx(472, '从「{0}」跨兵种改铸为「{1}」需{2}两，均计入重铸次数，确认？', WEAPON_TYPE_LABELS[curW.weaponType], wLbl, fcn(goldCost))
                          : wx(473, '沿用原兵种「{0}」需{1}两，均计入重铸次数，确认？', wLbl, fcn(goldCost)),
                        '取消',
                        '确认开炉',
                      ],
                      () => go('REFORGE_CUSTOM_WEAPON', nc?.ok ? nc.normalized : undefined),
                    );
                  }
                  if (canAction && nc?.ok) go('FORGE_CUSTOM_WEAPON', nc.normalized);
                },
                isInit ? 'forge-submit-btn' : 'forge-reforge-btn',
                { d: !canAction },
              ),
              !isInit && canAction ? cf(1) : null,
            ),
      );
    }

    const shopRow = (k: string, info: React.ReactNode, ...acts: React.ReactNode[]) =>
      dvk('sh-row', k, dv('sh-inf', info), dv('sh-act', ...acts));

    const addShopBuy = () => {
      if (!shop || shop.buyItems.length === 0) return;
      const buy = (itemId: string, count: number) => send({ type: 'BUY_ITEM', npcId, itemId, count });
      wrapSec(
        'shop_buy',
        'shop-buy-section',
        sn('dn', '货架'),
        sn('ms', `银两 ${liveGold} 两`),
        dv(
          'rs-ls',
          shop.buyItems.map((it) =>
            shopRow(
              it.itemId,
              fr(dv('', bd(it.name), ' ', sn('ds', it.effectBrief)), it.disabledReason ? dm(it.disabledReason) : null),
              cb(`${it.unitPrice}两·买`, () => buy(it.itemId, 1), `shop-buy-${it.itemId}`, { d: !it.canBuy }),
              it.stackable
                ? cb('×5', () => buy(it.itemId, 5), `shop-buy5-${it.itemId}`, {
                    c: 'ms',
                    d: !it.canBuyFive,
                    t: it.canBuyFive ? undefined : it.disabledReason ?? (liveGold < it.unitPrice * 5 ? '银两不足' : '背包已满'),
                  })
                : null,
            ),
          ),
        ),
      );
    };

    const addShopPawn = () => {
      if (!shop?.canPawnSell) return;
      const sell = (itemId: string, count: number) => send({ type: 'SELL_ITEM', npcId, itemId, count });
      wrapSec(
        'shop_pawn',
        'shop-pawn-section',
        sn('dn', wx(478, '典当换银')),
        sn('ms', `现有 ${liveGold} 两`),
        fr(
          shop.pawnItems.length === 0
            ? dm(wx(428, '无可当物'))
            : dv(
                'rs-ls',
                shop.pawnItems.map(({ itemId: iid, name, quantity: qty, unitSellPrice: pr }) => {
                  const total = pr * qty;
                  return shopRow(
                    iid,
                    fr(bd(name), qty > 1 ? ` ×${qty}` : ''),
                    qty > 1
                      ? cb(
                          `全当(+${fcn(total)}两)`,
                          () => {
                            if (qty >= 3 || total >= 100) ask(2, 'shop-pawn-all-confirm', [wx(429, '全当【{0}】？', name, qty, fcn(total)), '取消', '确认全当'], () => sell(iid, qty));
                            else { clrConfirm(); sell(iid, qty); }
                          },
                          `shop-sell-all-${iid}`,
                          { c: 'ms' },
                        )
                      : null,
                    cb(`当1(+${fcn(pr)}两)`, () => { clrConfirm(); sell(iid, 1); }, `shop-sell-${iid}`),
                  );
                }),
              ),
          cf(2),
        ),
      );
    };

    if (shop?.canPawnSell && shop.pawnItems.length > 0) {
      addShopPawn();
      addShopBuy();
    } else {
      addShopBuy();
      addShopPawn();
    }
  }

  const npcSparAct = npcSheet?.actions.find((act) => act.command.type === 'START_COMBAT' && act.command.mode === 'spar');
  const canContSpar = Boolean(npcSparAct && !npcSparAct.disabledReason);

  const showNpc = qk === 'npc' && Boolean(npcSheet);

  return fr(
    showNpc && npcSheet
      ? drawerBox(
          'quick-npc-sheet',
          fr(
            bd(`${npcSheet.title ? `${npcSheet.title} · ` : ''}${npcSheet.name}`),
            ' ',
            snt('sn', 'npc-sheet-realm', `${npcSheet.realmName}${npcSheet.realmHint ? `（${npcSheet.realmHint}）` : ''}`),
          ),
          fr(
            dv('ds npc-lk', fr(npcSheet.lookDesc, npcSheet.lookAttitude ? fr(' ', sn('ms', npcSheet.lookAttitude)) : null)),
            npcSheet.actions.length > 0 ? (
              <div
                ref={activeNpcFocusSection === 'bounty' ? npcFocusSectionRef : undefined}
                className={activeNpcFocusSection === 'bounty' ? 'npc-fc' : undefined}
              >
                {rw(
                  npcSheet.actions.flatMap((act, idx) => {
                    const isSparAct = act === npcSparAct;
                    const btn = pb(
                      act.label,
                      () => {
                        if (act.confirmSpec) ask(0, 'npc-duel-warn', act.confirmSpec, () => send(act.command));
                        else { clrConfirm(); send(act.command); }
                      },
                      `npc-action-${act.command.type}`,
                      {
                        d: Boolean(act.disabledReason),
                        a: activeNpcFocusSection === 'bounty' && (act.command.type === 'ACCEPT_BOUNTY' || act.command.type === 'CLAIM_BOUNTY'),
                        t: act.disabledReason,
                        k: idx,
                      },
                    );
                    return isSparAct && canContSpar
                      ? [
                          btn,
                          pb('连磋', () => setShowSparPicker((v) => !v), 'npc-continuous-spar-toggle', {
                            k: 'cspar',
                            a: showSparPicker,
                            e: showSparPicker,
                          }),
                        ]
                      : [btn];
                  }),
                )}
                {showSparPicker && canContSpar
                  ? dvt(
                      'cdr gt',
                      'npc-continuous-spar-picker',
                      sn('dr-l', '连磋'),
                      ([3, 5, 10, 20] as const).map((n) =>
                        pb(`${n}场`, () => s.startContinuousSpar(npcSheet.npcId, n), `npc-spar-count-${n}`, { k: n }),
                      ),
                    )
                  : null}
                {npcSheet.actions.map((act, idx) =>
                  act.disabledReason ? dvk('ds', idx, snt('', `npc-action-reason-${act.command.type}`, `${act.label}：${act.disabledReason}`)) : null,
                )}
                {npcSparAct ? dvt('ds', 'npc-spar-growth-hint', uc(5, '切磋复原，决斗生死')) : null}
              </div>
            ) : null,
            cf(0),
            npcSecs,
          ),
          closeDrawer,
          npcDrawerPanelRef,
        )
      : null,
    qk === 'cultivate'
      ? drawerBox(
          'quick-cultivate-drawer',
          bd('休整'),
          fr(
            dv(
              'ms',
              `气血 ${p.hp}/${p.maxhp}`,
              p.maxhp < derived.fullHp ? sn('span-damage', wx(443, '（全盛 {0}）', derived.fullHp)) : null,
              p.maxfp > 0 || hasForce ? ` · 内力 ${p.fp}/${p.maxfp}` : '',
              ` · 潜能 ${fcn(livePot)}`,
            ),
            dv(
              'rs-ls',
              restRows.map(([testId, title, meta, enabled, onRun]) =>
                bn(
                  'rcr',
                  fr(sn('rs-tt', title), sn('rs-mt', meta)),
                  onRun,
                  testId,
                  { d: !enabled, k: testId },
                ),
              ),
            ),
            restFpCycle && restFpCycle.options.length > 1
              ? dvt(
                  'rs-fp',
                  'rest-fp-plus-section',
                  rb(
                    sn('ms', bd(`加力 · ${restFpCycle.currentLabel}`), p.fpPlus > 0 ? `（每招耗内 ${p.fpPlus}）` : ''),
                    seg(restFpCycle.options, p.fpPlus, (value) => send({ type: 'SET_FP_PLUS', value }, { debounceSave: true }), 'rest-fp-plus', '战外加力', true),
                  ),
                  dm(uc(6, '四档运劲')),
                )
              : null,
            dvt('ds gt', 'rest-idle-rate-note', formatIdleRateSummary(restVm.idleRates, registry.balance.clock)),
          ),
          closeDrawer,
          undefined,
          cb('指南', openHelp, 'rest-guide-btn', { c: 'gd-b' }),
        )
      : null,
    !showNpc && qk !== 'cultivate'
      ? dv(
          'context-dock',
          guide
            ? dvt(
                'gd-bar',
                'map-guide-bar',
                sn('sh-inf gd-tx', `${guide.badge}·${guide.title === guide.nodeName ? guide.title : `${guide.title}(${guide.nodeName})`}`),
                sn('nowrap gd-st', guide.stepSummary),
                dv(
                  'sh-act',
                  guide.route.fly
                    ? cb('速行', () => send({ type: 'FLY_TO_ANCHOR', anchorId: guide.route.fly!.anchorId }), 'map-guide-fly-btn')
                    : null,
                  guide.kind === 'pin'
                    ? cb('×', () => s.clearPinnedGuide(), 'map-guide-clear-btn', { al: '取消引路' })
                    : guidance.targets.length >= 2
                      ? cb('换', () => s.cycleMapGuide(), 'map-guide-cycle-btn', { al: wx(517, '切换目标') })
                      : null,
                ),
              )
            : nextStepHint
              ? dvt('nsh', 'next-step-hint', nextStepHint)
              : null,
          dvt(
            'cq-r',
            'exploration-entity-row',
            sn('dr-l', roomSummary.npcs.length > 0 ? '人物' : '静修'),
            dv(
              'dr-i',
              roomSummary.npcs.map((npc) => {
                const d = npc.killed ? null : resolveCombatNpc(state, npc.npcId, registry);
                const badge = npc.killed
                  ? '倒'
                  : d?.forge_smith
                    ? '锻'
                    : d?.bounty_board
                      ? '赏'
                      : (d?.teachable_skills.length ?? 0) > 0
                        ? '师'
                        : d?.shop?.mode === 'pawn'
                          ? '当'
                          : d?.shop
                            ? '商'
                            : d?.role_tag === 'hostile' || npc.roleGroup === 'hostile'
                              ? '敌'
                              : '';
                const isGuideNpc = Boolean(guide?.route.mode === 'arrived' && guide.npcId === npc.npcId);
                return pb(
                  fr(npc.name, badge ? sn('npc-rg', `·${badge}`) : null),
                  () => onToggleDrawer({ kind: 'npc', npcId: npc.npcId }),
                  `quick-npc-direct-${npc.npcId}`,
                  { c: isGuideNpc ? 'dnb is-guide' : 'dnb', k: npc.npcId },
                );
              }),
            ),
            dv(
              'sh-act',
              cb(hasAnyInjury ? '休整·伤' : '休整', () => onToggleDrawer({ kind: 'cultivate' }), 'quick-cultivate-btn', hasAnyInjury ? { c: 'span-damage' } : undefined),
              cb('指南', openHelp, 'quick-guide-btn', { c: 'gd-b' }),
            ),
          ),
          <div className="cpk" aria-label={wx(521, '罗盘')} data-testid="exploration-quick-row">
            {renderTriBand('northwest', 'north', 'northeast', 'compass-band-north')}
            {dvt(
              'compass-center-grid',
              'compass-band-we',
              dv('cp-l', renderDirList('west')),
              snt('cca', 'compass-center-anchor', `· ${roomSummary.nodeName} ·`),
              dv('compass-slot-right', renderDirList('east')),
            )}
            {renderTriBand('southwest', 'south', 'southeast', 'compass-band-south')}
            {auxDirsPresent.length > 0 || unmatchedBackLink
              ? dvt(
                  'cpb is-center',
                  'compass-band-aux',
                  auxDirsPresent.flatMap(renderDirList),
                  unmatchedBackLink
                    ? compassBtn(
                        'back',
                        `quick-exit-${unmatchedBackLink.targetNodeId}`,
                        fr(sn('cp-d', '返回·'), sn('cp-n', unmatchedBackLink.label.replace(/^(?:←\s*)?返回\s*/, ''))),
                        () => send({ type: 'GO_BACK' }),
                        true,
                      )
                    : null,
                )
              : null}
          </div>,
        )
      : null,
  );
}
