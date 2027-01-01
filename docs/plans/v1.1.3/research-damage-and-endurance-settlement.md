# `wuxia-mud` `v1.1.3` 调研报告（轨道 A）：累计总伤害与拉扯受击历练结算及防刷建模

- **报告归属**：`v1.1.3` 调研轨道 A（累计总伤害 + 拉扯回合/承受攻击次数结算与防刷漏洞数值研究）
- **撰写角色**：`v113-combat-reward-res`（严格只读仓库，源码/YAML 零修改）
- **源码基线**：`v1.1.2` `main @ a0724cd`（`code_gzip9 = 183,966 B`，距 `< 184,320 B` 硬红线实余 `+354 B`；`anping-demo.bundle.json` SHA-256 绝对冻结）
- **关联总控**：[v113-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-control-ledger.md)（对应诉求 `REQ-113-01`、`REQ-113-02`、`REQ-113-04`、`REQ-113-05` 及红线 `GUARD-113-01..08`）
- **核验口径说明**：本文所有公式、数值对比、全矩阵单调性检验与 `code_gzip9` 字节测算，均基于 `main @ a0724cd` 真实源码、编译后世界包 `packages/content-schema/dist/wuxia-world.bundle.json` 及生产前端压缩包 `apps/mobile-web/dist-pwa/assets/index-DfpP0wik.js` 一手实测得出；所有既有结论与待确认项均已分层标注。

---

## 一、现网结算机制一手源码拆解（`main @ a0724cd`）

### 1.1 文件落点核实与关键前提纠偏

经一手查验引擎源码，先明确两项基础事实：

1. **类型定义真实文件路径**：战斗运行态 `ActiveCombatState` 与成长追踪器 `CombatGrowthTracker` 定义于 [state-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L61-L103)（引擎目录无 `types.ts`，`types.ts` 位于内容 Schema 包 `packages/content-schema/src/types.ts`）；结算逻辑位于 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L121-L497)；存档校验与 `WXM1` 编解码位于 [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L267-L322) 与 [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L485-L525)。前端 `apps/mobile-web/src/` 对 `growthTrack` 零直接读取，战斗结算完全封装在引擎内。
2. **明确结论（纠偏常见误解）**：现网 `computeCombatGrowthSettlement` **并不是**简单读取 `enemyMaxHp - enemyHp`——`ActiveCombatState.growthTrack`（`CombatGrowthTracker`）自 `v1.0.4` 起已设有累计字段 `directDamageDealt`，对手吸血（如 `李清漪` `芳华润脉` `45%` 吸血、`霜狼毒手` `血煞燃脉` `50%` 吸血）**不会倒扣** `directDamageDealt`。**但即便如此，现网实现仍存在 6 处确凿的一手源码缺陷，导致实战体感与「对手回血吃掉输出、长回合拉扯被彻底无视」几乎等价**。

### 1.2 现网 6 大真实结算缺陷（逐行一手定位）

| 缺陷编号 | 源码位置 | 现网真实行为 | 实战后果与漏洞风险 |
| :--- | :--- | :--- | :--- |
| **DEF-A1** | [combat.ts:L278-L281](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L278-L281) | 胜局（`duel_win` / `spar_win`）直接取 `expGain = modeWinExp`，**100% 忽略** `directDamageDealt`、`roundsFought` 与受击次数。 | 20 合顶着 `李清漪` `芳华润脉` 累计打出 `3,200` 伤害（`142%` 满血）险胜，与 3 合速杀同级无回血对手所获经验/潜能**完全相同**；16 合险胜 `白沉霜` 或 25 合苦战 `黑衣剑尊` 均获 `0` 拉扯加成。 |
| **DEF-A2** | [combat.ts:L239](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L239) | `sqrtDmg = Math.sqrt(Math.min(1, Math.max(0, t.directDamageDealt) / fullEnemyHp))` 在 `1.0× fullEnemyHp` 硬截断。 | 打吸血强敌累计输出超出 `100%` 血量（如 `2,700 / 2,250 = 120%`）后惜败时，超出 `1.0×` 的伤害被 `Math.min(1, ...)` **一刀切归零**，体感等同于被对手回血吃掉。 |
| **DEF-A3** | [combat.ts:L2187-L2189](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2187-L2189) | 回合末敌方毒发扣血 `c.enemyHp = Math.max(0, c.enemyHp - enemyPoison)` **未写入** `growthTrack`。 | 玩家通过 `赤煞蚀脉`（`28/合×3`）、`海雾刺脉`（`18/合×3`）、`迷烟障目`（`hits: 0`，纯毒 `24/合×3`）及寒毒神兵（`handu`）打出的真实扣血在结算中完全隐身；毒伤流未破防时本应入 `glancing`，现网被误判为 `0` 伤 `effort`。 |
| **DEF-A4** | [combat.ts:L1390-L1395](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1390-L1395) | 普攻/绝招直接命中累加的是理论伤害 `track.directDamageDealt += totalDamage`，未按实际扣血 `preEnemyHp - c.enemyHp` 截齐。 | 若对手剩 `10` 血被绝招打 `600` 伤斩杀，现网虚增 `590` 溢出伤害。若直接拿该字段放开 `> 1.0×` 伤害奖励，会立刻引入「对无回血怪靠最后一刀溢出白嫖超血量伤害加成」的 **P0 漏洞**。 |
| **DEF-A5** | [combat.ts:L250, L266, L1863, L1961](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L250-L266) | ① `roundFactor = Math.min(5, Math.max(1, t.roundsFought)) / 5` 在第 `5` 合即封顶饱和；② `penetrated` 与胜局公式**完全未引用** `roundFactor`；③ 敌方被定身跳过（`L1961`）和 0 段纯架势（`L1863`）也会令 `roundsFought += 1`。 | 越级周旋 10~25 合与 5 合完全无差别；且 `roundsFought` 混入了敌方定身罚站回合，不能单独作为承受高压攻防历练的可信口径。 |
| **DEF-A6** | [combat.ts:L556-L569](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L556-L569), [state-types.ts:L61-L69](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L61-L69) | 完全缺失**承受敌方攻击次数**追踪，且全仓尚无反伤机制（[combat.ts:L2405](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2405) 注明后续版本开放）；`recordPlayerSpecialSkills` 对 `consumes_turn: false, hits: 0` 免回合纯自增益也会令 `playerActions += 1`（`L1860`）。 | 无法区分「顶着白沉霜 5 段寒梅点星与黑衣剑尊 3 段连剑真刀真枪周旋 20 合」与「把对手定身罚站或原地吸气空转拖回合」。 |

### 1.3 两类真实痛点场景的现网结算一手实算

经核验 `wuxia-world.bundle.json` 全部 `59` 名 NPC 与 `49` 门武学，全仓具备敌方主动回血/吸血的 NPC 集中于花间阁（`梅婆婆` / `苏晚词` / `桑飞虹` / `李清漪`，装备 `芳华养气诀` 绝招 `芳华润脉` `lifesteal_pct: 0.45, cd: 4`）与霜狼坞（`霜狼毒手`，装备 `赤煞血爪` 绝招 `血煞燃脉` `lifesteal_pct: 0.50, self_hp_cost_pct: 0.08, cd: 3`）。现网 `v1.1.2` 在两类真实场景下的确切输出如下：

