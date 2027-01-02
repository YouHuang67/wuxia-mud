import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import {
  cloneState,
  derivePlayerStats,
  syncPlayerDerivedCaps,
  type GameState,
} from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import {
  createGameStore,
  getExternalInjuryShort,
  getInjuryScaleIndex,
  getInnerQiLabel,
  getInnerQiTierIndex,
  getInternalInjuryBand,
  getInternalInjuryLabel,
} from '../src/store/gameStore.js';

const WUXIA_WORLD_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/wuxia-world.bundle.json',
);
const TOKENS_CSS_PATH = path.resolve(process.cwd(), 'src/styles/tokens.css');
const PSEUDO_BAR_RE = /[█▓▒░■□▬▪▮▯]/;

function loadWorldRegistry(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(WUXIA_WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(raw);
}

async function importSynced(
  store: ReturnType<typeof createGameStore>,
  adapter: WebPlatformAdapter,
  reg: ContentRegistry,
  st: GameState,
): Promise<GameState> {
  syncPlayerDerivedCaps(st, reg);
  st.player.maxhp = st.player.fullHp;
  st.player.hp = st.player.fullHp;
  await act(async () => {
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
  });
  return cloneState(store.getState().committedState!);
}

afterEach(() => {
  vi.useRealTimers();
});

describe('v1.1.5 Wave 2: bar-free Scheme A pure-text status UI & cross-surface harmony', () => {
  it('enforces zero progress-bar CSS rules, safe .vs-m alignment, .vs-n naming, and terminal selector isolation', () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, 'utf8');

    // Zero bar rules and zero .vs-hp regression
    expect(css).not.toMatch(/\.vs-bar\b|\.vs-fill\b|\.vs-cap\b|\.vs-hp\b/);
    expect(css).not.toContain(':last-child:first-child');

    // Exact Scheme A rules
    expect(css).toContain('.vs-r { flex: 0 0 auto; white-space: nowrap; font-size: 13.5px; }');
    expect(css).toContain('.vs-n { color: var(--ink); font-weight: 600; }');
    expect(css).toContain('.vs-m > :not(.vs-fp) { margin-left: auto; }');
    expect(css).toContain(':is(.tbk, .vs-r > span)[data-fade="true"] { animation: fi 150ms ease-out; }');
    expect(css).toContain('@media (prefers-reduced-motion: reduce) { :is(.tbk, .vs-r > span)[data-fade="true"] { animation: none; } }');

    // Terminal accent dotted underline covers .i-ct, .vs-r, .vs-m, .hpc and NEVER targets .vs-sts pills
    const termMatch = /\[data-theme="terminal"\]\s+:is\(([^)]+)\)\s+\.span-accent\s*\{\s*border-bottom:\s*1px dotted var\(--acc\);\s*\}/.exec(css);
    expect(termMatch).not.toBeNull();
    expect(termMatch![1]).toContain('.i-ct');
    expect(termMatch![1]).toContain('.vs-r');
    expect(termMatch![1]).toContain('.vs-m');
    expect(termMatch![1]).toContain('.hpc');
    expect(termMatch![1]).not.toContain('.vs-sts');
  });

  it('verifies all 7 realistic HP tiers (+ KO short-circuit), 3 internal-injury tiers, 6 inner-qi tiers, and anping-demo fallback', () => {
    const reg = loadWorldRegistry();
    const demoReg = loadAnpingDemoRegistry();

    const hpCases: ReadonlyArray<readonly [number, number, number, string]> = [
      [1000, 1000, 0, '毫发无伤'],
      [990, 1000, 1, '略受微伤'],
      [800, 1000, 1, '略受微伤'],
      [799, 1000, 2, '轻伤在身'],
      [600, 1000, 2, '轻伤在身'],
      [599, 1000, 3, '伤势不轻'],
      [400, 1000, 3, '伤势不轻'],
      [399, 1000, 4, '身负重伤'],
      [200, 1000, 4, '身负重伤'],
      [199, 1000, 5, '伤重垂危'],
      [100, 1000, 5, '伤重垂危'],
      [99, 1000, 6, '命悬一线'],
      [1, 1000, 6, '命悬一线'],
      [0, 1000, 7, '已落败'],
      [-5, 1000, 7, '已落败'],
    ];
    for (const [hp, full, expectedIdx, expectedWord] of hpCases) {
      expect(getInjuryScaleIndex(hp, full)).toBe(expectedIdx);
      expect(getExternalInjuryShort(hp, full, reg)).toBe(expectedWord);
      expect(getExternalInjuryShort(hp, full, reg, '衣衫染血，气息已乱')).toBe(expectedWord);
    }

    // Internal injury 3 tiers + capped suffix
    expect(getInternalInjuryBand(1000, 1000)).toBe(0);
    expect(getInternalInjuryLabel(1000, 1000, reg, true)).toBe('');
    expect(getInternalInjuryBand(800, 1000)).toBe(1);
    expect(getInternalInjuryLabel(800, 1000, reg, false)).toBe('轻内伤');
    expect(getInternalInjuryLabel(800, 1000, reg, true)).toBe('轻内伤·吸气已满');
    expect(getInternalInjuryBand(799, 1000)).toBe(2);
    expect(getInternalInjuryBand(550, 1000)).toBe(2);
    expect(getInternalInjuryLabel(550, 1000, reg, false)).toBe('内伤颇重');
    expect(getInternalInjuryLabel(550, 1000, reg, true)).toBe('内伤颇重·吸气已满');
    expect(getInternalInjuryBand(549, 1000)).toBe(3);
    expect(getInternalInjuryLabel(549, 1000, reg, false)).toBe('内伤沉重');
    expect(getInternalInjuryLabel(549, 1000, reg, true)).toBe('内伤沉重·吸气已满');

    // Inner qi 6 tiers + maxfp <= 0 guard (including 5/0 anomaly)
    const fpCases: ReadonlyArray<readonly [number, number, number, string, string]> = [
      [0, 0, -1, '尚未修内', '尚未修内'],
      [5, 0, -1, '尚未修内', '尚未修内'],
      [0, 1000, 0, '气海枯竭', '气海枯竭'],
      [149, 1000, 1, '丹田将空', '真气微弱'],
      [150, 1000, 2, '真气不济', '真气微弱'],
      [349, 1000, 2, '真气不济', '真气微弱'],
      [350, 1000, 3, '真气半耗', '内息半耗'],
      [549, 1000, 3, '真气半耗', '内息半耗'],
      [550, 1000, 4, '真气尚足', '真气犹丰'],
      [799, 1000, 4, '真气尚足', '真气犹丰'],
      [800, 1000, 5, '真气充盈', '内息充盈'],
    ];
    for (const [fp, maxfp, expectedIdx, worldLabel, demoLabel] of fpCases) {
      expect(getInnerQiTierIndex(fp, maxfp)).toBe(expectedIdx);
      expect(getInnerQiLabel(fp, maxfp, reg)).toBe(worldLabel);
      expect(getInnerQiLabel(fp, maxfp, demoReg)).toBe(demoLabel);
    }

    // anping-demo fallback safety (no combat_prose -> reuses realms & legacy strings, never ·吸气已满)
    expect(demoReg.bundle.combat_prose).toBeUndefined();
    expect(getExternalInjuryShort(85, 85, demoReg)).toBe('气息匀长');
    expect(getExternalInjuryShort(0, 85, demoReg)).toBe('已落败');
    expect(getInternalInjuryLabel(80, 100, demoReg, true)).toBe('内伤');
    expect(getInternalInjuryLabel(50, 100, demoReg, true)).toBe('重内伤');
  });

  it('renders bar-free combat cards with exact color classes, self-only ·吸气已满, .vs-m alignment, key={hp} pulse, and playback anti-flash', async () => {
    const reg = loadWorldRegistry();
    const adapter = new WebPlatformAdapter(`test_v115_combat_ui_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '林栖',
      gender: 0,
      innate: { str: 20, agi: 22, int: 20, bon: 18 },
      seed: 11501,
    });
    store.getState().updatePreferences({ combatSpeed: 'instant', textFade: true });

    const base = cloneState(store.getState().committedState!);
    base.currentNodeId = 'anping_wuguan';
    base.player.exp = 180_000;
    base.player.skills = {
      basic_sword: { level: 90, progress: 0 },
      basic_force: { level: 90, progress: 0 },
      basic_dodge: { level: 90, progress: 0 },
      skill_lingxue_hanmei_sword: { level: 85, progress: 0 },
      skill_lingxue_hanyu_force: { level: 85, progress: 0 },
      skill_lingxue_jinghong_step: { level: 85, progress: 0 },
    };
    base.player.equippedSkills = {
      weapon: 'skill_lingxue_hanmei_sword',
      unarmed: null,
      dodge: 'skill_lingxue_jinghong_step',
      force: 'skill_lingxue_hanyu_force',
      parry: 'skill_lingxue_hanmei_sword',
      magic: null,
    };
    base.inventory = [{ itemId: 'item_long_sword', quantity: 1 }];
    base.player.equippedGear.weapon = 'item_long_sword';
    base.player.maxfp = 1000;
    base.player.fp = 450;
    await importSynced(store, adapter, reg, base);

    const { container } = render(<App store={store} />);
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });

    const header = () => screen.getByTestId('pure-text-status-header');
    const selfCard = () => screen.getByTestId('combat-self-line');
    const enemyCard = () => screen.getByTestId('combat-enemy-line');

    // Zero bars & zero ASCII pseudo-bars
    expect(container.querySelectorAll('.vs-bar, .vs-fill, .vs-cap, progress, meter')).toHaveLength(0);
    expect(header().textContent ?? '').not.toMatch(PSEUDO_BAR_RE);

    // Normal round: self has ONLY .vs-fp inside .vs-m (stays left-anchored, NOT matched by :not(.vs-fp))
    const selfMetaChildren = selfCard().querySelectorAll('.vs-m > *');
    expect(selfMetaChildren).toHaveLength(1);
    expect(selfMetaChildren[0]!.className).toContain('vs-fp');
    expect(screen.getByTestId('combat-self-fp-text')).toHaveTextContent('内力 真气半耗');
    expect(screen.getByTestId('combat-self-fp-text').querySelector('.vs-n')).toHaveTextContent('真气半耗');
    // Enemy with no internal injury omits .vs-m row completely
    expect(enemyCard().querySelector('.vs-m')).toBeNull();

    // Sweep all 8 self HP tiers & verify color class + KO short-circuit (0% -> .ds, NEVER .hcb)
    const full = derivePlayerStats(store.getState().committedState!.player, reg).fullHp;
    const combatTierChecks: ReadonlyArray<readonly [number, string, string, boolean]> = [
      [full, '毫发无伤', 'span-heal', false],
      [Math.floor(full * 0.85), '略受微伤', 'span-parry', false],
      [Math.floor(full * 0.72), '轻伤在身', 'vs-n', false],
      [Math.floor(full * 0.5), '伤势不轻', 'span-accent', false],
      [Math.floor(full * 0.3), '身负重伤', 'span-damage', false],
      [Math.floor(full * 0.15), '伤重垂危', 'hcb', true],
      [Math.max(1, Math.floor(full * 0.05)), '命悬一线', 'hcb', true],
      [0, '已落败', 'ds', false],
    ];
    for (const [hpVal, word, cls, expectCritId] of combatTierChecks) {
      const next = cloneState(store.getState().committedState!);
      next.player.maxhp = full;
      next.player.hp = hpVal;
      await act(async () => {
        store.setState({ committedState: next });
      });
      const hpSpan = selfCard().querySelector('.vs-r > span');
      expect(hpSpan).toHaveTextContent(word);
      expect(hpSpan?.className).toBe(cls);
      if (expectCritId) {
        expect(screen.getByTestId('combat-self-crit-badge')).toHaveTextContent(word);
      } else {
        expect(screen.queryByTestId('combat-self-crit-badge')).toBeNull();
      }
    }

    // Same-tier damage key={hp} pulse: 75% -> 65% (both 轻伤在身) remounts span with data-fade="true"; unchanged HP preserves node
    const s75 = cloneState(store.getState().committedState!);
    s75.player.hp = Math.floor(full * 0.75);
    await act(async () => {
      store.setState({ committedState: s75 });
    });
    const nodeBefore = selfCard().querySelector('.vs-r > span');
    expect(nodeBefore).toHaveTextContent('轻伤在身');
    expect(nodeBefore?.getAttribute('data-fade')).toBe('true');

    const s75SameHp = cloneState(s75);
    s75SameHp.player.fp = 100; // FP changes to 丹田将空, HP unchanged
    await act(async () => {
      store.setState({ committedState: s75SameHp });
    });
    expect(selfCard().querySelector('.vs-r > span')).toBe(nodeBefore);
    expect(screen.getByTestId('combat-self-fp-text').querySelector('.span-damage')).toHaveTextContent('丹田将空');

    const s65 = cloneState(s75SameHp);
    s65.player.hp = Math.floor(full * 0.65); // same tier 轻伤在身, different hp -> remounts for 150ms pulse!
    await act(async () => {
      store.setState({ committedState: s65 });
    });
    const nodeAfter = selfCard().querySelector('.vs-r > span');
    expect(nodeAfter).toHaveTextContent('轻伤在身');
    expect(nodeAfter).not.toBe(nodeBefore);
    expect(nodeAfter?.getAttribute('data-fade')).toBe('true');

    // Disabling textFade removes data-fade attribute
    act(() => {
      store.getState().updatePreferences({ textFade: false });
    });
    expect(selfCard().querySelector('.vs-r > span')?.getAttribute('data-fade')).toBeNull();
    act(() => {
      store.getState().updatePreferences({ textFade: true });
    });

    // Enemy internal injury & capped HP: right-aligned inside .vs-m (only child, not .vs-fp), NEVER appends ·吸气已满!
    const bothIn = cloneState(s65);
    bothIn.player.maxhp = Math.floor(full * 0.5);
    bothIn.player.hp = bothIn.player.maxhp;
    const eFull = bothIn.activeCombat!.enemyFullHp;
    bothIn.activeCombat!.enemyMaxHp = Math.floor(eFull * 0.82);
    bothIn.activeCombat!.enemyHp = bothIn.activeCombat!.enemyMaxHp;
    await act(async () => {
      store.setState({ committedState: bothIn });
    });
    expect(screen.getByTestId('combat-self-internal-injury')).toHaveTextContent('内伤沉重·吸气已满');
    expect(screen.getByTestId('combat-self-internal-injury').className).toBe('span-damage');
    const enemyInEl = screen.getByTestId('combat-enemy-internal-injury');
    expect(enemyInEl).toHaveTextContent('轻内伤');
    expect(enemyInEl.textContent).not.toContain('吸气已满');
    expect(enemyInEl.className).toBe('span-accent');
    expect(enemyInEl.parentElement?.className).toContain('vs-m');

    // Playback anti-flash: stale legacy pFrame.targetInjuryText ("衣衫染血，气息已乱") must NEVER override combat_prose.hp
    await act(async () => {
      store.setState({
        isPlayingBeats: true,
        pMeta: { enemyId: bothIn.activeCombat!.enemyId, enemyRealm: '略有小成', mode: 'spar', round: 5 },
        pFrame: {
          actorHp: Math.floor(full * 0.7),
          actorMaxHp: full,
          actorFullHp: full,
          actorFp: 450,
          actorMaxFp: 1000,
          actorMp: 0,
          actorMaxMp: 0,
          targetHp: Math.floor(eFull * 0.5),
          targetMaxHp: eFull,
          targetFullHp: eFull,
          targetInjuryText: '衣衫染血，气息已乱',
          activeStatusLabels: [],
        },
      });
    });
    expect(enemyCard().querySelector('.vs-r > span')).toHaveTextContent('伤势不轻');
    expect(enemyCard().textContent).not.toContain('衣衫染血');

    // Clear mock playback & verify pure self-buff 0-hit posture move (掠雪惊鸿) runs in 2 beats and updates capsules on Beat 2
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const buffReady = cloneState(bothIn);
    buffReady.player.hp = full;
    buffReady.player.maxhp = full;
    buffReady.player.fp = 800;
    buffReady.activeCombat!.playerCooldowns = {};
    await act(async () => {
      store.setState({ committedState: buffReady, isPlayingBeats: false, pFrame: null, pMeta: null });
      store.getState().updatePreferences({ combatSpeed: 'beat' });
    });
    act(() => {
      store.getState().dispatchCommand({ type: 'COMBAT_SPECIAL', activeId: 'act_jinghong_luexue' });
    });
    const castBlock = store.getState().blocks.find((b) => b.kind === 'combat_turn' && b.beats?.length === 2);
    expect(castBlock).toBeDefined();
    expect(castBlock!.beats!.map((bt) => bt.beatKind)).toEqual(['opening', 'posture']);
    // Advance 360ms to Beat 2 -> posture beat applies snapshot & shows status pills
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(screen.getByTestId('combat-self-status-badges').textContent).toContain('疾行');

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });

  it('unifies explore topbar and character sheet 3-tier internal injury & 7-tier external injury without ·吸气已满', async () => {
    const reg = loadWorldRegistry();
    const adapter = new WebPlatformAdapter(`test_v115_explore_char_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '苏砚',
      gender: 1,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11502,
    });

    const st = cloneState(store.getState().committedState!);
    st.player.maxfp = 1000;
    st.player.fp = 250; // 真气不济
    const synced = await importSynced(store, adapter, reg, st);
    const full = derivePlayerStats(synced.player, reg).fullHp;

    render(<App store={store} />);

    // Check 3 internal injury bands on BOTH explore topbar and character sheet (capped hp===maxhp must NEVER show ·吸气已满)
    const inChecks: ReadonlyArray<readonly [number, string, string]> = [
      [Math.floor(full * 0.85), '轻内伤', 'span-accent'],
      [Math.floor(full * 0.65), '内伤颇重', 'span-accent'],
      [Math.floor(full * 0.45), '内伤沉重', 'span-damage'],
    ];
    for (const [maxhpVal, expectedInWord, expectedInCls] of inChecks) {
      const next = cloneState(store.getState().committedState!);
      next.player.maxhp = maxhpVal;
      next.player.hp = maxhpVal;
      await act(async () => {
        store.setState({ committedState: next });
      });

      const expInTag = screen.getByTestId('explore-internal-injury-tag');
      expect(expInTag).toHaveTextContent(expectedInWord);
      expect(expInTag.className).toBe(expectedInCls);
      expect(expInTag.textContent).not.toContain('吸气已满');

      fireEvent.click(screen.getByTestId('tab-character'));
      const charSheet = screen.getByTestId('overlay-sheet-character');
      expect(charSheet.textContent).toContain(`${expectedInWord}（满血上限 ${full}）`);
      expect(charSheet.textContent).not.toContain('吸气已满');
      expect(charSheet.textContent).toContain('内力 真气不济');
      fireEvent.click(screen.getByTestId('tab-jianghu'));
    }

    // Explore 0% HP short-circuits to .hp-num.ds 已落败 (NOT .hcb)
    const ko = cloneState(store.getState().committedState!);
    ko.player.maxhp = full;
    ko.player.hp = 0;
    await act(async () => {
      store.setState({ committedState: ko });
    });
    expect(screen.queryByTestId('explore-hp-crit-badge')).toBeNull();
    expect(screen.getByTestId('header-resource-line').querySelector('.hp-num.ds')).toHaveTextContent('已落败');

    store.getState().disposeTimers();
    await adapter.close();
  });
});
