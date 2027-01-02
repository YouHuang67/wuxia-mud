import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { cloneState, syncPlayerDerivedCaps, type GameState } from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import { createGameStore } from '../src/store/gameStore.js';
import {
  collectCombatStatusItems,
  formatCompactStatusBadges,
} from '../src/ui/PureTextStatusHeader.js';
import { WuxiaGuideBody } from '../src/ui/VersionUpdateBar.js';

const WUXIA_WORLD_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/wuxia-world.bundle.json',
);
const ANPING_DEMO_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/anping-demo.bundle.json',
);
const TOKENS_CSS_PATH = path.resolve(process.cwd(), 'src/styles/tokens.css');

function loadBundle(filePath: string): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as ContentBundle;
  return createContentRegistry(raw);
}

async function importState(
  store: ReturnType<typeof createGameStore>,
  adapter: WebPlatformAdapter,
  reg: ContentRegistry,
  st: GameState,
  keepVitals = false,
) {
  syncPlayerDerivedCaps(st, reg);
  if (!keepVitals) {
    st.player.maxhp = st.player.fullHp;
    st.player.hp = st.player.maxhp;
  }
  await act(async () => {
    await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('v1.1.1 Wave 2: 4-tier WCAG AA palette, single-char tags, static zero-jump sort & preview formulas', () => {
  it('renders 4-tier colors/left-borders/tags, exact force/weapon/dodge/passive previews, Scheme A actives, and 0-jump static sort on skills sheet', async () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, 'utf8');
    expect(css).toContain('--acc: #7F500F;');

    const reg = loadBundle(WUXIA_WORLD_BUNDLE_PATH);
    const adapter = new WebPlatformAdapter(`test_v111_skills_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈云舟',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11101,
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    // Intentional mixed insertion order (T1 before T3, basic mixed) to prove static sort ignores insertion order
    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 800_000;
    st.player.potential = 50_000;
    st.player.age = 24;
    st.player.skills = {
      basic_parry: { level: 90, progress: 0 },
      basic_sword: { level: 100, progress: 0 },
      basic_blade: { level: 80, progress: 0 },
      basic_dodge: { level: 80, progress: 0 },
      basic_unarmed: { level: 80, progress: 0 },
      basic_force: { level: 100, progress: 0 },
      skill_literacy: { level: 60, progress: 0 },
      skill_qingfeng_sword: { level: 40, progress: 0 },
      skill_xuanzhen_qingshuang_blade: { level: 40, progress: 0 },
      skill_wuguan_yanhui_step: { level: 20, progress: 0 },
      skill_guiyuan_force: { level: 40, progress: 0 },
      skill_xiaoyao_liufeng_step: { level: 40, progress: 0 },
      skill_xuanzhen_liangyi_sword: { level: 90, progress: 0 },
      skill_xuanzhen_liangyi_force: { level: 80, progress: 0 },
      skill_chilian_xiayi_lore: { level: 100, progress: 0 },
      skill_xiaoyao_shixue_jin: { level: 60, progress: 0 },
      skill_huajian_zhuyan_art: { level: 50, progress: 0 },
    };
    st.player.equippedSkills = {
      weapon: 'skill_qingfeng_sword',
      unarmed: null,
      dodge: null,
      force: 'skill_xuanzhen_liangyi_force',
      parry: 'skill_qingfeng_sword',
      magic: null,
    };
    st.inventory = [{ itemId: 'item_long_sword', quantity: 1 }];
    st.player.equippedGear.weapon = 'item_long_sword';
    st.player.maxfp = 2000;
    st.player.fp = 2000;
    await importState(store, adapter, reg, st);

    const { container } = render(<App store={store} />);
    fireEvent.click(screen.getByTestId('tab-skills'));
    const sheet = screen.getByTestId('overlay-sheet-skills');
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);

    // Top equipped slots: tier classes + 有效N
    const forceSlot = screen.getByTestId('skill-slot-row-force');
    expect(forceSlot.querySelector('.sk-t3')?.textContent).toBe('两仪归元功');
    expect(forceSlot.textContent).toContain('有效130');
    const weaponSlot = screen.getByTestId('skill-slot-row-weapon');
    expect(weaponSlot.querySelector('.sk-t1')?.textContent).toBe('清风剑法');
    expect(weaponSlot.textContent).toContain('有效90');

    // Collect sect cards in DOM order
    const getSectCardNames = () =>
      Array.from(sheet.querySelectorAll('.soft-card'))
        .filter((el) => !el.getAttribute('data-testid'))
        .map((el) => el.querySelector('strong')?.textContent ?? '');
    const initialSectOrder = getSectCardNames();
    expect(initialSectOrder).toEqual([
      '两仪玄剑',
      '两仪归元功',
      '流风回雪步',
      '清风剑法',
      '清霜短刀',
      '归元吐纳功',
      '燕回步',
    ]);

    // Check tier classes, 2px/3px left borders, single-char slot tags & equip previews
    const sectCards = Array.from(sheet.querySelectorAll('.soft-card')).filter(
      (el) => !el.getAttribute('data-testid'),
    );
    const cardByName = (nm: string) =>
      sectCards.find((el) => el.querySelector('strong')?.textContent === nm)!;

    // T3 sword: sk-c3, sk-t3, [绝学·剑], positive delta vs 清风剑法, combat_prose.ss style word + 招势, shared formatActiveMoveMeta
    const xuanzhenSwordCard = cardByName('两仪玄剑');
    expect(xuanzhenSwordCard.className).toContain('sk-c3');
    expect(xuanzhenSwordCard.querySelector('strong.sk-t3')).not.toBeNull();
    expect(xuanzhenSwordCard.textContent).toContain('[绝学·剑]');
    expect(xuanzhenSwordCard.textContent).toContain('装后：有效修为 140(+50)');
    expect(xuanzhenSwordCard.textContent).toContain('攻守兼备（招势 110）');
    expect(xuanzhenSwordCard.textContent).not.toContain('伤+32');
    const swordActives = screen.getByTestId('skill-actives-line-skill_xuanzhen_liangyi_sword').textContent ?? '';
    expect(swordActives).toContain('绝招·柔剑缠锋（耗内40 · 调息4合）');
    expect(swordActives).toContain(reg.getSkill('skill_xuanzhen_liangyi_sword')!.actives[0]!.desc);
    expect(swordActives).toContain('绝招·云水连环剑（120级领悟 · 耗内65 · 调息3合 · 收招微滞）');
    expect(swordActives).toContain(reg.getSkill('skill_xuanzhen_liangyi_sword')!.actives[1]!.desc);
    expect(swordActives).not.toContain('装配即上场');

    // T2 dodge with kf_pp > 0 (流风回雪步): sk-c2, sk-t2, [上乘·轻], pure style prose (no 招势 scale on dodge)
    const liufengCard = cardByName('流风回雪步');
    expect(liufengCard.className).toContain('sk-c2');
    expect(liufengCard.querySelector('strong.sk-t2')).not.toBeNull();
    expect(liufengCard.textContent).toContain('[上乘·轻]');
    expect(liufengCard.textContent).toContain('步法轻灵 · 兼助稳守');
    expect(liufengCard.textContent).not.toContain('招势');

    // T1 weapon mismatch (清霜短刀 while holding sword): omit (+Δ), style word + 招势 BEFORE 需持刀
    const qingshuangCard = cardByName('清霜短刀');
    expect(qingshuangCard.className).not.toContain('sk-c2');
    expect(qingshuangCard.className).not.toContain('sk-c3');
    expect(qingshuangCard.querySelector('strong.sk-t1')).not.toBeNull();
    expect(qingshuangCard.textContent).toContain('[入门·刀]');
    const qsText = qingshuangCard.textContent ?? '';
    expect(qsText).toMatch(/装后：有效修为 80 · 稳重均衡（招势 56） · 需持刀/);
    expect(qsText).not.toMatch(/有效修为 80\([+-]\d+\)/);

    // T1 force when maxfp=2000 > projFullFp=1972: 内限1972(-400)（已修2000） · 满血可达1027(-93) · 挂机+15% · 平和绵长 (NO inversion!)
    const guiyuanCard = cardByName('归元吐纳功');
    expect(guiyuanCard.textContent).toContain('[入门·内]');
    expect(guiyuanCard.textContent).toContain('内限1972(-400)（已修2000）');
    expect(guiyuanCard.textContent).toContain('挂机+15%');
    expect(guiyuanCard.textContent).toContain('平和绵长');
    expect(guiyuanCard.textContent).not.toMatch(/满血可达\d+\(\+\d+\)/);

    // Basic group classic order + inline passives
    const basicGroup = screen.getByTestId('skills-basic-group-card');
    const basicIds = Array.from(basicGroup.querySelectorAll('[data-testid^="basic-skill-row-"]')).map(
      (el) => el.getAttribute('data-testid'),
    );
    expect(basicIds).toEqual([
      'basic-skill-row-basic_force',
      'basic-skill-row-basic_unarmed',
      'basic-skill-row-basic_sword',
      'basic-skill-row-basic_blade',
      'basic-skill-row-basic_dodge',
      'basic-skill-row-basic_parry',
    ]);
    expect(screen.getByTestId('basic-skill-row-basic_force').textContent).toContain('根骨+10');
    expect(screen.getByTestId('basic-skill-row-basic_force').textContent).toContain('· 进度 ');
    expect(screen.getByTestId('basic-skill-row-basic_unarmed').textContent).toContain('臂力+8');
    expect(screen.getByTestId('basic-skill-row-basic_dodge').textContent).toContain('敏捷+8');

    // Knowledge group: T2 ([上乘·学]) before T0 (读书识字), inline passives, and tier>0 progress on clean 2nd line without leading '· '
    const knowGroup = screen.getByTestId('skills-knowledge-group-card');
    const knowIds = Array.from(knowGroup.querySelectorAll('[data-testid^="knowledge-skill-row-"]')).map(
      (el) => el.getAttribute('data-testid'),
    );
    expect(knowIds.at(-1)).toBe('knowledge-skill-row-skill_literacy');
    const chilianRow = screen.getByTestId('knowledge-skill-row-skill_chilian_xiayi_lore');
    expect(chilianRow.textContent).toContain('[上乘·学]');
    expect(chilianRow.textContent).toContain('满血+');
    expect(chilianRow.textContent).not.toContain('· 进度');
    const shixueRow = screen.getByTestId('knowledge-skill-row-skill_xiaoyao_shixue_jin');
    expect(shixueRow.textContent).toContain('吸血');
    expect(shixueRow.querySelector('.sh-inf > .ds')?.textContent).toMatch(/^进度 \d+\/\d+ · 吸血\d+%$/);
    expect(screen.getByTestId('knowledge-skill-row-skill_huajian_zhuyan_art').textContent).toContain('容貌+5');
    expect(screen.getByTestId('knowledge-skill-row-skill_literacy').textContent).toContain('悟性+6');

    // Equipping & practicing must produce 0 jumps in static order
    fireEvent.click(screen.getByTestId('equip-skill-skill_xuanzhen_liangyi_sword'));
    expect(getSectCardNames()).toEqual(initialSectOrder);
    fireEvent.click(screen.getByTestId('skills-auto-equip-btn'));
    expect(getSectCardNames()).toEqual(initialSectOrder);

    // Verify dodge crossing 30 shows 解锁速行 when current dodge eff < 30
    const stDodge = cloneState(store.getState().committedState!);
    stDodge.player.skills = {
      basic_dodge: { level: 20, progress: 0 },
      skill_xiaoyao_liufeng_step: { level: 25, progress: 0 },
    };
    stDodge.player.equippedSkills = { weapon: null, unarmed: null, dodge: null, force: null, parry: null, magic: null };
    await importState(store, adapter, reg, stDodge);
    fireEvent.click(screen.getByTestId('tab-skills'));
    expect(screen.getByTestId('overlay-sheet-skills').textContent).toContain('解锁速行');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('orders 玄微真人 4-tier NPC teachable skills best-to-worst with T1~T3 single-dot prefixes, T0 classic 学 ·, and 0 jumps on repeated learn', async () => {
    const reg = loadBundle(WUXIA_WORLD_BUNDLE_PATH);
    const adapter = new WebPlatformAdapter(`test_v111_npc_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '清虚子',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11102,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'yuntai_hall';
    st.player.sectId = 'sect_xuanzhen';
    st.player.teacherId = 'npc_p2_yuntai_xuanwei';
    st.player.exp = 500_000;
    st.player.potential = 50_000;
    st.player.gold = 5000;
    st.player.skills = {
      basic_force: { level: 60, progress: 0 },
      basic_unarmed: { level: 60, progress: 0 },
      basic_sword: { level: 60, progress: 0 },
      basic_blade: { level: 60, progress: 0 },
      basic_dodge: { level: 60, progress: 0 },
      basic_parry: { level: 60, progress: 0 },
    };
    await importState(store, adapter, reg, st);

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_p2_yuntai_xuanwei'));
    const learnSec = screen.getByTestId('npc-learn-section');

    const getLearnIds = () =>
      Array.from(learnSec.querySelectorAll('.rs-ls > button')).map((b) =>
        b.getAttribute('data-testid'),
      );
    const beforeIds = getLearnIds();
    expect(beforeIds).toEqual([
      'learn-skill-skill_xuanzhen_liangyi_sword',
      'learn-skill-skill_xuanzhen_liangyi_fist',
      'learn-skill-skill_xuanzhen_liangyi_force',
      'learn-skill-skill_xuanzhen_tayun_step',
      'learn-skill-skill_xuanzhen_qingshuang_blade',
      'learn-skill-basic_force',
      'learn-skill-basic_unarmed',
      'learn-skill-basic_sword',
      'learn-skill-basic_blade',
      'learn-skill-basic_dodge',
      'learn-skill-basic_parry',
    ]);

    // Check non-color double encoding without double dots on T1~T3, and 学 · on T0
    const t3Btn = screen.getByTestId('learn-skill-skill_xuanzhen_liangyi_sword');
    expect(t3Btn.textContent).toContain('学 绝·两仪玄剑');
    expect(t3Btn.textContent).not.toContain('学 · 绝·');
    expect(t3Btn.querySelector('.sk-t3')).not.toBeNull();

    const t2Btn = screen.getByTestId('learn-skill-skill_xuanzhen_tayun_step');
    expect(t2Btn.textContent).toContain('学 上·踏云借风步');
    expect(t2Btn.querySelector('.sk-t2')).not.toBeNull();

    const t1Btn = screen.getByTestId('learn-skill-skill_xuanzhen_qingshuang_blade');
    expect(t1Btn.textContent).toContain('学 入·清霜短刀');
    expect(t1Btn.querySelector('.sk-t1')).not.toBeNull();

    const t0Btn = screen.getByTestId('learn-skill-basic_sword');
    expect(t0Btn.textContent).toContain('学 · 基本剑法');
    expect(t0Btn.querySelector('.sk-t0')).not.toBeNull();

    // Switch to 升1级 and learn repeatedly -> 0 jumps!
    fireEvent.click(screen.getByTestId('npc-learn-granularity-one_step'));
    fireEvent.click(t1Btn);
    fireEvent.click(t0Btn);
    fireEvent.click(t3Btn);
    expect(getLearnIds()).toEqual(beforeIds);

    store.getState().disposeTimers();
    await adapter.close();
  });
});

describe('v1.1.1 Wave 2: [新] badge full lifecycle, persistence across idle & multi-slot, legacy save & Ghost Badge safety', () => {
  it('lights on level 0->1, survives idle & slot save, stays lit on enter, single-dismisses on interact, clears on ALL leave paths, isolates slots, and filters ghosts', async () => {
    const reg = loadBundle(WUXIA_WORLD_BUNDLE_PATH);
    const dbName = `test_v111_new_${Date.now()}`;
    const adapter = new WebPlatformAdapter(dbName);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '林听雪',
      gender: 1,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11103,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.exp = 10_000;
    st.player.potential = 2000;
    st.player.gold = 500;
    st.player.skills = { basic_sword: { level: 20, progress: 0 }, basic_dodge: { level: 20, progress: 0 } };
    await importState(store, adapter, reg, st);

    render(<App store={store} />);
    expect(store.getState().newSkills).toEqual([]);
    expect(screen.getByTestId('tab-skills').textContent).toBe('武学');

    // Learn 2 new skills from 周教头 while NOT on skills overlay -> lights newSkills + bottom tab 武学 新 (no brackets)
    act(() => {
      store.getState().setBatchGranularity('one_step');
      store.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'skill_qingfeng_sword' });
      store.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'skill_wuguan_yanhui_step' });
    });
    expect(store.getState().newSkills).toEqual(['skill_qingfeng_sword', 'skill_wuguan_yanhui_step']);
    const tabSkills = screen.getByTestId('tab-skills');
    expect(tabSkills.textContent).toBe('武学新');
    expect(tabSkills.textContent).not.toContain('[新]');
    expect(tabSkills.querySelector('.sk-new')?.textContent).toBe('新');

    // Survives wall idle settlement
    act(() => {
      store.getState().settleIdleNow(Date.now() + 180_000);
    });
    expect(store.getState().newSkills).toEqual(['skill_qingfeng_sword', 'skill_wuguan_yanhui_step']);

    // Save snapshot into slot_1 before clearing auto slot
    await act(async () => {
      await store.getState().saveToManualSlot('slot_1');
    });

    // Enter skills page -> stays lit (does NOT clear immediately on enter!)
    fireEvent.click(tabSkills);
    const sheet = screen.getByTestId('overlay-sheet-skills');
    expect(store.getState().newSkills).toEqual(['skill_qingfeng_sword', 'skill_wuguan_yanhui_step']);
    expect(sheet.querySelectorAll('.sk-new')).toHaveLength(2);
    expect(tabSkills.querySelector('.sk-new')).toBeNull();

    // Single-dismiss on equipping 清风剑法 -> only 清风剑法 clears, 燕回步 stays lit
    fireEvent.click(screen.getByTestId('equip-skill-skill_qingfeng_sword'));
    expect(store.getState().newSkills).toEqual(['skill_wuguan_yanhui_step']);
    expect(sheet.querySelectorAll('.sk-new')).toHaveLength(1);

    // Leave via setActiveOverlay(null) -> batch clears and persists; reload does NOT resurrect
    act(() => {
      store.getState().setActiveOverlay(null);
    });
    expect(store.getState().newSkills).toEqual([]);
    await act(async () => {
      await store.getState().flushPendingSaveNow();
      await store.getState().loadFromSlot('auto');
    });
    expect(store.getState().newSkills).toEqual([]);

    // 4-slot isolation: loading slot_1 restores its independent unread newSkills!
    await act(async () => {
      await store.getState().loadFromSlot('slot_1');
    });
    expect(store.getState().newSkills).toEqual(['skill_qingfeng_sword', 'skill_wuguan_yanhui_step']);

    // Test ALL remaining leave-skills paths clear newSkills:
    // 1) setActiveOverlay('replay') early-return path
    act(() => {
      store.getState().setActiveOverlay('skills');
      store.getState().setActiveOverlay('replay');
    });
    expect(store.getState().newSkills).toEqual([]);

    // 2) openNpcFromDialogue path
    act(() => {
      store.getState().setActiveOverlay(null);
      store.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'skill_guiyuan_force' });
    });
    expect(store.getState().newSkills).toEqual(['skill_guiyuan_force']);
    act(() => {
      store.getState().setActiveOverlay('skills');
      store.getState().openNpcFromDialogue('npc_wu_instructor', 'learn');
    });
    expect(store.getState().newSkills).toEqual([]);

    // 3) dispatchCommand closing overlay (MOVE)
    act(() => {
      store.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'skill_wuguan_changquan' });
    });
    expect(store.getState().newSkills).toEqual(['skill_wuguan_changquan']);
    act(() => {
      store.getState().setActiveOverlay('skills');
      store.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_west', dir: 'east' });
    });
    expect(store.getState().newSkills).toEqual([]);

    // 4) returnToCreateScreen path (persisted before flush)
    act(() => {
      store.getState().dispatchCommand({ type: 'MOVE', targetNodeId: 'anping_wuguan', dir: 'west' });
      store.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'basic_unarmed' });
    });
    expect(store.getState().newSkills).toEqual(['basic_unarmed']);
    act(() => {
      store.getState().setActiveOverlay('skills');
    });
    await act(async () => {
      await store.getState().returnToCreateScreen();
    });
    expect(store.getState().newSkills).toEqual([]);
    await act(async () => {
      await store.getState().loadFromSlot('slot_1');
    });
    expect(store.getState().newSkills).toEqual([]);

    // Legacy v1.1.0 save (no newSkills field) & Ghost Badge intersection filter
    const rawLoaded = await adapter.loadSlot('slot_1');
    expect(rawLoaded.status).toBe('ok');
    if (rawLoaded.status === 'ok') {
      const legacyEnv = {
        ...rawLoaded.envelope,
        extensions: {
          wallIdle: {
            eventSeq: rawLoaded.envelope.state.eventSeq,
            lastTickWallMs: Date.now(),
            maxSeenWallMs: Date.now(),
            carry: [0, 0, 0],
            tabId: 'legacy_tab',
          },
        },
      };
      await adapter.writeRawSlotForTesting('slot_2', JSON.stringify(legacyEnv));
      await act(async () => {
        await store.getState().loadFromSlot('slot_2');
      });
      expect(store.getState().newSkills).toEqual([]);

      const ghostEnv = {
        ...rawLoaded.envelope,
        extensions: {
          wallIdle: {
            eventSeq: rawLoaded.envelope.state.eventSeq,
            lastTickWallMs: Date.now(),
            maxSeenWallMs: Date.now(),
            carry: [0, 0, 0],
            newSkills: ['skill_ghost_999', 'skill_qingfeng_sword', 'skill_qingfeng_sword', ''],
            tabId: 'ghost_tab',
          },
        },
      };
      await adapter.writeRawSlotForTesting('slot_3', JSON.stringify(ghostEnv));
      await act(async () => {
        await store.getState().loadFromSlot('slot_3');
      });
      expect(store.getState().newSkills).toEqual(['skill_qingfeng_sword']);
    }

    store.getState().disposeTimers();
    await adapter.close();
  });
});

