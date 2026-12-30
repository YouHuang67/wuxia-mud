# 《武侠文字坛》v1.0.1 Wave 1 独立领域/交互/视觉审查报告（cr-domain）

- 审查范围：`20261230_v101_web_ux_compass_learn_more`（分支 `feat/v1.0.1-ux-compass-learn-more`，`apps/mobile-web/src/**`、`apps/mobile-web/tests/**` 与 4 张 `360×780 @ 2x` 实机截图）
- 审查角色：`cr-domain`（独立领域还原、玩法体验、纯文字大白话 UX 与视觉对抗审查员，100% 只读源码与产物）
- 审查方法：高分辨率（`MediaResolution: high`）逐张目检全部 4 张实机截图、比对截图与 `tokens.css` / `dist-pwa` 构建时间轴、逐行审计 `git diff` 全部 6 份源码与 4 份测试文件，并在 WSL 下独立复跑 `@wuxia/mobile-web` 单测、`check:cleanroom`、`check:zero-graphics` 与全量编码卫生检查。

---

## Round 1 独立对抗审查（2026-12-30）

### 1. 结论摘要

- **Round 1 裁定：`REQUEST CHANGES`**
- **缺陷统计：`P0 = 0`，`P1 = 2`，`P2 = 2`**
- **总体评价**：
  - 痛点二（12 方向纯文字空间罗盘 + 人物栏零 `更多(N)` 折叠与单字角标）和痛点三（`更多` 首屏置顶 `当前版本 + 检查更新` + 5 项白话菜单 + 3 项常用设置 + 折叠 `更多偏好`）达成度极高：`v101-3-compass-market.png` 与 `v101-4-more-update-top.png` 视觉排版利落直观，全 44 节点方向拓扑（含 `southeast: 中原驿道→海雾渡口` 与 `northwest: 海雾渡口→中原驿道`、`enter/out` 及同向多出口 `北1·/北2·`）、59 NPC 单字角色标优先级（`倒 > 锻 > 赏 > 师 > 当 > 商 > 敌`）与复合 NPC 最多 2 枚直达钮均与领域规约完全一致；
  - **但高分目检与时间轴取证发现 2 项必须先收口的 `P1` 视觉与证据缺陷**（均落在 `apps/mobile-web/src` 独占作用域内，预计 5 分钟内可干净修复并重拍截图）：
    1. **`V101-W1-D1-01`（P1）**：对话直达主钮将文字与末尾 `→` 拼成单一文本节点，在 `v101-1-dialogue-to-learn.png` 中导致 **`→` 单独孤立折行到第 2 行**；且 `v101-1..4.png` 均拍摄于 `12:28:02–03`，早于 `tokens.css` 最后修改（`12:28:33`）与 `dist-pwa` 重建（`12:31:54`），截图与最终构建产物不同步；
    2. **`V101-W1-D1-02`（P1）**：`v101-2-npc-learn-drawer.png` 除同样为旧 CSS 截图（导致 `向师父学武（潜能 100）` 紧贴左侧 `3px` 焦点竖线零左距）外，现行代码 [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L783-L796) 中 `单次 学满` 采用高 `44px` 的 `.is-pill` 且与下方技能按钮组零 `margin-bottom`，视觉上喧宾夺主并与 `学 · 基本拳脚 0/60` 紧贴挤压。

---

### 2. 四张 `360×780 @ 2x` 实机截图高分辨率逐张目检

