# v1.0.7 Wave 1 独立领域 / 武侠原味 / 玩家体验 / 截图审查报告

- **审查角色**: `cr-domain-v2`（独立领域 / 武侠原味 / 英雄坛保真 / 玩家体验 / 截图与文档 CR 专家）
- **审查对象**: `v1.0.7` Wave 1（`/ws` 任务 `20261231_v107_update_notice_and_basic_clarity`，`rev=3`，分支 `feat/v1.0.7-update-prompt-and-basic-clarity`，基线 `main` `eb940d8`）
- **需求依据**: 群板 `#737`（主动更新检测与顶部提示条、战中退让、安全落盘再刷新、升级完成一次性确认、基本功标题与玩法指南还原原版英雄坛机制）与 `#738`（范围补充：清理全部冗余 `（免耗潜能）` 话术，全仓源码 `免耗潜能`/`免潜能` 零命中）
- **审查日期**: 2026-12-31
- **最终结论**: **`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 1` 非阻塞观察项）

---

## 1. 结论摘要与变更范围核验

### 1.1 范围边界与卫生检查（一手核实）

- **改动文件清单**：
  - `apps/mobile-web/src/**`（18 个文件，含 `platform/updateCheck.ts`、`ui/VersionUpdateBar.tsx`、`App.tsx`、`ui/PureTextOverlaySheet.tsx`、`ui/ContextQuickTextRow.tsx` 及 `dist-pwa` / `dist-cap` 对应代码体积优化）
  - `apps/mobile-web/tests/**`（3 个文件，含新增 `v107-update-banner-and-basic-clarity.test.tsx`）
  - `packages/engine/src/combat.ts`（严格 1 行改动：`L430` 去除 `（免耗潜能）`）
  - `packages/engine/tests/{v104-combat-growth-and-skill-clarity,v106-special-guidance-and-progress-wording}.test.ts`（严格同步 `#738` 文案断言）
- **越界核查**：`content/**`、`packages/content-schema/**`、`vite.config.ts`、`scripts/**`、`package.json`、`pnpm-lock.yaml`、`CHANGELOG.md` 均 **0 diff**。
- **文件卫生**：全量 24 个变更/新增源码与测试文件均为 UTF-8 无 BOM、LF（`\n`）、0 Emoji、0 TS `any`。
- **禁用旧词全仓扫描**（覆盖全部 `packages/*/src/**/*.ts` 与 `apps/*/src/**/*.{ts,tsx}`）：
  - `免耗潜能` / `免潜能` / `基本功 · 定门派上限`：**0 命中**。

### 1.2 独立测试与门禁实跑（一手证据）

全部在 WSL (`Ubuntu-24.04`) 下独立复跑，管道 `set -o pipefail`，退出码 `0`：

| 检查项 | 实跑结果 |
| --- | --- |
| `./scripts/wsl-pnpm.sh --filter @wuxia/engine test` | **PASS**（`18 passed (18)`，`128 passed (128)`） |
| `./scripts/wsl-pnpm.sh --filter @wuxia/mobile-web test` | **PASS**（`17 passed (17)`，`88 passed (88)`，含新增 `v107-update-banner-and-basic-clarity.test.tsx` 5 项、`update-check.test.tsx` 14 项） |
| `./scripts/wsl-pnpm.sh check:cleanroom` | **PASS**（`Scanned 152 file(s) under [packages, apps, content], 0 violations.`） |
| `./scripts/wsl-pnpm.sh check:zero-graphics` | **PASS**（`Audited 5 manifest(s) and 95 source/content file(s), 0 violations.`） |
| `./scripts/wsl-pnpm.sh check:pwa-artifacts -- --all` | **PASS**（`code_gzip9=183641 B < 184320 B`；`world_gzip9=104735 B <= 262144 B`；`sw_sri=6/6 sha256 verified`；`zod_leaks=0`；`CAP-ARTIFACTS-OK: sw_files=0, total_files=5`） |

