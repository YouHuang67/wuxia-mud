import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MAX_WXM1_LENGTH, sha256Hex } from '@wuxia/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { parseCliArgs, splitCommandScript } from '../src/cli.js';
import { CliGameSession } from '../src/session.js';

const tempDirs: string[] = [];

function makeTempSaveDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'wuxia-cli-golden-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

interface GoldenRunSummary {
  finalStateJson: string;
  transcriptHash: string;
  wxm1Code: string;
  fullTranscript: string;
}

function runEightStepGoldenPlaythrough(saveDir: string): GoldenRunSummary {
  const fixedIso = '2026-12-28T01:15:00+08:00';
  const session = new CliGameSession({
    seed: 20261227,
    playerName: '陆沉',
    saveDir,
    clockIso: () => fixedIso,
  });

  const outputs: string[] = [];
  const exec = (cmd: string): string => {
    const res = session.executeInput(cmd);
    outputs.push(`> ${cmd}\n${res.output}`);
    return res.output;
  };

  // Step 1: Opening full scene on anping_west (zero stat cheats, exp=0!)
  const openOut = session.open().output;
  outputs.push(openOut);
  expect(openOut).toContain('安平镇西街');
  expect(openOut).toContain('老水井');
  expect(openOut).toContain('周教头');

  // Step 2: Inspect well -> move east to inn -> inspect banner & once-only chest -> back (briefMode) -> look (full)
  const wellOut = exec('看 老水井');
  expect(wellOut).toContain('井水');

  const innOut = exec('东');
  expect(innOut).toContain('悦来客栈');
  expect(innOut).toContain('斑驳木箱');

  const flagOut = exec('看 旧酒旗');
  expect(flagOut).toContain('疤面恶徒');

  const chest1Out = exec('看 斑驳木箱');
  expect(chest1Out).toContain('金创药');
  const goldAfterChest = session.getState().player.gold;

  const chest2Out = exec('看 斑驳木箱');
  expect(chest2Out).toContain('空空如也');
  expect(session.getState().player.gold).toBe(goldAfterChest);

  const backOut = exec('退回');
  expect(backOut).toContain('安平镇西街');
  expect(backOut).toContain('在场 1 人'); // briefMode revisit compact header

  const lookFullOut = exec('环顾');
  expect(lookFullOut).toContain('老水井');

  // Step 3: Talk to 周教头 -> multi-line advance -> verify dual conditions -> claim sword & badge + learn guiyuan force
  const talkOut = exec('交谈 周教头');
  expect(talkOut).toContain('周教头');
  expect(talkOut).toContain('继续');

  const adv1 = exec('1'); // advance line 2
  expect(adv1).toContain('领受习武木牌与练手青钢剑');
  expect(adv1).toContain('不可选'); // ask_sword_essence locked until basic_sword >= 5

  // Choose #1: claim_starter_gear -> enters starter_granted node
  const claimed = exec('1');
  expect(claimed).toContain('青钢长剑');
  expect(session.getState().keyCollectibles).toContain('key_wuguan_badge');
  // Advance starter_granted -> return to start -> show_badge_secret is now visible!
  exec('1');
  const backStartOut = exec('1'); // back_to_start -> advances back to start
  expect(backStartOut).toContain('周教头');
  const startChoices2 = exec('1'); // advance lines in start
  expect(startChoices2).toContain('出示「武馆木牌」请益内家吐纳真诀');
  // Choice #2 is show_badge_secret (choice #1 is locked ask_sword_essence)
  exec('2');
  expect(session.getState().player.skills['skill_guiyuan_force']?.level).toBe(5);
  exec('end');

  // Equip sword & learn foundation skills (naturally hits exp>=lv^3/10 gate at lv 3 when exp=0!)
  expect(exec('装备 青钢长剑')).toContain('装备了【青钢长剑】');
  const learnInit = exec('请教 周教头 基本剑法 15');
  expect(learnInit).toContain('连续修炼');
  expect(session.getState().player.skills['basic_sword']?.level).toBe(3);
  exec('请教 周教头 基本内功 10');
  exec('请教 周教头 基本招架 10');
  exec('配招 weapon 基本剑法');
  exec('配招 force 归元吐纳功');

  // Step 4: Batch meditate (v0.1.2: 0-potential, no food/water interruption needed!)
  const medOut = exec('打坐 12');
  expect(medOut).toContain('连续修炼');
  expect(session.getState().player.maxfp).toBeGreaterThan(0);

  // Step 5: Render 14-column pure-fullwidth ASCII map (region & world)
  const regionMapOut = exec('舆图');
  expect(regionMapOut).toContain('【镇西长街】');
  expect(regionMapOut).toContain('［悦来客栈］');
  expect(regionMapOut).toContain('［北郊林道］');
  const mapGridLines = regionMapOut.split('\n').slice(2, -1);
  for (const line of mapGridLines) {
    expect(Array.from(line).length).toBe(14);
    expect(line).not.toMatch(/[\x20-\x7e★◆─│┌└]/);
  }
  const worldMapOut = exec('舆图 九州');
  expect(worldMapOut).toContain('安平镇');

  // Step 6: Walk north to 北郊林道, inspect milestone, spar 疤面恶徒 (preSpar restores exact vitals, zero kill/drops)
  const northOut = exec('北');
  expect(northOut).toContain('北郊林道');
  exec('看 界石残碑');

  const preSparHp = session.getState().player.hp;
  const preSparFp = session.getState().player.fp;
  const sparStartOut = exec('切磋 疤面恶徒');
  expect(sparStartOut).toContain('切磋较技');
  let guard = 0;
  let sawFourBeatTag = false;
  while (session.getState().activeCombat && guard < 40) {
    const turnOut = exec('普攻');
    if (turnOut.includes('〔起势〕') && turnOut.includes('〔定伤〕')) {
      sawFourBeatTag = true;
    }
    expect(turnOut).not.toMatch(/\{[a-z_]+\}/i);
    guard += 1;
  }
  expect(session.getState().activeCombat).toBeNull();
  expect(sawFourBeatTag).toBe(true);
  expect(session.getState().player.hp).toBe(preSparHp);
  expect(session.getState().player.fp).toBe(preSparFp);
  expect(session.getState().npcOverrides['npc_evil_ruffian']?.killed).not.toBe(true);

  // Step 7: Duel 疤面恶徒 directly (already at full HP/FP after preSpar restore!)
  const duelStartOut = exec('决斗 疤面恶徒');
  expect(duelStartOut).toContain('生死相搏');

  guard = 0;
  while (
    session.getState().activeCombat &&
    session.getState().activeCombat?.phase === 'active' &&
    guard < 40
  ) {
    if (session.getState().player.hp < 55) {
      exec('使用 金创药');
    }
    const turnOut = exec('普攻');
    expect(turnOut).not.toMatch(/\{[a-z_]+\}/i);
    guard += 1;
  }
  expect(session.getState().activeCombat?.phase).toBe('post_combat_choice');

  // Attempt raw `kill` -> MUST trigger two-step confirmation, NOT execute immediately!
  const confirmPrompt = exec('kill');
  expect(session.hasPendingConfirm()).toBe(true);
  expect(confirmPrompt).toContain('【高危确认】');
  expect(confirmPrompt).toContain('除暴安良');
  expect(session.getState().npcOverrides['npc_evil_ruffian']?.killed).not.toBe(true);

  // Cancel safely
  const cancelOut = exec('cancel');
  expect(session.hasPendingConfirm()).toBe(false);
  expect(cancelOut).toContain('已取消');
  expect(session.getState().activeCombat?.phase).toBe('post_combat_choice');

  // Now trigger kill and confirm -> settles morals +4, exp +60, marks killed!
  exec('劈');
  expect(session.hasPendingConfirm()).toBe(true);
  const killDone = exec('确认');
  expect(killDone).toContain('道德 +4');
  expect(session.getState().player.morals).toBe(132);
  expect(session.getState().player.exp).toBeGreaterThanOrEqual(60);
  expect(session.getState().npcOverrides['npc_evil_ruffian']?.killed).toBe(true);

  // After duel, if outer HP was lost eat steamed bun (+45 hp) & rest/auto-recover at inn
  if (session.getState().player.hp < session.getState().player.maxhp) {
    const eatOut = exec('使用 热肉包');
    expect(eatOut).toContain('肉包');
  }

  // Return to anping_west with real combat XP -> learn basic_sword to >= 5 -> unlock one-shot 清风剑法 -> verify no double reward -> practice!
  exec('南');
  if (session.getState().player.hp < session.getState().player.fullHp || session.getState().player.maxhp < session.getState().player.fullHp) {
    exec('东');
    const restOut = exec('调息');
    expect(restOut).toContain('客栈');
    exec('西');
  }
  exec('请教 周教头 基本剑法 25');
  expect(session.getState().player.skills['basic_sword']?.level ?? 0).toBeGreaterThanOrEqual(5);

  const advanceToChoices = (initialOut: string): string => {
    let cur = initialOut;
    let stepGuard = 0;
    while (cur.includes('［继续］') && stepGuard < 6) {
      cur = exec('1');
      stepGuard += 1;
    }
    return cur;
  };

  const swordChoices = advanceToChoices(exec('交谈 周教头'));
  expect(swordChoices).toContain('请教「清风剑法」破招要旨');
  exec('1'); // claim one-shot reward
  expect(session.getState().flags['flag_qingfeng_essence_taught']).toBe(true);
  expect(session.getState().player.skills['skill_qingfeng_sword']?.level).toBe(5);
  exec('end');

  // Verify second visit shows zero-reward review_sword_essence instead
  const reviewChoices = advanceToChoices(exec('交谈 周教头'));
  expect(reviewChoices).toContain('重温「清风剑法」破招要旨');
  expect(reviewChoices).not.toContain('请教「清风剑法」破招要旨');
  exec('end');

  // Equip 清风剑法 in weapon & parry, inspect NPC sheet via numbered menu, test fpplus/practice/drop/claim & pure-text sheets
  exec('配招 weapon 清风剑法');
  exec('配招 parry 清风剑法');
  exec('加力 2');
  exec('练功 清风剑法 1');
  exec('环顾');
  const npcSheetOut = exec('2'); // numbered menu #2 = 周教头 -> renders NpcTextVM sheet!
  expect(npcSheetOut).toContain('安平武馆总教习·周教头');
  expect(npcSheetOut).toContain('向师父学武');
  expect(exec('status')).toContain('陆沉');
  expect(exec('skills')).toContain('清风剑法');
  expect(exec('bag')).toContain('武馆木牌');
  expect(exec('journal')).toContain('疤面恶徒');
  expect(exec('help')).toContain('终端指令表');
  expect(exec('claim')).toContain('临时存放');

  // Step 8: Atomic save -> mutate -> load restore + WXM1 export/import roundtrip
  const saveOut = exec('save slot_golden');
  expect(saveOut).toContain('存档成功');

  const exportOut = exec('export');
  const wxm1Match = exportOut.match(/WXM1\.[A-Za-z0-9_-]+\.[0-9a-f]{8}/);
  expect(wxm1Match).not.toBeNull();
  const wxm1Code = wxm1Match?.[0] ?? '';
  expect(wxm1Code.length).toBeLessThanOrEqual(MAX_WXM1_LENGTH);

  // Move east to inn then load slot_golden -> returns to anping_west
  exec('东');
  expect(session.getState().currentNodeId).toBe('anping_inn');
  const loadOut = exec('load slot_golden');
  expect(loadOut).toContain('读档成功');
  expect(session.getState().currentNodeId).toBe('anping_west');

  // Import WXM1 into a brand-new session -> restores exact player & world state
  const importedSession = new CliGameSession({
    seed: 99999,
    saveDir,
    clockIso: () => fixedIso,
  });
  const importOut = importedSession.executeInput(`import ${wxm1Code}`).output;
  expect(importOut).toContain('密令导入成功');
  expect(importedSession.getState().currentNodeId).toBe(session.getState().currentNodeId);
  expect(importedSession.getState().player.morals).toBe(132);
  expect(importedSession.getState().player.exp).toBe(session.getState().player.exp);
  expect(importedSession.getState().npcOverrides['npc_evil_ruffian']?.killed).toBe(true);

  const quitRes = session.executeInput('quit');
  expect(quitRes.shouldExit).toBe(true);

  const fullTranscript = outputs.join('\n');
  return {
    finalStateJson: JSON.stringify(session.getState()),
    transcriptHash: sha256Hex(fullTranscript),
    wxm1Code,
    fullTranscript,
  };
}

