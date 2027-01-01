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
import { CyclingTextControl, bd, bn, cb, dv, dvt, fr, mkOpts, rb, sn, snt } from './CyclingTextControl.js';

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
const STATUS_PRIORITY_TOKENS = ['定身', ...Object.values(STATUS_META).flatMap(([a, , b]) => (!b ? [a] : a === '加攻' ? [a, b] : [b, a]))];
export const mapStatusKindWord = (st: CombatStatusEntry) => (st.delta >= 0 ? STATUS_META[st.kind][0] : (STATUS_META[st.kind][2] ?? STATUS_META[st.kind][0]));
const fmtStatusDesc = (b: string, pos: boolean) => (b.length > 2 ? b : `${b}${pos ? '提升' : '降低'}`);
export const describeCombatStatus = (st: CombatStatusEntry) => fmtStatusDesc(STATUS_META[st.kind][1], st.delta >= 0);
const splitStatusLabel = (lb: string, enemyName: string, self: boolean) =>
  /^([^\d(（]+)(?:[（(]?(\d+)合[）)]?)?/.exec((self ? lb.slice(2) : lb.startsWith(enemyName) ? lb.slice(enemyName.length) : lb).trim());

export function collectCombatStatusItems(
  ac: { playerStunRounds: number; enemyStunRounds: number; activeStatuses?: readonly CombatStatusEntry[] },
  enemyName: string,
  selfStunWord = '定身',
  labels?: readonly string[] | null,
): Array<readonly [string, string]> {
  if (labels) {
    return labels.map((lb) => {
      const self = lb.startsWith('自身');
      const w = (splitStatusLabel(lb, enemyName, self)?.[1] ?? '').trim();
      let d = w === '定身' || w === '僵直' ? (self ? '无法出招' : '暂难反击') : '';
      if (!d) for (const [p, b, n] of Object.values(STATUS_META)) if (w === p || w === n) d = fmtStatusDesc(b, w === p);
      return [lb, d] as const;
    });
  }
  const out: Array<readonly [string, string]> = [];
  if (ac.playerStunRounds) out.push([`自身${selfStunWord}(${ac.playerStunRounds}合)`, '无法出招']);
  if (ac.enemyStunRounds) out.push([`${enemyName}定身(${ac.enemyStunRounds}合)`, '暂难反击']);
  for (const st of ac.activeStatuses ?? []) if (st.remainingRounds) out.push([`${st.side === 'player' ? '自身' : enemyName}${mapStatusKindWord(st)}(${st.remainingRounds}合)`, describeCombatStatus(st)]);
  return out;
}
function parseStatusTokens(
  labels: readonly string[] | null,
  enemyName: string,
  isSelf: boolean,
  fallbackStatuses?: readonly CombatStatusEntry[],
  fallbackStunRounds = 0,
): Array<readonly [string, number | null]> {
  const src =
    labels ??
    collectCombatStatusItems(
      { playerStunRounds: isSelf ? fallbackStunRounds : 0, enemyStunRounds: isSelf ? 0 : fallbackStunRounds, activeStatuses: fallbackStatuses },
      enemyName,
    ).map(([k]) => k);
  const raw: Array<readonly [string, number | null]> = [];
  for (const lb of src) {
    const self = lb.startsWith('自身');
    if (self !== isSelf) continue;
    const m = splitStatusLabel(lb, enemyName, self);
    if (!m?.[1]) continue;
    const w = m[1].trim();
    raw.push([w === '僵直' ? '定身' : w, m[2] ? +m[2] : null]);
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

  if (combatMeta) {
    const replayRoundCount = (s.batId && s.combatReplays.find((r) => r.battleId === s.batId)?.rounds.length) || 0;
    const enemyNpc = resolveCombatNpc(state, combatMeta.enemyId, registry);
    const enemyName = enemyNpc?.name ?? combatMeta.enemyId;
    const enemyRealm =
      isPlayingBeats && pMeta
        ? pMeta.enemyRealm
        : enemyNpc
          ? resolvePerceivedNpcRealm(p, enemyNpc, registry).displayLabel
          : '';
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
    const isHelpOpen = qk === 'combat_help';
    const isSelfCrit = aFullHp > 0 && aHp * 10 <= aFullHp * 3;
    const selfTone = isSelfCrit ? ' is-d' : aFullHp > 0 && aHp * 10 <= aFullHp * 6 ? ' is-w' : '';
    const injNode = (hp: number, full: number, raw?: string, tid?: string) => {
      const c = hp <= 0 || (full > 0 && hp * 10 <= full * 3) ? 'span-damage ds' : full > 0 && hp * 10 <= full * 6 ? 'span-accent ds' : 'ds';
      const txt = hp <= 0 ? '已落败' : (raw ?? getEnemyExternalInjury(hp, full, registry)).split('，')[0]!;
      return tid ? snt(c, tid, txt) : sn(c, txt);
    };
    const card = (e: boolean, tid: string, nm: string, sub: string | undefined, r: React.ReactNode, ...body: React.ReactNode[]) =>
      dvt(
        e ? 'vs-c is-e' : 'vs-c',
        tid,
        rb(dv('vs-l', sn(e ? 'vs-tag is-e' : 'vs-tag', e ? '敌' : '我'), bd(nm), sub ? sn('ds vs-rl', sub) : null), dv('vs-r', r)),
        ...body,
      );
    const bar = (cur: number, max: number, full: number, tid: string, fCls: string, red?: boolean, ex?: React.ReactNode) => {
      const fp = fCls === ' is-f';
      const pv = cur <= 0 ? 0 : full <= 0 ? 100 : cur >= full ? 100 : Math.min(99, Math.round((cur * 100) / full) || 1);
      return dv(
        fp ? 'is-f' : '',
        rb(
          dv('vs-l', sn('ds', fp ? '内力 ' : '气血 '), sn(red ? 'vs-hp span-damage' : 'vs-hp', formatVitalPair(cur, max))),
          dv('vs-r', ex, sn(fp ? '' : fCls === ' is-d' ? 'span-damage' : fCls ? 'span-accent' : 'span-heal', `${pv}%`)),
        ),
        dv('vs-bar', <div className={`vs-fill${fCls}`} style={{ width: `${pv}%` }} data-testid={tid} />),
      );
    };
    const mkPills = (self: boolean, intFull: number, tid: string) => {
      const tokens = parseStatusTokens(pf ? pf.activeStatusLabels : null, enemyName, self, ac?.activeStatuses, self ? ac?.playerStunRounds : ac?.enemyStunRounds);
      const list = tokens.slice(0, 4).map(([w, r]) => {
        const idx = STATUS_PRIORITY_TOKENS.indexOf(w);
        const cc = idx === 0;
        return sn(
          cc ? 'hcb' : idx > 0 && idx < 3 ? 'span-damage' : Object.values(STATUS_META).some((m) => m[2] === w) ? 'span-accent' : 'span-heal',
          `${w}${r ? ` ${r}合` : ''}${cc ? (self ? ' · 无法出招' : ' · 暂难反击') : ''}`,
        );
      });
      if (tokens.length > 4) list.push(sn('span-accent', `+${tokens.length - 4}`));
      if (intFull) list.push(sn('span-accent', `内伤(满${formatCompactNumber(intFull)})`));
      return list.length ? dvt('vs-sts', tid, ...list) : null;
    };
    const enemyPills = mkPills(false, 0, 'combat-enemy-status-badges');
    const round = isPlayingBeats && pMeta ? pMeta.round : combatMeta.round;

    return (
      <header className="sth is-combat" data-testid="pure-text-status-header">
        {dv(
          'cb-bar',
          dvt(
            'hc-ttl',
            'combat-header-title',
            s.sparRun
              ? `连磋${s.sparRun.current}/${s.sparRun.target}·第${round}合`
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
            isSelfCrit ? snt('hcb', 'combat-self-crit-badge', '气血危急') : injNode(aHp, aFullHp),
            bar(aHp, aMaxHp, aFullHp, 'combat-self-hp-bar', selfTone, isSelfCrit),
            aMaxFp || aFp || collectPlayerCombatActives(state, registry).length
              ? bar(aFp, aMaxFp, aMaxFp, 'combat-self-fp-bar', ' is-f')
              : null,
            mkPills(true, aMaxHp < aFullHp ? aFullHp : 0, 'combat-self-status-badges'),
          ),
          card(
            true,
            'combat-enemy-line',
            enemyName,
            enemyRealm,
            injNode(tHp, tFullHp, pf?.targetInjuryText, enemyPills ? undefined : 'combat-enemy-status-badges'),
            bar(tHp, tMaxHp, tFullHp, 'combat-enemy-hp-bar', ' is-d', false, tMaxHp < tFullHp ? sn('span-accent ds', `内伤(满${formatCompactNumber(tFullHp)})`) : null),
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

  const hasInternalInjury = p.maxhp < derived.fullHp;
  const fcn = formatCompactNumber;
  const live = buildLiveResources(p, idle);
  const hpText = `血 ${formatVitalPair(p.hp, p.maxhp)}`;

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
            derived.fullHp > 0 && p.hp / derived.fullHp < 0.4
              ? snt('hcb', 'explore-hp-crit-badge', `${hpText}·危`)
              : sn(`hp-num${p.hp < p.maxhp || hasInternalInjury ? ' span-damage' : ''}`, hpText),
            hasInternalInjury ? snt('span-damage', 'explore-internal-injury-tag', '[内伤]') : null,
            p.maxfp || p.fp ? sn('ms', `· 内 ${formatVitalPair(p.fp, p.maxfp)}`) : null,
          ),
          () => openDrawer('cultivate'),
          'header-resource-line',
          { p: qk === 'cultivate' },
        ),
      )}
      {bn(
        'ht-s',
        `实战经验 ${fcn(live.exp)} · 潜能 ${fcn(live.pot)} · 银两 ${fcn(live.gold)}两`,
        () => toggleOverlay('character'),
        'header-live-resources',
        { a: ov === 'character', p: ov === 'character' },
      )}
    </header>
  );
}
