# `v1.0.9` 玩法与工程规格定稿：青出于蓝·切磋胜师出师、同派升师与跨派改投

- **实施状态**：**已实装交付（`v1.0.9`，`2027-01-01`）**——验收汇总与双模型 CR 报告见 `docs/reviews/v1.0.9/`（注：为严守 `anping-demo` 字节冻结，`max_learned_skills: 50` 实际落于 `content/bundles.yaml` `wuxia-world` `balance_overrides` 而非共享 `content/core/balance.yaml`）。
- **文档定位**：面向下一位开发 Agent 的开箱即用可执行设计与工程规格书（基于 `v1.0.8` 主干 `377a08a` 一手代码与 `wuxia-world.bundle.json` 实盘核验定稿）
- **核心主题**：在保留原版《白金英雄坛说》师门考评仪式感与挑战性的前提下，打破「一派终身制」，以**「切磋胜现任师父 = 出师」**为核心闭环，自然衔接**同派升拜高师**与**跨派改投博采众长**
- **前置基线**：`v1.0.8 @ 377a08a`（`SaveEnvelope v1`、`45/45` 测试 `261/261` 用例、`514` 场平衡门禁、`code_gzip9 = 184,294 B < 184,320 B`、`world_gzip9 = 104,735 B <= 262,144 B`、`56/56` `/ws` Sealed）

---

## 一、设计哲学：在「自由度」与「挑战性」之间建立稳固张力

原版《白金英雄坛说（RMXP-Hero）》（`refs/RMXP-Hero/Script/082 - Scene_Event 2.rb:175-194`、`084 - Scene_Event 4.rb:346-365`、`106 - New_Data.rb:1130-1139`）采用一派终身制（已入他派点「拜师」直接拒绝），同派升拜 2~3 阶师父则由 24 位师父各自校验前置武功等级、内力上限与后天属性。这种设计保证了门派归属感，但在现代单周目体验中，一旦玩家选定首派就彻底锁死其余五大门派的全部武学与体验，被迫重开档。

`v1.0.9` 按**第一性原理 + 奥卡姆剃刀**重构为「**高自由度 + 真挑战性**」双轨闭环：

### 1.1 自由度设计（拒绝无谓挫败与重开档）

1. **打破终身单派锁**：只要打赢现任师父完成「出师」，即可自由选择**同派升拜更高师父**，或**跨派拜入其他门派 1 阶入门师父**。
2. **逍遥散人无障碍入派**：仅靠读书研习秘籍成为「逍遥散人」（`sect_xiaoyao` 且 `teacherId === null`）的玩家无师承羁绊，可随时按正常门槛拜入六大门派；已入六派弟子研读秘籍继续保留当前门派（沿用 `[W1B-E1-01]`），二者零冲突。
3. **旧派武学 100% 保留**：转投新门派绝不搞「判师废武功」惩罚；已学会的旧派武功全部保留，仍可随时装配上场、施放绝招、免费自练与实战增长进度，但旧派师父自动停止教授新课（现有 `teachable_skills[].condition` 已按当前 `sect && teacher` 自动生效）。
4. **解除技能栏 20 门硬卡死（P0 必改）**：当前 `content/core/balance.yaml:20` 的 `max_learned_skills: 20` 在基础 9 门 + 武馆 4 门 + 首派 4~5 门后已占 `15~18` 格，转投第 2 派必撞上限卡死；直接放宽至 **`50`**（覆盖全仓 49 门武学），零新增「遗忘武功」UI 与包体成本。
5. **允许回头重拜旧门派**：若玩家转投他派后想回旧派深造，只需切磋战胜现任新师父再次出师即可回拜；旧派已完成的试炼 `flag` 与武功等级均永久保留，满足条件时可直接重拜旧派长老或掌门，零死锁、零不可逆焦虑。

### 1.2 挑战性设计（杜绝白嫖跳级与无脑割草）

