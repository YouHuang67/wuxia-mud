# 《武侠文字坛》v1.0.0 Wave C 独立领域/数值/玩法审查报告（cr-domain）

- 审查范围：`20261230_v100_content_pack3_finale`（`content/bundles.yaml`、`content/packs/pack3_jianghu_finale/*.yaml`、`packages/content-schema/dist/wuxia-world.bundle.json`、`scripts/check-balance.mjs`、`packages/content-schema/tests/pack3-world44-bundle.test.ts`、`packages/engine/tests/pack3-finale-integration.test.ts`）
- 审查角色：`cr-domain`（独立领域还原、数值平衡与玩法闭环对抗审查员，100% 只读源码与内容）
- 审查方法：逐份通读全部 13 份 Pack 3 YAML、全量复跑官方门禁与 `scripts/check-balance.mjs`、编写独立对抗探针（`v100_waveC_probe.ts` / `v100_waveC_probe2.ts`）开展全量 31 条传闻生命周期审计、82 件物品递归可达性审计、引擎 `exp >= floor(lv^3/10)` 法定等级门控核验与分门派/分武器/含空手独立蒙特卡洛实战复测。

---

## Round 1 独立对抗审查（2026-12-30）

### 1. 结论摘要

- **Round 1 裁定：`CHANGES_REQUESTED`**
- **缺陷统计：`P0 = 0`，`P1 = 3`，`P2 = 3`**
- **总体评价**：Wave C 宏观交付质量非常扎实——精确达成 **44 节点 / 11 区域 / 9 轻功锚点 / 59 NPC（全图单房 `<= 3`）/ 49 纯武侠武学 / 82 物品（递归检查 0 孤儿物品）/ 14 关键信物（全带 `dedup_key`）/ 59 对话**；`anping-demo` 比特级冻结（`9a356704a90a…`）、冻区 `0` 改动、GNU `gzip -9 = 114,740 B <= 262,144 B`（`112.05 KiB`）、`[V1-REC-01]` 花间阁女限严格只挂 `join_sect`（男客可自由进芳华雅阁切磋李清漪取碑）、归墟三结局 `morals` 全分割精确互斥且支持通关后自由游历、两大终局 Boss 在 8 套流派（含空手拳与非自铸静态兵刃）带 3 药下均可稳定取胜（`71%~100%`）。
- **但独立对抗探针实弹复现了 3 项实质 `P1` 缺陷（均 100% 落在 Wave C `--scope` 内，无需动引擎或冻区）**：
  1. **`V100-WC-D1-01`（P1）**：六派掌门「实战夺碑（`duel`）」通路因非可杀 NPC 战利直接掉落玄岳古碑，导致 `claim_stele_*` 选项立即隐藏，**全部 6 条 `rumor_p3_stele_*` 永久悬空成为幽灵传闻，且倒扣 `+1200 exp / +800 pot` 结案奖励**；
  2. **`V100-WC-D1-02`（P1）**：`rumor_p3_mingxin_guixu`（正道/自在通关后永不结案）与 `rumor_p3_q10_gold_scale`（玩家按对话引导选择自服唯一一粒【九转培元丹】后永不结案）两条传闻存在**正常玩法下的永久幽灵死链**；
  3. **`V100-WC-D1-03`（P1）**：`scripts/check-balance.mjs` 在 `buildPlayer` 中绕过了引擎 `exp >= floor(lv^3/10)` 法定武学等级上限（且对六岭六寨主以无内伤 `spar` 代替真实 `duel`），**直接掩盖了剑炉试炼【沈青霜】在公告门槛 `15 万经验（法定上限 114 级）` 下 5/7 门派胜率仅 `10%~45%` 的真实数值墙**。

---

### 2. 已核验通过项（一手实测证据）

