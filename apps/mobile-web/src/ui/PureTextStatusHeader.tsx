import type { ContentRegistry } from '@wuxia/content-schema';
import {
  derivePlayerStats,
  formatCompactNumber,
  resolveCombatNpc,
  resolvePerceivedNpcRealm,
  type CombatFrameSnapshot,
  type CombatStatusEntry,
  type GameCommand,
  type GameState,
  type PendingIdlePreview,
} from '@wuxia/engine';
import type React from 'react';
import type { CombatPlaybackSpeed, UiPreferences } from '../platform/storage.js';
import {
  getEnemyExternalInjury,
  type OverlayTab,
  type PresentedCombatMeta,
} from '../store/gameStore.js';
import { CyclingTextControl } from './CyclingTextControl.js';

export const COMBAT_SPEED_OPTIONS: ReadonlyArray<{ label: string; value: CombatPlaybackSpeed }> = [
  { label: '慢', value: 'beat' },
  { label: '快', value: 'fast' },
  { label: '瞬', value: 'instant' },
];

export function formatVitalPair(cur: number, max: number): string {
  return max >= 10000
    ? `${formatCompactNumber(cur)}/${formatCompactNumber(max)}`
    : `${cur}/${max}`;
}

const STATUS_PRIORITY_TOKENS = [
  '停手',
  '定身',
  '缴械',
  '中毒',
  '残影',
  '破防',
  '护体',
  '加攻',
  '降攻',
  '目眩',
  '凝神',
  '迟缓',
  '身法',
  '乏力',
  '增力',
  '滞步',
  '疾行',
] as const;

function mapStatusKindWord(st: CombatStatusEntry): string {
  switch (st.kind) {
    case 'disarm':
      return '缴械';
    case 'phantom_dodge':
      return '残影';
    case 'poison':
      return '中毒';
    case 'atk':
      return st.delta >= 0 ? '加攻' : '降攻';
    case 'pdef':
      return st.delta >= 0 ? '护体' : '破防';
    case 'hit':
      return st.delta >= 0 ? '凝神' : '目眩';
    case 'eva':
      return st.delta >= 0 ? '身法' : '迟缓';
    case 'str':
      return st.delta >= 0 ? '增力' : '乏力';
    case 'agi':
      return st.delta >= 0 ? '疾行' : '滞步';
  }
}

function statusBadgePriority(word: string): number {
  const idx = STATUS_PRIORITY_TOKENS.indexOf(word as (typeof STATUS_PRIORITY_TOKENS)[number]);
  return idx >= 0 ? idx : STATUS_PRIORITY_TOKENS.length;
}

/**
 * Formats at most 2 compact status tags (plus `+N` overflow badge if >2) to strictly preserve
 * the 92px 2-row combat header height at 360px@21px without wrapping.
 */
