# `v1.1.3` 冻结规格设计书（`v113-design-spec.md`）工程架构、序列化、PRNG 与包体红线独立审查报告

- **审查角色**：`v113-cr-eng`（独立工程架构、序列化、PRNG 与包体红线交叉审查员；严格只读全部产品源码、测试与 YAML）
- **审查对象**：
  - [v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md)（`#1066`，Spec v1.0 冻结候选版）
  - [v113-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-control-ledger.md)
  - 对照基线：`v1.1.2` `main @ a0724cd`（`packages/engine/src/{combat,state-types,save,stats,cultivation,auto,formulas,queries}.ts`、`packages/content-schema/src/registry.ts`、全仓 `55` 份既有单测、`wuxia-world.bundle.json` 与 `apps/mobile-web/dist-pwa/assets/index-DfpP0wik.js` 实测基线 `code_gzip9 = 183,966 B`）
- **R1 初审结论（`#1076`）**：`SPEC-SIGN-OFF: REQUEST CHANGES (P0=0, P1=3, P2=3)`
- **R2 终审签字（对照 Spec v1.1 `#1079`）**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 1. 总体审查结论

`v113-design-spec.md`（Spec v1.0）整体架构清晰，PM 收敛的 `SEAM-01..06` 解决了双轨核心接缝：`addTrackedDamage` 对全仓敌方扣血路径的纳入与排除完整准确、`enemyAttacksEndured` 记账位与 `?? 0`（严禁回退 `roundsFought`）无漏洞、`addForceUseWeight(..., fpSpent)` 单一入口完整覆盖普攻加力/招架加力/绝招耗内/战中吸气、`SaveEnvelope v1` / `WXM1` 100% 向后兼容、战斗结算纯闭式 `0` RNG 消耗且 `hasCrossSectCatchup` 上移 `stats.ts` 后对 `cultivation.ts` 四模式 `Xoshiro128**` 保持 100% 比特等价；经全量运行 `v104`/`v105`/`v106`/`v108`/`v110`/`v112`（含 `540` 组合矩阵、`v104` E2E 种子 `10411/10412` 及 `v112` `P4` 40-seed 悬赏区段）复算证实，全仓 `55` 份单测中确实**仅有 `v104:L289` 1 处夹具（`700 -> 680`）需校准**，`786` 场平衡门禁 `0` 扰动。

但在逐行对照 `main @ a0724cd` 源码、在 `Ubuntu-24.04`（Node `v22.22.3`）上实跑 Spec v1.0 闭式代码并直接在真实生产包 `index-DfpP0wik.js` 上执行 `zlib(9)` 一手实测后，检出 **`3` 项需在立项写码前修订的 `P1` 规格缺陷**（以及 `3` 项非阻断 `P2` 精度/边界备忘）：

1. **`P1-01`（公式封顶击穿）**：`§3.3 L312-314` 将战中同系触类旁通 `+35%` 放在 `tier === 'effort'` 封顶之后且仅按 `capNorm` 钳制，实测导致跨派副功在 `5` 合未破防时涨至 **`+27`**（击穿 `<= 20` 硬顶）、在 `15` 合未破防时涨至 **`1.07%`**（击穿 `<= 0.8%` 硬顶）；
2. **`P1-02`（必做瘦身条款语义/接口隐患）**：`OPT-113-06` 所列 `formulas.ts:L169` 与 `clampInt` **不等价**（当 `attackerFpPlus < 0` 或非整数时返回负值/浮点 `fpSpent`），且 `OPT-113-02` 省略了“仅删局部布尔、保留 `CombatStatusSummary.phantomDodge` 返回字段”的关键限定，按字面实现将破坏公共接口与 2 份既有集成测试；
3. **`P1-03`（`code_gzip9` 包体账本失真与硬红线穿顶风险）**：在 `index-DfpP0wik.js` 上按 1 字符压缩实测，Spec v1.0 合并原始净增实际为 **`~+595 ~ +615 B`**（高于规格估算 `+470 ~ +530 B`），而 `OPT-113-05`（`-30 ~ -45 B`）相对 `a0724cd` 属**重复计账（实际 `~0 B`）**、`OPT-113-03` `optKeys` 实测 **`+14 B` 反向增胖**、`OPT-113-04` 提示后缀抽常量实测 **`+16 B` 反向增胖**。剔除无效与不安全项后 `OPT-113-01..06` 真实可兑现瘦身仅约 **`-165 ~ -185 B`**，净增约 `+415 ~ +450 B`（`code_gzip9 ≈ 184,381 ~ 184,416 B`），**将直接击穿 `< 184,320 B` 硬红线**，必须在 Spec 中把 `>= -450 B` 真实净瘦身池与 `OPT-113-07` 升级为一等必做条款。

