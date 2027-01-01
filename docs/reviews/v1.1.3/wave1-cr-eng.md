# `v1.1.3` Wave 1 独立工程架构、序列化、PRNG、公共导出与等价瘦身代码级交叉审查报告（Engine & Budget CR）

- **审查员**：`v113-cr-eng`（独立工程、序列化、PRNG 与包体红线审查员，严格只读产品源码/YAML/测试）
- **审查对象**：分支 `feat/v1.1.3-combat-settlement-and-proficiency`（基于 `main @ a0724cd`，未提交/未推送）全部 `17` 份引擎源码变动 + `2` 份测试变动（`19 files changed, 574 insertions(+), 560 deletions(-)` + 新增 `v113` 回归测试）及 `dist-pwa` / `dist-cap` 产物
- **对照基线**：冻结规格 [v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md)（Spec v1.1 `#1079`）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/spec-cr-eng.md)（`#1083`）、Wave 1 交接清单（`#1093`）
- **签字决定**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 1. 一手独立核验与全量门禁复测汇总

本审查员逐行通读了 `git diff -U8 main` 覆盖的全部 `17` 个 `packages/engine/src/*.ts` 文件、`v104` 唯一夹具校准行及新增 `1,735` 行 [v113-combat-settlement-and-proficiency.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v113-combat-settlement-and-proficiency.test.ts)，并在 `Ubuntu-24.04`（WSL, Node `v22.22.3`）独立重跑全量只读门禁、公共导出差异扫描、产物溯源与边界探针脚本，一手实测如下：

| 核验项 | 实测命令 / 探针 | 一手实测结果 | 判定 |
| :--- | :--- | :--- | :---: |
| **工作区类型检查** | `pnpm -r typecheck` | `4/4` 包全绿（`content-schema` / `engine` / `cli-runner` / `mobile-web`） | **PASS** |
| **代码规范检查** | `pnpm run lint` | `0 errors, 0 warnings` | **PASS** |
| **全仓单测回归** | `pnpm -r test` | **`56/56` 测试文件，`348/348` 用例全绿**（`content-schema 6/32`、`engine 26/194`、`cli-runner 3/7`、`mobile-web 21/115`） | **PASS** |
| **平衡门禁与 PRNG 零漂移** | `pnpm run content:balance-check` | **`786 bouts / 0 draws / 0 anomalies`**（`Gate-M4/M5/M6 PASS`；7 大流派 `medianDPS=375.8` 与各 Boss 胜率/均合与基线比特一致） | **PASS** |
| **包体红线与产物 SRI** | `pnpm run check:pwa-artifacts -- --all` | **`code_gzip9 = 184,106 B <= 184,120 B < 184,320 B`**（`index-C0nG-aZd.js = 179,822 B` + `index-DWJhTlKv.css = 4,284 B`，距硬顶余 **`+214 B`**）；`world_gzip9 = 109,726 B <= 262,144 B`；`sw_sri = 6/6`；`zod_leaks = 0`；`CAP = 5 files (sw_files=0)` | **PASS** |
| **生产包源码溯源** | 直接检索 `index-C0nG-aZd.js` 关键符号 | `totalDamageDealt => 5`、`enemyAttacksEndured => 5`、`fpSpent => 10`、`phantomDodge => 3`、`1.1.2 => 2`（确由当前 Wave 1 源码编译产出，非旧缓存产物） | **PASS** |
| **Cleanroom / 零图形 / 编码卫生** | `check:cleanroom` / `check:zero-graphics` + `19` 引擎文件字节扫描 | Cleanroom `166` 文件 `0` 违规；零图形 `5` 清单 + `96` 文件 `0` 违规；全部 `19` 处修改/新增引擎文件 **UTF-8 无 BOM / LF（0 CR）/ 0 Emoji / 0 UI 禁词** | **PASS** |
| **公共 API 导出兼容性** | `main @ a0724cd` vs 当前 `packages/engine/src/*.ts` 导出全量比对 | **`0` 移除、`0` 变更签名、`+11` 纯增量导出**；`CombatStatusSummary.phantomDodge: boolean` 完整保留；`ENGINE_VERSION === '1.1.2'` 未抢跑 | **PASS** |
| **文件白名单与隔离约束** | `git diff --name-only main` + SHA-256 + `ws doctor` | 仅含 `packages/engine/src`（17 份）、`packages/engine/tests`（1 改 + 1 增）、`workspace/`；`anping-demo.bundle.json` SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`apps/**` / `content/**` / `packages/content-schema/**` / `package.json` / `pnpm-lock.yaml` / `docs/{plans,reviews}/v1.1.4/**` 严格 `0` 改动；`ws doctor: 0 errors, 0 warnings` | **PASS** |
| **独立边界与畸形输入探针** | `verify_wave1_runtime.ts`（WSL `tsx`） | 全 `44` 节点 / `59` NPC 查询 `0` 异常且 `0` `undefined` 泄漏；`SaveEnvelope v1` / `WXM1` 对 `10` 组畸形 `growthTrack` 字段及 `5` 组非法 `schema_version` `100%` 拒载；`phantomDodge` / `computePhysicalDamage` / `formatIdleDurationZh` / `previewPendingIdle` / `computeIdleTick` / `bounty okNotice` 全通过（`errorCount = 0`） | **PASS** |

