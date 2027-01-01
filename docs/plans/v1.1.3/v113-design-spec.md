# `wuxia-mud` `v1.1.3` 冻结规格设计书（累计总伤害与拉扯受击结算 × 战斗武功进度重塑）

- **文档状态**：**冻结候选版 Spec v1.1（已完成 Phase 2 双路独立 Spec R1 CR 全部 `6×P1 + 5×P2` 缺陷修订闭环：吸收 `#1074` `v113-cr-adversarial` `4×P1 + 2×P2` 与 `#1076` `v113-cr-eng` `3×P1 + 3×P2`，其中 `ADV-SPEC-P1-02` 与 `V113-SPEC-ENG-P1-01` 独立汇合；提交双审 Round 2 复签 PASS 后正式封冻进入 Wave 1）**
- **制定角色**：`v113-pm-controller`（专职进度把控、需求对齐、跨轨无缝收敛与防漏洞总控；严守规划期 0 产品源码/YAML 改动）
- **版本基线与口径**：硬锚定已上线主干 **`v1.1.2` `main @ a0724cd`**（`HEAD === origin/main === tag v1.1.2`，`/ws` `69/69` Sealed，`55/55` 测试文件 `336/336` 用例全绿，`786` 场平衡 `0` 平 `0` 异，Node `zlib(9)` 实测 **`code_gzip9 = 183,966 B`** 距 `< 184,320 B` 硬红线实余 **`+354 B`**，`world_gzip9 = 109,726 B`，`anping-demo.bundle.json` SHA-256 冻结）；版本号按十进制演进 **`1.1.2 -> 1.1.3`**，拟建特性分支 `feat/v1.1.3-combat-settlement-and-proficiency`。
- **上游一手调研、独立 CR 与总控台账**：
  - 调研轨道 A（累计总伤害 + 拉扯受击结算与防刷）：[research-damage-and-endurance-settlement.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/research-damage-and-endurance-settlement.md)（`#1060` 方案 A，含 `7,128` 组合全矩阵与 `975` 步 `EXP/合` 严格递减证明）
  - 调研轨道 B（战斗武功进度增幅定量重塑）：[research-combat-skill-proficiency.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/research-combat-skill-proficiency.md)（`#1059` 方案 1 `k = 0.52`，含真机截图反演与 7 档全周期对账）
  - Spec R1 独立交叉 CR：[spec-cr-adversarial.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/spec-cr-adversarial.md)（`#1074`，`4×P1 + 2×P2`）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/spec-cr-eng.md)（`#1076`，`3×P1 + 3×P2`）
  - 全流程进度与风险总控台账：[v113-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-control-ledger.md)
- **合规声明**：纯文本 Markdown（UTF-8 无 BOM + LF 换行），0 Emoji，0 洁净室禁词，0 历史停用术语。

---

## 一、核心目标、真机基准与不可突破硬红线

### 1.1 问题基准与核心交付目标

用户提供真机实战截图（`21:02` 凌雪剑殿 `16合` 切磋胜掌门【白沉霜】，战后经验 `96万`，`实战经验 +20376 · 潜能 +9169`，而 `武功进度：惊鸿掠雪步 +42、寒梅剑法 +39、基本内功 +35等6门`），暴露出现网战斗结算的三重体验失衡。本版 **`v1.1.3`** 严格聚焦纯引擎战斗结算与成长体系（**零前端 UI/CSS 改写、零内容包 YAML 改动**，避免与 `v1.1.4` 审美叙事重构产生任何写边界冲突），一次性收敛解决三大核心诉求：

1. **累计有效总伤害真实入账与击穿回血阶梯褒奖（轨道 A · 方案 A）**：
   - 建立唯一记账助手 `addTrackedDamage`，按实际扣血 `preEnemyHp - c.enemyHp` 累加普攻、绝招、招架余震（`chipDamage > 1`）、回合末毒伤 DOT 及预留反伤接口，**彻底排除斩杀溢出伤害与敌方自残 `self_hp_cost_pct`**；
   - 伤害倍率分母锁死不可变 `fullEnemyHp`（不受决斗内伤缩血干扰）；超过 `1.0×` 满血后在 `1.0× ~ 2.0×` 走 $C^0$ 连续、有界斜率（消除 $\sqrt{d-1}$ 无穷斜率）、分段 $C^\infty$ 凹递减 `overDmgFrac = min(0.5, 1 - 1/d)`（**`2.0×` 硬顶封口**，同级/越级最高 `+25%`，`r < 0.7` 严格归零），如实褒奖打穿 `李清漪`（`芳华润脉`）、`霜狼毒手`（`血煞燃脉`）等回血强敌的额外输出。
2. **回合拉扯与承受攻击历练纳入结算（轨道 A · 方案 A）**：
   - 新增可选追踪字段 `enemyAttacksEndured`，仅在 `resolveSingleStrikeCore` `!isP` 敌方真实出招判定（被命中/招架/闪避）时 `+1`，排除敌方定身罚站与 0 段纯架势；同步收口 `totalHits === 0 && !move.consumes_turn` 免回合纯增益虚增 `playerActions` 的漏洞；
   - 构造三重防空转耦合交互次数 `effEx = min(endured, floor(1.5 * playerActions), floor(1.25 * roundsFought))`，采用 `effEx <= 6` 零膨胀、`effEx ∈ [6, 30]` 有理双曲凹饱和 `sEnd = 1.5*u/(u+12)` 与实力比门控（`r < 0.7` 严格 `0`，越级最高 `1.5×`），令 10~25 合越级苦撑与长回合险胜获得直观回报，同时在数学上证明 `N = 6..200` 单位回合效率 `EXP/合` 严格递减。
3. **战斗武功进度增幅重塑与角色排序纠偏（轨道 B · 方案 1 `k = 0.52`）**：
   - 以已计算升级阈值 `threshold = (L+1)^2` 构建无断点二次锚定 `lScale = 1 + max(0, threshold / 961 - 1) * 0.52 * roleW * uG2`（`Lv <= 30` 恒 `1.0` 零扰动；平滑反虐菜 `uG = isGmSk ? 1 : clamp((rSk - 0.5) * 3, 0, 1)` 同步消除 `0.5` 断崖与 `Lv 251..254` 掌门倒挂；复用 `gmFloor`）；
   - 将 `uses > 16` 凹展至 `28`，经统一 `addForceUseWeight(..., fpSpent)` 追踪全口径战斗耗内并按 `nbForceUses` **占比守恒分摊 + `Math.min(uses, fpShare)` 自限**补强内功（彻底封死战中切换多门内功克隆与首合耗内收手速刷）；叠加角色权重 `roleW`（`1.0 / 0.85 / 0.75 / 0.65`）、受 `fightGate = oldLevel > 30 && (ratio >= 0.7 || isGmSk)` 与 `uG2` 双平滑约束的 `M_fight ∈ [1.00, 1.38]`、统一当档 `cap` 封顶下的战中同系触类旁通 `+35%` 及既有连磋 `0.75×`；
   - 使 `Lv 190` 16 合胜掌门主力武功由 `v1.1.1` `+39~+42`（`0.11%` 级）/`v1.1.2` `+334~+420`（`< 1.15%` 级）提升至 **`+1,651 ~ +2,079`（`4.53% ~ 5.70%` 级，连磋约 `24~30` 场突破 1 级）**，`Lv 60..250` 常规单派全 7 门实战进度合计仅占同场潜能购买力的 **`~3.3% ~ 3.6%`（`<= 4%`）**，既直观有感又绝不架空《英雄坛说》请教/潜能体系，并彻底终结「轻功反超主剑法」倒挂。

### 1.2 不可突破的 8 条红线与 PM 跨轨纠偏定案

