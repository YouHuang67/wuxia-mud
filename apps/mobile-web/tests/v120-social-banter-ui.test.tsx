import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { cloneState, syncPlayerDerivedCaps, type TextBlock } from '@wuxia/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { createContentRegistry } from 'virtual:wuxia-world-url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import { WebPlatformAdapter } from '../src/platform/storage.js';
import { createGameStore } from '../src/store/gameStore.js';
import { renderTextBlock } from '../src/ui/TextBlockView.js';

const WUXIA_WORLD_BUNDLE_PATH = path.resolve(
  process.cwd(),
  '../../packages/content-schema/dist/wuxia-world.bundle.json',
);
const TOKENS_CSS_PATH = path.resolve(process.cwd(), 'src/styles/tokens.css');

function loadRegistry(): ContentRegistry {
  const raw = JSON.parse(fs.readFileSync(WUXIA_WORLD_BUNDLE_PATH, 'utf8')) as ContentBundle;
  return createContentRegistry(raw);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('v1.2.0 Wave 1 UI: .ct-q/.sn-q slots, at===1 anti-spoiler, lookAttitude, replay quote archiving & tokens.css completeness', () => {
  it('1) Renders .ct-q before/after beats with at===1 anti-spoiler guard and narration mode (no speaker/brackets)', () => {
    const baseTurn: TextBlock = {
      id: 'b_turn_1',
      seq: 1,
      kind: 'combat_turn',
      actorSide: 'enemy',
      spans: [{ kind: 'plain', text: '敌招来袭' }],
      beats: [
        { beatKind: 'opening', spans: [{ kind: 'plain', text: '第一拍起手' }] },
        { beatKind: 'impact', spans: [{ kind: 'damage', text: '第二拍受创' }] },
      ],
      quote: { sp: '周教头', pose: '眉头一皱', text: '好俊的身手！', at: 1 },
    };

    // at===1 with visibleBeatCount=1 (< beats.length=2) MUST hide .ct-q (anti-spoiler)
    const rEarly = render(renderTextBlock(baseTurn, false, false, false, true, null, () => {}, 1));
    expect(rEarly.queryByTestId('ct-q')).toBeNull();
    rEarly.unmount();

    // at===1 with visibleBeatCount=2 (>= beats.length=2) renders .ct-q AFTER beats
    const rFinal = render(renderTextBlock(baseTurn, false, false, false, true, null, () => {}, 2));
    const ctq = rFinal.getByTestId('ct-q');
    expect(ctq.textContent).toBe('周教头眉头一皱：「好俊的身手！」');
    expect(rFinal.container.firstElementChild?.lastElementChild).toBe(ctq);
    rFinal.unmount();

    // at===0 renders .ct-q BEFORE beats even on beat 1
    const rBefore = render(
      renderTextBlock(
        { ...baseTurn, quote: { sp: '周教头', text: '接我绝招！', at: 0 } },
        false,
        false,
        false,
        true,
        null,
        () => {},
        1,
      ),
    );
    expect(rBefore.container.firstElementChild?.firstElementChild).toBe(rBefore.getByTestId('ct-q'));
    rBefore.unmount();

    // narration===true (snow leopard) omits speaker prefix and 「」 brackets
    const rBeast = render(
      renderTextBlock(
        { ...baseTurn, quote: { narration: true, text: '雪豹喉间低吼，爪风扑面。', at: 0 } },
        false,
        false,
        false,
        true,
        null,
        () => {},
        1,
      ),
    );
    const bq = rBeast.getByTestId('ct-q');
    expect(bq.textContent).toBe('雪豹喉间低吼，爪风扑面。');
    expect(bq.querySelector('.q-sp')).toBeNull();
    rBeast.unmount();
  });

  it('2) Enforces exact .sn-q slot ordering for system_notice, prompt_choices, room_header, and dialogue', () => {
    // system_notice: settlement -> .sn-q -> .sn-st
    const noticeBlk: TextBlock = {
      id: 'b_sn',
      seq: 2,
      kind: 'system_notice',
      spans: [{ kind: 'plain', text: '切磋点到为止，你胜【周教头】，气血内力已如常复原。\n历练：实战经验 +100' }],
      quote: { sp: '周教头', text: '少侠好身手！' },
    };
    const rSn = render(renderTextBlock(noticeBlk, false, false, false, false, null, () => {}));
    const snRoot = rSn.container.firstElementChild!;
    const snText = snRoot.textContent ?? '';
    expect(snText.indexOf('切磋点到为止')).toBeLessThan(snText.indexOf('少侠好身手'));
    expect(snText.indexOf('少侠好身手')).toBeLessThan(snText.indexOf('历练：实战经验'));
    expect(snRoot.querySelector('.sn-q')).not.toBeNull();
    expect(snRoot.querySelector('.sn-st')?.textContent).toContain('历练：实战经验');
    rSn.unmount();

    // prompt_choices: .sn-q above choices
    const pcBlk: TextBlock = {
      id: 'b_pc',
      seq: 3,
      kind: 'prompt_choices',
      spans: [
        { kind: 'plain', text: '【黑风悍匪】倒地：' },
        { kind: 'entity_link', text: '［饶他一命］', command: { type: 'COMBAT_POST_CHOICE', decision: 'spare' } },
      ],
      quote: { sp: '黑风悍匪', text: '高人饶命！' },
    };
    const rPc = render(renderTextBlock(pcBlk, false, false, false, true, null, () => {}));
    const pcRoot = rPc.container.firstElementChild!;
    expect(pcRoot.firstElementChild).toBe(rPc.getByTestId('sn-q'));
    rPc.unmount();

    // room_header: .sn-q below body
    const rhBlk: TextBlock = {
      id: 'b_rh',
      seq: 4,
      kind: 'room_header',
      spans: [
        { kind: 'emphasis', text: '【悦来客栈】' },
        { kind: 'plain', text: '\n' },
        { kind: 'plain', text: '堂中茶香四溢。' },
      ],
      quote: { sp: '柳三娘', text: '今日镇外风声颇紧。' },
    };
    const rRh = render(renderTextBlock(rhBlk, false, false, true, false, null, () => {}));
    const rhRoot = rRh.container.firstElementChild!;
    expect(rhRoot.lastElementChild).toBe(rRh.getByTestId('sn-q'));
    rRh.unmount();

    // dialogue: .sn-q above body lines
    const dlgBlk: TextBlock = {
      id: 'b_dlg',
      seq: 5,
      kind: 'dialogue',
      spans: [
        { kind: 'emphasis', text: '【明心禅师】' },
        { kind: 'plain', text: '\n老衲在此静候多时。' },
      ],
      quote: { sp: '明心禅师', text: '归墟一别，施主别来无恙。' },
    };
    const rDlg = render(renderTextBlock(dlgBlk, false, false, false, false, null, () => {}));
    const dlgText = rDlg.container.textContent ?? '';
    expect(dlgText.indexOf('归墟一别')).toBeLessThan(dlgText.indexOf('老衲在此静候'));
    rDlg.unmount();
  });

  it('3) Renders inline lookAttitude in ContextQuickTextRow and archives opening/settlement quotes in gameStore combatReplays', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const reg = loadRegistry();
    const adapter = new WebPlatformAdapter(`test_v120_ui_${Date.now()}`);
    const store = createGameStore(adapter, reg);
    await store.getState().boot();
    await store.getState().startNewGame({
      name: '林清风',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: 12005,
    });

    const st = cloneState(store.getState().committedState!);
    st.currentNodeId = 'anping_wuguan';
    st.player.skills['basic_unarmed'] = { level: 90, progress: 0 };
    st.player.skills['basic_dodge'] = { level: 90, progress: 0 };
    st.player.skills['basic_parry'] = { level: 90, progress: 0 };
    syncPlayerDerivedCaps(st, reg);
    st.player.hp = st.player.fullHp;
    st.player.maxhp = st.player.fullHp;
    await act(async () => {
      await store.getState().importFromWxm1(adapter.exportWxm1Code(st, reg.contentHash));
    });

    render(<App store={store} />);
    fireEvent.click(screen.getByTestId('quick-npc-direct-npc_wu_instructor'));
    const lookEl = screen.getByTestId('quick-npc-sheet').querySelector('.npc-lk');
    expect(lookEl).not.toBeNull();
    expect(lookEl?.querySelector('.ms')).not.toBeNull();

    // Start spar & complete battle -> verify combatReplays archives opening & settlement quotes
    act(() => {
      store.getState().updatePreferences({ combatSpeed: 'instant' });
      store.getState().dispatchCommand({ type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' });
    });
    let guard = 0;
    while (store.getState().committedState?.activeCombat && guard < 30) {
      guard += 1;
      act(() => {
        store.getState().dispatchCommand({ type: 'COMBAT_ATTACK' });
      });
    }
    const replay = store.getState().combatReplays[0];
    expect(replay).toBeDefined();
    const allReplayBlocks = replay!.rounds.flatMap((r) => r.blocks);
    expect(allReplayBlocks.some((b) => b.kind === 'system_notice' && Boolean(b.quote))).toBe(true);
    const lastRound = replay!.rounds[replay!.rounds.length - 1]!;
    expect(lastRound.blocks.some((b) => b.kind === 'system_notice' && Boolean(b.quote))).toBe(true);
  });

  it('4) Verifies tokens.css variable completeness across :root, night, and terminal themes', () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, 'utf8');
    const allowedRuntimeVars = new Set(['--font-size-body', '--app-vh', '--fc']);
    const usedVars = new Set<string>();
    for (const m of css.matchAll(/var\(\s*(--[a-z0-9-]+)\b/g)) {
      const name = m[1]!;
      if (!allowedRuntimeVars.has(name)) usedVars.add(name);
    }
    expect(usedVars.size).toBeGreaterThan(0);

    const extractThemeDefs = (selectorRe: RegExp): Set<string> => {
      const match = selectorRe.exec(css);
      expect(match).not.toBeNull();
      const body = match![1]!;
      const defs = new Set<string>();
      for (const dm of body.matchAll(/(--[a-z0-9-]+)\s*:/g)) {
        defs.add(dm[1]!);
      }
      return defs;
    };

    const rootDefs = extractThemeDefs(/:root[^{]*\{([^}]+)\}/);
    const nightDefs = extractThemeDefs(/\[data-theme="night"\]\s*\{([^}]+)\}/);
    const termDefs = extractThemeDefs(/\[data-theme="terminal"\]\s*\{([^}]+)\}/);

    for (const v of usedVars) {
      expect(rootDefs.has(v), `Missing ${v} in :root`).toBe(true);
      expect(nightDefs.has(v), `Missing ${v} in [data-theme="night"]`).toBe(true);
      expect(termDefs.has(v), `Missing ${v} in [data-theme="terminal"]`).toBe(true);
    }

    // Required v1.2.0 quote card classes and terminal contrast hooks
    expect(css).toContain('.ct-q');
    expect(css).toContain('.sn-q');
    expect(css).toContain('.q-sp');
    expect(css).toContain('.sn-st');
    expect(css).toMatch(/\[data-theme="terminal"\]\s+\.ct-q\s*\{[^}]*var\(--bd\)/);
    expect(css).toMatch(/\[data-theme="terminal"\]\s+\.sn-q\s*\{[^}]*var\(--rt4\)/);
  });
});
