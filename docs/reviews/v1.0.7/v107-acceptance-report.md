# 《武侠文字坛（wuxia-mud）》`v1.0.7` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20261231_v107_release_and_verify`（发布封版与验收汇总：`release-v101-mgr`）
> **工作分支**：`feat/v1.0.7-update-prompt-and-basic-clarity`（基线 `main` / `origin/main`：`eb940d8` / `v1.0.6`；当前为发布前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（Wave 1 双高阶模型独立 CR 全部 **`SIGN-OFF: PASS`**，Round 2 唯一 `P1` 完整闭环，残余 `P0 = 0, P1 = 0`，已封存达成 **`51/51` Sealed `0444`**；Wave 2 完成全仓升版 `1.0.7`、`CHANGELOG.md` 更新与 WSL 11 项全量发布门禁一次全绿）

---

## 一、`v1.0.7` Wave 1 / Wave 2 核心交付改动汇总

### 1.1 Wave 1：后台主动更新提示、基本功原版规则明晰与去冗余标注（`20261231_v107_update_notice_and_basic_clarity`，已封存）

全部改动共 `24` 份文件严格在授权范围之内（`content/**`、`package.json`、`pnpm-lock.yaml` 严格 `0` 改动，Round 2 精准修复 `.span-emphasis` 样式闭环）：

1. **SW 后台更新探测与一次性更新确认（[updateCheck.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/updateCheck.ts)）**：
   - 新增 `subscribePendingUpdate` 与 `probeAppUpdateInBackground`（Capacitor / 离线 / 无 SW 自动跳过，30 秒节流，冷启动首次安装防误报，绝不自动强制刷新）；
   - 新增 `consumeJustUpdatedVersion`（`wuxia_last_seen_ver_v1` + `try/catch`，首访与同版本静默 `null`，跨版本刷新后一次性返回旧版本号）。
2. **极简 1 行顶栏更新提示条与刷新前安全落盘（[VersionUpdateBar.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/VersionUpdateBar.tsx)、[App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts)、[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css)）**：
   - store 暴露 `flushPendingSaveNow`，点击 `[立即刷新]` 前先 `await flushPendingSaveNow()`（防连点重入）再 `reloadForAppUpdate()`；
   - `AppUpdateBanner`（`data-testid="app-update-banner"`）常态 `null`（`0px` 零占位）；非战斗态显示 `新版本已下载完成` + `[立即刷新]` / `[稍后]`；战斗中温和降级为 `新版已就绪，战后可刷新` + `[稍后]`（隐藏刷新按钮绝不打断战斗）；升级后一次性显示 `已更新至 v1.0.7（存档已保留）` + `[知道了]`；
   - Round 2 恢复 `tokens.css:265` `.span-emphasis { font-weight: 600; }` 及 3 处引用，并新增全部 5 种 `TextSpanButton` 非 plain `span.kind` 样式定义防回归测试（[v107-update-banner-and-basic-clarity.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v107-update-banner-and-basic-clarity.test.tsx) `6/6`）。
3. **基本功白话与「玩法指南」对齐原版英雄坛 + 全仓清零「（免耗潜能）」**：
   - [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx) 将基本功分组标题更新为 `基本功 · 半数加威力 · 定自练上限`，并在「玩法指南」第 1 条清晰写明“向师父请教不卡基本功，自练与实战武功进度卡基本功，基本功按一半直接加成战力与血内上限”；
   - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx) 与 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx) 清除重复出现的 `（免耗潜能）` 标注，并由新增单测守卫全仓源码 `免耗潜能 / 免潜能` 严格 `0` 命中。

### 1.2 Wave 2：升版 `1.0.7`、变更日志与发布冻结（`20261231_v107_release_and_verify`）

严格在 Wave 2 授权作用域内完成以下修改（`pnpm-lock.yaml`、`content/**` 与既有封存文件 `0` 越界改动）：

- 5 份 `package.json` 同步由 `"1.0.6"` 升版为 `"1.0.7"`：[package.json](file:///D:/projects/wuxia-mud/package.json)、[packages/content-schema/package.json](file:///D:/projects/wuxia-mud/packages/content-schema/package.json)、[packages/engine/package.json](file:///D:/projects/wuxia-mud/packages/engine/package.json)、[apps/cli-runner/package.json](file:///D:/projects/wuxia-mud/apps/cli-runner/package.json)、[apps/mobile-web/package.json](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json)；
- [packages/engine/src/save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)：`ENGINE_VERSION` 升至 `'1.0.7'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变；同步更新 3 处引擎测试断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts)）；
- [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)：新增 `## [1.0.7] - 2026-12-31` 变更记录，UTF-8 无 BOM + LF + 0 Emoji。

---

## 二、Wave 1 双模型独立并发 CR 闭环矩阵（2/2 PASS）

| 阶段 / `/ws` 任务 | 审查角色 | 报告产物 | 终审轮次与裁决 | 闭环与封存状态 |
| :--- | :--- | :--- | :---: | :--- |
| Wave 1：`20261231_v107_update_notice_and_basic_clarity` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.7/cr-domain-wave1.md)（`#741`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=1`（2 图目检 PASS） |
| Wave 1：`20261231_v107_update_notice_and_basic_clarity` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.7/cr-engineering-wave1.md)（`#742` -> `#746`） | Round 2 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=0`（`[V107-W1-E1-01]` 闭环，已封存 `51/51`） |

---

## 三、`v1.0.7` 升版后 WSL 11 项全量发布门禁一手实测记录

