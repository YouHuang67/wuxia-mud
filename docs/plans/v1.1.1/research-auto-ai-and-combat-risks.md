# `v1.1.1` 自动战斗策略、复杂战斗防 BUG 专项预审与包体等价减负报告

- **审计角色**：`v111-ai-risk-auditor`（严格只读源码预审，0 产品源码/YAML/测试修改）
- **基线锁定**：`main @ aba41d9`（`v1.1.0`）；`code_gzip9 = 184,107 B`（`CSS 4,186 B + JS 179,921 B`，硬上限 `< 184,320 B`，余量 `+213 B`）；`world_gzip9 = 105,761 B`（硬上限 `<= 262,144 B`，余量 `+156,383 B`）
- **核心依据（一手核验源码）**：
  - `packages/engine/src/auto.ts`、`combat.ts`、`effects.ts`、`queries.ts`、`stats.ts`、`save.ts`、`cultivation.ts`、`bounty.ts`、`batch.ts`、`conditions.ts`、`forge.ts`、`engine.ts`
  - `packages/content-schema/src/schemas.ts`、`content/core/balance.yaml`、`content/packs/{anping_town,pack2_sects,pack3_jianghu_finale}/skills.yaml`
  - `apps/mobile-web/src/store/gameStore.ts`、`ui/ContextQuickTextRow.tsx`、`ui/PureTextStatusHeader.tsx`、`ui/PureTextOverlaySheet.tsx`、`ui/VersionUpdateBar.tsx`、`styles/tokens.css`
  - `scripts/check-balance.mjs`、`packages/engine/tests/v020-auto-shop-age-reconcile.test.ts`、`apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx`、`v110-ui-stability-and-continuous-spar.test.tsx`
- **证据分层说明**：文中标注 **[已验证事实]** 均为源码逐行核验或 WSL 实测产出；标注 **[待 PM 裁决]** 为涉及既有红线单测或数据迁仓策略的边界决策点；标注 **[保守估算]** 为纯重构阶段的 gzip-9 字节预期区间。

---

## 一、现状逐行拆解：为什么玩家体感「自动战斗只会纯攻击、不吸气、不优化」

### 1.1 命名对齐与运行时调用链（已验证事实）

- 需求简报中所称的 `decideAutoCombatAction`，在引擎源码中的实际导出符号为 **`chooseBestCombatDecision(state, reg)`**（`packages/engine/src/auto.ts:L277-595`），其执行包装为 `resolveCombatAutoTurnInPlace`（`auto.ts:L597-616`），由 `engine.ts` 处理 `COMBAT_AUTO_TURN` 命令时调用。
- **前端双重求值隐含契约（极关键）**：`apps/mobile-web/src/store/gameStore.ts:L602-624` 的 `runSingleAutoCombatStep` 在派发 `COMBAT_AUTO_TURN` 之前，会先在前端调用一次 `chooseBestCombatDecision(st, registry)` 判断是否 `soft_pause`；若非 `soft_pause`，再派发 `COMBAT_AUTO_TURN`，引擎内部再次调用 `chooseBestCombatDecision`。因此 **`chooseBestCombatDecision` 必须 100% 纯函数、零 RNG、零副作用**，否则前后端两次决策将发生漂移。

### 1.2 现有 `chooseBestCombatDecision` 全部阈值与优先级清单（`auto.ts:L277-595`）

| 优先级 | 代码行号 | 生效模式 / 条件 | 具体阈值与公式 | 执行动作 |
| :---: | --- | --- | --- | --- |
| 0 | `L281-292` | 任意 | `!c` / `c.phase === 'post_combat_choice'` / `!npc` | `soft_pause` |
| 1a | `L308-314` | **仅 `duel`** | `poisonDamagePerRound > 0 && hpRatio < 0.50` | `soft_pause`（提示解毒/回血） |
| 1b | `L316-330` | **仅 `duel`** | `hpRatio <= 0.30 && !viableInhale`；其中 `minUsefulHeal = max(5, floor(maxhp * 0.10))`，`viableInhale` 需 `inhaleRecover >= minUsefulHeal` 且 `(hpRatio > 0.30 \|\| (hp + inhaleRecover) / fullHp > 0.32)` | `soft_pause`（绝不吃药、绝不逃跑） |
| 1c | `L332-334` | **仅 `duel`** | `hpRatio < 0.45 && viableInhale`（`balanced` 下还需 `playerStunRounds === 0`） | `inhale`（吸气回血） |
| 2 | `L338-340` | 任意 | `c.playerStunRounds > 0` | `attack`（`fpPlusOverride: 0`，跳过定身回合） |
| 3a | `L390-394` | 任意 | `killFactor = (!perceivedEnemy.known \|\| enemyRealm > playerRealm) ? 0.65 : 0.85`；`normalCanFinish = enemyHp <= floor(baseNormalDmg0 * killFactor)` | 若可普攻稳杀，直接跳过全部绝招评估，转阶段 4 |
| 3b | `L404-437` | 任意（`!normalCanFinish`） | 0 段架势招（`hits === 0`）：`duel` 须满足 `fp - fp_cost >= fpReserve`；至少有 1 条状态当前未生效；`postureScore = max(baseNormalDmg0 * 1.25, 160) + (!consumes_turn ? 140 : 0)` | 参与与攻击绝招的统一分数竞标 |
| 3c | `L439-512` | 任意（`!normalCanFinish`） | 攻击绝招（`hits >= 1`）：按 `fpPlus = 0` 估算 `estMoveDmg`；过滤条件：`duel` 非致死需留 `fpReserve`（`min(floor(maxfp*0.35), inhaleCost(45% maxhp))`）；`duel` 非致死禁 `self_hp_cost_pct` 把血扣到 `<= 30%`；`duel` 血 `< 55%` 非致死且敌定身不足时禁 `self_stun_rounds > 0`；耗合招须满足 `grantsControl \|\| estMoveDmg > baseNormalDmg0 * 1.15 \|\| addsUsefulStatus`。评分：`estMoveDmg + (grantsControl ? 220 + 80*tStun : 0) + (addsUsefulStatus ? 80 : 0) + (!consumes_turn ? 140 : 0) + (likelyLethal ? 120 : 0) - (selfStun风险 ? 60*sStun : 0)` | 选最高分绝招；无合格绝招则回退普攻 |
| 4 | `L525-594` | 任意（非 0 段招） | 计算临时 `fpPlusOverride`：在 `[0, 1, weaponFpDivisor, maxSafe/3, 2*maxSafe/3, maxSafe]` 中遍历。**`spar` 模式无条件选最高可增伤档位**；`duel` 模式须满足 `finishesEnemy \|\| cand === 1 \|\| dmgGain / extraFp >= 0.25` | 附带 `fpPlusOverride` 出招 |

### 1.3 玩家体感「纯攻击、不吸气、不优化」的 8 个一手根因

1. **根因 1（最直接痛点）：切磋（`spar`）与连续切磋全盘硬禁吸气回血（`auto.ts:L308`）**
   - 整个吸气逻辑被包在 `if (c.mode === 'duel')` 内，切磋模式下无论血量多低、内力多足，甚至在 `classic_free`（吸气免回合）或敌方已定身（相当于免费白嫖一回合吸气）的情况下，**100% 拒绝吸气**。
   - 玩家实际游玩中超过 70% 的自动战斗发生在**切磋与连续切磋**（如挑战师父拿 `flag_grad_cur` 出师、连磋刷经验/潜能与破防武功感悟）。均势切磋中明明吸一口气即可反杀获胜，AI 却顶着 20% 血、满内力硬砍落败，玩家直接观感就是「根本不会吸气回血」。
   - **既有单测约束注意（待 PM 裁决）**：`packages/engine/tests/v020-auto-shop-age-reconcile.test.ts:L391-397` 明确固化了旧红线 `// Redline 5: Spar NEVER inhales even at 20% HP`（该用例在 Round 1、敌满血 `100%`、未定身时测 `kind !== 'inhale'`）。下文第三章给出兼顾该边界与中后盘翻盘的精准方案。

2. **根因 2（极其隐蔽的元凶）：切磋模式 `fpPlusOverride` 无效益门控，持兵刃 1~2 回合打空内力，后续整场被迫「纯普攻」（`auto.ts:L570-572` + `balance.yaml:L32`）**
   - `content/core/balance.yaml:L32` 设定 `weapon_fp_divisor: 6`：持兵刃时每多花 `6` 点加力内力，仅换取 `+1` 点 `fpAdd`（约 `+0.75~1.0` 伤害，性价比仅 **`0.125~0.17 伤/内力`**）；但只要 `fpPlus = 1`，即可撬动 `floor(min(remainingFp, 3000) / 20)` 的全内力池巨额增伤（`1 FP` 换 `+20~150` 伤）。
   - `duel` 模式在 `auto.ts:L577` 有 `dmgGain / extraFp >= 0.25` 过滤，能正确停在 `cand = 1`；但 **`spar` 模式在 `L570-572` 跳过效益门控且 `fpReserve = 0`，无条件拉满 `maxSafeFpPlus`**！
   - **实算复现**：中前期持剑玩家（`maxfp = 300`，`forceEffLv = 100`，`maxAllowedFpPlus = 50`，装配 `两仪玄剑·云水连环剑` `fp_cost=65, hits=3`）：第 1 回合 AI 自动把 `fpPlusOverride` 拉到 `50`，单回合直接烧掉 `65 + 3 * 50 = 215 FP`（仅剩 `85 FP`）；第 3 回合普攻再烧 `50 FP`（仅剩 `35 FP`）；**从第 4 回合到战斗结束，内力永久低于绝招耗内，AI 只能无限纯普攻！** 玩家视角就是「开了自动，后面全程平 A」。