| 截图 | 拍摄时间 | 复检状态 | 核心观察（`MediaResolution: high`） |
| :--- | :--- | :--- | :--- |
| `v101-1-dialogue-to-learn.png` | `12:28:02`（早于 `tokens.css` `12:28:33`） | **FAIL（P1）** | 对话正文、灰态前置提示与虚线分隔线清楚；但底部黑色主钮 `去向【周教头】学武（可学 12 门 · 潜能 100）` 末尾的 **`→` 单独折到第 2 行左对齐**（详见 `V101-W1-D1-01`）。另已核实 `wuxia-world` 中 `npc_wu_instructor.teachable_skills` 确为 12 门无前置武功，数字 `12 门` 与数据一致。 |
| `v101-2-npc-learn-drawer.png` | `12:28:02`（早于 `tokens.css` `12:28:33`） | **FAIL（P1）** | 1 键退对话并展开周教头抽屉、首屏即见全部 8 门基本功且带 `学 ·` 前缀、底部 `周教头·师` 与 `北·百炼铁铺` / `西·安平镇西街(回)` 清晰；但左侧 `向师父学武` 紧贴 `3px` 焦线无左距（旧 CSS 截图），且右侧 `单次 学满` 胶囊过高并与下方 `学 · 基本拳脚 0/60` 无间距挤压（详见 `V101-W1-D1-02`）。 |
| `v101-3-compass-market.png` | `12:28:03` | **PASS** | `青石集市` 四向空间罗盘极其清晰：`北·安平镇西街(回)` 居中、`西·回春药铺` 靠左、`东·悦来客栈` 靠右、`南·安平镇东街` 居中；`张裁缝·商`、`孙二屠夫·商`、`钱掌柜·当` 3 人平铺自动折 2 行，0 `更多(N)` 折叠、0 截断、0 图形 0 Emoji。 |
| `v101-4-more-update-top.png` | `12:28:03` | **PASS** | `更多` 主页单屏 0 滚屏完整收口：最顶部置顶 `当前版本 v1.0.0` + `[检查更新]` 胶囊钮，5 项白话菜单（`人物属性 / 地图与轻功 / 任务与记录 / 玩法指南 / 存档与备份`）、3 项 `常用设置`（`配色 / 字号 / 战斗速度`）与折叠的 `更多偏好（一般不用改）` 层次极佳。 |

---

### 3. 缺陷清单（均附一手证据与验收标准）

#### [V101-W1-D1-01] `P1`（视觉排版与证据一致性）对话直达主钮 `→` 孤立折行 + 截图早于最终 CSS/PWA 构建

- **责任文件**：
  - [PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L253-L300) 与 `#L371-L384`
  - [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L271-L273)
  - 截图：`v101-1-dialogue-to-learn.png`（`12:28:02`）与 `v101-2-npc-learn-drawer.png`（`12:28:02`）
- **一手证据**：
  1. `v101-1-dialogue-to-learn.png` 底部黑色主钮显示为两行，第 2 行仅剩孤零零一个左对齐箭头 `→`；
  2. `.dialogue-service-btn` 虽声明 `display: flex; align-items: center; justify-content: space-between;`，但按钮内只渲染了单个字符串 `{item.label}`（将 `→` 拼在文末），导致 `justify-content: space-between` 实际失效；即便在 `12:28:33` 将字号压至 `13px`，在 4~5 位数潜能（如 `潜能 10000`）或 4 字师父名（如 `查看【松风道人】可授武功（10 门 · 潜能 6400）→`）下仍会触发末尾 `→` 孤立折行；
  3. 时间戳实证：`v101-1..4.png` 落盘于 `12:28:02–03`，早于 `tokens.css`（`12:28:33`）及 `dist-pwa/assets/index-Pt7AKgNP.css`（`12:31:54`），当前截图不能证明最终构建的视觉状态。
- **验收标准**：
  1. 将按钮内容拆分为双 `<span>`：`<span className="dialogue-service-label">{item.label}</span><span aria-hidden="true" className="dialogue-service-arrow">→</span>`（`.dialogue-service-label` 设为 `min-width: 0; flex: 1 1 auto;`、`.dialogue-service-arrow` 设为 `flex: 0 0 auto; margin-left: 8px;`），从结构上彻底杜绝 `→` 孤立折行，且同步精简文案冗余字（如去掉重复 `去` 或保持单行轻松容纳 `潜能 9999`）；
  2. 最终构建 `dist-pwa` 后重新实拍 `v101-1-dialogue-to-learn.png`（确认单行居中/右置 `→`，0 孤立折行），同步更新单测与 `viewport-smoke.mjs` 断言（验证按钮高度或单行渲染无孤立折行）。

#### [V101-W1-D1-02] `P1`（视觉对齐与焦点区层次）NPC 学武区 `向师父学武` 紧贴焦线（旧截图）且 `单次 学满` 胶囊过高挤压技能行

