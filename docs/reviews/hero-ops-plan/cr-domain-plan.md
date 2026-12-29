# 《武侠文字坛（wuxia-mud）》英雄坛说纯武侠框架与手机端操作优化方案 — 独立领域与体验交叉审查报告（cr-domain）

> **审查角色**：`cr-domain`（领域还原、洁净室合规、数值防套利与手机端操作体验独立审查员 · `Gemini Neon XHigh`）  
> **审查任务**：`20261229_hero_ops_optimization_plan`（Board `#292`）  
> **被审文档**：
> 1. [hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md)（`@ops-ux-analyst`，`56,483 B`，`332` 行）
> 2. [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md)（`@mobile-architect`，`36,608 B`，`246` 行）  
> **一手实码核对基线**：`packages/engine/src/{effects,combat,cultivation,formulas,stats,queries}.ts`、`content/core/{balance,common-items}.yaml`、`content/packs/anping_demo/{maps,dialogues,npcs}.yaml`、`apps/cli-runner/tests/cli-golden-replay.test.ts`、`apps/mobile-web/src/ui/ContextQuickTextRow.tsx`。

---

## Round 1 独立交叉审查（2026-12-29）

### 1. 审查结论与总览

- **Round 1 裁决**：**`SIGN-OFF: CHANGES_REQUESTED`**
- **问题统计**：**`P0 = 0`，`P1 = 4`，`P2 = 1`**
- **洁净室与卫生自动门禁核验（一手核查通过）**：
  - [hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md)：`bom=False`、`crlf=0`、`emoji=0`、`ip_hits=0`。
  - [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md)：`bom=False`、`crlf=0`、`emoji=0`、`ip_hits=0`。
- **正向肯定（已核实高价值收敛项）**：
  1. **纯武侠骨架严密、零过度设计**：两文牢牢锚定《英雄坛说》「安平镇起步 → 六派/散人 → 50 档武艺 → 铸剑/六岭 → 六碑三结局」经典骨架，坚决砍除 `[守势/架势]` 状态机、第 5 底栏、Quest 引擎、NPC AI 生态与内嵌脚本引擎（Tier C），完美契合用户“兼顾开发难度、避免复杂化、专注手机端操作优化”的最高指示。
  2. **三档波次与 `SaveEnvelope v1` 兼容思路清晰**：静默保留 `PlayerState.food / water` 零升版兼容老存档与 `WXM1`、`preSpar` 战前快照覆盖 4 退战出口并封禁切磋吃药、切磋 `[收手]` 100% 必成、单绝招首行直出、战败还阳满外伤气血，均属高 ROI 且低开发难度的精准切口。
- **需阻塞修复的核心原因**：逐行核对现网引擎实码后，发现 **4 处会在施工期直接制造真实套利漏洞、半途卡死、战斗状态错误或新手路径失效的 P1 设计缺口**，必须在动代码前在两份规划文档中闭环定案。

---

### 2. Round 1 逐项审查发现（按严重级别排序）

#### `HO-D1-01` [P1 阻塞 · 重大玩法套利漏洞：`add_stat: fp` 实码上限为 `2×maxfp`，叠加无冷却【老水井】与【竹筒清水】将导致 0 耗时刷无限内力上限 + 0 冷却永动机泉水]

