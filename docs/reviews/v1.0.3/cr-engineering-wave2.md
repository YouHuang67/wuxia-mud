# v1.0.3 Wave 2 独立工程交叉审查报告（全页去黑话与防误导重构 / 潜能双计数根除 / 安全打坐与战外加力 / 0ms 取消确认 / 包体与 360px 布局核验）

- **审查员**：`cr-engineering-v2`（`Gemini Carbon (High)`）
- **审查轮次**：Wave 2 Round 1
- **关联 `/ws` 任务**：`20261230_v103_web_human_ux_overhaul`（`rev=3`，`ui-v103-dev -> cr-domain-v2,cr-engineering-v2`）
- **审查分支与基线**：`feat/v1.0.3-human-friendly-ux`（基于 `main` `180adc6` / `v1.0.2` 及已封板 `39/39` 的 Wave 1）
- **审查结论**：**`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 3`）**

---

## 1. 一手独立核验清单与全量门禁结果

本轮审查全部由审查员在 WSL（`Ubuntu-24.04`，Node `v22.22.3`）独立重跑全量构建、无头 Chromium `360x780@2x` 视口冒烟、5 张终版真机实拍截图逐像素目检及 18 个 `apps/mobile-web` 变更文件逐行核对：

1. **范围、冻结边界、字节卫生与 `/ws` 健康度**：
   - Wave 2 增量严格收敛于 `apps/mobile-web/src/`（10 个文件：`App.tsx`、`platform/storage.ts`、`store/gameStore.ts`、`styles/tokens.css`、`ui/CharacterCreateView.tsx`、`ui/ContextQuickTextRow.tsx`、`ui/PureTextOverlaySheet.tsx`、`ui/PureTextScrollStage.tsx`、`ui/PureTextStatusHeader.tsx`、`ui/TwoStepConfirmPrompt.tsx`）与 `apps/mobile-web/tests/`（7 个既有测试同步更新 + 1 个新增 `v103-human-ux-overhaul.test.tsx`）。
   - 跨层与冻结边界零越界：Wave 2 对已封板的 `packages/engine/**`、`packages/content-schema/**`、`apps/cli-runner/**`、`content/**`（`anping-demo` `sha256=9a356704a90a3ed8988cb0eeeb31a0579fde4d2521ef63366c52f83e7340320b`、`wuxia-world` `hash=30af1b7aafee…`）、`package.json`、`pnpm-lock.yaml` 均为 **`0` 额外改动**；`39/39` 个已封板（`0444`）`/ws` 历史任务零触碰。
   - 字节级卫生：全分支 43 个变更与新增文件全部满足 **UTF-8 无 BOM、纯 LF（`0 CRLF`）、0 新增 Emoji、0 TypeScript `any`**。
   - `/ws` 审计：`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`。
2. **WSL 全量门禁独立实跑结果（全部退出码 `0`）**：
   - `wsl-pnpm.sh -r typecheck`：**PASS**（4/4 子包 `tsc --noEmit` 零错误）。
   - `wsl-pnpm.sh lint`：**PASS**（全仓 `eslint .` `0 errors, 0 warnings`）。
   - `wsl-pnpm.sh -r test`：**PASS**（全仓 **`36 files / 222 tests` `100%` 全绿**：`@wuxia/content-schema` `5/30` + `@wuxia/engine` `15/113` + `@wuxia/cli-runner` `3/7` + `@wuxia/mobile-web` `13/72`［含新增 `v103-human-ux-overhaul.test.tsx` `4/4` 及 Wave 1 移交同步的 `v011-clarity-and-rest.test.tsx`］）。
   - `wsl-pnpm.sh content:balance-check`：**PASS**（`[BALANCE-GATE-OK]`，`514` 场对战 `0` 平局 `0` 异常）。
   - `wsl-pnpm.sh check:cleanroom`（`144` 文件 `0` 违规）& `wsl-pnpm.sh check:zero-graphics`（`5` 清单 + `94` 文件 `0` 违规）：**PASS**。
   - `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` + `check:pwa-artifacts -- --pwa`：**PASS**
     - **`code_gzip9 = 181,590 B`**（`index-CMnDPRYs.js = 177,533 B` + `index-q5WzKDL2.css = 4,057 B`），严守 Wave 1 交接护栏 `[V103-W1-E2-01]` 设定的 `<= 182,500 B`（低 `910 B`），距 `184,320 B` 硬上限保留 **`2,730 B`** 安全余量；
     - `world_gzip9 = 104,735 B <= 262,144 B`（`wuxia-world.03c907aa8279.json`）；
     - `sw_sri = 6/6 sha256 verified (0 mismatches)`；`zod_leaks = 0`。
   - `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` + `check:pwa-artifacts -- --cap`：**PASS**（`[CAP-ARTIFACTS-OK] sw_files=0; total_files=5; world_gzip9=104,735 B`）。
   - `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport`：**PASS**（`VIEWPORT_SMOKE_OK`，`360x780@2x` 无头 Chromium 实测 `17px` 与 `21px` 全视图：`worldBundleRequests = 1`、`consoleErrors = 0`、`pageExceptions = 0`、全部抽屉/浮层/战斗面板 `scrollWidth = 360` 零横向溢出）。

