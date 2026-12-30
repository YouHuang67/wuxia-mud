# Wave E `v1.0.0` 发布前工程架构、CI 冷检出流水线与全门禁终审报告（Engineering CR — `20261230_v100_cr_gate_and_release`）

- **审查角色**：`cr-engineering`（`Gemini Carbon (High)`）
- **审查对象**：Wave E（`/ws` 任务 `20261230_v100_cr_gate_and_release`，执行者 `pm-planner`）
- **审查结论**：**`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 0`）**
- **审查时间**：2026-12-30

---

## 一、版本单一真源、锁文件冻结与 GitHub Actions Ubuntu CI 冷检出审计

1. **5× `package.json`、`ENGINE_VERSION` 与产物体 `__APP_VERSION__` 单一真源核验（PASS）**：
   - 根 `package.json`、`packages/content-schema/package.json`、`packages/engine/package.json`、`apps/cli-runner/package.json`、`apps/mobile-web/package.json` 的 `"version"` 字段全部核实为 **`"1.0.0"`**；
   - `packages/engine/src/save.ts` 中 `ENGINE_VERSION === '1.0.0'`；
   - WSL 重新执行 `build:pwa` 后检索 `apps/mobile-web/dist-pwa/assets/index-BLWh2Xf9.js`，确认构建期注入的 `__APP_VERSION__` 为 **`"1.0.0"`**（`BUNDLE_APP_VERSION_1.0.0_OK`）。
2. **`pnpm-lock.yaml` 零改动与 `--frozen-lockfile` 安全性（PASS）**：
   - `git diff --name-only -- pnpm-lock.yaml` 输出为空（**`0` 改动**），根 `package.json` 保持 `"packageManager": "pnpm@10.34.10"` 与 `"engines": { "node": ">=22.0.0 <23.0.0" }`，确保 GitHub Actions `pnpm install --frozen-lockfile` 在 `ubuntu-latest` + Node `22` 冷检出环境下 100% 零阻断通过。
3. **`.github/workflows/deploy.yml` CI 门禁链路核验（PASS）**：
   - 根 `package.json` 已增配 `"content:balance-check": "tsx scripts/check-balance.mjs"`；
   - `deploy.yml` 在 `verify-and-build` 作业中严格按拓扑依赖顺序串联执行：
     `pnpm content:lint` -> `pnpm content:build` -> `pnpm content:balance-check` -> `pnpm -r typecheck` -> `pnpm lint` -> `pnpm -r test` -> `pnpm check:cleanroom` -> `pnpm check:zero-graphics` -> `pnpm build:pwa` -> `node scripts/check-pwa-artifacts.mjs --pwa` -> `pnpm build:cap` -> `node scripts/check-pwa-artifacts.mjs --cap`；
   - 全流程零本地宿主路径假设、零 Playwright/本地浏览器二进制依赖；仅在 `main` 分支非 PR 事件下写入 `dist-pwa/.nojekyll` 并通过 `actions/upload-pages-artifact@v3` + `actions/deploy-pages@v4` 发布至 GitHub Pages。

---

## 二、WSL 全链路门禁独立复跑一手证据

在 `Ubuntu-24.04`（`./scripts/wsl-pnpm.sh`）独立复跑完整 CI 门禁与本地真机视口/CLI 冒烟：

| 门禁项 | 独立实测证据 | 结果 |
| --- | --- | --- |
| `content:lint` & `content:build` | `anping-demo` `sha256=9a356704a90a…`（3 节点，比特级冻结）；`wuxia-world` `sha256=906f2343c51b…`（`nodes=44, npcs=59, skills=49, items=82, dialogues=59`） | PASS |
| `content:balance-check`（`Gate-M4..M6`） | `[BALANCE-GATE-OK]`：`514` 场确定性对阵，`draws = 0 (0.00%)`，`anomalies = 0`；7 流派同阶 DPS `-11.8%..+13.9% <= ±18%`；归墟双终局 Boss 各 28 场胜率 `100%`（均合数 `12.9` / `12.7`） | PASS |
| `pnpm -r typecheck` & `pnpm lint` | 全仓 4 子包 `tsc --noEmit` 零报错；ESLint `0` errors / `0` warnings | PASS |
| `pnpm -r test` | 全仓 `31/31` 测试文件、**`196/196` 用例全绿**（`content-schema 30` + `engine 100` + `cli-runner 7` + `mobile-web 59`） | PASS |
| `check:cleanroom` & `check:zero-graphics` | `[CLEANROOM-OK]` `139` 文件 `0` 违规；`[ZERO-GRAPHICS-OK]` `5` 清单 + `94` 文件 `0` 违规 | PASS |
| `build:pwa` + `check-pwa-artifacts.mjs --pwa` | 代码包 Node `zlib(9) = 179,340 B < 184,320 B`、**GNU `gzip -9 = 178,671 B`**（`174.48 KiB < 180 KiB`）；44 节点世界包 Node `104,609 B`、**GNU `gzip -9 = 103,716 B`**（`101.29 KiB <= 256 KiB`）；Workbox `sw.js` **`6/6` `sha256` SRI `0` mismatch**；**`zod_leaks = 0`** | PASS |
| `build:cap` + `check-pwa-artifacts.mjs --cap` | `[CAP-ARTIFACTS-OK] sw_files=0; total_files=5; world_gzip9=104609 B` | PASS |
| `play:cli` 双包冒烟 | 默认 `anping-demo`（`CLI_DEMO_SMOKE_OK`）与 `--bundle world` 44 节点包（`CLI_WORLD_SMOKE_OK`）非交互命令回环均正常退出 | PASS |
| `test:viewport`（`360×780 @ 2x` 真 Chromium） | `VIEWPORT_SMOKE_OK`：`17px/21px` 全屏 `scrollWidth = 360`、`worldBundleRequests = 1`、`anchorCount = 9`、`stelesText = "玄岳古碑 6 / 6"`、`hasLeaveDialogueBtn = false`、`epitaphBorderLeftWidth = "3px"`、`consoleErrors = 0`、`pageExceptions = 0` | PASS |

---

## 三、文档、字节卫生、`/ws` 盘面与工作树洁净度核验

1. **发布文档完备性**：`CHANGELOG.md`（`## [1.0.0] - 2026-12-30`）与 `docs/reviews/v1.0.0/v100-acceptance-report.md` 数据口径与一手实测完全一致，8 份 Wave A–D Round 2 `PASS` 审查报告及 8 张 `360×780 @ 2x` 真机截图引用路径全部真实有效。
2. **字节与编码卫生**：5 份 `package.json`、`.github/workflows/deploy.yml`、`CHANGELOG.md` 及 `docs/reviews/v1.0.0/*.md` 全部核验为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji**。
3. **`/ws` 与 Git 洁净度**：`32/32` 历史任务处于 `sealed`（`0444` 物理只读），`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`，`ws.py board --check` 输出 `BOARD.md is in sync.`；冻结目录（`content/core`、`anping_demo`、`anping_town`、`anping-demo.bundle.json`）`0` 改动；`git status --porcelain` 无任何临时草稿、`.bak`、未忽略构建目录或抢跑提交。

---

## 四、最终签署（Final Pre-Release Sign-Off）

- **工程终审结论**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 0`）
- **发布放行建议**：连同 `@pm-checker`（`#510`）独立终审 `PASS`，准予封存 `20261230_v100_cr_gate_and_release`（达成 **`33/33 Sealed 0444`**），合入 `main`、打标 `v1.0.0`、推送上线并执行 GitHub Pages 现网核验。
