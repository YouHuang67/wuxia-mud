# 《武侠文字坛（wuxia-mud）》全项目单一真理源全景总纲（MASTER BLUEPRINT）

> **最高权威声明（Single Source of Truth）**：本文档为《武侠文字坛（`wuxia-mud`）》全项目**唯一最高优先级架构、玩法、数值、UI 与发布总纲**，正式统合并取代此前分散在 8 份历史研究/规划文档、封存审计台账 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md) 及多轮演进讨论（含 `#328 / #329 / #330` 持续性周天成长挂机定案）中的全部冲突或过度发明条款。凡既有文档与本总纲存在任何口径差异，**一律以本总纲为准**。  
> **最高设计宪法（三层本源定锚）**：**基础数值总体框架忠实贴近《英雄坛说》，仅在其上补充「持续周天挂机 + 游戏性友好设计」，以及「奥卡姆剃刀原则的交互与纯文字 UI」**——不做脱离原版骨架的过度发明，彻底剥离饱食/饮水、茅山法术/法力、兽王变身与现代恶搞，用低开发难度、可长期扩展的数据驱动架构打造 100% 纯离线、零图形、零氪金的纯传统武侠文字 RPG。  
> **红线声明**：100% 洁净室独立原创；0 Emoji 及杂项符号；0 SVG / 0 Canvas / 0 图形进度条；雷打不动保持 4 底部页签（`江湖 / 武学 / 行囊 / 更多`）；`SaveEnvelope v1` 零升版 100% 兼容老档与 `WXM1` 密令；代码包 `dist-pwa/assets` 严守 GNU `gzip -9 < 153,600 B`（`150.00 KiB`）；本规划校准波次 **0 业务源码修改、0 Git 写操作**。

---

## 目录

