import type { ContentRegistry, WeaponType } from '@wuxia/content-schema';
import {
  buildEnergyPlusCycle,
  derivePlayerStats,
  formatCompactNumber,
  formatCustomWeaponSummary,
  resolveCombatNpc,
  selectCombatTextDeck,
  selectInventoryTextList,
  selectNextStepHint,
  selectNpcTextSheet,
  selectRestMenuPreview,
  selectRoomQuickSummary,
  selectSkillsTextList,
  validateCustomWeaponBaseName,
  type BatchGranularity,
  type CombatTextDeckVM,
  type ConfirmSpec,
  type GameCommand,
  type GameState,
  type NpcTextVM,
  type PendingIdlePreview,
  type RoomQuickExitItem,
  type SkillSlotKey,
} from '@wuxia/engine';
import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  buildLiveResources,
  formatIdleRateSummary,
  type GameStoreState,
  type NpcDrawerFocusSection,
} from '../store/gameStore.js';
import { CyclingTextControl, bd, bn, cb, dm, dv, dvk, dvt, fr, ir, mkOpts, pb, rb, rw, sb, sc, seg, sl, sn, snt } from './CyclingTextControl.js';
import { collectCombatStatusItems } from './PureTextStatusHeader.js';
import { renderDirectConfirm } from './TwoStepConfirmPrompt.js';

export interface ContextQuickTextRowProps {
  s: GameStoreState;
  state: GameState;
  idle?: PendingIdlePreview | null;
}

export const LEARN_GRANULARITY_OPTIONS = mkOpts<BatchGranularity>([['学满', 'until_stop'], ['升1级', 'one_step']]);
export const BATCH_GRANULARITY_OPTIONS = mkOpts<BatchGranularity>([['连升', 'until_stop'], ['升1级', 'one_step']]);

export const WEAPON_TYPE_LABELS: Record<WeaponType, string> = {
  sword: '剑',
  blade: '刀',
  staff: '棍杖',
  whip: '鞭',
};

const FORGE_WEAPON_TYPE_OPTIONS: ReadonlyArray<{ label: string; value: WeaponType }> = Object.entries(
  WEAPON_TYPE_LABELS,
).map(([value, label]) => ({ label, value: value as WeaponType }));

export const COMPASS_DIR_LABELS: Record<string, string> = {
  north: '北',
  south: '南',
  east: '东',
  west: '西',
  northeast: '东北',
  northwest: '西北',
  southeast: '东南',
  southwest: '西南',
  enter: '进',
  out: '出',
  up: '上',
  down: '下',
};

function getNpcRoleBadge(
  npc: { npcId: string; killed: boolean; roleGroup: 'teacher' | 'merchant' | 'resident' | 'hostile' },
  state: GameState,
  registry: ContentRegistry,
): string {
  if (npc.killed) return '倒';
  const d = resolveCombatNpc(state, npc.npcId, registry);
  return d?.forge_smith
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
}

const fcn = formatCompactNumber;

function formatShortLearnBlockTag(sk: NpcTextVM['teachableSkills'][number]): string {
  if (sk.blockedBy === 'exp') return sk.expReq ? `需经验${fcn(sk.expReq)}` : '经验不足';
  if (sk.blockedBy === 'gold') return sk.tuitionGoldCost ? `需${fcn(sk.tuitionGoldCost)}两` : '银两不足';
  if (sk.blockedBy === 'potential') return '缺潜能';
  if (sk.blockedBy === 'max_level') return '已学满';
  if (sk.blockedBy === 'max_learned_skills') return '门数已满';
  const chars = Array.from(sk.disabledReason ?? '');
  return chars.length > 9 ? `${chars.slice(0, 8).join('')}…` : chars.join('');
}

function fmtSpCost(sp: CombatTextDeckVM['specials'][number]): string {
  return [sp.fpCost ? `${sp.fpCost}内` : '', sp.costTag === '·免' ? '免合' : '', sp.selfStunRounds ? `自定${sp.selfStunRounds}合` : '']
    .filter(Boolean)
    .join('·');
}

