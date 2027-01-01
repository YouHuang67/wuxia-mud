# `wuxia-mud` `v1.1.1` Wave 1 Round 1 复杂战斗对抗深挖与测试真实性审查报告

- **审查轮次**：Wave 1 Round 1 独立并发交叉审查
- **审查角色**：`v111-cr-adversarial`（专职复杂战斗 BUG 深挖与测试真实性对抗审查员；严格只读，零改动产品源码、YAML 与测试文件）
- **被审分支与交付**：`feat/v1.1.1-skills-ui-combat-ai`（基线 `main @ aba41d9`，交付 `#939`）
- **一手核验方法**：逐行审计 `packages/engine/src/{combat,auto,save,queries,stats,formulas,effects,engine,bounty,state-types,state-utils}.ts`、`packages/content-schema/src/{schemas,cli,types}.ts`、`scripts/check-balance.mjs`、两份新增单测与全部 `52` 招及 `20` 位 `master`/`boss` NPC 配置；编写独立临时脚本在真实引擎与真实 `wuxia-world.bundle.json` 上构造反例执行复现，并一手复跑 `@wuxia/content-schema`、`@wuxia/engine` 全部单测及 `pnpm content:balance-check`。

---

## 一、明确结论与签字裁决

- **签字裁决**：**`SIGN-OFF: REQUEST CHANGES`**
- **缺陷分级统计**：**`P0 = 0`** / **`P1 = 3`** / **`P2 = 2`**
- **核心判断**：
  1. **底线守稳（0 项 P0）**：全 `52` 招单体与 `14+` 多状态同场叠加均无 `NaN`/除零/负血/吸血破 `maxhp`/自伤联毒僵尸态；`anping-demo.bundle.json` 严格零改动且 SHA-256 锁定为 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`；`upsertCombatStatus` 底层非降级语义、Schema 四条强拒护栏、`save.ts` 严格校验与 `WXM1` 零值省略、以及全部 `20` 位 `master`/`boss` NPC 实测（含 `npc_p3_guixu_mingxin` 气血 `3000->3750`、`黑衣剑尊`、`沈青霜`、`李清漪`）均无永控、无秒杀、无无限续航、无平局。
  2. **但存在 3 项必须修复的 P1 真实缺陷**：
     - **`V111-ADV-P1-01`（定身免疫状态机幽灵态与并发失效）**：玩家侧 `playerStunImmunityRounds` 在 R2 跳过定身并挡下 R2 敌方出手后未清零，导致 **R3 全程战报与顶栏 HUD 均虚报 `自身回稳(1合)`**，玩家出手后却在 R3 敌方回合前被静默删除并**当场被敌再次定身**；且若敌方在同回合自定身跳过，该免疫从未抵挡过一次敌方攻击即被清除；
     - **`V111-ADV-P1-02`（`auto.ts` 伤害基准错位 + 内功攻击招修饰符错读）**：`baseNormalDmg0` 按 `fpPlus=0` 估算，而 Stage 4 绝招按 `evalFpPlus=1`（含 `+150` 余内加成）估算，导致 `L534` 收益门控彻底失效——敌处回稳免疫期（`enemyStunImmunityRounds=1`）仍把 `圆转牵丝`/`踏雪反擒` 空砸入免疫；敌 `0` 内力仍空放 `化气卸锋`（且持兵刃时错用兵刃 `kf_damage` 导致高估实际伤害）；空手高内残血敌跳过 Stage 1 稳杀反去吸气；
     - **`V111-ADV-P1-03`（测试真实性多处硬缺口）**：`v111-combat-ai-and-risk-guards.test.ts:L235-245` 声称测试敌 AI 感知 `playerStunImmunityRounds`，却**从未执行 `step(bossSt)` 且 0 断言**（删掉 `combat.ts:L1582` 生产判断依然全绿）；`L413-418` 声称测吸血与吸气受 `maxhp` 封顶，却**完全未测吸血**；另缺 `upsertCombatStatus` 命中前置断言与同强度续期/忽略/升级/异号共存矩阵、真敌定身/真自定身、`auto.ts` 免疫态/零敌内/缴械/零作弊回归用例。

---

## 二、缺陷分级清单（P0 / P1 / P2）

| 编号 | 级别 | 文件与行号 | 核心缺陷摘要 | 建议最小修复动作 |
| :--- | :--- | :--- | :--- | :--- |
| `V111-ADV-P1-01` | **P1** | [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1909-L1923)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1940-L2004)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1036-L1046) | `playerStunImmunityRounds` 在 R2 挡完敌方回合后残留至 R3，导致 R3 顶栏 HUD 与 R3 玩家回合战报虚报 `自身回稳(1合)` 却在同回合 R3 敌方出手时立即被定身（`WXM1` 亦持久化死字段）；若敌方同回合自定身跳过，免疫更在从未生效前被清除。 | 移出 `finishPlayerTurnInPlace:L1918` 的 `tickStunImmunity(c, true)`，改为在 `handleEnemyTurnInPlace` 非定身跳过分支完成敌方定身判定后、生成敌方回合 `frameSnapshot` 之前递减清零（同步修订 Spec v1.1 `§2 裁决 3.3` 与单测）。 |
| `V111-ADV-P1-02` | **P1** | [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L365-L434)、[auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L477-L554) | `baseNormalDmg0`（`fpPlus=0`）与 Stage 4 `rawEst`（`evalFpPlus=1`）口径错位达 `1.8x~4.5x`，击穿 `L534` 收益门控并压缩空手战术权重；且 `estimateDamage` 对 `化气卸锋`/`芳华润脉` 错用主攻槽 `kf_damage`（真实战斗 [combat.ts:L1242](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1242) 用绝招所属武功修饰符）。实测敌 `enemyStunImmunityRounds=1` 仍空放 `圆转牵丝`/`踏雪反擒`，敌 `0` 内力仍空放 `化气卸锋`，空手 `5000` 内面对 `120` 血残敌反去吸气。 | 计算同口径 `baseNormalDmgEval`（按合法 `1` 点加力估算）用于 Stage 1 `normalCanFinish`、Stage 3 残敌门控、Stage 4 `unit` 与 `L534` 收益门控；并将绝招所属 `skill.combat_modifiers` 传入 `estimateDamage` 对齐 `combat.ts:L1242,L1869`。 |
| `V111-ADV-P1-03` | **P1** | [v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L174-L246)、[v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L301-L326)、[v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L383-L418)、[v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L434-L525) | `L235-245` 敌 AI 免控感知测试为空壳（未 `step` 且 0 断言）；`L413-418` 宣称测吸血封顶 `maxhp` 却仅测吸气；`L301-325` 缺命中前置断言与同强度续期/忽略/升级/异号共存覆盖；缺真敌定身/真自定身、`!playerFirst`、`self_hp_cost_pct`+毒伤击杀、`auto.ts` 免疫态/零敌内/缴械/零作弊回归用例。 | 补全全部真实执行与强断言（详见第五节清单），确保删除任何一条防御分支均可使对应单测立刻变红。 |
| `V111-ADV-P2-01` | **P2** | [check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs#L358-L444)、[check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs#L1123-L1213) | `Gate-M6A` 未设胜率底线（胜率 `0%` 仍报绿）、7 流派全为持兵刃构筑（零纯空手样本，漏掉 `V111-ADV-P1-02` 空手回归）、未校验单合连续免合次数 `< 5`。 | 为 `Gate-M6A` 增胜率底线（如 `>= 75%`）、至少 1 套纯空手构筑（如逍遥赤煞爪/两仪柔拳）及单合 `freeInRound < 5` 断言。 |
| `V111-ADV-P2-02` | **P2** | [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L415)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1897)、[v111-schema-patches-and-guards.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts#L108-L193) | (1) `auto.ts:L415` 决斗无毒极低血时，`hpAfterSelfCost` 恒 `>= 1`，允许 Stage 1 用 `0.85x` 可被闪避/招架的 `血煞燃脉` 强压自身至 `1 HP`；(2) `combat.ts:L1897` 击杀回合仍向已倒地敌方追加 `敌定身/敌方破防` 状态标签（需注意保 RNG 序）；(3) Schema 测试未直接断言 `compileContentFromDir({ packIds: ['anping_demo'] }).bundle` 内存对象不含 `ui_guide` 键及独立 `skill_patches` 文件名识别。 | (1) Stage 1 决斗对 `self_hp_cost_pct > 0` 在 `hpRatio <= 0.30` 时要求残血留安全余量；(2) 视需求保留 RNG 序仅跳过已死目标状态写入；(3) 补 2 行 Schema 编译期断言。 |

---

## 三、专项对抗深挖一：52 招复杂战斗组合与定身免疫状态机

### 3.1 `V111-ADV-P1-01` 精确复现与根因剖析（定身免疫幽灵态）

- **代码定位**：
  - [combat.ts:L1730-L1740](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1730-L1740)（`consumeStunSkip`）
  - [combat.ts:L1909-L1923](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1909-L1923)（`finishPlayerTurnInPlace`）
  - [combat.ts:L1940-L2004](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1940-L2004)（`handleEnemyTurnInPlace`）
  - [combat.ts:L1036-L1046](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1036-L1046)（`buildFrameSnapshot`）
  - 下游消费面：[PureTextStatusHeader.tsx:L173-L181](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L173-L181)（将 `frameSnapshot.activeStatusLabels` 直接渲染为战中主卡绿标 `回稳 1合`）。
- **复现路径 A（常态 1 合敌定身 & 敌先手 `!playerFirst` 定身，100% 必现）**：
  1. R1 `黑衣剑尊`（或 `沈青霜`/`明心禅师`）施放 `柔剑缠锋`（`target_stun_rounds=1`）命中玩家，`playerStunRounds=1, playerStunFromTarget=true`；
  2. R2 玩家执行 `COMBAT_ATTACK`（跳过本合）：
     - `consumeStunSkip(c, true)` 将 `playerStunRounds` 归 `0` 并置 `playerStunImmunityRounds = 1`；
     - `finishPlayerTurnInPlace(..., wasStunSkip = true)` 保留 `playerStunImmunityRounds = 1`；
     - R2 敌方出手（被免疫拦截，未能再定身），敌方回合战报 `R2 block[1]` 的 `frameSnapshot.activeStatusLabels` 携带 **`自身回稳(1合)`**；
     - `advanceRoundBookkeeping` 推进至 **R3**，未清理 `playerStunImmunityRounds`；
  3. **R3 决策态实测现场**：`round = 3, playerStunRounds = 0, playerStunImmunityRounds = 1`，顶栏 HUD 此时亮着 **`回稳 1合`**（若此时导出 `WXM1` 亦会将该已失效字段写入存档码）；
  4. R3 玩家点击普攻：`R3 block[0]` 快照仍标 `自身回稳(1合)` -> 随后 `finishPlayerTurnInPlace:L1918` **在调用 `handleEnemyTurnInPlace` 之前立刻删除 `playerStunImmunityRounds`** -> 同回合 `R3 block[1]` `黑衣剑尊` 施放 `柔剑缠锋` **当场将玩家再次定身（`自身定身(1合)`）**！
  5. 敌方先手（`!playerFirst`，`seed=1` 对 `黑衣剑尊`）复现完全一致：R1 跳过定身并走完 R1 敌方回合后，R2 开局残留 `playerStunImmunityRounds = 1` 及 `自身回稳(1合)` 幽灵标签。
- **复现路径 B（敌方 2 合定身 + 次合自定身爆发，免疫 0 次生效即消失）**：
  1. R1 `黑衣剑尊` 施放 `圆转牵丝`（`target_stun_rounds=2`），R2 `黑衣剑尊` 施放 `云水连环剑`（`self_stun_rounds=1`）；
  2. R3 玩家定身归 `0` 获 `playerStunImmunityRounds=1`，同回合 `黑衣剑尊` 因自定身跳过（未攻击）；
  3. R4 玩家看到 HUD `自身回稳(1合)` 后正常出招，`finishPlayerTurnInPlace:L1918` 在敌方行动前删去免疫，`黑衣剑尊` 于 R4 立即定身玩家——该 `1` 回合免疫自始至终未挡下过任何一次敌方出手。
- **对比与最小根治方案**：
  - 敌方侧 `enemyStunImmunityRounds` 完全对称且诚实（R1 敌跳过置 `1` -> R2 玩家回合真实挡定身 -> R2 敌方正常出手前 `L1968` 清零 -> R3 开局干净无假标签）；
  - 玩家侧失真的根因在于回合内「我先敌后」：玩家免疫防的是**敌方出手**，却挂在了下回合玩家出手前递减。
  - **推荐修复**：移除 `finishPlayerTurnInPlace:L1918` 的 `tickStunImmunity(c, true)`，改为在 `handleEnemyTurnInPlace` 的非定身跳过分支中，待敌方 `chooseEnemyAiActiveMove` 与 `applyMoveStatusesAndStuns`（即定身免疫读取与战报注记）完成后、在敌方回合最终 `frameSnapshot` 定格前执行 `tickStunImmunity(c, true)`。修复后：
    - R2 玩家跳过块正常呈现 `自身回稳(1合)`；R2 敌方回合读取 `playerStunImmunityRounds === 1` 挡下定身并在回合末清除，R3 开局 0 幽灵标签、0 死字段入 `WXM1`；
    - 路径 B 中因 R3 敌方跳过未进非定身分支，R4 玩家免疫真实保留并挡下 R4 敌方定身；
    - 玩家 4 条耗合路径（普攻/绝招/平衡吸气/逃跑失败）统一必经 `handleEnemyTurnInPlace`，免合绝招与 `classic_free` 吸气不触发敌方回合，仍保持 0 泄漏与 0 提前清除（同步微调 Spec v1.1 `§2 裁决 3.3` 与单测）。

### 3.2 已实测通过的高危战斗边界（验证无 BUG）

以下边界均已通过真实 `wuxia-world.bundle.json` 与 `@wuxia/engine` 实跑核验通过：

| 对抗检查项 | 实测构造与结果 | 结论 |
| :--- | :--- | :--- |
| **全 52 招单体执行 + 14 招免合冷却夹紧** | 遍历全部 `52/52` 门派/武馆绝招逐一装配并真实施放（含内伤态），`errors = 0`；全部 `14` 招 `consumes_turn: false` 在 `selectCombatTextDeck` 均精确夹紧显示 `cooldown_rounds` 且即时 `WXM1` 编解码通过。 | **PASS** |
| **多状态全栈叠加（14+ 状态双端并存）** | 同时对敌我注入 `pdef(+30/-16)`、`atk(+16/-14)`、`hit(+14/-20)`、`eva(+22/-16)`、`phantom_dodge(+35)`、`str(+16/-12)`、`agi(+12/-10)`、`disarm`、`poison(28)` + 内伤 + 本命 `寒毒` 剑；核验 `evaDelta = min(55, 22+35) - 16 = 41` 仅封顶正增益、`pdefDelta = 14`、`atk/hit/eva >= 0`、`str/agi/int >= 1`，0 `NaN`/下溢。 | **PASS** |
| **缴械与定身阻断副效果** | 缴械态强放 `act_lingxue_dianxing` 被拒（`你已被缴械...`），`hasWeapon = false`、`customSpec` 为 `null`（`归元`/`寒毒` 不触发），自动降级拳脚招 `act_chisha_ranmai` 正常生效；定身态 `COMBAT_SPECIAL`、`COMBAT_FLEE`（决斗）、`COMBAT_SWITCH_SKILL`、`AUTO_EQUIP_BEST`、`balanced` 吸气全部拒收。 | **PASS** |
| **多段中途击杀短路** | 遍历全部 `hits >= 2` 绝招（含 6 段 `寒梅点星`）对 `1 HP` 敌实测：`runMultiHitLoop:L1650` 在第 1 击击杀后立即 `break`，仅扣 `1` 次 `fpPlus`，不继续扣血/吸血/触发词条。 | **PASS** |
| **吸血封顶与自伤+毒伤防僵尸态** | 内伤态（`maxhp = 60% fullHp`）施放 `血煞燃脉`（`shc=0.08, ls=0.5`），`hp` 严格不超过 `maxhp`；`20 HP` 施放 `血煞燃脉` 强制闪避后叠加 `50` 毒伤实测 4 条路径：互毒同死进 `post_combat_choice` 且 `hp=1`、决斗毒死恶敌正确回乡满血脱战、决斗毒死正道留情 `hp=1` 脱战、切磋毒死正确复原 `preSpar` 脱战——**0 僵尸态**。 | **PASS** |
| **自定身不白嫖免疫** | 实测 `守碑雪豹` 战中玩家 R1 施放 `寒梅点星`（`self_stun_rounds=1`）-> R2 跳过归 `0` 未获免疫 -> R2 敌合法施放 `踏雪反擒`（`target_stun_rounds=2`）生效 -> R4 归 `0` 获免疫，链路完整。 | **PASS** |
| **`upsertCombatStatus` 4 象限与战报真实性** | 实测同强同合忽略（`20@3r` 撞 `20@3r` 不改 `sourceName` 不出假战报）、同强更长续期（`20@1r` 撞 `20@3r` 更新 `sourceName` 与战报）、强覆弱（`30@3r` 覆 `20@3r`）、弱长不降强短（`16@2r` 撞 `30@1r` 与 `-8@3r` 撞 `-16@1r`）、同属性异号共存（`player:pdef` 与 `player:pdef:neg` 并存）均 100% 真实无假报。 | **PASS** |
| **战中存档与 `WXM1` 往返** | 在 `!playerFirst` 敌定身态及 `enemyStunImmunityRounds = 1` 态分别执行 `serializeSaveEnvelope`/`deserializeSaveEnvelope`、`encodeSaveCode`/`decodeSaveCode` + `reconcileStateWithRegistry`，`playerStunFromTarget` 与 `enemyStunImmunityRounds` 完整保留并正确拦截次回合定身。 | **PASS** |

---

## 四、专项对抗深挖二：自动战斗 6 阶段 AI 与 20 位 `master`/`boss` 敌方 AI

### 4.1 `V111-ADV-P1-02` 精确复现与根因剖析（`auto.ts` 伤害基准与修饰符错位）

- **代码定位**：
  - [auto.ts:L365-L397](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L365-L397)（`atkMods` 与 `estimateDamage`）
  - [auto.ts:L404-L434](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L404-L434)（`baseNormalDmg0` 与 Stage 1 稳杀）
  - [auto.ts:L477](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L477)（`unit = Math.max(baseNormalDmg0, 120)`）
  - [auto.ts:L506-L515](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L506-L515)（`evalFpPlus = 1` 估算 `rawEst`）
  - [auto.ts:L534](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L534)（收益门控 `effEstDmg <= baseNormalDmg0 * 1.12`）
  - 对照真实战斗：[combat.ts:L1242,L1869](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1242)（按绝招所属 `skill.combat_modifiers` 计算，而非 `attackSlot.activeSkill`）。
- **4 组一手执行反例（均在 `wuxia-world.bundle.json` 上实跑复现）**：
  1. **敌 `0` 内力空放 `化气卸锋`（空手与持兵刃双复现）**：
     - 场景：装备 `两仪归元功`（200 级），对 `玄微真人` 且 **`enemyFp = 0`**（`usefulDrain = false`）；
     - 实测返回：空手返回 `{ kind: 'special', activeId: 'act_liangyi_huaqi', fpPlusOverride: 160 }`；持 `两仪清微剑` + `清风剑法`（`流云疾刺` 冷却中）返回 `{ kind: 'special', activeId: 'act_liangyi_huaqi', fpPlusOverride: 1 }`；
     - 根因：`baseNormalDmg0` 按 `fpPlus=0` 算不含 `+150` 余内加成，而 `effEstDmg` 按 `evalFpPlus=1` 算含 `+150` 加成，导致 `effEstDmg >> baseNormalDmg0 * 1.12` 彻底击穿 `L534`；且持剑时错用剑法 `kf_damage` 高估内功招伤害（真实战斗 `化气卸锋` `kf_damage=0`，输出甚至低于 1 点加力普攻，却白耗 `45` 内力与 `3` 合冷却）。
  2. **敌处回稳免疫态仍把长冷却控招空砸入免疫**：
     - 场景：装备 `两仪柔拳`（`柔劲暗涌` 冷却中，仅 `圆转牵丝` 就绪，55 内 / 4 合冷 / `1.1x`）或 `朔风擒拿手`（`踏雪反擒`，38 内 / 4 合冷 / `1.25x`），设 **`enemyStunImmunityRounds = 1`**（`grantsControl = false`）；
     - 实测返回：仍然返回 `{ kind: 'special', activeId: 'act_liangyi_qiansi', fpPlusOverride: 60 }` 与 `{ kind: 'special', activeId: 'act_lingxue_fanqin', fpPlusOverride: 60 }`！本应靠 `L534` 拦截留待下回合敌方免疫消退后控场，却因基准错位白白空放。
  3. **空手高内面对残血敌跳过 Stage 1 稳杀反去吸气**：
     - 场景：空手 `两仪柔拳` + `5000` 内力，决斗中玩家 `45%` 血、敌剩 `120 HP`（真实 1 点加力普攻期望伤害 `~183` 可一击收割）；
     - 实测返回：`{ kind: 'inhale' }`——因 `baseNormalDmg0` 按 `fpPlus=0` 仅得 `~41`，Stage 1 误判无法收割而浪费回合吸气白挨打。
  4. **空手构筑 Stage 4 战术权重整体缩水**：
     - 当 `两仪柔拳` 双招均就绪且敌**未免疫**定身时，`unit = max(41, 120) = 120` 远低于真实 1 点加力普攻伤害 `~183`，导致 2 合定身 `圆转牵丝` 的 `grantsControl` 加权（`1.8 * 120 = 216`）被压过，反选纯伤 `柔劲暗涌`。

### 4.2 `auto.ts` 其余边界矩阵复核

| 场景 | 实测结果 | 判定 |
| :--- | :--- | :--- |
| **零作弊不变性** | 克隆 `wuxia-world` 将 `楚寒江` 隐藏 `pdef/eva/atk/hit/enemyFpPlus` 全部改至 `250`（保持境界感知与公开头不变），决策与原世界 `100%` 全等。 | **PASS** |
| **0 内力** | 切磋/高血返回 `{ kind: 'attack', fpPlusOverride: 0 }`；决斗 `20%` 血返回 `soft_pause`（不空放吸气/绝招）。 | **PASS** |
| **单免合 / 双免合 / 三免合+免合吸气（4 免合满配）** | `classic_free` 切磋同时装配 `凝掌成锋`+`迷烟障目`+`踏影留痕` 且 `55%` 血，单回合确定性依次执行 `inhale -> 凝掌成锋 -> 迷烟障目 -> 踏影留痕 -> attack` 并顺利进入第 2 回合，0 死循环、0 重复空放。 | **PASS** |
| **满血有内伤** | 外血 `hp === maxhp` 且内伤至 `80%/50%/44%/39%/29% fullHp`：`>=40%` 不误吸气正常出招，`39%` 与 `29%` 正确触发决斗 `soft_pause`。 | **PASS** |
| **切磋敌满血 vs 75% 血** | `balanced` 切磋玩家 `30%` 血：敌 `100%` 血时不出吸气（先放 `镇岳刚气` 防拖局）；敌 `75%` 血时触发 `{ kind: 'inhale' }`。 | **PASS** |
| **被缴械** | 持刀被缴械后自动过滤兵刃绝招，切换合法拳脚绝招 `act_wuguan_bengshou` 且 `step` 接受。 | **PASS** |
| **中毒低血（全 52 招无驱毒绝招）** | 核验全 52 招确无驱毒招；决斗中毒低血严格触发 `soft_pause`（守护 `v100:L542-546`）；自伤招 `血煞燃脉` 在 Stage 4 决斗严格联扣 `poisonDmg` 拦截 `<= 30%`（Stage 1 极低血无毒场景记为 `V111-ADV-P2-02`）。 | **PASS（附 P2）** |

### 4.3 全 20 位 `master` / `boss` NPC 敌方 AI 压测结果

在 `wuxia-world.bundle.json` 上对全部 `20` 位 `ai_profile !== 'basic'` NPC 开展 `COMBAT_AUTO_TURN` 全流派多模式对抗压测（覆盖 `280+` 场全 NPC 扫描 + `210` 场重点 Boss/掌门专项压测，含 7 流派与轻/重/中甲）：

- **全部 20 位 NPC 槽位解析核验**：无任何 NPC 借助 `parrySkill` 越权调用非主攻槽绝招（`extraParryActives = false` 全 20/20）；所有持兵刃 Boss 被缴械后合法退回空手武功且扣除兵器属性后安全夹紧 `>= 0`。
- **关键高危对象一手实测数据（7 流派 × 6 种子 = 42 场/对象）**：
  - **`npc_p3_guixu_mingxin`（明心禅师，调血 `3000 -> 3750`，决斗 + 3 药）**：胜率 **`39/42 (93%)`**，0 平局，敌单回合峰值爆发 `749`（`42.1% fullHp`），敌续航回血 `0`，无秒杀/永控；
  - **`npc_p3_guixu_shadow`（黑衣剑尊，决斗 + 3 药）**：胜率 **`42/42 (100%)`**，0 平局，敌单回合峰值爆发 `700`（`39.3% fullHp`），无永控（最大连续敌定身跳过 `2` 合）；
  - **`npc_p3_jianlu_shen_qingshuang`（沈青霜，Lv110 中期切磋）**：胜率 **`41/42 (98%)`**，0 平局，敌单回合峰值爆发 `145`（`24.9% fullHp`），无异常；
  - **`npc_p3_huajian_li_qingyi`（李清漪，切磋）**：胜率 **`42/42 (100%)`**，0 平局，敌单回合峰值爆发 `905`（`50.8% fullHp`），实测 **`maxHeal = 0`**（因 `芳华润脉` 评分 `81` 远低于 `落霞连鞭`/`长袖拂兵`/`霓裳轻身` 且冷 4 合，无无限续航漏洞）；
  - **`npc_p3_xuanying_xie_wuying`（谢无影，切磋含轻甲流派）**：胜率 **`41/42 (98%)`**，0 平局，轻甲下敌 `沧溟三叠刀` 单回合峰值 `1058`（`59.4% fullHp`），高爆发但未构成不合理秒杀；
  - **`npc_p3_liuling_shuanglang_chief`（霜狼毒手）**：最大累计吸血 `327`（仅 `16%` 自身血量），无无限续航。
- **全 20 位 NPC 汇总**：`draws = 0`、`anomalies = 0`、单回合最大免合数 `3`（`< 5`）；唯一观察到的 `maxPStun = 3`（`守碑雪豹` `seed=91001`）经逐回合回放证实为「玩家自放 `寒梅点星` 自定 1 合 -> 敌合法接 `踏雪反擒` 定 2 合」，符合规则设计，非永控漏洞。

---

## 五、专项对抗深挖三：测试真实性与冻结包审计

### 5.1 `anping-demo.bundle.json` 绝对冻结核验（PASS）

- 磁盘文件 `packages/content-schema/dist/anping-demo.bundle.json` 实算 SHA-256 = **`BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`**，与 Spec v1.1 红线 2 逐字符全等；
- `git diff main -- content/core/ content/packs/anping_demo/ apps/ vite.config.ts pnpm-lock.yaml` 严格为空；
- 一手在 WSL 复跑结果：`@wuxia/content-schema` 全部测试 PASS、`@wuxia/engine` 全部测试 PASS、`pnpm content:balance-check` 输出 `[BALANCE-GATE-OK]`（`680` 场 / `0` 平局 / `0` 异常）。

### 5.2 两份新增单测与 `Gate-M6A` 逐条真实性审计

1. **[packages/content-schema/tests/v111-schema-patches-and-guards.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts)**：
   - **总体真实可靠**（真编译、真校验、0 浅层 mock），准确覆盖 4 条 `RISK-CBT-02/03/04` 强拒与正边界、`anping-demo` 磁盘 SHA-256 与键省略、`wuxia-world` `37` 门 `52` 招与 `定岳双推`、多包 `ui_guide` 覆写与重复 `add_actives` 拒绝；
   - **P2 补强点**：补充断言 `compileContentFromDir({ packIds: ['anping_demo'] }).bundle` 内存对象不含 `'ui_guide'` 键，以及独立 `skill_patches` 文件名识别。
2. **[packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts)**（对应 **`V111-ADV-P1-03`**）：
   - **`L235-245`（假绿空壳块）**：仅构造 `bossSt` 并赋值 `playerStunImmunityRounds = 1`，随后克隆为 `enemySelfStun` 并置 `enemyStunRounds = 1` 跳过敌方回合，**从未触发 `chooseEnemyAiActiveMove` 对 `playerStunImmunityRounds` 的判断**。必须构造双招均就绪的 `boss`（如 `明心禅师` `破军震岳` vs `破军冲阵`），实跑对比 `playerStunImmunityRounds = 0`（选 `破军震岳`）与 `= 1`（避开定身加权改选 `破军冲阵`）！
   - **`L413-418`（名实不符）**：注释称验证吸血与吸气受 `maxhp` 封顶，实际只测了 `COMBAT_INHALE`，须补充实放 `血煞燃脉`/`芳华润脉` 及 `嗜血劲` 普攻吸血并断言 `hp <= maxhp < fullHp`。
   - **`L301-325`（缺命中前置断言与象限不全）**：须在 `for` 循环后加 `expect(landed).toBe(true)` 防止全闪避假绿；并补齐同强度续期、同强度忽略、强覆弱、正负异号共存 4 条断言。
   - **`L174-225`（缺真实施招端到端）**：须用真实施放 `self_stun_rounds = 1` 绝招验证不置 `*StunFromTarget` 且次合可被敌合法定身；用真实敌施放 `target_stun_rounds`（含 `!playerFirst`）验证置 `playerStunFromTarget = true` 且在免疫期输出 `你气机回稳，暂免定身`。
   - **`L383-389`（断言过弱）**：补断言 `oneHpRes.nextState.player.hp >= 1`，并新增自伤 + 同回合毒伤致死（含互毒同死）确认无 `hp <= 0` 僵尸态。
   - **`L434-525`（`auto.ts` 核心边界漏测）**：补齐 `enemyStunImmunityRounds = 1`、`enemyFp = 0`（`化气卸锋`）、缴械态、0 内力、满外血有内伤、Stage 1 致死绝招择优、零作弊隐藏属性扰动不变性。
3. **[scripts/check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs#L1118-L1213)（`Gate-M6A`，对应 `V111-ADV-P2-01`）**：
   - `L314` 修复准确；`simulateAutoBout` 能真实拦截切磋非法 `soft_pause` 与 `NaN`/不终止；
   - 但缺胜率底线断言、缺纯空手流派样本、缺单合 `freeInRound < 5` 断言，建议在 Wave 1 返修中一并加固。

---

## 六、签字放行条件

请修复全部 **3 项 P1（`V111-ADV-P1-01`、`V111-ADV-P1-02`、`V111-ADV-P1-03`）** 并建议顺手收口 **2 项 P2（`V111-ADV-P2-01`、`V111-ADV-P2-02`）**，全量跑绿单测、平衡门禁与包体红线（`code_gzip9 <= 183,950 B`）后回交复验，通过即签发 **`SIGN-OFF: PASS`**。
