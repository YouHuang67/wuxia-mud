# v1.0.4 Wave 1 独立领域 / 武侠原味 / 反套利 / 玩家体验审查报告（cr-domain-v2）

- **审查对象**：`v1.0.4` Wave 1（`/ws` 任务 `20261230_v104_engine_combat_growth_and_skills`，分支 `feat/v1.0.4-combat-growth-and-minimal-ui`，基线 `main` `6dd631a` / `v1.0.3`；依据 `#642`、`#643`、`#646`、`#651`）
- **审查结论**：**`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 2` 非阻断建议）
- **审查范围**：独立逐行审阅全部 11 个引擎变更文件与测试，并独立执行引擎单测与洁净/构建门禁。

---

## 一、范围、卫生与独立门禁核验

1. **改动边界核验（`git status --porcelain` / `git diff --stat HEAD`）**：
   - 仅改动 `packages/engine/src/{batch,combat,cultivation,engine,protocol-types,queries,save,state-types,state-utils}.ts`（9 个源码文件）、`packages/engine/tests/v011-mechanics-and-clarity.test.ts`（1 个既有测试适配）、`packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts`（1 个新增 885 行测试套件）。
   - `content/**`、`apps/mobile-web/**`、`apps/cli-runner/**`、`packages/content-schema/**`、`package.json`、`pnpm-lock.yaml` 均为 **0 改动**。
2. **文件卫生与旧术语清零**：
   - 11 个变更文件全部满足：`0 BOM`、`0 CRLF`（统一 LF）、`0 Emoji`、`0 TS any`。
   - 全量扫描 `packages/engine/src/*.ts` 遗留黑话/错配词（`潜能速练`、`静心速练`、`随后中断`、`随后停止`、`切磋无掉落`）：**0 命中**。
3. **独立实跑门禁结果**：
   - `wsl-pnpm.sh --filter @wuxia/engine test`：`16 passed (16)`、`118 passed (118)`（含 `v104-combat-growth-and-skill-clarity.test.ts` 5/5 全绿）。
   - `wsl-pnpm.sh check:cleanroom`：`[CLEANROOM-OK] Scanned 145 file(s) under [packages, apps, content], 0 violations.`
   - `wsl-pnpm.sh check:zero-graphics`：`[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 94 source/content file(s), 0 violations.`
   - `wsl-pnpm.sh check:pwa-artifacts -- --pwa`：`[PWA-ARTIFACTS-OK] code_gzip9=184111 B (< 184320 B; index-Dwp_NKIt.js=180054B, index-q5WzKDL2.css=4057B); world_gzip9=104735 B; sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.`

---

## 二、W1-1 实战成长体系与反套利核查

对照 `#642` 数学模型与 `#643` 终版 Patch A/B，核心机制全部高保真落地：

1. **战力标尺 `P / E` 与经验曲线忠实度**：
   - `packages/engine/src/combat.ts` 中 `computeCombatGrowthSettlement` 与 `applyCombatGrowthInPlace` 严格按防脱装/防卸武标尺计算 `P = max(5, comp, floor(topCombatLv * 0.75), cbrt(10 * exp))` 与 `E = max(5, enemyComp)`，杜绝“脱装备/切低级武功压低自身战力骗倍率”漏洞。
   - `peerDuelExp(T) = round(16 + 0.1 * T^2)` 精确衔接原版英雄坛升级曲线 `floor(lv^3 / 10)`：初期小胜给够体感反馈、中后期随强敌平滑抬升，既不破坏挂机/打桩节奏，也终结旧版 `切磋无掉落` 的纯亏损挫败感。
2. **Patch A（切磋防刷与 180 秒熟稔衰减）与 Patch B（防 1 血碰瓷破防门槛）**：
   - **Patch A**：`spar_win` 系数严格为 `0.35`，且参考上限锁定 `eWinRefSpar = min(E, P * 1.45 + 6)`；同 NPC `spar_fam_<npcId>` 180 秒熟稔冷却在推进 `post_combat_sec` 前用 `familiarityCheckTimeSec: preAdvanceTimeSec` 判定，命中冷却后实战经验按 `0.25x`（最低 1）、招式熟练按 `0.35x` 衰减，并展示大白话 `·招路渐熟`，且仅在产生实际收益（`expGain > 0 || skillGains.length > 0`）时写入冷却，避免无效败北/逃跑误锁。
   - **Patch B**：非胜局必须满足有效破防条件（直接命中 `totalDamage > effectiveTargetPdef || internalInjury > 0` 计入 `piercedHits >= 1`，并达到 `max(5, floor(fullEnemyHp * 0.02))` 有效伤害或造成内伤），彻底堵死低练度靠刮痧 1 点血刷高手经验/熟练度的套利。
3. **全 6 类战斗出口闭环与无双重计费**：
   - `spar_win`、`spar_loss`、`duel_win`（含不可杀与 `post_combat_choice` 放过/格杀两条分支）、`defeat`（含正派留命与回乡重整）、`fled`（切磋收手与决斗脱身）、`draw`（切磋/决斗平手）6 类出口全部接入统一结算。
   - `grantDuelRewardsInPlace` 已移除旧 `cs.exp_reward` 重复加经验逻辑，确保决斗不双倍发经验；全部切磋出口均先执行 `restoreSparVitalsInPlace` 再执行 `applyCombatGrowthInPlace`，严格保持 `preSpar` 气血/伤势/内力零变动不变量。