---

## 2. 双轨核心实现逐行对照审查（对照 Spec v1.1）

### 2.1 轨道 A：`combat.ts` 全 6 处 `c.enemyHp` 写点、记账钩子与结算公式

逐一核查 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts) 中全部 `c.enemyHp` 写入点及伤害/受击/耗内追踪路径（并确认全引擎 `packages/engine/src/*.ts` 当前无反伤机制实现，见 [combat.ts:L2461](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2461)）：

| 编号 | `combat.ts` 精确行号 | 写入路径 | 记账处理与审查结论 |
| :---: | :--- | :--- | :--- |
| **1** | [combat.ts:L1425-L1427](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1425-L1427) | `resolveSingleStrikeCore` 玩家招架余震 | `preHp` 截齐 `c.enemyHp = clampInt(preHp - chipDamage, 0, c.enemyMaxHp)`；仅 `chipDamage > 1` 时调用 `addTrackedDamage(c, Math.min(preHp - c.enemyHp, chipDamage - 1), true)`；`chipDamage === 1` 记 `0`，斩杀防溢出，与 Spec v1.1 §3.1 逐字一致 |
| **2** | [combat.ts:L1465-L1474](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1465-L1474) | `resolveSingleStrikeCore` 玩家普攻/单段/多段直伤 | 先记录 `preHp`，内伤扣减 `enemyMaxHp` 后钳制 `enemyHp`，取 `actualDmg = Math.max(0, preHp - c.enemyHp)` 调用 `addTrackedDamage(c, actualDmg, true)`；多段循环（[combat.ts:L1725](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1725)）在 `c.enemyHp <= 0` 立即 `break`，零溢出伤害 |
| **3** | [combat.ts:L1502](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1502) | `resolveSingleStrikeCore` 敌方吸血回血 | `tryHeal` 仅增血，不调用 `addTrackedDamage`（正确） |
| **4** | [combat.ts:L1785-L1789](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1785-L1789) | `applyActiveMoveUpfrontCosts` 敌方自损 `self_hp_cost_pct` | 扣减 `c.enemyHp -= selfLoss` 后严格不调用 `addTrackedDamage`，霜狼毒手 `血煞燃脉` 自残 `164` 血严格 `+0`（正确） |
| **5** | [combat.ts:L2244-L2248](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2244-L2248) | `advanceRoundBookkeeping` 回合末敌方毒发 DOT | `actualPoison = Math.min(c.enemyHp, enemyPoison)`，扣血后调用 `addTrackedDamage(c, actualPoison, false)`，仅累加 `totalDamageDealt` 不虚增 `directDamageDealt`（正确） |
| **6** | [combat.ts:L2323](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2323) | `startCombatInPlace` 初始化 | 开战赋初值 `enemyHp: cs.hp`，不记伤（正确） |

其余关键轨道 A 工程边界核验结果：
- **`addTrackedDamage` 低值防御**（[combat.ts:L139-L144](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L139-L144)）：采用 `t.totalDamageDealt = Math.max(t.totalDamageDealt ?? 0, t.directDamageDealt) + actualDmg;`，已闭合 `V113-SPEC-ENG-P2-02`，即便读入 `directDamageDealt > totalDamageDealt` 的手工 JSON 也不丢失既有伤害。
- **`enemyFullHp` 分母锁死**：逐一核查全部 6 条战斗出口（[combat.ts:L1048-L1059](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1048-L1059) 覆盖 `spar_win` / `duel_win` 非可杀 / `spar_loss` / `defeat` 饶命与阵亡 / `fled` / `draw`，以及 [combat.ts:L2710-L2719](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2710-L2719) 覆盖 `duel_win` 可杀决断），全部传递 `c.enemyFullHp` 原始满血分母，绝不随敌方内伤削减 `enemyMaxHp` 漂移。
- **`enemyAttacksEndured` 与 `playerActions` 记账**：
  - [combat.ts:L1310-L1313](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1310-L1313) 在 `resolveSingleStrikeCore` 入口仅 `!isP` 递增 `enemyAttacksEndured`，敌方定身跳过与 0 段架势严格 `+0`；结算处 `const endured = t.enemyAttacksEndured ?? 0`（[combat.ts:L245](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L245)）绝不回退 `roundsFought`。
  - [combat.ts:L1918](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1918) 在 0 段架势分支向 `recordPlayerSpecialSkills` 传入 `move.consumes_turn`，免回合 0 段架势（含 `act_guiyuan_ningqi` / `act_xuanying_miyan`）不涨 `playerActions`，正常记 `usedSkills` 与 `fpSpent`。
