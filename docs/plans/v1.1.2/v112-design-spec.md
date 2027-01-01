# `wuxia-mud` `v1.1.2` 冻结规格设计书（博采众长跨派多修 × 高阶潜能曲线解封）

- **文档状态**：**冻结规格 v1.1（已完成 Spec R2 修订：Domain `#1006` PASS；吸收 Eng `#1007` 全部 `3×P1 + 2×P2`，提交 `v111-cr-eng` 终签）**
- **制定角色**：`v111-pm-controller`（总控 PM & Risk Director，严格只读产品源码/YAML）
- **决策依据**：用户拍板「`111` 尽快完善发版，然后采用比较爽的方案」（`#971`），融合收敛：
  - `#959` 跨门派多修调研 [research-cross-sect-mastery.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/research-cross-sect-mastery.md)（**方案 B1：正统四系底蕴反哺四维与血内 + 悟道潜能与同系追赶**）
  - `#960` 高等级潜能曲线调研 [research-potential-scaling-math.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/research-potential-scaling-math.md)（**方案 A：稳健解封案，保留轻爽快节奏、对存量玩家零削弱、彻底拆除高阶与跨派升级断层墙**）
  - `#965` 领域/体感/英雄坛原味 R1 CR [cr-domain-progression-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-domain-progression-r1.md)（`4×P1 + 3×P2`）与 `#1006` Spec R2 复核 [spec-cr-domain-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/spec-cr-domain-r2.md)（**`SPEC-SIGN-OFF: PASS`**）
  - `#969` 独立定量数值/反通胀 R1 CR [cr-math-progression-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-math-progression-r1.md)（`3×P0 + 4×P1 + 6×P2`）与 `#1007` Spec R2 复核 [spec-cr-eng-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/spec-cr-eng-r2.md)（对照上线基线 `main @ 131ea86` 检出 `3×P1 + 2×P2`，本 v1.1 版已 100% 修订闭环）
- **版本基线约束**：本规格书硬锚定已上线发版的 **`v1.1.1` `main @ 131ea86`** 基线（`code_gzip9 = 183,791 B`，`/ws` `66/66` Sealed，`53/53` 文件 `324/324` 用例，`690` 场平衡全绿）；版本号按十进制演进 **`1.1.1 -> 1.1.2`**。

---

## 一、核心目标与不可突破硬红线

### 1.1 产品定位与核心目标

面向「**每天最多主动玩 1 小时 + 23 小时挂机**」的纯文字武侠轻度玩家，在严格守住传统《英雄坛说》四维/血内核心骨架与既有轻爽节奏的前提下，于 `v1.1.2` 一次性解决两大长线体验断层：

1. **让「跨派多修 / 博采众长」真正爽且有回报（方案 B1）**：
   - 玩家在安平武馆与六大门派/逍遥散人学到的 `37` 门可装配非基本武学，不再因未占当前 4 个战斗槽而收益归零；
   - 按「四大门类（内功/轻功/拳脚/兵刃）剔除同系最高 1 门主修 + `lv >= 20` 门槛 + 顺位衰减 + 凹饱和硬顶」实时派生人物底蕴，1 对 1 反哺英雄坛正统四维（内->根、轻->敏、拳->力、兵->悟）、气血/内力上限，以及独立潜能收获提速与同系「触类旁通」`+35%` 追赶加速；
   - `2~3` 派即享 `66% ~ 87%` 核心收益，既爽快又杜绝逼肝，男/女/隐匿三性别天然公平。
2. **精准拆除高阶与跨派 5 堵真实升级断层墙（方案 A + 连磋友好回调）**：
   - **破墙 ①（跨派换招挂机暴跌 `58.6×` 断崖）**：挂机境界基数改锚定 `max(当前装配, 历史已学最高底蕴)` 的连续标量 `r_eff ∈ [0, 51.0]`，换装新派 `Lv 1` 招式不再腰斩挂机；
   - **破墙 ②（`Lv 156+` 内功与 `18 万两`《读书识字》双硬顶死区）**：分段解封 `M_force`（`1.95 -> 2.05`）与 `M_int`（`1.20 -> 1.22` 且 `int > 26` 提斜率），解除总乘区过早截断；
   - **破墙 ③（`Lv 210+` 掌门切磋倒挂 `-33.7%` + 连磋全程锁死 `0.55×`）**：对 `enemyRating >= 200` 掌门/归墟强敌启用**决斗与切磋双模式对称**防倒挂地板，并将 `SPAR_FAMILIARITY_EXP_MULT` / `SKILL_MULT` 温和回调至 **`0.70 / 0.75`**（保持 `180s` 冷却不变）；
   - **破墙 ④（`Lv 245 -> 255` 终极十级百小时绝对死墙）**：实战武功熟练度引入随级线性增益 `levelScale`（提速 `11.1×`），并同步将六派掌门（`245 -> 255`）、楚寒江（`250 -> 255`）及逍遥高阶秘籍授武上限延展至 `255`；
   - **破墙 ⑤（前期切磋不如挂机 + 悬赏高段截断）**：`peerDuelExp` 为 `t > 10` 补强前期切磋价值；悬赏 `tierLv` 按同阶立方根 `bestComp * cbrt(scale)` 保底并同步放开 `scaledEffLv` 上限 `300 -> 382`。

### 1.2 不可突破的 8 条工程与领域红线

| 编号 | 红线项 | 硬性量化标准 |
| :--- | :--- | :--- |
| **RL-01** | **正统英雄坛零魔改** | **零新货币/零新槽位/零经脉面板/零新增 `CombatStatusKind`**（锁定既有 `9` 种）；底蕴严格只入后天四维与 `fullHp/fullFp`，**严禁**写入 `atk / pdef / hit / eva` 或有效等级；保持 `Gate-M2 pdef <= 165`（实测 `152`）与 `Gate-M4A rhoHeavy = 0.591` 零侵入。 |
| **RL-02** | **`SaveEnvelope v1` / `WXM1` 零新字段** | **严格 `0` 新增持久化状态字段**；全部底蕴与增速由 `state.player.skills` 确定性纯函数实时派生，老存档升级直享且**零假内伤**。 |
| **RL-03** | **`anping-demo.bundle.json` 绝对冻结** | 严禁修改 `content/core/**` 与 `content/packs/anping_demo/**`；SHA-256 严格锁定 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`。 |
| **RL-04** | **单派 690 场平衡与基础锚点零漂移** | 单派 4 核 `excessCount === 0` 时全维度增量严格为 `0`；既有 690 场平衡测试（含 `Gate-M4/M5/M5E/M6A`）`0` 退化；`cultivation-clock-replay.test.ts`（`922 / 1073`）与 `v105` `P=200 vs E=8 === 2` 零改动全绿。 |
| **RL-05** | **经验/银两零多修通胀 + 10 年安全整数** | 多修底蕴**严禁**放大 `expPerHour`、`goldPerHour`、`combat.expGain`、`bounty.rewardExp`、`bounty.rewardGold`；极端 `Lv 255` 满配挂机潜能硬顶 **`276,207/h < 285,616/h`**（`potPerHour * 315,360,000 < MAX_SAFE_INTEGER / 100`）；悬赏赏银硬顶维持 `15,000 两`。 |
| **RL-06** | **防白嫖与 PRNG 比特等价** | `clock.ts` `M_force` **严禁**读取未装备最高内功（必须读当前装配 `d.slots.force`，守住 `ZHOUTIAN-CR-02`）；`cultivation.ts` 「触类旁通」必须按级在 `prepareLevel()` 内重算（严禁外提至外层 `while` 之外），四模式单步与批量保持 `Xoshiro128**` **100% 比特等价**。 |
| **RL-07** | **前端代码包体预算** | 硬锚定已上线基线 **`v1.1.1 main @ 131ea86` 实测 `code_gzip9 = 183,791 B`**（距 `< 184,320 B` 硬上限实余 `+528 B`）；将「随 Wave 1/2 同步完成 **`>= -180 B` 纯等价瘦身**（含 `deriveSkillTier` 上移 `stats.ts` 消除循环依赖/重复）」升级为**硬门禁必做条款**，压 `v1.1.2` 净增量 **`<= +260 B`**、锁定合流终版 **`code_gzip9 <= 184,050 B < 184,320 B`**（保持 `>= +270 B` 安全垫）。`world_gzip9 <= 262,144 B`（现余 `> 150 KiB`）。 |
| **RL-08** | **纯文字 / 零图形 / 洁净室合规** | 0 Emoji、0 图形标签、0 玄幻/第三方 IP 禁词、0 历史废弃术语（统一用「内功」「挂机」「0 潜能」）、UTF-8 无 BOM + LF；`360×780 @ 2x` 移动端零裁切、零溢出、零新 CSS 类与零新 `data-testid` 破坏。 |

---

## 二、R1 交叉 CR 全部缺陷闭环裁决总表（`3×P0 + 8×P1 + 9×P2`）

本规格书对 `#965`（`4×P1 + 3×P2`）与 `#969`（`3×P0 + 4×P1 + 6×P2`）共 **20 项**独立 CR 意见逐条定案并内化为硬规格条款：

