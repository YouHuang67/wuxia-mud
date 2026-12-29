# `20261229_blueprint_hero_fidelity_prune` 联合独立审查报告

- **审查对象**：[MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md)（实测 `46,674 B`、`247` 行、`UTF-8 无 BOM / LF / 0 Emoji`）
- **定锚依据**：用户最高优先级第一性原理（`#349`）——「基础数值总体框架贴近英雄坛说，只是补充了挂机以及游戏性友好设计，以及奥卡姆剃刀原则的交互和 UI」
- **分工写入协议**：本报告由 `@cr-domain` 先写入 §一（领域本源、数值闭环与奥卡姆交互审查），随后由 `@cr-engineering` 追加 §二（工程、协议与包体审查）并联合签收，避免同文件并发覆盖。

---

## 一、领域本源、数值闭环与奥卡姆剃刀审查（`@cr-domain` · `Gemini Neon XHigh`）

- **审查判定**：**`SIGN-OFF: PASS`**（`P0=0, P1=0, P2=0`，零修订返工项）
- **只读边界核实**：本轮 `0` 业务源码改动、`0` 已封存 `0444` 任务触碰、`0` Git 写操作。

### 1.1 一手源码与《英雄坛说》本源逐项核验（`6/6` 达标）

| 审查维度 | 一手核验坐标与方法 | 核验结论 |
|---|---|---|
| **1. 三层架构与第一性原理定锚** | 逐段比对 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) §2.1–§2.3 与 `#349` 用户原话 | **PASS**：清晰收敛为「第一层：英雄坛基础数值总体框架」→「第二层：仅补充持续周天挂机 + 游戏性友好设计」→「第三层：奥卡姆剃刀交互与纯文字 UI」，无脱离原版骨架的冗余机制。 |
| **2. `0` 潜能 `[演武练功]` / `[打坐冲关]` 回归本源** | 一手核对原版 [094 - Scene_Practice.rb#L121-L214](file:///D:/projects/wuxia-mud/refs/RMXP-Hero/Script/094%20-%20Scene_Practice.rb#L121-L214)、[092 - Scene_FP.rb#L130-L160](file:///D:/projects/wuxia-mud/refs/RMXP-Hero/Script/092%20-%20Scene_FP.rb#L130-L160) 与现网 [cultivation.ts#L263-L395](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L263-L395) | **PASS**：原版练功与打坐严格 `0` 潜能；`MASTER-BLUEPRINT.md` 彻底撤销 `1 潜换 1.5x` 演武变形，仅删 `cultivation.ts` 食水守卫而保留无内伤/兵器/基本功/经验墙/内力上限经典约束；`MEDITATE_FP` 安全无伤 `0` 潜冲关、险地/带伤应急 `[潜能凝气]`、回内 `refill` 永免潜能，零 `pot === 0` 死锁。 |
| **3. 裁撤切磋喂招与通用潜能经济自洽** | 全文正则扫查 `grantSparMastery`、`spar_cd`、`切磋喂招`、`P_spar`、`1.5x`、`1 潜` | **PASS**：全部命中（`L41/L131/L139/L164-L166/L193/L209/L241`）均属显式作废/禁止或减法说明，无任何残留正向条款；切磋回归纯粹无损试招 + `preSpar` 全 4 出口精确满复，彻底消除同人宏刷与冷却复杂度；基本功、门派内功心法、《读书识字》及应急 `[潜能研习]`/`[潜能凝气]` 仍对通用「潜能」形成强劲刚性需求，原版经济循环完整闭合。 |
| **4. 持续周天 6 档真值与 `2时15分` 摘要复算** | PowerShell 独立重算 `28/36/20`、`M_force`、`M_int`、`M_idle <= 2.15`、银两隔离及包体差额 | **PASS**：全 6 档 `1h/8h` 产出（`29/37/20` 至 `2,097/2,697/140`）、手动/挂机优势（`7.1x ~ 16.2x`）与新手 `Lv5` 归元 `2时15分` 回流值（`潜能 +74 · 经验 +96 · 银两 +45两`）零误差；包体减法 `153,584 - (2,180..2,810) + (1,360..1,820) = 152,134 ~ 153,224 B`（`148.6 ~ 149.6 KiB < 153,600 B`，余量 `376 ~ 1,466 B`）算术精确。 |
| **5. 4 项用户拍板卡与内部交叉锚点一致性** | 自动化扫描全 `42/42` `file:///#L` 锚点并人工复核 §3.1、§4.1、§5 引用关系 | **PASS**：`42/42` 链接与行号 `MISS=0, BAD=0`；拍板卡由 5 项精简为 4 项开关，§4.1 已同步对齐 `拍板项 #3` 并联动 [naming.yaml#L14-L15](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L14-L15)/[#L26-L27](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L26-L27) 及 [cr-round1-regressions.test.tsx#L566-L578](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L566-L578)；§3.1 显式声明已封存 `0444` [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md) 中旧条款由本总纲校准裁撤。 |
| **6. 洁净室版权、UI 文案与文件卫生** | 自动化检测编码、Emoji、第三方武侠 IP 词表与玩家可见短钮文案 | **PASS**：`UTF-8 无 BOM / LF / 0 Emoji`；`0` 侵权 IP 词、`0` 玩家面公式黑话；按钮严格 `<= 4` 字（`一键调息 / 打坐冲关 / 潜能凝气 / 演武练功 / 潜能研习 / 一键学满`），`切磋` 副标简洁为 `无损试招`，`360×780 @ 21px` 零截断风险。 |

### 1.2 施工期非阻塞实施备忘（不构成修订阻塞）

- **`v0.1.2` `[演武练功]` 批处理步数上限提醒**：回归经典 `0` 潜能 `PRACTICE_SKILL` 后，中后期招式（如 `Lv 80 -> 100`）按 `(lv+1)^2` 推演需上万次单步 tick。施工 Wave 1/2 落地 `skills` 页 `[演武练功]` 的 `一键学满` 时，建议在 [batch.ts](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts) 中令 `kind: 'practice'` 同步享有高步数上限（如 `maxSteps: 20_000`，与 `STUDY_POT_SKILL` 一致）或单拷贝紧循环加速，确保玩家点击 `一键学满` 不会在未撞 `basicLv / exp / maxfp` 墙前被低步数上限中途截断。

- **`@cr-domain` 终审签字**：**`SIGN-OFF: PASS`**（`P0=0, P1=0, P2=0`，准予交由 `@cr-engineering` 追加 §二 工程复核）。


---

## 二、工程架构、源码兼容冲击面、包体账本与不可变卫生审查（`@cr-engineering` · `Gemini Carbon (High)`）

- **审查判定**：**`SIGN-OFF: PASS`**（`P0=0, P1=0, P2=0`，零修订返工项）
- **联合终审结论**：**`@cr-domain` + `@cr-engineering` 双模型联合签收 `PASS`**。

### 2.1 一手工程、测试兼容与包体核验（`5/5` 达标）

| 审查维度 | 一手源码 / 脚本实核证据 | 核验结论 |
|---|---|---|
| **1. 回归 `0` 潜能 `PRACTICE_SKILL` 与 `MEDITATE_FP` 的现网源码与单测零破坏性** | 对照 [cultivation.ts#L263-L395](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L263-L395)、[cultivation-clock-replay.test.ts#L50-L71](file:///D:/projects/wuxia-mud/packages/engine/tests/cultivation-clock-replay.test.ts#L50-L71)、[conditions-effects-guards.test.ts#L198-L214](file:///D:/projects/wuxia-mud/packages/engine/tests/conditions-effects-guards.test.ts#L198-L214) 与 [cli-golden-replay.test.ts#L119,#L235](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L119) | **PASS**：`practiceSkillInPlace` 仅需移除 `#L301` 食水守卫即可 100% 保持原版 `0` 潜能契约，既有单测无需虚增前置 `potential`；`MEDITATE_FP` 默认 `'breakthrough'` 维持 `0` 潜能单步原子破境，完美兼容 `maxSteps: 2 / 10` 与 CLI `打坐 12`。 |
| **2. 裁撤 `grantSparMasteryInPlace` 后的战斗状态机减负** | 对照 [combat.ts#L675-L700](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L675-L700) 并扫描修订后总纲全 `247` 行 | **PASS**：彻底省去 `combat.ts` ~40 行喂招结算、`spar_cd_<npcId>` 虚拟冷却键与师长惜败分支；`U3` 收敛为纯粹 `ActiveCombatState.preSpar?` 全 4 退战出口精确赋值回写 + 切磋禁药 + `[收手]` 100% 必成，复杂度与套利面双双归零，且全文 `9` 处提及旧喂招/`1.5x` 均位于显式作废与防错读红线（#4）中。 |
| **3. 持续周天状态机（`ZHOUTIAN-CR-01..04`）与 `SaveEnvelope v1` 契约完整性** | 复核总纲 §2.2 ① #1–#4、§3.2、§3.3 与 §4.1 Wave 1/Wave 2 Scope | **PASS**：`SkillDef.idle_rate_bonus`（`0..0.5` + `.strict()` `.refine()`）、[basic-skills.yaml#L147](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml#L147) `0.15`、`!is_basic && specialLevel > 0` 退化守卫、模 `3600` 三元 `carry`、开覆盖页/抽屉前置静默核算（`01A`）、进战三元整数 `combatEntryRates` 封顶延后（`01B`）、零进位免克隆免写 IDB（`03`）、同步 `dispatchCommand` 多页签中止重载（`04`）及 `RESOLVE_IDLE` 显式置 `next.offlineSession = null` 完整无损保留。 |
| **4. `v0.1.2 < 150 KiB`（`153,600 B`）重算字节账本精确度** | WSL Python 精确验算现网基线 `153,584 B` 与删减/新增上下界 | **PASS**：大减法削减 `[-2,810, -2,180] B`（含 WSL GNU `gzip -9 -c` 4 块实测 `-1,570 B` 硬支撑），裁撤 `grantSparMasteryInPlace` 与 `1.5x` 演武改写再省 `100 ~ 140 B` 后新增收窄至 `[+1,360, +1,820] B`；精确落点 **`152,134 ~ 153,224 B`（`148.57 ~ 149.63 KiB < 153,600 B`）**，安全余量扩大至 **`376 ~ 1,466 B`**。 |
| **5. 锚点、编码与 `/ws` `0444` 不可变封存边界** | WSL Python 扫描 `MASTER-BLUEPRINT.md` `42/42` 链接、新引行号（`cultivation.ts#L263-L395`、`tokens.css#L252`、`effects.ts#L508-L514`、`cr-round1-regressions.test.tsx#L566-L578`）及工作树状态 | **PASS**：`42/42` 锚点 `MISS=0, OOB=0`；`MASTER-BLUEPRINT.md` 实测 `0x0D (CR) = 0`、`BOM = False`、`Emoji = 0`；既有 `20/20` 已封存 `0444` 任务与 `PLAN-DRIFT-AUDIT.md` 零改动，业务源码与 Git 零写操作。 |

### 2.2 工程落地补充备忘（与 §1.2 配套，零阻塞）

- **`stepBatch` 单拷贝紧循环优化**：呼应 §1.2，现网 [batch.ts](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts) 的逐帧 `createBatchStepper` 每步执行 `cloneState`；Wave 1 在 `stepBatch`（同步一键批处理入口）内只需在入口执行 **`1` 次 `cloneState(initialState)`**，随后对 `learn / practice / meditate_fp` 在内存工作副本上直接跑原地紧循环（硬上限 `MAX_BATCH_TICKS = 50_000`，`silentLog: true`，出口统一写 `1` 条汇总 `recentLogs`），即可在 **`< 2 ms`、零多余对象分配**下支撑全周期 `0 -> 200` 级 `一键学满 / 一键冲关`。

- **`@cr-engineering` 终审签字**：**`SIGN-OFF: PASS`**（`P0=0, P1=0, P2=0`，双模型联合复核全绿通过）。
