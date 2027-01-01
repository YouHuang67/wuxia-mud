# `wuxia-mud` `v1.1.4` Wave 3 独立发布工程、版本一致性与产物体交叉审查报告

- **审查对象**：`v1.1.4` Wave 3 发版冻结态（分支 `feat/v1.1.4-pure-prose-and-aesthetic-harmony`，`HEAD === main === f9af137`，交接 `#1133`，停在 commit / merge / tag / push 之前）
- **独立审查员**：`v114-cr-eng`（严格只读源码、配置与构建产物，独占写入本报告）
- **合规自检**：纯文本 Markdown（UTF-8 无 BOM / LF / `0` Emoji / `0` 洁净室禁词）

## 终审签字裁决

**`RELEASE-SIGN-OFF: PASS (P0=0, P1=0)`**

- **签发结论**：全部 `4` 大项发布工程与产物体核验均通过一手脚本与 WSL 门禁独立复跑验证：十进制升版 `1.1.3 -> 1.1.4` 零残留、`dist-pwa` 与 `dist-cap` 双端主 JS 字节/SHA-256 严格一致且精确命中 `"1.1.4"` × `2` / `"1.1.3"` × `0`、`code_gzip9 = 183,993 B <= 184,120 B < 184,320 B`（较 `v1.1.3` 净降 `-113 B`，余量 `+327 B`）、`world_gzip9 = 112,056 B`、`sw_sri = 6/6`、`zod_leaks = 0`、`anping-demo.bundle.json` SHA-256 严格 `0` diff、`93/93` 变动/新增文件 UTF-8 无 BOM + LF + `0` Emoji、`HEAD === main === f9af137` 且 `/ws doctor` `0` errors / `0` warnings。批准进入最终封存、洁净提交、快进合入 `main`、打标 `v1.1.4` 与线上发布。

---

## 一、一手独立复核实证表

| 审查项 | 一手核验对象与命令 | 实测结果 | 判定 |
| :--- | :--- | :--- | :---: |
| **1. 十进制升版 `1.1.3 -> 1.1.4`（零残留）** | 5 份 `package.json` + [save.ts#L16-L17](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L16-L17) + 3 份版本单测 + 全仓 `packages/apps/content` 扫描 | [package.json](file:///D:/projects/wuxia-mud/package.json)、[packages/content-schema/package.json](file:///D:/projects/wuxia-mud/packages/content-schema/package.json)、[packages/engine/package.json](file:///D:/projects/wuxia-mud/packages/engine/package.json)、[apps/cli-runner/package.json](file:///D:/projects/wuxia-mud/apps/cli-runner/package.json)、[apps/mobile-web/package.json](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json) 均为 `"version": "1.1.4"`（`has113=false`）；`save.ts` 为 `ENGINE_VERSION = '1.1.4'`、`CURRENT_SAVE_SCHEMA_VERSION = 1`（`has113=false`）；[save.test.ts#L131](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts#L131)、[v020-auto-shop-age-reconcile.test.ts#L97](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L97) 与 [v100-full-hero-systems.test.ts#L878](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L878) 均精确断言 `'1.1.4'`；全仓 `packages/apps/content` 剩余仅 `2` 处历史测试标题（`v113` `describe`、`v114` Test 15 `it`），`0` 运行态或版本断言残留 | **PASS** |
| **2. 双端产物体一致性与包体红线** | Node SHA-256 + `scripts/check-pwa-artifacts.mjs --all` | `dist-pwa` 与 `dist-cap` 主 JS 均为 `index-lTfSSLM-.js`（`479,913 B`，SHA-256 `100EB3672E189184AAE7BF4AF96BA35C97BC3B006ED955614564E41C7E8BB2DF` 字节一致），双端均精确命中 **`"1.1.4"` × `2` / `"1.1.3"` × `0`**、`wuxia-world.bundle.json` 泄漏 = `0`、`combat_prose` 引用 = `7`；实跑 `check-pwa-artifacts --all`：**`code_gzip9 = 183,993 B < 184,320 B`**（`index-lTfSSLM-.js = 179,605 B` + `index-DrUKl5aK.css = 4,388 B`，余 **`+327 B`**）、`world_gzip9 = 112,056 B <= 262,144 B`（`wuxia-world.733e4780c738.json`）、`sw_sri = 6/6 sha256 verified (0 mismatches)`、`zod_leaks = 0`、`CAP = 5 files (sw_files=0, world_gzip9=112,056 B)` | **PASS** |
| **3. 冻结资产、编码卫生与 Git / `/ws` 状态** | Node 字节扫 + `git` + `check-cleanroom` + `check-zero-graphics` + `ws.py doctor/ls` | [anping-demo.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/anping-demo.bundle.json) SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`pnpm-lock.yaml`、`vite.config.ts`、`content/core/**`、`content/packs/anping_demo/**` 严格 `0` diff；`93/93` 变动/新增非工作板文件 `0` BOM / `0` CRLF / `0` Emoji；Cleanroom `169` 文件 `0` 违规（且 `CHANGELOG`/`README`/`DEVELOPMENT`/`v114-control-ledger`/`v114-acceptance-report` 新增行 `0` 禁词）；Zero-Graphics `5` 清单 + `96` 文件 `0` 违规；`HEAD === main === f9af1377e034423cfcd3e4aa4fb777ce791e8875`、`v1.1.4*` tag = `0`；`/ws doctor`：`0 errors, 0 warnings`（`20270102_v114_release_and_verify` 处于 `pending_review`） | **PASS** |
| **4. 升版后 WSL 门禁复跑** | `wsl-pnpm.sh -r typecheck && run lint` + 4 份版本与 `v114` 回归单测 | `4/4` 包 `tsc --noEmit` 全绿；`eslint .`（`wuxia-mud@1.1.4`）`0` errors / `0` warnings；`save.test.ts`（6）、`v020-auto-shop-age-reconcile.test.ts`（13）、`v100-full-hero-systems.test.ts`（11）与 `v114-pure-prose-and-harmony.test.ts`（16）合计 **`4/4` 文件 `46/46` 用例 100% PASS** | **PASS** |
