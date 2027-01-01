# v1.1.1 Wave 1 Round 2 工程架构、战斗状态机与包体红线对抗复审报告（Engineering & Risk CR R2）

- **复审角色**：`v111-cr-eng`（独立工程架构 / 复杂战斗状态机 / 自动战斗与包体红线对抗审查员，严格只读产品源码）
- **复审对象**：Wave 1 Round 2 返修交付（`#953`，分支 `feat/v1.1.1-skills-ui-combat-ai`，`/ws` 任务 `20270101_v111_wave1_engine_content_ai`）
- **对照基线**：修正版冻结规格书 `v111-design-spec.md`（v1.1 `§2 裁决 3.3` / `#950`）、总控台账 `v111-control-ledger.md`、R1 工程 CR 报告 `cr-eng-wave1-r1.md`（`#946`）与 R1 对抗 CR 报告 `cr-adversarial-wave1-r1.md`（`#947`）
- **最终签字结论**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=1 观察项)`**

---

## 1. 复审结论摘要

经逐行核验 R2 全部改动文件、边界状态机路径推演以及 WSL 全量一手门禁实跑，Wave 1 Round 2 返修已**完全闭环** R1 暴露的全部 **`3×P1 + 4×P2`**（`V111-ADV-P1-01..03`、`V111-W1-ENG-P2-01..02`、`V111-ADV-P2-01..02`），仅留 `V111-W1-ENG-P2-03` 一项非阻断观察项；未引入任何新竞态、PRNG 漂移、越权修改或隐藏字段读取，`code_gzip9 = 183,827 B <= 183,950 B`（距 `184,320 B` 硬红线余 `+493 B`），满足 Wave 1 封存与解锁 Wave 2 条件。

---

## 2. R1 缺陷与观察项逐条闭环核验表

| 编号 | 来源 | 级别 | R2 落点（精确文件与行号） | 核验结论 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `V111-ADV-P1-01` | `#947` | P1 | `packages/engine/src/combat.ts:L1451,1836,1900,1912-1940` | 已移除 `finishPlayerTurnInPlace` 的 `wasStunSkip` 及过早递减；改为在敌方 4 条非定身跳过执行路径的定身判定之后、`frameSnapshot` 构建之前执行 `if (!isP) tickStunImmunity(c, true)`，彻底消除 R3 幽灵 `自身回稳(1合)` 与提前耗尽问题，且保留敌定身跳过维持免疫（Path B） | **CLOSED** |
| `V111-ADV-P1-02` / `V111-W1-ENG-P2-02` | `#947` / `#946` | P1 / P2 | `packages/engine/src/auto.ts:L354,369-372,407-408,431,458,495,525-530,557-568,583-586,608-626` | 新增 `evalFpFor(fpBefore, hits)` 与 `baseNormalDmgEval` 统一 Stage 1/3/4 与 Stage 5 同口径基准；`readyMoves` 携带招式所属 `SkillDef` 并向 `estimateDamage` 传入 `skill.combat_modifiers`（Stage 5 传入 `chosenSkill?.combat_modifiers ?? atkMods`）；补 `wastedUtility` 守卫与自定身惩罚修正 | **CLOSED** |
| `V111-ADV-P1-03` / `V111-W1-ENG-P2-01` | `#947` / `#946` | P1 / P2 | `packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts:L174-346,402-474,540-624,731-794` | 补齐真实 E2E 自定身、R3 零幽灵标签、`!playerFirst` 先手定身、Path B 敌定身跳过保免疫、4 条耗合路径 + 免合保免疫、真实 `明心禅师` Boss AI `imm=0/1`、4 象限 `upsertCombatStatus` 硬断言 `expect(hit).toBe(true)`、互毒自伤零僵尸、主被动吸血双顶 `maxhp < fullHp` 及全套 `auto.ts` 回归 | **CLOSED** |
| `V111-ADV-P2-01` | `#947` | P2 | `packages/content-schema/tests/v111-schema-patches-and-guards.test.ts:L118-124,168-204` | 新增内存编译态 `anping-demo` 不含 `ui_guide` 键断言与独立非法 `extra_skill_patches.yaml` 拦截断言 | **CLOSED** |
| `V111-ADV-P2-02` | `#947` | P2 | `packages/engine/src/auto.ts:L421`、`scripts/check-balance.mjs:L372,421-422,1141,1236,1247` | Stage 1 决斗自伤招式增加 `Math.min(hpAfter/maxHp, hpAfter/fullHp) <= 0.15` 安全余量；`check-balance.mjs` 新增 `freeInRound >= 5` 异常检查、`Gate-M6A` 扩至 8 流派（含纯空手 `玄真观·两仪柔拳`）80 场与单场景 `>= 70%` / 综合 `>= 75%` 胜率底线 | **CLOSED** |
| `V111-W1-ENG-P2-03` | `#946` | P2 | `packages/engine/src/combat.ts` 状态上限文案与内部结构细节 | 极低影响非阻断项，已在总控台账登记为 `OBSERVED (NON-BLOCKING P2)`，零运行时/一致性风险 | **OBSERVED** |

