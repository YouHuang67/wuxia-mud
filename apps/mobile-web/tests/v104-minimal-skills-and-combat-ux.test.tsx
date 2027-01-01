import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { cloneState, syncPlayerDerivedCaps } from '@wuxia/engine';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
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

function loadRegistry(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(WUXIA_WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(raw);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('v1.0.4 Wave 2 Minimalist 2-Block Skills, Character/Bag Dedup & Combat Growth UX', () => {
  it('W2-1: renders minimalist 2-block Skills sheet, 1-tap weapon equip, hardBlockedReason without dead buttons, and hairline Basic/Knowledge inline learn', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v104_w21_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '清风客',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10401,
    });

    // Exact user pain-point scenario: exp=647, 清风剑法19级=基本剑法19级, 青钢长剑在包里未装配
    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 647;
    st.player.potential = 464;
    st.player.gold = 206;
    st.player.skills['basic_sword'] = { level: 19, progress: 10 };
    st.player.skills['skill_qingfeng_sword'] = { level: 19, progress: 0 };
    st.player.skills['basic_force'] = { level: 12, progress: 5 };
    st.player.skills['basic_unarmed'] = { level: 10, progress: 0 };
    st.player.skills['basic_dodge'] = { level: 10, progress: 0 };
    st.player.skills['basic_parry'] = { level: 10, progress: 0 };
    st.player.skills['skill_literacy'] = { level: 10, progress: 0 };
    st.player.equippedSkills = {
      unarmed: null,
      weapon: 'skill_qingfeng_sword',
      dodge: null,
      force: null,
      parry: 'skill_qingfeng_sword',
      magic: null,
    };
    st.inventory = [{ itemId: 'item_long_sword', quantity: 1 }];
    st.player.equippedGear.weapon = null;
    syncPlayerDerivedCaps(st, reg);
    st.player.maxhp = st.player.fullHp;
    st.player.hp = st.player.fullHp;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('tab-skills'));

    const skillsSheet = screen.getByTestId('overlay-sheet-skills');
    // No 4-tab filter bar, no duplicate pot in skills header, no 4-row 仅用基本功 wall
    expect(screen.queryByTestId('skills-filter-group')).not.toBeInTheDocument();
    expect(screen.getByTestId('skills-list-header').textContent).toBe('已学武功（7）');
    expect(skillsSheet.textContent).not.toContain('仅用基本功');

    // Block 1: only equipped sect slots rendered + 1 compact footer line
    expect(screen.getByTestId('skill-slot-row-weapon')).toBeInTheDocument();
    expect(screen.getByTestId('skill-slot-row-parry')).toBeInTheDocument();
    expect(screen.queryByTestId('skill-slot-row-unarmed')).not.toBeInTheDocument();
    expect(screen.queryByTestId('skill-slot-row-dodge')).not.toBeInTheDocument();
    expect(screen.queryByTestId('skill-slot-row-force')).not.toBeInTheDocument();
    expect(screen.getByTestId('skills-empty-slots-summary').textContent).toContain('其余槽位暂按基本功应敌');

    // Weapon mismatch row offers 1-tap equip right beside warning
    const weaponRow = screen.getByTestId('skill-slot-row-weapon');
    expect(weaponRow.textContent).toContain('未生效：缺配套兵刃');
    const quickEquipBtn = within(weaponRow).getByTestId('skill-slot-equip-item_long_sword');
    expect(quickEquipBtn.textContent).toBe('装备青钢长剑');

    // Sect card: hardBlockedReason shown directly, ZERO dead gray practice/pot buttons, NO duplicate 卸下 or 设为招架
    expect(screen.getByTestId('skill-hard-blocked-skill_qingfeng_sword').textContent).toContain('已追平【基本剑法】（19级）');
    expect(screen.queryByTestId('practice-skill-skill_qingfeng_sword')).not.toBeInTheDocument();
    expect(screen.queryByTestId('study-pot-skill-skill_qingfeng_sword')).not.toBeInTheDocument();
    expect(screen.queryByTestId('equip-skill-skill_qingfeng_sword')).not.toBeInTheDocument();
    expect(screen.queryByTestId('equip-parry-skill_qingfeng_sword')).not.toBeInTheDocument();

    // Clicking 1-tap 装备青钢长剑 equips weapon in-place and clears mismatch warning
    fireEvent.click(quickEquipBtn);
    expect(store.getState().committedState!.player.equippedGear.weapon).toBe('item_long_sword');
    expect(screen.getByTestId('skill-slot-row-weapon').textContent).not.toContain('未生效');

    // Basic skills hairline card: basic_sword capped by exp -> 需经验 685; basic_force learnable inline -> 请教 without leaving skills sheet!
    const basicCard = screen.getByTestId('skills-basic-group-card');
    expect(within(basicCard).getByTestId('basic-skill-row-basic_sword').textContent).toContain('需经验 685');
    expect(within(basicCard).queryByTestId('inline-learn-basic_sword')).not.toBeInTheDocument();
    const beforeForceLv = store.getState().committedState!.player.skills['basic_force']!.level;
    fireEvent.click(within(basicCard).getByTestId('inline-learn-basic_force'));
    expect(store.getState().committedState!.player.skills['basic_force']!.level).toBeGreaterThan(beforeForceLv);
    expect(screen.getByTestId('overlay-sheet-skills')).toBeInTheDocument();

    // Knowledge hairline card points to 顾先生 when outside academy
    const knowCard = screen.getByTestId('skills-knowledge-group-card');
    expect(within(knowCard).getByTestId('knowledge-skill-row-skill_literacy').textContent).toContain('顾先生');

    // Fallback: when no matching weapon exists in bag, weapon mismatch row shows 去行囊 and switches tab
    const noSword = cloneState(store.getState().committedState!);
    noSword.inventory = [];
    noSword.player.equippedGear.weapon = null;
    syncPlayerDerivedCaps(noSword, reg);
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(noSword, reg.contentHash));
    });
    fireEvent.click(screen.getByTestId('tab-skills'));
    fireEvent.click(screen.getByTestId('skill-slot-goto-inventory'));
    expect(screen.getByTestId('overlay-sheet-inventory')).toBeInTheDocument();

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('W2-1 (1A anti-silent-pot-burn): never silently replaces free practice with pot burn; exposes 1-tap unlock + secondary 耗潜能练 + 设为招架 (>=2) + force inline 请教', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v104_1a_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '冷星',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10402,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 8000;
    st.player.potential = 120;
    st.player.maxfp = 300;
    st.player.fp = 300;
    st.player.skills['basic_sword'] = { level: 25, progress: 0 };
    st.player.skills['basic_unarmed'] = { level: 25, progress: 0 };
    st.player.skills['basic_force'] = { level: 25, progress: 0 };
    st.player.skills['skill_qingfeng_sword'] = { level: 10, progress: 0 };
    st.player.skills['skill_wuguan_changquan'] = { level: 10, progress: 0 };
    st.player.skills['skill_guiyuan_force'] = { level: 10, progress: 0 };
    st.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    st.player.equippedSkills.parry = 'skill_qingfeng_sword';
    st.inventory = [{ itemId: 'item_long_sword', quantity: 1 }];
    st.player.equippedGear.weapon = null;
    syncPlayerDerivedCaps(st, reg);
    st.player.maxhp = st.player.fullHp;
    st.player.hp = st.player.fullHp;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('tab-skills'));

    // 1A guard: sword missing -> primary area guides free unlock + 1-tap equip, secondary button explicitly says 耗潜能练
    expect(screen.queryByTestId('practice-skill-skill_qingfeng_sword')).not.toBeInTheDocument();
    expect(screen.getByTestId('practice-reason-skill_qingfeng_sword').textContent).toContain('免费自练：缺剑类兵器');
    expect(screen.getByTestId('study-pot-skill-skill_qingfeng_sword').textContent).toBe('耗潜能练');

    // Equip sword -> 0 potential spent, primary button immediately becomes 免费自练!
    fireEvent.click(screen.getByTestId('sect-skill_qingfeng_sword-equip-item_long_sword'));
    expect(store.getState().committedState!.player.potential).toBe(120);
    expect(screen.getByTestId('practice-skill-skill_qingfeng_sword').textContent).toBe('免费自练');

    // >= 2 parry-capable sect skills -> second skill shows 设为招架
    expect(screen.getByTestId('equip-parry-skill_wuguan_changquan').textContent).toBe('设为招架');

    // Sect force skill (!allowPractice): shows meditate hint + inline 请教 when room teacher can teach it
    const sheetText = screen.getByTestId('overlay-sheet-skills').textContent ?? '';
    expect(sheetText).toContain('装后可在「休整」免费打坐涨内力');
    expect(screen.getByTestId('inline-learn-skill_guiyuan_force').textContent).toBe('请教');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('W2-2: deduplicates Character resources & Inventory equipped 卸下, adds NPC spar growth hint, unifies combat 加力 pill, and updates Help guide', async () => {
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v104_w22_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '顾衡',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 10403,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 1200;
    st.player.potential = 80;
    st.player.gold = 95;
    st.player.maxfp = 120;
    st.player.fp = 120;
    st.player.skills['basic_force'] = { level: 20, progress: 0 };
    st.player.skills['skill_guiyuan_force'] = { level: 15, progress: 0 };
    st.player.equippedSkills.force = 'skill_guiyuan_force';
    st.inventory = [
      { itemId: 'item_long_sword', quantity: 1 },
      { itemId: 'item_armor_qingyan_robe', quantity: 1 },
      { itemId: 'item_manual_shenfa_scroll', quantity: 1 },
    ];
    st.player.equippedGear.weapon = 'item_long_sword';
    syncPlayerDerivedCaps(st, reg);
    st.player.maxhp = st.player.fullHp;
    st.player.hp = st.player.fullHp;
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));

    render(<App store={store} />);

    // 1. Character sheet: no duplicate exp/pot/gold row, stat base tags wrapped in .nowrap
    fireEvent.click(screen.getByTestId('tab-character'));
    const charSheet = screen.getByTestId('overlay-sheet-character');
    expect(screen.getByTestId('header-live-resources').textContent).toContain('实战经验 1200');
    expect(charSheet.textContent).not.toContain('实战经验 1200');
    expect(charSheet.textContent).not.toContain('潜能 80');
    expect(charSheet.textContent).not.toContain('银两');
    expect(charSheet.querySelectorAll('.nowrap').length).toBeGreaterThanOrEqual(4);

    // 2. Inventory sheet: equipped weapon omits duplicate bottom 卸下 button; unequipped robe keeps 穿戴; manual keeps pot & granularity
    fireEvent.click(screen.getByTestId('tab-inventory'));
    const invSheet = screen.getByTestId('overlay-sheet-inventory');
    expect(invSheet.textContent).toContain('兵器 · 青钢长剑（卸）');
    expect(screen.queryByTestId('equip-item-item_long_sword')).not.toBeInTheDocument();
    expect(screen.getByTestId('equip-item-item_armor_qingyan_robe').textContent).toBe('穿戴');
    expect(screen.getByTestId('inventory-manual-pot-line').textContent).toContain('潜能 80');
    expect(screen.getByTestId('inventory-manual-granularity-toggle').textContent).toContain('学满');
    expect(screen.getByTestId('inventory-manual-granularity-toggle').textContent).toContain('升1级');

    // 3. Help guide reflects basic-skill cap & spar combat growth
    fireEvent.click(screen.getByTestId('tab-more'));
    expect(screen.getByTestId('more-version-card')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('more-open-help'));
    const helpText = screen.getByTestId('help-guide-body').textContent ?? '';
    expect(helpText).toContain('向师父请教不卡基本功');
    expect(helpText).toContain('半数加战力与血内上限');
    expect(helpText).toContain('战后复原且涨经验与武功进度，越级破防感悟更深');

    // 4. NPC drawer uses pure 切磋, shows spar growth hint, and combat Row 2 加力 uses unified is-pill style
    fireEvent.click(screen.getByTestId('tab-jianghu'));
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    expect(screen.getByTestId('npc-learn-pot-line')).toBeInTheDocument();
    const sparBtn = screen.getAllByTestId('npc-action-START_COMBAT').find((el) => el.textContent === '切磋');
    expect(sparBtn).toBeDefined();
    expect(screen.getByTestId('npc-spar-growth-hint').textContent).toBe(
      '切磋点到为止、战后气血内息复原，亦可获历练与招意精进；决斗分生死，除恶赏丰',
    );

    fireEvent.click(sparBtn!);
    const fpCycleBtn = screen.getByTestId('combat-fp-plus-cycle');
    expect(fpCycleBtn.className).toContain('is-pill');

    store.getState().disposeTimers();
    await adapter.close();
  });
});
