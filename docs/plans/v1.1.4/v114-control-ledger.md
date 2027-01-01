# `wuxia-mud` `v1.1.4` 去数值化沉浸武侠叙事与审美观感重构总控台账

- **目标版本**：`v1.1.4`（承接 `v1.1.3` `main @ f9af137`；特性分支 `feat/v1.1.4-pure-prose-and-aesthetic-harmony`）
- **台账总控**：`v114-pm-aesthetic`（Phase 1-2 总控建档与 Spec v1.1 冻结）& `v114-release-mgr`（Wave 3 终态归档与 12 项门禁封版）
- **触发依据（用户真机实拍截图与五句原话诉求）**：
  - 实拍凭证：`v1.1.2` 手机端宣纸主题「战报回放 · 对阵白沉霜」截图（`21:16` 凌雪剑殿，参见 `media_1798809927713_58e73140.jpg`），画面完整暴露 `· 第1击命中（-80）；第2击命中（-75）；第3击命中（-91）；第4击命中（-89）；第5击命中（-83）。`、`└ 【你】受创：连中 5/5 招，气血 -418（你剩 108/1464 · 敌耗内 350 · 敌自定身 1 合）` 与 `（剩 150/2200 · 自动加力 +1）` 等机械数值解说对武侠意境的直接割裂。
  - 用户五句核心原话：
    1. 「感觉大量数值解说比较破坏意境，看要不移除战斗内的数值？战斗场景纯文字描述？」
    2. 「重点关键文字差异化文字突出并做好审美」
    3. 「战斗外的数值体系看下如何对应调整」
    4. 「如何避免数值化带来的出戏以及文字描述的细节增加一点点不能搞的界面混乱！根本原则还是要符合审美的简洁直观」
    5. 「后续优化的去数值化就是要保持意境以及适当的人物状态描述来给出反馈，避免都是无反馈导致战斗没有爽感，这方面也可以找找武侠描述增强下，但不能把文字堆砌过多，你要把控一个度，组织多轮审核分析和联网检索补充，两个版本同步推进，先做好 1.1.3。」
- **规划、调研与评审归档目录**：
  - 总控台账：[v114-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md)（本文档）
  - 调研轨道 A（战斗内去数值纯文字沉浸叙事、关键文字差异化突出与适度细节审美）：[research-combat-immersive-prose.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-combat-immersive-prose.md)（负责人：`v114-combat-prose-res`，**DONE `#1067`**）
  - 调研轨道 B（战斗外数值体系协调与全端武侠审美统一）：[research-outcombat-aesthetic-harmony.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-outcombat-aesthetic-harmony.md)（负责人：`v114-outcombat-ui-res`，**DONE `#1068`**）
  - 调研轨道 C（联网检索 + 武侠战斗打击爽感、人物状态跃迁反馈词库与防堆砌字数硬尺）：[research-wuxia-feedback-craft.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-wuxia-feedback-craft.md)（负责人：`v114-wuxia-prose-res`，**DONE `#1075`**）
  - 冻结设计规格书（Spec v1.1 — R2 双签 PASS 正式冻结）：[v114-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md)（**FROZEN & IMPLEMENTED — Spec v1.1**）
  - 独立交叉评审与终审归档目录：[spec-cr-aesthetic.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/spec-cr-aesthetic.md)（R2 PASS `#1089`）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/spec-cr-eng.md)（R2 PASS `#1090`）、[wave1-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave1-cr-pm.md)（PASS `#1115`）、[wave1-cr-aesthetic.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave1-cr-aesthetic.md)（R2 PASS `#1121`）、[wave1-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave1-cr-eng.md)（R2 PASS `#1122`）、[wave2-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave2-cr-pm.md)（PASS `#1130`）、[wave2-cr-aesthetic.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave2-cr-aesthetic.md)（PASS `#1131`）、[wave2-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave2-cr-eng.md)（PASS `#1129`）、[v114-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/v114-acceptance-report.md)（Wave 3 终审验收报告）、[wave3-release-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave3-release-cr-pm.md)（PASS `#1136`）、[wave3-release-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave3-release-cr-eng.md)（PASS `#1137`）
- **当前阶段**：**`SEALED / RELEASED（74/74）`—— Spec v1.1 R2 双签冻结，Wave 1 经 R1/R2 三审 PASS 封存（`72/72`），Wave 2 经三审 PASS + 7 张 `360×780 @ 2x` 三主题高清实拍图验真封存（`73/73`），Wave 3 完成十进制升版 `1.1.4`、文档刷新、全量 12 项 WSL 发布门禁一次全绿（`code_gzip9 = 183,993 B` 较 `v1.1.3` 净降 `-113 B`，`59/59` 文件 `372/372` 用例全绿，`786/0/0` 平衡）及双路独立发布 CR 全票 `RELEASE-SIGN-OFF: PASS (P0=0, P1=0)`（`#1136` / `#1137`），已封存至 `74/74` 并正式合入 `main`、打标 `v1.1.4` 上线发布**

---

## 一、真机痛点法医拆解与代码基线一手锚点（只读审计）

### 1.1 用户实拍截图逐帧审美诊断（`v1.1.2` 战报回放·对阵白沉霜）

