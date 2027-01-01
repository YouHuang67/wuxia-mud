# `wuxia-mud` `v1.1.1` 冻结设计规格书（Spec Freeze v1.1）

- **版本号**：`v1.1.1`（十进制逢十进位自 `v1.1.0` 递增；基线 `main @ aba41d9`）
- **规格版本**：**Spec v1.1**（已全量吸收 Phase 2 独立 Spec CR 全部 `4×P0 + 10×P1 + 7×P2` 修订意见：[spec-cr-domain.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/spec-cr-domain.md) `#930`、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/spec-cr-eng.md) `#931`）
- **规格收敛与裁决人**：`v111-pm-controller`（PM & Risk Director）
- **上游三路一手调研依据**：
  - 技能品阶、三主题色板、静态排序、装配预览与 `[新]` 标识：[research-skill-tier-ui.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-skill-tier-ui.md)（`#923`）
  - 英雄坛正统绝招多样化与 `360×780` 底栏核算：[research-hero-combat-diversity.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-hero-combat-diversity.md)（`#924`）
  - 自动战斗重构、复杂战斗防 BUG 矩阵与包体减负盘点：[research-auto-ai-and-combat-risks.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-auto-ai-and-combat-risks.md)（`#925`）
- **配套进度与缺陷闭环台账**：[v111-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-control-ledger.md)
- **文档状态**：**Spec v1.1 修订完成，提交 Round 2 Spec 独立交叉复签**（双审转签 PASS 即开分支入波）

---

## 一、版本目标与不可违背总红线

`v1.1.1` 在**严守传统英雄坛纯武侠骨架、绝不魔改**的前提下，系统性解决四大玩家核心痛点：
1. **武学品阶可辨与成长清晰**：为全仓 `49` 门武学建立纯数据 `4` 档品阶、三主题 WCAG AA 水墨色板、全静态「从好到坏」零跳位排序、装配效果与绝招清晰预览及新学 `[新]` 标识生命周期；
2. **战斗绝招多样化**：通过纯内容数据扩展（零客户端 JS 代码膨胀）将可装配武学绝招从 `26` 招扩充至 `52` 招，令安平开荒、六大门派与逍遥散人常态战斗稳定拥有 `2~4` 个风格鲜明的主动绝招（爆发 / 控制 / 破防削弱 / 护体轻身续航），终结「体感只有一招」；
3. **自动战斗真正智能**：修复切磋禁吸气、切磋持兵刃空蓝、决斗半血死区、先吸气后收割、免合后置与工具招被误杀等 `8` 大根因，建立零作弊、零 RNG、透明克制的 `6` 阶段智能自动战斗管线；
4. **复杂战斗系统零隐患**：将 `RISK-CBT-01..08` 全部高危战斗边界漏洞（无限控场永控与一键配招绕锁、免合无限连放与误杀连磋、弱长状态延寿或降级强状态、闪避超帽、自伤联扣中毒、平衡门禁免合误判）前置在 Wave 1 彻底封堵。

### 永久不可违背的 8 条红线（一票否决）

1. **英雄坛正统防魔改**：保持四维、六经典武学槽、三槽出招采集（`[当前主攻, 轻功, 内功]`）、`门派 + 基本功 ÷ 2` 威力与 `floor(lv^3 / 10)` 成长骨架；严禁新增 `CombatStatusKind`（锁定既有 9 种）、严禁引入抽卡/升星/天赋树/连携能量槽/非传统武侠能量体系或 `Gate-M1` 禁止的 `magic` 与 `mp_cost > 0`。
2. **`anping-demo.bundle.json` 绝对字节冻结**：严禁修改 `content/core/**` 与 `content/packs/anping_demo/**`；构建后 `packages/content-schema/dist/anping-demo.bundle.json` 必须保持 **0 字节 diff**，SHA-256 锁定为 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`。
3. **`code_gzip9 < 184,320 B` 硬上限**：前端生产包 JS + CSS `gzip -9` 严守 `< 184,320 B`（本版目标合流后 `<= 183,800 B`）；严禁改动 `vite.config.ts` 规避门禁；严禁单侧缩写或重命名 `.span-*` 跨包语义类名与既有公共 `data-testid`（含 `skill-actives-line-${sk.skillId}`）。
4. **`SaveEnvelope v1` / `WXM1` 100% 向后兼容**：`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变，`v0.1.2 ~ v1.1.0` 四槽旧档及导出的 `.json` / `WXM1.` 存档码免清档直接加载；引擎新增运行态字段必须可选、经严格整数/布尔校验并在序列化时省略 `0`/`false` 默认值；`createNewGame()` 初始 `state.flags` 保持为空对象 `{}`。
5. **零图形、零 Emoji 与洁净室合规**：全仓源码、YAML、测试与文档 0 图形标签、0 Emoji、0 洁净室禁词、0 历史废弃术语，`content:lint`、`check:cleanroom`、`check:zero-graphics` 全 0 违例。
6. **零新增依赖**：`pnpm-lock.yaml` 保持 **0 改动**。
7. **确定性与平衡门禁**：战斗与自动战斗决策保持 100% 确定性；`content:balance-check` 既有 `610` 场及本版新增 `Gate-M6A` `COMBAT_AUTO_TURN` 全流派回归均须达成 `draws = 0, anomalies = 0`。
8. **`/ws` 治理与多轮独立交叉 CR**：按 Wave 1 / Wave 2 / Wave 3 严格零文件冲突建单、认领、交接与封存（`0444`），每波及最终合流须经多路独立 CR 达成 `P0 = 0, P1 = 0` 方可推进。

---

## 二、PM 重大交叉裁决汇总（Spec v1.1 完整冻结版）

以下 **5 项关键裁决正式冻结**（已吸收 Spec CR 全部 P0/P1/P2 修正），开发与 CR 必须无条件执行：

### 裁决 1：`code_gzip9` 双轨安全垫与修订版 `OPT-B1`（`anping-demo` 0 diff + 承重柱锁死）

