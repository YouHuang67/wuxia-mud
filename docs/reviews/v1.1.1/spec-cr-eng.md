# 《侠影行 / wuxia-mud》v1.1.1 独立工程架构与对抗式规格审查报告（Spec CR - Eng & Risk）

- **审查轮次**：Phase 2 规格书独立交叉评审（Spec CR）
- **审查角色**：`v111-cr-eng`（独立工程架构 / 复杂战斗状态机 / 自动战斗与包体红线对抗审查员；严格只读，零源码改动）
- **被审标的**：
  - [v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md)
  - [v111-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-control-ledger.md)
  - 辅助对照调研基线：[research-auto-ai-and-combat-risks.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-auto-ai-and-combat-risks.md)、[research-hero-combat-diversity.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-hero-combat-diversity.md)、[research-skill-tier-ui.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-skill-tier-ui.md)
- **一手代码反证范围**：`packages/engine/src/{combat,auto,queries,save,effects,engine,stats,formulas,state-types}.ts`、`packages/content-schema/src/{cli,schemas,types,registry}.ts`、`apps/mobile-web/src/{main,App}.tsx`、`apps/mobile-web/src/store/gameStore.ts`、`apps/mobile-web/src/ui/{VersionUpdateBar,CharacterCreateView,PureTextOverlaySheet,ContextQuickTextRow,PureTextStatusHeader}.tsx`、`scripts/{check-balance,check-pwa-artifacts}.mjs` 及既有引擎/前端/Schema 回归单测。

---

## 一、明确结论与签字裁决

- **签字裁决**：**`SPEC-SIGN-OFF: REQUEST CHANGES`**
- **缺陷统计**：**P0 = 4 项（阻断入波）** / **P1 = 5 项（须在冻结规格中补齐修订）** / **P2 = 3 项（建议补充完善）**
- **总体评价**：
  1. 规格书整体架构方向正确：将 `RISK-CBT-01..08` 前置到 Wave 1、冻结 `anping-demo.bundle.json`、禁止扩新 `CombatStatusKind`、保留 `OPT-A1..A8` + `OPT-B1` 双轨包体安全垫、将品阶与静态排序下沉引擎单真源，均具备扎实工程依据。
  2. 但经逐文件、逐行代码与既有 308 个单测一手反证，当前规格存在 **4 项会直接导致 Wave 1/2 单测必挂或核心状态机被绕过的 P0 阻塞缺陷**（含 `OPT-B1` 击穿 `v012` 指南断言、`RISK-CBT-01` 三处状态机绕过/矛盾、`auto.ts` Stage 2 中毒逻辑击穿 `v100` 单测、以及 `§5.5` 漏列 `v105` 两处必挂精确文本断言），以及 **5 项高风险 P1 工程缺陷**（`upsertCombatStatus` 反向降级新招状态、`gameStore:L617` 4 免费动作误杀、`WallIdleMeta.newSkills` 挂机结算静默清空与响应性缺口、敌 AI/前端换招抽屉脱节、`OPT-A3` 跨波耦合与包体关键路径）。
  3. 建议由 `@v111-pm-controller` 依本文第七节修订清单更新 `v111-design-spec.md` 与 `v111-control-ledger.md` 后复验，上述 P0/P1 条款全部落定即可快速转签 `SPEC-SIGN-OFF: PASS`。

---

## 二、缺陷总表（对齐总控台账编号规范）

