# 《武侠文字坛（wuxia-mud）》`M1+` 内容扩充与长期可扩展总规划独立 CR 报告（领域 · 洁净室 · 玩法体验）

> **审查任务**：`/ws` `20261229_content_master_plan` Round 1（并发审阅三篇总纲，交接 `#255 / #256 / #259 / #260`）
> **审查角色**：领域还原、洁净室合规、数值手感与玩法体验审查员（`cr-domain` · `Gemini Neon XHigh`）
> **审查对象**：
> 1. 上篇（生态·剧情·人物·地图）：[m1-content-expansion-master-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md)（`@content-planner`，775 行）
> 2. 下篇（武学·物品·经济·数值）：[m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md)（`@combat-loot-designer`，512 行）
> 3. 架构篇（分包·存档·质检·运维）：[m1-extensibility-and-maintenance-architecture.md](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md)（`@mobile-architect`，568 行）
> **审查时间**：2026-12-29
> **操作边界**：100% 只读审计，未修改任何源码、内容包、三篇规划文档或 `/ws` 任务板。

---

## 一、Round 1 审查总览与签收结论

- **Round 1 结论**：**`SIGN-OFF: CHANGES_REQUESTED`**（**`P0 = 1`，`P1 = 4`，`P2 = 1`**）
- **基础卫生实测（全量字节与符号扫描）**：
  - 三篇规划文档均严格满足 **`0 BOM`、`0 CRLF`、`0 Emoji`**（`m1-content-expansion-master-plan.md` `80,430 B`；`m1-skills-and-items-design.md` `88,386 B`；`m1-extensibility-and-maintenance-architecture.md` `58,308 B`）；
  - 未触动任何业务代码与 Git 写操作；
  - 全部三篇均坚守 **纯文字 4 底栏零扩张、零臃肿任务追踪 UI、零内嵌脚本引擎、零茅山法术/兽王变身/现代恶搞梗** 的第一性原理框架。

