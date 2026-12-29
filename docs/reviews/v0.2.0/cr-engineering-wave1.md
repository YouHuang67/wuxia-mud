# v0.2.0 Wave 1 独立工程与架构审查报告（CR Engineering — Wave 1）

- **审查对象**：`/ws` 任务 `20261229_v020_schema_engine_cli`（分支 `feat/v0.2.0-plain-ux-and-anping-town`）
- **审查员**：`cr-engineering`（`Gemini Carbon (High)`）
- **责任作者**：`engine-v020-dev`
- **最终结论**：**Round 2 `SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 0`）**

---

## 一、一手门禁与边界复验记录（Round 2 最终代码态）

1. **`/ws` 与 `--scope` 物理边界**：
   - `git status --porcelain -uall` 实测共 `38` 项变更（`33` 个源码/单测文件 + `workspace/` 状态 + 双审查报告），**`OUT_OF_SCOPE = []`**，`0` 处越界触碰 `package.json`、`content/**` 或 `apps/mobile-web/**`；`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`。
2. **编码、类型、确定性与白话纯度卫生**：
   - 全量变更源码/测试文件实扫：`BOM = 0`、`CRLF = 0`、`Emoji = 0`、类型绕过 = `0`；
   - `packages/engine/src/**` 实扫：`Date.now / Math.random / performance.now = 0`、具体内容包节点/NPC/物品硬编码 ID = `0`；
   - `packages/engine/src/**` 与 `apps/cli-runner/src/**` 宽口径旧黑话扫描（含 `打坐冲关/蓄力冲关/潜能凝气/潜能研习/演武练功/激发槽位/卸下主槽/束脩/不增年岁/周天运转/周天结算/暂存箱/批量行动/正气`）：**`0` 命中**。
3. **WSL 全链路门禁独立实跑（`task-2615`）**：
   - `content:lint`：PASS（`[anping-demo] nodes=3, npcs=2, skills=8, items=6, dialogues=2, hash=9a356704a90a…`）
   - `typecheck`（`content-schema` / `engine` / `cli-runner` / `mobile-web` 4 包）：PASS
   - `lint`（前 3 包 `src` + `tests`）：PASS（`0` errors）
   - `test`：**`89/89` PASS**（`content-schema 14/14`、`engine 69/69`、`cli-runner 6/6`）
   - `@wuxia/engine test:coverage`：**`Lines = 87.07%`（`>= 85%`）**，`Funcs = 99.48%`，`Branches = 75.84%`
   - `check:cleanroom`：PASS（`95` files，`0` violations）
   - `check:zero-graphics`：PASS（`5` manifests + `61` files，`0` violations）
   - `play:cli --commands "look,map,status,配招,quit" --seed 42`：PASS（exit `0`）

---

## 二、核心架构契约核验通过项

1. **多目标编译器与路径防穿越**（[cli.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts)）：`bundles.yaml` 缺省无缝回退 `anping-demo`、白名单 `balance_overrides`、`resolveSafeOutputPath` 路径穿越拦截与 `writeBundleAtomic` 临时文件 `fsync + rename` 原子落盘全部到位。
2. **`SaveEnvelope v1` SHA-256 校验序与 5 面自愈**（[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)）：`ENGINE_VERSION = '0.2.0'`；`deserializeSaveEnvelope` 保持原始载荷 SHA-256 先验后转，新可选字段向后兼容；`reconcileStateWithRegistry` 完整覆盖失效节点、说话人迁离当前房间时的 `activeDialogue` 清理、失效战斗/闭关/武学/装备/背包/临时存放。
3. **自动配招与自动战斗 5 条红线**（[auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)）：临时 `fpPlusOverride` 不污染 `state.player.fpPlus`、`preSpar.fpPlus` 复原、多段绝招 `fp_cost + hits * fpPlus` 保底预算、持械无对应兵刃武学盲区提醒、`resolvePerceivedNpcRealm` 零偷看隐藏属性、决斗 `< 30%` 血无内软暂停且绝不自动吃药/逃跑/越权斩杀，全部验证成立。
4. **挂机解耦、O(1) 实时计岁、三分支驻颜与境界迷雾**（[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts)、[formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts)、[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)）：`360/120/24` 速率（银两不乘 `M_idle`）、`RESOLVE_IDLE` 唯一 `6048s/岁` 进位、`computeApparentAge` 完整三分支连续曲线、`selectNextStepHint` 纯数据驱动 BFS、`resolvePerceivedNpcRealm` 平民 `realmGap >= 2` 护卫 + 卸兵刃眼界保底 + `perceivedRealmIndex: null` 零真值泄漏 + 仅决斗挂 400ms `confirmSpec` 全部成立。

---

## 三、Round 1 检出问题闭环复核（Round 2 全部解决）

1. **`[W1-E1-01]` / `[V020-W1-D1-01]`（原 `P1`）— 已闭环 PASS**
   - **修复核验**：[cultivation.ts#L50-L77,#L204-L227](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L50-L77) 抽出纯函数 `computeLearnTuitionCost`，判据统一为 `learned?.tuitionPaidLevel === undefined || currentLevel > learned.tuitionPaidLevel`，未习得 `level = 0` 且 `gold = 0` 时在写入 `state.player.skills` 前干净拒学（零脏状态写入），扣费后记录 `tuitionPaidLevel = learned.level`；[v020-auto-shop-age-reconcile.test.ts#L641-L702](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L641-L702) 已补齐 `gold = 0` 拒学与 `0 -> 1 -> 2` 单级单扣单测。
2. **`[W1-E1-02]`（原 `P1`）— 已闭环 PASS**
   - **修复核验**：[schemas.ts#L1898-L1956](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L1898-L1956) L2a `npc.shop` 段已强制校验 `buy/both` 库存非空、`pawn` 禁填 `stock`、禁止上架 `key_item: true`、以及 `sellable` 商品 `(entry.price ?? stockItem.price) >= Math.max(1, Math.floor(stockItem.price * pawnRate))` 防套利约束；[content-schema.test.ts#L710-L734](file:///D:/projects/wuxia-mud/packages/content-schema/tests/content-schema.test.ts#L710-L734) 4 项负例单测全部通过。
3. **`[W1-E1-03]` & `[V020-W1-D1-02..03]`（原 `P2`）— 已闭环 PASS**
   - **修复核验**：残余“潜能研习/研习”提示已全量替换为“潜能速练/速练”（扫描 `0` 残余）；[queries.ts#L451-L465](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L451-L465) `selectNpcTextSheet.teachableSkills` 已同步校验经验门槛与当级应付学费并给出直白 `disabledReason`；`selectJournalTextList` 已结传闻前缀 `【已结】` 与 `isItemPawnable` 闲置副本典当计数均已验证通过。