1. [项目现状全景基线（一手实码三态核对）](#一项目现状全景基线一手实码三态核对)
2. [三层收敛核心架构（英雄坛数值本源 · 持续周天挂机与友好修补 · 奥卡姆剃刀 UI）](#二三层收敛核心架构英雄坛数值本源--持续周天挂机与友好修补--奥卡姆剃刀-ui)
3. [跨旧规划文档冲突清零、权威层级与 10 条防错读红线](#三跨旧规划文档冲突清零权威层级与-10-条防错读红线)
4. [低开发难度四阶段发布路线图、`v0.1.2` 终版施工单与长期维护铁律](#四低开发难度四阶段发布路线图v012-终版施工单与长期维护铁律)
5. [全项目唯一统一用户拍板卡（4 项轻量开关）](#五全项目唯一统一用户拍板卡4-项轻量开关)
6. [证据分层与待核项](#六证据分层与待核项)

---

## 一、项目现状全景基线（一手实码三态核对）

经逐文件核对当前仓库 `HEAD`、5 份 `package.json`、[save.ts#L13](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L13)、[BOARD.md](file:///D:/projects/wuxia-mud/workspace/BOARD.md) 与 `apps/mobile-web/dist-pwa/assets/*`，全项目物理状态严格划分为以下三层 **`[已验证]`**：

| 层级状态 | 物理坐标与基线内容 | 关键实测指标与遗留事实 |
|---|---|---|
| **1. 线上已发布生效**<br/>*(GitHub Pages 现网)* | `v0.1.1` · `HEAD === origin/main === 6f2bc57`<br/>· 冻结演示包 [anping_demo](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml)（`3` 节点、`2` NPC）、[basic-skills.yaml](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml)（`8` 武学）、[common-items.yaml](file:///D:/projects/wuxia-mud/content/core/common-items.yaml)（`6` 物品）<br/>· 已落盘 `NodeDef.rest_spot`、15 项引擎排雷（`AUD-01..15`）、聚焦主舞台 `stageBlocks`、Workbox `sha256` SRI 护栏 | 当时 `dist-pwa/assets` GNU `gzip -9 =` **`153,081 B`**（余 `519 B`）；`packages/engine` 100% 确定性无 DOM 无 Node 依赖 |
| **2. 本地工作树已验收封存待发布**<br/>*(`/ws` `20/20 Sealed 0444`)* | 已完成 `20261229_v012_check_update_btn` 双签封存：[PureTextOverlaySheet.tsx#L1132-L1172](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L1132-L1172) 与 [updateCheck.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/updateCheck.ts) 已落盘纯文字版本号与「检查更新 / 立即切换」按钮 | · 当前实测 `dist-pwa/assets` GNU `gzip -9 =` **`153,584 B / 153,600 B`**（仅余 **`16 B`**！）<br/>· **实码尚未改造项**：[naming.yaml#L86-L110](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L86-L110) 仍存 9 派（含茅山/万兽）；食水扣减、肉包/清水/老水井、旧 `25%` 串行命中与旧手动闭关均仍在现网运行；5 份 `package.json` 为 `"0.1.1"`，而 [save.ts#L13](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L13) `ENGINE_VERSION` 仍滞留在 `'0.1.0'`（须于 `v0.1.2` 封板同步升 `'0.1.2'`） |
| **3. 待施工发布队列**<br/>*(本总纲统一指导)* | **`v0.1.2`**（近期立即施工：纯武侠收口 + 体验大修 + 持续周天心法挂机 + 6 屏减法）→ **`v0.2.0 / M1`**（安平古镇 12 节点 15 NPC + JSON 外置双预算解耦 + Tier B 便捷操作）→ **`v0.3.0 / M2`**（首批 3 大纯武侠门派 + 散人初阶）→ **`v0.4.0 / M3`**（余下 3 派 + 剑炉神兵 + 六寨 + 六碑三结局） | 经大减法与本源去过度发明对冲全部新增后，`v0.1.2` 终版预测包体反而降至 **`152,134 ~ 153,224 B`（`148.6 ~ 149.6 KiB < 150.00 KiB`）**；`v0.2.0 / M1` 外置 `wuxia-world.<hash12>.json` 后代码包立回 **`~136 KiB`** |

---

## 二、三层收敛核心架构（英雄坛数值本源 · 持续周天挂机与友好修补 · 奥卡姆剃刀 UI）

### 2.1 第一层 · 忠实贴近《英雄坛说》基础数值总体框架 `[设计定案]`

本层完整保留《英雄坛说》经数十年验证的经典纯传统武侠数值骨架与修炼节奏，**不造复杂新体系、不扭曲原版核心公式**：

1. **经典核心数值公式与成长骨架（与现网引擎源码 100% 保持原味）**：
   - **先天四维（总和 `80`）**：`str`（膂力：`外攻·招架`）、`agi`（身法：轻功闪避与出手次序）、`int`（悟性：请教/演武进度与周天微幅加成，配《读书识字》每 10 级 `+1` 后天悟性）、`bon`（根骨：内力上限与气血基础）；辅以容貌、福缘、年岁与**道德 `128` 中轴**；
   - **经典武学三门槛与 50 档武艺评价**：完整保留有效等级 **`floor(basic / 2) + special`**、实战经验墙 **`exp >= floor(lv^3 / 10)`**、武学熟练升级门槛 **`(lv + 1)^2`**、以及从 `0 不堪一击` 攀升至 `49 返璞归真` 的 50 档武艺评价；
   - **回归原版 `0` 潜能专项修炼**：彻底撤销此前过度发明的“演武耗 1 潜能换 `1.5x`”与“切磋喂招”变形规则——条件齐备时，**`[打坐冲关]`（安全无伤）与 `[演武练功]`（[cultivation.ts#L263-L395](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L263-L395) 仅删食水守卫，保留原版无内伤/兵器/基本功与经验墙/内力上限 4 项约束）严格维持英雄坛原汁原味的 `0` 潜能消耗**，天然成为“条件齐备、主动专精即省下全部通用潜能”的经典循环！
2. **不可再减的 5 元正交资源表（`SaveEnvelope v1` 1:1 零破坏映射）**：
   彻底砍除饱食/饮水（`food/water`）与法力/法点（`mp/maxmp/mpPlus`）的机制与 UI（仅在 `PlayerState` 静默保留有限数值字段以保 [save.ts#L201,#L213](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L201) 校验 100% 兼容老档），全游戏永久收敛为 **5 个职责严格正交的资源**（全仓战报、人物页、门槛报错、周天摘要 100% 统一用词，绝不再混用“阅历/纹银”）：

   | 维度 | 规范显示名（简写） | 核心职责 | `SaveEnvelope v1` 映射 |
   |---|---|---|---|
   | **即时态** | **气血**（`血`） | 三层结构 `hp <= maxhp <= fullHp`，区分外伤（吸气/调息/肉包）与内伤（疗伤/金创药/客栈宿歇） | `player.{hp, maxhp, fullHp}` |
   | **即时态** | **内力**（`内`） | 双层结构 `fp <= maxfp <= fullFp`，驱动绝招、加力 `fpPlus`、调息回血与轻功飞渡 | `player.{fp, maxfp, fpPlus}` |
   | **成长态** | **潜能**（唯一核心通用成长资源） | 挂机与历练产出的通用成长燃料：主投师承 `[请教]`，条件未齐/险地应急时支持 `[潜能研习]` 与 `[潜能凝气]` | `player.potential` |
   | **成长态** | **经验**（全称 `实战经验`） | 只增不耗的全局阅历标尺：决定武学等级墙 `exp >= floor(lv^3/10)`、`fullFp` 经验项与 `kf_power` | `player.exp` |
   | **经济态** | **银两**（单位 `两`） | 独立市井货币：买药买装、按级交《读书识字》束脩、奇遇换物、剑炉重铸与古刹行善 | `player.gold` |

3. **100% 纯传统武侠阵营边界与五步经典主循环**：
   - 彻底删除 `sect_wanshou`（万兽山庄）与 `sect_tianshi`（茅山·天师道），永久保持 `0` 门 `magic` 法术武学，锁定 **6 大纯传统武侠门派 + 逍遥散人（共 `7` 支流派）**——`玄真观`（云台山）、`八卦门`（北境堡寨）、`凌雪剑派`（寒玉山寨）、`花间阁`（栖霞峰）、`赤莲教`（五指山）、`玄影门`（东海孤岛）与 `逍遥散人`（四海云游，凭《读书识字》研读奇书残卷自成一家）。
   - 单周目 20–35 小时五步经典闭环（零注水空屋、零红点任务追踪）：
     ```mermaid
     flowchart LR
         S1["1. 安平起步 (v0.2.0 / M1)\n12节点15人物 · 武馆筑基\n书院识字 · 连锁奇遇 · 善恶悬赏"]
         S2["2. 六派或散人 (M2~M3)\n门派三幕弧光: 入室->试炼->掌门\n或逍遥散人集残卷博采众长"]
         S3["3. 五十档武艺攀升\n0不堪一击 -> 49返璞归真\n五槽配招 · 8槽兵甲 · 道德128分化"]
         S4["4. 剑炉铸剑与六岭除恶 (M3)\n四兵试炼自铸神兵\n六大精英寨主连战验构筑"]
         S5["5. 六碑三结局与11评语 (M3)\n切磋六派掌门集玄岳古碑\n归墟古坛触发正道/入魔/自在终局"]

         S1 --> S2 --> S3 --> S4 --> S5
         S3 -. "持续周天攒潜能 + 主动历练/演武/打坐\n优化构筑挑战更高目标" .-> S2
         S5 -. "通关留档游历或换门派重开" .-> S1
     ```

---

### 2.2 第二层 · 仅补充「持续周天挂机 + 游戏性友好设计」 `[设计定案]`

在忠实保留第一层数值骨架的前提下，本层**克制且精准**地只做两件事：① 补齐适合手机碎片时间的全天候持续周天成长挂机；② 修补原版坏体验、恶性 Bug 与卡手门槛。

#### ① 持续周天成长挂机（慢 · 心法/读书加成）vs 手动历练（快 `7.1x ~ 12.4x`）
显式废除旧版“手动进出闭关”模态锁与“仅离屏计挂机、前台操作重置抹平锚点”的旧稿，唯一采纳经 `#328 / #329 / #330` 独立对抗 CR 通过的**全天候持续周天模型**：

1. **零硬编码门派 ID 的声明式心法 Schema 扩展**：
   - 在 [packages/content-schema/src/types.ts#L573](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L573)（`SkillDef`）与 [schemas.ts#L817-L858](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L817-L858)（`SkillDefSchema`，`.strict()`）新增 **1 个可选字段**：
     ```ts
     idle_rate_bonus: z.number().min(0).max(0.5).optional()
     // 附加 .refine(s => s.idle_rate_bonus === undefined || (s.slot_category === 'force' && !s.is_basic))
     ```
   - 阶梯配值（`0` 硬编码门派 ID）：未配心法 `0`；城镇入门 [content/core/basic-skills.yaml#L147](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml#L147) `skill_guiyuan_force`（归元吐纳功）= **`0.15`**；六派刚猛/外家/刺杀心法（镇岳吐纳功、赤莲护元功、寒玉心经、沧溟潜息功）= **`0.25`**；道家/养气/散人心法（两仪归元功、芳华养气诀、太和养元功）= **`0.30`**。
2. **三因子极简闭式公式（`O(1)`、0 循环、0 RNG、银两防通胀隔离）**：
   - 境界基底（`r = derived.realmIndex ∈ [0, 49]`，`tier(r) = 1 + 0.45*r + 0.04*r^2`，`pace = (paceMode === 'fast') ? 1.0 : 0.6`）：
     ```text
     basePot/h  = 28 * tier(r) * pace
     baseExp/h  = 36 * tier(r) * pace
     baseGold/h = 20 * (1 + 0.25 * r) * pace
     ```
   - 心法运转加成（**必守 `ZHOUTIAN-CR-02` 退化守卫**：强判 `Boolean(forceSlot.activeSkill && !forceSlot.activeSkill.is_basic && forceSlot.specialLevel > 0)`，严防 [stats.ts#L115-L125](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L115-L125) 仅学基本内功退化泄漏加成）：
     ```text
     M_force = (已配门派内功 && specialLevel > 0)
       ? 1 + min(0.95, idle_rate_bonus + forceEffLv / 360)
       : 1.0
     M_int   = 1 + min(0.20, max(0, derived.int - 14) * 0.004)   # 含《读书识字》后天悟性
     M_idle  = min(2.15, M_force * M_int)                        # 全周期总倍率硬封顶 2.15x
     ```
   - 最终产出（**银两防通胀隔离，严禁乘 `M_idle`**）：
     ```text
     potPerHour  = round(basePot/h  * M_idle)
     expPerHour  = round(baseExp/h  * M_idle)
     goldPerHour = round(baseGold/h)
     ```
   - **五条绝对禁产红线**：① 绝不产奇遇道具、`key_item`、武学秘籍、门派功绩或六块古碑；② 绝不跑真战斗、不改 NPC 生死与道德；③ 严格冻结年岁（`offline_advances_age: false`，单次硬封顶 `balance.yaml#L65` `offline_cap_sec: 28800` = `8h`，备选 `12h`）；④ 绝不白洗内伤（`maxhp < fullHp` 不变）；⑤ **银两严禁乘 `M_idle`**。
3. **四阶段 6 档精确机算核验表（`fast 1.0x` 基准，`[已验证]`）**：

| 成长阶段（代表心法与属性） | `M_force / M_int / 总倍率` | `1h` 周天产出（潜/经/银） | `8h` 封顶产出 | 手动 / 挂机优势 |
|---|---:|---|---|---:|
| ① 新手无心法（`r=0, eff=0, int=20`） | `1.00 / 1.024 / 1.02x` | `29 / 37 / 20两` | `232 / 296 / 160两` | 潜 `12.4x` · 经 `16.2x` |
| ① 新手《归元吐纳功》`Lv5`（`r=0, eff=5, +0.15`） | `1.16 / 1.024 / 1.19x` | **`33 / 43 / 20两`** | `264 / 344 / 160两` | 潜 `10.9x` · 经 `14.0x` |
| ① 武馆修满《归元吐纳功》（`r=2, eff=50`） | `1.29 / 1.036 / 1.34x` | `77 / 99 / 30两` | `616 / 792 / 240两` | 潜 `7.1x` · 经 `9.1x` |
| ② 入门六派《两仪归元功》（`r=6, eff=90, +0.30, int=26`） | `1.55 / 1.048 / 1.62x` | `234 / 301 / 50两` | `1,872 / 2,408 / 400两` | 潜 `7.7x` · 经 `10.0x` |
| ③ 二师《镇岳吐纳功》（`r=12, eff=180, +0.25, int=32`） | `1.75 / 1.072 / 1.88x` | `639 / 821 / 80两` | `5,112 / 6,568 / 640两` | 潜 `7.5x` · 经 `9.7x` |
| ④ 宗师《两仪归元功》（`r=24, eff=270, +0.30, int=46`） | `1.95 / 1.128 / 2.15x 顶` | `2,097 / 2,697 / 140两` | `16,776 / 21,576 / 1,120两` | 潜 `7.2x` · 经 `8.2x` |

4. **模 `3600` 零误差状态机与 `ZHOUTIAN-CR-01..04` 四把工程硬锁（100% 纯离线、0 后台定时器、0 耗电）**：
   - **引擎纯确定性零 `Date.now()`（`AFK-CR-01`）**：`GameState` **严禁存任何墙钟时间戳或余数**；真实状态全存于壳层 **`SaveEnvelope.extensions.wallIdle`**（位于 `state` SHA-256 之外）与同步 `<128 B` `try/catch` 保护的 `localStorage['wuxia_auto_meta_v1']`：
     `{ eventSeq, lastTickWallMs, maxSeenWallMs, carry: [remPot, remExp, remGold], combatEntryRates?, tabId }`；
   - **三元独立固定分母 `3600` 定点余数（`0` 误差证明）**：对 $k \in \{\text{pot}, \text{exp}, \text{gold}\}$ 独立维护整数 $\text{rem}_k \in [0, 3599]$（单位：`1/3600` 资源），结算 $\text{acc}_k' = \text{rem}_k + R_k \cdot t_{\text{cap}}$、$\Delta_k = \lfloor \text{acc}_k' / 3600 \rfloor$、$\text{rem}_k' = \text{acc}_k' \bmod 3600$；正常连续推进 `lastTickWallMs += rawSec * 1000` 保留亚秒毫秒（仅触及 `offline_cap_sec` 封顶或新档/手动槽/回拨重置时直接对齐 `nowMs`）。**1 秒点 60 次与 60 秒点 1 次误差严格为 `0`**，永不因 `pot` 出账吞掉 `gold` 进度，且已按旧倍率固化的 `rem_k` 天然免疫后续切心法回溯放大！
   - **触发入口与 `ZHOUTIAN-CR-01A` 防按钮死锁**：每次非只读命令（含 `EQUIP_SKILL` 前置防切心法回溯）、`runInstantBatch`、**打开覆盖页 `setActiveOverlay(tab !== null)`、打开抽屉 `toggleQuickDrawer(next !== null)`**（根治 `pot === 0` 亮屏久置后禁用 `<button>` 点不动死循环）、`visibilitychange -> visible`、`pageshow`、`loadFromSlot('auto')` 均按旧状态静默先跑 `computeIdleTick`；
   - **`ZHOUTIAN-CR-03` 零进位微点击免克隆守卫**：前台 `1~3s` 高频操作若三项整数增量全为 `0`（且 `rawSec < 60`），壳层仅更新内存与 `localStorage` 的 `lastTickWallMs` 与 `carry`，**不调 `step(RESOLVE_IDLE)`、不克隆 `GameState`、不自增 `eventSeq`、不抖动 `virtualTimeSec`、不写 IndexedDB**；有进位且 `rawSec < 60` 时传 `quiet: true, allowVitalRecovery: false` 静默入账零刷屏；`rawSec >= 60` 时落 1 条清爽主舞台摘要（如新手 5 级归元吐纳功离屏 `2时15分`：`周天运转（2时15分）：潜能 +74 · 经验 +96 · 银两 +45两（归元吐纳功 +19% · 不增年岁）`，离屏外伤 `hp=maxhp`、`fp=max(fp, maxfp)` 附条件尾注 `· 气血内息已调匀` / `· 尚余内伤`，绝不洗内伤）；
   - **`ZHOUTIAN-CR-01B` 战斗静默 + 战后封顶延后结算**：进战瞬间记录三元整数 `combatEntryRates: [potH, expH, goldH]`；战中（含 `post_combat_choice`）绝对禁止调 `RESOLVE_IDLE`（零战中偷回血、零战中拉高 `kf_power`）；退战回到探索态瞬间立即按 `maxRates: combatEntryRates`（取进/退战三项 `Math.min`，同时封死战中切心法与切招升境界两类回溯套利！）+ `allowVitalRecovery: false`（禁逃跑洗战伤）延后入账；对话中（`activeDialogue !== null`）同理延后至退对话瞬间结算（和平场景允许 `allowVitalRecovery: true`）；
   - **`ZHOUTIAN-CR-04` 多页签同步竞态与回拨/来源隔离**：同步 `dispatchCommand` 检出 `localMeta.eventSeq > committed.eventSeq` 时立刻中止旧页签指令并 `void loadFromSlot('auto')` 同步防覆写；`new_game / manual_slot / external_import` 强制清空 `carry = [0,0,0]` 并重置 `lastTickWallMs = nowMs`；旧档含 `offlineSession !== null` 一次性折算后显式执行 `next.offlineSession = null` 并重锚 `nowMs`；分层时钟回拨 `[-300s, 0)` 静默 `0` 收益不倒退、`<-300s` 温和提示并锁 `maxSeenWallMs`。

#### ② 通用「潜能」与英雄坛原味 `0` 潜专项修炼极简对齐表
| 成长环节 | 原版英雄坛经典路径（`0` 潜省资源，零死锁） | 通用潜能补位路径（条件未齐/险地应急直通） | 严守边界 |
|---|---|---|---|
| **1. 根基/心法/读书** | —（原版须投潜能向师长请教；优先投《读书识字》抬后天悟性，放大全盘请教/演武与周天 `M_int`） | NPC 抽屉 **`请教`**（`LEARN_SKILL`，默认 `一键学满` / `升1级`，`maxSteps: 5000`） | 基本功与心法严守 `allow_practice: false`，`skills` 页删灰显演练钮改浅字 `须向师长请教` |
| **2. 门派招式**<br/>*(`allow_practice && !is_basic`)* | 武学页 **`演武练功`**（`PRACTICE_SKILL`，[cultivation.ts#L263-L395](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L263-L395)，齐备无内伤/兵器/基本功与经验/内力上限 4 项约束即**严格 `0` 潜能**自练，原汁原味省下全部通用潜能） | 条件未齐或嫌奔波时，武学页 **`潜能研习`**（`STUDY_POT_SKILL`，耗潜能直升，不受内伤/兵器/内力苛刻约束卡死）或向师长 `请教` | `STUDY_POT_SKILL` 首行硬锁 `allow_practice && !is_basic` + `MAX_STUDY_TICKS = 20_000` + 单条 `recentLogs`；**彻底取消过度发明的切磋喂招与 `1.5x` 演武耗潜** |
| **3. 内力上限**<br/>*(`maxfp -> fullFp`)* | 安全静地且无内伤默认 **`打坐冲关`**（`MEDITATE_FP { mode: 'breakthrough' }`，**严格 `0` 潜能**原子步进，前端走 `runInstantBatch(maxSteps: 50000)` `<0.8ms` 解析一键直冲 `fullFp`）；回当前内力 `mode: 'refill'`（归 `[一键调息]`）**永免潜能** | 险地或身负内伤时应急切换 **`潜能凝气`**（`MEDITATE_FP { mode: 'condense' }`，每潜 `max(3, floor(bon/7))`、`0s` 不增岁一键速冲） | 彻底根除 `pot === 0` 死锁与野外误烧潜能；100% 兼容 `stepBatch(maxSteps: 2/10)` 与 CLI `打坐 12` |

#### ③ 游戏性友好设计清单（仅修坏体验与恶性 Bug，不伤原版数值骨架）
1. **战斗节奏友好化（修掉 `25%` 互闪拖沓：15.5–24 合 → 5–8 合，零新按钮）**：
   - [formulas.ts#L114](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L114) `computeKfPower` 补低阶线性底数 `12 + 3·attr1`（消除 `Lv 0..8` 归零死区，`Lv 210` 占比仅 `0.8%`）；
   - [combat.ts#L307-L370](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L307-L370) 改为单骰三态 **`10·AP : 3·DP : 2·PP`**（同级直击 `66.7%` / 轻功闪避 `20.0%` 纯 `0` 伤 / 招架卸力 `13.3%` 严格 **`0` 内伤** + `25%` 卸力余震 `max(1, floor(base*0.25) - floor(pdef/4))`）；
   - **招架零副作用全周期铁律（闭环 `combat.ts#L445,#L456-L484,#L1002-L1118`）**：单段与多段拆分独立双色 `parry` 分支（`applyFrameAtBeat: true`，返回真实 `COMBAT_TURN.damage`），且凡 `core.outcome === 'parry'` **永不触发点穴定身、缴械、散内、吸血、寒毒等任何命中特效**，不增 `landedCount`；
   - **切磋纯粹回归「无损试招」**：砍除切磋喂招（`grantSparMasteryInPlace`）与冷却状态变量；切磋 `preSpar` 战前快照在全 4 退战出口（`spar_win / spar_loss / COMBAT_FLEE / max_rounds_draw`）**精确赋值还原**（严禁 `Math.max(cur, snap)` 防吸气→收手白嫖），切磋禁吃药并隐藏 `[服药]`，`[收手]` 100% 必成且维持 `result: 'fled'` 不增 `defeatedCount`；战败还阳默认满外伤气血（`maxhp = fullHp; hp = maxhp;`）。
2. **去杂务、去玄幻、去选错性别重开痛点**：彻底移除饱食/饮水扣减、删除茅山/万兽收敛为 6 派 + 逍遥散人、默认取消性别硬锁（同步 `naming.yaml#L14-L15,#L26-L27` 与单测，留拍板项 #3 备选）。
3. **修补原版 12 处恶性 Bug 与软锁**：`tuitionPaidLevel` 按级定额束脩修复《读书识字》按 Tick 扣近亿两 Bug、一代师父防断学、老水井改纯风物防架空客栈经济、M1 `reconcileStateWithRegistry()` 读档自愈、15 项引擎排雷（`AUD-01..15`）已落盘。

---

### 2.3 第三层 · 奥卡姆剃刀交互与纯文字 UI 规范 `[设计定案]`

坚持「框架做减法、操作做压缩、0 图形 0 Emoji、4 底栏雷打不动、高频主钮 `<= 4` 字去公式腔」，严格通过 `360×780 @ 21px` 零截断折行验真：

- **创角页**：清零 [naming.yaml#L86-L110](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L86-L110) 茅山/万兽（留 `7` 支纯武侠与 `gateWarnings` 留口）；`颖悟` 预设调 `{ str: 16, agi: 18, int: 25, bon: 21 }`；`膂力` 改 `外攻·招架`；续游显标 **`【自动卷宗】`** vs **`卷宗其一（定格）`**；主面移除极客 `命数` 按钮（保留确定性默认 `seed = 20261228`）；
- **顶栏与主舞台**：探索顶栏删 4 态食水红字与死 `法` 分支，只留 `[地名] [·暂存待取]` + `[血 X/Y [内伤] · 内 A/B]`；战斗顶栏删 `法` 分支；保留 `V11-W2-D-01` 顶置单 `room_header` 与复访句末 `环顾`（[TextBlockView.tsx#L90-L95](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L90-L95)，严禁在 `formatter.ts` 重复塞 `［细察景物］`）；离屏 `>=60s` 归来自然流式落 1 行周天摘要（0 弹窗）；
- **`[休整]` 抽屉（极致瘦身至 2–3 行 + 1 行实时速率浅注）**：彻底删除 `offline-seclusion-bar`、`quick-offline-btn`、`quick-meditate-mp-btn`、`rest-granularity-cycle` 与食水行；仅留 **`一键调息`**（`AUTO_RECOVER` 7 分支）+ 有门派内功时 **`打坐冲关`**（安全无伤 `0` 潜，`免潜破境 · 上限 A→B`）或 **`潜能凝气`**（险地/带伤，`耗 X 潜能 · 不增岁`）+ 仅客栈/卧榻 **`客栈宿歇 / 卧榻小憩`**；底部 1 行极浅注脚实时展示心法速率：**`周天运转：约 +33 潜能/时（归元吐纳功 +19%）`**（未配心法：`约 +29 潜能/时 · 习得心法可提速`）；激发/更换心法反馈末尾顺附 `周天运转升至约 +X 潜能/时（+Y%）`；
- **战斗底栏、NPC 抽屉与新手零摩擦 QoL**：删 `combat-mp-plus-cycle`；单绝招 `deck.specials.length === 1 && len <= 6` 首行直出（禁拼长 `disabledReason`，[tokens.css#L252](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L252) 补 `nowrap`）；首次习得基础/门派武学或首次装备对应兵器自动激发空槽（`QoL-1/3`）；请教默认 `一键学满 / 升1级` 2 档（`maxSteps: 5000`）；`切磋` 副标简洁为 **`无损试招`**；
- **4 底栏覆盖页（`江湖 / 武学 / 行囊 / 更多` 永久锁死）**：`character` 删食水/法力，恒显 **`经验 X · 潜能 Y · 银两 0 两`** 与 1 行周天速率；`skills` 删 `#L664-L709` 重复 `静修与闭关`（**严保 `#L710-L714` `isInjured` 提示兼容 [storage-and-shell.test.tsx#L232](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L232)**）、UI 隐藏 `magic` 槽（**严禁动 `save.ts#L201` `REQUIRED_SKILL_SLOTS`**）、心法删演练钮改 `须向师长请教`、可演武单卡 4 字主钮在 **`演武练功`**（条件齐备 `0` 潜）与 **`潜能研习`**（条件未齐应急耗潜）间自动切换；`more` 页轻露版本号，`settings` 完整保留已封存「版本号与检查更新」卡片并区分自动/定格卷宗。

---

## 三、跨旧规划文档冲突清零、权威层级与 10 条防错读红线

### 3.1 历史文档权威层级映射表（历史冲突逐行证据见 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md)）

| 文档 | 状态评级 | 仍可查阅的细节内容 | 已由本总纲覆盖/作废的关键旧条款 |
|---|---|---|---|
| **[MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md)**（本文） | **最高权威（SSOT）** | 全项目唯一权威口径、三层本源定锚、施工基线与 4 项统一拍板卡 | — |
| [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md) | **已封存冲突台账** | `DRIFT-01..12` 跨文打架逐行一手实码证据（不可变封存 `0444`） | 其中 `DRIFT-05` 演武 `1.5x` 与切磋喂招 `P_spar`、`DRIFT-08` 旧包体区间及 `DRIFT-12` 原第 2 拍板项已由本总纲本源校准裁撤，以本文为准 |
| [v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md) | **部分过期** | 6 屏逐行减法证据、`U1-U2/U4/U6-U8` 与 13 处测试定位 | `U5` 升级为持续周天；`U3` 裁撤切磋喂招回归纯 `preSpar` 无损试招；Wave 1 Scope 补齐 `content-schema/src` + `basic-skills.yaml`；包体更新为 `152,134~153,224 B` |
| [v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md) | **部分过期** | 5 元资源裁剪证明、三态 `MEDITATE_FP` 与 `STUDY_POT_SKILL` | 获取侧旧 `36/45/20` 仅离屏挂机、演武耗 `1` 潜 `1.5x` 与切磋喂招 `grantSparMasteryInPlace` 均已作废 |
| [m1-extensibility-and-maintenance-architecture.md](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md) | **主体有效** | `bundles.yaml`、`patches.yaml`、外置 JSON、读档自愈、L1-L3 与 CI | 旧 `153,081 B` 基线与 `v0.2` 才删茅山/万兽已提前至 `v0.1.2`；补登 `preSpar?` / `idle_rate_bonus?` / `quest_exchange?` |
| [m1-content-expansion-master-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md) | **部分过期** | 生态取舍、传闻蛛网、三幕门派、44 节点拓扑、59 NPC 配额 | 删茅山/万兽提前至 `v0.1.2`；清除食水干粮假设；`Gate-M5` 随 `10:3:2` 重校；对白拒写四轴笛卡尔积 |
| [m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md) | **部分过期** | 49 门武学、8 槽兵甲梯度、剑炉神兵、`tuitionPaidLevel` 经济总账 | **7 件食水全转脱战回血/回内**；砍除 `flag_p1_tipsy` 与【葛花醒酒丸】；删 `str` 食水卖点；补心法 `idle_rate_bonus`；**`Gate-M5` 重校为同阶 `5..15` 合 / Boss `10..28` 合**；招架零副作用扩至全绝招 |
| [hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md) | **部分已被覆盖** | **Tier B 全部 M1 交互设计**与 Tier C `C1-C5` 剪裁红线 | 旧 4 行 `[休整]`、手动闭关与离线练功及旧包体账本作废 |
| [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) | **已被覆盖** | 已被 `v012-ux` 与本总纲完整吸收 | **严禁施工代理直接照搬**（缺周天挂机、缺删茅山/万兽、缺三态打坐） |
| [08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md) | **部分过期** | 六碑三结局、11 评语、10 奇遇与 Pack 1 12 节点人设初稿 | 旧 `42` 节点、无前缀 NPC ID、老水井喝水、`GameState.customGear`、食水与 `START_OFFLINE` 均已作废 |

### 3.2 关键跨文档冲突统一收口表（M1 食水转型、规模与协议合龙）

1. **M1 全品类茶饭转型定案（覆写 `m1-skills` §2.2 ①，闭环 `DRIFT-02`）**：
   - `food` 类全转脱战外伤补给：`热肉包(10两)` → `hp +45`、`冰糖葫芦(15两)` → `hp +25`（兼奇遇#1）、`桂花米糕(18两)` → `hp +35`（兼奇遇#5）、`行军酱牛肉(45两)` → `hp +120`；
   - `drink` 类全转脱战内力补给（受 [effects.ts#L508-L514](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L508-L514) `case 'fp'`[`L510`] `Math.max(p.fp, p.maxfp)` 严格封顶、`maxfp === 0` 专有提示）或纯时辰酒：`竹筒清水(8两)` → `fp +35`、`云台清露茶(25两)` → `fp +110`、`陈年女儿红(120两)` → 纯 `{ type: 'advance_time', duration_sec: 900, advance_age: true }`（删废弃 `consume_survival` 参数，**砍除 `flag_p1_tipsy` 与【葛花醒酒丸】**）；西街【老水井】在 `anping_demo` 与 `anping_town` 一律为**纯风物叙事 + `add_rumor`**（引擎单测 `fixtures.ts` 独立 Mock 保持不变以覆盖通用 `add_stat/set_stat`）。
2. **全周期规模、AST 原语与 `GameCommand` 终态合龙（闭环 `DRIFT-07 / DRIFT-09`）**：
   - **内容规模锁死**：`v0.1.2` 冻结演示包 `3` 节点 / `2` NPC / `8` 武学（可学上限 `20`）；`M1~M3` 正式世界 **`44` 节点**（`12 + 13 + 19`，全图合包每房 `1 <= exits <= 4`）/**`59` NPC**（`15 + 19 + 25`，单房 `<= 3`，Pack 1 统一 `npc_anping_*`）/**`49` 门纯武侠武学**（`9` 基本功 + `4` 武馆 + `30` 六派 + `6` 散人，上限经 `bundles.yaml` 调至 `30`）。
   - **AST 原语终态（严禁脚本引擎/`eval`）**：叶子 `ConditionExpr` `10 -> 14` 种（硬封顶 `<= 15`：`+has_rumor`, `+npc_defeated`, `+cooldown_ready`, `+teacher`；`StatKey` 增 `'realm_index'`）；`EffectExpr` `14 -> 21` 种（硬封顶 `<= 22`：`+resolve_rumor`, `+random_branch`, `+advance_time`, `+mark_cooldown`, `+join_sect`, `+clear_combat_status`, `+trigger_ending`；`ACCEPT_BOUNTY` 为 `GameCommand` 非 `EffectExpr`）。
   - **全周期 `GameCommand` 增量表**：
     - `v0.1.2`：废除 `START_OFFLINE / RESOLVE_OFFLINE`；新增 `AUTO_RECOVER`、`STUDY_POT_SKILL { skillId }`、`RESOLVE_IDLE { elapsedSec, carry?, quiet?, allowVitalRecovery?, maxRates? }`；扩展 `MEDITATE_FP { mode?: 'breakthrough' | 'condense' | 'refill' }`；`PRACTICE_SKILL` 保持英雄坛原味 `0` 潜能（仅删食水守卫）；
     - `v0.2.0 / M1`：新增 `FLY_TO_ANCHOR { anchorId }`、`BUY_ITEM { npcId, itemId, count? }`、`SELL_ITEM { npcId, itemId, count? }`、`ACCEPT_BOUNTY { npcId, faction }`、`ABANDON_BOUNTY`；
     - `v0.3.0 / M2`：新增 `STUDY_MANUAL { itemId, skillId }`；
     - `v0.4.0 / M3`：新增 `FORGE_CUSTOM_WEAPON`、`REFORGE_CUSTOM_WEAPON`、`RESOLVE_REFORGE`。

### 3.3 后续全部施工代理必守的 10 条防错读红线

1. **禁读旧闭关与旧离屏抹平规则**：严禁保留 `[闭关]` 钮，亦严禁前台操作抹平锚点或退战抹零整夜挂机；严格执行 `#328–#330` 模 `3600` `carry` + `combatEntryRates` 战后封顶延后结算。
2. **禁漏亮屏开面板前置核算（`ZHOUTIAN-CR-01A`）**：`setActiveOverlay(tab !== null)` 与 `toggleQuickDrawer(next !== null)` 必先触发静默周天核算，防 `pot === 0` 禁用按钮点不动。
3. **禁漏 `basic_force` 退化守卫（`ZHOUTIAN-CR-02`）**：`M_force` 强判 `!forceSlot.activeSkill.is_basic && forceSlot.specialLevel > 0`；《归元吐纳功》`idle_rate_bonus: 0.15` 写于 `content/core/basic-skills.yaml#L147`。
4. **严守原版修炼本源与银两隔离**：`goldPerHour` 严守未乘 `M_idle` 的 `baseGold/h`；**严禁实现已裁撤的 `grantSparMasteryInPlace`（切磋喂招/`spar_cd_`）或“演武耗 1 潜换 `1.5x`”变形规则**，必须保持经典 `0` 潜能 `[演武练功]`、`0` 潜能 `[打坐冲关]` 与纯无损切磋试招。
5. **禁删 `SaveEnvelope v1` 静默字段**：严禁触碰 `PlayerState.{food, water, mp, maxmp, mpPlus}`、`equippedSkills.magic`、`save.ts#L201/#L213/#L240`；`RESOLVE_IDLE` 必显式置 `next.offlineSession = null`。
6. **禁漏第 3 处门派数量单测**：删茅山/万兽至 7 派必须同步更新 `content-schema.test.ts`、**`anping-demo-integration.test.ts#L16`** 与 `cr-round1-regressions.test.tsx`。
7. **禁在 M1 抄入 `add_stat: food/water` 与免费回水老水井**：茶饭全转 `+hp / +fp`（正向 `fp` 封顶 `Math.max(p.fp, p.maxfp)`），老水井纯风物+传闻，砍除 `flag_p1_tipsy` 与醒酒丸。
8. **禁让招架余震触发任何命中副作用**：全周期凡 `outcome === 'parry'` 严格 `0` 内伤、绝不触发定身/缴械/散内/吸血/寒毒。
9. **禁在 `Gate-M5` 沿用旧 `25%` 命中下界**：M2 数值门禁重校为同阶精英 **`5..15` 合**、终局 Boss **`10..28` 合**。
10. **禁在 `v0.1.2` 遗漏 `ENGINE_VERSION` 同步与在 M3 错挂 `customGear`**：`v0.1.2` 封板同步将 [save.ts#L13](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L13) 从 `'0.1.0'` 升至 `'0.1.2'`；M3 自铸神兵挂 `PlayerState.customWeapon`（作废顶层 `GameState.customGear`）。

---

## 四、低开发难度四阶段发布路线图、`v0.1.2` 终版施工单与长期维护铁律

### 4.1 四阶段渐进发布总览（严守低复杂度 · Playable-First）

| 版本与阶段 | 核心交付与体验跃迁 | 关键工程与包体门禁 |
|---|---|---|
| **`v0.1.2`**<br/>*(近期立即施工 · 2 串行短波次)* | **纯武侠收口 + 持续周天挂机 + 奥卡姆 6 屏减法**（含已封存「检查更新」按钮）：<br/>· **Wave 1（引擎/Schema/内容/CLI）**：Scope 含 `packages/content-schema/src/**`, `packages/content-schema/tests/**`, `packages/engine/**`, `content/core/{naming,balance,basic-skills,common-items}.yaml`, `content/packs/anping_demo/**`, `apps/cli-runner/**`；落地 `U1` 命中 `10:3:2`+招架余震、`U2` 去食水/清茅山万兽/死魔法桩/老水井方案甲/`fp` 封顶、`U3` `preSpar` 战前快照全 4 出口精确复原+切磋禁药+`[收手]` 必成（**零切磋喂招、零 `spar_cd_`**）、`U4` `AUTO_RECOVER`+三态 `MEDITATE_FP`（`0` 潜冲关/应急凝气）+经典 `0` 潜 `PRACTICE_SKILL`（仅删食水守卫）+应急 `STUDY_POT_SKILL`+`queries.ts`/`cli-runner`、`U5` 持续周天引擎（`idle_rate_bonus` + 模 `3600` + `offlineSession=null`）、`U6` `QoL-1/3`；<br/>· **Wave 2（前端减法与周天壳层）**：Scope `apps/mobile-web/{src,tests,dist-pwa,dist-cap}`；落地 `U5` 壳层（`SaveEnvelope.extensions.wallIdle` + `wuxia_auto_meta_v1` `try/catch` + `ZHOUTIAN-CR-01..04`）、`U6` `QoL-2` 单绝招 `nowrap`、`U7` 6 屏减法（含 `<=4` 字短钮与实时周天速率）、保留 `U8` 检查更新；封板同步 5 份 `package.json` + `save.ts#L13` `ENGINE_VERSION` 升 `'0.1.2'`。 | · 删 `~30.2 KB` 死源码（WSL 仅 4 块实测即省 `-1,570 B`，总省 `-2,180 ~ -2,810 B`）对冲裁剪后全部新增（砍除 `grantSparMasteryInPlace` 与演武 `1.5x` 改写再省 `~100–140 B`，新增仅 `+1,360 ~ +1,820 B`）→ **终版预测 `152,134 ~ 153,224 B`（`148.6 ~ 149.6 KiB < 153,600 B`，余量 `376 ~ 1,466 B`）**<br/>· 13 处受影响测试（详 [v012-ux](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md#L238-L252) + 周天/门派 3 处；若拍板项 #3 采纳默认「取消性别硬锁」则同步更新 [cr-round1-regressions.test.tsx#L566-L578](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L566-L578) 创角性别匹配断言并保留 `isSectCompatibleWithGender()` 独立单测）全绿、`5/5` SRI `0` 误差、`dist-cap` `0 sw.js`、`test:viewport` + 4 张 `360×780@2x` 真机截图 |
| **`v0.2.0 / M1`**<br/>*(Pack 1 安平古镇完全体)* | · **内容**：`anping_town`（**12 节点、15 位 `npc_anping_*`、4 城镇武学、10 奇遇前半、善恶单槽悬赏 `bounty.ts <= 150 LOC`[赏银封顶 `15,000 两`]、书院按级束脩 `tuitionPaidLevel`**；茶饭全转 `+hp/+fp`，砍除微醺醒酒丸，普通 NPC 对白拒写四轴笛卡尔积，**战斗引擎 `0` 改动**）；<br/>· **架构**：`content/bundles.yaml` 双目标（冻结 `anping-demo` + 正式 `wuxia-world`）、外置 `dist-pwa/content/wuxia-world.<hash12>.json` + Workbox `4 MiB` SRI、`reconcileStateWithRegistry()` 读档自愈、补 `ItemDef.quest_exchange?` 与 `FLY_TO_ANCHOR`；<br/>· **Tier B 体验**：舆图 `walk_path` 已探节点直达、轻功室内起飞、商店 `[买1/5/10]` 与当铺窄白名单一键典当、义工连做 3 趟/垂钓连抛 5 竿、《江湖录》`resolve_rumor` 划掉、战中回放底栏 `[返回战局]`、`handMode` 左右手镜像。 | · 代码包脱离内联内容 JSON 后**立降至 `~136 KiB`（严守 `< 150 KiB`）**；Pack 1 数据包 `<= 60 KiB` gzip-9<br/>· L1 / L2a（图论连通排 `fly_anchor`、防死胡同）与 L2b 门禁接入 CI |
| **`v0.3.0 / M2`**<br/>*(Pack 2 首批三派与散人起步)* | · **内容**：`pack2_sects`（**+13 节点含北境/中原 2 官道枢纽、+19 NPC**、首批 3 大纯武侠门派 `玄真观/八卦门/凌雪剑派` 三幕弧光与心法 `idle_rate_bonus` + 散人初阶 3 秘籍）；<br/>· **引擎增量**：只增式 `patches.yaml`、`join_sect / teacher / STUDY_MANUAL`、单层战中状态 `activeStatuses[]`、`hits: 0..6`、三槽绝招收集（招架永不触发副作用）。 | · `Gate-M4` 单发直击防破防窗继续成立；重校后 **`Gate-M5` 蒙特卡洛（同阶 `5..15` 合、流派偏离 `±18%`、`200` 合平局 `< 0.5%`）** 与 `Gate-M1..M6` 全绿；数据包 `<= 120 KiB` gzip-9 |
| **`v0.4.0 / M3`**<br/>*(Pack 3 完整单周目终局)* | · **内容**：`pack3_jianghu_finale`（**+19 节点含南疆驿道/花间阁/赤莲教/玄影门/剑炉 2 节点/六岭匪寨 6 节点/归墟古坛 1 节点、+25 NPC**，全集 **`44` 节点 / `59` NPC / `49` 武学**，全图 `exits <= 4`）；<br/>· **引擎增量**：`PlayerState.customWeapon` 剑炉自铸神兵、掌门 `ai_profile`、`trigger_ending` 六碑三结局与 11 评语、`encodeSaveCode` 静态传闻 `text` 剥离与读档回填。 | · `Gate-M5` 终局 Boss `10..28` 合（`full_hp 4800~6800`）；满收集终盘 **`WXM1 <= 3,000` 字符**；全集数据包 `<= 250 KiB` gzip-9；支持未来 `Pack 4+` 零改代码挂载 |

### 4.2 长期可扩展维护五大工程铁律（单人 + AI 低心智负担长期演进）

1. **内容包模块化与零改旧包拼接**：经 `content/bundles.yaml` 隔离冻结测试包 `anping-demo` 与正式世界 `wuxia-world`；跨包开新路/挂新对话只走追加式 `patches.yaml`（[m1-extensibility#L163-L198](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L163-L198)，仅允许 `node_patches[add_exits / add_npcs]` 与 `dialogue_patches[append_choices / add_nodes]`，绝不覆写旧包源码）。
2. **`SaveEnvelope v1` 零毁档演进**：`CURRENT_SAVE_SCHEMA_VERSION` 保持 `1` 仅追加 Tier 1 可选字段（每增必同步 `cloneState()` 与 `save.ts` 可选守卫）：`v0.1.2` 仅增 `ActiveCombatState.preSpar?`（墙钟与 `carry` 隔离在 `SaveEnvelope.extensions.wallIdle`）；`M1` 增 `RumorEntry.status? / tuitionPaidLevel? / cooldowns? / bounty?`；`M2` 增 `teacherId? / activeStatuses?`；`M3` 增 `PlayerState.customWeapon? / pendingCustomWeapon? / completedEndings?`。配合已发布 ID 永不乱改铁律与读档自愈 `reconcileStateWithRegistry()`，确保任意老存档升级零卡死。
3. **四级自动化质检防线（L1 / L2a / L2b / L3）**：构建期即拦截 Schema/视口字数（L1）、悬空引用/图论软锁/防断学/`L2A_RUMOR_TEXT_CONFLICT`（L2a）、`Gate-M1..M6` 数值经济与洁净室/零图形（L2b）、固定种子黄金回放 + 历史存档矩阵 + `360×780` 视口冒烟（L3）。
4. **单人 + AI 标准 5 步加新内容流**：拷贝 `content/templates/` 模板 → 按命名空间前缀填 YAML → 挂入 `bundles.yaml` → 跑 L1–L2b 静态质检 → 走 `/ws` 短波次 + 双模型 CR 封存。
5. **永久 Tier C 六大红线禁区（永不回弹）**：① 通用战斗「守势/姿势切换」额外按钮；② 第 5 底栏或悬浮挂机球；③ 独立 Quest 任务引擎与红点箭头；④ 全图 NPC 自主迁徙/恋爱/仇杀 AI；⑤ 内嵌脚本引擎（`eval`/Lua/DSL）；⑥ 全自动刷怪扫荡宏。

---

## 五、全项目唯一统一用户拍板卡（4 项轻量开关）

全项目此前散落各文的 10 项待确认项经去重与回归《英雄坛说》本源校准（纯古风正剧基调、通用资源名 **`潜能`**、回归原版 `0` 潜能 `[打坐冲关]` 与 `0` 潜能 `[演武练功]`、`tuitionPaidLevel` 按级束脩、单文件世界 JSON 预缓存、统一 SemVer 无后端静态发版均已直接固化）后，**全项目仅保留以下 4 项轻量开关，全部带默认推荐（如无异议可直接按推荐开干，后续改任一项仅需 `<= 15` 行配置/文案）**：

| # | 拍板项 | 默认推荐（直接开干口径） | 备选项 | 生效波次 / 切换成本 |
|---:|---|---|---|---|
| **1** | **持续周天挂机单次封顶时长** | **`8 小时`（`28,800s`）**（对齐现网 `balance.yaml#L65`，契合睡眠/上班周期） | **`12 小时`（`43,200s`）**（早晚各收一次零溢出） | `v0.1.2` · 改 `balance.yaml` 1 行 |
| **2** | **纯武侠门派总阵容** | **`6 大纯武侠门派 + 逍遥散人`**（零空壳，精雕三幕弧光，Pack 4 按需再扩） | **`6 派 + 第 7 纯武侠派`（青囊谷或铁衣门）+ 散人** | `v0.3.0 / M2+` · 纯增内容包 |
| **3** | **门派性别拜师门槛** | **取消性别硬锁**（男女皆可自由拜入 6 派，彻底避免选错性别重开档；落 `v0.1.2` 时同步改 [naming.yaml#L14-L15](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L14-L15) 与 [#L26-L27](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L26-L27) 共 4 行——微调 `style_summary` 去单性别措辞并置 `gender_lock: null`，同步更新 [cr-round1-regressions.test.tsx#L566-L578](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L566-L578) 创角匹配断言并保留 `isSectCompatibleWithGender()` 纯函数单测） | **保留传统单性别门规**（八卦门仅收男徒、花间阁仅收女徒；`naming.yaml#L14-L27` 与该性别推荐断言保持不变） | `v0.1.2 / M2` · 改 `naming.yaml` 4 行 + 1 处测试 |
| **4** | **六大门派显示名称风格** | **沿用 `naming.yaml` 既有落盘名**（`玄真观 / 八卦门 / 凌雪剑派 / 花间阁 / 赤莲教 / 玄影门`） | **切换古典原创雅号**（`两仪道观 / 镇远刀宗 / 寒梅剑宗 / 芳华阁 / 赤莲盟 / 玄影门`，`sect_id` 不变） | `v0.1.2` · 改 `naming.yaml` 6 行 |

---

## 六、证据分层与待核项

- **明确结论 `[已验证]`**：
  1. 当前工作树物理基线为 `v0.1.1`（`6f2bc57`）+ 已封存本地 `v0.1.2` 检查更新按钮，实测 `dist-pwa/assets` GNU `gzip -9 = 153,584 B / 153,600 B`（仅余 `16 B`）；`naming.yaml` 仍含 9 派、`save.ts#L13` `ENGINE_VERSION` 仍滞留 `'0.1.0'`；
  2. 全项目已按用户最高优先级第一性原理完成三层本源定锚（忠实贴近《英雄坛说》基础数值骨架 → 仅补充持续周天挂机与游戏性友好设计 → 奥卡姆剃刀交互与纯文字 UI），正式裁撤过度发明的 `grantSparMasteryInPlace`（切磋喂招）与 `1.5x` 演武耗潜变形，回归经典 `0` 潜能 `[打坐冲关]` 与 `0` 潜能 `[演武练功]`，并已通过 8 份历史文档 L2 零偏移顶部状态标记防止施工错读；
  3. 经 WSL GNU `gzip -9 -c` 对现网真实产物剥离 4 块死代码实省 `-1,570 B` 的一手验证支撑，叠加本次裁撤过度发明再省 `~100–140 B` 后，`v0.1.2` 终版预测落点进一步降至 **`152,134 ~ 153,224 B`（`148.6 ~ 149.6 KiB < 153,600 B`）**，留有 `376 ~ 1,466 B` 安全余量且 `SaveEnvelope v1` 零升版 100% 兼容。
- **待验证项 `[待核]`（施工期自动化门禁实测）**：
  - **`v0.1.2` 合入持续周天与全屏减法后的精确 GNU `gzip -9` 字节数**：**[待核]** 最小核验条件为 `v0.1.2` Wave 2 `pnpm build:pwa` 实测 `dist-pwa/assets/*.{js,css}` GNU `gzip -9 < 153,600 B`；
  - **`360×780 @ 21px` 全屏极简排版与周天交互链路验真**：**[待核]** 最小核验条件为 `test:viewport` 返回 `VIEWPORT_SMOKE_OK`（`row1SingleLine: true`）与 4 张真机截图目检通过；
  - **M2 五大流派在新 `10:3:2` 命中模型下的 `Gate-M5` 1,000 场蒙特卡洛精确系数微调**：**[待核]** 最小核验条件为 `v0.3.0 / M2` `pnpm content:balance-check` 实测流派偏离 `<= ±18%` 且同阶 `5 <= E[Rounds] <= 15`、终局 Boss `10 <= E[Rounds] <= 28`。
