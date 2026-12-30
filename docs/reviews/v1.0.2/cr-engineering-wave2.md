# v1.0.2 Wave 2 独立工程交叉审查报告（第一性原理移动交互 / 抽屉互斥与 1A 十字罗盘 / 双资源实时预览 / 奥卡姆剃刀死代码瘦身）

- **审查员**：`cr-engineering-v2`
- **审查轮次**：Wave 2 Round 1
- **关联 `/ws` 任务**：`20261230_v102_web_ux_razor_compass_tabs`（`rev=3`，`status=pending_review`，`ui-v102-dev -> cr-domain-v2,cr-engineering-v2`）
- **审查分支与基线**：`feat/v1.0.2-ux-first-principles`（基于 `main` `38ab6b2` / `v1.0.1` 及已封板 `36/36` 的 Wave 1）
- **审查结论**：**`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 2`）**

---

## 1. 一手独立核验清单与全量门禁结果

本轮审查全部由审查员在 WSL（`Ubuntu-24.04`，Node `v22.22.3`，`pnpm@10.34.10`）独立重跑构建、无头 Chromium 视口冒烟及逐文件源码/截图比对，未采信二手摘要：

1. **范围、冻结边界、字节卫生与 `/ws` 健康度**：
   - Wave 2 增量严格收敛于 `apps/mobile-web/src/`（13 个文件）与 `apps/mobile-web/tests/`（9 个更新 + 1 个新增 `v102-first-principles-ux.test.tsx`），共 23 个文件。
   - 冻结边界零越界：Wave 2 对 `packages/**`、`content/**`（含冻结 `content/core/*` 与 `content/packs/anping_demo/*`）、`package.json`、`pnpm-lock.yaml` 均为 `0` 额外改动；`36/36` 个已封板（`0444`）`/ws` 历史任务零触碰。
   - 字节级卫生：23/23 个 `apps/mobile-web` 变更与新增文件全部满足 **UTF-8 无 BOM（`bom=False`）、纯 LF（`cr=False`）、0 Emoji、0 TypeScript `any`**。
   - `/ws` 审计：`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`，`ws.py board --check` 输出 `BOARD.md is in sync.`。
2. **WSL 全量门禁独立实跑结果（全部退出码 `0`）**：
   - `wsl-pnpm.sh -r typecheck`：**PASS**（4/4 子包 `tsc --noEmit` 零错误）。
   - `wsl-pnpm.sh lint` & `wsl-pnpm.sh --filter @wuxia/mobile-web lint`：**PASS**（全仓与前端包 `0 errors, 0 warnings`）。
   - `wsl-pnpm.sh -r test`：**PASS**（全仓 **`34 files / 211 tests` 全绿**：`@wuxia/content-schema` `5/30` + `@wuxia/engine` `14/106` + `@wuxia/cli-runner` `3/7` + `@wuxia/mobile-web` `12/68`［含新增 `v102-first-principles-ux.test.tsx` `4/4` 及迁至 `more` 页的 `update-check.test.tsx` `13/13`］）。
   - `wsl-pnpm.sh content:balance-check`：**PASS**（`[BALANCE-GATE-OK]`，`514` 场对战 `0` 平局 `0` 异常）。
   - `wsl-pnpm.sh build:pwa` + `node scripts/check-pwa-artifacts.mjs --pwa`：**PASS**
     - **`code_gzip9 = 178,294 B`**（`index-BjqT5IWt.js = 174,269 B` + `index-DRAI5eqa.css = 4,025 B`），较 Wave 1 Round 2（`183,644 B`）**净减 `5,350 B`**，大幅优于 Wave 1 交接护栏 `[V102-W1-E2-01]` 要求的 `<= 182,000 B`（距 `184,320 B` 硬上限保留 **`6,026 B`** 充裕安全余量）；
     - `world_gzip9 = 104,735 B <= 262,144 B`（`wuxia-world.03c907aa8279.json`）；
     - `sw_sri = 6/6 sha256 verified (0 mismatches)`；`zod_leaks = 0`。
   - `wsl-pnpm.sh build:cap` + `node scripts/check-pwa-artifacts.mjs --cap`：**PASS**（`[CAP-ARTIFACTS-OK] sw_files=0; total_files=5; world_gzip9=104,735 B`）。
   - `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport`：**PASS**（`VIEWPORT_SMOKE_OK`，真机级 `360×780 @ 2x` 无头 Chromium + CDP 实测 `17px` 与 `21px` 全链路：`worldBundleRequests = 1`、`consoleErrors = 0`、`pageExceptions = 0`、全视图 `scrollWidth = 360`）。
   - `wsl-pnpm.sh check:cleanroom`（`142` 文件 `0` 违规）& `wsl-pnpm.sh check:zero-graphics`（`5` 清单 + `94` 文件 `0` 违规）：**PASS**。

