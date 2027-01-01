# `wuxia-mud` `v1.1.3` 全流程进度、需求对齐、防漏洞与包体总控台账

- **目标版本**：`v1.1.3`（按十进制自已上线基线 `v1.1.2` `main @ a0724cd` 递增；拟建特性分支 `feat/v1.1.3-combat-settlement-and-proficiency`）
- **台账总控**：`v113-pm-controller`（专职进度把控、需求防偏、防漏洞红线核验、规格收敛与多轮独立交叉 CR 闭环；规划期严格只读产品源码/YAML）
- **触发依据（用户真机实战截图基准）**：`21:02` 凌雪剑殿 `16合` 切磋胜掌门【白沉霜】，玩家经验 `96万`，结算 `实战经验 +20376 · 潜能 +9169`，而 `武功进度：惊鸿掠雪步 +42、寒梅剑法 +39、基本内功 +35等6门`（`~190` 级升 1 级需 `(190+1)^2 = 36,481` 进度，`+35~+42` 仅 `~0.11%` 级；即使按 `v1.1.2` `levelScale` 放大 `~8.2×` 也仅 `~340` 即 `< 1%` 级，且同场未计入对手回血/吸血抵消的累计总伤害与 16 合高强度拉扯受击历练）。
- **规划、调研与审查归档目录**：
  - 全流程总控台账：[v113-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-control-ledger.md)（本文档）
  - 调研轨道 A（累计总伤害 + 回合拉扯/受击结算与防刷）：[research-damage-and-endurance-settlement.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/research-damage-and-endurance-settlement.md)（`v113-combat-reward-res`，**DONE `#1060`**，方案 A + `7,128` 组合零违规 + `975` 步 `EXP/合` 严格递减）
  - 调研轨道 B（战斗武功进度增幅合理化定量建模）：[research-combat-skill-proficiency.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/research-combat-skill-proficiency.md)（`v113-skill-prof-res`，**DONE `#1059`**，方案 1 `k = 0.52` + 7 档定量对账）
  - 冻结设计规格书（**Spec v1.1 · 双审 R2 全票 PASS 冻结**）：[v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md)（**FROZEN**）
  - Spec R1/R2 独立交叉 CR：[spec-cr-adversarial.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/spec-cr-adversarial.md)（R2 **PASS `#1082`**）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/spec-cr-eng.md)（R2 **PASS `#1083`**）
  - Wave 1 三路独立 CR 与混沌模糊测试：[wave1-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/wave1-cr-pm.md)（**PASS `#1098`**）、[wave1-cr-adversarial.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/wave1-cr-adversarial.md)（**PASS `#1099`**）、[wave1-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/wave1-cr-eng.md)（**PASS `#1100`**）、[wave1-fuzz-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/wave1-fuzz-report.md)（**PASS `#1101`**，`7,150` 场 / `0` 违例）
  - Wave 3 发布验收总报告：[v113-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/v113-acceptance-report.md)（**READY FOR WAVE 3 RELEASE CR**）
- **当前阶段**：**Wave 1 已封存（`70/70` Sealed `0444`）；Wave 2 已跳过（零 UI/内容改动，零冲突 `v1.1.4`）；Wave 3（`20270101_v113_release_and_verify`）已完成十进制升版 `1.1.3`、文档刷新与全量 12 项 WSL 发布门禁实测全绿（`code_gzip9 = 184,106 B <= 184,120 B < 184,320 B`、`56/56` 文件 `348/348` 用例、`786` 场 `0/0`），停在 commit 前等待 Wave 3 发布双审与 `@coordinator` 签发上线**

---

## 一、仓库上线基线一手核验（`v1.1.2` `main @ a0724cd`）