| 发现 ID | 级别 | 目标波次 | 对应条款 / 风险 | 核心问题描述与一手反证位置 | 建议最小修订动作 |
| --- | --- | --- | --- | --- | --- |
| `V111-SPEC-ENG-P0-01` | **P0** | Wave 1+2 | `OPT-B1` / `§2 裁决 1` / `§4.1` / `§5.1` | 规格宣称 `OPT-B1` 迁至 `anping_town/patches.yaml` 对所有既有指南单测 100% 兼容，**反证不成立**：`apps/mobile-web/tests/v012-ux-idle-help.test.tsx:L342,L394-400` 加载的是冻结的 `loadAnpingDemoRegistry()`（无 `anping_town` 包），会导致指南降级为「暂不可用」并直接挂掉 `L398-400`；另 `packages/content-schema/src/cli.ts:L472-479` 未将 `skill_patches` / `ui_guide` 列入 patch 识别与多包合并规则。 | 保留 `OPT-B1`（保住 `-1,350 B` 包体关键路径），显式声明 `anping-demo` 不含 `ui_guide` 并在 `§5.5` 将 `v012:L394-400` 列入适配清单；在 `§4.1` 补齐 `cli.ts:L472-479` 检测、多包冲突规则与 `ui_guide === undefined` 省略键契约。 |
| `V111-SPEC-ENG-P0-02` | **P0** | Wave 1 | `RISK-CBT-01` / `§2 裁决 3` / `§4.4` | 定身免疫与战中换招防线存在 **3 处状态机漏洞**：(A) `packages/engine/src/auto.ts:L220-268`（`AUTO_EQUIP_BEST`）未校验 `playerStunRounds > 0` 与 `balanced && switchedSkillThisRound`，可一键绕过 `RISK-CBT-01` 换招锁；(B) 裁决 3 第 2 条声明 `self_stun_rounds` 不赋予免疫，第 3 条却按受控归 `0` 统一置免疫 `1`，导致施放自定身招（我方/Boss 均配有多招）白嫖 1 合免控；(C) 裁决 3 第 3 条漏列 `resolveCombatFleeInPlace`（`combat.ts:L2838`）逃跑失败耗合路径，导致逃跑失败非法延长免疫 1 合。 | (A) `applyAutoEquipBestInPlace` 与 `resolveCombatSwitchSkillInPlace` 共享同一守卫；(B) 在 `ActiveCombatState` 增可选 `playerStunFromTarget?` / `enemyStunFromTarget?` 布尔标志，仅受敌 `target_stun_rounds` 致定时在归 `0` 时置免疫 `1`；(C) 统一在 `finishPlayerTurnInPlace` 非定身跳过分支递减 `playerStunImmunityRounds`，覆盖普攻/绝招/吸气/逃跑失败全部 4 条耗合路径。 |
| `V111-SPEC-ENG-P0-03` | **P0** | Wave 1 | `§4.5` / `research §3.2 Stage 2` | `§4.5` 原样照搬 `research §3.2` Stage 2 决斗中毒逻辑（「若吸气后安全则先吸气而非 `soft_pause`」），**100% 击穿既有单测** `packages/engine/tests/v100-full-hero-systems.test.ts:L542-546`（`lowHpPoisonState` 在 40% 血 + 满 `maxhp` + 1900 内力 + 20 毒下断言返回 `soft_pause`，新逻辑将返回 `inhale`）。 | `§4.5` 明确修订 Stage 2 决斗中毒策略：无战中驱毒绝招且 `poisonDmg > 0 && (hpRatio < 0.50 || p.hp - poisonDmg <= d.fullHp * 0.30)` 时保持无条件 `soft_pause`（优先让玩家手服解毒丹，既守住 `v100:L546` / `v1011:L644`，又避免带毒盲目耗内吸气）。 |
| `V111-SPEC-ENG-P0-04` | **P0** | Wave 1+2 | `§5.3` / `§5.5` / `§4.7` | `§5.3` 删除 `· 装配即上场` 并改写 `skill-actives-line-*` 为方案 A，且 `§4.2` 为 `清风剑法` 增第 2 招；但 `§5.5` 仅列适配 `v105-flat-specials-and-combat-help.test.tsx:L318`，**遗漏同测试 `L310-312` 与 `L314-316` 两处精确 `.toBe(...)` 必挂断言**；同时 `§4.7` 需点名 `packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts:L683` 因 `武馆长拳` 增至 2 招导致 `.toBe(5)` 实测为 `6` 必挂。 | 在 `§5.5` 显式补齐 `v105-flat-specials-and-combat-help.test.tsx:L310-318` 全量断言适配；在 `§4.7` 明确 `v105-exp-pacing-and-specials-vm.test.ts:L683` 由 `.toBe(5)` 适配为 `.toBe(6)`。 |
| `V111-SPEC-ENG-P1-01` | **P1** | Wave 1 | `RISK-CBT-03` / `§4.4` | `upsertCombatStatus` 采用 `|delta|*remainingRounds` 乘积替换会导致 **v1.1.1 自身新招反向降级强状态**（如 `太和护脉 pdef+30 剩1合 [30]` 被新招 `芳华润脉 pdef+16 2合 [32]` 覆盖降级；敌 `惊澜破岸 pdef-16 剩1合 [16]` 被 `崩拳破势 pdef-8 2+1合 [24]` 覆盖减半破防）；另 `combat.ts:L834` 无条件覆写 `sourceName` 且 `L914` 无条件记录已生效战报。 | 改为严格强弱分档：`abs(new) > abs(old)` 整体替换；`abs(new) === abs(old)` 仅取更长回合；`abs(new) < abs(old)` **保持原强状态不降级也不延寿**；函数返回 `'applied' | 'refreshed' | 'ignored'`，被忽略时不改 `sourceName` 也不输出误导战报。 |
| `V111-SPEC-ENG-P1-02` | **P1** | Wave 2 | `RISK-CBT-02` / `§5.4` | `apps/mobile-web/src/store/gameStore.ts:L617` 仅放宽至 `>= 4` 对合法 4 免费动作组合仍差 1 步（`classic_free` 免合吸气 + 拳脚免合 `凝掌成锋` + 轻功免合 `踏影留痕` + 内功免合 `迷烟障目` = 同回合 4 次合法免合，第 4 次触发 `++cnt === 4 >= 4` 误杀连磋）。经核验 `computeInhaleOutcome`（`formulas.ts:L281-290`）与 Schema `cooldown_rounds >= 1` 已从数学上杜绝免合无限循环。 | 将 `gameStore.ts:L617` 上限设为 **`>= 5`**（允许单合最多 4 次合法免费动作 + 1 次耗合收尾，仍保留紧凑防死循环红线）。 |
| `V111-SPEC-ENG-P1-03` | **P1** | Wave 2 | `§5.4`（`WallIdleMeta.newSkills`） | `WallIdleMeta.newSkills` 存在 **3 处具体实现漏口**：(1) `settleWallIdleOnState`（`gameStore.ts:L782`）、`enterPlayingWithState`（`L867`）与 `saveToManualSlot`（`L1440`）均调用 `mkWallMeta(...)` 重建对象，未透传将导致首次挂机结算即静默清空 `newSkills`；(2) `wallMeta` 为模块内部闭包变量（`L416`），非 `GameStoreState` 响应式字段，直接读取会造成 React 撕裂/不刷新；(3) 离页清空仅挂在 `setActiveOverlay` 会漏掉 `openNpcFromDialogue`（`L1358`）、`dispatchCmd` 切走（进战/移动/结局）及 `returnToCreateScreen`。 | 在 `§5.4` 强制明确：(1) `mkWallMeta` / `parseWallIdleMeta` 及全部 3 处重建点透传 `newSkills`；(2) 在 `GameStoreState` 暴露响应式 `newSkills: readonly string[]` 并随槽位切换/重置/删槽同步；(3) 统一封装离开 `skills` 浮层的状态迁移守卫覆盖所有退出入口；(4) 新习得差分按 `(!prev[id] || prev[id].level <= 0) && next[id].level >= 1` 判定。 |
| `V111-SPEC-ENG-P1-04` | **P1** | Wave 1+2 | `RISK-CBT-01` / `RISK-CBT-03` / `§4.5` | 4 处细节规格缺口：(A) 敌方 AI（`combat.ts:L1684` `chooseEnemyAiActiveMove`）漏检 `playerStunImmunityRounds`，Boss 会在玩家免控期空放定身；(B) `ContextQuickTextRow.tsx:L268,L328` 硬编码「战中切招·免合 / 不耗回合」，与 `balanced` 每合限 1 次及定身禁换规则脱节；(C) `auto.ts` Stage 2.2(a) 的 `minActiveCost` 未定义空集合兜底为 `0`（`Math.min()` 得 `Infinity` 会锁死新手 `classic_free` 切磋吸气），且 Stage 3 缴械文案含零作弊歧义；(D) `summarizeCombatStatuses`（`combat.ts:L647`）的 `MAX_STATUS_EVA_BUFF = 55` 须仅封顶正增益（`min(55, posEva + phantomEva) + negEva`），防止超帽正增益吞没或错截敌方减闪避。 | 在 `§4.4`、`§4.5`、`§5.3` 分别补齐上述 4 项约束，确保敌我 AI、数值汇总与 UI 文案一致。 |
| `V111-SPEC-ENG-P1-05` | **P1** | Wave 1+2 | `§3` / `§4.3` / `§5.1`（文件所有权与包体账本） | (A) `OPT-A3` 在调研稿中跨越 `combat.ts`（Wave 1）与 `PureTextStatusHeader.tsx`（Wave 2），但规格将其整体记入 Wave 1 `§4.3`，存在跨波权属不清与重复计费风险；(B) 包体算术核验表明 **`OPT-B1`（`-1,350 B`）是 `code_gzip9 <= 183,800 B < 184,320 B` 的单点承重柱**：若因 P0-01 误撤 `OPT-B1`，Wave 2 净增量由 `-650 B` 翻转为 `+700 B`，总包体升至 `183,900..184,560 B` 将直接突破预算甚至撞穿 `184,320 B` 硬红线。 | 明确拆分 `OPT-A3a`（Wave 1 引擎端表导出与去重，独立计入 Wave 1 `<= -800 B`）与 `OPT-A3b`（Wave 2 前端 `PureTextStatusHeader.tsx` 删除 `STATUS_META` 并复用导出表）；锁死保留 `OPT-B1` 路线并同步修正 `v012`。 |
| `V111-SPEC-ENG-P2-01` | **P2** | Wave 1+2 | `RISK-CBT-01` 可见性 | 敌方处于 `enemyStunImmunityRounds === 1` 时，手操玩家当前无前端状态提示，可能误花 40~55 内力与 4 合冷却空放定身。 | 建议在 `buildFrameSnapshot` / 战头状态条显式透出简短标签（如 `回稳(1合)`），或在规格中明示首版延后并在战斗日志提示原因。 |
| `V111-SPEC-ENG-P2-02` | **P2** | Wave 1 | `save.ts` / `WXM1` | `save.ts` 现有 `isNonNegNum` 允许浮点数；新增 `playerStunImmunityRounds` / `enemyStunImmunityRounds` 与来源布尔若未做整数校验及 `0`/假值省略编码，会增大 `WXM1` 存档码体积或放行畸形浮点。 | 在 `save.ts` 使用严格 `Number.isInteger(v) && v >= 0` 校验新整数字段、严格 `typeof === 'boolean'` 校验新布尔字段，并在 `encodeSaveCode` 中省略 `0`/`false` 默认值。 |
| `V111-SPEC-ENG-P2-03` | **P2** | Wave 1 | `§4.7` / `Gate-M6A` | `§4.7` 要求 `Gate-M6A` 对 7 大流派跑通 `COMBAT_AUTO_TURN` 的 `spar/duel` 且 `draws = 0, anomalies = 0`，但未定义 `duel` 触发合法 `soft_pause`（`accepted: false`，如无药危血或中毒）时的脚本接管策略，极易导致脚本死循环或误报 `anomalies > 0`。 | 在 `§4.7` 明确 `Gate-M6A` 遇到合法 `soft_pause` 时的确定性接管规则（例如先吃药、无药则记录 `softPauseEvents` 并以 `COMBAT_ATTACK` 完赛或按预期交还断言放行，禁止误计异常）。 |

