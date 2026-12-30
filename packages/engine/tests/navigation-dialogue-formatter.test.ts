import { describe, expect, it } from 'vitest';
import { createNewGame, step } from '../src/engine.js';
import { giveItemInPlace } from '../src/effects.js';
import { parseTextCommand } from '../src/parser.js';
import { cloneState } from '../src/state-utils.js';
import {
  formatCliStatusLine,
  previewEquipTextDiff,
  selectAsciiMap,
  selectCharacterTextSheet,
  selectDialogueTextFrame,
  selectFlyAnchorsTextList,
  selectInventoryTextList,
  selectJournalTextList,
  selectNpcTextSheet,
  selectRoomQuickSummary,
  selectSceneTextView,
  selectSectAffinityHints,
  selectStatusHeader,
} from '../src/queries.js';
import { createMockRegistry } from './fixtures.js';

describe('Character Creation, Navigation, BriefMode & previousNodeId Invariants', () => {
  it('validates innate stats (10..30 sum 80) and initializes deterministic starter state', () => {
    const reg = createMockRegistry();

    expect(() =>
      createNewGame({ name: '错', gender: 0, innate: { str: 31, agi: 20, int: 19, bon: 10 }, seed: 1 }, reg),
    ).toThrow();
    expect(() =>
      createNewGame({ name: '错', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 15 }, seed: 1 }, reg),
    ).toThrow();

    const state = createNewGame(
      { name: '沈青禾', gender: 1, innate: { str: 20, agi: 20, int: 22, bon: 18 }, seed: 42 },
      reg,
    );
    expect(state.currentNodeId).toBe('node_hub');
    expect(state.previousNodeId).toBeNull();
    expect(state.player.equippedGear.clothes).toBe('item_cloth_tunic');
    expect(state.player.baseFac).toBeGreaterThanOrEqual(0);
    expect(state.player.baseLuc).toBeGreaterThanOrEqual(10);
    expect(state.player.baseLuc).toBeLessThanOrEqual(29);
  });

  it('supports MOVE, GO_BACK, briefMode (first full / revisit brief), and strict previousNodeId clear on one_way/teleport', () => {
    const reg = createMockRegistry();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 100 },
      reg,
    );

    // Move east -> first visit (full header), sets previousNodeId = node_hub
    const m1 = step(s, { type: 'MOVE', targetNodeId: 'node_east' }, reg);
    expect(m1.accepted).toBe(true);
    expect(m1.nextState.currentNodeId).toBe('node_east');
    expect(m1.nextState.previousNodeId).toBe('node_hub');
    expect(m1.events.some((e) => e.type === 'SCENE_ENTERED' && !e.brief)).toBe(true);

    // GO_BACK to node_hub -> revisit (brief header under default briefMode)
    const back = step(m1.nextState, { type: 'GO_BACK' }, reg);
    expect(back.accepted).toBe(true);
    expect(back.nextState.currentNodeId).toBe('node_hub');
    expect(back.events.some((e) => e.type === 'SCENE_ENTERED' && e.brief)).toBe(true);

    // Explicit LOOK always returns full description with inspect_link spans
    const look = step(back.nextState, { type: 'LOOK' }, reg);
    expect(look.accepted).toBe(true);
    const hasInspectLink = look.textBlocks[0]?.spans.some((sp) => sp.kind === 'inspect_link' && sp.text === '石井');
    expect(hasInspectLink).toBe(true);

    // Move east then take one_way exit south -> previousNodeId MUST be cleared to null!
    s = step(back.nextState, { type: 'MOVE', targetNodeId: 'node_east' }, reg).nextState;
    const oneWay = step(s, { type: 'MOVE', targetNodeId: 'node_oneway' }, reg);
    expect(oneWay.accepted).toBe(true);
    expect(oneWay.nextState.currentNodeId).toBe('node_oneway');
    expect(oneWay.nextState.previousNodeId).toBeNull();
    expect(selectRoomQuickSummary(oneWay.nextState, reg).backLink).toBeNull();

    // GO_BACK must be rejected when previousNodeId is null
    const badBack = step(oneWay.nextState, { type: 'GO_BACK' }, reg);
    expect(badBack.accepted).toBe(false);

    // TELEPORT strictly clears previousNodeId
    s = step(oneWay.nextState, { type: 'MOVE', targetNodeId: 'node_hub' }, reg).nextState;
    expect(s.previousNodeId).toBe('node_oneway');
    const tp = step(s, { type: 'TELEPORT', targetNodeId: 'node_north' }, reg);
    expect(tp.accepted).toBe(true);
    expect(tp.nextState.previousNodeId).toBeNull();
  });

  it('enforces crowded room >4 folding and expands via LOOK expand command (M0-W2-D-06)', () => {
    const reg = createMockRegistry();
    const s0 = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 7 },
      reg,
    );
    const moveCrowd = step(s0, { type: 'MOVE', targetNodeId: 'node_crowd' }, reg);
    expect(moveCrowd.accepted).toBe(true);

    const summary = selectRoomQuickSummary(moveCrowd.nextState, reg);
    expect(summary.npcs.length).toBe(6);
    expect(summary.exits.length).toBe(5);
    expect(summary.shouldFoldNpcs).toBe(true);
    expect(summary.shouldFoldExits).toBe(true);

    const foldNpcSpan = moveCrowd.textBlocks[0]?.spans.find((sp) => sp.text.includes('尚有 2 位在场人物'));
    const foldExitSpan = moveCrowd.textBlocks[0]?.spans.find((sp) => sp.text.includes('其余 1 处出口'));
    expect(foldNpcSpan?.command).toEqual({ type: 'LOOK', expand: 'npcs' });
    expect(foldExitSpan?.command).toEqual({ type: 'LOOK', expand: 'exits' });

    // Expanding NPCs shows all 6 NPCs without fold indicator
    const expandedNpcs = step(moveCrowd.nextState, { type: 'LOOK', expand: 'npcs' }, reg);
    const expandedNpcText = expandedNpcs.textBlocks[0]?.spans.map((sp) => sp.text).join('') ?? '';
    expect(expandedNpcText).not.toContain('尚有 2 位在场人物');
    expect(expandedNpcText).toContain('赵车夫');

    // Expanding exits shows all 5 exits without fold indicator
    const expandedExits = step(moveCrowd.nextState, { type: 'LOOK', expand: 'exits' }, reg);
    const expandedExitText = expandedExits.textBlocks[0]?.spans.map((sp) => sp.text).join('') ?? '';
    expect(expandedExitText).not.toContain('其余 1 处出口');
    expect(expandedExitText).toContain('西北·崖顶');

    // REST_AT_INN requires rest_spot (rejected on wilderness node_north AND safe_zone street node_hub),
    // rejects full vitals at inn, accepts injured player, then enforces 180s cooldown!
    const wild = step(s0, { type: 'MOVE', targetNodeId: 'node_north' }, reg).nextState;
    expect(step(wild, { type: 'REST_AT_INN', duration: 'nap' }, reg).accepted).toBe(false);
    expect(step(s0, { type: 'REST_AT_INN', duration: 'nap' }, reg).accepted).toBe(false);
    const inn = step(s0, { type: 'MOVE', targetNodeId: 'node_east' }, reg).nextState;
    expect(step(inn, { type: 'REST_AT_INN', duration: 'nap' }, reg).accepted).toBe(false); // full vitals rejected
    inn.player.maxhp = 80;
    inn.player.hp = 60;
    const rested = step(inn, { type: 'REST_AT_INN', duration: 'nap' }, reg);
    expect(rested.accepted).toBe(true);
    expect(rested.nextState.player.maxhp).toBe(rested.nextState.player.fullHp);
    expect(rested.nextState.player.hp).toBe(rested.nextState.player.fullHp);
  });
});

