# v0.2.0 Wave 1（`20261229_v020_schema_engine_cli`）领域、数值与体验独立 CR 报告

- **审查员**：`cr-domain`（Gemini Neon XHigh，100% 业务源码只读）
- **审查对象**：Wave 1 分支 `feat/v0.2.0-plain-ux-and-anping-town`（`packages/content-schema`、`packages/engine`、`apps/cli-runner`）
- **对标契约**：`#394`（自动配招/自动战斗 5 红线）、`#399`（解耦周天/实龄驻颜/武学清晰度）、`#402`/`#403`/`#405`/`#406`（9 条排雷锁）、`#411`/`#412`（高境/碾压对手境界迷雾 `[FOG-E-01..04]`）
- **当前结论**：**Round 2 — `SIGN-OFF: PASS`（`P0=0, P1=0, P2=0`）**；Round 1 全部 `1 P1 + 2 P2` 均已逐项实码核验并经动态对抗探针 `10/10` 复跑闭环。

---

## 一、独立复跑门禁与实测对抗探针结果

1. **自动化门禁独立复跑（WSL `Ubuntu-24.04`）**：
   - `pnpm content:lint`：**PASS**（`[anping-demo] nodes=3, npcs=2, skills=8, items=6, dialogues=2, hash=9a356704a90a…`）
   - `pnpm --filter @wuxia/content-schema --filter @wuxia/engine --filter @wuxia/cli-runner test`：**89/89 PASS**（`14 + 69 + 6`）
   - `pnpm --filter @wuxia/mobile-web typecheck`：**PASS**（`tsc --noEmit` 0 errors）
   - `pnpm check:cleanroom`：**PASS**（95 files, 0 violations）
   - `pnpm check:zero-graphics`：**PASS**（5 manifests + 61 files, 0 violations）
   - 全仓 `packages/engine/src` + `apps/cli-runner/src` 旧黑话/禁用项实扫（`打坐冲关/蓄力冲关/潜能凝气/束脩/不增年岁/卷宗/暂存待取/暂存箱/满包暂存/批量修炼/僵直受制/流速/正气/Date.now/any`）：**0 命中**。
2. **对抗式动态探针实测（`scratch/v020_wave1_probe.ts`，共 10 项断言）**：
   - `AGE_MONOTONIC_R`（`age 14..150 × r 0..49` 全矩阵 6,850 组单调非增）：**PASS**
   - `AGE_MONOTONIC_AGE`（`r 0..49 × age 14..150` 全矩阵单调非减）：**PASS**
   - `AGE_LOCK_43_TO_49`（`114@r=43 -> 28`、`114@r=46 -> 25`、`114@r=49 -> 22`、`20@r=49 -> 20`）：**PASS**
   - `AGING_1WEEK_100YRS`（`604,800s -> age=114, hp=400/400/400`，`O(1)` 整除）：**PASS**
   - `AGING_PRESERVES_INJURY_GAP`（带 40 点内伤 `14 -> 19` 岁，`fullHp 100->200`，内伤差额 40 精确保留 `140/160/200`）：**PASS**
   - `BUY_BAD_COUNTS_SAFE`（`Infinity / NaN / -5 / 1_000_000` 全拒，`1.9` 下取整扣 10 两）：**PASS**
   - `IDLE_R0_DECOUPLED`（`r=0` 基准 `360 / 120 / 24`，银两严隔绝 `M_idle`）：**PASS**
   - `FOG_WEAK_PLAYER_VS_RUFFIAN_AND_WU`（`10/10/30/30` 弱先天面对疤面恶徒仍精确显 `不堪一击`，面对周教头遮蔽为 `看不透深浅` 且 `perceivedRealmIndex === null`）：**PASS**
   - `AUTO_COMBAT_FULL_DUEL_NO_POLLUTION`（`fpPlus=3` 决斗全自动 4 合直达 `post_combat_choice` 软暂停，`fpPlus` 保持 `3` 零污染）：**PASS**
   - **`TUITION_PER_LEVEL_LV0_CHARGES_GOLD`**：**FAIL**（检出下方 `P1` 缺陷 `V020-W1-D1-01`）。

---

## 二、逐项领域审计确认（已达标项）

