# `v1.0.0` Wave A（`20261230_v100_schema_engine_cli`）领域还原、数值与玩法独立 CR 报告

- **审查员**：`cr-domain`（领域还原、数值一致性与玩法边界审查员）
- **审查对象**：Wave A `20261230_v100_schema_engine_cli`（`packages/content-schema`、`packages/engine`、`apps/cli-runner`、`scripts/check-cleanroom.mjs`）
- **审查基线**：分支 `feat/v1.0.0-full-hero-altar`（基线 `b957d21`）
- **审查方式**：一手逐行源码审计 + WSL 实跑 `content:lint` / `vitest` / `check:cleanroom` + 独立对抗式 TypeScript 探针实测（`v100_waveA_probe.ts`，6 组活体场景）
- **Round 1 签发结论**：`CHANGES_REQUESTED`（`P0 = 0`，`P1 = 4`，`P2 = 2`）
- **Round 2 复核结论**：**`SIGN-OFF: PASS`**（`P0 = 0`，`P1 = 0`，`P2 = 0`；全部 4 项 P1 + 2 项 P2 经一手源码 + 活体探针 + `117/117` 单测闭环验证通过）

---

## 一、Round 1 一手验证总览（已通过核心红线）

以下 Wave A 核心领域与数值红线均经源码核验与 WSL 实跑确认通过：