| 截图片段 / 元素 | 现状一手表现 | 审美与意境问题诊断 | 保留 / 重构取向 |
| :--- | :--- | :--- | :--- |
| 多段绝招拆行 | `· 第1击命中（-80）；第2击命中（-75）；第3击命中（-91）；第4击命中（-89）；第5击命中（-83）。` | **头号出戏源**：紧接诗意起手句后瞬间切入流水账算式，且在 `360px` 窄屏下括号扣血项频繁孤立折行（如 `(-75)` 独起一行），破坏阅读韵律 | **彻底移除机械扣血串**，重塑为有起承转合的紧凑武侠连招描摹 |
| 战报尾部遥测括注 | `└ 【你】受创：连中 5/5 招，气血 -418（你剩 108/1464 · 敌耗内 350 · 敌自定身 1 合）`、`（剩 150/2200 · 自动加力 +1）` | 将生死一线的高潮瞬间降格为后台调试日志（裸血量分数、敌耗内点数、自动加力档数、定身合数平铺堆叠） | **去遥测括号堆砌**，以打击体感、人物伤势跃迁、真气动荡与破绽印章自然收束 |
| 正文视觉层次 | 招式起手与交锋正文全段为单一 `span-plain`，仅尾部 `└` 算式行带 `span-accent` / `span-damage` 变色 | **视线重心倒置**：最值得品的绝招名、要害、重创、招架卸力淹没在黑字里，最出戏的 `-418` 反而被朱砂高亮；且实时战斗 `.sst.is-combat` 硬写 `13px / 1.48 / --ink2` 致发灰局促 | **重心归正**：正文关键语义差异化突出，0.5 秒扫清招名、胜负势与危急态，并恢复实时战斗字号与主墨清晰度 |
| 既有视觉底子 | 宣纸暖底（`#F6F2E9`）、柔卡衬底（`#EFE9DC`）、左侧 2px 敌我竖线（`ct-s` 青 / `ct-e` 丹）、简洁底栏五页签、零图标零图形 | 克制素雅，符合东方书卷纯文字 MUD 气质，是本项目的核心审美护城河 | **严格继承并提纯**，绝不引入多余边框、阴影、图形或高饱和彩虹色 |

### 1.2 一手代码锚点（锚定 `v1.1.2` `main @ a0724cd`，经三方源码勘误校准）

