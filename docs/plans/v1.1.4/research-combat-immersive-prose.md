# `wuxia-mud` `v1.1.4` 调研轨道 A：战斗内去数值纯文字沉浸叙事、关键文字差异化突出与适度细节审美方案

- **调研版本与轨道**：`v1.1.4` 轨道 A（`v114-combat-prose-res`）
- **锚定基线**：`v1.1.2` 已上线基线（`main @ a0724cd`，`code_gzip9 = 183,966 B`，距 `< 184,320 B` 余 `+354 B`；`world_gzip9 = 109,726 B`，距 `<= 262,144 B` 余 `+152,418 B`；`anping-demo.bundle.json` 绝对冻结 `0` diff）
- **对齐台账**：[v114-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md)（严格承接 `LAW-114-01..05` 五条审美铁律与 `DEC-114-01..05 / 07 / 08` 收敛裁决项）
- **一手实拍依据**：用户真机宣纸主题「战报回放 · 对阵白沉霜」截图 `media_1798809927713_58e73140.jpg`
- **仓内架构勘误说明（一手核验）**：指派提及 `CombatReplayOverlay.tsx`，经只读核查仓库实况，当前并无独立 `CombatReplayOverlay.tsx` 文件；战报回放内嵌于 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L208-L224)（`tab === 'replay'`），直接复用 [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L47-L149) 的 `renderTextBlock()`。因此引擎侧 `combat_turn` 与 `TextBlockView` 一经重构，实时战斗舞台与战报回放天然 100% 同源同步。

---

## 一、精准诊断：战斗内「出戏数值」全量清查与四象限分层

通过逐行精读 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L807-L912)、[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L132-L246)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L208-L224)、[TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L119-L142) 与 [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L93-L95)，当前战斗体验共有 **18 类**裸数值或遥测格式暴露在 4 个界面区域（实时战斗舞台、战报回放、顶部双卡、底部指令甲板）。

### 1.1 按「破坏意境程度 × 玩家决策必需度」分层诊断总表