| 红线 ID | 硬性约束 | 本规格书锁定条款 |
| :--- | :--- | :--- |
| **RL-113-01** | **养回血怪反刷伤害封顶** | 累计伤害按 `preEnemyHp - c.enemyHp` 严格去溢出、排除 `self_hp_cost_pct`、分母锁死 `enemyFullHp`；`overDmgFrac` 在 `2.0×` 硬封顶（`500%` 血与 `200%` 血严格等价）；`r < 0.7` 严格归零。 |
| **RL-113-02** | **拖回合/空转/定身白打/换内功刷分全封死** | `effEx` 三重耦合封死吸气空转、免回合架势刷行动与定身白打；`effEx = 30` 硬封顶（31~200 合增量 `0`）；全段 `N = 6..200` `EXP/合` 严格递减（`SkillGain/合` 在 `N ≈ 6` 见顶后随长拖严格递减）；`fpUses` 按 `nbForceUses` 占比守恒并受 `min(uses, fpShare)` 自限，封死战中多内功克隆与首合耗内收手速刷。 |
| **RL-113-03** | **严禁满级虐菜刷经验与熟练度** | 经验/潜能拉扯与超伤加成在 `r < 0.7` 严格归零；武功进度 `mFight` 与长战 `effort` 封顶经共享 `fightGate = oldLevel > 30 && (ratio >= 0.7 || isGmSk)` 与 `uG2` 同步平滑护卫，封死高修带低级副功养弱回血怪；`rSk <= 0.50` 彻底关闭二次放大（`uG = 0`），`v112` `bully250 === 0` 原样保持。 |
| **RL-113-04** | **严格单调链、平滑连续与模式层级不变量** | 经验恒守 `0 <= effort <= glancing <= penetrated <= penCap < modeWinExp <= effectiveWinExp` 与 `spar < duel`；潜能恒守 `spar < duel`；武功进度统一使用当档 `cap` 封顶（含 `+35%` 追赶后二次钳制），在 `Lv 1..255` 全域 `0` 击穿、`effortCap` 随 `sEnd * uG2` 平滑爬坡消除 `18×` 断崖、`uG` 含 `isGmSk ? 1` 消除 `Lv 251..254` 掌门倒跌。 |
| **RL-113-05** | **严守《英雄坛说》请教/潜能与四道门槛** | `Lv 60..250` 常规单派全 7 门单场实战进度合计占同场潜能 `<= 4%`（含跨派追赶 `+35%` / 悬赏 `0.4×` / `2×` 血量极限长战亦 `<= 10%`，`Lv 20` 早期沿用既有前期快节奏）；严守 `max_skill_level = 255`、非基本功 `required_basic` 上限、`ExpGate(oldLevel)` 经验门槛与**单场最多突破 `+1` 级**；保留 `180s` 同 NPC 招路渐熟（`0.70×` 经验 / `0.75×` 熟练度）。 |
| **RL-113-06** | **老档兼容与 `Xoshiro128**` 零漂移** | `SaveEnvelope v1`（`CURRENT_SAVE_SCHEMA_VERSION = 1`）与 `WXM1` 100% 向后兼容；3 个新字段均可选且 `0` 省略编码；**结算纯闭式 0 RNG 消耗**，`cultivation.ts` 四模式 `F_CATCHUP = 32` 保持 100% 比特等价。 |
| **RL-113-07** | **包体红线与实测有效等价瘦身硬门禁** | 锚定 `main @ a0724cd` `code_gzip9 = 183,966 B`（余 `+354 B`）；基于生产包实测瘦身前双轨合流增量 `~+605 ~ +635 B`，将 §4.2 经验真去重瘦身池 **`OPT-113-01 .. OPT-113-07`（合计目标 `>= -455 ~ -485 B`，含 `OPT-113-07` 一等必做）** 设为 Wave 1 硬条款，执行「**每项瘦身必经 `build:pwa` `gz9` 验真、反向增胖一律回退**」铁律，锁死终版 **`code_gzip9 <= 184,120 B < 184,320 B`**（余 `>= +200 B`），`sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5 files`。 |
| **RL-113-08** | **冻结资产、单测与 786 场平衡零退化** | `anping-demo.bundle.json`（SHA-256 `BBE50409...`）、`pnpm-lock.yaml`、`content/**`、`apps/mobile-web/**` 严格 **`0` diff**；全仓仅校准 `v104:L289` 1 行无回血夹具数值（`700 -> 680`），其余 `55/55` 测试与 `786` 场平衡 `0` 平 `0` 异全绿。 |

---

## 二、PM 跨轨无缝收敛裁决表（消除轨道 A / B 全部接缝冲突）

在收敛 `#1059`（轨道 B）与 `#1060`（轨道 A）过程中，PM 逐行对照 `main @ a0724cd` 源码检出并拍板以下 **6 项跨轨关键接缝**，作为唯一权威口径：

| 接缝编号 | 跨轨差异 / 隐藏风险 | PM 冻结裁决（唯一实现口径） |
| :--- | :--- | :--- |
| **SEAM-01** | 轨道 A 规定缺省 `enemyAttacksEndured` 严格按 `0` 处理防 `WXM1` 漏洞；轨道 B 曾建议旧档回退取 `t.roundsFought`。 | **强制采纳轨道 A**：全函数统一 `const endured = t.enemyAttacksEndured ?? 0;`，**严禁**在任何分支回退 `t.roundsFought`，彻底杜绝「定身白打 `endured = 0` 在 `WXM1` 省略后读档被错算为 `roundsFought` 次受击」的往返漏洞。 |
| **SEAM-02** | 轨道 B 原设计独立计算 `sqrt(max(0, d - 1))`（在 `d = 1+` 斜率无穷大）与原始 `endured`（未经过 `effEx` 三重防空转耦合），既重复算又耗 `+50 B`。 | **统一正交复用轨道 A 中间量**：轨道 B 直接复用轨道 A 的 `overDmgFrac ∈ [0, 0.5]`（$C^0$ 连续、有界斜率、`2.0×` 封顶）与 `sEnd ∈ [0, 1.0]`（含 `effEx` 三重耦合与 `effEx = 30` 封顶），定义 **`fightBonus = 0.4 * overDmgFrac + 0.18 * sEnd`**（天然锁在 `[0, 0.38]`），并经共享 `fightGate` 与 `uG2` 平滑缩放得 `M_fight ∈ [1.00, 1.38]`，立省 `~50 B` 且无双重通胀。 |
| **SEAM-03** | 轨道 B 对长战 `effort` 放宽上限写为 `endured >= 8 && playerActions >= 6` 且 `Math.max(20, ...)` 未显式限制 `oldLevel > 30`（且 `effEx = 7->8` / `rSk = 0.799->0.800` 存在 `18×` 断崖）。 | 统一收口为 **`fightGate && sEnd > 0 ? Math.max(20, Math.floor(threshold * 0.008 * sEnd * uG2)) : stdEffCap`** 并前置为当前档位唯一封顶 `cap`（同时钳制基础收益与 `+35%` 追赶）：`effEx <= 6` 时 `sEnd === 0` 严格锁 `<= 20`，`effEx = 7..30` 连续平滑爬坡至 `0.8%`，`Lv 1..255` 全域 `0` 越界、消除 `18×` 断崖。 |
| **SEAM-04** | `fpSpent` 若分散在普攻/绝招/吸气 3 处单独累加容易漏掉招架加力耗内或虚增字节。 | 统一收口到 **`addForceUseWeight(track, forceSlot, fpSpent)`** 单一入口（`combat.ts:L518`）：仅当 `fpSpent > 0` 时累加 `track.fpSpent = (track.fpSpent ?? 0) + fpSpent` 并记 `usedSkills` 权重；结算端按 `nbForceUses` 占比守恒分摊并受 `Math.min(uses, fpShare)` 自限，自然覆盖全口径耗内且 100% 封死多内功克隆与首合耗内收手。 |
| **SEAM-05** | `v104:L289` 合成夹具 `peerTrack.directDamageDealt = 700` 大于无回血 NPC `周教头` 真实 `full_hp = 680`，导致 `L311/L312/L430` 触发 `+1.43%` 超血量奖励。 | **定案校准夹具**：将 `v104:L289` `directDamageDealt: 700` 校准为真实无溢出满血 `680`（与无回血 NPC 真实可扣血量语义一致），使 `v104` 原有 `2760 / 1518` 断言 **0 削弱原样通过**；超血量回血奖励由新增 `v113` 专项测试全面覆盖。 |
| **SEAM-06** | 轨道 A 提出的可选战报短标（如 `苦战历练`，`~+30~40 B`）与 `v1.1.4` 战报叙事重构重叠且挤压包体；两路瘦身清单有 3 项重叠。 | **定案**：① 本版**不新增**战报括号短标（`0` 文案变动，省 `~35 B`，保持 `v104`/`v106` 文案零扰动且不与 `v1.1.4` 冲突）；② 战中同系「触类旁通 `+35%`」经 `stats.ts` 共享 `hasCrossSectCatchup` 纳入本版默认交付；③ 两路瘦身清单彻底去重、剔除实测反向增胖项，并把 `OPT-113-07` 升级为 Wave 1 必做一等条款。 |

