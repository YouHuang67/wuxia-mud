# `v1.1.2` Wave 3 发布工程、版本冻结与构建产物独立审计报告（双审 #1）

- **评审角色**：`v111-cr-eng`（独立工程架构 / 版本冻结 / 包体红线与产物审计员，严格只读未改动任何源码）
- **被审交付**：`v112-release-mgr`（分支 `feat/v1.1.2-cross-sect-mastery-and-potential`，基线 `HEAD = 131ea86`，`/ws` 任务 `v112_release_and_verify`，看板 `#1047`）
- **评审基准**：看板 `#1045` / `#1047` / `#1048`、[v112-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/v112-design-spec.md)
- **最终签字**：**`SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 一、总评与签字结论

已对 `v1.1.2` Wave 3 阶段 A 交付执行独立一手工程审计，覆盖十进制升版一致性、冻结基线与锁文件保护、`dist-pwa` / `dist-cap` 双端产物二进制与字符串核查、`/ws` 封存只读权限与状态流转、编码卫生，并在 WSL（`Ubuntu-24.04`）独立复跑全仓 4 包单测及发布门禁：

- **零 P0、零 P1、零 P2**；
- 严格未提前执行 `git commit / merge / tag / push`（`HEAD = 131ea86`，零 `v1.1.2*` 标签）；
- 全部 5 份 `package.json`、`packages/engine/src/save.ts` 与 3 份引擎版本单测一致冻结于 `1.1.2`，现役源码/配置/测试零残留 `1.1.1`；
- `dist-pwa` 与 `dist-cap` 主 JS 产物字节与 SHA-256 完全一致，双端均含 `"1.1.2" × 2 / "1.1.1" × 0 / 停用术语与禁词 = 0`；
- `code_gzip9 = 183,966 B`（`<= 184,050 B < 184,320 B`，余量 `+354 B`），`sw_sri = 6/6`，`zod_leaks = 0`，全仓 `55/55` 测试文件、`336/336` 用例全绿；
- `/ws` 实测 `68/68` Sealed（`NOT_READONLY = 0`，全量 `0444`），`v112_release_and_verify` 处于 `pending_review` 待审状态，`ws.py doctor` `0 errors, 0 warnings`。

同意进入 `v1.1.2` 阶段 B 合并、打标、推送与线上 `6/6` SRI 验收流程。

---

## 二、逐项一手核验矩阵

| 审计维度 | 核验对象 / 命令 | 一手实测结果 | 判定 |
| :--- | :--- | :--- | :---: |
| **Git 阶段 A 边界安全** | `git branch / rev-parse / tag -l "v1.1.2*"` | `BRANCH = feat/v1.1.2-cross-sect-mastery-and-potential`，`HEAD = 131ea86`，`V112_TAGS = ""`（零提前提交/合并/打标） | PASS |
| **5 份 `package.json` 十进制升版** | 根、`content-schema`、`engine`、`cli-runner`、`mobile-web` | 全部精确为 `"1.1.2"` | PASS |
| **引擎版本与存档 Schema 锁** | [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L16-L17) | `CURRENT_SAVE_SCHEMA_VERSION = 1`（不变）、`ENGINE_VERSION = '1.1.2'` | PASS |
| **3 份引擎版本单测同步** | `save.test.ts`、`v020-auto-shop-age-reconcile.test.ts`、`v100-full-hero-systems.test.ts` | 3 处 `ENGINE_VERSION` 断言全部同步为 `'1.1.2'`，无其余断言放宽 | PASS |
| **现役代码/配置/测试零残留 `1.1.1`** | 全量检索 `packages/`、`apps/`、`scripts/` 与 5 份 `package.json` | `RESIDUAL_111_COUNT = 0` | PASS |
| **冻结路径与锁文件保护** | `git diff main -- pnpm-lock.yaml anping-demo.bundle.json content/core content/packs/anping_demo vite.config.ts` | `FROZEN_DIFF_COUNT = 0`；`anping-demo.bundle.json` SHA-256 锁定 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` | PASS |
| **双端构建 JS 字节一致与字符串核查** | `apps/mobile-web/dist-pwa/assets/index-DfpP0wik.js` & `dist-cap/assets/index-DfpP0wik.js` | 双端均为 `index-DfpP0wik.js`（raw `487,772 B`），SHA-256 严格一致 `44B00329A41A682B1ED4A4A68715AFF0B730856FE7DA47FD63F26683596FD3E5`；双端均含 `"1.1.2" × 2`、`"1.1.1" × 0`，三类已淘汰前端术语与历史来源禁词均为 `0`；`wuxia-world.bundle.json` 同项均为 `0` | PASS |
| **双端产物清单** | `dist-pwa`（8 文件）/ `dist-cap`（5 文件） | `dist-pwa` 含 `index.html`、`manifest.webmanifest`、`registerSW.js`、`sw.js`、`workbox-9c191d2f.js`、`index-DfpP0wik.js`、`index-DWJhTlKv.css`、`wuxia-world.55b2926f0ca1.json`；`dist-cap` 无任何 SW 文件（`sw_files = 0, total_files = 5`） | PASS |
| **Wave 3 全 13 份改动文件编码卫生** | 5 `package.json` + `save.ts` + 3 测试 + `CHANGELOG.md` + `README.md` + `DEVELOPMENT.md` + `v112-acceptance-report.md` | `W3_HYGIENE_ISSUES = 0`（0 BOM / 0 CRLF / 0 Emoji） | PASS |
| **`/ws` 封存与只读审计** | `workspace/tasks/done/**/*.json`、`active/*.json`、`ws.py doctor`、`ws.py board --check` | **`SEALED_COUNT = 68, NOT_READONLY = 0`**（100% `0444`）；活跃任务 `v112_release_and_verify.json`（`status = pending_review`, `next = v111-cr-eng`, `rev = 2`）；`Doctor OK: 0 errors, 0 warnings.`；`BOARD.md is in sync.` | PASS |

