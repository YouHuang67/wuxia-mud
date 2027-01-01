# `wuxia-mud` `v1.1.1` Wave 1 战斗引擎混沌模糊压测与不变量验真报告

- **压测角色**：`v111-fuzz-verifier`（专职 5,000+ 场复杂战斗混沌模糊压测与不变量验真工程师；严格只读仓库源码/YAML/测试，零产品文件改动）
- **被测分支与基线**：`feat/v1.1.1-skills-ui-combat-ai`（Wave 1 R2 返修交付 `#953`）
- **运行环境与真实调用链路**：WSL `Ubuntu-24.04` / `Node.js v22.22.3` / `tsx` 直调真实 `@wuxia/engine`（`packages/engine/src/index.ts`）与真实世界包 `packages/content-schema/dist/wuxia-world.bundle.json`（严格校验 `strictPureWuxiaGates: true`）
- **报告独占路径**：`docs/reviews/v1.1.1/fuzz-wave1-report.md`

---

## 一、明确结论与签字裁决

- **签字裁决**：**`FUZZ-SIGN-OFF: PASS`**
- **不变量违例统计**：**`INV-1 = 0` / `INV-2 = 0` / `INV-3 = 0` / `INV-4 = 0` / `INV-5 = 0` / `INV-6 = 0` / `INV-7 = 0`**
- **实测总规模**：
  - **主五套件混沌压测（`fuzz-wave1`）**：**`7,000` 场**、**`65,717` 回合**、**`138,768` 次 `step()`**、**`95,794` 次 `chooseBestCombatDecision()`**、**`24,046` 次 `SaveEnvelope v1` + `24,046` 次 `WXM1` 战中存取档往返**（耗时 `61.36s`）；
  - **三组高密度专项对抗探针**：额外 **`840` 场**（`500` 场高频定身/免控 + `500` 次零作弊隐藏属性扰动、`200` 场玩家侧回稳 + Path B 强迫定身、`140` 场 48% 内伤高内力平衡决斗吸气陷阱探测）、**`21,500+` 回合**、**`10,002` 次定身/免疫关键态存取档往返**；
  - **合并总验真规模**：**`7,840` 场战斗**、**`87,217+` 回合**、**`34,048` 组双轨（`68,096` 次）战中存取档比特等价校验**，**`0` 未捕获异常、`0` 违例**。

---

## 二、覆盖矩阵与真实统计

### 2.1 主压测五套件分解（`7,000` 场 / `65,717` 回合）

| 套件 | 场次 | 确定性种子起点 | 覆盖目标与驱动方式 | INV-1..7 违例 | 200 合平局数 |
| :--- | ---: | :--- | :--- | ---: | ---: |
| `cross_sect`（随机跨派混搭） | 2,200 | `111,000,000 + i*7919 + 17` | 6 派 + 散人 + 无门派、纯空手与剑/刀/棍/鞭 + 4 词条本命兵、双/三免合、多定身、自损+吸血、全异常混搭、低血/0 内/内伤/中毒开局；随机出招/战中换招/吸气 + 45% 回合并发探测 `INV-5` | `0` | `0` (`0.00%`) |
| `pure_auto`（纯 `COMBAT_AUTO_TURN`） | 2,200 | `222,000,000 + i*7919 + 17` | 每回合调用真实 `chooseBestCombatDecision` + `step(COMBAT_AUTO_TURN)` 与等价手操命令双校验（决斗合法 `soft_pause` 时由模拟玩家解毒/吃药/逃跑/普攻接管；切磋严禁 `soft_pause`） | `0` | `0` (`0.00%`) |
| `mixed_chaos`（混合混沌 + 战中存读档） | 1,100 | `333,000,000 + i*7919 + 17` | 随机穿插 `COMBAT_SWITCH_SKILL`、`AUTO_EQUIP_BEST`、`COMBAT_FLEE`、`COMBAT_INHALE`、`COMBAT_USE_ITEM`、`COMBAT_SPECIAL`、`COMBAT_ATTACK`、`COMBAT_AUTO_TURN`、`EQUIP_ITEM`、`SET_FP_PLUS`、`COMBAT_POST_CHOICE` 与动态悬赏目标；每 3 合及高危状态态执行双轨存读档往返 | `0` | `0` (`0.00%`) |
| `adversarial_extremes`（极限边界自动局） | 500 | `444,000,000 + i*7919 + 17` | 聚焦 `stun_tank_marathon`、`draw_probe_injured_tank`（`45%..49% fullHp` 内伤 + 1.5~3 万内力）、三免合、`寒梅点星` 6 段、自损吸血、毒开局 + 双轨存读档 | `0` | `2`（见第三节 `INV-7`） |
| `torture_suite`（专项高危折磨套件） | 1,000 | `555,000,000 + i*7919 + 17` | 400 场高血定身/Path B 马拉松 + 200 场缴械/`classic_free` 战中换兵 + 200 场 10+ 状态全栈叠加 + 200 场全 49 门武功/满背包/溢出仓/悬赏/1 血/0~65535 内膨胀态 | `0` | `2`（见第三节 `INV-7`） |
| **主套件合计** | **7,000** | — | **全模式、全流派、全 52 招、全 25 名 `master`/`boss` + 34 名普通 NPC + 94 场动态悬赏** | **`0`** | **`4` (`0.0571%`)** |

