# 《武侠文字坛（wuxia-mud）》`v1.0.8` 独立 PM、工程门禁、双包体 SRI 与 `/ws` 发布终审报告

- **审查角色**：`pm-checker`（Gemini Carbon High）
- **审查对象**：`/ws` `20261231_v108_release_and_verify`（`status=pending_review`, `rev=6`，合入 Wave 1 + Wave 2 + Wave 2.5 全量交付）
- **工作分支**：`feat/v1.0.8-prominent-wuxia-guide`（基线 `HEAD === main === origin/main === v1.0.7 === eacf7d4`，零越权提前提交/合入/推送）
- **终审结论**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 0`）

---

## 一、`/ws` 治理盘面与 `55/55` 不可变封存核验

通过 Windows PowerShell 实跑 `ws.py` 及文件级只读权限核查：

1. `ws.py doctor`：`Doctor OK: 0 errors, 0 warnings.`（退出码 `0`）
2. `ws.py board --check`：`BOARD.md is in sync.`（退出码 `0`）
3. `ws.py gc`：`GC (dry-run): nothing to clean.`（退出码 `0`）
4. `workspace/tasks/done/**`：共计 **`55/55` 份已封存任务**，全部 `status === "sealed"`、`resolution === "done"`、物理文件权限严格为 **`0444` 只读**，`sealed.artifacts` 落盘存在率 `100%`（`bad_done = []`, `missing_artifacts = []`）。
5. `workspace/tasks/active/**`：唯一活跃任务 `20261231_v108_release_and_verify`（`status = "pending_review"`, `lease = null`, `handoff.to = "pm-checker,cr-domain-v2"`），`workspace/locks` 与 `workspace/quarantine` 均为空。

---

## 二、版本单一真源、旧档兼容性与冻结边界核验

1. **全仓版本单一真源（`1.0.8`）**：
   - 5 份 `package.json`（`package.json`、`packages/content-schema/package.json`、`packages/engine/package.json`、`apps/cli-runner/package.json`、`apps/mobile-web/package.json`）均为 `"1.0.8"`；
   - `packages/engine/src/save.ts`：`ENGINE_VERSION === '1.0.8'`，3 处引擎版本单测断言同步对齐；
   - 生产产物 `apps/mobile-web/dist-pwa/assets/index-BTn-Gjf-.js` 与 `apps/mobile-web/dist-cap/assets/index-BTn-Gjf-.js` 均实测命中 **`"1.0.8"` × 2**（`__APP_VERSION__` 与 `ENGINE_VERSION`）、**`"1.0.7"` × 0**、`ZodError` × 0。
2. **`SaveEnvelope v1` 100% 向后兼容（`v0.1.2 ~ v1.0.7`）**：
   - `CURRENT_SAVE_SCHEMA_VERSION === 1`、4 槽物理存储键 `['auto', 'slot_1', 'slot_2', 'slot_3']` 及 `WXM1` 存档码契约零破坏；`CombatGrowthSettlement.potGain` 为纯内存态结算返回值，零侵入持久化结构。
3. **冻结基线零漂移**：
   - `git diff` 核实 `content/**`、`pnpm-lock.yaml`、`packages/content-schema/{src,tests}`、`apps/cli-runner/{src,tests}` 全部严格 **`0` diff**；
   - 回归夹具 `anping-demo.bundle.json` 哈希保持 `9a356704a90a3ed8...` 字节冻结。

---

## 三、WSL `Ubuntu-24.04` 独立实跑工程与双包体门禁结果

在 `Ubuntu-24.04`（`scripts/wsl-pnpm.sh`）独立全量复跑并通过（总退出码 `0`）：

| 门禁项 | 独立实测指标与证据 | 结果 |
| :--- | :--- | :-: |
| `-r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| `lint` | `eslint .` 0 errors、0 warnings | PASS |
| `test`（`pnpm -r test`） | **`45/45` 测试文件、`261/261` 用例全绿**（`content-schema` `5/30`、`engine` `19/132` 含 `v108-active-pot-incentive.test.ts` `4/4`、`cli-runner` `3/7`、`mobile-web` `18/92` 含 `v108-prominent-wuxia-guide.test.tsx` `3/3`） | PASS |
| `content:balance-check` | **`[BALANCE-GATE-OK]`**：44 节点 / 59 NPC / 49 武学 / 82 物品，`514` 场对决 `draws=0 (0.00%)`、`anomalies=0`，识字 `0->180` 总学费 `180,700` 两 | PASS |
| `check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `154` 份文件，`0` 违规 | PASS |
| `check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单 + `95` 份源码/内容文件，`0` 违规 | PASS |
| `check:pwa-artifacts --all` + Python SHA-256 逐字节复算 | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 184,294 B < 184,320 B`**（`index-BTn-Gjf-.js = 180,175 B` + `index-CV_5ryib.css = 4,119 B`，距 `180 KiB` 硬红线余量 `+26 B`；GNU `gzip -9 = 183,209 B`，余量 `+1,111 B`）、`world_gzip9 = 104,735 B <= 262,144 B`（`wuxia-world.03c907aa8279.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |

---

## 四、视觉实拍、编码卫生与孤儿进程核查

1. **6 张 `360×780 @ 2x` 真机实拍图逐张目检 PASS**：
   - `v108-1..3.png`：探索底栏 `休整` 旁 `[指南]` 醒目不挤，6 卡 17 条武侠口诀排版清爽、公式与引擎真源一致；
   - `v108-4..6.png`：战斗界面 `[我]`/`[敌]` 双阵营卡（`18px` 大号气血与百分比、`10px` 三色粗血条、`6px` 内力条、独立行高对比 `停手 2合 · 无法出招` / `气血危急` / `内伤(满N)` 药丸）主次鲜明，`13px` 紧凑柔色战报零孤字折行、全视口零横溢。
2. **范围与编码卫生**：全量变更/新增文件（含 `CHANGELOG.md`、`v108-acceptance-report.md`、`cr-domain-v108-release.md` 与本报告共 `57` 份文件）均严格位于授权作用域内（`out_of_scope = []`），100% 满足 **UTF-8 无 BOM + LF（`
`）+ `0` Emoji**。
3. **进程洁净度**：Windows 宿主与 WSL `Ubuntu-24.04` 残留孤儿进程（`wuxia-mud / vite / playwright / chromium`）实测均为 **`0`**。

---

## 五、签收裁决

准予封存 Wave 3（达成 **`56/56 Sealed 0444`**）、洁净提交、快进合入 `main`、打标 `v1.0.8` 并推送部署至 GitHub Pages。
