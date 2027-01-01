import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { cloneState, createNewGame, MAX_WXM1_LENGTH, step, type TextBlock } from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App.js';
import {
  DEFAULT_UI_PREFERENCES,
  FutureVersionProtectedError,
  WebPlatformAdapter,
} from '../src/platform/storage.js';
import { createGameStore } from '../src/store/gameStore.js';
import { PureTextScrollStage } from '../src/ui/PureTextScrollStage.js';

describe('WebPlatformAdapter atomic dual-store IndexedDB & WXM1 round-trip', () => {
  it('rotates verified save to slots_bak atomically and auto-recovers when primary slot SHA-256 is corrupted', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_idb_atomic_${Date.now()}`);

    const stateV1 = createNewGame(
      { name: '初版侠客', gender: 1, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 101 },
      reg,
    );
    const stateV2 = step(
      stateV1,
      { type: 'MOVE', targetNodeId: 'anping_inn', dir: 'east' },
      reg,
    ).nextState;

    // 1st save writes primary (anping_west)
    await adapter.saveSlot('slot_1', stateV1, { contentHash: reg.contentHash });
    // 2nd save atomically rotates stateV1 into slots_bak and writes stateV2 (anping_inn) into slots
    const rawV2 = await adapter.saveSlot('slot_1', stateV2, { contentHash: reg.contentHash });

    const cleanLoad = await adapter.loadSlot('slot_1');
    expect(cleanLoad.status).toBe('ok');
    if (cleanLoad.status === 'ok') {
      expect(cleanLoad.recoveredFromBackup).toBe(false);
      expect(cleanLoad.envelope.state.currentNodeId).toBe('anping_inn');
    }

    // Corrupt primary slot payload (tamper gold without updating checksum_sha256)
    const tampered = rawV2.replace('"currentNodeId":"anping_inn"', '"currentNodeId":"broken_node"');
    await adapter.writeRawSlotForTesting('slot_1', tampered, 'primary');

    // loadSlot MUST detect checksum mismatch and automatically fall back to slots_bak (stateV1)!
    const recoveredLoad = await adapter.loadSlot('slot_1');
    expect(recoveredLoad.status).toBe('ok');
    if (recoveredLoad.status === 'ok') {
      expect(recoveredLoad.recoveredFromBackup).toBe(true);
      expect(recoveredLoad.envelope.state.currentNodeId).toBe('anping_west');
      expect(recoveredLoad.envelope.state.player.name).toBe('初版侠客');
    }

    await adapter.close();
  });

  it('protects future schema_version > 1 slots from accidental overwrite', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_idb_future_${Date.now()}`);
    const state = createNewGame(
      { name: '陆沉', gender: 1, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 102 },
      reg,
    );

    const futureJson = JSON.stringify({
      schema_version: 99,
      engine_version: '9.0.0',
      slot_id: 'slot_2',
      state: {},
    });
    await adapter.writeRawSlotForTesting('slot_2', futureJson, 'primary');

    await expect(
      adapter.saveSlot('slot_2', state, { contentHash: reg.contentHash }),
    ).rejects.toBeInstanceOf(FutureVersionProtectedError);

    const summaries = await adapter.listSlots(reg);
    const slot2 = summaries.find((s) => s.slotId === 'slot_2');
    expect(slot2?.status).toBe('future_locked');

    await adapter.close();
  });

  it('exports WXM1 save code <= 3000 chars, restores full state, and rejects 1-char tampered code', () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_wxm1_${Date.now()}`);

    let state = createNewGame(
      { name: '林朔', gender: 2, innate: { str: 16, agi: 22, int: 22, bon: 20 }, seed: 303 },
      reg,
    );
    state = step(state, { type: 'MOVE', targetNodeId: 'anping_inn', dir: 'east' }, reg).nextState;
    state = step(
      state,
      { type: 'INSPECT_SCENE_OBJECT', actionId: 'open_inn_wooden_chest' },
      reg,
    ).nextState;

    const code = adapter.exportWxm1Code(state, reg.contentHash);
    expect(code.startsWith('WXM1.')).toBe(true);
    expect(code.length).toBeLessThanOrEqual(MAX_WXM1_LENGTH);

    const decoded = adapter.importWxm1Code(code);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.envelope.state.player.name).toBe('林朔');
      expect(decoded.envelope.state.currentNodeId).toBe('anping_inn');
      expect(decoded.envelope.state.player.gold).toBe(state.player.gold);
    }

    // Flip last hex character of CRC32 checksum -> must reject
    const lastChar = code.endsWith('a') ? 'b' : 'a';
    const corrupted = `${code.slice(0, -1)}${lastChar}`;
    const badRes = adapter.importWxm1Code(corrupted);
    expect(badRes.ok).toBe(false);
  });
});

describe('Occam Razor minimalist shell, progressive disclosure, and zero-graphics integration', () => {
  it('enforces progressive disclosure at start, 4-tab pure-text nav, theme/21px font decoupling, and 0 graphic tags', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_shell_ui_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const { container } = render(<App store={store} />);

    // Character creation screen starts clean with 0 graphic elements and zero bracket noise
    const startBtn = await screen.findByTestId('start-game-btn');
    expect(startBtn).toHaveTextContent('踏入江湖');
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);

    // Start game via UI button
    fireEvent.click(startBtn);
    const stage = await screen.findByTestId('pure-text-scroll-stage');
    const header = screen.getByTestId('pure-text-status-header');
    const tabNav = screen.getByTestId('bottom-tab-nav');

    // Progressive disclosure: full-HP explore header uses pure prose 气血充盈, maxfp === 0 MUST NOT render 内0/0; scroll stage MUST NOT repeat 此处人物 / 去向
    expect(header.textContent).toContain('安平镇西街');
    expect(header.textContent).toContain('气血充盈');
    expect(header.textContent).toContain('实战经验');
    expect(header.textContent).not.toContain('内0/0');
    expect(header.textContent).not.toContain('内 0/0');
    expect(stage.textContent).not.toContain('此处人物：');
    expect(stage.textContent).not.toContain('去向：');

    // Bottom nav strictly 5 pure-text items without brackets: 江湖 · 人物 · 武学 · 行囊 · 更多
    const tabBtns = Array.from(tabNav.querySelectorAll('button'));
    expect(tabBtns.map((b) => b.textContent)).toEqual(['江湖', '人物', '武学', '行囊', '更多']);

    // Top-left location opens Map directly; bottom 人物 tab opens Character directly
    fireEvent.click(screen.getByTestId('header-location-line'));
    expect(await screen.findByTestId('overlay-sheet-map')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('tab-character'));
    const charSheet = await screen.findByTestId('overlay-sheet-character');
    expect(charSheet.textContent).not.toContain('健康满限');
    expect(charSheet.textContent).not.toContain('内力 0');
    expect(screen.queryByTestId('fifty-realms-directory')).not.toBeInTheDocument();

    // Inventory hides empty keyCollectibles & overflowStash sections when 0
    fireEvent.click(screen.getByTestId('tab-inventory'));
    const invSheet = await screen.findByTestId('overlay-sheet-inventory');
    expect(invSheet.textContent).not.toContain('（空）');
    expect(screen.queryByTestId('inv-keys-section')).not.toBeInTheDocument();
    expect(screen.queryByTestId('inv-overflow-section')).not.toBeInTheDocument();

    // Open 更多 hub and switch theme + body font size to 21px via segmented controls
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(await screen.findByTestId('pref-theme-night'));
    expect(store.getState().prefs.theme).toBe('night');
    expect(document.documentElement.getAttribute('data-theme')).toBe('night');

    fireEvent.click(screen.getByTestId('pref-theme-terminal'));
    expect(store.getState().prefs.theme).toBe('terminal');
    expect(document.documentElement.getAttribute('data-theme')).toBe('terminal');

    fireEvent.click(screen.getByTestId('pref-fontsize-21'));
    expect(store.getState().prefs.fontSizeBody).toBe(21);

    // Close overlay and verify scroll stage receives --font-size-body: 21px while header stays decoupled
    fireEvent.click(screen.getByTestId('close-overlay-btn'));
    expect(screen.getByTestId('pure-text-scroll-stage').getAttribute('style')).toContain(
      '--font-size-body: 21px',
    );
    expect(screen.getByTestId('pure-text-status-header').getAttribute('style') ?? '').not.toContain(
      '--font-size-body',
    );

    // Open 14-column AsciiGridBox map overlay via 更多 -> 舆图 and verify 0 graphics everywhere
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(await screen.findByTestId('more-open-map'));
    const mapGrid = await screen.findByTestId('overlay-ascii-grid-box');
    expect(mapGrid).toBeInTheDocument();
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[M0-UX-D-01 / E-01 / E-03] restores inline inspectables via revisit 环顾 link, guards empty brief_desc, and gates zero-force injured skills sheet', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_revisit_look_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '陆沉',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261228,
    });

    // Make hero thirsty & internally injured with 0 force skills
    const thirstyInjured = cloneState(store.getState().committedState!);
    thirstyInjured.player.water = 40;
    thirstyInjured.player.maxhp = 80;
    thirstyInjured.player.hp = 80;
    await store
      .getState()
      .importFromWxm1(adapter.exportWxm1Code(thirstyInjured, reg.contentHash));

    const { unmount } = render(<App store={store} />);

    // First visit full view has 0 extra 环顾 link
    expect(screen.queryByText('环顾')).not.toBeInTheDocument();

    // Zero-force injured hero opening 武学 sheet MUST NOT see unavailable 盘膝打坐 / 闭关修行
    fireEvent.click(screen.getByTestId('tab-skills'));
    expect(screen.queryByText('盘膝打坐')).not.toBeInTheDocument();
    expect(screen.queryByText('闭关修行')).not.toBeInTheDocument();
    expect(screen.getByText(/身负内伤/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('close-overlay-btn'));

    // Move East to 悦来客栈, then GO_BACK to 安平镇西街 (default briefMode = first_full_revisit_brief)
    fireEvent.click(screen.getByTestId('quick-exit-anping_inn'));
    const backExit = screen.getByTestId('quick-exit-anping_west');
    expect(backExit.getAttribute('data-back')).toBe('true');
    expect(backExit.textContent).toContain('(回)');
    expect(backExit.textContent).not.toContain('←');
    fireEvent.click(backExit);

    // Historical 老水井 is disabled, and latest brief room_header exposes active Voronoi 环顾 link
    const revisitLook = screen.getByText('环顾');
    expect(revisitLook.getAttribute('data-voronoi-target')).toBe('true');

    // Tap 环顾 -> dispatches LOOK, re-exposes active 老水井 -> tap 老水井 to record well rumor (v0.1.2 pure flavor + add_rumor)!
    act(() => {
      fireEvent.click(revisitLook);
    });
    const activeWells = screen
      .getAllByText('老水井')
      .filter((el) => el.getAttribute('data-voronoi-target') === 'true');
    expect(activeWells).toHaveLength(1);
    act(() => {
      fireEvent.click(activeWells[0]!);
    });
    expect(store.getState().committedState!.rumors.some((r) => r.id === 'rumor_anping_well')).toBe(
      true,
    );
    unmount();

    // Empty brief_desc node fallback: MUST NOT render 0-char blank room_header
    const noBriefBlock: TextBlock = {
      id: 'b_no_brief',
      seq: 10,
      kind: 'room_header',
      spans: [
        { kind: 'emphasis', text: '【荒村古渡】' },
        { kind: 'plain', text: '· 见：0人 · 去向：1处' },
      ],
    };
    render(
      <PureTextScrollStage
        blocks={[noBriefBlock]}
        beatProgress={{}}
        isReviewing={false}
        isPlayingBeats={false}
        isCombatDisplayActive={false}
        committedState={store.getState().committedState}
        registry={reg}
        prefs={DEFAULT_UI_PREFERENCES}
        onSetReviewing={() => {}}
        onDispatchCommand={() => {}}
        onFastForwardBeats={() => {}}
      />,
    );
    expect(screen.getByText(/行至荒村古渡/)).toBeInTheDocument();
    expect(screen.getByText('环顾').getAttribute('data-voronoi-target')).toBe('true');

    store.getState().disposeTimers();
    await adapter.close();
  });
});
