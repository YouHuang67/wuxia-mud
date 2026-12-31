import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { cloneState, syncPlayerDerivedCaps } from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React, { Suspense } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { DEFAULT_UI_PREFERENCES, WebPlatformAdapter } from '../src/platform/storage.js';
import { createGameStore } from '../src/store/gameStore.js';
import { CharacterCreateView } from '../src/ui/CharacterCreateView.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('v0.1.2 Continuous Zhoutian Wall-Clock Shell (Unlimited Duration + ZHOUTIAN-CR-01..04)', () => {
  it('supports unlimited idle duration (offline_cap_sec === 0), preserves age, and displays 不限时长 · 不增年岁', async () => {
    const reg = loadAnpingDemoRegistry();
    expect(reg.balance.clock.offline_cap_sec).toBe(0);

    const adapter = new WebPlatformAdapter(`test_v012_unlimited_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const t0 = 1_767_000_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(t0);

    await store.getState().startNewGame({
      name: '沈青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261228,
    });
    const initAge = store.getState().committedState!.player.age;
    const initPot = store.getState().committedState!.player.potential;
    const initGold = store.getState().committedState!.player.gold;

    // Wait 48 hours (172,800s — far beyond legacy 8h cap!)
    nowSpy.mockReturnValue(t0 + 48 * 3600 * 1000);
    store.getState().settleIdleNow();

    const st = store.getState().committedState!;
    // v1.0.5 cubic curve at r=0, int=20, fast (1.0x): potPerHour=922 -> 48h=44,256 pot; goldPerHour=36 -> 48h=1,728 gold!
    expect(st.player.potential - initPot).toBe(922 * 48);
    expect(st.player.gold - initGold).toBe(36 * 48);
    expect(st.player.age).toBe(initAge); // anping-demo keeps offline_advances_age: false!

    const summaryText = store
      .getState()
      .blocks.map((b) => b.spans.map((s) => s.text).join(''))
      .join('\n');
    expect(summaryText).toContain('挂机收益（2日）');
    expect(summaryText).toContain('离线不限时');
    expect(summaryText).not.toContain('封顶');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[ZHOUTIAN-CR-01A] pre-settles elapsed Zhoutian idle when opening overlay or quick drawer so pot===0 buttons unlock', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_v012_cr01a_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const t0 = 1_767_010_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(t0);

    await store.getState().startNewGame({
      name: '沈青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261228,
    });
    // Explicitly drain potential to 0 so learn buttons start disabled
    const zeroPot = cloneState(store.getState().committedState!);
    zeroPot.player.potential = 0;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(zeroPot, reg.contentHash));
    expect(store.getState().committedState!.player.potential).toBe(0);

    render(<App store={store} />);

    // Advance 30 minutes while screen stays open (no visibilitychange!) -> open NPC drawer for 周教头
    nowSpy.mockReturnValue(t0 + 1800 * 1000);
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));

    // Pre-settlement granted potential (> 0) BEFORE rendering drawer -> learn button is unlocked!
    expect(store.getState().committedState!.player.potential).toBeGreaterThanOrEqual(14);
    expect(screen.getByTestId('learn-skill-basic_unarmed')).not.toBeDisabled();

    // Advance another 10 minutes -> open 武学 overlay -> pre-settles again
    const potBeforeOverlay = store.getState().committedState!.player.potential;
    nowSpy.mockReturnValue(t0 + 2400 * 1000);
    fireEvent.click(screen.getByTestId('tab-skills'));
    expect(store.getState().committedState!.player.potential).toBeGreaterThan(potBeforeOverlay);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[ZHOUTIAN-CR-01B] stays silent during combat, caps post-combat deferred payout by combatEntryRates, and sets allowVitalRecovery=false', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_v012_cr01b_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const t0 = 1_767_020_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(t0);

    await store.getState().startNewGame({
      name: '沈青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261228,
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    // Prepare hero with unequipped 归元吐纳功 (entry rate = 29 pot/h, equipped rate = 33 pot/h) and outer injury
    const prep = cloneState(store.getState().committedState!);
    prep.currentNodeId = 'anping_north_road';
    prep.player.skills['basic_force'] = { level: 10, progress: 0 };
    prep.player.skills['skill_guiyuan_force'] = { level: 5, progress: 0 };
    prep.player.equippedSkills.force = null; // Unequipped at combat entry!
    syncPlayerDerivedCaps(prep, reg);
    prep.player.hp = 60;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(prep, reg.contentHash));
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    // Enter DUEL combat (so fleeing keeps combat HP damage!)
    store.getState().dispatchCommand({
      type: 'START_COMBAT',
      npcId: 'npc_evil_ruffian',
      mode: 'duel',
    });
    expect(store.getState().committedState!.activeCombat).not.toBeNull();
    expect(store.getState().getWallIdleMetaForTesting()?.combatEntryRates).toEqual([922, 492, 36]);

    // Advance 1 hour mid-combat & switch to 归元吐纳功 mid-battle (exploit attempt!)
    nowSpy.mockReturnValue(t0 + 3600 * 1000);
    const potInCombatBefore = store.getState().committedState!.player.potential;
    store.getState().settleIdleNow(); // MUST be silent during combat!
    expect(store.getState().committedState!.player.potential).toBe(potInCombatBefore);

    store.getState().dispatchCommand({
      type: 'COMBAT_SWITCH_SKILL',
      slot: 'force',
      skillId: 'skill_guiyuan_force',
    });
    expect(store.getState().committedState!.player.potential).toBe(potInCombatBefore);

    // Flee combat (try until fled)
    let guard = 0;
    while (store.getState().committedState!.activeCombat !== null && guard < 15) {
      guard += 1;
      store.getState().dispatchCommand({ type: 'COMBAT_FLEE' });
    }
    expect(store.getState().committedState!.activeCombat).toBeNull();

    // Deferred post-combat payout MUST be capped at combatEntryRates (922, NOT boosted rate!) and MUST NOT auto-heal outer HP!
    const afterFlee = store.getState().committedState!;
    expect(afterFlee.player.potential - potInCombatBefore).toBe(922);
    expect(afterFlee.player.hp).toBeLessThanOrEqual(60);
    expect(store.getState().getWallIdleMetaForTesting()?.combatEntryRates).toBeUndefined();

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[ZHOUTIAN-CR-03] skips step/clone/IDB on zero-payout micro-ticks while accumulating mod-3600 carry with 0 drift', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_v012_cr03_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();

    const t0 = 1_767_030_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(t0);

    await store.getState().startNewGame({
      name: '沈青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261228,
    });

    const saveSpy = vi.spyOn(adapter, 'saveSlot');
    const stateRefBefore = store.getState().committedState!;
    const initPot = stateRefBefore.player.potential;
    const initExp = stateRefBefore.player.exp;
    const initGold = stateRefBefore.player.gold;
    const seqBefore = stateRefBefore.eventSeq;
    const vTimeBefore = stateRefBefore.virtualTimeSec;

    // 1 second micro-tick at 922/492/36 per hour -> delta is [0,0,0] -> #399 Redline 2 keeps lastTickWallMs & carry intact (0 step/clone/IDB)!
    nowSpy.mockReturnValue(t0 + 1000);
    store.getState().settleIdleNow();

    expect(store.getState().committedState).toBe(stateRefBefore);
    expect(store.getState().committedState!.eventSeq).toBe(seqBefore);
    expect(store.getState().committedState!.virtualTimeSec).toBe(vTimeBefore);
    expect(saveSpy).not.toHaveBeenCalled();
    expect(store.getState().getWallIdleMetaForTesting()?.carry).toEqual([0, 0, 0]);

    // Step 1 second at a time for 3599 more seconds (total 3600s = 1h) -> exact 0 drift: +922/+492/+36!
    for (let s = 2; s <= 3600; s += 1) {
      nowSpy.mockReturnValue(t0 + s * 1000);
      store.getState().settleIdleNow();
    }
    const after1h = store.getState().committedState!;
    expect(after1h.player.potential - initPot).toBe(922);
    expect(after1h.player.exp - initExp).toBe(492);
    expect(after1h.player.gold - initGold).toBe(36);
    expect(store.getState().getWallIdleMetaForTesting()?.carry).toEqual([0, 0, 0]);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[ZHOUTIAN-CR-04] aborts stale tab command when another tab already wrote a newer eventSeq, and guards clock rollback', async () => {
    const reg = loadAnpingDemoRegistry();
    const sharedDb = `test_v012_cr04_shared_${Date.now()}`;
    const adapterA = new WebPlatformAdapter(sharedDb);
    const adapterB = new WebPlatformAdapter(sharedDb);

    const storeA = createGameStore(adapterA, reg);
    const storeB = createGameStore(adapterB, reg);
    await Promise.all([storeA.getState().boot(), storeB.getState().boot()]);

    const t0 = 1_767_040_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(t0);

    await storeA.getState().startNewGame({
      name: '双签侠',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261228,
    });
    // Allow auto-save promise to settle
    await new Promise((r) => setTimeout(r, 30));

    // Tab B loads the same 'auto' slot and moves East to 悦来客栈 (bumps eventSeq!)
    const loadB = await storeB.getState().loadFromSlot('auto', t0);
    expect(loadB.ok).toBe(true);
    storeB.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_inn', dir: 'east' });
    await new Promise((r) => setTimeout(r, 30));
    expect(storeB.getState().committedState!.currentNodeId).toBe('anping_inn');

    // Tab A (still stale at anping_west) tries to move North -> MUST abort & reload auto from Tab B!
    storeA.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_north_road', dir: 'north' });
    await new Promise((r) => setTimeout(r, 40));
    expect(storeA.getState().committedState!.currentNodeId).toBe('anping_inn');

    // Severe clock rollback (>5 min backward) -> 0 gain + gentle noticeBanner
    const potBeforeRb = storeB.getState().committedState!.player.potential;
    nowSpy.mockReturnValue(t0 - 600_000);
    storeB.getState().settleIdleNow();
    expect(storeB.getState().committedState!.player.potential).toBe(potBeforeRb);
    expect(storeB.getState().noticeBanner).toContain('时间回调');

    storeA.getState().disposeTimers();
    storeB.getState().disposeTimers();
    await Promise.all([adapterA.close(), adapterB.close()]);
  });
});

describe('v0.1.2 6-Screen Minimalist UI, Single-Special Direct Row, 0-Pot Practice/StudyPot, and Pure-Text 江湖指南', () => {
  it('renders minimalist save hub first when saves exist (档位1/档位2), then create view after clicking + 新建侠客', () => {
    const reg = loadAnpingDemoRegistry();
    render(
      <CharacterCreateView
        registry={reg}
        slotSummaries={[
          {
            slotId: 'auto',
            slotLabel: '档位1',
            status: 'ok',
            recoveredFromBackup: false,
            savedAt: '2026-12-29T00:00:00.000Z',
            playerName: '陆沉',
            sectName: '江湖散人',
            locationName: '安平镇西街',
            realmName: '不堪一击',
          },
          {
            slotId: 'slot_1',
            slotLabel: '档位2',
            status: 'ok',
            recoveredFromBackup: false,
            savedAt: '2026-12-29T00:00:00.000Z',
            playerName: '沈青',
            sectName: '清风剑派',
            locationName: '悦来客栈',
            realmName: '初学乍练',
          },
          {
            slotId: 'slot_2',
            slotLabel: '档位3',
            status: 'empty',
            recoveredFromBackup: false,
            savedAt: '',
          },
          {
            slotId: 'slot_3',
            slotLabel: '档位4',
            status: 'empty',
            recoveredFromBackup: false,
            savedAt: '',
          },
        ]}
        prefs={DEFAULT_UI_PREFERENCES}
        noticeBanner={null}
        onStartNewGame={async () => {}}
        onLoadSlot={async () => ({ ok: true, message: '' })}
        onImportWxm1={async () => ({ ok: true, message: '' })}
      />,
    );

    const view = screen.getByTestId('character-create-view');
    // v1.0.6 R5: when saves exist, default to Save Hub without expanding creation form
    expect(screen.getByTestId('entry-save-hub')).toBeInTheDocument();
    expect(screen.queryByTestId('hero-name-input')).not.toBeInTheDocument();
    expect(view.textContent).toContain('【档位1】');
    expect(view.textContent).toContain('【档位2】');
    expect(view.textContent).not.toContain('手动档1（手动）');

    // Click + 新建侠客 to enter creation form
    fireEvent.click(screen.getByTestId('entry-new-character-btn'));
    expect(view.textContent).toContain('伤害·格挡');
    expect(view.textContent).not.toContain('外攻·负重');
    expect(view.textContent).not.toContain('命数');
    expect(view.textContent).not.toContain('万兽山庄');
    expect(view.textContent).not.toContain('天师道');

    // Preset 高悟 sets {16, 18, 25, 21}
    fireEvent.click(screen.getByText('高悟'));
    expect(screen.getByTestId('stat-val-str')).toHaveTextContent('16');
    expect(screen.getByTestId('stat-val-agi')).toHaveTextContent('18');
    expect(screen.getByTestId('stat-val-int')).toHaveTextContent('25');
    expect(screen.getByTestId('stat-val-bon')).toHaveTextContent('21');
  });

  it('verifies Character 5-resource + Zhoutian rate, Skills 演武练功/潜能研习/心法免死钮, Combat single-special direct Row 1 + spar hides items, and 更多->江湖指南 (4 bottom tabs, 0 graphics)', async () => {
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_v012_ui_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261228,
    });

    const st = cloneState(store.getState().committedState!);
    st.inventory.push(
      { itemId: 'item_long_sword', quantity: 1 },
      { itemId: 'item_jinchuang_yao', quantity: 2 },
    );
    st.player.equippedGear.weapon = 'item_long_sword';
    st.player.skills['basic_force'] = { level: 20, progress: 0 };
    st.player.skills['skill_guiyuan_force'] = { level: 10, progress: 0 };
    st.player.skills['basic_sword'] = { level: 20, progress: 0 };
    st.player.skills['skill_qingfeng_sword'] = { level: 10, progress: 0 };
    st.player.equippedSkills.force = 'skill_guiyuan_force';
    st.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    st.player.equippedSkills.parry = 'skill_qingfeng_sword';
    st.player.exp = 5000;
    st.player.potential = 50;
    st.player.gold = 0;
    st.player.maxfp = 200;
    st.player.fp = 200;
    syncPlayerDerivedCaps(st, reg);
    st.player.maxhp = st.player.fullHp;
    st.player.hp = st.player.fullHp;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    const { container } = render(<App store={store} />);

    // 1) 5 bottom tabs: 江湖 | 人物 | 武学 | 行囊 | 更多
    const tabBtns = Array.from(screen.getByTestId('bottom-tab-nav').querySelectorAll('button'));
    expect(tabBtns.map((b) => b.textContent)).toEqual(['江湖', '人物', '武学', '行囊', '更多']);

    // 2) Character sheet: 0 food/water/mp, resources live in fixed top bar without duplication + dual-rate auto growth
    fireEvent.click(screen.getByTestId('tab-character'));
    const charSheet = await screen.findByTestId('overlay-sheet-character');
    expect(charSheet.textContent).not.toContain('饱食');
    expect(charSheet.textContent).not.toContain('饮水');
    expect(charSheet.textContent).not.toContain('法力');
    expect(charSheet.textContent).not.toContain('银两 0 两');
    expect(screen.getByTestId('header-live-resources').textContent).toContain('实战经验 5000 · 潜能 50 · 银两 0两');
    expect(screen.getByTestId('char-idle-rate-line').textContent).toContain('归元吐纳功');
    expect(screen.getByTestId('char-idle-rate-line').textContent).toContain('离线不限时');

    // 3) 更多 -> 玩法指南 (help sub-tab): 6 classic wuxia cards, 0 graphics, back-to-more works
    fireEvent.click(screen.getByTestId('tab-more'));
    fireEvent.click(await screen.findByTestId('more-open-help'));
    const helpSheet = await screen.findByTestId('overlay-sheet-help');
    expect(helpSheet.textContent).toContain('一 · 四维属性与资历');
    expect(helpSheet.textContent).toContain('二 · 基本功与门派武学');
    expect(helpSheet.textContent).toContain('五 · 战斗、疗伤与挂机');
    expect(screen.getByTestId('back-to-more-btn')).toBeInTheDocument();
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);

    // 4) Skills sheet: 0 静修与闭关, 0 magic slot, 归元吐纳功 shows 需找师父学, 清风剑法 shows 免费自练 (0 pot!)
    fireEvent.click(screen.getByTestId('tab-skills'));
    const skillsSheet = await screen.findByTestId('overlay-sheet-skills');
    expect(skillsSheet.textContent).not.toContain('静修与闭关');
    expect(screen.queryByTestId('skill-slot-row-magic')).not.toBeInTheDocument();
    expect(screen.queryByTestId('practice-skill-skill_guiyuan_force')).not.toBeInTheDocument();
    expect(skillsSheet.textContent).toContain('装后可在「休整」免费打坐涨内力');

    const practiceBtn = screen.getByTestId('practice-skill-skill_qingfeng_sword');
    expect(practiceBtn).toHaveTextContent('免费自练');
    const potBeforePractice = store.getState().committedState!.player.potential;
    fireEvent.click(practiceBtn);
    expect(store.getState().committedState!.player.potential).toBe(potBeforePractice); // Strictly 0 pot!
    expect(store.getState().committedState!.player.skills['skill_qingfeng_sword']!.level).toBeGreaterThan(10);

    // Injure player -> 清风剑法 switches to 耗潜能练 (STUDY_POT_SKILL) so player is never hard-blocked
    const inj = cloneState(store.getState().committedState!);
    inj.player.skills['skill_qingfeng_sword'] = { level: 10, progress: 0 };
    inj.player.maxhp = Math.max(10, inj.player.fullHp - 20);
    inj.player.hp = inj.player.maxhp;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(inj, reg.contentHash));
    });
    fireEvent.click(screen.getByTestId('tab-skills'));
    const studyBtn = await screen.findByTestId('study-pot-skill-skill_qingfeng_sword');
    expect(studyBtn).toHaveTextContent('耗潜能练');
    fireEvent.click(studyBtn);
    expect(store.getState().committedState!.player.skills['skill_qingfeng_sword']!.level).toBeGreaterThan(10);

    // 5) Combat deck: single special (流云疾刺) renders flat in combat-specials-row with [绝] tag, spar hides [服药], 0 combat-mp-plus-cycle
    act(() => {
      store.getState().dispatchCommand({
        type: 'START_COMBAT',
        npcId: 'npc_wu_instructor',
        mode: 'spar',
      });
    });
    expect(await screen.findByTestId('combat-specials-row')).toBeInTheDocument();
    const flatSpecial = screen.getByTestId('combat-special-item-act_liuyun_jici');
    expect(flatSpecial).toHaveTextContent('绝');
    expect(flatSpecial).toHaveTextContent('流云疾刺');
    expect(screen.queryByTestId('combat-specials-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('combat-special-direct-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('combat-items-btn')).not.toBeInTheDocument(); // Spar hides consumable items!
    expect(screen.queryByTestId('combat-mp-plus-cycle')).not.toBeInTheDocument();

    // Spar flee succeeds 100% cleanly
    fireEvent.click(screen.getByTestId('combat-flee-btn'));
    expect(store.getState().committedState!.activeCombat).toBeNull();

    // 6) Version card lives exclusively on 更多 hub (duplicate settings-version-card removed!)
    fireEvent.click(screen.getByTestId('tab-more'));
    expect(await screen.findByTestId('more-version-card')).toBeInTheDocument();
    expect(screen.getByTestId('check-update-btn')).toBeInTheDocument();
    fireEvent.click(await screen.findByTestId('more-open-settings'));
    expect(screen.queryByTestId('settings-version-card')).not.toBeInTheDocument();

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('[W2-E1-01 / W2-E1-02 / W2-D1-01] renders ClassComponent ErrorBoundary + Suspense cleanly & keeps skills-batch-cycle + potential visible when all slots unequipped', async () => {
    // 1) Real ClassComponent ErrorBoundary + React.Suspense boundary works cleanly
    class TestErrorBoundary extends React.Component<
      { children: React.ReactNode },
      { caught: string | null }
    > {
      constructor(props: { children: React.ReactNode }) {
        super(props);
        this.state = { caught: null };
      }
      static getDerivedStateFromError(err: Error): { caught: string } {
        return { caught: err.message };
      }
      override render(): React.ReactNode {
        if (this.state.caught) return <div data-testid="eb-fallback">{this.state.caught}</div>;
        return this.props.children;
      }
    }

    const Boom: React.FC = () => {
      throw new Error('boundary-ok');
    };
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount: unmountEb } = render(
      <TestErrorBoundary>
        <Suspense fallback={<div>loading</div>}>
          <Boom />
        </Suspense>
      </TestErrorBoundary>,
    );
    expect(screen.getByTestId('eb-fallback')).toHaveTextContent('boundary-ok');
    unmountEb();
    errSpy.mockRestore();

    // 3) W2-E1-02 / #394 / #399: when activeSlotRows === 0, skills-auto-equip-btn & potential stay visible;
    //    skills-batch-cycle appears with '单次' prefix ONLY when a skill is actionable (basic_sword > skill_qingfeng_sword)
    const reg = loadAnpingDemoRegistry();
    const adapter = new WebPlatformAdapter(`test_v012_w2e102_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈青',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 20261228,
    });
    const st = cloneState(store.getState().committedState!);
    // Only a sect skill unequipped (0 basic skills -> activeSlotRows.length === 0, not actionable yet!)
    st.player.skills['skill_qingfeng_sword'] = { level: 3, progress: 0 };
    st.player.equippedSkills.weapon = null;
    st.player.equippedSkills.parry = null;
    st.player.potential = 77;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(
      <TestErrorBoundary>
        <Suspense fallback={<div>loading</div>}>
          <App store={store} />
        </Suspense>
      </TestErrorBoundary>,
    );
    fireEvent.click(screen.getByTestId('tab-skills'));
    const skillsSheet = await screen.findByTestId('overlay-sheet-skills');
    expect(screen.queryByTestId('equipped-skill-slots')).not.toBeInTheDocument();
    expect(screen.getByTestId('skills-auto-equip-btn')).toHaveTextContent('自动配招');
    expect(screen.queryByTestId('skills-batch-toggle')).not.toBeInTheDocument();
    expect(skillsSheet.textContent).toContain('已学武功（1）');
    expect(skillsSheet.textContent).not.toContain('· 潜能 77');
    expect(screen.getByTestId('header-live-resources').textContent).toContain('潜能 77');

    store.getState().disposeTimers();
    await adapter.close();
  });
});