export function formatCompactStatusBadges(
  labels: readonly string[] | null,
  enemyName: string,
  isSelf: boolean,
  fallbackStatuses?: readonly CombatStatusEntry[],
  fallbackStunRounds = 0,
  maxBadges = 2,
): string[] {
  const rawEntries: Array<{ word: string; rounds: number | null }> = [];

  if (labels !== null) {
    for (const lb of labels) {
      const isPlayerLabel = lb.startsWith('自身');
      if (isSelf && !isPlayerLabel) continue;
      if (!isSelf && isPlayerLabel) continue;
      const body = isPlayerLabel
        ? lb.slice(2)
        : enemyName && lb.startsWith(enemyName)
          ? lb.slice(enemyName.length)
          : lb;
      const m = /^([^\d(（]+)(?:[（(]?(\d+)合[）)]?)?/.exec(body.trim());
      if (!m?.[1]) continue;
      let word = m[1].trim();
      if (isSelf && (word === '僵直' || word === '定身')) {
        word = '停手';
      }
      const rounds = m[2] ? Number.parseInt(m[2], 10) : null;
      rawEntries.push({ word, rounds: Number.isFinite(rounds) ? rounds : null });
    }
  } else {
    if (fallbackStunRounds > 0) {
      rawEntries.push({ word: isSelf ? '停手' : '定身', rounds: fallbackStunRounds });
    }
    if (fallbackStatuses) {
      const side = isSelf ? 'player' : 'enemy';
      for (const st of fallbackStatuses) {
        if (st.side !== side || st.remainingRounds <= 0) continue;
        rawEntries.push({ word: mapStatusKindWord(st), rounds: st.remainingRounds });
      }
    }
  }

  rawEntries.sort((a, b) => statusBadgePriority(a.word) - statusBadgePriority(b.word));
  const badges = rawEntries.map((e) => (e.rounds ? `[${e.word}${e.rounds}合]` : `[${e.word}]`));
  const cap = Math.max(1, maxBadges);
  if (badges.length <= cap) return badges;
  return [...badges.slice(0, cap), `+${badges.length - cap}`];
}

export interface PureTextStatusHeaderProps {
  state: GameState;
  registry: ContentRegistry;
  presentedFrame: CombatFrameSnapshot | null;
  presentedCombatMeta: PresentedCombatMeta | null;
  isPlayingBeats: boolean;
  activeOverlay: OverlayTab | null;
  isRestDrawerOpen: boolean;
  replayRoundCount: number;
  liveIdlePreview?: PendingIdlePreview | null;
  prefs: UiPreferences;
  onToggleOverlay: (tab: OverlayTab) => void;
  onToggleRestDrawer: () => void;
  onToggleCombatReplay: () => void;
  onDispatchCommand: (command: GameCommand) => void;
  onUpdatePrefs: (patch: Partial<UiPreferences>, options?: { debounceSave?: boolean }) => void;
  onFastForwardBeats: () => void;
}

export function PureTextStatusHeader({
  state,
  registry,
  presentedFrame,
  presentedCombatMeta,
  isPlayingBeats,
  activeOverlay,
  isRestDrawerOpen,
  replayRoundCount,
  liveIdlePreview = null,
  prefs,
  onToggleOverlay,
  onToggleRestDrawer,
  onToggleCombatReplay,
  onDispatchCommand,
  onUpdatePrefs,
  onFastForwardBeats,
}: PureTextStatusHeaderProps): React.JSX.Element {
  const p = state.player;
  const derived = derivePlayerStats(p, registry);
  const locationText = registry.getNode(state.currentNodeId)?.name ?? state.currentNodeId;
  const ac = state.activeCombat;
  const combatMeta = ac ?? (isPlayingBeats && presentedCombatMeta ? presentedCombatMeta : null);

  if (combatMeta) {
    const enemyNpc = resolveCombatNpc(state, combatMeta.enemyId, registry);
    const enemyName = enemyNpc?.name ?? combatMeta.enemyId;
    const enemyRealm = enemyNpc ? resolvePerceivedNpcRealm(p, enemyNpc, registry).displayLabel : '';
    const modeTitle = combatMeta.mode === 'spar' ? '切磋' : '决斗';
    const roundNum = isPlayingBeats && presentedCombatMeta ? presentedCombatMeta.round : combatMeta.round;

    const pf = presentedFrame;
    const aHp = pf ? pf.actorHp : p.hp;
    const aMaxHp = pf ? pf.actorMaxHp : p.maxhp;
    const aFullHp = pf ? pf.actorFullHp : derived.fullHp;
    const aFp = pf ? pf.actorFp : p.fp;
    const aMaxFp = pf ? pf.actorMaxFp : p.maxfp;

    const tHp = pf ? pf.targetHp : (ac?.enemyHp ?? 0);
    const tMaxHp = pf ? pf.targetMaxHp : (ac?.enemyMaxHp ?? 1);
    const tFullHp = pf ? pf.targetFullHp : (ac?.enemyFullHp ?? 1);
    const tInjuryFull = pf ? pf.targetInjuryText : getEnemyExternalInjury(tHp, tFullHp, registry);
    const tInjury = tInjuryFull.split('，')[0] ?? tInjuryFull;

    const selfBadges = formatCompactStatusBadges(
      pf ? pf.activeStatusLabels : null,
      enemyName,
      true,
      ac?.activeStatuses,
      ac?.playerStunRounds ?? 0,
    );
    const enemyBadgeCap = Array.from(enemyRealm).length >= 4 ? 1 : 2;
    const enemyBadges = formatCompactStatusBadges(
      pf ? pf.activeStatusLabels : null,
      enemyName,
      false,
      ac?.activeStatuses,
      ac?.enemyStunRounds ?? 0,
      enemyBadgeCap,
    );
    const selfStatusText = selfBadges.length > 0 ? selfBadges.join('') : null;
    const enemyStatusText = enemyBadges.length > 0 ? enemyBadges.join('') : null;

    const isSelfCrit = aFullHp > 0 && aHp / aFullHp < 0.4;
    const isSelfInjured = aMaxHp < aFullHp;

    return (
      <header className="status-header is-combat" data-testid="pure-text-status-header">
        <div className="combat-ctrl-bar">
          <div className="header-combat-title" data-testid="combat-header-title">
            {modeTitle} · 第 {roundNum} 合
          </div>
          <div className="header-combat-controls">
            {isPlayingBeats ? (
              <button
                type="button"
                className="chrome-action-btn"
                data-testid="combat-fast-forward-btn"
                onClick={onFastForwardBeats}
              >
                快进
              </button>
            ) : null}
            <button
              type="button"
              className={`chrome-action-btn${activeOverlay === 'replay' ? ' is-active' : ''}`}
              data-testid="combat-replay-btn"
              onClick={onToggleCombatReplay}
            >
              {replayRoundCount > 0 ? `回放(${replayRoundCount})` : '回放'}
            </button>
            <CyclingTextControl
              prefixLabel="速度"
              options={COMBAT_SPEED_OPTIONS}
              currentValue={prefs.combatSpeed}
              testId="combat-speed-cycle"
              onSelectImmediate={(combatSpeed) => onUpdatePrefs({ combatSpeed }, { debounceSave: true })}
            />
          </div>
        </div>

        <div className="combat-versus-banner" data-testid="combat-versus-banner">
          <div className="combat-versus-row" data-testid="combat-self-line">
            <div className="combat-versus-left">
              <strong>【你】</strong>
              {isSelfCrit ? (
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
                  {aMaxHp >= 10000 ? '[内伤]' : `[伤·满${aFullHp}]`}
                </span>
              ) : null}
            </div>

            <div className="combat-versus-right">
              {aMaxFp > 0 || aFp > 0 ? (
                <span className="meta-sm">
                  内 {formatVitalPair(aFp, aMaxFp)}
                  {p.fpPlus > 0 ? `(+${p.fpPlus})` : ''}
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
              <span
                className={enemyStatusText ? 'span-accent meta-sm' : 'meta-sm'}
                data-testid="combat-enemy-status-badges"
              >
                {enemyRealm ? `${enemyRealm}·` : ''}
                {enemyStatusText ?? tInjury}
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
        {activeOverlay !== 'ending' ? (
          <button
            type="button"
            className="chrome-action-btn"
            data-testid="header-leave-dialogue-btn"
            onClick={() => onDispatchCommand({ type: 'END_DIALOGUE' })}
          >
            暂离
          </button>
        ) : null}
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
          onClick={() => onToggleOverlay('map')}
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
          onClick={onToggleRestDrawer}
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
        onClick={() => onToggleOverlay('character')}
      >
        实战经验 {formatCompactNumber(liveExp)} · 潜能 {formatCompactNumber(livePot)} · 银两{' '}
        {formatCompactNumber(liveGold)}两
      </button>
    </header>
  );
}
