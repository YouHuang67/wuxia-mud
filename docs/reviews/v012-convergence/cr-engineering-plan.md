# `v0.1.2` 第一性原理资源与挂机大收敛 · 独立工程、源码对齐、数学防套利与包体审查报告（Round 1）

- **审查员**：`cr-engineering`（`Gemini Carbon (High)`）
- **关联 `/ws` 任务**：`20261229_first_principles_convergence`
- **审查基准**：
  - 支柱一（`@resource-architect`）：[v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md)（`50,365 B`）
  - 支柱二（`@mobile-architect`）：[v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md)（`52,562 B`）
  - 一手核对源码、内容与构建产物：[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts)、[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts)、[batch.ts](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)、[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts)、[storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts)、[App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx)、[CharacterCreateView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx)、[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx)、[session.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/src/session.ts)、[naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml)、[maps.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml)、[npcs.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/npcs.yaml)、现网 `apps/mobile-web/dist-pwa/assets/*` 及全仓 18 个单测/金回放/视口冒烟文件。
- **Round 1 结论摘要**：**`CONDITIONAL HOLD`（共发现 `P0 = 2`, `P1 = 2`, `P2 = 2`）**。两份方案在五元正交资源收敛、`GameState` 零系统时钟确定性（`RESOLVE_IDLE { elapsedSec }` + `SaveEnvelope.extensions` + `wuxia_auto_meta_v1`）、以及全屏减法释放 GNU `gzip -9` 包体预算的方向上高度自洽；但经真实源码逐行走查与数值推演，存在 **2 处 `P0` 级数学套利/实机死锁缺陷** 与 **2 处 `P1` 级状态机双领收益/漏列编译测试断点**，须在进入 Wave 1 编码前闭环修订。

---

## 一、Round 1 问题总表

| 编号 | 级别 | 责任作者 | 核心问题定位 |
|---|---|---|---|
| **CONV-PLAN-E-01** | **`P0 阻塞`** | `@resource-architect`、`@mobile-architect` | `grantSparMasteryInPlace`（`[切磋喂招]`）单场奖励高达 `1 小时` 离屏潜能当量且配合 `preSpar` 满复无冷却，形成 **6 秒零成本无限宏刷漏洞（`~600x` 挂机速率 / `~20x` 生死决斗效率）**，直接废死 `[演武专练]` 与 `[潜能研习]`；且 `c.round >= 2` 防秒杀锁存在第 2 次点击即达标的回合计数盲区 |
| **CONV-PLAN-E-02** | **`P0 阻塞`** | `@resource-architect`、`@mobile-architect` | **`potential === 0` 实机软锁 + `MEDITATE_FP` 协议缺 `mode` 参数 + `stepBatch` 单测语义断裂**：① `anping_demo` 总潜能有限（`~155` 点且无刷新怪），`[请教·一键学满]` 一键抽干潜能至 `0` 后，方案 3A 下玩家连筑基 `maxfp: 0 -> 50`、`fp -> maxfp` 免费回内（当 `maxfp < fullFp` 时）及 `[演武专练]` 全部锁死；② `{ type: 'MEDITATE_FP' }` 无 `mode` 字段无法区分 `[打坐冲关·2x]`、`[潜能凝气·1x]` 与野外免费 `[调息回内]`（野外点打坐会误烧 `1.0x` 潜能）；③ 单步直冲 `fullFp` 会直接击穿 `conditions-effects-guards.test.ts#L213` 与 `v011-mechanics-and-clarity.test.ts#L380-L389` |
| **CONV-PLAN-E-03** | **`P1 重要缺口`** | `@mobile-architect`、`@resource-architect` | **`RESOLVE_IDLE` + `wuxia_auto_meta_v1` 状态机存在「前台活跃游玩 + 切屏 1 秒双领 100% 离线潜能」漏洞与 3 处迁移边界缺口**：① 前台持续操作未刷新 `idleAnchorMs` 导致活跃游玩时长被重复算作离屏挂机；② `startNewGame` 与 `v0.1.0/v0.1.1` 旧档（无 `extensions.idleAnchorMs`，或含非空 `offlineSession`）首次锚点初始化未防双倍结算；③ `r=0` 时产出 `1` 点潜能需 `100s`（`fast`）/ `164s`（`classic`），与 UI 文案“满 1 分钟”及 `60s` 单测口径冲突 |
| **CONV-PLAN-E-04** | **`P1 重要缺口`** | `@mobile-architect` | **死代码清理与测试冲击面漏列 6 处真实编译/单测断点**：① `anping-demo-integration.test.ts#L16` `sectsMeta.length >= 8`（删茅山/万兽后变 `7` 必红）；② `apps/cli-runner/src/session.ts#L537` `'meditate_mp'` 类型硬引用致 `typecheck` 失败；③ `packages/engine/src/queries.ts#L872,#L968` `selectRestMenuPreview` 调用已删 `validateOfflineStart` 未入改动表；④ `RESOLVE_IDLE` 未显式清零 `next.offlineSession = null` 致旧档无限重复折算；⑤ `conditions-effects-guards.test.ts#L222-L229` `thirst_low` 断言漏列；⑥ `SKILL_SLOTS` 删 `magic` 未声明严禁触碰 `save.ts#L193` `REQUIRED_SKILL_SLOTS` |
| **CONV-PLAN-E-05** | **`P2 建议优化`** | `@resource-architect`、`@mobile-architect` | `STUDY_POT_SKILL` 与 `AUTO_RECOVER` 在 `parser.ts` / `cli-runner` 的同构指令映射、内部循环上限守卫（`<= 20,000` 步）及单条 `recentLogs` 写入上限需显式锁定 |
| **CONV-PLAN-E-06** | **`P2 建议优化`** | `@mobile-architect` | 包体账本真机编译产物 GNU `gzip -9 -c` 一手实测核验（现网 `153,584 B` 仅余 `16 B`，实测仅删 4 块核心死代码即省 `-1,570 B`）及 `localStorage` 异常兜底 / Tree-shaking 导出清理守卫 |

