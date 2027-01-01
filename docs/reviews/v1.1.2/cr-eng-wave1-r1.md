# `v1.1.2` Wave 1 独立工程架构、数值、PRNG 与瘦身等价交叉 CR 报告（Round 1）

- **评审角色**：`v111-cr-eng`（独立工程架构 / 数值状态机 / PRNG 与包体红线对抗审查员，严格只读未改动任何源码）
- **被审交付**：`v112-wave1-dev`（分支 `feat/v1.1.2-cross-sect-mastery-and-potential`，基线 `main @ 131ea86`，`/ws` 任务 `20270101_v112_wave1_mastery_and_potential_engine`，看板 `#1014`）
- **评审基准**：[v112-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/v112-design-spec.md)（Spec v1.1）、看板 `#1013` / `#1015` / `#1017`
- **Round 1 结论**：`REQUEST CHANGES (P0=0, P1=1, P2=1)`
- **Round 2 终签**：**`SIGN-OFF: PASS (P0=0, P1=0)`**（已验证全部 P1 / P2 闭环，同意 `v1.1.2` Wave 1 封存）

---

## 一、总评与签字结论

本次独立复核覆盖 `git diff main` 全量 `29` 个改动追踪文件 + `1` 个新增测试文件（`+998/-1035`），逐行审计全部 `17` 份引擎源码文件（重点深查 `-1,200 B` 纯等价瘦身与 CJK 模板串变更）、`6` 份引擎测试文件、`scripts/check-balance.mjs` 及构建产物，并在 WSL（`Ubuntu-24.04`）独立实跑全量门禁与单测套件。

- **全部核心新机制、数值口径、PRNG 比特等价、老档兼容、包体预算与平衡门禁均高标准达标**：
  - `code_gzip9 = 183,874 B`（较 `main @ 131ea86` 仅净增 `+83 B`，远低于 Wave 1 红线 `<= 183,990 B` 与终版红线 `< 184,320 B`，余量 `+446 B`）；
  - `content:balance-check` 实跑 `786` 场（含新增 `P3` / `P5@Lv255` 多修回归组），`draws = 0`，`anomalies = 0`；
  - 禁改路径 `0` 行 diff，`anping-demo.bundle.json` SHA-256 严格零变动，`content-schema`（`32/32`）+ `engine`（`182/182`）+ `cli-runner`（`7/7`）全绿。
- **检出 `1` 项由 `-1,200 B` 瘦身引入的非等价 P1 运行时战报缺陷**（`combat.ts:L966` 玩家自定身日志退化为叠字 `自身自定身 N 合`，与领域审查 `#1018` 独立交叉命中同一点）。该问题 `0 B` 即可原位修复，须在 R2 闭环后转签 `PASS`。

---

## 二、问题清单（P0 / P1 / P2）

### P0（阻断级）：`0` 项

无。

### P1（必须闭环后转签 PASS）：`1` 项

#### `V112-W1-ENG-P1-01`：`combat.ts:L966` 瘦身引入玩家自定身战报非等价回归（`自身自定身 N 合`）

- **位置**：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L963-L967)
- **一手证据**：
  - 改动前（`main @ 131ea86`）分别拼接 `` `敌自定身 ${move.self_stun_rounds} 合` ``（敌方）与 `` `自身定身 ${move.self_stun_rounds} 合` ``（玩家）；
  - Wave 1 瘦身合并为：
    ```ts
    const selfK = isEnemy ? 'enemyStunRounds' : 'playerStunRounds';
    c[selfK] = Math.max(c[selfK], move.self_stun_rounds);
    notes.push(`${isEnemy ? '敌' : '自身'}自定身 ${move.self_stun_rounds} 合`);
    ```
  - 当 `!isEnemy`（玩家施放任意 `self_stun_rounds > 0` 的绝招，如安平首招及后续多门派重招）时，运行态战斗日志稳定输出叠字病句 **`自身自定身 1 合`**，既破坏 `-1,200 B` 纯等价瘦身契约，也与 [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts) 战斗面板标签 `自身定身(1合)` 语义割裂（现有 `v011:L249` 仅断言 `activeStatusLabels`，未能拦截 `notes` 回归）。
