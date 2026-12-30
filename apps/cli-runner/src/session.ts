import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentRegistry,
} from '@wuxia/content-schema';
import { loadAnpingDemoRegistry } from '@wuxia/content-schema/bundle';
import {
  createNewGame,
  decodeSaveCode,
  encodeSaveCode,
  formatCliStatusLine,
  parseTextCommand,
  reconcileStateWithRegistry,
  resolvePlayerItemDef,
  selectAsciiMap,
  selectCharacterTextSheet,
  selectCombatTextDeck,
  selectDialogueTextFrame,
  selectFlyAnchorsTextList,
  selectInventoryTextList,
  selectJournalTextList,
  selectNpcTextSheet,
  selectSceneTextView,
  selectSkillsTextList,
  step,
  stepBatch,
  type ConfirmSpec,
  type GameCommand,
  type GameState,
  type GenderCode,
  type InnateStats,
  type MeditateFpMode,
  type SkillSlotKey,
} from '@wuxia/engine';
import {
  renderCharacterSheet,
  renderCombatDeckMenu,
  renderHelpText,
  renderInventory,
  renderJournal,
  renderNpcSheet,
  renderSkillsList,
  renderTextBlock,
  type NumberedCliAction,
} from './renderer.js';
import {
  DEFAULT_CLI_SAVE_DIR,
  loadSlotWithBackupFallback,
  saveSlotAtomically,
} from './storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(
  __dirname,
  '../../../packages/content-schema/dist/wuxia-world.bundle.json',
);

export function loadCliBundleRegistry(bundle: 'demo' | 'world' = 'demo'): ContentRegistry {
  if (bundle === 'demo') {
    return loadAnpingDemoRegistry();
  }
  if (!fs.existsSync(WORLD_BUNDLE_PATH)) {
    throw new Error(
      `尚未找到正式世界数据包（${WORLD_BUNDLE_PATH}），请先运行 pnpm content:build 或改用 --bundle demo。`,
    );
  }
  const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as unknown;
  return createContentRegistry(assertValidContentBundle(raw));
}

export interface CliSessionOptions {
  registry?: ContentRegistry;
  bundle?: 'demo' | 'world';
  seed?: number;
  playerName?: string;
  gender?: GenderCode;
  innate?: InnateStats;
  saveDir?: string;
  clockIso?: () => string;
}

export interface CliTurnOutput {
  output: string;
  shouldExit: boolean;
  state: GameState;
}

const VALID_SKILL_SLOTS: ReadonlySet<string> = new Set([
  'unarmed',
  'weapon',
  'dodge',
  'force',
  'parry',
  'magic',
]);

const SLOT_ALIASES: Record<string, SkillSlotKey> = {
  unarmed: 'unarmed',
  拳脚: 'unarmed',
  weapon: 'weapon',
  兵刃: 'weapon',
  剑法: 'weapon',
  dodge: 'dodge',
  轻功: 'dodge',
  force: 'force',
  内功: 'force',
  parry: 'parry',
  招架: 'parry',
  magic: 'magic',
  道法: 'magic',
};

export class CliGameSession {
  private readonly reg: ContentRegistry;
  private readonly saveDir: string;
  private readonly clockIso: () => string;
  private state: GameState;
  private currentMenu: NumberedCliAction[] = [];
  private pendingConfirm: { command: GameCommand; spec: ConfirmSpec } | null = null;

  constructor(options: CliSessionOptions = {}) {
    this.reg = options.registry ?? loadCliBundleRegistry(options.bundle ?? 'demo');
    this.saveDir = options.saveDir ?? DEFAULT_CLI_SAVE_DIR;
    this.clockIso = options.clockIso ?? (() => new Date().toISOString());
    this.state = createNewGame(
      {
        name: options.playerName ?? '陆沉',
        gender: options.gender ?? 0,
        innate: options.innate ?? { str: 20, agi: 20, int: 22, bon: 18 },
        seed: options.seed ?? 20261227,
      },
      this.reg,
    );
  }