| CR 编号 | 级别 | 原问题摘要 | 本规格书冻结裁决与落地条款 |
| :--- | :---: | :--- | :--- |
| **`V112-MATH-P0-01`** | **P0** | `#959` 与 `#960` 叠加或 `idlePotPct` 置 `totalCap` 外导致 `Lv 255` 击穿 `285,616/h` 10 年安全整数红线 | **彻底废除 `#960` 独立 `M_breadth`**；在 `clock.ts` 建立双硬闸：`expMult = min(2.50, M_force * M_int_exp)`、`potMult = min(2.95, M_force * M_int_pot * (1 + idlePotPct/100))`；理论满顶锁定 **`276,207/h < 285,616/h`**（安全垫 `+9,409/h`）。见 §3.3。 |
| **`V112-MATH-P0-02`** | **P0** | `#960` 悬赏 `tierLv = max(10, expLv, bestComp * scale)` 阶数错配，致 `v108:L752` `Lv 200` 飙至 `14.03h` FAIL 且引出 `+46%` 免费弃单刷赏漏洞；遗漏 `bounty.ts:L57` `300` 截断 | 修正为同阶立方根 **`tierLv = Math.max(10, expLv, bestComp * Math.cbrt(scale))`**（`v108` 40 种子全段 `5.77h ~ 11.88h <= 12.5h` 全绿）；同步将 **`bounty.ts:L57` 与 `L226` 两处 `scaledEffLv` 上限扩至 `382`**。见 §3.5。 |
| **`V112-MATH-P0-03`** | **P0** | 双报告对多修武功重复计费（`idlePotPct` vs `M_breadth`、`activePotPct` vs `k_extra`），且 `M_breadth` 误放大 `expPerHour` | 确立**唯一多修真源原则**：全引擎仅保留 `computeCrossSectMastery()`，彻底删去 `#960` 的 `M_breadth` 与悬赏 `k_extra` / `b_boost`；`expPerHour` 严格 `0%` 多修通胀。见 §3.1, §3.3, §3.5。 |
| **`V112-MATH-P1-01`** | **P1** | 掌门防倒挂仅用于 `spar` 导致 `Lv 240..255` 切磋经验反超生死决斗最高 `+42.5%` | 将 `enemyRating >= 200 && playerRating > enemyRating` 的温和地板 `m_gm` 与 `gmRef` **对称前置到 `duel` 与 `spar` 共同计算源**，数学恒保 `spar.expGain < duel.expGain` 且 `spar.potGain < duel.potGain`。见 §3.4。 |
| **`V112-MATH-P1-02`** | **P1** | 老档加载 `v1.1.2` 在 `save.ts:L707` 未调 `applyFullHpGrowth`，致多修老档凭空获 `+39~+226` 假内伤锁死免费打坐/自练 | 在 `save.ts:L707` `reconcileStateWithRegistry` 捕获 `const oldFullHp = next.player.fullHp;`，当 `oldFullHp > 0 && next.activeCombat === null` 时先调 `applyFullHpGrowth(next, oldFullHp, reg)` 再调 `syncPlayerDerivedCaps(next, reg)`。见 §3.7。 |
| **`V112-MATH-P1-03`** | **P1** | 两案未去重预估增量 `+577 ~ +673 B` 存在击穿 `184,320 B` 硬顶风险 | 去重删去 `M_breadth` 与 `k_extra` 立省 `~100~140 B`；UI 摘要由 `queries.ts` 预格式化，硬锁 `v1.1.2` 总增量 **`<= +450 B`** 且门禁验证 `< 184,320 B`。见 §6。 |
| **`V112-MATH-P1-04`** | **P1** | 「触类旁通」在 `runSkillHotLoopInPlace` 若外提将破坏 PRNG 等价与跨帽白嫖；`#959` 文内 `+30%/+35%` 矛盾 | 统一锁定 **`+35%`**（`Math.floor((baseGain * 135) / 100)`）；新增 `F_CATCHUP = 32` 写入 `LevelStepPrep` `flags`（由各 `prepare*Level()` 每级重算，**严禁外提**）；强制覆盖跨 `maxCatLv` + 跨 `Lv 19->20` 四模式比特等价测试。见 §3.6。 |
| **`V112-PROG-DOMAIN-P1-01`** | **P1** | 两套多修提速门槛与文案冲突（`20级` vs `80级`） | 与 `MATH-P0-03` 同步收口：全游戏唯一概念为「博采众长 / 武学底蕴」（`lv >= 20` 剔除同系主修），零二义性。见 §3.1, §5。 |
| **`V112-PROG-DOMAIN-P1-02`** | **P1** | 文案「未装门派武学」与算法口径矛盾；武学页 44 字过密且与人物页重复 | 统一诚实用词 **`兼修余功 N 门`**；人物页 1~2 行（仅印 `>0` 项，0 余功隐藏）；武学页极简 1 行汇总卡；挂机括号短标 `· 博采+X%`。见 §5。 |
| **`V112-PROG-DOMAIN-P1-03`** | **P1** | 兵刃反哺悟性经 `clock.ts` 顺带放大 `expPerHour`，且需补白话武侠释义 | `clock.ts` 对 `expPerHour` 使用 `intForExp = Math.max(0, d.int - d.mastery.int)` 彻底隔离经验增速（严格 `0%` 变动）；`ui_guide` 补 1 行白话说明「百兵通招增悟性」。见 §3.3, §4.2。 |
| **`V112-PROG-DOMAIN-P1-04`** | **P1** | `Lv 245->255` 内功仅靠 `levelScale` 仍需 `130~200h`，对轻度玩家仍是死墙 | 保留 `levelScale` 实战提速，并同步将六派掌门核心武学（`245 -> 255`）、楚寒江 8 基本功（`250 -> 255`）及逍遥顶级秘籍（`245/250 -> 255`）授武/研读上限延展至 `255`（保持被动学识 `zhuyan_art 245` / `xiayi_lore 200` / `shixue_jin 150` 不变）。见 §4.1。 |
| **`V112-MATH-P2-01`** | **P2** | 方案 B 遗漏 `v105:L621` 断言 | 本版拍板**方案 A**（实测 `59,649 >= 18,000` 原样 PASS），无方案 B 回归改动。 |
| **`V112-MATH-P2-02`** | **P2** | `IdleRateSnapshot.realmIndex` 严禁返回浮点 `r_eff` | `r_eff ∈ [0, 51.0]` 仅作 `computeIdleRates` 内部标量，返回字段 `realmIndex` 严格保持整数 `clampInt(Math.floor(effComp / 5), 0, MAX_REALM_INDEX)`（保护 `v105:L157` 与 `getRealmTitle`）。见 §3.3。 |
| **`V112-MATH-P2-03`** | **P2** | `PureTextOverlaySheet` 换内功预览直调 `computeFullFp` 需透传第 5 参 | `computeFullFp` 第 5 可选参数 `masteryFpBonus = 0`（精确实现见 §3.2）；前端 [PureTextOverlaySheet.tsx:L444](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L444)（及全部内功预览点）统一透传 `derived.mastery.extraFullFp`。见 §3.2, §5.2。 |
| **`V112-MATH-P2-04`** | **P2** | `activePotPct` 对决斗静态 `pot_reward` 的作用顺序 | 明确约定 `activePotPct` **仅乘动态项** `Math.round(expGain * 0.65 * (1 + activePotPct/100))` 后再与静态 `pot_reward` 取 `max`，杜绝高修虐杀低级怪放大静态保底。见 §3.4。 |
| **`V112-MATH-P2-05` & `DOMAIN-P2-01`** | **P2** | 补齐第三性别 `gender === 2`（「隐匿」）B1 满修公平对照表 | 已实算并固化三性别完整对照表（隐匿 27 门 / 23 余功享 `96%~98%` 满配收益，无需特判补偿）。见 §5.3。 |
| **`V112-MATH-P2-06`** | **P2** | 墙 ② `baseInt >= 22` 纠偏 + `Gate-M5E` 扩展 `P5 @ Lv 255` | 修正说明并在 `scripts/check-balance.mjs` `Gate-M5E` 追加 `P5 @ Lv 255` 满修实战回归（6 掌门 `>= 4` 合、归墟双尊 `>= 8` 合、0 平局/0 异常），同时保原 690 场 0 漂移。见 §7.2。 |
| **`V112-PROG-DOMAIN-P2-02`** | **P2** | 清理 `#959` 文稿 4 处历史废弃内功旧称 | 本规格书与全量 `v1.1.2` 源码/文案统一使用「内功」，通过 `v1010-force-terminology-guard.test.ts` 0 违规校验。 |
| **`V112-PROG-DOMAIN-P2-03`** | **P2** | 保持安平日常与六岭宝匣克制 | 采纳奥卡姆剃刀：安平村日常打工与六岭 6 处一次性宝匣保持现状，不做高境系数膨胀。 |
| **`V112-SPEC-ENG-P1-01`** | **P1 (Spec R2)** | `§7.1.2` 漏列 `v1011:L261`（玄微剑 `245`）与 `L322`（破军拳谱 `245`）在 `§4.1` 延至 `255` 后必挂 | 已补入 `§7.1.2` 既有单测精确同步清单（共 2 文件 4 行断言：`v105:L443-444` + `v1011:L261,L322`）。 |
| **`V112-SPEC-ENG-P1-02`** | **P1 (Spec R2)** | `§3.2` `computeFullFp` 对 `fpKfLv <= 0` 描述与现网/复用 `computeFullMp` 矛盾且漏 `MAX_ENERGY` 钳制 | 已在 `§3.2` 锁死精确实现 `const bonus = fpKfLv > 0 ? Math.max(0, Math.floor(masteryFpBonus)) : 0; return clampInt(raw + bonus, 0, MAX_ENERGY);`。 |
| **`V112-SPEC-ENG-P1-03`** | **P1 (Spec R2)** | `§1.2 RL-07 / §6.1` 基线滞后于 `main @ 131ea86`（`183,791 B`），叠加 `+450 B` 仅余 `+78 B` | 已硬锚定 `183,791 B`，将随波 **`>= -180 B` 纯等价瘦身**升为硬门禁，压净增 `<= +260 B`、锁定合流 **`<= 184,050 B < 184,320 B`**（余 `>= +270 B`）。 |
| **`V112-SPEC-ENG-P2-01..02` & `#1006` 备忘** | **P2 (Spec R2)** | 滞后行号与 `sMax` 表值、`deriveSkillTier` 上移归属、`formatIdleRateSummary` 未装内功前导中点、单门 `lv 20..26` 双页显隐一致 | 锁定 `deriveSkillTier` 迁入 `stats.ts` 并由 `queries.ts` 重导出；校准 `PureTextOverlaySheet.tsx`（`L308/L419/L444`）、`gameStore.ts`（`L270-278`）与 `sMax` 实值（`208,839/191,794`）；`queries.ts` 以 `masteryLines.length > 0` 护栏控制 `masterySkillLine` 显隐；`formatIdleRateSummary` 改非空数组 `join(' · ')`。 |

