# `v0.1.2` Wave 2（`20261229_v012_web_ux_idle_help`）独立工程、React 19 裁剪安全性、SRI、包体与全仓门禁审查报告（Round 1 & Round 2 终审）

- **审查员**：`cr-engineering`（`Gemini Carbon (High)`）
- **关联 `/ws` 任务**：`20261229_v012_web_ux_idle_help`（门禁汇总单：`20261229_v012_cr_gate`）
- **审查基准**：[MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md)、`#372 / #378 / #379 / #385` 施工与审计契约（严审 `apps/mobile-web/vite.config.ts` React 19.3 死分支裁剪安全性与升级脆弱性、`ZHOUTIAN-CR-01..04` 全 4 锁、`dist-pwa/assets/*.{js,css}` GNU `gzip -9 < 153,600 B`、`dist-pwa/sw.js` `5/5` `sha256` SRI 零误差、`dist-cap` `0 sw.js`、全仓 4 包门禁与真实 Headless Chromium 端到端压测）。
- **Round 1 审查结论**：`CHANGES_REQUESTED`（`P0 = 0`, `P1 = 1`, `P2 = 1`）。
- **Round 2 终审结论**：**`SIGN-OFF: PASS`（`P0 = 0`, `P1 = 0`, `P2 = 0`）**。Round 1 检出的 `W2-E1-01`（P1）与 `W2-E1-02`（P2，连同 `@cr-domain` `#380` `W2-D1-01`）已全部根治并通过真实生产构建 + Headless Chromium `<ErrorBoundary extends Component>` & `React.lazy/<Suspense>` 实装验证；最新 `dist-pwa/assets` GNU `gzip -9 = 152,301 B < 153,600 B`（安全余量扩大至 `+1,299 B`），全仓 `118/118` 单测、`5/5` `sha256` SRI、`0 sw.js`（`dist-cap`）与 `VIEWPORT_SMOKE_OK` 全绿闭环。
  - 全仓 4 包 `typecheck / lint / vitest`（`116/116`）、`test:viewport`（`360×780@2x` `17px/21px`）、真实 Headless Chromium 生产包全路径异常压测（`consoleErrors = 0, pageExceptions = 0`）、`dist-pwa` 包体（实测 GNU `gzip -9 = 153,240 B < 153,600 B`）、`5/5` `sha256` SRI、`dist-cap` `0 sw.js`、`ZHOUTIAN-CR-01..04` 全 4 锁、`updateCheck.ts` 会话锁存与 5 张 `360×780@2x` 真机截图均已一手核验通过；
  - 但在最高优先级审计项 **[vite.config.ts#L303-L317](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L303-L317) React 19.3 内部裁剪规则** 中检出 **1 项 `P1` 高风险工程缺陷（`W2-E1-01`）**（仅在 `vite build` 生效而跳过 `vitest/dev` 的 `ClassComponent / Suspense / Offscreen -> return null;` 生产静默白屏陷阱、`^19.0.0` 未锁版且无匹配数断言导致 5 个函数名在 `19.3.1` 已静默失配、跨行非平衡 `[\s\S]*?\)\)\s*:` 正则截断风险、以及对 7 个非 void 内部函数强注 `return;` 的返回类型破坏），附带 `/tmp` 实证可行的 `< 153,600 B` 安全替代方案，退回 `@mobile-architect` 收口后进入 Round 2 终审。

---

## 一、Round 1 独立全量门禁与生产包端到端压测实录

通过 WSL `Ubuntu-24.04`（`./scripts/wsl-pnpm.sh`，`set -euo pipefail` 严格保留真实退出码）独立复跑全部门禁：

| 门禁项 | 一手复跑实测结果 | 状态 |
|---|---|---|
| `content:lint` & `@wuxia/content-schema` | `[CONTENT-LINT-OK]`；`tsc --noEmit` `0` 错；`eslint` `0` 错；`vitest` `1/1` 文件 **`12/12` 通过** | **PASS** |
| `@wuxia/engine` | `tsc --noEmit` `0` 错；`eslint` `0` 错；`vitest` `8/8` 文件 **`56/56` 通过**（v8 覆盖率 `Lines = 86.65% >= 85%`） | **PASS** |
| `@wuxia/cli-runner` & `play:cli` | `tsc --noEmit` `0` 错；`eslint` `0` 错；`vitest` `2/2` 文件 **`5/5` 通过**；`play:cli` 非交互 `look,status,调息,quit` 正常退出 | **PASS** |
| `@wuxia/mobile-web` `typecheck / lint / test` | `tsc --noEmit` `0` 错；`eslint` `0` 错；`vitest` `7/7` 文件 **`43/43` 通过**（含 `update-check 13/13`、`v012-ux-idle-help 7/7`；全仓合计 **`116/116`**） | **PASS** |
| `build:pwa` 包体与 `5/5` Workbox SRI | `assets/index-DoX4adHf.js`（raw `463,145 B`，GNU `gzip -9 = 150,180 B`）+ `assets/index-T3JUMYlk.css`（raw `11,998 B`，GNU `gzip -9 = 3,060 B`）= **`153,240 B < 153,600 B`**（余量 `+360 B`）；`dist-pwa/sw.js` `5/5` 条目 `sha256` 逐字节校验 `0` 误差 | **PASS** |
| `build:cap` SW 隔离门禁 | `dist-cap/` 递归扫描 `*sw*.js` = `0` 文件（严格 `0 sw.js`） | **PASS** |
| `test:viewport`（`360×780@2x` `17px/21px`） | `VIEWPORT_SMOKE_OK`：`scrollWidth = 360`、探索顶栏 `46px`、战斗双行顶栏 `92px`、`row1SingleLine = true`、`江湖指南` `21px` 5 卡零溢出、`graphicCount = 0`、`consoleErrors = 0`、`pageExceptions = 0` | **PASS** |
| 独立 Headless Chromium 生产包异常/全路径压测 | 直接挂载 `dist-pwa/` 走完：创角 → 请教武艺 → 比武切磋收手 → 休整一键调息 → 武学/行囊 → `更多 -> 江湖指南` 5 卡 → 手动存盘/覆写二次确认 → 导出 `WXM1` → **输入损坏密令报错分支** → 恢复合法 `WXM1` → **破坏 IndexedDB 主槽触发 `.bak` 自动降级恢复** → 系统设置「检查更新」→ `visibilitychange/pageshow` 结算：实测 **`consoleErrors = []`、`pageExceptions = []`** | **PASS** |
| 合规、编码卫生、Scope 与进程清理 | `check:cleanroom` `92` 文件 `0` 违规；`check:zero-graphics` `5` 清单 `60` 文件 `0` 违规；改动文件 `0 BOM / 0 CRLF / 0 Emoji / 0 any / 0 @ts-ignore`；`package.json` `0` 触碰；`22/22` 已封存 `0444` 任务只读完好；`NO_ORPHAN_PROCESSES` | **PASS** |

---

## 二、周天墙钟壳层（`ZHOUTIAN-CR-01..04`）、`updateCheck.ts` 与真机截图审计

1. **持续周天墙钟壳层全 4 锁与存储沙箱核验 `[PASS]`**：
   - **纯壳层隔离与 `try/catch` 沙箱**：[gameStore.ts#L45-L53,#L470-L486](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L45-L53) 将 `{ eventSeq, lastTickWallMs, maxSeenWallMs, carry, combatEntryRates?, tabId }` 严格保存在 `SaveEnvelope.extensions.wallIdle` 与 `try/catch` 包裹的 `< 128 B` `localStorage['wuxia_auto_meta_v1']`（零污染 `GameState`），无痕模式/配额异常静默降级不崩；
   - **`ZHOUTIAN-CR-01A`（开抽屉/覆盖页前置结清）**：`setActiveOverlay(tab !== null)`（`#L1522-L1525`）与 `toggleQuickDrawer(next !== null)`（`#L1540-L1542`）在渲染前同步调用 `settleIdleNow()`，消除前台静置后 `pot === 0` 按钮灰死痛点；
   - **`ZHOUTIAN-CR-01B`（战中静默、进战 `combatEntryRates` 封顶、退战禁自动回外伤）**：`settleWallIdleOnState` 在 `state.activeCombat !== null` 时绝对静默（`#L569-L571`）；进战抓取整数三元组 `combatEntryRates`（`#L1211-L1219`）；退战以 `maxRates: entryRates` + `allowVitalRecovery: false` + `clearCombatEntry: true` 延后补发（`#L1348-L1354`），封堵战中换心法追溯刷潜与残血进战逃跑白嫖满血；
   - **`ZHOUTIAN-CR-03`（零进位微点击免克隆/免写 IDB）**：`!tick.hasAnyGain && rawSec < 60` 时仅推进 `wallMeta.carry`（`#L636-L647`），零 `step()`、零 `cloneState`、零 IndexedDB 写入、零 `virtualTimeSec` 抖动；
   - **`ZHOUTIAN-CR-04`（多页签同步中止重载 + 分级时钟回拨 + 定格源重置 + 旧 `offlineSession` 一次迁移）**：`abortIfStaleTab`（`#L540-L548`）在 `dispatchCommand / runInstantBatch / settleIdleNow` 入口同步比对 `local.tabId !== tabId && local.eventSeq > curState.eventSeq` 并中止旧页签覆写；时钟回拨 `[-300s, 0)` 静默计 `0`、`<-300s` 温和横幅提示；`new_game / manual_slot / external_import` 强制 `resetWallMeta` 归零 `carry`；旧 `v0.1.0/v0.1.1` `offlineSession` 一次性折算并清 `null`。
2. **`updateCheck.ts` 与设置页「版本与更新」零退化 `[PASS]`**：
   - [updateCheck.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/updateCheck.ts) 与 [PureTextOverlaySheet.tsx#L1149-L1189](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L1149-L1189) 完整保留会话级 `controllerchange` 锁存、`AbortController` 卸载清理与战中实时存盘提示，`13/13` 单测全绿。
3. **5 张 `360×780@2x` 真机截图目检 `[PASS，含 1 项 P2 布局小瑕疵]`**：
   - `v012-1-create.png` ~ `v012-5-help-settings.png` 均无横向溢出、无折行截断、无图形标签、4 底栏结构稳固；唯 `v012-4-skills.png` 中 `升1级` 循环钮挂在「激发槽位」标题右侧（详见 `W2-E1-02`）。

---

## 三、检出问题清单与可验证修改标准

### `W2-E1-01` `[P1 重要工程与升级安全风险]` — `vite.config.ts` 对 Closure 编译版 `react-dom-client` 实施无锁版跨行正则与 `ClassComponent / Suspense / Offscreen -> return null;` 生产态静默裁剪

- **责任作者**：`mobile-architect`
- **具体依据**：[apps/mobile-web/vite.config.ts#L221,#L303-L317](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L221) 对照 `node_modules/.../react-dom@19.3.1/cjs/react-dom-client.production.js` 与 [apps/mobile-web/package.json#L20-L21](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json#L20-L21) 一手审计：
  1. **生产态专属静默白屏陷阱（Dev/Vitest 与 Prod 行为分裂）**：`wuxia-react-client-esm-treeshake` 仅在 `command === 'build'` 时挂载（`vite dev` 与 `vitest` 均走原生 React 19），`#L313-L316` 将 `updateClassComponent`、`updateSuspenseComponent`、`updateSuspenseListComponent`、`updateOffscreenComponent` 静默改写为 `return null;`。由于 React 19 中错误边界（`<ErrorBoundary>` 的 `componentDidCatch / getDerivedStateFromError`）**仍无函数组件 Hook 替代、必须使用 `ClassComponent`**，且 M1+ 章节懒加载依赖 `<Suspense>`，一旦挂载上述任一组件，`typecheck / lint / vitest / vite dev` 会 100% 绿灯通过，而生产包 `dist-pwa / dist-cap` 将**静默渲染 `null`（整树白屏且 `0` 报错）**。
  2. **`"react-dom": "^19.0.0"` 未锁版 + 零版本守卫 + 零匹配计数断言（当前 `19.3.1` 已有 5 个函数名静默失配）**：`package.json` 为 `^19.0.0` 浮动范围，而 `react-dom-client.production.js` 系 Google Closure Compiler 产物。经一手扫描 `react-dom@19.3.1` 实测，`#L314` 硬编码的 12 个内部函数名中**已有 5 个（`mountClassInstance`、`constructClassInstance`、`adoptClassInstance`、`resumeMountClassInstance`、`updateClassInstance`）匹配次数为 `0`（已被 Closure 内联消除）**；小版本升级时内部符号重命名或内联将无声失效。
  3. **`commitRoot` 内跨行惰性正则 `[\s\S]*?\)\)\s*:` 存在语句截断风险**：`#L305-L308` 使用无语法边界的 `/shouldStartViewTransition\s*\?\s*\(pendingViewTransition\s*=\s*startViewTransition\([\s\S]*?\)\)\s*:\s*/` 直接改写 `commitRoot` 核心提交路径；一旦 `19.x` 小版本在 `startViewTransition(...)` 参数内出现嵌套函数调用加三元表达式，惰性 `[\s\S]*?\)\)\s*:` 将在参数中途提前闭合，破坏 `flushMutationEffects() / flushLayoutEffects() / flushSpawnedWork()`。
  4. **对 7 个非 `void` 内部函数强行注入裸 `return;`（返回 `undefined`）破坏类型契约**：`#L309-L312` 对 21 个函数统一注入 `return;`，但其中 `getViewTransitionName`（返回 `string`）、`getViewTransitionClassName`（返回 `string`，调用方判 `"none" !== props`）、`measureViewTransitionHostInstancesRecursive`（返回 `boolean`）、`applyViewTransitionToHostInstances`（返回 `boolean`）、`applyViewTransitionToHostInstancesRecursive`（返回 `boolean`）、`pushViewTransitionCancelableScope`（返回 `prevChildren`）、`collectClientRects`（返回 `boolean`）均为有返回值函数。
- **一手实测消融数据与安全收口路径（已在 `/tmp` 零改仓实跑验证）**：
  - 逐项消融实测（GNU `gzip -9`）：无新增 4 规则基线 `160,508 B` -> 仅规则 1（零 SVG 属性表）`159,548 B`（`-960 B`）-> 加 ViewTransition `156,224 B`（`-3,324 B`）-> 加 Suspense/Offscreen（保留 ClassComponent）`154,367 B`（`-1,857 B`）-> 全 4 规则 `153,240 B`（`-1,127 B`）。
  - 在 `/tmp` 实跑验证：**完全删除 `ClassComponent / Suspense / Offscreen`（`#L313-L316`）裁剪、完全删除跨行三元正则与 21 函数裸 `return;`（`#L305-L312`）**，改为：
    1. 仅在读取 `react-dom/package.json` 校验版本匹配（如 `19.3.1`，并对每条替换做精确匹配次数校验 `replaceExact`）的前提下：保留零 SVG 属性表裁剪 + 裁剪 `v0.1.1` 遗漏的 **100% 纯 SSR Hydration 专属死函数**（`updateDehydratedSuspenseComponent / canHydrateInstance / prepareToHydrateHostInstance / popHydrationState / clearHydrationBoundary / hideOrUnhideDehydratedBoundary / attemptExplicitHydrationTarget / getHydratableHoistableCache` 等，客户端 `createRoot` 100% 不可达，实测单步即省 **`-2,278 B`**）+ 仅对实验性 `ViewTransition` 做单 token 布尔常量折叠（`30 === x.tag -> !1`、`subtreeFlags & (33554432|18874368) -> !1`、`shouldStartViewTransition = !0 -> !1` 等，交由 Terser AST 安全消除死分支，零跨行截断、零返回类型篡改），**在 100% 完整保留 `ClassComponent`（`<ErrorBoundary>`）、`<Suspense>`、`<SuspenseList>`、`<Offscreen>` 的前提下已直接降至 `154,391 B`（距 `< 153,600 B` 仅差 `792 B`）**；
    2. 剩余 `~1,100–1,600 B` 直接从 `apps/mobile-web/src/**` 前端源码侧温和精简（如合并 `PureTextOverlaySheet.tsx` / `ContextQuickTextRow.tsx` / `gameStore.ts` 重复样板代码，或辅以纯客户端不可达的 `<head>` Hoistable / Form Server-Action 布尔折叠）即可稳稳落入 **`~152,400–153,100 B < 153,600 B`**。
- **修改验收标准**：
  1. 从 `apps/mobile-web/vite.config.ts` 中**彻底移除**对 `ClassComponent / Suspense / SuspenseList / Offscreen`（`updateClassComponent`、`updateSuspenseComponent`、`updateSuspenseListComponent`、`updateOffscreenComponent`、`recursivelyTraverseReappearLayoutEffects`、`commitOffscreenPassiveMountEffects`、`retryTimedOutBoundary` 及 5 个已失效死符号）的 `return null;` 篡改，并在 `apps/mobile-web/tests/` 新增 1 条对生产构建逻辑（或组件树包裹 `<ErrorBoundary extends React.Component>` + `<Suspense>`）不白屏的回归护栏；
  2. 移除 `#L305-L312` 的跨行 `[\s\S]*?\)\)\s*:` 三元正则与对非 void 函数的裸 `return;` 注入；所有针对 `react-dom-client.production.js` 的重写必须校验 `react-dom` 精确版本号并对每条规则执行匹配次数断言（版本变化或失配时显式抛错/安全回退，绝不静默产出半截代码）；
  3. 重新执行 `build:pwa` 与 `build:cap`，确保 `dist-pwa/assets/*.{js,css}` GNU `gzip -9 < 153,600 B`、`dist-pwa/sw.js` `5/5` `sha256` SRI 零误差、`dist-cap` `0 sw.js`、`test:viewport` 与全量 Vitest 100% 绿灯。

---

### `W2-E1-02` `[P2 交互一致性与边界小瑕疵]` — 武学页 `skills-batch-cycle`（`一键学满 / 升1级`）挂在「激发槽位」标题行，全卸下特殊武学且无基本功时会隐没

- **责任作者**：`mobile-architect`
- **具体依据**：
  - [PureTextOverlaySheet.tsx#L597-L600,#L616-L627](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L597-L600) 将 `<CyclingTextControl testId="skills-batch-cycle" ... />` 包裹在 `{activeSlotRows.length > 0 ? ... : null}` 的「激发槽位」标题右侧；
  - 一方面如真机截图 `v012-4-skills.png` 所示，「激发槽位」卡片内仅有 `卸下` 按钮，其右上角悬着无前缀的 `升1级` 语义错位；另一方面若角色仅习得门派武学（基本功 0 级）并点击 `卸下主槽` + `卸下招架`，`activeSlotRows.length` 变为 `0`，`skills-batch-cycle` 随之消失，而下方「所习武学」卡片中的 `潜能研习` 仍受 `batchGranularity` 控制。
- **修改验收标准**：将 `skills-batch-cycle` 从「激发槽位」标题行下移至 `#L661`「`所习武学（{allSkills.length}）`」标题行右侧（`row-between`，`0` 字节增量，保留原 `data-testid="skills-batch-cycle"`），使其紧邻实际受控的武学卡片且不受槽位卸空影响。

---

## 四、CR Round 2 复核与终审签收（对照 `#385`）

`@mobile-architect` 在 `#385` 提交针对 `W2-E1-01`（P1）、`W2-E1-02`（P2）与 `W2-D1-01`（P2）的整改并重刷 `dist-pwa / dist-cap` 与 5 张真机截图后，经逐行逐匹配位源码审计与 WSL 真实生产态 Headless Chromium 独立验证，全部闭环通过：

### 1. 问题闭环逐项核对 `[2/2 CLOSED]`
1. **`W2-E1-01` `[P1]` `CLOSED`**（[vite.config.ts#L164-L324](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L164-L324)、[vite-react-prune.test.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/vite-react-prune.test.ts)）：
   - **完整恢复核心协调器组件能力**：已彻底删除全部 `ClassComponent / Suspense / SuspenseList / Offscreen`（`updateClassComponent` 等及 5 个失效符号）的 `return null;` 改写、删除跨行 `[\s\S]*?\)\)\s*:` 三元正则及对非 void 函数的裸 `return;` 注入；
   - **精确版本锁定 + `replaceExact` 匹配次数强校验 + 异版安全降级**：新增 `SUPPORTED_REACT_DOM_PRUNE_VERSION = '19.3.1'` 与 `replaceExact(src, pattern, replacement, expectedCount, ruleName)`；当 `reactDomVersion !== '19.3.1'` 时直接安全退回纯 ESM 包装 `toTreeShakeableEsm(s)`，在 `19.3.1` 下任一规则匹配次数不等即显式抛错，杜绝静默半截重写；
   - **逐匹配位语义与返回类型一手核查**：用 Python 对 `react-dom@19.3.1` 逐位核对了全部 `31` 个 SSR Hydration / Float HostHoistable / HostSingleton 死函数（均严格匹配原函数返回类型 `null / !1 / !0 / void 0`，且根谓词 `isHostHoistableType -> !1`、`"html"===type||"head"===type||"body"===type -> !1` 在纯客户端 SPA JSX 中 `100%` 恒假）以及 `vt-eligible-lanes`（`7/7` 处均为 `isViewTransitionEligible`）、`vt-tag30`（`13/13` 处）、`vt-flags`（`13/13` 处）单 token 布尔常量折叠，无任何误伤；
   - **真实生产态（`command: 'build'`）Headless Chromium 实装验证**：除 `vite-react-prune.test.ts` 与 `v012-ux-idle-help.test.tsx` 单测外，独立在 `/tmp` 以生产构建配置（`transformReactDomClientProd` + `jsx: 'automatic'`）打包挂载真实 `<ProdErrorBoundary extends Component>` + `React.lazy` + `<Suspense>` 的测试应用并在 Headless Chromium 中实跑，异步 `LazyChild` 正常解析渲染 `LAZY_SUSPENSE_OK`、点击触发子组件抛错后被 `ProdErrorBoundary.getDerivedStateFromError` 准确捕获并渲染 `PROD_ERROR_BOUNDARY_OK`（`PROD_CLASS_ERRORBOUNDARY_AND_SUSPENSE_VERIFIED_IN_CHROMIUM`）。
2. **`W2-E1-02` `[P2]`（含 `W2-D1-01`）`CLOSED`**（[PureTextOverlaySheet.tsx#L653-L663](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L653-L663)）：
   - `skills-batch-cycle` 已移至「`所习武学（{allSkills.length}）· 潜能 {state.player.potential}`」标题右侧，槽位全卸空（`activeSlotRows.length === 0`）时仍常驻可见（已含单测断言），且重刷后的真机截图 `v012-4-skills.png` 与 `v012-5-help-settings.png`（卡二单行标题 `二 · 持续周天（不限时长 · 不增岁）`）目检清爽无折行。

### 2. Round 2 全量门禁独立复跑与逐字节实测汇总

| 门禁项 | Round 2 一手实测结果 | 状态 |
|---|---|---|
| `@wuxia/mobile-web` `typecheck / lint / vitest` | `tsc --noEmit` `0` 错；`eslint` `0` 错；`vitest` **`8/8` 文件 `45/45` 通过**（全仓 4 包合计 **`12 + 56 + 5 + 45 = 118/118`** 全绿） | **PASS** |
| `build:pwa` 逐字节 GNU `gzip -9` 与 `5/5` SRI | `assets/index-BHulEnvc.js`（raw `462,525 B`，GNU `gzip -9 = 149,241 B`）+ `assets/index-T3JUMYlk.css`（raw `11,998 B`，GNU `gzip -9 = 3,060 B`）= **`152,301 B < 153,600 B`**（**安全余量扩大至 `+1,299 B`**，较 Round 1 再省 `939 B`）；`dist-pwa/sw.js` **`5/5`** 条目 `sha256` SRI 逐字节 `0` 误差 | **PASS** |
| `build:cap` & `test:viewport` & 生产包 E2E | `dist-cap` 严格 **`0 sw.js`**；`test:viewport` `VIEWPORT_SMOKE_OK`（`360×780@2x` `17px/21px`，`consoleErrors=0, pageExceptions=0, graphicCount=0`）；重跑 `dist-pwa` Headless Chromium E2E 走查 `R2_DIST_PWA_E2E_ZERO_ERRORS_OK` | **PASS** |
| 合规、编码卫生、封存保护与孤儿进程 | `check:cleanroom` `93` 文件 `0` 违规；`check:zero-graphics` `5` 清单 `60` 文件 `0` 违规；全量改动 `0 BOM / 0 CRLF / 0 Emoji / 0 any / 0 @ts-ignore`；`package.json` `0` 触碰；`22/22` 已封存 `0444` 任务只读完好；`NO_ORPHAN_PROCESSES` | **PASS** |

---

## 五、终审签收

- **签收状态**：**`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 0`）**，Wave 2（`20261229_v012_web_ux_idle_help`）及 `v0.1.2` 全仓工程与安全门禁全部核验通过，准予封存收官。
