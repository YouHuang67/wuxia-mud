# v1.0.3 Wave 1 独立工程交叉审查报告（全引擎术语去黑话 / 安全打坐防烧潜能 / 增量 VM 字段 / 探索提示断档补齐）

- **审查员**：`cr-engineering-v2`（`Gemini Carbon (High)`）
- **审查轮次**：Wave 1 Round 1
- **关联 `/ws` 任务**：`20261230_v103_engine_human_clarity`（`rev=3`，`engine-v103-dev -> cr-domain-v2,cr-engineering-v2`）
- **审查分支与基线**：`feat/v1.0.3-human-friendly-ux`（基于 `main` `180adc6` / `v1.0.2`）
- **审查结论**：**`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 2`）**

---

## 1. 一手独立核验清单与门禁结果

本轮审查全部由审查员在 WSL（`Ubuntu-24.04`）与源码工作树中独立重跑并逐行核对一手产物：

1. **范围边界、冻结契约与 `/ws` 卫生**：
   - `git status -sb` 变更严格收敛于 Wave 1 授权 `scope`（`packages/engine/src/**` 14 个文件、`packages/engine/tests/**` 3 个既有测试同步更新 + 1 个新增专项单测 `v103-human-clarity-and-safety.test.ts`、以及 `docs/reviews/v1.0.3/` 审查报告与 `workspace/` 状态文件）。
   - 冻结与跨层零改动：`content/**`（含 `content/core/*`、`content/packs/anping_demo/*`、`anping-demo.bundle.json` `sha256=9a356704a90a3ed8988cb0eeeb31a0579fde4d2521ef63366c52f83e7340320b`、`wuxia-world.bundle.json` `hash=30af1b7aafee…`）、`apps/mobile-web/**`、`apps/cli-runner/**`、`package.json`、`pnpm-lock.yaml` 均为 **`0 diff`**。
   - `workspace/tasks/done/` 下 `38/38` 个已封板（`0444`）历史任务零触碰；`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`。
   - 字节级卫生：全部新增与修改文件 **`0 UTF-8 BOM`、`0 CRLF`、`0 新增 Emoji`、`0 TypeScript any`**。
2. **独立 WSL 全量门禁实测结果**：
   - `pnpm -r typecheck`（4/4 包：`content-schema`、`engine`、`mobile-web`、`cli-runner`）：**PASS**（exit `0`）。
   - `pnpm lint`（全仓 `eslint .`）：**PASS**（exit `0`）。
   - 单元测试：
     - `@wuxia/content-schema`：**`5/5` files，`30/30` tests PASS**；
     - `@wuxia/engine`：**`15/15` files，`112/112` tests PASS**（含新增 `v103-human-clarity-and-safety.test.ts` `6/6`）；
     - `@wuxia/cli-runner`：**`3/3` files，`7/7` tests PASS**；
     - `@wuxia/mobile-web`：**`11/12` files，`67/68` tests PASS**（唯一预期差异为 `#598` 明确裁决严守 Wave 1 `0 diff apps/mobile-web/**` 而留交 Wave 2 W2-3 同步更新的 `v011-clarity-and-rest.test.tsx:140` 旧静默 `潜能修内` 文案断言）。
   - `pnpm content:balance-check`：**PASS**（`[BALANCE-GATE-OK]`，`bouts=514, draws=0 (0.00%), anomalies=0`）。
   - `pnpm check:cleanroom`（`143` 文件 `0` 违规）& `pnpm check:zero-graphics`（`5` 清单 + `94` 文件 `0` 违规）：**PASS**。
   - 下游 PWA 鲜包构建与离线包体预算核验（`--filter @wuxia/mobile-web build:pwa` + `check:pwa-artifacts -- --pwa`）：**PASS**（`[PWA-ARTIFACTS-OK]`，`code_gzip9 = 180,194 B < 184,320 B`［`index-DRAI5eqa.css = 4,025 B` + `index-KgKKFOlc.js = 176,169 B`，距硬上限余量 `4,126 B`］；`world_gzip9 = 104,735 B <= 262,144 B`；`sw_sri = 6/6 sha256 verified`；`zod_leaks = 0`）。

---

## 2. 核心架构、确定性与边界安全专项审计

