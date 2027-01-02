# v1.2.0 Wave 3 CR-3 终版 8 帧实拍视觉、三主题对比度与文学体验终审报告

- **审阅角色**：`v120-cr-ux`（独立用户体验、武侠文学防违和与 360px 防杂乱红队挑战官）
- **审阅对象**：`v1.2.0` 真 `dist-pwa` 三主题 `360×780 @ 2x` 全部 8 帧高清实拍 PNG（协调者核验目录 `v120-screenshots/v120-{1..8}-*.png`）+ [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css) + [v120-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/v120-acceptance-report.md) + 编译产物 [wuxia-world.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/wuxia-world.bundle.json)
- **核验方式**：全部 8 帧均以 `read_file(ImageOptions: { MediaResolution: "high" })` 逐帧像素级目检，并对照设计规约、样式 Token 与 50 档境界表做一手核实（严格只读源码/YAML/测试，零修改）
- **最终签字**：**`RELEASE-SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 一、总体裁决

经过三主题（宣纸 / 墨夜 / 古屏）全部 8 帧 `360×780 @ 2x` 实机高清像素逐帧核验，**`v1.2.0` 视觉层级、三主题对比度、360px 窄屏洁癖、战内外防刷屏克制感与武侠 Anti-OOC 文学体验全面达标**：

1. **一眼三分的信息层级成立**：全三主题均可在一瞥之间区分「NPC 台词（`.sn-q` 左签线 / `.ct-q` 浅笺无内竖线细框）」「招式白描（回合绿/红纵线正文）」与「系统历练（`.sn-st` 退暗小字）」，0 双竖线打架、0 卡片堆叠。
2. **三主题对比度与专色修正全部实景生效**：
   - **宣纸（Shots 1, 4, 6, 8）**：暖笺底 `--bg2` + 琥珀左签线 `--acc`（`.sn-q`）与 `1px solid --ln` 轻细框（`.ct-q`），主墨清晰、留白透气；
   - **墨夜（Shots 2, 5）**：`.sn-q` 主墨保持明亮可读（彻底脱离旧版 `12px/--ink3` 暗字污染），`.ct-q` 暗底细框界限清晰，人物抽屉 `lookAttitude` 以 `--ink2` 无缝行内微提亮，柔和不刺眼；
   - **古屏（Shots 3, 7）**：`.sn-q` 左签线已按规范切换为 **`--rt4`（`#8AC6D0` 淡青色）**，与暗绿/琥珀招式字及赤红 `痛下杀手` 按钮清晰区分零撞色；`.ct-q` 使用 `--bd` 细绿框包裹纯白描，完全贴合古屏 CRT 气质。
3. **360px 极简洁癖零破戒**：8 帧均 `0` 水平溢出、`0` 截断叠字、`0` Emoji、`0` 图形/进度条、`0` 新增主屏或抽屉按钮（Shot 1 底部与 Shot 5 抽屉 `[交谈][切磋][连磋][决斗]` 100% 沿用旧版零膨胀结构）。
4. **0 处 P0、0 处 P1**；针对协调者专门点名研判的 **Shot 4 顶卡「无与伦比」vs 周教头「返璞宗师」**，经核实源码与 50 档境界表后定性为 **非产品缺陷（仅作 P2 宣发截图构图建议）**，详见第三节。

---

## 二、全部 8 帧 `360×780 @ 2x` 高清逐帧像素核验表

