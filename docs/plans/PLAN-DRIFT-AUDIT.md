# 《武侠文字坛（wuxia-mud）》跨文档冲突、过时假设与实码漂移全面审计台账

> **文档角色**：全项目规划统合波次（`20261229_project_master_blueprint`）前置审计交付物，为唯一单一真理源总纲 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) 提供逐行一手证据核验、跨文档冲突清零裁决与施工防错读红线。
> **审计范围**：8 份既有研究与规划文档 + 板上 `#328 / #329 / #330` 持续性周天成长挂机定案（含 `ZHOUTIAN-CR-01..04` 四项防坑锁）+ 现网真实源码与配置（`content/core/*.yaml`、`content/packs/anping_demo/*.yaml`、`packages/{content-schema,engine}/src/**`、`apps/{mobile-web,cli-runner}/**`、`workspace/BOARD.md`、5 份 `package.json`）。
> **审计边界**：纯只读核查与规划台账编写，零业务源码修改、零 Git 写操作；严格遵守 UTF-8 无 BOM、LF 换行、零图形零 Emoji 规范。

---

## 0. 现网实码三态基线核验 `[已验证]`

在裁决跨文档冲突前，经一手读取现网配置文件、源码与 [BOARD.md](file:///D:/projects/wuxia-mud/workspace/BOARD.md#L17-L28)，锁定当前仓库真实物理状态为以下三层（部分旧文档将“规划态”误写为“已落盘”或把“已落盘”重复列为待建，均以此基线纠偏）：

1. **线上已发布生效基线（`v0.1.1` · `HEAD = 6f2bc57`）**：
   - 内容仅含冻结演示包 [anping_demo](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml#L1-L95)（**3 节点、2 位 NPC**）、[basic-skills.yaml](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml#L1-L211)（**8 门武学**：5 基础功 + 读书识字 + 归元吐纳功 + 清风剑法）、[common-items.yaml](file:///D:/projects/wuxia-mud/content/core/common-items.yaml#L1-L105)（**6 件物品**）；
   - `NodeDef.rest_spot`、15 项引擎排雷（`AUD-01..15`）、聚焦主舞台 `stageBlocks`、Workbox `sha256` SRI 护栏已落盘；当时 `dist-pwa/assets` GNU `gzip -9 = 153,081 B`（余 `519 B`）。
2. **本地工作树已验收封存待发布增量（`20261229_v012_check_update_btn` 已 `0444` 封存）**：
   - 已在 `PureTextOverlaySheet.tsx` 与 `updateCheck.ts` 落盘纯文字版本号（`__APP_VERSION__`）与原生 SW「检查更新 / 立即切换」按钮；
   - 当前工作树实测 `dist-pwa/assets` GNU `gzip -9 =` **`153,584 B / 153,600 B`（`149.98 KiB`，仅余 `16 B`）**；
   - **实码未动项核实**：[naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L86-L111) **仍保留** `sect_wanshou` 与 `sect_tianshi`（共 9 派）；[common-items.yaml](file:///D:/projects/wuxia-mud/content/core/common-items.yaml#L54) 热肉包/清水仍加 `food/water`；[anping_demo/maps.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml#L35) 老水井仍为 `set_stat: water`；[formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L114-L126) 与 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L307-L370) 仍为旧无底数三次方 + 两段串行 `25%` 命中；5 份 `package.json` 仍为 `"0.1.1"`，而 [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L13) `ENGINE_VERSION` **仍滞留在 `'0.1.0'`**。
3. **待施工波次（用户拍板后依次推进）**：
   - **`v0.1.2` 全量体验质变与纯武侠收口**（5 元资源、去食水、删茅山/万兽、清理死魔法桩、`10:3:2` 战斗命中+招架 `25%` 余震、`preSpar` 精确复原+切磋喂招、一键调息/三态打坐/演武专练/潜能研习、`#328–#330` 全天候持续周天心法挂机、6 屏大减法）；
   - **`v0.2.0 / M1`（Pack 1 安平古镇 12 节点 15 NPC + 内容 JSON 外置双预算解耦 + Tier B 便捷操作）** → **`v0.3.0 / M2`（Pack 2 首批 3 派 + 散人起步）** → **`v0.4.0 / M3`（Pack 3 余下 3 派 + 剑炉 + 六寨 + 六碑三结局）**。

---

## 一、文档权威度与时效全景表（8 份既有文档 + `#328–#330`）

> **权威覆盖总则**：[MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) 定稿后为全项目**唯一最高优先级单一真理源（SSOT）**；下表列明全部 8 份历史文档的当前效力等级与精确过时章节行号，施工子代理严禁越过 `MASTER-BLUEPRINT.md` 采信下列标注为过期的条款。

| # | 文档路径 | 原始定位 | 当前状态 | 仍有效核心章节（供细节查阅） | 精确过时 / 被覆盖章节与行号 | 覆盖权威源 |
|---:|---|---|---|---|---|---|
| **1** | [08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md)<br/>*(396 行)* | 英雄坛纯武侠世界观、6 派+散人切割、10 奇遇、三期分包初稿 | **部分过期** | · §一 六碑三结局与 11 档纯武侠评语（`L39-L109`）<br/>· §2.1-2.2 纯武侠切割与 6 派+散人定位（`L114-L136`）<br/>· §三 善恶 128 悬赏、10 换物奇遇、散人 4+1 残卷、剑炉与六寨骨架（`L159-L209`）<br/>· §4.3 Pack 1 12 节点 14 列舆图拓扑与 15 位 NPC 人设（`L238-L299`） | · **`L29-L30, L139-L140, L362, L381`**：原定 `v0.1.1` 删茅山/万兽未执行（实推至 `v0.1.2`）；`hasMagicSystem` 前端动态隐藏式已被“物理删死魔法 UI 分支”取代<br/>· **`L41, L52, L156, L262, L268, L320, L343, L351, L366`**：残留老水井免费饮水、买粮、食水药物与 `advance_time.consume_survival`<br/>· **`L223, L229-L231, L308-L313, L326-L333`**：旧 `42` 节点（单官道枢纽会破 4 出口）已被 3 官道链 **`44` 节点 / `59` NPC** 覆盖<br/>· **`L278-L293`**：Pack 1 NPC ID 缺 `anping_` 区域前缀<br/>· **`L352`**：旧手动闭关 `START_OFFLINE` 已被持续周天 `RESOLVE_IDLE` 废除<br/>· **`L363`**：`rest_spot` 已于 `v0.1.1` 实码落盘<br/>· **`L368, L372`**：`ACCEPT_BOUNTY` 误记为 `EffectExpr`（实为 `GameCommand`）；顶层 `GameState.customGear` 已被否决移入 `PlayerState.customWeapon` | `m1-content`、`m1-skills`、`m1-extensibility`、`v012-ux`、`#328-#330` |
| **2** | [m1-content-expansion-master-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md)<br/>*(814 行)* | M1+ 内容总纲上篇：生态对标、传闻蛛网、三幕门派、44 节点拓扑、59 NPC 对白 | **部分过期**<br/>*(主体有效)* | · §1 跨生态取舍表（`L28-L53`）<br/>· §2 传闻蛛网、门派三幕弧光、道德因果、3 奇遇原型与 4 叙事原语（`L56-L152`）<br/>· §3 59 位 NPC 配额与多态台词结构（`L155-L580`，须去食水词并控复杂度）<br/>· §4 44 节点全图 `exits <= 4` 拓扑与 9 轻功锚点（`L584-L712`）<br/>· §5 L1-L3 四级质检（`L715-L787`） | · **`L14, L725, L781, L793`**：将删 `naming.yaml` 茅山/万兽排在 `M1-W0`，实已提前至 **`v0.1.2` Wave 1**<br/>· **`L122, L178, L201, L225, L278, L729, L737`**：残留“防饿生存食水 / 备干粮 / 别饿着肚子”假设（需对齐茶饭转回血/回内定位）<br/>· **`L593`**：门派山门写“凭吸气与疗伤自足”，`v0.1.2` 已合并为 **`[一键调息]`**<br/>· **`L764`**：引用下篇 `Gate-M5` 蒙特卡洛 TTK 须随 `10:3:2` 重校<br/>· **`L800`**：文末散落 4 项拍板待核统一收口至总纲单表 | `v012-ux`、`#328-#330`、`MASTER-BLUEPRINT` |
| **3** | [m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md)<br/>*(534 行)* | M1+ 内容总纲下篇：49 门武学、7 绝招原型、8 槽装备、自铸神兵、束脩与经济总账、`Gate-M1..M6` | **部分过期**<br/>*(多处数值与食水冲突必改)* | · §1.1 49 门纯武侠武学谱系（`L30-L146`，需补心法 `idle_rate_bonus`）<br/>· §1.2 五流派分工与招式文风 5 铁律（`L151-L188`）<br/>· §1.3 六槽协同与单层 `activeStatuses[]` 架构（`L193-L223`，需补招架禁触发副作用锁）<br/>· §2.1 & §2.3 8 槽兵甲防具数值阶梯与剑炉三段词条（`L259-L405`）<br/>· §2.4 `tuitionPaidLevel` 按级束脩 `47.82 万两` 与五阶段收支账（`L410-L442`） | · **`L24`**：包体基线仍写 `v0.1.1` `153,081 B`（实码工作树为 `153,584 B`）<br/>· **`L94`**：仍写“打通离线练功闭环”（手动离线练功已废除）<br/>· **`L99-L130, L139-L145`**：全部门派与散人内功心法缺 `#329` **`idle_rate_bonus`** 字段标定<br/>· **`L209-L218, L395`**：绝招附加状态与寒毒中缀未声明“`outcome === 'parry'` 招架一律不触发控制/缴械/散内/吸血/寒毒”<br/>· **`L234, L247`**：把已砍除的“食水上限 `(baseStr+5)*15` 闭关续航 2.3 倍 / 495 食水耐挂机”作为膂力 `str` 与路线 A 核心卖点<br/>· **`L336-L352, L433-L435, L440`**：**7 件饮食道具仍写 `add_stat: food / water`**，且仍写“西街老水井永久免费饮水”与繁琐 `flag_p1_tipsy` 醒酒丸状态轴<br/>· **`L459`**：删茅山/万兽与 `hasMagicSystem` 排期滞后于 `v0.1.2`<br/>· **`L489-L493`**：**`Gate-M5` TTK（同阶 `8..28` 合 / 终局 `18..48` 合）基于旧 `25%` 命中标定**，未适配 `v0.1.2` `10:3:2`（直击率 `2.67x`） | `v012-resource`、`v012-ux`、`#328-#330`、`MASTER-BLUEPRINT` |
| **4** | [m1-extensibility-and-maintenance-architecture.md](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md)<br/>*(624 行)* | M1+ 架构篇：`bundles.yaml`、只增 `patches.yaml`、JSON 外置双预算、读档自愈、L1-L3 门禁与 CI | **主体有效**<br/>*(局部基线微调)* | · §1 多包拓扑、`bundles.yaml`、`patches.yaml`、短前缀 `p1..pN`、外置 `wuxia-world.<hash12>.json` + Workbox `4 MiB` SRI（`L69-L269`）<br/>· §2 ID 保守铁律、`reconcileStateWithRegistry()` 7 规则、`WXM1` 传闻剥离回填 `<= 3000` 字、AST 准入封顶 `14/21`（`L273-L361`）<br/>· §3-§5 L1-L3 校验（图论排 `fly_anchor`）、新包 5 步流、回滚边界与 `/ws` 4 波次（`L365-L592`） | · **`L18, L85, L228, L598`**：引用旧 `v0.1.1` `153,081 B` 基线，且写 `v0.2` 才清玄幻 2 派（实提前至 `v0.1.2`）<br/>· **`L87`**：`common-items.yaml` 仍注“通用食水”<br/>· **`L308`**：`reconcileStateWithRegistry` 规则 5 针对 `offlineSession` 仅适用于远古 `v0.1.0/v0.1.1` 存档过渡（`v0.1.2+` 已无新 `offlineSession`）<br/>· **`L320`**：Tier 1 可选字段列表漏列 `v0.1.2` 已定的 `ActiveCombatState.preSpar?` 及 Schema 可选字段 `SkillDef.idle_rate_bonus?` / `ItemDef.quest_exchange?` | `v012-ux`、`#328-#330`、`MASTER-BLUEPRINT` |
| **5** | [hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md)<br/>*(352 行)* | 基于英雄坛 5 步纯武侠框架的手机端 6 环节痛点审计与 Tier A/B/C 分级 | **部分已被覆盖** | · §1 英雄坛 5 步纯武侠主循环与“框架做减法、操作做压缩”原则（`L28-L63`）<br/>· §2.1, §2.4-2.6 & §3.2 **Tier B 全部 M1 交互设计**（舆图 `walk_path` 直达、`FLY_TO_ANCHOR` 室内起飞、商店 `[买1/5/10]`、当铺窄白名单一键典当、连钓 5 竿/连做 3 趟、传闻划掉、拜师多行差值、回放底栏返回与 `handMode` 镜像）<br/>· §3.3 **Tier C C1-C5 剪裁红线**（`L262-L268`） | · **`L130, L154-L156, L242, L256 (B6), L269 (C6), L277-L289, L321`**：**旧手动闭关（4 行 `[休整]` 抽屉保留 `[闭关 · 离线修行]` 及 Tier B 智能切闭关练功）已彻底作废**，被 2–3 行极简抽屉 + 全天候持续周天运转取代<br/>· **`L108-L112, L241`**：切磋仅写无损复原，缺 `0` 潜能切磋喂招 `grantSparMasteryInPlace`<br/>· **`L146-L153`**：尚未拆分三态 `MEDITATE_FP`（险地/带伤 `[潜能凝气]`）与 `[潜能研习]`<br/>· **`L235, L240, L323`**：未纳入 `v0.1.2` 删茅山/万兽及 `clock.ts` 273 行瘦身，旧包体账本 `153,004~153,444 B` 已过期 | `v012-resource`、`v012-ux`、`#328-#330` |
| **6** | [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md)<br/>*(286 行)* | 早期 `v0.1.2` Tier A（A1-A5）工程施工草稿 | **已被覆盖**<br/>*(施工禁直接照搬)* | · 其 `A1`（`10:3:2` + 招架 3 处联动）、`A2`（停食水 + `fp` 封顶 + 老水井方案甲）、`A3`（`preSpar` 精确回写 + 收手必成）、`A5`（`QoL-1/2/3`）已 100% 吸收进 `v012-ux` 的 `U1-U8` | · **`L15, L17, L148-L156, L217, L246, L259`**：4 行长标题 `[休整]` 抽屉、保留 `[闭关 · 离线修行]`、把删 `skills` 页重复静修块仅作“备用安全阀 A”（现已为默认必删）均已作废<br/>· **`L70-L83, L235-L248`**：未含删 `naming.yaml` 茅山/万兽，测试清单仅 10 处（漏 3 处门派测试）<br/>· **`L88-L108, L112-L147`**：缺切磋喂招、三态 `MEDITATE_FP`、`STUDY_POT_SKILL` 与持续周天 `RESOLVE_IDLE`<br/>· **`L189-L220, L267`**：旧字节账本已作废 | `v012-ux` + `#328-#330` |
| **7** | [v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md)<br/>*(328 行)* | `v0.1.2` 收敛支柱一：5 元正交资源、通用 vs 专项四象限、挂机数学模型 | **部分过期**<br/>*(资源与增强侧机制有效，获取侧与切磋旧表已升级)* | · §一 5 元正交资源（`气血/内力/潜能/经验/银两`）裁剪证明与命名（`L26-L71`）<br/>· §2.3 **增强侧机制**（`[请教]` `1.0x`、`[潜能研习]` 硬锁 `allow_practice && !is_basic`、`[演武专练]` `1.5x` 省三成潜能、`[切磋]` 喂招 5 重防刷与师长惜败 `50%`、三态 `MEDITATE_FP { breakthrough(0潜)/condense/refill }`，`L139-L176, L191-L225`） | · **`L13, L21, L81-L86, L102-L135`**：**旧无心法加成 `36/45/20` 挂机公式、`t >= 60 && deltaPot >= 1` 才推进锚点、旧 4 阶段挂机表已作废**，升级为 `#329` `28/36/20` 基底 × 心法 `M_force` × 悟性 `M_int`（封顶 `2.15x`，银两不乘）<br/>· **`L177, L184-L190`**：`P_spar` 改锚未乘心法的 `basePotPerHour(r_eff) = 28*tier*pace`，**旧 `36` 基底切磋算例表（`12 / 周教头9 / 46 / 110 / 314`）已作废**，由总纲新基准（`r=0: 12` / 周教头 `r_eff=2` 胜 `14`·惜败 `7` / `r=6: 36` / `r=12: 85` / `r=24: 244`）取代<br/>· **`L21, L219, L238-L250, L264-L278, L310, L325`**：**“仅离屏挂机、前台操作刷新抹平 `idleAnchorMs`、战斗直接冻结重锚抹零”已被 `#330` 显式撤回**，升级为全天候持续周天模 `3600` 余数进位 + 战后按 `combatEntryRates` 封顶延后结算 | `#328 / #329 / #330`、`MASTER-BLUEPRINT` |
| **8** | [v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md)<br/>*(288 行)* | `v0.1.2` 收敛支柱二：6 屏减法审计、`U1-U8` 施工单、字节账本、13 处测试 | **部分过期**<br/>*(最新施工底本，仅挂机 `U5`、性别锁测试与 Wave 1 Scope 需合入升级)* | · §1.1-1.6 6 屏减法清单与 `<= 4` 字短钮草图（`L33-L178`，仅替换周天文案）<br/>· §二 `U1, U2, U3①-③, U4, U6, U7, U8` 施工详规（`L185-L195`）<br/>· §3.2 `SaveEnvelope v1` 静默字段保护红线（`L225-L231`）<br/>· §四 13 处受影响测试精确行号定位（`L238-L252`，更新 `U5` 周天与 `#L248` 性别锁断言） | · **`L18, L40, L84-L86, L98, L127, L144, L147, L157`**：旧“离屏历练”文案升级为“周天运转”及心法实时速率展示<br/>· **`L21, L191 (U5), L216-L221, L229-L230, L243, L249, L268`**：`U5` 旧“前台重置锚点 + 战斗冻结抹零”升级为 `#328-#330` 持续周天状态机与 `ZHOUTIAN-CR-01..04`；字节账本更新为 **`152,274 ~ 153,324 B`**<br/>· **`L189 (U3④)`**：`P_spar` 锚定 `basePotPerHour`（`28*tier*pace`）<br/>· **`L248`**：若采纳总纲拍板卡 #4 默认“取消性别硬锁”落 `v0.1.2`，须同步改 `naming.yaml#L14-L15,#L26-L27` 共 4 行并更新 `cr-round1-regressions.test.tsx#L566-L578` 性别推荐断言<br/>· **`L258`**：**Wave 1 Scope 漏列 `packages/content-schema/src/**` 与 `content/core/basic-skills.yaml`**（落盘 `idle_rate_bonus` 必需） | `#328 / #329 / #330`、`MASTER-BLUEPRINT` |
| **9** | 板上定案 **`#328 / #329 / #330`**<br/>*(2026-12-29 14:07-14:11)* | 全天候持续性周天成长挂机 + 心法/悟性加成 + 对抗 CR 4 项防坑锁 | **现行最高有效**<br/>*(待并入总纲落盘)* | · `#328` 模 `3600` 独立三元余数 `carry` + 亚秒 `lastTickWallMs` + 前置防回溯结清 + 包体核算<br/>· `#329` 原版 `digesting` 查证 + `28/36/20` 基底 × `M_force` × `M_int <= 2.15x` + 6 档算例<br/>· `#330` 前提撤回声明 + **`ZHOUTIAN-CR-01..04`** 四项实码锁 | · 仅 **`#328` 第 2.3/2.4 节两处小细节已被 `#330` 修正**：① 进战浮点 `combatStartForceMult` 升级为三元整数 `combatEntryRates: [potH, expH, goldH]`（`ZHOUTIAN-CR-01B`）；② `anping_demo` 无独立 `skills.yaml`，《归元吐纳功》位于 `content/core/basic-skills.yaml#L147` 且 `idle_rate_bonus` 上界收紧为 `max(0.5)`（`ZHOUTIAN-CR-02`）<br/>· **`#329` §4 一处示例笔误已被 `#330` 修正**：5 级归元吐纳功应为 `约 +33 潜能/时`（非 `+43`） | 并入 `MASTER-BLUEPRINT` 后成为唯一成文规范 |

---

## 二、跨文档核心冲突与实码漂移逐项清零台账（按严重度排序）

### `DRIFT-01` [P0 · 核心机制四代冲突 & Scope 漏项] 挂机机制四次演进跨文打架与持续周天终极收口

- **冲突全景（跨 7 份文档 + 板上 `#328–#330` 存在 4 套互斥设计）**：
  1. **第一代（现网实码 & [08](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md#L352) / [m1-skills](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L94)）**：手动进出 `[闭关 · 离线修行]`（`START_OFFLINE / RESOLVE_OFFLINE`、`GameState.offlineSession`、`OFFLINE_ALLOWED_COMMANDS` 模态锁横幅），忘点闭关即 0 收益，`< 60s` 误触即作废。
  2. **第二代（[hero-altar-ops](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md#L154-L156) / `#L256` / `#L269` & [v012-ops](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L15-L17) / `#L153`）**：`[休整]` 抽屉第 4 行继续保留手动闭关，Tier B 规划“智能切闭关练功”，Tier C 规定“只结算内力与熟练度”。
  3. **第三代（[v012-resource](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md#L104-L120) / `#L242-L249` & [v012-ux](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md#L191)）**：废除手动闭关，改为 `RESOLVE_IDLE` 产通用资源（无心法加成 `36/45/20`），但规定**“仅离屏计挂机，前台每次非只读操作刷新抹平 `idleAnchorMs = nowMs`，战斗态直接冻结抹零”**。
  4. **第四代（板上 `#328 / #329 / #330` 最新定案）**：用户明确指示改为**全天候持续性周天成长挂机（每次操作自动激活后台核算时间差增益，并按心法/悟性加成）**，`#330` 已显式撤回第三代“前台重置抹平锚点”前提。
- **隐藏工程断点**：[v012-ux](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md#L258) Wave 1 `/ws` Scope 仅授权了 `packages/content-schema/tests/**` 与 `content/core/{naming,balance,common-items}.yaml`，**漏掉了落盘 `idle_rate_bonus` 必需的 `packages/content-schema/src/**` 与 `content/core/basic-skills.yaml`**。
- **唯一权威裁决（合入 `MASTER-BLUEPRINT.md`）**：
  1. **全天候持续周天公式（0 硬编码门派 ID）**：
     - `SkillDefSchema`（`schemas.ts#L817`，`.strict()`）新增 `idle_rate_bonus: z.number().min(0).max(0.5).optional()`，并加 `.refine(s => s.idle_rate_bonus === undefined || (s.slot_category === 'force' && !s.is_basic))`；[basic-skills.yaml#L147](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml#L147) `skill_guiyuan_force` 配 `0.15`，M2/M3 六派刚猛/刺杀心法配 `0.25`、道家/养气/散人心法配 `0.30`；
     - 基底：`basePot/h = 28 * tier(r) * pace`、`baseExp/h = 36 * tier(r) * pace`、`baseGold/h = 20 * (1 + 0.25*r) * pace`（`tier(r) = 1 + 0.45r + 0.04r^2`，`pace = fast ? 1.0 : 0.6`）；
     - 倍率：**强判 `Boolean(forceSlot.activeSkill && !forceSlot.activeSkill.is_basic && forceSlot.specialLevel > 0)`**（防 `stats.ts#L115-L126` 未配门派心法退化为 `basic_force` 泄漏等级加成，`ZHOUTIAN-CR-02`）时 `M_force = 1 + min(0.95, idle_rate_bonus + forceEffLv / 360)`，否则 `M_force = 1.0`；`M_int = 1 + min(0.20, max(0, derived.int - 14) * 0.004)`；总倍率 `M_idle = min(2.15, M_force * M_int)`；
     - 产出：`potPerHour = round(basePot/h * M_idle)`，`expPerHour = round(baseExp/h * M_idle)`，**`goldPerHour = round(baseGold/h)`（银两严禁乘 `M_idle`）**；全周期手动历练保持 **`7.1x ~ 12.4x`** 优势。
  2. **模 `3600` 零误差状态机与 `ZHOUTIAN-CR-01..04` 四把硬锁**：
     - `GameState` 严禁存任何 `Date.now()` 或 `carry`；壳层 `SaveEnvelope.extensions.wallIdle` 与 `<128 B` `try/catch` 保护的 `localStorage['wuxia_auto_meta_v1']` 存储 `{ eventSeq, lastTickWallMs, maxSeenWallMs, carry: [remPot, remExp, remGold], combatEntryRates?, tabId }`；
     - 每次非只读命令（含 `EQUIP_SKILL` 前置防切心法回溯）、`runInstantBatch`、**打开覆盖页 `setActiveOverlay(tab !== null)`、打开抽屉 `toggleQuickDrawer(next !== null)`**（破 `pot===0` 亮屏按钮 `disabled` 死循环，`ZHOUTIAN-CR-01A`）、`visibilitychange -> visible`、`pageshow`、`auto` 读档时，按旧状态核算 `rawSec = floor((nowMs - lastTickWallMs)/1000)`，正常推进 `lastTickWallMs += rawSec * 1000`（触顶 `offline_cap_sec` 或重置/回拨时对齐 `nowMs`）；
     - 零进位微点击（`dPot===0 && dExp===0 && dGold===0` 且 `rawSec < 60`）仅更内存与 `localStorage`，**不调 `step(RESOLVE_IDLE)`、不克隆状态、不抖动 `virtualTimeSec`、不写 IDB**（`ZHOUTIAN-CR-03`）；`rawSec < 60` 有进位传 `quiet: true, allowVitalRecovery: false` 静默入账零刷屏；`rawSec >= 60` 落 1 条 `周天运转（...）` 主舞台摘要；
     - **战斗静默 + 战后封顶延后结算（`ZHOUTIAN-CR-01B`）**：进战记录三元整数 `combatEntryRates: [potH, expH, goldH]`，战中绝不调 `RESOLVE_IDLE`；退战瞬间按 `maxRates: combatEntryRates`（取进/退战 `Math.min`）+ `allowVitalRecovery: false` 延后入账（既不抹掉过夜 8h 挂机，又封死战中 `COMBAT_SWITCH_SKILL` 切心法/升境界回溯套利与逃跑白洗外伤）；
     - **多页签同步竞态锁（`ZHOUTIAN-CR-04`）**：同步 `dispatchCommand` 检测 `localMeta.eventSeq > committed.eventSeq` 时立即中止旧页签指令并触发 `void loadFromSlot('auto')`；旧档 `offlineSession !== null` 一次性折算后显式置 `next.offlineSession = null`；
     - **Wave 1 `/ws` Scope 补齐**：显式加入 `packages/content-schema/src/{types,schemas}.ts` 与 `content/core/basic-skills.yaml`。

---

### `DRIFT-02` [P0 · 跨代设定大面积残留] 饱食 / 饮水彻底移除对实码与 M1 全系列文档的连锁冲击

- **冲突定位（实码 + 4 份 M1 文档全面残留 `food / water` 逻辑）**：
  1. **现网实码待改点**：[common-items.yaml#L54,#L71](file:///D:/projects/wuxia-mud/content/core/common-items.yaml#L54) 热肉包/清水仍为 `add_stat: food/water`；[anping_demo/maps.yaml#L35](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml#L35) 西街【老水井】仍为 `set_stat: water`；`clock.ts`、`cultivation.ts`、`batch.ts`、3 个 UI 组件仍有饥渴扣减与告警。
  2. **[m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md) 重灾区残留**：
     - **`#L234, #L247`**：四维正交表将「先天 `baseStr` 决定食水上限 `(baseStr+5)*15` 闭关续航差 `2.3` 倍」及路线 A「食水上限高达 `495/480` 极耐挂机练功」列为核心构筑收益——砍除食水与旧闭关后**完全失真**；
     - **`#L338-L344, #L351`**：消耗品总表 **8 件道具（热肉包、冰糖葫芦、桂花米糕、行军酱牛肉、竹筒清水、云台清露茶、陈年女儿红、葛花醒酒丸）全部写着 `add_stat: food` 或 `add_stat: water`**——若 M1 填表照抄，因 `food/water` 恒定 `100` 不再消耗，将被 `AUD-14` `checkItemUseEffectiveness` 拦截为无效废品！
     - **`#L342, #L440` & [08](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md#L262)**：仍写「西街【老水井】永久免费饮水回满」——与 `v0.1.2` `HO-D1-01` 方案甲（老水井改为纯风物叙事 + `add_rumor`，零回水/回血/回内防架空客栈经济）正面冲突；
     - **[08#L366](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md#L366) & [m1-skills#L344](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L344)**：新原语 `advance_time` 仍带废弃参数 `consume_survival?: boolean`；
     - **[m1-content#L122,#L178,#L201,#L278,#L729](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md#L122) & [m1-extensibility#L87](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L87)**：残留“防饿死基本生存食水 / 备干粮”设计表述。
- **唯一权威裁决**：
  1. **`SaveEnvelope v1` 持久化保护**：静默保留 `PlayerState.food / water` 数值字段（新档初始 `100`，满足 [save.ts#L232-L233](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L232-L233) 校验），停扣、停拦截、UI 100% 清零；引擎单测 `packages/engine/tests/fixtures.ts` 独立 Mock `ins_well / item_water_gourd` 保持不变以继续覆盖通用 `add_stat/set_stat` 分支。
  2. **M1 全品类茶饭道具统一转型表（彻底替换 `m1-skills` §2.2 ① `food/drink` 行）**：
     - `food` 类统一转为**脱战外伤气血小补给 + 奇遇换物媒介**：`item_steamed_bun`（热肉包 `10两` → `hp +45`）、`item_food_candied_haw`（冰糖葫芦 `15两` → `hp +25`，兼奇遇#1）、`item_food_osmanthus_cake`（桂花米糕 `18两` → `hp +35`，兼奇遇#5）、`item_food_spiced_beef`（行军酱牛肉 `45两` → `hp +120`）；
     - `drink` 类统一转为**脱战内力小补给（受 [effects.ts#L508-L514](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L508-L514) `case 'fp'`［`L510`］`Math.max(p.fp, p.maxfp)` 严格封顶，绝不灌入 `2*maxfp` 破境区；`maxfp === 0` 给专有提示）或纯时辰功能酒**：`item_clear_water`（竹筒清水 `8两` → `fp +35`）、`item_drink_yuntai_tea`（云台清露茶 `25两` → `fp +110`）、`item_drink_nuerhong_wine`（陈年女儿红 `120两` → 纯 `{ type: 'advance_time', duration_sec: 900, advance_age: true }` 快进 3 时辰跳冷却，零 `water` 效果，同步删去 `advance_time` 的 `consume_survival` 参数）。
  3. **西街【老水井】与膂力 `str` 口径统一**：`anping_demo` 与 M1 `anping_town` 的【老水井】统一为**纯市井风物叙事 + `add_rumor`**（零数值恢复）；膂力 `str` 正交职责统一表述为**「普攻/绝招 `damage2` 基础伤 + 出手轻重档位 + 招架 `pp` 三次方修正系数 `100 + (str - 30)/2`」**（创角页副标 `外攻·招架`）。

---

### `DRIFT-03` [P0 · 波次漂移与漏测风险] 纯武侠去茅山/万兽清理波次、前端死魔法处置与第 3 处测试断点

- **冲突定位**：
  1. **清理波次三处打架**：[08#L30,#L139,#L362](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md#L139) 写 `v0.1.1` 清理（现网未执行，[naming.yaml#L86-L110](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L86-L110) 仍存 9 派）；[m1-content#L14,#L781](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md#L14)、[m1-skills#L459](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L459)、[m1-extensibility#L85](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L85) 写 `M1-W0 / v0.2.0` 清理；[v012-ops](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L70-L83) 漏纳该项；[v012-ux#L38,#L188](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md#L188) 定为 **`v0.1.2` Wave 1 立即清理**。
  2. **前端法力处置打架**：`08#L140,#L362` 与 `m1-skills#L459` 要求保留前端 `hasMagicSystem` 动态隐藏分支；`v012-ux#L145,#L188,#L207` 定为**物理删除前端全部死魔法/冥思 UI 分支并将 `meditateMpInPlace` 缩为 5 行纯武侠拒绝桩**（实省 `~500 B` gzip）。
  3. **漏列第 3 处门派数量单测断点**：`08#L139`、`m1-content#L14`、`m1-skills#L459` 均只列出 2 处测试（`content-schema.test.ts` 与 `cr-round1-regressions.test.tsx`），**漏掉了 `packages/engine/tests/anping-demo-integration.test.ts#L16` 的 `expect(reg.sectsMeta.length).toBeGreaterThanOrEqual(8)`**（9 删 2 变 7 后必红灯！仅 `v012-ux#L245` 捕获了该处）。
- **唯一权威裁决**：
  - **`v0.1.2` Wave 1 立即从 `naming.yaml` 删除 `sect_wanshou` 与 `sect_tianshi`**（收敛为 6 大纯武侠门派 + 逍遥散人共 `7` 支），同步更新**全部 3 处测试**（`content-schema.test.ts`、`anping-demo-integration.test.ts#L16`、[cr-round1-regressions.test.tsx#L566-L578](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L566-L578)——注意：若一并采纳拍板卡 #4 默认“取消性别硬锁”，须同步修改 [naming.yaml#L14-L15](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L14-L15) 与 [#L26-L27](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L26-L27) 共 4 行 `style_summary` + `gender_lock: null` 并更新 `#L566-L578` 男女流派推荐断言，保留 `isSectCompatibleWithGender()` 纯函数独立单测），并将创角 `颖悟` 预设调为 `{ str: 16, agi: 18, int: 25, bon: 21 }`；
  - **物理删除前端全部死魔法 UI 分支 + `meditateMpInPlace` 缩为 5 行拒绝桩 + `cli-runner/src/session.ts#L537` 移除 `'meditate_mp'`**，同时**严禁修改** `SkillSlotKey`、`equippedSkills.magic` 及 [save.ts#L201,#L229-L231](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L201) 的 `REQUIRED_SKILL_SLOTS` / `REQUIRED_PLAYER_NUMERIC_FIELDS`。

---

### `DRIFT-04` [P1 · 数值门禁基线失配] 战斗命中改 `10:3:2` + 线性底数 + 招架 `25%` 余震对 `m1-skills` 门禁的冲击

- **冲突定位**：
  - [m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L11-L20) 撰写于现网旧战斗公式之上（无线性底数，[combat.ts#L307-L370](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L307-L370) 两段独立 `50% × 50%` 串行掷骰，同级直击率仅 `25.0%`、闪避 `50.0%`、招架 `25.0%` 纯 `0` 伤）。
  - `v0.1.2` `U1`（[v012-ux#L187](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md#L187)）已定案：`computeKfPower` 补线性底数 `12 + 3·attr1`（`Lv 210` 占比仅 `0.8%`），命中改为单骰三态 **`10·AP : 3·DP : 2·PP`**（同级直击 **`66.7%`**、闪避 **`20.0%`** 纯 `0` 伤、招架 **`13.3%`** 严格 `0` 内伤 + `25%` 卸力余震 `max(1, floor(base*0.25) - floor(pdef/4))`）。
- **逐项量化影响与权威重校**：
  1. **`Gate-M5` 蒙特卡洛 TTK 回合窗口必改（`m1-skills#L489-L493`）**：同级直击率由 `25.0%` 升至 `66.7%`（**`2.67x`**），叠加 `13.3% × 25%` 招架余震后，每回合期望有效外伤约为旧版 **`~2.8x`**、每回合期望内伤为旧版 **`2.67x`**。原 `Gate-M5` 下界（同阶精英 `8..28` 合、终局 Boss `18..48` 合）在 `10:3:2` 下会误报“决胜过快”错误！
     - **校准后 `Gate-M5` 权威阈值**：五大流派场均有效净伤偏离中位数仍严守 **`±18%`**；同阶标准精英战平均决胜回合重校为 **`5 <= E[Rounds] <= 15`**（对齐 `v0.1.2` 紧凑 5–9 合目标）；三大终局宿敌 Boss 战重校为 **`10 <= E[Rounds] <= 28`**（Pack 3 终局 Boss `full_hp` 按 `4800~6800` 标定以维持宗师决战张力），`200` 合平局率 `< 0.5%`。
  2. **`Gate-M4` 单发直击防破防内伤比保持有效（`m1-skills#L483-L488`）**：因 [formulas.ts#L150-L207](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L150-L207) 单次直击 `computePhysicalDamage` 未变且招架强制 `internalInjury = 0`，单发直击闭式窗口（重装 `0.48 <= ρ <= 0.92`、轻装 `0.35 <= ρ <= 0.75`、叠护体 `max_delta <= 35` 后 `<= 0.92 * MaxHit`、单发命中期望内伤 `μ_inj / fullHp <= 18%`）**数学上 100% 继续成立**。
  3. **高闪流 vs 重招流平衡改善（`m1-skills#L15,#L328`）**：旧串行门下重招打高闪胜率崩盘至 `4.9%`，新 `10:3:2` 下高闪流仍保持 `~49.3%` 闪避率且重招流胜率恢复至 **`51.9%`**，原装备预算（总 `eva <= +44`、总 `hit <= +32`）更加稳健。
  4. **招架“零附加特效”铁律向 M2/M3 全绝招推广（补强 `m1-skills#L209-L218,#L395`）**：将 `v0.1.2` `U1` 的“招架不触发定身”统一锁死为引擎全局规则——凡 `core.outcome === 'parry'`，**一律只结算 `25%` 卸力余震外伤，严格 `0` 内伤，且绝不触发点穴定身（`target_stun_rounds`）、化气散内（`fp_drain`）、临时缴械（`disarmed`）、嗜血吸血（`lifesteal`）及神兵中缀【寒毒】/【归元】**，赋予高膂力招架流清晰的破控战术价值。

---

### `DRIFT-05` [P1 · 增强侧机制演进冲突] 打坐、演武、切磋在早/晚期规划间的三处机制打架

- **冲突定位**：
  1. **打坐机制**：`hero-altar-ops#L147` / `v012-ops#L149` 仅设单轨免费打坐；`v012-resource` 初稿曾试探耗潜能 3A（已被 `CONV-PLAN-E-02` 撤回）并终定为三态 `MEDITATE_FP { mode?: 'breakthrough' | 'condense' | 'refill' }`。
  2. **武学演练机制**：现网实码与 `m1-skills` 默认经典 `PRACTICE_SKILL` `0` 潜能演练；`v012-resource#L154-L162` 升级为「满足 4 条件 `[演武专练]` 耗 `1` 潜能得 `1.5x` 进度（省三成潜能；同时把“怀旧 `0` 潜能演武”列为拍板备选项）+ 未齐条件 `[潜能研习]` `STUDY_POT_SKILL` 耗 `1` 潜能得 `1.0x` 进度（硬锁 `allow_practice && !is_basic`）」。
  3. **切磋机制**：`08#L168`、`hero-altar-ops#L108`、`v012-ops#L88` 仅规定切磋点到为止与 `preSpar` 无损复原；`v012-resource#L163-L181` 新增 **`0` 潜能切磋喂招 `grantSparMasteryInPlace`**，而 `#329 / #330` 进一步规定其基准**必须锚定未乘心法倍率的 `basePotPerHour(r_eff) = 28 * tier(r_eff) * pace`**（而非 `v012-resource#L177` 写的 `potPerHour`）！
- **唯一权威裁决**：
  - 统一采纳 `v012-resource` Round 2 + `#329/#330` 终案：
    - 内力三态：安全无伤默认 `mode: 'breakthrough'`（`[打坐冲关]`，**严格 `0` 潜能原子步进**，前端 `runInstantBatch(50000)` 一键直冲 `fullFp`）；险地/带伤切换 `mode: 'condense'`（`[潜能凝气]`，每潜 `max(3, floor(bon/7))`，`0s` 不增岁）；回当前内力 `mode: 'refill'`（被 `[一键调息]` 调用，永免潜能封顶 `maxfp`）；
    - 招式双轨：心法（`allow_practice: false`）移除灰显演练钮仅显 `须向师长请教`；可自演招式单卡 1 枚 4 字主钮在 `演武专练`（默认推荐 `1 潜 = 1.5x`，留用户拍板备选 `0` 潜）与 `潜能研习`（`STUDY_POT_SKILL`，硬锁 `allow_practice && !is_basic`，`MAX_STUDY_TICKS = 20_000`，单条 `recentLogs`）间自动切换；
    - 切磋喂招：`preSpar` 全 4 出口精确赋值回写（禁 `Math.max`）、切磋禁吃药藏 `[服药]`、`[收手]` 100% 必成不增 `defeatedCount`；喂招当量锁死 **`P_spar = max(12, Math.round(0.25 * 28 * tier(r_eff) * pace))`**（`fast 1.0x` 四阶段精确新基准：**`r=0` 新手胜 `12`［`144` 进度］；周教头 `r_eff=2` 胜 `14`［`168` 进度］/ 撑满 `>=3` 合惜败 `7`［`84` 进度，一步跨过 `Lv 5->6` 的 `36` 门槛］；`r=6` 入门胜 `36`［`468` 进度］；`r=12` 二师胜 `85`［`1,275` 进度］；`r=24` 宗师胜 `244`［`4,880` 进度］**——正式取代 `v012-resource#L184-L190` 按旧 `36` 基底算得的 `12/46/110/314`）+ `c.round >= 3` + 同人纯虚拟时钟 `300s` 冷却（`state.vars['spar_cd_' + npcId]`）+ 师长/高阶前辈惜败得 `50%` 心得 + `playerComposite <= 6` 平滑下限 + 切磋内力柔和门槛 `maxfp >= floor(effLv * 5)`。

---

### `DRIFT-06` [P1 · 开发复杂度防膨胀] 低开发难度剪裁（英雄坛骨架）对 M1 文档偏重设定的收口

- **审计依据**：落实用户「**兼顾开发难度，先拿《英雄坛说》作为整个框架避免复杂化**」指示，排查 M1 三篇文档中可能推高施工复杂度或偏离英雄坛明快沙盒骨架的项目：
  1. **严禁在 `v0.2.0 / M1`（Pack 1 安平古镇）预支 M2/M3 重型战斗与锻造扩展**：
     - `m1-skills` 同文混排了 Pack 1–3 机制；必须划死：**`v0.2.0 / M1` 战斗引擎 `0` 新机制改动**（安平武馆新增的《武馆通臂拳》「通臂崩拳」与《燕回轻身步》100% 复用既有字段零改 `combat.ts`）；单层战中状态 `activeStatuses[]`、`hits: 0..6`、三槽绝招收集、`join_sect / teacher`、`STUDY_MANUAL` 严格延后至 **`v0.3.0 / M2`**；自铸神兵 `forge.ts`、掌门 `ai_profile`、终局 `trigger_ending` 严格延后至 **`v0.4.0 / M3`**。
  2. **直接砍除“饮酒微醺 `flag_p1_tipsy` + 药铺【葛花醒酒丸】”冗余负反馈支线轴（`m1-skills#L344,#L351`）**：
     - 饮【陈年女儿红】的核心乐趣是一口快进 3 时辰（`900s`）跳过运石/悬赏冷却，额外挂微醺状态逼玩家跑药铺买醒酒丸纯属反直觉杂务，**在 M1 直接剪裁删除 `flag_p1_tipsy` 与 `item_med_xingjiu_pill`**。
  3. **动态悬赏 `bounty.ts` 锁定单槽极简实现（`<= 150 LOC`）**：
     - 拒绝做大地图随机刷怪生态；仅维护 `GameState.bounty` 单一活跃悬赏结构并在目标已探节点临时挂载 1 名缩放恶人（战败/放弃即清，赏银硬封顶 `15,000 两`）。
  4. **NPC 多态对白拒绝“四轴笛卡尔积”文案爆炸（收口 `m1-content#L108-L128,#L173-L179`）**：
     - 普通商贩/居民仅要求 **1 条保底/最多 2–3 段境界寒暄 + 1–2 条强相关因果短句**（仅直接关联 NPC 响应恶徒/老僧生死），防 YAML 膨胀与空屏漏支。
  5. **永久锁死 Tier C 六大禁区**：① 通用战斗「守势/姿势切换」按钮；② 第 5 底部页签或悬浮球；③ 独立 Quest 任务追踪引擎与红色感叹号；④ 全图 NPC 动态迁徙/恋爱/仇杀 AI；⑤ 内嵌脚本引擎（`eval`/Lua/DSL）；⑥ 全自动刷怪扫荡宏。

---

### `DRIFT-07` [P1 · 规模、ID 与波次映射差异] 节点数、NPC 数、武学数、ID 前缀与四阶段版本号拉齐

| 维度 | 旧/局部漂移口径（出处与行号） | 唯一权威口径（合入 `MASTER-BLUEPRINT.md`） |
|---|---|---|
| **世界总节点与每房出口** | `08#L223,#L229-L231,#L310` 写 `38–42` 节点（`12+12+18=42`，仅 1 个 `central_crossroads` 挂 9 出口击穿 `<=4` 红线） | **精确 `44` 节点**（Pack 1 `12` + Pack 2 `13`[含北境古道/中原驿道 2 枢纽] + Pack 3 `19`[含南疆驿道 1 枢纽 + 3 派 9 + 剑炉 2 + 六寨 6 + 古坛 1]），全图合包后每节点严格 **`1 <= exits <= 4`**（现网/`v0.1.2` 冻结包 `anping_demo` 为 `3` 节点） |
| **世界总 NPC 数** | `08#L223,#L229-L231` 粗估 `55–65` 位 | **精确 `59` 位精雕原创 NPC**（Pack 1 `15` + Pack 2 `19` + Pack 3 `25`），单房常驻 **`<= 3` 位**永不触发折叠（现网/`v0.1.2` 为 `2` 位） |
| **纯武侠武学总数与槽上限** | `08#L230-L231` 粗估 `~15 / ~16` 门；现网 `balance.yaml#L20` `max_learned_skills: 20` | 现网/`v0.1.2` 为 **`8` 门**（上限 `20`）；`M1~M3` 正式世界精确为 **`49` 门**（`9` 基本功 + `4` 武馆入门 + `30` 六派武学 + `6` 散人独有绝学，`0` `magic` 武学），`wuxia-world` 经 `bundles.yaml` 覆写 **`max_learned_skills: 30`** |
| **Pack 1 NPC ID 前缀** | `08#L278-L293` 写无区域前缀的 `npc_scholar_gu / npc_innkeeper_liu / npc_monk_mingxin` 等 | 严格执行 `m1-extensibility#L207-L221` 前缀规范：**`npc_anping_<slug>`** / **`dlg_anping_<slug>`**（仅 M0 继承的 `npc_wu_instructor`、`npc_evil_ruffian` 与 `common-items.yaml` 6 物品保留原 ID 保老档兼容）；标记/变量/传闻/信物统一用短前缀 **`p1 / p2 / p3`** |
| **里程碑与 SemVer 映射** | `08`、`m1-content#L781-L785`、`m1-skills#L459-L465` 混用 `M1 / M1.5 / M2 / M2+` | 统一锁死四阶段 SemVer：**`v0.1.2`**（近期立即施工：体验大修+纯武侠+周天挂机）→ **`v0.2.0 / M1`**（Pack 1 安平古镇+JSON解耦）→ **`v0.3.0 / M2`**（Pack 2 首批三派+散人起步，原 M1.5）→ **`v0.4.0 / M3`**（Pack 3 余下三派+剑炉+六寨+终局，原 M2+） |

---

### `DRIFT-08` [P1 · 包体账本五重数字打架] `dist-pwa/assets < 150 KiB` 字节账本演进对账

各文档因撰写于不同封存节点，出现了 **5 组不同的字节数字**，统一核销如下：
1. `153,081 B`（`149.49 KiB`，余 `519 B`）：`v0.1.1` 历史封板值（出现在 `m1-skills#L24`、`m1-extensibility#L18,#L228`）→ **历史快照，非当前工作树基线**；
2. **`153,584 B`（`149.98 KiB`，仅余 `16 B`）**：当前本地工作树合入已封存 `v0.1.2` 检查更新按钮后的**真实实测基线**（`BOARD.md#L21`）；
3. `153,004 ~ 153,444 B`：`hero-altar-ops#L235` 与 `v012-ops#L211` 早期局部减重估算 → **已作废**；
4. `152,074 ~ 153,054 B`（`148.5 ~ 149.5 KiB`）：`v012-ux#L219` 大减法（删 `~30.2 KB` 死源码省 `-2,180 ~ -2,810 B` 对冲 `+1,300 ~ +1,650 B`）未加周天心法前的估算 → **中间态**；
5. **`152,274 ~ 153,324 B`（`148.7 ~ 149.7 KiB < 150.00 KiB`，安全余量 `276 ~ 1,326 B`）**：叠加 `#328/#330` 持续周天模 `3600`、`idle_rate_bonus` 与周天速率 UI 净增 `+200 ~ +270 B` 后的 **`v0.1.2` 唯一权威预测落点**（无需在 `v0.1.2` 绑定异步 JSON 外置）。进入 **`v0.2.0 / M1`** 后，外置 `dist-pwa/content/wuxia-world.<hash12>.json`（Workbox `maximumFileSizeToCacheInBytes: 4 MiB` + `sha256` SRI 强校验），代码包立降至 **`~136 KiB`**，世界数据独立按 `<= 60 / 120 / 250 / 400 KiB`（gzip-9）分级门禁计量。

---

### `DRIFT-09` [P1 · Schema 与协议漏项合龙] AST 原语、Schema 新增字段与全周期 `GameCommand` 汇总对账

1. **声明式 AST 原语权威终态（100% 零 `eval` / 零脚本引擎）**：
   - 现网实码（[types.ts#L132-L171](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L132-L171)）：叶子 `ConditionExpr = 10` 种，`EffectExpr = 14` 种；
   - `M1~M3` 准入增量后终态：**叶子 `ConditionExpr = 14` 种（硬封顶 `<= 15`）**［`+has_rumor`, `+npc_defeated`（M1）、`+cooldown_ready`（M1）、`+teacher`（M2）；另 `StatKey` 增 `'realm_index'` 不占新节点］；**`EffectExpr = 21` 种（硬封顶 `<= 22`）**［`+resolve_rumor`, `+random_branch`, `+advance_time`（**去掉废弃的 `consume_survival` 参数**）, `+mark_cooldown`（M1）、`+join_sect`, `+clear_combat_status`（M2）、`+trigger_ending`（M3）］；
   - 纠偏 [08#L368](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md#L368)：`ACCEPT_BOUNTY` 属于引擎 `GameCommand`，**绝非** YAML `EffectExpr`。
2. **跨文漏记的两项 Schema 可选字段合龙**：
   - **`v0.1.2` 提前落盘**：`SkillDef.idle_rate_bonus?: number`（`0..0.5`，仅 `slot_category === 'force' && !is_basic`，M1 三篇撰写时尚未诞生，须补入总纲 Schema 表）；
   - **`v0.2.0 / M1` 补齐登记**：`ItemDef.quest_exchange?: boolean`（默认 `false`，出自 [hero-altar-ops#L174,#L253](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md#L174) 供当铺一键典当窄白名单防误卖奇遇品，此前在 `m1-skills` / `m1-extensibility` Schema 表中漏记）。
3. **全周期 `GameCommand` 演进首次完整合龙表**（此前散落两套规划未合并）：
   - **`v0.1.2` 变更**：废除 `START_OFFLINE` / `RESOLVE_OFFLINE`；新增 `AUTO_RECOVER`、`STUDY_POT_SKILL { skillId }`、`RESOLVE_IDLE { elapsedSec, carry?, quiet?, allowVitalRecovery?, maxRates? }`；扩展 `MEDITATE_FP { mode?: 'breakthrough' | 'condense' | 'refill' }`（保留 `RECOVER_HP` / `HEAL_INJURY` / `MEDITATE_MP`[拒绝桩] 兼容协议）。
   - **`v0.2.0 / M1` 新增**：`FLY_TO_ANCHOR { anchorId }`（接通舆图轻功落点点击与默认安全室内起飞，`hero-altar-ops#L86,#L251`）、`BUY_ITEM { npcId, itemId, count? }`、`SELL_ITEM { npcId, itemId, count? }`、`ACCEPT_BOUNTY { npcId, faction }`、`ABANDON_BOUNTY`。
   - **`v0.3.0 / M2` 新增**：`STUDY_MANUAL { itemId, skillId }`。
   - **`v0.4.0 / M3` 新增**：`FORGE_CUSTOM_WEAPON { weaponType, baseName }`、`REFORGE_CUSTOM_WEAPON`、`RESOLVE_REFORGE { decision: 'adopt' | 'keep' }`。

---

### `DRIFT-10` [P1 · 存档字段与实码版本漂移] `SaveEnvelope v1` 分期边界、`customWeapon` 位置与 `ENGINE_VERSION` 实码滞后

1. **实码版本漂移（一手查获）**：当前 5 份 `package.json`（根、`content-schema`、`engine`、`cli-runner`、`mobile-web`）均为 `"0.1.1"`，而 [packages/engine/src/save.ts#L13](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L13) `export const ENGINE_VERSION = '0.1.0';` **已滞后一个版本**！无须等到 M1，应在 **`v0.1.2` 封板发版时一步将 5 份 `package.json` 与 `ENGINE_VERSION` 同步升为 `'0.1.2'`** 并补 10 行版本一致性单测永久锁死。
2. **自铸神兵挂载位置冲突裁决**：显式作废 [08#L372](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md#L372) 的顶层 `GameState.customGear: Record<string, ItemDef>`；唯一采用 `m1-skills` / `m1-extensibility`（`M1-PLAN-E-03`）的 **`PlayerState.customWeapon?: CustomWeaponSpec | null` + `pendingCustomWeapon?`**（`~120 B` 参数化对象，零破坏全仓 25+ 处 `derivePlayerStats(player, reg)` 签名，且在 `reconcileStateWithRegistry()` 规则 6 显式豁免）。
3. **`SaveEnvelope v1`（`CURRENT_SAVE_SCHEMA_VERSION = 1`）分期可选字段严明边界**（每增 1 个可选字段必同步更新 `cloneState()` 深拷贝与 `save.ts` 可选类型守卫）：
   - **永久静默保留（禁删）**：`PlayerState.{food, water, mp, maxmp, mpPlus}`、`equippedSkills.magic`、`GameState.offlineSession`（`RESOLVE_IDLE` 后置 `null`）；
   - **壳层隔离（禁入 `GameState`）**：`SaveEnvelope.extensions.wallIdle`（存 `lastTickWallMs / maxSeenWallMs / carry / combatEntryRates`）；
   - **`v0.1.2` 唯一新增 `GameState` 子树可选字段**：`ActiveCombatState.preSpar?: { hp, maxhp, fp, mp }`（切磋同人冷却直接写 `state.vars['spar_cd_' + npcId]`）；
   - **`v0.2.0 / M1` 新增**：`RumorEntry.status?`（配合 `encodeSaveCode` 静态传闻 `text` 剥离与 `reconcileStateWithRegistry` 无损回填，保终盘 `WXM1 <= 3,000` 字）、`LearnedSkillState.tuitionPaidLevel?`、`GameState.cooldowns?`、`GameState.bounty?`；
   - **`v0.3.0 / M2` 新增**：`PlayerState.teacherId?`、`ActiveCombatState.activeStatuses?`；
   - **`v0.4.0 / M3` 新增**：`PlayerState.customWeapon?`、`PlayerState.pendingCustomWeapon?`、`GameState.completedEndings?`。

---

### `DRIFT-11` [P2 · UI 细节与示例笔误] 高频抽屉行数、按钮文案、`skills` 去重块与 `#329` 数字笔误

1. **`[休整]` 抽屉布局**：作废 `hero-altar-ops#L279-L290` 与 `v012-ops#L148-L155` 的“4 行长标题 + 离线闭关钮”，唯一采用 `v012-ux#L118-L128` + `#329` 的 **极致 2–3 行 `<= 4` 字短标题**（`一键调息` + `打坐冲关`[安全无伤 0 潜] / `潜能凝气`[险地带伤] + 仅宿歇点 `客栈宿歇/卧榻小憩`）+ 底部 1 行实时周天运转浅注。
2. **`skills` 武学页 `静修与闭关` 重复块**：作废 `v012-ops#L217`“仅在超包体时作为备用安全阀删除”的旧口径，按 `v012-ux#L145` 作为 **`v0.1.2` 默认必删项**整块移除 `PureTextOverlaySheet.tsx#L664-L709`，但**必须保留 `#L710-L714` `isInjured`（`/身负内伤/`）提示**。
3. **`#329` §4 周天示例文案 1 处数字笔误修正（`ZHOUTIAN-CR-02`）**：`r=0, int=20` 初学 5 级《归元吐纳功》（`M_idle = 1.19x`）时，实算 `potPerHour = round(28 * 1.19) = 33`、`expPerHour = round(36 * 1.19) = 43`；UI 示例应写 **`周天运转：约 +33 潜能/时（归元吐纳功 +19%）`**（纠正 `#329` §4 误抄经验 `43` 的笔误）。
4. **复访房间展开短链**：Web 端已在 `TextBlockView.tsx#L90-L95` 实装复访简景句末 1-tap `环顾`，**严禁**在 `formatter.ts` 重复追加 `［细察景物］`。

---

### `DRIFT-12` [P2 · 拍板项碎片化] 散落 4 份文档的 10 项待用户拍板项去重收口

此前在 `08#L22-L27`（4 项）、`m1-skills#L516-L518`（1 项）、`m1-extensibility#L607-L608`（2 项）、`v012-resource#L296-L300`（3 项）共散落 **10 项**拍板问题。经审计去重：
- **5 项属明显 Bug 修复或零争议工程底线，直接写入总纲默认定案（不再烦扰用户）**：① 主线基调采用“纯古风武侠正剧 + 温和市井烟火（零现代出戏恶搞）”；② 唯一通用成长资源保持经典原名 **`潜能`**（配 `经验` + `银两`，零改全仓存量文案）；③ M1《读书识字》启用 `tuitionPaidLevel` 按级定额束脩（`0→180` 累计 `47.82 万两`，修复原按 Tick 扣费近亿两 Bug）；④ 外置单文件世界 JSON 在 `<= 400 KiB` gzip-9 内保持整包预缓存（零懒分片 404）；⑤ 代码与内容统一 SemVer 纯静态无后端发版。
- **仅保留 5 项真正影响游玩体感与门派风味的轻量开关进入 `MASTER-BLUEPRINT.md` 唯一拍板表**（全部带默认推荐，改任一项 `<= 15` 行配置/文案）：
  1. **周天挂机单次封顶时长**：默认推荐 **`8 小时`（`28,800s`）** vs 备选 `12 小时`（`43,200s`）；
  2. **武学页 `[演武专练]` 消耗口径**：默认推荐 **`1` 潜能 = `1.5x` 进度（省三成潜能）** vs 备选 `怀旧 0 潜能演武`；
  3. **门派纯武侠阵容规模**：默认推荐 **`6 大纯武侠门派 + 逍遥散人`**（精雕零空壳，Pack 4 按需再扩） vs 备选 `6 派 + 第 7 纯武侠派（青囊谷或铁衣门）+ 散人`；
  4. **门派性别拜师门槛**：默认推荐 **取消性别硬锁（男女皆可自由拜入 6 派，免选错重开；在 `v0.1.2` 落盘时须同步改 [naming.yaml#L14-L15](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L14-L15) 与 [#L26-L27](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L26-L27) 共 4 行——微调八卦门/花间阁 `style_summary` 去除仅纳单性别措辞并置 `gender_lock: null`，同时同步更新 [cr-round1-regressions.test.tsx#L566-L578](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L566-L578) 男女推荐断言并保留 `isSectCompatibleWithGender()` 纯函数独立单测）** vs 备选 `保留八卦门仅收男徒、花间阁仅收女徒传统门规`（选备选则上述 4 行 YAML 与性别推荐断言保持不变）；
  5. **各大门派显示名称风格**：默认推荐 **沿用 `naming.yaml` 既有落盘名（`玄真观 / 八卦门 / 凌雪剑派 / 花间阁 / 赤莲教 / 玄影门`）** 或切换 **古典原创雅号（`两仪道观 / 镇远刀宗 / 寒梅剑宗 / 芳华阁 / 赤莲盟`）**（底层 `sect_id` 不变）。

---

## 三、给 `@mobile-architect` 的直接合并清单与施工防错读红线

### 3.1 `MASTER-BLUEPRINT.md` 五大章节唯一权威口径速查表

| 总纲目标章节 | 必须锁死的唯一权威口径（直接采纳，消除一切跨文歧义） |
|---|---|
| **§1 项目现状全景基线** | 严格三分：① 线上 `v0.1.1`（`6f2bc57`，3 节点 2 NPC 8 武学，`153,081 B`）；② 本地已封存 `v0.1.2` 检查更新按钮（工作树 `153,584 B / 153,600 B`，余 `16 B`；明示 `naming.yaml` 9 派、食水、旧 `25%` 命中、`save.ts` `ENGINE_VERSION='0.1.0'` 均尚未修改）；③ 待施工 `v0.1.2` 全量体验大修 + `v0.2.0(M1)~v0.4.0(M3)`。 |
| **§2 终极收敛核心架构** | · **世界观**：6 大纯武侠门派 + 逍遥散人（`v0.1.2` 删茅山/万兽至 7 支），五步主循环（安平起步 → 六派/散人 → 50 档境界 → 剑炉铸剑/六岭除恶 → 六碑三结局 11 评语）；<br/>· **5 元资源与三轨成长**：`气血 / 内力 / 潜能（唯一通用）/ 经验 / 银两`；获取侧合入 `#328-#330` **全天候持续周天运转**（`28/36/20` 基底 × 心法 `M_force`[`idle_rate_bonus` `0.15/0.25/0.30` + `forceEffLv/360`] × 悟性 `M_int` `<= 2.15x`，银两与切磋喂招不乘 `M_idle`，模 `3600` 三元 `carry`，完整写入 `ZHOUTIAN-CR-01..04` 四把锁） vs 手动高倍历练（`7.1x~12.4x`）；增强侧锁死 `[请教]` `1.0x` / `[演武专练]` `1.5x` + `[潜能研习]` `1.0x` / `[切磋]` 喂招 `0` 潜（`0.25*basePot/h` 四阶段精确新基准 `r=0: 12` / 周教头 `r_eff=2` 胜 `14`·惜败 `7` / `r=6: 36` / `r=12: 85` / `r=24: 244` + `300s` 虚拟冷却 + `round>=3` + 师长惜败 `50%`）/ 三态 `MEDITATE_FP`（安全无伤 `[打坐冲关]` `0` 潜）；<br/>· **战斗与 6 屏减法 UI**：`12+3·attr1` + `10:3:2` + 招架 `25%` 余震（严格 `0` 内伤且**永不触发定身/缴械/散内/吸血/寒毒**）、切磋 `preSpar` 精确赋值复原 + `[收手]` 必成、`[休整]` 2–3 行 `<=4` 字短钮、4 底栏雷打不动、物理删死魔法 UI 分支。 |
| **§3 跨旧文档冲突清零与权威层级** | 直接引用本台账 §一 全景表与 §二 `DRIFT-01..12` 裁决，声明 `MASTER-BLUEPRINT.md` 覆盖全部旧稿过期章节；同时在 8 份旧文档顶部追加 1 行 `> [!IMPORTANT] 状态标记` 指引至 `MASTER-BLUEPRINT.md` 与 `PLAN-DRIFT-AUDIT.md`（已获 `#334` `/ws` Scope 授权）。 |
| **§4 四阶段低开发难度路线图** | · **`v0.1.2`（近期立即施工）**：`U1-U8` + 周天升级，Wave 1 Scope **必含 `packages/content-schema/src/**` 与 `content/core/basic-skills.yaml`**，预测包体 **`152,274 ~ 153,324 B`（`148.7 ~ 149.7 KiB < 150 KiB`）**，封板时 5 份 `package.json` 与 `save.ts` `ENGINE_VERSION` 同步升 `'0.1.2'`；<br/>· **`v0.2.0 / M1`**：Pack 1 `anping_town`（12 节点 15 NPC，NPC ID 统一 `npc_anping_*`，茶饭全转回血/回内，老水井纯风物，砍除微醺醒酒丸，战斗引擎 `0` 改动）+ `bundles.yaml` 双目标 + 外置 `wuxia-world.<hash12>.json`（代码包立回 `~136 KiB`，Workbox `4 MiB` SRI）+ `reconcileStateWithRegistry` + Tier B 便捷操作（含 `FLY_TO_ANCHOR` 与 `ItemDef.quest_exchange`）；<br/>· **`v0.3.0 / M2`**：Pack 2（+13 节点含 2 官道枢纽、+19 NPC、首批 3 派 + 散人初阶 3 书）+ `patches.yaml` + `join_sect/teacher/STUDY_MANUAL` + 单层 `activeStatuses[]` + 重校后 `Gate-M5`（同阶 `5..15` 合）；<br/>· **`v0.4.0 / M3`**：Pack 3（+19 节点含南疆驿道/余下 3 派/剑炉 2/六寨 6/古坛 1、+25 NPC，全集 **44 节点 / 59 NPC / 49 武学**，全图 `exits <= 4`）+ `PlayerState.customWeapon` + `ai_profile` + `trigger_ending` + `WXM1` 传闻剥离回填 `<= 3,000` 字。 |
| **§5 唯一统一用户拍板卡** | 直接采用 `DRIFT-12` 提炼的 **5 项极简拍板表**（① 周天封顶 `8h` vs `12h`；② 演武专练 `1.5x 省潜` vs `0 潜`；③ `6 派+散人` vs `+第 7 纯武侠派`；④ `取消性别硬锁` vs `保留传统单性别门规`；⑤ 门派名 `既有落盘名` vs `古典雅号`）。 |

### 3.2 后续进 `v0.1.2` / `M1` 施工前必守的 10 条防错读红线

1. **禁读旧闭关与旧离屏抹平规则**：严禁按 `v012-ops` 保留 `[闭关]` 按钮，亦严禁按 `v012-resource` 旧稿在前台操作时重置抹平 `idleAnchorMs` 或在退战时抹零整夜挂机；一律按 `#328–#330` 模 `3600` `carry` + `combatEntryRates` 战后封顶延后结算执行。
2. **禁漏亮屏开面板前置核算（`ZHOUTIAN-CR-01A`）**：`setActiveOverlay(tab !== null)` 与 `toggleQuickDrawer(next !== null)` 必须先触发静默周天核算，防止 `pot === 0` 亮屏久置后按钮处于 HTML `disabled` 无法点击激活核算。
3. **禁漏 `basic_force` 退化守卫（`ZHOUTIAN-CR-02`）**：计算 `M_force` 必须校验 `!forceSlot.activeSkill.is_basic && forceSlot.specialLevel > 0`，严禁让未配门派心法的角色误吃 `basic_force` 等级加成；《归元吐纳功》`idle_rate_bonus: 0.15` 写在 `content/core/basic-skills.yaml#L147`。
4. **禁让心法倍率污染银两与切磋喂招（`#329`）**：`goldPerHour` 与 `grantSparMasteryInPlace` 的 `P_spar` 必须严格使用未乘 `M_idle` 的基础 `baseGold/h` 与 `basePot/h`。
5. **禁删 `SaveEnvelope v1` 静默字段**：清理食水与死魔法桩时，严禁触碰 `PlayerState.{food, water, mp, maxmp, mpPlus}`、`equippedSkills.magic` 及 `save.ts#L201/#L213/#L240` 校验数组；`RESOLVE_IDLE` 必须显式置 `next.offlineSession = null`。
6. **禁漏门派删减与性别锁取消的联动单测（`MB-D1-01`）**：从 `naming.yaml` 删除茅山/万兽后，必须同步更新 `content-schema.test.ts`、**`anping-demo-integration.test.ts#L16`** 与 `cr-round1-regressions.test.tsx#L566-L578` 共 3 处断言；若按默认推荐在 `v0.1.2` 取消性别硬锁，须同步改 `naming.yaml#L14-L15,#L26-L27` 共 4 行（`style_summary` + `gender_lock: null`）并更新 `cr-round1-regressions.test.tsx#L566-L578` 男女推荐断言（保留 `isSectCompatibleWithGender()` 独立纯函数单测）。
7. **禁在 M1 抄入 `add_stat: food/water` 与免费回水老水井**：M1 `anping_town` 所有茶饭道具一律按 `DRIFT-02` 写成脱战 `+hp` / `+fp`（[effects.ts#L508-L514](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L508-L514) `case 'fp'`［`L510`］正向 `fp` 封顶 `Math.max(fp, maxfp)`），西街【老水井】一律做纯风物叙事 + `add_rumor`，砍除 `flag_p1_tipsy` 与【葛花醒酒丸】。
8. **禁让招架余震触发任何命中副作用**：从 `v0.1.2` 定身到 M2/M3 缴械、散内、吸血、寒毒中缀，一律严格绑定 `core.outcome === 'hit' || core.outcome === 'special'`，招架（`parry`）永远 `0` 内伤、`0` 附加状态。
9. **禁在 `Gate-M5` 沿用旧 `25%` 命中回合下界**：M2 落地 `check-balance.mjs` 时，同阶精英 TTK 门禁必须按 `10:3:2` 新模型设为 `5..15` 合（终局 Boss `10..28` 合）。
10. **禁在 `v0.1.2` 遗漏 `ENGINE_VERSION` 同步与在 M3 错挂 `customGear`**：`v0.1.2` 封板时必须将 `save.ts#L13` `ENGINE_VERSION` 从 `'0.1.0'` 拉齐至 `'0.1.2'`；M3 自铸神兵必须挂入 `PlayerState.customWeapon` 而非顶层 `GameState`。
