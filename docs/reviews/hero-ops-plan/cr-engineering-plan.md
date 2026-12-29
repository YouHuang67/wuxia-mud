# `20261229_hero_ops_optimization_plan` — 工程架构、实码对齐、包体与防套利独立 CR 报告（Round 1）

- **审查员**：`cr-engineering`（`Gemini Carbon (High)`）
- **审查对象**：
  1. [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md)（`@mobile-architect`，`36,608 B`，`BOM=False, CR=0, Emoji=0`）
  2. [hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md)（`@ops-ux-analyst`，`56,483 B`，`BOM=False, CR=0, Emoji=0`）
- **一手核验基准**：逐行交叉比对 `packages/engine/src/{formulas,combat,cultivation,batch,clock,effects,queries,formatter,save,state-types,state-utils,protocol-types,engine}.ts`、`apps/mobile-web/src/{App,store/gameStore,ui/PureTextStatusHeader,ui/ContextQuickTextRow,ui/PureTextOverlaySheet,ui/TextBlockView,styles/tokens.css}`、全仓 `18` 个测试/烟测文件，以及 `v0.1.2` 现网实测包体基线（`dist-pwa/assets` GNU `gzip -9 = 153,584 B / 153,600 B`，余量 `16 B`）。
- **本轮结论**：**`CHANGES_REQUESTED`**（共发现 **`P0 = 0, P1 = 5, P2 = 1`**）

---

## 一、总体工程评估与已核实亮点

1. **框架克制与 ROI 切分准确（`P0 = 0`）**：两篇方案严格恪守「沿用《英雄坛说》经典纯武侠 5 步骨架、拒绝复杂化、专注压缩零思考机械点击」原则——果断将战斗 `[守势/姿势]` 子系统、第 5 底栏、Quest 追踪器、NPC 动态日程与内嵌脚本引擎划入 `Tier C` 永久砍除，保持极低开发维护成本。
2. **核心存档与现网状态核实准确**：
   - `save.ts#L110,#L227` 对 `PlayerState.food / water` 的先验 SHA-256 与数值强校验边界把握准确，静默保留字段可确保 `SaveEnvelope v1` 与已发 `WXM1` 密令 100% 零迁移兼容；
   - `player.fpPlus`（存档态持久）与 `prefs.combatSpeed`（IndexedDB 持久）、`grantDuelRewardsInPlace` 战利品自动入囊与 `overflowStash` 防蒸发、`PureTextOverlaySheet.tsx#L1132-L1172` 纯文字版本号与「检查更新」已落盘等现网事实核验无误；
   - 两份规划文档均满足 UTF-8 无 BOM、纯 LF（`CR=0`）、`0` Emoji、100% 洁净室纯武侠规范，工作树零业务代码污染、零 Git 写操作。

但经对照真实源码控制流、CSS 盒模型与全仓 18 个测试文件做对抗式穿透验算，发现 **5 项在 Wave 1/Wave 2 照单施工时会直接触发套利漏洞、逻辑错位、单行折行、包体越线或单测爆红的 `P1` 工程缺口**，以及 **1 项 `P2` 跨文档字段对齐建议**，请两位作者修订后进入 Round 2 复核。

---

## 二、分级问题清单（Round 1）