- **责任文件**：
  - [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L776-L798)
  - [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L259-L260)
  - 截图：`v101-2-npc-learn-drawer.png`（`12:28:02`）
- **一手证据**：
  1. `v101-2-npc-learn-drawer.png` 拍摄于 `12:28:33` 修复 `.item-row.npc-focused-section` 选择器优先级之前，图中 `向师父学武（潜能 100）` 的「向」字紧贴左侧 `3px` 金褐色竖线；
  2. 现行 [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L783-L796) 中，`<div className="row-between">` 未设底部留白（`margin-bottom` 为 `0`），而右侧 `npc-learn-granularity-cycle` 挂了 `.chrome-action-btn.is-pill.meta-sm` 继承 `min-height: 44px; padding: 0 12px;`，导致 `单次 学满` 胶囊比左侧标题高出一大截，下沿直接抵在 `学 · 基本拳脚 0/60` 上方，视觉显得拥挤失衡。
- **验收标准**：
  1. 为学武区标题行增加清晰底部间距（如 `margin-bottom: 6px;`），并将 `向师父学武（潜能 X）` 略微提重或清晰居中对齐，调整 `单次 学满` 按钮样式（如保留 `44px` 隐形触控热区但用轻巧文字按钮 `chrome-action-btn meta-sm` 或紧凑边框/内距，不再形成厚重方盒紧压首行技能钮）；
  2. 最终构建后重拍 `v101-2-npc-learn-drawer.png`，确认左距 `10px` 清晰生效、`单次 学满` 与首行技能钮留白舒适、8 门基本功依然首屏直见。

#### [V101-W1-D2-01] `P2`（文案去重）轻功飞渡后回退钮出现双「回」字：`回·地名(回)`

- **责任文件**：[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L1318-L1330)
- **一手证据**：当 `previousNodeId` 不在当前房间出口列表内（如轻功飞渡或单向通道）时，兜底回退钮拼接了前缀 `回·` 与尾标 `(回)`，呈现为 `回·安平镇西街(回)`。
- **建议修复**：前缀改为 `返回·` 并移除重复的尾标 `(回)`（保留 `data-back="true"`）。

#### [V101-W1-D2-02] `P2`（细节对称）NPC 抽屉 `切磋（不掉血）` 括号留白略不对称

- **责任文件**：[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L755-L757)
- **一手证据**：`v101-2-npc-learn-drawer.png` 中全角 `）` 在按钮右侧引入约半个汉字的额外空白，可改为半角 `切磋(不掉血)` 与 `(回)` 风格统一（非阻塞）。

---

### 4. 已验证通过的核心领域与独立门禁实证

1. **领域规则与交互闭环核验（PASS）**：
   - 12 方向罗盘完整覆盖全 44 节点真实出口（含 `southeast: 中原驿道→海雾渡口`、`northwest: 海雾渡口→中原驿道`、`enter/out` 及同向多出口 `北1·/北2·` 平铺、`(回)` 替代 `←`），零 `takeInlineBudget` / `quick-exits-btn` / `quick-npcs-btn` 残留；
   - 59 NPC 单字角标严格遵循 `倒 > 锻 > 赏 > 师 > 当 > 商 > 敌`（纯村民无角标），复合 NPC（`风百炼 / 阎九针 / 桑飞虹 / 沈墨衣`）对话直达钮上限 2 枚且聚焦区精准置顶，`0` 潜能白话提示准确；
   - `gameStore.ts` 已在 `MOVE / GO_BACK / TELEPORT / FLY_TO_ANCHOR / TALK_NPC / START_COMBAT`、切换浮层及终局触发时完整重置 `quickDrawer`；
   - `更多` 主页白话菜单、`常用设置`、`更多偏好`（7 项全部按引擎实义翻译，零 `熟路简景 / 移动简述 / 交手入口 / 战中规则 / 存档与设置 / 新手帮助` 残留）及同步更新的 `玩法指南` 全部达标。
