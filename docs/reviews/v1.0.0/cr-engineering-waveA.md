# `v1.0.0` Wave A 独立工程架构与实码交叉审查报告（Round 1 → Round 2 终审）

- **审查任务**：`20261230_v100_schema_engine_cli`（`v1.0.0` Wave A：跨包 `patches.yaml` 编译器、L1/L2a 质检、八大英雄坛底层系统、`SaveEnvelope v1` 与 CLI 扩展）
- **审查人**：`cr-engineering`（`Gemini Carbon (High)`）
- **被审提交者**：`engine-v100-dev`（Round 1 `#460` → Round 2 `#466`）
- **并行领域审查**：`cr-domain`（Round 1 `#462` → Round 2 `#467` `SIGN-OFF: PASS`，详见 [cr-domain-waveA.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.0/cr-domain-waveA.md)）
- **基线分支**：`feat/v1.0.0-full-hero-altar`（自 `main` `b957d21` 切出，`0` 提交）
- **Round 1 结论**：`CHANGES_REQUESTED`（`P0 = 0`，`P1 = 4`，`P2 = 1`）
- **Round 2 终审结论**：**`SIGN-OFF: PASS`（`P0 = 0`，`P1 = 0`，`P2 = 0`；Round 1 全部 `4 P1 + 1 P2` 及领域侧 `4 P1 + 2 P2` 均已逐行实码复核与独立门禁验证闭环）**

---

## 一、Round 2 独立一手门禁与 Phase 0 十项护栏复核总表

### 1.1 WSL 全套门禁与仓库卫生独立实测（Round 2 100% 通过）

| 核验项 | Round 2 独立实测结果 | 结论 |
|---|---|---|
| `/ws` 独占 `--scope` 与封存保护 | 源码与测试改动严格落于 `packages/content-schema/{src,tests}`、`packages/engine/{src,tests}`、`apps/cli-runner/{src,tests}`、`scripts/check-cleanroom.mjs`；`0` 触碰 `package.json`、`content/**`、`apps/mobile-web/**` 与 `28/28` `0444` 历史封存单；`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.` | **PASS** |
| `pnpm content:lint`（冻结基线哈希） | `anping-demo` = `9a356704a90a…`，`wuxia-world`（`anping_town`）= `a212aada7d71…`，新增强门禁零误伤、冻结基线比特级零变更 | **PASS** |
| `pnpm -r typecheck`（4/4 包） | `@wuxia/content-schema`、`@wuxia/engine`、`@wuxia/cli-runner`、`@wuxia/mobile-web` 全部 `0 errors` | **PASS** |
| `pnpm lint`（`eslint .`） | `0 errors, 0 warnings` | **PASS** |
| `vitest` 单测与覆盖率 | `content-schema` `24/24`、`engine` `86/86`、`cli-runner` `7/7`（合计 **`117/117` PASS**）；`@wuxia/engine` **`Lines = 87.51%`**（`>= 85%`，`Funcs = 99.16%`，`Branch = 76.37%`；其中 `combat.ts 90.07%`、`forge.ts 94.32%`、`ending.ts 92.39%`、`bounty.ts 88.07%`） | **PASS** |
| 洁净室 / 零图形 / 编码 / 零魔数扫描 | `check:cleanroom` `111` 文件 `0` 违规；`check:zero-graphics` `5` 清单 + `71` 文件 `0` 违规；源码与审查报告 `0 BOM / 0 CRLF / 0 Emoji`；`packages/engine/src/*.ts` 实扫 **`0` `Date.now`、`0` `any`、`0` 硬编码内容 ID** | **PASS** |
| AST 原语硬封顶核对 | [types.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L121-L173)：叶子 `ConditionExpr = 14 <= 15`，`EffectExpr = 21 <= 22`，`0` 脚本引擎 / `0` `eval` | **PASS** |
| `SaveEnvelope v1` 兼容与 `WXM1 <= 3,000` | `CURRENT_SAVE_SCHEMA_VERSION = 1`，`ENGINE_VERSION = '1.0.0'`；`v0.1.2 / v0.2.0` 旧档无新可选键直载通过；44 节点 + 30 传闻 + 神兵模拟满档 `WXM1 = 2,421 <= 3,000` 字符 | **PASS** |

### 1.2 Phase 0 锁定护栏（`#453 / #454`）逐项实码对账

