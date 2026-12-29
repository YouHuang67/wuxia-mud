# `v0.1.2` Wave 1（`20261229_v012_engine_and_content`）领域、数值手感与防套利独立审查报告

- **审查角色**：`@cr-domain`（领域还原、数值一致性、防套利与体验审计 · `Gemini Neon XHigh`）
- **审查对象**：`20261229_v012_engine_and_content`（`packages/content-schema/**`、`packages/engine/**`、`content/core/{naming,balance,basic-skills,common-items}.yaml`、`content/packs/anping_demo/**`、`apps/cli-runner/**`）
- **参考基准**：[MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md)、[cr-fidelity-prune.md](file:///D:/projects/wuxia-mud/docs/reviews/master-blueprint/cr-fidelity-prune.md) 与 `#358/#359` 用户 2 项最终拍板
- **只读边界声明**：本轮审查对全仓业务源码、配置、`/ws` 与 Git 保持 100% 只读，全部动态探针脚本隔离运行于会话 `scratch/` 目录。

---

## Round 1 审查结论

- **判定**：**`CHANGES_REQUESTED`**（**`P0=0, P1=1, P2=1`**）
- **总体评价**：Wave 1 对用户 2 项最终拍板（`offline_cap_sec: 0` 不设时长上限 + 10 年安全整数护栏、保留 7 支纯武侠门派与八卦男/花间女传统门规）、英雄坛本源回归（`0` 潜能 `[演武练功]` 与 `[打坐冲关]`、零 `grantSparMasteryInPlace` 残留）以及 `U1 / U2 / U3 / U5 / U6` 绝大部分机制实现非常扎实，一手实跑探针通过 `36/39` 项核心用例。但实跑对抗探针在 `U4` 单步/渐进打坐路径命中 **1 处真实现网 P1 阻塞缺陷（`W1-D1-01`）**，另在 `AUTO_RECOVER` 带伤零内力提示处发现 **1 处 P2 自相矛盾提示（`W1-D1-02`）**，退回 `@engine-v012-dev` 精准修复后进入 Round 2 复核。

---

## 一、Round 1 问题清单（须闭环后复核）

### `W1-D1-01` [P1 阻塞] `maxfp < 5` 时单步/渐进 `MEDITATE_FP` 因 `syncPlayerDerivedCaps` 误截断 `fp` 导致无限踏步并白涨年岁

- **责任作者**：`@engine-v012-dev`
- **一手源码定位**：
  - [packages/engine/src/stats.ts#L408](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L408)：
    ```ts
    p.fp = clampInt(p.fp, 0, Math.max(p.maxfp * 2, p.maxfp));
    ```
  - [packages/engine/src/cultivation.ts#L783-L786](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L783-L786) 与 [packages/engine/src/batch.ts#L466-L469](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts#L466-L469)：
    ```ts
    const targetBreakthrough = Math.max(
      10,
      oldMaxFp * reg.balance.cultivation.meditate_breakthrough_multiplier,
    );
    ```
- **一手实跑复现证据（WSL `tsx` 对抗探针，17 组全合法初始角色复现）**：
  - 当玩家经 `LEARN_SKILL` 首学 `0 -> 1` 级《归元吐纳功》（`eff = 1`，即便是 **`bon = 18`** 的高根骨预设，单步 `gain = floor(1/2) + floor(18/2) = 9 < 10`！），或选低根骨（`bon = 10..15`）持 5 级《归元吐纳功》（如 `bon = 12, eff = 5, gain = 8 < 10`），处于筑基初期 `maxfp ∈ {0, 1, 2}` 时：
    - 连续执行 10 次 `step(s, { type: 'MEDITATE_FP' }, reg)`（对应 CLI `打坐`）、`createBatchStepper(..., { kind: 'meditate_fp', granularity: 'one_step' })` 或 `stepBatch(..., { kind: 'meditate_fp', granularity: 'single', maxSteps: 1 })`：
    - 每一步均返回 `accepted: true` 并通过 `accumulateCultivationTime` → `advanceVirtualTime` → `syncPlayerDerivedCaps` 正常推进 `15s ~ 27s` 虚拟时间（持续催老角色！），但因为 `p.fp + gain < targetBreakthrough (10)` 尚未破境，`syncPlayerDerivedCaps` 立刻用 `Math.max(p.maxfp * 2, p.maxfp)`（`= 0 / 2 / 4 < 10`）将刚蓄入的 `p.fp` 静默抹回 `0 / 2 / 4`！
  - 实测代表输出（10 步均已同步 `maxhp === fullHp`）：
    - `bon=18, eff=1, gain=9, maxfp=0 -> fp=0 (acc=10, t=270s)`（10 步仍卡 `maxfp=0`！）
    - `bon=14, eff=5, gain=9, maxfp=0 -> fp=0 (acc=10, t=270s)`
    - `bon=12, eff=5, gain=8, maxfp=0 -> fp=0 (acc=10, t=240s)`
    - `bon=10, eff=1, gain=5, maxfp=0/1/2 -> fp=0/2/4 (acc=10, t=150s)`
    - `createBatchStepper (bon=12, eff=5, maxfp=0, one_step, maxSteps=10)`：`steps=10, stoppedBy=completed, fp=0/maxfp=0`
- **最小修复方案**：
  - 在 [packages/engine/src/stats.ts#L408](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L408)（并对称检查 `#L412` `mp`）将蓄力上限地板与 `targetBreakthrough = Math.max(10, maxfp * 2)` 对齐，且仅在 `derived.fullFp > 0`（已习有效内功）时开放 `10` 地板，保证未习内功时 `maxfp === 0` 仍严守 `fp === 0`：
    ```ts
    const fpBreakthroughFloor = derived.fullFp > 0 ? 10 : 0;
    p.fp = clampInt(p.fp, 0, Math.max(fpBreakthroughFloor, p.maxfp * 2, p.maxfp));
    ```
  - 同时验证蓄力中（如 `maxfp === 0, fp === 8`）使用【竹筒清水】仍被 [effects.ts#L351-L355](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L351-L355) `AUD-14` 拦截（`Math.max(simFp, simMaxFp) = 8`, `totalGain = 0`）且提示 `内力上限为 0`，不引入任何越界补内漏洞。
- **验收标准**：
  - 补齐回归单测覆盖 `bon = 10..18` + `skill_guiyuan_force Lv 1 / Lv 5` + `maxfp ∈ {0, 1, 2}`：单步 `MEDITATE_FP`、`createBatchStepper` 与连续两次 `stepBatch(single)` 均在 `<= 2` 步内正常突破 `maxfp += 1`，零截断抹平，且 `10 × step(MEDITATE_FP)` 与 `stepBatch(maxSteps: 10)` 结果完全一致。

---

### `W1-D1-02` [P2 体验一致性] 身负内伤且 `maxfp === 0` 时 `AUTO_RECOVER` 与 `selectRestMenuPreview` 提示自相矛盾

- **责任作者**：`@engine-v012-dev`
- **一手源码与实测证据**：
  - 当玩家已装配门派心法、`maxfp === 0` 且身负内伤（`maxhp = 70 < fullHp = 100`）时：
    - [packages/engine/src/cultivation.ts#L1039-L1042](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L1039-L1042) 返回：`尚未凝炼出丹田内力（内力上限为 0），请先在安全区【打坐冲关】筑基，或服【金创药】/赴客栈宿歇。`
    - [packages/engine/src/queries.ts#L995-L997](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L995-L997) 返回：`内力上限为 0，请先打坐冲关筑基`。
  - 但此时因身负内伤，[cultivation.ts#L769](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L769) 会硬拒绝 `[打坐冲关]`（`身负内伤，难以静坐冲关`），且 `selectRestMenuPreview` 自身在 [queries.ts#L1042](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L1042) 也已将 `meditate.recommendedMode` 切为 `'condense'`（`[潜能凝气]`）。引导玩家点击当前被禁用的「打坐冲关」会造成困惑。
- **最小修复方案与验收标准**：
  - 区分 `hasInternalInjury`（`p.maxhp < d0.fullHp`）：无内伤时维持现文案；**有内伤且 `p.maxfp === 0` 时**：
    - `cultivation.ts#L1041` 改为：`身负内伤且内力上限为 0，无法自行调息，请先服【金创药】或赴客栈宿歇治愈内伤（亦可用【潜能凝气】筑基）。`
    - `queries.ts#L996` 改为：`内伤且内力上限为 0，请服药/宿客栈或潜能凝气`。

---

## 二、已通过核验项全量台账（一手实跑 + 逐行审码）

| 审查项 | 一手验证方法与实测结果 | 状态 |
|---|---|---|
| **用户拍板 #1（不限挂机时长）** | [balance.yaml#L65](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L65) `offline_cap_sec: 0`、`offline_advances_age: false`；[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts) 放宽 `.min(0)`；[clock.ts#L17-L18](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L17-L18) `MAX_SAFE_IDLE_SEC = 315_360_000`（10 年安全护栏）；实跑 `100 天`（`8,640,000s`）不截断且年岁冻结 `14`，`10 年 / 100 年` 均 `Number.isSafeInteger === true`。 | **PASS** |
| **用户拍板 #2（原版门派与性别门规）** | [naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml) 精确留存 7 支纯武侠门派（删净万兽/天师），`sect_bagua`（`gender_lock: male` + 原 `style_summary`）与 `sect_huajian`（`gender_lock: female` + 原 `style_summary`）及 6 派既有显示名完整保留。 | **PASS** |
| **英雄坛本源与零过度发明** | 全仓正则检索 `grantSparMastery`、`spar_cd`、`START_OFFLINE`、`RESOLVE_OFFLINE`、`resolveOfflineSession`、`validateOfflineStart` 命中 **`0` 条**；`PRACTICE_SKILL` 实测 `pot === 0` 正常演练且保留无内伤/兵器/基本功/经验墙/内力上限 4 项经典约束。 | **PASS** |
| **`U1` 战斗命中与招架余震** | [formulas.ts#L114](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L114) 补 `12 + 3*attr1`；[combat.ts#L305-L445](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L305-L445) 单骰 `10:3:2` 实测镜像 300 招：`hit=67.0% / dodge=19.0% / parry=14.0%`；200 场实战均值：`空手 7.74 合（胜率 8.5%）` / `青钢剑+基剑5 5.44 合（92%）` / `青钢剑+清风5 4.21 合（100%）`；192 次招架事件 `0` 内伤、`damage > 0`、`applyFrameAtBeat: true` 全满足；合成 3 段点穴绝招 500 种子命中 400 次全招架场景，**`0/400` 触发定身**。 | **PASS** |
| **`U2` 去食水、老水井与补内封顶** | 往返 20 步 `food/water` 零扣减；[maps.yaml#L27-L35](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml#L27-L35) 老水井纯叙事+传闻，`hp/fp` 零变动；[common-items.yaml](file:///D:/projects/wuxia-mud/content/core/common-items.yaml) 肉包 `+45 hp`、清水 `+35 fp`；[effects.ts#L508-L514](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L508-L514) `maxfp=0` 拦截提示准确、`fp=40/50` 封顶 `50`、蓄力中 `fp=70/50` 拦截且保留 `70` 不截断；`meditateMpInPlace` 缩为纯武侠拒绝桩。 | **PASS** |
| **`U3` `preSpar` 四出口精确复原** | 实测 `spar_win`、`spar_loss`、`COMBAT_FLEE`（残血 `hp=60/90` 进战吸气至 `90` 后带 `playerStunRounds=2` 强行收手：100% 必成、`result='fled'`、`defeatedCount=0`、精确还原 `hp=60/90, fp=80` 零白嫖！）与 `max_rounds_draw (200合)` 全 4 出口精确回写；切磋禁用金创药。 | **PASS** |
| **`U4` 其余能力（`AUTO_RECOVER` / `STUDY_POT_SKILL` / 三态打坐）** | `AUTO_RECOVER` 实测 B1 满态早退、B2 客栈宿歇、B3 客栈冷却无缝回退内功、B4 无心法存量 `fp` 吸气、B6 卧榻先复外伤内力再运功疗内伤、预览与执行 100% 一致；`STUDY_POT_SKILL` 拦截心法与基本功、允许带伤/空手/零内力研习招式、硬设 `MAX_STUDY_TICKS=20_000` 与单条 `recentLogs`；`MEDITATE_FP(condense)` 野外带伤 `+3 maxfp`（`bon=20`）且 `0s` 不增岁；`stepBatch(maxSteps=10)` 与 `10 × step(MEDITATE_FP)` 在正常根骨下完全对齐（`maxfp=10, fp=10, t=225s`），高阶 `0->3870`（37,944 步）耗时 `26.13 ms`。 | **PASS** *(除 `W1-D1-01/02`)* |
| **`U5` 持续周天心法挂机** | [basic-skills.yaml#L147](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml#L147) `skill_guiyuan_force` `idle_rate_bonus: 0.15`；`basic_force Lv50` 单独装配 `hasActiveSectForce=false, M_force=1.0`（`29/37/20`）；`skill_guiyuan_force Lv5` 精确 `33/43/20`，`2时15分` 精确 `+74/+96/+45两`；宗师满级 `M_idle` 封顶 `2.15x` 且银两 `100 === baseGoldH` 严格隔离；`3600 × 1s === 1 × 3600s` 严格 `0` 漂移；旧 `offlineSession` 折算后置 `null`，外伤恢复 `hp=70`、内伤 `maxhp=70` 绝不白洗，尾注 `· 气血内息已调匀 · 尚余内伤` 准确。 | **PASS** |
| **`U6` `QoL-1/3` 与版本同步** | `LEARN_SKILL 0->1` 首学《归元吐纳功》自动激发 `force`，基本功不越权覆盖；空手学《清风剑法》不写 `weapon/parry`（护空手流），随后穿青钢剑自动激发 `weapon+parry`；主槽非空穿剑绝不写空 `parry`；决斗战败满外伤还阳 `hp=maxhp=fullHp` 且清空 `previousNodeId`；[save.ts#L13](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L13) `ENGINE_VERSION === '0.1.2'`。 | **PASS** |

---

## 三、Round 2 独立复核与终审签收

- **复核时间与对象**：对照 `#368`（`@engine-v012-dev` 修复提交）逐行一手复读 [stats.ts#L406-L420](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L406-L420)、[effects.ts#L560-L590](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L560-L590)、[cultivation.ts#L1168-L1175](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L1168-L1175)、[queries.ts#L995-L999](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L995-L999)，并在原失败场景下独立重跑全量 WSL `tsx` 对抗探针。

### Round 1 问题闭环台账（`2/2 CLOSED`）

| 编号 | 严重级别 | 修复核验一手实测结果 | 状态 |
|---|---|---|---|
| **`W1-D1-01`** | **P1** | [stats.ts#L411-L418](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L411-L418) 引入 `breakthroughMult` 与 `fpBreakthroughFloor = derived.fullFp > 0 ? 10 : 0`（含 `mp` 对称位）；[effects.ts#L561-L588](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L561-L588) 正向 `delta > 0` 维持 `Math.max(p.fp, p.maxfp)` 防饮水冲顶、负向 `delta <= 0` 同步对齐地板 `10`。原 `17` 组死循环矩阵重跑清零至 **`CLEAN_MEDITATE_STALLS (0)`**；实测 `bon=12, Lv5, maxfp=0` 下单步 `MEDITATE_FP`（`s1.fp=8 -> s2.maxfp=1`）、`createBatchStepper(one_step)`（`2 步 breakthrough`）、连续两次 `stepBatch(single)` 均 2 步突破，`stepBatch(10)` 与 `10×step` 逐字节对齐（`maxfp=8, fp=8, t=174s`），蓄力中（`maxfp=0, fp=8`）喝清水仍被 `AUD-14` 拦截保 `fp=8`，无心法（`fullFp=0, maxfp=0`）仍严守 `fp === 0`。 | **CLOSED** |
| **`W1-D1-02`** | **P2** | [cultivation.ts#L1170-L1174](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L1170-L1174) 与 [queries.ts#L995-L999](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L995-L999) 已区分 `hasInternalInjury`；实跑 `B5b_sect_force_maxfp0_injured` 预览与执行拒因完全一致且明确引导「服【金创药】/赴客栈宿歇治愈内伤，或以【潜能凝气】筑基」，无内伤分支仍保持「请先打坐冲关筑基」，零自相矛盾。 | **CLOSED** |

- **最终判定**：**`SIGN-OFF: PASS`**（**`P0=0, P1=0, P2=0`**）
- **只读与洁净确认**：两轮审查均保持 100% 只读业务源码、配置、`/ws` 与 Git；准予与 `@cr-engineering` 汇合进入 `v0.1.2` Wave 1 不可变封存及 Wave 2 交接。

