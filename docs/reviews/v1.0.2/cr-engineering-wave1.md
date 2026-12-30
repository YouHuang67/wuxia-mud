# v1.0.2 Wave 1 独立工程交叉审查报告（Engine 实时挂机预览 / 学武与提示单一真源 / 新手 +50 实战经验破冰）

- **审查员**：`cr-engineering`（`Gemini Carbon (High)`）
- **审查轮次**：Wave 1 Round 1
- **关联 `/ws` 任务**：`20261230_v102_engine_content_hint_exp`（`rev=3`，`engine-v102-dev -> cr-domain,cr-engineering`）
- **审查分支与基线**：`feat/v1.0.2-ux-first-principles`（基于 `main` `38ab6b2` / `v1.0.1`）
- **审查结论**：**`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 2`）**

---

## 1. 一手独立核验清单与门禁结果

本轮审查未采信任何二手口头摘要，全部由审查员在 WSL（`Ubuntu-24.04`）与源码树中独立重跑并逐行核对：

1. **范围、冻结契约与 `/ws` 卫生**：
   - `git status --short` 变更严格收敛于 Wave 1 授权 `scope`：
     - `packages/engine/src/protocol-types.ts`
     - `packages/engine/src/clock.ts`
     - `packages/engine/src/queries.ts`
     - `packages/engine/tests/v102-live-idle-hint-exp.test.ts`
     - `content/packs/anping_town/dialogues.yaml`
     - 编译产物 `packages/content-schema/dist/wuxia-world.bundle.json`
   - 冻结区零改动：`content/core/*`（`floor(lv^3 / 10)` 原作公式未改）、`content/packs/anping_demo/*`（`anping-demo.bundle.json` `sha256=9a356704a90a3ed8988cb0eeeb31a0579fde4d2521ef63366c52f83e7340320b` 位级一致）、`apps/mobile-web/{src,tests}`、`package.json`、`pnpm-lock.yaml` 均为 `0 diff`。
   - `35/35` 个已封板（`0444`）`/ws` 任务零触碰；`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`，`ws.py board --check` 输出 `BOARD.md is in sync.`。
   - 字节级卫生：全部新增与修改文件 `0 UTF-8 BOM`、`0 CRLF`、`0 Emoji`、`0 TypeScript any`。
2. **全量门禁与下游回归验证**：
   - `pnpm content:lint` & `pnpm content:build`：**PASS**（`anping-demo` `hash=9a356704a90a…`；`wuxia-world` `nodes=44, npcs=59, skills=49, items=82, dialogues=59, sha256=30af1b7aafee0153970c26d61059a9094e1997d565dfa9c3a53f7cdc71c62d21`）。
   - `pnpm content:balance-check`：**PASS**（`[BALANCE-GATE-OK]`，`514` 场对战 `0` 平局 `0` 异常，七流派 vs 楚寒江中位 DPS 偏差 `-11.8% ~ +13.9%`）。
   - `pnpm -r typecheck`（4/4 包）+ `pnpm lint` + `pnpm -r lint`：**PASS**（`0` 错误）。
   - 全工作区单元测试：**PASS**（`@wuxia/content-schema` `30/30` + `@wuxia/engine` `105/105`［含新增 `v102-live-idle-hint-exp.test.ts` `9/9`］+ `@wuxia/mobile-web` `64/64` + `@wuxia/cli-runner` `7/7`，合计 **`206/206` 全绿**）。
   - 下游 PWA 构建与产物预算提前核验（`build:pwa` + `check-pwa-artifacts.mjs --pwa`）：**PASS**（`code_gzip9 = 183,523 B < 184,320 B`；`world_gzip9 = 104,735 B <= 262,144 B`；`sw_sri = 6/6 sha256 verified`；`zod_leaks = 0`）。
   - `pnpm check:cleanroom`（141 文件 `0` 违规）& `pnpm check:zero-graphics`（5 清单 + 94 文件 `0` 违规）：**PASS**。

---

## 2. 核心架构与确定性专项审计

### 2.1 `evaluateTeachableSkill` 与 `learnSkillInPlace` 单一真源一致性
- 逐分支比对 `packages/engine/src/queries.ts`（`evaluateTeachableSkill`）与 `packages/engine/src/cultivation.ts`（`learnSkillInPlace`）：
  1. `!skillDef` -> `blockedBy: 'condition'`
  2. `teachEntry.condition` 未满足（基于注入 `liveOverrides` 后的 `effectiveState` 求值）-> `blockedBy: 'condition'`
  3. `currentLevel >= teachEntry.max_level` 或 `>= globalMaxLevel` -> `blockedBy: 'max_level'`
  4. 新学武功数达 `max_learned_skills` -> `blockedBy: 'max_learned_skills'`
  5. `effPotential < 1` -> `blockedBy: 'potential'`
  6. 非知识类武学（`slot_category !== 'knowledge'`）且 `effExp < computeExpGateForSkillLevel(currentLevel)` -> `blockedBy: 'exp'`（读书识字等 `knowledge` 类保持免实战经验门槛）
  7. `tuitionGoldCost > 0 && effGold < tuitionGoldCost` -> `blockedBy: 'gold'`