describe('CLI Runner 8-Step Fixed-Seed Golden Replay & Arg Parser', () => {
  it('completes all 8 M0 vertical-slice steps deterministically with identical state, transcript hash, and WXM1 code across runs', () => {
    const dirA = makeTempSaveDir();
    const dirB = makeTempSaveDir();

    const runA = runEightStepGoldenPlaythrough(dirA);
    const runB = runEightStepGoldenPlaythrough(dirB);

    expect(runA.finalStateJson).toBe(runB.finalStateJson);
    expect(runA.wxm1Code).toBe(runB.wxm1Code);
    const normA = runA.fullTranscript.replaceAll(dirA, '<SAVE_DIR>');
    const normB = runB.fullTranscript.replaceAll(dirB, '<SAVE_DIR>');
    expect(sha256Hex(normA)).toBe(sha256Hex(normB));
  });

  it('parses CLI arguments cleanly including leading pnpm -- separator and --commands / --script flags', () => {
    expect(splitCommandScript('look,map;quit\nstatus')).toEqual(['look', 'map', 'quit', 'status']);

    const parsed1 = parseCliArgs([
      '--',
      '--non-interactive',
      '--seed',
      '42',
      '--name',
      '沈青禾',
      '--commands',
      'look,map,quit',
    ]);
    expect(parsed1.nonInteractive).toBe(true);
    expect(parsed1.seed).toBe(42);
    expect(parsed1.playerName).toBe('沈青禾');
    expect(parsed1.commands).toEqual(['look', 'map', 'quit']);

    const parsed2 = parseCliArgs(['--script', 'status;bag', '--save-dir', '/tmp/custom', '--help']);
    expect(parsed2.nonInteractive).toBe(true);
    expect(parsed2.commands).toEqual(['status', 'bag']);
    expect(parsed2.saveDir).toBe('/tmp/custom');
    expect(parsed2.showHelp).toBe(true);

    const parsedDemo = parseCliArgs(['--bundle', 'demo', '--commands', 'status']);
    expect(parsedDemo.bundle).toBe('demo');
    const parsedWorld = parseCliArgs(['--bundle', 'world', '--commands', 'status']);
    expect(parsedWorld.bundle).toBe('world');
  });

  it('supports v0.2.0 CLI short commands (配招 auto-equip, 自动 auto-combat) and apparent-age status rendering', () => {
    const dir = makeTempSaveDir();
    const session = new CliGameSession({
      seed: 20261229,
      playerName: '白话测试',
      saveDir: dir,
      clockIso: () => '2026-12-29T12:00:00+08:00',
    });

    session.open();
    const statusOut = session.executeInput('status').output;
    expect(statusOut).toContain('白话测试');
    expect(statusOut).toContain('道德');
    expect(statusOut).toContain('岁');

    // 0-arg 配招 triggers AUTO_EQUIP_BEST cleanly
    const autoEquipOut = session.executeInput('配招').output;
    expect(autoEquipOut).toContain('最优方案');

    // Novice inspecting 周教头 sees concealed realm fog (看不透深浅) + hint
    const mentorOut = session.executeInput('看 周教头').output;
    expect(mentorOut).toContain('看不透深浅');
    expect(mentorOut).toContain('实力远高于你');

    // Move north and run 自动 2 in spar combat
    session.executeInput('北');
    session.executeInput('切磋 疤面恶徒');
    const autoCombatOut = session.executeInput('自动 2').output;
    expect(autoCombatOut).toContain('〔起势〕');
    expect(session.getState().player.fpPlus).toBe(0);
  });
});
