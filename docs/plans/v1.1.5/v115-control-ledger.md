# `wuxia-mud` `v1.1.5` 去血条内力条·全文字化状态直观呈现总控台账

- **目标版本**：`v1.1.5`（承接 `v1.1.4` 线上基线 `main @ 8f2ad2d`；特性分支 `feat/v1.1.5-puretext-status-and-bar-removal`）
- **总控职责**：`v115-pm-puretext`（Phase 1-2 审美与需求总控与 Spec v1.1 冻结）& `v115-release-mgr`（Wave 3 十进制升版、文档刷新与全量 12 项门禁验真）
- **触发依据（用户真机实拍截图与明确原话诉求）**：
  - 实拍凭证：`v1.1.4` 手机端宣纸主题「切磋 · 第 12 合 · 对阵白沉霜」实时截图（`08:49`，参见 `media_1798851079122_7f913f40.jpg`）。
  - 用户原话指令：
    > 「血条和内力条都不要，一切文字化描述，组织 subagent 梳理分析看看如何文字化描述状态比较直观」
- **规划、调研与评审归档目录（`docs/plans/v1.1.5/` & `docs/reviews/v1.1.5/`）**：
  - 总控台账：[v115-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-control-ledger.md)（本文档）
  - 调研轨道 A（全文字状态词库、武侠语义梯队与经典 MUD 联网检索）：[research-puretext-state-lexicon.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/research-puretext-state-lexicon.md)（负责人：`v115-mud-lexicon-res`，**DONE `#1144`**）
  - 调研轨道 B（全端纯文字界面架构、视觉扫读效率、第 12 合排查与包体影响）：[research-puretext-status-ux.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/research-puretext-status-ux.md)（负责人：`v115-combat-ux-res`，**DONE `#1145`**）
  - 融合总方案（面向用户拍板）：[v115-puretext-status-proposal.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-puretext-status-proposal.md)（**DONE — Proposal v1.1**，用户已正式拍板「方案 A + 写实词梯 + 继续更新」）
  - 独立红队盲排挑战：[proposal-cr-challenger.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/proposal-cr-challenger.md)（负责人：`v115-cr-challenger`，**CLOSED `#1148`**，`0 P0 / 6 P1 / 5 P2` 已全部吸收闭环）
  - 冻结设计规格书（Spec v1.1 — 已获 R2 终签并完成全部实装）：[v115-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md)（**FROZEN & IMPLEMENTED — Spec v1.1**）
  - 独立工程 Spec 审查：[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/spec-cr-eng.md)（负责人：`v115-cr-eng`，R1 `1×P0 + 4×P1 + 3×P2` 全量闭环，**R2 PASS `#1158`**）
  - Wave 1 / Wave 2 / Wave 3 独立审查与验收归档：[wave1-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave1-cr-pm.md)（**PASS `#1163`**）、[wave1-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave1-cr-eng.md)（**PASS `#1164`**）、[wave2-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave2-cr-pm.md)（**PASS `#1172`**）、`req-align-auditor`（**`V115-REQ-ALIGN: PASS` `#1173`**）、[wave2-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave2-cr-eng.md)（**PASS `#1174`**）、[v115-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/v115-acceptance-report.md)（Wave 3 全量 12 项门禁验收报告）、[wave3-release-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave3-release-cr-pm.md)（**PASS `#1185`**）、[wave3-release-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave3-release-cr-eng.md)（**PASS `#1186`**）
