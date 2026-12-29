# 《武侠文字坛（wuxia-mud）》06/07/08 调研与调整方案独立交叉审查报告（Round 1 · 领域、数值与纯武侠审计）

> **审查角色**：领域还原、数值一致性与洁净室审查员（`cr-domain` · `Gemini Neon XHigh`）
> **审查时间**：2026-12-29
> **审查对象**：
> - [06-mechanics-bug-audit.md](file:///D:/projects/wuxia-mud/docs/research/06-mechanics-bug-audit.md)（`mobile-architect`，#192）
> - [07-pkuxkx-ux-and-combat-clarity.md](file:///D:/projects/wuxia-mud/docs/research/07-pkuxkx-ux-and-combat-clarity.md)（`pkuxkx-researcher`，#194）
> - [08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md)（`lore-architect`，#193）
> **一手源码核验源**：`packages/engine/src/{engine.ts, combat.ts, cultivation.ts, clock.ts, effects.ts, formulas.ts, stats.ts, batch.ts, parser.ts, queries.ts, formatter.ts, conditions.ts, save.ts}`、`packages/content-schema/src/schemas.ts`、`content/core/{balance.yaml, naming.yaml, common-items.yaml, basic-skills.yaml}`、`content/packs/anping_demo/{maps.yaml, npcs.yaml, dialogues.yaml}`、`apps/mobile-web/src/{store/gameStore.ts, ui/CharacterCreateView.tsx, ui/PureTextStatusHeader.tsx, ui/ContextQuickTextRow.tsx, ui/PureTextOverlaySheet.tsx}`、`scripts/check-cleanroom.mjs`、`docs/research/02-ecosystem-references.md` §5.2–5.3。
> **操作边界**：100% 只读审计，未修改任何源码、内容或上游研究文档。

---

## 一、Round 1 审查总览与签收结论

- **Round 1 签收结论**：**`SIGN-OFF: CHANGES_REQUESTED`**
- **问题统计**：**`P0 = 2`**，**`P1 = 5`**，**`P2 = 1`**（合计 `8` 项）

### 核心肯定项（一手源码复核通过）
1. **`06` 的 `AUD-01 ~ AUD-10` 全部 10 项均经源码核实属实**：无一例幻觉（仅 3 处引用行号存在轻微偏移，归入 `V11-D1-08` 顺手修正），尤其是 `combat.ts:390` `flatSpans` 漏换行、`balance.yaml:46-50` 疗伤 45 级过高门槛、`gameStore.ts:563,922` 默认连修 260ms 40 连闪+`cultivation.ts:575` 灌爆 `recentLogs`、缺失脱战吸气、大街触发客栈歇息与 `START_OFFLINE` 幽灵态均为精准诊断。
2. **`07` 的五令正交心智（废除歧义词「调息」→ `吸气/疗伤/打坐/歇息/闭关`）与「敌我双栏置顶 + 单帧聚焦 + 独立回放」大方向正确**，能从根本上解决手机试玩者的三大痛点。
3. **`08` 精准抓住了“黄金版 6 大传统武侠门派 vs 白金版茅山/兽王玄幻拼接层”的底层结构断层**，并坚持奥卡姆剃刀三期精雕路线（拒绝空壳铺 69 图 198 NPC），与 `packages/content-schema` 主干能力高度契合。

### 关键阻断与跨文档冲突一览

| 编号 | 级别 | 审查维度 | 核心问题摘要 | 责任作者 |
| :--- | :---: | :--- | :--- | :--- |
| **`V11-D1-01`** | **P0** | 引擎漏网高危 BUG（`06` 遗漏） | 独立深扫引擎揪出 **2 处严重漏网实码 BUG**：① `stats.ts:403-404` 卸下/切换内功**瞬间永久清零已修炼的 `maxfp`**（不可逆掉档事故）；② `combat.ts:346-356, 563-612` 友好切磋（`spar`）同样打残永久内伤 `maxhp` 且战后不复原，新手找周教头喂招 2 剑变 `10/100` 废人，比被恶徒打死还惨！ | `mobile-architect` |
| **`V11-D1-02`** | **P0** | 洁净室合规与专名冲突（`08`） | `08` 推荐的“100% 原创”名单渗入多处金庸/古龙/原库高重合专名与整套招式组合（`神倒鬼跌`、`三环套月`、`梅雪六出`+`寒潭蛇胆`、`化掌为刀`+`八卦刀影掌`、`兰花点穴手`、`燕孤城`、`青龙寨`），且把 `naming.yaml` 既已落盘的 `花间阁`/`玄影门` 记反，亦未明确 `anping_demo` 回归测试共存方案。 | `lore-architect` |
| **`V11-D1-03`** | **P1** | 引擎漏网战斗/物品/批量 BUG（`06` 遗漏） | 揪出 **3 处漏网边界 BUG**：① `combat.ts` 绝招 `cooldown_rounds` 差一错位（`1` 变 `0` 冷却）、`COMBAT_INHALE`/`COMBAT_FLEE` 未拦自身僵直、绝招施加定身/僵直滞后于 `frameSnapshot` 丢失防剧透状态标签；② 满血/满食水用 `USE_ITEM`/`COMBAT_USE_ITEM` 白吞道具且 `heal_pct` 报理论值；③ `batch.ts:36-50` 20% 饥渴门控连单次/破境操作一并拦截。 | `mobile-architect` |
| **`V11-D1-04`** | **P1** | `06` vs `07` 歇息机制冲突与冷却死锁 | `06` 与 `07` 在 `REST_AT_INN` 是否治内伤上自相矛盾；`07` 拟加的 `180s` 虚拟冷却与 `rest_inn` 推进 `3600s`（或 `06` 不推进时间）形成死锁或当场失效；`NodeDef` Schema 缺床榻标识字段（不能复用 `safe_zone`）。 | `mobile-architect`、`pkuxkx-researcher` |
| **`V11-D1-05`** | **P1** | 离线闭关 4 处边界与确定性回放红线 | `START_OFFLINE` 入口缺前置资格校验、重入覆盖旧闭关静默清零收益、`06` 漏拦 `GO_BACK`/`TALK_NPC`/`EQUIP_SKILL` 等 15+ 指令、未明确禁止纯函数 `step()` 直调 `Date.now()`（须用显式 `RESOLVE_OFFLINE { nowUnixMs }`），且未修离线出关超充数字 `37/25`。 | `mobile-architect`、`pkuxkx-researcher` |
| **`V11-D1-06`** | **P1** | `06` vs `07` 脱战吸气、疗伤与战斗播报冲突 | 脱战吸气命令名未统一（`RECOVER_HP` vs `INHALE_RECOVER`）；`07` 草图 D 漏重伤 `<33%` 禁自疗与 `fp < fullCost` 部分回血精确预览；`06`（2 行 `↳`）与 `07`（3 行 3 拍 `└`）格式冲突且 `SkillDef` 无独立 `{招式名}` 字段；漏覆盖僵直/定身跳合、多段 2–6 连招、加力 `fpSpent` 消耗、逃跑失败+反击、敌先手开战 5 类战局。 | `pkuxkx-researcher`、`mobile-architect` |
| **`V11-D1-07`** | **P1** | `08` 拓扑枢纽、成长曲线与代码实况偏差 | Pack 1 舆图将「书院」设成 4 出口交通枢纽、去「武馆」须穿书院走 3 步，`anping_home`【旧木榻】与 `REST_AT_INN` 逻辑分裂；Pack 2 拜二师覆盖 `teacherId` 有无法向一代师父补学软锁风险，缺 `exp 1万~40万` 成长锚点；实码纠偏 `PureTextOverlaySheet` 已隐藏法力/冥思，表 B 漏记 `advance_time` 效果与 `max_learned_skills: 20` 评估。 | `lore-architect` |
| **`V11-D1-08`** | **P2** | 文档引用精度与批处理复用优化 | `06` 3 处源码行号轻微偏移，`07` §8 1 处中文 URL 编码笔误；建议直接复用既有 `gameStore.ts:939` `runInstantBatch` + `stepBatch(one_step)` 聚合打坐，零破坏 `cli-runner` 5/5 黄金回归。 | `mobile-architect`、`pkuxkx-researcher` |

---

## 二、逐项详细审计意见与可验证验收标准

### `V11-D1-01` [P0 阻塞 · 引擎漏网高危数值与玩法 BUG] 卸下/切换内功瞬间永久清零 `maxfp`，且友好切磋（`spar`）会把新手打成永久重内伤

- **责任作者**：`mobile-architect`（增补为 `06-mechanics-bug-audit.md` `AUD-11` 与 `AUD-12` 并纳入 `v0.1.1` P0 必修清单）
- **一手源码证据**：
  1. **不可逆永久清零 `maxfp`（`stats.ts:397-412`）**：
     - [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L403-L408) 在 `syncPlayerDerivedCaps` 中执行了毁灭性截断：
       `p.maxfp = clampInt(p.maxfp, 0, derived.fullFp);`
       `p.fp = clampInt(p.fp, 0, Math.max(p.maxfp * 2, p.maxfp));`（`p.maxmp` 同理）。
     - 该函数会在 `EQUIP_SKILL`（[engine.ts#L624](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L624)）、`COMBAT_SWITCH_SKILL`（[combat.ts#L1089](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1089)）、`advanceVirtualTime`（[clock.ts#L95](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L95)）等处自动触发。
     - **致命复现路径**：玩家在 M0 领木牌直接获得 5 级 `skill_guiyuan_force`（此时 `basic_force = 0`），激发后 `fullFp = 50`，辛辛苦苦打坐把 `maxfp` 冲到 `50`（`fullHp` 涨到 `112`）；只要去 `武学` 点一下 **`卸下`**（或 Pack 2 从 30 级归元功切换激发 1 级新门派内功），`derived.fullFp` 瞬降至 `0`（或 `10`），**`syncPlayerDerivedCaps` 当场把玩家辛苦修炼的 `maxfp` 永久清零至 `0`（或砍至 `10`）**，即使立刻重新激发原内功也永远回不来！
     - 按英雄坛底层规则，`fullFp` 只是**打坐增长上限的天花板**，绝不是对已炼成 `maxfp` 的毁灭性裁剪。
  2. **友好切磋（`spar`）把新手打成永久重内伤，比被恶徒打死还惨（`combat.ts:346-356, 563-612`）**：
     - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L346-L356) 在 `mode === 'spar'`（比武切磋）下与 `duel`（生死决斗）共用同一套内伤扣减公式（`state.player.maxhp = Math.max(1, state.player.maxhp - internalInjury)`）；
     - 切磋结束时（[combat.ts#L563-L574](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L563-L574) `spar_win` 与 [L604-L612](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L604-L612) `spar_loss`）仅把 `hp` 保底为 `1`，**完全不恢复受损的 `maxhp` 内伤**！
     - 而 [dialogues.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/dialogues.yaml#L58-L62) 开局就引导新手找周教头 `请周教头喂招指点（比武切磋）`，周教头手持 `item_long_sword`（[npcs.yaml#L42-L48](file:///D:/projects/wuxia-mud/content/packs/anping_demo/npcs.yaml#L42-L48)，`atk: 14, str: 24, fp_plus: 8`，持械几乎刀刀致内伤），新手 2 剑就被砍成 `hp = 1, maxhp ≈ 20/100` 的永久重内伤废人（`<33%` 连疗伤都禁、也无法练功）！反观在北郊被恶徒生死决斗打死（[combat.ts#L634-L635](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L634-L635)），还阳后反而直接 `maxhp = fullHp` 内伤尽复！这极可能正是用户在 `v0.1.0` 手机试玩中遭遇莫名重伤且回不了血的隐蔽元凶之一。
- **可验证验收标准**：
  1. `06` 增补 `AUD-11`（`syncPlayerDerivedCaps` 禁裁剪已炼成的 `maxfp`/`maxmp`：仅按 `reg.balance.character.max_energy_cap` 封顶，`derived.fullFp` 只约束打坐/闭关继续增长）；
  2. `06` 增补 `AUD-12`（明确 `spar` 切磋规则：切磋点到为止**不造成永久内伤**，或战前快照 `hp`/`maxhp` 在切磋结束时恢复至战前状态，严禁出现“跟师父喂招比被匪徒打死惩罚更重”的倒挂，并在单测中覆盖周教头 `spar_loss` 后 `maxhp` 完整无损）。

---

### `V11-D1-02` [P0 阻塞 · 洁净室与版权边界] `08` 推荐“原创”专名渗入多处金庸/古龙/原库高重合表达，且与现有 `naming.yaml` 存在事实错位

- **责任作者**：`lore-architect`（修订 `08-hero-lore-and-content-blueprint.md` §执行摘要、§2.2–2.3、§3.5–3.6、§4.3–4.5）
- **一手证据**：
  1. **原库 / 金庸 / 古龙高重合专名与成套招式组合**：
     - **`神倒鬼跌`**（`08` §4.4 寒梅剑宗绝招）：逐字照搬金庸《侠客行》雪山派独创招式「神倒鬼跌三连环」及原库雪山派原绝招名；
     - **`梅雪六出` + 献 `寒潭蛇胆` 解锁第六剑**（`08` §2.2, §3.3 #7, §4.4）：原库为金庸《侠客行》「雪花六出」+ 献「王蛇胆」解锁第六剑，仅换一字且人物/机制/师徒阶梯组合高度贴近；
     - **`三环套月`**（`08` §2.2, §4.4 两仪道观绝招）：直接沿用金庸《倚天屠龙记》武当太极剑专名及原库太极剑绝招名；
     - **`化掌为刀` + `八卦刀影掌` + `八阵刀影掌`**（`08` §2.2, §4.4 玄铁堡）：直接照搬原库八卦门原绝招名；同理 **`震字诀`/`挤字诀`/`缠字诀`** 整套沿用原库太极绝招名。按 [02-ecosystem-references.md](file:///D:/projects/wuxia-mud/docs/research/02-ecosystem-references.md#L179-L195) §5.1–5.2 司法实务标准，即使单个汉字/传统拳种属公版，**成套复用原库专有招式名组合 + 对应师徒/交换任务链**会显著拉高“接触 + 实质性相似”法律风险；
     - **`兰花点穴手`**（`08` §2.3 候选 7A 青囊谷）：与金庸《射雕》黄药师独创桃花岛绝学「兰花拂穴手」仅一字之差；
     - **`燕孤城`**（`08` §4.3 NPC #9 客栈抱剑隐世大侠）：与古龙《陆小凤传奇》「叶孤城」仅一字之差且人设同为抱剑隐世剑客；
     - **`玄铁堡`**（`08` §2.2, §4.4）：易联想到金庸《神雕侠侣》「玄铁重剑」，且与外家八卦刀掌门派气质不符；**`青龙寨`**（`08` §3.6）贴近禁用词「青龙会」与原库「青龙坛」。
  2. **与仓库现有 `content/core/naming.yaml` 错位**：
     - `08` §2.2 将 `sect_huajian` 的“既有方案一”误写为 `芳华谷`、将 `sect_xuanying` 误写为 `沧溟谷`；实查 [naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L24-L53)，现有仓库落盘的 `name` **本来就是 `花间阁` 与 `玄影门`**！
     - `08` §4.3 把 `npc_wu_instructor` 从 `anping_west` 迁入 `anping_wuguan` 且拟改 `starter_node_id` 为 `anping_home`，但未说明现有 M0 `anping_demo` 回归测试（[anping-demo-integration.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/anping-demo-integration.test.ts)、[cli-golden-replay.test.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts) 等均绑定 `anping_west` + `npc_wu_instructor`）如何隔离或平滑演进。
- **可验证验收标准**：
  1. 全文替换上述全部高重合专名与成套绝招名，确保 100% 独立古典武侠原创表达（例如：`神倒鬼跌` → `踏雪反擒`、`梅雪六出` → `寒梅疏影剑/六出寒星`、`三环套月` → `云水连环剑`、`化掌为刀`/`八卦刀影掌` → `蓄劲劈风`/`八方连斩`、`兰花点穴手` → `青囊指脉手`、`燕孤城` → `沈惊鸿` 或 `楚寒江`、`玄铁堡` → 回归既有 `镇远堡/八卦门` 或 `定岳刀宗`、`青龙寨` → `黑风六煞/寒鸦岭` 等完全原创六寨名）；
  2. 修正 §2.2 表中 `naming.yaml` 既有 `name` 的实际现状（`花间阁`、`玄影门`、`赤莲教`、`玄真观`、`八卦门`、`凌雪剑派`），确保与仓库 100% 一致；
  3. 明确 Pack 1 `anping_town` 与 M0 骨架 `anping_demo` 的关系（独立内容包共存或明确升级迁移清单，确保既有 M0 测试集与老存档落点均可控过渡）。

---

### `V11-D1-03` [P1 重要缺口 · 引擎漏网战斗、物品与批处理 BUG] 3 处实码边界缺陷未被 `06` 检出

- **责任作者**：`mobile-architect`（增补至 `06-mechanics-bug-audit.md` 并纳入 `v0.1.1` 修复方案）
- **一手源码证据**：
  1. **战斗状态机三连缺陷（`combat.ts`）**：
     - **绝招冷却差一（Off-by-one）**：[combat.ts#L865](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L865) 施展绝招后置 `c.playerCooldowns[activeId] = move.cooldown_rounds`，但紧接着本回合末尾 [L946](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L946) 调用 `advanceRoundBookkeeping`（[L658-L661](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L658-L661)）立刻 `-1`。导致 `cooldown_rounds: 1` 的绝招**零冷却每回合连放**，`cooldown_rounds: 2`（如 `流云疾刺`）实际仅冷却 1 回合。
     - **僵直绕过漏洞**：[combat.ts#L957-L1017](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L957-L1017)（`COMBAT_INHALE`）与 [L1116-L1167](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1116-L1167)（`COMBAT_FLEE`）**均未校验 `c.playerStunRounds > 0`**！玩家处于「自身僵直」时竟然可直接成功逃跑，或在 `balanced` 模式下不断点「吸气」消耗回合却永不递减 `playerStunRounds`（一直白挨敌方 3 倍破防攻击）。
     - **定身/僵直防剧透快照丢失**：[combat.ts#L934-L938](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L934-L938) 在 `executeSingleStrike`（[L385](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L385) 已生成 `frameSnapshot`）**之后**才写入 `enemyStunRounds` / `playerStunRounds`，导致绝招最后一拍的 `frameSnapshot.activeStatusLabels` 漏掉刚触发的僵直/定身标签，顶栏双栏对照卡无法在定伤拍同步亮出 `[僵直1合]` / `[定身1合]`！
  2. **满状态吞消耗品 + `heal_pct` 虚报增量**：
     - [engine.ts#L654-L671](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L654-L671)（`USE_ITEM`）与 [combat.ts#L1022-L1065](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1022-L1065)（`COMBAT_USE_ITEM`）在玩家满血满内伤（`100/100/100`）或满饱食/满饮水时仍无条件扣掉价值 80 两的【金创药】或【热肉包】；且 [effects.ts#L307-L315](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L307-L315) 的 `heal_pct` 向 `outEvents` 写的是理论值 `amount` 而非实际增量 `after - before`。
  3. **批处理 20% 饥渴门控误杀单步修炼**：
     - [batch.ts#L36-L50](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L36-L50) 在 `createBatchStepper` **首步之前**就强制检查 `food / maxFood < 0.2`（`60/300`），哪怕 `granularity === 'single'` 或 `one_step`（仅需消耗 `0.5` 食水破境 `+1 maxfp`），只要饱食/饮水掉到 `19%` 就会直接报错拦停，与直接命令 `meditateFpInPlace`（`food <= 0` 才拦截）自相矛盾！
- **可验证验收标准**：
  1. `06` 增补上述 3 项边界修复口径：① 冷却改为下回合生效（或在当回合跳过新建冷却递减），`COMBAT_FLEE` 与 `COMBAT_INHALE`（`balanced` 态）补齐 `playerStunRounds > 0` 校验，绝招后把新增定身/僵直状态回填至最后一击的 `frameSnapshot`；② `USE_ITEM`/`COMBAT_USE_ITEM` 在目标属性已满时拒绝浪费消耗品，且 `heal_pct` 输出实际增量 `after - before`；③ `min_hunger/thirst_interrupt_ratio`（20%）仅用于多步连续自动挂机防耗光，单次/1 档操作（`single`/`one_step`）仅在 `food <= 0 || water <= 0` 时拦截（并在 `<20%` 时附温和提醒）。

---

### `V11-D1-04` [P1 跨文档冲突与逻辑死锁] `06` 与 `07` 关于 `REST_AT_INN`（客栈歇息）的 3 处矛盾与冷却死锁

- **责任作者**：`mobile-architect`（`06` §2.3 & §5）与 `pkuxkx-researcher`（`07` §2.1–2.2 & §7.4）协同统一
- **一手证据**：
  1. **内伤是否恢复的口径自相矛盾**：
     - `06` §2.3 要求客栈歇息直接全复 `maxhp → fullHp` 且不补食水、不涨年岁；
     - `07` 内部前后打架：§2.1 标杆结论行写明「**必须明确边界（不治重内伤 `×` + 增加轻量虚拟冷却防无脑连刷）**」，而 §2.2 又写「推荐客栈可恢复内伤」、草图 D 写「未习内功可服金创药或宿店」；
     - 从经济与恢复正交性验算：若客栈**免费且无条件治愈全部重内伤**，则 80 两【金创药】与 10 级【运功疗伤】（重伤 `<33%` 禁自疗）在城镇周边会被瞬间架空。
  2. **`180s` 虚拟冷却与 `rest_inn` 虚拟时钟推进存在死锁/失效漏洞**：
     - 现行 [effects.ts#L413-L418](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L413-L418) 中 `rest_inn` 推进 `3600s`（`fast` 模式下等于 `1/6` 岁，歇 6 次老 1 岁！）；
     - 若按 `06` 改为不推进时间，则 `07` §2.2/§7.4 提出的 `restCooldownUntilSec = virtualTimeSec + 180` 在客栈原地永远无法自然流逝，玩家须出门空走 12 步路才能解冷却；若保留推进 `3600s` 且冷却写在推进前，则冷却当场被 `3600s` 冲掉失效！
  3. **节点 Schema 缺床榻声明**：
     - [schemas.ts#L635](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L635) `NodeDef` 当前只有 `safe_zone?: boolean`，没有区分「安全大街（`anping_west`）」与「可宿歇客栈/卧房（`anping_inn` / `anping_home`）」的字段。
- **可验证验收标准**：
  1. `06` 与 `07` 统一收口 `REST_AT_INN` 唯一契约，建议方案（兼顾奥卡姆剃刀与经济正交）：
     - Schema 在 `NodeDef` 新增可选 `rest_profile?: { free_nap: boolean; inn_full_cost_gold?: number }`（或极简 `can_rest?: boolean`），严禁用 `safe_zone` 放行；
     - **满血满内状态直接拦截**（「你精神饱满，无需歇息」），根除无意义连点；
     - **免费小憩（小院木榻 / 客栈短歇）**：恢复外伤 `hp → maxhp` 与内力 `fp → maxfp`，温和舒缓轻内伤（如恢复 `maxhp` 缺口的 50% 或回至 `fullHp` 视用户拍板定案，**统一两文档措辞**；推荐免费小憩仅补外伤+内力，付费宿店 `20两` 或客栈大歇全复内伤 `maxhp → fullHp`，不白嫖食水）；
     - **时间与冷却统一**：明确小憩推进虚拟时钟 `300s`（1 时辰，不暴增年龄或 `advanceAge: false`），并在**推进时钟之后**记录 `restCooldownUntilSec`（若采用付费/满血拦截则冷却可省略或设为极轻 `60s` 并展示剩余秒数，彻底消除死锁与自相矛盾）。

---

### `V11-D1-05` [P1 重要缺口 · 确定性与状态锁边界] 离线闭关（`START_OFFLINE`）4 处遗漏与纯函数确定性红线

- **责任作者**：`mobile-architect`（`06` §2.3）与 `pkuxkx-researcher`（`07` §2.2）协同补齐
- **一手源码证据**：
  1. **入口零校验导致白挂 8 小时**：[engine.ts#L703-L717](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L703-L717) `START_OFFLINE` 仅检查 `!next.activeCombat`，未校验是否已激发非基本门派内功、是否已达 `maxfp >= fullFp` 瓶颈、`practice` 是否带内伤/兵器不匹配/经验不足。
  2. **重入覆盖静默清零收益**：若 `next.offlineSession !== null` 时再次派发 `START_OFFLINE`，会直接覆写 `startedAtUnixMs`，此前挂机数小时的收益静默清零。
  3. **动作拦截不全 + 确定性回放红线**：`06` 仅点名拦截 `MOVE`/`START_COMBAT`/`MEDITATE_FP`，遗漏了 `GO_BACK`、`TELEPORT`、`INSPECT_SCENE_OBJECT`、`TALK_NPC`、`LEARN_SKILL`、`PRACTICE_SKILL`、`HEAL_INJURY`、`RECOVER_HP`、`REST_AT_INN`、`USE_ITEM`、`EQUIP_SKILL`、`EQUIP_ITEM`、`DROP_ITEM` 等 15+ 个可改变世界/装备/技能的命令（例如闭关期间卸下内功会导致出关 `+0`）。同时，**`packages/engine` 的 `step()` 是严禁调用 `Date.now()` 的纯确定性函数**——因此“外出/行动前自动先出关结算”**绝不能在 `step()` 内偷调 `Date.now()`**！
  4. **出关文案仍残余超充怪数字与 `<60s` 无解**：[clock.ts#L163-L180](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L163-L180) 离线打坐未凑满 `2 * maxfp` 时会保留 `fp > maxfp`（如 `37/25`）并在出关提示写出 `当前 37/25`；`<60s` 结算仅写 `0 分钟 +0` 未说明满 1 分钟起计。
- **可验证验收标准**：
  1. 在 `06` 与 `07` 明确闭关完整状态机契约：① `START_OFFLINE` 入口复用与前台修炼同源的前置资格校验，且若已在闭关中则拒绝覆盖（或提示先出关）；② 引擎 `step()` 顶部设立**单一闭关锁**：当 `next.offlineSession !== null` 时仅放行只读命令（`LOOK`/`SHOW_MAP`/`SET_CONFIG`）与显式命令 **`RESOLVE_OFFLINE { nowUnixMs }`**，拒绝其他一切写命令；前端在 `visibilitychange` 切回前台或玩家点击任何行动按钮时，由前端显式读取 `Date.now()` 先派发 `RESOLVE_OFFLINE` 自动出关并弹汇总提示，再继续执行原动作（100% 守住引擎确定性回放铁律！）；③ 修正 `clock.ts` 出关文案：`<60s` 明确提示「闭关未满 1 分钟（已静坐 Xs），未计入离线修为」，蓄力未破境时改标「蓄力冲关 X / 破境需 Y」。

---

### `V11-D1-06` [P1 跨文档冲突与战斗边界缺口] `06` vs `07` 脱战吸气、疗伤与战斗播报存在 4 处分歧及 5 类未覆盖战局

- **责任作者**：`pkuxkx-researcher`（`07` §2.2, §4, §6.4）与 `mobile-architect`（`06` §2.3, §3.2）协同收敛
- **一手源码证据**：
  1. **脱战吸气命令命名冲突与部分回血公式**：`06` 命名为 `RECOVER_HP`，`07` 命名为 `INHALE_RECOVER`（或放开 `COMBAT_INHALE`），[parser.ts#L116](file:///D:/projects/wuxia-mud/packages/engine/src/parser.ts#L116) 现有 `xiqi / 吸气 -> COMBAT_INHALE`。且按 [formulas.ts#L299](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L299) 验算，新手 `fpKfLv = 5` 回 14 血需 `29` 内力（高于 `07` 草图 D 举例的 `耗10内→气血+14`），当 `0 < fp < fullCost` 时走 [combat.ts#L982-L991](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L982-L991) 的按比例部分回血，UI 预估与文案必须基于精确公式（含 `fp < fullCost` 部分回血）。
  2. **疗伤垂危重伤提示盲区**：`07` 草图 D 仅展示了内功未满 `10` 级时的灰显提示，漏了内功已满 `10` 级但内伤过重（`maxhp < fullHp * 0.3333`，见 [cultivation.ts#L704](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L704)）或当前内力 `< 20` 时的动态灰显提示。
  3. **战报格式冲突 + `SkillDef` 缺独立 `{招式名}` 字段**：
     - `06` §3.2 为 **2 行式**（符号 `↳`），`07` §4.2 为 **3 行 3 拍式**（符号 `└`）；
     - [basic-skills.yaml#L186-L188](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml#L186-L188) 中招式名（如「风拂青萍」）内嵌于 `attack_prose` 整句字符串，Schema `SkillDef` **并无独立 `move_name` 字段**！直接按 `07` 第 1 行拼 `【A → B】{武学名}「{招式名}」` 会拿到空值或与第 2 行重复！
  4. **5 类实码战斗分支未纳入三行式播报与单帧聚焦规范**：
     - ① **自身僵直跳合**（[combat.ts#L780](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L780)）与 **敌方定身跳合**（[L401](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L401)）；
     - ② **多段连招绝招（`hits: 2..6`）**（[combat.ts#L878-L930](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L878-L930)）：如 6 连剑若每段独立 3 行 = 18 行，会直接撑破 `07` §5.2「一屏 6~7 行免滚动」假设；
     - ③ **加力（`fpPlus`）耗内力反馈**：命中扣除 `dmgRes.fpSpent`（[combat.ts#L347](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L347)）目前战报只字不提，易让玩家误以为内力凭空蒸发；
     - ④ **逃跑失败 + 敌方反击**（[combat.ts#L1158-L1166](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1158-L1166)）与 **敌方先手开战**（[L747-L751](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L747-L751)）：在单帧聚焦“仅保留当前 1 合”下，须明确将本合内的「逃跑失败提示 / 开战先手提示 + 敌方反击」归为同一合原子展示，绝不被后者清掉前者！
- **可验证验收标准**：
  1. 两份文档统一：脱战吸气命令定名为 `RECOVER_HP`（`parser.ts` 按是否在战斗将 `xiqi / 吸气` 自动分流至 `COMBAT_INHALE` / `RECOVER_HP`）；`[休整]` 抽屉的吸气预估直调 `computeInhaleRecoveryCost` + 部分回血逻辑，疗伤按钮动态展示 `内功不足 / 内力不足 / 重伤(<33%)须服药或宿店` 三种原因；
  2. 两份文档统一采纳 **3 行 3 拍式（`└ `）**：第 1 行普攻写 `【{攻击者} → {受击者}】{武学名}`（绝招写 `【{攻击者} → {受击者}】绝招·{武学名}「{绝招名}」`），第 2 行复用现有 `attack_prose` + 部位伤词（零破坏 `SkillDef` Schema），第 3 行结算行按敌我双色输出受击人名、外伤扣血、内伤上限折损、剩余血量，并在 `fpSpent > 0` 时附 `· 耗内 N`、施加定身/僵直时附 `· 定身/僵直 N 合`；
  3. 补齐上述 5 类战斗分支（僵直/定身、多段连招单头合并/分击摘要、加力耗内、逃跑失败+反击、敌先手开战）的精确模板与单合原子归组规则。

---

### `V11-D1-07` [P1 重要缺口 · 内容拓扑与引擎能力对齐] `08` Pack 1 舆图拓扑反直觉、Pack 2 师承软锁隐患及表 B 实码偏差

- **责任作者**：`lore-architect`（修订 `08-hero-lore-and-content-blueprint.md` §执行摘要、§4.3–4.4、§5.2）
- **一手证据**：
  1. **Pack 1 舆图拓扑反直觉与回血入口双轨**：
     - `08` §4.3 的 12 节点舆图中，`书院` 成为 4 出口交通枢纽（连接 `西街`、`武馆`、`县衙`、`南郊`），玩家从 `小院 → 西街` 后**必须穿过书院才能进武馆**（3 步），去铁匠铺更要绕 4 步，既违背现实街镇布局，也与 M0 西街临近武馆的设定冲突；
     - 同节给 `anping_home` 设了内联物【旧木榻】（免费小憩回外伤），若用 `inline_inspectable` 写死效果，会与 `REST_AT_INN` 形成两套割裂逻辑（且 `anping_home` 同段 3 个内联词须明确遵守 [schemas.ts#L1278-L1285](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L1278-L1285) 相邻关键词间隔 `>= 4` 汉字的 Lint 红线）。
  2. **Pack 2 师承切换软锁隐患 & 缺少 `exp 1万~40万` 经验/银两成长曲线**：
     - `08` §5.2 提出 `PlayerState.teacherId` 与 `ConditionExpr { type: 'teacher' }`，但未约定“拜二师/掌门覆写 `teacherId` 后，一代师父的 `teachable_skills` 应按 `sect == sect_xxx` 而非 `teacher == 一代师父` 放行”——否则拜二师后将永久无法向一代师父补齐尚未学满的基础/过渡技能（经典软锁！）；
     - `08` §4.4 规划 Pack 2 终极绝学需武学 150 级（`exp >= 337,500`）且目标为“一代宗师（`exp >= 409,600`）”，但未列出 Pack 1→Pack 2 中段（`exp 1万~40万`）的主要经验与银两供给来源（尤其动态悬赏归为 P1，需给出经验倍率/冷却基准值验证能否支撑 10+ 小时平滑推进）。
  3. **一手代码实况纠偏与表 B 两处遗漏**：
     - **实码纠偏**：`08` 执行摘要与 §5.2 表 B 称 `PureTextOverlaySheet.tsx` L82/468/765 与 `ContextQuickTextRow.tsx` L738 常驻渲染法力/法术槽/冥思；实查代码，[PureTextOverlaySheet.tsx#L468](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L468)（`charVm.maxmp > 0 || charVm.fullMp > 0`）、[L516](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L516)、[L718](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L718) 与 [ContextQuickTextRow.tsx#L744](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L744) **均已按 `maxmp > 0` 动态隐藏**！在 `v0.1.0` 中真正向玩家暴露“茅山法术”的是 [naming.yaml#L86-L110](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L86-L110)（`sect_wanshou` / `sect_tianshi` 的 `hard_innate_gate: true` 被 [CharacterCreateView.tsx#L103-L108](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L103-L108) 在默认 20/20/20/20 建角页直接弹出「茅山·天师道非先天悟性二十八以上不传真诀」警示！）与 [parser.ts#L111](file:///D:/projects/wuxia-mud/packages/engine/src/parser.ts#L111) 的 `mingsi/冥思` 指令。
     - **表 B 遗漏 2 项**：① `anping_home`【陈年酒坛】（饮女儿红快进 3 时辰）目前引擎 `EffectExpr` **无 `advance_time` 效果**（只有强行全回血食水的 `rest_inn`），须补入表 B；② [balance.yaml#L20](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L20) `max_learned_skills: 20`，学全 8 基本功 + 安平 2 门过渡功 + 本派 6 门 + 散人秘籍将逼近或撞破 20 格上限，须在表 B 明确将 `max_learned_skills` 上调至 `30`（或提供忘功/不占格机制）。
- **可验证验收标准**：
  1. 重排 Pack 1 12 节点舆图拓扑（保持 `<= 14` 全角列、单节点出口 `<= 4`），由街头主干（如西街/集市/南街）承接枢纽，确保 `小院 → 西街 → 武馆` 最多 2 步直达、书院不再充当 4 路交通十字口；统一 `anping_home` 小憩至 `REST_AT_INN` 契约；
  2. 补充一代师父按 `sect` 放行防软锁规则 + Pack 1/2/3 简要经验/银两供给锚点表；
  3. 修正 `08` 关于“茅山法术露馅源码位置”的表述，并在 §5.2 表 B 补入 `advance_time` 效果与 `max_learned_skills` 容量决策。

---

### `V11-D1-08` [P2 建议优化] 源码行号引用微调、URL 笔误及复用既有 `runInstantBatch` 方案

- **责任作者**：`mobile-architect`（`06`）与 `pkuxkx-researcher`（`07`）
- **具体证据与建议**：
  1. **`06` 三处行号小偏差**：`AUD-01` 引用的主角名实位于 [combat.ts#L430](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L430)、[L806](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L806)、[L895](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L895)（非 `L793`）；`AUD-08` 实位于 [ContextQuickTextRow.tsx#L475-L480](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L475-L480)（非 `L534-538`）与 [PureTextOverlaySheet.tsx#L524-L529](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L524-L529)（非 `L550-553`）；请顺手校准以便后续开发按图索骥。
  2. **`07` §8 外部链接笔误**：第 10 条「属性与打坐/疗伤说明」URL 末尾误拼为 `%E6%80%8E`（`怎`），应与 §2.1 统一为 `%E6%98%8E`（`明`）。
  3. **打坐聚合零侵入复用建议**：[gameStore.ts#L939-L961](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L939-L961) 现已存在同步方法 `runInstantBatch`，且 [batch.ts#L273](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L273) 的 `one_step`（破境）已原生支持走到 `+1 maxfp` / `+1 级` 即停！建议前台默认改为 `one_step` + 同步聚合结算（`cultivation.ts` 接受可选 `{ silentLog?: boolean }`，由 `stepBatch` 在结束时统一写 **1 条汇总日志**），既彻底根除 `260ms` 40 连闪与 `recentLogs` 刷爆，又 100% 保持 `createBatchStepper` 契约与 `cli-runner` 5/5 黄金回归测试零破坏！

---

## 三、Round 2 复核放行条件

待 `mobile-architect`（`06`）、`pkuxkx-researcher`（`07`）与 `lore-architect`（`08`）闭环上述 **`P0 = 2`（`V11-D1-01 ~ 02`）** 与 **`P1 = 5`（`V11-D1-03 ~ 07`）**（及顺手处理 `P2 = 1`），提交 `cr-domain` 执行 Round 2 逐条复核并签发 `SIGN-OFF: PASS`。

---

## 四、Round 2 独立复核与最终签收（PASS）

> **复核时间**：2026-12-29 | **复核人**：`cr-domain`（领域还原、数值一致性与洁净室审查员 · `Gemini Neon XHigh`）
> **复核对象**：修订后的 [06-mechanics-bug-audit.md](file:///D:/projects/wuxia-mud/docs/research/06-mechanics-bug-audit.md)（175 行，35,718 B）、[07-pkuxkx-ux-and-combat-clarity.md](file:///D:/projects/wuxia-mud/docs/research/07-pkuxkx-ux-and-combat-clarity.md)（415 行，61,192 B）、[08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md)（396 行，66,976 B）——均已逐行通读并运行脚本自动化核验。

### 1. Round 1 全部议题逐条一手核销（`8/8 CLOSED`）

| 编号 | 级别 | Round 2 一手核验证据 | 状态 |
| :--- | :---: | :--- | :---: |
| **`V11-D1-01`** | **P0** | 核读 `06` §1、§2.3 与 §6：已正式增补 **`AUD-11`**（`stats.ts:405,409` `syncPlayerDerivedCaps` 禁向下截断已炼成的 `maxfp`/`maxmp`，仅按 `max_energy_cap` 封顶、`derived.fullFp` 仅限继续增长）与 **`AUD-12`**（`combat.ts:397,590-601,624-632` 友好切磋 `spar` 置 `internalInjury = 0` 且保底 `hp >= 1`，含周教头 `spar_loss` 无损单测）；`07` §2.1 亦同步引用对齐。 | **CLOSED** |
| **`V11-D1-02`** | **P0** | 对 `08` 正文（§执行摘要 ~ §六，剔除追踪表）执行全量高重合词扫描：`BODY8_OVERLAP_HITS = 0`（`神倒鬼跌`、`三环套月`、`梅雪六出`、`寒潭蛇胆`、`化掌为刀`、`八卦刀影掌`、`八阵刀影掌`、`兰花点穴手`、`燕孤城`、`玄铁堡`、`青龙寨`、`震/挤/缠字诀`、`落英拂兵` 等全部清零，全六派武学/绝招/奇遇/六岭匪寨均重构为 100% 独立原创表达）；§2.2 与仓库现有 `content/core/naming.yaml` 100% 一致（如实列明 `花间阁`/`玄影门` 等既已落盘名）；§4.3 ① 明确 `anping_demo` 冻结测试夹具隔离 + `wuxia-world.bundle.json` 双目标编译 + 老存档核心 ID 兼容，且同步列出 `content-schema.test.ts:86-94` 与 `cr-round1-regressions.test.tsx:571-572` 测试更新点。 | **CLOSED** |
| **`V11-D1-03`** | **P1** | 核读 `06` §1、§2.3、§3.2 与 `07` §7.5：已完整纳入 **`AUD-13`**（`combat.ts:908+691` 冷却差一修复、`L991`/`L1144` `COMBAT_INHALE`/`COMBAT_FLEE` 补 `playerStunRounds > 0` 拦阻、`L968` 先写定身/僵直再构建 `frameSnapshot`）、**`AUD-14`**（满血/满食水拒吞消耗品 + `heal_pct` 报 `after - before` 实际增量）与 **`AUD-15`**（`batch.ts:36-50` 20% 饥渴门控仅限 `'until_stop'`，不误拦 `'single'`/`'one_step'`）。 | **CLOSED** |
| **`V11-D1-04`** | **P1** | 交叉核对 `06` §2.3 #4、`07` §2.1–2.2 #4 与 `08` §4.3/§5.2：三份文档完全统一为 **`NodeDef.rest_spot?: 'inn' \| 'bed'`**（严禁 `safe_zone` 大街穿帮）+ **满状态直接拦截** + **推进 `300s`（`advanceAge: false`）之后**写 `restCooldownUntilSec = virtualTimeSec + 180`（消除死锁与当场失效）；`07` 内部矛盾已消除，`v0.1.1`（仅 `anping_inn: 'inn'`）全复内外伤+内力且不白嫖食水，M1 按 `'bed'`（免费外伤+内力）vs `'inn'`（全复内外伤+内力）分层。 | **CLOSED** |
| **`V11-D1-05`** | **P1** | 核对 `06` §2.3 #5 与 `07` §2.2 #5：两份文档严守纯函数确定性铁律（严禁 `step()` 调 `Date.now()`），统一制定 `START_OFFLINE` 同源资格校验 + 禁重入覆写、引擎 `step()` 顶部单一闭关状态锁（仅放行只读命令 + 显式 **`RESOLVE_OFFLINE { nowUnixMs }`**）+ 前端 `visibilitychange`/行动前自动先出关结算，以及 `<60s` 友好说明与 `蓄力冲关 X/Y` 出关文案修复。 | **CLOSED** |
| **`V11-D1-06`** | **P1** | 核对 `06` §2.3/§3.2 与 `07` §2.2/§4.1–4.2/§6.2/§6.4：两份文档 100% 统一脱战吸气命令 `RECOVER_HP`（含 `fp < fullCost` 部分回血精确公式预览，草图 D 已按 `fpKfLv=27 -> 耗26内` 精确校准）、疗伤三态灰显提示（含 `<33%` 垂危重伤）、**3 行 3 拍双色战报**（`['opening','exchange','impact']`、`└ `、`TextSpanKind` 增 `'accent'`、去掉不存在的独立 `{招式名}` 字段），并完整覆盖僵直/定身跳合、多段 2–6 连招单头聚合、加力耗内标注、逃跑失败+反击、敌先手开战 5 类特殊战局。 | **CLOSED** |
| **`V11-D1-07`** | **P1** | 脚本实测 `08` §4.3 ② 重排后的 12 节点安平镇舆图：9 行全部严格 **`14` 全角列**、零重叠，由 `西街`/`集市`/`东街` 实景主街做枢纽、`书院`/`县衙`/`药铺`/`客栈`/`小院` 退为清幽单出口、`小院→西街→武馆` 2 步直达、`武馆→铁铺` 1 步直达、`西街 N→北郊` 承接 M0，每节点出口 `≤4`、NPC `≤3`；统一 `anping_home` (`rest_spot: 'bed'`) 走 `REST_AT_INN`；Pack 2 锁定一代师父按 `sect` 放行防断学软锁并补齐 5 段 `exp`（`0 ~ 150万+`）与银两成长锚点表；实码纠偏 `PureTextOverlaySheet` 已按 `maxmp>0` 隐藏法力，真源锁定 `naming.yaml` + `CharacterCreateView` + `parser.ts`；表 A/B 补齐 `advance_time` 效果与 `max_learned_skills: 20 → 30`。 | **CLOSED** |
| **`V11-D1-08`** | **P2** | 脚本逐行复核 `06` 校准后的源码行号（`combat.ts:316,357,433,599,630,908,968,991,1144`、`stats.ts:405,409` 等）100% 精准；`07` §8 #10 URL 笔误已修正为 `%E6%98%8E`（`TypoUrl = False`）；两份文档均锁定复用既有 `gameStore.ts:939` `runInstantBatch` + `'one_step'` 与单跳引擎保 CLI 黄金回归。 | **CLOSED** |

### 2. 文件卫生与只读边界核验
- 三份修订文档编码全绿：`06`（`35,718 B`, `bom=False, crlf=0`）、`07`（`61,192 B`, `bom=False, crlf=0`）、`08`（`66,976 B`, `bom=False, crlf=0`）。
- 全程 0 业务源码修改，3 份方案在 `v0.1.1`（排雷 + 北侠级聚焦界面 + 去茅山入口 + 12 行 PWA SRI）与 `M1 / v0.2.0`（Pack 1 安平镇完整版 + 商店/拜师/随机分支/`advance_time`）波次切分及接口契约上实现 **100% 跨文档零分歧**。

### 3. Round 2 最终签收结论

- **结论**：**`SIGN-OFF: PASS`**（遗留 **`P0 = 0`，`P1 = 0`，`P2 = 0`**）。
- 领域机制、数值防坑、洁净室合规与纯武侠三期内容蓝图全部通过终审，可与 `cr-engineering` 汇合呈请用户拍板并推进 `v0.1.1` 与 `M1` 排期实施。