  getState(): GameState {
    return this.state;
  }

  getRegistry(): ContentRegistry {
    return this.reg;
  }

  getCurrentMenu(): readonly NumberedCliAction[] {
    return this.currentMenu;
  }

  hasPendingConfirm(): boolean {
    return this.pendingConfirm !== null;
  }

  open(): CliTurnOutput {
    this.currentMenu = [];
    const lines: string[] = [
      `=== ${this.reg.naming.world_title} · 终端纯文试玩器 ===`,
      formatCliStatusLine(this.state, this.reg),
    ];
    const sceneVm = selectSceneTextView(this.state, this.reg, { forceFull: true });
    lines.push(renderTextBlock(sceneVm.headerBlock, this.currentMenu));
    lines.push('（输入数字编号或 MUD 指令行动，输入 help 查看完整指令表）');
    return { output: lines.join('\n'), shouldExit: false, state: this.state };
  }

  executeInput(rawInput: string): CliTurnOutput {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return { output: '', shouldExit: false, state: this.state };
    }

    // 1) Pending two-step confirm gate (confirmSpec can NEVER be bypassed!)
    if (this.pendingConfirm) {
      const lower = trimmed.toLowerCase();
      const pending = this.pendingConfirm;
      this.pendingConfirm = null;
      if (lower === 'confirm' || lower === '确认' || lower === 'y' || lower === 'yes') {
        return this.dispatchCommand(pending.command, true);
      }
      return {
        output: `已取消「${pending.spec.confirmLabel}」操作。`,
        shouldExit: false,
        state: this.state,
      };
    }

    // 2) Numeric quick-pick from current numbered action menu
    if (/^\d+$/.test(trimmed)) {
      const idx = Number(trimmed);
      const chosen = this.currentMenu.find((m) => m.index === idx);
      if (!chosen) {
        return {
          output: `未找到编号 [${idx}]，请输入当前画面列出的数字或输入 look 刷新菜单。`,
          shouldExit: false,
          state: this.state,
        };
      }
      if (chosen.disabledReason) {
        return {
          output: `无法执行「${chosen.label}」：${chosen.disabledReason}`,
          shouldExit: false,
          state: this.state,
        };
      }
      if (chosen.confirmSpec) {
        return this.promptConfirm(chosen.command, chosen.confirmSpec);
      }
      return this.dispatchCommand(chosen.command, false);
    }

    const parts = trimmed.split(/\s+/);
    const verb = (parts[0] ?? '').toLowerCase();
    const restArgs = parts.slice(1);
    const restText = restArgs.join(' ').trim();

    // 3) Session lifecycle & pure-text sheets
    if (verb === 'quit' || verb === 'exit' || verb === 'q' || verb === '退出') {
      return {
        output: '青山不改，绿水长流，后会有期。',
        shouldExit: true,
        state: this.state,
      };
    }

    if (verb === 'help' || verb === '?' || verb === '帮助') {
      return { output: renderHelpText(), shouldExit: false, state: this.state };
    }

    if (verb === 'status' || verb === 'st' || verb === '人物' || verb === '状态') {
      return {
        output: renderCharacterSheet(selectCharacterTextSheet(this.state, this.reg)),
        shouldExit: false,
        state: this.state,
      };
    }

    if (verb === 'skills' || verb === 'sk' || verb === '武学' || verb === '技能') {
      return {
        output: renderSkillsList(selectSkillsTextList(this.state, this.reg)),
        shouldExit: false,
        state: this.state,
      };
    }

    if (verb === 'bag' || verb === 'inv' || verb === 'i' || verb === '行囊' || verb === '背包') {
      return {
        output: renderInventory(selectInventoryTextList(this.state, this.reg)),
        shouldExit: false,
        state: this.state,
      };
    }

    if (verb === 'journal' || verb === 'log' || verb === '江湖录' || verb === '履历') {
      return {
        output: renderJournal(selectJournalTextList(this.state)),
        shouldExit: false,
        state: this.state,
      };
    }

