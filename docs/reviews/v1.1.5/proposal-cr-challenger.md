# `wuxia-mud` `v1.1.5`「去血条内力条·全文字化状态直观呈现」独立红队盲排与认知负荷挑战报告

- **审验角色**：`v115-cr-challenger`（独立红队盲排与认知负荷挑战者 · 严格只读代码仓库，零源码/YAML/测试/`workspace/` 改动）
- **审验对象**：
  - 融合总提案：[v115-puretext-status-proposal.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-puretext-status-proposal.md)（Proposal v1.0，`#1146`）
  - 总控台账：[v115-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-control-ledger.md)（`LAW-115-01..05` & `DEC-115-01..06`）
  - 轨道 A/B 调研底稿：[research-puretext-state-lexicon.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/research-puretext-state-lexicon.md)、[research-puretext-status-ux.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/research-puretext-status-ux.md)
- **一手源码与构建产物核验基准**：
  - 前端与样式：[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx)、[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)
  - 引擎与词库：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)、[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts)、[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts)、[patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml)、[realms.yaml](file:///D:/projects/wuxia-mud/content/core/realms.yaml)
  - 真实产物与实拍图：`dist-pwa/assets/index-lTfSSLM-.js`（`179,605 B` gz9）、`dist-pwa/assets/index-DrUKl5aK.css`（`4,388 B` gz9）、`dist-pwa/content/wuxia-world.733e4780c738.json`（`112,056 B` gz9）、`anping-demo.bundle.json`（SHA-256 `BBE50409...`）、`08:49` 用户实拍图与 `v114-4-combat-stage-terminal.png`

---

## 一、分级挑战总结论

**最终结论：`PROPOSAL-CR: POLISH RECOMMENDED`**（0 项 P0 阻断 / **6 项 P1 建议实施前先收口修正** / **5 项 P2 精进打磨**）

**定性总评**：
- **大方向与主骨架成立**：总提案确立的「彻底去 3 根条 + 叙事写意与顶栏定尺解耦 + 外置 `patches.yaml` 7/3/6 强单调词梯 + 主推方案 A 素笺双联精简卡」方向正确，核心盲排质量远超现网 `v1.1.4`（彻底根治 `创口淌血` vs `衣衫染血` 倒挂与 `52% 真气犹丰` 误导），`anping-demo.bundle.json` 0 diff 与第 12 合 `掠雪惊鸿` 非 Bug 定性均经一手源码独立复验属实。
- **为何判 `POLISH RECOMMENDED` 而非直接 `PASS`**：红队逐层穿透源码、CSS 选择器权重、战报印章阈值、`360×780` 像素实算与真实 `dist-pwa` 全功能 `gzip(9)` 仿真后，查出 **6 项会真实伤害玩家直观度或引发实施返工/包体超线的具体隐患**：
  1. **`P1-01`**：`轻内伤·封顶` / `经脉受损·封顶` 存在明显的**主语修饰歧义**（新手易误读为「内伤叠到封顶了」），且中档 `经脉受损` 脱离「内伤」主语与定身/中毒文案串味；建议改直白因果词 **`·吸气已满`** 并统一内伤词根。
  2. **`P1-02`**：气血低段 `伤重垂危`（10~19%）/ `命悬一线`（1~9%）与下方战报印章 [combat.ts#L1515](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1515)（`<20%` 即盖 `[命悬一线]`）及 [patches.yaml#L71](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L71)（`5~9%` 仍报 `伤重垂危，难支数合`）发生**同屏阈值倒错撞车**。
  3. **`P1-03`**：古屏防撞色选择器 `[data-theme="terminal"] :is(.i-ct, .vs-c) .span-accent` 权重 `(0,3,0)` 高于 `.vs-sts > span` `(0,1,1)`，会**把古屏下所有古金减益胶囊底边改成点虚线（破损边框）**，同时漏覆盖探索顶栏 `.hpc` 与方案 B。
  4. **`P1-04`**：中段 `20%` 带宽连打 3~4 合不跳档，以及手动「部分吸气」未跨档时（[combat.ts#L2518](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2518) 丢弃了 `computeInhaleOutcome` 的 `partial` 返回值），去条后存在明显的**「卡住没掉血 / 点了吸气没反应」错觉**。
  5. **`P1-05`**：`360px` 实算暴露 **3 处挤压截断暗坑**——探索顶栏伤态塞 `·封顶` 会挤爆地名与 `· 临时存放`；`.cb-bar` 播放期 `.hc-ctl` 占 `220px` 仅余 `116px`，偏好点 2 的 `· 占上风` 必然被截成 `...`；方案 B Row 2 混塞「内力 + 内伤 + 1~2 短态」在极端组合实算 `338px > 337px` 挤破行且引发锚点跳位。
  6. **`P1-06`**：真实 `dist-pwa` **全功能 1:1 仿真**实测方案 A `code_gzip9` 端到端净变仅为 **`-38 B`**（保守区间 `-30 ~ -80 B`，而非提案乐观叠加的 `-138 ~ -173 B`），高估约 `~100 B`；这导致「偏好点 2 态势词（JS `+46 B`）」和「JS 硬编码兜底词表（`+138 ~ +174 B`）」都会**直接击穿 `LAW-115-05`（`<= 183,993 B`）**！同时查出 3 处遗漏必迁测试与 1 处 `5/0` 内力边界矛盾。

### 发现项分级总表

| 编号 | 级别 | 所属维度 | 一句话核心问题 | 精准建议动作 |
| :---: | :---: | :--- | :--- | :--- |
| **`P1-01`** | **P1** | 盲排与新手直觉 | `经脉受损·封顶` 存在「内伤封顶 vs 吸气封顶」修饰歧义；`经脉受损` 与定身/中毒串味 | 撞顶后缀改 **`·吸气已满`**（仅战斗我方）；中档建议精校 **`内伤颇重`**（或 `内伤渐重`）；锁死 `combat_prose.in[3]` 格式 |
| **`P1-02`** | **P1** | 盲排与战报协同 | `combat.ts:1515` 在 `10~19%` 盖 `[命悬一线]`、`patches.yaml:71` 在 `5~9%` 报 `伤重垂危`，与顶栏两阶精确倒错 | 同步微调 `ts["9"]` 为 `气若游丝，难支数合`、`combat.ts:1515` 玩家印章按 `nextTier >= 9 ? '命悬一线' : '己垂危'` 对齐 |
| **`P1-03`** | **P1** | 样式与主题暗坑 | 古屏 `:is(.i-ct, .vs-c) .span-accent` 误杀 `.vs-sts > span` 胶囊底边框，且漏覆盖探索 `.hpc` 与方案 B | 改为 **`[data-theme="terminal"] :is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent`**；补 `.vs-r { white-space: nowrap }` 与敌方内伤右对齐 |
| **`P1-04`** | **P1** | 去条反馈空窗 | 同档连打 3~4 合不跳档、部分吸气不跨档时，顶栏静默易致「卡住没掉血 / 吸气失效」错觉 | 血量实变（即使同档）时对顶栏气血词触发复用 `@keyframes fi` 的 `150ms` 轻闪；`combat.ts:2526` 消费 `partial` 与封顶态补全吸气反馈句 |
| **`P1-05`** | **P1** | 360px 窄屏压测 | 探索顶栏塞 `·封顶` 挤爆地名/临时存放；`.cb-bar` 播放期仅余 `116px` 必砍 `· 占上风`；方案 B Row 2 极端态 `338px > 337px` | 探索顶栏不附 `·封顶`/去 `[危急]` 前缀；否决 `.cb-bar` 塞态势词；若留方案 B 备选须取消其 Row 2 混排短态 |
| **`P1-06`** | **P1** | 包体真实性与测试 | 全功能 `code_gzip9` 实测仅净降 `-38 B`（高估 ~100 B），偏好点 2 会反超红线；漏列 3 处必迁测试 + `5/0` 内力口径冲突 | 下修预期至 `-30 ~ -80 B`、锁定偏好点 2 不入主线、补全 `v111` L266 与 `v114` 探索/人物测试清单、明确 `5/0` 边界与人物/休整口径 |
| **`P2-01`** | **P2** | 新手认知一致性 | 战斗顶栏用 `内息` 前缀，而底部 `内力35/70`、人物页、休整页全用 `内力`，三词（内力/内息/真气）同屏割裂 | 战斗顶栏 Row 2 前缀统一回 **`内力`**（`内力 真气半耗`），与底部按钮 1:1 概念闭环 |
| **`P2-02`** | **P2** | 气血跨度诚实度 | `微损无碍` 覆盖 `80~99%`，在掉血 19%（81%）时称「无碍」略偏轻描淡写 | 可选微调为 **`略受微伤`** 或 **`微有损伤`**（0 叠词，更诚实覆盖 80~99%） |
| **`P2-03`** | **P2** | 窄屏算术校准 | 轨道 B 低估胶囊宽度（`身法 2合` 实约 `63px` 非 `56px`，间距 `8px` 非 `6px`）；双边满载压测顶栏可达 `261~267px` | 修正宽度账本；明确 `viewport-smoke.mjs` `<= 210px` 仅限常规开局态，防未来压测误报 |
| **`P2-04`** | **P2** | 三主题精确度 | 古屏 `.hcb` 为琥珀反黑非红底；古屏 `微损无碍` 与内力高态同为 `--rt4`；`12.5px` 下 `500/700` 字重肉眼难分 | 修正提案措辞；可省去内力 tier 5 额外 `.vs-b` 规则顺带多省 ~12 B CSS |
| **`P2-05`** | **P2** | 工程双源头补注 | 播放期旧词不仅来自 `combat.ts:1128`，还来自 `gameStore.ts:1215` 初始 `pFrame` | 确认 `getExternalInjuryShort` 优先查 `combat_prose?.hp` 一处根治双源头，兼保 CLI 整句 `targetInjuryText` |

---

## 二、维度一红队挑战：零色零数盲排序与认知负荷审计

### 2.1 气血 7 阶词梯逐对盲排、跨度检验与战报撞车排雷

对提案 7 阶（+ 击倒态）打乱顺序、剥离一切颜色与百分比数字做盲排挑战：

| 相邻词对 | 血量跨度 | 零色零数盲排结果 | 红队深度挑刺 |
| :--- | :---: | :---: | :--- |
| `毫发无伤` vs `微损无碍` | `100%` vs `80~99%` | **PASS**（清晰） | **`P2-02`**：单档覆盖掉血 `1%~20%`，当角色被打出 `重创透劲` 掉至 `81%` 时，顶栏写「无碍」在体感上略偏轻描淡写；微调为 **`略受微伤`** 或 **`微有损伤`**（0 叠词）更诚实 |
| `微损无碍` vs `轻伤在身` | `80~99%` vs `60~79%` | **PASS**（清晰） | 无倒挂；中段 20% 均步设计符合心理尺，但连击不跳档体感见下方 2.1.2 |
| `轻伤在身` vs `伤势不轻` | `60~79%` vs `40~59%` | **PASS**（清晰） | `轻伤 < 不轻` 汉语程度副词递进极稳，支持 PM 弃用 `受损过半`（55~59% 数值不诚实）的裁决 |
| `伤势不轻` vs `身负重伤` | `40~59%` vs `20~39%` | **PASS**（清晰） | 无倒挂 |
| `身负重伤` vs `伤重垂危` | `20~39%` vs `10~19%` | **PASS**（清晰） | 无倒挂，但从本档起与下方战报印章/跃迁句发生严重撞车（见 **`P1-02`**） |
| `伤重垂危` vs `命悬一线` | `10~19%` vs `1~9%` | **PASS**（清晰） | 单独盲排极佳，但**与战报现网阈值完全倒错**（见 **`P1-02`**） |
| `命悬一线` vs `已落败` | `1~9%` vs `0%` | **PASS**（清晰） | 无倒挂，且已正确短路不进 `.hcb` |

#### 关键隐患 `P1-02`：顶栏 5/6 阶与战报印章/跃迁句同屏阈值倒错（一手代码实证）
逐行核对 [combat.ts#L1514-L1516](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1514-L1516) 与 [patches.yaml#L65-L71](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L65-L71)：
- `combat.ts:1514-1515`：`if (mode !== 'dodge' && targetHpAfter > 0 && nextTier >= 8) { allStamps.push([1, isP ? '敌垂危' : '命悬一线', 'danger']); }` —— 我方只要跌破 `20%`（包含 `10~19%` 的 `nextTier = 8`），战报立刻盖醒目反白红印 **`[命悬一线]`**；
- `patches.yaml:71`：`"9": 伤重垂危，难支数合` —— 敌我跌破 `10%`（`5~9%` 的 `nextTier = 9`）时，战报跨档跃迁句报 **`伤重垂危，难支数合`**！
- **去血条后的荒诞同屏现象**：
  1. 玩家血量跌至 **`15%`**（`nextTier = 8`）：顶部我方卡片挂反白徽章 **`伤重垂危`**，正下方战报却盖反白红印 **`[命悬一线]`**——玩家瞬间困惑「我到底是 10~19% 的伤重垂危，还是 1~9% 的命悬一线？」；
  2. 敌方血量从 `13%` 跌至 **`7%`**（`nextTier = 9`）：顶部敌方卡片刚升级为 **`命悬一线`**，下方战报却弹出 **`伤重垂危，难支数合`**（顶栏刚淘汰的轻一档词）+ `[敌垂危]`！
- **最小精进改法（0 PRNG 漂移）**：
  - 将 [patches.yaml#L71](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L71) `ts["9"]` 改为 **`气若游丝，难支数合`**（避开与顶栏 `伤重垂危` / `命悬一线` 原词撞车，同时保持 100% 武侠单调）；
  - 将 [combat.ts#L1515](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1515) 我方印章改为 `nextTier >= 9 ? '命悬一线' : '己垂危'`（与敌方 `敌垂危` 对称；同步更新 `v114-pure-prose-and-harmony.test.ts` 中对应断言）。

#### 关键隐患 `P1-04`：中段 20% 宽带「同档连打 3~4 合不跳档」与「部分吸气无回响」错觉
- **场景 1（Boss 战连击同档冻结感）**：以 `白沉霜`（`2200` 血）为例，若敌方处于 `79%`（`轻伤在身` 上沿），单招打掉 `6%` 血，连中 3 招（`79% -> 73% -> 67% -> 61%`）连续 **3 个完整回合**，顶栏卡片始终停在常墨 `轻伤在身` 一动不动。虽然战报 Beat 3 已有 `slotB`（`入肉吃痛` / `重创透劲`）与 `cp.st` 同档防复读句（`旧伤未平又添新痛`），但玩家余光扫向顶栏确认战果时，失去进度条左移的视觉微反馈，确实容易产生「这几招是不是刮痧 / 顶栏卡住了」的错觉。
- **场景 2（手动「吸气」同档无回响——更隐蔽也更致命！）**：玩家 `42%` 血（`伤势不轻`）时点 `吸气`，因内力见底或内伤上限锁在 `58%`，血量仅回升至 `57%`（仍是 `伤势不轻`），内力从 `75%` 降至 `58%`（仍是 `真气尚足`）。查 [combat.ts#L2518-L2528](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2518-L2528)：`computeInhaleOutcome` 明明返回了第 3 个布尔值 `partial`（[formulas.ts#L284](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L284)），却被 `combat.ts:2518` 直接丢弃！结果战报只写一句千篇一律的 `吸气平复——沉息吐纳，外伤略缓，气息渐稳。`，顶栏血词、内词双双毫无变化，玩家极易怀疑吸气没生效！
- **克制且纯文字的化解方案（0 血条、0 数字、0 新关键帧）**：
  1. **顶栏气血词瞬态微闪反馈**：仅当实际 `hp` 数值较上一帧发生变化（即使仍落同一 7 阶档位）时，为顶栏气血 `<span>` 附带短暂刷新态，复用 [tokens.css#L176](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L176) 现成 `@keyframes fi`（`150ms ease-out`，自动服从 `prefers-reduced-motion: reduce`），以一次极其克制的墨色轻闪告知玩家「掉血/回血已生效」，破除静止假死感；
  2. **盘活 `吸气` 战报的 3 种精准语义**：在 `combat.ts:2526` 消费 `partial` 与 `p.hp >= p.maxhp && p.maxhp < playerStats.fullHp`：若 `partial`（内力耗尽只回了一截），给「真气见底，仅略缓伤势」；若已吸满 `maxhp` 但受内伤阻顶，给「外伤已平，内伤犹存」（与顶栏撞顶提示完美互证）；若完全回满，给「气血复盈，气息渐稳」（零 PRNG 消耗）。

### 2.2 内伤 3 阶与 `经脉受损·封顶` 红队实测（`P1-01`）

#### 挑刺 1：`经脉受损·封顶` 对普通玩家能否一眼秒懂？——**结论：不能！**
- **主语修饰歧义**：`轻内伤·封顶`、`经脉受损·封顶`、`内伤沉重·封顶` 把 `封顶` 紧接在内伤程度词后，汉语母语者 0.5 秒本能会解析为**「内伤已经叠到封顶了 / 经脉受损达到上限了」**，而非「我的气血外伤已经吸满到当前内伤上限、再点吸气无效」！其中 **`轻内伤·封顶`** 更是把「轻」和「封顶」摆在一起，自相矛盾，普通玩家不点 `说明` 几乎不可能一眼悟出含义。
- **中档词根漂移串味**：`轻内伤` → `经脉受损` → `内伤沉重` 三档中，只有中档丢掉了「内伤」二字改叫「经脉受损」；而在仓内战报里，定身跳合写的正是 `经脉犹滞，本合无暇还手`（[combat.ts#L1219](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1219)）、毒发写的是 `经脉一阵刺痛`（[patches.yaml#L94](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L94)）。新手单见 `经脉受损` 时，易与「定身 / 中毒 / 内力上限降低」混淆。
- **文档内部数组格式未对齐**：轨道 A（[research-puretext-state-lexicon.md#L224](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/research-puretext-state-lexicon.md#L224)）写 `in: [轻内伤, 经脉受损, 内伤沉重, 内伤封顶]`，而总提案写拼接 `·封顶`（要求第 4 槽为 `封顶`），实施前必须统一。

#### 备选替代词盲测对比

| 候选方案（以中档为例） | 0.5 秒新手理解度 | 与底部 `吸气` 灰显因果直连 | `360px` `.vs-m` 宽度（`12.5px`） | 红队判定 |
| :--- | :---: | :---: | :---: | :--- |
| 现提案：`经脉受损·封顶` | **低**（易误读为内伤叠满） | 弱（需猜「封顶」指什么） | `~82px` | **建议替换** |
| 候选 A：`内伤止血` | **极低**（语义反了，像内伤能止血） | 无 | `~50px` | **否决** |
| 候选 B：`内伤颇重·气血见顶` | **中上**（指明主语是气血） | 中（未直接点出 `吸气`） | `~106px` | 备选（适合通用描述） |
| **推荐方案：`轻内伤·吸气已满` / `内伤颇重·吸气已满` / `内伤沉重·吸气已满`** | **高（0.3 秒秒懂）** | **强（1:1 对应底部灰显 `吸气` 钮）** | `~106px`（与左 `内力 丹田将空` `82px` 合计 `196/316px`，余 **`120px`**） | **强烈推荐（仅限战斗我方卡）** |

> **说明**：`轻内伤 < 内伤颇重（或 内伤渐重）< 内伤沉重` 三阶全部锚定「内伤」显性词根，0 串味；战斗我方撞顶追加 `·吸气已满`（呼应引擎 [queries.ts#L855](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L855) `外伤已满` 与 [combat.ts#L2510](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2510)），普通玩家扫到底部灰显的 `吸气` 钮瞬间打通因果；探索顶栏本就没有 `吸气` 按钮，只显示 3 阶内伤词、不附撞顶后缀，一举化解探索顶栏挤宽问题！

### 2.3 内息 6 阶盲排审计与名词统一（`P2-01` / `P2-04`）

- **盲排结果（PASS）**：PM 二审将 `真气偏弱` 精校为 **`真气不济`** 后，`真气充盈`(80~100%) > `真气尚足`(55~79%) > `真气半耗`(35~54%) > `真气不济`(15~34%) > `丹田将空`(1~14%) > `气海枯竭`(0%) 的 5 组邻档 100% 严格单调，无任何顺序歧义，且 `15%` 切点经核验精准压中初中期 `40~70内` 绝招临界线与 [auto.ts#L300](file:///D:/projects/wuxia-mud/packages/engine/src/auto.ts#L300) `30%` 留内警戒带。
- **两处精进点**：
  1. **`P2-01`（前缀统一回 `内力`）**：全仓底部绝招按钮（`内力35/70`、`70内`）、人物页（`内力 真气充盈`）、休整页（`内力 450/1000`）、`combat_help`（`内力 A/B`）以及 `v1.1.4` 现网顶栏（`内力 · 真气犹丰`）全部使用系统词 **`内力`**。提案把战斗顶栏 Row 2 改叫 **`内息 真气半耗`**，导致新手同屏面对「内力 / 内息 / 真气」三个近义词且无蓝条连线。建议顶栏 Row 2 维持 **`内力 真气半耗`**（与全端 100% 统一，零新增字节，且让新手 0.2 秒把 `内力 丹田将空` 与底部虚线 `内力35/70` 挂钩）。
  2. **`P2-04`（字重与古屏色阶诚实校准）**：`真气充盈`（`--rt4`, `700`）与 `真气尚足`（`--rt4`, `500`）在手机端 `12.5px` 副行中字重差异微弱，直接同用 `.realm-tier-4`（靠字面区分）即可省去额外 `.vs-b` 规则；同时应如实注明古屏主题下 `微损无碍`（`.span-parry` → `--rt4`）与内力高态（`.realm-tier-4` → `--rt4`）同为青碧 `#8AC6D0`（因分列左右两轴无歧义，但不应宣称「三主题气血内力全阶永不撞色」），且古屏 `.hcb` 是琥珀实底反黑而非“红绿反差”。

---

## 三、维度二红队压测：`360×780` 极端宽度像素核算与手动决策压力测试

### 3.1 `360×780` 极端满载像素级核算（方案 A vs 方案 B vs 探索顶栏）

基准核验（[tokens.css#L118-L138,L297](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L118-L138) + 实拍图 `v114-4-combat-stage-terminal.png`）：
- 确认 `--font-size-body` 仅作用于 `.sst`/`.osh`/`.tbk`，即使玩家设「字号：特大（21px）」，顶栏 `.sth` 仍锁死 `--fc: 14px`（`strong` `15px`、`.ds` `12px`、`.vs-m` `12.5px`、`.vs-sts` 建议 `12px`），无放大爆栏风险。
- 实测仓内真实最长 NPC 名称为 5 字（`黑风总舵主`、`黑衣神秘客`），最长感知境界为 5 字（`看不透深浅`，[stats.ts#L693](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L693)），`不可估量` 为 4 字（[stats.ts#L689](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L689)）；下表以更严苛的 **6 字 `黑风寨总舵主`**（Prompt 极端组合）与真实 **5 字境界 `看不透深浅`** 同步实算。

| 压测区域与方案 | 净可用宽 | 极端满载内容组合 | 精确像素分解（含 gap / padding / border） | 实算总宽 | 判定与红队发现 |
| :--- | :---: | :--- | :--- | :---: | :--- |
| **方案 A · Row 1（敌卡）** | `316px` | `[敌]` + `黑风寨总舵主`(6字) + `不可估量`(4字) + `身负重伤` | `20 + 6 + 90 + 6 + 48 + 8 + 56` | **`234px`**（余 `82px`） | **PASS**（0 挤行，右列气血锁死对齐） |
| **方案 A · Row 1（超极限）** | `316px` | `[敌]` + `黑风寨总舵主`(6字) + `看不透深浅`(5字) + `[伤重垂危]`(`.hcb`) | `20 + 6 + 90 + 6 + 60 + 8 + (56+12)` | **`258px`**（余 `58px`） | **PASS**；但现网 `tokens.css:125` `.vs-r` 缺 `white-space: nowrap`，必须补齐 |
| **方案 A · Row 2（我卡 `.vs-m`）** | `316px` | 左 `内力 丹田将空` + 右 `内伤沉重·封顶`（或 `内伤沉重·吸气已满`） | `82 + 8 + 82 = 172px`（改 `·吸气已满` 为 `82 + 8 + 106`） | **`172~196px`**（余 `120~144px`） | **PASS**；敌卡单显 `内伤沉重` 须用 `margin-left: auto` 防跑到左侧破坏右列纵轴 |
| **方案 A · Row 3（3 态 `.vs-sts`）** | `316px` | `定身 1合 · 无法出招` + `身法 2合` + `疾行 2合`（`12px`, `padding: 1px 7px`, `gap: 8px`） | `132 + 8 + 63 + 8 + 63`（修正轨道 B 误算的 `56px` / `gap 6px`） | **`274px`**（余 `42px`） | **PASS（单行稳住）**；轨道 B 报告高估了余量（实余 `42px` 非 `68px`） |
| **方案 A · Row 3（Prompt 4 态）** | `316px` | `定身 1合 · 无法出招` + `身法 2合` + `疾行 2合` + `中毒 3合` | Row 1: `274px`；Row 2: `中毒 3合` `63px` | **稳折 2 行**（0 溢出） | **PASS（不破行、不破坏右对齐）**；单边 4 态总高 `192px`；双边均 4 态+双内伤极端达 `261~267px`（`P2-03`） |
| **`.cb-bar` 标题栏 + 偏好点 2** | `340px` | `切磋 · 第 12 合 · 占上风` + 播放期 `快进` + `回放(12)` + `速度 极速` + `说明` | `.hc-ctl`: `38 + 62 + 70 + 38 + 12 = 220px`；左仅余 **`116px`**；标题需 **`146px`**（连磋需 **`168px`**） | **超宽 `+30~52px`** | **FAIL（`P1-05`）**：播放期每回合必被截成 `切磋 · 第 12 合 · 占...`，连磋模式永远被截！ |
| **方案 B · Row 2（混排短态）** | `337px` | `内力 丹田将空` + `内伤沉重·吸气已满` + `身法 2合` + `疾行 2合` | `82 + 8 + 106 + 8 + 63 + 8 + 63`（原 `·封顶` 亦达 `314px`） | **`338px > 337px`** | **FAIL（`P1-05`）**：挤破行；且 2→3 态或遇 `定身` 时整组胶囊从 Row 2 右甩到 Row 3 左，破坏右列气血纵轴 |
| **探索顶栏 `.ht-r`（伤态）** | `340px` | 左 `安平镇东门大街▾·临时存放`(`160px`) + 右 `[危急] 伤重垂危` + `内伤沉重·封顶`（+内息） | 右 `.ht-t`（`flex: 0 0 auto`）达 **`175~249px`**，左仅余 **`87~161px`** | **挤压截断左侧** | **FAIL（`P1-05`）**：探索顶栏伤态去 `[危急]` 且不附 `·封顶`/内息后，右收至 `~145px` 恢复稳态 |

> **布局终裁支持**：上述像素实算进一步证实 **方案 A（素笺双联精简卡）** 是 `360×780` 唯一零跳位、零挤压的最优骨架。同时强烈建议在提交给用户的审美偏好表中：**① 否决将「偏好点 2 态势词」放入 `.cb-bar`**（既截断又破 `LAW-115-05` 包体线）；**② 若保留方案 B 作为风格备选，必须移除其「Row 2 混塞 1~2 短态」规则**，使其仅在去卡框/去方印上与方案 A 差异化，避免窄屏跳位缺陷。

### 3.2 手动实战 0.5 秒决策与新手零「说明」直觉压力测试

| 实战高频场景 | 0.5 秒能否直接决策？ | 新手不点「说明」直觉读懂度 | 剩余盲区与补强要求 |
| :--- | :---: | :---: | :--- |
| **1. 判断何时「吸气」** | **修正 `P1-01` & `P1-04` 后：能** | 现提案 `经脉受损·封顶` **差（60%+ 卡壳）**；改为 `内伤颇重·吸气已满` 后 **极佳** | 须配合 `P1-04` 盘活 `partial` 与封顶吸气战报，防同档部分回血看似没反应 |
| **2. 判断何时放 `70内` 绝招** | **能（实测优于原蓝条）** | 改前缀为 **`内力`** 后 **极佳** | 底部绝招按钮实时亮 `70内` 实框或虚线 `内力35/70`（[queries.ts#L831](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L831)），本就比肉眼估蓝条精准；顶栏 6 阶内力负责提前收 `加力` 省内 |
| **3. 判断何时「收手 / 逃跑」** | **能（0.2~0.3 秒）** | **极佳**（脱离「气血」字样与血条后，`伤重垂危`/`命悬一线` 仍 100% 自解释） | 须修复 `P1-02`（避免 15% 血时战报已印 `[命悬一线]`、顶栏仍报 `伤重垂危`）；古屏为琥珀反黑强对比，辨识度仍高达 `10.63:1` |
| **4. 脱离进度条后新手辨识「气血 vs 内力 vs 内伤」** | **修正 `P1-01` & `P2-01` 后：能** | 气血 7 阶无需前缀即秒懂；内力统称 `内力` + 内伤统称 `内伤` 后，三轴彻底绝缘 | 若不改 `内息` + `经脉受损·封顶`，新手在 Row 2 同见二词会混淆为同一系统概念 |

---

## 四、维度三红队核查：工程接缝、全端口径一致性与包体真实性审计

### 4.1 逐拍防剧透帧 `pf?.targetInjuryText` 与全端 5 处展示口径核验

| 展示端 / 源码锚点 | 现网实现机制 | 是否会与战斗顶栏“人格分裂”？ | 核查发现的具体工程暗坑与对策 |
| :--- | :--- | :---: | :--- |
| **战斗顶栏 · 播放态 `pFrame`**（[PureTextStatusHeader.tsx#L260](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L260)、[combat.ts#L1128](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1128)、[gameStore.ts#L1215](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1215)） | 播放期间传入 `pf?.targetInjuryText`（`realms.yaml` 旧词） | 若不修则**必定闪词**；按提案修后 **0 闪词** | **`P2-05` 补全**：除 `combat.ts:1128` 外，`gameStore.ts:1215` 构造初始 `pFrame` 同样调用了 `getEnemyExternalInjury`；只要 `getExternalInjuryShort` 优先按 `hp/fullHp` 查 `reg.bundle.combat_prose?.hp`（仅缺省时用 `raw`），两处源头一次根治，且不破坏 CLI 整句 `targetInjuryText`（[renderer.ts#L63](file:///D:/projects/wuxia-mud/apps/cli-runner/src/renderer.ts#L63)） |
| **探索顶栏**（[PureTextStatusHeader.tsx#L281-L307](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L281-L307)） | 共享 `getExternalInjuryShort` + `getInnerQiLabel`；满血保留 `气血充盈` | **0 人格分裂**（退出战斗完全同源） | **`P1-05` + `P1-06`**：探索顶栏伤态去 `[危急]` 且不附 `·封顶` 防 `360px` 爆宽；提案测试清单**漏列** `v114-pure-prose-ui-and-harmony.test.tsx:266-315` 整段探索 4 档断言 |
| **人物页**（[PureTextOverlaySheet.tsx#L249-L258](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L249-L258)） | 气血/内力走共享函数；内伤在 `L253` **硬编码** `内伤（满血上限 X）` | 气血/内力 **0 分裂**；内伤存在**提案前后自相矛盾** | 提案 `L80` 称人物页也要附 `·封顶`，轨道 A 却称人物页“几乎零改动”。实查人物页已直显 `（cur/max）` 与 `（满血上限 fullHp）`，**无需强加 `·封顶`**，仅按需决定是否将 `内伤` 换成 3 阶词即可；提案**漏列** `v114` 测试 `L381-382`（`气血 气息匀长` / `内力 内息充盈`） |
| **休整页抽屉**（[ContextQuickTextRow.tsx#L816-L822](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L816-L822)） | 首行直显 `气血 cur/max（内伤未愈 · 全盛 full）· 内力 fp/maxfp` | **0 分裂**（纯精确数值页，不展示文字伤势词） | 归类同 `combat_help` 精确数字查数口，无需改动，应在提案中写明免实施疑惑 |
| **古屏主题样式与 `5/0` 边界**（[tokens.css#L136,L191](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L136)、[v110-ui-stability-and-continuous-spar.test.tsx#L347-L353](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L347-L353)） | `tokens.css:191` 仅作用于 `.i-ct`；`gameStore.ts:319` `maxfp <= 0 -> '尚未修内'` | 存在 **CSS 破坏 Bug** 与 **边界测试矛盾** | ① **`P1-03`**：改选择器为 `:is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent` 避免破坏 `.vs-sts` 胶囊边框；② **`P1-06`**：`fp=5, maxfp=0` 在 `gameStore.ts:319` 返回 `尚未修内`，与轨道 B 迁移注记“展示满档内息词”矛盾，实施前须定夺口径；③ **`P1-06`**：补列 `v111-schema-patches-and-guards.test.ts:266`（11 键精确断言） |

### 4.2 `anping-demo.bundle.json` 0 diff 与包体 `gzip(9)` 估算独立实测复核

在 WSL Node `v24.22.0` 下，直接对真实线上构建产物（`dist-pwa/assets/index-lTfSSLM-.js`、`index-DrUKl5aK.css`、`dist-pwa/content/wuxia-world.733e4780c738.json` 与 `packages/content-schema/dist/anping-demo.bundle.json`）使用 `zlib.gzipSync(buf, { level: 9 })` 做 1:1 全功能替换复测：

| 核验指标 | 提案声称值 | 红队独立实测值 | 真实性判定与关键工程警示 |
| :--- | :---: | :---: | :--- |
| **`anping-demo.bundle.json` 0 diff** | `0` diff（SHA `BBE50409...`） | **SHA 精确一致，不含 `combat_prose` 键** | **100% 属实**（前提：`content/core/**` 与 `anping_demo/**` 零改，`ContentBundleSchema.combat_prose` 维持可选） |
| **`world_gzip9` 增量（`hp`+`in`+`ft6`）** | `+101 B`（`112,056 -> 112,157 B`） | **`+101 B`（`112,157 B`）**；含 `ui_guide` 同步后 **`+118 B`（`112,174 B`）**；含 `mo` **`+141 B`** | **100% 属实**（余量仍达 `+149.9 KiB`，无压力） |
| **JS 硬编码中文兜底陷阱** | 约 `+278 B` | **实测 `+138 ~ +174 B`**（直接把全功能方案 A 总包推至 `184,093 B`，较基线**反增 `+100 B`**） | **核心警示 100% 属实且更致命**：哪怕按实测下限 `+138 B` 也会直接击穿 `LAW-115-05`（`<= 183,993 B`），严禁任何新增中文兜底串进 JS！ |
| **方案 A 全功能端到端 `code_gzip9`** | **`-138 ~ -173 B`**（`183,820 ~ 183,855 B`，余 `+465 ~ +500 B`） | **CSS `-47 B` + JS `+9 B` = 净降 `-38 B`**（保守实现区间 **`-30 ~ -80 B`**，总包 `~183,913 ~ 183,963 B`，余 `+357 ~ +407 B`） | **显著高估约 `~100 B`（`P1-06`）**：轨道 B 仅用删条纯 UI 草图算 `-160 B`，低估了 11→7 映射 + 6 阶内息 + 3 阶内伤/封顶 + 8/6 阶色类表 + `.vs-m` 敌我副行 + 探索顶栏统一在真实 JS 中的代码密度；虽仍守住 `LAW-115-05` 净降底线，但预算已属紧平衡 |
| **偏好点 2（`>=15%` 态势词）JS 成本** | 仅提 YAML `+23 B` | **JS 额外实测 `+46 B` gz9**（叠加 `-38 B` 后总变 **`+8 B` → `184,001 B > 183,993 B`**） | **隐性超线陷阱（`P1-06`）**：结合 `P1-05` `.cb-bar` 截断死结，强烈建议从用户拍板项中**移除或明确标注「若开态势词须额外减重 JS 且不可放 `.cb-bar`」** |

---

## 五、给 PM 与实施阶段的最小收口清单（按优先级执行即可升格 `PASS`）

1. **词表与战报同步（收口 `P1-01` / `P1-02` / `P2-01`）**：
   - 内伤 3 阶定为 `[轻内伤, 内伤颇重, 内伤沉重, 吸气已满]`（我方撞顶拼 `·吸气已满`，敌方与探索顶栏仅显轻重 3 阶）；
   - 战斗顶栏 Row 2 左侧前缀统一用 **`内力`**（`内力 真气半耗`）；
   - 对齐 `patches.yaml` `ts["9"]`（改 `气若游丝，难支数合`）与 `combat.ts:1515`（玩家 `nextTier >= 9 ? '命悬一线' : '己垂危'`）；
   - 盘活 `combat.ts:2518` `partial` 与封顶态吸气战报反馈，并在顶栏气血实变时复用 `@keyframes fi` 轻闪防静止错觉（`P1-04`）。
2. **窄屏样式与方案收口（收口 `P1-03` / `P1-05`）**：
   - 古屏防撞色改 `[data-theme="terminal"] :is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent`，补 `.vs-r { white-space: nowrap }` 与敌卡内伤 `margin-left: auto`；
   - 探索顶栏伤态去 `[危急]` 且不附 `·吸气已满`；
   - 若方案 B 仍列备选，删除其 Row 2 混排短态规则；删除将 `占上风/居下风` 塞入 `.cb-bar` 的设计。
3. **账本与测试清单补全（收口 `P1-06`）**：
   - 将方案 A 端到端 `code_gzip9` 预期诚实校准为 **`-30 ~ -80 B`**（坚持 JS 零硬编码新词表，稳守 `<= 183,993 B`）；
   - 迁移清单补入 `v111-schema-patches-and-guards.test.ts:266` 与 `v114-pure-prose-ui-and-harmony.test.tsx:151-156, 266-315, 381-382`，并定夺 `v110:347` `5/0` 异常内力态与人物页 `L253` 内伤词口径。