---

## 2. 核心架构、包体、状态同步与布局几何审计

### 2.1 Wave 1 交接护栏闭环核验（`[V102-W1-E2-01]` & `[V102-W1-E2-02]`）
1. **死代码真实裁剪与 Tree-Shaking（`[V102-W1-E2-01]` -> 已闭环）**：
   - 核查 `apps/mobile-web/src/store/gameStore.ts`、`ui/PureTextOverlaySheet.tsx`、`ui/ContextQuickTextRow.tsx`：并非用 CSS 隐藏，而是从组件树与 Store Action 中彻底移除了 7 项高阶偏好开关 UI、探索态命令行输入框（`cmdInputBar` / `submitTextCommand`）、人物页 50 境界目录墙与 `hitWeightLabel`、悬赏与传闻页重复 `recentLogs`、存档页重复 `settings-version-card`。
   - 移除 `submitTextCommand` 对 `@wuxia/engine` `parseTextCommand` 的引用后，Vite/Rollup 在不改动 `@wuxia/engine` 源码（保留 `cli-runner` 正常使用）的前提下自动将 `parser.ts` 从前端包 Tree-Shake 剔除，使 `code_gzip9` 从 `183,644 B` 直降至 `178,294 B`（`-5,350 B`）。
2. **部分武学受阻时的经验横幅门控（`[V102-W1-E2-02]` / `[V102-W1-D2-03]` -> 已闭环）**：
   - `apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L775-L779` 严格判断 `!npcSheet.teachableSkills.some((sk) => sk.canLearn) && npcSheet.blockedByExpMinReq !== null && npcSheet.blockedByExpMinReq !== undefined`，仅当师父名下全部可授武功均无法学习且存在实战经验门槛阻塞时才展示顶部破局横幅；`v102-first-principles-ux.test.tsx#L150-L164` 已建立专项回归断言。

### 2.2 1s 只读挂机双资源心跳与零漂移当秒亮钮机制
- **零写盘与生命周期安全**：`apps/mobile-web/src/App.tsx#L32-L43` 仅在 `screen === 'playing' && committed !== null && !isCombatDisplayActive && !inDialogue` 时挂载 `1000ms` `setInterval`，当 `document.visibilityState === 'hidden'` 时跳过刷新，并在卸载或进入战斗/对话时自动 `clearInterval`；心跳仅递增局部渲染计数并读取 `store.getState().getPendingIdlePreview()`，零 `step()`、零 IndexedDB 写入、零 `localStorage` 写入。
- **单一算术真源与点击零反悔**：`gameStore.ts#L2035-L2065` 将 `wallMeta`（`lastTickWallMs`、`maxSeenWallMs`、`carry`、`combatEntryRates`）原样传入 `@wuxia/engine` `previewPendingIdle`；`ContextQuickTextRow.tsx#L502-L519` 构造 `liveOverrides = { exp: liveExp, potential: livePot, gold: liveGold }` 同步喂给 `selectNpcTextSheet` 与 `selectNextStepHint`。当玩家点击刚刚随挂机点亮的 `learn-skill-*` 按钮时，`runInstantBatch`（`gameStore.ts#L1822`）在 `stepBatch` 前先行执行 `settleWallIdleOnState(..., { forceFlush: true })` 将同一 `computeIdleTick` 收益正式入账，确保点亮当秒点击 100% 升级成功、零 off-by-1 回退。