- **`computeCombatGrowthSettlement` 闭式公式与单调锁**（[combat.ts:L220-L339](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L220-L339)）：
  - `totalDmg` / `dmgRatio` / `overDmgFrac` / `rGate` / `overDmgBonus` / `effEx` / `uEnd` / `sEnd` / `endRScale` / `enduranceFactor` / `winBonus` / `effectiveWinExp` / `penCap` / `glanceCap` / `effCap` 与 Spec v1.1 §3.2 逐项一致，纯闭式 `0` RNG；
  - `mGlance`（[combat.ts:L279](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L279)）去掉外层冗余 `Math.min(1.25, ...)`（因内层 `1 + 0.25 * Math.min(ratio - 1, 1) <= 1.25` 恒成立）、`mPen`（[combat.ts:L294](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L294)）去掉内层冗余 `Math.min(..., 1.5)`（因 `1 + 0.35 * 1.5 = 1.525 > 1.5` 已被外层 `Math.min(1.5, ...)` 严格截断），两处化简在全实数域 `ratio >= 1` 上均 100% 代数等价。

### 2.2 轨道 B：`combat.ts` 武功熟练度闭式公式与 `stats.ts` / `cultivation.ts` 共享上移

- **`hasCrossSectCatchup` 上移 `stats.ts`**（[stats.ts:L52-L66](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L52-L66)）：复用既有 `MASTERY_CATS.includes(cat)`，导出唯一真源。[cultivation.ts:L69-L76](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L69-L76) `catchupFlag` 改调该函数并仍保留在四模式 `prepare*Level()` 内，`Xoshiro128**` 四模式单步 vs 批量 100% 比特等价（经 `v113` Test #11d 实测）。
- **`addForceUseWeight(..., fpSpent)` 统一收口**（[combat.ts:L577-L582](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L577-L582)）：普攻（[combat.ts:L592](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L592)）、单/多/0段绝招（[combat.ts:L612](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L612)）、战中吸气（[combat.ts:L2559](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2559)）三路统一传入真实内力消耗，先守卫 `if (fpSpent <= 0) return;` 再累加 `track.fpSpent` 并保留原有 `usedSkills` 权重对称性。
- **防漏洞与反倒挂闭式项**（[combat.ts:L360-L418](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L360-L418)）：
  - `nbForceUses` 在既有 `candidates` 遍历中零额外循环累加，`fpShare = def.is_basic ? fpUses : Math.floor((fpUses * uses) / Math.max(1, nbForceUses))` 无除零且严格守恒，`Math.min(uses, fpShare)` 锁死单门上限；
  - `isGmSk = enemyRating >= 200 && oldLevel > enemyRating` 同步保护 `mSk`、`uG` 与 `fightGate`；
  - `lScale`（`0.52`）、`uEff`、`fightGate`、`mFight` 与统一 `cap`（同时截断 `baseGain` 与 `hasCrossSectCatchup` `+35%`）均与 Spec v1.1 §3.3 逐字一致；四道既有硬门槛（`255`、`required_basic`、`ExpGate`、单战最多 `+1` 级）与连磋 `0.75x` 保持原位。

### 2.3 序列化与旧档兼容（`state-types.ts` + `save.ts`）

