import {
  COMBAT_STATUS_META,
  buildEnergyPlusCycle,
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
import {
  buildLiveResources,
  getExternalInjuryShort,
  getInjuryScaleIndex,
  getInnerQiLabel,
  getInnerQiTierIndex,
  getInternalInjuryBand,
  getInternalInjuryLabel,
  type GameStoreState,
  type OverlayTab,
} from '../store/gameStore.js';
import { CyclingTextControl, bd, bn, cb, dv, dvt, fr, jn, mkOpts, rb, sn, snt } from './CyclingTextControl.js';

export const COMBAT_SPEED_OPTIONS = mkOpts<CombatPlaybackSpeed>([['慢', 'beat'], ['快', 'fast'], ['极速', 'instant']]);
const fcn = formatCompactNumber;
const HP_CLS = ['span-heal', 'span-parry', 'vs-n', 'span-accent', 'span-damage', 'hcb', 'hcb', 'ds'] as const;
const FP_CLS = ['span-damage', 'span-damage', 'span-accent', 'vs-n', 'realm-tier-4', 'realm-tier-4'] as const;

export function getFpPlusCycle(p: GameState['player'], derived: ReturnType<typeof derivePlayerStats>) {
  return buildEnergyPlusCycle(p.fpPlus, Math.min(p.maxfp, Math.floor(derived.slots.force.effectiveLevel / 2)), 'SET_FP_PLUS', '');
}

export function formatActiveMoveMeta(
  fpCost: number | undefined,
  cd: number,
  freeTurn: boolean,
  selfStun?: number,
  unlockReq?: number,
  tail?: string,
): string {
  return jn([
    unlockReq ? `${unlockReq}级领悟` : '',
    fpCost ? `耗内${fpCost}` : '不耗内',
    cd > 0 && `调息${cd}合`,
    freeTurn && '不占回合',
    selfStun ? '收招微滞' : '',
    tail,
  ]);
}

const META_VALS = Object.values(COMBAT_STATUS_META);
const STATUS_PRIORITY_TOKENS = ['定身', ...META_VALS.flatMap(([a, , b]) => (!b ? [a] : a === '加攻' ? [a, b] : [b, a]))];
const fmtStatusDesc = (b: string, pos: boolean) => (b.length > 2 ? b : `${b}${pos ? '提升' : '降低'}`);
const splitStatusLabel = (lb: string, enemyName: string, self: boolean) =>
  /^([^\d(（]+)(?:[（(]?(\d+)合[）)]?)?/.exec((self ? lb.slice(2) : lb.startsWith(enemyName) ? lb.slice(enemyName.length) : lb).trim());

export function collectCombatStatusItems(
  ac: {
    playerStunRounds: number;
    enemyStunRounds: number;
    playerStunImmunityRounds?: number;
    enemyStunImmunityRounds?: number;
    activeStatuses?: readonly CombatStatusEntry[];
  },
  enemyName: string,
  selfStunWord = '定身',
  labels?: readonly string[] | null,
): Array<readonly [string, string]> {
  if (labels) {
    return labels.map((lb) => {
      const self = lb.startsWith('自身');
      const w = (splitStatusLabel(lb, enemyName, self)?.[1] ?? '').trim();
      let d = w === '定身' || w === '僵直' ? (self ? '无法出招' : '暂难反击') : w === '回稳' ? '暂免定身' : '';
      if (!d) for (const [p, b, n] of META_VALS) if (w === p || w === n) d = fmtStatusDesc(b, w === p);
      return [lb, d] as const;
    });
  }
  const out: Array<readonly [string, string]> = [];
  const pushSide = (pfx: string, stun: number, imm: number | undefined, sw: string, sd: string) => {
    if (stun) out.push([`${pfx}${sw}(${stun}合)`, sd]);
    else if (imm) out.push([`${pfx}回稳(${imm}合)`, '暂免定身']);
  };
  pushSide('自身', ac.playerStunRounds, ac.playerStunImmunityRounds, selfStunWord, '无法出招');
  pushSide(enemyName, ac.enemyStunRounds, ac.enemyStunImmunityRounds, '定身', '暂难反击');
  for (const st of ac.activeStatuses ?? []) {
    if (st.remainingRounds) {
      const m = COMBAT_STATUS_META[st.kind];
      out.push([`${st.side === 'player' ? '自身' : enemyName}${(st.delta < 0 && m[2]) || m[0]}(${st.remainingRounds}合)`, fmtStatusDesc(m[1], st.delta >= 0)]);
    }
  }
  return out;
}
function parseStatusTokens(
  labels: readonly string[] | null,
  enemyName: string,
  isSelf: boolean,
  fallbackStatuses?: readonly CombatStatusEntry[],
  fallbackStunRounds = 0,
): Array<readonly [string, number | null]> {
  const raw: Array<readonly [string, number | null]> = [];
  for (const lb of labels ??
    collectCombatStatusItems(
      { playerStunRounds: isSelf ? fallbackStunRounds : 0, enemyStunRounds: isSelf ? 0 : fallbackStunRounds, activeStatuses: fallbackStatuses },
      enemyName,
    ).map(([k]) => k)) {
    const self = lb.startsWith('自身');
    if (self !== isSelf) continue;
    const m = splitStatusLabel(lb, enemyName, self);
    const w = m?.[1]?.trim();
    if (!w || w === '回稳') continue;
    raw.push([w === '僵直' ? '定身' : w, m![2] ? +m![2] : null]);
  }
  return raw.sort((a, b) => (STATUS_PRIORITY_TOKENS.indexOf(a[0]) + 1 || 99) - (STATUS_PRIORITY_TOKENS.indexOf(b[0]) + 1 || 99));
}
export function formatCompactStatusBadges(
  labels: readonly string[] | null,
  enemyName: string,
  isSelf: boolean,
  fallbackStatuses?: readonly CombatStatusEntry[],
  fallbackStunRounds = 0,
  maxBadges = 2,
): string[] {
  const badges = parseStatusTokens(labels, enemyName, isSelf, fallbackStatuses, fallbackStunRounds).map(([w, r]) => (r ? `[${w}${r}合]` : `[${w}]`));
  const cap = Math.max(1, maxBadges);
  return badges.length <= cap ? badges : [...badges.slice(0, cap), `+${badges.length - cap}`];
}

export interface PureTextStatusHeaderProps {
  s: GameStoreState;
  state: GameState;
  ov: OverlayTab | null;
  idle?: PendingIdlePreview | null;
}

export function PureTextStatusHeader({
  s,
  state,
  ov,
  idle,
}: PureTextStatusHeaderProps): React.JSX.Element {
  const { registry, pFrame: pf, pMeta, isPlayingBeats, prefs } = s;
  const toggleOverlay = (tab: OverlayTab) => s.setActiveOverlay(s.activeOverlay === tab ? null : tab);
  const openDrawer = (kind: 'cultivate' | 'combat_help') => {
    if (kind === 'combat_help' && s.autoCombatActive) s.stopAutoCombat();
    if (s.activeOverlay) s.setActiveOverlay(null);
    s.toggleQuickDrawer({ kind });
  };
  const qk = ov ? null : s.quickDrawer?.kind;
  const p = state.player;
  const derived = derivePlayerStats(p, registry);
  const locationText = registry.getNode(state.currentNodeId)?.name ?? state.currentNodeId;
  const ac = state.activeCombat;
  const combatMeta = ac ?? (isPlayingBeats && pMeta ? pMeta : null);
  const inNode = (maxHp: number, fullHp: number, capped: boolean, tid: string) => {
    const b = getInternalInjuryBand(maxHp, fullHp);
    return b ? snt(b === 3 ? 'span-damage' : 'span-accent', tid, getInternalInjuryLabel(maxHp, fullHp, registry, capped)) : null;
  };

  if (combatMeta) {
    const replayRoundCount = (s.batId && s.combatReplays.find((r) => r.battleId === s.batId)?.rounds.length) || 0;
    const enemyId = combatMeta.enemyId;
    const enemyNpc = resolveCombatNpc(state, enemyId, registry);
    const enemyName = enemyNpc?.name ?? enemyId;
    const enemyRealm =
      isPlayingBeats && pMeta
        ? pMeta.enemyRealm
        : enemyNpc
          ? resolvePerceivedNpcRealm(p, enemyNpc, registry).displayLabel
          : '';
    const [aHp, aMaxHp, aFullHp, aFp, aMaxFp, tHp, tMaxHp, tFullHp] = pf
      ? [pf.actorHp, pf.actorMaxHp, pf.actorFullHp, pf.actorFp, pf.actorMaxFp, pf.targetHp, pf.targetMaxHp, pf.targetFullHp]
      : [p.hp, p.maxhp, derived.fullHp, p.fp, p.maxfp, ac?.enemyHp ?? 0, ac?.enemyMaxHp ?? 1, ac?.enemyFullHp ?? 1];
    const isHelpOpen = qk === 'combat_help';
    const injNode = (hp: number, full: number, isSelf: boolean, raw?: string, tid?: string) => {
      const idx = getInjuryScaleIndex(hp, full);
      return (
        <span
          key={hp}
          className={HP_CLS[idx]}
          data-testid={isSelf && (idx === 5 || idx === 6) ? 'combat-self-crit-badge' : tid}
          data-fade={prefs.textFade ? 'true' : undefined}
        >
          {getExternalInjuryShort(hp, full, registry, raw)}
        </span>
      );
    };
    const card = (e: boolean, tid: string, nm: string, sub: string | undefined, r: React.ReactNode, ...body: React.ReactNode[]) =>
      dvt(
        e ? 'vs-c is-e' : 'vs-c',
        tid,
        rb(dv('vs-l', sn(e ? 'vs-tag is-e' : 'vs-tag', e ? '敌' : '我'), bd(nm), sub ? sn('ds vs-rl', sub) : null), dv('vs-r', r)),
        ...body,
      );
    const mkPills = (self: boolean, tid: string) => {
      const tokens = parseStatusTokens(pf ? pf.activeStatusLabels : null, enemyName, self, ac?.activeStatuses, self ? ac?.playerStunRounds : ac?.enemyStunRounds);
      const list = tokens.slice(0, 4).map(([w, r]) => {
        const idx = STATUS_PRIORITY_TOKENS.indexOf(w);
        const cc = idx === 0;
        return sn(
          cc ? 'hcb' : idx > 0 && idx < 3 ? 'span-damage' : META_VALS.some((m) => m[2] === w) ? 'span-accent' : 'span-heal',
          `${w}${r ? ` ${r}合` : ''}${cc ? (self ? ' · 无法出招' : ' · 暂难反击') : ''}`,
        );
      });
      if (tokens.length > 4) list.push(sn('span-accent', `+${tokens.length - 4}`));
      return list.length ? dvt('vs-sts', tid, ...list) : null;
    };
    const showFp = Boolean(aMaxFp || aFp || collectPlayerCombatActives(state, registry).length);
    const fpIdx = getInnerQiTierIndex(aFp, aMaxFp);
    const selfIn = inNode(aMaxHp, aFullHp, aHp >= aMaxHp, 'combat-self-internal-injury');
    const selfMeta =
      showFp || selfIn
        ? dv(
            'rb vs-m',
            showFp ? snt('vs-fp', 'combat-self-fp-text', '内力 ', sn(fpIdx < 0 ? 'ds' : FP_CLS[fpIdx]!, getInnerQiLabel(aFp, aMaxFp, registry))) : null,
            selfIn,
          )
        : null;
    const enemyIn = inNode(tMaxHp, tFullHp, false, 'combat-enemy-internal-injury');
    const enemyPills = mkPills(false, 'combat-enemy-status-badges');
    const round = isPlayingBeats && pMeta ? pMeta.round : combatMeta.round;
    const sr = s.sparRun;

    return (
      <header className="sth is-combat" data-testid="pure-text-status-header">
        {dv(
          'cb-bar',
          dvt(
            'hc-ttl',
            'combat-header-title',
            sr
              ? `连磋${sr.current}/${sr.target}·第${round}合`
              : `${combatMeta.mode === 'spar' ? '切磋' : '决斗'} · 第 ${round} 合`,
          ),
          dv(
            'hc-ctl',
            isPlayingBeats ? cb('快进', s.fastForwardBeats, 'combat-fast-forward-btn') : null,
            cb(`回放${replayRoundCount ? `(${replayRoundCount})` : ''}`, () => (s.activeOverlay === 'replay' ? s.setActiveOverlay(null) : s.openReplay()), 'combat-replay-btn', { a: ov === 'replay' }),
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
          card(
            false,
            'combat-self-line',
            '你',
            derived.realmTitle,
            injNode(aHp, aFullHp, true),
            selfMeta,
            mkPills(true, 'combat-self-status-badges'),
          ),
          card(
            true,
            'combat-enemy-line',
            enemyName,
            enemyRealm,
            injNode(tHp, tFullHp, false, pf?.targetInjuryText, enemyPills ? undefined : 'combat-enemy-status-badges'),
            enemyIn ? dv('rb vs-m', enemyIn) : null,
            enemyPills,
          ),
        )}
      </header>
    );
  }

  if (state.activeDialogue) {
    return (
      <header className="sth" data-testid="pure-text-status-header">
        {dvt('hc-ttl', 'header-location-line', locationText)}
        {ov !== 'ending' ? cb('暂离', () => s.dispatchCommand({ type: 'END_DIALOGUE' }), 'header-leave-dialogue-btn') : null}
      </header>
    );
  }

  const expIn = inNode(p.maxhp, derived.fullHp, false, 'explore-internal-injury-tag');
  const [exp, pot, gold] = buildLiveResources(p, idle);
  const selfScale = getInjuryScaleIndex(p.hp, derived.fullHp);
  const injShort = getExternalInjuryShort(p.hp, derived.fullHp, registry);

  return (
    <header className="sth is-explore" data-testid="pure-text-status-header">
      {dv(
        'ht-r',
        bn(
          'ht-l',
          fr(sn('', locationText), <span className="hcr" aria-hidden="true">▾</span>, state.overflowStash.length ? sn('span-damage ds', '· 临时存放') : null),
          () => toggleOverlay('map'),
          'header-location-line',
          { p: ov === 'map' },
        ),
        bn(
          'ht-t',
          sn(
            'hpc',
            p.hp >= p.maxhp && !expIn
              ? fr(
                  sn('hp-num span-heal', '气血充盈'),
                  p.maxfp > 0 && p.fp * 5 < p.maxfp * 4 ? sn('ms', `· ${getInnerQiLabel(p.fp, p.maxfp, registry)}`) : null,
                )
              : selfScale === 5 || selfScale === 6
                ? snt('hcb', 'explore-hp-crit-badge', injShort)
                : sn(selfScale === 2 ? 'hp-num' : `hp-num ${HP_CLS[selfScale]!}`, injShort),
            expIn,
          ),
          () => openDrawer('cultivate'),
          'header-resource-line',
          { p: qk === 'cultivate' },
        ),
      )}
      {bn(
        'ht-s',
        `实战经验 ${fcn(exp)} · 潜能 ${fcn(pot)} · 银两 ${fcn(gold)}两`,
        () => toggleOverlay('character'),
        'header-live-resources',
        { a: ov === 'character', p: ov === 'character' },
      )}
    </header>
  );
}
