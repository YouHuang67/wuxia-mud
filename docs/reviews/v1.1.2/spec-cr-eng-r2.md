# `v1.1.2` 冻结规格设计书（`v112-design-spec.md`）工程、数值与包体预算 R2 交叉审查报告

- **审查角色**：`v111-cr-eng`（独立工程架构 / 数值状态机 / PRNG 与包体红线审查员，严格只读全部产品源码与 YAML）
- **审查对象**：[v112-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/v112-design-spec.md)（`#972`，对照 `#969` [cr-math-progression-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-math-progression-r1.md) 全部 `3×P0 + 4×P1 + 6×P2` 与已上线基线 **`v1.1.1 main @ 131ea86`** 一手源码）
- **R2 初审结论（`#1007`）**：`SPEC-SIGN-OFF: REQUEST CHANGES (P0=0, P1=3, P2=2)`
- **R2.1 终审签字（对照 Spec v1.1 `#1009`）**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 1. 总体审查结论

`v112-design-spec.md`（`#972`）已**100% 完整吸收** `#969` 提出的全部 `3×P0 + 4×P1 + 6×P2` 核心数学与反漏洞裁决，整体架构清晰、零新持久化字段、零 `anping-demo` 扰动、PRNG 与 10 年溢出红线均经严密验算通过。

但对照已正式上线发版的 **`v1.1.1 main @ 131ea86`** 一手源码与真实产物基线（**`code_gzip9 = 183,791 B`**）逐行反证后，检出 **`3` 项需在立项写码前修正的 `P1` 规格缺口**（若不先修订将直接导致 Wave 1 既有单测挂红、公式实现歧义或合流包体逼近 `184,320 B` 硬墙）以及 `2` 项 `P2` 精修项；三项 `P1` 均只需修订规格书文本（约 20 行）即可快速转签 `PASS`。

---

## 2. `#969` 全部 `3×P0 + 4×P1 + 6×P2` 闭环逐项验真表

| `#969` 原编号 | 规格书落点 | 对照 `main @ 131ea86` 一手复核结论 | 状态 |
| :--- | :--- | :--- | :---: |
| `V112-MATH-P0-01` | `§3.3`（`L171-194`） | 废除 `M_breadth`；`expMult = min(2.50, mf * mi_exp)`、`potMult = min(2.95, mf * mi_pot * (1 + idlePotPct/100))`；一手手算 `r_eff = 51.0` 时 `basePot = 93,629.475`、`potPerHour = round(93,629.475 * 2.95) = 276,207`、`276,207 * 315,360,000 = 8.7105e13 < MAX_SAFE_INTEGER / 100 (9.0072e13)`，余 `+9,409/h`；`expPerHour` 峰顶 `216,168/h` 亦严格安全 | **VERIFIED** |
| `V112-MATH-P0-02` | `§3.5`（`L251-261`） | `tierLv = Math.max(10, expLv, bestComp * Math.cbrt(scale))` 阶数精确对齐；`bounty.ts:L57` 与 `L226` 同步扩至 `382`，复核 `buildBountyTargetNpc:L65-66`：`pairedBasicLv = 255` + `pairedSpecialLv = 382 - 127 = 255` 精确无越界；核查 `save.ts:L266` 仅校验 `isFiniteNumber`，无 `<= 300` 硬拦截 | **VERIFIED** |
| `V112-MATH-P0-03` | `§3.1 / §3.3 / §3.5` | 唯一消费 `computeCrossSectMastery()`；`clock.ts` 以 `intForExp = Math.max(0, d.int - d.mastery.int)` 隔离经验悟性，`expPerHour` / `goldPerHour` / `bounty.rewardExp` / `bounty.rewardGold` 严格 `0%` 多修膨胀 | **VERIFIED** |
| `V112-MATH-P1-01` | `§3.4`（`L206-228`） | `enemyRating >= 200 && playerRating > enemyRating` 的 `winMult` 与 `gmRef` 对称作用于 `duel` 与 `spar`；`P=200->201` 过渡平滑，`sparBaseWinExp = round(duelWinExp * 0.55) < duelWinExp` 恒成立，且 `P=200 vs E=8` 保持 `=== 2` | **VERIFIED** |
| `V112-MATH-P1-02` | `§3.7`（`L303-316`） | 核查 `save.ts:L564-576,L707` 与 `stats.ts:L350-358`：`decodeSaveCode`（`WXM1`）与 `deserializeSaveEnvelope` 均保留老档原始 `player.fullHp` 直至 `reconcileStateWithRegistry`，前置 `if (oldFullHp > 0 && next.activeCombat === null) applyFullHpGrowth(next, oldFullHp, reg)` 对双轨存档均 0 假内伤且不治疗战斗中/真实带伤存档；其余 6 处成长路径（`cultivation`/`combat`/`effects`/`batch`/`clock`）均已调 `applyFullHpGrowth` | **VERIFIED** |
| `V112-MATH-P1-03` | `§1.2 RL-07 / §6.1` | 已去重并压至 `<= +450 B`，但锚定基线仍写 `<= 183,700 B`，而 **`v1.1.1 main @ 131ea86` 终版实测为 `183,791 B`**（仅余 `+528 B`），需升级等价瘦身为硬条款 | **NEEDS UPDATE（见 P1-03）** |
| `V112-MATH-P1-04` | `§3.6`（`L272-301`） | 统一 `+35%`（`Math.floor((baseGain * 135) / 100)`）；`F_CATCHUP = 32` 写入 `LevelStepPrep` `flags` 由四模式 `prepare*Level()` 每级重算，严禁外提；实核 `cultivation.ts:L102-188` 每突破必跳出内层 `do...while` 并在下轮重调 `prepareLevel()`，`Xoshiro128**` 100% 比特等价 | **VERIFIED** |
| `V112-MATH-P2-01..06` | `§3.2 / §3.3 / §3.4 / §5.3 / §7.2` | 方案 A 零破坏 `v105:L621`；`realmIndex` 锁整数 `0..49`；`activePotPct` 仅乘动态决斗项；三性别满修与 `Gate-M5E @ Lv 255` 齐备；`computeFullFp` 第 5 参需补正 `MAX_ENERGY` 钳制与 `fpKfLv <= 0` 口径 | **PARTIAL（见 P1-02 / P2-01）** |