- **结论**：6 类阻塞判定顺序、边界条件及错误文案与 `learnSkillInPlace` 1:1 严格对齐；`applyLiveResourceOverrides` 对负数、`NaN`、`Infinity` 与浮点数均做了 `Number.isFinite` + `Math.max(0, Math.floor(...))` 防护，且无覆盖变化时零对象克隆、零状态变异。

### 2.2 `selectNextStepHint` 假阳性根除与纯数据驱动引导
- 修复前：`selectNextStepHint` 仅凭 `potential >= 20` 且同房存在存活师父即硬报 `可学武升级`，导致玩家被 `floor(lv^3 / 10)` 实战经验门槛卡住时出现主屏提示与师父抽屉灰置自相矛盾。
- 修复后：`selectNextStepHint` 与 `selectNpcTextSheet` 共用 `evaluateTeachableSkill(effectiveState, ts, reg)`：
  - 仅当同房师父**至少存在 1 门 `canLearn === true`** 的武学时，才提示 `点「师父」可学武升级`；
  - 当同房全部可授武学均不可学且存在 `blockedBy === 'exp'` 时：优先检索同房安全的已解锁增经验对话（如 `basic_sword >= 5` 时引导找周教头请教「清风剑法」领剑招与实战经验），否则通过 4 跳可达 BFS 动态汇总附近义工/杂活与平级除恶去处及自动增长说明；
  - 当仅因银两不足（`gold`）、已达上限（`max_level`）或门派条件不符（`condition`，如站在他派师父旁）阻塞时，`minExpReq === null`，绝不误报“实战经验不足”。

### 2.3 `previewPendingIdle` 只读实时预览与存档兼容性
- `packages/engine/src/clock.ts` 新增纯函数 `previewPendingIdle(state, reg, nowWallClockMs, options)`，直接复用 `resolveWallIdleInPlace` 同一底层 `computeIdleTick`，完整保留战斗中暂停（`activeCombat !== null`）、墙钟回拨保护（`safeNowMs < maxSeenWallMs` 或 `safeNowMs <= safeLastMs`）、8 小时封顶（`28,800s`）与小数余数进位（`carry`）语义。
- 不修改 `GameState`、`SaveEnvelope v1` 或 `WXM1` 任何字段，旧档 `100%` 无损兼容。

### 2.4 周教头新手 `+50 实战经验` 破冰闭环
- `content/packs/anping_town/dialogues.yaml` 中 `claim_starter_gear` 由 `anping_starter_gear_claimed` 旗标严格保证一次性幂等发放；新增 `{ type: add_stat, key: exp, delta: 50 }` 与 52 字白话规则提示后，新开局玩家领完木牌与青钢剑即可从 `basic_sword` 0 级顺滑连升至 8 级（跨过 lv7 `34` 经验门槛，并在 lv5 自然解锁周教头 `claim_qingfeng_sword` 再得 `+50` 经验升至 10 级），彻底消除“开局 7 级即撞 0 经验死墙”的新手挫败，同时保持全盘 44 节点数值平衡门禁 `100%` 通过。

---

## 3. 问题分级清单（`P0 = 0, P1 = 0, P2 = 2`）

### `[V102-W1-E2-01]`（`P2` · Wave 2 交接护栏）`@wuxia/engine` 新增逻辑使当前 `dist-pwa` 代码包 Gzip 余量收窄至 `797 B`，Wave 2 裁剪冗余 UI 后须回落至安全水位
- **责任范围**：Wave 2 前端实现者（`apps/mobile-web`）
- **一手依据**：Wave 1 合入 `@wuxia/engine` 后实测 `build:pwa` + `check-pwa-artifacts.mjs --pwa`，`code_gzip9 = 183,523 B`（上限 `184,320 B`，余量 `797 B`，较 `v1.0.1` 的 `181,397 B` 增加 `2,126 B`）。
- **Wave 2 验收护栏**：Wave 2 按 `2A` 奥卡姆剃刀方案从 `PureTextOverlaySheet.tsx` 移除 7 项极客开关、50 境界目录墙、重复近期日志、存档页重复版本卡、`CyclingTextControl` 及压缩 3 卡玩法指南时，须确保彻底删除无用死代码（而非仅 CSS 隐藏），使 Wave 2 完工后的 `code_gzip9` 净值回落至 `<= 182,000 B`（保留 `>= 2.3 KiB` 安全余量）。