---

## 三、引擎核心数学公式与模块冻结规格（`packages/engine/src/`）

### 3.1 单一多修底蕴真源：`computeCrossSectMastery`（[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts)）

新增纯函数与派生接口（**`0` 新增持久化状态字段**，挂在 `PlayerDerivedStats.mastery` 上）：

```ts
export interface CrossSectMasterySummary {
  /** 四门类各自剔除最高 1 门主修后，满足 lv >= 20 的有效余功总门数 */
  excessCount: number;
  /** 四维后天反哺（内->根骨、轻->敏捷、拳->臂力、兵->悟性；各硬顶 16） */
  bon: number;
  agi: number;
  str: number;
  int: number;
  /** 内功底蕴直加气血上限（硬顶 300）与可修内力上限（硬顶 800） */
  extraFullHp: number;
  extraFullFp: number;
  /** 独立潜能收获提速百分数整数：挂机硬顶 30（5派实达 23），主动硬顶 20（5派实达 15） */
  idlePotPct: number;
  activePotPct: number;
}
```

**精确计算规则（确定性、零浮点误差争议、与当前装配/装备彻底解耦）**：

1. **纳入集合**：遍历 `Object.entries(player.skills)`，仅纳入同时满足以下 3 项的武学（共覆盖全仓 `37` 门可装配非基本武学，天然排除 `9` 门基本功与 `3` 门 `knowledge`）：
   - `def.is_basic === false`
   - `def.slot_category ∈ {'force', 'dodge', 'unarmed', 'weapon'}`
   - `learned.level >= 20`
2. **品阶加权分（硬性定案：将仅依赖 `SkillDef` 的 `deriveSkillTier` 上移迁入 [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts)，并由 [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts) 改为 `export { deriveSkillTier } from './stats.js'`，彻底杜绝循环依赖与代码重复，立省约 `40~60 B` `code_gzip9`）**：
   $$v_i = \text{level}_i \times w_{\text{tier}}(i),\qquad w_{\text{tier}} = \begin{cases} 0.60 & (\text{T1 入门}) \\ 0.85 & (\text{T2 上乘}) \\ 1.00 & (\text{T3 绝学}) \end{cases}$$
3. **分门类降序剔除主修 + 顺位几何衰减**：
   - 将纳入武学按 `slot_category` 分为 `force / dodge / unarmed / weapon` 四组；
   - 每组内按 $v_i$ 降序排列（若相等按 `skillId` 字典序稳定破平）；
   - **剔除下标 `0`（该门类最高修为的主修武学）**；若该组长度 $\le 1$，则该门类余功数为 `0`、积分 $S_c = 0$；
   - 仅对下标 $k = 1, 2, \dots$（余功顺位 $j = k - 1 = 0, 1, \dots$）按衰减表累加：
     $$d = [1.00,\ 0.75,\ 0.55,\ 0.40,\ 0.30,\ 0.20,\ 0.15,\ 0.10] \quad (\text{超出下标 } 7 \text{ 取末项 } 0.10)$$
     $$S_c = \sum_{j = 0}^{n_c - 2} v_{c,\,j+1} \cdot d[\min(j, 7)],\qquad S_{\text{total}} = S_{\text{force}} + S_{\text{dodge}} + S_{\text{unarmed}} + S_{\text{weapon}}$$
     $$\text{excessCount} = \sum_{c} \max(0, n_c - 1)$$
4. **凹饱和硬顶映射（单门类半饱和点 `H = 240`，总底蕴半饱和点 `H_tot = 850`）**：
   $$\text{sat}(S, C, H) = S \le 0 ? 0 : \left\lfloor \frac{C \cdot S}{S + H} \right\rfloor$$
   - `bon = sat(S_force, 16, 240)`
   - `extraFullHp = sat(S_force, 300, 240)`
   - `extraFullFp = sat(S_force, 800, 240)`
   - `agi = sat(S_dodge, 16, 240)`
   - `str = sat(S_unarmed, 16, 240)`
   - `int = sat(S_weapon, 16, 240)`
   - `idlePotPct = sat(S_total, 30, 850)`
   - `activePotPct = sat(S_total, 20, 850)`
5. **并入 `derivePlayerStats`（[stats.ts:L211-L315](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L211-L315)）**：
   - `passive.bon += mastery.bon;`
   - `passive.agi += mastery.agi;`
   - `passive.str += mastery.str;`
   - `passive.int += mastery.int;`
   - `sectHpBonus += mastery.extraFullHp;`
   - `fullFp = computeFullFp(slots.force.effectiveLevel, player.exp, player.age, player.baseBon, mastery.extraFullFp);`
   - **严禁修改**：`equip.atk / equip.pdef / equip.hit / equip.eva`、`slots.*.effectiveLevel`、`passiveLifestealRatio`、`compositeRealmScore`、`realmIndex`。