1. **越级挑战极强高手（破防极低/未破防，周旋 10~25 合）**：
   - `Lv 15`（`P = 15`）越级切磋 `周教头`（`E = 65.4, r = 4.36, full_hp = 680`）：
     - 未破防零伤（`effort`）：扛 `5` 合给 **`24` 经验 / `11` 潜能**；扛 `10` 合、扛 `15` 合、扛 `30` 合**依然全是 `24` 经验 / `11` 潜能**（多扛 `25` 合增益为 `0`）。
     - 未破防擦伤 `35` 血（`glancing`）：扛 `10` 合给 **`50` 经验 / `23` 潜能**，与 `5` 合完全相同。
     - 越级破防 `240/680` 血（`penetrated`）：扛 `15` 合给 **`203` 经验 / `91` 潜能**，与 `3` 合打出同伤害完全相同。
   - `P = 205` 越级切磋 `黑衣剑尊`（`E = 228.9, r = 1.12, full_hp = 3750`）苦战 `25` 合打掉 `2,600` 血惜败：现网仅按伤害比例结算 **`23,198` 经验 / `10,439` 潜能**，`25` 合承受 `~28` 次剑尊猛攻的历练折算为 `0`。
2. **长回合拉扯险胜掌门与回血强敌**：
   - 用户截图场景还原（`P = 212.5`，`exp = 96万` 切磋 `16` 合险胜 `白沉霜` `E = 210.3, full_hp = 2200`）：`v1.1.1` 现网截图为 `+20,376` 经验 / `+9,169` 潜能；`v1.1.2` 启用高段掌门防倒挂后为 **`+21,506` 经验 / `+9,678` 潜能**，无论 `4` 合秒杀还是 `16` 合苦战接下多轮 5 段 `寒梅点星`，数值完全一致。
   - `P = 209.5` 切磋 `20` 合苦战吸血 `李清漪`（`E = 209.5, full_hp = 2250`）：实战中 `李清漪` 每 `4~5` 合施放一次 `芳华润脉`（单次吸血约 `120~240` 血），`20` 合累计回血约 `~950` 血，玩家实际需打穿 **`3,200` 伤害（`142.2%` 满血）** 才分出胜负；现网仍只给 **`20,890` 经验 / `9,401` 潜能**，与打不回血的 `玄微真人`（同为 `E = 209.5`）毫无区别。

---

## 二、累计伤害与拉扯受击结算公式设计（含全链路防刷护栏）

### 2.1 累计总伤害 `totalDamageDealt` 记账口径与凹递减封顶

#### 1. 精确记账边界（单一记账助手 `addTrackedDamage`）

新增内部唯一记账入口（同时为未来版本的反伤机制预留统一落点）：

```ts
function addTrackedDamage(c: ActiveCombatState, actualDmg: number, isDirect: boolean): void {
  if (actualDmg <= 0) return;
  const t = ensureCombatGrowthTracker(c);
  t.totalDamageDealt = (t.totalDamageDealt ?? t.directDamageDealt) + actualDmg;
  if (isDirect) t.directDamageDealt += actualDmg;
}
```

各类伤害来源的纳入与排除边界严格锁死如下表：

| 伤害来源 | 源码落点 | 是否计入 `totalDamageDealt` | 是否计入 `directDamageDealt` | 精确截齐与防漏洞口径 |
| :--- | :--- | :---: | :---: | :--- |
| 玩家普攻 / 绝招直接命中 | [combat.ts:L1389-L1397](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1389-L1397) | **是** | **是** | 先录 `preHp = c.enemyHp`，结算内伤与扣血后取 **`actualDmg = Math.max(0, preHp - c.enemyHp)`**；彻底消除斩杀溢出伤害伪造超 `100%` 血量漏洞（非致命击中时 `actualDmg === totalDamage`，兼容既有逻辑）。 |
| 玩家攻击被敌招架余震 | [combat.ts:L1354-L1357](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1354-L1357) | **仅 `chipDamage > 1`** | **仅 `chipDamage > 1`** | 取 **`Math.min(Math.max(0, preHp - c.enemyHp), chipDamage - 1)`**；保留 `v105:L547` 防 `Lv 1` 保底 `1` 点刮伤白嫖 `glancing` 护栏，同时截齐溢出。 |
| 玩家施加毒伤 DOT 毒发 | [combat.ts:L2187-L2189](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2187-L2189) | **是** | 否 | 取 **`Math.min(c.enemyHp, enemyPoison)`** 调用 `addTrackedDamage(c, actualPoison, false)`；全仓敌方中毒来源均为玩家施毒（`赤煞蚀脉`/`海雾刺脉`/`迷烟障目`/`寒毒`神兵）。 |
| 未来版本反伤 / 借力打力 | 预留接口 | **是（未来接入）** | 否 | 统一走 `addTrackedDamage(c, actualReflectHpLost, false)`，自动受 `fullEnemyHp` 与 `2.0×` 硬顶约束。 |
| 敌方自残扣血 `self_hp_cost_pct` | [combat.ts:L1719-L1722](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1719-L1722) | **严格排除（0）** | **严格排除（0）** | 如 `霜狼毒手` `血煞燃脉`（每次自损 `8% ≈ 164` 血），严禁调用 `addTrackedDamage`，杜绝把敌方自残当玩家输出。 |
| 玩家溢出伤害（超敌当前气血） | 全部扣血点 | **严格排除（0）** | **严格排除（0）** | 恒满足：对任意无回血对手，整场累计 `totalDamageDealt <= enemyFullHp`（`dmgRatio <= 1.0`），绝不误触发超血量奖励。 |

> **关键防坑铁律（分母锁定 `enemyFullHp`）**：决斗中玩家造成内伤会持续压低 `c.enemyMaxHp`（如从 `2,250` 跌至 `800`）。计算伤害倍率的分母**必须严格锁定不可变的 `fullEnemyHp`（`c.enemyFullHp`）**，严禁使用战损后的 `c.enemyMaxHp`，否则每一场普通决斗都会虚假触发 `200%+` 超血量奖励。

#### 2. 累计伤害倍率与 `1.0× ~ 2.0×` $C^1$ 平滑凹封顶公式

结算时读取兼容总伤（自动兼容 `v1.1.2` 老档与既有单测夹具）：

$$\text{totalDmg} = \max\big(0,\ t.\text{directDamageDealt},\ t.\text{totalDamageDealt} \mathbin{??} 0\big), \qquad d = \frac{\text{totalDmg}}{\text{fullEnemyHp}}$$

- **`<= 1.0×` 区间**：
  - 破防 / 擦伤门槛均改用 `totalDmg`（使毒伤流未破防可合理进入 `glancing`，但 `penetrated` 仍硬守 `piercedHits >= 1` 物理破防红线）；
  - 非胜局基础伤害进度保持既有凹曲线 $\text{sqrtDmg} = \sqrt{\min(1,\ d)} \in [0, 1]$，与存量 `v104`/`v105`/`v108` 低伤曲线平滑衔接。
- **`> 1.0×` 区间（超血量击穿回血奖励 `overDmgBonus`）**：
  - 引入与敌我实力比 $r = E / P$ 联动的反虐菜门控：
    $$g_r(r) = \begin{cases} 0, & r < 0.7 \\ \dfrac{r - 0.7}{0.3}, & 0.7 \le r < 1.0 \\ 1.0, & r \ge 1.0 \end{cases}$$
  - 定义有效超额伤害占比（在 $d \in [1, 2]$ 严格凹递减、在 $d = 1$ 处导数为 $1$ 实现与线性段 $C^1$ 平滑衔接、在 $d = 2.0$ 处硬顶封口）：
    $$\text{overDmgFrac}(d) = \begin{cases} 0, & d \le 1 \\ \min\!\left(0.5,\ 1 - \dfrac{1}{d}\right), & d > 1 \end{cases}$$
  - 超血量奖励系数（最大硬顶 **`+25.0%`**，在 `2.0× fullEnemyHp` 完全封死）：
    $$\text{overDmgBonus} = 0.50 \cdot g_r(r) \cdot \text{overDmgFrac}(d) \in [0,\ 0.25]$$

