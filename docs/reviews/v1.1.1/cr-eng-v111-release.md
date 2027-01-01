# v1.1.1 Wave 3 发布双审 #1：版本冻结、锁文件、门禁与产物字节审计报告（Release Engineering CR）

- **审查角色**：`v111-cr-eng`（独立工程架构与发布红线审查员，严格只读全部产品源码、配置与产物）
- **审查对象**：Wave 3 阶段 A 发布冻结（`#997`，分支 `feat/v1.1.1-skills-ui-combat-ai`，`HEAD = aba41d9`，`/ws` 任务 `20270101_v111_release_and_verify` `rev=2`）
- **最终签字结论**：**`SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 1. 审计结论摘要

经在 WSL（`Ubuntu-24.04`）与 Windows 宿主独立执行版本核验、冻结路径 diff、构建产物字节与字符串审计、核心门禁复跑及 `/ws` 只读封存核查，`v1.1.1` Wave 3 阶段 A 的全部 4 类发布红线要求均 **100% 达标**：`1.1.0 -> 1.1.1` 十进制升版无遗漏、零提前提交/打标/推送、锁文件与 `anping-demo.bundle.json` 严格 0 diff、`v1.1.2` 前置规划与评审文档完整保留、PWA 与 Cap 产物字节级一致且稳压 `code_gzip9 = 183,791 B <= 183,800 B < 184,320 B`、`/ws` `65/65` 全量 `0444` 只读封存与 `doctor` 零报错。正式签发 **`SIGN-OFF: PASS (P0=0, P1=0)`**，同意进入提交、合入、打标与发布阶段。

---

## 2. 逐项一手复核证据表

| 核验维度 | 核验命令 / 检查点 | 一手实测结果 | 判定 |
| --- | --- | --- | --- |
| Git 冻结纪律 | `git rev-parse --short HEAD` / `git branch --show-current` / `git tag -l "v1.1.1*"` | `HEAD = aba41d9`，分支 `feat/v1.1.1-skills-ui-combat-ai`，零 `v1.1.1*` 标签（严守零提前 `commit/merge/tag/push`） | **PASS** |
| 5 份 `package.json` 升版 | 根、`packages/content-schema`、`packages/engine`、`apps/cli-runner`、`apps/mobile-web` | 全部 5 份精确为 `"1.1.1"` | **PASS** |
| 引擎存档常量与版本单测 | `packages/engine/src/save.ts` + 3 份引擎版本单测 + WSL `vitest` 实跑 | `CURRENT_SAVE_SCHEMA_VERSION = 1`（不变）、`ENGINE_VERSION = '1.1.1'`；`save.test.ts` / `v020-auto-shop-age-reconcile.test.ts` / `v100-full-hero-systems.test.ts` 同步为 `'1.1.1'`，独立实跑 `3/3` 文件 `30/30` 用例全绿；现役 `packages/`、`apps/`、`scripts/` 检索 `'1.1.0'`/`"1.1.0"` 残留 **`0`** | **PASS** |
| 冻结路径与 `v1.1.2` 资产保护 | `git diff main -- pnpm-lock.yaml packages/content-schema/dist/anping-demo.bundle.json content/core/ content/packs/anping_demo/ apps/mobile-web/vite.config.ts` + SHA-256 + 目录清单 | 禁改路径严格 **`0` 行 diff**；`anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`；`docs/plans/v1.1.2/**`（3 文件：`47,199 B` / `53,458 B` / `46,297 B`）与 `docs/reviews/v1.1.2/**`（2 文件：`15,348 B` / `38,063 B`）全部原封保留 | **PASS** |
| `dist-pwa` 与 `dist-cap` JS 产物审计 | 字节 SHA-256 比对 + 版本字符串与历史废弃术语计数 | 两端 `index-DIZAj3rW.js`（`489,469 B`）SHA-256 严格一致（`C03028AA8A9AA4AFD5CCDC991745D4A8ED6872A0116068A6E127EDC6339B0D27`），均含 **`"1.1.1"` × `2` / `"1.1.0"` × `0`**，且三项历史废弃术语计数均为 **`(0, 0, 0)`** | **PASS** |
| PWA / Cap 产物体积与 SRI 门禁 | `./scripts/wsl-pnpm.sh check:pwa-artifacts -- --all` | **`code_gzip9 = 183,791 B <= 183,800 B < 184,320 B`**（余 **`+529 B`**；`index-DIZAj3rW.js = 179,507 B`、`index-DWJhTlKv.css = 4,284 B`）；`world_gzip9 = 109,605 B <= 262,144 B`（`wuxia-world.7d223a649692.json`）；**`sw_sri = 6/6`（0 mismatches）**；**`zod_leaks = 0`**；`[CAP-ARTIFACTS-OK] sw_files=0; total_files=5; world_gzip9=109,605 B` | **PASS** |
| 洁净室、零图形与编码卫生 | `check:cleanroom`、`check:zero-graphics` + Wave 3 全 13 文件字节核查 | 洁净室 `163` 文件 `0` 违规；零图形 `5` 清单 + `96` 文件 `0` 违规；Wave 3 变更文件 `W3_HYGIENE_ISSUES = 0`（0 BOM / 0 CRLF / 0 Emoji） | **PASS** |
| `/ws` 封存与健康检查 | `ws.py doctor`、`ws.py board --check` + `done/**/*.json` 权限遍历 | **`SEALED_COUNT = 65, NOT_READONLY = 0`**（100% `0444`）；`ACTIVE_COUNT = 1`（`20270101_v111_release_and_verify.json`, `status=pending_review, rev=2, handoff_to=v111-cr-eng`）；`Doctor OK: 0 errors, 0 warnings.`；`BOARD.md is in sync.` | **PASS** |

---

## 3. 最终发布工程签字

- **签字决定**：**`SIGN-OFF: PASS (P0=0, P1=0)`**
- **发版提请**：后续 `git commit` 时请注意仅暂存 `v1.1.1` 相关变更，保持 `docs/plans/v1.1.2/**` 与 `docs/reviews/v1.1.2/**` 独立于 `v1.1.1` 发布提交之外。