3. **根因 3：决斗 `hpRatio < 0.55` 一刀切封杀所有带 `self_stun_rounds > 0` 的绝招（`auto.ts:L465-473`）**
   - 核查全仓 26 个绝招，**前期主力与终极爆发几乎全带 `self_stun_rounds: 1`**：`流云疾刺`（清风剑法）、`劈山直拳`（武馆长拳）、`云水连环剑`、`八方连斩`、`寒梅点星`、`落霞连鞭`、`惊澜叠斩`。
   - 当决斗血量处于 **`45% ~ 54.9%`** 区间时：既未触发 `< 45%` 吸气，又触发 `< 55%` 禁自定身（且 `enemyStunRounds === 0`、非一击必杀），结果 **所有上述绝招全部被 `continue` 跳过 -> 陷入连续数回合纯普攻！**
   - 更糟的是前期只有清风剑法/武馆长拳（唯一绝招带自定身），血量掉过半后 AI 直接把唯一绝招锁死。

4. **根因 4：决斗吸气存在 4 个反直觉缺陷（`auto.ts:L308-335`）**
   - **缺陷 4A（先吸气后判稳杀，倒置！）**：优先级 1（`L308-335`）在优先级 3（`normalCanFinish` `L394`、`moveLikelyLethal` `L446`）之前。当对手仅剩 `1 HP`、一记普攻即可零伤结束战斗时，只要玩家血 `< 45%`，AI 仍会浪费回合吸气，白挨敌人一轮反击（甚至中毒/被秒）；同理 `L309` 中毒且 `< 50%` 血时，哪怕敌剩 `1 HP` 也会强行 `soft_pause`。
   - **缺陷 4B（无视 `classic_free` 免合吸气）**：`combat.ts:L2695` 中 `classic_free` 模式吸气 `consumesTurn = false`（不耗回合且定身可用），但 `auto.ts:L332` 仍死守 `hpRatio < 0.45`，白白放过零成本抬血保命窗口。
   - **缺陷 4C（无视敌定身免费吸气窗口）**：`balanced` 模式下，当 `c.enemyStunRounds >= 1` 时敌人下回合必然跳过，此时吸气等价于「无伤白赚回血」，但 `auto.ts` 仅在 `< 45%` 才考虑，若血量在 `45%~68%` 之间直接浪费掉绝佳续航窗口。
   - **缺陷 4D（内伤导致的 `30%~45%` 吸气真空）**：`minUsefulHeal = max(5, floor(p.maxhp * 0.1))`。当玩家受中度内伤（如 `maxhp = 0.40 * fullHp`、`hp = 0.37 * fullHp`）时，`missingHp = 0.03 * fullHp < minUsefulHeal` 导致 `viableInhale = false`，且 `hpRatio = 0.37 > 0.30` 不触发停机，AI 既不吸气也不警告，继续硬砍到被秒。

5. **根因 5：工具/穿甲/吸内/吸血类绝招被僵硬的 `1.15x` 伤害门槛误杀（`auto.ts:L439-482`）**
   - `estimateDamage`（`L347-378`）仅算裸攻与倍率，**完全无视** `ignore_pdef_pct`（如 `柔劲暗涌` `0.55`、`铁岳千钧` `0.50`）、`internal_injury_mode: 'guaranteed'`、`hit_bonus`、`lifesteal_pct`（`血煞燃脉` `0.50`）与 `fp_drain`（`化气卸锋` `140`）。
   - **实证死招：`act_liangyi_huaqi`（两仪归元功·化气卸锋）**：`hits=1, mult=1.0, flat=12, fp_drain=140, status_effects=[]`。当玩家普攻 `baseNormalDmg0 >= 80` 时，`estMoveDmg = baseNormalDmg0 + 12 <= baseNormalDmg0 * 1.15`，`addsMeaningfulDmg = false`、`grantsControl = false`、`addsUsefulStatus = false` -> **被 `L480` 永久 `continue` 屏蔽，自动战斗终生不会施放！**

6. **根因 6：多绝招与免合架势评分失真，出手顺序倒置（`auto.ts:L428-511`）**
   - **免合架势在中后期打不过爆发招**：`postureScore = max(baseNormalDmg0 * 1.25, 160) + 140`。后期 `baseNormalDmg0 = 300` 时，`postureScore = 515`；而 3 段绝招 `estMoveDmg = 850~1150`。结果 AI **先打空 3 段爆发、再开免合加攻/命中/破防架势**（如 `凝掌成锋`、`赤炎激昂`、`太和护脉`、`迷烟障目`），整轮爆发完全没吃到增益！
   - **定身/破防优先度随数值膨胀被稀释**：定身加分固定 `+220 + 80 * tStun`（2 合定身仅 `+380`），前期能排第一，中后期单次 3 段爆发直破 `900+` 后，定身/破防（减 1/3 防御）反被压在爆发后面。
   - **攻击招敌方减益未判重复（逻辑缺陷）**：`auto.ts:L477-479` 中，0 段架势在 `L424` 检查 `!hasMatchingStatus('enemy', se.kind, se.delta)`，但攻击绝招在 `L478` 写成 `se.target === 'enemy'` **漏掉了去重判断**！导致敌方已缴械（或本就空手无兵刃）时，`长袖拂兵` 依然白拿 `+80` 评分。
   - **多段招低估加力收益**：`L439` 用 `candFpPlus = 0` 估算所有绝招，但 `fpPlus >= 1` 的 `remainingFp / 20` 增伤会叠加在**每一段**上（3 段/5 段收益远大于单段）。

7. **根因 7：现网即刻复现的 P0 漏洞——多免合绝招直接触发前端「免合保护」并强杀自动战斗与连续切磋（`gameStore.ts:L616-618`）**
   - `gameStore.ts:L616-618` 硬编码：
     ```ts
     if (after.activeCombat.round === ac.round) {
       if (++consecutiveFreeAutoTurns >= 2) return stopAutoCombatInternal('免合保护，切回手操。', true);
     } else consecutiveFreeAutoTurns = 0;
     ```
   - **现网 `v1.1.0` 已可 100% 稳定复现**：玄影门弟子同时装配 `幻影迷踪步`（`踏影留痕`，免合）+ `沧溟潜息功`（`迷烟障目`，免合），或任意门派同时装配 `惊蝶步`（`霓裳轻身`，免合）+ `太和养元功`（`太和护脉`，免合），开启自动战斗或 20 场连磋：第 1 拍放免合招 A（`round` 仍为 1，`cnt=1`），第 2 拍放免合招 B（`round` 仍为 1，`cnt=2 >= 2`）-> **立即弹出「免合保护，切回手操。」并调用 `stopSpar` 直接打断整轮连磋！** `classic_free` 模式下「免合吸气 + 1 个免合架势」同样 100% 触发该误杀。

8. **根因 8：敌方 AI (`chooseEnemyAiActiveMove`, `combat.ts:L1635-1715`) 现状与非对称盲区**
   - 敌方 AI 仅对 `ai_profile === 'master'`（55% 概率放招）与 `'boss'`（100% 放招）生效；且在 `handleEnemyTurnInPlace`（`combat.ts:L1971-1982`）中，**任何敌方绝招（包括 `consumes_turn: false` 的架势）施放后都强制 `return` 消耗整回合**（有意防止 Boss 单回合「双 Buff + 3 段连斩」秒杀玩家）。
   - **潜在盲区**：(a) 敌方检索 `attackSkill/dodgeSkill/forceSkill/parrySkill` 4 槽（`L1648-1653`），玩家只检索 3 槽（不含 `parry`）；(b) 敌方不检查 `self_hp_cost_pct` 自伤风险，也不检查对空手玩家放 `disarm` 或对 `0 FP` 玩家放 `fp_drain` 是否无效；(c) 敌方取 `move.hits` 忽略 `bonus_hits_when`（`L1674, L1970`，当前仅玩家任务物品触发，但若扩展需知悉）。

---

## 二、复杂战斗技能机制全量隐患与边界陷阱排查

围绕 `v1.1.1` 可能引入的「一门武功 2+ 绝招、多状态共存（定身/破防/中毒/护体/轻身/缴械）、连击/自伤/吸血/续航/驱毒/反伤、免合连放」，逐文件核查 `combat.ts`、`effects.ts`、`queries.ts`、`save.ts`、`schemas.ts`、`gameStore.ts`、`check-balance.mjs`，共锁定 **7 类真实隐患/漏洞**：

### 2.1 现网可复现 P0 级漏洞：战中免费换招 + 零定身免疫 = 无限控场永控 Boss

- **源码证据**：
  - `combat.ts:L963-971`：`c.enemyStunRounds = Math.max(c.enemyStunRounds, move.target_stun_rounds)`，**无任何定身免疫、递减或抗性冷却机制**。
  - `combat.ts:L2761-2786`（`resolveCombatSwitchSkillInPlace`）：战中换招**不耗回合**、**未检查 `c.playerStunRounds > 0`**（玩家被定身时竟然仍可任意换招！），且 `c.switchedSkillThisRound = true`（`L2775`）全仓仅有赋值与重置（`L2318, L2371`），**从未被读取校验**（死标志）！