- **结论**：经反事实算术压测，**修订版 `OPT-B1`（实省 `~1,350 B`）是合流稳守 `<= 183,800 B < 184,320 B` 的单点承重柱，必须保留且不可回退**；同时**严禁放入 `content/core/`**（防破 `anping-demo` 冻结）。
- **精确落盘设计（闭环 `V111-SPEC-ENG-P0-01` & `P1-05`）**：
  1. **Schema 与 `cli.ts` 编译期扩展（0 B 客户端 JS）**：
     - `ContentBundle` / `ContentBundleSchema` 增可选 `ui_guide?: string`；`PackPatchesDef` / `PackPatchesDefSchema` 增可选 `ui_guide?: string`；
     - **`cli.ts:L472-479` patch 文件识别补齐**：将识别条件补全为包含 `'skill_patches' in record || 'ui_guide' in record`；
     - **多 pack `ui_guide` 确定性合并规则**：按 `bundles.yaml` 中 `packs` 声明顺序合并，后加载 pack 声明 `ui_guide` 时确定性覆写前值（与 `skill_patches` 一致）；
     - **严格省略键契约**：构建输出 bundle 对象时仅当 `uiGuide !== undefined` 时才写入 `ui_guide` 键（`...(uiGuide !== undefined ? { ui_guide: uiGuide } : {})`），严禁写入 `undefined / null / ""`。因 `anping-demo` 不加载 `anping_town`，`anping-demo.bundle.json` 保持 **0 键新增、0 字节 diff、SHA-256 零变化**。
  2. **原字迁仓**：将 `VersionUpdateBar.tsx:L182-212` 的 6 卡 17 条 `GUIDE_RAW` **原字不动**迁入 `content/packs/anping_town/patches.yaml` 的 `ui_guide` 字段（0 增删字符、0 Emoji、0 禁词）。
  3. **前端消费与优雅降级**：`WuxiaGuideBody` 接收 `{ raw?: string }`（`CharacterCreateView` 传 `registry.bundle.ui_guide`、`PureTextOverlaySheet` 传 `s.registry.bundle.ui_guide`）；若 `raw` 为空/未定义（如冻结的 `anping-demo` 或极简测试 mock），不崩溃且干净降级展示 `'玩法指南暂不可用。'`（已核验 `main.tsx` 先 `await loadWorldRegistry()` 再挂载 `<App />`，线上玩家恒读完整 6 卡指南）。
  4. **显式测试适配（闭环 `V111-SPEC-ENG-P0-01`）**：显式声明冻结的 `anping-demo.bundle.json` 不含 `ui_guide`，Wave 2 将 `apps/mobile-web/tests/v012-ux-idle-help.test.tsx:L394-400` 更新为验证 `anping-demo` 下优雅降级为 `'玩法指南暂不可用。'`（保留 `back-to-more-btn` 与 0 图形断言）；`v104`/`v107`/`v108`/`v110`/`viewport-smoke` 均加载 `wuxia-world.bundle.json`，全部原样校验完整 6 卡 17 条指南。
  5. **跨波减负拆分（闭环 `V111-SPEC-ENG-P1-05`）**：将 `OPT-A3` 严格拆分为 **`OPT-A3a`**（Wave 1 `combat.ts` 紧凑表与导出）与 **`OPT-A3b`**（Wave 2 `PureTextStatusHeader.tsx` 删重复 `STATUS_META` 并消费导出表），杜绝跨波文件冲突与字节重复计费。

### 裁决 2：修正 `#923 × #924` 交叉冲突——`deriveSkillTier` 与经典序统一

- **PM 冻结公式（`@wuxia/engine` 唯一导出真源，0 硬编码 ID）**：
  ```ts
  export type SkillTier = 0 | 1 | 2 | 3; // 0基础 1入门 2上乘 3绝学

  export function deriveSkillTier(def: SkillDef): SkillTier {
    if (def.is_basic) return 0;
    const cat = def.slot_category;
    if (cat === 'knowledge') return 2;
    const c = def.combat_modifiers;
    const sum = c.kf_ap + c.kf_dp + c.kf_pp + c.kf_damage + c.kf_force;
    if (cat === 'dodge') return sum >= 34 ? 3 : sum >= 20 ? 2 : 1;
    if (cat === 'force') return sum < 30 ? 1 : sum >= 50 ? 3 : 2;
    return sum >= 110 ? 3 : sum >= 70 ? 2 : 1;
  }
  ```
- **全 49 门分布核验（经 `v111-cr-domain` 一手复算确认无错档）**：`0 基础` 9 门 / `1 入门` 6 门（含安平武馆全部 4 门）/ `2 上乘` 14 门 / `3 绝学` 20 门；`anping-demo` 恒为 `6 基础 + 2 入门`。
- **基本功经典序全端统一（吸纳 `V111-SPEC-DOMAIN-P2-02`）**：`compareSkillDefsStatic` 对 `tier > 0` 采用 `weapon -> unarmed -> force -> dodge -> parry -> knowledge`（确保高阶兵刃/拳掌置顶），对 `tier === 0`（基本功与读书识字）在**武学页与全部 19 位 NPC 学武抽屉**统一采用经典序：`basic_force -> basic_unarmed -> basic_sword/blade/staff/whip（注册表序）-> basic_dodge -> basic_parry -> skill_literacy`。

### 裁决 3：`RISK-CBT-01`「1 回合气机回稳免疫」与战中换招全闭环状态机（闭环 `P0-02`、`P1-04`、`P2-01/02`）

1. **状态字段与持久化严格校验（闭环 `P0-02(B)` & `P2-02`）**：
   - `ActiveCombatState` 新增 4 个可选字段：
     - `playerStunImmunityRounds?: number`、`enemyStunImmunityRounds?: number`
     - `playerStunFromTarget?: boolean`、`enemyStunFromTarget?: boolean`
   - `save.ts` `isValidActiveCombat` 使用严格非负整数校验 `isNonNegInt`（`typeof v === 'number' && Number.isInteger(v) && v >= 0`）校验两整数字段，严格 `typeof v === 'boolean'` 校验两布尔字段（均允许 `undefined`，100% 兼容 `v0.1.2 ~ v1.1.0` 旧档）；
   - 运行态归零/置假时删除属性（或在 `encodeSaveCode` 省略 `0`/`false` 默认值），避免 `WXM1` 存档码膨胀。
2. **定身施放硬守卫（区分敌控与自定，消除内部矛盾）**：
   - 对敌/对己施加 `target_stun_rounds > 0` 时，**仅当目标 `targetStunRounds === 0 && (targetStunImmunityRounds ?? 0) === 0`** 方可置位，并同步置对应 `*StunFromTarget = true`；
   - 若目标已定身（`targetStunRounds > 0`），不续期（注记「已定身，未再续期」）；若处于免疫期（`targetStunImmunityRounds > 0`），不置定身（注记「气机回稳，暂免定身」），直伤与其他状态照常生效；
   - `self_stun_rounds > 0` 属招式自身收招破绽，不受免疫阻拦，且**绝不置位 `*StunFromTarget = true`**，恢复归 `0` 时**绝不赋予任何免控免疫**！
3. **免疫置位与精准递减（0 off-by-one、0 虚报回稳，Wave 1 R1 `V111-ADV-P1-01` 修订定案）**：
   - **敌方侧**：`handleEnemyTurnInPlace` 跳过敌定身使 `c.enemyStunRounds` 从 `1 -> 0` 时，仅当 `c.enemyStunFromTarget === true` 才置 `c.enemyStunImmunityRounds = 1` 并清 `delete c.enemyStunFromTarget`；仅在敌方后续执行一次正常非定身回合（`handleEnemyTurnInPlace` 正常行动分支开头）将 `c.enemyStunImmunityRounds` 递减归 `0`（并删除 `0` 键）。
   - **我方侧**：玩家受控跳过使 `c.playerStunRounds` 从 `1 -> 0` 时，仅当 `c.playerStunFromTarget === true` 才置 `c.playerStunImmunityRounds = 1` 并清 `delete c.playerStunFromTarget`；**递减点定于 `handleEnemyTurnInPlace` 非定身跳过分支完成敌方定身判定之后、构造最终 `frameSnapshot` 之前执行 `tickStunImmunity(c, true)`**（若敌方该回合因定身跳过未出手，则保留我方免疫直至真正挡下 1 次敌方正常回合；挡下 1 次敌方正常回合后即时清零并删键，确保下一回合决策态与 `WXM1` 绝不虚报 `自身回稳(1合)`、绝不发生「挂着回稳当场被定」，正常回合与 `!playerFirst` 先手、以及逃跑失败等全部耗合路径均天然覆盖且 0 off-by-one）。
