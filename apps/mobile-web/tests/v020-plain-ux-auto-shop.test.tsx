import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { cloneState, createNewGame, syncPlayerDerivedCaps } from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import { loadWorldRegistry } from '../src/platform/worldLoader.js';
import { createGameStore } from '../src/store/gameStore.js';

const WUXIA_WORLD_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/wuxia-world.bundle.json',
);

function loadWuxiaWorldRegistryForTest(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(WUXIA_WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(raw);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('v0.2.0 Plain-Language UX, Auto-Loadout, Auto-Combat, Shop/Pawn, Realm Fog, Ageless & Reconcile', () => {
  it('hides useless granularity toggle, jumps to room teacher in 1 tap, and executes 自动配招 cleanly even from empty slots', async () => {
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v020_skills_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261229,
    });

    // Starts at anping_home with next-step hint guiding to 安平武馆 -> 周教头
    render(<App store={store} />);
    expect(screen.getByTestId('next-step-hint').textContent).toContain('安平武馆');

    // Place player in anping_wuguan with ONLY 归元吐纳功 (unactionable on skills page) + unequipped 青风剑法 + sword
    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    st.player.equippedGear.weapon = 'item_long_sword';
    st.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    st.player.equippedSkills.force = null;
    st.player.potential = 130;
    syncPlayerDerivedCaps(st, reg);
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
    });

    // Open 武学 sheet: 0 actionable skills -> skills-batch-toggle MUST BE HIDDEN!
    fireEvent.click(screen.getByTestId('tab-skills'));
    expect(screen.queryByTestId('skills-batch-toggle')).not.toBeInTheDocument();
    expect(screen.getByTestId('skills-auto-equip-btn')).toHaveTextContent('自动配招');

    // Click 自动配招 -> automatically equips 归元吐纳功 even when all slots were empty!
    fireEvent.click(screen.getByTestId('skills-auto-equip-btn'));
    expect(store.getState().committedState!.player.equippedSkills.force).toBe('skill_guiyuan_force');

    // 1-tap teacher jump right inside 武学 sheet opens 周教头 drawer directly!
    const jumpBtn = screen.getByTestId('skills-goto-teacher-btn');
    expect(jumpBtn.textContent).toContain('周教头');
    fireEvent.click(jumpBtn);
    expect(screen.queryByTestId('overlay-sheet-skills')).not.toBeInTheDocument();
    expect(screen.getByTestId('quick-npc-sheet')).toBeInTheDocument();
    expect(screen.getByTestId('npc-learn-granularity-toggle').textContent).toContain('学满');
    expect(screen.getByTestId('npc-learn-granularity-toggle').textContent).toContain('升1级');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[FOG-E-04] masks overwhelming NPC realm in BOTH NPC drawer and combat status header, requires 400ms confirm on duel, keeps spar zero-popup', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v020_fog_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261229,
    });
    // Move to anping_wuguan (novice r=0 vs 周教头 r=9 -> overwhelming / high_gap!)
    store.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_west', dir: 'east' });
    store.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_wuguan', dir: 'east' });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));

    const realmSpan = screen.getByTestId('npc-sheet-realm');
    expect(realmSpan.textContent).toMatch(/不可估量|看不透深浅/);
    expect(realmSpan.textContent).not.toContain('平平常常');
    expect(realmSpan.textContent).not.toContain('深不可测');

    // Clicking 决斗 triggers 400ms two-step confirm box inside NPC drawer!
    const duelBtn = Array.from(screen.getByTestId('quick-npc-sheet').querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '决斗',
    )!;
    fireEvent.click(duelBtn);
    expect(screen.getByTestId('npc-duel-warn-confirm-box')).toBeInTheDocument();
    expect(store.getState().committedState!.activeCombat).toBeNull();

    // Cancel duel warning cleanly
    act(() => {
      vi.advanceTimersByTime(420);
    });
    fireEvent.click(screen.getByTestId('npc-duel-warn-cancel-btn'));
    expect(screen.queryByTestId('npc-duel-warn-confirm-box')).not.toBeInTheDocument();

    // Clicking 切磋（不掉血） enters combat immediately with 0 confirmation AND combat header masks realm too!
    const sparBtn = Array.from(screen.getByTestId('quick-npc-sheet').querySelectorAll('button')).find(
      (b) => b.textContent?.includes('切磋'),
    )!;
    fireEvent.click(sparBtn);
    expect(store.getState().committedState!.activeCombat?.mode).toBe('spar');
    const enemyLine = screen.getByTestId('combat-enemy-line');
    expect(enemyLine.textContent).toMatch(/不可估量|看不透深浅/);
    expect(enemyLine.textContent).not.toContain('平平常常');

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });

  it('[#394] drives auto-combat with 1-row 暂停手操 strip, preserves persistent fpPlus, pauses on hidden tab, and stops at post_combat_choice', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v020_auto_combat_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈青',
      gender: 0,
      innate: { str: 24, agi: 22, int: 17, bon: 17 },
      seed: 20261229,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_north_road';
    st.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    st.player.equippedGear.weapon = 'item_long_sword';
    st.player.skills['basic_sword'] = { level: 20, progress: 0 };
    st.player.skills['skill_qingfeng_sword'] = { level: 12, progress: 0 };
    st.player.skills['basic_force'] = { level: 20, progress: 0 };
    st.player.skills['skill_guiyuan_force'] = { level: 12, progress: 0 };
    st.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    st.player.equippedSkills.parry = 'skill_qingfeng_sword';
    st.player.equippedSkills.force = 'skill_guiyuan_force';
    st.player.exp = 5000;
    st.player.maxfp = 200;
    st.player.fp = 200;
    st.player.fpPlus = 0; // Player's persistent manual fpPlus = 0 MUST NOT be mutated!
    syncPlayerDerivedCaps(st, reg);
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    render(<App store={store} />);
    act(() => {
      store.getState().dispatchCommand({
        type: 'START_COMBAT',
        npcId: 'npc_evil_ruffian',
        mode: 'duel',
      });
    });

    // Click 自动 -> executes turns automatically and stops cleanly on post_combat_choice!
    expect(screen.getByTestId('combat-auto-btn')).toHaveTextContent('自动');
    fireEvent.click(screen.getByTestId('combat-auto-btn'));

    // If battle didn't end on Round 1, verify active 1-row bar + hidden-tab pause!
    if (store.getState().autoCombatActive) {
      expect(screen.getByTestId('combat-auto-bar')).toBeInTheDocument();
      expect(screen.getByTestId('combat-stop-auto-btn')).toHaveTextContent('停止自动');

      // Background hide MUST pause auto-combat immediately!
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(store.getState().autoCombatActive).toBe(false);
      expect(screen.getByTestId('combat-auto-notice').textContent).toContain('后台');

      // Resume visibility and resume auto-combat until duel finishes
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      fireEvent.click(screen.getByTestId('combat-auto-btn'));
      for (let i = 0; i < 30 && store.getState().autoCombatActive; i += 1) {
        act(() => {
          vi.advanceTimersByTime(250);
        });
      }
    }

    // MUST stop cleanly at post_combat_choice (never auto-kill!) and keep persistent fpPlus === 0!
    expect(store.getState().autoCombatActive).toBe(false);
    expect(store.getState().committedState!.activeCombat?.phase).toBe('post_combat_choice');
    expect(store.getState().committedState!.player.fpPlus).toBe(0);

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });

  it('supports NPC drawer shop buy (x1/x5) and 70% pawnshop sell while excluding equipped gear and key items', async () => {
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v020_shop_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261229,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_market';
    st.player.gold = 200;
    st.keyCollectibles.push('key_wuguan_badge');
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);

    // All 3 market NPCs render flat with 1-char role badges (0 folding into 更多(N)!)
    expect(screen.queryByTestId('quick-npcs-btn')).not.toBeInTheDocument();
    expect(screen.getByTestId('quick-npc-direct-npc_anping_zhang_tailor').textContent).toContain('·商');
    const butcherNpcBtn = screen.getByTestId('quick-npc-direct-npc_anping_sun_butcher');
    expect(butcherNpcBtn.textContent).toContain('·商');
    fireEvent.click(butcherNpcBtn);
    expect(screen.getByTestId('shop-buy-section')).toBeInTheDocument();
    const goldBefore = store.getState().committedState!.player.gold;
    fireEvent.click(screen.getByTestId('shop-buy-item_fresh_pork'));
    expect(store.getState().committedState!.player.gold).toBeLessThan(goldBefore);
    expect(
      store.getState().committedState!.inventory.some((i) => i.itemId === 'item_fresh_pork'),
    ).toBe(true);

    // Close butcher drawer (strict mutual exclusion hides dock while drawer is open), then open 钱掌柜
    fireEvent.click(screen.getByTestId('tab-jianghu'));
    const pawnNpcBtn = screen.getByTestId('quick-npc-direct-npc_anping_pawn_boss');
    expect(pawnNpcBtn.textContent).toContain('·当');
    fireEvent.click(pawnNpcBtn);

    const pawnSection = screen.getByTestId('shop-pawn-section');
    expect(pawnSection.textContent).toContain('鲜猪肉');
    expect(pawnSection.textContent).not.toContain('粗布短打');
    expect(pawnSection.textContent).not.toContain('武馆木牌');

    const goldBeforePawn = store.getState().committedState!.player.gold;
    fireEvent.click(screen.getByTestId('shop-sell-item_fresh_pork'));
    expect(store.getState().committedState!.player.gold).toBeGreaterThan(goldBeforePawn);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[#399 / ENG-V020-04] shows 1s read-only potential preview (0 IDB writes), real-time age + r>=43 ageless display, and v0.1.2 -> v0.2.0 save reconciliation', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    const worldReg = loadWuxiaWorldRegistryForTest();
    const demoReg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_v020_age_reconcile_${Date.now()}`);
    const store = createGameStore(adapter, worldReg);
    await store.getState().boot();

    // 1) Migrate a legacy v0.1.2 anping-demo save caught mid-dialogue with 周教头 at anping_west (moved to anping_wuguan in v0.2.0!)
    const legacyState = createNewGame(
      { name: '旧档侠', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 42 },
      demoReg,
    );
    legacyState.currentNodeId = 'anping_west';
    legacyState.activeDialogue = {
      dialogueId: 'dlg_wu_instructor',
      npcId: 'npc_wu_instructor',
      nodeId: 'start',
      lineIndex: 0,
    };
    const legacyCode = adapter.exportWxm1Code(legacyState, demoReg.contentHash);

    const t0 = 1_767_500_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(t0);
    const importRes = await store.getState().importFromWxm1(legacyCode);
    expect(importRes.ok).toBe(true);
    // Active dialogue with moved NPC MUST be reconciled to null with 0 crash!
    expect(store.getState().committedState!.activeDialogue).toBeNull();
    expect(store.getState().committedState!.currentNodeId).toBe('anping_west');

    // 2) Open 人物 sheet -> advance Date.now by 12s while interval ticks -> displayed pot updates WITHOUT calling adapter.saveSlot!
    const saveSpy = vi.spyOn(adapter, 'saveSlot');
    const stHigh = cloneState(store.getState().committedState!);
    stHigh.player.age = 100;
    // Set skills high enough for r >= 43 (超凡入圣: compositeScore >= 215 => eff >= 430 -> basic 255 + special 310? Wait: max basic 255 -> floor(255/2)=127 + 255 = 382? Wait: composite = (atk + (dodge+parry)/2)/3 -> let's check real score or set 100yo r=43!)
    // Actually basic=255 (127) + special=255 = 382 -> (382 + 382)/3 = 254 -> r = 49 (返璞归真)!
    stHigh.player.skills['basic_unarmed'] = { level: 255, progress: 0 };
    stHigh.player.skills['basic_dodge'] = { level: 255, progress: 0 };
    stHigh.player.skills['basic_parry'] = { level: 255, progress: 0 };
    stHigh.player.skills['skill_wuguan_changquan'] = { level: 255, progress: 0 };
    stHigh.player.skills['skill_wuguan_yanhui_step'] = { level: 255, progress: 0 };
    stHigh.player.equippedSkills.unarmed = 'skill_wuguan_changquan';
    stHigh.player.equippedSkills.parry = 'skill_wuguan_changquan';
    stHigh.player.equippedSkills.dodge = 'skill_wuguan_yanhui_step';
    stHigh.player.potential = 100;
    syncPlayerDerivedCaps(stHigh, worldReg);
    await store.getState().importFromWxm1(adapter.exportWxm1Code(stHigh, worldReg.contentHash));
    saveSpy.mockClear();

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('header-live-resources'));
    expect(screen.getByTestId('char-age-line').textContent).toContain('100岁');
    expect(screen.getByTestId('char-age-line').textContent).toContain('返璞归真');

    // Advance 10 seconds while character sheet stays open -> 1s preview refreshes top bar displayed pot (no duplicate (+N), no duplicate in Character sheet!) with 0 IDB writes!
    nowSpy.mockReturnValue(t0 + 10_000);
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    const liveStripText = screen.getByTestId('header-live-resources').textContent ?? '';
    const potMatch = /潜能 (\d+)/.exec(liveStripText);
    expect(Number(potMatch?.[1] ?? 0)).toBeGreaterThan(100);
    expect(liveStripText).not.toMatch(/潜能 \d+ \(\+\d+\)/);
    expect(screen.getByTestId('overlay-sheet-character').textContent).not.toContain('银两');
    expect(saveSpy).not.toHaveBeenCalled();

    // Advance 6,048 seconds (1 real year at 1 week = 100 years) -> settles age 100 -> 101!
    nowSpy.mockReturnValue(t0 + 6048 * 1000);
    act(() => {
      store.getState().settleIdleNow();
    });
    expect(store.getState().committedState!.player.age).toBe(101);
    expect(screen.getByTestId('char-age-line').textContent).toContain('101岁');
    expect(screen.getByTestId('char-age-line').textContent).toContain('貌若22岁');

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });

  it('loads external world bundle via loadWorldRegistry and reports readable error on failure', async () => {
    const jsonText = fs.readFileSync(WUXIA_WORLD_BUNDLE_PATH, 'utf8');
    const mockFetchOk = vi.fn(
      async () =>
        new Response(jsonText, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    ) as unknown as typeof fetch;

    const reg = await loadWorldRegistry(mockFetchOk, './content/wuxia-world.test.json');
    expect(reg.nodes.length).toBe(44);
    expect(reg.getNode('anping_home')?.name).toBe('安平小院');

    const mockFetchFail = vi.fn(
      async () => new Response('fail', { status: 503 }),
    ) as unknown as typeof fetch;
    await expect(loadWorldRegistry(mockFetchFail, './content/bad.json')).rejects.toThrow(/HTTP 503/);
  });
});