### 2.3 5 张 `360×780 @ 2x` 终版截图与全图 44 节点几何边界审计
逐张核验 `v102-1` 至 `v102-5` 实拍截图并结合 CDP 几何实测与全量 44 节点数据扫描：
- **顶栏双行 + 底栏 5 栏（`v102-1` / `v102-3`）**：探索态顶栏实测高 `61px`（上行 `36px` 左地名 `▾` 直达地图、右气血/内力胶囊直达休整；下行 `24px` `tabular-nums` + `formatCompactNumber` 展示 `实战经验 · 潜能 · 银两` 直达人物）；底栏 5 栏 `江湖 | 人物 | 武学 | 行囊 | 更多` 单行排布，单键宽约 `68.8px`、高 `44px`，无折行无挤压。
- **严格抽屉互斥（`v102-2`）**：`isExploreDrawerOpen` 为真时直接卸载 `.context-dock`（`learnDrawer17.dockHidden = true`），配 `2px` 墨色顶线分隔，主阅读舞台仍保留 `263px` 可视高度（4~5 行正文清晰可读），点右上「收起」或底栏「江湖」均可无死角返回探索态。
- **1A 中心地名十字罗盘（`v102-1` + 全图 44 节点扫描）**：人物暖底药丸与白底细框方向键（`var(--bg-paper)` + `1px solid var(--border-strong)`）中间由 `1px` 分隔线清晰切分；中行 `minmax(0, 1fr) auto minmax(0, 1fr)` 实测 `安平镇西街`（`wRight=122 <= cLeft=142`, `cRight=218 <= eLeft=262`, `wTop=eTop=636`, `minH=44`）。对 `wuxia-world.bundle.json` 全部 44 个节点做穷举宽度核算：5 字地名节点（中心锚点宽 `76px`，两侧轨道各 `124px`）上东西向去向最长为 4 字带 `(回)`（实测 `110px <= 124px`）；含 5 字去向带 `(回)`（约 `123px`）的 5 个节点自身均为 4 字地名（中心锚点宽 `64px`，两侧轨道各 `130px >= 123px`），全图 44 节点 100% 零截断、零水平溢出。
- **「更多」零滚动与旧档兼容（`v102-4` / `v102-5`）**：`moreTop17.zeroVerticalScroll = true`（一屏零滚动容纳版本更新卡 + 4 菜单 + 3 组直观分段设置）；`storage.ts` `sanitizePreferences` 与 `SaveEnvelope v1` / `WXM1`（21px 终局实测 `1,097 <= 3,000` 字）完整保留对历史存档与历史 `ui_preferences_v1` 字段的向后兼容解析，旧档 `showCmdInput: true` 或 `handMode: 'left'` 不会报错亦不会复活已删控件。

---

## 3. 问题分级清单（`P0 = 0, P1 = 0, P2 = 2`）

### `[V102-W2-E2-01]`（`P2` · 未来内容扩展防御）`.compass-btn` 在 `inline-flex` 下的超长文本省略号行为
- **位置**：`apps/mobile-web/src/styles/tokens.css#L168, L336`、`apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L548-L564`
- **说明**：当前全图 44 节点经穷举核验，所有东西向出口按钮宽度（最大 `123px`）均小于所在行的 `1fr` 轨道宽度（`124px~130px`），无任何截断。但 `.compass-btn` 继承了 `.chrome-action-btn` 的 `display: inline-flex`，在 CSS 规范下 flex 容器自身的 `text-overflow: ellipsis` 不会生成 `…`（仅由 `overflow: hidden` 截断）。若未来新资料片引入 6 字以上超长去向名，建议在按钮内层包裹单层 `overflow: hidden; text-overflow: ellipsis` 块级 `<span>`。

### `[V102-W2-E2-02]`（`P2` · 触控热区观察项）顶栏第 2 行资源细条（`24px`）与学武抽屉紧凑分段控件（`32px`）的次级热区高度
- **位置**：`apps/mobile-web/src/styles/tokens.css#L147-L164, L302`
- **说明**：顶栏第 2 行 `header-sub-strip` 为控制顶栏总高在 `61px` 内采用 `360×24px` 全宽点击热区（其跳转目标「人物」已有底栏 `68.8×44px` 的主 Tab 一触直达兜底），抽屉内 `学满 | 升1级` 紧凑分段按钮高 `32px`。实机布局无相邻误触隐患，记录备考，不阻塞当前版本发布。

---

## 4. 签字结论

- **Wave 2 工程审查结论**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 2` 项非阻塞远期观察项，准予封板 Wave 2 并进入收官封版流程）。
