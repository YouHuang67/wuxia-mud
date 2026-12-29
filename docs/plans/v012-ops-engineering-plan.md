# 《武侠文字坛（wuxia-mud）》`v0.1.2` 极简操作优化与战斗节奏工程落地方案
> **【文档状态 · 已被覆盖（施工严禁直接照搬）】**：全项目唯一单一真理源请以 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) 为准；本文核心 A1–A5 精华已完整吸收并升级至总纲与 `v012-ux`，旧手动闭关、漏删茅山/万兽及旧包体/测试清单已作废，逐行核对见 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md)。  
> **文档定位**：与 [hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md)（`@ops-ux-analyst`）配套，承接用户手机真机试玩 `v0.1.1` 后的 5 项核心痛点反馈及「**兼顾开发难度，沿用《英雄坛说》经典纯武侠框架避免复杂化，在此基础上专注优化手机端操作**」的最高指示，给出可直接交由工程代理施工的精确文件落点、公式、防套利契约、`< 150 KiB` 字节账本与测试更新清单。  
> **原则**：第一性原理 + 奥卡姆剃刀——零新第三方依赖、零新增第 5 底栏、零破坏 `SaveEnvelope v1` 老存档、零花哨新系统。  
> **基线状态**：纯规划文档，不修改任何业务源码，不执行 `git commit` / `git push`。当前 `v0.1.2` 工作树已完成「版本号 + 检查更新」按钮双签封存（`dist-pwa/assets` GNU `gzip -9 = 153,584 B / 153,600 B`，余量 **`16 B`**）。

---

## 0. 执行摘要：三档开发边界与 ROI 总览

严格按**开发难度 × 手机端体验收益**划死三档边界，防止范围膨胀：

| 档位与发布波次 | 核心项目 | 手机点击/回合降幅 | 预估源码改动 | 存档与包体影响 |
|---|---|---|---:|---|
| **Tier A · `v0.1.2` 立刻合入**<br/>*(与已封存「检查更新」同发，立竿见影止痛)* | **A1. 战斗命中重算 + 招架 25% 余震（单/多段拆支且招架不触发定身）**<br/>**A2. 砍除饱食/饮水消耗与 UI + 清理纯武侠死魔法桩**（肉包/清水转脱战小补给且封顶 `maxfp`；老水井转纯风物/传闻零套利）<br/>**A3. 切磋 `preSpar` 战前快照精确赋值复原 + 4 出口统一 + 切磋「收手」必成/禁误吃药**<br/>**A4. `[一键调息]`（6 分支含存量内力吸气/卧榻/0 上限）+ `[打坐冲关]` 解析步进直冲上限 + `[请教/演练]` 一键学满 + `stepBatch` 单拷贝紧循环**<br/>**A5. 3 项 `< 30` 行高 ROI 微优化**（空槽安全自动激发新武学与穿剑联动 / 单绝招 `<=6` 字首行直出 / 战败还阳满外伤气血） | · 强盗战 `15.5~24 合 → 5.8 合`<br/>· 战后整备 `6~10 步 → 1 下`<br/>· 打坐冲关 `90 下 → 1 下`<br/>· 请教满级 `40 下 → 1 下`<br/>· 单绝招 `2 下 → 1 下`<br/>· 食水打断 `归零` | 引擎 `~210` 行<br/>前端 `~-100/+95` 行<br/>内容 `~20` 行 | **`SaveEnvelope v1` 零升版 100% 兼容老档**；删食水 + 合并休整行 + 清理死魔法桩对冲增量，**净包体约 `-580 B ~ -140 B`**（落点 **`153,004 ~ 153,444 B < 153,450 B < 153,600 B`**），全区间稳留 `>= 156 B` 余量 |
| **Tier B · `M1 / Pack 1` 顺手带入**<br/>*(与安平镇 12 节点及内容 JSON 外置同波)* | · 14 列舆图点击已探节点快速直达（跨房 `walk_path`）<br/>· 商店批量购入（`×1 / ×5 / ×10`）与当铺一键典当杂物（锁死装备/秘籍/信物/奇遇品）<br/>· 义工/运石/垂钓连做去重复跑腿<br/>· 《江湖录》传闻自动收录与完成划掉（`resolve_rumor`）<br/>· 师承面板直接显示拜师/升阶差值 | 消除 Pack 1–3 跑图、采购、打工、记线索的重复点击 | 随 M1 内容与 `shop.ts` 自然落地 | M1 外置 `wuxia-world.<hash12>.json` 后代码包立回 `~136 KiB`，零包体焦虑 |
| **Tier C · 坚决砍掉不做**<br/>*(高复杂度/破平衡/偏离英雄坛骨架)* | · 战斗 `[守势/姿势]` 额外状态子系统（挤爆 360px 21px 首行、多段连招叠乘风险、`+160 B` 包体）<br/>· 复杂 NPC 日程/动态迁徙 AI 生态<br/>· 内嵌脚本引擎（Lua/JS eval）<br/>· 底栏第 5 页签或悬浮球<br/>· 离线自动刷怪挂机（保留纯武侠闭关打坐/练功） | 砍除开发负担与长期维护债，保持《英雄坛说》纯正明快节奏 | `0` 行 | 保护单人 + AI 长期可维护性 |

---

## 一、Tier A（`v0.1.2` 立刻合入）五大工程模块逐文件施工详规

### 1.1 模块 A1：战斗命中重算与招架卸力余震（根治 20+ 回合互闪）