    // 4) Local atomic save / load & WXM1 export / import
    if (verb === 'save' || verb === '存档') {
      const slotId = restArgs[0] ?? 'slot_1';
      const res = saveSlotAtomically(this.state, {
        saveDir: this.saveDir,
        slotId,
        contentHash: this.reg.contentHash,
        savedAtIso: this.clockIso(),
      });
      if (!res.ok) {
        return { output: res.error, shouldExit: false, state: this.state };
      }
      const bakNote = res.backupPath ? '（已同步原子更新 .bak 备份）' : '';
      return {
        output: `存档成功：槽位 [${slotId}] 已原子写入 ${res.filePath}${bakNote}`,
        shouldExit: false,
        state: this.state,
      };
    }

    if (verb === 'load' || verb === '读档') {
      const slotId = restArgs[0] ?? 'slot_1';
      const res = loadSlotWithBackupFallback({ saveDir: this.saveDir, slotId });
      if (!res.ok) {
        return { output: res.error, shouldExit: false, state: this.state };
      }
      this.state = reconcileStateWithRegistry(res.envelope.state, this.reg);
      this.pendingConfirm = null;
      this.currentMenu = [];
      const recoveryNote = res.recoveredFromBackup
        ? '〔警告：主存档已损坏，已自动从 .bak 备份恢复！〕\n'
        : '';
      const sceneVm = selectSceneTextView(this.state, this.reg, { forceFull: true });
      const out = [
        `${recoveryNote}读档成功：已载入槽位 [${slotId}]（${this.state.player.name}）。`,
        formatCliStatusLine(this.state, this.reg),
        renderTextBlock(sceneVm.headerBlock, this.currentMenu),
      ].join('\n');
      return { output: out, shouldExit: false, state: this.state };
    }

    if (verb === 'export' || verb === 'code' || verb === '密令' || verb === '导出') {
      const wxm1 = encodeSaveCode(this.state, {
        contentHash: this.reg.contentHash,
        savedAtIso: this.clockIso(),
        rumorTextById: this.reg.rumorTextById,
      });
      return {
        output: `【江湖密令（共 ${wxm1.length} 字）】\n${wxm1}`,
        shouldExit: false,
        state: this.state,
      };
    }

    if (verb === 'import' || verb === '导入') {
      if (!restText) {
        return { output: '请提供 WXM1 密令，例如：import WXM1.<载荷>.<校验>', shouldExit: false, state: this.state };
      }
      const decoded = decodeSaveCode(restText);
      if (!decoded.ok) {
        return { output: `密令导入失败：${decoded.message}`, shouldExit: false, state: this.state };
      }
      this.state = reconcileStateWithRegistry(decoded.envelope.state, this.reg);
      this.pendingConfirm = null;
      this.currentMenu = [];
      const sceneVm = selectSceneTextView(this.state, this.reg, { forceFull: true });
      const out = [
        `密令导入成功：已恢复角色【${this.state.player.name}】。`,
        formatCliStatusLine(this.state, this.reg),
        renderTextBlock(sceneVm.headerBlock, this.currentMenu),
      ].join('\n');
      return { output: out, shouldExit: false, state: this.state };
    }

    // 5) Extended gameplay commands (thin dispatchers to @wuxia/engine)
    if (verb === 'learn' || verb === '请教') {
      return this.handleBatchLearn(restArgs);
    }

    if (verb === 'practice' || verb === '练功') {
      return this.handleBatchPractice(restArgs);
    }

    if (verb === 'study' || verb === 'yanxi' || verb === '研习' || verb === '速练') {
      return this.handleBatchStudyPot(restArgs);
    }