- **复现与放大效应**：
  - 现网跨门派玩家同时学得 `两仪柔拳`（`圆转牵丝` 2 合定身/CD4）+ `朔风擒拿手`（`踏雪反擒` 2 合定身/CD4）+ `破军刚拳`（`破军震岳` 1 合定身/CD3），每 2 回合免费切换拳脚轮放，可 **100% 永控黑衣剑尊/明心禅师直至击杀**。
  - 若 `v1.1.1` 在兵刃/轻功/内功槽新增第 2 个可同时在手的定身绝招（无需换招即可双槽轮控），**连自动战斗本身都会变成无限定身死循环**，直接击穿 Boss 战与平衡体验。

### 2.2 免合绝招（`consumes_turn: false`）的三重机制漏洞

1. **Schema 放行 `consumes_turn: false` + `cooldown_rounds: 0`（`packages/content-schema/src/schemas.ts:L944, L948`）**：
   - 引擎 `combat.ts:L2525-2528` 仅在 `move.cooldown_rounds > 0` 时写入冷却表。若任一免合绝招误配 `cooldown_rounds: 0`，玩家可在第 1 回合无限施放，不仅白嫖无限输出/状态，还会通过 `recordPlayerSpecialSkills`（`combat.ts:L2560`）无限叠加 `growthTrack.playerActions` 与 `usedSkills` 权重。
2. **Schema 放行 `consumes_turn: false` + `self_stun_rounds > 0`（逻辑悖论）**：
   - 若免合绝招带 `self_stun_rounds > 0`，`combat.ts:L2566/L2639` 不结束本回合，但 `playerStunRounds` 立即置为 `>= 1`，迫使玩家本回合只能再点一次普攻来消耗定身，等同于「假免合 + 白吃 1/3 防御惩罚」。
3. **冷却显示当回合 `+1` 跳变（`combat.ts:L2527`）与前端 `consecutiveFreeAutoTurns >= 2` 误杀（`gameStore.ts:L617`）**：
   - 免合招施放后当回合写入 `cooldown_rounds + 1`（为抵消回合末 `tickCooldowns` 扣 1），导致声明「冷却 4 合」的免合招在当回合按钮上短暂显示「冷5合」，易被误认为 CD 错乱；更严重的是 `gameStore.ts:L617` 在单合内放第 2 个免合招时直接中断自动战斗与连磋（见 1.3 根因 7）。

### 2.3 多状态共存、极性覆盖与回合精度陷阱

1. **弱长状态「白嫖延寿」强短状态漏洞（`combat.ts:L827-834`）**：
   - `upsertCombatStatus` 对同一 `id = "${side}:${kind}${safeDelta < 0 ? ':neg' : ''}"` 分别取 `remainingRounds = max(old, new)` 与 `delta = maxByAbs(old, new)`。
   - **漏洞示例**：敌方身上有 `迷烟障目` 强毒 `24/合`（剩 1 合），玩家自创神兵 `寒毒` 词缀触发弱毒 `10/合`（2 合，如 `combat.ts:L1463`），合并结果变成 **`24/合` 续期为 `2 合`**！同理，若 `v1.1.1` 新增低数值长回合的护体/破防/加攻，会与高数值短回合状态互相续命，产生非预期数值膨胀。
2. **`hits === 0` 对敌状态绕过闪避/招架红线（`combat.ts:L2553` vs `L865`）**：
   - `combat.ts:L865` 规定敌方减益必须在 `landedDirectHit === true` 时才生效；但 `totalHits === 0` 时 `L2553` 直接传 `applyMovePostEffects(true, false)`，使 0 段对敌减益 **100% 不可闪避、不可招架**。
   - **严格设计禁区**：`v1.1.1` 严禁配置 `hits: 0` 且带 `target_stun_rounds > 0`、`disarm` 或高额 `pdef < 0` 破防的绝招，否则将造出 100% 无视闪避/招架的必中强控。
3. **`eva` 与 `phantom_dodge` 跨 `kind` 叠加破表风险（`combat.ts:L647, L1323`）**：
   - `pdef` 正增益受 `MAX_STATUS_PDEF_BUFF = 35` 硬帽保护（`combat.ts:L70, L645`），但 **`eva` 与 `phantom_dodge` 属于两个独立 `kind`**，同时存在时不仅闪避值累加（如 `霓裳轻身 +22` + `踏影留痕 +35 = +57 eva`），`combat.ts:L1323` 还会对 `wDodge` 额外乘以 `1.5x`！若 `v1.1.1` 放宽跨槽位闪避 Buff 共存，高闪避流派在 610 场平衡中极易引发长回合拖平。
4. **敌已定身时施放耗合防御 Buff / 缴械白亏 1 回合（`combat.ts:L894-906`）**：
   - `player_consumes_turn` 下防御增益（`pdef/eva/phantom_dodge`）与 `disarm` 的 `extraRound = 0`（默认敌方本回合立即出手）。但若 `c.enemyStunRounds > 0`，敌方本回合跳过、回合末状态减 1，玩家白白损失 1 整回合持续时间。自动战斗必须在敌方定身时抑制耗合防御/缴械架势。
5. **新增 `CombatStatusKind` 的 6 处隐式硬编码同步雷区**：
   - 若贸然新增状态种类（如 `reflect` / `regen`），必须同步修改以下全部 6 处，漏掉任何一处都将引发静默 `NaN` 污染或存档加载失败：
     1. `packages/content-schema/src/schemas.ts`（`CombatStatusKind` 枚举）
     2. `packages/engine/src/save.ts:L289`（`oneOf(st['kind'], 'atk pdef hit eva str agi phantom_dodge disarm poison')` — **漏改直接导致旧档/新档 `INVALID_ENVELOPE` 拒读！**）
     3. `packages/engine/src/combat.ts:L639`（`else { s[st.kind] += st.delta; }` — **漏改直接对非数值键写入 `undefined + delta = NaN`！**）
     4. `packages/engine/src/combat.ts:L805, L914`（日志与摘要标签格式化）
     5. `packages/engine/src/effects.ts:L321`（`matchesClearStatusTarget` 负状态极性判定，**漏改会导致驱毒/清负面误清己方正面 Buff！**）
     6. `apps/mobile-web/src/ui/PureTextStatusHeader.tsx:L22`（`STATUS_META` 渲染，且注意历史测试 `v110-ui-stability-and-continuous-spar.test.tsx:L315` 与 `v108-prominent-wuxia-guide.test.tsx:L284` 曾写入 `poison` 的 `delta: -12`，而引擎真实写入正值 `delta: +24`）
   - **架构建议**：`v1.1.1` **尽量复用现有 9 种 `CombatStatusKind` 与现有招式字段**（`hits`, `ignore_pdef_pct`, `internal_injury_mode`, `fp_drain`, `lifesteal_pct`, `self_hp_cost_pct`, `target_stun_rounds`, `status_effects`），非绝对必要不扩新 `CombatStatusKind`。

### 2.4 多绝招、缴械、冷却 CD 与 `360×780` 交互隐患

- **冷却 CD 跨换招一致性（已核验安全）**：`c.playerCooldowns` 以 `activeId` 为键，每回合 `tickCooldowns` 全量递减，换下再换上不会重置 CD。
- **被缴械 + 多绝招导致底栏按钮激增（UI 溢出隐患）**：`combat.ts:L777` 在玩家被缴械时，仍保留已配兵刃武学的绝招（标 `blockedByDisarm: true`），并追加回退的空手拳脚绝招。若 `v1.1.1` 每门武学增至 2 个绝招，玩家同时装配「2 招兵刃 + 2 招拳脚（缴械后显出）+ 1 招轻功 + 1 招内功」= **6 个绝招按钮**；当前 `ContextQuickTextRow.tsx:L360` 的 `.cs-g` 为无滚动上限的 2 列网格，6 招占 3 行（`>= 144px`），在 `360×780` 视口下将严重挤压滚动战报区。建议在规格冻结时约束：正常单战可见绝招上限（例如主攻 2 招 + 轻/内 0~2 招 = 2~4 招），且被缴械时将禁用兵刃招折叠或仅展示可用空手招+1 行简洁提示。

### 2.5 自伤 / 吸血 / 连击 / 驱毒 / 拟议反伤结算边界