function helpList(tid: string, title: string, rows: ReadonlyArray<readonly [string, string]>) {
  return dvt('', tid, sl( title), rows.map(([k, v], i) => dvk('ds', i, bd(k), `：${v}`)));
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

type NpcPendingConfirm =
  | null
  | readonly [0, GameCommand, ConfirmSpec]
  | readonly [1]
  | readonly [2, string, string, number, number];

export function ContextQuickTextRow({
  s,
  state,
  idle = null,
}: ContextQuickTextRowProps): React.JSX.Element | null {
  const { registry, quickDrawer, batchGranularity, isPlayingBeats, pMeta, autoCombatActive, acMsg, toggleQuickDrawer: onToggleDrawer } = s;
  const send = (cmd: GameCommand, opts?: { debounceSave?: boolean }) => s.dispatchCommand(cmd, opts);
  const [pendingConfirm, setPendingConfirm] = useState<NpcPendingConfirm>(null);
  const clrConfirm = () => setPendingConfirm(null);
  const confirmBox = (pfx: string, spec: ConfirmSpec | readonly [string, string, string], onOk: () => void) =>
    renderDirectConfirm(pfx, spec, clrConfirm, () => {
      clrConfirm();
      onOk();
    });
  const [forgeWeaponType, setForgeWeaponType] = useState<WeaponType>('sword');
  const [forgeBaseName, setForgeBaseName] = useState('');
  const [showSparPicker, setShowSparPicker] = useState(false);

  const p = state.player;
  const eq = p.equippedSkills;
  const qk = quickDrawer?.kind;
  const activeNpcDrawerId = quickDrawer?.kind === 'npc' ? quickDrawer.npcId : null;
  const activeNpcFocusSection: NpcDrawerFocusSection | undefined =
    quickDrawer?.kind === 'npc' ? quickDrawer.focusSection : undefined;
  const npcDrawerPanelRef = useRef<HTMLDivElement | null>(null);
  const npcFocusSectionRef = useRef<HTMLDivElement | null>(null);
  const currentCustomWeaponType = p.customWeapon?.weaponType;
  const hasPendingCustomWeapon = Boolean(p.pendingCustomWeapon);

  useEffect(() => {
    setPendingConfirm(null);
    setShowSparPicker(false);
    setForgeBaseName('');
    setForgeWeaponType(currentCustomWeaponType ?? 'sword');
  }, [activeNpcDrawerId, currentCustomWeaponType, hasPendingCustomWeapon]);

  useEffect(() => {
    if (!activeNpcDrawerId) return;
    if (npcDrawerPanelRef.current) npcDrawerPanelRef.current.scrollTop = 0;
    if (activeNpcFocusSection && npcFocusSectionRef.current) npcFocusSectionRef.current.scrollIntoView?.({ block: 'nearest' });
  }, [activeNpcDrawerId, activeNpcFocusSection]);

  if (state.activeDialogue !== null) return null;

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

  if ((state.activeCombat === null || state.activeCombat.phase === 'post_combat_choice') && isPlayingBeats && pMeta !== null) {
    return barSec(
      '招式播放中',
      'combat-finishing-deck',
      undefined,
      '招式播放中…',
      stopBtn('跳过动画', s.fastForwardBeats, 'combat-skip-beats-btn', false),
      sr ? stopBtn('停止连磋', () => s.stopContinuousSpar(), 'combat-stop-spar-btn') : null,
    );
  }

  if (state.activeCombat === null && sr !== null) {
    return barSec(
      '连磋衔接中',
      'combat-command-deck',
      'combat-spar-between-bar',
      `连磋 ${sr.done}/${sr.target} · ${sparWl(sr)} · 准备下场…`,
      stopBtn('停止连磋', () => s.stopContinuousSpar(), 'combat-stop-spar-btn'),
    );
  }

  if (state.activeCombat !== null) {
    const deck = selectCombatTextDeck(state, registry);
    if (!deck) return null;

    if (deck.phase === 'post_combat_choice') {
      return dv('context-dock', dvt('cq-r', 'post-combat-footer-hint', sn('sn', '对手已败，请选饶命/击杀')));
    }

    if (autoCombatActive && deck.phase === 'active') {
      return barSec(
        sr ? '连磋进行中' : '自动战斗托管中',
        'combat-command-deck',
        'combat-auto-bar',
        sr
          ? `连磋 ${sr.current}/${sr.target} · ${sr.done > 0 ? sparWl(sr) : '自动出招中'}`
          : `托管出招中 · 第 ${pMeta?.round ?? deck.round} 合`,
        sr
          ? stopBtn('停止连磋', () => s.stopContinuousSpar(), 'combat-stop-spar-btn')
          : stopBtn('停止自动', () => s.stopAutoCombat(), 'combat-stop-auto-btn'),
      );
    }

    const { specials, attackAction, fleeAction } = deck;
    const ac = state.activeCombat;
    const isSparMode = ac.mode === 'spar';
    const isBal = state.config.combatFreeActionMode === 'balanced';
    const combatItems = isSparMode ? [] : selectInventoryTextList(state, registry).items.filter((i) => i.usableInCombat);
    const switchableSkills = selectSkillsTextList(state, registry).filter((sk) => !sk.isBasic && sk.slotCategory !== 'knowledge');
    const hasFp = p.maxfp > 0 || p.fp > 0;
    const hasFpPlus = hasFp && deck.fpPlusCycle.options.length > 1;
    const hasSwitchSkills = switchableSkills.some((sk) => {
      const slot = sk.slotCategory as SkillSlotKey;
      if (eq[slot] !== sk.skillId) return true;
      return (
        (slot === 'weapon' || slot === 'unarmed') &&
        eq.parry !== sk.skillId &&
        (!registry.getSkill(sk.skillId)?.parry_requires_matching_attack || derivePlayerStats(p, registry).attackSlot.activeSkill?.id === sk.skillId)
      );
    });
    const needsRow2 = hasFpPlus || combatItems.length > 0 || hasSwitchSkills;
    const toggleCombatSub = (kind: 'combat_items' | 'combat_switch') =>
      onToggleDrawer(qk === kind ? null : { kind });
    const fleeBtn = pb(fleeAction.label, () => send(fleeAction.command), 'combat-flee-btn', { ad: !fleeAction.enabled, t: fleeAction.disabledReason });

    let combatHelpNode: React.JSX.Element | null = null;
    if (qk === 'combat_help') {
      const ctrlNotes = (
        [
          [attackAction.label, deck.playerStunRounds > 0 ? '定身跳过' : '已装招出招'],
          hasFp && ['吸气', `耗内回血·${isBal ? '耗合' : '免合'}`],
          ['自动', '托管，遇险停'],
          hasFpPlus && ['加力', '增伤耗内，长按归0'],
          combatItems.length > 0 && ['吃药', `疗伤·${isBal ? '每合限1' : '免合'}`],
          hasSwitchSkills && ['换招', '战中切招·免合'],
          [fleeAction.label, isSparMode ? '收手复原' : '脱战(首领/定身禁)'],
          [`${isPlayingBeats ? '快进/' : ''}回放/速度`, '战报/切速'],
        ] as Array<false | readonly [string, string]>
      ).filter((x): x is readonly [string, string] => Boolean(x));
      const statusNotes = collectCombatStatusItems(ac, deck.enemyName, '定身', isPlayingBeats && s.pFrame ? s.pFrame.activeStatusLabels : null);
      combatHelpNode = drawerBox(
        'combat-help-drawer',
        bd('战斗说明'),
        fr(
          dvt(
            '',
            'combat-help-specials',
            sl('本战绝招'),
            dvt(
              'ds',
              'combat-help-special-howto',
              '用法：在「武学」装配门派武功自动上场，内力够即点施放；缺内力战后「休整→打坐修内」（点虚线招可看缺项）。',
            ),
            specials.length > 0
              ? specials.map((sp) =>
                  dvk(
                    'it',
                    sp.activeId,
                    dv('', sn('special-tag', '绝'), ' ', bd(sp.name), ' ', sn('ds', `（${sp.skillName}）`)),
                    dm([fmtSpCost(sp) || '不耗内', sp.cooldownRounds > 0 ? `冷${sp.cooldownRounds}合` : '无冷', sp.enabled ? '可用' : (sp.disabledReason ?? '')].filter(Boolean).join(' · ')),
                    sb(sp.desc),
                  ),
                )
              : dm('当前未装配带绝招的门派武功，在「武学」装配门派招式即自动上场。'),
          ),
          helpList('combat-help-controls', '本战操作', ctrlNotes),
          statusNotes.length > 0 ? helpList('combat-help-statuses', '当前状态', statusNotes) : null,
        ),
        closeDrawer,
      );
    }

    return fr(
      combatHelpNode,
      qk === 'combat_items'
        ? drawerBox(
            'combat-items-drawer',
            fr(bd('吃药'), ' ', sn('ds', isBal ? '每合限1次 · 不耗回合' : '不耗回合')),
            rw(
              combatItems.map((it) =>
                pb(
                  `${it.name} ×${it.quantity}${it.effectBrief ? ` · ${it.effectBrief}` : ''}`,
                  () => send({ type: 'COMBAT_USE_ITEM', itemId: it.itemId }),
                  `combat-item-${it.itemId}`,
                  { k: it.itemId },
                ),
              ),
            ),
            closeDrawer,
          )
        : null,
      qk === 'combat_switch'
        ? drawerBox(
            'combat-switch-drawer',
            fr(bd('战中换招'), ' ', sn('ds', '不耗回合')),
            rw(
              switchableSkills.flatMap((sk) => {
                const slot = sk.slotCategory as SkillSlotKey;
                const isPrimary = eq[slot] === sk.skillId;
                const isParry = eq.parry === sk.skillId;
                return [
                  pb(
                    isPrimary ? `卸下${sk.name}` : `装配${sk.name}`,
                    () => send({ type: 'COMBAT_SWITCH_SKILL', slot, skillId: isPrimary ? null : sk.skillId }),
                    `combat-switch-primary-${sk.skillId}`,
                    { k: `p_${sk.skillId}` },
                  ),
                  sk.slotCategory === 'weapon' || sk.slotCategory === 'unarmed'
                    ? pb(
                        isParry ? `卸招架(${sk.name})` : `设招架(${sk.name})`,
                        () => send({ type: 'COMBAT_SWITCH_SKILL', slot: 'parry', skillId: isParry ? null : sk.skillId }),
                        `combat-switch-parry-${sk.skillId}`,
                        { k: `r_${sk.skillId}` },
                      )
                    : null,
                ];
              }),
            ),
            closeDrawer,
          )
        : null,
      <section className="cdk" aria-label="战斗指令区" data-testid="combat-command-deck">
        {acMsg ? dvt('span-damage ds', 'combat-auto-notice', acMsg) : null}

        {specials.length > 0 ? (
          <div
            className={`cs-g${specials.length === 1 ? ' is-single' : ''}`}
            data-testid="combat-specials-row"
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (qk !== 'combat_help') onToggleDrawer({ kind: 'combat_help' });
            }}
          >
            {specials.map((sp) => {
              const meta = sp.enabled ? fmtSpCost(sp) : (sp.disabledReason ?? '').startsWith('已缴械') ? '已缴械' : (sp.disabledReason ?? '').replace(/^冷却/, '冷');
              return cb(
                fr(sn('ir', sn('special-tag', '绝'), bd(sp.name)), meta ? sn('ds', meta) : null),
                () => send(sp.command),
                `combat-special-item-${sp.activeId}`,
                { k: sp.activeId, ad: !sp.enabled, t: sp.disabledReason ?? sp.desc },
              );
            })}
          </div>
        ) : null}

        {dvt(
          'cdr',
          'combat-deck-row-1',
          pb(attackAction.label, () => send(attackAction.command), 'combat-attack-btn'),
          hasFp
            ? pb(deck.inhaleAction.label, () => send(deck.inhaleAction.command), 'combat-inhale-btn', { ad: !deck.inhaleAction.enabled, t: deck.inhaleAction.disabledReason })
            : null,
          pb('自动', s.startAutoCombat, 'combat-auto-btn'),
          !needsRow2 ? fleeBtn : null,
        )}

        {needsRow2
          ? dvt(
              'cdr',
              'combat-deck-row-2',
              hasFpPlus ? (
                <CyclingTextControl
                  options={deck.fpPlusCycle.options.map((o) => ({ label: o.label, value: o.value }))}
                  currentValue={deck.fpPlusCycle.currentValue}
                  className="ca-b is-pill"
                  testId="combat-fp-plus-cycle"
                  onSelectImmediate={(value) => send({ type: 'SET_FP_PLUS', value }, { debounceSave: true })}
                />
              ) : null,
              combatItems.length > 0 ? pb('吃药', () => toggleCombatSub('combat_items'), 'combat-items-btn', { a: qk === 'combat_items' }) : null,
              hasSwitchSkills ? pb('换招', () => toggleCombatSub('combat_switch'), 'combat-switch-btn', { a: qk === 'combat_switch' }) : null,
              fleeBtn,
            )
          : null}
      </section>,
    );
  }

  const derived = derivePlayerStats(p, registry);
  const { exp: liveExp, pot: livePot, gold: liveGold, overrides: liveOverrides } = buildLiveResources(p, idle);

  const roomSummary = selectRoomQuickSummary(state, registry);
  const restVm = selectRestMenuPreview(state, registry, liveOverrides);
  const nextStepHint = selectNextStepHint(state, registry, liveOverrides);
  const npcSheet = quickDrawer?.kind === 'npc' ? selectNpcTextSheet(state, quickDrawer.npcId, registry, liveOverrides) : null;
  const hasAnyInjury = p.hp < p.maxhp || p.maxhp < derived.fullHp;
  const openHelp = () => s.setActiveOverlay('help');

  const exitsByDir: Record<string, RoomQuickExitItem[]> = {};
  for (const ex of roomSummary.exits) (exitsByDir[ex.dir] ??= []).push(ex);

  const seenExitTargets = new Set<string>();
  let backMarked = false;

  const renderDirList = (dir: string) => {
    const list = exitsByDir[dir] ?? [];
    return list.map((ex, idx) => {
      const first = !seenExitTargets.has(ex.targetNodeId);
      seenExitTargets.add(ex.targetNodeId);
      const isBack = !backMarked && ex.targetNodeId === roomSummary.backLink?.targetNodeId;
      if (isBack) backMarked = true;
      const w = COMPASS_DIR_LABELS[ex.dir] ?? ex.dir;
      return (
        <button
          key={`${ex.dir}_${ex.targetNodeId}_${idx}`}
          type="button"
          disabled={!ex.enabled}
          className="ca-b compass-btn"
          title={ex.disabledReason}
          data-testid={first ? `quick-exit-${ex.targetNodeId}` : `quick-exit-${ex.targetNodeId}-${ex.dir}-${idx}`}
          data-dir={ex.dir}
          data-back={isBack ? 'true' : undefined}
          onClick={() => send({ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir })}
        >
          {sn('cp-d', `${list.length >= 2 ? `${w}${idx + 1}` : w}·`)}
          {ex.label}
          {isBack ? sn('cp-d', '(回)') : null}
        </button>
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
    if (!slots.length) return null;
    if (slots.length === 2) {
      return dvt(
        'compass-dual-grid',
        tid,
        dv(`cp-l${slots[0] === m ? ' is-center' : ''}`, renderDirList(slots[0]!)),
        dv(`compass-slot-right${slots[1] === m ? ' is-center' : ''}`, renderDirList(slots[1]!)),
      );
    }
    return dvt(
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
    [
      'quick-auto-recover-btn',
      '一键恢复',
      ar.enabled
        ? ar.usesRestSpot === 'inn'
          ? '客栈回满含内伤'
          : ar.usesRestSpot === 'bed'
            ? '床榻回血回内'
            : '运功回血回内'
        : (ar.disabledReason ?? '气血内力已满'),
      ar.enabled,
      () => send({ type: 'AUTO_RECOVER' }),
    ],
    [
      'quick-meditate-fp-btn',
      hasForce && isMeditateRefill ? '打坐回气' : '打坐修内',
      !hasForce
        ? '需先装内功，如「归元吐纳功」'
        : md.enabled
          ? isMeditateRefill
            ? `回满内力 ${md.currentFp}/${md.maxFp}`
            : `上限 ${md.maxFp}→${md.fullFp} · 增血限`
          : (md.disabledReason ?? ''),
      hasForce && md.enabled,
      () => s.runInstantBatch({ kind: 'meditate_fp', meditateMode: isMeditateRefill ? 'refill' : 'breakthrough', granularity: 'until_stop' }),
    ],
  ];

  if (rs.spot !== null) {
    const isInn = rs.spot === 'inn';
    restRows.push([
      'quick-rest-inn-btn',
      isInn ? '客栈休息' : '床榻小憩',
      rs.enabled ? (isInn ? '回满血内含内伤' : '回血与内力') : (rs.disabledReason ?? ''),
      rs.enabled,
      () => send({ type: 'REST_AT_INN', duration: 'nap' }),
    ]);
  }

  const restFpPlusOptions = p.maxfp > 0
    ? buildEnergyPlusCycle(p.fpPlus, Math.min(p.maxfp, Math.floor(derived.slots.force.effectiveLevel / 2)), 'SET_FP_PLUS', '').options
    : [];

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
          teachableSkills
            .filter((sk) => !sk.canLearn && sk.blockedBy === 'condition' && sk.disabledReason && Array.from(sk.disabledReason).length > 9)
            .map((sk) => sk.disabledReason!),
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
            `实战经验 ${fcn(liveExp)} · 潜能 ${fcn(livePot)}${hasTuition ? ` · 银两 ${fcn(liveGold)}两` : ''} · 已学 ${learnedCount}/${maxLearned} 门`,
          ),
          dv(
            'rs-ls',
            teachableSkills.map((sk) =>
              bn(
                'rcr',
                fr(
                  sn('rs-tt', `${sk.canLearn ? '学 · ' : ''}${sk.skillName} ${sk.currentLevel}/${sk.maxLevel}`),
                  sn(
                    'rs-mt',
                    sk.canLearn
                      ? (sk.tuitionGoldCost ?? 0) > 0
                        ? `${fcn(sk.tuitionGoldCost!)}两`
                        : '可学'
                      : formatShortLearnBlockTag(sk),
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
                `实战经验不足（当前 ${fcn(liveExp)}，下级需 ${fcn(npcSheet.blockedByExpMinReq!)}）：交谈、义工、除恶或自动增长（约 +${Math.max(1, Math.round((idle?.expPerHour ?? restVm.idleRates.expPerHour) / 60))}/分）`,
              )
            : null,
          livePot === 0 ? dvt('ds gt', 'npc-learn-zero-pot-hint', '潜能不足：等待自动增长、做日常义工或击败野外恶徒均可获得潜能') : null,
          condFootnotes.length > 0 ? dm(`解锁条件：${condFootnotes.join('；')}`) : null,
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
      wrapSec(
        'forge',
        'npc-forge-section',
        sn('dn', '剑炉神兵'),
        sn('ms', `银两 ${fcn(liveGold)} 两`),
        pendingWeapon && curW
          ? dvt(
              'soft-card',
              'forge-compare-box',
              sb('重铸出炉，请定夺：'),
              dvt('ms', 'forge-compare-old', `旧兵：${formatCustomWeaponSummary(curW)}`),
              dvt('ms span-heal', 'forge-compare-new', `新兵：${formatCustomWeaponSummary(pendingWeapon)}`),
              dv(
                'rw gt',
                pb('保留旧兵', () => send({ type: 'RESOLVE_REFORGE', decision: 'keep_old' }), 'forge-keep-old-btn'),
                pb('换用新兵', () => send({ type: 'RESOLVE_REFORGE', decision: 'use_new' }), 'forge-use-new-btn', { a: true }),
              ),
            )
          : sc(
              !isInit ? dvt('ms', 'forge-current-weapon', `当前神兵：${formatCustomWeaponSummary(curW)}`) : null,
              dm(`${isInit ? '初铸：' : '重铸（'}实战经验 ≥ ${fcn(minExp)} · ${fcn(goldCost)} 两${isInit ? '（2~4汉字）' : '）'}`),
              dv(
                'rw gt gb',
                seg(FORGE_WEAPON_TYPE_OPTIONS, forgeWeaponType, (v) => { clrConfirm(); setForgeWeaponType(v); }, 'forge-weapon-type', '神兵兵种', true),
                <input
                  type="text"
                  className="fni"
                  maxLength={4}
                  value={forgeBaseName}
                  onChange={(e) => { clrConfirm(); setForgeBaseName(e.target.value); }}
                  placeholder={isInit ? '如：青霜' : `留空沿用「${curW.baseName}」`}
                  aria-label="神兵名"
                  data-testid="forge-name-input"
                />,
              ),
              isInit && !trimmed ? dvt('ds', 'forge-name-empty-hint', '请先输入 2~4 个汉字神兵名') : null,
              nc && !nc.ok ? dvt('span-damage ds', 'forge-name-error', nc.reason) : null,
              disabledReason ? dvt('ds', 'forge-disabled-reason', disabledReason) : null,
              pb(
                `${isInit ? '铸造' : '重铸'}神兵（${fcn(goldCost)}两）`,
                () => {
                  if (!isInit) return setPendingConfirm([1]);
                  if (!canAction || !nc?.ok) return;
                  send({ type: 'FORGE_CUSTOM_WEAPON', npcId, weaponType: forgeWeaponType, baseName: nc.normalized });
                  setForgeBaseName('');
                },
                isInit ? 'forge-submit-btn' : 'forge-reforge-btn',
                { d: !canAction },
              ),
              !isInit && canAction && pendingConfirm?.[0] === 1
                ? confirmBox(
                    'forge-reforge-confirm',
                    [
                      `${forgeWeaponType !== curW.weaponType ? `从「${WEAPON_TYPE_LABELS[curW.weaponType]}」跨兵种改铸为「${WEAPON_TYPE_LABELS[forgeWeaponType]}」！` : `沿用原兵种「${WEAPON_TYPE_LABELS[forgeWeaponType]}」。`}需 ${fcn(goldCost)} 两（出炉可留旧或换新，均计入重铸次数），确认？`,
                      '取消',
                      '确认开炉',
                    ],
                    () => {
                      send({ type: 'REFORGE_CUSTOM_WEAPON', npcId, weaponType: forgeWeaponType, ...(nc?.ok ? { baseName: nc.normalized } : {}) });
                      setForgeBaseName('');
                    },
                  )
                : null,
            ),
      );
    }

    const shopRow = (k: string, info: React.ReactNode, ...acts: React.ReactNode[]) =>
      dvk('sh-row', k, dv('sh-inf', info), dv('sh-act', ...acts));

    if (shop && shop.buyItems.length > 0) {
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
    }

    if (shop?.canPawnSell) {
      const sell = (itemId: string, count: number) => send({ type: 'SELL_ITEM', npcId, itemId, count });
      wrapSec(
        'shop_pawn',
        'shop-pawn-section',
        sn('dn', '典当换银（7折）'),
        sn('ms', `现有 ${liveGold} 两`),
        fr(
          shop.pawnItems.length === 0
            ? dm('暂无可典当物品。')
            : dv(
                'rs-ls',
                shop.pawnItems.map((it) => {
                  const total = it.unitSellPrice * it.quantity;
                  return shopRow(
                    it.itemId,
                    fr(bd(it.name), it.quantity > 1 ? ` ×${it.quantity}` : ''),
                    it.quantity > 1
                      ? cb(
                          `全当(+${fcn(total)}两)`,
                          () => {
                            if (it.quantity >= 3 || total >= 100) setPendingConfirm([2, it.itemId, it.name, it.quantity, total]);
                            else { clrConfirm(); sell(it.itemId, it.quantity); }
                          },
                          `shop-sell-all-${it.itemId}`,
                          { c: 'ms' },
                        )
                      : null,
                    cb(`当1(+${fcn(it.unitSellPrice)}两)`, () => { clrConfirm(); sell(it.itemId, 1); }, `shop-sell-${it.itemId}`),
                  );
                }),
              ),
          pendingConfirm?.[0] === 2
            ? confirmBox(
                'shop-pawn-all-confirm',
                [`全当【${pendingConfirm[2]}】×${pendingConfirm[3]}（得 ${fcn(pendingConfirm[4])} 两）？`, '取消', '确认全当'],
                () => sell(pendingConfirm[1], pendingConfirm[3]),
              )
            : null,
        ),
      );
    }
  }

  const npcSparAct = npcSheet?.actions.find((act) => act.command.type === 'START_COMBAT' && act.command.mode === 'spar');
  const canContSpar = Boolean(npcSparAct && !npcSparAct.disabledReason);

  return fr(
    qk === 'npc' && npcSheet
      ? drawerBox(
          'quick-npc-sheet',
          fr(
            bd(`${npcSheet.title ? `${npcSheet.title} · ` : ''}${npcSheet.name}`),
            ' ',
            snt('sn', 'npc-sheet-realm', npcSheet.realmHint ? `${npcSheet.realmName}（${npcSheet.realmHint}）` : npcSheet.realmName),
          ),
          fr(
            dv('ds npc-lk', npcSheet.lookDesc),
            npcSheet.actions.length > 0 ? (
              <div
                ref={activeNpcFocusSection === 'bounty' ? npcFocusSectionRef : undefined}
                className={activeNpcFocusSection === 'bounty' ? 'npc-fc' : undefined}
              >
                {rw(
                  npcSheet.actions.flatMap((act, idx) => {
                    const isSparAct = act === npcSparAct;
                    const btn = pb(
                      isSparAct ? '切磋(不掉血)' : act.label,
                      () => {
                        if (act.confirmSpec) setPendingConfirm([0, act.command, act.confirmSpec]);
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
                {npcSparAct
                  ? dvt('ds', 'npc-spar-growth-hint', '切磋可获少量实战经验与武功进度；决斗恶徒奖励更丰厚')
                  : null}
              </div>
            ) : null,
            pendingConfirm?.[0] === 0 ? confirmBox('npc-duel-warn', pendingConfirm[2], () => send(pendingConfirm[1])) : null,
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
              p.maxhp < derived.fullHp ? sn('span-damage', `（满${derived.fullHp} · 内伤-${derived.fullHp - p.maxhp}）`) : null,
              p.maxfp > 0 || hasForce ? ` · 内力 ${p.fp}/${p.maxfp}` : '',
              ` · 潜能 ${livePot}`,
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
            restFpPlusOptions.length > 1
              ? dvt(
                  'rs-fp',
                  'rest-fp-plus-section',
                  rb(
                    sn('ms', bd('加力'), p.fpPlus > 0 ? `（当前 +${p.fpPlus}）` : ''),
                    seg(restFpPlusOptions, p.fpPlus, (value) => send({ type: 'SET_FP_PLUS', value }, { debounceSave: true }), 'rest-fp-plus', '战外加力', true),
                  ),
                  dm('每次出招多耗内力换额外伤害'),
                )
              : null,
            dvt('ds gt', 'rest-idle-rate-note', formatIdleRateSummary(restVm.idleRates, registry.balance.clock)),
          ),
          closeDrawer,
          undefined,
          cb('指南', openHelp, 'rest-guide-btn', { c: 'gd-b' }),
        )
      : null,
    !(qk === 'npc' && Boolean(npcSheet)) && qk !== 'cultivate'
      ? dv(
          'context-dock',
          nextStepHint ? dvt('nsh', 'next-step-hint', nextStepHint) : null,
          dvt(
            'cq-r',
            'exploration-entity-row',
            sn('dr-l', roomSummary.npcs.length > 0 ? '人物' : '静修'),
            dv(
              'dr-i',
              roomSummary.npcs.map((npc) => {
                const badge = getNpcRoleBadge(npc, state, registry);
                return pb(
                  fr(npc.name, badge ? sn('npc-rg', `·${badge}`) : null),
                  () => onToggleDrawer({ kind: 'npc', npcId: npc.npcId }),
                  `quick-npc-direct-${npc.npcId}`,
                  { c: 'dnb', k: npc.npcId },
                );
              }),
            ),
            dv(
              'sh-act',
              cb(hasAnyInjury ? '休整·伤' : '休整', () => onToggleDrawer({ kind: 'cultivate' }), 'quick-cultivate-btn', hasAnyInjury ? { c: 'span-damage' } : undefined),
              cb('指南', openHelp, 'quick-guide-btn', { c: 'gd-b' }),
            ),
          ),
          <div className="cpk" aria-label="去向罗盘" data-testid="exploration-quick-row">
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
                  unmatchedBackLink ? (
                    <button
                      type="button"
                      className="ca-b compass-btn"
                      data-testid={`quick-exit-${unmatchedBackLink.targetNodeId}`}
                      data-back="true"
                      onClick={() => send({ type: 'GO_BACK' })}
                    >
                      {sn('cp-d', '返回·')}
                      {unmatchedBackLink.label.replace(/^(?:←\s*)?返回\s*/, '')}
                    </button>
                  ) : null,
                )
              : null}
          </div>,
        )
      : null,
  );
}
