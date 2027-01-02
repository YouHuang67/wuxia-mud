# `wuxia-mud` `v1.1.5`「去血条内力条·全文字化状态直观呈现」冻结设计规格书（Spec v1.1）

- **规格书状态**：**`SPEC v1.1 — CLOSED ALL R1 ENG-CR (1×P0 + 4×P1 + 3×P2)`**——基于用户正式拍板（「那还是 A 吧，写实点吧，继续更新」）、红队盲排挑战（`#1148` `6×P1 + 5×P2`）及独立工程 CR R1（`#1155` `1×P0 + 4×P1 + 3×P2`）全量修订收口，供 `v115-cr-eng` R2 快速终签并转入 Wave 1 / Wave 2 / Wave 3 实施。
- **版本与基线锚点**：
  - 承接线上基线：`v1.1.4`（`main @ 8f2ad2d`；`code_gzip9 = 183,993 B` [JS `179,605 B` + CSS `4,388 B`]；`world_gzip9 = 112,056 B`；`anping-demo.bundle.json` SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`；`/ws` `74/74` Sealed；`59/59` 文件 `372/372` 用例全绿；`786/0/0` 平衡）。
  - 关联文档：[v115-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-control-ledger.md)、[v115-puretext-status-proposal.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-puretext-status-proposal.md)、[proposal-cr-challenger.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/proposal-cr-challenger.md)、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/spec-cr-eng.md)、[research-puretext-state-lexicon.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/research-puretext-state-lexicon.md)、[research-puretext-status-ux.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/research-puretext-status-ux.md)。
- **核心铁律（`LAW-115-01..05` 不可逾越）**：
  1. **真·零进度条与零 ASCII 伪条**：全仓彻底清除 `.vs-bar`/`.vs-fill`/`.vs-cap` 3 根进度条，严禁任何字符条/渐变伪条，不设“显条开关”；
  2. **写实强单调盲排无歧义**：气血 7 阶 + 内伤 3 阶（我方撞顶附 `·吸气已满`）+ 内力 6 阶 100% 严格单调，顶栏与战报（受击 + 毒发）低血阈值 100% 同频无倒挂；
  3. **三主题 WCAG AA 零新色值**：0 新增 CSS 颜色变量，宣纸/墨夜/古屏全色对实算 `>= 5.27:1`，古屏精准防撞色不破胶囊实线边框；
  4. **手动决策零盲区与 `360×780` 稳态**：保留完整决策闭环（含同档实变 `150ms` 轻脉动与 `partial`/撞顶吸气战报分流）、无窄屏挤压截断；
  5. **工程零回归与务实包体硬门禁（闭环 `ENG-SPEC-P0-01`）**：`content/core/**` 与 `anping_demo/**` 绝对冻结（`anping-demo.bundle.json` 严格 `0` diff），PRNG `0` 漂移、`786/0/0` 平衡 `0` 漂移，**JS 严禁硬编码任何新中文兜底串**；发布硬门禁锁死 **`code_gzip9 <= 184,120 B < 184,320 B`**（距 180 KiB 红线恒留 `>= +200 B` 安全余量，同时在 Wave 1/2 白名单内执行纯等价减重优化，力争压回 `<= 183,993 B`）。

---

## 一、已锁定的用户终裁与产品语义规范

### 1.1 用户拍板总裁决（`#1152` 锁定 + R1 ENG-CR 校准）

| 决策维度 | 最终锁定方案 | 说明 |
| :--- | :--- | :--- |
| **战斗顶栏骨架** | **方案 A：素笺双联精简卡** | 保留极轻素笺双卡框、左 `3px` 青/丹细竖标与 `[我]`/`[敌]` 方印；删尽全部 3 根条形控件；常规顶栏由 `238px` 降至 `144px`（带单行状态 `168px`，新手无内 `123px`），净释 `84~122px` 给战报舞台 |
| **气血 7 阶写实词梯** | `毫发无伤` → **`略受微伤`** → `轻伤在身` → `伤势不轻` → `身负重伤` → `伤重垂危` → `命悬一线` + `已落败` | 采纳用户「写实点吧」指令：阶 1（80~99%）锁死写实词 **`略受微伤`**，其余 6 阶 + 击倒态全部 4/3 字等齐 |
| **内伤 3 阶与吸气撞顶** | **`轻内伤 / 内伤颇重 / 内伤沉重`** + 仅战斗我方撞顶 **`·吸气已满`** | 全轴锁定「内伤」词根，消除 `经脉受损` 与定身/中毒串味；`·吸气已满` 直连底部灰显 `吸气` 钮，消除 `封顶` 歧义 |
| **内力 6 阶与全端前缀** | 统一前缀 **`内力`**；`真气充盈 / 真气尚足 / 真气半耗 / 真气不济 / 丹田将空 / 气海枯竭` + `尚未修内` | 全端统一称「内力」（告别 `内力/内息/真气` 三词割裂）；敌方维持不显内力 |
| **敌我态势词** | **不设顶栏态势词** | `.cb-bar` 播放期仅余 `116px` 必截断 + JS `+46 B` 破预算；纯靠右列同轴 7 阶词 × 5 色温自然对比高下 |
| **纯自益 0 段架势节奏** | **压为 2 拍（纳入 Wave 1）** | 仅 14 招纯自身增益 0 段架势技（如 `掠雪惊鸿`/`玉霜护体`/`归元固气`/`凝掌成锋`）合并 `exchange + posture` 至 Beat 2，消除 `速度 慢` 下 `360ms` 半拍空顿；1 招敌向减益 0 段技（`act_xuanying_miyan`）保持 3 拍悬念；`0` PRNG 漂移（引擎 JS 约 `+36~43 B` 已诚实纳入总包账本） |

### 1.2 四维状态语义、阈值与三主题 WCAG AA 精确映射表

#### A. 气血标尺（`combat_prose.hp[0..7]`，复用 `computeInjuryTierIndex(hp, fullHp)` 粗化表 `HP_SCALE = [0,1,1,1,2,3,4,4,5,6,6]`）

| 标尺阶 `scaleIdx` | `computeInjuryTierIndex` 原始档 | 气血占全盛比 (`Math.floor(hp*100/fullHp)`) | `combat_prose.hp[i]` | 战斗顶卡色类 | 探索顶栏色类 | 最低对比度（三主题全底） |
| :---: | :---: | :---: | :---: | :--- | :--- | :---: |
| **`0`** | `0` | `100%` | `毫发无伤` | `span-heal` (`--hl`, `600`) | 满态无内伤保留 `hp-num span-heal` **`气血充盈`**；有内伤时走下方对应伤档 | `5.91:1` |
| **`1`** | `1, 2, 3` | `80% ~ 99%` | **`略受微伤`** | `span-parry` (`--rt3` / 古屏 `--rt4`) | `hp-num span-parry` | `5.38:1` |
| **`2`** | `4` | `60% ~ 79%` | `轻伤在身` | **`.vs-n`**（默认主墨 `--ink`, `600`） | **`hp-num`**（直用 `hp-num` 保 `700` 字重，不叠 `.vs-n`，`P2-03`） | `9.82:1` |
| **`3`** | `5` | `40% ~ 59%` | `伤势不轻` | `span-accent` (`--acc`, `700`，古屏虚底线) | `hp-num span-accent`（古屏虚底线） | `5.68:1` |
| **`4`** | `6, 7` | `20% ~ 39%` | `身负重伤` | `span-damage` (`--dmg`, `700`) | `hp-num span-damage` | `5.48:1` |
| **`5`** | `8` | `10% ~ 19%` | `伤重垂危` | `hcb`（宣纸/墨夜实底反白，古屏琥珀反黑；保留原词） | `hcb`（`explore-hp-crit-badge`，**无 `[危急]` 前缀**） | `5.65:1` |
| **`6`** | `9, 10` | `1% ~ 9%` | `命悬一线` | `hcb`（保留原词） | `hcb`（`explore-hp-crit-badge`，**无 `[危急]` 前缀**） | `5.65:1` |
| **`7` (`KO`)** | `hp <= 0`（优先短路） | `0%` | `已落败` | `ds`（`--ink3`，**不进 `.hcb`**） | `hp-num ds` | `5.27:1` |

> **关键边界与同频规则**：
> 1. `hp <= 0` **必须最先短路**返回 `scaleIdx = 7`（`已落败` / `.ds`），绝不进入 `<20%` `.hcb` 分支；
> 2. 我方在 `scaleIdx === 5 || scaleIdx === 6`（`1% ~ 19%`）时直接以 `.hcb` + `data-testid="combat-self-crit-badge"` 渲染 `伤重垂危` 或 `命悬一线`（不再覆写为笼统 `气血危急`）；敌方同条件同样渲染 `.hcb`；
> 3. **战报受击 + 毒发双处同屏对齐（闭环 `ENG-SPEC-P1-02`）**：`combat.ts:1515`（`emitStrikeTurn`）与 `combat.ts:2252`（`emitPoison`）共享局部函数 `critStamp(isEnemyTarget, tier)`，玩家 `tier === 8`（10~19%）盖 `[己垂危]` 对齐顶栏 `伤重垂危`，`tier >= 9`（1~9%）盖 `[命悬一线]` 对齐顶栏 `命悬一线` + `patches.yaml` `ts["9"]` `气若游丝，难支数合`。

#### B. 内伤标尺（`combat_prose.in[0..3]`，仅在 `fullHp > 0 && maxhp < fullHp` 时触发）

| 有效上限比 (`maxhp * 100 / fullHp`) | `in` 索引 | 基础词（敌卡 / 探索顶栏 / 人物页） | 仅战斗我方撞顶 (`hp >= maxhp`) | 语义色阶类名 |
| :---: | :---: | :---: | :---: | :--- |
| `>= 80%` (`maxhp * 100 >= fullHp * 80`) | `0` | **`轻内伤`** | **`轻内伤·吸气已满`** | `span-accent` (`--acc`) |
| `55% ~ 79%` (`maxhp * 100 >= fullHp * 55`) | `1` | **`内伤颇重`** | **`内伤颇重·吸气已满`** | `span-accent` (`--acc`) |
| `< 55%` (`maxhp * 100 < fullHp * 55`) | `2` | **`内伤沉重`** | **`内伤沉重·吸气已满`** | `span-damage` (`--dmg`) |

#### C. 内力标尺（`combat_prose.ft[0..5]` + `尚未修内`，前缀全端统一 **`内力`**）

| `ft` 索引 | 判定公式（全整数防浮点误差） | `combat_prose.ft[i]` | 战斗副行色类（0 新变量，省 `.vs-b`） | 探索顶栏后缀规则 |
| :---: | :--- | :---: | :--- | :--- |
| *哨兵* | `maxfp <= 0`（含 `5/0` 异常态） | **`尚未修内`** | `ds` (`--ink3`) | 不显示 |
| **`0`** | `fp <= 0` | **`气海枯竭`** | `span-damage` (`--dmg`, `700`) | 满血无内伤时轻附 `· 气海枯竭` |
| **`1`** | `fp * 100 < maxfp * 15` | **`丹田将空`** | `span-damage` (`--dmg`, `700`) | 满血无内伤时轻附 `· 丹田将空` |
| **`2`** | `fp * 100 < maxfp * 35` | **`真气不济`** | `span-accent` (`--acc`, `700`) | 满血无内伤时轻附 `· 真气不济` |
| **`3`** | `fp * 100 < maxfp * 55` | **`真气半耗`** | **`.vs-n`**（默认主墨 `--ink`, `600`） | 满血无内伤时轻附 `· 真气半耗` |
| **`4`** | `fp * 5 < maxfp * 4` (`< 80%`) | **`真气尚足`** | `realm-tier-4` (`--rt4`) | 满血无内伤时轻附 `· 真气尚足` |
| **`5`** | `fp * 5 >= maxfp * 4` (`>= 80%`) | **`真气充盈`** | `realm-tier-4` (`--rt4`) | 满血满内不显示后缀（0 噪音） |

---

## 二、Wave 1 实施契约：`content-schema` + `anping_town/patches.yaml` + `engine`

- **建议 `/ws` 任务名**：`20270102_v115_wave1_schema_prose_and_engine`
- **严格文件白名单**：
  - `packages/content-schema/src/types.ts`
  - `packages/content-schema/src/schemas.ts`
  - `content/packs/anping_town/patches.yaml`
  - `packages/content-schema/dist/wuxia-world.bundle.json`（构建产物；`anping-demo.bundle.json` 必须 `0` diff）
  - `packages/engine/src/combat.ts`
  - `packages/content-schema/tests/v111-schema-patches-and-guards.test.ts`
  - `packages/engine/tests/v114-pure-prose-and-harmony.test.ts`
  - `packages/engine/tests/v115-puretext-status-and-beats.test.ts`（新增专项套件）
- **绝对禁碰**：`content/core/**`（含 `realms.yaml`）、`content/packs/anping_demo/**`、`packages/engine/src/{formulas,prng,auto,stats,queries,save}.ts`、`apps/mobile-web/**`、`apps/cli-runner/**`。

### 2.1 `packages/content-schema/src/{types,schemas}.ts` 精确契约

1. **`CombatProseBankDef`**（[types.ts#L774-L797](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L774-L797)）：
   - `ft` 升级为 **6 元组**：`[string, string, string, string, string, string]`（升序 `气海枯竭..真气充盈`）；
   - 新增 3 个可选字段（保持 `CombatProseBankDefSchema.strict()`，总键数增至 **14 键**）：
     - `hp?: [string, string, string, string, string, string, string, string];`（7 阶写实气血词 `[0..6]` + 击倒态 `[7]` `已落败`）
     - `in?: [string, string, string, string];`（3 阶内伤 `[0..2]` + 战斗我方撞顶词 `[3]` `吸气已满`）
     - `ih?: [string, string];`（2 条吸气分流尾句：`[0]` 内力见底部分吸气，`[1]` 外伤已平内伤撞顶）
2. **`CombatProseBankDefSchema`**（[schemas.ts#L129-L188](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L129-L188)）：
   - 所有新增/升级元素一律复用 `CombatProsePlainTextSchema`（强制 **0 阿拉伯数字、0 Emoji、0 非法占位符**）；
   - `ft` 改为 6 元组 `z.tuple([CombatProsePlainTextSchema x 6])`；
   - `hp` 为 `z.tuple([CombatProsePlainTextSchema x 8]).optional()`；
   - `in` 为 `z.tuple([CombatProsePlainTextSchema x 4]).optional()`；
   - `ih` 为 `z.tuple([CombatProsePlainTextSchema x 2]).optional()`；
   - 验证 `anping-demo` 编译产物仍严格不含 `combat_prose` 键且 `zod_leaks = 0`。

### 2.2 `content/packs/anping_town/patches.yaml` 精确契约

1. **`combat_prose` 字段更新**（[patches.yaml#L58-L103](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L58-L103)）：
   - 修改 `ts["9"]`：`伤重垂危，难支数合` → **`气若游丝，难支数合`**；
   - 升级 `ft`：`[气海枯竭, 丹田将空, 真气不济, 真气半耗, 真气尚足, 真气充盈]`；
   - 新增 `hp`：`[毫发无伤, 略受微伤, 轻伤在身, 伤势不轻, 身负重伤, 伤重垂危, 命悬一线, 已落败]`；
   - 新增 `in`：`[轻内伤, 内伤颇重, 内伤沉重, 吸气已满]`；
   - 新增 `ih`：`[真气见底，仅略缓伤势, 外伤已平，内伤犹存]`。
2. **`ui_guide` 第五章同步**（[patches.yaml#L49-L51](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L49-L51)）：
   - `看懂战局|` 更新体态示例为 `（毫发无伤→轻伤在身→伤势不轻→身负重伤→命悬一线）`（保留 `古金`/`朱砂`/`淡青`/`松青`/`点顶栏「说明」可查精确血内` 原句）；
   - `外伤与内伤|` 增补 `内伤吸气已满须服药或战后运功疗伤`（保留 `血少外伤`、`血限降内伤`、`运功疗伤`、`金创药` 关键子句）。
3. **重编产物校验**：`wuxia-world.bundle.json` `world_gzip9` 约 `~112,196 B`（`+~140 B` << `262,144 B`），**`anping-demo.bundle.json` SHA-256 严格等于 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）**。

### 2.3 `packages/engine/src/combat.ts` 精确改动（4 处，0 PRNG 漂移、0 战斗公式改动）

1. **受击 + 毒发双处低血红印对齐（闭环 `ENG-SPEC-P1-02`）**：
   - 抽取共享局部函数（兼省约 `9 B` gz9）：
     ```ts
     const critStamp = (isEnemyTarget: boolean, tier: number) =>
       isEnemyTarget ? '敌垂危' : tier >= 9 ? '命悬一线' : '己垂危';
     ```
   - 同步接入 **[combat.ts#L1514-L1516](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1514-L1516)**（`emitStrikeTurn`：`allStamps.push([1, critStamp(isP, nextTier), 'danger'])`）与 **[combat.ts#L2250-L2253](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2250-L2253)**（`emitPoison`：`st(critStamp(isEnemyTarget, nextT), 'danger')`）；
   - 确保玩家无论因受击还是中毒跌入 `10~19%`（`tier 8`）均盖 `[己垂危]`、跌入 `1~9%`（`tier >= 9`）均盖 `[命悬一线]`，敌方恒为 `[敌垂危]`。
2. **纯自益 0 段架势技 2 拍化（闭环 `ENG-SPEC-P2-01` 精确口径）**（[combat.ts#L1824-L1837](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1824-L1837)）：
   - 判定 `const hasEnemyEff = effs.some((se) => se.target === 'enemy') || (move.target_stun_rounds ?? 0) > 0;`
   - `const hdrSpans = buildHeaderSpans(aName, skill.name, move, castProse);`
   - `const castSpans = splitRegexSpans(castProse, /(「[^」]+」)/, 'accent');`
   - 若 `hasEnemyEff` 为真（全仓 1 招：`act_xuanying_miyan`）：维持 3 拍 `[opening, exchange, posture(applyFrameAtBeat: true)]`；
   - 若 `hasEnemyEff` 为假（全仓 14 招纯自身确定性增益，如 `掠雪惊鸿`/`玉霜护体`/`归元固气`/`凝掌成锋`）：压为 2 拍：
     ```ts
     [
       { beatKind: 'opening', spans: hdrSpans },
       { beatKind: 'posture', applyFrameAtBeat: true, spans: [...castSpans, pl('\n'), ...postureSpans] },
     ]
     ```
   - 影响口径核实：`pushCombatBlock`（[combat.ts#L1187-L1189](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1187-L1189)）生成的 **`block.spans`、`recentLog` 与移动端终态文本比特级等价**；CLI 终端（[renderer.ts#L49-L56](file:///D:/projects/wuxia-mud/apps/cli-runner/src/renderer.ts#L49-L56)）由 3 拍标签（`〔起势〕`/`〔拆招〕`/`〔态势〕`）合并为 `〔起势〕`/`〔态势〕` 2 拍输出，4 份既有 CLI 单测 `0` 回归。
3. **吸气战报消费 `partial` 与内伤撞顶态（闭环 `ENG-SPEC-P2-02` 1 点外伤边界）**（[combat.ts#L2518-L2528](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2518-L2528)）：
   ```ts
   const [spentFp, recoveredHp, partial] = computeInhaleOutcome(missingHp, p.fp, playerStats.slots.force.effectiveLevel);
   ...
   const tail =
     prevTier >= 8 && nextTier < 8
       ? pickDet(cp?.pv[3], '气息渐稳', state.eventSeq, c.round, p.hp, 14)
       : partial && p.hp < p.maxhp
         ? (cp?.ih?.[0] ?? '气息渐稳')
         : p.hp >= p.maxhp && p.maxhp < playerStats.fullHp
           ? (cp?.ih?.[1] ?? '气息渐稳')
           : pickDet(cp?.fx[2], '气息渐稳', state.eventSeq, c.round, p.hp, 14);
   ```
   - 仅复用既有 `'气息渐稳'` 兜底（`0` 新增中文兜底串进 JS、`0` PRNG 消耗）；`partial && p.hp < p.maxhp` 防止 `missingHp === 1 && fp === 1` 时外伤已回满却误报「仅略缓伤势」。

### 2.4 Wave 1 测试迁移与新增清单

1. **迁移 [v111-schema-patches-and-guards.test.ts#L266](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts#L266)**：更新 `Object.keys(cp).sort()` 为 **14 键** `['d', 'ft', 'fx', 'hp', 'ih', 'in', 'm', 'p', 'pv', 'rl', 'rls', 'ss', 'st', 'ts']`，并断言 `cp.hp` 8 项、`cp.in` 4 项、`cp.ft` 6 项、`cp.ih` 2 项及禁阿拉伯数字/Emoji 拒绝校验。
2. **迁移 [v114-pure-prose-and-harmony.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v114-pure-prose-and-harmony.test.ts)**：
   - `L607`（`act_lingxue_yushuang`）与 `L627`（`act_bagua_ningzhang`）：断言 `beats` 长度为 `2` 且 `getBeat(b, 'posture')?.spans` 包含 `{ kind: 'parry', text: '气机护身' }` / `{ kind: 'parry', text: '蓄势待发' }`；`L642`（`act_xuanying_miyan`）保持 3 拍不变；
   - `L1110`（14% 危血重架，闭环 `ENG-SPEC-P2-03`）：按终态档位稳健断言 `computeInjuryTierIndex(st.player.hp, st.player.fullHp) >= 9 ? '命悬一线' : '己垂危'`，防止偶发削血跨过 10% 线导致测试脆性。
3. **新增 `packages/engine/tests/v115-puretext-status-and-beats.test.ts`**：
   - 验证 `wuxia-world` `combat_prose.{hp,in,ft,ih,ts["9"]}` 精确值与 `anping-demo` `0` diff；
   - 验证受击 **与毒发（`emitPoison`）**双通道下玩家 `10~19%` 盖 `[己垂危]`、`<10%` 盖 `[命悬一线]` + `ts["9"]` `气若游丝，难支数合`；
   - 验证吸气 4 分支（绝境脱险 `pv[3]`、内力耗尽 `partial && hp < maxhp` -> `ih[0]`、1 点外伤边界 `partial && hp === maxhp` 不误报 `ih[0]`、吸满撞内伤顶 -> `ih[1]`、常规回血 `fx[2]`）且 `0` PRNG 漂移；
   - 验证全 15 招 0 段架势技按 14 纯自益（2 拍、`applyFrameAtBeat: true` 在 Beat 2、`block.spans` 无双重 `\n\n`）vs 1 敌向减益（3 拍）精确分流。

---

## 三、Wave 2 实施契约：`apps/mobile-web` 零进度条纯文字状态与全端统一

- **建议 `/ws` 任务名**：`20270102_v115_wave2_mobile_web_barfree_ui`
- **严格文件白名单**：
  - `apps/mobile-web/src/store/gameStore.ts`
  - `apps/mobile-web/src/ui/PureTextStatusHeader.tsx`
  - `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx`
  - `apps/mobile-web/src/styles/tokens.css`
  - 8 份迁移测试（见 §3.5）+ 新增 `apps/mobile-web/tests/v115-barfree-puretext-status.test.tsx`
  - 6 张三主题 `360×780 @ 2x` 高清实拍图（存 artifact 目录验收，绝不入 Git）
- **绝对禁碰**：`packages/**`、`content/**`、`apps/cli-runner/**`、`apps/mobile-web/src/ui/ContextQuickTextRow.tsx`（休整抽屉与 `combat_help` 精确数值查数口保持 0 改动）。

### 3.1 `apps/mobile-web/src/store/gameStore.ts` 精确契约（严禁新增中文兜底串进 JS！）

1. **核心包体避坑与紧凑写法铁律（配合 `ENG-SPEC-P0-01`）**：
   - `anping-demo`（`reg.bundle.combat_prose` 缺失）回退时**严禁在 `gameStore.ts` 中硬编码新中文词表**（实测会额外增 `+138 ~ +174 B` JS `gz9`）；
   - 实施时应优先以**极简聚合/共享小函数**减少导出符号和重复参数传递（例如单函数解析内部索引并供 `PureTextStatusHeader.tsx` / `PureTextOverlaySheet.tsx` 复用，避免冗余包装函数浪费 JS 字节）。
2. **状态解析逻辑契约**（[gameStore.ts#L307-L323](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L307-L323)）：
   - `HP_SCALE = [0, 1, 1, 1, 2, 3, 4, 4, 5, 6, 6]`；
   - **气血标尺索引 `getInjuryScaleIndex(hp, fullHp)`**：`hp <= 0` 返回 `7`；否则 `HP_SCALE[clampInt(computeInjuryTierIndex(hp, fullHp), 0, 10)]!`（`0..6`）；
   - **气血展示词 `getExternalInjuryShort(hp, fullHp, reg, raw?)`**：
     - **优先读 `reg.bundle.combat_prose?.hp?.[getInjuryScaleIndex(hp, fullHp)]`**——一处根治 `combat.ts:1128` 与 `gameStore.ts:1215` 双源头 `pf.targetInjuryText` 在逐拍播放期闪回旧词 `衣衫染血` 的暗坑！
     - 仅当 `reg.bundle.combat_prose?.hp` 缺失（`anping-demo`）时，退回原逻辑 `hp <= 0 ? '已落败' : (raw ?? getEnemyExternalInjury(hp, fullHp, reg)).split('，')[0]!`。
   - **内伤档位与展示词 `getInternalInjuryBand(maxhp, fullHp)` / `getInternalInjuryLabel(maxhp, fullHp, reg, capped = false)`**：
     - `fullHp <= 0 || maxhp >= fullHp` -> `0` / `''`；
     - `maxhp * 100 >= fullHp * 80` -> `1`；`maxhp * 100 >= fullHp * 55` -> `2`；否则 `3`；
     - `inBank = reg.bundle.combat_prose?.in`；主词 `inBank ? inBank[b - 1]! : (b === 3 ? '重内伤' : '内伤')`（0 新中文兜底串）；仅当 `capped && inBank` 时拼 `·${inBank[3]}`（即 `·吸气已满`）。
   - **内力档位与展示词 `getInnerQiTierIndex(fp, maxfp)` / `getInnerQiLabel(fp, maxfp, reg)`**：
     - `maxfp <= 0` -> `-1` / `'尚未修内'`（含 `5/0` 异常态）；
     - `fp <= 0 -> 0`；`fp * 100 < maxfp * 15 -> 1`；`fp * 100 < maxfp * 35 -> 2`；`fp * 100 < maxfp * 55 -> 3`；`fp * 5 < maxfp * 4 -> 4`；否则 `5`；
     - `ft` 存在取 `ft[idx]`；缺失（`anping-demo`）映射回既有 5 项 `DEFAULT_FP_TIERS[idx > 1 ? idx - 1 : idx]!`（0 新中文兜底串，且兼容 `v114:420` `40/100 -> 内息半耗`）。

### 3.2 `apps/mobile-web/src/ui/PureTextStatusHeader.tsx` 精确契约（方案 A 素笺双联精简卡）

1. **彻底移除进度条代码**（[PureTextStatusHeader.tsx#L162-L264](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L162-L264)）：
   - 删除 `hpBand`、`selfBand`、`selfTone`、`bar(...)` 全部定义与 3 处 `bar(...)` 调用（`combat-self-hp-bar`、`combat-self-fp-bar`、`combat-enemy-hp-bar` 及 `.vs-cap` 节点）。
2. **统一色阶映射数组（闭环 `ENG-SPEC-P1-03`，严禁使用 `.vs-hp`！）**：
   - `const HP_CLS = ['span-heal', 'span-parry', 'vs-n', 'span-accent', 'span-damage', 'hcb', 'hcb', 'ds'] as const;`
   - `const FP_CLS = ['span-damage', 'span-damage', 'span-accent', 'vs-n', 'realm-tier-4', 'realm-tier-4'] as const;`
3. **气血右列节点 `injNode(hp, full, isSelf, raw?, tid?)`**：
   - `idx = getInjuryScaleIndex(hp, full)`；`txt = getExternalInjuryShort(hp, full, registry, raw)`；
   - `cls = HP_CLS[idx]!`；`resolvedTid = isSelf && (idx === 5 || idx === 6) ? 'combat-self-crit-badge' : tid`；
   - 返回带 `key={hp}` 与 `data-fade={prefs.textFade ? 'true' : undefined}` 的 `<span>`（同档实扣血/回血触发 `@keyframes fi` `150ms` 轻脉动，血量未变不闪，零 Hook 零定时）。
4. **体态副行 `.vs-m`（按需渲染，零跳位双轴）**：
   - **我方卡**：当 `showFp || selfInBand > 0` 时渲染 `<div className="rb vs-m">`：
     - 左侧（仅 `showFp` 为真，其中 `showFp = Boolean(aMaxFp || aFp || collectPlayerCombatActives(state, registry).length)`）：`<span className="vs-fp" data-testid="combat-self-fp-text">内力 <span className={fpCls}>{fpLabel}</span></span>`（统一前缀 **`内力`**，无中点，且受 `.vs-m > :not(.vs-fp)` 保护恒定锚左绝不右跳！）；
     - 右侧（仅 `selfInBand > 0`）：`<span className={selfInCls} data-testid="combat-self-internal-injury">{getInternalInjuryLabel(aMaxHp, aFullHp, registry, aHp >= aMaxHp)}</span>`（匹配 `.vs-m > :not(.vs-fp) { margin-left: auto; }` 恒定贴右）。
   - **敌方卡**：仅 `enemyInBand > 0` 时渲染 `<div className="rb vs-m">`，内含唯一右对齐节点 `<span className={enemyInCls} data-testid="combat-enemy-internal-injury">{getInternalInjuryLabel(tMaxHp, tFullHp, registry, false)}</span>`（**敌方绝不附 `·吸气已满`**，匹配 `.vs-m > :not(.vs-fp)` 自动右对齐于敌方气血正下方）。
5. **战中状态胶囊 `.vs-sts`**：
   - 移除 `mkPills(...)` 原 [L204-L207](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L204-L207) 内伤追加逻辑，`.vs-sts` 专注展示回合制 Buff/Debuff（维持 `slice(0, 4) + '+N'` 与优先序，3 态单行稳住、4~5 态稳折 2 行）。保留 `combat-enemy-status-badges` 挂点（有 `enemyPills` 挂 `.vs-sts`，否则挂敌方 `injNode`）。
6. **探索顶栏同步（闭环 `ENG-SPEC-P2-03` 字重精确化）**（[PureTextStatusHeader.tsx#L278-L312](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L278-L312)）：
   - 满血无内伤（`p.hp >= p.maxhp && !hasInternalInjury`）：保留松青 `气血充盈`（`.hp-num.span-heal`），`p.maxfp > 0 && p.fp * 5 < p.maxfp * 4` 时轻附新 6 阶内力词（`.ms` `· ${getInnerQiLabel(...)}`）；
   - 受伤或负内伤：按 `selfScale = getInjuryScaleIndex(p.hp, derived.fullHp)` 渲染同源 7 阶词与色类——**阶 2（`60~79%`）直用 `hp-num`（保持 `700` 字重，不叠 `600` 字重 `.vs-n`）**；`selfScale === 5 || selfScale === 6`（`<20%`）直接以 `snt('hcb', 'explore-hp-crit-badge', injShort)` 渲染（**去掉冗余 `[危急]` 前缀**）；
   - 若 `hasInternalInjury`：附加 `snt(inBand === 3 ? 'span-damage' : 'span-accent', 'explore-internal-injury-tag', getInternalInjuryLabel(p.maxhp, derived.fullHp, registry, false))`（**探索顶栏不附 `·吸气已满`**，右侧 `<= 145px` 守护左侧地名与 `· 临时存放` 零截断）。

### 3.3 `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx` 最小同步

- 仅更新 [PureTextOverlaySheet.tsx#L253](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L253)：将硬编码 `内伤（满血上限 ${charVm.fullHp}）` 改为 `${getInternalInjuryLabel(charVm.maxhp, charVm.fullHp, registry, false)}（满血上限 ${charVm.fullHp}）`（色类随轻重走 `span-accent`/`span-damage`，3 阶词均含 `内伤` 兼容旧测、不附 `·吸气已满`）。`L251` 气血与 `L257` 内力自动跟随共享函数升级（0 叠词）。

### 3.4 `apps/mobile-web/src/styles/tokens.css` 精确增删清单（闭环 `ENG-SPEC-P1-01` & `P1-03`）

- **彻底删除 7 条进度条规则**（[tokens.css#L128-L135](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L128-L135)）：
  - 删除 `.vs-fill.is-d`（保留 `.vs-tag.is-e { background: var(--dmg); }`）、`.vs-bar`、`.vs-cap`、`.is-f .vs-bar`、`.vs-fill`、`.vs-fill.is-w`、`.is-f .vs-fill`。
- **紧凑方案 A 排版与 4 项硬护栏（0 新色值变量、严禁 `.vs-hp`、严禁 `:last-child:first-child`！）**：
  - `.vs-box { padding: 6px 10px; background: var(--bg2); display: flex; flex-direction: column; gap: 6px; }`
  - `.vs-c { padding: 6px 10px; background: var(--bgp); border: 1px solid var(--ln); border-left: 3px solid var(--hl); border-radius: 4px; display: flex; flex-direction: column; gap: 4px; }`
  - `.vs-r { flex: 0 0 auto; white-space: nowrap; font-size: 13.5px; }`（防超长名挤折气血词）
  - **`.vs-n { color: var(--ink); font-weight: 600; }`**（替代已废弃 `.vs-hp`，零冲突守住 `v114:55` 与 `v108:247`！）
  - `.vs-m { font-size: 12.5px; line-height: 1.35; color: var(--ink2); }`
  - **`.vs-m > :not(.vs-fp) { margin-left: auto; }`**（**闭环 `ENG-SPEC-P1-01`**：95% 常规回合 `.vs-fp` 恒定锚左绝不右跳，仅内伤节点无论我方新手还是敌方均恒定锚右贴齐气血列！）
  - `.vs-sts > span { padding: 1px 7px; border: 1px solid; border-radius: 4px; background: var(--bg2); font-size: 12px; font-weight: 700; line-height: 1.25; white-space: nowrap; }`
  - `:is(.tbk, .vs-r > span)[data-fade="true"] { animation: fi 150ms ease-out; }` 及 `@media (prefers-reduced-motion: reduce)` 同步覆盖
  - **`[data-theme="terminal"] :is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent { border-bottom: 1px dotted var(--acc); }`**（精确收窄不误伤 `.vs-sts > span` 胶囊边框，同时覆盖探索顶栏 `.hpc`）。

### 3.5 Wave 2 测试迁移（8 份，闭环 `ENG-SPEC-P1-04` 全部行号与夹具陷阱）+ 新增套件 + 实拍验真

| 序号 | 测试文件 | 精准迁移要点（已逐行核实全仓 59 测无遗漏） |
| :-: | :--- | :--- |
| 1 | [viewport-smoke.mjs#L894-L927](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L894-L927) | 反转 `hpBarHeight >= 9` 为 **永久零条守卫**（`.vs-bar, .vs-fill, .vs-cap, progress, meter` 数量严格 `=== 0`）；常规开局战斗顶栏门禁收紧为 `95 <= headerHeight <= 210`（注：仅测常规态，防误杀极限双边 4 态压测 `261~267px`），保持 `selfWidth === enemyWidth` 与 0 横向溢出 |
| 2 | [v114-pure-prose-ui-and-harmony.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v114-pure-prose-ui-and-harmony.test.tsx) | **保留 `L55` `not.toMatch(/\.vs-hp\b/)` 0 改动**；`L66` 改为断言 `tokens.css` **不含** `.vs-bar`/`.vs-fill`/`.vs-cap`；**`L72` 更新古屏正则为 `:is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent`**；`L151-156` 迁移 6 阶内力；`L195/206-210` 迁移 `内力 真气尚足` 与 `.vs-m` `combat-self-internal-injury`（`内伤颇重`/`内伤沉重`+`·吸气已满`）；**`L222-L223` 修正四舍五入陷阱夹具**（`0.55 -> 0.50` `<55%` 触发 `内伤沉重`、`0.24 -> 0.15` `<20%` 触发 `.hcb` 原词 `伤重垂危`）；`L266-315` 迁移探索顶栏 7 阶色与无 `[危急]` `.hcb`（**`L311` 夹具 `0.25 -> 0.15`** `<20%`）及 3 阶内伤无 `·吸气已满`；`L381-382` 迁移人物页 `气血 毫发无伤`/`内力 真气充盈` |
| 3 | [controls-and-combat.test.tsx#L167,L199-L241](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/controls-and-combat.test.tsx#L167) | **勘误注意**：`L167` 使用 `loadAnpingDemoRegistry()`（无 `combat_prose`），满态词为 **`气息匀长`**（非 `毫发无伤`）！逐拍防剧透改为断言 Beat 1/2 敌卡保持 `wordBefore = getExternalInjuryShort(hpBeforeAttack, 85, reg)`（`气息匀长`）、Beat 3 切为 `wordAfter !== wordBefore`，且 `0` `.vs-bar` |
| 4 | [cr-round1-regressions.test.tsx#L528-L549](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L528-L549) | 删除 3 行 `.style.width` 断言，保留已有 `已落败` 纯文字防剧透断言并补 `queryByTestId('combat-enemy-hp-bar') === null` |
| 5 | [v106-entry-slots-and-special-ux.test.tsx#L86-L88,L163](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v106-entry-slots-and-special-ux.test.tsx#L86-L88) | 改为断言 `combat-self-fp-text` 显隐、`尚未修内` 文本与 `0` `.vs-bar` |
| 6 | [v108-prominent-wuxia-guide.test.tsx#L243-L303](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L243-L303) | **保留 `L247` `querySelector('.vs-hp') === null` 0 改动**；同步更新 **`L243`/`L256`**（去 `气血` 前缀断言，改验纯文字气血词与色类）、**`L244`**（`'内力 · '` -> `'内力 '` 无中点）、**`L295`**（设置 `<20%` 触发 `.hcb` 原词 `伤重垂危`/`命悬一线`）、**`L302`**（内伤迁至 `combat-self-internal-injury` 断言）及 `0` `.vs-bar` |
| 7 | [v110-ui-stability-and-continuous-spar.test.tsx#L335-L353](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L335-L353) | `679/680`（99%）改为断言 **`略受微伤`**（不误报 `毫发无伤`）；`fp=5, maxfp=0` 异常态改为断言 `combat-self-fp-text` 安全显示 **`尚未修内`** 且 `0` `.vs-bar`；对称境界与 `定身 2合 · 无法出招` 0 改动全绿 |
| 8 | [v011-clarity-and-rest.test.tsx#L28-L60](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L28-L60) | 探索顶栏危急样例 `hp` 调至 `18`（对齐统一 `<20%` `.hcb`）并去掉 `[危急]` 前缀断言；`explore-internal-injury-tag` 迁移为纯文字 `内伤`（无方括号，匹配 `anping-demo` 兜底）；`lateGame` `14200/14400`（98.6%）对齐新 7 阶色类 `.hp-num.span-parry` + `内伤` |

- **其余 49 份全仓测试（含 CLI 4 份、`v020`/`v100`/`v103`/`v111` 等）**：经 `v115-cr-eng` 全量拉网确认 **`0` 改动全绿**。
- **新增专项套件 `apps/mobile-web/tests/v115-barfree-puretext-status.test.tsx`**：覆盖 0 进度条/0 ASCII 伪条守卫、7 阶写实气血词（含 `略受微伤`、`0% 已落败` 短路）、3 阶内伤 + 仅我方战斗 `·吸气已满`（敌方/探索/人物不附）、6 阶内力与统一 `内力` 前缀、`.vs-m` 常规态 `.vs-fp` 左锚不右跳、逐拍播放期 `pFrame` 不闪回 `衣衫染血`、同档实扣血 `key={hp}`/`data-fade` 轻脉动、`anping-demo` 兜底兼容及纯自益 0 段架势 2 拍同步刷新顶卡胶囊。
- **必交 6 张 `360×780 @ 2x` 高清实拍图（Wave 2 CR 肉眼核验）**：
  1. 宣纸 · `08:49` 同款白沉霜切磋第 12 合（`轻伤在身` + `内力 真气半耗`（确认居左不右跳！）+ `[疾行 3合][身法 3合]` vs `伤势不轻`）；
  2. 墨夜 · 同款白沉霜切磋；
  3. 古屏 · 同款白沉霜切磋（验 `.vs-r .span-accent` 细虚底线且 `.vs-sts` 胶囊实线边框完好）；
  4. 宣纸 · 极限决斗压测（`[伤重垂危]` + `内力 丹田将空` + `内伤沉重·吸气已满` + 4 态折 2 行 + 敌长名内伤右对齐，验 0 溢出）；
  5. 宣纸 · 探索伤态顶栏（长地名 + `· 临时存放` + 伤重/内伤，验左侧 0 挤截）；
  6. 宣纸 · 人物页状态卡（验 `气血 毫发无伤` / `轻内伤（满血上限 X）` / `内力 真气充盈` 全端一致）。

---

## 四、包体真实账本与 Wave 3 发布 12 项门禁封版契约（闭环 `ENG-SPEC-P0-01`）

### 4.1 经 `v115-cr-eng` 1:1 `dist-pwa` 复测校准的包体账本

| 维度 / 阶段 | 未优化 1:1 实测基准（`spec-cr-eng.md`） | Wave 1/2 白名单内轻量等价瘦身抓手 | 最终硬门禁 |
| :--- | :---: | :--- | :---: |
| **`v1.1.4` 线上基线（`8f2ad2d`）** | `code_gzip9 = 183,993 B`（JS `179,605` + CSS `4,388`） | — | 锚点（距 180 KiB 余 `+327 B`） |
| **Wave 1 引擎新增能力** | `+101 ~ +109 B` gz9（`critStamp` 共享 `+22 B`、0 段 2 拍 `+36~43 B`、吸气 `partial`/撞顶 `+43~44 B`） | 保持 `critStamp` 单函数共用、0 新增中文兜底串、紧凑分支表达式 | 严格 `0` PRNG 漂移 |
| **Wave 2 前端去条 + 状态统一** | CSS `-24 B`；JS 去 `bar()` `-117 B`、四维解析 + `data-fade` + `Overlay:253` 净 `+69~89 B` | 在白名单 `gameStore.ts` / `PureTextStatusHeader.tsx` 合并分散导出解析器（单函数返回索引/文本或共享内部辅助）、复用局部短常量、压缩冗余中间变量，目标收回 **`80 ~ 180 B`** gz9 | 严禁 JS 硬编码新中文兜底串（规避 `+138~174 B`） |
| **端到端 `code_gzip9`** | 未优化约 `184,146 ~ 184,200 B` | 等价紧凑化后压入 **`<= 184,120 B`**，**优选冲刺压回 `<= 183,993 B`** | **硬红线：`<= 184,120 B < 184,320 B`**（距 180 KiB 恒留 `>= +200 B`） |
| **`world_gzip9`** | `112,056 -> ~112,196 B`（`+~140 B`） | 外置 YAML 极轻 | **硬红线：`<= 115,000 B << 262,144 B`** |

### 4.2 Wave 3 发布与 12 项门禁封版契约

- **建议 `/ws` 任务名**：`20270102_v115_wave3_release_and_verify`
- **十进制升版**：`1.1.4 -> 1.1.5`（5 份 `package.json`、`packages/engine/src/save.ts`、版本单测、`CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`、`docs/plans/v1.1.5/v115-control-ledger.md`、`docs/reviews/v1.1.5/v115-acceptance-report.md`）。
- **12 项 WSL 发布门禁硬红线**：
  1. **`code_gzip9 <= 184,120 B < 184,320 B`**（优选力争 `<= 183,993 B`；每波 `build:pwa` 必测实值，严禁无故膨胀）；
  2. **`world_gzip9 <= 115,000 B << 262,144 B`**（预计 `~112,196 B`）；
  3. **`anping-demo.bundle.json` SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` 严格 `0` diff**；
  4. `check-zero-graphics = 0`、`check-cleanroom = 0`、`check-balance = 786/0/0`、`check-pwa-artifacts = PASS`、`test:viewport`（`VIEWPORT_SMOKE_OK` + 永久零条守卫）、全仓 Vitest 100% 全绿、`typecheck` + `lint` 0 错；
  5. Wave 1 / Wave 2 / Wave 3 独立交叉 CR 全票 `PASS (P0=0, P1=0)`、`/ws` 全量 `0444` 封存（`Active = 0`）、洁净合入 `main`、打标 `v1.1.5`、推送与线上 `6/6` SRI 验真。