4. **战中换招与一键配招统一加锁（闭环 `P0-02(A)` & `DOMAIN-P1-02` & `ENG-P1-04(B)`）**：
   - 抽取共享守卫 `guardCombatSkillSwitch(state)`，同时应用于 `resolveCombatSwitchSkillInPlace`（`combat.ts:L2761`）与 `applyAutoEquipBestInPlace`（`auto.ts:L220-268`，即 `AUTO_EQUIP_BEST` 战中路径）：
     - `c.playerStunRounds > 0` -> 拒收（`'定身中无法更换武学架势。'`）；
     - `state.config.combatFreeActionMode === 'balanced' && c.switchedSkillThisRound` -> 拒收（`'本回合已更换过武学架势，待下回合再行调整。'`）；
   - `queries.ts:L841` 同步 `switchCostTag = isBalanced ? '·限1' : '·免'`；
   - Wave 2 同步更新 `ContextQuickTextRow.tsx:L268` 为 ``['换招', `战中切招·${isBal ? '每合限1' : '免合'}`]``、`L328` 为 `isBal ? '每合限1次 · 不耗回合' : '不耗回合'`。
5. **敌我双端 AI 感知与可见性取舍（闭环 `P1-04(A)` & `P2-01`）**：
   - 玩家 `auto.ts` 判定 `grantsControl` 与敌方 `combat.ts:L1684`（`chooseEnemyAiActiveMove`）评估定身招时，均须校验目标 `StunRounds === 0 && (StunImmunityRounds ?? 0) === 0`，避免双方在免控期空放定身；
   - 可见性定案（不新增 `CombatStatusKind`）：引擎在 `buildFrameSnapshot.activeStatusLabels` 附注 `${enemyName}回稳(1合)` / `自身回稳(1合)`（对齐 `PureTextStatusHeader.tsx` 前缀规则，战中顶栏「说明」抽屉即时可查），且定身被抵时战报明示「气机回稳，暂免定身」；主双卡不增额外胶囊行以免挤高 `360×780` 顶栏。

### 裁决 4：绝招规模（26 -> 52 招）、撞名精修与 Boss 保守约束（吸纳 `DOMAIN-P2-01`）

- 核准全量 26 招落地：Tier A `25` 招 + Tier B `SkillPatchDefSchema.add_actives` 仅对 `wuxia-world` 给 `归元吐纳功` 补 `act_guiyuan_ningqi`「归元固气」+ Tier C `.cs-g` 防截断/居中/限高滚动。
- **撞名精修（吸纳 `V111-SPEC-DOMAIN-P2-01`）**：将 `skill_bagua_dingyue_palm`（定岳八方掌）第 2 招 `act_bagua_zhenshan` 招名由 `镇岳双推` 调整为 **`定岳双推`**（令八卦空手 4 键首字互异 `裂/定/踏/镇`，不与 `镇岳吐纳功·镇岳刚气` 撞前缀）。
- **Boss / 掌门保守约束**：`玉霜护体` 默认保持 `consumes_turn: true`；对 `柔剑缠锋`（`沈青霜`/`黑衣剑尊`）与 `芳华润脉`（`李清漪`）按 `610+` 场平衡门禁保守调优（详见初版裁决 4）；双招武学在 YAML `actives[]` 中按「低级先手铺垫 -> 高级爆发终结」排列。

### 裁决 5：自动战斗策略修正与 `gameStore` 免合上限（闭环 `P0-03`、`P1-02`、`P1-04(C)`）

- **决斗中毒红线回归守护（闭环 `V111-SPEC-ENG-P0-03`）**：无战中驱毒绝招且 `poisonDmg > 0 && (hpRatio < 0.50 || p.hp - poisonDmg <= d.fullHp * 0.30)` 时，**维持无条件 `soft_pause`**（让玩家手服解毒丹，100% 守护既有单测 `v100-full-hero-systems.test.ts:L542-546` 与 `v1011:L644`）。
- **切磋智能吸气防拖局与空集兜底（闭环 `P1-04(C)`）**：切磋永不 `soft_pause`；`classic_free` 下定义 `minActiveCost = enabledCosts.length > 0 ? Math.min(...enabledCosts) : 0`（空集兜底 `0`，绝不为 `Infinity`），满足 `hpRatio < 0.60 && fp - inhaleCost >= minActiveCost` 即吸气；`balanced` 下满足敌定身（`hpRatio < 0.50 && enemyHpRatio <= 0.85 && inhaleRecover >= floor(maxhp * 0.15)`）或焦灼中后盘（`hpRatio < 0.35 && enemyHpRatio <= 0.75 && inhaleRecover >= floor(maxhp * 0.18)`）即吸气，100% 兼容 `v020:L391`；Stage 3 严守零作弊，评估敌方 `disarm` 仅判公开状态 `!hasMatchingStatus('enemy', 'disarm', 0)`，绝不窥探敌方隐藏武器配置。
- **`gameStore.ts:L617` 免合保护上限提至 `>= 5`（闭环 `V111-SPEC-ENG-P1-02`）**：经数学证明单合最多 4 次合法免合（`classic_free` 吸气 + 3 槽免合招）且无死循环可能，将 `consecutiveFreeAutoTurns` 阈值放宽至 **`>= 5`**。

---

## 三、`code_gzip9 < 184,320 B` 精确分模块预算表（已拆分 `OPT-A3a/A3b`，无重复计费）

