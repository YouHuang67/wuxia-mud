import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import {
  cloneState,
  syncPlayerDerivedCaps,
  type GameState,
  type TextBlock,
} from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import {
  createGameStore,
  getExternalInjuryShort,
  getInnerQiLabel,
} from '../src/store/gameStore.js';
import { renderTextBlock } from '../src/ui/TextBlockView.js';
import { renderTextSpan } from '../src/ui/TextSpanButton.js';

const WUXIA_WORLD_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/wuxia-world.bundle.json',
);
const TOKENS_CSS_PATH = path.resolve(process.cwd(), 'src/styles/tokens.css');

function loadWorldRegistry(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(WUXIA_WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(raw);
}

async function importState(
  store: ReturnType<typeof createGameStore>,
  adapter: WebPlatformAdapter,
  reg: ContentRegistry,
  st: GameState,
): Promise<void> {
  syncPlayerDerivedCaps(st, reg);
  st.player.maxhp = st.player.fullHp;
  st.player.hp = st.player.fullHp;
  await act(async () => {
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
  });
}

describe('v1.1.4 Wave 2: pure-prose combat UI, 3-theme CSS & out-of-combat harmony', () => {
  it('enforces MEMO-01 dead-rule removal & 3-theme WCAG AA typography tokens in tokens.css', () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, 'utf8');

    // MEMO-01 dead/conflicting rules strictly removed
    expect(css).not.toMatch(/\.vs-hp\b/);
    expect(css).not.toMatch(/\.ct-sub\b/);
    expect(css).not.toMatch(/\.is-combat\s+\.span-emphasis\b/);
    expect(css).not.toContain('line-height: 1.48');

    // Unified combat typography on .tbk.i-ct (live stage + replay .osh .soft-card)
    expect(css).toMatch(/\.tbk\.i-ct[^{]*\{[^}]*font-size:\s*max\(14px,\s*calc\(var\(--font-size-body,\s*17px\) - 2px\)\)/);
    expect(css).toMatch(/\.tbk\.i-ct\s*\{[^}]*line-height:\s*1\.62;[^}]*color:\s*var\(--ink\)/);
    expect(css).toMatch(/\.osh\s+\.soft-card\s*\{\s*padding:\s*8px 10px;\s*\}/);

    // Zero progress bars + Scheme A pure-text status tokens + terminal accent guard
    expect(css).not.toMatch(/\.vs-bar\b|\.vs-fill\b|\.vs-cap\b/);
    expect(css).toContain('.vs-n {');
    expect(css).toContain('.vs-m > :not(.vs-fp) { margin-left: auto; }');
    expect(css).toContain(':is(.tbk, .vs-r > span)[data-fade="true"]');
    expect(css).toContain('.span-parry { color: var(--rt3); }');
    expect(css).toContain('.span-stamp {');
    expect(css).toContain('.span-stamp.is-d {');
    expect(css).toContain('.span-stamp.is-w {');
    expect(css).toMatch(/\[data-theme="terminal"\]\s+\.span-parry,\s*\[data-theme="terminal"\]\s+\.span-stamp\.is-i\s*\{\s*color:\s*var\(--rt4\);/);
    expect(css).toMatch(/\[data-theme="terminal"\]\s+:is\(\.i-ct,\s*\.vs-r,\s*\.vs-m,\s*\.hpc\)\s+\.span-accent\s*\{\s*border-bottom:\s*1px dotted var\(--acc\);/);
  });

  it('renders TextSpanButton parry/stamp (with safe severity fallback) and TextBlockView actorSide + beats', () => {
    const noop = () => {};
    const parryView = render(
      renderTextSpan({ kind: 'parry', text: '招架卸力' }, 0, 'v0', false, noop),
    );
    expect(parryView.container.firstElementChild?.className).toBe('span-parry');
    parryView.unmount();

    for (const [sev, expectedCls] of [
      ['info', 'span-stamp is-i'],
      ['warn', 'span-stamp is-w'],
      ['danger', 'span-stamp is-d'],
      [undefined, 'span-stamp is-i'],
    ] as const) {
      const v = render(
        renderTextSpan(
          { kind: 'stamp', text: '印章', ...(sev ? { meta: { severity: sev } } : {}) },
          1,
          'v1',
          false,
          noop,
        ),
      );
      expect(v.container.firstElementChild?.className).toBe(expectedCls);
      v.unmount();
    }

    const blk: TextBlock = {
      id: 'blk_114',
      seq: 10,
      kind: 'combat_turn',
      actorSide: 'enemy',
      spans: [],
      beats: [
        { beatKind: 'opening', spans: [{ kind: 'plain', text: '白沉霜 · 寒梅剑法' }] },
        {
          beatKind: 'exchange',
          spans: [
            { kind: 'plain', text: '剑尖一振，一式' },
            { kind: 'accent', text: '「寒梅点星」' },
            { kind: 'plain', text: '连点五处要害。' },
          ],
        },
        {
          beatKind: 'impact',
          spans: [
            { kind: 'damage', text: '五剑尽中 · 鲜血淋漓' },
            { kind: 'stamp', text: '命悬一线', meta: { severity: 'danger' } },
          ],
        },
      ],
    };
    const tv = render(renderTextBlock(blk, false, false, false, true, null, noop));
    const root = tv.container.firstElementChild!;
    expect(root.className).toContain('tbk i-ct ct-e');
    expect(root.querySelector('.ct-hd')).toHaveTextContent('白沉霜 · 寒梅剑法');
    expect(root.querySelector('.span-accent')).toHaveTextContent('「寒梅点星」');
    expect(root.querySelector('.span-damage')).toHaveTextContent('五剑尽中 · 鲜血淋漓');
    expect(root.querySelector('.span-stamp.is-d')).toHaveTextContent('命悬一线');
    tv.unmount();
  });

  it('renders 100% bar-free pure-prose combat dual cards, 3-tier internal injury in .vs-m, 6-tier inner qi, combat_help vitals, and replay .tbk.i-ct', async () => {
    const reg = loadWorldRegistry();
    const adapter = new WebPlatformAdapter(`test_v114_combat_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈青羽',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11401,
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    // Verify all 6 inner qi tiers + maxfp <= 0 guard
    expect(getInnerQiLabel(0, 0, reg)).toBe('尚未修内');
    expect(getInnerQiLabel(0, 1000, reg)).toBe('气海枯竭');
    expect(getInnerQiLabel(100, 1000, reg)).toBe('丹田将空');
    expect(getInnerQiLabel(250, 1000, reg)).toBe('真气不济');
    expect(getInnerQiLabel(450, 1000, reg)).toBe('真气半耗');
    expect(getInnerQiLabel(700, 1000, reg)).toBe('真气尚足');
    expect(getInnerQiLabel(800, 1000, reg)).toBe('真气充盈');

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 100_000;
    st.player.skills = {
      basic_sword: { level: 80, progress: 0 },
      basic_force: { level: 80, progress: 0 },
      skill_qingfeng_sword: { level: 70, progress: 0 },
      skill_guiyuan_force: { level: 70, progress: 0 },
    };
    st.player.equippedSkills = {
      weapon: 'skill_qingfeng_sword',
      unarmed: null,
      dodge: null,
      force: 'skill_guiyuan_force',
      parry: 'skill_qingfeng_sword',
      magic: null,
    };
    st.inventory = [{ itemId: 'item_long_sword', quantity: 1 }];
    st.player.equippedGear.weapon = 'item_long_sword';
    st.player.maxfp = 1000;
    st.player.fp = 700;
    st.player.fpPlus = 18;
    await importState(store, adapter, reg, st);

    render(<App store={store} />);
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });

    // Non-crit healthy self card: 0 bare numbers, 0 %, 0 (满X), and NO duplicate injury word on both left & right!
    const selfCard = screen.getByTestId('combat-self-line');
    const enemyCard = screen.getByTestId('combat-enemy-line');
    expect(selfCard.textContent).not.toMatch(/\d+\/\d+|\d+%|满\d+/);
    expect(enemyCard.textContent).not.toMatch(/\d+\/\d+|\d+%|满\d+/);
    const curP = store.getState().committedState!.player;
    const curInj = getExternalInjuryShort(curP.hp, curP.fullHp, reg);
    expect((selfCard.textContent ?? '').split(curInj).length - 1).toBe(1);
    expect(selfCard.textContent).toContain('内力 真气尚足');
    expect(selfCard.querySelectorAll('.vs-bar, .vs-fill, .vs-cap')).toHaveLength(0);

    // Inject moderate internal injury (70% of derived.fullHp -> 内伤颇重 in .vs-m) & capped state (·吸气已满)
    const modInj = cloneState(store.getState().committedState!);
    const dFull = modInj.player.fullHp;
    modInj.player.maxhp = Math.round(dFull * 0.7);
    modInj.player.hp = Math.round(dFull * 0.6);
    modInj.player.fp = 450;
    await act(async () => {
      store.setState({ committedState: modInj });
    });
    expect(screen.getByTestId('combat-self-line').querySelectorAll('.vs-bar, .vs-fill, .vs-cap')).toHaveLength(0);
    expect(screen.getByTestId('combat-self-fp-text')).toHaveTextContent('内力 真气半耗');
    expect(screen.getByTestId('combat-self-internal-injury')).toHaveTextContent('内伤颇重');
    expect(screen.getByTestId('combat-self-internal-injury').textContent).not.toContain('吸气已满');

    // combat_help shows exact vitals lookup line + 长按收力
    fireEvent.click(screen.getByTestId('combat-help-btn'));
    expect(screen.getByTestId('combat-help-vitals').textContent).toBe(
      `当前体魄：气血 ${modInj.player.hp}/${modInj.player.maxhp}（全盛 ${dFull}） · 内力 450/1000`,
    );
    expect(screen.getByTestId('combat-help-controls').textContent).toContain('增伤耗内，长按收力');
    fireEvent.click(screen.getByText('收起'));

    // Heavy internal injury (<55% maxhp -> 0.50 avoids rounding edge) + critical HP (<20% -> 0.15) -> 内伤沉重 + 伤重垂危
    const heavyInj = cloneState(store.getState().committedState!);
    heavyInj.player.maxhp = Math.round(dFull * 0.5);
    heavyInj.player.hp = Math.round(dFull * 0.15);
    await act(async () => {
      store.setState({ committedState: heavyInj });
    });
    expect(screen.getByTestId('combat-self-crit-badge')).toHaveTextContent('伤重垂危');
    expect(screen.getByTestId('combat-self-internal-injury')).toHaveTextContent('内伤沉重');

    // Self HP capped at internal-injury ceiling -> appends ·吸气已满
    const cappedInj = cloneState(heavyInj);
    cappedInj.player.hp = cappedInj.player.maxhp;
    await act(async () => {
      store.setState({ committedState: cappedInj });
    });
    expect(screen.getByTestId('combat-self-internal-injury')).toHaveTextContent('内伤沉重·吸气已满');

    // Execute 1 attack and verify replay renders .tbk.i-ct inside .osh .soft-card
    act(() => {
      store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
    });
    fireEvent.click(screen.getByTestId('combat-replay-btn'));
    const replaySheet = screen.getByTestId('overlay-sheet-replay');
    expect(replaySheet.querySelector('.soft-card .tbk.i-ct')).not.toBeNull();
    expect(replaySheet.querySelector('.ct-hd')).not.toBeNull();

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('transitions explore topbar smoothly across all 4 health tiers + <80% inner qi suffix', async () => {
    const reg = loadWorldRegistry();
    const adapter = new WebPlatformAdapter(`test_v114_explore_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '顾清辞',
      gender: 1,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11402,
    });

    const base = cloneState(store.getState().committedState!);
    base.player.maxfp = 1000;
    base.player.fp = 1000;
    syncPlayerDerivedCaps(base, reg);
    const full = base.player.fullHp;
    await importState(store, adapter, reg, base);

    render(<App store={store} />);
    const hpBtn = () => screen.getByTestId('header-resource-line');

    // Tier 1a: Full HP, no internal injury, fp >= 80% -> 青玉 气血充盈 only (never · 真气充盈)
    expect(hpBtn().querySelector('.hp-num.span-heal')).toHaveTextContent('气血充盈');
    expect(hpBtn().textContent).not.toContain('真气充盈');

    // Tier 1b: Full HP, fp < 80% -> 气血充盈 · 真气尚足
    const lowFp = cloneState(store.getState().committedState!);
    lowFp.player.fp = 700;
    await act(async () => {
      store.setState({ committedState: lowFp });
    });
    expect(hpBtn().querySelector('.hp-num.span-heal')).toHaveTextContent('气血充盈');
    expect(hpBtn().textContent).toContain('· 真气尚足');

    // Tier 2: 60~79% HP, no internal injury -> plain .hp-num (700 weight, NOT .vs-n) 轻伤在身
    const light = cloneState(store.getState().committedState!);
    light.player.hp = Math.round(full * 0.75);
    light.player.maxhp = full;
    await act(async () => {
      store.setState({ committedState: light });
    });
    const lightNum = hpBtn().querySelector('.hp-num');
    expect(lightNum).toHaveTextContent('轻伤在身');
    expect(lightNum?.className).toBe('hp-num');
    expect(hpBtn().textContent).not.toContain('内伤');

    // Tier 3a: 40~59% HP, no internal injury -> 古金 .hp-num.span-accent 伤势不轻
    const mid = cloneState(store.getState().committedState!);
    mid.player.hp = Math.round(full * 0.5);
    mid.player.maxhp = full;
    await act(async () => {
      store.setState({ committedState: mid });
    });
    expect(hpBtn().querySelector('.hp-num.span-accent')).toHaveTextContent('伤势不轻');
    expect(hpBtn().textContent).not.toContain('内伤');

    // Tier 3b: 85% maxhp & hp===maxhp -> 略受微伤 (.hp-num.span-parry) + 轻内伤 (never ·吸气已满 on explore topbar)
    const internal = cloneState(store.getState().committedState!);
    internal.player.maxhp = Math.round(full * 0.85);
    internal.player.hp = internal.player.maxhp;
    await act(async () => {
      store.setState({ committedState: internal });
    });
    expect(hpBtn().querySelector('.hp-num.span-parry')).toHaveTextContent('略受微伤');
    expect(screen.getByTestId('explore-internal-injury-tag')).toHaveTextContent('轻内伤');
    expect(hpBtn().textContent).not.toContain('吸气已满');
    expect(hpBtn().textContent).not.toContain('气血充盈');

    // Tier 4: < 20% -> 反白红 .hcb 原词 伤重垂危 (NO [危急] prefix)
    const crit = cloneState(store.getState().committedState!);
    crit.player.hp = Math.round(full * 0.15);
    await act(async () => {
      store.setState({ committedState: crit });
    });
    expect(screen.getByTestId('explore-hp-crit-badge')).toHaveTextContent('伤重垂危');
    expect(screen.getByTestId('explore-hp-crit-badge').textContent).not.toContain('[危急]');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('unifies out-of-combat harmony (37 ss styles, 4-tier fpPlus, consumable desc dedup, ending fcn, and anping-demo fallback)', async () => {
    const reg = loadWorldRegistry();
    const ssMap = reg.bundle.combat_prose?.ss ?? {};
    expect(Object.keys(ssMap).length).toBeGreaterThanOrEqual(37);

    // Verify consumable deduplication regex across ALL 11 bracketed items in wuxia-world.bundle.json
    const dedupRe = /（\+[^）]+）(?=。?$)/;
    const bracketedItems = reg.items.filter((it) => dedupRe.test(it.desc));
    expect(bracketedItems.length).toBeGreaterThanOrEqual(11);
    for (const it of bracketedItems) {
      const cleaned = it.desc.replace(dedupRe, '');
      expect(cleaned).not.toMatch(/（\+[^）]+）/);
      if (it.desc.endsWith('。')) expect(cleaned.endsWith('。')).toBe(true);
    }

    const adapter = new WebPlatformAdapter(`test_v114_harmony_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '叶孤舟',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11403,
    });

    const st = cloneState(store.getState().committedState!);
    st.player.exp = 1_285_000;
    st.player.potential = 24_600;
    st.player.maxfp = 1200;
    st.player.fp = 1200;
    st.player.fpPlus = 20;
    st.player.skills = {
      basic_sword: { level: 120, progress: 0 },
      basic_force: { level: 120, progress: 0 },
      basic_dodge: { level: 120, progress: 0 },
      skill_lingxue_hanmei_sword: { level: 110, progress: 0 },
      skill_lingxue_jinghong_step: { level: 100, progress: 0 },
      skill_lingxue_hanyu_force: { level: 100, progress: 0 },
    };
    st.player.equippedSkills = {
      weapon: 'skill_lingxue_hanmei_sword',
      unarmed: null,
      dodge: 'skill_lingxue_jinghong_step',
      force: 'skill_lingxue_hanyu_force',
      parry: 'skill_lingxue_hanmei_sword',
      magic: null,
    };
    st.inventory = [
      { itemId: 'item_long_sword', quantity: 1 },
      { itemId: 'item_jinchuang_yao', quantity: 2 },
    ];
    st.player.equippedGear.weapon = 'item_long_sword';
    st.completedEndings = ['ending_martial_grandmaster'];
    await importState(store, adapter, reg, st);

    render(<App store={store} />);

    // 1) Character page: injury/inner-qi prefix + single-source 运劲 tier + preserved 基础/装备加成/出手 (0 力道)
    fireEvent.click(screen.getByTestId('tab-character'));
    const charText = screen.getByTestId('overlay-sheet-character').textContent ?? '';
    expect(charText).toContain('气血 毫发无伤');
    expect(charText).toContain('内力 真气充盈');
    expect(charText).toMatch(/· 运劲：(收力|半力|三分力|七分力|全力)/);
    expect(charText).toContain('装备加成：');
    expect(charText).toContain('· 出手');
    expect(charText).not.toContain('力道');
    expect(charText).toContain('正邪分界：侠义满 128 行正道，未满入暗榜');

    // 2) Skills page: style words + 招势 ONLY on weapon/unarmed, 0 five-dim MOD_KEYS bills
    fireEvent.click(screen.getByTestId('tab-skills'));
    const skillsText = screen.getByTestId('overlay-sheet-skills').textContent ?? '';
    expect(skillsText).toContain('迅捷凌厉（招势 ');
    expect(skillsText).toContain('步法轻灵 · 兼利抢攻');
    expect(skillsText).toContain('平和绵长');
    expect(skillsText).not.toMatch(/伤\+\d+\s+命\+\d+/);

    // 3) Inventory page: consumable desc strips duplicate （+...） while preserving period
    fireEvent.click(screen.getByTestId('tab-inventory'));
    const invText = screen.getByTestId('overlay-sheet-inventory').textContent ?? '';
    expect(screen.getByTestId('item-effect-item_jinchuang_yao')).toBeInTheDocument();
    expect(invText).not.toContain('（+60');

    // 4) Rest drawer: compact pot + 4-tier 加力 heading with per-move cost
    fireEvent.click(screen.getByTestId('tab-jianghu'));
    fireEvent.click(screen.getByTestId('quick-cultivate-btn'));
    const restText = screen.getByTestId('quick-cultivate-drawer').textContent ?? '';
    expect(restText).toContain('潜能 2.4万');
    expect(restText).toMatch(/加力 · (三分力|七分力|全力)（每招耗内 20）/);
    fireEvent.click(screen.getByText('收起'));

    // 5) Ending scroll uses compact fcn(charVm.exp)
    act(() => {
      store.getState().openEndingSummary('ending_martial_grandmaster');
    });
    expect(screen.getByTestId('ending-scroll-body').textContent).toContain('实战经验：128.5万');

    // 6) anping-demo fallback safety (bundle.combat_prose === undefined -> 0 undefined leaks)
    const demoReg = loadAnpingDemoRegistry();
    expect(demoReg.bundle.combat_prose).toBeUndefined();
    expect(getInnerQiLabel(40, 100, demoReg)).toBe('内息半耗');
    expect(getInnerQiLabel(0, 0, demoReg)).toBe('尚未修内');

    store.getState().disposeTimers();
    await adapter.close();
  });
});