### 3.2 内力上限公式扩展：`computeFullFp`（[formulas.ts:L28-L34](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L28-L34)，闭环 `V112-SPEC-ENG-P1-02`）

```ts
export function computeFullFp(
  fpKfLv: number,
  exp: number,
  age: number,
  baseBon: number,
  masteryFpBonus = 0,
): number {
  const ageTerm = (Math.min(Math.max(Math.floor(age), 14), 60) - 14) * Math.max(0, baseBon);
  const raw = Math.max(0, fpKfLv) * 10 + Math.floor(Math.max(0, exp) / 1000) + ageTerm;
  const bonus = fpKfLv > 0 ? Math.max(0, Math.floor(masteryFpBonus)) : 0;
  return clampInt(raw + bonus, 0, MAX_ENERGY);
}
export const computeFullMp = computeFullFp;
```

- **精确行为保证**：完全保留现网 `fpKfLv <= 0` 的原始 `raw` 计算与 `computeFullMp` 复用语义，仅在 `fpKfLv > 0` 时叠加 `Math.max(0, Math.floor(masteryFpBonus))`，并在统一出口执行 `clampInt(raw + bonus, 0, MAX_ENERGY)`（绝不绕过 `MAX_ENERGY = 65535` 硬上限）；100% 向后兼容全部既有 4 参调用点，老档既有 `maxfp` 继续受 `syncPlayerDerivedCaps` `AUD-11` 保护不倒扣；满打坐后由既有 `computeFullHp(maxfp, age, sectHpBonus)` 的 `maxfp / 4` 自然再传导最多 `+151` 气血上限（与 `extraFullHp +226` 合计 `+377` 总气血）。

### 3.3 挂机速率双闸解封与经验隔离：`computeIdleRates`（[clock.ts:L113-L159](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L113-L159)）

1. **最高已学底蕴连续标量 `r_eff`（根治墙 ①，严保 `realmIndex` 整数契约 `MATH-P2-02`）**：
   - 复用 [stats.ts:L366](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L366) `computeBestLearnedCombatEffLevels(state.player, d, reg)` 算得 `bestComp = computeCompositeRealmScore(bestAtkEff, bestDodgeEff, bestParryEff)`；
   - `const effComp = Math.max(d.compositeRealmScore, bestComp);`
   - 内部连续标量：`const rEff = effComp < 5 ? 0 : Math.min(51.0, effComp / 5.0);`
   - 对外返回 `IdleRateSnapshot.realmIndex` 严格保持整数：**`clampInt(Math.floor(effComp / 5), 0, MAX_REALM_INDEX)`**（`0..49`，绝不返回浮点或 `50/51`，守护 `v105:L157` 与 `reg.getRealmTitle`）。
   - 基础三次方多项式系数维持方案 A 零改：
     - `basePotPerHour = 900 * (1 + 0.35 * rEff + 0.02 * rEff^2 + 0.00025 * rEff^3) * paceScale`
     - `baseExpPerHour = 480 * (1 + 0.45 * rEff + 0.032 * rEff^2 + 0.00055 * rEff^3) * paceScale`
     - `baseGoldPerHour = 36 * (1 + 0.30 * rEff) * paceScale`（银两严格零乘区隔离）
2. **分段解封 `M_force` 与 `M_int`（根治墙 ②）+ 严禁未装白嫖内功**：
   - `M_force` **强制只读当前装配内功 `d.slots.force`**（严禁读取未装备最高内功，硬守 `ZHOUTIAN-CR-02`）：
     ```ts
     const forceMultiplier = hasActiveSectForce
       ? 1 + Math.min(1.05, idleRateBonus + Math.min(forceEffectiveLevel, 234) / 360 + Math.max(0, forceEffectiveLevel - 234) / 1480)
       : 1.0;
     ```
   - 悟性辅助函数（`int <= 26` 与现网 100% 比特等价；`int > 26` 额外享受 `0.0035/点` 读书/底蕴回报，硬顶 `1.22`）：
     ```ts
     const calcIntMult = (iv: number): number =>
       1 + Math.min(0.22, Math.max(0, iv - 14) * 0.004 + Math.max(0, iv - 26) * 0.0035);
     ```
3. **经验隔离 + 双硬闸防 10 年溢出（闭环 `MATH-P0-01 / P0-03 / DOMAIN-P1-03`）**：
   - 经验悟性剔除兵刃底蕴悟性：`const intForExp = Math.max(0, d.int - d.mastery.int);`
   - `const intMultiplierExp = calcIntMult(intForExp);`
   - `const intMultiplierPot = calcIntMult(d.int);`
   - `const expMultiplier = Math.min(2.50, forceMultiplier * intMultiplierExp);`
   - `const potMultiplier = Math.min(2.95, forceMultiplier * intMultiplierPot * (1 + d.mastery.idlePotPct / 100));`
   - `const expPerHour = Math.round(baseExpPerHour * expMultiplier);`
   - `const potPerHour = Math.round(basePotPerHour * potMultiplier);`
   - `const goldPerHour = Math.round(baseGoldPerHour);`
   - **返回快照对齐**：`IdleRateSnapshot` 保留全部既有字段，其中 `intMultiplier = intMultiplierExp`、`totalMultiplier = expMultiplier`、`bonusPct = Math.round((expMultiplier - 1) * 100)`，并新增 1 个只读字段 `masteryPotPct: number`（等于 `d.mastery.idlePotPct`）。如此保证：
     - 单派/新手 `excessCount === 0` 时：`expMultiplier === potMultiplier`，`bonusPct` 与现网完全一致；
     - 跨派玩家在挂机摘要行展示 `两仪归元功 +132% · 博采+15%` 时，不会把 `+15%` 重复算进内功标签内；
     - **已验证精确数值表**（`fast 1.0×`、`0.30` 内功）：

| 验算档位 | `r_eff` | `expMult` | `potMult` | `potPerHour` | `expPerHour` | `goldPerHour` | 10 年安全红线 `<= 285,616` |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| 新手 `r=0, int=20` | `0.0` | `1.0240` | `1.0240` | **`922`** | **`492`** | **`36`** | PASS（精准匹配旧单测） |
| 归元 `Lv 5, int=20` | `0.0` | `1.1918` | `1.1918` | **`1,073`** | **`572`** | **`36`** | PASS（`bonusPct=19%` 匹配） |
| `v105 sMax` (`Lv245, baseInt=60`, `0.25` 镇岳内功) | `49.0` | `2.4276` | `2.4276` | **`208,839`** | **`191,794`** | `565` | PASS（`>170k / >150k`） |
| 单派 `Lv 245` (`baseInt=20, lit=180`) | `49.0` | `2.3214` | `2.3214` | `199,693` | **`183,394`** | `565` | PASS |
| 五派 32 门 `Lv 245` (`+12悟, +23%`) | `49.0` | `2.3214` | `2.9500` | **`253,771`** | **`183,394`** | `565` | PASS（经验 0 膨胀） |
| 单派 `Lv 255` (`baseInt=20, lit=180`) | `51.0` | `2.3329` | `2.3329` | `218,428` | **`201,719`** | `587` | PASS |
| 五派 32 门 `Lv 255` (`+12悟, +23%`) | `51.0` | `2.3329` | `2.9500` | **`276,207`** | **`201,719`** | `587` | PASS（经验 0 膨胀） |
| 理论极限 `Lv 255` (`int=60, +30%`) | `51.0` | `2.4251` | `2.9500` | **`276,207`** | `209,696` | `587` | **PASS（余量 `+9,409/h`）** |

### 3.4 战斗成长、掌门双模式防倒挂与实战熟练度（[combat.ts:L69-L360](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L69-L360)）

1. **连磋熟招常量温和回调（保持 `180s` 冷却不变，0 新增状态字段）**：
   - `SPAR_FAMILIARITY_WINDOW_SEC = 180`（不变）
   - `SPAR_FAMILIARITY_EXP_MULT = 0.70`（由 `0.55` 调至 `0.70`；20 场连磋均效由 `57.25%` 升至 `71.5%`，1h 连磋仍严格低于同级决斗约 `54.4%`，绝不倒挂）
   - `SPAR_FAMILIARITY_SKILL_MULT = 0.75`（由 `0.60` 调至 `0.75`）