---

## 3. 复杂状态机与智能自动战斗专项对抗审查

### 3.1 定身与 1 合回稳免疫状态机（`packages/engine/src/combat.ts`）

对 `playerStunImmunityRounds` 与 `enemyStunImmunityRounds` 全路径穷举推演如下：

1. **敌方全部 4 条非定身跳过路径严格对齐**：
   - 路径 1（敌普攻，`L1995 -> L1451`）：`executeSingleStrike` 在 `afterStrike`（无）之后、`buildFrameSnapshot`（`L1458`）之前执行 `if (!isP) tickStunImmunity(c, true)`。
   - 路径 2（敌单段绝招，`L1878 -> L1451`）：`executeSingleStrike` 先在 `L1450` 执行 `afterStrike(landedDirectHit)`（内部调用 `applyMoveStatusesAndStuns` 读取并拦截定身、写入 `你气机回稳，暂免定身`），再于 `L1451` 清零免疫，随后于 `L1458` 构建帧快照。
   - 路径 3（敌 `totalHits === 0` 免伤架势招，`L1835 -> L1836 -> L1858`）：先 `applyPost(true, true)`，紧接 `L1836` 清零免疫，再调用 `emitPostureTurn` 生成帧快照。
   - 路径 4（敌 `totalHits >= 2` 多段绝招，`L1899 -> L1900 -> L1909`）：多段循环（含首段击杀提前中止）后先 `applyPost(landed > 0)`，紧接 `L1900` 清零免疫，再调用 `emitMultiHitActiveSummary` 生成帧快照。
2. **敌方定身跳过路径（Path B，`handleEnemyTurnInPlace:L1952-1966`）**：提前返回，不触碰 `playerStunImmunityRounds`，避免敌方因自身定身跳过时白白消掉玩家刚获得的回稳免疫。
3. **`!playerFirst` 敌先手定身（`startCombatInPlace:L2297-2302`）**：开局 Turn 0 敌定身玩家 -> R1 玩家定身跳过并获得 `playerStunImmunityRounds = 1`（跳过块展示 `自身回稳(1合)`）-> R1 敌出手若再定身被拦截，随即 `L1451/1836/1900` 清零，敌出手块快照与 R2 起无幽灵标签 -> R2 玩家获得完整 1 合正常行动 -> R2 敌方可再次合法定身。既保证至少 1 合非定身行动（0 永控），又保证 0 幽灵 UI 标签。
4. **免合架势与耗合动作隔离**：`enemyStunImmunityRounds` 仅在 `finishPlayerTurnInPlace` 中递减，玩家 `consumes_turn: false` 免合招式不触发提前递减；自定身不置 `*StunFromTarget`，跳过后不授予回稳免疫。
5. **PRNG 确定性验证**：`git diff main -- packages/engine/src/combat.ts` 中全部随机点（状态概率、命中/闪避/招架权重、AI 决策、掉落、先手、逃跑）调用顺序与次数与 `main` 完全一致；`auto.ts` 消耗 0 次 PRNG。

### 3.2 6 阶段智能自动战斗（`packages/engine/src/auto.ts`）

1. **Stage 1 / 3 / 4 与 Stage 5 同口径闭环验证**：
   - `evalFpFor(fpBefore, hits)`（`L369-370`）要求 `maxAllowedFpPlus >= 1 && fpBefore >= hits && calcFpAdd(1, fpBefore - hits) > 0`，与 Stage 5 `L625` 校验条件完全一致；
   - 当 `normalCanFinish` 或 `chosenMoveLethal` 为 `true` 时，Stage 5 `L610` 将 `effectiveReserve` 置 `0`，`maxSafeFpPlus = min(maxAllowedFpPlus, floor(fpAfter / hits)) >= 1`，确保 `cand = 1` 必在候选集合内且在命中斩杀线时立即选中并跳出，无评估态与执行态割裂。
2. **跨槽位修正隔离**：`estimateDamage`（`L372`）接收招式所属 `skill.combat_modifiers`，Stage 1（`L431`）、Stage 4（`L530`）与 Stage 5（`L608, L622, L626`）全部透传，修复空手/兵器双修下跨槽位属性污染。
3. **`wastedUtility` 守卫校准（`L557-568`）**：
   - 当敌已免疫定身（`!grantsControl`）或 `enemyFp === 0`（`!usefulDrain`）且无新状态收益（`!stMask`）与有效吸血（`!usefulLs`）时，过滤低倍率工具招（`hits * damage_multiplier < 1.5`，如 `化气卸锋 1.25`、`圆转牵丝 1.15`、`柔剑缠锋 1.22`），同时不误杀高倍率爆发招（`定岳双推 2.10`、`破军震岳 1.65`）。
