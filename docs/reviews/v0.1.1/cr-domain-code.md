# 《武侠文字坛（wuxia-mud）》`v0.1.1` Wave 1 引擎独立代码 CR 报告（领域与数值边界）

> **审查任务**：`/ws` `20261229_v011_content_and_engine`（作者：`mobile-architect`，#214）
> **审查角色**：领域还原、数值一致性与玩法边界审查员（`cr-domain` · `Gemini Neon XHigh`）
> **审查时间**：2026-12-29
> **操作边界**：100% 只读审计，未修改任何源码、内容包或任务板文件。

---

## 一、Round 1 审查总览与签收结论

- **Round 1 结论**：**`SIGN-OFF: CHANGES_REQUESTED`**（**`P0 = 0`，`P1 = 1`，`P2 = 1`**）
- **独立全量命令复跑实测（WSL Node `v22.22.3` + `scripts/wsl-pnpm.sh`）**：
  - `content:lint`：`PASS`（`nodes=3, npcs=2, skills=8, items=6, dialogues=2, hash=e3afe2aa3056…`）；
  - `@wuxia/content-schema` `test`：**`1/1` 文件、`11/11` 全绿**；
  - `@wuxia/engine` `test`：**`8/8` 文件、`47/47` 全绿**（含新增 `v011-mechanics-and-clarity.test.ts` 9 项）；
  - `@wuxia/cli-runner` `test`：**`2/2` 文件、`5/5` 全绿**（8 步黄金回放全过）；
  - `check:cleanroom`：**`0` 违规（88 文件）**；`check:zero-graphics`：**`0` 违规（59 文件）**；
  - 全部 `25` 份改动/新增文件 **`0 BOM`、`0 CRLF`**，`packages/engine/src/**` 实扫 **`0` 处可执行 `Date.now()` / `Math.random()`**（仅两行注释），`anping-demo.bundle.json` 已原子同步（`heal_min_force_lv=10`, `anping_inn.rest_spot="inn"`, `anping_west.rest_spot=undefined`）。

### 核心肯定项（经逐行代码审查 + 独立 `tsx` 对抗探针实证通过）
1. **`AUD-11`（`stats.ts:405,409`）**：`syncPlayerDerivedCaps` 改按 `max_energy_cap` 封顶，卸下或切换低级门派内功/法术绝不再向下裁剪已修成的 `maxfp`/`maxmp`（`fpPlus` 仍正确重算）。
2. **`AUD-12`（`combat.ts:380`）**：`spar` 模式下强制 `internalInjury = 0` 且战败保底 `hp >= 1`，与周教头多回合切磋落败后 `maxhp` 100% 完整无损。
3. **`AUD-01 / AUD-09 / AUD-13`（`combat.ts`、`queries.ts`）**：实跑多组种子与绝招探针验证——3 行 3 拍 `['opening','exchange','impact']` 换行完整（`joinBeatSpansWithNewlines`）、主角统一自称「你」、敌受创 `'accent'` vs 己受创 `'damage'`（`【你】受创`）、内伤明确标 `内伤上限 -X`、加力耗内 `你耗内 N`、无 `{`/`}` 模板泄露、多段连招单头聚合、绝招冷却差一修复、僵直拦阻 `COMBAT_FLEE` 与均衡 `COMBAT_INHALE`、`frameSnapshot` 正确回填 `[自身僵直(1合)]` / `[定身]`。
4. **`AUD-04 / AUD-05 / AUD-06 / AUD-07 / AUD-14 / AUD-15`**：脱战 `RECOVER_HP`（全量/部分回血 + `parser.ts` 按战内外自动分流 `吸气`）、疗伤 10 级门槛与 `<33%` 垂危三态提示、`REST_AT_INN` `rest_spot: 'inn' | 'bed'` 分层与满状态拦截 + 先推 `300s`（不涨年龄、不白嫖食水）再记 `180s` 冷却无死锁、`START_OFFLINE` 资格+禁重入+`step()` 单点纯函数闭关锁+`RESOLVE_OFFLINE` `<60s` 与 `蓄力冲关` 文案、`USE_ITEM`/`COMBAT_USE_ITEM` 满状态拒白吞与实际增量回报、`selectRestMenuPreview` 五令预估均与双签规范 100% 吻合。

---

## 二、Round 1 发现问题清单（1 项 P1 阻塞 + 1 项 P2 建议）