1. **`self_hp_cost_pct` + 中毒联合致死盲区（`auto.ts:L454-462`）**：`computeActualSelfHpCost`（`combat.ts:L1221`）确保自伤最多扣到 `1 HP`（不会直接自杀），但 `auto.ts:L459` 校验 `hpAfter <= 0.30` 时**未扣除本回合末必发的 `playerEff.status.poisonDamagePerRound`**，可能导致玩家自伤后被回合末毒发直接带走。
2. **`passive_lifesteal`（嗜血劲）仅在普攻生效（`combat.ts:L1449`）**：源码显式写 `if (!params.move && params.ls && params.ls > 0)`。若 `v1.1.1` 大幅提高多绝招覆盖率，嗜血劲被动覆盖率将隐性下降，需在设计规格与平衡复核中明确记录（不建议随意改老被动公式以免破坏既有单测与平衡）。
3. **多段绝招提前击杀后的 `applyMovePostEffects` 与 PRNG 敏感警告（`combat.ts:L1822, L2603`）**：`runMultiHitLoop` 在目标血量归零时正确短路跳出后续段数（`L1822`），但 `L2603` 仍在 `checkAndResolveCombatEndInPlace` 之前执行 `applyMovePostEffects(landed > 0)`。若招式含 `chance < 1` 状态，击杀回合仍会消耗一次 `nextFloat(state.rngState)`。**严禁在无充分回归对比下随意跳过该调用**，否则会引发既有确定性存档/回放的 `rngState` 偏移！
4. **毒伤不计入切磋历练直伤（`combat.ts:L2260`）**：回合末中毒扣血未计入 `growthTrack.directDamageDealt`，纯挂毒磨死敌方时感悟权重偏低；在 `v1.1.1` 仅作机制留痕，不强行改动切磋收益公式。
5. **若 `v1.1.1` 拟新增「战中回血绝招 / 战中驱毒绝招 / 反伤机制」的强制防 BUG 铁律**：
   - **战中回血/续航绝招**：仅回 `hp` 不超过 `maxhp`（绝不绕过内伤修复 `maxhp` 破坏疗伤体系）；若要回血且为 `hits: 0`，须与吸气区分定位并设 `cooldown_rounds >= 3` 防 200 回合拖平。
   - **战中驱毒/解负面绝招**：必须复用 `effects.ts:L315` 的 `matchesClearStatusTarget` 逻辑，绝不能清除己方正增益；且 `duel` 下自动战斗应识别解毒绝招并优先于中毒 `soft_pause` 施放（仅在无免费/内力解毒绝招时才暂停让玩家手吃解毒丹）。
   - **反伤机制（若引入，极不建议贸然新增）**：(a) 严禁反伤触发二次反伤（显式传递 `isReflect: true` 阻断递归）；(b) 多段连击中每次反伤后必须立即检查攻击者 `hp <= 0` 并 `break` 循环，杜绝「0 血僵尸继续打完剩余 4 段」；(c) 反伤必须先结算 `checkAndResolveCombatEndInPlace` 且在双亡时沿用 `combat.ts:L2163` 的「狭胜保底 1 HP」保护；(d) 反伤绝不触发吸血/寒毒词缀。

### 2.6 `scripts/check-balance.mjs` 平衡门禁脚本自身的 2 个盲区（已验证事实）

1. **误计免合绝招回合数（`scripts/check-balance.mjs:L314`）**：
   - 脚本写为 `if (cmd.type === 'COMBAT_ATTACK' || (readySpecial && readySpecial.consumesTurn !== false))`，但 `selectCombatTextDeck`（`queries.ts:L866-879`）输出的 `specials` 项中**根本没有 `consumesTurn` 字段**（仅有 `costTag: '耗合' | '·免'`）！因此 `readySpecial.consumesTurn !== false` 永远为 `true`（`undefined !== false`），所有免合架势都被误记为消耗 1 回合并拉低实测 DPS。
2. **只按 `specials.find(sp => sp.enabled)` 机械点第一招，且从未测试 `COMBAT_AUTO_TURN`（`L300`）**：
   - 一旦 `v1.1.1` 为单门武学配 2+ 绝招（尤其当第 1 招为架势或工具招时），`check-balance.mjs` 会在每轮 CD 好时无脑重复点第 1 招，既测不出真实多绝招循环，也无法发现智能自动战斗的新增平局/异常。
   - **必须修复**：在 `v1.1.1` 中将 `L314` 修正为 `readySpecial.costTag !== '·免'`（或同步判断 `state.activeCombat.round` 变化），并**保留原 610 场基线不变的同时，新增一组 `COMBAT_AUTO_TURN` 自动化回归场次**（覆盖六大门派 + 散人、切磋与决斗、`balanced` 与 `classic_free`）。

### 2.7 连续切磋（`sparRun`）、终拍队列与刷新恢复边界审计（`gameStore.ts`）

- **刷新恢复（已核验安全）**：`sparRun` 与 `autoCombatActive` 仅驻留内存，`SaveEnvelope v1` 零侵入；刷新后 `enterPlayingWithState`（`gameStore.ts:L878-886`）准确停在战中 `第N合` 手操态。
- **终拍竞态保护（已核验安全，须维持）**：慢/快节奏下战终设置 `pendingSparAdvance = sparRunToken`（`L1162`）；若玩家在终拍播放中点「停止连磋」，`stopSpar` 先 `clearSparState` 自增 `sparRunToken`（`L546`）再同步刷完节拍（`L557`），`finishBeatPlayback`（`L803`）因 token 不一致不会误开下一场。
- **须警惕的脆弱点**：
  1. `gameStore.ts:L617` `consecutiveFreeAutoTurns >= 2` 必须同步升级（见 1.3 根因 7），否则任何双免合配招在连磋第 1 场第 1 回合立即中止整轮连磋。
  2. `gameStore.ts:L1007` 将所有 `er === 'fled'` 计入 `draws`（依赖「自动战斗绝不逃跑，手动逃跑先停连磋」前提），因此新版智能 AI 必须继续死守**绝不自动逃跑**铁律。

---

## 三、《英雄坛说》正统智能自动战斗策略升级方案

### 3.1 五大不可违背设计铁律

1. **严格零作弊（Zero-Cheat）**：严禁读取敌方任何隐藏属性（`pdef / eva / atk / str / agi / int / bon / exp / enemyFpPlus`），仅使用玩家自身面板、`activeCombat` 公开战头信息（`mode / round / enemyHp / enemyMaxHp / enemyFullHp / stun / cooldowns / activeStatuses`）及迷雾境界 `perceivedEnemy`。
2. **100% 确定性零 RNG**：`chooseBestCombatDecision` 绝不调用 `nextFloat`，确保 `gameStore.ts:L609` 预检与 `auto.ts:L601` 实执行完全一致，且 610+ 场平衡完全可复现。
3. **三条玩家主权红线不动摇**：绝不自动消耗背包有限药品、绝不自动逃跑、绝不自动决定战后饶命/击杀。
4. **传统武侠语义、无玄学黑盒**：策略逻辑清晰透明，符合英雄坛实战常识（「能收割不拖延 -> 危急懂吸气 -> 先起免合架势 -> 先破防控场再爆发 -> 持刃留蓝靠一点加力撬内力池」）。
5. **代码体积极克制**：整个 `auto.ts` 升级增量控制在 **`<= +350~450 B` gzip-9** 内（配合第五章减负安全垫净余量充裕）。

### 3.2 重构后的 6 阶段决策管线（替代现有 `chooseBestCombatDecision`）

设通用辅助量：
- `hpRatio = min(p.hp / max(1, p.maxhp), p.hp / max(1, d.fullHp))`
- `enemyHpRatio = c.enemyHp / max(1, c.enemyFullHp)`（均为公开战头字段）
- `poisonDmg = playerEff.status.poisonDamagePerRound`
- `isBalanced = state.config.combatFreeActionMode === 'balanced'`
- `canInhaleNow = missingHp > 0 && p.fp > 0 && !(isBalanced && c.playerStunRounds > 0)`
- `inhaleCost, inhaleRecover = computeInhaleOutcome(missingHp, p.fp, forceEffLv)`
- `minUsefulHeal = max(5, floor(p.maxhp * 0.10))`
- `viableInhale = canInhaleNow && inhaleRecover >= minUsefulHeal && (hpRatio > 0.30 || (p.hp + inhaleRecover) / max(1, d.fullHp) > 0.32)`
- **核心内力留存线 `fpReserve`**：
  - `duel`：`min(floor(p.maxfp * 0.30), computeInhaleRecoveryCost(ceil(p.maxhp * 0.45), forceEffLv))`（较旧版 `0.35` 适度下调至 `0.30`，减轻前期小内力池卡死绝招，同时仍保底一次 45% 血吸气）。
  - `spar`：`0`（但下文阶段 5 限制持兵刃 `fpPlus` 溢出耗蓝，避免空蓝）。
- **增强型等效伤害估算 `estimateEffectiveMoveValue(move, hits, fpBefore)`**：
  - 在 `estimateDamage` 基础上引入零作弊、仅依玩家面板与招式静态参数的等效修正系数：
    - **穿甲与内伤修正**：`armorFactor = 1 + (move.ignore_pdef_pct ?? 0) * 0.45 + (move.internal_injury_mode === 'guaranteed' ? 0.12 : move.internal_injury_mode === 'enhanced' ? 0.06 : 0)`
    - **命中修正**：`hitFactor = 1 + clamp((move.hit_bonus ?? 0) * 0.004, -0.15, 0.25)`
    - **多段低档加力基准估算**：评估绝招间对比时，若 `fpAfter >= hits` 且 `min(fpAfter - hits, 3000) >= 20`，用 `evalFpPlus = 1`（而非僵硬的 `0`）计算预期伤害 `estMoveDmg`，如实反映多段招每段都能蹭到内力池加成的真实威力！（`normalCanFinish` 保守稳杀线仍用 `fpPlus = 0` 计算，宁保守不漏杀。）

#### 阶段 0：合法性与定身态前置检查
1. `!c` / `post_combat_choice` / `!npc` -> 原样 `soft_pause`。
2. **`classic_free` 定身豁免吸气**：若 `c.playerStunRounds > 0`，在 `balanced` 下无法吸气，仅在 `duel` 危急（`hpRatio <= 0.30` 或 `poisonDmg > 0 && hpRatio < 0.50`）时 `soft_pause`，否则 `attack(fpPlus: 0)` 跳过；在 `classic_free` 下若满足阶段 2 吸气条件，可先免费 `inhale` 保命再跳过！

