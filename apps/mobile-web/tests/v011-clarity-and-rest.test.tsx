import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { cloneState, syncPlayerDerivedCaps } from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import { createGameStore } from '../src/store/gameStore.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('v0.1.1 Clarity, Two-Row Versus Banner, Single-Frame Focus, Replay Isolation & 5-Command Rest Drawer', () => {
  it('renders high-contrast exploration HP capsule (critical <40%, [内伤], >=10000 cur/max) and opens [休整] drawer from top-right hotspot', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_v011_header_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '陆沉',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261229,
    });

    // Inject critical HP (<20%) + internal injury (18/96, fullHp 100)
    const crit = cloneState(store.getState().committedState!);
    crit.player.maxhp = 96;
    crit.player.hp = 18;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(crit, reg.contentHash));

    render(<App store={store} />);

    // 3 buttons in dual-row exploration header (top-left map, top-right rest, row-2 live resources -> character)
    const header = screen.getByTestId('pure-text-status-header');
    expect(header.querySelectorAll('button')).toHaveLength(3);
    expect(screen.getByTestId('explore-hp-crit-badge').textContent).toMatch(/^\S+$/);
    expect(screen.getByTestId('explore-hp-crit-badge').textContent).not.toContain('[危急]');
    expect(screen.getByTestId('explore-internal-injury-tag')).toHaveTextContent('内伤');
    expect(screen.getByTestId('explore-internal-injury-tag').textContent).not.toContain('[');

    // Tap right HP capsule -> opens [休整] drawer directly
    fireEvent.click(screen.getByTestId('header-resource-line'));
    expect(screen.getByTestId('quick-cultivate-drawer')).toBeInTheDocument();

    // MEMO-02: lateGame has maxhp: 14200 < fullHp: 14400 (98.6% -> .hp-num.span-parry + pure-text 内伤, NOT 气血充盈), while rest drawer shows exact 14200/14200 & 全盛 14400
    const lateGame = cloneState(store.getState().committedState!);
    lateGame.player.age = 29;
    lateGame.player.maxfp = 56000;
    lateGame.player.fp = 45000;
    syncPlayerDerivedCaps(lateGame, reg);
    lateGame.player.fullHp = 15000;
    lateGame.player.maxhp = 14200;
    lateGame.player.hp = 14200;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(lateGame, reg.contentHash));
    });
    const lateHpBtn = screen.getByTestId('header-resource-line');
    expect(lateHpBtn.querySelector('.hp-num.span-parry')).not.toBeNull();
    expect(lateHpBtn.textContent).not.toContain('气血充盈');
    expect(lateHpBtn.textContent).toContain('内伤');
    expect(lateHpBtn.textContent).not.toContain('[');
    fireEvent.click(lateHpBtn);
    const lateRest = screen.getByTestId('quick-cultivate-drawer');
    expect(lateRest.textContent).toContain('气血 14200/14200');
    expect(lateRest.textContent).toContain('全盛 14400');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('enforces v0.1.2 minimalist 2-3 row [休整] drawer (AUTO_RECOVER, 0-pot MEDITATE_FP, inn rest), strict equippedSkills.force gate, and continuous Zhoutian visibilitychange settlement', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_v011_rest_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '陆沉',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261229,
    });

    // Default batchGranularity is 'until_stop' (一键学满)
    expect(store.getState().batchGranularity).toBe('until_stop');

    // Case A: On 安平镇西街 (no rest_spot), unequipped sect force, severe internal injury (<33%) + missing outer HP
    const st1 = cloneState(store.getState().committedState!);
    st1.player.skills['basic_force'] = { level: 20, progress: 0 };
    st1.player.skills['skill_guiyuan_force'] = { level: 12, progress: 0 };
    st1.player.equippedSkills.force = null; // NOT equipped yet!
    st1.player.maxfp = 40;
    st1.player.fp = 30;
    syncPlayerDerivedCaps(st1, reg);
    st1.player.maxhp = 30; // < 33% of ~110 fullHp -> critical internal injury
    st1.player.hp = 15;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st1, reg.contentHash));

    render(<App store={store} />);

    // Bottom button is named 休整·伤
    const restBtn = screen.getByTestId('quick-cultivate-btn');
    expect(restBtn).toHaveTextContent('休整·伤');
    fireEvent.click(restBtn);

    const drawer = screen.getByTestId('quick-cultivate-drawer');
    expect(drawer).toBeInTheDocument();

    // 1) 一键恢复 enabled even without equipped sect force when fp > 0 and hp < maxhp
    const autoRecoverBtn = screen.getByTestId('quick-auto-recover-btn');
    expect(autoRecoverBtn).not.toBeDisabled();
    expect(autoRecoverBtn.textContent).toContain('一键恢复');

    // 2) 打坐修内 is always visible (disabled with clear guidance when sect force is unequipped); legacy 闭关 MUST NOT exist
    const unequippedMeditateBtn = screen.getByTestId('quick-meditate-fp-btn');
    expect(unequippedMeditateBtn).toBeDisabled();
    expect(unequippedMeditateBtn.textContent).toContain('打坐修内');
    expect(unequippedMeditateBtn.textContent).toContain('归元吐纳功');
    expect(screen.queryByTestId('quick-offline-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('offline-seclusion-bar')).not.toBeInTheDocument();

    // 3) 歇息 MUST NOT appear on 安平镇西街 (no rest_spot, AUD-07)
    expect(screen.queryByTestId('quick-rest-inn-btn')).not.toBeInTheDocument();

    // 4) Real-time idle rate note shows dual rates & unlimited duration
    const rateNote = screen.getByTestId('rest-idle-rate-note');
    expect(rateNote.textContent).toContain('自动增长：实战经验 +');
    expect(rateNote.textContent).toContain('潜能 +');
    expect(rateNote.textContent).toContain('离线不限时');

    // Click 一键调息 -> inhales outer HP immediately (15 -> 29)!
    fireEvent.click(autoRecoverBtn);
    expect(store.getState().committedState!.player.hp).toBe(29);

    // Case B: Equip 归元吐纳功 & move to 悦来客栈 (rest_spot: 'inn')
    act(() => {
      store.getState().dispatchCommand({
        type: 'EQUIP_SKILL',
        slot: 'force',
        skillId: 'skill_guiyuan_force',
      });
      store.getState().dispatchCommand({
        type: 'MOVE',
        targetNodeId: 'anping_inn',
        dir: 'east',
      });
      store.getState().toggleQuickDrawer({ kind: 'cultivate' });
    });

    // Injured -> 打坐修内 stays safely disabled (never silently switches to potential-burning 潜能修内!); 客栈休息 visible & enabled
    const injuredMeditateBtn = screen.getByTestId('quick-meditate-fp-btn');
    expect(injuredMeditateBtn).toBeDisabled();
    expect(injuredMeditateBtn.textContent).toContain('打坐修内');
    expect(injuredMeditateBtn.textContent).not.toContain('潜能修内');
    expect(injuredMeditateBtn.textContent).toContain('内伤');
    expect(screen.getByTestId('quick-rest-inn-btn')).not.toBeDisabled();
    expect(screen.getByTestId('quick-rest-inn-btn').textContent).toContain('客栈休息');
    expect(screen.getByTestId('rest-idle-rate-note').textContent).toContain('归元吐纳功');

    // Click 客栈休息 -> restores fullHp & inner injury at inn!
    fireEvent.click(screen.getByTestId('quick-rest-inn-btn'));
    const afterRest = store.getState().committedState!;
    expect(afterRest.player.maxhp).toBe(afterRest.player.fullHp);
    expect(afterRest.player.hp).toBe(afterRest.player.fullHp);

    // Now uninjured in safe zone -> rest drawer stays open in place for seamless 打坐修内 (0 potential, 1-tap full breakthrough to fullFp!)
    const prevPot = afterRest.player.potential;
    expect(screen.getByTestId('quick-cultivate-drawer')).toBeInTheDocument();
    expect(screen.getByTestId('quick-meditate-fp-btn').textContent).toContain('打坐修内');
    fireEvent.click(screen.getByTestId('quick-meditate-fp-btn'));
    const afterMeditate = store.getState().committedState!;
    expect(afterMeditate.player.maxfp).toBeGreaterThan(afterRest.player.maxfp);
    expect(afterMeditate.player.potential).toBe(prevPot);

    // Verify visibilitychange -> 'visible' seamlessly settles continuous Zhoutian elapsed wall time
    const potBeforeReturn = afterMeditate.player.potential;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3_600_000);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    nowSpy.mockRestore();
    expect(store.getState().committedState!.player.potential).toBeGreaterThan(potBeforeReturn);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('focuses combat stage on latest 1 round, isolates read-only [回放(N)] without More-escape or WXM1 bloat, and retains post-combat spoils until next move', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_v011_combat_replay_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '陆沉',
      gender: 0,
      innate: { str: 24, agi: 24, int: 16, bon: 16 },
      seed: 20261229,
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    // Move to 北郊林道 and spar 疤面恶徒
    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_north_road';
    st.player.skills['basic_unarmed'] = { level: 12, progress: 0 };
    syncPlayerDerivedCaps(st, reg);
    const wxmBefore = adapter.exportWxm1Code(st, reg.contentHash);
    await store.getState().importFromWxm1(wxmBefore);
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    render(<App store={store} />);

    act(() => {
      store.getState().dispatchCommand({
        type: 'START_COMBAT',
        npcId: 'npc_evil_ruffian',
        mode: 'spar',
      });
    });

    // Pinned 2-row versus banner is in header, NOT in bottom deck
    const header = screen.getByTestId('pure-text-status-header');
    expect(header.contains(screen.getByTestId('combat-self-line'))).toBe(true);
    expect(header.contains(screen.getByTestId('combat-enemy-line'))).toBe(true);

    // Play Round 1
    act(() => {
      store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
    });
    const stage = screen.getByTestId('pure-text-scroll-stage');
    expect(stage.textContent).toContain('── 第 1 合');

    // Play Round 2 (if still active) -> Round 1 MUST be replaced on main stage, while [回放(2)] keeps both!
    if (store.getState().committedState?.activeCombat) {
      act(() => {
        store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
      });
      if (store.getState().committedState?.activeCombat) {
        expect(stage.textContent).toContain('── 第 2 合');
        expect(stage.textContent).not.toContain('── 第 1 合');
        expect(screen.getByTestId('combat-replay-btn')).toHaveTextContent('回放(2)');

        // Open [回放(2)] during active combat -> strictly isolated!
        fireEvent.click(screen.getByTestId('combat-replay-btn'));
        expect(screen.getByTestId('overlay-sheet-replay')).toBeInTheDocument();
        expect(screen.queryByTestId('back-to-more-btn')).not.toBeInTheDocument();
        expect(screen.queryByTestId('bottom-tab-nav')).not.toBeInTheDocument();
        expect(screen.getByTestId('close-overlay-btn')).toHaveTextContent('返回战局');
        expect(screen.getByTestId('replay-round-1')).toBeInTheDocument();
        expect(screen.getByTestId('replay-round-2')).toBeInTheDocument();

        // Close replay back to battle
        fireEvent.click(screen.getByTestId('close-overlay-btn'));
        expect(screen.queryByTestId('overlay-sheet-replay')).not.toBeInTheDocument();
      }
    }

    // Finish spar battle
    let guard = 0;
    while (store.getState().committedState?.activeCombat && guard < 30) {
      guard += 1;
      act(() => {
        store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
      });
    }
    expect(store.getState().committedState?.activeCombat).toBeNull();

    // Post-combat spoils guard: stage retains [北郊林道 room header + spar settlement + 回放本战(N合)]!
    expect(stage.textContent).toMatch(/点到为止/);
    const inlineReplayBtn = screen.getByTestId('post-combat-inline-replay-btn');
    expect(inlineReplayBtn.textContent).toMatch(/回放本战（\d+合）/);

    // WXM1 export size does NOT contain combatReplays bloat
    const wxmAfter = store.getState().exportCurrentWxm1()!;
    expect(wxmAfter).not.toContain('battle_');
    expect(wxmAfter.length).toBeLessThan(wxmBefore.length + 180);

    // Clicking inline replay opens replay sheet in exploration mode
    fireEvent.click(inlineReplayBtn);
    expect(screen.getByTestId('overlay-sheet-replay')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('close-overlay-btn'));

    // Next cross-room move clears post-combat spoils & inline replay button cleanly
    act(() => {
      store.getState().dispatchCommand({
        type: 'MOVE',
        targetNodeId: 'anping_west',
        dir: 'south',
      });
    });
    expect(screen.queryByTestId('post-combat-inline-replay-btn')).not.toBeInTheDocument();
    expect(stage.textContent).not.toMatch(/点到为止/);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('V11-W2-D-01: loading save/WXM1 with active offlineSession keeps single room_header pinned at blocks[0] across subsequent in-place actions', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_v011_offline_load_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '陆沉',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261229,
    });

    const st = cloneState(store.getState().committedState!);
    st.player.skills['basic_force'] = { level: 10, progress: 0 };
    st.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    st.player.equippedSkills.force = 'skill_guiyuan_force';
    syncPlayerDerivedCaps(st, reg);
    st.offlineSession = {
      kind: 'meditate_fp',
      startedAtUnixMs: Date.now() - 185_000,
    };

    const wxmWithOffline = adapter.exportWxm1Code(st, reg.contentHash);
    const importRes = await store.getState().importFromWxm1(wxmWithOffline);
    expect(importRes.ok).toBe(true);

    // Immediately after load: blocks[0] MUST be room_header, followed by migrated idle settlement (and offlineSession cleared!)
    const afterLoad = store.getState().blocks;
    expect(store.getState().committedState!.offlineSession).toBeNull();
    expect(afterLoad[0]?.kind).toBe('room_header');
    expect(afterLoad.filter((b) => b.kind === 'room_header')).toHaveLength(1);
    expect(afterLoad.slice(1).some((b) => b.spans.some((sp) => sp.text.includes('挂机收益（3分）')))).toBe(true);

    // Subsequent in-place action (RECOVER_HP) MUST preserve single room_header and NOT drop settlement!
    store.getState().dispatchCommand({ type: 'RECOVER_HP' });
    const afterAction = store.getState().blocks;
    expect(afterAction[0]?.kind).toBe('room_header');
    expect(afterAction.filter((b) => b.kind === 'room_header')).toHaveLength(1);
    expect(afterAction.slice(1).some((b) => b.spans.some((sp) => sp.text.includes('挂机收益（3分）')))).toBe(true);

    store.getState().disposeTimers();
    await adapter.close();
  });
});