2. **前期切磋微幅补强（`t <= 10` 零改动，严保 `P=200 vs E=8 === 2`）**：
   ```ts
   peerDuelExp(t) = Math.round(55 + 5.0 * Math.max(0, t - 10) + 0.38 * t * t + 0.0022 * t * t * t);
   ```
3. **高境掌门/归墟强敌防倒挂——决斗与切磋双模式对称（闭环 `MATH-P1-01`）**：
   - 当 `enemyRating >= 200 && playerRating > enemyRating` 时（涵盖六派掌门、楚寒江、风百炼、归墟双尊）：
     ```ts
     const isHighMasterFloor = enemyRating >= 200 && playerRating > enemyRating;
     const winMult = isHighMasterFloor ? Math.max(0.85, Math.pow(ratio, 0.6)) : mWin;
     const gmRef = Math.min(255, Math.max(enemyRating, Math.min(playerRating, enemyRating * 1.25)));
     const calcWinExp = (ref: number): number =>
       Math.max(1, Math.round(resolveBaseDuelExp(ref, csExpReward, isBounty) * winMult));
     const duelWinExp = calcWinExp(
       isHighMasterFloor
         ? gmRef
         : csExpReward > 0
           ? enemyRating
           : Math.min(enemyRating, playerRating * 1.8 + 10),
     );
     const sparBaseWinExp = Math.max(
       1,
       Math.round(
         calcWinExp(isHighMasterFloor ? gmRef : Math.min(enemyRating, playerRating * 1.45 + 6)) * 0.55,
       ),
     );
     ```
   - 数学恒保：无论 `(P, E)` 取何值，均有 **`sparBaseWinExp < duelWinExp`**（约 `0.55×`），彻底杜绝「无损切磋经验反超生死决斗」，并使 `Lv 250` 找掌门 1h 连磋产出由 `224k` 跃升至 `~570k`（稳居挂机与决斗之间）。
4. **底蕴主动潜能提速（仅乘动态潜能项，闭环 `MATH-P2-04`）**：
   - `const activePotMult = 1 + derived.mastery.activePotPct / 100;`
   - `expGain` **严格不乘** `activePotMult`；
   - `potGain` 计算改为：
     ```ts
     const potGain =
       tier === 'none' || expGain <= 0
         ? 0
         : outcome === 'duel_win'
           ? Math.max(npc.combat_stats.pot_reward ?? 0, Math.round(expGain * 0.65 * activePotMult))
           : Math.round(expGain * 0.45 * activePotMult);
     ```
5. **实战武功熟练度随级线性跟随（根治墙 ④，保留 `effort <= 20` 防 1 合送死刷级与 `rSk >= 0.5` 防碾压低级怪刷级双重护栏，经 `#1017` PM 正式备案）**：
   - 在 [combat.ts:L349](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L349) 加入：
     ```ts
     const levelScale = rSk >= 0.5 ? 1 + Math.max(0, oldLevel - 30) * 0.045 : 1;
     const rawG = Math.floor(Math.min(16, uses) * 2.4 * intFactor * quality * mSk * levelScale);
     ```
   - `Lv <= 30` 保持 `1.0×` 零变化；对掌门/归墟强敌（`E = 209.5 ~ 238.1`）即使 `oldLevel = 255` 仍有 `rSk >= 0.82 >= 0.5` 享全额 `10.9× ~ 11.1×` 提速；对极端低级弱敌（`rSk < 0.5`）锁定 `1.0×` 杜绝 `Lv 50..255` 虐菜刷熟练度漏洞并守护 `v104` 场景 8c 零收益；`effort` 档继续锁死 `<= 20` 进度/场，`penetrated/win` 继续锁死 `floor(threshold * 0.45) + 4` 与单战最多升 `1` 级。

### 3.5 动态悬赏同阶立方根修正与 382 截断解封（[bounty.ts:L57, L215-L286](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L215-L286)）

1. **同阶立方根保底（闭环 `MATH-P0-02`）**：
   ```ts
   const [bestAtkEff, bestDodgeEff, bestParryEff] = computeBestLearnedCombatEffLevels(state.player, d, reg);
   const bestComp = computeCompositeRealmScore(bestAtkEff, bestDodgeEff, bestParryEff);
   const expLv = Math.cbrt(10 * Math.max(100, scaledExp));
   const tierLv = Math.max(10, expLv, bestComp * Math.cbrt(scale));
   ```
   - 彻底消除线性 `scale` 引起的 `+46%` 弃单刷高赏漏洞，`v108` 40 种子单派全段 `Lv 30..240` 稳定落于 **`5.77h ~ 11.88h ∈ [5.5, 12.5]`**。
2. **两处 `scaledEffLv` 上限一致扩展 `300 -> 382`（闭环 `MATH-P0-02` 遗漏点）**：
   - [bounty.ts:L57](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L57) `buildBountyTargetNpc`：`const targetEffLv = clampInt(bounty.scaledEffLv, 1, 382);`
   - [bounty.ts:L226](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L226) `acceptBountyInPlace`：`const scaledEffLv = clampInt(Math.floor(avgEffLv * scale), 8, 382);`
3. **单一多修真源潜能提成（闭环 `MATH-P0-03`）**：
   - 彻底移除 `#960` 的 `k_extra` 与独立悟性悬赏乘区；
   - `rewardExp` 与 `rewardGold`（硬顶 `15,000 两`）严格不变；
   - `rewardPot` 仅叠加 `activePotPct`：
     ```ts
     const rawPot = Math.floor((110 + 18 * tierLv + 0.7 * tierLv2 + 0.0038 * tierLv3) * scale);
     const rewardPot = Math.max(120, Math.round(rawPot * (1 + d.mastery.activePotPct / 100)));
     ```
   - 经复算，`P4` 五派全满 `Lv 100..240` 1h 悬赏稳定落于 **`8.56h ~ 10.71h <= 12.5h`**，远离红线且零通胀。

### 3.6 「触类旁通」同系追赶 `+35%` 与 PRNG 比特等价锁（[cultivation.ts:L59-L170](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L59-L170)）

1. **统一常量与触发条件（闭环 `MATH-P1-04`）**：
   - 新增位标志：`const F_CATCHUP = 32;`
   - 纯判定函数：
     ```ts
     function isCrossSectCatchup(
       player: PlayerState,
       skillDef: SkillDef,
       oldLevel: number,
       reg: ContentRegistry,
     ): boolean {
       if (skillDef.is_basic) return false;
       const cat = skillDef.slot_category;
       if (cat !== 'force' && cat !== 'dodge' && cat !== 'unarmed' && cat !== 'weapon') return false;
       for (const [sid, learned] of Object.entries(player.skills)) {
         if (learned.level <= oldLevel) continue;
         const other = reg.getSkill(sid);
         if (other && !other.is_basic && other.slot_category === cat) return true;
       }
       return false;
     }
     ```
   - **触发边界保证**：仅对非基本可装配武学且存在严格更高等级的同门类非基本武学时返回 `true`；一旦追平 `oldLevel >= maxSameCatNonBasicLv` 立即返回 `false`（绝不加速纵向冲顶）；基本功与 `knowledge` 恒返回 `false`。
2. **强制按级在 `prepareLevel()` 内计算（严禁外提至 `runSkillHotLoopInPlace` 外层 `while` 之外）**：
   - 四大准备函数 `prepareLearnLevel`、`preparePracticeLevel`、`prepareStudyPotLevel`、`prepareStudyManualLevel` 均在构造 `flags` 时按当前 `learned.level` 合并 `(isCrossSectCatchup(state.player, skillDef, learned.level, reg) ? F_CATCHUP : 0)`；
   - 在 `runSkillHotLoopInPlace` 外层 `while` 内解构 `flags` 后取 `const catchup = (flags & F_CATCHUP) !== 0;`：
     - 自练分支：`const baseGain = Math.max(1, intBase + Math.floor(nextIntInPlace(rng, intBound) / 2)); progress += catchup ? Math.floor((baseGain * 135) / 100) : baseGain;`
     - 请教/耗潜/秘籍分支：`const baseGain = Math.max(1, Math.floor((intHalf + rInt) / 2) + rLuc); progress += catchup ? Math.floor((baseGain * 135) / 100) : baseGain;`
   - **PRNG 比特等价证明**：每次突破 `progress >= threshold` 立即跳出内层 `do...while` 并升级 `learned.level = oldLevel + 1`，下一轮外层 `while` 必重新调用 `prepareLevel()`，同时刷新 `derived.int`（涵盖跨 `Lv 19 -> 20` 兵刃底蕴抬升）与 `F_CATCHUP`（涵盖跨 `maxSameCatNonBasicLv` 关闭追赶）。单步 `N` 次与 `stepBatch(N)` 的 `level / progress / potential / rngState` 严格 **100% 比特一致**。