| 累计伤害倍率 $d = \text{totalDmg} / \text{fullEnemyHp}$ | 对应实战典型情境 | $\text{overDmgFrac}(d)$ | 同级/越级（$r \ge 1$）`overDmgBonus` | 虐菜（$r < 0.7$）`overDmgBonus` |
| :---: | :--- | :---: | :---: | :---: |
| `<= 1.00×` | 全部无回血常规战局（含溢出截齐） | `0.000` | **`+0.0%`** | `0.0%` |
| `1.20×` | 吸血强敌回血 1~2 次（如惜败李清漪） | `0.167` | **`+8.3%`** | `0.0%` |
| `1.30×` | 决斗霜狼毒手（排除 8% 自损后净打穿回血） | `0.231` | **`+11.5%`** | `0.0%` |
| `1.42×` | 20 合苦战吸血李清漪（约 4 次芳华润脉） | `0.296` | **`+14.8%`** | `0.0%` |
| `1.60×` | 极长拉锯高回复苦战 | `0.375` | **`+18.8%`** | `0.0%` |
| `2.00×` | 打穿整整双倍血条（硬顶封口点） | `0.500` | **`+25.0%`（硬顶）** | `0.0%` |
| `5.00×` | 恶意养回血怪无限刷伤害 | `0.500` | **`+25.0%`（0 增量）** | `0.0%` |

> **数学优势说明**：相较于 $\sqrt{d - 1}$（在 $d = 1^+$ 处导数无穷大，轻微超标 `+3%` 就会跳涨 `17%` 满额奖励），$1 - 1/d$ 在 $d = 1$ 处斜率温和且严格凹递减，仅需一次除法，极度节省 `code_gzip9`。

### 2.2 回合拉扯与承受攻击历练 `enduranceFactor`（`enemyAttacksEndured`）

#### 1. 承受攻击次数精确计数点与免回合架势收口

1. **新增可选字段 `enemyAttacksEndured?: number`**（默认省略即 `0`）：
   - 仅在 [combat.ts:L1218](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1218) `resolveSingleStrikeCore` 中当 `!isP`（敌方实际发起攻击判定）时累加 `+1`；
   - 精确覆盖敌方普攻、1 段绝招及多段连击实际打出的每一击（无论结果是玩家被命中、招架卸力还是轻功闪避；若多段途中玩家已倒地则因 `runMultiHitLoop` 短路不会多计）；
   - **严格排除**：敌方被定身跳过回合（`c.enemyStunRounds > 0`）、敌方施放 `0` 段纯增益架势（`玉霜护体` / `太和护脉` / `霓裳轻身`）——绝不允许靠定身白打白嫖拉扯历练。
2. **收口免回合自增益 `playerActions` 虚增漏洞（[combat.ts:L1860](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1860)）**：
   - `executeActiveMoveInPlace` 在 `totalHits === 0` 时，仅当 `move.consumes_turn === true` 才计入 `playerActions += 1`（`usedSkills` 仍照常记录）；免回合纯增益架势（如 `归元固气` / `燕掠轻身`）不再单独增加 `playerActions`，彻底封死「只开免费 Buff + 原地吸气不攻击却伪造高 `playerActions`」以及「首合开免费 Buff 直接收手绕过 `playerActions === 0` 守卫」的微漏洞。

#### 2. 有效拉扯交互次数 `effEx` 与凹饱和公式

为彻底封死「原地吸气拖回合」、「反复逃跑失败拖回合」、「定身白打」与「前 3 合吃 5 段连击虚胀回合」四类空转套路，将有效拉扯交锋次数定义为三重耦合下界：

$$\text{effEx} = \min\!\Big(\ \underbrace{t.\text{enemyAttacksEndured} \mathbin{??} 0}_{\text{真实承受敌方出招次数}},\quad \underbrace{\lfloor 1.5 \cdot t.\text{playerActions} \rfloor}_{\text{玩家主动出招耦合（防纯吸气/逃跑空转）}},\quad \underbrace{\lfloor 1.25 \cdot t.\text{roundsFought} \rfloor}_{\text{回合时长耦合（合理褒奖多段连击又防单合虚胀）}}\ \Big)$$

> **老档与编码安全铁律**：`enemyAttacksEndured` 缺省（`undefined`）时**必须严格按 `0` 处理**，绝不可回退取 `roundsFought`；否则「定身白打 15 合（`enemyAttacksEndured = 0` 在 `WXM1` 中省略）后读档」会被错误还原成 `15` 次受击。

在 `effEx` 之上构造「`<= 6` 零膨胀起跳 + 有理双曲凹饱和 + 实力比双段门控」：

1. **超基准拉扯量与凹饱和度（`effEx <= 6` 为常规快战给 `0`；`effEx = 30` 触硬顶 `1.0`）**：
   $$u = \text{clampInt}(\text{effEx} - 6,\ 0,\ 24), \qquad s_{\text{end}}(u) = \frac{1.5\, u}{u + 12} \in [0,\ 1.0]$$
   - `effEx <= 6`（常规 3~6 合快战）：$u = 0 \implies s_{\text{end}} = 0.000$（常规短战零膨胀，完全不扰动 `v104`/`v105`/`v108`/`v112` 短战与悬赏经济基线）；
   - `effEx = 10`（越级扛 10 合）：$u = 4 \implies s_{\text{end}} = 0.375$；
   - `effEx = 15`（越级周旋 15 合）：$u = 9 \implies s_{\text{end}} = 0.643$；
   - `effEx = 20`（16 合险胜白沉霜含多段连击）：$u = 14 \implies s_{\text{end}} = 0.808$；
   - `effEx = 24`（20 合苦战李清漪）：$u = 18 \implies s_{\text{end}} = 0.900$；
   - `effEx = 28`（25 合苦战黑衣剑尊）：$u = 22 \implies s_{\text{end}} = 0.971$；
   - `effEx >= 30`（30~200 合拖战）：$u = 24 \implies s_{\text{end}} = 1.000$（**彻底封顶，第 31~200 合增量为 0**）。
2. **敌我实力比门控与越级加权 `endRScale(r)`**：
   $$e_r(r) = \begin{cases} 0, & r < 0.7 \\ \dfrac{r - 0.7}{0.3}, & 0.7 \le r < 1.0 \\ \min\!\big(1.5,\ 1 + 0.5(r - 1)\big), & r \ge 1.0 \end{cases}$$
   - 碾压低级弱敌（$r < 0.7$，如满级拖强盗 30 合、高修养低级回血怪）：$e_r(r) = 0$，**拉扯加成为严格 `0`**；
   - 同级苦战（$r = 1.0$）：$e_r = 1.0$；
   - 越级抗衡绝顶高手（$r \ge 2.0$，如 `Lv 15` 顶住 `周教头` 10~15 合）：$e_r = 1.5$，越级拉扯体悟显著增强。
3. **统一拉扯历练因子**：
   $$\text{enduranceFactor} = s_{\text{end}}(u) \cdot e_r(r) \in [0,\ 1.5]$$

### 2.3 胜/败统一结算链、单调性证明与反套利定理

基于奥卡姆剃刀原则，统一使用极简双系数（胜局系数 `0.20`，非胜局系数 `0.55`）并入 [combat.ts:L231-L310](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L231-L310) 闭式结算链（`0` RNG 消耗）：

