# 《侠影行 / wuxia-mud》v1.1.1 Wave 1 独立工程架构与复杂战斗状态机交叉审查报告（CR-Eng R1）

- **审查轮次**：Wave 1 Round 1 独立交叉 CR（#2 工程架构 / 复杂战斗状态机 / 6 阶段智能 AI / 引擎等价瘦身 / 平衡与包体门禁）
- **审查角色**：`v111-cr-eng`（严格只读，源码/YAML/测试零改动）
- **审查分支与标的**：`feat/v1.1.1-skills-ui-combat-ai`（相对 `main @ aba41d9` 共 30 个改动文件 + 2 个新增测试文件；`/ws` 任务 `20270101_v111_wave1_engine_content_ai`）
- **对照基线**：[v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md)（Spec v1.1）、[v111-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-control-ledger.md)

---

## 一、明确结论与签字裁决

- **签字裁决**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=3)`**
- **总体评价**：
  1. **白名单与冻结红线 100% 严守**：`apps/mobile-web/**`、`content/core/**`、`content/packs/anping_demo/**`、`packages/content-schema/dist/anping-demo.bundle.json`（SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`，`git diff` 为空）、`pnpm-lock.yaml`、5 份 `package.json`、`vite.config.ts` 均严格 **0 改动**。
  2. **`RISK-CBT-01..08` 复杂战斗防线实装完整且状态机无漏洞**：逐行核验了定身 1 合免疫与敌控/自定分源标志、四路径统一递减（普攻/耗合绝招/平衡吸气/逃跑失败）、`AUTO_EQUIP_BEST` 与 `resolveCombatSwitchSkillInPlace` 共享换招守卫、敌 AI 免控感知、`${enemyName}回稳(1合)` 标签前缀、`save.ts` 严整/严布尔校验与 `WXM1` 零值省略、`upsertCombatStatus` 严格非降级与真实战报（含神兵寒毒词缀）、`MAX_STATUS_EVA_BUFF = 55` 仅封正增益、免合 CD 夹紧及 Schema 4 条强拒规则，均达成 0 off-by-one、0 永控、0 绕过。
  3. **6 阶段 `auto.ts` 决策正确且零作弊零 RNG**：逐阶段审计稳杀优先、分级生存与切磋三窗口防拖局吸气、决斗中毒无条件 `soft_pause`、`minActiveCost = 0` 空集兜底、`self_hp_cost_pct` 联扣毒伤、免合先手、比例制多绝招择优、以及切磋持刃 `>= 0.25` 效益门控，无死循环与隐藏属性窥探；仅检出 2 处对当前 52 招无运行时影响的 P2 评分口径精修项。
  4. **引擎 `-10,036 B raw / -545 B gz9` 等价瘦身经逐文件审计无语义漂移**：逐一核查全部 19 个改动引擎源码文件，战斗/锻造/随机分支 PRNG 调用顺序与次数 100% 保持一致，无 `0`/空串 falsy 偏差，无公共导出签名破坏，`COMBAT_STATUS_META`（`OPT-A3a`）与 `PureTextStatusHeader.tsx:L22-32` 逐项完全一致（含键序），可供 Wave 2 `OPT-A3b` 无缝复用。
  5. **全量一手 WSL 验证复跑全绿**：独立复跑 `content:lint`、`-r typecheck`、`lint` + `-r lint`、全仓单测、`content:balance-check`（680 场 `0` 平局 `0` 异常）、`check:pwa-artifacts -- --all`（`code_gzip9 = 183,739 B <= 183,950 B < 184,320 B`，较 `main` 反降 `368 B`）、`check:cleanroom`、`check:zero-graphics`、`ws.py doctor` 与 32 文件字节卫生巡检，实测与 `#939` 汇报完全吻合。
  6. **3 项非阻断 P2 建议**：均属测试补强与边界口径打磨（见第二节），可随 Round 2 合流终审或若他路 CR 触发 Wave 1 返修时一并顺手清零。

---

## 二、缺陷清单（`P0 = 0, P1 = 0, P2 = 3`）

| 发现 ID | 级别 | 文件与行号 | 问题描述与一手证据 | 建议修复动作 |
| --- | --- | --- | --- | --- |
| `V111-W1-ENG-P2-01` | **P2** | [v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L235-L246) | **敌 AI 免控感知测试断言悬空**：`L235` 注释声称验证「Enemy AI avoids wasting stun bonus when `playerStunImmunityRounds > 0`」并构造了 `bossSt`，但后续仅克隆出 `enemySelfStun`（将 `enemyStunRounds = 1` 使敌跳过回合），**从未在 `bossSt` 上执行一次敌方出手或断言敌 AI 选招差异**。虽经源码核验 [combat.ts:L1582](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1582) 生产逻辑已正确实现，但测试覆盖存在缺口。 | 在该用例中补充对 `bossSt` 的真实敌回合断言（例如预设敌已给玩家挂 `atk:neg` 且有高伤非控招与定身招并存，对比 `playerStunImmunityRounds = 0` 与 `1` 时敌 AI 选招差异）。 |
| `V111-W1-ENG-P2-02` | **P2** | [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L505-L553) | **Stage 4 两处边界评分口径可更严密**：(a) `L507 & L534`：`effEstDmg` 用 `evalFpPlus = 1` 估算（可吃到最高 `+150` 内力池增伤），但准入门槛 `baseNormalDmg0 * 1.12` 仍以 `fpPlus = 0` 为基准，对未来若新增 `hits=1, mult<1.0` 的低倍率无特效招可能误判放行（一手核查现网 52 招 `LOW_MULT_1HIT = 0`，当前 0 运行时影响）；(b) `L551`：自定身扣分条件写成 `(move.target_stun_rounds ?? 0) < move.self_stun_rounds`，若未来存在同时带自定与敌定的招式且敌处免控期（`grantsControl === false`），会漏扣自定惩罚（一手核查现网 52 招 `BOTH_STUN = 0`，当前 0 运行时影响）。 | (a) 将 `L534` 准入比较基准改为同口径 `estimateDamage(evalFpPlus, p.fp, 1, 1, 0) * 1.12`；(b) 将 `L551` 改为 `(grantsControl ? (move.target_stun_rounds ?? 0) : 0) < move.self_stun_rounds`。 |
| `V111-W1-ENG-P2-03` | **P2** | [bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L140-L143)、[check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs#L386-L403) | **两处非阻断工程观察项**：(a) `bounty.ts:L140-143` 将 `visitedDangerNodes` 改为按 `reg.nodes` 注册表序过滤而非原 `state.visitedNodeIds` 访问序（同种池子去重更稳健且 0 战斗 RNG 影响，仅在乱序游历后同 seed 接悬赏的目标地点索引会变化）；(b) `Gate-M6A` 70 场实测 `duelSoftPauses = 0`，新增的 `simulateAutoBout` `soft_pause` 接管分支在当前 70 场中未被实际命中（经静态审计确定性无死循环，且 `soft_pause` 本身已由引擎单测直测）。 | 保持记录；若后续扩展 `Gate-M6A` 可加 1 场中低战力无药决斗场景实测验证 `soft_pause` 接管路径（非阻断）。 |

---

## 三、`RISK-CBT-01..08` 逐条代码实核矩阵

| 风险 ID | 代码落点（文件:行号） | 逐行对抗核验结果 | 判定 |
| --- | --- | --- | --- |
| `RISK-CBT-01` | [state-types.ts:L85-88](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L85-L88)、[combat.ts:L931-959](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L931-L959)、[combat.ts:L1036-1042](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1036-L1042)、[combat.ts:L1582](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1582)、[combat.ts:L1724-1740](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1724-L1740)、[combat.ts:L1916-1922](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1916-L1922)、[combat.ts:L1951-1968](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1951-L1968)、[combat.ts:L2321-2330](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2321-L2330)、[auto.ts:L216-219](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L216-L219)、[save.ts:L183-189,L284-285,L470-481](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L284-L285) | 推演全部 7 条路径：(1) 我先手 1/2 合定敌 -> 敌跳过 `1->0` 置 `enemyStunImmunityRounds=1` 并删 `enemyStunFromTarget`，次合禁定，敌下次正常行动前 `L1968` 归 `0` 删键；(2) 敌先手/后手定我 -> 我跳过 `wasStunSkip=true` 保留当合免疫挡敌再定，次合经 `finishPlayerTurnInPlace(..., false)` 统一递减覆盖普攻/耗合绝招/平衡吸气/逃跑失败 4 路径；(3) 免合招不误清免疫；(4) `self_stun_rounds` 不置 `*StunFromTarget` 绝不授免疫；(5) `guardCombatSkillSwitch` 同时封堵 `COMBAT_SWITCH_SKILL` 与 `AUTO_EQUIP_BEST`；(6) 敌 AI `L1582` 校验 `playerStunImmunityRounds === 0`；(7) `buildFrameSnapshot` 严格输出 `${enemyName}回稳(1合)` / `自身回稳(1合)` 遵循 `#937`；(8) `save.ts` 严格 `isNonNegInt` / `isBool` 并在 `encodeSaveCode` 省略 `0`/`false`。 | **PASS**（附 `P2-01` 补强敌 AI 断言） |
| `RISK-CBT-02` | [schemas.ts:L975-989](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L975-L989)、[queries.ts:L853](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L853)、[combat.ts:L2420](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2420) | Schema 强拒 `consumes_turn: false` 配 `cooldown_rounds < 1` 或 `self_stun_rounds > 0`；现网 52 招 `FREE_LOW_CD = 0`；`queries.ts` 与 `combat.ts` 拒收文案均夹紧为 `Math.min(move.cooldown_rounds, rawCd)`，彻底消除免合当合 `冷5合` 跳变。 | **PASS** |
| `RISK-CBT-03` | [schemas.ts:L990-1010](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L990-L1010)、[combat.ts:L65,L610-623](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L610-L623)、[combat.ts:L781-818,L873-889,L1390-1394](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L781-L818) | Schema 强拒 `hits === 0` 配 `target_stun_rounds > 0` / 敌 `disarm` / 敌 `pdef < -15`；`upsertCombatStatus` 严格 `newAbs > oldAbs` 替换、`===` 仅延更长、`<` 忽略不改 `sourceName` 并令 `applyStatusEffectsInPlace` 与神兵 `寒毒` 均跳过假战报；`evaDelta = Math.min(55, posEva + phantomEvaBonus) + negEva` 仅封正增益；0 新增 `CombatStatusKind`。 | **PASS** |
| `RISK-CBT-04` | [combat.ts:L2220-2229](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2220-L2229)、[v105-exp-pacing-and-specials-vm.test.ts:L634-683](file:///D:/projects/wuxia-mud/packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts#L634-L683) | `playerCooldowns[activeId]` 独立维护、换招与缴械不重置；全 52 招常态同场 `<= 4`，缴械最大并集 `<= 6`（`v105:L683` 已按 Spec v1.1 精确更新 `5 -> 6`）。 | **PASS** |
| `RISK-CBT-05` | [auto.ts:L264-602](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L264-L602) | `chooseBestCombatDecision` 100% 纯函数、零 RNG、零敌隐藏属性读取；不自动吃药/逃跑/饶杀；决斗中毒低血维持无条件 `soft_pause`（守护 `v100:L542-546`）；切磋永不 `soft_pause` 且 `minActiveCost` 空集安全兜底 `0`。 | **PASS**（附 `P2-02` 边界口径建议） |
| `RISK-CBT-06` | [check-balance.mjs:L314,L358-444,L1123-1212](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs#L358-L444) | `L314` 已修正为 `readySpecial.costTag !== '·免'`；击杀回合 `applyMovePostEffects` RNG 消耗顺序未动；`Gate-M6A` 70 场覆盖 7 流派 × 切磋/决斗 × 平衡/经典免合，独立实跑 **680/680 场 `0` 平局 `0` 异常**。 | **PASS** |
| `RISK-CBT-07` | [auto.ts:L399-402,L415,L497-500](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L497-L500)、[combat.ts:L1176-1180,L1649,L2096](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1176-L1180) | 自伤按 `hpAfterSelfCost(move) - poisonDmg` 联合校验 `<= 0.30`；1 HP 自伤保底自损 0；多段击杀立即短路不扣后续加力；狭胜保底 `1 HP` 与吸血/吸气封顶 `maxhp` 均完整保留且有单测覆盖。 | **PASS** |
| `RISK-CBT-08` | [cli.ts:L475-479,L581,L649-683](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L475-L479)、[anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L28-L60) | `cli.ts` 正确识别 `skill_patches`/`ui_guide`、按声明序后包覆写、`uiGuide !== undefined` 严格省略键；`ui_guide` 与 `VersionUpdateBar.tsx` `GUIDE_RAW` 逐字精确一致（`792 === 792`）；`anping-demo.bundle.json` SHA-256 0 diff；`code_gzip9 = 183,739 B` 较基线降 `368 B`。 | **PASS** |

---

## 四、6 阶段 `auto.ts` 逻辑与引擎 `-10,036 B` 纯等价瘦身逐文件审计

### 4.1 6 阶段 `auto.ts` 核心路径核验

- **阶段 0（合法性与定身态）**：`pStun > 0` 调用 `checkSurvival() ?? { kind: 'attack', fpPlusOverride: 0 }`；在 `balanced` 下 `canInhaleNow = false`，低血/中毒准确 `soft_pause`，否则跳过；在 `classic_free` 下可先免费吸气回满再跳过（因 `computeInhaleOutcome` 一次回满或空蓝，不会循环）。
- **阶段 1（稳杀优先）**：`normalCanFinish` 先于吸气与非致死中毒暂停；`L420-426` 优先级括号明确（无自定 > 低耗内 > 高直伤 > 字典序 ID），且跳过 `hpAfterSelfCost(move) - poisonDmg <= 0`。
- **阶段 2（分级生存与切磋三窗口）**：决斗中毒 `poisonDmg > 0 && (hpRatio < 0.5 || p.hp - poisonDmg <= d.fullHp * 0.3)` 无条件 `soft_pause`（`v100:L542-546` 与 `v1011:L644` 全绿）；重内伤预警 `maxhp < 0.45 * fullHp && hpRatio < 0.4` 补齐；切磋三窗口（`classic_free` 含 `minActiveCost = 0` 空集兜底、敌定身窗口、焦灼中后盘 `enemyHpRatio <= 0.75`）自然兼容 `v020:L391`。
- **阶段 3（免合先手）**：独立于耗合爆发池，`enemyHpRatio > 0.25 && c.enemyHp > baseNormalDmg0 * 1.5` 抑制濒死空放；严格判公开状态，无隐藏属性作弊。
- **阶段 4（耗合比例制择优）**：`unit = Math.max(baseNormalDmg0, 120)`；`grantsControl` 严格校验 `eStun === 0 && (c.enemyStunImmunityRounds ?? 0) === 0`；覆盖穿甲/内伤/命中/吸血/吸内与全部新状态；`hits === 0` 耗合防御架势在敌定身或敌濒死时抑制。
- **阶段 5（统一效益 `fpPlusOverride`）**：`duel` 与 `spar` 均启用 `>= 0.25` 门控与 `cand === 1` 撬内力池（保留 `calcFpAdd(...) <= 0` 守卫兼容 `v020:L376`）；已稳杀时 `if (kills(bestDmg)) break;` 立即停在最小斩杀档位。

### 4.2 引擎 19 个改动文件纯等价瘦身审计

| 模块文件 | 瘦身手段 | PRNG / 取整 / Falsy / 导出核验 |
| --- | --- | --- |
| `state-utils.ts` | 抽取 `rollInt`/`rollFloat`/`rollPick`、`unpackPairs`/`unpackMap`、`cloneRecord`，共享 `GEAR_SLOT_LABELS_ZH` | `roll*` 严格等价替换 `nextInt/nextFloat/pickOne` 状态回写；`cloneState` 完整拷贝 `activeCombat` 新增 4 字段；0 导出破坏。 |
| `combat.ts` | 合并玩家/敌方绝招执行至 `executeActiveMoveInPlace` / `emitMultiHitActiveSummary`、`StrikeCtx`/`StrikeCore` 元组化、`requireCombatTurnContext`、`finishCombatExitGrowth`、`COMBAT_STATUS_META` 单真源（`OPT-A3a`） | 核验全部 `rollPick`/`rollInt`/`rollFloat` 顺序与次数 100% 保持原样；`COMBAT_STATUS_META` 9 键内容与键序与前端 `PureTextStatusHeader.tsx:L22-32` 逐字一致；多段全闪/全架/部分命中战报与 `frameSnapshot` 等价；`finishCombatExitGrowth` 统一结算退出路径无副作用偏差。 |
| `queries.ts` | 复用 `conditions.bfsReachableNodes`/`getLivingStaticNodeNpcs`、`cultivation.getHealInjuryGate`/`formatForceCapMsg`、`effects.checkRestSpotState`、`state-utils.GEAR_SLOT_LABELS_ZH`，实现 `deriveSkillTier` / `compareSkillDefsStatic`（T0 经典序统一） | 全部公共 selector 签名与返回结构向后兼容（仅新增只读 `tier`）；`selectSkillsTextList` 与 `selectNpcTextSheet` 静态排序全端一致；0 破坏性变更。 |
| `conditions.ts` / `bounty.ts` / `forge.ts` / `stats.ts` | 共享 `bfsReachableNodes`/`getLivingStaticNodeNpcs`/`getLearnedSkillEffLv`；`STAT_ALIAS` 改为 snake->camel 正则替换；`unpackMap`/`unpackPairs` 压缩静态标签表 | `readStatValue` 覆盖全部 32 个 `StatKey` 100% 等价；`forge.ts` 5 次 `rollInt` 顺序完全不变；`stats.ts` `autoEquipNewSkillIfSlotEmpty` 与 `deriveNpcCombatProfile` 分支完全等价；`bounty.ts` 节点池按 `reg.nodes` 序过滤记入 `P2-03`。 |
| `cultivation.ts` / `batch.ts` / `effects.ts` / `engine.ts` | 抽取 `finishMultiStudyInPlace`、`computeMeditateBreakthroughSec`、`checkRestSpotState`、`consumeUsableItemInPlace`、`applySkillSlotEquipInPlace`；合并 `BUY_ITEM`/`SELL_ITEM` 与 `SET_FP_PLUS`/`SET_MP_PLUS` | 逐分支比对所有错误提示文案、事件载荷、内伤上限夹紧、`usedItemThisRound` 置位与时间结算，100% 语义等价。 |
| `clock.ts` / `ending.ts` / `formatter.ts` / `formulas.ts` / `save.ts` | 阶梯阈值数组 `findIndex` 压缩、`ending` 规则表化、`formatter` 省略中间变量、`save.ts` 复用槽位键表 | 核验 `computeInjuryTierIndex`、`computeDamageProseTierIndex`、`formatApparentAgeTierLabel` 所有临界点（`0/5/10/15/16/24/79/100/240`）100% 一致；`ending.ts` 空串 `??` 行为一致；`clock.ts` `Math.max(0, ...)` 与原三元等价。 |

---

## 五、独立一手 WSL 门禁复跑实证

以下全部命令均由 `v111-cr-eng` 于本次审查中在只读态下独立复跑核验通过：

| 验证项 | 一手实测结果 | 判定 |
| --- | --- | --- |
| `content:lint` | `anping-demo`（`9a356704a90a…`）与 `wuxia-world`（`ead4b3cd3ce5…`，44/59/49/82/59）0 错 | **PASS** |
| `-r typecheck` | `content-schema` / `engine` / `cli-runner` / `mobile-web` 4/4 `tsc --noEmit` 0 错 | **PASS** |
| `lint` + `-r lint` | 全仓及 4 包 `eslint` 0 errors / 0 warnings | **PASS** |
| `@wuxia/content-schema` 单测 | **6/6 文件，32/32 用例 PASS** | **PASS** |
| `@wuxia/engine` 单测 | **24/24 文件，174/174 用例 PASS** | **PASS** |
| `@wuxia/cli-runner` 单测 | **3/3 文件，7/7 用例 PASS** | **PASS** |
| `@wuxia/mobile-web` 单测 | **18/19 文件，102/103 用例 PASS**（唯一失败为 Spec v1.1 `§5.5.1` 预期 Wave 2 交接断言 `v105-flat-specials-and-combat-help.test.tsx:L318`：`skill_guiyuan_force` 现具 `归元固气`） | **PASS（符合交接契约）** |
| `content:balance-check` | **`[BALANCE-GATE-OK]` 680/680 场，0 平局 (0.00%)，0 异常**；`Gate-M6A` 70 场胜率 `95.7%`，`sparInhales = 15`，`avgSparMinFp = 85.2%` | **PASS** |
| `check:pwa-artifacts -- --all` | **`code_gzip9 = 183,739 B`**（CSS `4,186 B` + JS `179,553 B`，`<= 183,950 B` Wave 1 门禁余 `+211 B`，`< 184,320 B` 硬上限余 `+581 B`，较 `main` 降 `368 B`）；`world_gzip9 = 109,605 B`；`sw_sri = 6/6`；`zod_leaks = 0` | **PASS** |
| `anping-demo.bundle.json` 冻结与 `ui_guide` 一致性 | SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`git diff` 空）；`wuxia-world.bundle.json.ui_guide` 与 `GUIDE_RAW` 精确相等（`792 === 792`） | **PASS** |
| `check:cleanroom` & `check:zero-graphics` | 162 文件 0 洁净室违规；5 manifest / 96 文件 0 图形违规 | **PASS** |
| 32 改动/新增文件卫生 & `/ws` | `CHECKED=32 BAD=0`（0 BOM / 0 CRLF / 0 Emoji / 0 `any`）；`ws.py doctor` 0 errors 0 warnings，`BOARD.md` 同步 | **PASS** |

---

## 六、放行结论

- **工程与风险 CR 签字**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=3)`**
- 同意在四方评审齐报且综合无未解 P0/P1 后放行进入 Wave 2（3 项 P2 建议可由 `@coordinator` 决定随 Wave 1 小修或 Round 2 合流统一清零）。