### 2.2 关键维度全量覆盖核验（一手统计）

| 覆盖维度 | 实测覆盖数据 | 结论 |
| :--- | :--- | :--- |
| **全部门派 / 散人** | `sect_bagua: 887`、`sect_huajian: 823`、`sect_chilian: 861`、`sect_xuanying: 926`、`sect_xuanzhen: 854`、`sect_lingxue: 924`、`sect_xiaoyao: 849`、无门派 `none: 876` | 全 6 派 + 散人 + 无门派均衡覆盖 |
| **空手与四类兵刃 + 本命神兵** | 纯空手 `2,813` 场；剑 `1,272`、刀 `963`、棍杖 `945`、鞭 `1,007`；本命神兵 4 词条全覆盖（追星 `219`、流风 `241`、归元 `213`、寒毒 `239`） | 100% 覆盖 |
| **全 52 门派/武馆绝招** | 玩家实放 **`52 / 52`**（缺口 `0`）；敌方 AI 实放 `43` 招；`寒梅点星` 携【寒梅玉简】触发 6 段连击 **`456`** 次 | 52/52 100% 命中 |
| **全 25 名 `master`/`boss` 与普通 NPC** | `master`/`boss` **`25 / 25`**（含黑衣剑尊、明心禅师、六派掌门、六岭头目、守碑雪豹、沈青霜、楚寒江等）、普通 `basic` NPC **`34 / 34`**、动态悬赏目标 **`94`** 场 | 100% 超集覆盖（要求 `>= 20` 名 `master`/`boss`） |
| **战斗模式 / 先后手 / 自由度** | `spar: 3,203` vs `duel: 3,797`；`balanced: 3,610` vs `classic_free: 3,390`；`playerFirst: 3,558` vs `!playerFirst: 3,442` | 接近 1:1 均匀覆盖 |
| **战中丹药与战后决断** | 全部 **`7 / 7`** 战中可用丹药实测使用（金创药/凝气散/九转续命丹/清心解毒丹/生肌玉露膏/回元凝露散/回阳玉髓丹）；战后 `post_combat_choice` 覆盖 `spare: 232` / `kill: 198` | 100% 覆盖 |
| **高频特殊机制实触发** | 缴械态触发 `1,765` 回合次；互毒/毒发终局 `86` 次；合法决斗 `soft_pause: 5,399` 次；切磋非法 `soft_pause: 0` 次 | 全部高危分支实打实触发 |
| **结局分布（7,000 场）** | `victory: 1,788`、`defeat: 1,650`、`spar_loss: 1,478`、`fled: 1,078`、`spar_win: 1,002`、`draw_200: 4`（`unknown: 0`） | 100% 确定性终局 |

### 2.3 三组高密度专项对抗探针统计（额外 `840` 场）

为弥补纯随机分布中极罕见状态交叠密度不足的问题，额外运行三组针对性专项折磨脚本：