### 2.2 Phase 2 Spec R1 双审全部缺陷闭环总表（`6×独立 P1 + 5×P2` 100% 闭环）

| CR 编号 | 级别 | 来源 | 检出问题摘要 | Spec v1.1 精确闭环落点与验证结果 |
| :--- | :---: | :---: | :--- | :--- |
| **`ADV-SPEC-P1-01`** | **P1** | `#1074` | 全局 `fpUses` 克隆至全部切换内功（`13.2×` 倍增）+ 低 `maxfp` 首合耗内收手（`6.6×`） | `§3.3` `candidates` 循环累加 `nbForceUses`，按 `fpShare = def.is_basic ? fpUses : floor(fpUses*uses/max(1, nbForceUses))` 且 `Math.min(uses, fpShare)` 自限；8 门切换蹭单从 `+1,343` 压至 `+81`，首合收手从 `+584` 压至 `+163`，表 3-1 `21/21` 格比特不变。 |
| **`ADV-SPEC-P1-02` / `V113-SPEC-ENG-P1-01`** | **P1** | `#1074` & `#1076` 汇合 | `hasCrossSectCatchup (+35%)` 置于 `effort` 封顶后且按 `capNorm` 截断，全域 `5,994` 处击穿 `<= 20` / `<= 0.8%` | `§3.3` 上提当档唯一封顶 `cap`，同步化简 `baseGain = Math.min(cap, Math.max(rSk >= 0.5 ? 1 : 0, rawG))` 并在 `+35%` 后再按 `Math.min(cap, ...)` 截断；`Lv 1..255` 全域 `0` 击穿且反向省 `~15~20 B`。 |
| **`ADV-SPEC-P1-03`** | **P1** | `#1074` | `uG` 漏缺 `isGmSk` 保护，致 `Lv 251..254` 在 7/9 掌门倒跌（`E=200` 达 `-18.9%`） | `§3.3` 改为 `const uG = isGmSk ? 1 : Math.max(0, Math.min(1, (rSk - 0.5) * 3));`；【玄微真人】`Lv 240..254` 单调爬升 `2,803 -> 2,964 -> 2,980 -> 2,996 -> 3,013 -> 3,029`，`E=200` 亦全段单调无倒跌。 |
| **`ADV-SPEC-P1-04`** | **P1** | `#1074` | `effortCap` `18×` 断崖、`mFight` `+39.5%` 断崖、`P=240` 带副功养弱回血【梅婆婆】仍吃满 `mFight=1.38` | `§3.3` 引入共享 `fightGate = oldLevel > 30 && (ratio >= 0.7 || isGmSk)`；`mFight = fightGate && pa >= 3 ? 1 + fightBonus * uG2 : 1`；`effortCap = fightGate && sEnd > 0 ? Math.max(20, floor(threshold * 0.008 * sEnd * uG2)) : stdEffCap`。`effEx=5..30` 平滑递进 `20->20->58->108->189->324->407->504`，【梅婆婆】副功双双锁死。 |
| **`V113-SPEC-ENG-P1-02`** | **P1** | `#1076` | `OPT-113-06` `formulas.ts:L169` 与 `cultivation.ts:L754` 非等价；`OPT-113-02` 遗漏保留 `CombatStatusSummary.phantomDodge` 公共字段 | `§4.2` 从 `OPT-113-06` 剔除 `formulas.ts:L169` 与 `cultivation.ts:L754`（仅留 5 处严格等价整数站点）；`OPT-113-02` 明文锁定「仅删局部布尔 `let phantomDodge = false`，返回值保持 `phantomDodge: phantomEvaBonus > 0`」。 |
| **`V113-SPEC-ENG-P1-03`** | **P1** | `#1076` | `§4.2` 低估真实合并增量（实测 `+595~+615 B`，含 P1 补丁 `+605~+635 B`），且 `optKeys`/`后缀常量`/`OPT-113-05` 含反向增胖与重复计账 | `§4.2` 与总控台账同步更新真实实测账本；删除 `optKeys (+14 B)`、后缀抽常量 `(+16 B)` 与重复计账；`OPT-113-04` 改直调 `reg.getBasicSkillForSlot(slot, weaponType)`、`OPT-113-05` 改复用 `MASTERY_CATS.includes(cat)`（实省 `-14 B`）；将 `OPT-113-07`（目标 `>= -285 ~ -310 B`，总池 `>= -455 ~ -505 B`）升为 Wave 1 一等必做并立下「逐项 `build:pwa` `gz9` 验真、反向增胖一律回退」铁律。 |
| **`ADV-SPEC-P2-01/02` & `V113-SPEC-ENG-P2-01/02/03`** | **P2** | `#1074` & `#1076` | `RL-113-05` 限定条件、`$C^1$ -> $C^0$`、迷烟障目零行动注记、`SkillGain/合` 峰值、`save.ts`/`combat.ts` 行号与 TS 类型收窄、`addTrackedDamage` `Math.max` 防御、既有夹具与表 3-1 战前经验口径 | 全部 `5/5` 项已同步精准修订入 `§1.1-1.2`、`§3.1`、`§3.3-3.4`、`§4.2`、`§5.1-5.2`。 |

---

## 三、引擎核心数据结构与闭式公式冻结规格（`packages/engine/src/`）

### 3.1 运行态类型与追踪记账点（`state-types.ts`、`combat.ts`）

#### 1. `CombatGrowthTracker` 可选字段扩展（[state-types.ts:L61-L69](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L61-L69)）

```ts
export interface CombatGrowthTracker {
  playerActions: number;
  roundsFought: number;
  directHitsLanded: number;
  piercedHits: number;
  directDamageDealt: number;
  internalInjuryDealt: number;
  usedSkills: Record<string, number>;
  /** 玩家对敌造成的累计实际有效扣血总计（含普攻/绝招/招架余震>1/毒伤DOT；不含溢出与敌自残）；默认 0 省略 */
  totalDamageDealt?: number;
  /** 玩家实际承受敌方发起的攻击判定次数（被命中/招架/闪避均计，不含敌定身与0段架势）；默认 0 省略 */
  enemyAttacksEndured?: number;
  /** 玩家本场战斗实际消耗内力总计（普攻加力/绝招耗内/吸气）；默认 0 省略 */
  fpSpent?: number;
}
```

- `createEmptyCombatGrowthTracker()`（`combat.ts:L121-L130`）**不初始化**这 3 个可选字段（保持初始省略）。

#### 2. 精确记账钩子（全部位于 `packages/engine/src/combat.ts`）

1. **统一有效伤害助手 `addTrackedDamage`**（含畸形低值防御 `V113-SPEC-ENG-P2-02`）：
   ```ts
   function addTrackedDamage(c: ActiveCombatState, actualDmg: number, isDirect: boolean): void {
     if (actualDmg <= 0) return;
     const t = ensureCombatGrowthTracker(c);
     t.totalDamageDealt = Math.max(t.totalDamageDealt ?? 0, t.directDamageDealt) + actualDmg;
     if (isDirect) t.directDamageDealt += actualDmg;
   }
   ```
   - **招架余震**（`combat.ts:L1351-L1354`，`isP` 分支）：
     ```ts
     const preHp = c.enemyHp;
     c.enemyHp = clampInt(preHp - chipDamage, 0, c.enemyMaxHp);
     if (chipDamage > 1) addTrackedDamage(c, Math.min(preHp - c.enemyHp, chipDamage - 1), true);
     ```
   - **直接命中**（`combat.ts:L1390-L1398`，`isP` 分支）：
     ```ts
     const preHp = c.enemyHp;
     c.enemyMaxHp = Math.max(1, c.enemyMaxHp - internalInjury);
     c.enemyHp = clampInt(preHp - totalDamage, 0, c.enemyMaxHp);
     const actualDmg = Math.max(0, preHp - c.enemyHp);
     const track = ensureCombatGrowthTracker(c);
     track.directHitsLanded += 1;
     addTrackedDamage(c, actualDmg, true);
     track.internalInjuryDealt += internalInjury;
     if (totalDamage > effectiveTargetPdef || internalInjury > 0) track.piercedHits += 1;
     ```
   - **回合末敌方毒发 DOT**（`combat.ts:L2187-L2190`）：
     ```ts
     if (enemyPoison > 0 && c.enemyHp > 0) {
       const actualPoison = Math.min(c.enemyHp, enemyPoison);
       c.enemyHp -= actualPoison;
       addTrackedDamage(c, actualPoison, false);
       poisonParts.push(`${npc.name}毒发气血 -${enemyPoison}（剩 ${c.enemyHp}/${c.enemyMaxHp}）`);
     }
     ```
   - **严禁记账项**：`applyActiveMoveUpfrontCosts`（`combat.ts:L1719-L1724`）中的敌方自残 `self_hp_cost_pct` **严禁**调用 `addTrackedDamage`。