### `V11-W1-D-01` [P1 阻塞 · 同步聚合打坐满瓶顶回气误报警告 & 中途遇阻丢失已执行账单]
- **责任作者**：`mobile-architect`（[cultivation.ts#L537-L545](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L537-L545)、[L623-L629](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L623-L629) 与 [batch.ts#L202-L216](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L202-L216)、[L340-L356](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L340-L356)）
- **一手对抗探针实测复现**（`v011_w1_probe.ts`，基于 `loadAnpingDemoRegistry()`）：
  1. **高频日常场景 A（内力上限已满瓶顶，战后点「打坐」回气）**：
     - 状态：`maxfp = 100 === fullFp = 100`，战后耗内剩 `fp = 10/100`；按 Wave 2 默认方式调用 `stepBatch(s, { kind: 'meditate_fp', granularity: 'one_step', maxSteps: 40 }, { stopOnEncounter: true, stopOnBreakthrough: true }, reg)`。
     - **实测输出**：`executedSteps = 6`，`endFp = 100 / 100`（已成功回满！），但因 `cultivation.ts:537-544` 的 `else` 回气分支未在 `fp >= oldMaxFp` 时置 `breakthrough = true`，`stepBatch` 多跑了第 7 步撞上拒绝分支，导致 **`lastBlock` 变成了警告报错**：
       `[{"kind":"warning","text":"当前内力已达修为瓶颈（100/100），请先精进内功或历练经验。","meta":{"severity":"warn"}}]`！
     - **玩家侧直接体验事故**：Wave 2 前端 `runInstantBatch` 只把 `lastBlock` 推到单帧主舞台；玩家在 `v0.1.1` 达瓶顶后每次战后点 `[打坐 · 修炼内力]` 补满内力，都会明明补满了 `10 → 100/100` 却被甩出一句红色/黄色警告「已达修为瓶颈」，既不报告补了多少内力，观感极像按钮报错！
  2. **边界场景 B（批处理执行 `>= 1` 步后中途因食水归零/潜能耗尽停止时丢失账单）**：
     - 状态：`maxfp = 60, fp = 60, food = 1, cultivationClockRemSec = 55`；调用 `stepBatch(..., granularity: 'one_step')`。
     - **实测输出**：第 1 步成功执行（`executedSteps = 1`，`fp: 60 → 75`），第 2 步因 `food = 0` 拒绝；[batch.ts#L343](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L343) 调用 `commitBatchSummaryLog()` 写入了 `recentLogs`，却**把返回的汇总字符串直接丢弃**，`lastBlock` 仅返回 `warning("饥渴交加，气海难聚，请先饮食补给后再行打坐。")`（[L205](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L205) `preCheck` 中途停歇同此问题），导致主屏单帧反馈完全吞掉玩家刚才实际获得的修炼进度！
- **最小精确修复方案与验收标准**：
  1. 在 [cultivation.ts#L537-L545](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L537-L545)（`meditateFpInPlace` 回气分支）与 [L623-L629](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L623-L629)（`meditateMpInPlace` 同理）：当本次回气使 `state.player.fp >= oldMaxFp`（`mp >= oldMaxMp`）时置 **`breakthrough = true`**（回气满档即完成一档目标，文案可写 `内力已回复充盈至 ${fp}/${maxfp}。`），令 `stepBatch('one_step')` 刚好在第 6 步优雅收尾并输出 `emphasis` 汇总 **`打坐 6 次：内力 10 → 100/100。`**（`stoppedBy: 'breakthrough'`），不再撞第 7 步瓶颈报错；
  2. 在 [batch.ts#L202-L216](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L202-L216) 与 [L340-L356](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L340-L356)：当 `executedSteps > 0` 时捕获 `const summary = commitBatchSummaryLog();`，在 `lastBlock` 中将其与停歇提示合并展示（如 `${summary}（随后中断：${reason}）`），确保同步聚合模式下每次有效推进都清晰汇报成果；
  3. 补充 2 项回归单测覆盖「满上限 `fp < maxfp` 执行 `one_step` 优雅收尾非警告」与「`executedSteps >= 1` 后中途断食水停止仍展示已获进度汇总」，确保 `engine` 与 `cli-runner`（5/5）全绿。

### `V11-W1-D-02` [P2 建议优化 · 两处极轻边界打磨]
- **责任作者**：`mobile-architect`（[clock.ts#L12-L23](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L12-L23)、[cultivation.ts#L485](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L485)、[queries.ts#L948](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L948)）
- **详情与建议**：
  1. `validateOfflineStart` 建议补一条 `if (state.activeDialogue !== null) return '交谈进行中无法开启离线闭关，请先结束对话。';`（避免极端 CLI/脚本在对话中开闭关后把 `END_DIALOGUE` 一并锁死）；
  2. 当玩家触发 `AUD-11` 切激发低级心法使 `maxfp > derived.fullFp`（如 `maxfp=240, fullFp=10`）且 `fp >= maxfp` 时，`cultivation.ts:485` 与 `queries.ts:948` 输出的 `（240/10）` 易让人费解；若 `maxfp > fullFp` 可写 `当前所配心法极限为 ${derived.fullFp}（已修内力 ${state.player.maxfp}），暂无法借此心法继续突破`。

---

## 三、Round 2 复核放行条件

请 `@mobile-architect` 修复 `V11-W1-D-01`（P1）并顺手打磨 `V11-W1-D-02`（P2），重跑 `engine`（覆盖率 `>= 85%`）与 `cli-runner` 回归测试后交回 `@cr-domain` 快速复核并签发 `SIGN-OFF: PASS`。

---

## 四、Round 2 独立复核与最终签收（PASS）

> **复核时间**：2026-12-29 | **复核人**：`cr-domain`（领域还原、数值一致性与玩法边界审查员 · `Gemini Neon XHigh`）
> **复核对象**：`mobile-architect` 提交的 Round 1 修复（#220，含协同合入的 `formulas.ts` `clampInt(NaN)` 防护）

### 1. Round 1 议题逐项一手核销（`2/2 CLOSED`）

| 编号 | 级别 | Round 2 一手复核与实跑探针证据 | 状态 |
| :--- | :---: | :--- | :---: |
| **`V11-W1-D-01`** | **P1** | 逐行复核 [cultivation.ts#L537-L567](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L537-L567) / [L653-L660](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L653-L660) 与 [batch.ts#L192-L215](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L192-L215) / [L337-L395](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L337-L395)，并在原始失败探针 `v011_w1_probe.ts` 下复跑验证：① `maxfp = 100 === fullFp`、战后 `fp = 10` 执行 `stepBatch('one_step')` 实测 `executedSteps = 6, stoppedBy = 'breakthrough', endFp = 100/100`，`lastBlock` 输出 `emphasis` **`打坐 6 次：内力 10 → 100/100。`**（彻底消灭瓶颈警告误报）；② `food = 1` 中途断食水实测 `executedSteps = 1, stoppedBy = 'bottleneck', endFp = 75/60`，`lastBlock` 输出 **`打坐 1 次：蓄力冲关 75 / 破境需 120（内力上限 60）。（随后中断：饥渴交加，气海难聚，请先饮食补给后再行打坐。）`**，进度汇总零丢失。 | **CLOSED** |
| **`V11-W1-D-02`** | **P2** | 核查 [clock.ts#L18-L20](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L18-L20) `validateOfflineStart` 已新增 `state.activeDialogue !== null` 拦阻；[cultivation.ts#L483-L487](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L483-L487)、[L621-L624](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L621-L624)、[clock.ts#L36-L38](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L36-L38) 与 [queries.ts#L934-L937](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L934-L937) 在 `maxfp > derived.fullFp`（`AUD-11` 切低级心法后）均清晰输出 `当前所配心法极限为 X（已修内力 Y），暂无法借此心法继续突破`。 | **CLOSED** |

### 2. 独立全量门禁复跑实测（WSL Node `v22.22.3` + `scripts/wsl-pnpm.sh`，`exit = 0`）
- `@wuxia/content-schema` `test`：**`1/1` 文件、`11/11` 全绿**；
- `@wuxia/engine` `test`：**`8/8` 文件、`49/49` 全绿**（含 `v011-mechanics-and-clarity.test.ts` `11/11` 全绿）；
- `@wuxia/cli-runner` `test`：**`2/2` 文件、`5/5` 全绿**（8 步黄金回放全过）；
- `check:cleanroom`：**`0` 违规（88 文件）**；`check:zero-graphics`：**`0` 违规（59 文件）**；
- 全程 0 业务源码修改（只读审计）。

### 3. Round 2 最终签收结论

- **结论**：**`SIGN-OFF: PASS`**（遗留 **`P0 = 0`，`P1 = 0`，`P2 = 0`**）。
- `20261229_v011_content_and_engine` 的 15 项领域数值与机制排雷（`AUD-01 ~ AUD-15`）全部验证闭环，准予与 `cr-engineering` 汇合封板。

---

# 《武侠文字坛（wuxia-mud）》`v0.1.1` Wave 2 前端清晰度、视觉与交互逻辑独立 CR 报告

> **审查任务**：`/ws` `20261229_v011_web_clarity_and_sri` + `v0.1.1` Wave 2 全栈视觉与领域/交互审计（作者：`mobile-architect`，交接 `#236`）
> **审查角色**：领域还原、数值一致性与交互/视觉审查员（`cr-domain` · `Gemini Neon XHigh`）
> **审查时间**：2026-12-29
> **操作边界**：100% 只读审计，未修改任何源码、配置、构建产物或任务板文件。

---

## 五、Wave 2 Round 1 审查总览与签收结论

- **Round 1 结论**：**`SIGN-OFF: CHANGES_REQUESTED`**（**`P0 = 0`，`P1 = 1`，`P2 = 1`**）
- **独立全量门禁与构建实测（WSL Node `v22.22.3` + `scripts/wsl-pnpm.sh`，`exit = 0`）**：
  - `@wuxia/mobile-web` `typecheck`：**PASS**；`lint`：**PASS**；
  - `@wuxia/mobile-web` `test`：**`5/5` 文件、`22/22` 用例全绿**（含 `v011-clarity-and-rest.test.tsx` `3/3`）；
  - `@wuxia/mobile-web` `test:viewport`：**`VIEWPORT_SMOKE_OK`**（`360×780@2x`，`scrollWidth = 360`，`headerHeight = 46/92`，`hasPinnedBanner = true`，`hasReplayBtn = true`，`selfWidth = 332`，`enemyWidth = 332`，`graphicCount = 0`，`consoleErrors = 0`，`pageExceptions = 0`）；
  - `check:cleanroom`：**`0` 违规（89 文件）**；`check:zero-graphics`：**`0` 违规（5 清单 + 59 源码/内容文件）**；
  - `apps/mobile-web/{src,tests}/**` + `vite.config.ts` + `index.html`：**`0 BOM`、`0 CRLF`**；
  - 构建产物实核：`dist-pwa/sw.js` 存在且含 **`5` 项 `integrity:"sha256-..."` SRI 校验**；`dist-cap/` 存在且 **`0` 个 `sw.js`**；
  - 纯离线/零联网/零账号实扫：`apps/mobile-web/src/**` 与 `index.html` **`0` 处** `fetch`/`XMLHttpRequest`/`WebSocket`/`https?://`/`localStorage`/`cookie`/`oauth` 泄露；
  - **WCAG 2.1 AA 对比度实算**（[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css)）：三套主题（`paper`/`night`/`terminal`）全部新增及核心语义色（`--ink-accent`、`--ink-damage`、`--danger-fill`/`--danger-text`、`--ink-sub`、`--ink-dim`、`--ink-link`）均 **`>= 4.84:1`**（`paper`：`accent/page=5.24, accent/panel=4.84, dmg/page=6.68, critBadge=7.95`；`night`：`accent/page=8.80, critBadge=5.65`；`terminal`：`accent/page=12.73, critBadge=10.63`）。

### 6 张 `360×780@2x` 真实截图逐张一手视觉审计（全部 PASS）

| 截图 | 核验要点与实观结论 | 结论 |
| :--- | :--- | :---: |
| `v011-1-explore.png` | 46px 双区顶栏（`安平镇西街` / 加粗 `气血 100/100` 胶囊）；单帧书页主舞台含下划线可查物 `老水井`；底部单行 `人物 [周教头] ... [休整]` + `去向 [悦来客栈] [北郊林道]` + 4 页签，零拥挤/零溢出。 | **PASS** |
| `v011-2-rest-drawer.png` | 顶栏红字 `血 41/93 [内伤] · 内 2/2`；`[休整]` 抽屉（`休整与修炼` / `粒度 破境` / `收起`）完整展示气血/健康满值/内伤/内力/食水；5 条正交指令行（`吸气 · 内力补血`、`疗伤 · 修复内伤`、`打坐 · 修炼内力`、`歇息 · 安全宿歇`、`闭关 · 离线修行`）左右对齐清晰，无纵向滚动条、无生硬折行。 | **PASS** |
| `v011-3-combat-round.png` | 92px 顶部吸顶双行全宽对阵条（`生死决斗 · 第 19 合 \| 回放(18) 流速 瞬出`、`【你】 血 53/91 [伤·满100] \| 内 2/2`、`疤面恶徒 血 46/52 [伤] \| 不堪一击·衣衫染血`）零截断；主舞台聚焦最近 1 回合（`── 第 18 合 ──`），3 行战报 + 琥珀金（`--ink-accent`）敌方受创行 + 详细余血，底部招式牌区无大拇指遮挡状态条。 | **PASS** |
| `v011-4-combat-replay.png` | 顶部双行对阵条保持吸顶，只读回放抽屉仅显示 `战报回放 · 对阵疤面恶徒` 与 `返回战局`，**无 `← 更多`、无底部 4 页签**，按倒序回合渲染历史战报，权限隔离严密。 | **PASS** |
| `v011-5-post-combat.png` | 顶栏 `<40%` 血反白绛红危急徽章 `[血 37/91·危] [伤·满100]` 与 `疤面恶徒 血 0/1 [伤]` 清晰醒目；主舞台展示致胜一击 + `TwoStepConfirmPrompt`（左 `[手下留情]` / 右实底绛红 `[确认痛下杀手]`）完整落在视口内，底部提示 `胜负已分，请于上方定夺生死`。 | **PASS** |
| `v011-6-explore-injured.png` | 战后返回探索态保留熟路简景 + `环顾` 链接 + 战后结算 + 行内 `回放本战（1合）` 按钮；顶栏 `[血 1/20·危] [内伤]` 与底栏绛红 `休整·伤` 一致呼应。 | **PASS** |

### 代码层核心肯定项（经逐文件通读核实）
- **战中 `[回放(N)]` 权限隔离 & WXM1 零膨胀**：[App.tsx#L121](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L121) 限制战中仅允许 `activeOverlay === 'replay'`；[PureTextOverlaySheet.tsx#L285](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L285) 隐藏 `← 更多` 并将 `onDispatchCommand={() => {}}`；`combatReplays` 仅存内存（上限 3 战 × 200 回合），不入 `GameState` 与 `WXM1`；`openReplay()` 先执行 `flushPlaybackQueueSynchronously()`，防半拍态错位。
- **3 拍防剧透与断线读档零死锁**：[gameStore.ts#L504-L535](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L504-L535) 与 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx) 通过 `presentedFrame` 同步到 `applyFrameAtBeat`；读档恢复 `post_combat_choice` / `activeCombat` / `activeDialogue` 均完整重建交互块，`0` 死锁；`batchGranularity` 默认 `'one_step'` 且彻底清除 `260ms` 轮询闪烁定时器。
- **`[休整]` 五令与 `[武学]` 面板口径一致（含 `AUD-08`）**：[ContextQuickTextRow.tsx#L456-L515](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L456-L515) 与 [PureTextOverlaySheet.tsx#L533-L711](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L533-L711) 统一消费 `selectRestMenuPreview` 与 `restVm.hasActiveSectForce`，`visibilitychange` 返前台与非只读命令均可自动 `RESOLVE_OFFLINE`。

---

## 六、Wave 2 Round 1 发现问题清单（1 项 P1 阻塞 + 1 项 P2 建议）

### `V11-W2-D-01` [P1 阻塞 · 读档/导入含活跃闭关态（`offlineSession`）时主舞台顺序倒置，且下一次原地操作导致双份 `room_header` 叠屏]
- **责任作者**：`mobile-architect`（[gameStore.ts#L594-L645](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L594-L645) `enterPlayingWithState` 与 [gameStore.ts#L173-L204](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L173-L204) `applyExplorationStageBlocks`）
- **根因定位**：
  1. 玩家进入 `闭关 · 离线修行` 后关闭页面，稍后重开读档或导入密令触发 `enterPlayingWithState`：第 `596-604` 行先把 `RESOLVE_OFFLINE` 的 `offRes.textBlocks` 压入 `initialBlocks[0]`，第 `635` 行才把 `room_header` 压入 `initialBlocks[1]`，导致出关结算提示倒挂在房间景物上方，破坏单帧书页 `blocks[0].kind === 'room_header'` 不变量；
  2. 更严重的是，当玩家随后执行任意原地操作（如点 `吸气`/`打坐`/`环顾`/检视）时，[applyExplorationStageBlocks#L179-L180](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L179-L180) 仅判断 `existing[0]?.kind === 'room_header'`——因 `existing[0]` 是离线结算 `system_notice`，判定为 `false`，于是把新 `fallbackHeader` 放回 `blocks[0]`，同时将**原 `existing`（含索引 1 的旧 `room_header`）整段塞进 `feedbacks`**！结果屏幕主舞台同时渲染**两份完整的房间描述**（简景 `room_header` 在顶 + 旧详景 `room_header` 卡在反馈区），并顺带把刚结算的闭关收获挤出 3 条反馈上限！
- **一手运行时复现证据**（独立探针 `v011_w2_offline_probe.ts`，加载带 3 分钟 `offlineSession` 的存档后执行 `RECOVER_HP`）：
  - `AFTER_LOAD_BLOCKS`：`[system_notice("闭关打坐共结算 3 分钟..."), room_header("【安平镇西街】..."), system_notice("· 江湖密令核验无误...")]`；
  - `AFTER_ACTION_BLOCKS`：`[room_header("【安平镇西街】· 见：1人..."), room_header("【安平镇西街】\n青石长街..."), system_notice("· 江湖密令核验无误..."), system_notice("外伤气血已满...")]`；
  - 实测 **`ROOM_HEADER_COUNT_AFTER_ACTION = 2`**，且 `闭关打坐共结算 3 分钟` 被直接挤丢。
- **最小精确修复方案与验收标准**：
  1. 在 [gameStore.ts#L594-L645](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L594-L645) `enterPlayingWithState` 中，将 `offRes.textBlocks` 暂存为 `offlineBlocks`；进入探索态（`else` 分支）时保证顺序为 `[roomHeader, ...[...offlineBlocks, ...extraBlocks].slice(-MAX_ROOM_FEEDBACK_BLOCKS)]`（战中/对话分支保持 `[...offlineBlocks, ...extraBlocks]`）；
  2. 在 [gameStore.ts#L173-L182](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L173-L182) `applyExplorationStageBlocks` 中改为 `const existingHead = existing.find((b) => b.kind === 'room_header'); let head = existingHead ?? fallbackHeader; let feedbacks = existing.filter((b) => b.kind !== 'room_header');`，从数据结构上永保 `room_header` 唯一置顶、绝不漏入反馈队列；
  3. 在 [v011-clarity-and-rest.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx) 补充 1 项回归用例：加载含活跃 `offlineSession` 的存档/密令后，断言 `blocks[0].kind === 'room_header'`、离线结算块位于其后，且再执行一次原地操作后 `blocks.filter(b => b.kind === 'room_header').length === 1` 且未丢出关结算。

### `V11-W2-D-02` [P2 建议优化 · 对话触发敌先手开战时 `capturePreCombatContext` 的 1 拍预捕盲区]
- **责任作者**：`mobile-architect`（[gameStore.ts#L288](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L288)）
- **详情与建议**：`capturePreCombatContext` 仅在 `prevState.activeCombat !== null` 或 `command.type === 'START_COMBAT'` 时预捕 `preFrame`；当前 `anping_demo` 尚无通过 `CHOOSE_DIALOGUE` 效果 `start_combat` 触发的敌先手伏击战（故不阻塞 `v0.1.1`），但后续 `v0.2` 剧情若由对话直接引战且敌方先手，第 1 拍播放期间 `preFrame` 为 `null` 会短暂回退显示受击后的 `committedState` 气血。建议在 `dispatchCommand` 检测到 `!wasInCombat && Boolean(startedEv)` 且 `preFrame === null` 时，按 `prevState.player` + `registry.getNpc(enemyId)?.combat_stats` 兜底构造 `preFrame`，一劳永逸消除剧透盲区。

---

## 七、Wave 2 Round 2 复核放行条件

请 `@mobile-architect` 修复 `V11-W2-D-01`（P1，顺手可评估合入 `V11-W2-D-02`）并补齐对应回归单测，重跑 `@wuxia/mobile-web` `typecheck / lint / test / test:viewport` 后交回 `@cr-domain` 快速复核并签发 Wave 2 `SIGN-OFF: PASS`。

---

## 八、Wave 2 Round 2 独立复核与最终签收（PASS）

> **复核时间**：2026-12-29 | **复核人**：`cr-domain`（领域还原、数值一致性与交互/视觉审查员 · `Gemini Neon XHigh`）
> **复核对象**：`mobile-architect` 提交的 Wave 2 Round 1 修复（#240，`/ws` `20261229_v011_web_clarity_and_sri` `rev=9`）

### 1. Wave 2 Round 1 议题逐项一手核销（`2/2 CLOSED`）

| 编号 | 级别 | Round 2 一手复核与实跑探针证据 | 状态 |
| :--- | :---: | :--- | :---: |
| **`V11-W2-D-01`** | **P1** | 逐行复核 [gameStore.ts#L170-L202](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L170-L202)（`applyExplorationStageBlocks` 改为 `existing.find(b => b.kind === 'room_header')` 与 `existing.filter(b => b.kind !== 'room_header')`）、[gameStore.ts#L593-L654](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L593-L654)（`enterPlayingWithState` 探索分支严格按 `[roomHeader, ...[...offlineBlocks, ...extraBlocks].slice(-MAX_ROOM_FEEDBACK_BLOCKS)]` 拼装）与新增回归单测 [v011-clarity-and-rest.test.tsx#L298-L341](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L298-L341)；并在**原始失败探针 `v011_w2_offline_probe.ts`** 下复跑实测：`AFTER_LOAD_BLOCKS[0].kind === 'room_header'`、`AFTER_ACTION_BLOCKS[0].kind === 'room_header'`、**`ROOM_HEADER_COUNT_AFTER_ACTION = 1`**，且 `闭关打坐共结算 3 分钟` 完整保留于主舞台反馈队列。 | **CLOSED** |
| **`V11-W2-D-02`** | **P2** | 逐行复核 [gameStore.ts#L254-L280](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L254-L280) 抽取 `buildPreCombatForNpc` 并在 [gameStore.ts#L851-L853](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L851-L853) 对 `!wasInCombat && (isNowInCombat || startedEv)` 且 `!preFrame` 兜底构造战前 `resolvedPreFrame`/`resolvedPreMeta`，补全未来对话/效果触发敌先手开战场景下的第 1 拍防剧透保护。 | **CLOSED** |

### 2. 独立全量门禁复跑实测（WSL Node `v22.22.3` + `scripts/wsl-pnpm.sh`，`W2_R2_EXIT = 0`）
- 原始失败探针 `v011_w2_offline_probe.ts`：**`ROOM_HEADER_COUNT_AFTER_ACTION = 1`**（`blocks[0]` 恒为单份 `room_header`，离线结算零丢失）；
- `@wuxia/mobile-web` `typecheck`：**PASS**；`lint`：**PASS**；
- `@wuxia/mobile-web` `vitest run`：**`5/5` 文件、`23/23` 全绿**（含 `v011-clarity-and-rest.test.tsx` `4/4`）；
- `@wuxia/mobile-web` `test:viewport`：**`VIEWPORT_SMOKE_OK`**（`360×780@2x`，`scrollWidth = 360`，`headerHeight = 46/92`，`hasPinnedBanner = true`，`hasReplayBtn = true`，`selfWidth = 332`，`enemyWidth = 332`，`graphicCount = 0`，`consoleErrors = 0`，`pageExceptions = 0`）；
- `check:cleanroom`：**`0` 违规（89 文件）**；`check:zero-graphics`：**`0` 违规（5 清单 + 59 源码/内容文件）**；
- 改动文件卫生与产物核实：`gameStore.ts` 与 `v011-clarity-and-rest.test.tsx` 均 **`0 BOM`、`0 CRLF`**；`dist-pwa/sw.js` 含 `5` 项 `integrity:"sha256-..."`，`dist-cap` 含 `0` 个 `sw.js`；6 张 `360×780@2x` 视觉截图继续有效（本次未改动任何 UI/CSS）。

### 3. Wave 2 Round 2 最终签收结论

- **结论**：**`SIGN-OFF: PASS`**（遗留 **`P0 = 0`，`P1 = 0`，`P2 = 0`**）。
- `20261229_v011_web_clarity_and_sri` 的 6 张实机视觉验收、前端交互清晰度、双行吸顶对阵条、战中 `[回放(N)]` 权限隔离、3 拍防剧透、5 令 `[休整]` 抽屉、闭关读档/切前台自动结算及纯离线零红灯护栏全部验证闭环，准予封板。
