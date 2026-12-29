import type { ContentRegistry } from '@wuxia/content-schema';
import {
  derivePlayerStats,
  formatCompactNumber,
  resolvePerceivedNpcRealm,
  type CombatFrameSnapshot,
  type GameCommand,
  type GameState,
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

function extractCompactStunTag(labels: readonly string[], isSelf: boolean): string | null {
  for (const lb of labels) {
    if (isSelf ? lb.startsWith('自身僵直') : lb.includes('定身')) {
      const m = /(\d+)合/.exec(lb);
      const word = isSelf ? '停手' : '定身';
      return m?.[1] ? `[${word}${m[1]}合]` : `[${word}]`;
    }
  }
  return null;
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
    const enemyNpc = registry.getNpc(combatMeta.enemyId);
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

    const selfStun = pf
      ? extractCompactStunTag(pf.activeStatusLabels, true)
      : (ac?.playerStunRounds ?? 0) > 0
        ? `[停手${ac!.playerStunRounds}合]`
        : null;
    const enemyStun = pf
      ? extractCompactStunTag(pf.activeStatusLabels, false)
      : (ac?.enemyStunRounds ?? 0) > 0
        ? `[定身${ac!.enemyStunRounds}合]`
        : null;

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
              {selfStun ? <span className="span-warning meta-sm">{selfStun}</span> : null}
            </div>
          </div>

          <div className="combat-versus-row" data-testid="combat-enemy-line">
            <div className="combat-versus-left">
              <strong>{enemyName}</strong>
              <span className="combat-versus-hp">血 {formatVitalPair(tHp, tMaxHp)}</span>
              {tMaxHp < tFullHp ? <span className="span-accent meta-sm">[伤]</span> : null}
            </div>

            <div className="combat-versus-right">
              <span className={enemyStun ? 'span-accent meta-sm' : 'meta-sm'}>
                {enemyRealm ? `${enemyRealm}·` : ''}
                {enemyStun ?? tInjury}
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
        <button
          type="button"
          className="chrome-action-btn"
          data-testid="header-leave-dialogue-btn"
          onClick={() => onDispatchCommand({ type: 'END_DIALOGUE' })}
        >
          暂离
        </button>
      </header>
    );
  }

  const hasInternalInjury = p.maxhp < derived.fullHp;
  const isCriticalHp = derived.fullHp > 0 && p.hp / derived.fullHp < 0.4;
  const hasFp = p.maxfp > 0 || p.fp > 0;
  const hpPrefix = hasFp || isCriticalHp ? '血 ' : '气血 ';
  const nonInjuryAlert = state.overflowStash.length > 0 ? '临时存放' : null;

  return (
    <header className="status-header" data-testid="pure-text-status-header">
      <button
        type="button"
        className="header-tap-left"
        aria-pressed={activeOverlay === 'character'}
        data-testid="header-location-line"
        onClick={() => onToggleOverlay('character')}
      >
        <span>{locationText}</span>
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
              {hpPrefix}
              {formatVitalPair(p.hp, p.maxhp)}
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
    </header>
  );
}