2. **承受敌方攻击次数 `enemyAttacksEndured` 记账点（`combat.ts:L1239` `resolveSingleStrikeCore` 入口）**：
   - 在 `const [isP, npc, c, ...] = ctx;` 后立即执行：
     ```ts
     if (!isP) {
       const gt = ensureCombatGrowthTracker(c);
       gt.enemyAttacksEndured = (gt.enemyAttacksEndured ?? 0) + 1;
     }
     ```
   - 仅在敌方真实发动攻击判定（普攻、1 段绝招、多段连击每击在 `p.hp > 0` 守卫内）时 `+1`；敌定身跳过与 0 段纯架势严格 `+0`。

3. **统一内力消耗 `fpSpent` 与免回合自增益 `playerActions` 收口（`combat.ts:L518-L553, L1857, L2503`）**：
   - `addForceUseWeight(track: CombatGrowthTracker, forceSlot: EffectiveSlotSkill, fpSpent: number): void`：
     ```ts
     function addForceUseWeight(track: CombatGrowthTracker, forceSlot: EffectiveSlotSkill, fpSpent: number): void {
       if (fpSpent <= 0) return;
       track.fpSpent = (track.fpSpent ?? 0) + fpSpent;
       if (forceSlot.activeSkill?.id) addSlotUseWeights(track, forceSlot, 1, 1);
       else addSkillUseWeight(track, forceSlot.basicSkill?.id, 1);
     }
     ```
     在 `recordPlayerNormalAttackSkills`（`L531`）、`recordPlayerSpecialSkills`（`L552`）与 `resolveCombatInhaleInPlace`（`L2503`）统一传入对应 `fpSpent / totalFpSpent / spentFp`。
   - `recordPlayerSpecialSkills(..., countsAction = true)`：仅当 `countsAction` 为 `true` 时执行 `track.playerActions += 1`；在 `executeActiveMoveInPlace` 的 `totalHits === 0` 分支（`L1857`）传入 `move.consumes_turn`，使免回合 0 段纯增益架势（`consumes_turn === false`）不再虚增 `playerActions`（其 `usedSkills` 与 `fpSpent` 仍正常记账）。
   - **有意防刷边界注记（`ADV-SPEC-P2-01` / `V113-SPEC-ENG-P2-02`）**：全仓 `52` 招中，玄影派【沧溟潜息功·迷烟障目】（`act_xuanying_miyan`）是唯一 `hits === 0 && consumes_turn === false` 且对敌施毒的招式。维持 `countsAction = move.consumes_turn` 可防止玩家首合仅放免回合招即「收手」绕过 `playerActions === 0` 守卫；若玩家全场只放迷烟障目 + 吸气、从未普攻/出招（`playerActions === 0`）后惜败/逃跑，不会升入 `glancing`（毒杀获胜仍正常按 `duel_win`/`spar_win` 全额发奖，正常出招 `>= 1` 次即正常进 `glancing`）。

---

### 3.2 累计总伤害与拉扯受击经验/潜能闭式公式（`combat.ts:L175-L315`）

在 `computeCombatGrowthSettlement` 中（**纯闭式、0 RNG 消耗**），复用共享高段掌门防倒挂函数 `const gmFloor = (r: number): number => Math.max(0.85, Math.pow(r, 0.6));`：

1. **兼容总伤害与超血量凹递减奖励 `overDmgBonus`**：
   ```ts
   const totalDmg = Math.max(0, t.directDamageDealt, t.totalDamageDealt ?? 0);
   const dmgRatio = totalDmg / fullEnemyHp;
   const overDmgFrac = dmgRatio > 1 ? Math.min(0.5, 1 - 1 / dmgRatio) : 0;
   const rGate = ratio < 0.7 ? 0 : ratio < 1 ? (ratio - 0.7) / 0.3 : 1;
   const overDmgBonus = 0.5 * rGate * overDmgFrac; // ∈ [0, 0.25], 2.0x 硬封顶
   ```
2. **三重防空转拉扯交互次数 `effEx` 与双曲凹饱和 `enduranceFactor`**：
   ```ts
   const endured = t.enemyAttacksEndured ?? 0; // 严禁回退 roundsFought!
   const effEx = Math.min(endured, Math.floor(1.5 * t.playerActions), Math.floor(1.25 * t.roundsFought));
   const uEnd = clampInt(effEx - 6, 0, 24);
   const sEnd = (1.5 * uEnd) / (uEnd + 12); // ∈ [0, 1.0]: effEx<=6 -> 0, effEx>=30 -> 1.0
   const endRScale = ratio < 1 ? rGate : Math.min(1.5, 1 + 0.5 * (ratio - 1));
   const enduranceFactor = sEnd * endRScale; // ∈ [0, 1.5]
   ```
3. **胜/败统一结算链与严格单调硬锁**：
   ```ts
   const winBonus = Math.min(0.45, overDmgBonus + 0.2 * enduranceFactor);
   const effectiveWinExp = Math.round(modeWinExp * (1 + winBonus));

   const penetrated =
     t.piercedHits >= 1 &&
     (totalDmg >= Math.max(5, Math.floor(fullEnemyHp * 0.02)) || t.internalInjuryDealt > 0);
   const glanced =
     !penetrated &&
     totalDmg >= Math.max(6, Math.floor(fullEnemyHp * 0.01)) &&
     t.roundsFought >= 2 &&
     t.playerActions >= 1;
   const sqrtDmg = Math.sqrt(Math.min(1, Math.max(0, dmgRatio)));

   const [penM, glM, effM, effS, glS, penS] =
     mode === 'duel' ? [0.7, 0.32, 0.24, 0.18, 0.28, 0.65] : [0.85, 0.37, 0.3, 0.14, 0.22, 0.52];
   const capTier = (prev: number, mult: number, base = effectiveWinExp): number =>
     prev > 0 ? Math.min(prev, Math.max(1, Math.floor(base * mult))) : 0;
   const penCap = capTier(Math.max(0, modeWinExp - 1), Math.min(0.92, penM * (1 + winBonus)), modeWinExp);
   const glanceCap = capTier(penCap, glM);
   const effCap = capTier(glanceCap, effM);

   const lossEndMult = 1 + 0.55 * enduranceFactor;
   const basePeer = peerDuelExp(Math.min(playerRating, enemyRating));
   const roundFactor = Math.min(5, Math.max(1, t.roundsFought)) / 5;
   let rawEff = Math.round(basePeer * effS * (0.35 + 0.65 * roundFactor) * stomp * lossEndMult);
   if (t.roundsFought <= 1 && playerRating <= 8) rawEff = Math.min(rawEff, 6);
   const effVal = effCap > 0 ? clampInt(Math.max(1, rawEff), 1, effCap) : 0;
   const mGlance = ratio >= 1 ? Math.min(1.25, 1 + 0.25 * Math.min(ratio - 1, 1)) : stomp;
   const glanceVal =
     glanceCap > 0
       ? clampInt(
           Math.round(
             basePeer *
               glS *
               (0.8 + 0.2 * roundFactor + 0.25 * Math.min(0.4, sqrtDmg)) *
               mGlance *
               (lossEndMult + overDmgBonus),
           ),
           effVal,
           glanceCap,
         )
       : 0;
   const mPen = ratio < 1 ? stomp : Math.min(1.5, 1 + 0.35 * Math.min(ratio - 1, 1.5));
   const penVal =
     penCap > 0
       ? clampInt(
           Math.round(
             peerDuelExp(Math.min(enemyRating, playerRating * 1.25 + 4)) *
               penS *
               (0.42 + 0.58 * sqrtDmg) *
               mPen *
               (lossEndMult + overDmgBonus),
           ),
           glanceVal,
           penCap,
         )
       : 0;
   ```
   - 胜局分支（`outcome === 'duel_win' || outcome === 'spar_win'`）：`expGain = effectiveWinExp;`；其余分支判断顺序与 `tier = 'none'` 守卫保持不变；
   - `SPAR_FAMILIARITY_EXP_MULT = 0.70` 与 `potGain` 计算链保持原位不变（`duel_win` 维持 `activePotPct` 仅乘动态项再与静态 `pot_reward` 取 `max`）。

