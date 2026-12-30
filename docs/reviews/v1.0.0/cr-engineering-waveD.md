# Wave D 独立工程架构、打包门禁与纯文字交互审查报告（Engineering CR — `20261230_v100_web_full_ux_and_budget`）

- **审查角色**：`cr-engineering`（`Gemini Carbon (High)`）
- **审查对象**：Wave D（`/ws` 任务 `20261230_v100_web_full_ux_and_budget`，执行者 `mobile-architect` -> `web-v100-fixer`）
- **当前轮次与结论**：**Round 2 — `SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 0`；Round 1 检出的 `2` 项 `P1` + `2` 项 `P2` 及跨模型 `V100-WD-D1-01/02`、`D2-01/02` 全部闭环验证通过）**
- **审查时间**：2026-12-30

---

## 一、Round 2 独立复核结论与全门禁实测证据（`SIGN-OFF: PASS`）

### 1.1 范围隔离、字节卫生与 `/ws` 健康度核验

1. **冻区与已封印波次零越界**：`content/core/**`、`content/packs/anping_demo/**`、`content/packs/anping_town/**`、`packages/content-schema/src/generated/anping-demo.bundle.json`、5 份 `package.json` 以及已封印的 Wave A / B / C 源码与内容包均为 **`0` 改动**；`31/31` 已封印 `/ws` 任务维持 `0444` 只读。
2. **`/ws` 面板健康度**：`py -3 ws.py --root D:\projects\wuxia-mud doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`，`BOARD.md` 完全同步（`rev = 10`）。
3. **文件编码与静态规范**：复查 `apps/mobile-web/{src,tests,vite.config.ts}` 与 `scripts/check-pwa-artifacts.mjs` 共 `34` 份文本文件，全部为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji、`0` TypeScript `any`、`0` 未统一「膂力」残留**。
4. **8 张 `360×780 @ 2x` 真机高分截图复检与双目录字节级同步**：已逐张以 `high` 分辨率目检重拍后的 `v100-1-create.png` 至 `v100-8-ending-scroll.png`，并校验 `bb7fffba-ce75-4b6e-8acf-4ae954dff210\` 与 `d9387f6f-b754-4ef2-a102-bbc7d9c06970\v100-screenshots\` 下 8 张 PNG 字节 100% 一致。

### 1.2 独立 WSL 全链路门禁 Round 2 实测结果

在 `Ubuntu-24.04`（`./scripts/wsl-pnpm.sh`）独立复跑全套门禁：

| 核验项 | Round 2 实测输出与关键指标 | 结果 |
| --- | --- | --- |
| `typecheck` & `eslint .` | `@wuxia/mobile-web`（及全仓 4 包）`tsc --noEmit` 零报错；ESLint `0` errors / `0` warnings | PASS |
| `vitest run` | `@wuxia/mobile-web` `10/10` 文件 **`59/59` PASS**（新增 3 条 Round 2 专项回归单测；全仓合计 **`31/31` 文件 `196/196` PASS**） | PASS |
| `build:pwa` + `check-pwa-artifacts.mjs --pwa` | 代码包（JS+CSS）Node `zlib(9) = 179,340 B`（`< 184,320 B`，余量 `4,980 B`）、**GNU `gzip -9 = 178,671 B`**（`174.48 KiB < 180 KiB`，余量 `5,649 B`）；44 节点世界包 Node `104,609 B`、**GNU `gzip -9 = 103,716 B`**（`101.29 KiB <= 256 KiB`，`nodes = 44`）；Workbox `sw.js` **`6/6` `sha256` SRI `0` mismatch**；**`zod_leaks = 0`** | PASS |
| `build:cap` + `check-pwa-artifacts.mjs --cap` | `[CAP-ARTIFACTS-OK] sw_files=0; total_files=5; world_gzip9=104609 B` | PASS |
| `test:viewport`（`360×780 @ 2x` 真 Chromium） | `VIEWPORT_SMOKE_OK`：`17px` / `21px` 全屏 `scrollWidth === 360`、`worldBundleRequests === 1`、`combatHeaderHeight === 92`、`flyMetrics.anchorCount === 9`、`endingMetrics21.hasLeaveDialogueBtn === false`、`endingMetrics21.epitaphBorderLeftWidth === "3px"`、`consoleErrors === 0`、`pageExceptions === 0` | PASS |
| `check:cleanroom` & `check:zero-graphics` | `[CLEANROOM-OK]` `139` 文件 `0` 违规；`[ZERO-GRAPHICS-OK]` `5` 清单 + `94` 文件 `0` 图形/图标违规 | PASS |

---

## 二、Round 1 检出项逐条闭环复核对账

### 1. `[W1D-E1-01]`（`P1` · 经典短指令 `submitTextCommand` 4 类探索态高危操作 400ms 确认拦截 + `PureTextScrollStage` 独立挂载）— **CLOSED / VERIFIED**

- **核验依据**：
  - `apps/mobile-web/src/store/gameStore.ts#L511-L565` 扩展了 `findRequiredConfirmSpec`，完整覆盖探索态 4 类高危指令：① 对境界迷雾强敌的 `START_COMBAT(mode: 'duel')`；② 未拜师状态下触发 `willJoinFreePractitioner` 的 `STUDY_MANUAL`；③ `ABANDON_BOUNTY`（区分追缉中与「已击败待领赏」警示）；④ `REFORGE_CUSTOM_WEAPON`（标明 `30,000` 两费用及沿用/跨兵种改铸提示）。
  - `gameStore.ts#L1808-L1827` 在判定 `findRequiredConfirmSpec` 前先对探索态 `FORCE_FLUSH_COMMANDS` 执行 `forceFlush: true` 挂机冲刷，消除了潜能刚跨过门槛时的 TOCTOU 绕过；并新增 `clearExternalConfirm()`。
  - `apps/mobile-web/src/ui/PureTextScrollStage.tsx#L222-L322` 在 `externalConfirmRequest && !handledByPromptBlock` 时于舞台底部独立挂载 `<TwoStepConfirmPrompt mode="direct" testIdPrefix="cmd-external-confirm" ... />`，取消即清、400ms 冷却后确认对无步数 `STUDY_MANUAL` 同样接入 `onStudyManualBatch`。
  - `apps/mobile-web/tests/v100-full-ux-and-features.test.tsx#L557-L690` 实测覆盖全部 4 条探索态高危短指令的 400ms 锁、取消不改状态与确认执行闭环。