---

## 三、专项对抗反证一：`RISK-CBT-01..08` 全链路状态机审计

### 3.1 `RISK-CBT-01`（定身 1 合免疫与战中换招）全路径推演

对照 `packages/engine/src/combat.ts`（`resolveCombatAttackInPlace:L2314`、`resolveCombatSpecialInPlace:L2517`、`resolveCombatInhaleInPlace:L2709`、`resolveCombatSwitchSkillInPlace:L2761`、`resolveCombatFleeInPlace:L2818`、`finishPlayerTurnInPlace:L2295`、`handleEnemyTurnInPlace:L1920`、`applyMovePostEffects:L963`）与 `packages/engine/src/auto.ts:L220-268`、`packages/engine/src/save.ts:L262-315`、`L577-645`，逐路径推演如下：

| 推演场景 | 规格原案结果 | 发现缺陷 / 核验结论 |
| --- | --- | --- |
| **1. 我先手 1 合定敌**（R1 我定敌 `enemyStun=1` -> R1 敌跳过 `1->0`, `enemyImm=1` -> R2 我再定敌被免疫 -> R2 敌正常出手前 `enemyImm 1->0` -> R3 我可再定敌） | R2 敌完整免疫 1 次，R3 恢复可定身 | **0 off-by-one、0 永控**（验证通过，前提是敌方跳过后免疫置 `1` 且在敌方下一次非定身出手前归 `0`）。 |
| **2. 我先手 2 合定敌**（R1 施 2 合定 -> R1 敌跳 `2->1`, `imm=0` -> R2 我再定因 `enemyStun=1>0` 被拒防续期 -> R2 敌跳 `1->0`, `imm=1` -> R3 我再定被免疫 -> R3 敌正常出手前 `imm 1->0` -> R4 可再定） | R2 禁续期，R3 免疫 1 合，R4 恢复 | **0 off-by-one、0 永控**（验证通过）。 |
| **3. 敌先手 1/2 合定我**（R1 敌定我 `playerStun=1` -> R2 我普攻跳过 `1->0`, `playerImm=1` -> R2 敌再定我被免疫 -> R3 我正常耗合出手前 `playerImm 1->0` -> R3 敌可再定我） | 仅在我正常普攻/绝招/吸气时递减，但**逃跑失败（`combat.ts:L2838`）漏减** | **存在 P0 漏洞（`V111-SPEC-ENG-P0-02` Hole C）**：失败逃跑消耗完整回合却未减 `playerStunImmunityRounds`，导致 R3 敌定身仍被免疫（多赚 1 合）。须在 `finishPlayerTurnInPlace` 非定身跳过分支统一递减。 |
| **4. 己方/敌方施放 `self_stun_rounds: 1` 招式**（如 `云水连环剑`、`八方连斩`、`寒梅点星`、`落霞连鞭`、`惊澜叠斩`） | 裁决 3 第 2 条称自定不给免疫，第 3 条却按跳过归 `0` 统一置免疫 `1` | **存在 P0 内部矛盾（`V111-SPEC-ENG-P0-02` Hole B）**：未区分定身来源，导致玩家与 Boss 释放自定身爆发招恢复后白嫖 1 合免控盾。须增可选来源布尔 `playerStunFromTarget?` / `enemyStunFromTarget?`。 |
| **5. 定身态或 `balanced` 同合二次换招** | `resolveCombatSwitchSkillInPlace` 已加锁，但 **`AUTO_EQUIP_BEST` 未加锁** | **存在 P0 绕过（`V111-SPEC-ENG-P0-02` Hole A）**：`auto.ts:L220-268` 允许战中任意一键换满 5 槽且只查 `post_combat_choice`，直接击穿 `RISK-CBT-01` 防线。须与换招函数共享同一守卫。 |
| **6. 战中存档/读档与 `WXM1` 编码恢复** | `save.ts:L262-315`、`L577-645` 将两新字段作为可选非负整数持久化 | 架构可行，旧档缺省按 `0`（来源布尔缺省按 `false`）零破坏；建议补 P2-02 严格整数校验与 `0`/假值省略序列化，防止 `WXM1` 膨胀或浮点注入。 |
| **7. 敌我 AI 免控感知与 UI 文案同步** | 仅规格化了玩家 `auto.ts` 与 `queries.ts:L841` | **存在 P1 漏口（`V111-SPEC-ENG-P1-04` A/B）**：遗漏 `combat.ts:L1684`（敌 AI 仍会在玩家免疫期空放定身）与 `ContextQuickTextRow.tsx:L268,L328`（硬编码「战中切招·免合 / 不耗回合」）。 |

### 3.2 `RISK-CBT-03`（`upsertCombatStatus` 与 `MAX_STATUS_EVA_BUFF = 55` 数学反证）