| 专项探针脚本 | 规模 | 核心命中指标 | 违例数 |
| :--- | :--- | :--- | ---: |
| `fuzz-targeted-torture`（高频双端定身 + 零作弊探针） | `500` 场 / `17,500` 回合 | `!playerFirst` 首合被敌定身 **`100`** 次、敌方回稳免疫拦截 **`1,533`** 次、定身/免疫态双轨存读档 **`8,339`** 次、隐藏属性扰动（`pdef/eva/atk/hit/fp_plus -> 250`）零作弊校验 **`500 / 500`** 全等 | **`0`** |
| `fuzz-player-imm-pathb`（玩家侧强制回稳 + Path B 专项） | `200` 场 / `4,000` 回合 | 玩家真实被敌定身 **`612`** 次、`你气机回稳，暂免定身` 实测拦截 **`424`** 次、Path B（敌定身跳过保留我方 1 合回稳）保留 **`222`** 次、Path B 跨回合后实际挡下敌方定身 **`82`** 次、免疫态双轨存读档 **`1,663`** 次 | **`0`** |
| `probe-inhale-trap`（48% 内伤高内力平衡决斗探测） | `140` 场（7 组对手 × 20 种子） | 测试 `maxhp = 48% fullHp` + `3,000~8,000 FP` 平衡决斗是否触发无限吸气拖平：实测最高连吸 `4` 次（随后因内伤加重触发合法 `soft_pause` 或反杀获胜），**`draws = 0`** | **`0`** |

---

## 三、七条死不变量逐条验真明细

### INV-1（数值与生存完整）— **PASS (`0` 违例)**
- 跨全部 `7,840` 场、`160,000+` 次 `step()` 及 `selectCombatTextDeck` / `resolveCombatEffectivePlayerProfile` / `summarizeCombatStatuses` 调用：**`0` 未捕获异常**。
- 每回合及战后逐拍断言 `hp / maxhp / fullHp / fp / maxfp / mp / maxmp / enemyHp / enemyMaxHp / enemyFullHp / enemyFp / enemyMaxFp` 均为有限整数、`0 NaN`、`0 Infinity`、`0` 负上限、严格满足 `1 <= hp <= maxhp <= fullHp`、`0 <= enemyHp <= enemyMaxHp <= enemyFullHp`、`0 <= fp <= maxfp`、`0 <= enemyFp <= enemyMaxFp`。
- 含 `1 HP` 施放 `血煞燃脉`（`self_hp_cost_pct=0.08`）、`86` 次毒发终局（含互毒同归）、正道留情、决斗战败回乡、切磋 `preSpar` 精准复原，**`0` 僵尸态 `hp <= 0`**。
- 全部被拒命令（`accepted === false`）均验证除单调 `eventSeq`（用于生成系统警示 `TextBlock`）外，其余全部战斗/角色/PRNG 状态 **`100%` 零静默变更**。

### INV-2（零永控与零幽灵回稳）— **PASS (`0` 违例)**
- 核验范围：主压测 `7,000` 场 + 专项定身/Path B 折磨 `700` 场（累计 `612+` 次玩家被敌定身、`100` 次 `!playerFirst` 首合定身、`424+` 次玩家回稳挡定身、`1,540+` 次敌方回稳挡定身、`229` 次 Path B 保留与 `82` 次 Path B 次合实挡）。
- 连续被敌方 `target_stun_rounds` 定身跳过次数最大严格为 **`2`**（绝不超过单招 `target_stun_rounds` 上限，绝不在已有定身时被续期）；敌方被我方连续定身跳过最大亦严格满足上限。
- 玩家侧 `playerStunImmunityRounds` 在 R2/Path B 挡下 1 次敌方正常回合后，于敌方回合 `frameSnapshot` 构建前立刻清零（`0` 次残留、`0` 次在 `frameSnapshot.activeStatusLabels` 出现幽灵 `自身回稳(1合)`、`0` 次虚报回稳后当场被敌定身）；且敌定身跳过（Path B）及玩家免合架势均不会误清该护盾。
- 敌方侧 `enemyStunImmunityRounds` 完全对称且 `chooseEnemyAiActiveMove` 亦在 `500` 场常规高命中战中主动感知我方回稳状态，避开向免疫态空砸控招。

