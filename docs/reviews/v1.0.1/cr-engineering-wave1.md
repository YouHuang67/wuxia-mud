# `v1.0.1` Wave 1 独立工程架构、布局门禁与状态边界审查报告（Engineering CR — `20261230_v101_web_ux_compass_learn_more`）

- **审查角色**：`cr-engineering`（`Gemini Carbon (High)`）
- **审查对象**：`v1.0.1` Wave 1（`/ws` 任务 `20261230_v101_web_ux_compass_learn_more`，执行者 `ui-v101-dev` -> `ui-v101-fixer`）
- **当前轮次与结论**：**Round 2 — `SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 0`；Round 1 检出的全部 `P1 / P2` 工程与交互缺陷均已闭环并通过终版构建后高分截图与全量 WSL 门禁复验）**
- **审查时间**：2026-12-30

---

## 一、Round 2 独立复核结论与全门禁实测证据（`SIGN-OFF: PASS`）

### 1.1 范围隔离、状态清理边界、`/ws` 健康度与静态卫生

1. **严格零越界**：`git status --short` 核实全部代码与测试修改严格收敛于 `apps/mobile-web/{src,tests}/**`（`6` 份源码 + `4` 份测试），`packages/**`、`content/**`、5 份 `package.json`、`pnpm-lock.yaml` 及 `33/33` 已封印（`0444`）`/ws` 任务均为 **`0` 改动**。
2. **`/ws` 健康度与截图同步**：`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`，`ws.py board --check` 输出 `BOARD.md is in sync.`（`rev = 5`）；重拍的 4 张 `360×780 @ 2x` 截图（`v101-1..4.png`）严格晚于最终 `dist-pwa` 构建，且在 `d9387f6f-b754-4ef2-a102-bbc7d9c06970\v101-screenshots\` 与 `6c7df2f8-090b-4bf5-9d47-f6e88791181a\` 双目录字节 100% 一致。
3. **文件编码与静态规范**：复查 `apps/mobile-web/{src,tests}` 共 `33` 份文本文件，全部为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji、`0` TypeScript `any`、`0` 未统一「膂力」残留**。

### 1.2 独立 WSL 全链路门禁 Round 2 实测结果

在 `Ubuntu-24.04`（`./scripts/wsl-pnpm.sh`）独立复跑全部门禁：

| 门禁项 | Round 2 独立实测指标 | 结果 |
| --- | --- | --- |
| `typecheck` & `eslint .` | `@wuxia/mobile-web`（及全仓 4 包）`tsc --noEmit` 零报错；ESLint `0` errors / `0` warnings | PASS |
| `vitest run`（`@wuxia/mobile-web`） | `11/11` 测试文件、**`64/64` 用例全绿**（`v101-compass-learn-more.test.tsx` `5/5` PASS、`update-check.test.tsx` `13/13` PASS；全仓合计 **`32/32` 文件 `201/201` PASS**） | PASS |
| `build:pwa` + `check-pwa-artifacts.mjs --pwa` | 代码包（JS+CSS）Node `zlib(9) = 181,397 B`（`< 184,320 B`，余量 `+2,923 B`）、**GNU `gzip -9 = 180,591 B`**（`< 184,320 B`，余量 `+3,729 B`）；44 节点世界包 Node `104,609 B`、**GNU `gzip -9 = 103,716 B`**（`<= 262,144 B`）；Workbox `sw.js` **`6/6` `sha256` SRI `0` mismatch**；**`zod_leaks = 0`** | PASS |
| `build:cap` + `check-pwa-artifacts.mjs --cap` | `[CAP-ARTIFACTS-OK] sw_files=0; total_files=5; world_gzip9=104609 B` | PASS |
| `test:viewport`（`360×780 @ 2x` 真 Chromium） | `VIEWPORT_SMOKE_OK`：`17px/21px` 全屏 `scrollWidth === 360`；`dialogueLearnShortcut`（`height=44, hasDualSpans=true, arrowRightOfLabel=true, arrowSameLine=true`）；`learnDrawer17`（`focusedPaddingLeft="10px", drawerScrollPaddingTop="56px", focusedScrollMarginTop="56px", granNoPill=true`）；`compassWest17`（`nTop=588 < wTop=636 === eTop=636 < sTop=684`, `wLeft=12 < eLeft=249`）；`moreTop17`（`btnBottom=179`）；`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0` | PASS |
| `check:cleanroom` & `check:zero-graphics` | `[CLEANROOM-OK]` `140` 文件 `0` 违规；`[ZERO-GRAPHICS-OK]` `5` 清单 + `94` 文件 `0` 图形/图标违规 | PASS |

---

## 二、Round 1 检出项逐条闭环复核对账

### 1. `[V101-W1-E1-01]` + `V101-W1-D1-01 / D1-02`（`P1` · 对话直达钮双 `<span>` Flex 结构 + NPC 抽屉粘性顶栏 `56px` 防遮挡 + 学武区标题行与切换钮排版 + 终版后重拍截图）— **CLOSED / VERIFIED**

- **核验依据**：
  - `apps/mobile-web/src/ui/PureTextScrollStage.tsx#L254-L263`、`#L390-L404` 与 `tokens.css#L276-L279` 已将 `.dialogue-service-btn` 拆分为 `.dialogue-service-label`（`flex: 1 1 auto; min-width: 0`）+ `.dialogue-service-arrow`（`flex: 0 0 auto; margin-left: 8px`），并对高额潜能接入 `formatCompactNumber`；高分目检重拍的 `v101-1-dialogue-to-learn.png` 与 `viewport-smoke.mjs`（`arrowRightOfLabel === true && arrowSameLine === true && height === 44`）均验证单行右对齐零孤立掉行。
  - `tokens.css#L241`、`#L261` 已为 `.quick-drawer-panel` 增补 `scroll-padding-top: 56px`、为 `.npc-focused-section, .item-row.npc-focused-section` 增补 `scroll-margin-top: 56px; padding: 6px 10px`；`ContextQuickTextRow.tsx#L803-L820` 已为 `向师父学武` 标题行补 `marginBottom: '6px'` 并移除 `npc-learn-granularity-cycle` 的 `.is-pill`；高分目检重拍的 `v101-2-npc-learn-drawer.png` 确认 `10px` 左内距、轻巧蓝色 `单次 学满` 与首屏 8 门基本功间距清爽规整。