- [state-types.ts:L64-L75](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L64-L75)：仅在 `CombatGrowthTracker` 新增 3 个可选字段 `totalDamageDealt?` / `enemyAttacksEndured?` / `fpSpent?`；`createEmptyCombatGrowthTracker()`（[combat.ts:L122-L132](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L122-L132)）保持省略。
- [save.ts:L322-L330](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L322-L330)：`isValidActiveCombat` 精准校验 `isOpt(gt['totalDamageDealt'], isNonNegNum)`、`isOpt(gt['enemyAttacksEndured'], isNonNegInt)`、`isOpt(gt['fpSpent'], isNonNegNum)`；经独立探针实测，对 `null` / 负数 / 字符串 / 浮点 `enemyAttacksEndured` 在 `SaveEnvelope v1` 与 `WXM1` 双通道均 `100%` 返回 `INVALID_ENVELOPE`。
- [save.ts:L482-L490](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L482-L490)：`encodeSaveCode` 对 `ac.growthTrack` 做浅拷贝 `const gt = { ...ac.growthTrack }` 并删除值为 `0` / `undefined` 的 3 个新字段，既保证非战斗态 `0 B` 增量与战中零值省略，又不污染调用方入参；回导后按 `?? 0` 还原，绝不回退 `roundsFought`。

---

## 3. Batch 1..4 跨 17 文件纯等价瘦身（`OPT-113-01..07c`）逐文件审计

本审查员逐行比对了全部 17 个被修改引擎文件的每一处瘦身改动，特别排查公共导出、文案字符、边界空值、类型收窄与 PRNG 风险，全部确认严格等价且 **0 回归**：