上述 3 项 `P1` 均为精准的规格修订（且 `P1-01` 的修复方案同时还能额外省出 `~15~20 B`），修订后可即刻复核转签 `PASS`。

---

## 2. 四大审查维度逐项一手核验总表

| 审查维度 | 对照一手源码与实测证据 | 核验结论 | 状态 |
| :--- | :--- | :--- | :---: |
| **1. `addTrackedDamage` 全路径与排重** | 全仓检索 `c.enemyHp` 全部 6 处写点：[combat.ts:L1352](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1352)（招架余震）、[L1392](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1392)（直伤，覆盖普攻/1 段/多段每击）、[L2188](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2188)（回合末敌毒发 DOT）、[L1426](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1426)（敌吸血回血，不倒扣）、[L1722](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1722)（敌 `self_hp_cost_pct` 自损，严禁记账）、[L2267](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2267)（初始化）。`c.enemyFullHp` 仅在 [L2269](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2269) 写入一次，6 处退出路径（`L2111/L2127/L2138/L2147/L2155/L2218/L2612/L2635/L2665`）均传入不可变 `c.enemyFullHp`；`fullEnemyHp = Math.max(1, ...)` 防除零。`injMode === 'enhanced'` 内伤压低 `enemyMaxHp` 时 `preHp - c.enemyHp` 仍准确等于真实扣血且对无回血怪恒 `<= enemyFullHp`。 | 无遗漏扣血路径，溢出截齐、敌自损排除与分母锁死完整严密；附 `P2-02` 畸形低值防御微调建议 | **PASS (附 P2-02)** |
| **1b. `enemyAttacksEndured`、`fpSpent` 与免回合 `playerActions`** | `resolveSingleStrikeCore`（[combat.ts:L1235-L1240](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1235-L1240)）仅被 `executeSingleStrike`（普攻/1 段绝招）与 `runMultiHitLoop`（多段活体守卫 `p.hp > 0` 内）调用，`!isP` 精确覆盖敌方普攻/1 段/多段每击（含命中/招架/闪避），严格排除敌定身跳过（`L1959`）与敌 0 段架势（`L1841`）。`addForceUseWeight(..., fpSpent)` 统一接入 `L531`（普攻加力/招架半耗）、`L552`（绝招 `fp_cost + strikeFp`，闪避时 `strikeFp=0`）与 `L2503`（吸气 `spentFp`），`usedSkills` 权重与 `v105:L510-L547` 100% 等价。全仓 52 招绝招普查显示 `hits=0 && consumes_turn=false` 共 14 招，其中 13 招为纯自增益，仅 `act_xuanying_miyan`（迷烟障目）对敌施毒（见 `P2-02`）。 | 计数位置、耗内全口径与防空转收口准确；0 RNG 新增 | **PASS (附 P2-02)** |
| **2. `SaveEnvelope v1` / `WXM1` 兼容与校验** | 对照 [save.ts:L314-L321](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L314-L321)、[L470-L486](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L470-L486) 与 [L621-L630](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L621-L630)：`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变；3 个新字段均为可选，`isOpt(..., isNonNegNum/isNonNegInt)` 准确放行老档 `undefined` 并拒绝负值/`NaN`/`Infinity`/`null`/浮点受击；`encodeSaveCode` 浅拷贝 `ac.growthTrack` 后删 falsy 键（不污染入参状态），非战斗 `WXM1` 严格 `0 B` 增量；结算读取 `t.enemyAttacksEndured ?? 0` 绝不回退 `roundsFought`，`reconcileStateWithRegistry` 仅修剪 `usedSkills` 未知 ID 不破坏 3 新字段。 | 100% 无损兼容老档与 `WXM1` 往返 | **PASS** |
| **3. `hasCrossSectCatchup`、PRNG 与 `OPT-113-01..07` 包体门禁** | `hasCrossSectCatchup` 与 [cultivation.ts:L66-L80](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L66-L80) `catchupFlag` 逻辑比特等价，留在四模式 `prepare*Level()` 内（`L493/L538/L566/L1152`）对 `Xoshiro128**` 零漂移；但在 `combat.ts` 中将 `+35%` 放在 `effort` 封顶后触发 **`P1-01`**。`OPT-113-01`（含 5 处 `roundsFought += 1` 合并与 `computeActualSelfHpCost` 导出复用）100% 等价；但 `OPT-113-02/06` 存在 **`P1-02`** 语义/接口隐患，且 `§4.2` 包体账本与 `OPT-113-03/04/05/06` 存在 **`P1-03`** 真实测算倒挂。 | 存在 `3×P1` 阻断项与 `P2-01` 行号/TS 类型微调 | **REQUEST CHANGES** |
| **4. 全仓 55 份既有单测与 786 场平衡门禁** | 在 WSL 用 `tsx` 按 Spec v1.0 逐行复算验证：`v104` S1a/S1b/S2/S3（`95/90` 仅增 `+0.077%`，`round(76.059)=76`）/S4/S5/S7/S8a/S8b/S8c 及 E2E 种子 `10411`（5 合）/ `10412`（4 行动 3 受击，截齐后 `90/90` 严格 `76/49`）全绿，仅 `v104:L289`（`700 -> 680`）需校准；`v105` 与 `v108` `540` 组矩阵 `0` 违规；`v112` `spar < duel`、`spar250 > spar200`、`stompRes=500`、`g250(970) > g30(28)*9`、`eff250 <= 20`、`bully250=0` 及 `P4` 40-seed 悬赏潜能（`Lv 100/150/200/240` 为 `7.51 / 7.59 / 8.55 / 9.57`，稳居 `[5.5, 12.5]`）全部通过；`786` 场平衡 `0` 扰动。 | 确无遗漏的既有必挂单测（附 `P2-03` 数值对账备忘） | **PASS** |

---

## 3. 检出规格缺陷分级清单（`P0=0, P1=3, P2=3`）

### [P1] `V113-SPEC-ENG-P1-01`：`§3.3` 战中 `hasCrossSectCatchup` `+35%` 置于 `effort` 封顶之后且仅按 `capNorm` 钳制，击穿 `effort` 硬上限

- **定位**：[v113-design-spec.md:L298-L314](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L298-L314)（关联 `RL-113-04` 与 `§5.2 #10`）
- **一手反证**：
  - 规格 `L299-L314` 先在 `tier === 'effort'` 分支将 `baseGain` 封顶于 `<= 20`（短战）或 `<= floor(threshold * 0.008)`（长战），随后在 `L312-L314` 无区分地执行：
    ```ts
    if (baseGain > 0 && hasCrossSectCatchup(p, def, oldLevel, reg)) {
      baseGain = Math.min(capNorm, Math.floor((baseGain * 135) / 100));
    }
    ```
  - 在 WSL 用 `tsx` 按该段源码实跑（跨派玩家持有 `skill_xuanzhen_liangyi_sword Lv 200` + `skill_lingxue_hanmei_sword Lv 100` 切磋 `白沉霜` 未破防）：
    1. `5` 合 `effort`（`effEx = 5 < 8`）：`baseGain` 先被 `effort` 钳至 `20`，经 `L313` 放大并仅受 `capNorm (4,594)` 约束，最终得 **`gain = 27`**（直接击穿 `<= 20` 硬顶 `+35%`！仅因 `v112:L527` 夹具为单派 `multi = false` 才未被单测拦住）；
    2. `15` 合 `effort`（`effEx = 15 >= 8`，`T(100) = 10,201`）：`effort` 封顶为 `floor(10201 * 0.008) = 81`，经 `L313` 放大后得 **`gain = 109`**（`1.07%`，击穿 `<= 0.8%` 硬顶 `+35%`！）。
