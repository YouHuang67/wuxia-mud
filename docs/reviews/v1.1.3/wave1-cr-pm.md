# `wuxia-mud` `v1.1.3` Wave 1 独立 PM 对齐与等价瘦身全量审查报告

- **审查角色**：`v113-pm-controller`（专职进度把控、需求对齐与等价瘦身防漂移审查；严格只读产品源码/测试/YAML）
- **审查对象**：分支 `feat/v1.1.3-combat-settlement-and-proficiency`（基于 `v1.1.2` `main @ a0724cd`，交接 `#1093`）全部 `18` 份变更文件 + `1` 份新增测试文件（`17` 份引擎源码 + `v104` + `v113`）及 `/ws` 任务态
- **对照基准**：冻结规格书 [v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md)（Spec v1.1，双签 PASS `#1082`/`#1083`）与用户真机 `21:02` 凌雪剑殿 `16合` 切磋胜【白沉霜】截图诉求
- **签字裁决**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0, P2=2)`**

---

## 一、一手门禁、白名单与资产隔离核验结论

以下各项均由 PM 在本轮审查中独立执行命令一手实测核验（非转述交接汇报）：

| 核验项 | 一手实测证据 | 判定 |
| :--- | :--- | :---: |
| **分支与严格白名单** | 当前分支 `feat/v1.1.3-combat-settlement-and-proficiency`（未提交、未推送）；`git diff --stat main -- packages/engine` 精确覆盖 `17` 份 `packages/engine/src/*.ts`、`packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts`（`+1/-1`）、新增 `packages/engine/tests/v113-combat-settlement-and-proficiency.test.ts` 与 `workspace/`；`apps/**`、`content/**`、`packages/content-schema/**`、`package.json`、`pnpm-lock.yaml`、`ENGINE_VERSION ('1.1.2')` 严格 `0` 改动 | **PASS** |
| **包体与 PWA/Cap 门禁** | 实跑 `wsl-pnpm.sh check:pwa-artifacts -- --all`：**`code_gzip9 = 184,106 B <= 184,120 B < 184,320 B`**（`index-C0nG-aZd.js = 179,822 B` + `index-DWJhTlKv.css = 4,284 B`，余量 **`+214 B`**）、`world_gzip9 = 109,726 B`、`sw_sri = 6/6 sha256 verified (0 mismatches)`、`zod_leaks = 0`、`CAP = 5 files (sw_files = 0)` | **PASS** |
| **引擎全量单测实跑** | 实跑 `wsl-pnpm.sh --filter @wuxia/engine test`：**`26/26` 测试文件、`194/194` 用例全绿**（含新增 `v113` `12/12`、`v104`、`v105`、`v106`、`v108`、`v110`、`v112`、`v1010` 术语守卫与 `save`） | **PASS** |
| **`anping-demo` 冻结** | `packages/content-schema/dist/anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff） | **PASS** |
| **文件卫生与编码** | 全部 `19` 份新增/修改引擎文件机检：`hasBom = False`、`crlf = 0`、`emoji = 0`（`hygiene_issues = 0`） | **PASS** |
| **`/ws` 与 `v1.1.4` 隔离** | `ws.py doctor` 输出 **`Doctor OK: 0 errors, 0 warnings.`**，`20270101_v113_wave1_settlement_and_proficiency`（`rev=2`, `status=open`, 租约已释放, 交接完整）；磁盘上 `docs/plans/v1.1.4/`（5 文件）与 `docs/reviews/v1.1.4/`（2 文件）均 `100%` 完好零干扰 | **PASS** |

---

## 二、Spec v1.1 逐条对齐与用户 `21:02` 白沉霜截图需求核验

| Spec v1.1 条款 / 需求域 | 源码落点逐行核查 | 对齐结论 |
| :--- | :--- | :---: |
| **诉求 1：累计有效伤害 `totalDamageDealt`**（`§3.1-3.2`） | `state-types.ts:L69-71` 增 3 可选字段；`combat.ts:L139-144` `addTrackedDamage` 含 `Math.max(t.totalDamageDealt ?? 0, t.directDamageDealt)` 低值防御；招架余震 `L1425-1427`（`chipDamage > 1` 截齐）、直接命中 `L1465-1472`（`preHp - c.enemyHp` 去溢出）、回合末毒发 `L2245-2247`（`actualPoison` 仅记总伤不污染直伤）全接入；`applyActiveMoveUpfrontCosts` 敌 `self_hp_cost_pct` 严格排除；`overDmgFrac = min(0.5, 1 - 1/dmgRatio)`、`rGate = clamp01((ratio - 0.7)/0.3)`、`overDmgBonus = 0.5 * rGate * overDmgFrac` 逐字吻合 | **PASS** |
| **诉求 2：回合拉扯与承受攻击 `enemyAttacksEndured`**（`§3.1-3.2`） | `combat.ts:L1310-1313` 仅在 `resolveSingleStrikeCore` `!isP` 真实受击/招架/闪避入招时 `+1`；结算严格 `t.enemyAttacksEndured ?? 0` 绝不回退 `roundsFought`；`recordPlayerSpecialSkills` 在 `totalHits === 0`（`L1918`）传 `move.consumes_turn` 封死免回合 0 段架势虚增 `playerActions`；`effEx` 三重耦合、`sEnd = 1.5*uEnd/(uEnd+12)`、`endRScale`、`winBonus <= 0.45`、`penCap <= modeWinExp - 1` 与 `lossEndMult = 1 + 0.55*enduranceFactor` 逐字吻合 | **PASS** |
| **诉求 3：武功进度重塑 `k = 0.52` 与 R1 4×P1 闭环**（`§3.3`） | `combat.ts:L360-418`：`nbForceUses` 在既有 `candidates` 循环累加 + `fpShare` 占比守恒与 `Math.min(uses, fpShare)` 自限（`ADV-SPEC-P1-01`）；上提当档唯一 `cap` 并同步钳制基础与 `+35%` 追赶（`ADV-SPEC-P1-02`/`ENG-P1-01`）；`uG = isGmSk ? 1 : clamp01((rSk - 0.5) * 3)`（`ADV-SPEC-P1-03`）；共享 `fightGate = oldLevel > 30 && (ratio >= 0.7 || isGmSk)` 同步护卫平滑 `mFight` 与平滑 `effortCap`（`ADV-SPEC-P1-04`）；`addForceUseWeight(..., fpSpent)` 统一接入 `L592 / L612 / L2559`；`hasCrossSectCatchup` 上移 `stats.ts:L55-69` 复用 `MASTERY_CATS.includes` | **PASS** |
| **用户 `21:02` 凌雪剑殿 `16合` 白沉霜截图复盘**（表 3-1） | `v113` Test #8 一手实跑：`int = 24 / 28 / 38` 全部 **`21/21` 格**与表 3-1 逐整数吻合（寒梅剑法 `+1,651/+1,773/+2,079` > 寒玉心经 `+1,051/+1,129/+1,324` > 惊鸿掠雪步 `+791/+850/+996` > 基本内功 `+787/+845/+991` > 基本剑法 `+551/+591/+693` > 基本轻功 `+236/+253/+297` > 基本招架 `+157/+169/+198`）；不等级压测（`惊鸿175/寒梅195/寒玉190/基内200`, `int=24`）实测 `寒梅 +1,715 > 寒玉 +1,051 > 基内 +847 > 惊鸿 +704 > 基剑 +571`，彻底根除轻功反超主剑 | **PASS** |
| **老档兼容、PRNG 与单测矩阵**（`§4.1, §5.1-5.2`） | `save.ts:L319-321, L482-490` 3 可选字段严格校验、`encodeSaveCode` 浅拷贝省略 `0` 不污染入参；`v104:L289` 精确校准 `700 -> 680`（`0` 断言削弱）；`v113` 完整落实 `12/12` 组回归断言（含 4 模式培养 `Xoshiro128**` 比特等价、`9` 掌门 `Lv 240..254` 零倒跌、`Lv 1..255` 跨派追赶 `effort` 零击穿与 `N = 6..200` `EXP/合` 递减） | **PASS** |

---

## 三、跨 17 份引擎文件 `OPT-113-01..07c` 纯等价瘦身逐文件逐行审计

重点防范 `v1.1.2` 曾出现的文案错字（如 `自身自定身`）、标点空格缺失、括号错位、`falsy` 误删与语义暗改，PM 对 `git diff main -- packages/engine/src` 全部 **`2,580` 行补丁**逐文件核验如下：

| # | 文件 | 瘦身改动内容 | 文案/标点/括号/语义等价核验结果 | 判定 |
| :-: | :--- | :--- | :--- | :---: |
| 1 | `combat.ts` | `clamp01`、`gmFloor`、简化 `mGlance`/`mPen` 冗余 `Math.min`、`phantomDodge: phantomEvaBonus > 0`、`stunKey` 泛型、`fmtTargetHp`/`fmtMeta`/`fpTag`、`computeActualSelfHpCost` 导出、`joinBeatSpansWithNewlines` `flatMap`、`runMultiHitLoop` 前缀、`roundsFought += 1` 上提、`tickCooldowns` `for..in`、`okCombat` | 逐字核对 `runMultiHitLoop` 敌我 **`'余震 -'`（含空格）vs `'余震-'`（无空格）** 100% 保留；`applyMoveStatusesAndStuns` 保持 **`敌自定身` / `自身定身`** 无叠字；`fmtTargetHp(state, c, isP)` 敌我方向与 `isPlayerHit = !isP` 严格对齐；`emitMultiHitActiveSummary` 保留 `'剩 '` vs `'你剩 '`；`resolveCombatUseItemInPlace` 保留 `'现血 '` / `'现内 '`；`phantomDodge` 公共接口保留 | **PASS** |
| 2 | `state-types.ts` | 新增 3 可选字段 | 无瘦身变动，类型精确 | **PASS** |
| 3 | `save.ts` | `L91` `!isNonNegInt(version) \|\| version < 1`、`isFiniteNumber`/`isNonNegInt` 去冗余 `typeof`、`.split(' ')`、`reconcileStateWithRegistry` 局部 `p` 与 `isUnaffiliatedSect` | 遵从 `V113-SPEC-ENG-P1-03` **未合入**增胖的 `optKeys`；`!isUnaffiliatedSect(p.sectId, reg)` 与原 `p.sectId !== null && p.sectId !== reg.naming.unaffiliated_sect_id` 严格等价；`ENGINE_VERSION` 保持 `'1.1.2'` | **PASS** |
| 4 | `stats.ts` | `hasCrossSectCatchup`（复用 `MASTERY_CATS`）、`isUnaffiliatedSect`、`isParryWeaponMatched`、直调 `reg.getBasicSkillForSlot(slot, weaponType)`、`computeMaxFpPlus` | 遵从 `V113-SPEC-ENG-P1-03` **未抽提**增胖的 `'（点「自动配招」可一键修正）。'` 常量；全部提示语零改动 | **PASS** |
| 5 | `cultivation.ts` | `catchupFlag` 复用 `hasCrossSectCatchup`、`findLivingStaticRoomNpc`、`hasInventoryItem`、`stripTrailingPunctuation`、`getLiteracyHintInfo`、`isUnaffiliatedSect` | 遵从 `V113-SPEC-ENG-P1-02` **未碰 `L754`**；`prepareStudyManualLevel` 与 `selectInventoryTextList` 共用 `getLiteracyHintInfo`，逗号/括号/提示词逐字一致；`F_CATCHUP = 32` 保留在 `prepare*Level()` 内 0 PRNG 漂移 | **PASS** |
| 6 | `formulas.ts` | 导出 `computeMaxFpPlus`；`L24/L35/L69` 用 `clampInt` | 遵从 `V113-SPEC-ENG-P1-02` **未碰 `L169`**；3 处整数钳制严格等价 | **PASS** |
| 7 | `auto.ts` | 复用 `computeActualSelfHpCost`、`computeMaxFpPlus`、`isParryWeaponMatched`、`reg.getBasicSkillForSlot` | AI 选招与自损血预测公式 100% 比特等价 | **PASS** |
| 8 | `queries.ts` | 抽 `dis` / `opt` / `mkConfirm` / `plusTag`；复用 `isOnlyPoisonStatus`、`unpackPairs`、`computeMaxFpPlus`、`getLiteracyHintInfo`、`isUnaffiliatedSect`；合并 `L1654` & `L1826` 引导句模板 | **全量审计全部 `13` 处 `opt({...})` 调用点**：入参均为字符串、对象或已判 `length > 0` 的非空数组，**`0` 处数字 `0`/布尔 `false` 误删隐患**；逐字核对 `L424` `unpackPairs`、`L1654` 悬赏领赏 3 分支与 `L1826` 学内功 2 分支（含 `'即可'` 有无），全部逐字符一致 | **PASS** |
| 9 | `effects.ts` | 导出 `hasInventoryItem` / `isOnlyPoisonStatus`；`energyMax` 合并 `fp`/`mp` 上界；`??=`；删单行包装 `resolveMaxStatRef` | 全部恢复/清状态/结局事件逻辑与文案 100% 等价（附 `L602` 单行双 `else if` 极微排版备忘 `PM-W1-P2-02`） | **PASS** |
| 10 | `engine.ts` | `SET_FP_PLUS / SET_MP_PLUS` 复用 `computeMaxFpPlus` | 严格等价 | **PASS** |
| 11 | `bounty.ts` | `findLivingStaticRoomNpc`、`okNotice`、局部 `const p` | 逐项核对 3 处 `okNotice` 的事件类型（`SYSTEM_NOTICE` vs `STAT_CHANGED`）、span `kind`（`emphasis` vs `plain`）与日志文案，100% 一致 | **PASS** |
| 12 | `forge.ts` | `findLivingStaticRoomNpc`、`okNotice`、`lastIdx`、局部 `const p` | 逐项核对 4 处 `okNotice`（含 `reforgeCustomWeaponInPlace` 第 5 参独立 `logLine` 与 `keep_old` `'plain'`），100% 一致 | **PASS** |
| 13 | `clock.ts` | `formatIdleDurationZh` 三段拼装、`sanitizeCarry`、`computeIdleTick` 循环化、`Number.isFinite` 清理 | 核验 `sec >= 60` 全部 `(d, h, m)` 7 种非全零组合，输出逐字符一致；`Number.isFinite(undefined) === false` 等价 | **PASS** |
| 14 | `batch.ts` | 复用 `stripTrailingPunctuation`、局部 `const p` | 逐字等价，0 行为变化 | **PASS** |
| 15 | `conditions.ts` | 抽取共享 `findLivingStaticRoomNpc` | 与原 4 处内联判空逻辑 100% 一致 | **PASS** |
| 16 | `state-utils.ts` | 抽取共享 `okNotice` | 默认 `events`/`kind='emphasis'`/`logLine=msg` 与 `createNoticeBlock` 兼容无漂移 | **PASS** |
| 17 | `formatter.ts` | `formatDialogueChoicesBlock` 内联条件展开 | 严格等价 | **PASS** |

---

## 四、非阻断 P2 备忘（`P0=0, P1=0, P2=2`）

1. **`PM-W1-P2-01`（`packages/engine/tests/v113-combat-settlement-and-proficiency.test.ts:L163-L216`，非阻断）**：Test `1a` 测斩杀溢出截齐时先将 `directDamageDealt` 置 `0` 再令 `enemyHp = 10` 被打 `>30` 伤击杀，随后调用合成夹具比对 `10` 与 `680`；若后续顺手强化，可在击杀前预置 `directDamageDealt: 670`（距周教头满血 `680` 差 `10`）并直接断言 E2E 战后 `res.nextState.player.exp - s.player.exp === exact.expGain`（注：当前引擎 `combat.ts:L1468` `preHp - c.enemyHp` 与 Test `1b` 已从源码与运行时双证溢出截齐无误，不阻断签收）。
2. **`PM-W1-P2-02`（`packages/engine/src/effects.ts:L602`，非阻断）**：`else if (k === 'mp') ...; else if (k === 'food') ...;` 两分支并排单行（ESLint `0` errors / `0` warnings，语义 100% 正确，纯可读性微瑕，不影响签收）。

---

## 五、终审签字

- **签字决定**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**
- **PM 放行意见**：`v1.1.3` Wave 1 在需求对齐度、Spec v1.1 逐字忠实度、用户 `21:02` 白沉霜截图体验复盘、跨 `17` 份引擎文件纯等价瘦身零漂移、包体门禁（`184,106 B <= 184,120 B < 184,320 B`）、`/ws` 规范与 `v1.1.4` 磁盘零干扰各方面均高质量达标。待 `v113-cr-eng`、`v113-cr-adversarial` 与 `v113-fuzz-verifier` 齐签 PASS 后，即可推进 `/ws seal` 并直入 Wave 3 `v1.1.3` 发布封版。