- **最小修复要求（`0 B` 净体积变动）**：
  1. 将 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L966) 修正为：
     ```ts
     notes.push(`${isEnemy ? '敌自' : '自身'}定身 ${move.self_stun_rounds} 合`);
     ```
     双侧 100% 复原 `敌自定身 N 合` / `自身定身 N 合`，零字节增耗；
  2. 建议在单测补充 1 条玩家施放自定身绝招的战斗文本断言（包含 `自身定身` 且不包含 `自身自定身`），零代码包体成本。

### P2（非阻断观察与硬化建议）：`1` 项

#### `V112-W1-ENG-P2-01`：`combat.ts:L174` 陈旧注释与 `rSk < 0.5` `levelScale` 直测补充

- **位置**：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L174)、[v112-cross-sect-mastery-and-potential.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L495-L534)
- **说明**：
  1. [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L174) JSDoc 注释仍写 `0.55x exp >= 1, 0.60x skill proficiency`，而实际常量 `L70-L71` 已正确更新为 `0.70 / 0.75`；虽不影响构建产物与运行态，可在 R2 顺手同步以免误导后续维护；
  2. [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L349) 新增 `rSk >= 0.5 ? 1 + Math.max(0, oldLevel - 30) * 0.045 : 1` 防低级碾压守卫（经 `#1017` 备案），目前由既有 `v104` 场景 8c 间接守护，建议在 `v112` 测试 4 补充 1 条 `oldLevel=250` 压制低级弱敌（`rSk < 0.5`）不触发 `levelScale` 的显式断言，使该分支有独立单测覆盖。

---

## 三、`v1.1.2` 核心机制逐项核验矩阵

| 核验维度 | 源码位置 | 对齐 Spec v1.1 与对抗审计结果 | 状态 |
| :--- | :--- | :--- | :---: |
| **博采众长底蕴引擎** | [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L39-L84), [L325-L374](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L325-L374) | `deriveSkillTier` 上移导出并由 [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts) 统一重导出；`lv >= 20` 过滤、剔除 basic/knowledge、4 门类独立标量降序排序（等值排序无状态依赖，100% 确定性）、8 级衰减与饱和函数 `Math.floor` 完全一致；`face` 显式免加 `mastery`；`extraFullHp` 汇入 `sectHpBonus`、`extraFullFp` 传入 `computeFullFp`；单派 4 核与 `anping-demo` 严格 `+0.0%`；换装/缴械零抖动；三性别满修男/女 `32/28` 完全一致、隐匿 `27/23` `>= 96%`。 | PASS |
| **`computeFullFp` 5 参护栏** | [formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L28-L41) | `fpKfLv > 0 ? Math.max(0, Math.floor(masteryFpBonus)) : 0` 后经 `clampInt(raw + bonus, 0, MAX_ENERGY)` 出口封顶；`fpKfLv <= 0` 不凭空放宽；`computeFullMp = computeFullFp` 零破坏。 | PASS |
| **挂机双闸、经验隔离与 10 年红线** | [clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L119-L180) | `rEff` 连续标量封顶 `51.0`；对外 `realmIndex` 恒为 `0..49` 整数；`forceMultiplier` 严守 `ZHOUTIAN-CR-02`（只读 `d.slots.force`）；`intForExp = Math.max(0, d.int - d.mastery.int)` 在 [balance.yaml](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L5) `acquired_stat_cap: 255` 下绝不因截断倒扣基础悟性；`expPerHour` 与 `goldPerHour` 对五派满修严格 `0%` 膨胀；极端 `Lv 255, int=60` `potPerHour <= 276,207 < 285,616`；新增 `masteryPotPct` 对齐 Wave 2 契约。 | PASS |
| **战斗成长、掌门防倒挂与熟练度** | [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L69-L71), [L153-L360](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L153-L360) | 熟招常量 `0.70/0.75`、`peerDuelExp` `+5*max(0,t-10)` 对称生效；`isHighMasterFloor`（`enemyRating >= 200 && playerRating > enemyRating`）对决斗与切磋对称套用 `gmRef` 与 `winMult`，数学恒保 `spar < duel`；`activePotMult` 仅乘动态潜能项不放大低级静态 `pot_reward`；`levelScale` 在 `rSk >= 0.5` 生效（对六派掌门与归墟双尊 `Lv 255` 均有 `rSk >= 0.82` 享全额提速），低级碾压锁定 `1.0x`，`effort <= 20` 与单战最多 `+1` 级恒成立。 | PASS |
| **悬赏立方根阶数与 382 上限** | [bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L57), [L214-L280](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L214-L280) | `tierLv = Math.max(10, expLv, bestComp * Math.cbrt(scale))` 消除线性膨胀；`buildBountyTargetNpc:L57` 与 `acceptBountyInPlace:L221` 两处一致扩展至 `382`；`rewardGold <= 15,000` 不变；`rewardPot` 仅叠加 `activePotPct`；P4 40 种子全段稳居 `[5.5, 12.5]`。 | PASS |
| **四模式追赶与 PRNG 比特等价** | [cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L59-L80), [L168-L200](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L168-L200) | `F_CATCHUP = 32` 在全部 4 个准备函数（`prepareLearnLevel`、`preparePracticeLevel`、`prepareStudyPotLevel`、`prepareStudyManualLevel`）内按当前 `learned.level` 逐级计算，绝未外提；`runSkillHotLoopInPlace` 内 PRNG 抽取顺序与次数严格不变（自练 1 次 `rInt`；其余 3 模式先 `rInt` 后 `rLuc`）；跨 `Lv 19->20` 与跨 `maxCatLv` 260 步单步 vs 批量 `rngState` / `level` / `progress` / `potential` / `gold` / `virtualTimeSec` 100% 比特等价。 | PASS |
| **老档升级零假内伤** | [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L664-L670) | `reconcileStateWithRegistry` 在 `oldFullHp > 0 && next.activeCombat === null` 时先调 `applyFullHpGrowth(next, oldFullHp, reg)` 再调 `syncPlayerDerivedCaps`；健康老档（JSON / `WXM1`）零假内伤，真实内伤保留原差值，战中存档不凭空回血；`ENGINE_VERSION` 保持 `'1.1.1'` 严守 Wave 3 边界。 | PASS |
| **VM 预格式化** | [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L961-L1002) | `masteryLines` 严格过滤 `v > 0` 不打印 `+0`；`masterySkillLine` 严守 `masteryLines.length > 0` 护栏，杜绝单门 `T1 lv 20..26` 全零加成时双页错位；`idlePotPct === 0` 时省略潜能段。 | PASS |