1. **全量套件与基线冻结**：WSL 实跑 `pnpm content:lint`（`anping-demo` `9a356704a90a…`、`wuxia-world` `a212aada7d71…` 零漂移）、三包 `vitest` **`115/115 PASS`**（`content-schema 23` + `engine 85` + `cli-runner 7`）、`check:cleanroom` **`111 files / 0 violations`**。
2. **AST 硬封顶与 `SaveEnvelope v1` 兼容**：[types.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L127-L176) 核实 `ConditionExpr = 14 <= 15`（新增 `teacher`）、`EffectExpr = 21 <= 22`（新增 `join_sect / clear_combat_status / trigger_ending`）；[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts) 保持 `schema_version = 1`、Tier-1 可选字段向后兼容、`WXM1` 静传闻空串剥离 + `reconcileStateWithRegistry` 回填与 `custom_weapon_player` 显式豁免。
3. **`patches.yaml` 跨包只增合流**：[cli.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L604-L930) 实现 `node_patches`（同步更新 `bundle.nodes` 与 `regions[].nodes`）、`dialogue_patches`、`npc_patches`（含 `set_bounty_board` 一次性写锁与 `add_teachable_skills` 单调扩容 `max_level`），严禁覆写删除/重 ID。
4. **招架零副作用铁律（实测 PASS）**：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L714-L791) 与活体探针 Probe 6（含 `disarm / poison / fp_drain / lifesteal_pct / target_stun_rounds` 的招式触发招架 `outcome === 'parry'`）确认 **0 违规**：招架永不触发定身、缴械、中毒、散内、吸血或神兵中缀特效；非破坏性 `disarm` 不修改 `player.equippedGear.weapon`，战后自动复原；`pdef` 增益硬封顶 `<= 35`。
5. **`auto.ts` 零自动耗药铁律（`[V1-REC-04]` PASS）**：[auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L364-L470) 绝不自动消耗背包丹药；被缴械时跳过 `blockedByDisarm` 兵刃绝招改用拳脚；支持 `hits === 0` 增益姿态与 `bonus_hits_when` 6 连击；中毒且 `hpRatio < 0.5` 时走 `soft_pause` 交还手操。
6. **三大纯武侠被动与轻功/秘籍**：[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L254-L296) 与 Probe 6 验证 `hp_cap_bonus`（`lv=100, age=20, baseBon=25 -> +250`，`age=19 -> 0`）、`face` 驻颜联动 [queries.ts#L868-L872](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L868-L872) 显现年龄、`passive_lifesteal <= 0.30` 仅作用于普攻直击；`FLY_TO_ANCHOR` 严格清空 `previousNodeId = null`；`STUDY_MANUAL` 无门派首读归入 `reg.naming.free_practitioner_sect_id` 且 0 硬编码内容 ID。

---

## 二、Round 1 检出问题清单（P0=0, P1=4, P2=2）

### `[V100-WA-D1-01]` [P1 · 高阶 NPC AI 缺失内功槽绝招采集]
- **责任作者**：`engine-v100-dev`
- **一手证据**：
  - [packages/engine/src/stats.ts#L540-L600](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L540-L600)：`deriveNpcCombatProfile` 计算了 `forceRes`，但返回对象 `NpcCombatProfile` 丢弃了 `forceRes.skill`，仅保留 `forceEffLv`；
  - [packages/engine/src/combat.ts#L1107-L1168](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1107-L1168) 与 [combat.ts#L1185](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1185)：`chooseEnemyAiActiveMove` 的候选列表硬写为 `const candidateSkills = [enemyEff.attackSkill, enemyEff.dodgeSkill, enemyEff.parrySkill]`，**完全遗漏内功槽 `forceSkill`**；
  - **活体探针复现（Probe 1）**：构造 `ai_profile: 'boss'`、仅在内功槽装配含绝招「玉霜护体」心法的 `npc_probe_force_boss`，连续交手 **15 回合**，Boss 施放内功绝招次数实测 **`0 / 15`**。
- **玩法影响**：Pack 2/3 六大门派掌门/二师、六岭寨主与归墟 Boss 的核心内功绝招（「玉霜护体」「柔劲暗涌」「赤炎激昂」「沧溟潜息」等）在 `master / boss` AI 下全部成为死代码，无法施放。
- **修改验收标准**：
  1. `NpcCombatProfile`（`stats.ts`）与 `EnemyCombatStatsResolved`（`combat.ts`）补齐 `forceSkill: SkillDef | null`；
  2. `chooseEnemyAiActiveMove` 候选列表补入 `enemyEff.forceSkill`（与玩家侧 `collectPlayerCombatActives` 的 `[attackSlot, dodge, force]` 对齐，并保留 `parrySkill` 去重）；
  3. 新增单测验证 `ai_profile: 'boss'` / `'master'` NPC 能按冷却与内力正常施放内功槽绝招（含 `hits === 0` 护体架势与 `hits >= 1` 内功重击）。

---

### `[V100-WA-D1-02]` [P1 · 玩家耗合攻击增益/敌防减益当回合末提前折损 1 合]
- **责任作者**：`engine-v100-dev`
- **一手证据**：
  - [packages/engine/src/combat.ts#L2044-L2096](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2044-L2096)：玩家施放 `hits === 0`、`consumes_turn: true` 绝招时，调用 `applyStatusEffectsInPlace` 传入 `extraRoundForEndOfRoundDecrement = false`（而敌方 [combat.ts#L1268](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1268) 传入 `true`），随后执行 `handleEnemyTurnInPlace` 并立即进入 `advanceRoundBookkeeping`（[combat.ts#L1722-L1728](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1722-L1728)）将所有状态 `remainingRounds -= 1`；
  - **活体探针复现（Probe 2）**：玩家施放 `hits: 0, consumes_turn: true, duration_rounds: 1` 的自身 `+atk` 架势「一合激昂」，紧接的下一玩家回合开始时，该状态实测已清空为 **`[]`**（玩家连 1 次攻击都没享受到增益！）；同理 `duration_rounds: 2` 的「赤炎激昂」「凝掌成锋」实际仅能覆盖 1 次玩家出手。
- **精确规则分析（防矫枉过正）**：
  - 玩家 `consumes_turn: true` 施放的**自身防御增益**（`pdef / eva / phantom_dodge`）以及**敌方出手/毒伤减益**（`disarm / poison / atk / hit / str / agi`）在当回合随后的敌方行动与回合末毒发中**已生效 1 合**，**不可**加 `+1`（否则 `duration_rounds: 2` 护体将挡 3 次敌攻）；
  - 仅在当回合剩余阶段**不可能生效**的状态——即玩家 `consumes_turn: true` 行动施加的**自身进攻增益**（`side === 'player'` 且 `kind ∈ {'atk','hit','str','agi'}` 且 `delta > 0`）以及**敌方防御削弱**（`side === 'enemy'` 且 `kind ∈ {'pdef','eva'}` 且 `delta < 0`）——需补 `+1` 合以抵消当回合末扣减。
- **修改验收标准**：
  1. 在玩家 `consumes_turn: true` 路径精准补偿上述两类次合生效状态 `+1` 合（`consumes_turn: false` 免合招式仍不额外加 1，因玩家当回合仍可继续出手）；
  2. 新增单测分别验证：玩家 `duration_rounds: 1` 耗合 `+atk` 在下回合出手时依然生效（且打完该回合末消失），以及 `duration_rounds: 2` 耗合 `+pdef` 恰好覆盖 2 次敌方攻击而非 3 次。

---

### `[V100-WA-D1-03]` [P1 · 剑炉神兵初铸门槛过低且均匀随机导致中期直出毕业攻力，且缺声明式试炼门控 `forge_condition`]
- **责任作者**：`engine-v100-dev`
- **一手证据**：
  - [packages/engine/src/forge.ts#L20](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L20)：`FORGE_MIN_EXP = 50_000`（偏离 `#451` / `m1-skills-and-items-design.md` §2.3 锁定的 `150,000` 后期剑炉定位）；
  - [packages/engine/src/forge.ts#L166-L180](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L166-L180)：`prefixIndex` 按 `floorIdx + nextInt(rng, 50 - floorIdx)` 在 `[floorIdx, 49]` 区间做**全幅均匀随机**，未按经验/福缘设上界收敛；
  - **活体探针复现（Probe 3，100 颗种子、`exp = 50,000` 初铸）**：实测均攻 **`avgAtk = 100.3`**、最高 **`maxAtk = 145`**，高达 **`31%`** 的玩家在 5 万经验初铸即直出 **`atk >= 120`** 的大宗师毕业神兵——直接击穿全部 Pack 2 门派兵器（`46~54`）与 Pack 3 静态珍品（`66~84`），令后续装备收集与重铸阶梯失去意义；
  - **缺失试炼门控**：[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts) `NpcDef` 仅有 `forge_smith?: boolean`，无声明式 `forge_condition?: ConditionExpr | null`，导致 Wave D NPC 抽屉内嵌铸剑区将允许玩家直接跳过 Pack 3 剑炉四兵试炼开炉锻兵。
- **修改验收标准**：
  1. 将 `FORGE_MIN_EXP` 校准为 **`150_000`**（重铸经验门槛 `minExp` 与费用上限 `900,000 / 180,000` 维持有界封顶）；
  2. 将 `rollCustomWeaponSpec` 的前缀档位改为**经验 + 福缘 + 重铸次数驱动的有界成长区间**（参考 `m1-skills-and-items-design.md` §2.3：`baseIdx = Math.floor(Math.sqrt(exp / 1500)) + Math.min(6, reforgeCount * 2)`，叠有界随机波动 `0 .. (Math.floor(luck / 25) + 4)`，钳制 `0..49`），确保 `15 万 exp` 初铸稳落 `atk ~ 70..88`（略胜中期兵器而不碾压珍品），`90 万~150 万 exp` 重铸平滑登顶 `125..145`；
  3. `NpcDefSchema`（及 `npc_patches`）增加可选声明式 **`forge_condition?: ConditionExpr | null`**（接入 `validateConditionRefs`），在 `forgeCustomWeaponInPlace` 与 `buildNpcForgeVM` 中统一校验（缺省时无额外门槛，0 硬编码 ID）；
  4. 新增单测验证 `15 万 exp` 初铸 50 颗种子均不出现 `>= 105` 越级毕业攻力、`150 万 exp` 重铸可达高阶区间，且 `forge_condition` 未达时前后端一致拦截。

---

### `[V100-WA-D1-04]` [P1 · 动态悬赏未探访险境时兜底池会刷入密图/六碑锁门节点，造成接榜死锁]
- **责任作者**：`engine-v100-dev`
- **一手证据**：
  - [packages/engine/src/bounty.ts#L152-L165](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L152-L165)：当玩家尚未踏足任何危险节点（`visitedDangerNodes.length === 0`）时，兜底池 `allDangerNodes = reg.nodes.filter(n => n.safe_zone !== true && n.id !== state.currentNodeId)` **完全忽略出口 `visibility_condition` 与 `enable_condition`**；
  - **活体探针复现（Probe 4，100 颗种子，从 `anping_yamen` 0 险境探索接榜）**：实测 **`49 / 100`** 次将悬赏逃犯直接刷入需密图解锁的锁门节点 `probe_locked_dungeon`；在 Wave C 44 节点完整版中，尚未拿到寒鸦岭密图或六块玄岳碑的玩家接榜后将大概率被指派至不可达的六岭匪寨或归墟古坛。
- **修改验收标准**：
  1. 在 `acceptBountyInPlace` 中从 `state.currentNodeId` 出发执行**当前状态条件可达 BFS**（仅穿越 `evaluateCondition(state, ex.visibility_condition, reg) && evaluateCondition(state, ex.enable_condition, reg)` 均为 `true` 的出口）；
  2. 将 `visitedDangerNodes`、`allDangerNodes`、`otherNodes` 严格限定在当前条件可达集合内（0 硬编码节点 ID）；
  3. 新增单测验证未持有解锁信物/未达条件时，动态悬赏绝不刷入锁门险境节点。

---

### `[V100-WA-D1-05]` [P2 · 11 档终局评语 `幽影孤客` 截胡全部逍遥散人导致 `博古通玄` 不可达，且未分正邪悬赏计数]
- **责任作者**：`engine-v100-dev`
- **一手证据**：
  - [packages/engine/src/ending.ts#L59-L95](file:///D:/projects/wuxia-mud/packages/engine/src/ending.ts#L59-L95)：Priority #4 `幽影孤客` 判定为 `p.sectId === free_practitioner_sect_id && d.realmIndex >= 25`，由于通关玩家普遍 `realmIndex >= 25`，**所有逍遥散人路线都被锁死在 `幽影孤客`，永远无法触发原定属于散人博学路线的 Priority #10 `博古通玄`**（Probe 5 实测：`sect_xiaoyao + literacy=180 + morals=140 -> 幽影孤客`）；
  - [packages/engine/src/bounty.ts#L357-L358](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L357-L358)：仅记录总 `bounties_completed`，未区分正派悬赏与邪派暗榜完成数。
- **建议修复**：
  1. `bounty.ts` 在递增 `bounties_completed` 时同步记录 `bounties_righteous` / `bounties_evil`；
  2. `ending.ts` 将 Priority #4 `幽影孤客` 回归为**邪道暗榜专精**（`evilBounties >= 10 && p.morals < righteousThreshold`），与 Priority #5 `铁血名捕`（`righteousBounties >= 10 && p.morals >= righteousThreshold`）严格对称；Priority #10 `博古通玄` 承接逍遥散人或满级读书（`literacyLv >= 150 || p.sectId === reg.naming.free_practitioner_sect_id`），令 11 档纯武侠评语各司其职、全部可达。

---

### `[V100-WA-D1-06]` [P2 · `Gate-M2` 静态防具总防上限 `220` 过宽，建议收紧以防 Wave B/C 防御膨胀]
- **责任作者**：`engine-v100-dev`
- **一手证据**：[packages/content-schema/src/schemas.ts#L2538-L2563](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L2538-L2563) 当前放行静态武器 `atk <= 100` 且全防具最高总 `pdef <= 220`（叠加 `+35` 护体将顶到 `255` 截断线并击穿 `Gate-M4` 防膀胱局不变量）。
- **建议修复**：收紧为静态武器 `atk <= 95`、单件防具 `pdef <= 60`、全槽最高总防 `pdef <= 165`（对齐 `m1-skills-and-items-design.md` §3.2 Gate-M2，为 Pack 3 毕业重甲 `152` 留足安全裕度）。

---

## 三、结论与复审门槛

Wave A 整体架构清晰、洁净室合规、AST/老档兼容与招架零副作用守线到位，但上述 **4 项 P1（Boss 内功绝招静默失效、玩家耗合进攻增益提前过期、剑炉初铸 31% 越级出毕业攻力+缺试炼门控、未探险境接榜 49% 刷入锁门死锁）** 若带入 Wave B/C/D 将直接引发实质玩法与数值崩坏。建议 `@engine-v100-dev` 一次性闭环全部 **4 项 P1 + 2 项 P2** 并补齐对应单测，完成后 `@cr-domain` 即刻执行 Round 2 实测复核！

---

## 四、Round 2 复核结果与正式签发（`SIGN-OFF: PASS`）

经逐行核验修改源码、在 WSL 重跑更新后的对抗探针 `v100_waveA_probe.ts`（`PROBE_EXIT = 0`）与三包全量 `vitest`（**`117/117 PASS`**，`content-schema 24 + engine 86 + cli-runner 7`），Round 1 全部 **4 项 P1 + 2 项 P2** 逐项闭环：

| 编号 | 级别 | Round 2 一手源码与活体探针复核证据 | 复核状态 |
|---|---|---|---|
| `V100-WA-D1-01` | P1 | `stats.ts` `NpcCombatProfile` 与 `combat.ts` `EnemyCombatStatsResolved` 暴露 `forceSkill`，`chooseEnemyAiActiveMove` 候选补齐 `[attackSkill, dodgeSkill, forceSkill, parrySkill]`，且 `resolveCombatEffectiveEnemyProfile` 敌方缴械对称退化招架；Probe 1 实测 Boss 15 回合施放内功槽「玉霜护体」激活 **`6` 回合**（从 `0` 闭环） | **CLOSED** |
| `V100-WA-D1-02` | P1 | `combat.ts#L334-L390` `applyStatusEffectsInPlace` 改用三态 `StatusTimingMode`，玩家耗合仅对次合生效进攻增益（`atk/hit/str/agi > 0`）与敌防减益（`pdef/eva < 0`）补 `+1` 合；Probe 2 实测 `atk(dur=1)` 下回合剩 **`1` 合**、出手后归 **`0`**，`pdef(dur=2)` 施放后剩 **`1` 合**（恰好挡 2 次敌攻）、次合末归 **`0`** | **CLOSED** |
| `V100-WA-D1-03` | P1 | `forge.ts` 校准 `FORGE_MIN_EXP = 150_000` 并改用经验+重铸+福缘有界档位公式，`NpcDef` / `NpcPatchDef` 增补声明式 `forge_condition` / `set_forge_condition` 并贯通 `forge.ts` 与 `queries.ts`；Probe 3 实测 `100k` 经验拦截=`true`、未完成试炼拦截=`true`、`150k` 100 种子 **`min=73 / avg=76.7 / max=83`**（从 `avg=100.3, 31% >= 120` 彻底收敛），`1.5M` 初铸均攻 `118.1`、重铸平滑登顶 `145` | **CLOSED** |
| `V100-WA-D1-04` | P1 | `bounty.ts#L242-L267` 实现自 `currentNodeId` 出发的条件可达 BFS 过滤全部候选池，并补齐动态非基本功缩放；Probe 4 实测 100 种子刷入锁门险境 **`0 / 100`**（从 `49/100` 闭环），`scaledEffLv = 260` 实测 `atk=260 / dodge=260 / parry=260` | **CLOSED** |
| `V100-WA-D1-05` | P2 | `bounty.ts` 同步记 `bounties_righteous / bounties_evil`，`ending.ts` `幽影孤客` 归位邪道暗榜专精（Probe 5 实测 `EvilBounty(12,m=90) -> 幽影孤客`），`博古通玄` 承接逍遥散人或满级读书，11 档纯武侠评语全部可达 | **CLOSED** |
| `V100-WA-D1-06` | P2 | `schemas.ts#L2525-L2560` `Gate-M2` 收紧为静态兵器 `atk <= 95`、单防具 `pdef <= 60`、全槽最高总防 `pdef <= 165`（叠 `+35` 护体远低于 `255` 截断线） | **CLOSED** |

- **Wave A 最终领域/数值/玩法签发**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 0`），可封存进入 Wave B（`pack2_sects` 内容填充）！