---

## 2. 核心架构、包体控线、状态同步与 `360x780` 视觉审计

### 2.1 Wave 1 交接护栏闭环核验（`[V103-W1-E2-01]` & `[V103-W1-E2-02]`）
1. **死代码物理清理与包体收敛（`[V103-W1-E2-01]` -> 已闭环）**：
   - `gameStore.ts` 彻底移除了导致用户截图 `潜能 2 (+1)` 双重叠加的 `IdlePotDeltaFlash`、`lastIdlePotDelta`、`potFlashTimer`、`flashIdlePotDelta` 全部状态与定时器，并抽取 `CLEAR_PLAYBACK`、`commitBatchResult`、`finishInstantPost` 与共享 `mapStatusKindWord`；
   - `PureTextOverlaySheet.tsx` 与 `ContextQuickTextRow.tsx` 物理删除了全部 5 处 `potBadge / potDeltaBadge` 节点、废弃的 `'condense'` 潜能修内 UI 分支、冗余本地 `GEAR_SLOTS` 回退表、武功卡 `有效 N` 与重复 `singleRealmName`，并通过 `mkConfirm` 与 `wrapSec` 消除了多处重复确认框和抽屉节包裹模板，在补齐全部 W2-1..W2-5 交互的前提下将净增 gzip-9 控制在 `+1,399 B`（`180,191 B -> 181,590 B`）。
2. **全仓测试与 `viewport-smoke` 契约闭环（`[V103-W1-E2-02]` -> 已闭环）**：
   - `v011-clarity-and-rest.test.tsx`、`cr-round1-regressions.test.tsx`、`v012-ux-idle-help.test.tsx`、`v020-plain-ux-auto-shop.test.tsx`、`v100-full-ux-and-features.test.tsx`、`v101-compass-learn-more.test.tsx`、`v102-first-principles-ux.test.tsx` 全部完成语义同步，`-r test` 4/4 包 `222/222` 全绿；`viewport-smoke.mjs` 一次全绿。

### 2.2 关键状态流、防误触安全与 `SaveEnvelope v1` 兼容审计
- **实时挂机预览单一真源**：`PureTextOverlaySheet.tsx` 构造 `liveOverrides` 并同步传入 `selectInventoryTextList(state, registry, liveOverrides)` 与 `selectNpcTextSheet(state, roomTeacher.npcId, registry, liveOverrides)`，消除了行囊秘籍研读按钮、武学页师父快捷条与顶栏实时潜能/经验的跨秒撕裂，且期间不触发任何额外 IndexedDB 写入。
- **页内练功与配招自动联动**：`runBatch` 移除 `onClose()` 后由 `commitBatchResult` 在 `activeOverlay !== null` 时回写 `overlayFeedback`，使 `免费自练 / 耗潜能练` 与秘籍研读体验一致；手动点击主攻武功「装配」时仅在当前持有匹配兵刃（或空手配拳脚）且招架槽为空或处于失配/要求同名主攻态时自动同步招架槽，无误覆盖合法独立招架功的风险。
- **防误操作与 0ms 取消**：`TwoStepConfirmPrompt.tsx` 保持红色确认按钮 `400ms` 冷却锁与 `e.stopPropagation()` 防 Voronoi 穿透，同时移除取消按钮的 `locked` 拦截实现 `0ms` 即点即退；行囊穿戴态隐藏「丢弃」、未穿戴丢弃二次确认、当铺大宗（`>=3` 件或 `>=100` 两）`全当` 二次确认、创角余点为 `0` 禁用 `+` 号（移除静默扣减膂力逻辑）均验证可靠。
- **持久化兼容**：`storage.ts:sanitizePreferences` 保持 `schemaVersion: 1` 与未知偏好键 `extensions` 透传（`!(k in d)` 同时避免了原型链属性名遮蔽风险），`SaveEnvelope v1` 与 `WXM1` 读写 `100%` 兼容。