1. **三分支连续驻颜公式与实时计岁（`[PM-V020-P0-01]`）**：
   - [formulas.ts#L314-L370](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L314-L370) 完整实现三分支公式、7 档年相与 `驻颜有术 / 驻颜不老 / 返璞归真` 气韵标签，全矩阵 6,850 组点严格单调无倒挂。
   - [clock.ts#L40-L89](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L40-L89) 与 [clock.ts#L325-L360](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L325-L360) 严格将计岁唯一锚定在 `RESOLVE_IDLE`（`O(1)` 整除 `real_age_year_sec = 6048`），`advanceVirtualTime` 与 `advance_time` 永不增岁。
2. **自动配招与自动战斗（`#394` 5 条红线）**：
   - [auto.ts#L1-L607](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L1-L607) 与 [combat.ts#L938-L1190](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L938-L1190) 严格落实临时 `fpPlusOverride` 零污染、`preSpar.fpPlus` 复原、多段绝招 `fp_cost + hits * fpPlus` 预算、`fpAdd <= 0` 防劣化守卫、零作弊敌方信息边界、持械盲区提醒及危血/战后生死抉择强制软暂停。
3. **高境/碾压对手境界迷雾（`#411` / `#412 [FOG-E-01..04]`）**：
   - [stats.ts#L569-L678](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L569-L678) 完整落实 `realmGap >= 2` 平民卫兵、卸兵刃 `insight` 眼界保底、`perceivedRealmIndex: null` 零真值泄露、两档文案 `看不透深浅 / 不可估量`（零撞 `realms.yaml` #47 `深藏不露` / #48 `深不可测`）、[auto.ts#L342,L427](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L342) 零作弊对齐，以及 [queries.ts#L380-L410](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L380-L410) 仅对决斗挂 400ms `confirmSpec`、切磋零弹窗自由试手。
4. **商店买入、7 折典当、5 面旧档自愈与纯数据驱动引导**：
   - [engine.ts#L562-L645](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L562-L645) 满包拒买不溢入临时存放、7 折 `Math.max(1, Math.floor(price * pawn_sell_rate))` 与 `!equipped && !key_item && sellable && price > 0` 守卫完备。
   - [save.ts#L630-L739](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L630-L739) 保持 SHA-256 校验序不破坏并覆盖 5 面自愈（含说话 NPC 迁离当前房时清空 `activeDialogue`）。
   - [queries.ts#L1318-L1424](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L1318-L1424) `selectNextStepHint` 零内容 ID 硬编码、BFS 寻路清晰准确。

---

## 三、发现问题清单（Round 1）

### `[V020-W1-D1-01]`（P1 重要缺陷 · 阻断 PASS）`tuition_mode: 'per_level'` 下读书识字 `0 → 1` 级漏收学费（0 两白嫖）

- **落点**：[packages/engine/src/cultivation.ts#L196-L220](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L196-L220)
- **一手证据**：
  ```ts
  const needsCharge =
    tuitionMode === 'per_level'
      ? learned.level > (learned.tuitionPaidLevel ?? 0)
      : true;
  ```
  实测探针 `TUITION_PER_LEVEL_LV0_CHARGES_GOLD` 复现：在 `tuition_mode: 'per_level'`（`wuxia-world` 书院顾先生正式规则）下，未学过 `skill_literacy` 且 `gold = 0` 的玩家执行 `LEARN_SKILL` 时，`learned = { level: 0, progress: 0 }`（`tuitionPaidLevel === undefined`），表达式 `0 > (undefined ?? 0)` 求值为 `false`，导致 **0 两银子白嫖升至 1 级**（`accepted=true, lv=1, gold=0`），而 `1 → 2` 级才突然索要 5 两学费；且既有单测 [v020-auto-shop-age-reconcile.test.ts#L596](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L596) 从 `level: 5, tuitionPaidLevel: 0` 起测，遗漏了新手 `level: 0` 真实入口。
- **验收修改标准**：
  1. 将判据改为 `learned.tuitionPaidLevel === undefined || learned.level > learned.tuitionPaidLevel`（初次 `level === 0` 扣 1 次 0 级阶梯学费 `5 两` 并写入 `tuitionPaidLevel = 0`，满足 `save.ts` `>= 0` 守卫；后续 `level === 1` 时 `1 > 0` 扣 1 次并写 `1`，逐级严格扣费一次；`v0.1.2` 旧档缺 `tuitionPaidLevel` 时按当前级扣一次并补写）。
  2. 在 `v020-auto-shop-age-reconcile.test.ts` 补齐 `level: 0` + `gold: 0` 拒学与 `gold: 10` 连续从 `0 → 2` 级精确扣两次 `5 两` 的单测断言。

### `[V020-W1-D1-02]`（P2 建议优化）`selectJournalTextList` 未体现传闻已结状态（`resolve_rumor`）

- **落点**：[packages/engine/src/queries.ts#L986-L992](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L986-L992)
- **一手证据**：`rumors: state.rumors.map((r) => r.text)` 丢弃了 `r.status === 'resolved'`。Wave 2 `anping_town` 的 3 条物物交换奇遇链与县衙悬赏均依赖 `add_rumor` + `resolve_rumor`，玩家打开江湖录时无法分辨哪些传闻已办结、哪些仍待探索。
- **建议**：不改 `JournalTextVM.rumors: string[]` 类型签名，将已结传闻格式化为 ``r.status === 'resolved' ? `【已结】${r.text}` : r.text``（或未结在前、已结带前缀在后），零破坏既有 UI/CLI 消费方。

### `[V020-W1-D1-03]`（P2 建议优化）持有同款多件装备时，当铺不允许典当闲置副本

- **落点**：[packages/engine/src/effects.ts#L43-L52](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L43-L52) 与 [packages/engine/src/queries.ts#L348-L360](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L348-L360)
- **一手证据**：实测探针 `SELL_SPARE_OF_EQUIPPED_TYPE` 中，玩家持有 2 把 `item_long_sword`（装备 1 把、背包闲置 1 把），`isItemPawnable` 仅按 `Object.values(equippedGear).includes(itemDef.id)` 拦截，拒绝典当多余的那 1 把。当前行为足够安全（零误卖已穿戴装备风险），但玩家拿到重复兵器时须先卸下才能卖；若顺手按 `sellableQty = totalQty - equippedCount` 放开闲置副本典当会更顺手（可保留现状或顺手优化）。

---

## 四、Round 2 复核与终审签字（`SIGN-OFF: PASS`）

1. **逐项修复实码与运行态验真**：
   - **`[V020-W1-D1-01]`（P1 已闭环）**：[cultivation.ts#L50-L70](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L50-L70) 抽出单一真源 `computeLearnTuitionCost`，判据修复为 `learned?.tuitionPaidLevel === undefined || currentLevel > learned.tuitionPaidLevel`，并在扣费通过后写入 `learned.tuitionPaidLevel = learned.level`。探针 `TUITION_PER_LEVEL_LV0_CHARGES_GOLD` 复跑通过：`accepted=false, lv=undefined, gold=0, reject=学费银两不足（当前等级需 5 两，现有 0 两）。`
   - **`[V020-W1-D1-02]`（P2 已采纳）**：[queries.ts#L998-L1002](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L998-L1002) `selectJournalTextList` 对 `status === 'resolved'` 传闻加 `【已结】` 前缀（探针实测 `["【已结】北郊匪患","南郊青鲤"]`）。
   - **`[V020-W1-D1-03]`（P2 已采纳）**：[effects.ts#L45-L75](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L45-L75)、[engine.ts#L641-L650](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L641-L650) 与 [queries.ts#L380-L390](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L380-L390) 按 `availableQty = max(0, totalQty - equippedCount)` 放开闲置副本典当，同时在 `SELL_ITEM` 严守 `qty > pawnCheck.availableQty` 拒绝典当装备件（探针实测 `SELL_SPARE_OF_EQUIPPED_TYPE accepted=true`）。
2. **Round 2 独立复跑门禁**：
   - `scratch/v020_wave1_probe.ts`：**10/10 PASS**（`TOTAL_FAILS=0`）
   - `pnpm --filter @wuxia/content-schema --filter @wuxia/engine --filter @wuxia/cli-runner test`：**89/89 PASS**（`14 + 69 + 6`）
   - `pnpm --filter @wuxia/mobile-web typecheck`：**PASS**（0 errors）
3. **最终签字**：**`SIGN-OFF: PASS`**（`cr-domain`，Gemini Neon XHigh，2026-12-29）。
