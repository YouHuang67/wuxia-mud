# v1.1.1 Wave 2 Round 1 前端运行态持久化、状态机与包体红线深度工程审查报告（Engineering & Risk CR R1）

- **审查角色**：`v111-cr-eng`（独立工程架构 / 复杂状态机 / 运行态持久化与包体红线对抗审查员，严格只读产品源码）
- **审查对象**：Wave 2 前端 Round 1 交付（`#974`，分支 `feat/v1.1.1-skills-ui-combat-ai`，`/ws` 任务 `20270101_v111_wave2_skill_tier_ui_and_combat_deck`，17 个前端文件）
- **对照基线**：冻结规格书 `v111-design-spec.md`（Spec v1.1 `§5` & `§6`）、总控台账 `v111-control-ledger.md` 与 `#937` 回稳护栏
- **最终签字结论**：**`SIGN-OFF: REQUEST CHANGES (P0=0, P1=1, P2=1)`**

---

## 1. 审查结论摘要

Wave 2 在包体控制（一手实测 **`code_gzip9 = 183,787 B <= 183,800 B`**，距 `184,320 B` 红线余 `+533 B`）、`OPT-B1 ui_guide` 迁移与冷启动/旧包降级、`OPT-A3b COMBAT_STATUS_META` 复用与 `#937` 回稳护栏、全静态防跳排序、装配预览公式精度、`consecutiveFreeAutoTurns >= 5` 及 4 槽隔离方面整体实现非常扎实，全套 WSL 静态/单测/产物体积门禁均 100% 绿灯。

但深度对抗审计与实机复现探针在 **`WallIdleMeta.newSkills` 的离页清标写盘路径 `clearSkillsLeave()`（`gameStore.ts:L727-737`）** 检出 **`1` 项可 100% 稳定复现的 P1 多标签页静默覆盖存档缺陷**（旧标签页关闭武学页时未做 `abortIfStaleTab` 校验，直接将 `localStorage` 与 IndexedDB 回滚覆盖为旧进度并致盲后续多页保护），以及 `1` 项低影响 P2 细节观察项。该 P1 修复体量极小（仅 `~6` 行，gzip9 增量极微，仍稳压 `<= 183,800 B`），建议在 Wave 2 R2 闭环后签发 PASS。

---

## 2. 缺陷清单（P0=0, P1=1, P2=1）

### [P1] `V111-W2-ENG-P1-01`：`clearSkillsLeave()` 缺失多标签页陈旧态校验，旧页关闭武学页静默覆盖新页 IndexedDB 存档并致盲 `abortIfStaleTab`

- **定位**：`apps/mobile-web/src/store/gameStore.ts:L727-737`（调用方：`setActiveOverlay:L1392`、`returnToCreateScreen:L1360`、`openNpcFromDialogue:L1425`、`openReplay:L1289`、`openEndingSummary:L1405`）
- **源码现状**：
  ```ts
  const clearSkillsLeave = (): void => {
    const cur = get();
    if (cur.activeOverlay !== 'skills' || !cur.newSkills.length) return;
    set({ newSkills: [] });
    const st = cur.committedState;
    if (st) {
      const sid = curSlotOf();
      syncNewSkills([], st, sid);
      void persistAutoSave(st, sid, false);
    }
  };
  ```
- **根因与回归路径**：
  1. Wave 2 之前，离开 `skills` 遮罩不写 `localStorage` 也不写 IndexedDB；切换到其他页签时先经 `settleIdle()` -> `abortIfStaleTab(st0)` 检出新页进度并安全重载。
  2. Wave 2 中 `setActiveOverlay(tab)`（`L1392`）在 `settleIdle()`（`L1394`）之前调用 `clearSkillsLeave()`；`returnToCreateScreen()`（`L1360`）与 `openNpcFromDialogue()`（`L1425`，在异步 `abortIfStaleTab` 尚未完成加载前同步执行）亦直接调用 `clearSkillsLeave()`。
  3. 当**旧标签页 A**（如 `eventSeq = 1`）停留在 `activeOverlay === 'skills'` 且 `newSkills.length > 0`，而**新标签页 B** 已在同一槽位推进至更高进度（如 `eventSeq = 4` 或数十分钟后的大段进度）时，用户仅在旧标签页 A 点击「返回 / 江湖 / 人物 / 切换角色 / 去向师父学武」离开武学页：
     - `L734` `syncNewSkills([], st, sid)` 立刻以旧页 `wallMeta` 覆写 `localStorage`，将 `{ eventSeq: 4, tabId: t2 }` 抹回 `{ eventSeq: 1, tabId: t1 }`，导致紧随其后的 `L1394` `settleIdle()` 及此后一切操作中的 `abortIfStaleTab` 全部失效；
     - `L735` `persistAutoSave(st, sid, false)` 立刻把旧页 `eventSeq = 1` 的陈旧 `GameState` 写入 IndexedDB 主槽，**静默回滚并抹除新标签页 B 的进度**（且 `noticeBanner` 保持 `null`，玩家毫无察觉；旧页再点 1 次操作连 `slots_bak` 也会被冲掉）。
