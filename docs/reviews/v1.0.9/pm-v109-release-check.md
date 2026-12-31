# 《武侠文字坛（wuxia-mud）》`v1.0.9` 独立 PM、工程门禁、双包体 SRI 与 `/ws` 发布终审报告

- **审查角色**：`pm-checker`（Gemini Carbon High）
- **审查对象**：`/ws` `20270101_v109_release_and_verify`（`status=pending_review`, `rev=2`，合入 Wave 1「青出于蓝·切磋胜师出师、同派升师与跨派改投」与永久交接文档刷新）
- **工作分支**：`feat/v1.0.9-sect-graduation`（基线 `HEAD === main === origin/main === v1.0.8 === 377a08a`，零越权提前提交/合入/推送）
- **终审结论**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 0`）

---

## 一、`/ws` 治理盘面与 `57/57` 不可变封存核验

通过 Windows PowerShell 实跑 `ws.py` 及文件级只读权限核查：

1. `ws.py doctor`：`Doctor OK: 0 errors, 0 warnings.`（退出码 `0`）
2. `ws.py board --check`：`BOARD.md is in sync.`（退出码 `0`）
3. `ws.py gc`：`GC (dry-run): nothing to clean.`（退出码 `0`）
4. `workspace/tasks/done/**`：共计 **`57/57` 份已封存任务**，全部 `status === "sealed"`、`resolution === "done"`、物理文件权限严格为 **`0444` 只读**，`sealed.artifacts` 落盘存在率 `100%`（`bad_done = []`, `missing_artifacts = []`）。
5. `workspace/tasks/active/**`：唯一活跃任务 `20270101_v109_release_and_verify`（`status = "pending_review"`, `lease = null`, `handoff.to = "pm-checker,cr-domain-v2"`），`workspace/locks` 与 `workspace/quarantine` 均为空。

---

## 二、版本单一真源、旧档兼容性与 `anping-demo` 字节冻结核验

1. **全仓版本单一真源（`1.0.9`）**：
   - 5 份 `package.json`（`package.json`、`packages/content-schema/package.json`、`packages/engine/package.json`、`apps/cli-runner/package.json`、`apps/mobile-web/package.json`）均为 `"1.0.9"`；
   - `packages/engine/src/save.ts`：`ENGINE_VERSION === '1.0.9'`，3 处引擎版本单测断言同步对齐；
   - 生产产物 `apps/mobile-web/dist-pwa/assets/index-mnrzDSvE.js` 与 `apps/mobile-web/dist-cap/assets/index-mnrzDSvE.js` 均实测命中 **`"1.0.9"` × 2**（`__APP_VERSION__` 与 `ENGINE_VERSION`）、**`"1.0.8"` × 0**、`ZodError` × 0。
2. **`SaveEnvelope v1` 100% 向后兼容（`v0.1.2 ~ v1.0.8`）**：
   - `CURRENT_SAVE_SCHEMA_VERSION === 1`、4 槽物理存储键 `['auto', 'slot_1', 'slot_2', 'slot_3']` 及 `WXM1` 存档码契约零破坏；出师状态机完全复用 `state.flags['flag_grad_cur']`（新开档 `state.flags = {}` 不变），无新增持久必填字段。
3. **冻结资产零漂移**：
   - `git diff` 核实 `content/packs/anping_demo/**`、`content/core/balance.yaml`、`packages/content-schema/dist/anping-demo.bundle.json`、`pnpm-lock.yaml`、`packages/content-schema/src/**`、`apps/cli-runner/{src,tests}/**`、`vite.config.ts` 全部严格 **`0` diff**；
   - `anping-demo.bundle.json` 文件 SHA-256 保持 `bbe50409ecedd22a8b3374c32732b2bcd81912ed871b691e52cb15b646038cb6`（`content_hash = 9a356704a90a3ed8...`）字节冻结。

---

## 三、WSL `Ubuntu-24.04` 独立实跑工程与双包体门禁结果

在 `Ubuntu-24.04`（`scripts/wsl-pnpm.sh`）独立全量复跑并通过（总退出码 `0`）：

| 门禁项 | 独立实测指标与证据 | 结果 |
| :--- | :--- | :-: |
| `content:lint` | **`[CONTENT-LINT-OK]`**：`anping-demo`（`3/2/8/6/2`, `hash=9a356704a90a...`）与 `wuxia-world`（`44/59/49/82/59`, `hash=8c4a70861c3b...`）L1 + L2a 全过 | PASS |
| `-r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| `lint` | `eslint .` 0 errors、0 warnings | PASS |
| `test`（`pnpm -r test`） | **`46/46` 测试文件、`266/266` 用例全绿**（`content-schema` `5/30`、`engine` `20/137` 含 `v109-sect-graduation-and-transfer.test.ts` `5/5`、`cli-runner` `3/7`、`mobile-web` `18/92`） | PASS |
| `content:balance-check` | **`[BALANCE-GATE-OK]`**：44 节点 / 59 NPC / 49 武学 / 82 物品，含 `Gate-M5E` 跨派满配宗师 `96` 场回归，总计 **`610` 场对决 `draws=0 (0.00%)`、`anomalies=0`**，识字 `0->180` 总学费 `180,700` 两 | PASS |
| `check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `155` 份文件，`0` 违规 | PASS |
| `check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单 + `95` 份源码/内容文件，`0` 违规 | PASS |
| `check:pwa-artifacts --all` + Python SHA-256 逐字节复算 | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 184,140 B < 184,320 B`**（`index-mnrzDSvE.js = 180,021 B` + `index-CV_5ryib.css = 4,119 B`，较 `v1.0.8` 逆势净降 `154 B`，距 `180 KiB` 硬红线余量 **`+180 B`**；GNU `gzip -9 = 182,998 B`）、`world_gzip9 = 104,922 B <= 262,144 B`（`wuxia-world.5cd575825fe6.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |

---

## 四、交接文档、编码卫生与孤儿进程核查

1. **永久交接文档一致性**：`CHANGELOG.md`（`## [1.0.9] - 2027-01-01`）、`README.md`、`docs/DEVELOPMENT.md`、`docs/plans/v109-sect-graduation-and-transfer-spec.md` 与 `docs/reviews/v1.0.9/v109-acceptance-report.md` 口径、量化指标（`46/266` 单测、`610` 场平衡、`184,140 B` 包体、封版后 `58/58` 封存）及架构红线 100% 对齐实测。
2. **范围与编码卫生**：全量变更/新增文件（共 `39` 份，含本报告与 `cr-domain-v109-release.md`）均严格位于授权范围内，100% 满足 **UTF-8 无 BOM + LF（`
`）+ `0` Emoji**。
3. **进程洁净度**：Windows 宿主与 WSL `Ubuntu-24.04` 残留孤儿进程（`wuxia-mud / vite / playwright / chromium`）实测均为 **`0`**。

---

## 五、签收裁决

准予封存 Wave 2（达成 **`58/58 Sealed 0444`**）、洁净提交、快进合入 `main`、打标 `v1.0.9` 并推送部署至 GitHub Pages。