---

## 3. 新检出规格修订清单（`P0=0, P1=3, P2=2`）

### [P1] `V112-SPEC-ENG-P1-01`：`§7.1.2` 漏列 2 条在 `§4.1`（`245 -> 255`）下必然失败的既有 `v1011` 单测断言

- **定位**：`v112-design-spec.md:L434-436`（对照 `packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts:L255-261, L312-322`）
- **实证**：
  - `§7.1.2` 声称既有单测同步清单「严格仅 1 处 2 行常量断言（`v105:L443-444`）……其余既有全部单测（含 `v1011` 批量等价）须 100% 原样零改动通过」；
  - 一手检查 `v1011-batch-and-combat-accuracy.test.ts`：
    1. **`L261`**：`s240`（`exp = 10,000,000`, `potential = 5,000,000`）向玄微真人（`npc_p2_yuntai_xuanwei`）执行 `learn until_stop` 并硬断言 `expect(res245.nextState.player.skills['skill_xuanzhen_liangyi_sword']?.level).toBe(245);`；
    2. **`L322`**：`sManFull`（`exp = 10,000,000`, `potential = 5,000,000`）研读 `item_manual_pojun_fist` 执行 `STUDY_MANUAL until_stop` 并硬断言 `expect(manFull.nextState.player.skills['skill_xiaoyao_pojun_fist']?.level).toBe(245);`；
  - 一旦按 `§4.1` 将玄微真人核心武学与 `item_manual_pojun_fist` 上限延至 `255`，上述 2 条断言将必然升至 `255` 而 FAIL。
- **修订要求**：在 `§7.1.2` 既有单测同步清单中显式补列 `packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts:L261` 与 `L322`（`245 -> 255`），避免 Wave 1 实装期出现规格与单测冲突。

---

### [P1] `V112-SPEC-ENG-P1-02`：`§3.2` `computeFullFp` 口径自相矛盾且遗漏 `MAX_ENERGY` 上限钳制