---

### 3.3 战斗武功进度重塑闭式公式（方案 1 `k = 0.52` + 正交联动 `M_fight`）

#### 1. 共享同系「触类旁通」纯函数上移（`cultivation.ts:L66-L77` -> `stats.ts`）

在 `packages/engine/src/stats.ts` 导出唯一真源（复用 `stats.ts:L52` 既有 `MASTERY_CATS`，实省 `-14 B`）：

```ts
export function hasCrossSectCatchup(
  player: PlayerState,
  skillDef: SkillDef,
  oldLevel: number,
  reg: ContentRegistry,
): boolean {
  const cat = skillDef.slot_category;
  if (skillDef.is_basic || !MASTERY_CATS.includes(cat)) return false;
  for (const [sid, learned] of Object.entries(player.skills)) {
    if (learned.level <= oldLevel) continue;
    const other = reg.getSkill(sid);
    if (other && !other.is_basic && other.slot_category === cat) return true;
  }
  return false;
}
```

- `packages/engine/src/cultivation.ts` 改用 `hasCrossSectCatchup(player, skillDef, oldLevel, reg) ? F_CATCHUP : 0`（保持 `F_CATCHUP = 32` 位于逐级 `prepare*Level()` 内，对 `Xoshiro128**` 四模式批量 vs 单步 100% 比特等价）。

#### 2. 武功进度闭式结算（`combat.ts:L322-L365`，已合入 `ADV-SPEC-P1-01..04` 与 `V113-SPEC-ENG-P1-01`）

在既有 `candidates` 收集循环（`combat.ts:L322-L330`）中顺带统计非基本内功总使用权重 `nbForceUses`（0 额外循环）：

```ts
let nbForceUses = 0;
for (const [skillId, uses] of Object.entries(t.usedSkills)) {
  if (uses <= 0) continue;
  const def = reg.getSkill(skillId);
  const learned = p.skills[skillId];
  if (def && learned && learned.level >= 1 && def.slot_category !== 'knowledge') {
    candidates.push([skillId, def, uses]);
    if (!def.is_basic && def.slot_category === 'force') nbForceUses += uses;
  }
}
```

循环外单次预计算：

```ts
const intFactor = 0.75 + derived.int / 40;
const maxSkillLv = reg.balance.character.max_skill_level;
const fpSpent = t.fpSpent ?? 0;
const fpUses = fpSpent > 0 && p.maxfp > 0 ? Math.min(12, Math.floor((fpSpent * 16) / Math.max(400, p.maxfp))) : 0;
const fightBonus = 0.4 * overDmgFrac + 0.18 * sEnd; // ∈ [0, 0.38], 与轨道 A 正交共享
```

循环内对每门候选用出武功 `[skillId, def, uses]`（保持基本功优先排序）：

```ts
const oldLevel = getSimLv(skillId);
const curProg = learned.progress;
const threshold = computeSkillUpgradeThreshold(oldLevel);
const rSk = enemyRating / Math.max(5, oldLevel);
const isGmSk = enemyRating >= 200 && oldLevel > enemyRating;
const mSk = rSk >= 1 ? Math.min(1.6, 1 + 0.45 * (rSk - 1)) : isGmSk ? gmFloor(rSk) : Math.max(0.05, rSk * rSk);
const uG = isGmSk ? 1 : Math.max(0, Math.min(1, (rSk - 0.5) * 3));
const uG2 = uG * uG;
const roleW = def.is_basic
  ? 0.65
  : def.slot_category === 'force'
    ? 0.85
    : def.slot_category === 'dodge' || def.slot_category === 'parry'
      ? 0.75
      : 1;
const lScale = 1 + Math.max(0, threshold / 961 - 1) * 0.52 * roleW * uG2;
const fpShare = def.is_basic ? fpUses : Math.floor((fpUses * uses) / Math.max(1, nbForceUses));
const uRaw = uses + (def.slot_category === 'force' && oldLevel > 30 ? Math.min(uses, fpShare) : 0);
const uEff = uRaw <= 16 ? uRaw : 16 + Math.min(12, (uRaw - 16) * 0.4);
const fightGate = oldLevel > 30 && (ratio >= 0.7 || isGmSk);
const mFight = fightGate && t.playerActions >= 3 ? 1 + fightBonus * uG2 : 1;
const rawG = Math.floor(uEff * 2.4 * intFactor * quality * mSk * lScale * mFight);
const cap =
  tier === 'effort'
    ? fightGate && sEnd > 0
      ? Math.max(20, Math.floor(threshold * 0.008 * sEnd * uG2))
      : Math.max(4, Math.min(20, Math.floor(threshold * 0.08)))
    : Math.floor(threshold * 0.45) + 4;
let baseGain = Math.min(cap, Math.max(rSk >= 0.5 ? 1 : 0, rawG));
if (baseGain > 0 && hasCrossSectCatchup(p, def, oldLevel, reg)) {
  baseGain = Math.min(cap, Math.floor((baseGain * 135) / 100));
}
const gain = mode === 'spar' && sparFamiliar ? Math.floor(baseGain * SPAR_FAMILIARITY_SKILL_MULT) : baseGain;
```

- **四道既有硬门槛（`combat.ts:L364-L387`）原样保留**：`oldLevel >= maxSkillLv (255)`、`!def.is_basic && oldLevel >= getSimLv(required_basic)`、`postBattleExp < computeExpGateForSkillLevel(oldLevel)` 及单战最多 `+1` 级（溢出封顶 `computeSkillUpgradeThreshold(newLevel) - 1`）。
- **单位回合效率备忘（`ADV-SPEC-P2-02`）**：`SkillGain/合` 在 `N ≈ 6` 处见自然峰值（`~170/合`），随长拖（`N = 10 -> 16 -> 30 -> 60`）严格递减，绝无拖回合刷熟练度套利；首合 5 段破防收手经 `Math.min(uses, fpShare)` 自限后亦无内功速刷漏洞。
- **备选参数备案（不启用）**：若未来版本用户反馈希望切磋 10~15 场即破 1 级，仅需切换方案 2 双常量（`0.52 -> 0.88`、`0.008 -> 0.012`）；`v1.1.3` 默认锁定**方案 1（`0.52 / 0.008`）**。

---

### 3.4 统一合流模型一手仿真验收表（基于真实 `wuxia-world.bundle.json` 与 JS 精度复算）

#### 表 3-1：真机截图基准（16 合切磋胜【白沉霜】`E=210.3, hp=2200`，战前 `exp ≈ 939,600` / 战后 `96万`、`Lv 190`、`effEx = 20`、耗内 `1,500/2,800`；Spec v1.1 `21/21` 格与 v1.0 100% 比特一致）