### `[V102-W1-E2-02]`（`P2` · Wave 2 交接护栏）`NpcTextVM.blockedByExpMinReq` 在“部分武学可学、部分武学卡经验”时的抽屉顶部提示条件
- **责任范围**：Wave 2 前端实现者（`apps/mobile-web/src/components/PureTextQuickDrawer.tsx`）
- **一手依据**：`packages/engine/src/queries.ts#L708-L720` 中，只要师父名下任意一门武学 `blockedBy === 'exp'`，`blockedByExpMinReq` 即为非空最小需求值（即使同一师父仍有另一门 `0` 级基础武学 `canLearn === true`）。
- **Wave 2 验收护栏**：Wave 2 在师父抽屉顶部渲染“实战经验不足，下一级需 X（可通过义工/除恶/自动增长获取）”横幅时，应判断 `!npcSheet.teachableSkills.some((s) => s.canLearn) && npcSheet.blockedByExpMinReq !== null`（全部可授武学均不可学且卡在经验门槛时高亮顶部破局指引；若仍有其他可学武学，单行灰置按钮自身的 `实战经验需 ≥ X` 已足够清晰，避免误导玩家以为当前完全无法学武）。

---

## 4. 签字结论

- **Wave 1 Round 1 工程审查结论（`cr-engineering`，`rev=3`）**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 2` 项 Wave 2 交接护栏，不阻塞 Wave 1 合入与进入 Wave 2）。

---

## 5. Wave 1 Round 2 增量工程复核记录（`cr-engineering-v2`，`rev=5`）

- **复核审查员**：`cr-engineering-v2`
- **复核对象**：`/ws` 任务 `20261230_v102_engine_content_hint_exp`（`rev=5`，增量修复 `[V102-W1-D1-01]`、`[V102-W1-D2-01]`、`[V102-W1-D2-02]` 及第 6 组回归单测）
- **Round 2 工程复核结论**：**`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 2`［维持既有 Wave 2 前端交接护栏 `[V102-W1-E2-01]` / `[V102-W1-E2-02]`］）**

### 5.1 Round 2 增量代码安全性、终止性与性能专项审计

1. **`hasMarkCooldownEffect(effects, depth = 0)`（`packages/engine/src/queries.ts#L1833-L1845`）**：
   - **终止性与递归安全**：显式设置硬性深度上限 `if (!effects || depth > 4) return false;`（最多 5 层栈帧，与 `extractGuaranteedExpGain`、`hasRiskyOrCostlyEffect` 保持同一有界递归契约），即便面对非标准嵌套 `random_branch` 也绝无死循环或栈溢出风险。
   - **类型与空值安全**：入参类型 `readonly EffectExpr[] | undefined` 与 `DialogueChoiceDef['effects']` 严格对齐；首行 `!effects` 拦截空值后，通过判别联合 `eff.type === 'random_branch'` 安全收窄访问 `eff.branches`。
   - **性能评估**：在 `findNearbyExpSources()`（`queries.ts#L1919`）中前置作短路门控，使全图 59 段对话中不含 `mark_cooldown` 的 54+ 段一次性对话直接跳过后续 `hasRiskyOrCostlyEffect`、`extractGuaranteedExpGain` 与 `isChoreEnableConditionEligible` 求值，较 Round 1 开销更低；动词映射（`义工 -> 做义工`、`打工 -> 打工`、`抄 -> 代抄书卷`、其余 -> `做杂活`）纯数据驱动、零硬编码 ID。
2. **`isChoreEnableConditionEligible(state, cond, reg)` 递归展开 `{ all: [...] }`（`packages/engine/src/queries.ts#L1847-L1864`）**：
   - **终止性与递归安全**：`ContentRegistry` 中的 `ConditionExpr` 均经 JSON 反序列化与 `assertValidContentBundle`（`z.object({ all: z.array(ConditionExprSchema).min(1) }).strict()`）校验为严格有穷无环语法树（实际内容树深 `<= 3`）；函数首行在 `evaluateCondition(state, cond, reg) === true` 时一趟直接返回 `'ready'`，仅对未满足的合取式 `{ all: [...] }` 逐子句向下规约，遇首个 `'blocked'` 子句立即短路返回 `'blocked'`，零死循环、零重复全树遍历。
   - **语义与空值安全**：`!cond` 先行排除 `null | undefined`，确保后续 `'type' in cond` 与 `'all' in cond` 绝不触发空值 `in` 运算符异常；对 `{ any: [...] }`、`{ not: ... }` 及未达标原子条件（如顾先生 `skill_literacy < 5`）严格落入 `'blocked'`，仅当全部非冷却前提均已满足且至少存在一项 `cooldown_ready` 冷却中时返回 `'cooldown'`。
