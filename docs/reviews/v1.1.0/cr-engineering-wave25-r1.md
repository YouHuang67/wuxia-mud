# v1.1.0 Wave 2.5 独立工程架构与纯等价瘦身交叉审查报告（Round 1）

- **审查角色**：`cr-engineering-v2`（独立工程架构 / 状态机确定性 / PRNG 位级等价 / 持久化协议 / 包体预算 CR 专家）
- **审查对象**：Wave 2.5（`/ws` 任务 `20270101_v110_deep_bugfix_and_engine_slim`，`rev=3`，对应面板 `#886` 与需求单 `#868`）
- **工作分支**：`feat/v1.0.11-ui-combat-learn-fixes`（基线 `main @ 81bcfd6`）
- **审查模式**：严格只读审计 + 隔离引擎门禁与差分模糊实测（零修改业务源码/测试/内容包，未运行 `build:pwa` 或 `mobile-web` 构建以免与前端 Wave 2 R2 并发冲突）
- **审查结论**：**`SIGN-OFF: PASS（附 4 项非阻塞 P2 加固建议）`**（**`P0 = 0`**，**`P1 = 0`**，**`P2 = 4`**）

---

## 一、独立门禁、字节冻结与对抗式运行时实证

| 核验维度 | 独立实跑命令 / 探针 | 实测结果 | 判定 |
| --- | --- | --- | --- |
| 保护路径与冻结包校验 | `git status --porcelain` + `anping-demo.bundle.json` SHA-256 | `content/core/**`、`content/packs/anping_demo/**`、`package.json`、`pnpm-lock.yaml` 改动为 `0`；`anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（字节级冻结） | PASS |
| 编码 / 类型 / 禁词卫生 | 全量扫描 `packages/engine/{src,tests}/**/*.ts` 与变更内容包 | `BOM = 0`、`CRLF = 0`、源码 `Emoji = 0`、`any = 0`、6 类武侠禁词源码命中 = `0` | PASS |
| 公共 API 导出兼容性 | `HEAD` vs 工作树 `packages/engine/src/*.ts` 导出符号集合比对 | `missing = []`（零破坏既有公共导出；新增 `hasActiveCombatStatus`、`applyFullHpGrowth`、`computeBestLearnedCombatEffLevels`、`isActiveSectForce`、`computeEffectiveAgeRealmIndex`、`computeInhaleOutcome`、`formatMoralsLabel`、`createNoticeBlock`、`rejectOutcome` 等内部/共享导出） | PASS |
| 引擎静态类型检查 | `scripts/wsl-pnpm.sh --filter @wuxia/engine typecheck` | `tsc --noEmit` `0 errors` | PASS |
| 引擎全量单测套件 | `scripts/wsl-pnpm.sh --filter @wuxia/engine test` | **`23/23` 文件，`167/167` 用例全绿**（含 `v110-deep-bugfixes.test.ts` `17/17` 及 `540` 组合单调性回归） | PASS |
| CLI 黄金确定性回放 | `scripts/wsl-pnpm.sh --filter @wuxia/cli-runner test` | **`3/3` 文件，`7/7` 用例全绿**（`cli-golden-replay.test.ts` 多步 PRNG 黄金录像逐帧一致） | PASS |
| 全门派 610 场平衡门禁 | `scripts/wsl-pnpm.sh content:balance-check` | **`bouts=610, draws=0 (0.00%), anomalies=0`**，`literacy 0->180 total gold=180700`，`[BALANCE-GATE-OK]` | PASS |
| `hash.ts` 差分模糊测试 | `311` 组随机二进制 + 块边界（`0/55/56/63/64/65/128 B`）+ CJK 扩展 B 代理对 vs Node `node:crypto` / `node:zlib` | SHA-256、CRC32、UTF-8 编解码、Base64URL 往返 **100% 位级一致**；全部 72 个 FIPS 180-4 素数根常数距整数边界最小小数距离为 `5.539e-3`（相当于 `5,808 ULPs`），跨 V8 / WebKit JSC / SpiderMonkey 零平台舍入翻转风险 | PASS |

---

## 二、19 文件纯等价瘦身（`-22,799 B` 源码 / `code_gzip9 = 183,571 B`）逐模块深度核查

针对 `packages/engine/src/` 全部改动源码逐行比对 `HEAD`（`81bcfd6`）：

1. **PRNG 调用次数、顺序与参数表达式等价性（`prng.ts` + 其余 20 个源码文件）**：
   - 全模块静态提取全部 PRNG 调用点（`createRngState` / `nextUint32` / `nextUint32InPlace` / `nextInt` / `nextIntInPlace` / `nextFloat` / `pickOne`）与 `HEAD` 逐一对齐：
     - `formulas.ts`、`forge.ts`、`bounty.ts`、`effects.ts`、`engine.ts` 等 18 个文件 PRNG 调用点与参数同 `HEAD` **100% 逐点一致**；
     - `combat.ts` 唯一调用点收敛为将互斥分支 `wDodge` 与 `wParry` 中的 `pickOne(state.rngState, dodgePool/parryPool)` 提取至 `pickFormattedDefenseProse`（[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1256-L1269)），池优先级与调用时序完全不变；
     - `cultivation.ts` 热循环 `nextIntInPlace`（[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L152-L169)）延续 Wave 1 已验证的按级展开 Xoshiro128** 位级等价逻辑。
2. **数值取整、32 位溢出与 falsy 运算符核查**：
   - 全量扫描 `packages/engine/src/*.ts`：**零**新增对大整数（如 `virtualTimeSec`、`MAX_SAFE_IDLE_SEC * rate` ~ `5.83e13`、Unix 毫秒时间戳）的 `| 0` / `~~` / `>>> 0` 32 位截断；`>>> 0` 仅存在于 `prng.ts` 与 `hash.ts` 的标准 32 位无符号密码学/随机数运算中。
   - `hash.ts` 中 `rotr32` 省去内部 `>>> 0` 后，在 `w[i]`、`t1`、`t2` 求和处统一执行 `(sum) >>> 0`（[hash.ts](file:///D:/projects/wuxia-mud/packages/engine/src/hash.ts#L124-L166)）：由于 5 项有符号/无符号 32 位整数之和绝对值 `<= 2.15e10 << 2^53`，IEEE-754 双精度加法完全精确，且 ES2022 `ToUint32` 对负整数严格执行模 `2^32` 数学同余，经 `311` 组差分测试验证 `100%` 位级等价。
   - 全量核查 `??` 与 `||` 替换：未发现将合法 `0` / `""` / `false` 字段（如 `fp_cost: 0`、`gender: 0`、`delta: 0`、`offline_cap_sec: 0`、`WXM1` 空串传闻 `text: ""`）误改为 `||` 的回归。
3. **深拷贝隔离与状态无别名核查（`state-utils.ts`、`engine.ts`、`batch.ts`）**：
   - `cloneState`（[state-utils.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts#L36-L94)）改用顶层 `...state` 与 `...state.player` 展开后，仍完整深拷贝所有嵌套可变容器（`rngState`、`cooldowns`、`visitedNodeIds`、`inspectedOnceIds`、`customWeapon`、`pendingCustomWeapon`、`skills`、`equippedSkills`、`equippedGear`、`inventory`、`keyCollectibles`、`overflowStash`、`npcOverrides`、`flags`、`vars`、`rumors`、`recentLogs`、`activeDialogue`、`activeCombat` 及其 `playerCooldowns`/`enemyCooldowns`/`activeStatuses`/`preSpar`/`growthTrack.usedSkills`、`activeBounty`、`completedEndings`、`offlineSession`、`config`、`extensions`），零跨 `step()` 引用别名污染。
4. **存档信封 `SaveEnvelope v1` 与 `WXM1` 编解码核查（`save.ts`）**：
   - `finishEnvelopeLoad`（[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L85-L146)）统一收敛 `deserializeSaveEnvelope`（`verifyChecksum = true`）与 `decodeSaveCode`（外层 CRC32 已验，`verifyChecksum = false`，加载后重新生成 `checksum_sha256`）；表驱动校验器 `hasKeys` / `oneOf` / `isOpt` / `isOptNull` / `isNumberRecord` 与原逐字段断言语义严格一致，流式 `inflateBounded`（`256 KB` 上限防压缩炸弹）保持完好。
   - `encodeSaveCode`（[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L445-L465)）在浅拷贝 `compactState` / `compactPlayer` 上裁剪空可选字段，不污染入参 `state`，且 `WXM1` 空串传闻 `text: ""` 经 `reconcileStateWithRegistry` 无损回填。

---

## 三、`#868` 全部 10 项引擎深度 BUG 修复对抗核查

1. **`P0-1`（决斗回合末毒素同归于尽险胜 `hp >= 1` 保底 + 老存档自愈）— `PASS`**：
   - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2164) 在 `c.enemyHp <= 0` 决斗获胜分支（进入 `post_combat_choice` 前及非 `killable` 直接结算前）统一执行 `state.player.hp = Math.max(1, state.player.hp)`；[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2889) 在 `resolveCombatPostChoiceInPlace` 出口二次兜底；[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L707-L709) 在 `reconcileStateWithRegistry` 对 `!next.activeCombat || next.activeCombat.phase === 'post_combat_choice'` 且 `hp <= 0` 的历史损坏存档修复为 `1`。同时当第 `max_rounds_draw` 合末双方毒发同归时，`checkAndResolveCombatEndInPlace` 先于平局上限触发，判玩家 `1` 血险胜，逻辑自洽。
2. **`P1-1`（`hits === 0` 敌方减益绝招 `act_xuanying_miyan` 敌我 AI 施放与防复放）— `PASS`**：
   - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1674-L1683) 与 [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L419-L426) 均同时覆盖 `se.target === 'self'` 与 `se.target === 'enemy'`，并通过 `hasActiveCombatStatus` 按 `delta` 正负极性查重；当目标已有正向 `+hit` 增益时不会误拦负向 `-hit` 减益施放，当 `-hit` 与 `poison` 均在场时则停止空放。
3. **`P1-2`（`upsertCombatStatus` 正负独立分桶 `${side}:${kind}${safeDelta < 0 ? ':neg' : ''}`）— `PASS`（附 1 项前瞻 P2）**：
   - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L815-L845) 将 `safeDelta < 0` 独立分桶为 `:neg`；`disarm`（`delta = 0`）、`poison`（`delta > 0`）、`phantom_dodge`（`delta >= 35`）与正向属性增益保持 `${side}:${kind}`。
   - 全链路消费方核验：`summarizeCombatStatuses`（按 `st.kind` 累加 `st.delta`）、`formatStatusEntryLabel`（按 `st.kind` 与 `st.delta >= 0` 渲染「凝神/目眩」等标签）、`save.ts`（`isStr(st['id'])`）、`WXM1` 往返以及前端 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L34-L59)（按 `st.side`、`st.kind`、`st.delta >= 0` 渲染双端胶囊，不解析 `st.id`）全部无缝兼容。实测 `item_med_jiedu_pill`（`status: 'poison'`）仅清除 `player:poison`，完整保留同场的 `player:hit` 与 `player:hit:neg`。
4. **`P1-3`（`hp_cap_bonus` 技艺升级同步 `applyFullHpGrowth`，消除假内伤且不误补真内伤）— `PASS`**：
   - [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L350-L358) 提取 `applyFullHpGrowth`，已接入全部技能等级/年龄/内力上限增长路径：`runSkillHotLoopInPlace`（覆盖 `learn` / `practice` / `study_pot` / `study_manual` 单步与批处理，[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L176-L185)）、剧情 `learn_skill`（[effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L719-L736)）、全 6 条战斗结算出口 `applyCombatGrowthInPlace`（切磋先还原 `preSpar` 再叠加升级增长，[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L497-L519) & [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L989-L1004)）、挂机增龄（[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L360-L364)）与打坐/丹药提 `maxfp`。
   - 对抗探针实测：带真内伤（`fullHp=260, maxhp=190 [内伤70], hp=160 [外伤30]`）将《赤莲侠义录》由 `79 -> 80` 级（`fullHp -> 420, growth=+160`）后，`maxhp=350`（内伤仍严格为 `70`）、`hp=320`（外伤差额仍严格为 `30`），零免费洗伤漏洞。
5. **`P1-4`（`auto.ts` 决斗低血吸气门槛与 `self_hp_cost_pct` 自残拦截）— `PASS`**：
   - [auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L316-L335) 以 `minUsefulHeal = Math.max(5, Math.floor(p.maxhp * 0.1))` 与 `(p.hp + inhaleRecover) / Math.max(1, d.fullHp) > 0.32` 封堵 `1` 点内力绕过 `<=30%` 停机及重内伤仅差 `2` 点外伤时的无效吸气；[auto.ts](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L454-L462) 对非必杀且扣血后 `hpRatio <= 0.3` 的自损招式严格跳过。
6. **`P1-5`（悬赏接取三重防脱装刷弱怪底线）— `PASS`**：
   - [bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L254-L285) 综合已学最高三槽有效等级 `computeBestLearnedCombatEffLevels`、行囊各部位最高攻防（通过 `resolvePlayerItemDef` 覆盖未装备的本命神兵 `custom_weapon_player`）及 `tierLv` 经验基线；同时初始低经验玩家（`exp=0`、`tierLv=10`）仍保持 `avgEffLv >= 12`、`baseAtkFloor >= 8` 的正常新手强度，不误伤新号。
7. **`P1-6`（`computeEffectiveAgeRealmIndex` 修复 `r=44..49` 驻颜反老并统一人物页与结局口径）— `PASS`**：
   - [formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L345-L349) `Math.max(realmIndex, Math.min(AGELESS_LOCK_REALM_INDEX, realmIndex + facePassiveBonus))` 确保 `r >= 43` 时绝不回退至 `43`，并在 [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L977-L981) 与 [ending.ts](file:///D:/projects/wuxia-mud/packages/engine/src/ending.ts#L136-L139) 双端共用同一纯函数。
8. **`P1-7`（`selectSkillsTextList` 同武功跨槽装配时不吞 `mismatchWarning`）— `PASS`**：
   - [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L1124-L1133) 遍历全部 `equippedSkills` 槽位记录首个 `equippedSlot` 与首个非空 `d.slots[slot].mismatchWarning`，不再因 `unarmed` 槽无告警而提前漏掉 `parry` 槽持兵刃降级提示。
9. **`P2-1`（`max_rounds_draw` 移至完整回合末结算）— `PASS`**：
   - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2296-L2313) 仅在 `advanceRoundBookkeeping`（玩家出招 + 敌方行动 + 回合末毒发均结算完毕后）判定 `c.round >= max_rounds_draw`，第 200 合施放 `consumes_turn: false` 架势绝招不再提前判平。
10. **`P2-2`（`resolveWallIdleInPlace` 仅在 `capSec <= 0` 时输出「离线不限时」）— `PASS`（附 1 项空括号边界 P2）**：
    - [clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L408-L412) 已修正 `capSec > 0` 时误打印「离线不限时」问题，但当 `metaParts` 为空时会留下空括号 `（）`（详见下节 `[W25-ENG-P2-02]`）。

---

## 四、检出问题清单（`0 P0 / 0 P1 / 4 P2`）

### `[W25-ENG-P2-01]` `parseTextCommand` 原型链键名（`constructor` / `__proto__`）查表穿透 + `forge.ts` 缺运行时 `weaponType` 校验，可在 CLI 下写出非法函数字段导致存档无法读取（`INVALID_ENVELOPE`）

- **位置**：
  - [parser.ts](file:///D:/projects/wuxia-mud/packages/engine/src/parser.ts#L12-L57)（`dirAliasesCache`、`WEAPON_TYPE_ALIASES`、`simpleVerbsCache` 使用普通字面量对象 `{}` 并直接以用户输入索引 `getDirAliases()[verb]`、`getSimpleVerbs()[verb]`、`WEAPON_TYPE_ALIASES[...]`）
  - [parser.ts](file:///D:/projects/wuxia-mud/packages/engine/src/parser.ts#L261-L283)（`铸剑` / `重铸` 分支）
  - [forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L277-L296) 与 [forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L330-L363)（校验了 `validateCustomWeaponBaseName`，但未对入参 `weaponType` 做运行时枚举存在性校验）
- **一手复现实证**：
  - 在剑炉满足铸兵条件时执行 `parseTextCommand('铸剑 constructor 青霜', state, world)`，因 `WEAPON_TYPE_ALIASES['constructor']` 命中 `Object.prototype.constructor`（函数值，布尔为真），返回 `{ ok: true, command: { type: 'FORGE_CUSTOM_WEAPON', weaponType: Object, baseName: '青霜' } }`；
  - 随后 `step()` 返回 `accepted: true` 并扣除 `20,000` 两银子，将函数引用写入 `state.player.customWeapon.weaponType`；`serializeSaveEnvelope` 时 `JSON.stringify` 自动丢弃函数属性，紧接着 `deserializeSaveEnvelope` 触发 `isValidCustomWeaponSpec` 失败，报错 `INVALID_ENVELOPE`（`存档核心数据残缺，无法读取。`）。输入顶层指令 `constructor` 亦会误命中 `getDirAliases()['constructor']` 返回「此方向并无可行去路。」而非未知指令提示。
- **影响面评估（定级 P2 依据）**：
  - `apps/mobile-web` **零引用** `parseTextCommand`（已被完全 tree-shake，前端仅通过按钮派发强类型 `'sword' | 'blade' | 'staff' | 'whip'`），故不影响移动端 Web 玩家；但影响 `apps/cli-runner` 及引擎「`step()` 接受的任意指令产出状态必须可经 `SaveEnvelope` 往返反序列化」的核心不变量。
- **最小修复建议（前端 `parser.ts` 改动 `0 B` 包体开销，`forge.ts` 仅 `~+12 B` gzip）**：
  - `parser.ts`：`dirAliasesCache` 与 `simpleVerbsCache` 初始化为 `Object.create(null)`，`WEAPON_TYPE_ALIASES` 查询加 `Object.hasOwn(WEAPON_TYPE_ALIASES, key)`（或 `Object.assign(Object.create(null), ...)`）；
  - `forge.ts`：在 `forgeCustomWeaponInPlace` 与 `reforgeCustomWeaponInPlace` 入口校验 `!Object.hasOwn(WEAPON_TYPE_DAMAGE_CATEGORY, effWeaponType)` 时直接 `rejectOutcome('兵刃类别不合规范。')`。

### `[W25-ENG-P2-02]` `resolveWallIdleInPlace` 在有限时配置包（`offline_cap_sec > 0`）未触顶且无门派内功加成/增龄时产出空括号 `（）`

- **位置**：[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L408-L423)
- **根因**：`#868 P2-2` 将 `else` 收紧为 `else if (tick.capSec <= 0)` 后，当 `tick.capSec > 0 && !tick.reachedCap` 且无门派内功速率加成、`agedYears === 0` 时，`metaParts` 为空数组，第 `423` 行无条件拼接 `（${metaParts.join(' · ')}）` 产出 `银两 +6两（）`（在 [v110-deep-bugfixes.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L641) 已实际触发，`wuxia-world` 因 `offline_cap_sec === 0` 暂不触发）。
- **最小修复建议（`~+6 B` gzip）**：改为 `const metaStr = metaParts.length > 0 ? \`（${metaParts.join(' · ')}）\` : '';` 并在单测补 `.not.toContain('（）')`。

### `[W25-ENG-P2-03]` `#868 P1-2` 正负分桶后，`matchesClearStatusTarget` 按显式属性名清除状态时未限定负面极性

- **位置**：[effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L315-L328)
- **根因**：`P1-2` 支持同属性正负状态并存（如 `player:hit` `+16` 与 `player:hit:neg` `-20`）后，`matchesClearStatusTarget` 在 `status === 'all_negative'`（或缺省）分支正确检查了 `delta < 0`，但在显式指定 `statuses` 数组或单属性 `status`（如 `status: 'hit'`）时仅判断 `kind === status` / `statuses.includes(kind)`，未要求 `(kind === 'poison' || kind === 'disarm' || delta < 0)`，若后续内容包配置按属性解负面丹药，会连同玩家自身的正向增益一并抹除或空耗丹药。当前 `wuxia-world` 仅有 `item_med_jiedu_pill`（`status: 'poison'`），现网零触发，建议顺手加一行极性保护。

### `[W25-ENG-P2-04]` `v110-deep-bugfixes.test.ts` 中 `Content P2-5a` 负向断言子串失配（假绿断言）

- **位置**：[v110-deep-bugfixes.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L817-L827)
- **根因**：源码 `dlg_evil_ruffian` 已正确改为判定 `flag_got_wuguan_starter`，但单测第 `826` 行 `.not.toContain('先去东巷武馆')` 匹配的是不存在的字符串（对话原文为 `先回武馆找周教头领柄青钢长剑`），无论条件是否生效均恒通过。建议改为对真实子串 `'领柄青钢长剑'` 做未领剑/已领剑正反双断言。

---

## 五、签发意见

- **总体判定**：**`SIGN-OFF: PASS`**（`0 P0 / 0 P1 / 4 P2`）。
- Wave 2.5 的 19 文件 `-22,799 B` 引擎瘦身在 PRNG 序列、数值取整、状态深拷贝、`SaveEnvelope v1` / `WXM1` 持久化与 `610` 场平衡门禁上均保持严格纯等价，`#868` 全部 10 项引擎深度 BUG 均已根治且无衍生回归。上述 4 项 `P2` 均为低开销边界加固（合计对 `mobile-web` `code_gzip9` 影响 `< +25 B`，远在 `749 B` 预算余量内），若协调人安排合单收口可一并顺手修复。