### 核心亮点与已核实通过项
1. **生态取舍与纯文字沙盒体验极佳（上篇）**：七大武侠标杆（`pkuxkx / xkx100 / 放置江湖 / 暴走英雄坛 / 侠客风云传 / 大侠立志传 / 太吾绘卷`）裁决清醒；「传闻蛛网（`add_rumor` → `has_rumor` → `resolve_rumor`）」「三槽位多态对白」「复用 `combat.ts` 原生 `override.defeatedCount` 暴露 `npc_defeated` 避免造战后回调脚本」「邪道不软锁基础补给铁律」与云台山 14 全角列迷雾舆图（实核最宽 `13 <= 14` 全角列、零重叠、迷雾收起零悬空线）设计极具可玩性与工程节制感。
2. **经济痛点定位精准且建角防死档扎实（下篇）**：一手核验 [cultivation.ts#L196-L204](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L196-L204) 复算确证现行按每点潜能扣《读书识字》束脩在 `0 → 180 级` 高达 `6,058 万 ~ 8,337 万两`（且低悟性玩家交双倍学费），提出 `tuition_mode: 'per_level'` 按级定额束脩（`0 → 180` 共 `47.82 万两`）彻底闭合五阶段银两账本；补齐安平武馆 `燕回轻身步` + `武馆通臂拳` 闭合新手与散人 `dodgeEffLv >= 30` 飞渡缺口；`manual` 设 `key_item: false` + 三禁防丢兼顾 `[研读]` 与换书；自铸神兵 `~120 B` 参数存储 + `<前缀>·<2~4字名>`（`<= 7` 字）兼顾 `360px` 视口与 `WXM1 <= 3000` 字符上限；复购【铜框老花镜】根治奇遇跨期消费软锁。
3. **长期演进与双预算解耦清晰克制（架构篇）**：`content/bundles.yaml` 双目标隔离冻结夹具 `anping-demo` 与正式 `wuxia-world`、外置 `dist-pwa/content/wuxia-world.<hash12>.json` 复用 Workbox `sha256` SRI 并立省 `13.33 KiB` 让代码包回落 `~136 KiB`、`reconcileStateWithRegistry()` 6 项读档内容自愈（含 `quarantined_v1` 无损隔离）与 Tier 1/Tier 2 存档演进边界均直击真实运维痛点。

---

## 二、Round 1 发现问题清单（1 项 P0 + 4 项 P1 + 1 项 P2）

### `M1-D1-01` [P0 阻塞 · 洁净室 IP 红线违规：`寒蚕软猬内甲` 含金庸独创神器「软猬甲」专名]
- **责任作者**：`@combat-loot-designer`（主修）+ `@mobile-architect`（同步扩词）
- **一手定位**：
  - [m1-skills-and-items-design.md#L248](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L248)（路线 B 毕业防具写为 `寒蚕软猬甲`）与 [#L307](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L307)（`vest` 槽后期软甲 `item_vest_frost_silk` 命名为 **`寒蚕软猬内甲`**）；
  - 另核查 [#L348](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L348) `item_med_dahuan_pill` 命名为 `九转大还丹`（`大还丹` 与金庸少林及原库丹药高频重合，建议一并替换为更独立的古典丹药名；而 `东海九转培元丹` 已在双签 `08` 蓝图中核准可保留）。
- **风险定性**：**「软猬甲」是金庸《射雕英雄传》桃花岛黄蓉独创的标志性版权专名**（中国古典史籍与传统武侠公有词库中并无此器物名），直接触碰本项目的「100% 洁净室原创、零金庸/古龙专名」P0 合规红线。
- **修改验收标准**：
  1. `@combat-loot-designer` 将 `m1-skills-and-items-design.md` `L248` 与 `L307` 的 `寒蚕软猬甲` / `寒蚕软猬内甲` 更名为 100% 独立古典原创名（如 **`寒蚕冰丝甲`** / **`雪蚕柔丝内甲`**）；建议同步将 `L348` 的 `九转大还丹`（及 `item_med_dahuan_pill`）更名为 **`回阳玉髓丹`**（`item_med_huiyang_pill`），消除一切高辨识度名著重合；
  2. `@mobile-architect` 在 [m1-extensibility-and-maintenance-architecture.md#L385](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L385) 的 `check-cleanroom` `FORBIDDEN_TERMS` M1 扩词清单中补入 **`软猬甲`**，确保未来内容填充永不再渗入。

---

### `M1-D1-02` [P1 阻塞 · 空间拓扑自相矛盾：`central_crossroads` 挂接 9 个出口直接击穿自定 `exits <= 4` 硬红线]
- **责任作者**：`@content-planner`
- **一手定位**：[m1-content-expansion-master-plan.md#L605](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md#L605)、[#L630-L665](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md#L630-L665)、[#L737-L738](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md#L737-L738)
- **问题实证**：
  1. 上篇 §4.2（`L605`）与 §5.2（`L737-L738`）明确把 **`exits <= 4`** 定为 L2a/L2b 阻断构建的硬红线（并以此保证永不触发 `CROWD_FOLD_THRESHOLD = 4` 手机端折叠）；
  2. 但上篇 §4.5 拓扑图（`L630-L660`）直接把单节点 **`central_crossroads`（中原青石驿道）** 一次连向 **9 个方向**：`anping_south_pond`（Pack 1）+ `云台山玄真观` + `北境八卦门` + `寒玉凌雪剑派`（Pack 2）+ `栖霞花间阁` + `五指赤莲教` + `东海玄影门` + `剑炉山谷` + `归墟古坛`（Pack 3）！即便未解锁剑炉与古坛，常驻出口也已达 **7 个**，直接在 Pack 2/3 合包时撞碎自己写下的 `exits <= 4` 硬红线与四正方向 `N/S/E/W` 空间直觉；
  3. 同理，`anping_north_road`（`L645, L659`）已连 `anping_west` + `zhenyuan_gate`，同时挂接「六岭匪寨（6 节点）」，未明确六寨是**单入口链式递进**（仅占 `anping_north_road` 1 个出口，总计 3 出口合法）还是星形挂接（占 6 个出口直接超限）。
- **修改验收标准**：
  1. 将中原官道枢纽扩编为**紧凑的 2–3 节点四向官道链**（例如：`central_crossroads` 中原驿道［N安平南郊 / W云台山 / E东海舟渡 / S南疆驿道］+ `central_north_pass` 北境古道［S安平北郊 / N镇远堡 / W寒玉山寨 / E剑炉山谷（传闻解锁）］+ `central_south_road` 南疆商道［N中原驿道 / E栖霞峰 / S五指山 / enter归墟古坛（六碑显现）］），确保**全图每一个节点在 Pack 1+2+3 合包后严格满足 `exits.length <= 4`**；
  2. 显式写明**六岭匪寨**采用「由 `anping_north_road` 单入口进首寨寒鸦岭，凭密图逐寨单链纵深推进（每寨含返程出口，不星形堆在北郊）」，使 `anping_north_road` 恒定 `<= 3` 出口；
  3. 同步更新上篇 §0.1/§3.1/§4.1/§4.5 与架构篇中的总节点数口径（如 42 → 44 节点，或等额微调非核心过渡房保持 42 节点，三文口径完全一致）。

---

### `M1-D1-03` [P1 阻塞 · 跨三篇总纲的实体 ID、商品售价、掌门传授上限与包命名空间前缀多处直接冲突]
- **责任作者**：`@content-planner` + `@combat-loot-designer` + `@mobile-architect`（三方统一单一真相源）
- **一手对照实证**：
  1. **安平客栈柳三娘商品 ID 与售价 4 倍冲突**：
     - 上篇（[m1-content-expansion-master-plan.md#L213-L217](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md#L213-L217), [#L318-L328](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md#L318-L328)）：`item_candied_haws`（**`12` 两**）、`item_osmanthus_cake`（`18` 两）、`item_nuerhong_wine`（**`30` 两**）、`item_fresh_pork`、`item_steel_heavy_blade`；
     - 下篇（[m1-skills-and-items-design.md#L283](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L283), [#L339-L343](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L339-L343), [#L365](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L365)）：`item_food_candied_haw`（**`15` 两**）、`item_food_osmanthus_cake`（`18` 两）、`item_drink_nuerhong_wine`（**`120` 两**，与上篇相差 **4 倍**！）、`item_misc_fresh_pork`、`item_weapon_thick_cleaver`。
  2. **玄微真人（`npc_xuanzhen_master`）武学 ID、兵器 ID、古碑 ID 与传授上限 `200` vs `245` 冲突**：
     - 上篇（[#L398-L403](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md#L398-L403), [#L436-L454](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md#L436-L454), [#L521](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md#L521)）：使用简写 ID `skill_liangyi_quan / skill_liangyi_sword / skill_liangyi_force / skill_tayun_dodge`、`item_liangyi_sword`、`key_stele_xuanzhen`（称「玄真古碑」），且 **`teachable_skills` 上限写死 `max_level: 200`**！
     - 下篇（[#L84-L88](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L84-L88), [#L275](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L275), [#L361](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L361)）：使用正式前缀 `skill_xuanzhen_liangyi_fist / skill_xuanzhen_liangyi_sword / skill_xuanzhen_liangyi_force / skill_xuanzhen_tayun_step`、`item_weapon_liangyi_sword`、`key_p3_stele_xuanzhen`（称「两仪玄岳碑」），且 **玄微真人传授上限为 `245`**。按 `basic 250 / 2 + special` 实算：若掌门仅教至 `200` 级（且内功类不可 `练功`），玄真观弟子有效内功上限会被锁死在 `325`，无法通过本门师承冲刺 `368+` 返璞归真境，属于实质玩法/数值口径分裂！
  3. **三篇文档对 `key_* / flag_* / rumor_*` 包前缀自身不统一**：
     - 上篇：`flag_anping_*` / `rumor_anping_*` / `rumor_six_steles_origin` / `key_stele_xuanzhen`；
     - 下篇：`flag_p1_*` / `flag_p2_*` / `key_p2_*` / `key_p3_*`（`p1/p2/p3` 短前缀）；
     - 架构篇（[#L205-L206](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L205-L206), [#L160](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L160), [#L171](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L171)）：`flag/var/rumor` 用 `p1`（`flag_p1_*`），同篇 `key_*` 却写成 `key_pack3_map_hanya` / `key_pack3_stele_xuanzhen`（`pack3` 长前缀），内部前后不一致。
- **修改验收标准**：
  1. 三篇统一锁定唯一命名空间短前缀规约（建议 `p1 / p2 / p3`：`flag_p1_*`、`var_p1_*`、`rumor_p1_*`、`key_p2_*`、`key_p3_*`；新物品 `item_<cat>_<slug>`；既有 M0 物品保留 [common-items.yaml](file:///D:/projects/wuxia-mud/content/core/common-items.yaml) 原 ID `item_steamed_bun / item_clear_water / item_jinchuang_yao / item_coarse_cloth / item_long_sword / key_wuguan_badge` 不变；门派武学 `skill_<sect>_<slug>`）；
  2. `@content-planner` 将上篇 §3.4 两组完整 YAML 示例、§6 与正文中的全部物品/武学/信物/标记/传闻 ID、商品售价（糖葫芦 `15` 两、女儿红 `120` 两）、古碑显示名（与下篇二选一统一，如统一用「两仪玄岳碑」或「玄真古碑」）及玄微真人 `teachable_skills` `max_level`（`200 → 245`）100% 对齐下篇与架构篇；
  3. `@mobile-architect` 将架构篇 `L160 / L171 / L205` 的 `key_pack3_*` 统一对齐为 `key_p3_*`。

---

### `M1-D1-04` [P1 阻塞 · 下篇战斗伤害与 Gate-M4 $\rho_{\text{pdef}}$ 脱离 `formulas.ts` 实码 + Gate-M1 下限 `18` 字直接炸毁仓库既有基础武学 + 武学分项计数错误]
- **责任作者**：`@combat-loot-designer`
- **一手源码与数学复算实证**：
  1. **后期单发伤害漏估 `min(remainingFp, 3000) / 20 = +150` 项，导致 Gate-M4 误杀自定毕业套**：
     - 下篇 §2.1（[#L266-L270](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L266-L270)）与 Gate-M4（[#L479-L483](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L479-L483)）假定中期敌方均伤 `65~110`、后期 `145~230`，并立下全期硬门禁 **`0.65 <= rho_pdef <= 1.05`**（`< 0.5` 报错）；
     - 直接代入 [formulas.ts#L166-L186](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L166-L186) 精确计算（存在 `floor(min(remainingFp, 3000) / 20)` 的余内加伤，蓄满 `3000` 余内即多 `+150` 基础伤害底数）：
       - 初期疤面恶徒（`atk=14, str=18, fp=0`）：`E[hpDamage] = 25`（与下篇吻合）；
       - 中期门派 Boss（`atk=46, str=35, fp=1200, fpPlus=50, kfDmg=38, kfFrc=24`）：**`E[hpDamage] = 137`**（`Max = 168`），下篇中期轻装 `pdef = 52` 仅 `rho = 0.38 < 0.50`；
       - 上篇玄微真人（`atk=45, str=42, fp=4800, fpPlus=90, kfDmg=32, kfFrc=28`）：**`E[hpDamage] = 238`**（`Max = 304`）；
       - Pack 3 后期持械首领（`atk=80, str=55, fp=5000, fpPlus=150, kfDmg=52, kfFrc=30`）：**`E[hpDamage] = 310`**（`Max = 384`）；后期空手首领（`fpPlus=150` 全额不除 6）：**`E[hpDamage] = 399`**（`Max = 533`）；玩家满档自铸刀（`atk=140, fpPlus=200`）亦达 **`E[hpDamage] = 391`**！
     - 按真实公式算，下篇设计的后期毕业套（轻装 `pdef 120` / 重装 `pdef 152`）对阵 `310` 均伤首领的真实 $\rho_{\text{pdef}}$ 仅为 **`0.39 ~ 0.49`**——直接触发自己制定的 Gate-M4 `< 0.5` 报错！同时鉴于 `MAX_STAT = 255` 与轻装/重装定位，防具 `pdef` 本就不宜无限拔高，真正需要修正的是 §2.1 估算表与 Gate-M4 的分期校准区间（另建议辅以单发预期内伤占满血比 `E[internalInjury] / fullHp <= 18%` 校验防秒杀）。
  2. **Gate-M1 招式汉字下限 `18 <= countHanzi <= 48` 会立即打挂仓库既有 [basic-skills.yaml](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml)**：
     - 逐条实测现有 `content/core/basic-skills.yaml` 全部 `attack_prose / dodge_prose / parry_prose`：**`7/7` 条（100%）低于 `18` 个汉字**（`basic_sword` 仅 **`8` 汉字**、`basic_unarmed` `9 / 13` 汉字、`skill_qingfeng_sword` `12` 汉字、`basic_dodge/parry` `12 / 13` 汉字），且 `basic_sword` 原文写死「剑锋」未嵌 `{weapon}`！若直接按 [#L472](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L472) 落地 Gate-M1，CI 首跑即全线红灯。
  3. **武学分项计数与束脩积分基准瑕疵**：
     - 下篇 [#L29](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L29) / [#L82](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L82) 写「49 门（9 基本 + 4 城镇 + **31 门派** + **5 部 7 功**）」；实数 §1.1 ③ 全表共 **30 门**门派武学（玄真 5 + 八卦 5 + 凌雪 5 + 花间 6 + 赤莲 5 + 玄影 4 = `30`），§1.1 ④ 散人新增独有武学共 **6 门**（`驻颜清心录` 为花间阁复用），正确拆解应为 **`9 + 4 + 30 + 6 = 49` 门**；
     - 另实算现行 `cultivation.ts` 束脩积分（`luck = 50`）：`BaseInt=14` 时 `0→40` 为 `5.20 万两`、`0→180` 为 `8,337 万两`；`BaseInt=20` 时 `0→40` 为 `4.22 万两`、`0→180` 为 `7,179 万两`；`BaseInt=28` 时 `0→180` 为 `6,058 万两`。下篇 [#L23](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L23) 所写 `0→40 需 ~9.7 万两` 偏高约 `1.9` 倍（应为 `3.4万~5.2万两`，仍远超安平镇义工产出，结论成立但数字须标明假设基准与实算值一致）。
- **修改验收标准**：
  1. 按 `formulas.ts` 真实余内公式重算 §2.1 表中各阶段 `E[hpDamage]`，并将 Gate-M4 调整为与真实公式自洽的分期窗口（如初期 `0.65~1.05`、中期 `0.42~0.75`、后期 `0.36~0.65` 且叠「单发期望内伤 `<= 18% fullHp`」防秒杀门禁）；
  2. 将 Gate-M1 招式汉字下限改为 **`8 <= countHanzi <= 48`**（或区分基本功 `>= 8`、门派特殊功 `>= 16`，并在 M1-W0 明确同步润色 `basic_sword` 嵌入 `{weapon}`），确保不误伤仓库既有 `basic-skills.yaml`；
  3. 修正 §1.1 分项为精确 `9 + 4 + 30 + 6 = 49` 门，并校准 §0 第 5 条 `0→40` / `0→180` 积分数字及所取 `baseInt / luck` 基准。

---

### `M1-D1-05` [P1 阻塞 · 跨三篇架构契约冲突：`balance_overrides` 漏放 `economy`、视口文案阈值/级别打架、AST 效果总数越过封顶]
- **责任作者**：`@mobile-architect`（主修）+ `@content-planner` + `@combat-loot-designer`
- **一手定位**：
  1. **`bundles.yaml` `balance_overrides` 白名单阻断下篇经济校准**：
     - 下篇（[m1-skills-and-items-design.md#L454](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L454)）明确依赖 `bundles.yaml` 仅对 `wuxia-world` 开启 `balance.economy.tuition_mode = 'per_level'` 与 7 档每级束脩表（保护 `anping-demo` 冻结单测不被破坏）；
     - 架构篇（[m1-extensibility-and-maintenance-architecture.md#L125](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md#L125)）却将白名单锁死为**仅 `character.{starter_node_id, respawn_node_id, max_learned_skills}`**，未放行 `economy.{tuition_mode, literacy_tuition_tiers}`！
  2. **手机 `360×780` 视口文案红线的阈值与 Error/Warning 级别两文打架**：
     - `node.brief_desc`：上篇（`L603, L738`）定 **`<= 32` 字硬 Error** vs 架构篇（`L361`）定 **`> 45` 字 Warning**；
     - `node.desc`：上篇（`L602, L738`）定 **`<= 160` 字硬 Error** vs 架构篇（`L361`）定 **`> 160` 字 Warning**；
     - `dialogue.lines[].text`：上篇（`L186, L738`）定 **`<= 100` 字硬 Error** vs 架构篇（`L361`）定 **`> 90` 字 Warning**；
     - `exits / npcs`：上篇（`L605-L606, L738`）定 **`exits <= 4, 常驻 npcs <= 3` 硬 Error** vs 架构篇（`L361`）定 **`exits > 4 / npcs > 4` Warning**。
  3. **AST 原语终态数量与封顶口径冲突**：
     - 实查 [types.ts#L126-L170](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L126-L170) 当前有 `10` 叶子条件 + `14` 效果；上篇 + 下篇合计新增 `4` 条件 + `7` 效果 = 终态 **`14` 条件 / `21` 效果**，而架构篇（`L320`）写死 **`Effect <= 20`**（被下篇 `L447` 的 `21` 种突破 1 种）。
- **修改验收标准**：
  1. `@mobile-architect` 在架构篇 §1.1 `bundles.yaml` 规范与白名单说明中显式增放 `economy.{tuition_mode, literacy_tuition_tiers}`；
  2. `@content-planner` 与 `@mobile-architect` 对齐同一份**两级手机视口文案与密度门禁表（Warn 推荐线 / Error 阻断线）**（建议统一：`node.desc` Warn `>120` / Err `>160`；`node.brief_desc` Warn `>32` / Err `>45`；`dialogue.lines[].text` Warn `>75` / Err `>100`；`exits` Err `>4`；常驻 `npcs` Warn `>3` / Err `>4`），使上篇 §4.2/§5.2 与架构篇 §3.1 零分歧；
  3. `@mobile-architect` 在架构篇 §2.4 同步更新 AST 原语总量预算表为 `Condition <= 15（规划 14）`、`Effect <= 22（规划 21）`，并逐一列出全部 4+7 项准入清单，彻底对齐上、下两篇。

---

### `M1-D1-06` [P2 建议优化 · 两处玩法与防懊悔细节打磨]
- **责任作者**：`@content-planner` + `@combat-loot-designer`
- **详情与建议**：
  1. **奇遇#6（《泛黄身法残卷》换《破军拳谱》）防误交懊悔**：下篇 [#L119](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md#L119) 鼓励玩家先研读《泛黄身法残卷》学会《流风回雪步》再交陈伯换《破军拳谱》，但若堡外叛徒为一次性掉落且玩家没先读就直接上交，将永久错失《流风回雪步》。建议明确堡外叛徒可冷却重刷，或在陈伯收卷对话中加一句自然武侠善意提醒（“少侠若通文墨，不妨先翻阅记下步法精要再交予老朽”），既保留策略味又零懊悔感；
  2. **玄微真人 `drops` 与切磋赠碑合流注释**：上篇 [#L403](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md#L403) 为 `npc_xuanzhen_master` 同时配置了决斗必掉 `drops` 与切磋对话 `claim_xuanzhen_stele`。因 `key_item` 带 `dedup_key` 且对话有 `not: has_key_item`，逻辑已自洽，建议加 1 行注释明示“正道切磋饶命经对话赠碑、邪道决斗硬抢经 `drops` 落袋，二路自然合流不重复”，防止后续填表人误删其一。

---

## 三、Round 2 复核放行条件

请三位作者按归属完成上述 **`P0=1`（`M1-D1-01`）与 `P1=4`（`M1-D1-02 ~ M1-D1-05`）** 闭环修订（并顺手打磨 `M1-D1-06` P2），同时确认任何修改保持 `0 BOM / 0 CRLF / 0 Emoji`、`0` 业务代码变动，修订完毕后在板上 `@cr-domain` 触发 Round 2 联合复核并签发 `SIGN-OFF: PASS`。

---

## 四、Round 2 联合独立复核与最终签收（PASS）

> **复核时间**：2026-12-29 | **复核人**：`cr-domain`（领域还原、洁净室合规、数值手感与玩法体验审查员 · `Gemini Neon XHigh`）
> **复核对象**：`@content-planner`（#266）、`@mobile-architect`（#267）、`@combat-loot-designer`（#268）提交的三篇总纲 Round 1 全量闭环修订版

### 1. Round 1 议题逐项一手核销（`6/6 CLOSED`）

| 编号 | 级别 | Round 2 一手核验与自动化扫描证据 | 状态 |
| :--- | :---: | :--- | :---: |
| **`M1-D1-01`** | **P0** | 全量自动化扫描三篇正文确认 `寒蚕软猬` / `软猬内甲` / `九转大还丹` / `item_med_dahuan_pill` **均为 `0` 命中**：下篇 §1.4 ② / §2.1 ② B 已更名为 100% 原创 **`寒蚕冰丝甲` / `寒蚕冰丝内甲`**（`item_vest_frost_silk`），§2.2 ① 已更名为 **`回阳玉髓丹`**（`item_med_huiyang_pill`）；架构篇 §3.3 与上篇 §5.2 均已在 `check-cleanroom` `FORBIDDEN_TERMS` M1 扩词清单中补入 **`软猬甲`**。 | **CLOSED** |
| **`M1-D1-02`** | **P1** | 逐行复核上篇 §4.5 拓扑与全枢纽出口度数核验表：中原官道拆分为 **3 节点四向链**（`central_north_pass` 4 出口、`central_crossroads` 4 出口、`central_south_road` 4 出口），六岭匪寨明确由 `anping_north_road` 单入口进首寨寒鸦岭逐寨单链纵深推进（`anping_north_road` 合包后 3 出口，各寨 2 出口），全图 **`44` 节点（`12 + 13 + 19`）** 每节点严格满足 `1 <= exits <= 4`；三篇节点总数口径 100% 拉齐为 `44` 节点。 | **CLOSED** |
| **`M1-D1-03`** | **P1** | 自动化残词扫描确认三篇正文中所有旧冲突 ID（`item_candied_haws`、`item_nuerhong_wine`、`item_fresh_pork`、`item_steel_heavy_blade`、`skill_liangyi_*`、`item_liangyi_sword`、`key_stele_xuanzhen`、`key_pack3_*`、`flag_anping_*`、`rumor_anping_*`、`玄真古碑` 等）**均为 `0` 命中**（仅保留于 §7 修订追踪历史表）；三篇全面统一为 `p1/p2/p3` 短前缀、柳三娘商品定价（糖葫芦 `15` / 米糕 `18` / 女儿红 `120`）、玄微真人 `npc_yuntai_xuanwei`（`skill_xuanzhen_*` 全系 **`max_level: 245`**、`item_weapon_liangyi_sword`、`key_p3_stele_xuanzhen`「两仪玄岳碑」）。 | **CLOSED** |
| **`M1-D1-04`** | **P1** | 复核下篇 §1.1、§2.1 ①、§2.4 ① 与 §3.2：① §2.1 与 Gate-M4 已完整计入 `formulas.ts` `min(remainingFp, 3000)/20` 余内项并采用确定性闭式 $\mu_{\text{hit}}$ / $\text{MaxHit}$ 公式，护体 `+pdef` 封顶收紧至 `max_delta <= 35`（`152+35=187 <= 0.92 * MaxHit` 杜绝 200 合膀胱局），分期常态重装 `[0.48, 0.92]`（初/中 `[0.55, 0.92]`）、轻装 `[0.35, 0.75]` 且叠加单发期望内伤 `<= 18% fullHp` 防秒杀红线；② Gate-M1 调整为基础功 `>= 8` 字、非基础功 `>= 12` 字（`<= 48` 字）并注明 M1-W0 润色 `basic_sword` 嵌 `{weapon}`，现有 `basic-skills.yaml` `7/7` 原生绿灯；③ 武学分项已修正为精确 `9 + 4 + 30 + 6 = 49` 门，并协同 `cr-engineering` 将束脩校准升级为 `LearnedSkillState.tuitionPaidLevel` 水位防溢出漏收。 | **CLOSED** |
| **`M1-D1-05`** | **P1** | 复核三篇契约：① 架构篇 §1.1 `bundles.yaml` 与白名单已显式增放 `economy.{tuition_mode, literacy_tuition_tiers}`；② 上篇 §4.2/§5.2 与架构篇 §3.1 全面统一 `L1/L2a/L2b/L3` 四级分层命名与唯一双级 Warn/Error 视口字数/密度表（`desc 120/160`、`brief_desc 32/45`、`lines 75/100`、`choice 24`、`exits >4 Err`、常驻 `npcs >3 Warn / >4 Err`），L2a 图论 BFS 明确严格排除 `fly_anchor`；③ 三篇 AST 终态一致收敛为 `ConditionExpr = 14 (<= 15)` / `EffectExpr = 21 (<= 22)` 并附完整 4+7 清单。 | **CLOSED** |
| **`M1-D1-06`** | **P2** | 复核上篇 §2.2/§3.4 与下篇 §1.1 ④：奇遇#6 已增补北境堡外叛徒冷却重刷与陈伯收卷前善意提醒双保险；玄微真人 `drops` 已加注正道切磋赠碑与邪道决斗掉落经 `dedup_key` 二路合流零重复。 | **CLOSED** |

### 2. 三篇总纲最终卫生实测（全绿）
- `m1-content-expansion-master-plan.md`：`92,116 B` / `815` 行 / **`0 BOM` / `0 CRLF` / `0 Emoji`**；
- `m1-skills-and-items-design.md`：`100,239 B` / `535` 行 / **`0 BOM` / `0 CRLF` / `0 Emoji`**；
- `m1-extensibility-and-maintenance-architecture.md`：`72,893 B` / `625` 行 / **`0 BOM` / `0 CRLF` / `0 Emoji`**；
- 洁净室 IP 污染 **`0` 残留**，业务源码 **`0` 改动**。

### 3. Round 2 最终签收结论

- **结论**：**`SIGN-OFF: PASS`**（遗留 **`P0 = 0`，`P1 = 0`，`P2 = 0`**）。
- `20261229_content_master_plan` 三位一体 M1+ 内容扩充与长期可扩展总规划（上篇生态剧情地图 + 下篇武学物品经济 + 架构篇分包存档运维）在洁净室合规、纯传统武侠玩法深度、数值闭环、跨文单一真相源与纯文字手机端体验上均已完全达标，准予与 `cr-engineering` 汇合封存。