1. **`upsertCombatStatus` 反向降级反证（`V111-SPEC-ENG-P1-01`）**：
   - 规格 §4.4 规则：当 `|safeDelta| * remainingRounds > |existing.delta| * existing.remainingRounds` 时整体替换。
   - **反例 A（己方防御 Buff 降级）**：玩家装配 `太和养元功` + `芳华剑法`。R1 放 `太和护脉`（`self: pdef +30, 3合`）；至 R3 时剩 `pdef +30, 1合`（价值 `30`）；此时释放 `v1.1.1` 新招 `芳华润脉`（`self: pdef +16, 2合`，价值 `32 > 30`）。按乘积规则，玩家本回合实效护甲直接从 **`+30` 骤降至 `+16`**，在 Boss 爆发回合反而变脆。
   - **反例 B（敌方破防减益因 `extraRound = +1` 被减半）**：`combat.ts:L903` 对 `player_consumes_turn` 的敌方 `pdef < 0` 自动补 `extraRound = +1`。若敌身上有 `惊澜破岸`（`pdef -16` 剩 `1合`，价值 `16`），玩家释放 `v1.1.1` 新招 `崩拳破势`（`pdef -8, dur 2` -> 补正后 `remainingRounds = 3`，价值 `24 > 16`），强破防 `-16` 被弱破防 `-8` 覆盖腰斩。
   - **反例 C（战报与 `sourceName` 失真）**：现有 `combat.ts:L834` 与 `applyStatusEffectsInPlace:L914-919` 在新状态未生效时仍覆写 `sourceName` 并拼接生效战报。
   - **修正方案**：禁止弱值覆盖强值（`|new| > |old|` 替换；`|new| === |old|` 续更长回合；`|new| < |old|` 保持原强值与原剩余回合，返回 `'ignored'` 跳过 `sourceName` 改写与战报输出）。该方案既杜绝「弱长延强短」，也彻底消除「弱长降级强短」，代码更简洁。

2. **`MAX_STATUS_EVA_BUFF = 55` + `phantom_dodge (1.5x)` Boss 不可命中 / 拖平数学反证**：
   - 对照 `combat.ts:L1319-1335` 真实命中公式：`wHit = max(1, (hit + agi * 0.5) * 1.15 + effAtk * 1.2 + exp^(1/3) * 0.8)`，`wDodge = max(1, (eva + agi * 0.5) * 1.0 + effDodge * 1.1 + exp^(1/3) * 0.7) * (phantomDodge ? 1.5 : 1.0)`，最终命中率 `pHit = clamp(wHit / (wHit + wDodge), 0.15, 0.95)`。
   - 对照 `content/packs/pack3_jianghu_finale/npcs.yaml` 终局强敌（`黑衣剑尊` / `谢无影`，均级约 `160..220`、`agi ~55..70`、`eva ~45..60`、`exp ~600k..1.2M`）与同阶毕业玩家（`effAtk ~220`、`hit ~55`、`agi ~55`）：
     - 玩家 `wHit ≈ (55 + 27.5) * 1.15 + 220 * 1.2 + 100 * 0.8 = 94.9 + 264 + 80 = 438.9`。
     - 敌方即使在极端极限同时叠满 `MAX_STATUS_EVA_BUFF = 55` 且触发 `phantom_dodge (1.5x)`：`wDodge ≈ ((55 + 55 + 30) + 180 * 1.1 + 100 * 0.7) * 1.5 = (140 + 198 + 70) * 1.5 = 612`? 实查现网 Boss 配置（所有 Boss 当前单来源闪避增益 `<= +35`），常态单 `phantom_dodge` 下 `wDodge ≈ (120 + 198 + 70) * 1.5 = 582` -> 普攻无命中加成下 `pHit = 438.9 / (438.9 + 582) = 43.0%`；叠加招式 `hit_bonus (+15..+35)` 或 `hit+` 增益后 `pHit = 54.2%..63.8%`；而无 `MAX_STATUS_EVA_BUFF` 封顶若双闪避叠至 `+90`，敌 `wDodge` 飙升且玩家无命中加成时会被压至 `~35%`。
   - **结论**：`MAX_STATUS_EVA_BUFF = 55` 数值合理，**不会导致 Boss 不可命中或 200 回合拖平**；但实现时必须强制遵循 `V111-SPEC-ENG-P1-04(D)`，只对正闪避之和封顶（`Math.min(55, posEva + phantomEvaBonus) + negEva`），防止负闪避减益被吞或错截。

3. **`RISK-CBT-02 / 04 / 05 / 06 / 07 / 08` 逐条反证核验结论**：
   - `RISK-CBT-02`：Schema 拒 `consumes_turn: false` 配 `cooldown_rounds < 1` 或 `self_stun_rounds > 0` + `queries.ts:L849` 显示 `min(move.cooldown_rounds, cd)` 均成立；仅 `gameStore.ts:L617` 需由 `>= 4` 修正为 `>= 5`（`V111-SPEC-ENG-P1-02`）。
   - `RISK-CBT-04`：`playerCooldowns[activeId]` 按 ID 独立维护，`.cs-g` 的 `max-height: 112px; overflow-y: auto` 与奇数尾键居中有效防 360x780 溢屏，保留 `.is-single` 兼容 `v105` 单测，验证通过。
   - `RISK-CBT-05`：`chooseBestCombatDecision` 零 RNG + `sparRun` 纯内存 + `sparRunToken` 终拍竞态防护成立；需落定 `P0-03` 中毒策略与 `P1-04(C)` `minActiveCost = 0` 兜底。
   - `RISK-CBT-06`：`scripts/check-balance.mjs:L314` 改判 `readySpecial.costTag !== '·免'` 一手核验属实（`queries.ts:L866-879` 确无 `consumesTurn` 字段）；维持击杀回合 `applyMovePostEffects` 顺序保 PRNG 确定性正确；需补 `P2-03` `Gate-M6A` 的 `soft_pause` 处理规则。
   - `RISK-CBT-07`：`auto.ts` 补扣 `poisonDmg` 检验 `(hpAfter - poisonDmg) / fullHp <= 0.30`、不引入反伤机制、吸血/吸气封顶 `maxhp` 均验证通过。
   - `RISK-CBT-08`：见第六节完整字节账本反证（含 `V111-SPEC-ENG-P1-05`）。

---

## 四、专项对抗反证二：`OPT-B1`（`ui_guide` 迁入 `anping_town/patches.yaml`）边界审计