2. **WSL 独立实测与卫生核验（PASS）**：
   - `pnpm --filter @wuxia/mobile-web test`：**`11/11` 文件、`63/63` 用例全绿**（含新增 `v101-compass-learn-more.test.tsx` `4/4`）；
   - `pnpm check:cleanroom`：**`140` files, `0` violations**；
   - `pnpm check:zero-graphics`：**`5` manifests + `94` files, `0` violations**；
   - `10/10` Wave 1 变更/新增文件：**`0 BOM / 0 CRLF / 0 膂力`**，冻结目录（`packages/**`、`content/**`、`package.json`、`pnpm-lock.yaml`）**`0` 改动**。

---

### 5. Round 1 最终签字

- **Wave 1（`20261230_v101_web_ux_compass_learn_more`）Round 1 审查结论：`REQUEST CHANGES`（`P0 = 0, P1 = 2, P2 = 2`）**
- 请修复 `V101-W1-D1-01`、`V101-W1-D1-02`（顺手收口 `D2-01/D2-02`），重建 `dist-pwa` / `dist-cap` 并重拍与最终构建一致的 `v101-1`、`v101-2` 实机截图后提请 Round 2 复核。
- **审查员**：`cr-domain`（2026-12-30）

---

## Round 2 独立复核与签字（2026-12-30）

### 1. Round 2 复核结论

- **Round 2 裁定：`SIGN-OFF: PASS`**
- **缺陷统计：`P0 = 0`，`P1 = 0`，`P2 = 0`**
- **总体评价**：`@ui-v101-fixer`（`#532`）已将 Round 1 全部 `2` 项领域 `P1`、`2` 项领域 `P2` 以及 `@cr-engineering` 交叉项（`E1-01`、`E1-02`、`E2-01`、`E2-02`）100% 闭环修复；全部 4 张 `360×780 @ 2x` 实机截图均在最终构建 `dist-pwa`（`12:50:09`）之后重拍（`12:51:18`）且高分目检全部达标；独立 WSL 全门禁一次零报错通过，作用域严格限 `apps/mobile-web/{src,tests}/**` 零越界。

---

### 2. Round 1 全部缺陷与联动项逐项核验矩阵

| 编号 | 级别 | 复核结论 | 一手源码、截图与测试证据 |
| :--- | :--- | :--- | :--- |
| `V101-W1-D1-01` / `E1-01a` | `P1` | **CLOSED** | [PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L254-L263) 与 `#L371-L390` 将 `.dialogue-service-btn` 拆为 `.dialogue-service-label`（`flex: 1 1 auto; min-width: 0; text-align: left`）+ `.dialogue-service-arrow`（`aria-hidden="true"`, `flex: 0 0 auto; margin-left: 8px`），潜能使用 `formatCompactNumber`，文案精简为 `向【周教头】学武（可学 12 门 · 潜能 100）`；终版后实拍 `v101-1-dialogue-to-learn.png`（`12:51:18` > `dist-pwa` `12:50:09` > `tokens.css` `12:46:00`）单行利落渲染、右侧 `→` 稳居同行零孤立折行。 |
| `V101-W1-D1-02` / `E1-01b` | `P1` | **CLOSED** | [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L241-L260) 为 `.quick-drawer-panel` 增补 `scroll-padding-top: 56px`，为 `.npc-focused-section, .item-row.npc-focused-section` 增补 `scroll-margin-top: 56px; padding: 6px 10px`；[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L826-L844) 为 `向师父学武` 标题行补 `marginBottom: '6px'` 与 `sub-note span-emphasis` 提重，将 `npc-learn-granularity-cycle` 改为轻巧 `chrome-action-btn meta-sm`；终版后实拍 `v101-2-npc-learn-drawer.png`（`12:51:18`）左侧 `10px` 留白清晰、右上方蓝色 `单次 学满` 轻巧不压行、首屏完整直见 8 门基本功。 |
| `V101-W1-E1-02`（交叉核对） | `P1` | **CLOSED** | [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L576-L606) 使用单次渲染 `seenExitTargets` 与 `backMarked` 确保同目标多出口 `data-testid` 唯一且仅首个标 `(回)` / `data-back="true"`，所有实体出口统一派发 `{ type: 'MOVE', targetNodeId, dir }`（仅 `unmatchedBackLink` 派发 `GO_BACK`）；[v101-compass-learn-more.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v101-compass-learn-more.test.tsx#L470-L535) 补全双出口同目标 + `MOVE` + `unmatchedBackLink` 回归单测全绿。 |
| `V101-W1-D2-01` | `P2` | **CLOSED** | [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L1339-L1350) `unmatchedBackLink` 改为 `返回·${name}`，彻底消除 `回·地名(回)` 叠字。 |
| `V101-W1-D2-02` | `P2` | **CLOSED** | [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L774-L776) 已统一为 `切磋(不掉血)`，`v101-2-npc-learn-drawer.png` 按钮左右留白对称。 |
| `V101-W1-E2-01`（交叉核对） | `P2` | **CLOSED** | [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L636-L645) 与 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L263) 为双槽中的 `midDir`（正北/正南）加 `is-center` 保持居中，单测覆盖验证通过。 |