---

## 二、逐项证据、数学推导与可验证验收标准

### `[CONV-PLAN-E-01]` `[P0 阻塞]` `grantSparMasteryInPlace` 6 秒零成本无限刷招式套利洞与 `c.round >= 2` 回合盲区
- **责任作者**：`@resource-architect`（主责公式与冷却锁）、`@mobile-architect`（同步 `U3` ④ 规则说明）
- **一手源码与数学证据**：
  1. 在 [v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md) §2.3（`U3` ④）中，单场切磋获胜奖励被设为 **`P_spar = max(45, potPerHour(r_eff))`**（即 **1 场切磋 = 整整 1 小时离屏挂机潜能当量**：初入江湖 `45` 潜当量、宗师 `1,254` 潜当量），且无任何按 NPC 或虚拟时钟的领悟冷却。
  2. 结合 `U2`（`preSpar` 战后精确回写 `hp / maxhp / fp` 至战前 100% 满状态）与 [combat.ts#L675-L700](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L675-L700)：切磋 **零潜能消耗、零气血内伤损耗、零内力净耗、零伤药消耗、零跑图复活等待、零重开冷却**，仅推进 `post_combat_sec = 30s` 虚拟时间（`consumeSurvival: false`）。
  3. 在 `combatSpeed = 'instant'`（瞬出）下，玩家站在任意同阶可切磋师长/同门面前（如 `周教头` `compositeScore = 22`，或 M1 各派师兄，满足 Lock #3 `npcScore >= floor(playerScore * 0.6)`），**每 5~6 秒即可完成 1 场切磋（每分钟 10 场 = 每小时 600 场）**：
     - 实测刷取速率高达 **`600 x potPerHour` / 真实小时**（离屏挂机的 **`600` 倍**！）；
     - 支柱一 §2.2 测算手动生死决斗为 `45` 场/小时（含跑图、疗伤、刷新），而原地无损连点 `[切磋]` 高达 `600` 场/小时且单场给 `1.50x ~ 1.85x` 决斗收益，**实际效率高达生死决斗的 `~20 ~ 25` 倍**！一旦身边有同阶 `can_spar: true` NPC，所有外功/轻功/招架的 **`[演武专练 · 1.5倍效]` 与 `[潜能研习 · 通用1倍]` 将立刻沦为 100% 死按钮**，直接违背支柱一 §2.1 第一条“反死按钮陷阱”铁律。
  4. **回合计数源码盲区**：在 [combat.ts#L804-L841](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L804-L841) 与 [combat.ts#L918-L924](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L918-L924) 中，`c.round` 初始为 `1`，若敌方先手（`!playerFirst`），开局敌方已在 `round = 1` 出招；随后玩家第 1 次点击出招未击倒对手后 `advanceRoundBookkeeping` 将 `c.round` 增至 `2`，玩家**仅点第 2 下**（耗时 `< 2s`）击倒对手即满足 `c.round >= 2` 领走 1 小时挂机当量。
- **修改建议与验收标准**：
  1. **回调单场基准当量 `P_spar` 至合理区间**：将 `P_spar` 下调为 **`Math.max(12, Math.round(potPerHour(r_eff) * 0.25))`**（单场约合 **15 分钟**离屏挂机当量：`r=0` 为 `12`、`r=6` 为 `33`、`r=12` 为 `86`、`r=24` 为 `314`，在初中期仍高于单场决斗的通用潜能产出，且 `3~5` 场正常切磋即可将入门招式从 `5` 级推至 `9~10` 级）。
  2. **引入纯虚拟时钟确定性同人拆招领悟冷却（零系统时钟、零升版）**：在 `state.vars`（`GameState.vars: Record<string, number>`，`SaveEnvelope v1` 原生已有）记录 `spar_cd_<npcId> = state.virtualTimeSec + 300`（`1` 时辰 = `300s` 虚拟时间；仅在实际发放了喂招熟练度时写入）。冷却期内再次战胜同一 NPC 仍正常结算切磋胜负，但提示 `「你刚拆解过【${npc.name}】的路数，短期连战难有新悟（历练片刻或换人切磋方可再进益）。」` 且不重复发熟练度——正常穿插探索/跑图/打坐/决斗或找不同同门切磋完全无感，原地连点宏刷被 100% 物理截断。
  3. **收紧秒杀锁**：将 Lock #2 改为 **`c.round >= 3`**（确保双方至少真实拆招往返 2~3 合，杜绝 2 下秒杀刷熟练度）。

---

### `[CONV-PLAN-E-02]` `[P0 阻塞]` `potential === 0` 实机软锁、`MEDITATE_FP` 缺 `mode` 致野外免费回内失效与 `stepBatch` 原子步进冲突
- **责任作者**：`@resource-architect`、`@mobile-architect`
- **一手源码与实机链路证据**：
  1. **`anping_demo` 实机 `potential === 0` 死锁证明**：
     - 核查现网 [npcs.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/npcs.yaml)：全图仅有 `周教头`（`killable: false, pot_reward: 0`，`260 HP / 220 FP / 25级清风剑法`）与 `疤面恶徒`（`killable: true, pot_reward: 30`，劈杀后永久死亡，**全图无任何可刷新潜能怪**）。新手开局可获总潜能上限仅为 `100（初始）+ 30（木牌）+ ~25~30（恶徒）= ~155~160 点`。
     - 核查 [cultivation.ts#L174](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L174)：`读书识字`（`slot_category === 'knowledge'`）不受 `exp` 门槛限制，加之 5 门基本功与 2 门武馆武学均可请教；支柱二删去粒度切换并将 `[请教]` 改为 **`[请教 · 一键学满]`（`until_stop, maxSteps: 5000`）** 后，玩家在周教头处点 3~4 下 `[请教]` 就会把 `player.potential` **瞬间抽干至 `0`**！
     - 此时在方案 3A（`MEDITATE_FP` 破境耗潜能）+ `PRACTICE_SKILL` 耗潜能下：若玩家先请教后打坐（极其常见的新手顺序），此时 `potential === 0` 且 `maxfp === 0`——**`[打坐冲关]` 因“潜能不足”置灰、`[演武专练]` 因“潜能不足”置灰、`maxfp = 0` 连 `流云急刺` 都放不出且根本打不过 `260 HP / 220 FP` 的周教头拿喂招**，玩家在 `v0.1.2` 现网 Demo 中陷入 **100% 无事可做的硬死锁（只能被迫关游戏等离屏挂机）**！
  2. **`maxfp < fullFp` 时免费回内（`fp -> maxfp`）被锁死 & 野外打坐误烧 `1.0x` 潜能**：
     - 两份文档规定：仅当 `maxfp >= fullFp && fp < maxfp` 时，`[休整]` 按钮才切为 `0` 潜能 `[调息回内]`；而当 `maxfp < fullFp` 时，安全区无伤显示 `[打坐冲关·2x]`，**非安全区（如 [maps.yaml#L73](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml#L73) `北郊林道` `safe_zone: false`）或带内伤时同一按钮直接变为 `[潜能凝气·1x]`，且底层统一发无参 `{ type: 'MEDITATE_FP' }`**！
     - 这产生两个严重后果：
       - **后果 A**：当 `maxfp = 50 < fullFp = 120`、`fp = 10/50` 且 **`potential === 0`** 时，`MEDITATE_FP` 因 `potential < 1` 直接拒绝，玩家连 **`0` 潜能把当前内力从 `10` 回满到 `50`（`fp -> maxfp`）都被剥夺**！
       - **后果 B**：玩家在 `北郊林道`（`safe_zone: false`）战后 `fp = 10/50`（`maxfp = 50 < fullFp = 120`，身怀 `30` 潜能），只想免费打坐回满 `50` 点内力再战，点下 `[休整]` 唯一的内力按钮却**被迫以亏本的 `1.0x` 倍率烧掉宝贵潜能去冲 `maxfp`**！
  3. **单步 `O(1)` 直冲 `fullFp` 击穿既有 `stepBatch` 单测契约**：
     - 核查 [conditions-effects-guards.test.ts#L207-L214](file:///D:/projects/wuxia-mud/packages/engine/tests/conditions-effects-guards.test.ts#L207-L214)（`stepBatch(s, { kind: 'meditate_fp', granularity: 'until_stop', maxSteps: 2 })` 断言 `expect(bMedFp.executedSteps).toBe(2)`）、[v011-mechanics-and-clarity.test.ts#L371-L390](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L371-L390)（断言 `batchMed.executedSteps === 10`）及 [cli-golden-replay.test.ts#L119](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L119)（`打坐 12`）：若单次 `step(s, { type: 'MEDITATE_FP' })` 直接一步跳满 `fullFp`，则 `stepBatch` 第 2 步立即触发“已达修为瓶颈”被拒，`executedSteps` 变为 `1`，上述测试全部爆红（且支柱二 §四完全漏列这几处断言冲突！）。
- **修改建议与验收标准**：
  1. **强烈建议将「方案 3B 增强版（安全无伤 `[打坐冲关]` 免潜能耗虚拟时辰 + 任意险地/带伤 `[潜能凝气]` 耗潜能 `O(1)` 免时辰破境）」设为默认推荐项**（或在方案 3A 下强制增加 `maxfp < 60` 初阶筑基免潜能保底）：
     - 若采用 **方案 3B + `[潜能凝气]`**：安全无伤 `[打坐冲关]` `0` 潜能（推进 `30s/+1 maxfp` 虚拟时间与年岁），100% 保留《英雄坛说》“潜能请教学艺用尽后，正好打坐筑基炼气”的经典节奏，**彻底根除 `anping_demo` `potential === 0` 软锁**；同时保留 `[潜能凝气]`（`{ type: 'MEDITATE_FP', mode: 'condense' }`，`1` 潜能 `-> +3 maxfp`，不限安全区/内伤、`0s` 虚拟时间不增寿），依然让挂机通用潜能覆盖内力上限环节！
     - 若坚持保留 **方案 3A** 为备选/默认：必须明确规定 ① `potential === 0 && fp < maxfp`（无论 `maxfp` 是否小于 `fullFp`）时自动回退为 **`0` 潜能 `[调息回内]`（`fp -> maxfp`）**，永不锁死回内；② 解决 `anping_demo` 潜能耗尽后 `maxfp = 0` 的筑基死锁（如首重内力 `maxfp < 50` 免潜能筑基，或周教头切磋不论胜负首场指点赠筑基内力/潜能）。
  2. **为 `MEDITATE_FP` 增加显式可选 `mode?: 'breakthrough' | 'condense' | 'refill'` 参数**：
     - `'refill'`：永免潜能，仅将 `fp` 补满至 `maxfp`（推进 `meditate_fill_only_sec`）；当玩家处于非安全区/带内伤且 `fp < maxfp` 时，`[休整]` 优先允许 `0` 潜能回满当前 `fp`，绝不未经区分强烧 `1.0x` 潜能；
     - `'breakthrough'`（默认，兼容 CLI `打坐`）：安全无伤专项破境；**保持引擎单步 `step({ type: 'MEDITATE_FP' })` 为单次破境原子步**（例如每次破境 `+1` 或 `+4 maxfp`），前端按钮通过 `runInstantBatch({ kind: 'meditate_fp', maxSteps: 5000 })`（内存中同步 `< 2ms` 跑完、仅写 1 条 `recentLogs`）实现玩家体感一键直冲 `fullFp`，同时完美兼容 `stepBatch(maxSteps: 2 / 10 / 12)` 步进契约！
     - `'condense'`：通用潜能一键凝气破境（`0s` 虚拟时间，不限安全区与内伤）。

---

### `[CONV-PLAN-E-03]` `[P1 重要缺口]` `RESOLVE_IDLE` + `wuxia_auto_meta_v1` 前台双领漏洞与旧档迁移/60s 文案边界
- **责任作者**：`@mobile-architect`（主责 `gameStore.ts` 生命周期）、`@resource-architect`（同步支柱一 §3.2 状态机）
- **一手源码与状态机走查证据**：
  1. **「前台活跃游玩 1 小时 + 切屏 5 秒 = 额外白领 1 小时离线潜能」双领漏洞**：
     - 核查支柱一 §3.2 与支柱二 §2.5：两文仅规定了“达标结算后 `anchorMs += usedSec * 1000`”以及“`hidden / pagehide` 绝不重置 `anchorMs`”，**却遗漏了“玩家在前台持续活跃操作（`dispatchCommand` / `runInstantBatch`）期间如何更新 `idleAnchorMs`”**！
     - 按当前文档逐字执行：玩家 `12:00:00` 开局（`anchorMs = 12:00:00`），在前台连续手动刷怪跑图 1 小时至 `13:00:00`（期间未触发 `visibilitychange`），`13:00:00` 切到微信 5 秒、`13:00:05` 切回——`nowMs - anchorMs = 3,605s`，系统会在玩家已拿满 1 小时手动收益的基础上，**再全额白送 1 小时“离屏挂机”潜能**（甚至每 65 秒切屏 1 秒即可 100% 双领离线+手动双份产出）！
  2. **`startNewGame` 与 `v0.1.0 / v0.1.1` 旧档首次加载锚点竞态**：
     - 核查 [gameStore.ts#L600-L658](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L600-L658) 与 [gameStore.ts#L718-L745](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L718-L745)：
       - 玩家重开新档 `startNewGame` 时，若未在 `persistAutoSave` 前强制覆盖 `wuxia_auto_meta_v1.anchorMs = nowMs`，新角色会继承上一角色残留在 `localStorage` 中的旧 `anchorMs` 冒领 8 小时潜能；
       - `v0.1.0 / v0.1.1` 既有 `auto` 存档的 `envelope.extensions` 为 `{}`（无 `idleAnchorMs`）：若该旧档同时带非空 `state.offlineSession`，一次性折算完旧 `offlineSession` 后，**必须将 `idleAnchorMs` 置为 `nowMs`**（绝不可再用 `Date.parse(envelope.saved_at)` 二次结算！）；若 `offlineSession === null` 且无 `extensions.idleAnchorMs`，须明确规定回退规则（取有效的 `Date.parse(envelope.saved_at)` 或 `nowMs`，且对 `NaN` / 未来时间戳安全回退至 `nowMs`）。
  3. **`r = 0` 新手期 `60s` 门槛与“满 1 分钟”文案/测试错位**：
     - 按支柱一 §3.1 公式：`r = 0` 时 `fast` 模式 `potPerHour = 36`（产出 `1` 点潜能需 **`100s`**），`classic` 模式 `potPerHour = 22`（产出 `1` 点潜能需 **`164s`**）。
     - 若玩家或单测（支柱二 §四 `v011-clarity-and-rest.test.tsx` 规划项 `>=60s 自动流式结算 1 条摘要`）在 `r = 0` 离屏 `65s` 归来：`cappedSec = 65 >= 60`，但 `deltaPot = floor(65 * 36 / 3600) = 0`，不满足 `deltaPot >= 1`，此时**不会弹出结算摘要**（零头保留至满 `100s`）。`[休整]` 静态文案写“离屏满 1 分钟自动历练攒潜能”易被误判为 Bug。
- **修改建议与验收标准**：
  1. **补齐前台活跃操作锚点刷新状态机（4 条完备不变量）**：
     - **前台指令前检与刷新**：玩家在前台触发任意非只读游戏行动（`dispatchCommand` 除 `RESOLVE_IDLE` 外，或 `runInstantBatch`）时：
       - 若当前 `activeCombat === null && activeDialogue === null` 且 `nowMs - idleAnchorMs >= 60_000`（例如桌面端挂着开页签发呆 2 小时后直接点击移动，未触发 `visibilitychange`），**先自动结算一次 `RESOLVE_IDLE`** 并累加 `idleAnchorMs += usedSec * 1000`；
       - 随后在本次前台行动落盘时，将 `idleAnchorMs` 刷新为 `nowMs`（表明此刻玩家正在前台活跃操作，杜绝“前台打怪 1 小时 + 切屏 1 秒双领离线收益”）；
     - **纯切屏暗中观察不丢秒**：`visibilitychange -> hidden` 与 `pagehide` 仅 `flush` 待写存档（写入当前内存中的 `idleAnchorMs`，**绝不改写为 `nowMs`**）；`visibilitychange -> visible` 时若 `< 60s` 或 `deltaPot === 0` 且玩家未点击任何操作就再次锁屏，`idleAnchorMs` 原封不动保留，彻底兼顾“零前台双领”与“零切屏吞秒”！
     - **战斗冻结与对话延后闭环**：战斗中不结算，战斗结束（`activeCombat` 由非空变 `null`）时置 `idleAnchorMs = nowMs`；对话中挂机切回暂缓结算且不刷新 `idleAnchorMs`，待对话结束（`activeDialogue` 由非空变 `null`）瞬间立即补结该段离线潜能后再置 `idleAnchorMs = nowMs`。
  2. **明确 `enterPlayingWithState` 4 类来源的 `idleAnchorMs` 初始化表**：
     - `'new_game' | 'manual_slot' | 'external_import'`：一律强制重置 `idleAnchorMs = nowMs` 并覆写 `wuxia_auto_meta_v1`；
     - `'auto_slot'`：若触发了旧 `offlineSession` 一次性迁移结算，则结算后置 `idleAnchorMs = nowMs`；否则取 `max(envelope.extensions.idleAnchorMs ?? validSavedAtMs ?? nowMs, localMetaMatchAnchorMs)`（非法/缺失一律兜底 `nowMs`）。
  3. **修正文案与单测时间跨度**：将 `[休整]` 静态提示微调为 `离屏自动历练攒潜能（单次封顶 8 小时，不耗食水不增寿）`；单测校验 `r = 0` 归来结算摘要时推进墙钟 `>= 120_000 ms`（或测试 `< 60s` / `< 1 pot` 保留余数至下一段满 `100s` 精准产出 `1` 点潜能）。

---

### `[CONV-PLAN-E-04]` `[P1 重要缺口]` 全仓死代码清理与测试冲击面漏列 6 处真实源码/单测断点
- **责任作者**：`@mobile-architect`
- **一手核验漏项清单（直接按现表施工将导致 `pnpm typecheck` 与 `pnpm test` 失败）**：
  1. **[anping-demo-integration.test.ts#L16](file:///D:/projects/wuxia-mud/packages/engine/tests/anping-demo-integration.test.ts#L16)**：现网第 16 行硬断言 `expect(reg.sectsMeta.length).toBeGreaterThanOrEqual(8);`。从 `naming.yaml#L86-L110` 删除 `sect_wanshou` 与 `sect_tianshi` 后，`reg.sectsMeta.length` 从 `9` 降至 **`7`**，该断言必挂（支柱二 §四第 6 行仅列了 `#L42-L45` 老水井，漏列 `#L16`）。
  2. **[apps/cli-runner/src/session.ts#L537](file:///D:/projects/wuxia-mud/apps/cli-runner/src/session.ts#L537)**：`runBatchCultivation` 显式声明 `kind: 'learn' | 'practice' | 'meditate_fp' | 'meditate_mp'` 并透传给 `createBatchStepper`。当 `protocol-types.ts` 从 `BatchKind` 移除 `'meditate_mp'` 后，`@wuxia/cli-runner` 将直接触发 TypeScript 编译报错（支柱二未将 `apps/cli-runner/src/session.ts` 与 `renderer.ts` 列入代码改动清单）。
  3. **[packages/engine/src/queries.ts#L865-L1010](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L865-L1010)**：`selectRestMenuPreview` 直接调用了待删除的 `validateOfflineStart`（`#L969`）并读取 `state.offlineSession`（`#L872`）组装 `RestMenuPreviewVM`（含 `inhale / heal / offline`），且 `selectSkillsTextList` 负责计算 `sk.canPractice` / `practiceBlockedReason`（需同步纳入 `potential >= 1` 或双轨状态）。支柱二全文未列出 `packages/engine/src/queries.ts` 的同步重构项。
  4. **旧 `offlineSession` 一次性平滑迁移的幂等清零漏洞**：支柱二 §2.5 承诺保留 `SaveEnvelope v1` 旧档非空 `offlineSession` 读档折算为 `RESOLVE_IDLE` 并保留 `v011-clarity-and-rest.test.tsx#L299`（`V11-W2-D-01`）单测。为此：
     - **不得删除** `state-types.ts#L145`（`offlineSession: OfflineSessionState | null`）、`state-utils.ts#L65`、`engine.ts#L169` 与 `save.ts#L228-L236,#L371`（`isValidOfflineSession`）；
     - **`engine.ts` 处理 `RESOLVE_IDLE` 时必须显式执行 `next.offlineSession = null`**（否则旧档折算后 `workingState.offlineSession` 仍非空，每次刷新都会重复白领一次旧闭关时长！）。
  5. **[conditions-effects-guards.test.ts#L198-L230](file:///D:/projects/wuxia-mud/packages/engine/tests/conditions-effects-guards.test.ts#L198-L230) 与 [v011-mechanics-and-clarity.test.ts#L371-L390,#L635-L645](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L371-L390) 漏列受影响断言**：
     - `conditions-effects-guards.test.ts#L222-L229` 断言 `expect(bThirst.stoppedBy).toBe('thirst_low')`（删去 `batch.ts` 食水中断后必红，支柱二 §四第 3 行漏列）；且 `#L198` `practice` 批处理须确保测试前置 `s.player.potential >= 1`；
     - `v011-mechanics-and-clarity.test.ts#L371-L390`（`蓄力冲关 / 破境需 120` 文案与 `executedSteps === 10`）及 `#L635-L645`（`RESOLVE_OFFLINE` `NaN/Infinity` 守卫，须迁移为 `RESOLVE_IDLE` 非法 `elapsedSec` 守卫测试）。
  6. **前端隐藏 `magic` 槽位与底层存档 Schema 边界隔离**：`PureTextOverlaySheet.tsx#L96` 的 `SKILL_SLOTS` 移除 `['magic', '法术']` 安全可行，但须在方案中明确标注 **严禁修改 `SkillSlotKey`、`PlayerState.equippedSkills.magic` 及 [save.ts#L193](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L193) `REQUIRED_SKILL_SLOTS`**，确保 `SaveEnvelope v1` 与 `WXM1` 100% 兼容。此外，核查 [cultivation-clock-replay.test.ts#L82](file:///D:/projects/wuxia-mud/packages/engine/tests/cultivation-clock-replay.test.ts#L82) 删除 `#L73-L80` `medMp` 后须将 `s = medMp.nextState` 改为 `s = med.nextState`。
- **修改建议与验收标准**：
  - 在支柱二 §2.3–2.7 与 §四冲击面总表中补齐上述 6 处精确文件行号与处置契约，确保 Wave 1 / Wave 2 按表施工零遗漏、`typecheck` 与全套测试一次通过。

---

### `[CONV-PLAN-E-05]` `[P2 建议优化]` `STUDY_POT_SKILL` / `AUTO_RECOVER` 的 CLI 同构指令、循环上界与日志降噪契约
- **责任作者**：`@resource-architect`、`@mobile-architect`
- **具体依据与建议**：
  1. `STUDY_POT_SKILL` 在引擎内执行一键循环推进时，必须在函数内设硬性步数熔断上界（如 `const MAX_STUDY_TICKS = 20_000`），且**整次调用至多向 `state.recentLogs` 写入 `1` 条汇总日志**（严守 `AUD-03` 批处理日志防膨胀规范，避免刷爆存档体积与 `WXM1` 编码前状态对象）。
  2. 为保持 Web 与 `@wuxia/cli-runner` 纯文本同构：`parser.ts` 与 `apps/cli-runner/src/renderer.ts` 帮助表在移除 `冥思`、`闭关`、`出关` 的同时，应同步加入 `调息`（映射 `AUTO_RECOVER`）与 `研习 <武学>`（映射 `STUDY_POT_SKILL`）。

---

### `[CONV-PLAN-E-06]` `[P2 建议优化]` `dist-pwa/assets` GNU `gzip -9` 实测字节核验与 `localStorage` 容错守卫
- **责任作者**：`@mobile-architect`
- **一手实测包体数据与工程建议**：
  1. **真机产物 GNU `gzip -9 -c` 实测**：现网 `dist-pwa/assets/index-n8EyBhwo.css`（`3,032 B` payload）+ `index-wk10QVa1.js`（`466,290 B` raw / `150,515 B` payload）+ 文件名头（`37 B`）合计 **`153,584 B`**（距 `153,600 B` 硬红线仅余 `16 B`）。在 WSL 下对现网真实 `index-wk10QVa1.js` 仅剥离 4 块连续死代码并执行真实 GNU `gzip -9 -c` 实测：
     - `resolveOfflineSession`：`-3,287 B` minified -> **`-847 B` GNU `gzip -9`**
     - `meditateMpInPlace`：`-2,210 B` minified -> **`-370 B` GNU `gzip -9`**
     - `PureTextOverlaySheet` `静修与闭关` 重复块：`-956 B` minified -> **`-208 B` GNU `gzip -9`**
     - `ContextQuickTextRow` `offline-seclusion-bar`：`-438 B` minified -> **`-111 B` GNU `gzip -9`**
     - **仅此 4 块已实省 `-1,570 B` GNU `gzip -9`**；叠加上 `validateOfflineStart`、`naming.yaml` 茅山/万兽条目、粒度选择器、顶栏食水/法力分支与 `recoverHp/healInjury` 合并，支柱二 §3.1 预测的 `-2,180 ~ -2,810 B` 缩减量具备坚实的一手字节支撑，终版预测 `~152.3 ~ 153.0 KiB < 153,600 B` 可靠成立。
  2. **两项施工守卫**：
     - **Tree-shaking 彻底清理**：删除旧函数时须同步从 `packages/engine/src/index.ts` 及组件导出中移除 `validateOfflineStart`、`resolveOfflineSession`、`meditateMpInPlace`、`recoverHpOutOfCombatInPlace`、`healInjuryOutOfCombatInPlace` 与 `BATCH_GRANULARITY_OPTIONS`，防止因 barrel export 残留阻碍 Rollup 摇树优化；
     - **`localStorage` 沙箱容错**：在 Android WebView 无痕/受限存储环境下读写 `wuxia_auto_meta_v1` 可能抛出 `SecurityError` 或 `QuotaExceededError`，必须包裹 `try / catch` 并平滑退化至内存态 `idleAnchorMs` + `SaveEnvelope.extensions.idleAnchorMs`，严禁阻塞同步 `dispatchCommand`。

---

## 三、审查卫生自检

- **业务代码与配置零触碰**：仅新增本审查报告 `docs/reviews/v012-convergence/cr-engineering-plan.md`，未修改 `packages/`、`apps/`、`content/`、`scripts/`、`docs/plans/`、`refs/` 或 `workspace/` 下任何文件；未执行任何 Git 写操作。
- **编码与格式**：`UTF-8 (no BOM)`、`LF (CR = 0)`、`Emoji = 0`。

---

## 四、CR Round 2 独立复核与终审签收（`SIGN-OFF: PASS`）

- **复核对象**：
  - 支柱一修订版：[v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md)（`58,006 B / 329 行`，实测 `BOM = False, CR = 0, Emoji = 0`，`32/32` 文件与行号锚点有效）
  - 支柱二修订版：[v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md)（`63,609 B / 289 行`，实测 `BOM = False, CR = 0, Emoji = 0`，`67/67` 文件与行号锚点有效，`0` 残留公式腔标签）
- **Round 1 全部 6 项工程发现逐项复核状态（`6/6 CLOSED`）**：
  1. **`CONV-PLAN-E-01` [`P0` -> `CLOSED`]**：`grantSparMasteryInPlace` 单场胜出当量已回调至 `P_spar = max(12, round(0.25 * potPerHour(r_eff)))`（15 分钟挂机当量），新增纯虚拟时钟同人领悟冷却 `state.vars['spar_cd_' + npc.id] = state.virtualTimeSec + 300`（零系统时钟、零 `SaveEnvelope v1` 升版），秒杀锁收紧为 `c.round >= 3`；同时增设师长/前辈撑满 `>= 3` 合惜败得 `50%` 心得、`playerComposite <= 6` 平滑下限 `enemyComposite >= 1` 与切磋内力门槛 `effLv * 5`。经独立手算复核支柱一 §2.3 新四阶段对账表全部单元格（`r = 0/6/12/24` 均进 `12/13/15/20`、胜出 `144/598/1,650/6,280`、惜败 `108/299/825/3,140`），算术 100% 精确无误，既消灭了安平镇 `Lv 5..25` 死区，又物理封死 6 秒无损宏刷漏洞。
  2. **`CONV-PLAN-E-02` [`P0` -> `CLOSED`]**：两文已同步撤回旧 3A 默认打坐耗潜能方案，将 `MEDITATE_FP` 拆分为显式可选 `mode?: 'breakthrough' | 'condense' | 'refill'`——默认 `'breakthrough'`（安全无伤 `[打坐冲关]`）恢复为严格 **`0` 潜能**单步原子破境（前端走 `runInstantBatch(maxSteps: 50000)` 解析步进 `< 2 ms` 一键直冲 `fullFp`，100% 兼容 `conditions-effects-guards.test.ts#L208` `maxSteps: 2`、`v011-mechanics-and-clarity.test.ts#L380` `maxSteps: 10` 及 `cli-golden-replay.test.ts#L119` `打坐 12`）；`'refill'`（被 `[一键调息]` 复用）永免潜能回 `fp -> maxfp`；`'condense'`（`[潜能凝气]`）供险地/带伤每潜 `max(3, floor(bon / 7))` 不增岁破境；`STUDY_POT_SKILL` 首行硬锁 `allow_practice === true && !is_basic`，彻底根除 `potential === 0` 死锁与野外误烧潜能。
  3. **`CONV-PLAN-E-03` [`P1` -> `CLOSED`]**：两文 §3.2 / `U5` ④ 已完整补齐前台非只读行动前检补结并在落盘时刷新 `idleAnchorMs = nowMs`、`hidden / pagehide` 仅 flush 不改锚点、战斗冻结退战重锚、对话延后关话补结，以及 `enterPlayingWithState` 4 类来源（`new_game / manual_slot / external_import / auto_slot` 含旧 `offlineSession` 折算禁二次结算）初始化表，彻底堵死“前台活跃打怪 1 小时 + 切屏 5 秒双领离线潜能”漏洞；`[休整]` 注脚与 `r = 0` 单测推进跨度（`>= 120_000 ms`）已同步修正。
  4. **`CONV-PLAN-E-04` [`P1` -> `CLOSED`]**：支柱二 §1.5、§2 `U4/U5`、§3.2 与 §4 已全量补齐 6 处真实编译/测试断点（`anping-demo-integration.test.ts#L16` `toBe(7)`、`apps/cli-runner/src/session.ts#L537` 去 `'meditate_mp'`、`packages/engine/src/queries.ts#L865-L1010` 同步重构、`RESOLVE_IDLE` 显式置 `next.offlineSession = null` 并保留 `offlineSession` Schema 校验、`conditions-effects-guards.test.ts#L222-L229` `thirst_low` 与 `cultivation-clock-replay.test.ts#L82` `medMp` 链、严禁改动 `save.ts#L201` `REQUIRED_SKILL_SLOTS`）。
  5. **`CONV-PLAN-E-05` [`P2` -> `CLOSED`]**：`STUDY_POT_SKILL` 已锁定 `MAX_STUDY_TICKS = 20_000` 熔断与单条 `recentLogs` 上限，`parser.ts` 与 CLI 帮助表同步加入 `调息 / 研习 / 凝气` 同构映射。
  6. **`CONV-PLAN-E-06` [`P2` -> `CLOSED`]**：已纳入 WSL GNU `gzip -9 -c` `-1,570 B` 实测依据、`packages/engine/src/index.ts` 旧导出清理（保障 Rollup Tree-shaking）与 `localStorage` `try / catch` 沙箱降级守卫。

- **跨文档一致性与范围卫生复核**：
  - 支柱一与支柱二在 5 元正交资源命名（`气血 / 内力 / 潜能 / 经验 / 银两`）、引擎命令集与参数（`RESOLVE_IDLE` / `AUTO_RECOVER` / `MEDITATE_FP { mode }` / `STUDY_POT_SKILL` / `PRACTICE_SKILL` / `grantSparMasteryInPlace`）、`<= 4` 字纯武侠短按钮文案（零公式腔，适配 `360px @ 21px`）、包体账本（`152.1 ~ 153.1 KiB < 153,600 B`）及 3 项待用户拍板议题上 **100% 对齐，零冲突**。
  - 仓库业务代码、配置、内容与测试 `0` 改动，`0` Git 写操作。
- **终审结论**：**`SIGN-OFF: PASS`（残余 `P0 = 0, P1 = 0, P2 = 0`）**，准予封存本规划波次并在用户拍板后进入 Wave 1 / Wave 2 施工。