---

## 四、全 17 份引擎文件 `-1,200 B` 纯等价瘦身逐文件审计

为排查隐藏语义偏移、falsy/取整误差、克隆语义变化及 CJK 文本回退，已对全量 17 份引擎源码 diff 及全部含汉字模板串变动行完成逐行审计：

| 文件 | 主要瘦身手法 | 重点反证检查点 | 判定 |
| :--- | :--- | :--- | :---: |
| `auto.ts` | 局部常量提取（`tStun`、`lsPct`、`fpDrain`） | 优先级评分表达式与分支完全等价 | PASS |
| `batch.ts` | 移除 `meditate_fp` 循环末尾 `postCheck`（`L536`） | 前置 3 个出口（`!accepted`、`breakthrough && stopOnBreak`、`executedSteps >= effectiveMaxSteps`）均已 `break`，唯一到达末尾的路径必立刻回到 `while` 头部执行纯只读 `preCheck = checkStopPolicyBeforeTick`；属 100% 冗余死代码清理 | PASS |
| `bounty.ts` | `unpackPairs`、`deny`、`assignSlot`、`nodePool` `.find` | `nodePool` 末尾兜底 `[curNode]` 非空断言恒成立；奖励公式当 `activePotPct === 0` 恒等 | PASS |
| `clock.ts` | `calcIntMult` 内联复用 | `int <= 26` 与现网浮点运算顺序一致，无精度偏移 | PASS |
| `combat.ts` | 敌我定身分支合并、`effectiveTargetPdef` / `wDodge` 化简 | `effectiveTargetPdef` 原本已 `>= 0`、`3 * dp` 为整数故 `wDodge` 等价；**但 `L966` 敌我文案合并出错导致玩家打印 `自身自定身`** | **FAIL (P1-01)** |
| `conditions.ts` | `compareValues` 三元链、`explainConditions` `.every` | 空数组仍受 `cond.any.length > 0` 保护，输出完全一致 | PASS |
| `cultivation.ts` | 合并 `finishMultiStudyInPlace`、精简 `autoRecoverInPlace` | 全部拒因文案、冷却判断、事件与热循环 PRNG 顺序 100% 等价 | PASS |
| `effects.ts` | 合并 `add_stat` 与 `set_stat` 分支 | `set_stat` 仍严格仅作用于 `hp/maxhp/fp/mp/food/water` 6 键（`else if (!isSet)` 隔离其余键），不写入 `recoveryNotes`，`fp/mp` 上界与事件摘要 100% 等价 | PASS |
| `ending.ts` | 精简结局条件评估样板 | 结局判定与文案输出 100% 等价 | PASS |
| `engine.ts` | `wrap` 统一兜底 `'操作无法执行。'` | 全库 `packages/engine/src` 检索 `accepted: false` 仅来自 `engine.ts:L201` 与 `state-utils.ts:L79` `rejectOutcome(reason: string)`，所有拒绝路径均携带显式非空拒因，兜底不可达 | PASS |
| `formatter.ts` | 合并房间人物/出口折叠链接辅助函数 | 展开命令、文案与 `disabledReason` 条件透传 100% 等价 | PASS |
| `formulas.ts` | 精简 `computeFullFp` 出口 | 边界 `fpKfLv <= 0`、负 bonus、非整数 bonus、`MAX_ENERGY` 截断均已验证等价 | PASS |
| `protocol-types.ts` | 仅增可选接口字段 | 0 运行时字节，100% 向后兼容 | PASS |
| `queries.ts` | 重导出 `deriveSkillTier`、内联 `selectNextStepHint` 辅助逻辑 | `teacherInfo` 优先非 `knowledge` 教头循环逻辑与原函数一致；`learn_skill` `.find` 在 schema 合法包内等价；CJK 模板逐行核查 0 回归 | PASS |
| `save.ts` | 复用 `isStr`、`badFmt`、`pruneKeys`、`keepKnownInv` | 实查 `L167` `isStr(v)` 为 `typeof v === 'string'`（非空校验另为 `isNonEmptyString`），故 `decodeSaveCode("")` 仍返回「存档码格式有误…」不误报过长；`reconcileStateWithRegistry` 5 维清理等价 | PASS |
| `state-utils.ts` | `cloneState` 改为递归 `deepClone` | `GameState` 为纯 JSON 结构；`Object.entries` 保留含 `undefined` 值键；对 `extensions` 嵌套对象升级为真深拷贝更安全 | PASS |
| `stats.ts` | 复用 `mk` / `ds` / `sl` 局部辅助函数 | 槽位降级警告、被动汇总与衍生属性计算 100% 等价 | PASS |

