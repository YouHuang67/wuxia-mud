# 《武侠文字坛（wuxia-mud）》基于《英雄坛说》框架的资源本质、命名分配体系与零选择无缝挂机第一性原理总纲
> **【文档状态 · 部分过期（资源与增强侧有效，获取侧挂机已升级）】**：全项目唯一单一真理源请以 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) 为准；本文 5 元正交资源与增强侧双轨继续有效，获取侧已由旧 `36/45/20` 仅离屏抹平升级为全天候持续周天心法挂机（`28/36/20` × 心法/悟性、模 `3600` 余数、`P_spar` 锚定 `basePot/h`），逐行核对见 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md)。  
> **文档定位**：承接 `/ws` 任务 `20261229_first_principles_convergence` 支柱一，与 [v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md)（`@mobile-architect`）共同构成 `v0.1.2` 终版收敛总纲（已完成 CR Round 1 全部 P0/P1/P2 闭环修订）。
> **核心原则（第一性原理 + 奥卡姆剃刀）**：先剥离一切历史冗余与非武侠杂质，回答“《英雄坛说》纯武侠沙盒究竟只需要哪几个正交资源”，再确立 **「获取侧：挂机慢、手动快（依本地系统时间零选择无缝自动产通用资源）」** 与 **「增强侧：通用资源全环节直通、手动专项累积更省或加得多」** 的统一数学闭环，兼顾低开发难度、零死锁与长期数值稳健。
> **证据分层**：全文严格区分 **`[已验证]`**（基于当前仓库源码与脚本算例一手核验）、**`[设计定案]`**（可执行方案契约）与 **`[待核]`**（附最小核验条件）。
> **硬红线声明**：100% 洁净室独立原创、100% 纯传统武侠（彻底去除饱食/饮水与茅山法术/万兽变身，仅保留 6 大纯武侠门派 + 逍遥散人）、0 Emoji、0 图形、`SaveEnvelope v1` 零升版 100% 兼容老档；本规划波次仅产出设计文档，不改业务代码、不执行任何 Git 写操作。

---

## 0. 执行摘要（TL;DR）

1. **资源做减法到不能再减（5 元正交体系）**：彻底砍除饱食/饮水与法力/法点（静默保留 `PlayerState` 数值字段保 `SaveEnvelope v1` 零迁移兼容），全游戏只保留 **2 个即时态（`气血`、`内力`） + 2 个成长态（`潜能`[唯一可消耗通用成长资源]、`经验`[只增不耗的阅历门槛标尺]） + 1 个经济货币（`银两`）**，职责严格正交、零重叠、零心智黑话。
2. **零选择无缝本地时间挂机（重构简化旧版“3 模式切换+溢流转场”）**：彻底废除“手动进出闭关”和“3 档挂机去向切换”，改为**默认常开、0 开关、0 按钮、依本地 `Date.now()` 自动结算（单次封顶 `8h`，可选 `12h`，严格冻结年岁）**的「离屏历练」——**只产出通用资源「潜能」（主力）与轻量配套「经验」「银两」**，单位时间速率约为手动游玩的 **`1/10 ~ 1/15`**（挂机慢、手动快），绝不跑真战斗、绝不产奇遇/秘籍/门派功绩/古碑。
3. **「通用全能 vs 专项更省/加得多」四象限闭环（零 `pot===0` 死锁、零 6 秒宏刷漏洞、零公式腔）**：
   - 挂机或手动历练攒下的**唯一通用资源「潜能」**，可贯通全部 3 大成长环节：① 向师父 **`[请教]`** 提升基本功、门派内功（直接撑高 `fullFp` 天花板）、读书识字与门派招式；② 野外未齐备演武条件时在武学页通过 **`[潜能研习]`**（仅限 `allow_practice && !is_basic`）随时升级门派招式；③ 险地/带内伤/想冻年岁时通过 **`[潜能凝气]`**（`MEDITATE_FP { mode: 'condense' }`）一键速冲内力上限；
   - 玩家主动进行**手动专项累积**时，享有显著更高的单项效率与潜能节省，且 **`potential === 0` 时绝无任何死锁**：
     - **内力专项**：安全静地且无内伤执行 **`[打坐冲关]`**（`MEDITATE_FP { mode: 'breakthrough' }`，**严格 `0` 潜能消耗**，单步保持原子步进保单测兼容、前端通过 `runInstantBatch` 1 键直冲 `fullFp`；免费回补当前 `fp -> maxfp` 归 `mode: 'refill'` / `[一键调息]`，永不误烧潜能）；
     - **招式专项 ① `[演武专练]`**：满足英雄坛 4 项硬门槛（无内伤 + 配兵器 + `maxfp >= effLv*10` + `lv < basicLv`）时，每 `1` 潜能产出 **`1.5x` 进度（省三成潜能）**；
     - **招式专项 ② `[切磋]` 喂招**：**`0` 潜能消耗**、`preSpar` 无损复原，单场胜出当量收敛至 `max(12, round(0.25 * potPerHour(r_eff)))` + 严格 `c.round >= 3` + 同人纯虚拟时钟 **`300s`（1 时辰）领悟冷却**（`state.vars['spar_cd_' + npcId]`）防 6 秒连刷；同时增设**师长/高阶前辈撑满 `>= 3` 合惜败得 `50%` 心得**与初阶平滑门槛，彻底消灭安平镇 `Lv 5..25` 死区；
     - **阅历与银两专项**：手动除恶决斗、悬赏通缉、六岭匪寨与城镇义工/运石产出 `经验` 与 `银两` 为挂机的 **`10x ~ 15x+`**，且独享装备、丹药、奇遇信物与六块古碑。
4. **继承 `#308` 全部 `AFK-CR-01..05` 与 CR Round 1 状态机完备不变量**：`GameState` 零 `Date.now()`（只收 `RESOLVE_IDLE { elapsedSec }` 且内部显式清零 `next.offlineSession = null`）；墙钟锚点放 `SaveEnvelope.extensions` + `try/catch` 保护的 `<96 B` `wuxia_auto_meta_v1`；补齐**前台非只读行动前检与刷新 `idleAnchorMs = nowMs`**（彻底堵死前台打怪 1 小时切屏 5 秒双领漏洞）、`hidden/pagehide` 只 flush 不改锚点、战斗冻结退战重锚、对话延后关话补结、手动槽/`WXM1`/`startNewGame` 强制重锚隔离。

---

## 一、第一性原理拆解：游戏到底只需要哪几个资源？

### 1.1 现网与《英雄坛说》原版数值盘点与奥卡姆剃刀裁剪 `[已验证]`

对照一手源码 [state-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L83-L114)、[formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L22-L126) 与 [balance.yaml](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L1-L78)，原版《英雄坛说》暴露了近 15 项可变动数值。按**“缺失它，纯传统武侠核心循环是否坍塌？”**逐项拷问，得出以下不可再简的裁剪清单：