- **一手实跑复现证据**（独立 `tsx` 只读探针直调真实 `createGameStore` + 共享 `localStorage`/槽位存储）：
  - `TAB1_OPEN_SKILLS`: `seqTab1 = 1`, `newSkills = ['skill_qingfeng_sword']`, `localStorage.eventSeq = 1, tabId = 't1hr'`；
  - `TAB2_ADVANCED`: `seqTab2 = 4`, `idbSeqBefore = 4`, `localStorage.eventSeq = 4, tabId = 't2hy'`；
  - 旧页仅调用 `tab1.getState().setActiveOverlay(null)` + `flushPendingSaveNow()` 后实测：**`idbSeqAfter = 1`（由 `4` 静默回滚至 `1`）、`localStorage.eventSeq = 1, tabId = 't1hr'`、`tab1Notice = null`、`clobbered = true`**。
- **最小修复建议**：
  1. 提取 2~3 行复用判断 `isStaleTab(st)`（被 `abortIfStaleTab` 复用），检查当前槽位 `local.tabId !== tabId && local.eventSeq > st.eventSeq`；
  2. 在 `clearSkillsLeave(skipReload = false)` 中，若 `st` 存在且命中陈旧标签页（`skipReload ? isStaleTab(st) : abortIfStaleTab(st)`），**禁止调用 `syncNewSkills` 与 `persistAutoSave`** 直接返回（`returnToCreateScreen` 处于 `withSlotOp` 内部，传 `clearSkillsLeave(true)` 避免并发触发 `loadSlot` 提示；其余离页入口传默认 `false` 立即触发安全同步重载）；
  3. 在 `apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx` 补 1 条双 store 共享 `adapter` + `localStorage` 回归测试，断言旧页关闭武学页后新页更高 `eventSeq` 存档与 `localStorage` 零回滚。

---

### [P2] `V111-W2-ENG-P2-01`：武学页内点击「卸下」已带 `[新]` 标的武功未单消该项（非阻断）

- **定位**：`apps/mobile-web/src/store/gameStore.ts:L1103-1110`
- **说明**：若玩家在武学页外习得新功、在战斗中经 `COMBAT_SWITCH_SKILL` 装上场后首次进入武学页并点击「卸下」（`EQUIP_SKILL { slot, skillId: null }`），由于 `command.skillId` 为 `null`，`command.skillId === id` 为 `false`，该项 `[新]` 不会在点击「卸下」瞬间单消（离开武学页时仍会正常批量清空，且不产生幽灵标）。若顺手补上 `(command.type === 'EQUIP_SKILL' && command.skillId === null && prevState.player.equippedSkills[command.slot] === id)` 即可彻底一致，不阻断发布。

---

## 3. 专项深度工程核验明细

### 3.1 `WallIdleMeta.newSkills` 全链路与多槽/导入导出/旧档边界