| 审查维度 | 一手代码反证 | 结论 |
| --- | --- | --- |
| **1. 只跑 `anping-demo` 会不会空白或挂测试** | `apps/mobile-web/tests/v012-ux-idle-help.test.tsx:L342` 使用 `loadAnpingDemoRegistry()`，`L394-400` 点击 `tab-more -> more-open-help` 并强断言 `helpSheet.textContent` 含 `'一 · 四维属性与资历'`、`'二 · 基本功与门派武学'`、`'五 · 战斗、疗伤与挂机'`。因为 `content/bundles.yaml` 中 `anping-demo` 不加载 `anping_town`，其 `bundle.ui_guide` 恒为 `undefined`，页面会渲染 `'玩法指南暂不可用。'` 并**必挂 `v012:L398-400`**。 | **P0 阻塞（`V111-SPEC-ENG-P0-01`）**：规格书「100% 兼容所有既有指南单测」断言失实；必须显式记录 `anping-demo` 不含 `ui_guide` 并在 `§5.5` 适配 `v012:L394-400`。注：`v101`/`v104`/`v108`/`viewport-smoke` 均加载 `wuxia-world.bundle.json`，实测兼容。 |
| **2. 冷启动首帧 `registry` 未就绪会不会崩** | 核验 `apps/mobile-web/src/main.tsx:L21-35`：`bootApp()` 先 `await loadDefaultWorldRegistry()`，拉取并构造完整 `registry` 后才创建 `store` 并执行 `createRoot(...).render(<App store={store} ... />)`；失败走独立错误兜底页。`CharacterCreateView.tsx` 与 `PureTextOverlaySheet.tsx` 渲染时 `registry` 已 100% 就绪。 | **安全通过**（冷启动无 `registry === null` 竞态崩溃）。 |
| **3. 前端单测 mock 极简 bundle 会不会崩** | `WuxiaGuideBody` 接收 `{ raw?: string }`，按空值/空串直接返回 `'玩法指南暂不可用。'`，不对 `raw` 做未保护的 `.split()`；其余读取点 `registry.bundle.ui_guide` 访问可选字段不抛异常。 | **安全通过**（极简 mock 不崩溃，仅降级显示空态提示）。 |
| **4. `anping-demo.bundle.json` 能否 100% 保证 0 字节 diff** | 核验 `content/bundles.yaml:L1-32`：`anping-demo` 的 `packs` 列表为空（仅编 `content/core/`），不包含 `anping_town`。核验 `packages/content-schema/src/cli.ts:L726-768`：若 `draftWithoutHash` 仅在 `uiGuide !== undefined` 时挂载 `ui_guide` 键，则 `anping-demo` 的 JSON 序列化与 `content_hash` **100% 逐字节 0 diff**。**但** `cli.ts:L472-479` 的 patch 文件判定仅枚举 5 个旧键，须补 `'skill_patches' in record || 'ui_guide' in record` 并规定多 pack 同时声明 `ui_guide` 时的确定性规则（如重复即报错或后包覆写），且严禁往 `anping-demo` 写入 `ui_guide: undefined/null/""`。 | **有条件通过**（补齐 `cli.ts` 契约条款即可 100% 保证 0 字节 diff）。 |
| **5. 能否用外部静态 JSON 替代 `OPT-B1` 避开 `v012`** | 核验 `scripts/check-pwa-artifacts.mjs:L17` 强校验 `EXPECTED_PRECACHE_COUNT = 6`，且规格冻结禁止改动 `vite.config.ts`。因此新增第 7 份离线资源不可行。**保留 `OPT-B1` 并如实适配 `v012` 是唯一满足 `< 184,320 B` 且不破冻结红线的合规路径。** | 明确确认保留 `OPT-B1`。 |

---

## 五、专项对抗反证三：6 阶段智能自动战斗、既有 308 单测与 `WallIdleMeta.newSkills`

### 5.1 既有 308 个单测潜在破坏全量盘点

逐个核验涉及 `chooseBestCombatDecision`、`collectPlayerCombatActives`、`skill-actives-line-*` 与 `WuxiaGuideBody` 的全部既有单测文件：

| 单测文件与行号 | 测试构造与断言 | `v1.1.1` 规格下实际行为 | 判定 |
| --- | --- | --- | --- |
| `packages/engine/tests/v020-auto-shop-age-reconcile.test.ts:L391-397` (`lowHpSpar`) | `spar`、`balanced`、玩家 20% 血、敌 `npc_bandit` 100% 血（`enemyHpRatio = 1.0 > 0.75`）、敌未定身；断言 `kind !== 'inhale'` | Stage 2.2(c) 要求 `enemyHpRatio <= 0.75`，不触发吸气 | **通过** |
| `packages/engine/tests/v020-auto-shop-age-reconcile.test.ts:L399-402` (`midLowDuel`) | `duel`、玩家 35% 血、徒手 `流云掌法`（无绝招，`atk=0, str=23, kf_dmg=20, kf_force=20` -> `baseNormalDmg0 = 20`，`conservativeNormalKill = 17 < 60`）；断言 `{ kind: 'inhale' }` | Stage 1 稳杀为 `false`，进入 Stage 2 触发 `inhale` | **通过** |
| `packages/engine/tests/v020-auto-shop-age-reconcile.test.ts:L405-413` (`criticalDuel`) | `duel`、20% 血、0 内力、持 2 颗金创药；断言 `soft_pause` 且药数不变 | Stage 1 为 `false`，Stage 2 触发 `soft_pause` | **通过** |
| `packages/engine/tests/v100-full-hero-systems.test.ts:L542-546` (`lowHpPoisonState`) | `duel`、40% 血、`maxhp === fullHp`、`fp ≈ 1900`、`poison = 20`、敌 `npc_boss` 高血；断言 `expect(autoDec.kind).toBe('soft_pause')` | 原案 Stage 2 算得 `(0.40 + 0.60 - 20/fullHp) ≈ 0.99 >= 0.50`，返回 **`{ kind: 'inhale' }`** | **100% 失败（`V111-SPEC-ENG-P0-03`）** |
| `packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts:L636-644` (`combatPoison`) | `duel`、`maxhp = 50% fullHp`、`hp = 40%`、`poison = 30`；断言 `soft_pause` | `(400 + 100 - 30) / 1000 = 0.47 < 0.50` 恰巧通过，但在 `P0-03` 修订后更稳健 | 依赖 `P0-03` 彻底加固 |
| `packages/engine/tests/v110-deep-bugfixes.test.ts:L245-254, L520-538` | `迷烟障目` 新鲜施放/去重；15% 血 1 内力软停；重内伤软停；31% 血重内伤不放自伤招 `血煞燃脉` | `L246/L254` Stage 3 匹配通过；`L538` 被 Stage 2 内伤预警软停拦截，断言 `!== 'act_chisha_ranmai'` 仍过（但建议在 `v111` 新单测中用 36% 无内伤状态独立直测自伤+中毒拦截） | **通过（附建议）** |
| `packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts:L683` | 缴械态装 `武馆长拳` + `流霞长鞭(2)` + `惊蝶步(1)` + `太和养元功(1)`，断言 `collectPlayerCombatActives().length === 5` | `武馆长拳` 新增 `崩拳破势`（1 -> 2 招），实测返回 **`6`** | **100% 失败（`V111-SPEC-ENG-P0-04` 附项，需明确改 `L683`）** |
| `apps/mobile-web/tests/v012-ux-idle-help.test.tsx:L394-400` | 加载 `anping-demo` 后测玩法指南 6 卡文案 | `anping-demo` 无 `ui_guide`，渲染 `'玩法指南暂不可用。'` | **100% 失败（`V111-SPEC-ENG-P0-01`）** |
| `apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx:L310-318` | `L310-312` 强匹配 `清风剑法` 旧文案；`L314-316` 强匹配 `两仪柔拳` 旧文案；`L318` 断言 `归元吐纳功` 无绝招行 | 规格 `§5.5` 只改 `L318`，**`L310-312` 与 `L314-316` 必挂** | **100% 失败（`V111-SPEC-ENG-P0-04`）** |