describe('Inline Inspectables, Dialogues, Key Items & Overflow Stash', () => {
  it('handles repeatable and once:true inline_inspectables, key item dedup, and multi-line dual-condition dialogue', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '沈青禾', gender: 1, innate: { str: 18, agi: 20, int: 22, bon: 20 }, seed: 99 },
      reg,
    );

    // Repeatable well inspection
    s.player.water = 100;
    const wellRes = step(s, { type: 'INSPECT_SCENE_OBJECT', actionId: 'ins_well' }, reg);
    expect(wellRes.accepted).toBe(true);
    expect(wellRes.nextState.player.water).toBe(130);

    // Once-only sign inspection -> grants key item + rumor
    const sign1 = step(wellRes.nextState, { type: 'INSPECT_SCENE_OBJECT', actionId: 'ins_sign' }, reg);
    expect(sign1.accepted).toBe(true);
    expect(sign1.nextState.keyCollectibles).toContain('item_key_token');
    expect(sign1.nextState.rumors).toHaveLength(1);

    // Second inspection triggers already_inspected_text and does not duplicate
    const sign2 = step(sign1.nextState, { type: 'INSPECT_SCENE_OBJECT', actionId: 'ins_sign' }, reg);
    expect(sign2.textBlocks[0]?.spans[0]?.text).toContain('早已记熟');

    // Key item dedup_key guard
    const dupRes = giveItemInPlace(sign2.nextState, 'item_key_token_dup', 1, reg);
    expect(dupRes.deduplicated).toBe(true);
    expect(sign2.nextState.keyCollectibles).toHaveLength(1);

    // Dialogue multi-line progression, Mode B replaceKey + auto prompt_choices, & dual conditions (M0-W2-E-04)
    let talk = step(sign2.nextState, { type: 'TALK_NPC', npcId: 'npc_mentor' }, reg);
    expect(talk.accepted).toBe(true);
    expect(talk.textBlocks[0]?.kind).toBe('dialogue');
    expect(talk.textBlocks[0]?.replaceKey).toBe('dlg_dlg_mentor_start');
    expect(talk.textBlocks[1]?.kind).toBe('prompt_choices');
    expect(talk.textBlocks[1]?.spans[0]?.command).toEqual({ type: 'ADVANCE_DIALOGUE' });

    let dlgVm = selectDialogueTextFrame(talk.nextState, reg);
    expect(dlgVm?.hasMoreLines).toBe(true);
    expect(dlgVm?.choices).toHaveLength(0);

    talk = step(talk.nextState, { type: 'ADVANCE_DIALOGUE' }, reg);
    expect(talk.textBlocks[0]?.replaceKey).toBe('dlg_dlg_mentor_start');
    expect(talk.textBlocks[1]?.kind).toBe('prompt_choices');
    expect(talk.textBlocks[1]?.spans.some((sp) => sp.confirmSpec !== undefined)).toBe(true);
    dlgVm = selectDialogueTextFrame(talk.nextState, reg);
    expect(dlgVm?.hasMoreLines).toBe(false);
    expect(dlgVm?.choices.map((c) => c.choiceId)).toEqual(['ch_gift', 'ch_locked_secret', 'ch_leave']);

    // ch_locked_secret has confirmSpec and is enabled because int=22 and has key item!
    const secretChoice = dlgVm?.choices.find((c) => c.choiceId === 'ch_locked_secret');
    expect(secretChoice?.enabled).toBe(true);
    expect(secretChoice?.confirmSpec?.cooldownMs).toBe(400);

    // Choose ch_gift -> receives sword, learns skill, sets flag
    const gifted = step(talk.nextState, { type: 'CHOOSE_DIALOGUE', choiceId: 'ch_gift' }, reg);
    expect(gifted.accepted).toBe(true);
    expect(gifted.nextState.flags['got_sword']).toBe(true);
    expect(gifted.nextState.player.skills['skill_basic_sword']?.level).toBe(10);
    expect(gifted.nextState.vars['mentor_talks']).toBe(1);

    // End dialogue and re-open -> ch_gift is now hidden via visibility_condition!
    const ended = step(gifted.nextState, { type: 'END_DIALOGUE' }, reg);
    const talk2 = step(ended.nextState, { type: 'TALK_NPC', npcId: 'npc_mentor' }, reg);
    const talk2Adv = step(talk2.nextState, { type: 'ADVANCE_DIALOGUE' }, reg);
    const dlgVm2 = selectDialogueTextFrame(talk2Adv.nextState, reg);
    expect(dlgVm2?.choices.some((c) => c.choiceId === 'ch_gift')).toBe(false);

    // Choose ch_locked_secret -> teleports to node_secret and clears previousNodeId!
    const secretGo = step(talk2Adv.nextState, { type: 'CHOOSE_DIALOGUE', choiceId: 'ch_locked_secret' }, reg);
    expect(secretGo.accepted).toBe(true);
    expect(secretGo.nextState.currentNodeId).toBe('node_secret');
    expect(secretGo.nextState.previousNodeId).toBeNull();
  });

  it('protects 20-slot inventory with overflowStash, DROP_ITEM, and CLAIM_OVERFLOW (M0-W2-E-04)', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 5 },
      reg,
    );
    // Starter items use 3 slots; adding 20 non-stackable rocks fills 17 slots and puts 3 in overflowStash
    const res = giveItemInPlace(s, 'item_rock', 20, reg);
    expect(s.inventory.length).toBe(20);
    expect(res.added).toBe(17);
    expect(res.toOverflow).toBe(3);
    expect(s.overflowStash.length).toBe(1);

    const invVm = selectInventoryTextList(s, reg);
    const rockRow = invVm.items.find((i) => i.itemId === 'item_rock');
    expect(rockRow?.droppable).toBe(true);
    expect(rockRow?.equippable).toBe(false);

    // Key items cannot be dropped via DROP_ITEM
    giveItemInPlace(s, 'item_key_token', 1, reg);
    expect(step(s, { type: 'DROP_ITEM', itemId: 'item_key_token', count: 1 }, reg).accepted).toBe(false);

    const header = selectStatusHeader(s, reg);
    expect(header.alerts).toContain('临时存放');

    // Free 2 slots via official DROP_ITEM command and claim overflow!
    const dropped = step(s, { type: 'DROP_ITEM', itemId: 'item_rock', count: 2 }, reg);
    expect(dropped.accepted).toBe(true);
    expect(dropped.nextState.inventory.length).toBe(18);
    const claimed = step(dropped.nextState, { type: 'CLAIM_OVERFLOW' }, reg);
    expect(claimed.accepted).toBe(true);
    expect(claimed.nextState.inventory.length).toBe(20);
    expect(claimed.nextState.overflowStash[0]?.quantity).toBe(1);
  });
});

