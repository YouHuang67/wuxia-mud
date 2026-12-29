# 《武侠文字坛（wuxia-mud）》`v0.1.1` 机制排雷、极简交互与内容蓝图独立工程 CR（Round 1）

> **审查角色**：`cr-engineering`（软件架构、移动端纯文字人因、像素/包体预算与工程契约独立审查员）  
> **审查轮次**：Round 1（`2026-12-29`）  
> **审查对象**：
> - [06-mechanics-bug-audit.md](file:///D:/projects/wuxia-mud/docs/research/06-mechanics-bug-audit.md)（`mobile-architect`）
> - [07-pkuxkx-ux-and-combat-clarity.md](file:///D:/projects/wuxia-mud/docs/research/07-pkuxkx-ux-and-combat-clarity.md)（`pkuxkx-researcher`）
> - [08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md)（`lore-architect`）
> - 联动基线：[pwa-update-audit.md](file:///D:/projects/wuxia-mud/docs/plans/pwa-update-audit.md) 及仓库 `HEAD aa216a1` 一手源码与测试集（`72/72` 测试）。  
> **本轮裁决**：**`SIGN-OFF: CHANGES_REQUESTED`**（共检出 **`P0 = 2, P1 = 4, P2 = 2`**）

---

## 0. 总体评估与核心肯定

1. **排雷精准度高**：`06` 定位的 10 项真实代码缺陷（`AUD-01 ~ AUD-10`，包括 `combat.ts` `flatSpans` 漏 `\n`、`260ms` 40 步打坐刷屏 + 2 倍超充数字回落错觉、脱战缺吸气指令、`heal_min_force_lv: 45` 新手死锁、幽灵闭关、西街大街穿帮睡客栈、`basic_force` 误亮打坐按钮）经逐行核对源码 **100% 属实**。
2. **方向契合第一性原理**：`06` 与 `07` 确立的「废除模糊词“调息”→ 五令正交（吸气/疗伤/打坐/歇息/闭关）」「战斗血量移至顶部黄金视区」「三行式姓名强绑定扣血账单」「主屏当下聚焦 + 历史独立回放」，以及 `08` 砍除白金版玄幻/恶搞包袱（茅山法术/兽王变身）并按 `Pack 1 (12节点 15NPC) → Pack 2 → Pack 3` 精雕减负的路线，直击用户真机试玩三大痛点。
3. **本轮拦截重点**：在进入代码实施前，必须用**像素级硬核算、字体排印实证、状态机边界推演与现有 72 项自动化测试契约核对**，剪除 `07` 中存在爆框与过度设计苗头的组件（左右分栏对照卡、不等宽 5 格字符刻度、双视图回放统计器），统一 `06` 与 `07` 之间的 4 处跨文档分歧，封堵「主屏清屏瞬间冲掉战果」与「战中回放覆盖页越权逃逸」等工程隐患。

---

## 1. 问题汇总表

| 编号 | 级别 | 责任作者 | 核心问题摘要 |
| :--- | :---: | :--- | :--- |
| **V11-E1-01** | **P0** | `pkuxkx-researcher`<br/>`mobile-architect` | `07` 战斗置顶「左右双栏对照卡 + `16px` 血量 + `■■■■×` 5 格刻度」在 `360px` 视口必然水平爆框，且安卓黑体下 `■/□`（`14px`）与 `×`（`~8.1px`）字宽不齐；须统一裁决为 `06` 的**两行全宽敌我态势栏**。 |
| **V11-E1-02** | **P0** | `mobile-architect`<br/>`pkuxkx-researcher`<br/>`lore-architect` | 改动打坐步进、战报拍数与删除 `sect_tianshi`/`sect_wanshou` 直接触碰现有 4 处自动化测试硬断言（含 CLI 8 步黄金回放）；须明确引擎层与前端状态层解耦边界及同步更新范围。 |
| **V11-E1-03** | **P1** | `pkuxkx-researcher`<br/>`mobile-architect` | 主屏「单帧当下聚焦」存在 **战后 `activeCombat -> null` 瞬间清屏冲掉战果/掉落**、同房多次调查丢 `room_header`、以及内存态 `combatReplays` 在刷新/读档后计数失真等 4 处状态机边界漏洞。 |
| **V11-E1-04** | **P1** | `mobile-architect`<br/>`pkuxkx-researcher` | `06` 与 `07` 存在 3 处跨文档设计冲突（探索态 `46px` 顶栏宽度与触控职责、`REST_AT_INN` 客栈床榻 Schema 字段与疗内伤口径、2 行 vs 3 行双色战报协议），实施前须锁定唯一契约。 |
| **V11-E1-05** | **P1** | `pkuxkx-researcher`<br/>`mobile-architect` | 战中开放 `[回放(N)]` 覆盖页时，存在后台拍动画继续跳字竞态，以及若误挂 `SUB_TABS_UNDER_MORE` 导致战中借 `← 更多` 越权进入存档/换装页的安全漏洞。 |
| **V11-E1-06** | **P1** | `pkuxkx-researcher`<br/>`mobile-architect` | `07` §7.3 引用了过期的 `153,540 B` 包体数据（现网实测为 `148.01~148.13 KiB`，余量 `~1.9 KiB`）；须确立 `v0.1.1` 精确字节置换账本（勿盲删滚底 Observer），并将 `v0.1.1` 体验修复与 `M1` Pack 1 内容扩充严格分波次交付。 |
| **V11-E1-07** | **P2** | `pkuxkx-researcher` | 奥卡姆剃刀瘦身：`[战报回放]` 覆盖页无需发明「逐合摘要 / 完整评书」双视图切换器与顶部命中统计解析器，单视图直接复用 3 行式 `<TextBlockView>` 即可。 |
| **V11-E1-08** | **P2** | `lore-architect` | `08` P0 四项扩展整体克制合理；需明确纯武侠隐藏法力 UI 的精确判定式，并约束未来 `BUY_ITEM`/`SELL_ITEM` 复用底部抽屉或覆盖页，严禁扩充底栏 4 页签。 |

---

## 2. 逐项详细审计依据与修改验收标准

### `[P0] V11-E1-01` — 战斗置顶双栏对照卡 `360px` 横向爆框与安卓字体不等宽硬伤（跨文档方案裁决）

- **责任作者**：`pkuxkx-researcher`（`07` §3.3、§6.2、§7.4），联动 `mobile-architect`（`06` §3.2）
- **具体依据（像素级硬核算 + 字体度量 + 零图形门禁核查）**：
  1. **零图形门禁复核**：核对 [check-zero-graphics.mjs](file:///D:/projects/wuxia-mud/scripts/check-zero-graphics.mjs#L72-L86)，`■`（`U+25A0`）、`□`（`U+25A1`）、`×`（`U+00D7`）、`└`（`U+2514`）、`│`（`U+2502`）、`→`（`U+2192`）均不在禁令正则 `/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u` 内，脚本校验可通过。
  2. **`360px` 半栏净宽仅 `155.5px`，`07` 双栏卡三行全线溢出**：
     - `360px` 视口扣除左右边距 `14px × 2 = 28px`、中竖线及分栏内距 `1px + 10px × 2 = 21px`，单栏净宽仅 **`155.5px`**。
     - **第 1 行溢出**：5~7 字 NPC 名称/称谓（如 `08` 中的 `黑衣神秘客`、`镇远堡主·严紫电`）+ 4 字境界 `「登峰造极」` = `12~13 × 14px = 168~182px > 155.5px`。
     - **第 2 行溢出（`16px` 粗体数字）**：四位数血量（尚未达到 `10000` 万字缩写阈值！）如左栏 `血 980/1200 [内伤]` = `3 × 16px + 12 × 9.6px = 163.2px > 155.5px`；右栏 `血 1250/1500 (-148)` = `16px + 18 × 9.6px = 188.8px > 155.5px`（直接把末尾掉血数字截断！）。此外，现行 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L125-L127) 在 `maxhp >= 10000` 时只输出 `${hpLabelPrefix}${formatCompactNumber(p.hp)}` **漏掉了 `/maxhp` 上限**，导致后期看不见内伤上限折损。
     - **第 3 行溢出**：左栏 `■■■■×  内 1200/1500(+25)`（开启加力时）= `70px + 28px + 14 × 8.4px = 215.6px >> 155.5px`（爆框达 `60px`！）。
  3. **安卓无衬线黑体下 `■/□` 与 `×` 字宽不等**：在 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L67) 设定的 `"HarmonyOS Sans SC", "MiSans", "Noto Sans CJK SC"` 字体栈中，`■` 与 `□` 为全角宽字形（`1em = 14px`），而 `×`（`U+00D7`）为西文半角比例字形（宽仅 `~0.58em ≈ 8.1px`）——内伤加重时 `■■■■■`（`70px`）会缩成 `■■×××`（`52.3px`），刻度条长短不一、视觉参差。
  4. **顶栏瞬时掉血标 `(-25)` 的协议断层与重复**：[protocol-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L45-L58) `CombatFrameSnapshot` 无本合掉血差值字段；一旦动画播完 `presentedFrame` 归 `null`（或玩家选 `瞬出` 模式不走队列），顶栏 `(-25)` 会瞬间消失或根本不显示，且与下方仅 `40px` 之隔的单合战报 `└ 疤面恶徒：气血 -25（剩 60/85）` 完全重复。
- **修改验收标准**：
  1. `07` 撤回「左右分栏对照卡 + 默认常驻 5 格 `■■■■×` 刻度 + 顶栏 `(-25)` 瞬时差值」，与 `06` §3.2 统一为 **「置顶两行全宽敌我态势栏」**（每行独享 `332px` 全宽 Flex `row-between`，无竖线框，零截断）：
     - 战局控制行（`40px`）：`生死决斗 · 第 3 合` | 右侧 `[回放(2)]` + `流速:逐句`（播拍中显 `[快进]`）；
     - 己方态势行（`~26px`，`data-testid="combat-self-line"`）：左 `【你】 血 82/96`（`15~16px` `700` 粗体；有内伤缀朱砂红 `[伤·满100]`；`<40%` 反白胶囊 `【血 22/96·危】`） | 右 `内 45/80(+8)` 或 `[僵直1合]`；
     - 敌方态势行（`~26px`，`data-testid="combat-enemy-line"`）：左 `疤面恶徒 血 60/85`（`15~16px` `700` 粗体，有内伤缀 `[伤]`） | 右 `不足挂齿 · 创口淌血`（或 `[定身1合]`）；
     - `≥10000` 血量统一输出双紧凑格式 `1.42万/1.50万`，保留上限可见性。
  2. 纵向像素预算锁定（`360×780`）：顶部 `40 + 52 = 92px` + 底部双行出招区 `107px`（移除旧 `.combat-status-strip`）= 壳层 `199px`，**主舞台净高 `581px`（占比 `74.5%`）**；在 `21px` 特大字号（行高 `36.5px`）下，单合敌我 6~8 行战报高约 `260~328px < 581px`，100% 免滚动一屏呈现。

---

### `[P0] V11-E1-02` — 引擎批处理、战报拍数与删减门派对既有 72 项测试（含 CLI 黄金回放）的回归冲突防护

- **责任作者**：`mobile-architect`（`06` §2.3、§3.2）、`pkuxkx-researcher`（`07` §2.2、§4.2）、`lore-architect`（`08` §2.3、§5.1）
- **具体依据（一手测试代码核查）**：
  1. **打坐步进契约冲突**：[cli-golden-replay.test.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L127-L137) 执行 `请教 周教头 基本剑法 15` 与 `打坐 12` 并断言输出含 `批量修炼` 及确定性状态哈希。若在底层 `meditateFpInPlace` 将单跳直接改成“一次跨多步直达破境”，会破坏 `createBatchStepper` / CLI `打坐 <N>` 的单步确定性语义。
  2. **战报拍数标签断言**：[cli-golden-replay.test.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L147) 结合 [renderer.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/src/renderer.ts#L22-L47) 硬断言 `turnOut.includes('〔起势〕') && turnOut.includes('〔定伤〕')`（分别对应 `beatKind: 'opening'` 与 `'impact'`），且 [combat.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/combat.test.ts#L113) 断言 `turnBlock.beats.length >= 2`。
  3. **四拍防剧透 DOM 测试 ID 依赖**：[controls-and-combat.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/controls-and-combat.test.tsx#L200-L241) 与 [cr-round1-regressions.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L520-L537) 均通过 `getByTestId('combat-enemy-line')` 校验逐拍防剧透血量变化。
  4. **`sect_tianshi` / `sect_wanshou` 现存测试断言**：[content-schema.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/content-schema.test.ts#L87-L88) 与 [cr-round1-regressions.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L571-L572) 直接断言了这两个门派元数据与创角提示存在。
- **修改验收标准**：
  1. `06` 与 `07` 明确**「引擎单跳确定性 + 前端同步聚合」分层契约**：
     - `meditateFpInPlace` 保持单跳物理步进不变，仅将超充文案改为直白的 `蓄力冲关 37/50（上限 25）` 并**移除单跳内部的无条件 `pushRecentLog`**（改由 `stepBatch` / 单步命令收尾只写 **1 条汇总日志**）；
     - 手机端 `gameStore.ts` 废除 `260ms` `setInterval` 定时器，点 `打坐 / 演练 / 请教` 直接调用同步 `runInstantBatch`（将默认 `batchGranularity` 从 `'until_stop'` 改为 **`'one_step'` 破境/晋升一档**，1 次点击瞬时给出 1 条聚合结果如 `打坐 6 次：内力上限 25 → 26`，彻底消灭 40 连闪且 100% 兼容 CLI `打坐 12`）。
  2. 3 行战报严格映射为 **3 拍 `['opening', 'exchange', 'impact']`**（仅移除冗余第 4 拍 `'posture'`，第 3 拍 `'impact'` 保持 `applyFrameAtBeat: true`），确保 CLI `〔起势〕/〔拆招〕/〔定伤〕` 零回归。
  3. 置顶两行态势栏保留 `combat-self-line` / `combat-enemy-line` `testId`；若在 `v0.1.1` 同步移除 `naming.yaml` 中的 `sect_tianshi`/`sect_wanshou`，须在方案改动清单中显式列出同步更新 `content-schema.test.ts` 与 `cr-round1-regressions.test.tsx`。

---

### `[P1] V11-E1-03` — 主屏「单帧当下聚焦」的 4 个交互断裂边界与内存态 `combatReplays` 刷新防呆

- **责任作者**：`pkuxkx-researcher`（`07` §5.2、§5.3）、`mobile-architect`（`06` §4.2）
- **具体依据（交互流逐帧推演）**：
  1. **致命漏洞 — 战果瞬清陷阱**：`07` §5.2 规定“刚从战斗退回探索态时，主屏重绘为干净的当前房间块”。但引擎在 `COMBAT_POST_CHOICE`（饶命/劈杀）或切磋决出胜负那一步直接令 `nextState.activeCombat = null`！若此刻立即重绘为干净房间块，**银两/物品掉落、经验/道德结算（如 `道德 +4`）以及 `［回放本战（N合）］` 链接会在 0ms 内被清掉，玩家完全看不见战果**！
  2. **同房多次调查与 `环顾` 边界**：在客栈连续点 `斑驳木箱` → `旧酒旗`，或在西街熟路简景下点 `环顾`（`{ type: 'LOOK', expand: 'all' }`）：若清掉 `room_header` 则无法继续点房内其他调查物；若 `环顾` 追加新 `room_header` 则主屏会出现一简一详两个重复房间头。
  3. **战后生死决断态（`post_combat_choice`）上下文衔接**：`07` §5.2 第 4 行若把致胜最后一合战报清掉只留决断框，玩家看不见最后一招如何取胜；保留「致胜末合战报（3~6 行）+ 胜负提示 + `TwoStepConfirmPrompt`」在 `21px` 特大字号下总高仅 `~340px < 581px` 舞台净高，决断按钮依然 100% 稳落 `[56, 780]` 免滚视口。
  4. **内存态 `combatReplays` 刷新/读档空洞**：`combatReplays` 不入存档。当玩家在第 4 合或 `post_combat_choice` 刷新页面 / 导入 `WXM1` 时，`activeCombat.round === 4` 但内存 `combatReplays` 为空。若顶栏按 `round - 1` 显示 `[回放(3)]`，点开即空或异常。
- **修改验收标准**：
  在 `06` §4.2 与 `07` §5.2 补齐以下 4 条精确状态机规则：
  1. **同房间恒留顶头**：探索态 `stageBlocks[0]` 永远为当前房间的最新 `room_header`（执行 `LOOK` 或触发 `once: true` 调查物后原地替换 `stageBlocks[0]`），其下最多保留本房最近 **`3` 条**反馈块（FIFO 挤出旧反馈入 `historyLogBlocks`，同 `replaceKey` 原地更新占 1 块）；仅在 `MOVE` / `GO_BACK` / `TELEPORT` 跨节点时清旧房间反馈。
  2. **退战留果规则**：当 `prevState.activeCombat !== null && nextState.activeCombat === null`（切磋结束、逃跑成功、或生死决断完毕）时，主屏渲染 `[当前房间 headerBlock + 本步终局结算/掉落块 + 行内［回放本战（N合）］]`，**绝不立即清掉战果**；待下一次移动/对话/开战再翻页。
  3. **决断留末合规则**：进入 `post_combat_choice` 时，主屏保留 `[致胜末合战报块 + 胜负块 + TwoStepConfirmPrompt]`，确保 `confirm/cancel` 顶边 `∈ [56, 780]`。
  4. **回放计数实取内存**：顶栏 `[回放(N)]` 与战后 `［回放本战］` 的 `N` 严格取自内存 `currentReplay?.rounds.length ?? 0`；当刷新续局导致 `N === 0` 时，隐藏战后回放钮（或在回放页友好提示“本局自中途展卷续接，此前交锋未载入内存”），且 100% 保留 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L494-L514) 读档恢复 `post_combat_choice` 的自愈逻辑。

---

### `[P1] V11-E1-04` — `06` 与 `07` 之间的 3 处跨文档设计冲突统一

- **责任作者**：`mobile-architect`（`06`）& `pkuxkx-researcher`（`07`）
- **具体依据（跨文档逐条比对）**：
  1. **探索态 `46px` 单行顶栏热区与宽度冲突**：
     - `07` §3.2 改右区为 `血 82/96[内伤]·内 45/80`（点按开 `[休整]`），§5.3 又提议“探索态顶栏地名旁提供 `[战报回放]` / `[行迹日志]`”。
     - 像素核算：`360px` 顶栏净宽 `332px`。左区 `安平镇·青石长街集市`（`9 × 14px = 126px`）+ 右区四位数 `血 120/150[内伤]·内 450/800`（`232px`）= **`358px > 332px` 已直接碰撞截断**；若再塞第 3 个 `[回放]` 按钮必破 `44px` 最小触控间距并严重误触。
  2. **`REST_AT_INN` 客栈床榻 Schema 与疗内伤口径冲突**：
     - `06` §2.3 提议客栈歇息同时恢复外伤与内伤且不白嫖食水；`07` §2.1 写“不治重内伤 + `180s` 冷却”而 §2.2 又写推荐可恢复内伤；现行 [types.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L417-L429) `NodeDef` 仅有 `safe_zone?: boolean`，无客栈/卧榻区分字段。
  3. **战报行数与配色协议微差**：`06` §3.2 为 2 行（无拆招伤词，`↳` 起首），`07` §4.2 为 3 行（保留 1 句部位拆招伤词，`└` 起首，敌受创 `--ink-accent` / 己受创 `--ink-damage`），而 [protocol-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L22-L31) `TextSpanKind` 尚未定义 `'accent'`。
- **修改验收标准**：
  1. **探索态顶栏锁定双热区（严禁塞第 3 钮）**：日常战报回看统一收入 `更多 → 江湖录` 分栏；顶栏左区仅显当前节点名（不重复拼区域前缀，点击仍开 `人物` 页，保持 `min-height: 44px`），右区紧凑为 `血 82/96[伤] · 内 45/80`（1 字 `[伤]`/`[危]`，全宽 `≤185px`），点击右区开闭底部 `[休整]` 抽屉。
  2. **`NodeDef` 统一新增可选 `rest_spot?: 'inn' | 'bed'`**：M0 仅 `anping_inn` 标 `rest_spot: 'inn'`（`anping_west` 仅保留 `safe_zone: true`，彻底根治大街睡客栈穿帮 `AUD-07`）；`REST_AT_INN` 校验 `Boolean(node.rest_spot)` + `180s` 虚拟时钟防连刷冷却，同时恢复外伤与内伤（`maxhp → fullHp, hp → maxhp, fp → maxfp`），食水不免费补满（归井水/食物系统）。
  3. **战报统一锁定 `07` 的 3 行 3 拍 + `└` 姓名绑定双色结算行**：`TextSpanKind` 新增 `'accent'` 并在 `tokens.css` 增 1 行 `.span-accent { color: var(--ink-accent); font-weight: 600; }`（完整保留 `realms.yaml` 6 类 × 8 档伤词武侠质感）。

---

### `[P1] V11-E1-05` — 战中只读 `[回放(N)]` 覆盖页的拍动画竞态与跨页越权逃逸防护

- **责任作者**：`pkuxkx-researcher`（`07` §5.3、§7.4）、`mobile-architect`（`06` §4.2）
- **具体依据**：
  核查 [App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L72-L75) 与 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L97,L305-L315)：
  1. 当前 `showOverlay = s.activeOverlay !== null && !isCombatDisplayActive` 严格封锁了战中打开任何覆盖页。
  2. 若为 `'replay'` 放行：
     - 当 `isPlayingBeats === true` 时点开 `[回放(N)]`，若未先同步冲刷 `playbackQueue`，后台 `beatTimer` 会在舞台 `display: none` 期间继续触发状态变更；
     - 若将 `'replay'` 放入 `SUB_TABS_UNDER_MORE`（或在回放页渲染跳往 `'more'` / `'journal'` 的按钮），玩家在战斗中点击 `← 更多` 会把 `activeOverlay` 切为 `'more'`（要么瞬间掉出覆盖页，要么若放行过宽则能在战斗中违规进入行囊换全身防具或手动覆盖存档！）。
- **修改验收标准**：
  1. `App.tsx` 精确限定战中仅放行只读回放：`const showOverlay = s.activeOverlay !== null && (!isCombatDisplayActive || s.activeOverlay === 'replay');`。
  2. `gameStore.setActiveOverlay('replay')` 在 `isPlayingBeats` 为真时先调用 `flushPlaybackQueueSynchronously()` 结清当前拍。
  3. 战中打开 `'replay'` 时，页头仅显示标题与右上角 `[返回战局]`（`onClose`），**严禁挂载 `← 更多` 或任何切换其他 `OverlayTab` 的入口**。

---

### `[P1] V11-E1-06` — `dist-pwa/assets` `< 150 KiB` 包体数据纠偏、`v0.1.1` 字节收支账本与发布波次切分

- **责任作者**：`pkuxkx-researcher`（`07` §7.3）、`mobile-architect`（`06` §4.2、§5）
- **具体依据**：
  1. **现网基线纠偏**：`07` §7.3 引用了旧报告的 `153,540 B (149.94 KiB)`。经对 `HEAD aa216a1` 的 `dist-pwa/assets/` 一手实测：
     - Node `zlib` `gzip -9` = **`151,563 B`（`148.01 KiB`）**，余量 **`2,037 B`**；
     - GNU `gzip -9` = **`151,686 B`（`148.13 KiB`）**，距 `153,600 B`（`150.00 KiB`）硬红线真实余量为 **`1,914 B`**。
  2. **反对盲删 `PureTextScrollStage` 滚底守卫**：`07` §7.3 建议删去 `PureTextScrollStage.tsx` 的 `MutationObserver`/`ResizeObserver` 滚底逻辑以省体积——**不可全删**！在 `21px` 特大字号或短屏（如微信/浏览器地址栏展开后可视高 `~640px`）下，多段长对话、同房 3 条反馈或战后末合+二次确认框仍可能超出舞台可视高，删掉自动滚底会导致底部选项/确认框藏在折线下方（可删去仅服务 200 块长历史回滚的 `REVIEW_BUFFER_CAP` 分支，但必须保留 `pinToBottom` 与 `post_combat_choice` 强制滚底守卫！）。
  3. **`v0.1.1` 精确 Gzip 收支核算**：
     - [pwa-update-audit.md](file:///D:/projects/wuxia-mud/docs/plans/pwa-update-audit.md) 方案 A+（`vite.config.ts` ~12 行 `manifestTransforms` 注入 SHA-256 `integrity`）：仅写入 `sw.js`，对 `assets/*.{js,css}` 增量为 **`+0 B`**；
     - 新增项（脱战 `RECOVER_HP` + `rest_spot` + 闭关锁定 + 3 行双色战报 + 顶部两行态势栏 + `stageBlocks`/`combatReplays` 单视图回放 + `[休整]` 五令说明）：约 **`+1,250 ~ +1,650 B` gzip**；
     - 确定性减重项：① 废除 `gameStore.ts` `260ms` `batchTimer / setInterval / stopLiveBatch` 及 `live-batch-bar`（约 **`-450 B`**）；② 移除 `ContextQuickTextRow` 底部 `renderCombatStatusStrip` 与 `.combat-status-strip` 且不引入 `buildFiveCellHpGauge`（约 **`-250 B`**）；③ 移除 `combat.ts` 第 4 拍 `posture` 冗余拼接与 `PureTextScrollStage` `REVIEW_BUFFER_CAP` 冗余态（约 **`-250 B`**）；
     - **预计净增量仅 `+300 ~ +700 B`（总包体 `~148.4 – 148.8 KiB < 150 KiB`，安全余量 `> 1.1 KiB`）**。
  4. **M1 内容包体积预警**：当前 `vite.config.ts` 将 `anping-demo.bundle.json` 直接内联进主 JS。一旦填入 `08` Pack 1（12 节点 + 15 NPC + 22 物品完整对白），纯文本数据必使主 JS 增加 `+8 ~ +15 KiB` gzip。
- **修改验收标准**：
  1. `07` §7.3 更正当前 `dist-pwa/assets` 基线为 `148.01 / 148.13 KiB`，并撤回“删除 `PureTextScrollStage` 滚底 Observer”的危险建议，改为上述 3 项安全减重置换策略。
  2. 明确切分交付波次：
     - **`v0.1.1`（当下波次）**：基于现有 3 节点包，闭环 `06` 全部 10 项 BUG + `07` 极简聚焦交互/单视图回放 + 纯武侠隐藏法术 UI + `pwa-update-audit.md` 12 行 SRI `integrity` 防投毒护栏，严守 `dist-pwa/assets` GNU `gzip -9 < 150 KiB`；
     - **`M1 / v0.2.0`（下一波次）**：落地 `08` Pack 1（12 节点 15 NPC）+ P0 商店/随机分支扩展，并在 M1 立项时将「引擎+UI 代码包预算（`< 150 KiB`）」与「内容数据包 `*.bundle.json` 预算」解耦计量。

---

### `[P2] V11-E1-07` — `[战报回放]` 覆盖页奥卡姆剃刀瘦身（砍掉双视图切换与命中统计器）

- **责任作者**：`pkuxkx-researcher`（`07` §5.3、§6.3）
- **具体依据**：
  `07` §6.3 在 `[战报回放]` 页内额外设计了 `视图：[逐合摘要] / 完整评书` 切换按钮，以及顶部自动计算 `你命中 X 招（共伤敌 Y）/ 敌命中 Z 招（你损血 W·内伤 K）` 的统计汇总器。既然单招战报本身已精简为高可读的 3 行结构（10 合仅约 60 行），再维护第二套 2 行摘要模板与结构化战果解析器纯属叠床架屋，徒增 `~500 B` gzip 与维护负担。
- **修改验收标准**：
  `07` §5.3 与 §6.3 精简为**单一清晰回放视图**：`combatReplays` 直接按回合归档引擎生成的标准 3 行式 `TextBlock[]`，在回放覆盖页内按回合分组复用 `<TextBlockView>` 直接渲染（0 视图切换按钮、0 额外统计解析器）。

---

### `[P2] V11-E1-08` — `08` 纯武侠蓝图 P0 扩展的前端隐藏判定与商店极简承载约束

- **责任作者**：`lore-architect`（`08` §5.2）
- **具体依据**：
  `08` §5.2 提出的 4 项 P0 扩展（商店/当铺、纯武侠隐藏法力 UI、确定性 `random_branch`、拜师 `teacherId`/`join_sect`）边界非常克制，零过度设计；仅需钉死两处与前端及旧存档衔接的工程细则。
- **修改验收标准**：
  1. 纯武侠隐藏法力/法术槽/冥思的统一判定式定为：`const hasMagicSystem = registry.skills.some((s) => s.slot_category === 'magic') || state.player.maxmp > 0 || state.player.fullMp > 0;`——纯武侠内容包下 `hasMagicSystem === false`，创角、顶栏、人物页、武学页、`[休整]` 抽屉与战斗加点 **100% 零法力/法术/冥思露出**，同时零改动 `SaveEnvelope v1` 字段。
  2. 明确 Pack 1 `BUY_ITEM` / `SELL_ITEM` 在手机端直接复用既有 NPC 底部抽屉（`quickDrawer: { kind: 'npc', npcId }`）或 `PureTextOverlaySheet` 内部轻量分支，**严禁新增底栏第 5 页签**。

---

## 3. CR Round 2 独立复核结论（`2026-12-29`）

> **复核基线（均经一手逐行实读与字节/正则脚本校验）**：
> - [06-mechanics-bug-audit.md](file:///D:/projects/wuxia-mud/docs/research/06-mechanics-bug-audit.md)（175 行，`35,718 B`，`BOM=False | CR=0 | BadSymbols=0`）
> - [07-pkuxkx-ux-and-combat-clarity.md](file:///D:/projects/wuxia-mud/docs/research/07-pkuxkx-ux-and-combat-clarity.md)（415 行，`61,192 B`，`BOM=False | CR=0 | BadSymbols=0`）
> - [08-hero-lore-and-content-blueprint.md](file:///D:/projects/wuxia-mud/docs/research/08-hero-lore-and-content-blueprint.md)（396 行，`66,976 B`，`BOM=False | CR=0 | BadSymbols=0`，Pack 1 重排 14 列全角舆图 9/9 行严格 `len=14 | hasHalfwidthOrBox=False`、单节点出口 `≤4`）
> - **仓库洁净度**：`git status --short` 确认 0 业务源码/测试/配置改动，0 Git 写操作。
> - **Round 2 终审裁决**：**`SIGN-OFF: PASS`**（遗留 **`P0 = 0, P1 = 0, P2 = 0`**；Round 1 检出的 **`8/8` 项全部 `CLOSED`**）

### 3.1 逐项核销记录（`V11-E1-01 ~ V11-E1-08`）

| 编号 | 原级别 | 责任文档 | 一手核验结果与跨文档一致性确认 | 状态 |
| :--- | :---: | :--- | :--- | :---: |
| **V11-E1-01** | **P0** | `07` §3.1–3.3, §6.2<br/>`06` §3.2 | 已显式撤回 `155.5px` 左右分栏卡、安卓黑体字宽不齐的 `■■■■×` 5 格刻度及顶栏重复 `(-25)`；两份文档 100% 统一为 **`92px` 置顶两行全宽敌我态势栏**（`40px` 控制行 + `52px` 两行 × `332px` 全宽态势栏，主舞台净高 `581px = 74.5%`，`21px` 特大字号单合免滚动），保留 `combat-self-line`/`combat-enemy-line` `testId` 并补齐 `≥10000` 血量 `1.42万/1.50万` 双紧凑显示。 | **CLOSED** |
| **V11-E1-02** | **P0** | `06` §2.3, §3.2, §5<br/>`07` §2.2, §4.1, §7.3<br/>`08` §2.3, §5.2 | 已锁定「引擎 `meditateFpInPlace` 保留单跳确定性 + `蓄力冲关 X/Y` 文案 + `{ silentLog }` 批量收尾单条 `recentLogs`，前端废除 `260ms` `setInterval` 改走同步 `runInstantBatch`（默认 `'one_step'` 破境一档）」；3 行战报严格映射 `['opening', 'exchange', 'impact']` 3 拍（100% 兼容 CLI `〔起势〕/〔拆招〕/〔定伤〕` 与 `beats.length >= 2`）；显式列明删除 `naming.yaml` 中 `sect_tianshi`/`sect_wanshou` 时同步更新 `content-schema.test.ts:86-94` 与 `cr-round1-regressions.test.tsx:571-572`。 | **CLOSED** |
| **V11-E1-03** | **P1** | `06` §4.1<br/>`07` §5.1–5.2, §6.1 | 已补齐 `stageBlocks` 四条状态机守卫：① 同房恒留 `stageBlocks[0] = room_header`（`LOOK` 或改变场景的 `once: true` 调查原地替换）+ 最多 `3` 条 FIFO 反馈；② **退战当步保留 `[房间头 + 终局胜负/掉落/道德块 + 行内回放入口]` 直至下一次移动/交互**（彻底封堵 0ms 瞬清战果漏洞）；③ `post_combat_choice` 保留末合战报 + 确认框稳落 `[56, 780]`；④ `[回放(N)]` 的 `N` 实取内存 `currentReplay?.rounds.length ?? 0` 防刷新续局空洞。 | **CLOSED** |
| **V11-E1-04** | **P1** | `06` §2.3, §3.2<br/>`07` §2.2, §3.2, §4.1<br/>`08` §4.3, §5.2 | 三份文档完全统一：① 探索 `46px` 顶栏严格双热区（不塞第 3 钮，左开 `人物`、右紧凑胶囊 `血 82/96[伤] · 内 45/80` `≤185px` 开 `[休整]`）；② `NodeDef` 新增 `rest_spot?: 'inn' \| 'bed'` + 满状态拦截 + 推进 `300s`（`advanceAge:false`）后设 `180s` 冷却；③ 统一 3 行 3 拍 `└ ` 双色战报（`TextSpanKind` 增 `'accent'`，零虚构 `{招式名}` 字段，完整覆盖 5 类特殊战局）。 | **CLOSED** |
| **V11-E1-05** | **P1** | `06` §4.1<br/>`07` §5.2, §6.3 | 已锁定战中只读 `'replay'` 隔离：打开回放前若 `isPlayingBeats` 为真先调 `flushPlaybackQueueSynchronously()`；`App.tsx` 战中仅放行 `'replay'`，且 `'replay'` 严禁挂入 `SUB_TABS_UNDER_MORE`（战中页头仅显 `[返回战局]`），彻底杜绝战中跨页越权换装或覆写存档。 | **CLOSED** |
| **V11-E1-06** | **P1** | `06` §4.2, §5<br/>`07` §7.3–7.4<br/>`08` §摘要.3, §5.2 | 已校准现网 `HEAD aa216a1` 实测基线为 `148.01 KiB`（zlib）/ `148.13 KiB`（GNU `gzip -9`，余量 `1,914 B`），明确保留 `PureTextScrollStage` 自动滚底与 `post_combat_choice` 强制滚底 Observer，锁定净增 `+300~700 B`（含 `pwa-update-audit.md` 12 行原生 SRI `assets +0 B`）置换账本，并严格切分 `v0.1.1`（排雷+交互+SRI）与 `M1 / v0.2.0`（Pack 1 内容包，代码与数据包预算解耦）两波交付。 | **CLOSED** |
| **V11-E1-07** | **P2** | `06` §4.1<br/>`07` §5.2, §6.3 | 已按奥卡姆剃刀砍掉回放页冗余的「摘要/评书双视图切换 + 命中统计解析器」，单视图直接按回合分组复用 `<TextBlockView>` 渲染。 | **CLOSED** |
| **V11-E1-08** | **P2** | `07` §2.2<br/>`08` §2.3, §5.2 | 已统一纯武侠 `hasMagicSystem` 判定式（配合 `parser.ts` `mingsi` 纯武侠拦截，零破坏 `SaveEnvelope v1`），并约束 M1 `BUY_ITEM`/`SELL_ITEM` 复用既有 NPC 抽屉或 `PureTextOverlaySheet` 分页，严禁扩充底栏第 5 页签。 | **CLOSED** |

### 3.2 实施期非阻塞微护栏提示（供研发写码时顺手遵循）
- **`REST_AT_INN` 满状态拦截与 `bed` / `inn` 精细对齐**：`v0.1.1` 中 `anping_demo` 仅有 `anping_inn`（`rest_spot: 'inn'`，全复 `maxhp/hp/fp`），满状态判定 `hp >= fullHp && maxhp >= fullHp && fp >= maxfp` 完全自洽；未来 M1 引入仅恢复外伤与内力的 `rest_spot: 'bed'`（`anping_home`）时，满状态拦截应按类型判别 `spot === 'inn' ? (hp >= fullHp && maxhp >= fullHp && fp >= maxfp) : (hp >= maxhp && fp >= maxfp)`，避免身负内伤但外伤已满（`hp === maxhp < fullHp`）的玩家在自家木榻空耗一次冷却却 `+0` 收益。