| 帧号 | 实拍文件（`high` 像素目检） | 主题 | 视觉层级与 360px 排版 | 语义命中与 Anti-OOC 核查 | 裁决 |
| :-: | :--- | :-: | :--- | :--- | :-: |
| **Shot 1** | [v120-1-paper-yan-zidian-spar-replay.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-1-paper-yan-zidian-spar-replay.png) | 宣纸 | 战后三层自上而下清晰分离：`结算叙事 -> .sn-q（左签线暖笺底） -> .sn-st 历练与【出师印证】 -> [回放本战（18合）]`；底部 `严紫电·师 / 休整 / 指南 / 南·镇远演武场` 0 溢出、0 新增按钮 | 严紫电 `拱手收势：「哈哈痛快！压得住为师重刀，你已够格出师了！」` 雷霆豪迈、师尊身份与出师印证完全自洽，无机械味 | **PASS** |
| **Shot 2** | [v120-2-night-ageless-bandit-act1-act2.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-2-night-ageless-bandit-act1-act2.png) | 墨夜 | 顶卡 `你 返璞归真` vs `黑风悍匪 勉勉强强`；Act 1 `.sn-q`（金左签线+亮主墨）与回合内 Act 2 `.ct-q`（浅框无内竖线）对比度锐利，绝不与外侧红纵线粘连 | 88 岁驻颜（表龄 22）同屏完成 Act 1 轻敌（`横眉斜睨：「小崽子乳臭未干，也敢往老子刀口上撞！」`）-> 轻身避过 -> Act 2 惊变破功（`面色剧变：「踢到铁板了！前辈分明藏着绝世修为！」`），称谓自 `小崽子` 瞬切 `前辈`，爽感拉满 | **PASS** |
| **Shot 3** | [v120-3-terminal-act3-choice-and-act4.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-3-terminal-act3-choice-and-act4.png) | 古屏 | Act 3 `.sn-q` 的 `--rt4` 淡青左签线清晰挺立于 `[饶他一命] [痛下杀手]` 正上方，与绿/琥珀战报和赤红击杀键三层分明、0 撞色 | `黑风悍匪骇然失色：「小的有眼无珠撞了神仙，求前辈开恩！」` 惊变崩溃后自称由 `老子` 切为 `小的`，无嘴硬；配合报告中 Act 4 再战胆寒不失忆断言，四幕闭环成立 | **PASS** |
| **Shot 4** | [v120-4-paper-zhou-leap-top-cross-sect.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-4-paper-zhou-leap-top-cross-sect.png) | 宣纸 | 第 1 合与第 2 合两条 `.ct-q` 细框干净嵌于招式流中，无内竖线冲突，360px 换行利落 | 同屏命中两拍合法跃迁：`LEAP_REALM_TOP`（`周教头眉峰骤挑：「昔日在武馆扎桩喂招，今竟成返璞宗师，周某大慰！」`）+ 亮他派《寒梅剑法》「寒锋侵脉」命中 `LEAP_CROSS_SECT`（`周教头虎躯一震：「竟将名门绝学练至化境，周某今日大开眼界！」`）；顶卡「无与伦比」定性见第三节 | **PASS** |
| **Shot 5** | [v120-5-night-hanyu-gate-ambient-look.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-5-night-hanyu-gate-ambient-look.png) | 墨夜 | 进房 `room_header.quote`（`.sn-q`）仅 2 行 20 汉字，克制不挤屏；底部 `看山弟子` 抽屉行内以 `--ink2` 轻提亮接续 `lookAttitude`，0 新增按钮/盒、0 横向溢出 | 胜白沉霜后步入寒玉山门：闲言 `看山弟子：「风雪未歇，山门上下早已传开剑殿胜出之局。」` + 抽屉敬服尾缀 `听闻尊长惜败你手，连忙敛容欠身。` 同屏 100% 情绪自洽，彻底消除 Wave 2 R1 的抽屉冷漠分裂 | **PASS** |
| **Shot 6** | [v120-6-paper-zhenyuan-fame-epiphany.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-6-paper-zhenyuan-fame-epiphany.png) | 宣纸 | 战中 `.ct-q` 细框紧贴「连中四剑 · 透骨剧震 [自滞一合][内伤]」下方，间距紧凑、视觉层次一目了然 | 镇远堡门初遇 `堡外叛徒`，亮自铸神兵 `寒锋·青霜` 施展「寒梅点星」即刻触发 `fame_epiphany`：`堡外叛徒惊呼失声：「这一手功夫……莫非你是传闻中的林清风？！」`，0 语法冲突、0 前缀叠词 | **PASS** |
| **Shot 7** | [v120-7-terminal-snow-leopard-and-civilian.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-7-terminal-snow-leopard-and-civilian.png) | 古屏 | 古屏 `--bd` 细绿框清爽呈现敌方起手白描，与下方「守碑雪豹 · 朔风擒拿手」招式段落排版和谐、0 拥挤 | `守碑雪豹借崖风腾跃而起，凶猛扑向碑前！` 严格满足 `Red-01`：**0 说话人冒号、0 引号、0 第一人称、0 人话**，野性画面感十足 | **PASS** |
| **Shot 8** | [v120-8-paper-legacy-v116-awakening.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-8-paper-legacy-v116-awakening.png) | 宣纸 | 顶部 `悦来客栈 / 暂离`、标题 `斗笠游侠·黑衣神秘客`、置顶 `.sn-q`、正文白描与 3 枚原选项排布舒朗，整屏安静克制、0 噪声 | 真实 `v1.1.6` 老档（通归墟）导入后，`.sn-q` 立即苏醒揭面首句 `黑衣神秘客：「归墟古坛一剑破执，如今你我已无需再藏锋。」`，`replaceOpeningLine` 干净抹去过时 `初露锋芒` 句，仅留 `指节轻叩酒碗` 环境描写且原 3 项对话选项 100% 保留 | **PASS** |

