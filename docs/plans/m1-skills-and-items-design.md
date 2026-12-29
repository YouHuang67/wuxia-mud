# 《武侠文字坛（wuxia-mud）》M1+ 武学流派构筑、物品与经济体系设计总纲（下篇）
> **【文档状态 · 部分过期（局部数值与食水已修订）】**：全项目唯一单一真理源请以 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) 为准；本文仍可查阅 49 门武学谱系、8 槽兵甲、剑炉与束脩总账，7 件茶饭已转脱战 `+hp/+fp`、已砍微醺醒酒丸与 `str` 食水卖点、心法须补 `idle_rate_bonus`、`Gate-M5` 重校为 `5..15 / 10..28` 合且招架零副作用，逐行核对见 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md)。  
> **文档定位**：与上篇 [m1-content-expansion-master-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m1-content-expansion-master-plan.md)（生态参考·剧情事件·人物群像·地图空间）及架构篇 [m1-extensibility-and-maintenance-architecture.md](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md)（模块化分包·存档自愈·四级自动质检）共同组成《武侠文字坛》M1+ 三位一体扩充蓝图。本文立足仓库真实数值公式与 Schema 源码，完成**纯传统武侠武学谱系、五大流派手感与战报文风、6 槽协同与 7 大绝招原型、4 大建角构筑路线、8 槽装备与全品类物品梯度、剑炉自铸神兵词条、铜钱/银两收支经济账、以及最小 Schema/Engine 扩展与自动化数值质检指标**的闭环设计。  
> **设计准则**：第一性原理 + 奥卡姆剃刀 + 严格数值闭环 + 100% 洁净室原创（彻底剥离茅山法术、兽王变身、独立 `MP` 法力条及一切金庸/古龙/SNK/日漫/原库专名）。  
> **交付边界**：本文为纯规划设计文档，不修改业务代码，不执行 `git commit` / `git push`。

---

## 0. 一手源码基线核验与核心数值发现