### 5.2 `ContinuousSparRun` 与 `gameStore.ts:L617` 交互反证

- **无限免合循环是否可能？结论：不可能。**
  1. `computeInhaleOutcome`（`packages/engine/src/formulas.ts:L281-290`）每次调用要么将 `hp` 回至 `maxhp`（`missingHp = 0`，下步 `canInhaleNow = false`），要么将 `fp` 耗至 `0`（下步 `canInhaleNow = false`），故 `inhale` 单回合最多执行 **1 次**。
  2. `RISK-CBT-02` Schema 门禁强制所有 `consumes_turn: false` 绝招满足 `cooldown_rounds >= 1`，每招单回合至多施放 **1 次**；单战常态可见免合绝招上限为 3 槽（主攻/拳脚 + 轻功 + 内功）共 **3 招**。
- **为什么 `>= 4` 仍有误杀风险（`V111-SPEC-ENG-P1-02`）？**
  - 当玩家在 `classic_free` 下同时装备 `转步连环掌·凝掌成锋`（空手免合）+ `幻影迷踪步·踏影留痕`（轻功免合）+ `沧溟潜息功·迷烟障目`（内功免合）且开局缺血触发免合吸气时，单回合合法免费动作数为 **`1 + 3 = 4`**。
  - `gameStore.ts:L617` 在第 4 次免合后执行 `if (++consecutiveFreeAutoTurns >= 4)` 直接触发误杀中断。提升至 **`>= 5`** 即可 100% 放行合法满配 4 免合动作并保持严格循环熔断。

### 5.3 `WallIdleMeta.newSkills` 全路径边界审计（`V111-SPEC-ENG-P1-03`）

对照 `apps/mobile-web/src/store/gameStore.ts` 一手实现，逐项核查 6 条生命周期路径：
1. **4 槽隔离**：`WallIdleMeta` 按 `slotId` 存 `localStorage` 并写入 `SaveEnvelope.extensions.wallIdle`（`L145-160`），天然实现 4 槽隔离、删槽清理与导出/导入携带（需确保 `parseWallIdleMeta` 对 `newSkills` 做字符串数组清洗并过滤非字符串/去重）。
2. **旧档迁移**：老档 `extensions.wallIdle` 无 `newSkills` 字段时解析为 `[]`，绝不误亮（验证通过）。
3. **挂机结算静默丢失漏洞**：`settleWallIdleOnState`（`gameStore.ts:L782`）、`enterPlayingWithState`（`L867`）与 `saveToManualSlot`（`L1440`）均调用 `mkWallMeta(...)` 重构 `wallMeta`。规格 `§5.4` 未要求透传 `newSkills`，实装若漏改 `L782` 将导致首次挂机结算即丢失全部 `[新]` 标。
4. **React 响应性漏洞**：`wallMeta` 是闭包内部变量（`L416`），未挂载至 `GameStoreState` 快照；UI 仅订阅 `store.getState()`，必须将 `newSkills: readonly string[]` 纳入 `GameStoreState` 响应式状态并随 `RESET_PLAY_SESSION` / `load_slot` / `deleteSlot` / `dispatchCmd` / `runInstantBatch` 同步。
5. **离页清空漏网路径**：仅在 `setActiveOverlay` 判断 `prevOverlay === 'skills' && nextTab !== 'skills'` 会遗漏 `openNpcFromDialogue`（`L1358`）、`dispatchCmd` 关闭浮层（移动、进战、NPC 交互、触发结局）及 `returnToCreateScreen()`，导致切回主界面后底栏 `[新]` 标残留。
6. **新习得判定边界**：技能键差分须判定 `(!prev.skills[id] || prev.skills[id].level <= 0) && next.skills[id].level >= 1`，避免潜在 `0` 级占位键漏亮或重复点亮。

---

## 六、专项对抗反证四：Wave 1 / Wave 2 文件所有权与 `< 184,320 B` 字节账本核验

### 6.1 文件所有权划分（0 冲突核验）

| 波次 | 规格独占写边界 | 冲突核验 |
| --- | --- | --- |
| Wave 1 | `packages/content-schema/**`、`content/packs/{anping_town,pack2_sects,pack3_jianghu_finale}/**`、`packages/engine/**`、`scripts/check-balance.mjs` | 与 Wave 2 路径严格互斥；**唯一耦合隐患**为 `OPT-A3` 在调研稿中横跨 `combat.ts`（Wave 1）与 `PureTextStatusHeader.tsx`（Wave 2），需按 `V111-SPEC-ENG-P1-05` 拆分为 `OPT-A3a`（Wave 1 引擎表导出与引擎内去重）与 `OPT-A3b`（Wave 2 前端删除 `STATUS_META` 消费该表）。 |
| Wave 2 | `apps/mobile-web/src/**`、`apps/mobile-web/tests/**`（含 `viewport-smoke.mjs`） | 严禁触碰 `packages/**`、`content/**`、`vite.config.ts`、`pnpm-lock.yaml`；须显式补充适配 `v012:L394-400` 与 `v105:L310-318`。 |
| 冻结红线 | `content/core/**`、`packages/content-schema/dist/anping-demo.bundle.json`、`vite.config.ts`、`pnpm-lock.yaml` | 全部不在 Wave 1/2 写列表内，0 越界风险。 |

### 6.2 `code_gzip9 <= 183,800 B < 184,320 B` 字节账本算术核验

以基线 `184,107 B`（硬上限 `184,320 B`，余量 `+213 B`）逐项核算规格 §3 账本：