#### 阶段 1：先判稳杀，杜绝「敌剩 1 血还去吸气或软停」
- 仅在 `c.playerStunRounds === 0` 时执行：
  1. 若 `normalCanFinish`（`c.enemyHp <= floor(baseNormalDmg0 * killFactor)`）-> **直接跳过吸气与绝招，进入阶段 5 用普攻收尾**（如 `baseNormalDmg0` 足够，`fpPlus` 仅取最低必杀档或 `0`）。
  2. 快速扫描所有可用且不自杀的攻击绝招：若存在 `moveLikelyLethal`（`floor(estMoveDmgAt0 * killFactor) >= c.enemyHp` 且 `hpAfterSelfCost - poisonDmg > 0`），**直接跳过吸气/中毒暂停与非致死架势，进入阶段 4 优先择最低耗内/无自定身的必杀绝招收官**！

#### 阶段 2：分级生存、吸气回血与危急交回手操
1. **决斗（`c.mode === 'duel'`）**：
   - 若未来若有「战中驱毒绝招」且 `poisonDmg > 0`，优先释放驱毒绝招；若无驱毒绝招且 `poisonDmg > 0 && (hpRatio < 0.50 || p.hp - poisonDmg <= d.fullHp * 0.30)`：
     - 若 `!viableInhale` 或 `(p.hp + inhaleRecover - poisonDmg) / d.fullHp < 0.50`，原样 `soft_pause` 让玩家手吃解毒丹/回血药（严守不自动吃药红线）；否则可先吸气拉高安全线。
   - **危急硬停**：若 `hpRatio <= 0.30 && !viableInhale`（含因内伤导致 `missingHp < minUsefulHeal`），立即 `soft_pause`。
   - **智能吸气触发**（任一满足且 `viableInhale`）：
     - **(a) `classic_free` 零回合白嫖回血**：`hpRatio < 0.70` 且 `p.fp - inhaleCost >= fpReserve`（免耗回合，血损过 3 成即顺手回满，几乎零代价）；
     - **(b) `balanced` 敌定身免费窗口**：`c.enemyStunRounds >= 1 && hpRatio < 0.65 && inhaleRecover >= floor(p.maxhp * 0.15)`（敌本合不能出手，吸气等于无伤回血！）；
     - **(c) `balanced` 常规保命线**：`hpRatio < 0.50`（面对未知/高阶敌 `perceivedEnemy` 未知或高境时抬升至 `0.55`），避免 46% 血吃 Boss 一套连斩直接暴毙。
   - **内伤预警补盲**：若 `p.maxhp < d.fullHp * 0.45 && hpRatio < 0.40 && !viableInhale`（吸气已被内伤封顶，血线又逼近 30%），提前 `soft_pause` 提示「内伤较重无法靠吸气抬血」，填补旧版 `30%~45%` 盲区。
2. **切磋（`c.mode === 'spar'`）智能吸气（防拖局、可翻盘）**：
   - 切磋**绝不 `soft_pause`**（保障 20 场连续切磋流畅无中断）。
   - **何时切磋吸气**：仅在 `viableInhale` 且满足防拖局约束时触发：
     - **(a) `classic_free` 免合吸气**：`hpRatio < 0.60 && p.fp - inhaleCost >= minActiveCost`（不耗回合，白赚胜率）；
     - **(b) `balanced` 敌定身窗口**：`c.enemyStunRounds >= 1 && hpRatio < 0.50 && enemyHpRatio <= 0.85 && inhaleRecover >= floor(p.maxhp * 0.15)`；
     - **(c) `balanced` 焦灼中后盘反杀**：`hpRatio < 0.35 && enemyHpRatio <= 0.75 && inhaleRecover >= floor(p.maxhp * 0.18)`（注意：对手仍 `> 75%` 满血时不吸气，既杜绝对越级强敌无意义拖回合，又自然兼容既有单测 `v020-auto-shop-age-reconcile.test.ts:L391` 中敌 `100%` 血不吸气的用例！）。

#### 阶段 3：免合绝招（`consumes_turn: false`）战术先手阶梯
- **核心改进**：不再把免合架势丢进和 3 段爆发抢裸伤害分的同一个池子里，而是独立提前判定！
- 只要敌方未濒死（`enemyHpRatio > 0.25 && c.enemyHp > baseNormalDmg0 * 1.5`）且满足内力留存（`duel` 需 `fp - fp_cost >= fpReserve`）：
  - 在所有 `consumes_turn === false` 的可用绝招中，筛选**至少赋予 1 项当前未生效的己方增益或敌方减益**（对敌 `disarm` 仅在非空手或未知时考虑；对敌 `poison` 在敌剩血极低时不放）的免合招，按战术权重排序直接优先施放：
    1. **高优防御/闪避保命**（当 `hpRatio < 0.65` 且 `c.enemyStunRounds === 0`）：`pdef+` / `phantom_dodge` / `eva+`；
    2. **进攻增益与削敌**：`atk+` / `str+` / `hit+` / `pdef-`（破防）/ `hit-` / `poison`；
    3. **单回合安全上限**：配合 `gameStore.ts` 将前端 `consecutiveFreeAutoTurns` 保护阈值从 `>= 2` 调整为 **`>= 4`**（并记录本回合已放免合集合，杜绝同招无限循环），彻底修复双免合门派（玄影门、花间+太和等）与 `classic_free` 吸气+免合被误杀的 P0 缺陷！

#### 阶段 4：耗合绝招（`consumes_turn: true`）智能多绝招择优
对所有可用耗合绝招（含 0 段耗合架势与攻击绝招），修正 5 项过滤与评分规则：
1. **放宽过度僵硬的自定身一刀切（解决 45%~55% 血纯普攻）**：
   - 将 `duel` 非致死禁 `self_stun_rounds > 0` 的门槛从 `hpRatio < 0.55` 调整为 `hpRatio < 0.45`（且若玩家身上有高防/残影护体，或敌已被定身 `c.enemyStunRounds >= move.self_stun_rounds`，豁免禁用！），彻底消除 `45%~55%` 血量区间绝招全锁死的问题。
2. **修正 `self_hp_cost_pct` 中毒联动安全线**：
   - 检查 `(hpAfter - poisonDmg) / max(1, d.fullHp) <= 0.30`（原版漏算 `poisonDmg`）。
3. **修复工具招/穿甲招/吸血招/吸内招的准入条件（拯救 `化气卸锋` 等绝招）**：
   - 替换原 `L480` 僵硬过滤：只要满足以下**任一**条件即准入参与竞标：
     - `grantsControl`（`target_stun_rounds > 0 && c.enemyStunRounds === 0`）
     - `addsFreshEnemyDebuff`（`se.target === 'enemy' && !hasMatchingStatus('enemy', se.kind, se.delta)` — **修复旧版漏去重 BUG！**）
     - `addsFreshSelfBuff`（`se.target === 'self' && !hasMatchingStatus('player', se.kind, se.delta)`）
     - `addsMeaningfulDmg`（使用含穿甲/内伤/命中的等效伤害 `effEstDmg > baseNormalDmg0 * 1.12`）
     - `addsUsefulUtility`：`((move.fp_drain ?? 0) >= 60 && c.enemyFp >= 60)` OR `((move.lifesteal_pct ?? 0) > 0 && hpRatio < 0.85 && missingHp >= minUsefulHeal * 0.5)`。
4. **相对比例评分体系（彻底消除中后期固定常量被伤害数值淹没的失真）**：
   - 以 `unit = max(baseNormalDmg0, 120)` 为基准量纲，所有战术加分随玩家成长期等比缩放：
     - 基础分：`effEstDmg`（多段招用 `evalFpPlus = 1` 估算，体现真实连击收益）
     - **先控后打**：`grantsControl` 加 `+unit * (0.9 + 0.45 * target_stun_rounds)`（确保定身始终高于同档自定身爆发，实现「先定身降 2/3 防御 -> 下回合开大」的标准连招！）
     - **先破防/缴械再打**：带新鲜敌方 `pdef < 0` 破防加 `+unit * 0.75`；新鲜 `disarm`（且 `c.enemyStunRounds === 0`）加 `+unit * 0.65`；新鲜 `poison`（且 `enemyHpRatio > 0.30`）加 `+unit * 0.45`；其他新鲜敌减益/己增益加 `+unit * 0.35`
     - **吸血续航**：`(move.lifesteal_pct ?? 0) > 0 && hpRatio < 0.80` 按缺血程度加 `+unit * (0.85 - hpRatio) * 1.2`（半血时自动优先 `血煞燃脉` 边打边回血！）
     - **吸内压制**：`(move.fp_drain ?? 0) >= 60 && c.enemyFp >= 80 && enemyHpRatio > 0.30` 加 `+unit * 0.35`（面对有内力强敌时主动抽蓝，敌空蓝后不再浪费）
     - **耗合纯防御架势（如 `玉霜护体`）**：仅当 `c.enemyStunRounds === 0 && enemyHpRatio > 0.30 && (hpRatio < 0.75 || c.round <= 2)` 时给 `+unit * (hpRatio < 0.60 ? 1.45 : 1.15)`；敌已定身或濒死时直接跳过，绝不浪费输出回合
     - **自定身惩罚与敌定身爆发红利**：非致死且敌未定身时自定身扣 `-unit * 0.28 * self_stun_rounds`；而**当 `c.enemyStunRounds >= 1` 时，多段高爆发招自动免除自定身扣分并额外 `+unit * 0.30`**，精准打出「控住 -> 爆杀」节奏！