| 阶段 / 模块 | 预算归属 | 预估 `code_gzip9` Delta (B) | 预估 `world_gzip9` Delta (B) | 阶段硬门禁 |
| :--- | :--- | ---: | ---: | :--- |
| **`v1.1.0` 基线（`aba41d9`）** | 冻结基线 | `184,107`（余量 `+213`） | `105,761`（余量 `+156,383`） | LOCKED |
| Wave 1 · 纯引擎等价瘦身 `OPT-A1/A2/A3a/A4/A5/A6`（不含前端 `OPT-A3b`） | `packages/engine/src/**` | `-800 ~ -1,200` | `0` | 实测纯引擎端必须 `<= -800 B` |
| Wave 1 · `RISK-CBT-01..08` 防线（含来源布尔/逃跑递减/换招锁/严控叠加）+ 6 阶段智能 AI | `packages/engine/src/{combat,auto,save,queries}.ts` | `+380 ~ +550` | `0` | — |
| Wave 1 · `deriveSkillTier` + 静态排序（含 T0 经典序）+ VM `tier` | `packages/engine/src/{queries,protocol-types}.ts` | `+90 ~ +140` | `0` | — |
| Wave 1 · 编译期 Schema + 26 招 YAML + `ui_guide` 迁入 YAML | `packages/content-schema` + `content/packs/**` | **`0`** | `+4,500 ~ +5,100` | `anping-demo` 0 diff |
| **Wave 1 结束预期 / 硬门禁** | — | 预计 `183,350 ~ 183,900` | 预计 `~110,500` | **`code_gzip9 <= 183,950 B`** |
| Wave 2 · 修订版 `OPT-B1`（删前端 `GUIDE_RAW` 读 `registry.bundle.ui_guide`） | `apps/mobile-web/src/ui/VersionUpdateBar.tsx` | **`-1,350`** | `0` | 单点承重柱，不可回退 |
| Wave 2 · 前端纯等价瘦身 `OPT-A3b/A7/A8`（含 `PureTextStatusHeader` 复用引擎表） | `apps/mobile-web/src/**` | `-200 ~ -350` | `0` | 0 改 `.span-*` / 公共 `data-testid` |
| Wave 2 · 三主题 AA 色板 + `.sk-t0..3/.sk-c2..3/.sk-new` + 战斗 `.cs-g` 防截断/Tier C | `apps/mobile-web/src/styles/tokens.css` | `+110 ~ +125` | `0` | 三主题全表面 `>= 4.70:1` |
| Wave 2 · 排序消费 + 同口径装配与绝招预览（方案 A）+ 换招文案同步 | `PureTextOverlaySheet.tsx` + `ContextQuickTextRow.tsx` | `+550 ~ +650` | `0` | 0 跳位、0 截断 |
| Wave 2 · `[新]` 全链路透传与响应化 + `gameStore:L617 >= 5` | `gameStore.ts` + `AppViewportShell.tsx` | `+210 ~ +260` | `0` | `SaveEnvelope v1` 0 变 |
| **Wave 2 全量合流预期 / 硬门禁** | — | 预计 **`182,650 ~ 183,500`** | 预计 `~110,500` | **`code_gzip9 <= 183,800 B`（硬上限 `< 184,320 B`，余量 `>= +520 B`）** |

---

## 四、Wave 1 详细工程规格（Schema + Content + Engine + Balance）

- **建议 `/ws` 任务 slug**：`v111_engine_combat_ai_and_52_actives`
- **独占修改范围**：
  - `packages/content-schema/src/{schemas,types,cli}.ts` 及 `packages/content-schema/tests/**`
  - `content/packs/anping_town/{skills,patches}.yaml`、`content/packs/pack2_sects/skills.yaml`、`content/packs/pack3_jianghu_finale/skills.yaml`
  - `packages/engine/src/**` 及 `packages/engine/tests/**`
  - `scripts/check-balance.mjs`
- **严禁触碰**：`apps/mobile-web/**`、`content/core/**`、`content/packs/anping_demo/**`、`vite.config.ts`、`pnpm-lock.yaml`。

### 4.1 Schema 与构建器扩展（编译期，0 B 客户端 JS）

1. **`SkillPatchDefSchema` 扩展 `add_actives`**（`schemas.ts:L1218`、`types.ts`、`cli.ts:L644`）：
   - `SkillPatchDefSchema` 增可选 `add_actives: z.array(SkillActiveMoveDefSchema).min(1).optional()`；
   - `cli.ts` 应用 `skill_patches` 时追加 `add_actives` 至 `targetSkill.actives`（同步校验无重复 `move.id`），随后走 L1/L2a 全量校验（含 `Gate-M1`）。
2. **`PackPatchesDefSchema` 与 `ContentBundleSchema` 扩展可选 `ui_guide` 及 `cli.ts` 精确契约（闭环 `P0-01`）**：
   - 均增 `ui_guide: z.string().min(1).optional()`；
   - `cli.ts:L472-479` patch 文件识别条件必须显式覆盖 `'skill_patches' in record || 'ui_guide' in record`；
   - 多 pack 合并规则：按 `bundles.yaml` 中 `packs` 声明顺序处理，后包声明 `ui_guide` 确定性覆写前值；
   - 序列化契约：仅当 `uiGuide !== undefined` 时才向 bundle 对象写入 `ui_guide` 属性（`...(uiGuide !== undefined ? { ui_guide: uiGuide } : {})`），严禁写入 `undefined/null/""`，保证 `anping-demo.bundle.json` 0 字节 diff。
3. **复杂战斗防 BUG Schema 强门禁（`RISK-CBT-01 / 02 / 03`）**：
   - 在 `SkillActiveMoveDefSchema.superRefine` 强拒 4 类高危配置：
     1. `consumes_turn === false && cooldown_rounds < 1`；
     2. `consumes_turn === false && self_stun_rounds > 0`；
     3. `hits === 0 && (target_stun_rounds ?? 0) > 0`；
     4. `hits === 0` 且 `status_effects` 含 `target === 'enemy'` 的 `disarm` 或 `pdef < -15`。

### 4.2 内容包 26 招扩充与 `ui_guide` 迁仓（`wuxia-world` 专属）

1. **`content/packs/anping_town/patches.yaml`**：
   - `skill_patches` 为 `skill_guiyuan_force`（归元吐纳功）增补 `add_actives`：`act_guiyuan_ningqi`（**归元固气**，解锁 15 级，耗内 18，冷 4 合，免合 `hits: 0`，`self: pdef +14` 持续 3 合）；
   - 新增 `ui_guide` 字段，原字迁入 `VersionUpdateBar.tsx:L182-212` 全部 6 卡 17 条文案。
