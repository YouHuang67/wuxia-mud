import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import { describe, expect, it } from 'vitest';
import { createNewGame, step } from '../src/engine.js';
import { MAX_WXM1_LENGTH, decodeSaveCode, encodeSaveCode } from '../src/save.js';
import {
  explainConditions,
  selectAsciiMap,
  selectDialogueTextFrame,
  selectRestMenuPreview,
  selectSectAffinityHints,
  selectStatusHeader,
} from '../src/queries.js';

describe('Real Anping Demo Bundle End-to-End Integration', () => {
  it('runs a full M0 vertical slice against the compiled anping-demo.bundle.json', () => {
    const reg = loadAnpingDemoRegistry();
    expect(reg.nodes.length).toBeGreaterThanOrEqual(3);
    expect(reg.sectsMeta.length).toBe(7);
    expect(reg.getSectMeta('sect_tianshi')).toBeUndefined();
    expect(reg.getSectMeta('sect_wanshou')).toBeUndefined();
    expect(reg.getSectMeta('sect_bagua')?.gender_lock).toBe('male');
    expect(reg.getSectMeta('sect_huajian')?.gender_lock).toBe('female');

    // 1) Data-driven sect affinity hints on real 7 pure-wuxia sects
    const hints = selectSectAffinityHints({ str: 24, agi: 18, int: 20, bon: 18 }, reg);
    expect(hints.length).toBe(7);

    // 2) Create new game at anping_west
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 22, agi: 20, int: 20, bon: 18 }, seed: 20261228 },
      reg,
    );
    expect(s.currentNodeId).toBe('anping_west');

    // 3) Render real 14-col pure-fullwidth Anping ASCII map
    const mapBlock = selectAsciiMap(s, reg, 'region');
    const mapText = mapBlock.spans.map((sp) => sp.text).join('');
    expect(mapText).toContain('【镇西长街】');
    expect(mapText).toContain('［悦来客栈］');
    expect(mapText).toContain('［北郊林道］');
    expect(mapText).toContain('－－');
    expect(mapText).toContain('｜');
    for (const line of mapText.split('\n').slice(1, -1)) {
      expect(Array.from(line).length).toBeLessThanOrEqual(14);
    }

    // 4) Inspect well on anping_west (v0.1.2 Plan A: pure folklore narrative + rumor, ZERO water/hp/fp mutation)
    s.player.water = 50;
    const hpBeforeWell = s.player.hp;
    const fpBeforeWell = s.player.fp;
    const wellRes = step(s, { type: 'INSPECT_SCENE_OBJECT', actionId: 'drink_anping_well' }, reg);
    expect(wellRes.accepted).toBe(true);
    expect(wellRes.nextState.player.water).toBe(50);
    expect(wellRes.nextState.player.hp).toBe(hpBeforeWell);
    expect(wellRes.nextState.player.fp).toBe(fpBeforeWell);
    expect(wellRes.nextState.rumors.some((r) => r.id === 'rumor_anping_well')).toBe(true);

    // 5) Move east to anping_inn, inspect banner (adds second rumor) & open wooden chest (once: true)
    const moveInn = step(wellRes.nextState, { type: 'MOVE', targetNodeId: 'anping_inn' }, reg);
    expect(moveInn.accepted).toBe(true);
    expect(moveInn.nextState.previousNodeId).toBe('anping_west');

    const banner = step(moveInn.nextState, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_inn_banner' }, reg);
    expect(banner.accepted).toBe(true);
    expect(banner.nextState.rumors.length).toBe(2);

    const chest1 = step(banner.nextState, { type: 'INSPECT_SCENE_OBJECT', actionId: 'open_inn_wooden_chest' }, reg);
    expect(chest1.accepted).toBe(true);
    const goldAfterChest = chest1.nextState.player.gold;

    const chest2 = step(chest1.nextState, { type: 'INSPECT_SCENE_OBJECT', actionId: 'open_inn_wooden_chest' }, reg);
    expect(chest2.accepted).toBe(true);
    expect(chest2.nextState.player.gold).toBe(goldAfterChest);

    // 6) Return via GO_BACK to anping_west, talk to 周教头 & learn basic_sword
    s = step(chest2.nextState, { type: 'GO_BACK' }, reg).nextState;
    expect(s.currentNodeId).toBe('anping_west');

    const talk = step(s, { type: 'TALK_NPC', npcId: 'npc_wu_instructor' }, reg);
    expect(talk.accepted).toBe(true);
    const dlg = selectDialogueTextFrame(talk.nextState, reg);
    expect(dlg?.speakerName).toBe('周教头');
    s = step(talk.nextState, { type: 'END_DIALOGUE' }, reg).nextState;

    const learnRes = step(s, { type: 'LEARN_SKILL', npcId: 'npc_wu_instructor', skillId: 'basic_sword' }, reg);
    expect(learnRes.accepted).toBe(true);
    s = learnRes.nextState;

    // 7) Walk north to anping_north_road, verify unarmed novice sword-claim hint in dlg_evil_ruffian, & inspect milestone
    s = step(s, { type: 'MOVE', targetNodeId: 'anping_north_road' }, reg).nextState;
    const talkRuffianUnarmed = step(s, { type: 'TALK_NPC', npcId: 'npc_evil_ruffian' }, reg);
    expect(talkRuffianUnarmed.accepted).toBe(true);
    let ruffianState = talkRuffianUnarmed.nextState;
    ruffianState = step(ruffianState, { type: 'ADVANCE_DIALOGUE' }, reg).nextState;
    ruffianState = step(ruffianState, { type: 'ADVANCE_DIALOGUE' }, reg).nextState;
    const ruffianVm = selectDialogueTextFrame(ruffianState, reg);
    expect(ruffianVm?.visibleLines.some((line) => line.includes('青钢长剑'))).toBe(true);
    s = step(ruffianState, { type: 'END_DIALOGUE' }, reg).nextState;

    const stone = step(s, { type: 'INSPECT_SCENE_OBJECT', actionId: 'inspect_north_milestone' }, reg);
    expect(stone.accepted).toBe(true);
    s = stone.nextState;

    // 8) Exact item_jinchuang_yao healing check (M0-W2-D-02 / M0-W2-E-02):
    // age = 19 -> computeFullHp(0, 19) = 200; maxhp = 100, hp = 50 -> +25% maxhp (+50 => 150) and +25% hp (+50 => 100)!
    const healTestState = {
      ...s,
      player: {
        ...s.player,
        age: 19,
        fullHp: 200,
        maxhp: 100,
        hp: 50,
      },
    };
    const healedRes = step(healTestState, { type: 'USE_ITEM', itemId: 'item_jinchuang_yao' }, reg);
    expect(healedRes.accepted).toBe(true);
    expect(healedRes.nextState.player.maxhp).toBe(150);
    expect(healedRes.nextState.player.hp).toBe(100);

    // 9) Spar & active move with 疤面恶徒 -> assert ZERO unresolved {placeholders} across ALL blocks & beats (M0-W2-D-01 / M0-W2-E-01)
    s.player.skills['basic_sword'] = { level: 30, progress: 0 };
    s.player.skills['skill_qingfeng_sword'] = { level: 25, progress: 0 };
    s.player.skills['basic_force'] = { level: 30, progress: 0 };
    s.player.skills['skill_guiyuan_force'] = { level: 25, progress: 0 };
    s.player.equippedSkills.weapon = 'skill_qingfeng_sword';
    s.player.equippedSkills.force = 'skill_guiyuan_force';
    s.player.maxfp = 200;
    s.player.fp = 200;
    s.inventory.push({ itemId: 'item_long_sword', quantity: 1 });
    s = step(s, { type: 'EQUIP_ITEM', itemId: 'item_long_sword' }, reg).nextState;

    const combatStart = step(s, { type: 'START_COMBAT', npcId: 'npc_evil_ruffian', mode: 'spar' }, reg);
    s = combatStart.nextState;
    expect(s.activeCombat?.enemyId).toBe('npc_evil_ruffian');
    const statusInCombat = selectStatusHeader(s, reg);
    expect(statusInCombat.combatHeader?.enemyLine).toContain('疤面恶徒');

    const allCombatBlocks = [...combatStart.textBlocks];
    // Execute active martial move `act_liuyun_jici` first!
    if (s.activeCombat) {
      const spRes = step(s, { type: 'COMBAT_SPECIAL', activeId: 'act_liuyun_jici' }, reg);
      expect(spRes.accepted).toBe(true);
      allCombatBlocks.push(...spRes.textBlocks);
      s = spRes.nextState;
    }
    for (let i = 0; i < 40 && s.activeCombat; i += 1) {
      const atkRes = step(s, { type: 'COMBAT_ATTACK' }, reg);
      allCombatBlocks.push(...atkRes.textBlocks);
      s = atkRes.nextState;
    }
    expect(s.activeCombat).toBeNull();
    expect(allCombatBlocks.length).toBeGreaterThan(1);
    for (const blk of allCombatBlocks) {
      const fullStr = [
        ...blk.spans.map((sp) => sp.text),
        ...(blk.beats?.flatMap((b) => b.spans.map((sp) => sp.text)) ?? []),
      ].join('');
      expect(fullStr).not.toMatch(/\{[a-z_]+\}/i);
      expect(fullStr).not.toMatch(/[{}]/);
    }

    // 10) Encode WXM1 compact save code and roundtrip cleanly <= 3,000 chars
    const code = encodeSaveCode(s, {
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-28T00:30:00+08:00',
    });
    expect(code.length).toBeLessThanOrEqual(MAX_WXM1_LENGTH);
    const decoded = decodeSaveCode(code);
    expect(decoded.ok).toBe(true);
  });

  it('W2-ENG-P1-01: produces readable Chinese fallbacks (never bare "!") on frozen anping-demo without world_copy', () => {
    const reg = loadAnpingDemoRegistry();
    expect(reg.bundle.world_copy).toBeUndefined();
    let s = createNewGame(
      { name: '陆沉', gender: 0, innate: { str: 20, agi: 20, int: 20, bon: 20 }, seed: 20261227 },
      reg,
    );
    const assertReadable = (txt: string | undefined) => {
      expect(txt).toBeTruthy();
      expect(txt?.trim()).not.toBe('!');
      expect(txt).not.toContain('!');
      expect(txt).not.toMatch(/\{\d+\}/);
    };

    // 1) REST_AT_INN outside inn + LEARN_SKILL
    const restRej = step(s, { type: 'REST_AT_INN', duration: 'nap' }, reg);
    expect(restRej.accepted).toBe(false);
    assertReadable(restRej.rejectReason);

    const learnOk = step(s, { type: 'LEARN_SKILL', npcId: 'npc_wu_instructor', skillId: 'basic_sword' }, reg);
    expect(learnOk.accepted).toBe(true);
    assertReadable(learnOk.textBlocks.map((b) => b.spans.map((sp) => sp.text).join('')).join(''));
    s = learnOk.nextState;

    // 2) Move north -> spar -> MOVE rejected -> COMBAT_FLEE -> readable Chinese notices
    s = step(s, { type: 'MOVE', targetNodeId: 'anping_north_road' }, reg).nextState;
    s = step(s, { type: 'START_COMBAT', npcId: 'npc_evil_ruffian', mode: 'spar' }, reg).nextState;
    if (s.activeCombat) {
      const moveRej = step(s, { type: 'MOVE', targetNodeId: 'anping_west' }, reg);
      expect(moveRej.accepted).toBe(false);
      assertReadable(moveRej.rejectReason);

      const fleeRes = step(s, { type: 'COMBAT_FLEE' }, reg);
      expect(fleeRes.accepted).toBe(true);
      const fleeTxt = fleeRes.textBlocks.map((b) => b.spans.map((sp) => sp.text).join('')).join('');
      assertReadable(fleeTxt);
      expect(fleeTxt).toContain('疤面恶徒');
      s = fleeRes.nextState;
    }

    // 3) Rest preview healReqStr & explainConditions on demo bundle (zero dirty unpackMap key)
    s.player.maxhp = Math.max(1, s.player.fullHp - 20);
    const restPrev = selectRestMenuPreview(s, reg);
    assertReadable(restPrev.heal.disabledReason);
    const exps = explainConditions(s, { type: 'stat', key: 'exp', op: '>=', value: 500 }, reg);
    expect(exps.length).toBe(1);
    assertReadable(exps[0]?.label);
    expect(exps[0]?.label).toContain('500');
  });
});
