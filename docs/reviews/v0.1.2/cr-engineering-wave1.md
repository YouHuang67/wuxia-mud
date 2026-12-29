# `v0.1.2` Wave 1（`20261229_v012_engine_and_content`）独立工程、确定性、存档兼容与全量门禁复跑审查报告（Round 1 & Round 2 终审）

- **审查员**：`cr-engineering`（`Gemini Carbon (High)`）
- **关联 `/ws` 任务**：`20261229_v012_engine_and_content`（门禁汇总单：`20261229_v012_cr_gate`）
- **审查基准**：[MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md)、[cr-fidelity-prune.md](file:///D:/projects/wuxia-mud/docs/reviews/master-blueprint/cr-fidelity-prune.md) 及 `#358 / #359 / #364` 用户拍板指令（挂机不限制时长 `offline_cap_sec: 0`、保留 7 支纯武侠流派与八卦男/花间女传统门规、回归英雄坛 `0` 潜能打坐与演武练功、裁撤切磋喂招）。
- **审查结论**：**`SIGN-OFF: PASS`（`P0 = 0`, `P1 = 0`, `P2 = 0`）**。全部 Wave 1 构建/类型/Lint/单测/覆盖率/CLI 冒烟/洁净室/零图形门禁经独立一手复跑 100% 绿灯通过；`SaveEnvelope v1` 旧档兼容、引擎零系统时钟确定性、单次 `cloneState` 紧循环性能与 `r = 49` 十年跨度整数防溢出探针全部一次通过。

---

## 一、独立全量门禁一手复跑结果（WSL `Ubuntu-24.04`）

通过 `./scripts/wsl-pnpm.sh`（`set -euo pipefail` 严格保留真实退出码）对全部门禁执行独立复跑，全部 `exit 0`：

| 门禁命令 | 一手实测输出摘要 | 结果 |
|---|---|---|
| `content:lint` & `content:build` | `[CONTENT-LINT-OK] Validated packs=[anping_demo] (nodes=3, npcs=2, skills=8, items=6, dialogues=2)`<br/>`[CONTENT-BUILD-OK] sha256=85ff1c8edfa232dd46bb6dc0726b66dd0770ef0e4081a4240831ea9504bfbe4c` | **PASS** |
| `@wuxia/content-schema` `typecheck` / `lint` / `test` | `tsc --noEmit` `0` 错；`eslint` `0` 错；`vitest` `1/1` 文件 **`12/12` 用例通过** | **PASS** |
| `@wuxia/engine` `typecheck` / `lint` / `test:coverage` | `tsc --noEmit` `0` 错；`eslint` `0` 错；`vitest` `8/8` 文件 **`55/55` 用例通过**；v8 覆盖率：**`Lines = 86.40%`（`>= 85%` 达标）**、`Stmts = 86.40%`、`Funcs = 99.41%`、`Branch = 75.63%`（其中 `clock.ts` `97.39%`、`combat.ts` `91.14%`、`formulas.ts` `99.53%`、`parser.ts` `100%`、`save.ts` `86.57%`） | **PASS** |
| `@wuxia/cli-runner` `typecheck` / `lint` / `test` | `tsc --noEmit` `0` 错；`eslint` `0` 错；`vitest` `2/2` 文件 **`5/5` 用例通过**（含 8 步固定种子金回放双跑 `finalStateJson / wxm1Code / transcriptHash` 100% 一致） | **PASS** |
| `play:cli` 非交互冒烟 | `--non-interactive --seed 20261229 --commands 'look,status,调息,quit'` 完整渲染西街景物、人物志（`经验 0 / 潜能 100 / 银两 100`）与 `调息`（`AUTO_RECOVER` 满态早退提示），正常退出 | **PASS** |
| `check:cleanroom` & `check:zero-graphics` | `[CLEANROOM-OK] Scanned 91 file(s), 0 violations.`<br/>`[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 60 source/content file(s), 0 violations.` | **PASS** |
| 宿主机/WSL 孤儿进程核查 | `pgrep -af 'vitest\|vite\|chrome-headless'` 空集 -> **`NO_ORPHAN_PROCESSES`** | **PASS** |

---

## 二、硬核工程、安全边界与性能探针逐项核验

### 1. `SaveEnvelope v1` 向后兼容与 `WXM1` 安全契约 `[PASS]`
- **版本与静默字段保护**：[save.ts#L13](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L13) `ENGINE_VERSION` 已同步更新为 `'0.1.2'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 零升版；`REQUIRED_SKILL_SLOTS`（`#L201`，含 `'magic'`）、`REQUIRED_PLAYER_NUMERIC_FIELDS`（`#L213`，含 `'mp' / 'maxmp' / 'mpPlus' / 'food' / 'water'`）及 `isValidOfflineSession`（`#L240`）100% 完好保留。
- **`preSpar` 可选守卫与深拷贝**：[save.ts#L285-L299](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L285-L299) 对 `activeCombat.preSpar` 执行严格可选有限非负数值校验（缺省 `undefined` 原生放行旧战中存档）；[state-utils.ts#L64-L66](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts#L64-L66) `cloneState` 已深拷贝 `preSpar: { ...state.activeCombat.preSpar }`，杜绝跨步引用污染。
- **独立 `tsx` 旧档探针实测**：
  1. 构造 `engine_version: '0.1.0'` 且带非空 `offlineSession: { kind: 'meditate_fp', startedAtUnixMs }` 的旧 `SaveEnvelope` JSON：经 `deserializeSaveEnvelope` -> `resolveLegacyOfflineSessionSec` -> `step(RESOLVE_IDLE)` 后，`nextState.offlineSession` 显式幂等清零为 `null`（[clock.ts#L331](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L331)），潜能/经验/银两准确到账且绝不二次重复折算；
  2. 构造无 `preSpar` 字段的 `v0.1.0` 切磋战中旧档：反序列化、`COMBAT_FLEE` 收手退战与 `WXM1` 编码/解码往返 100% 无报错。

### 2. 引擎确定性、单拷贝批处理性能与十年无上限整数精度 `[PASS]`
- **100% 纯确定性零系统时钟**：Python 扫描 `packages/engine/src/**` 全部源码确认 **`0` 处 `Date.now()` 调用、`0` 处 `Math.random()` 调用、`0` 处 `performance.now()` 调用**（仅 `prng.ts` 注释声明不使用 `Math.random`），亦无任何已裁撤的 `grantSparMastery` 代码残留。
- **单拷贝 `stepBatch` 紧循环与解析打坐等价性实测**：
  - [batch.ts#L420-L615](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L420-L615) 在 `stepBatch` 入口仅执行 `1` 次 `cloneState(state)`，原地紧循环并遵循 `AUD-03` 至多写 `1` 条 `recentLogs`；
  - 独立 `tsx` 探针非空打坐实测（`maxfp = 40, fp = 15, maxhp = fullHp = 110`）：对 `n = 2, 10, 12` 分别对比 `stepBatch(meditate_fp, maxSteps: n)` 与连续 `n` 次 `step(MEDITATE_FP)`，`executedSteps`、`maxfp`、`fp`、`fullHp`、`maxhp`、`virtualTimeSec` 与 `cultivationTimeFracSec` **逐项完全一致**；
  - 热 JIT 性能实测：连续 `1,927` 步 `learn`（`0 -> 40` 级）仅耗时 **`4.96 ms`（`< 5 ms`）**；`33,190` 步预算 `meditate_fp`（`0 -> 1,420 maxfp` 解析步进）仅耗时 **`6.64 ms`（约 `0.20 ms / 千步`）**。
- **不限时长持续周天（`offline_cap_sec: 0`）与极值防溢出实测**：
  - [balance.yaml#L65](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L65) `offline_cap_sec: 0`、[schemas.ts#L1019](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts) `.min(0)`、[clock.ts#L19,#L205,#L228](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L19) `MAX_SAFE_IDLE_SEC = 315_360_000`（10 年护栏，且 `capSec === 0` 时 `reachedCap = false` 不误报封顶文案）；
  - 独立 `tsx` 极值探针在满境 `r = 49`（`返璞归真`，`potPerHour = 7,169`）下实测：`1 年`（`31,536,000s` -> `+62,800,440` 潜）与 `10 年`（`315,360,000s` -> `+628,004,400` 潜，`accPot ≈ 2.26e12 << Number.MAX_SAFE_INTEGER`）全部满足 `Number.isSafeInteger === true`，`100 年` 平滑钳制于 `MAX_SAFE_IDLE_SEC`；`3,600 × 1s` 连续微步进与 `1 × 3,600s` 单次结算的 `[deltaPot, deltaExp, deltaGold, nextCarry]` 误差严格为 **`0`**；`maxRates` 逐项整数 `Math.min` 封顶（`ZHOUTIAN-CR-01B`）与 `!is_basic && specialLevel > 0` 心法退化守卫（`ZHOUTIAN-CR-02`）全部精确生效。

### 3. Scope 隔离、Tree-shaking 导出清理与代码卫生 `[PASS]`
- **Scope 与 Git 边界**：当前分支 `feat/v0.1.2-hero-ux-and-idle` 未执行任何 `git commit` / `git push`；5 份 `package.json` `0` 改动；`apps/mobile-web/` 除此前已封存的 `20261229_v012_check_update_btn` 5 份文件外 **`0` 越界触碰**；既有 **`21/21` 已封存 `0444` `/ws` 任务 `100%` 只读完好（`writable = []`）**。
- **Tree-shaking 导出清理**：旧 `validateOfflineStart` 与 `resolveOfflineSession` 已从 `clock.ts`（进而从 `packages/engine/src/index.ts` barrel export）彻底移除，确保 Wave 2 Rollup 打包零死代码滞留。
- **编码与类型卫生**：扫描 Wave 1 全部 `59` 份源码/配置/测试文件，实测 **`0 BOM`、`0 CRLF`、`0 Emoji`、`0 any`、`0 @ts-ignore / @ts-expect-error`**。

---

## 三、Round 1 小结与协同复核（`#365 / #366`）

- Round 1 工程面（确定性、单拷贝批处理性能、`SaveEnvelope v1` 向后兼容、十年无上限安全护栏与 Scope/代码卫生）未检出独立工程阻塞（`P0 = 0, P1 = 0, P2 = 0`）；同时协同 `@cr-domain`（`#365`：`W1-D1-01` 低根骨/初学 `maxfp < 5` 打坐冲关蓄气钳制死循环、`W1-D1-02` 内伤且 `maxfp === 0` 调息拒因引导文案）在 `#366` 补充了 [effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts) 负向 `delta <= 0` 的 `upper` 钳制下限对齐要求。

---

## 四、CR Round 2 复核与终审签收（对照 `#368`）

`@engine-v012-dev` 在 `#368` 提交针对 `W1-D1-01`、`W1-D1-02` 与 `#366` 的修复及新增单测后，经一手源码逐行核对与 WSL 全量门禁独立重跑，全部闭环通过：

### 1. Round 2 修复代码逐项核对 `[2/2 CLOSED]`
1. **`W1-D1-01` + `#366`（`maxfp < 5` 冲关蓄气缓冲地板与 `effects.ts` 负向钳制对齐）`[CLOSED]`**：
   - [stats.ts#L409-L418](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L409-L418)：`syncPlayerDerivedCaps` 引入 `breakthroughMult = Math.max(2, reg.balance.cultivation.meditate_breakthrough_multiplier)`、`fpBreakthroughFloor = derived.fullFp > 0 ? 10 : 0`（及对称 `mpBreakthroughFloor = derived.fullMp > 0 ? 10 : 0`），将 `p.fp` 上界修正为 `Math.max(fpBreakthroughFloor, p.maxfp * breakthroughMult, p.maxfp)`。既确保 `fullFp > 0` 且 `maxfp < 5` 时单步 `MEDITATE_FP`、`createBatchStepper(one_step)` 与连续 `stepBatch(single)` 蓄积的 `[1..9]` 丹田真气不被 `step()` 尾部 `syncPlayerDerivedCaps` 误抹零，又严守无内功心法（`fullFp === 0`）时 `p.fp === 0`。
   - [effects.ts#L561-L565](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L561-L565)（及 `#L581-L585` `mp` 对称位）：引入 `fpFloor = d.fullFp > 0 ? 10 : 0`，正向 `delta > 0` 维持 `upper = Math.max(p.fp, p.maxfp)`（严守 `AUD-14`，杜绝饮水/回内道具越过 `maxfp` 借缓冲冲顶），负向 `delta <= 0` 对齐 `Math.max(fpFloor, p.maxfp * 2, p.maxfp)`，消除跨路径隐式截断。
   - [cultivation-clock-replay.test.ts#L276-L386](file:///D:/projects/wuxia-mud/packages/engine/tests/cultivation-clock-replay.test.ts#L276-L386)：新增单测矩阵覆盖 `bon = 10..18`、`forceLv = 1..5`、`startMaxFp = 0..2` 的单步 `MEDITATE_FP`、`createBatchStepper`、连续 `stepBatch(single)`、`10 × step === stepBatch(10)` 等价性、`maxfp = 0, fp = 8` 饮水拦截保留 `fp = 8` 以及 `fullFp === 0` 归零守卫。
2. **`W1-D1-02`（内伤且 `maxfp === 0` 时的 `AUTO_RECOVER` 拒因与休整预览引导对齐）`[CLOSED]`**：
   - [cultivation.ts#L1168-L1178](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L1168-L1178) 与 [queries.ts#L991-L1000](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L991-L1000)：当 `hasActiveSectForce && p.maxfp === 0 && p.maxhp < fullHp`（内伤阻塞打坐）时，`autoRecoverInPlace` Boundary 5 拒因与 `selectRestMenuPreview` 禁用提示均准确引导服【金创药】/赴客栈宿歇治愈内伤或使用【潜能凝气】筑基，消除与 `MEDITATE_FP` 内伤拦截的自相矛盾；单测覆盖见 [cultivation-clock-replay.test.ts#L245-L255](file:///D:/projects/wuxia-mud/packages/engine/tests/cultivation-clock-replay.test.ts#L245-L255)。

### 2. Round 2 全量 WSL 门禁独立重跑实测

| 门禁项 | Round 2 一手复跑结果 | 状态 |
|---|---|---|
| `@wuxia/content-schema` `typecheck` / `lint` / `test` | `tsc --noEmit` `0` 错；`eslint` `0` 错；`vitest` `1/1` 文件 **`12/12` 用例通过** | **PASS** |
| `@wuxia/engine` `typecheck` / `lint` / `test:coverage` | `tsc --noEmit` `0` 错；`eslint` `0` 错；`vitest` `8/8` 文件 **`56/56` 用例通过**（较 Round 1 新增 `W1-D1-01` 回归测试）；v8 覆盖率：**`Lines = 86.65%`（`>= 85%` 达标）**、`Stmts = 86.65%`、`Funcs = 99.41%`、`Branch = 76.32%`（`stats.ts` `85.10%`、`effects.ts` `83.02%`、`queries.ts` `87.73%`、`clock.ts` `97.39%`） | **PASS** |
| `@wuxia/cli-runner` `typecheck` / `lint` / `test` | `tsc --noEmit` `0` 错；`eslint` `0` 错；`vitest` `2/2` 文件 **`5/5` 用例通过** | **PASS** |
| `check:cleanroom` & `check:zero-graphics` | `[CLEANROOM-OK] Scanned 91 file(s), 0 violations.`<br/>`[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 60 source/content file(s), 0 violations.` | **PASS** |
| 编码卫生、Scope 隔离与孤儿进程 | 全量改动文件 `0 BOM / 0 CRLF / 0 Emoji`；`packages/engine/src/**` `0 Date.now / 0 Math.random / 0 any / 0 @ts-ignore`；`apps/mobile-web/` 除已封存 `20261229_v012_check_update_btn` 外 `0` 触碰；`21/21` 已封存 `0444` `/ws` 任务完好；`NO_ORPHAN_PROCESSES` | **PASS** |

---

## 五、终审签收

- **签收状态**：**`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 0`）**，Round 1 协同项与 Round 2 修复及回归单测全部复核通过，准予封存 Wave 1（`20261229_v012_engine_and_content`）并推进 Wave 2（`20261229_v012_web_ux_idle_help`）。
