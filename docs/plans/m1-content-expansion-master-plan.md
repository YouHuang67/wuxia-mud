# 《武侠文字坛（wuxia-mud）》全维度内容扩充总规划（上篇：生态参考 · 剧情事件 · 人物群像 · 地图空间 · 内容生产管线）
> **【文档状态 · 部分过期（主体有效）】**：全项目唯一单一真理源请以 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) 为准；本文仍可查阅生态取舍、传闻蛛网、三幕门派、44 节点拓扑与 59 NPC 配额，删茅山/万兽已提前至 `v0.1.2`、食水干粮假设已移除、对白拒写四轴笛卡尔积，逐行核对见 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md)。  
> **文档定位**：本规划为《武侠文字坛（`wuxia-mud`）》M1+ 全维度内容扩充三位一体总纲的**上篇**，承接 [08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md) 与 [02-ecosystem-references.md](file:///D:/projects/wuxia-mud/docs/research/02-ecosystem-references.md)，深化落地**跨生态对标取舍、剧情事件系统、活江湖人物群像、纯文字空间叙事与可持续内容质检管线**；与下篇 `m1-skills-and-items-design.md`（武学构筑、物品与经济数值曲线）及架构篇 `m1-extensibility-and-maintenance-architecture.md`（多包注册解耦、存档演进与发布运维）互为契约、共享统一实体 ID 与分期边界。  
> **证据分层**：全文严格标注 **`[已验证]`**（经仓库一手源码与公开生态调研交叉确认）、**`[设计定案]`**（面向 M1–M2+ 的可执行设计规约）与 **`[待核]`**（附最小核验条件）。  
> **红线声明**：100% 洁净室独立原创、100% 纯传统武侠（零法术、零变身、零现代恶搞梗、零第三方版权专名）、100% 零图形纯文字移动端友好；遵循第一性原理与奥卡姆剃刀，坚决不造臃肿任务追踪 UI 或内嵌脚本引擎。

---

## 0. 执行摘要与实码基线核验

### 0.1 当前仓库一手基线 `[已验证]`
经逐行核对 `v0.1.1` 终审验收后的仓库实际状态，确认以下一手事实作为本规划起点：
1. **内容体量现状**：当前仅打包冻结测试包 [content/packs/anping_demo/](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml)（3 节点、2 位 NPC、8 门基础/入门武学、6 件常见物品）；正式世界包 `anping_town`（12 节点、15 位 NPC）与后续门派包尚未进入生产。
2. **纯武侠收口待办定位**：[content/core/naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L86-L111) 当前仍保留 `sect_wanshou`（万兽山庄）与 `sect_tianshi`（茅山·天师道）两项玄幻残留条目，且 [content/core/balance.yaml](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L20) 的 `max_learned_skills` 仍为 `20`——二者须作为 **M1-W0 地基收口首步**完成清理（删 2 玄幻派为「6 大纯武侠门派 + 逍遥散人」、同步更新 2 处旧测试、调宽 `max_learned_skills: 20 -> 30`）。
3. **已有声明式叙事底座**：[packages/content-schema/src/schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts) 与 [packages/engine/src/conditions.ts](file:///D:/projects/wuxia-mud/packages/engine/src/conditions.ts)、[effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts) 已原生完备实现 10 种条件原语（`stat / stat_ratio / skill / has_item / has_key_item / flag / var / sect / gender / npc_killed` + 逻辑组合）、14 种效果原语（含 `add_rumor`）、`lines[].condition` 多态台词过滤、`visibility_condition` 防剧透隐藏、`enable_condition` 自动锁标差值解释（`explainConditions`）、14 全角列迷雾舆图（`renderRegionAsciiMapGrid`）、行内可点景物间距校验（`E_R2_03`，`>= 4` 汉字），以及 `v0.1.1` 新落地的 `stageBlocks` 当下聚焦主舞台（同房恒留顶头 + 最多 3 条 FIFO 反馈、`CROWD_FOLD_THRESHOLD = 4`）。
4. **核心缺口收敛**：只需在现有 Schema 上做 **4 项极简叙事原语增量**（`StatKey` 增 `realm_index`、`ConditionExpr` 增 `has_rumor` 与复用既有 `defeatedCount` 的 `npc_defeated`、`EffectExpr` 增 `resolve_rumor`，叠加 `08` §5.2 与下篇已立项的 P0/P1 原语，全引擎终态严守 `14` 条件 `<= 15` / `21` 效果 `<= 22`），无需任何新脚本语言、战后回调引擎或任务追踪页签，即可撑起 **44 节点、59 位鲜活 NPC**、20–35 小时高重玩度纯文字武侠沙盒。

### 0.2 四条第一性原理内容铁律 `[设计定案]`
- **读得短、想得深**：手机 `360×780` 屏主舞台净高 `588px`，单房描写推荐 `45–110` 字符（按 `codePointLength`：`>120` Warn / `>160` Error）、单段台词推荐 `24–60` 字符（`>75` Warn / `>100` Error）；靠“意象白描 + 草蛇灰线传闻 + 条件反差台词”制造深度，绝不靠千字灌水撑字数。
- **密度换体量**：砍掉 60% 注水空屋与复读龙套，用 **44 个高密度节点 + 59 位全员有戏 NPC** 承载比 69 图/198 NPC 更紧凑的江湖体验。
- **世界听得见你**：不靠复杂后台 AI 乱跑，而是靠 **境界（`realm_index`）× 善恶（`morals`）× 门派（`sect`）× 关键生死（`npc_killed`）** 四轴条件组合，让江湖对玩家的成长与抉择给出即时、可感、不卡死的活态回响。
- **零软锁、零焦灼**：所有奇遇所需普通道具皆可重复获取，一代师父不因拜二师断学，邪道恶名不锁死基础补给，取消现实倒计时超时清零与逼氪随机蹲守。

---

## 1. 跨生态参考对标矩阵（经典 MUD 与现代沙盒武侠取舍）

### 1.1 七大标杆全景拆解 `[已验证]`

基于对中文文字 MUD 源头与现代单机/移动武侠代表作的系统调研，按「剧情/事件、人物/对白、地图/探索、奇遇/传闻、长尾可玩性」五维拆解各标杆精华与边界：

| 参考标杆 | 剧情 / 事件 | 人物 / 对白 | 地图 / 探索 | 奇遇 / 传闻 | 长尾可玩性 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **《北大侠客行（pkuxkx）》**<br/>*(硬核长寿中文 MUD)* | 强调「师门历练 + 无指引连环解谜」；脱离无脑刷怪，用送信、除叛、寻物、解阵组合多维成长。 | 核心依赖 `ask <npc> about <词>` 主题打听；同一 NPC 对同一话题随好感、携带信物或进度给不同回答。 | 房间短描藏实景机关线索（如墙缝、松土、旧字画），辅以 `look/search/push/enter` 发现暗门与隐藏密室。 | 隐藏绝学与神兵无任务箭头，全凭房间细节、公告线索与人物闲话拼图推理。 | 十余门派武学流派差异 + 极长线技能打磨 + 客户端触发器脚本社区生态。 |
| **《侠客行（xkx100）》 / 《ES2 东方故事》**<br/>*(中文武侠 MUD 源头)* | 确立「先立纯武侠基调」范式（`xkx` 即因剥离 `ES2` 后期玄幻化而诞生）；注重门派传承与江湖阅历。 | 简练古朴的评书式叙事语感，确立 50 档成语武艺评价与部位伤词体系。 | 扁平化纯文字房间节点拓扑，以极凝练的几句白描完成“移步换景”。 | 早期传闻/闲聊频道塑造“江湖不仅围绕我转”的纵深错觉。 | 无强制主线束缚的高自由度沙盒架构（亦为文曲星《英雄坛说》直系血脉）。 |
| **《放置江湖》**<br/>*(现代移动端正统文字 MUD)* | 正剧武侠长卷章节结构，氛围严肃厚重、江湖恩怨具沉重感。 | 古风书面语质感扎实，凸显江湖冷酷与师门尊卑。 | 章节地图节点化，手机单手点击移动替代打字，降低入门门槛。 | 高门槛隐秘奇遇（结合福源、特定物件与场景交互），保留“缘分感”。 | 极深门派武学池 + 家园离线闭关挂机；但中后期演变为按年计数的数值长跑。 |
| **《暴走英雄坛》**<br/>*(英雄坛系现代手游改造)* | 轻量化碎片叙事与明确新手 30 分钟引导节奏，降低冷启动迷茫。 | NPC 个性标签鲜明、金句密集，有效缓解挂机枯燥感（但现代恶搞梗过重）。 | 高度精简城镇功能区与快捷直达，消灭传统跑图摩擦。 | “福地/老乞丐”将隐秘奇遇显性化为周期资源博弈，减少纯黑箱挫败。 | 清晰门派流派定位 + 轮回转生跨派体验（但高度绑定商业化月卡/金条）。 |
| **《武林群侠传》 / 《侠客风云传（含前传）》**<br/>*(养成 + 前传传闻标杆)* | 强道德/声望分叉（侠义正道 vs 霸道/邪线）与多结局卷轴，赋予单周目明确叙事高潮。 | 性格立体的群像塑造，多段事件弧光建立对师兄、侠侣与前辈的情感羁绊。 | 养成期低操作成本，大地图期以紧凑节点串联核心城镇与门派。 | **《前传》传闻系统堪称典范**：数据驱动播报江湖奇珍、隐商与人物动向，将“旁观八卦”直接转为“主动截获奇遇”的动机。 | 多路线多结局 + 隐藏武学收集驱动二周目重开。 |
| **《大侠立志传》**<br/>*(现代高自由度沙盒武侠)* | 高度非线性沙盒事件网，玩家可正可邪、可入名门亦可独行江湖。 | 打破看板娘工具人：NPC 态度随声望、门派立场与交互历史变化，可切磋、交易、请教、交恶。 | 以紧凑区域点亮探索迷雾，鼓励反复拜访城镇茶馆与秘境。 | **客栈听书 / 掌柜打听点亮盲区**，形成「听闻线索 → 条件达标 → 赴地探奇 → 获得回报」闭环。 | 多门派/多阵营声望通行证 + 丰富流派构筑 + 高重玩自由度。 |
| **《太吾绘卷》**<br/>*(强生态关系网武侠)* | 弱预设剧本，靠规则与立场冲突自然涌现江湖事件。 | NPC 拥有明确立场标签（刚正/仁善/中庸/叛逆/唯我），不同圈层对同一行为给出截然不同的社交反馈。 | 区域生态与隐藏奇遇并存，强调奇遇过程中的抉择风险。 | 传闻系统作为后台世界状态的外显广播，让玩家感到世界在流动。 | 功法混搭深度与代际传承体系（但单机纯文字下系统体量过重）。 |

---

### 1.2 纯文字手机端「坚决吸收 vs 坚决砍除」裁决表 `[设计定案]`

| 维度 | 坚决吸收并适配纯文字手机端（进入 M1–M2+ 设计） | 坚决砍除的氪金 / 注水 / 过重设计（永久红线） |
| :--- | :--- | :--- |
| **剧情与事件** | 1. **ES2/xkx 纯武侠立心** + 英雄坛“极短引子 + 开放沙盒 + 六碑三结局”结构；<br/>2. **pkuxkx 门派递进弧光**：以不惩罚的 `sect_merit` 历练替代枯燥站桩拜师；<br/>3. **侠客风云传正邪双轨分化**与 11 档多维度终局评语。 | 1. **砍掉线性保姆任务链与“步骤 1/5”红点追踪 UI**；<br/>2. **砍掉 pkuxkx 师门超时扣门忠 / 原版 20 分钟超时奖励归零**的紧迫焦虑；<br/>3. **砍掉武林群侠传式严苛日程表倒计时**（错过某月某日永久锁死支线的 FOMO 焦虑）；<br/>4. **砍掉玄幻法术、变身与现代网文/恶搞段子**。 |
| **人物与对白** | 1. **pkuxkx `ask` 主题打听无打字化**：转化为由 `has_rumor` / 携带信物自然解锁的对话分支；<br/>2. **太吾/大侠立志传多态态度**：按“境界 × 善恶 × 门派 × 关联生死”四轴动态切换称呼与语气；<br/>3. **放置江湖凝练古典短句文风**：动作白描 + 短语台词，克制有留白。 | 1. **砍掉太吾绘卷式全图百人后台 AI 自主恋爱/仇杀/迁徙**（手机单机易毁坏确定性体验且维护成本爆炸）；<br/>2. **砍掉大侠立志传式全 NPC 偷窃/点穴/绑架微观社交系统**（极易击穿单机经济与剧情防软锁边界）；<br/>3. **砍掉暴走英雄坛式现代网络梗吐槽**与站桩“今天天气哈哈”复读机。 |
| **地图与探索** | 1. **pkuxkx 实景藏线索**：房间 `desc` 中自然嵌入 1–3 个内联可点景物，配合隐藏暗门/石壁发现；<br/>2. **放置江湖/暴走轻节点减负**：44 个高密度节点 + 9 锚点轻功飞渡，全图任意节点严格 `exits <= 4`，单手 1–2 步直达高频设施；<br/>3. **14 全角列迷雾舆图**：初访探索解雾、复访 `brief_desc` 零刷屏。 | 1. **砍掉传统 MUD 动辄 200+ 雷同过渡空房**（手机端点 8 次“青石路一→八”极度折磨）；<br/>2. **砍掉强制手工打字输入 `push wall / search`**（全部降维为内联可点词 + 条件锁标透明提示）；<br/>3. **砍掉大侠立志传式严苛实时昼夜卡点**（逼玩家干等到子时才开门）。 |
| **奇遇与传闻** | 1. **大侠立志传“客栈听书/掌柜打听 → 点亮线索”闭环**；<br/>2. **侠客前传数据驱动江湖传闻**：写入《江湖录》并真正解锁对应地点的可交互奇遇；<br/>3. **英雄坛 10 条无箭头连锁换物奇遇**，全靠留心台词推理串联。 | 1. **砍掉放置江湖式极低概率纯看脸福源盲刷**（所有高价值奇遇皆有确定条件或可控探索路径）；<br/>2. **砍掉暴走英雄坛式定时蹲点/花金条买老乞丐残章**；<br/>3. **砍掉走火入魔掉级逼氪惩罚**。 |
| **长尾可玩性** | 1. **纯单机 20–35 小时紧凑单周目**（默认快速模式，可选经典慢节奏）；<br/>2. **6 大纯武侠门派 + 逍遥散人** 7 套正交构筑、善恶三结局、11 档评语、剑炉自铸神兵与六岭精英首领连战驱动自然多周目。 | 1. **砍掉以年计数的放置滚服数值长跑**与每日签到打卡上班感；<br/>2. **砍掉一切月卡、扫荡券、洗点收费、排行榜焦虑**；<br/>3. **砍掉原版八大坛 22 名复制粘贴杂兵刷子图**。 |

---

## 2. 剧情与事件系统深度扩展（最小 Schema · 零臃肿任务追踪 UI）

在 [08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md) 已锁定的「六碑主线 + 三结局 + 10 条连锁换物奇遇 + 善恶双轨悬赏 + 剑炉神兵 + 六岭匪寨」骨架之上，本节深化设计四大有机叙事机制，**全程不新增“任务追踪 Tab”、不加黄色感叹号、不建独立 Quest 引擎**。

### 2.1 「传闻蛛网（`add_rumor`）」：以见闻牵引探索的无箭头范式 `[设计定案]`

传统单机手游把探索做成“主线任务 1/5：前往东街与阿宝对话”，彻底毁掉了武侠沙盒的发现感；反之，若完全不留记录，手机碎片化游玩隔两天就会忘掉听过的闲话。解法是将既有《江湖录》的 `rumors` 升级为 **三层传闻蛛网**：

```mermaid
flowchart LR
    S["信息源（客栈说书 / 酒旗告示 / NPC闲聊 / 残碑拓片）"] -->|"add_rumor(id, text)"| R["《江湖录》未解传闻池（3~8条活线索）"]
    R -->|"has_rumor 条件自然解锁"| U1["目标 NPC 浮现『打听此事』对话分支"]
    R -->|"has_rumor 条件自然点亮"| U2["目标房间浮现隐藏可点景物 / 密道出口"]
    U1 --> D["玩家自主推理、筹物、切磋或探秘"]
    U2 --> D
    D -->|"resolve_rumor(id) + 奖励/推进"| C["自动折入『已了结见闻』，保持未解池清爽"]
    C -->|"链式触发下一环 add_rumor"| R
```

1. **三类传闻分级规范**：
   - **市井引子传闻（`rumor_<pack>_*` · 市井线索型）**：只写江湖口吻的现象描述，**严禁写成任务指令**。
     - 反例（禁）：`前往安平镇东街给顽童阿宝两串糖葫芦换取旧老花镜。`
     - 正例（准）：`东街顽童阿宝整日惦记着悦来客栈的糖葫芦，兜里却揣着副在巷口捡来的亮晶晶镜片。`
   - **锁钥解锁传闻（`rumor_<pack>_*` · 锁钥型）**：直接作为 `ConditionExpr`（`has_rumor`）挂载在另一处 NPC 对话选项或房间隐藏景物上——完美实现《北大侠客行》`ask <npc> about <topic>` 的零打字手机端映射。例如：
     - 听悦来客栈黑衣神秘客首次提及「六块玄岳古碑」→ 写入 `rumor_p1_six_steles_origin` → 此后玩家拜访六大纯武侠门派掌门时，对话中自动浮现选项`「请教有关『玄岳古碑』的旧事」`（未听过前此选项按 `visibility_condition` 隐藏，防剧透）；
     - 听百炼铁匠陆大锤闲聊提及「剑炉山谷」→ 写入 `rumor_p1_jianlu_valley` → 北境古道关口（`central_north_pass`）浮现通往剑炉谷口的隐蔽山径。
   - **传闻闭环收束（`resolve_rumor`）与静态文案唯一契约（对齐 `M1-PLAN-E-02` `WXM1` 护栏）**：每条可解传闻在对应奇遇/事件完成时，必须在同一 `effects[]` 中调用 `{ type: 'resolve_rumor', rumor_id: '...' }`，将其归入《江湖录》折叠区「已了结见闻」。同时在 L2a 强制执行 **`L2A_RUMOR_TEXT_CONFLICT`（同一 `rumor_id` 全包静态 `text` 必须严格一致）**，支撑 `ContentRegistry.rumorTextById` 预索引与 `encodeSaveCode()` 导出 `WXM1` 时剥离静态传闻 `text`（读档由 `reconcileStateWithRegistry()` 无损回填），使含 30 条中文传闻的 Pack 3 满收集 `WXM1` 密令稳落 `<= 3,000` 字符红线内。

### 2.2 「门派入室 → 试炼 → 掌门秘辛」三幕弧光 `[设计定案]`

彻底告别“点一下拜师、原地狂点请教到 255 级”的扁平体验。六大纯武侠门派共享同一套**零新增代码的三幕叙事骨架**（全靠 `sect / teacher / skill / stat / flag / var` 组合驱动）：

| 幕次 | 阶段定位与修为区间 | 核心叙事体验 | 最小 Schema 驱动手段 |
| :--- | :--- | :--- | :--- |
| **第一幕：叩门入室** | 入门师父<br/>`exp 0 ~ 3.5万`<br/>（武学 `0 -> 50` 级） | 不白点按钮入派：先由山门/一代师父考察志向（问心二选一）与入门试手（切磋或验对应基础属性），授门规信物与首套入门拳/剑/刀/内功，并埋下本门外患或旧案引子。 | `enable_condition` 校验无门派（`sect == sect_none`）与软性资质；`requires_confirm: true` 防误拜；`effects` 执行 `join_sect` + `add_rumor` 埋下第二幕伏笔。 |
| **第二幕：外门试炼与师门立功** | 进阶二师<br/>`exp 3.5万 ~ 15万`<br/>（武学 `50 -> 120` 级） | 以只增不罚的 **`var_p2_merit_<sect>` / `var_p3_merit_<sect>`** 取代严苛门忠：完成本门 1–2 个高辨识度试炼（清叛、追典、护山、解阵）并达武学修为门槛后，获二师亲授高阶武学与门派核心绝招。**硬规则：一代师父 `teachable_skills` 一律只检 `sect == 'sect_xxx'`，升拜二师永不导致基础功断学软锁。** | `add_var` 累计门派功绩；`spawn_condition` 控制叛徒/试炼强敌现身；二师选项通过 `enable_condition` 自动展示清晰差值（如内力上限/前置武学/功绩）。 |
| **第三幕：掌门秘辛与玄岳古碑** | 掌门宗师<br/>`exp 15万 ~ 150万`<br/>（武学 `120 -> 255` 级） | 获掌门赏识传衣钵后，触发两重高潮：① **门派专属终极绝学升华奇遇**；② **十年前「六派联手封坛」秘辛拼图**——六位掌门各执一段视角（有人悔恨、有人隐忍、有人戒备黑衣客），并经「切磋印证」或「完成重托」亲赐本门镇山**【玄岳古碑】**（绝不强迫正派玩家杀师弑掌门）。 | `has_rumor: rumor_p1_six_steles_origin` 解锁秘辛分支；以 `npc_defeated`（直读 `combat.ts` 既已维护的 `override.defeatedCount`，切磋胜出或决斗饶命皆计数）校验印证资格后亲赐 `key_p3_stele_<sect>`。 |

#### 六大纯武侠门派 + 逍遥散人三幕剧情落点一览（100% 洁净室原创）

| 门派 / 流派 | 第一幕·叩门引子（一代） | 第二幕·试炼立功（二师） | 第三幕·终极升华与古碑秘辛（掌门） |
| :--- | :--- | :--- | :--- |
| **玄真观**（云台山 · Pack 2） | 松风道人考校“柔能克刚”心性，授两仪柔拳、清霜短刀与入门吐纳。 | 奉鹤亭道人命清理藏匿山道劫掠香客的叛门剑匪，立功后得见玄微真人。 | 听玄微真人道出十年前镇坛内耗隐情；切磋胜出获【两仪玄岳碑】（`key_p3_stele_xuanzhen`；另：山间幽谷暗藏《赤煞残经》供邪道散人探秘）。 |
| **八卦门**（北境堡寨 · Pack 2） | 铁震岳试拳验筋骨，授转步连环掌、开山劈风刀与踏罡游步。 | 助韩千刃与断臂老仆陈伯追索堡外叛徒劫走的《泛黄身法残卷》换《破军拳谱》（**防懊悔护栏**：堡外叛徒可冷却重刷，且陈伯收卷前会善意提醒「少侠若通文墨，不妨先翻阅记下步法精要再交予老朽」，零误交永久错失）。 | 严紫电演武考校八方连斩；破招印证后讲述北境守碑旧约，赐【镇远玄岳碑】（`key_p3_stele_bagua`）。 |
| **凌雪剑派**（寒玉山寨 · Pack 2） | 凌霜教习于风雪山门验步法根骨，授朔风擒拿手与初雪十三式。 | 随秦封剑巡防雪崖、驱退窥探山门的寒岭匪首，习寒梅剑法与玉霜护体。 | 寒梅剑法达 150 级后探【雪崖剑碑】取【寒梅玉简】（`key_p2_hanmei_jade_slip`），助白沉霜印证补全第 6 剑「六瓣落梅」，获【寒梅玄岳碑】（`key_p3_stele_lingxue`）。 |
| **花间阁**（栖霞峰 · Pack 3） | 梅婆婆设清茶雅题验心境，授折梅纤手与青柳短刀。 | 替苏晚词/桑飞虹平息江南采花恶徒并回收紫毫笔线索，习流霞长鞭与长袖拂兵。 | 阁主李清漪揭示古坛封阵当年唯有女侠一脉以长鞭牵制魔锋，比试胜出赐【栖霞玄岳碑】（`key_p3_stele_huajian`）。 |
| **赤莲教**（五指山 · Pack 3） | 方执事以南疆豪情设擂验胆魄，授破阵长拳与赤莲护元功。 | 协助清理五指山道伪冒教众横行的恶霸，习疾风铁杖法与铁岳千钧。 | 教主余沧澜以重杖试锋，道出当年力战黑衣客断杖护众的旧事，赐【赤莲玄岳碑】（`key_p3_stele_chilian`）。 |
| **玄影门**（东海孤岛 · Pack 3） | 沉渊于海雾渡口考校耳目身法，授无定奇拳与幻影迷踪步。 | 随沈墨衣破除岛外海寇暗哨，精研断潮快刀与沧溟三叠刀。 | 岛主谢无影直言当年本门负责断后封海，切磋胜出（或以散人/外派身份闯阵得胜）赐【沧溟玄岳碑】（`key_p3_stele_xuanying`）。 |
| **逍遥散人**（四海云游 · Pack 2–3） | 安平书院习《读书识字》立根基，拒拜六派，靠市井/江湖奇遇寻得首册残卷。 | 集齐《破军拳谱》《泛黄身法残卷》《断潮刀诀》《养元吐纳录》（邪道可选《赤煞残经》）博采众长。 | 凭散人绝学逐一登门切磋六派掌门以武会友，不借门阀照样集齐六碑，迈向「博古通玄」评语。 |

### 2.3 「道德因果与世界态变化」（可控、可感、永不软锁）`[设计定案]`

不引入不可控的后台社交模拟，而是把现有 `morals`、`realm_index`、`sect`、`npc_killed` 与核心 `flags` 编织为 **四层可验证的世界态反馈**：

1. **名声与境界眼光（`realm_index` 四段阶梯）**：
   - `0..11`（不堪一击 → 粗通皮毛）：市井长辈唤你“小友/后生”，恶徒视你为肥羊，宗师劝你先打基础；
   - `12..24`（半生不熟 → 已有大成）：街坊交口称赞“少侠身手利落”，客栈茶客开始议论你平定北郊的事迹，二师乐于指点；
   - `25..35`（豁然贯通 → 所向披靡）：县衙捕头以平辈礼相待，拦路低阶恶徒在对话中色厉内荏、多出**「冷眼震慑逼退（免枯燥碾压战，仍给微薄侠义）」**选项；
   - `36..49`（一代宗师 → 返璞归真）：全镇商贩拱手敬称“前辈/宗师”，楚寒江与六派掌门直以平辈论剑，市井传闻反向传颂玩家名号。
2. **善恶道德四段因果与悬赏反转（`morals`，中轴 `128`）**：
   - **`>= 160`（侠肝义胆）**：县衙悬赏赏金 `+15%`、古刹功德额外触发隐秘传闻、锁定归墟古坛正道终局资格；
   - **`128..159`（行侠仗义）**：正常承接安平县衙雷震山动态通缉令；
   - **`100..127`（亦正亦邪）**：县衙告示栏出现“近日有行迹莫测之江湖客出入镇中”警语；回春药铺阎九针开放暗榜悬赏；
   - **`< 100`（心狠手辣）**：
     - 安平县衙【通缉告示牌】动态切换文本，**赫然张贴玩家自己的名字与恶行赏格**；
     - 雷震山见你即拍案怒斥、拒绝发赏且可选直接与捕头激战；
     - 部分正派商铺（如老裁缝孙伯、安平书院顾先生）表现出冷淡或拒售高端货，**但防软锁铁律生效：中立当铺钱掌柜、悦来客栈柳三娘（基础食水宿歇）与回春药铺阎九针（伤药与暗榜）永不因恶名彻底锁死玩家基本生存与基础典当**；
     - 解锁云台山幽谷《赤煞残经》研习资格，且若害死西街明心禅师，触发归墟古坛入魔终局线。
3. **人物生死余波（`npc_killed` 跨角色联动）**：
   - 斩杀疤面恶徒（`npc_killed: npc_evil_ruffian`）→ 悦来客栈柳三娘与西街王阿婆的开场台词立即转为宽慰赞许，酒旗旧通告自然更新；
   - 斩杀明心禅师（`npc_killed: npc_anping_monk_mingxin`）→ 西街老槐下再无诵经声，王阿婆对话浮现惊悸叹息，且永久激活 Pack 3 入魔终局的宿命伏笔；
   - 斩杀任一门派传功师父 → 该门派剩余高阶师长立即将态度切换为冷峻戒备，拒授本门高阶绝学（仍保留切磋/决斗与散人路线，防主线软锁）。
4. **门派敌我与礼遇分流**：本门弟子回山门触发亲切关怀与门派密道通行权；外派访客登门则走礼节寒暄与论武切磋线；逍遥散人则收获隐世前辈独有的惜才评语。

### 2.4 「轻量化突发江湖奇遇」（三大高复用原型）`[设计定案]`

不造独立大地图踩雷系统，全部基于现有 **场景内联可点物 + `spawn_condition` + `random_branch` + 虚拟时钟冷却 `cooldown_ready`** 落地三大低成本高惊喜奇遇原型：

| 奇遇原型 | 挂载节点（分期） | 触发方式与冷却 | 玩法与叙事亮点（零强迫、高回报） |
| :--- | :--- | :--- | :--- |
| **① 客栈夜话（情报传闻型）** | `anping_inn` 悦来客栈【说书茶席】（Pack 1 起，随 Pack 2/3 扩池） | 玩家主动点击【说书茶席】听书（付 5 文茶钱），冷却 `600s`（2 时辰，可用女儿红快进）；走 `random_branch` 确定性抽池。 | 含 60% 江湖风情段子（塑造活世界：如某寨动向、雪岭封山、江南采茶）+ 40% **高价值定向 `add_rumor` 钩子**（未获取时优先吐出：镇内换物线索、剑炉传说、官道劫镖风声、六碑蛛丝马迹）。 |
| **② 官道劫镖（道德抉择与动态遭遇型）** | `central_crossroads` 中原驿道 / `central_north_pass` 北境古道 / `anping_north_road` 北郊林道（Pack 1–2） | 房间内可点【翻倒的镖车】或带 `spawn_condition` + `cooldown_ready`（`1800s`）的临时遭遇事件；绝不进房强制开打，让玩家自己决定是否介入。 | 提供三向纯武侠抉择：① **拔刃护镖**（击败劫匪头目，获银两 + 道德 `+4` + 镖局谢礼与隐秘传闻）；② **趁火打劫**（道德 `-6`，获双倍银两并写入官府风声）；③ **袖手退去**（零消耗离开，保留自由扮演）。 |
| **③ 秘境残碑（复合检定解密型）** | `anping_south_pond` 潭边青石、`yuntai_hollow` 微刻石壁、`hanmei_cliff` 雪崖剑碑（Pack 1–3） | 通过 `visibility_condition`（需听过对应传闻或携特定物件如旧老花镜）点亮可点景物，再用 `enable_condition` 检定读书识字/悟性/福缘/内功（未达标时自动显 `ConditionChip` 精确差值）。 | 一次性或阶梯式悟道奇遇：如参悟雪崖剑碑补全寒梅第 6 剑、借旧老花镜辨认幽谷微刻习《赤煞残经》、高读书识字拓印古碑获潜能与六碑秘辛，彻底消除“黑箱盲点”。 |

### 2.5 剧情事件系统最小 Schema 扩展核对表 `[设计定案]`

严守奥卡姆剃刀：**0 脚本引擎、0 独立 Quest 表、0 破坏 `SaveEnvelope v1`**。下表精准区隔“现成零改”与“M1 最小增量”：

| 类别 | 原语 / 字段 | 归属 | 最小实现要点与向后兼容性 |
| :--- | :--- | :--- | :--- |
| **零改现成能力** | `ConditionExpr` 10 原语、`EffectExpr` 14 原语（含 `add_rumor`）、`lines[].condition`、`visibility_condition`、`enable_condition`、`requires_confirm`、`spawn_condition`、`inline_inspectables` | 现已落盘 `[已验证]` | 今天即可编写全部静态多态对白、10 换物奇遇、生死联动与隐藏暗格。 |
| **本篇新增 #1** | `StatKey` 新增 **`'realm_index'`** | M1-W0（约 5 行代码） | [conditions.ts](file:///D:/projects/wuxia-mud/packages/engine/src/conditions.ts#L31) `readStatValue` 直接返回 `d.realmIndex`（`0..49`），`STAT_LABELS` 记为 `'武艺境界'`；避免用 `exp` 近似境界导致“高经验低武功”错判。 |
| **本篇新增 #2** | `ConditionExpr` 新增 **`{ type: 'has_rumor'; rumor_id: string; status?: 'active' \| 'resolved' \| 'any'; value?: boolean }`** | M1-W0（约 15 行代码） | 直接查询 `state.rumors`，`status` 缺省 `'any'`、`value` 缺省 `true`；让每条传闻天然成为对话/景物/出口解锁锁钥，消除冗余 `flag_heard_*`。 |
| **本篇新增 #3** | `EffectExpr` 新增 **`{ type: 'resolve_rumor'; rumor_id: string }`** + `RumorEntry.status?: 'active' \| 'resolved'` | M1-W0（约 15 行代码） | 旧存档 `RumorEntry` 无 `status` 字段时默认视为 `'active'`，100% 兼容 `SaveEnvelope v1`；《江湖录》按 `active` 在前、`resolved` 折叠在后展示；配合 `ContentRegistry.rumorTextById` 静态文案唯一契约，支持 `WXM1` 密令剥离静态传闻 `text` 并于读档无损回填。 |
| **本篇新增 #4** | `ConditionExpr` 新增 **`{ type: 'npc_defeated'; npc_id: string; min_count?: number }`** | M1-W0（约 12 行代码） | **零新增 `GameState` 字段、零战后脚本钩子**：[combat.ts#L616](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L616)（决斗胜）与 [#L673](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L673)（切磋胜）**均已原生累计 `npcOverrides[npcId].defeatedCount`**！仅在 `conditions.ts` 暴露该只读检定（`min_count` 缺省 `1`），即可一站式驱动“切磋胜掌门取古碑”“击败门派叛徒交差”“击败恶徒但饶命仍获镇民赞誉”全部闭环。 |
| **承接 `08` §5.2 与下篇既有增量** | 条件：`teacher`、`cooldown_ready`；效果：`random_branch`、`advance_time`、`mark_cooldown`、`join_sect`、`clear_combat_status`、`trigger_ending`；独立命令（`GameCommand`）：`BUY_ITEM`、`SELL_ITEM`、`ACCEPT_BOUNTY`、`STUDY_MANUAL` | M1–M2+（三文统一口径） | 全引擎三篇汇总终态严格封顶为 **`ConditionExpr = 14 种（上限 <= 15）`、`EffectExpr = 21 种（上限 <= 22）`**（与下篇 §3.1、架构篇 §2.4 100% 统一；`StatKey` 增 `'realm_index'` 不新增 AST 节点类型），均遵循确定性 PRNG 与 `virtualTimeSec`，永久禁止内嵌脚本引擎。 |

---

## 3. 人物群像与“活江湖”对白设计

### 3.1 55–65 位精雕 NPC 配额规划（总计 59 位，零站桩工具人）`[设计定案]`

拒绝为了凑数量填充复制粘贴的庄丁与教众；每位登场的 NPC 必须至少承担 **“功能服务 / 奇遇换物 / 传闻吐出 / 师承试炼 / 道德检验”** 中的 2 项职责：

| 分期内容包 | 区域分配与 NPC 名额 | 合计 | 单房常驻上限 |
| :--- | :--- | :---: | :---: |
| **Pack 1：`anping_town`** | 安平镇 12 节点（15 位，100% 对齐 `08` §4.3：武馆 1、书院 1、西街 2、东街 1、集市 2、客栈 3、药铺 1、铁铺 1、县衙 1、南郊 1、北郊 1、小院 0） | **15 位** | `<= 3` 位 |
| **Pack 2：`pack2_sects`** | 中原驿道与北境古道 2 位（茶客沈少游、驿卒老赵）+ 玄真观 5 位（松风道人、鹤亭道人、玄微真人、知客小道、叛门剑匪）+ 八卦门 6 位（铁震岳、韩千刃、严紫电、断臂老仆陈伯、演武教头、堡外叛徒）+ 凌雪剑派 6 位（凌霜教习、秦封剑、白沉霜、看山弟子、寒岭匪首、雪崖守碑寒兽） | **19 位** | `<= 3` 位 |
| **Pack 3：`pack3_jianghu_finale`** | 花间阁 5 位（梅婆婆、苏晚词、桑飞虹、李清漪、侍墨女官清墨/晚晴整合精雕）+ 赤莲教 5 位（方执事、赤莲堂主、余沧澜、南疆义士、伪冒恶霸）+ 玄影门 5 位（沉渊、沈墨衣、谢无影、馋嘴弟子陆小胖、海寇暗哨）+ 剑炉山谷 2 位（风百炼、沈青霜）+ 六岭匪寨 6 位精英寨主 + 归墟古坛 2 位（终局真身/心影剑客，明心禅师复用西街真身） | **25 位** | `<= 3` 位 |
| **全三期总计** | 覆盖全部 6 大纯武侠门派 + 逍遥散人 + 城镇百态 + 神兵/六寨/三结局 | **59 位** | **全图永不触发 `>4` 折叠** |

### 3.2 五大人物原型 × 三轴多态对白阶梯规范 `[设计定案]`

为了彻底根治“全游戏 NPC 都是同一口吻的复读机”，将 59 位 NPC 归入 **5 大原型**，并为每类原型定义明确的**多态对白阶梯**：

| 人物原型（`role_tag`） | 境界轴：初出茅庐（`0–11`）→ 略有小成（`12–31`）→ 一代宗师（`32–49`） | 善恶轴：正道（`>=160`） vs 邪道（`<100`） | 门派轴：本门 vs 外派 vs 散人 | 语癖与专属风味 |
| :--- | :--- | :--- | :--- | :--- |
| **① 师长宗师**<br/>（`teacher`） | **初**：温言提点根基、劝勿好高骛远；<br/>**中**：颔首赞其劲力已成气候、点破招式火候；<br/>**宗**：平辈拱手论道、慨叹后生可畏。 | **正**：欣慰托付门中重事与古碑秘辛；<br/>**邪**：正派师长凛然训诫甚至拒授绝学；玄影门等奇门宗师则淡然论实力不拘俗礼。 | **本门**：亲称徒儿/师侄，传授阶梯绝学；<br/>**外派**：客卿之礼，仅切磋印证不外传核心心法；<br/>**散人**：赞其博采众长，点拨拳理异同。 | 善用招式拆解、气机吐纳等武学行话，忌唠叨长篇说教。 |
| **② 市井百姓**<br/>（`villager`） | **初**：拿你当邻家半大孩子，操心温饱活计；<br/>**中**：敬称“少侠”，热衷打听镇外新鲜事；<br/>**宗**：诚惶诚恐又与有荣焉，“安平镇出了位大宗师！” | **正**：笑脸相迎，常免费透露巷尾闲闻；<br/>**邪**：眼神躲闪、语速急促，提及县衙通缉榜时噤声退步。 | 对门派细节外行，却最爱按江湖外号品评各派风评（提供市井视角）。 | 烟火气短句、具象生活词（柴米油盐、针线糖葫芦、井水热茶）。 |
| **③ 隐侠奇人**<br/>（`quest`） | **初**：眼神淡漠或戏谑，言“火候未到，莫问天机”；<br/>**中**：微微抬眼，抛出一两句点拨或试探奇遇；<br/>**宗**：收起锋芒，道破身世、六碑旧怨或倾囊相授基本功至 250 级。 | **正**：明心禅师赞其慈悲、楚寒江愿与同饮；<br/>**邪**：明心禅师低眉叹杀孽过重；黑衣神秘客反露玩味笑意。 | 唯独对**逍遥散人**多一层“同道中人”的赏识评语。 | 惜字如金、留白克制，一句话藏半句伏笔。 |
| **④ 江湖恶徒**<br/>（`hostile`） | **初**：嚣张叫嚣“留下买路钱”；<br/>**中**：收起轻慢，咬牙拔刃称“有些扎手”；<br/>**宗**：低阶匪徒骇然色变、可被一句冷喝吓退；高阶六寨首领则战意森然。 | **正**：痛骂“满口仁义的假正经”；<br/>**邪**：低阶恶徒惊惧称“黑道煞星”，部分支线恶徒可选择威逼勒索或收其口风。 | 见本派叛徒或宿敌门派时额外骂出一句门派旧怨。 | 粗粝直白、带兵刃动作描写，忌现代黑帮口癖。 |
| **⑤ 商贩掌柜**<br/>（`merchant`） | **初**：精明算计，顺带教新手怎么备药备粮；<br/>**中**：热情招呼“常客少侠”，透出外地商队带来的江湖传闻；<br/>**宗**：奉为上宾，自豪夸耀镇店珍品配得上宗师身份。 | **正**：客栈/成衣店多一句暖心叮嘱；<br/>**邪**：正派小匠冷淡简短，中立当铺/客栈仍笑脸做生意但压低嗓音提醒官府风声。 | 见特定门派弟子会搭话提及该派驻地特产或来往香客消息。 | 算盘声、茶香、货品成色描写，每句话自然衔接经济或换物线索。 |

### 3.3 「三槽位台词组装范式」与移动端阅读硬纪律 `[设计定案]`

无需新增任何脚本语法，直接利用现有 [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L331-L336) 的 `lines.filter(evaluateCondition)` 机制，在每位 NPC 对话的 `start` 节点按 **三槽位** 编写：
1. **槽 1（互斥主寒暄 · 完备分区）**：按 `realm_index`（或 `sect`）拆成 3 条**严格互斥且覆盖全值域**的问候语（例如 `< 12` / `12..31` / `>= 32`），保证每次交谈精准命中且仅命中 1 条，绝不空屏。
2. **槽 2（即时情境插话 · 0~1 条）**：追加 1–3 条高优先级条件短句（如重伤提醒 `hp_to_maxhp < 0.8`、恶名反应 `morals < 100`、关联人物身故 `npc_killed`、携关键换物道具），无匹配时静默跳过，有匹配时瞬间带来“NPC 真的看见我状态了”的惊喜感。
3. **槽 3（动作选项区 · 2~5 项）**：用 `visibility_condition` 隐藏未解锁剧透支线，用 `enable_condition` 公开门槛让 `ConditionChip` 自动解释差值，固定保底 1 项「打听近闻」与 1 项「告辞」。
4. **字数铁律（与架构篇统一两级门禁）**：单条 `lines[].text` 按 `codePointLength` 计量推荐 **`24–60` 字符**（超过 **`75` 字符报 Warn**，超过 **`100` 字符报 Error 阻断构建**），确保手机 `21px` 特大字号下也仅占 2–4 行，零滚动压力。

---

### 3.4 完整原创人物卡片与 YAML 结构示例（2 组正交示范）

> **Schema 合规标注**：以下 2 组 YAML 的既有字段 100% 严格对齐 [packages/content-schema/src/schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts)（含 `.strict()` 字段名、三层血量不变式 `hp <= maxhp <= full_hp`、技能槽位与 `skill_levels` 严格对齐、纯武侠 `mp: 0`）；凡涉及 M1 最小增量原语处，均以行末注释 `# [M1-Schema扩展]` 精确标示，方便工程实现一键对照。

#### 人物组 A：市井商贩 × 情报枢纽 × 连锁换物奇遇 —— 柳三娘（`npc_anping_innkeeper_liu`）

| 维度 | 人物设计卡片 |
| :--- | :--- |
| **基本身份** | **柳三娘** · 悦来客栈掌柜（女，34 岁，中立，`merchant`，驻点：`anping_inn`） |
| **性格与语癖** | 泼辣干练、眼明心亮、消息灵通；一手端茶盘一手拨算盘，说话利落带烟火气，常以“客官”“少侠”“前辈”随境界换称呼。 |
| **核心交互职责** | ① **基础商业与宿歇**：出售热肉包、桂花米糕（衔接 Pack 2 官道奇遇#5）、冰糖葫芦（衔接 Pack 1 奇遇#1）、女儿红（衔接小院快进时辰）；引导客栈宿歇；<br/>② **Pack 1 奇遇#3 承载人**：后厨断鲜肉，以祖传【精钢厚背刀】换取集市买来的【鲜猪肉】；<br/>③ **传闻蛛网主枢纽**：根据玩家进度与恶徒生死，吐出北郊、东街糖葫芦、南郊垂钓与中原驿道风声。 |
| **多态反应阶梯** | **初（`0–11`）**：叮嘱出门备干粮；**中（`12–31`）**：称少侠、谈镇外风声；**宗（`32–49`）**：亲自奉热茶敬称前辈；**恶（`<100`）**：压低声线照做生意却提醒官差在查；**带伤**：一眼瞧出血迹催敷药宿歇；**疤面恶徒已除**：喜笑颜开赞北路商旅终于畅通。 |

```yaml
# content/packs/anping_town/npcs.yaml (节选：柳三娘)
npcs:
  - id: npc_anping_innkeeper_liu
    name: 柳三娘
    title: 悦来客栈掌柜
    gender: female
    role_tag: merchant
    sect_id: sect_none
    alignment: neutral
    kill_morals_delta: -8
    look_desc: 年约三旬余，梳着利落的圆髻，青布围裙纤尘不染，眉眼间精明爽快，往来南北客商的消息鲜少瞒得过她。
    killable: true
    can_spar: false
    is_boss: false
    spawn_condition: null
    dialogue_root: dlg_anping_innkeeper_liu
    teachable_skills: []
    shop: # [M1-Schema扩展 · 08 §5.2 P0 商店协议，商品 ID 与售价 100% 对齐下篇 §2.2]
      mode: buy
      stock:
        - { item_id: item_steamed_bun, price: 10 }
        - { item_id: item_clear_water, price: 8 }
        - { item_id: item_food_candied_haw, price: 15 }
        - { item_id: item_food_osmanthus_cake, price: 18 }
        - { item_id: item_drink_nuerhong_wine, price: 120 }
    drops:
      - { item_id: item_steamed_bun, chance: 1.0, min: 2, max: 2 }
    combat_stats:
      age: 34
      str: 14
      agi: 15
      int: 20
      bon: 15
      hp: 110
      maxhp: 110
      full_hp: 110
      fp: 0
      maxfp: 0
      fp_plus: 0
      mp: 0
      maxmp: 0
      mp_plus: 0
      exp: 220
      atk: 5
      pdef: 4
      hit: 3
      eva: 4
      equipped_weapon_id: null
      skill_levels:
        basic_unarmed: 8
        basic_dodge: 10
        basic_parry: 6
      equipped_skills:
        unarmed: basic_unarmed
        weapon: null
        dodge: basic_dodge
        force: null
        parry: basic_parry
        magic: null
      gold_drop: 60
      exp_reward: 40
      pot_reward: 20
```

```yaml
# content/packs/anping_town/dialogues.yaml (节选：柳三娘多态对白 + 奇遇#3 + 传闻)
dialogues:
  - id: dlg_anping_innkeeper_liu
    speaker: npc_anping_innkeeper_liu
    entry_node: start
    nodes:
      start:
        lines:
          # 【槽 1：互斥完备境界阶梯寒暄】
          - text: "柳三娘麻利地擦净红木柜台，抬眼一笑：「小客官面生得很，初来安平镇？热肉包刚出笼，出门前可别饿着肚子。」"
            condition: { type: stat, key: realm_index, op: "<", value: 12 } # [M1-Schema扩展: realm_index]
          - text: "柳三娘手脚麻利地斟上一碗粗茶，笑道：「这不是镇里名声渐起的少侠么？今儿打尖、住店，还是听听南北客商的新风声？」"
            condition:
              all:
                - { type: stat, key: realm_index, op: ">=", value: 12 } # [M1-Schema扩展: realm_index]
                - { type: stat, key: realm_index, op: "<", value: 32 }  # [M1-Schema扩展: realm_index]
          - text: "柳三娘放下算盘亲自捧来一盏新沏的明前茶，微微敛衽：「前辈大驾光临小店，真是蓬荜生辉，但有所需尽管吩咐。」"
            condition: { type: stat, key: realm_index, op: ">=", value: 32 } # [M1-Schema扩展: realm_index]

          # 【槽 2：即时情境与世界态插话（0~N条自动按态叠加）】
          - text: "她瞥见你袖口暗红血渍，眉心一皱：「瞧这伤势不轻，楼上雅间可安歇疗养，莫拿自家身子硬扛。」"
            condition: { type: stat_ratio, key: hp_to_maxhp, op: "<", value: 0.8 }
          - text: "柳三娘眼神朝县衙方向微斜，压低嗓音道：「客官在外名声可不小，小店只论银钱不论恩怨，吃喝照卖，只是自个儿多留神官差。」"
            condition: { type: stat, key: morals, op: "<", value: 100 }
          - text: "「说起来多亏少侠挫了北郊那疤面恶徒的锐气，这两日北边来的货车才算敢进镇了！」"
            condition:
              all:
                - any:
                    - { type: npc_killed, npc_id: npc_evil_ruffian, value: true }
                    - { type: npc_defeated, npc_id: npc_evil_ruffian, min_count: 1 } # [M1-Schema扩展: npc_defeated]
                - { not: { type: flag, key: flag_p1_liu_praised_north, value: true } }

        choices:
          - id: acknowledge_north_peace
            label: 笑道「举手之劳，北路如今太平了」
            visibility_condition:
              all:
                - any:
                    - { type: npc_killed, npc_id: npc_evil_ruffian, value: true }
                    - { type: npc_defeated, npc_id: npc_evil_ruffian, min_count: 1 } # [M1-Schema扩展: npc_defeated]
                - { not: { type: flag, key: flag_p1_liu_praised_north, value: true } }
            next_node: start
            effects:
              - { type: set_flag, key: flag_p1_liu_praised_north, value: true }
              - { type: give_item, item_id: item_steamed_bun, count: 1 }
              - { type: narrative, text: "柳三娘笑眯眯塞来一只刚出笼的热肉包，称这份茶饭算小店请的。" }

          - id: ask_kitchen_trouble
            label: 见后厨烟火未起，顺口问及近况
            visibility_condition:
              not: { type: flag, key: flag_p1_quest_meat_done, value: true }
            next_node: kitchen_trouble
            effects:
              - { type: add_rumor, rumor_id: rumor_p1_liu_meat, text: "悦来客栈柳三娘后厨断了鲜肉，若能从集市杂货行寻来鲜猪肉救急，她愿以灶台旧藏的厚背钢刀相谢。" }

          - id: deliver_fresh_pork
            label: 奉上【鲜猪肉】解后厨燃眉之急
            visibility_condition:
              all:
                - { type: has_rumor, rumor_id: rumor_p1_liu_meat, status: active } # [M1-Schema扩展: has_rumor]
                - { not: { type: flag, key: flag_p1_quest_meat_done, value: true } }
            enable_condition:
              type: has_item
              item_id: item_misc_fresh_pork
              count: 1
            next_node: meat_reward
            effects:
              - { type: remove_item, item_id: item_misc_fresh_pork, count: 1 }
              - { type: set_flag, key: flag_p1_quest_meat_done, value: true }
              - { type: resolve_rumor, rumor_id: rumor_p1_liu_meat } # [M1-Schema扩展: resolve_rumor]
              - { type: give_item, item_id: item_weapon_thick_cleaver, count: 1 }
              - { type: add_stat, key: exp, delta: 120 }
              - { type: add_stat, key: morals, delta: 2 }

          - id: ask_town_gossip
            label: 打听镇上与江湖近闻
            next_node: town_gossip
            effects:
              - { type: add_rumor, rumor_id: rumor_p1_abao_glasses, text: "东街顽童阿宝最馋悦来客栈的冰糖葫芦，昨儿还在巷口拾得一副戴上发晕的奇巧镜片。" }

          - id: leave
            label: 多谢掌柜，告辞
            end: true

      kitchen_trouble:
        lines:
          - text: "柳三娘叹了口气，敲了敲案板：「今日屠户进山未归，后厨鲜肉断了档。连先夫留下的那口厚背精钢刀都闲得快生锈了。」"
          - text: "「客官若路过青石集市钱掌柜那儿，帮我捎块鲜猪肉回来，这口好刀我便做主赠予你防身！」"
        choices:
          - id: back_from_kitchen
            label: 记下了，回头去集市瞧瞧
            next_node: start

      meat_reward:
        lines:
          - text: "柳三娘接过油纸包好的鲜猪肉，喜上眉梢，转身自后厨取出一条青布长裹递来。"
          - text: "「好手脚！这口【精钢厚背刀】沉实利落，在我灶台屈才了，跟着少侠闯江湖才算得其所！」"
        choices:
          - id: finish_meat_quest
            label: 谢过三娘厚赠
            end: true

      town_gossip:
        lines:
          - text: "柳三娘压着茶盏笑道：「东街那小滑头阿宝，方才还趴在门口眼巴巴瞅我摊上的冰糖葫芦，兜里却揣着副亮闪闪的老物件不肯示人。」"
          - text: "「另外堂里角上那位压低斗笠的黑衣客，连着喝了三日闷酒，逢人便打听什么『古坛』与『六块石碑』，瞧着大有来头。」"
        choices:
          - id: back_from_gossip
            label: 多谢告知
            next_node: start
```

---

#### 人物组 B：名门掌门宗师 × 三幕弧光 × 六碑秘辛 —— 玄微真人（`npc_yuntai_xuanwei`）

| 维度 | 人物设计卡片 |
| :--- | :--- |
| **基本身份** | **玄微真人** · 云台山玄真观掌门（男，64 岁，正派，`teacher`，`sect_id: sect_xuanzhen`，驻点：`yuntai_hall`） |
| **性格与语癖** | 清癯平和、内劲深藏如渊，讲话如道家行云流水，绝不涉求神拜鬼法术，句句皆落回“吐纳、借力、化劲、心性”纯传统武侠理路。 |
| **核心交互职责** | ① **玄真观第三幕掌门导师**：本门弟子内力上限 `>= 1200`、两仪归元功 `>= 100`、两仪柔拳 `>= 80`、后天悟性 `>= 26` 且击退山道叛门剑匪（`npc_defeated`）后，可升拜门下传授【两仪玄剑】与本门全部上乘武学至 **`245` 级**（配合 `basic 250/2 + 245 = 370 >= 368` 直冲「返璞归真」）；<br/>② **六碑主线秘辛拼图**：玩家于安平客栈听黑衣神秘客谈及六碑后（`has_rumor: rumor_p1_six_steles_origin`），可向真人叩问十年前封坛往事；<br/>③ **非暴力得碑契约**：无论本门弟子还是外派/散人高手，凡于友好切磋中胜过真人（引擎原生累计 `defeatedCount >= 1`，经 `npc_defeated` 检定），即可获赐【两仪玄岳碑】（`key_p3_stele_xuanzhen`），绝不逼杀正派宗师。 |
| **多态反应阶梯** | **本门弟子**：慈和考校气息火候；**逍遥散人**：抚须叹“无门无派反得逍遥真味”；**他派访客**：执江湖名宿之礼请教武学；**邪道恶名（`<100`）**：清目如电，斥责杀气太盛、暂闭衣钵之门（仍允切磋印证）。 |

```yaml
# content/packs/pack2_sects/npcs.yaml (节选：玄微真人；注：完整终局合包态示意；
# 若仅独立编译 Pack 1+2 而不含 Pack 3，则下述 key_p3_stele_xuanzhen 掉落与六碑对话选项由 Pack 3 的 patches.yaml 增量挂载，确保零悬空引用)
npcs:
  - id: npc_yuntai_xuanwei
    name: 玄微真人
    title: 云台山玄真观掌门
    gender: male
    role_tag: teacher
    sect_id: sect_xuanzhen
    alignment: righteous
    kill_morals_delta: -20
    look_desc: 身着素色青灰道袍，须发半白而双目湛然有神，袖袍垂落间气息绵长不绝，正是以纯内家柔劲享誉武林的玄真一脉宗师。
    killable: true
    can_spar: true
    is_boss: true
    spawn_condition: null
    dialogue_root: dlg_yuntai_xuanwei
    teachable_skills:
      # 掌门全系传授上限 245（与下篇 §1.1 统一，保证 basic 250/2 + 245 = 370 可直冲「返璞归真」）
      - { skill_id: skill_xuanzhen_liangyi_fist,  max_level: 245, condition: { all: [{ type: sect, op: "==", value: sect_xuanzhen }, { type: teacher, op: "==", value: npc_yuntai_xuanwei }] } } # [M1-Schema扩展: teacher]
      - { skill_id: skill_xuanzhen_liangyi_sword, max_level: 245, condition: { all: [{ type: sect, op: "==", value: sect_xuanzhen }, { type: teacher, op: "==", value: npc_yuntai_xuanwei }] } } # [M1-Schema扩展: teacher]
      - { skill_id: skill_xuanzhen_liangyi_force, max_level: 245, condition: { all: [{ type: sect, op: "==", value: sect_xuanzhen }, { type: teacher, op: "==", value: npc_yuntai_xuanwei }] } } # [M1-Schema扩展: teacher]
      - { skill_id: skill_xuanzhen_tayun_step,    max_level: 245, condition: { all: [{ type: sect, op: "==", value: sect_xuanzhen }, { type: teacher, op: "==", value: npc_yuntai_xuanwei }] } } # [M1-Schema扩展: teacher]
    drops:
      # 正道切磋饶命经对话 claim_xuanzhen_stele 赠碑，邪道决斗硬抢经 drops 落袋；key_item 自带 dedup_key 且对话检 not: has_key_item，二路合流零重复
      - { item_id: key_p3_stele_xuanzhen, chance: 1.0, min: 1, max: 1 }
    combat_stats:
      age: 64
      str: 42
      agi: 46
      int: 52
      bon: 56
      hp: 4200
      maxhp: 4200
      full_hp: 4200
      fp: 4800
      maxfp: 4800
      fp_plus: 90
      mp: 0
      maxmp: 0
      mp_plus: 0
      exp: 680000
      atk: 45
      pdef: 42
      hit: 36
      eva: 38
      equipped_weapon_id: item_weapon_liangyi_sword
      skill_levels:
        basic_force: 180
        basic_unarmed: 170
        basic_sword: 180
        basic_dodge: 175
        basic_parry: 180
        skill_xuanzhen_liangyi_force: 180
        skill_xuanzhen_liangyi_fist: 170
        skill_xuanzhen_liangyi_sword: 180
        skill_xuanzhen_tayun_step: 175
      equipped_skills:
        unarmed: skill_xuanzhen_liangyi_fist
        weapon: skill_xuanzhen_liangyi_sword
        dodge: skill_xuanzhen_tayun_step
        force: skill_xuanzhen_liangyi_force
        parry: skill_xuanzhen_liangyi_sword
        magic: null
      gold_drop: 0
      exp_reward: 3500
      pot_reward: 1200
```

```yaml
# content/packs/pack2_sects/dialogues.yaml (节选：玄微真人三轴多态对白 + 升拜 + 六碑秘辛)
dialogues:
  - id: dlg_yuntai_xuanwei
    speaker: npc_yuntai_xuanwei
    entry_node: start
    nodes:
      start:
        lines:
          # 【槽 1：阵营 × 境界互斥完备寒暄】
          - text: "玄微真人自蒲团缓步起身，目光温润地扫过你的呼吸吐纳：「徒儿回来得正好，行气贵在圆转无滞，近来可有所得？」"
            condition: { type: sect, op: "==", value: sect_xuanzhen }
          - text: "玄微真人含笑稽首：「久闻江湖有不倚门阀、博采众长之隐侠，今日观阁下气度，果然不落窠臼。」"
            condition: { type: sect, op: "==", value: sect_xiaoyao }
          - text: "玄微真人微微颔首：「少侠初登云台山，脚步尚有浮躁，不妨先于山前观松风听泉，定一定心神。」"
            condition:
              all:
                - { type: sect, op: "!=", value: sect_xuanzhen }
                - { type: sect, op: "!=", value: sect_xiaoyao }
                - { type: stat, key: realm_index, op: "<", value: 25 } # [M1-Schema扩展: realm_index]
          - text: "玄微真人清目微亮，拱手还礼：「阁下真气凝而不散，已是名动一方的高手，不知莅临荒观有何指教？」"
            condition:
              all:
                - { type: sect, op: "!=", value: sect_xuanzhen }
                - { type: sect, op: "!=", value: sect_xiaoyao }
                - { type: stat, key: realm_index, op: ">=", value: 25 } # [M1-Schema扩展: realm_index]

          # 【槽 2：道德与师门战绩情境插话】
          - text: "真人忽然轻叹一声，神色转肃：「阁下眉宇间煞气颇重，内家柔劲最忌心浮好杀，切记回头是岸。」"
            condition: { type: stat, key: morals, op: "<", value: 100 }
          - text: "「山道叛匪已除，山中香客得以安宁，你这一趟办得甚妥。」"
            condition:
              all:
                - { type: sect, op: "==", value: sect_xuanzhen }
                - { type: npc_defeated, npc_id: npc_yuntai_traitor, min_count: 1 } # [M1-Schema扩展: npc_defeated]

        choices:
          - id: apprentice_to_master
            label: 恳请玄微真人收入门墙，传授两仪上乘剑意
            visibility_condition:
              all:
                - { type: sect, op: "==", value: sect_xuanzhen }
                - { not: { type: teacher, op: "==", value: npc_yuntai_xuanwei } } # [M1-Schema扩展: teacher]
            enable_condition:
              all:
                - { type: stat, key: morals, op: ">=", value: 128 }
                - { type: stat, key: maxfp, op: ">=", value: 1200 }
                - { type: stat, key: int, op: ">=", value: 26 }
                - { type: skill, skill_id: skill_xuanzhen_liangyi_force, op: ">=", value: 100 }
                - { type: skill, skill_id: skill_xuanzhen_liangyi_fist, op: ">=", value: 80 }
                - { type: npc_defeated, npc_id: npc_yuntai_traitor, min_count: 1 } # [M1-Schema扩展: npc_defeated]
            requires_confirm: true
            confirm_warning: "正式拜入玄微真人门下承袭玄真观衣钵？（仍可随时向松风道人补习本门基础功）"
            confirm_label: 执礼拜师
            cancel_label: 容后再议
            next_node: master_accepted
            effects:
              - { type: join_sect, sect_id: sect_xuanzhen, teacher_id: npc_yuntai_xuanwei } # [M1-Schema扩展: join_sect]
              - { type: learn_skill, skill_id: skill_xuanzhen_liangyi_sword, level: 1 }

          - id: ask_six_steles_lore
            label: 请教十年前「六块玄岳古碑」与归墟古坛旧事
            visibility_condition:
              type: has_rumor
              rumor_id: rumor_p1_six_steles_origin # [M1-Schema扩展: has_rumor]
            next_node: six_steles_lore
            effects:
              - { type: add_rumor, rumor_id: rumor_p3_yuntai_stele_test, text: "玄微真人言道，玄真观所守【两仪玄岳碑】关乎武林安危，唯在正殿切磋中印证其两仪柔劲者方可携行。" }

          - id: claim_xuanzhen_stele
            label: 承蒙切磋指点，恳请赐予【两仪玄岳碑】
            visibility_condition:
              all:
                - { type: has_rumor, rumor_id: rumor_p3_yuntai_stele_test } # [M1-Schema扩展: has_rumor]
                - { not: { type: has_key_item, item_id: key_p3_stele_xuanzhen } }
            enable_condition:
              type: npc_defeated
              npc_id: npc_yuntai_xuanwei
              min_count: 1 # [M1-Schema扩展: npc_defeated]
            next_node: stele_granted
            effects:
              - { type: give_item, item_id: key_p3_stele_xuanzhen, count: 1 }
              - { type: resolve_rumor, rumor_id: rumor_p3_yuntai_stele_test } # [M1-Schema扩展: resolve_rumor]

          - id: spar_with_master
            label: 请真人赐教两仪柔劲（点到为止切磋）
            end: true
            effects:
              - { type: start_combat, npc_id: npc_yuntai_xuanwei, mode: spar }

          - id: leave
            label: 稽首告辞
            end: true

      master_accepted:
        lines:
          - text: "玄微真人扶你起身，轻按肩井穴渡入一缕温润真气：「自今日起，你便是我亲传弟子。两仪玄剑重意不重形，切莫负了本心。」"
        choices:
          - id: finish_accept
            label: 谨遵师尊教诲
            end: true

      six_steles_lore:
        lines:
          - text: "玄微真人神色微沉，望向殿外苍松：「十年前有绝世狂徒搅乱江湖，六大门派联手将其镇于归墟古坛，以六块玄岳古碑分守阵眼。」"
          - text: "「近来听闻安平镇客栈有黑衣客打探石碑下落，恐怕旧劫将起。阁下若能在切磋中破我两仪柔劲，贫道愿将本观所守古碑相托。」"
        choices:
          - id: back_from_lore
            label: 晚辈记下了
            next_node: start

      stele_granted:
        lines:
          - text: "玄微真人抚须长笑，自供案锦匣中取出一枚温润古石碑递来：「后生武艺通达，此碑交予你手，老道亦放心了。」"
        choices:
          - id: finish_stele
            label: 郑重收妥古碑
            end: true
```

---

## 4. 地图与纯文字空间叙事

### 4.1 四大区域节奏与属性配置规范 `[设计定案]`

依托 [NodeDefSchema](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L670-L686) 的 `outdoor / safe_zone / rest_spot / fly_anchor` 与 `v0.1.1` 极简主舞台，将全部 **44 个节点**归为四类节奏清晰的空间原型：

| 区域类型 | `outdoor` | `safe_zone` | `rest_spot` | `fly_anchor` | 单区规模 | 体验节奏与设计要求 |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **① 安全城镇**（安平镇） | 街巷 `true`<br/>房舍 `false` | `true`（郊野 `false`） | 小院 `bed`<br/>客栈 `inn` | 1 处（镇西主街） | 12 节点 | **三条实景主街做脊椎，功能房舍一律清幽 1 出口**；出生点 2 步进武馆、武馆 1 步到铁铺；市井烟火与前期生计闭环核心。 |
| **② 门派山门**（六大门派） | 山门/庭院 `true`<br/>大殿 `false` | 山门/大殿 `true`<br/>试炼点 `false` | 无（客卿/弟子凭吸气与疗伤自足） | 每派山脚/山门 1 处 | 每派 3–4 节点 | **三进纵深节奏**：山门锚点（接引与门规）→ 演武前庭（一代/二师传功）→ 掌门正殿（宗师秘辛）→ 可选 1 处后山秘地（奇遇/试炼）。严禁造“客房一二三四”空屋！ |
| **③ 险境秘地**（北郊、南郊、剑炉、六寨、归墟古坛） | 多为 `true`（洞窟/总舵 `false`） | `false` | 无 | 仅剑炉谷口设 1 处；六寨与古坛不设直飞 | 1–6 节点 | 危机感明确、有实战靶子或高价值奇遇残碑；**每个险境必须具备清晰可退回路径或逃跑撤离点**，严禁造无路可退死胡同。 |
| **④ 官道枢纽链**（中原驿道 / 北境古道 / 南疆驿道） | `true` | `true` | 无 | 1 处核心枢纽（中原驿道） | 3 节点四向链 | 拆分为 3 节点四向官道链承接 Pack 1 → 2 → 3 空间扩展，确保**全图任一节点合包后严格 `exits <= 4`**，并安置行商茶客、突发劫镖与通往九州名山的方向牌示。 |

### 4.2 单房信息密度与 `360×780` 视口纯文字两级门禁规范（L1 · 与架构篇 §3.1 统一口径）`[设计定案]`

依据 [formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts#L17)（`CROWD_FOLD_THRESHOLD = 4`）与 [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L1027)（`codePointLength` / `E_R2_03`），与架构篇 §3.1 统一归入 **L1 静态格式与视口约束**，并严格锁定唯一计量口径：**名称、按钮、描写与台词长度统一按 `codePointLength(text)`（可见码点数，含标点）计量**；`ascii_layout` 严格按 `isPureFullwidthCodePoint` 全角列计；内联关键词间距（`E_R2_03 >= 4`）与含 `{weapon}` 占位符的招式模板（`Gate-M1`）沿用 `countHanzi` 计量：

| 字段 / 元素 | 计量口径 | 推荐区间 / Warn 阈值 | 硬红线（Error，阻断构建） | 工程与体验依据 |
| :--- | :---: | :--- | :--- | :--- |
| `node.name`（节点全称） | `codePointLength` | `3–6` 字符 | **`> 8` 字符 Error** | 探索态 `46px` 顶栏左热区（`56–98px`）不与右侧血量胶囊碰撞。 |
| `ascii_layout.cells[].label` | `codePointLength`（纯全角） | `2–4` 全角列 | 非全角、`> 4` 字符或 `col + len + 2 > 14` Error | 对齐 [validateAsciiLayout](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L1101) 14 全角列无换行对齐；横邻留 `>= 1` 列画 `－`，纵邻留 `>= 2` 行画 `｜`。 |
| `exit.label` / `npc.name` | `codePointLength` | `2–5` 字符 | **`exit > 6` / `npc > 6` 字符 Error** | 防止情境行与人物标签在 360px 屏折行拥挤。 |
| `skill.name` / `active.name` / `item.name` | `codePointLength` | `3–7` 字符 | **`skill/active > 8` / `item > 10` 字符 Error** | 战令卡片与神兵名 `<两字前缀>·<2~4字名>` 永不爆框。 |
| `node.desc`（首访全描） | `codePointLength` | 推荐 `45–110` 字符，**`> 120` 字符 Warn** | **`> 160` 字符 Error** | `21px` 特大字号下稳占主舞台上半部，留出空间给 3 条 FIFO 交互反馈。 |
| `node.brief_desc`（复访简描） | `codePointLength` | 推荐 `14–28` 字符，**`> 32` 字符 Warn** | **`> 45` 字符 Error** | 配合 `first_full_revisit_brief` 做到跑图清爽零刷屏。 |
| `dialogue.lines[].text` | `codePointLength` | 推荐 `24–60` 字符，**`> 75` 字符 Warn** | **`> 100` 字符 Error** | 单句在 `21px` 字号下控制在 `3–5` 行，过长须拆多行推进。 |
| `dialogue.choices[].label` | `codePointLength` | 推荐 `<= 16` 字符 | **`> 24` 字符 Error** | 防止对话选项按钮在 `360px` 屏折成三行。 |
| `inline_inspectables` | 个数 & `countHanzi` | `1–3` 个/房 | **`> 3` 个或相邻间距 `< 4` 汉字 Error** | 匹配 `E_R2_03_KEYWORD_SPACING`（注意 `【】` 等标点不计入 `\p{Script=Han}`！），保障手机 `22px` Voronoi 触控零误触。 |
| `exits`（可见出口数） | 个数 | `1–4` 个 | **`> 4` 个 Error** | 永不触发 `CROWD_FOLD_THRESHOLD = 4` 折叠，四正方向 `north/south/east/west` 优先，暗道/进出用 `enter/out/up/down`。 |
| `npcs`（常驻人物数） | 个数 | 推荐 `0–3` 位，**`> 3` 位 Warn** | **`> 4` 位 Error** | 常驻 `<= 3` 为动态悬赏逃犯或限时遭遇预留 1 席，合计数永不触发折叠。 |

### 4.3 隐藏通路与暗格解锁三大纯文字范式 `[设计定案]`

将经典 MUD 的 `search / push wall / enter hole` 优雅转化为手机端零打字直觉探索：
1. **范式 A·景物探查显暗道**：房间 `desc` 写入含蓄白描（如“殿后藤蔓掩映的【青苔石壁】缝隙间隐有山风倒灌”），玩家轻触【青苔石壁】触发 `set_flag: flag_p2_yuntai_found_hollow` 并输出发现窄道的叙事，同房原本设 `visibility_condition: { type: 'flag', key: 'flag_p2_yuntai_found_hollow', value: true }` 的 `dir: enter` 暗道出口随即显现（同时迷雾舆图在踏入后点亮隐藏节点）。
2. **范式 B·传闻/信物点亮微刻暗格**：暗格 `inline_inspectable` 预设 `visibility_condition: { any: [{ type: 'has_rumor', rumor_id: 'rumor_p2_yuntai_hollow_script' }, { type: 'has_item', item_id: 'item_acc_old_glasses' }, { type: 'has_item', item_id: 'item_acc_brass_glasses' }] }`（同时兼容奇遇#1【旧老花镜】与奇遇#2 后钱掌柜复购平替【铜框老花镜】，100% 根治跨期消耗死锁）。未得线索时 `parseInlineInspectableSpans` 将该词按普通纯文本渲染（零剧透）；携带信物或得传闻重返时，下划线自然点亮可交互。
3. **范式 C·透明门槛锁门（拒绝猜谜软锁）**：门派后山或试炼重地采用 `visibility_condition: null` + `enable_condition`（如 `sect == 'sect_lingxue'` 且 `skill_lingxue_hanmei_sword >= 150`），引擎自动向玩家展示准确差值原因。**铁律（对齐 `M1-PLAN-E-06`）**：若设置 `one_way: true` 跳崖/滑坡出口，落点节点**必须存在不依赖内力与轻功的步行 `exits` 或可触发 `teleport` 返回 `respawn_node_id`**（严禁依赖 `fly_anchor` 作为逃生边，防止 `0` 内力或轻功未满 30 级玩家困死崖底），由 L2a 图论校验强制把关。

### 4.4 轻功锚点网络（九州 9 锚点规划）`[设计定案]`

基于 [selectFlyAnchorsTextList](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L224-L263)（室外可用、校验有效轻功与当前内力），全三期精准布设 **9 处核心锚点**，并建议在 M1 为 `selectFlyAnchorsTextList` 增加 **`visitedNodeIds.includes(nodeId)` 过滤**——**初访须徒步走通官道感受江湖距离，踏足后即可轻功瞬渡免除跑图烦躁**：

| 分期 | `anchor_id` | 所在室外节点 | 轻功有效等级门槛 | 耗内（`fp_cost`） | 拓扑辐射范围 |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Pack 1** | `anchor_anping_west` | `anping_west`（安平镇西街） | `30` | `200` | 全安平镇 12 节点核心落脚点 |
| **Pack 2** | `anchor_central_crossroads` | `central_crossroads`（中原驿道） | `30` | `180` | 九州四向分流中枢 |
| **Pack 2** | `anchor_yuntai_foot` | `yuntai_foot`（云台山脚） | `30` | `200` | 玄真观 4 节点 |
| **Pack 2** | `anchor_zhenyuan_gate` | `zhenyuan_gate`（镇远堡门） | `30` | `200` | 八卦门 3 节点 |
| **Pack 2** | `anchor_hanmei_pass` | `hanmei_pass`（寒玉山门） | `40` | `220` | 凌雪剑派 4 节点 |
| **Pack 3** | `anchor_huajian_path` | `huajian_path`（栖霞山径） | `40` | `220` | 花间阁 3 节点 |
| **Pack 3** | `anchor_chilian_post` | `chilian_post`（五指山卡） | `40` | `220` | 赤莲教 3 节点 |
| **Pack 3** | `anchor_xuanying_ferry` | `xuanying_ferry`（海雾渡口） | `50` | `250` | 玄影门 3 节点 |
| **Pack 3** | `anchor_jianlu_gate` | `jianlu_gate`（剑炉谷口） | `60` | `280` | 剑炉山谷 2 节点（后期反复重铸高频刚需） |

*(注：六岭匪寨 6 节点与归墟古坛 1 节点刻意不设直飞锚点，须持密图/六碑由枢纽或县衙引路进入，保留除恶与终局仪式感；同时每个节点皆有安全退回出口。)*

### 4.5 Pack 1（12）→ Pack 2（+13）→ Pack 3（+19）无缝衔接与全图 `exits <= 4` 拓扑验证 `[设计定案]`

为彻底避免单个枢纽节点挂满 7–9 个出口而击穿 `exits <= 4` 硬红线，将中原官道拆分为 **3 节点四向官道链**（`central_north_pass` 北境古道、`central_crossroads` 中原驿道、`central_south_road` 南疆驿道），同时规定**六岭匪寨由 `anping_north_road` 单入口进首寨寒鸦岭、凭密图逐寨单链纵深推进**，使全三期合计 **44 个节点**在合包后**每一个节点均严格满足 `1 <= exits.length <= 4`**：

```mermaid
flowchart TD
    subgraph P1["Pack 1: anping_town（12 节点）"]
        AN["北郊林道 anping_north_road\n（合包后 3 出口：S西街 / N北境古道 / enter寒鸦岭）"]
        AW["安平镇核心（西街/集市/东街 均 4 出口 + 7 清幽单/双口房舍）"]
        AS["南郊柳塘 anping_south_pond\n（合包后 2 出口：N东街 / S中原驿道）"]
        AN --- AW --- AS
    end

    subgraph P2["Pack 2: pack2_sects（+13 节点，累计 25）"]
        NP["北境古道关口 central_north_pass\n（合包后 4 出口：S北郊 / N镇远 / W寒玉 / E剑炉）"]
        CC["中原青石驿道 central_crossroads\n（合包后 4 出口：N南郊 / W云台 / E东海 / S南疆）"]
        YT["云台山 · 玄真观（4 节点）"]
        ZY["北境堡寨 · 八卦门（3 节点）"]
        HM["寒玉山寨 · 凌雪剑派（4 节点）"]
        AN -. "Pack 2 接缝（north/south）" .-> NP
        AS -. "Pack 2 接缝（south/north）" .-> CC
        NP ---|"N"| ZY
        NP ---|"W"| HM
        CC ---|"W"| YT
    end

    subgraph P3["Pack 3: pack3_jianghu_finale（+19 节点，累计 44）"]
        SR["南疆驿道 central_south_road\n（4 出口：N中原 / E栖霞 / S五指 / enter古坛）"]
        HJ["栖霞峰 · 花间阁（3 节点）"]
        CL["五指山 · 赤莲教（3 节点）"]
        XY["东海孤岛 · 玄影门（3 节点）"]
        JL["中原深谷 · 剑炉山谷（2 节点）"]
        LL["六岭匪寨单链（6 节点：寒鸦→赤岩→断魂→铁棘→霜狼→总舵）"]
        GX["归墟古坛（1 终局节点，集齐六碑开启，随时可 out 返回）"]
        CC -. "Pack 3 接缝（E 东海舟渡）" .-> XY
        CC -. "Pack 3 接缝（S 南疆商道）" .-> SR
        NP -. "Pack 3 接缝（E 剑炉隐径，rumor_p1_jianlu_valley解锁）" .-> JL
        AN -. "Pack 3 单入口（enter，凭寒鸦岭密图解锁）" .-> LL
        SR ---|"E"| HJ
        SR ---|"S"| CL
        SR -. "enter（六碑齐聚显现）" .-> GX
    end
```

#### 全枢纽节点合包后出口度数硬核验表（全部 `<= 4`，零例外）

| 枢纽 / 接缝节点 | 所属 Pack | 最终全部可见/解锁出口清单（方向 → 目标） | 出口总数 | 校验结论 |
| :--- | :---: | :--- | :---: | :---: |
| `anping_north_road` | Pack 1 | `S→anping_west`、`N→central_north_pass`（Pack 2）、`enter→liuling_hanya`（Pack 3 密图显） | **`3`** | PASS（`<= 4`） |
| `anping_south_pond` | Pack 1 | `N→anping_east`、`S→central_crossroads`（Pack 2） | **`2`** | PASS（`<= 4`） |
| `central_north_pass` | Pack 2 | `S→anping_north_road`、`N→zhenyuan_gate`、`W→hanmei_pass`、`E→jianlu_gate`（Pack 3 传闻显） | **`4`** | PASS（`<= 4`） |
| `central_crossroads` | Pack 2 | `N→anping_south_pond`、`W→yuntai_foot`、`E→xuanying_ferry`（Pack 3）、`S→central_south_road`（Pack 3） | **`4`** | PASS（`<= 4`） |
| `central_south_road` | Pack 3 | `N→central_crossroads`、`E→huajian_path`、`S→chilian_post`、`enter→guixu_altar`（六碑齐显） | **`4`** | PASS（`<= 4`） |
| `liuling_hanya` ~ `liuling_heifeng`（6 寨） | Pack 3 | 首寨 `out→anping_north_road` + `N→次寨`；中段 `S→前寨` + `N→下寨`（持密图）；总舵 `S→霜狼坞` + `out→anping_north_road` | **各 `2`** | PASS（`<= 4`） |

- **无缝衔接机制（与架构篇对齐）**：Pack 2 / Pack 3 不直接回改 `content/packs/anping_town/maps.yaml`，而是在自身包内提供严格只增式声明补丁 **`patches.yaml`**（`node_patches` / `dialogue_patches`，与 `m1-extensibility-and-maintenance-architecture.md` 统一口径：编译合并阶段向既有 `anping_south_pond`、`anping_north_road`、`central_crossroads`、`central_north_pass` 追加新向出口，禁止覆写与删除，并经 L2a 校验目标合法、出口总数 `<= 4`），使老存档零失效、分包解耦可独立删减。
- **Pack 2 云台山·玄真观（4 节点）14 全角列迷雾舆图精确坐标示范**（经 [validateAsciiLayout](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L1101) 与 [renderRegionAsciiMapGrid](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts#L302) 逐列验算）：
  - `yuntai_hollow`（`山间幽谷`）：`col: 0, row: 0`（占列 `0..5`，`always_visible: false` 迷雾隐藏，发现暗道踏入后才显形与 `－`）
  - `yuntai_hall`（`两仪正殿`）：`col: 7, row: 0`（占列 `7..12`，列 `6` 绘 `－`）
  - `yuntai_courtyard`（`三清前庭`）：`col: 7, row: 2`（占列 `7..12`，行 `1` 列 `9` 绘 `｜`）
  - `yuntai_foot`（`云台山脚`）：`col: 7, row: 4`（占列 `7..12`，行 `3` 列 `9` 绘 `｜`，`always_visible: true`）

```text
【云台山舆图】
［山间幽谷］－［两仪正殿］
　　　　　　　　　｜
　　　　　　　［三清前庭］
　　　　　　　　　｜
　　　　　　　【云台山脚】
【当前所在】　［已探之地］
```
*(每行严格 `<= 13 <= 14` 全角列、零半角字符、零重叠、迷雾关闭时隐藏节点与连线同步消失绝无悬空线条。)*

---

## 5. 可持续的内容生产与自动化质检工作流

### 5.1 `content/packs/` 分包目录与命名空间规范 `[设计定案]`

对齐 [packages/content-schema/src/cli.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts) 的包扫描机制，确立标准化分包布局与防冲突 ID 命名规范：

```text
content/
  bundles.yaml                  # 双目标编译清单（anping-demo 冻结夹具 vs wuxia-world 正式世界包）
  core/
    naming.yaml                 # 世界名、6 大纯武侠门派 + 逍遥散人元数据（M1-W0 清理玄幻残留）
    realms.yaml                 # 50 档武艺境界、6 级轻重、11 级伤势、16 部位与战报词库
    balance.yaml                # 核心数值、离散时钟与经济参数（M1-W0: max_learned_skills -> 30）
    basic-skills.yaml           # 8 门基本功 + 读书识字 + 安平武馆入门功
    common-items.yaml           # 通用食水、伤药、新手装与基础生活道具
  packs/
    anping_demo/                # 【冻结回归夹具】M0/v0.1.1 3 节点 2 NPC 包 -> anping-demo.bundle.json
    anping_town/                # 【Pack 1 · M1】安平镇 12 节点 15 NPC -> 编入 wuxia-world.bundle.json
      pack.yaml                 # 单包元信息与白名单覆盖声明
      maps.yaml                 # 区域节点 + 14 列全角 ascii_layout
      npcs.yaml                 # 15 位 NPC 与商店/传授表
      dialogues.yaml            # 多态对白、镇内 3 奇遇、客栈夜话与悬赏引子
      items.yaml                # 城镇特色装备、食水与奇遇信物
      skills.yaml               # 城镇过渡武学（若有）
    pack2_sects/                # 【Pack 2 · M1.5】北境古道+中原驿道 + 玄真/八卦/凌雪 13 节点 19 NPC
      pack.yaml                 # 单包元信息与依赖声明（requires: [anping_town]）
      patches.yaml              # 只增式 node_patches / dialogue_patches（不修改 anping_town 原文件）
      maps_crossroads.yaml      # 中原青石驿道 + 北境古道关口（单文件控制 <= 400 行便于评审与并行编辑）
      maps_yuntai.yaml
      maps_zhenyuan.yaml
      maps_hanmei.yaml
      npcs.yaml / dialogues_*.yaml / skills.yaml / items.yaml
    pack3_jianghu_finale/       # 【Pack 3 · M2+】南疆驿道 + 花间/赤莲/玄影 + 剑炉 + 六寨 + 归墟古坛 19 节点 25 NPC
```

- **ID 命名空间前缀硬规范（三篇总纲统一采用 `p1 / p2 / p3` 短前缀与 `<region>` 前缀，防跨包撞车）**：
  - 节点：`<region_prefix>_<spot>`（如 `anping_inn`、`central_north_pass`、`yuntai_hall`、`hanmei_cliff`、`liuling_hanya`）；
  - NPC：`npc_<region_or_pack>_<slug>`（如 `npc_anping_innkeeper_liu`、`npc_yuntai_xuanwei`、`npc_yuntai_traitor`；M0 豁免保留 `npc_wu_instructor`、`npc_evil_ruffian`）；
  - 对话：`dlg_<去掉 npc_ 后的主体>`（1:1 映射，如 `dlg_anping_innkeeper_liu`、`dlg_yuntai_xuanwei`）；旗标：`flag_p<N>_<topic>`；变量：`var_p<N>_<topic>`；传闻：`rumor_p<N>_<topic>`；信物：`key_p<N>_<slug>`（M0 保留 `key_wuguan_badge`）；新物品：`item_<cat>_<slug>`（M0 保留 `common-items.yaml` 原 ID）；门派武学：`skill_<sect>_<slug>`；绝招：`act_<sect_or_skill>_<move>`。
- **双目标构建隔离**：`anping-demo.bundle.json` 长期服务 M0/v0.1.1 黄金回放测试零破坏；正式移动端加载 `wuxia-world.bundle.json`（按声明顺序合并 `anping_town` → `pack2_sects` → `pack3_jianghu_finale`），老存档位于 `anping_west` / `anping_inn` / `anping_north_road` 100% 平滑兼容。

### 5.2 L1 / L2a / L2b / L3 四级自动化质检红线（与架构篇 §3 100% 统一分层命名）`[设计定案]`

随着内容规模从 3 节点扩至 **44 节点、59 位 NPC**、数百条对话与几十条传闻，单靠人工肉眼审读必然漏出死路、断学与文案撑屏。统一采用架构篇 **L1 / L2a / L2b / L3** 四级自动化质检命名，全部集成至 `pnpm content:lint`、`pnpm content:balance-check`、`pnpm check:*` 与 CI：

| 校验层级 | 落地状态 | 核心自动化红线（任一 Error 失败直接阻断合并与打包） |
| :--- | :--- | :--- |
| **L1 · 结构、命名空间与手机 `360×780` 视口红线** | **现已实现 + M1 增补**<br/>([schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts)) | 1. 全量 Zod `.strict()` 字段与数值不变式（`hp <= maxhp <= full_hp`、`schema_version` 防降级）、UTF-8 无 BOM + LF 换行；<br/>2. `FORBIDDEN_GRAPHIC_KEYS` 零图形字段、`ProseTemplateStringSchema` 占位符白名单、`L1_NAMESPACE_VIOLATION` 命名空间前缀、`L1_PACK_DEPENDENCY_UNMET` 分包依赖与只增补丁检查；<br/>3. `validateAsciiLayout` 严格 14 全角列、纯全角字符、同行零重叠、邻边横距 `>= 1` 列 / 纵距 `>= 2` 行确保连线可见；<br/>4. `E_R2_03` 内联关键词存在、零重叠、同段相邻间距严格 `>= 4` 汉字（`countHanzi`）；<br/>5. **手机 `360×780` 两级视口文案与密度红线（`L1_VIEWPORT_TEXT_BUDGET`，与架构篇 §3.1 100% 统一，见 §4.2）**：短/长文案统一按 `codePointLength` 计量，`node.desc`（`>120` Warn / **`>160` Error**）、`node.brief_desc`（`>32` Warn / **`>45` Error**）、`dialogue.lines[].text`（`>75` Warn / **`>100` Error**）、`dialogue.choices[].label`（**`>24` Error**）、`inline_inspectables`（**`>3` Error**）、`exits`（**`>4` Error**）、常驻 `npcs`（`>3` Warn / **`>4` Error**）。 |
| **L2a · 引用闭环、图论防软锁与师承/对话安全** | **现已实现 + M1-W0 补齐** | 1. 现有：全量 `node/npc/skill/item/dialogue/sect` 悬空引用、`key_item` 禁售禁毁、NPC 装备/武学槽位兼容；<br/>2. **传闻与标记闭环**：`rumor_id` 闭环检查（每条 `has_rumor` / `resolve_rumor` 必存在 `add_rumor` 生产源）+ **`L2A_RUMOR_TEXT_CONFLICT`（同一 `rumor_id` 全包静态文案必须唯一，保障 `WXM1` 剥离回填）**；`flag` / `var` 只读死条件报 Error、只写未读报 Warning；`patches.yaml` 目标存在、零覆写冲突且叠加后 `exits.length <= 4`；<br/>3. **图论防孤岛与防零内力陷阱（严格排除 `fly_anchor`！）**：`L2A_GRAPH_UNREACHABLE` 自 `starter_node_id` **仅沿 `exits` 与可触发 `teleport` 做正向 BFS**（严禁把 `fly_anchor` 当可达边，防止漏写陆路接缝而假阳性放行）；`L2A_GRAPH_TRAP_NODE` 对所有非终局节点做反向零内力可达 `respawn_node_id` 校验（**同样严禁依赖 `fly_anchor`**，保证任意 `one_way: true` 落点均可安全步行/传出）；<br/>4. **师承防断学与奇遇防绝版**：`L2A_TEACHER_SOFTLOCK` 严禁各派一代入门师父 `teachable_skills[].condition` 锁定 `teacher == self`；`L2A_UNOBTAINABLE_KEY` / `L2A_UNOBTAINABLE_TRADE_ITEM` 校验所有关键信物皆有来源、所有 `remove_item` 换物普通道具至少存在 1 处可重复获取途径（商店/可重采集/可重刷掉落）；<br/>5. **对话防空屏与防死循环**：`L2A_DIALOGUE_EMPTY_LINES` 校验每个对话节点 `lines` 必含无条件兜底行或静态完备分区；`L2A_DIALOGUE_NO_EXIT` 反向 BFS 确认每棵对话树必有有限步到达 `end: true` / `start_combat` / `teleport` 的退出路径。 |
| **L2b · 引擎公式数值经济、洁净室与零图形门禁** | **现已实现 + M1 扩展** | 1. 数值与经济平衡（`scripts/check-balance.mjs`，复调 `@wuxia/engine` 真实公式，详见下篇 Gate-M1~M6）：7 折当铺零套利、分期防破防内伤比、五派蒙特卡洛 DPS/TTK 均衡与束脩可解性；<br/>2. **纯武侠与洁净室扫描**（[scripts/check-cleanroom.mjs](file:///D:/projects/wuxia-mud/scripts/check-cleanroom.mjs)）：M1-W0 追加封禁玄幻法术/变身污染词、`软猬甲` 及 `08` CR Round 1 拦截的高重合招式名组合，并在 `wuxia-world` 断言 `0` `magic` 武学、`0` `maxmp > 0` NPC；<br/>3. **绝对零图形扫描**（[scripts/check-zero-graphics.mjs](file:///D:/projects/wuxia-mud/scripts/check-zero-graphics.mjs)）：持续 0 SVG / 0 Canvas / 0 图片 / 0 Emoji 与 `U+2600..U+27BF` 杂项符号。 |
| **L3 · 确定性回放、存档自愈与真机视口烟测** | **M0 既有 + 逐 Pack 扩充** | 单包固定种子 Golden Replay（含 `WXM1 <= 3,000` 校验）、历史版本存档兼容矩阵（`reconcileStateWithRegistry` 无损回填传闻与自愈）与 `360×780@2x` 真机视口 / 双包体预算 / `sha256` SRI 验收（详见架构篇 §3.4）。 |

### 5.3 单人 + AI 协作的内容生产 5 步标准作业流 `[设计定案]`

1. **卡片定稿**：先按 §3.4 / §4.1 模板写出 10 行人物卡片或节点拓扑草图（锁定人设、3 轴台词、传闻生产/消费点与防软锁获取路径）；
2. **分包填表**：在对应 `content/packs/<pack_id>/` 下编写 YAML（UTF-8 无 BOM，LF），单文件控制在 `<= 400` 行；
3. **三道自动门禁秒检**：执行 `pnpm content:lint`（L1 + L2a + L2b）+ `pnpm check:cleanroom` + `pnpm check:zero-graphics`，全部 0 Error 方可进入试玩；
4. **CLI 确定性剧本通关**：以固定随机种子运行 `apps/cli-runner` 自动化剧本，跑通该 Pack 全部核心奇遇链、拜师升阶与正邪分支并固化为 Golden Replay；
5. **手机视口抽检**：在 `360×780`（`17px` 与 `21px` 特大字号）下抽查新场景舆图对齐、内联关键词触控间距与对话单屏阅读舒适度。

### 5.4 “先做什么最先好玩”的优先级实施路线图（Playable-First）`[设计定案]`

坚持**纵向切片先出完整好玩体验**，绝不先铺 44 个空荡荡的毛坯房间：

| 波次 | 建议周期 | 交付切片 | 为何先做这一步（核心爽点验收标准） |
| :--- | :--- | :--- | :--- |
| **Phase 0：`M1-W0` 纯武侠与质检地基** | 1–2 天 | ① 清除 `naming.yaml` 中 `sect_wanshou`/`sect_tianshi`（同步 2 处测试）；`balance.yaml` `max_learned_skills: 20 -> 30`；<br/>② 落地 4 项极简叙事扩展（`realm_index`、`has_rumor`、`resolve_rumor`、`npc_defeated`）与 `08` §5.2 P0 原语（`shop`、`random_branch`、`advance_time`）；<br/>③ 上线 L2a/L2b 静态校验与 `check-cleanroom` 纯武侠词表扩充。 | 彻底扫除“武侠创角蹦出茅山法术”出戏点；把防死路、防断学、防超长文案焊进自动化闸门，后续填内容越填越稳。 |
| **Phase 1：`M1-W1` Pack 1 安平镇完整版（最先爆发好玩度！）** | 4–6 天 | 落地 `content/packs/anping_town/` **12 节点 + 15 位多态对白 NPC + 3 条镇内连锁换物奇遇 + 商店/7 折当铺 + 义工/运石/垂钓 + 书院读书 + 客栈夜话传闻 + 正邪双轨悬赏初版 + 黑衣神秘客六碑引子**；同步配置 `anping_demo` 与 `wuxia-world` 双构建目标。 | **投入产出比最高的一跃**：游戏立刻从“3 房间骨架 Demo”蜕变为 **2–4 小时烟火气十足的微缩武侠沙盒**，新手在镇里听闲话、换兵器护甲、钓鱼打工、选正邪悬赏，立刻上头！ |
| **Phase 2：`M1.5-W2` Pack 2 三大正交门派 + 散人起步** | 6–8 天 | 落地 `join_sect / teacher / STUDY_MANUAL`、已访轻功锚点过滤与战中 Buff/临时缴械/6 连击扩展；交付 `pack2_sects/` **13 节点（中原驿道 + 北境古道 + 玄真观/八卦门/凌雪剑派）+ 19 位 NPC + 三幕门派弧光 + 3 部散人奇书 + 官道劫镖奇遇**。 | 撑起 **10+ 小时核心武侠成长弧光**：柔剑、刚刀、快剑与无门派散人四大风格分庭抗礼，轻功飞渡九州爽感成型，突破「一代宗师」门槛。 |
| **Phase 3：`M2-W3` Pack 3 余下三派 + 神兵 + 六寨 + 三结局** | 7–10 天 | 落地 `ai_profile`、自铸神兵实例与 `trigger_ending`；交付 `pack3_jianghu_finale/` **19 节点（南疆驿道 + 花间阁/赤莲教/玄影门 + 剑炉山谷 + 六岭匪寨 + 归墟古坛）+ 25 位 NPC + 六碑三结局 + 11 档纯武侠评语**。 | 达成 **20–35 小时完整闭环单周目**：全六派齐备、四兵试炼自铸命名神兵、连破六寨冲刺「返璞归真」、揭晓黑衣客与明心禅师宿命终局。 |
| **Phase 4：`M2+-W4` 长尾可插拔扩展包（按需）** | 持续迭代 | 在不触动核心代码与旧存档前提下，按玩家反馈增量挂载 Pack 4 纯武侠拓展（如第 7 纯武侠门派「青囊谷」医毒点穴或「铁衣门」横练形意、单机侠侣小筑、更多客栈夜话事件池）。 | 验证“零改代码可持续加内容”的长期生命力。 |

---

## 6. 证据分层与跨文档对齐检查

### 明确结论（已验证）
1. 仓库当前 `v0.1.1` 已具备 14 全角列迷雾舆图、内联可点景物间距校验、`lines[].condition` 多态台词过滤、`add_rumor` 传闻写入、`override.defeatedCount` 胜场统计与 `stageBlocks` 当下聚焦主舞台；仅需 4 项极简叙事原语（`realm_index`、`has_rumor`、`resolve_rumor`、`npc_defeated`）与 `08` §5.2 既定 P0/P1 原语（全引擎终态严守 `14` 条件 `<= 15` / `21` 效果 `<= 22`），即可在不引入脚本引擎和臃肿任务追踪 UI 的前提下完整承载全三期 **44 节点（全图每节点 `exits <= 4`）、59 位 NPC** 剧情生态。
2. `content/core/naming.yaml` 当前仍残留 `sect_wanshou` 与 `sect_tianshi`，`content/core/balance.yaml` 当前 `max_learned_skills` 仍为 `20`，均已明确归入 `M1-W0` 首步闭环。

### 与同批兄弟文档的边界对齐
- **与下篇 `m1-skills-and-items-design.md` 100% 统一**：本篇所有实体 ID、商品售价与掌门上限已与下篇单一真相源完全对齐（`item_food_candied_haw: 15两`、`item_food_osmanthus_cake: 18两`、`item_drink_nuerhong_wine: 120两`、`item_misc_fresh_pork`、`item_weapon_thick_cleaver`、`item_weapon_liangyi_sword`、`item_acc_old_glasses / item_acc_brass_glasses`、`key_p3_stele_xuanzhen`「两仪玄岳碑」、`skill_xuanzhen_*` 且掌门传授上限统一为 `max_level: 245`）；
- **与架构篇 `m1-extensibility-and-maintenance-architecture.md` 100% 统一**：本篇采用统一 `p1 / p2 / p3` 短前缀、只增式 `patches.yaml`（`node_patches` / `dialogue_patches`）、`content/bundles.yaml` 双构建目标（`anping-demo` 冻结夹具 vs `wuxia-world` 多包合集）、`pack.yaml` 清单、两级手机视口 Warn/Error 门禁表与 AST 终态上限（`14 <= 15` 条件 / `21 <= 22` 效果）。

### 待核项
- `docs/research/08-hero-lore-and-content-blueprint.md` 文首待用户拍板的 4 项轻量风格选项（6 派 vs 7 派、首批 3 派显示名沿用现有 vs 古典雅号、是否彻底取消男女入派硬锁、纯古风正剧 vs 温和市井幽默）→ **待核**（最小核验条件：用户最终勾选确认；本规划已按默认推荐项“6 大纯武侠门派 + 逍遥散人、取消性别硬锁、正剧主线 + 温和市井烟火”先行对齐，若用户选择备选项仅改文案/门规条件，不改架构）。

---

## 7. CR Round 1 修订追踪表

| CR 编号 | 级别 | 问题摘要 | 本篇修订落点与闭环内容 | 状态 |
| :--- | :---: | :--- | :--- | :---: |
| **`M1-D1-02`** | **P1** | `central_crossroads` 挂接 9 出口击穿自定 `exits <= 4` 硬红线；六岭匪寨未明确单入口链式递进 | 修订 §0.1/§0.2/§1.2/§4.1/§4.5/§5.1/§5.4/§6：将官道拆分为 3 节点四向链（`central_north_pass` / `central_crossroads` / `central_south_road`），明确六寨由 `anping_north_road` 单入口进寒鸦岭逐寨链式推进，附全枢纽出口度数核验表，全图 44 节点每节点严格 `1 <= exits <= 4` | **已闭环** |
| **`M1-D1-03`** | **P1** | 柳三娘商品 ID/售价、玄微真人武学/兵器/古碑 ID 与 `max_level: 200`、以及 `flag/rumor/key` 包前缀与下篇/架构篇冲突 | 修订 §2.1/§2.2/§3.4/§4.3/§5.1/§6：全篇统一采用 `p1/p2/p3` 短前缀与下篇正式 `item_<cat>_*` / `skill_<sect>_*` / `key_p3_stele_*`（统一称「两仪玄岳碑」等六碑）、柳三娘商品定价（糖葫芦 15 / 女儿红 120）、玄微真人全系 `max_level: 245`（保障冲返璞归真）及跨包独立编译注释 | **已闭环** |
| **`M1-D1-05`** | **P1** | 手机 `360×780` 视口文案/密度阈值及 Warn/Error 级别与架构篇打架；AST 终态预算未显式对齐 | 修订 §0.2/§2.5/§3.3/§4.2/§5.2/§6：与架构篇统一同一份两级 Warn/Error 门禁表（`desc 120/160`、`brief_desc 32/45`、`lines 75/100`、`choice 24`、`exits >4 Err`、常驻 `npcs >3 Warn / >4 Err`），并写明跨三篇 AST 终态 `14 <= 15` 条件 / `21 <= 22` 效果 | **已闭环** |
| **`M1-D1-06`** | **P2** | 奇遇#6 陈伯换书防未读误交懊悔；玄微真人 `drops` 与切磋赠碑补双路合流注释 | 修订 §2.2 八卦门第二幕（堡外叛徒可冷却重刷 + 陈伯善意提醒先翻阅步法精要）与 §3.4 玄微真人 `drops`（补明正道切磋赠碑与邪道决斗硬抢经 `dedup_key` 二路合流零重复） | **已闭环** |
| **`M1-PLAN-E-02`** | **P1** | `WXM1 <= 3,000` 需静态传闻剥离与回填支撑 | 修订 §2.1/§2.5/§5.2：在 L2a 增补 `L2A_RUMOR_TEXT_CONFLICT`（同一 `rumor_id` 全包静态文案唯一）契约，配合 `ContentRegistry.rumorTextById` 与 `reconcileStateWithRegistry()` 实现 `WXM1` 无损剥离回填 | **已闭环** |
| **`M1-PLAN-E-05`** | **P1** | 示范 YAML NPC ID 未带区域前缀（`npc_innkeeper_liu` / `npc_xuanzhen_master`），及跨三文拓扑/前缀/上限对齐 | 修订 §2.3/§3.4/§5.1：全量对齐 `npc_<region_or_pack>_<slug>` 与 `dlg_<主体>`（`npc_anping_innkeeper_liu` / `npc_anping_monk_mingxin` / `npc_yuntai_xuanwei`），与 §4.5 全图 `exits <= 4` 及 `max_level: 245` 一并闭环 | **已闭环** |
| **`M1-PLAN-E-06`** | **P1** | 图论可达/逃生 BFS 不可纳入 `fly_anchor`；跨文 `L1/L2a/L2b/L3` 分层命名与字数计量口径不统一 | 修订 §0.2/§3.3/§4.2/§4.3/§5.2：明确 `L2A_GRAPH_UNREACHABLE` 与 `L2A_GRAPH_TRAP_NODE` 严格排除 `fly_anchor`（仅走 `exits` + 可触发 `teleport`）；全篇统一架构篇 `L1/L2a/L2b/L3` 四级命名、`codePointLength`（短/长文案）与 `countHanzi`（关键词间距/招式模板）计量口径及唯一两级 Warn/Error 阈值表 | **已闭环** |