| 指标 / 武功 | `v1.1.1` 截图 | `v1.1.2` 现网 | **`v1.1.3` 统一规格（`int=24 / 28 / 38`）** | 占 `T(190)=36,481` 比例 |
| :--- | ---: | ---: | ---: | :---: |
| **实战经验 / 潜能** | `+20,376 / +9,169` | `+21,506 / +9,678` | **`+24,854 / +11,184`**（`+15.6%`） | — |
| **1. 寒梅剑法**（主攻+招架，`uses=47`） | `+39` | `+334~+420` | **`+1,651 / +1,773 / +2,079`** | **`4.53% ~ 5.70%`** |
| **2. 寒玉心经**（门派内功，`uses=20, fpUses=8`） | `+39` | `+334~+420` | **`+1,051 / +1,129 / +1,324`** | **`2.88% ~ 3.63%`** |
| **3. 惊鸿掠雪步**（轻功，`uses=20`） | `+42`（倒挂） | `+334~+420` | **`+791 / +850 / +996`** | **`2.17% ~ 2.73%`** |
| **4. 基本内功**（内功根基，`uses=18, fpUses=8`） | `+35` | `+334~+420` | **`+787 / +845 / +991`** | **`2.16% ~ 2.72%`** |
| **5. 基本剑法**（兵刃根基，`uses=14`） | `+35` | `+293~+368` | **`+551 / +591 / +693`** | **`1.51% ~ 1.90%`** |
| **6. 基本轻功**（轻功根基，`uses=6`） | `+15` | `+125~+158` | **`+236 / +253 / +297`** | **`0.65% ~ 0.81%`** |
| **7. 基本招架**（招架根基，`uses=4`） | `+10` | `+83~+105` | **`+157 / +169 / +198`** | **`0.43% ~ 0.54%`** |
| **不等级压测（`惊鸿175 / 寒梅195 / 寒玉190 / 基内200`, `int=24`）** | `惊鸿 > 寒梅` | 并列倒挂 | **`寒梅 +1,715 > 寒玉 +1,051 > 基内 +847 > 惊鸿 +704 > 基剑 +571`** | **主攻稳居第一** |

#### 表 3-2：7 档全周期主力武功成长（16 合新鲜切磋胜同级/掌门，`uses=44, effEx=20`）

| 等级档 | 对手与标尺 $E$ | 阈值 $(L+1)^2$ | **`v1.1.3` 主力涨幅** | **占单级比例** | **纯实战升 1 级（新鲜 / 连磋 `0.75×`）** |
|---:|:---|---:|---:|---:|---:|
| `Lv 20` | 同级强敌 (`E=22.0`, `int=22`) | `441` | `+66` | `14.97%` | `6.7 / 9.0` 场 |
| `Lv 60` | 周教头 (`E=65.4`, `int=26`) | `3,721` | **`+203`** | **`5.46%`** | **`18.3 / 24.5` 场** |
| `Lv 100` | 同级强敌 (`E=105.0`, `int=30`) | `10,201` | **`+516`** | **`5.06%`** | **`19.8 / 26.4` 场** |
| `Lv 150` | 断魂刀魁 (`E=166.0`, `int=35`) | `22,801` | **`+1,224`** | **`5.37%`** | **`18.6 / 24.8` 场** |
| `Lv 190` | 白沉霜 (`E=210.3`, `int=28 / 38`) | `36,481` | **`+1,723 / +2,020`** | **`4.72% / 5.54%`** | **`18.1~21.2 / 24.1~28.2` 场** |
| `Lv 240` | 严紫电 (`E=211.8`, `int=38`) | `58,081` | **`+2,822`** | **`4.86%`** | **`20.6 / 27.4` 场** |
| `Lv 250` | 白沉霜 (`E=210.3`, `int=38`) | `63,001` | **`+2,970`** | **`4.71%`** | **`21.2 / 28.3` 场** |
| `Lv 250` | 明心归墟 (`E=238.1`, `int=38`) | `63,001` | **`+3,200`** | **`5.08%`** | **`19.7 / 26.3` 场** |

#### 表 3-3：核心回血、越级拉扯与反刷红队场景验收值

| 场景 | 关键参数 | `v1.1.2` -> **`v1.1.3` 经验** | `v1.1.2` -> **`v1.1.3` 潜能** | **`v1.1.3` 主攻进度（`Lv 190, int=38`）** | 验收判定 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| 新号 3 合决斗胜疤面恶徒 | `r=1.06, d=1.0, effEx=3` | `171 -> 171 (+0.0%)` | `111 -> 111` | `Lv<=30` 无扰动 | 快战零膨胀 |
| 越级周教头未破防扛 10 合（零伤/擦伤） | `r=4.36, effEx=10` | `24->32 (+33.3%)` / `50->66 (+32.0%)` | `11->14` / `23->30` | 严格 `<= stdEffCap` | 越级苦撑直观提升 |
| 越级破防周教头 15 合（伤 240/680） | `r=4.36, d=0.35, effEx=15` | `203 -> 311 (+53.2%)` | `91 -> 140` | 稳健随破防提升 | 褒奖越级周旋 |
| 20 合苦战吸血李清漪（胜 `142%` / 败 `120%`） | `r=1.00, effEx=24` | `20,890->27,751 (+32.8%)` / `17,756->19,218 (+8.2%)` | `9,401->12,488` / `7,990->8,648` | `+2,321 (6.36%)` / `+2,227 (6.10%)` | 真实褒奖打穿回血；败 `< 20,890` |
| 25 合苦战黑衣剑尊（越级胜 / 切磋败） | `r=1.12, effEx=28` | `51,902->62,565 (+20.5%)` / `23,198->26,262 (+13.2%)` | `33,736->40,667` / `10,439->11,818` | 决斗 `1.0` > 切磋 `0.75` | 苦战终局厚报 |
| 恶意养李清漪 `500%` 血 · `80` 合胜 / `200` 合平 | `d=5.00, effEx=90/210` | `30,291 (+45%顶, 378.6/合)` / `19,218 (96.1/合)` | `13,631` / `8,648` | **`+2,501 (6.86%)` 硬顶锁死** | 效率跌至快胜 `15.5%`；多拖 `120` 合 `0` 增量 |
| 满级虐强盗 `30` 合 / 原地吸气 `30` 合 / 定身白打 `15` 合 | `r=0.16` / `effEx=1` / `effEx=0` | 均为 **`+0.0%`** | 均为 **`+0.0%`** | 虐菜 `0~4 (<=0.01%)`；空转 `0` 加成 | 全部反刷护栏闭环 |

---

## 四、`save.ts` / `WXM1` 兼容性与 `code_gzip9` 硬控瘦身方案

### 4.1 `SaveEnvelope v1` / `WXM1` 向后兼容（[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)）

1. **版本锁定**：`CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变（`0` 迁移破坏，100% 兼容 `v0.1.2 ~ v1.1.2` 老档与 `WXM1` 存档码）。
2. **`isValidActiveCombat` 校验（`save.ts:L314-L321`）**：在 `growthTrack` 校验块内增加 3 个可选字段校验：
   - `isOpt(gt['totalDamageDealt'], isNonNegNum)`
   - `isOpt(gt['enemyAttacksEndured'], isNonNegInt)`
   - `isOpt(gt['fpSpent'], isNonNegNum)`
   - 任意负值、`NaN`、`Infinity` 或浮点 `enemyAttacksEndured` 严格拒载。
3. **`encodeSaveCode` 省略 `0` 编码（`save.ts:L474-L484`）**：在 `if (compactState.activeCombat)` 块内，当 `ac.growthTrack` 存在时浅拷贝 `const gt = { ...ac.growthTrack }`，删除值为 falsy（`0` / `undefined`）的 `totalDamageDealt`、`enemyAttacksEndured`、`fpSpent`，确保非战斗态 `WXM1` **`0 B` 增量**、战中默认 `0` 不占剪贴板字符（稳守 `<= 3,000` 字上限）。

### 4.2 `code_gzip9 <= 184,120 B < 184,320 B` 实测校准包体账本与一等必做瘦身池（合入 `V113-SPEC-ENG-P1-02/03`）

> **真实生产包实测包体账本（anchors: `main @ a0724cd` `index-DfpP0wik.js` + `index-DWJhTlKv.css` = `183,966 B`，余 `+354 B`）**：
> - 经 `v113-cr-eng`（`#1076`）在真实 `index-DfpP0wik.js` 上按 Node `v22.22.3` `zlib(9)` 一手实测，并计入 `ADV-SPEC-P1-01..04` 闭式补丁：
>   - 轨道 A 结算核心 **`+196 B`** + 轨道 B 武功进度核心（含统一 `cap`、`nbForceUses`、`fightGate`、`isGmSk` 与战中触类旁通）**`~+250 ~ +265 B`**（合流约 **`~+443 ~ +458 B`**）；
>   - `combat.ts` 记账钩子（`addTrackedDamage`、招架/直伤 `preHp` 截齐、毒伤 DOT、`enemyAttacksEndured`、`fpSpent`、免回合 `countsAction`）**`+92 ~ +105 B`**；
>   - `save.ts`（3 可选字段校验 `+31 B` + `WXM1` 省略 `0` `+54 B`，合流 **`+74 B`**）；
> - **瘦身前双轨合流真实原始净增约 `+605 ~ +635 B`**；
> - 为稳压 **`code_gzip9 <= 184,120 B`**（净增 `<= +154 B`，距 `< 184,320 B` 保留 **`>= +200 B`** 安全垫），Wave 1 **必须**同步兑现 **`>= -455 ~ -485 B`** 真实有效纯等价代码瘦身！
> - **瘦身验真铁律（硬门禁）**：**每一项（或每批次）瘦身改造均须在 `Ubuntu-24.04` 经 `pnpm run build:pwa && pnpm run check:pwa-artifacts -- --all` 实测 `code_gzip9` 验真；任何实测导致 `code_gzip9` 不降反增（`>= 0 B`）的伪瘦身必须立即回退，严禁合入！**