---

## 三、WSL 门禁独立复跑实测记录（2027-01-01，升版 `1.1.2` 后）

| 门禁命令 | 一手实跑结果 | 判定 |
| :--- | :--- | :---: |
| `pnpm run content:lint` | `[CONTENT-LINT-OK]` `anping-demo`（3 节点 / 2 NPC / 8 武学 / 6 物品 / 2 对话，`hash=9a356704a90a…`）与 `wuxia-world`（44 节点 / 59 NPC / 49 武学 / 82 物品 / 59 对话，`hash=2c8a63f65454…`） | PASS |
| `pnpm run check:pwa-artifacts -- --all` | `wuxia-mud@1.1.2`：`[PWA-ARTIFACTS-OK]` **`code_gzip9 = 183,966 B`**（`<= 184,050 B < 184,320 B`，余量 **`+354 B`**；JS `179,682 B` + CSS `4,284 B`）；`world_gzip9 = 109,726 B`（`<= 262,144 B`）；**`sw_sri = 6/6`**（`0 mismatches`）；`zod_leaks = 0`；`[CAP-ARTIFACTS-OK]` `sw_files = 0, total_files = 5` | PASS |
| `pnpm -r typecheck` | `4/4` 包全绿，`EXIT = 0` | PASS |
| `pnpm run lint` & `pnpm -r --if-present lint` | 根与 `4/4` 包全绿，`EXIT = 0` | PASS |
| `pnpm run check:cleanroom` | `[CLEANROOM-OK]` 扫描 `165` 文件，`0` 违例 | PASS |
| `pnpm run check:zero-graphics` | `[ZERO-GRAPHICS-OK]` 审计 `5` 清单与 `96` 源码/内容文件，`0` 违例 | PASS |
| `pnpm -r test`（全仓 4 包） | **`55/55` 文件、`336/336` 用例 100% PASS**（`content-schema 6/32`、`engine 25/182`、`cli-runner 3/7`、`mobile-web 21/115`） | PASS |
| `content:balance-check` 与 `test:viewport` | Wave 3 仅改版本号与文档（未改战斗/数值/布局代码），已与 Wave 1/2 冻结实跑及 `#1047` 升版后实测（`786` 场 `0` 平 `0` 异常、`VIEWPORT_SMOKE_OK`）交叉印证一致 | PASS |

---

## 四、发布准出结论

**最终签字：`SIGN-OFF: PASS (P0=0, P1=0)`**。

`v1.1.2` 发布工程、版本冻结、锁文件与冻结基线保护、双端产物字节一致性、`< 184,320 B` 包体红线、全仓 `336/336` 回归与 `/ws` 治理全部核验通过，同意进入阶段 B 正式提交、合并 `main`、打 `v1.1.2` 标签、推送发布及线上 `6/6` SRI 验真。