    if (verb === 'auto' || verb === '自动') {
      const rounds = restArgs.length > 0 ? Math.max(1, Math.min(50, Math.floor(Number(restArgs[0]) || 1))) : 1;
      if (rounds === 1) {
        return this.dispatchCommand({ type: 'COMBAT_AUTO_TURN' }, false);
      }
      const blocks: string[] = [];
      for (let i = 0; i < rounds; i += 1) {
        const turn = this.dispatchCommand({ type: 'COMBAT_AUTO_TURN' }, false);
        blocks.push(turn.output);
        if (!this.state.activeCombat || this.state.activeCombat.phase !== 'active') {
          break;
        }
        if (turn.output.includes('已暂停自动战斗')) {
          break;
        }
      }
      return { output: blocks.join('\n'), shouldExit: false, state: this.state };
    }

    if ((verb === 'meditate' || verb === 'dazuo' || verb === '打坐') && restArgs.length > 0) {
      const count = Math.max(1, Math.min(50_000, Math.floor(Number(restArgs[0]) || 1)));
      return this.runBatchCultivation({
        kind: 'meditate_fp',
        granularity: count === 1 ? 'single' : 'until_stop',
        maxSteps: count,
      });
    }

    if ((verb === 'ningqi' || verb === '凝气') && restArgs.length > 0) {
      const count = Math.max(1, Math.min(20_000, Math.floor(Number(restArgs[0]) || 1)));
      return this.runBatchCultivation({
        kind: 'meditate_fp',
        meditateMode: 'condense',
        granularity: count === 1 ? 'single' : 'until_stop',
        maxSteps: count,
      });
    }

    if (verb === 'equip' || verb === '装备') {
      const itemId = this.resolveInventoryItemId(restText);
      if (!itemId) {
        return { output: `行囊中未找到可装备物品「${restText}」。`, shouldExit: false, state: this.state };
      }
      return this.dispatchCommand({ type: 'EQUIP_ITEM', itemId }, false);
    }

    if (verb === 'autoequip' || verb === '自动配招' || (verb === '配招' && restArgs.length === 0)) {
      return this.dispatchCommand({ type: 'AUTO_EQUIP_BEST' }, false);
    }

    if (verb === 'equipskill' || verb === '配招') {
      const rawSlot = (restArgs[0] ?? '').toLowerCase();
      const slot = SLOT_ALIASES[rawSlot] ?? (VALID_SKILL_SLOTS.has(rawSlot) ? (rawSlot as SkillSlotKey) : undefined);
      const rawSkill = restArgs.slice(1).join(' ').trim();
      if (!slot || !rawSkill) {
        return {
          output: '用法：配招（一键自动配招）或 equipskill <unarmed|weapon|dodge|force|parry|magic> <武功ID或名称|空>',
          shouldExit: false,
          state: this.state,
        };
      }
      if (rawSkill === 'none' || rawSkill === 'null' || rawSkill === '空') {
        return this.dispatchCommand({ type: 'EQUIP_SKILL', slot, skillId: null }, false);
      }
      const skillId = this.resolveSkillId(rawSkill);
      if (!skillId) {
        return { output: `未找到武学「${rawSkill}」。`, shouldExit: false, state: this.state };
      }
      return this.dispatchCommand({ type: 'EQUIP_SKILL', slot, skillId }, false);
    }

    if (verb === 'use' || verb === '使用' || verb === '服药') {
      const itemId = this.resolveInventoryItemId(restText);
      if (!itemId) {
        return { output: `行囊中未找到物品「${restText}」。`, shouldExit: false, state: this.state };
      }
      return this.dispatchCommand(
        this.state.activeCombat ? { type: 'COMBAT_USE_ITEM', itemId } : { type: 'USE_ITEM', itemId },
        false,
      );
    }

    if (verb === 'special' || verb === 'sp' || verb === '绝招') {
      if (!restText) {
        return { output: '请指明绝招编号或名称，例如：special act_liuyun_jici', shouldExit: false, state: this.state };
      }
      const activeId = this.resolveActiveMoveId(restText);
      if (!activeId) {
        return { output: `未找到绝招「${restText}」。`, shouldExit: false, state: this.state };
      }
      return this.dispatchCommand({ type: 'COMBAT_SPECIAL', activeId }, false);
    }

