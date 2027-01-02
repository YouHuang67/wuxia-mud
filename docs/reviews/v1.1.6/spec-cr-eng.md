# `wuxia-mud` `v1.1.6` 独立工程与架构红队审查报告（Spec CR — Engineering）

- **审查结论**：**`SPEC-SIGN-OFF: FAIL (P0=5, P1=6, P2=4)`**
- **审查对象**：
  - [v116-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-design-spec.md)（Spec v1.0）
  - [v116-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-control-ledger.md)
- **审查角色**：`v116-cr-eng`（独立只读红队工程与架构审查；零源码/YAML/测试修改）
- **基线核验**：分支 `feat/v1.1.6-bounty-map-guide-combat-tags` 位于 `c3b3a7a`；[anping-demo.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/anping-demo.bundle.json) SHA-256 实测 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`；全仓实测 62 份测试文件（61 份 Vitest + 1 份 [viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs)）。

---

## 一、总体裁决与核心判断

`v1.1.6` 总体架构方向正确且宏观可行：三支柱不新增 `SaveEnvelope` 版本、不碰战斗核心公式与 PRNG、数据外置与 `anping-demo` 隔离的思路成立，经修正后的 `code_gzip9` 保守估算终值约 `183,030 ~ 183,680 B`（仍稳守 `<= 184,120 B < 184,320 B`，且保留 `L-A6/L-A7` `-632 B` 缓冲与 `vite.config.ts` 0 diff）。

但对照仓库源码、数据产物与全部 62 份测试逐行核验后，发现 **5 项 P0 级硬阻断缺陷** 与 **6 项 P1 级重要工程缺口**。若直接按 Spec v1.0 启动 Wave 1 / Wave 2，将直接导致多份既有测试挂红、悬赏 2 档大量流派放不出绝招、战斗状态签在播放态与静止态来回闪变、`pt` 态势码 `13/14` 不可达且被毒发/定身清空、悬赏赏银反被意外削弱，以及护镖 3 档被满级号原地刷钱。

**必须先出 Spec v1.1 逐项闭环以下全部 P0 与 P1 后，方可复审签发 `PASS` 并开工 Wave 1。**

---

## 二、P0 阻断缺陷清单（5 项，全部必须修改规格后放行）

| 编号 | 模块 | 缺陷摘要 | 必改目标 |
| :--- | :--- | :--- | :--- |
| **`P0-01`** | 全仓测试迁移矩阵 | 规格仅列出 6 份必迁测试，漏掉 **6 份必挂硬断言测试**（Wave 1 漏 5 份、Wave 2 漏 1 份），总必迁数至少 12 份 | 补全 12 份必迁清单与文件白名单 |
| **`P0-02`** | Step 0 `L-A4` / `L-A5` | 所谓「零断言白名单」直接撞碎 **4 处 `demo/mock` 既有单测** + 破坏 `ContextQuickTextRow` 铸兵实时校验；`L-A4` 13 句中 10 句被 7 份前端测试逐字断言 | 移出/保底关键字兜底，冻结逐字文案契约 |
| **`P0-03`** | 支柱一悬赏流派装配 | [bounty.ts#L63-L64](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L63-L64) 现行 `specialLv ≈ 0.5*effLv` 公式锁死 Tier 2 **14/20** 套流派主攻绝招，4 套整档 0 绝招；`流霞长鞭` 连锁 Tier 2+3 | 改为 1:1 等级拆分公式 + 调整 `R8/E6` `min_tier: 3` + 固化 24 套单字段 ID |
| **`P0-04`** | 支柱三双层状态签 | `pf !== null` 与 `pf === null` 及 `gameStore` 初始帧三条状态推导链路脱节，导致 `自滞`/`寒毒`/`回稳` 闪回旧词；`combat_help` 对 `自滞`/`寒毒` 释义空白；`STATUS_PRIORITY_TOKENS` 下标硬编码色阶错位 | 冻结单一状态推导真源与显式色阶/释义映射 |
| **`P0-05`** | 支柱三 `pt` 瞬态生命周期 | `pt` 码 `13`（换招）无战报帧且会触发回合清空；码 `14`（逃跑失败）立即被敌回合覆盖；毒发/定身跳过块缺 `pt` 会清空双方态势签；无状态 `0` 与「保留旧态」自相矛盾；`maxFpPlus === 0` 误触发码 `12` | 冻结 `pt` 完整归零/继承协议、覆盖毒发/定身/换招/逃败及 `maxFpPlus > 0` 守卫 |

---

### `P0-01` 必迁测试漏列 6 份硬挂红测试（Wave 1 漏 5 份，Wave 2 漏 1 份）

**一手证据**：
Spec §3.5（L165-168）与 §4.4（L228-231）合计仅列 6 份必迁测试，且 Wave 1 白名单（L57）写死「3 份必迁测试」。逐行扫描全仓 62 份测试后，以下 **6 份未列入规格的测试必将硬失败**：

1. [pack3-world44-bundle.test.ts#L113](file:///D:/projects/wuxia-mud/packages/content-schema/tests/pack3-world44-bundle.test.ts#L113)、[L118-L128](file:///D:/projects/wuxia-mud/packages/content-schema/tests/pack3-world44-bundle.test.ts#L118-L128)（Wave 1）：
   - `L113` 断言 `expect(reg.npcs).toHaveLength(59)` -> 新增 4 名护镖匪首后变为 **`63`**，必挂；
   - `L118-L128` 断言 `anchorIds` 精确 9 个 -> `anping_yamen` 新增 `anchor_anping_yamen` 后变为 **`10`** 个，必挂；
   - 注：`L185` 断言 `expect(placedNpcIds.size).toBe(59)`，因 4 名护镖匪首为孤立战斗 NPC 不挂 `node.npcs`，`placedNpcIds.size` 维持 `59`，测试中需明确区分 `reg.npcs.length === 63` 与 `placedNpcIds.size === 59`。
2. [pack2-sects-bundle.test.ts#L134-L141](file:///D:/projects/wuxia-mud/packages/content-schema/tests/pack2-sects-bundle.test.ts#L134-L141)（Wave 1）：
   - 该测试独立编译 `['anping_town', 'pack2_sects']`，断言 `anchorIds` 精确 5 个；由于 `anchor_anping_yamen` 加在 `anping_town/maps.yaml`，Pack 2 独立编译产物锚点变为 **6 个**（多出 `anchor_anping_yamen`），必挂。
3. [v1010-force-terminology-guard.test.ts#L47-L49](file:///D:/projects/wuxia-mud/packages/engine/tests/v1010-force-terminology-guard.test.ts#L47-L49)（Wave 1）：
   - `L47` 断言 `expect(bundle.npcs).toHaveLength(59)` -> 变为 **`63`**，必挂；
   - `L49` 断言 `expect(bundle.items).toHaveLength(82)` -> 新增 `item_misc_stolen_ingot` 与 `item_misc_tribute_jade` 后变为 **`84`**，必挂（`L48` `dialogues` 保持 `59` 不变）。
4. [v011-mechanics-and-clarity.test.ts#L254](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L254)（Wave 1）：
   - 施放 `move_swift_thrust`（`self_stun_rounds: 1`，`playerStunFromTarget` 为 `undefined`），断言 `activeStatusLabels` 包含 `'自身定身'`；[combat.ts#L1108](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1108) 改为输出 `'自身自滞(1合)'` 后必挂。
   - 附带约束：同文件 `L267/L269` 断言 `deck.fleeAction.disabledReason === '定身中'`、`deck.inhaleAction.disabledReason === '定身中'`，Spec 须明令禁止改动 `queries.ts` 的 `'定身中'` 按钮禁用文案。
5. [v112-cross-sect-mastery-and-potential.test.ts#L573-L575](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L573-L575)（Wave 1）：
   - 施放 `self_stun_rounds > 0` 招式，断言 `activeStatusLabels` 包含 `` `自身定身(${selfStunMove.self_stun_rounds}合)` `` -> 改为 `'自身自滞(...)'` 后必挂。
6. [viewport-smoke.mjs#L1058](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L1058)（Wave 2）：
   - `L990` 已将 `'anping_yamen'` 放入 `visitedNodeIds`，`L1058` 断言 `flyMetrics.anchorCount === 9` -> `anchor_anping_yamen` 上线后实测为 **`10`**，必挂。

**精确修复要求**：
将 Wave 1 必迁清单由 3 份扩至 **8 份**，Wave 2 必迁清单由 3 份扩至 **4 份**（合计 12 份，另同步更新 [v100-full-hero-systems.test.ts#L653](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L653)、[L694](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L694) 的 `15,000` 注释），并在 Wave 1/2 文件白名单中放行。

---

### `P0-02` Step 0 `L-A5` 与 `L-A4`「零断言白名单」存在 4 处 `demo/mock` 直接挂测 + 铸兵实时校验失效

**一手证据**：
Spec §3.1 B（L90）与 §4.1（L188）声称 `L-A5`（28 处）与 `L-A4`（13 处）「经全仓测试扫描证实 0 断言碰撞」，并在缺少 `world_copy`（即 `anping-demo` 与 engine mock 测试）时回退为泛化短兜底（如 `'暂不可用'`/`'条件未达'`/`''`）。实测扫描全仓 62 份测试，发现 **4 处直接挂测 + 1 处线上功能退化**：

1. **`L-A5` 撞碎 [combat.test.ts#L147](file:///D:/projects/wuxia-mud/packages/engine/tests/combat.test.ts#L147)**（使用 `createMockRegistry()`，无 `world_copy`）：
   - 断言 `expect(badHeal.rejectReason).toContain('不可运功疗伤')`，命中 [cultivation.ts#L908](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L908)。回退为泛化短兜底立即失败。
2. **`L-A5` 撞碎 [cultivation-clock-replay.test.ts#L240-L241](file:///D:/projects/wuxia-mud/packages/engine/tests/cultivation-clock-replay.test.ts#L240-L241)、[L248](file:///D:/projects/wuxia-mud/packages/engine/tests/cultivation-clock-replay.test.ts#L248)**（使用 `createMockRegistry()`，无 `world_copy`）：
   - `L240/L241` 断言 `b5.rejectReason` 与 `selectRestMenuPreview(...).autoRecover.disabledReason` 包含 `'打坐修内'`，命中 [cultivation.ts#L998](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L998) 与 [queries.ts#L1441](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L1441)；
   - `L248` 断言 `b5Inj.rejectReason` 包含 `'身负内伤'`（且 `L252/L258` 断言不包含 `'打坐修内'`），命中 [cultivation.ts#L816](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L816) 与 [queries.ts#L1440](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L1440)。
3. **`L-A5` 破坏 [ContextQuickTextRow.tsx#L596](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L596) 剑炉铸兵实时命名校验**：
   - `L-A5` 包含 [forge.ts#L71](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L71) 与 [forge.ts#L79](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L79)（在 `validateCustomWeaponBaseName(rawName: string)` 内部）。
   - 该函数**不接收 `reg: ContentRegistry`**，而 [ContextQuickTextRow.tsx#L596](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L596)（Wave 1 严禁修改）直接以单参 `validateCustomWeaponBaseName(trimmed)` 调用并将 `nc.reason` 展示给玩家。若外置 `L71/L79`，即便在 `wuxia-world` 下也会因未传 `reg` 而永远退化为泛化兜底提示，破坏真实线上校验体验。
4. **`L-A4` 撞碎 [storage-and-shell.test.tsx#L233](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L233)**（加载 `anping-demo`，无 `world_copy`）：
   - 打开 `tab-skills` 后断言 `expect(screen.getByText(/身负内伤/)).toBeInTheDocument()`，直接命中 [PureTextOverlaySheet.tsx#L329](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L329)（`'身负内伤：吃金创药、客栈休息或运功疗伤。'`）。若回退为空串或无「身负内伤」字样立即失败。
5. **`L-A4` 的「零断言」标注失实**：
   - 实测 13 处 `L-A4` 文案中有 **10 处** 被 7 份前端测试在 `wuxia-world` 下逐字或子串断言：[v101#L142](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v101-compass-learn-more.test.tsx#L142)、[v103#L123,L228,L304,L359,L361](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v103-human-ux-overhaul.test.tsx#L123)、[v104#L84,L261](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v104-minimal-skills-and-combat-ux.test.tsx#L84)、[v105#L80](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx#L80)、[v106#L104](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v106-entry-slots-and-special-ux.test.tsx#L104)、[v108#L176](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L176)、[v110#L138](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L138)。虽然在 `wuxia-world` 下可通过 `world_copy.ui` 渲染通过，但任何润色/删改都会直接撞测。

**精确修复要求**：
- 从 `L-A5` 中**移除 `forge.ts:L71, L79`**（或改为 `validateCustomWeaponBaseName(rawName, reg?)` 并在 Wave 2 透传 `registry`，同时保留明确中文短兜底 `'须为2至4个纯汉字'` / `'名讳不合规范'`）；
- 对 `cultivation.ts:L908`、`L998`、`L816`、`queries.ts:L1440`、`L1441` 与 `PureTextOverlaySheet.tsx:L329` 在规格中强制锁定**含断言关键字的最小短兜底**（分别为 `'战中不可运功疗伤'`、`'请先打坐修内'`、`'身负内伤，请先疗伤'`、`'身负内伤，请先疗伤'`、`'回安全区打坐修内'`、`'身负内伤，请先疗伤'`），确保无 `world_copy` 的 `anping-demo` 与 mock 测试 100% 通过；
- 在规格中明确 `world_copy.ui[0..12]` 须与现有 13 处文案**逐字完全一致**（禁止改词），并在包体预算表中扣除短兜底净增（约 `+100 ~ +140 B`，详见 `P1-06`）。

---

### `P0-03` 悬赏 `buildBountyTargetNpc` 等级公式锁死 Tier 2 绝大多数流派绝招（4 套整档 0 绝招、`流霞长鞭` 连锁两档）

**一手证据**：
对照 [bounty.ts#L63-L64](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L63-L64)：
```ts
const pairedBasicLv = clampInt(targetEffLv, 1, 255);
const pairedSpecialLv = clampInt(targetEffLv - Math.floor(pairedBasicLv / 2), 1, 255);
```
该公式导致 `pairedSpecialLv ≈ 0.5 * targetEffLv`。而 `combat.ts:L1723` 检查绝招解锁看的是 **专精招式等级 `lv < move.unlock_level`**（而非有效等级 `effLv`）。在 Spec §3.2 规定的 Tier 2 区间（`scaledEffLv = 45..104`），`pairedSpecialLv` 仅为 **`23..52`**！

脚本对全部 24 套流派的 `unlock_level` 实测结果如下：
- **14 / 20 套 Tier 1~2 流派**在**整个 Tier 2（`effLv 45..104`）**内主攻绝招 100% 锁死（`atkMinLv >= 55 > 52`），包括 R2/R3/R5/R7/R8/R9/R10 与 E2/E3/E4/E6/E8/E9/E10；
- **4 套流派（`R7 枯骨手`、`R8 血煞姬`、`R9 青面豺`、`E6 梅影女侠`）**在**整个 Tier 2** 内主攻、轻功、内功三槽 **全部 0 招可用**，升级 `ai_profile: 'master'` 后依然退化为纯平 A 木桩；
- **`R8 血煞姬` 与 `E6 梅影女侠`**主修 `skill_huajian_liuxia_whip`（`长袖拂兵` `unlock_level = 100`、`落霞连鞭` `unlock_level = 120`），在现行公式下直至 `effLv = 200`（Tier 4！）前都锁死，连 **Tier 2 与 Tier 3 全程** 无法放出一记鞭法绝招！
- 此外，`#1196` §3.1 B 表中 R2/R3/E3 写了双武功切档（`清霜短刀/开山劈风刀`、`清风剑法/初雪十三式->寒梅剑法`），而 Spec §3.1 A `BountyArchetypeDef` 仅定义单一 `atk_skill: string`，规格未冻结究竟取哪个技能 ID。
- 同时核对 [v112-cross-sect-mastery-and-potential.test.ts#L605-L609](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L605-L609)：该测试对 `scaledEffLv > 300` 的悬赏目标强制读取 `target.combat_stats.equipped_skills.unarmed`、`skill_levels[unarmedId]`、`skill_levels['basic_unarmed']`，并严格断言 `Math.floor(bLv / 2) + spLv === b.scaledEffLv`。

**精确修复要求**：
1. 将 [bounty.ts#L63-L64](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L63-L64) 改为贴近真实玩家 1:1 练功比例的精确恒等拆分：
   ```ts
   const pairedSpecialLv = clampInt(Math.ceil((targetEffLv * 2) / 3), 1, 255);
   const pairedBasicLv = clampInt((targetEffLv - pairedSpecialLv) * 2, 1, 255);
   ```
   数学验证：对全部整数 `targetEffLv in [1, 382]`，恒有 `1 <= pairedBasicLv, pairedSpecialLv <= 255` 且 **`Math.floor(pairedBasicLv / 2) + pairedSpecialLv === targetEffLv`**（精确通过 `v100:L1407-1409` 与 `v112:L609`）。此时 `effLv = 90` 对应 `specialLv = 60`、`effLv = 104` 对应 `specialLv = 70`、`effLv = 150` 对应 `specialLv = 100`，Tier 2 中后段与 Tier 3 即可全面释放各派绝招；
2. 强制规定：**即使持兵流派也必须将 `equipped_skills.unarmed` 设为 `arch.unarmed_skill`，并按同档 `(pairedBasicLv, pairedSpecialLv)` 写入 `basic_unarmed` 与 `arch.unarmed_skill`**（既防玩家缴械后崩溃，又 100% 满足 `v112:L606-609` 断言）；
3. 将 `R8 血煞姬` 与 `E6 梅影女侠` 的 `min_tier` 上调为 **`3`**（避免 `unlock_level = 100` 的 `流霞长鞭` 在 Tier 2 全程哑火），并在仓内规格书中冻结全部 24 套流派的精确单字段 `atk_skill` / `unarmed_skill` / `dodge_skill` / `force_skill` ID（明确取消 `A/B` 歧义写法）。

---

### `P0-04` 双层状态签存在播放态/静止态/初始帧三路脱节、`combat_help` 释义空白及色阶下标错位

**一手证据**：
对照 [PureTextStatusHeader.tsx#L55-L118,L198-L209](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L55-L118)、[gameStore.ts#L1236](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1236) 与 [ContextQuickTextRow.tsx#L209](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L209)，Spec §4.3 仅描述了从 `pf.activeStatusLabels` 解析，漏掉了 4 处强耦合链路：

1. **静止态 / 极速态 / 播放结束态 / 读档重入（`pf === null`）全量退化回旧词**：
   - `PureTextStatusHeader.tsx:L199` 调用 `parseStatusTokens(pf ? pf.activeStatusLabels : null, enemyName, self, ac?.activeStatuses, self ? ac?.playerStunRounds : ac?.enemyStunRounds)`，当 `pf === null` 时**丢弃了** `ac.playerStunFromTarget`、`ac.enemyStunFromTarget`、`ac.playerStunImmunityRounds`、`ac.enemyStunImmunityRounds`；
   - `collectCombatStatusItems`（`L87-L94`）中 `L88` 硬编码敌方为 `'定身'`、`L92` 无视 `st.sourceName === '寒毒'`；
   - 结果：播放态刚显示的古金 `自滞 1合`、`寒毒 2合`、`回稳 1合`，一旦 `finishBeatPlayback()` 将 `pFrame` 置 `null`（或处于极速模式 / 刷新读档），**瞬间闪变为红色 `定身 1合`、`中毒 2合`、且 `回稳 1合` 凭空消失**！（[cr-round1-regressions.test.tsx#L492](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L492) 正是在 `fastForwardBeats()` 后于 `pf === null` 路径断言的！）
2. **新一合 Beat 1/2 初始帧闪回旧词（持续 ~720ms）**：
   - [gameStore.ts#L1236](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1236) 构造初始 `pFrame.activeStatusLabels` 时直接调 `collectCombatStatusItems(prevCombat, ...)`，默认 `selfStunWord = '定身'` 且无视 `playerStunFromTarget`/`enemyStunFromTarget`/`sourceName === '寒毒'`，下一回合开拍瞬间同样闪红 `定身` 与 `中毒`。
3. **`combat_help` 抽屉对 `自滞` 与 `寒毒` 释义为空白**：
   - [ContextQuickTextRow.tsx#L209](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L209) 调用 `collectCombatStatusItems(ac, deck.enemyName, '定身', pf ? pf.activeStatusLabels : null)`；
   - `PureTextStatusHeader.tsx:L77-L78` 仅匹配 `w === '定身' || w === '僵直'`、`w === '回稳'` 和 `META_VALS`。传入 `'自滞'` 或 `'寒毒'` 时 `d` 为 `''`（抽屉渲染空释义），且 `pf === null` 时仍硬传 `'定身'`。
4. **`STATUS_PRIORITY_TOKENS` 下标硬编码色阶错位风险**：
   - `PureTextStatusHeader.tsx:L56, L201-L205` 用位置下标判定样式：`idx === 0` 为 `'hcb'`，`idx > 0 && idx < 3` 为 `'span-damage'`。若插入 `'自滞'` 或 `'寒毒'` 而不重构为显式词项分支，会导致 `缴械`/`中毒`/`自滞` 样式与 `· 无法出招` 后缀错位。
5. **事实纠偏（`寒毒` 生效范围）**：
   - 经全仓核查，`sourceName === '寒毒'` 仅由**神兵「寒毒」铭纹**（[combat.ts#L1453](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1453)）写入；门派招式 `寒锋侵脉` / `迷烟障目` 经 [combat.ts#L998](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L998) 写入的是 `move.name`（`'寒锋侵脉'` / `'迷烟障目'`），且 `combat.ts:L836` 同槽覆盖会改写 `sourceName`。Spec 须如实写明 `寒毒` 仅对应铭纹源名（或在 `combat.ts:L1117` 明确若需覆盖 `寒锋侵脉` 则按规则判定，避免测试预期与引擎真源不符）。

**精确修复要求**：
- 在规格中冻结**单一状态派生真源**：`collectCombatStatusItems` 必须直接读取 `ac.playerStunFromTarget`、`ac.enemyStunFromTarget`、`ac.playerStunImmunityRounds`、`ac.enemyStunImmunityRounds` 及 `st.sourceName === '寒毒'`（移除易误用的默认参数 `selfStunWord = '定身'`），并补全 `'自滞'`（`self ? '收招微滞，无法出招' : '收招微滞，暂难反击'`）与 `'寒毒'`（`'每合损耗气血'`）的释义映射；
- `PureTextStatusHeader.tsx:L199`（`pf === null`）、`gameStore.ts:L1236`（Beat 1/2 初始帧）、`ContextQuickTextRow.tsx:L209`（`combat_help`）全部统一复用该真源；
- 显式冻结胶囊样式、排序与后缀映射表（不再依赖 `idx < 3` 魔数）：`定身` -> `.hcb` + 宽后缀（`maxCap=3`）；`自滞` -> `.span-accent` + 宽后缀（`maxCap=3`）；`缴械`/`中毒`/`寒毒` -> `.span-damage`；其余负向减益 -> `.span-accent`；正向增益 -> `.span-heal`；`回稳` -> `.span-parry`（排常规增益之后、态势签之前）；`pt` 虚线签 -> `.vs-pt` + `sev` 对应类（仅 `mechCount < maxCap` 时追加）。

---

### `P0-05` 战斗 `pt?: [number, number]` 生命周期存在 5 处引擎/播放链路矛盾（码 `13/14` 失效、毒发/定身清屏、`maxFpPlus=0` 误触发）

**一手证据**：
逐行对照 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts) 与 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts) 的每条 `combat_turn` 发射路径，Spec §3.4 & §4.3 存在 5 处不可直接实现的矛盾：

1. **态势码 `13 变招易势` 根本无法到达 UI，且会清空当前回合 `pt`**：
   - [combat.ts#L2616](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2616) `resolveCombatSwitchSkillInPlace` 仅返回 `createNoticeBlock`（`kind: 'system_notice'`，**无 `frameSnapshot`**），不是 `combat_turn`。
   - 更糟的是，玩家在新回合先「换招」时，[gameStore.ts#L1188](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1188) 因 `activeStageRound !== actionRound` 会把 `baseStage` 重置为 `[makeRoundHeader(...)]`，把上一回合末条 `combat_turn` 扫出 `s.blocks`，导致按「读 `s.blocks` 末条 `combat_turn` 的 `frameSnapshot.pt`」规则查找时，双方 `pt` 直接归空，码 `13` 永远不会显示。
2. **态势码 `14 退路受封` 在同一 `step()` 内立即被敌回合覆盖**：
   - [combat.ts#L2656-L2658](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2656-L2658) 逃跑失败仅推一条 `system_notice`（无 `frameSnapshot`），随后立即调用 `finishPlayerTurnInPlace` -> `handleEnemyTurnInPlace`。敌方出招发出的 `combat_turn` 会立即覆盖 `pt`，在极速模式与播放结束后码 `14` 彻底不可见。
3. **回合末毒发（`emitPoison`）与定身跳过（`emitStunTurn`）会抹除本回合双方 `pt`**：
   - [combat.ts#L2266](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2266) `emitPoison` 与 [combat.ts#L1225](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1225) `emitStunTurn` 均通过 `pushCombatBlock` 追加在出招之后的 `combat_turn` 块。只要本回合任意一方毒发或定身跳过，若这两处不带/不继承 `pt`，它们将成为 `s.blocks` 末条 `combat_turn`，把前面刚打出的 `pt` 直接擦除。
4. **「绝不存 `ActiveCombatState`」与「单侧更新保留另一侧旧态」的语义矛盾**：
   - Spec §3.4 禁止把 `pt` 存入 `ActiveCombatState`（确保 0 存档变更），但 `#1197` §3.2(B) 要求玩家「吸气平复」时我方显示 `11 调息回稳`、同时敌方**保留**上回合的 `6 刚遭重创`，而任意一方 `hp <= 0` 又必须**清零**。
   - 若引擎无状态地给另一侧填 `0`，UI 无法区分 `0` 究竟代表「保持上一帧态势」还是「显式清除（如死亡/开战）」。
5. **态势码 `12 运劲蓄势` 存在 `maxFpPlus === 0` 假阳性缺陷**：
   - `#1197` 给出的判定式为 `fpSpent >= maxFpPlus * 0.67`。当玩家或低阶敌人无内功/无加力（`maxFpPlus === 0` 且 `fpSpent === 0`）时，`0 >= 0` 恒为 `true`，会导致裸手无内力平 A 也错误挂出 `12 运劲蓄势`！且 `emitStrikeTurn` 当前入参 `ctx[6]` 是 `fpPlus` 档位而非实际消耗 `fpSpent`（内力枯竭时 `fpSpent` 为 `0`）。

**精确修复要求**：
1. 在规格中明确定义 `pt` 的**三态瞬态合并协议**（0 存档字段、0 PRNG 漂移）：
   - 引擎每帧输出的 `frameSnapshot.pt = [selfCode, enemyCode]` 中，`1..14` 表示本帧新态势，`0` 表示「该侧本帧无新事件（保持前态）」；`actorHp <= 0` 或 `targetHp <= 0` 由 UI 渲染层直接强判不显示该侧态势签（开战/读档/战后清除内存 `lastPt = [0, 0]`）；
   - `gameStore` 维护纯内存瞬态字段 `lastPt: [number, number]`（不入存档，战始/读档/脱战清 `[0, 0]`），每次收到带 `frameSnapshot.pt` 的播放帧或 `step()` 结算帧按 `next[i] = pt[i] || prev[i]` 逐帧归并；单帧 `pFrame` 与静态渲染统一从归并后的 `lastPt`（播放中则跟随当前已应用的 `pf` 归并值）读取，彻底根除 `emitPoison` / `emitStunTurn` / 回合切页擦除 `pt` 问题；
2. 明确码 `13` 与码 `14` 的精确落地路径：
   - `resolveCombatSwitchSkillInPlace`（`combat.ts:L2616`）在返回的 `system_notice` 块附带 `frameSnapshot`（含 `pt: [13, 0]`），或由 `gameStore` 识别 `COMBAT_SWITCH_SKILL` 成功时更新瞬态 `lastPt[0] = 13`（并避免 `baseStage` 重置清空 `lastPt`）；
   - `resolveCombatFleeInPlace` 逃跑失败（`combat.ts:L2656`）的 `warning` 块附带 `frameSnapshot`（含 `pt: [14, 0]`），且紧随其后的敌方攻击若未产生我方新守势码（即 `pt[0] === 0`）则自然保留 `14`，若敌方重创/招架/闪避触发我方新守势码则自然切换为新态势；
3. 为码 `12 运劲蓄势` 增加严格前置守卫：**`fpSpent > 0 && maxFpPlus > 0 && fpSpent >= maxFpPlus * 0.67`**，并核实将实际扣减后的 `fpSpent`（非配置档位 `fpPlus`）传入态势推导函数；
4. 明确**回放页（Combat Replay）**行为：战报回放仅渲染文字 `TextBlock`，不展示顶部双卡 `pt`，因此对回放无串帧风险，须在规格中一句话锁死该边界。

---

## 三、P1 重要工程缺陷清单（6 项，建议随 Spec v1.1 一并修复）

### `P1-01` Spec §3.2 悬赏赏银公式误将现行 `* 18` 降为 `* 14`，意外削弱全部中前期玩家赏银

**一手证据**：
实测仓库 [bounty.ts#L256](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L256) 现行公式为：
```ts
let rawGold = Math.floor((60 + Math.sqrt(Math.max(1, scaledExp)) * 18) * scale);
```
而 Spec §3.2（L111）写为 `* 14`，导致：
- 对 `exp < 700,000` 的玩家：第 1 环赏银直接倒降 **`-22.2%`**，第 2 环 `-14.4%`，第 3 环 `-6.7%`，甚至 5 环平均倍率 `14 * 1.22 = 17.08` 仍低于现行 `18.0`（**-5.1% 净削弱**）！
- 即便对 `235.8万` 满级号，第 1 环在 `scale = 0.85` 时仅得 `17,050 两`，低于预期；且与 `v1.1.6`「提升悬赏打钱畅快感」的核心目标相悖。

**精确修复要求**：
保留现行基准系数 **`* 18`**，叠加正邪对称 `+15%`、5 环连缉 `[1.0, 1.1, 1.2, 1.3, 1.5]` 与 `BOUNTY_GOLD_CAP = 25_000` 封顶（15 万经验 `scale=1` 约 `7,031 ~ 10,546 两/单`，235.8 万经验稳定顶格 `25,000 两/单`，1 单即破 2 万初铸卡炉）。

---

### `P1-02` 驿道 4 档护镖存在满级原地刷钱漏洞、匪首数值严重欠定义、且战败文案漏改「抱拳退走」

**一手证据**：
1. **3 档无经验上限造成零跑路刷钱漏洞**：Spec §3.2（L123）三档重镖仅设 `exp >= 200,000` 无上限，235.8 万经验满级号可在沈少游原地零移动、零冷却反复 1~2 回合秒杀 `hp 1,650 / atk 46 / pdef 36` 的 `npc_p3_escort_bandit_3` 拿 `10,500 + 赃物期望 945 = ~11,445 两`；
2. **重复决斗 1.0x 满额经验/潜能溢出**：[combat.ts#L207](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L207) 仅对 `bounty_target_` 启用 `0.4x` 决斗成长系数，`npc_p3_escort_bandit_1..4` 若按普通决斗 `1.0x` 结算，4 档大镖原地无限刷将同时碾压切磋、悬赏与挂机成长；
3. **4 名匪首核心字段未冻结**：Spec §3.2（L121-124）仅给出 `exp / hp / atk / pdef`，未给出 `str / agi / int / bon / fp / maxfp / fp_plus / hit / eva / skill_levels / equipped_weapon_id / equipped_skills / alignment / role_tag / kill_morals_delta`。而 L2a 校验强制要求 `equipped_skills` 必须在 `skill_levels` 中实存且 `maxmp = 0`、`name <= 6` 字；
4. **击溃文案漏网**：Spec §3.2（L105）修 [combat.ts#L2152](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2152) 仅判断 `npc.id.startsWith('bounty_target_')`，导致 4 名 `killable: false` 劫匪首领战败后依然输出违和的「对方抱拳退走」（已核查全仓 0 份测试断言 `'抱拳退走'`，且归墟双 Boss `npc_p3_guixu_shadow`/`npc_p3_guixu_mingxin` 不受影响）。

**精确修复要求**：
- 三档重镖加经验上限 `exp < 1,200,000`（与一档 `<150k`、二档 `<800k` 对齐），四档大镖匹配终局强度并在 `Gate-M5F` 验证满级号回合数 `>= 6` 合；
- 在 [combat.ts#L207](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L207) 将 `npc_p3_escort_bandit_` 纳入与 `bounty_target_` 一致的 `0.4x` 重复决斗成长缩放，避免护镖冲垮切磋/悬赏的经验潜能定位；
- 在规格书中完整冻结 4 名匪首的 YAML 全字段数值与武功装配（参照 Pack 3 同经验段六岭寨主标尺）；
- [combat.ts#L2152](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2152) 溃逃文案判定扩展为 `npc.id.startsWith('bounty_target_') || npc.id.startsWith('npc_p3_escort_bandit_')`。

---

### `P1-03` `rumor_guides` 放置归属未锁死存在分包编译崩库陷阱 + `anping-demo` `.default()` 防护缺失

**一手证据**：
1. [anping-town-bundle.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/anping-town-bundle.test.ts) 单独编译 `['anping_town']`，[pack2-sects-bundle.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/pack2-sects-bundle.test.ts) 单独编译 `['anping_town', 'pack2_sects']`。Spec §3.1 A（L78）允许将 `rumor_guides` 放在「三包各自或统一 `pack3_jianghu_finale/patches.yaml`」。但 `rumor_anping_six_steles` 虽然在 `anping_town` 创建，其多阶段导引引用了 Pack 2/3 掌门房间与 `key_p3_stele_*`！若拆放在 `anping_town/patches.yaml`，分包编译的 L2a 校验（`node_id in nodeSet`、`validateConditionRefs`）**必将直接报错**；
2. [cli.ts#L473-L482](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L473-L482) 与 [L586-L587](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L586-L587) 控制 `patches.yaml` 识别与可选键写入，且 `L601` 明确会用 Zod normalized bundle 重算 `content_hash`。若在 [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts) 对任何新字段误加 `.default(...)`，将立刻把新键写入 `anping-demo.bundle.json`，击碎 SHA-256 `BBE50409...` 0 diff 红线。

**精确修复要求**：
- 强制锁定：**全部 29 条 `rumor_guides` 与 `bounty_pool` 统一放于 `content/packs/pack3_jianghu_finale/patches.yaml`**（`world_copy` 与 `combat_prose.pt` 放 `anping_town/patches.yaml`，不跨包引用任何 Pack 2/3 ID）；
- 强制锁定：`schemas.ts` 4 项新字段严禁使用 `.default(...)`；`cli.ts:L473-482` 补齐 3 个新顶层 patch 键探测，`cli.ts:L586-587` 严格使用 `...(x !== undefined ? { x } : {})` 条件展开，确保 `anping-demo.bundle.json` 字节级 0 diff 与 `zod_leaks = 0`。

---

### `P1-04` `.nsh -> .gd-bar` 升级漏掉 `data-testid="next-step-hint"` 既有测试契约

**一手证据**：
[v020-plain-ux-auto-shop.test.tsx#L45](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v020-plain-ux-auto-shop.test.tsx#L45) 断言 `expect(screen.getByTestId('next-step-hint').textContent).toContain('安平武馆')`，[viewport-smoke.mjs#L472](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L472) 亦直接查询 `[data-testid="next-step-hint"]`。Spec §4.2（L199）仅写「原 1 行 `.nsh` 升级为 `.gd-bar`」，未冻结 `data-testid` 归属。

**精确修复要求**：
在 Spec §4.2 显式锁定：回退 `selectNextStepHint` 路径（含 0 悬赏 0 传闻 0 钉选新开局与高危伤势休整优先态）必须继续保留 `data-testid="next-step-hint"`；活跃引路条 `.gd-bar` 使用独立 `data-testid="map-guide-bar"`（及 `map-guide-fly-btn` / `map-guide-cycle-btn` / `map-guide-clear-btn`）。

---

### `P1-05` `hash.ts`（`L-B1`）替换 `TextDecoder` 遗漏 `ignoreBOM: true`，存在 UTF-8 BOM 等价性缺口

**一手证据**：
Spec §3.1 B（L91）写明替换为 `new TextDecoder('utf-8', { fatal: true })`。浏览器/Node 标准中 `TextDecoder` 默认 **`ignoreBOM: false`**，会自动吞掉输入首部的 `0xEF 0xBB 0xBF`（U+FEFF），与现行 [hash.ts#L18-L43](file:///D:/projects/wuxia-mud/packages/engine/src/hash.ts#L18-L43) 手写 `utf8BytesToString` 完整保留 `\uFEFF` 的行为不等价。

**精确修复要求**：
将 Spec §3.1 B 修正为 **`new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })`**，并在 `v116` 单测中补充 UTF-8 BOM 往返与非法字节 `0xff` 抛错用例。

---

### `P1-06` `code_gzip9` 预算表对 `L-B4` 与兜底回退偏乐观 + 规范关键明细耦合至临时 scratch 目录

**一手证据**：
1. Spec §2（L39）将 `L-B4` 直接按 `#1199` 的理论上限 **`-220 B`** 入账（`#1199` 实际区间为 `-100 ~ -220 B`，且未计入 `P0-04` 补齐 `pf === null` / `gameStore` / `combat_help` 三路同步新增的 JS 体积约 `+90 ~ +140 B`）；同时 `P0-02` 补齐 `L-A4`/`L-A5` 关键字短兜底 + `wc()` 封装也会回吐约 `+100 ~ +140 B`。按保守口径重算：
   - 修正后预计终值约为 **`183,030 ~ 183,680 B`**（对比 Spec 写的 `182,786 ~ 183,376 B` 偏紧约 `+250 ~ +300 B`）；
   - 距软门禁 `184,120 B` 仍有 **`+440 ~ +1,090 B`**，距 `184,320 B` 硬红线有 **`+640 ~ +1,290 B`**，且有 `L-A6/L-A7`（`-632 B`）战略储备，**宏观预算仍完全可控**，无需碰 `vite.config.ts`，但预算表必须如实按保守区间记账；
2. Spec v1.0（L7, L90, L99, L134, L188）将 24 套流派详表、28 处 `L-A5` 行号映射、13 处 `L-A4` 行号映射、29 条 `rumor_guides` 定义全部外链到会话临时目录 `C:\Users\youhu\.gemini\antigravity\brain\d9387f6f-...\scratch\v116-analysis\`，而非固化在仓库 `docs/plans/v1.1.6/` 内，后续 Wave 实施与离线回溯缺乏仓内单一真源。

**精确修复要求**：
- 更新 Spec §2 预算表为保守口径（`L-B4` 按 `-100 ~ -180 B`、扣除 `P0-02`/`P0-04` 兜底与同步开销），保持 Wave 1 门禁 `<= 183,500 B`、终版门禁 `<= 184,120 B < 184,320 B`；
- 将 24 套悬赏流派精确 ID 表、4 名护镖匪首全字段数值表、`L-A4`/`L-A5` 精确行号与兜底表、29 条 `rumor_guides` 阶段表收敛进仓内 `docs/plans/v1.1.6/`（附表或附录），消除对临时 scratch 路径的依赖。

---

## 四、P2 精度与体验加固建议（4 项，非阻断但建议一并修订）

1. **3 条 `rumor_guides` 阶段条件微调（防状态瞬间跳变或 NPC 指向不准）**：
   - `rumor_p3_jianlu_valley`：[audit3] 证实 `flag_p3_jianlu_trial_done` 与 `resolve_rumor` 在同一对话选项 `verify_jianlu_trial` 原子触发，故阶段切换不应看 `flag_p3_jianlu_trial_done`，应改为 `when: { type: 'npc_defeated', npc_id: 'npc_p3_jianlu_shen_qingshuang', min_count: 1 }`（未击败 -> 切磋沈青霜，击败后 -> 交谈复命）；
   - `rumor_anping_six_steles` 终步（集齐 6 碑赴 `guixu_altar`）：按道德拆两步——`morals < 100` 指向 `npc_p3_guixu_mingxin`，`morals >= 100` 指向 `npc_p3_guixu_shadow`，到房后精准高亮对应终局 Boss；
   - `rumor_p2_q4_chenbo`：拆分为「未败 `npc_p2_bagua_traitor` -> 高亮叛徒」与「已败叛徒 -> 高亮 `npc_p2_bagua_chenbo` 领残卷/换拳谱」。
2. **360px 极端场景 CSS 裕度加固**：
   - 极限 4 行双卡顶栏高度按实测行高推算约 `~204px`（距 `210px` 仅余 `6px`，比 Spec 所称 `197~201px` 更紧）；且 `.vs-sts > span` 在 `padding: 1px 7px` 下，3 枚胶囊含宽 `定身 · 无法出招` 与 `+N` 宽度约 `294~309px / 316px`。建议将 `.vs-sts > span` 横向内边距收至 `1px 6px`（省出 `+8px` 横向裕度，杜绝极端字符宽下折行）；
   - `.compass-btn` 为 `inline-flex`，裸文本节点与 `<span className="cp-g">` 同行时无法触发 `text-overflow: ellipsis`。建议文本部分包一层 `min-width: 0; overflow: hidden; text-overflow: ellipsis` 的 `<span>`，彻底锁死 `360px` 零溢出。
3. **放弃连缉二次确认防误伤提示**：
   - [PureTextOverlaySheet.tsx#L761](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L761) 弃单确认文案建议在 `Number(state.vars['bounty_streak'] ?? 0) > 0` 时追加「（将清零连缉）」，防止玩家误清第 4/5 环高倍率。
4. **连击 `pt` 码 `12` / `pt` 索引越界兜底**：
   - 渲染读取 `combat_prose.pt[code - 1]` 时确保校验 `code >= 1 && code <= ptBank.length`，任何越界或缺失静默降级不渲染，零运行时异常。

---

## 五、五大红队审查维度全量核验矩阵

| 审查维度 | 核验项 | 状态 | 关键一手证据 |
| :--- | :--- | :---: | :--- |
| **1. Schema 与冻结基线** | `CONTENT_SCHEMA_VERSION = 1` 与 `zod_leaks = 0`（`registry.ts` 零 Zod 引入） | PASS | [registry.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/registry.ts) 仅引用类型；`cli.ts` 仅构建期校验 |
| | `anping-demo.bundle.json` SHA-256 `BBE50409...` 严格 0 diff | WARN (`P1-03`) | 须严禁新字段 `.default(...)` 并条件展开 `cli.ts:L586-587` |
| | `SaveEnvelope v1` / `WXM1` 老存档 100% 兼容 | PASS | `ActiveBountyState` 仅增可选 `archId?`/`streakRank?`；`pt` 与指引态不落盘 |
| | 分包编译（`anping_town` / `pack2_sects`）L2a 兼容性 | FAIL (`P1-03`) | `rumor_guides` 须全部固化于 `pack3_jianghu_finale/patches.yaml` |
| **2. 悬赏 24 流派与 4 档护镖** | 全部 16 件兵器 ID、35 门武功及 Cleanroom 禁词检查 | PASS | 全量 ID 在 `wuxia-world.bundle.json` 实存且 `weapon_type`/槽位 100% 匹配，0 禁词冲突 |
| | `buildBountyTargetNpc` 等级装配与 `ai_profile: 'master'` 绝招可用性 | FAIL (`P0-03`) | `bounty.ts:L63-64` 锁死 Tier 2 14/20 流派主攻绝招与 4 套全槽；需 2/3 恒等公式 + `unarmed` 兜底 |
| | 快缉 7 室外白名单与 `anping-demo` 兜底 | PASS | 实测精确收敛 7 点，排除全部 5 深岭与归墟古坛，`anping-demo` 走兜底链 |
| | 悬赏赏银公式与 5 环连缉 | FAIL (`P1-01`) | 现行 `bounty.ts:L256` 为 `* 18`，Spec 写 `* 14` 误削中前期赏银 `-22%` |
| | 沈少游孤立 NPC `start_combat` / 战中读档 / `mode: both` 当铺防套利 | PASS | `save.ts:L637`、`combat.ts:L2303/2311` 原生支持；9 件货品均满足 `buy > pawn`，0 刷钱差价 |
| | 护镖 4 档数值定义、刷钱防护与溃逃文案 | FAIL (`P1-02`) | 3 档缺经验上限、缺 0.4x 成长缩放、缺全字段数值、`combat.ts:L2152` 漏判护镖匪首 |
| **3. 统一 BFS 地图指引与 29 传闻** | 29 条可追踪传闻 + 2 条风物传闻核对、`ConditionExpr` AST 表达力 | PASS (P2 优化) | 全部 29 条状态流转核验通过，仅 3 条阶段切分可更精准（见 P2-1） |
| | BFS 门控出口 / 室内禁飞 / `anping-demo` 3 节点兜底 / `v101` 兼容 | PASS | `bfsReachableNodes` + `evaluateFlyToAnchorEligibility` 完整覆盖；0 悬赏 0 传闻新开局不染罗盘 |
| | `data-testid="next-step-hint"` 既有测试契约 | FAIL (`P1-04`) | `v020:L45` 与 `viewport-smoke:L472` 硬查该 `testid`，须明令保留 |
| **4. 战斗 `pt` 与双层状态签** | 0 PRNG 漂移 / 0 存档改动 / 原有 `786/0/0` 平衡 0 扰动 | PASS | `pt` 纯瞬态推导不消费 RNG、不入存档、不改伤害/命中公式 |
| | `playerStunFromTarget` 持久化契约兼容（`v111:L201`） | PASS | 仅读不改写，兼容 `v111` 全部风控单测 |
| | 双层状态签三路真源一致性与 `combat_help` 释义 | FAIL (`P0-04`) | `pf === null`、`gameStore:L1236`、`ContextQuickTextRow:L209` 与色阶下标均脱节 |
| | `pt` 瞬态帧生命周期（14 码可达性 / 毒发 / 定身 / 慢速 3 拍 / `maxFpPlus=0`） | FAIL (`P0-05`) | 码 `13/14` 不可达/被覆盖、毒发/定身擦屏、无状态 `0` 矛盾、码 `12` 零加力误触发 |
| **5. Step 0 瘦身与 `code_gzip9`** | `forge.ts` `lastIdx = 49`、`L-B2`、`L-B3`、`clock.ts` `r=0 -> 36`、`vite.config.ts` 0 diff | PASS | 均经源码与测试一手核实完全安全 |
| | `L-A4` / `L-A5` 与全部 62 份测试零碰撞 | FAIL (`P0-02`) | 撞碎 4 处 `demo/mock` 断言 + 毁坏 `forge` 实时校验 + 10/13 `L-A4` 实为逐字断言句 |
| | `hash.ts`（`L-B1`）边界等价性 | FAIL (`P1-05`) | 缺少 `ignoreBOM: true` 导致吞 `\uFEFF` |
| | `code_gzip9 <= 184,120 B < 184,320 B` 数学可行性 | PASS (需校准 `P1-06`) | 修正保守终值 `183,030 ~ 183,680 B`（含 `-632 B` 战略缓冲），无需改构建配置 |
| | 全仓测试迁移完整性 | FAIL (`P0-01`) | 漏列 6 份必挂测试（总必迁 12 份，详见下表） |

---

## 六、完整 12 份必迁既有测试对账表（供 Spec v1.1 直接吸收）

| 波次 | 测试文件与精确行号 | 原断言 | 迁移要求 | Spec v1.0 状态 |
| :--- | :--- | :--- | :--- | :---: |
| Wave 1 | [v111-schema-patches-and-guards.test.ts#L266](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts#L266) | `combat_prose` 14 键 | 迁为 15 键（含 `pt`），补 3 项新字段正负例及 `anping-demo` 缺席断言 | 已列 |
| Wave 1 | [pack3-world44-bundle.test.ts#L113,L118-L128](file:///D:/projects/wuxia-mud/packages/content-schema/tests/pack3-world44-bundle.test.ts#L113) | `npcs` 59、锚点 9 个 | `reg.npcs` -> `63`（`placedNpcIds` 保持 `59`），锚点 -> `10` 个（补 `anchor_anping_yamen`） | **漏列（P0-01）** |
| Wave 1 | [pack2-sects-bundle.test.ts#L134-L141](file:///D:/projects/wuxia-mud/packages/content-schema/tests/pack2-sects-bundle.test.ts#L134-L141) | 锚点 5 个 | 迁为 `6` 个（补 `anchor_anping_yamen`） | **漏列（P0-01）** |
| Wave 1 | [v1010-force-terminology-guard.test.ts#L47,L49](file:///D:/projects/wuxia-mud/packages/engine/tests/v1010-force-terminology-guard.test.ts#L47) | `npcs` 59、`items` 82 | `npcs` -> `63`、`items` -> `84`（`dialogues` 保持 `59`） | **漏列（P0-01）** |
| Wave 1 | [pack3-finale-integration.test.ts#L427-L441](file:///D:/projects/wuxia-mud/packages/engine/tests/pack3-finale-integration.test.ts#L427-L441) | 9 飞锚 | 补访 `'anping_yamen'` 迁为 `10` 飞锚 | 已列 |
| Wave 1 | [v105-exp-pacing-and-specials-vm.test.ts#L599](file:///D:/projects/wuxia-mud/packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts#L599) | 标题 `<= 15,000` | 同步标题为 `<= 25,000`（并同步 `v100:L653,L694` 注释） | 已列 |
| Wave 1 | [v011-mechanics-and-clarity.test.ts#L254](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L254) | `l.includes('自身定身')` | 迁为 `l.includes('自身自滞')`（`L267/L269` `'定身中'` 不变） | **漏列（P0-01）** |
| Wave 1 | [v112-cross-sect-mastery-and-potential.test.ts#L573-L575](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L573-L575) | `自身定身(N合)` | 迁为 `自身自滞(N合)` | **漏列（P0-01）** |
| Wave 2 | [v111-skill-tier-ui-and-combat-deck.test.tsx#L815-L881](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L815-L881) | `回稳` 隐藏 | 迁为双卡显示低权重 `.span-parry` `回稳 1合` | 已列 |
| Wave 2 | [v110-ui-stability-and-continuous-spar.test.tsx#L350](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L350) | 敌控夹具未设 `playerStunFromTarget` | 补 `playerStunFromTarget = true`，原断言不动 | 已列 |
| Wave 2 | [cr-round1-regressions.test.tsx#L483-L492](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L483-L492) | `act_liuyun_jici` 断言 `'定身'` | 迁为 `'自滞'`（覆盖 `pf !== null` 与 `pf === null` 两态） | 已列 |
| Wave 2 | [viewport-smoke.mjs#L1058](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L1058) | `anchorCount === 9` | 迁为 `anchorCount === 10` | **漏列（P0-01）** |

---

## 七、复审签字放行标准（Pass Criteria for Spec v1.1）

满足以下全部条目后，本审查官即可复审签发 **`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**：
1. **P0 全清**：`P0-01` 补全 12 份必迁测试与白名单；`P0-02` 修正 `L-A4`/`L-A5` 兜底与 `forge.ts:L71/L79` 归属；`P0-03` 落地 `2/3` 恒等拆分公式、`unarmed` 兜底、`R8/E6 min_tier: 3` 与 24 流派精确单 ID；`P0-04` 锁死三路状态单一真源、`combat_help` 释义与显式样式映射；`P0-05` 锁死 `pt` 瞬态合并/归零协议、码 `13/14` 路径、毒发/定身保态与码 `12` `maxFpPlus > 0` 守卫。
2. **P1 全清**：`P1-01` 赏银基准恢复 `* 18`；`P1-02` 护镖 3 档加上限 + `0.4x` 成长缩放 + 4 匪首全字段数值 + `combat.ts:L2152` 溃逃文案覆盖；`P1-03` `rumor_guides` 锁死在 `pack3_jianghu_finale/patches.yaml` 且禁 `.default(...)`；`P1-04` 保留 `data-testid="next-step-hint"`；`P1-05` `TextDecoder` 补 `ignoreBOM: true`；`P1-06` 校准 `code_gzip9` 预算表并将关键明细表固化至仓内 `docs/plans/v1.1.6/`。

---

## 八、R2 复审记录（针对 Spec v1.1 与仓内附表 A~E）

- **R2 审查结论**：**`SPEC-SIGN-OFF: FAIL (R2 遗留/新引入 P0=1, P1=1, P2=1)`**
- **R1 全量闭环核验**：R1 全部 **5 项 P0（`P0-01..05`）**、**6 项 P1（`P1-01..06`）** 与 **4 项 P2（`P2-01..04`）** 均已 100% 闭环落地，且对 [v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md) 附表 A~E 与 `wuxia-world.bundle.json` / 源码行号 / `check-cleanroom.mjs` 全部 53 项禁词完成自动化逐条验真：
  - **附表 A（24 套流派 + 16 兵器）**：100% ID 实存、槽位/兵种完全匹配、0 禁词；在 `sp = ceil(2*eff/3)` 公式下 24/24 流派均在所属档位内解锁主攻绝招（0 全档哑火）。
  - **附表 B（4 护镖匪首 + 2 赃物）**：全部 4 种药品、2 件兵器、12 门武功 ID 实存且数值标尺符合 Pack 3 现行 NPC 规范；`pack2_sects/dialogues.yaml` 与 `pack3_jianghu_finale/patches.yaml` 文件名完全核实。
  - **附表 C（29 条 `rumor_guides`）**：全部 29 条 `rumor_id`、节点/NPC/物品/6 张六岭密图/6 块玄岳古碑/Flag 实存，全部 `title <= 8` 字。
  - **附表 D（12 枚 `combat_prose.pt`）**：12 项全部 4 字短词 + 9 字白话释义、0 数字、0 Emoji，三态单侧协议与 `fpSpent > 0 && maxFpPlus > 0` 守卫完备。
  - **附表 E（`L-A4` 13 处 + `L-A5` 26 处）**：全部 39 处源码行号逐行核对 100% 吻合；`forge.ts:L71,L79` 已正确移出；6 处 `demo/mock` 关键字兜底均已锁定；三份规格文档均实测 UTF-8 无 BOM + LF + 0 Emoji。

### R2 拦截之 2 项新引入缺陷（均由 Spec v1.1 吸收 R1 修改产生，极小范围即可闭环）

#### `R2-P0-01` Wave 2 必迁测试与白名单漏列 2 份必挂单测 + `v111` 编译期签名破坏（由闭环 `ENG-P0-04` 引发）

**一手证据**：
Spec v1.1 §4.3（L221）正确要求 `collectCombatStatusItems(ac, enemyName, labels?)` 直接消费 `playerStunFromTarget`/`enemyStunFromTarget` 并移除原第 3 参 `selfStunWord`。经对全仓 62 份测试做 `playerStunRounds=` / `enemyStunRounds=` / `collectCombatStatusItems` 全量扫描，该改动在 `pf === null` 与单测调用点直接触发 **1 处 TS 编译失败 + 2 份未列入 Wave 2 严格白名单的必挂单测**：

1. **TS 编译失败（`tsc -r typecheck` 必红）**：[v111-skill-tier-ui-and-combat-deck.test.tsx#L796-L801](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L796-L801) 以 4 参数调用 `collectCombatStatusItems({ ... }, '周教头', '定身', ['自身回稳(1合)', '周教头回稳(1合)'])`，而 Spec v1.1 §4.4（L239）仅标明迁移 `L815-L881`。移除第 3 参 `selfStunWord` 后 `L796-801` 直接编译报错。
2. **必挂测试 #1（未在 Wave 2 白名单）**：[v108-prominent-wuxia-guide.test.tsx#L279-L280,L297,L309](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L279-L280) 手动注入 `critSt.activeCombat!.playerStunRounds = 2; critSt.activeCombat!.enemyStunRounds = 1;`（未设 `*StunFromTarget`）并经 `importFromWxm1` 进入 `pf === null` 静止态，随后断言 `combat-self-status-badges` 含 `'定身 2合 · 无法出招'`（`L297`）、`combat-enemy-status-badges` 含 `'定身 1合 · 暂难反击'`（`L309`）。按 Spec v1.1 真源会渲染为 `'自滞'`，双断言必挂。
3. **必挂测试 #2（未在 Wave 2 白名单）**：[v105-flat-specials-and-combat-help.test.tsx#L208,L229](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx#L208) 手动注入 `stMod.activeCombat!.enemyStunRounds = 1;`（未设 `enemyStunFromTarget`）并经 `importFromWxm1` 打开 `combat-help-drawer`，断言 `combat-help-statuses` 含 `'定身(1合)'`（`L229`）。按 Spec v1.1 真源会渲染为 `'自滞(1合)'`，必挂。

**精确修复要求（总必迁数 12 -> 14 份：Wave 1 保持 8 份，Wave 2 扩至 6 份）**：
- 在 Spec v1.1 §4 Wave 2 文件白名单与 §4.4 必迁表中追加：
  - [v108-prominent-wuxia-guide.test.tsx#L279-L280](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L279-L280)：夹具补 `critSt.activeCombat!.playerStunFromTarget = true; critSt.activeCombat!.enemyStunFromTarget = true;`；
  - [v105-flat-specials-and-combat-help.test.tsx#L208](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx#L208)：夹具补 `stMod.activeCombat!.enemyStunFromTarget = true;`；
  - [v111-skill-tier-ui-and-combat-deck.test.tsx#L796-L881](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L796-L881)：迁移范围前扩至 `L796`，将 `L796-L801` 同步更新为 3 参数 `collectCombatStatusItems({ playerStunRounds: 0, enemyStunRounds: 0 }, '周教头', ['自身回稳(1合)', '周教头回稳(1合)'])`。

---

#### `R2-P1-01` `combat.ts:L2152` 扩至 `npc.role_tag === 'hostile'` 误伤归墟终局双 Boss 溃逃文案

**一手证据**：
Spec v1.1 §3.2（L133）将 [combat.ts#L2152](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2152) 溃逃文案判定放宽为 `npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || npc.role_tag === 'hostile'`。
核查 `wuxia-world.bundle.json` 全部 59 名 NPC，全仓既有的 `killable: false && role_tag === 'hostile'` NPC 仅有 2 名，正是归墟古坛两大终局 Boss：`npc_p3_guixu_shadow`（黑衣剑尊，`is_boss: true`）与 `npc_p3_guixu_mingxin`（明心禅师，`is_boss: true`）。二者战后仍稳立归墟古坛等待玩家对话触发三结局，若输出「你击溃了【明心禅师】，对方气尽溃逃。」将直接破坏终局叙事一致性。

**精确修复要求**：
将 [combat.ts#L2152](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2152) 条件精确收窄为：
`npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || (npc.role_tag === 'hostile' && !npc.is_boss)`
（完整覆盖所有动态悬赏通缉犯 + 4 名护镖匪首 + 未来非 Boss 敌对匪首，同时 100% 保护归墟终局双 Boss）。

---

#### `R2-P2-01` 人物页邪道道德提示对称性（非阻断建议）
- Spec v1.1 §3.2（L126）将 `queries.ts:L926-L928` 定为 `'魔道恶名，暗榜赏银 +15%'`，建议改为 `'魔道恶名，暗榜悬赏赏银 +15%'`（保留 `'悬赏'` 关键字且与 `L923` `'官府悬赏赏银 +15%'` 严格对称）。

### R3 快速签字标准
仅需在 Spec v1.1 修正上述 `R2-P0-01`（Wave 2 必迁表扩至 6 份 + `v111:L796`）与 `R2-P1-01`（`&& !npc.is_boss`），即可在 1 轮内秒签 **`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**。

---

## 九、R3 最终复审签字记录（针对 Spec v1.2）

- **最终签字结论**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**
- **复审时间与对象**：核验 [v116-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-design-spec.md)（Spec v1.2）、[v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md)（附表 A~E）与 [v116-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-control-ledger.md)（同步至 Spec v1.2）。
- **R2 全部遗留项逐条核销**：
  1. **`R2-P0-01` [CLOSED]**：Spec v1.2 §4（L191）与 §4.4（L235-L244）已将 Wave 2 严格白名单与必迁测试扩至 **6 份**（全仓总计 **14 份**：Wave 1 `8` 份 + Wave 2 `6` 份），完整覆盖 `v111-skill-tier-ui-and-combat-deck.test.tsx:L796-L881`（`L796-L801` 4 参迁 3 参消编译错）、`v108-prominent-wuxia-guide.test.tsx:L279-L280`（补双侧 `*StunFromTarget = true`）与 `v105-flat-specials-and-combat-help.test.tsx:L208`（补 `enemyStunFromTarget = true`），总控台账（L6, L56, L66）同步一致。
  2. **`R2-P1-01` [CLOSED]**：Spec v1.2 §3.2（L133）与台账（L52）已将 `combat.ts:L2152` 溃逃文案判定精确收窄为 `npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || (npc.role_tag === 'hostile' && !npc.is_boss)`，100% 保护归墟终局双 Boss（`npc_p3_guixu_shadow` / `npc_p3_guixu_mingxin`）。
  3. **`R2-P2-01` & `#1210` [CLOSED]**：`queries.ts:L926-L928` 已定为 `'魔道恶名，暗榜悬赏赏银 +15%'` 与正道严格对称；`.gd-bar` 在 `title === nodeName` 时省略重复括号。
- **工程与架构放行声明**：全部 R1（`5×P0 + 6×P1 + 4×P2`）与 R2（`1×P0 + 1×P1 + 1×P2`）问题清零，附表 A~E 全 ID/行号/Cleanroom 零差错，无新增 P0/P1 隐患。**批准冻结 `v1.1.6` Spec v1.2 并放行启动 Wave 1 实施。**