4. **出招遥测与招式熟练护栏**：
   - 普攻、0 命中架势绝招、单段/多段绝招、战中吸气、受击闪避/招架/硬吃与定身回合均已接入 `growthTrack` 遥测。
   - 熟练度结算严格先基本功后进阶武学，实时校验 `postBattleExp >= floor(lv^3 / 10)` 与 `lv < basicLv`，单场每门武学突破封顶 `+1` 级；触顶卡线精准停在 `threshold - 1` 且省略 `+0` 噪音，自动跳过未学会或 `knowledge` 类非实战武学。
5. **存档与向后兼容**：
   - `ActiveCombatState.growthTrack?: CombatGrowthTracker` 在 `state-types.ts`、`state-utils.ts` 深拷贝、`save.ts`（`isValidActiveCombat` 拒绝负数/畸形字段且完全兼容旧版无 `growthTrack` 的 `SaveEnvelope v1` / `WXM1` 战中存档）及 `reconcileStateWithRegistry`（剔除未知 skillId）中闭环无漏洞。

---

## 三、W1-2 武学卡点、传功师父引导与练功日志白话化核查

1. **硬门槛优先的直白卡点（`packages/engine/src/queries.ts:selectSkillsTextList`）**：
   - `practiceBlockReason` 与 `studyPotBlockReason` 严格按硬上限优先排序：`已满级` -> `已追平【${requiredBasicName}】（${reqBasicLv}级），请先升${requiredBasicName}` -> `需实战经验 ≥ ${expRequired}（当前 ${effExp}）` -> 练功专属条件（`有内伤，请先疗伤` / `缺${wLabel}类兵器` / `内力上限需 ≥ ${reqMaxFp}`），与 `cultivation.ts:practiceSkillInPlace`、`studyPotSkillInPlace` 执行逻辑严丝合缝，彻底消除玩家被次要原因误导的问题。
   - `selectSkillsTextList(state, reg, liveOverrides?)` 正确响应实时挂机经验叠加，在实战经验越过门槛的同一秒刷新可练/可学状态。
2. **传功师父指引（`resolveBestTeacherHint`）**：
   - 按活体可见 NPC 预建技能索引，并采用五档优先级排序（当前房可直接学 `500` > 当前房仅差潜能/银两/经验等可解卡点 `400` > 异地可直接学 `300` > 异地可解卡点 `200` > 已超上限 `120/80` > 条件不符如未入派 `60/20`，再按 `teacherId`/已到访/`max_level` 稳定决胜）。
   - 双师父同房与跨门派未入派长老场景处理准确，不再误导普通玩家去拜入派限定的高手，且 `teacherName / teacherNodeId / teacherNodeName / inCurrentRoom / maxLevel / state` 结构对 Wave 2 极简卡片非常友好。
3. **练功日志与战斗提示武侠白话化（`batch.ts`、`cultivation.ts`、`engine.ts`）**：
   - 彻底清除了 `潜能速练`、`静心速练`、`随后中断`、`随后停止`、`[第 1 次]`、`切磋无掉落` 等机翻/黑话/自我矛盾表述。
   - `mergeBatchSummaryWithStop` 把连续修炼结果与中止原因合并为一句自然顺畅的武侠大白话，无 Emoji、无魔法名词，契合原版英雄坛气质。

---

## 四、问题清单（分级）

- **P0（阻断）**：0 项
- **P1（需修复后签收）**：0 项
- **P2（非阻断建议，可按需纳入后续迭代或 Wave 2 关注）**：2 项

| 编号 | 级别 | 位置 | 问题描述与建议 |
|---|---|---|---|
| `V104-W1-D2-01` | P2 | `packages/engine/src/combat.ts:554-559, 582-587, 2868-2873` | **动用内功心法时的基本内功联动对称性**：玩家在战斗中出招/轻功/招架动用进阶武学时，系统会同步为对应基本功（如 `basic_sword`/`basic_dodge`/`basic_parry`）记 `+1` 权重；但装配非基本内功心法（如《归元吐纳功》）并触发加力、绝招耗内或战中吸气时，当前仅给该心法记 `+1`，未同步给 `basic_force` 记 `+1`。该行为不影响正确性、防刷安全与数值平衡（`basic_force` 仍可由打坐/拜师/不装心法时增长），仅属一处微小的武学联动对称性细节，后续可按需顺手补齐。 |
| `V104-W1-D2-02` | P2 | `apps/mobile-web` 构建产物（`check:pwa-artifacts -- --pwa`） | **Wave 2 包体硬上限余量预警**：Wave 1 引擎逻辑增量后，当前 `code_gzip9 = 184,111 B`，距 `184,320 B`（180 KiB）硬红线余量仅 **`209 B`**。请 Wave 2 前端严格落实 `#643` 中 W2-1/W2-2 的减法清单（物理删除武学 4 个筛选页签、4 行 `仅用基本功` 空槽、重复 `卸下` 按钮及人物/行囊冗余 DOM），确保终版 `code_gzip9` 压回 `<= 182,800 B`（保留 `>= 1.5 KiB` 安全缓冲）。 |

---

## 五、签收结论

- **`SIGN-OFF: PASS`**（Wave 1 达到领域保真、防套利闭环、白话体验与洁净门禁全部标准，放行进入 Wave 2）。
