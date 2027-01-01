# `wuxia-mud` `v1.1.3` Wave 1 独立数值反漏洞与真实代码对抗审查报告

- **审查对象**：分支 `feat/v1.1.3-combat-settlement-and-proficiency`（基于 `main @ a0724cd`，交接 `#1093`）真实落地引擎源码 `packages/engine/src/{combat,stats,cultivation,save,formulas,state-types,auto,bounty,clock,forge}.ts` 与回归测试 [v113-combat-settlement-and-proficiency.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v113-combat-settlement-and-proficiency.test.ts) / [v104-combat-growth-and-skill-clarity.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts)
- **对照权威**：冻结规格书 [v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md)（Spec v1.1，已获 R2 双签 PASS `#1082/#1083`）与 [spec-cr-adversarial.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/spec-cr-adversarial.md)
- **审查角色**：`v113-cr-adversarial`（严格只读产品源码与测试，零代码改动；在独立 scratch 目录直连分支真实引擎运行 E2E 对抗探针）
- **审查结论**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0, P2=2)`**

---

## 一、审查总评与一手实证摘要

1. **核心公式与 4 项 R1 对抗 P1 100% 逐行原样落地，零缩水、零偏差**：
   - 逐行比对 `git diff main -- packages/engine/src/{combat,stats,cultivation,save,formulas,state-types}.ts` 与冻结 Spec v1.1 §3.1~§4.2：全部公式、分支守卫、舍入语义、防除零下界与序列化校验均精确一致；
   - 逐项审查跨文件纯等价瘦身中的全部数值表达式（`clamp01`、`mGlance`、`mPen`、`computeMaxFpPlus`、`computeActualSelfHpCost`、`clampInt` 替换与 `clock.ts`/`forge.ts`/`bounty.ts`），确认 **`0` 数值漂移、`0` 舍入偏差、`0` PRNG 变动**，且严格遵守 `V113-SPEC-ENG-P1-02`（未改动 `formulas.ts:L169` 与 `cultivation.ts:L754`，保留 `CombatStatusSummary.phantomDodge: phantomEvaBonus > 0`）。
2. **真实引擎全量单测 + 8 项独立红队 E2E 探针全绿**：
   - 在 `Ubuntu-24.04` 一手复跑 `@wuxia/engine` 全量单测：**`26/26` 测试文件、`194/194` 用例 100% PASS**（含 `v113` `12/12`、`v104`、`v105`、`v108`、`v112`）；
   - 在独立 scratch 目录通过 WSL `tsx` 直接加载本分支 `@wuxia/engine` 与 `wuxia-world.bundle.json`，运行 **8 项真实 E2E 对抗探针**（同级斩杀溢出、同级致命招架余震、纯毒伤独杀、8 门内功战中实时轮切 + 触类旁通、低 `maxfp=1,000` 首合 5 段【寒梅点星】破防收手、【李清漪】实时吸血总伤守恒、`classic_free` 免回合架势 + 免费吸气收手、`enemyFullHp = 0/-10/0.5/NaN` & `maxfp = 0` 极限除零边界），**8/8 全项 PASS（`0` 失败、`0` 绕过）**。
3. **缺陷统计**：**`P0 = 0`，`P1 = 0`，`P2 = 2`**（均为 `v113` 单测夹具进一步硬化的非阻断建议，对应引擎实现本身已由 E2E 红队探针 100% 证实无漏洞）。

---

## 二、R1 四项对抗 P1 真实代码落地核验表

| R1 编号 | 真实源码精确落点 | 逐行代码对齐审查 | 实测红队结果 | 判定 |
| :--- | :--- | :--- | :--- | :---: |
| **`ADV-SPEC-P1-01`**<br/>多内功防克隆 & 首合耗内自限 | [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)（`candidates` 循环 `nbForceUses`、`fpShare`、`Math.min(uses, fpShare)`） | 在既有 `candidates` 收集循环顺带累加 `!def.is_basic && def.slot_category === 'force'` 的 `nbForceUses`；结算严格使用 `fpShare = def.is_basic ? fpUses : Math.floor((fpUses * uses) / Math.max(1, nbForceUses))` 与 `Math.min(uses, fpShare)`，0 额外循环、0 存档字段。 | E2E `classic_free` 实切 8 门内功（主内功 `uses=15`, `fpSpent=1457`，7 门副内功各 `1` 内力 + `+35%` 追赶）：主内功 `+1,143`，1 内力副内功 `+86 === zeroFp(+86)`（**`0` 克隆**）；`maxfp=1,000` 首合 5 段【寒梅点星】（`fpSpent=630, forceUses=1`）破防收手：`+69 === capped(+69)`（彻底封死）。 | **VERIFIED** |
| **`ADV-SPEC-P1-02`**<br/>统一 `cap` 截断 `+35%` 追赶 | [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)（`cap`、`baseGain`、`hasCrossSectCatchup`） | 上提当档唯一 `cap`，采用 `let baseGain = Math.min(cap, Math.max(rSk >= 0.5 ? 1 : 0, rawG));`（全域 `cap >= 4` 严格等价），追赶后按 `Math.min(cap, Math.floor((baseGain * 135) / 100))` 二次钳制。 | `v113` Test #10d 遍历 `Lv 1..255 × effEx [5, 15, 30]` 含跨派追赶全绿（`0` 击穿），`Lv 1` 严锁 `<= 4`、`5` 合严锁 `<= 20`、长战严锁 `<= 0.8%`。 | **VERIFIED** |
| **`ADV-SPEC-P1-03`**<br/>`uG` 补 `isGmSk` 保护 | [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)（`const uG = isGmSk ? 1 : clamp01((rSk - 0.5) * 3);`） | `uG` 与 `mSk`、`fightGate` 共享同一 `isGmSk = enemyRating >= 200 && oldLevel > enemyRating` 判定。 | `v113` Test #7b 覆盖全部 9 位掌门级强敌 + `E = 200` 边界，`Lv 240 -> 250 -> 251 -> 252 -> 253 -> 254` 全程单调递增 `0` 倒跌。 | **VERIFIED** |
| **`ADV-SPEC-P1-04`**<br/>`fightGate` + 平滑 `mFight`/`effortCap` | [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)（`fightGate`、`mFight`、`effortCap`） | `fightGate = oldLevel > 30 && (ratio >= 0.7 || isGmSk)` 同步护卫 `mFight = fightGate && t.playerActions >= 3 ? 1 + fightBonus * uG2 : 1` 与 `effortCap = fightGate && sEnd > 0 ? Math.max(20, Math.floor(threshold * 0.008 * sEnd * uG2)) : ...`。 | `v113` Test #5c 验证 `P=240` 带 `Lv 90` 副功养【梅婆婆】（`r < 0.7`）严格 `mFight === 1` 且 `effort <= 20`；Test #10b/10c 验证 `rSk = 0.50/0.51/0.74/0.75/0.76` 与 `effEx = 5..30` 连续平滑无断崖。 | **VERIFIED** |

---

## 三、轨道 A 真实引擎 E2E 路径与等价瘦身核验

1. **实际扣血记账与防绕过 E2E 闭环**（[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)）：
   - **普攻/绝招直伤防溢出**：`preHp = c.enemyHp` -> 扣内伤与气血 `clampInt(preHp - totalDamage, 0, c.enemyMaxHp)` -> `actualDmg = Math.max(0, preHp - c.enemyHp)` -> `addTrackedDamage(c, actualDmg, true)`。实测红队探针 #1：`Lv 60` 同级切磋【周教头】（`r = 1.09 >= 1.0`，`enemyHp = 10`，累计已有 `670` 伤），实打 `76` 伤害斩杀后战后实际经验 `+1,499 === exact680(+1,499)`（严格低于含溢出 `over780 = +1,595`）。
   - **招架余震防溢出与 `chip = 1` 排除**：`if (chipDamage > 1) addTrackedDamage(c, Math.min(preHp - c.enemyHp, chipDamage - 1), true)`。实测红队探针 #2：`Lv 60` 同级【周教头】剩 `2` 血（已有 `678` 伤），触发 `chip = 11` 致命招架余震斩杀，实际经验严格 `+1,499 === exact680`（未按 `chip - 1 = 10` 溢出）；`chip = 1` 记 `0` 经 Test #1c 验证通过。
   - **回合末毒发 DOT 补盲与纯毒独杀**：`actualPoison = Math.min(c.enemyHp, enemyPoison)` -> `addTrackedDamage(c, actualPoison, false)`。实测红队探针 #3：【白沉霜】剩 `15` 血受 `24` 毒伤独杀（`directDamageDealt = 0`），战后实际经验 `+22,868 === exactFull(+22,868)`（无 `9` 点溢出）。
   - **敌方回血真实累计与自损排除**：实测红队探针 #8：【李清漪】施放【芳华润脉】实回 `+120` 血后，`tracked(1250) + curHp(1120) = 2370 > fullHp(2250)`，合法打穿回血记账守恒；`applyActiveMoveUpfrontCosts` 中敌方 `self_hp_cost_pct`（【霜狼毒手】`血煞燃脉` `164` 自损）严格未调用 `addTrackedDamage`（Test #2c 实测 `+0`）。
   - **`enemyAttacksEndured` 与免回合架势收口**：仅在 `resolveSingleStrikeCore` `!isP` 入口 `+1`；敌方定身跳过与 0 段架势严格 `+0`；`executeActiveMoveInPlace` `totalHits === 0` 分支传 `move.consumes_turn`，实测红队探针 #6 在 `classic_free` 模式下连续施放免回合架势【归元固气】+ 免费【吸气】后点「收手」，`playerActions === 0`、`expGain === 0`；`save.ts` 对 `totalDamageDealt`/`enemyAttacksEndured`/`fpSpent` 的 `isOpt` 校验、`0` 省略浅拷贝及缺省按 `0` 还原均严密无漏洞。
   - **极限边界防除零**：红队探针 #5 实测 `enemyFullHp ∈ {0, -10, 0.5, NaN}` 且 `npc.combat_stats.full_hp = 0`、`maxfp = 0`、`fpSpent = 0`，全部输出有限合法整数，`0` `NaN`/`Infinity`。
2. **数值等价瘦身专项核查**：
   - `combat.ts`：`rGate = clamp01((ratio - 0.7) / 0.3)`、`sqrtDmg = Math.sqrt(clamp01(dmgRatio))`、`mGlance = ratio >= 1 ? 1 + 0.25 * Math.min(ratio - 1, 1) : stomp`（上界恒 `1.25`）、`mPen = ratio < 1 ? stomp : Math.min(1.5, 1 + 0.35 * (ratio - 1))`（`1 + 0.35 * 1.5 = 1.525 > 1.5`，内层 `min(..., 1.5)` 严格冗余）、`computeActualSelfHpCost` / `guiyuan` / HP `clampInt` 均与原式 100% 数学等价；
   - `formulas.ts`：`computeMaxFpPlus` 与 `L24/L35/L69` 3 处 `clampInt` 严格等价，未碰 `L169`；
   - `cultivation.ts` & `stats.ts`：`hasCrossSectCatchup` 复用 `MASTERY_CATS.includes(cat)`（与原 4 分支集合完全一致），仍留在 `prepare*Level()` 内，`v113` Test #11d 四模式单步 vs 批量 `Xoshiro128**` 比特等价全绿；未碰 `cultivation.ts:L754`；
   - `clock.ts` / `bounty.ts` / `forge.ts` / `auto.ts`：`formatIdleDurationZh`、`sanitizeCarry`、`computeIdleTick`、`previewPendingIdle`、`rollCustomWeaponSpec` 等重排均 100% 数值等价。
3. **`21:02` 白沉霜 16 合复盘与单测对齐**：
   - `v113` Test #8 实跑验证：表 3-1 全部 `21/21` 格逐整数精确吻合，不等级压测 `寒梅 +1,715 > 寒玉 +1,051 > 基内 +847 > 惊鸿 +704 > 基剑 +571` 顺位清晰自然；
   - 全仓仅 [v104-combat-growth-and-skill-clarity.test.ts:L289](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L289) 校准无回血夹具 `700 -> 680`，无任何断言削弱。

---

## 四、分级缺陷清单（P0 = 0, P1 = 0, P2 = 2）

- **P0 缺陷**：无（`0`）。
- **P1 缺陷**：无（`0`）。
- **P2 建议（非阻断，仅涉及测试进一步硬化，产品源码零缺陷）**：
  1. **`W1-ADV-P2-01`（`v113` Test #1a / #1c 溢出断言可进一步收紧）**：
     - [v113-combat-settlement-and-proficiency.test.ts:L171-L233](file:///D:/projects/wuxia-mud/packages/engine/tests/v113-combat-settlement-and-proficiency.test.ts#L171-L233)（Test 1a）使用 `Lv 150` 打【周教头】（`r = 0.436 < 0.7`，`rGate = 0` 会掩盖超伤奖励）且未断言 E2E 实际 `res.nextState.player.exp - s.player.exp`；[L269, L276-L286, L321-L322](file:///D:/projects/wuxia-mud/packages/engine/tests/v113-combat-settlement-and-proficiency.test.ts#L269-L322)（Test 1c）记录了 `observedLethalChipCap` 但未写 `expect(observedLethalChipCap).toBe(true)`。
     - 注：本审查已用独立红队 E2E 探针 #1/#2 在同级（`Lv 60` vs【周教头】，`r = 1.09 >= 1.0`）下实证产品源码斩杀溢出与致命余震截齐 **100% 正确**；后续顺手整理测试时可改为同级 `670+10` / `678+2` 断言实得经验。
  2. **`W1-ADV-P2-02`（极限除零与纯毒独杀边界可在 `v113` 补显式回归用例）**：
     - 当前 12 组测试已覆盖 Spec §5.2 全部要求，后续可顺带补入 `enemyFullHp = 0`、`maxfp = 0` 与纯毒独杀 E2E 断言（本审查红队探针 #3/#5 已全部实证通过）。

---

## 五、Wave 1 最终签字

**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**

所有 R1 对抗 P1（`ADV-SPEC-P1-01..04`）、轨道 A/B 核心公式、防刷红线与真实引擎 E2E 路径均已逐行源码审查并经独立红队探针实证无漏洞，同意 `v1.1.3` Wave 1 通过数值反漏洞交叉 CR 并推进封存与 Wave 3 发布准备。继续静默待命承接 Wave 3 交叉 CR。