全部 11 项门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`）在最终 `v1.0.7` 工作树上逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| 2 | `wsl-pnpm.sh lint` & `wsl-pnpm.sh -r lint` | 根 `eslint .` 与 `4/4` 包均 0 errors、0 warnings | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`43/43` 测试文件、`254/254` 用例全绿**：`content-schema` `5/30`、`engine` `18/128`、`cli-runner` `3/7`、`mobile-web` `17/89`（含 `v107-update-banner-and-basic-clarity.test.tsx` `6/6`） | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：`rhoHeavy=0.591, rhoLight=0.467, buffedPdef=187 <= 314.6, meanInj/fullHp=2.39%`；`medianDPS=355.3`；归墟双 Boss 各 28 场 `100% (minSect=100%) / 12.9合 & 12.7合`；总计 **`514` 场、`draws=0 (0.00%)`、`anomalies=0`**；读书识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `152` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `95` 份源码/内容文件，**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` | Vite `6.4.6` 生产构建完成（`4.56s`），产出 `dist-pwa/assets/index-COeF_b1M.js`（raw `523,819 B`）、`index-Bijgbno4.css`（raw `16,540 B`）、`content/wuxia-world.03c907aa8279.json`（raw `466,112 B`）、Workbox `sw.js`（`6` 条预缓存，`984.08 KiB`），时间戳 `2026-12-31 16:25:36 +0800` | PASS |
| 8 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` | Capacitor 无 SW 构建完成（`7.43s`），产出共 `5` 份文件 | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 183,650 B <= 183,750 B < 184,320 B`**（`index-COeF_b1M.js = 179,584 B` + `index-Bijgbno4.css = 4,066 B`，低于 `183,750 B` 护栏 `100 B`、低于 `180 KiB` 硬上限 **`670 B`**）、`world_gzip9 = 104,735 B <= 262,144 B`（`wuxia-world.03c907aa8279.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 182,726 B`（JS `178,656 B` + CSS `4,070 B`，余量 **`+1,594 B`**）、`world = 103,832 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 10 | 产物体内 `"1.0.7"` 版本号核查 | `dist-pwa/assets/index-COeF_b1M.js` 与 `dist-cap/assets/index-COeF_b1M.js` 均实核包含 **`"1.0.7"` × 2**（`__APP_VERSION__` 与 `ENGINE_VERSION`）、**`"1.0.6"` × 0** | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium，0 放宽断言）：`createMetrics.startBtnBottom=448 <= 780`、`explore17`（`headerHeight=61, tabCount=5, hasZeroFpNoise=false`）、`moreTop17`（`zeroVerticalScroll=true, menuCount=4, hasAdvToggle=false`）、`settings21`（`headerFontPx="14px", sheetFontPx="21px"`）、`combatDeck21`（`headerHeight=92, selfWidth=332, enemyWidth=332, minHeight=44, row1SingleLine=true, row2SingleLine=true`）、全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |

---

## 四、版本一致性、旧档兼容、2 张真机实拍截图与静态卫生核查

1. **版本单一真源与锁文件零漂移**：5 份 `package.json` = `"1.0.7"`、`save.ts` `ENGINE_VERSION = '1.0.7'`、产物体内 `"1.0.7"` × 2（`"1.0.6"` = `0`）；`git diff -- pnpm-lock.yaml` 与 `git diff -- content` 均为空（`0` 改动，保障 Ubuntu CI `--frozen-lockfile` 零阻断）。
2. **`SaveEnvelope v1` 与 4 槽旧档 100% 向后兼容（`0.1.2 ~ 1.0.6`）**：`CURRENT_SAVE_SCHEMA_VERSION` 维持 `1`，`wuxia_last_seen_ver_v1` 独立于存档表且包裹 `try/catch`，`content/**` 全量 0 改动，老存档零损续游。
3. **2 张 `360×780 @ 2x` 终版真机实拍截图（已由 Wave 1 双模型高分目检 PASS）**：
   - [v107-1-update-banner-and-applied.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v107-screenshots/v107-1-update-banner-and-applied.png)（顶部纸感 1 行更新条 `43px`，零遮挡零溢出）
   - [v107-2-skills-basic-clarity.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v107-screenshots/v107-2-skills-basic-clarity.png)（武学页「基本功 · 半数加威力 · 定自练上限」清晰对齐）
4. **编码卫生与 `/ws` 盘面**：Wave 2 全部 `11` 份变更/新增文件均为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji**；`/ws` 当前盘面为 `51/51 Sealed (0444)` + `1` Active（`20261231_v107_release_and_verify`），`ws.py doctor` `0 errors, 0 warnings`。

---

## 五、发布就绪清单与待签收动作

- [x] Wave 1 双模型独立 CR 全部 `SIGN-OFF: PASS`（Round 2 唯一 `P1` 闭环）并封存（`51/51 Sealed 0444`）
- [x] Wave 2 全仓升版 `1.0.7`、`pnpm-lock.yaml` 与 `content/**` 0 改动、`SaveEnvelope v1` 旧档兼容、`CHANGELOG.md` 更新
- [x] WSL 全部 11 项发布门禁一次实跑全绿（`43/43` 文件 `254/254` 单测、`514` 场平衡、`code_gzip9 = 183,650 B <= 183,750 B`、`6/6` SRI、`dist-pwa/dist-cap` 含 `"1.0.7"` × 2、`VIEWPORT_SMOKE_OK`）
- [ ] **待签收（下一步）**：移交 `@pm-checker` 与 `@cr-domain-v2` 开展 Wave 2 独立并发发布终审；双双签发 `SIGN-OFF: PASS` 并经 `@coordinator` 授权后，再封存 Wave 2（达成 `52/52 Sealed 0444`）、洁净提交、快进合入 `main`、打标 `v1.0.7`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages。