| 核验维度 | 实测结果 | 一手证据 |
| :--- | :--- | :--- |
| 冻区零漂移 & 18 文件卫生 | PASS（`FROZEN_CONTENT_DIFF=0`，18/18 文件 UTF-8 无 BOM、纯 LF、0 Emoji） | `git diff -- content/core content/packs/anping_demo content/packs/anping_town content/packs/pack2_sects packages/content-schema/dist/anping-demo.bundle.json` 空；`anping-demo` `sha256=9a356704a90a3ed8988cb0eeeb31a0579fde4d2521ef63366c52f83e7340320b` |
| 全图量级 & 体积预算 | PASS（`44` 节点 / `11` 区域 / `9` 锚点 / `59` NPC / `49` 武学 / `82` 物品 / `14` 信物 / `59` 对话） | `wuxia-world.bundle.json` `sha256=1585676af03aa0bf3892140a3066be8dcf88908d2bfc2e20d7693e5fe200e4b8`，原文 `796,744 B`，GNU `gzip -9 = 114,740 B <= 262,144 B` |
| 编译门禁 / 净室 / 零图形 / 测试 | PASS（`content:lint` 0 err/warn；`cleanroom 0/139`；`zero-graphics 0/94`；`vitest 30+99+7` 全绿；`4/4 typecheck` & `eslint` 全绿） | WSL 全链路独立复跑退出码 `0` |
| `[V1-REC-01]` 花间阁性别红线 | PASS（`join_huajian` / 升拜仅限女；`huajian_path/pavilion/chamber` 出口与李清漪切磋/对决/取碑均无性别限制） | [map_huajian.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/map_huajian.yaml)、[dialogues_sects.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_sects.yaml#L305-L370) |
| 82 件物品递归可达性 | PASS（含 `random_branch` 垂钓后 `0` 孤儿物品，全 5 部逍遥秘籍受 Gate-M3 保护且文案均提示“逍遥散人”） | `v100_waveC_probe2.ts` Section 4：`True orphan items: 0` |
| 六派一代防断学 & 纯武侠门禁 | PASS（花间梅婆婆 / 赤莲方执事 / 玄影沉渊均无 `teacher == self` 断学锁；0 magic / 0 MP / 0 food / 0 water；长鞭全 `generic`） | [npcs.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/npcs.yaml)、[skills.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/skills.yaml)、[items.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/items.yaml) |
| 归墟双 Boss 全 8 流派独立通关性 | PASS（含空手拳与静态兵刃！带 3 盒生肌玉露膏：`黑衣剑尊` 全 8 流派 `100%`（`8.0~15.4r`）；`明心禅师` 自铸 `120` 攻 `79%~100%`、静态兵刃 `63%~100%`） | `v100_waveC_probe.ts` Section 7A（每流派 24 场独立实测，合计 1,152 场） |
| 终局 `morals` 全分割 & 通关后自由游历 | PASS（`>=160` 正道 / `100..159` 自在 / `<100` 入魔，归墟古坛双 Boss `spawn_condition` 精确互斥，通关可随时 `out` 退回南疆驿道） | [map_south_frontier.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/map_south_frontier.yaml#L54-L74)、[npcs.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/npcs.yaml#L1640-L1759)、[dialogues_finale.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_finale.yaml#L222-L362) |

---

### 3. 详细缺陷清单（Round 1）

#### [V100-WC-D1-01] `P1`（玩法/任务闭环缺陷）六派掌门「实战夺碑（`duel`）」双通路导致全部 6 条 `rumor_p3_stele_*` 永久幽灵悬空并倒扣结案奖励

- **责任文件**：
  - [patches.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/patches.yaml#L20-L159)
  - [dialogues_sects.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_sects.yaml#L329-L361)（李清漪）、[dialogues_sects.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_sects.yaml#L662-L694)（余沧澜）、[dialogues_sects.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_sects.yaml#L965-L997)（谢无影）
  - 对照引擎机制：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1538-L1546)
- **一手复现证据**：
  - 6 位掌门均为 `killable: false` 且配置了 `drops: [{ item_id: key_p3_stele_*, chance: 1.0 }]`。
  - 当玩家先点击「叩问【XX玄岳碑】托付之约」（写入 `rumor_p3_stele_*`，状态 `active`），再选择「以实战全力印证夺碑（不伤性命）」（`mode: duel`）并获胜时，引擎 `combat.ts#L1545` 会立刻执行 `grantDuelRewardsInPlace` 将 `key_p3_stele_*` 放入 `state.keyCollectibles`。
  - 此时玩家回对话想结案，但 6 位掌门的 `claim_stele_*` / `p3_claim_stele_*` 选项均把可见性锁死在 `visibility_condition: { not: { type: has_key_item, item_id: key_p3_stele_* } }`，选项**直接永久消失**。
  - 独立探针实弹输出（`v100_waveC_probe.ts` Section 4A）：
    `[4A Duel-Stele Ghost Rumor] before=active, hasStele=true, afterDuel=active, claimAccepted=false, expDelta=0`
  - 结果：选择更高风险的「实战夺碑」反而导致**全部 6 条 `rumor_p3_stele_*` 永久卡死为 `active` 幽灵传闻**，并倒扣总计 `6 × (1200 exp + 800 pot) = 7200 exp / 4800 pot` 的托碑结案奖励。
- **修复建议与验收标准**：
  1. 将 6 位掌门 `p3_claim_stele_*` / `claim_stele_*` 的 `visibility_condition` 改为 `not: { type: flag, key: flag_p3_stele_<sect>_claimed, value: true }`，并在其 `effects` 中写入 `{ type: set_flag, key: flag_p3_stele_<sect>_claimed, value: true }`（由于 6 块古碑均有 `dedup_key`，`give_item` 重复执行会自动去重绝不发重；无论玩家走 `spar` 还是 `duel`，均可在胜出后正常领取 `+1200 exp / +800 pot` 并彻底 `resolve_rumor`）；同时 `p3_ask_stele_test_*` / `ask_stele_*` 可见条件改为 `not: { type: flag, key: flag_p3_stele_<sect>_claimed, value: true }` 且 `not: has_key_item`。
  2. 在 [pack3-finale-integration.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/pack3-finale-integration.test.ts) 新增回归断言：验证 `ask_stele -> duel -> 胜出拿到 drops 古碑 -> claim_stele` 仍可接通，且 `rumor_p3_stele_*` 变为 `resolved`、`exp +1200 / pot +800` 正常到账、古碑零重复。

---

#### [V100-WC-D1-02] `P1`（传闻与奇遇闭环缺陷）两条 Pack 3 传闻存在正常玩法下的永久幽灵死链：`rumor_p3_mingxin_guixu` 与 `rumor_p3_q10_gold_scale`

- **责任文件**：
  - [patches.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/patches.yaml#L274) 与 [dialogues_finale.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_finale.yaml#L244-L280)
  - [map_xuanying.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/map_xuanying.yaml#L44) 与 [dialogues_sects.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_sects.yaml#L422-L473)
  - [items.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/items.yaml#L483-L501)
- **一手复现证据**：
  1. **`rumor_p3_mingxin_guixu`**：玩家在安平西街向明心禅师打听入魔之劫（`p3_ask_demon_warning`）后记录 `rumor_p3_mingxin_guixu`（`active`）；随后玩家以正道（`morals >= 160`）或自在（`100..159`）通关归墟古坛触发 `trigger_ending_righteous` / `trigger_ending_neutral`，但两处终局均未消解 `rumor_p3_mingxin_guixu`（仅 `trigger_ending_evil` 消解）。探针实弹输出（Section 4B）：
     `[4B Mingxin Warning on Righteous Ending] rumor_p3_mingxin_guixu status=active`
  2. **`rumor_p3_q10_gold_scale`**：玩家在海雾渡口开启 `inspect_xuanying_chest` 时，自动写入 `rumor_p3_q10_gold_scale`（`active`）并发放全图唯一一粒【九转培元丹】（`item_med_peiyuan_pill`）；而 `dlg_p3_chilian_yishi` 的 `peiyuan_hint`（行 466）明确鼓励双分支自由抉择：「你是留着自服增八十内力上限，还是拿来换我这件顶阶重甲金纹细鳞甲，全凭少侠裁决」。但一旦玩家选择自服【九转培元丹】，行囊中再无第二粒，南疆义士处也没有“告知已自服”的结案选项，导致 `rumor_p3_q10_gold_scale` **永久锁死为 `active`**。探针实弹输出（Section 4C）：
     `[4C Eat Peiyuan Pill] eatAccepted=true, hasPill=false, rumor_p3_q10_gold_scale=active`
- **修复建议与验收标准**：
  1. 在 [dialogues_finale.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_finale.yaml) 的 `trigger_ending_righteous` 与 `trigger_ending_neutral` 的 `effects` 中分别追加 `{ type: resolve_rumor, rumor_id: rumor_p3_mingxin_guixu }`（**不追加 `add_rumor`**，利用引擎 `resolve_rumor` 对未触发传闻静默无副作用的特性，确保问过禅师者通关即结案、未问过者零污染）。
  2. 在 `map_xuanying.yaml` 的 `inspect_xuanying_chest` 增加 `{ type: set_flag, key: flag_p3_xuanying_chest_opened, value: true }`，并在 `dlg_p3_chilian_yishi` 新增一条结案选项（例如 `close_peiyuan_self_used`：「坦言东海九转培元丹已自服增功」），当 `flag_p3_xuanying_chest_opened == true` 且 `not flag_p3_q10_armor_done` 且 `not has_item(item_med_peiyuan_pill)` 时可见，点选后置 `flag_p3_q10_armor_done: true` 并执行 `{ type: resolve_rumor, rumor_id: rumor_p3_q10_gold_scale }`（同时建议将 `item_med_peiyuan_pill` 设为 `droppable: false, sellable: false` 防误卖误丢）。
  3. 在 [pack3-finale-integration.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/pack3-finale-integration.test.ts) 补齐两条分支的回归断言，确认均变为 `resolved`。

---

#### [V100-WC-D1-03] `P1`（数值校验门禁失真 + 剑炉试炼数值墙）`scripts/check-balance.mjs` 绕过引擎 `exp >= floor(lv^3/10)` 等级上限且以 `spar` 代测六岭，掩盖【沈青霜】在 `15 万经验 (114 级)` 法定门槛下 5/7 门派胜率不足 `50%`

- **责任文件**：
  - [scripts/check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs#L199-L216)、[scripts/check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs#L641-L664)、[scripts/check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs#L747-L835)
  - [npcs.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/npcs.yaml#L1215-L1249)（`npc_p3_jianlu_shen_qingshuang`）
- **一手复现证据**：
  1. **门禁脚本越权构造非法角色（`v100_waveC_probe2.ts` Section 1）**：引擎在 [cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L199) 严格执行 `exp >= computeExpGateForSkillLevel(lv)`（即 `floor(lv^3 / 10)`），但 `check-balance.mjs` 直接写 `state.player.skills[id] = { level }` 绕过校验：
     - `沈青霜 Trial`：`exp = 180,000` 却给 `basicLv = 150, specLv = 145`（法定上限仅 `122` 级，`150` 级实际需要 `exp >= 330,794`）；
     - 六岭 6 位寨主全部超法 `22~29` 级（如 `1·鸦羽` `200k` 给 `155` 级需 `365k`，`6·黑风` `1.1M` 给 `245` 级需 `1.45M`），且第 774 行全部用 **`mode: 'spar'`** 模拟（[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L789) 中 `spar` 完全关闭内伤！）；
     - 终局 `archetypes` 设 `exp = 1,200,000` 却给 `basicLv = 250`（法定上限 `229` 级，`250` 级需 `exp >= 1,543,824`）；且 `Gate-M5D` `BOUTS = 14` 均摊 7 派每派仅 `2` 场，无法检出单派短板。
  2. **掩盖的真实数值墙——剑炉试炼【沈青霜】（`v100_waveC_probe2.ts` Section 2）**：
     - [map_jianlu.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/map_jianlu.yaml#L30) 与 [dialogues_finale.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_finale.yaml#L32) 明确以 **`exp >= 150,000`** 作为剑炉四兵试炼与开炉铸兵门槛。
     - 玩家在 `exp = 150,000` 时法定最高武学等级为 **`114` 级**（`fullHp ≈ 675`），而 `npc_p3_jianlu_shen_qingshuang` 当前却配有 **`hp: 1100`、`basic_sword: 140`、`liangyi_sword: 118`、`ai_profile: master`**（会开 `两仪护体 +30 pdef` 与二连剑）。
     - 按真实法定等级（`exp = 150,000 / lv 114 / 中阶防具与中阶武器`，每派 20 场切磋）实测结果：
       - **玄真（剑）：`10%`（2/20）**
       - **逍遥（刀）：`25%`（5/20）**
       - **八卦（刀）：`40%`（8/20）**
       - **凌雪（剑）：`40%`（8/20）**
       - **玄影（刀）：`45%`（9/20）**
       - 花间（鞭）：`70%` / 赤莲（杖）：`95%`
     - **7 大流派中有 5 派在法定 15 万经验门槛下胜率 `< 50%`（最低仅 `10%`）**，仅因 `check-balance.mjs` 给测试角色非法塞入 `150` 级技能才测出虚假的 `90%`！
     - （注：按同样法定等级实测六岭六寨主真实 `duel` 后确认六岭本身数值曲线健康：0 药 `65%~95%`、霜狼轻甲 0 药 `40%` / 2 药 `95%`、全线 2 药 `95%~100%`，只需修正脚本口径即可。）
- **修复建议与验收标准**：
  1. **下调 `npc_p3_jianlu_shen_qingshuang` 数值以精准对齐 `exp = 150,000`（`114` 级）门槛**（建议参考：`hp: 860`, `fp: 700`, `fp_plus: 18`, `atk: 28`, `pdef: 20`, `hit: 26`, `eva: 24`, `basic_*: 115`, `skill_xuanzhen_liangyi_sword: 105`, `skill_xiaoyao_liufeng_step: 105`, `skill_xiaoyao_yangyuan_force: 100`），要求在法定 `exp = 150,000 / lv 114` 下 **7 大流派无药切磋胜率全部 `>= 55%`**。
  2. **加固 `scripts/check-balance.mjs`**：
     - 在 `buildPlayer` 中加入硬断言：对所有非 `knowledge` 技能必须满足 `exp >= computeExpGateForSkillLevel(level - 1)`，彻底杜绝非法等级作弊；
     - 修正各阶测试配置的合法 `exp/lv` 对齐（剑炉试炼用 `exp: 150_000, basicLv: 114, specLv: 110` 测多派；六岭 6 寨主对齐合法 `exp/lv` 且将 `mode` 改为真实 **`'duel'`** 验证内伤实战；终局 7 派 `exp` 升至合法 `1_600_000`）；
     - 将 `Gate-M5D` 终局 Boss 样本量由 `14`（`2` 场/派）提升至 `>= 28`（`>= 4` 场/派），并增加单流派最低胜率下限检查（`>= 50%`）。

---

#### [V100-WC-D2-01] `P2`（门派阶梯一致性）赤莲教一代师父教满 100 级重杖且三代拜师未验二幕试炼，允许绕过二师与二幕剧情

- **责任文件**：[npcs.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/npcs.yaml#L552)、[dialogues_sects.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_sects.yaml#L646-L658)
- **一手证据**：对比全 6 大门派三阶师承——玄真/花间（一代心法止步 `80` 级且不可自练，三代需 `100` 级）、八卦/凌雪/玄影（一代不教高阶兵刃，仅二师传授，三代需高阶兵刃 `100` 级）均严格要求走完二幕试炼与二师升拜；唯独赤莲教一代师父方执事教 `skill_chilian_jifeng_staff` 至 `100` 级，而三代教主余沧澜 `promote_yu` 仅查 `jifeng_staff >= 100 / maxfp >= 900 / str >= 26`，导致弟子可完全跳过赤莲堂主与「清理伪冒恶霸」试炼直拜教主。
- **建议修复**：在 `promote_yu.enable_condition` 补入 `{ type: flag, key: flag_p3_chilian_trial_done, value: true }`（或将方执事的 `skill_chilian_huyuan_force` 上限调至 `80` 并将 `promote_yu` 条件改为 `skill_chilian_huyuan_force >= 100`），与其余 5 派严格拉齐。

---

#### [V100-WC-D2-02] `P2`（文案规范统一）正道终局 `summary` 含已禁旧词 `'正气'`，测试未覆盖 `effects` 文本字段

- **责任文件**：[dialogues_finale.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_finale.yaml#L253)、[pack3-world44-bundle.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/pack3-world44-bundle.test.ts#L397-L445)
- **一手证据**：`v100_waveC_probe.ts` Section 2 全字段扫描检出：
  `dlg:dlg_p3_guixu_shadow.start.trigger_ending_righteous.ending.summary [正气]: 你集齐六块玄岳古碑，于归墟古坛击败黑衣剑尊化解十年旧怨，以凛然正气护佑九州，威名永载武林史册。`
  虽然此处“凛然正气”是叙事形容而非属性名，但 `pack3-world44-bundle.test.ts#L397` 明确将 `'正气'` 列入 `forbiddenJargon`（仅因测试未遍历 `effects` 漏检）。（另注：`skill:basic_unarmed.desc` 的 `'膂力'` 源自冻结的 `anping_demo`，不属 Wave C 责任。）
- **建议修复**：将 `trigger_ending_righteous.summary` 的「以凛然正气护佑九州」改为「以浩然大义护佑九州」（或「以侠肝义胆护佑九州」），并顺手把 `pack3-world44-bundle.test.ts` 的 L1 扫描扩展至 `effects[].text/summary`。

---

#### [V100-WC-D2-03] `P2`（跨波次观察 & 微调建议）极满档写实 `WXM1` 体积余量提醒 + 逍遥刀无药切磋余沧澜偏低

- **一手证据**：
  1. **写实极满档 `WXM1` 体积观察**：`pack3-finale-integration.test.ts` 44 节点全收集测试基线为 `2,822 <= 3,000` 字符（PASS）；独立探针在基础上再叠加 15 条真实任务 `flags` + 20 位 `npcOverrides` + 9 条 `inspectedOnceIds` + `activeBounty` 后达到 `3,168~3,245` 字符（仍远低于 `MAX_RAW_WXM1_INPUT_LENGTH = 16,384` 且 100% 无损解码，因 `packages/engine/src/save.ts` 已在 Wave A 封存，**不构成 Wave C 缺陷**，记录为跨波次压缩余量观察项）。
  2. **逍遥（刀）无药切磋余沧澜**：`v100_waveC_probe.ts` Section 7B 实测中，8 套满级神兵流派无药切磋李清漪（`80%~100%`）与谢无影（`60%~100%`）均表现优异；切磋余沧澜（`hp: 2500, fp_plus: 60` + 破甲 50% 重杖）时，逍遥（刀）因 `act_taihe_guiyuan`（太和护脉）占用出招回合（`consumes_turn: true`）在纯无药自动打法下胜率为 `20%`（4/20，实战带药或手动吸气则可稳过）。建议可选微调：将 `act_taihe_guiyuan` 改为 `consumes_turn: false`（与 `赤炎激昂`/`踏影留痕`/`霓裳轻身` 对齐），或将余沧澜略调至 `hp: 2350, fp_plus: 56`（与李清漪 `2250/54`、谢无影 `2300/56` 齐平）。

---

### 4. Round 2 复核验收清单

请 `@content-p3-dev` 在严格独占 `--scope` 内完成上述 3 项 `P1` 修复（并按需顺手收口 `P2`），重编 `wuxia-world.bundle.json`、重跑全部门禁与 `tsx scripts/check-balance.mjs` 后提请 Round 2 复核：

1. `V100-WC-D1-01`：独立复现 6 派掌门 `ask_stele -> duel -> 胜出 -> claim_stele`，确认 6 条 `rumor_p3_stele_*` 全部变为 `resolved`、`+1200 exp / +800 pot` 正常入账、古碑零重复；
2. `V100-WC-D1-02`：独立复现正道/自在终局消解 `rumor_p3_mingxin_guixu`（未问过则不凭空新增），以及自服唯一【九转培元丹】后向南疆义士结案消解 `rumor_p3_q10_gold_scale`；
3. `V100-WC-D1-03`：`scripts/check-balance.mjs` 内置 `exp >= computeExpGateForSkillLevel(lv - 1)` 硬校验、六岭改为真实 `duel`、`Gate-M5D >= 28` 场且含单流派下限；独立探针在法定 `exp = 150,000 (lv 114)` 下实测 7 大流派切磋【沈青霜】全部 `>= 55%`，且所有原有门禁继续全绿。

---

## Round 2 独立复核与签字（2026-12-30）

### 1. 复核结论

- **Round 2 裁定：`SIGN-OFF: PASS`**
- **剩余缺陷统计：`P0 = 0`，`P1 = 0`，`P2 = 0`**
- **签字说明**：Round 1 检出的全部 **3 项 `P1`（`V100-WC-D1-01..03`）与 3 项 `P2`（`V100-WC-D2-01..03`）** 均已在 Wave C 严格独占 `--scope` 内完成根治，并在重编后的最终包（`wuxia-world.bundle.json`，`sha256=906f2343c51be038e2ed65fe93184b7e9b0c27f07e5f8e42628cb00643396b05`，GNU `gzip -9 = 115,365 B <= 262,144 B`）上经由独立复核探针（`v100_waveC_r2_probe.ts`，`failed=0`）与全套 WSL 官方门禁（退出码 `0`）逐一验证关闭。

### 2. 逐条复核证据（严格在原始失败场景复验）

| 缺陷编号 | 级别 | 复核方式（原始场景直测） | 复核结果 |
| :--- | :--- | :--- | :--- |
| `V100-WC-D1-01` | P1 | 独立探针逐一跑通全部 6 位掌门（玄微/严紫电/白沉霜/李清漪/余沧澜/谢无影）`ask_stele -> duel -> 胜出 -> claim_stele` + 二次重复领取拦截 | **CLOSED**：6/6 掌门 `drops` 提前掉落已移除，`claim_stele_*` 改按 `not: flag_p3_stele_<sect>_claimed` 门控并置 flag；全部 6 条 `rumor_p3_stele_*` 正确变为 `resolved`、每碑精确 `1` 块、`+1200 exp / +800 pot` 正常到账、二次领取被拒；且三结局额外兜底 `resolve_rumor` 全部 6 条碑传闻 |
| `V100-WC-D1-02` | P1 | 独立探针直测正道+问过禅师、自在+问过禅师、正道+未问禅师三态，以及开箱自服唯一【九转培元丹】后向南疆义士结案 | **CLOSED**：正道/自在问过禅师后 `rumor_p3_mingxin_guixu` 均变为 `resolved`，未问过则保持 `undefined` 零污染；`item_med_peiyuan_pill` 已置 `droppable:false, sellable:false`，自服 `+80 maxfp` 后通过 `close_peiyuan_self_used` 洁净消解 `rumor_p3_q10_gold_scale` |
| `V100-WC-D1-03` | P1 | 核查 [scripts/check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs) 并独立跑通 7 派法定 `exp=150,000 (lv114)` 切磋【沈青霜】（每派 30 场）+ 官方 `tsx scripts/check-balance.mjs` | **CLOSED**：`buildPlayer` 已内置 `exp >= computeExpGateForSkillLevel(lv-1)` 硬断言、六岭改测真实 `duel`（`90%~100%`）、终局 `Gate-M5D` 扩至 `28` 场含单流派下限（`100% / minSect=100%`）、`maxSteps=600` 防漏检；独立 30 场实测 7 派在法定 `150k/114` 下切磋【沈青霜】胜率跃升至 **玄真 `90%` / 八卦 `97%` / 凌雪 `100%` / 花间 `97%` / 赤莲 `100%` / 玄影 `100%` / 逍遥 `97%`**（原 5/7 派 `< 50%` 彻底解决） |
| `V100-WC-D2-01` | P2 | 独立探针验证赤莲一代弟子满 `jifeng_staff=100` 无 `flag_p3_chilian_trial_done` 时尝试直拜余沧澜 | **CLOSED**：未过二幕试炼被拒，置 `flag_p3_chilian_trial_done: true` 后正常升拜 |
| `V100-WC-D2-02` | P2 | 核查 [dialogues_finale.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_finale.yaml#L253) 与 [pack3-world44-bundle.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/pack3-world44-bundle.test.ts) | **CLOSED**：正道终局 `summary` 已改为「以浩然大义护佑九州」，全 `effects` 文本已纳入禁词单测扫描 |
| `V100-WC-D2-03` | P2 | 独立探针按法定 `exp=1,600,000` 实测全 8 流派（含空手拳与非自铸静态兵刃）无药切磋余沧澜及 3 药决战黑衣剑尊（`hp 3750`）/ 明心禅师（`hp 3000`） | **CLOSED**：逍遥（刀）无药切磋余沧澜自 `20%` 升至 **`75%`**；全 8 流派带 3 药对黑衣剑尊自铸与静态兵刃均达 **`100%`**（`10.8~17.4r`），对明心禅师自铸 **`90%~100%`**、静态兵刃 **`70%~100%`**（`10.2~18.0r`）；（写实超满档 `WXM1` 体积观察属 Wave A 封存层范围，维持非阻塞记录） |

### 3. Round 2 最终全门禁复跑留痕（WSL 独立执行）

- `gzip -9 -c packages/content-schema/dist/wuxia-world.bundle.json | wc -c`：`115365`（`112.66 KiB <= 256 KiB`）
- `content:lint`：`anping-demo` 比特冻结 `9a356704a90a…`，`wuxia-world` `906f2343c51b…`（`44` 节点 / `59` NPC / `49` 武学 / `82` 物品 / `59` 对话，0 error / 0 warning）
- `tsx scripts/check-balance.mjs`：**`[BALANCE-GATE-OK]`**（`514` 场，`0` 平局 `0.00%`，`0` 异常，7 派 DPS `-11.8%..+13.9%`）
- `check:cleanroom`：`0/139`；`check:zero-graphics`：`0/94`
- Vitest：**`137/137` PASS**（`@wuxia/content-schema 30/30`、`@wuxia/engine 100/100`、`@wuxia/cli-runner 7/7`）
- `pnpm -r typecheck`：`4/4` PASS；`pnpm lint`：`0` error / `0` warning
- 18/18 Wave C 文件：`0 BOM / 0 CRLF / 0 Emoji`；`FROZEN_CONTENT_DIFF = 0`

**最终结论：`cr-domain` 正式对 `v1.0.0` Wave C（`20261230_v100_content_pack3_finale`）签署 `SIGN-OFF: PASS`（`P0=0, P1=0, P2=0`）。**