1. **必须「拜入后」亲手胜现任师父才出师（堵死历史胜场漏洞）**：
   - 全仓 19 位门派师父均天然配置 `can_spar: true` 且 `killable: false`，无损切磋（或非致死决斗）胜过现任师父即触发「青出于蓝」出师印证。
   - **严禁直接用 `npcOverrides[teacherId].defeatedCount > 0` 判出师**：玩家在拜师前（如切磋掌门求取玄岳古碑）可能早已赢过该 NPC，若复用历史胜场会导致拜入当拍「免战自动出师」。必须引入独立状态键 **`state.flags['flag_grad_cur']`**——每次 `join_sect` 切换新师父时立即清零，仅当**身为其弟子期间**切磋/决斗胜过 `state.player.teacherId` 才置 `true`。
   - **三档天然实战毕业考**：本仓 6 派师父现有战力与各阶段成长窗口严丝合缝：
     - 1 阶入门师父：`exp 50,000 ~ 55,000` / `hp 680 ~ 780`（玩家练至 60~90 级即可交手出师）；
     - 2 阶门派长老：`exp 140,000 ~ 150,000` / `hp 1,120 ~ 1,250`（玩家练至 100~130 级构成升拜掌门毕业考）；
     - 3 阶门派掌门：`exp 920,000 ~ 950,000` / `hp 2,200 ~ 2,500`（玩家练至 200~245 级战胜掌门既可集玄岳古碑，又可掌门级出师周游列派）。
2. **严禁跨派跳级直拜长老或掌门**：
   - 转投新门派时，只允许拜入目标门派的 **1 阶入门师父**（不可从玄真观直接跨派拜凌雪剑派掌门），必须从该派 1 阶起走完本派试炼、武学与经验升阶链，守护每个门派完整的三幕弧光。
3. **同派升师明确阶梯考评（武学 + 实战经验 + 内力/属性 + 试炼）**：
   - **升拜 2 阶长老**：`切磋胜现任 1 阶师父（flag_grad_cur）` + `本派试炼完成（flag_p*_trial_done）` + `前置核心门派武学 >= 50 级` + **`实战经验 >= 30,000`**（注：50 级武学底线为 `12,500`，`30,000` 顺滑衔接 1 阶师父 5 万经验战力，不会卡死）。
   - **升拜 3 阶掌门**：`切磋胜现任 2 阶长老（flag_grad_cur）` + `核心门派武学 >= 100 级` + **`实战经验 >= 120,000`**（100 级底线 `100,000`，`120,000` 呼应 2 阶长老 14~15 万经验梯度）+ `内力上限 >= 800 ~ 1,000` + `门派核心后天属性 >= 26`（赤莲教同步保留 `flag_p3_chilian_trial_done`）。
   - **花间阁双长老同阶平转**：苏晚词（掌/内/驻颜）与桑飞虹（刀/鞭）同属花间阁 2 阶，二者互转同样须先切磋胜现任长老（`flag_grad_cur == true`）+ 满足 2 阶前置即可平转。
4. **门派特色门规保留（附一行可切换开关）**：
   - 默认保留原味身份门槛：**八卦门仅纳男弟子**（`gender == 'male'`）、**花间阁仅纳女弟子**（`gender == 'female'`），其余四派男女不限；道德不设拜师硬锁（仍由 `>= 128` / `< 128` 分流正道与暗榜悬赏）。
   - 若用户后续拍板取消性别限制，仅需同步清空 `content/core/naming.yaml` 的 `gender_lock`、对应对话的 `gender` 条件及 `[V1-REC-01]` 测试断言即可一键切换（见第六节待确认项）。
5. **跨派满配宗师平衡回归锁死挑战性**：
   - 经全仓 49 门武学逐一普查，非基本功被动全仓仅 3 门且互不重叠：花间《驻颜清心录》（仅容貌，无战力加成）、赤莲《赤莲侠义录》（唯一气血上限被动）、逍遥《嗜血劲》（唯一吸血被动，原已对六派开放且硬帽 30%）；绝招与周天挂机倍率只读当前装配槽位，**不存在恶性乘法叠爆**。
   - 仍须在开发期门禁脚本 `scripts/check-balance.mjs`（不计入前端包体）新增 **2 组「跨派满配宗师」回归对抗**（如赤莲《赤莲侠义录》+ 逍遥《嗜血劲》+ 顶阶门派外功/内功，分别对阵 6 大掌门与归墟双 Boss），验证胜率、回合数与伤害分布不破坏后期终局挑战性。

---

## 二、全仓 6 大门派 19 位师父三阶梯度与目标条件总表

公共无师承授艺 3 位（`sect_none`，不写入 `teacherId`，不受出师规则限制）：安平武馆·周教头（`npc_wu_instructor`，60 级）、安平书院·顾先生（`npc_anping_gu_xiansheng`，识字 180 级）、悦来客栈·楚寒江（`npc_p2_lone_hero_chu`，基本功 250 级）。

