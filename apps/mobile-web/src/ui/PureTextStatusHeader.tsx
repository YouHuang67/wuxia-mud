import {
  collectPlayerCombatActives,
  derivePlayerStats,
  formatCompactNumber,
  resolveCombatNpc,
  resolvePerceivedNpcRealm,
  type CombatStatusEntry,
  type GameState,
  type PendingIdlePreview,
} from '@wuxia/engine';
import type React from 'react';
import type { CombatPlaybackSpeed } from '../platform/storage.js';
import { buildLiveResources, getEnemyExternalInjury, type GameStoreState, type OverlayTab } from '../store/gameStore.js';
import { CyclingTextControl, bd, bn, cb, dv, dvt, mkOpts, sn, snt } from './CyclingTextControl.js';

export const COMBAT_SPEED_OPTIONS = mkOpts<CombatPlaybackSpeed>([['慢', 'beat'], ['快', 'fast'], ['极速', 'instant']]);

export function formatVitalPair(cur: number, max: number): string {
  return max >= 10000 ? `${formatCompactNumber(cur)}/${formatCompactNumber(max)}` : `${cur}/${max}`;
}

const STATUS_META: Record<CombatStatusEntry['kind'], readonly [string, string, string?]> = {
  disarm: ['缴械', '兵器暂落'],
  poison: ['中毒', '每合扣血'],
  phantom_dodge: ['残影', '闪避大增'],
  pdef: ['护体', '防御', '破防'],
  atk: ['加攻', '攻击', '降攻'],
  hit: ['凝神', '命中', '目眩'],
  eva: ['身法', '闪避', '迟缓'],
  str: ['增力', '臂力', '乏力'],
  agi: ['疾行', '敏捷', '滞步'],
};

const STATUS_PRIORITY_TOKENS = [
  '停手',
  '定身',
  ...Object.values(STATUS_META).flatMap(([a, , b]) => (!b ? [a] : a === '加攻' ? [a, b] : [b, a])),
];

export function mapStatusKindWord(st: CombatStatusEntry): string {
  const m = STATUS_META[st.kind];
  return st.delta >= 0 ? m[0] : (m[2] ?? m[0]);
}

export function describeCombatStatus(st: CombatStatusEntry): string {
  const b = STATUS_META[st.kind][1];
  return b.length > 2 ? b : `${b}${st.delta >= 0 ? '提升' : '降低'}`;
}

export function collectCombatStatusItems(
  ac: { playerStunRounds: number; enemyStunRounds: number; activeStatuses?: readonly CombatStatusEntry[] },
  enemyName: string,
  selfStunWord: string,
): Array<readonly [string, string]> {
  const out: Array<readonly [string, string]> = [];
  if (ac.playerStunRounds > 0) out.push([`自身${selfStunWord}(${ac.playerStunRounds}合)`, '无法出招']);
  if (ac.enemyStunRounds > 0) out.push([`${enemyName}定身(${ac.enemyStunRounds}合)`, '暂难反击']);
  for (const st of ac.activeStatuses ?? []) {
    if (st.remainingRounds > 0) {
      out.push([`${st.side === 'player' ? '自身' : enemyName}${mapStatusKindWord(st)}(${st.remainingRounds}合)`, describeCombatStatus(st)]);
    }
  }
  return out;
}