- **修订要求**：先求当前档位唯一封顶 `cap`，再统一钳制基础收益与 `+35%` 追赶（此写法同时消除重复的 `rawG < 1` 分支——因 `cap >= 4 >= 1` 且 `rawG >= 0`，对全部档位严格等价，且**额外节省 `~15~20 B` `code_gzip9`**）：
  ```ts
  const cap =
    tier === 'effort'
      ? oldLevel > 30 && effEx >= 8 && (rSk >= 0.8 || isGmSk)
        ? Math.max(20, Math.floor(threshold * 0.008))
        : Math.max(4, Math.min(20, Math.floor(threshold * 0.08)))
      : Math.floor(threshold * 0.45) + 4;
  let baseGain = Math.min(cap, Math.max(rSk >= 0.5 ? 1 : 0, rawG));
  if (baseGain > 0 && hasCrossSectCatchup(p, def, oldLevel, reg)) {
    baseGain = Math.min(cap, Math.floor((baseGain * 135) / 100));
  }
  ```

---

### [P1] `V113-SPEC-ENG-P1-02`：`§4.2` 必做瘦身条款 `OPT-113-06` 含不等价 `clampInt` 替换，且 `OPT-113-02` 对 `phantomDodge` 表述有破坏公共接口风险

- **定位**：[v113-design-spec.md:L391, L395](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L391-L395)（对照 [formulas.ts:L15-L21, L169](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L15-L21)、[cultivation.ts:L754](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L754)、[combat.ts:L578, L608, L637, L1298](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L578-L642)）
- **一手反证**：
  1. **`OPT-113-06` 中的 `formulas.ts:L169` 不可替换为 `clampInt`**：
     - 现网 [formulas.ts:L169](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L169)（导出函数 `computePhysicalDamage` 内）为 `Math.min(Math.max(0, Math.floor(input.attackerFp)), Math.max(0, Math.floor(input.attackerFpPlus)))`；
     - 而 [formulas.ts:L15-L21](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L15-L21) `clampInt(value, min, max)` **不会**对 `max` 做 `>= 0` 钳制或 `Math.floor`：一旦传入 `attackerFp = 10, attackerFpPlus = -5`，`clampInt(10, 0, -5)` 返回 **`-5`**（负耗内！）；传入 `attackerFp = 20, attackerFpPlus = 10.7` 则返回 **`10.7`**（非整数耗内！）。
     - 同理，[cultivation.ts:L754](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L754)（导出函数 `computeMeditateBreakthroughSec`）原式未对 `addedQi - fillUsed` 做 `Math.floor`，改用 `clampInt` 既对直接传入小数的调用方不等价，又需为 `cultivation.ts` 新增 `clampInt` 导入（收益微弱）。
  2. **`OPT-113-02` 中 `summarizeCombatStatuses` `phantomDodge` 表述缺失关键限定**：
     - 规格 `L391` 写作「`summarizeCombatStatuses` 删除冗余布尔 `phantomDodge`」，丢失了上游 `SLIM-09` 的「仅删除**局部**布尔变量 `let phantomDodge = false`，返回值保留 `phantomDodge: phantomEvaBonus > 0`」；
     - `CombatStatusSummary.phantomDodge` 是公共导出字段，被 [combat.ts:L1298](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1298)、[auto.ts:L486](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L486)、[pack3-finale-integration.test.ts:L293](file:///D:/projects/wuxia-mud/packages/engine/tests/pack3-finale-integration.test.ts#L293) 与 [v100-full-hero-systems.test.ts:L517](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L517) 直接读取，若按字面删除字段将破坏公共接口与既有集成测试。
- **修订要求**：
  1. 在 `OPT-113-06` 中**删除 `formulas.ts:L169` 与 `cultivation.ts:L754`**，仅保留行为严格等价的 5 处整数站点（`formulas.ts:L24, L35, L69`、`combat.ts:L1188, L1408`；`cultivation.ts:L724` 仅在引入 `clampInt` 后实测 `gz9` 为负时采用）；
  2. 在 `OPT-113-02` 中明确锁定为「`summarizeCombatStatuses` 仅删除局部变量 `let phantomDodge = false`，返回对象保持 `phantomDodge: phantomEvaBonus > 0`（`CombatStatusSummary` 公共接口 0 变更）」。

---

### [P1] `V113-SPEC-ENG-P1-03`：`§4.2` `code_gzip9` 预算低估真实合流增量且 `OPT-113-03/04/05/06` 含反向增胖与重复计账项，存在击穿 `< 184,320 B` 硬红线风险

- **定位**：[v113-design-spec.md:L378-L399](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L378-L399) 与 [v113-control-ledger.md:L76](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-control-ledger.md#L76)
- **一手 `dist-pwa`（`index-DfpP0wik.js`，Node `v22.22.3` `zlib(9)`）实测证据**：
  1. **瘦身前双轨合流真实净增实测约 `+595 ~ +615 B`**（高于规格 `L383` 估算的 `+470 ~ +530 B` 约 `+90 ~ +120 B`）：
     - 按 1 字符压缩变量原地替换实测：轨道 A 结算核心 **`+196 B`**、轨道 B 武功进度核心（含 `P1-01` 统一 `cap` 与战中触类旁通）**`+240 B`**，两者合流实测 **`+433 B`**（交叉压缩仅 `-3 B`，远低于估算的 `-12% ~ -15%`）；
     - `save.ts`（3 可选字段校验 `+31 B` + `WXM1` 省略 `0` `+54 B`，合并实测 **`+74 B`**）；
     - `combat.ts` 记账钩子（`addTrackedDamage`、招架/直伤 `preHp` 截齐、毒伤 DOT、`enemyAttacksEndured`、`fpSpent`、免回合 `countsAction`）约 **`+92 ~ +105 B`**；
     - 为将 `183,966 B` 稳压至 **`<= 184,120 B`**（净增 `<= +154 B`），Wave 1 真实所需有效纯等价瘦身应为 **`>= -450 B`**（而非规格 `L384` 所写 `>= -350 B`）。
  2. **`OPT-113-01..06` 中存在 3 处实测无效/反向增胖项与 1 处重复计账**：
     - **`OPT-113-05`（宣称 `-30 ~ -45 B`）属相对基线的重复计账**：`main @ a0724cd` 仅在 `cultivation.ts` 存在 1 份 `catchupFlag`，将其上移至 `stats.ts` 相对 `a0724cd` 的净收益为 **`~0 B`**（轨道 B 的 `+37 B` 已按共享口径计算，不能在瘦身池再扣一次 `-30 ~ -45 B`）；仅当同步复用 [stats.ts:L52](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L52) 既有 `MASTERY_CATS` 将四分支改为 `!MASTERY_CATS.includes(cat)` 时，实测可得真实收益 **`-14 B`**；
     - **`OPT-113-03` 中 `optKeys(o, keys, fn)`（原估算 `-25 ~ -45 B`）**：在 `index-DfpP0wik.js` 实测 **`+14 B` 反向增胖**（仅 `SLIM-04 + SLIM-07` `-24 B` 有效）；
     - **`OPT-113-04` 中提取 `'（点「自动配招」可一键修正）。'` 常量**：该串在 [stats.ts:L214-L253](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L214-L253) 实际仅精确出现 **3 次**（非 5 次；其余 4 处措辞含「去行囊/换对应兵刃/无括号」），且 LZ77 已跨字面量回指压缩，提取变量拼接在 `index-DfpP0wik.js` 实测 **`+16 B` 反向增胖**；反观 [registry.ts:L141-L149](file:///D:/projects/wuxia-mud/packages/content-schema/src/registry.ts#L141-L149) `reg.getBasicSkillForSlot(slot, weaponType)` **原生已支持 `slot === 'weapon'` 且 `weaponType` 为 `null/undefined`**，直接删掉 4 处冗余三元（无需新建 `resolveBasicSkillForSlot` 包装函数）实测可净省 **`-10 ~ -25 B`**；
     - **`OPT-113-06`（原估算 `-30 ~ -45 B`）**：剔除不安全的 `formulas.ts:L169` 与 `cultivation.ts:L754` 后，仅 `formulas.ts` 3 处实测 **`-12 B`**（加 `combat.ts` 2 处约 `-15 ~ -20 B`）。
  3. **净预算缺口**：修正后 `OPT-113-01..06` 真实可兑现瘦身仅 **`~-165 ~ -185 B`**；叠加 `~+595 ~ +615 B` 原始增量，若不强制落地额外 **`>= -270 B`** 引擎瘦身，终版将落于 **`~184,380 ~ 184,415 B`**，直接突破 **`< 184,320 B`** 红线。
- **修订要求**：
  1. 更新 `§4.2`（及总控台账 `§4`）透明账本：将瘦身前合并净增更新为实测值 **`~+580 ~ +615 B`**，将 Wave 1 必做有效瘦身目标上调为 **`>= -450 B`**（终版仍硬锁 `<= 184,120 B < 184,320 B`）；
  2. 从 `OPT-113-03/04/05` 中删除实测反向增胖的 `optKeys`、提示后缀抽常量以及 `OPT-113-05` 虚增的 `-30 ~ -45 B`，改为真实有效写法（`hasCrossSectCatchup` 复用 `MASTERY_CATS.includes(cat)` 实省 `-14 B`；`OPT-113-04` 直接改用 `reg.getBasicSkillForSlot(slot, weaponType)` 消除 4 处冗余三元）；
  3. 将 `OPT-113-07`（覆盖 `combat.ts` 战报模板收口 + `queries.ts` / `effects.ts` / `engine.ts` / `cultivation.ts` 纯等价去重，目标补足 **`>= -270 B`**）由「按需」升级为**Wave 1 必做一等条款**，并明确规定：**每项瘦身改造须以 `pnpm run build:pwa` 真实 `code_gzip9` 验真，严禁合入任何实测反向增胖的伪瘦身**。

---

### [P2] `V113-SPEC-ENG-P2-01`：`OPT-113-02/03` 行号校准与 `tsc` 严格类型收窄说明（非阻断）

- **定位**：[v113-design-spec.md:L391-L392](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L391-L392)
- **明细**：
  1. **`save.ts`（`OPT-113-03`）精确行号与 `tsc` 收窄**：现网 `a0724cd` 中 `typeof ... && Number.isFinite/isInteger` 位于 **`L91 / L176 / L184 / L336 / L544`**（非 `L77 / L186 / L586`）。其中 [save.ts:L91](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L91) 的 `version` 类型为 `unknown`，而 `Number.isInteger` 在 TypeScript 标准库中**并非类型谓词**，直接移除 `typeof version !== 'number'` 会导致后续 `version < 1` 与 `version > CURRENT_SAVE_SCHEMA_VERSION` 编译报错；应直接复用已有类型谓词写作 `if (!isNonNegInt(version) || version < 1)`（且 `L184` `isNonNegInt` 写 `Number.isInteger(v) && (v as number) >= 0`、`L336` 写 `!rng.every(Number.isInteger)`、`L544` 写 `!Number.isInteger(ver)`）；
  2. **`combat.ts`（`OPT-113-02`）精确行号与 `stunKey` 泛型**：精确行号为 `summarizeCombatStatuses`（`L601-L642`）、`applyMoveStatusesAndStuns`（`L950-L967`）、`joinBeatSpansWithNewlines`（`L1191-L1203`）、4 处气血钳制（`L1352/L1356/L1392/L1424`）、`runMultiHitLoop`（`L1668-L1680`）、`tickStunImmunity`/`consumeStunSkip`（`L1732-L1748`）、`tickCooldowns`（`L2228-L2235`）；`stunKey` 须使用模板字面量泛型 `<S extends 'StunRounds' | 'StunFromTarget' | 'StunImmunityRounds'>(isP: boolean, s: S) => \`${'player' | 'enemy'}${S}\`` 以通过严格 `tsc` 索引校验。

---

### [P2] `V113-SPEC-ENG-P2-02`：`addTrackedDamage` 异常低值防御与 `act_xuanying_miyan`（迷烟障目）免回合施毒口径备忘（非阻断）

- **定位**：[v113-design-spec.md:L91-L96, L148](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L91-L96)
- **明细**：
  1. `addTrackedDamage` 中建议将 `t.totalDamageDealt = (t.totalDamageDealt ?? t.directDamageDealt) + actualDmg;` 写为 `t.totalDamageDealt = Math.max(t.totalDamageDealt ?? 0, t.directDamageDealt) + actualDmg;`，即便面对手工构造但通过校验的畸形 JSON 存档（如 `directDamageDealt: 300, totalDamageDealt: 0`），续战时也不会丢弃既有伤害；
  2. 全仓 52 招武学绝招实盘排查确认：14 招 `hits === 0 && consumes_turn === false` 中有 13 招纯自增益，唯一例外为玄影派 `act_xuanying_miyan`（迷烟障目：`enemy:hit:-20, enemy:poison:24`）。按 `countsAction = move.consumes_turn`，若玩家全场仅施放迷烟障目后纯吸气空转、从未普攻/绝招进攻，`playerActions` 仍为 `0`（毒杀胜局仍按 `duel_win`/`spar_win` 正常发奖，但空转惜败/逃跑不会升入 `glancing`，符合防空转意图）；建议在 `§3.1` 与 `§5.2 #2` 注明：毒伤流升入 `glancing` 回归测试须包含 `>= 1` 次有效出招（`playerActions >= 1`）。

---

### [P2] `V113-SPEC-ENG-P2-03`：既有单测超伤边界夹具与表 3-1 基准口径对齐备忘（非阻断）

- **定位**：[v113-design-spec.md:L329, L409-L410](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L329)
- **明细**：
  1. 已独立复算确认全仓既有单测中其余两处 `directDamageDealt > enemyFullHp` 合成夹具均安全通过，无需改动：[v104:L217](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L217)（`95/90` 仅令 `76 * 1.000771` 舍入仍为 `76`）与 [v112:L616](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L616)（`1200/1000` 令 `bty1hPotH` 处于 `7.51~9.57`，稳居 `[5.5, 12.5]`）；唯独 [v104:L289](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L289)（`700 -> 680`）需校准，与 Spec `§5.1` 结论完全一致；
  2. 表 3-1（`L329`）实算核对：全 7 门武功进度（`1651/1773/2079`、`1051/1129/1324`、`791/850/996`、`787/845/991`、`551/591/693`、`236/253/297`、`157/169/198`）与 Spec 闭式代码 100% 逐整数吻合；其中经验/潜能 `+24,854 / +11,184` 对应战前 `exp ≈ 939,600` 口径（若按截图战后 `960,000` 代入为 `+24,859 / +11,187`，差异仅 `0.02%`），表头注明战前经验基准即可消除歧义。

---

## 4. 签字决定

- **签字决定**：**`SPEC-SIGN-OFF: REQUEST CHANGES (P0=0, P1=3, P2=3)`**
- **转签条件**：`v113-pm-controller` 在 [v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md)（及 [v113-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-control-ledger.md) `§4` 预算栏）完成上述 `3×P1` 修订：
  1. `P1-01`：统一 `cap` 变量使 `hasCrossSectCatchup` `+35%` 严格受当前档位 `cap` 约束（杜绝 `effort` 击穿 `<= 20` / `<= 0.8%`）；
  2. `P1-02`：从 `OPT-113-06` 剔除不等价的 `formulas.ts:L169` 与 `cultivation.ts:L754`，并在 `OPT-113-02` 明确保留 `CombatStatusSummary.phantomDodge: phantomEvaBonus > 0` 公共字段；
  3. `P1-03`：按实测校准 `§4.2` 瘦身前增量（`~+580 ~ +615 B`）与有效瘦身目标（`>= -450 B`），剔除实测反向增胖项（`optKeys`、`自动配招`后缀抽常量）及 `OPT-113-05` 重复计账，将 `OPT-113-07`（含 `queries.ts`/`effects.ts`/`engine.ts`/`cultivation.ts` 纯等价瘦身与逐项 `build:pwa` `gz9` 验真铁律）升级为 Wave 1 必做硬条款；
  同步顺手闭环 `3×P2` 后，本审查员即可立即复核转签 `PASS`。

---

## 5. Round 2 复核与最终签字（对照 Spec v1.1 `#1079`）

经逐行复核修订后的 [v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md)（Spec v1.1）与 [v113-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-control-ledger.md)，并在 WSL（Node `v22.22.3` + `tsx`）按 Spec v1.1 `§3.3` 原文闭式代码重跑实证（`table31Mismatches = 0`、`crossSectEffortCapBreaches = 0`），本轮全部 `3×P1 + 3×P2` 及联审新增 `ADV-SPEC-P1-01..04` 的工程安全边界均已 **100% 精准闭环**：

| 缺陷编号 | Spec v1.1 精准落点 | 一手复核结论 | 状态 |
| :--- | :--- | :--- | :---: |
| **`V113-SPEC-ENG-P1-01`** | `§3.3`（`L330-L339`）、`§5.2 #10`（`L455`） | 已上提当档唯一封顶 `cap` 并合并 `baseGain = Math.min(cap, Math.max(rSk >= 0.5 ? 1 : 0, rawG))`，`hasCrossSectCatchup` `+35%` 后再按 `Math.min(cap, ...)` 钳制；WSL 实跑 `Lv 1..255 × effEx 1..30` 跨派追赶 `0` 击穿，表 3-1 `21/21` 格逐整数吻合 | **CLOSED** |
| **`V113-SPEC-ENG-P1-02`** | `§4.2`（`L420, L424`） | `OPT-113-06` 已剔除不等价的 `formulas.ts:L169` 与 `cultivation.ts:L754`（仅留 5 处严格等价整数站点）；`OPT-113-02` 已明文锁定仅删局部布尔 `let phantomDodge = false`，返回对象保留 `phantomDodge: phantomEvaBonus > 0`（公共接口 `0` 变更） | **CLOSED** |
| **`V113-SPEC-ENG-P1-03`** | `§1.2 RL-113-07`（`L42`）、`§4.2`（`L404-L428`）与总控台账 `§4`（`L76`） | 已按生产包实测校准瘦身前净增（`+605 ~ +635 B`）与有效瘦身目标（`>= -455 ~ -485 B`）；剔除反向增胖的 `optKeys (+14 B)`、`自动配招`后缀常量 `(+16 B)` 及 `OPT-113-05` 重复计账，改用 `reg.getBasicSkillForSlot(slot, weaponType)` 与 `MASTERY_CATS.includes(cat)`（`-14 B`）；`OPT-113-07`（`>= -285 ~ -310 B`）已升格为 Wave 1 一等必做并固化「逐项 `build:pwa` `gz9` 验真、反向增胖一律回退」硬门禁 | **CLOSED** |
| **`V113-SPEC-ENG-P2-01..03`** | `§3.1`（`L107, L162`）、`§3.4`（`L351`）、`§4.2`（`L420-L421`）、`§5.1-5.2`（`L439, L447`） | `save.ts`（`L91/176/184/336/544` + `!isNonNegInt(version)`）与 `combat.ts` 精确行号、`stunKey` 模板字面量泛型、`addTrackedDamage` `Math.max` 低值防御、迷烟障目免回合施毒口径、既有夹具复算与表 3-1 战前经验基准均已逐条闭环 | **CLOSED** |
| **联审 `ADV-SPEC-P1-01..04` 工程核验** | `§3.3`（`L283-L335`） | `nbForceUses` 在既有 `candidates` 循环内顺带统计（`0` 额外遍历，`Math.max(1, nbForceUses)` 无除零），`uG`/`uG2`/`fightGate` 纯闭式 `0` RNG、无新持久化字段、与既有 `v104`/`v105`/`v108`/`v112` 完全兼容（微备忘：`§6 L468` Wave 1 白名单可与 `§4.2 L425` 与总控台账 `L100` 保持同一口径 `packages/engine/src/**`，不阻断开发） | **VERIFIED** |

- **最终签字决定**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**
- `v1.1.3` Spec v1.1 现已满足工程架构、序列化兼容性、PRNG 零漂移、既有单测零回归与 `code_gzip9 <= 184,120 B < 184,320 B` 可行性全部硬门禁，正式批准冻结进入 Wave 1 开发。