### 2. `[W1D-E1-02]` + `V100-WD-D1-01`（`P1` · 行囊 `STUDY_MANUAL` `学满 / 升1级` 批量粒度、单日志聚合与实时潜能同步，零触碰 `packages/engine`）— **CLOSED / VERIFIED**

- **核验依据**：
  - `gameStore.ts#L2046-L2189` 新增 `studyManualBatch(itemId, skillId, granularity)`：先冲刷挂机潜能（`forceFlush: true`）；`until_stop` 单次调用 `step(..., { type: 'STUDY_MANUAL', maxSteps: 20_000 })`；`one_step` 在内存中紧循环单步 `maxSteps: 1`（上限 `20,000`），一旦 `curLv > startLv` 或 `!res.accepted` 立即停步，并将多步 `recentLogs` 合并为单条升级摘要，单次提交 `committedState` 与 `persistAutoSave`，未触碰已封印的 `packages/engine`。
  - `PureTextOverlaySheet.tsx#L236-L248`、`#L906-L926`、`#L970-L1028` 在背包携带秘籍时自动开启 `shouldPollPot` 1s 只读潜能预览，展示 `· 潜能 N` 与 `单次 学满 / 单次 升1级`（`v100-4-manual-bag.png` 已目检确认），未拜师 400ms 确认后同样走 `onStudyManualBatch`。
  - `v100-full-ux-and-features.test.tsx#L435-L488` 验证了 `lv = 20` 下 `one_step` 精确升至 `21` 级且只记 1 条日志、`until_stop` 一键升满至 `30` 级。

### 3. 跨模型 `V100-WD-D1-02` + `V100-WD-D2-01/02` 及本侧 `[W1D-E2-01]`、`[W1D-E2-02]` — **CLOSED / VERIFIED**

- **剑炉重铸兵种同步与「棍杖」命名（`D1-02 / D2-02`）**：`ContextQuickTextRow.tsx#L61-L72`、`#L156-L163`、`#L964-L977` 已同步 `forgeWeaponType = currentCustomWeaponType ?? 'sword'`，将 `'staff'` 统一为 `'棍杖'`，并在 400ms 确认框醒目标注沿用兵种或跨兵种改铸警示（`v100-6-forge-reforge.png` 与单测 `#L490-L555` 已确认）。
- **人物页顶卡排版与首屏完整度（`D2-01`）**：`PureTextOverlaySheet.tsx` 人物顶卡 `辰时` 顶对齐，`setActiveOverlay` 自动清理临时 `noticeBanner`，`v100-3-sect-character.png` 首屏完整展现师承、高境驻颜、挂机加成、道德简注与门派被动。
- **终局评语卡片强调色令牌（`[W1D-E2-01]`）**：`tokens.css#L281-L282` 已修正为 `var(--ink-accent)`，`v100-8-ending-scroll.png` 左侧 `3px` 琥珀色竖线与评语标题着色清晰，`viewport-smoke.mjs` 实测 `epitaphBorderLeftWidth === "3px"`。
- **对话内触发终局卷轴隐藏重复顶栏出口（`[W1D-E2-02]`）**：`PureTextStatusHeader.tsx#L313-L322` 在 `activeOverlay === 'ending'` 时隐藏顶栏 `暂离` 按钮，`v100-8-ending-scroll.png` 与 `viewport-smoke.mjs`（`hasLeaveDialogueBtn === false`）均已验证。

---

## 三、最终签署（Final Sign-Off）

- **工程审查结论**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 0`）
- **准予进入下一阶段**：待 `@cr-domain` Round 2 同步签发 `PASS` 后，Wave D（`20261230_v100_web_full_ux_and_budget`）即可由 `@pm-planner` 执行 `/ws seal`（`32/32 Sealed`）并推进最终发布波次 **Wave E（`v100_cr_gate_and_release`）**。
