import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { cloneState, createNewGame, serializeSaveEnvelope, syncPlayerDerivedCaps, type GameState } from '@wuxia/engine';
import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import {
  DEFAULT_UI_PREFERENCES,
  FutureVersionProtectedError,
  WebPlatformAdapter,
  type SaveSlotId,
} from '../src/platform/storage.js';
import { createGameStore } from '../src/store/gameStore.js';
import { CharacterCreateView } from '../src/ui/CharacterCreateView.js';

const WUXIA_WORLD_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/wuxia-world.bundle.json',
);

function loadRegistry(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(WUXIA_WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(raw);
}

async function importState(
  store: ReturnType<typeof createGameStore>,
  adapter: WebPlatformAdapter,
  reg: ContentRegistry,
  st: GameState,
) {
  syncPlayerDerivedCaps(st, reg);
  st.player.maxhp = st.player.fullHp;
  st.player.hp = st.player.maxhp;
  await act(async () => {
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('v1.0.6 Wave 2: R1~R6 Entry Slots, Multi-Character Isolation, Special Guidance & Progress Wording', () => {
  it('R1 + R2 + R3: shows combat 内 0/0 only when specials exist, removes 内需, supports clickable aria-disabled guidance with 0 IDB writes + exits isReviewing, and shows plain 武功进度', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v106_r123_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '青衫客',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10601,
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    // Setup exact screenshot-2 scenario: 清风剑法(15级) + 长剑 + maxfp=0/fp=0 -> 1 special 流云疾刺 (内力0/20)
    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 800;
    st.player.maxfp = 0;
    st.player.fp = 0;
    st.player.skills['basic_sword'] = { level: 20, progress: 0 };
    st.player.skills['skill_qingfeng_sword'] = { level: 15, progress: 0 };
    st.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    st.player.equippedSkills.parry = 'skill_qingfeng_sword';
    st.inventory = [{ itemId: 'item_long_sword', quantity: 1 }];
    st.player.equippedGear.weapon = 'item_long_sword';
    await importState(store, adapter, reg, st);

    render(<App store={store} />);

    // Exploration mode with 0 fp MUST still hide 内 0/0 (viewport-smoke invariant)
    expect(screen.getByTestId('pure-text-status-header').textContent).not.toContain('内 0/0');

    // Start spar combat -> header shows pure-prose 尚未修内 + fp bar, single special button keeps 内力0/20 (zero 内需), aria-disabled="true" (not disabled)
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });

    expect(screen.getByTestId('combat-self-line').textContent).toContain('尚未修内');
    expect(screen.getByTestId('combat-self-line').textContent).not.toContain('内力 0/0');
    expect(screen.getByTestId('combat-self-fp-text')).toHaveTextContent('内力 尚未修内');
    expect(screen.getByTestId('combat-self-line').querySelectorAll('.vs-bar, .vs-fill, .vs-cap')).toHaveLength(0);
    const row = screen.getByTestId('combat-specials-row');
    expect(row.className).toContain('is-single');
    const spBtn = screen.getByTestId('combat-special-item-act_liuyun_jici');
    expect(spBtn).toHaveAttribute('aria-disabled', 'true');
    expect(spBtn).not.toBeDisabled();
    expect(spBtn.textContent).toContain('内力0/20');
    expect(spBtn.textContent).not.toContain('内需');

    // Right-click on disabled special still opens combat-help-drawer with top how-to guide
    const ctxEv = createEvent.contextMenu(spBtn);
    fireEvent(spBtn, ctxEv);
    expect(ctxEv.defaultPrevented).toBe(true);
    const howto = screen.getByTestId('combat-help-special-howto');
    expect(howto.textContent).toContain('打坐修内');
    expect(howto.textContent).toContain('点虚线招可看缺项');

    // Put user into isReviewing=true, spy on saveSlot, click disabled special twice -> in-place notice, exits isReviewing, 0 IDB writes!
    act(() => {
      store.getState().setReviewing(true);
    });
    expect(store.getState().isReviewing).toBe(true);
    const saveSpy = vi.spyOn(adapter, 'saveSlot');
    const stateBefore = store.getState().committedState!;

    fireEvent.click(spBtn);
    expect(screen.queryByTestId('combat-help-drawer')).not.toBeInTheDocument();
    expect(store.getState().isReviewing).toBe(false);
    expect(store.getState().committedState).toBe(stateBefore);
    expect(saveSpy).not.toHaveBeenCalled();

    const stageText1 = screen.getByTestId('pure-text-scroll-stage').textContent ?? '';
    expect(stageText1).toContain('装配门派内功');
    expect(stageText1).toContain('休整 → 打坐修内');

    // Repeat click replaces notice in-place (no block spam) & still 0 IDB writes
    const blockCountAfter1 = store.getState().blocks.length;
    fireEvent.click(spBtn);
    expect(store.getState().blocks.length).toBe(blockCountAfter1);
    expect(saveSpy).not.toHaveBeenCalled();

    // Also verify 2nd & 3rd FP guidance states (with sect force equipped maxfp<cost, and fp<cost<=maxfp)
    const stForce = cloneState(store.getState().committedState!);
    stForce.player.skills['basic_force'] = { level: 20, progress: 0 };
    stForce.player.skills['skill_guiyuan_force'] = { level: 15, progress: 0 };
    stForce.player.equippedSkills.force = 'skill_guiyuan_force';
    stForce.player.maxfp = 10;
    stForce.player.fp = 10;
    await importState(store, adapter, reg, stForce);
    fireEvent.click(screen.getByTestId('combat-special-item-act_liuyun_jici'));
    expect(screen.getByTestId('pure-text-scroll-stage').textContent).toContain('当前上限 10');
    expect(screen.getByTestId('pure-text-scroll-stage').textContent).toContain('提升内力上限');

    const stDrained = cloneState(store.getState().committedState!);
    stDrained.player.maxfp = 60;
    stDrained.player.fp = 5;
    await importState(store, adapter, reg, stDrained);
    fireEvent.click(screen.getByTestId('combat-special-item-act_liuyun_jici'));
    expect(screen.getByTestId('pure-text-scroll-stage').textContent).toContain('内力已耗');
    expect(screen.getByTestId('pure-text-scroll-stage').textContent).toContain('打坐回气');

    // 0-special combat with 0 fp must NOT show 内 0/0
    const stNoSp = cloneState(store.getState().committedState!);
    stNoSp.activeCombat = null;
    stNoSp.player.skills = { basic_unarmed: { level: 10, progress: 0 } };
    stNoSp.player.equippedSkills = { unarmed: null, weapon: null, dodge: null, force: null, parry: null, magic: null };
    stNoSp.player.equippedGear.weapon = null;
    stNoSp.player.maxfp = 0;
    stNoSp.player.fp = 0;
    await importState(store, adapter, reg, stNoSp);
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });
    expect(screen.getByTestId('combat-self-line').textContent).not.toContain('尚未修内');
    expect(screen.getByTestId('combat-self-line').textContent).not.toContain('内力 0/0');
    expect(screen.queryByTestId('combat-self-fp-text')).not.toBeInTheDocument();
    expect(screen.getByTestId('combat-self-line').querySelectorAll('.vs-bar, .vs-fill, .vs-cap')).toHaveLength(0);

    // R3: Finish spar via attack + flee -> verify post-combat settlement uses plain 武功进度 without 熟练： or 免耗潜能
    act(() => {
      store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
      store.getState().dispatchCommand({ type: 'COMBAT_FLEE' });
    });
    const postStage = screen.getByTestId('pure-text-scroll-stage').textContent ?? '';
    expect(postStage).not.toContain('熟练：');
    expect(postStage).not.toContain('免耗潜能');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('R5: prevents cold-boot form flicker when booted=false, defaults to sorted Save Hub when saves exist, and cleanly toggles Hub <-> Create', () => {
    const reg = loadRegistry();
    const { rerender } = render(
      <CharacterCreateView
        registry={reg}
        slotSummaries={[]}
        prefs={DEFAULT_UI_PREFERENCES}
        noticeBanner={null}
        booted={false}
        onStartNewGame={async () => {}}
        onLoadSlot={async () => ({ ok: true, message: '' })}
        onImportWxm1={async () => ({ ok: true, message: '' })}
      />,
    );
    expect(screen.getByTestId('entry-booting-hint')).toBeInTheDocument();
    expect(screen.queryByTestId('hero-name-input')).not.toBeInTheDocument();
    expect(screen.queryByTestId('start-game-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('entry-save-hub')).not.toBeInTheDocument();

    // Boot finishes with 2 saves where slot_1 is newer than auto -> slot_1 becomes primary 继续江湖 card
    rerender(
      <CharacterCreateView
        registry={reg}
        slotSummaries={[
          {
            slotId: 'auto',
            slotLabel: '档位1',
            status: 'ok',
            recoveredFromBackup: false,
            savedAt: '2026-12-28T08:00:00.000Z',
            playerName: '旧侠客',
            sectName: '江湖散人',
            locationName: '安平小院',
            realmName: '不堪一击',
          },
          {
            slotId: 'slot_1',
            slotLabel: '档位2',
            status: 'ok',
            recoveredFromBackup: false,
            savedAt: '2026-12-30T10:00:00.000Z',
            playerName: '新剑客',
            sectName: '玄真派',
            locationName: '安平武馆',
            realmName: '初窥门径',
          },
          { slotId: 'slot_2', slotLabel: '档位3', status: 'empty', recoveredFromBackup: false, savedAt: '' },
          { slotId: 'slot_3', slotLabel: '档位4', status: 'empty', recoveredFromBackup: false, savedAt: '' },
        ]}
        prefs={DEFAULT_UI_PREFERENCES}
        noticeBanner={null}
        booted={true}
        onStartNewGame={async () => {}}
        onLoadSlot={async () => ({ ok: true, message: '' })}
        onImportWxm1={async () => ({ ok: true, message: '' })}
      />,
    );

    expect(screen.getByTestId('entry-save-hub')).toBeInTheDocument();
    expect(screen.queryByTestId('hero-name-input')).not.toBeInTheDocument();
    expect(screen.queryByTestId('start-game-btn')).not.toBeInTheDocument();
    const primaryCard = screen.getByTestId('entry-primary-save-card');
    expect(primaryCard.textContent).toContain('新剑客');
    expect(primaryCard.textContent).toContain('玄真派');
    expect(within(primaryCard).getByTestId('resume-slot-slot_1').textContent).toBe('继续江湖');
    expect(screen.getByTestId('resume-slot-auto').textContent).toBe('继续');

    // Switch to Create mode -> shows target empty slot (档位3) and ← 返回选档
    fireEvent.click(screen.getByTestId('entry-new-character-btn'));
    expect(screen.queryByTestId('entry-save-hub')).not.toBeInTheDocument();
    expect(screen.getByTestId('hero-name-input')).toBeInTheDocument();
    expect(screen.getByTestId('create-target-slot-hint').textContent).toContain('档位3');
    expect(screen.getByTestId('entry-version-card')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('back-to-slot-hub-btn'));
    expect(screen.getByTestId('entry-save-hub')).toBeInTheDocument();
  });

  it('R6 + R6-INV-1/2: isolates multi-character saves & independent wallIdle cursors, flushes debounced saves before switching, and guards legacy v1.0.5 slots', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v106_r6_multi_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const t0 = 1_767_800_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(t0);

    // Character A starts in 档位1 ('auto'), moves to anping_west
    const resA = await store.getState().startNewGame({
      name: '甲侠',
      gender: 0,
      innate: { str: 24, agi: 18, int: 18, bon: 20 },
      seed: 10611,
    });
    expect(resA.ok).toBe(true);
    expect(store.getState().activeSlotId).toBe('auto');
    store.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_west', dir: 'east' });
    // Debounced command right before switching (R6-INV-1 flush check!)
    store.getState().dispatchCommand({ type: 'SET_CONFIG', patch: { briefMode: 'always_full' } }, { debounceSave: true });
    await store.getState().returnToCreateScreen();

    // Character B starts in 档位2 ('slot_1'), does NOT overwrite 档位1!
    nowSpy.mockReturnValue(t0 + 60_000);
    const resB = await store.getState().startNewGame({
      name: '乙侠',
      gender: 1,
      innate: { str: 16, agi: 22, int: 22, bon: 20 },
      seed: 10612,
    });
    expect(resB.ok).toBe(true);
    expect(store.getState().activeSlotId).toBe('slot_1');
    const potBInit = store.getState().committedState!.player.potential;
    store.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_west', dir: 'east' });
    store.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_wuguan', dir: 'east' });

    // 1 hour later: switch back to Character A ('auto') -> A has briefMode='always_full' (flushed!), at anping_west, earned 1h idle!
    nowSpy.mockReturnValue(t0 + 3600_000);
    await store.getState().loadFromSlot('auto', t0 + 3600_000);
    expect(store.getState().activeSlotId).toBe('auto');
    const stA = store.getState().committedState!;
    expect(stA.player.name).toBe('甲侠');
    expect(stA.currentNodeId).toBe('anping_west');
    expect(stA.config.briefMode).toBe('always_full');
    expect(stA.player.potential).toBeGreaterThan(800);

    // Another 1 hour later: switch back to Character B ('slot_1') -> B is still at anping_wuguan & earned ~1h59m independent idle!
    nowSpy.mockReturnValue(t0 + 7200_000);
    await store.getState().loadFromSlot('slot_1', t0 + 7200_000);
    expect(store.getState().activeSlotId).toBe('slot_1');
    const stB = store.getState().committedState!;
    expect(stB.player.name).toBe('乙侠');
    expect(stB.currentNodeId).toBe('anping_wuguan');
    expect(stB.player.potential - potBInit).toBeGreaterThan(1500);

    // R6-INV-2: Legacy v1.0.5 manual save in slot_2 (30 days old, no extensions.wallIdle) must anchor at nowMs (0 explosion!)
    const legacyState = createNewGame(
      { name: '旧档侠', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10613 },
      reg,
    );
    const legacyPot = legacyState.player.potential;
    const thirtyDaysAgoIso = new Date(t0 - 30 * 86400 * 1000).toISOString();
    await adapter.writeRawSlotForTesting(
      'slot_2',
      serializeSaveEnvelope(legacyState, {
        slotId: 'slot_2',
        contentHash: reg.contentHash,
        savedAtIso: thirtyDaysAgoIso,
      }),
      'primary',
    );
    await store.getState().loadFromSlot('slot_2', t0 + 7200_000);
    expect(store.getState().committedState!.player.potential).toBe(legacyPot); // ZERO 30-day explosion!
    // After anchoring at t0 + 7200_000, advancing 1 hour earns independent offline idle normally
    await store.getState().loadFromSlot('slot_2', t0 + 10800_000);
    expect(store.getState().committedState!.player.potential).toBeGreaterThan(legacyPot + 800);

    // R6-INV-2: Deleting a slot with high eventSeq clears its wallIdle localStorage cursor
    const keySlot2 = `${adapter.metaStorageKey}:slot_2`;
    localStorage.setItem(
      keySlot2,
      JSON.stringify({ eventSeq: 9999, lastTickWallMs: t0, maxSeenWallMs: t0, carry: [0, 0, 0], tabId: 'old' }),
    );
    const delRes = await store.getState().deleteSlot('slot_2');
    expect(delRes.ok).toBe(true);
    expect(localStorage.getItem(keySlot2)).toBeNull();
    expect(store.getState().screen).toBe('create');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('R6 + R6-INV-3: enforces 4/4 full-slot explicit overwrite + 400ms confirm, future_locked hard protection across all entry points, and More switch button without breaking 4-item count', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v106_r6_full_future_${Date.now()}`);

    // Seed 3 ok slots + 1 future_locked slot (4/4 full!)
    const mkSaved = async (slotId: SaveSlotId, name: string) => {
      const st = createNewGame(
        { name, gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10620 },
        reg,
      );
      await adapter.saveSlot(slotId, st, { contentHash: reg.contentHash });
    };
    await mkSaved('auto', '一号侠');
    await mkSaved('slot_1', '二号侠');
    await mkSaved('slot_2', '三号侠');
    await adapter.writeRawSlotForTesting(
      'slot_3',
      JSON.stringify({ schema_version: 99, engine_version: '9.9.9', slot_id: 'slot_3', state: {} }),
      'primary',
    );

    // Direct adapter deleteSlot rejects future_locked
    await expect(adapter.deleteSlot('slot_3')).rejects.toBeInstanceOf(FutureVersionProtectedError);

    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    // Store-level hard protections on 4/4 full and future_locked
    const implicitNew = await store.getState().startNewGame({
      name: '新侠',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10621,
    });
    expect(implicitNew.ok).toBe(false);
    const futureNew = await store.getState().startNewGame(
      { name: '新侠', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10621 },
      'slot_3',
    );
    expect(futureNew.ok).toBe(false);
    const futureDel = await store.getState().deleteSlot('slot_3');
    expect(futureDel.ok).toBe(false);

    const sampleCode = adapter.exportWxm1Code(
      createNewGame({ name: '导入侠', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 10622 }, reg),
      reg.contentHash,
    );
    const implicitImport = await store.getState().importFromWxm1(sampleCode);
    expect(implicitImport.ok).toBe(false);
    const futureImport = await store.getState().importFromWxm1(sampleCode, 'slot_3');
    expect(futureImport.ok).toBe(false);

    // Render App -> Save Hub shows future_locked slot without delete button
    render(<App store={store} />);
    expect(screen.getByTestId('entry-save-hub')).toBeInTheDocument();
    expect(screen.queryByTestId('delete-slot-slot_3')).not.toBeInTheDocument();

    // Full-slot new character UI flow -> must pick non-future slot + wait 400ms confirm
    fireEvent.click(screen.getByTestId('entry-new-character-btn'));
    fireEvent.change(screen.getByTestId('hero-name-input'), { target: { value: '四号新侠' } });
    fireEvent.click(screen.getByTestId('start-game-btn'));

    const picker = screen.getByTestId('entry-overwrite-slot-picker');
    expect(within(picker).getByTestId('pick-overwrite-slot-slot_3')).toBeDisabled();
    fireEvent.click(within(picker).getByTestId('pick-overwrite-slot-slot_2'));

    const acceptBtn = screen.getByTestId('entry-overwrite-confirm-accept-btn');
    expect(acceptBtn).toHaveAttribute('aria-disabled', 'true');
    // Clicking before 400ms does NOT overwrite
    fireEvent.click(acceptBtn);
    expect(store.getState().screen).toBe('create');

    // Advance 420ms -> confirm overwrites slot_2 and enters playing!
    act(() => {
      vi.advanceTimersByTime(420);
    });
    vi.useRealTimers();
    expect(acceptBtn).not.toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(acceptBtn);
    await waitFor(() => {
      expect(store.getState().screen).toBe('playing');
    });
    expect(store.getState().activeSlotId).toBe('slot_2');
    expect(store.getState().committedState!.player.name).toBe('四号新侠');

    // More tab keeps exactly 4 .more-nav-item entries AND exposes more-switch-character-btn
    fireEvent.click(screen.getByTestId('tab-more'));
    const moreSheet = screen.getByTestId('overlay-sheet-more');
    expect(moreSheet.querySelectorAll('.more-nav-item')).toHaveLength(4);
    const switchBtn = screen.getByTestId('more-switch-character-btn');
    expect(switchBtn.textContent).toContain('切换角色');
    expect(switchBtn.className).not.toContain('more-nav-item');

    // Clicking switch character returns to Save Hub cleanly
    fireEvent.click(switchBtn);
    await waitFor(() => {
      expect(store.getState().screen).toBe('create');
    });
    expect(screen.getByTestId('entry-save-hub')).toBeInTheDocument();

    store.getState().disposeTimers();
    vi.useRealTimers();
    await adapter.close();
  });
});
