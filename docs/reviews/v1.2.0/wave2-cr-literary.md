# v1.2.0 Wave 2 独立文学盲审与 Anti-OOC 审计报告（R1 -> R2 闭环放行）

- **审阅角色**：`v120-cr-ux`（独立用户体验、武侠文学防违和与 360px 防杂乱红队挑战官）
- **审阅对象**：Wave 2 全部 6 份 YAML 分片（R1 `2,752` 条 -> R2 **`2,856` 条模板**）+ 实机引擎 60 条分层盲审样本（`wave2-blind-sample-60.txt`）+ 编译产物 `wuxia-world.bundle.json`（R2 `world_gzip9 = 211,651 B / 206.69 KiB <= 220 KiB`）
- **核验方式**：R1/R2 两轮 60 条盲审样本逐条精读 + 6 份 YAML 全量一手核读 + 对照 [banter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/banter.ts) / [social.ts](file:///D:/projects/wuxia-mud/packages/engine/src/social.ts) 实际打分权重与渲染逻辑数学复核（严格只读源码/YAML/单测，零改动）
- **R1 审阅签字**：`WAVE2-SIGN-OFF: FAIL (P0=5, P1=4, P2=5)`（#1355）
- **R2 最终签字**：**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 一、总体评价（事实分层）

### 1.1 明确通过的高质量亮点（无需返工）

Wave 2 五组写手在极高并发与严格字数约束下交出了扎实的武侠底色，14 道离线机检（`L1..L4`，`2,752` 模板、`407` 实机战局、`world_gzip9 = 203.57 KiB`）全部零违例，其中以下模块达到较高文学与体验水准：

1. **四幕反转节奏爽感成立**：盲审 `#02 -> #03 -> #04 -> #05`（黑风悍匪从`咧嘴狞笑`轻蔑小崽子 -> `面色剧变`认出大名 -> `双腿发软`讨饶 -> 复战`小的绝不敢大意`）起承转合利落、爽点干脆，无嘴硬与失忆回退。
2. **异兽无言硬锁（`Red-01`）100% 干净**：[banter_voices_villain.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_villain.yaml#L406-L469) 与 `d_beast_*` 全 19 阶段纯第三人称野性白描，0 引号、0 第一人称、0 人话，画面感极强（盲审 `#09` `#46` 表现优秀）。
3. **采花贼三态性别 × 年龄守卫严密**：`d_zhemei_youth_f` / `d_zhemei_other_f` / `d_zhemei_male_u`（[banter_voices_villain.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_villain.yaml#L1475-L1498)）严格仅对 `gender: f, age: youth` 露轻佻口吻，对其余女性与男/隐性别均切换为凶狠寻衅，无 OOC 越界。
4. **安平 4 处 `replace_opening` 与 10 大枢纽风物 `room_ambient` 氛围上乘**：[social_out_of_combat.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml#L305-L535) 10 处风物闲言凝练克制（`<=22` 字、0 现代词/修仙词），明心禅师与黑衣神秘客在未破归墟前零剧透、通关后无缝切换旧友语气（盲审 `#11` 极佳）。
5. **性别锁与核心掌门基础声线立得住**：严紫电收徒严锁 `gender: m` 且对女客单写敬佩台词（`c_yan_female_guest_*`），李清漪收徒严锁 `gender: f`；白沉霜清冷惜字零喊“道友”，玄微真人仙风道骨不涉修仙，归墟双 Boss 正/中立/魔路线区分清晰，24 悬赏正邪双榜声线隔离清晰。

### 1.2 阻断放行的核心根因

14 道自动化机检覆盖了字符集、字数、黑名单正则与 15 画像基础场景，但**未能捕获规则权重互相遮蔽、复合谓词（OR 数组 / 多阶段混池）引发的事实幻觉与时空错乱、强制覆盖 `{self}` 误伤高阶名宿/良民，以及 `pose × mood` 笑脸讨血债等深层语义 OOC**。本次盲审 + 引擎逻辑对照共检出 **5 项 P0**、**4 项 P1**（全部可通过纯 YAML 外科修改闭环，无需改动引擎代码），故 R1 签发 **`FAIL`**，待对应写手组按清单清零后进入 R2 复审。

---

## 二、P0 阻断缺陷清单（5 项，必改清零）

### P0-1：`talk_open` 通用规则硬写 `self: 小的`，误伤玄影掌门谢无影、阎九针、玄影师长及 7 名安平良民

- **责任组**：**Squad S**
- **精确位置**：
  - [social_out_of_combat.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml#L1391-L1399)（`talk_deed_liuling_villain`）
  - [social_out_of_combat.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml#L1490-L1499)（`talk_victor_fear`）
- **实证复现（对照 [banter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/banter.ts#L85-L115) `SOC_W` 与 [social.ts](file:///D:/projects/wuxia-mud/packages/engine/src/social.ts#L263)）**：
  1. `talk_deed_liuling_villain` 条件为 `when: { deed: d_liuling_cleared, voice: [v_fierce_bandit, v_venom_sinister, v_shadow_assassin] }`，`pri: 3, tone: awe, self: 小的`。但 **#16 谢无影（`S4` 玄影掌门，Table E.4 固定自称 `本座`）**、**#09 阎九针（`S3`，固定自称 `阎某`）** 及玄影师长 **沉渊（`某`）/ 沈墨衣（`我`）** 均无专属 `d_liuling_cleared` 规则。中立玩家踏平六岭后首访孤岛或药亭时，`talk_deed_liuling_villain` 以 `deed:10 + voice:4 + pri:3 = 17` 胜出，直接输出：
     > `谢无影：「连六岭黑风总舵都被踏平了，小的哪敢冲撞少侠！」`
     > `阎九针：「连六岭黑风总舵都被踏平了，小的哪敢冲撞少侠！」`
  2. `talk_victor_fear` 条件为 `when: { percept: recognize_victor, stance: fearful }`，`pri: 4, tone: awe, self: 小的`。而 [social.ts](file:///D:/projects/wuxia-mud/packages/engine/src/social.ts#L263) 判定 `pid === 2 && gap >= 5 && (tp === 'arrogant' || civ) ? 'fearful'`。所有 8 名良民（`tp === 'civilian'`）一旦曾在决斗中败北被饶，高境界再对话且无未播新事迹时，`talk_victor_fear` 以 `percept:8 + stance:7 + pri:4 = 19` 胜出，强行覆盖良民原自称，输出：
     > `王阿婆：「前番惨败犹历历在目，小的见了少侠实在胆寒。」`（原自称 `老婆子`，顾先生 `老夫`、柳三娘 `奴家`、铁老汉 `老汉`、白药师 `老朽`、张裁缝 `老汉`、老仆陈伯 `老奴` 全部串味成 `小的`）
- **最小修复方案**：
  1. `talk_deed_liuling_villain` 将 `voice` 收窄为 `[v_fierce_bandit]` 并移除硬写 `self: 小的`（或仅留给山匪小头目；同时为 `v_shadow_assassin` / `npc_p3_xuanying_xie_wuying` / `npc_p2_yan_jiuzhen` 拆出不带 `self: 小的` 的冷峻/阴冷评价句，如 `"黑风总舵折于你手，东海暗潮亦有所闻。"`）。
  2. `talk_victor_fear` 新增 `voice: [v_fierce_bandit, v_venom_sinister, v_market_shrewd]`（使之仅命中狂徒/反派）；另为良民新增一条 `talk_victor_fear_civilian`（`when: { percept: recognize_victor, stance: fearful, rel: R9_CIVILIAN_DUEL }`, `pri: 5`, 不覆盖 `self`），保留 `老婆子/老夫/奴家/老汉` 原自称并用惊惧百姓口吻而非“前番惨败”武人腔。

---

### P0-2：三组 `recognize_victor` 复战规则（15 分）系统性遮蔽同组所有通用 `LEAP_*` 跃迁规则（14 分），架空全图 50+ 非专属 NPC 的“合法跃迁再震惊”

- **责任组**：**Squad B + Squad C + Squad D**
- **精确位置**：
  - Squad B：[banter_voices_orthodox.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_orthodox.yaml#L1077-L1112)（`b_recog_victor_*`）遮蔽 [L1394-L1456](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_orthodox.yaml#L1394-L1456)（`b_leap_weapon_orthodox` / `b_leap_top_orthodox` / `b_leap_top_frost` / `b_leap_band_orthodox`）
  - Squad C：[banter_voices_jianghu.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L1252-L1268)（`c_victor_jianghu_*`）遮蔽 [L1312-L1339](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L1312-L1339)（`c_leap_top_jianghu` / `c_leap_band_jianghu` / `c_leap_weapon_jianghu`）
  - Squad D：[banter_voices_villain.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_villain.yaml#L1116-L1136)（`d_rematch_bandit_*`）遮蔽 [L1156-L1183](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_villain.yaml#L1156-L1183)（`d_leap_top_band_villain` / `d_leap_weapon_cross_villain`）
- **实证复现（对照 [banter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/banter.ts#L84) `RULE_W`）**：
  - 引擎权重为 `leap: 10, percept: 9, voice: 4, mode: 2`。
  - 合法跃迁绝大多数发生在曾战胜过某 NPC（`percept === 'recognize_victor'`）后大境飞跃或携自铸神兵归来复战时。但三组的常规复战规则均带 `{ percept: recognize_victor, voice: ..., mode: spar/duel }, pri: 0`，总分 **`9 + 4 + 2 = 15`**；而三组的通用跃迁规则均仅带 `{ leap: LEAP_*, voice: ... }, pri: 0`，总分 **`10 + 4 = 14`**！
  - 结果：**白沉霜**（`#12`）、松风道人、凌霜教习、铁震岳、苏晚词、黑风悍匪、寒岭匪首等 50 余名 NPC 在玩家携 `LEAP_REALM_TOP` / `LEAP_REALM_BAND` / `LEAP_CUSTOM_WEAPON` 复战开局（`os` / `od`）时，`15 > 14`，全部只播平淡复战台词，通用 `leap` 规则完全无法触发！机检 `L4.2` 仅测了带 `npc: +16` 专属规则的周教头，因而漏检。
- **最小修复方案**：
  - Squad B / C / D 全部通用 `*_leap_*` 规则统一提升至 **`pri: 2`**（`10 + 4 + 2 = 16 > 15`），使单次触发、战后清零的珍稀跃迁震惊严格压过常规复战台词（附带：Squad A 的兜底 `fb_leap_*` 保持 `pri: -1` 不变，继续作为低层兜底）。

---

### P0-3：`leap` 谓词数组合写触发严重“事实幻觉 OOC”（赤手被夸百炼神兵、中阶被尊返璞宗师、神兵被写成“练成”）

- **责任组**：**Squad C + Squad D**
- **精确位置**：
  - Squad D：[banter_voices_villain.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_villain.yaml#L1175-L1183)（`d_leap_weapon_cross_villain`）与 [L1156-L1166](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_villain.yaml#L1156-L1166)（`d_leap_top_band_villain`）
  - Squad C：[banter_voices_jianghu.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L987-L994)（`c_zhou_leap_band`）与 [L1096-L1102](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L1096-L1102)（`c_yu_leap_top`）
- **实证复现**：
  1. `d_leap_weapon_cross_villain` 使用 `leap: [LEAP_CUSTOM_WEAPON, LEAP_CROSS_SECT]`（OR 匹配），但台词同时断言两者：`"竟连剑炉神兵与他派绝学都练成这般火候！"` / `"这等兵刃锋芒与异派绝招，简直闻所未闻！"`。赤手空拳玩家仅触发 `LEAP_CROSS_SECT`（`ms_shock`）时被反派对着空手喊“兵刃锋芒 / 剑炉神兵”，单派持神兵玩家被凭空安上“他派绝学”，且“练成神兵”本身不通顺。
  2. `d_leap_top_band_villain` 使用 `leap: [LEAP_REALM_TOP, LEAP_REALM_BAND]`，却在台词中写 `"这股返璞归真的威压……比上次可怕十倍！"` / `"怎的成了绝世高人！"`。中阶玩家（如刚升入二档大境触发 `LEAP_REALM_BAND`）被误称“返璞归真”。
  3. `c_zhou_leap_band` 使用 `leap: [LEAP_REALM_BAND, LEAP_CUSTOM_WEAPON]`，第 2 句为 `"好一口百炼锋芒与浑厚内劲，比当年强百倍！"`。从未踏足剑炉、徒手归馆的早期玩家触发 `LEAP_REALM_BAND` 时被周教头凭空夸赞“百炼锋芒”。
  4. `c_yu_leap_top` 使用 `leap: [LEAP_REALM_TOP, LEAP_CROSS_SECT, LEAP_CUSTOM_WEAPON]`，唯一台词为 `"气血收放返璞归真，{addr}已成一代武林大宗！"`。中阶玩家仅凭换上自铸兵器或使出跨派招式即被余沧澜封为“返璞归真一代大宗”。
- **最小修复方案**：将以上 4 条全部按单个 `leap` 类型拆分（`LEAP_REALM_TOP`、`LEAP_REALM_BAND`、`LEAP_CUSTOM_WEAPON`、`LEAP_CROSS_SECT` 严格一一对应，绝不在 OR 数组里写跨条件事实），并消除“练成神兵”语病。

---

### P0-4：`stages` 混写开战/战中/战后阶段，造成“打完邀战”“已饶命仍求饶”等时空错乱 OOC

- **责任组**：**Squad C**
- **精确位置**：
  - [banter_voices_jianghu.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L1287-L1303)（`c_teacher_grad_jianghu`、`c_former_master_jianghu`）
  - [banter_voices_jianghu.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L1033-L1040)（`c_chen_bounty_hero`）、[L1088-L1095](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L1088-L1095)（`c_yu_former_master`）、[L1026-L1032](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L1026-L1032)（`c_sun_victor_leap`）
  - [banter_voices_jianghu.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L700-L737)（`c_civ_wang_apo_end`、`c_civ_pawn_boss_end`、`c_civ_liu_sanniang_end`）
- **实证复现**：
  1. **开战与战后混池（`stages: [os, esw]`）**：
     - `c_teacher_grad_jianghu` 混入开战句 `"你既已出师，放开手脚与为师痛快印证一番！"` 与战后句 `"好！青出于蓝，为师看着心里痛快！"`，导致切磋胜出（`esw`）收招后仍邀战、开战（`os`）未动一招先夸赢了；
     - `c_former_master_jianghu`、前师 `c_yu_former_master`、`c_chen_bounty_hero` 均在 `esw`（已分胜负收招后）以高分胜出并吐出 `"快亮出新招给{self}瞧瞧！"` / `"快让{self}见识你的新绝艺！"` / `"{self}荣幸领教！"`；
     - `c_sun_victor_leap`（`stages: [os, ms_shock]`）会在战中惊变（`ms_shock`）吐出刚照面寒暄 `"又逛集市啦，再来两下！"`。
  2. **安平 3 位良民求饶与饶命混池（`stages: [edp, eds, edw]`）**：
     - `c_civ_wang_apo_end` / `c_civ_pawn_boss_end` / `c_civ_liu_sanniang_end` 权重达 `37`（`pri: 9`），覆盖了通用良民的 `c_civilian_edw_eds`（`"多谢{addr}饶命！"`），导致玩家在生死抉择点完**“饶他一命”（`eds`）**后，王阿婆/钱掌柜/柳三娘仍在重复未决前的求饶句 `"饶过老婆子这条老命吧！"` / `"饶命！柜上碎银都好说，莫伤小的性命！"`。
- **最小修复方案**：
  1. 将 4 条 `[os, esw]` 规则拆分为各自独立的 `os` 规则与 `esw` 规则；`c_sun_victor_leap` 仅保留 `stages: [os]`（`c_shen_escort_hero` L1055 同步拆清更稳）。
  2. `c_civ_wang_apo_end` / `c_civ_pawn_boss_end` / `c_civ_liu_sanniang_end` 改为仅 `stages: [edp]`（使 `eds`/`edw` 自然回落至 `c_civilian_edw_eds` 致谢饶命，或各自单补 1 条 `eds/edw` 谢恩逃离句）。

---

### P0-5：正道同门被杀复仇决斗（`ally_killed`）误配 `m: calm`，拼出「从容含笑 / 淡然一笑」讨血债的严重 `pose × mood` 情绪崩坏

- **责任组**：**Squad B**
- **精确位置**：
  - [banter_voices_orthodox.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_orthodox.yaml#L1573-L1579)（`b_rel_ally_killed_orthodox`）
  - 同源蔓延：[banter_voices_orthodox.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_orthodox.yaml#L1101-L1112)（`b_recog_victor_orthodox_duel`，`stages: [od], m: calm`）
- **实证复现**：
  - `b_rel_ally_killed_orthodox`（`stages: [od], mode: duel`）覆盖 `v_grandmaster` / `v_scholar_gentle` 等 5 声线并指定 `m: calm`。而 `v_grandmaster.poses.calm`（[L7](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_orthodox.yaml#L7)）包含 **`淡然一笑`**，`v_scholar_gentle.poses.calm`（[L347](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_orthodox.yaml#L347)）包含 **`从容含笑`** 与 **`温言拱手`**。
  - 实机拼接产出：
    > `鹤亭道人淡然一笑：「玄微掌门命丧你手，今日定要讨个说法！」`
    > `侍墨清墨从容含笑：「李清漪阁主命丧你手，今日定要讨个说法！」`
  - 同理，`b_recog_victor_orthodox_duel` 在生死决斗开局喊 `"明知你是劲敌，今日唯有倾尽全力一搏！"` 也会配上 `淡然一笑` / `从容含笑` / `温言拱手`。
- **最小修复方案**：按声线拥有的合法 `mood` 键拆写——`v_grandmaster` / `v_frost_blade` 在 `ally_killed` 与复战决斗改用 `m: fierce`；`v_scholar_gentle` 改用 `m: wary`；`v_zen_monk` / `v_artisan_steady` 省略 `m`（或单列无笑意姿态），彻底杜绝血仇决斗配笑脸。

---

## 三、P1 显著体验与文学质量缺陷清单（4 项，必改清零）

### P1-1：60 条盲审直接暴露的“生死决斗请先赐招”语域串味 + 4 角色复读撞句 + 吞没驻颜识破反馈

- **责任组**：**Squad C**（主责）+ **Squad B / Squad A**（同源清理）
- **精确位置**：
  - Squad C：[banter_voices_jianghu.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L1347-L1354)（`c_high_sight_jianghu`）及 [L1361-L1375](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L1361-L1375)（`c_rel_master_beaten_jianghu` / `c_rel_rival_ally_jianghu`）
  - Squad B：[banter_voices_orthodox.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_orthodox.yaml#L1170-L1177)（`b_unfat_mature_orthodox`）
  - Squad A：[banter_core.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_core.yaml#L857-L864)（`fb_unfathomable_sight`）及 [L741-L748](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_core.yaml#L741-L748)（`fb_rel_event_master`）
- **实证复现（直接出自 60 条盲审样本）**：
  - `#25 [钓叟老沈/od]` `钓叟老沈神态洒脱：「少侠气机如渊、深不可测，请先赐招！」`
  - `#57 [陆小胖/od]` `陆小胖从容抱拳：「少侠气机如渊、深不可测，请先赐招！」`
  - `#39 [韩千刃/os]` `韩千刃豪气干云：「高人气机如渊、深不可测，请先赐招！」`
  - `#49 [苏晚词/os]` `苏晚词英姿飒爽：「高手气机如渊、深不可测，请先赐招！」`
  - 问题三合一：① **决斗语域崩坏**：`钓叟老沈`（64 岁）与 `陆小胖`（20 岁无切磋渡口少年）被强开生死决斗（`od`）时，竟`神态洒脱`/`从容抱拳`地请对方`先赐招`；② **6.7% 高频罐头撞句**：3 大高频声线共享仅 2 句，在 60 样本中连撞 4 次一字不差（`b_unfat_mature_orthodox` 在 `#33` 松风道人 / `#47` 梅婆婆中也双撞且 `od` 决斗配 `含笑赞叹` + `请赐招`）；③ **吞没驻颜爽点**：`c_high_sight_jianghu` 把 `see_through_ageless` 塞进同一数组，导致江湖豪侠/游侠/女侠识破玩家驻颜不老时只字不提容颜驻龄。
- **最小修复方案**：
  - Squad C 将 `c_high_sight_jianghu` 拆为：① `c_ageless_jianghu`（专写识破驻颜惊叹，3~4 句，区分 `os`/`od`）；② `c_unfat_jianghu_spar`（仅 `os`，`m: calm`，扩至 4 句避免撞句）；③ `c_unfat_jianghu_duel`（仅 `od`，无 `m: calm`，写戒备凝重语域，禁用“请先赐招”）。同步将 `c_rel_master_beaten_jianghu` / `c_rel_rival_ally_jianghu` 区分 `os`/`od` 或去掉 `od` 上的 `m: calm` 与“讨教/领教”切磋味。
  - Squad B 将 `b_unfat_mature_orthodox` 拆为 `os`（保留雅致请招）与 `od`（去 `含笑赞叹` 与“赐招”，换肃然迎战）。
  - Squad A 将 `fb_unfathomable_sight` 与 `fb_rel_event_master` 拆出 `os`/`od`，确保 `od` 兜底不吐“请先赐招”。

---

### P1-2：非视觉评语 `颇为托大` 混入 `poses` 姿态槽，并打包清零全语料 6 处错别字/生造语病/出戏词

- **责任组**：**Squad C / Squad B / Squad S / Squad D**
- **精确位置与实证**：
  1. **Squad C — [banter_voices_jianghu.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L11)**（盲审 `#24` 陈捕头、`#52` 南疆义士）：`v_bold_hero.poses.cocky` 第 3 项为 **`颇为托大`**。该词属叙述者抽象评价而非具象肢体/神情，接在人名后机械感重（`陈捕头颇为托大：「……」`），建议替换为 `昂首抱臂` / `扬眉哂笑` 等可视化姿态。
  2. **Squad B — [banter_voices_orthodox.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_orthodox.yaml#L19)**：`v_grandmaster.slots.os` `"武道切磋贵在印证，{addr}莫必拘礼。"` -> 生造词 **`莫必`**（杂糅“莫要”与“不必”），改为 **`不必拘礼`** 或 **`莫要拘礼`**。
  3. **Squad S — [social_out_of_combat.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml#L1539)**：`look_underestimate_youth` `"斜睨你年轻面孔，眼底满是轻漫。"` -> 错别字 **`轻漫`**（同文件 L1528 为 `轻慢`），改为 **`轻慢`**。
  4. **Squad S — [social_out_of_combat.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml#L778)**：`talk_ruffian_victor` `"{self}有眼不识泰山，求{addr}高抬贵手绕过这回。"` -> 错别字 **`绕过`**，改为 **`饶过`**。
  5. **Squad S — [social_out_of_combat.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml#L1197)**：`talk_heifeng_chief_victor` `"绿林道上败了便是败了，{self}认你{addr}是个真强敌！"` -> 称谓碰撞 **`认你{addr}`**（展开成 `认你少侠是个真强敌` / `认你高手是个真强敌`），删去 `你` 改为 **`认{addr}是个真强敌！`**。
  6. **Squad D — [banter_voices_villain.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_villain.yaml#L1573)**：`d_bounty_r_ms_shock_fame` `"早知是{fameName}追缉，逃到天涯也躲啊！"` -> 缺字别扭，改为 **`早知是{fameName}追缉，逃到天涯也得躲！`**。
  7. **轻微出戏词顺手清零**：Squad C [banter_voices_jianghu.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L461) 周教头 `"潜能练扎实了再来"` -> 改 **`根底打扎实了再来`**（去系统栏数值词）；Squad D [banter_voices_villain.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_villain.yaml#L786) 守碑雪豹 `"已无战力。"` -> 改 **`已无力再战。`**（更武侠白描）。

---

### P1-3：`c_unarmed_admire_jianghu` 在空手切磋开战阶段劫持严紫电、余沧澜、周教头专属开战声线

- **责任组**：**Squad C**
- **精确位置**：[banter_voices_jianghu.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_jianghu.yaml#L1355-L1360)（`c_unarmed_admire_jianghu`）
- **实证复现（盲审 `#40` 实录 + [banter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/banter.ts#L187-L190)）**：
  - 盲审 `#40 [严紫电/os]`：`严紫电：「竟敢赤手空拳迎兵刃，好胆魄！」`
  - 因 `c_unarmed_admire_jianghu` 包含 `stages: [os, mh]` 且得分 `voice:4 + unarmed:3 + mode:2 = 9 >= 8`（`pri: 0`），按引擎优先级直接压过 L2 `overrides`！凡是玩拳脚（空手流）的玩家去切磋持兵名宿 **严紫电**、**余沧澜**、**周教头**，开战（`os`）100% 永远只会弹出这一条无姿态、无声线特征的单句复读，三位名宿精心撰写的镇远重刀/赤莲重杖/武馆开战词全部被淹没。
- **最小修复方案**：对齐 Squad B 的 `b_unarmed_orthodox_mh`，将 `c_unarmed_admire_jianghu` 改为仅 **`stages: [mh]`**（空手重创持兵敌时触发战中赞叹，绝不劫持开战名宿声线）。

---

### P1-4：`look_sense_unease_armed` 按声线硬写“握刃 / 按住兵柄”，导致 12 名无兵器 NPC 人物抽屉穿帮

- **责任组**：**Squad S**
- **精确位置**：[social_out_of_combat.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml#L1582-L1591)（`look_sense_unease_armed`）
- **实证复现**：
  - `look_sense_unease_armed` 面向 7 大武人声线（含 `v_jianghu_ranger` / `v_bold_hero` / `v_venom_sinister` / `v_heroine_swift` 等），内含 `"见你驻步，握刃的手微微一紧。"` 与 `"眉头微皱，掌心已悄然按住兵柄。"`。
  - 核查 `wuxia-world.bundle.json` 全部 63 名静态 NPC 的 `combat_stats.equipped_weapon_id`，这 7 声线中有 **12 名 NPC 未装备任何兵器**，包括渡口少年 **`陆小胖`**、垂钓老者 **`钓叟老沈`**、摇扇行商 **`沈少游`**、使银针的 **`阎九针`**、徒手 **`孙二屠夫`** / **`陈捕头`** / **`苏晚词`** / **`沉渊`** / **`霜狼毒手`** 等。打开人物抽屉看到陆小胖或钓叟老沈“掌心已悄然按住兵柄”，属于明显细节穿帮。
- **最小修复方案**：将上述 2 条硬写兵器词的 `look_suffix` 改为不依赖兵器的武人戒备微动作（如 `"见你驻步，指节暗自扣紧成势。"` / `"眉头微皱，暗暗沉腰提气戒备。"`），保持严格 `8~14` 汉字，一次覆盖全 7 声线且零穿帮。

---

## 四、P2 锦上添花建议清单（5 项，不阻断签字）

1. **`P2-1`（Squad D / B — `pose × line` 轻微双笑/双诵复读）**：`v_fierce_bandit.poses.cocky` 4 个姿态全部带“笑”（`横眉冷笑|仰天狂笑|抱臂嗤笑|咧嘴狞笑`），遇 `esl` 首句 `"哈哈，就这点本事也敢来挑衅？"` 必然 100% 出现“笑+哈哈”叠词；同理 `v_venom_sinister.cocky` `阴恻发笑` + `"嘿嘿"`、`v_zen_monk.calm` `垂目诵佛` + `"阿弥陀佛"`。建议为 `v_fierce_bandit.cocky` 替换 1~2 个无“笑”姿态（如 `抱臂斜睨` / `挑眉俯视`）增加变化度。
2. **`P2-2`（Squad S — 战外 `talk_open` 细节打磨）**：
   - `talk_pawn_boss_grand`（[L1279](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml#L1279)）将 `d_morals_evil` 与 `d_morals_hero` 合池，魔道大凶有 25% 概率被钱掌柜称作 `"名门雅客"`，建议移出 `d_morals_evil` 或改为中性奉承；
   - `talk_guixu_mingxin_deed`（[L1252](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml#L1252)）将 `d_six_steles` / `d_guixu_clear` 与 `d_morals_evil` 合池，非魔道玩家在归墟古坛与明心禅师交谈可能触发 `"杀念缠身"`，建议限定 `morals: evil` 才出魔劫台词；
   - `talk_xie_steles`（[L1097](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml#L1097)）与 `talk_xie_grad`（[L1069](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml#L1069)）各有一处硬写 `我`，可顺手统一为 `{self}`（`本座`）。
3. **`P2-3`（Squad D — 守碑雪豹三层池重复）**：`v_beast.slots`、`overrides.npc_p2_lingxue_leopard` 与 `d_beast_*`（`pri: 10`）存在 10 组完全重复句子，不影响运行正确性但略占打包字节，后续可顺手精简或扩变体。
4. **`P2-4`（Squad B — 白沉霜现役师徒称谓韵味）**：`b_teacher_baichenshuang_os/esw`（[L1312,L1322](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_voices_orthodox.yaml#L1312-L1322)）使用 `为师` 合法合礼，但以白沉霜极冷人设，若改回 `我`（如 `"雪岭剑路容不得虚浮，让我验你锋芒。"`）会更具冰霜辨识度。
5. **`P2-5`（Squad C / D — 专属复战规则对 `leap` 的局部高分压制）**：在 `P0-2` 将通用 `*_leap_*` 提至 `pri: 2`（16 分）后，以下 6 位自带 `npc + percept: recognize_victor` 专属复战规则的名宿仍以 `26~29` 分在 `os/od` 压过通用跃迁：`沈少游`（`c_shen_victor`）、`疤面恶徒`（`d_ruffian_rematch`）、`阎九针`（`d_yan_rematch`）、`谢无影`（`d_xie_rematch`）、`霜狼毒手`（`d_shuanglang_rematch`）、`黑风总舵主`（`d_heifeng_boss_rematch`）。建议至少为 **谢无影、黑风总舵主、沈少游** 补 1 条 2 句的专属 `npc + leap` 规则，让 22 名宿的跃迁记忆 100% 无死角。

---

## 五、返工派单速查表（按写手组隔离，零文件冲突）

| 写手组 | 独占 YAML | 本轮必改 P0 / P1 清单 |
|---|---|---|
| **Squad S** | `social_out_of_combat.yaml` | `P0-1`（`talk_deed_liuling_villain`、`talk_victor_fear` 防误伤谢无影/阎九针/良民自称）+ `P1-2`（`轻漫->轻慢`、`绕过->饶过`、`认你{addr}->认{addr}`）+ `P1-4`（`look_sense_unease_armed` 去“握刃/兵柄”防 12 无兵 NPC 穿帮） |
| **Squad A** | `banter_core.yaml` | `P1-1`（拆分 `fb_unfathomable_sight` 与 `fb_rel_event_master` 的 `os`/`od`，确保 `od` 不含“请先赐招”） |
| **Squad B** | `banter_voices_orthodox.yaml` | `P0-2`（全部通用 `b_leap_*` 提 `pri: 2` 解除 `recognize_victor` 遮蔽）+ `P0-5`（`b_rel_ally_killed_orthodox` 与 `b_recog_victor_orthodox_duel` 禁配含笑 `m: calm`）+ `P1-1`（拆分 `b_unfat_mature_orthodox` 的 `os`/`od`）+ `P1-2`（`莫必拘礼->不必拘礼`） |
| **Squad C** | `banter_voices_jianghu.yaml` | `P0-2`（全部通用 `c_leap_*` 提 `pri: 2`）+ `P0-3`（拆分 `c_zhou_leap_band`、`c_yu_leap_top` 的 OR 数组幻觉）+ `P0-4`（拆分 4 条 `[os,esw]`、`c_sun_victor_leap`、`c_civ_*_end` 仅留 `edp`）+ `P1-1`（拆分并扩写 `c_high_sight_jianghu` 与 `c_rel_*_jianghu`）+ `P1-2`（替换 `颇为托大` 与 `潜能`）+ `P1-3`（`c_unarmed_admire_jianghu` 仅留 `mh`） |
| **Squad D** | `banter_voices_villain.yaml` | `P0-2`（全部通用 `d_leap_*` 提 `pri: 2`）+ `P0-3`（拆分 `d_leap_weapon_cross_villain`、`d_leap_top_band_villain` 的 OR 数组幻觉并修“练成神兵”）+ `P1-2`（修 `逃到天涯也躲啊` 与 `已无战力`） |

---

## 六、R1 签字归档

R1 阶段签发 `WAVE2-SIGN-OFF: FAIL (P0=5, P1=4, P2=5)`（#1355），5 组写手已于 `#1357..#1361` 完成纯 YAML 隔离修复，Squad S 已于 `#1363` 完成统一重编与 14 项全量门禁复跑。

---

## 七、R2 独立复审闭环核验（全量一手实证）

针对 R2 最新编译产物 `packages/content-schema/dist/wuxia-world.bundle.json`（`2,856` 条模板+姿态、`world_gzip9 = 211,651 B / 206.69 KiB`）与最新刷新落盘的 60 条盲审样本 `wave2-blind-sample-60.txt`，已完成逐项一手复验：

### 7.1 R1 全部 5 项 P0 + 4 项 P1 + 5 项 P2 闭环核查表

| 编号 | 复验项 | R2 一手实测证据 | 结论 |
|---|---|---|---|
| **`P0-1`** | `talk_open` `self: 小的` 误伤高阶名宿与良民 | 全库 `self: 小的` 仅余疤面恶徒 3 条专属规则；实测打分：谢无影+六岭命中 `talk_xie_liuling(29)`（`"黑风总舵折于你手，东海暗潮亦有所闻。"`）、阎九针命中 `talk_yan_jiuzhen_liuling(29)`（保 `阎某`）、沉渊命中 `talk_deed_liuling_shadow(17)`、王阿婆/顾先生落败胆寒命中 `talk_victor_fear_civilian(29)`（保 `老婆子`/`老夫`） | **已闭环** |
| **`P0-2`** | 通用 `LEAP_*` 被 `recognize_victor`（15 分）遮蔽 | 三组通用 `*_leap_*` 均提至 `pri: 2`（16 分 > 15 分，`d_leap_cross_sect_villain` `pri: 5`）；实测白沉霜、松风道人、铁震岳、苏晚词、黑风悍匪复战遇跃迁 100% 优先命中 `LEAP_*` 规则 | **已闭环** |
| **`P0-3`** | `leap` OR 数组幻觉与“练成神兵”语病 | 全库 `when.leap` 数组长度 `>1` 的规则数 **`= 0`**，`see_through_ageless` 与他态混写的规则数 **`= 0`**，全库“练成神兵”命中 **`= 0`** | **已闭环** |
| **`P0-4`** | 阶段混池（`[os,esw]` / `[os,ms_shock]` / 良民 `[edp,eds,edw]`） | 全库 `[os/od, e*]` 跨开战与战后混池数 **`= 0`**；王阿婆/钱掌柜/柳三娘拆清 `c_civ_*_edp`（仅 `edp` 求饶）与 `c_civ_*_eds`（`eds/edw` 谢恩退避） | **已闭环** |
| **`P0-5`** | 正道 `ally_killed` / 复战决斗误配含笑 `m: calm` | 拆为 `b_rel_ally_killed_{fierce,wary,solemn}` 与 `b_recog_victor_{fierce,wary,solemn}_duel`，`v_grandmaster.respect` 与 `v_scholar_gentle.respect` 同步去笑词，血仇/生死决斗笑脸 `= 0` | **已闭环** |
| **`P1-1`** | 盲审 `#25/#57` 决斗喊赐招 + 4 角色撞句 + 吞驻颜 | R2 60 样本实录：`#25` 钓叟老沈(`od`) -> `「来者气机深不可测，老朽今日唯有倾力死战！」`、`#57` 陆小胖(`od`) -> `「来者气机深不可测，我今日唯有倾力死战！」`、`#39` 韩千刃(`os`) / `#49` 苏晚词(`os`) 恢复驻颜赞叹、`#33` 松风道人 / `#47` 梅婆婆焕新且 `b_unfat_mature_orthodox_od` 零赐招、`banter_core` 7 组 `[os,od]` 全部拆清 | **已闭环** |
| **`P1-2`** | `颇为托大` 姿态 + 6 处错病/出戏词 | R2 盲审 `#24` 陈捕头 / `#52` 南疆义士均已变为 `昂首抱臂`；全库 2,856 项扫描 `莫必 / 轻漫 / 绕过这回 / 认你{addr} / 也躲啊 / 潜能 / 已无战力 / 心法 / 周天` 全部 **`= 0`** | **已闭环** |
| **`P1-3`** | 空手切磋 `c_unarmed_admire_jianghu` 劫持严紫电/余沧澜/周教头 `os` | 已改为仅 `stages: [mh]`；R2 盲审 `#40` 恢复 `严紫电抱拳立定：「北境风烈，正适合与少侠痛快拆上几十合！」` | **已闭环** |
| **`P1-4`** | `look_sense_unease_armed` `握刃/兵柄` 穿帮 12 无兵 NPC | 全库 `look_suffix` 扫描 `握刃 / 兵柄` **`= 0`**，已改为通用武人肢体戒备白描 | **已闭环** |
| **`P2-1..5` + Shot 5** | 全部 5 项 P2 润色 + `#1354` `look_rel_master_beaten` | `v_fierce_bandit`/`v_venom_sinister`/`v_zen_monk` 去叠词完成；钱掌柜魔道/归墟明心魔道/谢无影自称统一完成；雪豹三层去重完成（0 逐字重复）；白沉霜 `为师->我` 完成；沈少游/孙二/严紫电/谢无影/黑风总舵主/疤面恶徒/阎九针/霜狼毒手均补齐专属单 `leap` 规则；`look_rel_master_beaten`（`pri: 9`）与 `look_rel_ally_killed`（`pri: 10`）文辞贴切无穿帮 | **全部超额闭环** |

### 7.2 仅记录不阻断的极微末观察（0 P0 / 0 P1）

- `c_act3_shrewd_duel_collapse`（`banter_voices_jianghu.yaml`，仅作用于 `v_market_shrewd` 2 名滑头悬赏犯 `独行鼠` / `采花贼` 惊变态）仍带 `stages: [edp, eds]`，在极少见“惊变后选饶命”时第 2 句略偏求饶口吻；因不涉及静态 NPC 与良民且符合滑徒滑稽求饶基调，不构成 P0/P1，留作后续小版本随手微调项即可。

---

## 八、最终签字

**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0)`**

Wave 2 全部 6 份 YAML 分片（`2,856` 条模板+姿态）已通过独立文学盲审、Anti-OOC 语义核验与引擎权重实测，360px 节奏克制、武侠声线分明、四幕反转与五类跃迁闭环完整，**准予封单进入 Wave 3 实机视觉验收与发版阶段**。