- **责任作者**：`@mobile-architect`（[v012-ops-engineering-plan.md#L79](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L79)）、`@ops-ux-analyst`（[hero-altar-ops-optimization.md#L139](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md#L139)、[#L235](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md#L235)）
- **一手实码证据**：
  1. [packages/engine/src/effects.ts#L504-L508](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L504-L508)（`applyEffectsInPlace` 的 `case 'fp'`）：
     ```ts
     case 'fp': {
       const before = p.fp;
       p.fp = clampInt(p.fp + delta, 0, Math.max(p.maxfp * 2, p.maxfp));
       actualDelta = p.fp - before;
       if (actualDelta > 0) recoveryNotes.push(`内力 +${actualDelta}`);
       break;
     }
     ```
     现网 `add_stat: fp` 并没有封顶于 `p.maxfp`，而是封顶于 **`p.maxfp * 2`**！（对照 [effects.ts#L285-L291](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L285-L291) 中 `checkItemUseEffectiveness` 对 `fp` 使用 `clampInt(simFp + delta, 0, simMaxFp)`，两者本身就存在上限口径撕裂！）
  2. [content/packs/anping_demo/maps.yaml#L25-L31](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml#L25-L31)（西街【老水井】`drink_anping_well`）：`once: false`，**无任何冷却、无任何虚拟时间消耗，且 `inline_inspectables` 不走 `checkItemUseEffectiveness`**。
  3. 两文均将【老水井】改为 `add_stat: hp +25, fp +25`，并将【竹筒清水】（`8两`）改为 `add_stat: fp +35`。
- **实测级套利与经济崩坏后果**：
  - **漏洞 A（0 耗时 / 0 年岁 / 0 银两无限冲破 `maxfp`）**：玩家只要站西街连点【老水井】，即可把 `p.fp` 以 **0 虚拟秒、0 年岁、0 银两**一路灌到 `2 × maxfp`（双倍破境线），再点 1 下打坐立刻 `maxfp + 1`，如此往复直冲 `fullFp`！即使用 `8两` 的【竹筒清水】，当 `fp = maxfp - 1` 时 `checkItemUseEffectiveness` 判 `totalGain = 1 > 0` 放行，实际 `applyEffectsInPlace` 也会把 `fp` 灌穿至 `maxfp + 34` 跨入破境区。
  - **漏洞 B（0 冷却无限免费回血回蓝泉水架空整套补给与休整经济）**：镇西主街放一口 0 冷却、0 耗时、每次 `+25 hp +25 fp` 的免费永动机水井，会直接架空【热肉包】（`10两`）、【竹筒清水】（`8两`）、【悦来客栈】宿歇（`180s` 冷却）以及 `[一键调息]`（消耗虚拟时间/年岁）的价值。
- **修改验收标准**：
  1. 在 [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) §1.2 明确将 **[effects.ts#L504-L508](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L504-L508) `add_stat: fp` 修正**列为必改项：当 `delta > 0` 时仅允许补齐至 **`Math.max(p.fp, p.maxfp)`**（即回满至 `p.maxfp`，若玩家打坐蓄力已在 `p.fp > p.maxfp` 则保持原值不倒扣，**绝不允许任何道具或景物把 `fp` 灌超 `maxfp`**；`delta < 0` 时下限为 `0`），并在单测中新增回归断言（`fp = maxfp - 1` 喝清水只涨 `1` 至 `maxfp`，`fp >= maxfp` 被 `AUD-14` 拦截）。
  2. 两文同步重设计西街【老水井】：**严禁做成 0 冷却无限 `+25 hp +25 fp` 免费补血泉**。推荐以下极简零漏洞方案二选一并在两文完全统一：
     - **方案甲（最简，0 引擎代码）**：改为纯江湖烟火风物 + 新手传闻/提示（`once: false`，仅 `narrative`，可选带 `add_rumor` 或市井闲谈，彻底零数值套利）；
     - **方案乙（保留一次性/受限小憩感）**：改为 `once: true` 的「初饮清冽井水」一次性微增益或仅限外伤极低血线兜底（如 `enable_condition: hp < 30` 且配 `advance_time` / 共享冷却），确保绝对无法替代客栈宿歇、丹药与 `[一键调息]`。

---

#### `HO-D1-02` [P1 阻塞 · `maxSteps: 600` 在安平武馆就会把「打坐冲关」与「一键学满」半途掐死 + `AUTO_RECOVER` 漏判「已配门派内功但 `maxfp === 0`」空转边界]

- **责任作者**：`@mobile-architect`（[v012-ops-engineering-plan.md#L97-L125](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L97-L125)）、`@ops-ux-analyst`（[hero-altar-ops-optimization.md#L140-L148](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md#L140-L148)、[#L237](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md#L237)）
- **一手实码与精确算术证据**：
  1. **打坐冲关步数实算**（[cultivation.ts#L492-L535](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L492-L535)、[npcs.yaml#L16-L24](file:///D:/projects/wuxia-mud/content/packs/anping_demo/npcs.yaml#L16-L24)）：
     - 单 tick 增幅 `gain = max(5, floor(forceEffLv / 2) + floor(bon / 2))`；每突破 `+1 maxfp`（由 `m` 至 `m + 1`）需蓄满 `target = max(10, 2*m)`，即从 `fp = m` 再蓄 `m` 点，耗 $\lceil m / \text{gain} \rceil$ 步。
     - 仅在现有 `anping_demo` 内：中段 `basic_force 20 + guiyuan 10`（`effLv = 20, fullFp = 200, bon = 20, gain = 20`）从 `0 → 200` 需 **`1,091` 步**；学满周教头上限 `basic_force 40 + guiyuan 30`（`effLv = 50, fullFp = 500, gain = 35`）从 `0 → 500` 需 **`3,811` 步**；到 Pack 2/3（`effLv = 180, fullFp = 1800, gain = 105`）需 **`~16,250` 步**！
     - 现方案在 [v012-ops-engineering-plan.md#L117](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L117) 把 `quick-meditate-fp-btn` 设为 `maxSteps: 600`，实跑会在 **`maxfp ≈ 147/200` 或 `~200/500` 半途强行停下**，与两文宣称的 `[打坐冲关 · 直冲心法上限]`（90 下 → 1 下）直接自相矛盾。
  2. **请教/演练一键学满步数实算**（[formulas.ts#L103-L106](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L103-L106)、[cultivation.ts#L215-L234](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L215-L234)）：
     - 每级进度门槛 `computeSkillUpgradeThreshold(lv) = (lv + 1)^2`，`int = 20` 时单步平均 `gain ≈ 10`；在 `anping_demo` 将一门基础功从 `0 → 40` 级需总进度 `22,140` ≈ **`2,214` 步**（`0 → 30` 级亦需 `~945` 步），`maxSteps: 600`（[v012-ops-engineering-plan.md#L123](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L123)）同样在有充足潜能与经验时半途截断！
  3. **`AUTO_RECOVER` 的 `maxfp === 0` 空转盲区**：
     - 当新手刚借 QoL-1 习得并自动激发《归元吐纳功》后，`hasActiveSectForce === true` 且 `fullFp >= 50`，但尚未打坐前 **`player.maxfp === 0`**！
     - 若此时带伤在非客栈处点 `[一键调息]`，按现方案 §1.4 ① 进入步骤 3 后：阶段 A 因 `maxfp < heal_min_maxfp` 跳过 → 阶段 B 因 `fp <= 0` 调 `refillFpTickInPlace` 却被 `maxfp = 0` 封顶得 `0` 增益 → 进益守卫立刻 `break` 退出，结果回复 `0` 血且未给出可操作指引（既不符合“无门派内功兜底”，又无“已满”早退）。
- **修改验收标准**：
  1. 在 [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) §1.4 ②③ 修正紧循环上限与算法：
     - 对 `meditate_fp` 的 `'until_stop'` 紧循环，利用 [cultivation.ts#L502-L535](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L502-L535) 零 RNG、单次突破严格耗时 `fillSec + perCapSec (30s)` 的数学不变性，改为**按「每次 `+1 maxfp` 破境」解析步进**（`O(fullFp - maxfp)`，`0 → 2,500` 仅 `< 0.5 ms`，彻底无步数截断！同步保留每步 `fullHp` 联动成长与虚拟时钟/年岁推进，并在汇总中如实提示所耗虚拟时辰）；
     - 对 `learn` / `practice` 的 `'until_stop'` 单拷贝紧循环，将安全上限从 `600` 提高至 **`>= 5,000`**（单拷贝内存循环耗时仍 `< 5 ms`），并在 `anping_demo` 与 Pack 2/3 级别下验证“一键直达瓶颈/耗尽潜能”不被截断。
  2. 在两文 §1.4 / §2.3 明确补齐 `AUTO_RECOVER` 与 `selectRestMenuPreview` 对 **`hasActiveSectForce && p.maxfp === 0`** 态的显式分支：提示 **`内力上限尚为 0，请先点一次「打坐冲关」凝炼内力，或赴客栈宿歇/服金创药`**，并补入回归单测清单。

---

#### `HO-D1-03` [P1 阻塞 · 招架 `25%` 余震在 `combat.ts` 存在 3 处实码耦合陷阱：被招架的定身/多段绝招仍会错误触发眩晕，且旧分支会吞掉余震伤值或拼出空词战报]

- **责任作者**：`@mobile-architect`（[v012-ops-engineering-plan.md#L40-L47](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L40-L47)）
- **一手实码证据（3 处必须联动修改的隐藏耦合点）**：
  1. **陷阱 1 · 单段定身/控制绝招被招架却仍触发眩晕**（[packages/engine/src/combat.ts#L445](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L445)）：
     ```ts
     const core = resolveSingleStrikeCore(state, params, reg);
     const stunNotes = options?.afterStrike ? options.afterStrike(core.hpDamage > 0) : [];
     ```
     现网判断“绝招是否命中”写的是 **`core.hpDamage > 0`**！一旦 `outcome === 'parry'` 产出 `chipDamage >= 1`（`core.hpDamage > 0`），哪怕敌人成功招架了带 `target_stun_rounds > 0` 的点穴/擒拿绝招（如 M1 的「圆转牵丝」「踏雪反擒」「破军震岳」，以及未来 M1.5 缴械/淬毒），`afterStrike(true)` 依然会**在被招架时错误定身防御方**！
  2. **陷阱 2 · 单段 `executeSingleStrike` 合并处理 `dodge || parry` 会直接吞掉余震伤害与 `AUD-01/09` 双色定伤**（[packages/engine/src/combat.ts#L456-L483](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L456-L483)）：
     ```ts
     if (core.outcome === 'dodge' || core.outcome === 'parry') {
       ...
       return { outcome: core.outcome, hpDamage: 0, internalInjury: 0, fpSpent: core.fpSpent, block };
     }
     ```
     现网不仅硬编码了 `招架格挡，未受损伤`，还直接返回 **`hpDamage: 0`**（导致 `COMBAT_TURN` 事件丢失真实伤害）且未使用 `AUD-01/09` 目标绑定双色 `impactSpans`（玩家受震标 `damage`+`【你】`，敌方受震标 `accent`+剩余血量 `剩 X/Y`）。
  3. **陷阱 3 · 多段绝招循环（`hits: 2..6`）会把招架余震误报成“命中”且拼出空括号乱码**（[packages/engine/src/combat.ts#L1081-L1107](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1081-L1107)）：
     ```ts
     if (core.hpDamage > 0) {
       landedCount += 1;
       ...
       hitSummaries.push(`第${h + 1}击命中${core.bodyPart}（${core.damageWord}，-${core.hpDamage}...）`);
     }
     ...
     const stunNotes = applyMoveStuns(landedCount > 0);
     ```
     因为 `resolveSingleStrikeCore` 的 `parry` 分支返回 `damageWord: ''`，一旦招架产生 `core.hpDamage > 0`，多段绝招会把招架段错误记为 `landedCount += 1`、打印畸形串 **`第1击命中右肩（，-3）`**，并在全段被招架时错误触发 `applyMoveStuns(true)`！
- **修改验收标准**：
  在 [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) §1.1 ② 与 §4.2 测试清单明确补齐以下 3 条施工规范：
  1. 将单段 `afterStrike`（[combat.ts#L445](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L445)）与多段 `landedCount`（[combat.ts#L1081](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1081)）的命中判定严格收敛为 **`core.outcome === 'hit' || core.outcome === 'special'`**，确保**招架绝对不触发定身/控制/后续缴械副作用**；
  2. 在 `executeSingleStrike`（[combat.ts#L456-L483](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L456-L483)）将 `parry` 从 `dodge` 拆出独立渲染：保留 `applyFrameAtBeat: true`，按 `AUD-01/09` 目标绑定双色输出（玩家受震用 `damage` 如 `└ 【你】招架受震：气血 -${core.hpDamage}`；敌方受震用 `accent` 如 `└ ${targetName}招架受震：气血 -${core.hpDamage}`，均附 `剩 ${remHp}/${remMax}`），并返回真实 **`hpDamage: core.hpDamage`** 供 `COMBAT_TURN` 与招架致死（`hp === 0`）结算正常触发；
  3. 在多段绝招循环（[combat.ts#L1081-L1107](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1081-L1107)）显式单列 `else if (core.outcome === 'parry')` 分支：计入 `totalHpDamage`、输出 `第${h + 1}击被招架（余震 -${core.hpDamage}）`，**不递增 `landedCount`**，并在 `combat.test.ts` 补单测覆盖“招架余震不触发定身 + 招架余震击倒至 `0 HP` 正常进入战后结算”。

---

#### `HO-D1-04` [P1 阻塞 · QoL-1 首次学武学空槽自动激发在 `anping_demo` 真实新手路径上落空 + `learnSkillInPlace` 调用行号误判]

- **责任作者**：`@mobile-architect`（[v012-ops-engineering-plan.md#L134](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L134)）、`@ops-ux-analyst`（[hero-altar-ops-optimization.md#L149](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md#L149)、[#L238](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md#L238)）
- **一手实码证据**：
  1. **真实新手流漏网闭环**（[content/packs/anping_demo/dialogues.yaml#L15-L38](file:///D:/projects/wuxia-mud/content/packs/anping_demo/dialogues.yaml#L15-L38)、[stats.ts#L185-L199](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L185-L199)）：
     - 两文一方面正确要求“拾取兵器绝不自动穿戴兵器”（防空手流误伤及防破坏 `cli-golden-replay.test.ts:107`），另一方面要求 QoL-1 的 `weapon` 武学“仅当玩家已装备匹配兵器时才自动激发”（规避 [stats.ts#L194](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L194) 的红色 `mismatchWarning`）。
     - 但推演 `anping_demo` 最典型的手机新手顺序：**① 找周教头领【青钢长剑】（在包里未穿）→ ② 请教 `basic_sword` 至 5 级 → ③ 点对话请教《清风剑法》破招要旨（此时未穿剑，QoL-1 不激发！）→ ④ 打开行囊穿戴【青钢长剑】（此时 `equippedSkills.weapon` 依然为 `null`！）→ ⑤ 出门打强盗仍在挥基本剑法，既没触发《清风剑法》也没看到 QoL-2 首行直出的 `[流云疾刺]`！**
  2. **`learnSkillInPlace` 调用点实码定位有误**（[packages/engine/src/cultivation.ts#L156-L234](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L156-L234)）：
     - [v012-ops-engineering-plan.md#L134](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L134) 写“由 `cultivation.ts#L156`（首次 `0→1` 级）调用”，但实码中 `L156-L170` 仅在经验/学费校验**之前**创建 `{ level: 0, progress: 0 }` 占位对象，真正的 `0 → 1` 级突破发生在 **[cultivation.ts#L230-L235](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L230-L235)**（`oldLevel === 0 && learned.level >= 1`）。若在 `L156` 触发，会在请教因经验/学费不足被拒时把 0 级武学误激发进槽位！
- **修改验收标准（极简 ~5 行补齐，零误伤空手流、零破坏黄金回放）**：
  1. 在两文 QoL-1 中补齐一条 **`equipItemInPlace`（[effects.ts#L134](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L134)）显式穿戴兵器空槽联动**（`~5 行 / ~+20 B gzip`）：仅当玩家**主动穿戴**一把兵器（`slot === 'weapon'` 从 `null` 或旧武器变为新武器，卸下时不触发）且 `equippedSkills.weapon === null` 时，若玩家已习得（`level >= 1`）**恰好 1 门**与该兵器 `weapon_type` 匹配的非基础兵刃武学，则自动激发至 `equippedSkills.weapon`（若 `equippedSkills.parry === null` 同步配为招架），并在穿戴反馈中写明 `已自动激发【清风剑法】`。
     - **安全性核验**：① 空手拳脚流永不穿兵器，100% 零干扰；② [cli-golden-replay.test.ts#L107](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L107) 执行 `装备 青钢长剑` 时尚未习得《清风剑法》（匹配数 `0`），零回归；③ 彻底打通“先领剑→学清风剑法→再穿剑”的新手首战 0 摩擦闭环！
  2. 将 [v012-ops-engineering-plan.md#L134](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L134) 中 `cultivation.ts#L156` 更正为 **`cultivation.ts#L230-L235`（严格在 `oldLevel === 0 && learned.level >= 1` 突破后触发）**。

---

#### `HO-D1-05` [P2 建议优化 · 3 处跨文档细粒度口径同步与安全阀标注]

- **责任作者**：`@ops-ux-analyst` + `@mobile-architect`
- **具体项**：
  1. **`AUTO_RECOVER` 卧榻（`rest_spot: 'bed'`）分支两文口径对齐**：[v012-ops-engineering-plan.md#L100](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L100) 已明确在 `rest_spot === 'bed'` 且无内伤未冷却时优先执行卧榻小憩；[hero-altar-ops-optimization.md#L142](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md#L142) 仅写到 `rest_spot: 'inn'`，建议同步补入卧榻无内伤优先口径。
  2. **Tier B `B3` 当铺白名单 `quest_exchange: true` 标注为 M1 Schema 扩展字段**：[hero-altar-ops-optimization.md#L166](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md#L166) 与 [#L247](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md#L247) 引用了 `quest_exchange: true`，现网 `packages/content-schema` 尚未定义该字段；建议注明其为 `Tier B / M1` `ItemDefSchema` 的可选布尔字段（默认 `false`），与 M1 Schema 契约保持一致。
  3. **包体安全阀 2 与测试/Tier B `B6` 衔接说明**：[v012-ops-engineering-plan.md#L186](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md#L186) 安全阀 2 拟精简 `PureTextOverlaySheet` `skills` 页签末尾 4 个重复静修/闭关钮；建议注明触发时须核对既有前端单测对 `skills` 页静修钮 `testId` 的依赖并确保 `[休整]` 抽屉完整覆盖 `闭关/出关结算` 入口（并与 Tier B `B6` 离线演练规划保持连贯）。

---

### 3. Round 1 移交说明与 Round 2 复核约定

- **待修复责任归属**：
  - `@mobile-architect`：更新 [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) 闭环 **`HO-D1-01`、`HO-D1-02`、`HO-D1-03`、`HO-D1-04`、`HO-D1-05`**；
  - `@ops-ux-analyst`：更新 [hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md) 同步闭环 **`HO-D1-01`（老水井重设计 + 清水封顶说明）、`HO-D1-02`（打坐解析步进 + `maxfp === 0` 指引）、`HO-D1-04`（穿剑联动激发）、`HO-D1-05`（卧榻同步 + `quest_exchange` 标注）**。
- **Round 2 复核门禁**：两位作者修订完成并 `@cr-domain` 通知后，本审查员将逐条复核两份文档的修改落点、跨文档一致性与洁净室/UTF-8 LF/0 Emoji 卫生门禁，确认 `P0 = 0, P1 = 0` 后签发 `SIGN-OFF: PASS`。

---

## Round 2 独立复核与最终签收（2026-12-29）

### 1. 复核对象与自动化门禁核验

- **复核版本**（Board `#295`、`#296` 修订后全量通读核验）：
  1. [hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md)：`65,550 B`，`353` 行，`bom=False`、`crlf=0`、`emoji=0`、`ip_hits=0`。
  2. [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md)：`54,491 B`，`287` 行，`bom=False`、`crlf=0`、`emoji=0`、`ip_hits=0`。

### 2. Round 1 问题逐项复核闭环表（5/5 CLOSED）

| 编号 | 原级别 | 复核验证结果与两文证据落点 | 状态 |
| :--- | :---: | :--- | :---: |
| **`HO-D1-01`** | **P1** | 两文统一采纳【老水井】方案甲（移除全部 HP/FP 数值，改为纯市井风物叙事 + `add_rumor` 提示客栈与领剑，零免费泉水套利）；工程篇 §1.2 ② 与体验篇 §2.3 #1 / §3.1 `A2` 均已锁死修正 `applyEffectsInPlace` `case 'fp'`（实码 [effects.ts#L504-L508](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L504-L508)）正增量封顶 `Math.max(p.fp, p.maxfp)` + `maxfp === 0` 饮【竹筒清水】专属 `AUD-14` 提示，同步更新 `anping-demo-integration` 与 `storage-and-shell` 测试说明。 | **CLOSED** |
| **`HO-D1-02`** | **P1** | 工程篇 §1.4 ② 与体验篇 §2.3 #3 均已锁死 `meditate_fp` `until_stop` 采用带 `remainingTicks` 预算的 `+1 maxfp` 破境解析步进（前端传 `maxSteps: 50000`，`0→2,500` 约 `22,007` tick 全周期零截断且 `< 0.8 ms`，同时与 `maxSteps: 2` 小步单测 100% 数学等价）；`learn / practice` 两处前端入口均提至单拷贝紧循环 `maxSteps: 5000`；`AUTO_RECOVER` 全量补齐 7 分支（含 `hasActiveSectForce && maxfp === 0` 显式引导、`!hasActiveSectForce && fp > 0` 存量吸气保护 `AUD-04/11`、未冷却 `bed` 无内伤与带内伤兜底）；两文统一移除 `[休整]` 抽屉粒度控件。 | **CLOSED** |
| **`HO-D1-03`** | **P1** | 工程篇 §1.1 ② / §4.2 与体验篇 §2.2 #1 / §3.1 `A1` 完整补齐 `combat.ts` 全部 3 处联动修改：① 单段 `afterStrike` 与多段 `landedCount` 严格按 `core.outcome === 'hit' \|\| core.outcome === 'special'` 判命中，招架永不触发定身/控制/后续缴械；② 单段 `executeSingleStrike` 将 `parry` 独立于 `dodge` 拆出，保留 `applyFrameAtBeat: true` 与 `AUD-01/09` 目标绑定双色余震输出并返真实 `hpDamage`；③ 多段循环显式单列 `core.outcome === 'parry'` 分支并覆盖招架击倒至 `0 HP` 与全段被招架单测。 | **CLOSED** |
| **`HO-D1-04`** | **P1** | 工程篇 §1.5 QoL-1 与体验篇 §2.3 #4 / §3.1 `A5` 已修正 `learnSkillInPlace` 触发点至 [cultivation.ts#L230-L235](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L230-L235)（`oldLevel === 0 && learned.level >= 1` 突破后）；补齐 `equipItemInPlace`（[effects.ts#L134](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L134)）主动穿剑且 `weapon` 槽为空、唯一匹配已习得非基础武学时的自动激发联动，打通 `anping_demo` 新手“领剑→学清风剑法→穿剑”闭环；增加“仅本次写入原本为空的主槽时才联配空 `parry` 槽”防失配硬锁，并严禁拾取自动穿剑。 | **CLOSED** |
| **`HO-D1-05`** | **P2** | ① 体验篇 §2.3 #2 已同步对齐 `AUTO_RECOVER` 卧榻（`rest_spot: 'bed'`）分支；② 体验篇 §2.4 #2 / §3.2 `B3` 已明确标注 `quest_exchange?: boolean` 为 M1 `ItemDefSchema` 可选布尔扩展（默认 `false`）且修正 `customGear` → `player.customWeapon`；③ 工程篇 §3.2 备用安全阀 A 已显式锁死保留 [PureTextOverlaySheet.tsx#L710-L714](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L710-L714) `isInjured` 提示与 `[休整]` 离线闭关入口连续性。 | **CLOSED** |

### 3. 跨文档与额外合流项核验备注（非阻塞说明）

1. **同步核实其他关键防套利与体验闭环**：`restoreSparVitalsInPlace` 已改为精确赋值回写战前快照（彻底堵死“残血切磋吸气→秒收手”白嫖漏洞）、`QoL-2` 锁定 `<= 6` 字且禁拼长 `disabledReason` + `white-space: nowrap`、体验篇已显式撤回重复 `［细察景物］` 保留既有 Web 端复访 `环顾`、纯武侠死魔法桩清理已并入 `Tier A` 默认减重项。
2. **轻微非阻塞备忘（施工期以工程篇与实测为准）**：两文因并行定稿，事前估算 gzip 区间略差 `~80 B`（工程篇 `153,004 ~ 153,444 B` vs 体验篇 `153,084 ~ 153,539 B`），但两区间均严格 `< 153,600 B` 且均标为 `[待核]`，施工期统一以 [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) §3.1 工程账本及 Wave 2 `pnpm build:pwa` 实测为准；另 `applyEffectsInPlace` `case 'fp'` 实码位于 [effects.ts#L504-L508](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L504-L508)（工程篇记作 `#L508-L514` / `#L510`），符号定位明确，不影响施工。

### 4. Round 2 最终裁决

- **残余问题统计**：**`P0 = 0`，`P1 = 0`，`P2 = 0`**
- **最终签收**：**`SIGN-OFF: PASS`**（两份规划文档可移交用户审阅拍板并按 Wave 1 / Wave 2 启动施工）

