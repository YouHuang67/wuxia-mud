# `wuxia-mud` `v1.1.1` Wave 1 Round 2 复杂战斗对抗复审与测试真实性终验报告

- **审查角色**：`v111-cr-adversarial`（专职复杂战斗 BUG 深挖与测试真实性对抗审查员，严格只读全部产品源码、YAML 与测试文件）
- **审查对象**：Wave 1 Round 2 返修交付（`#953`，分支 `feat/v1.1.1-skills-ui-combat-ai`，对照冻结规格书 [v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md) 及 Round 1 报告 [cr-adversarial-wave1-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-adversarial-wave1-r1.md) `#947`）
- **最终签字**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=3 非阻断单测精度加固项)`**

---

## 一、明确结论与分级清单

### 1.1 明确结论

1. **生产引擎、内容数据与平衡门禁零阻断缺陷（`P0=0, P1=0`）**：
   - Round 1 提出的全部 **`3x P1 + 2x P2`**（`V111-ADV-P1-01..03`、`V111-ADV-P2-01..02`）对应的生产代码、核心测试与平衡门禁均已完成闭环修复并通过独立对抗脚本一手复验；
   - Round 2 新增改动未引入任何新的战斗状态机泄漏、PRNG 偏移、自动战斗死循环或作弊漏洞（1,664 组状态全覆盖契约与确定性压测 `0` 违例）；
   - 冻结包 `anping-demo.bundle.json` SHA-256 严格锁定、禁改路径 `0` diff、三项官方门禁（`@wuxia/content-schema`、`@wuxia/engine`、`content:balance-check`）全量实跑通过。
2. **测试真实性二次深挖（非阻断 `P2=3`）**：
   - Round 1 指出的核心假绿断言（自定身不给免控、Boss AI 免控感知、`findSpecialHit` 四象限状态真命中、主被动吸血截断、`化气卸锋`/`圆转牵丝`/空手稳杀）均已补实为真执行校验；
   - 对照 Round 2 扩充后的 `v111-combat-ai-and-risk-guards.test.ts` 逐条做反事实运行态验真时，发现 **`3` 处新增子断言存在测试夹具标定偏差（`V111-ADV-R2-P2-01..03`）**：底层引擎逻辑均已由独立探针实测证明 **100% 正确**，但这 3 处单测在当前夹具下对对应回归不够敏感，建议在不阻塞 Wave 2 的前提下于 Wave 3 发布加固或轻量单测微调中补齐（0 生产代码变动、0 包体字节增量）。

### 1.2 分级问题汇总

| 编号 | 级别 | 归属 | 状态 / 说明 |
| :--- | :--- | :--- | :--- |
| `V111-ADV-P1-01` | P1 -> **CLOSED** | `packages/engine/src/combat.ts` | 敌方 4 条非定身路径全在 `frameSnapshot` 前精准清零我方回稳，0 幽灵标签、0 永控、0 off-by-one |
| `V111-ADV-P1-02` | P1 -> **CLOSED** | `packages/engine/src/auto.ts` | `evalFpFor` + `baseNormalDmgEval` + `skill.combat_modifiers` + `wastedUtility` + 自定惩罚与自伤余量全部闭环 |
| `V111-ADV-P1-03` | P1 -> **CLOSED** | `packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts` | R1 全部 4 类核心假绿断言已补实为真执行与真状态校验 |
| `V111-ADV-P2-01` | P2 -> **CLOSED** | `scripts/check-balance.mjs` | `Gate-M6A` 扩至 8 流派（含纯空手 `两仪柔拳`）80 场，补齐胜率底线与 `freeInRound < 5` 异常拦截 |
| `V111-ADV-P2-02` | P2 -> **CLOSED** | `auto.ts` / `v111-schema-patches-and-guards.test.ts` | Stage 1 决斗自伤 `<=15%` 余量与 Schema 4 规则正向边界用例已全部落地 |
| `V111-ADV-R2-P2-01` | **P2 (非阻断)** | [v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L540-L558) | `T-CBT-07b2` 互毒同归用例因未定身敌方导致敌方在毒发前直击收尾，实际未触发 `毒素发作`（引擎本身实测无 BUG） |
| `V111-ADV-R2-P2-02` | **P2 (非阻断)** | [v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L397-L426) / [#L467-L473](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L467-L473) | `T-CBT-03a` 强短撞弱长用例种子设为 `2合` 对 `2合`（`芳华润脉`/`崩拳破势` 均为 `duration_rounds=2`），无法区分 `Math.max` 延寿回归（引擎本身实测 `1合 vs 3合/2合` 无 BUG） |
| `V111-ADV-R2-P2-03` | **P2 (非阻断)** | [v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L782-L794) | Stage 1 决斗自伤安全余量用例 `enemyHp=220` 超出 `血煞燃脉` 稳杀线（实际 `<90`），即使 `hp=24%` 也不进 Stage 1（引擎本身在 `enemyHp=70` 实测 `12%` 拦截 / `24%` 斩杀完全正确） |

---

## 二、Round 1 缺陷逐项对抗复验详情

### 2.1 `V111-ADV-P1-01`：玩家定身免疫状态机（**CLOSED**）

- **源码核查**：
  - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1912-L1924)：`finishPlayerTurnInPlace` 移除 `wasStunSkip` 及其提前递减逻辑；
  - 敌方全部 4 条非定身执行路径均在 `applyPost`/定身判定之后、`buildFrameSnapshot` 之前调用 `if (!isP) tickStunImmunity(c, true)`：
    1. 敌方普攻与敌方 1 段绝招：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1451)（先于 [L1458](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1458) `buildFrameSnapshot`）；
    2. 敌方 0 段架势绝招：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1836)（先于 [L1858](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1858) `emitPostureTurn`）；
    3. 敌方多段绝招：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1900)（在 `runMultiHitLoop` + 单次 `applyPost` 之后、先于 [L1909](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1909) `emitMultiHitActiveSummary`）；
  - 敌方定身跳过路径 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1952-L1967) 提前 `return`，天然保留我方 `playerStunImmunityRounds = 1`（Path B）。
- **独立对抗脚本一手复验（`adversarial-probe-1.ts` / `probe-4.ts` / `probe-r2.ts` / `probe-r2b.ts`）**：
  - **R2 正常恢复路径**：玩家跳过被敌定身后 `block[0]` 正确显示 `自身回稳(1合)`，同回合敌方行动后 `block[1]` 不再残留 `自身回稳(1合)`，R3 决策态 `playerStunImmunityRounds === undefined`；
  - **敌方 4 条执行路径实测**：
    - 敌普攻（`npc_wu_instructor`, `enemyFp=0`）：`block1Labels=[]`，`pImmAfter=undefined`；
    - 敌 1 段定身（`明心禅师 · 破军震岳`）：命中后输出 `你气机回稳，暂免定身`，`pStunAfter=0`，`block1Labels` 无 `自身回稳(1合)`，`pImmAfter=undefined`；
    - 敌 0 段架势（`谢无影 · 迷烟障目`）：`usedMiyan=true`，`block1Labels=['自身目眩(4合)', '自身中毒(3合)']`，`pImmAfter=undefined`；
    - 敌多段定身（缴械态 `严紫电 · 定岳双推` 2 段定身）：2 段攻击仅触发单次 `applyPost` 并被回稳挡下（`blockedMsg=true`），`pStunAfter=0`，`block1Labels` 无 `自身回稳(1合)`，`pImmAfter=undefined`；
  - **Path B + `WXM1` 存档码往返**：我方受控结束同回合敌方自定身跳过 -> 保留 `playerStunImmunityRounds = 1` -> 经 `encodeSaveCode` / `decodeSaveCode` / `reconcileStateWithRegistry` 读档后 `loadedPImm = 1` 无损保留 -> 下回合挡下敌方 `破军震岳` 定身并同步清零为 `undefined`；
  - **`!playerFirst` 敌先手定身路径**：首合敌先手定我（`pStun=1, pFromT=true`）-> 玩家跳过 R1 -> R1 敌方二度出手受免疫保护后即时清零，进入 R2 时 `pImm=undefined` 且 `lastLabels` 无幽灵回稳；
  - **我方 4 条耗合路径 + 免合架势隔离**：免合架势不消耗 `playerStunImmunityRounds`，普攻/耗合绝招/吸气/逃跑失败进入敌方正常回合后均精准清零。

### 2.2 `V111-ADV-P1-02` & `V111-ADV-P2-02(1)`：智能自动战斗 AI 估值与安全余量（**CLOSED**）

- **源码核查**：
  - [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L369-L370) 与 [L407-L408](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L407-L408)：新增 `evalFpFor(fpBefore, hits)` 与 `baseNormalDmgEval = estimateDamage(evalFpFor(p.fp, 1), p.fp, 1, 1, 0)`，与 Stage 1 / Stage 3 / Stage 4 / Stage 5 全部对齐同口径基准；
  - [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L390) / [L431](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L431) / [L530](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L530) / [L608-L626](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L608-L626)：全链路按绝招所属 `skill.combat_modifiers` 估值，与 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1871) 实算完全一致；
  - [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L557-L568)：新增 `wastedUtility` 守卫（无效定身或 `enemyFp < 60` 无效吸内，且 `hits * damage_multiplier < 1.5` 时拦截空放）；
  - [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L583-L586)：自定身惩罚改按有效控制 `(grantsControl ? target_stun_rounds : 0) < self_stun_rounds` 判定；
  - [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L421-L423)：Stage 1 决斗自伤绝招增加 `Math.min(hpAfter / maxHp, hpAfter / fullHp) <= 0.15` 安全余量。
- **独立对抗脚本一手复验**：
  - Round 1 全部 5 例失效场景（`adversarial-probe-2.ts`）：
    - `A1`（空手 `化气卸锋`, `enemyFp=0`）：`{ kind: 'attack', fpPlusOverride: 160 }`（不再空放）；
    - `A1b`（持剑 `化气卸锋`, `enemyFp=0`）：`{ kind: 'attack', fpPlusOverride: 1 }`（精确边界验证：`enemyFp=59 -> attack`，`enemyFp=60 -> act_liangyi_huaqi`）；
    - `A2`（空手 `踏雪反擒`, `enemyStunImmunityRounds=1`）：`{ kind: 'attack', fpPlusOverride: 60 }`；
    - `A3`（空手仅 `圆转牵丝` 就绪, `enemyStunImmunityRounds=1`）：`{ kind: 'attack', fpPlusOverride: 60 }`；
    - `A4`（空手 `5000 FP` 45% 血决斗对 120 血敌）：`{ kind: 'attack', fpPlusOverride: 1 }`（Stage 1 稳杀收尾，不再误吸气）；
  - 全控制招免疫态分级验证（`adversarial-probe-r2.ts` / `r2d.ts`）：
    - 低倍率纯控/已叠减益工具招（`圆转牵丝`、`踏雪反擒`、`柔剑缠锋`、`折梅拂穴`）在敌回稳态下均转 `attack` 留招；
    - 高倍率多段/爆发兼控招（`破军震岳` `1.65`、`定岳双推` `2.10`、`奔雷连拳` `2.16`）在敌回稳态下仍正常作为高伤输出释放；
  - Stage 1 决斗自伤安全余量实测（`adversarial-probe-r2e.ts`，`enemyHp=70`）：`hp=12%`（扣后 `4% <= 15%`）拒放 `血煞燃脉` 转 `soft_pause`；`hp=24%`（扣后 `16% > 15%`）合法执行 Stage 1 斩杀 `act_chisha_ranmai`；
  - **1,664 组契约与确定性全扫**（`armed/unarmed x spar/duel x balanced/classic_free x 13 档 FP(0..2000) x 4 档 HP x 4 档敌血`）：**`checked=1664, violations=0`**（0 非确定性、0 切磋非法 `soft_pause`、0 `chooseBestCombatDecision -> step(COMBAT_AUTO_TURN)` 拒收违例）。

### 2.3 `V111-ADV-P2-01`：`scripts/check-balance.mjs` `Gate-M6A` 回归门禁（**CLOSED**）

- **源码核查**：[scripts/check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs#L372-L426) 新增 `freeInRound >= 5` 异常熔断；[L1138-L1250](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs#L1138-L1250) 扩展第 8 流派 `玄真观·两仪柔拳(纯空手)`（共 `80` 场），增设单场景胜率 `>= 70%` 与综合胜率 `>= 75%` 门禁。
- **一手实跑结果**：
  - `Gate-M6A`：`bouts=80, winRate=96.3%`（`29/32`, `16/16`, `16/16`, `16/16`），`draws=0, anomalies=0, sparInhales=17, avgArmedSparMinFp=86.0%, duelSoftPauses=0`；
  - `Gate-M6 Aggregate`：`bouts=690, draws=0 (0.00%), anomalies=0`。

---

## 三、测试真实性二次深挖（非阻断 `P2=3` 明细）

本轮对 [v111-schema-patches-and-guards.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts)（241 行）与 [v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts)（959 行）逐条审查并构造反事实脚本验证：
- Schema 测试（2 组测试覆盖 4 条 `superRefine` 正反向边界、多包 `ui_guide` 覆写、重复 `add_actives` 拒收、`anping-demo` 零键 + SHA-256 冻结）：**全部真实有效**；
- 引擎测试主体（`L195-347`、`L427-465`、`L560-624`、`L731-781` 等）：**全部真实有效**；
- 检出以下 **3 处非阻断 P2 单测夹具精度缺口**（对应生产引擎行为均已由独立探针验证 100% 正常）：

### `[V111-ADV-R2-P2-01]` `T-CBT-07b2` 互毒同归断言未实际进入回合末 `毒素发作`

- **位置**：[v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L540-L558)
- **复现与反事实证据**：
  - 探针 `adversarial-probe-r2d.ts` 原样复现该用例：`chosenSeed = 0` 时，玩家施展 `血煞燃脉` 被闪避并自损 `9` 血剩 `1 HP`，随后 `鸦羽寨主` 正常出手命中造成 `174` 伤害直接触发 `COMBAT_ENDED(result: 'defeat')`，战斗在敌方回合即结束，**`advanceRoundBookkeeping` 与 `毒素发作` 从未执行**（`hasPoisonTick = false`）；
  - 因 `L555-558` 未断言战报含 `'毒素发作'`，该用例实际只测了「闪避后被敌普攻/绝招击杀」，未能锁定「自伤 + 回合末双方互毒同归于尽」路径。
- **引擎真实性核验**：独立探针置 `enemyStunRounds = 1` + 玩家闪避后，真实触发 `毒素发作`（双方同扣 200 血同时归 `0`），引擎正确结算为 `phase = 'post_combat_choice'` 且 `player.hp = 1`（0 僵尸态，**引擎无 BUG**）。
- **建议微调（3 行）**：对 `mutualPoison` 增设 `enemyStunRounds = 1` 与 `player:hit:neg (-500)`，并补强断言 `expect(mutRes.textBlocks.some((b) => b.spans.some((sp) => sp.text.includes('毒素发作')))).toBe(true)`。

### `[V111-ADV-R2-P2-02]` `T-CBT-03a` 强短撞弱长用例种子为 `2合 vs 2合`，无法拦截延寿回归

- **位置**：[v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L397-L426) 与 [L467-L473](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L467-L473)
- **复现与反事实证据**：
  - 查核 `wuxia-world` 实际定义：`act_fanghua_runmai`（`芳华润脉`）为 `pdef +16, duration_rounds: 2`，`act_wuguan_bengshou`（`崩拳破势`）为 `pdef -8, duration_rounds: 2`；
  - 用例 `L398-399` 将已有强态 `player:pdef (+30)` 与 `enemy:pdef:neg (-16)` 同样设为 `remainingRounds: 2`（即 `2合` 撞 `2合`，并非「强短撞弱长」）。若 `upsertCombatStatus` 退化回 `Math.max(existing.remainingRounds, durationRounds)`，计算得 `Math.max(2, 2) = 2 -> 1`，`L423` 与 `L471` 的 `expect(remainingRounds).toBe(1)` 仍会假绿通过。
- **引擎真实性核验**：独立探针 `adversarial-probe-r2b.ts` 以 `remainingRounds: 1` 对阵 `act_guiyuan_ningqi`（`pdef +14, 3合`）与 `act_wuguan_bengshou`（`pdef -8, 2合`），实测免合前 `remainingRounds` 严格保持 `1`（无虚假加防注记），回合末双双自然到期消散为 `undefined`（**引擎无 BUG**）。
- **建议微调（4 行）**：将 `L398-399` 初始 `remainingRounds` 改为 `1`（或对我方侧施展 `act_guiyuan_ningqi` `3合`），断言回合递减后两个强短状态自然到期（`undefined`）且战报无弱态生效字样。

### `[V111-ADV-R2-P2-03]` Stage 1 决斗自伤 `<=15%` 余量用例未进入 Stage 1 稳杀分支

- **位置**：[v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L782-L794)
- **复现与反事实证据**：
  - 探针 `adversarial-probe-r2d.ts` / `r2e.ts` 原样复现该夹具（`makeHero(reg, 11111)` 未装门派内功、`fp = 80`、`enemyHp = 220`）：实测 `血煞燃脉` 最坏伤害估值低于 `90`，因此在 `enemyHp = 220` 时即使将 `hp` 提至 `24%` / `30%`（扣后 `16%` / `22% > 15%`），决策仍未命中 Stage 1 稳杀而落入 Stage 2 `soft_pause`；若删除 [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L421-L423) 的 `<= 0.15` 守卫，`L793` 仍会通过。
- **引擎真实性核验**：同一角色在 `enemyHp = 70` 时实测：`hp = 12%`（扣后 `4% <= 15%`）返回 `soft_pause` 拒放 `血煞燃脉`，`hp = 24%`（扣后 `16% > 15%`）返回 `{ kind: 'special', activeId: 'act_chisha_ranmai' }` 执行 Stage 1 斩杀（**引擎无 BUG**）。
- **建议微调（4 行）**：将 `L790` 改为 `enemyHp = 70`，并补一条对照正例（`hp = Math.floor(fullHp * 0.24)` 时断言选中 `act_chisha_ranmai`），双向锁定 `15%` 阈值。

---

## 四、一手执行证据与红线核验汇总

1. **官方门禁全量实跑（WSL `Ubuntu-24.04`）**：
   - `pnpm --filter @wuxia/content-schema test`：`6/6` 测试文件、`32/32` 用例通过（`EXIT_SCHEMA=0`）；
   - `pnpm --filter @wuxia/engine test`：`24/24` 测试文件、`174/174` 用例通过（`EXIT_ENGINE=0`）；
   - `pnpm content:balance-check`：`690` 场、`0` 拖平（`0.00%`）、`0` 异常（`Gate-M6A` `80` 场 `96.3%` 胜率、`sparInhales=17`、`avgArmedSparMinFp=86.0%`，`EXIT_BALANCE=0`）。
2. **对抗脚本独立实跑**：
   - `adversarial-probe-1.ts` / `2.ts` / `4.ts`：R1 全部失陷场景复验转绿，20 位 `master`/`boss` NPC 全矩阵压测 `globalDraws=0, anomaliesCount=0`；
   - `adversarial-probe-r2.ts` / `r2b.ts` / `r2d.ts` / `r2e.ts`：敌方 4 条非定身路径 + Path B `WXM1` 往返 + 1,664 组 AI 契约/确定性全扫（`violations=0`）+ 3 处 P2 单测夹具实测核验（`TSX_EXIT=0`）。
3. **冻结资产与白名单审计**：
   - `packages/content-schema/dist/anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（0 字节变动）；
   - `git diff main -- content/core/ content/packs/anping_demo/ apps/ vite.config.ts pnpm-lock.yaml` 输出为空（0 越权修改）；
   - 审查全程严格只读，未修改仓库任何产品源码、YAML 或测试文件。

---

## 五、正式签字

- **生产代码与平衡门禁**：`P0 = 0`，`P1 = 0`，`P2 = 0`；
- **单测夹具精度加固（非阻断）**：`P2 = 3`（`V111-ADV-R2-P2-01..03`，可于 Wave 3 加固或测试微调中顺带补齐，零生产风险、零包体影响）；
- **签字意见**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=3 非阻断单测精度加固项)`**。