2. **Tier A 25 招落地**：
   - 按 [research-hero-combat-diversity.md §3.2](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-hero-combat-diversity.md#L175-L224) 落盘 25 招，其中 **`act_bagua_zhenshan`（定岳八方掌第 2 招）正式定名为「定岳双推」**（闭环 `DOMAIN-P2-01`）；
   - 严守：26/26 招名严格 4 汉字、双招按「低级铺垫 -> 高级爆发」排序、同派轻/内状态零重叠、激活 6 项沉睡引擎机制、0 洁净室与禁词违例。

### 4.3 引擎纯等价瘦身安全垫（`OPT-A1/A2/A3a/A4/A5/A6`，实测必须 `<= -800 B`）

- `OPT-A1`：`combat.ts` 抽取玩家/敌方共用的 `applyActiveMoveUpfrontCosts` 与 `resolveActiveMoveMultiHitSummary`；
- `OPT-A2`：`combat.ts` 6 处入口抽取 `requireCombatTurnContext`；
- `OPT-A3a`（严格限 Wave 1 引擎侧，闭环 `P1-05`）：`combat.ts` 收口内部重复状态标签表为紧凑 `split` 单真源并导出，供 Wave 2 `OPT-A3b` 消费；
- `OPT-A4`：`queries.ts` + `bounty.ts` 抽取共享条件 BFS 与可达 NPC 统一遍历器；
- `OPT-A5`：`queries.ts` + `cultivation.ts` 抽取共享内功/疗伤/打坐门槛判定；
- `OPT-A6`：`conditions.ts` / `queries.ts` / `forge.ts` 大型静态标签表紧凑字符串解包。

### 4.4 复杂战斗防 BUG 引擎加固（`RISK-CBT-01..07`）

1. **`RISK-CBT-01` 定身免疫与换招/配招统一加锁**：按裁决 3 完整落盘（含 `playerStunFromTarget?`/`enemyStunFromTarget?`、`handleEnemyTurnInPlace` 非定身跳过分支完成敌方定身判定后、最终 `frameSnapshot` 前执行 `tickStunImmunity(c, true)`、`AUTO_EQUIP_BEST` 共享换招守卫、`combat.ts:L1684` 敌 AI 免控感知、`buildFrameSnapshot.activeStatusLabels` 附注 `${enemyName}回稳(1合)` / `自身回稳(1合)`、`save.ts` 严格整数/布尔校验及 `0`/`false` 省略编码）。
2. **`RISK-CBT-02` 免合冷却精准展示**：`combat.ts:L2527` 保留底层 `+1` 补偿逻辑；`queries.ts:L849` 显示 `cd = Math.min(move.cooldown_rounds, Math.max(0, c.playerCooldowns[move.id] ?? 0))`。
3. **`RISK-CBT-03` 严格非降级状态叠加与正增益闪避硬帽（闭环 `P1-01` & `P1-04(D)`）**：
   - `combat.ts:L815-845` `upsertCombatStatus` 返回 `'applied' | 'refreshed' | 'ignored'`：
     - 若同桶无已有状态 -> 推入新状态，返回 `'applied'`；
     - 若 `Math.abs(safeDelta) > Math.abs(existing.delta)` -> 整体替换 `delta`、`remainingRounds`、`sourceName`，返回 `'applied'`；
     - 若 `Math.abs(safeDelta) === Math.abs(existing.delta)` -> 仅当 `remainingRounds > existing.remainingRounds` 更新 `remainingRounds` 与 `sourceName` 返回 `'refreshed'`，否则原样保持返回 `'ignored'`；
     - 若 `Math.abs(safeDelta) < Math.abs(existing.delta)` -> **绝不降级也不延寿、绝不改 `sourceName`**，直接返回 `'ignored'`；
   - `applyStatusEffectsInPlace` 收到 `'ignored'` 时不拼接已生效战报，确保战报与 `sourceName` 100% 真实；
   - `combat.ts:L647` `summarizeCombatStatuses` 仅对正闪避增益总和封顶：**`evaDelta = Math.min(55, posEva + phantomEvaBonus) + negEva`**（绝不吞没或错截负闪避减益），与既有 `MAX_STATUS_PDEF_BUFF = 35` 并列；严禁新增 `CombatStatusKind`。
4. **`RISK-CBT-07` 自伤/连击/狭胜防线**：`auto.ts` 评估自伤绝招联扣 `poisonDmg`；维持 `runMultiHitLoop` 目标 `<= 0` 短路与 `combat.ts:L2163` 决斗狭胜保底 `1 HP`；不触碰击杀回合既有 RNG 消耗顺序。

### 4.5 智能自动战斗 6 阶段升级（`packages/engine/src/auto.ts`，闭环 `P0-03`、`P1-04(C)`）

- **铁律**：零作弊（严禁读敌隐藏属性）、零 RNG（同态双调深相等）、不自动吃药、不自动逃跑、不自动饶杀。
- **阶段 0**：合法性与定身态检查（`classic_free` 定身允许免费吸气保命）。
- **阶段 1**：稳杀优先（`normalCanFinish` 普攻收尾 / 致死不自杀绝招优先低耗无自定收官，先于吸气与非致死中毒停机）。
- **阶段 2**：分级生存与防拖局吸气：
  - **`duel` 中毒强停（闭环 `P0-03`）**：无战中驱毒绝招且 `poisonDmg > 0 && (hpRatio < 0.50 || p.hp - poisonDmg <= d.fullHp * 0.30)` 时，**无条件 `soft_pause`**（100% 守护 `v100:L542-546` 与 `v1011:L644`）；
  - **`duel` 危急、内伤与吸气**：`hpRatio <= 0.30 && !viableInhale` -> `soft_pause`；重内伤预警 `maxhp < 0.45 * fullHp && hpRatio < 0.40 && !viableInhale` -> `soft_pause`；吸气阈值：常规 `< 0.50`（未知/高境敌 `< 0.55`）、`classic_free < 0.70` 且留 `fpReserve`、`balanced` 敌定身 `< 0.65` 且 `inhaleRecover >= floor(maxhp * 0.15)`；`fpReserve` 系数 `0.30`；
  - **`spar` 防拖局智能吸气（永不 `soft_pause`，闭环 `P1-04(C)`）**：按裁决 5 三个窗口执行（`minActiveCost` 空集严格兜底为 `0`），100% 兼容 `v020:L391`。
- **阶段 3**：免合绝招（`consumes_turn: false`）独立先手阶梯（敌未濒死、满足 `fpReserve`、赋予新鲜状态时优先于耗合大招；严守零作弊，评估敌方 `disarm` 仅判公开状态 `!hasMatchingStatus('enemy', 'disarm', 0)`）。
- **阶段 4**：耗合绝招相对比例制（`unit = max(baseNormalDmgEval, 120)`，与合法 `1` 点加力同口径普攻基准 `baseNormalDmgEval` 对比，并按绝招所属 `skill.combat_modifiers` 估值，闭环 `V111-ADV-P1-02` / `V111-W1-ENG-P2-02`）择优（覆盖穿甲/内伤/命中、自定身线降至 `< 0.45` 且自定惩罚判 `(grantsControl ? target_stun : 0) < self_stun`、自伤联扣 `poisonDmg`、修复攻击招敌减益漏去重、感知 `enemyStunImmunityRounds === 0`、覆盖全部 6 项新状态与吸血/吸内、敌定身抑制耗合防御架势并加爆发红利）。
- **阶段 5**：`duel` 与 `spar` 统一启用 `dmgGain / max(1, extraFp) >= 0.25` 效益门控（稳杀与高性价比 `cand = 1 && worstFpAdd > 0` 豁免），根治切磋持兵刃空蓝。

### 4.6 技能品阶推导与全静态排序引擎真源（闭环 `DOMAIN-P2-02`）

1. 在 `@wuxia/engine` 导出 `SkillTier`、`deriveSkillTier(def)`（按裁决 2 冻结公式）与 `compareSkillDefsStatic(a, b)`：
   - `tier > 0` 采用 `NON_BASIC_SLOT_ORDER = { weapon: 0, unarmed: 1, force: 2, dodge: 3, parry: 4, knowledge: 5 }`；
   - `tier === 0` 在武学页与全部 19 位 NPC 学武抽屉统一采用经典基本功序 `BASIC_ORDER = ['basic_force', 'basic_unarmed', 'basic_sword', 'basic_blade', 'basic_staff', 'basic_whip', 'basic_dodge', 'basic_parry', 'skill_literacy']`（未命中按注册表序兜底）；
   - `intrinsicScore(def) = modSum + def.actives.length * 15 + Math.round((def.idle_rate_bonus ?? 0) * 100)`；
   - **武学页门派武功**：`(tier DESC, NON_BASIC_SLOT_ORDER ASC, intrinsicScore DESC, skillId ASC)`；
   - **武学页基本功**：经典序 `BASIC_ORDER`；
   - **武学页学识与被动**：`(tier DESC, registryIndex ASC)`；
   - **NPC 学武列表**：`(tier DESC, (tier === 0 ? BASIC_ORDER : NON_BASIC_SLOT_ORDER) ASC, intrinsicScore DESC, teach.maxLevel DESC, origIndex ASC)`。
2. `protocol-types.ts` 与 `queries.ts`：`selectSkillsTextList` 与 `selectNpcTextSheet.teachableSkills` 每项附带只读 `tier: SkillTier` 并已完成全静态排序，保留既有字段零破坏。

### 4.7 平衡门禁修复与 Wave 1 必过测试清单（闭环 `P0-04`、`P2-03`）

1. **修复 `scripts/check-balance.mjs:L314`**：将 `readySpecial.consumesTurn !== false` 修正为 `readySpecial.costTag !== '·免'`；保留原 `610` 场全部门禁全绿（`draws = 0, anomalies = 0`）。
2. **新增 `Gate-M6A` `COMBAT_AUTO_TURN` 全流派回归组（闭环 `P2-03`）**：
   - 覆盖六大门派 + 逍遥散人、切磋与决斗、`balanced` 与 `classic_free`；
   - **`soft_pause` 确定性接管规则**：在 `duel` 中若 `COMBAT_AUTO_TURN` 因合法 `soft_pause` 返回 `accepted: false`，脚本记录 `softPauseEvents += 1`，优先尝试 1 次背包 `item_med_shengji_paste`（若有药且 `!usedItemThisRound`），随后确定性执行 `COMBAT_ATTACK`（或合法 `COMBAT_INHALE`）继续完赛，绝不死循环也不将合法 `soft_pause` 误计为 `anomalies`；所有场次须达成 `draws = 0, anomalies = 0` 并验证切磋有效吸气与持刃不空蓝。
3. **既有与新增单测**：
   - 同步 `packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts:L634-684`：绝招总计数更新为 `37` 门 / `52` 招、常态同场绝招 `<= 4`，并将 **`L683` 缴械态计数由 `.toBe(5)` 明确更新为 `.toBe(6)`**（因 `武馆长拳` 增至 2 招，闭环 `P0-04`）；
   - 保留 `v020:L376, L391` 与 `v100:L542-546` 全部原有断言全绿；
   - 新增 `packages/engine/tests/v111-combat-risks-and-smart-ai.test.ts`：覆盖 `T-CBT-01a/b/c`（含 `AUTO_EQUIP_BEST` 加锁、自定身不给免控、逃跑失败正确递减免疫、敌 AI 免控感知）、`T-CBT-02c/d`、`T-CBT-03a/b/c/d`（含强态不被弱长降级也不延寿 + `sourceName` 不被覆写 + 负闪避不被正帽吞没）、`T-CBT-04a/b`、`T-CBT-05a/d`、`T-CBT-06a`、`T-CBT-07a/b/c/d`（含无内伤 36% 血直测自伤+毒伤拦截）、49 门全覆盖 `deriveSkillTier`、T0/非 T0 静态排序、`save.ts` 严格整数/布尔校验与 `WXM1` 零值省略。

---

## 五、Wave 2 详细工程规格（Mobile-Web UI + Store + Viewport Smoke）

- **建议 `/ws` 任务 slug**：`v111_web_skill_tier_ui_and_combat_deck`
- **独占修改范围**：`apps/mobile-web/src/**`、`apps/mobile-web/tests/**`（含 `viewport-smoke.mjs`）
- **严禁触碰**：`packages/**`、`content/**`、`scripts/check-balance.mjs`、`vite.config.ts`、`pnpm-lock.yaml`。

### 5.1 修订版 `OPT-B1` 与前端纯等价去重（`OPT-A3b/A7/A8`）

1. **`VersionUpdateBar.tsx`**：删除本地静态 `GUIDE_RAW`（`L182-212`），`WuxiaGuideBody` 接收 `{ raw }: { raw?: string }` 并解析渲染，空态安全返回 `'玩法指南暂不可用。'`；`CharacterCreateView.tsx` 传 `registry.bundle.ui_guide`，`PureTextOverlaySheet.tsx` 传 `s.registry.bundle.ui_guide`。
2. **`OPT-A3b`（闭环 `P1-05`）**：`PureTextStatusHeader.tsx` 删除本地重复 `STATUS_META`，直接消费 Wave 1 引擎导出的状态元数据单真源表。
3. **`OPT-A7..A8`**：合并 `PureTextOverlaySheet.tsx`、`ContextQuickTextRow.tsx`、`gameStore.ts` 内部重复样板与 `tokens.css` 高频重复声明组；**严禁改名任何 `.span-*` 类名与既有公共 `data-testid`**。

### 5.2 三主题 WCAG AA 色板与战斗底栏 `.cs-g` 防截断 / Tier C（闭环 `DOMAIN-P1-01`）

1. 仅将 `paper`（宣纸）主题 `--acc` 由 `#8C5A14` 微调为 **`#7F500F`**（0 新增 CSS 变量；全三主题全表面 `>= 4.70:1`）。
2. 新增轻量品阶与 `[新]` 样式类：
   - `.sk-t0 { color: var(--ink2); }` / `.sk-t1 { color: var(--rt3); }` / `.sk-t2 { color: var(--rt4); }` / `.sk-t3 { color: var(--acc); }`
   - `.sk-c2 { border-left: 2px solid var(--rt4); }` / `.sk-c3 { border-left: 3px solid var(--acc); }`
   - `.sk-new { padding: 0 4px; border-radius: 2px; background: var(--df); color: var(--dt); font-size: 11px; font-weight: 700; }`
3. **战斗绝招网格 `.cs-g` 防截断与 Tier C 保护（保留 `.cs-g.is-single` 兼容 `v105:L118` 与 `XX内·自定1合` 兼容 `v105:L122`）**：
   - **2 列防截断细则（闭环 `DOMAIN-P1-01`）**：收紧 `.cs-g > button { padding: 0 5px; gap: 3px; }`（360px 下单键净宽增至 `153px`）、`.cs-g .ir { gap: 3px; }`、`.cs-g strong { font-size: 13px; }`、`.cs-g .ds { font-size: 11px; }`（使 4 汉字自定招 `流云疾刺 20内·自定1合` 总宽 `~138px <= 153px`，5 汉字 `云水连环剑 65内·自定1合` 总宽 `~151px <= 153px`）；若 `360×780` 真机渲染对 5 汉字招或 `内力38/70` 仍有任何 1px 截断，允许对 `.cs-g:not(.is-single) > button` 启用紧凑双行（上行 `[绝] 招名`，下行 `.ds` 代价，`min-height: 44px` 不变）确保 0 省略号截断；
   - **奇数 3 招尾键拉齐居中**：`.cs-g > button:last-child:nth-child(odd) { grid-column: 1 / -1; justify-content: center; gap: 8px; }`；
   - **极端缴械 5~6 招兜底滚动**：`.cs-g { max-height: 112px; overflow-y: auto; }`。

### 5.3 武学页、NPC 抽屉与战中换招文案升级（闭环 `DOMAIN-P1-02/03/04`、`P2-04`）

1. **品阶非纯色双编码与单字槽位标冻结（闭环 `DOMAIN-P2-04`）**：
   - 冻结单字槽位标映射：`剑 / 刀 / 棍 / 鞭 / 拳 / 轻 / 内 / 架 / 学`；
   - 武学页「上场配招」与三分组武功名均赋 `.sk-t${tier}`，门派卡 2/3 档附 `.sk-c2` / `.sk-c3`，槽位标合成为 `[入门·剑]` / `[上乘·拳]` / `[绝学·剑]`；
   - NPC 学武抽屉保持 `v1.1.0` 固定单列 44px `.rs-ls > .rcr` 零跳位结构：`T1~T3` 可学行渲染为 `学 ` + 着色 `入·`/`上·`/`绝·` + 武功名（省去 `学` 后多余中点避免双中点拥挤）；**`T0 基础` 严格保持 `学 · 基本剑法` 无品阶前缀**（100% 兼容 `v101/v102/v110/viewport-smoke`）。
2. **装配效果 1 行同口径精准预览（闭环 `DOMAIN-P1-03`）**：
   - 门派卡标题行下方增 1 行 `.ds`（已装标 `生效：`，未装标 `装后：`）；
   - **兵刃 / 拳脚 / 轻功统一消费 `伤/命/劲/闪/架 > 0` 格式化器**（确保 5 门带 `kf_pp > 0` 轻功如 `流风回雪步` 正确输出 `架+8`）：
     - 常规差值：`有效N(±差值) · 伤/命/劲/闪/架>0项`（正差 `.span-heal`，负差 `.span-damage`，`0` 省括号）；
     - **兵刃未持对应兵器时**：当 `slot === 'weapon' && (!derived.hasWeapon || def.weapon_type !== derived.weaponType)`，**省去虚高 `(+Δ)`**，仅显 `有效N · 伤/命/劲/闪/架>0项 · 需持X`；
     - 轻功跨 `30` 级尾附 `· 解锁速行`；
   - **内功同口径求差（杜绝内限跌血限涨倒挂）**：
     - 定义 `curCapFp = eq.force ? derived.fullFp : p.maxfp`、`curReachableHp = computeFullHp(Math.max(p.maxfp, curCapFp), p.age, derived.sectHpBonus)`；
     - 分别以 `Δfp = projFullFp - curCapFp`、`Δhp = projFullHp - curReachableHp` 计算差值（`0` 省括号）；若 `projFullFp <= p.maxfp` 诚实展示 `内限X（已修Y）`；保留既有 `装后可在「休整」免费打坐涨内力` 提示兼容 `v104:L184`；
   - **上场配招顶卡**：武功名同步赋 `.sk-t${tier}` 并在未降级时紧跟 `有效N`；
   - **基本功与学识被动（零增行）**：在原有 `进度 x/y` 后紧跟实效被动值（`· 根骨+8` / `· 满血+200` / `· 吸血12%` / `· 容貌+8` 等）。
3. **绝招清晰预览（方案 A + 容器 `data-testid` 锁定，闭环 `DOMAIN-P1-04`）**：
   - 外层容器必须保留 **`data-testid="skill-actives-line-${sk.skillId}"`**；
   - 删除旧版每招重复的 `· 装配即上场`；
   - 渲染格式：`绝招·<招名>（<未解锁时显N级解锁> · 耗N内 · 冷N合 · <免合/自定N合>）` + 次行直读 `active.desc`（与战中 `combat-help-drawer` 100% 同源，自动覆盖全 52 招）。
4. **战中换招文案随模式同步（闭环 `DOMAIN-P1-02` & `ENG-P1-04(B)`）**：
   - `ContextQuickTextRow.tsx:L268` 更新为 ``['换招', `战中切招·${isBal ? '每合限1' : '免合'}`]``；
   - `ContextQuickTextRow.tsx:L328` 更新为 `isBal ? '每合限1次 · 不耗回合' : '不耗回合'`（与邻行 `吃药` 100% 对齐）。

### 5.4 `[新]` 标识全链路生命周期与 `gameStore.ts` 修复（闭环 `ENG-P1-02/03`、`DOMAIN-P2-03`）

1. **存储、透传与响应式暴露（闭环 `ENG-P1-03`）**：
   - `WallIdleMeta` 增可选 `newSkills?: string[]`（0 引擎改动、0 破坏 `SaveEnvelope v1` / `WXM1`，老档默认 `[]` 不误亮）；
   - `parseWallIdleMeta` 必须对 `newSkills` 执行字符串数组清洗、去重并与当前 `state.player.skills` 取交集（防 Ghost Badge）；
   - **`mkWallMeta` 及全部 3 处重建点（`settleWallIdleOnState:L782`、`enterPlayingWithState:L867`、`saveToManualSlot:L1440`）必须透传 `newSkills`**，杜绝挂机结算/存盘擦除未读标；
   - **`GameStoreState` 显式暴露响应式只读字段 `newSkills: readonly string[]`**，随 boot / loadSlot / import / deleteSlot / RESET_PLAY_SESSION / dispatchCmd / runInstantBatch 同步更新，禁止 UI 直接读模块闭包 `wallMeta`。
2. **点亮、展示与全路径消除**：
   - **点亮（闭环 `ENG-P1-03`）**：在 `dispatchCmd` 与 `runInstantBatch` 两处写入点做技能差分，严格判定 **`(!prev.skills[id] || prev.skills[id].level <= 0) && next.skills[id].level >= 1`**，且当前非 `skills` 浮层时并入 `newSkills`；
   - **底栏宽度护栏（闭环 `DOMAIN-P2-03`）**：未打开 `skills` 且 `newSkills.length > 0` 时，底部 `tab-skills` 必须渲染无方括号的 `武学` + `<span className="sk-new">新</span>`（`margin-left: 2px`，总宽 `~47~49px <= 52.8px` 等分上限，严禁写 `[新]`）；武学页内条目渲染 `<span className="sk-new nowrap">[新]</span>`；
   - **全路径消除（闭环 `ENG-P1-03` & `DOMAIN-P2-03`）**：进武学页保持亮起不秒消 -> 页内单门互动（装配/设招架/自练/耗潜练/请教/`AUTO_EQUIP_BEST` 变更项）即刻单消 -> **抽统一离页清标辅助，覆盖所有离开 `skills` 浮层的路径**（`setActiveOverlay` 在 `L1326` `'replay'` 提前 return 之前执行、`openNpcFromDialogue:L1358`、`dispatchCmd` 关浮层事件如进战/移动/结局、`returnToCreateScreen:L1294`），清空并持久化 `newSkills: []`。
3. **`gameStore.ts:L617` 免合保护上限提至 `>= 5`（闭环 `ENG-P1-02`）**：
   - 将 `if (++consecutiveFreeAutoTurns >= 2)` 修订为 **`if (++consecutiveFreeAutoTurns >= 5)`**，放行合法 4 免合满配同时保持防死循环熔断。

### 5.5 Wave 2 必过单测、冒烟适配与 7 帧 `360×780 @ 2x` 截图矩阵（闭环 `P0-01/04`、`DOMAIN-P1-04/05`）

1. **既有测试精确适配清单**：
   - **`apps/mobile-web/tests/v012-ux-idle-help.test.tsx:L394-400`**（闭环 `P0-01`）：`anping-demo` 冻结包不含 `ui_guide`，更新 `L398-400` 校验优雅降级文案 `'玩法指南暂不可用。'`（保留 `back-to-more-btn` 与 0 图形断言）；
   - **`apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx:L310-318`**（闭环 `P0-04` & `DOMAIN-P1-04`）：全量适配 `L310-312`（`清风剑法`）、`L314-316`（`两仪柔拳`）为校验 `skill-actives-line-*` 方案 A 标题元标、`active.desc` 及无 `· 装配即上场`，并将 `L318` 的 0 绝招行断言改测 `basic_force` 或学识被动（同时验证 `skill_guiyuan_force` 展示 `归元固气`）；
   - **`apps/mobile-web/tests/viewport-smoke.mjs:L675-707`**：周教头学武抽屉校验首行 `learn-skill-skill_qingfeng_sword` 在首屏可见，同时校验 `learn-skill-basic_sword` 存在于 `.rs-ls` 且含 `学 · 基本剑法`。
2. **新增前端回归单测（`apps/mobile-web/tests/v111-skill-tier-preview-and-combat-deck.test.tsx`）**：
   - 4 档品阶双编码、单字槽位标、三主题 class、武学页与 NPC 抽屉连点升级/装配/消 `[新]` 0 跳位、T0 经典序一致；
   - 同口径内功 `curReachableHp` 差值不倒挂、未持兵刃省 `(+Δ)`、轻功 `架+N` 展示、基本功/学识被动内联、方案 A 绝招描述与 `skill-actives-line-*` 保留；
   - `[新]` 全生命周期（新学亮底栏 -> 挂机结算不丢失 -> 进页不秒消 -> 单门互动单消 -> `setActiveOverlay`/`replay`/`openNpcFromDialogue`/`returnToCreateScreen` 离页全清 -> 刷新不复现 -> 4 槽隔离 -> 旧档不误亮 -> Ghost Badge 过滤）；
   - `T-CBT-02a/b`（双免合连磋 5 场零触发免合保护 + `classic_free` 吸气配 3 免合 4 连执行）、`T-CBT-05b/c`、战中换招文案随 `balanced/classic_free` 切换、`WuxiaGuideBody` 在 `wuxia-world` 5 入口完整渲染与 `anping-demo`/空 mock 优雅降级。
3. **7 帧 `360×780 @ 2x` 真机自渲染截图矩阵（闭环 `DOMAIN-P1-05`，CR 逐帧高清目检）**：
   - `v111-1-skills-paper-tiers-new-preview.png`：宣纸主题武学页（上场配招 `有效N`、4 档色阶 + 2/3px 左线 + `[新]` 标 + 兵刃/内功/轻功 1 行预览 + 方案 A 绝招描述 + 基本功/学识被动内联值）；
   - `v111-2-skills-night-tiers.png`：夜墨主题武学页；
   - `v111-3-skills-terminal-tiers.png`：古屏主题武学页；
   - `v111-4-npc-learn-master-4tiers-and-new-tab.png`：**宣纸主题**打开全 4 档师父 **`玄微真人`** 学武抽屉（同屏含 T3/T2/T1/T0 实检 `--acc #7F500F` on `--bg3` 与 44px 单列齐整），且于**刚习得新功、未切武学页**状态截帧，同步验真底栏 **`武学 新`** 零折行；
   - `v111-5-combat-4-specials-and-help-drawer.png`：4 招 `2×2` 满格（含 5 汉字自定招如玄真剑 `柔剑缠锋`/`云水连环剑`/`御风随势`/`化气卸锋`，实检 0 招名截断）+ 展开「战斗说明」不裁切底栏；
   - `v111-6a-combat-3-specials-anping.png`：安平剑 3 招（`流云疾刺 20内·自定1合` + `燕掠轻身` + `归元固气`），实检 3 招尾键拉齐居中 + 新手 2 列自定招零截断；
   - `v111-6b-combat-disarm-scroll.png`：缴械 5~6 招状态，实检 `.cs-g` `max-height: 112px; overflow-y: auto` 锁高、前 2 行可用招与第 3 行可滚露头、战报区零溢屏。

---

## 六、Wave 3 发布冻结、12 项全量门禁与多轮独立交叉 CR 流程

- **建议 `/ws` 任务 slug**：`v111_release_and_verify`
- **多轮独立交叉 CR 制度（全流程强制）**：
  - **Spec CR Round 2（Phase 2 准出）**：`v111-cr-domain` 与 `v111-cr-eng` 对 Spec v1.1 增量复验签发 `SPEC-SIGN-OFF: PASS`，通过即开分支入波；
  - **Wave 1 Round 1 交叉 CR**：独立领域/平衡 + 工程/复杂战斗对抗 + PM 核验；
  - **Wave 2 Round 1 交叉 CR**：独立 UI/UX（含 7 帧截图目检）+ 工程/包体 + 对抗式测试真实性 + PM 核验；
  - **Round 2 全端合流交叉终审**：Wave 1 + Wave 2 合流并修复全部 R1 缺陷后，四方齐签 `PASS (P0 = 0, P1 = 0, P2 = 0)`；
- **Wave 3 发布冻结与 12 项必过门禁**：
  1. 同步十进制版本号 `1.1.0 -> 1.1.1`（5 份 `package.json`、`ENGINE_VERSION` 及 3 处引擎版本单测断言）；
  2. 更新 `CHANGELOG.md`、`docs/DEVELOPMENT.md` 并归档 `docs/reviews/v1.1.1/v111-acceptance-report.md`；
  3. 跑通 `docs/DEVELOPMENT.md` 全部 **11 项门禁** + **第 12 项**：`anping-demo.bundle.json` SHA-256 逐字节比对、`pnpm-lock.yaml` 0 diff、全量变更文件 UTF-8 无 BOM / LF / 0 Emoji / 0 禁词卫生扫描及 `VIEWPORT_SMOKE_OK`；
  4. 发布双审终签 PASS -> `/ws seal` 全任务 `0444` 封存 -> **获用户显式发版授权后** 快进合入 `main`、打 `v1.1.1` 标签、经代理推送、盯绿 GitHub Actions 双 Job 并完成线上 GitHub Pages `6/6` HTTP 200 + `6/6` SHA-256 SRI 实测验真。