以下 **7 组经一手反证清理（已剔除实测反向增胖的 `optKeys (+14 B)`、`自动配招`后缀抽常量 `(+16 B)`、`OPT-113-05` 重复计账以及不等价的 `formulas.ts:L169` / `cultivation.ts:L754`）的纯等价引擎瘦身池** 全部列为 **Wave 1 一等必做条款**（严格位于 `packages/engine/src/`）：

| 编号 | 精准文件与校准行号 | 纯等价重构内容（严格 0 行为/公共接口/文案/PRNG 变化） | 校准后有效 `gz9` 收益 |
| :--- | :--- | :--- | ---: |
| **OPT-113-01** | `combat.ts:L133-138, L218, L1185-1190, L1863/1896/1911/1961/2008` + `auto.ts:L405-407` | 导出 `computeActualSelfHpCost` 供 `auto.ts` 复用；合并 `handleEnemyTurnInPlace` 内 5 处 `roundsFought += 1` 至守卫后单行；`ensureCombatGrowthTracker` 改 `??=`；经验与武功进度共用 `gmFloor(r)` | **`-60 ~ -70 B`** |
| **OPT-113-02** | `combat.ts:L601-642, L950-967, L1191-1203, L1352/1356/1392/1424, L1668-1680, L1732-1748, L2228-2235` | `joinBeatSpansWithNewlines` 改 `flatMap`；4 处气血钳制复用 `clampInt`；`summarizeCombatStatuses` **仅删除局部布尔变量 `let phantomDodge = false`，返回对象必须保持 `phantomDodge: phantomEvaBonus > 0`（`CombatStatusSummary` 公共接口 0 变更）**；`tickCooldowns` 改 `for..in`；`stunKey` 使用严格 TS 模板字面量泛型 `<S extends 'StunRounds' \| 'StunFromTarget' \| 'StunImmunityRounds'>`；`runMultiHitLoop` 抽提公共前缀（保留敌我 `'余震 -'` vs `'余震-'` 逐字符一致） | **`-55 B`** |
| **OPT-113-03** | `save.ts:L91, L176, L184, L336, L474-488, L544` | 移除冗余 `typeof ... === 'number' &&`（**严格满足 `tsc` 收窄**：`L91` 改 `if (!isNonNegInt(version) \|\| version < 1)`、`L176` `isFiniteNumber = Number.isFinite`、`L184` `Number.isInteger(v) && (v as number) >= 0`、`L336` `!rng.every(Number.isInteger)`、`L544` `!Number.isInteger(ver)`）；`encodeSaveCode` 字段名数组改 `.split(' ')`（**禁止**使用实测 `+14 B` 增胖的 `optKeys`） | **`-24 B`** |
| **OPT-113-04** | `stats.ts:L180-260, L554-586` + `auto.ts:L98-165` + `combat.ts:L546-550` | 直接改用原生支持 `weapon` + `null/undefined` 的 `reg.getBasicSkillForSlot(slot, weaponType)` 消除 4 处冗余三元（无需新包装函数）+ 共用 `isParryWeaponMatched`（**禁止**提取实测 `+16 B` 增胖的 `'（点「自动配招」可一键修正）。'` 局部常量） | **`-10 ~ -25 B`** |
| **OPT-113-05** | `cultivation.ts:L66-77` -> `stats.ts:L52` | 上移 `hasCrossSectCatchup` 至 `stats.ts` 并复用既有 `MASTERY_CATS.includes(cat)` 消除四连分支（注：仅计 `MASTERY_CATS` 实省净值，不对基线重复扣减） | **`-14 B`** |
| **OPT-113-06** | `formulas.ts:L24, L35, L69` + `combat.ts:L1188, L1408`（仅此 5 处严格等价整数站点；`cultivation.ts:L724` 仅在实测 `gz9 < 0` 时启用） | 统一用既有 `clampInt` 替代 5 处安全整数 `Math.min(Math.max(Math.floor(x), a), b)` 样板（**严禁**改动非等价的 `formulas.ts:L169` 与 `cultivation.ts:L754`） | **`-15 ~ -20 B`** |
| **OPT-113-07**（**一等必做**） | `packages/engine/src/{combat,queries,effects,engine,cultivation,bounty,clock}.ts` | **主战瘦身池（必做补足 `>= -285 ~ -310 B`）**：① 合并 `combat.ts` 单/多段战报 `metaParts` 与剩余血内拼装样板（`L1445-1505, L1770-1815`）；② 对 `queries.ts`（`70 KB` 全引擎最大文件）、`cultivation.ts`（`45 KB`）、`effects.ts`（`31 KB`）与 `engine.ts`（`27 KB`）执行纯等价结构去重（合并重复视图拼装/商品效果摘要/事件构造样板），逐批 `build:pwa` 实测 `code_gzip9` 直到稳定压至 **`<= 184,120 B`**（余 `>= +200 B`） | **`>= -285 ~ -310 B`** |
| **校准有效瘦身池合计** | `packages/engine/src/**` | **0 UI 变更 / 0 公共接口变更 / 0 行为与 PRNG 漂移** | **`>= -463 ~ -518 B`** |

> **兜底机制**：完整兑现 `OPT-113-01..07` 后，预计 `183,966 + (605~635) - (463~518) = 184,053 ~ 184,138 B`；Wave 1 开发在进入 R1 CR 前**必须**实测 `code_gzip9 <= 184,120 B < 184,320 B` 并附分步瘦身前后实测字节表。若仍差数十字节，优先继续从 `queries.ts` / `effects.ts` 只读样板补足等价瘦身；**无论如何不得突破 `<= 184,120 B < 184,320 B` 硬门禁**。

---

## 五、全仓单测同步清单、新增回归矩阵与平衡门禁

### 5.1 既有测试零破坏与唯一夹具校准清单

| 测试文件 | 变动清单 | 说明与证明 |
| :--- | :--- | :--- |
| [v104-combat-growth-and-skill-clarity.test.ts:L289](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L284-L313) | **仅 1 处夹具校准**：`peerTrack.directDamageDealt: 700 -> 680` | `周教头` 满血为 `680` 且无回血，原夹具 `700` 系近似值；校准为真实无溢出 `680` 后，原断言 `L311 (2760)`、`L312 (1518)`、`L430 (1518)` 及全部 `S1a..S8c`（含 `S3` `76/12/6/9`、`S5` `530/32/14/14`）**0 断言削弱 100% 通过**。 |
| `v105` / `v106` / `v108` / `v110` / `v111` / `v112` / `save` / `combat` / 全部 `apps/mobile-web/tests/**` | **0 改动** | 经 WSL `tsx` 一手全量复算：`v104:L217`（`95/90 -> 76`）、`v104` E2E 种子 `10411/10412`（`76/49`）、`v105`/`v108` `540` 组矩阵、`v105:L510-547` 吸气与招架余震、`v112` `g250 > g30 * 9`、`eff250 <= 20`、`bully250 === 0` 及 `v112:L616` `P4 40-seed`（`7.51~9.57 ∈ [5.5, 12.5]`）全部 0 改动原样全绿（`V113-SPEC-ENG-P2-03`）。 |
| `scripts/check-balance.mjs`（`786` 场平衡门禁） | **0 改动** | 战斗成长结算在每场独立克隆态结束后执行且 `0` RNG 消耗，维持 **`786` 场 `0` 平局 `0` 异常**。 |