---

## 2. 领域与玩家体验逐项核查

### 2.1 主动更新检测、战中零打断与安全刷新体验 (`#737` R1)

1. **后台静默探测与防误报 (`apps/mobile-web/src/platform/updateCheck.ts`)**：
   - `probeAppUpdateInBackground()` 正确跳过 Capacitor 原生壳、离线态与不支持 Service Worker 的环境；带 30s 节流避免切回前台高频触发。
   - **首次冷安装防误报**：仅当 `!prevCtrl && !sw.controller && !reg.active` 为假（即已有旧版 SW 控制页面）时才认定新 `installed` Worker 为“新版本已下载完成”，避免新玩家首次打开网页就弹出“新版本已下载完成”的乌龙。
   - **绝不强制刷新**：整个探测与订阅链路仅通知 UI，不自动调用 `location.reload()`，避免打断挂机、对话或战斗。
   - **更新后一次性确认**：`consumeJustUpdatedVersion()` 使用 `wuxia_last_seen_ver_v1` 并包裹 `try/catch`（兼容隐私模式/受限存储）；首次访问或版本未变返回 `null`，版本跃迁时返回旧版本号一次并覆写当前版本，避免老提示反复缠人。
2. **顶部纸感提示条与战中退让 (`apps/mobile-web/src/ui/VersionUpdateBar.tsx`, `apps/mobile-web/src/App.tsx`)**：
   - **常态零占位**：无待更新且无刚更新状态时返回 `null`（0px），不挤占移动端首屏宝贵纵深。
   - **非战态就绪（State A）**：白话清晰——`新版本已下载完成` + `立即刷新` + `稍后`；且挂载在壳层顶部，登录页与游戏主界面均可见。
   - **战中温和退让（State A + `inCombat`）**：文案降级为 `新版已就绪，战后可刷新`，隐藏 `立即刷新` 按钮仅保留 `稍后`，彻底杜绝战斗中误触刷新。
   - **更新完成确认（State B）**：`已更新至 vX.Y.Z（存档已保留）` + `知道了`，直击玩家最关心的“更新后存档还在不在”核心焦虑，一句话吃定心丸。
   - **刷新前先落盘 (`App.tsx` `handleSafeReload`)**：通过 `reloadingRef` 防连点，先 `await store.getState().flushPendingSaveNow().catch(() => {})` 再执行 `finally(run)`，确保主动刷新前存档落盘且不因异常卡死。
   - **文风与一致性**：纯简体中文大白话，0 技术黑话（未暴露 Service Worker / 缓存 / hash 等词），0 Emoji，`VersionUpdateBar` 同步订阅 `subscribePendingUpdate` 与顶部条状态一致。

### 2.2 基本功定位与原版英雄坛机制保真 (`#737` R2)

1. **武功页分组标题 (`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:506`)**：
   - 由容易误导玩家的 `基本功 · 定门派上限` 修正为 **`基本功 · 半数加威力 · 定自练上限`**。
   - 核对引擎实际机制与经典英雄坛规则：
     - 门派外功/内功/轻功的**有效等级** = `门派等级 + floor(基本功 / 2)`，基本功按一半直接参与战力与血内上限计算（即“半数加威力”）；
     - 找师父请教门派武功受师父上限与实战经验制约，**不卡基本功**；而**自练与实战武功进度**受基本功等级上限约束（即“定自练上限”）。
   - 新标题 13 字直击本质，彻底消除“我以为基本功必须先学满才能拜师请教门派武功”的误解。
2. **玩法指南首条说明 (`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:97`)**：
   - 文案更新为：`向师父请教不卡基本功，自练与实战武功进度卡基本功，基本功按一半直接加成战力与血内上限；经验定总上限，装内功打坐涨内力血限，可拜六派或读秘籍自立「逍遥散人」。`
   - 准确、紧凑、大白话，完整覆盖“请教 vs 自练/实战”的差异、基本功半数加成、经验总上限、打坐机制与六派/逍遥双路线，无任何魔幻术语或数值黑话。

