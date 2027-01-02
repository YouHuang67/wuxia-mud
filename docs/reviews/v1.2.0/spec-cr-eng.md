# 《武侠文字坛（wuxia-mud）》`v1.2.0` 独立工程与架构红队审查报告（Spec v1.0 R1 -> Spec v1.1 R2）

- **审查角色**：`v120-cr-eng`（独立工程与架构红队审查官，严格只读源码/YAML/测试）
- **审查对象**：
  - [v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（Spec v1.0 -> **Spec v1.1**）
  - [v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md)（Tables A–G -> **Tables A–H**）
  - [v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md)
- **对照真仓基线**：`feat/v1.2.0-living-jianghu-social-system @ 304b568`（`v1.1.6` 线上基线：`code_gzip9 = 183,564 B`、`anping-demo.bundle.json = 63,427 B` SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`、`63` 份测试文件、`wuxia-world.bundle.json` 含 `44` 节点 / `63` 静态 NPC / `59` 对话 / `49` 武功 / `84` 物品 / `24` 悬赏流派 / `world_copy.x[0..137]`）
- **R1 审查结论（Spec v1.0）**：`SPEC-SIGN-OFF: FAIL (P0=5, P1=5, P2=4)`
- **R2 复审最终签字（Spec v1.1）**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**（全部 14/14 工程审查项一手验真闭环，冻结 Spec v1.1 并放行启动 Wave 0）

> 总体评价：Spec v1.0 的总体架构（`jianghu_social` + `combat_banter` 外置 JSON、20-bit 稀疏记忆、四层可持续扮猪吃虎、5 组写手物理分片、5 层离线门禁）方向扎实，且全盘机检确认 Table A–D 全部实体 ID（63 NPC、24 悬赏、12 显式边、10 枢纽与在场具名 NPC、20 事迹派生真源旗标/信物/结局、6 小事迹旗标）**100% 命中真仓（0 幻觉、0 拼错）**。但逐行实盘对照源码、单测与实测构建后，猎杀出 **5 项 P0 级阻塞雷区**与 **5 项 P1 级高危工程缺陷**，如直接按 Spec v1.0 启动 Wave 0/Wave 1 将立即引发单测爆红、包体达标失败、React 渲染态污染、三主题样式变量失效与 `WXM1` 越界。须在 Spec v1.1 中一次性收口后重审签放。

---

## 一、全维度实盘核验总览

| 审查维度 | 实盘校验结果 | 发现等级 |
| :--- | :--- | :---: |
| **1. Wave 0 安全瘦身（`<= 180,800 B`）与零回归** | `L-B3` 已在 `v1.1.6` 清理，剩余回退分支受 2 份前端单测锁死；强制 Day-1 可读中文兜底后 `Tier S1 + 60% S2` 实测仅压至 `~181,126 B`（距 `180,800 B` 差 `~326 B`）；`stats.ts:L678-686` 含 `detailHint`/`duelWarning` 单测断言约束 | **P0** |
| **2. Schema 多分片合并、`zod_leaks = 0`、实体校对与 CI 耗时** | Table A–D 实体 100% 命中真仓（0 错漏）；但 §3.2 存在 `5` vs `6` 分片数冲突、缺分片级 Partial Schema 与合并键清单、`NonEmptyIdSchema` 禁冒号撞死 `bty:*`/`group:*`/`sect:*`、`registry.ts` 漏算进客户端代码预算与隔离禁令、`content-schema` 单测 15s 超时防线需收紧 | **P0 + P1** |
| **3. 存档与 `WXM1 <= 3,000` 红线** | 实测 `pack3` 满探索基线已升至 `2,909 / 3,000`（非 `2,881`，仅余 `91` 字）；15 名 NPC 写 `m` 实增 `+139` 字（非 `+20`）；和平交谈写 `b18` 入 `npcOverrides` 15 人即 `+195` 字直爆 `3,000`；`encodeSaveCode` 漏剥 `_srt`；`save.ts` 无 `validateNpcOverrides`；`draw` 缺 `lastBeatType` 枚举 | **P1** |
| **4. 引擎双子系统、前端轻渲染与 63 份单测全盘回归** | `tokens.css` 不存在 `--t1/--t2`；`TextBlockView` 不收 `DialogueTextVM` 且纯读选择器（`selectDialogueTextFrame`/`selectSceneTextView`/`selectNpcTextSheet`）严禁写 `state`；结算多变体漏保 5 处既有硬断言；`playerTrueRealm` 混入 `exp` 导致面板/眼界脑裂；1 合秒杀漏记 `m`、`bM` 第 1 合冷却死锁与 `b0..3` 位宽冲突；`gameStore.ts` 回放漏档开战/结算 `quote` | **P0 + P1** |
| **5. 5 层离线门禁脚本（`scripts/check-v120-social-banter.mjs`）** | 估算总耗时 `~2.5–4.5s` 可行；但须用 `tsx`（非 `node`）执行并接入 `deploy.yml`，且 Layer 3 仅扫 6 阶段会漏检其余 13 个 `BanterStage`，须补 19 阶段全池穷举静检 | **P1** |

---

## 二、P0 阻塞级工程雷区清单（必须于 Spec v1.1 修订清零）

### `ENG-SPEC-P0-01`：Wave 0 `L-B3` 撞碎 2 份前端单测，且 Day-1 可读兜底律下 `Tier S1 + 60% S2` 实测无法达标 `<= 180,800 B`

- **规格定位**：[v120-design-spec.md §1.1 / §2.1 / §2.2 / §7.1](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L48-L88)、[v120-data-tables.md Table G.1](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L256-L270)。
- **一手实盘证据**：
  1. **`L-B3` 已被 `v1.1.6` 清理完毕，剩余回退分支为现役单测锁死项**：
     - [TextBlockView.tsx:L132-L140](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L132-L140) 当前代码为 `block.actorSide === 'player' ? 'ct-s' : block.actorSide === 'enemy' ? 'ct-e' : t0.startsWith('【你') ? 'ct-s' : t0.startsWith('【') || (t0.startsWith('└ ') && sp0[0]?.kind === 'damage') ? 'ct-e' : ''`（原死分支 `'└ 你'` 已于 `v1.1.6` 移除）。
     - 两份现有前端单测明确锁死该回退分支：
       - [apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx:L401-L417](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L401-L417)（无 `actorSide` 的 `legacyPlayerPoisonBlk` 断言命中 `ct-e`）；
       - [apps/mobile-web/tests/v116-guidance-and-combat-tags-ui.test.tsx:L75-L102](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v116-guidance-and-combat-tags-ui.test.tsx#L75-L102)（显式注释 `// L-B3: dead '└ 你' branch removed while legacy damage '└ ' still gets ct-e`，断言 `b2` 命中 `ct-e`）。
     - Spec 要求 Wave 0 删除 `TextBlockView.tsx:L132-L140` 同时宣称「既有前端测试零变动 / 0 修改通过」，必然挂测。
  2. **Day-1 可读中文短兜底律下，实测 `S1 + 60% S2` 存在 `~326 B` 缺口**：
     - 对实时生产包 [dist-pwa/assets/index-DzUCDiSq.js](file:///D:/projects/wuxia-mud/apps/mobile-web/dist-pwa/assets/index-DzUCDiSq.js)（JS `179,066 B` + CSS `4,498 B` = `183,564 B`）实盘扫描并做 `zlib.gzipSync(level: 9)` 替换仿真：
       - 12 个引擎文件中未入 `wcExt/wcMsg` 的 `>=27 B` 静态中文串共 `152` 条，其中 `13` 条被既有单测直接断言（如 `cultivation.ts:L34`、`combat.ts:L471,473,854,1334,2431,2433`、`queries.ts:L825,929,1758`、`forge.ts:L211`、`stats.ts:L680`），安全未测且命中小包的 `Tier S1` 共 `135` 条；
       - 用裸 `'!'` 兜底时可省 `-2,359 B`（接近 Spec 所称 `-2,196 B`），但严格遵守 `LAW-120-05` 填入 `4~5` 字可读中文短兜底后，`Tier S1` 实省骤降至 **`-1,637 B`**（`code_gzip9 = 181,927 B`）；
       - 叠加 `45` 条（`~60%`）安全 `Tier S2` 高价值带参模板（同带 4 字可读中文兜底）后，`code_gzip9` 降至 **`~181,126 B`（净降 `-2,438 B`）**，仍高于 CR-1 硬红线 `180,800 B` **`+326 B`**。
  3. **`stats.ts:L678-L686` 存在单测硬锁**：
     - [v020-auto-shop-age-reconcile.test.ts:L863,L864,L884,L912,L949,L961](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L863-L961) 与 [cli-golden-replay.test.ts:L365](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L365) 运行在无 `world_copy` 的 `anping-demo`/mock 上，要求 `detailHint` 精确等于 `'实力远高于你'`/`'实力悬殊，远非敌手'`、且 `duelWarning` 必含 `'生死决斗'`；[v116-bounty-escort-nav-tags.test.ts:L358-L359](file:///D:/projects/wuxia-mud/packages/engine/tests/v116-bounty-escort-nav-tags.test.ts#L358-L359) 要求 `can_spar === false` 时 `duelWarning` 严禁含 `'切磋试探'`。
  4. **Table G.2 正则门禁自伤隐患**：当前仓内既有 7 处 `wcExt` 为 `v1.1.6` 遗留非汉字 `fb`（如 [conditions.ts:L150-L151](file:///D:/projects/wuxia-mud/packages/engine/src/conditions.ts#L150-L151) 故意传 `""` 走 `unpackMap` 回退，[combat.ts:L2393](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2393) 传 `"{1}"` 透传 `'切磋较技'/'生死相搏'`）。
- **必须修订方案**：
  1. 从 Wave 0 白名单与 Table G.1 中**彻底移除 `TextBlockView.tsx:L132-L140`（`L-B3`）**；
  2. 将 Wave 0 目标配额调整为 **`Tier S1` 安全未测（~135 条）+ `Tier S2`（~75~85%，约 65~75 条，含 `stats.ts:L678-L686` 仅下沉 `duelWarning` 且兜底必须含 `'生死决斗'` 并分流 `can_spar === false`，严禁动 `detailHint`）+ 必要时动用部分 `Tier S3` 安全 UI 串**，以实盘带可读中文短兜底稳压 `<= 180,800 B`；
  3. 明确 Table G.2 `wcExt` 兜底正则仅扫描**新增下标 `idx >= 138`**（且要求 `fb` 含可读中文、不得为 `''` / `'!'` / 裸 `'{0}'`）。

---

### `ENG-SPEC-P0-02`：战外三触点存在「`DialogueTextVM` 渲染断链」与「纯读选择器写状态污染」架构漏洞

- **规格定位**：[v120-design-spec.md §3.1 A (`b18`) / §4.2 / §4.4](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L118-L246)。
- **一手实盘证据**：
  1. **`DialogueTextVM.socialLead` 无法到达 `TextBlockView.tsx`**：实查 [TextBlockView.tsx:L143-L148](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L143-L148)，该组件只接收 `TextBlock`，不接收 `DialogueTextVM`；对话由 [engine.ts:L222-L224](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L222-L224) 经 [formatter.ts:L336-L345](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts#L336-L345) `formatDialogueBlock(state, vm)` 转为 `TextBlock`。若 `formatDialogueBlock` 不把 `socialLead` 映射为 `TextBlock.quote`，前端主舞台永远无从渲染。
  2. **三处 React 只读选择器重入写态雷区**：
     - `selectDialogueTextFrame(state, reg)` 在 React 渲染函数 [PureTextScrollStage.tsx:L112](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L112)、[L165](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L165) 与 [gameStore.ts:L1002](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1002) 中被作为纯只读选择器频繁调用。若在其内写 `b18` / `extensions._sr` / `_br`，既违反 React 纯渲染约束，又会导致多行 `start` 对话点 `ADVANCE_DIALOGUE` 翻页时首句瞬间消失；
     - `selectSceneTextView(state, reg)`（[queries.ts:L226-L248](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L226-L248)）仅传浅拷贝 `{ ...state }` 给 `formatRoomHeaderBlock`（`extensions` 仍共享同一引用），并在 [gameStore.ts:L966](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L966) `roomHdrOf` 中于战后、对话后、批量操作后、`loadSlot` 后高频调用。若在 `formatRoomHeaderBlock` 内调用写态的 `resolveRoomAmbientQuote`，不仅破坏「战后/`LOOK` 静默」，更会直接篡改 Zustand `committedState.extensions`；
     - `selectNpcTextSheet` 在 [ContextQuickTextRow.tsx:L408](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L408) 每次渲染运行；Spec §4.2 一方面要求 `look_suffix` 零状态写入，另一方面将 `banter.ts` 统一归口到会写 `extensions._br` 的 `pickFreshLine`，存在实现期误写 `_br` 的高风险。
- **必须修订方案**：在 Spec §4.2 / §4.4 冻结严格的 **CQRS 读写分离契约**：
  1. `room_ambient`：**仅**在 [engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L186-L202) `enterNodeAndEmit`（`MOVE / GO_BACK / TELEPORT / FLY_TO_ANCHOR`）内计算并写回 `next.extensions._sr / _srt / _br`，以可选 `quote?: CombatQuoteMeta` 注入 `formatRoomHeaderBlock` 挂至 `room_header.quote`；`LOOK`、`selectSceneTextView`、战后/对话后返场均不传 `quote`（`0` 写入、`100%` 静默）；
  2. `talk_open`：**仅**在 `engine.ts` `TALK_NPC` 首次打开 `entryNodeId`（`start`）时调用 `resolveDialogueSocialLead(next, npc, reg)` 并写入 `next.extensions._sr / _br`，将结果作为 `TextBlock.quote` 传入 `formatDialogueBlock(next, vm, quote)`；在 `ADVANCE_DIALOGUE` 复用同 `replaceKey` 块时（`gameStore.ts` `upsertReplaceInPlace`）自动继承原块 `quote`（或仅于 `lineIndex === 0` 展示）；`selectDialogueTextFrame` 保持 **100% 纯读无副作用**（且可将 `DialogueTextVM.socialLead` 设为可选只读预览或直接统一走 `TextBlock.quote`）；
  3. `look_suffix`：`banter.ts` 显式提供纯读选句函数 `pickReadOnlyLine`（只读 `mix32`，绝不修改 `state.extensions._br`），`selectNpcTextSheet` 保持 `100%` 纯函数。

---

### `ENG-SPEC-P0-03`：`tokens.css` 不存在 `--t1` / `--t2` 变量，三主题台词文字颜色失效

- **规格定位**：[v120-design-spec.md §4.4(2)](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L243-L246)。
- **一手实盘证据**：实查 [apps/mobile-web/src/styles/tokens.css:L1-L65](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L65)，宣纸/夜墨/古屏三主题定义的文字颜色变量均为 **`--ink` / `--ink2` / `--ink3` / `--ink4`**，全仓库 CSS 与 TSX 中 **`0` 处**存在 `--t1` 或 `--t2`。若按 Spec 写 `var(--t1)` / `var(--t2)`，浏览器将全部失效回退为继承色，破坏三主题对比度设计。
- **必须修订方案**：将 Spec §4.4(2) 修正为复用既有 **`--ink / --ink2 / --ln / --bd / --bg2 / --bgp / --acc / --rt4`**，并在 Wave 1 前端单测中增加 `tokens.css` 变量引用完备性断言（所有 `var(--xxx)` 必在 `:root` 中定义）。

---

### `ENG-SPEC-P0-04`：结算多变体遗漏多处既有单测硬断言（不仅「点到为止」，还漏掉「切磋点到为止」「如常复原」与 `v116` 决斗胜出两句精确断言）

- **规格定位**：[v120-design-spec.md §4.2 / §5](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L218-L267)、[v120-data-tables.md Table F](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L238-L246)。
- **一手实盘证据**：全盘机检 63 份单测，Spec 仅写「切磋结算 `sw / sl` 每条必含「点到为止」锚点」，实际 `wuxia-world` 下有 **4 处更严格硬断言**会因多变体直接挂红灯：
  1. [packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts:L683-L684](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L683-L684)：同时断言 `expect(endText).toContain('切磋点到为止')` **和** `expect(endText).toContain('如常复原')`；
  2. [packages/engine/tests/v114-pure-prose-and-harmony.test.ts:L871](file:///D:/projects/wuxia-mud/packages/engine/tests/v114-pure-prose-and-harmony.test.ts#L871)：断言 `expect(blockText(notice!)).toContain('切磋点到为止')`（必须连续 6 字，不能拆为「点到为止」）；
  3. [packages/engine/tests/v116-bounty-escort-nav-tags.test.ts:L389](file:///D:/projects/wuxia-mud/packages/engine/tests/v116-bounty-escort-nav-tags.test.ts#L389)：逐字断言 `expect(banditDefeatMsg).toContain('击溃了【拦路山魁】，对方气尽溃逃')`；
  4. [packages/engine/tests/v116-bounty-escort-nav-tags.test.ts:L401](file:///D:/projects/wuxia-mud/packages/engine/tests/v116-bounty-escort-nav-tags.test.ts#L401)：逐字断言 `expect(bossDefeatMsg).toContain('击败了【黑衣剑尊】，对方抱拳退走')`。
  （完整 63 份单测精确行号清单一并见下文第四节。）
- **必须修订方案**：在 Spec §4.2 / §5 / §7 二选一冻结明确契约（**推荐方案 A，既有单测 0 修改**）：
  - **方案 A（零破测）**：`settlements.sw` 每条必含「切磋点到为止」与「如常复原」；`duel_win` 非可杀宿敌（悬赏或 `hostile && !is_boss`）与体面对手（`is_boss` 等）保留原主句（`你击溃了【{enemy}】，对方气尽溃逃。` / `你击败了【{enemy}】，对方抱拳退走。`）并将多变体表达放在 `quote` 或紧随的战局短评；`markTeacherGraduatedInPlace`（`wcExt(reg, 55)`）严禁改动。
  - **方案 B（同步迁测）**：若 `duel_win` 必须替换主句，则 Spec §7 必须明确把 [v116-bounty-escort-nav-tags.test.ts:L389,L401](file:///D:/projects/wuxia-mud/packages/engine/tests/v116-bounty-escort-nav-tags.test.ts#L389-L401) 纳入 Wave 1 必迁测试清单（但仍须锁定 `sw` 含「切磋点到为止」+「如常复原」并保住 `v104`/`v114`）。

---

### `ENG-SPEC-P0-05`：Schema 多分片合并契约存在 3 处编译硬阻塞（5 vs 6 分片冲突、缺局部 Shard Schema、冒号 ID 撞死 `NonEmptyIdSchema`）

- **规格定位**：[v120-design-spec.md §3.2](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L139-L148)、[v120-data-tables.md Table B / C.2 / D.1 / F](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L97-L246)。
- **一手实盘证据**：
  1. **文件数与顶层合并键未闭环**：Spec §3.2 写「`5 份`写手隔离分片」，但 Table F 为 **`6 份` YAML 文件**；且 §3.2 合并列表只列了 `meta / voices / overrides / nodes / hubs` 与 `rules / ties / deeds / social_lines`，**遗漏 `addr_table`、`settlements`、`minor_echoes`**（Table D.2），且未明确 `social_out_of_combat.yaml` 归属 `jianghu_social` 还是 `combat_banter`。
  2. **缺分片级 Partial Schema 导致 `cli.ts` 必报错**：实查 [cli.ts:L442-L466](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L442-L466)，`cli.ts` 在读取**单份** YAML 时立即执行 `PackPatchesDefSchema.safeParse(record)`。但 6 份分片各自只含局部子键（如 `banter_voices_orthodox.yaml` 无 `meta`、`addr_table`、`settlements`），若直接用完整 `CombatBanterBankDefSchema` 校验单分片必直接 `L1_SCHEMA_INVALID` 失败！且 `cli.ts` 是 pack-generic 扫描，不应硬编码 `content/packs/pack3_jianghu_finale/*.yaml` 路径。
  3. **冒号复合键撞碎 `NonEmptyIdSchema`**：实查 [schemas.ts:L22-L25](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L22-L25)，`NonEmptyIdSchema = /^[a-z0-9_]+$/` 不允许冒号 `:`；但 Table B 悬赏档用 `bty:<archId>`、Table C.2 边 #11 用 `group:liuling`、Table D.1 `scope` 用 `sect:xuanzhen` / `bty:xuanzhen`！直接复用 `NonEmptyIdSchema` 会导致全部构建失败。
- **必须修订方案**：
  1. 统一口径为 **5 组写手独占 `6 份` YAML 分片**，冻结每份文件的精确顶层键：
     - 归入 `jianghu_social` 合并池：`social_graph.yaml`（`nodes / ties / deeds / hubs`）+ `social_out_of_combat.yaml`（`social_lines / minor_echoes`）；
     - 归入 `combat_banter` 合并池：`banter_core.yaml`（`meta / addr_table / settlements / rules`）+ `banter_voices_{orthodox,jianghu,villain}.yaml`（`voices / overrides / rules`）；
  2. 在 `schemas.ts` 明确分离 **Shard Schema**（`JianghuSocialShardSchema` / `CombatBanterShardSchema`，所有子段 `.optional()`、严禁 `.default(...)`）与 **Merged Bank Schema**（`ContentBundleSchema` 合并后强校验必选字段齐全），并在 `cli.ts` 采用 pack-generic 按键路由（`'jianghu_social' in record || 'combat_banter' in record`），零硬编码路径，确保 `anping-demo` 双键省略 `0 diff`；
  3. 明确定义允许合法命名空间冒号的正则 Schema（如 `BanterMetaKeySchema = /^(?:[a-z0-9_]+|bty:[a-z0-9_]+)$/`、`SocialTargetKeySchema = /^(?:[a-z0-9_]+|group:[a-z0-9_]+)$/`、`DeedScopeTokenSchema = /^(?:[a-z0-9_]+|(?:sect|bty):[a-z0-9_]+)$/`）。

---

## 三、P1 高危工程缺陷清单（须于 Spec v1.1 同步修正）

### `ENG-SPEC-P1-01`：`social.ts` `playerTrueRealm` 混入 `cbrt(10 * p.exp) / 5` 造成「面板境界 vs NPC 眼界」脑裂

- **规格定位**：[v120-design-spec.md §4.1(1)](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L186)。
- **一手实盘证据**：实查 [stats.ts:L646-L647](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L646-L647)，全引擎既有防卸装真实境界仅取 `Math.max(d.realmIndex, computeRealmIndex(bestLearnedComposite))`，从不用 `exp` 倒推境界。按 Spec 第 3 项，挂机/悬赏攒到 `exp = 1,300,000` 但武功 `180 级`（面板显示 **`r=36 一代宗师`**）的玩家会被 `Math.floor(Math.cbrt(10 * 1_300_000) / 5) = 47` 错判为 **`r=47 深藏不露`**，提前触发 `isConcealedRealm` 与 `LEAP_REALM_TOP`！
- **修订方案**：删除第 3 项 `cbrt(10 * p.exp) / 5`，直接复用 `computeBestLearnedCombatEffLevels(p, d, reg)`：`playerTrueRealm = Math.max(d.realmIndex, computeRealmIndex(bestLearnedComposite))`，与角色面板、驻颜公式、`resolvePerceivedNpcRealm` 100% 同源。

---

### `ENG-SPEC-P1-02`：`WXM1` 实测基线为 `2,909 / 3,000`（余 `91` 字），`b18` 写入 `npcOverrides` 与漏剥 `_srt` 将撑爆红线

- **规格定位**：[v120-design-spec.md §0.1 / §1.3 / §3.1 A–C](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L19-L137)。
- **一手实测数据**（在 `pack3-finale-integration.test.ts:L625-L720` 原版满探索 fixture 上实跑 `encodeSaveCode`）：
  - 原版 `v1.1.6` `pack3` 满探索基线实测为 **`2,909 / 3,000` 字**（非 Spec 所称 `2,881`，仅余 **`91` 字**）；
  - 15 名已有 `defeatedCount` 的 NPC 追加不同 20-bit `m` + `vars.jh_d` + `vars.ld`：**`3,105 -> 3,244`（净增 `+139` 字**，是 Spec 所估 `~+20` 字的 7 倍）；
  - 15 名未交手的和平 NPC 仅因 `talk_open` 置 `b18 (heardFameOnce)` 新建 `npcOverrides` 键：**`2,909 -> 3,104`（净增 `+195` 字，直接突破 `3,000` 字）**；
  - 20 交手 + 15 和平交谈的终局档：**`3,169 -> 3,528`（净增 `+359` 字）**；
  - 若 `_br / _sr / _srt` 未剥离，仅 30 人即再增 **`+283` 字**（且 `pack3-finale-integration.test.ts:L711` 导出前有 `TELEPORT` 至 `anping_yamen`，若漏剥 `_srt` 将直接吞噬 91 字余量）；
  - 实查 [packages/engine/src/save.ts:L326](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L326)：当前并无 `validateNpcOverrides` 函数（仅校验 `isPlainObject(raw['npcOverrides'])`）。
- **修订方案**：
  1. **废除 `b18 (heardFameOnce)` 落盘 `npcOverrides`**：交谈首句防复读 100% 归口到 `extensions._sr`（本地 IndexedDB 持久、`WXM1` 导出剥离），使和平交谈对 `npcOverrides` 和 `WXM1` 净增 **`0` 字**；
  2. 将 `_srt` 并入 `_sr` 或在 `encodeSaveCode` 一并剔除 `extensions._br / _sr / _srt`、清理 `bounty_target_*` 键、并**同步禁止 `combat.ts` 对 `npc_p3_escort_bandit_1..4` 写 `m`**（因 `social.ts` 显式忽略其记忆，只保留其 `defeatedCount` 供 `d_escort_master` 老档回退）；
  3. 明确 `draw` 映射至 `lastBeatType = 6 (fled/draw)`，保证落盘 `m` 永不为 `0`（避免 `r=0, sect=0` 时被 `m === 0` 误剥）；
  4. 更正 §0.1 基线为 `2,909 / 3,000`，明确 `save.ts` 新增 `validateNpcOverrides` 兼容老档 `affinity / killed / defeatedCount / m (< 0x100000)` 全部可选字段。

---

### `ENG-SPEC-P1-03`：`combat.ts` 1 合秒杀漏写记忆、`bM` 第 1 合冷却死锁、`b0..3` 4 位对 5 阶段映射冲突与缴械误判

- **规格定位**：[v120-design-spec.md §3.1 B / §4.3](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L129-L234)、[Table E.3](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L226-L232)。
- **一手实盘证据**：
  1. **1 合先手秒杀 `roundsFought === 0`**：实查 [combat.ts:L2158](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2158)，`growthTrack.roundsFought` 仅在敌方回合自增；玩家先手第 1 合一击 KO 时 `roundsFought === 0` 而 `playerActions === 1`。若用 `roundsFought >= 1` 判定「完成 `>= 1` 回合有效交锋」，将导致先手秒杀永远跳过 `recordCombatMemoryInPlace`，`oneshot_shock` 与 `d_oneshot_elite (bit 16)` 彻底失效；
  2. **`bM` 第 1 合冷却死锁**：`b6..13 (lastSpokenRound)` 初始为 `0`，`c.round` 从 `1` 起步；若写 `c.round - lastSpokenRound >= 2`，第 1 回合 `1 - 0 = 1 < 2` 永远无法触发 `ms_shock` 或任何战中台词；
  3. **`b0..3` 位宽不匹配**：Table E.3 有 5 个战中拐点阶段（`mh / mc / mp / mr / ms`），而 §3.1 B `b0..3` 仅 4 位且无逐位映射（且 [balance.yaml:L35](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L35) `max_rounds_draw = 200`，故 `b6..13` 须保留 8 位不可压成 7 位）；
  4. **`d_unarmed_vs_armed (bit 17)` 缴械误刷**：[combat.ts:L728](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L728) `playerEff.hasWeapon` 在被缴械时为 `false`。
- **修订方案**：
  1. 有效交锋门槛冻结为 `(c.growthTrack?.playerActions ?? 0) >= 1 || (c.growthTrack?.roundsFought ?? 0) >= 1`（既覆 1 合先手秒杀，又过滤 0 动作直接止招/撤退）；
  2. 冷却门槛冻结为 `spokenCount === 0 || c.round - lastSpokenRound >= 2`，且 `ms_shock`（Act 2 惊变破功）在 `shocked === 0` 时可绕过常规 2 合冷却；
  3. 明确冻结 `b0..3` 映射：`b0 = mh`、`b1 = mc`、`b2 = mp`、`b3 = mr`；`ms`（久战胶着）无需占独立 bit（仅当 `c.round >= 6 && spokenCount === 0` 触发一次，触发后 `spokenCount` 递增自然防重）；
  4. `d_unarmed_vs_armed` 改为判 `!derivePlayerStats(state.player, reg).hasWeapon && Boolean(npc.combat_stats.equipped_weapon_id)`。

---

### `ENG-SPEC-P1-04`：`gameStore.ts` 战报回放漏档开战/结算 `quote`、逐拍剧透与 `registry.ts` 客户端代码预算/隔离漏项

- **规格定位**：[v120-design-spec.md §1.1 / §3.2 / §4.4](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L48-L250)。
- **一手实盘证据**：
  1. **回放丢失开战与结算 `quote`**：实查 [apps/mobile-web/src/store/gameStore.ts:L1117](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1117)，开战当 `playerFirst === true` 时向 `upsertReplayRound` 传了 `[]`（丢开战 `system_notice.quote`）；实查 [gameStore.ts:L1131](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1131)，战终回合执行 `stepBlocks.filter(isTurn)`（丢结算 `system_notice.quote`）；
  2. **逐拍回放提前剧透**：[TextBlockView.tsx:L112-L128](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L112-L128) 在 `beat / fast` 播放第 1 拍（`visibleBeatCount === 1`）时，若无条件渲染 `quote.at === 1`，敌人会在招式尚未定伤前就提前惊呼；
  3. **`registry.ts` 客户端包体漏算与零 Zod 强禁令**：实查 [apps/mobile-web/vite.config.ts:L93-L99](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L93-L99)，`registry.ts` 会被打入前端主 JS，且 `vite.config.ts` 仅拦截 `registry.ts -> ./schemas.js` 替换为只导 `extractRumorTextMap` 的虚拟代码。Spec §1.1 未计入 `registry.ts` 预索引的 `+100 ~ +160 B gzip-9`，§3.2 也未明令禁止 `registry.ts` 从 `./schemas.js` 新增任何导入。
- **修订方案**：
  1. Spec §4.4 明确修改 `gameStore.ts:L1117`（无论先后手均归档开战 `system_notice`）与 `L1131`（战终回合同时归档非 `prompt_choices` 的结算 `system_notice`，并验证 `v011-clarity-and-rest.test.tsx:L251-252` 全绿）；
  2. Spec §4.4 冻结 `TextBlockView.tsx` 对 `combat_turn` 的 `quote.at === 1` 仅在 `visibleBeatCount === undefined || visibleBeatCount >= block.beats.length` 时显现（依然 `+0` 阻塞拍、`+0ms` 延迟）；
  3. Spec §1.1 补入 `packages/content-schema/src/registry.ts`（`+100 ~ +160 B`），§3.2 明令 `registry.ts` **严禁从 `./schemas.js` 新增任何 import**（确保禁改 `vite.config.ts` 下 `zod_leaks === 0`）。

---

### `ENG-SPEC-P1-05`：5 层离线门禁脚本执行器、19 阶段全池静检与 `content-schema` CI 15s 防超时细则缺失

- **规格定位**：[v120-design-spec.md §6](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L271-L287)、[package.json](file:///D:/projects/wuxia-mud/package.json#L10-L23)、[.github/workflows/deploy.yml](file:///D:/projects/wuxia-mud/.github/workflows/deploy.yml#L29-L41)。
- **一手实盘证据**：
  1. `scripts/check-v120-social-banter.mjs` 需直接导入 `packages/engine/src/*.ts` 与 `packages/content-schema/src/index.ts`，原生 `node` 无法解析 TS，必须像 `content:balance-check` 一样使用 **`tsx scripts/check-v120-social-banter.mjs`**，并在 `.github/workflows/deploy.yml` 中挂于 `pnpm content:balance-check` 之后；
  2. Layer 3 笛卡尔 `87 × 14 × 6` 仅覆盖 19 个 `BanterStage` 中的 6 个代表阶段，其余 13 个阶段（含 `edp/eds/edk/edm/esf/edf/edrw/mp/mr`）存在静检盲区；
  3. 实跑 `pnpm --filter @wuxia/content-schema test` 实测 `v111-schema-patches-and-guards.test.ts` 已达 `8.04s`（其中单个 8 次 `validateContentBundle(world)` 的 `it` 耗时 `2.75s`）。`v1.2.0` 世界包增大约 40% 后，GitHub Actions 2-vCPU 环境下单次全包 `validateContentBundle` 将达 `~1.0–1.8s`，极易重演 `15s` 超时。
- **修订方案**：
  1. 冻结 `package.json`: `"check:social-banter": "tsx scripts/check-v120-social-banter.mjs"` 与 `deploy.yml` 接入点；
  2. Layer 3 在 `9,212` 情境投影之外，强制补齐 **Layer 3B「100% 全池穷举静检」**：对全部 `19` 个战内阶段 + `3` 战外渠道 + `9` 结算池 + 全部 `voices/overrides/rules` 逐句做全 `tone × 3 性别 × 4 龄` 展开检查（字数、数字、Emoji、Cleanroom、槽位、`Red-13`）；
  3. 冻结 `packages/content-schema/tests/v120-*.test.ts` 性能纪律：负例单测直接调子 Schema（`JianghuSocialBankDefSchema` / `CombatBanterBankDefSchema` / 独立引用校验函数，`< 5 ms/例`），全包 `validateContentBundle(world)` 单 `it` 严控 `<= 3` 次并显式加 `30_000` 超时；`schemas.ts` 禁止高回溯嵌套 `z.union`。

---

## 四、全仓 63 份既有单测精确影响与必保/必迁清单（按行号实盘锚定）

下表经全仓 63 份测试文件机检并逐一读码核实，作为 Wave 0–Wave 3 零回归的唯一对照清单：

| 分类 | 文件路径与精确行号 | 实际断言内容 | 触发波次与处置决策 |
| :--- | :--- | :--- | :--- |
| **禁动（Wave 0 必保）** | [apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx:L401-L417](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L401-L417) | 无 `actorSide` 的 `└ 毒素发作` 须得 `ct-e` | **Wave 0 撤销删除 `L-B3`**，零改测通过 |
| **禁动（Wave 0 必保）** | [apps/mobile-web/tests/v116-guidance-and-combat-tags-ui.test.tsx:L75-L102](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v116-guidance-and-combat-tags-ui.test.tsx#L75-L102) | `L-B3` `b2` 须得 `ct-e` | **Wave 0 撤销删除 `L-B3`**，零改测通过 |
| **禁动（Wave 0 必保）** | [packages/engine/tests/v020-auto-shop-age-reconcile.test.ts:L863,L864,L884,L912,L949,L961](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L863-L961) | `anping-demo`/mock 上 `detailHint` 精确等于 `'实力远高于你'`/`'实力悬殊，远非敌手'`，`duelWarning` 必含 `'生死决斗'` | **Wave 0** `stats.ts` 仅下沉 `duelWarning` 且 `fb` 必含 `'生死决斗'`，严禁动 `detailHint` |
| **禁动（Wave 0 必保）** | [packages/engine/tests/v116-bounty-escort-nav-tags.test.ts:L358-L359](file:///D:/projects/wuxia-mud/packages/engine/tests/v116-bounty-escort-nav-tags.test.ts#L358-L359) & [apps/mobile-web/tests/v116-guidance-and-combat-tags-ui.test.tsx:L226](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v116-guidance-and-combat-tags-ui.test.tsx#L226) | `can_spar===false` 时 `duelWarning` 严禁含 `'切磋试探'` | **Wave 0** `stats.ts` 下沉保持 `can_spar===false` 独立分支 |
| **禁动（Wave 0 必保）** | [apps/cli-runner/tests/cli-golden-replay.test.ts:L142,L161,L365](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L142-L365) | `anping-demo` 断言 `'切磋较技'`、`'生死相搏'`、`'实力远高于你'` 及完整 transcript SHA-256 | **Wave 0/1** 严守 `anping-demo` 0 diff 及 `wcExt` 回落不变 |
| **必保（Wave 1/2 结算）** | [packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts:L683-L685](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L683-L685) | `wuxia-world` `spar_win` 必含 `'切磋点到为止'` **且** `'如常复原'`，不含 `'切磋无掉落'` | **Wave 1/2** `settlements.sw` 全池保留两锚点（零改测） |
| **必保（Wave 1/2 结算）** | [packages/engine/tests/v114-pure-prose-and-harmony.test.ts:L871](file:///D:/projects/wuxia-mud/packages/engine/tests/v114-pure-prose-and-harmony.test.ts#L871) | `wuxia-world` `spar_win` 必含 `'切磋点到为止'` | **Wave 1/2** `settlements.sw` 全池保留 `'切磋点到为止'`（零改测） |
| **必保或必迁（Wave 1/2 结算）** | [packages/engine/tests/v116-bounty-escort-nav-tags.test.ts:L389,L401](file:///D:/projects/wuxia-mud/packages/engine/tests/v116-bounty-escort-nav-tags.test.ts#L389-L401) | `wuxia-world` `duel_win` 逐字断言 `'击溃了【拦路山魁】，对方气尽溃逃'` 与 `'击败了【黑衣剑尊】，对方抱拳退走'` | **推荐 Wave 1/2 保留主句 + `quote` / 尾评实现零改测**；若改写主句须同步迁此 2 行 |
| **必保（Wave 1 出师）** | [packages/engine/tests/v109-sect-graduation-and-transfer.test.ts:L239,L256](file:///D:/projects/wuxia-mud/packages/engine/tests/v109-sect-graduation-and-transfer.test.ts#L239-L256) & [apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx:L590](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L590) | 逐字断言 `【出师印证】已(切磋)胜过师尊【...】出师，可升拜高师或改投他派！` | **Wave 1** 保持 `markTeacherGraduatedInPlace` (`wcExt 55`) 原样不动 |
| **必保（Wave 1 节拍与零数字）** | [packages/engine/tests/v011-mechanics-and-clarity.test.ts:L143-L144,L279](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L143-L279)、[v114-pure-prose-and-harmony.test.ts:L104-L119,L610,L631,L648](file:///D:/projects/wuxia-mud/packages/engine/tests/v114-pure-prose-and-harmony.test.ts#L104-L648)、[v115-puretext-status-engine.test.ts:L575-L595,L599-L645](file:///D:/projects/wuxia-mud/packages/engine/tests/v115-puretext-status-engine.test.ts#L575-L645) | `beats.length === 2/3`、`estImpactWidth <= 19.05`、`fullTxt.split('\n').length === 3`、`recentLogs` 含 `fullTxt`、`0` PRNG 漂移 | **Wave 1** `TextBlock.quote` 严禁拼入 `block.spans`、`block.beats` 或 `recentLogs`，天然 0 破坏 |
| **必保（Wave 1 对话与回放）** | [packages/engine/tests/v110-deep-bugfixes.test.ts:L1042-L1068](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L1042-L1068)、[apps/mobile-web/tests/v011-clarity-and-rest.test.tsx:L251-L293](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L251-L293) | `DialogueTextVM.visibleLines` 精确文本、`replay-round-1/2`、`wxmAfter < wxmBefore + 180` | **Wave 1** `socialLead` 走 `TextBlock.quote`（不篡改 `visibleLines`）；剥离 `_br/_sr/_srt` 且不写 `b18` 入 `npcOverrides` |
| **必保（Wave 1 `WXM1`）** | [packages/engine/tests/pack3-finale-integration.test.ts:L711-L725](file:///D:/projects/wuxia-mud/packages/engine/tests/pack3-finale-integration.test.ts#L711-L725)、[v100-full-hero-systems.test.ts:L949](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L949) | `WXM1 <= 3,000`（现 `2,909`）且 `L711` 导出前有 `TELEPORT` 至 `anping_yamen` | **Wave 1** `encodeSaveCode` 剥离 `_br / _sr / _srt` 与空 `npcOverrides` |
| **必保（Wave 1 `anping-demo`）** | [packages/content-schema/tests/v111-schema-patches-and-guards.test.ts:L122-L125,L247-L292](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts#L122-L292) 及 `v110/v111/v112/v115` 5 处 SHA-256 校验 | `anping-demo` SHA-256 `BBE50409...`、`combat_prose` 精确 15 键、`world_copy.{ed,es,fp,ui,m}` 定长 | **Wave 1** 双新域置于 `ContentBundle` 顶层且无 `.default(...)`；不碰 `combat_prose` 与 `world_copy.{ed,es,fp,ui,m}` |
| **必迁（Wave 3 升版）** | [packages/engine/tests/save.test.ts:L131](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts#L131)、[v020-auto-shop-age-reconcile.test.ts:L97](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L97)、[v100-full-hero-systems.test.ts:L878](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L878) | `expect(ENGINE_VERSION).toBe('1.1.6')` | **Wave 3** 升版 `1.2.0` 时同步更新这 3 处版本断言 |

---

## 五、P2 优化建议与防呆提醒（建议同步合入 Spec v1.1）

1. **`ENG-SPEC-P2-01`（`resolveSafeFameName` 复用 `forge.ts` 码点禁词防撞 `check:cleanroom`）**：[scripts/check-cleanroom.mjs](file:///D:/projects/wuxia-mud/scripts/check-cleanroom.mjs#L11-L97) 扫描 `packages/engine/src`，若在 `social.ts` 硬写明文 IP 禁词将直接触发 CI 红灯。直接复用 [forge.ts:L47-L68](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L47-L68) 的 `validateCustomWeaponBaseName` 码点检测，既省 `code_gzip9` 又保证 `check:cleanroom` 0 违规。
2. **`ENG-SPEC-P2-02`（Spec §5 与 Table F 对 Squad D 名宿数口径对齐）**：[v120-design-spec.md §5](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L259) 写「守碑雪豹 `v_beast` + 6 枭雄名宿」，而 [v120-data-tables.md Table F](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L246) 实为「`v_beast`（`#13 守碑雪豹`）+ 5 枭雄（`#06,#09,#16,#19,#20`）」（`10 + 6 + 6 = 22` 完全自洽），建议统一修正 §5 为「5 枭雄」。
3. **`ENG-SPEC-P2-03`（`cli-runner` `renderer.ts` 明确作用域）**：`apps/cli-runner/src/renderer.ts` 当前仅渲染 `block.beats` 与 `block.spans`；建议 Spec 显式声明 `v1.2.0` 不改 `cli-runner`（保 `cli-golden-replay.test.ts` 0 变动）或仅对 `block.quote` 做可选附行且保持 `anping-demo` 0 差异。
4. **`ENG-SPEC-P2-04`（`lookDesc` 尾缀零撞测确认）**：全仓机检确认现有 63 份单测对 `selectNpcTextSheet().lookDesc` 无精确相等（`toBe`）硬断言，故在 `lookDesc` 尾部追加 `8~16` 字神态短句（仅 `wuxia-world` 且存活 NPC）安全可行、无破测风险。

---

## 六、R1 复审签收条件（已于 R2 闭环）

请 `@req-align-auditor` 在 Spec v1.1（[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)、[v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md)、[v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md)）中逐项闭环上述 **5 项 P0（`ENG-SPEC-P0-01..05`）+ 5 项 P1（`ENG-SPEC-P1-01..05`）** 后重新通知 `@v120-cr-eng` 复核。全部清零后即刻签发 `SPEC-SIGN-OFF: PASS (P0=0, P1=0)`。

---

## 七、Spec v1.1 R2 复审逐项闭环核验与放行签字

经逐行通读 Spec v1.1 全文三文档（[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md) `411` 行、[v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md) `363` 行、[v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md) `80` 行）并运行一手自动化脚本对照实时 `wuxia-world.ea7bf1057aa3.json`、`tokens.css` 与源码（`engine.ts`、`formatter.ts`、`queries.ts`、`gameStore.ts`、`ContextQuickTextRow.tsx`、`PureTextScrollStage.tsx`）核验：

### 7.1 自动化机检二次验真结果
- **零冒号 ID 全扫**：三份计划文档 `colon_ids = []`（`0` 处含冒号 ID），全部 `bty_<archId>` / `group_liuling` / `sect_<id>` / `bty_<sect>` 100% 合规 `NonEmptyIdSchema = /^[a-z0-9_]+$/`；
- **实体与声线计数**：Table A `63/63` 静态 NPC（`id / gender / sect_id`）与 Table B `24/24` 悬赏流派 `0` 错漏；全部 `13` 个声线静态/悬赏计数与 Table E.1 `0` 偏差；
- **49 门真实武功前缀验真**：实扫 `wuxia-world.ea7bf1057aa3.json` 全 49 门技能，六派及逍遥门派武功 100% 命中 Spec §4.1(4) `deriveSkillSectCode` 前缀表（`unmatched = 0`）；
- **CSS 变量真源核对**：Spec §4.4 全部色值变量（`--ink/--ink2/--ink3/--ln/--bd/--bg2/--bgp/--acc/--rt4`）100% 命中 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L65) 三主题，`--font-size-body` 已于 `tokens.css:L155,L169,L203` 及 `CyclingTextControl.tsx:L176` 原生定义；
- **文档卫生**：三份 Spec v1.1 文档均为 `BOM=False, CR=0 (LF), Emoji=0`。

### 7.2 R1 全部 14 项工程审查意见闭环核销表（14/14 清零）

- [x] **`ENG-SPEC-P0-01`（闭环）**：彻底移除 `L-B3`（`TextBlockView.tsx:L132-L140`）与 `stats.ts` `detailHint` 改动；`duelWarning` 保留 `'生死决斗'` 与 `can_spar===false` 分支；Wave 0 校准为带可读短中文兜底的安全未测 `S1(135) + S2(75~85%) + 按需安全 S3` 稳压 `<= 180,800 B`；Table G.2 兜底正则精确限定新增下标 `idx >= 138`。
- [x] **`ENG-SPEC-P0-02`（闭环）**：冻结严格 CQRS 读写分离——`selectDialogueTextFrame` / `selectSceneTextView` / `selectNpcTextSheet` 100% 纯只读（`lookAttitude` 走 `pickReadOnlyLine`，实查 [queries.ts:L636](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L636) 已借 `resolveCombatNpc` 原生兼容 `bounty_target_*`）；写态收口至 `engine.ts` `enterNodeAndEmit` 与 `TALK_NPC`，`talk_open` 暂存 `extensions._dq`（`WXM1` 剥离）经 `formatDialogueBlock` 映射 `TextBlock.quote` 并在 `ADVANCE_DIALOGUE` 保留。
- [x] **`ENG-SPEC-P0-03`（闭环）**：彻底清除 `--t1 / --t2`，统一为真实变量并新增 Wave 1 `tokens.css` 变量完备单测。
- [x] **`ENG-SPEC-P0-04`（闭环）**：采纳零破测方案 A——`sw` 全池同时保留 `切磋点到为止` 与 `如常复原`（禁 `切磋无掉落`）、`duel_win` 保两句既有主断言、`markTeacherGraduatedInPlace`（`wcExt 55`）不动，§6.2 固化 63 份既有单测精确行号对照表与 Wave 3 仅 3 行 `ENGINE_VERSION` 迁移点。
- [x] **`ENG-SPEC-P0-05`（闭环）**：统一 5 组写手独占 `6 份` YAML 分片与顶层键归属、Partial Shard + Merged Bank 双阶 Schema（零 `.default(...)`）、`cli.ts` pack-generic 按键路由、全仓 `0` 冒号 ID。
- [x] **`ENG-SPEC-P1-01`（闭环）**：`playerTrueRealm` 移除 `exp` 项，直接复用 `computeBestLearnedCombatEffLevels` 与面板/驻颜 100% 同源。
- [x] **`ENG-SPEC-P1-02`（闭环）**：`WXM1` 实盘基线更正为 `2,909 / 3,000`；彻底废除 `b18` 写 `npcOverrides`（交谈与归墟揭面防复读归口 `extensions._sr`，和平交谈 `WXM1 +0`）；`encodeSaveCode` 剥离 `_br/_sr/_srt/_dq` 与空值；`combat.ts` 禁写 `bounty_target_*` 入 `npcOverrides` 且禁写 `m` 给 `npc_p3_escort_bandit_1..4` 与雪豹；`draw` 归 `lastBeatType=6`；`save.ts` 新增 `validateNpcOverrides` 兼容老档。
- [x] **`ENG-SPEC-P1-03`（闭环）**：有效交锋改为 `(playerActions ?? 0) >= 1 || (roundsFought ?? 0) >= 1`；冷却改 `spokenCount === 0 || c.round - lastSpokenRound >= 2`（`ms_shock` 首次可绕过）；`bM` 严格 20-bit 布局（`b0..3=mh/mc/mp/mr`、`b4..5=spokenCount`、`b6..13=lastSpokenRound(0..255)` 兼容 `max_rounds_draw=200`、`b14..17=perceptId`、`b18=shocked`、`b19=fameRealized`）；`d_unarmed_vs_armed` 改查 `derivePlayerStats().hasWeapon` 免疫缴械误判。
- [x] **`ENG-SPEC-P1-04`（闭环）**：冻结 `gameStore.ts` 开战先手与战终结算归档修复、`TextBlockView.tsx` `at===1` 防逐拍剧透门控、§1.1 补入 `registry.ts (+100~160 B)` 预算及 §3.2(5) 严禁 `registry.ts` 新增 `./schemas.js` import。
- [x] **`ENG-SPEC-P1-05`（闭环）**：锁定 `"check:social-banter": "tsx scripts/check-v120-social-banter.mjs"` 与 `.github/workflows/deploy.yml` 挂点、新增 Layer 3B 19 阶段全池穷举静检、§6.3 冻结 Schema 负例直测子 Schema 与单 `it <= 3` 次全包校验防 CI 15s 超时。
- [x] **`ENG-SPEC-P2-01..04`（闭环）**：`resolveSafeFameName` 复用 `forge.ts` 码点禁词、Squad D 统一为 `5 枭雄 + 1 雪豹`、`apps/cli-runner/src/renderer.ts` 明确 `0` 改动、`lookAttitude` 以独立可选字段呈现不篡改 `lookDesc`。

### 7.3 Wave 1 实施期 3 条非阻塞工程提示（供 Wave 1 开发 Agent 顺手规避返工）
1. **Wave 1 `tokens.css` 变量完备单测白名单**：`tokens.css` 已有 3 个非 `:root` 的运行态/局部 CSS 变量（`--font-size-body` 由 `CyclingTextControl.tsx:L176` `fsStyle` 注入、`--app-vh` 由视口适配注入、`--fc` 定义于 `.ash`），测试应校验其余全部颜色/主题变量同时存在于 `:root`、`[data-theme="night"]` 与 `[data-theme="terminal"]`。
2. **`extensions._dq` 清理全路径与单行替换空行防抖**：Wave 1 Engine Agent 须在所有清理或切换 `activeDialogue` 的路径（`CHOOSE_DIALOGUE`、`END_DIALOGUE`、`enterNodeAndEmit`、`applyFollowups`）同步 `delete next.extensions._dq`；当 `replaceOpeningLine` 移除 1 行 `start` 节点的第 0 行使剩余 `visibleLines` 为空时，`formatDialogueBlock` 省略末尾空白 `\n` span。
3. **`gameStore.ts` 回放归档精确行号参考**：当前主干 `304b568` 中两处回放归档行位于 [gameStore.ts:L1212](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1212)（`enemyFirst ? stepBlocks : []`）与 [gameStore.ts:L1228](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1228)（`isNowInCombat ? stepBlocks : stepBlocks.filter(isTurn)`）；连磋 `isMidSpar` 落于 `L1242-L1255` 与 `settleSpar` `L542-L566`。

---

**R2 复审最终签字**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**（同意冻结 `v1.2.0` Spec v1.1，放行启动 Wave 0）