| 护栏编号 | 实码落点与核验结果 | 状态 |
|---|---|---|
| `[V1-REC-01..04]` | `content/core/naming.yaml` 零改动；神兵名 [forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L81-L103) 锁 `/^[\u4e00-\u9fff]{2,4}$/` + 码点黑名单；`NpcDef` 声明式 `bounty_board / forge_smith / forge_condition`；[auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L341-L347) 严守零自动耗药，剧毒低血触发 `soft_pause` | **PASS** |
| `[PM-V100-P0-01]` | [anping-town-bundle.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/anping-town-bundle.test.ts#L50-L128) 已改用 `compileAnpingTownStandalone()` 测 Pack 1 单包，对 `bundles.yaml` 改用 `packs[0] === 'anping_town'`、`toMatchObject` 与 `gzip <= 262,144` | **PASS** |
| `[PM-V100-P0-02]` | [cli.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L800-L838) `npc_patches.set_bounty_board / set_forge_smith / set_forge_condition` 仅允许一次性只增写入，重复覆写报 `L1_DUPLICATE_ID` | **PASS** |
| `[PM-V100-P1-01/02]` | `BalanceOverridesSchema.character.luck_cap` 已放行，引擎全程读 `reg.balance.character.luck_cap`；[check-cleanroom.mjs](file:///D:/projects/wuxia-mud/scripts/check-cleanroom.mjs#L98-L108) 已扩入 10 个禁用词；[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L2390-L2492) 正反向图论 BFS 严格排除 `fly_anchor` | **PASS** |
| `[ENG-V100-01]` | [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L597-L603) `encodeSaveCode` 对匹配 `rumorTextById` 的静态传闻保留 `text: ''` 空字符串（100% 通过 `isValidCoreGameState` `typeof r.text === 'string'`），并在 `reconcileStateWithRegistry`（`#L774-L781`）无损回填 | **PASS** |
| `[ENG-V100-02]` | [cli.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L455-L511) & `#L635-L716` 显式解析 `pack.yaml / patches.yaml`，并同步更新 `bundle.nodes` 与 `bundle.regions[].nodes` | **PASS** |
| `[ENG-V100-03]` | `resolvePlayerItemDef` 已贯通 `stats.ts`、`effects.ts`、`engine.ts`、`auto.ts`（`selectBestLoadout` 自动识别神兵）、`combat.ts`、`queries.ts`（`equippedEntries`）及 `save.ts`（`reconcileStateWithRegistry` 豁免 `custom_weapon_player`） | **PASS** |
| `[ENG-V100-04]` | [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L254-L297) `evaluateFlyToAnchorEligibility` 与 [engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L868-L896) `FLY_TO_ANCHOR` 同源调用，已访解锁、放行 `outdoor \|\| safe_zone`、清空 `previousNodeId = null` | **PASS** |
| `[ENG-V100-05]` | 玩家与敌方 AI 三槽绝招采集、精准三态 `StatusTimingMode`、`hits === 0` 零加力 `'posture'` 节拍、招架 `parry` 零副作用与双端缴械招架对称退化全部闭环 | **PASS** |

---

## 二、Round 1 检出问题在 Round 2 的逐行复核闭环表

| 问题编号 | 级别 | Round 1 问题描述摘要 | Round 2 实码修复落点与回归验证 | 状态 |
|---|---|---|---|---|
| **`[W1A-E1-01]`**<br/>*(同源 `D1-01`)* | **P1** | `chooseEnemyAiActiveMove` 漏采 `forceSkill`，且敌方被缴械时未重算招架退化 | [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L62-L77) 与 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1101-L1228) 已暴露 `forceSkill` 并纳入 `chooseEnemyAiActiveMove` 候选；敌方 `disarmed` 分支按 `hasWeapon = false` 与 `unarmedSkill` 对称重算 `effectiveParrySkill / effectiveParryEffLv`；[v100-full-hero-systems.test.ts#L1163-L1209](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L1163-L1209) 实测 Boss 施放内功护体且缴械后招架 `180 -> 60` 精确退化 | **CLOSED** |
| **`[W1A-E1-02]`** | **P1** | `buildBountyTargetNpc` 仅配基本功导致 `scaledEffLv > 127` 时有效等级卡死在 `127` | [bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L45-L108) 零硬编码动态选取 `reg.skills` 中非基本功 `unarmed`（兼招架）与 `dodge` 组合 `pairedBasicLv + pairedSpecialLv`（无非基本功时回退基本功），配合 `#L227-L243` 条件可达 BFS 过滤锁门节点；单测 `#L1375-L1410` 实测 `scaledEffLv = 260` 时三项有效等级精确为 `260` | **CLOSED** |
| **`[W1A-E1-03]`**<br/>*(联动 `D1-03`)* | **P1** | `resolveReforgeInPlace`（`RESOLVE_REFORGE`）漏检 `state.activeCombat` 允许战中偷换神兵 | [forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L444-L450) 入口已拦截 `if (state.activeCombat)`；同文件校准 `FORGE_MIN_EXP = 150_000`、有界档位公式与 `NpcDef.forge_condition` 前后端统一门控；单测 `#L1335-L1339` 已覆盖战中拒绝定夺 | **CLOSED** |
| **`[W1A-E1-04]`**<br/>*(联动 `D1-06`)* | **P1** | `schemas.ts` 漏落 `360×780` 七项文案硬上限、`L2A_DIALOGUE_NO_EXIT` 与 `L2A_TEACHER_SOFTLOCK` | [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L2505-L2915) 已收紧 `Gate-M2`（武器 `<=95`、单防 `<=60`、总防 `<=165`），并在 `strictPureWuxiaGates` 下完整补齐 `360×780` 七项字数上限、反向可达 `L2A_DIALOGUE_NO_EXIT` 与 `L2A_TEACHER_SOFTLOCK`（一代入门师父禁 `teacher == self` + `required_basic` 必有来源）；[v100-patches-and-gates.test.ts#L498-L569](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v100-patches-and-gates.test.ts#L498-L569) 5 组负向单测全绿 | **CLOSED** |
| **`[W1A-E1-05]`**<br/>*(联动 `D1-05`)* | **P2** | `resolveCombatPostChoiceInPlace` 同步补齐 `killable` 悬赏目标完成标记 | [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2713-L2724) 已同步标记 `activeBounty.status = 'completed'`，`bounty.ts` / `ending.ts` 正邪悬赏分轨与 11 档评语已归位；单测 `#L1412-L1443` 验证通过 | **CLOSED** |

---

## 三、终审签发结论

**`SIGN-OFF: PASS`** — Wave A（`20261230_v100_schema_engine_cli`）底层架构、跨包只增编译器、四级自动化门禁底座、八大英雄坛核心系统与历史存档兼容性均已达到 `v1.0.0` 生产级工程标准，准予由 `@pm-planner` 执行 `/ws seal --published` 并推进 **Wave B（`v100_content_pack2_sects`）**。