### 2.3 5 张终版 `dist-pwa` `360x780 @ 2x` 真机截图逐张目检
1. `v103-1-skills-zero-jargon.png`：对照用户原图 `media_1798624472828_95b9df13.jpg`，顶栏与列表头均为 `潜能 0`（零 `(+1)` 双计数），未学门派功时顶部折叠为 2 行清晰说明框，在场师父无直学武功时展示静态原因 `暂无可直学武功：潜能不足`（零骗点击），6 张武功卡清零 `有效 N` 与 `毫不足虑`，左列分类短签 `[内功]/[剑法]`、右列 `进度 X/Y` 对齐工整。
2. `v103-2-rest-meditate-fpplus.png`：带内伤时 `打坐修内` 安全置灰并提示先疗伤/吃金创药/客栈休息（绝不偷换为烧潜能），`一键恢复` 与 `客栈休息` 副文案职责清晰，底部 `加力（当前 +11）` 4 档分段控件与一行说明在 `360px` 下零拥挤。
3. `v103-3-bag-safe-drop-stats.png`：已装备【金纹细鳞甲】展示全 4 项属性且仅保留 `卸下`（无 `丢弃`）；未装备【青烟轻罗衫】独立成行展示 `对比已装：` 正绿（`闪避 +13`、`敏捷 +2`）负红（`防御 -31`、`臂力 -2`、`根骨 -3`），无商品名挤压折行。
4. `v103-4-character-plain.png`：首行左 `陆沉`、右 `.nowrap` `江湖初客` 彻底消除单字孤行折行；境界行展示 `下一阶 初学乍练（修为 10/15）`；属性卡清晰标注 `（基础20）`、`装备加成：攻击 12 · 防御 55 · 命中 +4 · 闪避 -4` 与侠义悬赏分界。
5. `v103-5-combat-controls-plain.png`：顶栏 `速度 极速`，己方状态栏 `内 260/260(加力16)` 无截断，`绝招` 抽屉直白显示 `回风叠刀（耗42内）`、`八方连斩（耗75内 / 停1合）`，无可替换未装配武功时底部干净隐藏无用 `换招` 按钮。

---

## 3. 问题分级清单（`P0 = 0, P1 = 0, P2 = 3`，均非阻断后续优化备忘）

### `[V103-W2-E2-01]`（`P2` · 后续体验细化）双师同室场景（6 大门派前庭/广场）下武学页师父快捷条可优先选取当前有 `canLearn` 或匹配 `teacherId` 的师父
- **位置**：`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L618-L621`
- **说明**：当前通过 `npcs.find((n) => !n.killed && n.roleGroup === 'teacher')` 取房间首位师父。在六大门派双师同室节点（如寒梅雪庭「凌霜教习 + 秦封剑」、流霞花亭「苏晚词 + 桑飞虹」），当首位一代教习所授武功已学满而同室二代师父仍有可学武功时，快捷条会显示首位教习已学满（不影响主屏底部 NPC 快捷栏直接点二代师父及顶栏 `selectNextStepHint` 精确指名引导）。后续版本可先按 `learnableCount > 0` 与 `n.npcId === state.player.teacherId` 排序后再取首位。

### `[V103-W2-E2-02]`（`P2` · 极窄边界细化）`maxfp > 0` 但卸下内功心法且基本内功 `< 4` 级时休整抽屉战外加力单档 `[0]` 可隐藏
- **位置**：`apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L725-L726`, `#L1297`
- **说明**：当 `p.maxfp > 0` 但 `maxRestFpPlus === 0`（如修出内力后卸下全部内功且基本内功有效等级 `<= 1`，此时 `syncPlayerDerivedCaps` 已将 `p.fpPlus` 归零）时，`restFpPlusOptions` 仅含 `[{ label: '0', value: 0 }]` 单一按钮。后续可将渲染条件由 `p.maxfp > 0` 收紧为 `restFpPlusOptions.length > 1`（与战中 `deck.fpPlusCycle.options.length > 1` 一致）。

### `[V103-W2-E2-03]`（`P2` · 交互细节一致性）当铺打开某物品「全当」确认框后若先点该物品「当1」，可顺手清空 `pendingPawnAll`
- **位置**：`apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L1028-L1036`
- **说明**：若玩家先点 `全当(+X两)` 展开二次确认框，未点取消而是直接点上方 `当1` 卖掉 1 件，`pendingPawnAll` 仍保留原数量快照（点击确认时引擎会因库存不足安全拒绝，无刷钱或丢物风险）。后续可在 `当1` 的 `onClick` 中顺手调用 `setPendingPawnAll(null)`。

---

## 4. 签字结论

- **Wave 2 Round 1 工程审查结论（`cr-engineering-v2`，`rev=3`）**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 3` 项非阻断后续优化备忘，准予封存 Wave 2 并进入发布收口）。