- **当前阶段**：**`SEALED / RELEASED（77/77）`**——Spec v1.1 R2 终签放行（`#1158`）；Wave 1 经双路独立 CR 全票 `PASS (P0=0, P1=0)`（`#1163`/`#1164`）封存至 `75/75`；Wave 2 经三路一致放行（`#1172`/`#1173`/`#1174`）+ 6 张 `360×780 @ 2x` 三主题高清实拍图验真封存至 `76/76`；Wave 3 完成十进制升版 `1.1.4 -> 1.1.5`、文档刷新、全量 12 项 WSL 发布门禁一次全绿（`code_gzip9 = 184,091 B <= 184,120 B < 184,320 B`、`world_gzip9 = 112,220 B`、`61/61` 文件 `381/381` 用例、`786/0/0` 平衡、`VIEWPORT_SMOKE_OK` `barCount=0`、`headerHeight=123`）及双终审发布 CR 全票 `RELEASE-SIGN-OFF: PASS (P0=0, P1=0)`（`#1185` / `#1186`），获 `@coordinator` 正式签发上线指令（`#1187`），封存 `20270102_v115_release_and_verify` 至 `77/77`（`Active = 0`）并合入 `main`、打标 `v1.1.5` 推送部署。

---

## 一、实拍图法医拆解与 `v1.1.4` 线上基线一手锚点（只读审计）

### 1.1 用户 `08:49` 真机实拍图逐帧痛点诊断

