# `v1.1.0`（内测代号 `v1.0.11`）Wave 1 独立工程架构 / PRNG 等价性 / 门禁 / 包体 CR 报告

- **审查角色**：`cr-engineering-v2`（独立工程架构、PRNG 确定性、热循环算法复杂度、状态机、包体预算与全量门禁审查）
- **审查分支**：`feat/v1.0.11-ui-combat-learn-fixes`（基线 `main @ 81bcfd6969d53bf70f02616427308c8e4d99b8c2`，`v1.0.10`）
- **对应 `/ws` 任务**：`20270101_v1011_engine_batch_and_combat_fixes`（`status=pending_review`）
- **审查结论**：**`SIGN-OFF: PASS`**（阻塞项 `P0 = 0`、`P1 = 0`，一般缺陷 `P2 = 0`）

---

## 一、核心工程架构与代码逐行审查结论

### 1. 按级外提热循环、零分配 PRNG 比特等价性与 `1_500_000` 保险丝（`prng.ts` / `cultivation.ts` / `batch.ts`）
- **零分配 PRNG 比特等价（`packages/engine/src/prng.ts:43-85`）**：
  - `nextUint32InPlace` 原地推进 4 元组 `[s0, s1, s2, s3]`，`nextUint32` 直接复用 `nextUint32InPlace` 包装不可变副本，`nextIntInPlace` 边界 `bound <= 1 || !Number.isFinite(bound)` 返回 `0` 与 `nextInt` 完全一致，实现零堆对象分配且 **100% 比特级确定性等价**。
- **按级外提热循环不变量核验（`packages/engine/src/cultivation.ts:78-199`）**：
  - 逐行审计 `runSkillHotLoopInPlace`：同级内 `derived.int`、`derived.luck`、经验门槛 `floor(lv^3 / 10)`、对应基本功等级门槛、演练 `requiredMaxFp`、`per_level` 学费标记均严格取决于整数 `learned.level`（同级内进度累加不改变任何派生属性）；`per_tick` 学费通过 `Math.floor(state.player.gold / perTickGold)` 精确截断本级可跑步数，潜能通过 `Math.min(tickBudget, state.player.potential)` 精确截断；
  - 同级内 `computeSkillProgressTimeSec(oldProgress, progress - oldProgress, oldLevel, levelSec)` 对线性分子求和与逐 tick 浮点累加具备伸缩一致性（`cultivationTimeFracSec` 误差 `<= 1s`），且每升 1 级立即更新 `learned.level`、触发 `0 -> 1` `autoEquipNewSkillIfSlotEmpty`、推进虚拟时钟并回到外层重跑 `checkStop`（饱食/气血安全阈值）与下一级 `prepareLevel()`（重算 `derivePlayerStats` 与新等级经验/基本功/内力门槛）；
  - `MAX_STUDY_TICKS` 与 `MAX_BATCH_TICKS` 统一放宽至 `1_500_000`（`BatchPlan.maxSteps` 可选默认满额），覆盖极端 `int = 10` 下 `0 -> 255` 全程约 `1.01M` ticks，同时彻底杜绝死循环；`practice 0 -> 255` 实测 `< 20ms`。
- **引擎直出 `STUDY_MANUAL` `mode` 与防静默停机（`cultivation.ts:1185-1222`, `batch.ts:382-386, 412, 497-498`）**：
  - `STUDY_MANUAL` 支持 `mode?: 'one_step' | 'until_stop'`（未传 `mode` 时 100% 保持原 `maxSteps ?? 1` 行为；传 `mode` 时默认 `1_500_000` 步），完整保留首次无门派自悟自立 `sect_xiaoyao` 前缀文案与单条 `recentLogs`；
  - `batch.ts` 与 `studyManualCommandInPlace` 在 `until_stop`（或未突破的 `one_step`）触及 `effectiveMaxSteps` 时统一输出 `BATCH_CAP_NOTICE = '已达单次操作上限，可再点继续'`，彻底根治静默假报完成。
- **打坐修内解析循环解除 `50,000` 虚拟 tick 截断（`batch.ts:448-506`）**：
  - 当未显式传入小于 `MAX_BATCH_TICKS` 的 `maxSteps` 时，`unlimitedVirtualTicks = true`，外层按真实 `+1 maxfp` 突破迭代（`realIters < MAX_BATCH_TICKS`），将 `applyFullHpGrowth` 与 `accumulateCultivationTime(totalDeltaSec)` 合并到循环尾一次性结算，`fullFp = 4550 / 8560` 均在 `< 5ms` 内一次修满且与逐次突破数值严格一致。
- **`stepBatch` 与 `createBatchStepper` Tree-Shaking 解耦（`batch.ts:324-368`）**：
  - `stepBatch` 内独立闭环 `walk_path`，使前端仅引用 `stepBatch` 时 Rollup 可在生产包中完整摇树剔除未使用的 `createBatchStepper`，有效反哺前端包体。

### 2. 战斗状态机精度与 Wave 2 支撑接口审查（`combat.ts` / `auto.ts` / `queries.ts`）
- **`P1-06` 加力脱离 4 档防错显 `加力0`（`packages/engine/src/queries.ts:864-876`）**：
  - `0 < currentValue <= safeMax` 且不在 `uniqueSteps` 时，在 `i >= 1` 的非零档中替换距离最小的一项，严格保证 `options[0].value === 0` 且 `options.length <= 4`。
- **`P1-07` 首合敌先手状态与冷却回合数精确化（`packages/engine/src/combat.ts:1949, 1983, 1988, 2499`）**：
  - `startCombatInPlace` 首合敌先手传入 `isFirstStrike = true`，敌方冷却不额外 `+1`、状态采用 `'player_free_turn'` 时序（不加 `extraRound`），修复首合敌先手战报 `3合` vs 实际/顶栏 `4合` 偏差。