### 2.1 全引擎黑话清剿、`SaveEnvelope v1` 与 CLI 向后兼容（`W1-1`）
- 引擎源码（除 `hash.ts` 外全部 `.ts`）已清零 `有效轻功`、`有效内功`、`门派内功`、`轻功飞渡锚点`、`杂持`、`无性`、`江湖密令`、`状态比例`、`内伤上限`、`退化为`、`无法出招`，并由 `v103-human-clarity-and-safety.test.ts` 固化为源码级防复发断言。
- `queries.ts:evaluateFlyToAnchorEligibility` 准确拆分为 `maxfp < anchor.fp_cost`（指引先学内功心法并打坐提上限）与 `fp < anchor.fp_cost`（指引打坐回气或休息）两级独立判定；`parser.ts` 在新增 `速行` / `轻功速行` 的同时完整保留了 `fly` / `飞渡` / `轻功飞渡` / `舆图` 旧指令别名，确保 CLI 黄金回放与老玩家输入习惯 `100%` 兼容。
- `save.ts` 将 `deserializeSaveEnvelope` 与 `decodeSaveCode` 的全部 `message` 改写为面向普通玩家的「存档码」白话提示，同时 **零改动保留全部 `DeserializeSaveError['code']` 枚举值、`SaveEnvelope v1` 序列化结构与 `WXM1` CRC32/SHA-256 校验逻辑**。

### 2.2 条件解释器、铸剑试炼指引与战斗状态文案（`W1-2`）
- `conditions.ts` 补齐 `STAT_RATIO_LABELS`（完整覆盖 `StatRatioKey` 全部 6 个枚举键，由 TypeScript `Record<StatRatioKey, string>` 静态穷尽保证），并对 `any` 组合下的纯 `{ type: 'teacher', op: '==', value }` 子句做线性无递归合并（`需拜【周教头】或【顾先生】为师`），无递归死循环或空数组越界风险。
- `forge.ts:formatForgeConditionUnmetReason` 与 Pack 3 `npc_p3_jianlu_feng_bailian` 的 `{ type: 'flag', key: 'flag_p3_jianlu_trial_done', value: true }` 及谷口 `npc_p3_jianlu_shen_qingshuang` 试剑切磋流程一手核对 `100%` 吻合。
- `combat.ts`、`effects.ts`、`cultivation.ts` 将反直觉的 `内伤上限 -X / +X` 统一修正为 `血上限 -X（内伤）` 与 `内伤好转（血上限 +X）`，定身态普通攻击按钮 `attackAction.label` 改为 `跳过本合`，语义直白且不触碰任何伤害/命中/状态结算公式。

### 2.3 安全打坐防呆、增量可选 VM 字段与 `selectNextStepHint` 断档闭合（`W1-3`）
- **打坐防烧潜能安全门**：`queries.ts:selectRestMenuPreview` 移除了在非安全区或带内伤时将 `recommendedMode` 静默切为 `'condense'` 的分支，统一返回 `recommendedMode: 'breakthrough'`、`enabled: false` 与明确对应的三分支 `disabledReason`（非安全区且内伤 / 仅内伤 / 仅非安全区），从根源阻断一键 `until_stop` 烧光潜能的事故；底层 `step(state, { type: 'MEDITATE_FP', mode: 'condense' })` 显式调用保持原样兼容。
- **增量 VM 字段类型与性能核验**：
  - `protocol-types.ts` 新增字段（`CombatTextDeckVM.specials[i].{fpCost?, selfStunRounds?}`、`CharacterTextSheetVM.{realmScore?, nextRealmMinScore?, derived.{hit?, eva?}}`、`InventoryTextVM.items[i].{equipStatsBrief?, effectBrief?}` 及 `selectInventoryTextList(..., liveOverrides?)`）全部为可选参数/可选属性，无破坏性签名变更。
  - `findSkillTeacherLocation` 在每次 `selectInventoryTextList` 调用中最多线性扫描一次节点列表并在命中首个存活可见师父（`wuxia-world` 中前序节点 `安平书院·顾先生`）时立即短路返回，时间复杂度 `O(V + N_npcs)`（实测 `< 0.05 ms`），无额外对象克隆；在无识字师父的测试 mock 中返回 `null` 并自动省略后缀。
  - `formatShopItemEffectBrief` / `formatItemEquipStatsBrief` / `formatConsumableEffectBrief` 移除了 `.slice(0, 2)` 截断，完整输出多属性装备与复合消耗品（含 `heal_pct`、`add_stat`、`clear_combat_status` 解毒/解负面）简述。