| 原版/现网数值 | 裁剪裁决 | 第一性原理理由 | `SaveEnvelope v1` 兼容处置 |
|---|---|---|---|
| `food` / `water`（饱食/饮水） | **彻底砍除** | 手机纯文字节奏下仅制造“修炼被打断、回城狂点买包子喝水”的机械杂务，无真实策略抉择（原版归零本就不掉血致死） | 静默保留 `PlayerState.food / water` 有限数值字段（保 [save.ts#L213](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L213) 校验与 SHA-256），停扣、停拦截、UI 归零 |
| `mp` / `maxmp` / `mpPlus`（法力/法点） | **彻底砍除** | 源自茅山道法咒术，违背 100% 纯传统武侠红线；现网 `meditateMpInPlace`（`3,661 B`）本就永不触达 | 静默保留 `PlayerState.mp / maxmp / mpPlus` 及 `equippedSkills.magic` 底层字段，`meditateMpInPlace` 缩为 5 行拒绝桩，UI 与状态栏全面清零 |
| `sect_wanshou` / `sect_tianshi` | **彻底砍除** | 变身与三系咒法违背纯武侠定位，且在 [naming.yaml#L86-L110](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L86-L110) 造成默认属性创角即弹 2 条过时警告 | 从 `naming.yaml` 删除，收敛为 6 大纯武侠门派 + 逍遥散人（共 7 支） |
| `hp / maxhp / fullHp`（气血三层） | **核心保留** | 英雄坛最具辨识度的纯武侠灵魂——外伤（`hp`）与内伤（`maxhp < fullHp`）分层决定吸气、疗伤、丹药与客栈宿歇的策略分工 | 原字段 1:1 不变 |
| `fp / maxfp / fpPlus`（内力与加力） | **核心保留** | 决定绝招消耗、战中加力爆发、吸气疗伤续航、轻功飞渡；`maxfp` 同时撑高 `fullHp = 100 + floor(maxfp/4) + ageTerm` 与招式演练门槛 `maxfp >= effLv * 10` | 原字段 1:1 不变 |
| `potential`（潜能） | **升格为唯一核心通用成长资源** | 全游戏唯一“可赚取、可自由分配消费”的通用武学成长燃料——向上承接离屏挂机与手动历练，向下驱动武学根基/心法请教、门派招式研习与险地速冲凝气 | 原字段 `player.potential` 1:1 不变 |
| `exp`（实战经验） | **核心保留（单调阅历标尺）** | 只增不耗的全局进度门禁：锁住武学等级墙 `exp >= floor(lv^3 / 10)`、内力极值项 `floor(exp / 1000)` 与战斗 `kf_power` 的 `expPower`；不可消费，彻底防止“花掉经验反倒降战力/卡等级”的逻辑崩坏 | 原字段 `player.exp` 1:1 不变 |
| `gold`（银两） | **核心保留（市井经济货币）** | 独立经济媒介：采购伤药/兵甲、支付《读书识字》束脩、完成市井奇遇换物、剑炉重铸神兵、古刹施粥行善；与「潜能」彻底解耦 | 原字段 `player.gold` 1:1 不变 |
| 四维/容貌/福缘/道德/境界/年岁 | **保留为角色属性与叙事轴** | 非可消耗资源，属于流派差异（悟性省潜能、根骨提内力转化率与 `fullFp`、膂力/敏捷影响攻防）、正邪三结局与 50 档江湖观感标尺 | 原字段 1:1 不变 |

### 1.2 为什么是这 5 个？—— 不可再减的正交证明 `[设计定案]`

```text
                    ┌──────────────────────────────────────────┐
                    │       《武侠文字坛》极简 5 元资源骨架       │
                    ├──────────────────────────────────────────┤
  即时态（战/探消耗） │  1. 气血（hp / maxhp / fullHp）  生存与内外伤 │
                    │  2. 内力（fp / maxfp -> fullFp） 真气与功力   │
                    ├──────────────────────────────────────────┤
  成长态（纵向变强） │  3. 潜能（potential） 唯一可消耗通用成长资源   │
                    │  4. 经验（exp）      只增不耗的实战阅历门槛   │
                    ├──────────────────────────────────────────┤
  经济态（横向流通） │  5. 银两（gold）     市井买卖·束脩·铸剑·行善 │
                    └──────────────────────────────────────────┘
```

- **为何不能把「潜能」与「经验」合二为一？** 若合并为单一可消耗经验，则消耗后会拉低 `lv^3/10` 等级上限、`fullFp` 与战斗 `kf_power`，击毁《英雄坛说》核心公式骨架；若合并为只增不耗数值，则失去“把资源优先投给基本剑法、门派内功、读书识字还是招式研习”的自由分配乐趣。二者分工正交：**经验管“够不够格（天花板）”，潜能管“往哪儿练（燃料）”**。
- **为何不能把「潜能」与「银两」合二为一？** 传统武侠世界里，银两买药买剑付束脩，潜能悟招修内功；若银两直接买武功等级会破坏侠客修行沉浸感，且会摧毁 [m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L408-L441) 已验证的“读书束脩 + 剑炉重铸 + 古刹施粥”五阶段银两回收闭环。
- **为何绝不新增“体力/精力/专精点/气机点”等第 6 种资源？** 刚砍掉饱食/饮水，绝不能换个马甲引入手游体力条；用「唯一通用潜能 + 安全免费打坐冲关 + 切磋喂招（带同人虚拟时辰冷却） + 演武省潜能」即可构成完整闭环，零新增资源字段、零认知负担。

### 1.3 纯武侠命名终案论证（零黑话、零撞词、1:1 零破坏映射）`[设计定案]`

| 槽位 | 推荐终定名（简写） | 备选方案评估与否决/留备理由 | 对应 `SaveEnvelope v1` 字段 |
|---|---|---|---|
| **唯一核心通用成长资源** | **潜能**（语境全称：`通用潜能` / 界面直显：`潜能`） | · **首选「潜能」**：①《英雄坛说》及中文武侠 MUD 经典原词，零黑话；② 字面即“尚未定型、可转化为各路功力的武学潜力”，天然涵盖请教根基、研习招式与潜能凝气；③ 现网 [cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L149)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L624)、[dialogues.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/dialogues.yaml#L37) 全仓已用「潜能」，**0 存量文案改造与测试破坏**。<br/>· **备选「武学修为」**（列为用户拍板项 #2）：现代玩家直观易懂，但在传统武侠语境中「修为」偏指累计功力深浅（且现网 [cultivation.ts#L384,#L485](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L384) 已用“内力修为”），作为**会越花越少的消耗型燃料**易引发“升级怎么把修为花少了”的歧义。<br/>· **否决「悟性点 / 功力 / 真元」**：「悟性点」与先天悟性撞词且偏网游黑话；「功力」难以涵盖读书识字/轻功；「真元」偏修仙玄幻，违背纯武侠红线。 | `player.potential` |
| **只增不耗进度标尺** | **实战经验**（界面简写：**`经验`**） | · 统一沿用现网战报（`经验 +60`）与门槛报错（`实战经验不足`），杜绝“结算写阅历、门槛报经验”的名词分裂；在叙事描写中仍可自然称呼“江湖阅历”。 | `player.exp` |
| **经济货币** | **银两**（单位：**`两`**） | · 朴素直白，100% 统一现网战报（`银两 +45`）、束脩与当铺标价（人物页恒显 `银两 0 两` 防跳动）。 | `player.gold` |
| **即时状态** | **气血**（简称 **`血`**） / **内力**（简称 **`内`**） | · 100% 承袭现网顶栏 `血 X/Y · 内 A/B` 与三层血量/加力体系。 | `player.{hp,maxhp,fullHp}` / `player.{fp,maxfp,fpPlus}` |

---

## 二、「通用资源 vs 专项累积」四象限机制与数学闭环

### 2.1 四象限总览：正交代价定理与零死锁守恒 `[设计定案]`

在去除饱食/饮水与原版 120FPS 死等之后，同时避开 **“死锁陷阱（`pot === 0` 动弹不得）”**、**“宏刷漏洞（无冷却切磋 6 秒连刷 600x）”** 与 **“前台双领漏洞（活跃打怪后再领离屏挂机）”**，确立四象限统一结构：

```text
                       获取侧（怎么攒成长？）                    增强侧（怎么变强？）
             ┌──────────────────────────────────────┬──────────────────────────────────────┐
 通用路径     │ [A] 离屏自动挂机（慢 · 1x · 零选择）   │ [C] 通用「潜能」贯通全部 3 大成长环节  │
 (全能灵活)   │ · 依本地 Date.now()，满阈自动结算      │ · 根基/心法/读书：[请教] 1.0x 一键学满 │
             │ · 封顶 8h（可选 12h），冻结年岁        │   （请教内功直接撑高 fullFp 天花板！）  │
             │ · 产出通用「潜能」+ 轻量「经验/银两」   │ · 门派招式：[请教/潜能研习] 1.0x 免苛刻 │
             │                                      │   条件随时升（仅限可演练非基础招式）    │
             │ [B] 手动通用历练（快 · 10x~15x）      │ · 内力速成：[潜能凝气] 险地/带伤不增岁 │
             │ · 除恶决斗 / 悬赏 / 义工 / 运石 / 奇遇 │   一键速冲 maxfp -> fullFp             │
             │ · 高速赚「潜能 + 经验 + 银两 + 掉落」  │                                      │
             ├──────────────────────────────────────┼──────────────────────────────────────┤
 专项路径     │ [D] 手动专项累积（只强单一环节 · 更省潜能或免潜直涨 · pot===0 永不死锁！）             │
 (单项加得多) │ · 内力专项   [打坐冲关]：安全静地+无内伤 -> 0 潜能 1 键直冲 fullFp（推进经典时辰）！   │
             │ · 招式专项 ① [演武专练]：无内伤+配兵器+内力达标 -> 1 潜能产出 1.5x（省三成潜能）！    │
             │ · 招式专项 ② [切磋]喂招：手打 >=3 合切磋 -> 0 潜能直涨主攻招式（含师长惜败 50% 心得   │
             │              + 同人 300s 虚拟时辰冷却防宏刷）！                                      │
             │ · 阅历/银两专项：手动除恶决斗/悬赏/六岭匪寨 -> 经验与银两效率达挂机 10x~15x+！       │
             └──────────────────────────────────────┴──────────────────────────────────────┘
```

### 2.2 获取侧数学公式：零选择无缝自动挂机（慢）vs 手动历练（快）`[设计定案]`

#### ① 离屏自动挂机闭式公式（`O(1)`、0 循环、0 RNG、严格子加性）
彻底放弃旧版 `#306/#307` 的“3 档挂机模式切换 + 溢流转场”，统一为**唯一一套零选择「离屏历练」**：

- **境界缩放基准**：复用 [formulas.ts#L82](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L82) 的 50 档综合武艺境界索引 $r = \text{derived.realmIndex} \in [0, 49]$：
  $$\text{tier}(r) = 1 + 0.45\,r + 0.04\,r^2$$
- **节奏系数**：`paceScale = (state.config.paceMode === 'fast') ? 1.0 : 0.6`（默认 `fast = 1.0`）。
- **每小时产出基数**（突出「潜能」为核心通用产出，配随行「经验」防卡死 `lv^3/10` 墙，配线性慢涨「银两」防经济通胀）：
  $$\text{potPerHour}(r) = \text{round}\big(36 \times \text{tier}(r) \times \text{paceScale}\big)$$
  $$\text{expPerHour}(r) = \text{round}\big(45 \times \text{tier}(r) \times \text{paceScale}\big)$$
  $$\text{goldPerHour}(r) = \text{round}\big(20 \times (1 + 0.25\,r) \times \text{paceScale}\big)$$
- **单次结算与无吞零头防碎片铁律**：
  - 有效秒数：$t = \text{clampInt}(\text{elapsedSec},\; 0,\; \text{offline\_cap\_sec})$，默认 $\text{offline\_cap\_sec} = 28800$（8 小时；用户若选 12 小时仅改 [balance.yaml#L65](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L65) 为 `43200`）。
  - 整数结算：
    $$\Delta\text{pot} = \Big\lfloor \frac{\text{potPerHour}(r) \times t}{3600} \Big\rfloor,\quad \Delta\text{exp} = \Big\lfloor \frac{\text{expPerHour}(r) \times t}{3600} \Big\rfloor,\quad \Delta\text{gold} = \Big\lfloor \frac{\text{goldPerHour}(r) \times t}{3600} \Big\rfloor$$
  - **严格子加性防刷（杜绝每分钟切屏套利）**：绝不使用 `Math.max(1, ...)` 强行保底！由下取整不等式 $\lfloor a \rfloor + \lfloor b \rfloor \le \lfloor a+b \rfloor$，把任意离屏时段切碎为多次短挂机，收益**数学上严格不高于**连续挂机。
  - **静默门槛与 `r=0` 精确起算边界（闭环 `CONV-PLAN-E-03`）**：仅当 **$t \ge 60$ 且 $\Delta\text{pot} \ge 1$** 时才执行入账、输出 1 条归来摘要并推进墙钟锚点 `idleAnchorMs`。实算精确门槛：$r \ge 2$ 时满 `60s` 即产 `>= 1` 潜能；初创 `r = 0` 时 `fast` 模式（`36 潜/时`）需满 **`100s`**、`classic` 模式（`22 潜/时`）需满 **`164s`** 才攒满第 `1` 点整数潜能。若未满阈（如 `r=0` 仅切出 `70s`），则**静默无扰且绝不重置 `idleAnchorMs`**（只要玩家未执行前台主动操作，零头秒数完整保留至下一次跨阈自然合并入账）；据此 `[休整]` 静态注脚统一表述为 `离屏自动历练攒潜能（封顶 8h · 不增年岁）`（不写硬性“满 1 分钟必弹”避免误导），单测校验 `r=0` 归来摘要推进墙钟 `>= 120s`（或 `180s` 覆盖 `classic`）。
  - **安全状态同步与条件恢复尾注（闭环 `CONV-D1-04`）**：结算时调用 `advanceVirtualTime(nextState, t, { consumeSurvival: false, advanceAge: false }, reg)`——自然推进虚拟时辰与客栈冷却，严格保持 `age +0` 防离线老死；同时将外伤 `hp` 回满至 `maxhp`、当前内力 `fp` 补至 `Math.max(fp, maxfp)`，**严禁修复内伤（`maxhp < fullHp` 保持不变）**；仅当本次离屏**实际恢复了外伤或内力**时，归来摘要附条件尾注 `· 气血内息已调匀`（若仍余内伤则附 `· 尚余内伤`；满血满内离屏零多余字）。
- **5 条绝对禁产红线**：① 绝不产奇遇道具、`key_item`、武学秘籍、门派功绩或六块古碑；② 绝不跑真战斗、绝不改变 NPC 生死与道德 `morals`；③ 绝不涨年岁；④ 绝不白洗内伤；⑤ 战斗态严禁累计或结算。

#### ② 挂机（慢）vs 手动通用历练（快）四阶段精确算例核验 `[已验证]`

对照现网 [npcs.yaml#L115-L117](file:///D:/projects/wuxia-mud/content/packs/anping_demo/npcs.yaml#L115-L117)（疤面恶徒单场 `~20s` 战斗给 `exp 60 / pot 30 / 45两 + 金创药`）与 [m1-skills-and-items-design.md#L431-L437](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L431-L437) 既定手动产出，全 4 阶段机算对账如下（`fast 1.0x` 基准；`classic 0.6x` 附括号）：

| 成长阶段（代表境界） | `r` / `tier(r)` | 挂机 `1h` 产出<br/>（潜能 / 经验 / 银两） | 挂机 **`8h` 封顶**（`classic 8h`） | 挂机 **`12h` 备选** | 手动通用历练 `1h` 典型产出<br/>（含跑图/交谈/整备真实节奏） | **手动 / 挂机效率倍率** |
|---|---:|---|---|---|---|---:|
| **① 新手 · 安平筑基**<br/>*(不堪一击，`effLv ~15`)* | `0`<br/>`1.00` | `36` / `45` / `20两` | **`288` / `360` / `160两`**<br/>*(`176 / 216 / 96两`)* | `432` / `540` / `240两` | `360` 潜能 / `600` 经验 / `450两`<br/>*(约 10 场北郊恶徒或义工混合)* | **潜能 `10.0x`**<br/>**经验 `13.3x`** |
| **② 入门 · 初涉师门**<br/>*(初出茅庐，`effLv ~45`)* | `6`<br/>`5.14` | `185` / `231` / `50两` | **`1,480` / `1,848` / `400两`**<br/>*(`888 / 1,112 / 240两`)* | `2,220` / `2,772` / `600两` | `1,800` 潜能 / `3,000` 经验 / `2,700两`<br/>*(运石 + 第 1–2 轮悬赏)* | **潜能 `9.7x`**<br/>**经验 `13.0x`** |
| **③ 二师 · 进阶二师**<br/>*(半生不熟，`effLv ~90`)* | `12`<br/>`12.16` | `438` / `547` / `80两` | **`3,504` / `4,376` / `640两`**<br/>*(`2,104 / 2,624 / 384两`)* | `5,256` / `6,564` / `960两` | `4,800` 潜能 / `8,000` 经验 / `10,000两`<br/>*(第 3–5 轮悬赏 + 师门清叛)* | **潜能 `11.0x`**<br/>**经验 `14.6x`** |
| **④ 宗师 · 一代宗师**<br/>*(已有大成，`effLv ~180`)* | `24`<br/>`34.84` | `1,254` / `1,568` / `140两` | **`10,032` / `12,544` / `1,120两`**<br/>*(`6,024 / 7,528 / 672两`)* | `15,048` / `18,816` / `1,680两` | `15,000` 潜能 / `22,000` 经验 / `35,000两`<br/>*(高阶悬赏 + 六岭匪寨)* | **潜能 `12.0x`**<br/>**经验 `14.0x`** |

- **体感校验**：
  - **新手睡一觉（8h）** 领 `288 潜能 + 360 经验 + 160两`：经验 `360` 恰好跨过 `15 -> 16` 级门槛（`floor(15^3/10) = 337`，止步于 `16 -> 17` 级的 `409`），`288` 潜能恰好够将 2 门基本功从 `0` 升至 `16` 级（约 `131 × 2 = 262` 潜）外加留余升心法，随后用 `0` 潜能 `[打坐冲关]` 冲满内力上限并买 2 包金创药；仅等价主动玩 `~35~45` 分钟常规探索，绝不越过入门门槛；
  - **宗师睡一觉（8h）** 领 `10,032 潜能 + 12,544 经验 + 1,120两`：能顺手点出 `1.5` 级宗师武学或补日常丹药，而冲击 `Lv 200`（`exp >= 80万`）与终局 `返璞归真`（`exp >= 147.1万`）及六派掌门古碑、剑炉神兵（`16万~50万两`）仍必须靠主动闯江湖完成。

---

### 2.3 增强侧数学公式：通用资源（全能灵活）vs 手动专项（更省/免潜加得多）`[设计定案]`

以下精确定义全部 **3 大成长环节** 的通用与专项公式，严格守住 `exp >= floor(lv^3 / 10)`、`threshold = (lv + 1)^2`、`basicLv`、`fullFp` 经典骨架，并在 `potential === 0` 时 **100% 零死锁**。

#### 环节一：根基与心法（基本功 / 门派内功心法 / 读书识字）
- **通用路径 · 师父 `[请教]`（`LEARN_SKILL`）**：
  - 沿用 [cultivation.ts#L224](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L224) 经典公式：每消耗 **`1` 潜能**，推进进度
    $$G_{\text{base}} = \max\Big(1,\; \Big\lfloor\frac{\lfloor \text{int}/2 \rfloor + r_{\text{int}}}{2}\Big\rfloor + r_{\text{luc}}\Big),\quad r_{\text{int}} \in [0,\text{int}-1],\; r_{\text{luc}} \in \big[0,\lfloor\text{luck}/5\rfloor\big]$$
    期望约 $\mathbb{E}[G_{\text{base}}] \approx 0.50\cdot\text{int} + 0.10\cdot\text{luck}$；升级阈值 `(lv + 1)^2`；非知识类校验 `exp >= floor(lv^3 / 10)`；读书识字免经验门槛、按束脩档扣银两。
  - 手机端默认 **`一键学满`**（`granularity: 'until_stop', maxSteps: 5000`，单拷贝紧循环 `< 5 ms`）与 **`升1级`** 2 档。
- **核心枢纽意义**：基本功与门派内功严守 `allow_practice: false`（不可自演），作为通用「潜能」的第一刚性基石池——**同时花潜能请教 `基本内功` 与 `门派内功心法` 直接推高 `fullFp = forceEffLv * 10 + floor(exp/1000) + ageTerm` 内力天花板**；玩家将前期银两与潜能优先投给《读书识字》（每 10 级 `+1` 后天悟性）即是最正宗的“悟性专项”，永久放大后续全盘请教与演武效率。

#### 环节二：门派招式精进（已习得 `lv >= 1` 且 `allow_practice === true && !is_basic`）
提供 **1 条通用路径 + 2 条专项路径**，并在 `skills` 页对 `allow_practice === false` 心法彻底隐藏演练按钮（改浅字 `须向师长请教`）：

1. **通用路径 · 师父 `[请教]` / 武学页 `[潜能研习]`（`STUDY_POT_SKILL`，闭环 `CONV-D1-01` & `CONV-PLAN-E-05`）**：
   - **硬门控防越权锁**：`studyPotSkillInPlace(state, skillId, reg)` 首行强校验 **`skillDef.practice_constraints.allow_practice === true && !skillDef.is_basic`**（绝不允许《归元吐纳功》等门派内功心法或不可自演绝学在野外绕过师父升级！），且要求已习得 `learned.level >= 1`、`learned.level < basicLv`、`exp >= floor(lv^3 / 10)`；
   - **定位与公式**：不受无内伤、匹配兵器与 `maxfp >= effLv * 10` 苛刻演武条件卡死，每消耗 **`1` 潜能** 推进标准进度 **$G_{\text{base}}$（`1.0x`）**；批处理内硬设步数熔断上界 **`MAX_STUDY_TICKS = 20_000`** 且整次调用至多写入 **`1` 条 `state.recentLogs` 汇总日志**（严守 `AUD-03`）。
2. **专项路径 A · 武学页 `[演武专练]`（升级既有 `PRACTICE_SKILL`，保留 `practice-skill-${id}` 兼容）**：
   - **前提（完整继承英雄坛 4 项武侠硬约束）**：① `allow_practice && !is_basic`；② 无内伤（`maxhp >= fullHp`）；③ 兵刃武学已装备匹配兵器；④ `lv < basicLv`、`exp >= floor(lv^3 / 10)`、`maxfp >= effLv * 10`。
   - **公式（省三成潜能）**：条件齐备亲自持兵演武时，每消耗 **`1` 潜能** 获得 **`1.5x` 专项进度**：
     $$G_{\text{prac}} = \max\Big(2,\; \Big\lfloor \frac{G_{\text{base}} \times 3}{2} \Big\rfloor\Big)$$
     支持 `一键学满 / 升1级` 单拷贝紧循环，全阶段稳省 **`~32.5%` 潜能**；当 `potential === 0` 时灰显并给出清晰出路：`潜能不足，可切磋喂招、除恶或离屏历练获取`（不卡死；另于 §四 列明「演武专练 1.5x 省潜能 vs 怀旧 0 潜能」轻量拍板项）。
3. **专项路径 B · 手动实战 `[切磋]` 喂招（`grantSparMasteryInPlace`，闭环 `CONV-D1-02` & `CONV-PLAN-E-01`）**：
   - **定位**：**`0` 潜能消耗**、`preSpar` 战后满血满内无损复原，**`potential === 0` 时依然随时可靠手动切磋磨练招式**，且彻底封死 6 秒宏刷漏洞并消灭安平镇 `Lv 5..25` 死区！
   - **5 重防刷与新手平滑闭环规则**：
     1) **双结算入口（消灭安平镇新手死区）**：
        - **切磋胜出（`spar_win`）**：获全额喂招当量 $P_{\text{spar}}$；
        - **师长/前辈指点（`spar_loss` 惜败心得）**：当对手为师长（`npc.role_tag === 'teacher'`）或综合实力高于玩家（`npcProfile.compositeRealmScore > playerDerived.compositeRealmScore`），只要玩家亲手过招撑满 **`c.round >= 3`**（**`COMBAT_FLEE` 收手绝不触发**），即便惜败亦可获 **`50%` 拆招心得**（$P_{\text{spar,loss}} = \lfloor P_{\text{spar}} \times 0.5 \rfloor$）——新手在安平武馆找周教头（`r=4`）对练 3 合即得实质招式长进！
     2) **收紧秒杀锁至 `c.round >= 3`**（封堵后手开局点第 2 下 `<2s` 即达 `round >= 2` 的回合计数盲区）；
     3) **同人纯虚拟时钟领悟冷却（物理截断 6 秒宏刷漏洞）**：仅在实际发放喂招熟练度时，写入原生 `state.vars['spar_cd_' + npc.id] = state.virtualTimeSec + 300`（`300s` = `1` 虚拟时辰；零系统时钟、零 `SaveEnvelope v1` 升版）。冷却期内再战同一 NPC 仍正常分胜负与无损复原，但不重复发放熟练度，温和提示：`「你刚拆解过【${npc.name}】的路数，短期连战难有新悟（历练片刻或换人切磋方可再进益）。」`
     4) **初阶平滑下限 + 中后期防虐菜锁**：
        - 当 `playerComposite <= 6`（安平镇初学 `Lv 0..12`）：平滑允许 `enemyComposite >= 1`（`Lv 6` 后仍可找疤面恶徒与周教头正常喂招，不再出现全镇 0 目标死区）；
        - 当 `playerComposite > 6`：启用常规 `enemyComposite >= Math.floor(playerComposite * 0.6)` 防虐菜锁（过弱对手提示「对手身手与你悬殊，此战未得招式新悟」，`0` 进度）。
     5) **目标武学与防越墙约束**：优先当前生效主攻槽 `attackSlot.activeSkill`（若主攻已达 `basicLv` 瓶颈则顺延检查 `slots.dodge.activeSkill`）；须满足 `allow_practice && !is_basic`、战前无内伤（`preSpar.maxhp >= fullHp`）、兵刃匹配、`lv < basicLv`、`exp >= floor(lv^3 / 10)`，并将切磋内力门槛柔和定为 **`maxfp >= Math.floor(effLv * 5)`**（使新手刚学《清风剑法》`Lv 5` + 免费打坐至 `maxfp = 50 >= 35` 即可畅顺喂招，同时中后期仍需扎实内力根基）。
   - **收敛后的精确闭式公式（1 场胜出 ≈ 15 分钟挂机当量，绝不架空演武与除恶）**：
     - 有效对手境界（封顶防跨档暴涨）：$r_{\text{eff}} = \min(\text{npcProfile.realmIndex},\; \text{playerDerived.realmIndex} + 2)$；
     - 单场胜出潜能当量（随 `paceMode` 缩放）：
       $$P_{\text{spar}}(r_{\text{eff}}) = \max\Big(12,\; \text{round}\big(0.25 \times \text{potPerHour}(r_{\text{eff}})\big)\Big)$$
     - 确定性单潜能均进：$\bar{g}(\text{int}, \text{luck}) = \max\big(1,\; \lfloor\text{int}/2\rfloor + \lfloor\text{luck}/10\rfloor\big)$；
     - 本场专项进度：胜出 $\Delta\text{prog} = P_{\text{spar}} \times \bar{g}$，师长/前辈惜败 $\Delta\text{prog} = \lfloor P_{\text{spar}} \times 0.5 \rfloor \times \bar{g}$；
     - **逐级重检防越墙**：按 `(lv + 1)^2` 逐级消耗，每升 1 级重检 `lv < basicLv`、`exp >= floor(lv^3/10)`、`maxfp >= floor(effLv * 5)`，撞墙即停并将余量封顶于 `threshold - 1`。

##### 四阶段招式增强精确对账表（CR Round 1 重算核验）`[已验证]`

| 成长阶段（测试区间） | `int / luck` | 所需总进度<br/>（末级经验墙） | 通用 `[请教 / 潜能研习]`<br/>（`1.0x`） | 专项 `[演武专练]`<br/>（`1.5x` · 省三成潜能） | 专项 **`[切磋]` 喂招**<br/>（**`0` 潜能** · 同人 `300s` 虚拟冷却） |
|---|---:|---:|---|---|---|
| **① 新手**<br/>`Lv 5 -> 15` | `20 / 20` | `1,185`<br/>*(需 `exp >= 274`)* | **`104` 潜能**<br/>*(`11.50` / 潜)* | **`70` 潜能**（省 `34` = **`32.7%`**）<br/>*(`17.00` / 潜)* | 同阶胜 **`12` 潜当量（`144` 进度 = `12.2%`/场）**<br/>找周教头（`r_eff=2`）撑 3 合惜败 **`9` 潜当量（`108` 进度）** |
| **② 入门**<br/>`Lv 20 -> 30` | `22 / 22` | `6,585`<br/>*(需 `exp >= 2,438`)* | **`527` 潜能**<br/>*(`12.50` / 潜)* | **`356` 潜能**（省 `171` = **`32.4%`**）<br/>*(`18.50` / 潜)* | 同阶胜 **`46` 潜当量（`598` 进度 = `9.1%`/场）**<br/>师长惜败 **`23` 潜当量（`299` 进度）** |
| **③ 二师**<br/>`Lv 50 -> 60` | `26 / 28` | `30,885`<br/>*(需 `exp >= 20,537`)* | **`2,059` 潜能**<br/>*(`15.00` / 潜)* | **`1,389` 潜能**（省 `670` = **`32.5%`**）<br/>*(`22.25` / 潜)* | 同阶胜 **`110` 潜当量（`1,650` 进度 = `5.3%`/场）**<br/>师长惜败 **`55` 潜当量（`825` 进度）** |
| **④ 宗师**<br/>`Lv 110 -> 120` | `34 / 38` | `133,485`<br/>*(需 `exp >= 168,515`)* | **`6,675` 潜能**<br/>*(`20.00` / 潜)* | **`4,487` 潜能**（省 `2,188` = **`32.8%`**）<br/>*(`29.75` / 潜)* | 同阶胜 **`314` 潜当量（`6,280` 进度 = `4.7%`/场）**<br/>师长惜败 **`157` 潜当量（`3,140` 进度）** |

#### 环节三：内力上限凝炼（`maxfp -> fullFp`，彻底闭环 `CONV-D1-01` & `CONV-PLAN-E-02`）
显式撤回旧版“方案 3A 默认打坐耗潜能”的初稿方案，确立**显式三态 `MEDITATE_FP { mode?: 'breakthrough' | 'condense' | 'refill' }`**，兼顾经典 `0` 潜能直觉、零 `pot === 0` 死锁、零野外误烧潜能与 100% 单测兼容：

1. **专项默认主路 · `mode: 'breakthrough'`（`[打坐冲关]` — 严格 `0` 潜能消耗！）**：
   - **前提**：已激发门派内功心法、**身处安全静地（`node.safe_zone === true`）**、**无内伤（`maxhp >= fullHp`）**、`maxfp < fullFp`。
   - **机制与步进契约**：**严格 `0` 潜能消耗**！引擎单步 `step({ type: 'MEDITATE_FP' })`（`mode` 缺省即 `'breakthrough'`）保持既有单次蓄力/破境原子步进（100% 兼容 [conditions-effects-guards.test.ts#L207-L214](file:///D:/projects/wuxia-mud/packages/engine/tests/conditions-effects-guards.test.ts#L207-L214) `maxSteps: 2`、[v011-mechanics-and-clarity.test.ts#L371-L390](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L371-L390) `maxSteps: 10` 及 [cli-golden-replay.test.ts#L119](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L119) `打坐 12`！）；前端 `[打坐冲关]` 按钮统一调用 `runInstantBatch({ kind: 'meditate_fp', maxSteps: 50000 })`，借助 `batch.ts` 带预算的 `+1 maxfp` 解析步进在 **`< 0.8 ms`** 内同步一键直冲 `fullFp`（同步推进经典 `meditate_10cap_sec = 300s / 10 maxfp` 虚拟时钟与年岁、同步增 `fullHp`、仅写 1 条 `recentLogs`）！
   - **彻底消灭死锁**：即便新手刚用「请教·一键学满」把 `potential` 抽干至 `0`，仍可依 `AUTO_RECOVER` 指引 1 秒在安全区点 `[打坐冲关]` 免费将 `maxfp` 筑基冲至 `fullFp`！
2. **通用速成副路 · `mode: 'condense'`（`[潜能凝气]` — 险地/带伤/冻年岁一键速冲 `maxfp`）**：
   - **前提**：已激发门派内功心法且 `maxfp < fullFp`（**不限安全区、不限内伤**）。
   - **公式**：每消耗 **`1` 潜能** 凝炼 $G_{\text{fp,cond}} = \max(3,\; \lfloor \text{bon} / 7 \rfloor)$ 点 `maxfp`（`bon=20..27` 得 `+3/潜`、`bon=28..34` 得 `+4/潜`、`bon=35..41` 得 `+5/潜`），**推进 `0s` 虚拟时钟（年岁 `+0`）**，同步增 `fullHp` 并补满 `fp = Math.max(fp, maxfp)`；支持批处理一步冲顶或按步消耗（如单步 `1` 潜能、前端 `runInstantBatch` 一键冲顶），绝不会在玩家只想回血回内时被误触烧潜能！
3. **永免潜能回内 · `mode: 'refill'`（被 `[一键调息]` `AUTO_RECOVER` 内部复用）**：
   - **前提**：已激发门派内功心法且 `fp < maxfp`（**无论 `maxfp < fullFp` 与否、无论 `potential === 0` 与否、无论是否身处安全区**）。
   - **机制**：**严格 `0` 潜能消耗**，按 `meditate_fill_only_sec` 将 `fp` 补满至 `maxfp`（严禁超过 `maxfp` 灌入双倍区）。野外战后缺内力，点 `[一键调息]` 永远走 `0` 潜能回内，绝不误烧半点潜能！

##### 四阶段内力上限增强对比表 `[已验证]`

| 成长阶段（目标 `fullFp`） | 根骨 `bon` | 专项默认 **`[打坐冲关]`**（安全无伤 · **`0` 潜能**） | 通用便利 **`[潜能凝气]`**（险地/带伤/不增岁） |
|---|---:|---|---|
| **① 新手** `0 -> 100` | `20` | **`0` 潜能**，1 键直冲 `100`（推 `50` 分 = `0.14` 岁） | `+3 / 潜` → 满需 `34` 潜能（年岁 `+0`） |
| **② 入门** `0 -> 500` | `22` | **`0` 潜能**，1 键直冲 `500`（推 `250` 分 = `0.69` 岁） | `+3 / 潜` → 满需 `167` 潜能（年岁 `+0`） |
| **③ 二师** `0 -> 1,200` | `26` | **`0` 潜能**，1 键直冲 `1,200`（推 `600` 分 = `1.67` 岁） | `+3 / 潜` → 满需 `400` 潜能（年岁 `+0`） |
| **④ 宗师** `0 -> 2,500` | `34` | **`0` 潜能**，1 键直冲 `2,500`（推 `1,250` 分 = `3.47` 岁） | `+4 / 潜` → 满需 `625` 潜能（年岁 `+0`） |

### 2.4 反套利与数值稳健性 7 项硬核自检 `[已验证]`

| 攻击面 | 潜在套利/死锁路径 | 本方案数学封堵手段 |
|---|---|---|
| **1. `potential === 0` 开局死锁** | 请教一键学满抽干潜能，导致无法打坐、无法免费回内、无法推进招式 | 安全无伤 `[打坐冲关]` 严格 `0` 潜能；`[一键调息]` / `MEDITATE_FP(refill)` 永免潜能；`[切磋]` 喂招 `0` 潜能且找周教头撑 `>=3` 合惜败即得心得 |
| **2. 6 秒无损切磋连刷 600x** | 瞬出战报下站友好同阶 NPC 面前无限连点 `[切磋]` 架空演武与除恶 | 单场回调至 `0.25 * potPerHour`（15 分钟当量）+ 同人纯虚拟时钟 `300s` 领悟冷却（`state.vars['spar_cd_' + npcId]`）+ `c.round >= 3` + 逐级重检 `basicLv/exp/maxfp` 墙 |
| **3. 前台活跃游玩双领离屏挂机** | 前台打怪 1 小时后切微信 5 秒回来再白领 1 小时离屏潜能 | 前台非只读行动落盘一律刷新 `idleAnchorMs = nowMs`（且仅 `hidden/pagehide` 不改锚点），彻底杜绝活跃游玩时间重复计入离屏挂机 |
| **4. 切屏碎片刷挂机** | 每隔 60s 切后台吃最低保底 `+1` | 禁用 `max(1, ...)`，纯下取整满足严格子加性；`cappedSec < 60` 或 `deltaPot < 1` 静默且不重置 `idleAnchorMs` |
| **5. 残血切磋白嫖 / 野外打坐误烧潜能** | 残血进切磋吸气再收手；或在北郊林道回内误触 `condense` 烧潜能 | `preSpar` 全 4 退战出口精确赋值复原（禁 `Math.max`）；`MEDITATE_FP` 显式拆分 `breakthrough / condense / refill`，回内永走 `0` 潜能 |
| **6. `STUDY_POT_SKILL` 绕过师父升心法** | 在武学页对《归元吐纳功》等内功心法野外硬升级 | 首行硬锁 `allow_practice === true && !is_basic` 且 `lv < basicLv`，心法卡彻底移除演练钮、仅留浅字 `须向师长请教` |
| **7. 清水/老水井灌穿双倍破境与经济通胀** | 喝清水把 `fp` 灌超 `maxfp`；或挂机 30 天买空商店 | [effects.ts#L510](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L510) 正向 `fp` 封顶 `Math.max(p.fp, p.maxfp)`，老水井改纯风物；挂机单次封顶 `8h`（或 `12h`）、银两线性慢涨、冻结年岁、绝不产奇遇/秘籍/古碑 |

---

## 三、零选择无缝本地时间挂机的极简工程契约（完整继承 `AFK-CR-01..05` + CR Round 1 状态机闭环）

### 3.1 引擎与壳层职责边界（`AFK-CR-01` & `CONV-PLAN-E-04`）`[设计定案]`

1. **`packages/engine` 100% 零 `Date.now()`**：
   - `GameState` **不新增任何墙钟时间戳字段**，连旧规划中的 `idlePlan` 也一并省去（`GameState` 零新增持久化字段）；
   - 引擎新增唯一纯确定性命令 **`RESOLVE_IDLE { elapsedSec: number }`**（纯函数 `resolveWallIdleInPlace(state, elapsedSec, reg)`），原地替换 [clock.ts#L12-L84,#L186-L381](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L12-L84) 合计 273 行旧手动闭关代码；
   - **老档 `offlineSession` 幂等清零铁律（闭环 `CONV-PLAN-E-04` #4）**：保留 [state-types.ts#L145](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L145) 与 [save.ts#L240,#L371](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L240) 的 `offlineSession` 校验；**`engine.ts` 处理 `RESOLVE_IDLE` 时必须显式执行 `next.offlineSession = null`**（防止旧闭关档折算后每次刷新无限重复折算！）。彻底移除 `OFFLINE_ALLOWED_COMMANDS` 锁与 `offline-seclusion-bar` 横幅。
   - **收益**：`cli-golden-replay` 的 `finalStateJson` / `transcriptHash` / `wxm1Code` 保持 100% 逐字节确定性；跨机 `WXM1` 密令天然零旧设备时间戳污染。
2. **真实墙钟锚点存 `SaveEnvelope.extensions`**：
   - [save.ts#L59,#L152](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L59) 已原生透传 `SaveEnvelope.extensions` 且位于 `state` SHA-256 之外；`auto` 槽写入 `extensions.wallIdle = { idleAnchorMs: number, maxSeenWallMs: number }`，`SaveEnvelope.schema_version` 严守 **`1`**。

### 3.2 墙钟锚点状态机 4 条完备不变量与 6 大边界（`AFK-CR-02..04` & `CONV-PLAN-E-03`）`[设计定案]`

| 状态机规则 / 边界 | 硬性工程契约（闭环全部竞态与双领漏洞） |
|---|---|
| **不变量 1 · 前台非只读行动前检与刷新（堵死前台双领！）** | 玩家在前台触发任意非只读行动（`dispatchCommand` 除 `RESOLVE_IDLE / LOOK / SHOW_MAP / SET_CONFIG` 外，或 `runInstantBatch`）时：<br/>① 若 `activeCombat === null && activeDialogue === null` 且 `nowMs - idleAnchorMs >= 60_000`（例如桌面端开页签挂机发呆 2 小时后直接点击移动），先同步补结 1 次 `RESOLVE_IDLE`；<br/>② 随后本次前台行动落盘时，**立刻刷新 `idleAnchorMs = nowMs`**（同步写入 `SaveEnvelope.extensions` 与 `wuxia_auto_meta_v1`），杜绝“前台打怪 1 小时 + 切屏 5 秒再白领 1 小时离屏潜能”！ |
| **不变量 2 · `hidden / pagehide` 只 flush 不改锚点 + 暗观不吞秒** | `visibilitychange === 'hidden'` 与 `pagehide` **仅 flush 防抖存档并镜像写入当前内存中的 `idleAnchorMs`，严禁改写为 `nowMs`**；`visibilitychange === 'visible'` 归来若 `< 60s` 或 `deltaPot === 0` 且玩家未做任何前台操作就再次锁屏，`idleAnchorMs` 原封不动保留，做到“零前台双领 + 零切屏吞零头”！ |
| **不变量 3 · 同步 `<96 B` 水位键 + `try/catch` 沙箱容错** | 壳层维护 `localStorage['wuxia_auto_meta_v1'] = { eventSeq, anchorMs, maxSeenMs, tabId }`（读 `< 0.02 ms`），**全部读写包裹 `try / catch`**（Android WebView 无痕/受限环境平滑退化至内存态 + `SaveEnvelope.extensions`），既保 `dispatchCommand` 100% 同步无竞态与 `pagehide` 兜底，又在多页签检测更高 `eventSeq` 时拒绝重算并拉取最新 `auto`。 |
| **不变量 4 · 战斗冻结 vs 对话延后闭环** | ① **`activeCombat !== null`（含 `post_combat_choice`）严格冻结挂机**：跳过结算，并于退战瞬间（`activeCombat` 由非空变 `null`）重置 `idleAnchorMs = nowMs`（防战中切后台偷回血）；<br/>② **`activeDialogue !== null` 仅延后结算且不改锚点**：关对话瞬间（`activeDialogue` 由非空变 `null`）立刻补结整段离屏收益后再置 `idleAnchorMs = nowMs`（防停在对话页过夜白丢 8 小时收益）。 |
| **边界 5 · `enterPlayingWithState` 4 类来源初始化表** | · **`'new_game' \| 'manual_slot' \| 'external_import'`**：一律**强制重置 `idleAnchorMs = nowMs`** 并立即覆写 `wuxia_auto_meta_v1`（彻底杜绝重开新角色继承旧角色残留 `localStorage` 锚点冒领 8 小时潜能，以及读 7 天前备份档或导入 `WXM1` 凭空刷挂机）；<br/>· **`'auto_slot'`**：若旧档含非空 `state.offlineSession`，一次性折算调 `RESOLVE_IDLE`（置 `offlineSession = null`）后立刻设 **`idleAnchorMs = nowMs`**（绝不再用 `saved_at` 二次结算）；否则取 `Math.max(validExtAnchorMs ?? validSavedAtMs ?? nowMs, matchedLocalMetaAnchorMs)`（非法/`NaN`/未来时间戳一律安全回退 `nowMs`）。 |
| **边界 6 · 分层时钟回拨保护** | `Date.now()` 为 UTC 毫秒天然免疫跨时区/DST；非有限数或 `< 0` 归零重锚；<br/>· 轻微负漂移 **`-300s <= rawElapsedSec < 0`**：静默 `0` 收益且**不倒退** `idleAnchorMs / maxSeenWallMs`；<br/>· 明显倒退 **`rawElapsedSec < -300s`**：吐 1 条温和提示、`0` 收益，以 `Math.max(idleAnchorMs, maxSeenWallMs)` 锁高水位直至真实时钟追平。 |

### 3.3 引擎协议、CLI 同构映射与 `clock.ts` 原地瘦身（`AFK-CR-05` & `CONV-PLAN-E-05`）`[设计定案]`

| 模块与文件 | 变更内容（极简低开发难度） | 兼容与洁净保障 |
|---|---|---|
| [clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts) | 整块移除旧 `validateOfflineStart`（76 行）与旧 `resolveOfflineSession`（197 行），原地替换为 `~65` 行 O(1) `resolveWallIdleInPlace` + 8 行旧 `offlineSession` 兼容映射（同步清理 `engine/src/index.ts` 旧导出保障 Tree-shaking） | 经 WSL `gzip -9 -c` 实测，仅删 `resolveOfflineSession` 即立省 **`-847 B`**，整块替换净省 `~-550 ~ -700 B` |
| [cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts) & [batch.ts](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts) | ① `practiceSkillInPlace` 升级为 `1.5x` 专项演武（耗 `1` 潜能）；② 新增 `~25` 行 `studyPotSkillInPlace`（硬锁 `allow_practice && !is_basic`、`MAX_STUDY_TICKS = 20_000`、单条 `recentLogs`）；③ `meditateFpInPlace` 支持显式 `mode?: 'breakthrough' \| 'condense' \| 'refill'`（默认 `'breakthrough'` 严守 `0` 潜能原子步进，前端走 `runInstantBatch` 解析步进直冲 `fullFp`）；④ `meditateMpInPlace` 缩为 5 行拒绝桩 | 100% 兼容 `stepBatch(maxSteps: 2/10)` 与 `cli-golden-replay` `打坐 12`；单删 `meditateMpInPlace` 实测省 **`-370 B`** |
| [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L670-L715) | `spar_win` 与师长/高阶前辈 `spar_loss`（`round >= 3`）统一调 `~40` 行 `grantSparMasteryInPlace`（同人 `300s` 虚拟冷却写 `state.vars['spar_cd_' + npc.id]` + 初阶平滑下限 + 逐级防越墙） | 0 新增命令、0 新增按钮、0 Schema 变更 |
| [protocol-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts)、[engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts)、`parser.ts` | 新增 `RESOLVE_IDLE { elapsedSec }`（显式置 `next.offlineSession = null`）、`STUDY_POT_SKILL { skillId }`、`AUTO_RECOVER`；`MEDITATE_FP` 增可选 `mode`；`parser.ts` 与 CLI 帮助表同步移除 `冥思/闭关/出关`，新增 `调息 -> AUTO_RECOVER`、`研习 <武学> -> STUDY_POT_SKILL`、`凝气 -> MEDITATE_FP { mode: 'condense' }`，保留 `打坐 -> MEDITATE_FP { mode: 'breakthrough' }` 与 `RECOVER_HP`/`HEAL_INJURY` | Web 与 `@wuxia/cli-runner` 100% 同构；严禁修改 `save.ts` `REQUIRED_SKILL_SLOTS` 与 `REQUIRED_PLAYER_NUMERIC_FIELDS` |

### 3.4 与支柱二 UI 的精确交互挂点对齐清单（`<= 4` 字纯武侠短标题，闭环 `CONV-D1-03` & `CONV-D1-04`）`[设计定案]`

彻底去除 `1.5倍效` / `专项2倍效` / `通用1倍` 等手游数值公式腔，确保 `360×780 @ 21px` 零截断、零折行，与 [v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md) 100% 同步：

1. **离屏归来主舞台摘要（1 行纯文字，0 弹窗，带条件恢复尾注）**：
   - 满血满内离屏归来：
     `离屏历练（2时15分）：潜能 +96 · 经验 +120 · 银两 +45两（自动结算 · 不增年岁）`
   - 本次离屏实际恢复了外伤或内力（无内伤）：
     `离屏历练（2时15分）：潜能 +96 · 经验 +120 · 银两 +45两 · 气血内息已调匀（自动结算 · 不增年岁）`
   - 仍余内伤时尾注加 `· 尚余内伤`；触及封顶时括注 `已达 8 小时封顶 · 不增年岁`。
2. **人物页资粮行（1 行 3 元正交，恒显不跳动）**：
   - `经验 X · 潜能 Y · 银两 Z 两`（`gold === 0` 亦稳显 `银两 0 两`）。
3. **`[休整]` 抽屉（极致 2–3 行 + 1 行静默注脚，左标题严守 `<= 4` 字）**：
   - 第 1 行：**`一键调息`** · 副标 `全复气血与内力`（`AUTO_RECOVER`，`0` 潜能，含免费回内）
   - 第 2 行（有门派内功且 `maxfp < fullFp` 时显示）：
     - 安全静地且无内伤：**`打坐冲关`** · 副标 `免潜破境 · 上限 A→B`（`MEDITATE_FP { mode: 'breakthrough' }`，经 `runInstantBatch` 一键直冲 `fullFp`）
     - 险地或身负内伤：**`潜能凝气`** · 副标 `耗 X 潜能 · 不增岁`（`MEDITATE_FP { mode: 'condense' }`；潜能为 0 时灰显 `回安全区无伤可免费打坐`）
   - 第 3 行（仅客栈/卧榻显示）：**`客栈宿歇`** / **`卧榻小憩`** · 副标 `免费全复伤内` / `免费复外伤内力`
   - 底部注脚：`离屏自动历练攒潜能（封顶 8h · 不增年岁）`
4. **`skills` 武学页单卡（主钮严守 `<= 4` 字不折行，心法去死按钮）**：
   - 页顶统一显示 **`武学（潜能 X）`** + 2 档 **`[一键学满 / 升1级]`**；
   - `allow_practice === true && !is_basic` 门派招式仅展示 **1 枚 4 字主钮**：
     - 满足演武 4 条件时：**`演武专练`**（`PRACTICE_SKILL`，卡片下方浅注 `演武省三成潜能`；若 `pot === 0` 则灰显提示 `潜能不足，可切磋喂招或历练获取`）；
     - 未满足演武 4 条件但满足 `lv < basicLv && exp >= expGate` 时：**`潜能研习`**（`STUDY_POT_SKILL`，浅注 `通用直升 · 疗伤配兵后演武更省`）；
   - `allow_practice === false && !is_basic` 门派内功心法（如《归元吐纳功》）：**移除演练按钮**，仅显示浅字 `须向师长请教`。
5. **NPC 抽屉（0 新增按钮）**：
   - 师承区标题：`请教武艺（潜能 X）`（`LEARN_SKILL`，默认 `一键学满` / `升1级`）；
   - **`切磋`** · 副标 `无损喂招`（`START_COMBAT(spar)`，`0` 潜能专练主攻招式，含师长 `>=3` 合惜败指点与同人 1 时辰冷却）。
6. **创角页联动同步**：配合支柱二清零茅山/万兽，将 `颖悟` 预设微调为 `{ str: 16, agi: 18, int: 25, bon: 21 }`（兼契玄真观与逍遥散人）。

---

## 四、待用户拍板的 3 个轻量数值/命名口径

以下 3 项均不影响底层架构与 `SaveEnvelope v1` 兼容（改任一项仅需改动 `1 ~ 15` 行配置或文案），请用户在施工前轻点确认：

| # | 拍板议题 | 默认推荐项 | 备选项 | 切换成本 |
|---:|---|---|---|---|
| **1** | **离屏挂机单次封顶时长** | **`8 小时`（`28,800s`）**——对齐现网 [balance.yaml#L65](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L65)，契合上班/睡眠周期 | **`12 小时`（`43,200s`）**——更照顾轻度碎片玩家，早晚各收一次零溢出 | 改 `balance.yaml` 1 行数值 |
| **2** | **唯一核心通用成长资源主命名** | **`潜能`**（配 **`经验`** + **`银两`**）——100% 承袭《英雄坛说》原词与现网全仓文案，零撞词 | **`武学修为`**（简写 `修为`）——更贴近现代手游语感，但须同步改现网“内力修为”避免撞词 | 仅改前端与引擎提示文本 |
| **3** | **武学页 `[演武专练]` 消耗口径** | **推荐（省三成潜能）**：齐备 4 项武侠门槛后，耗 `1` 潜能产出 **`1.5x`** 进度（较通用请教/潜能研习省 `~33%` 潜能）；`pot === 0` 时可走 `0` 潜能 `[打坐冲关]` 与 `[切磋]` 喂招，零死锁、零废死按钮 | **怀旧（`0` 潜能演武）**：保留经典 `PRACTICE_SKILL` `0` 潜能演练（`STUDY_POT_SKILL` 仅用于条件未齐时应急），代价是内力达标后门派招式不再消耗通用潜能 | 改 `cultivation.ts` ~10 行 |

---

## 五、证据分层与后续动作

- **明确结论 `[已验证]`**：
  1. 保留 `PlayerState` 既有数值字段并收敛为「`气血 / 内力 / 潜能 / 经验 / 银两`」5 元正交体系，可在 `SaveEnvelope.schema_version = 1` 零升版前提下 100% 原生兼容所有旧存档与 `WXM1` 密令；
  2. 经 PowerShell 与 JS 精确算术复核，4 阶段（`r = 0, 6, 12, 24`）离屏挂机与手动通用历练稳定保持 `9.7x ~ 14.6x` 差距，`[演武专练]` 稳省 `32.4% ~ 32.8%` 潜能，回调后的 `[切磋]` 喂招（`0.25 * potPerHour` + 同人 `300s` 虚拟冷却 + `round >= 3` + 师长惜败 `50%`）既消灭了 `anping_demo` `Lv 5..25` 死区，又彻底封死 6 秒宏刷漏洞；
  3. 安全静地无内伤 `[打坐冲关]` 恢复为默认 `0` 潜能原子步进（前端 `runInstantBatch` 一键直冲）并拆分 `MEDITATE_FP { mode?: 'breakthrough' | 'condense' | 'refill' }`，彻底根除 `potential === 0` 死锁、野外误烧潜能与既有 `stepBatch` 单测冲突；
  4. 补齐“前台非只读行动刷新 `idleAnchorMs = nowMs` + `hidden/pagehide` 只 flush 不改锚点 + `enterPlayingWithState` 4 类来源初始化 + `RESOLVE_IDLE` 显式置 `next.offlineSession = null`”4 条完备不变量，彻底闭合全部时钟与多页签边界。
- **待验证项 `[待核]`**：
  - **Wave 1 + Wave 2 合并后的精确 `dist-pwa/assets` GNU `gzip -9` 字节数**：**[待核]** 最小核验条件为 `pnpm build:pwa` 实算 `< 153,600 B`（注：`cr-engineering` 已在 WSL 对现网产物实测仅删 4 块连续死代码即实省 `-1,570 B`，为终版预估提供了强实证支撑）；
  - **安平镇首小时真机路径与 `360×780 @ 21px` 排版验真**（含 `pot === 0` 免费打坐、找周教头撑 3 合惜败喂招、`<= 4` 字短标题不截断/不折行、归来条件恢复尾注）：**[待核]** 最小核验条件为 Wave 1 引擎单测与 Wave 2 `viewport-smoke` 实测截图全绿。
- **后续动作**：
  - 与 `@mobile-architect` 同步确认双稿 100% 闭环全部 CR Round 1 发现后，联合提请 `@cr-domain` 与 `@cr-engineering` 进入 **CR Round 2** 终审签收。

---

## 六、CR Round 1 双模型独立审查修订闭环追踪表

| CR 编号 | 审查员与级别 | 核心问题摘要 | 本文档闭环落点 |
|---|---|---|---|
| `CONV-D1-01` & `CONV-PLAN-E-02` | `cr-domain` [P1]<br/>`cr-engineering` [P0] | 方案 3A 导致 `potential === 0` 时有内功打不了坐（与 `AUTO_RECOVER` 指引自相矛盾）、`MEDITATE_FP` 无 `mode` 致野外免费回内失效/误烧潜能、单步直冲击穿 `stepBatch(maxSteps: 2/10)`；`STUDY_POT_SKILL` 漏 `allow_practice` 锁 | 显式撤回旧 3A 默认方案；§2.3 环节三确立 `MEDITATE_FP { mode?: 'breakthrough' \| 'condense' \| 'refill' }`，默认安全无伤 `[打坐冲关]` 为 **`0` 潜能**且保单步原子步进（前端 `runInstantBatch` 一键直冲），`refill` 永免潜能回内，`condense` 显式走通用潜能速冲；§2.3 环节二硬锁 `STUDY_POT_SKILL` 仅限 `allow_practice && !is_basic`，心法卡删演练钮改 `须向师长请教` |
| `CONV-D1-02` & `CONV-PLAN-E-01` | `cr-domain` [P1]<br/>`cr-engineering` [P0] | `grantSparMasteryInPlace` 既在 `anping_demo` `Lv 5..25` 因 `maxfp >= effLv*10` 与 `0.6x` 锁造成全镇 0 目标死区，又在中后期因 `1 场 = 1h` 挂机当量 + 无冷却构成 6 秒 `600x` 宏刷漏洞，且 `round >= 2` 存在后手 2 下盲区 | §2.3 环节二 #3 回调至 `max(12, round(0.25 * potPerHour))`、新增 `state.vars['spar_cd_' + npc.id] = virtualTimeSec + 300` 纯虚拟时钟同人冷却、收紧秒杀锁至 `c.round >= 3`；同时增设师长/前辈撑 `>=3` 合惜败 `50%` 心得、`playerComposite <= 6` 平滑允许 `enemyComposite >= 1`、切磋内力门槛柔和至 `effLv * 5`，并重算 4 阶段表 |
| `CONV-PLAN-E-03` | `cr-engineering` [P1] | 前台活跃操作未刷新 `idleAnchorMs` 导致打怪 1h 切屏 5s 双领离屏收益；`startNewGame`/旧档缺初始化契约；`r=0` 满 1 潜需 `100s/164s` 与“满 1 分钟”文案错位 | §3.2 补齐 4 条状态机完备不变量（前台非只读行动前检补结并刷新 `idleAnchorMs = nowMs`、`hidden/pagehide` 只 flush 不改锚点、`enterPlayingWithState` 4 类来源初始化表、旧档 `offlineSession` 折算后立置 `nowMs` 且 `RESOLVE_IDLE` 显式置 `next.offlineSession = null`）；§2.2 与 §3.4 修正静态注脚与 `r=0` `100s/164s` 实算边界 |
| `CONV-D1-03` | `cr-domain` [P1] | 按钮文案带手游公式腔（`专项2倍效`/`1.5倍效`/`通用1倍`），`360px @ 21px` 必然挤压截断 `.rest-cmd-meta` 与挤折 `skills` 单卡按钮 | §3.4 全面收敛为 `<= 4` 字朴素纯武侠短标题（`一键调息`/`打坐冲关`/`潜能凝气`/`客栈宿歇`/`演武专练`/`潜能研习`/`切磋`）+ 人话短副标（`免潜破境`/`省三成潜能`/`无损喂招`） |
| `CONV-D1-04` | `cr-domain` [P1] | `RESOLVE_IDLE` 自动回满外伤/内力在归来摘要失声；删 `sect_tianshi` 后 `颖悟` 预设失配 | §2.2 与 §3.4 新增条件尾注 `· 气血内息已调匀` / `· 尚余内伤`（满态零多余字），并同步记入创角 `颖悟` 预设调整为 `{16, 18, 25, 21}` |
| `CONV-PLAN-E-05` & `E-06` | `cr-engineering` [P2] | `STUDY_POT_SKILL` 需步数熔断与单条日志、`parser.ts` CLI 同构映射、`localStorage` 沙箱 `try/catch` 容错、清理 `index.ts` 旧导出 | §2.3 环节二、§3.2 与 §3.3 全部显式锁定（`MAX_STUDY_TICKS = 20_000`、单条 `recentLogs`、`调息/研习/凝气` CLI 映射、`try/catch` 容错、`index.ts` 旧导出清理） |
