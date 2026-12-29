# 《武侠文字坛（wuxia-mud）》基于《英雄坛说》经典纯武侠框架的全流程手机端操作优化分析
> **【文档状态 · 部分已被覆盖】**：全项目唯一单一真理源请以 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) 为准；本文 Tier B（M1 便捷操作）与 Tier C `C1-C5` 剪裁红线继续有效，旧 4 行 `[休整]` 抽屉、手动闭关及旧包体账本已作废，逐行核对见 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md)。  
> **文档路径**：[hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md)  
> **对齐目标**：严格落实用户核心指示——**「兼顾开发难度，先拿《英雄坛说》作为整个框架避免复杂化，在此基础上系统分析如何优化手机端操作」**。  
> **承接基线**：承接已完成对抗收敛的 5 项试玩痛点（20+ 合互闪、饱食/饮水繁琐、切磋战后状态、一键调息/冲关/请教、去点击器核心乐趣）与已落盘的 `v0.1.1 / v0.1.2` 现网代码，向《英雄坛说》**完整单周目游玩周期的全部 6 大操作环节**做系统化审计与 ROI 分级规划。  
> **证据分层**：全文严格标注 **`[已验证]`**（经仓库一手实码与参考研究报告逐行核验）、**`[设计定案]`**（可执行优化规约）与 **`[待核]`**（附最小核验条件）。  
> **硬红线声明**：100% 洁净室纯传统武侠（6 大纯武侠门派 + 逍遥散人，零法术/零变身/零现代恶搞梗/零第三方版权专名）；0 Emoji 及杂项符号（`U+2600..U+27BF` / `U+1F000..U+1FAFF`）；0 SVG / 0 Canvas / 0 CSS 图形进度条；雷打不动保持 4 底部页签（`江湖 / 武学 / 行囊 / 更多`），严禁新增第 5 底栏或内嵌脚本引擎。

---

## 目录