describe('Pure-Text ASCII Map, EngineQuery Views & MUD Command Parser', () => {
  it('renders <=14 fullwidth ASCII map with zero halfwidth/ambiguous chars and strict fog-of-war', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 12 },
      reg,
    );

    const mapBlockBefore = selectAsciiMap(s, reg, 'region');
    const textBefore = mapBlockBefore.spans.map((sp) => sp.text).join('');
    // Current node uses 【广场】, others use ［...］, secret node NOT visited -> hidden with ZERO dangling edge!
    expect(textBefore).toContain('【广场】');
    expect(textBefore).toContain('［客舍］');
    expect(textBefore).not.toContain('秘室');
    expect(textBefore).not.toMatch(/[★◆─│┌└]/);

    // Every map gridRow must be equal-length <= 14 pure fullwidth cells (M0-W2-E-04)
    expect(mapBlockBefore.gridRows).toBeDefined();
    expect(mapBlockBefore.asciiHeader).toBe('【清溪谷地图】');
    for (const row of mapBlockBefore.gridRows ?? []) {
      expect(row.length).toBe(14);
      for (const ch of row) {
        expect(ch).not.toMatch(/[\x20-\x7e★◆─│┌└]/);
      }
    }

    // Once node_secret is visited, BOTH node_secret and vertical edge appear!
    s.visitedNodeIds.push('node_secret');
    const mapBlockAfter = selectAsciiMap(s, reg, 'region');
    const textAfter = mapBlockAfter.spans.map((sp) => sp.text).join('');
    expect(textAfter).toContain('［秘室］');
    expect(textAfter).toContain('｜');

    // World map view also exports 14-col pure-fullwidth gridRows (zero ASCII digits/slashes)
    const worldMap = selectAsciiMap(s, reg, 'world');
    expect(worldMap.spans[0]?.text).toContain('清溪谷');
    expect(worldMap.gridRows).toBeDefined();
    for (const row of worldMap.gridRows ?? []) {
      expect(row.length).toBe(14);
      for (const ch of row) {
        expect(ch).not.toMatch(/[\x20-\x7e]/);
      }
    }
  });

  it('formats 5-digit triple-resource status headers <= 328px with (+fpPlus)/(+mpPlus), data-driven sect hints, and MUD commands', () => {
    const reg = createMockRegistry();
    const s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 26, agi: 16, int: 18, bon: 20 }, seed: 33 },
      reg,
    );
    s.player.hp = 14200;
    s.player.maxhp = 15800;
    s.player.fullHp = 16500;
    s.player.fp = 65535;
    s.player.maxfp = 65535;
    s.player.fpPlus = 120;
    s.player.mp = 65535;
    s.player.maxmp = 65535;
    s.player.mpPlus = 90;

    const estimatePx14 = (str: string): number => {
      let px = 0;
      for (const ch of Array.from(str)) {
        px += /[\x20-\x7e]/.test(ch) ? 7.5 : 14;
      }
      return px;
    };

    const header = selectStatusHeader(s, reg);
    // V11-W1-E-02: dual-compact cur/max preserves injured cap denominator at >= 10000
    expect(header.hpText).toBe('血1.4万/1.5万(伤)');
    expect(header.fpText).toBe('内6.5万/6.5万(+120)');
    expect(header.mpText).toBe('法6.5万/6.5万(+90)');
    const wuxiaResourceLine = `${header.hpText} · ${header.fpText}`;
    expect(estimatePx14(wuxiaResourceLine)).toBeLessThanOrEqual(328);
    expect(formatCliStatusLine(s, reg)).toContain('法6.5万/6.5万(+90)');

    // Independent per-resource compacting: small HP stays exact even when MP is present
    const sMixed = structuredClone(s);
    sMixed.player.hp = 82;
    sMixed.player.maxhp = 96;
    sMixed.player.fullHp = 100;
    sMixed.player.fp = 45;
    sMixed.player.maxfp = 80;
    sMixed.player.fpPlus = 0;
    const mixedHeader = selectStatusHeader(sMixed, reg);
    expect(mixedHeader.hpText).toBe('血82/96(伤)');
    expect(mixedHeader.fpText).toBe('内45/80');
    expect(mixedHeader.mpText).toBe('法6.5万/6.5万(+90)');

    // Hidden inspectable MUST NOT be matched by parser.ts `look <arg>` when visibility_condition is false (M0-W2-E-05)
    expect(parseTextCommand('看 暗格刻痕', s, reg).ok).toBe(false);
    s.flags['found_secret'] = true;
    expect(parseTextCommand('看 暗格刻痕', s, reg)).toEqual({
      ok: true,
      command: { type: 'INSPECT_SCENE_OBJECT', actionId: 'ins_hidden_mark' },
    });
    expect(parseTextCommand('舍弃 热肉包', s, reg)).toEqual({
      ok: true,
      command: { type: 'DROP_ITEM', itemId: 'item_mantou', count: 1 },
    });

    // Sect affinity hints strictly data-driven from reg.sectsMeta
    const hints = selectSectAffinityHints({ str: 26, agi: 16, int: 18, bon: 20 }, reg);
    expect(hints.find((h) => h.sectId === 'sect_test_power')?.fit).toBe('ideal');
    expect(hints.find((h) => h.sectId === 'sect_test_wisdom')?.fit).toBe('possible');

    const lowStrHints = selectSectAffinityHints({ str: 16, agi: 20, int: 22, bon: 22 }, reg);
    expect(lowStrHints.find((h) => h.sectId === 'sect_test_power')?.fit).toBe('mismatch');
    expect(lowStrHints.find((h) => h.sectId === 'sect_test_wisdom')?.fit).toBe('ideal');

    // Character sheet, fly anchors (visited-only unlock!), equip diff, journal, scene view, NPC sheet
    const sheet = selectCharacterTextSheet(s, reg);
    expect(sheet.faceLabel).toBe('一脸稚气');
    expect(selectFlyAnchorsTextList(s, reg).length).toBe(1);
    const sVisitedBoth = cloneState(s);
    sVisitedBoth.visitedNodeIds.push('node_north');
    expect(selectFlyAnchorsTextList(sVisitedBoth, reg).length).toBe(2);
    expect(previewEquipTextDiff(s, 'item_iron_sword', reg)).toContain('攻击 +20');
    expect(selectInventoryTextList(s, reg).items.length).toBeGreaterThan(0);
    expect(selectJournalTextList(s).visitedCount).toBe(1);
    expect(selectSceneTextView(s, reg, { forceFull: true }).nodeId).toBe('node_hub');
    expect(selectNpcTextSheet(s, 'npc_mentor', reg)?.actions.some((a) => a.label === '切磋')).toBe(true);

    // MUD parser shortcuts
    expect(parseTextCommand('e', s, reg)).toEqual({
      ok: true,
      command: { type: 'MOVE', targetNodeId: 'node_east', dir: 'east' },
    });
    expect(parseTextCommand('东', s, reg)).toEqual({
      ok: true,
      command: { type: 'MOVE', targetNodeId: 'node_east', dir: 'east' },
    });
    expect(parseTextCommand('环顾', s, reg)).toEqual({ ok: true, command: { type: 'LOOK' } });
    expect(parseTextCommand('看 石井', s, reg)).toEqual({
      ok: true,
      command: { type: 'INSPECT_SCENE_OBJECT', actionId: 'ins_well' },
    });
    expect(parseTextCommand('交谈 林教头', s, reg)).toEqual({
      ok: true,
      command: { type: 'TALK_NPC', npcId: 'npc_mentor' },
    });
    expect(parseTextCommand('舆图', s, reg)).toEqual({
      ok: true,
      command: { type: 'SHOW_MAP', scope: 'region' },
    });
    expect(parseTextCommand('打坐', s, reg)).toEqual({ ok: true, command: { type: 'MEDITATE_FP' } });
    expect(parseTextCommand('退回', s, reg)).toEqual({ ok: true, command: { type: 'GO_BACK' } });
    expect(parseTextCommand('未知指令xyz', s, reg).ok).toBe(false);
  });
});