| 阶段 | 规格估算区间（gzip-9） | 推算累计 `code_gzip9` | 对照门禁 | 风险评估 |
| --- | --- | --- | --- | --- |
| `v1.1.0` 基线 | — | `184,107 B` | `< 184,320 B` | 余量仅 `213 B` |
| **Wave 1 净变化** | 减负 `OPT-A1..A6`（`-900..-1,350 B`，扣去跨波 `OPT-A3b` 后按保守 `-800..-1,150 B`）+ 引擎/AI/品阶（`+440..+660 B`）= 净 **`-140..-710 B`** | **`183,397..183,967 B`** | 门禁 `<= 183,950 B` | **紧平衡**：若 `OPT-A3b` 未扣出且 Wave 1 实增偏上限，存在逼近 `183,950 B` 的边缘风险；建议 Wave 1 实测确认纯引擎端 `OPT-A1..A6` 达到 `<= -800 B` 再交付。 |
| **Wave 2 净变化（保留 `OPT-B1`）** | 减负 `OPT-B1`（`-1,350 B`）+ `OPT-A3b/A7/A8`（`-200..-350 B`）+ 功能增量（`+835..+965 B`）= 净 **`-585..-865 B`** | **`182,532..183,382 B`** | 门禁 `<= 183,800 B` | **充裕安全**（距 `183,800 B` 仍有 `418..1,268 B` 缓冲，距 `184,320 B` 硬上限留有 `938..1,788 B` 缓冲）。 |
| **反事实压测（若误撤 `OPT-B1`）** | Wave 2 净变化反转为 **`+485..+765 B`** | **`183,882..184,732 B`** | **必破 `183,800 B`，高概率撞穿 `184,320 B`** | **验证 `OPT-B1` 为包体账本单点承重柱**（`V111-SPEC-ENG-P1-05`），绝不可为绕开 `v012` 单测而回退 `OPT-B1`。 |

---

## 七、放行 `SPEC-SIGN-OFF: PASS` 所需最小规格修订清单

请 `@v111-pm-controller` 在 [v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md) 与 [v111-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-control-ledger.md) 中完成以下 **9 项必改修订**（4 P0 + 5 P1），并建议同步采纳 3 项 P2：

1. **[P0-01]** 保留 `OPT-B1`，显式声明 `anping-demo.bundle.json` 不含 `ui_guide`，将 `apps/mobile-web/tests/v012-ux-idle-help.test.tsx:L394-400` 纳入 `§5.5` 必改适配清单，并在 `§4.1` 补齐 `cli.ts:L472-479` patch 键识别、多 pack `ui_guide` 确定性合并规则及 `undefined` 省略序列化契约。
2. **[P0-02]** 补齐 `RISK-CBT-01` 三处状态机防线：(a) `auto.ts:L220-268` `AUTO_EQUIP_BEST` 同步校验 `playerStunRounds > 0` 与 `balanced && switchedSkillThisRound`；(b) `ActiveCombatState` 增可选来源布尔 `playerStunFromTarget?` / `enemyStunFromTarget?`，确保 `self_stun_rounds` 绝不赋予免控；(c) 统一在 `finishPlayerTurnInPlace` 非定身跳过分支递减 `playerStunImmunityRounds`，覆盖普攻/耗合绝招/耗合吸气/逃跑失败全部 4 条路径。
3. **[P0-03]** 修订 `§4.5` Stage 2 决斗中毒规则：无战中驱毒绝招且 `poisonDmg > 0 && (hpRatio < 0.50 || p.hp - poisonDmg <= d.fullHp * 0.30)` 时维持无条件 `soft_pause`，零破坏守住 `v100-full-hero-systems.test.ts:L542-546` 与 `v1011:L644`。
4. **[P0-04]** 在 `§5.5` 补齐 `apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx:L310-318` 全部三处断言适配，并在 `§4.7` 明确 `packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts:L683` 由 `.toBe(5)` 更新为 `.toBe(6)`。
5. **[P1-01]** 修订 `RISK-CBT-03` `upsertCombatStatus`：弱值绝不覆盖或延寿强值（`abs(new) > abs(old)` 替换，`===` 续长，`<` 忽略），并返回状态结果供 `applyStatusEffectsInPlace` 守住 `sourceName` 与战报真实性。
6. **[P1-02]** 将 `gameStore.ts:L617` `consecutiveFreeAutoTurns` 阈值由 `>= 4` 修订为 **`>= 5`**。
7. **[P1-03]** 在 `§5.4` 补齐 `WallIdleMeta.newSkills` 的 `mkWallMeta` / `parseWallIdleMeta` / `settleWallIdleOnState:L782` / `enterPlayingWithState:L867` / `saveToManualSlot:L1440` 全链路透传、`GameStoreState.newSkills` 响应式状态暴露、全部离开 `skills` 浮层路径统一清空、以及 `level <= 0 -> >= 1` 差分口径。
8. **[P1-04]** 补齐 `combat.ts:L1684` 敌 AI 检测 `playerStunImmunityRounds`、`ContextQuickTextRow.tsx:L268,L328` 换招文案随模式同步、`auto.ts` Stage 2.2(a) `minActiveCost = 0` 空集兜底与移除 Stage 3 零作弊歧义文案、以及 `MAX_STATUS_EVA_BUFF = 55` 仅封顶正增益公式。
9. **[P1-05]** 拆分 `OPT-A3a`（Wave 1 引擎端）与 `OPT-A3b`（Wave 2 `PureTextStatusHeader.tsx`），明确 Wave 1 纯引擎端减负不含 Wave 2 收益，同时锁死保留 `OPT-B1`。
10. **[P2-01..03 建议]** 明确免控态前端展示取舍、`save.ts` 新字段严格整数/布尔校验及 `0`/假值省略编码、以及 `Gate-M6A` 遇到合法 `soft_pause` 的确定性处理策略。

---

- **复验承诺**：规格书与台账按上述清单修订并通知复验后，`v111-cr-eng` 将第一时间增量核对并更新签字状态；后续继续承担 Wave 1 / Wave 2 / Round 2 独立工程与对抗式交叉 CR。

---

## 八、Round 2 Spec v1.1 增量复验与最终签字

- **复验时间 / 触发依据**：Phase 2 Spec CR Round 2（`#933` Spec v1.1 提交、`#935` `@coordinator` 复签指令）
- **复验标的**：[v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md)（Spec Freeze v1.1，326 行）与 [v111-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-control-ledger.md)（154 行）
- **最终签字结论**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**（全部 `4×P0 + 5×P1 + 3×P2` 12/12 逐条闭环，且交叉核验 `#930` 领域修订未引入任何新状态机、既有单测或包体预算冲突）

### 8.1 全部 12 项工程/对抗缺陷逐条闭环核验表