### 3.7 老档升级零假内伤防护（[save.ts:L707](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L707)）

在 `reconcileStateWithRegistry` 末尾将原有单行 `syncPlayerDerivedCaps(next, reg);` 升级为（闭环 `MATH-P1-02`）：

```ts
const oldFullHp = next.player.fullHp;
if (oldFullHp > 0 && next.activeCombat === null) {
  applyFullHpGrowth(next, oldFullHp, reg);
}
syncPlayerDerivedCaps(next, reg);
```

- 健康多修 `v1.1.1` 老档加载进入 `v1.1.2` 时，`maxhp` 与 `hp` 按 `fullHp` 增量自然同步抬升，**严格 `0` 假内伤**，不锁死免费打坐与自练；
- 原本真实受伤的老档保留既有 `oldFullHp - maxhp` 真实内伤差值；战斗中存档不凭空回血。

---

## 四、内容数据冻结变更（`content/packs/**`；`anping-demo` 严格 `0` 改动）

### 4.1 解除 `Lv 245 / 250 -> 255` 授武与秘籍断点（闭环 `DOMAIN-P1-04`）

为彻底消灭终极十级对内功与轻度玩家的 `130~200h` 死墙，仅在 `wuxia-world` 所属内容包调整以下高阶授武/秘籍上限（全部在 `schemas.ts` `max(255)` 合法范围内，0 破坏现有任何单测，且严格不触碰 `content/core/**` 与 `content/packs/anping_demo/**`）：

| 文件路径 | 目标 NPC / 秘籍 ID | 上限调整明细 | 保持不变（严控平衡边界） |
| :--- | :--- | :--- | :--- |
| `content/packs/pack2_sects/npcs.yaml` | `npc_p2_lone_hero_chu`（楚寒江） | 8 门 `basic_*`：`250 -> 255`（保留 `exp >= 200,000` 条件） | 无 |
| `content/packs/pack2_sects/npcs.yaml` | `npc_p2_yuntai_xuanwei`（玄微真人）<br/>`npc_p2_bagua_yan_zidian`（严紫电）<br/>`npc_p2_lingxue_bai_chenshuang`（白沉霜） | 3 位掌门各自 4 门核心武学（内/轻/拳/兵）：`245 -> 255` | 掌门所授 `basic_*` 仍保持 `180` |
| `content/packs/pack3_jianghu_finale/npcs.yaml` | `npc_p3_huajian_li_qingyi`（李清漪）<br/>`npc_p3_chilian_yu_canglan`（余沧澜）<br/>`npc_p3_xuanying_xie_wuying`（谢无影） | 3 位掌门各自 4 门核心武学（内/轻/拳/兵）：`245 -> 255` | **`skill_huajian_zhuyan_art` 保持 `245`**、**`skill_chilian_xiayi_lore` 保持 `200`**（防容貌与血限被动越界） |
| `content/packs/pack2_sects/items.yaml`<br/>`content/packs/pack3_jianghu_finale/items.yaml` | `item_manual_shenfa_scroll`<br/>`item_manual_pojun_fist`<br/>`item_manual_chisha_remnant`<br/>`item_manual_yangyuan_tome`<br/>`item_manual_duanchao_manual` | 秘籍内 `basic_*`：`250 -> 255`；4 门 T3 绝学（破军刚拳 / 赤煞血爪 / 太和养元功 / 惊澜断潮刀）：`245 -> 255` | **`skill_xiaoyao_liufeng_step`（T2）保持 `220`**、**`skill_xiaoyao_shixue_jin`（吸血被动）保持 `150`** |

> 说明：升至 `255` 级本身仍受原版经验墙 `exp >= floor(254^3 / 10) = 1,638,706` 严格把关，不会让中前期玩家越级白嫖。

### 4.2 「玩法指南」`ui_guide` 同步（`0 B` 代码包体积，闭环 `DOMAIN-P1-02 / P1-03`）

在 [content/packs/anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L35) 卡片二「基本功与门派武学」中「门派与散人」行后追加 `1` 行纯数据说明（仅增 `world_gzip9` 约 `+60 B`，占 `code_gzip9` **`0 B`**）：

```text
博采众长|各门类除最高1门主修外，其余满20级即化底蕴：内功厚根骨血内、轻功增敏捷、拳脚长臂力、百兵通招增悟性，并提潜能与换派追赶
```

### 4.3 明确不改动的范围（奥卡姆剃刀，闭环 `DOMAIN-P2-03`）

- 安平镇日常打工（搬石/翻药/抄书/垂钓）与六岭 6 处一次性宝匣保持原样；
- 顾先生《读书识字》最高 `180` 级及逐级学费结构保持原样；
- 所有门派入派性别规则、拜师条件、出师机制与神兵锻造配方保持原样。

---

## 五、极简纯文本 UI 规范与三性别公平对账（闭环 `DOMAIN-P1-02 / P2-01 / MATH-P1-03 / P2-03`）

### 5.1 引擎预格式化输出（`queries.ts` & `protocol-types.ts`，最大限度压低前端包体）

在 `CharacterTextSheetVM`（[protocol-types.ts:L537](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L537)）新增 2 个可选字段（`excessCount === 0` 或有效整数加成全为 `0` 时均省略不返，确保新手、单派及仅有单门 `T1` 非内功 `lv 20..26` 尚在积淀期时人物页与武学页完全一致，绝不出现双页错位）：

1. **`masteryLines?: string[]`**（供「人物属性」页紧邻 `门派被动` 渲染，`1~2` 行，**严禁打印 `+0` 项**；若两条皆空则省略该字段）：
   - 四维行（仅当 `bon/agi/str/int` 至少 1 项 `> 0` 时拼装）：
     `武学底蕴（兼修10门）：根骨+8 · 敏捷+7 · 臂力+7 · 悟性+9`
   - 增幅行（仅当 `extraFullHp/extraFullFp/idlePotPct` 至少 1 项 `> 0` 时拼装）：
     `底蕴增幅：气血+152 · 内限+405 · 潜能+15%`
2. **`masterySkillLine?: string`**（供「武学」页紧接 `已学武功（N）` 标题下方渲染极简 `1` 行 `.soft-card`，不与人物页重印全量明细；**硬性护栏：仅当 `masteryLines.length > 0` 时返回**，防止 `lv 20..26` 单门 `T1` 全零整数加成时误报「已汇入人物四维血内」）：
   - 当 `idlePotPct > 0`：`博采众长（兼修10门生效）：已汇入人物四维血内 · 潜能+15% · 同系追赶+35%`
   - 当 `idlePotPct === 0`：`博采众长（兼修1门生效）：已汇入人物四维血内 · 同系追赶+35%`

### 5.2 前端极简接入点（`apps/mobile-web/src/`，精确行号对齐 `main @ 131ea86`，预计净增 `<= +80 B` `code_gzip9`）

1. **[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx)**：
   - 人物属性页（紧邻 `L308` `char-sect-passives` 下方）：若 `charVm.masteryLines?.length`，复用既有 `.span-heal.ds` 渲染 `1~2` 行纯文本（0 新增 CSS）；
   - 武学页（紧接 `L419` `skills-list-header` 下方）：若 `charVm.masterySkillLine`，复用既有 `.soft-card` + `.ds` 渲染 `1` 行纯文本；
   - **内功预览口径同步（闭环 `MATH-P2-03`）**：`L444`（及全部内功可达血内预览点）调用 `computeFullFp(eff, p.exp, p.age, p.baseBon, derived.mastery.extraFullFp)`，确保换内功预览不偏低 `-604` 内力。