```ts
// 1) 胜局联合加权（严格硬顶 +45%，即最高 1.45x 基础胜局经验）
const winBonus = Math.min(0.45, overDmgBonus + 0.2 * enduranceFactor);
const effectiveWinExp = Math.round(modeWinExp * (1 + winBonus));

// 2) 非胜局封顶链：penCap 严格锁死在 base modeWinExp 之下（最高 0.92 * modeWinExp 且 <= modeWinExp - 1）
const capTier = (prev: number, mult: number, base = effectiveWinExp): number =>
  prev > 0 ? Math.min(prev, Math.max(1, Math.floor(base * mult))) : 0;
const penCap = capTier(Math.max(0, modeWinExp - 1), Math.min(0.92, penM * (1 + winBonus)), modeWinExp);
const glanceCap = capTier(penCap, glM);
const effCap = capTier(glanceCap, effM);

// 3) 非胜局三档（保留 Lv1 1合送死 <= 6 与 0 行动/1合逃跑 tier='none' 全部红线）
const lossEndMult = 1 + 0.55 * enduranceFactor;
// effort:     rawEff    *= lossEndMult                 (再经 Lv1 <= 6 与 [1, effCap] 钳制)
// glancing:   glanceVal *= (lossEndMult + overDmgBonus) (钳制于 [effVal, glanceCap])
// penetrated: penVal    *= (lossEndMult + overDmgBonus) (钳制于 [glanceVal, penCap])
```

- **潜能与熟招继承不变**：`SPAR_FAMILIARITY_EXP_MULT = 0.70` 仍在 `expGain` 确定后统一乘算；`potGain` 仍在熟招衰减后按既有规则（`duel_win`: `max(pot_reward, round(expGain * 0.65 * activePotMult))`，其余 `round(expGain * 0.45 * activePotMult)`）计算，因此潜能自动同步享有累计伤害与拉扯受击历练，且完全守住 `v108` 全部潜能比例断言与 `v112` 防放大弱怪静态保底规则。
- **与轨道 B（战斗武功进度）的清洁接口建议**：轨道 A 可在 `CombatGrowthSettlement`（或函数内部局部变量）向轨道 B 提供归一化战斗强度系数 `combatIntensity = 1 + winBonus`（范围 `[1.00, 1.45]`，快战或虐菜为 `1.00`）与 `enduranceFactor`（范围 `[0, 1.5]`）。**强烈建议 Spec 冻结时明确约定：轨道 B 若联动累计伤害与拉扯，应采用温和乘区（如 `1 + 0.5 * winBonus`，上限 `+22.5%`）且仍受 `rSk >= 0.5` 与单战最多升 `1` 级硬锁，严禁与轨道 A 双重叠加造成高阶熟练度失控。**

#### 三大核心数学不变量证明（已通过 7,128 组全矩阵 + 975 步连续回合压测验证）

1. **全矩阵严格单调链不变量**：
   由 `penCap <= modeWinExp - 1`、`glanceCap <= penCap`、`effCap <= glanceCap` 与 `clampInt` 下界传导，对任意 $(P, E, d, \text{effEx}, \text{mode})$ 恒成立：
   $$0 \le \text{effort} \le \text{glancing} \le \text{penetrated} \le \text{penCap} < \text{modeWinExp} \le \text{effectiveWinExp}$$
   **彻底杜绝「故意在 1% 血放水输掉 30 合反超快速赢局」的任何套利可能**（哪怕是 200 合打穿 `500%` 血量的平局/惜败，也严格低于同对手快速获胜的基础 `modeWinExp`）。
2. **切磋恒低于决斗不变量**：
   同场战况下 `spar` 与 `duel` 共享完全相同的 `winBonus`，且由 `v1.1.2` 对称地板恒保 `sparBaseWinExp < duelWinExp`（当 `duelWinExp >= 2`），故恒保 `sparWinExp < duelWinExp` 且 `sparWinPot < duelWinPot`。
3. **单位回合收益严格递减反拖回合定理**：
   在 $N \ge 6$ 的任意拉扯起点上，$s_{\text{end}}(u)$ 在 $u = 0$ 处的最大右导数为 $s'_{\text{end}}(0) = 1.5/12 = 0.125$；即便在最极端越级（$e_r = 1.5$）且对手每合 1.25 次耦合增长下，非胜局边际斜率 $0.55 \times 1.5 \times 0.125 \times 1.25 = 0.1289 < 1/6 = 0.1667$，胜局边际斜率 $0.20 \times 1.5 \times 0.125 \times 1.25 = 0.0469 \ll 0.1667$。故对**所有 $N \in [6, 200]$**，单位回合收益 $\text{expGain}(N) / N$ **严格单调递减**（下文第四节实测 `rate_increases = 0`）——**拖回合或养回血怪永远比正常打完重开（甚至吃 `0.70×` 招路渐熟重开）效率低数倍**。

### 2.4 参数档位对比：方案 A（推荐均衡档） vs 方案 B（保守克制档）

| 参数 / 关键战局表现 | `v1.1.2` 现网 | **方案 A（推荐均衡档）** | 方案 B（保守克制档） |
| :--- | :---: | :---: | :---: |
| 参数组 `(c_overDmg, c_endWin, c_endLoss, winCap)` | `(0, 0, 0, 0)` | **`(0.50, 0.20, 0.55, 0.45)`** | `(0.40, 0.15, 0.45, 0.35)` |
| 越级打周教头未破防扛 10 合（`Lv 15`, 零伤） | `24` 经验 / `11` 潜能 | **`32` (+33.3%) / `14`** | `30` (+25.0%) / `14` |
| 越级破防周教头 15 合（`Lv 15`, 伤 `240/680`） | `203` 经验 / `91` 潜能 | **`311` (+53.2%) / `140`** | `261` (+28.6%) / `117` |
| 16 合险胜白沉霜（截图 `P=212.5`） | `21,506` / `9,678` | **`24,858` (+15.6%) / `11,186`** | `24,020` (+11.7%) / `10,809` |
| 20 合苦战吸血李清漪·胜（`142%` 血） | `20,890` / `9,401` | **`27,751` (+32.8%) / `12,488`** | `26,191` (+25.4%) / `11,786` |
| 25 合苦战黑衣剑尊·决斗胜（`P=205`） | `51,902` / `33,736` | **`62,565` (+20.5%) / `40,667`** | `59,900` (+15.4%) / `38,935` |
| 恶意养李清漪 500% 血·80 合胜（`EXP/合`） | `20,890` (`261.1/合`) | **`30,291` (+45.0%硬顶, `378.6/合`)** | `28,202` (+35.0%硬顶, `352.5/合`) |
| 综合评判 | 回血与拉扯完全归零 | **直观有感且全段严格反套利（推荐）** | 越级 10 合仅 `+6` 经验，体感偏弱 |

### 2.5 8 大对抗漏洞红队压测闭环表