| 文件 | 瘦身改动内容 | 等价性与风险排查结论 |
| :--- | :--- | :--- |
| [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts) | `OPT-113-01/02/04/06/07a`：导出 `computeActualSelfHpCost`；`roundsFought += 1` 单点上提至 `handleEnemyTurnInPlace` 入口（[L2016](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2016)）；`summarizeCombatStatuses` 保留 `phantomDodge: phantomEvaBonus > 0`（[L690](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L690)）；`stunKey` 模板字面量泛型；`joinBeatSpansWithNewlines` 改 `flatMap`；`tickCooldowns` 改 `for..in`；`fmtTargetHp` / `fmtMeta` / `fpTag` / `runMultiHitLoop` `pre` 前缀 / `resolveCombatSwitchSkillInPlace` 复用 `okCombat` | 经核对 `executeActiveMoveInPlace` 全仓仅 2 处调用（`L2041` 敌方、`L2501` 玩家），敌方全路径此前均必增 `roundsFought` 且中途无读取，上提 100% 等价；`for..in undefined` 为 0 迭代安全；多段战报保留了玩家 `余震 -${dmg}` vs 敌方 `余震-${dmg}` 逐字符一致；`CombatStatusSummary.phantomDodge` 完整保留并经单测与生产包验真 |
| [formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts) | 新增 `computeMaxFpPlus`；3 处安全整数 `clampInt`（`computeFullHp` / `computeFullFp` / `computeFaceLevel`） | 严格未触碰不等价的 `computePhysicalDamage`（[L172](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L172)），探针复验负/小数 `attackerFpPlus` 行为 100% 一致 |
| [cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts) | 复用 `hasCrossSectCatchup` / `findLivingStaticRoomNpc` / `hasInventoryItem` / `isUnaffiliatedSect`；导出 `stripTrailingPunctuation` 与 `getLiteracyHintInfo` | 严格未触碰 `computeMeditateBreakthroughSec`（[L749](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L749)）；`getLiteracyHintInfo` 纯只读 0 RNG，文案逐字一致 |
| [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts) & [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts) | 新增 `hasCrossSectCatchup` / `isUnaffiliatedSect` / `isParryWeaponMatched`；直调 `reg.getBasicSkillForSlot(slot, weaponType)`；复用 `computeMaxFpPlus` / `computeActualSelfHpCost` | 已核实 [registry.ts:L141-L149](file:///D:/projects/wuxia-mud/packages/content-schema/src/registry.ts#L141-L149) 原生判断 `slot === 'weapon' ? (weaponType ? ... : undefined) : basicSkillsByKey.get(slot)`，传参完全等价；`isParryWeaponMatched` 逻辑与原表达式恒等 |
| [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts) | `OPT-113-03`：`!isNonNegInt(version) \|\| version < 1`、`Number.isFinite`、`Number.isInteger`、`rng.every(Number.isInteger)`、`.split(' ')`、`reconcileStateWithRegistry` 复用 `isUnaffiliatedSect` 与 `const p` | `Number.isFinite` / `Number.isInteger` 均不做隐式类型转换且忽略 `.every` 额外参数，严格等价；未采用反向增胖的 `optKeys` |
| [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts) | `OPT-113-07b`：`dis` / `opt` / `mkConfirm`；复用 `computeMaxFpPlus` / `isOnlyPoisonStatus` / `isUnaffiliatedSect` / `getLiteracyHintInfo` / `unpackPairs`；`selectNextStepHint` 模板合并与 `foundMartial` 标志 | 逐一审计全部 `13` 处 `opt(...)` 调用点（`requiredBasicLevel` 因其可为 `0` 已被正确留在 `opt` 之外），其余字段全为真值可选字符串/对象/非空数组；全 `44` 节点 & `59` NPC 运行探针确认 `0` `undefined` 泄漏；两处提示模板与旧版逐字符 100% 相同 |
| [effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts) | 新增 `hasInventoryItem` / `isOnlyPoisonStatus`；`keyCollectibles.some` 合并去重；`sim` 解构；直调 `readStatValue`；`energyMax` 合并 `fp`/`mp` 上界；`??=` 初始化 `cooldowns` / `completedEndings` | 全部代数/布尔逻辑严格等价（注：[L609](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L609) `mp` 与 `food` 两个 `else if` 写在同一行，仅属极微格式细节，lint/tsc 全绿，无功能影响） |
| [bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts) & [forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts) & [state-utils.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts) & [conditions.ts](file:///D:/projects/wuxia-mud/packages/engine/src/conditions.ts) | 抽提 `okNotice`（默认 `kind = 'emphasis'`、`SYSTEM_NOTICE` 事件）与 `findLivingStaticRoomNpc`；`const p` 缓存；`lastIdx = FORGE_PREFIXES.length - 1` | 逐一核对 `bounty.ts` 3 处与 `forge.ts` 4 处返回：`abandonBountyInPlace` 与 `resolveReforgeInPlace('keep_old')` 均显式传 `'plain'` 与原 `createNoticeBlock` 默认值 100% 一致，事件数组与 `recentLogs` 写入完全等价 |
| [clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts) | `formatIdleDurationZh` 单行模板；`sanitizeCarry` `map`；`computeIdleTick` 三元循环；`previewPendingIdle` / `resolveWallIdleInPlace` 简化 `Number.isFinite` | `sec >= 60` 时 `d/h/m` 至少其一 `> 0`，13 组边界时长实测逐字等价；`60 × 1s` vs `1 × 60s` 实测 `0` 舍入漂移 |
| [batch.ts](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts) & [engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts) & [formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts) | 复用 `stripTrailingPunctuation` / `computeMaxFpPlus`；`batch.ts` `const p` 缓存；`formatter.ts` 条件展开 `disabledReason` / `confirmSpec` | 100% 语义等价，0 文案与行为漂移 |

---

## 4. 非阻断工程备忘（P0=0, P1=0, P2=0）

1. **Wave 3 包体余量跟踪**：当前 `code_gzip9 = 184,106 B` 距目标线 `184,120 B` 余 `+14 B`、距红线 `184,320 B` 余 `+214 B`。Wave 3 将 `ENGINE_VERSION` 及 `package.json` 由 `'1.1.2'` 升至 `'1.1.3'` 属等长单字符替换，预计对 `gzip9` 影响约 `0 ~ +3 B`，稳居 `<= 184,120 B`，届时 Wave 3 CR 将再行实测锁死。
2. **表 3-1 基准经验口径核对**：[v113-combat-settlement-and-proficiency.test.ts:L1052-L1068](file:///D:/projects/wuxia-mud/packages/engine/tests/v113-combat-settlement-and-proficiency.test.ts#L1052-L1068) 同时硬断言了战前 `exp = 939,600`（`+24,603 / +11,071`）与截图战后 `exp = 960,000`（`+24,859 / +11,187`），且 3 档悟性全部 `21/21` 格武功进度与 Spec 表 3-1 逐整数吻合；唯一既有测试校准仅 [v104-combat-growth-and-skill-clarity.test.ts:L289](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L289)（`700 -> 680`），0 断言削弱。
3. **源码纯度复核**：全仓无任何未授权改动；Batch 5 反向增胖的 `OPT-113-07d (+44 B)` 已按铁律干净回退。

---

## 5. 签字决定

- **最终签字**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**
- `v1.1.3` Wave 1 引擎实现、序列化兼容性、PRNG 零漂移、公共导出完整性、全 17 文件等价瘦身与 **`code_gzip9 = 184,106 B <= 184,120 B < 184,320 B`** 硬门禁已全部通过独立代码级工程审查，批准合流进入 Wave 1 结项与 Wave 3 发布准备。