六大门派 19 位师父（全部 `can_spar = true`、`killable = false`）调整后的完整门槛如下：

| 门派 | 阶位 | NPC ID（姓名） | 战力（`exp / hp`） | 授艺上限 | 目标 `visibility_condition` | 目标 `enable_condition` |
| --- | :-: | --- | ---: | ---: | --- | --- |
| 玄真观 | 1 阶 | `npc_p2_yuntai_songfeng`（松风道人） | `50k / 680` | `100~120` | 初入：`teacher == 'none'`；改投：`teacher != 'none' && sect != 'sect_xuanzhen'` | 初入：无；改投：`flag_grad_cur == true` |
| 玄真观 | 2 阶 | `npc_p2_yuntai_heting`（鹤亭道人） | `140k / 1120` | `160` | `sect == 'sect_xuanzhen' && teacher != heting && teacher != xuanwei` | `flag_grad_cur` + `flag_p2_xuanzhen_trial_done` + `两仪归元功>=50` + `exp>=30000` |
| 玄真观 | 3 阶 | `npc_p2_yuntai_xuanwei`（玄微真人） | `920k / 2350` | `245` | `sect == 'sect_xuanzhen' && teacher != xuanwei` | `flag_grad_cur` + `两仪归元功>=100` + `exp>=120000` + `maxfp>=1000` + `int>=26` |
| 八卦门 | 1 阶 | `npc_p2_bagua_tie_zhenyue`（铁震岳） | `55k / 780` | `80~120` | 初入：`teacher == 'none'`；改投：`teacher != 'none' && sect != 'sect_bagua'` | 初入：`gender=='male'`；改投：`gender=='male'` + `flag_grad_cur` |
| 八卦门 | 2 阶 | `npc_p2_bagua_han_qianren`（韩千刃） | `150k / 1250` | `140~180` | `sect == 'sect_bagua' && teacher != han && teacher != yan` | `gender=='male'` + `flag_grad_cur` + `flag_p2_bagua_trial_done` + `开山刀>=50` + `exp>=30000` |
| 八卦门 | 3 阶 | `npc_p2_bagua_yan_zidian`（严紫电） | `950k / 2500` | `245` | `sect == 'sect_bagua' && teacher != yan` | `gender=='male'` + `flag_grad_cur` + `开山刀>=100` + `exp>=120000` + `maxfp>=800` + `str>=26` |
| 凌雪剑派 | 1 阶 | `npc_p2_lingxue_lingshuang`（凌霜教习） | `55k / 720` | `60~120` | 初入：`teacher == 'none'`；改投：`teacher != 'none' && sect != 'sect_lingxue'` | 初入：无；改投：`flag_grad_cur == true` |
| 凌雪剑派 | 2 阶 | `npc_p2_lingxue_qin_fengjian`（秦封剑） | `150k / 1150` | `130~160` | `sect == 'sect_lingxue' && teacher != qin && teacher != bai` | `flag_grad_cur` + `flag_p2_lingxue_trial_done` + `初雪剑>=50` + `exp>=30000` |
| 凌雪剑派 | 3 阶 | `npc_p2_lingxue_bai_chenshuang`（白沉霜） | `930k / 2200` | `245` | `sect == 'sect_lingxue' && teacher != bai` | `flag_grad_cur` + `寒梅剑>=100` + `exp>=120000` + `maxfp>=900` + `bon>=26` |
| 花间阁 | 1 阶 | `npc_p3_huajian_meipopo`（梅婆婆） | `50k / 680` | `80~100` | 初入：`teacher == 'none'`；改投：`teacher != 'none' && sect != 'sect_huajian'` | 初入：`gender=='female'`；改投：`gender=='female'` + `flag_grad_cur` |
| 花间阁 | 2 阶 | `npc_p3_huajian_su_wanci`（苏晚词） / `npc_p3_huajian_sang_feihong`（桑飞虹） | `140k / 1120` / `145k / 1160` | `140~180` | `sect == 'sect_huajian' && teacher != self && teacher != li_qingyi` | `gender=='female'` + `flag_grad_cur` + `flag_p3_huajian_trial_done` + `折梅手>=50` + `exp>=30000` |
| 花间阁 | 3 阶 | `npc_p3_huajian_li_qingyi`（李清漪） | `920k / 2250` | `245` | `sect == 'sect_huajian' && teacher != li_qingyi` | `gender=='female'` + `flag_grad_cur` + `芳华养气诀>=100` + `exp>=120000` + `maxfp>=900` + `int>=26` |
| 赤莲教 | 1 阶 | `npc_p3_chilian_fang_zhishi`（方执事） | `55k / 760` | `100~120` | 初入：`teacher == 'none'`；改投：`teacher != 'none' && sect != 'sect_chilian'` | 初入：无；改投：`flag_grad_cur == true` |
| 赤莲教 | 2 阶 | `npc_p3_chilian_tangzhu`（赤莲堂主） | `150k / 1240` | `160` | `sect == 'sect_chilian' && teacher != tangzhu && teacher != yu` | `flag_grad_cur` + `flag_p3_chilian_trial_done` + `疾风杖>=50` + `exp>=30000` |
| 赤莲教 | 3 阶 | `npc_p3_chilian_yu_canglan`（余沧澜） | `950k / 2350` | `200~245` | `sect == 'sect_chilian' && teacher != yu` | `flag_grad_cur` + `flag_p3_chilian_trial_done` + `疾风杖>=100` + `exp>=120000` + `maxfp>=900` + `str>=26` |
| 玄影门 | 1 阶 | `npc_p3_xuanying_chenyuan`（沉渊） | `55k / 720` | `80~120` | 初入：`teacher == 'none'`；改投：`teacher != 'none' && sect != 'sect_xuanying'` | 初入：无；改投：`flag_grad_cur == true` |
| 玄影门 | 2 阶 | `npc_p3_xuanying_shen_moyi`（沈墨衣） | `150k / 1180` | `140~180` | `sect == 'sect_xuanying' && teacher != shen && teacher != xie` | `flag_grad_cur` + `flag_p3_xuanying_trial_done` + `无定拳>=50` + `exp>=30000` |
| 玄影门 | 3 阶 | `npc_p3_xuanying_xie_wuying`（谢无影） | `940k / 2300` | `245` | `sect == 'sect_xuanying' && teacher != xie` | `flag_grad_cur` + `断潮刀>=100` + `exp>=120000` + `maxfp>=900` + `agi>=26` |