- **`P1-08` 敌方自损气血入战报（`combat.ts:1215-1219, 1975-1980`）**：
  - `computeActualSelfHpCost` 统一敌我自损下限 `min(max(0, curHp - 1), floor(fullHp * pct))`，敌方扣血后写入 `敌自损气血 ${enemySelfLoss}`，覆盖 `0 / 1 / 多段` 全部绝招分支。
- **`P1-09` 战中服药尾注动态对账（`combat.ts:2945-2960`）**：
  - 按 `outcome.recoveryNotes` 实际前缀分别拼接 `现血 hp/maxhp（，满fullHp）` 与/或 `现内 fp/maxfp`，纯解毒丹不附无关血内后缀。
- **`P1-10` 自动战斗重内伤危急停机对齐 `fullHp`（`packages/engine/src/auto.ts:354, 371`）**：
  - `hpRatio = Math.min(p.hp / Math.max(1, p.maxhp), p.hp / Math.max(1, d.fullHp))` 且危急阈值收口为 `hpRatio <= 0.3`，与战斗顶栏 `<= 30% fullHp` 危急红标严格一致。
- **`P1-11` 多段全招架文案与 Wave 2 接口（`combat.ts:2104-2113`, `queries.ts:461-464, 1513-1518, 1708`）**：
  - 敌方多段绝招 `landedCount === 0 && parryCount > 0` 输出 `└ 【你】招架卸力 X/Y 招，仍受余震：气血 -Z` 并补内伤 `，满${fullHp}`；
  - `selectRestMenuPreview` 支持 `liveOverrides` 无副作用推导实时 `fullFp` 与 `idleRates`；
  - `NpcShopBuyItemVM.canBuyFive` 同时校验 `stackable`、`gold >= unitPrice * 5` 与 `canFitInInventory(state, itemDef, 5, reg)`；
  - `resolveCombatEffectivePlayerProfile` 已从 `@wuxia/engine` 根入口导出。

### 3. 纯等价结构去重与存档兼容核验（`formulas.ts` / `stats.ts` / `save.ts` / `queries.ts`）
- `computeFullMp = computeFullFp`、`computeInhaleOutcome`、`isActiveSectForce`、`findBfsFirstStep` 单队列合并、以及 `save.ts` `CORE_STATE_*` 表驱动校验均逐行核对与原逻辑 100% 等价；
- `SaveEnvelope v1`（`CURRENT_SAVE_SCHEMA_VERSION = 1`）与 `WXM1` 编解码契约 **0 结构变更**。

---

## 二、独立实跑全量 WSL 门禁与范围/字节卫生核验

全部检查均由 `cr-engineering-v2` 独立执行脚本实跑取证（总退出码 `0`）：

| 序号 | 检查 / 门禁项 | 实测指标与结果 | 结论 |
| :-: | --- | --- | :-: |
| 1 | 波次文件白名单 | 仅修改 `packages/engine/src/**`（12 文件）与新增 `packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts`；`apps/**`、`content/**`、`packages/content-schema/**`、`package.json`、`pnpm-lock.yaml`、`CHANGELOG.md` 严格 **`0` diff**；`anping-demo.bundle.json` SHA-256 保持 `BBE50409...6038CB6` | PASS |
| 2 | `typecheck` & `lint` | 4/4 包 `tsc --noEmit` 0 errors；全仓 ESLint 0 errors, 0 warnings | PASS |
| 3 | `-r test` | **`48 / 48` 文件，`279 / 279` 用例全绿**（`content-schema` 5/30、`engine` 22/150 含新增 `v1011` 11/11 与 `v1010` 术语禁词守卫 2/2、`cli-runner` 3/7、`mobile-web` 18/92） | PASS |
| 4 | `content:balance-check` | **`610 / 610` 场全绿**（`draws = 0`、`anomalies = 0`、`[BALANCE-GATE-OK]`） | PASS |
| 5 | `check:cleanroom` & `check:zero-graphics` | `[CLEANROOM-OK]` 158 文件 0 违规；`[ZERO-GRAPHICS-OK]` 5 manifest + 96 源码/内容文件 0 违规 | PASS |
| 6 | `build:pwa` / `build:cap` & `check:pwa-artifacts -- --all` | **`code_gzip9 = 184,166 B < 184,320 B`**（余量 **`+154 B`**，较 `v1.0.10` 仅 `+4 B`，且已为 Wave 2 删除 `gameStore.studyManualBatch` 预留 `~300 B` 净减空间）；**`world_gzip9 = 104,902 B <= 262,144 B`**；**`sw_sri = 6/6`**（0 mismatch）；**`zod_leaks = 0`**；`[CAP-ARTIFACTS-OK]` `sw_files = 0` | PASS |
| 7 | `/ws` & 字节/禁词卫生 | `ws.py doctor` `0 errors, 0 warnings`；`BOARD.md` 同步；全量受检文件 `bom=0 / crlf=0 / emoji=0 / ts_any=0 / src_banned_terms=0` | PASS |

---

## 三、最终签字

**`SIGN-OFF: PASS`**

Wave 1 引擎修复在算法复杂度、PRNG 确定性、战斗状态机严密性与包体控制（仅 `+4 B` gzip）上均达到高水准，Wave 2 所需支撑接口全部齐备，准予封存 Wave 1 并立即推进 Wave 2 前端 UI 稳态、战斗对称视觉与自动化「连续切磋」实现。
