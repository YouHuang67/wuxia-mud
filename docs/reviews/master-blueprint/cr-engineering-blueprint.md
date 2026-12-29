# `20261229_project_master_blueprint` 全项目单一真理源总纲 · 独立工程、实码锚点、数值账本与契约一致性审查报告（Round 1）

- **审查员**：`cr-engineering`（`Gemini Carbon (High)`）
- **关联 `/ws` 任务**：`20261229_project_master_blueprint`
- **审阅对象**：
  1. 全项目唯一单一真理源总纲：[MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md)（`42,463 B / 236 行`）
  2. 跨文档冲突与实码漂移审计台账：[PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md)（`56,886 B / 243 行`）
  3. 8 份既有研究与规划文档的 `L2` 零行偏移顶部状态标记（[08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md)、[m1-content-expansion-master-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md)、[m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md)、[m1-extensibility-and-maintenance-architecture.md](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md)、[hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md)、[v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md)、[v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md)、[v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md)）
- **审查结论**：**`SIGN-OFF: PASS`（`P0 = 0`, `P1 = 0`, `P2 = 0`）**。经 WSL Python 自动化脚本逐行对账现网真实源码、编译产物、88 处 `file:///#L` 行号锚点、6 档周天算例、包体字节区间及 10 份文档编码/零偏移指标，全部工程契约严丝合缝，零跨文自相矛盾，准予一次签收封存。

---

## 一、三大工程核查维度一手实证结果

### 1. 实码三态基线、Wave 1 `/ws` Scope 与 `ZHOUTIAN-CR-01..04` 四把锁核验 `[100% PASS]`