2. **[gameStore.ts:L270-L278](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L270-L278)** `formatIdleRateSummary`（闭环 `V112-SPEC-ENG-P2-02`）：
   - 括号内全部短标必须通过非空数组 `[forceTag, rates.masteryPotPct > 0 ? \`博采+\${rates.masteryPotPct}%\` : '', capTag, ageTag].filter(Boolean).join(' · ')` 拼装（其中 `forceTag` 与 `ageTag` 均不再自带前后 ` · ` 分隔符）；
   - 当装有门派内功时输出：`（两仪归元功 +132% · 博采+23% · 离线不限时 · 真时增岁，高境驻颜）`；当卸空门派内功但有跨派底蕴时输出：`（博采+23% · 离线不限时 · 真时增岁，高境驻颜）`——**严禁出现孤立前导中点 `（· 博采+23% ...）`**。

### 5.3 三性别满修公平性与成长阶梯对账表（闭环 `DOMAIN-P2-01` & `MATH-P2-05`）

| 成长档位 / 性别配置 | 可装配非基本总门数 | 有效余功门数 | 四维反哺 (`根/敏/力/悟`) | 血内底蕴 (`直血+打坐转血=总血` / `内限`) | 潜能提速 (`挂机` / `主动`) | 占满配比例 |
| :--- | ---: | ---: | :---: | :---: | :---: | ---: |
| **0. `anping-demo` / 单派 4 核 (`P0`)** | `4` | `0` | `+0 / +0 / +0 / +0` | `+0 + 0 = +0` / `+0` | `+0% / +0%` | `0.0%` |
| **1. 刚入首派（武馆 60 + 首派 60）** | `8` | `4` | `+2 / +2 / +2 / +2` | `+39 + 26 = +65` / `+104` | `+4% / +2%` | `17.2%` |
| **2. 双派大成（`P2`）** | `14` | `10` | `+8 / +7 / +7 / +9` | `+152 + 101 = +253` / `+405` | `+15% / +10%` | **`66.0%`** |
| **3. 三派宗师（`P3` 推荐甜蜜点）** | `22` | `18` | `+10 / +10 / +10 / +11` | `+205 + 136 = +341` / `+547` | `+20% / +13%` | **`87.2%`** |
| **4. 男号满修（`gender=0`，无花间）** | **`32`** | **`28`** | **`+12 / +11 / +12 / +12`** | **`+226 + 151 = +377` / `+604`** | **`+23% / +15%`** | **`100.0%`** |
| **5. 女号满修（`gender=1`，无八卦）** | **`32`** | **`28`** | **`+12 / +11 / +12 / +12`** | **`+226 + 151 = +377` / `+604`** | **`+23% / +15%`** | **`100.0%`** |
| **6. 隐匿满修（`gender=2`，无八卦/花间）** | **`27`** | **`23`** | **`+11 / +11 / +11 / +11`** | **`+221 + 147 = +368` / `+589`** | **`+22% / +15%`** | **`97.6%`** |

> 说明：合流去重后的真实全周期养成节奏（`fast 1.0×`、`baseInt=20`、`23h 挂机 + 1h 混打`）：首派 5 刚需+读书 `0->255` 约 **`0.86 天`**（纯挂机 `1.03 天`），出师后每跨 1 派 4 门新功 `0->245` 仅需纯挂机 **`~2.5h`**，五派全满 32 门总计 **`~1.24 天` ~ `2~3 天`轻松爽玩**（`classic 0.6×` 模式下跨 2~3 派约 `3~5 天`、五派全满约 `5~7 天`），完美贴合用户拍板的「比较爽的方案」。

---

## 六、包体预算管控（`code_gzip9 < 184,320 B`）与零冲突 Wave 拆分计划

### 6.1 硬锚定 `main @ 131ea86` 的 `code_gzip9` 预算分解与必做瘦身条款（闭环 `MATH-P1-03` & `SPEC-ENG-P1-03`）

- **实测上线基线**：`v1.1.1 main @ 131ea86` 实测 **`code_gzip9 = 183,791 B`**（JS `179,507 B` + CSS `4,284 B`），距 `< 184,320 B` 硬门禁实余 **`+528 B`**。
- **硬性瘦身条款**：为防止 Wave 2 或 R2 返修逼近红线，将 **随 Wave 1 / Wave 2 同步完成 `>= -180 B` 纯等价瘦身** 升级为**硬门禁必做条款**，将 `v1.1.2` 净代码增量硬控于 **`<= +260 B`**、锁定合流终版 **`code_gzip9 <= 184,050 B < 184,320 B`**（始终保留 **`>= +270 B`** 安全缓冲）：

| 模块 | 文件集合 | 预算上限（`code_gzip9`） | 说明 |
| :--- | :--- | ---: | :--- |
| **引擎底蕴与公式** | `packages/engine/src/{stats,formulas,save}.ts` | `<= +165 B` | `computeCrossSectMastery` 紧凑实现 + `computeFullFp` 第 5 参（`clampInt` 守 `MAX_ENERGY`）+ `save.ts` 3 行防假内伤 |
| **挂机 / 战斗 / 悬赏 / 修炼** | `packages/engine/src/{clock,combat,bounty,cultivation}.ts` | `<= +150 B` | 已删 `#960` 重复 `M_breadth` 与 `k_extra`；`F_CATCHUP = 32` 零额外元组槽；连磋常量改值 `0 B` |
| **VM 预格式化** | `packages/engine/src/{queries,protocol-types}.ts` | `<= +45 B` | `masteryLines` + `masterySkillLine` 预格式化（含 `masteryLines.length > 0` 护栏），避免前端重复拼装 |
| **前端极简渲染** | `apps/mobile-web/src/{ui/PureTextOverlaySheet.tsx,store/gameStore.ts}` | `<= +80 B` | 人物 1~2 行 + 武学 1 行 + `formatIdleRateSummary` 非空 `join(' · ')` + `L444` `computeFullFp` 第 5 参透传；0 新 CSS |
| **配套必做纯等价瘦身（硬条款）** | `packages/engine/src/**` + `apps/mobile-web/src/**` | **`<= -180 B`** | ① `deriveSkillTier` 上移 `stats.ts` 并由 `queries.ts` 重导出（约 `-40 ~ -60 B`）；② 复用引擎/前端高频样板与轻量辅助工具（严禁改名 `.span-*`、公共 `data-testid` 或改变任何外部行为） |
| **内容 YAML** | `content/packs/{anping_town,pack2_sects,pack3_jianghu_finale}/**` | **`0 B`** | 仅占 `world_gzip9` 约 `+100 B`（安全垫 `> 150 KiB`）；`anping-demo` 严格 `0 B` |
| **合计净增量与合流红线** | **锚定 `183,791 B` -> 锁定 `<= 184,050 B`** | **`<= +260 B`** | **Wave 1 结束硬门禁 `<= 183,990 B`；Wave 2 全量合流硬门禁 `<= 184,050 B < 184,320 B`（余 `>= +270 B`）** |

### 6.2 零文件冲突 Wave 拆分与 `/ws` 治理

`v1.1.2` 正式立项时基于 `v1.1.1` 发版后的 `main` 建独立特性分支 `feat/v1.1.2-cross-sect-mastery-and-scaling`，并严格遵守 `/ws` 生命周期拆分为 3 个串/并零冲突 Wave：

- **Wave 1（引擎 + 内容 + 平衡门禁，`/ws` 任务 `v112_wave1_engine_content_mastery`）**：
  - 拥有文件：`packages/engine/src/{stats,formulas,clock,combat,bounty,cultivation,save,queries,protocol-types}.ts`、`packages/engine/tests/**`、`content/packs/{anping_town/patches.yaml,pack2_sects/{npcs,items}.yaml,pack3_jianghu_finale/{npcs,items}.yaml}`、`scripts/check-balance.mjs`；
  - **严禁触碰**：`apps/mobile-web/**`、`content/core/**`、`content/packs/anping_demo/**`、`vite.config.ts`、`pnpm-lock.yaml`；
  - 完成后进入多路独立 CR（领域 + 工程/数值 + 对抗 + Fuzz 压力验证）并 Seal。