---

### 3. 四张终版构建后真机截图高分辨率复检（`12:51:18` > `dist-pwa 12:50:09`）

| 截图 | 复检状态 | 核心观察（`MediaResolution: high`） |
| :--- | :--- | :--- |
| `v101-1-dialogue-to-learn.png` | **PASS** | 黑色直达主钮 `向【周教头】学武（可学 12 门 · 潜能 100）` 单行利落居中/左排、右侧 `→` 同行稳置零孤立折行，对话直达学武闭环一眼即懂。 |
| `v101-2-npc-learn-drawer.png` | **PASS** | `切磋(不掉血)` 对称工整；焦点区内 `向师父学武（潜能 100）` 与左侧 `3px` 金褐焦线保持 `10px` 清晰左距；右上蓝色 `单次 学满` 轻巧不压行；首屏直见 8 门基本功 + 底部 `周教头·师` 与北/西罗盘。 |
| `v101-3-compass-market.png` | **PASS** | `青石集市` 四向空间罗盘（`北·安平镇西街(回)` / `西·回春药铺` / `东·悦来客栈` / `南·安平镇东街`）与 3 位集市商贩角标平铺零折叠、零截断。 |
| `v101-4-more-update-top.png` | **PASS** | `更多` 主页首屏置顶 `当前版本 v1.0.0` + `[检查更新]`、5 项白话菜单、3 项常用设置与折叠 `更多偏好（一般不用改）`，单屏零滚屏完整呈现。 |

---

### 4. Round 2 独立复跑验证实证（WSL 全绿，exit code 0）

1. **移动端单测**：`pnpm --filter @wuxia/mobile-web test` -> **`11` Test Files / `64` passed (`64/64`)**（含 `v101-compass-learn-more.test.tsx` `5/5`）。
2. **PWA 产物与包体门禁**：`pnpm check:pwa-artifacts -- --pwa` ->
   - `[PWA-ARTIFACTS-OK] code_gzip9=181397 B (< 184320 B; index-B2_0GYAw.css=3650B, index-HSn2F68F.js=177747B); world_gzip9=104609 B (<= 262144 B; wuxia-world.5e1bf1a7d1e0.json); sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.`
   - 独立 GNU `gzip -9`：`code = 180,591 B`（`176.36 KiB < 180 KiB`，余量 `+3,729 B`），`world = 103,716 B`（`101.29 KiB <= 256 KiB`）。
3. **Capacitor 离线产物门禁**：`pnpm check:pwa-artifacts -- --cap` -> `[CAP-ARTIFACTS-OK] sw_files=0; total_files=5; world_gzip9=104609 B (wuxia-world.5e1bf1a7d1e0.json).`
4. **洁净室与零图形门禁**：`check:cleanroom`（`140` files, `0` violations）、`check:zero-graphics`（`5` manifests + `94` files, `0` violations）。
5. **类型、静态检查与作用域隔离**：`4/4` `typecheck` PASS、`eslint .` `0` 报错；全部 `10/10` 源码/测试变更文件 `0 BOM / 0 CRLF / 0 膂力`，冻结目录（`packages/**`、`content/**`、`package.json`、`pnpm-lock.yaml`）`0` 改动。

---

### 5. 最终签字

- **Wave 1（`20261230_v101_web_ux_compass_learn_more`）领域/交互/视觉最终审查结论：`SIGN-OFF: PASS`**
- **审查员**：`cr-domain`（2026-12-30）
