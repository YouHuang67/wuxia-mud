# v1.2.0 Wave 3 终版发布工程、包体、老档、CI 与双端一致性审查报告（CR-3 · CR-ENG）

- **审查对象**：`v1.2.0` Wave 3 终版发布候选（板报 `#1369` / `#1370`；分支 `feat/v1.2.0-living-jianghu-social-system` @ `304b568`，十进制升格 `1.1.6 -> 1.2.0`、文档更新、双目标生产产物与全量发布门禁，严格止步于 `git commit / merge / tag / push` 前）
- **审查基准**：[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（v1.2）、[v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md)、[v120-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/v120-acceptance-report.md)
- **审查方式**：严格只读源码/YAML/测试/文档，独立重跑全套 13+ 项 WSL 发布门禁、实测真实 `v1.1.6` 老档反序列化与 `WXM1` 编码探针、逐文件比对 `dist-pwa` vs `dist-cap` SHA-256、核验 69 份变动文件字节卫生与 `/ws doctor`
- **最终签字**：**`RELEASE-SIGN-OFF: PASS (P0=0, P1=0, P2=1)`**（与 `@req-align-auditor` `#1371`、`@v120-cr-ux` `#1372` 达成三方一致 PASS，准予合入 `main`、打 `v1.2.0` tag、推送部署与线上 `6/6` SRI 验真）

---

## 1. Git 边界、十进制升格与仓库洁净核查

| 核查项 | 一手独立实测结果 | 判级 |
|---|---|---|
| 分支与提交状态 | 当前分支 `feat/v1.2.0-living-jianghu-social-system`（`HEAD = 304b568`），未提前执行 `git commit / merge / tag / push`，仓库无遗留临时脚本或垃圾文件 | PASS |
| 5 份 `package.json` 版本号 | 根 `package.json`、`packages/content-schema`、`packages/engine`、`apps/cli-runner`、`apps/mobile-web` 全部为 **`"1.2.0"`** | PASS |
| [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts) 常量 | `CURRENT_SAVE_SCHEMA_VERSION = 1`（严格不变）；`ENGINE_VERSION = '1.2.0'` | PASS |
| 既有 63 份单测改动边界 | 严格仅改 Spec 指定的 **3 行**版本断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts#L131)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L97)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L878) 均仅 `'1.1.6' -> '1.2.0'`），其余 60 份既有单测 `0` diff | PASS |
| 禁改区零污染 | `vite.config.ts`、`apps/mobile-web/vite.config.ts`、`pnpm-lock.yaml`、`content/core/**`、`content/packs/anping_demo/**`、`apps/cli-runner/src/**`（含 `renderer.ts`）、`apps/cli-runner/tests/**` 全部 **`0` diff** | PASS |
| `anping-demo.bundle.json` 冻结 | SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff） | PASS |
| `CHANGELOG.md` 完整性 | 顶部新增 `## [1.2.0] - 2027-01-03`，历史旧行删除数 = **`0`** | PASS |
| 全仓变动文件字节卫生 | 扫描全部 `69` 份已修改/新增文件：**`0` BOM、`0` CRLF、`0` Emoji** | PASS |
| `/ws` 工作板状态 | `workspace/tasks/done/` 计 **`83`** 份 Sealed 任务 + Wave 3 `pending_review`；`/ws doctor` **`Doctor OK: 0 errors, 0 warnings.`** | PASS |

---

## 2. 双目标构建一致性（`dist-pwa` === `dist-cap`）与包体预算核查

| 产物文件 | Raw (B) | Node `zlib(9)` (B) | `dist-pwa` / `dist-cap` SHA-256（100% 一致） |
|---|---:|---:|---|
| `assets/index-neeDPibm.js` | `495,203` | `185,006` | `E8CBCE0989193DB62A8E0C429E3C07D4E59B74CDFB86BCC9AA4CC0FE1C5C8FC9` |
| `assets/index-BdBN6bpP.css` | `18,899` | `4,604` | `EC5C2A9B21FAB8496300BF7CB55AF56D2B40E838071F69595E1E38D04E192ED5` |
| **代码包合计 `code_gzip9`** | **`514,102`** | **`189,610`** | **`<= 190,500 B` 软门禁 / `< 192,512 B`（188 KiB）硬红线，余量 `+2,902 B`** |
| `content/wuxia-world.6a33c3fe0097.json` | `843,153` | `211,651` | `6A33C3FE0097A70D8000413BA436DF2B43BE2B912ECB9361A6AA24932ED5DAB4`（与编译态压缩 JSON 逐字节一致） |

- **双构建串与零图形复验**：`dist-pwa` 与 `dist-cap` 均实测命中 **`"1.2.0"` × `2`**、**`"1.1.6"` × `0`**、**`.vs-bar` × `0`**；`sw_sri = 6/6 sha256 verified (0 mismatches)`、`zod_leaks = 0`、`dist-cap = 5` 文件 `0` SW；`world_gzip9 = 211,651 B (206.69 KiB <= 220 KiB < 256 KiB)`，距 `256 KiB` 硬上限余 **`+50,493 B`**。

---

## 3. 真实 `v1.1.6` 老档兼容性与 `WXM1` 实机探针验证

独立编写并经 `tsx` 运行 `v1.1.6` 老档实测探针（构造标准 `SaveEnvelope v1`，`engine_version: '1.1.6'`、44 节点全访、63 NPC 均含 `defeatedCount: 1` 但无 `m`、含废弃 `bounty_target_legacy_99` 与 `npc_removed_legacy`、归墟结局已通），一手结果如下：
- `CURRENT_SAVE_SCHEMA_VERSION = 1`、`ENGINE_VERSION = '1.2.0'`、`loadedSchemaVersion = 1`、`loadedEngineVersion = '1.1.6'`（零报错载入）；
- `reconcileStateWithRegistry`：`prunedBountyTarget = true`、`prunedUnknownNpc = true`；
- 惰性追溯苏醒：`npc_anping_heifeng_bandit` 自动解算 `percept = "recognize_victor"`、`delayedLeap = "LEAP_REALM_TOP"`；
- 满探索 + 全 NPC 饱和态 `encodeSaveCode`：**`WXM1 = 2,212` 字符（`<= 3,000`）**，`decodeSaveCode` 还原 `ok = true` 且 `engine_version = '1.2.0'`。

---

## 4. 独立 WSL 全量发布门禁复跑与 CI 超时评估（全部 exit=0）

| 门禁命令 | 独立实测结果 | 实测耗时 | CI 评估 |
|---|---|---:|---|
| `pnpm content:lint` | `anping-demo` & `wuxia-world`（`44/63/49/84/59`, `hash=f77f5e3afd74`）OK | `7.49 s` | 安全 |
| `pnpm check:social-banter`（非 seed 全量） | `[V120-GATE-OK] mode=full`：`L1=63+24+2/12ties/20deeds/10hubs`、`L2=1460`、`L3A=9945`、`L3B=2856`、`L4=407`（0 PRNG 漂移） | **`5.42 s`** | 极快，0 超时风险 |
| `pnpm check:cleanroom` / `check:zero-graphics` | `185` 文件 `0` 违例；`5` 清单 + `105` 文件 `0` 违例 | `1.87 s` / `4.63 s` | 安全 |
| `pnpm check:pwa-artifacts -- --all` | `code_gzip9=189,610 B`、`world_gzip9=211,651 B`、`sw_sri=6/6`、`zod_leaks=0`、`CAP=5/0` | `0.92 s` | 安全 |
| `pnpm content:balance-check` | **`duel·classic_free vs 明心禅师: inhales=79`**、`Gate-M6 786/0/0`、`Gate-M5F 92/0/0` | `7.40 s` | 安全 |
| `pnpm -r typecheck` / `pnpm lint` | `4/4` 包通过 / `eslint .` `0/0` | `57.69 s` / `69.48 s` | 安全 |
| `packages/content-schema` 测试（`7/39`） | `7/7` 文件 `39/39` 用例全绿；`v120-social-banter-schema` `2.40 s`；最慢单测 `4.63 s`（显式 `30 s` 超时，`6.5×` 余量） | Vitest `21.89 s` | 安全 |
| `packages/engine` 测试（`30/227`） | `30/30` 文件 `227/227` 用例全绿（含 `v1010` `0.77 s`、`v120` `1.36 s`、`save/v020/v100` 3 处 `1.2.0` 断言） | Vitest `22.72 s` | 安全（见 P2 注） |
| `apps/cli-runner` 测试（`4/9`） | `4/4` 文件 `9/9` 用例全绿 | Vitest `10.12 s` | 安全 |
| `apps/mobile-web` 测试（`25/131`） | `25/25` 文件 `131/131` 用例全绿（`v120-social-banter-ui` `0.16 s`） | Vitest `102.01 s` | 安全 |
| `apps/mobile-web test:viewport` | `VIEWPORT_SMOKE_OK`（`scrollWidth=360`、`barCount=0`、`headerHeight=116`、`anchorCount=10`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0`、`wxm1Length=1096`） | `10.22 s` | 安全 |

- **`.github/workflows/deploy.yml` 顺序复核**：`content:lint` -> `content:build` -> `content:balance-check` -> `check:social-banter` -> `-r typecheck` -> `lint` -> `-r test` -> `check:cleanroom` -> `check:zero-graphics` -> `build:pwa` + `check-pwa-artifacts --pwa` -> `build:cap` + `check-pwa-artifacts --cap`，步骤依赖完全闭环，空白 checkout 冷启动无隐患。

---

## 5. P2 非阻断工程观察（1 项）

- **`W3-CR-P2-01`（历史微基准时间断言并发敏感）**：
  - 在多代理并发共享 WSL CPU 压力下，首轮运行历史 `v1.0.11` 单测 [v1011-batch-and-combat-accuracy.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts#L327) 的 `expect(elapsedManMs).toBeLessThan(100)` 偶发波动至 `143.19 ms`，负载回归后单跑即稳定 `30/30` 全绿。该测试为 `v1.0.11` 历史未改测试，不属 `v1.2.0` 回归；若日后 GitHub Actions 2-vCPU 并行 `pnpm -r test` 偶发抖动，可在后续版本改为 `--workspace-concurrency=1` 或放宽该微基准阈值。

---

## 6. 最终发布签字结论

**`RELEASE-SIGN-OFF: PASS (P0=0, P1=0, P2=1)`**

`v1.2.0`（《活态江湖 · NPC 关系网与可持续反应系统》）工程架构、包体预算、双端构建哈希、PRNG 位级守恒、`v1.1.6` 老档兼容性、CI 门禁耗时与仓库洁净度全部达标，与 `@req-align-auditor`（`#1371`）和 `@v120-cr-ux`（`#1372`）达成三方全票 PASS，正式批准封单发版！