- **`selectNextStepHint` 引导优先级闭合**：在永久未解传闻（如 `rumor_anping_well`）之前依次闭合了「悬赏已完成回发榜人领赏」「已学基本功但未学非基本 `force` 内功心法（优先检索当前房间师父如安平武馆周教头《归元吐纳功》）」「已学内功心法但未在武学页装配」「散人根基已成（`effExp >= 800 || maxMartialLv >= 20`）出镇寻访各大门派」四段新手关键卡点；在武馆满级、内功满上限且入派无传闻的终态下干净返回 `null`（`v102-live-idle-hint-exp.test.ts` 已覆盖回归验证）。

---

## 3. 问题分级清单（`P0 = 0, P1 = 0, P2 = 2`）

### `[V103-W1-E2-01]`（`P2` · Wave 2 包体预算交接护栏）Wave 1 合入后当前鲜包 `code_gzip9 = 180,194 B`，Wave 2 须严行“删旧换新”控包
- **责任范围**：Wave 2 前端实现者（`apps/mobile-web/src/**`）
- **一手依据**：Wave 1 引擎文案与增量 VM 合入后实测 `build:pwa` + `check:pwa-artifacts -- --pwa`，`code_gzip9 = 180,194 B`（较 `v1.0.2` 基线 `178,294 B` 增长 `+1,900 B`，距 `184,320 B` 硬门禁尚有 **`4,126 B`** 余量）。
- **Wave 2 验收护栏**：
  1. 彻底物理删除死代码与冗余 JSX（5 处 `potBadge / potDeltaBadge` 重复绿字节点及无用 `lastIdlePotDelta` UI 传参、`ContextQuickTextRow.tsx:649-656` 已废弃的 `'condense'` 潜能修内分支、无门派功时的 5 行基本功槽位卡、武功卡重复的 `有效 N` 与 `singleRealmName` 标签），严禁仅做条件隐藏留存死分支；
  2. 新增交互一律复用既有 `TwoStepConfirmPrompt`、`SegmentedControl` 与 `formatCompactNumber`，将 Wave 2 完工后的最终 `code_gzip9` 严格控制在 **`<= 182,500 B`**（距 `184,320 B` 硬上限保留 `>= 1,820 B` 安全缓冲）。

### `[V103-W1-E2-02]`（`P2` · Wave 2 单测与 `viewport-smoke` 同步清单）Wave 2 须同步收口 `#598` 留交的 `v011-clarity-and-rest.test.tsx:140` 等前端测试契约
- **责任范围**：Wave 2 前端实现者（`apps/mobile-web/tests/**`）
- **一手依据**：按 `#598` 裁决，Wave 1 严守 `0 diff apps/mobile-web/**`，当前 `apps/mobile-web/tests/v011-clarity-and-rest.test.tsx:140` 仍断言旧版内伤态自动切换 `潜能修内` 文案。
- **Wave 2 验收护栏**：
  1. 在 Wave 2 W2-3 重构休整抽屉时，同步将 `v011-clarity-and-rest.test.tsx:140` 更新为断言 `打坐修内` 禁用态及疗伤指引，并同步更新受 W2 文案重构影响的 `cr-round1-regressions.test.tsx:632-633`、`v012-ux-idle-help.test.tsx:405`、`v102-first-principles-ux.test.tsx:187`、`v020-plain-ux-auto-shop.test.tsx:189`，确保 `pnpm -r test` 4/4 包 `100%` 全绿；
  2. 保持 `apps/mobile-web/tests/viewport-smoke.mjs` 依赖的 `quick-auto-recover-btn`、`quick-rest-inn-btn`、`npc-learn-granularity-toggle`（`学满 | 升1级`）、舞台 `环顾`（`:725`）与 NPC 抽屉 `决斗`（`:879`）契约兼容，`360x780@2x` `test:viewport` 一次全绿。