3. **敌对筛选收紧（`packages/engine/src/queries.ts#L1934-L1943`）**：
   - 收紧为 `npc.alignment === 'evil' && npc.killable !== false && !npc.is_boss && (npc.combat_stats.exp_reward ?? 0) > 0 && resolvePerceivedNpcRealm(state.player, npc, reg).threatLevel === 'normal'`。
   - 所有字段均与 `NpcDef` 强类型定义严格匹配（`exp_reward` 使用 `?? 0` 兜底可选字段），且廉价布尔判断全部置于 `resolvePerceivedNpcRealm` 之前短路求值，兼顾领域准确性与零性能退化。
4. **第 6 组回归单测核验（`packages/engine/tests/v102-live-idle-hint-exp.test.ts#L454-L644`）**：
   - 完整覆盖安平武馆（王阿婆冷却 + 陈捕头可领赏时引导钓叟老沈打工、双冷却回落王阿婆做义工、绝不输出“找陈捕头做杂活”）、顾先生与构造 `all:[skill_literacy>=5, cooldown_ready]` 就绪/冷却/未达标三态、六大门派（`hanmei_garden` 持寒梅玉简 + 中立守碑雪豹、`yuntai_courtyard` 已胜玄微真人）零误标，以及 `evil normal` / `is_boss=true` / `killable=false` / `neutral` / `righteous` 五态敌对排除矩阵。

### 5.2 WSL 独立全量门禁与包体 / 范围 / 卫生核验结果

全部门禁在 WSL（`Ubuntu-24.04`，Node `v22.22.3`，`pnpm@10.34.10`）下一手实跑通过（退出码均为 `0`）：

- `wsl-pnpm.sh -r typecheck`：**PASS**（`content-schema`、`engine`、`cli-runner`、`mobile-web` 4/4 `tsc --noEmit` 零错误）。
- `wsl-pnpm.sh -r lint` & `wsl-pnpm.sh lint`：**PASS**（4/4 子包及根工作区 `eslint .` 零错误、零警告）。
- `wsl-pnpm.sh -r test`：**PASS**（全仓 **`33 files / 207 tests` 全绿**：`@wuxia/content-schema` `5 files / 30 passed` + `@wuxia/engine` `14 files / 106 passed`［含 `v102-live-idle-hint-exp.test.ts` `6/6`］+ `@wuxia/cli-runner` `3 files / 7 passed` + `@wuxia/mobile-web` `11 files / 64 passed`）。
- `wsl-pnpm.sh content:balance-check`：**PASS**（`[BALANCE-GATE-OK] Gate-M4 / Gate-M5 / Gate-M6 all passed! bouts=514, draws=0 (0.00%), anomalies=0`）。
- `wsl-pnpm.sh check:cleanroom` & `check:zero-graphics`：**PASS**（`141` 文件零版权污染，`5` 清单 + `94` 文件零图形字段/资源泄漏）。
- `wsl-pnpm.sh build:pwa` + `node scripts/check-pwa-artifacts.mjs --pwa`：**PASS**（`[PWA-ARTIFACTS-OK] code_gzip9 = 183,644 B < 184,320 B`［Round 2 增量仅 `+121 B` gzip-9，距 `180 KiB` 硬上限余量 `676 B`，继续由 `[V102-W1-E2-01]` 护栏约束 Wave 2 瘦身回落至 `<= 182,000 B`］；`world_gzip9 = 104,735 B <= 262,144 B`；`sw_sri = 6/6 sha256 verified`；`zod_leaks = 0`）。
- **范围、冻结区、字节卫生与 `/ws` 健康度**：
  - `git status -sb` 严格收敛于 Wave 1 授权范围；冻结区 `content/core/*`、`content/packs/anping_demo/*`（`anping-demo.bundle.json` `content_hash = 9a356704a90a3ed8988cb0eeeb31a0579fde4d2521ef63366c52f83e7340320b`）、`apps/mobile-web/{src,tests}`、`package.json`、`pnpm-lock.yaml` 均为 `0 diff`。
  - 全部 Wave 1 改动源码、测试、内容与审查报告经字节级校验均为 **UTF-8 无 BOM + LF + 0 Emoji + 0 TypeScript `any`**。
  - `ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`；`ws.py board --check` 输出 `BOARD.md is in sync.`。

### 5.3 Round 2 最终签字

- **Wave 1 Round 2 工程最终结论**：**`SIGN-OFF: PASS`**（准予封板 Wave 1 并推进 Wave 2）。
