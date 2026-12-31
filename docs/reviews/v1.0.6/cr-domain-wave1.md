# v1.0.6 Wave 1 独立领域 / 武侠白话简洁度 / 零黑话审查报告（cr-domain-v2）

- **审查对象**：`v1.0.6` Wave 1（`/ws` 任务 `20261231_v106_engine_special_guidance_and_progress_wording`，分支 `feat/v1.0.6-entry-slots-and-special-ux`；依据 `#709`、`#710`、`#713` 与 `docs/reviews/v1.0.6/requirements-spec.md`）
- **审查结论**：**`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 1` 非阻断微注）
- **审查范围**：独立对照 2 张用户真机反馈截图，逐行审阅 `packages/engine/src/{combat,queries}.ts` 与 `packages/engine/tests/{v104,v106}*.ts` 全部变更，并独立执行引擎全量单测、禁词扫描与洁净/构建产物门禁。

---

## 一、范围、卫生与独立门禁核验

1. **改动边界核验（`git status --porcelain` / `git diff --stat`）**：
   - 严格仅改动 `packages/engine/src/{combat,queries}.ts`（2 份源码）、`packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts`（同步断言）与新增 `packages/engine/tests/v106-special-guidance-and-progress-wording.test.ts`。
   - `formulas.ts`、`clock.ts`、`bounty.ts`、`stats.ts`、`save.ts`、`content/**`、`apps/mobile-web/**`、`package.json`、`pnpm-lock.yaml` 均为 **0 改动**；原版 `floor(lv^3/10)`、514 场平衡与 `SaveEnvelope v1` 零漂移。
2. **文件卫生与禁词清零**：
   - 全部 4 份引擎变更/新增文件满足：`0 BOM`、`0 CRLF`（统一 LF）、`0 Emoji`、`0 TS any`。
   - 全量扫描 `packages/engine/src/*.ts` 禁词（`内力需`、`内需`、`熟练：`）：**0 命中**。
   - 全量审计 `queries.ts` 中包体收敛重构（`fmtRes`、`expNeed`/`goldNeed`、三元表达式收紧）的中文文案 diff：既有文案 100% 语义等价无回退。
3. **独立实跑门禁结果（WSL `Ubuntu-24.04`，exit 0）**：
   - `wsl-pnpm.sh --filter @wuxia/engine test`：`18 passed (18)`、`128 passed (128)`（含 `v106-special-guidance-and-progress-wording.test.ts` 4/4 全绿）。
   - `wsl-pnpm.sh check:cleanroom`：`[CLEANROOM-OK] Scanned 149 file(s) under [packages, apps, content], 0 violations.`
   - `wsl-pnpm.sh check:zero-graphics`：`[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 94 source/content file(s), 0 violations.`
   - `wsl-pnpm.sh check:pwa-artifacts -- --pwa`：`[PWA-ARTIFACTS-OK] code_gzip9=183315 B (<= 183350 B < 184320 B; index-DN4aAfED.js=179108B, index-TM4VIKcV.css=4207B); world_gzip9=104735 B; sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.`

---

## 二、`R1` 绝招内力引导与 `R3` 武功进度白话化核查

1. **源头消灭「内需」黑话（`queries.ts:selectCombatTextDeck`）**：
   - 将 `内力需${move.fp_cost}` 升级为 `内力${state.player.fp}/${move.fp_cost}`（如 `内力0/20`、`内力12/20`），直接把“当前内力与所需内力”一眼亮清，保留 `已缴械 > 定身中 > 需N级 > 冷却N合 > 内力fp/fpCost` 严格优先级。
2. **7 情境拒招一步白话引导（`combat.ts:resolveCombatSpecialInPlace`）**：
   - 5 类拒招（定身、缺级、缴械、冷却、缺内 3 态）全部升级为直白行动指引，且严格零状态变更、零 PRNG 消耗，CLI 与 Web 共享单真源；
   - 缺内 3 态精准区分 `maxfp < fpCost`（未装内功心法 vs 已装内功心法）与 `maxfp >= fpCost`（当前内力已耗），对应用户截图 2（`0/0` 施放 `流云疾刺`）一点击即懂下一步该去装内功、打坐修内。
3. **极简不打扰的战外内力引导（`queries.ts:selectNextStepHint`）**：
   - 严守用户“简洁不能复杂”原则，仅在已学会带耗内绝招且已达解锁等级、但 `maxfp < minSpecialFpCost` 时，自然复用既有内功提示通道叠加前缀 `绝招需内力，`，完整覆盖同屋师父学内功、异地找师父学内功、无师父兜底、已学未装、安全区/非安全区打坐及 `fullFp` 不足需升内功全部边界，且绝不抢占气血/悬赏/潜能学武等更高优先级提示。
4. **结算「武功进度（免耗潜能）」白话化（`combat.ts:computeCombatGrowthSettlement`）**：
   - 对应用户截图 1，全 5 个非 `none` 档位（`effort`、`glancing`、`penetrated`、`spar_win`、`duel_win`）统一为 ` · 武功进度（免耗潜能）：${shownTokens.join('、')}${overflowText}`，一眼看明与武学进度条等价且免耗潜能，并与 `（突破 N 级！）`、`（已触上限）` 零双括号冲突。

---

## 三、问题清单与签收结论

- **P0（阻断）**：0 项
- **P1（需修复后签收）**：0 项
- **P2（非阻断微注）**：1 项
  - **`[V106-W1-D2-01]`（`combat.ts:2612`）**：未学会任何内功心法时拒招文案为「战后在「武学」装配内功心法，再去「休整 → 打坐修内」修出内力即可施放」，严格对齐 `requirements-spec.md` §4.1.2 且战后 `selectNextStepHint` 会立即提示找周教头学「归元吐纳功」，二者衔接顺畅，无需改动。
- **签收结论**：**`SIGN-OFF: PASS`**（准予封存 Wave 1 并推进 Wave 2 前端 `R1~R6` 实现与瘦身）。