1. [第一性原理：锁定《英雄坛说》经典纯武侠 5 步框架（为何绝不复杂化）](#1-第一性原理锁定英雄坛说经典纯武侠-5-步框架为何绝不复杂化)
2. [全游玩周期 6 大操作环节痛点审计与手机端极简优化](#2-全游玩周期-6-大操作环节痛点审计与手机端极简优化)
   - [2.1 环节 ①：探索与跑图](#21-环节-探索与跑图)
   - [2.2 环节 ②：战斗节奏与高频操作](#22-环节-战斗节奏与高频操作)
   - [2.3 环节 ③：休整与修炼整备](#23-环节-休整与修炼整备)
   - [2.4 环节 ④：经济、行囊与日常生计](#24-环节-经济行囊与日常生计)
   - [2.5 环节 ⑤：拜师、换师与奇遇信息](#25-环节-拜师换师与奇遇信息)
   - [2.6 环节 ⑥：手机单手可达性与版本更新](#26-环节-手机单手可达性与版本更新)
3. [开发难度 × 体验收益（ROI）分级矩阵（Tier A / Tier B / Tier C）](#3-开发难度--体验收益roi分级矩阵tier-a--tier-b--tier-c)
4. [`360×780` 手机端纯文字高频界面瘦身草图](#4-360780-手机端纯文字高频界面瘦身草图)
5. [证据分层、包体红线与既有测试防踩坑清单](#5-证据分层包体红线与既有测试防踩坑清单)
6. [CR Round 1 逐项闭环修订追踪表](#6-cr-round-1-逐项闭环修订追踪表)

---

## 1. 第一性原理：锁定《英雄坛说》经典纯武侠 5 步框架（为何绝不复杂化）

### 1.1 为什么先锁死《英雄坛说》骨架？
经一手源码核验（[01-rmxp-hero-analysis.md](file:///D:/projects/wuxia-mud/docs/research/01-rmxp-hero-analysis.md) 与 [08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md) **`[已验证]`**）：
1. **玩法闭环已经过二十年验证，零试错风险**：黄金版《英雄坛说》本质是一套极其紧凑的「极短引子 + 城镇起家 + 六派/散人养成 + 50 档武艺境界 + 铸剑试炼 + 六碑三结局」单机纯武侠沙盒，主线六块古碑 100% 只归属六大传统纯武侠门派，天然不需要复杂子系统撑场面。
2. **现网引擎 80% 骨架已经对齐该框架**：三层气血（`hp <= maxhp <= fullHp`）、双层内力（`fp / maxfp`）、五维武学槽（拳脚/兵刃/轻功/内功/招架）、8 槽装备、50 档武艺评价、道德中轴 `128`、14 列全角迷雾舆图、内联可点景物与锁标条件对话已全部在 `packages/engine` 与 `packages/content-schema` 落盘。
3. **开发成本与游玩摩擦的真正矛盾不在“系统不够多”，而在“把文曲星 2001 年的物理按键苦力原封不动搬上了手机触屏”**：
   - 当年文曲星按住方向键走 40×40 格子、按住确认键挂 90 下打坐、按 40 下请教、打 25 合互闪强盗、反复开菜单吃肉包喝井水，在手机单手竖屏上瞬间放大为“无脑点击器”的疲惫感。
   - 因此，**最高 ROI 路线是「框架做减法（零花哨新系统、去玄幻、去空屋），操作做压缩（把零思考量的机械重复压成 1 次点击），把 100% 思考时间还给武侠决策」**。

### 1.2 《英雄坛说》纯武侠 5 步经典主循环闭环图

```mermaid
flowchart LR
    S1["1. 安平镇起步 (Pack 1)\n生计攒第一桶金 / 武馆筑基\n书院识字 / 镇内连锁奇遇 / 正邪悬赏"]
    S2["2. 六大纯武侠门派或散人 (Pack 2-3)\n玄真 / 八卦 / 凌雪 / 花间 / 赤莲 / 玄影\n或不拜师研读残卷成逍遥散人"]
    S3["3. 50 档武艺境界攀升\n0 不堪一击 至 49 返璞归真\n五槽配招 / 8 槽兵甲 / 道德 128 分化"]
    S4["4. 剑炉铸剑与六岭除恶 (Pack 3)\n脱离茅山迁中原 / 四兵试炼自铸神兵\n6 场精英寨主连战验构筑"]
    S5["5. 六碑三结局与 11 档评语 (Pack 3)\n切磋六派掌门集六块玄岳古碑\n归墟古坛触发正道 / 入魔 / 自在终局"]

    S1 --> S2 --> S3 --> S4 --> S5
    S3 -. "回城 1 键消化潜能与内力\n调整构筑挑战更高目标" .-> S2
    S5 -. "通关留档继续游历\n或换门派 / 道德重开周目" .-> S1
```

### 1.3 框架边界锁定表（保留骨架 / 剥离包袱 / 坚决不造）

| 维度 | 坚决保留的《英雄坛说》纯武侠灵魂 | 坚决剥离的原版冗余 / 玄幻包袱 | 坚决不造的高成本花哨系统 |
| :--- | :--- | :--- | :--- |
| **世界与门派** | 安平镇微缩生活圈 + 6 大传统纯武侠门派（玄真观/八卦门/凌雪剑派/花间阁/赤莲教/玄影门）+ 逍遥散人奇书线 | 茅山法术（`MP`/冥思/法点/三系咒术）、兽王变身、60% 注水空屋与 22 名复制杂兵、游戏厅跳舞/投篮、第四面墙恶搞结局 | 全图百人后台 AI 自主恋爱/仇杀/迁徙、复杂昼夜营业时间卡点 |
| **成长与数值** | 50 档成语武艺评价、五维武学槽 + 严格招架匹配、8 槽装备、经验门槛 `lv^3/10`、内力加力与空手/持械分工 | 饱食/饮水强迫消耗条、读档卸装备、无出口铸剑谷、无确认吞 50 万两、三大任务除零 Bug | 独立装备强化精炼体系、宠物/坐骑/羁绊抽卡、跨服数值滚服长跑 |
| **战斗与抉择** | 1v1 紧凑回合纯文字评书战报（5–9 合）、加力与绝招时机博弈、三层伤势（外伤吸气 vs 内伤服药/疗伤）、道德 `128` 分化与「饶命/斩杀」 | `25%` 同级互闪刮痧、招架纯 `0` 伤空转、切磋残血逼调息、战败醒来剩 `1 HP`、敌人绝招永久销毁神兵 | 额外通用「守势/架势切换」状态机（挤爆 360px 屏幕）、全自动战斗挂机宏 |
| **交互与导航** | 无红色感叹号探索感、NPC 闲话串联 10 条换物奇遇、14 全角列迷雾舆图、轻功飞渡锚点、4 底栏极简纯文字壳层 | 40×40 格子步步走、不可点纯文字轻功表、90 下打坐 / 40 下请教、单买单卖、无完成标记的传闻列表 | 第 5 底部页签、独立 Quest 任务追踪引擎、内嵌 Lua/DSL 脚本引擎 |

> **反“点击器”核心乐趣分工**：把**营地机械转化**（回血、冲内力上限、学满武功、买 10 个米糕、清杂物）全部压缩为 **1 次点击**，玩家把思考全部花在 4 件真正的武侠决策上——① **潜能与银两投向**（先读书省潜能、冲轻功飞渡、升内功加力还是买兵甲）；② **五槽武学与兵甲克制**（重甲切空手/破甲、高闪切长鞭/定身、持械宗师切临时缴械）；③ **5–9 合实战回合博弈**（加力几成、自僵直杀招时机、伤药控内伤线、止损撤退）；④ **无箭头传闻推理与善恶扮演**。

---

## 2. 全游玩周期 6 大操作环节痛点审计与手机端极简优化

本节全部痛点均经逐行核查 `apps/mobile-web/src/` 与 `packages/engine/src/` 现网源码定位 **`[已验证]`**，按玩家完整单周目必经的 6 个操作环节逐项给出**现状根因、实测点击数、极简优化方案与最低开发成本实现路径**。

---

### 2.1 环节 ①：探索与跑图

#### 现网一手代码审计 `[已验证]`
1. **舆图仅只读展示，跨房全靠手动步步走**：[AsciiGridBox.tsx#L33-L46](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AsciiGridBox.tsx#L33-L46) 仅渲染不可交互的 `<span>` 字符格；[PureTextOverlaySheet.tsx#L868-L883](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L868-L883) 的舆图页下方仅列出当前房间「邻接去向」。到了 Pack 1（12 节点）或 Pack 3（44 节点），从「青瓦小院」去「南郊柳塘」或「安平县衙」每次都要连续点击 4–5 次出口。
2. **轻功落点列表尚未接通点击按钮**：核验 [PureTextOverlaySheet.tsx#L884-L893](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L884-L893)，`selectFlyAnchorsTextList` 已在引擎算好 `enabled / disabledReason / fpCost`，但 UI 层居然只渲染了静态不可点的 `<div className="sub-note">`，且 [engine.ts#L326-L334](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L326-L334) 仅有无条件 `TELEPORT` 而尚未封装扣内力、验轻功的 `FLY_TO_ANCHOR`。
3. **室内禁轻功造成无谓 2 步折返**：[queries.ts#L257-L259](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L257-L259) 沿用原版严格室外限制（`!isOutdoor` 禁用），玩家在客栈睡完或武馆学完想飞赴门派，被迫多点 1 次出门再开舆图飞渡。
4. **复访简景 `环顾` 短链现状核实（已纠偏）**：一手复核 [TextBlockView.tsx#L90-L95](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L90-L95) 确认，Web 端在 `briefMode === 'first_full_revisit_brief'` 复访简景句末**早已实装** 1-tap 可点 `inspect_link` **`环顾`**（派发 `{ type: 'LOOK', expand: 'all' }` 原地展开全部景物，且受 `storage-and-shell.test.tsx#L239` 与 `viewport-smoke.mjs#L514-L526` 硬断言保护），无需在 `formatter.ts` 重复追加第二枚短链。

#### 手机端极简优化方案 `[设计定案]`
1. **本境舆图「已探安全节点」点击直达（直接复用既有 `BatchPlan(kind: 'walk_path')`，零新界面）**：
   - 保持 14 全角列 `AsciiGridBox` 排版不变；在其下方将「邻接去向」扩展为两行紧凑纯文字按钮组：**「邻接去向」** + **「本境速达（已探）」**（列出当前区域内已探明且与当前位置通过**满足条件且非单向锁阻的安全路径**相连的高频地标，如 `武馆 / 客栈 / 集市 / 书院 / 县衙 / 小院`）。
   - 点击即用本地最短路径 BFS 计算路径并直接复用既有 [batch.ts#L217](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L217) 的 **`BatchPlan(kind: 'walk_path')`** 同步一步执行：逐边校验 `visibility_condition && enable_condition`（绝不穿墙越门禁、绝不空降未探险区或绕过 Boss 路障），按真实步数 `k × walk_step_sec` 推进虚拟时钟，直接渲染终点房间头（零中间房间刷屏）。
   - **收益**：安平镇内跨 3–4 房办事从 **`4–5 次点击` → `2–3 次点击`**（更多→舆图→点目标地标；镇内高频回小院/客栈无需记住东南西北）。
2. **接通轻功落点可点按钮 + 默认允许安全室内起飞 + 快捷回城**：
   - 将 [PureTextOverlaySheet.tsx#L884-L893](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L884-L893) 静态 `<div>` 升级为可点胶囊按钮，派发引擎命令 **`FLY_TO_ANCHOR { anchorId }`**（验脱战、非闭关、`dodgeEffLv >= min_dodge_efflv`、`fp >= fp_cost`，扣内力并落点、清 `previousNodeId`）。
   - 默认放宽室内起飞限制（`allowIndoorFly` 默认开启，承接 `01` §1.3 `$fly_in` 现代改良），脱战下在武馆/客栈/山门殿内可直接飞渡九州 9 大锚点；在「九州大势」页顶置 **`[轻功归返·安平镇西]`**，跨区回城从 **`8–12 次点击` → `2 次点击`**。
3. **探索底栏清晰分层 + 保持既有复访 `环顾` 展开机制**：
   - 保持 [ContextQuickTextRow.tsx#L733-L826](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L733-L826) 双行拇指分层（上行 `人物 + 休整`，下行 `去向 + ←来路`），配合 `08` 高密度 44 节点架构（全图每房 NPC `<= 3` 人、出口 `<= 4` 处，永不触发折叠拥挤）；
   - 沿用 [TextBlockView.tsx#L90-L95](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L90-L95) 既有复访句末 1-tap `环顾` 展开景物，**严禁在 `formatter.ts` 重复追加 `［细察景物］`**（闭环 `OPS-PLAN-E-05`）。

---

### 2.2 环节 ②：战斗节奏与高频操作

#### 现网一手代码审计 `[已验证]`
1. **同级 `25%` 命中导致 20+ 合互闪刮痧**：[formulas.ts#L114-L126](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L114-L126) 三次方公式在 `Lv 0..8` 被截断成 `1`，且 [combat.ts#L288-L342](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L288-L342) 用两段独立 `50% × 50%` 乘法门且闪/架均 `0` 伤，实测持剑打疤面恶徒平均 **`15.5–24 合`**，中期同阶平均 **`22.8 合`**。
2. **切磋完残血残内，逼玩家每次试招后手动调息**：[combat.ts#L671-L714](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L671-L714) 切磋结束后只保底 `hp = 1`，未复原战前气血与内力。
3. **单绝招被迫开二级抽屉**：[ContextQuickTextRow.tsx#L317-L326](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L317-L326) 无论玩家已解锁几招绝招，一律只显示 `[绝招]` 按钮，点开抽屉再点 `[流云疾刺]`（**2 次点击**），前中期绝大多数时候只有 1 招绝招，白多 1 步且遮挡战报。
4. **战败还阳回小院只留 `hp = 1`**：[combat.ts#L731-L745](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L731-L745) 战败传回 `homeNodeId` 后虽已设 `maxhp = fullHp`，却硬把 `hp` 设为 `1`，逼玩家醒来再连点 3–4 下调息或跑客栈才能重新出门。
5. **加力记忆与战报流速记忆现状**：`player.fpPlus` 已随存档跨战持久记忆（[state-types.ts#L100](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L100)），`prefs.combatSpeed` 已随 IndexedDB 跨战持久记忆（[PureTextStatusHeader.tsx#L144-L150](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L144-L150)）；战利品已由 `grantDuelRewardsInPlace` 自动入囊并自带 `overflowStash` 满包防蒸发保护（[combat.ts#L607-L657](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L607-L657)）。

#### 手机端极简优化方案 `[设计定案]`
1. **战斗节奏重算（承接已收敛模型，零增新按钮）**：
   - `computeKfPower` 补低阶线性底数 `12 + 3 × attr1`（消除 `Lv 0..8` 武器命中/等级失灵死区，终局占比仅 `~1%` 不破坏后期三次方压制）；
   - 闪避与招架由串行乘法门改为**单骰三态权重表 `10·AP : 3·DP : 2·PP`**：同级直击 `66.7%`（100% 伤害 + 正常破防判内伤）、轻功闪避 `20.0%`（纯 `0` 伤）、招架卸力 `13.3%`（**严格 `0` 内伤且绝不触发点穴定身等控制副作用**，仅受 `25%` 卸力余震外伤 `max(1, floor(hpDmg*0.25) - floor(pdef/4))`，单/多段均拆出独立 `parry` 渲染分支并按 `AUD-01/09` 双色输出真实 `hpDamage` + `applyFrameAtBeat: true` 防剧透，闭环 `HO-D1-03 / OPS-PLAN-E-01`）。
   - **收益**：持青钢剑打强盗从 **`15.5–24 合` 压至 `5.8 合`**，重招打高闪胜率从崩盘的 `4.9%` 恢复为 `51.9%`（高闪仍能闪避 `49.3%`），彻底告别无聊互瞪眼；疤面恶徒开场补 1 句自然提示引导空手新手先领武馆免费剑。
2. **切磋战后自动无损复原（`preSpar` 战前快照精确回写，严堵白嫖漏洞 + 切磋「收手」必成）**：
   - `START_COMBAT(mode: 'spar')` 开战记录可选字段 `preSpar: { hp, maxhp, fp, mp }`；
   - 全部 **4 个切磋退战出口**（`spar_win` / `spar_loss` / `COMBAT_FLEE` / `max_rounds_draw`）统一执行 `restoreSparVitalsInPlace` **精确赋值回写战前快照**（`maxhp = snap.maxhp; hp = snap.hp; fp = snap.fp; mp = snap.mp`，严禁用 `Math.max(cur, snap)`，彻底堵死“残血有内进切磋 → 第 1 合吸气回满血 → 第 2 合秒收手”0 耗内白嫖满血及洗旧内伤套利，闭环 `OPS-PLAN-E-02`）；满状态切磋完仍 100% 满血满内零损耗；
   - 切磋中 `resolveCombatUseItemInPlace` 礼貌拦截真药消耗（「切磋点到为止，战后自动复原，无需耗费丹药」），前端切磋态直接隐藏 `[服药]` 钮防白亏银两；
   - 切磋态下 `[逃跑]` 按钮文案显示为 **`[收手]`**，跳过逃跑掷骰与僵直/Boss 拦截 **100% 即刻拱手罢手**并触发 `preSpar` 复原（事件保持 `result: 'fled'` 且不累加 `defeatedCount`；`AUD-13` 僵直/Boss 禁逃仅限 `duel` 生死决斗）。
3. **单绝招 1-tap 直出（`< 10 行` 改动，省 50% 绝招点击 + 严防 360px 折行）**：
   - 当 **`deck.specials.length === 1 && Array.from(sp.name).length <= 6`** 时，战斗第一行按钮直接渲染该绝招名（如 **`[流云疾刺]`**），**绝不拼接长 `disabledReason`**（冷却态最多显紧凑 `流云疾刺(2)` 或灰显招名并将原因置入 `title`，且 `.combat-deck-row > .chrome-action-btn` 补 `white-space: nowrap`，严守 `360px` 3 等分格 `96px` 单行宽度，闭环 `OPS-PLAN-E-04`）；当拥有 `>= 2` 招或超长招名时自动退回 `[绝招]` 抽屉。
4. **保持加力与流速持久记忆 + 战利品自动入囊 + 暂存一键直取**：
   - 保持 `player.fpPlus` 与 `prefs.combatSpeed` 持久记忆，并在轻触主舞台任意空白处可随时瞬出当前拍（[PureTextScrollStage.tsx#L202](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L202) 既有手势，免够顶栏 `[快进]`）；
   - 战利品继续 100% 自动入囊；当 `overflowStash.length > 0` 时，探索顶栏左区标示 `暂存待取`，进 `[行囊]` 首行 1 键 `[取回至行囊]`。
5. **战败自动回小院满外伤气血（改 1 行 `0 B`，消除醒来 `1 HP` 摩擦）**：
   - [combat.ts#L737-L738](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L737-L738) 真战败还阳回 `homeNodeId` 时改为 **`maxhp = fullHp; hp = maxhp;`**（文案：「重伤昏迷，幸得乡邻抬回【青瓦小院】静养苏醒，内外伤势已然痊愈」）。
   - **防套利边界**：战败还阳仍强制传回小院、清空 `previousNodeId`、推进虚拟时钟（M1 接入动态通缉后同步清空当前在途悬赏），绝不可能优于 `[一键调息]` 或客栈宿歇，彻底无套利空间。

---

### 2.3 环节 ③：休整与修炼整备

#### 现网一手代码审计 `[已验证]`
1. **饱食/饮水强迫条全链路打断体验**：[clock.ts#L156-L172](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L156-L172)、[cultivation.ts#L136,301,448](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L136)、[batch.ts#L43-L66](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L43-L66) 及 3 个 UI 壳层反复警告「腹饥/口渴」并强行中断打坐与请教，毫无策略深度。
2. **休整与冲关点击次数爆炸**：战后回满需连点 `吸气 + 疗伤(N次) + 打坐回气`（**6–10 次点击**）；[ContextQuickTextRow.tsx#L484](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L484) `meditate_fp` 默认粒度 `'one_step'`（只破 `+1` 档），冲 `maxfp 10 → 100` 要按 **90 下**；[ContextQuickTextRow.tsx#L666](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L666) 请教默认 `+1 级`，学满 40 级要按 **40 下**；且 [batch.ts#L277,377](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L277) 每 tick 深拷贝 2 次状态，放大 `maxSteps` 会卡顿。
3. **新学武学极易忘装备（头号新手卡点）**：核验 [effects.ts#L672-L688](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L672-L688) 与 [cultivation.ts#L157-L242](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L157-L242)，玩家找周教头学会《归元吐纳功》或《清风剑法》后，武学槽位依然全空（`null`）；结果回到主屏点 `[休整]` 发现打坐仍是灰的（提示“须先激发门派内功”），或者持剑上阵却在挥基本剑法且看不到绝招，被迫手动切 `武学 → 找功法 → 点激发 → 再点配为招架`（**4–5 步**）。
4. **离线闭关练功入口缺失**：[App.tsx#L31-L45](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L31-L45) 与 [gameStore.ts#L772-L777](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L772-L777) 已实现切回前台与行动前无感自动出关结算，且 [clock.ts#L300-L358](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L300-L358) 已完备支持离线练功（`kind: 'practice'`），但 `[休整]` 抽屉与 `[武学]` 页目前**仅暴露了闭关打坐（`meditate_fp`）**，玩家内力满瓶颈后无法一键闭关练功。

#### 手机端极简优化方案 `[设计定案]`
1. **彻底砍掉饱食/饮水强迫生存条（零破坏 `SaveEnvelope v1` + 封死 `add_stat: fp` 套利，闭环 `HO-D1-01 / OPS-PLAN-E-03`）**：
   - 保持 `CURRENT_SAVE_SCHEMA_VERSION = 1` 与 `PlayerState.food / water` 静默字段不删（100% 兼容老存档与 `WXM1` 校验和）；
   - `clock.ts` 停扣 `food/water`，非战斗自然微回无条件生效；删除 `cultivation.ts` / `batch.ts` 全部饥渴拦截；删除顶栏、人物页、`[休整]` 抽屉全部食水字段与「腹饥/口渴」警告（**直接净省 `-400 ~ -500 B` gzip，替整个 `v0.1.2` 腾出包体空间！**）；
   - **封死内力补给越界漏洞**：修正 [effects.ts#L508-L514](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L508-L514) 正向 `add_stat: fp` 封顶于 **`Math.max(p.fp, p.maxfp)`**（原为 `2×maxfp`，会允许饮水把 `fp` 灌超 `maxfp` 0 秒破境；修复后仅补回内力绝不灌入双倍破境区，也不倒扣已打坐超储的内力），并与 `checkItemUseEffectiveness` 对齐（`maxfp === 0` 时饮用【竹筒清水】被 `AUD-14` 拦截并清晰提示先打坐修出内力上限）；
   - **道具与老水井无漏洞重塑（两文统一采方案甲）**：原【热肉包 / 酱牛肉】改为脱战廉价即时回外伤气血道具（`+45 hp`），原【竹筒清水 / 清露茶】改为脱战廉价回内力道具（`+35 fp`，受 `maxfp` 封顶）；**西街【老水井】严禁做成 0 冷却免费回血回蓝泉水**（防架空客栈/肉包/一键调息经济），改为**纯市井烟火风物 + 江湖传闻提示**（`once: false`，仅 `narrative` + `add_rumor` 提示客栈免费宿歇与向周教头讨剑，0 数值套利、0 引擎新代码），奇遇美食与女儿红功能不变。
2. **`[一键调息]` 统合战后恢复（`6–10 次 → 1 次`，抽屉瘦身为 4 行，补齐全 6 态边界，闭环 `HO-D1-02 / HO-D1-05 / OPS-PLAN-E-03`）**：
   - 新增引擎纯命令 **`AUTO_RECOVER`**，置于 `[休整]` 抽屉首行（点击顶栏血量胶囊即达），吸收探索态零散的 `吸气` + `疗伤` 2 行（引擎底层仍保留 `RECOVER_HP` / `HEAL_INJURY` 兼容 CLI 与单测）：
     - ① **满状态 `0` 秒早退**不空转时间；
     - ② **安全床榻优先（且不被冷却或内伤卡死）**：身处客栈（`rest_spot: 'inn'`）未冷却 → 直接宿歇全复；身处卧榻（`rest_spot: 'bed'`）未冷却且**无内伤** → 直接卧榻小憩；若 `bed` 未冷却、同时带内伤与外伤/缺内，且**无法靠内功自疗内伤**时 → 优先执行卧榻小憩复外伤与内力并提示剩余内伤；客栈/卧榻冷却中 → 平滑穿透走内功调息；
     - ③ **已配门派内功但 `maxfp === 0` 显式早退**：提示 **`内力上限尚为 0，请先点一次「打坐冲关」凝炼内力，或赴客栈宿歇/服金创药`**（`0` 秒早退，防 `refillFp` 被 `maxfp=0` 封顶空转）；
     - ④ **未激发门派内功但有存量 `fp > 0` 且 `hp < maxhp`**：直接调用 `recoverHpOutOfCombatInPlace` 吸气补外伤（完整保留 `AUD-04 / AUD-11` 能力不退化）；
     - ⑤ **有门派内功且 `maxfp > 0`**：单次 `cloneState` 内存紧循环自动串跑「`疗内伤`（若满足门槛）→ `吸气`（补满外伤）→ `打坐回气`（补回 `maxfp`，严格不越界冲双倍破境）」，带严进益守卫防死循环，仅吐 **1 条汇总账单**（含恢复明细与消耗时辰）；
     - ⑥ **无门派内功且无存量内力 / 内伤 `<33%` 重伤无法自疗**：明确给出 1 句下一步指引（服金创药 / 吃热肉包 / 赴客栈宿歇 / 找周教头学内功）。
3. **`[打坐冲关]` 解析步进直冲瓶颈 & `[请教/演练]` 一键学满（`90 次 / 40 次 → 1 次`，零半途截断，闭环 `HO-D1-02 / OPS-PLAN-E-03 / OPS-PLAN-E-04`）**：
   - **`meditate_fp` 按 `+1 maxfp` 破境解析步进**：利用打坐零 RNG 且单次破境严格耗时 `fillSec + perCapSec (30s)` 的数学不变性，`until_stop` 紧循环直接以 `O(fullFp - maxfp)` 步进至瓶颈（解决 `maxSteps: 600` 在安平武馆 `0→500` 需 `3,811` tick 时半途掐死的 Bug，`0→2,500` 耗时 `< 0.5 ms`，同步保持 `fullHp` 联动成长与虚拟时钟/年岁完全等价）；**`[休整]` 抽屉移除粒度切换控件（固定一键直冲上限，与 §4.1 草图及工程方案 100% 一致）**；
   - **`learn / practice` 单拷贝内存紧循环**：入口 1 次 `cloneState`，安全上限提至 **`>= 5,000`**（解决 `0→40` 级需 `~2,214` tick 被 `600` 截断的问题，`< 5 ms` 一次直达瓶颈，出口仅产 1 条汇总 `TextBlock` 与单条 `recentLogs`）；师承 `[请教]` 与武学页 `[演练]` 保留清晰 2 档 **`一键学满 / 升1级`**（砍掉冗余 `单次` 档）。
4. **新学武学防忘装备（打通“先领剑→学剑法→再穿剑”闭环，零破坏空手流与既有测试，闭环 `HO-D1-04 / OPS-PLAN-E-04`）**：
   - **护栏 A（`Tier A` 立刻合入 · 首次习得非基础武学空槽安全自动激发 + 主动穿剑空槽联动，`~17 行`）**：
     - ① 首次习得（`learn_skill` 效果或 `learnSkillInPlace` 严格在 **[cultivation.ts#L230-L235](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L230-L235) `oldLevel === 0 && learned.level >= 1` 突破后**，绝不在 `L156` 占位处）非基础特殊武学且目标主槽为空时自动激发：`force / dodge / unarmed` 空槽即激发；`weapon` 类仅在玩家已持匹配 `weapon_type` 兵器且**本次确实写入原本为空的 `weapon` 主槽**时，才在 `parry === null` 时同步配为招架（防 `weapon` 已有 `basic_sword` 时单写 `parry` 触发失配！）；
     - ② 在 [effects.ts#L134](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L134) `equipItemInPlace` 补 ~5 行：仅当玩家**主动穿戴兵器**且 `equippedSkills.weapon === null` 时，若已习得（`level >= 1`）**恰好 1 门**与该兵器 `weapon_type` 匹配的非基础武学，自动激发至 `weapon` 主槽（`parry === null` 时同步配招架）并在提示中写明；**绝不在拾取/获赠兵器时自动穿戴兵器**（100% 保护空手流，且 `cli-golden-replay.test.ts#L107` 穿剑时尚未学《清风剑法》零回归，彻底打通“先领剑→学清风剑法→再穿剑”新手首战路径！）。
   - **护栏 B（`Tier B` 顺手补齐 · 换功自动联配招架 + 非空槽行内直切）**：在 `[武学]` 页点击激发一门兵刃/拳脚主功时，若当前招架槽为空或正配着刚被替换下来的旧主功（导致 `parry_requires_matching_attack` 瞬间失配降防），自动联动把招架槽切齐至新主功并写明提示「已同步配为招架」；若新学武学对应槽位已有旧功，则在反馈行内附带 1 枚 **`［立即切换为当前主功］`** 直达链。
5. **离线闭关无感衔接 + 智能练功闭关**：
   - 保持现有 `visibilitychange` 切回前台与操作前自动 `RESOLVE_OFFLINE` 无感衔接；
   - 在 `[休整]` 抽屉的 `[离线闭关]` 行增加轻量智能判断：若内力未达 `fullFp` 瓶颈则默认 `闭关打坐`；若内力已达上限且存在可自练的已配武学，则自动切换提示为 **`[闭关演练 · {主武学名}]`**（同时在 `[武学]` 页可演练武学卡片旁补 1 枚 `[闭关]` 行内钮），零新增菜单即可彻底盘活既有离线练功引擎。

---

### 2.4 环节 ④：经济、行囊与日常生计

#### 现网一手代码审计与 M1 蓝图对照 `[已验证]`
1. **商店与当铺尚未实装（M1 / Pack 1 首波落地）**：核验 [08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md) §5.2，`NpcDef.shop` 与 `BUY_ITEM` / `SELL_ITEM` 规划于 Pack 1 落地，但原版 `01` §6.4 存在单件重复买（奇遇需买 10 份桂花米糕、10 个肉包、2 串糖葫芦）、逐件点卖杂物、以及误卖秘籍/奇遇道具/信物的历史大坑。
2. **获赠/购入装备未提供快捷穿戴**：核验 [dialogues.yaml#L19](file:///D:/projects/wuxia-mud/content/packs/anping_demo/dialogues.yaml#L19)，周教头赠予【青钢长剑】后只放进背包，玩家须“关对话 → 点底栏行囊 → 翻找长剑 → 点穿戴”（**4 步**）；实测极多新手忘了穿剑、空手打北郊强盗被暴打。（注意：`equipItemInPlace` 是穿/卸切换 toggle，若直接在 `give_item` 静默自动穿戴，会导致 [cli-golden-replay.test.ts#L107](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L107) 的 `装备 青钢长剑` 反向卸下长剑！故应优先采用行内 1-tap 直穿链，仅对明确标注 `auto_equip: true` 的开局初始衣物保持静默穿戴。）
3. **日常生计机械重复高**：原版王阿婆义工需反复“对话→做 1 次→对话”跑 10 趟；南郊钓鱼 30 尾 × 50% 上钩 = 平均点 **60 下**且每钓 2 次还要补血；运石需东郊→南郊步步往返。

#### 手机端极简优化方案 `[设计定案]`
1. **商店批量购买（复用 NPC 底部抽屉，0 新增底栏）**：
   - `BUY_ITEM { npcId, itemId, count }` 原生带 `count` 参数；商店每条可叠加货品右侧直接渲染紧凑纯文字行内按钮 **`[买1]` `[买5]` `[买10]`**（银两不足的档位灰显，不可叠加装备仅显 `[买1]`）；
   - 仅当单笔总额 `>= 1000 两`（或购买高价珍品）时弹 `TwoStepConfirmPrompt` 二次确认，平时买 10 份桂花米糕 / 10 个热肉包 / 5 份金创药从 **`10 次点击` → `1 次点击`**。
2. **当铺「一键典当闲置杂物」（四重白名单锁死防误卖）**：
   - 在聚宝当铺（`mode: 'pawn' | 'both'`）抽屉顶部提供 **`[一键典当杂物（X 件 · 得 Y 两）]`**，严格使用**窄白名单**筛选待售物（绝不用黑名单防漏锁）：
     1. 永久锁死：所有**已穿戴装备**（`equippedGear`）、**关键信物**（`key_item: true`）、**武学秘籍**（`type: 'manual'`）、**自铸神兵**（`player.customWeapon`，对齐已封存 M1 总纲 `M1-PLAN-E-03`，闭环 `OPS-PLAN-E-06`）及 `sellable: false` 道具；
     2. 永久排除一键范围：所有**丹药**（`medicine`）、**食水特产与酒**（`food / drink`，覆盖肉包/米糕/糖葫芦/女儿红等全部换物奇遇刚需）、**钓具/佩饰**（覆盖老花镜/钓竿/鱼篓）及标记 `quest_exchange: true`（*M1 `ItemDefSchema` 新增可选布尔字段，默认 `false`，闭环 `HO-D1-05`*）的道具（此类仅允许玩家手动逐项典当）；
     3. 仅自动勾选：`type === 'misc' && sellable && !quest_exchange` 的纯战利品杂物 + 同槽位**严格数值弱于当前已穿戴装备且无特殊词条**的冗余普通旧兵甲；
     4. 点击前一行明示待典当清单与精确 7 折总价，10 件杂物从 **`20 次点击` → `1–2 次点击`**，且 0 误卖风险。
3. **购入 / 获赠装备行内 1-tap 一键穿戴**：
   - 通过 `BUY_ITEM` 购入装备或通过 `give_item` 获赠装备时，若玩家尚未穿戴该件，在系统反馈句末直接附加纯文字直达链 **`［立即穿戴（攻+12 命+4）］`**（直接复用 `previewEquipTextDiff` 对比当前槽位差值），轻触 1 下直接穿戴，省去切底栏翻行囊 4 步且 **100% 零破坏 `EQUIP_ITEM` 显式语义与 CLI 黄金回放**。
4. **义工 / 运石 / 垂钓去机械重复（保留烟火，砍掉纯手酸）**：
   - **邻里义工（西街【院边柴垛】）**：向王阿婆接活后，【院边柴垛】直接提供 **`[做一趟]` / `[连做 3 趟]`**（扣气血前自动校验安全底线，低于 `30%` 气血提前停手提示调息，永不致死），彻底免除“柴垛↔王阿婆”反复乒乓对话。
   - **南郊运石（南郊【修堤石堆】）**：合入南郊单点执行，走虚拟时钟冷却（快速模式 `90s`，随打坐/走图自然消化），单次厚酬免空图折返。
   - **南郊垂钓（15 尾青鲤换秋水青锋剑）**：
     - ① 只要行囊持有钓竿与鱼篓即可直接垂钓（无需反复手动装备/卸下 `rod` 槽）；
     - ② 提供 **`[抛竿一次]`** 与 **`[静钓半时辰（连抛 5 竿）]`**（一次确定性跑 5 次 `random_branch` 并合并耗时与收获，如 `静钓半时辰：起竿 5 次，获青鲤 ×3（已集 9/15）`），将取剑操作从 **`~60 次点击` 压至 `5–6 次点击`**！

---

### 2.5 环节 ⑤：拜师、换师与奇遇信息

#### 现网一手代码审计 `[已验证]`
1. **《江湖录》传闻只进不出，完成不划掉**：核验 [state-types.ts#L116-L119](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L116-L119) 与 [PureTextOverlaySheet.tsx#L926-L935](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L926-L935)，`RumorEntry` 仅有 `{ id, text }`，既无完成态也无分组；玩家完成「持木牌请教归元吐纳功」或除掉「疤面恶徒」后，旧传闻仍堆在列表里与新线索混为一团。
2. **多条件拜师/升阶门槛不易逐项对照**：核验 [queries.ts#L378-L380](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L378-L380)，对话选项 `explainConditions` 虽已算好逐条差值数组 `explanations`，但 [formatter.ts#L477-L479](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts#L477-L479) 仅把拼接后的单行 `disabledReason` 丢给前端，手机 `360px` 屏遇到掌门 4 项硬条件（如 `内力上限>=800、镇岳吐纳>=100、开山劈风刀>=100、功绩>=2`）时会挤成一团难核对；且 [queries.ts#L321-L327](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L321-L327) 的 NPC 请教列表未按“当前可学优先”排序，也未直显经验瓶颈精确缺口。
3. **人物页未显示当前师尊**：`PlayerState` 目前只有 `sectId`（尚未落 `teacherId`，规划于 Pack 2），升拜二师/掌门后若隔天上线，容易忘记自己当前挂在哪位师长名下以及还能向谁补基础功。

#### 手机端极简优化方案 `[设计定案]`
1. **零红色感叹号，但绝不逼玩家拿纸笔抄线索（《江湖录》自动收录 + 自动划掉）**：
   - 严守 `m1-content-expansion-master-plan.md` §2.1 契约：所有 NPC 闲话/告示/残碑线索自动 `add_rumor` 收录至《江湖录》，文案统一用**江湖传闻口吻**（严禁写成“任务 1/5：去找阿宝”）；
   - 达成闭环时在同一 `effects[]` 调 **`resolve_rumor`** 将 `RumorEntry.status` 置为 `'resolved'`（旧存档缺省视为 `'active'`，100% 兼容 `SaveEnvelope v1`）；
   - 《江湖录》顶部仅展示 **3–6 条未解活跃传闻**，已了结见闻自动以灰字删除线折入底部的 **`[已了结见闻（N）]`** 折叠区（默认收起，点开可回顾）。隔三天打开手机，点 `更多 → 江湖录` **2 秒看清当下活线索**！
2. **师承拜师 / 升阶多行精确差值清单（1 瞥核对，零盲猜）**：
   - 对话中带多个未满足 `enable_condition` 的拜师/升阶选项，直接复用 `DialogueChoiceVM.explanations`（**引擎层已算好，无需重造！**），在锁标选项下方以紧凑浅字逐条列出差值与状态（如 `内力上限 520/800（差 280） · 镇岳吐纳 100/100（已达） · 劈风刀 72/100（差 28）`）；
   - 严格贯彻一代师父防断学硬规则（一代师父 `teachable_skills` 只检 `sect == 'sect_xxx'`，升拜二师/掌门永不锁死补学基础功）；
   - 人物页 `师承` 栏显示 `门派 · 师从{师尊名}`；NPC 请教列表将**当前可学武学自动置顶**，因经验门槛受阻时副标直显精确缺口（如 `缺经验 120`）。

---

### 2.6 环节 ⑥：手机单手可达性与版本更新

#### 现网一手代码审计 `[已验证]`
1. **下半屏拇指热区整体优秀，但存在 3 处真实单手盲区**：
   - **已做好 `[已验证]`**：4 底栏页签（`46px`）、探索双行快捷栏（`44px`）、战斗双行出招区（`44px`）、底部弹出抽屉全部稳落 `360×780` 下半屏拇指区；播拍中轻触主舞台空白处即可快进，无需够顶栏 `[快进]`。
   - **盲区 ①（覆盖页关闭键在最右上角）**：打开 `武学 / 行囊 / 舆图 / 江湖录 / 卷宗` 后，页头 `[返回]` 位于屏幕最右上角 `y = 0..46px`（单手大拇指最难够到的物理死角）；虽然 [AppViewportShell.tsx#L108](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx#L108) 已支持点底栏 `[江湖]` 或再点当前页签关闭，但在 `战报回放`（战斗中隐藏底栏！）时，**只有右上角 `[返回战局]` 一个出口**，单手极其别扭。
   - **盲区 ②（`prefs.handMode` 左右手设置几乎空置）**：[PureTextOverlaySheet.tsx#L262](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L262) 提供了 `停靠：右手 / 左手` 开关，但全文检索实码仅影响 [PureTextScrollStage.tsx#L287](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L287) 极少出现的「回到当下」小钮，对真正高频的 `[休整]` 钮、战斗 `[普攻]` 钮位置均无响应。
   - **盲区 ③（版本号与「检查更新」位置偏深）**：[PureTextOverlaySheet.tsx#L1132-L1172](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L1132-L1172) 与 [updateCheck.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/updateCheck.ts) 已完备实装纯文字版本号（`v{getAppVersion()}`）与 `[检查更新]` 按钮（含 8 态精准提示、`[立即切换]` 及战中已自动存盘安抚提示）**`[已验证]`**，但它排在 `更多 → 卷宗存档` 最底部，用户需要滑到底才能看到。

#### 手机端极简优化方案 `[设计定案]`
1. **雷打不动锁死 4 底部页签（永久红线）**：
   - 永久保持 `江湖 / 武学 / 行囊 / 更多`（每钮宽 `~86px`、高 `46px`），零新增第 5 页签；
   - 明确统一底栏直返直觉：任何覆盖页下点 `[江湖]` 永远 1 键回到主舞台；再点已激活的 `[武学]`/`[行囊]` 直接收起。
2. **补齐战中回放页底部单手 `[返回战局]` + 盘活 `handMode` 左右手镜像**：
   - 在战斗态打开 `'replay'` 覆盖页时（底栏隐藏），在覆盖页最底部吸底渲染一条 `46px` 纯文字底栏 **`[返回战局]`**（同时保留页头返回），拇指无需上探屏幕右上角；
   - 让 `prefs.handMode === 'left'` 真正通过 1 条 CSS `flex-direction: row-reverse` 镜像探索上行（让 `[休整]` 落到左下角）与战斗首行（让 `[普攻]` 落到左手拇指最舒适位），仅需 **`~10 行 CSS/JSX`** 即可让左撇子玩家真正受益。
3. **版本与「检查更新」轻量化露白（复用现网完备模块，零重造）**：
   - 完整保留 `更多 → 卷宗存档` 内已验收的纯文字版本号与 `[检查更新]` 完整卡片（`updateCheck.ts` 零改动）；
   - 仅在 `更多` 入口页（[PureTextOverlaySheet.tsx#L345-L375](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L345-L375)）的 `卷宗存档` 副标或页末补 1 行纯文轻注：`当前 v0.1.2`（若 `getPendingUpdateResult()` 检测到后台新版已就绪，则高亮显示 **`发现新版 · 点此切换`**），零新增层级即可让手机玩家一眼看见版本与更新态！

---

## 3. 开发难度 × 体验收益（ROI）分级矩阵（Tier A / Tier B / Tier C）

严格按**「先拿极低代码量立竿见影止痛、再随内容包顺手做深、坚决砍掉高复杂度低收益需求」**划分三档，并同步对齐 `v0.1.2` 当前 `153,584 B / 153,600 B`（仅余 `16 B`）的硬包体红线与 `M1` 外置 `wuxia-world.json`（降至 `~136 KiB`）波次切分：

### 3.1 `Tier A`（立刻合入 `v0.1.2` —— 单项极低改动、立竿见影终结手机试玩痛点）

> **包体硬门禁说明（与 [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) §3 100% 逐字节对齐，闭环 `OPS-PLAN-E-05`）**：`Tier A` 同提交先导减重包含 **A2 删食水 UI 与拦截（`-400 ~ -500 B`）+ A4 抽屉瘦身与删 `rest-granularity-cycle`（`-180 ~ -220 B`）+ 默认纳入纯武侠清理死魔法桩（`meditateMpInPlace` 实测 `3,661 B` 源文缩为 5 行纯武侠拒绝桩 + 移除 `ContextQuickTextRow` / `PureTextOverlaySheet` 死魔法分支，合计删 `~5.16 KB` 死源码、保留 `SaveEnvelope v1` `mp` 字段且零单测破坏，直省 `-420 ~ -540 B`）**，合计腾出 **`1,000 ~ 1,260 B` gzip**，对冲 `A1–A5` 新增 **`680 ~ 860 B`** 后净增 **`-580 B ~ -140 B`**，全区间稳落 **`153,004 ~ 153,444 B < 153,450 B < 153,600 B`**（中值 `~153,224 B`，最坏亦稳留 `>= 156 B` 余量）；二级备用安全阀（精简 `skills` 页重复静修钮时须保留 `PureTextOverlaySheet.tsx#L710-L714` `isInjured` 提示兼容 `storage-and-shell.test.tsx#L232` 并保障 `[休整]` 抽屉闭关入口完备 → 或提前外置内容 JSON 省 `~13.33 KiB`）作为冗余兜底。

| 编号 | 优化项 | 现状点击次数 | 优化后点击次数 | 预估改动量与涉及文件 | Gzip 净增减 | 核心防踩坑要点 |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| **A1** | **战斗命中 `10:3:2` + `Lv 0..8` 线性底数 + 招架 `25%` 卸力余震** | 持剑打强盗 `16–24 次`；中期同阶 `23 次` | 持剑打强盗 **`5–6 次`**；中期同阶 **`9 次`** | 约 **`55–70 行`**<br/>`formulas.ts`、`combat.ts`、`anping_demo/dialogues.yaml` | `+200 ~ +240 B` | ① 拆出独立 `parry` 结算分支，双色余震 + `applyFrameAtBeat: true` + 返真实 `hpDamage`，**招架严禁触发定身/控制且多段不计入直击数**（`HO-D1-03 / OPS-PLAN-E-01`）；② 疤面恶徒开场补 1 句自然提醒引导空手新手先领剑；③ 同步更新战斗命中与公式单测。 |
| **A2** | **彻底砍除饱食/饮水强迫条 + 封死 `add_stat: fp` 上限 + 肉包/清水/老水井改造 + 清理纯武侠死魔法桩** | 每修炼/走图频被打断吃喝 `3–6 次` | **`0 次`（零打断）** | 删多于增约 **`-130 / +35 行`**<br/>`clock.ts`、`cultivation.ts`、`batch.ts`、`effects.ts`、3 个 UI 文件、`common-items.yaml`、`anping_demo/maps.yaml` | 删减 **`-820 ~ -1,040 B`**<br/>新增 `+25 ~ +40 B` | ① **`SaveEnvelope v1` 严禁删 `food/water/mp` 字段**；② 修正 `effects.ts#L508` 正向 `add_stat: fp` 封顶 `Math.max(p.fp, p.maxfp)`，【竹筒清水】`maxfp=0` 受 `AUD-14` 提示拦截；③ 西街【老水井】统一采方案甲改为纯风物叙事+传闻，绝不做免费回血回蓝泉水（`HO-D1-01`）；④ 同步更新 `cli-golden-replay#L117`、`anping-demo-integration#L42-L45`、`storage-and-shell#L214-L255`。 |
| **A3** | **切磋 `preSpar` 战前快照精确回写 + 4 出口统一 + 切磋禁耗药 + 切磋「收手」必成** | 切磋完手动调息 `6–10 次` | 满血切磋完 **`0 次`**；切磋停手 **`1 次必成`** | 约 **`45–55 行`**<br/>`state-types.ts`、`state-utils.ts`、`combat.ts`、`save.ts`、`queries.ts` | `+145 ~ +175 B` | ① 4 出口统一**精确赋值回写战前快照**（严禁 `Math.max(cur, snap)`，堵死“切磋吸气+收手”白嫖满血漏洞，`OPS-PLAN-E-02`）；② 切磋禁耗真药且前端隐藏 `[服药]`；③ 收手保持 `result: 'fled'` 不加 `defeatedCount`，`v011-mechanics-and-clarity#L204-L246` 僵直禁逃用例切至 `duel`；④ 同步更新 `cli-golden-replay#L160`。 |
| **A4** | **`[一键调息]`（`AUTO_RECOVER` 全 6 态）+ `[打坐冲关]` 解析步进直冲上限 + `[请教/演练]` 一键学满 + `stepBatch` 单拷贝紧循环** | 战后回满 `6–10 次`；冲内力 `90 次`；请教 40 级 `40 次` | 全部压为 **`1 次`**（`0→500` 打坐 `< 0.5 ms`、`0→40` 请教 `< 5 ms`） | 约 **`120–150 行`**<br/>`engine.ts`、`cultivation.ts`、`batch.ts`、`queries.ts`、`ContextQuickTextRow.tsx` | 逻辑 `+210 ~ +275 B`<br/>抽屉瘦身 **`-180 ~ -220 B`** | ① 满态 `0s` 早退、`bed` 无内伤/无法自疗优先、`maxfp===0` 显式提示先打坐、`!hasActiveSectForce && fp>0` 保留存量吸气（`HO-D1-02 / OPS-PLAN-E-03`）；② `meditate_fp` 用带预算的 `+1 maxfp` 解析步进零截断（UI `maxSteps: 50000`），`learn/practice` 上限提至 `5000`；③ `[休整]` 移除粒度切换固定直冲上限，仅师承/武学页留 `一键学满 / 升1级` 2 档。 |
| **A5** | **3 项 `< 30` 行高 ROI 微优化（QoL-1/2/3）**：<br/>① 首次学新武学空槽安全自动激发 + 主动穿剑唯一匹配空槽联动；<br/>② 单绝招（`<=6` 字）首行 1-tap 直出；<br/>③ 战败还阳默认满外伤气血 | 学功后激发 `4–5 次`；放单绝招 `2 次`；战败醒来补血 `3–4 次` | 学新功/穿剑 **`0 次`**；放单绝招 **`1 次`**；战败醒来 **`0 次`** | 合计约 **`29 行`**（单项 `1–18 行`）<br/>`stats.ts`、`effects.ts`、`cultivation.ts`、`ContextQuickTextRow.tsx`、`combat.ts`、`tokens.css` | `+100 ~ +130 B` | ① `learnSkillInPlace` 严格在 `cultivation.ts#L230-L235`（`0→1` 突破后）触发；仅本次写入原本为空的 `weapon`（或 `unarmed`）主槽才联动空 `parry` 槽；严禁拾取自动穿剑（保护空手流与 `cli-golden-replay#L107`，`HO-D1-04 / OPS-PLAN-E-04`）；② QoL-2 限 `<=6` 字不拼长原因 + `white-space: nowrap` 防折行；③ 版本号与「检查更新」已于 `v0.1.2` 现网落盘 **`[已验证]`**。 |

---

### 3.2 `Tier B`（随 `M1 / Pack 1–2` 内容落地顺手做成 —— 外置内容包后代码空间宽裕 `~14 KiB`）

| 编号 | 优化项 | 现状点击次数 | 优化后点击次数 | 预估改动量与挂载波次 | 核心防踩坑要点 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **B1** | **本境舆图已探节点点击直达（复用 `walk_path` BFS）+ 接通轻功落点可点（`FLY_TO_ANCHOR`）+ 默认室内起飞** | 镇内跨 4 房 `4–5 次`；跨区回城 `8–12 次` | 镇内 **`2–3 次`**；跨区飞渡 **`2 次`** | 约 **`80–100 行`**<br/>挂载：`M1 / Pack 1`（舆图直达）+ `Pack 2`（多锚点轻功） | ① BFS 必须逐边检验 `visibility_condition && enable_condition` 且禁逆行 `one_way`、禁穿过危险/未探区，绝不穿墙；② 均须按步推进虚拟时钟（`FLY_TO_ANCHOR` 清空 `previousNodeId`）；③ 同步调整测试中对“室内禁轻功”的旧断言。 |
| **B2** | **商店批量购买（`[买1]/[买5]/[买10]`）+ 购入装备行内 `[立即穿戴]` 差值直穿** | 买 10 份米糕/肉包 `10 次`；买装穿戴 `4 次` | 批量买 **`1 次`**；买装穿戴 **`1 次`** | 约 **`55–65 行`**<br/>挂载：`M1 / Pack 1`（与 `BUY_ITEM` 同做） | ① 复用 NPC 底部抽屉，绝不新增第 5 底栏；② 仅单笔 `>= 1000 两` 弹二次确认；③ `BUY_ITEM` 须校验行囊空位与叠加容量，溢出或不足清晰拒单不扣钱。 |
| **B3** | **当铺「一键典当闲置杂物」（四重白名单锁死防误卖）** | 清 10 件杂物 `20 次` | **`1–2 次`** | 约 **`65–80 行`**<br/>挂载：`M1 / Pack 1`（与 `SELL_ITEM` 同做） | ① 严格窄白名单：仅选普通杂物与数值严格劣于现穿装备的重复普通装；② 永久排除已穿装备、信物、秘籍、自铸神兵（`player.customWeapon`）、丹药、食水特产与 `quest_exchange?: boolean`（M1 `ItemDefSchema` 新增可选字段，默认 `false`）；③ 操作前展示清单与精确 7 折总银两。 |
| **B4** | **义工连做 3 趟 / 运石单点厚酬 / 南郊垂钓连抛 5 竿（免手工装钓竿）** | 钓 15 尾青鲤 `~60 次`；义工 10 趟 `30–40 次` | 钓 15 尾青鲤 **`5–6 次`**；义工 **`3–4 次`** | 约 **`40 行` + Pack 1 YAML**<br/>挂载：`M1 / Pack 1`（复用 `random_branch`） | ① 连做义工设气血 `<30%` 安全自动停手，永不扣血致死；② 连钓 5 竿走确定性 `state.rngState` 并合并 1 条汇总日志，不刷爆 `recentLogs`。 |
| **B5** | **《江湖录》传闻活跃/已了结分栏自动划掉（`resolve_rumor`）+ 师承拜师多行精确差值清单 + 武学页主攻自动联配招架** | 翻全列传闻人工对账；拜师猜缺哪项；换功后另点招架 `2 次` | 2 秒看活线索；拜师 1 瞥见全部差值；换功 **`1 次`** 齐活 | 约 **`75–90 行`**<br/>挂载：`M1-W0`（`resolve_rumor`）+ `Pack 2`（`join_sect`） | ① `RumorEntry.status` 缺省按 `'active'` 兜底兼容老存档；② 静态传闻文本遵循 `L2A_RUMOR_TEXT_CONFLICT` 唯一契约保障 `WXM1 <= 3000` 字；③ 一代师父仅检 `sect` 根治换师断学软锁。 |
| **B6** | **战中回放页底栏 `[返回战局]` + `handMode` 真正左右手镜像 + 离线闭关智能切练功 + `更多` 页版本与待更新露白** | 单手够右上角关回放；左手高频键无镜像；满内力无法闭关练功；滑到底才见版本号 | 全部 **`1 次`** 拇指区内完成 | 约 **`55–65 行`**<br/>挂载：`M1 / Pack 1` | ① `战报回放` 战中绝不挂载 `← 更多` 或其他 `OverlayTab`（严守 `V11-E1-05` 防战中越权换装）；② `handMode` 仅调 Flex 视觉次序，不改 `testId` 与键盘焦点逻辑；③ Web 端复访句末 `环顾` 已于 `TextBlockView.tsx#L90-L95` 实装，严禁重复追加 `［细察景物］`（`OPS-PLAN-E-05`）；④ 若启用备用安全阀 2 精简 `skills` 页静修钮，离线练功入口统一收口至 `[休整]` 抽屉闭关行与武学单卡，确保零断档（`HO-D1-05`）。 |

---

### 3.3 `Tier C`（坚决砍掉不做 —— 高开发复杂度 / 低收益 / 破坏纯武侠与极简架构）

| 编号 | 明确砍掉的伪需求 / 重系统 | 为什么坚决不做（第一性原理 + 开发难度裁决） | 极简替代方案 |
| :--- | :--- | :--- | :--- |
| **C1** | **战斗通用「守势 / 架势切换 / 蓄力姿态」独立子系统** | 既挤爆 `360px@21px` 战斗首行单行门禁、引入多段绝招叠乘秒杀失衡风险，又大幅增加战斗状态机与单测维护成本。 | `v0.1.2` 靠 `10:3:2` + 加力/绝招/吸气/伤药已达紧凑 5–9 合博弈；M1 直接靠门派固有主动绝招（如「玉霜护体」「凝掌成锋」）体现门派防御特色，零新按钮。 |
| **C2** | **新增第 5 底部页签（如「任务」「商店」「挂机」「舆图」Tab）** | 破坏 `360px` 屏 4 格宽大单手触控热区（`86px → 68px`），诱发界面持续臃肿化。 | 严格维持 `江湖 / 武学 / 行囊 / 更多` 4 底栏；商店进 NPC 底部抽屉，休整进探索行右钮，舆图/江湖录归 `更多`。 |
| **C3** | **独立 Quest 引擎 / 红色感叹号 / 任务导航箭头** | 摧毁《英雄坛说》“听闲话自己推理串奇遇”的灵魂乐趣，且引入复杂 Quest 状态同步与存档迁移风险。 | 用 `add_rumor` + `has_rumor` + `resolve_rumor` 三原语配《江湖录》未解/已了结分栏即可无痛解决记忆负担。 |
| **C4** | **全图 NPC 自主生态 AI（自主移动/恋爱/仇杀）或内嵌脚本引擎（Lua/DSL）** | 开发与调试复杂度呈指数爆炸，摧毁确定性回放与 `WXM1` 轻量存档，极易制造不可控任务软锁。 | 用既有 `14` 条件 + `21` 效果的声明式 YAML 组合驱动「境界 × 善恶 × 门派 × 生死」四轴多态反馈。 |
| **C5** | **白金版玄幻/现代遗留（茅山法术 `MP`、兽王变身、跳舞毯/投篮、Win32 LAN 结婚、2D 格子虚拟方向键）** | 与纯武侠世界观及手机竖屏碎片体验根本冲突，且原库存在多协议与第三方 IP 版权红线。 | 彻底洁净室纯武侠化，保留 6 大传统纯武侠门派 + 逍遥散人 + 剑炉神兵 + 六岭匪寨 + 六碑三结局。 |
| **C6** | **全自动战斗挂机脚本 / 扫荡券系统** | 战斗已压缩至 5–8 合、营地整备已压缩至 1 键；若把唯独剩下有策略乐趣的 5 回合实战也自动化，游戏将彻底沦为无脑放置屏保。 | 保持 5–8 合爽快手操 + `瞬出` 流速选项 + 离线闭关（仅结算内力与熟练度），绝不做战斗全自动扫荡。 |

---

## 4. `360×780` 手机端纯文字高频界面瘦身草图

以下 3 组草图严格遵循 `360×780` 实屏净宽 `332px`、4 底部页签雷打不动、0 Emoji、0 图形规范：

### 4.1 改造后 `[休整]` 抽屉（5 行瘦身为 4 行，删食水条，1 键全搞定 · `Tier A`）

```text
┌──────────────────────────────────────┐
│ 休整与修炼                     [收起]│ <- 固定一键直冲瓶颈, 零粒度切换噪音
│ 气血 82/96（健康满值 100 · 内伤 -4） │ <- 彻底删除饱食/饮水两项视觉噪音!
│ 内力 37/80（心法瓶颈 100）           │
├──────────────────────────────────────┤
│ [一键调息 · 全复气血内力] 疗伤+吸气+回气│ <- 1. 吸收原吸气+疗伤, 点1下自动串跑吐1行汇总
│ [打坐冲关 · 直冲心法上限] 80 -> 100  │ <- 2. 90次变1次! 新学门派内功空槽已自动激发
│ [歇息 · 安全宿歇]        客栈全复伤内 │ <- 3. 仅客栈/卧榻节点出现, 非床榻节点自动隐藏
│ [闭关 · 离线修行]        1m~8h·不增岁 │ <- 4. Tier B内力满瓶颈时自动切[闭关演练·主功]
└──────────────────────────────────────┘
```

### 4.2 改造后战斗底栏（单绝招 1-tap 直出 · `Tier A`）

```text
┌──────────────────────────────────────┐
│ [普攻]    [流云疾刺]    [吸气]       │ <- 仅1招且<=6字时1点直出(不拼长原因,防360px折行),
│ [加力+8]  [服药]   [调招]   [逃跑]   │    切磋态自动隐藏[服药]且[逃跑]变[收手]必成!
└──────────────────────────────────────┘
```

### 4.3 改造后当铺/商店 NPC 抽屉（批量买 + 一键典当 + 0 新增底栏 · `Tier B`）

```text
┌──────────────────────────────────────┐
│ 聚宝当铺 · 钱掌柜     纹银 340 两 [收起]│ <- 复用既有NPC底部抽屉, 绝不加第5底栏
│ [购货]   [典当(7折)]   [交谈]        │
├──────────────────────────────────────┤
│ 桂花米糕（18两）    [买1] [买5] [买10]│ <- 10份米糕1键买齐, 缺钱档位自动灰显
│ 热肉包（10两·回血） [买1] [买5] [买10]│ <- 肉包转为脱战廉价补血, 0饥渴焦虑
│ 金创药（80两·内外伤）[买1] [买5]      │
├──────────────────────────────────────┤
│ [一键典当闲置杂物（6件 · 得 112 两）] │ <- 窄白名单: 锁死已穿装/信物/秘籍/药物/奇遇物
└──────────────────────────────────────┘
```

---

## 5. 证据分层、包体红线与既有测试防踩坑清单

### 5.1 明确结论（经仓库一手实码核验）
1. **框架契合度 `[已验证]`**：仓库现有引擎、Schema、纯文字壳层已具备《英雄坛说》经典纯武侠框架的绝大多数底层原语（50 档境界、五槽武学、8 槽装备、三层血量、道德中轴、14 列舆图、条件差值解释、离线闭关无感出关、纯文字检查更新卡片），**无需推翻重写，也无需造新子系统**。
2. **现网真实短板定位 `[已验证]`**：① 战斗 `25%` 互闪与战败留 `1 HP`；② 饱食/饮水打断循环；③ 切磋完残血无复原；④ 打坐/请教/调息机械连点与 `stepBatch` 逐 tick 双拷贝；⑤ 新学武学与获赠装备易忘装配；⑥ 舆图不可直达且轻功落点纯文字未接通点击；⑦ 《江湖录》无完成态划掉；⑧ `handMode` 未作用于高频按钮且战中回放页仅右上角有返回键。
3. **版本与包体事实 `[已验证]`**：纯文字版本号与「检查更新」已落盘于 `PureTextOverlaySheet.tsx#L1132-L1172` 与 `updateCheck.ts`；`v0.1.2` `dist-pwa/assets` 基线为 `153,584 B / 153,600 B`（余 `16 B`），在同提交先删饱食/饮水 UI、合并休整行并默认纳入纯武侠死魔法桩精简（合计 `-1,000 ~ -1,260 B`）后，`Tier A` 净增 `-580 B ~ -140 B`，预估全区间稳落 **`153,004 ~ 153,444 B < 153,450 B < 153,600 B`**（中值 `~153,224 B`，最坏亦稳留 `>= 156 B` 余量）。

### 5.2 既有测试与存档兼容避坑清单（移交工程实施对照）
1. **`SaveEnvelope v1` 零迁移铁律**：砍除饱食/饮水与精简死魔法桩均不得从 `PlayerState` 与 `save.ts` 删除 `food / water / mp / maxmp / mpPlus` 字段；`ActiveCombatState.preSpar` 与 `RumorEntry.status` 一律设为可选字段，保证所有已导出 `WXM1` 与本地 IndexedDB 存档 100% 无损读档。
2. **精准受影响既有单测（`Tier A` 须同步更新，完整清单详见 [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) §4.2）**：
   - [cli-golden-replay.test.ts#L117](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L117)：热肉包由补饱食转为脱战 `+45 hp` 后，满血态执行 `使用 热肉包` 会被 `AUD-14` 拦截，须同步调整测试步序；
   - [cli-golden-replay.test.ts#L160](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L160)：切磋启用 `preSpar` 精确复原后，满血切磋完毕再到客栈点 `歇息` 会触发满状态拦截，须同步验证 `preSpar` 满状态特性；
   - [v011-mechanics-and-clarity.test.ts#L204-L246](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L204-L246)：原 `AUD-13` 僵直禁逃用例切至 `mode: 'duel'`，并补 `mode: 'spar'` 下僵直与 Boss 均 100% 允许 `[收手]` 的正交断言；
   - [anping-demo-integration.test.ts#L42-L45](file:///D:/projects/wuxia-mud/packages/engine/tests/anping-demo-integration.test.ts#L42-L45) 与 [storage-and-shell.test.tsx#L214-L255](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L214-L255)：西街【老水井】统一采方案甲改为纯风物叙事+传闻后，不再断言 `water > 40`，改为验证老水井叙事/传闻生效；`packages/engine/tests/fixtures.ts` Mock 物品保持独立不改动；
   - 新学武学空槽自动激发 + 主动穿剑唯一匹配联动，**严禁拾取兵器时自动穿戴兵器**，确保空手流安全及 [cli-golden-replay.test.ts#L107](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L107) 的 `装备 青钢长剑` 零回归。

### 5.3 待核项与后续协同边界
- **待核项 1（`Tier A` 最终实测字节）**：`Tier A` 合入后的实际 `GNU gzip -9` 字节增量须在施工 Wave 2 以 `dist-pwa/assets` 实测为准（最小核验条件：`pnpm --filter @wuxia/mobile-web build:pwa` 后核算总字节 `< 153,600 B`；若仍有紧绷，顺次触发备用安全阀 2/3）。
- **待核项 2（单绝招首行 `21px` 视口实测）**：单绝招直出（`<= 6` 字、不拼长原因 + `white-space: nowrap`）在 `360×780@2x` `21px` 特大字号下的精确单行不折行检验（最小核验条件：`pnpm --filter @wuxia/mobile-web test:viewport` 返回 `row1SingleLine: true` 且实机截图目检通过）。
- **跨文档接口对齐**：本文档与 [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) 已就全部 Round 1 CR 意见完成 100% 跨文档统一。

---

## 6. CR Round 1 逐项闭环修订追踪表

| CR 编号 | 级别 | 审查来源与核心问题摘要 | 本文档闭环落点与修订内容 | 状态 |
| :--- | :---: | :--- | :--- | :---: |
| **`HO-D1-01`** | **P1** | `effects.ts:508` `add_stat: fp` 上限为 `2×maxfp`，叠加无冷却【老水井】与【竹筒清水】引发 0 秒刷无限 `maxfp` 及免费补血泉漏洞 | §2.3 #1、§3.1 `A2`、§5.2：明确修正 `effects.ts#L508` 正向 `add_stat: fp` 封顶 `Math.max(p.fp, p.maxfp)` 与 `maxfp=0` `AUD-14` 提示；西街【老水井】统一采方案甲改为纯风物叙事+江湖传闻，零数值套利，同步更新 2 处老水井测试说明。 | **已闭环** |
| **`HO-D1-02`** | **P1** | `maxSteps: 600` 在安平武馆即半途掐死打坐（`0→500` 需 `3,811` 步）与请教（`0→40` 需 `~2,214` 步）；`AUTO_RECOVER` 漏判 `hasActiveSectForce && maxfp === 0` 空转态 | §2.3 #2–#3、§3.1 `A4`：`meditate_fp` 改按 `+1 maxfp` 破境解析步进（`O(fullFp-maxfp)`），`learn/practice` 上限提至 `>= 5000`；`AUTO_RECOVER` 补齐 `maxfp === 0` 显式早退指引。 | **已闭环** |
| **`HO-D1-03` / `OPS-PLAN-E-01`** | **P1** | 招架 `25%` 余震需独立结算分支、真实 `hpDamage`、且严禁触发点穴定身或多段误计直击 | §2.2 #1、§3.1 `A1`：同步明确招架严格 `0` 内伤且绝不触发定身/控制副作用，拆出独立双色余震分支并返真实 `hpDamage` + `applyFrameAtBeat: true`。 | **已闭环** |
| **`HO-D1-04` / `OPS-PLAN-E-04`** | **P1** | `anping_demo` “先领剑→学清风剑法→再穿剑”导致 QoL-1 落空；`learnSkillInPlace` 应于 `cultivation.ts:230-235` 触发；仅写空 `weapon` 槽时才联配空 `parry`；QoL-2 限 `<=6` 字防 `360px` 折行 | §2.2 #3、§2.3 #4、§3.1 `A5`、§5.2：补齐 `equipItemInPlace` 主动穿剑唯一匹配空槽联动；更正触发点至 `cultivation.ts#L230-L235` 并锁死 `weapon/parry` 联配边界；锁定 QoL-2 `<=6` 字、不拼长原因与 `white-space: nowrap`。 | **已闭环** |
| **`OPS-PLAN-E-02`** | **P1** | `restoreSparVitalsInPlace` 用 `Math.max(cur, snap)` 存在“切磋吸气+秒收手”0 耗内白嫖满血漏洞；漏列 `AUD-13` 僵直禁逃单测切 `duel` | §2.2 #2、§3.1 `A3`、§5.2：明确改为精确赋值还原战前快照，收手维持 `result: 'fled'` 不加 `defeatedCount`，补列 `v011-mechanics-and-clarity.test.ts#L204-L246`。 | **已闭环** |
| **`OPS-PLAN-E-03`** | **P1** | `AUTO_RECOVER` 漏「无门派内功但有存量 `fp>0` 吸气」与「卧榻带内伤无法自疗时先复外伤」；§2.3 #3 与 §4.1 存在打坐粒度控件冲突 | §2.3 #2–#3、§3.1 `A4`：补齐 `AUTO_RECOVER` 全 6 态（含存量 `fp>0` 吸气、`bed` 兜底与 `maxfp=0`）；统一移除 `[休整]` 抽屉粒度切换，固定一键直冲上限，仅师承/武学页保留 2 档。 | **已闭环** |
| **`OPS-PLAN-E-05`** | **P1** | 包体上界略越 `153,600 B`，安全阀 1 零风险应并入默认项；Web 端 `TextBlockView.tsx:90-95` 已实装复访 `环顾` 应撤回重复 `［细察景物］` | §2.1 #4 & 方案 #3、§3.1、§3.2 `B6`、§5.1：将精简纯武侠死魔法桩并入 `Tier A` 默认减重（全区间稳落 `153,004 ~ 153,444 B < 153,450 B < 153,600 B`）；显式撤回 `formatter.ts` 重复 `［细察景物］` 建议，沿用既有 `环顾` 1-tap 展开。 | **已闭环** |
| **`HO-D1-05` / `OPS-PLAN-E-06`** | **P2** | 对齐 `AUTO_RECOVER` 卧榻分支；标明 `quest_exchange` 为 M1 Schema 扩展；注明安全阀 2 与 `isInjured`/`B6` 衔接；`customGear` 修正为 `player.customWeapon` | §2.3 #2、§2.4 #2、§3.1、§3.2 `B3`/`B6`：全部 4 处细节口径逐一对齐闭环。 | **已闭环** |