| 链路/场景 | 代码位置 | 核验结论 |
| --- | --- | --- |
| `mkWallMeta` / `parseWallIdleMeta` / `cleanNewSkills` | `gameStore.ts:L280-315` | 严格校验数组/非空字符串、去重、并与 `skills[id]?.level >= 1` 求交过滤；为空时不写 `newSkills` 键，老档升级零误亮、幽灵标零残留 |
| 挂机结算保活（含提前返回与正式结算） | `gameStore.ts:L778-782,L827` | `dropEntry` 用 `{ ...meta, ... }` 保留 `newSkills`；正式结算 `mkWallMeta(..., meta.newSkills, res.nextState.player.skills)` 透传并做交集过滤，挂机不丢 `[新]` |
| `enterPlayingWithState`（新档/读档/导入） | `gameStore.ts:L905-915,L943` | `new_game` 与 `external_import`（`WXM1`/JSON）清本地 meta 并置 `newSkills = []`；`load_slot` 按 `local.eventSeq >= st.eventSeq ? local : envelopeWallIdle` 恢复并与 `st.player.skills` 求交（即便 IDB 损坏从旧备份恢复也不会把备份未学武功亮成幽灵 `[新]`） |
| 4 槽隔离、`saveToManualSlot` 与 `deleteSlot` | `storage.ts:L257`、`gameStore.ts:L427,L1505-1542` | 4 槽各自独立 IDB 键与 `localStorage` 键；跨槽保存复制到目标槽 `extensions.wallIdle` 并清除目标槽旧 `localStorage` 防陈旧 `eventSeq` 复活；删当前槽清空 `wallMeta`/`newSkills`，删他槽零影响当前槽 |
| 全部离页入口清标 | `gameStore.ts:L727,L1097,L1284,L1360,L1378,L1392,L1425`、`PureTextStatusHeader.tsx:L122`、`App.tsx:L88-92` | `setActiveOverlay`（含 `replay` 早退、`Esc`/物理返回、顶栏切页/休整抽屉）、`openNpcFromDialogue`、`returnToCreateScreen`、`startContinuousSpar`、`openEndingSummary`、`dispatchCmd` 关页命令全路径已覆盖；仅 `clearSkillsLeave` 缺少多页陈旧态守卫（见 `V111-W2-ENG-P1-01`） |

### 3.2 `OPT-B1 ui_guide`、`OPT-A3b COMBAT_STATUS_META` 与 `#937` 回稳护栏

1. **`OPT-B1`（`VersionUpdateBar.tsx:L180-202`、`main.tsx:L21-25`、`CharacterCreateView.tsx:L172-175`）**：
   - `main.tsx` 先 `await loadWorldRegistry()` 再挂载 `<App>`，且 `CharacterCreateView` 在 `!booted` 阶段仅显示 `'读取本地存档…'`，冷启动首帧零未就绪崩溃；
   - `WuxiaGuideBody` 对 `undefined`（冻结 `anping-demo` / 极简 mock bundle）、空串与纯空白安全降级为 `'玩法指南暂不可用。'`，对无 `|` 畸形行亦不崩溃；在 `wuxia-world` 下完整渲染 6 卡 17 条指南。
2. **`OPT-A3b` 与 `#937`（`PureTextStatusHeader.tsx:L24-91,L176-189`、`gameStore.ts:L1204`）**：
   - 逐项核对 `COMBAT_STATUS_META` 9 项键序与 `STATUS_PRIORITY_TOKENS`、`NEG_WORDS`、`fmtStatusDesc`（`b.length > 2` 精准覆盖 `兵器暂落`/`每合扣血`/`闪避大增`，其余 6 项均为 2 字加 `提升/降低`）及 `L182` 色阶映射（`idx=0` `定身 -> hcb`、`idx=1,2` `缴械/中毒 -> span-damage`、`NEG_WORDS -> span-accent`、其余增益 `-> span-heal`），100% 对齐无错位；
   - `#937` 回稳在 `collectCombatStatusItems` 的实时 `ac` 与逐拍 `labels` 双路径均输出 `'暂免定身'`（零空冒号），且 `parseStatusTokens:L87` 过滤 `'回稳'` 保证主双卡零闪烁。

### 3.3 静态防跳排序、装配预览数值与 `consecutiveFreeAutoTurns >= 5`

1. **全静态防跳排序**：`PureTextOverlaySheet.tsx`（`L315-319`）与 `ContextQuickTextRow.tsx`（`L556-572`）均零本地 `.sort()`，100% 直接复用引擎静态序（无 `level / equipped / canLearn / isNew` 动态键），T0 经典序全端统一；NPC 抽屉 `T1~T3` 用 `学 绝·/上·/入·` 去双中点、`T0` 保留 `学 · 基本剑法`。
2. **装配预览公式与引擎逐位核对**（对照 `packages/engine/src/{stats,formulas,queries}.ts`）：
   - 内功：`curCapFp = eq.force ? derived.fullFp : p.maxfp`、`curReachableHp = computeFullHp(Math.max(p.maxfp, curCapFp), p.age, derived.sectHpBonus)`、`pFp = computeFullFp(sk.effectiveLevel, p.exp, p.age, p.baseBon)`，全部使用与 `stats.ts:L243,306-307` 完全一致的 `p.baseBon` 与已提交 `p.exp`，零 `NaN`、零正负号倒挂；
   - 兵刃/拳脚/轻功：`wMiss` 准确判定未持兵刃或兵种不符并省去虚高 `(+Δ)`，`MOD_KEYS` 覆盖全部 5 项 `combat_modifiers`（含轻功 `kf_pp` `架+N`），轻功 `>= 30` 且当前 `< 30` 标 `解锁速行`；
   - 基本功与学识被动：`fmtPassiveInline`（`L125-144`）的 `passive_stat_bonus`、`hp_cap_bonus` 与 `passive_lifesteal`（硬顶 `0.3`）均与 `stats.ts:L229-260` 逐位一致；
   - 换招文案同步：`ContextQuickTextRow.tsx:L231,240,299` 随 `balanced` / `classic_free` 准确切换 `每合限1` 与 `免合`。
