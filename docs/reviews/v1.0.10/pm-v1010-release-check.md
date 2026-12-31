# 《武侠文字坛（wuxia-mud）》`v1.0.10` 独立 PM、工程门禁、术语清零、双包体 SRI 与 `/ws` 发布终审报告

- **审查角色**：`pm-checker`（Gemini Carbon High）
- **审查对象**：`/ws` `20270101_v1010_force_terminology_and_release`（`status=pending_review`, `rev=2`，单波完成全仓内功与修内术语统一、编译期 `skill_patches` 隔离、防回归测试与发布冻结）
- **工作分支**：`feat/v1.0.10-force-terminology-clarity`（基线 `HEAD === main === origin/main === v1.0.9 === bb5ef03`，零越权提前提交/合入/推送）
- **终审结论**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 0`）

---

## 一、`/ws` 治理盘面与 `58/58` 不可变封存核验

通过 Windows PowerShell 实跑 `ws.py` 及文件级只读权限核查：

1. `ws.py doctor`：`Doctor OK: 0 errors, 0 warnings.`（退出码 `0`）
2. `ws.py board --check`：`BOARD.md is in sync.`（退出码 `0`）
3. `ws.py gc`：`GC (dry-run): nothing to clean.`（退出码 `0`）
4. `workspace/tasks/done/**`：共计 **`58/58` 份已封存任务**，全部 `status === "sealed"`、`resolution === "done"`、物理文件权限严格为 **`0444` 只读**，`sealed.artifacts` 落盘存在率 `100%`（`bad_done = []`, `missing_artifacts = []`）。
5. `workspace/tasks/active/**`：唯一活跃任务 `20270101_v1010_force_terminology_and_release`（`status = "pending_review"`, `lease = null`, `handoff.to = "pm-checker"`），`workspace/locks` 与 `workspace/quarantine` 均为空。

---

## 二、全仓术语清零、版本单一真源、旧档兼容与 `anping-demo` 字节冻结核验

1. **全仓 `心法` / `周天` 彻底清零与 49 门武学自洽核验**：
   - 独立扫描 `packages/engine/src/**`、`apps/mobile-web/src/**`、`packages/content-schema/dist/wuxia-world.bundle.json`、`apps/mobile-web/dist-pwa/content/wuxia-world.f26559f199e5.json` 以及双端构建产物 `index-Dhg2mrTU.js`，实测 **`心法 = 0`、`周天 = 0`**；
   - 核验全部 `49` 门武学：9 门基础武学 `is_basic=true, required_basic=null`，8 门非基础门派/武馆/散人内功均为 `slot_category="force", required_basic="basic_force"`，槽位与前置 100% 自洽。
2. **全仓版本单一真源（`1.0.10`）**：
   - 5 份 `package.json`（`package.json`、`packages/content-schema/package.json`、`packages/engine/package.json`、`apps/cli-runner/package.json`、`apps/mobile-web/package.json`）均为 `"1.0.10"`；
   - `packages/engine/src/save.ts`：`ENGINE_VERSION === '1.0.10'`，3 处引擎版本单测断言同步对齐；
   - 生产产物 `apps/mobile-web/dist-pwa/assets/index-Dhg2mrTU.js` 与 `apps/mobile-web/dist-cap/assets/index-Dhg2mrTU.js` 均实测命中 **`"1.0.10"` × 2**（`__APP_VERSION__` 与 `ENGINE_VERSION`）、**`"1.0.9"` × 0**、`ZodError` × 0。
3. **`SaveEnvelope v1` 100% 向后兼容与 `anping-demo` 字节冻结**：
   - `CURRENT_SAVE_SCHEMA_VERSION === 1`、4 槽物理存储键与 `WXM1` 契约零破坏，100% 向后兼容 `v0.1.2 ~ v1.0.9` 旧档；
   - 通过构建期专用 `@wuxia/content-schema` `PackPatchesDef.skill_patches` 隔离覆写 `skill_guiyuan_force`（前端代码包 `0 B` 架构侵入），`git diff` 核实 `content/packs/anping_demo/**`、`content/core/**`、`packages/content-schema/dist/anping-demo.bundle.json`、`pnpm-lock.yaml`、`apps/cli-runner/{src,tests}/**`、`vite.config.ts` 全部严格 **`0` diff**，`anping-demo.bundle.json` SHA-256 保持 `bbe50409ecedd22a8b3374c32732b2bcd81912ed871b691e52cb15b646038cb6`（`content_hash = 9a356704a90a3ed8...`）字节冻结。

---

## 三、WSL `Ubuntu-24.04` 独立实跑工程与双包体门禁结果

在 `Ubuntu-24.04`（`scripts/wsl-pnpm.sh`）独立全量复跑并通过（总退出码 `0`）：

| 门禁项 | 独立实测指标与证据 | 结果 |
| :--- | :--- | :-: |
| `content:lint` | **`[CONTENT-LINT-OK]`**：`anping-demo`（`3/2/8/6/2`, `hash=9a356704a90a...`）与 `wuxia-world`（`44/59/49/82/59`, `hash=b091a0d02700...`）L1 + L2a 全过 | PASS |
| `-r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| `lint` | `eslint .` 0 errors、0 warnings | PASS |
| `test`（`pnpm -r test`） | **`47/47` 测试文件、`268/268` 用例全绿**（`content-schema` `5/30`、`engine` `21/139` 含新增 `v1010-force-terminology-guard.test.ts` `2/2`、`cli-runner` `3/7`、`mobile-web` `18/92`） | PASS |
| `content:balance-check` | **`[BALANCE-GATE-OK]`**：44 节点 / 59 NPC / 49 武学 / 82 物品，含 `Gate-M5E` 跨派满配宗师 `96` 场回归，总计 **`610` 场对决 `draws=0 (0.00%)`、`anomalies=0`**，识字 `0->180` 总学费 `180,700` 两 | PASS |
| `check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `157` 份文件，`0` 违规 | PASS |
| `check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单 + `96` 份源码/内容文件，`0` 违规 | PASS |
| `check:pwa-artifacts --all` + Python SHA-256 逐字节复算 | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 184,162 B < 184,320 B`**（`index-Dhg2mrTU.js = 180,043 B` + `index-CV_5ryib.css = 4,119 B`，距 `180 KiB` 硬红线余量 **`+158 B`**；GNU `gzip -9 = 183,013 B`）、`world_gzip9 = 104,902 B <= 262,144 B`（`wuxia-world.f26559f199e5.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |

---

## 四、交接文档、编码卫生与孤儿进程核查

1. **永久交接文档一致性**：`CHANGELOG.md`（`## [1.0.10] - 2027-01-01`）、`README.md`、`docs/DEVELOPMENT.md` 与 `docs/reviews/v1.0.10/v1010-acceptance-report.md` 口径、量化指标（`47/268` 单测、`610` 场平衡、`184,162 B` 包体、封版后 `59/59` 封存）及架构红线 100% 对齐实测。
2. **范围与编码卫生**：全量变更/新增文件（共 `39` 份，含本报告与 `cr-domain-v1010.md`）均严格位于授权范围内，100% 满足 **UTF-8 无 BOM + LF（`
`）+ `0` Emoji**。
3. **进程洁净度**：Windows 宿主与 WSL `Ubuntu-24.04` 残留孤儿进程（`wuxia-mud / vite / playwright / chromium`）实测均为 **`0`**。

---

## 五、签收裁决

准予封存 `20270101_v1010_force_terminology_and_release`（达成 **`59/59 Sealed 0444`**）、洁净提交、快进合入 `main`、打标 `v1.0.10` 并推送部署至 GitHub Pages。