| 漏洞编号 | 恶意刷分攻击手法 | 触发护栏机制 | 实测结果 | 判定 |
| :--- | :--- | :--- | :--- | :---: |
| **ATK-01** | 同级故意换木剑养 `李清漪` 吸血打 `500%` 血量拖 `80` 合 | `overDmgFrac` 在 `2.0×` 硬封口 + `u` 在 `effEx=30` 硬封口 + `winBonus <= 0.45` | 80 合 `30,291`（`378.6/合`）仅为 10 合正常胜局（`2,442/合`）效率的 **`15.5%`** | **SEALED** |
| **ATK-02** | 高修（`P=240`）脱装去养低级回血怪 `梅婆婆`（`E=90`）打 `500%` 血量 | `playerRating` 反脱装底线锁定 `P>=240` + `r = 0.38 < 0.7` 使 `g_r = e_r = 0` | `327 -> 327 (+0.0%)`，零超伤加成、零拉扯加成 | **SEALED** |
| **ATK-03** | 满级（`P=250`）虐低级 `黑风悍匪`（`E=39.1`）故意拖 `30~200` 合 | `r = 0.16 < 0.7` 严格归零 | `53 -> 53 (+0.0%)`、潜能 `200 -> 200`，零加成 | **SEALED** |
| **ATK-04** | 越级打 `周教头` 打 `1` 拳后连续 `COMBAT_INHALE` 原地吸气空转 `29` 合 | `inhale` 不涨 `playerActions` + `effEx <= floor(1.5 * 1) = 1 <= 6` | `24 -> 24 (+0.0%)`；若选 `收手` 还触发 `pa < 2 -> tier='none'`（`0` 经验） | **SEALED** |
| **ATK-05** | 越级每合只开免回合自增益架势 + 吸气刷 `playerActions` | `totalHits === 0 && !consumes_turn` 不涨 `playerActions` | `playerActions = 0`，既拿不到拉扯加成，首合收手也严格 `0` 经验 | **SEALED** |
| **ATK-06** | 靠多门定身招把对手控住 `15` 合无伤白打刷拉扯 | 敌定身跳过不涨 `enemyAttacksEndured`，`effEx = 0` | `21,100 -> 21,100 (+0.0%)`，零拉扯加成 | **SEALED** |
| **ATK-07** | 对无回血对手残血 `10` HP 时放 `600` 伤大招刷溢出超 `100%` 伤害 | 全部扣血按 `preEnemyHp - c.enemyHp` 实际扣血记账 | 对无回血怪恒有 `totalDamageDealt <= enemyFullHp`，`overDmgBonus === 0` | **SEALED** |
| **ATK-08** | 蹭 `霜狼毒手` `血煞燃脉`（`self_hp_cost_pct: 0.08`）自损当玩家伤害 | `applyActiveMoveUpfrontCosts` 不调 `addTrackedDamage` | 敌自损 `164/次` 严格记 `0`，仅玩家实打出的扣血计入 `totalDamageDealt` | **SEALED** |

---

## 三、序列化兼容性与 `code_gzip9` 包体精算及瘦身方案

### 3.1 `SaveEnvelope v1` / `WXM1` 向后兼容设计（`0` 破坏）

1. **`state-types.ts`（[state-types.ts:L61-L69](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L61-L69)）**：仅新增 2 个**可选字段**，保持 `CURRENT_SAVE_SCHEMA_VERSION = 1` 不升版：
   ```ts
   export interface CombatGrowthTracker {
     playerActions: number;
     roundsFought: number;
     directHitsLanded: number;
     piercedHits: number;
     directDamageDealt: number;
     internalInjuryDealt: number;
     usedSkills: Record<string, number>;
     totalDamageDealt?: number;
     enemyAttacksEndured?: number;
   }
   ```
   - `createEmptyCombatGrowthTracker()` **不写入**这两个键（保持初始省略），与既有 `v1.1.2` 对象字面量完全同构。
2. **`save.ts` 校验（[save.ts:L314-L321](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L314-L321)）**：
   - 在 `isValidActiveCombat` 的 `growthTrack` 校验块内增加：
     `isOpt(gt['totalDamageDealt'], isNonNegNum) && isOpt(gt['enemyAttacksEndured'], isNonNegInt)`
   - **老档兼容性**：任意 `v1.0.4 ~ v1.1.2` 战中 `SaveEnvelope v1` 或 `WXM1` 存档缺省该两字段时均通过 `isOpt`；继续战斗时 `addTrackedDamage` 按 `(t.totalDamageDealt ?? t.directDamageDealt) + actualDmg` 无缝承接历史直伤；若战中档有非法负值/NaN/浮点受击次数则被严格拒载。
3. **`save.ts` `WXM1` 省略 `0` 编码（[save.ts:L502-L512](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L502-L512)）**：
   - 在 `encodeSaveCode` 的 `if (compactState.activeCombat)` 块内，对 `ac.growthTrack` 浅拷贝后删除值为 `0`（falsy）的 `totalDamageDealt` 与 `enemyAttacksEndured`；确保非战斗态 `WXM1` **严格 `0 B` 增量**，战中态默认 `0` 不占剪贴板字符数（稳守 `<= 3,000` 字上限）。

### 3.2 `code_gzip9` 一手实测拆解（锚定 `v1.1.2` `183,966 B`，仅余 `+354 B`）

为避免凭空拍脑袋估错包体，本调研直接在生产压缩包 `apps/mobile-web/dist-pwa/assets/index-DfpP0wik.js`（真实 460 KB Rollup/esbuild 产物 + `gzip level 9` LZ77 词典）上执行内存级等价替换实测：

| 变更子项 | 涉及文件 | 实测 `code_gzip9` Delta | 说明 |
| :--- | :--- | ---: | :--- |
| 1. 累计伤害 + 拉扯受击闭式结算核心（奥卡姆统一版） | `packages/engine/src/combat.ts` | **`+215 B`** | 含 `totalDmg`、`overDmgBonus`、`effEx`、`enduranceFactor`、双封顶与统一 `lossEndMult` |
| 2. 实际扣血截齐 + 毒伤记账 + `enemyAttacksEndured` + 免回合架势收口 | `packages/engine/src/combat.ts` | **`+92 B`** | 含 `addTrackedDamage` 助手、`preEnemyHp - c.enemyHp`、回合末毒发与 `!isP` 入招计数 |
| 3. `isValidActiveCombat` 可选校验 + `encodeSaveCode` 省略 `0` 编码 | `packages/engine/src/save.ts` | **`+64 B`** | 校验 `+22 B`，`WXM1` 省略 `0` `+42 B`（若复用共享 `pruneFalsy` 助手可再压 `~-10 B`） |
| **轨道 A 原始总增量（未瘦身前）** | `combat.ts` + `save.ts` | **`+371 B`** | **重要预警**：原始增量已略超 `+354 B` 绝对余量，因此**等价代码瘦身必须作为 Wave 1 硬条款同步合入** |
| 可选 P2 战报短标（如 `苦战历练` / `破疗苦战`） | `packages/engine/src/combat.ts` | 约 `+30~40 B`（待核） | 建议仅在轨道 A+B 联合瘦身后余量 `>= +240 B` 时启用，否则保持零新增文案 |

### 3.3 实测验证的纯等价瘦身点清单（全部 0 行为变更、0 文案变更、0 PRNG 漂移）

经在 `dist-pwa` 真实产物上逐项验证（排除了实测反向增胖的伪瘦身如 `regex replaceAll (+22 B)` 与 `failRead (+8 B)`，也排除了已被 tree-shake 的 `parser.ts`），现列出 **11 项安全、立即可落地、已逐字节实测的纯等价瘦身点**（全部位于 Wave 1 引擎写边界 `packages/engine/src/`）：

