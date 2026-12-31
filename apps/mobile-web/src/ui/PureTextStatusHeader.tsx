import {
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
import {
  getEnemyExternalInjury,
  type GameStoreState,
  type OverlayTab,
} from '../store/gameStore.js';
import { CyclingTextControl, cb } from './CyclingTextControl.js';

export const COMBAT_SPEED_OPTIONS: ReadonlyArray<{ label: string; value: CombatPlaybackSpeed }> = [
  { label: '慢', value: 'beat' },
  { label: '快', value: 'fast' },
  { label: '极速', value: 'instant' },
];

export function formatVitalPair(cur: number, max: number): string {
  return max >= 10000
    ? `${formatCompactNumber(cur)}/${formatCompactNumber(max)}`
    : `${cur}/${max}`;
}

const STATUS_META: Record<CombatStatusEntry['kind'], readonly [string, string, string]> = {
  disarm: ['缴械', '缴械', '兵器暂落，战后取回'],
  poison: ['中毒', '中毒', '每合扣血'],
  phantom_dodge: ['残影', '残影', '闪避大增'],
  pdef: ['护体', '破防', '防御'],
  atk: ['加攻', '降攻', '攻击'],
  hit: ['凝神', '目眩', '命中'],
  eva: ['身法', '迟缓', '闪避'],
  str: ['增力', '乏力', '臂力'],
  agi: ['疾行', '滞步', '敏捷'],
};

const STATUS_PRIORITY_TOKENS = [
  '停手',
  '定身',
  ...Object.values(STATUS_META).flatMap(([a, b]) => (a === b ? [a] : a === '加攻' ? [a, b] : [b, a])),
];

export function mapStatusKindWord(st: CombatStatusEntry): string {
  return STATUS_META[st.kind][st.delta >= 0 ? 0 : 1];
}

export function describeCombatStatus(st: CombatStatusEntry): string {
  const b = STATUS_META[st.kind][2];
  return b.length > 2 ? b : `${b}${st.delta >= 0 ? '提升' : '降低'}`;
}

export function formatCompactStatusBadges(
  labels: readonly string[] | null,
  enemyName: string,
  isSelf: boolean,
  fallbackStatuses?: readonly CombatStatusEntry[],
  fallbackStunRounds = 0,
  maxBadges = 2,
): string[] {
  const raw: Array<{ word: string; rounds: number | null }> = [];
  if (labels !== null) {
    for (const lb of labels) {
      const self = lb.startsWith('自身');
      if (self !== isSelf) continue;
      const body = self ? lb.slice(2) : enemyName && lb.startsWith(enemyName) ? lb.slice(enemyName.length) : lb;
      const m = /^([^\d(（]+)(?:[（(]?(\d+)合[）)]?)?/.exec(body.trim());
      if (!m?.[1]) continue;
      let word = m[1].trim();
      if (isSelf && (word === '僵直' || word === '定身')) word = '停手';
      const rounds = m[2] ? Number.parseInt(m[2], 10) : null;
      raw.push({ word, rounds: Number.isFinite(rounds) ? rounds : null });
    }
  } else {
    if (fallbackStunRounds > 0) raw.push({ word: isSelf ? '停手' : '定身', rounds: fallbackStunRounds });
    const side = isSelf ? 'player' : 'enemy';
    for (const st of fallbackStatuses ?? []) {
      if (st.side === side && st.remainingRounds > 0) raw.push({ word: mapStatusKindWord(st), rounds: st.remainingRounds });
    }
  }
  const prio = (w: string) => {
    const i = STATUS_PRIORITY_TOKENS.indexOf(w);
    return i < 0 ? 99 : i;
  };
  raw.sort((a, b) => prio(a.word) - prio(b.word));
  const badges = raw.map((e) => (e.rounds ? `[${e.word}${e.rounds}合]` : `[${e.word}]`));
  const cap = Math.max(1, maxBadges);
  return badges.length <= cap ? badges : [...badges.slice(0, cap), `+${badges.length - cap}`];
}

export interface PureTextStatusHeaderProps {
  s: GameStoreState;
  state: GameState;
  activeOverlay: OverlayTab | null;
  liveIdlePreview?: PendingIdlePreview | null;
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
  const toggleRestDrawer = () => {
    if (s.activeOverlay !== null) s.setActiveOverlay(null);
    s.toggleQuickDrawer({ kind: 'cultivate' });
  };
  const toggleCombatReplay = () => (s.activeOverlay === 'replay' ? s.setActiveOverlay(null) : s.openReplay());
  const isHelpDrawerOpen = activeOverlay === null && s.quickDrawer?.kind === 'combat_help';
  const toggleCombatHelp = () => {
    if (s.autoCombatActive) s.stopAutoCombat();
    if (s.activeOverlay !== null) s.setActiveOverlay(null);
    s.toggleQuickDrawer({ kind: 'combat_help' });
  };
  const isRestDrawerOpen = activeOverlay === null && s.quickDrawer?.kind === 'cultivate';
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
    const aHp = pf?.actorHp ?? p.hp;
    const aMaxHp = pf?.actorMaxHp ?? p.maxhp;
    const aFullHp = pf?.actorFullHp ?? derived.fullHp;
    const aFp = pf?.actorFp ?? p.fp;
    const aMaxFp = pf?.actorMaxFp ?? p.maxfp;
    const tHp = pf?.targetHp ?? ac?.enemyHp ?? 0;
    const tMaxHp = pf?.targetMaxHp ?? ac?.enemyMaxHp ?? 1;
    const tFullHp = pf?.targetFullHp ?? ac?.enemyFullHp ?? 1;
    const tInjury = (pf?.targetInjuryText ?? getEnemyExternalInjury(tHp, tFullHp, registry)).split('，')[0]!;
    const selfStatusText = formatCompactStatusBadges(
      pf ? pf.activeStatusLabels : null,
      enemyName,
      true,
      ac?.activeStatuses,
      ac?.playerStunRounds ?? 0,
    ).join('');
    const enemyStatusText = formatCompactStatusBadges(
      pf ? pf.activeStatusLabels : null,
      enemyName,
      false,
      ac?.activeStatuses,
      ac?.enemyStunRounds ?? 0,
      Array.from(enemyRealm).length >= 4 ? 1 : 2,
    ).join('');
    const isSelfInjured = aMaxHp < aFullHp;

    return (
      <header className="status-header is-combat" data-testid="pure-text-status-header">
        <div className="combat-ctrl-bar">
          <div className="header-combat-title" data-testid="combat-header-title">
            {combatMeta.mode === 'spar' ? '切磋' : '决斗'} · 第{' '}
            {isPlayingBeats && presentedCombatMeta ? presentedCombatMeta.round : combatMeta.round} 合
          </div>
          <div className="header-combat-controls">
            {isPlayingBeats ? cb('快进', s.fastForwardBeats, 'combat-fast-forward-btn') : null}
            {cb(
              replayRoundCount > 0 ? `回放(${replayRoundCount})` : '回放',
              toggleCombatReplay,
              'combat-replay-btn',
              false,
              activeOverlay === 'replay',
            )}
            <CyclingTextControl
              prefixLabel="速度"
              options={COMBAT_SPEED_OPTIONS}
              currentValue={prefs.combatSpeed}
              testId="combat-speed-cycle"
              onSelectImmediate={(combatSpeed) => s.updatePreferences({ combatSpeed }, { debounceSave: true })}
            />
            {ac?.phase === 'active'
              ? cb('说明', toggleCombatHelp, 'combat-help-btn', false, isHelpDrawerOpen, undefined, isHelpDrawerOpen)
              : null}
          </div>
        </div>

        <div className="combat-versus-banner" data-testid="combat-versus-banner">
          <div className="combat-versus-row" data-testid="combat-self-line">
            <div className="combat-versus-left">
              <strong>【你】</strong>
              {aFullHp > 0 && aHp / aFullHp < 0.4 ? (
                <span className="hp-crit-badge" data-testid="combat-self-crit-badge">
                  血 {formatVitalPair(aHp, aMaxHp)}·危
                </span>
              ) : (
                <span className={`combat-versus-hp${aHp < aMaxHp || isSelfInjured ? ' span-damage' : ''}`}>
                  血 {formatVitalPair(aHp, aMaxHp)}
                </span>
              )}
              {isSelfInjured ? (
                <span className="span-damage meta-sm">
                  {aMaxHp >= 10000 || p.fpPlus > 0 || selfStatusText ? '[伤]' : `[伤·满${aFullHp}]`}
                </span>
              ) : null}
            </div>
            <div className="combat-versus-right">
              {aMaxFp > 0 || aFp > 0 ? (
                <span className="meta-sm">
                  内 {formatVitalPair(aFp, aMaxFp)}
                  {p.fpPlus > 0 ? `(加力${p.fpPlus})` : ''}
                </span>
              ) : null}
              {selfStatusText ? (
                <span className="span-warning meta-sm" data-testid="combat-self-status-badges">
                  {selfStatusText}
                </span>
              ) : null}
            </div>
          </div>

          <div className="combat-versus-row" data-testid="combat-enemy-line">
            <div className="combat-versus-left">
              <strong>{enemyName}</strong>
              <span className="combat-versus-hp">血 {formatVitalPair(tHp, tMaxHp)}</span>
              {tMaxHp < tFullHp ? <span className="span-accent meta-sm">[伤]</span> : null}
            </div>
            <div className="combat-versus-right">
              <span className={enemyStatusText ? 'span-accent meta-sm' : 'meta-sm'} data-testid="combat-enemy-status-badges">
                {enemyRealm ? `${enemyRealm}·` : ''}
                {enemyStatusText || tInjury}
              </span>
            </div>
          </div>
        </div>
      </header>
    );
  }

  if (state.activeDialogue !== null) {
    return (
      <header className="status-header" data-testid="pure-text-status-header">
        <div className="header-combat-title" data-testid="header-location-line">
          {locationText}
        </div>
        {activeOverlay !== 'ending'
          ? cb('暂离', () => s.dispatchCommand({ type: 'END_DIALOGUE' }), 'header-leave-dialogue-btn')
          : null}
      </header>
    );
  }

  const hasInternalInjury = p.maxhp < derived.fullHp;
  const isCriticalHp = derived.fullHp > 0 && p.hp / derived.fullHp < 0.4;
  const hasFp = p.maxfp > 0 || p.fp > 0;
  const nonInjuryAlert = state.overflowStash.length > 0 ? '临时存放' : null;
  const liveExp = p.exp + (liveIdlePreview?.deltaExp ?? 0);
  const livePot = p.potential + (liveIdlePreview?.deltaPot ?? 0);
  const liveGold = p.gold + (liveIdlePreview?.deltaGold ?? 0);

  return (
    <header className="status-header is-explore" data-testid="pure-text-status-header">
      <div className="header-top-row">
        <button
          type="button"
          className="header-tap-left"
          aria-pressed={activeOverlay === 'map'}
          data-testid="header-location-line"
          onClick={() => toggleOverlay('map')}
        >
          <span>{locationText}</span>
          <span className="header-caret" aria-hidden="true">
            ▾
          </span>
          {nonInjuryAlert ? <span className="span-damage dim-sm">· {nonInjuryAlert}</span> : null}
        </button>

        <button
          type="button"
          className="header-tap-right"
          aria-pressed={isRestDrawerOpen}
          data-testid="header-resource-line"
          onClick={toggleRestDrawer}
        >
          <span className="hp-capsule">
            {isCriticalHp ? (
              <span className="hp-crit-badge" data-testid="explore-hp-crit-badge">
                血 {formatVitalPair(p.hp, p.maxhp)}·危
              </span>
            ) : (
              <span className={`hp-num${p.hp < p.maxhp || hasInternalInjury ? ' span-damage' : ''}`}>
                血 {formatVitalPair(p.hp, p.maxhp)}
              </span>
            )}
            {hasInternalInjury ? (
              <span className="span-damage" data-testid="explore-internal-injury-tag">
                [内伤]
              </span>
            ) : null}
            {hasFp ? <span className="meta-sm">· 内 {formatVitalPair(p.fp, p.maxfp)}</span> : null}
          </span>
        </button>
      </div>

      <button
        type="button"
        className={`header-sub-strip${activeOverlay === 'character' ? ' is-active' : ''}`}
        aria-pressed={activeOverlay === 'character'}
        data-testid="header-live-resources"
        onClick={() => toggleOverlay('character')}
      >
        实战经验 {formatCompactNumber(liveExp)} · 潜能 {formatCompactNumber(livePot)} · 银两{' '}
        {formatCompactNumber(liveGold)}两
      </button>
    </header>
  );
}