    if (verb === 'fpplus' || verb === '加力') {
      const val = Number(restArgs[0]);
      if (!Number.isFinite(val)) {
        return { output: '请输入加力数值，例如：fpplus 10', shouldExit: false, state: this.state };
      }
      return this.dispatchCommand({ type: 'SET_FP_PLUS', value: Math.floor(val) }, false);
    }

    if (verb === 'mpplus' || verb === '法点') {
      const val = Number(restArgs[0]);
      if (!Number.isFinite(val)) {
        return { output: '请输入法点数值，例如：mpplus 10', shouldExit: false, state: this.state };
      }
      return this.dispatchCommand({ type: 'SET_MP_PLUS', value: Math.floor(val) }, false);
    }

    if (verb === 'claim' || verb === '取回') {
      return this.dispatchCommand({ type: 'CLAIM_OVERFLOW' }, false);
    }

    if (verb === 'next' || verb === '继续') {
      return this.dispatchCommand({ type: 'ADVANCE_DIALOGUE' }, false);
    }

    if (verb === 'end' || verb === '结束对话') {
      return this.dispatchCommand({ type: 'END_DIALOGUE' }, false);
    }

    if (verb === 'expand') {
      const expand = restArgs[0] === 'npcs' || restArgs[0] === 'exits' ? restArgs[0] : 'all';
      return this.dispatchCommand({ type: 'LOOK', expand }, false);
    }

    if ((verb === 'fly' || verb === '飞渡') && restArgs.length === 0) {
      const anchors = selectFlyAnchorsTextList(this.state, this.reg);
      if (anchors.length === 0) {
        return { output: '尚未踏足任何轻功飞渡锚点。', shouldExit: false, state: this.state };
      }
      this.currentMenu = [];
      const lines = ['【已解锁轻功飞渡锚点】（输入编号或 飞渡 <地名>）：'];
      for (const a of anchors) {
        const idx = this.currentMenu.length + 1;
        this.currentMenu.push({
          index: idx,
          label: `飞渡·${a.label}`,
          command: { type: 'FLY_TO_ANCHOR', anchorId: a.anchorId },
          ...(a.disabledReason ? { disabledReason: a.disabledReason } : {}),
        });
        const status = a.enabled ? `可飞渡（耗内 ${a.fpCost}）` : (a.disabledReason ?? '暂不可飞');
        lines.push(`  [${idx}] ${a.label}${a.regionName ? ` · ${a.regionName}` : ''} — ${status}`);
      }
      return { output: lines.join('\n'), shouldExit: false, state: this.state };
    }

    if ((verb === 'bounty' || verb === '悬赏') && restArgs.length === 0) {
      const curNode = this.reg.getNode(this.state.currentNodeId);
      const hasIssuerHere = Boolean(
        curNode?.npcs.some((id) => {
          const n = this.reg.getNpc(id);
          return Boolean(n && n.bounty_board && !this.state.npcOverrides[id]?.killed);
        }),
      );
      if (!hasIssuerHere) {
        const b = this.state.activeBounty;
        if (!b) {
          return { output: '当前无在身悬赏（前往悬赏发榜人处输入 悬赏 接榜）。', shouldExit: false, state: this.state };
        }
        const trackLabel = b.track === 'righteous' ? '正道悬赏' : '邪道暗榜';
        const statusLabel = b.status === 'completed' ? '已击败，待回发榜人处领赏' : `出没于【${b.targetNodeName}】`;
        return {
          output: `【${trackLabel}】目标：${b.targetTitle}·${b.targetName} | 进展：${statusLabel} | 赏银 ${b.rewardGold} 两（输入 悬赏 放弃 可放弃）`,
          shouldExit: false,
          state: this.state,
        };
      }
    }

