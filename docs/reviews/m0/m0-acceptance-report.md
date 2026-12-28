# 《武侠文字坛（wuxia-mud）》M0 端到端全量验收证据包（Wave 4 Gate）

> **关联 `/ws` 任务**：`20261227_m0_cr_gate`（Wave 4 · P0）  
> **汇总与独立复跑**：`pm-planner`（Gemini Neon XHigh），基于双高阶模型独立 CR 终审报告 [cr-domain-m0.md](file:///D:/projects/wuxia-mud/docs/reviews/m0/cr-domain-m0.md) 与 [cr-engineering-m0.md](file:///D:/projects/wuxia-mud/docs/reviews/m0/cr-engineering-m0.md) 及最终修订（`#132`）后的全量 14 步实机复跑记录汇总生成。  
> **终审裁决**：**`M0 ACCEPTANCE: PASS`（`P0 = 0`, `P1 = 0`, `P2 = 0`；6 大硬门禁 `M0-G1 ~ M0-G6` 全部达标）**

---

## 一、双模型多轮并发 CR 终审签收总表

| 波次 | `/ws` 任务 ID | 责任作者 | `cr-domain`（领域/合规） | `cr-engineering`（工程/体验） | 遗留缺陷统计 |
|---|---|---|---|---|---|
| **Wave 1** | `20261227_m0_repo_bootstrap` | `mobile-architect` | —（基建门由工程审阅） | Round 1 (`P1=2, P2=1`) → Round 2 **`PASS`**（`3/3 CLOSED`） | `P0=0, P1=0, P2=0` |
| **Wave 2A** | `20261227_m0_content_schema` | `schema-dev` | Round 1 → Round 2 **`PASS`**（`M0-W2-D-05/07 CLOSED`） | Round 1 → Round 2 **`PASS`**（`M0-W2-E-06 CLOSED`） | `P0=0, P1=0, P2=0` |
| **Wave 2B** | `20261227_m0_core_engine` | `mobile-architect` | Round 1 → Round 2 **`PASS`**（`M0-W2-D-01..07` 7/7 `CLOSED`） | Round 1 → Round 2 **`PASS`**（`M0-W2-E-01..06` 6/6 `CLOSED`） | `P0=0, P1=0, P2=0` |
| **Wave 3A** | `20261227_m0_cli_runner` | `mobile-architect` | Round 1 **`PASS`**（`P0=0, P1=0`，2 项 M1 非阻塞 P2） | Round 1 **`PASS`**（`P0=0, P1=0`，2 项 M1 非阻塞 P2） | `P0=0, P1=0` |
| **Wave 3B + 4** | `20261227_m0_pwa_shell` | `ui-designer` → `mobile-architect` | Round 1 (7/7) → Round 2 (检出 D-09/D-10) → Round 3 **`PASS`**（`9/9 CLOSED`） | Round 1 (`8/8`) → Round 2 **`PASS`**（`E-09` 已随 `D-09` 同步 `TOTAL_DIFFS=0`） | `P0=0, P1=0, P2=0` |

---

## 二、最终代码态 14 步全量自动化门禁实跑记录

全部命令于 2026-12-28 03:32–03:36（`#132` 最终修补落盘后）在锁定单轨工具链 **WSL `Ubuntu-24.04`（`node v22.22.3` + `pnpm 10.34.10`，`WUXIA_VITE_CACHE_DIR=/tmp/wuxia-mud-vite-cache`）** 下逐项串行实跑，每步保留真实退出码：

| 步骤 | 执行命令（经 `scripts/wsl-pnpm.sh` / Windows `ws.py`） | 真实退出码 | 一手实测关键输出与量化指标 |
|---:|---|:---:|---|
| 1 | `scripts/wsl-pnpm.sh content:lint` | `0` | `packs=[anping_demo]`（`nodes=3, npcs=2, skills=8, items=6, dialogues=2`, `hash=3c2f60cb8027…`），`0` Error |
| 2 | `scripts/wsl-pnpm.sh content:build` | `0` | 原子生成 `packages/content-schema/dist/anping-demo.bundle.json`（`sha256=3c2f60cb80279b8a73a6b2271b962652b32f359b7181552688a0650a52f0d76e`） |
| 3 | `scripts/wsl-pnpm.sh -r typecheck` | `0` | 4/4 子包（`content-schema`、`engine`、`cli-runner`、`mobile-web`）`tsc --noEmit` 全绿 |
| 4 | `scripts/wsl-pnpm.sh -r lint` | `0` | 4/4 子包 ESLint（含引擎零 DOM/Node/业务 ID 硬编码及 `content-schema` 共享入口隔离规则）`0 errors, 0 warnings` |
| 5 | `scripts/wsl-pnpm.sh --filter @wuxia/content-schema test` | `0` | `1/1` 测试文件、`10/10` 用例通过（含 L1/L2a/`E-R2-03`/`map_coord`/14 格全角栅格/路径穿越负例） |
| 6 | `scripts/wsl-pnpm.sh --filter @wuxia/engine test:coverage` | `0` | `7/7` 测试文件、`38/38` 用例通过；v8 覆盖率：**Lines `87.56%`**（`>= 85%`）、**Stmts `87.56%`**、**Funcs `99.31%`**、**Branch `72.94%`** |
| 7 | `scripts/wsl-pnpm.sh --filter @wuxia/cli-runner test` | `0` | `2/2` 测试文件、`5/5` 用例通过（含存储安全与 8 步固定 Seed 黄金剧本双跑 SHA-256 100% 确定性一致） |
| 8 | `scripts/wsl-pnpm.sh play:cli --non-interactive --seed 20261227 --commands look,map,quit` | `0` | 实机输出安平镇西街纯文字描写、编号行内意象词 `【[1]老水井】` 与 14 列纯全角舆图并优雅退出 |
| 9 | `scripts/wsl-pnpm.sh --filter @wuxia/mobile-web test` | `0` | `4/4` 测试文件、`18/18` 用例通过（含 Voronoi 22px 委托命中、回看冻结裁剪、`400ms` 双锁、四拍防剧透、IndexedDB `.bak` 回退、滚底竞态回归） |
| 10 | `scripts/wsl-pnpm.sh build:pwa` | `0` | `dist-pwa/assets` Python `zlib -9`：首屏同步 **`146,140 B`（`142.71 KiB`）**、全量（含懒加载覆盖页 `7,400 B`）**`153,540 B`（`149.94 KiB < 150 KiB`）**；GNU `gzip -9` 全量 `153,475 B`（`149.88 KiB < 150 KiB`）；重建 Bundle 与原始 JSON 递归比对 `TOTAL_DIFFS = 0` |
| 11 | `scripts/wsl-pnpm.sh build:cap` | `0` | `dist-cap/` 严格 **`0` 个 `sw.js` / `workbox` / `registerSW`** 文件，完成 M1 Capacitor 7 无 SW 隔离前置验证 |
| 12 | `scripts/wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | `0` | WSL `chrome-headless-shell` `360×780@2x` 实测 `VIEWPORT_SMOKE_OK`：`explore17`（`scrollWidth=360, stageHeight=627, minBtnHeight=44, graphicCount=0`）、`map17/map21`（`gridWidth=210, gridOverflow=false`）、`settings21`（`headerFontPx=14px, sheetFontPx=21px, wxm1Length=1034`）、`dialogue21`（`stageHeight=724, hasBottomTab=false`）、`combatDeck21`（3 行单行零折行）、`triggerLayout21`（`top=658, bottom=702, isReviewing=false`）、`confirmLayout21`（`cancelTop=acceptTop=650, bottom=694 ∈ [56,780], cancelLeft=26..111, acceptLeft=215..334, graphicCount=0`）、`consoleErrors=0, pageExceptions=0` |
| 13 | `scripts/wsl-pnpm.sh check:cleanroom` | `0` | 扫描 `packages`/`apps`/`content` 共 `87` 文件，`0 violations` |
| 14 | `scripts/wsl-pnpm.sh check:zero-graphics` | `0` | 审计 `5` manifest + `59` 源码/内容文件，`0 violations` |
| 15 | Windows `ws.py doctor` & `ws.py board --check` | `0` | `Doctor OK: 0 errors, 0 warnings.`；`BOARD.md is in sync.` |

---

## 三、M0-G1 ~ M0-G6 硬门禁达成核对

- **`M0-G1`（编译/类型/双目标构建）**：**PASS**（`content:build` → `-r typecheck` → `build:pwa` + `build:cap` 全 `exit=0`）。
- **`M0-G2`（L1/L2a/E-R2-03 与洁净室合规）**：**PASS**（`content:lint` 0 错，`check:cleanroom` 0/87，`D-R2-04` 定名表与 `SectMetaDef` 已锁入 `content/core/naming.yaml`）。
- **`M0-G3`（引擎覆盖率/纯度/WXM1）**：**PASS**（38/38 全绿，Lines `87.56% >= 85%`，Funcs `99.31%`，0 DOM/Node/业务 ID 硬编码，`WXM1` 实测 `1,034` 字符 `<= 3,000` 且抗解压炸弹与残缺载荷）。
- **`M0-G4`（CLI 终端试玩与确定性回归）**：**PASS**（5/5 全绿，8 步黄金剧本双跑 SHA-256 100% 一致，实机冒烟 `exit=0`）。
- **`M0-G5`（Web 纯文字/真实 `360×780` 排版/零图形）**：**PASS**（18/18 全绿，`chrome-headless-shell` 真实 `360×780` `17px`/`21px` 零溢出零飞框，`check:zero-graphics` 0 违规，`dist-pwa` 全量 gzip `< 150 KiB`，`dist-cap` 0 `sw.js`）。
- **`M0-G6`（双模型多轮 CR 与 `/ws` 卫生）**：**PASS**（全仓 4 包合计 **14/14 文件、71/71 用例 100% 通过**，双审终签 `P0=0, P1=0, P2=0`，`/ws` 全部 10 项任务不可变 `seal` 封存，`ws doctor` 0 错 0 警）。