在落笔设计前，已逐行核验 [balance.yaml](file:///D:/projects/wuxia-mud/content/core/balance.yaml)、[realms.yaml](file:///D:/projects/wuxia-mud/content/core/realms.yaml)、[naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml)、[basic-skills.yaml](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml)、[common-items.yaml](file:///D:/projects/wuxia-mud/content/core/common-items.yaml)、[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts)、[formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts)、[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts)、[effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts) 与 [v011-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v0.1.1/v011-acceptance-report.md)。以下 **6 项一手实码发现**直接决定本文的数值锚点与 Schema 边界：

1. **护甲 `pdef` 的真实数学职责是「内伤门槛与内伤减免」，而非外伤减法**：  
   核验 [formulas.ts#L174-L208](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L174-L208)，外伤 `hpDamage = damage1 + (rand(damage2) + damage2)/2` **不扣减 `targetPdef`**（外伤可由战内/战外「吸气」低成本补满），且当内力充沛时 `damage2` 含 `floor(min(remainingFp, 3000) / 20)` 余内加成（满 `3000` 余内即提供 `+150` 基础伤害底数）；真正决定生死的是削减 `maxhp` 上限的**内伤**——仅当 `nextInt(hpDamage) > targetPdef` 时才触发 `internalInjury = hpDamage - targetPdef`（持械 100% 触发，空手 `25%` 概率）。因此，全 8 槽防具总 `pdef` 须按分期余内曲线梯度标定（对阵各期基准持械首领，重装套常态防破防比 $\rho_{\text{pdef}} = \text{TotalPdef} / \mu_{\text{hit}} \in [0.48, 0.92]$、高闪轻装套 $\in [0.35, 0.75]$，战中 `+pdef` 护体姿态封顶 `max_delta <= 35` 防 `0%` 内伤拖平，并严控单发命中期望内伤 `<= 18% fullHp`）：既杜绝刀刀重内伤秒杀，又彻底封死 200 合吸气膀胱局。
2. **闪避 `eva` 同时进入轻功 `dp` 与招架 `pp` 两条三次方曲线**：  
   核验 [combat.ts#L263-L274](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L263-L274)，`targetEva` 既累加进轻功闪避底数，也累加进招架格挡底数，经 `(attr1^3)/300` 放大后，装备 `+1 eva` 等效于同时提升 `+2` 级基本轻功与 `+2` 级基本招架。故全套装备 `hit` 与 `eva` 总和必须严格控制在 **`+35` 以内**，严禁照搬传统网游动辄 `+100` 闪避导致命中崩溃。
3. **持械加力 `/6` 衰减决定了空手与兵刃的天然分工**：  
   核验 [formulas.ts#L174-L176](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L174-L176) 与 [balance.yaml#L32](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L32)，持任何兵器时内力加力 `fpSpent` 按 `weapon_fp_divisor: 6` 衰减，而空手享受 **100% 全额加力**但仅 `25%` 内伤率。这使“空手吃内力与 `kf_force`、兵刃吃武器 `atk` 与 `100%` 破甲内伤”成为无需额外打补丁的原生流派分野。
4. **现行绝招检定仅读取 `attackSlot`，尚未放行内功/轻功主动姿态技**：  
   核验 [queries.ts#L462](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L462) 与 [combat.ts#L964](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L964)，战中绝招面板与施放校验目前只读取 `attackSlot.activeSkill`，且 `schemas.ts#L804` 限定 `hits: 1..5`。但 [protocol-types.ts#L35](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L35) 已预留 `CombatBeat.beatKind = 'posture'`——只需将绝招收集扩展至 `[attackSlot, slots.dodge, slots.force]` 并将 `hits` 扩至 `0..6`（`0` 代表纯护体/轻身/烟障姿态），即可零冗余支持全部传统武侠内外功绝技。
5. **现行《读书识字》按每点潜能 Tick 扣银两，在单机节奏下存在百倍银两断层**：  
   核验 [cultivation.ts#L196-L230](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L196-L230) 与 [balance.yaml#L66-L74](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L66-L74)，因每级升级阈值为 `(lv+1)^2`、后天悟性随级动态增长 `derived.int = baseInt + floor(lv/10)` 且每消耗 1 点潜能均扣一次 `gold_cost`，按精确期望进度积分实算：在初始福缘 `luck=20` 基准下，`baseInt=20` 角色 `0→40 级` 需 **`5.63 万两`**（`baseInt=14` 需 `7.35 万两`；即便按中后期 `luck=50` 计亦需 **`3.63 万 ~ 5.62 万两`**，远超安平镇义工封顶总产出 `1.25 万两`），而 `0→180 级` 更需 **`6,162 万 ~ 1.018 亿两`**（`baseInt=20, luck=20` 为 `8,513 万两`；`luck=50` 为 `7,316 万两`），且低悟性角色因单次进度低被迫多交近半学费（潜能与银两双重惩罚）。同时因 `cultivation.ts#L228` 升级保留进度溢出余量（`learned.progress -= threshold` 使 `93%` 新等级起始 `progress > 0`），必须在 M1 引入 **`LearnedSkillState.tuitionPaidLevel?: number` 水位标记**按级精确交纳定额束脩（见 §2.4 完整账本推导）。
6. **秘籍（`manual`）不可标记 `key_item: true`，且代码包仅余 `519 B` 必须与内容包解耦**：  
   核验 [effects.ts#L28](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L28) 与 [L98](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L98)，`key_item: true` 会绕过行囊直接进入只读 `keyCollectibles` 且禁止 `remove_item`（会导致奇遇#6 交残卷换拳谱失效且行囊无研读入口），故 `manual` 必须设为 `key_item: false` 配合 `droppable/sellable/burnable: false`；同时 `v0.1.1` `dist-pwa/assets` gzip-9 已达 `153,081 B`（余量 `519 B`），完全印证架构篇将 `wuxia-world.<hash12>.json` 独立预缓存的必要性。

---

## 一、武学体系全谱系设计（纯传统武侠 · 零法术零变身）

### 1.1 四层武学阶梯总览

全作武学严格恪守传统中国武侠的「吐纳内功 + 拳掌指爪 + 刀剑杖鞭 + 腾挪轻功 + 拆招招架 + 经义学识」范式，**`magic` 槽位在正式世界包中永久保持 `0` 门武学**，按获取阶段与深度划分为四层阶梯（总计 **`9 + 4 + 30 + 6 = 49` 门精雕独立武学**，角色可学上限在 `wuxia-world` 中由 `20` 调宽至 **`30` 门**）：

```mermaid
flowchart LR
    T1["第一层：九大筑基基本功（9门）\n8门武艺根基 + 读书识字\n武馆40 → 师门180 → 隐侠250"]
    T2["第二层：城镇入门过渡功（4门）\n安平武馆传授（至40级）\n解锁打坐、首次练功与轻功飞渡"]
    T3["第三层：六大纯武侠门派武学（30门）\n玄真5+八卦5+凌雪5+花间6+赤莲5+玄影4\n入门师 → 进阶二师 → 掌门宗师(245级)"]
    T4["第四层：散人奇书与绝世残篇（5部6新功）\n不拜师门 · 凭读书识字自修\n6门散人独有绝学 + 兼载驻颜与基础总纲"]

    T1 --> T2 --> T3
    T1 --> T2 --> T4
```

#### ① 第一层：九大筑基基本功（`content/core/basic-skills.yaml` · 零改引擎直填）

基本功不可自行「练功」（`allow_practice: false`），须向师长请教或研读高阶总纲精进；每 `2` 级基本功为同系所有特殊武学提供 `+1` 有效等级（`effLv = floor(basicLv / 2) + specialLv`），其中 4 门核心根基功每 `10` 级永久提供 `+1` 后天四维属性：

| `skill_id` | 名称 | 状态 | `slot_category` / `weapon_type` | `damage_category` | 被动四维加成 | 师承上限阶梯（Pack 1 → 2 → 3） |
|---|---|---|---|---|---|---|
| `basic_force` | 基本内功 | 既有 | `force` / `null` | `internal` | `bon`（每 10 级 +1 根骨） | 周教头 `40` → 门派师长 `100~180` → 楚寒江 `250`（散人《养元吐纳录》`250`） |
| `basic_unarmed` | 基本拳脚 | 既有 | `unarmed` / `null` | `blunt` | `str`（每 10 级 +1 膂力） | 周教头 `40` → 门派师长 `100~180` → 楚寒江 `250`（散人《破军拳谱》`250`） |
| `basic_dodge` | 基本轻功 | 既有 | `dodge` / `null` | — | `agi`（每 10 级 +1 敏捷） | 周教头 `40` → 门派师长 `100~180` → 楚寒江 `250`（散人《泛黄身法残卷》`250`） |
| `basic_parry` | 基本招架 | 既有 | `parry` / `null` | — | `null` | 周教头 `40` → 门派师长 `100~180` → 楚寒江 `250`（散人《泛黄身法残卷》`250`） |
| `basic_sword` | 基本剑法 | 既有 | `weapon` / `sword` | `pierce` | `null` | 周教头 `40` → 玄真/凌雪师长 `120~180` → 楚寒江 `250` |
| `basic_blade` | **基本刀法** | **M1 新增** | `weapon` / `blade` | `slash` | `null` | 周教头 `40` → 八卦/玄真/花间/玄影师长 `100~180` → 楚寒江/《断潮刀诀》`250` |
| `basic_staff` | **基本杖法** | **M1 新增** | `weapon` / `staff` | `blunt` | `null` | 周教头 `40` → 赤莲教师长 `120~180` → 楚寒江 `250` |
| `basic_whip` | **基本鞭法** | **M1 新增** | `weapon` / `whip` | `generic` | `null` | 周教头 `40` → 花间阁师长 `120~180` → 楚寒江 `250` |
| `skill_literacy` | 读书识字 | 既有 | `knowledge` / `null` | — | `int`（每 10 级 +1 悟性） | 安平书院·顾先生 `180`（阶梯束脩，无经验门槛）→ 后期奇遇典籍破境至 `250` |

> **补齐 3 门基本兵刃的标准 YAML 契约（与 `registry.ts#L60` `weapon:<type>` 精确对齐）**：
> ```yaml
>   - id: basic_blade
>     name: 基本刀法
>     desc: 劈砍撩斩之刀道根基，持刀对敌时一切刚柔刀术皆由此化出。
>     slot_category: weapon
>     weapon_type: blade
>     damage_category: slash
>     is_basic: true
>     required_basic: null
>     parry_requires_matching_attack: false
>     passive_stat_bonus: null
>     tuition_profile: null
>     combat_modifiers: { kf_ap: 0, kf_dp: 0, kf_pp: 0, kf_damage: 0, kf_force: 0 }
>     practice_constraints: { allow_practice: false, require_no_internal_injury: true, require_maxfp_ratio: 0 }
>     attack_prose:
>       - "{attacker}沉腕抡动{weapon}，一记斜劈直取{target}{part}。"
>       - "{attacker}踏步欺身，{weapon}挟风横斩{target}{part}。"
>     actives: []
> ```
> *（`basic_staff` 设 `weapon_type: staff, damage_category: blunt`；`basic_whip` 设 `weapon_type: whip, damage_category: generic`，原因详阅 §1.2 文风规范。）*

#### ② 第二层：城镇入门过渡武学（安平武馆 · 闭合新手与散人飞渡缺口）

**一手数学校验（为何必须在 Pack 1 补齐 1 门入门轻功与 1 门入门拳法？）**：  
轻功飞渡锚点要求 `min_dodge_efflv: 30`（`fp_cost: 200`）。若安平武馆周教头仅传授 `basic_dodge` 至 `40` 级，未拜入师门的新手与逍遥散人在取得 Pack 2 残卷前，轻功有效等级最高仅为 `floor(40 / 2) = 20 < 30`，无法在 M1 体验轻功飞渡，且非剑系开局玩家无功可「练功」。因此在 `anping_town` 为周教头配齐 **4 门城镇筑基功**（持【武馆木牌】可学至 `40` 级）：

| `skill_id` | 名称 | 槽位 / 兵刃 | 战斗修正 `ap/dp/pp/dmg/frc` | 绝招 | 设计定位 |
|---|---|---|---|---|---|
| `skill_guiyuan_force` | 归元吐纳功 | `force` | `0 / 0 / +2 / 0 / +15` | 无 | 既有（M0 兼容）；新手首门打坐冲脉内功，修满 40 级配基本内功 40 级可达 `effLv=60`（`fullFp` 轻松突破 `600+`） |
| `skill_qingfeng_sword` | 清风剑法 | `weapon/sword` | `+10 / +4 / +8 / +25 / +10` | `act_liuyun_jici`「流云疾刺」 | 既有（M0 兼容）；剑系与均衡开局首选，自带高命中突刺绝招 |
| `skill_wuguan_changquan` | 武馆通臂拳 | `unarmed` | `+6 / +2 / +8 / +15 / +18` | `act_tongbi_bengquan`「通臂崩拳」（15 级解锁，耗内 18，`1.45x` 伤，零自僵直） | **Pack 1 新增**；让空手/刀杖开局与散人前期拥有可自主 `练功` 的扎实外家拳架 |
| `skill_wuguan_yanhui_step` | 燕回轻身步 | `dodge` | `0 / +6 / 0 / 0 / 0` | 无 | **Pack 1 新增**；仅需学至 `10` 级配 `basic_dodge 40` 级即达 `effLv = 30`，在 M1 完整打通轻功锚点与离线练功闭环 |

#### ③ 第三层：六大纯武侠门派镇派武学全谱系（30 门武学 · 19 招纯武侠绝招）

严格对齐 [naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml) 六大纯武侠 `sect_id` 与 [08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md) §2.2/§4.4/§4.5 原创命名（命名空间遵循架构篇 `skill_<sect>_<slug>`，武学名与绝招名全部 `<= 6` 汉字）：

| 门派（分期） | `skill_id` | 武学名 | 类别 / 伤型 | `ap / dp / pp / dmg / frc` | 师承阶梯上限 | 绑定纯武侠绝招（解锁级） |
|---|---|---|---|---|---|---|
| **玄真观**<br/>`sect_xuanzhen`<br/>*（可选雅号：两仪道观 · Pack 2）* | `skill_xuanzhen_qingshuang_blade` | 清霜短刀 | `weapon:blade` / `slash` | `+8 / +4 / +10 / +22 / +12` | 松风 `120` → 玄微 `180` | —（道门入门护身短刃） |
| 〃 | `skill_xuanzhen_tayun_step` | 踏云借风步 | `dodge` / — | `0 / +22 / +6 / 0 / 0` | 松风/鹤亭 `120` → 玄微 `245` | —（借风卸力，高闪兼补招架） |
| 〃 | `skill_xuanzhen_liangyi_force` | 两仪归元功 | `force` / `internal` | `0 / +6 / +14 / 0 / +38` | 松风 `100` → 玄微 `245` | `act_liangyi_huaqi`「化气卸锋」(80级·震散敌内力) |
| 〃 | `skill_xuanzhen_liangyi_fist` | 两仪柔拳 | `unarmed` / `internal` | `+16 / +8 / +26 / +15 / +45` | 松风 `100` → 玄微 `245` | `act_liangyi_anyong`「柔劲暗涌」(60级·透脉内伤)<br/>`act_liangyi_qiansi`「圆转牵丝」(100级·牵制定身2合) |
| 〃 | `skill_xuanzhen_liangyi_sword` | 两仪玄剑 | `weapon:sword` / `pierce` | `+20 / +6 / +24 / +32 / +28` | 鹤亭 `100` → 玄微 `245` | `act_liangyi_yunshui`「云水连环剑」(120级·柔剑3连击) |
| **八卦门**<br/>`sect_bagua`<br/>*（可选雅号：镇远刀宗 · Pack 2）* | `skill_bagua_zhuanbu_palm` | 转步连环掌 | `unarmed` / `blunt` | `+12 / +6 / +12 / +20 / +28` | 铁震岳 `120` → 韩千刃 `180` | `act_bagua_ningzhang`「凝掌成锋」(45级·蓄劲增命中膂力) |
| 〃 | `skill_bagua_tagang_step` | 踏罡游步 | `dodge` / — | `+4 / +18 / +4 / 0 / 0` | 铁震岳 `100` → 韩 `160` → 严 `245` | —（步走八方，身法附微幅命中） |
| 〃 | `skill_bagua_zhenyue_force` | 镇岳吐纳功 | `force` / `internal` | `0 / 0 / +10 / 0 / +42` | 铁震岳 `80` → 韩 `150` → 严 `245` | —（外家刚猛内劲根基） |
| 〃 | `skill_bagua_dingyue_palm` | 定岳八方掌 | `unarmed` / `blunt` | `+14 / +4 / +20 / +28 / +52` | 韩千刃 `140` → 严紫电 `245` | —（满加力空手重掌，单掌崩山） |
| 〃 | `skill_bagua_kaishan_blade` | 开山劈风刀 | `weapon:blade` / `slash` | `+12 / 0 / +18 / +52 / +30` | 铁 `80` → 韩 `150` → 严 `245` | `act_bagua_huifeng`「回风叠刀」(60级·刀掌2连)<br/>`act_bagua_bafang`「八方连斩」(120级·狂猛3连重斩) |
| **凌雪剑派**<br/>`sect_lingxue`<br/>*（可选雅号：寒梅剑宗 · Pack 2）* | `skill_lingxue_chuxue_sword` | 初雪十三式 | `weapon:sword` / `pierce` | `+14 / +4 / +10 / +24 / +12` | 凌霜教习 `120` → 秦封剑 `160` | —（轻捷雪岭入门剑路） |
| 〃 | `skill_lingxue_shuofeng_claw` | 朔风擒拿手 | `unarmed` / `claw` | `+18 / +6 / +16 / +22 / +32` | 凌霜 `100` → 秦 `160` → 白 `245` | `act_lingxue_fanqin`「踏雪反擒」(55级·摔投定身2合) |
| 〃 | `skill_lingxue_jinghong_step` | 惊鸿掠雪步 | `dodge` / — | `+6 / +25 / 0 / 0 / 0` | 凌霜 `80` → 秦 `150` → 白 `245` | —（雪原极速轻功，高闪加命中） |
| 〃 | `skill_lingxue_hanyu_force` | 寒玉心经 | `force` / `internal` | `0 / +4 / +12 / 0 / +34` | 凌霜 `60` → 秦 `140` → 白 `245` | `act_lingxue_yushuang`「玉霜护体」(75级·寒劲护体增防) |
| 〃 | `skill_lingxue_hanmei_sword` | 寒梅剑法 | `weapon:sword` / `pierce` | `+26 / +8 / +16 / +38 / +24` | 秦封剑 `130` → 白沉霜 `245` | `act_lingxue_dianxing`「寒梅点星」(100级·5连刺，雪崖悟碑晋6连「六瓣落梅」) |
| **花间阁**<br/>`sect_huajian`<br/>*（可选雅号：芳华阁 · Pack 3）* | `skill_huajian_zhemei_hand` | 折梅纤手 | `unarmed` / `claw` | `+20 / +10 / +14 / +20 / +34` | 梅婆婆 `100` → 苏/桑 `170` → 李 `245` | —（轻灵指掌，点拂穴脉） |
| 〃 | `skill_huajian_qingliu_blade` | 青柳短刀 | `weapon:blade` / `slash` | `+18 / +8 / +14 / +36 / +20` | 梅婆婆 `100` → 桑飞虹 `200` | `act_huajian_canghong`「风卷残红」(70级·刀掌灵巧2连) |
| 〃 | `skill_huajian_jingdie_step` | 惊蝶步 | `dodge` / — | `+4 / +26 / +4 / 0 / 0` | 梅婆婆 `80` → 苏/桑 `160` → 李 `245` | `act_huajian_nichang`「霓裳轻身」(80级·高闪避身法姿态) |
| 〃 | `skill_huajian_fanghua_force` | 芳华养气诀 | `force` / `internal` | `0 / +8 / +10 / 0 / +32` | 梅婆婆 `80` → 苏/桑 `150` → 李 `245` | —（清润绵长内家养气诀） |
| 〃 | `skill_huajian_zhuyan_art` | 驻颜清心录 | `knowledge` / — | `0 / 0 / 0 / 0 / 0` | 苏晚词 `180` → 李清漪 `245` | —（被动：`face` 每 10 级 +1 容貌） |
| 〃 | `skill_huajian_liuxia_whip` | 流霞长鞭 | `weapon:whip` / `generic` | `+24 / +12 / +10 / +34 / +22` | 桑飞虹 `140` → 李清漪 `245` | `act_huajian_fubing`「长袖拂兵」(110级·战中临时缴械3合) |
| **赤莲教**<br/>`sect_chilian`<br/>*（可选雅号：赤莲盟 · Pack 3）* | `skill_chilian_pozhen_fist` | 破阵长拳 | `unarmed` / `blunt` | `+10 / 0 / +18 / +26 / +46` | 方执事 `120` → 余沧澜 `245` | —（大开大阖军阵重拳） |
| 〃 | `skill_chilian_yunhe_step` | 云鹤纵步 | `dodge` / — | `0 / +18 / +6 / 0 / 0` | 方执事 `100` → 余沧澜 `245` | —（沉稳提纵步，兼固下盘招架） |
| 〃 | `skill_chilian_huyuan_force` | 赤莲护元功 | `force` / `internal` | `0 / 0 / +16 / 0 / +44` | 方执事 `100` → 余沧澜 `245` | `act_chilian_chiyan`「赤炎激昂」(75级·膂力与命中强化) |
| 〃 | `skill_chilian_xiayi_lore` | 赤莲侠义录 | `knowledge` / — | `0 / 0 / 0 / 0 / 0` | 方执事 `100` → 余沧澜 `200` | —（被动：`lv>=80` 且 `age>=20` 增满血 `lv*baseBon/10`） |
| 〃 | `skill_chilian_jifeng_staff` | 疾风铁杖法 | `weapon:staff` / `blunt` | `+8 / -2 / +28 / +56 / +36` | 方执事 `100` → 余沧澜 `245` | `act_chilian_tieyue`「铁岳千钧」(110级·破甲50%重击，零毁兵) |
| **玄影门**<br/>`sect_xuanying`<br/>*（东海孤岛 · Pack 3）* | `skill_xuanying_wuding_fist` | 无定奇拳 | `unarmed` / `claw` | `+18 / +10 / +10 / +22 / +30` | 沉渊 `120` → 沈墨衣 `180` | —（忽虚忽实奇门拳路） |
| 〃 | `skill_xuanying_mizong_step` | 幻影迷踪步 | `dodge` / — | `+8 / +28 / 0 / 0 / 0` | 沉渊 `90` → 沈 `160` → 谢无影 `245` | `act_xuanying_taying`「踏影留痕」(115级·最高30%残影完全免伤) |
| 〃 | `skill_xuanying_cangming_force` | 沧溟潜息功 | `force` / `internal` | `+6 / +8 / +6 / 0 / +34` | 沉渊 `80` → 沈 `150` → 谢无影 `245` | `act_xuanying_miyan`「迷烟障目」(65级·降敌命中3合) |
| 〃 | `skill_xuanying_duanchao_blade` | 断潮快刀 | `weapon:blade` / `slash` | `+22 / +6 / +12 / +46 / +24` | 沈墨衣 `130` → 谢无影 `245` | `act_xuanying_sandie`「沧溟三叠刀」(105级·疾速快刀3连爆发) |

> **可选第 7 纯武侠扩展包预留位（Pack 4 按需零改引擎挂载，对齐 08 §2.3）**：  
> 若用户拍板启用第 7 派，直接新增 `pack4_qingnang`（【青囊谷】医毒点穴流：青囊指脉手 / 百草银针[剑槽短刺] / 素问步 / 回春内功）或 `pack4_tieyi`（【铁衣门】横练形意流：形意五势拳 / 斩马重刀 / 铁布护体功），100% 复用下方 §1.3 声明式绝招字段，零 `MP`、零变身。

#### ④ 第四层：逍遥散人奇书残卷与绝世残篇（`sect_xiaoyao` · 5 部典籍承载完整宗师拼图）

不拜入六大门派（`sectId === null || sectId === 'sect_xiaoyao'`）且已修习 `skill_literacy >= 1` 的玩家，通过江湖奇遇收集 4+1 部残卷自修（首次研读任一残卷自动确立 `sect_xiaoyao` 逍遥散人身份；**已拜入六大门派者亦可研读其中的基础功篇章或通用残卷，但专属散人标识仅归无门派云游者**）：

| 典籍 `item_id` 与名称 | 获取分期与途径（对齐 08 §3.3–3.4） | 研读门槛 | 可研习武学与等级上限 | 散人构筑拼图定位 |
|---|---|---|---|---|
| `item_manual_shenfa_scroll`<br/>**《泛黄身法残卷》** | **Pack 2**：击败北境堡外叛徒掉落（防误交懊悔双护栏：① 当玩家尚未习得《流风回雪步》且背包无此卷时，堡外叛徒可经冷却重刷；② 陈伯收卷对话检测未习得步法时主动温言提醒先翻阅参悟再交卷） | `skill_literacy >= 30` | `basic_dodge` (`250`)<br/>`basic_parry` (`250`)<br/>`skill_xiaoyao_liufeng_step` **流风回雪步** (`dodge`, `220`, `dp:+24, pp:+8`) | 散人核心身法与基本轻/招突破书（先研读习得流风回雪步后再决定留修 250 级基本轻招或交陈伯换拳谱，零永久错失懊悔） |
| `item_manual_pojun_fist`<br/>**《破军拳谱》** | **Pack 2**：奇遇#6 以《泛黄身法残卷》向镇远堡外断臂老仆·陈伯换取 | `skill_literacy >= 60` | `basic_unarmed` (`250`)<br/>`skill_xiaoyao_pojun_fist` **破军刚拳** (`unarmed/blunt`, `245`, `ap:+14, pp:+20, dmg:+30, frc:+50`，绝招 `act_pojun_zhenyue`「破军震岳」重击定身1合) | 散人空手刚猛路线毕业主功（`basic_unarmed 246 + 破军刚拳 245 => effLv 368` 可直达 `返璞归真`！） |
| `item_manual_duanchao_manual`<br/>**《断潮刀诀》** | **Pack 3**：奇遇#9 携安平客栈【热肉包】×10 赴东海孤岛与馋嘴弟子·陆小胖换取 | `skill_literacy >= 80` | `basic_blade` (`250`)<br/>`skill_xiaoyao_jinglan_blade` **惊澜断潮刀** (`weapon:blade/slash`, `245`, `ap:+20, pp:+16, dmg:+48, frc:+26`，绝招 `act_jinglan_kuangzhan`「惊澜叠斩」3连斩) | 散人兵刃快刀路线毕业主功（配合剑炉自铸宝刀无需依赖拳谱亦可问鼎 `返璞归真`） |
| `item_manual_yangyuan_tome`<br/>**《养元吐纳录》** | **Pack 3**：奇遇#8 在安平书院解诗谜/寻镇纸获【紫毫毛笔】，赴栖霞峰赠侍墨女官·清墨换取 | `skill_literacy >= 80` | `basic_force` (`250`)<br/>`skill_xiaoyao_yangyuan_force` **太和养元功** (`force`, `245`, `dp:+8, pp:+16, frc:+40`，绝招 `act_taihe_guiyuan`「太和护脉」增防回气) | 散人高阶内功与根骨柱石，彻底解决散人中后期缺门派高级内功打坐慢的痛点 |
| `item_manual_chisha_remnant`<br/>**《赤煞残经》** | **Pack 2/3**：云台山后山幽谷石壁微刻，须 `morals < 128`（邪道）且穿戴佩饰【旧老花镜】细辨拓印获得（100% 纯武侠邪派魔功，零低俗自宫恶搞） | `skill_literacy >= 100` 且 `morals < 128` | `skill_huajian_zhuyan_art` **驻颜清心录** (`220`)<br/>`skill_xiaoyao_shixue_jin` **嗜血劲** (`knowledge`, `150`，普攻命中最高 `30%` 吸血)<br/>`skill_xiaoyao_chisha_claw` **赤煞血爪** (`unarmed/claw`, `245`，绝招 `act_chisha_ranmai`「血煞燃脉」自损气血换 `1.85x` 暴击与 `50%` 嗜血) | 邪道散人专属高风险高回报秘传，赋予善恶分支截然不同的战斗体验 |

---

### 1.2 五大攻击流派手感矩阵与纯文字招式文风规范

#### ① 五大攻击流派数值倾向与实战手感正交矩阵（严格对齐 `formulas.ts`）

| 攻击流派 | 生效条件 | 关联伤型 `damage_category` | 命中倾向 `kf_ap` / 武器 `hit` | 单发外伤 `kf_damage` / 武器 `atk` | 内功加力收益（`fp_plus`） | 破防削内伤能力（扣 `maxhp`） | 招架稳固度 `kf_pp` | 核心实战手感标签 |
|---|---|---|---|---|---|---|---|---|
| **拳脚掌爪**<br/>`unarmed` | 未装备 `weapon` 槽兵器 | `blunt`（拳掌）<br/>`internal`（柔拳）<br/>`claw`（指爪） | 中高（`+10~+20`） | 无武器 `damage1`，纯靠 `damage2` | **极高（100% 全额加力，不除 6）** + 高 `kf_force (+30~+52)` | 普攻仅 **25% 概率**出内伤；靠「柔劲暗涌」等内劲绝招穿透 | 中高（`+12~+26`），不惧被缴械 | **内力重炮 · 控场封穴 · 免疫缴械** |
| **剑法**<br/>`sword` | 持 `sword` 类长短剑 | `pierce`（点衣→刺痕→穿肉→贯脉→惊虹） | **极高**（`kf_ap +14~+26`，剑自带 `hit +4~+16`） | 中等（剑 `atk` 居中，`kf_damage +24~+38`） | 持械 `/6` 衰减，靠多段连击触发多次加力 | 100% 判内伤，但单剑伤适中，对重甲偏刮擦，靠 **3~6 连刺**破局 | 均衡严整（`+10~+24`） | **轻灵精准 · 多段连刺 · 攻守兼备** |
| **刀法**<br/>`blade` | 持 `blade` 类单刀/重刀 | `slash`（削衣→割裂→劈创→裂骨→开山） | 中等（`kf_ap +8~+22`，重刀 `hit 0~+6`） | **高**（刀 `atk` 偏高，`kf_damage +36~+52`） | 持械 `/6` 衰减，高 `str` 底数放大爆发 | **极强**（100% 判内伤且单刀峰值远超敌 `pdef`，刀刀削血上限） | 刚猛厚重（`+12~+20`） | **大开大阖 · 破防削上限 · 连斩爆发** |
| **杖法**<br/>`staff` | 持 `staff` 类铁杖/长棍 | `blunt`（拂尘→青肿→挫骨→碎石→崩山） | 偏低（`kf_ap +8`，重杖 `hit -4~0`） | **最高**（重杖 `atk` 冠绝四兵，`kf_damage +56`） | 持械 `/6` 衰减，配高 `kf_force (+36)` | **重锤破甲**（命中即巨额内伤，绝招无视 50% `pdef` 一杖定音） | **铁壁最高**（`+28`，配高 `str` 招架如山） | **千钧重装 · 铁壁招架 · 一击破甲** |
| **鞭法**<br/>`whip` | 持 `whip` 类软鞭/长索 | `generic`（微擦→发麻→破防→摧筋→倾城） | **最高**（`kf_ap +24`，长鞭 `hit +8~+20`） | 中偏低（软鞭 `atk` 低于刀剑杖） | 持械 `/6` 衰减，主打游斗低耗 | 单鞭内伤较轻，但凭**战中缴械**废掉持械 Boss 攻防立转胜势 | 偏弱（`+8~+10`，软兵难硬架重锤，赖高闪避补足） | **远距必中 · 夺兵缴械 · 灵动游斗** |

#### ② 纯文字招式模板文风 5 条铁律（基于 `combat.ts` 拼接源码实证）

核验 [schemas.ts#L22-L28](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L22-L28) 与 [combat.ts#L397-L429](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L397-L429)，引擎仅允许 `{attacker}`、`{target}`、`{part}`、`{weapon}`、`{move}` 五个占位符，并在同一节拍内将 `openingProse` 与结果句**零分隔符直接拼接**：
- **未命中时**：`${openingProse}${missProse}`
- **命中时**：`${openingProse}${formattedDamageProse}（${damageWord}）！`

为杜绝文字 MUD 常见的“先写刺穿胸膛、后写毫发无伤闪开”“鞭子打出刀气”“标点粘连”三大出戏顽疾，确立 **5 条可静态 Lint 的招式写作规范**：

1. **「出招蓄势」与「受创结果」严格分离（铁律第 1 条）**：  
   `attack_prose` 与 `cast_prose` **只能描写发招者的身法、劲力、招式名与攻向何处（蓄势与取位）**，**严禁预判命中或描写敌方流血/倒飞**！受创结果全权交由 `realms.yaml` 的 8 档 `damage_words` 按真实伤害值动态续写。
   - **［错误反例］**：`"{attacker}一剑刺入{target}{part}，鲜血飞溅！"`（一旦被闪避，战报会印出：`你一剑刺入恶徒胸口，鲜血飞溅！恶徒足尖轻点，堪堪避开了这一击。`——前后逻辑自相矛盾！）
   - **［标准正例］**：`"{attacker}手腕疾抖，{weapon}挽出三朵寒梅，一式「疏影横斜」直点{target}{part}！"`
     - 接闪避：`……直点疤面恶徒胸口！疤面恶徒拧腰错步，衣袂翻飞间已滑出半丈，令你攻势尽数落空。`
     - 接轻伤（15点）：`……直点疤面恶徒胸口！锋尖在疤面恶徒胸口挑出一点血星（刺痕）！`
     - 接重创（180点）：`……直点疤面恶徒胸口！一点寒星洞穿疤面恶徒胸口，劲透前胸后背（贯脉）！`
2. **空手禁写 `{weapon}`，兵刃必嵌 `{weapon}`（铁律第 2 条）**：  
   核验 [combat.ts#L473](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L473) 与 [L868](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L868)，未持械时 `{weapon}` 固定回退为 `"双掌"`（玩家）或 `"双拳"`（NPC）。若指爪/擒拿/腿法写 `{weapon}` 会出现“挥动双掌扣向咽喉”的违和感。因此：
   - `slot_category: 'unarmed'` **严禁出现 `{weapon}`**，直接写指、掌、拳、爪意象；
   - `slot_category: 'weapon'` **必须嵌入 `{weapon}`**，使玩家换上【秋水青锋剑】或自铸【无双·斩云刀】时，战报每一合都跃动专属神兵之名。
3. **鞭法绑定 `generic` 伤型词库，禁绑 `slash/pierce`（铁律第 3 条）**：  
   核验 [realms.yaml#L95-L123](file:///D:/projects/wuxia-mud/content/core/realms.yaml#L95-L123)，`slash` 词库含“刀气纵横/利刃重斩”，`pierce` 含“剑尖轻擦/剑气如长虹”，唯独 `generic`（“白印 → 发麻 → 挫伤 → 重击 → 劲力透入 → 血气翻涌 → 筋骨咔嚓 → 雷霆崩落”）完美契合软鞭抽击与隔衣透劲质感。
4. **句尾标点硬闭环（铁律第 4 条）**：  
   `attack_prose`、`cast_prose`、`dodge_prose`、`parry_prose` **末尾字符必须为全角 `。` 或 `！`**（`L1_PROSE_PUNCTUATION` 静态校验），严禁无标点收尾导致与后半句粘连；而 `realms.yaml` `damage_words[].prose` 末尾保持无标点（由引擎统一追加 `（伤词）！`）。
5. **360px 竖屏字数呼吸感约束（铁律第 5 条）**：  
   在 `360×780` 手机屏幕 `21px` 大字号模式下，每行约容纳 `15` 个汉字：
   - 单条 `attack_prose` / `cast_prose` 严格控制在 **`20 ~ 44` 个汉字**（连同伤词结果共 `35 ~ 65` 字，恰好舒展为 `2.5 ~ 4` 行，一眼扫清攻守态势）；
   - 单条门派专属 `dodge_prose` / `parry_prose` 控制在 **`18 ~ 34` 个汉字**（每门轻功与可招架主功各配 `2 ~ 3` 条轮换，彻底告别千篇一律的通用闪招句）。

---

### 1.3 六槽位协同机制与七大纯武侠绝招战术原型库

#### ① 六槽位协同与严格招架匹配规则（承接经典 MUD 精髓，零废槽位）

核验 [stats.ts#L86-L287](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L86-L287)，角色武学准备面板由 `unarmed / weapon / dodge / force / parry / magic` 六槽构成（纯武侠模式下前端按 `hasMagicSystem === false` 自动隐藏 `magic` 槽，呈现清爽的**五维武学准备架势**）：

1. **主攻自动切换（持械走 `weapon`，空手/被缴械走 `unarmed`）**：  
   玩家在 `unarmed` 槽常备一门本派拳掌/擒拿（如凌雪剑派配《朔风擒拿手》、花间阁配《折梅纤手》），平时持剑/持鞭施展兵刃武学；一旦遭遇对手缴械或主动在战中切换战术（`COMBAT_SWITCH_SKILL` 免费动作 `·免`），无需手忙脚乱即可无缝回落到高阶拳掌迎敌。
2. **招架槽的「专精同功 vs 通用守御」双轨博弈**：  
   - 当门派外功设 `parry_requires_matching_attack: true`（绝大多数刀剑拳杖主功）时，**唯有 `parry` 槽所配武学与当前实际生效的攻击武学 ID 完全一致（且兵器匹配）**，方可享受 `basic_parry/2 + specialLv` 全额招架有效等级与 `kf_pp` 加成；若失配（如持剑却拿空手拳法招架，或被敌方「长袖拂兵」临时缴械），招架立即退化为 `basic_parry/2`！
   - 为丰富中后期构筑，允许极少数纯守御专精武学（如玄真观《两仪柔拳》借力卸力，或未来铁衣门护体功）设 `parry_requires_matching_attack: false`（仅限空手或通用），形成鲜明的门派防御特色。
3. **三槽主动绝招协同（`[attackSlot, dodge, force]`）**：  
   战中绝招栏同时汇集当前生效攻击武学、已配轻功、已配内功三者已解锁的 `martial` 绝招（最多 3~4 键，紧凑排入单屏战令卡组），实现**「内功开护体/激昂 → 轻功开残影 → 主功打多段连招/点穴破甲」**的纯正武侠回合节拍。

#### ② 七大纯武侠绝招战术原型库与 `SkillActiveMoveDef` 最小映射

坚持**奥卡姆剃刀**：**绝不建造图灵完备脚本或嵌套触发器 Buff 引擎**！全部 7 类纯武侠战术原型仅通过为 `SkillActiveMoveDef` 增加 **6 个扁平可选声明式字段** + `ActiveCombatState` 中 **1 个单层定长数组 `activeStatuses[]`** 即可 100% 表达，且彻底根治原版 3 处属性撤销错乱 Bug（`01` §6.4 Bug #3/#4/#5）：

| # | 纯武侠战术原型 | 代表绝招（门派/出处） | 战术博弈价值 | `SkillActiveMoveDef` 映射字段与参数配置 |
|---:|---|---|---|---|
| **1** | **多段连击**<br/>*Multi-Hit Flurry* | 「回风叠刀」(2连)<br/>「云水连环剑」「八方连斩」「沧溟三叠刀」(3连)<br/>「寒梅点星」(5连→悟碑6连「六瓣落梅」) | 克制低闪避高血量目标；连击逐段独立检定闪/招，配合武器 `atk` 叠加多段伤害，重连招附 `self_stun_rounds: 1` 制造破绽博弈 | `hits: 2..6`（放宽现行 `max(5)` 至 `6`）<br/>可选 `bonus_hits_when: { condition: { type: 'flag', key: 'flag_p2_hanmei_sixth_petal' }, extra_hits: 1, override_name: '寒梅点星·六瓣落梅' }` |
| **2** | **内劲透脉 / 重锤破甲**<br/>*Trauma & Armor Pierce* | 「柔劲暗涌」(两仪柔拳)<br/>「铁岳千钧」(疾风铁杖法) | 专门攻坚高 `pdef` 铁甲首领：无视 `50%~60%` 护甲判定线并强制 `100%` 触发内伤（削减敌 `maxhp`，令敌无法靠吸气赖场；切磋 `spar` 下仍守 `AUD-12` 零内伤） | `ignore_pdef_pct: 0.5 ~ 0.6`<br/>`internal_injury_mode: 'guaranteed'`<br/>`damage_multiplier: 1.45 ~ 1.85` |
| **3** | **点穴封脉 / 擒拿摔投**<br/>*Acupoint & Grapple Stun* | 「圆转牵丝」(两仪柔拳)<br/>「踏雪反擒」(朔风擒拿手)<br/>「破军震岳」(破军刚拳) | 命中后封住敌穴道或摔投受制 `1~2` 合，敌跳过出招且定身期间 `dp` 与 `pp` 均除以 `stun_defense_divisor (3)`，为下一合蓄力重招铺路 | **现行已 100% 支持**：<br/>`target_stun_rounds: 1 ~ 2`<br/>`hit_bonus: +15 ~ +25`，`cooldown_rounds: 4 ~ 5` |
| **4** | **护体 / 蓄劲 / 轻身 / 残影姿态**<br/>*Posture & Phantom Aura* | 「凝掌成锋」(不耗合蓄劲)<br/>「玉霜护体」(寒劲 `+pdef <= 35`)<br/>「霓裳轻身」(身法 `+eva`)<br/>「赤炎激昂」(`+str/+hit`)<br/>「迷烟障目」(降敌 `hit`)<br/>「踏影留痕」(最高 `30%` 残影免伤) | 非出招打击类内轻功架势（`hits: 0`），直接输出 `posture` 节拍战报并挂载固定回合属性增减或第 3 重残影闪避判定（护体 `+pdef` 硬封顶 `max_delta <= 35`，防重甲叠盾触发 `0%` 内伤膀胱局） | `hits: 0`, `consumes_turn: true/false`<br/>`status_effects: [{ target: 'self'|'enemy', stat?: 'pdef'|'eva'|'hit'|'str'|'atk'|'agi', special?: 'phantom_dodge', base: 8, per_eff_lv_divisor: 12, max_delta: 35, duration_rounds: 3..4 }]` |
| **5** | **化劲震散敌内力**<br/>*Qi Disruption / FP Drain* | 「化气卸锋」(两仪归元功 / 两仪柔拳) | 道家以柔化刚绝技：削减敌方当前内力 `enemyFp`（不吸为己用，区别于邪功）；当敌 `fp` 见底时，敌方彻底丧失 `fp_plus` 加力伤害、绝招与战内吸气能力 | `fp_drain: { base: 60, per_eff_lv_divisor: 2 }`（单次震散 `60 ~ 240` 点敌内力，冷却 `3` 合） |
| **6** | **战中临时缴械（零毁兵）**<br/>*Temporary In-Combat Disarm* | 「长袖拂兵」(流霞长鞭) | 仅对当前持械目标生效：命中后 `75%` 概率夺落敌兵刃 `3` 合——期间敌 `hasWeapon=false`、失去武器 `atk/hit` 且兵刃招架退化为 `basic_parry/2`；到期或战后自动归还，**永不触碰行囊与装备栏，100% 杜绝销毁神兵悲剧** | `status_effects: [{ target: 'enemy', special: 'disarmed', base: 1, max_delta: 1, duration_rounds: 3, chance_pct: 75 }]` |
| **7** | **嗜血险功（燃脉搏命）**<br/>*Bloodthirst High-Risk Art* | 「嗜血劲」(被动知识功)<br/>「血煞燃脉」(赤煞血爪主动险招) | 邪道散人专属刀尖舔血玩法：被动普攻命中回血（封顶 `30%` 防无敌）；主动技先自损 `8%` 当前气血上限外伤催动血煞，命中打出 `1.85x` 爪伤并吸回 `50%` 伤害气血（若落空则白损气血！） | 被动 `SkillDef.passive_lifesteal: { divisor: 500, max_pct: 0.30 }`<br/>主动 `self_hp_cost_pct: 0.08`, `lifesteal_pct: 0.50` |

> **为什么单层 `activeStatuses[]` 能 100% 根治原版 3 大状态 Bug？**  
> 1. **绝不原地篡改角色/NPC 基础属性**：战中属性仅在 `combat.ts` 结算瞬间按 `baseDerivedStat + sumStatusDelta(c.activeStatuses, side, stat)` 只读叠加；任何异常退战、逃跑、平局、胜负令 `state.activeCombat = null` 时，所有临时增减**天然归零，零残留泄漏**。  
> 2. **施放瞬间一次算死整数 `delta`**：随机或等级折算值在施放时一次性算为确定整数存入 `status.delta`，到期直接移除该条目，永不发生“施加时封顶 20、解除时按未封顶扣减倒贴属性”或“施加与解除各调一次 `rand()` 错位”的经典 Bug。  
> 3. **同源覆盖不叠乘**：同一 `(side, id)` 重复施放仅刷新 `remainingRounds` 与 `delta`，杜绝无限叠盾/叠闪避漏洞；且 `status.label` 直接喂给既有的 `CombatFrameSnapshot.activeStatusLabels`（[combat.ts#L100](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L100)），92px 双行吸顶战况条零改布局即可实时显示 `玉霜护体(3合) · 敌缴械(2合)`。

---

### 1.4 四大主流建角流派构筑路线（零废属性 · 零建角死档证明）

#### ① 四维先天属性（总和 `80`，单项 `10 ~ 30`）的正交职责证明

逐行对照 [formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts) 与 [cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts)，四项属性在「攻击、防守、成长、续航」四个维度形成严格闭环，**没有任何一项是废属性或唯一最优解**：

| 属性 | 后天成长公式（上限 `255`） | 战斗进攻/命中职责 | 战斗防守/生存职责 | 修炼效率与江湖探索职责 |
|---|---|---|---|---|
| **膂力 `str`** | `baseStr + lv(基本拳脚)/10 + equip.str` | 直接决定普攻与绝招 `damage2` 基础伤；抬升「出手轻重」评价档位 | **决定招架三次方修正系数** `100 + (str - 30)/2` | **先天 `baseStr` 决定食水上限** `(baseStr+5)*15`（`30` 膂力食上限 `525` vs `10` 膂力 `225`，闭关续航差 `2.3` 倍）；隐藏权衡：`baseFac = rand(20)+30-baseStr`（极高膂力者先天容貌偏粗犷） |
| **敏捷 `agi`** | `baseAgi + lv(基本轻功)/10 + equip.agi` | **决定攻击命中三次方修正系数** `100 + (agi - 30)/2`（快剑连招命脉） | **直接决定战中逃跑成功率** `rand(agi + 20 + 10*fails) >= enemy.agi` | 凌雪剑派、玄影门、花间阁流派亲和与前中期越级探图保命核心 |
| **根骨 `bon`** | `baseBon + lv(基本内功)/10 + equip.bon` | 加速打坐破境以快速拉高 `maxfp` 与 `fpPlus` 加力上限 | **先天 `baseBon` 独占年龄内力复利** `(min(age,60)-14)*baseBon` 及《赤莲侠义录》满血乘数；决定日常心跳自然回血速度 | **决定打坐单步聚气速度** `max(5, forceEffLv/2 + bon/2)`，根骨高者内力冲关耗时立减 `30%~45%` |
| **悟性 `int`** | `baseInt + lv(读书识字)/10 + equip.int` | 加速全武学等级突破，更快解锁高阶绝招与压制三次方 `effLv` | **决定轻功闪避三次方修正系数** `100 + (int - 30)/2`（料敌机先） | **决定请教与练功潜能转化率**：`int=30` 比 `int=14` 升满全套宗师武学**节省约 `45%` 潜能与虚拟修炼时间** |

> **100% 零建角死档铁律证明**：  
> 1. 移除 `sect_tianshi`（原 `baseInt >= 28` 硬锁）与 `sect_wanshou`（原 `baseInt <= 18` 硬锁）后，`naming.yaml` 中 **6 大纯武侠门派 + 逍遥散人全部为 `hard_innate_gate: false`**（`affinity_rules` 仅在创角页给出温和风味推荐，绝不封死拜师入口）。  
> 2. 所有门派二师与掌门的属性门槛（如玄真观掌门 `int >= 26`、凌雪剑派掌门 `bon >= 30`、赤莲教主 `str >= 30`、花间阁主 `face >= 25 || int >= 31`）**一律检查后天派生属性（`derived.xxx`）**！即便玩家建角将某项压到最低 `10`，凭对应基本功修至 `160~200` 级（`+16~+20`）再配 1 件门派佩饰/神兵后缀（`+2~+7`），后天属性亦必能超过 `30`，**全排列组合 `0` 死档**。

#### ② 四大主流建角构筑路线全景表

| 流派构筑名称 | 推荐先天四维<br/>(`膂/敏/悟/根 = 80`) | 首选门派与主修武学组合（6 槽毕业配置） | Pack 1 起步策略（0~2h） | Pack 2 成型策略（2~12h） | Pack 3 终局毕业装备与神兵词条（12~30h） |
|---|---|---|---|---|---|
| **路线 A**<br/>**臂力刚猛爆发流**<br/>*（重刀劈岳 / 铁杖破甲）* | **`28 / 18 / 14 / 20`**<br/>*食水上限高达 `495/480`，极耐挂机练功* | **八卦门**（主攻+招架：`开山劈风刀`，副拳：`定岳八方掌`，轻：`踏罡游步`，内：`镇岳吐纳功`）<br/>*或* **赤莲教**（`疾风铁杖法` + `赤莲护元功` + `赤莲侠义录`） | 义工攒钱买鲜猪肉触发奇遇#3 拿【精钢厚背刀】，书院先读 `30` 级识字补悟性短板，武馆学满基本刀/杖与燕回步 | 拜入北境堡寨·八卦门，打坐冲 `maxfp >= 800` 拜严紫电；战中先开「凝掌成锋」补命中，再接「八方连斩」三刀直接劈残敌方 `maxhp` 上限 | 防具走【金纹细鳞甲 + 赤铜护心镜 + 镇岳铁靴】重甲流（`pdef ~145`）；剑炉铸重刀/重杖，洗**【无双(攻) + 追星(补命中) + 神力(膂力)】** |
| **路线 B**<br/>**敏捷快剑闪避流**<br/>*（六瓣寒梅 / 残影快刀）* | **`16 / 28 / 18 / 18`**<br/>*高命中修正、高先手逃生，出招行云流水* | **凌雪剑派**（主攻+招架：`寒梅剑法`，副手：`朔风擒拿手`，轻：`惊鸿掠雪步`，内：`寒玉心经`）<br/>*或* **玄影门**（`断潮快刀` + `幻影迷踪步`） / **花间阁**（`流霞长鞭`） | 武馆领新手剑学《清风剑法》，集市买钓竿鱼篓在南郊钓 15 尾青鲤换中期神剑【秋水青锋剑】（Pack 1 即战力起飞！） | 直拜寒玉山寨·凌雪剑派，官道用桂花米糕换高闪甲【青烟轻罗衫】；`150` 级探雪崖剑碑取【寒梅玉简】补全 6 连刺「六瓣落梅」 | 防具走【流云霓裳衣 + 寒蚕冰丝甲 + 踏云锦靴】高闪轻装（`eva +39`）；剑炉铸长剑/长鞭，洗**【惊鸿/无双 + 流风(闪避)或寒毒 + 疾影(敏捷)】** |
| **路线 C**<br/>**根骨厚血内功流**<br/>*（道家太极柔劲 / 化气定身）* | **`18 / 16 / 20 / 26`**<br/>*年龄内力复利拉满，打坐与内伤抗性全流派第一* | **玄真观**（主攻+招架：`两仪柔拳` 或 `两仪玄剑`，轻：`踏云借风步`，内：`两仪归元功`） | 武馆优先修满《基本内功》与《归元吐纳功》，早早把 `maxfp` 打坐到 `300+`，凭高血量与战外低耗疗伤零药费横扫前期悬赏 | 拜入云台山·玄真观，冲 `maxfp >= 1200` 拜玄微真人；对阵强敌先用「化气卸锋」抽空对手内力，再用「圆转牵丝」定身接「柔劲暗涌」隔甲震伤内腑 | 防具走均衡护脉装【玄铁锁子衫 + 凝神寒玉佩 + 玄羽避尘氅】；空手满加力直轰，或剑炉铸玄剑洗**【无双 + 归元(回内续航) + 铁骨(根骨)】** |
| **路线 D**<br/>**悟性博学散人流**<br/>*（奇书百通 / 正邪双途）* | **`16 / 18 / 28 / 18`**<br/>*潜能利用率碾压全场，体验完整解谜收集浪漫* | **逍遥散人**（不拜六派！主攻+招架：《破军刚拳》或《惊澜断潮刀》，轻：《流风回雪步》，内：《太和养元功》；邪线兼修《赤煞残经》） | 东街糖葫芦换【旧老花镜】（留着勿急交或备好线索！注：奇遇#1 换老花镜交孙伯后，书院/幽谷按 `flag_p1_had_glasses` 或当铺复购老花镜保底不卡死），书院速冲《读书识字》至 `60+` 级 | 刷堡外叛徒拿《泛黄身法残卷》先读出《流风回雪步》，再换或选修《破军拳谱》；`exp >= 20万` 找客栈楚寒江将全基本功拉至 `250` 级 | 栖霞峰换《养元吐纳录》、东海换《断潮刀诀》；剑炉自铸趁手神兵洗**【无双 + 追星/归元 + 明心(悟性)】**，解锁终局「博古通玄」专属评语 |

> **防奇遇道具互斥软锁细节（散人老花镜护栏）**：  
> 08 蓝图中【旧老花镜】既可交给老裁缝孙伯换【细织青绸劲装】（奇遇#2），又是云台山幽谷细辨《赤煞残经》石壁微刻的工具。为防止玩家在 Pack 1 交掉老花镜后在 Pack 2 痛失邪派残经，规定集市钱掌柜杂货行在玩家完成奇遇#2（`flag_p1_tailor_glasses_done == true`）后上架可购买的平替品【铜框老花镜】（`item_acc_brass_glasses`, `price: 150, equip_slot: accessory, int: +1`），两副眼镜在幽谷石壁 `any` 条件中同效放行，**100% 消除跨期道具消耗死锁**！

---

## 二、物品全谱系与经济闭环设计

### 2.1 全 8 槽位装备数值阶梯与 `formulas.ts` 权重校准

#### ① 装备数值预算总表（初 / 中 / 后三期防膨胀锚点 · 含 `formulas.ts` 余内项精确复算）

基于 §0 第 1、2 条数学推导，完整计入 `formulas.ts#L177` 的余内伤害项 `floor(min(remainingFp, 3000) / 20)`（中后期高内力 Boss 自带 `+55 ~ +150` 劲力底数），将角色从 Pack 1 到 Pack 3 的全套 8 槽毕业面板与分期防破防内伤比锁定在以下实算区间（叠加战中姿态 Buff 后均远低于 `MAX_STAT = 255` 截断线）：

| 成长阶段 | 典型境界与角色 `fullHp` | 敌方实算普攻均伤 `E[hpDamage]`（含余内与加力） | 武器 `atk` 区间（静态 → 神兵） | 全套 7 防具总 `pdef` 目标 | 分期防破防比 $\rho_{\text{pdef}}$ 与单发期望内伤占比 | 全套总 `hit` / 总 `eva` 上限 |
|---|---|---|---|---|---|---|
| **初期（Pack 1 · 安平镇）** | 初学乍练 → 初出茅庐（`HP 100~220`） | 基准持械教习/悍匪 `35 ~ 45`<br/>*(无内力杂匪 `23`)* | `10 ~ 28`（奇遇秋水剑 `38`） | `5`（裸布衣）→ **`24 ~ 32`** | 基准持械 $\rho \in [0.55, 0.92]$<br/>单发期望内伤 `2~6`（`< 4% fullHp`） | `hit: +2~+8` / `eva: +2~+7` |
| **中期（Pack 2 · 三派与官道）** | 登堂入室 → 心领神会（`HP 350~650`） | `115 ~ 155`（门派二师 `1200` 内力，均伤 `137`） | `36 ~ 54` | **`58 ~ 84`**（轻装 `58` / 重装 `84`） | 重装 $\rho \in [0.55, 0.75]$ / 轻装 `[0.38, 0.52]`<br/>单发期望内伤 `21~45`（`4%~9% fullHp`） | `hit: +8~+18` / `eva: +10~+20` |
| **后期（Pack 3 · 六寨与终局）** | 登峰造极 → 返璞归真（`HP 1100~1800`） | 持械宗师/首领 `220 ~ 315`（峰值 `290~408`）<br/>空手首领 `340 ~ 400`（`25%` 内伤率） | 静态珍品 `66 ~ 84`<br/>自铸神兵 **`55 ~ 145`** | **`120 ~ 152`**（轻灵 `120` / 重装 `152`，叠护体封顶 `187`） | 重装 $\rho \in [0.48, 0.72]$ / 轻灵 `[0.36, 0.55]`<br/>单发期望内伤 `31~111`（**`2.5%~9.5% <= 18% fullHp`**） | `hit: +16~+32` / `eva: +6~+44` |

#### ② 八大装备槽位（`EquipmentSlot`）初 → 中 → 后期全谱系阶梯表

##### A. 第 1 槽：主手兵刃槽 `weapon`（严格区分 `sword / blade / staff / whip` 四系手感）

| 兵刃类型 | 阶段 | `item_id` | 名称（`<=10`字） | `equip_stats`（`atk / hit / eva / 四维`） | `price`（银两） | 获取途径 |
|---|---|---|---|---|---|---|
| **剑 `sword`**<br/>*（伤型 `pierce`）* | 初期 | `item_long_sword` | 青钢长剑 *(既有)* | `atk: +12, hit: +4` | `120` | 安平武馆周教头赠予 / 铁铺陆大锤售 |
| 〃 | 初→中奇遇 | `item_weapon_qiushui_sword` | 秋水青锋剑 | `atk: +38, hit: +9, agi: +1` | `1,600` | **奇遇#4**：南郊柳塘 15 尾青鲤换江散人古剑 |
| 〃 | 中期门派 | `item_weapon_hanmei_sword` | 寒玉细剑 | `atk: +46, hit: +12, agi: +2` | `2,800` | Pack 2 寒玉山寨军械 / 叛门剑客掉落 |
| 〃 | 后期珍品 | `item_weapon_liangyi_sword` | 两仪清微剑 | `atk: +72, hit: +16, int: +3, bon: +2` | `12,000` | Pack 3 六岭匪寨首领掉落 / 宗师重托赠礼 |
| **刀 `blade`**<br/>*（伤型 `slash`）* | 初期 | `item_weapon_iron_blade` | 百炼雁翎刀 | `atk: +15, hit: +2` | `140` | 安平铁铺陆大锤售 |
| 〃 | 初期奇遇 | `item_weapon_thick_cleaver` | 精钢厚背刀 | `atk: +24, hit: +3, str: +1` | `420` | **奇遇#3**：鲜猪肉×1 解悦来客栈柳三娘燃眉之急获赠 |
| 〃 | 中期门派 | `item_weapon_zhenyuan_blade` | 镇远劈山刀 | `atk: +52, hit: +4, str: +2` | `3,000` | Pack 2 北境堡寨演武堂 / 强敌掉落 |
| 〃 | 后期珍品 | `item_weapon_duanchao_blade` | 沧溟斩浪刀 | `atk: +78, hit: +10, agi: +2, str: +2` | `12,500` | Pack 3 东海试炼 / 六岭匪寨掉落 |
| **杖 `staff`**<br/>*（伤型 `blunt`）* | 初期 | `item_weapon_ash_staff` | 齐眉熟铜棍 | `atk: +17, hit: -1, pdef: +2` | `130` | 安平铁铺陆大锤售 |
| 〃 | 中期 | `item_weapon_panlong_staff` | 盘铁浑元杖 | `atk: +54, hit: -2, pdef: +5, str: +2` | `3,200` | Pack 2/3 官道恶霸掉落 / 赤莲教军械 |
| 〃 | 后期珍品 | `item_weapon_chilian_staff` | 赤莲降魔重杖 | `atk: +84, hit: -2, pdef: +8, str: +4` | `13,000` | Pack 3 五指山试炼 / 六岭匪寨铁棘坡掉落 |
| **鞭 `whip`**<br/>*（伤型 `generic`）* | 初期 | `item_weapon_leather_whip` | 乌梢九节鞭 | `atk: +10, hit: +7, eva: +1` | `125` | 安平铁铺陆大锤售 |
| 〃 | 中期 | `item_weapon_silver_whip` | 银丝软骨鞭 | `atk: +36, hit: +14, eva: +3, agi: +1` | `2,600` | Pack 2/3 悬赏恶人掉落 / 栖霞山径 |
| 〃 | 后期奇遇 | `item_weapon_liuxia_whip` | 流霞长鞭 | `atk: +66, hit: +20, eva: +5, agi: +3` | `12,000` | **奇遇#10**：携【紫竹玉笛】赠栖霞峰晚晴获赠 |
| **四系通用终极** | **后期自铸** | `custom_weapon_player` | **自铸命名神兵** | `atk: +55~+145` + 中缀 + 五维后缀 | 不可售 | **Pack 3 剑炉山谷**：四兵试炼初铸与重铸（详 §2.3） |

##### B. 第 2 ~ 8 槽：防具、佩饰与钓具七槽全梯度表（含「重甲铁壁 vs 轻衫高闪」路线分化）

| 槽位 `equip_slot` | 阶段 | `item_id` | 名称 | `equip_stats` 精确数值 | `price` | 获取途径与构筑定位 |
|---|---|---|---|---|---|---|
| **主衣甲 `clothes`** | 初期出生 | `item_coarse_cloth` | 粗布衣 *(既有)* | `pdef: +5` | `20` | 新手出生自带穿戴 |
| 〃 | 初期商店 | `item_armor_linen_garb` | 靛青短打劲装 | `pdef: +10, eva: +1` | `110` | 安平集市老裁缝·孙伯售 |
| 〃 | 初期奇遇 | `item_armor_cyan_silk` | 细织青绸劲装 | `pdef: +16, eva: +3, agi: +1` | `450` | **奇遇#2**：【旧老花镜】赠老裁缝孙伯获赠（Pack 1 毕业衣） |
| 〃 | 中期轻衫 | `item_armor_qingyan_robe` | 青烟轻罗衫 | `pdef: +24, eva: +9, agi: +2` | `2,200` | **奇遇#5**：安平桂花米糕×10 赠中原官道沈少游换取（高闪流核心） |
| 〃 | 中期重甲 | `item_armor_chain_shirt` | 玄铁锁子衫 | `pdef: +38, eva: -2, bon: +2` | `2,600` | Pack 2 北境堡寨 / 动态悬赏掉落（刚猛厚血核心） |
| 〃 | 后期重甲 | `item_armor_gold_scale` | 金纹细鳞甲 | `pdef: +55, eva: -4, str: +2, bon: +3` | `15,000` | **奇遇#10**：【东海九转培元丹】换安平隐退老商·钱万通珍藏 |
| 〃 | 后期轻衣 | `item_armor_liuyun_raiment` | 流云霓裳羽衣 | `pdef: +36, eva: +14, agi: +3, face: +2` | `14,500` | Pack 3 栖霞峰试炼 / 六岭匪寨霜狼坞掉落 |
| **内衬 `vest`** | 初期 | `item_vest_cured_leather` | 熟皮护胸背心 | `pdef: +6` | `95` | 安平铁铺陆大锤售 |
| 〃 | 中期 | `item_vest_cotton_armor` | 绵里嵌铁背心 | `pdef: +16, bon: +1` | `1,400` | Pack 2 门派商店 / 悬赏掉落 |
| 〃 | 后期重衬 | `item_vest_bronze_mirror` | 赤铜护心宝镜 | `pdef: +28, eva: -1, bon: +2` | `7,500` | Pack 3 六岭匪寨赤岩堡掉落 |
| 〃 | 后期软甲 | `item_vest_frost_silk` | 寒蚕冰丝内甲 | `pdef: +22, eva: +4, int: +2` | `8,200` | Pack 3 雪岭秘藏 / 六岭匪寨断魂涧掉落 |
| **佩饰 `accessory`** | 初期奇遇 | `item_acc_old_glasses` | 旧老花镜 | `hit: +2, int: +1` | `80` | **奇遇#1**：糖葫芦×2 换东街顽童阿宝（兼幽谷辨石壁信物；交孙伯后钱掌柜上架 `150` 两【铜框老花镜】） |
| 〃 | 中期 | `item_acc_jade_pendant` | 青玉平安扣 | `pdef: +4, bon: +2, int: +1` | `1,500` | Pack 2 云台山 / 乡里委托高阶赏赐 |
| 〃 | 后期内家 | `item_acc_hanyu_amulet` | 凝神寒玉佩 | `pdef: +6, eva: +3, int: +4, bon: +3` | `9,000` | Pack 3 宗师试炼 / 六岭匪寨掉落（助推高悟高根门槛） |
| 〃 | 后期外家 | `item_acc_pojun_tally` | 破军虎纹佩 | `atk: +6, hit: +6, str: +4` | `9,000` | Pack 3 六岭匪寨黑风总舵掉落（空手流稀有补 `atk` 神饰！） |
| **鞋靴 `shoes`** | 初期 | `item_shoes_hemp_sandals` | 麻筋快步鞋 | `pdef: +2, eva: +2` | `65` | 安平集市老裁缝·孙伯售 |
| 〃 | 中期 | `item_shoes_deerskin_boots` | 鹿皮踏风靴 | `pdef: +8, eva: +5, agi: +1` | `1,300` | Pack 2 门派行商 / 悬赏掉落 |
| 〃 | 后期轻靴 | `item_shoes_tayun_boots` | 踏云锦靴 | `pdef: +13, eva: +9, agi: +3` | `6,800` | Pack 3 六岭匪寨寒鸦岭掉落 |
| 〃 | 后期重靴 | `item_shoes_zhenyue_boots` | 镇岳包铁战靴 | `pdef: +20, hit: +2, eva: -1, str: +2` | `6,800` | Pack 3 六岭匪寨铁棘坡掉落 |
| **束腰 `belt`** | 初期 | `item_belt_coarse_sash` | 粗麻束腰带 | `pdef: +3, hit: +1` | `60` | 安平集市老裁缝·孙伯售 |
| 〃 | 中期 | `item_belt_studded_girdle` | 嵌铜牛皮带 | `pdef: +9, hit: +2, str: +1` | `1,200` | Pack 2 铁匠行商 / 叛徒掉落 |
| 〃 | 后期 | `item_belt_rhino_girdle` | 盘纹犀皮腰带 | `pdef: +18, hit: +4, bon: +2` | `6,200` | Pack 3 高轮次悬赏 / 匪寨掉落 |
| **披风 `cloak`** | 初期 | `item_cloak_oilcloth_cape` | 防风油布斗篷 | `pdef: +4, eva: +1` | `85` | 安平集市老裁缝·孙伯售 |
| 〃 | 中期 | `item_cloak_wolf_mantle` | 苍狼毛领披风 | `pdef: +11, eva: +2, bon: +1` | `1,450` | Pack 2 塞外雪岭 / 悬赏掉落 |
| 〃 | 后期 | `item_cloak_xuanyu_cloak` | 玄羽避尘大氅 | `pdef: +22, eva: +5, agi: +1` | `7,200` | Pack 3 六岭匪寨总舵掉落 |
| **钓具 `rod`**<br/>*（独立第8槽，垂钓不卸兵刃）* | 初期 | `item_rod_bamboo` | 青竹钓竿 | `hit: +1` | `50` | 安平集市钱掌柜杂货铺售（南郊垂钓必备） |
| 〃 | 中期 | `item_rod_black_silk` | 韧竹乌丝竿 | `hit: +2, eva: +2` | `900` | Pack 2 南郊江散人进阶赠礼（提升垂钓上钩权重） |
| 〃 | 后期 | `item_rod_frost_jade` | 寒玉钓叟竿 | `pdef: +3, hit: +3, eva: +4, bon: +2` | `4,500` | Pack 3 东海渡口奇遇（令第 8 槽在终局亦有实战属性贡献） |

> **毕业套装求一验算**：  
> - **后期重装套**（金纹细鳞甲 `55` + 赤铜护心镜 `28` + 凝神玉佩 `6` + 镇岳战靴 `20` + 犀皮腰带 `18` + 玄羽大氅 `22` + 寒玉钓竿 `3`）= **`pdef 152`**, `eva +6`（叠加封顶 `+35` 的「玉霜护体」后 `pdef = 187 < 255`，既低于 `MAX_STAT` 截断线，又恒低于后期首领峰值伤 `205~408`，配合首领破甲绝招 100% 杜绝零内伤膀胱局！）；  
> - **后期轻灵套**（流云霓裳衣 `36/eva14` + 寒蚕冰丝内甲 `22/eva4` + 寒玉佩 `6/eva3` + 踏云锦靴 `13/eva9` + 犀皮带 `18` + 玄羽氅 `22/eva5` + 寒玉竿 `3/eva4`）= **`pdef 120`**, **`eva +39`**（若持流霞长鞭 `+5` 则 `eva +44`；既闪避如鬼魅，被擦中时 `120 pdef` 亦能挡下绝大部分轻击内伤）。

---

### 2.2 消耗品梯度、秘籍残卷、关键信物与生活道具全表

#### ① 饮食与丹药消耗品梯度（严格兼容 `AUD-14` `checkItemUseEffectiveness` 防误服保护）

| 子类 | `item_id` | 名称 | 战内 / 战外 | `price` | 精确 `use_effects` 效果定义 | 产出与体验定位 |
|---|---|---|---|---|---|---|
| **干粮 `food`** | `item_steamed_bun` | 热肉包 *(既有)* | 否 / 是 | `10` | `add_stat: food +60` | 悦来客栈柳三娘售；**兼奇遇#9 ×10 换《断潮刀诀》** |
| 〃 | `item_food_candied_haw` | 冰糖葫芦 | 否 / 是 | `15` | `add_stat: food +40` | 悦来客栈柳三娘售；**兼奇遇#1 ×2 换【旧老花镜】** |
| 〃 | `item_food_osmanthus_cake` | 桂花米糕 | 否 / 是 | `18` | `add_stat: food +90` | 悦来客栈柳三娘售；**兼奇遇#5 ×10 换【青烟轻罗衫】** |
| 〃 | `item_food_spiced_beef` | 行军酱牛肉 | 否 / 是 | `45` | `add_stat: food +240` | 客栈/官道茶亭售；中后期高膂力角色长时练功省格干粮 |
| **茶酒 `drink`** | `item_clear_water` | 竹筒清水 *(既有)* | 否 / 是 | `8` | `add_stat: water +60` | 客栈售（安平西街【老水井】始终提供免费饮满） |
| 〃 | `item_drink_yuntai_tea` | 云台清露茶 | 否 / 是 | `25` | `add_stat: water +180` | 客栈/云台山前庭售；中后期高密解渴茶饮 |
| 〃 | `item_drink_nuerhong_wine` | 陈年女儿红 | 否 / 是 | `120` | `add_stat: water +80` + `advance_time: { duration_sec: 900, consume_survival: false, advance_age: true }` | 客栈售 / 青瓦小院酒坛首尝；饮后快进 **3 时辰（900s）** 推进运石与悬赏冷却，绝不白嫖气血 |
| **伤药 `medicine`** | `item_med_zhixue_powder` | 草药止血散 | **是 / 是** | `25` | `add_stat: hp +50` | 回春药铺阎九针售；初期廉价纯外伤散（无内伤时不浪费 80 两金创药） |
| 〃 | `item_jinchuang_yao` | 金创药 *(既有)* | **是 / 是** | `80` | `heal_pct: maxhp +0.25`, `heal_pct: hp +0.25` | 回春药铺售 / 恶徒掉落；前中期主力内外兼治灵药 |
| 〃 | `item_med_shengji_paste` | 生肌玉露膏 | **是 / 是** | `240` | `heal_pct: maxhp +0.50`, `heal_pct: hp +0.50` | 回春药铺售；中后期激战一口气拉回半条内伤上限 |
| 〃 | `item_med_huiyang_pill` | 回阳玉髓丹 | **是 / 是** | `1,200` | `heal_pct: maxhp +1.0`, `heal_pct: hp +1.0`, `add_stat: fp +500` | **非商店量产**（仅高轮次悬赏/六岭匪寨/隐藏木箱产出），终局 Boss 战救命底牌 |
| 〃 | `item_med_peiyuan_pill` | 东海九转培元丹 | 否 / 是 | `3,000` | `add_stat: maxfp +80` | 东海奇珍掉落；**经典抉择**：自服永久 `+80` 内力上限，或交钱万通换顶级重甲【金纹细鳞甲】 |
| **状态丹药** | `item_med_jiedu_pill` | 清心解毒丹 | **是 / 是** | `90` | `clear_combat_status: 'poison'`, `add_stat: hp +35` | 回春药铺售；解除寒毒/流血持续损血（`AUD-14` 适配：战中处于 `'poison'` 态时即便满血亦放行解毒，无毒满血则拦截防浪费） |
| 〃 | `item_med_xingjiu_pill` | 葛花醒酒丸 | 否 / 是 | `40` | `set_flag: { key: flag_p1_tipsy, value: false }`, `add_stat: water +30` | 回春药铺售；醒酒定神，配合饮酒时辰事件 |

#### ② 秘籍（`manual`）、关键信物（`key_item`）与生活奇遇道具（`misc`）存储隔离规范

- **5 部散人秘籍（`type: 'manual'`）**：如 §1.1 ④ 所列。基于 §0 第 6 条实码核验，**统一配置 `key_item: false, stackable: false, droppable: false, sellable: false, burnable: false`**——常驻行囊展示 `[研读]` 动作，既支持奇遇#6 `remove_item` 正常回收交换，又杜绝误卖误丢；若掉落瞬间 20 格行囊已满，由引擎原生 `overflowStash` 暂存箱兜底保护。
- **14 件关键信物（`type: 'key_item', key_item: true, dedup_key: '<slug>'`）**：直接进入 `state.keyCollectibles` 独立信物匣，**`0` 占用 20 格行囊**，包括：
  1. **门派与奇遇信物（2 件）**：`key_wuguan_badge`（武馆木牌，既有）、`key_p2_hanmei_jade_slip`（寒梅玉简，雪崖悟剑信物）；
  2. **六岭匪寨递进密图（6 件）**：`key_p3_map_hanya`（寒鸦岭密图）→ `key_p3_map_chiyan`（赤岩堡密图）→ `key_p3_map_duanhun`（断魂涧密图）→ `key_p3_map_tieji`（铁棘坡密图）→ `key_p3_map_shuanglang`（霜狼坞密图）→ `key_p3_map_heifeng`（黑风总舵密图）；
  3. **归墟终局六块玄岳古碑（6 件，六派掌门切磋胜出或完成门派重托奉上，零强迫杀戮）**：`key_p3_stele_xuanzhen`（两仪玄岳碑）、`key_p3_stele_bagua`（镇远玄岳碑）、`key_p3_stele_lingxue`（寒梅玄岳碑）、`key_p3_stele_huajian`（栖霞玄岳碑）、`key_p3_stele_chilian`（赤莲玄岳碑）、`key_p3_stele_xuanying`（沧溟玄岳碑）。
- **6 件市井生活与奇遇流转道具（`type: 'misc'`）**：
  - `item_misc_fish_basket`（青竹鱼篓，`price: 30, stackable: false`，集市钱掌柜售，配钓竿方可在南郊垂钓）；
  - `item_misc_green_carp`（青鲤，`price: 15, stackable: true`，南郊垂钓产出，15 尾换【秋水青锋剑】或 7 折当 `10` 两/尾贴补家用）；
  - `item_misc_fresh_pork`（鲜猪肉，`price: 40, stackable: true`，集市钱掌柜售，奇遇#3 换【精钢厚背刀】）；
  - `item_misc_zihao_brush`（紫毫毛笔，`price: 0, droppable: false, sellable: false`，安平书院解诗谜/寻镇纸获赠，奇遇#8 换《养元吐纳录》）；
  - `item_misc_purple_flute`（紫竹玉笛，`price: 0, droppable: false, sellable: false`，栖霞支线获取，奇遇#10 换【流霞长鞭】）；
  - `item_misc_hemp_rope`（结实麻绳，`price: 25, stackable: true`，集市钱掌柜售，**彻底废除原版歪脖树上吊猎奇删档用法**，重构为云台山幽谷与寒梅雪崖下探秘境的安全攀系耗材）。

---

### 2.3 自铸神兵（剑炉山谷）极简词条模型与银两消耗曲线

#### ① 开启流程与 360px 窄屏友好命名规范
1. **前置试炼**：`exp >= 150,000` 后赴中原【剑炉山谷】拜见**铁炉大匠·风百炼**与**剑痴夫人·沈青霜**，依次持谷主临时借予的四般试炼兵刃（刀/剑/杖/鞭）在 `spar` 模式下将沈青霜战至 `50%` 气血以下，证道通晓百兵之理。
2. **即时自定名与紧凑存储（对齐架构篇 §2.3 `WXM1 <= 3000` 护栏）**：  
   - 玩家选定兵刃基底（`sword / blade / staff / whip`）并输入 **`2 ~ 4` 个纯简体汉字**作为神兵本名（如 `斩云刀`、`听雪剑`，构建期与输入端共享 `check-cleanroom` 黑名单与 `isPureFullwidthCodePoint` 校验）；
   - **窄屏防溢出设计**：派生 `ItemDef.name` 仅拼装 **`<两字前缀>·<2~4字本名>`**（如 `龙吟·听雪剑`、`无双·斩云刀`，总长恒为 **`5 ~ 7` 字 `<= 10` 字红线**！），而中缀与后缀以精炼副标 `［追星四 · 神力三］` 注入 `ItemDef.desc` 与 `equipDiff`，在 `360px` 屏幕 `21px` 字号下绝不折行崩版；
   - 存档在 `PlayerState.customWeapon` 中仅保存 `~120 B` 的紧凑参数对象 `CustomWeaponSpec`（见 §3.1），由引擎纯函数 `resolvePlayerItemDef(player, reg, itemId)` 实时派生 `ItemDef`（永设 `droppable: false, sellable: false, burnable: false`），配合 `encodeSaveCode()` 静态传闻文本剥离回填机制，实测 Pack 3 满收集终盘 `WXM1` 稳控于 **`~2,350 ~ 2,917 <= 3,000` 字符**。

#### ② 三段式有限可控词条表（前缀 50 档 × 中缀 4 系 × 后缀 5 系）

所有随机骰子 100% 走 `state.rngState` 确定性生成，且重铸提供**「采纳新铸 / 保留旧铸」对比确认**（零词条叠加残留、零负反馈毁武器）：

1. **前缀 · 锋芒攻力档（10 阶雅号 × 每阶 5 档 = 50 档 `atk`）**：
   - **档位公式**：`prefixTier = clampInt(floor(sqrt(exp / 1500)) + nextInt(0..floor(luck / 25) + 2), 1, 50)`
   - **基底修正**（维持四兵手感分野）：剑 `{ atk: 0, hit: +6 }`、刀 `{ atk: +5, hit: +1 }`、杖 `{ atk: +10, hit: -3, pdef: +6 }`、鞭 `{ atk: -8, hit: +12, eva: +3 }`；
   - **最终攻击力**：`atk = 35 + prefixTier * 2 + baseMod.atk`
     - `15万 exp` 初铸（`tier ≈ 10~13`）：剑 `atk 55~61`、杖 `atk 65~71`（稳压中期门派兵刃 `46~54`）；
     - `50万 exp` 中坚（`tier ≈ 18~23`）：剑 `atk 71~81`、杖 `atk 81~91`（超越静态珍品 `66~84`）；
     - `150万+ exp` 满福缘大宗师（`tier -> 46~50`）：剑 `atk 127~135`、刀 `132~140`、杖 **`137~145`**（既具凌驾群伦的毕业爽感，又距 `255` 留有百点安全余量）。
   - **10 阶两字前缀名**（每 5 档晋升一阶）：`百炼(1-5) → 寒光(6-10) → 青冥(11-15) → 霜华(16-20) → 龙吟(21-25) → 紫电(26-30) → 惊鸿(31-35) → 破军(36-40) → 耀日(41-45) → 无双(46-50)`。
2. **中缀 · 实战战术特性（4 系 × 5 档，重铸 `>= 2` 次必出，档位 `1..5` 受 `luck` 加权）**：
   - **【追星】（精准破闪）**：`equip_stats.hit += [4, 8, 12, 16, 20]`（重杖、重刀流派补命中首选）；
   - **【流风】（轻灵守御）**：`equip_stats.eva += [4, 7, 10, 14, 18]`（快剑、长鞭闪避招架双增益）；
   - **【归元】（吐纳回气）**：`weapon_affix: { kind: 'qi_leech', val: [4, 7, 10, 13, 16] }`（普攻命中回复自身内力 `fp`，支撑高加力连战）；
   - **【寒毒】（透骨蚀血）**：`weapon_affix: { kind: 'bleed_poison', val: [10, 18, 26, 34, 45] }`（命中 `35%` 概率附 `3` 合寒毒，每合末扣敌外伤 `hp`；切磋 `spar` 模式下最低留 `1 hp` 不致死）。
3. **后缀 · 根器五维加成（5 系 × 5 档，重铸 `>= 1` 次必出）**：
   - 档位 `1..5` 对应属性增量 **`+[1, 2, 3, 5, 7]`**：`神力(str)` / `疾影(agi)` / `明心(int)` / `铁骨(bon)` / `风华(face)`。

#### ③ 重铸经验门槛与银两消耗曲线（修复原版无限抬高门槛锁死洗词条的缺陷）

- **初铸（`k = 0`）**：通过四兵试炼后 **免费** 锻造；
- **第 `k` 次重铸（`k >= 1`）**：
  - **经验门槛**：`reqExp(k) = min(150,000 + k * 75,000, 900,000)`（在 `90 万` 经验封顶！原版 `(k+1)*10万` 无封顶导致重铸十余次后门槛飙至数百万无法再洗词条，封顶 `90 万` 后宗师玩家只要赚够银两即可随时追求三五极品词条）；
  - **银两消耗**：`reforgeCost(k) = min(15,000 * k + 5,000 * k * k, 180,000)` 两（第 1 次 `20,000` 两 → 第 2 次 `50,000` 两 → 第 3 次 `90,000` 两 → 第 4 次 `140,000` 两 → 第 5 次及以后恒定 **`180,000` 两/次**）。

---

### 2.4 铜钱/银两产出与回收经济总账（基于 `balance.yaml` 一手积分校准）

#### ① 关键校准：消除《读书识字》百倍束脩断层与低悟性双重惩罚

如 §0 第 5 条所证，现行 `cultivation.ts#L196` 在**每消耗 1 点潜能（Tick）**时扣除 `balance.yaml` 的 `gold_cost`（`5/10/50/150/300/500/1000`），因升级阈值为 `(lv+1)^2`（计入后天悟性随级动态增长 `baseInt + floor(lv/10)`），单升 `179 -> 180` 一级就要请教约 `1,700~2,200` 次、耗银 **`170 万 ~ 220 万两`**（`0 -> 180` 累计在 `luck=20` 下达 **`6,989 万 ~ 1.018 亿两`**，`luck=50` 下亦达 **`6,162 万 ~ 8,514 万两`**），且 `baseInt=14` 玩家比 `baseInt=28` 玩家多交近 `40%~45%` 冤枉学费！

**M1 极简校准方案（`tuition_mode: 'per_level'` + `tuitionPaidLevel` 水位防漏扣）**：  
因 `cultivation.ts#L228` 升级采用 `learned.progress -= threshold` 保留溢出进度（导致 `93%` 新等级起始 `progress > 0`，若按 `progress === 0` 判断会漏收超九成束脩），在 `LearnedSkillState` 增加 Tier 1 可选水位字段 **`tuitionPaidLevel?: number`**（老档缺省按 `learned.progress > 0 ? learned.level + 1 : learned.level` 无损推断）：在 `'per_level'` 模式下每当 `paidUpTo <= learned.level` 时精确收取一次 `getLiteracyTuitionCost(learned.level, reg)` 并置 `learned.tuitionPaidLevel = learned.level + 1`（单 Tick 升级上限锁为 1 级或跨级逐级结清），将 `balance.yaml` `literacy_tuition_tiers` 标定为以下 7 档每级定额学费：

| 等级区间 `currentLevel` | 校准后**每级定额束脩** | 本段级数 | 本段小计银两 | 累计总束脩 | 对应体验里程碑（与五段银两产出严丝合缝） |
|---:|---:|---:|---:|---:|---|
| `0 ~ 19`（升至 20 级） | **`40 两 / 级`** | 20 级 | `800 两` | **`800 两`** | 安平新手做 `3~4` 次王阿婆义工即可轻松启蒙（`+2` 悟性） |
| `20 ~ 39`（升至 40 级） | **`120 两 / 级`** | 20 级 | `2,400 两` | **`3,200 两`** | **Pack 1 读书目标**：占义工总产出约 `25%`，不挤占买剑与奇遇开销 |
| `40 ~ 59`（升至 60 级） | **`350 两 / 级`** | 20 级 | `7,000 两` | **`10,200 两`** | 解锁《破军拳谱》研读门槛（`>=60`） |
| `60 ~ 79`（升至 80 级） | **`800 两 / 级`** | 20 级 | `16,000 两` | **`26,200 两`** | **Pack 2 前段目标**：解锁《断潮刀诀》《养元吐纳录》门槛（`>=80`） |
| `80 ~ 99`（升至 100 级） | **`1,600 两 / 级`** | 20 级 | `32,000 两` | **`58,200 两`** | 解锁花间阁主李清漪拜师与《赤煞残经》门槛（`>=100`） |
| `100 ~ 119`（升至 120 级） | **`3,000 两 / 级`** | 20 级 | `60,000 两` | **`118,200 两`** | **Pack 2 出师目标**：支撑高悟性宗师门槛 |
| `120 ~ 179`（顾先生满 180 级） | **`6,000 两 / 级`** | 60 级 | `360,000 两` | **`478,200 两`** | **Pack 3 长线回收池**：恰好消化六岭匪寨 `36万两` 赏金与高轮悬赏！ |

> **公平性红利**：按级定额收束脩后，高悟性与低悟性玩家读到 180 级交的总学费**完全相同（均为 `47.82 万两`）**——高悟性的优势纯粹体现在节省数万点潜能与修炼时辰，彻底消除对刚猛低悟流派的经济歧视。

#### ② Pack 1 → Pack 2 → Pack 3 五阶段产出与回收闭环账本（默认 `fast` 快速模式基准，单周目 20~35 小时）

| 成长阶段（经验区间） | 核心银两产出渠道（单次产出 × 典型频次） | 阶段总收入预期 | 核心银两回收池（刚性支出 + 弹性追求） | 阶段总支出预期 | 结余状态与防崩设计 |
|---|---|---|---|---|---|
| **① 安平筑基**<br/>`Pack 1`<br/>`exp: 0 ~ 6,400`<br/>*(0 ~ 2.5h)* | · 出生自带 + 客栈木箱：`100 + 150 = 250 两`<br/>· 王阿婆义工（`exp<5000`，快速 `250两/次` × ~35次）：`~8,750 两`<br/>· 乡里拜访/寻物（~8次 × `180两`）：`~1,440 两`<br/>· 疤面恶徒战利 + 闲置兵甲/青鲤 **7 折典当**：`~800 两` | **`~11,240 两`** | · 入门兵刃（刀/杖/鞭 `125~140`）+ 防具 4 件套（背心/鞋/带/披风 `305`）：`~440 两`<br/>· 3 大奇遇耗材（糖葫芦×2 `30` + 猪肉 `40` + 钓竿鱼篓 `80`）：`150 两`<br/>· 食水与止血散/金创药补给：`~650 两`<br/>· 《读书识字》`0 → 40 级` 束脩：**`3,200 两`** | **`~4,440 两`** | **健康结余 `~6.8 千两`**<br/>零卡死风险；即便多买伤药或买女儿红跳过冷却亦极为从容 |
| **② 初涉师门**<br/>`Pack 1 → 2`<br/>`exp: 6.4k ~ 35k`<br/>*(2.5 ~ 7h)* | · 南郊运石（快速 `180两/次` × ~25次）：`~4,500 两`<br/>· 县衙正派通缉 / 药铺邪道暗榜 第 1~2 轮（`900~1,800两/人` × 20人）：`~27,000 两`<br/>· 战利装备 **7 折当铺回收**：`~4,500 两` | **`~36,000 两`** | · 奇遇#5 桂花米糕×10（`180`）+ 复购铜框老花镜（`150`）：`330 两`<br/>· 中期门派副装补齐（绵背心/鹿皮靴/铜皮带等 1~2 件自购）：`~2,600 两`<br/>· 金创药（`80两` × ~35包）+ 行军牛肉/茶酒：`~4,200 两`<br/>· 《读书识字》`40 → 80 级` 束脩：**`23,000 两`** | **`~30,130 两`** | **紧凑微盈 `~1.2 万两`**<br/>读书识字自然吸纳 `75%` 现金流，玩家每抓一名通缉犯都能立刻去书院升 1~2 级读书，正反馈极强 |
| **③ 进阶二师**<br/>`Pack 2 中后段`<br/>`exp: 35k ~ 150k`<br/>*(7 ~ 14h)* | · 动态悬赏 第 3~5 轮（随境界缩放 `2,800~5,200两/人` × 30人）：`~120,000 两`<br/>· 门派清剿叛徒支线赏银 + 战利 7 折典当：`~22,000 两` | **`~142,000 两`** | · 生肌玉露膏（`240两` × ~35瓶）+ 解毒丹 + 干粮茶酒：`~11,500 两`<br/>· 《读书识字》`80 → 120 级` 束脩：**`92,000 两`**<br/>· 安平古刹首次「施粥行善」试水（`+1` 福缘）：`20,000 两` | **`~123,500 两`** | **蓄水备铸 `~3.1 万两`**<br/>刚好在踏入 `15万 exp` 剑炉山谷前备齐初铸后的首轮重铸启动金 |
| **④ 宗师与神兵**<br/>`Pack 2 → 3`<br/>`exp: 150k ~ 500k`<br/>*(14 ~ 22h)* | · **六岭匪寨 前 3 寨**（寒鸦岭/赤岩堡/断魂涧，单寨赏银 `60,000 两`）：**`180,000 两`**<br/>· 动态悬赏 第 6~8 轮（`6,500~10,000两/人` × 25人）：`~205,000 两`<br/>· 淘汰中期装备 7 折典当：`~15,000 两` | **`~400,000 两`** | · **剑炉神兵初铸（免费）+ 前 3 次重铸**（`2万 + 5万 + 9万`）：**`160,000 两`**<br/>· 《读书识字》`120 → 155 级` 束脩（35级 × `6,000`）：**`210,000 两`**<br/>· 高强度匪寨决战生肌玉露膏与补给：`~24,000 两` | **`~394,000 两`** | **双池竞合紧平衡**<br/>「先读满书提悟性省潜能，还是先重铸神兵提战力破匪寨」构成中期最迷人的资源规划抉择 |
| **⑤ 问鼎返璞归真**<br/>`Pack 3 终局+`<br/>`exp: 500k ~ 1.5M+`<br/>*(22 ~ 35h+)* | · **六岭匪寨 后 3 寨**（铁棘坡/霜狼坞/黑风总舵，`3 × 80,000 两`）：**`240,000 两`**<br/>· 高阶悬赏 第 9+ 轮（封顶 **`15,000 两/人`**，防指数通胀！× ~40人）：`~600,000 两`<br/>· 顶级重复战利品 7 折典当：`~45,000 两` | **`~885,000 两`** | · 《读书识字》`155 → 180 级` 收官束脩（25级 × `6,000`）：**`150,000 两`**<br/>· **古刹施粥行善积福缘**（`cost = min(2万 + n*1万, 10万)`，行善 5~6 次提福缘助洗极品神兵）：**`~275,000 两`**<br/>· **剑炉终极洗炼**（第 4 次 `14万` + 第 5~6 次 `18万×2`，追求 `无双·5-5` 毕业词条）：**`~500,000 两`** | **`~925,000 两`** | **终局无贬值三角闭环**<br/>`悬赏赚钱 → 施粥涨福缘 → 重铸冲无双神兵` 形成无限可玩但数值有严格天花板的终盘回收池！ |

> **两大防崩护栏**：  
> 1. **防前期死锁**：西街老水井永久免费饮水、青瓦小院卧榻与悦来客栈宿歇**永久免费**（仅设 `180s` 虚拟时钟冷却），王阿婆义工零门槛给钱给粮，玩家哪怕把身上最后一文钱花光也绝不会卡死。  
> 2. **防后期恶性通胀**：动态悬赏单次赏银硬封顶为 **`15,000 两`**（彻底废除原版快速模式下按 `min_eff_lv * luck` 相乘飙出单次几十万两的失控公式），配合 `18 万两/次` 的神兵重铸与 `10 万两/次` 的古刹施粥，银两直到通关后第 40 小时依然每一两都有明确价值。

---

## 三、Engine / Schema 最小扩展核对与自动化质检指标

### 3.1 对照 08 蓝图 §5.2 与 `v0.1.1` 实码的最小扩展清单

经核查，`v0.1.1` 已先行落盘 `NodeDef.rest_spot`、满状态防误服 `checkItemUseEffectiveness`、5 段以内连击聚合与 Workbox `sha256` SRI。面向武学、物品与经济体系完整落地，需在 Wave A 按以下最小切口扩展：
- **跨三篇总纲 AST 原语总量对账（对齐架构篇 §2.4 `Condition <= 15` / `Effect <= 22` 封顶）**：合并上篇 4 项叙事扩展（`StatKey` 增 `'realm_index'`，`Condition` 增 `has_rumor` / `npc_defeated`，`Effect` 增 `resolve_rumor`）与本篇系统原语（`Condition` 增 `cooldown_ready` / `teacher`；`Effect` 增 `random_branch` / `advance_time` / `mark_cooldown` / `join_sect` / `clear_combat_status` + 终局 `trigger_ending`），全引擎终态恒定为 **`ConditionExpr = 14 种（<= 15）`**、**`EffectExpr = 21 种（<= 22，零脚本引擎）`**；
- **跨三篇实体 ID、售价与师承上限单一真相源（闭环 `M1-D1-03` / `M1-D1-05`）**：
  1. **包级短前缀统一为 `p1 / p2 / p3`**：剧情标记 `flag_p1_* / flag_p2_* / flag_p3_*`、变量 `var_p1_*`、传闻 `rumor_p1_*`、关键信物 `key_p2_* / key_p3_*`（保留 M0 冻结白名单 `item_steamed_bun / item_clear_water / item_jinchuang_yao / item_coarse_cloth / item_long_sword / key_wuguan_badge` 不变）；
  2. **安平客栈柳三娘与奇遇#3 统一参数**：`item_food_candied_haw`（冰糖葫芦，`15 两`）、`item_food_osmanthus_cake`（桂花米糕，`18 两`）、`item_drink_nuerhong_wine`（陈年女儿红，`120 两`，因具备快进 3 时辰跳冷却功能不可低价白菜化）、`item_misc_fresh_pork`（鲜猪肉，`40 两`）→ 换取 `item_weapon_thick_cleaver`（精钢厚背刀）；
  3. **玄真观掌门·玄微真人（`npc_yuntai_xuanwei`）统一参数**：配剑 `item_weapon_liangyi_sword`（两仪清微剑），传授 `skill_xuanzhen_liangyi_fist / skill_xuanzhen_liangyi_sword / skill_xuanzhen_liangyi_force / skill_xuanzhen_tayun_step` 统一 `max_level: 245`（确保配合 `basic_* 246+` 可达 `effLv >= 368`「返璞归真」），古碑统一 `key_p3_stele_xuanzhen`（两仪玄岳碑，正道切磋饶命对话赠碑与邪道决斗 `drops` 经 `dedup_key` 合流）；
  4. **`content/bundles.yaml` `balance_overrides` 白名单对齐**：放行 `character.{starter_node_id, respawn_node_id, max_learned_skills}` 与 `economy.{tuition_mode, literacy_tuition_tiers}`，确保 `anping-demo` 冻结单测零改动而 `wuxia-world` 平滑启用按级束脩。

| 分期波次 | 触达模块与文件 | 最小 Schema / Type / Engine 字段变更定义 | 向后兼容与前端 4 底栏约束 |
|---|---|---|---|
| **M1**<br/>`Pack 1`<br/>*(v0.2.0)* | `content/core/`<br/>`naming.yaml`<br/>`basic-skills.yaml`<br/>`content/bundles.yaml` | ① `naming.yaml` 移除 `sect_wanshou` 与 `sect_tianshi`（同步更新 `content-schema.test.ts` `9→7` 与 `cr-round1-regressions.test.tsx`）；<br/>② `basic-skills.yaml` 补齐 `basic_blade / basic_staff / basic_whip`；<br/>③ `bundles.yaml` 为 `wuxia-world` 配置 `balance_overrides.character.max_learned_skills = 30`（保持 `anping-demo` 冻结夹具不变）。 | 旧档若残留废除门派，由 `reconcileStateWithRegistry()` 安全回退为 `sect_none`；`hasMagicSystem` 统一屏蔽前端全部 `MP/法术/冥思` 露出，`parser.ts` 友好拦截 `mingsi`。 |
| **M1**<br/>`Pack 1`<br/>*(v0.2.0)* | `BalanceConfigSchema`<br/>`LearnedSkillState`<br/>`cultivation.ts` | ① `balance.economy` 增可选 `tuition_mode?: 'per_level' \| 'per_tick'`（`anping-demo` 保持 `'per_tick'`，`wuxia-world` 经 `balance_overrides` 启用 `'per_level'` 与 7 档定额表）；<br/>② `LearnedSkillState` 增可选 `tuitionPaidLevel?: number`（旧档缺省按 `progress > 0 ? level + 1 : level` 推断），`learnSkillInPlace` 当 `paidUpTo <= learned.level` 时精确收一次本级束脩并置 `level + 1`（防进度溢出漏收）。 | Tier 1 可选字段，`0 -> 180` 级严格精确累计收 `478,200 两`，高低悟性零学费偏差。 |
| **M1**<br/>`Pack 1`<br/>*(v0.2.0)* | `NpcDefSchema`<br/>`protocol-types.ts`<br/>`engine/src/shop.ts` | ① `NpcDef` 增可选 `shop?: { mode: 'buy' \| 'pawn' \| 'both'; stock?: Array<{ item_id: string; price?: number }> }`；<br/>② `GameCommand` 增 `{ type: 'BUY_ITEM'; npcId: string; itemId: string; count?: number }` 与 `{ type: 'SELL_ITEM'; npcId: string; itemId: string; count?: number }`（当铺按 `Math.floor(price * pawn_sell_rate)` 结算，严禁出售 `key_item`、`!sellable` 及当前已穿戴装备；单笔 `>= 1000 两` 附 `ConfirmSpec`）。 | **严守 4 底栏红线**：购买入口直接作为内联动作嵌入既有 NPC 交互抽屉；典当入口复用既有「行囊」覆盖页或 NPC 抽屉子列表，**零新增底栏第 5 页签**。 |
| **M1**<br/>`Pack 1`<br/>*(v0.2.0)* | `EffectExprSchema`<br/>`ConditionExprSchema`<br/>`protocol-types.ts`<br/>`state-types.ts` | ① `EffectExpr` 增 `random_branch`、`advance_time`、`mark_cooldown: { key: string; duration_sec: number }`；`ConditionExpr` 增 `cooldown_ready: { key: string }`；<br/>② `GameCommand` 增动态悬赏确定性指令 `{ type: 'ACCEPT_BOUNTY'; npcId: string; faction: 'yamen' \| 'assassin' }` 与 `{ type: 'ABANDON_BOUNTY' }`（交付走对话或 `SUBMIT_BOUNTY`）；<br/>③ `GameState` 增 Tier 1 可选 `cooldowns?: Record<string, number>` 与 `bounty?: ActiveBountyState \| null`。 | Tier 1 零升版扩展（`SaveEnvelope.schema_version` 仍为 `1`）；`cloneState()` 与 `isValidCoreGameState()` 同步覆盖可选深拷与类型守卫。 |
| **M1.5**<br/>`Pack 2`<br/>*(v0.3.0)* | `ItemDefSchema`<br/>`PlayerState`<br/>`cultivation.ts` | ① `PlayerState` 增可选 `teacherId?: string \| null`，`EffectExpr` 增 `join_sect`，`ConditionExpr` 增 `teacher`；<br/>② `ItemDef` 增可选 `manual_skills?: Array<{ skill_id: string; max_level: number; condition?: ConditionExpr }>`；<br/>③ `GameCommand` 增 `{ type: 'STUDY_MANUAL'; itemId: string; skillId: string }`（复用请教潜能/悟性/福缘进度公式，检定 `skill_literacy >= 1`，无门派者首次研读设 `sectId = 'sect_xiaoyao'`）。 | 秘籍在既有「行囊」列表点击直接弹出可研习武学项，复用既有单步/连学批处理条（`BatchKind` 增 `'study_manual'` 或复用 `'learn'`）。 |
| **M1.5**<br/>`Pack 2`<br/>*(v0.3.0)* | `SkillDefSchema`<br/>`SkillActiveMoveDef`<br/>`combat.ts`<br/>`effects.ts`<br/>`queries.ts` | ① `SkillActiveMoveDef`：`hits` 改为 `min(0).max(6)`，增可选 `bonus_hits_when`、`ignore_pdef_pct`、`internal_injury_mode`、`fp_drain`、`self_hp_cost_pct`、`lifesteal_pct`、`status_effects[]`（`+pdef` 硬限 `max_delta <= 35`）；<br/>② `SkillDef` 增可选 `hp_cap_bonus` 与 `passive_lifesteal`；`EffectExpr` 增 `{ type: 'clear_combat_status'; special: 'poison' }`（`checkItemUseEffectiveness` 在战中存在该负面状态时判 `effective: true`，脱战满血仍拦截）；<br/>③ `ActiveCombatState` 增可选 `activeStatuses?: ActiveCombatStatus[]`；`queries.ts#L462` 与 `combat.ts#L964` 收集 `[attackSlot, slots.dodge, slots.force]` 绝招，`hits === 0` 输出 `'posture'` 节拍。 | 战中状态直接复写至 `CombatFrameSnapshot.activeStatusLabels`，92px 双行吸顶对阵条无需任何 DOM 结构变更。 |
| **M2+**<br/>`Pack 3`<br/>*(v0.4.0)* | `PlayerState`<br/>`protocol-types.ts`<br/>`engine/src/forge.ts`<br/>`save.ts` / `combat.ts` | ① **自铸神兵挂入 `PlayerState`**（保持 `derivePlayerStats(player, reg)` 全仓 25+ 处二元签名零破坏！）：`PlayerState.customWeapon?: CustomWeaponSpec \| null`（固定 `id: 'custom_weapon_player'`）与 `pendingCustomWeapon?: CustomWeaponSpec \| null`；导出 `resolvePlayerItemDef(player, reg, itemId)` 统管 `stats/combat/effects/queries`，`selectInventoryTextList` 直接输出 `equippedEntries`（消除 `PureTextOverlaySheet.tsx` 裸调 `registry.getItem` 漏显），`reconcileStateWithRegistry()` 规则 6 显式豁免 `player.customWeapon?.id`；<br/>② 纯函数锻造与终局协议：`GameCommand` 增 `{ type: 'FORGE_CUSTOM_WEAPON'; weaponType: WeaponType; baseName: string }`、`{ type: 'REFORGE_CUSTOM_WEAPON' }`、`{ type: 'RESOLVE_REFORGE'; decision: 'adopt' \| 'keep' }`（零 `window.prompt`）；`EffectExpr` 增 `{ type: 'trigger_ending'; ending_id: 'ending_righteous' \| 'ending_evil' \| 'ending_neutral' }`（写 `state.completedEndings?: string[]`）；<br/>③ `NpcDef` 增可选 `ai_profile?: 'basic' \| 'master' \| 'boss'`。 | 结合架构篇 `encodeSaveCode()` 静态传闻文本剥离（`rumorTextById` 读档无损回填），Python `deflate-9` 实测含 30 条传闻的 Pack 3 满档 `WXM1` 从 `5,580` 骤降至 **`2,917 <= 3,000` 字符**（省略零值默认键稳落 **`~2,350` 字符**）；`dist-pwa` 外置 `wuxia-world.<hash12>.json` 稳守代码包 `< 150 KiB`。 |

---

### 3.2 武学、物品与数值平衡六大自动化质检门禁（接入 `content:lint` 与 `scripts/check-balance.mjs`）

遵循架构篇 §3.3“直接调用 `@wuxia/engine` 真实公式、零手抄第二套公式”原则，定义以下 **6 项机器可判定红线**，每次 `pnpm content:lint` 与 `pnpm content:balance-check` 自动拦截违规数据：

1. **Gate-M1 · 纯武侠零法术与槽位文风硬校验（L1 / L2a）**
   - `wuxia-world` 包内断言：`skills.every(s => s.slot_category !== 'magic')`、`skills.every(s => s.actives.every(a => a.kind === 'martial' && a.mp_cost === 0))`、`npcs.every(n => (n.combat_stats.maxmp ?? 0) === 0)`；
   - 文风校验（兼容既有 `content/core/basic-skills.yaml`）：`slot_category === 'unarmed'` 的 `attack_prose` / `cast_prose` **不得含 `{weapon}`**；`slot_category === 'weapon' && !is_basic` 的招式模板必须含 `{weapon}`（并在 `M1-W0` 同步润色 `basic_sword` 嵌入 `{weapon}`）；`weapon_type === 'whip'` 的技能与物品 **`damage_category` 禁止为 `'slash' | 'pierce'`**；所有 `attack_prose / cast_prose / dodge_prose / parry_prose` 必须以 `。` 或 `！` 结尾，纯汉字长度（不含 `{placeholder}` ASCII 令牌）满足：基础功 `8 <= countHanzi(text) <= 48`、非基础功 `12 <= countHanzi(text) <= 48`（既有 `basic-skills.yaml` 7/7 条 `8~18` 汉字 100% 原生绿灯）；所有 `skill.name / active.name <= 8` 字、`item.name <= 10` 字。
2. **Gate-M2 · 装备静态预算与防 `255` 截断门禁（L2b）**
   - 扫描全部静态 `ItemDef`：单把静态武器 `atk <= 95`（确保 `100~145` 毕业区间由自铸神兵独占），单件防具 `pdef <= 60`；
   - 取全部 8 个 `EquipmentSlot` 各槽最高值求和：断言 `maxTotalPdef ∈ [125, 160]`、`maxTotalHit <= 45`、`maxTotalEva <= 48`、任一四维 `maxTotalStat <= 22`（保证 `30 先天 + 25 基本功 + 22 装备 + 60 战中姿态 = 137 << 255`，永远不会触碰 `MAX_STAT = 255` 导致高阶词条静默失效）。
3. **Gate-M3 · 商店与 7 折当铺零套利数学不变量（L2b）**
   - 遍历全部含 `shop` 的 NPC 与全部 `sellable: true && !key_item` 物品：设某物品在全图任意商店的最低买入价为 $P_{\text{buy,min}}$，断言：
     $$\left\lfloor P_{\text{item}} \times \text{pawn\_sell\_rate} \right\rfloor < P_{\text{buy,min}}$$
   - 同时断言：凡配置了 `manual_skills` 的秘籍或奇遇唯一链条信物（如紫毫毛笔、紫竹玉笛、自铸神兵），必须满足 `sellable === false && droppable === false && burnable === false`。
4. **Gate-M4 · 确定性闭式防破防内伤比 $\rho_{\text{pdef}}$ 与防膀胱局/防秒杀三护栏校验（L2b）**
   - **严禁裸调单次随机 PRNG**：由 `formulas.ts#L156-L192` 直接导出**零随机确定性闭式均值与峰值函数**——设 $A = \max(0, \lfloor\text{atk}\rfloor)$，确定性 $D_2$ 为含 `min(remainingFp, 3000) / 20` 余内项的 `damage2`，则闭式普攻均伤 $\mu_{\text{hit}} = \frac{1}{\max(1,A)}\sum_{r_1=0}^{\max(1,A)-1} \lfloor \lfloor(r_1+A)/2\rfloor (100+\text{kfDamage})/100 \rfloor + \frac{1}{\max(1,D_2)}\sum_{r_2=0}^{\max(1,D_2)-1} \lfloor(r_2+D_2)/2\rfloor$，闭式峰值伤 $\text{MaxHit} = M_1 + D_2$，闭式单发期望内伤 $\mu_{\text{inj}}$ 按精确离散分布求均值；
   - 对各分期基准持械首领（初期 `E=40` / 中期 `E=140` / 后期 `E=270..368`）执行三重确定性断言：
     1. **常态防破防窗口（上限硬收紧至 `<= 0.92`）**：当期重装毕业套常态满足 $0.48 \le \rho_{\text{pdef,heavy}} = \text{Pdef}_{\text{heavy}} / \mu_{\text{hit}} \le 0.92$（初/中期基准落在 `[0.55, 0.92]` 黄金带），高闪轻装套满足 $0.35 \le \rho_{\text{pdef,light}} \le 0.75$；
     2. **反 200 合膀胱局不变量**：静态毕业最高 `pdef` 叠加战中 `+pdef` 姿态封顶值（`max_delta <= 35`）后，必须严格满足 $\text{Pdef}_{\text{heavy}} + \Delta\text{Pdef}_{\max} \le 0.92 \times \text{MaxHit}_{\text{boss}}$（如后期 `152 + 35 = 187 <= 0.92 * 290`），确保任何时刻内伤触发概率恒 `> 0%`；
     3. **防秒杀单发内伤红线**：任意标准毕业套承受同阶 Boss（含空手宗师）普攻命中时，闭式期望内伤占满血比严格满足 $\mu_{\text{inj}} / \text{fullHp} \le 0.18$（`<= 18%`）。
5. **Gate-M5 · 五大流派蒙特卡洛等效 DPS 均衡与 TTK 护栏（L2b · 固定种子 1,000 场模拟）**
   - 在宗师基准点（`S = 180`「一代宗师」与 `S = 245`「返璞归真」，标准四维、当期毕业装、满 `fpPlus`、按冷却自动轮放本派核心绝招），用引擎 `startCombatInPlace` 确定性模拟拳、剑、刀、杖、鞭五大代表门派对阵同阶标准木人宗师：
     - **流派平衡红线**：五大流派的场均有效每回合净伤（含命中率 × 招架穿透 × 内伤压制折算）偏离五派中位数不得超过 **`±18%`**；
     - **回合节奏红线（TTK）**：同阶精英战平均决胜回合数 **`8 <= E[\text{Rounds}] <= 28`**，三大终局宿敌 Boss 战 **`18 <= E[\text{Rounds}] <= 48`**，且 `200` 合平局触发率严格 **`< 0.5%`**。
6. **Gate-M6 · 师承防断学与束脩经济可解性校验（L2a / L2b）**
   - 校验每门非基本功的 `required_basic` 在 Pack 1 即有可学入口，且每个门派一代入门师父的 `teachable_skills` 严禁包含 `teacher == <一代师父>` 排他锁；
   - 校验任意门派拜师要求（如花间阁掌门 `skill_literacy >= 100` 对应累计束脩 `58,200 两`）所需总银两，不超过对应阶段可重复循环任务在 `fast` 模式下 **`150` 分钟虚拟历练**的期望净收入。

---

## 四、证据分层、洁净室核验与待拍板协同项

### 4.1 事实与不确定性分层

- **明确结论（均经本地源码与数学积分一手核验）**：
  1. `formulas.ts` 现行三次方攻防、持械加力 `/6` 衰减与 `rand(hpDamage) > targetPdef` 内伤门控模型已完全具备支撑拳/剑/刀/杖/鞭五大正交武侠流派的数学深度，**无需改动底层核心伤害方程**；
  2. 补齐 `basic_blade / basic_staff / basic_whip`（`content/core/basic-skills.yaml`）与安平武馆 `武馆通臂拳 / 燕回轻身步` 可零改引擎闭合新手轻功飞渡（`effLv >= 30`）与五系筑基拼图；
  3. 现行 `cultivation.ts` 按每点潜能 Tick 扣《读书识字》束脩在 `0→180 级` 会产生 `6,162 万 ~ 1.018 亿两`（`baseInt=20, luck=20` 实算 `8,513 万两`）的百倍通胀断层并对低悟性流派造成双重惩罚，且因升级保留进度溢出余量不可用 `progress === 0` 判断——引入 `LearnedSkillState.tuitionPaidLevel` 水位按级定额收取（累计精确 `47.82 万两`）可使前中后期经济账完美闭合；
  4. 散人 `manual` 秘籍必须采用 `key_item: false` + `droppable/sellable/burnable: false`，方可同时兼容行囊 `[研读]` 与奇遇#6 `remove_item` 换书逻辑；自铸神兵统一挂载于 `PlayerState.customWeapon`（`~120 B` `CustomWeaponSpec` + `<前缀>·<2~4字名> <= 7` 字），结合 `encodeSaveCode()` 静态传闻文本剥离回填（`rumorTextById`），既零侵入 `derivePlayerStats(player, reg)` 签名，又将 Pack 3 满档 `WXM1` 实测锁定在 `~2,350 ~ 2,917 <= 3,000` 字符微信分享红线内。
- **待验证项（待核 · 附最小核验条件）**：
  - **五大流派 1,000 场蒙特卡洛模拟精确系数微调**：**[待核]** 本文 §1.1 给出的 30 门门派武学 `kf_ap / kf_dp / kf_pp / kf_damage / kf_force` 初值已按三次方边际斜率对齐；待 M1.5 Wave A 落地 `scripts/check-balance.mjs` 后，实跑固定种子 1,000 场模拟，按 Gate-M5 将各流派等效 DPS 极差微调收敛至 `±15%` 内。
  - **高阶 NPC `ai_profile` 放绝招频率体感**：**[待核]** 待 M2 实装 `master / boss` AI 后，通过 CLI 黄金回放验证六岭匪寨首领在 `balanced`（每合限 1 药、吸气耗合）与 `classic_free` 两种模式下的胜率与药耗体感。

### 4.2 洁净室合规自检声明
- 本文全部 49 门武学（`9+4+30+6`）、22 招绝招、43 件兵甲防具与丹药杂货、剑炉 10 阶词头及招式范例均为 **100% 独立古典武侠原创**，未复制参考库任何一行脚本或文本，不含任何金庸/古龙/SNK/日漫/欧美 IP 专名，亦已全量规避 `scripts/check-cleanroom.mjs` 黑名单（含 M1 扩词清单）与 08 蓝图 `V11-D1-02` 拦截的高重合词组。

### 4.3 与上篇及架构篇协同的待用户拍板锚点
1. **门派阵容与雅号（同步 08 蓝图拍板项 ①②③）**：本文默认按 **6 大纯武侠门派 + 逍遥散人**、**取消性别拜师硬锁** 编排完整武学与装备表（若用户偏好保留八卦门/花间阁传统性别门规，仅需在拜师对话 `enable_condition` 开关 1 行 `gender` 条件，不影响武学与物品 Schema）；
2. **《读书识字》按级定额束脩机制确认**：建议在 M1 `wuxia-world` 正式启用 §2.4 校准的**「基于 `tuitionPaidLevel` 水位的每级定额收束脩（0→180 级精确累计 47.82 万两）」**，彻底告别千万级刷钱负担与低悟性双倍学费惩罚。

---

## 五、CR Round 1 双模型独立审查修订追踪表

| CR 编号 | 级别 | 问题描述摘要 | 本文修订定位与闭环内容 | 状态 |
|---|---|---|---|---|
| **`M1-D1-01`** | **P0** | `vest` 槽后期内甲与终局救命丹药存在名著独创器物/高频丹药专名重合 | §1.4 ②、§2.1 ② B 更名为 100% 原创 **`寒蚕冰丝甲` / `寒蚕冰丝内甲`**（`item_vest_frost_silk`）；§2.2 ① 更名为 **`item_med_huiyang_pill`（回阳玉髓丹）**，全文零名著器物专名残留 | **已闭环** |
| **`M1-D1-03`** | **P1** | 跨三篇柳三娘商品 ID/价格、玄微真人武学 ID/`max_level: 200 vs 245`/古碑 ID 及包前缀 `p1 vs pack3` 不统一 | §3.1 确立跨三篇单一真相源表：统一短前缀 `p1/p2/p3`、新物品 `item_<cat>_*`（保留 M0 白名单原 ID）、门派功 `skill_<sect>_*`、糖葫芦 `15 两`/女儿红 `120 两`（功能酒定价）、玄微真人 `max_level: 245` 与 `key_p3_stele_xuanzhen`（两仪玄岳碑） | **已闭环** |
| **`M1-D1-04`** | **P1** | ① 后期伤害漏计 `min(remainingFp,3000)/20=+150` 导致毕业甲撞自定 Gate-M4 `<0.5`；② Gate-M1 `countHanzi >= 18` 误杀既有 `basic-skills.yaml`；③ 武学分项 `31+7` 计数偏差及束脩积分未标 `baseInt/luck` 基准 | ① §0 #1、§2.1 ①、§3.2 Gate-M4 按 `formulas.ts` 完整余内项重算 `E[hpDamage]`，校准分期 $\rho_{\text{pdef}}$ 窗口 + `E[internalInjury]/fullHp <= 18%` 护栏；② Gate-M1 校准为基础功 `>= 8` 字、特殊功 `>= 12` 字并注明 `M1-W0` 润色 `basic_sword` 嵌 `{weapon}`；③ §1.1 修正为精确 `9+4+30+6=49` 门，§0 #5 与 §2.4 ① 标明 `(baseInt, luck)` 精确积分值 | **已闭环** |
| **`M1-D1-05`** | **P1** | `bundles.yaml` `balance_overrides` 需放行 `economy`，AST 终态 `14 条件 / 21 效果` 与架构篇对齐 | §3.1 显式列出 `balance_overrides` 含 `economy.{tuition_mode, literacy_tuition_tiers}`，并对账全引擎 `ConditionExpr = 14 (<=15)` / `EffectExpr = 21 (<=22)` | **已闭环** |
| **`M1-D1-06`** | **P2** | 奇遇#6《泛黄身法残卷》换《破军拳谱》防未读误交永久错失《流风回雪步》 | §1.1 ④ 增设双防懊悔护栏（未习得步法且无卷时堡外叛徒可冷却重刷 + 陈伯收卷对话前置温言提醒先翻阅参悟），并在 §3.1 注明掌门切磋赠碑与邪道 `drops` 经 `dedup_key` 合流 | **已闭环** |
| **`M1-PLAN-E-01`** | **P1** | `cultivation.ts#L228` `learned.progress -= threshold` 保留溢出余量，按 `progress === 0` 扣束脩会漏收超 90% 学费 | §0 #5、§2.4 ①、§3.1 修正为 `LearnedSkillState` 新增 Tier 1 可选水位 `tuitionPaidLevel?: number`（旧档缺省按 `progress > 0 ? level + 1 : level` 推断），`paidUpTo <= learned.level` 时精确收一次本级束脩并置 `level + 1` | **已闭环** |
| **`M1-PLAN-E-02`** | **P1** | `WXM1` 漏计 30 条中文传闻熵值（`deflate-9` 实测 `5,580 > 3,000`），下篇 `~1,700` 估算失真 | §2.3 ①、§3.1、§4.1 #4 对齐架构篇 `encodeSaveCode()` 静态传闻文本剥离与 `reg.rumorTextById` 读档回填契约，更新为实测 `~2,350 ~ 2,917 <= 3,000` 字符 | **已闭环** |
| **`M1-PLAN-E-03`** | **P1** | 自铸神兵若挂顶层 `GameState` 会与全仓 25+ 处 `derivePlayerStats(player, reg)` 签名断裂，且会被 UI 漏显、被读档自愈误隔离 | §2.3 ①、§3.1 统一移入 `PlayerState.customWeapon?: CustomWeaponSpec \| null`（及 `pendingCustomWeapon?`），导出 `resolvePlayerItemDef(player, reg, itemId)`、`selectInventoryTextList` 输出 `equippedEntries`、`reconcileStateWithRegistry()` 豁免 `player.customWeapon?.id` | **已闭环** |
| **`M1-PLAN-E-05`** | **P1** | 剑炉自定名/重铸二选一、动态悬赏与终局缺 `GameCommand` 签名；`AUD-14` 满血误拦战中服【清心解毒丹】 | §2.2 ① 与 §3.1 补齐 `FORGE_CUSTOM_WEAPON` / `REFORGE_CUSTOM_WEAPON` / `RESOLVE_REFORGE`、`ACCEPT_BOUNTY` / `ABANDON_BOUNTY` 与 `trigger_ending` 精确签名；明确 `checkItemUseEffectiveness` 在战中含对应负面状态时放行 `clear_combat_status` | **已闭环** |
| **`M1-PLAN-E-06`** | **P1** | `Gate-M4` 不能裸调单次随机 `computePhysicalDamage`，且重甲 `152` 叠护体 `+55=207` 存在 `0%` 内伤膀胱局隐患 | §1.3 ② 将护体 `+pdef` 硬封顶下调至 `max_delta <= 35`（重甲叠盾最高 `187`）；§3.2 `Gate-M4` 改用基于 `formulas.ts` 的零随机确定性闭式均值 $\mu_{\text{hit}}$ 与峰值 $\text{MaxHit}$ 公式，将常态 $\rho_{\text{pdef,heavy}}$ 上界收紧至 `<= 0.92` 并断言 `Pdef + maxDelta <= 0.92 * MaxHit` | **已闭环** |
