import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { CUSTOM_WEAPON_ITEM_ID, cloneState, syncPlayerDerivedCaps } from '@wuxia/engine';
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

function loadWorldBundle(): ContentBundle {
  return JSON.parse(fs.readFileSync(WUXIA_WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
}

function loadWuxiaWorldRegistryForTest(): ContentRegistry {
  return createContentRegistry(loadWorldBundle());
}

function advanceDialogueToChoices(): void {
  for (let i = 0; i < 6; i += 1) {
    const cont = screen.queryByText('继续');
    if (!cont) break;
    fireEvent.click(cont);
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('v1.0.1 Dialogue-to-Service Bridge, 12-Dir Compass, Flat NPC Bar & Plain More Hub', () => {
  it('bridges 周教头 dialogue directly to NPC learn drawer in 1 tap, shows 学 · prefix, and explains 0 potential', async () => {
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v101_dlg_learn_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '林岳',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10101,
    });

    const scrollSpy = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      value: scrollSpy,
      configurable: true,
      writable: true,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.potential = 100;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);

    // 周教头 shows ·师 badge in flat NPC row
    const wuBtn = screen.getByTestId('quick-npc-direct-npc_wu_instructor');
    expect(wuBtn.textContent).toBe('周教头·师');
    fireEvent.click(wuBtn);
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));

    // While multi-line dialogue still has lines to advance, shortcut bar stays hidden
    expect(screen.queryByTestId('dialogue-service-bar')).not.toBeInTheDocument();

    // Advance until dialogue choices appear -> prominent learn CTA appears below choices
    advanceDialogueToChoices();
    const learnShortcut = screen.getByTestId('dialogue-shortcut-learn');
    expect(learnShortcut.querySelector('.dialogue-service-label')?.textContent).toMatch(
      /^向【周教头】学武（可学 \d+ 门 · 潜能 100）$/,
    );
    expect(learnShortcut.querySelector('.dialogue-service-arrow')?.textContent).toBe('→');
    expect(learnShortcut.querySelector('.dialogue-service-arrow')?.getAttribute('aria-hidden')).toBe('true');

    // 1 tap atomically ends dialogue, restores room header, opens 周教头 drawer focused on learn!
    fireEvent.click(learnShortcut);
    expect(store.getState().committedState!.activeDialogue).toBeNull();
    expect(store.getState().quickDrawer).toEqual({
      kind: 'npc',
      npcId: 'npc_wu_instructor',
      focusSection: 'learn',
    });
    expect(screen.getByTestId('npc-learn-section')).toBeInTheDocument();
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest' });

    const swordBtn = screen.getByTestId('learn-skill-basic_sword');
    expect(swordBtn.textContent).toContain('学 · 基本剑法 0/');
    const granBtn = screen.getByTestId('npc-learn-granularity-cycle');
    expect(granBtn.textContent).toContain('学满');
    expect(granBtn.className).not.toContain('is-pill');
    const sparBtn = screen
      .getAllByTestId('npc-action-START_COMBAT')
      .find((b) => b.textContent?.includes('切磋'));
    expect(sparBtn?.textContent).toBe('切磋(不掉血)');
    expect(screen.queryByTestId('npc-learn-zero-pot-hint')).not.toBeInTheDocument();

    // Click learn button -> learns 基本剑法
    fireEvent.click(swordBtn);
    expect(store.getState().committedState!.player.skills['basic_sword']?.level).toBeGreaterThan(0);

    // High potential uses formatCompactNumber (128000 -> 12.8万) to keep single-line button crisp
    const highPotSt = cloneState(store.getState().committedState!);
    highPotSt.player.potential = 128000;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(highPotSt, reg.contentHash));
    });
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));
    advanceDialogueToChoices();
    expect(
      screen.getByTestId('dialogue-shortcut-learn').querySelector('.dialogue-service-label')?.textContent,
    ).toMatch(/^向【周教头】学武（可学 \d+ 门 · 潜能 12\.8万）$/);
    fireEvent.click(screen.getByTestId('header-leave-dialogue-btn'));

    // Test potential === 0 state: dialogue CTA switches to 查看可授武功, drawer displays plain 0-pot hint
    const zeroPotSt = cloneState(store.getState().committedState!);
    zeroPotSt.player.potential = 0;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(zeroPotSt, reg.contentHash));
    });
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));
    advanceDialogueToChoices();
    const zeroShortcut = screen.getByTestId('dialogue-shortcut-learn');
    expect(zeroShortcut.querySelector('.dialogue-service-label')?.textContent).toMatch(
      /^查看【周教头】可授武功（\d+ 门 · 潜能 0）$/,
    );
    expect(zeroShortcut.querySelector('.dialogue-service-arrow')?.textContent).toBe('→');

    fireEvent.click(zeroShortcut);
    expect(screen.getByTestId('npc-learn-zero-pot-hint').textContent).toBe(
      '潜能不足：挂机、切磋或打败强盗均可获得潜能',
    );

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('renders max-2 shortcuts for compound NPCs, promotes focused section to top, and obeys badge priority 倒>锻>赏>师>当>商>敌', async () => {
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v101_compound_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '苏明',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10102,
    });

    const { rerender } = render(<App store={store} />);

    // 1) Pure villager 王阿婆 in anping_home: NO badge & NO dialogue shortcut bar
    const wangBtn = screen.getByTestId('quick-npc-direct-npc_anping_wang_apo');
    expect(wangBtn.textContent).toBe('王阿婆');
    fireEvent.click(wangBtn);
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));
    advanceDialogueToChoices();
    expect(screen.queryByTestId('dialogue-service-bar')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('header-leave-dialogue-btn'));

    // 2) 风百炼 (forge + shop_buy): badge ·锻, 2 dialogue shortcuts, clicking shop_buy promotes shop above forge!
    const stForge = cloneState(store.getState().committedState!);
    stForge.currentNodeId = 'jianlu_furnace';
    stForge.player.exp = 500000;
    stForge.player.gold = 200000;
    stForge.flags['flag_p3_jianlu_trial_done'] = true;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stForge, reg.contentHash));
    });
    rerender(<App store={store} />);

    const fengBtn = screen.getByTestId('quick-npc-direct-npc_p3_jianlu_feng_bailian');
    expect(fengBtn.textContent).toBe('风百炼·锻');
    fireEvent.click(fengBtn);
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));
    advanceDialogueToChoices();

    const bar = screen.getByTestId('dialogue-service-bar');
    expect(bar.querySelectorAll('button')).toHaveLength(2);
    expect(screen.getByTestId('dialogue-shortcut-forge').textContent).toBe('铸造本命神兵→');
    expect(screen.getByTestId('dialogue-shortcut-shop_buy').textContent).toMatch(
      /^查看【风百炼】货架（\d+ 件）→$/,
    );

    // Click shop_buy shortcut -> shop-buy-section appears BEFORE npc-forge-section in DOM!
    fireEvent.click(screen.getByTestId('dialogue-shortcut-shop_buy'));
    const sheet = screen.getByTestId('quick-npc-sheet');
    const shopEl = screen.getByTestId('shop-buy-section');
    const forgeEl = screen.getByTestId('npc-forge-section');
    expect(shopEl.compareDocumentPosition(forgeEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sheet.contains(shopEl)).toBe(true);

    // Verify 重铸本命神兵 and 比对出炉神兵 copy transitions
    const stReforge = cloneState(store.getState().committedState!);
    stReforge.player.customWeapon = {
      id: CUSTOM_WEAPON_ITEM_ID,
      weaponType: 'sword',
      baseName: '青霜',
      prefixIndex: 0,
      prefixName: '赤霄',
      infixKind: 'guiyuan',
      infixName: '归元',
      infixValue: 8,
      suffixStat: 'str',
      suffixValue: 4,
      atk: 75,
      reforgeCount: 0,
    };
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stReforge, reg.contentHash));
    });
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_p3_jianlu_feng_bailian'));
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));
    advanceDialogueToChoices();
    expect(screen.getByTestId('dialogue-shortcut-forge').textContent).toBe('重铸本命神兵→');
    fireEvent.click(screen.getByTestId('header-leave-dialogue-btn'));

    const stCompare = cloneState(store.getState().committedState!);
    stCompare.activeDialogue = null;
    stCompare.player.pendingCustomWeapon = {
      ...stReforge.player.customWeapon,
      baseName: '寒月',
      atk: 90,
    };
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stCompare, reg.contentHash));
    });
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_p3_jianlu_feng_bailian'));
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));
    advanceDialogueToChoices();
    expect(screen.getByTestId('dialogue-shortcut-forge').textContent).toBe('比对出炉神兵→');
    fireEvent.click(screen.getByTestId('header-leave-dialogue-btn'));

    // 3) 阎九针 (bounty evil + shop_buy): badge ·赏, 2 dialogue shortcuts (暗榜 + 货架)
    const stYan = cloneState(store.getState().committedState!);
    stYan.activeDialogue = null;
    stYan.currentNodeId = 'central_crossroads';
    stYan.player.morals = -50;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stYan, reg.contentHash));
    });
    expect(screen.getByTestId('quick-npc-direct-npc_p2_yan_jiuzhen').textContent).toBe('阎九针·赏');
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_p2_yan_jiuzhen'));
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));
    advanceDialogueToChoices();
    expect(screen.getByTestId('dialogue-shortcut-bounty').textContent).toBe('查看【阎九针】暗榜→');
    expect(screen.getByTestId('dialogue-shortcut-shop_buy').textContent).toMatch(/查看【阎九针】货架/);
    fireEvent.click(screen.getByTestId('header-leave-dialogue-btn'));

    // 3b) 陈捕头 (righteous bounty): accept then mark completed -> shows 向【陈捕头】领取悬赏赏格 →
    const stChen = cloneState(store.getState().committedState!);
    stChen.activeDialogue = null;
    stChen.currentNodeId = 'anping_yamen';
    stChen.player.exp = 50000;
    stChen.player.morals = 180;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stChen, reg.contentHash));
    });
    expect(screen.getByTestId('quick-npc-direct-npc_anping_chen_butou').textContent).toBe('陈捕头·赏');
    act(() => {
      store.getState().dispatchCommand({ type: 'ACCEPT_BOUNTY', npcId: 'npc_anping_chen_butou' });
    });
    const stChenDone = cloneState(store.getState().committedState!);
    stChenDone.activeBounty = { ...stChenDone.activeBounty!, status: 'completed' };
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stChenDone, reg.contentHash));
    });
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_anping_chen_butou'));
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));
    advanceDialogueToChoices();
    expect(screen.getByTestId('dialogue-shortcut-bounty').textContent).toBe(
      '向【陈捕头】领取悬赏赏格→',
    );
    fireEvent.click(screen.getByTestId('header-leave-dialogue-btn'));

    // 3c) 桑飞虹 (teach + shop_buy): badge ·师 (师 > 商), 2 dialogue shortcuts
    const stSang = cloneState(store.getState().committedState!);
    stSang.activeDialogue = null;
    stSang.currentNodeId = 'huajian_pavilion';
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stSang, reg.contentHash));
    });
    const sangNodeNpc = reg.nodes.find((n) => n.npcs.includes('npc_p3_huajian_sang_feihong'))!;
    if (sangNodeNpc.id !== 'huajian_pavilion') {
      const stSangFix = cloneState(store.getState().committedState!);
      stSangFix.currentNodeId = sangNodeNpc.id;
      await act(async () => {
        await store.getState().importFromWxm1(adapter.exportWxm1Code(stSangFix, reg.contentHash));
      });
    }
    expect(screen.getByTestId('quick-npc-direct-npc_p3_huajian_sang_feihong').textContent).toBe('桑飞虹·师');
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_p3_huajian_sang_feihong'));
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));
    advanceDialogueToChoices();
    expect(screen.getByTestId('dialogue-service-bar').querySelectorAll('button')).toHaveLength(2);
    expect(screen.getByTestId('dialogue-shortcut-learn')).toBeInTheDocument();
    expect(screen.getByTestId('dialogue-shortcut-shop_buy')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('header-leave-dialogue-btn'));

    // 4) 钱掌柜 (pawn): badge ·当, dialogue shortcut 去【钱掌柜】处典当换银 →
    const stMarket = cloneState(store.getState().committedState!);
    stMarket.activeDialogue = null;
    stMarket.currentNodeId = 'anping_market';
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stMarket, reg.contentHash));
    });
    expect(screen.queryByTestId('quick-npcs-btn')).not.toBeInTheDocument();
    expect(screen.getByTestId('quick-npc-direct-npc_anping_zhang_tailor').textContent).toBe('张裁缝·商');
    expect(screen.getByTestId('quick-npc-direct-npc_anping_sun_butcher').textContent).toBe('孙二屠夫·商');
    expect(screen.getByTestId('quick-npc-direct-npc_anping_pawn_boss').textContent).toBe('钱掌柜·当');
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_anping_pawn_boss'));
    fireEvent.click(screen.getByTestId('npc-action-TALK_NPC'));
    advanceDialogueToChoices();
    expect(screen.getByTestId('dialogue-shortcut-shop_pawn').textContent).toBe('去【钱掌柜】处典当换银→');
    fireEvent.click(screen.getByTestId('header-leave-dialogue-btn'));

    // 5) Hostile NPC (疤面恶徒) gets ·敌, and when killed gets ·倒 (highest priority)
    const stNorth = cloneState(store.getState().committedState!);
    stNorth.activeDialogue = null;
    stNorth.currentNodeId = 'anping_north_road';
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stNorth, reg.contentHash));
    });
    expect(screen.getByTestId('quick-npc-direct-npc_evil_ruffian').textContent).toBe('疤面恶徒·敌');

    const stKilled = cloneState(store.getState().committedState!);
    stKilled.npcOverrides['npc_evil_ruffian'] = { killed: true };
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stKilled, reg.contentHash));
    });
    expect(screen.getByTestId('quick-npc-direct-npc_evil_ruffian').textContent).toBe('疤面恶徒·倒');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('renders 12-direction spatial compass with southeast/northwest, same-direction numbering 北1/北2, (回) tag, and zero folding', async () => {
    // Part A: Real world nodes including southeast (中原驿道) and northwest (海雾渡口)
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v101_compass_real_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '叶风',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10103,
    });

    const { unmount } = render(<App store={store} />);

    // 安平小院: only East band renders (no North/South/Aux bands), zero quick-exits-btn
    expect(screen.queryByTestId('compass-band-north')).not.toBeInTheDocument();
    expect(screen.queryByTestId('compass-band-south')).not.toBeInTheDocument();
    expect(screen.queryByTestId('compass-band-aux')).not.toBeInTheDocument();
    expect(screen.queryByTestId('quick-exits-btn')).not.toBeInTheDocument();
    expect(screen.getByTestId('quick-exit-anping_west').textContent).toBe('东·安平镇西街');

    // Move East -> 安平镇西街: N/W/E/S bands all visible, West carries (回) & data-back="true", zero ←
    fireEvent.click(screen.getByTestId('quick-exit-anping_west'));
    expect(screen.getByTestId('quick-exit-anping_north_road').textContent).toBe('北·北郊林道');
    const backHome = screen.getByTestId('quick-exit-anping_home');
    expect(backHome.textContent).toBe('西·安平小院(回)');
    expect(backHome.getAttribute('data-back')).toBe('true');
    expect(backHome.textContent).not.toContain('←');
    expect(screen.getByTestId('quick-exit-anping_wuguan').textContent).toBe('东·安平武馆');
    expect(screen.getByTestId('quick-exit-anping_market').textContent).toBe('南·青石集市');

    // 中原驿道: South + Southeast coexist in compass-band-south dual grid!
    const stCross = cloneState(store.getState().committedState!);
    stCross.currentNodeId = 'central_crossroads';
    stCross.previousNodeId = null;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stCross, reg.contentHash));
    });
    expect(screen.getByTestId('compass-band-south').className).toContain('compass-dual-grid');
    expect(screen.getByTestId('quick-exit-central_south_road').textContent).toBe('南·南疆驿道');
    expect(screen.getByTestId('quick-exit-xuanying_ferry').textContent).toBe('东南·海雾渡口');

    // Move Southeast -> 海雾渡口: Northwest exit carries 西北·中原驿道(回) in North band (is-left)!
    fireEvent.click(screen.getByTestId('quick-exit-xuanying_ferry'));
    expect(screen.getByTestId('compass-band-north').className).toContain('is-left');
    expect(screen.getByTestId('quick-exit-central_crossroads').textContent).toBe('西北·中原驿道(回)');
    expect(screen.getByTestId('quick-exit-xuanying_cliff').textContent).toBe('东·听潮石崖');

    unmount();
    store.getState().disposeTimers();
    await adapter.close();

    // Part B: Synthetic room with ALL 12 directions + 2 North exits (北1· / 北2·) -> 100% flat, 0 folding!
    const bundle = loadWorldBundle();
    const homeNode = bundle.nodes.find((n) => n.id === 'anping_home')!;
    homeNode.exits = [
      { dir: 'northwest', target: 'anping_north_road', label: '西北坡' },
      { dir: 'north', target: 'anping_west', label: '北道甲' },
      { dir: 'north', target: 'anping_wuguan', label: '北道乙' },
      { dir: 'northeast', target: 'anping_smithy', label: '东北坡' },
      { dir: 'west', target: 'anping_pharmacy', label: '西巷' },
      { dir: 'east', target: 'anping_inn', label: '东巷' },
      { dir: 'southwest', target: 'anping_market', label: '西南渡' },
      { dir: 'south', target: 'anping_east', label: '南门' },
      { dir: 'southeast', target: 'anping_yamen', label: '东南门' },
      { dir: 'enter', target: 'anping_academy', label: '石室' },
      { dir: 'out', target: 'anping_south_pond', label: '谷口' },
      { dir: 'up', target: 'central_crossroads', label: '阁楼' },
      { dir: 'down', target: 'xuanying_ferry', label: '密道' },
    ];
    const synthReg = createContentRegistry(bundle);
    const synthAdapter = new WebPlatformAdapter(`test_v101_compass_12dir_${Date.now()}`);
    const synthStore = createGameStore(synthAdapter, synthReg);
    await synthStore.getState().boot();
    await synthStore.getState().startNewGame({
      name: '全向侠',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10104,
    });
    syncPlayerDerivedCaps(synthStore.getState().committedState!, synthReg);

    render(<App store={synthStore} />);
    expect(screen.queryByTestId('quick-exits-btn')).not.toBeInTheDocument();
    expect(screen.getByTestId('quick-exit-anping_north_road').textContent).toBe('西北·西北坡');
    expect(screen.getByTestId('quick-exit-anping_west').textContent).toBe('北1·北道甲');
    expect(screen.getByTestId('quick-exit-anping_wuguan').textContent).toBe('北2·北道乙');
    expect(screen.getByTestId('quick-exit-anping_smithy').textContent).toBe('东北·东北坡');
    expect(screen.getByTestId('quick-exit-anping_pharmacy').textContent).toBe('西·西巷');
    expect(screen.getByTestId('quick-exit-anping_inn').textContent).toBe('东·东巷');
    expect(screen.getByTestId('quick-exit-anping_market').textContent).toBe('西南·西南渡');
    expect(screen.getByTestId('quick-exit-anping_east').textContent).toBe('南·南门');
    expect(screen.getByTestId('quick-exit-anping_yamen').textContent).toBe('东南·东南门');
    expect(screen.getByTestId('quick-exit-anping_academy').textContent).toBe('进·石室');
    expect(screen.getByTestId('quick-exit-anping_south_pond').textContent).toBe('出·谷口');
    expect(screen.getByTestId('quick-exit-central_crossroads').textContent).toBe('上·阁楼');
    expect(screen.getByTestId('quick-exit-xuanying_ferry').textContent).toBe('下·密道');

    synthStore.getState().disposeTimers();
    await synthAdapter.close();
  });

  it('deduplicates data-testid for multi-exit same-target rooms, always dispatches MOVE for physical exits, centers midDir in dual tri-band, and renders 返回·name for unmatched backLink', async () => {
    const bundle = loadWorldBundle();
    const homeNode = bundle.nodes.find((n) => n.id === 'anping_home')!;
    homeNode.exits = [
      { dir: 'northwest', target: 'anping_north_road', label: '西北坡' },
      { dir: 'north', target: 'anping_west', label: '正北门' },
      { dir: 'east', target: 'anping_west', label: '东偏门' },
    ];
    const reg = createContentRegistry(bundle);
    const adapter = new WebPlatformAdapter(`test_v101_multi_exit_target_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '双门侠',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10106,
    });

    // Set previousNodeId = anping_west so both exits point to backTargetId
    const st = cloneState(store.getState().committedState!);
    st.previousNodeId = 'anping_west';
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    const dispatchSpy = vi.spyOn(store.getState(), 'dispatchCommand');

    const { unmount } = render(<App store={store} />);

    // Dual tri-band with northwest + north keeps north slot centered (not pushed to far right)
    const northBand = screen.getByTestId('compass-band-north');
    expect(northBand.className).toContain('compass-dual-grid');
    expect(northBand.querySelector('.compass-slot-right.is-center')).not.toBeNull();

    // Unique data-testid for both exits pointing to anping_west; only the first gets (回) & data-back="true"
    const primaryExit = screen.getByTestId('quick-exit-anping_west');
    const secondaryExit = screen.getByTestId('quick-exit-anping_west-east-0');
    expect(primaryExit.textContent).toBe('北·正北门(回)');
    expect(primaryExit.getAttribute('data-back')).toBe('true');
    expect(secondaryExit.textContent).toBe('东·东偏门');
    expect(secondaryExit.getAttribute('data-back')).toBeNull();

    // Clicking physical back-marked exit dispatches MOVE (with dir: 'north'), NOT GO_BACK
    fireEvent.click(primaryExit);
    expect(dispatchSpy).toHaveBeenCalledWith(
      { type: 'MOVE', targetNodeId: 'anping_west', dir: 'north' },
      undefined,
    );

    // Return to anping_home with previousNodeId = anping_west and click secondary east exit -> MOVE dir: 'east'
    dispatchSpy.mockClear();
    const stBack = cloneState(store.getState().committedState!);
    stBack.currentNodeId = 'anping_home';
    stBack.previousNodeId = 'anping_west';
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stBack, reg.contentHash));
    });
    fireEvent.click(screen.getByTestId('quick-exit-anping_west-east-0'));
    expect(dispatchSpy).toHaveBeenCalledWith(
      { type: 'MOVE', targetNodeId: 'anping_west', dir: 'east' },
      undefined,
    );

    // Unmatched previousNodeId (e.g. after fly/one-way): renders 返回·青石集市 (no duplicate (回)) and dispatches GO_BACK
    dispatchSpy.mockClear();
    const stUnmatched = cloneState(store.getState().committedState!);
    stUnmatched.currentNodeId = 'anping_home';
    stUnmatched.previousNodeId = 'anping_market';
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(stUnmatched, reg.contentHash));
    });
    const unmatchedBtn = screen.getByTestId('quick-exit-anping_market');
    expect(unmatchedBtn.textContent).toBe('返回·青石集市');
    expect(unmatchedBtn.textContent).not.toContain('(回)');
    expect(unmatchedBtn.getAttribute('data-back')).toBe('true');
    fireEvent.click(unmatchedBtn);
    expect(dispatchSpy).toHaveBeenCalledWith({ type: 'GO_BACK' }, undefined);

    unmount();
    store.getState().disposeTimers();
    await adapter.close();
  });

  it('pins version & update check card at the top of 更多 hub with plain-language menus and collapsible preferences', async () => {
    const reg = loadWuxiaWorldRegistryForTest();
    const adapter = new WebPlatformAdapter(`test_v101_more_hub_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '顾行',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10105,
    });

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('tab-more'));

    const moreSheet = screen.getByTestId('overlay-sheet-more');
    const moreVersionCard = screen.getByTestId('more-version-card');
    const firstMenu = screen.getByTestId('more-open-character');
    // Version card appears BEFORE menu items right at the top of 更多
    expect(moreVersionCard.compareDocumentPosition(firstMenu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('app-version-text').textContent).toMatch(/^v\d+\.\d+\.\d+/);
    expect(screen.getByTestId('check-update-btn')).toHaveTextContent('检查更新');

    // 5 plain-language menu items
    expect(screen.getByTestId('more-open-character').textContent).toContain('人物属性');
    expect(screen.getByTestId('more-open-map').textContent).toContain('地图与轻功');
    expect(screen.getByTestId('more-open-journal').textContent).toContain('任务与记录');
    expect(screen.getByTestId('more-open-help').textContent).toContain('玩法指南');
    expect(screen.getByTestId('more-open-settings').textContent).toContain('存档与备份');

    // 3 common settings in plain language; advanced preferences collapsed by default
    expect(moreSheet.textContent).toContain('常用设置');
    expect(screen.getByTestId('pref-theme-cycle').textContent).toContain('配色');
    expect(screen.getByTestId('pref-fontsize-cycle').textContent).toContain('字号');
    expect(screen.getByTestId('pref-speed-cycle').textContent).toContain('战斗速度');
    expect(moreSheet.textContent).not.toContain('重游地点');
    expect(moreSheet.textContent).not.toContain('熟路简景');

    const toggleAdv = screen.getByTestId('toggle-advanced-prefs-btn');
    expect(toggleAdv).toHaveTextContent('更多偏好（一般不用改）');
    fireEvent.click(toggleAdv);
    expect(toggleAdv).toHaveTextContent('收起更多偏好');
    expect(moreSheet.textContent).toContain('重游地点');
    expect(moreSheet.textContent).toContain('打斗方式');
    expect(moreSheet.textContent).toContain('战中用药');
    expect(moreSheet.textContent).toContain('成长速度');
    expect(moreSheet.textContent).toContain('文字淡入');
    expect(moreSheet.textContent).toContain('单手习惯');
    expect(moreSheet.textContent).toContain('手动输命令');
    expect(moreSheet.textContent).not.toContain('熟路简景');

    // Check 玩法指南 mentions compass & (回)
    fireEvent.click(screen.getByTestId('more-open-help'));
    const helpSheet = screen.getByTestId('overlay-sheet-help');
    expect(helpSheet.textContent).toContain('东西南北方向罗盘');
    expect(helpSheet.textContent).toContain('(回)');

    // Check 存档与备份 retains settings-version-card with unique check-update-btn
    fireEvent.click(screen.getByTestId('back-to-more-btn'));
    fireEvent.click(screen.getByTestId('more-open-settings'));
    expect(screen.queryByTestId('more-version-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('settings-version-card')).toBeInTheDocument();
    expect(screen.getAllByTestId('check-update-btn')).toHaveLength(1);

    store.getState().disposeTimers();
    await adapter.close();
  });
});