---

## 4. 签字结论

- **Wave 1 Round 1 工程审查结论（`cr-engineering-v2`，`rev=3`）**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 2` 项 Wave 2 前端交接护栏，不阻塞 Wave 1 过审并进入 Wave 2）。

---

## 5. Wave 1 Round 2 增量工程复核记录（`cr-engineering-v2`，`rev=5`）

- **复核审查员**：`cr-engineering-v2`（`Gemini Carbon (High)`）
- **复核对象**：`/ws` 任务 `20261230_v103_engine_human_clarity`（`rev=5`，增量修复 `[V103-W1-D1-01]`、`[V103-W1-D1-02]`、`[V103-W1-D1-03]` 及 2 项领域 `P2` + 第 7 组回归单测）
- **Round 2 工程复核结论**：**`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 2`［维持既有 Wave 2 前端交接护栏 `[V103-W1-E2-01]` / `[V103-W1-E2-02]`］）**

### 5.1 Round 2 增量代码与一手独立门禁核验
1. **增量逻辑与类型/边界安全**：
   - `packages/engine/src/bounty.ts:205`：邪道暗榜禁用原因改为诚实门槛说明 `仅限身入邪途者承接`，无任何逻辑或类型副作用。
   - `packages/engine/src/cultivation.ts:1214` & `packages/engine/src/queries.ts:1578`：`hasActiveSectForce && p.maxfp === 0` 且有内伤时彻底清零残留幽灵文案 `潜能修内`，与 `cultivation-clock-replay.test.ts:229-259` 单一真源对齐。
   - `packages/engine/src/queries.ts:375-424`：`formatConsumableEffectBrief` 补齐 `eff.key === 'maxfp'` -> `内力上限+${addMaxFp}`（覆盖【九转培元丹】），移除已废弃的 `food / water` 死分支，并将百分比/定额疗伤统一为 `疗内外伤X%` / `疗内伤X%`；代码更精炼，鲜包体积再降 `3 B`。
   - `packages/engine/src/queries.ts:2227-2231`：散人出镇提示通过 `reg.getRegionForNode(reg.balance.character.starter_node_id)?.region_id` 与当前所在区域动态比对决定是否拼接 `出镇`，零硬编码区域 ID，空值安全。
2. **Round 2 独立 WSL 全量门禁实测**：
   - 作用域与字节卫生：23 个变更/未跟踪文件严格位于 `packages/engine/{src,tests}/**`、`docs/reviews/v1.0.3/` 与 `workspace/`；`content/**`、`apps/mobile-web/**`、`apps/cli-runner/**`、`package.json`、`pnpm-lock.yaml` 均为 **`0 diff`**；全量 **`0 UTF-8 BOM / 0 CRLF / 0 新增 Emoji / 0 TS any`**；`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`。
   - `pnpm -r typecheck`（4/4 包）& `pnpm lint`：**PASS**（exit `0`）。
   - `@wuxia/content-schema test`：**`5/5` files，`30/30` PASS**；`@wuxia/engine test`：**`15/15` files，`113/113` PASS**（含 `v103-human-clarity-and-safety.test.ts` `7/7`）；`@wuxia/cli-runner test`：**`3/3` files，`7/7` PASS**；`@wuxia/mobile-web test`：**`11/12` files，`67/68` PASS**（唯一差异仍为 `#598` 留交 Wave 2 W2-3 的 `v011-clarity-and-rest.test.tsx:140`）。
   - `pnpm content:balance-check`：**PASS**（`[BALANCE-GATE-OK]`，`bouts=514, draws=0, anomalies=0`）。
   - `pnpm check:cleanroom`（143 files `0` 违规）& `pnpm check:zero-graphics`（5 manifests + 94 files `0` 违规）：**PASS**。
   - `build:pwa` + `check:pwa-artifacts -- --pwa`：**PASS**（`[PWA-ARTIFACTS-OK]`，**`code_gzip9 = 180,191 B < 184,320 B`**［`index-2n_DEENZ.js = 176,166 B` + `index-DRAI5eqa.css = 4,025 B`，余量 `4,129 B`］，`world_gzip9 = 104,735 B`，`sw_sri = 6/6`，`zod_leaks = 0`）。
