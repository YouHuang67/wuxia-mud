# `v1.1.2` 长线成长方案（`#959` 博采众长 B1 + `#960` 潜能曲线 A/B）独立定量数值、反通胀与边界漏洞交叉审查报告（Round 1）

- **审查角色**：`v112-math-cr`（独立定量数值、反通胀与边界漏洞交叉审查员，Math & Exploit Cross-CR；严格只读仓库源码与 YAML，0 产品文件改动）
- **审查对象**：
  - [research-cross-sect-mastery.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/research-cross-sect-mastery.md)（`#959`，博采众长方案 B1）
  - [research-potential-scaling-math.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/research-potential-scaling-math.md)（`#960`，高等级潜能收获曲线方案 A / B）
- **核验基线**：实盘读取 [wuxia-world.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/wuxia-world.bundle.json)（`44` 节点 / `59` NPC / `49` 武学 / `82` 物品）、[anping-demo.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/anping-demo.bundle.json)、引擎源码（[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts)、[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts)、[formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts)、[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts)、[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)、[prng.ts](file:///D:/projects/wuxia-mud/packages/engine/src/prng.ts)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)）、门禁与单测（[check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs)、[check-pwa-artifacts.mjs](file:///D:/projects/wuxia-mud/scripts/check-pwa-artifacts.mjs)、[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts)、[v105-exp-pacing-and-specials-vm.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts)、[v108-active-pot-incentive.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v108-active-pot-incentive.test.ts)、[v1011-batch-and-combat-accuracy.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts)）及 `v1.1.1` 预算台账（[v111-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-control-ledger.md)），并基于独立 Python 复算脚本（含精确 `Xoshiro128**` PRNG 复刻）全量验真。

---

## 一、审查总结论与签字裁决

- **审查签字**：**`SIGN-OFF: REQUEST CHANGES (P0 = 3, P1 = 4, P2 = 6)`**
- **核心判断（明确结论）**：
  1. 两份调研报告对现网源码机制与 6 堵高阶断层墙的诊断**高度真实可靠**，方案方向（`#959` B1 正统四维+血内+悟道追赶、`#960` 拆除 6 堵墙）本身架构干净、零新增持久化字段；
  2. **但两份方案目前处于各自独立建模状态，一旦联合合流即触发 `3` 项硬性 `P0` 阻断与 `4` 项高危 `P1` 缺陷**：
     - **`P0-01`（10 年溢出红线击穿）**：`#959 B1` 与 `#960 A` 联合生效时，朴素叠加在 `Lv 250/255` 分别冲至 **`325,749/h` / `339,735/h`**（理论顶 `359,069/h`），**直接突破 `285,616/h`（`MAX_SAFE_INTEGER / 100 / 315,360,000`）硬上限**；**即便去重删掉 `#960` 的 `M_breadth`，只要保留 `#959` 将 `idlePotPct` 置于 `totalCap` 之外，常规 `baseInt=20` 玩家五派 `Lv 255` 仍达 `288,026/h > 285,616/h`**；
     - **`P0-02`（`#960` 悬赏 `bestComp * scale` 阶数错配 -> 实测直接击穿 `v108:L752` + 免费刷单漏洞）**：`bounty.ts` 中 `expLv ∝ scale^(1/3)` 而 `#960` 误写为线性 `bestComp * scale`，在高倍率区间（`scale ∈ (1.0, 1.25]`）把三次方赏额放大 **`+42.4% ~ +48.3%`**；用精确 `Xoshiro128**` 复跑 `v108` 40 种子实测证实，**`Lv 200` 单派在方案 A 飙至 `14.03h`、方案 B 飙至 `13.42h`，双双直接 FAIL `v108:L752 <= 12.5h`**，且叠合 `abandonBountyInPlace` 零冷却形成 `+46%` 无限弃单刷高赏漏洞；
     - **`P0-03`（双系统多修乘区重复计费 + 经验通胀违约）**：`#959`（`idlePotPct +30%` / `activePotPct +20%`）与 `#960`（`M_breadth +25%/+35%` / `b_boost k_extra +15%/+20%`）对同一批多修武功重复加乘；且 `#960` 将 `M_breadth` 放入共享 `totalMultiplier` 同步放大了 `expPerHour`（`+25%~+35%`），直接违背 `#959 §4.3`「严禁放大经验与银两」防通胀护栏；
     - **`P1-01`（掌门切磋去倒挂致「切磋经验反超生死决斗」）**：`#960` 仅对 `mode === 'spar'` 应用 `enemyRating >= 200` 防倒挂地板，导致 `P = 240..255` 对 `E = 200..211.8` 时无风险切磋经验（`26,379 ~ 30,736`）全面反超生死决斗（`19,809 ~ 28,313`，最高反超 **`+42.5%`**）；
     - **`P1-02`（老档加载触发全员假内伤）**：[save.ts:L707](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L707) `reconcileStateWithRegistry` 仅调 `syncPlayerDerivedCaps` 未调 `applyFullHpGrowth`，任何已有 `>= 2` 门 `lv >= 20` 内功的 `v1.1.1` 老档加载 `v1.1.2` 后会立即凭空获得 `+39 ~ +226` 点假内伤，直接锁死免费打坐与自练；
     - **`P1-03`（`code_gzip9 < 184,320 B` 合流包体超限风险）**：`v1.1.1` Wave 1 R2 实测 `183,827 B`（仅余 `+493 B`），Wave 2 硬门禁 `<= 183,800 B`（最低余量 `+520 B`）；两案原估增量相加 `~+577 ~ +673 B`（不含可选 UI 后缀）极易直接击穿 `184,320 B` 硬顶；
     - **`P1-04`（`runSkillHotLoopInPlace` 外提陷阱与 `+30%` / `+35%` 内部口径冲突）**：必须强制规定「触类旁通」按级在 `prepareLevel()` 内重算（外提至外层 `while` 之外将产生严重 PRNG 漂移与跨帽白嫖 `+35%` 漏洞），且统一锁定 `+35%` 并补齐跨 `maxCatLv` 与跨 `Lv 19->20` 的单步/批量 PRNG 等价单测。
  3. **联合修正确认项（PASS / 可安全放行前提）**：
     - `Gate-M2 pdef <= 165`（实测满重甲 `152 <= 165`，`rhoHeavy = 0.591`，两案 0 侵入）；
     - `Gate-M5E` 回合下限（实测 `P5 @ Lv 245/250` 与因墙 ④ 解锁的 `P5 @ Lv 255/255` 闭式战力分别 `+26.9%` / `+37.3%`，DPR 仅增 `+11.8%`，归墟双尊预估仍稳守 `~10.5 >= 8` 合、6 掌门 `~5.4 >= 4` 合，需将 `P5 @ Lv 255` 纳入 `Gate-M5E` 扩展回归）；
     - `runSkillHotLoopInPlace` 架构本身天然支持**按级重算**与 **100% 比特级 PRNG 等价**（已用精确 `Xoshiro128**` 复算证实）。

---

## 二、逐项问题清单与定量一手反证（`3×P0 + 4×P1 + 6×P2`）

### `V112-MATH-P0-01`：联合生效击穿 `285,616/h` 10 年安全整数红线（`v105:L164`）

- **源码证据**：[clock.ts:L18-L22](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L18-L22) 定义 `MAX_SAFE_IDLE_SEC = 315_360_000`；[v105-exp-pacing-and-specials-vm.test.ts:L164](file:///D:/projects/wuxia-mud/packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts#L164) 硬断言 `potPerHour * MAX_SAFE_IDLE_SEC < Number.MAX_SAFE_INTEGER / 100`，对应精确上限 **`floor((2^53 - 1) / 100 / 315,360,000) = 285,616` 潜能/时**。
- **一手复算结果**（基于 `#960 A` `r_eff = min(51, effComp/5)`、`M_force <= 2.05`、`M_int <= 1.22`；注意 `M_int` 在 `int >= 49` 触顶，常规 `baseInt=20 + 读书180 + B1兵刃悟性(+12) = 50` 即可满吃 `1.22`）：

| 测试档位（`fast 1.0×`，`0.30` 内功） | 朴素叠加（`#960A` + `#959B1`） | 删 `M_breadth`，`B1` 置 `totalCap` 外（按 `#959 §4.3`） | 删 `M_breadth`，`B1` 纳入 `potTotalCap = 2.95` 内 | 10 年红线 `<= 285,616` |
|---|---:|---:|---:|---|
| `v105 sMax`（单派 `Lv245`, `baseInt=60`） | `208,906` | `208,906` | `208,906` | 三者均 PASS |
| 6 派 `Lv 250`（`baseInt=20, lit=180, B1 int+12, +23%`） | **`325,749` (FAIL)** | `275,531` | `264,836` | 朴素超 `+14.1%` |
| 5 派 32 门 `Lv 255`（`baseInt=20, lit=180, B1 int+12, +23%`） | **`339,735` (FAIL)** | **`288,026` (FAIL)** | **`276,207` (PASS)** | **即便去重，置外仍 FAIL！** |
| 极端理论顶 `Lv 255`（`int=60, B1 +30%`） | **`359,069` (FAIL)** | **`304,418` (FAIL)** | **`276,207` (PASS)** | 仅置内稳守安全垫 `+9,409/h` |

- **根因**：`basePot(51) = 93,629.475`，在 `M_force * M_int = 2.05 * 1.22 = 2.501` 上再外乘 `B1` 真实 32 门满修 `1.23×` 即达 `3.07623×` -> `288,026/h > 285,616/h`。
- **必须修改**：在 [clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L130-L139) 中**彻底废弃 `#960` 独立的 `M_breadth`**，将 `#959 B1` 的 `1 + idlePotPct / 100` 作为唯一多修挂潜乘区，并与经验乘区解耦且共同受硬闸保护：
  - 方案 A 合流：`expMult = Math.min(2.50, mf * mi)`，`potMult = Math.min(2.95, mf * mi * (1 + idlePotPct / 100))`（`Lv 255` 绝对硬顶 **`276,207/h < 285,616/h`**，且多修对 `expPerHour` 增益严格 `0%`）；
  - 方案 B 合流：`expMult = Math.min(2.56, mf * mi)`，`potMult = Math.min(3.45, mf * mi * (1 + idlePotPct / 100))`（`Lv 255` 绝对硬顶 `~69,580/h << 285,616/h`）。

---

### `V112-MATH-P0-02`：`#960` 悬赏 `tierLv = max(10, expLv, bestComp * scale)` 代数阶数错配 -> 直接击穿 `v108:L752` 且引入 `+46%` 免费弃单刷赏漏洞

- **源码证据**：[bounty.ts:L215-L219](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L215-L219) 中 `expLv = Math.cbrt(10 * Math.max(100, Math.floor(baseExp * scale)))`，其对随机缩放因子 `scale ∈ [0.70, 1.25]` 呈**立方根缩放**（`scale^(1/3) ∈ [0.8879, 1.0772]`）；而 `#960 §4.1`（L237）将其改写为 `tierLv = max(10, expLv, bestComp * scale)`，对 `bestComp` 错用了**线性 `scale`**！
- **精确 `Xoshiro128**` 复跑 `v108-active-pot-incentive.test.ts:L651-L754`（完全复刻 `seed = 10900 + lv * 100 + i, i = 0..39` 40 种子样本）实测结果**：

| `v108` 单派档位 | 40 种子实测均 `scale` | 现网 `v1.1.1` | `#960 A`（按原式 `bestComp * scale`） | `#960 B`（按原式 `bestComp * scale`） | `#960 A` 修正为 `bestComp * cbrt(scale)` | `v108:L751-752` `[5.5, 12.5]` |
|---:|---:|---:|---:|---:|---:|---|
| `Lv 30` | `0.9662` | `5.67h` | `6.18h` | `7.02h` | `5.77h` | PASS |
| `Lv 60` | `0.9444` | `6.77h` | `7.38h` | `8.14h` | `6.87h` | PASS |
| `Lv 100` | `1.0384` | `9.32h` | `10.77h` | `10.95h` | `9.43h` | PASS |
| `Lv 150` | `0.9914` | `9.66h` | `10.89h` | `10.97h` | `9.80h` | PASS |
| **`Lv 200`** | **`1.0586`** | `11.64h` | **`14.03h` (FAIL!)** | **`13.42h` (FAIL!)** | **`11.88h` (PASS)** | **原式 A/B 双 FAIL!** |
| `Lv 240` | `0.9560` | `10.77h` | `12.00h` | `11.99h` | `10.75h` | PASS |

- **连带高危漏洞（零成本弃单刷 `scale = 1.25`）**：[bounty.ts:L327-L339](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L327-L339) `abandonBountyInPlace` 零冷却零代价，且 [bounty.ts:L317](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L317) 接赏瞬间即明文播报 `rewardExp` / `rewardPot`。在原式 `bestComp * scale` 下，当 `scale = 1.25` 时 `bestComp * 1.25` 比 `expLv` 高 `+16.04%`，经三次方放大使 `rewardPot` 凭空膨胀 **`+42.4% ~ +46.3%`**、`rewardExp` 同步膨胀 **`+45.6% ~ +48.3%`**（`Lv 250` 单次交赏由 `162,429 -> 237,576` 潜、`211,509 -> 313,743` 经）！与此同时，[bounty.ts:L57](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L57) `buildBountyTargetNpc` 的 `clampInt(bounty.scaledEffLv, 1, 300)` 被 `#960` 遗漏未同步放开至 `382`，导致悬赏目标战斗强度仍被死锁在 `300` 有效级（白拿 `+46%` 赏格却打弱鸡目标）。
- **必须修改**：
  1. 将 `tierLv` 严格修正为 **`Math.max(10, expLv, bestComp * Math.cbrt(scale))`**（与 `expLv` 保持完全一致的立方根阶数；经检验 `Lv 30..240` 在 `baseInt=20` 为 `5.77h ~ 11.88h`，即便 `baseInt=10` 低悟性单派最高仅 `12.18h <= 12.5h`）；
  2. 同步将 [bounty.ts:L57](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L57) 与 [bounty.ts:L226](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L226) 两处 `scaledEffLv` 上限一致扩展至 `382`。

---

### `V112-MATH-P0-03`：双报告多修乘区重复计费与「经验零通胀」护栏正面冲突

- **矛盾定位**：
  1. **挂机潜能双计费**：`#959 B1` 以余功凹饱和给出 `idlePotPct`（实达 `+23%`，硬顶 `+30%`）；`#960` 又以 `k_extra = max(0, N_high - 4)` 另算一套 `M_breadth`（`+25%` / `+35%`），二者度量的是同一批跨派非基本武功。
  2. **主动悬赏双计费**：`#959 B1` 对 `bounty.rewardPot` 乘以 `1 + activePotPct/100`（实达 `+15%`，硬顶 `+20%`）；`#960` 又对 `bounty.rewardPot` 乘以 `b_boost`（含 `k_extra * 0.015` 最高 `+15%` + 悟性 `+10%`）。若 `clock.ts` 受 `2.95` 封顶而悬赏未去重（叠加 `1.25 * 1.15 = 1.4375×`），实测 `P4 Lv 200` 悬赏折合挂机推至 `12.02h`（若叠原 `bestComp * scale` 达 `14.23h`），且高多修玩家仅靠悬赏即形成过量潜能通胀。
  3. **经验通胀违约**：`#960` 把 `M_breadth` 塞进共享 `totalMultiplier`，经 [clock.ts:L138](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L138) 直接将 `expPerHour` 放大 `+25%~+35%`（`#960` 表 4-2 方案 B 经验天数从 `2.33d` 缩至 `1.98d` 即为例证），直接违反 `#959 §4.3` 护栏 1「严禁放大经验与银两」。
- **必须修改**：确立**唯一多修真源原则**——全引擎仅保留 `#959 B1` 的 `computeCrossSectMastery` 作为跨派多修增益唯一来源：
  - 彻底移除 `#960` 中的 `M_breadth` 与悬赏 `k_extra` 项；
  - 挂机 `expPerHour` 仅受 `M_force * M_int` 调节（严格不受 `idlePotPct` 影响）；
  - 悬赏 `rewardPot` 仅保留 `#960` 温和悟性项（`<= +10%`）或完全收口至 `B1` 的 `activePotPct`（实测 CleanDedup 下 `P4 Lv 100..240` 稳定落于 **`8.56h ~ 10.71h`**，远离 `12.5h` 红线，同时为 `code_gzip9` 省下约 `~100 ~ 140 B`）。

---

### `V112-MATH-P1-01`：`#960` 掌门切磋防倒挂单边生效 -> 引发 `Lv 240+`「无损切磋经验反超生死决斗」

- **源码与复算证据**：`#960 §4.1`（L236）仅在 `mode === 'spar' && enemyRating >= 200 && playerRating > enemyRating` 时改用 `m_gm = max(0.85, rho^0.6)` 与 `ref = min(255, max(E, min(P, 1.25 * E)))`，未同步作用于 `mode === 'duel'`。复算 [combat.ts:L212-L221](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L212-L221) 证实：

| `(P, E)` 场景 | 方案 A `spar.expGain` / `potGain` | 方案 A `duel.expGain` / `potGain` | 异常判定 |
|---|---:|---:|---|
| `P = 240 vs E = 200`（`v105/v108` 矩阵实点） | `26,379` / `11,871` | `22,635` / `14,713` | **切磋经验反超决斗 `+16.5%`** |
| `P = 250 vs E = 211.79`（严紫电） | `29,565` / `13,304` | `27,083` / `17,604` | **切磋经验反超决斗 `+9.2%`** |
| `P = 255 vs E = 200` | `28,229` / `12,703` | `19,809` / `12,876` | **切磋经验反超决斗 `+42.5%`（潜能仅差 `1.3%`）** |
| `P = 255 vs E = 211.79`（严紫电） | `30,736` / `13,831` | `25,928` / `16,853` | **切磋经验反超决斗 `+18.5%`** |

（方案 B 同样全面出现切磋经验反超决斗 `+8.0% ~ +29.8%`。）
- **必须修改**：将 `enemyRating >= 200 && playerRating > enemyRating` 的温和地板 `m_gm` 与 `ref` 统一前置到 `calcWinExp`（对 `duel` 与 `spar` 同步生效），由 `sparBaseWinExp = round(duelWinExp * 0.55)` 自然派生。如此既彻底解决 `Lv 210+` 掌门切磋/决斗双倒挂，又数学恒保 `spar.expGain < duel.expGain` 与 `spar.potGain < duel.potGain`，且经核验 `v105` / `v108` 全部 `540` 组单调断言 100% PASS。

---

### `V112-MATH-P1-02`：老档升级 `v1.1.2` 在 `reconcileStateWithRegistry` 触发全员假内伤

- **源码证据**：[save.ts:L707](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L707) `reconcileStateWithRegistry` 结尾仅调用 `syncPlayerDerivedCaps(next, reg)`。
- **故障路径**：一名在 `v1.1.1` 满血健康（`fullHp = 1780, maxhp = 1780, hp = 1780`）的双派/五派玩家加载旧档进入 `v1.1.2` 时，B1 内功底蕴使 `derived.fullHp` 瞬间抬升至 `1932 ~ 2006`，`syncPlayerDerivedCaps` 将 `p.fullHp` 更新为 `2006` 却保持 `p.maxhp = 1780 < 2006` -> 玩家上线即凭空身负 `226` 点假内伤，直接被 [cultivation.ts:L502](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L502) 与 [cultivation.ts:L796](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L796) 拒绝免费自练与免费打坐！
- **必须修改**：在 [save.ts:L707](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L707) `syncPlayerDerivedCaps` 前记录 `const oldFullHp = p.fullHp;`，若 `oldFullHp > 0 && next.activeCombat === null` 则先调 `applyFullHpGrowth(next, oldFullHp, reg)` 再调 `syncPlayerDerivedCaps(next, reg)`（真受伤老档保留原有 `oldFullHp - maxhp` 差值，健康老档零假内伤直享血限增长；并补充 `v1.1.1` 多修旧档加载回归单测）。

---

### `V112-MATH-P1-03`：`code_gzip9 < 184,320 B` 包体合流预算紧绷，未去重直接叠加存在超限风险

- **一手实测基线**（引自 [v111-control-ledger.md:L70-L76](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-control-ledger.md#L70-L76) 与 [check-pwa-artifacts.mjs:L14](file:///D:/projects/wuxia-mud/scripts/check-pwa-artifacts.mjs#L14)）：
  - 硬上限：**`< 184,320 B`**（`>= 184,320 B` 直接阻断 CI）；
  - `v1.1.1` Wave 1 R2 实测：**`183,827 B`**（当前余量仅 **`+493 B`**）；
  - `v1.1.1` Wave 2 目标门禁：**`<= 183,800 B`**（最低安全余量 **`+520 B`**；乐观预期 `182,650 ~ 183,500 B`，即余量 `+820 ~ +1,670 B`）。
- **风险核算**：`#959` 原估 `~+357 ~ +453 B`（TL;DR 写 `~+340 ~ +430 B`，§5.2 写 `~+357 ~ +453 B`，内部差 `17~23 B`）+ `#960` 原估 `< 220 B`（不含其 §5.2 可选挂机后缀 `· 博采 +10%`）= **`~+577 ~ +673 B`**。一旦 `v1.1.1` Wave 2 实测落在 `183,650 ~ 183,800 B`，两案直接合入将达 **`184,227 ~ 184,473 B`**，极高概率击穿 `184,320 B`！
- **必须修改**：
  1. 合流去重（取消 `#960` 独立的 `M_breadth`、`k_extra` 与重复挂机文案）立省 `~100 ~ 140 B`，将 `v1.1.2` 总代码包增量压至 **`<= +450 B`**（引擎 `~+350 B` + UI `~+80 B`）；
  2. 人物页/武学页纯文本底蕴摘要由 `queries.ts` 预格式化为紧凑字符串数组（避免前端重复拼装字段与键名），且强制要求 `v1.1.2` 仅在 `v1.1.1` Wave 2 真实合流实测确认 `code_gzip9 <= 183,700 B`（余量 `>= +620 B`）后再合入，否则须随波附带等价瘦身补齐安全垫。

---

### `V112-MATH-P1-04`：「触类旁通」在 `runSkillHotLoopInPlace` 的外提风险、漏测盲区与 `+30%` / `+35%` 口径自相矛盾

- **源码与 PRNG 复算核查**：逐行审计 [cultivation.ts:L86-L217](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L86-L217) 与 [v1011-batch-and-combat-accuracy.test.ts:L44-L198](file:///D:/projects/wuxia-mud/packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts#L44-L198)，并用精确 `Xoshiro128**` 对两种实现方式做对照实跑：
  1. **结论 A（正确写法 100% 比特等价）**：`runSkillHotLoopInPlace` 外层 `while (executedSteps < maxSteps)` **每升 1 级**重新调用 `prepareLevel()`，内层 `do...while` 在 `oldLevel` 固定且 `progress < threshold` 时执行，突破瞬间即退出内层循环并更新 `learned.level = oldLevel + 1`。只要在 `prepareLevel()`（或外层 `while` 内、`do...while` 前）按当前 `oldLevel` 重算 `catchup = !def.is_basic && oldLevel < maxSameCatNonBasicLv` 与 `derived.int`，则即便单次批量同时跨越 `Lv 19 -> 20`（兵刃底蕴触发 `derived.int` 抬升）、跨越 `maxSameCatNonBasicLv`（如 `25 -> 45` 跨 `30`）或触发 `Lv 0 -> 2` 溢出，单步与批量的 `level / progress / potential / rngState` 均 **100% 比特一致**（复算：`lv=42, prog=1840, rng=[835256804, 3700934285, 2230703247, 26693575]` 严格相等）。
  2. **结论 B（高危外提反模式 + 现有单测完全盲区）**：若实现者误将 `catchup` 布尔值外提到 `runSkillHotLoopInPlace` 外层 `while` 之外（一次计算、整批复用），实测 `25 -> 45`（`other = 30`，1000 步）会多白嫖 **`+3` 级**（`lv=45, prog=2103` vs 单步 `lv=42, prog=1840`），形成严重批量作弊与状态漂移；且现有 `v1011` 单测全部仅持有 1 门非基本武功，**无法捕获该 bug**。
  3. **结论 C（`#959` 文内口径矛盾）**：`#959` L29 写 `+30%`，L149 写 `+30%~+35%`，L148/L241/L285/L302/L315 写 `+35%`。用 Python 反算 `#959` 表 4.2（`int=48` 单门 `143,271` 潜、`int=51` `136,601` 潜、`int=52` `132,851` 潜）证实其仿真实际采用的是 **`+35%`**（`Math.floor(gain * 135 / 100)`，与实算 `142,500 / 135,892 / 132,155` 吻合在 `0.5%` 内，而 `+30%` 需 `147,901 / 141,022 / 137,174`）。
- **必须修改**：① 统一锁定「触类旁通」为 **`+35%`**（`Math.floor(gain * 135 / 100)`）；② 在 `v1.1.2` Spec 中硬性规定 `catchup` 标志放入 `LevelStepPrep` 的 `flags`（由 `prepareLevel` 每级重算，严禁外提至外层 `while` 之外）；③ 在 `v112` 测试套件强制增加「跨 `maxCatLv` + 跨 `Lv 19->20` 兵刃底蕴抬升」的四模式（`learn / practice / study_pot / study_manual`）单步 vs `stepBatch` 比特级 PRNG 等价测试。

---

### `V112-MATH-P2-01..06`：边界细节、测试清单漏项与小幅精度纠偏

1. **`V112-MATH-P2-01`（`#960` 表 §5.1 遗漏 `v105:L599-L625` 悬赏断言）**：在 [v105-exp-pacing-and-specials-vm.test.ts:L609,L621](file:///D:/projects/wuxia-mud/packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts#L609-L621) 中，`exp = 583,200`（`seed = 10530`，精确 `scale = 1.125915`）要求 `rewardPot >= 18,000`；实测方案 A PASS（`59,649`），**方案 B 实测 `rewardPot = 11,839 < 18,000` FAIL**，若采纳方案 B 须同步更新此条断言（`#960` 表 §5.1 漏列）。
2. **`V112-MATH-P2-02`（`IdleRateSnapshot.realmIndex` 严禁返回浮点 `r_eff ∈ [0, 51.0]`）**：`MAX_REALM_INDEX = 49`（[formulas.ts:L11](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L11)），[v105:L157](file:///D:/projects/wuxia-mud/packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts#L157) 强断言 `realmIndex === 49`。`r_eff` 仅作 `computeIdleRates` 内部连续标量，对外返回 `IdleRateSnapshot.realmIndex` 必须继续保持整数 `clampInt(Math.floor(effComp / 5), 0, 49)`（或 `d.realmIndex`），防止 `reg.getRealmTitle(51)` 越界。
3. **`V112-MATH-P2-03`（`v1.1.1` Wave 2 装配预览 `computeFullFp` 同口径衔接）**：`v1.1.1` Wave 2 计划在 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx) 中计算内功 `curReachableHp` 预览；`v1.1.2` 为 [formulas.ts:L28](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L28) `computeFullFp` 新增第 5 参 `masteryFpBonus = 0` 后，前端所有直调 `computeFullFp` 的预览点均须透传 `derived.mastery.extraFullFp`，防止换内功预览偏低 `-604` 内力。
4. **`V112-MATH-P2-04`（`#959` `activePotPct` 对决斗固定 `pot_reward` 保底的作用顺序）**：[combat.ts:L304](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L304) 为 `Math.max(npc.combat_stats.pot_reward ?? 0, Math.round(expGain * 0.65))`。建议明确约定 `activePotPct` **仅作用于动态项** `Math.round(expGain * 0.65 * (1 + activePotPct/100))` 后再与固定 `pot_reward` 取 `max`，避免高修玩家虐杀低级固定 `pot_reward` 怪放大静态保底。
5. **`V112-MATH-P2-05`（`gender === 2` 隐匿性别的 B1 满修对等核验补充）**：一手核查全仓对话条件确认，八卦门限 `gender == 'male'`（5 门）、花间阁限 `gender == 'female'`（5 门），因此 `gender === 0`（男）与 `gender === 1`（女）均精确可达 `32` 门（余功 `28` 门，B1 逐项完全对等：`12/11/12/12`, `hp +226/+151=+377`, `fp +604`, `pot +23%/+15%`）；但 `gender === 2`（隐匿）两派皆不可入，满修为 `27` 门（余功 `23` 门），实算 B1 收益为四维 `+11/+11/+11/+11`、总血 `+221/+147 = +368`、内限 `+589`、潜能 `+22%/+15%`（仅比男女低 `~2.4%` 血与 `1` 点四维，得益于凹饱和曲线已极为温和，建议在文档明示即可，无需额外补偿逻辑）。
6. **`V112-MATH-P2-06`（`#960` 墙 ② 触顶门槛小纠偏 & `Gate-M5E` 扩展至 `Lv 255`）**：
   - 墙 ② 中 `1.95 * M_int > 2.15` 实际在 **`baseInt >= 22`**（`int = 40`, `1.95 * 1.104 = 2.1528 > 2.15`）即已触顶，而非 `#960` 所称 `baseInt >= 23`（更严峻 1 点）；
   - 因 `#960` 墙 ④ 解锁了 `Lv 245/250 -> 255` 的可达性，实算 `P5`（32 门 + 侠义录 200 + 嗜血劲 150）在 **`Lv 255/255`** 下对黑衣剑尊的闭式战力指数较 `P0` 增 **`+37.3%`**（`Lv 245/250` 为 `+26.9%`；其中 EHP 增 `+68.7%`，DPR 仅增 `+11.8%`）。据此推算归墟双尊回合由 `~11.7` 降至 `~10.5` 合（仍远高于 `Gate-M5E >= 8` 合）、6 大掌门由 `~6.0` 降至 `~5.4` 合（仍高于 `>= 4` 合）；建议在 `scripts/check-balance.mjs` `Gate-M5E` 中追加 `P5 @ Lv 255` 满修实战回归以永久锁定不退化。

---

## 三、防白嫖漏洞专项审计：「跨派保留最高境界防 58.6× 悬崖」

针对 `#962` 重点关切的防白嫖边界，逐路径核查 [clock.ts:L113-L196](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L113-L196)、[stats.ts:L366-L398](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L366-L398) 与 [bounty.ts:L214-L272](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L214-L272)：

| 潜在作弊 / 边界路径 | 当前/提案实际行为核验 | 是否存在漏洞与防护结论 |
|---|---|---|
| **1. 装 `Lv 1` 垃圾内功是否白嫖高阶内功 `M_force`？** | `#960` 仅将基础境界 `effComp` 改为 `max(d.compositeRealmScore, bestComp)`，**`M_force` 仍严格读取当前装配的 `d.slots.force`**。实算：`Lv 200` 宗师（`basic_force=200` + `两仪归元功 200`）换装 `Lv 1` 归元吐纳功（`0.15`）时 `eff=101 -> M_force=1.431`（保留 `72.0%`）；换装 `Lv 1` 新派 `0.25` 内功时 `M_force=1.531`（保留 `77.0%`，吻合 `#960` 的 `76.7%`）；卸空内功或仅装 `basic_force` 时 `hasActiveSectForce=false -> M_force=1.0`（保留 `50.3%`，严守 `ZHOUTIAN-CR-02`）。 | **无白嫖漏洞**。且必须在 Spec 中**硬性禁止**将 `M_force` 改为取未装最高内功 `bestLearnedForce`——否则玩家可战中穿 `0.25` 战斗型内功（寒玉/镇岳/沧溟）永久白嫖未装 `两仪归元功` 的 `0.30` 挂机倍率，并架空 `ZHOUTIAN-CR-02`。 |
| **2. 脱掉兵器 / 卖掉兵器 / 战中缴械是否绕过限制？** | `computeBestLearnedCombatEffLevels`（[stats.ts:L366-L398](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L366-L398)）未校验背包是否持对应兵器，也未校验 `parry_requires_matching_attack`；但所有已学武功均已消耗真实潜能与 `exp >= floor(L^3/10)`，脱装后按历史最高武学底蕴计挂机属于预期反惩罚保护，不产生任何超出自身真实修为的收益。战中结算仍受 `computeIdleTick` 的 `maxRates` 守卫（`ZHOUTIAN-CR-01B`）锁定，且 `bestComp` 严格不读临时战斗状态 `activeStatuses`。 | **无白嫖漏洞**（0 临时增益污染、0 越级虚高）。唯一需同步加固的是 `bounty.ts:L57` 的 `scaledEffLv` 上限 `300 -> 382`（见 `P0-02`）。 |
| **3. 反复脱装/换装是否引发 `B1` 底蕴或 `fullHp / fullFp` 抖动？** | `#959 B1` 按四门类（`force/dodge/unarmed/weapon`）降序剔除最高 1 门主修，完全不依赖 `equippedSkills` 或 `equippedGear`；`lv >= 20` 门槛阻断 1 级废招凑数；`computeFullFp` 仍仅在 `isActiveSectForce` 时可打坐，且受 `AUD-11` 保护不倒扣已修 `maxfp`。 | **无白嫖漏洞**（换装/缴械严格 0 面板抖动）。 |
| **4. 低阶 1 回合送死能否借 `#960` 墙 ④ `levelScale` 刷实战熟练度？** | 逐行核查 [combat.ts:L341-L348](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L341-L348)：`effort` 档（未破防/1 合送死）受 `Math.min(Math.max(4, Math.min(20, Math.floor(threshold * 0.08))), ...)` **绝对硬顶 `<= 20` 进度/场**保护；`penetrated/win` 档受 `Math.floor(threshold * 0.45) + 4` 与单战最多升 1 级硬锁。实算 `Lv 250` 典型 `uses=6` 升 1 级仍需 `315 ~ 525` 场（`5.3 ~ 8.8h`），打严紫电需 `441 ~ 741` 场。 | **无白嫖漏洞**（既拔除了 `58~105h/级` 绝对死墙，又严防 1 合送死刷满级）。 |

---

## 四、两份报告源码公式与 6 堵墙数据抽检一手反证总表

| 抽检项（来源报告） | 报告宣称数值 / 机制 | 独立源码与 Python 一手复算结果 | 验真结论 |
|---|---|---|---|
| 全仓武学盘点与品阶分布（`#959 §1.1`） | `49` 门 / `9` 基本 / `3` knowledge / `37` 可装配（`内8/轻8/拳10/兵11`）；`deriveSkillTier` `9/6/14/20` | 完全一致（`allow_practice: true=29, false=20`） | **100% 属实** |
| 男女 `32` 门满修 B1 对等（`#959 §3.3`） | 四维 `+12/+11/+12/+12`、总血 `+226+151=+377`、内限 `+604`、潜 `+23%/+15%` | 男女实算精确到个位数 100% 一致；另补测全 37 门 `+383` 血 / 隐匿性别 27 门 `+11/+11/+11/+11`, `+368` 血 | **属实（补注隐匿性别）** |
| `Gate-M2` 重甲防帽（`#959 §3.4`） | 现网 `152 <= 165`，B1 零侵入 | 实测 `55+28+6+20+18+22+3 = 152 <= 165`（[schemas.ts:L2600](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L2600)） | **100% 属实** |
| 墙 ① `Lv 200` 跨派换招断崖（`#960 §3.2`） | `121,179/h -> 2,069/h`（`58.6×` 暴跌，剩 `1.7%`） | 实算 `Lv 200` 满配 `121,179/h`；换新派 `Lv 1`（`r=1, basic_force=200, 0.25` 内功）=`2,069/h`（`58.57×`） | **100% 属实** |
| 墙 ② 内功/读书双硬顶死区（`#960 §1.2, §3.2`） | `0.30` 内功 `Lv 156` / `0.25` 内功 `Lv 168` 触 `1.95`；读书学费 `180,700` 两；`baseInt>=23` 触 `2.15` | `Lv 156 (eff=234)`、`Lv 168 (eff=252)`、`180,700` 两完全一致；**小纠偏**：`baseInt >= 22`（`int=40`, `2.1528 > 2.15`）即触 `2.15` | **基本属实（小纠偏 1 点）** |
| 墙 ③ 掌门切磋倒挂 + 连磋熟招自锁（`#960 §1.3, §3.2`） | 6 掌门 `E = 209.5~211.8`、归墟 `228.9/238.1`；严紫电 60/h 由 `338,376` 跌至 `224,337`（`-33.7%`）；`30s < 180s` 锁死 `0.55×` | 6 掌门 `209.54~211.79`、归墟 `228.94/238.11`、严紫电 `338,316 -> 224,277 (-33.7%)`、`post_combat_sec=30 < 180` 场场覆盖续期完全一致 | **100% 属实** |
| 墙 ④ `Lv 245->255` 终极十级死墙（`#960 §3.2`） | 基本功授顶 `250`、内功顶 `245`、实战 `10~18`/场需 `3,500~6,300` 场（`58~105h/级`） | 实测 `uses=6` 对同级 `18/10` -> `3,500/6,300` 场（打严紫电仅 `13/7` -> `4,846/9,000` 场）；加 `levelScale` 后缩至 `315~525` 场 | **100% 属实** |
| 墙 ⑤ & 墙 ⑥ 成本积分与静态奖励（`#960 §1.1, §2.1, §3.2`） | `sum((L+1)^2) = 5,559,680`（`1112万/悟性`）；六岭 6 宝匣合计 `22,200` 潜；安平日常 `22~30` 潜 | 精确求和 `5,559,680`（`×2 = 11,119,360`）；六岭 6 匣 `1500+2200+3000+4000+5000+6500 = 22,200`；安平翻药 `22`/搬石 `25`/抄书 `30` | **100% 属实** |
| `#960` 单测兼容性宣称（`#960 §5.1`） | 方案 A 100% 原样 PASS；方案 B 仅改 `v105:L158-159` 与 `L443` | **反证证伪**：原式 `bestComp * scale` 使 A/B 均 FAIL `v108:L752`（`14.03h / 13.42h`）；方案 B 另 FAIL `v105:L621`（`11,839 < 18,000`） | **存在漏判（已定位修正）** |

---

## 五、方案 A vs 方案 B 与连磋 `0.55 -> 0.70` 独立决策建议

### 5.1 方案 A vs 方案 B：联合「B1 + 潜能曲线」双轮叠加后的真实养成周期对照

在完成 `P0-01/02/03` 合流去重（保留 B1 为唯一多修潜能来源、`expPerHour` 不受多修放大、`bestComp * cbrt(scale)` 修正悬赏、挂潜统一受 `potTotalCap` 封顶）后，端到端复算**建号 `Lv 1 -> 单派 255 -> 跨派 20 门余功（五派 32 门全满）`**真实耗时（`fast 1.0×`、`baseInt=20`、`23h 挂机 + 1h 混打`）：

| 养成里程碑 | 现网 `v1.1.1`（无 B1） | 现网 + 仅 `B1` | **合流版 `B1 + 方案 A`**（去重 + 封顶 `2.95`） | **合流版 `B1 + 方案 B`**（去重 + 二次方 S-Plateau） |
|---|---:|---:|---:|---:|
| **首派 5 刚需+读书（`0->255`）** | `0.92 天`（纯挂 `1.09d`） | `0.92 天` | **`0.86 天`**（`20.6h`，纯挂 `1.03d`） | **`3.00 天`**（纯挂 `3.74d`） |
| **出师后二派 4 门新功（`0->245`）** | `5.1h` 纯挂（`0.17d` 23+1） | `2.9h` 纯挂（`0.10d`） | **`2.5h` 纯挂（`0.09d` 23+1）** | **`14.1h` 纯挂（`0.46d` 23+1）** |
| **五派 20 门余功全满（`0->245`）** | `25.5h` 纯挂（`0.85d` 23+1） | `12.6h` 纯挂（`0.43d`） | **`11.1h` 纯挂（`0.38d` 23+1）** | **`60.1h` 纯挂（`1.99d` 23+1）** |
| **建号 -> 五派 32 门全收集总时长** | `~1.77 天` | `~1.35 天` | **`~1.24 天（约 30 小时！）`** | **`~4.99 ~ 6.24 天（约 1 周）`** |
| 需同步更新的既有单测断言数 | `0` | `0` | **`0` 条**（若调连磋 `0.70` 仅改 `v105:L443` 1 条） | **`3` 条**（`v105:L158-159, L621`；若调 `0.70` 共 `4` 条） |

- **独立定量建议（明确分层）**：
  - **长线留存与体验最优解——推荐「合流版 `B1 + 方案 B`」**：双系统叠加后，合流 `B1 + 方案 A` 会因「三次方挂机倒挂 + B1 悟性/触类旁通省潜 `~38%` + 挂潜 `+23%`」把**全五派 32 门大成压缩至仅 `1.24 天`（30 小时）**，2 派新功仅需挂机 `2.5` 小时即可点满，严重稀释「博采众长」的跨派成长仪式感与每天 1 小时手操价值；而 **合流 `B1 + 方案 B`** 将全周期稳塑在 **单派 `3~4` 天、每跨 1 新派半天（`14h` 纯挂机）、五派全收集 `5~6` 天** 的黄金平滑区间，同时让 `1h` 主动手操稳定等价 `4.7h ~ 12.0h` 挂机，且 `potPerHour` 峰顶仅 `~69k/h` 永无溢出之忧；
  - **保兼容/极速快餐备选——「合流版 `B1 + 方案 A`」**：若产品侧明确希望保持 `v1.0.5` 以来的 1~2 天超快节奏且零改动旧高境测试基线，则采纳合流 `B1 + 方案 A`，但**必须无条件落地本文全部 `3×P0 + 4×P1` 修正**（尤其 `potTotalCap = 2.95`、`expTotalCap = 2.50` 与 `bestComp * cbrt(scale)`）。

### 5.2 连磋熟招 `SPAR_FAMILIARITY_EXP_MULT: 0.55 -> 0.70` 独立定量建议

- **结论：明确推荐温和回调至 `0.70`**（保持 `SPAR_FAMILIARITY_WINDOW_SEC = 180` 不变，推荐仅修改 `SPAR_FAMILIARITY_EXP_MULT = 0.70`，`SPAR_FAMILIARITY_SKILL_MULT` 保持 `0.60` 或同步 `0.70`）：
  1. **严守经济阶梯**：实算 `Lv 30..250` 全段，`60 场/时` 连磋在 `0.70` 下的每小时潜能严格占 `30 场/时` 同级决斗的 **`54.3% ~ 54.5%`**（`0.55` 为 `43.6%~43.8%`），与 `40 场/时` 换人手切（`~50.8%` 决斗）高度贴合，**绝不触发 `切磋 >= 决斗` 倒挂**；
  2. **体感修复精准且 0 包体增量**：20 场连磋均效由 `57.25%` 升至 `71.5%`，消除 `v1.1.0` 连磋全程卡死 `0.55×` 的负反馈；修改 `1` 个常量占 `0 B` 包体、仅需同步 `v105:L443` `1` 条断言（`v108:L591` 动态读取常量自动 PASS）；
  3. **明确否决「前 3 场免衰减」备选**：按 NPC 维护连磋计数会破坏 `0` 新增状态字段铁律并额外耗费 `~80~120 B` `code_gzip9`，违背奥卡姆剃刀。

---

## 六、`v1.1.2` 合流 Spec 准入前必改闭环清单（通过后即可转签 PASS）

1. **[P0-01 & P0-03] 统一 `clock.ts` 单真源与双闸**：删除 `#960` 独立的 `M_breadth` 与悬赏 `k_extra` 项，唯一消费 `B1` 的 `idlePotPct / activePotPct`；`expPerHour` 仅乘 `min(expCap, mf * mi)`（严禁放大经验与银两），`potPerHour` 乘 `min(potCap, mf * mi * (1 + idlePotPct / 100))`（方案 A 锁 `expCap=2.50, potCap=2.95`，绝对上限 `276,207/h < 285,616/h`；方案 B 锁 `expCap=2.56, potCap=3.45`）；`M_force` 明确锁死读取当前装配内功，严禁改取未装最高内功。
2. **[P0-02] 修正 `bounty.ts` 阶数与目标战力截断**：`tierLv = Math.max(10, expLv, bestComp * Math.cbrt(scale))`；同步将 `bounty.ts:L57` 与 `L226` 两处 `scaledEffLv` 上限统一扩至 `382`。
3. **[P1-01] 掌门防倒挂双模式对称**：将 `enemyRating >= 200 && playerRating > enemyRating` 的温和地板 `m_gm` 与 `ref` 同时作用于 `duel` 与 `spar`，确保 `spar < duel` 在 `Lv 240..255` 恒成立。
4. **[P1-02] 修复 `save.ts:L707` 老档升级假内伤**：`reconcileStateWithRegistry` 在 `syncPlayerDerivedCaps` 前对健康/增量血限执行 `applyFullHpGrowth`，并补 `v1.1.1` 多修旧档加载单测。
5. **[P1-03] 压实 `code_gzip9 <= +450 B` 合流预算**：基于去重方案重估并锁定 `v1.1.2` 包体增量上限，在 `v1.1.1` Wave 2 实测合流基线上校验 `< 184,320 B` 留足安全余量。
6. **[P1-04] 锁死 `runSkillHotLoopInPlace` 按级重算 + `+35%` 统一口径**：`catchup` 标志经 `prepareLevel()` 每级更新（严禁外提至外层 `while` 之外），统一 `+35%` 文案与公式，补全跨 `maxCatLv` 与跨 `Lv 19->20` 的四模式单步 vs 批量 PRNG 等价回归测试。
7. **[P2 收口]**：锁定 `IdleRateSnapshot.realmIndex ∈ [0, 49]` 整数；同步 `PureTextOverlaySheet` `computeFullFp` 第 5 参预览口径；明确 `activePotPct` 仅乘动态决斗潜能项；在 `Gate-M5E` 追加 `P5 @ Lv 255` 回归场景；明确拍板方案 A vs 方案 B 与连磋 `0.70` 并同步对应单测清单。