### 2.3 冗余 `（免耗潜能）` 全面清理 (`#738`)

逐一核实 3 处改动与全仓扫描：
- `packages/engine/src/combat.ts:430`：战后播报由 ` · 武功进度（免耗潜能）：...` 精简为 `` ` · 武功进度：${shownTokens.join('、')}${overflowText}` ``，单行更干净，与战后经验/潜能结算口径一致，不再在每场切磋/决斗里重复灌水。
- `apps/mobile-web/src/ui/ContextQuickTextRow.tsx:822`：切磋/决斗引导由 `切磋可获少量实战经验与武功进度（免耗潜能）；决斗恶徒奖励更丰厚` 精简为 `切磋可获少量实战经验与武功进度；决斗恶徒奖励更丰厚`，信息量不减、阅读更顺。
- `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:99`：玩法指南同步移除冗余括号，保持全端话术统一。
- 全仓源码 `免耗潜能` / `免潜能` 检索为 **0 命中**，`packages/engine/tests` 两条对应单测已同步校验新口径。

### 2.4 实机移动端截图核查（`360x780 @ 2x`，高分辨率目检）

逐张检视 `v107-screenshots/` 下 2 张真实渲染截图：

1. **`v107-1-update-banner-and-applied.png`**（入口页 + 顶部更新确认条）：
   - 顶部浅纸色更新条清晰呈现 `已更新至 v1.0.6（存档已保留）` 与右侧 `知道了` 按钮（高约 43px），字号舒适、对比度清晰、与整体宣纸墨色风高度融合；
   - 首屏「江湖客」输入区、先天属性分配、「踏入江湖」主按钮及底部版本栏布局舒展，无遮挡、无截断、无横向溢出。
2. **`v107-2-skills-basic-clarity.png`**（武功弹窗）：
   - 分组标题 `基本功 · 半数加威力 · 定自练上限` 单行完整展示，对齐工整、无换行错位或溢出，右侧基础拳脚/剑法/内功/轻功/招架列表清晰易读。

---

## 3. 问题分级清单（P0 / P1 / P2）

- **P0（阻断）**: 0 项。
- **P1（需改后再放行）**: 0 项。
- **P2（非阻塞轻微观察项）**: 1 项。
  - **`[V107-W1-D2-01]` 极罕见双态叠层优先级小细节**（`apps/mobile-web/src/ui/VersionUpdateBar.tsx:35,41-45`）：若玩家刚更新完尚未点击 `知道了`（`updated === true`），同时又恰好触发下一次版本就绪（`st === 1`），点击新版本的 `稍后`（`st` 置 `2`）后会显露出底下的 `已更新至 v...（存档已保留）` 提示条，需再点一次 `知道了` 关闭。该连发场景极罕见且点击一次即可关闭、无任何数据或阻断风险，无需返工，留档备查即可。（另：`v107-1` 截图上 `初始属性 80/80（已满）` 括号末字折行为 `v1.0.6` 既有的历史轻微 P2，不在本版变更范围内。）

---

## 4. 最终签收意见

`v1.0.7` Wave 1 在更新提示的交互克制与安全感（静默探测、首装防误报、战中退让、先落盘后刷新、升级完成安心提示）、基本功与原版英雄坛机制的精准对齐、以及 `#738` 去除冗余 `（免耗潜能）` 话术三方面均一次达标；全量 engine/mobile-web 测试、Cleanroom、Zero-Graphics 及 PWA/Cap 产物门禁（含 `code_gzip9=183641 B < 184320 B` 与 `sw_sri=6/6`）全部实跑通过。

**领域与玩家体验 CR 结论：`SIGN-OFF: PASS`**，建议直接放行进入 `v1.0.7` Wave 2 发布打包与验收阶段。