4. **Stage 1 决斗自伤安全余量（`L421`）与零作弊不变性**：在决斗中对 `self_hp_cost_pct > 0` 招式增加 `<= 15%` 余血下限，防止高自损招被闪避/招架反杀；测试已验证篡改隐藏敌方 `pdef/eva/atk/hit/fp_plus` 输出决策完全恒等。

---

## 4. 一手实跑门禁与红线核验汇总

全部命令均由本审查员在 WSL（`Ubuntu-24.04`）与 Windows 宿主独立执行：

| 门禁项 | 实跑命令 | 一手实测结果 | 判定 |
| --- | --- | --- | --- |
| 文件白名单与冻结区 | `git diff main --stat` + 禁改路径 diff + SHA-256 | 30 个受控文件变更；`anping-demo.bundle.json` / `apps/mobile-web/` / `content/core/` / `content/packs/anping_demo/` / `pnpm-lock.yaml` / `vite.config.ts` / `package.json` 严格 **0 diff**；`anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` | **PASS** |
| PWA / Cap 产物体积与 SRI | `./scripts/wsl-pnpm.sh check:pwa-artifacts -- --all` | **`code_gzip9 = 183,827 B <= 183,950 B`**（`< 184,320 B` 硬红线，余 **`+493 B`**；JS `179,641 B` + CSS `4,186 B`）；`world_gzip9 = 109,605 B <= 262,144 B`；`sw_sri = 6/6`；`zod_leaks = 0`；Cap `world_gzip9 = 105,761 B` | **PASS** |
| 690 场自动化平衡门禁 | `./scripts/wsl-pnpm.sh content:balance-check` | `[BALANCE-GATE-OK]`：`690` 场、`0` 拖平、`0` 异常；`Gate-M6A`（8 流派含纯空手，80 场）：综合胜率 **`96.3%`**、`sparInhales = 17`、`avgArmedSparMinFp = 86.0%`、`duelSoftPauses = 0`（`spar·balanced 91%` / `spar·classic_free 100%` / `duel·balanced 100%` / `duel·classic_free 100%`） | **PASS** |
| 内容与类型 / 代码检查 | `content:lint`、`-r typecheck`、`lint`、`-r --if-present lint` | 全部退出码 `0`（4/4 workspace 包 0 错 0 警；`anping-demo` `9a356704a90a…`、`wuxia-world` `ead4b3cd3ce5…`） | **PASS** |
| 洁净室与零图形门禁 | `check:cleanroom`、`check:zero-graphics` | 洁净室扫描 `162` 文件 `0` 违规；零图形审计 `5` 清单 + `96` 源码/内容文件 `0` 违规 | **PASS** |
| 后端与 CLI 单元测试 | `--filter @wuxia/{content-schema,engine,cli-runner} test` | `@wuxia/content-schema` `6/6 (32/32)`、`@wuxia/engine` `24/24 (174/174)`、`@wuxia/cli-runner` `3/3 (7/7)` 全部 PASS | **PASS** |
| 前端回归抽测（Wave 2 交接核实） | `--filter @wuxia/mobile-web test` | `18/19` 文件 `102/103` 用例 PASS；唯一失败为 Spec `§5.5.1` 既定 Wave 2 交接断言 `v105-flat-specials-and-combat-help.test.tsx:L318`（旧断言期望 `skill_guiyuan_force` 无绝招，Wave 1 已依规增补 `归元固气`），0 意外回归 | **PASS（符合 Wave 2 交接契约）** |
| 编码卫生与 `/ws` 面板 | PowerShell 字节检查 + `ws.py doctor` / `board --check` | `HYGIENE_ISSUES=0`（0 BOM / 0 CRLF / 0 Emoji）；`Doctor OK: 0 errors, 0 warnings.`；`BOARD.md is in sync.` | **PASS** |

---

## 5. 最终工程签字

- **签字决定**：**`SIGN-OFF: PASS (P0=0, P1=0)`**
- **Wave 2 交接提示**：
  1. Wave 2 须按 Spec `§5.5.1` 同步更新 `apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx:L310-318` 与 `v012-ux-idle-help.test.tsx:L394-400`，确保全仓 4 包单测 100% 绿灯；
  2. 当前 `code_gzip9 = 183,827 B`，Wave 2 在落实 `OPT-B1`（`ui_guide` 迁移）与 `OPT-A3b/A7/A8` 后应将最终 `code_gzip9` 压回 `<= 183,800 B`（严守 `< 184,320 B` 绝对红线）。