3. **`consecutiveFreeAutoTurns >= 5`（`gameStore.ts:L525,L611-613,L1265`）**：
   - 支持 `classic_free` 单合最多 4 次合法免合（1 吸气 + 3 免合绝招），第 5 次连免合时准确触发 `'免合保护，切回手操。'` 并经 `L528` 联动 `stopSpar` 安全收尾连磋；回合推进、`startAuto`、`stopAutoCombatInternal` 均正确清零计数，与后台暂停及连磋状态机零竞态。
4. **纯等价瘦身审查（`OPT-A7/A8`）**：逐行核验 `storage.ts`、`updateCheck.ts`、`TwoStepConfirmPrompt.tsx`、`CyclingTextControl.tsx`、`CharacterCreateView.tsx`、`PureTextScrollStage.tsx` 的 diff，全部为 100% 行为等价重构，零公共 `data-testid` / `.span-*` 破坏。

---

## 4. 一手实跑门禁与红线核验汇总

全部命令均由本审查员在 WSL（`Ubuntu-24.04`）与 Windows 宿主独立执行：

| 门禁项 | 一手实测结果 | 判定 |
| --- | --- | --- |
| 白名单与冻结路径 | Wave 2 仅变更 `apps/mobile-web/{src,tests}/**` 17 文件；`anping-demo.bundle.json` / `content/core/` / `content/packs/anping_demo/` / `pnpm-lock.yaml` / `vite.config.ts` / 全部 `package.json` 严格 **0 diff**；`anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` | **PASS** |
| PWA / Cap 产物体积与 SRI | `./scripts/wsl-pnpm.sh check:pwa-artifacts -- --all`：**`code_gzip9 = 183,787 B <= 183,800 B`**（`< 184,320 B` 硬红线，余 **`+533 B`**；JS `179,503 B` + CSS `4,284 B`）；`world_gzip9 = 109,605 B`；`sw_sri = 6/6`；`zod_leaks = 0`；Cap `5 files (sw_files=0)`、`world_gzip9 = 109,605 B` | **PASS** |
| 类型检查与 ESLint | `-r typecheck`（4/4）、`lint`、`-r --if-present lint`（4/4）全部退出码 `0` | **PASS** |
| 洁净室与零图形 | `check:cleanroom`（`163` 文件 `0` 违规）、`check:zero-graphics`（`5` 清单 + `96` 文件 `0` 违规） | **PASS** |
| 前端单元测试 | `--filter @wuxia/mobile-web test`：**`20/20` 文件、`110/110` 用例全绿**（含 `v012` / `v105` 适配及新增 `v111-skill-tier-ui-and-combat-deck.test.tsx`） | **PASS** |
| 编码卫生与 `/ws` | `HYGIENE_ISSUES=0 ANY_HITS=0`（0 BOM / 0 CRLF / 0 Emoji / 0 `any`）；`ws.py doctor` `0 errors, 0 warnings`；`BOARD.md is in sync.` | **PASS** |
| 多页陈旧态复现探针 | 实测 `clearSkillsLeave()` 在多页场景下将 IndexedDB 与 `localStorage` 由 `eventSeq=4` 静默回滚覆盖为 `eventSeq=1`（`clobbered=true`） | **FAIL (`V111-W2-ENG-P1-01`)** |

---

## 5. 签字决定与 R2 复审条件

- **签字决定**：**`SIGN-OFF: REQUEST CHANGES (P0=0, P1=1, P2=1)`**
- **R2 放行条件**：修复 `V111-W2-ENG-P1-01`（`clearSkillsLeave()` 增加 `isStaleTab` / `abortIfStaleTab` 防护并补 1 条双标签页回归单测），确认修复后 `code_gzip9 <= 183,800 B` 且全门禁通过后，本审查员即刻复验签发 `PASS`。