### 5.2 `v1.1.3` 必补新增单测与反刷压测套件

新增 **`packages/engine/tests/v113-combat-settlement-and-proficiency.test.ts`**，至少完整覆盖以下 **12 组硬断言**：

1. **累计伤害实际扣血与溢出截齐 E2E**：敌剩 `10` HP 被 `500` 伤斩杀，`totalDamageDealt` 仅增 `+10`（整场 `<= enemyFullHp`，`overDmgBonus === 0`）；招架余震 `chipDamage > 1` 同步截齐防溢出，且 `chipDamage === 1` 不计入。
2. **毒伤 DOT 补盲与敌自损排除 E2E**：回合末 `enemyPoison` 准确累加 `totalDamageDealt`（按 `Math.min(c.enemyHp, enemyPoison)`，不增 `directDamageDealt`），未破防毒伤流（含 `playerActions >= 1` 有效出招）合理升入 `glancing`；`霜狼毒手` 施放 `血煞燃脉`（`self_hp_cost_pct: 0.08`）后 `totalDamageDealt` 严格 `+0`。
3. **回血强敌破血褒奖与 `2.0×` 硬顶封死**：`李清漪` `142%` 血量胜/败均显著高于 `100%` 基线，且 `200%` 与 `500%` 血量结算严格相等（`+25%` 超伤硬顶、`+45%` 胜局总硬顶）。
4. **`enemyAttacksEndured` E2E 计数与免回合架势收口**：仅敌方普攻/1 段/多段活体打击 `+1`；敌方定身跳过与 0 段纯架势严格 `+0`；玩家施放免回合 0 段自增益架势（`consumes_turn: false, hits: 0`）不增 `playerActions`，首合开免费架势后点 `收手` 严格 `tier = 'none'`（`0` 经验）。
5. **反空转、反虐菜与 `N = 6..200` 单位回合递减**：`Lv 15` 1 拳 + 29 合吸气空转 `enduranceBonus === 0`；满级虐强盗拖 30 合、高修 `P=240` 养 `梅婆婆` `500%` 血（含 `Lv 60..120` 跨派副功验证 `mFight === 1` 与 `effort <= 20`）、定身白打 15 合均为 `+0.0%`；遍历 `N = 6..200` 断言 `expGain(N) / N` 严格递减、`0` 次反涨。
6. **全矩阵单调链与模式层级压测**：覆盖多档 $(P, E, d, \text{effEx}, \text{mode})$ 组合，强断言 `0 <= effort <= glancing <= penetrated < modeWinExp <= effectiveWinExp` 及 `sparWin < duelWin`（经验与潜能双项）。
7. **7 档武功进度合理占比与满级冲刺无倒跌锚点**：验证 `Lv 60 / 100 / 150 / 190 / 240 / 250` 16 合胜同级/掌门主力武功占比稳落 **`4.3% ~ 6.0%`**，常规单派全 7 门总进度 `<= 4%` 同场潜能；专项验证 `Lv 240 -> 250 -> 251 -> 252 -> 253 -> 254` 切磋【玄微真人】/【白沉霜】/ `E=200` 全程单调无倒跌（覆盖 `ADV-SPEC-P1-03`）。
8. **截图排序纠偏与角色权重守卫**：模拟 `Lv 190` 同级及不等级（`惊鸿 175 / 寒梅 195 / 寒玉 190 / 基内 200`）16 合胜白沉霜，强断言 `寒梅剑法 > 寒玉心经 > 惊鸿掠雪步 > 基本剑法`，彻底杜绝轻功反超主剑。
9. **耗内强度敏感度、多内功守恒防克隆与 `v105` 吸气兼容**：同 `uses` 下高耗内（`1,500/2,800`）显著高于低耗内（`100/2,800`）；经真实战斗流程验证普攻加力、绝招与吸气均准确累加 `fpSpent` 且不改变 `usedSkills` 权重；专项验证 8 门内功轮切 `1` 点内力蹭单不克隆 `fpUses`、且 `maxfp = 1,000` 首合耗内破防收手受 `Math.min(uses, fpShare)` 自限（覆盖 `ADV-SPEC-P1-01`）。
10. **`Lv 29..32` 平滑连续、`rSk = 0.50..0.85` 平滑反虐菜、`effEx = 6..15` 平滑爬坡与跨派追赶 `effort` 零击穿**：4 类角色跨 `Lv 30` 零掉阶；`rSk = 0.51` 与 `0.749 -> 0.750` 均无跳变断崖；`effEx = 6 -> 7 -> 8 -> 10 -> 15 -> 30` `effort` 封顶连续平滑递进；开启跨派追赶 `+35%` 在 `Lv 1..255` 全域 `effort` 严格 `<= cap`（`5` 合锁 `<= 20`、长战锁 `<= 0.8%`、`Lv 1` 锁 `<= 4`，覆盖 `ADV-SPEC-P1-02/04` 与 `V113-SPEC-ENG-P1-01`）。
11. **战中触类旁通 `+35%`、四道硬门槛与 PRNG 比特等价**：低于同系最高非基本功享 `+35%`、追平即关、基本功不触发；严守 `255` / `required_basic` / `ExpGate` / 单场最多 `+1` 级与连磋 `0.75×`；复验 `cultivation.ts` 复用 `hasCrossSectCatchup` 后四模式单步 vs 批量 `Xoshiro128**` 100% 比特等价。
12. **`SaveEnvelope v1` / `WXM1` 老档兼容与畸形拒载**：缺省 3 新字段老档无损读档并续算；`enemyAttacksEndured = 0`（定身白打）`WXM1` 编码省略该字段、回导后仍按 `0` 结算（绝不回退 `roundsFought`）；负值 `totalDamageDealt` / `fpSpent` 或小数 `enemyAttacksEndured` 严格拒载。

---

## 六、零冲突分波执行计划与发布门禁

由于本版严格属于纯引擎战斗结算与成长体系升级（零 UI/CSS/内容 YAML 变动），采用精干双波次闭环（**跳过 Wave 2 前端波次**，零干扰 `v1.1.4` 规划）：

| 波次 | `/ws` 任务 slug | 独占文件写边界 | 独立交叉 CR 与硬门禁 |
| :--- | :--- | :--- | :--- |
| **Phase 2（当前）** | 规划期（0 源码改动） | `docs/{plans,reviews}/v1.1.3/**` | Spec R2 独立双审（Domain + Eng/Adversarial）全票 **`PASS (0 P0, 0 P1)`** 后冻结本规格 |
| **Wave 1** | `v113_wave1_combat_settlement_and_proficiency` | `packages/engine/src/{state-types,combat,stats,cultivation,auto,formulas,save,queries,effects,engine}.ts`、`packages/engine/tests/{v104-combat-growth-and-skill-clarity,v113-combat-settlement-and-proficiency}.test.ts`（**严禁碰 `content/**`、`apps/mobile-web/**`、`pnpm-lock.yaml`**） | ① `Ubuntu-24.04` 实测 `typecheck` / `lint` / 全仓 `-r test`（`56/56` 全绿） / `786` 场 `0/0` / `build:pwa` / `build:cap` / `check:pwa-artifacts -- --all`；② **`code_gzip9 <= 184,120 B < 184,320 B`**、`sw_sri = 6/6`、`zod_leaks = 0`；③ `anping-demo.bundle.json` `0` diff；④ 独立 Domain + Eng/Adversarial + PM 三方交叉 CR 全票 PASS 后 `/ws seal` |
| **Wave 3** | `v113_release_and_verify` | 5 份 `package.json`、`save.ts`（`ENGINE_VERSION = '1.1.3'`）、3 份版本单测、`CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`、`docs/reviews/v1.1.3/v113-acceptance-report.md` | ① WSL 12 项全量发布门禁一次全绿（含 `VIEWPORT_SMOKE_OK` 与产物体 `"1.1.3" × 2 / "1.1.2" × 0`）；② 独立发布双审全票 PASS；③ 获 `@coordinator` 授权后 `/ws seal`、洁净提交、快进合入 `main`、打标 `v1.1.3`、推送并核验 GitHub Actions 与线上 GitHub Pages `6/6` SRI |