| 编号 | 文件与精确行号 | 纯等价瘦身改造点 | 行为等价证明 | 实测 `gz9` 收益 |
| :--- | :--- | :--- | :--- | ---: |
| **SLIM-01** | [auto.ts:L405-L407](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L405-L407)<br/>[combat.ts:L1185-L1190](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1185-L1190) | 导出 `combat.ts` 已有纯函数 `computeActualSelfHpCost`，让 `auto.ts` `hpAfterSelfCost` 直接调用 `p.hp - computeActualSelfHpCost(p.hp, d.fullHp, move.self_hp_cost_pct) - poisonDmg` | 两处公式 100% 同构（`floor(fullHp * pct)` 钳至 `min(max(0, hp-1), hpCost)`） | **`-27 B`** |
| **SLIM-02** | [combat.ts:L1863, L1896, L1911, L1961, L2008](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1955-L2012) | 将散落在 `handleEnemyTurnInPlace` 及被其独占调用的 `executeActiveMoveInPlace(!isP)` 5 处的 `ensureCombatGrowthTracker(c).roundsFought += 1` 上提合并为 `handleEnemyTurnInPlace` 守卫后的单行 | 全仓仅 `handleEnemyTurnInPlace` 调 `executeActiveMoveInPlace('enemy')`，且内部无任何分支提前读 `roundsFought` | **`-24 B`** |
| **SLIM-03** | [combat.ts:L1195-L1206](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1195-L1206) | `joinBeatSpansWithNewlines` 由手写 `for` 循环改写为 `beats.flatMap((b, i) => (i ? [{ kind: 'plain', text: '\n' }, ...b.spans] : b.spans))` | `beats` 为致密 `CombatBeat[]`，输出完全一致 | **`-20 B`** |
| **SLIM-04** | [save.ts:L77, L186, L333, L586](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L170-L188) | 移除 `Number.isInteger(v)` 与 `Number.isFinite(v)` 前多余的 `typeof v === 'number' &&`（4 处，另 `isFiniteNumber = Number.isFinite`） | ES2022 标准：`Number.isInteger` / `Number.isFinite` 对任意非 `number` 值恒返 `false`（不隐式强转） | **`-16 B`** |
| **SLIM-05** | [combat.ts:L1664-L1677](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1664-L1677) | `runMultiHitLoop` 中敌我两套相似的 `第N击命中/招架/闪避` 模板字符串抽提公共前缀 `第${h+1}击${isPlayer ? '被' : ''}` | 逐字符输出与原版 100% 相同（含空格与标点） | **`-11 B`** |
| **SLIM-06** | [combat.ts:L1355, L1360, L1391, L1419](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1355-L1420) | 4 处 `Math.max(0, Math.min(maxHp, hp - dmg))` 复用已导入的 `clampInt(hp - dmg, 0, maxHp)` | `hp/maxHp/dmg` 均为有限整数，`clampInt` 严格等价 | **`-10 B`** |
| **SLIM-07** | [save.ts:L502-L516](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L502-L516) | `encodeSaveCode` 中两处静态字段名数组改为 `'...'.split(' ')`（与 `save.ts:L200` `hasKeys` 风格一致，复用 LZ77 词典） | 运行结果 100% 相同 | **`-8 B`** |
| **SLIM-08** | [combat.ts:L133-L138](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L133-L138) | `ensureCombatGrowthTracker(c)` 改写为 `return (c.growthTrack ??= createEmptyCombatGrowthTracker());` | 逻辑赋值运算符与 `if (!c.growthTrack)` 等价 | **`-6 B`** |
| **SLIM-09** | [combat.ts:L589-L619](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L589-L619) | `summarizeCombatStatuses` 删除冗余布尔局部 `phantomDodge`，返回 `phantomDodge: phantomEvaBonus > 0` | `L601` 仅在 `phantom_dodge` 时执行 `phantomEvaBonus += Math.max(30, st.delta) >= 30`，恒等价 | **`-6 B`** |
| **SLIM-10** | [combat.ts:L2222-L2231](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2222-L2231) | `tickCooldowns` 改写为 `for (const k in cds) if (k !== skip && cds[k]! > 0) cds[k]! -= 1;` | `cds` 为纯 JSON 数值记录对象，行为等价 | **`-5 B`** |
| **SLIM-11** | [combat.ts:L899-L915, L1729-L1747](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1729-L1747) | 3 处定身键拼装（`applyMoveStatusesAndStuns` / `tickStunImmunity` / `consumeStunSkip`）统一经 `const stunKey = (isP: boolean, s: string) => (isP ? 'player' : 'enemy') + s` 生成 | 键名逐字符一致，`--c[sk]` 递减顺序不变 | **`-3 B`** |
| **累计实测瘦身合计** | `combat.ts` + `auto.ts` + `save.ts` | **11 项组合实测（含 LZ77 交叉效应）** | **全项 0 行为变更** | **`-121 B`** |

> **联合控包研判（明确结论 + 待验证提醒）**：
> - 仅靠 `combat.ts / auto.ts / save.ts` 这 11 项瘦身（`-121 B`），轨道 A 净增量由 `+371 B` 降至 **`+250 B`**（叠加基线 `183,966 B` 后约 `184,216 B < 184,320 B`）。
> - 但计入轨道 B（武功进度重塑，若原地改写 `combat.ts:L346-L360` 预计再增 `+40 ~ +120 B`）以及 PM 目标红线 **`<= 184,120 B`**（保留 `>= +200 B` 安全垫），Wave 1 **必须**把两轨叠加后的总瘦身目标定在 **`>= -250 B`**——除上述 `-121 B` 外，建议 Wave 1 实施前在 `packages/engine/src/{queries,effects,engine,cultivation}.ts`（合占引擎体量 > 60%）再补充核验 `~-130 ~ -180 B` 纯等价瘦身（**待核**：需在合并轨道 A+B 真实 TS 代码后以 `pnpm run build:pwa && pnpm run check:pwa-artifacts -- --all` 一手实测为准）。

---

## 四、Python 多场景对比仿真（8 类必测战局 + 延伸对抗组 + 7,128 组合全矩阵）

> 仿真脚本首先与 `v1.1.2`（`main @ a0724cd`）`v104`/`v105` 全部 10 组基准断言完成 **100% 比特级对拍通过**（`4 / 41 / 69 / 76 / 8 / 530 / 2760 / 1518 / 2 / 1`），随后按推荐**方案 A**（`c_overDmg = 0.50, c_endWin = 0.20, c_endLoss = 0.55, winBonusCap = 0.45`）执行仿真。

### 4.1 8 类必测战局 + 专项对抗组精确前后对比表