> **回头重拜旧派高阶说明**：当玩家从某派转投他派、再出师准备回原门派时，须先在原门派 1 阶师父处「出师改投」回本派（或保持先归本派 1 阶再胜出升拜）；若希望「保留本派试炼的老弟子回本派后直接重拜原长老/掌门」，可在 2/3 阶的 `visibility_condition` 额外放开 `flag_p*_trial_done == true && teacher != self`（同时仍须满足 `flag_grad_cur == true`）。**默认建议走简洁统一口径**：先回原派 1 阶归门（零特殊分支），若需更丝滑可在实施前确认。

---

## 三、零 Schema 变更架构与精确工程实施清单

本方案严格保证 **`SaveEnvelope v1` 与 `WXM1` 零结构变更**、**`packages/content-schema` 零新 AST 原语**（完全复用既有 `flag` / `teacher` / `sect` / `stat` / `skill` / `gender` 条件表达式），100% 兼容 `v0.1.2 ~ v1.0.8` 全部本地旧档。

### 3.1 引擎层（3 处极简钩子，约 `+130 B` `code_gzip9`）

1. **`packages/engine/src/effects.ts`（`case 'join_sect'`，`L947-966`）**：
   - 当 `eff.teacher_id !== undefined` 且新师父与原 `state.player.teacherId` 不同时，执行 `delete state.flags['flag_grad_cur'];`；
   - 保留既有 `state.player.sectId = eff.sect_id; state.player.teacherId = eff.teacher_id;` 与日志播报（若由他派转入，可选在文案中柔和体现「拜入新师门下」）。
2. **`packages/engine/src/combat.ts`（决斗胜 `L2151` 与切磋胜 `L2220` 两处统一挂钩）**：
   - 抽取小辅助逻辑：若 `state.player.teacherId === npc.id && !state.flags['flag_grad_cur']`，置 `state.flags['flag_grad_cur'] = true;`，并在战后结算文本末尾追加 1 句清晰白话提示：`【出师印证】你已胜过师尊${npc.name}，此后可升拜高师或改投他派！`
   - 切磋胜负仍严守 `0` 银两 / `0` 掉落 / 战后回满不变。