export function formatCompactStatusBadges(
  labels: readonly string[] | null,
  enemyName: string,
  isSelf: boolean,
  fallbackStatuses?: readonly CombatStatusEntry[],
  fallbackStunRounds = 0,
  maxBadges = 2,
): string[] {
  const raw: Array<readonly [string, number | null]> = [];
  if (labels !== null) {
    for (const lb of labels) {
      const self = lb.startsWith('自身');
      if (self !== isSelf) continue;
      const body = self ? lb.slice(2) : enemyName && lb.startsWith(enemyName) ? lb.slice(enemyName.length) : lb;
      const m = /^([^\d(（]+)(?:[（(]?(\d+)合[）)]?)?/.exec(body.trim());
      if (!m?.[1]) continue;
      let word = m[1].trim();
      if (isSelf && (word === '僵直' || word === '定身')) word = '停手';
      const r = m[2] ? Number.parseInt(m[2], 10) : NaN;
      raw.push([word, Number.isFinite(r) ? r : null]);
    }
  } else {
    if (fallbackStunRounds > 0) raw.push([isSelf ? '停手' : '定身', fallbackStunRounds]);
    const side = isSelf ? 'player' : 'enemy';
    for (const st of fallbackStatuses ?? []) {
      if (st.side === side && st.remainingRounds > 0) raw.push([mapStatusKindWord(st), st.remainingRounds]);
    }
  }
  const prio = (w: string) => {
    const i = STATUS_PRIORITY_TOKENS.indexOf(w);
    return i < 0 ? 99 : i;
  };
  raw.sort((a, b) => prio(a[0]) - prio(b[0]));
  const badges = raw.map(([w, r]) => (r ? `[${w}${r}合]` : `[${w}]`));
  const cap = Math.max(1, maxBadges);
  return badges.length <= cap ? badges : [...badges.slice(0, cap), `+${badges.length - cap}`];
}

export interface PureTextStatusHeaderProps {
  s: GameStoreState;
  state: GameState;
  activeOverlay: OverlayTab | null;
  liveIdlePreview?: PendingIdlePreview | null;
}

function renderHpChip(hp: number, maxHp: number, fullHp: number, injured: boolean, critTid: string, normCls: string) {
  return fullHp > 0 && hp / fullHp < 0.4
    ? snt('hp-crit-badge', critTid, `血 ${formatVitalPair(hp, maxHp)}·危`)
    : sn(`${normCls}${hp < maxHp || injured ? ' span-damage' : ''}`, `血 ${formatVitalPair(hp, maxHp)}`);
}

export function PureTextStatusHeader({
  s,
  state,
  activeOverlay,
  liveIdlePreview = null,
}: PureTextStatusHeaderProps): React.JSX.Element {
  const { registry, presentedFrame, presentedCombatMeta, isPlayingBeats, prefs } = s;
  const replayRoundCount =
    (s.activeBattleId ? s.combatReplays.find((r) => r.battleId === s.activeBattleId)?.rounds.length : 0) ?? 0;
  const toggleOverlay = (tab: OverlayTab) => s.setActiveOverlay(s.activeOverlay === tab ? null : tab);
  const openDrawer = (kind: 'cultivate' | 'combat_help') => {
    if (kind === 'combat_help' && s.autoCombatActive) s.stopAutoCombat();
    if (s.activeOverlay !== null) s.setActiveOverlay(null);
    s.toggleQuickDrawer({ kind });
  };
  const p = state.player;
  const derived = derivePlayerStats(p, registry);
  const locationText = registry.getNode(state.currentNodeId)?.name ?? state.currentNodeId;
  const ac = state.activeCombat;
  const combatMeta = ac ?? (isPlayingBeats && presentedCombatMeta ? presentedCombatMeta : null);

  if (combatMeta) {
    const enemyNpc = resolveCombatNpc(state, combatMeta.enemyId, registry);
    const enemyName = enemyNpc?.name ?? combatMeta.enemyId;
    const enemyRealm = enemyNpc ? resolvePerceivedNpcRealm(p, enemyNpc, registry).displayLabel : '';
    const pf = presentedFrame;
    const {
      actorHp: aHp = p.hp,
      actorMaxHp: aMaxHp = p.maxhp,
      actorFullHp: aFullHp = derived.fullHp,
      actorFp: aFp = p.fp,
      actorMaxFp: aMaxFp = p.maxfp,
      targetHp: tHp = ac?.enemyHp ?? 0,
      targetMaxHp: tMaxHp = ac?.enemyMaxHp ?? 1,
      targetFullHp: tFullHp = ac?.enemyFullHp ?? 1,
    } = pf ?? {};
    const tInjury = (pf?.targetInjuryText ?? getEnemyExternalInjury(tHp, tFullHp, registry)).split('，')[0]!;
    const badge = (self: boolean, max = 2) =>
      formatCompactStatusBadges(
        pf ? pf.activeStatusLabels : null,
        enemyName,
        self,
        ac?.activeStatuses,
        self ? (ac?.playerStunRounds ?? 0) : (ac?.enemyStunRounds ?? 0),
        max,
      ).join('');
    const selfStatusText = badge(true);
    const enemyStatusText = badge(false, Array.from(enemyRealm).length >= 4 ? 1 : 2);
    const isSelfInjured = aMaxHp < aFullHp;
    const hasCombatActives = collectPlayerCombatActives(state, registry).length > 0;
    const isHelpOpen = activeOverlay === null && s.quickDrawer?.kind === 'combat_help';

    return (
      <header className="status-header is-combat" data-testid="pure-text-status-header">
        {dv(
          'cb-bar',
          dvt(
            'hc-ttl',
            'combat-header-title',
            `${combatMeta.mode === 'spar' ? '切磋' : '决斗'} · 第 ${isPlayingBeats && presentedCombatMeta ? presentedCombatMeta.round : combatMeta.round} 合`,
          ),
          dv(
            'hc-ctl',
            isPlayingBeats ? cb('快进', s.fastForwardBeats, 'combat-fast-forward-btn') : null,
            cb(replayRoundCount > 0 ? `回放(${replayRoundCount})` : '回放', () => (s.activeOverlay === 'replay' ? s.setActiveOverlay(null) : s.openReplay()), 'combat-replay-btn', { a: activeOverlay === 'replay' }),
            <CyclingTextControl
              prefixLabel="速度"
              options={COMBAT_SPEED_OPTIONS}
              currentValue={prefs.combatSpeed}
              testId="combat-speed-cycle"
              onSelectImmediate={(combatSpeed) => s.updatePreferences({ combatSpeed }, { debounceSave: true })}
            />,
            ac?.phase === 'active' ? cb('说明', () => openDrawer('combat_help'), 'combat-help-btn', { a: isHelpOpen, e: isHelpOpen }) : null,
          ),
        )}

        {dvt(
          'vs-box',
          'combat-versus-banner',
          dvt(
            'vs-row',
            'combat-self-line',
            dv(
              'vs-l',
              bd('【你】'),
              renderHpChip(aHp, aMaxHp, aFullHp, isSelfInjured, 'combat-self-crit-badge', 'vs-hp'),
              isSelfInjured ? sn('span-damage meta-sm', aMaxHp >= 10000 || p.fpPlus > 0 || selfStatusText ? '[伤]' : `[伤·满${aFullHp}]`) : null,
            ),
            dv(
              'vs-r',
              aMaxFp > 0 || aFp > 0 || hasCombatActives
                ? sn('meta-sm', `内 ${formatVitalPair(aFp, aMaxFp)}${p.fpPlus > 0 ? `(加力${p.fpPlus})` : ''}`)
                : null,
              selfStatusText ? snt('span-warning meta-sm', 'combat-self-status-badges', selfStatusText) : null,
            ),
          ),
          dvt(
            'vs-row',
            'combat-enemy-line',
            dv('vs-l', bd(enemyName), sn('vs-hp', `血 ${formatVitalPair(tHp, tMaxHp)}`), tMaxHp < tFullHp ? sn('span-accent meta-sm', '[伤]') : null),
            dv('vs-r', snt(enemyStatusText ? 'span-accent meta-sm' : 'meta-sm', 'combat-enemy-status-badges', `${enemyRealm ? `${enemyRealm}·` : ''}${enemyStatusText || tInjury}`)),
          ),
        )}
      </header>
    );
  }

  if (state.activeDialogue !== null) {
    return (
      <header className="status-header" data-testid="pure-text-status-header">
        {dvt('hc-ttl', 'header-location-line', locationText)}
        {activeOverlay !== 'ending' ? cb('暂离', () => s.dispatchCommand({ type: 'END_DIALOGUE' }), 'header-leave-dialogue-btn') : null}
      </header>
    );
  }

  const hasInternalInjury = p.maxhp < derived.fullHp;
  const hasFp = p.maxfp > 0 || p.fp > 0;
  const fcn = formatCompactNumber;
  const live = buildLiveResources(p, liveIdlePreview);

  return (
    <header className="status-header is-explore" data-testid="pure-text-status-header">
      {dv(
        'ht-r',
        bn(
          'ht-l',
          <>{sn('', locationText)}<span className="header-caret" aria-hidden="true">▾</span>{state.overflowStash.length > 0 ? sn('span-damage dim-sm', '· 临时存放') : null}</>,
          () => toggleOverlay('map'),
          'header-location-line',
          { p: activeOverlay === 'map' },
        ),
        bn(
          'ht-t',
          sn(
            'hp-capsule',
            renderHpChip(p.hp, p.maxhp, derived.fullHp, hasInternalInjury, 'explore-hp-crit-badge', 'hp-num'),
            hasInternalInjury ? snt('span-damage', 'explore-internal-injury-tag', '[内伤]') : null,
            hasFp ? sn('meta-sm', `· 内 ${formatVitalPair(p.fp, p.maxfp)}`) : null,
          ),
          () => openDrawer('cultivate'),
          'header-resource-line',
          { p: activeOverlay === null && s.quickDrawer?.kind === 'cultivate' },
        ),
      )}
      {bn(
        'ht-s',
        `实战经验 ${fcn(live.exp)} · 潜能 ${fcn(live.pot)} · 银两 ${fcn(live.gold)}两`,
        () => toggleOverlay('character'),
        'header-live-resources',
        { a: activeOverlay === 'character', p: activeOverlay === 'character' },
      )}
    </header>
  );
}