| 编号 | 战局场景（真实 NPC 与参数口径） | 实力比 $r$ | 伤害比 $d$ | 有效拉扯 `effEx` | 结算档位（前→后） | 经验（前→后 / 变化） | 潜能（前→后 / 变化） | 效率 `EXP/合`（前→后） |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **S1** | **新号打恶徒**：`Lv 10` vs `疤面恶徒`（`E=10.6, hp=90`），3 合决斗胜 | `1.06` | `1.00×` | `3` | `duel_win → duel_win` | `171 → 171` (**+0.0%**) | `111 → 111` (+0) | `57.0 → 57.0` |
| **S2a** | **越级打周教头未破防扛 10 合（零伤）**：`Lv 15` vs `周教头`（`E=65.4, hp=680`），10 合切磋败 | `4.36` | `0.00×` | `10` | `effort → effort` | `24 → 32` (**+33.3%**) | `11 → 14` (+3) | `2.4 → 3.2` |
| **S2b** | **越级打周教头未破防扛 10 合（擦伤 35）**：`Lv 15` vs `周教头`，10 合切磋败 | `4.36` | `0.05×` | `10` | `glancing → glancing` | `50 → 66` (**+32.0%**) | `23 → 30` (+7) | `5.0 → 6.6` |
| **S3** | **越级破防周教头 15 合**：`Lv 15` vs `周教头`，15 合伤 `240/680`（3 次破防）切磋败 | `4.36` | `0.35×` | `15` | `penetrated → penetrated` | `203 → 311` (**+53.2%**) | `91 → 140` (+49) | `13.5 → 20.7` |
| **S4** | **16 合险胜白沉霜（用户截图还原）**：`P=212.5`（96 万经）vs `白沉霜`（`E=210.3, hp=2200`），16 合受击 24 次切磋胜 | `0.99` | `1.00×` | `20` | `spar_win → spar_win` | `21,506 → 24,858` (**+15.6%**) | `9,678 → 11,186` (+1,508) | `1,344.1 → 1,553.6` |
| **S5a** | **20 合苦战吸血李清漪（胜）**：`P=209.5` vs `李清漪`（`E=209.5, hp=2250`），20 合累计总伤 `3,200`（`142%`）切磋胜 | `1.00` | `1.42×` | `24` | `spar_win → spar_win` | `20,890 → 27,751` (**+32.8%**) | `9,401 → 12,488` (+3,087) | `1,044.5 → 1,387.5` |
| **S5b** | **20 合苦战吸血李清漪（惜败）**：`P=209.5` vs `李清漪`，20 合累计总伤 `2,700`（`120%`）切磋败 | `1.00` | `1.20×` | `24` | `penetrated → penetrated` | `17,756 → 19,218` (**+8.2%**) | `7,990 → 8,648` (+658) | `887.8 → 960.9` |
| **S5c** | **18 合决斗霜狼毒手（排除自损）**：`P=197` vs `霜狼毒手`（`E=197, hp=2050`），总伤 `2,650`（`129%`，剔除 8% 自损）决斗胜 | `1.00` | `1.29×` | `18` | `duel_win → duel_win` | `32,557 → 41,126` (**+26.3%**) | `21,162 → 26,732` (+5,570) | `1,808.7 → 2,284.8` |
| **S6a** | **25 合苦战黑衣剑尊（越级胜）**：`P=205` vs `黑衣剑尊`（`E=228.9, hp=3750`），25 合受击 28 次决斗胜 | `1.12` | `1.00×` | `28` | `duel_win → duel_win` | `51,902 → 62,565` (**+20.5%**) | `33,736 → 40,667` (+6,931) | `2,076.1 → 2,502.6` |
| **S6b** | **25 合苦战黑衣剑尊（越级败）**：`P=205` vs `黑衣剑尊`，25 合伤 `2,600/3,750` 切磋败 | `1.12` | `0.69×` | `28` | `penetrated → penetrated` | `23,198 → 26,262` (**+13.2%**) | `10,439 → 11,818` (+1,379) | `927.9 → 1,050.5` |
| **S7** | **满级虐低级强盗拖 30 合**：`P=250` vs `黑风悍匪`（`E=39.1, hp=320`），故意拖 30 合决斗胜 | `0.16` | `1.00×` | `30` | `duel_win → duel_win` | `53 → 53` (**+0.0%**) | `200 → 200` (+0) | `1.8 → 1.8` |
| **S8a** | **恶意养回血怪打 500% 血·80 合胜**：`P=209.5` vs `李清漪`，故意轻打 80 合打 `11,250` 伤切磋胜 | `1.00` | `5.00×` | `90` | `spar_win → spar_win` | `20,890 → 30,291` (**+45.0%硬顶**) | `9,401 → 13,631` (+4,230) | `261.1 → 378.6`（仅为快胜 `15.5%`） |
| **S8b** | **恶意养回血怪打 500% 血·200 合平局**：`P=209.5` vs `李清漪`，200 合打 `11,250` 伤平局 | `1.00` | `5.00×` | `210` | `penetrated → penetrated` | `17,756 → 19,218` (**+8.2%**) | `7,990 → 8,648` (+658) | `88.8 → 96.1`（恒 `< 20,890` 胜局） |
| **S8c** | **高修养低级回血怪 500%**：`P=240` vs `梅婆婆`（`E=90, hp=680`），55 合打 `3,400` 伤切磋胜 | `0.38` | `5.00×` | `55` | `spar_win → spar_win` | `327 → 327` (**+0.0%**) | `147 → 147` (+0) | `5.9 → 5.9` |
| **E1** | **毒伤流未破防补盲**：`Lv 20` vs `周教头`，10 合普攻 0 伤 + `迷烟障目` 毒伤 `72` 切磋败 | `3.27` | `0.11×` | `10` | **`effort → glancing`** | `39 → 107` (**+174.4%**) | `18 → 48` (+30) | `3.9 → 10.7` |
| **E2** | **原地吸气空转拖 30 合**：`Lv 15` vs `周教头`，打 1 拳 + 连续吸气 29 合切磋败 | `4.36` | `0.00×` | `1` | `effort → effort` | `24 → 24` (**+0.0%**) | `11 → 11` (+0) | `0.8 → 0.8` |
| **E3** | **敌全定身白打 15 合**：`P=210` vs `白沉霜`，`enemyAttacksEndured = 0`，15 合切磋胜 | `1.00` | `1.00×` | `0` | `spar_win → spar_win` | `21,100 → 21,100` (**+0.0%**) | `9,495 → 9,495` (+0) | `1,406.7 → 1,406.7` |

### 4.2 `N = 6 .. 200` 连续回合反拖延效率验证 & `7,128` 组合全矩阵检验

1. **单位回合收益（`EXP/合`）严格递减验证**（覆盖 `N = 6, 7, ..., 200` 全部 `195 × 5 = 975` 步）：

| 连续拉扯曲线 | `N = 6` (`EXP/合`) | `N = 15` (`EXP/合`) | `N = 20` (`EXP/合`) | `N = 30` (`EXP/合`) | `N = 80` (`EXP/合`) | `N = 200` (`EXP/合`) | 效率反涨步数 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| `Lv 15` vs `周教头`（`effort` 1-hit） | `4.00` | `2.47` | `2.00` | `1.47` | `0.55` | `0.22` | **`0`** |
| `Lv 15` vs `周教头`（`penetrated` 1-hit） | `28.33` | `20.73` | `18.10` | `14.63` | `5.49` | `2.19` | **`0`** |
| `P=212.5` vs `白沉霜`（`spar_win` 1.5-hit） | `3,664.17` | `1,641.27` | `1,266.10` | `855.20` | `320.70` | `128.28` | **`0`** |
| `P=209.5` vs `李清漪`（`spar_win` 每合回血+4%） | `3,562.00` | `1,785.73` | `1,420.00` | `1,006.13` | `378.64` | `151.46` | **`0`** |
| `P=205` vs `黑衣剑尊`（`duel_win` 1.15-hit） | `8,861.67` | `3,985.60` | `3,078.15` | `2,096.30` | `786.11` | `314.44` | **`0`** |

2. **全矩阵单调性与硬顶校验**：在 $P \in \{1, 8, 15, 28, 40, 60, 100, 150, 200, 240, 255\} \times E \in \{5, 8, 15, 31, 60, 100, 150, 200, 235\} \times \{\text{无静奖}, \text{有静奖}, \text{悬赏}\} \times \{\text{spar}, \text{duel}\} \times \{5, 12, 25, 80\text{合}\} \times \{100\%, 150\%, 500\%\text{血}\}$ 共 **`7,128`** 组测试点上：
   - 经验单调链 `0 <= effort <= glancing <= pen2 <= pen10 <= penOver < winQuick <= winLong`：**`0` 违规**；
   - 潜能单调链与跨模式 `sparWin < duelWin`（经验与潜能双项）：**`0` 违规**；
   - 封顶一致性（`80 合 / 500%` 与 `30 合 / 200%` 完全相等）：**`0` 违规**。

---

## 五、全仓既有单测与平衡门禁影响清单

### 5.1 既有测试影响逐文件核查（覆盖 `packages/engine/tests/**` 与 `apps/mobile-web/tests/**`）