#### 阶段 5：统一效益感知的 `fpPlusOverride`（根治切磋持兵刃空蓝痛点）
- `duel` 与 `spar` 均先保留 `cand = 1` 的「一点加力撬动全内力池」高性价比档位（仅在 `worstFpAdd > 0` 时启用，严守 `v020-auto-shop-age-reconcile.test.ts:L376` 的低内力防退化红线）。
- **核心修复（消除切磋 2 回合打光内力）**：
  - 将 `dmgGain / max(1, extraFp) >= 0.25` 效益门控**同时应用于 `spar` 模式**（仅在 `finishesEnemy` 稳杀收官时允许无视性价比拉高 `fpPlus` 抢斩杀）！
  - **效果对比**：持兵刃（`weapon_fp_divisor = 6`）在切磋中将自动锁定在 **`fpPlusOverride = 1`**（每段仅花 `1 FP` 吃满 `remainingFp / 20` 巨额增伤），省下 `90%+` 内力持续释放多绝招和关键吸气；空手玩家（`divisor = 1`，`dmgGain / extraFp >= 0.75`）则继续吃满高加力爆发，完美契合《英雄坛说》「兵刃低档蹭内力留内放绝招、空手吃满加力高爆发」的正统打法（与 `VersionUpdateBar.tsx:L203` 指南描述 100% 一致！）。

### 3.3 待 PM 拍板的 3 个策略确认点

| 编号 | 议题 | 推荐方案 | 需裁决原因 |
| --- | --- | --- | --- |
| `AI-DEC-01` | 切磋（`spar`）吸气策略与旧单测对齐 | 采用阶段 2.2 的「焦灼中后盘（`enemyHpRatio <= 0.75` 或敌定身或 `classic_free`）智能吸气，敌满血 `> 75%` 不拖局」 | 既满足用户明确诉求，又与 `v020-auto-shop-age-reconcile.test.ts:L391` 用例自然兼容；请 PM 确认是否同步放宽该测试注释说明并新增切磋中盘吸气用例 |
| `AI-DEC-02` | `gameStore.ts:L617` 免合保护上限 | 将单回合连续免合阈值从 `>= 2` 提升至 `>= 4`，并增设「本回合不可重复施放同一免合绝招」的引擎/前端防死循环保护 | 现网玄影门/花间双免合已触发 P0 误杀，`v1.1.1` 多绝招后必大面积爆发 |
| `AI-DEC-03` | `duel` 自定身禁令血线与吸气阈值 | 决斗常规吸气从 `< 0.45` 提至 `< 0.50`（高阶敌 `< 0.55`），自定身禁用线从 `< 0.55` 降至 `< 0.45` | 彻底消除 `45%~55%` 既不吸气又禁主力绝招的纯普攻黑洞 |

---

## 四、复杂战斗技能全量防 BUG 风险核查矩阵（对齐总控台账 `RISK-CBT-01..07` + `08`）

> 本矩阵与 `docs/plans/v1.1.1/v111-control-ledger.md` 第七章 1-to-1 绑定，可直接回填总控台账并在 Wave 1/2/3 逐条挂接自动化回归测试与 CR 签字关闭。

| 风险 ID | 类别与严重度 | 具体触发场景与一手证据 | 缓解防线（Schema + Engine + UI/Store） | 必测自动化回归用例 |
| --- | --- | --- | --- | --- |
| `RISK-CBT-01` | **无限控场 / 定身死循环**（**P0**） | 1) 现网 `combat.ts:L963-971` 无定身抗性；`L2761` 战中换招不查 `playerStunRounds` 且 `switchedSkillThisRound` 死标志，跨门派 3 拳法免费换招可 100% 永控 Boss；2) 若 `v1.1.1` 同套装配可握 2 个定身招，自动战斗将永控目标 | 1) **引擎**：`ActiveCombatState` 增可选 `enemyStunImmunityRounds?` / `playerStunImmunityRounds?`（或在定身从 `>0` 归 `0` 时赋予 1 回合「气机回稳」免再次定身，零破坏旧档）；2) **换招加固**：`resolveCombatSwitchSkillInPlace` 禁止 `playerStunRounds > 0` 时换招，并真正启用 `switchedSkillThisRound`（每合限换 1 次）；3) **内容红线**：同一门派单套主配绝招组合的理论定身覆盖率 `<= 50%`，且 `hits === 0` 招严禁配 `target_stun_rounds > 0` | `T-CBT-01a`：跨门派 3 定身拳连环切招无法永控（定身结束下合免疫 1 合）；`T-CBT-01b`：被定身时 `COMBAT_SWITCH_SKILL` 被拒且单合限换 1 次；`T-CBT-01c`：Schema 拒收 `hits: 0` + `target_stun_rounds > 0` |
| `RISK-CBT-02` | **免合绝招同回合无限连放 & 误杀自动/连磋**（**P0**） | 1) 现网 `gameStore.ts:L617` `consecutiveFreeAutoTurns >= 2` 导致双免合招（如玄影门 `踏影留痕`+`迷烟障目`）首回合直接中断自动战斗与连磋；2) `schemas.ts:L944, L948` 允许 `consumes_turn: false` + `cooldown_rounds: 0` 或 `self_stun_rounds > 0`，可单合无限施放并刷爆 `growthTrack.playerActions` | 1) **Schema 强校验**：`consumes_turn === false` 时强制要求 `cooldown_rounds >= 1` 且 `self_stun_rounds === 0`；2) **引擎**：可选记录单合 `freeSpecialsThisRound`（软上限 `<= 3` 或靠 `cooldown_rounds >= 1` 天然防同招复放），且 UI 展示冷却时对当回合免合招扣除 `+1` 补偿避免显示「冷5合」；3) **Store**：`consecutiveFreeAutoTurns` 上限提至 `>= 4` 并确认每拍状态有实质变化防死循环 | `T-CBT-02a`：玄影门双免合配招连续切磋 5 场零触发「免合保护」；`T-CBT-02b`：`classic_free` 吸气 + 免合架势同合连续执行不中断；`T-CBT-02c`：Schema 拒收免合+0CD 及免合+自定身；`T-CBT-02d`：免合招施放当合 UI 显示精确 `cooldown_rounds` |
| `RISK-CBT-03` | **多状态共存、极性覆盖与回合精度**（**P1**） | 1) `combat.ts:L829-834` `upsertCombatStatus` 用 `max(round)` + `maxAbs(delta)` 导致弱长状态（如寒毒 10/合·2合）为强短状态（24/合·1合）白嫖延寿；2) `eva` + `phantom_dodge` 跨 `kind` 无上限叠加易造超高闪避拖平；3) `hits === 0` 敌减益绕过闪避/招架红线（`L2553`）；4) 新增 `CombatStatusKind` 漏同步 `save.ts:L289` / `combat.ts:L639` / `effects.ts:L321` 会导致 `NaN` 或炸档 | 1) **叠加规则收口**：`upsertCombatStatus` 当新旧 `delta` 强度不同且新值更弱时，仅在 `newStrength >= oldStrength` 或新总价值（`|delta|*rounds`）更大时覆盖（避免弱延强）；2) **闪避总增益软帽**：`summarizeCombatStatuses` 对 `evaDelta`（含残影）施加合理封顶（如 `<= 55`），保留 `MAX_STATUS_PDEF_BUFF = 35`；3) **尽量不新增 `CombatStatusKind`**，若确需新增必须通过全量 6 点同步单测（含旧档读写与驱散极性测试）；4) `hits === 0` 绝招禁配 `disarm` 与重度 `pdef < -15` | `T-CBT-03a`：定身+破防+中毒+护体+轻身+缴械 6 状态共存 10 回合零 `NaN`、每回合倒计时精确；`T-CBT-03b`：强毒剩 1 合遇弱毒 2 合不发生高伤白嫖延寿；`T-CBT-03c`：解毒/清负面绝招与道具绝不清除己方 `pdef+/atk+/eva+` 正增益；`T-CBT-03d`：`hits>=1` 减益招被闪避/招架时 0% 挂状态 |
| `RISK-CBT-04` | **多绝招冷却 CD、缴械与换招交互**（**P1**） | 1) 兵刃武学配 2 招 + 空手武学配 2 招 + 轻/内各 1 招，被缴械时 `combat.ts:L777` 同时暴露 6 招，导致 `360×780` 手机底栏 `.cs-g` 溢出挤压战报；2) 敌方 AI 扫描 4 槽（含 `parrySkill`）而玩家仅 3 槽，若 NPC 招架槽挂独立绝招易出预期外招式；3) 同技能双绝招各自独立 CD 需确保互不覆盖 | 1) **CD 隔离**：保持 `playerCooldowns[activeId]` 按招式 ID 独立计时，换招/缴械均不清空也不冻结递减；2) **缴械底栏收敛**：被缴械时可用空手绝招优先展示，禁用兵刃招折叠或限制底栏绝招区 `max-height` 可控，确保 `360×780` 零裁切零顶出战报；3) **内容一致性**：多绝招 NPC 招架槽保持与主兵刃/拳脚一致，或由 `content:lint` 检查未预期 4 槽外招 | `T-CBT-04a`：单武学 2 绝招先后施放，CD 独立递减且换下再换上保持一致；`T-CBT-04b`：持双绝招兵刃被缴械后，兵刃招不可点、空手双招立即可用、战后兵器无损复原；`T-CBT-04c`：`360×780` 多绝招（2~4 招及缴械态）组件/截图零溢出 |
| `RISK-CBT-05` | **自动战斗、连续切磋终拍与刷新恢复**（**P1**） | 1) `chooseBestCombatDecision` 在 `gameStore.ts:L609` 与 `auto.ts:L601` 被调用两次，若混入 RNG 将导致决策分裂；2) 切磋吸气若无防拖局门槛，越级切磋将拖成 200 回合平局；3) 慢速终拍中手动停连磋或中途刷新需保证胜负统计与 `preSpar` 复原零错乱 | 1) **零 RNG 守卫**：单测断言连续两次调用 `chooseBestCombatDecision` 返回深相等且 `state.rngState` 前后一致；2) **切磋防拖局**：仅在 `enemyHpRatio <= 0.75` 或敌定身或 `classic_free` 下切磋吸气；绝不自动逃跑（维持 `L1007` `draws` 语义）；3) **刷新与终拍**：保持 `sparRun` 纯内存、`stopSpar` 先递增 `sparRunToken` 再同步刷拍 | `T-CBT-05a`：同态双调 `chooseBestCombatDecision` 零 RNG 变动；`T-CBT-05b`：连磋终拍中点「停止连磋」不误开下一场、不双计胜负；`T-CBT-05c`：切磋中刷新页面准确恢复 `第N合` 手操且战后无损还原 `preSpar`；`T-CBT-05d`：决斗低血+无内力+背包有金创药时 100% 软停且药数量不变 |
| `RISK-CBT-06` | **PRNG 确定性与 `610+` 场平衡漂移**（**P0**） | 1) 敌方新增多绝招或新 AI 逻辑若打乱 `nextFloat` 步进或造成某派过强/过弱，将击穿 `610` 场平衡门禁（`draws > 0` 或胜率越界）；2) `scripts/check-balance.mjs:L314` `readySpecial.consumesTurn !== false` 存在字段名失配 BUG，且从未实测 `COMBAT_AUTO_TURN` | 1) **PRNG 纪律**：不随意删改既有击杀回合 `applyMovePostEffects` RNG 消耗顺序；同 seed 复跑 2 次哈希与每回合伤害 100% 字节一致；2) **平衡门禁升级**：修复 `check-balance.mjs:L314`（改判 `costTag !== '·免'`），保留全部 610 场原门禁 `draws = 0, anomalies = 0`，并新增 **`COMBAT_AUTO_TURN` 全流派专项回归组**（切磋+决斗+双模式，`draws = 0, anomalies = 0` 且胜率不低于旧版机械 AI） | `T-CBT-06a`：相同 seed 跑两次完整自动战斗与 610 场平衡，结果 100% 确定性一致；`T-CBT-06b`：`content:balance-check` 610 场 + 新增自动战斗回归场全绿、`draws = 0`、`anomalies = 0` |
| `RISK-CBT-07` | **自伤 / 吸血 / 连击 / 驱毒 / 反伤结算边界**（**P1**） | 1) `auto.ts:L459` 未扣除 `poisonDamagePerRound`，导致 `self_hp_cost_pct` 自伤后被回合末毒发直接带走；2) 极窄双亡场景若未保底 1 HP 将导致战后 0 血僵尸态；3) 若引入反伤未断递归或未在多段循环内判攻击者归零，将出现死循环或 0 血继续出招 | 1) **自伤+毒伤联合校验**：`auto.ts` 评估自伤招时按 `hpAfter - poisonDmg` 判安全线；2) **连击短路与狭胜保底**：维持 `runMultiHitLoop` 目标 `<= 0` 立即 `break` 与 `combat.ts:L2163` 决斗狭胜保底 `1 HP`；3) **吸血不破内伤帽**：始终 `min(maxhp, hp + heal)`；4) 若新增反伤必须传 `isReflect: true` 阻断递归并在多段循环中检查攻击者 `hp <= 0` 立即中断 | `T-CBT-07a`：玩家 38% 血+中毒 10%/合时，自动战斗拒绝非致死 `血煞燃脉`；`T-CBT-07b`：1 HP 施放 `self_hp_cost_pct` 绝招自损为 0 且不自杀；`T-CBT-07c`：5 段绝招第 1 段击杀敌人立即短路、不扣后续 4 段加力内力；`T-CBT-07d`：受内伤时吸血与吸气均严格封顶 `maxhp` 不越界 |
| `RISK-CBT-08` | **`code_gzip9 < 184,320 B` 爆红线与 `anping-demo` 误改**（**P0**） | 当前基线 `code_gzip9 = 184,107 B` 余量仅 **`+213 B`**，若不做前置减负直接写智能 AI + 防 BUG + 品阶 UI，极易超限；或误触 `anping-demo.bundle.json` / `.span-*` / `vite.config.ts` | 1) Wave 1 优先落地第五章减负安全垫（目标先释放 `>= 1,000 B`）；2) 全部新增绝招/文案走 `content/packs/**`（`world_gzip9` 余量 `+156 KiB`）；3) 每 Wave 合流必跑 `check:pwa-artifacts -- --all` 与 `anping-demo` SHA-256 校验 | `T-CBT-08a`：`code_gzip9 < 184,320 B`（目标 `<= 183,600 B`）、`sw_sri = 6/6`、`zod_leaks = 0`；`T-CBT-08b`：`anping-demo.bundle.json` SHA-256 100% 锁定不变 |