- **定位**：`v112-design-spec.md:L145`（对照 `packages/engine/src/formulas.ts:L28-34`）
- **实证**：
  - 现网 `formulas.ts:L28-34` 为：
    ```ts
    export function computeFullFp(fpKfLv: number, exp: number, age: number, baseBon: number): number {
      const ageTerm = (Math.min(Math.max(Math.floor(age), 14), 60) - 14) * Math.max(0, baseBon);
      const raw = Math.max(0, fpKfLv) * 10 + Math.floor(Math.max(0, exp) / 1000) + ageTerm;
      return clampInt(raw, 0, MAX_ENERGY);
    }
    export const computeFullMp = computeFullFp;
    ```
  - 规格 `L145` 所写「当 `fpKfLv <= 0` 时仍返回 `0`……当既有基础内力上限 `baseFullFp > 0` 时，返回 `baseFullFp + Math.max(0, Math.floor(masteryFpBonus))`」存在两处工程隐患：
    1. 现网 `fpKfLv <= 0` 并**不**返回 `0`（`exp >= 1000` 或 `age > 14` 时 `raw > 0`，且 `computeFullMp` 直接复用该函数），按字面改为返回 `0` 将改变既有 `computeFullFp / computeFullMp` 行为；
    2. 在 `baseFullFp`（已 `clampInt`）之后再做 `+ masteryFpBonus`，将绕过 `MAX_ENERGY = 65535` 硬上限。
- **修订要求**：将 `§3.2` 精确公式锁死为：
  ```ts
  const bonus = fpKfLv > 0 ? Math.max(0, Math.floor(masteryFpBonus)) : 0;
  return clampInt(raw + bonus, 0, MAX_ENERGY);
  ```
  如此 100% 兼容全部现有 4 参调用与 `computeFullMp`，同时严守 `<= 65535` 上限且 `fpKfLv <= 0` 绝不虚增内限。

---

### [P1] `V112-SPEC-ENG-P1-03`：`§1.2 RL-07` 与 `§6.1` 包体预算仍锚定未上线假设 `<= 183,700 B`，与 `v1.1.1` 终版实测 `183,791 B` 存在 `+91 B` 偏差导致安全垫仅剩 `+78 B`

- **定位**：`v112-design-spec.md:L41, L393-403`
- **实证**：
  - 已发版 `v1.1.1 main @ 131ea86` 实测 `code_gzip9 = 183,791 B`（JS `179,507 B` + CSS `4,284 B`），距 `< 184,320 B` 硬门禁实际可用净空间仅 **`+528 B`**；
  - 规格 `§6.1` 预算合计 `<= +450 B`（分项 `165 + 150 + 45 + 80 = 440 B`），叠加后达 **`184,241 B`**，距 `184,320 B` 仅剩 **`+78 B`**，实装期极易在 Wave 2 UI 或 R2 返修中直接击穿红线。
- **修订要求**：
  1. 将 `§1.2 RL-07` 与 `§6.1` 基线硬锚定更新为 **`v1.1.1 main @ 131ea86 = 183,791 B`**（硬上限 `< 184,320 B`，实余 `+528 B`）；
  2. 将「随 Wave 1 / Wave 2 附带 **`>= -180 B`** 纯等价瘦身（例如将 `deriveSkillTier` 上移 `stats.ts` 消除重复/循环依赖、复用引擎与前端公用紧凑工具）」由条件语句升级为**硬性必做条款**，将 `v1.1.2` 净增量压至 **`<= +260 B`**，锁定最终 `code_gzip9 <= 184,050 B`（保持 `>= +270 B` 安全缓冲）。

---

### [P2] `V112-SPEC-ENG-P2-01`：对齐 `v1.1.1 main @ 131ea86` 行号、表值与 `deriveSkillTier` 归属（非阻断）

- **定位**：`v112-design-spec.md:L65, L104, L189, L369-372`
- **明细**：
  1. 更新 `v1.1.1` Wave 2 完结后的精确行号：`PureTextOverlaySheet.tsx` `L441 -> L444`（`computeFullFp`）、`L306 -> L308`（`char-sect-passives`）、`L417 -> L419`（`skills-list-header`）；`gameStore.ts` `L280-288 -> L270-278`（`formatIdleRateSummary`）；
  2. `§3.3` 表 `L189` `v105 sMax` 实际装配 `skill_bagua_zhenyue_force`（`0.25` 内功而非 `0.30`），精确值为 `expMult = 2.4276 / potPerHour = 208,839 / expPerHour = 191,794`（仍稳过 `> 170k / > 150k`）；
  3. `§3.1 (L104)` 建议直接定案将 `deriveSkillTier`（仅依赖 `SkillDef`）迁入 `stats.ts` 并由 `queries.ts` `export { deriveSkillTier } from './stats.js'`，彻底杜绝循环依赖并节省约 `40~60 B` 代码体积。