| 测试文件 | 精确受影响行号 | 影响原因与精确变化 | 建议处理方式 |
| :--- | :--- | :--- | :--- |
| [v104-combat-growth-and-skill-clarity.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L284-L313) | `L289` / `L311-L312` / `L430`（**仅此 1 文件 3 处断言**） | 夹具 `peerTrack` 硬编码 `directDamageDealt: 700` 大于 `周教头` 满血 `680`（`1.029×`），触发 `+1.43%` 超血量奖励致 `2760 -> 2799`、`1518 -> 1540`；而其余 `S1a/S1b/S2/S3(76)/S4(8)/S5(530)/S7/S8a/S8b/S8c(8)` 与全部 E2E（含 `L561` 疤面恶徒 `76/49`）均 **0 变化**。 | 推荐二选一（由 PM 在 Spec 冻结）：① 将无回血 `peerTrack.directDamageDealt` 由近似值 `700` 校准为真实无溢出满血 `680`，则 `L311/L312/L430` 原断言 `2760/1518` **零改动通过**；② 保留 `700` 并显式同步断言至 `2799/1540` 顺带覆盖超血量分支。 |
| [v105-exp-pacing-and-specials-vm.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts#L164-L570) | **无（0 处）** | 540 组矩阵均为 `5~6` 合且 `<= 1.0×` 血量；`P=200 vs E=8`（`2/1/1`）、`Lv 1` 送死 `<= 6` 与 `L547` 招架余震 `chipDamage - 1`（活体无溢出）均 **100% 原样通过**。 | 保持 0 改动 |
| [v106-special-guidance-and-progress-wording.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v106-special-guidance-and-progress-wording.test.ts#L380-L555) | **无（0 处）** | 全部文案与 `SaveEnvelope v1` 断言不受影响。 | 保持 0 改动 |
| [v108-active-pot-incentive.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v108-active-pot-incentive.test.ts#L150-L762) | **无（0 处）** | 540 组潜能矩阵、防双发、180s 熟招、18 单/时悬赏（`directDamageDealt: 1000 / 1000`）与 `WXM1` 往返均 **0 漂移原样通过**。 | 保持 0 改动 |
| [v112-cross-sect-mastery-and-potential.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L430-L670) | **无（0 处失败）** | `L616` `winTrack` 硬编码 `1200/1000` 令 `btyFight.potGain` 涨 `+8.3%`，但仅占总悬赏潜能约 `15%`，整体 `bty1hPotH` 仅增约 `+1.1%`，仍稳居 `[5.5, 12.5]` 区间；掌门 `spar < duel`、`stompRes === 500` 均 **100% 通过**。 | 保持 0 改动（实施后跑实测确认区间） |
| `save.test.ts`、`combat.test.ts`、`v110`、`v111`、`apps/mobile-web/tests/**` | **无（0 处）** | 均未硬编码受影响常量；`SaveEnvelope v1` / `WXM1` 向后兼容。 | 保持 0 改动 |
| `scripts/check-balance.mjs`（`786` 场平衡门禁） | **无（0 处退化）** | 仅改战后成长结算，**零修改**任何战斗命中/闪避/招架/伤害/AI 决策与 `Xoshiro128**` 消耗序列。 | 保持 `786` 场 `0` 平 `0` 异 |

### 5.2 `v1.1.3` 必补新增单测与反刷回归清单（建议写入 `v113-combat-settlement.test.ts`）

1. **累计伤害边界 E2E 验证**：
   - 无回血斩杀溢出截齐：`enemyHp = 10` 被 `500` 伤斩杀后 `totalDamageDealt` 仅增 `+10`（整场 `<= enemyFullHp`，`overDmgBonus === 0`）；
   - 毒伤 DOT 完整入账：`迷烟障目` / `赤煞蚀脉` / 寒毒神兵回合末毒发准确累加 `totalDamageDealt`（不污染 `directDamageDealt`），且按 `Math.min(enemyHp, enemyPoison)` 防溢出；
   - 敌方自损严格排除：`霜狼毒手` 施放 `血煞燃脉`（`self_hp_cost_pct: 0.08`）后 `totalDamageDealt` 增加量严格为 `0`；
   - 回血强敌破防/胜局收益：`李清漪` 实战吸血累计输出 `142%` 血量后，`spar_win` 与 `spar_loss` 均显著高于 `100%` 血量基线，且 `200%` 与 `500%` 血量结算严格相等（硬顶锁死）。
2. **拉扯受击与防空转验证**：
   - `enemyAttacksEndured` E2E 计数：仅在敌方普攻/1 段绝招/多段连击每击入招时 `+1`；敌方定身跳过与 0 段架势严格 `+0`；
   - 免回合自增益不涨 `playerActions`：施放 `归元固气` / `燕掠轻身` 后 `playerActions` 不变，首合开免回合 Buff 后点 `收手` 严格返回 `tier = 'none'`（`0` 经验）；
   - 防空转与防虐菜：`Lv 15` 1 拳 + 29 合吸气空转 `enduranceBonus === 0`；满级虐 `黑风悍匪` 拖 `30` 合、`P=240` 养 `梅婆婆` `500%` 血量均为 `+0.0%`；
   - `N = 6..200` 单位回合效率单调递减断言 + 扩展 `540+` 组合单调链（`0 <= effort <= glancing <= penetrated < modeWinExp <= effectiveWinExp` 与 `spar < duel`）。
3. **老档兼容与 `WXM1` 省略 `0` 验证**：
   - 缺失 `totalDamageDealt` / `enemyAttacksEndured` 的 `v1.1.2` 战中 `SaveEnvelope v1` 与 `WXM1` 存档无损读档，续战一击后 `totalDamageDealt` 准确从历史 `directDamageDealt` 续算；
   - `enemyAttacksEndured = 0`（定身白打）导出 `WXM1` 后省略该字段、回导后仍按 `0` 结算（绝不回退 `roundsFought`）；
   - 畸形负值 `totalDamageDealt: -1` 或小数 `enemyAttacksEndured: 1.5` 均被 `deserializeSaveEnvelope` 严格拒载。

---

## 六、明确结论与后续收敛建议

- **明确结论**：
  1. 现网并非只看 `enemyMaxHp - enemyHp`，但因胜局无视累计伤害与回合、非胜局 `sqrtDmg` 在 `1.0×` 截断、毒伤漏计、溢出未截齐、`roundFactor` 5 合即饱和且缺失 `enemyAttacksEndured`，导致回血强敌与长回合苦战收益被严重抹平。
  2. 推荐**方案 A**（`totalDamageDealt` 实际扣血口径 + $1 - 1/d$ 在 `1.0× ~ 2.0×` $C^1$ 凹封顶 + `effEx` 三重耦合与 `effEx ∈ [6, 30]` 双曲凹饱和 + `r < 0.7` 归零门控 + `penCap < modeWinExp` 硬锁），在 8 类典型与恶意战局中兼顾正统爽感与数学级防刷，且 `7,128` 组全矩阵 `0` 违规、`975` 步连续回合 `EXP/合` 严格递减。
  3. `SaveEnvelope v1` / `WXM1` 100% 向后兼容；轨道 A 原始 `code_gzip9` 增量约 `+371 B`，经本报告 11 项已实测纯等价瘦身（`-121 B`）可压至约 **`+250 B`**。
- **待验证项**：
  1. 轨道 A 与轨道 B 合并后的真实 `pnpm run build:pwa && pnpm run check:pwa-artifacts -- --all` 实测 `code_gzip9`（最小核验条件：Wave 1 合流后于 `Ubuntu-24.04` 实测 `<= 184,120 B < 184,320 B`，不足时继续从 `queries.ts / effects.ts / engine.ts` 补齐额外 `-130 ~ -180 B` 纯等价瘦身）。
  2. 战报结算是否追加 `苦战历练` 等简短括号标签（`~+30~40 B`）及 `v104:L289` `peerTrack.directDamageDealt` 处理口径，待 `v113-pm-controller` 结合轨道 B 调研在 `v113-design-spec.md` 中统一拍板冻结。