3. **`packages/engine/src/conditions.ts`（`L327-328`，`case 'flag'` 未满足原因格式化）**：
   - 当 `cond.key === 'flag_grad_cur'` 且条件不满足时，动态读取当前 `state.player.teacherId` 对应师父姓名，输出大白话提示：`需先切磋胜过现任师父【${teacherName}】出师`（彻底避免暴露原始 flag 键名）。

### 3.2 内容与配置层（落入 `world_gzip9`，占 `code_gzip9` 严格 `0 B`！）

1. **`content/core/balance.yaml:20`**：`max_learned_skills: 20` -> **`50`**。
2. **6 派 1 阶师父对话拆分与确认提示改写**（清除全部「不可再转投其他五大门派」旧文案，拆为「初入山门」与「出师改投」两项，新文案点明「已学旧派武学全部保留，今后切磋胜过现任师父即可再次出师」）：
   - `content/packs/pack2_sects/dialogues.yaml`：`L241`（`join_xuanzhen` 松风道人）、`L607`（`join_bagua` 铁震岳）、`L868`（`join_lingxue` 凌霜教习）；
   - `content/packs/pack3_jianghu_finale/dialogues_sects.yaml`：`L32`（`join_huajian` 梅婆婆）、`L541`（`join_chilian` 方执事）、`L849`（`join_xuanying` 沉渊）。
3. **6 派 2 阶与 3 阶师父对话条件补齐**：
   - 在上述两份 YAML 中全部 7 个 2 阶 `promote_*` 与 6 个 3 阶 `promote_*` 的 `enable_condition` 补入 `{ type: 'flag', key: 'flag_grad_cur', value: true }` 与 `{ type: 'stat', key: 'exp', op: '>=', value: 30000 }`（2 阶）或 `120000`（3 阶），并同步微调各派「打听三阶师承规矩」对白，如实说明需切磋胜师出师与经验/武学门槛。
4. **5 本秘籍说明微调（必保 `逍遥散人` 关键词）**：
   - `content/packs/pack2_sects/items.yaml:185,204,225` 与 `content/packs/pack3_jianghu_finale/items.yaml:246,267`：保持含「逍遥散人」字样，可轻补「日后亦可拜入六派」。
5. **重新编译 `wuxia-world.bundle.json`**：修改 YAML 后务必执行 `wsl-pnpm.sh content:build` 刷新 bundle 并检查 `anping-demo` 字节冻结不受影响。

### 3.3 前端文案同步点

1. **`apps/mobile-web/src/ui/VersionUpdateBar.tsx:188`**（《玩法指南》卡片二「门派与散人」）：同步极简说明「胜现任师父可出师升拜或改投他派，旧武学保留」（严控字节增量）。
2. **`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:586` & `apps/mobile-web/src/store/gameStore.ts:1150`**：检查未拜师读秘籍自立「逍遥散人」提示，确认不含「终身不可拜师」误导语。

### 3.4 必守契约测试与旧档兼容性清单

- **`L2A_TEACHER_SOFTLOCK`（`packages/content-schema/src/schemas.ts:2876-2892`）**：严禁为 1 阶师父 `teachable_skills` 加 `teacher == self` 锁，保持仅验 `sect == sect_X`（既防同派升阶断学，又在转投他派后随 `sectId` 变更自动停授旧派 1 阶课）。
- **`[V1-REC-01]` 八卦/花间性别规则测试**：若维持默认性别门规，所有新增「出师改投」分支必须同步保留 `gender == 'male'` / `'female'` 校验。
- **秘籍契约断言**：`pack2-sects-bundle.test.ts:360` 与 `pack3-world44-bundle.test.ts:367` 强制断言 5 本秘籍 `desc` 含 `逍遥散人`，改文案不可删此词。
- **既有集成测试同步**：`pack2-sects-integration.test.ts` 与 `pack3-world44-integration.test.ts` 中模拟升拜 2/3 阶师父的步骤，需同步补全「先切磋胜现任师父」与对应 `exp` 条件，避免回归红灯。
- **`SaveEnvelope v1` 旧档平滑迁移**：`v0.1.2 ~ v1.0.8` 散人/无派旧档 `teacherId === null` 自动命中「初入山门」；已拜师旧档 `flag_grad_cur` 未置位，点升师/改投时灰显提示「需先切磋胜过现任师父【XX】出师」，赢一场无损切磋即无缝解锁。

---

## 四、`code_gzip9 < 184,320 B` 包体红线破局方案（必读！）