以下各项均于 Phase 1 在本地工作区与 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`）实测核验通过：

| 基线项 | `v1.1.2` 上线基线实测值（`main @ a0724cd`） | `v1.1.3` 硬约束 | 状态 |
| :--- | :--- | :--- | :---: |
| Git 基线与洁净度 | 分支 `main`；`HEAD === origin/main === tag v1.1.2^{commit} === a0724cd26099909ba57dd68fc448929c1f6e99e9`；工作树 `0` 改动 | 基于 `a0724cd` 开 `feat/v1.1.3-combat-settlement-and-proficiency`，规划期禁止改产品源码/YAML | VERIFIED |
| `/ws` 面板状态 | **`69/69` Sealed**（`Active=0 | Paused=0 | Blocked=0 | Stale Leases=0`） | 实施期全波次走 `/ws` 认领、交接、审查与封存 | VERIFIED |
| 代码包体（`code_gzip9`） | **`183,966 B`**（`index-DfpP0wik.js = 179,682 B` + `index-DWJhTlKv.css = 4,284 B`），距 `< 184,320 B` 硬红线实余 **`+354 B`**（严格 `< 184,320`，可用净增 `<= +353 B`） | 必做纯等价代码瘦身对冲新增逻辑；终版稳控 **`<= 184,120 B < 184,320 B`**（保留 `>= +200 B` 安全余量） | HARD-GATE |
| 世界数据包体（`world_gzip9`） | **`109,726 B`**（`wuxia-world.55b2926f0ca1.json`，距 `<= 262,144 B` 余 `+152,418 B`） | `<= 262,144 B`（预计 `v1.1.3` 无需或仅极微内容文案改动） | VERIFIED |
| `anping-demo.bundle.json` | `packages/content-schema/dist/anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` | 严格 **`0` diff**（严禁触碰 `content/core/**` 与 `content/packs/anping_demo/**`） | FROZEN |
| PWA / Cap 与洁净室基线 | `sw_sri = 6/6 sha256 verified (0 mismatches)`、`zod_leaks = 0`、`CAP = 5 files (sw_files=0)`；`v1.1.2` 发布门禁实测 `cleanroom = 0`、`zero-graphics = 0` | 全项继续 `0` 退化 | VERIFIED |
| 单测与平衡门禁基线 | `v1.1.2` 发布态 **`55/55` 文件 `336/336` 用例全绿**；`content:balance-check` **`786` 场 / `0` 平局 / `0` 异常**（`Gate-M5E` 含 `P3` 与 `P5@Lv255`，`Gate-M6A` 80 场胜率 `96.3%`） | 既有防线零削弱；补齐 `v1.1.3` 累计伤害、拉扯受击、武功进度与反刷漏洞单测/仿真回归，守住 `786+` 场平衡 `0` 平 `0` 异 | BASELINE |

### 1.1 `v1.1.2` 现网结算代码现状一手锚点（只读审计）

- `packages/engine/src/combat.ts:L121-L130` & `state-types.ts:L64-L72`：`CombatGrowthTracker` 当前仅含 `playerActions / roundsFought / directHitsLanded / piercedHits / directDamageDealt / internalInjuryDealt / usedSkills`，**未统计敌方受击/承受攻击次数**，也未统计毒发 DOT（`combat.ts:L2188`）等全部玩家造成的实际扣血。
- `packages/engine/src/combat.ts:L239,L250,L276-L302`：`sqrtDmg = Math.sqrt(Math.min(1, directDamageDealt / fullEnemyHp))` 在 `1.0× fullEnemyHp` 即截断，且**胜局（`duel_win` / `spar_win`）直接取 `modeWinExp`，完全忽略累计伤害超出 `1.0×`（回血/吸血强敌）及 `roundsFought` 拉扯强度**；非胜局 `roundFactor = Math.min(5, roundsFought) / 5` 在第 `5` 合即饱和。
- `packages/engine/src/combat.ts:L349-L360`：`v1.1.2` 仅加线性 `levelScale = 1 + max(0, oldLevel - 30) * 0.045`（`Lv 190` 约 `8.2×`），面对 `(L+1)^2` 二次升级曲线在 `Lv 190` 单场仍仅 `~340` 进度（`< 1%` 级）；且 `recordPlayerDefenseSkills`（`L556-L569`）与 `uses <= 16` 封顶叠加 `rSk` 差异，易出现 16 合长战中轻功涨幅反超主力进攻武功的违和感。
- `packages/engine/src/save.ts:L314-L320,L626-L629`：`SaveEnvelope v1`（`CURRENT_SAVE_SCHEMA_VERSION = 1`）对 `growthTrack` 做了字段级校验，任何新增追踪字段必须**可选兼容老档**（缺省视为 `0`）。

---

## 二、用户三大核心诉求逐条拆解表

| 需求 ID | 对应用户原话 / 诉求域 | 核心设计目标与验收口径 | 归属调研轨道 | 拟定落点 | 状态 |
| :--- | :--- | :--- | :---: | :---: | :---: |
| `REQ-113-01` | **诉求 1：按累计造成的总伤害结算** | 彻底打破「只看终局剩余血量或 `1.0× fullEnemyHp` 截断」的盲区；经唯一 `addTrackedDamage` 按 `preEnemyHp - c.enemyHp` 累加普攻/绝招/招架余震(`>1`)/毒伤 DOT（排除溢出与敌自残 `self_hp_cost_pct`），`1.0× ~ 2.0×` 走 $C^0$ 连续有界斜率凹递减 `overDmgFrac`（`2.0×` 硬顶，`+25%` 封口）。 | 轨道 A (`#1060`) | Spec `§3.1-3.2` / Wave 1 | **CLOSED (SEALED 70/70)** |
| `REQ-113-02` | **诉求 2：计入回合拉扯与承受攻击次数** | 新增可选 `enemyAttacksEndured`（仅 `!isP` 真实受击/招架/闪避入招时 `+1`，缺省严按 `0` 绝不回退 `roundsFought`），收口免回合 0 段架势不涨 `playerActions`；三重耦合 `effEx` + `effEx ∈ [6, 30]` 双曲凹饱和 `sEnd` + `r < 0.7` 归零门控，胜/败统一入链且 `EXP/合` 严格递减。 | 轨道 A (`#1060`) | Spec `§3.1-3.2` / Wave 1 | **CLOSED (SEALED 70/70)** |
| `REQ-113-03` | **诉求 3：重塑战斗武功进度增幅** | 采纳方案 1（`k = 0.52`, `capEffort = 0.008`）：`T/961` 二次锚定 + 平滑反虐菜 `g(rSk)` + `gmFloor` 防倒挂 + `roleW (1.0/0.85/0.75/0.65)` + `uses` 凹展至 `28` + 统一 `addForceUseWeight(..., fpSpent)` 归一化内功权重 + 正交复用 `M_fight ∈ [1, 1.38]` + 共享 `hasCrossSectCatchup` 战中 `+35%` + 连磋 `0.75×`；`Lv 190` 16 合胜掌门主力涨 `4.5%~5.7%` 级，全 7 门仅占同场潜能 `~3.4%`。 | 轨道 B (`#1059`) | Spec `§3.3` / Wave 1 | **CLOSED (SEALED 70/70)** |
| `REQ-113-04` | **反刷漏洞护栏与正统底子守卫** | 落实全部 8 条红线（`GUARD-113-01..08`）及 `SEAM-01..06` 跨轨闭环（`7,128` 组合单调 `0` 违规、`975` 步 `EXP/合` 严格递减、`Lv 1..255` `effSkillCap <= capNorm` 0 违规、`7,150` 场混沌模糊测试 `8/8` 不变量 `0` 违例）。 | 轨道 A + B + PM | Spec `§1.2, §2, §5.2` / Wave 1 | **CLOSED (SEALED 70/70)** |
| `REQ-113-05` | **老档兼容、PRNG 零扰动与包体稳控** | `SaveEnvelope v1` / `WXM1` 100% 兼容（3 新字段全可选且 `0` 省略编码）；结算 `0` RNG 消耗；跨 17 份引擎文件落地 `OPT-113-01..07c` 纯等价瘦身，实测 **`code_gzip9 = 184,106 B <= 184,120 B < 184,320 B`**（余 `+214 B`）。 | 轨道 A + B + PM | Spec `§4` / Wave 1 | **CLOSED (SEALED 70/70)** |
| `REQ-113-06` | **文案零冗余、全量测试与 786 场平衡** | 不新增战报短标（零冲突 `v1.1.4`）；仅校准 `v104:L289` 1 行无回血夹具（`700 -> 680`），新增 `v113` 12 组硬回归；升版 `1.1.3` 后 `56/56` 单测 `348/348` 用例、`786` 场平衡 `0/0` 与发布 12 项门禁一次全绿。 | PM + Dev + CR + Release | Spec `§5-§6` / Wave 1, 3 | **READY_FOR_W3_CR** |

---

## 三、防刷漏洞与《英雄坛说》正统性硬红线（全流程阻断门禁）

任何方案若触发以下任一红线，PM 与交叉 CR 直接判定 **P0 阻断**：

| 红线 ID | 漏洞风险 / 破坏场景 | 强制护栏与验收判据 | 负责核验 |
| :--- | :--- | :--- | :--- |
| `GUARD-113-01` | **恶意养回血怪无限刷总伤害**（反复轻打等敌方回血/吸血打到 `500%+` 血量） | 累计有效伤害相对 `enemyFullHp` 在 `<= 1.0×` 段按正常口径计算，超出 `1.0×` 后必须进入**凹函数边际递减并设明确硬封顶**（如相对 `enemyFullHp` 封顶区间由轨道 A 仿真论证后冻结）；严格排除敌方 `self_hp_cost_pct` 自损与超出敌当前气血的溢出伤害。 | 轨道 A / Eng CR / Adversarial |
| `GUARD-113-02` | **原地空转/防逃拖 200 合刷拉扯经验**（不打人纯吸气/等回合或反复吃低伤拖回合） | 拉扯系数必须绑定**真实敌方有效攻击承受次数（被命中/闪避/招架）+ 有效交锋门槛**，并受**敌我实力比 `r = E / P` 严格门控**（低级弱敌如 `r < 0.7` 严格给 `0` 拉扯加成）及**凹饱和封顶**（拖 30 合 vs 拖 200 合零额外套利，且单场长战效率不得超越正常切磋/推进）。 | 轨道 A / Eng CR / Adversarial |
| `GUARD-113-03` | **满级碾压低级怪刷武功熟练度**（如 `Lv 190` 虐 `Lv 20` 恶徒/强盗靠升级需求曲线白嫖海量进度） | 保留并强化 `rSk = enemyRating / max(5, oldLevel)` 低级弱敌衰减/门控（如 `rSk < 0.5` 严控微额或 `0` 收益），确保「以大欺小」永远无法替代同级/越级实战与请教自练。 | 轨道 B / Eng CR / Adversarial |
| `GUARD-113-04` | **单调性与模式层级破坏**（非胜局反超胜局、切磋反超决斗、逃跑白嫖） | 严格维持 `0 <= none <= effort <= glancing <= penetrated < modeWinExp` 单调链；保持切磋 `0.55×`（恒 `< duel`）、同 NPC `180s` 招路渐熟衰减（`0.70×` 经验 / `0.75×` 熟练度）、高段掌门防倒挂（`enemyRating >= 200`）与首回合未动手逃跑 `tier = 'none'`。 | 轨道 A + B / Domain CR / Eng CR |
| `GUARD-113-05` | **架空《英雄坛说》请教/自练/潜能核心循环** | 战斗武功进度增幅必须与同场潜能等效进度保持清晰主次与梯度（实战涨「有感且解渴的辅助/突破进度」，但**绝不可**出现「打 2 场白嫖升 1 级把师父请教与打坐潜能体系废掉」）；且不得绕过 `max_skill_level (255)`、非基本功 `required_basic` 上限、`computeExpGateForSkillLevel(level)` 经验门槛与**单场最多突破 `+1` 级**限制。 | 轨道 B / Domain CR / PM |
| `GUARD-113-06` | **攻/轻/内/架权重失衡与反直觉** | 校验 16 合典型胜局（如白沉霜截图场景）：主力进攻武功与高频运使武功涨幅应显著领先于偶发蹭到的辅助招式，避免「16 合拼剑胜掌门，轻功涨幅反超主剑法」或「耗尽上千内力但内功涨幅微乎其微」的体验割裂。 | 轨道 B / Domain CR / PM |
| `GUARD-113-07` | **老档破损、PRNG 漂移与 `anping-demo` 污染** | `SaveEnvelope v1`（`CURRENT_SAVE_SCHEMA_VERSION = 1`）与 `WXM1` 老档 `100%` 无损反序列化；战斗结算 `0` RNG 消耗、不破坏 `v1.1.2` `F_CATCHUP = 32` 比特等价；`anping-demo.bundle.json` SHA-256 与 `pnpm-lock.yaml` 严格 `0` diff；`786+` 场平衡 `0` 平 `0` 异。 | Eng CR / PM |
| `GUARD-113-08` | **包体突破 `< 184,320 B` 硬红线或引入禁用词/图形** | `code_gzip9` 实测严格 `< 184,320 B`（目标 `<= 184,120 B`，余量 `>= +200 B`）；`sw_sri = 6/6`、`zod_leaks = 0`、`cleanroom = 0`、`zero-graphics = 0`、全仓文案 `0` Emoji 与 `0` 历史禁用词。 | Eng CR / Release Gate |

---

## 四、`code_gzip9 < 184,320 B` 包体预算追踪栏（锚定 `v1.1.2` `183,966 B`）

> 警戒说明：`v1.1.2` 上线基线 `code_gzip9 = 183,966 B`，距 `< 184,320 B`（即 `<= 184,319 B`）硬红线仅余 **`+354 B`**。因此 `v1.1.3` 必须将**等价代码瘦身**作为一等设计项与功能代码同步评估、同步合入，绝不允许把包体压力留到发布阶段。

| 里程碑 / 波次 | CSS `gz9` (B) | JS `gz9` (B) | `code_gzip9` 总计 (B) | 相对 `a0724cd` Delta (B) | 距 `184,320 B` 余量 (B) | `world_gzip9` (B) | 判定 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| **`v1.1.2` 上线基线（`a0724cd` 一手实测）** | **`4,284`** | **`179,682`** | **`183,966`** | **`0`** | **`+354`** | **`109,726`** | **BASELINE** |
| Phase 2 Spec v1.1 生产包实测校准（瘦身前合并净增 `+605~+635 B` + 校准一等瘦身池 `OPT-113-01..07` `>= -463~-518 B`，含逐项 `build:pwa` `gz9` 验真铁律） | `4,284` | `~179,769~179,836` | **`~184,053~184,120`** | **`+87 ~ +154`** | **`+200 ~ +267`** | `109,726` | **CALIBRATED** |
| **Wave 1 引擎实现 + 瘦身封存实测（`#1093` + `#1100`）** | **`4,284`** | **`179,822`** | **`184,106`** | **`+140`** | **`+214`** | **`109,726`** | **SEALED PASS (`<= 184,120 B` 余 `14 B`)** |
| Wave 2（前端波次：**已拍板跳过**，零 UI/CSS 改动，零冲突 `v1.1.4`） | `—` | `—` | `SKIPPED` | `0` | `—` | `—` | **SKIPPED** |
| **Wave 3 `v1.1.3` 升版冻结一手实测（`index-DcxNoN4G.js`）** | **`4,284`** | **`179,822`** | **`184,106`** | **`+140`** | **`+214`** | **`109,726`** | **PASS (`sw_sri=6/6`, `zod=0`, `CAP=5`, GNU `gz9=183,344 B`)** |

---

## 五、两路并行调研占位与收敛里程碑表

| 阶段 / 轨道 | 负责成员 | 交付产物路径 | 关键交付与审验核对点 | 当前状态 |
| :--- | :--- | :--- | :--- | :---: |
| **Phase 1 · 总控基线建档** | `v113-pm-controller` | `docs/plans/v1.1.3/v113-control-ledger.md` | 基线 `a0724cd` / `183,966 B` / `anping-demo` SHA-256 / `69/69` Sealed 一手核验；3 诉求 + 8 红线 + 包体预算 + CR 闭环建档 | **DONE (`#1058`)** |
| **Phase 1 · 调研轨道 A** | `v113-combat-reward-res` | `docs/plans/v1.1.3/research-damage-and-endurance-settlement.md` | 6 大现网缺陷定位；方案 A 累计实际扣血 + `effEx` 三重耦合 + `r < 0.7` 归零 + `7,128` 组合零违规 + `975` 步 `EXP/合` 严格递减 + 11 项 `-121 B` 瘦身实测 | **DONE (`#1060`)** |
| **Phase 1 · 调研轨道 B** | `v113-skill-prof-res` | `docs/plans/v1.1.3/research-combat-skill-proficiency.md` | 真机截图反演；方案 1（`k = 0.52`）vs 方案 2（`k = 0.88`）7 档定量对账 + 角色权重与耗内归一化 + 16/16 核心单测兼容 + S1~S6 `-255~-420 B` 瘦身池 | **DONE (`#1059`)** |
| **Phase 2 · 冻结候选规格书** | `v113-pm-controller` | `docs/plans/v1.1.3/v113-design-spec.md` | 收敛方案 A + 方案 1（`k = 0.52`），完成 Spec v1.0 (`#1066`) 并闭环 R1 双审全部 `6×P1 + 5×P2` 升级为 **Spec v1.1** | **DONE (Spec v1.1)** |
| **Phase 2.5 · Spec R1 -> R2 独立双审** | `v113-cr-eng` / `v113-cr-adversarial` | `docs/reviews/v1.1.3/spec-cr-{eng,adversarial}.md` | R1 检出 `6×独立 P1 + 5×P2`（`#1074/#1076`）全部合入 Spec v1.1；R2 全票 PASS（`#1082`/`#1083`）正式封冻 | **DONE (FROZEN)** |
| **Wave 1 · 纯引擎实现 + 瘦身 + 三审 + 混沌压测** | Wave 1 Dev + `v113-pm-controller` + `v113-cr-eng` + `v113-cr-adversarial` + `v113-fuzz-verifier` | `packages/engine/{src,tests}/**` + `docs/reviews/v1.1.3/wave1-*.md` | 17 引擎文件 + `v104:L289` + `v113` 12 组回归；三路 CR 全票 PASS（`#1098-#1100`）+ `7,150` 场压测 0 违例（`#1101`）；`code_gzip9 = 184,106 B`；`/ws seal` 至 `70/70` `0444` | **SEALED (70/70)** |
| **Wave 3 · 升版 `1.1.3`、文档与 12 项门禁冻结** | `v113-release-mgr` | 5× `package.json`、`save.ts`、3× 版本单测、`CHANGELOG/README/DEVELOPMENT`、`v113-acceptance-report.md` | 12 项全量 WSL 门禁一次全绿（`184,106 B`、`56/56` `348/348`、`786/0/0`、`"1.1.3"×2 / "1.1.2"×0`）；`20270101_v113_release_and_verify` 交接 `pending_review` 待发版双审 | **PENDING_W3_CR** |

---

## 六、零冲突分波执行与 `/ws` 映射终态表

| 波次 | 独占写边界 | `/ws` 任务 ID | 准入前置 | 门禁要求 | 当前状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Phase 1 & 2**（双轨调研 + Spec v1.1 独立双审冻结） | `docs/{plans,reviews}/v1.1.3/**` | 规划期（`0` 源码改动） | `v1.1.2` 上线 (`a0724cd`) | 双轨调研齐报 (`#1059/#1060`) + Spec R2 独立双审全票 PASS (`#1082/#1083`) | **DONE (FROZEN)** |
| **Wave 1**（纯引擎累计伤害/拉扯受击/武功进度重塑 + `save.ts` 可选兼容 + `OPT-113-01..07c` + `v104:L289` 校准 + `v113` 12 组回归测试） | `packages/engine/{src,tests}/**`（严格 0 碰 `content/**`、`apps/mobile-web/**`、`pnpm-lock.yaml`） | `20270101_v113_wave1_settlement_and_proficiency`（**SEALED `70/70` `0444`**） | Spec R2 双签 PASS | PM (`#1098`) + Adversarial (`#1099`) + Eng (`#1100`) 全票 PASS + `7,150` 场混沌压测 0 违例 (`#1101`)；`code_gzip9 = 184,106 B`；`56/56` 全绿；`786` 场 `0/0`；`anping-demo` `0` diff | **SEALED (70/70)** |
| **Wave 2**（前端波次） | `无` | `SKIPPED` | — | **已拍板跳过**：本版零 UI/CSS 改动，避免与 `v1.1.4` 写边界冲突 | **SKIPPED** |
| **Wave 3**（十进制升版 `1.1.3`、文档刷新、12 项全量 WSL 门禁、发布双审、合入打标推送与线上 `6/6` SRI 验真） | 5 份 `package.json`、`save.ts`、3 份版本单测、`CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`、`docs/reviews/v1.1.3/` | `20270101_v113_release_and_verify`（`pending_review`） | Wave 1 封存 (`70/70`) | 12 项门禁全绿（已完成），待 Wave 3 发布双审 PASS + `@coordinator` 签发后封存 `71/71` 并合入打标推送验真 | **READY_FOR_W3_CR** |

---

## 七、多轮独立交叉 CR 缺陷闭环与签字门禁记录表

| 门禁节点 | Domain / PM 对齐 CR | Eng / 数值 / 包体 CR | Adversarial / 反刷漏洞 CR | Fuzz 混沌压测 | 缺陷统计 (`P0/P1/P2`) | 门禁裁决 |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| Phase 1 基线、台账与双轨调研 | `v113-pm-controller` (`#1058`) + 轨道 B (`#1059`) + 轨道 A (`#1060`) | — | — | — | `0/0/0` | **DONE** |
| Phase 2 `v113-design-spec.md` R1 独立双审 | 全部 `6×独立 P1 + 5×P2` 100% 合入 **Spec v1.1** | REQUEST CHANGES (`#1076`, `0/3/3`) | REQUEST CHANGES (`#1074`, `0/4/2`) | — | `0/6/5 -> CLOSED` | **REVISED** |
| **Phase 2 `v113-design-spec.md` R2 复签封冻** | Spec v1.1 冻结 | **PASS (`#1083`, `0/0/0`)** | **PASS (`#1082`, `0/0/0`)** | — | **`0/0/0`** | **PASS (FROZEN)** |
| **Wave 1 引擎实现三路 CR + 混沌压测与封存** | **PASS (`#1098`, `0/0/2`)** | **PASS (`#1100`, `0/0/0`, `184,106 B`)** | **PASS (`#1099`, `0/0/2`)** | **PASS (`#1101`, `7,150` 场 `0` 违例)** | **`0/0/4`** | **SEALED 70/70 (`0444`)** |
| Wave 2（前端波次） | — | — | — | — | — | **SKIPPED** |
| Wave 3 `v1.1.3` 发布双审与线上 `6/6` SRI | PENDING | PENDING | — | — | 待评 | **READY_FOR_W3_CR** |