---

## 三、专项独立研判：Shot 4 顶卡「无与伦比」vs 周教头「返璞宗师」定性

协调者在 `#1370` 专门要求独立研判 Shot 4 顶卡显示「无与伦比」而周教头台词含「返璞宗师」是否构成 P1 境界词精确度问题。经一手核查 [wuxia-world.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/wuxia-world.bundle.json) 50 档境界表、[social.ts](file:///D:/projects/wuxia-mud/packages/engine/src/social.ts#L138-L142) 与 [v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L162) 后，给出明确独立定性：**不构成 P0 或 P1 产品缺陷，定性为 `P2`（仅限外部宣发截图构图可读性建议，不阻断发版）**。依据如下：

1. **引擎机制 100% 符合设计且反证了“防换装装菜”生效**：
   - 查 50 档境界表：`无与伦比` 为 `r = 34`（`tier_group = 5`），而 `r = 47..49`（`47 深藏不露 / 48 深不可测 / 49 返璞归真`，`tier_group = 8`）在 Spec §2.2 L162 统一定义为「敛息返璞三境」，亦为 `LEAP_REALM_TOP` 的唯一触发阈值（`playerTrueRealm >= 47`）。
   - Shot 4 中玩家为在切磋中展示他派绝招（`LEAP_CROSS_SECT`）临时换装了未满级的《寒梅剑法》，导致战斗顶卡按**当前装配招式有效等级**（`derivePlayerStats().realmIndex`）显示为 `无与伦比`（`r = 34`）；但玩家已学武学真境界 `computePlayerTrueRealm`（取已学最高战力组与当前装配之大者）已达 `r >= 47` 返璞三境。周教头（`S2` 低眼界）按 Spec §2.4 延迟震惊规则在第一合交手避招后瞬间看破其真正底蕴，脱口赞叹「今竟成返璞宗师」——这**恰恰验证了 `v1.2.0` 核心防穿帮设计「换低级兵器/招式仍会被识破真境界」在实机中完全生效**。
2. **仅存极微的外部静态图观赏误解（P2 非阻断）**：
   - 实际游玩中玩家清楚自己是满级宗师临时换了把未满级外派剑切磋，不仅不违和反而很有“藏锋试剑却一招露底”的爽感；唯有对不了解前置装配的外部静态图读者而言，单看截图顶卡 `无与伦比` 与台词 `返璞宗师` 可能产生一秒疑惑。如日后对外发布宣传图，顺手将演示存档的《寒梅剑法》同步拉至满级使顶卡直显 `返璞归真` 即可，**不影响本次 `v1.2.0` 产品代码、语料或发版放行**。

---

## 四、最终签字

**`RELEASE-SIGN-OFF: PASS (P0=0, P1=0)`**

三主题 8 帧 `360×780 @ 2x` 真 `dist-pwa` 高清实拍在视觉对比度、窄屏信息密度、战内外节奏克制与武侠 Anti-OOC 文学品质上均达到发版标准，用户体验与视觉侧正式批准 `v1.2.0` 封单发布。
