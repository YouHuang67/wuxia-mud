import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { cloneState, syncPlayerDerivedCaps } from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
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

describe('v1.0.2 First-Principles & Occam-Razor Mobile UX', () => {
  it('supports 5-tab bottom nav, top-left map tap, live top sub-strip to character, and strict drawer/dock mutual exclusion', async () => {
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v102_nav_excl_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '林岳',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10201,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 50;
    st.player.potential = 130;
    st.player.gold = 25;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);

    // 1. 5 bottom tabs: 江湖 | 人物 | 武学 | 行囊 | 更多
    const tabs = Array.from(screen.getByTestId('bottom-tab-nav').querySelectorAll('button'));
    expect(tabs.map((b) => b.textContent)).toEqual(['江湖', '人物', '武学', '行囊', '更多']);

    // 2. Dual-row exploration status header: top-left opens Map, Row 2 opens Character
    expect(screen.getByTestId('header-location-line').textContent).toContain('安平武馆');
    expect(screen.getByTestId('header-location-line').textContent).toContain('▾');
    expect(screen.getByTestId('header-live-resources').textContent).toBe(
      '实战经验 50 · 潜能 130 · 银两 25两',
    );

    fireEvent.click(screen.getByTestId('header-location-line'));
    expect(screen.getByTestId('overlay-sheet-map')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('header-live-resources'));
    expect(screen.getByTestId('overlay-sheet-character')).toBeInTheDocument();
    expect(screen.queryByTestId('back-to-more-btn')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('tab-jianghu'));
    expect(screen.queryByTestId('overlay-sheet-character')).not.toBeInTheDocument();

    // 3. Strict drawer/dock mutual exclusion: opening 周教头 hides .context-dock completely
    expect(screen.getByTestId('exploration-entity-row')).toBeInTheDocument();
    expect(screen.getByTestId('exploration-quick-row')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    expect(screen.getByTestId('quick-npc-sheet')).toBeInTheDocument();
    expect(screen.queryByTestId('exploration-entity-row')).not.toBeInTheDocument();
    expect(screen.queryByTestId('exploration-quick-row')).not.toBeInTheDocument();
    expect(screen.queryByTestId('next-step-hint')).not.toBeInTheDocument();

    // Closing via bottom 江湖 tab restores exploration dock
    fireEvent.click(screen.getByTestId('tab-jianghu'));
    expect(screen.queryByTestId('quick-npc-sheet')).not.toBeInTheDocument();
    expect(screen.getByTestId('exploration-entity-row')).toBeInTheDocument();
    expect(screen.getByTestId('exploration-quick-row')).toBeInTheDocument();

    // Opening rest drawer also hides .context-dock; closing via 收起 restores it
    fireEvent.click(screen.getByTestId('quick-cultivate-btn'));
    expect(screen.getByTestId('quick-cultivate-drawer')).toBeInTheDocument();
    expect(screen.queryByTestId('exploration-quick-row')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('收起'));
    expect(screen.queryByTestId('quick-cultivate-drawer')).not.toBeInTheDocument();
    expect(screen.getByTestId('exploration-quick-row')).toBeInTheDocument();

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('renders 1A center-anchored compass with white-bordered exit buttons distinct from warm NPC pills', async () => {
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v102_compass_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '叶青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10202,
    });

    render(<App store={store} />);
    expect(screen.getByTestId('compass-center-anchor').textContent).toBe('· 安平小院 ·');
    expect(screen.getByTestId('compass-center-anchor').tagName).toBe('SPAN');

    // Move East -> 安平镇西街 (4-way compass with center anchor)
    const eastBtn = screen.getByTestId('quick-exit-anping_west');
    expect(eastBtn.className).toContain('compass-btn');
    expect(eastBtn.className).not.toContain('is-pill');
    expect(screen.getByTestId('quick-npc-direct-npc_anping_wang_apo').className).toContain('is-pill');

    fireEvent.click(eastBtn);
    expect(screen.getByTestId('compass-center-anchor').textContent).toBe('· 安平镇西街 ·');
    const weBand = screen.getByTestId('compass-band-we');
    expect(weBand.className).toContain('compass-center-grid');
    expect(weBand.contains(screen.getByTestId('quick-exit-anping_home'))).toBe(true);
    expect(weBand.contains(screen.getByTestId('compass-center-anchor'))).toBe(true);
    expect(weBand.contains(screen.getByTestId('quick-exit-anping_wuguan'))).toBe(true);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('auto-unlocks NPC learn button on the exact second live idle exp crosses the gate (0 disk writes) and obeys [V102-W1-E2-02] partial-block banner guardrail', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v102_live_unlock_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const t0 = 1_767_600_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(t0);

    await store.getState().startNewGame({
      name: '沈秋',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10203,
    });

    // Part A: Partial block guardrail [V102-W1-E2-02] / [V102-W1-D2-03]:
    // basic_sword = 5 (needs exp >= 12), exp = 0, while basic_unarmed = 0 (canLearn === true) -> banner MUST NOT show!
    const partialSt = cloneState(store.getState().committedState!);
    partialSt.currentNodeId = 'anping_wuguan';
    partialSt.player.exp = 0;
    partialSt.player.potential = 100;
    partialSt.player.skills['basic_sword'] = { level: 5, progress: 0 };
    syncPlayerDerivedCaps(partialSt, reg);
    await store.getState().importFromWxm1(adapter.exportWxm1Code(partialSt, reg.contentHash));

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    expect(screen.getByTestId('learn-skill-basic_sword')).toBeDisabled();
    expect(screen.getByTestId('learn-skill-basic_unarmed')).not.toBeDisabled();
    expect(screen.queryByTestId('npc-learn-exp-banner')).not.toBeInTheDocument();

    // Part B: ALL teachable skills at lv 5 (all blocked by exp >= 12), exp = 11 -> banner shows!
    // Advance clock 30s (expPerHour = 123 -> 123*30 = 3690 >= 3600 -> +1 exp => liveExp = 12)!
    const wuDef = reg.getNpc('npc_wu_instructor')!;
    const allBlockedSt = cloneState(store.getState().committedState!);
    allBlockedSt.currentNodeId = 'anping_wuguan';
    allBlockedSt.player.exp = 11;
    allBlockedSt.player.potential = 100;
    for (const ts of wuDef.teachable_skills) {
      const sk = reg.getSkill(ts.skill_id);
      if (sk && sk.slot_category !== 'knowledge') {
        allBlockedSt.player.skills[ts.skill_id] = { level: 5, progress: 0 };
      }
    }
    syncPlayerDerivedCaps(allBlockedSt, reg);
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(allBlockedSt, reg.contentHash));
    });

    const saveSpy = vi.spyOn(adapter, 'saveSlot');
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    expect(screen.getByTestId('learn-skill-basic_sword')).toBeDisabled();
    const banner = screen.getByTestId('npc-learn-exp-banner');
    expect(banner.textContent).toContain('已达当前实战经验上限（11 / 需 12）');
    expect(banner.textContent).toContain('约 +');
    expect(screen.getByTestId('npc-learn-pot-line').textContent).toContain('实战经验 11 · 潜能 100');

    // Advance wall clock 30s and tick 1s read-only preview -> button unlocks with ZERO saveSlot writes!
    saveSpy.mockClear();
    nowSpy.mockReturnValue(t0 + 30_000);
    act(() => {
      vi.advanceTimersByTime(1050);
    });

    expect(saveSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('header-live-resources').textContent).toContain('实战经验 12');
    expect(screen.getByTestId('npc-learn-pot-line').textContent).toContain('实战经验 12');
    expect(screen.queryByTestId('npc-learn-exp-banner')).not.toBeInTheDocument();
    const unlockedSword = screen.getByTestId('learn-skill-basic_sword');
    expect(unlockedSword).not.toBeDisabled();
    expect(unlockedSword.textContent).toContain('学 · 基本剑法 5/');

    // Clicking the live-unlocked button settles idle exp and immediately upgrades basic_sword to 6!
    fireEvent.click(unlockedSword);
    expect(store.getState().committedState!.player.skills['basic_sword']?.level).toBeGreaterThanOrEqual(6);

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });

  it('enforces Occam-Razor zero-jargon cleanup across More, Character, Map, Journal, Help, and Save', async () => {
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v102_razor_jargon_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '顾清',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10204,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_west';
    st.visitedNodeIds = Array.from(new Set([...st.visitedNodeIds, 'anping_home', 'anping_west']));
    st.player.maxhp = 80;
    st.player.hp = 80;
    st.recentLogs.push('一条不应在悬赏与传闻页重复出现的旧日志');
    st.rumors.push({ id: 'r_done', text: '旧镇传闻', status: 'resolved' });
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);

    // No command input bar anywhere
    expect(screen.queryByTestId('cmd-input-form')).not.toBeInTheDocument();

    // 1. Character sheet: no 境界一览, no 力道, no 正常血上限; has 满血上限, 实战经验, dual idle rate
    fireEvent.click(screen.getByTestId('tab-character'));
    const charText = screen.getByTestId('overlay-sheet-character').textContent ?? '';
    expect(charText).not.toContain('境界一览');
    expect(charText).not.toContain('力道');
    expect(charText).not.toContain('正常血上限');
    expect(charText).toContain('满血上限');
    expect(charText).toContain('实战经验');
    expect(screen.getByTestId('char-idle-rate-line').textContent).toMatch(/自动增长：实战经验 \+\d+\/时 · 潜能 \+\d+\/时/);

    // 2. More hub: 4 menus, 3 segmented settings without pixel numbers, no 更多偏好
    fireEvent.click(screen.getByTestId('tab-more'));
    const moreText = screen.getByTestId('overlay-sheet-more').textContent ?? '';
    expect(moreText).not.toContain('更多偏好');
    expect(moreText).not.toContain('标准17');
    expect(moreText).not.toContain('特大21');
    expect(moreText).not.toContain('人物属性');
    expect(screen.getByTestId('pref-fontsize-group').textContent).toBe('小中大特大');
    expect(screen.getByTestId('pref-speed-group').textContent).toBe('慢快极速');

    // 3. Map: clean legend, plain world region list (no 【今】/［录］), 轻功速行/前往, exit click auto-closes map
    fireEvent.click(screen.getByTestId('more-open-map'));
    const mapRegionText = screen.getByTestId('overlay-sheet-map').textContent ?? '';
    expect(mapRegionText).toContain('【当前】 ［已去过］');
    expect(mapRegionText).toContain('轻功速行（已去过');
    expect(mapRegionText).not.toContain('轻功飞渡');
    expect(mapRegionText).not.toContain('已探锚点');
    expect(screen.getByTestId('map-exit-anping_wuguan').textContent).toBe('东·安平武馆');

    fireEvent.click(screen.getByTestId('map-scope-world'));
    const worldText = screen.getByTestId('world-region-list').textContent ?? '';
    expect(worldText).toContain('当前在此');
    expect(worldText).toContain('已去过');
    expect(worldText).not.toContain('【今】');
    expect(worldText).not.toContain('［录］');

    // Clicking adjacent exit on region map moves AND auto-closes map overlay!
    fireEvent.click(screen.getByTestId('map-scope-region'));
    fireEvent.click(screen.getByTestId('map-exit-anping_wuguan'));
    expect(store.getState().committedState!.currentNodeId).toBe('anping_wuguan');
    expect(screen.queryByTestId('overlay-sheet-map')).not.toBeInTheDocument();

    // 4. Journal: no 近期日志, uses 已完成传闻 instead of 已了结见闻
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(screen.getByTestId('more-open-journal'));
    const journalText = screen.getByTestId('overlay-sheet-journal').textContent ?? '';
    expect(journalText).not.toContain('近期日志');
    expect(journalText).not.toContain('一条不应在悬赏与传闻页重复出现的旧日志');
    expect(journalText).not.toContain('已了结见闻');
    expect(journalText).toContain('展开已完成传闻');

    // 5. Save page: zero dev jargon, no duplicate version card
    fireEvent.click(screen.getByTestId('back-to-more-btn'));
    fireEvent.click(screen.getByTestId('more-open-settings'));
    fireEvent.click(screen.getByTestId('toggle-import-panel-btn'));
    const saveText = screen.getByTestId('overlay-sheet-settings').textContent ?? '';
    expect(saveText).not.toContain('空置');
    expect(saveText).not.toContain('（实时）');
    expect(saveText).not.toContain('（手动）');
    expect(saveText).not.toContain('.json');
    expect(saveText).not.toContain('高版本受保护');
    expect(saveText).not.toContain('自备份恢复');
    expect(saveText).not.toContain('当前版本');
    expect(saveText).toContain('从文件导入');
    expect(saveText).toContain('返回首页（可开新档）');
    expect(screen.getByTestId('wxm1-import-input').getAttribute('placeholder')).toBe(
      '粘贴之前复制的存档码',
    );

    store.getState().disposeTimers();
    await adapter.close();
  });
});