    // 6) Delegate all standard MUD short commands directly to @wuxia/engine parseTextCommand!
    const parsed = parseTextCommand(trimmed, this.state, this.reg);
    if (!parsed.ok) {
      return { output: parsed.error, shouldExit: false, state: this.state };
    }
    return this.dispatchCommand(parsed.command, false);
  }

  private promptConfirm(command: GameCommand, spec: ConfirmSpec): CliTurnOutput {
    this.pendingConfirm = { command, spec };
    return {
      output: [
        `【高危确认】${spec.warningText}`,
        `请输入 confirm（或 确认）执行「${spec.confirmLabel}」，或输入 cancel（或 取消）放弃。`,
      ].join('\n'),
      shouldExit: false,
      state: this.state,
    };
  }

  private dispatchCommand(command: GameCommand, confirmed: boolean): CliTurnOutput {
    // Enforce confirmSpec even if triggered by raw typed command (e.g. `kill` / `劈`)
    if (!confirmed && command.type === 'COMBAT_POST_CHOICE' && command.decision === 'kill') {
      const deck = selectCombatTextDeck(this.state, this.reg);
      const killSpan = deck?.postCombatChoices?.spans.find((sp) => sp.confirmSpec !== undefined);
      if (killSpan?.confirmSpec) {
        return this.promptConfirm(command, killSpan.confirmSpec);
      }
    }

    if (!confirmed && command.type === 'CHOOSE_DIALOGUE') {
      const dlgVm = selectDialogueTextFrame(this.state, this.reg);
      const chosen = dlgVm?.choices.find((c) => c.choiceId === command.choiceId);
      if (chosen?.confirmSpec) {
        return this.promptConfirm(command, chosen.confirmSpec);
      }
    }

    // Special interactive NPC sheet inspection
    if (command.type === 'INTERACT_NPC') {
      const vm = selectNpcTextSheet(this.state, command.npcId, this.reg);
      if (!vm) {
        return { output: '此处并无此人。', shouldExit: false, state: this.state };
      }
      this.currentMenu = [];
      const lines = [
        formatCliStatusLine(this.state, this.reg),
        renderNpcSheet(vm, this.currentMenu),
      ];
      return { output: lines.join('\n'), shouldExit: false, state: this.state };
    }

    const res = step(this.state, command, this.reg);
    this.state = res.nextState;

    const outputLines: string[] = [formatCliStatusLine(this.state, this.reg)];
    this.currentMenu = [];

    for (const blk of res.textBlocks) {
      outputLines.push(renderTextBlock(blk, this.currentMenu));
    }

    // If active combat is ongoing and not yet in menu, append combat command menu!
    if (this.state.activeCombat) {
      const deck = selectCombatTextDeck(this.state, this.reg);
      if (deck) {
        // In post_combat_choice, combat.ts already emitted prompt_choices block above if we just transitioned
        const alreadyHasPostChoices = res.textBlocks.some((b) => b.kind === 'prompt_choices');
        if (!(deck.phase === 'post_combat_choice' && alreadyHasPostChoices)) {
          outputLines.push(renderCombatDeckMenu(deck, this.currentMenu));
        }
      }
    } else if (command.type === 'SHOW_MAP') {
      // Also attach pure-text map if invoked via SHOW_MAP without overriding room menu completely
      const mapCheck = selectAsciiMap(this.state, this.reg, command.scope);
      if (res.textBlocks.length === 0) {
        outputLines.push(renderTextBlock(mapCheck));
      }
    }

    return { output: outputLines.join('\n'), shouldExit: false, state: this.state };
  }

  private handleBatchLearn(args: string[]): CliTurnOutput {
    if (args.length < 2) {
      return {
        output: '用法：learn <师长名或ID> <武学名或ID> [次数]',
        shouldExit: false,
        state: this.state,
      };
    }
    const npcId = this.resolveNodeNpcId(args[0] ?? '');
    if (!npcId) {
      return { output: `此处未找到师长「${args[0] ?? ''}」。`, shouldExit: false, state: this.state };
    }
    const skillId = this.resolveSkillId(args[1] ?? '');
    if (!skillId) {
      return { output: `未找到武学「${args[1] ?? ''}」。`, shouldExit: false, state: this.state };
    }
    const maxSteps = Math.max(1, Math.min(20_000, Math.floor(Number(args[2]) || 1)));
    return this.runBatchCultivation({
      kind: 'learn',
      granularity: maxSteps === 1 ? 'single' : 'until_stop',
      maxSteps,
      npcId,
      skillId,
    });
  }

  private handleBatchPractice(args: string[]): CliTurnOutput {
    if (args.length < 1) {
      return {
        output: '用法：practice <武学名或ID> [次数]',
        shouldExit: false,
        state: this.state,
      };
    }
    const skillId = this.resolveSkillId(args[0] ?? '');
    if (!skillId) {
      return { output: `未找到武学「${args[0] ?? ''}」。`, shouldExit: false, state: this.state };
    }
    const maxSteps = Math.max(1, Math.min(20_000, Math.floor(Number(args[1]) || 1)));
    return this.runBatchCultivation({
      kind: 'practice',
      granularity: maxSteps === 1 ? 'single' : 'until_stop',
      maxSteps,
      skillId,
    });
  }

  private handleBatchStudyPot(args: string[]): CliTurnOutput {
    if (args.length < 1) {
      return {
        output: '用法：速练 <武功名或ID> [次数]',
        shouldExit: false,
        state: this.state,
      };
    }
    const skillId = this.resolveSkillId(args[0] ?? '');
    if (!skillId) {
      return { output: `未找到武学「${args[0] ?? ''}」。`, shouldExit: false, state: this.state };
    }
    const maxSteps = Math.max(1, Math.min(20_000, Math.floor(Number(args[1]) || 1)));
    return this.runBatchCultivation({
      kind: 'study_pot',
      granularity: maxSteps === 1 ? 'single' : 'until_stop',
      maxSteps,
      skillId,
    });
  }

  private runBatchCultivation(plan: {
    kind: 'learn' | 'practice' | 'study_pot' | 'meditate_fp';
    granularity: 'single' | 'one_step' | 'until_stop';
    maxSteps: number;
    npcId?: string;
    skillId?: string;
    meditateMode?: MeditateFpMode;
  }): CliTurnOutput {
    const batchRes = stepBatch(
      this.state,
      plan,
      {
        stopOnEncounter: true,
        stopOnBreakthrough: false,
      },
      this.reg,
    );

    this.state = batchRes.nextState;
    const lastBlock = batchRes.textBlocks[batchRes.textBlocks.length - 1];
    const lines = [
      formatCliStatusLine(this.state, this.reg),
      ...(lastBlock ? [renderTextBlock(lastBlock)] : []),
      `（连续修炼共执行 ${batchRes.executedSteps} 步，停止原因：${batchRes.stoppedBy}）`,
    ];
    return { output: lines.join('\n'), shouldExit: false, state: this.state };
  }

  private resolveNodeNpcId(token: string): string | null {
    const node = this.reg.getNode(this.state.currentNodeId);
    if (!node) return null;
    for (const id of node.npcs) {
      const npc = this.reg.getNpc(id);
      if (npc && (npc.id === token || npc.name === token)) return npc.id;
    }
    return null;
  }

  private resolveSkillId(token: string): string | null {
    const direct = this.reg.getSkill(token);
    if (direct) return direct.id;
    for (const sk of this.reg.skills) {
      if (sk.name === token) return sk.id;
    }
    return null;
  }

  private resolveInventoryItemId(token: string): string | null {
    for (const entry of this.state.inventory) {
      const def = resolvePlayerItemDef(this.state.player, this.reg, entry.itemId);
      if (entry.itemId === token || def?.name === token) return entry.itemId;
    }
    return null;
  }

  private resolveActiveMoveId(token: string): string | null {
    if (this.reg.getActiveMove(token)) return token;
    for (const [id, entry] of this.reg.activeMovesById.entries()) {
      if (entry.move.name === token) return id;
    }
    return null;
  }
}