---

### [P2] `V112-SPEC-ENG-P2-02`：`formatIdleRateSummary` 未装内功时防止 `· 博采+X%` 出现孤立前导中点（非阻断）

- **定位**：`v112-design-spec.md:L372-373`（对照 `apps/mobile-web/src/store/gameStore.ts:L270-278`）
- **明细**：当多修玩家卸空门派内功（`hasActiveSectForce === false`，`forceTag === ''`）且 `rates.masteryPotPct > 0` 时，括号内应以非空数组 `join(' · ')` 拼装 `[forceTag, rates.masteryPotPct > 0 && '博采+X%', capTag, ageTag]`，确保不会输出 `（· 博采+23% · 离线不限时）` 的孤立前导中点。

---

## 4. 签字决定

- **签字决定**：**`SPEC-SIGN-OFF: REQUEST CHANGES (P0=0, P1=3, P2=2)`**
- **转签条件**：`v111-pm-controller` 在 `v112-design-spec.md` 完成上述 `3×P1`（补列 `v1011:L261,L322`、锁定 `computeFullFp` `clampInt(raw + bonus, 0, MAX_ENERGY)`、锚定 `183,791 B` 并固化 `-180 B` 配套瘦身硬预算）与 `2×P2` 文本微调后，本审查员可即刻复核转签 `PASS`。

---

## 5. R2.1 复核与最终签字（对照 Spec v1.1 `#1009`）

经逐行复核修订后的 [v112-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/v112-design-spec.md)（Spec v1.1）与新建总控台账 [v112-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/v112-control-ledger.md)，本轮全部 `3×P1 + 2×P2` 与 `#1006` 备忘已 **100% 精准闭环**：

| 缺陷 / 备忘编号 | Spec v1.1 精准落点 | 复核结论 |
| :--- | :--- | :---: |
| `V112-SPEC-ENG-P1-01` | `§7.1.2`（`L448-451`） | 已补列 `v1011-batch-and-combat-accuracy.test.ts:L261,L322`（`245 -> 255`），构成精确 2 文件 4 行同步清单 | **CLOSED** |
| `V112-SPEC-ENG-P1-02` | `§3.2`（`L137-155`） | 已锁定 `const bonus = fpKfLv > 0 ? Math.max(0, Math.floor(masteryFpBonus)) : 0; return clampInt(raw + bonus, 0, MAX_ENERGY);`，兼顾 `computeFullMp` 与 `65535` 钳制 | **CLOSED** |
| `V112-SPEC-ENG-P1-03` | `§1.2 RL-07`（`L41`）、`§6.1`（`L403-416`）与总控台账 `§3` | 已硬锚定 `main @ 131ea86 = 183,791 B`，固化随 Wave 1/2 必做 `>= -180 B` 等价瘦身，锁死 Wave 1 `<= 183,990 B`、全量合流 `<= 184,050 B < 184,320 B`（余 `>= +270 B`） | **CLOSED** |
| `V112-SPEC-ENG-P2-01..02` & `#1006` 备忘 | `§3.1`（`L108`）、`§3.3`（`L198`）、`§5.1-5.2`（`L364-383`） | `deriveSkillTier` 上移 `stats.ts`、`v105 sMax` 实值（`208,839 / 191,794`）、`PureTextOverlaySheet`（`L308/L419/L444`）与 `gameStore`（`L270-278`）精确行号、`masteryLines.length > 0` 护栏及 `formatIdleRateSummary` 非空 `join(' · ')` 均已逐条落地 | **CLOSED** |

- **最终签字决定**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**
- `v1.1.2` Spec v1.1 现已达成 Domain (`#1006`) 与 Engineering (`R2.1`) 双签 PASS，正式具备解锁 Wave 1 引擎与内容开发条件。