| 核查项 | 一手源码 / 构建产物实核证据 | 核验结论 |
|---|---|---|
| **三态物理基线** | · 线上 `v0.1.1`：`HEAD === origin/main === 6f2bc57`（历史构建 `153,081 B`）；<br/>· 本地已封存 `20261229_v012_check_update_btn`：现网 `dist-pwa/assets` GNU `gzip -9 = 153,584 B / 153,600 B`（仅余 `16 B`），[PureTextOverlaySheet.tsx#L1132-L1172](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L1132-L1172) 已落盘；<br/>· 实码未动项核实：[naming.yaml#L86-L110](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L86-L110) 仍存 9 派（含 `sect_wanshou` / `sect_tianshi`），5 份 `package.json` 为 `"0.1.1"`，[save.ts#L13](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L13) `export const ENGINE_VERSION = '0.1.0';` 确滞后一版，总纲 §1 与防错读红线 #10 已明确锁死于 `v0.1.2` 封板同步升 `'0.1.2'`（且全仓 `*.test.*` 扫描确认 `0` 处硬编码 `'0.1.0'` / `'0.1.1'` 版本断言冲突）。 | **PASS** |
| **`v0.1.2` Wave 1 Scope 补漏** | 总纲 §4.1 已将此前 `v012-ux` 漏列的 `packages/content-schema/src/**` 与 `content/core/basic-skills.yaml` 正式纳入 `v0.1.2` Wave 1 Scope，与 `SkillDef.idle_rate_bonus` 及《归元吐纳功》（[basic-skills.yaml#L147](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml#L147)）配置修改完全匹配。 | **PASS** |
| **`ZHOUTIAN-CR-01A`（开面板前置静默核算）** | 总纲 §2.2 ② #4 与红线 #2 已明确锁死：除 `dispatchCommand`（非只读）、`runInstantBatch`、`visibilitychange -> visible`、`pageshow`、`loadFromSlot('auto')` 外，**`setActiveOverlay(tab !== null)` 与 `toggleQuickDrawer(next !== null)` 必先触发静默核算**，彻底消除 `pot === 0` 亮屏久置时按钮 `disabled` 无法点击激活后台核算的死循环。 | **PASS** |
| **`ZHOUTIAN-CR-01B`（进战三元整数速率封顶延后）** | 总纲 §2.2 ② #4 已用三元整数 `combatEntryRates: [potH, expH, goldH]` 替代浮点倍率，战中禁调 `RESOLVE_IDLE`，退战按 `maxRates: combatEntryRates`（三项取进/退战 `Math.min`）+ `allowVitalRecovery: false` 延后结算，同时封死战中 `COMBAT_SWITCH_SKILL` 切心法与切高阶招式升境界 `r` 两类回溯套利及逃跑洗战伤漏洞。 | **PASS** |
| **`ZHOUTIAN-CR-02`（Schema `.strict()` / 退化守卫 / 示例修正）** | ① [schemas.ts#L817-L858](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L817-L858) `SkillDefSchema`（`.strict()`）精确定义为 `idle_rate_bonus: z.number().min(0).max(0.5).optional()` 并附 `.refine(s => s.idle_rate_bonus === undefined \|\| (s.slot_category === 'force' && !s.is_basic))`；<br/>② 针对 [stats.ts#L115-L125](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L115-L125) `equippedSkills.force === null` 时退化回填 `basic_force` 的实码行为，强判 `!forceSlot.activeSkill.is_basic && forceSlot.specialLevel > 0`；<br/>③ UI 示例已修正为 `周天运转：约 +33 潜能/时（归元吐纳功 +19%）`。 | **PASS** |
| **`ZHOUTIAN-CR-03` & `04`（零进位免克隆 & 多页签同步中止）** | 零进位微点击（`dPot===0 && dExp===0 && dGold===0` 且 `rawSec < 60`）仅写内存与 `localStorage`，不克隆 `GameState`、不增 `eventSeq`、不抖动 `virtualTimeSec`、不写 IDB；同步 `dispatchCommand` 检出 `localMeta.eventSeq > committed.eventSeq` 时同步中止旧页签指令并触发 `void loadFromSlot('auto')`。 | **PASS** |

---

### 2. 数值算例、包体字节账本、`SaveEnvelope v1`、AST `14/21` 与 10 条防错读红线核验 `[100% PASS]`

1. **6 档周天算例与防通胀隔离**：
   - Python 独立复算总纲 §2.2 ② 表中全部 6 行（`r = 0` 无心法 `29/37/20` → `r = 0` 归元 5 级 `33/43/20` → `r = 2` 归元满 `77/99/30` → `r = 6` 两仪 `234/301/50` → `r = 12` 镇岳 `639/821/80` → `r = 24` 宗师 `2,097/2,697/140` 及对应 `8h` 封顶值）**100% 逐位吻合**；
   - `goldPerHour` 与切磋喂招 `P_spar = max(12, round(0.25 * basePot/h))` 均显式锁死**不乘 `M_idle`**，杜绝切心法双吃切磋与银两通胀。
2. **`v0.1.2 < 150 KiB`（`153,600 B`）字节账本边界核验**：
   - 实测工作树基线 `153,584 B`；大减法削减区间 `[-2,810, -2,180] B`（含 WSL 现网产物实跑 GNU `gzip -9 -c` 仅剥离 4 块死代码即实省 `-1,570 B` 的硬支撑），新增区间 `[+1,500, +1,920] B`（原 `+1,300..+1,650 B` + 周天增量 `+200..+270 B`）；
   - 上下界精确验算：`153,584 - 2,810 + 1,500 = 152,274 B`（`148.71 KiB`），`153,584 - 2,180 + 1,920 = 153,324 B`（`149.73 KiB`），全程严守 `< 153,600 B`（安全余量 `276 ~ 1,326 B`）；`v0.2.0 / M1` 外置 `wuxia-world.<hash12>.json` 后代码包回落至 `~136 KiB`。
3. **`SaveEnvelope v1`、AST `14/21`、规模配额与 `patches.yaml` 字段名一致性**：
   - `SaveEnvelope.schema_version = 1` 零升版：`PlayerState.{food, water, mp, maxmp, mpPlus}`、`equippedSkills.magic`、[save.ts#L201,#L213,#L240](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L201) 校验结构完整保留，`RESOLVE_IDLE` 显式置 `next.offlineSession = null`，墙钟与 `carry` 严格隔离于 `SaveEnvelope.extensions.wallIdle`；M3 自铸神兵统一挂 `PlayerState.customWeapon?`（作废 `08#L372` `GameState.customGear`）；
   - AST 终态：叶子 `ConditionExpr` `10 + 4 = 14 <= 15`，`EffectExpr` `14 + 7 = 21 <= 22`（`advance_time` 已剔除废弃 `consume_survival` 参数，`ACCEPT_BOUNTY` 归位 `GameCommand`）；
   - 世界规模：`44` 节点（`12 + 13 + 19`，全图 `1 <= exits <= 4`）/ `59` NPC（`15 + 19 + 25`）/ `49` 武学（`9 + 4 + 30 + 6`）；`Gate-M5` 已随 `10:3:2` 命中重校为同阶 `5..15` 合、终局 Boss `10..28` 合，且 `outcome === 'parry'` 零内伤零附加状态铁律贯通 M0–M3；
   - `patches.yaml` 契约（总纲 §4.2 #1）已精确对齐 [m1-extensibility#L163-L198](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L163-L198) 的 `node_patches[add_exits / add_npcs]` 与 `dialogue_patches[append_choices / add_nodes]`。

---

### 3. 全量 10 份文档零行偏移、锚点有效性、编码与仓库卫生实核 `[100% PASS]`

1. **8 份历史文档 `L2` 零行偏移实证**：
   - 经 `git diff docs/research/08-hero-lore-and-content-blueprint.md`（`@@ -1,3 +1,3 @@`）及全 8 份历史文档 `L1..L4` 与总行数比对（`396 / 814 / 534 / 624 / 352 / 286 / 328 / 288` 行与封存时 100% 一致），确认**仅将原第 2 行空行替换为单行状态标记，`L3..end` 零行号偏移**，既有 CR 报告与 `PLAN-DRIFT-AUDIT.md` 全部跨文 `#L` 锚点 100% 保持原位。
2. **链接与源码锚点全绿**：
   - `MASTER-BLUEPRINT.md` `34/34` 处链接、`PLAN-DRIFT-AUDIT.md` `54/54` 处链接（合计 `88/88`）自动化校验 `MISS = 0, OUT_OF_RANGE = 0`；抽检 `32` 处核心源码行号全部精准指向对应符号声明；Mermaid 流程图节点标签全部规范加双引号，零语法隐患。
3. **编码、洁净室与工作树边界**：
   - 全部 `10/10` 份规划/研究文档均满足 **`BOM = False, CR = 0 (纯 LF), Emoji = 0`**；
   - `wsl-pnpm.sh check:cleanroom` 扫描 `91/91` 文件 **`0` 违规**；
   - 本波次 **`0` 业务源码改动、`0` Git 写操作**（`HEAD === origin/main === 6f2bc57`）。

---

## 二、附：供后续 `v0.1.2` Wave 1 施工代理的 2 条零阻塞执行备忘

1. **`MEDITATE_MP` 协议桩与批处理裁剪配合**：按 `DRIFT-03 / DRIFT-09`，保留 `GameCommand` 中 `{ type: 'MEDITATE_MP' }` 路由至 5 行 `meditateMpInPlace` 纯武侠拒绝桩，同时从 `BatchKind`（`protocol-types.ts`、`batch.ts`、`apps/cli-runner/src/session.ts#L537`）与 `parser.ts` 中移除 `'meditate_mp'` / `冥思`，即可兼顾协议兼容与 `-370 B` gzip 缩减。
2. **Schema 与内容产物构建顺序**：Wave 1 修改 `packages/content-schema/src/{types,schemas}.ts`（新增 `idle_rate_bonus`）与 `content/core/{naming,basic-skills,common-items}.yaml` 后，先执行 `pnpm content:build` 重新生成 `anping-demo.bundle.json`，再跑 `@wuxia/engine` 与 `@wuxia/cli-runner` 测试套件。

---

## 三、终审签收

- **签收状态**：**`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 0`）**。
