# 《武侠文字坛（wuxia-mud）》数值、恢复机制、刷屏与战斗可见性一手排雷报告（CR Round 1 修订版）

> **审计与修订时间**：2026-12-29（完成双模型 CR Round 1 全量闭环：`cr-domain` `V11-D1-01/03/04/05/06/08` + `cr-engineering` `V11-E1-01~06`）  
> **审计范围**：`packages/engine/src/**`、`content/**`、`apps/mobile-web/src/**`（100% 只读核查，未改动任何业务源码）  
> **原则**：一手源码证据、与 [07-pkuxkx-ux-and-combat-clarity.md](file:///D:/projects/wuxia-mud/docs/research/07-pkuxkx-ux-and-combat-clarity.md) 100% 契约统一、奥卡姆剃刀精简

---

## 1. 排雷总览：已确认的 15 项真实 BUG 与设计死角（`AUD-01 ~ AUD-15`）

| 编号 | 级别 | 类型 | 现象（对应用户反馈 / CR 深扫） | 精确代码根因（已逐行核验） |
| :--- | :---: | :--- | :--- | :--- |
| **AUD-01** | **P0** | 展示/逻辑 BUG | 战斗播完或「瞬出」后战报挤成无换行文字墙，分不清谁打谁、谁扣血 | [combat.ts#L316](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L316)、[L357](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L357)、[L433](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L433) `flatSpans = beats.flatMap(b => b.spans)` **漏插 `\n`**；[TextBlockView.tsx#L266-L278](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L266-L278) 播完清 `beatProgress` 后回退渲染无换行 `flatSpans`；[combat.ts#L415-L423](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L415-L423) 扣血行无受击人名与余血，且 [L487](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L487)/[L806](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L806)/[L925](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L925) 用主角名代替「你」。 |
| **AUD-02** | **P0** | 体验/可见性缺陷 | 战斗中血量极不显眼、找不到人物血量看哪里 | [PureTextStatusHeader.tsx#L86-L113](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L86-L113) 战斗态顶栏删光血量；[ContextQuickTextRow.tsx#L159-L170](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L159-L170) + [tokens.css#L302-L303](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L302-L303) 将敌我血量缩在最底部 `13px --ink-sub` 灰字条且易截断；探索态顶栏血量亦为 `13px` 灰字（[tokens.css#L148](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L148)），`>=10000` 还漏掉 `/maxhp` 上限（[PureTextStatusHeader.tsx#L125-L127](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L125-L127)）。 |
| **AUD-03** | **P0** | 刷屏/数值展示 BUG | 打坐调息疯狂反复刷屏，内力数字先超上限又骤降，刷爆江湖录且不回血 | ① [gameStore.ts#L563](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L563) 默认 `batchGranularity: 'until_stop'`，[L909-L936](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L909-L936) 每 `260ms` 狂刷 40 步；② [cultivation.ts#L518-L558](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L518-L558) 2 倍超充突破直写 `内力充盈至 49/25 → 突降回 26/26` 且无解释；③ [cultivation.ts#L575](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L575) 每跳调 `pushRecentLog` 灌爆江湖录；④ 打坐不回血却在受伤时摆在 `调息` 抽屉首位误导玩家。 |
| **AUD-04** | **P0** | 机制缺失/断层 | 脱战后外伤无法用内力「吸气」回血，野外掉血陷入断层 | [combat.ts#L991-L997](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L991-L997) `COMBAT_INHALE` 硬限仅战内可用，[engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts) **缺失脱战 `RECOVER_HP` 指令**；野外不能歇息，自然回血需走 15s 才回 `+2` 血（回 80 血需盲走 40 步）。 |
| **AUD-05** | **P0** | 数值门槛失衡 + 误导引导 | 刚挨一拳受内伤，底部就高亮「疗伤」，点进去却永远报错点不了 | [balance.yaml#L46-L50](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L46-L50) 设 `heal_min_force_lv: 45, heal_min_maxfp: 150, heal_min_fp: 100`（M0 新手需杀 **99 次**恶徒攒 `5931` 经验才可能摸到 45 级有效内功）；但 [ContextQuickTextRow.tsx#L811](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L811) 只要 `maxhp < fullHp` 就高亮底部按钮为 `疗伤` 诱点。 |
| **AUD-06** | **P0** | 逻辑漏洞（幽灵闭关） | 闭关完全捋不清：点了像没反应，还能一边闭关一边逛街打架，`<60s` 出关 `+0` | ① [engine.ts#L708-L720](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L708-L720) `START_OFFLINE` 无资格校验、允许重入覆写静默清零旧收益，且所有写指令均未拦截 `offlineSession !== null`；② [clock.ts#L154-L180](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L154-L180) `<60s` 结算 `+0` 无解释、未破境仍报 `37/25` 怪数字；③ [gameStore.ts#L476-L484](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L476-L484) 切回前台不自结。 |
| **AUD-11** | **P0** | 致命掉档数值 BUG（`V11-D1-01`） | 在武学页**卸下内功或切换激发低级门派内功的瞬间，已苦修的 `maxfp` 被永久清零/削砍且不可恢复** | [stats.ts#L405-L409](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L405-L409) `syncPlayerDerivedCaps` 执行了 `p.maxfp = clampInt(p.maxfp, 0, derived.fullFp)`（`maxmp` 同理）；每次 `EQUIP_SKILL`（[engine.ts#L609](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L609)）或 `COMBAT_SWITCH_SKILL`（[combat.ts#L1112](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1112)）都会触发，`derived.fullFp` 瞬降时直接毁灭已炼成的 `maxfp`！ |
| **AUD-12** | **P0** | 玩法倒挂数值 BUG（`V11-D1-01`） | 新手找周教头友好「比武切磋（`spar`）」，2 剑被打成 `maxhp ≈ 20/100` 永久重内伤，比被恶徒打死还惨 | [combat.ts#L397](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L397) `spar` 与 `duel` 共用内伤扣 `maxhp`，但 [L590-L601](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L590-L601)（`spar_win`）与 [L624-L632](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L624-L632)（`spar_loss`）只保底 `hp=1` 不恢复 `maxhp`；反观决斗战败还阳（[L656](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L656)）却满复 `maxhp = fullHp`！ |
| **AUD-07** | **P1** | 数值/文案穿帮 BUG | 在「安平镇西街」大街点「小憩歇息」提示「你在客栈歇息」，免费白嫖食水却**不治内伤**反老 1 小时 | [maps.yaml#L19](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml#L19) 西街有 `safe_zone: true`，[engine.ts#L687-L691](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L687-L691) 只判 `safe_zone` 放行 `REST_AT_INN`；[effects.ts#L413-L427](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L413-L427) 不恢复 `maxhp` 内伤且 `advanceAge: true`（反不如在大街瞎走每步 `clock.ts#L76` `maxhp += 1`）。 |
| **AUD-08** | **P1** | UI 条件判断 BUG | 只学了「基本内功」或未激发心法就提前亮出「吐纳打坐」「闭关修行」，点了即报错或白挂 | [ContextQuickTextRow.tsx#L475-L480](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L475-L480) 与 [PureTextOverlaySheet.tsx#L525-L529](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L525-L529) 将 `basic_force` 计入 `hasForceSkill` 且未检查 `equippedSkills.force`；引擎 [cultivation.ts#L496](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L496) 与 [clock.ts#L156](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L156) 严格要求已激发**非基本**门派内功。 |
| **AUD-09** | **P1** | 数值表达不清 | 战报写「气血 -18，内伤 -13」易误解为双扣 31 血；金创药不报实际回血值 | [combat.ts#L397-L398](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L397-L398) 扣的是 `hp -= 18` 与 `maxhp -= 13`（气血上限折损），写 `内伤 -13` 歧义；[common-items.yaml#L82-L84](file:///D:/projects/wuxia-mud/content/core/common-items.yaml#L82-L84) 未呈现精确恢复增量。 |
| **AUD-10** | **P1** | 信息架构噪音 | 主屏无限堆砌 100–200 段历史文本，前面文字视觉干扰严重 | [gameStore.ts#L44-L45](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L44-L45) `SOFT_BLOCK_CAP = 100` / `REVIEW_BUFFER_CAP = 200`，把所有旧房间、旧对话、十余合战报线性堆在单一 `<main>`，未分离“当下舞台”与“独立回放”。 |
| **AUD-13** | **P1** | 战斗状态机三连 BUG（`V11-D1-03`） | 绝招冷却差一错位（`1` 变 `0` 冷却）、自身僵直可绕过逃跑/吸气、绝招定身/僵直防剧透快照丢失 | ① [combat.ts#L908](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L908) 写 `cooldown_rounds` 后本合末 [L691](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L691) 立刻 `-1`；② [L991](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L991)（`COMBAT_INHALE`）与 [L1144](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1144)（`COMBAT_FLEE`）均漏检 `playerStunRounds > 0`；③ [L968-L971](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L968-L971) 在 `buildFrameSnapshot`（[L426](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L426)）之后才写定身/僵直，致定伤拍丢失状态标签。 |
| **AUD-14** | **P1** | 消耗品浪费与虚报 BUG（`V11-D1-03`） | 满血/满食水用金创药或食物仍白吞消耗品，且 `heal_pct` 报理论值 | [engine.ts#L646-L671](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L646-L671) 与 [combat.ts#L1062-L1108](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1062-L1108) 无满值保护；[effects.ts#L307-L315](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L307-L315) 写理论 `amount` 而非实际 `after - before`。 |
| **AUD-15** | **P1** | 批处理饥渴误拦 BUG（`V11-D1-03`） | 饱食/饮水 `<20%` 时，连单次/破境一档打坐都被 `batch.ts` 一刀切拦截 | [batch.ts#L36-L50](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L36-L50) 首步前即对所有粒度套用 20% 门控，与 `meditateFpInPlace`（`food <= 0 || water <= 0` 才拦截）矛盾。 |

---

## 2. 逐行排雷：回血、歇息、疗伤、吸气、打坐、闭关 7 大机制与统一契约

### 2.1 现行代码 7 大机制精确对照表

| 机制 / 指令 | 现行触发条件 | 消耗 | 代码真实效果（附行号） | 现存 BUG |
| :--- | :--- | :--- | :--- | :--- |
| **1. 自然回血**（`advanceVirtualTime`） | 脱战且 `food>0 && water>0`，靠走图（15s/步）或修炼推动时钟触发 | 每次消化跳 `food -1, water -1` | [clock.ts#L75-L84](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L75-L84)：`maxhp += 1`、`hp += max(2, fullHp/40)`、`fp += max(2, maxfp/30)` | 隐蔽无感知；走路能治内伤、客栈睡觉反治不了。 |
| **2. 战中吸气**（`COMBAT_INHALE`） | 仅战内，`hp < maxhp && fp > 0` | 耗内 `computeInhaleRecoveryCost`；均衡耗 1 合 | [combat.ts#L991-L1057](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L991-L1057)：补外伤 `hp → maxhp`（不治内伤） | 脱战缺失（**AUD-04**）；未拦自身僵直（**AUD-13**）。 |
| **3. 吃药/饮食**（`USE_ITEM` / `COMBAT_USE_ITEM`） | 行囊内使用（金创药战内外可用） | 消耗 1 份物品 | [effects.ts#L307-L315](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L307-L315)：金创药先 `maxhp +25%` 再 `hp +25%` | 满状态白吞道具、未输出实际恢复增量（**AUD-09 / AUD-14**）。 |
| **4. 客栈歇息**（`REST_AT_INN`） | 任意 `safe_zone: true`（含大街） | 免费，但推进 `3600s` 并涨年龄 | [effects.ts#L413-L427](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L413-L427)：`hp=maxhp`、`fp=maxfp`、满食水，**不治 `maxhp` 内伤** | 大街穿帮进客栈、白嫖食水却不治内伤反老 1 小时（**AUD-07**）。 |
| **5. 运功疗伤**（`HEAL_INJURY`） | 脱战、`maxhp<fullHp`、`fpKfLv≥45`、`maxfp≥150`、`fp≥100`、`maxhp≥33.3%*fullHp` | 耗内力 `50` | [cultivation.ts#L664-L733](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L664-L733)：`maxhp` 与 `hp` 各 `+10 + floor(fpKfLv/5)` | M0 需杀 99 次恶徒才够 45 级，却一受内伤就高亮诱点（**AUD-05**）。 |
| **6. 盘膝打坐**（`MEDITATE_FP` / `startLiveBatch`） | 脱战、有食水、激发非基本门派内功、`maxfp<fullFp` 或 `fp<maxfp` | 每 `+1 maxfp` 推 `30s` 虚拟时间 | [cultivation.ts#L473-L583](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L473-L583)：`fp ≥ max(10, 2*maxfp)` 时 `maxfp +1` 且 `fp` 归位；不回外伤血 | `260ms` 40 连闪、超充 `49/25` 跳变无说明、灌爆 `recentLogs`、误把 `basic_force` 亮按钮、卸内功清零 `maxfp`（**AUD-03/08/11/15**）。 |
| **7. 离线闭关**（`START_OFFLINE` + `resolveOfflineSession`） | 武学页底点「闭关修行」，读档或手动点「出关结算」 | 冻结食水与年龄，封顶 8h，60s 起计 | [clock.ts#L103-L271](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L103-L271)：每满 60s 结算 1 步内力/练功 | 入口零校验、重入覆盖旧收益、不锁行动可边闭关边打架、`<60s` 报 `+0`、切回前台不自结（**AUD-06/08**）。 |

### 2.2 专项深挖：「打坐调息为什么会反复刷屏？」（4 重叠加根因）
1. **默认连修 + `260ms` 40 步狂闪**：[gameStore.ts#L563](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L563) 默认 `batchGranularity: 'until_stop'`，[L922-L936](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L922-L936) 每 `260ms` 跑一次 `meditateFpInPlace` 连续闪动 40 次；
2. **2 倍超充破境无解释酷似数值错乱**：[cultivation.ts#L518-L558](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L518-L558) 需把 `fp` 充至 `2 * maxfp` 才破境 `+1`，界面却直写 `内力充盈至 49/25 → 突降回 26/26`，玩家误以为内力上限坏了在无限重刷；
3. **每跳污染 `recentLogs`**：[cultivation.ts#L575](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L575)（及 `L230`、`L383`）每跳无条件写 `pushRecentLog`，一次 40 步直接刷爆江湖录；
4. **按钮归类与 `hasForceSkill` 双重误导**：受外伤点底栏 `调息` 首位却是回不了血的 `吐纳打坐`，且 [ContextQuickTextRow.tsx#L475-L480](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L475-L480) 与 [PureTextOverlaySheet.tsx#L525-L529](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L525-L529) 把 `basic_force` 和未激发心法都算进了 `hasForceSkill`。

### 2.3 五令正交恢复/修炼统一契约（与 `07` 100% 对齐，闭环 `V11-D1-01/03/04/05/06/08` & `V11-E1-02/04`）

废除歧义词「调息」，底部休整抽屉统一命名为 **`[休整]`**，严格收口为互不重叠的 5 条动词：

1. **`吸气 · 内力补血`（脱战统一命令 `RECOVER_HP` / 战内 `COMBAT_INHALE`）**：
   - `parser.ts` 按 `state.activeCombat !== null` 自动将 `xiqi / 吸气` 分流至 `COMBAT_INHALE` 或 `RECOVER_HP`；
   - 脱战 `RECOVER_HP` 复用 `computeInhaleRecoveryCost(missingHp, fpKfLv)` 与部分回血公式（当 `0 < fp < fullCost` 时按比例恢复 `max(1, floor(missingHp * fp / fullCost))` 并在按钮副标精确预览，如 `耗内 29 → 气血 +14` 或 `余内不足：耗 10 → +4`）；
   - 仅在 `hp < maxhp && fp > 0` 时可点；战内 `COMBAT_INHALE`（`balanced` 耗回合模式）补齐 `playerStunRounds > 0` 拦截（修复 `AUD-13`）。
2. **`疗伤 · 修复内伤`（`HEAL_INJURY`，仅脱战）**：
   - 下调 `balance.yaml` 新手门槛：`heal_min_force_lv: 10`、`heal_min_maxfp: 30`、`heal_min_fp: 20`、`heal_fp_cost: 20`（修复 `AUD-05`）；
   - 动态区分 3 种不可用提示并在 `[休整]` 抽屉明确灰显原因：① `有效内功不足（需 ≥10 级）`；② `内力不足（需上限 ≥30、当前 ≥20）`；③ `内伤过重（上限 <33%），无法自疗，请服金创药或宿客栈`；**仅在真正满足条件时高亮，绝不诱点报错**。
3. **`打坐 · 修炼内力`（引擎保持单跳确定性 + 前端同步聚合，保护 CLI `打坐 12` 回归）**：
   - **引擎层**：`meditateFpInPlace` **保留单跳物理步进不变**（100% 保护 [cli-golden-replay.test.ts#L127-L137](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L127-L137) `打坐 12` 确定性回放！），仅做 3 项修补：① 蓄力超充文案改写为 `蓄力冲关 37/50（上限 25，满 50 破境 +1）`；② 新增可选参数 `{ silentLog?: boolean }`，由 `stepBatch` 在批量结束时**仅写 1 条汇总日志**至 `recentLogs`；③ 修复 `batch.ts#L36-L50`（`AUD-15`）：20% 饥渴门控仅用于 `'until_stop'` 连续挂机，`'single'` / `'one_step'` 仅在 `food <= 0 || water <= 0` 时拦截。
   - **不可逆清零修复（`AUD-11`）**：[stats.ts#L405-L409](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L405-L409) `syncPlayerDerivedCaps` **严禁向下截断已炼成的 `p.maxfp`/`p.maxmp`**——仅按 `[0, max_energy_cap]` 封顶，当前 `fp` 按 `[0, Math.max(p.maxfp * 2, p.maxfp)]` 封顶；`derived.fullFp` 只作为打坐/闭关能否继续增长上限的天花板！
   - **前端层**：严格仅在 `derived.slots.force.activeSkill && !derived.slots.force.activeSkill.is_basic`（已激发非基本门派内功）时显示打坐/闭关按钮（修复 `AUD-08`）；**废除 `gameStore.ts` `260ms` `setInterval` 定时器与 `live-batch-bar`**，直接复用既有同步 `runInstantBatch`（[gameStore.ts#L939-L961](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L939-L961)），默认粒度改为 **`'one_step'`（破境/补满一档）**——点一次即完成 1 档并输出 1 条清爽账单（如 `打坐 6 次：内力上限 25 → 26`），零闪烁！
4. **`歇息 · 客栈/卧榻休整`（`REST_AT_INN`，根治 `AUD-07` 与 `V11-D1-04` 冷却死锁）**：
   - `NodeDef` 新增可选字段 **`rest_spot?: 'inn' | 'bed'`**（M0 仅 `anping_inn` 标 `rest_spot: 'inn'`，`anping_west` 保留 `safe_zone: true` 但无 `rest_spot`，严禁大街穿帮睡客栈）；
   - **满状态拦截**：当 `hp >= fullHp && maxhp >= fullHp && fp >= maxfp` 时直接拒绝（「你精神饱满，无需歇息」），根除无意义连刷；
   - **统一恢复与无死锁冷却**：客栈/卧榻歇息同时恢复外伤、内伤与内力（`maxhp → fullHp`、`hp → maxhp`、`fp → max(fp, maxfp)`；若未来 M1 细分经济，可配置 `bed` 免费回外伤+内力 / `inn` 少量银两全复内伤），**不免费白嫖食水**（食水留给老水井/饮食）；推进虚拟时钟 `300s`（1 时辰，设 `consumeSurvival: false, advanceAge: false` 防歇 6 次老 1 岁），且**在推进时钟之后**记录 `restCooldownUntilSec = state.virtualTimeSec + 180`（外出走图/切磋自然经过 180s 即解锁，零死锁、零当场被 `+3600s` 冲掉！）。
5. **`闭关 · 离线修行`（纯确定性闭关锁，闭环 `AUD-06` & `V11-D1-05`）**：
   - **确定性铁律**：严禁引擎纯函数 `step()` 调用 `Date.now()`！
   - **`START_OFFLINE` 入口守卫**：复用前台修炼前置资格校验（须已激发非基本门派内功且未达 `fullFp` 瓶顶，或满足 `practice` 全部条件），且当 `next.offlineSession !== null` 时拒绝重入覆写（防止静默清零已累计离线时长）；
   - **引擎单点闭关锁**：在 `engine.ts` `step()` 顶部统一守卫——当 `next.offlineSession !== null` 时，**仅放行只读命令（`LOOK` / `SHOW_MAP` / `SET_CONFIG`）与显式命令 `RESOLVE_OFFLINE { nowUnixMs: number }`**，拒绝其他全部 15+ 个状态变更指令（`MOVE`、`GO_BACK`、`TELEPORT`、`INSPECT_SCENE_OBJECT`、`TALK_NPC`、`CHOOSE_DIALOGUE`、`START_COMBAT`、`LEARN_SKILL`、`PRACTICE_SKILL`、`MEDITATE_FP`、`MEDITATE_MP`、`HEAL_INJURY`、`RECOVER_HP`、`REST_AT_INN`、`USE_ITEM`、`EQUIP_SKILL`、`EQUIP_ITEM`、`DROP_ITEM`、`START_OFFLINE`）；
   - **前端无感衔接**：前端在 `visibilitychange` 切回前台或玩家点击任意行动按钮时，由 UI 读取 `Date.now()` 先显式派发 `RESOLVE_OFFLINE { nowUnixMs }` 结清出关收益并出 1 条清晰总结，再继续原动作；
   - **出关文案纠偏**：[clock.ts#L154-L180](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L154-L180) 在 `cappedSec < 60` 时明示「闭关未满 1 分钟（已静坐 Xs），未计入离线修为」；未破境蓄力态改为「蓄力冲关 X / 破境需 Y（上限 Z）」。
6. **消耗品防白吞 + 友好切磋防重伤（闭环 `AUD-12` & `AUD-14`）**：
   - **友好切磋（`AUD-12`）**：`combat.ts` 在 `c.mode === 'spar'` 下置 `internalInjury = 0`（点到为止不损 `maxhp` 内伤，且战后保底 `hp >= 1`），并补周教头 `spar_loss` 后 `maxhp` 无损单测；
   - **物品防浪费（`AUD-14`）**：`USE_ITEM` / `COMBAT_USE_ITEM` 执行前校验是否至少有一项属性存在正恢复空间，满状态拒绝消耗品扣除并提示；`heal_pct` 输出实际增量 `after - before`（如 `内伤上限 +15，气血 +25`）。

---

## 3. 逐行排雷：战斗扣血清晰化、人物血量显眼标识与 5 类特殊战局

### 3.1 精确代码根因（含 `AUD-01 / AUD-02 / AUD-09 / AUD-13`）
1. **`flatSpans` 丢换行**：[combat.ts#L316,L357,L433](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L433) 未在 beat 间插 `\n`，播完动画清 `beatProgress` 或选「瞬出」模式立即塌缩为无换行文字墙；
2. **血量位置与对比度失衡**：战斗顶栏删光血量（[PureTextStatusHeader.tsx#L86-L113](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L86-L113)），敌我血量缩在最底部 `13px --ink-sub` 灰条（[tokens.css#L302](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L302)）；`maxhp >= 10000` 漏显上限；
3. **战斗状态机三连缺陷（`AUD-13`）**：绝招冷却同合末提前 `-1`（`L908 + L691`）；`COMBAT_INHALE` / `COMBAT_FLEE` 未拦 `playerStunRounds > 0`；定身/僵直滞后于 `buildFrameSnapshot`（`L968 > L426`）导致定伤拍丢失状态标签。

### 3.2 零图形纯文字战斗清晰化统一规范（与 `07` 100% 锁定，闭环 `V11-E1-01/02/04` & `V11-D1-06`）

1. **战斗置顶「两行全宽敌我态势栏」（`V11-E1-01` 最终裁决，取代底部 13px 灰条与爆框双栏卡）**：
   - 每行独享 `332px` 全宽（顶部总高 `40 + 52 = 92px`，移除底部 `.combat-status-strip` 后主舞台净高 **`581px = 74.5%`**，`21px` 特大字号单合免滚动），**不渲染不等宽 `■■■■×` 刻度与重复 `(-25)` 浮标**，严格保留 `combat-self-line` / `combat-enemy-line` `testId` 及 `presentedFrame` 防剧透绑定：
     ```text
     生死决斗 · 第 3 合                   [回放(2)]  流速:逐句
     ─────────────────────────────────────────────────────────
     【你】 血 82/96 [伤·满100]              内 45/80(+8)
     疤面恶徒 血 60/85                       不足挂齿 · 创口淌血
     ```
   - 己方 `<40%` 切换实底反白危急胶囊 `【血 22/96·危】`；`>=10000` 统一输出双紧凑格式 `1.42万/1.50万`；定身/僵直实时显示于对应行右侧（如 `[僵直1合]` / `[定身1合]`）；
   - 探索态 `46px` 顶栏严格维持**双热区（不塞第 3 钮）**：左区地名开 `人物`，右区提级为 `14px` 浓墨加粗紧凑胶囊 `血 82/96[伤] · 内 45/80`（残血 `<40%` 反白）点击开闭 `[休整]` 抽屉。

2. **统一 3 行 3 拍姓名绑定双色战报（`['opening', 'exchange', 'impact']`，`└ `）**：
   - 主角在战斗内统一自称 **`你`**；`flatSpans` 在每拍之间插入 `\n` 彻底根除文字墙；`TextSpanKind` 新增 `'accent'`（`.span-accent { color: var(--ink-accent); font-weight: 600; }` 用于敌方受创，己方受创用 `.span-damage` 朱砂红）；
   - 保留 `['opening', 'exchange', 'impact']` 3 拍（仅删冗余第 4 拍 `posture`，`impact` 维持 `applyFrameAtBeat: true`，零破坏 CLI `〔起势〕/〔拆招〕/〔定伤〕` 回归测试），且**不虚构 `SkillDef` 不存在的独立 `{招式名}` 字段**：
     - **普通攻击**：
       - Beat 1 (`opening`)：`【你 → 疤面恶徒】清风剑法`
       - Beat 2 (`exchange`)：复用现有 `attack_prose` + `realms.yaml` 伤词（如 `你剑走轻灵，斜刺左肩，锋尖挑出一点血星。`）
       - Beat 3 (`impact`, `applyFrameAtBeat: true`)：`└ 疤面恶徒：气血 -18（剩 67/85）`（若触发加力耗内附 `· 耗内 8`；若致内伤明标 `· 内伤上限 -10`；敌打己则朱红 `└ 【你】受创：气血 -13 · 内伤上限 -8（剩 87/92，满 100）`）
     - **绝招施展**：Line 1 为 `【你 → 疤面恶徒】绝招·清风剑法「流云疾刺」`，Beat 3 同步回填新施加的定身/僵直标签至 `frameSnapshot`（修复 `AUD-13`）；
     - **闪避 / 招架**：Beat 2 复用 `dodge_prose` / `parry_prose`，Beat 3 输出 `└ 【你】闪避成功（未受伤）` / `└ 疤面恶徒 稳稳招架（未受伤）`。

3. **5 类特殊战局精确规范（闭环 `V11-D1-06`）**：
   - ① **僵直 / 定身跳合**：2 拍精简块（`【你】自身僵直，无法出招` + `└ 僵直剩余 N 合（被迫防守）`；敌方同理）；
   - ② **多段连招绝招（`hits: 2..6`）**：共用 1 行起势头 `【你 → 疤面恶徒】绝招·{武学}「{绝招}」（N段）` + 逐击单行紧凑结算（`└ 第1击 命中：-14 / 第2击 闪避 / 第3击 命中：-16`）+ 末行合计 `└ 合计：疤面恶徒 气血 -30（剩 55/85）· 耗内 20`，确保 6 连击仍一屏可读；
   - ③ **加力耗内标注**：凡 `dmgRes.fpSpent > 0`，于攻击方结算行尾追加 `· 耗内 ${fpSpent}`；
   - ④ **逃跑失败 + 敌方反击**与 **⑤ 敌方先手开战**：将「逃跑失败警告 / 敌先手开战提示 + 紧随的敌方攻击块」归组为**同一合原子帧**展示于主屏，绝不被后置攻击块清屏覆盖！

---

## 4. 「主屏当下聚焦 + 独立单视图回放」状态机与 `<150 KiB` 账本（闭环 `V11-E1-03/05/06/07`）

### 4.1 精确状态机边界（消除战果瞬清、重复房间头与越权逃逸）
将单一 `blocks` 拆为 **`stageBlocks`（当下舞台）** + **`combatReplays`（纯内存战报，不入存档）** + **`journal`（江湖录历史）**：

1. **同房间探索规则**：`stageBlocks[0]` 恒为当前房间 `room_header`（触发 `LOOK` 环顾或 `once: true` 调查物后**原地替换 `stageBlocks[0]`**，杜绝一简一详双标题），其下最多留存本房最近 **`3` 条**交互反馈（FIFO 挤出旧条入江湖录，同 `replaceKey` 原地更新占 1 块）；仅跨节点移动（`MOVE`/`GO_BACK`/`TELEPORT`）时翻页清旧房反馈。
2. **退战留果规则（封堵 `V11-E1-03` 战果瞬清漏洞）**：当 `prevState.activeCombat !== null && nextState.activeCombat === null`（切磋结束、逃跑、或生死决断完成）时，主屏渲染 **`[当前房间 headerBlock + 本步终局结算/掉落/道德块 + 行内［回放本战（N合）］]`**，直至下一次移动、对话或开战再翻页！
3. **战后决断规则（`post_combat_choice`）**：主屏保留 **`[致胜末合战报块 + 胜负提示块 + TwoStepConfirmPrompt]`**（`21px` 总高 `~340px < 581px`，确认/取消按钮稳落 `[56, 780]` 免滚视口）。
4. **战中只读回放隔离（封堵 `V11-E1-05`）**：
   - `App.tsx` 精确限定 `showOverlay = s.activeOverlay !== null && (!isCombatDisplayActive || s.activeOverlay === 'replay')`；
   - 打开 `'replay'` 前若 `isPlayingBeats` 为真，先同步执行 `flushPlaybackQueueSynchronously()` 防后台定时器竞态；
   - `'replay'` **严禁加入 `SUB_TABS_UNDER_MORE`**，页头仅提供 `[返回战局]`（`onClose`），杜绝战中借 `← 更多` 越权进入背包换装或覆写存档；
   - **单视图极简回放（`V11-E1-07`）**：直接按回合分组复用 `<TextBlockView>` 渲染标准 3 行式 `TextBlock[]`（砍掉冗余双视图切换与统计解析器）；顶栏 `[回放(N)]` 的 `N` 实取内存 `currentReplay?.rounds.length ?? 0`（中途刷新续局 `N === 0` 时隐藏战后回放钮或在回放页提示「本局自中途展卷续接，此前交锋未载入内存」）。

### 4.2 5 条既有红线与 `v0.1.1` 精确 Gzip 收支账本（闭环 `V11-E1-06`）
- **现网实测基线（`HEAD aa216a1`）**：`dist-pwa/assets/` Node `zlib` `gzip -9 = 151,563 B (148.01 KiB)` / GNU `gzip -9 = 151,686 B (148.13 KiB)`，距 `153,600 B (150.00 KiB)` 硬红线真实余量 **`1,914 B`**。
- **严禁盲删滚底守卫**：可移除 `PureTextScrollStage` 服务 200 块长历史的 `REVIEW_BUFFER_CAP` 分支，但**必须保留 `pinToBottom` 与 `post_combat_choice` 滚底 Observer**，确保 `21px` 字号或短屏下选项/确认框永不被折线裁切。
- **`v0.1.1` 字节收支精确测算**：
  - 新增开销（`RECOVER_HP` + `rest_spot` + 闭关锁 + 3 行双色战报 + 顶栏两行态势栏 + `stageBlocks`/单视图回放 + `[休整]` 五令说明）：约 **`+1,250 ~ +1,650 B` gzip**；
  - [pwa-update-audit.md](file:///D:/projects/wuxia-mud/docs/plans/pwa-update-audit.md) 方案 A+（`vite.config.ts` ~12 行原生 SRI `integrity` 注入）：仅写 `sw.js`，`assets/*.{js,css}` 增量 **`+0 B`**；
  - 确定性减重：① 废除 `gameStore.ts` `260ms` `batchTimer / setInterval / stopLiveBatch` 与 `live-batch-bar`（**`-450 B`**）；② 移除底部 `renderCombatStatusStrip` / `.combat-status-strip`（**`-250 B`**）；③ 移除第 4 拍 `posture` 与 `REVIEW_BUFFER_CAP`（**`-250 B`**）；
  - **净增量仅 `+300 ~ +700 B` → 预计总包体 `~148.4 – 148.8 KiB < 150 KiB`（稳留 `> 1.1 KiB` 安全余量）**；且 `Voronoi 22px`、`400ms` 双锁确认、3 拍防剧透、读档零死锁、`check:zero-graphics = 0` 全部零回退。

---

## 5. 分波次交付路线与待确认口径

### 波次切分（与 `08` 及 `cr-engineering` 严格对齐）
- **`v0.1.1`（当前排雷体验波次，基于现有 3 节点包）**：
  - 闭环本文全部 15 项 BUG（`AUD-01 ~ AUD-15`）+ 落 `07` 置顶两行态势栏、3 行双色战报、单帧聚焦、单视图 `[回放]` 与 `[休整]` 五令；
  - 合入 [pwa-update-audit.md](file:///D:/projects/wuxia-mud/docs/plans/pwa-update-audit.md) 方案 A+（`vite.config.ts` 12 行原生 SRI 护栏）防 GitHub Pages Fastly CDN 投毒；
  - 若同步清理 `naming.yaml` 的 `sect_tianshi`/`sect_wanshou`，同步更新 [content-schema.test.ts#L87-L88](file:///D:/projects/wuxia-mud/packages/content-schema/tests/content-schema.test.ts#L87-L88) 与 [cr-round1-regressions.test.tsx#L571-L572](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L571-L572)；严守 `dist-pwa/assets` GNU `gzip -9 < 150 KiB`。
- **`M1 / v0.2.0`（纯武侠内容扩充波次）**：落地 `08` Pack 1 安平镇（12 节点 15 NPC）与商店/拜师/随机分支，立项时将「引擎+UI 代码包预算（`<150 KiB`）」与「内容包 `*.bundle.json` 预算」解耦计量。

### 待用户拍板的 2 项口径（未指定则按括号内推荐默认值落地）
1. **客栈歇息口径**：客栈（`rest_spot: 'inn'`）歇息是否同时治愈内伤且不白嫖食水（推荐：**是，全复气血+内伤+内力，不补食水；M1 开放经济后可设客栈少量银两全复 / 家中木榻免费回外伤**）？
2. **前台打坐节奏**：点击「打坐」后是否采用 **同步聚合 1 档（默认 `one_step` 点一次即破境 `+1` 内力上限或补满内力，出 1 条清晰结果，彻底消灭 260ms 闪烁）**（推荐），还是保留读条动画？

---

## 6. CR Round 1 修订追踪表

| CR 编号 | 级别 | 来源 | 修订动作与落位 | 状态 |
| :--- | :---: | :--- | :--- | :---: |
| **`V11-D1-01`** | P0 | `cr-domain` | 增补 `AUD-11`（`stats.ts:405` 禁截断已修成 `maxfp`/`maxmp`）与 `AUD-12`（`combat.ts:397,590,624` 切磋 `spar` 禁致永久内伤），写明修复契约与单测（§1、§2.3） | CLOSED |
| **`V11-E1-01`** | P0 | `cr-engineering` | 锁定置顶两行全宽敌我态势栏（`332px` 全宽、顶部 `92px`、主舞台 `581px`、`≥10000` 紧凑 `cur/max`、去 `■■■■×` 与重复 `(-25)`）（§3.2） | CLOSED |
| **`V11-E1-02`** | P0 | `cr-engineering` | 锁定引擎单跳确定性+前端同步 `runInstantBatch(one_step)`、3 拍 `['opening','exchange','impact']`、`combat-self-line`/`combat-enemy-line` `testId` 及删门派同步测试清单（§2.3、§3.2、§5） | CLOSED |
| **`V11-D1-03`** | P1 | `cr-domain` | 增补并闭环 `AUD-13`（冷却差一、僵直拦截吸气/逃跑、定身/僵直回填 `frameSnapshot`）、`AUD-14`（满状态拒吞消耗品+实际增量）与 `AUD-15`（`batch.ts` 20% 门控仅限 `until_stop`）（§1、§2.3、§3.2） | CLOSED |
| **`V11-D1-04`** | P1 | `cr-domain` | 与 `07` 统一 `NodeDef.rest_spot?: 'inn' | 'bed'` + 满状态拦截 + 推 `300s`（不涨年龄）后设 `180s` 防连刷冷却，消除死锁与矛盾（§2.3） | CLOSED |
| **`V11-D1-05`** | P1 | `cr-domain` | 明确严禁 `step()` 调 `Date.now()`；制定 `START_OFFLINE` 资格校验+禁重入覆写、引擎单点闭关锁+显式 `RESOLVE_OFFLINE { nowUnixMs }` 与 `<60s`/超充文案修复（§2.3） | CLOSED |
| **`V11-D1-06`** | P1 | `cr-domain` | 统一脱战 `RECOVER_HP`（含 `fp<fullCost` 精确预览）、疗伤 3 类灰显原因（含 `<33%` 垂危）、3 行 3 拍双色战报（`└ `、无虚构 `{招式名}`）及 5 类特殊战局规范（§2.3、§3.2） | CLOSED |
| **`V11-E1-03`** | P1 | `cr-engineering` | 补齐同房恒留 `stageBlocks[0]=room_header`+最多 3 反馈、退战留果、决断留末合、内存态 `combatReplays` 计数实取与续局防空洞（§4.1） | CLOSED |
| **`V11-E1-04`** | P1 | `cr-engineering` | 锁定探索 `46px` 双热区顶栏（不塞第 3 钮）、`rest_spot` 字段与 `TextSpanKind` `'accent'` 扩展（§2.3、§3.2） | CLOSED |
| **`V11-E1-05`** | P1 | `cr-engineering` | 战中仅放行只读 `'replay'`、先冲刷拍动画、严禁挂入 `SUB_TABS_UNDER_MORE` 防越权进背包/存档（§4.1） | CLOSED |
| **`V11-E1-06`** | P1 | `cr-engineering` | 校准现网 `148.01/148.13 KiB` 基线、明确保留滚底 Observer、列出精确增减账本（含 SRI `+0 B`）及 `v0.1.1` vs `M1` 波次切分（§4.2、§5） | CLOSED |
| **`V11-D1-08`** | P2 | `cr-domain` | 逐行核验并校准 `combat.ts`、`ContextQuickTextRow.tsx`、`PureTextOverlaySheet.tsx` 全部引用行号；采纳复用 `runInstantBatch` + `one_step`（§1、§2.3） | CLOSED |