### `OPS-PLAN-E-01` · [P1] · 责任人：`@mobile-architect`
- **定位**：[v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) §1.1 ②（招架 `25%` 卸力余震落地规约）
- **一手实码冲突依据**：
  1. **单段招架死锁在 `hpDamage: 0` 早退分支**：现网 [combat.ts#L406-L433](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L406-L433)（`executeSingleStrike`）将 `core.outcome === 'dodge' || core.outcome === 'parry'` 合并处理——不仅写死文案 `招架格挡，未受损伤`（无敌我双色 `accent/damage` 与 `剩 X/Y` 血量脚注），而且**硬编码返回 `hpDamage: 0`**，会导致下游 [combat.ts#L509-L515](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L509-L515) 与 [#L868-L874](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L868-L874) 派发的 `COMBAT_TURN` 事件谎报 `damage: 0`；
  2. **多段绝招分支顺序倒置**：现网 [combat.ts#L996-L1011](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L996-L1011)（`resolveCombatSpecialInPlace`）先判 `if (core.hpDamage > 0)` 再判 `else if (core.outcome === 'dodge')`，若 `parry` 返回 `hpDamage = chipDamage >= 1`，多段招架会被误判为直击并拼出错误战报 `第X击命中胸口（点衣，-3）`；
  3. **点穴定身触发条件失真**：现网 [combat.ts#L397,#L921,#L1013](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L397) 以 `core.hpDamage > 0` / `landedCount > 0` 触发 `move.target_stun_rounds`。若敌方已成功招架格挡，仅因 `chipDamage >= 1` 仍被点穴定身，既违背武侠招架挡招语义，也会使所有带定身的绝招膨胀为同级 `80%` 必控。
- **修改验收标准**：
  在 `v012-ops-engineering-plan.md` §1.1 ② 补齐上述 3 处下游闭合契约：
  1. `executeSingleStrike` 将 `dodge`（`hpDamage: 0`，`plain` 文案 `轻功闪避，未受损伤`）与 `parry` **拆为独立分支**：`parry` 返回真实 `hpDamage: core.hpDamage`（`chipDamage`）、`internalInjury: 0`、`fpSpent: core.fpSpent`（`chipFpSpent`），第 3 拍 `impact`（`applyFrameAtBeat: true`）按受击方双色规范（敌受震 `accent` / 己受震 `damage`）输出 `└ ${target}：招架卸力，余震气血 -${chipDamage}（剩 ${remHp}/${remMax}…）`，确保 `COMBAT_TURN.damage === chipDamage`；
  2. 多段绝招循环改为按 `core.outcome` 分支：`hit/special` 计入直击数 `cleanHitCount` 与 `totalHpDamage`，`parry` 输出 `第${h+1}击被招架（余震-${core.hpDamage}）` 并计入 `totalHpDamage` 但**不计入 `cleanHitCount`**；
  3. 明确 **`target_stun_rounds` 仅在至少 1 击直击（`outcome === 'hit' || outcome === 'special'`，不含 `parry`）时触发**，赋予「招架既防内伤、亦挡点穴定身」的清晰战术价值。

---

### `OPS-PLAN-E-02` · [P1] · 责任人：`@mobile-architect`
- **定位**：[v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) §1.3 #3（`restoreSparVitalsInPlace` 公式）与 §4.2（测试影响表）
- **一手实码漏洞与冲突依据**：
  1. **`Math.max(cur, snap)` 存在「切磋吸气 + 秒收手」白嫖满血套利漏洞**：§1.3 #3 写道“恢复 `hp/maxhp/fp/mp` 至 `Math.max(cur, snap)`”。推演真实套利路径：玩家野外生死战后残血有内（如 `hp = 20/100, fp = 80/80`），找身边任意可切磋 NPC 点 `切磋` → 第 1 合点战内 **`[吸气]`**（消耗 `33 fp` 将 `cur.hp` 吸到 `100`，此时 `cur.fp = 47`）→ 紧接着点 **100% 必成的 `[收手]`**！若按 `Math.max(cur, snap)` 结算：`hp = max(100, 20) = 100` 且 `fp = max(47, 80) = 80`——**0 内力消耗凭空白嫖 `+80` 气血**！
  2. **漏列 `AUD-13` 僵直禁逃既有单测冲突**：核查 [v011-mechanics-and-clarity.test.ts#L204-L246](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L204-L246)，现网 `AUD-13` 用例是以 **`mode: 'spar'`** 启动战斗并强断言 `playerStunRounds === 1` 时 `deck?.fleeAction.enabled === false` 与 `step(s, { type: 'COMBAT_FLEE' }).accepted === false`。A3 实装「切磋态 `收手` 无视僵直 100% 必成（`AUD-13` 僵直/Boss 禁逃仅限 `duel`）」后，该单测必红。
- **修改验收标准**：
  1. §1.3 #3 将 `restoreSparVitalsInPlace` 改为**精确赋值还原快照**（`p.maxhp = snap.maxhp; p.hp = snap.hp; p.fp = snap.fp; p.mp = snap.mp;` 后接 `syncPlayerDerivedCaps(state, reg)`），彻底封死 `Math.max(cur, snap)` 双向取高套利；同时明确切磋 `COMBAT_FLEE`（「收手」）事件维持 `result: 'fled'` 且**不累加 `npcOverrides[id].defeatedCount`**；
  2. §4.2 测试表补列 `v011-mechanics-and-clarity.test.ts#L204-L246`：将该 `AUD-13` 僵直禁逃用例切为 `mode: 'duel'`，并新增 `mode: 'spar'` 下僵直态与 `is_boss: true` 均允许 100% `收手` 的正交断言。

---

### `OPS-PLAN-E-03` · [P1] · 责任人：`@mobile-architect`、`@ops-ux-analyst`
- **定位**：[v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) §1.2 ② / §1.4 ①③；[hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md) §2.3 #2–#3
- **一手实码冲突依据**：
  1. **`AUTO_RECOVER` 漏掉「未激发门派内功但有存量 `fp > 0`」及「卧榻带内伤先补外伤」分支**：现网 `AUD-04`/`AUD-11`（见 [v011-clarity-and-rest.test.tsx#L96-L135](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L96-L135)）明确支持在 `equippedSkills.force === null` 但有存量 `fp > 0` 时脱战吸气补外伤。当 `[休整]` 抽屉删去独立 `[吸气]` 行后，若 `AUTO_RECOVER` 按 §1.4 ① 步骤 3–4 仅在激发门派内功时工作，否则直接报错退出，会导致此类状态无法通过抽屉回血（功能退化）；同理在 `rest_spot === 'bed'` 未冷却且同时有内伤与外伤、但无门派内功（或内功未达疗伤门槛）时，步骤 2 因“有内伤”跳过 `bed`、步骤 4 直接报错，导致玩家站在床边也无法先恢复外伤与内力；
  2. **`maxfp === 0` 钳制与 `effects.ts#L502` `2*maxfp` 越界冲关边界未声明**：现网 [effects.ts#L316](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L316)（`checkItemUseEffectiveness`）按 `0..simMaxFp` 校验，但 [effects.ts#L502](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L502)（`applyEffectsInPlace`）却按 `0..Math.max(p.maxfp * 2, p.maxfp)` 写入！一方面开局 `maxfp === 0` 时喝【竹筒清水】会被 `AUD-14`（`totalGain === 0`）拦截；另一方面当 `maxfp > 0` 时，若正增量 `add_stat: fp` 不封顶于 `Math.max(p.fp, p.maxfp)`，重复触发不经 `checkItemUseEffectiveness` 的景物【老水井】会把 `fp` 直接顶破 `maxfp` 进入 `2*maxfp` 冲关区，且无冷却免费回血也会冲垮初期伤药节奏；
  3. **跨文档 `[打坐冲关]` 粒度控件冲突**：`hero-altar-ops-optimization.md` §2.3 #3（第 168 行）写“打坐冲关保留 2 档 `直达上限 / 破境+1`”，与其自身 §4.1 草图（“固定一键直冲瓶颈，零粒度切换噪音”）及 `v012-ops-engineering-plan.md` §1.4 ③ 矛盾。
- **修改验收标准**：
  1. `v012-ops-engineering-plan.md` §1.4 ① 补齐两处分支：① 若 `!hasActiveSectForce` 但 `p.hp < p.maxhp && p.fp > 0`，`AUTO_RECOVER` 仍直接调用 `recoverHpOutOfCombatInPlace` 吸气回外伤（若 `hasActiveSectForce && p.maxfp === 0` 则提示先点 `[打坐冲关]` 修出第一缕内力或赴客栈宿歇）；② 若身处未冷却 `bed` 且无法靠内功先治内伤、但 `p.hp < p.maxhp || p.fp < p.maxfp`，则执行 `bed` 恢复外伤与内力并提示剩余内伤；
  2. §1.2 ② 封死 `effects.ts#L502` 正向 `add_stat: fp` 上界为 `Math.max(p.fp, p.maxfp)`（道具/景物绝不可越过 `maxfp` 冲双倍破境线），补充 `maxfp === 0` 时【竹筒清水】的 `AUD-14` 提示语，并将【老水井】收口为纯市井风味叙事或带时辰冷却的微量清凉效果（两文统一）；
  3. `hero-altar-ops-optimization.md` §2.3 #3 统一对齐 §4.1 草图与工程方案：`[休整]` 抽屉移除 `rest-granularity-cycle`（`[打坐冲关]` 固定一键直冲上限，省操作又省 JSX 字节），`一键学满 / 升1级` 2 档切换仅置于师承 `[请教]` 与武学页 `[演练]`。

---

### `OPS-PLAN-E-04` · [P1] · 责任人：`@mobile-architect`
- **定位**：[v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) §1.4 ②③（`maxSteps: 600`）与 §1.5 `QoL-1` / `QoL-2`
- **一手数学与 CSS 盒模型核验依据**：
  1. **`maxSteps: 600` 无法兑现 `[打坐冲关 · 直冲心法上限]` 1 键到顶**：按 [cultivation.ts#L482-L508](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L482-L508)，每突破 `+1 maxfp` 须从 `oldMaxFp` 蓄至 `2 * oldMaxFp`。即便在初级（`forceEffLv = 20, bon = 20 → gain = 20/tick, fullFp = 240`），从 `maxfp = 0` 冲至 `240` 所需步数亦为 $\sum_{m=1}^{239}\lceil m / 20 \rceil \approx \mathbf{1,460}$ 步！设 `maxSteps: 600` 会半途停在 `maxfp ≈ 153 / 240`，玩家仍需连点多次。既然 `stepBatch` 已改为单次 `cloneState` 原地紧循环，`4,096` 步在低端机亦 `< 5 ms`；
  2. **`QoL-1` 兵刃联配招架防失配边界**：若玩家 `equippedSkills.weapon` 原本非空（例如已手动配了 `basic_sword`，见 [cli-golden-replay.test.ts#L113](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L113)）而 `equippedSkills.parry === null`，首次习得《清风剑法》时因 `weapon` 槽非空不会替换主槽——此时**绝对不能**单独把《清风剑法》自动塞进空 `parry` 槽，否则立刻触发 [stats.ts#L249](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L249) `parry_requires_matching_attack` 失配降防警告；
  3. **`QoL-2` 单绝招首行在 `360px` 等分格内的折行隐患**：实测 [tokens.css#L156,#L248,#L252](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L252)，`.combat-deck` 净宽 `336px`，`.combat-deck-row > .chrome-action-btn` 为 `flex: 1 1 0; padding: 0 6px`（3 按钮等分每钮文本净宽仅 **`96px` ≈ `6.8` 个 `14px` 汉字**，且 `.chrome-action-btn` 未设 `white-space: nowrap`）。若直出按钮像抽屉内那样拼接 `${sp.name} · ${sp.disabledReason}`（如 `流云疾刺 · 冷却2合` = 9 字 `126px > 96px`），必在中间格折成两行撑破 `44px` 单行底栏！
- **修改验收标准**：
  1. §1.4 ②③ 将 `[打坐冲关]` 的紧循环 `maxSteps` 从 `600` 提升至 **`4096`**（`[请教/演练]` 提升至 **`1000`**），并明确紧循环 `stepBatch` 严格保持既有 `stoppedBy` 返回语义与单条 `pushRecentLog`（`AUD-03`）契约；
  2. §1.5 `QoL-1` 明文锁死：「仅在本次确实将新兵刃武学自动写入了原本为 `null` 的 `weapon` 主槽时，才在 `parry === null` 时同步写入 `parry` 槽」；
  3. §1.5 `QoL-2` 明文锁死：首行单绝招直出条件限定为 `deck.specials.length === 1 && Array.from(sp.name).length <= 6`（超长招名自动回退 `[绝招]` 抽屉），按钮文本**绝不拼接长 `disabledReason`**（可用态显 `${sp.name}`，冷却态最多显紧凑 `${sp.name}(${cd})` 或灰显招名并将原因置入 `title`），且 `.combat-deck-row > .chrome-action-btn` 补 `white-space: nowrap`。

---

### `OPS-PLAN-E-05` · [P1] · 责任人：`@mobile-architect`、`@ops-ux-analyst`
- **定位**：[v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) §3.1–3.2（包体账本与安全阀）、§4.2（受影响测试清单）；[hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md) §2.1 #4 / §3.2 `B6`
- **一手实码与测试扫描依据**：
  1. **包体预估上界 `153,620 B > 153,600 B` 存在越线敞口，且安全阀 1 实为零风险可直并入基线**：§3.1 预估落点上界为 `153,620 B`（超出 `153,600 B` 硬红线 `+20 B`）。经全仓检索核实：`apps/mobile-web/tests/*` 对 `meditate_mp / mpPlus / 冥思 / 法点` **零引用**，而 [conditions-effects-guards.test.ts#L215-L220](file:///D:/projects/wuxia-mud/packages/engine/tests/conditions-effects-guards.test.ts#L215-L220) 原本就只断言 `meditate_mp` 返回 `stoppedBy: 'rejected'`！将 **安全阀 1**（`meditateMpInPlace` 缩为 5 行纯武侠拒绝桩 + 移除 `ContextQuickTextRow.tsx` 死分支 `quick-meditate-mp-btn` 与 `combat-mp-plus-cycle`，保留 `SaveEnvelope v1` `mp` 字段）**直接纳入 Tier A 默认施工项**，不仅零单测破坏、还能消除 `cultivation.ts` ~70 行未覆盖死代码提升 `@wuxia/engine` 覆盖率，并将包体预估上界直接压回 **`~153,380 B`（稳留 `>200 B` 安全余量）**；此外 **安全阀 2** 若启用，必须保留 [PureTextOverlaySheet.tsx#L727-L731](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L727-L731) 的 `: isInjured ? (<div>身负内伤…</div>)` 分支（[storage-and-shell.test.tsx#L233](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L233) 强断言 `/身负内伤/`）；
  2. **§4.2 受影响测试表漏列 3 处必改断言**：
     - [packages/engine/tests/anping-demo-integration.test.ts#L42-L45](file:///D:/projects/wuxia-mud/packages/engine/tests/anping-demo-integration.test.ts#L42-L45)（`hero-altar-ops-optimization.md` 已提，但工程方案 §4.2 漏列；且须先置 `s.player.hp = 70` 再验老水井 `+25 hp → 95`）；
     - [apps/mobile-web/tests/storage-and-shell.test.tsx#L214-L255](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L214-L255)（现网在 `hp = 80, maxhp = 80, maxfp = 0` 下点 `环顾 → 老水井` 强断言 `expect(player.water).toBeGreaterThan(40)`！A2 老水井改 `+25 hp +25 fp` 后，该用例必须先置 `thirstyInjured.player.hp = 50` 并改为断言 `player.hp === 75`）；
     - 明确 `packages/engine/tests/fixtures.ts#L88,#L868-L899` 的引擎单测专用 Mock 物品（`ins_well` / `item_water_gourd`）保持不变以继续覆盖 `add_stat: water/food` 通用效果器（避免无谓改动 [navigation-dialogue-formatter.test.ts#L148-L151](file:///D:/projects/wuxia-mud/packages/engine/tests/navigation-dialogue-formatter.test.ts#L148-L151)）；
  3. **`hero-altar-ops-optimization.md` §2.1 #4 & §3.2 `B6` 对复访简景的事实误判**：Web 端 [TextBlockView.tsx#L83-L88](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L83-L88) **早已实装**复访简景句末自动追加可点 `inspect_link` **`环顾`**（`{ type: 'LOOK', expand: 'all' }`），且被 [storage-and-shell.test.tsx#L239](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L239) 与 [viewport-smoke.mjs#L514-L526](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L514-L526) 硬断言！若再按 `B6` 在 `formatter.ts` 追加 `［细察景物］`，会在 Web 端产生 **`［细察景物］ 环顾` 双重重复短链**。
- **修改验收标准**：
  1. `v012-ops-engineering-plan.md` §3.1–3.2 将安全阀 1 直接提为 Tier A 默认减重项，使预估包体全区间严格 `< 153,450 B < 153,600 B`，并在原安全阀 2 补注保留 `isInjured` 提示以兼容 `storage-and-shell.test.tsx#L233`；
  2. `v012-ops-engineering-plan.md` §4.2 补齐 `anping-demo-integration.test.ts#L42-L45`、`storage-and-shell.test.tsx#L214-L255`（置 `hp=50` 验 `hp=75`）与 `fixtures.ts` 边界说明；
  3. `hero-altar-ops-optimization.md` §2.1 #4 / 方案 #3 / §3.2 `B6` 更正 `[已验证]` 事实：确认 Web 端 `TextBlockView.tsx#L83-L88` 已实装复访句末 `环顾` 1-tap 展开景物，砍掉重复的 `formatter.ts` `［细察景物］` 改动（仅保留 CLI 如需对齐时的提示，绝不在 Web 重复渲染两枚短链）。

---

### `OPS-PLAN-E-06` · [P2] · 责任人：`@ops-ux-analyst`
- **定位**：[hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md) §2.4 #2（第 195 行当铺白名单字段名）与 §3.2 `B1`
- **依据**：
  - 第 195 行将自铸神兵字段写作 `customGear`；而在刚刚双签封存的 `20261229_content_master_plan`（`M1-PLAN-E-03`，见 [m1-skills-and-items-design.md](file:///D:/projects/wuxia-mud/docs/plans/m1-skills-and-items-design.md) §5）中，已全仓统一锁定为 **`PlayerState.customWeapon?: CustomWeaponSpec | null`**（动态解析为 `sellable: false, droppable: false, burnable: false`）。
- **修改验收标准**：将 §2.4 #2 中的 `customGear` 修正为 **`player.customWeapon`**，保持与已封存 M1 三位一体总纲 100% 符号一致。

---

## 三、Round 2 独立复核结论（`SIGN-OFF: PASS`）

- **复核对象**：
  1. [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md)（`54,491 B`，`BOM=False, CR=0, Emoji=0`）
  2. [hero-altar-ops-optimization.md](file:///D:/projects/wuxia-mud/docs/plans/hero-altar-ops-optimization.md)（`65,681 B`，`BOM=False, CR=0, Emoji=0`）
- **Round 2 终审结论**：**`SIGN-OFF: PASS`**（遗留 **`P0 = 0, P1 = 0, P2 = 0`**；Round 1 提出的 `6/6` 项问题全部核销 **`CLOSED`**）

### 3.1 Round 1 问题逐项核销记录

| 编号 | 级别 | Round 2 一手核验结果 | 状态 |
|---|---|---|---|
| `OPS-PLAN-E-01` | P1 | 工程篇 §1.1 ② 与体验篇 §2.2 #1 / §3.1 `A1` 已完整补齐 `combat.ts` 三处下游闭合契约：单段 `executeSingleStrike` 拆出独立 `parry` 双色余震分支并返回真实 `hpDamage`（保障 `COMBAT_TURN.damage === chipDamage` 与 `applyFrameAtBeat: true` 防剧透），多段绝招按 `core.outcome` 独立分流（含全招架汇总句式），且锁死 `target_stun_rounds` 仅在 `hit/special` 直击时触发。 | **CLOSED** |
| `OPS-PLAN-E-02` | P1 | 工程篇 §1.3 #3 / §4.1 #2 与体验篇 §2.2 #2 / §3.1 `A3` 已明确禁用 `Math.max(cur, snap)`，改为 4 退战出口统一**精确赋值回写战前快照**（彻底堵死「残血进切磋→战内吸气→100%收手」0 耗内白嫖满血套利），明确切磋 `收手` 维持 `result: 'fled'` 不累加 `defeatedCount`，并在 §4.2 补列 `v011-mechanics-and-clarity.test.ts` `AUD-13` 用例切 `mode: 'duel'`。 | **CLOSED** |
| `OPS-PLAN-E-03` | P1 | 工程篇 §1.2 ② / §1.4 ①③ 与体验篇 §2.3 #1–#3 已补齐：`AUTO_RECOVER` 全覆盖 `!hasActiveSectForce && fp > 0` 存量内力吸气（保护 `AUD-04/11`）、`hasActiveSectForce && maxfp === 0` 早退指引及未冷却 `bed` 带无法自疗内伤时先复外伤/内力；`effects.ts` 正向 `add_stat: fp` 封顶 `Math.max(p.fp, p.maxfp)` + `maxfp === 0` 清水 `AUD-14` 提示 + 西街【老水井】两文统一按方案甲改为纯风物叙事+传闻；两文统一移除 `[休整]` 抽屉粒度切换钮。 | **CLOSED** |
| `OPS-PLAN-E-04` | P1 | 工程篇 §1.4 ②③ 将 `meditate_fp`（`until_stop`）升级为带 `remainingTicks` 预算的 `+1 maxfp` 解析步进（经积分复核，时间累加 `fillSec + perCapSec` 与 `ticksToBreak = ceil((target - fp) / gain)` 与逐拍执行 100% 数学等价，UI 传 `50000` 全周期 `< 0.8 ms` 零截断且兼容 `maxSteps: 2` 单测；*实施小贴士：`remainingTicks` 耗尽时 `BatchStopReason` 按 `protocol-types.ts#L164` 取既有字面量 `'completed'`*），`learn/practice` 双入口均提至 `maxSteps: 5000`；§1.5 `QoL-1` 锁定 `cultivation.ts#L230-L235` + 主动穿剑联动 + 仅写空主槽才联动空 `parry`；`QoL-2` 锁定 `<= 6` 字、禁拼长原因与 `tokens.css#L252` `white-space: nowrap`。 | **CLOSED** |
| `OPS-PLAN-E-05` | P1 | 工程篇 §1.2 ② / §3.1 将纯武侠死魔法桩清理（保留 `SaveEnvelope v1` `mp` 静默字段）直接纳入 Tier A 默认减重项，包体预估全区间稳落 `153,004 ~ 153,444 B < 153,600 B`（稳留 `>= 156 B` 余量），备用安全阀 A 明文保留 `isInjured` 提示；§4.2 补齐 `anping-demo-integration.test.ts`、`storage-and-shell.test.tsx` 与 `fixtures.ts` 隔离说明；体验篇 §2.1 #4 / `B6` 已撤回重复 `［细察景物］` 并沿用现网 `TextBlockView.tsx` 复访 `环顾`。 | **CLOSED** |
| `OPS-PLAN-E-06` | P2 | 体验篇 §2.4 #2 / §3.2 `B3` 已将 `customGear` 修正为 `player.customWeapon`（对齐已封存 M1 总纲 `M1-PLAN-E-03`），并标明 `quest_exchange?: boolean` 为 M1 `ItemDefSchema` 可选字段。 | **CLOSED** |

### 3.2 卫生与边界终核
- 全文旧残留词（`customGear`、推荐新增 `［细察景物］`、推荐 `Math.max(cur, snap)`、`153,620 B` 越线落点）检索均已清零；
- `v012-ops-engineering-plan.md`、`hero-altar-ops-optimization.md` 及本审查报告均满足 **UTF-8 无 BOM、`CR=0`（纯 LF）、`Emoji=0`**；
- 仓库工作树零业务代码修改、零未授权 Git 写操作。准予签收封存。
