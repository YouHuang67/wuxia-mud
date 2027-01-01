# `v1.1.3` Wave 3 独立发布工程、版本一致性与产物体交叉审查报告（Release Eng CR）

- **审查员**：`v113-cr-eng`（独立工程、序列化、PRNG 与包体红线审查员，严格只读产品源码与构建产物）
- **审查对象**：分支 `feat/v1.1.3-combat-settlement-and-proficiency`（`HEAD = a0724cd`，未提交/未打标/未推送）Wave 3 发版冻结交接（`#1103`）及 `dist-pwa` / `dist-cap` 生产产物
- **签字决定**：**`RELEASE-SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 1. 一手独立核验总表（全部实测复跑）

| 核验维度 | 实测方式 | 一手实测结果 | 判定 |
| :--- | :--- | :--- | :---: |
| **Git 停机位与隔离性** | `git branch / rev-parse / tag / status` | 当前分支 `feat/v1.1.3-combat-settlement-and-proficiency`，`HEAD = a0724cd`，`tag v1.1.3* = 0`，严格停在 `git commit` 之前 | **PASS** |
| **十进制升版 `1.1.2 -> 1.1.3`（9 处精准对照）** | 逐文件比对 `git diff` + 全仓扫描 | 5 份 `package.json`（[package.json](file:///D:/projects/wuxia-mud/package.json)、[content-schema](file:///D:/projects/wuxia-mud/packages/content-schema/package.json)、[engine](file:///D:/projects/wuxia-mud/packages/engine/package.json)、[cli-runner](file:///D:/projects/wuxia-mud/apps/cli-runner/package.json)、[mobile-web](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json)）、[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)（`ENGINE_VERSION = '1.1.3'`、`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变）与 3 份版本单测（[save.test.ts:L131](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts#L131)、[v020:L97](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L97)、[v100:L878](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L878)）均实测 `1.1.3 = 1 / 1.1.2 = 0`；全仓 `packages/apps/content` 剩余 `8` 处 `1.1.2` 命中全为历史单测 `describe` 标题与历史公式注释，`0` 运行态或版本断言残留 | **PASS** |
| **PWA & CAP 产物体版本与溯源核验** | 直接校验 `dist-pwa` & `dist-cap` 主 JS | 双端均为 `index-DcxNoN4G.js`（`486,012 B`，SHA-256 `CC07E8BF370992C81666B0106B705DF947A6A7E11E93DD83C10033ECF9739642` 一致），双端均精确命中 **`"1.1.3"` × 2、`"1.1.2"` × 0**，`totalDamageDealt => 5` / `enemyAttacksEndured => 5` / `fpSpent => 10` / `phantomDodge => 3`，`wuxia-world.bundle.json => 0`，5 项已淘汰 UI 术语 `0` 命中 | **PASS** |
| **包体红线与 SRI 门禁** | `pnpm run check:pwa-artifacts -- --all` | **`code_gzip9 = 184,106 B <= 184,120 B < 184,320 B`**（`index-DcxNoN4G.js = 179,822 B` + `index-DWJhTlKv.css = 4,284 B`，距硬顶余 **`+214 B`**，升版 `+0 B` 漂移）；`world_gzip9 = 109,726 B <= 262,144 B`；**`sw_sri = 6/6`**（`0 mismatches`）；**`zod_leaks = 0`**；**`CAP = 5 files (sw_files=0)`** | **PASS** |
| **类型 / Lint / Cleanroom / 零图形 / 关键回归复跑** | WSL 串行门禁实跑 | `-r typecheck` `4/4` 全绿；`lint` `0 errors, 0 warnings`；`check:cleanroom` `166` 文件 `0` 违规；`check:zero-graphics` `5` 清单 + `96` 文件 `0` 违规；3 份版本单测 + `v113` 全量回归 `4/4` 文件 `42/42` 用例全绿（承接 Wave 1 已复跑全仓 `56/56` 文件 `348/348` 用例与 `786/0/0` 平衡门禁） | **PASS** |
| **受保护资产零漂移** | `git diff --stat main` + `Get-FileHash` | [anping-demo.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/anping-demo.bundle.json) SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`pnpm-lock.yaml`、`vite.config.ts`、`apps/mobile-web/vite.config.ts`、`apps/mobile-web/src/**`、`content/**`、`packages/content-schema/{src,dist}/**` 全部 `0` diff | **PASS** |
| **编码卫生与 `v1.1.4` 磁盘隔离** | `verify_wave3_release.mjs` 全量扫描 `45` 份变动/新增文件 | 全部 `45` 份 `v1.1.3` 相关文件 **UTF-8 无 BOM（`0` BOM）/ LF（`0` CR）/ `0` Emoji**；`CHANGELOG.md` / `README.md` / `docs/DEVELOPMENT.md` 新增行 `0` Cleanroom 禁词；`docs/plans/v1.1.4/`（5 文件）与 `docs/reviews/v1.1.4/`（2 文件）完整隔离未污染 | **PASS** |
| **`/ws` 工作板治理** | `ws.py doctor` & `ws.py ls` | **`Doctor OK: 0 errors, 0 warnings`**；`70` Sealed（含 Wave 1 `20270101_v113_wave1_settlement_and_proficiency` 已只读封存）+ `1` Active（`20270101_v113_release_and_verify`，`pending_review`） | **PASS** |

---

## 2. 缺陷清单与非阻断说明

- **P0（阻断）**：`0` 项
- **P1（必改）**：`0` 项
- **P2（建议）**：`0` 项
- **非阻断注记**：`v1.1.3` 正式合并提交时，请确保提交范围严格排除未跟踪的 `docs/plans/v1.1.4/**` 与 `docs/reviews/v1.1.4/**`（维持双版本磁盘并行隔离），并在推送 `main` 与标签 `v1.1.3` 后按既定线上核验清单验证 GitHub Actions 绿灯与线上 GitHub Pages `6/6` SRI 及 `"1.1.3"` 命中。

---

## 3. 签字决定

- **最终签字**：**`RELEASE-SIGN-OFF: PASS (P0=0, P1=0)`**
- `v1.1.3` Wave 3 版本演进、产物体一致性、包体红线（`184,106 B <= 184,120 B < 184,320 B`）、资产零漂移、工作板治理与 `v1.1.4` 磁盘隔离全部通过独立工程发布审查，批准进入最终封存、洁净提交、快进合入 `main`、打标 `v1.1.3` 与上线发布。