- **架构路径一手勘误**：① 并无独立 `CombatReplayOverlay.tsx`，战报回放内嵌于 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L208-L224) 并直接复用 [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L47-L149)，因此引擎与 `TextBlockView` 重构后舞台与回放 100% 同源同步；② 并无独立 `PureTextNpcDrawer.tsx`，NPC 抽屉已合入 [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L505-L806)；③ 唯一含数字的绝招说明 `血煞燃脉（满血 8%）` 位于 [pack2_sects/skills.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml#L931-L932)（非 `pack3`）。
- **战斗数值化文案组装源**：[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1461-L1501)（单招）、[L1610-L1624](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1610-L1624)（`自动加力 +N`）、[L1657-L1683](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1657-L1683)（多段逐击 `(-dmg)`）、[L1750-L1801](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1750-L1801)（多段汇总）、[L1841-L1867](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1841-L1867)（架势）、[L955-L967](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L955-L967)（定身）、[L1374-L1427](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1374-L1427)（吸血/扣内/神兵特效）、[L2189-L2195](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2189-L2195)（毒发）、[L2505-L2507](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2505-L2507)（吸气）、[L406-L436](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L406-L436) & [L2107-L2164](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2107-L2164)（战后结算）。
- **语义 Span、样式与外置通道**：[protocol-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L25-L35)、[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L66) & [L178-L195](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L178-L195) & [L316-L324](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L316-L324)、[packages/content-schema/src/types.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L779-L837)（`ui_guide` 同款外置管线：`types.ts` + `schemas.ts` + `cli.ts` 编译进 `wuxia-world.bundle.json` 且自动跳过 `anping-demo.bundle.json`）。
- **战外界面与数据锚点**：[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L132-L295)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L87-L144) & [L264-L509](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L264-L509)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L93-L95) & [L339-L382](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L339-L382) & [L754-L845](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L754-L845)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L775-L855)、[forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L32-L129)、[effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L649-L661)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L270-L330) & [L497-L510](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L497-L510)、[realms.yaml](file:///D:/projects/wuxia-mud/content/core/realms.yaml#L53-L157)（冻结只读复用）。

### 1.3 版本承接与仓库基线锚定表

| 基线维度 | `v1.1.2` 历史参考基线（`a0724cd`） | `v1.1.3` 正式上线锚点（`main @ f9af137`） | `v1.1.4` Wave 3 实测终态（`feat/v1.1.4-pure-prose-and-aesthetic-harmony`） | 状态 |
| :--- | :--- | :--- | :--- | :---: |
| Git 分支与隔离 | `a0724cd`（`v1.1.2`） | `main === origin/main === f9af137`（`v1.1.3`） | 洁净提交、快进合入 `main`、打标 `v1.1.4` 并推送线上部署验证 | **RELEASED** |
| `/ws` 工作板 | `69/69` Sealed | `71/71` Sealed（`Active = 0`） | Wave 1（`72`）、Wave 2（`73`）与 Wave 3（`74`）全部 `0444` 封存（`74/74` Sealed，`Active = 0`，`doctor` `0/0`） | **SEALED** |
| `code_gzip9` | **`183,966 B`**（余 `+354 B`） | **`184,106 B`**（`B_113` 锚点，余 `+214 B`） | **`183,993 B <= 184,120 B < 184,320 B`**（JS `179,605 B` + CSS `4,388 B`，较 `B_113` 净降 **`-113 B`**，余 **`+327 B`**） | **PASS** |
| `world_gzip9` | **`109,726 B`** | **`109,726 B`** | **`112,056 B <= 262,144 B`**（较 `v1.1.3` `+2,330 B`，余 **`+150,088 B`** / `146.57 KiB`） | **PASS** |
| `anping-demo.bundle.json` | SHA-256 `BBE50409...` | 严格 `0` diff | SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` 严格 **`0` diff** | **FROZEN** |
| 战斗数值引擎与平衡 | `55/55` `336/336`；`786/0/0` | `56/56` `348/348`；`786/0/0` | **`59/59` 文件 `372/372` 用例全绿**；**`786` 场 `0` 平 `0` 异**；`Xoshiro128**` PRNG `0` 漂移 | **PASS** |

---

## 二、用户六条审美、爽感与交互铁律（全流程不可逾越的宪章）

三路调研、Spec 编写、代码实施与多轮独立交叉评审均受以下六条铁律刚性约束；任何方案或实现触犯任一条，PM 与 CR 直接判定 **P0 阻断**：

| 铁律 ID | 铁律名称 | 对应用户原话锚点 | 刚性设计准则 | 明令禁止的反模式（P0 阻断项） | 验收判据 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`LAW-114-01`** | **去出戏数值，还战斗于武侠意境** | 「感觉大量数值解说比较破坏意境，看要不移除战斗内的数值？战斗场景纯文字描述？」 | 实时战斗舞台与战报回放 **100% 单路径彻底清除**机械算式与后台遥测括号（含 `第N击命中（-dmg）`、`气血 -N`、`剩 cur/max`、`敌耗内 F`、`自动加力 +N`、`└ `、`→`、`(N段)`）；绝不保留双轨战报切换；以招式劲力、命中深浅、人物伤势体态、真气浮沉与态势印章传达同等战局信息。 | 禁止「换皮留数」（如把 `-418` 改写成 `痛失四百一十八点血`）；禁止保留新旧双套战报分支污染引擎或炸包体；禁止在战报正文中残留 `(-80)`、`(108/1464)`、`5/5` 等机械表格串。 | 截图对标回放重测：`0` 处出戏算式括号、`0` 处调试遥测字样；实时舞台与战报回放 100% 同源一致。 |
| **`LAW-114-02`** | **关键文字差异化突出，做好东方克制审美** | 「重点关键文字差异化文字突出并做好审美」 | 建立**克制、有主次的语义排版层级**：复用三主题 WCAG AA 矿物色板（**0 新颜色变量**，实算全部 `>= 5.38:1`），**单拍彩色文字锚点硬限 `<= 2` 处 + 尾部 `1~2` 枚态势印章**；古金托绝招名与我方得手、朱砂警重创与濒危、淡青/松青呈招架避过与回气、实底/空心印章显定身/内伤/破防/毒发，令玩家 **0.5 秒扫清回合重心**。 | 禁止「霓虹灯 / 彩虹跑马灯」式满屏染色（单句 `>= 3` 种彩色文字即不合格）；禁止在古屏主题令古金与主墨糊成一团或淡青与回血撞色；禁止实时舞台仍锁死 `13px / --ink2` 发灰。 | 三主题（宣纸/夜墨/古屏）`360×780` 实机截图 + 对比度实算双验真：第一眼即锁定「谁出了何招、命中深浅还是架开、当下危不危急」。 |
| **`LAW-114-03`** | **细节适度微增，严控版面简洁不混乱** | 「文字描述的细节增加一点点不能搞的界面混乱！根本原则还是要符合审美的简洁直观」 | 细节增量以「点睛一笔」为度，严格守住 `360×780` 移动端可读密度硬尺：**普通单拍严格 `2~3` 行、多段绝招硬顶 `<= 4` 行**，单条状态/手感反馈短句严格精炼（杜绝与招式正文重复），行间留白疏朗，彻底消除孤立括号折行。 | 禁止写成冗长网文小作文（单拍超 4 行即一票否决）；禁止 `360×780` 一屏内塞不进 `>= 2` 个完整交锋拍；禁止眉标与正文两行重复印绝招名。 | `360×780` 实测单屏稳容 `>= 2` 个完整交锋块且零孤立符号折行；白沉霜 5 段寒梅点星由 8 行瘦身至 `<= 4` 行。 |
| **`LAW-114-04`** | **战斗内外体系协调，雅致直观不倒退** | 「战斗外的数值体系看下如何对应调整」「符合审美的简洁直观」 | 确立「**战内纯意境叙事 × 战外雅致明晰**」全端统一观：战外（人物/武学/行囊/休整/探索顶栏/NPC抽屉/战后结算/`ui_guide`）保留 L1 决策刚需量化基准（银两、潜能、实战经验、武功等级/装后差值、内限/血限、挂机效率），彻底消除 `伤+32 命+20...` 五维电报串、`切磋(不掉血)`、`解负面`、`24/合` 等 Excel 化与网游腔，统一加力四档词与四端共享伤势/内息词。 | 禁止一刀切抹掉战外数字令玩家「看不出谁强谁弱、不敢买装备」；禁止战内去数后战外仍留 `寒毒24/合`、`自动加力 +1` 等口径打架；禁止破坏 `v1.1.0` 防跳位与 `v1.1.1` 品阶静态排序。 | 玩家无需攻略即可 1 秒比较武功/装备强弱，且探索顶栏 ↔ 战斗双卡 ↔ 人物/休整 ↔ `ui_guide` 世界观与术语 100% 贯通。 |
| **`LAW-114-05`** | **零图形、三主题 WCAG AA 与奥卡姆剃刀** | 「根本原则还是要符合审美的简洁直观」＋ 仓库不可妥协工程底线 | 零 SVG/Canvas/图片/图标库/Emoji（`check-zero-graphics = 0`）；零第三方 IP 与历史禁用术语（`check-cleanroom = 0`）；三主题实算 WCAG AA 全 `>= 4.5:1`；严守奥卡姆剃刀（非必要不增设置项、不留冗余开关与死分支）；`anping-demo.bundle.json` 严格 `0` diff、`SaveEnvelope v1` / `WXM1` 100% 兼容、战斗数学与 `Xoshiro128**` PRNG `0` 漂移、`786+` 场平衡 `0/0`。 | 禁止任何图形/Emoji 混入；禁止改动冻结 `content/core/**`；禁止因新增纯文字词库导致 `code_gzip9` 膨胀突破红线或引入 PRNG 额外调用。 | 12 项全量门禁 + 三主题实拍截图 + `code_gzip9 <= 184,120 B < 184,320 B` 实测全绿。 |
| **`LAW-114-06`** | **去数不丢爽感：打击体感分层 × 状态跃迁不复读 × 把控堆砌之度** | 「后续优化的去数值化就是要保持意境以及适当的人物状态描述来给出反馈，避免都是无反馈导致战斗没有爽感，这方面也可以找找武侠描述增强下，但不能把文字堆砌过多，你要把控一个度」 | 去数值后**绝不允许打起来像“打棉花、无反馈”**：① **打击体感清脆分层**（按相对满血占比区分轻掠 / 实击 / 重创 / 透骨 / 倾颓，兼顾招架微震 vs 透劲震退，令轻重手感一望即知）；② **人物状态跃迁防复读**（首次跌入新伤势档或出现局势拐点时醒目点出体态/气息/步法/神态跃迁——如「步履微滞」「衣襟染红」「气息渐乱」「摇摇欲坠」；若连续两合未跨档，用轻巧动作反馈替代机械复读同一伤势词）；③ **把控堆砌之度**（每条反馈短句 `6~16` 汉字，与招式正文零同义反复，严格压在 `LAW-114-03` 2~3 行 / 多段 `<= 4` 行硬尺之内，词库全部原创无版权风险并下沉 `wuxia-world` YAML）。 | 禁止去数后退化为无力干瘪句（如连砍三合都只吐「伤了对手」无体感递进）；禁止同档内回合复读同一伤势词造成视觉疲劳；禁止照搬他人小说/他游原句；禁止为了堆爽感把每拍写到 5 行以上破坏界面通透。 | 三栏对照（旧账单 vs 干瘪无反馈版 vs 爽感克制版）与全场景单测/真机回放验证：轻刮、跨档重击、招架余震、多段爆发、吸气回稳、残血反杀 6 类回合皆有明确递进爽感且不越行数红线。 |

---

## 三、`code_gzip9 < 184,320 B` 包体预算与「数据驱动减重」架构铁律

### 3.1 包体架构三条硬约束

1. **Terser 实测校准 + 七大架构减重杠杆 + `OPT-114-01..06` 硬控**：经 `v114-cr-eng`（`#1086`）在实测 `dist-pwa` 包上用 `terser@5.51.4` + Node `zlib(9)` 压测纠偏，拆除旧战报/前端代码约释放 `-1,500 ~ -1,600 B`，原始新增逻辑需经 **7 项架构减重杠杆**（37 门 `ss` 下沉 YAML `-315 B`、正则切分 `summaryText` `-184 B`、丹药复用 `outcome.narrations[0]` `-140 B`、11 短键分组结构 `-220 B`、`anping-demo` 复用 `reg.realms` `-240 B`、CSS 删 4 条死类与合并古屏选择器稳压 `<= 4,379 B`、合并发块函数与 `tpl` `-220~-300 B`）压至 `+2,150 ~ +2,350 B`，再叠 Wave 1/2 必做等价瘦身池 `OPT-114-01..06`（`-750 ~ -950 B`）及**每批 `build:pwa` `gz9` 实测不降反增立即回退铁律**，终版死守 **`code_gzip9 <= 184,120 B < 184,320 B`**（以 `v1.1.3` 打标态实测 `B_113` 为 `0` 点，零双计账）。
2. **词库与 37 门流派特长一律下沉至 `content/packs/anping_town/patches.yaml`**：复用 `ui_guide` 同款 `ContentBundle` 可选字段管线（`packages/content-schema/src/{types,schemas,cli}.ts`），以紧凑 11 键 `combat_prose?: CombatProseBankDef`（含 37 门精校 `ss`）外置下发，总 `world_gzip9` 增量仅 `~+2.4 KiB`（稳控 `<= 115,000 B << 262,144 B`），`zod_leaks = 0`；`anping-demo` 兜底复用冻结只读的 `reg.realms`。
3. **严守 `anping-demo.bundle.json` 绝对冻结**：严禁触碰 `content/core/**`（含 `realms.yaml`、`common-items.yaml`）与 `content/packs/anping_demo/**`，确保 SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` 严格 **`0` diff**。

### 3.2 `v1.1.4` 包体预算追踪栏

| 里程碑 / 波次 | CSS `gz9` (B) | JS `gz9` (B) | `code_gzip9` 总计 (B) | 相对 `v1.1.3` 终版 Delta (B) | 距 `184,320 B` 余量 (B) | `world_gzip9` (B) | 判定 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| `v1.1.2` 已上线参考基线（`a0724cd`） | `4,284` | `179,682` | `183,966` | — | `+354` | `109,726` | REF |
| `v1.1.3` 终版基线（`f9af137`，`B_113` 新锚点） | `4,284` | `179,822` | **`184,106`** | **`0`（新锚点）** | **`+214`** | `109,726` | ANCHOR |
| Phase 2 Spec v1.1 Terser 校准预算（R2 双签 PASS） | `+82 ~ +122` | `-200 ~ -95` | **目标 `<= 184,120`** | **目标 `-120 ~ +0 B`** | **`>= +200`** | `~112,200` | **FROZEN** |
| Wave 1 词库下沉 + 纯文字引擎 + `OPT-114`（R2 封存实测） | `4,284` | `179,795` | **`184,079`** | **`-27`** | **`+241`** | `112,056` | **SEALED** |
| Wave 2 三主题排版 + 战外协调 + 7 图实拍（封存实测） | `4,388` | `179,605` | **`183,993`** | **`-113`** | **`+327`** | `112,056` | **SEALED** |
| Wave 3 `v1.1.4` 升版冻结（12 项门禁实测，GNU `gz9=183,185 B`） | **`4,388`** | **`179,605`** | **`183,993`** | **`-113`** | **`+327`** | **`112,056`** | **PASS** |

---

## 四、三路并行调研汇总与收敛裁决栏（`DEC-114-01..09`）

### 4.1 并行调研轨道进度表

| 阶段 / 轨道 | 负责成员 | 独占输出路径（严格 0 源码改动） | 核心调研交付与核验结果 | 状态 |
| :--- | :--- | :--- | :--- | :---: |
| **Phase 1 · 总控建档与追加升格** | `v114-pm-aesthetic` | [v114-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md) | 截图法医拆解、六条审美爽感铁律（含 `LAW-114-06`）、包体数据驱动铁律与 9 项裁决栏 | **DONE (v1.1)** |
| **Phase 1 · 调研轨道 A（战内纯文字沉浸与排版）** | `v114-combat-prose-res` | [research-combat-immersive-prose.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-combat-immersive-prose.md) | 18 类出戏数值分层；2 处暗伤定位；白沉霜两拍 `1:1` 对比；`parry`/`stamp` 三主题 WCAG AA 全 `>= 5.38:1`；`dist-pwa` `gzip9` 实测（否决双轨战报 +730~910 B，纯文字净减 `-125~-350 B`）；9 份单测迁移表 | **DONE (`#1067`)** |
| **Phase 1 · 调研轨道 B（战外数值协调与全端审美）** | `v114-outcombat-ui-res` | [research-outcombat-aesthetic-harmony.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-outcombat-aesthetic-harmony.md) | 全 10 类战外界面盘点与 8 大病灶；40 门武功槽位分轴特长 + 单一招势轻刻度；51/52 绝招纯白话核实；加力四档词单源映射；5 套 `360×780` 样稿与 `ui_guide` 修订；`-20~+110 B` 账本与 10 份单测清单 | **DONE (`#1068`)** |
| **Phase 1 · 调研轨道 C（联网检索 + 爽感反馈词表与控度硬尺）** | `v114-wuxia-prose-res` | [research-wuxia-feedback-craft.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-wuxia-feedback-craft.md) | 4 路联网检索 + 仓内 6 大失爽根因；4 层爽感反馈（5 档相对体感 / 跨档不复读跃迁 / 招架绝招爽点 / 6 大无状态拐点）；82 条原创 YAML 词表实测 `world_gzip9 +1,901 B`（0 PRNG）；三槽互斥控度硬尺与 4 组三栏对照 | **DONE (`#1075`)** |
| **Phase 2 · 三轨融合规格书（Spec v1.1）与多轮交叉评审** | `v114-pm-aesthetic` + `v114-cr-aesthetic` + `v114-cr-eng` | [v114-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md) & `docs/reviews/v1.1.4/spec-cr-*.md` | Spec v1.1 全量闭合 R1 全部 `1×P0 + 8×P1 + 7×P2`，R2 独立双审全票 PASS（`#1089` / `#1090`）正式冻结 | **FROZEN** |

### 4.2 九项核心议题最终收敛裁决栏（`DEC-114-01..09` 全部收口定案入 Spec v1.1）

| 裁决 ID | 核心议题 | 轨道 A / B / C & R1 CR 汇总 | PM 审美与工程终裁（已锁定入 `v114-design-spec.md` v1.1） | 关联铁律 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `DEC-114-01` | **战斗舞台 & 回放去数值彻底度** | 轨道 A/B/C 与 R1 双审一致支持 100% 纯文字单路径；R1 补齐 0 段架势/定身/击倒短路/丹药复用 | **锁定 100% 纯文字单路径**：实时舞台与战报回放共用 `TextBlockView`，彻底清零 `第N击(-dmg)`、`气血 -N`、`剩 cur/max`、`敌/你耗内`、`自动加力 +N`、`└ `、`→`、`(N段)`；补齐 15 招 0 段架势/减益、定身跳过、7 味丹药复用 `outcome.narrations[0]`、`hpAfter<=0` 击倒短路与全 6 类 `combat_turn` 显式 `actorSide`（`state-utils.ts` 纳入 W1 白名单）。 | `LAW-114-01` | **LOCKED (Spec v1.1)** |
| `DEC-114-02` | **关键文字差异化突出规范** | 三主题 × 双底色最低 `5.38:1` WCAG AA；R1 建议升 `700` 字重、古屏虚底线限定 `.i-ct`、CLI 双分支 `[stamp]` | **锁定 0 新色值 + 两枚举扩张**：`TextSpanKind` 增 `parry`（淡青 `--rt3`，古屏映 `--rt4`）与 `stamp`（`TextSpanButton` 空值安全 `(sev ?? 'info')[0]` + 间距）；`.span-accent`/`.span-damage` 升 `700`；古屏 `[data-theme="terminal"] .i-ct .span-accent` 虚底线；硬锁单拍彩色文字 `<= 2` 处 + 印章 `<= 2` 枚；CLI `renderer.ts` `L50/L88` 双分支均包 `[stamp]`。 | `LAW-114-02`, `LAW-114-05` | **LOCKED (Spec v1.1)** |
| `DEC-114-03` | **单拍细节微增与双端控密红线** | R1 查出战报回放页仍 `17px / 294px` 破 4 行红线，须双端统一 `15px` 并收紧宽尺至 `<= 19` 字当量 | **锁定双端 `360×780` 控密硬尺**：将 `15px / 1.62 / --ink` 上提至 `.tbk.i-ct` 同步覆盖实时舞台与回放页，回放卡收至 `8px 10px`（`298px = 19.87` 字/行）；`SEAM-114-02` 收紧至 `<= 19` 字当量、`multi_*` 精炼至 `14~19` 字，保证双端普攻 `2~3` 行、多段恒定 `<= 4` 行。 | `LAW-114-03`, `LAW-114-06` | **LOCKED (Spec v1.1)** |
| `DEC-114-04` | **战斗顶部双卡、战斗说明与探索顶栏联动** | R1 认同零开关方案 A，但要求补 `combat_help` 精确血内、`.vs-bar` 内伤暗区与探索顶栏四阶平滑色阶 | **PM 终裁**：① **战斗双卡 100% 纯意境**（0 裸数、0 `pv%`、0 `(满X)`、我卡非危急左标仅 `气血` 防双伤势词、`.vs-bar` 增纯 CSS `.vs-cap` 内伤封顶暗区、四端共享 5 档内息词 + `尚未修内` 守卫）；② **`combat_help` 顶部补 1 行精确体魄速览**闭环查数出口；③ **底部绝招按钮保留精炼战术刻度**（`70内·自定1合` / `内力0/20`），加力钮升级 `加力·收力/半力/三分/七分/全力`；④ **探索顶栏同步走方案 A**：满态松青 `气血充盈`（`p.maxfp>0 && p.fp*5<p.maxfp*4` 附内息词），伤态按 `61~99%` 古金 / `40~60%` 或内伤朱砂 / `<40%` 反白红平滑过渡。 | `LAW-114-01`, `LAW-114-04` | **LOCKED (Spec v1.1)** |
| `DEC-114-05` | **「显数偏好开关」取舍（收口轨道 A vs 轨道 B 唯一分歧）** | R1 双审均认同零开关方案 A（配 `combat_help` 速览即无决策盲区）；`v114-cr-eng` 校正 `OPT-TOPBAR-TICK` 真实成本为 `+110 ~ +145 B` | **PM 终裁：主线锁定零开关极净方案 A + 预留 1 个用户确认点（`OPT-TOPBAR-TICK`）**：Spec 主线不增第 4 行设置项、不改 `UiPreferences`；随 `v1.1.3` 发版附样稿确认，仅当用户明确勾选才于 Wave 2 启用（真实成本 `+110 ~ +145 B`，仍受 `<= 184,120 B` 硬门禁约束）。 | `LAW-114-05` | **LOCKED (Spec v1.1)** |
| `DEC-114-06` | **战斗外各界面数值协调边界** | R1 建议 37 门 `ss` 下沉 YAML（同修 `踏罡游步`/`云鹤纵步`/`芳华养气诀`）、正则切分 `summaryText`、修正消耗品去重正则与 `effects.ts:L598 & L658` | **锁定「一墨双境 · 战外雅致明晰」**：武学页消灭 `MOD_KEYS` 改查 YAML `ss` 37 门精校表 + 兵刃/拳脚单一综合「招势」轻刻度 + 共享 `formatActiveMoveMeta`；`pack2_sects/skills.yaml:L932` 润色 `血煞燃脉`；`queries.ts` `buildEnergyPlusCycle` 先 `clampInt` 兼容 `SET_MP_PLUS` 且人物页复用单源；清零 `切磋(不掉血)` / `寒毒24/合` / `解负面` / 神兵与消耗品双重数字重复（正则 `/（\+[^）]+）(?=。?$)/`）/ `effects.ts:L598 & L658` 双层括号 / `formatIdleRateSummary` 与 `fmtSparStats` 及终局大数 `fcn` 压缩；战后结算 4 行正则切分既有 `summaryText` 古金高亮突破；同步 `ui_guide` 第 1/4/5 章并保留 `基础N`、`满血上限`、`装备加成`、`属性：`、`切磋点到为止`、第 4 章 `÷20` 与第 5 章 `越级破防` 关键子句。 | `LAW-114-04` | **LOCKED (Spec v1.1)** |
| `DEC-114-07` | **词库数据下沉与 Terser 校准包体账本** | `v114-cr-eng` Terser 实测纠偏 Spec v1.0 穿顶风险，实测给出 7 大减重杠杆与 `cli.ts:L482` 闭环要求 | **锁定紧凑 11 键外置管线 + 7 杠杆 + `OPT-114-01..06`**：`cli.ts` 补 `'combat_prose' in record` 并返回 `{ uiGuide?, combatProse? }`（`anping-demo` 严禁含此键、SHA-256 `0` diff、`zod_leaks = 0`）；`schemas.ts` 严禁 `/\d/`、校 `ts` 键 `'0'..'10'` 与 `multi` 占位符白名单；以 `v1.1.3` 终版 `B_113` 为 `0` 点，每批 `build:pwa` `gz9` 实测验真，终版死守 `code_gzip9 <= 184,120 B < 184,320 B`、`world_gzip9 <= 115,000 B`。 | `LAW-114-05` | **LOCKED (Spec v1.1)** |
| `DEC-114-08` | **既有单测迁移与零回归策略** | `v114-cr-eng` 全仓 55 份测试逐行实查确认 `22` 份必迁 / `33` 份 `0` 改动 | **锁定 `22` 份既有单测精确迁移表（引擎 `9` + 前端 `13`）+ `2` 份 `v1.1.4` 专项新套件**：保留 `基础N`/`满血上限`/`切磋点到为止`/第 4 章 `÷20`/第 5 章 `越级破防`/底部绝招刻度，保 `prng-hash-formulas`/`v102`/`v106(引擎)`/`cli-golden-replay` 等 `33/55` 份 0 改动全绿；Wave 2 必交 6 张三主题 `360×780 @ 2x` 实拍图。 | `LAW-114-05` | **LOCKED (Spec v1.1)** |
| `DEC-114-09` | **去数后打击爽感阶梯、状态跃迁不复读与防堆砌硬尺** | 轨道 C（`#1075`）产出 4 层爽感反馈体系；R1 精校持械招架、多段量词/数词、4 处同拍碰撞与 `v1.1.3` 3 处耦合 | **锁定 Spec v1.1 精校爽感规范**：① `computeRelativeDamageTier` 5 档相对体感（保留旧函数导出）；② 局部 `prevTier` vs `nextTier` 零存档跨档检测 + 同档不复读；③ 招架 `_armed` 仅限**双方均持硬兵刃**、`parry_heavy[0]` 改「腕臂发麻」；④ 多段 `{unit}` 优先 `weapon_type` + 空手 `掌/招`，数词 `['','一','两','三','四','五','六']`；⑤ 危急拐点严格对齐 `prevTier<8 && nextTier>=8`，修复 `poison_tick`/`self_critical[0]`/`same_tier_hit.mid[1]`/吸气 4 处碰撞；⑥ 锁死 `v1.1.3` 毒发/单多段 `addTrackedDamage` 与 RNG `0` 漂移。 | `LAW-114-06`, `LAW-114-03` | **LOCKED (Spec v1.1)** |

---

## 五、分波实施路线与多轮独立交叉评审闭环终态表

### 5.1 零冲突分波执行实绩表

| 波次 | 实际落地边界 | `/ws` 任务 ID | 独立评审与实测结果 | 状态 |
| :--- | :--- | :--- | :--- | :---: |
| **Phase 1 & 2**（三轨调研 + Spec v1.1 闭环 + R1/R2 独立双审） | `docs/{plans,reviews}/v1.1.4/**` | 规划期（`0` 源码/YAML 改动） | `DEC-114-01..09` 终裁 + `v114-cr-aesthetic`（`#1089`）& `v114-cr-eng`（`#1090`）R2 双签 **`PASS (P0=0, P1=0)`** | **FROZEN** |
| **Wave 1**（`content-schema` 11 键 `combat_prose`、`anping_town/patches.yaml` `117` 串 + `ui_guide`、`pack2_sects/skills.yaml`、`packages/engine` 纯文字爽感叙事与 `OPT-114`、`cli-runner` + 单测迁移与新套件） | `packages/{content-schema,engine}/**`、`content/packs/{anping_town/patches,pack2_sects/skills}.yaml`、`apps/cli-runner/**` | `20270101_v114_wave1_prose_schema_and_engine` | R1 -> R2 闭环 `2×P1 + 3×P2`，三路独立 CR 全票 **`PASS (P0=0, P1=0)`**（`#1115`/`#1121`/`#1122`）；`code_gzip9 = 184,079 B`（`-27 B`）；`37/37` 文件 `252/252` 用例 PASS；已 `0444` 封存（`72/72`） | **SEALED** |
| **Wave 2**（`apps/mobile-web` 三主题 WCAG AA 排版、`.tbk.i-ct` 双端 `15px / 1.62`、纯意境双卡 + `.vs-cap` + `combat_help` 体魄速览、四阶探索顶栏、37 门 `ss` + 战外协调 + `OPT-114` + 13 迁移 + 1 新套件 + **7 张三主题 `360×780 @ 2x` 实拍图**） | `apps/mobile-web/{src,tests}/**` | `20270102_v114_wave2_mobile_web_prose_and_harmony` | 三路独立 CR 全票 **`PASS (P0=0, P1=0)`**（`#1129`/`#1130`/`#1131`）+ 7 张高清实拍图逐帧通过；`code_gzip9 = 183,993 B`（`-113 B`）；`59/59` 文件 `372/372` 用例 PASS；`VIEWPORT_SMOKE_OK`；已 `0444` 封存（`73/73`） | **SEALED** |
| **Wave 3**（十进制升版 `1.1.4`、文档与验收报告刷新、12 项全量 WSL 门禁、发布双审、合入打标推送与线上 `6/6` SRI 验真） | 5 份 `package.json`、`save.ts`、3 份版本单测、`CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`、`docs/plans/v1.1.4/v114-control-ledger.md`、`docs/reviews/v1.1.4/{v114-acceptance-report,wave3-release-cr-pm,wave3-release-cr-eng}.md` | `20270102_v114_release_and_verify` | 全量 **12 项 WSL 发布门禁一次全绿** + 双路独立发布 CR 全票 **`RELEASE-SIGN-OFF: PASS (P0=0, P1=0)`**（`#1136` / `#1137`）；已 `0444` 封存（`74/74`、`Active = 0`）并合入 `main`、打标 `v1.1.4` 发布 | **SEALED / RELEASED** |

### 5.2 多轮独立交叉评审签字门禁表

| 门禁节点 | 审美 / 爽感 / 克制 CR | Eng / 包体 / WCAG / 零图形 CR | PM 总控对齐核验 | 缺陷统计 (`P0/P1/P2`) | 门禁裁决 |
| :--- | :--- | :--- | :--- | :---: | :---: |
| Phase 1 总控建档与 `LAW-114-06` 升格 | — | — | `v114-pm-aesthetic` 建档 + 三轨整合 Spec v1.0 落盘 | `0/0/0` | **DONE** |
| Phase 2 `v114-design-spec.md` R1 交叉 CR | REQUEST CHANGES (`#1085`, `0/4/4`) | REQUEST CHANGES (`#1086`, `1/4/3`) | 已逐条闭环修订为 **Spec v1.1** | `1/8/7` -> 全部闭环 | **CLOSED** |
| Phase 2 `v114-design-spec.md` R2 终签冻结 | **PASS (`#1089`, `0/0/0`)** | **PASS (`#1090`, `0/0/3`)** | Spec v1.1 正式冻结 | `0/0/3`（非阻断备忘） | **FROZEN (PASS)** |
| Wave 1 词库下沉与引擎爽感叙事 R1 -> R2 CR + `/ws seal` | R1 `0/2/3` -> **R2 PASS (`#1121`, `0/0/0`)** | **R2 PASS (`#1122`, `0/0/3`)** | **PASS (`#1115`, `0/0/2`)** | `0/0/5`（非阻断备忘） | **SEALED (`72/72`)** |
| Wave 2 前端排版与战外审美 CR（含 7 张三主题实拍图）+ `/ws seal` | **PASS (`#1131`, `0/0/2`)** | **PASS (`#1129`, `0/0/2`)** | **PASS (`#1130`, `0/0/3`)** | `0/0/7`（非阻断备忘） | **SEALED (`73/73`)** |
| Wave 3 `v1.1.4` 12 项门禁、发布双审与上线发版 | **PASS (`#1136`, `0/0/1`)**（PM 文档/审美终审） | **PASS (`#1137`, `0/0/0`)**（工程/产物体终审） | 12 项门禁全绿 + 封存 `74/74` + 合入打标发布 | `0/0/1`（已闭环） | **SEALED / RELEASED (`74/74`)** |
