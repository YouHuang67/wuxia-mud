import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import {
  cloneState,
  computeFullFp,
  computeFullHp,
  derivePlayerStats,
  formatCompactNumber,
  selectCharacterTextSheet,
  syncPlayerDerivedCaps,
  type GameState,
  type IdleRateSnapshot,
} from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import { createGameStore, formatIdleRateSummary } from '../src/store/gameStore.js';
import { WuxiaGuideBody } from '../src/ui/VersionUpdateBar.js';

const WUXIA_WORLD_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/wuxia-world.bundle.json',
);

function loadWorldRegistry(): ContentRegistry {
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

function buildMultiSectMasterState(base: GameState): GameState {
  const st = cloneState(base);
  st.currentNodeId = 'yuntai_hall';
  st.player.sectId = 'sect_xuanzhen';
  st.player.teacherId = 'npc_p2_yuntai_xuanwei';
  st.player.exp = 1_500_000;
  st.player.potential = 80_000;
  st.player.age = 28;
  st.player.skills = {
    basic_force: { level: 220, progress: 0 },
    basic_dodge: { level: 220, progress: 0 },
    basic_unarmed: { level: 220, progress: 0 },
    basic_sword: { level: 220, progress: 0 },
    basic_blade: { level: 220, progress: 0 },
    basic_parry: { level: 220, progress: 0 },
    skill_literacy: { level: 120, progress: 0 },
    skill_xuanzhen_liangyi_force: { level: 220, progress: 0 },
    skill_bagua_zhenyue_force: { level: 180, progress: 0 },
    skill_lingxue_hanyu_force: { level: 160, progress: 0 },
    skill_guiyuan_force: { level: 80, progress: 0 },
    skill_xuanzhen_tayun_step: { level: 220, progress: 0 },
    skill_bagua_tagang_step: { level: 180, progress: 0 },
    skill_lingxue_jinghong_step: { level: 160, progress: 0 },
    skill_xiaoyao_liufeng_step: { level: 120, progress: 0 },
    skill_xuanzhen_liangyi_fist: { level: 220, progress: 0 },
    skill_bagua_dingyue_palm: { level: 180, progress: 0 },
    skill_lingxue_shuofeng_claw: { level: 160, progress: 0 },
    skill_xiaoyao_pojun_fist: { level: 140, progress: 0 },
    skill_xuanzhen_liangyi_sword: { level: 220, progress: 0 },
    skill_bagua_kaishan_blade: { level: 180, progress: 0 },
    skill_lingxue_hanmei_sword: { level: 160, progress: 0 },
    skill_qingfeng_sword: { level: 80, progress: 0 },
  };
  st.player.equippedSkills = {
    weapon: 'skill_xuanzhen_liangyi_sword',
    unarmed: 'skill_xuanzhen_liangyi_fist',
    dodge: 'skill_xuanzhen_tayun_step',
    force: 'skill_xuanzhen_liangyi_force',
    parry: 'skill_xuanzhen_liangyi_sword',
    magic: null,
  };
  st.inventory = [{ itemId: 'item_long_sword', quantity: 1 }];
  st.player.equippedGear.weapon = 'item_long_sword';
  st.player.maxfp = 2600;
  st.player.fp = 2600;
  return st;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('v1.1.2 Wave 2: cross-sect mastery minimal pure-text UI, extraFullFp preview, idle tag & ui_guide', () => {
  it('renders 2 mastery lines (omitting +0) on character sheet, 1 mastery line on skills sheet, and extraFullFp-aligned force previews', async () => {
    const reg = loadWorldRegistry();
    const adapter = new WebPlatformAdapter(`test_v112_multi_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '顾长风',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11201,
    });

    const masterState = buildMultiSectMasterState(store.getState().committedState!);
    await importState(store, adapter, reg, masterState);
    const liveState = store.getState().committedState!;
    const derived = derivePlayerStats(liveState.player, reg);
    const charVm = selectCharacterTextSheet(liveState, reg);

    expect(derived.mastery.excessCount).toBe(12);
    expect(derived.mastery.extraFullFp).toBeGreaterThan(300);
    expect(derived.mastery.idlePotPct).toBeGreaterThan(10);
    expect(charVm.masteryLines).toHaveLength(2);
    expect(charVm.masterySkillLine).toBeTruthy();

    const { container } = render(<App store={store} />);
    expect(container.querySelectorAll('svg, canvas, img')).toHaveLength(0);

    // 1) Character sheet: 2 mastery lines, zero +0 tokens, idle summary includes 博采+X%, and 4-stat rows have zero orphan middot separator
    fireEvent.click(screen.getByTestId('tab-character'));
    const charSheet = screen.getByTestId('overlay-sheet-character');
    const statRows = Array.from(charSheet.querySelectorAll('.rw'));
    expect(statRows).toHaveLength(2);
    for (const row of statRows) {
      const childTexts = Array.from(row.children).map((el) => el.textContent?.trim() ?? '');
      expect(childTexts).toHaveLength(2);
      expect(childTexts).not.toContain('·');
      expect(row.querySelectorAll('.ds')).toHaveLength(2);
    }
    const masteryNode = screen.getByTestId('char-mastery-lines');
    const lineDivs = Array.from(masteryNode.children);
    expect(lineDivs).toHaveLength(2);
    expect(lineDivs[0]?.textContent).toBe(charVm.masteryLines![0]);
    expect(lineDivs[1]?.textContent).toBe(charVm.masteryLines![1]);
    expect(masteryNode.textContent).toContain(`武学底蕴（兼修${derived.mastery.excessCount}门）：`);
    expect(masteryNode.textContent).toContain(`气血+${derived.mastery.extraFullHp}`);
    expect(masteryNode.textContent).toContain(`内限+${derived.mastery.extraFullFp}`);
    expect(masteryNode.textContent).toContain(`潜能+${derived.mastery.idlePotPct}%`);
    expect(masteryNode.textContent).not.toContain('+0');

    const charIdleText = screen.getByTestId('char-idle-rate-line').textContent ?? '';
    expect(charIdleText).toContain(`两仪归元功 +`);
    expect(charIdleText).toContain(` · 博采+${derived.mastery.idlePotPct}% · `);
    expect(charIdleText).not.toContain('（· ');

    // 2) Skills sheet: 1-line summary + force preview passes derived.mastery.extraFullFp
    fireEvent.click(screen.getByTestId('tab-skills'));
    const skillSummary = screen.getByTestId('skills-mastery-summary');
    expect(skillSummary.textContent).toBe(charVm.masterySkillLine);
    expect(skillSummary.textContent).toContain(`博采众长（兼修${derived.mastery.excessCount}门生效）`);
    expect(skillSummary.textContent).toContain(`潜能+${derived.mastery.idlePotPct}%`);
    expect(skillSummary.textContent).toContain('同系追赶+35%');

    const sheet = screen.getByTestId('overlay-sheet-skills');
    const sectCards = Array.from(sheet.querySelectorAll('.soft-card')).filter(
      (el) => !el.getAttribute('data-testid'),
    );
    const findCard = (name: string) =>
      sectCards.find((el) => el.querySelector('strong')?.textContent === name)!;

    const p = liveState.player;
    const expectedEquippedFp = computeFullFp(
      Math.floor(220 / 2) + 220,
      p.exp,
      p.age,
      p.baseBon,
      derived.mastery.extraFullFp,
    );
    const expectedEquippedHp = computeFullHp(
      Math.max(p.maxfp, expectedEquippedFp),
      p.age,
      derived.sectHpBonus,
    );
    const liangyiCard = findCard('两仪归元功');
    expect(liangyiCard.textContent).toContain(`可修内限${formatCompactNumber(expectedEquippedFp)}`);
    expect(liangyiCard.textContent).toContain(`满血可达${formatCompactNumber(expectedEquippedHp)}`);

    const expectedZhenyueFp = computeFullFp(
      Math.floor(220 / 2) + 180,
      p.exp,
      p.age,
      p.baseBon,
      derived.mastery.extraFullFp,
    );
    const expectedZhenyueDelta = expectedZhenyueFp - expectedEquippedFp;
    const zhenyueCard = findCard(reg.getSkill('skill_bagua_zhenyue_force')!.name);
    expect(zhenyueCard.textContent).toContain(
      `可修内限${formatCompactNumber(expectedZhenyueFp)}(${expectedZhenyueDelta})`,
    );
    const expectedZhenyueHp = computeFullHp(
      Math.max(p.maxfp, expectedZhenyueFp),
      p.age,
      derived.sectHpBonus,
    );
    const expectedZhenyueHpDelta = expectedZhenyueHp - expectedEquippedHp;
    expect(zhenyueCard.textContent).toContain(
      `满血可达${formatCompactNumber(expectedZhenyueHp)}(${expectedZhenyueHpDelta})`,
    );

    // 3) Partial multi-sect (only 1 excess force skill): omits +0 stats and omits empty stat line when bon===0
    const partialForceOnly = cloneState(masterState);
    partialForceOnly.player.skills = {
      basic_force: { level: 80, progress: 0 },
      skill_xuanzhen_liangyi_force: { level: 60, progress: 0 },
      skill_guiyuan_force: { level: 25, progress: 0 },
    };
    partialForceOnly.player.equippedSkills = {
      weapon: null,
      unarmed: null,
      dodge: null,
      force: 'skill_xuanzhen_liangyi_force',
      parry: null,
      magic: null,
    };
    await importState(store, adapter, reg, partialForceOnly);
    const partialDerived = derivePlayerStats(store.getState().committedState!.player, reg);
    expect(partialDerived.mastery.excessCount).toBe(1);
    expect(partialDerived.mastery.bon).toBe(0);
    expect(partialDerived.mastery.idlePotPct).toBe(0);
    expect(partialDerived.mastery.extraFullHp).toBeGreaterThan(0);
    expect(partialDerived.mastery.extraFullFp).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId('tab-character'));
    const partialNode = screen.getByTestId('char-mastery-lines');
    expect(partialNode.children).toHaveLength(1);
    expect(partialNode.textContent).toContain(`底蕴增幅：气血+${partialDerived.mastery.extraFullHp} · 内限+${partialDerived.mastery.extraFullFp}`);
    expect(partialNode.textContent).not.toContain('根骨');
    expect(partialNode.textContent).not.toContain('潜能');
    expect(partialNode.textContent).not.toContain('+0');

    fireEvent.click(screen.getByTestId('tab-skills'));
    const partialSkillSummary = screen.getByTestId('skills-mastery-summary').textContent ?? '';
    expect(partialSkillSummary).toBe('博采众长（兼修1门生效）：已汇入人物四维血内 · 同系追赶+35%');
    expect(partialSkillSummary).not.toContain('潜能+0%');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('completely hides mastery blocks on both character and skills sheets for single-sect 4-core and single T1 lv 20..26 all-zero bonus states', async () => {
    const reg = loadWorldRegistry();
    const adapter = new WebPlatformAdapter(`test_v112_hide_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '陆清霜',
      gender: 1,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11202,
    });

    // Case A: Single-sect 4-core (excessCount === 0)
    const singleSect = cloneState(store.getState().committedState!);
    singleSect.player.exp = 500_000;
    singleSect.player.skills = {
      basic_force: { level: 120, progress: 0 },
      basic_dodge: { level: 120, progress: 0 },
      basic_unarmed: { level: 120, progress: 0 },
      basic_sword: { level: 120, progress: 0 },
      skill_xuanzhen_liangyi_force: { level: 120, progress: 0 },
      skill_xuanzhen_tayun_step: { level: 120, progress: 0 },
      skill_xuanzhen_liangyi_fist: { level: 120, progress: 0 },
      skill_xuanzhen_liangyi_sword: { level: 120, progress: 0 },
    };
    singleSect.player.equippedSkills = {
      weapon: 'skill_xuanzhen_liangyi_sword',
      unarmed: 'skill_xuanzhen_liangyi_fist',
      dodge: 'skill_xuanzhen_tayun_step',
      force: 'skill_xuanzhen_liangyi_force',
      parry: 'skill_xuanzhen_liangyi_sword',
      magic: null,
    };
    await importState(store, adapter, reg, singleSect);

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('tab-character'));
    expect(screen.queryByTestId('char-mastery-lines')).toBeNull();
    expect(screen.getByTestId('overlay-sheet-character').textContent).not.toContain('武学底蕴');
    expect(screen.getByTestId('char-idle-rate-line').textContent).not.toContain('博采+');

    fireEvent.click(screen.getByTestId('tab-skills'));
    expect(screen.queryByTestId('skills-mastery-summary')).toBeNull();
    expect(screen.getByTestId('overlay-sheet-skills').textContent).not.toContain('博采众长');

    // Case B: Single T1 non-force excess at lv 20 and lv 26 (excessCount === 1, all integer bonuses === 0)
    for (const lv of [20, 26]) {
      const zeroBonusExcess = cloneState(singleSect);
      zeroBonusExcess.player.skills['skill_qingfeng_sword'] = { level: lv, progress: 0 };
      await importState(store, adapter, reg, zeroBonusExcess);

      const m = derivePlayerStats(store.getState().committedState!.player, reg).mastery;
      expect(m.excessCount).toBe(1);
      expect(m.bon + m.agi + m.str + m.int + m.extraFullHp + m.extraFullFp + m.idlePotPct).toBe(0);

      fireEvent.click(screen.getByTestId('tab-character'));
      expect(screen.queryByTestId('char-mastery-lines')).toBeNull();
      expect(screen.getByTestId('overlay-sheet-character').textContent).not.toContain('武学底蕴');

      fireEvent.click(screen.getByTestId('tab-skills'));
      expect(screen.queryByTestId('skills-mastery-summary')).toBeNull();
      expect(screen.getByTestId('overlay-sheet-skills').textContent).not.toContain('博采众长');
    }

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('formats idle rate summary and rest drawer cleanly with and without active sect force (zero orphan leading middot)', async () => {
    const baseRates: IdleRateSnapshot = {
      realmIndex: 49,
      paceScale: 1,
      hasActiveSectForce: true,
      activeForceName: '两仪归元功',
      idleRateBonus: 0.3,
      forceEffectiveLevel: 245,
      forceMultiplier: 1.98,
      intMultiplier: 1.17,
      totalMultiplier: 2.32,
      bonusPct: 132,
      masteryPotPct: 23,
      basePotPerHour: 86000,
      baseExpPerHour: 79000,
      baseGoldPerHour: 565,
      potPerHour: 253771,
      expPerHour: 183394,
      goldPerHour: 565,
    };

    // Unit coverage across force/no-force & mastery/no-mastery & cap combinations (v1.1.4 compact numbers, no redundant age slogan)
    const withForce = formatIdleRateSummary(baseRates, { offline_cap_sec: 0, offline_advances_age: true });
    expect(withForce).toBe(
      '自动增长：实战经验 +18.3万/时 · 潜能 +25.3万/时（两仪归元功 +132% · 博采+23% · 离线不限时）',
    );
    expect(withForce).not.toContain('（· ');

    const withoutForce = formatIdleRateSummary(
      { ...baseRates, hasActiveSectForce: false, activeForceName: null, bonusPct: 17 },
      { offline_cap_sec: 0, offline_advances_age: true },
    );
    expect(withoutForce).toBe(
      '自动增长：实战经验 +18.3万/时 · 潜能 +25.3万/时（博采+23% · 离线不限时）',
    );
    expect(withoutForce).not.toContain('（· ');
    expect(withoutForce).not.toContain('· ·');

    const cappedNoForce = formatIdleRateSummary(
      { ...baseRates, hasActiveSectForce: false, activeForceName: null, masteryPotPct: 15 },
      { offline_cap_sec: 43200, offline_advances_age: false },
    );
    expect(cappedNoForce).toBe(
      '自动增长：实战经验 +18.3万/时 · 潜能 +25.3万/时（博采+15% · 12时封顶）',
    );

    const noMasteryNoForce = formatIdleRateSummary(
      { ...baseRates, hasActiveSectForce: false, activeForceName: null, masteryPotPct: 0 },
      { offline_cap_sec: 0, offline_advances_age: false },
    );
    expect(noMasteryNoForce).toBe(
      '自动增长：实战经验 +18.3万/时 · 潜能 +25.3万/时（离线不限时）',
    );

    // End-to-end Rest drawer verification in both equipped-force and unequipped-force states
    const reg = loadWorldRegistry();
    const adapter = new WebPlatformAdapter(`test_v112_rest_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '沈青羽',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 11203,
    });
    const st = buildMultiSectMasterState(store.getState().committedState!);
    await importState(store, adapter, reg, st);
    const expectedPct = derivePlayerStats(store.getState().committedState!.player, reg).mastery.idlePotPct;
    expect(expectedPct).toBeGreaterThan(0);

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('quick-cultivate-btn'));
    const restEquippedText = screen.getByTestId('rest-idle-rate-note').textContent ?? '';
    expect(restEquippedText).toContain('两仪归元功 +');
    expect(restEquippedText).toContain(` · 博采+${expectedPct}% · `);
    expect(restEquippedText).not.toContain('（· ');

    // Unequip force skill -> rest drawer must display （博采+X% · ...） with zero orphan leading middot
    act(() => {
      store.getState().dispatchCommand({ type: 'EQUIP_SKILL', slot: 'force', skillId: null });
    });
    const restNoForceText = screen.getByTestId('rest-idle-rate-note').textContent ?? '';
    expect(restNoForceText).toContain(`（博采+${expectedPct}% · 离线不限时`);
    expect(restNoForceText).not.toContain('两仪归元功');
    expect(restNoForceText).not.toContain('（· ');

    store.getState().disposeTimers();
    await adapter.close();
  });

  it('includes 博采众长 and 百兵通招增悟性 in wuxia-world ui_guide', () => {
    const reg = loadWorldRegistry();
    render(<WuxiaGuideBody raw={reg.bundle.ui_guide} />);
    const guide = screen.getByTestId('help-guide-body');
    expect(guide.querySelectorAll('.soft-card')).toHaveLength(6);
    expect(guide.textContent).toContain('博采众长');
    expect(guide.textContent).toContain('百兵通招增悟性');
    expect(guide.textContent).toContain('各门类除最高1门主修外');
  });
});