---

## 五、单测真实性、白名单冻结与全量门禁一手实跑记录

### 5.1 新增与同步单测审计

- **新增 [v112-cross-sect-mastery-and-potential.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts)**（`930` 行、`8` 大端到端测试组）：完整覆盖 Spec `§7.1` 全部强制条款（`anping-demo`/单派零扰动、`lv 19->20` 与换装零抖动、三性别对账、双闸与 10 年红线、掌门双模式防倒挂与 `levelScale`、悬赏立方根与 `382` 截断、4 模式双阈值跨级 `260` 步 Xoshiro128** 比特等价、JSON/`WXM1` 老档零假内伤与真伤保留、255 授武/秘籍与冻结 SHA-256），无水测、无跳过。
- **5 份既有引擎测试最小同步**（`v100` / `v1011` / `v104` / `v105` / `v109`）：均严格对齐 Spec `§7.1` 与 `#1013` 核准项，无断言放宽或绕过。
- **Wave 2 前端交接核实**：实读 [v111-skill-tier-ui-and-combat-deck.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L181) 与 [L611](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L611)，确认 Wave 1 零触碰 `apps/mobile-web/**`，2 处待同步前端断言定性清晰、交接完整。

### 5.2 冻结范围、包体卫生与 WSL 门禁实跑（2027-01-01）