### INV-3（零免合无限循环）— **PASS (`0` 违例)**
- 在 `pure_auto`（2,200 场）及 `adversarial_extremes`（500 场）含 `classic_free` 三免合满配（`凝掌成锋` + 轻功免合 + 内功免合 + 免合吸气）极端场景下，单回合内 `COMBAT_AUTO_TURN` 最大连续免合次数实测为 **`4`**（严格 `< 5`），第 5 拍必定进入耗合攻击/绝招推进回合；全 `7,840` 场 **`0` 死循环、`0` 未终止战局**。

### INV-4（状态桶严密性）— **PASS (`0` 违例)**
- 全程每拍校验 `activeStatuses`：
  - **`0` 残留 `remainingRounds <= 0`**；
  - **`0` 极性错乱**（每个条目 `id` 严格匹配 `${side}:${kind}${delta < 0 ? ':neg' : ''}`，无重复桶 ID，正负同属性安全共存）；
  - **`0` 强状态被弱状态降级或缩时**（含 `200` 场 10+ 状态全栈预注入叠加战，确认 `太和护脉 pdef+30` 不被 `芳华润脉 pdef+16` 降级、`裂石穿云 pdef-16` 不被 `崩拳破势 pdef-8` 降级、同强度不缩短持续回合、`清心解毒丹` 仅清负面中毒不误删增益）；
  - **`eva` 正增益叠加严格封顶 `MAX_STATUS_EVA_BUFF (55)`**（`eva +22` + `phantom_dodge +35` 叠加正增益净值始终 `<= 55` 且不吞没负向 `eva -16` 减益；`pdef` 正增益亦严格 `<= MAX_STATUS_PDEF_BUFF (35)`）。

### INV-5（`auto.ts` 与 `combat.ts` 零契约漂移）— **PASS (`0` 违例)**
- 累计执行 **`95,794`** 次 `chooseBestCombatDecision()` 契约核验（覆盖所有 5 套件随机/极限/缴械/定身/低血/0 内/内伤/中毒/错配兵刃状态）：
  - **纯确定性与零 PRNG 污染**：`95,794 / 95,794` 两次调用结果深度全等，且 `rngState` 零变动；
  - **零契约漂移**：当返回非 `soft_pause` 指令（`inhale` / `special` / `attack`）时，喂给 `step(COMBAT_AUTO_TURN)` **与** 等价手操指令（`COMBAT_INHALE` / `COMBAT_SPECIAL` / `COMBAT_ATTACK`）**100% 全部 `accepted === true`，`0` 次 `REJECTED`**；
  - **切磋零非法暂停**：全 `3,203` 场切磋 `softPauseSparCount = 0`；
  - **零隐藏属性作弊**：`500 / 500` 次将敌方隐藏 `pdef/eva/atk/hit/fp_plus` 全部篡改为 `250` 后，AI 决策与原世界 `100%` 逐字段全等。

### INV-6（战中存读档零漂移）— **PASS (`0` 违例)**
- 累计执行 **`34,048` 次 `SaveEnvelope v1`（`serializeSaveEnvelope -> deserializeSaveEnvelope -> reconcileStateWithRegistry`）** 与 **`34,048` 次 `WXM1`（`encodeSaveCode -> decodeSaveCode -> reconcileStateWithRegistry`）** 战中往返（其中 `10,002` 次精确落在定身/`*StunFromTarget`/`*StunImmunityRounds`/Path B 活跃回合，并覆盖 `post_combat_choice`、动态悬赏、`preSpar`、10+ 状态栈、全 49 门武功与本命神兵）：
  - 恢复后状态关键字段（及 `SaveEnvelope` 完整 JSON）与原态 **100% 零漂移**；
  - 在原态、Envelope 恢复态、WXM1 恢复态分别喂入完全相同的下一拍指令 `cmd`，三者的 `accepted`、`rejectReason`、`events`、`textBlocks`（含逐拍 `seq` 与 `frameSnapshot`）及 `nextState`（含 `rngState` 与全部战斗/角色字段）**100% 比特一致**。

### INV-7（零 AI 死锁拖平）— **PASS (`0` AI 死锁平局)**
- **核心三套件（`cross_sect 2,200` + `pure_auto 2,200` + `mixed_chaos 1,100` = `5,500` 场）**：**`0` 场平局（平局率 `0.0000%`）**；
- **`probe-inhale-trap`（`140` 场 48% 内伤高内力平衡决斗专项）**：**`0` 场平局（平局率 `0.0000%`）**；
- **全 `7,000` 场总计**：仅出现 **`4` 场** 200 合平局（`0.0571%`），全部位于人为极端血量膨胀的合成测试原型中，经逐例复盘均**非 AI 死锁或无效吸气循环**：