### 2. `[V101-W1-E1-02]`（`P1` · 同目标多出口 `data-testid` 唯一性防护 + 可见实体出口统一派发携带 `dir` 的 `MOVE` 契约）— **CLOSED / VERIFIED**

- **核验依据**：
  - `ContextQuickTextRow.tsx#L576-L610` 已引入单次罗盘渲染 `seenExitTargets` 与 `backMarked`：首个指向某 `targetNodeId` 的按钮保持 `quick-exit-${targetNodeId}`，后续同目标出口降级为 `quick-exit-${targetNodeId}-${dir}-${idx}`，仅首个来路出口标 `(回)` 与 `data-back="true"`；所有可见实体出口统一派发 `{ type: 'MOVE', targetNodeId: ex.targetNodeId, dir: ex.dir }`，完整走通引擎 `dir / enable_condition / one_way` 校验，仅 `unmatchedBackLink` 派发 `GO_BACK`。
  - `tests/v101-compass-learn-more.test.tsx#L448-L526` 新增专项单测完整验证双门同目标节点 `data-testid` 唯一、两门分别派发 `dir: 'north'` / `dir: 'east'` 的 `MOVE` 以及非出口回退钮派发 `GO_BACK`。

### 3. `[V101-W1-E2-01 / E2-02]` + `V101-W1-D2-01 / D2-02`（`P2` 全部收口）— **CLOSED / VERIFIED**

- `renderTriBand` 双槽分支已对 `midDir`（`north` / `south`）附加 `.is-center`（`justify-content: center`）；`unmatchedBackLink` 已修正为 `返回·${name}` 去叠字；`切磋(不掉血)` 半角括号已在抽屉与玩法指南统一；代码包体积 `181,397 B < 184,320 B` 保持安全余量。

---

## 三、最终签署（Final Sign-Off）

- **工程审查结论**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 0`）
- **准予进入下一阶段**：连同 `@cr-domain`（`#533`）Round 2 `SIGN-OFF: PASS`，准予对 `20261230_v101_web_ux_compass_learn_more` 执行 `/ws seal`（`34/34 Sealed`）并推进 **Wave 2（`20261230_v101_release_and_verify`）**。