- **Wave 2（极简纯文本 UI + 移动端视口验收 + 包体守门，`/ws` 任务 `v112_wave2_pure_text_ui_and_budget`）**：
  - 拥有文件：`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx`、`apps/mobile-web/src/store/gameStore.ts`、`apps/mobile-web/tests/**`；
  - 完成全量单测、PWA/Cap 双构建、`check:pwa-artifacts -- --all`、`360×780 @ 2x` 截图核验（单派隐藏 + 多修展示均零溢出）与交叉 CR 并 Seal。
- **Wave 3（`v1.1.2` 版本冻结、12 项门禁与发布，`/ws` 任务 `v112_wave3_release_freeze`）**：
  - 同步 5 处 `package.json` 与 `save.ts` `ENGINE_VERSION` 至 `1.1.2`、更新 `CHANGELOG.md`、12 项发布门禁全绿、独立双签与线上 `6/6` SRI 核验。

---

## 七、强制回归测试与验收门禁清单

### 7.1 新增与同步引擎单测清单

1. **新增核心单测套件 `packages/engine/tests/v112-cross-sect-mastery-and-scaling.test.ts`（必须 100% 覆盖）**：
   - **`anping-demo` 与单派 4 核零扰动**：`excessCount === 0`，四维/血内/潜能/追赶增量严格为 `0`；
   - **防作弊与换装零抖动**：穿/脱任意装备、换装任意武学、战中缴械，`derived.mastery` 与 `fullHp / fullFp` 严格不变；`lv = 19` 不计入、`lv = 20` 计入；基本功与 `knowledge` 不计入；
   - **三性别全满对账**：男（32 门）、女（32 门）逐项整数完全一致（`12/11/12/12`, `+226/+604`, `+23%/+15%`），隐匿（27 门）精确匹配（`11/11/11/11`, `+221/+589`, `+22%/+15%`）；
   - **挂机双闸、经验隔离与 10 年溢出红线**：单派 vs 五派同级 `expPerHour` 与 `goldPerHour` 严格相等（`0%` 膨胀）；`Lv 200` 换装新派 `Lv 1` 招式挂机不暴跌；卸空内功 `M_force === 1.0`（守住 `ZHOUTIAN-CR-02`）；`IdleRateSnapshot.realmIndex` 恒为 `0..49` 整数；极端 `Lv 255` 满配 `potPerHour === 276,207 < 285,616`；
   - **掌门双模式防倒挂与主动潜能顺序**：`P = 240, 250, 255` 对 `E = 200..238` 恒有 `spar.expGain < duel.expGain` 且 `spar.potGain < duel.potGain`；`Lv 250` 严紫电切磋产出高于 `Lv 200`；`activePotPct` 不放大低级静态 `pot_reward` 保底；`Lv 250` 实战熟练 `levelScale` 生效且 `effort <= 20` 守牢；
   - **悬赏立方根阶数与 `382` 截断**：`scale = 1.25` 下 `tierLv` 按 `cbrt(scale)` 计算无 `+46%` 膨胀；`Lv 255` 悬赏 `scaledEffLv` 与 `buildBountyTargetNpc` 均可突破 `300` 至 `<= 382`；`P4 Lv 100..240` 1h 悬赏落于 `[5.5, 12.5]`；
   - **四模式「触类旁通」`+35%` 与 `Xoshiro128**` 比特级 PRNG 等价**：在 `learn / practice / study_pot / study_manual` 全部 4 种模式下，构造单次批量同时跨越 `Lv 19 -> 20`（兵刃底蕴抬升 `derived.int`）与跨越 `maxSameCatNonBasicLv`（关闭 `+35%` 追赶）的场景，强断言 `N` 次单步 vs `stepBatch(N)` 的 `level / progress / potential / rngState` **100% 比特一致**，且基本功不触发追赶；
   - **老档升级零假内伤回归**：加载模拟 `v1.1.1` 满血多修 `SaveEnvelope v1` 与 `WXM1` 存档后，`maxhp === fullHp`（0 假内伤）且免费打坐/自练可正常执行；加载真实带伤老档保留原有 `fullHp - maxhp` 差值；
   - **终极 `255` 授武/秘籍验证**：`exp >= 1,638,706` 时楚寒江、六派掌门核心武学与 4 门逍遥 T3 秘籍可学至 `255` 级，且 `zhuyan_art (245) / xiayi_lore (200) / shixue_jin (150)` 上限不变。
2. **既有单测同步清单（Spec 预列 2 文件 4 行 + `#1013` 核准 Wave 1 最小同步 3 份引擎测试 + 2 处 Wave 2 前端交接断言）**：
   - [packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts:L443-L444](file:///D:/projects/wuxia-mud/packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts#L443-L444)：`SPAR_FAMILIARITY_EXP_MULT` 断言 `0.55 -> 0.70`，`SPAR_FAMILIARITY_SKILL_MULT` 断言 `0.6 -> 0.75`；
   - [packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts:L261, L322](file:///D:/projects/wuxia-mud/packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts#L261-L322)：因 `§4.1` 将玄微真人核心武学与 `item_manual_pojun_fist` 授武/研读上限由 `245` 延至 `255`，同步将 `L261`（`skill_xuanzhen_liangyi_sword`）与 `L322`（`skill_xiaoyao_pojun_fist`）的 `until_stop` 满级断言由 `.toBe(245)` 更新为 `.toBe(255)`；
   - **Wave 1 实施期 `#1013` 核准最小同步的 3 份引擎测试（均由 Spec `§3.1/§3.4` 合法生效触发，0 断言削弱）**：
     - `packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts`：`L166/204/273/311-312/430` 随 `peerDuelExp(t)` `+5*max(0,t-10)` 精确对齐数值，`L447/L450` 熟招字面量 `0.55/0.6` 同步至 `0.70/0.75`；
     - `packages/engine/tests/v100-full-hero-systems.test.ts:L175,L189`：mock 夹具 `skill_youth_face` / `skill_blood_sutra` 的 `slot_category` 修正为 `'knowledge'` 对齐真实 `wuxia-world` 包；
     - `packages/engine/tests/v109-sect-graduation-and-transfer.test.ts:L358-361`：夹具直接内存写入第二门非基本内功后同步 `fullHp/maxhp/hp` 对齐真实习得路径；
   - **Wave 2 前端交接同步的 2 处断言（Wave 1 严守 0 碰 `apps/mobile-web/**`）**：
     - `apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx:L181`（随 `PureTextOverlaySheet.tsx:L444` 透传 `extraFullFp` 同步为含 `+72` 底蕴内限）与 `L611`（`T-CBT-02b` 独立夹具隔离 `T-CBT-02a` 连磋 5 场后的 `0.70/0.75` + `levelScale` 状态轨迹）；
   - 其余既有全部单测（含 `cultivation-clock-replay.test.ts`、`v105` 其余断言、`v108` 40 种子悬赏与 540 组战斗矩阵、`v1010-force-terminology-guard.test.ts`、`v1011` 其余 PRNG 批量等价断言、`mobile-web` 其余 `19/20` 文件）须 **100% 原样零改动通过**。

### 7.2 平衡、包体与前端验收门禁

1. **`pnpm run content:balance-check`**：保留全部既有 `690` 场 0 退化，并在 `Gate-M5E` 新增多修宗师实战组（`P3` 三派 18 余功 + **`P5 @ Lv 255`** 32 门满修含双被动），硬门禁：`6 大掌门 >= 4 合`、`归墟双尊 >= 8 合`、`draws === 0`、`anomalies === 0`、`Gate-M2 pdef <= 165`、`Gate-M4A rhoHeavy ∈ [0.48, 0.92]`。
2. **前端与双端构建门禁**：`pnpm -r test`、`pnpm -r typecheck`、`pnpm run content:build`、`pnpm run check:cleanroom`、`pnpm run check:zero-graphics`、`pnpm run build:pwa`、`pnpm run build:cap`、`pnpm run check:pwa-artifacts -- --all`（确认 `code_gzip9 < 184,320 B`、`world_gzip9 <= 262,144 B`、`6/6` SRI 全齐、`anping-demo.bundle.json` SHA-256 零变动）。
3. **移动端实机视口验收（`360×780 @ 2x`）**：验证单派（底蕴块隐藏）与多修（人物页 1~2 行 + 武学页 1 行 + 挂机 `· 博采+X%` + 内功预览含 `extraFullFp`）均零裁切、零溢出、零 Emoji 与零术语违规。