| 序号 | 套件与种子 | 对手与模式 | 原型与双方配置特征 | 实测动作分布与根因判定 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `adversarial_extremes#3` (`seed=444023774`) | 明心禅师 (`duel`, `balanced`) | `stun_tank_marathon`：合成 `Lv 68`（低攻）却强塞 `15,181 FP / 5,151 HP` 顶级重甲，对 `3,750 HP` 终局 Boss | `attack=171, special=12, inhale=17`；持续普攻将明心禅师磨至 `836/3750 HP`，无吸气死锁（纯合成低级超高血坦耗战） |
| 2 | `adversarial_extremes#478` (`seed=447785299`) | 李清漪 (`duel`, `balanced`) | `stun_tank_marathon`：合成 `Lv 76`（低攻）强塞 `9,397 FP / 4,342 HP` 重甲，对 `2,250 HP` 掌门 | `attack=184, special=0, inhale=16`；持续普攻将李清漪磨至 `619/2250 HP`，无吸气死锁 |
| 3 | `torture_suite#153` (`seed=556211624`) | 黑衣剑尊 (`duel`, `balanced`) | `torture_stun_pathb`：人为将敌血膨胀至 `9,000 HP`、我方 `6,400 HP / 24,000 FP`，由混沌随机驱动器穿插换招/逃跑失败/吃药 | 非纯 AI 局；黑衣剑尊被磨至 `1,136/9,000 HP` 触达 200 合上限 |
| 4 | `torture_suite#309` (`seed=557446988`) | 明心禅师 (`duel`, `balanced`) | `torture_stun_pathb`：同上人为 `9,000 HP` 敌血 + `6,340 HP / 24,000 FP` 混沌随机驱动局 | 非纯 AI 局；明心禅师被磨至 `982/9,000 HP` 触达 200 合上限 |

---

## 四、非阻断工程观察项（供后续版本参考）

以下 2 项均不违反 `INV-1..INV-7` 且不构成 BUG，仅记录压测中观测到的边界行为供后续规划参考：

1. **极端膨胀态 `WXM1` 存档码长度**：常规战斗（含 5,500 场核心矩阵与 `adversarial_extremes`）实测最大 `WXM1` 长度为 **`2,669` 字**（稳居 `MAX_WXM1_LENGTH = 3,000` 软建议以内）；在 `torture_edge_bloated` 极端合成态（同时习得全部 `49` 门武学 + `20` 格背包 + 溢出仓 + 动态悬赏 + 本命神兵 + 活跃多状态战斗）下，实测峰值 `WXM1` 长度为 **`3,529` 字**（仍远低于 `MAX_RAW_WXM1_INPUT_LENGTH = 16,384` 解码硬上限，往返解码与下一拍比特一致 100% 通过）。
2. **`48% fullHp` 内伤开局的平衡决斗生存吸气行为**：当玩家带着 `45%~49% fullHp` 严重内伤（未先疗伤）直接进入 `balanced` 生死决斗且内力充裕时，因 `hpRatio <= maxhp/fullHp < 0.50`，`auto.ts` 会在单次掉血 `>= 10% maxhp` 时优先稳血吸气（140 场专项探测最高连吸 `4` 次，随内伤进一步跌破 `45%` 即刻触发合法 `soft_pause` 提醒玩家服药/逃跑，无拖平、无死锁）。

---

## 五、仓库洁净与最终签字

- 压测脚本均在会话隔离 scratch 目录编写并已清理，仓库内未新增或修改任何源码、配置、测试或临时脚本（`git status` 仅新增本独占报告文件 `docs/reviews/v1.1.1/fuzz-wave1-report.md`）。
- 基于 **`7,840` 场、`87,217+` 回合、`34,048` 组双轨战中存读档往返、`500` 次零作弊探测及全 7 条不变量 `0` 违例** 的一手实测证据，正式签发：

**`FUZZ-SIGN-OFF: PASS`**