#### ① 一手代码根因与精确改动点
1. **消除 `Lv 0..8` 三次方归零死区**（[formulas.ts#L114](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L114) `computeKfPower`）：
   - 现网实现 `floor(attr1^3 / 300) + expPower` 在新手阶段（`attr1 <= 6, exp < 100`）全部塌缩为 `Math.max(1, 0) = 1`，导致玩家领了【青钢长剑】（`hit +4`）与初学基本功在命中中完全等于 `0`。
   - **最小改动（1 行公式）**：
     ```ts
     const linearBase = 12 + attr1 * 3;
     const cubic = Math.floor((attr1 ** 3) / Math.max(1, powerDivisor));
     return Math.max(1, Math.floor(((linearBase + cubic + expPower) * attr2) / 100));
     ```
   - **后期渐近安全性**：至终局 `Lv 210`（`cubic + expPower ≈ 78,500`）时 `linearBase = 642` 仅占 **`0.8%`**，99% 收敛回既有三次方曲线，**100% 兼容 M1 全部 49 门武学系数与 `Gate-M4/M5`**。
2. **合并两段独立 `50%×50%` 乘法门为单骰三态 `10·AP : 3·DP : 2·PP` + 招架 25% 卸力余震**（[combat.ts#L307-L370](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L307-L370)）：
   - 现网先掷 `rollDodge < dp/(ap+dp)` 再掷 `rollParry < pp/(ap+pp)`，令全等级段同级战斗直接命中率锁死在 `0.5 × 0.5 = 25%`（每回合双方同时挥空概率高达 `56.25%`），且中期重招流打高闪流命中率暴跌至 `8.1%`（胜率仅 `4.9%`）。
   - **最小改动（替换两段 `if` 为 1 次 `nextInt`，净增 ~25 行）**：
     ```ts
     const wHit = Math.max(1, ap) * 10;
     const wDodge = Math.max(1, dp) * 3;
     const wParry = Math.max(1, pp) * 2;
     const roll = nextInt(state.rngState, wHit + wDodge + wParry);
     state.rngState = roll.next;
     ```
     - **分支 1 · 轻功闪避**（`roll.value < wDodge`，同级 **`20.0%`**）：`outcome = 'dodge'`，严格 **`0` 伤、`0` 内伤、`0` 耗内**，完整保留高轻功身法流“避实就虚、滴血不沾”的辨识度；
     - **分支 2 · 招架卸力**（`roll.value < wDodge + wParry`，同级 **`13.3%`**）：`outcome = 'parry'`，调用 `computePhysicalDamage` 计算基准伤后，**严格强制 `internalInjury = 0`**（招架核心价值：完全挡住内伤！），仅造成余震外伤：
       ```ts
       const chipDamage = Math.max(1, Math.floor(baseTotalDamage * 0.25) - Math.floor(params.targetPdef / 4));
       const chipFpSpent = Math.floor(dmgRes.fpSpent / 2);
       ```
       实际扣减目标 `hp`（`max(0, hp - chipDamage)`）与攻方 `fp`（`max(0, fp - chipFpSpent)`），并返回真实 `hpDamage: chipDamage` 供 `COMBAT_TURN` 事件与招架致死（`hp === 0`）结算正常触发；
       - **3 处 `combat.ts` 必改联动点（闭环 `HO-D1-03` & `OPS-PLAN-E-01`，防定身误触发、事件谎报 `damage: 0` 与多段错报）**：
         1) **单段与多段“直击命中”严格按 `outcome` 判定，招架永不触发点穴定身**：将 [combat.ts#L445](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L445)（`options.afterStrike(...)`）与 [combat.ts#L1084](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1084)（多段 `landedCount`）的判据从 `core.hpDamage > 0` 严格改为 **`core.outcome === 'hit' || core.outcome === 'special'`**；[combat.ts#L1002-L1013,#L1105](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1002-L1013) 的 `target_stun_rounds` 仅在至少 1 击直击时触发——赋予「招架既防内伤、亦挡点穴/控制/缴械」的清晰战术价值；
         2) **单段 `executeSingleStrike` 拆出独立 `parry` 分支与真实事件回报**（[combat.ts#L456-L484](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L456-L484)）：`dodge` 单独保持 `hpDamage: 0`、`plain` 文案 `轻功闪避，未受损伤`；`parry` 拆为独立分支，返回真实 `hpDamage: core.hpDamage`（`chipDamage`）、`internalInjury: 0`、`fpSpent: core.fpSpent`（确保下游 [combat.ts#L599,#L921,#L1058](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L599) 派发的 `COMBAT_TURN.damage === chipDamage` 不再谎报 `0`），第 3 拍 `impact` 保留 `applyFrameAtBeat: true` 防剧透并按 `AUD-01/09` 目标绑定双色输出（玩家受震 `damage`：`└ 【你】招架受震：余震气血 -${core.hpDamage}`；敌方受震 `accent`：`└ ${params.targetName}：招架卸力，余震气血 -${core.hpDamage}`，均附 `（剩 ${remHp}/${remMax}${fullHint}...）`）；
         3) **多段绝招循环改按 `core.outcome` 分支**（[combat.ts#L1084-L1118](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1084-L1118)）：`hit/special` 计入直击数 `landedCount` 与 `totalHpDamage`；显式新增 `else if (core.outcome === 'parry')`——累加 `totalHpDamage += core.hpDamage`、输出 `第${h + 1}击被招架（余震-${core.hpDamage}）`、**不递增 `landedCount`**（消除现网先判 `hpDamage > 0` 把招架错报成“命中胸口（）”的 Bug）；当全段均遭招架（`landedCount === 0 && totalHpDamage > 0`）时，合计行显示 `└ 合计：${npc.name} 全数招架卸力，余震气血 -${totalHpDamage}` 而非 `连中 0/N 招`；
     - **分支 3 · 实打实直击**（其余，同级 **`66.7%`**）：`100%` 伤害 + 正常破防内伤（切磋 `spar` 仍 `0` 内伤）+ 全额耗 `fpSpent`。
   - **眩晕联动验证**：现网 `targetStunned` 对 `dp, pp` 除以 `stun_defense_divisor (3)`，在新权重下同级直击率由 `66.7%` 跃升至 **`85.7%`**，点穴定身收益清晰可感。
3. **新手空手防懵逼 1 句自然引导**（[content/packs/anping_demo/dialogues.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/dialogues.yaml) `dlg_evil_ruffian`）：
   - `N=4,000` 场蒙特卡洛核验表明：新模型下**持青钢剑 Lv0 打疤面恶徒仅 `5.8` 合（`p90 = 8` 合，胜率 `87.0%`）**，高闪流仍能闪掉 `49.3%` 且重招流胜率由 `4.9%` 恢复为 `51.9%`；唯独完全空手 Lv0 硬刚强盗胜率降为 `16%`。
   - 在 `dlg_evil_ruffian` `start.lines` 加 1 条带条件对白（仅当未持有武器且 `exp < 60` 显示）：`「瞧你赤手空拳也敢往北郊闯？不妨先回西街找周教头讨把练手剑再说！」`——0 行引擎代码，自然引导新手进武馆。

---

### 1.2 模块 A2：砍除饱食/饮水生存条（`SaveEnvelope v1` 零迁移无损方案）

#### ① 存档兼容铁律（严禁删除 `PlayerState.food / water`！）
- 实核 [save.ts#L114](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L114) 在执行任何 `migrations` **之前**先验 `sha256Hex(JSON.stringify(rawState))`，且 [save.ts#L213](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L213) `REQUIRED_PLAYER_NUMERIC_FIELDS` 强校验 `food`、`water` 为有限数值。
- **零破坏策略**：保持 `CURRENT_SAVE_SCHEMA_VERSION = 1`，**保留 `PlayerState.food / water` 静默数值字段**（新档照常初始化为 `100`，老档与老 `WXM1` 密令无需迁移器即可 **100% 原生秒读**）；仅停用消耗、拦截与全部 UI 曝光。

#### ② 全仓精确改造点清单（一手定位，零遗漏）
| 文件与行号 | 改造内容 | 行为/兼容保障 |
|---|---|---|
| [clock.ts#L159-L171](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L159-L171) | 停扣 `p.food` / `p.water`；保持既有 `consumeSurvival` 开关继续驱动脱战温和自然恢复（`if (state.activeCombat === null)`，不再前置要求 `p.food > 0 && p.water > 0`） | 步进/修炼不再掉饥渴，脱战慢回血回内平滑生效且不破坏 `offline_freezes_survival` 语义 |
| [cultivation.ts#L136,#L301,#L448,#L609](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L136) | 移除 `learn` / `practice` / `meditate_fp` / `meditate_mp` 4 处 `if (state.player.food <= 0 \|\| state.player.water <= 0)` 阻塞 | 修炼与打坐永不再被饥渴中途打断 |
| [batch.ts#L44-L64](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L44-L64) | 移除 `checkStopPolicyBeforeTick` 中 `minHungerRatio` / `minThirstRatio` 提前中断分支 | 连修/一键打坐不再在 20% 食水处中断 |
| [queries.ts#L82-L90,#L941](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L82-L90) | `selectStatusHeader` 删除 `饥饿/腹饥/干渴/口渴` 4 条告警；`selectRestMenuPreview` 删除 `p.food <= 0 \|\| p.water <= 0` 禁用分支 | 探索顶栏只保留 `[内伤]`、`·危` 与 `暂存待取` 高价值告警 |
| [PureTextStatusHeader.tsx#L228-L238](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L228-L238) | 删除 `minH/minT` 与 `饥饿/腹饥/干渴/口渴` 判断，只保留 `state.overflowStash.length > 0 ? '暂存待取' : null` | 顶栏彻底清爽，**单处直省 `~120 B` gzip** |
| [ContextQuickTextRow.tsx#L504,#L534,#L708](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L504) | 删除休整抽屉 `饱食/饮水` 展示行；将 `冻结食水与年岁` 改为 `不增年岁` | 抽屉信息更聚焦血/内 |
| [PureTextOverlaySheet.tsx#L454](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L454) | 人物页删除 `饱食/饮水` 一行；顺手将 [CharacterCreateView.tsx#L22](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L22) `膂力` 副标 `外攻·负重` 改为更准确的 `外攻·招架` | 创角与人物页全零食水残留 |
| [cultivation.ts#L582-L680](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L582-L680) + [ContextQuickTextRow.tsx#L191,#L372,#L519-L527](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L519-L527) + [PureTextOverlaySheet.tsx#L686-L690](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L686-L690) | **清理纯武侠死魔法桩（`OPS-PLAN-E-05`，原安全阀 1 提为 Tier A 默认减重项）**：将 `meditateMpInPlace`（~100 行永不触达的道法死代码）精简为 5 行纯武侠拒绝桩，移除 `quick-meditate-mp-btn`、`combat-mp-plus-cycle` 与 `PureTextOverlaySheet` 冥思死分支（同时**完整保留 `SaveEnvelope v1` `mp/maxmp/mpPlus` 数值字段**与 `MEDITATE_MP` 协议路由） | 零单测破坏（`mobile-web/tests` 零引用，`conditions-effects-guards.test.ts#L220` 本就只断言 `stoppedBy === 'rejected'`），同步消除死代码提升覆盖率并**立省 `-420 ~ -540 B` gzip** |
| [effects.ts#L286-L293,#L448-L451,#L508-L514](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L508-L514) | ① 客栈/卧榻宿歇文案去除 `食水请自备补给` 字样；<br/>② **防套利必修（`HO-D1-01` & `OPS-PLAN-E-03`）**：修正 `applyEffectsInPlace` 的 `case 'fp'`（`#L510`）——当 `delta > 0` 时封顶于 **`Math.max(p.fp, p.maxfp)`**（而非现网 `p.maxfp * 2`！回满至 `maxfp` 且不倒扣已打坐超储的内力，**彻底杜绝任何饮水/道具把 `fp` 灌超 `maxfp` 白嫖破境**；`delta < 0` 下限仍为 `0`），并与 `#L286-L293` `checkItemUseEffectiveness` 拉齐；<br/>③ **补齐 `maxfp === 0` 清晰 `AUD-14` 提示（`OPS-PLAN-E-03`）**：当纯补内力道具（如竹筒清水）遇 `p.maxfp === 0` 时，`checkItemUseEffectiveness` 返回 **`尚未凝炼内力上限，须先拜师习得内功并打坐冲关后方可饮用补内。`**（替代泛泛的“内力已满”） | 彻底堵死“清水灌穿 `2×maxfp` 0 秒无限冲内力上限”漏洞，且开局误点清水提示直白清晰 |
| [content/core/common-items.yaml#L40-L71](file:///D:/projects/wuxia-mud/content/core/common-items.yaml#L40-L71) & [content/packs/anping_demo/maps.yaml#L25-L31](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml#L25-L31) | ① `item_steamed_bun`（热肉包，`10两`）改为脱战 `add_stat: hp +45`（外伤补给）；<br/>② `item_clear_water`（竹筒清水，`8两`）改为脱战 `add_stat: fp +35`（受 `effects.ts#L510` 封顶于 `maxfp`，绝不灌入双倍破境区）；<br/>③ **西街【老水井】防免费永动机重设计（`HO-D1-01` & `OPS-PLAN-E-03` · 方案甲，两文统一）**：彻底移除 `set_stat: water` 与任何回血/回内数值，改为**纯市井烟火风物 + 江湖传闻提示**（`once: false`，仅 `narrative` 描写清冽井水与挑水乡邻闲话，附 `add_rumor` 提示“东面悦来客栈可免费宿歇、向周教头讨剑可防北郊恶徒”），零引擎代码、绝不架空客栈/肉包/一键调息经济！ | 保留原 `item_id` 与市井氛围，`AUD-14` 自动拦截满血/满内误服，零免费泉水套利 |

---

### 1.3 模块 A3：切磋（`spar`）`preSpar` 战前快照复原与 3 重防白嫖闭环

严格裁定采纳**「战前快照 `preSpar` 复原」**（否决“切磋后无条件拉满 `maxhp/maxfp`”——后者允许残血玩家野外点 `切磋 → 秒逃` 0 成本白嫖满血满内）。

1. **Tier 1 可选快照字段**（[state-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts) + [state-utils.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts) + [save.ts#L277](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L277)）：
   - `ActiveCombatState` 新增可选字段：`preSpar?: { hp: number; maxhp: number; fp: number; mp: number }`；
   - `cloneState()` 显式深拷贝 `preSpar`；
   - `isValidActiveCombat()` 仅在 `v['preSpar'] !== undefined` 时校验 4 个有限数值，**100% 兼容旧版战中存档**（若老版战中切磋存档缺 `preSpar`，退战时回退为 `hp = Math.max(1, hp)` 不崩溃）。
2. **开战建照 + 切磋禁误吃真药**（[combat.ts#L778](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L778), [#L1242](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1242)）：
   - `startCombatInPlace(mode === 'spar')` 写入 `preSpar: { hp: p.hp, maxhp: p.maxhp, fp: p.fp, mp: p.mp }`；
   - `resolveCombatUseItemInPlace` 在 `c.mode === 'spar'` 时直接友好拦截：`切磋点到为止，战后自动复原状态，无需耗费丹药。`（防玩家在切磋中误吞 80 两金创药后被快照覆盖白亏银两；同步在 `ContextQuickTextRow.tsx` 切磋态隐藏 `[服药]` 钮，画面更清爽！）。
3. **4 处退战出口精确赋值回写 + 切磋「收手」100% 必成（闭环 `OPS-PLAN-E-02`）**（[combat.ts#L680,#L711,#L749,#L1339](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L680) + [queries.ts#L502](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L502)）：
   - 抽取共用函数 `restoreSparVitalsInPlace(state, reg)`：仅当 `c.mode === 'spar' && c.preSpar` 时执行**精确赋值还原快照**（**严禁使用 `Math.max(cur, snap)`**——后者会被「残血有内进切磋 → 第 1 合点战内 `[吸气]` 满血 → 第 2 合点 100% 必成 `[收手]`」双向取高白嫖满血且 0 耗内！）：
     ```ts
     p.maxhp = snap.maxhp;
     p.hp = snap.hp;
     p.fp = snap.fp;
     p.mp = snap.mp;
     syncPlayerDerivedCaps(state, reg);
     ```
     在 `spar_win` / `spar_loss` / `COMBAT_FLEE` / `max_rounds_draw` **全部 4 处统一调用**！
   - **低成本神体验加分（~6 行）**：当 `c.mode === 'spar'` 时，`selectCombatTextDeck` 将逃跑按钮文案显示为 **`收手`**（且即便对 Boss 切磋或自身僵直中均允许收手——`AUD-13` 僵直禁逃与 Boss 禁逃仅限 `duel` 生死决斗！），`resolveCombatFleeInPlace` 跳过逃跑掷骰 **100% 即刻拱手罢手**并触发 `restoreSparVitalsInPlace`；切磋 `COMBAT_FLEE`（「收手」）保持事件 `result: 'fled'` 且**绝不累加 `npcOverrides[id].defeatedCount`**——告别“和周教头切磋想停手却逃跑失败反挨一剑”的荒诞体验！
   - **最终玩家体感**：满状态找师长/对手切磋 → 打完无论胜负/收手 **100% 满血满内零损耗**；带旧伤残血切磋 → 战后精确回退至战前原样（哪怕战中点过吸气亦无法白嫖），**零洗内伤/零白嫖回血漏洞**。

---

### 1.4 模块 A4：一键调息（`AUTO_RECOVER`）、一键冲关、一键学满与紧循环引擎

#### ① 新增引擎纯命令 `AUTO_RECOVER`（`protocol-types.ts` + `cultivation.ts` + `engine.ts` + `parser.ts`）
实现 `autoRecoverInPlace(state, reg)`（~85 行，内存单拷贝紧循环），严格处理 **7 种状态边界（闭环 `HO-D1-02` & `OPS-PLAN-E-03`）**：
1. **已全满 0 秒早退**：若 `p.hp >= d.fullHp && p.maxhp >= d.fullHp && p.fp >= p.maxfp`（无任何外伤/内伤/缺内），立即返回 `accepted: false`（`气血与内力皆已充盈，无需调息。`），**推进 `0` 秒时钟**；
2. **安全客栈 / 无内伤卧榻宿歇优先（且不被冷却卡死）**：
   - 若当前节点 `rest_spot === 'inn'` 且 `restCooldownUntilSec` 未冷却 → 直接执行 `executeRestAtSpotInPlace(state, 'inn', reg)` 一步全复；
   - 若当前节点 `rest_spot === 'bed'` 且未冷却且**无内伤**（`p.maxhp >= d.fullHp`）→ 执行卧榻小憩一步复原；
   - 若客栈/卧榻正在冷却中、带内伤或不在宿歇点 → **不报错卡死，平滑穿透到后续分支**！
3. **有门派内功且 `maxfp > 0` 时的确定性紧循环（单次 `cloneState`，带防死循环进益守卫）**：
   - 记初态 `(hp0, maxhp0, fp0, t0)`，设安全上限 `MAX_RECOVER_STEPS = 240`：
     - **阶段 A（修内伤）**：当 `p.maxhp < d.fullHp` 且满足 `heal_min_force_lv`、`heal_min_maxfp`、`maxhp >= fullHp * heal_min_maxhp_ratio` 时：若 `p.fp < heal_fp_cost` 则先调用只回内不冲双倍破境的内部辅助 `refillFpTickInPlace(state, reg)`（`fp` 封顶到 `maxfp`，推进 `meditate_fill_only_sec` 比例时钟），再调用 `healInjuryInPlace`（静默日志）；
     - **带内伤卧榻零卡死兜底（`OPS-PLAN-E-03`）**：若身处未冷却 `rest_spot === 'bed'` 且带内伤，且阶段 A 因内功等级/内力上限/重伤线未达标**无法自疗内伤**，同时 `p.hp < p.maxhp || p.fp < p.maxfp` → 直接调用 `executeRestAtSpotInPlace(state, 'bed', reg)` 一步先复外伤与内力，并在返回日志明示剩余内伤须服金创药或赴客栈宿歇；
     - **阶段 B（补外伤）**：当 `p.hp < p.maxhp` 时：若 `p.fp <= 0` 先 `refillFpTickInPlace`，再调 `recoverHpOutOfCombatInPlace`；
     - **阶段 C（聚回内力）**：当 `p.fp < p.maxfp` 时：循环 `refillFpTickInPlace` 直至 `p.fp >= p.maxfp`；
     - **每轮严格进益守卫**：若整轮未改变 `(hp, maxhp, fp)` 任一值立即 `break`（数学保证永不死循环）。
   - 若本轮发生实际恢复，统一输出 **1 条精炼战后总结**（附耗费时辰与遗留提醒，如 `调息片刻（历时约 2 分钟）：内伤 +15，气血 100/100，内力 80/80。`；若内伤过重不足三成或内功不足无法自疗，明示 `外伤已复，尚余内伤须服【金创药】或赴客栈宿歇`）。
4. **显式处理「已配门派内功但 `maxfp === 0`」态（`HO-D1-02` & `OPS-PLAN-E-03` 防空转）**：
   - 新手刚借 QoL-1 自动激发《归元吐纳功》尚未打坐时，`hasActiveSectForce === true` 但 `p.maxfp === 0`；
   - 若身处未冷却 `bed` 且 `p.hp < p.maxhp` → 先执行卧榻小憩恢复外伤（附剩余内伤提醒）；否则 `autoRecoverInPlace` 与 `selectRestMenuPreview` 直接返回可操作提示（推进 `0` 秒）：**`内力上限尚为 0，请先点一次「打坐冲关」凝炼内力，或赴客栈宿歇/服金创药。`**
5. **未激发门派内功但有存量 `fp > 0` 时保留脱战吸气补外伤（`OPS-PLAN-E-03` · 保护 `AUD-04/11` 不退化）**：
   - 若身处未冷却 `bed` 且 `(p.hp < p.maxhp || p.fp < p.maxfp)` → 先执行卧榻小憩恢复外伤与内力（附剩余内伤提醒）；
   - 否则若 `!hasActiveSectForce && p.hp < p.maxhp && p.fp > 0` → 直接调用 `recoverHpOutOfCombatInPlace` 耗存量内力补外伤（如仍余内伤则附提示），确保抽屉移除独立 `[吸气]` 行后 [v011-clarity-and-rest.test.tsx#L96-L135](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L96-L135) 的无门派存量内力吸气场景零功能退化！
6. **无门派内功且无存量可用内力兜底**：若不在可歇客栈/卧榻、未激发门派内功且无法吸气，返回清晰 1 句行动指引（`0` 秒）：`尚未激发门派内功，可赴悦来客栈免费宿歇、服金创药，或向师长请教内功心法。`
7. **CLI 与兼容命令**：`parser.ts` 新增 `调息 / tiaoxi` 映射至 `AUTO_RECOVER`，同时**保留**引擎 `RECOVER_HP` / `HEAL_INJURY` 命令与 CLI `吸气 / 疗伤` 短令（不破坏老脚本与测试）。

#### ② `stepBatch` 单拷贝紧循环 + `meditate_fp` 步进等价解析（[batch.ts#L396](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L396) · 闭环 `HO-D1-02` & `OPS-PLAN-E-04`）
- **性能、截断与单测兼容三排雷**：现网 `stepBatch` 每 1 tick 触发 2 次 `cloneState`；经核算，`anping_demo` 打坐 `0 → 200` 需 `1,091` tick、`0 → 240` 需 `~1,460` tick、`0 → 500` 需 `3,811` tick，请教 `0 → 40` 级需 `~2,214` tick——`maxSteps: 600` 会半途截断！同时既有单测（[conditions-effects-guards.test.ts#L208](file:///D:/projects/wuxia-mud/packages/engine/tests/conditions-effects-guards.test.ts#L208) `maxSteps: 2`、[v011-mechanics-and-clarity.test.ts#L379,#L408](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L379) `maxSteps: 10/20`）精确断言 `executedSteps` 与 `stoppedBy`。
- **极简重构（~60 行，100% 确定性零截断 + 100% 兼容小 `maxSteps` 单测）**：
  1. **`meditate_fp`（`granularity === 'until_stop'`）采用「带 `remainingTicks` 预算的 `+1 maxfp` 破境解析步进」**：利用 [cultivation.ts#L506-L535](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L506-L535) 零 RNG 不变性，每轮计算到下次 `+1 maxfp` 破境所需精确 tick 数 `ticksToBreak = Math.ceil(Math.max(1, targetBreakthrough - p.fp) / gain)`：
     - 若 `ticksToBreak <= remainingTicks`：直接 O(1) 一步推进 `maxfp += 1`、`fp = maxfp`、同步 `fullHp` 成长与等价 `fillSec + perCapSec` 时钟，`executedSteps += ticksToBreak; remainingTicks -= ticksToBreak`（若 `policy.stopOnBreakthrough` 则以 `'breakthrough'` 停止）；
     - 若 `ticksToBreak > remainingTicks`（例如单测 `maxSteps: 2`）：精确推进剩余 `remainingTicks` 拍部分蓄力（`fp += remainingTicks * gain` + 等比例时钟），`executedSteps += remainingTicks`，以 `'max_steps'` 停止！
     - 前端 `[打坐冲关]`（[ContextQuickTextRow.tsx#L484](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L484) 与 [PureTextOverlaySheet.tsx#L673](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L673)）统一传 `granularity: 'until_stop', maxSteps: 50000`：`0 → 500` 仅 `500` 次轻量算术（`< 0.3 ms`）、终局 `0 → 2,500` 仅 `2,500` 次算术（`< 0.8 ms`），**全周期零截断**，且小 `maxSteps` 单测与逐 tick **100% 数学等价**！
  2. **`learn` / `practice`（`granularity === 'until_stop'`）采用入口单拷贝内存紧循环**：入口只做 1 次 `cloneState`，前端所有请教/演练入口（[ContextQuickTextRow.tsx#L666](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L666) 与 [PureTextOverlaySheet.tsx#L652](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L652)）统一将 `maxSteps` 提至 **`5000`**（`0 → 40` 级 `~2,214` 步一次直达瓶颈，`< 5 ms`）；严格保持既有 `stoppedBy` 返回语义与单条 `pushRecentLog`（`AUD-03`）汇总契约；`createBatchStepper` 原样保留兼容测试。

#### ③ 手机端交互减法（不增第 5 底栏，反而把 `[休整]` 抽屉从 5 项瘦身为 4 项！）
1. **`[休整]` 抽屉瘦身为 4 项高频直达**（[ContextQuickTextRow.tsx#L440-L515](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L440-L515) + [queries.ts#L855](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L855)）：
   - **第 1 行：`[一键调息 · 全复气血内力]`**（`testId="quick-auto-recover-btn"`，吸收原探索 `吸气` 与 `疗伤` 2 行；副标动态预览如 `全复血内 · 自动疗伤/回气`、`内力上限为0 · 先打坐冲关` 或 `气血内力已满`）；
   - **第 2 行：`[打坐冲关 · 直冲心法上限]`**（`testId="quick-meditate-fp-btn"`，移除抽屉粒度切换按钮，固定走解析步进 `granularity: 'until_stop', maxSteps: 50000`，**1 下直冲当前 `fullFp` 瓶颈**，0→500 零截断 1 次到位；副标明确显示 `当前上限 X / 心法极值 Y`）；
   - **第 3 行：`[歇息 · 安全宿歇]`**（仅客栈/卧榻显示）；
   - **第 4 行：`[闭关 · 离线修行]`**（有门派内功或闭关中显示）。
   - *(注：战斗中的 `[吸气]` 按钮完整保留，仅精简探索抽屉中的零散操作！)*
2. **`[请教 / 演练]` 默认「一键学满」**（[gameStore.ts#L714](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L714) + [ContextQuickTextRow.tsx#L38-L42,#L666](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L38-L42) + [PureTextOverlaySheet.tsx#L652](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L652)）：
   - 将 `gameStore.ts` 默认 `batchGranularity` 从 `'one_step'` 改为 **`'until_stop'`**，且 `learn`/`practice` 两处调用点 `maxSteps` 均提至 **`5000`**（单拷贝紧循环 `< 5 ms`，`0 → 40` 级零截断 1 次学满）；
   - `BATCH_GRANULARITY_OPTIONS` 从 3 档瘦身为清晰 2 档：**`[{ label: '一键学满', value: 'until_stop' }, { label: '升1级', value: 'one_step' }]`**（仅置于师承 `[请教]` 与武学页 `[演练]`，与上篇 `OPS-PLAN-E-03` 100% 统一）。

---

### 1.5 模块 A5：3 项 `< 30` 行高 ROI 低成本微优化（逐项核查实码确认安全）

经逐行排查现有 `apps/mobile-web/src/` 与 `packages/engine/src/`，筛选出以下 **3 项总计 `< 25` 行、极低成本但显著提升手机首小时流畅度** 的微优化（另核实 `prefs.combatSpeed` 与 `player.fpPlus` 现网均已自带跨战记忆，无需重复开发）：

| 编号 | 优化内容与精确落点 | 代码量 / 包体 | 安全性与防误伤边界 |
|---|---|---:|---|
| **QoL-1** | **首次习得新武学空槽安全自动激发 + 主动穿剑空槽联动（`HO-D1-04` & `OPS-PLAN-E-04`）**<br/>① 在 `stats.ts` 增 `autoEquipNewSkillIfSlotEmpty(state, skillId, reg)`，由 [effects.ts#L672](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L672)（`learn_skill`）与 [cultivation.ts#L230-L235](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L230-L235)（**严格在 `oldLevel === 0 && learned.level >= 1` 突破后**，绝不在 `#L156` 占位处）调用；<br/>② 在 [effects.ts#L134](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L134) `equipItemInPlace` 补 ~5 行：玩家**主动穿戴兵器**且 `equippedSkills.weapon === null` 时，若已习得（`level >= 1`）**恰好 1 门**匹配该 `weapon_type` 的非基础武学，自动激发主槽 | `~18` 行<br/>`~+75 B` | ① 绝不覆盖已有槽位；`force / dodge / unarmed` 空槽即自动激发；`weapon` 仅当已持匹配兵器或主动穿戴兵器且唯一匹配时激发；<br/>② **招架防失配硬锁（`OPS-PLAN-E-04`）**：**仅当本次调用确实把新武学写入了原本为 `null` 的 `weapon`（或 `unarmed`）主槽时**，才在 `parry === null` 时同步写入 `parry` 槽！若 `weapon` 主槽原本非空（例如已配 `basic_sword`），**严禁单独把新兵刃武学塞进空 `parry` 槽**（避免触发 [stats.ts#L249-L260](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L249-L260) `parry_requires_matching_attack` 失配降防）；<br/>③ **严禁拾取兵器自动穿戴兵器**（100% 保护空手流且零破坏 [cli-golden-replay.test.ts#L107](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L107)！） |
| **QoL-2** | **战斗仅 1 招绝招时首行 `<=6` 字按钮直出（`OPS-PLAN-E-04` 单行盒模型硬锁）**<br/>[ContextQuickTextRow.tsx#L317-L326](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L317-L326) + [tokens.css#L252](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L252)：仅当 `deck.specials.length === 1 && Array.from(sp.name).length <= 6` 时，首行直接渲染该绝招按钮（超长招名或 `>= 2` 招回退 `[绝招]` 抽屉），且 `.combat-deck-row > .chrome-action-btn` 补 `white-space: nowrap; overflow: hidden; text-overflow: ellipsis;` | `~10` 行<br/>`~+40 B` | 实测 `tokens.css#L252` 3 等分格在 `360px` 下文本净宽仅 `96px`（`~6.8` 个 `14px` 汉字）：**严禁在直出按钮上拼接长 `disabledReason`**（可用态仅显 `${sp.name}` 如 `流云疾刺`，冷却态最多显紧凑 `${sp.name}(${cd})` 或灰显 `${sp.name}` 并将 `sp.disabledReason` 置入 `title`），稳保 `17px/21px` 下 `row1SingleLine=true` |
| **QoL-3** | **战败还阳默认满外伤气血**<br/>[combat.ts#L737-L738](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L737-L738)：真战败还阳于 `homeNodeId` 时设 `maxhp = fullHp; hp = maxhp;`（原为 `hp = 1` 逼玩家回城后再补点一次调息） | `1` 行<br/>`0 B` | 战败已有强制传回 `homeNodeId` + 清空 `previousNodeId` + 推进时钟惩罚，零套利风险，体验直接顺滑 |

---

## 二、Tier B（`M1 / Pack 1` 顺手带入）与 Tier C（坚决砍掉）清单

### 2.1 Tier B：随 `M1 / Pack 1` 内容包与 JSON 外置顺手落地（零额外架构负担）
1. **14 列舆图点击已探节点一键直达**：依托引擎既已实现的 `BatchPlan(kind: 'walk_path')`（[batch.ts#L221](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L221)）与本境地图，在 Pack 1（12 节点）上线时为 `PureTextOverlaySheet` 的 `map` 视图允许点击任意已访节点做本地 BFS 步行直达（中途自动避开未解锁门控、只走纯安全区/已探路），把安平镇跨街跑腿 4–5 步压为 1 下；
2. **商店批量买入（`×1 / ×5 / ×10`）与当铺一键典当杂物**：直接写入 M1 `shop.ts`（`BUY_ITEM` / `SELL_ITEM` 已规划 `count` 参数），当铺一键典当**硬编码锁死**跳过已穿戴、`key_item`、`!sellable`、带 `manual_skills` 秘籍及奇遇换物标品；
3. **日常义工/运石/垂钓连做选项**：Pack 1 落盘时由 `random_branch` + 轻量循环支持“连钓 5 杆 / 连续打工”，告别重复点 15 下鱼塘；
4. **《江湖录》传闻自动收录与完成自动划掉**：随上篇 `resolve_rumor` 落地，让 10 条无箭头奇遇既保解谜乐趣又无需玩家拿纸笔抄线索；
5. **师承面板拜师/升阶差值直显**：复用引擎现有 `explainConditions()`，让玩家在 NPC 抽屉一眼看清“还差哪项属性/武学几级”。

### 2.2 Tier C：坚决砍掉不做（严控开发难度、坚守英雄坛纯武侠骨架）
1. **战斗 `[守势 / 拆招蓄势]` 新状态子系统**：
   - **否决理由（三重合规与 ROI 考量）**：① 现网战斗首行在 `360px @ 21px` 下放 3 按钮刚保单行，强塞第 4 按钮 `[守势]` 极易触发折行或挤坏 `44px` 触控区；② 叠加未来 M1.5 的 3–6 连击绝招存在倍率爆炸风险；③ 占用 `+160 B` 宝贵包体且新增战斗概念门槛。单靠 **A1 命中 `10:3:2` + 招架 25% 余震** 就已把实战压缩至 5–9 回合、赋予轻功/招架/加力/绝招清晰策略差异，完全无需加造“姿势系统”。
2. **复杂 NPC 动态日程 / 全图模拟生态**：违背英雄坛说“定点寻师、明快沙盒”灵魂，显著抬升调试与防软锁成本。
3. **内嵌脚本引擎 / 动态表达式求值 / 第 5 底栏 / 离线自动刷怪**：永久红线，坚决拒绝。

---

## 三、`< 150 KiB`（`153,600 B`）精准字节账本与二级备用安全阀

当前工作树（已含 `v0.1.2`「检查更新」按钮）一手实测基线：
- `dist-pwa/assets/index-wk10QVa1.js`：`466,290 B` raw / **`150,533 B`** GNU `gzip -9`
- `dist-pwa/assets/index-n8EyBhwo.css`：`11,928 B` raw / **`3,051 B`** GNU `gzip -9`
- **当前合计**：**`153,584 B`（`149.98 KiB`）**，距硬红线 `153,600 B`（`150.00 KiB`）仅余 **`16 B`**！

### 3.1 Tier A 逐项客户端 GNU `gzip -9` 字节估算账本（已纳入 `OPS-PLAN-E-05` 死魔法桩默认减重）

| 类别 | 模块与改动项 | 预估 GNU `gzip -9` 增量 |
|---|---|---:|
| **削减项（同批默认落地）** | ① 删除顶栏 `PureTextStatusHeader` 4 态食水告警与 `queries.ts` `alerts` 食水分支 | **`-140 ~ -180 B`** |
| | ② 删除人物页 / 休整抽屉 / 离线横幅 / 客栈文案中的食水文本与 `cultivation.ts` 4 处 + `batch.ts` 饥渴拦截 | **`-260 ~ -320 B`** |
| | ③ 探索 `[休整]` 抽屉合并原 `吸气` + `疗伤` 2 行为 1 行 `一键调息`，移除抽屉粒度按钮，`BATCH_GRANULARITY_OPTIONS` 3 档瘦身 2 档 | **`-180 ~ -220 B`** |
| | ④ **清理纯武侠死魔法桩（`OPS-PLAN-E-05` · 原安全阀 1 提为 Tier A 默认项）**：`meditateMpInPlace`（实测 `3,661 B` 源文）缩为 5 行拒绝桩 + 移除 `quick-meditate-mp-btn` / `combat-mp-plus-cycle` / `PureTextOverlaySheet` 冥思死分支（合计删除 `~5.16 KB` 死源码，保留 `SaveEnvelope v1` `mp` 静默字段） | **`-420 ~ -540 B`** |
| **削减合计** | | **`-1,000 ~ -1,260 B`** |
| **新增项（含 Round 1 全量 CR 补强）** | ① A1 命中线性底数 + `10:3:2` 单骰 + 招架 `25%` 余震 + `combat.ts` 单/多段拆支与招架禁定身 + 恶徒领剑提示 | **`+200 ~ +240 B`** |
| | ② A2 `effects.ts#L510` 正向 `fp` 封顶 + `maxfp === 0` 清水提示 + 肉包/清水/老水井纯风物 YAML | **`+25 ~ +40 B`** |
| | ③ A3 `preSpar` 精确赋值快照 + 4 出口统一恢复 + 切磋禁耗药 + 切磋「收手」必成 | **`+145 ~ +175 B`** |
| | ④ A4 `AUTO_RECOVER` 7 分支紧循环（含存量内力吸气/卧榻/0 上限）+ `meditate_fp` 带预算解析步进 + `learn/practice` 单拷贝紧循环 + 休整抽屉文案 | **`+210 ~ +275 B`** |
| | ⑤ A5 三项微优化（QoL-1 突破 `0→1` + 主动穿剑 + 招架防失配锁 / QoL-2 `<=6` 字直出 + `nowrap` / QoL-3 战败满血） | **`+100 ~ +130 B`** |
| **新增合计** | | **`+680 ~ +860 B`** |
| **最终净增量** | **同批先删后加预估落点（全区间严格 `< 153,450 B < 153,600 B`！）** | **`-580 B ~ -140 B`（落点 `153,004 ~ 153,444 B`，中值 `~153,224 B`，最坏亦稳留 `>= 156 B` 余量）** |

### 3.2 确定性二级备用安全阀（零功能损失，施工期如实测仍超 `153,450 B` 按序启用）

原安全阀 1 已直接纳入 Tier A 默认施工项（§3.1 削减项 ④）；若 Wave 2 实测包体仍逼近 `153,450 B`，按序启用以下 **2 级零妥协备用安全阀**：

1. **备用安全阀 A（原安全阀 2，立省 `~160–220 B`，零功能损失）**：精简 [PureTextOverlaySheet.tsx#L664-L709](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L664-L709) `skills` 页签末尾与顶栏 `[休整]` 抽屉完全重复的 `静修与闭关` 重复按钮，统一引导走顶部血量胶囊 1 键 `[休整]`。**必守约束（`HO-D1-05` & `OPS-PLAN-E-05`）**：① **必须完整保留 [PureTextOverlaySheet.tsx#L710-L714](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L710-L714) 的 `: isInjured ? (<div className="span-damage meta-sm">身负内伤…</div>)` 提示分支**（[storage-and-shell.test.tsx#L232](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L232) 强断言 `/身负内伤/`）；② 同步核对前端单测对 `skills` 页静修钮的断言，确保 `[休整]` 抽屉完整保留 `闭关 / 出关结算` 入口并与上篇 Tier B `B6` 离线演练规划连贯。
2. **备用安全阀 B（原安全阀 3，终极结构解法，立省 `~13,655 B` = `13.33 KiB`！）**：提前落地 [m1-extensibility-and-maintenance-architecture.md](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md) §1.4 的内容 JSON 外置（`dist-pwa/content/anping-demo.<hash12>.json` + Workbox SRI），代码包一步直降至 **`~140 KiB`**，彻底终结字节抠算。

> **硬性实施铁律**：A2（删食水 UI/逻辑 + 清理纯武侠死魔法桩）与 A1/A3/A4/A5 必须在**同一合并波次**完成验证，严禁只合新增项不落减重项导致 CI 击穿 `153,600 B`。

---

## 四、`SaveEnvelope v1` 兼容性、防套利核查与受影响测试清单

### 4.1 存档兼容与防套利 5 条硬红线
1. **老存档与旧 `WXM1` 100% 原生秒读**：`CURRENT_SAVE_SCHEMA_VERSION` 保持 `1`；`PlayerState.food / water` 保留为有限数值字段；`ActiveCombatState.preSpar` 为 Tier 1 可选字段（旧战中切磋档缺失时安全兜底）。
2. **绝无切磋白嫖回血/洗内伤漏洞**：`preSpar` 采用**精确赋值还原**覆盖全 4 退战出口（`spar_win` / `spar_loss` / `COMBAT_FLEE` / `max_rounds_draw`），杜绝 `Math.max(cur, snap)` 导致的「残血切磋吸气→收手白嫖满血」套利；切磋「收手」走 `result: 'fled'` 且不累加 `defeatedCount`。
3. **绝无切磋误吞丹药白亏**：`resolveCombatUseItemInPlace` 在 `spar` 态直接拦截，前端切磋态不展示 `[服药]` 钮。
4. **绝无一键调息死循环、空转老化或存量内力功能退化**：`AUTO_RECOVER` 满态 `0s` 早退、客栈冷却与带内伤卧榻平滑回退、支持 `!hasActiveSectForce && fp > 0` 存量内力吸气与 `maxfp === 0` 清晰指引、循环内置进益守卫与步数上限 `240`、汇总明确报告所耗虚拟时辰。
5. **绝不破坏空手流派构筑或诱发招架失配**：QoL-1 仅在首次习得非基础武学且目标槽为空时安全激发，仅当本次确实写入了原本为空的 `weapon`（或 `unarmed`）主槽时才联动写入空 `parry` 槽，绝不自动穿戴背包武器。

### 4.2 一手扫描确认的受影响测试清单（施工期同步更新，防盲跑红灯）

经静态扫描全仓 `18` 个测试与烟测文件，以下 **10 处既有测试文件** 的断言直接关联本次行为调整（另明确 `packages/engine/tests/fixtures.ts#L82-L90` 的引擎单测 Mock 景物 `ins_well` 与 `item_water_gourd` **保持不变**，继续覆盖通用 `add_stat: water/food` 效果器，零改动 [navigation-dialogue-formatter.test.ts#L148-L151](file:///D:/projects/wuxia-mud/packages/engine/tests/navigation-dialogue-formatter.test.ts#L148-L151)）：

| 测试文件 | 需同步更新的既有断言 | 需新增的核心回归单测 |
|---|---|---|
| [packages/engine/tests/prng-hash-formulas.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/prng-hash-formulas.test.ts) | 4 处 `computeKfPower` 精确期望值（补线性底数 `12 + 3·attr1`） | 验证 `Lv 0..8` 武器命中立即生效 & `Lv 210` 与旧三次方偏差 `< 1%` |
| [packages/engine/tests/combat.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/combat.test.ts) | 既有 `spar` 战后 `hp=1` 与真战败 `hp=1` 断言 | ① `10:3:2` 分布与招架 `25%` 余震严格 `0` 内伤（含单/多段 `COMBAT_TURN.damage === chipDamage`、招架余震**永不触发定身**/不增 `landedCount`、招架击倒至 `0 HP` 正常结算、多段全招架无空词括号）；② `preSpar` 4 退战出口全覆盖（满血全满 + 残血战中点吸气再收手零白嫖 + 收手不增 `defeatedCount` + 老档无 `preSpar` 兜底）；③ 切磋禁吃药 & 切磋「收手」100% 必成 |
| [packages/engine/tests/cultivation-clock-replay.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/cultivation-clock-replay.test.ts) & [conditions-effects-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/conditions-effects-guards.test.ts) | 移除或改写旧“食水归零拦截修炼 / 20% 饥渴中断批处理”断言（保留 `#L208` `maxSteps: 2` 与 `#L220` `meditate_mp` `rejected` 原样通过） | ① 步进/修炼 `food/water` 不再递减且永不中断；② `AUTO_RECOVER` 7 分支（满态 0s / 客栈与无内伤卧榻 / 带内伤卧榻回退 / 客栈冷却回退内功 / `maxfp===0` 指引 / `!force && fp>0` 存量吸气 / 无内功指引）；③ `meditate_fp` `0→500` 解析步进零截断（含 `maxSteps: 2` 精确兼容）& `learn` `0→40` `maxSteps: 5000` `< 5 ms`；④ QoL-1 突破 `0→1`、主动穿剑联动、主槽已有 `basic_sword` 时绝不单写 `parry` 防失配 |
| [packages/engine/tests/v011-mechanics-and-clarity.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts) | ① **必修（`OPS-PLAN-E-02`）**：将 `#L176-L232` `AUD-13` 僵直禁逃用例从 `mode: 'spar'` 切为 **`mode: 'duel'`**，并补 `mode: 'spar'` 下僵直态与 `is_boss: true` 均允许 100% `收手` 的正交断言；② 更新 `food/water` 拦截与 `spar` 结算相关旧断言 | 验证热肉包 `+45 hp` / 清水 `+35 fp` 严格受 `effects.ts#L510` `Math.max(p.fp, p.maxfp)` 封顶不灌穿双倍破境线 + `maxfp === 0` 清晰提示 + `AUD-14` 满态防浪费；验证【老水井】为纯风物/传闻零数值套利 |
| [packages/engine/tests/anping-demo-integration.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/anping-demo-integration.test.ts) | **补列（`OPS-PLAN-E-05`）**：`#L42-L45` 检视 `drink_anping_well` 原断言 `player.water > 50` 同步改为断言 `wellRes.accepted === true`、返回风物叙事并收录传闻，且 `hp/fp/water` 无白嫖变动 | 锁定【老水井】方案甲纯风物/传闻行为零回归 |
| [packages/engine/tests/save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts) | 保持老 `SaveEnvelope v1` / `WXM1` 回归全绿 | 新增含 `preSpar` 战中切磋档 & 旧版无 `preSpar` 切磋档读档兼容单测 |
| [apps/cli-runner/tests/cli-golden-replay.test.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts) | 更新 Step 2 老水井文本、Step 4 肉包回血时机（满血受 `AUD-14` 保护，改为战后吃或跳过）与 Step 6–7 新战斗节奏回合数 | 继续断言两次固定种子运行 `finalStateJson` / `transcriptHash` / `wxm1Code` 100% 一致 |
| [apps/mobile-web/tests/v011-clarity-and-rest.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx) & [storage-and-shell.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx) | ① 更新 `quick-recover-hp-btn`/`quick-heal-injury-btn` → `quick-auto-recover-btn` 及食水提示断言（保持 `v011-clarity-and-rest.test.tsx#L96-L135` 无门派存量 `fp>0` 通过一键调息回外伤）；<br/>② **补列（`OPS-PLAN-E-05`）**：`storage-and-shell.test.tsx#L214-L255` 点 `环顾 → 老水井` 原断言 `player.water > 40` 同步改为断言舞台呈现井边叙事并收录传闻（保留 `#L232` `身负内伤` 断言不退化！） | 验证 `[休整]` 4 行抽屉（无粒度切换）、一键调息、打坐直冲上限、默认「一键学满」、单绝招 `<=6` 字首行直出（超长招名退回抽屉、不拼长原因）、切磋「收手」且隐藏 `[服药]` |
| [apps/mobile-web/tests/viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs) | 同步 `quick-auto-recover-btn` 检查与战斗首行单绝招 `row1SingleLine=true` 校验 | 全量 `360×780@2x`（`17px / 21px`）`VIEWPORT_SMOKE_OK` + 重拍关键实机截图目检 |

---

## 五、分波次施工节奏与 `/ws` 验收门禁

为最大化并行效率且严防文件踩踏，建议用户拍板后在 `/ws` 开立 **2 个串行短波次任务单**（全程可在 1 个开发周期内完成，与已封存「检查更新」按钮一并打标发布 **`v0.1.2`**）：

1. **Wave 1 · 引擎与内容底座（Scope：`packages/engine/**`, `content/core/common-items.yaml`, `content/packs/anping_demo/**`, `apps/cli-runner/**`）**：
   - 落地 A1 命中与招架余震、A2 停扣食水与道具/老水井改造、A3 `preSpar` 与 4 出口/切磋「收手」、A4 `AUTO_RECOVER` 与紧循环 `stepBatch`、A5 QoL-1 & QoL-3；
   - 门禁：`pnpm content:build`、`typecheck`、`lint`、`@wuxia/engine` 覆盖率 `Lines >= 85%`、`cli-golden-replay` PASS、`check:cleanroom = 0`、`check:zero-graphics = 0`。
2. **Wave 2 · 前端极简交互与包体守卫（Scope：`apps/mobile-web/{src,tests,dist-pwa,dist-cap}`）**：
   - 落地 A2 清食水 UI 与清理死魔法分支、A3 切磋隐藏 `[服药]`、A4 `[休整]` 4 行瘦身（无粒度切换）与默认「一键学满」、A5 QoL-2 单绝招 `<=6` 字首行直出 + `nowrap`，如实测 `> 153,450 B` 按需触发 §3.2 备用安全阀 A/B；
   - 门禁：`typecheck`、`lint`、`vitest` 全绿、`dist-pwa/assets` GNU `gzip -9 < 153,600 B`、`dist-pwa/sw.js` `5/5` 逐字节 `sha256` SRI `0` 误差、`dist-cap` `0 sw.js`、`test:viewport` `VIEWPORT_SMOKE_OK` + 3 张 `360×780@2x` 真实截图（探索无食水顶栏 / 4 行 `[休整]` 一键调息抽屉 / 战斗单绝招首行与切磋「收手」），经双高阶模型独立 CR 签收封存后，随根 `package.json` 升 `0.1.2` + `CHANGELOG.md` 统一发布。

---

## 六、证据分层与待核项

- **明确结论（均经本地源码与 `N=4,000` 蒙特卡洛一手核验）**：
  1. 现网 `v0.1.2` `dist-pwa/assets` GNU `gzip -9` 为 `153,584 B`（仅余 `16 B`），同批先删食水 UI/拦截并默认清理纯武侠死魔法桩（合计 `-1,000 ~ -1,260 B`）再合入 Tier A 新体验（`+680 ~ +860 B`），预估落点 **`153,004 ~ 153,444 B`** 全区间严格 `< 153,450 B < 153,600 B`（稳留 `>= 156 B` 余量），并留有二级零妥协备用安全阀；
  2. 保留 `PlayerState.food/water/mp/maxmp/mpPlus` 静默字段 + 新增可选 `ActiveCombatState.preSpar` 可在不升 `SaveEnvelope.schema_version` 的前提下实现 `v0.1.0`/`v0.1.1` 老档与 `WXM1` 100% 零迁移兼容；
  3. 仅靠 A1（`12 + 3·attr1` + `10:3:2` + 招架 `25%` 卸力余震且招架不触发定身）即可在不引入复杂 `[守势]` 系统的前提下，把新手持剑强盗战从 `15.5~24` 合收敛至 `5.8` 合，并修复重招打高闪 `4.9% → 51.9%` 的平衡崩坏。
- **待验证项（待核 · 实施期 Wave 2 实测）**：
  - **Tier A 合并后的精确 GNU `gzip -9` 字节数**：**[待核]** 最小核验条件为 Wave 2 `pnpm build:pwa` 实算 `dist-pwa/assets/*.{js,css}` GNU `gzip -9 < 153,600 B`；若实测 `> 153,450 B`，按 §3.2 顺次触发备用安全阀 A → B。
  - **单绝招首行在 `360×780@2x` `21px` 特大字号下的精确像素宽度**：**[待核]** 最小核验条件为 `test:viewport` 返回 `row1SingleLine: true` 且真机截图目检无折行无裁切。

---

## 七、CR Round 1 修订闭环追踪表

| 编号 | 审查员与级别 | 核心问题摘要 | 本文档闭环落点 |
|---|---|---|---|
| `HO-D1-01` & `OPS-PLAN-E-03` (#2) | `cr-domain` [P1]<br/>`cr-engineering` [P1] | `effects.ts#L510` 正向 `fp` 上界为 `2*maxfp` 可被灌穿白嫖破境；老水井免费泉水架空经济；`maxfp===0` 喝清水缺清晰指引 | §1.2 ② 锁死 `effects.ts#L510` 正向 `fp` 封顶 `Math.max(p.fp, p.maxfp)` + `maxfp===0` `AUD-14` 专有提示；【老水井】按方案甲改为纯风物叙事 + `add_rumor`（两文统一）；§4.2 补齐测试更新 |
| `HO-D1-02` & `OPS-PLAN-E-04` (#1) | `cr-domain` [P1]<br/>`cr-engineering` [P1] | `maxSteps: 600` 在安平武馆即半途截断 `0→240/500` 打坐与 `0→40` 请教；`maxfp===0` 调息空转 | §1.4 ② 改为带 `remainingTicks` 预算的 `meditate_fp` `+1 maxfp` 解析步进（UI 传 `50000`，兼容 `maxSteps: 2` 单测且 `0→2,500` `<0.8 ms` 零截断）+ `learn/practice` 双入口均提至 `maxSteps: 5000`；§1.4 ① 补 `maxfp===0` 指引 |
| `HO-D1-03` & `OPS-PLAN-E-01` | `cr-domain` [P1]<br/>`cr-engineering` [P1] | `combat.ts` 单段 `parry` 合并于 `dodge` 吞成 `hpDamage: 0`、多段先判 `hpDamage>0` 错报命中、招架余震误触发点穴定身 | §1.1 ② 完整锁死 3 处 `combat.ts` 耦合点：单段拆支双色输出+真实 `COMBAT_TURN.damage`、多段按 `core.outcome` 独立分流、定身仅在 `hit/special` 触发 |
| `HO-D1-04` & `OPS-PLAN-E-04` (#2/#3) | `cr-domain` [P1]<br/>`cr-engineering` [P1] | `cultivation.ts#L156` 占位行误触发 QoL-1、先学后穿剑闭环断裂；主槽非空时误写空 `parry` 失配降防；`QoL-2` 96px 等分格折行隐患 | §1.5 修正触发点至 `cultivation.ts#L230-L235` + `effects.ts#L134` 主动穿剑联动 + 招架防失配硬锁；`QoL-2` 锁定 `<=6` 字、禁拼长原因、`tokens.css#L252` `nowrap` |
| `OPS-PLAN-E-02` | `cr-engineering` [P1] | `Math.max(cur, snap)` 存在「残血切磋吸气→收手」0 耗内白嫖满血套利；漏列 `AUD-13` `v011-mechanics-and-clarity.test.ts` 用例冲突 | §1.3 #3 改为精确赋值还原快照并明确 `收手` 不增 `defeatedCount`；§4.2 补列 `v011-mechanics-and-clarity.test.ts#L176-L232` 切 `mode: 'duel'` 并增 `spar` 正交断言 |
| `OPS-PLAN-E-03` (#1/#3) | `cr-engineering` [P1] | `AUTO_RECOVER` 漏 `!hasActiveSectForce && fp>0` 存量吸气与带内伤卧榻兜底；两文打坐粒度冲突 | §1.4 ① 补齐全部 7 分支（含存量内力吸气保护 `AUD-04/11` 与带内伤卧榻先复外伤/内力）；§1.4 ③ 统一移除 `[休整]` 粒度切换、固定一键直冲上限 |
| `OPS-PLAN-E-05` & `HO-D1-05` | `cr-engineering` [P1]<br/>`cr-domain` [P2] | 包体上界 `153,620 B` 越线；安全阀 2 需护 `isInjured` 与 `B6` 连贯；漏列 `anping-demo-integration` / `storage-and-shell` / `fixtures.ts` | §1.2 ② & §3.1 将死魔法桩清理提为 Tier A 默认减重项，全区间压回 `153,004 ~ 153,444 B < 153,450 B < 153,600 B`；§3.2 备用安全阀 A 明文保留 `#L710-L714` `isInjured`；§4.2 补齐全部 10 处受影响测试与 `fixtures.ts` 隔离说明 |