describe('v1.1.1 Wave 2: OPT-B1 ui_guide, consecutiveFreeAutoTurns >= 5, #937 回稳 guardrail, switch copy & 3/4/6-special deck', () => {
  it('renders full 6-card ui_guide on wuxia-world and graceful fallback on anping-demo / empty raw', () => {
    const worldReg = loadBundle(WUXIA_WORLD_BUNDLE_PATH);
    const demoReg = loadBundle(ANPING_DEMO_BUNDLE_PATH);
    expect(worldReg.bundle.ui_guide).toBeTruthy();
    expect(demoReg.bundle.ui_guide).toBeUndefined();

    const { rerender } = render(<WuxiaGuideBody raw={worldReg.bundle.ui_guide} />);
    const full = screen.getByTestId('help-guide-body');
    expect(full.querySelectorAll('.soft-card')).toHaveLength(6);
    expect(full.textContent).toContain('一 · 四维属性与资历');

    rerender(<WuxiaGuideBody raw={demoReg.bundle.ui_guide} />);
    expect(screen.getByTestId('help-guide-body').textContent).toBe('玩法指南暂不可用。');

    rerender(<WuxiaGuideBody raw="   " />);
    expect(screen.getByTestId('help-guide-body').textContent).toBe('玩法指南暂不可用。');
  });

  it('T-CBT-02a & T-CBT-02b: allows 2~3+ free actions in a round without false 免合保护 interruption in balanced & classic_free', async () => {
    const reg = loadBundle(WUXIA_WORLD_BUNDLE_PATH);
    const adapter = new WebPlatformAdapter(`test_v111_cbt02_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '影刃',
      gender: 0,
      innate: { str: 20, agi: 22, int: 18, bon: 20 },
      seed: 11104,
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    // T-CBT-02a: 玄影门 dual free specials (踏影留痕 + 迷烟障目) continuous spar 5 bouts -> 0 免合保护!
    const baseState = cloneState(store.getState().committedState!);
    const stA = cloneState(baseState);
    stA.currentNodeId = 'anping_wuguan';
    stA.player.exp = 500_000;
    stA.player.skills = {
      basic_blade: { level: 120, progress: 0 },
      basic_dodge: { level: 120, progress: 0 },
      basic_force: { level: 120, progress: 0 },
      basic_parry: { level: 120, progress: 0 },
      skill_xuanying_duanchao_blade: { level: 120, progress: 0 },
      skill_xuanying_mizong_step: { level: 120, progress: 0 },
      skill_xuanying_cangming_force: { level: 120, progress: 0 },
    };
    stA.player.equippedSkills = {
      weapon: 'skill_xuanying_duanchao_blade',
      unarmed: null,
      dodge: 'skill_xuanying_mizong_step',
      force: 'skill_xuanying_cangming_force',
      parry: 'skill_xuanying_duanchao_blade',
      magic: null,
    };
    stA.inventory = [{ itemId: 'item_iron_blade', quantity: 1 }];
    stA.player.equippedGear.weapon = 'item_iron_blade';
    stA.player.maxfp = 2000;
    stA.player.fp = 2000;
    await importState(store, adapter, reg, stA);

    vi.useFakeTimers();
    act(() => {
      store.getState().startContinuousSpar('npc_wu_instructor', 5);
    });
    for (let i = 0; i < 60 && (store.getState().sparRun !== null || store.getState().committedState?.activeCombat !== null); i += 1) {
      act(() => {
        vi.advanceTimersByTime(600);
      });
    }
    vi.useRealTimers();
    expect(store.getState().sparRun).toBeNull();
    expect(store.getState().acMsg).toBeNull();
    const blockTextsA = store.getState().blocks.map((b) => b.spans.map((s) => s.text).join('')).join('\n');
    expect(blockTextsA).toContain('连磋完成');
    expect(blockTextsA).not.toContain('免合保护');

    // T-CBT-02b: classic_free injured player (free inhale) + 3 free specials (凝掌成锋 + 迷烟障目 + 踏影留痕 = 4 consecutive free actions + main turn)
    const stB = cloneState(baseState);
    stB.activeCombat = null;
    stB.config.combatFreeActionMode = 'classic_free';
    stB.currentNodeId = 'yuntai_hall';
    stB.player.exp = 500_000;
    stB.player.skills = {
      ...stA.player.skills,
      basic_unarmed: { level: 120, progress: 0 },
      skill_bagua_zhuanbu_palm: { level: 120, progress: 0 },
    };
    stB.player.equippedSkills = {
      weapon: null,
      unarmed: 'skill_bagua_zhuanbu_palm',
      dodge: 'skill_xuanying_mizong_step',
      force: 'skill_xuanying_cangming_force',
      parry: 'skill_bagua_zhuanbu_palm',
      magic: null,
    };
    stB.player.equippedGear.weapon = null;
    stB.player.maxfp = 2000;
    stB.player.fp = 1800;
    syncPlayerDerivedCaps(stB, reg);
    stB.player.maxhp = stB.player.fullHp;
    stB.player.hp = Math.floor(stB.player.fullHp * 0.45);
    await importState(store, adapter, reg, stB, true);

    vi.useFakeTimers();
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_p2_yuntai_xuanwei', mode: 'spar' });
      store.getState().startAutoCombat();
    });
    for (let i = 0; i < 12 && store.getState().autoCombatActive; i += 1) {
      act(() => {
        vi.advanceTimersByTime(300);
      });
    }
    vi.useRealTimers();
    expect(store.getState().acMsg).toBeNull();
    const combatTextsB = store.getState().blocks.map((b) => b.spans.map((s) => s.text).join('')).join('\n');
    expect(combatTextsB).not.toContain('免合保护');
    const replayR1 = store.getState().combatReplays[0]?.rounds[0]?.blocks.map((b) => b.spans.map((s) => s.text).join('')).join('\n') ?? '';
    expect(replayR1).toContain('吸气');
    expect(replayR1).toContain('凝掌成锋');
    expect(replayR1).toContain('迷烟障目');
    expect(replayR1).toContain('踏影留痕');
    expect((store.getState().combatReplays[0]?.rounds.length ?? 0)).toBeGreaterThanOrEqual(2);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('T-CBT-05b & T-CBT-05c: stopping continuous spar during beat playback prevents next bout, and mid-spar reload restores round & preSpar', async () => {
    const reg = loadBundle(WUXIA_WORLD_BUNDLE_PATH);
    const adapter = new WebPlatformAdapter(`test_v111_cbt05_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '青衫',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11105,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.age = 20;
    st.player.exp = 80_000;
    st.player.maxfp = 1000;
    st.player.fp = 1000;
    st.player.skills = {
      basic_sword: { level: 60, progress: 0 },
      skill_qingfeng_sword: { level: 60, progress: 0 },
    };
    st.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    st.player.equippedSkills.parry = 'skill_qingfeng_sword';
    st.inventory = [{ itemId: 'item_long_sword', quantity: 1 }];
    st.player.equippedGear.weapon = 'item_long_sword';
    await importState(store, adapter, reg, st);
    store.getState().updatePreferences({ combatSpeed: 'beat' });

    // T-CBT-05b: Start 3-bout continuous spar in beat mode, advance until bout 1 ends while playing beats, then stopContinuousSpar
    vi.useFakeTimers();
    act(() => {
      store.getState().startContinuousSpar('npc_wu_instructor', 3);
    });
    for (let i = 0; i < 80; i += 1) {
      if (store.getState().committedState?.activeCombat === null && store.getState().isPlayingBeats) break;
      act(() => {
        vi.advanceTimersByTime(450);
      });
    }
    act(() => {
      store.getState().stopContinuousSpar();
    });
    expect(store.getState().sparRun).toBeNull();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    vi.useRealTimers();
    expect(store.getState().committedState?.activeCombat).toBeNull();

    // T-CBT-05c: Start spar from injured preHp (~430 HP), fight 1 round, reload auto slot -> restores 第N合 manual control, flee restores preSpar vitals
    vi.useRealTimers();
    store.getState().updatePreferences({ combatSpeed: 'instant' });
    const stC = cloneState(store.getState().committedState!);
    stC.player.maxhp = stC.player.fullHp;
    stC.player.hp = Math.max(400, stC.player.fullHp - 40);
    await importState(store, adapter, reg, stC, true);
    const preHp = store.getState().committedState!.player.hp;
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
      store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
    });
    expect(store.getState().committedState?.activeCombat).not.toBeNull();
    const savedRound = store.getState().committedState!.activeCombat!.round;
    expect(savedRound).toBeGreaterThanOrEqual(2);
    await act(async () => {
      await store.getState().flushPendingSaveNow();
      await store.getState().loadFromSlot('auto');
    });
    expect(store.getState().autoCombatActive).toBe(false);
    expect(store.getState().committedState?.activeCombat?.round).toBe(savedRound);
    act(() => {
      store.getState().dispatchCommand({ type: 'COMBAT_FLEE' });
    });
    expect(store.getState().committedState?.activeCombat).toBeNull();
    expect(store.getState().committedState?.player.hp).toBe(preHp);

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('guards multi-tab stale clearSkillsLeave against save clobbering (V111-W2-ENG-P1-01) and single-dismisses [新] on unequip (V111-W2-ENG-P2-01)', async () => {
    const reg = loadBundle(WUXIA_WORLD_BUNDLE_PATH);
    const adapter = new WebPlatformAdapter(`test_v111_multitab_${Date.now()}`);
    const tab1 = createGameStore(adapter, reg);
    const tab2 = createGameStore(adapter, reg);
    await tab1.getState().boot();
    await tab2.getState().boot();
    await tab1.getState().startNewGame({
      name: '双影',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11107,
    });

    const base = cloneState(tab1.getState().committedState!);
    base.currentNodeId = 'anping_wuguan';
    base.player.exp = 10_000;
    base.player.potential = 2000;
    base.player.gold = 500;
    base.player.skills = { basic_sword: { level: 20, progress: 0 }, basic_dodge: { level: 20, progress: 0 } };
    await importState(tab1, adapter, reg, base);

    // Tab 1 learns 2 skills (lights newSkills) and equips qingfeng_sword while NOT on skills (simulating combat switch)
    act(() => {
      tab1.getState().setBatchGranularity('one_step');
      tab1.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'skill_qingfeng_sword' });
      tab1.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'skill_wuguan_yanhui_step' });
      tab1.getState().dispatchCommand({ type: 'EQUIP_SKILL', slot: 'weapon', skillId: 'skill_qingfeng_sword' });
    });
    expect(tab1.getState().newSkills).toEqual(['skill_qingfeng_sword', 'skill_wuguan_yanhui_step']);

    // V111-W2-ENG-P2-01: Enter skills and click 卸下 (skillId: null) -> single-dismisses skill_qingfeng_sword, keeps skill_wuguan_yanhui_step
    act(() => {
      tab1.getState().setActiveOverlay('skills');
      tab1.getState().dispatchCommand({ type: 'EQUIP_SKILL', slot: 'weapon', skillId: null });
    });
    expect(tab1.getState().newSkills).toEqual(['skill_wuguan_yanhui_step']);
    await tab1.getState().flushPendingSaveNow();
    const seqTab1 = tab1.getState().committedState!.eventSeq;

    // Tab 2 loads the same auto slot and advances 3 steps ahead of Tab 1
    await tab2.getState().loadFromSlot('auto');
    act(() => {
      tab2.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'basic_sword' });
      tab2.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'basic_sword' });
      tab2.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'basic_sword' });
    });
    await tab2.getState().flushPendingSaveNow();
    const seqTab2 = tab2.getState().committedState!.eventSeq;
    expect(seqTab2).toBeGreaterThan(seqTab1);

    // V111-W2-ENG-P1-01 (Path A: setActiveOverlay): Stale Tab 1 closes skills overlay -> MUST NOT clobber Tab 2's save!
    act(() => {
      tab1.getState().setActiveOverlay(null);
    });
    await vi.waitFor(() => {
      expect(tab1.getState().committedState?.eventSeq).toBe(seqTab2);
    });
    await tab1.getState().flushPendingSaveNow();
    const afterOverlayLoad = await adapter.loadSlot('auto');
    expect(afterOverlayLoad.status === 'ok' && afterOverlayLoad.envelope.state.eventSeq).toBe(seqTab2);

    // V111-W2-ENG-P1-01 (Path B: returnToCreateScreen): Re-stage stale Tab 1 on skills with [新], Tab 2 advances further -> returnToCreateScreen MUST NOT clobber!
    act(() => {
      tab1.getState().setActiveOverlay('skills');
    });
    expect(tab1.getState().newSkills).toEqual(['skill_wuguan_yanhui_step']);
    act(() => {
      tab2.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'basic_dodge' });
      tab2.getState().runInstantBatch({ kind: 'learn', npcId: 'npc_wu_instructor', skillId: 'basic_dodge' });
    });
    await tab2.getState().flushPendingSaveNow();
    const seqTab2B = tab2.getState().committedState!.eventSeq;
    expect(seqTab2B).toBeGreaterThan(seqTab2);

    await tab1.getState().returnToCreateScreen();
    expect(tab1.getState().screen).toBe('create');
    const afterReturnLoad = await adapter.loadSlot('auto');
    expect(afterReturnLoad.status === 'ok' && afterReturnLoad.envelope.state.eventSeq).toBe(seqTab2B);

    tab1.getState().disposeTimers();
    tab2.getState().disposeTimers();
    await adapter.close();
  });

  it('#937 回稳 guardrail, mode-synced switch copy (balanced vs classic_free), and 3/4/6-special combat deck rendering', async () => {
    // Unit verification of #937 + v1.1.6 回稳 dual-card display (ranked after regular buffs)
    expect(
      collectCombatStatusItems(
        { playerStunRounds: 0, enemyStunRounds: 0 },
        '周教头',
        ['自身回稳(1合)', '周教头回稳(1合)'],
      ),
    ).toEqual([
      ['自身回稳(1合)', '暂免定身'],
      ['周教头回稳(1合)', '暂免定身'],
    ]);
    expect(
      collectCombatStatusItems(
        { playerStunRounds: 0, enemyStunRounds: 0, playerStunImmunityRounds: 1, enemyStunImmunityRounds: 1 },
        '周教头',
      ),
    ).toEqual([
      ['自身回稳(1合)', '暂免定身'],
      ['周教头回稳(1合)', '暂免定身'],
    ]);
    // Main dual cards compact badges now show 回稳 ranked after regular buffs
    expect(formatCompactStatusBadges(['自身回稳(1合)', '自身护体(2合)'], '周教头', true)).toEqual(['[护体2合]', '[回稳1合]']);
    expect(formatCompactStatusBadges(['周教头回稳(1合)'], '周教头', false)).toEqual(['[回稳1合]']);

    const reg = loadBundle(WUXIA_WORLD_BUNDLE_PATH);
    const adapter = new WebPlatformAdapter(`test_v111_deck_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '问剑',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11106,
    });
    store.getState().updatePreferences({ combatSpeed: 'instant' });

    // 3 specials (Anping sword: 流云疾刺, 燕掠轻身, 归元固气) + balanced mode switch copy + 回稳 drawer vs dual cards
    const st3 = cloneState(store.getState().committedState!);
    st3.currentNodeId = 'anping_wuguan';
    st3.player.exp = 10_000;
    st3.player.maxfp = 300;
    st3.player.fp = 300;
    st3.player.skills = {
      basic_sword: { level: 30, progress: 0 },
      basic_dodge: { level: 30, progress: 0 },
      basic_force: { level: 30, progress: 0 },
      skill_qingfeng_sword: { level: 25, progress: 0 },
      skill_wuguan_yanhui_step: { level: 20, progress: 0 },
      skill_guiyuan_force: { level: 20, progress: 0 },
      skill_wuguan_changquan: { level: 20, progress: 0 },
      skill_xuanzhen_qingshuang_blade: { level: 20, progress: 0 },
    };
    st3.player.equippedSkills = {
      weapon: 'skill_qingfeng_sword',
      unarmed: 'skill_wuguan_changquan',
      dodge: 'skill_wuguan_yanhui_step',
      force: 'skill_guiyuan_force',
      parry: 'skill_qingfeng_sword',
      magic: null,
    };
    st3.inventory = [{ itemId: 'item_long_sword', quantity: 1 }];
    st3.player.equippedGear.weapon = 'item_long_sword';
    await importState(store, adapter, reg, st3);

    const { container } = render(<App store={store} />);
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });

    // Inject enemy 回稳(1合) to verify UI dual card displays low-weight .span-parry 回稳 1合 while help drawer renders 暂免定身
    const withImm = cloneState(store.getState().committedState!);
    withImm.activeCombat!.enemyStunImmunityRounds = 1;
    await importState(store, adapter, reg, withImm);

    const row3 = screen.getByTestId('combat-specials-row');
    expect(row3.querySelectorAll('button')).toHaveLength(3);
    expect(row3.textContent).toContain('流云疾刺');
    expect(row3.textContent).toContain('燕掠轻身');
    expect(row3.textContent).toContain('归元固气');
    const enemyCardImm = screen.getByTestId('combat-enemy-line');
    expect(enemyCardImm.querySelector('.vs-sts > .span-parry')).toHaveTextContent('回稳 1合');

    // balanced mode switch copy + 回稳 description in combat-help-drawer
    fireEvent.click(screen.getByTestId('combat-help-btn'));
    const helpBal = screen.getByTestId('combat-help-drawer').textContent ?? '';
    expect(helpBal).toContain('战中切招·每合限1');
    expect(helpBal).toContain('周教头回稳(1合)：暂免定身');
    expect(helpBal).not.toMatch(/回稳\(1合\)：\s*$/);
    fireEvent.click(screen.getByTestId('combat-switch-btn'));
    expect(screen.getByTestId('combat-switch-drawer').textContent).toContain('每合限1次 · 不耗回合');

    // classic_free mode switch copy
    const stFree = cloneState(store.getState().committedState!);
    stFree.config.combatFreeActionMode = 'classic_free';
    await importState(store, adapter, reg, stFree);
    fireEvent.click(screen.getByTestId('combat-help-btn'));
    expect(screen.getByTestId('combat-help-drawer').textContent).toContain('战中切招·免合');
    fireEvent.click(screen.getByTestId('combat-switch-btn'));
    const swFree = screen.getByTestId('combat-switch-drawer').textContent ?? '';
    expect(swFree).toContain('不耗回合');
    expect(swFree).not.toContain('每合限1次');

    // 4 specials (玄真剑: 柔剑缠锋, 云水连环剑, 御风随势, 化气卸锋) + 6 specials when disarmed (with 武馆长拳 2 moves)
    const st4 = cloneState(store.getState().committedState!);
    st4.activeCombat = null;
    st4.player.exp = 1_200_000;
    st4.player.maxfp = 2000;
    st4.player.fp = 2000;
    st4.player.skills = {
      basic_sword: { level: 150, progress: 0 },
      basic_unarmed: { level: 150, progress: 0 },
      basic_dodge: { level: 150, progress: 0 },
      basic_force: { level: 150, progress: 0 },
      skill_xuanzhen_liangyi_sword: { level: 130, progress: 0 },
      skill_wuguan_changquan: { level: 30, progress: 0 },
      skill_xuanzhen_tayun_step: { level: 100, progress: 0 },
      skill_xuanzhen_liangyi_force: { level: 100, progress: 0 },
    };
    st4.player.equippedSkills = {
      weapon: 'skill_xuanzhen_liangyi_sword',
      unarmed: 'skill_wuguan_changquan',
      dodge: 'skill_xuanzhen_tayun_step',
      force: 'skill_xuanzhen_liangyi_force',
      parry: 'skill_xuanzhen_liangyi_sword',
      magic: null,
    };
    await importState(store, adapter, reg, st4);
    act(() => {
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });
    expect(screen.getByTestId('combat-specials-row').querySelectorAll('button')).toHaveLength(4);

    // Disarm state exposes 2 disabled sword + 2 enabled unarmed + 1 dodge + 1 force = 6 moves
    const st6 = cloneState(store.getState().committedState!);
    st6.activeCombat!.activeStatuses = [
      { id: 'st_disarm', side: 'player', kind: 'disarm', delta: -1, remainingRounds: 2, sourceName: '长袖拂兵' },
    ];
    await importState(store, adapter, reg, st6);
    const row6 = screen.getByTestId('combat-specials-row');
    expect(row6.querySelectorAll('button')).toHaveLength(6);
    expect(row6.textContent).toContain('已缴械');
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);

    store.getState().disposeTimers();
    await adapter.close();
  });
});