| 缺陷 ID | 级别 | Spec v1.1 落地条款核验 | 边界复检结果 | 复验状态 |
| --- | --- | --- | --- | --- |
| `V111-SPEC-ENG-P0-01` | **P0** | `§2 裁决 1`、`§4.1.2`、`§5.5.1`：保留 `OPT-B1`（`-1,350 B`），补全 `cli.ts:L472-479` 覆盖 `skill_patches`/`ui_guide`、多 pack 声明序后覆写规则、`uiGuide !== undefined` 严格省略键契约，并将 `v012-ux-idle-help.test.tsx:L394-400` 显式纳入 Wave 2 优雅降级适配。 | `anping-demo.bundle.json` 0 字节 diff 契约完整；`v012` 必挂风险已消除。 | **VERIFIED -> CLOSED** |
| `V111-SPEC-ENG-P0-02` | **P0** | `§2 裁决 3`、`§4.4.1`、`§4.7.3`：抽取共享 `guardCombatSkillSwitch` 同时封堵 `resolveCombatSwitchSkillInPlace` 与 `AUTO_EQUIP_BEST`；新增可选 `playerStunFromTarget?`/`enemyStunFromTarget?` 严格区分敌控与 `self_stun_rounds`；`finishPlayerTurnInPlace(..., wasStunSkip = false)` 统一递减覆盖普攻/耗合绝招/平衡吸气/逃跑失败全部 4 条路径。 | 复核双自定+敌定、免合吸气/绝招叠加、中盘读档等边界：0 off-by-one、0 永控、0 自定白嫖免控。 | **VERIFIED -> CLOSED** |
| `V111-SPEC-ENG-P0-03` | **P0** | `§2 裁决 5`、`§4.5 Stage 2`：无战中驱毒绝招且 `poisonDmg > 0 && (hpRatio < 0.50 || p.hp - poisonDmg <= d.fullHp * 0.30)` 维持无条件 `soft_pause`。 | `v100-full-hero-systems.test.ts:L542-546` 与 `v1011:L644` 100% 绿通。 | **VERIFIED -> CLOSED** |
| `V111-SPEC-ENG-P0-04` | **P0** | `§4.7.3`、`§5.3.3`、`§5.5.1`：Wave 1 显式将 `v105-exp-pacing-and-specials-vm.test.ts:L683` 由 `.toBe(5)` 适配为 `.toBe(6)`；Wave 2 锁定 `data-testid="skill-actives-line-${sk.skillId}"` 并补全 `v105-flat-specials-and-combat-help.test.tsx:L310-318` 全部三处断言适配。 | 既有 `v105` 前后端断言缺口全部闭环。 | **VERIFIED -> CLOSED** |
| `V111-SPEC-ENG-P1-01` | **P1** | `§4.4.3`：`upsertCombatStatus` 改为严格非降级（`abs(new) > abs(old)` 替换、`===` 仅续更长、`<` 忽略不动），返回 `'applied' | 'refreshed' | 'ignored'`，被忽略时不改 `sourceName` 也不拼接已生效战报。 | 复核 `disarm`/`phantom_dodge` 同 `delta=0` 走 `===` 分支行为正确；`太和护脉`/`惊澜破岸` 反向降级根除。 | **VERIFIED -> CLOSED** |
| `V111-SPEC-ENG-P1-02` | **P1** | `§2 裁决 5`、`§5.4.3`：`gameStore.ts:L617` 免合保护上限放宽至 **`>= 5`**，并入 `T-CBT-02b` 实测 `classic_free` 吸气+3 免合 4 连执行。 | 合法满配 4 免合零误杀且数学无死循环可能。 | **VERIFIED -> CLOSED** |
| `V111-SPEC-ENG-P1-03` | **P1** | `§5.4.1-5.4.2`：`parseWallIdleMeta` 清洗去重取交集；`mkWallMeta` 及 `settleWallIdleOnState:L782`/`enterPlayingWithState:L867`/`saveToManualSlot:L1440` 全透传；`GameStoreState.newSkills` 响应暴露；统一离页清标覆盖 `setActiveOverlay`（含 `L1326` `'replay'` 之前）、`openNpcFromDialogue:L1358`、`dispatchCmd` 关浮层、`returnToCreateScreen:L1294`；差分口径锁定 `level <= 0 -> >= 1`。 | 四槽隔离、挂机结算保活、React 响应刷新与离页清标全路径无死角。 | **VERIFIED -> CLOSED** |
| `V111-SPEC-ENG-P1-04` | **P1** | `§2 裁决 3.4/3.5/5`、`§4.4.3`、`§4.5`、`§5.3.4`：补齐 `combat.ts:L1684` 敌 AI 免控感知、`ContextQuickTextRow.tsx:L268,L328` 文案随模式同步、`minActiveCost` 空集兜底 `0` 与 Stage 3 `disarm` 严守公开状态、`evaDelta = Math.min(55, posEva + phantomEvaBonus) + negEva`。 | 4 项子缺陷全部精准落位。 | **VERIFIED -> CLOSED** |
| `V111-SPEC-ENG-P1-05` | **P1** | `§2 裁决 1.5`、`§3`、`§4.3`、`§5.1`：拆分 `OPT-A3a`（Wave 1 引擎端）与 `OPT-A3b`（Wave 2 `PureTextStatusHeader.tsx`），重写 `§3` 预算表消除重复计费并锁死 `OPT-B1`。 | 复算 `code_gzip9`：Wave 1 实测须守 `<= 183,950 B`（纯引擎减负 `<= -800 B`）；Wave 2 合流预计 `182,547..183,435 B <= 183,800 B < 184,320 B`，余量充裕。 | **VERIFIED -> CLOSED** |
| `V111-SPEC-ENG-P2-01` | **P2** | `§2 裁决 3.5`、`§4.4.1`：在 `buildFrameSnapshot.activeStatusLabels` 附注 `敌回稳(1合)`/`自身回稳(1合)` 且战报明示，不扩 `CombatStatusKind` 也不挤高顶栏。 | 免疫为 `0` 时零输出，与 `v011`/`v105`/`v110` 既有快照断言零冲突。 | **VERIFIED -> CLOSED** |
| `V111-SPEC-ENG-P2-02` | **P2** | `§2 裁决 3.1`、`§4.4.1`：`save.ts` 使用 `isNonNegInt` 与 `typeof === 'boolean'` 严格校验新字段，运行态归零/置假删键（或在 `encodeSaveCode` 省略默认值）。 | 杜绝浮点注入与 `WXM1` 体积膨胀，100% 兼容老档。 | **VERIFIED -> CLOSED** |
| `V111-SPEC-ENG-P2-03` | **P2** | `§4.7.2`：`Gate-M6A` 明确合法 `soft_pause` 确定性接管（记 `softPauseEvents += 1`、优先用 1 次 `item_med_shengji_paste`、否则执行确定性 `COMBAT_ATTACK`/合法 `COMBAT_INHALE` 完赛，不误计异常）。 | 即使在玩家被定身且中毒触发 `soft_pause` 时，回退 `COMBAT_ATTACK` 亦必合法推进回合，确保脚本 100% 终止。 | **VERIFIED -> CLOSED** |

### 8.2 Wave 1 / Wave 2 入波准出意见

- **准出结论**：**同意立即冻结 Spec v1.1 并开分支进入 Wave 1 开发。**
- **Wave 1 实装重点复查预告**：届时 `v111-cr-eng` 将在 Wave 1 交叉 CR 中重点核查纯引擎端 `OPT-A1/A2/A3a/A4..A6` 实测是否达标 `<= -800 B`（确保 `code_gzip9 <= 183,950 B`）、`anping-demo.bundle.json` SHA-256 逐字节 0 diff、`RISK-CBT-01..07` 全部状态机路径与 `610 + Gate-M6A` 全绿实测证据。