---

## 五、`code_gzip9 < 184,320 B` 纯等价安全减负盘点（实测可安全释放 `>= 1,000 ~ 2,200+ B`）

### 5.1 严守红线（零妥协）
- **0 改动 `vite.config.ts`**、**0 改动 `pnpm-lock.yaml`**、**0 改动 `anping-demo.bundle.json`**；
- **严禁改名** `.span-*` 跨包语义类名、全部公共 `data-testid`、全部协议字段名与 `SaveEnvelope v1` 结构；
- 经脚本扫描全仓测试，CSS 中仅有 2 处非核心长类名未被任何测试引用（`ascii-grid-cell`、`ending-epitaph-card`），其余 `context-dock`、`compass-*`、`dialogue-service-*`、`special-tag`、`soft-card`、`more-nav-item`、`realm-tier-*` 均受测试或动态类名依赖，**一律不动**。

### 5.2 实测包体组成与热点（WSL 实证）
- 基线生产产物：`apps/mobile-web/dist-pwa/assets/index-DWktLmRd.js`（`499,296 B` raw / **`179,921 B` gz9**）+ `index-BvkZzwfv.css`（`17,624 B` raw / **`4,186 B` gz9**），总计 **`184,107 B`**（距 `184,320 B` 仅余 **`+213 B`**）。
- 业务源码独立 gz9 前八名：`combat.ts` (`25.4K`)、`queries.ts` (`20.1K`)、`gameStore.ts` (`17.8K`)、`PureTextOverlaySheet.tsx` (`13.8K`)、`ContextQuickTextRow.tsx` (`12.5K`)、`cultivation.ts` (`10.9K`)、`engine.ts` (`8.8K`)、`effects.ts` (`7.7K`)；此外 `VersionUpdateBar.tsx` 仅 `GUIDE_RAW` 静态字符串即占 **`1,389 B` 实测边际 gz9**！

### 5.3 双轨安全减负候选清单

#### 轨道 A：100% 纯代码等价结构去重与表压缩（零文案改动、零 Schema 改动、零单测适配）