| 实拍元素 / 位置 | `v1.1.4` 实拍一手表现 | 去条后的核心痛点与风险诊断 | `v1.1.5` 解决方向 |
| :--- | :--- | :--- | :--- |
| 顶部双卡 3 根条形控件 | 我方卡片含绿气血条（约 70%）+ 蓝内力条（约 53%）；白沉霜卡片含红气血条（约 46%）。整块战斗顶栏高度偏高，战报舞台下方大片空白却被顶栏压迫感削弱 | 既保留了「现代游戏进度条」对纯文字武侠意境的割裂，又额外占用约 `75~90px` 垂直空间；一旦彻底删条，原来由条长承担的「比例直观感」必须由文字体系完整接管 | 彻底删除 `.vs-bar` / `.vs-fill` / `.vs-cap` 三根进度条，以纯中文状态词 + 色阶 + 紧凑布局接管，并把省出的垂直高度归还给战报舞台 |
| 我方 `创口淌血` vs 敌方 `衣衫染血` | 我方约 70% 血量右上角显示 `创口淌血`（发灰 `ds`）；白沉霜约 46% 血量右上角显示 `衣衫染血`（古金 `span-accent ds`） | **去条后最致命的“语义倒挂”痛点**：对普通中文读者而言，单看字面会本能觉得「创口淌血」（伤口流血）比「衣衫染血」（衣服沾血）更严重，至少无法在 0.5 秒内判断谁轻谁重。有血条时玩家靠红绿条长兜底，一旦去条，现有 `realms.yaml` 11 阶外伤词（尤其第 4 阶 `60~79%` 与第 5 阶 `40~59%`）会立刻产生强烈误判 | 建立严格通过**「0.5 秒盲排测试」**的强单调气血心理尺（控制合理阶数、锚定轻重分明的体态/伤势阶梯词），并叠加三主题单调色阶双重编码 |
| 我方 `内力 · 真气犹丰` | 约 53% 蓝条上方标注 `内力 · 真气犹丰`（对应 `getInnerQiLabel` 的 `50% ~ 79.9%` 区间） | 去掉蓝条后，「真气犹丰」在中文语感上近似「还很充沛（80% 左右）」，但实际可能刚过半（51%），不利于手动战判断是否够连放 `40~70内` 绝招或该收力省内 | 校准内息阶梯词与阈值感知对齐（让「充盈 / 尚丰 / 过半 / 渐竭 / 将空 / 枯竭」语义贴合实际余量），并与底部绝招按钮耗内/虚线提示形成互补 |
| 内伤封顶提示缺口 | `v1.1.4` 依靠 `.vs-cap` 进度条右侧暗区表达有效血限被内伤压低，底部状态行另附 `内伤` / `重内伤` 标签 | 去条后 `.vs-cap` 同步消失；若只留孤立的 `内伤` 标签而无清晰语境，玩家可能不理解「为何吸气回不满气血」 | 用极简 2~4 字直白内伤文字（如与气血并排或紧凑注记轻/重内伤）明确传达「上限受损」，不写长句 |
| 敌我态势一眼高下 | 双卡之间仅靠各自红绿条长对比判断战局优劣 | 去条后若敌我只剩两个发灰或相近色调的四字词，视觉扫描耗时上升，难以一眼确认「我占上风 / 势均力敌 / 敌将倾颓 / 我方危急」 | 通过**同源强单调词梯 + 敌我色阶落差**自然形成高下对照，并评估是否需要极轻的局势/状态锚点而不增加视觉噪音 |
| 第 12 合 `你 · 惊鸿掠雪步` 施放 `「掠雪惊鸿」` | 舞台仅显示眉标 `你 · 惊鸿掠雪步` 与起手句 `你足尖轻点如雪燕掠空，施出「掠雪惊鸿」，身形霎时疾如流光！`，未见 `[疾行]` / `[身法]` 印章及顶卡状态标 | **一手源码核验结论（初步明确，待轨道 B 复核）**：实拍图顶栏可见 `快进` 按钮（[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L227) 仅在 `isPlayingBeats === true` 时渲染）且速度为 `速度 慢`（360ms/拍）。经查 [skills.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml#L691-L708)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1808-L1839) 与 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1225-L1232)，0 段架势招固定拆为 3 拍：`opening`（眉标）→ `exchange`（起手句）→ `posture`（`applyFrameAtBeat: true`，承载 `气机护身 [疾行] [身法]` 并同步刷新顶卡状态标与内力）。该截图系**精准定格于第 2 拍落地、第 3 拍尚余 360ms 未播放时的正常逐拍中间态**，并非状态丢失 Bug | 待轨道 B 进一步核查逐拍交互节奏与状态呈现是否值得顺手优化，不误判为数据丢失缺陷 |

### 1.2 全仓进度条与状态词一手源码锚点（`main @ 8f2ad2d`）

- **全仓条形控件拉网核实**：经检索 `apps/mobile-web/src/**`，全端仅有一处视觉进度条实现，即 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L179-L192) 与 [L249-L261](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L249-L261) 的 `bar(...)`（我方气血条、我方内力条、敌方气血条），对应样式集中于 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L128-L135)（`.vs-bar`、`.vs-cap`、`.is-f .vs-bar`、`.vs-fill`、`.vs-fill.is-w`、`.vs-fill.is-d`、`.is-f .vs-fill`）。人物、武学、行囊、休整、探索顶栏、战斗抽屉与回放页均无其他视觉条或字符伪条。
- **状态词源与四端复用链**：
  - 冻结基线外伤词表：[content/core/realms.yaml](file:///D:/projects/wuxia-mud/content/core/realms.yaml#L61-L72)（11 阶 `injury_levels`，绝对冻结禁止修改，保证 `anping-demo.bundle.json` 0 diff）。
  - 外置战时词库：[content/packs/anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L58-L102)（现含 `combat_prose.ts` 跃迁句与 `combat_prose.ft` 5 档内息词，以及 `ui_guide` 第五章「看懂战局」说明）。
  - 前端共享解析器：[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L307-L323)（`getEnemyExternalInjury`、`getExternalInjuryShort`、`getInnerQiLabel`），同步驱动战斗顶栏（[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L166-L171)）、探索顶栏（[L281-L306](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L281-L306)）与人物页（[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L251-L257)）。
  - 精确数值查数兜底口与战术提示：[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L196-L245)（`combat_help` 抽屉首行 `当前体魄：气血 X/Y（全盛 Z） · 内力 A/B`）及 [L299-L335](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L299-L335)（底部绝招按钮耗内/冷却/虚线缺项与 `吸气` 禁用态）。

### 1.3 `v1.1.4` 正式上线基线锚定表

| 基线维度 | `v1.1.4` 已上线实测锚点（`main @ 8f2ad2d`） | `v1.1.5` 目标硬约束 |
| :--- | :--- | :--- |
| Git 基线与工作板 | `main @ 8f2ad2d`；`/ws` **`74/74` Sealed**（`Active = 0`） | 本规划轮严格零源码修改；后续实施延续 `/ws` 规范与零冲突分波 |
| `code_gzip9`（JS + CSS） | **`183,993 B`**（JS `179,605 B` + CSS `4,388 B`，距红线 `184,320 B` 余 `+327 B`） | **硬门禁：`code_gzip9 <= 184,120 B < 184,320 B`**（距 180 KiB 恒留 `>= +200 B`；叠加 Wave 1 引擎新能力后在白名单内做等价紧凑化，优选力争压回 `<= 183,993 B`） |
| `world_gzip9` | **`112,056 B`**（距上限 `262,144 B` 余 `+150,088 B`） | 新增/校准状态词表下沉 `anping_town/patches.yaml`，增量极微（预计 `< +500 B`） |
| `anping-demo.bundle.json` | SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` | **绝对冻结：严格 `0` diff**（严禁改动 `content/core/**` 与 `content/packs/anping_demo/**`） |
| 战斗内核、PRNG 与单测 | `59/59` 文件 `372/372` 用例全绿；`786` 场 `0` 平 `0` 异；`Xoshiro128**` PRNG `0` 漂移 | **0 PRNG 漂移、0 战斗公式改动、0 平衡回归**；同步迁移受影响的前端/视口单测 |
| 视觉与纯净底线 | `check-zero-graphics = 0`、`check-cleanroom = 0`、三主题（宣纸/墨夜/古屏）WCAG AA 全 `>= 4.5:1` | **0 进度条、0 ASCII 伪条、0 Emoji、0 禁词、0 新色值变量（必要时实算全部 `>= 4.5:1`）** |

---

## 二、`v1.1.5` 五大第一性原理与奥卡姆剃刀铁律（全流程不可逾越）

两路调研、阶段二方案、独立红队盲测及后续实施均受以下五条铁律刚性约束；触犯任一条直接判定 **P0 阻断**：

| 铁律 ID | 铁律名称 | 第一性原理与刚性约束 | 明令禁止的反模式（P0 阻断项） | 验收判据 |
| :--- | :--- | :--- | :--- | :--- |
| **`LAW-115-01`** | **真·零进度条与零 ASCII 伪条，一切纯中文文字化** | 彻底清除全端所有血条、内力条与内伤封顶条（`.vs-bar` / `.vs-fill` / `.vs-cap`），以纯中文状态文字呈现气血、内伤、内息与临场状态，把纯粹书卷文字 MUD 的审美推至彻底，并释放宝贵的竖屏高度给战报舞台 | 禁止任何变相进度条或字符伪条（包括 `[====----]`、`████░░`、`●●●○○`、`◆◆◇◇`、CSS 线性渐变进度背景、宽度随血量变化的色块条）；禁止保留“显示/隐藏血条”冗余设置开关 | 全仓零条形控件与零伪条字符；顶部战斗状态区垂直高度较 `v1.1.4` 显著瘦身，战报可视空间扩大 |
| **`LAW-115-02`** | **0.5 秒盲排无歧义（强单调中文心理尺）** | 去掉进度条后，文字自身就是唯一标尺：气血、内伤、内息词梯必须具备**天然可排序的直观心理尺**——任意抽取两档词给未接触过本游戏的读者盲排，0.5 秒内即可准确分出轻重高低；严格控制阶数（符合工作记忆规律，避免 11 阶同义词内耗），每个词自带明确程度锚点 | 禁止保留 `创口淌血` vs `衣衫染血`、`气血翻涌` vs `数处淤青`、`真气犹丰` vs `内息尚足` 等语义轻重倒挂或近义难辨的词对；禁止靠堆砌生僻成语炫技导致读者停顿思考 | 独立红队盲测（`v115-cr-challenger`）打乱词梯做盲排校验：**100% 顺序无倒挂、无邻档歧义** |
| **`LAW-115-03`** | **语义 × 三主题色阶双重编码，轻重一眼直觉可感** | 复刻东方矿物色克制美学，将气血/内伤/内息词义与三主题（宣纸/墨夜/古屏）WCAG AA 色阶绑定形成**单调视觉温度梯**（例如健康青玉/主墨 → 轻损常墨/沉墨 → 挂彩古金 → 重创赭红 → 危殆朱砂反白），让玩家无需逐字精读即可在 0.5 秒余光中感知敌我强弱与危急拐点 | 禁止所有中轻度档位全灰成一片看不出落差；禁止满屏彩虹染色喧宾夺主；禁止在古屏或墨夜主题出现对比度 `< 4.5:1` 或主色与状态色糊成一团 | 三主题全色对 WCAG AA 实算 `>= 4.5:1`；`08:49` 第 12 合同场景重绘一眼即判“我轻伤犹稳、敌已过半重创” |
| **`LAW-115-04`** | **保留手动决策清晰度，严防文字堆砌成小作文** | 纯文字化绝不等于“信息减配”或“写成散文”：每张状态信息须在极简 1~2 行内稳定承载四大手动决策信号（① 敌我伤势对比与危急临界；② 内伤压顶原因；③ 内息余量趋势；④ 活跃异常/增益状态），并与底部绝招按钮（耗内/虚线缺项）、`吸气` 状态及顶栏 `说明`（`combat_help` 精确体魄速览）形成零死角闭环；`360×780` 窄屏同时挂 4~5 个状态时布局稳态不挤爆 | 禁止在顶部状态卡写整句长描述（如 10 字以上小作文）；禁止删条后让手动玩家不知道该不该点 `吸气`、为何 `吸气` 回不满、或误判敌我谁先倒地；禁止窄屏状态标溢出或撑破首屏 | `360×780` 模拟满载（长名 + 境界 + 内伤 + 4~5 活跃状态）零溢出、不撑爆；手动四项决策均有明确文字锚点 |
| **`LAW-115-05`** | **工程零回归与务实包体硬门禁铁律** | 奥卡姆剃刀直抵代码层：新直观词表下沉至 `content/packs/anping_town/patches.yaml`（走 `combat_prose` 管线），`content/core/**` 零改动保 `anping-demo.bundle.json` 严格 `0` diff；战斗公式与 `Xoshiro128**` PRNG `0` 漂移；严禁 JS 硬编码新中文兜底串；结合 Wave 1 引擎新能力实测校准，发布硬门禁锁死 **`code_gzip9 <= 184,120 B < 184,320 B`**（并在白名单内做等价瘦身力争压回 `<= 183,993 B`） | 禁止修改 `content/core/realms.yaml` 破坏 `anping-demo` 冻结校验；禁止把新中文词表硬编码进 JS（实测 `+138~174 B` 穿顶）；禁止突破 `184,120 B` 安全硬门禁；禁止引入任何图形/Emoji/历史禁词 | 实测验证：`code_gzip9 <= 184,120 B < 184,320 B`（优选 `<= 183,993 B`）、`anping-demo` `0` diff、PRNG `0` 漂移、10 份必迁测试清单完整闭环 |

---

## 三、并行调研轨道与阶段二融合裁决议程

### 3.1 协作流水线追踪表

| 阶段 / 轨道 | 负责角色 | 独占输出文档 | 核心交付范围 | 当前状态 |
| :--- | :--- | :--- | :--- | :---: |
| **Phase 1 · 总控建账** | `v115-pm-puretext` | [v115-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-control-ledger.md) | 实拍图法医拆解、`v1.1.4` 基线锚定、五大铁律与六项待收敛裁决表 | **DONE** |
| **Phase 1 · 调研轨道 A（词库与语义梯队）** | `v115-mud-lexicon-res` | [research-puretext-state-lexicon.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/research-puretext-state-lexicon.md) | 7 路联网检索；11 阶外伤 & 5 档内息盲排审计；7 阶气血/3 阶内伤+封顶/6 阶内息词梯与三主题色阶；`world_gzip9 +101 B` & 避开 `+278 B` JS 兜底坑 | **DONE (`#1144`)** |
| **Phase 1 · 调研轨道 B（纯文字 UI 架构与 UX）** | `v115-combat-ux-res` | [research-puretext-status-ux.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/research-puretext-status-ux.md) | 全端零余条拉网；第 12 合 `掠雪惊鸿` 正常 Beat 2 定性；A/B/C 三方案 `360×780` 实算；`dist-pwa` 净省 `-160 B` 与 7 份单测迁移表 | **DONE (`#1145`)** |
| **Phase 2 · 融合总方案（v1.0 -> v1.1）** | `v115-pm-puretext` | [v115-puretext-status-proposal.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-puretext-status-proposal.md) | 融合 A/B 轨道并全量闭环红队 `6×P1 + 5×P2`（内伤 `轻内伤/内伤颇重/内伤沉重`+`·吸气已满`、低血战报同屏对齐、古屏精确选择器、同档微闪+`partial` 吸气、砍掉 `.cb-bar` 态势词、统一 `内力` 前缀、真实包体 `-30~-80 B` 与 9 份完整迁移清单） | **DONE (v1.1)** |
| **Phase 3 · 红队独立盲测** | `v115-cr-challenger` | [proposal-cr-challenger.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/proposal-cr-challenger.md) | 独立盲排、360×780 像素极限压测与真实 `dist-pwa` 全功能 `gzip(9)` 复测；检出 `0 P0 / 6 P1 / 5 P2`，已全部吸收闭环入 v1.1 | **CLOSED (`#1148`)** |
| **Phase 4 · 设计规格书（Spec v1.0 -> v1.1）与工程 CR** | `v115-pm-puretext` + `v115-cr-eng` | [v115-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md) & [spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/spec-cr-eng.md) | 锁定用户拍板（方案 A + 写实 `略受微伤` + 纯自益 0 段架势 2 拍）；Spec v1.1 全量闭环 R1 `1×P0 + 4×P1 + 3×P2`，获 R2 终签 `SPEC-SIGN-OFF: PASS (P0=0, P1=0)`（`#1158`） | **FROZEN (`#1158`)** |
| **Wave 1 · 14 键词库、Schema 与纯引擎核心** | `v115-wave1-dev` + `v115-pm-puretext` + `v115-cr-eng` | [wave1-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave1-cr-pm.md) & [wave1-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave1-cr-eng.md) | 交付 `#1160`：14 键 `combat_prose` + `ui_guide`、受击/毒发 `critStamp`、吸气分流与 14 招 2 拍化；双路独立 CR 全票 `WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`（`#1163`/`#1164`），`code_gzip9 = 184,081 B`（`+88 B`），已 `0444` 封存（`75/75`） | **SEALED (`75/75`)** |
| **Wave 2 · 彻删条形控件、方案 A UI 与 6 图实拍** | `v115-wave2-web-dev` + `v115-pm-puretext` + `req-align-auditor` + `v115-cr-eng` | [wave2-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave2-cr-pm.md) & [wave2-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave2-cr-eng.md) | 交付 `#1166`：删尽 3 处 `bar()` 与 7 条 CSS、落地写实 7/3/6 全端统一与古屏护栏、迁 8 测 + 增 1 测 + 6 张 `360×780 @ 2x` 实拍；三方一致放行（`#1172`/`#1173`/`#1174`，`0 P0/P1`），`code_gzip9 = 184,091 B`（CSS `-26 B`），`VIEWPORT_SMOKE_OK` `barCount=0`、`headerHeight=123`，已 `0444` 封存（`76/76`） | **SEALED (`76/76`)** |
| **Wave 3 · 升版 `1.1.5`、文档刷新与 12 项门禁发布** | `v115-release-mgr` + `v115-pm-puretext` + `v115-cr-eng` | [v115-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/v115-acceptance-report.md)、[wave3-release-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave3-release-cr-pm.md) & [wave3-release-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave3-release-cr-eng.md) | 交付 `#1182`：十进制升版 `1.1.4 -> 1.1.5`、刷新全套文档与验收报告，全量 12 项 WSL 门禁全绿；双终审 CR 全票 `RELEASE-SIGN-OFF: PASS (P0=0, P1=0)`（`#1185`/`#1186`），获 `@coordinator` 授权（`#1187`）封存 `20270102_v115_release_and_verify` 至 `77/77` 并合入 `main` 打标 `v1.1.5` 推送上线 | **SEALED (`77/77`)** |

### 3.2 已冻结核心裁决栏（`DEC-115-01..06`，已全量修订入 `v115-design-spec.md` Spec v1.1）

| 裁决 ID | 核心议题 | 用户拍板与 Spec v1.1 终裁（已闭环 R1 ENG-CR `1×P0 + 4×P1 + 3×P2`） | 关联铁律 | 当前状态 |
| :--- | :--- | :--- | :--- | :---: |
| **`DEC-115-01`** | **气血状态词梯：最佳阶数与 100%→0% 强单调词表** | 冻结 `realms.yaml` 0 改；`combat_prose.hp` 8 项写实锁死：`毫发无伤`→**`略受微伤`**→`轻伤在身`→`伤势不轻`→`身负重伤`→`伤重垂危`→`命悬一线`+`已落败`（`[0,1,1,1,2,3,4,4,5,6,6]`，`hp<=0` 优先短路不进 `.hcb`）；三端危急统一 `<20%` 入 `.hcb`；**`combat.ts:1515` 与 `combat.ts:2252`（毒发）共享 `critStamp(isEnemy, tier)`** 同步对齐 `patches.yaml` `ts["9"] -> 气若游丝，难支数合`（`P1-02`）；血量实变以 `key={hp}`+`data-fade` 复用 `@keyframes fi` `150ms` 轻脉动；探索满态保留 `气血充盈`，阶 2 直用 `hp-num` 保 `700` 字重（`P2-03`）。 | `LAW-115-02`, `LAW-115-05` | **LOCKED (Spec v1.1)** |
| **`DEC-115-02`** | **内伤压顶 & 内力充盈度纯文字表达** | 内伤 3 阶锁死 `in: [轻内伤, 内伤颇重, 内伤沉重, 吸气已满]`，**仅战斗我方**撞顶拼 `·吸气已满`；`combat_prose.ih` 2 项（`真气见底，仅略缓伤势` / `外伤已平，内伤犹存`）配合 `combat.ts:2518` **`partial && p.hp < p.maxhp`** 分流吸气战报（`P2-02`）；顶栏前缀统一 **`内力`**，`ft` 6 项 `气海枯竭/丹田将空/真气不济/真气半耗/真气尚足/真气充盈` + `尚未修内`；敌方不显内力。 | `LAW-115-02`, `LAW-115-04` | **LOCKED (Spec v1.1)** |
| **`DEC-115-03`** | **顶部状态区纯文字排版布局（方案 A / B / C 抉择）** | **用户正式拍板锁定「方案 A（素笺双联精简卡）」**：删尽全部 3 根进度条与 7 条 CSS，内伤上提 `.vs-m` 副行（常规 `123~168px` 省 `84~122px`，3 态 `274/316px` 单行稳住，4 态稳折 2 行，双边满载 `261~267px` 0 溢出）；补 `.vs-r { white-space: nowrap }` 与 **`.vs-m > :not(.vs-fp) { margin-left: auto; }`**（杜绝 `:last-child:first-child` 常规回合内力右跳大坑，`P1-01`）；不设 `.cb-bar` 态势词。 | `LAW-115-01`, `LAW-115-04` | **LOCKED (Spec v1.1)** |
| **`DEC-115-04`** | **语义 × 三主题 WCAG AA 色阶双重编码规范** | **0 新增 CSS 变量**，全色对实算 `>= 5.27:1`：气血 `--hl → --rt3(古屏--rt4) → .vs-n(--ink) → --acc → --dmg → .hcb`（**改名 `.vs-n` 避开 `v114:55`/`v108:247` `.vs-hp` 守卫，`P1-03`**）；内力高态统一 `.realm-tier-4`（省 `.vs-b`）；古屏防撞色精确收窄为 `[data-theme="terminal"] :is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent`，保护 `.vs-sts > span` 胶囊实线边框并覆盖探索顶栏。 | `LAW-115-03` | **LOCKED (Spec v1.1)** |
| **`DEC-115-05`** | **全端状态词同步口径与零回归工程边界** | 14 键 `combat_prose` 下沉 `anping_town/patches.yaml`（`world_gzip9 ~+140 B`），`anping-demo` 严格 `0` diff；严禁 JS 硬编码新中文兜底串；`getExternalInjuryShort` 优先查 `combat_prose?.hp` 一处根治双源头闪词；探索伤态去 `[危急]` 且不附 `·吸气已满`；人物页 `L253` 用 3 阶内伤词不附 `·吸气已满`，休整页保纯数值 0 改；`v110:347` `5/0 -> 尚未修内`；**务实锁死硬门禁 `code_gzip9 <= 184,120 B < 184,320 B`**（叠加 Wave 1 引擎能力后在白名单内做等价瘦身，优选力争压回 `<= 183,993 B`，`P0-01`）；锁定经逐行勘误的 **10 份必迁单测**（含 `controls-and-combat` `anping-demo` `气息匀长`、`v108` `L243/244/256/302`、`v114` `L72`/`L222-223`/`L311`、`v011:28-60`，`P1-04`）+ 2 份 `v115` 新套件 + 6 张三主题实拍图。 | `LAW-115-04`, `LAW-115-05` | **LOCKED (Spec v1.1)** |
| **`DEC-115-06`** | **第 12 合 `掠雪惊鸿` 交互核实 & 2 拍微优化定案** | 第 12 合定性为 `速度 慢` 正常 Beat 2 中间帧（非 Bug）；**用户拍板同步纳入 Wave 1**：14 招纯自益 0 段架势技（`!hasEnemyEff && !target_stun_rounds`）压为 2 拍（Beat 2 `posture` 合并 `castSpans + '\n' + postureSpans` 且 `applyFrameAtBeat: true`），1 招敌向减益 0 段技（`act_xuanying_miyan`）保持 3 拍；`block.spans`/`recentLog`/移动端终态文本比特级等价，CLI 由 3 拍标签合并为 `〔起势〕`/`〔态势〕` 2 拍（4 份 CLI 单测 0 回归，`P2-01`），引擎约 `+36~43 B` 已计入总账、`0` PRNG 漂移。 | `LAW-115-01`, `LAW-115-04` | **LOCKED (Spec v1.1)** |

---

## 四、Wave 1 / Wave 2 / Wave 3 实测指标与包体追踪账本

| 里程碑 / 波次 | CSS `gz9` (B) | JS `gz9` (B) | `code_gzip9` (B) | 相对 `v1.1.4` Delta (B) | 距 `184,320 B` 余量 (B) | `world_gzip9` (B) | 单测与门禁 | `/ws` 与 CR 状态 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- | :---: |
| `v1.1.4` 线上基线（`main @ 8f2ad2d`） | `4,388` | `179,605` | **`183,993`** | `0` | `+327` | `112,056` | `59/59` (`372`), `786/0/0` | `74/74` Sealed |
| Wave 1 · 词库 + Schema + 引擎（`#1160`） | `4,388` | `179,693` | **`184,081`** | `+88` | `+239` | `112,220` | `38/38` (`257`), `786/0/0` | **`75/75` Sealed** (`#1163`/`#1164` PASS) |
| Wave 2 · 去条 + 方案 A UI + 6 图（`#1166`） | `4,362` | `179,729` | **`184,091`** | `+98` | `+229` | `112,220` | `61/61` (`381`), `barCount=0` | **`76/76` Sealed** (`#1172`/`#1173`/`#1174` PASS) |
| Wave 3 · 升版 `1.1.5` 终审封版（`#1185`/`#1186`/`#1187`） | **`4,362`** | **`179,729`** | **`184,091`** | **`+98`** | **`+229`** | **`112,220`** | **12/12 WSL 门禁全绿**（GNU `gz9=183,290 B`） | **`77/77` Sealed (`Active = 0`, `#1185`/`#1186` PASS, 正式发布 `v1.1.5`)** |