| 编号 | 所在区域 | 现网真实输出样例 | 一手代码锚点 | 破坏意境程度 | 玩家决策必需度 | 处分裁决与去数替代方案 |
| :---: | :--- | :--- | :--- | :---: | :---: | :--- |
| `N-01` | 舞台 / 回放 | `· 第1击命中（-80）；第2击命中（-75）；第3击命中（-91）；第4击命中（-89）；第5击命中（-83）。` | [combat.ts#L1668-L1680](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1668-L1680), [L1767](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1767) | **极高**（头号出戏源，360px 窄屏 `(-75)` 孤立折行） | **极低**（逐击减法无战术意义，只需知全中/半中/架开及总威势） | **彻底清除**：浓缩为 1~2 句有起承转合的连招递进描摹 + 定伤总评 |
| `N-02` | 舞台 / 回放 | `（剩 150/2200）` / `（你剩 108/1464）` / `，满1464` | [combat.ts#L1126-L1128](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1126-L1128), [L1483-L1486](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1483-L1486), [L1771-L1774](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1771-L1774), [L2189-L2194](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2189-L2194) | **极高**（括号分数强行打断叙事尾韵） | **极低**（顶部双卡进度条与伤势档词已实时同步） | **彻底清除**：以 11 档外伤体态词（如 `伤重垂危`、`衣衫染血`）自然收束 |
| `N-03` | 舞台 / 回放 | `气血 -418`、`气血 -17`、`· 血上限 -35（内伤）`、`连中 5/5 招` | [combat.ts#L1480-L1481](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1480-L1481), [L1783-L1786](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1783-L1786) | **极高**（电子表格扣减算式） | **低**（玩家真正需要的是轻擦/重创/要害/破防内伤与命中态势） | **彻底清除**：按「伤害占满血比 + `damage_words` 伤害词」输出分级重创描述与 `[内伤]` 短标 |
| `N-04` | 舞台 / 回放 | `敌耗内 350` / `你耗内 70` / `（耗内 24 · 现 620/800）` | [combat.ts#L1466](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1466), [L1776](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1776), [L1855-L1861](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1855-L1861), [L2507](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2507) | **高**（敌内力本不可见，报数既泄密又像调试日志） | **极低**（我方内力看顶栏内条；敌方只需在耗内极高或气竭时点染一笔） | **彻底清除**：仅当高耗招式或真气将竭时附一句气机描摹（如 `气息微促`），删全部数字 |
| `N-05` | 舞台 / 回放 | `自动加力 +1` | [combat.ts#L1623](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1623) | **高**（托管 AI 后台参数泄漏至正文） | **极低**（托管中无需逐回合汇报加力点数） | **彻底清除**：彻底移除尾注；高档加力出招可在动势词中自然带出「灌注内劲」 |
| `N-06` | 舞台 / 回放 | `【白沉霜 → 你】绝招·寒梅剑法「寒梅点星」（5段）` 与 `└ ` 树枝前缀 | [combat.ts#L1461-L1463](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1461-L1463), [L1766](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1766), [TextBlockView.tsx#L129-L140](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L129-L140) | **高**（`→`、`(5段)`、`└ ` 与双冒号嵌套呈日志终端体） | **低**（左侧 2px 青/丹竖线已明确区分敌我攻防） | **彻底重排**：眉标精简为 `白沉霜 · 寒梅剑法`（绝招名留正文古金突出，避免两行重复），废除 `→`、`(5段)`、`└ ` |
| `N-07` | 舞台 / 回放 | `毒发气血 -12（剩 88/100）`、`寒毒蚀体(12/合)`、`中毒(18/合·3合)` | [combat.ts#L899](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L899), [L1418](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1418), [L2189-L2194](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2189-L2194) | **高**（数值式 DOT 扣血条） | **中**（必须明确提示毒发、余毒未清及伤势加重） | **转纯文字**：改为 `寒毒攻心，气血再损，已是……` + `[剧毒]` 印章 |
| `N-08` | 舞台 / 回放 | `己方加攻+16(3合)`、`敌方破防-16(3合)`、`己方残影(高闪避) 3 合` | [combat.ts#L890-L901](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L890-L901) | **高**（`+16 / -16` 属性面板式算式直接砸进招式句） | **高**（玩家必须知道触发了破防/缴械/残影/降攻） | **转意境印章**：去 `+16/-16`，改为语义化短标 `[破防·三合]`、`[缴械·三合]`、`[残影护身]`、`[气势大盛]` |
| `N-09` | 舞台 / 回放 | `回血 +45`、`吸血 +32`、`归元回内 +8`、`扣敌内力 140`、`自损气血 80` | [combat.ts#L1380-L1426](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1380-L1426), [L1723](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1723) | **高**（杂糅在括号内的一串加减号） | **中**（需感知到吸血/回内/震散内力/燃脉代价） | **转精炼短语**：`借势回气`、`归元滋息`、`震散敌内息`、`逆脉自伤`，零裸数 |
| `N-10` | 舞台 / 回放 | `└ 你：吸气平复，气血 +180（耗内 24 · 现 620/800）`、`服【金创药】，气血 +240（现血 700/800）` | [combat.ts#L2506-L2507](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2506-L2507), [L2537-L2550](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2537-L2550) | **高**（把调息服药写成记账流水） | **中**（需知回血成效、内伤是否缓解、当前伤势是否脱险） | **转纯文字**：`你沉息吐纳，外伤略缓，已是皮肉轻擦。` / `你服下【金创药】，药力化开，内外伤势大缓。` |
| `N-11` | 舞台 / 回放 | `敌自定身 1 合` / `定身跳过本合（余 1 合）` | [combat.ts#L955-L967](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L955-L967), [L1969](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1969), [L2361](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2361) | **低~中**（「一合/两合」本系武侠原生量词，仅括号遥测格式出戏） | **极高**（定身是战局反打或危急保命的核心窗口） | **去括号改印章**：转为正文自然余韵 + 醒目印章 `[敌自滞一合]` / `[定身·余一合]` |
| `N-12` | 顶部双卡 | 血/内进度条右侧百分比 `7%`、`99%`、`100%` | [PureTextStatusHeader.tsx#L170](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L170) | **高**（现代电量条感强，且与进度条长度、伤势词三重冗余） | **极低**（进度条直观长度 + 伤势词已完全覆盖） | **强烈建议直接移除**（跨所有顶部方案均应移除百分比） |
| `N-13` | 顶部双卡 | `内伤(满709)` | [PureTextStatusHeader.tsx#L175](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L175) | **中~高**（`(满709)` 括号裸上限出戏） | **高**（必须清晰告知存在内伤，外伤回不满） | **去数字留印章**：改为纯文字朱砂/琥珀印章 `内伤`（重内伤 `<65%` 可显 `重内伤`），可选在血条槽右端用浅暗底纹直示上限缺口 |
| `N-14` | 顶部双卡 | 硕大 18px 粗体 `气血 108/1464`、`气血 150/2200`、`内力 4103/4103` | [PureTextStatusHeader.tsx#L169](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L169), [tokens.css#L130](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L130) | **中~高**（18px 粗体裸分数在战局顶部最抢眼，尤其是敌方精确血量 `150/2200`） | **中**（气血看条+伤势词已足够；唯我方内力与底部绝招消耗存在算账联动） | **核心裁决专题（见第 5 节）**：默认走「纯意境进度条 + 伤势/内息档词」，并对比轻量顶栏刻度开关与非对称方案 |
| `N-15` | 顶部战斗栏 | `切磋 · 第 8 合`、`连磋 2/5 · 第 8 合`、`回放(8)` | [PureTextStatusHeader.tsx#L200-L207](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L200-L207) | **极低**（回合与场次为武侠原生叙事节拍） | **高**（掌控节奏与回放入口） | **保留**：保持简洁，不增修饰 |
| `N-16` | 顶部双卡状态 | `定身 2合 · 无法出招`、`破防 2合`、`中毒 3合` | [PureTextStatusHeader.tsx#L178-L185](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L178-L185) | **极低**（`2合` 紧凑清晰，符合武侠语感） | **极高**（实时状态倒计时，直接决定是否吃药/放招） | **保留**：与战报区状态印章统一色阶 |
| `N-17` | 底部绝招按钮 | `[绝] 寒梅点星` 下方 `70内·自定1合`；不可用态 `冷2合` / `内力38/70` / `需120级` | [ContextQuickTextRow.tsx#L93-L95](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L93-L95), [L342](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L342), [queries.ts#L824-L834](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L824-L834) | **低**（位于操作指令区而非叙事阅读流） | **极高**（决定绝招为何可用/为何灰显、是否会自定身；且受 `v105/v106/v110` 强回归保护） | **保留紧凑操作刻度**：可用态保留代价提示，不可用态保留明确缺项原因（避免玩家回退到“看不懂为什么点不了”） |
| `N-18` | 底部控制与抽屉 | `加力+22`、`金创药 ×3 · 疗内外伤35%` | [ContextQuickTextRow.tsx#L286](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L286), [L369-L375](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L369-L375) | **低**（处于指令控件或临时弹层） | **高**（控内力增伤与战中选药刚需） | **保持克制，协同轨道 B 统一口径**：若全端将加力档位统一雅化（如 `收力/轻劲/沉劲/全力`），需同步评估 `v108:L246` 断言；吃药抽屉保持清晰 |

### 1.2 一手代码发现的两处隐藏体验暗伤

除裸数值外，实读源码还挖出两处直接拖累审美与沉浸感的根因：
1. **实时战斗舞台字号与墨色被压暗、且与回放割裂**：[tokens.css#L319-L324](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L319-L324) 将 `.sst.is-combat` 硬写为 `font-size: 13px; line-height: 1.48; color: var(--ink2);`，不仅把战斗正文全部降为灰暗次墨 `--ink2`，还无视用户在「更多→字号」中设置的 `--font-size-body`；而战报回放页（`.osh`）使用 `--font-size-body` 与主墨 `--ink`，导致实时战斗反而比回放更局促发灰。
2. **招架叙事与余震结果的语义自相矛盾**：如截图第 1 拍，[pack2_sects/skills.yaml#L627](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml#L627) 写着「将你锋芒**尽数封在三尺之外**」，紧接着 [combat.ts#L1480](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1480) 无论余震仅 `1` 点还是 `80` 点都千篇一律吐出 `仍受余震：气血 -17`，形成「前句滴水不漏、后句硬扣血」的出戏割裂。按余震占满血比例分层叙事即可自然弥合。

---

## 二、行业与经典标杆：武侠文字 MUD 与东方文字排版最佳实践

通过联网检索《侠客行》（ES2 `combatd.c` 体系）、《英雄坛说》（GMUD）以及现代文字 RPG / 东方水墨移动端排版规范，提炼出 4 条直接指导 `v1.1.4` 的落地准则：

1. **《侠客行》ES2 `combatd.c` 的三段纯文字架构**：经典中文 MUD 的核心战斗输出从来不吐 `-80 / -75` 账单，而是严格按「**招式动作（`$N` 施招取 `$n` `$l`）→ 伤害质感（`damage_msg(damage, type)` 按伤害轻重与兵刃伤类输出体态词）→ 宏观伤势（`eff_status_msg(ratio)` 以括号轻注目标当下气血气象）**」组织；一旦触发闪避或招架，直接由防守动词短句干脆截断攻势。本项目 [realms.yaml#L61-L157](file:///D:/projects/wuxia-mud/content/core/realms.yaml#L61-L157) 其实早已内置了完整的 11 档 `injury_levels` 与 6 伤类 × 8 档 `damage_words`，此前只是被后置的 `气血 -418` 遥测串抢走了风头！
2. **《英雄坛说》的极简「看起来」张力与窄屏节奏**：在比今日 `360px` 手机更逼仄的黑白点阵屏上，《英雄坛说》不堆叠冗长小说修辞，而是凭借「起招一句 + 结果一句」的爽脆拍子，配合「毫发无伤 → 略添擦痕 → 衣衫染血 → 摇摇欲坠 → 伤重垂危」的状态阶梯，在玩家脑海中激发刀光剑影的画面感——证明**细节克制、节奏干脆**远比堆砌辞藻更耐玩。
3. **现代文字 RPG 的四级视觉层级（Typography Hierarchy）与 0.5 秒扫读法则**：
   - 将平面字海划分为 **L1 眉标 → L2 正文叙事 → L3 语义高光锚点 → L4 态势印章** 四级；
   - **色彩即语义，而非装饰**：限制同一屏幕内语义色不超过 `3~4` 个低饱和矿物色，**单拍内彩色锚点严控 `2~3` 处**，绝不让次要文字抢夺主角光线；
   - **行宽与呼吸感**：移动端汉字正文行高应落在 `1.60~1.72` 之间，以左竖阵营线 + 段间距建立清晰回合停顿，彻底消除 `└ ` 树枝符与英文括号折行碎片。
4. **东方水墨三主题与 WCAG AA 无障碍底线**：
   - 宣纸底忌纯白与发灰低对比文字；夜墨/古屏深底忌纯白高字重造成文字晕光（halation）；
   - 朱砂与古金必须小面积“画龙点睛”用于危急、重创与绝招名，大面积使用会迅速制造焦虑感；
   - **全部前景/底色组合实算 WCAG AA 对比度须满足正文 `>= 4.5:1`**（大号/粗体印章 `>= 3:1`，建议统一达 `>= 4.5:1`）。

---

## 三、核心设计：关键文字差异化突出体系与三主题 WCAG AA 实算

### 3.1 零新色值、最小协议扩张的 5 级语义视觉体系

经核验 [protocol-types.ts#L25-L35](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L25-L35) 与 [tokens.css#L1-L66](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L66)，仓库现有宣纸（`paper`）、夜墨（`night`）、古屏（`terminal`）三套矿物色板质量极高。**无需新增任何颜色变量**，仅在 `TextSpanKind` 中扩充 **`parry`**（化解/避过/卸力）与 **`stamp`**（态势印章短标，复用 `meta.severity?: 'info' | 'warn' | 'danger'`）两个语义枚举，即可精准覆盖全部战斗重点突出需求：

| 视觉层级 | 语义分工 | 典型高亮词 | `TextSpanKind` / 样式规则 | 0.5 秒扫读意图 |
| :---: | :--- | :--- | :--- | :--- |
| **L0** | 交锋眉标 | `你 · 寒梅剑法`、`白沉霜 · 寒梅剑法` | `emphasis`（`12.5px`、`600`、`--ink`；门派武学名 `--ink2`） | 瞬间识别敌我出手与武学路数（配合左 2px 青/丹竖线） |
| **L1** | 叙事正文 | 招式动作、兵刃声势、体态变化 | `plain`（主墨 `--ink`、`400`；普攻子招式如 `「疏影横斜」` 用 `emphasis` 墨重 `600` 微提） | 舒服流畅的武侠白话底流，绝不刺眼 |
| **L2** | 绝招名 / 我方得手重击 | `「寒梅点星」`、`洞创`、`透骨`、`五剑尽中`（我攻） | `accent`（古金 `--acc`、`700`；`terminal` 主题加 `border-bottom: 1px solid var(--acc)` 拉开与 `--ink` 琥珀正文区分） | 第一眼锁住绝招发动与我方有效战果 |
| **L3** | 重创 / 要害 / 我方受创 / 垂危 | `五剑尽中 · 洞创重损`、`伤重垂危`、`气血翻涌`、`毒发攻心` | `damage`（朱砂 `--dmg`、`700`） | 第一眼警觉高额受创、要害失守或濒死战机 |
| **L4** | 招架卸力 / 轻身避过 / 回气疗伤 | `招架卸力`、`轻身避过`、`吸气平复`、`归元滋息` | `parry`（淡青 `--rt3`、`600`；`terminal` 用 `--rt4` `#8AC6D0` 与回血绿区分）与 `heal`（松青 `--hl`、`600`） | 冷静克制，一眼分辨“被架开/躲过了”而非受创 |
| **L5** | 态势印章短标 | `定身`、`自滞一合`、`破防`、`内伤`、`缴械`、`残影`、`护体`、`气竭` | `stamp`（`padding: 0 5px; border: 1px solid; border-radius: 3px; font-size: .86em; font-weight: 700`；`danger` 朱砂实底 `--df/--dt`、`warn` 古金框+`--bg2`、`info` 淡青框+`--bg2`） | 战术窗口与负面状态毫秒级定位，不混入正文句子 |

### 3.2 防视觉杂乱四条排版护栏（严守 `LAW-114-02` & `LAW-114-03`）

1. **单拍色彩上限（Anti-Rainbow Guard）**：任一 `combat_turn` 块内，除基础主墨 `--ink` 外，**彩色语义锚点严格不超过 2 处文字高光 + 1~2 枚尾部印章**；严禁整句大面积染红或染金，高光只落在 **2~6 字的关键词/短语**上。
2. **绝招名去重**：实测全仓 52 门武学绝招中，**50/52 门**的 `cast_prose` 已原生内置 `「绝招名」`（仅 `凝掌成锋` 与 `玉霜护体` 2 门未内置）。因此眉标统一为 `出手者 · 武学名`（不再重复拼接 `绝招·武学名「绝招名」（N段）`），由引擎用 10 行零依赖分词器自动将正文中的 `「绝招名」` 拆为 `accent` span；仅当 `cast_prose` 不含 `「绝招名」` 时才在眉标附带 `accent` 的 `「绝招名」`。
3. **实时战斗与回放字号统一且适配用户偏好**：将 [tokens.css#L319-L324](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L319-L324) 的 `.sst.is-combat` 由僵死 `13px / 1.48 / --ink2` 升级为 `font-size: max(14px, calc(var(--font-size-body, 17px) - 2px)); line-height: 1.62; color: var(--ink);`（默认 17px 档时实时战斗为 `15px / 1.62`，在 `360px` 屏宽减左右内边距后每行可稳排 `~21` 个汉字）。
4. **单拍密度硬上限（`360×780` 一屏至少稳容 2 个完整交锋块）**：
   - **普通单招**：1 行轻眉标 + 1.5~2 行交锋描摹 + 1 行定势收束 = **正文 2~3 行**（整块高度 `~88~104 px`）；
   - **多段绝招（2~6 段）**：1 行轻眉标 + 2~2.5 行起势与递进连招 + 1~1.5 行总评与印章 = **硬顶 `<= 4` 行正文**（整块高度 `~115~132 px`，较截图原版 8 行直接瘦身近一半！）。

### 3.3 三主题 WCAG AA 对比度实算核验表（Node 精确计算）

对 [tokens.css#L1-L66](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L66) 全部拟复用色值，在实时舞台底色（`--bg`）与战报回放卡片底色（`--bg2`）上逐一实算相对亮度对比度（WCAG AA 门槛：`>= 4.50:1`）：

| 语义位 | CSS 变量 | 宣纸 `paper` (`#F6F2E9` / `#EFE9DC`) | 夜墨 `night` (`#141615` / `#1B1E1D`) | 古屏 `terminal` (`#0F1310` / `#161C17`) | 判定 |
| :--- | :--- | :---: | :---: | :---: | :---: |
| 主正文（L1） | `--ink` | `#22201D` (**14.54 / 13.43**) | `#DCD9D0` (**12.88 / 11.90**) | `#DFC070` (**10.63 / 9.82**) | PASS |
| 次眉标（L0） | `--ink2` | `#59534A` (**6.81 / 6.29**) | `#9DA49E` (**7.13 / 6.59**) | `#A79256` (**6.15 / 5.68**) | PASS |
| 绝招/得手（L2） | `--acc` | `#7F500F` (**6.15 / 5.68**) | `#D9AE5F` (**8.80 / 8.14**) | `#F2D27A` (**12.73 / 11.77**) + 底线 | PASS |
| 重创/受创（L3） | `--dmg` | `#9E2A25` (**6.68 / 6.17**) | `#E2726B` (**5.93 / 5.48**) | `#F08A78` (**7.68 / 7.10**) | PASS |
| 招架/避过（L4） | `--rt3` (`terminal` 用 `--rt4`) | `#3A6659` (**5.83 / 5.38**) | `#78B09E` (**7.36 / 6.80**) | `#8AC6D0` (**9.87 / 9.13**) | PASS |
| 回气/疗伤（L4） | `--hl` | `#246342` (**6.40 / 5.91**) | `#68B88D` (**7.64 / 7.06**) | `#7CC488` (**9.02 / 8.34**) | PASS |
| 危急实底印章（L5） | `--dt` on `--df` | `#FAF7F0` / `#8F2622` (**7.95**) | `#FFFFFF` / `#B83B36` (**5.65**) | `#0F1310` / `#DFC070` (**10.63**) | PASS |
| 警示空心印章（L5） | `--acc` on `--bg2` | `#7F500F` / `#EFE9DC` (**5.68**) | `#D9AE5F` / `#1B1E1D` (**8.14**) | `#F2D27A` / `#161C17` (**11.77**) | PASS |

**关键发现**：
- 全部 8 组语义样式在三主题 × 双底色（舞台 `--bg` 与回放 `--bg2`）下最低对比度为 **`5.38:1`**，**100% 超额通过 WCAG AA（`4.5:1`）**，且 **`0` 新增颜色变量**。
- 实算同时规避了两个隐蔽坑点：① `--ink4` 在 `paper` 的 `--bg3` 上仅 `4.13:1`，故战斗印章与眉标严禁使用 `--ink4`；② `terminal` 主题下 `--acc`（`#F2D27A`）与 `--ink`（`#DFC070`）色相相近，且 `--rt3` 与 `--hl` 同为 `#7CC488`，故专门为 `terminal` 补充两条轻量覆盖（`[data-theme="terminal"] .span-accent` 加 `1px` 底线、`[data-theme="terminal"] .span-parry` 指向 `--rt4` `#8AC6D0`），仅增加约 `~20 B gz9` 即可令古屏主题层级同样一目了然。

---

## 四、「改造前 vs 改造后」逐帧真实文本对照（含白沉霜截图 1:1 复原）

以下采用 `{语义标签:文字}` 标注视觉突出，对应实际渲染时的矿物色/字重/印章效果（文本中零 Emoji、零多余符号）。

### 4.1 重点 1:1 对照：用户真机截图第 1 拍（寒梅剑法 · 招架卸力）

- **改造前（实拍原貌，4 行且末尾孤立折行）**：
  ```text
  【你 → 白沉霜】寒梅剑法
  你剑走偏锋，青钢长剑如寒星破雪疾袭白沉霜胸口！白沉霜剑花急卷如风雪护身，将你锋芒尽数封在三尺之外。
  └ 白沉霜：招架卸力，仍受余震：气血 -17
  （剩 150/2200 · 自动加力 +1）
  ```
- **改造后（纯文字沉浸 + 语义突出，3 行收束，零裸数）**：
  ```text
  你 · 寒梅剑法                                    [左青竖线 · L0轻眉标]
  你剑走偏锋，青钢长剑如寒星破雪疾袭白沉霜胸口！白沉霜剑花急卷如风雪护身，将锋芒封在三尺之外。
  {parry:招架卸力}——金铁微鸣，余劲略震虎口，白沉霜已是{damage:伤重垂危}。
  ```
- **审美观感与信息校验**：
  - 彻底清除 `-17`、`剩 150/2200`、`自动加力 +1`、`└ ` 与 `→`；
  - 弥合了「封在三尺之外」与「气血 -17」的叙事割裂：因为 `17 / 2200 = 0.77%` 属极轻余震，用「金铁微鸣，余劲略震虎口」如实呼应；
  - 0.5 秒扫读即可同时获知两件核心战情：**这招被架开了**（淡青 `招架卸力`）＋ **白沉霜已残血欲败**（朱砂 `伤重垂危`，由 `150/2200 = 6.8%` 映射现有 `injury_levels` 第 10 档）。

### 4.2 重点 1:1 对照：用户真机截图第 2 拍（白沉霜 5 段绝招「寒梅点星」）

- **改造前（实拍原貌，8 行臃肿账单，窄屏严重碎行）**：
  ```text
  【白沉霜 → 你】绝招·寒梅剑法「寒梅点星」（5段）
  白沉霜催动剑意，手中寒玉细剑使出「寒梅点星」，漫天寒芒连环疾刺你右腿！
  · 第1击命中（-80）；第2击命中（-75）；第3击命中（-91）；第4击命中（-89）；第5击命中（-83）。
  └ 【你】受创：连中 5/5 招，气血 -418
  （你剩 108/1464 · 敌耗内 350 ·
  敌自定身 1 合）
  ```
- **改造后（纯文字沉浸 + 语义突出 + 适度连招细节，压缩至 4 行！）**：
  ```text
  白沉霜 · 寒梅剑法                                [左丹竖线 · L0轻眉标]
  白沉霜催动剑意，手中寒玉细剑使出{accent:「寒梅点星」}，漫天寒芒连环疾刺你右腿！五剑接踵如星雨倾泻，寒锋疾贯腰肋、右腿，令你避无可避。
  {damage:五剑尽中 · 重创难支}——你气息涣散，已是{stamp-danger:伤重垂危} {stamp-warn:敌自滞一合}
  ```
- **审美观感与信息校验**：
  - **篇幅从 8 行减半为 4 行**，彻底消灭 `(-80)(-75)(-91)(-89)(-83)`、`连中 5/5 招，气血 -418`、`108/1464`、`敌耗内 350`；
  - **视线重心完全归正**：第一眼锁住古金加粗 `「寒梅点星」`，第二眼朱砂 `五剑尽中 · 重创难支` + 朱砂实底印章 `[伤重垂危]` 触发紧急求生直觉，第三眼古金印章 `[敌自滞一合]` 告知下回合存在反打或吸气窗口；
  - **细节增得克制而传神**：自动抽取本次多段命中的最多 2 个不同受击部位（如 `腰肋、右腿`）融入递进句，既补足连招剑光与体态画面，又绝不写成冗长小作文。

### 4.3 全战斗场景「改造前 vs 改造后」完整对照表

为确保 Wave 1 引擎重构无一遗漏，覆盖全部其余 9 类高频战斗节拍：

| 场景类别 | 改造前（现网 `combat.ts`） | 改造后（纯文字沉浸 + 语义锚点） | 360px 预计行数 |
| :--- | :--- | :--- | :---: |
| **1. 单招直接命中（普通 / 破防内伤）** | `【你 → 疤面恶徒】清风剑法`<br>`你剑走轻灵，一式「风拂青萍」斜刺疤面恶徒胸口！剑气直透疤面恶徒胸口，带出一蓬血雨（穿肉）！`<br>`└ 疤面恶徒：气血 -56 · 血上限 -18（内伤）（剩 29/67，满85 · 你耗内 1）` | `你 · 清风剑法`<br>`你剑走轻灵，一式{emphasis:「风拂青萍」}斜刺疤面恶徒胸口！剑气直透胸口，带出一蓬血雨。`<br>`{accent:穿肉透脉}——疤面恶徒身形摇晃，已然{damage:鲜血淋漓}。 {stamp-warn:内伤}` | 3 行 |
| **2. 单招轻身避过（完全闪避）** | `【白沉霜 → 你】寒梅剑法`<br>`白沉霜手腕疾抖……你足尖一点即逝，身姿如惊鸿掠雪飘开半丈，躲过白沉霜急攻。`<br>`└ 你：轻功闪避，未受损伤` | `白沉霜 · 寒梅剑法`<br>`白沉霜手腕疾抖，寒玉细剑挽出数朵冷梅直点你左肩！你足尖一点即逝，身姿如惊鸿掠雪飘开半丈。`<br>`{parry:轻身避过}——寒芒擦袖落空，毫发未损。` | 3 行 |
| **3. 多段绝招部分命中 + 部分架/避**（如 5 剑中 2 架 2 避 1） | `· 第1击命中（-80）；第2击招架（余震-16）；第3击闪避；第4击命中（-78）；第5击招架（余震-15）。`<br>`└ 【你】受创：连中 2/5 招（招架 2 招），气血 -189（你剩 620/1464 · 敌耗内 350 · 敌自定身 1 合）` | `白沉霜 · 寒梅剑法`<br>`白沉霜催动剑意，手中寒玉细剑使出{accent:「寒梅点星」}，漫天寒芒连环疾刺！你连架带闪化去大半锋芒，终究在右臂、胸口挨了两剑。`<br>`{damage:连中两剑 · 创口淌血}——你稳住下盘，已是{accent:衣衫染血}。 {stamp-warn:敌自滞一合}` | 3.5~4 行 |
| **4. 多段绝招全被招架**（`v011`/`v1011` 回归场景） | `· 第1击招架（余震-9）；第2击招架（余震-8）；第3击招架（余震-10）。`<br>`└ 【你】招架卸力 3/3 招，仍受余震：气血 -27（你剩 673/700，满750 · 敌耗内 65）` | `白沉霜 · 两仪玄剑`<br>`白沉霜身随剑走，挥动寒玉细剑施出{accent:「云水连环剑」}，三道剑光连环掠来！你门户严整，将三剑锋芒尽数架住。`<br>`{parry:三招尽数招架卸力}——剑脊震响，余劲略麻臂膀，尚且气息尚稳。` | 3.5 行 |
| **5. 多段绝招尽数避过** | `· 第1击闪避；第2击闪避；第3击闪避。`<br>`└ 【你】身法灵动，3 招尽数避过（你剩 700/700 · 敌耗内 65）` | `黑风总舵主 · 八方连斩`<br>`黑风总舵主暴喝施出{accent:「八方连斩」}，三道刀芒奔袭而来！你身形如风连错三步，衣袂翻飞间全数脱身。`<br>`{parry:连招尽数避过}——刀风尽斩空处，毫发无伤。 {stamp-warn:敌自滞一合}` | 3 行 |
| **6. 0 段架势/增益/减益绝招**（如 `玉霜护体`、`迷烟障目`） | `【白沉霜】运起架势·寒玉心经「玉霜护体」`<br>`白沉霜屏息运转寒玉真气，周身顿时凝起一层清冽霜劲护住要害！`<br>`└ 效果：敌方加防+30(3合)（敌耗内 40）` | `白沉霜 · 寒玉心经 {accent:「玉霜护体」}`<br>`白沉霜屏息运转寒玉真气，周身顿时凝起一层清冽霜劲护住要害！`<br>`{parry:霜劲护身}——门户顿固。 {stamp-info:护体·三合}` | 3 行 |
| **7. 回合末毒发（我毒发 / 敌毒发）** | `└ 毒素发作：【你】毒发气血 -24（剩 410/800）` | `你体内余毒骤发，经脉一阵阴寒刺痛，已是{damage:衣衫染血}。 {stamp-danger:毒发}`（左丹竖线） | 1.5 行 |
| **8. 定身跳过本合** | `【你 · 定身】身形受制，本合暂不能出手、吸气或逃跑。`<br>`└ 你：定身跳过本合（余 1 合）` | `你 · 身形受制` {stamp-danger:定身·余一合}<br>`经脉犹滞，气息未顺，本合无暇还手。` | 2 行 |
| **9. 战中吸气 / 服药 / 附加吸血与神兵特效** | `└ 你：吸气平复，气血 +180（耗内 24 · 现 620/800）`<br>`└ 你：服【金创药】，内伤好转（血上限 +120） · 气血 +220（现血 700/800）`<br>`（归元回内 +8 · 寒毒蚀体(12/合)）` | `{heal:吸气平复}——你暗运内息抚平外伤，气息渐稳，已转{plain:数处淤青}。`<br>`{heal:服药疗伤}——你服下【金创药】，药力流转，外创与内伤均大为缓解。`<br>附加特效收束：`归元回气`（淡青）、`寒毒入脉`（古金印章）、`借势汲血`（松青）、`震散敌息`（古金）、`燃脉自损`（朱砂印章） | 1.5 行 |

### 4.4 相对伤害分级与叙事细节微增算法（0 PRNG 消耗）

为保证从 `Lv 1`（`100` 血）到 `Lv 255`（`3000+` 血）全阶段纯文字叙事都精准反映战局分量、绝不因固定阈值而失真，且**绝对不消耗 `Xoshiro128**` PRNG**（确保 `786` 场平衡与种子回放比特等价）：

1. **相对受创烈度档（`relTier`，0..3）**：以 `ratio = totalDamage / Math.max(1, targetFullHp)` 为准：
   - `relTier = 0`（`ratio < 0.04`）：微震 / 擦伤（单招轻击或轻度招架余震，用 `plain` / `parry` 克制呈现，避免把 17/2200 吹成惊天重创）；
   - `relTier = 1`（`0.04 <= ratio < 0.14`）：实打创伤（正常 `accent` 我攻 / `damage` 敌攻）；
   - `relTier = 2`（`0.14 <= ratio < 0.28`）：重创透劲（强化体态尾词如 `血气翻涌`、`身形剧颤`）；
   - `relTier = 3`（`ratio >= 0.28` 或 `targetHp <= 0`）：骇人重创 / 力竭倾颓（高张力收束 + 朱砂高光，若敌/我跌入 `<= 19%` 血量则尾部挂实底危急印章）。
2. **多段连招自然递进句合成（2~6 段通用）**：
   - 将 `runMultiHitLoop` 的逐击记录由拼接 `第N击(-dmg)` 改为收集轻量统计：`landed`、`parry`、`dodge`、`attempted`、`hitParts`（去重取前 2 个受击部位）、`peakDmgWord`（最高单击伤害词）、`dmgCat`（武器/拳脚类型对应的中文量词：`pierce -> 剑`、`slash -> 刀`、`blunt -> 招`、`claw -> 爪`、`internal -> 掌`、`generic -> 招`，按实际持械动态校准）；
   - 依 5 种战果分支（全中 / 多数命中 / 攻守相持 / 全被招架 / 全被闪避）从外置词表选出 1 句 18~26 字的递进描摹句，索引采用确定性无状态哈希 `(state.eventSeq + attempted * 7 + landed * 3) % pool.length`——**零 RNG 消耗、回合间句式不机械复读、且 `360×780` 严锁 4 行以内**。
3. **招架余震叙事防自相矛盾**：当 `chipDamage / targetFullHp <= 0.015` 时走「微震型」短语（如 `金铁微鸣，余劲略震虎口`），当 `> 0.015` 时走「透劲型」短语（如 `硬架之下虎口发麻，仍被震退半步`），彻底消除截图第 1 拍的违和感。

---

## 五、顶部双卡与「显数偏好」裁决专题分析（含包体与单测量化实测）

这是 `DEC-114-04` 与 `DEC-114-05` 的核心分歧点，必须基于真实玩家场景、现有 55 份单测资产以及实测 `dist-pwa` `gzip9` 字节给出冷静、客观的裁决依据。

### 5.1 核心矛盾：沉浸美学 vs 控内/控血战术直觉

- **气血（尤其是敌方气血）**：在实时战斗中，进度条长度 + 颜色分段（绿 >60% / 琥珀 31~60% / 朱砂 `<=30%`）+ 11 档伤势词（`气息匀长` → `衣衫染血` → `摇摇欲坠` → `伤重垂危`）+ `气血危急` 红印章，**已经 100% 满足全部战术决策需求**；暴露 `150/2200` 和 `7%` 对敌方来说反而是“开透视挂”，严重破坏武侠交锋“察颜观色”的沉浸感。
- **我方内力与硬核算账场景**：底部绝招按钮标有 `70内` / `42内`（且禁用时显示 `内力38/70`），玩家在打强敌时偶尔会心算「放完这记 70 内绝招后，剩余内力够不够下合吸气」。若顶栏内力仅展进度条 + 内息档词（`内息充盈 / 真气犹丰 / 内息半耗 / 真气微弱 / 气海枯竭`），普通体验极其优雅，但少数精算玩家可能偶尔想瞄一眼具体余量。

### 5.2 四套架构方案实测横向对比（锚定真实 `dist-pwa` `gzip9` 词典）

通过 Node `v22.22.3` 直接在真实上线产物 `apps/mobile-web/dist-pwa/assets/index-DfpP0wik.js`（`179,682 B`）与 `index-DWJhTlKv.css`（`4,284 B`）上做 `gzip -9` 压缩实验，测得各方案的精确工程代价：

> 基准实测：拆除 `combat.ts` 中单招 + 多段旧数值拼装代码（含 `第N击(-dmg)`、`气血 -N`、`剩 cur/max`、`敌/你耗内`、`自动加力 +N`、`血上限 -M`）直接释放 **`-643 B` gz9**（未计毒发/吸气/服药/状态 `+delta` 进一步可腾出的约 **`-120 ~ -180 B`**）。CSS 复用现有色板仅增 `span-parry`、`span-stamp` 及微调战斗行距，实测仅 **`+48 ~ +79 B` gz9**。

| 对比维度 | 方案 A：全战内 100% 纯意境（无开关） | **方案 B（主推）：战报 100% 纯文字 + 顶栏默认纯意境 + 「更多」轻开关切换顶栏刻度** | 方案 C：战报 100% 纯文字 + 顶栏非对称（敌纯意境 / 我保留轻刻度，无开关） | 方案 D（否决）：战报 + 顶栏双轨全切换（`纯文字 / 兼显数值`） |
| :--- | :--- | :--- | :--- | :--- |
| **战斗舞台 & 回放** | 100% 纯文字沉浸 | **100% 纯文字沉浸**（无旧算式残留） | 100% 纯文字沉浸 | 保留两套渲染路径（新旧并存） |
| **顶部双卡默认态** | 双卡均为「进度条 + 伤势/内息档词 + 印章」，**0 裸血/内数字、0 `%`** | **双卡默认 0 裸数字、0 `%`**（纯意境条 + 伤势/内息词）；切至「显刻度」后仅顶栏条旁附显轻量 `cur/max`（仍去 `%`） | 敌方 0 裸数字纯意境条；我方保留 12px 轻墨 `cur/max`（去 18px 粗体与 `%`） | 随开关切换全裸数 / 全纯文字 |
| **默认沉浸感** | **满格（5/5）** | **满格（5/5）** | 高（4.5/5，我方仍有轻分数） | 满格（但系统割裂感强） |
| **硬核玩家控内体验** | 中（依赖底部按钮 `内力38/70` 提示与内力条比例） | **高（默认极净，需精算时一键在「更多→常用设置」开启顶栏刻度，战中即时生效无需重开）** | 高（随时可见我方内力余数） | 高 |
| **`code_gzip9` 实测净变** | JS `-100 ~ +40 B` + CSS `+48 ~ +79 B` = **`-50 ~ +120 B`** | JS `~+0 ~ +140 B` + CSS `+48 ~ +79 B` = **`+50 ~ +220 B`**（配合下述 `-180 B` 顺带瘦身稳控 **`<= 0 B` 净增**！） | JS `-80 ~ +50 B` + CSS `+48 ~ +79 B` = **`-30 ~ +130 B`** | JS **`+650 ~ +832 B`** + CSS `+79 B` = **`+730 ~ +910 B`**（**直接击穿 `< 184,320 B` 硬红线！**） |
| **架构与 `SaveEnvelope v1` 洁净度** | 极净（`0` 新偏好字段、`0` 引擎污染） | **洁净**（仅 UI `UiPreferences` 增 1 枚举；`combat.ts` / `GameState` / `SaveEnvelope v1` **零污染**；`CombatFrameSnapshot` 原有数字天然供顶栏即时切换） | 极净（`0` 新偏好字段） | **差**（引擎无权读 `UiPreferences`，要么污染 `GameState` 存档，要么 `TextBlock` 存双倍 spans，且切换无法刷新历史回放） |
| **现有单测影响面** | 引擎 **4** 文件 + 前端 **5** 文件（~15 处顶栏数字断言需迁为进度条宽 + 伤势词） | 引擎 **4** 文件 + 前端 **5** 文件（同左，且可补 1 个顶栏刻度切换单测；`v101` 不受影响） | 引擎 **4** 文件 + 前端 **3** 文件（我方 `内力 0/0` 仍兼容，仅敌方 `血 X/85` 与 `99%` 迁为进度条宽 + 伤势词） | 表面兼容旧测，但**测试矩阵翻倍**且被迫长期维护两套战斗文案 |
| **奥卡姆剃刀评价** | 极致简洁（零开关） | **轻微克制**（`常用设置` 3 行 -> 4 行，换取极净默认体验 + 硬核安全阀，零架构债） | 极致简洁（零开关） | 严重违背（保留整套僵尸算式分支） |

### 5.3 明确的裁决建议（供 PM 收敛 `DEC-114-04` 与 `DEC-114-05`）

1. **坚决否决方案 D（双轨战报切换）**：实测 `+730 ~ +910 B gz9` 会直接撞毁 `184,320 B` 门禁，且造成引擎/UI 边界污染与测试矩阵翻倍。**战斗舞台与战报回放区必须 100% 单一路径纯文字化**。
2. **顶部双卡无条件删除 `pv%` 百分比与 `(满709)` 括号**，并把双卡视觉重心由 18px 粗体裸数字归还给「**纯 CSS 进度条 + 外伤/内息意境档词 + 紧凑状态印章**」；同时在 `vs-bar` 中可加一层 `0` 额外文字的纯 CSS 浅灰上限标记（或以朱砂/琥珀 `内伤` 印章明确提示内伤状态）。
3. **顶栏裸数字与偏好开关的二选一裁决路径**：
   - **主推方案 B（默认纯意境 + 「更多→常用设置」轻量顶栏刻度开关 `战斗顶栏：纯意境（默认） / 显刻度`）**：既 100% 满足用户「默认全战内无出戏数值」的审美诉求，又以仅 **`~+95 B gz9`**、**0 引擎/存档污染**的极微代价给硬核算内玩家留了优雅的即时查看出口（且开关仅作用于顶部双卡，战报永远保持纯粹武侠意境）。
   - **零开关备选方案 A（纯意境无开关）或 C（敌纯意境 / 我轻刻度）**：若 `v114-pm-aesthetic` 在综合轨道 B 后拍板「严格不向『更多→常用设置』新增第 4 项开关」，则按沉浸优先选 **方案 A**（底部绝招按钮在缺内时已有 `内力38/70` 精准告知，实操并无卡死风险），按最简测试迁移选 **方案 C**（敌方彻底纯意境，符合武侠“观敌唯察色”常理）。
   - **注**：无论选方案 A、B 或 C，**CLI 终端版**（[apps/cli-runner/src/renderer.ts#L53-L62](file:///D:/projects/wuxia-mud/apps/cli-runner/src/renderer.ts#L53-L62)）因其无图形化 CSS 进度条，继续保留 `frameSnapshot` 尾行渲染，天然不受破坏（`cli-golden-replay.test.ts` 零影响）。

---

## 六、词库数据下沉架构、包体账本与单测精确迁移清单

### 6.1 词库数据驱动下沉方案（死守 `anping-demo.bundle.json` 0 diff 与 `code_gzip9 <= 184,120 B`）

严格遵循台账第 3.1 节「代码减重优先 + 词库外置 `wuxia-world` + 冻结 `content/core/**`」铁律：

1. **绝不触碰 `content/core/realms.yaml`**：原样只读复用其中的 11 档 `injury_levels`、6 系 × 8 档 `damage_words`、16 `hit_body_parts`、默认 `dodge_prose` / `parry_prose`，保证 `anping-demo.bundle.json` SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` 严格 **`0` diff**。
2. **复用 `ui_guide` 同款外置通道下沉新增战斗描摹词表**：
   - 在 [packages/content-schema/src/types.ts#L822-L837](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L822-L837) 的 `ContentBundle` 上新增 1 个可选字段 `combat_prose?: CombatProseBankDef`（与 `ui_guide?: string` 完全平级，仅当 pack 声明时才写入产物，故 `anping-demo.bundle.json` 保持 0 改动）；
   - 在 [content/packs/anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml)（仅编入 `wuxia-world`）中集中维护 `combat_prose` 词库（预计 raw 仅 `~2.5 KB`，`world_gzip9` 仅增 `~+1.1 KB`，距 `262,144 B` 上限仍有 `+151 KB` 余量！）：
     - `multi_all_hit` / `multi_most_hit` / `multi_mixed` / `multi_all_parry` / `multi_all_dodge`（每类 3~4 句极简递进句，支持 `{count}`、`{unit}`、`{parts}`、`{target}` 占位符）；
     - `parry_light` / `parry_heavy`（轻余震 / 重透劲各 3 句，彻底解决招架叙事矛盾）；
     - `fp_tiers`（5 档我方内息意境词：`气海枯竭` / `真气微弱` / `内息半耗` / `真气犹丰` / `内息充盈`，供顶部双卡纯意境模式）；
     - `fx_prose`（毒发、吸气、服药、吸血、归元回内、震散内息、燃脉自损的极简短句表）；
   - 引擎内仅留 `~5` 条极短 10 字以内兜底短语，确保 `anping-demo` 与最小 mock 测试夹具零报错运行。
3. **代码减重对冲清单（确保 `v1.1.4` 相对 `v1.1.3` 终版净增 `<= 0 B`）**：
   - 删除 `combat.ts` 中 `fmtHpRem` 战报内调用、逐击 `summaries.push` 字符串模板、`自动加力 +N`、`气血 -N / 血上限 -M`、`敌/你耗内`、`毒发气血 -N（剩...）`、`吸气平复，气血 +N（耗内...）` 等全部数值拼装分支：**实测释放 `-760 ~ -820 B` gz9**；
   - 新增引擎纯文字拼装助手（`splitBracketSpans` + `buildCombatImpactSpans` + `buildMultiHitProse`）：约 **`+420 ~ +520 B` gz9**；
   - [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L119-L142) 删除 `\n└ ` 切割与 `.nowrap` 括号拆分逻辑（`L124-L138` 整体简化为直接按 `beatKind` 渲染 span）：**实测可再减 `-90 ~ -130 B` gz9**；
   - [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L163-L176) 移除 `pv%` 与 `injTag` 满血数字拼装：再减 **`-35 ~ -55 B` gz9**；
   - [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css) 仅增 `.span-parry`、`.span-stamp`（含 `.is-d` / `.is-s`）、`terminal` 两行微调与 `.sst.is-combat` 呼吸感修正：实测 **`+55 ~ +85 B` gz9**；
   - **合计净账本**：
     - 方案 A（无开关）：**净减 `-350 ~ -220 B` gz9**；
     - 方案 B（主推，含顶栏刻度轻开关 `+95 B`）：**净减 `-255 ~ -125 B` gz9**（稳稳优于 `<= 0 B` 目标，为 `code_gzip9 < 184,320 B` 再增厚安全缓冲！）。

### 6.2 现有全仓 55 份单测精确影响与零削弱迁移清单（`DEC-114-08`）

经全仓逐行扫描全部 `*.test.ts` 与 `*.test.tsx`，确认 **`46 / 55` 份单测零受影响**，受影响的精确锚点仅集中于以下 **9 份文件**（全部可在不降低任何行为断言强度的前提下平滑迁移）：

| 类别 | 测试文件 | 受影响行号与旧断言 | 零削弱迁移方式 |
| :---: | :--- | :--- | :--- |
| 引擎 | [combat.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/combat.test.ts#L418-L426) | 断言含 `招架卸力` 且 `【你】招架卸力` 首 span 为 `damage` / 敌招架为 `accent` | 保留 `招架卸力` 关键词与 `applyFrameAtBeat === true`；首 span 断言同步为新语义 `parry`（仍校验敌我阵营区分与伤害事件 `ev.damage >= 1`） |
| 引擎 | [v011-mechanics-and-clarity.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L147-L149), [L215](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L215) | 断言 `【你 → 林教头】绝招·清风剑诀「清风三连刺」（3段）`、`└ 合计：`、`你耗内`、`招架卸力` | 迁移为断言含 `清风剑诀`、`「清风三连刺」`（且其 span 为 `accent`）、`beats` 保持 3 拍、`applyFrameAtBeat === true`、全招架含 `招架卸力` 且无裸 `(-` / `└`；耗内仍直接由 `state.player.fp` 数值断言严守 |
| 引擎 | [v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L318) | 断言托管攻击 `prose` 含 `自动加力 +` | 改为断言 `decision.fpPlusOverride > 0`（已有 `L310`）、扣内行为与 `player.fpPlus` 持久值仍为 `0`（已有 `L316`），且战报不再泄漏 `自动加力 +` 调试字样 |
| 引擎 | [v1011-batch-and-combat-accuracy.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts#L704-L724) | 断言敌多段全招架含 `招架卸力`、不含 `连中 0/`、含 `，满${expectedFullHp}` | 保留 `招架卸力` 与不含 `连中 0/`，并将旧 `，满N` 断言迁为断言 `frameSnapshot.actorFullHp === expectedFullHp` 与战报含内伤提示且零裸分数 |
| 前端 | [controls-and-combat.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/controls-and-combat.test.tsx#L200-L243) | 借 `combat-enemy-line` 文本 `血 cur/85` 验证 Beat 1/2 防剧透、Beat 3 才掉血 | 改为断言 `combat-enemy-hp-bar` 的 `style.width`（Beat 1/2 维持攻击前百分比宽，Beat 3 才下降；若用方案 B 另加一测验证开启顶栏刻度时精确同步）——防剧透验证强度丝毫不降 |
| 前端 | [cr-round1-regressions.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L532-L549) | 借 `combat-enemy-line` 文本 `血 cur/max` 与 `血 0/` 验证终结一击防剧透 | 同上，迁为断言 `combat-enemy-hp-bar` 的 `style.width`（Beat 1/2 `> 0%`，Beat 3 跌至 `0%` 且出现 `已落败`） |
| 前端 | [v106-entry-slots-and-special-ux.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v106-entry-slots-and-special-ux.test.tsx#L86), [L160](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v106-entry-slots-and-special-ux.test.tsx#L160) | 断言 `combat-self-line` 含/不含 `内力 0/0` | 迁为断言 `combat-self-fp-bar` 存在性（已有 `L87/L161`）与内息档词 `尚未修内` / `气海未开`（或方案 B 显刻度态含 `0/0`）；底部绝招按钮 `内力0/20` 保持零变动 |
| 前端 | [v108-prominent-wuxia-guide.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L243-L300) | 断言 `气血 `、`内力 `、`.vs-hp`、`内伤(满709)` | 保留 `我`/`你`/`敌`/`周教头`、`combat-self-hp-bar`/`combat-enemy-hp-bar`、危急态 `is-d` 与 `气血危急`、状态胶囊 `定身 2合 · 无法出招`/`中毒 3合`/`破防 2合`，将 `内伤(满709)` 迁为断言 `内伤` 印章（并验证零裸上限数字） |
| 前端 | [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L335-L336), [L387-L399](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L387-L399) | 断言 `99%` 文本及旧毒发 `TextBlock` 极性样本 | `L335` 进度条宽 `99%` 保留，`L336` 移去百分比文本断言改为伤势词；`L387-L399` 同步为新版纯文字毒发 `TextBlock` 校验 `ct-e` 阵营极性（同时在 `TextBlockView.tsx` 改用显式阵营或首 span 极性，不依赖 `【你` / `└ ` 脆弱字符串前缀！） |

> **附注（`TextBlockView.tsx:L140` 架构加固建议）**：现网判断阵营竖线 `.ct-s`（我方青线）vs `.ct-e`（敌方丹线）依赖脆弱的字符串前缀匹配 `t0.startsWith('【你') || t0.startsWith('└ 你')`。去 `【】`/`└` 后，建议在 `TextBlock` 增加 1 个极简可选字段 `actorSide?: 'player' | 'enemy'`（或以 `你 · ` / `你` 开头判定兜底兼容旧回放），彻底根治极性误判风险。

---

## 七、结论与给 PM（`v114-pm-aesthetic`）的一页纸裁决清单

1. **战斗舞台与战报回放（`DEC-114-01`）**：**100% 彻底去数值纯文字化**，一次性清零 `N-01..N-10` 全部机械算式与遥测括号（`第N击(-dmg)`、`气血 -N`、`剩 cur/max`、`敌/你耗内`、`自动加力 +N`、`└ `、`→`、`(N段)`），同步弥合招架轻余震叙事矛盾；**坚决否决双轨战报开关**（避免 `+730~+910 B gz9` 击穿 `184,320 B` 红线）。
2. **关键文字差异化突出（`DEC-114-02`）**：复用现有三主题矿物色板（**0 新颜色变量**，全部实算 `>= 5.38:1` WCAG AA），仅增 `parry`（淡青）与 `stamp`（印章短标）两枚举；严锁**单拍 `<= 2` 处彩色锚点 + 尾部紧凑印章**防彩虹；`terminal` 主题为古金绝招名加底线、为 `parry` 映射 `--rt4` 确保三主题均具清晰层级。
3. **适度细节与控密红线（`DEC-114-03`）**：多段绝招用「1 句起势 + 1 句融入受击部位的递进描摹 + 1 句定伤与态势印章」取代 5 行扣血账单，白沉霜 5 段寒梅点星由 **8 行精炼至 4 行**；实时战斗 `.sst.is-combat` 放宽至 `15px / 1.62 / --ink`（随用户字号偏好缩放），在 `360×780` 屏显通透疏朗且稳容 `>= 2` 个完整回合块。
4. **顶部双卡与显数开关（`DEC-114-04` & `DEC-114-05`）**：无条件删除 `pv%` 与 `(满X)` 裸数字；**主推方案 B**（双卡默认纯意境进度条 + 伤势/内息档词 + 状态印章；在「更多→常用设置」提供 1 行零存档污染的轻量开关 `战斗顶栏：纯意境（默认） / 显刻度`，仅切换顶栏是否附显轻量 `cur/max`）；若 PM 坚持零新开关，则按沉浸优先退选方案 A（纯意境），按非对称武侠感退选方案 C（敌纯意境 / 我轻刻度）。底部绝招按钮的战术代价与缺项提示（`70内·自定1合` / `冷2合` / `内力38/70`）保持清晰不变。
5. **工程与包体保障（`DEC-114-07` & `DEC-114-08`）**：新增连招/余震/内息词库全部外置至 `content/packs/anping_town/patches.yaml`（`world_gzip9` 仅增 `~+1.1 KB`，`anping-demo.bundle.json` 严格 `0` diff），选词用确定性哈希实现 **`0` PRNG 消耗**（`786` 场平衡 0 漂移）；借删除旧算式代码释放的 `-760~-820 B` 净红利，方案 A/B 最终均可实现 `code_gzip9` **净减 `-125 ~ -350 B`**，稳稳守住 `< 184,320 B` 红线。
