import { createNewGame, selectCombatTextDeck, step, type TextBlock } from '@wuxia/engine';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { describe, expect, it } from 'vitest';
import { renderCombatDeckMenu, renderTextBlock, type NumberedCliAction } from '../src/renderer.js';

describe('v1.1.4 Wave 1: CLI Renderer Stamp Brackets & Spar Copy', () => {
  it('wraps stamp spans in [...] on BOTH beats combat_turn (L50) and non-beats combat_turn (L88)', () => {
    const beatsBlock: TextBlock = {
      id: 'b_beats',
      seq: 1,
      kind: 'combat_turn',
      actorSide: 'player',
      spans: [],
      beats: [
        {
          beatKind: 'opening',
          spans: [{ kind: 'emphasis', text: '你 · 寒梅剑法' }],
        },
        {
          beatKind: 'exchange',
          spans: [{ kind: 'plain', text: '剑影斜挑，直取对手左肩。' }],
        },
        {
          beatKind: 'impact',
          applyFrameAtBeat: true,
          spans: [
            { kind: 'accent', text: '重创' },
            { kind: 'plain', text: '——步履渐乱。' },
            { kind: 'plain', text: ' ' },
            { kind: 'stamp', text: '敌垂危', meta: { severity: 'danger' } },
            { kind: 'plain', text: ' ' },
            { kind: 'stamp', text: '内伤', meta: { severity: 'warn' } },
          ],
        },
      ],
    };

    const beatsRendered = renderTextBlock(beatsBlock);
    expect(beatsRendered).toContain('〔定伤〕重创——步履渐乱。 [敌垂危] [内伤]');

    const flatPoisonBlock: TextBlock = {
      id: 'b_poison',
      seq: 2,
      kind: 'combat_turn',
      actorSide: 'enemy',
      spans: [
        { kind: 'damage', text: '体内余毒骤发' },
        { kind: 'plain', text: '——余毒攻心，经脉一阵刺痛。' },
        { kind: 'plain', text: ' ' },
        { kind: 'stamp', text: '毒发', meta: { severity: 'danger' } },
        { kind: 'plain', text: ' ' },
        { kind: 'stamp', text: '命悬一线', meta: { severity: 'danger' } },
      ],
    };

    const flatRendered = renderTextBlock(flatPoisonBlock);
    expect(flatRendered).toBe('体内余毒骤发——余毒攻心，经脉一阵刺痛。 [毒发] [命悬一线]');
  });

  it('renders pure-wuxia spar tip without 不掉血 in renderCombatDeckMenu', () => {
    const reg = loadAnpingDemoRegistry();
    let s = createNewGame(
      { name: '剑客', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 11488 },
      reg,
    );
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_wu_instructor', mode: 'spar' }, reg).nextState;
    const deck = selectCombatTextDeck(s, reg)!;
    const acc: NumberedCliAction[] = [];
    const menu = renderCombatDeckMenu(deck, acc);
    expect(menu).toContain('切磋点到为止（禁耗丹药，收手必成）');
    expect(menu).not.toContain('不掉血');
  });
});
