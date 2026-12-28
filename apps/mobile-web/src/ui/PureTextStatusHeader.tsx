import type { ContentRegistry } from '@wuxia/content-schema';
import {
  derivePlayerStats,
  formatCompactNumber,
  selectStatusHeader,
  type CombatFrameSnapshot,
  type GameCommand,
  type GameState,
} from '@wuxia/engine';
import type React from 'react';
import type { CombatPlaybackSpeed, UiPreferences } from '../platform/storage.js';
import type { OverlayTab, PresentedCombatMeta } from '../store/gameStore.js';
import { CyclingTextControl } from './CyclingTextControl.js';

export function buildTenCellHpGauge(hp: number, maxhp: number, fullHp: number): string {
  const safeFull = Math.max(1, fullHp);
  const clampedHp = Math.max(0, Math.min(maxhp, hp));
  const clampedMax = Math.max(clampedHp, Math.min(safeFull, maxhp));
  const filled = Math.max(0, Math.min(10, Math.round((clampedHp / safeFull) * 10)));
  const cap = Math.max(filled, Math.min(10, Math.round((clampedMax / safeFull) * 10)));
  const wound = cap - filled;
  const internal = 10 - cap;
  return `${'■'.repeat(filled)}${'□'.repeat(wound)}${'×'.repeat(internal)}`;
}

const COMBAT_SPEED_OPTIONS: ReadonlyArray<{ label: string; value: CombatPlaybackSpeed }> = [
  { label: '逐句', value: 'beat' },
  { label: '疾速', value: 'fast' },
  { label: '瞬出', value: 'instant' },
];

export interface PureTextStatusHeaderProps {
  state: GameState;
  registry: ContentRegistry;
  presentedFrame: CombatFrameSnapshot | null;
  presentedCombatMeta: PresentedCombatMeta | null;
  isPlayingBeats: boolean;
  activeOverlay: OverlayTab | null;
  prefs: UiPreferences;
  onToggleOverlay: (tab: OverlayTab) => void;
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
  prefs,
  onToggleOverlay,
  onDispatchCommand,
  onUpdatePrefs,
  onFastForwardBeats,
}: PureTextStatusHeaderProps): React.JSX.Element {
  const vm = selectStatusHeader(state, registry);
  const activeCombat = state.activeCombat;
  const combatMeta =
    activeCombat ?? (isPlayingBeats && presentedCombatMeta ? presentedCombatMeta : null);

  // Combat Mode: Single-row 46px header with anti-spoiler stun tags on left & playback speed on right
  if (combatMeta) {
    const enemyName = registry.getNpc(combatMeta.enemyId)?.name ?? combatMeta.enemyId;
    const modeTitle = combatMeta.mode === 'spar' ? '比武切磋' : '生死决斗';
    const roundNum =
      isPlayingBeats && presentedCombatMeta ? presentedCombatMeta.round : combatMeta.round;

    const statusTags: string[] = [];
    if (presentedFrame !== null) {
      statusTags.push(...presentedFrame.activeStatusLabels);
    } else if (activeCombat) {
      if (activeCombat.playerStunRounds > 0) {
        statusTags.push(`自身僵直(${activeCombat.playerStunRounds}合)`);
      }
      if (activeCombat.enemyStunRounds > 0) {
        statusTags.push(`${enemyName}定身(${activeCombat.enemyStunRounds}合)`);
      }
    }

    return (
      <header className="status-header" data-testid="pure-text-status-header">
        <div className="header-combat-title" data-testid="combat-header-title">
          {modeTitle} · 第 {roundNum} 合
          {statusTags.length > 0 ? ` · ${statusTags.join(' ')}` : ''}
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
          <CyclingTextControl
            prefixLabel="流速"
            options={COMBAT_SPEED_OPTIONS}
            currentValue={prefs.combatSpeed}
            testId="combat-speed-cycle"
            onSelectImmediate={(val) => onUpdatePrefs({ combatSpeed: val }, { debounceSave: true })}
          />
        </div>
      </header>
    );
  }

  // Exploration / Dialogue / Overlay: Single-row 46px minimalist header
  // Left = Location (with subtle alert only when abnormal); Right = Core HP (and FP/MP ONLY when unlocked > 0)
  const p = state.player;
  const derived = derivePlayerStats(p, registry);
  const hasInternalInjury = p.maxhp < derived.fullHp;
  const hasFp = p.maxfp > 0 || p.fp > 0;
  const hasMp = p.maxmp > 0 || derived.fullMp > 0;

  const hpLabelPrefix = hasFp || hasMp ? '血 ' : '气血 ';
  const hpDisplay =
    p.maxhp >= 10000
      ? `${hpLabelPrefix}${formatCompactNumber(p.hp)}`
      : `${hpLabelPrefix}${p.hp}/${p.maxhp}`;

  const vitalsParts: string[] = [];
  if (prefs.showCharGauge) {
    vitalsParts.push(`${buildTenCellHpGauge(p.hp, p.maxhp, derived.fullHp)} ${hpDisplay}`);
  } else {
    vitalsParts.push(hpDisplay);
  }

  if (hasFp) {
    const fpDisplay =
      p.maxfp >= 10000 ? `内 ${formatCompactNumber(p.fp)}` : `内 ${p.fp}/${p.maxfp}`;
    vitalsParts.push(fpDisplay);
  }
  if (hasMp) {
    vitalsParts.push(`法 ${formatCompactNumber(p.mp)}`);
  }

  // Keep alert indicator minimal: show at most 1 urgent tag (e.g. 伤 / 饥 / 渴)
  const topAlert = hasInternalInjury
    ? '伤'
    : vm.alerts.find((a) => a !== '内伤') ?? null;

  const isInDialogue = state.activeDialogue !== null;

  if (isInDialogue) {
    return (
      <header className="status-header" data-testid="pure-text-status-header">
        <div className="header-combat-title" data-testid="header-location-line">
          {vm.locationText}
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

  const isCharOpen = activeOverlay === 'character';

  return (
    <header className="status-header" data-testid="pure-text-status-header">
      <button
        type="button"
        className="header-tap-left"
        data-testid="header-location-line"
        onClick={() => onToggleOverlay('character')}
      >
        <span>{vm.locationText}</span>
        {topAlert ? <span className="span-damage dim-sm">· {topAlert}</span> : null}
      </button>

      <button
        type="button"
        className="header-tap-right"
        aria-pressed={isCharOpen}
        data-testid="header-resource-line"
        onClick={() => onToggleOverlay('character')}
      >
        <span>{vitalsParts.join(' · ')}</span>
      </button>
    </header>
  );
}