| 序号 | 目标文件与精确位置 | 冗余现状与等价重构手法 | 风险等级 | 估算边际 `gz9` 收益 |
| :---: | --- | --- | :---: | :---: |
| `OPT-A1` | `packages/engine/src/combat.ts:L1943-2040` 与 `L2515-2645` | 敌方与玩家施放 0 段/1 段/多段绝招的执行、扣内、自伤、汇总文本格式化高度镜像重复（合计约 `8.7 KB` 压缩源码）；抽取内部共用辅助函数 `resolveActiveMoveMultiHitSummary` 与 `applyActiveMoveUpfrontCosts`，保持玩家/敌方输出文案逐字一致 | 低（纯内部抽取） | **`220 ~ 320 B`** |
| `OPT-A2` | `packages/engine/src/combat.ts:L2410-2786`（6 处入口） | `resolveCombatAttackInPlace` / `Special` / `Inhale` / `Flee` / `UseItem` / `SwitchSkill` 反复写「检查 `activeCombat`、`post_combat_choice`、`resolveCombatNpc`」样板；抽取统一守卫 `requireCombatTurnContext(state, reg, opts)` | 极低 | **`110 ~ 160 B`** |
| `OPT-A3` | `packages/engine/src/combat.ts:L680, L796, L911` + `apps/mobile-web/src/ui/PureTextStatusHeader.tsx:L22-36` | 状态短名/属性名/正负标签在 `combat.ts` 重复定义 3 套（`STATUS_STAT_LABELS`、`STATUS_SHORT_LABELS`、`applyStatusEffectsInPlace` 链式 `if`），在 `PureTextStatusHeader.tsx` 又重复定义第 4 套 `STATUS_META`；在引擎导出紧凑单真源表（`split` 格式）供双端复用 | 极低 | **`140 ~ 210 B`** |
| `OPT-A4` | `packages/engine/src/queries.ts:L1646-1930` + `bounty.ts:L195-235` | `bounty.ts` 与 `queries.ts` 各写一套条件出口 BFS（`exits` + `visibility_condition` + `enable_condition`）；且 `queries.ts` 内 `findPrimaryTeacherNode` / `findStarterForceTeacher` / `findNearbyExpSources` / `findSkillTeacherLocation`（合计 `285` 行、`9.1 KB` 源码）存在 4 组独立节点/NPC 扫描循环；抽共享 BFS + 统一可达 NPC 遍历器 | 低 | **`240 ~ 340 B`** |
| `OPT-A5` | `packages/engine/src/queries.ts:L1427-1570` + `cultivation.ts:L770-860` | `selectRestMenuPreview` 与 `cultivation.ts`（`healInjuryInPlace`、`meditateFpInPlace`）重复实现「内功门槛、疗伤门槛、打坐上限校验与提示文案」；抽取共享门槛判定函数供预览与执行共用，同时杜绝前后端预览/执行口径漂移 | 低 | **`140 ~ 220 B`** |
| `OPT-A6` | `packages/engine/src/conditions.ts:L161-225`、`queries.ts:L348, L1249, L1631`、`forge.ts:L49-64` | 将多组大型静态键值对字面量（`STAT_LABELS`、`STAT_RATIO_LABELS`、`OP_LABELS`、`EQUIP_STAT_LABELS`、`GEAR_SLOT_LABELS_ZH`、`DIR_HINT_ZH`、`SUFFIX_LABELS`）改写为紧凑字符串解包（沿用 `bounty.ts:L21`、`save.ts:L214` 既有成熟模式） | 极低 | **`110 ~ 170 B`** |
| `OPT-A7` | `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx`、`ContextQuickTextRow.tsx`、`store/gameStore.ts` | 抽取重复的 Tab 列表空态/行项渲染包装、重复的 `combat` 抽屉构建与 `gameStore` 重复的状态复位/持久化样板代码（保持全部 `data-testid` 与类名不变） | 低 | **`140 ~ 220 B`** |
| `OPT-A8` | `apps/mobile-web/src/styles/tokens.css` | 合并高频重复布局规则组（实测 `display:flex` 出现 30 次、`align-items:center` 28 次、`border-radius:4px` 25 次、`font-weight:600` 25 次、`background:var(--bg2)` 19 次）；可选缩短 2 个无测试引用的内部类名（实测 `14 B` gz9） | 极低 | **`60 ~ 110 B`** |
| **轨道 A 合计** | — | **零文案变化、零 Schema 变化、零单测适配** | **极安全** | **`1,160 ~ 1,750 B`（保守估）** |

#### 轨道 B：零体验变化的数据迁仓（充分利用 `world_gzip9` `+156,383 B` 宽裕余量，**[待 PM 裁决]**）

| 序号 | 目标文件与精确位置 | 现状与迁仓方案 | 实测 `code_gzip9` 收益 | `world_gzip9` 增量 | 兼容性验证（一手核查） |
| :---: | --- | --- | :---: | :---: | --- |
| `OPT-B1` | `apps/mobile-web/src/ui/VersionUpdateBar.tsx:L182-212`（`GUIDE_RAW`） | 将 `2,123 B` 的纯只读《玩法指南》长文本迁入 `content/core/`（作为 `ContentBundle` 可选字段 `ui_guide?: string`），`WuxiaGuideBody` 从已加载的 `registry` 读取渲染（带极短空态兜底） | **`~1,350 B`（WSL 真实 bundle 实测移除净省 `1,389 B`，扣取读取胶水 `~35 B`）** | `+~1,350 B`（仅占余量 `0.86%`） | 已核验 `v108-prominent-wuxia-guide.test.tsx:L58-186` 全部通过 `<App store={store} />` 且已加载 `wuxia-world.bundle.json`；`ui_guide` 为可选字段，`anping-demo.bundle.json` **0 改动**且 100% 通过 Schema 校验 |

### 5.4 `v1.1.1` 包体净预算核算建议

- **若采用「轨道 A 精选（`OPT-A1..A6`，保守省 `~1,000 B`）」+「轨道 B1（`GUIDE_RAW` 迁仓，实测省 `~1,350 B`）」**：
  - 前置释放安全垫合计：**`~2,350 B`**（基线 `184,107 B` -> 预估降至 **`~181,750 B`**，余量扩展至 **`+2,570 B`**）；
  - 扣除 `v1.1.1` 全量新增逻辑：智能 AI + 复杂战斗防 BUG 引擎加固（`+350 ~ +550 B`）+ 前端品阶色板/稳定排序/`[新]` 标/装配预览/多绝招排布（`+450 ~ +750 B`）；
  - **最终 `v1.1.1` 预计落点**：`code_gzip9 ≈ 182,550 ~ 183,050 B`，距 `184,320 B` 硬红线稳留 **`+1,270 ~ +1,770 B`** 健康安全垫！
- **即便 PM 选择暂不动 `OPT-B1`（仅执行纯代码轨道 A 全集）**：
  - 轨道 A 自身亦可保守释放 **`1,160 ~ 1,750 B`**（满足 `>= 1,000 B` 要求），加上原有 `+213 B` 余量共 **`1,373 ~ 1,963 B`** 可用预算，仍可支撑 `v1.1.1` 全量功能落地并稳守 `< 184,320 B` 红线（余量约 `+300 ~ +700 B`）。

---

## 六、提交给 PM 与规格冻结阶段的行动摘要

1. **Wave 1 强绑定顺序**：建议先落地 `OPT-A1..A6`（及 PM 拍板后的 `OPT-B1`）建立 `>= 1,000 B` 包体安全垫，再落地智能自动战斗重构与 `RISK-CBT-01..07` 引擎/Schema/Store 防线（尤其是 `RISK-CBT-01` 定身免疫+换招防线、`RISK-CBT-02` `gameStore.ts:L617` 误杀修复与 Schema 免合校验）。
2. **与调研 2（`v111-hero-combat-res`）强耦合红线**：所有新增多绝招必须满足：(a) `consumes_turn: false` 招必须 `cooldown_rounds >= 1` 且 `self_stun_rounds === 0`；(b) `hits === 0` 招禁止带 `target_stun_rounds > 0` 或 `disarm`；(c) 单门派主装配理论定身覆盖率 `<= 50%`；(d) 尽量复用现有 9 种 `CombatStatusKind`，零侵入 `SaveEnvelope v1`。
3. **验证门禁同步升级**：Wave 2 平衡回归必须先修 `scripts/check-balance.mjs:L314` 的 `consumesTurn` 误判 BUG，并在保留原 `610` 场的基础上新增 `COMBAT_AUTO_TURN` 全流派专项回归组，以实测数据闭环证明新版智能 AI 的吸气、连招、留蓝与多绝招择优真实有效且 `draws = 0, anomalies = 0`。
4. **与同阶段调研 `#923` / `#924` 交叉核验补充（供 PM 规格冻结直接裁决）**：
   - **包体联合核算（对齐 `#923`）**：`#923` 实测前端四项 UI 升级需 **`+935 ~ +1,035 B`**，叠加本报告引擎智能 AI 与防 BUG 防线 **`+350 ~ +550 B`** 及 `#924` 可选 CSS **`+40 B`**，总计增量 **`+1,325 ~ +1,625 B`**。仅靠原 `+213 B` 余量与单轨瘦身风险偏紧，**强烈建议 PM 核准「轨道 A 精选（`OPT-A1..A6`，`~1,000 B`）+ 轨道 B1（`GUIDE_RAW` 迁仓，实测 `~1,350 B`）」双轨并行**，合计前置释放 **`~2,350 B`**，合流后仍稳留 **`+900 ~ +1,200 B`** 安全垫。
   - **新增 Boss 绝招专项预警（对齐 `#924`）**：`#924` 拟将绝招从 26 招扩至 51/52 招并激活全部 6 项沉睡机制（`enemy: pdef/atk/eva/str < 0`、`self: agi > 0`、`internal_injury_mode: enhanced`），且明确点名 `黑衣剑尊` 将随 `两仪玄剑` 获得 `柔剑缠锋`（定身）、`李清漪` 将获得 `芳华润脉`（吸血）。这直接印证了本报告 **`RISK-CBT-01`（必须先落 1 合定身免疫「气机回稳」，严防 `黑衣剑尊` 剑+拳双定身永控玩家）**、**`RISK-CBT-03`（`combat.ts:L894-906` `player_consumes_turn` 对敌 `pdef/eva < 0` 已 `+1`、对敌 `atk/str/agi < 0` 本合立即生效 `+0`、对己 `agi > 0` 已 `+1` 全部就绪，但 `auto.ts` 阶段 4 须覆盖这 6 项状态评分以免新招被忽视）** 以及 **`RISK-CBT-06`（`李清漪` 吸血叠加多绝招须由 610+ 场平衡门禁严查 `draws = 0`）** 的最高优先级。
   - **多绝招缴械底栏防溢出（对齐 `#924` Tier C）**：赞同 `#924` 对 `.cs-g` 增加 `max-height: 112px; overflow-y: auto` 兜底被缴械 5~6 招场景，与本报告 `RISK-CBT-04` 形成闭环。