| 检查项 | 实跑结果 | 判定 |
| :--- | :--- | :---: |
| 禁改路径白名单（`apps/mobile-web/`、`content/core/`、`anping_demo/`、`anping-demo.bundle.json`、`package.json`、`vite.config.ts`、`pnpm-lock.yaml`） | `FORBIDDEN_DIFF_LINES = 0` | PASS |
| `anping-demo.bundle.json` 冻结校验 | `SHA-256 = BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（0 字节 diff） | PASS |
| 变更文件卫生（BOM / CRLF / Emoji / `any`） | `HYGIENE_ISSUES = 0`，`ANY_HITS = 0` | PASS |
| `pnpm run content:lint` | `anping-demo` + `wuxia-world`（44 节点 / 59 NPC / 49 武学 / 82 物品 / 59 对话）`EXIT = 0` | PASS |
| `pnpm run check:pwa-artifacts -- --all` | `code_gzip9 = 183,874 B`（`<= 183,990 B` / `< 184,320 B`，JS `179,590 B` + CSS `4,284 B`）；`world_gzip9 = 109,726 B`；`sw_sri = 6/6`；`zod_leaks = 0`；Cap `sw_files = 0, total_files = 5` | PASS |
| `pnpm -r typecheck` & `lint` & `-r lint` | 全部 `EXIT = 0` | PASS |
| `check:cleanroom` & `check:zero-graphics` | `164` 文件 `0` 违规；`5` manifest + `96` 源码/内容文件 `0` 违规 | PASS |
| `pnpm run content:balance-check` | `786` 场（`P3` 掌门 `94%/6.1合`、黑衣 `100%/13.8合`、明心 `100%/12.3合`；`P5@Lv255` 掌门 `100%/6.0合`、黑衣 `100%/11.8合`、明心 `100%/12.3合`；`Gate-M6A` `80` 场 `96.3%`），`draws = 0`，`anomalies = 0` | PASS |
| 引擎三包单测（`content-schema` / `engine` / `cli-runner`） | `6` 文件 `32/32` + `25` 文件 `182/182` + `3` 文件 `7/7`，合计 `221/221` 全绿 | PASS |
| `ws.py doctor` & `ws.py board --check` | `0 errors, 0 warnings`，`BOARD.md is in sync` | PASS |

---

## 六、R2 复审转签条件

完成以下单点修复后即可极速复审转签 **`SIGN-OFF: PASS (P0=0, P1=0)`**：
1. 修复 **`V112-W1-ENG-P1-01`**：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L966) 改为 `` notes.push(`${isEnemy ? '敌自' : '自身'}定身 ${move.self_stun_rounds} 合`); ``，并补 1 条自定身日志单测断言；
2. （可选顺手项 `P2-01`）同步 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L174) 注释数值及补充 `rSk < 0.5` `levelScale` 直测；
3. 重跑构建与门禁确认 `code_gzip9 <= 183,990 B`（预期仍为 `183,874 B` 左右）、全量单测与 `content:balance-check` 保持全绿。

---

## 七、Round 2 增量复核与终签结论（2027-01-01，基于 `#1022`）

已对 `v112-wave1-dev` 在 `#1022` 的 R2 收口改动执行一手代码核验与 WSL 全量复跑：

1. **`V112-W1-ENG-P1-01`（闭环确认）**：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L966) 已修正为 `` notes.push(`${isEnemy ? '敌自' : '自身'}定身 ${move.self_stun_rounds} 合`); ``，双侧 100% 复原 `敌自定身 N 合` / `自身定身 N 合`，彻底消除 `-1,200 B` 瘦身引入的唯一非等价行为退化；[v112-cross-sect-mastery-and-potential.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L557-L573) 已补入真实开战施放自定身绝招的日志正反断言（含 `自身定身 1 合` 且不含 `自身自定身`）。
2. **`V112-W1-ENG-P2-01`（闭环确认）**：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L174) JSDoc 已同步为 `0.70x exp >= 1, 0.75x skill proficiency`；[v112-cross-sect-mastery-and-potential.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L537-L555) 已补入 `oldLevel = 250` 压制 `npc_evil_ruffian`（`rSk < 0.5`）不触发 `levelScale` 的独立断言（`skillGains` 为空）。
3. **一手复跑门禁全绿**：
   - `pnpm run check:pwa-artifacts -- --all`：**`code_gzip9 = 183,879 B`**（`<= 183,990 B < 184,320 B`，余量 `+441 B`；JS `179,595 B` + CSS `4,284 B`）；`world_gzip9 = 109,726 B`；`sw_sri = 6/6`；`zod_leaks = 0`；`CAP: sw_files = 0, total_files = 5`；
   - `pnpm --filter @wuxia/engine typecheck` & `lint` & `test`：`25/25` 测试文件、`182/182` 测试全绿；
   - 禁改白名单 `FORBIDDEN_COUNT = 0`，`anping-demo.bundle.json` SHA-256 严格锁定 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`，R2 改动文件 `BOM = False / CRLF = False / EMOJI = False`；
   - `ws.py doctor`：`0 errors, 0 warnings`；`ws.py board --check`：`BOARD.md is in sync`。

**最终签字：`SIGN-OFF: PASS (P0=0, P1=0)`**。同意 `v1.1.2` Wave 1 封存，进入 Wave 2 交叉评审待命状态。