当前 `v1.0.8 @ 377a08a` 的前端代码包 `code_gzip9 = 184,294 B`，距 `180 KiB (184,320 B)` 硬红线仅剩 **`+26 B`**；而 `world_gzip9 = 104,735 / 262,144 B`（余量高达 **`+157,409 B`**）。

1. **YAML 数据零占用代码包**：`balance.yaml`、6 派对话与 5 本秘籍全部编译进 `wuxia-world.*.json`，占 `code_gzip9` 严格 **`0 B`**。
2. **抵消引擎新增 `~130 B` 的 3 处已验证纯等价去重位（合计释放 `~200 B`，预计净降至 `~184,220 B`，留出 `~100 B` 安全垫）**：
   - `packages/engine/src/cultivation.ts:486-490 & 527-531`：合并 `meditateFpInPlace` 两处重复的修为上限拒绝文案分支（约省 `~55 B`）；
   - `packages/engine/src/cultivation.ts:195-210 & 1035-1048`：提取 `learnSkillInPlace` 与 `studyManualInPlace` 共用的技能满额/经验门槛拒绝辅助函数（约省 `~65 B`）；
   - `packages/engine/src/save.ts:700-782`：合并 `decodeSaveCode` 内 7 处重复 `{ ok: false, code, message }` 返回体为单行 `failDecode` 辅助函数（约省 `~75 B`）。
3. **绝对禁区**：严禁重命名或删除 `.span-emphasis` / `.span-*`、`TextSpanButton` 动态类或任何既有 `data-testid`。

---

## 五、建议 `/ws` 分波实施与验收门禁

1. **Wave 1（核心实现 + 平衡回归 + 完整单测）**：
   - 创建 `/ws` 任务 `v109_sect_graduation_and_transfer`，按第三、四节完成引擎钩子、3 处等价瘦身、YAML 更新与重新打包 `wuxia-world.bundle.json`、前端指南同步；
   - 新增 `packages/engine/tests/v109-sect-graduation-transfer.test.ts` 全覆盖：
     - 拜入前曾击败师父不可免战自动出师（`flag_grad_cur` 防漏洞）；
     - 切磋胜 1 阶师父 -> 出师提示 -> 同派升 2 阶（验试炼 + 武学 `>=50` + `exp>=30,000`）-> 切磋胜 2 阶 -> 升 3 阶掌门（验武学 `>=100` + `exp>=120,000` + `maxfp` + 主属性）；
     - 跨派改投（严禁跳级直拜他派长老/掌门；转投他派 1 阶后旧派武学保留可装配/放绝招/自练，旧师父停授新课；`max_learned_skills = 50` 跨 3 派学满 25+ 门不卡死）；
     - 逍遥散人直入六派 & 再次出师后回头重拜原门派；
     - `SaveEnvelope v1` 与 `WXM1` 旧档兼容性；
   - 在 `scripts/check-balance.mjs` 新增 2 组跨派满配宗师对阵 6 掌门与归墟双 Boss 回归局；
   - 跑通全部 WSL 10 项门禁并提交双模型独立 CR（含实机截图核验「出师提示」「灰显条件白话原因」「改投二次确认弹窗」）。
2. **Wave 2（升版 `1.0.9` 统一发版）**：
   - 全仓 5 份 `package.json` + `save.ts` + 3 处引擎断言升至 `1.0.9`，更新 `CHANGELOG.md` 与 `v109-acceptance-report.md`，11 项全量 WSL 门禁 + 双审签收后合入 `main`、打标 `v1.0.9`、推送并核验 GitHub Actions 与线上 `6/6` SRI。

---

## 六、实施前待用户拍板的 2 个轻量开关（默认已有稳妥缺省值）

1. **八卦门（限男）/ 花间阁（限女）门规是否保持**：
   - **默认建议（已写入上表）**：保留，维持原版武侠门派特色；
   - **备选**：放开性别硬锁，所有角色单周目即可体验全部六派全武学（改 `naming.yaml` + 对应对话条件 + `[V1-REC-01]` 测试）。
2. **回头重拜旧门派时，是否允许已过本派试炼的老弟子直接重拜原 2/3 阶师父**：
   - **默认建议**：统一从该派 1 阶师父重新归门（规则最简、零特殊分支）；
   - **备选**：允许已持有本派试炼 `flag` 且已从现任新师父出师者，直接重拜旧派原长老或掌门（省一次切磋 1 阶流程）。
