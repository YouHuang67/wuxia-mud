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
const STATUS_PRIORITY_TOKENS = ['停手', '定身', ...Object.values(STATUS_META).flatMap(([a, , b]) => (!b ? [a] : a === '加攻' ? [a, b] : [b, a]))];
export const mapStatusKindWord = (st: CombatStatusEntry) => (st.delta >= 0 ? STATUS_META[st.kind][0] : (STATUS_META[st.kind][2] ?? STATUS_META[st.kind][0]));
export const describeCombatStatus = (st: CombatStatusEntry) => {
  const b = STATUS_META[st.kind][1];
  return b.length > 2 ? b : `${b}${st.delta >= 0 ? '提升' : '降低'}`;
};
export function collectCombatStatusItems(
  ac: { playerStunRounds: number; enemyStunRounds: number; activeStatuses?: readonly CombatStatusEntry[] },
  enemyName: string,
  selfStunWord: string,
): Array<readonly [string, string]> {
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
      '停手',
    ).map(([k]) => k);
  const raw: Array<readonly [string, number | null]> = [];
  for (const lb of src) {
    const self = lb.startsWith('自身');
    if (self !== isSelf) continue;
    const m = /^([^\d(（]+)(?:[（(]?(\d+)合[）)]?)?/.exec((self ? lb.slice(2) : lb.startsWith(enemyName) ? lb.slice(enemyName.length) : lb).trim());
    if (!m?.[1]) continue;
    let w = m[1].trim();
    if (isSelf && (w === '僵直' || w === '定身')) w = '停手';
    raw.push([w, m[2] ? +m[2] : null]);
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
    const enemyRealm = enemyNpc ? resolvePerceivedNpcRealm(p, enemyNpc, registry).displayLabel : '';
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
      const c = full > 0 && hp * 10 <= full * 3 ? 'span-damage ds' : hp < full ? 'span-accent ds' : 'ds';
      const txt = (raw ?? getEnemyExternalInjury(hp, full, registry)).split('，')[0]!;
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
      const pv = full > 0 && cur > 0 ? Math.min(100, Math.round((cur * 100) / full) || 1) : 0;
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
        const cc = idx >= 0 && idx < 2;
        return sn(
          cc ? 'hcb' : idx > 1 && idx < 4 ? 'span-damage' : Object.values(STATUS_META).some((m) => m[2] === w) ? 'span-accent' : 'span-heal',
          `${w}${r ? ` ${r}合` : ''}${cc ? (self ? ' · 无法出招' : ' · 暂难反击') : ''}`,
        );
      });
      if (tokens.length > 4) list.push(sn('span-accent', `+${tokens.length - 4}`));
      if (intFull) list.push(sn('span-accent', `内伤(满${intFull})`));
      return list.length ? dvt('vs-sts', tid, ...list) : null;
    };
    const enemyPills = mkPills(false, 0, 'combat-enemy-status-badges');

    return (
      <header className="sth is-combat" data-testid="pure-text-status-header">
        {dv(
          'cb-bar',
          dvt(
            'hc-ttl',
            'combat-header-title',
            `${combatMeta.mode === 'spar' ? '切磋' : '决斗'} · 第 ${isPlayingBeats && pMeta ? pMeta.round : combatMeta.round} 合`,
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
            derived.attackSlot.activeSkill?.name,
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
            bar(tHp, tMaxHp, tFullHp, 'combat-enemy-hp-bar', ' is-d', false, tMaxHp < tFullHp ? sn('span-accent ds', `内伤(满${tFullHp})`) : null),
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
