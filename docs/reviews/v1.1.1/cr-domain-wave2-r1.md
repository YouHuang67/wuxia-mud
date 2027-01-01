# v1.1.1 Wave 2 前端 UI/UX 与领域原味独立交叉审查报告（Round 1）

- **审查角色**：`v111-cr-domain`（独立领域 / 英雄坛原味 / UI 视觉与文案交叉审查员，严格只读）
- **审查范围**：分支 `feat/v1.1.1-skills-ui-combat-ai` Wave 2 前端全量交付（`apps/mobile-web/src/**`、`apps/mobile-web/tests/**`）及 7 帧 `360×780 @ 2x` 真机自渲染截图
- **依据基准**：[v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md)（v1.1 冻结规格）与 `#937` 护栏备注
- **签字结论**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=2)`**

---

## 一、审查总评

Wave 2 前端交付完整、忠实地落地了 Spec v1.1 全部视觉层次、静态排序、装配同口径预览、方案 A 绝招说明、`[新]` 交互生命周期、2×2 战斗绝招底栏防截断与三主题 WCAG AA 规范，并在 7 帧 `360×780 @ 2x` 实机截图中展现出清晰克制的正统纯文本武侠质感：

1. **零 P0、零 P1 阻塞项**：三主题对比度、四档品阶双编码、单字槽位标、同口径内功/兵刃/轻功/被动预览、方案 A 绝招展示、`[新]` 点亮与全路径消除、3/4/6 招战斗底栏布局、`balanced`/`classic_free` 换招文案同步、`#937` 回稳展示护栏与文案卫生均一次达标。
2. **2 项非阻塞 P2 视觉微瑕**：均为 360px 窄屏下的纯文本换行观感打磨（`v111-3` 学识区上乘条目次行孤立前导中点 `· `、`v111-1/2` 修饰符 `架` / `+24` 与 `劲` / `+38` 词内断行），不影响信息准确性与交互可用性，已附低字节修复建议供合流评估。

---

## 二、核心检查项逐项核验

| 核验维度 | 核验依据（一手源码与截图） | 结果 |
| --- | --- | --- |
| 三主题 WCAG AA 色板与四档双编码 | [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L255-L324)、`v111-1/2/3/4`：`paper` `--acc` 调至 `#7F500F`（0 新增 CSS 变量，在 `--bg3` 上实测可读性清晰）；`.sk-t0..t3`、`.sk-c2/.sk-c3` 2px/3px 左线与 `[入门/上乘/绝学·单字槽]` 双编码完备；`slotCh1` 准确输出 `剑/刀/棍/鞭/拳/轻/内/架/学` | **PASS** |
| 全静态「从好到坏」排序与 NPC 抽屉 | [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L315-L319)、[viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L675-L716)、`v111-4`：周教头首行为 `学 入·清风剑法`，玄微真人依次展示 `学 绝·两仪归元功`、`学 上·踏云借风步`、`学 入·清霜短刀`、`学 · 基本内功/拳脚/剑法/刀法`；T1~T3 去双中点，T0 严守 `学 · 基本*` 与经典序，44px 单列齐整 | **PASS** |
| 装配效果同口径预览（内功/兵刃/轻功/顶卡/被动） | [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L120-L144)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L370-L465)、[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L240-L258)：`curCapFp`/`curReachableHp` 同口径求差杜绝倒挂；未持对应兵刃 `wMiss` 省 `(+Δ)` 且 `mods` 置于 `· 需持X` 前；轻功消费全量 `伤/命/劲/闪/架`（`流风回雪步` 实显 `闪+24 架+8`）并在跨 30 级附 `· 解锁速行`；顶卡武功名着色并附 `· 有效N`；基本功与学识被动公式（含 `赤莲侠义录` 按 `p.baseBon` 算满血、`嗜血劲` 按 `lv/500` 上限 30%）与引擎 100% 同源 | **PASS** |
| 方案 A 绝招预览 | [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L482-L505)、[v105-flat-specials-and-combat-help.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx#L309-L330)、`v111-1/2`：外层保留 `data-testid="skill-actives-line-${sid}"`，彻底移除重复的 `· 装配即上场`，直显 `绝招·<招名>（解锁/耗内/冷却/免合/自定）` + 原生 `active.desc` | **PASS** |
| 底栏 `武学 新` 与 `[新]` 全生命周期 | [AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx#L120-L152)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L280-L315)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L699-L737)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1283-L1463)、`v111-4`：底栏渲染无方括号 `武学 新` 零折行；`WallIdleMeta.newSkills` 经 `cleanNewSkills` 清洗去重防 Ghost Badge 并在全部重建点透传；响应式 `GameStoreState.newSkills` 严格按 `0 -> >=1` 点亮，进页不秒消、单门互动单消、`setActiveOverlay`/`openRep`/`openEndingSummary`/`openNpcFromDialogue`/`returnToCreateScreen`/`dispatchCmd` 全路径离页清标并落盘 | **PASS** |
| 战斗底栏 2×2（4 招/3 招/缴械 6 招） | [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L255-L295)、`v111-5/6a/6b`：`.cs-g > button` 采用紧凑双行（上行 `[绝] 招名`、下行 `.ds` 耗内与自定），5 汉字 `云水连环剑` + `65内·自定1合` 与新手 `流云疾刺` + `20内·自定1合` 均零省略号截断；3 招尾键拉齐居中；缴械 6 招锁高 `112px` 滚屏且第 3 行禁招自然露头 | **PASS** |
| 战中换招文案与 `#937` 回稳护栏 | [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L231-L242)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L282-L305)、[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L50-L92)：`换招` 帮助项与抽屉说明随 `balanced`/`classic_free` 同步切换；`PureTextStatusHeader` 消费引擎 `COMBAT_STATUS_META`，`回稳` 在战况说明映射为 `暂免定身`（无空冒号）且主对阵卡 `parseStatusTokens` 跳过 `回稳` 胶囊不跳闪 | **PASS** |
| 指南单真源、卫生与冻结包完整性 | [VersionUpdateBar.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/VersionUpdateBar.tsx)、[CharacterCreateView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L262)：`WuxiaGuideBody` 消费 `registry.bundle.ui_guide` 且 `anping-demo` 优雅降级；Wave 2 全部 17 份前端文件（16 改 + 1 增）扫描 0 BOM、0 CRLF、0 Emoji、0 `any`、0 历史禁用术语、0 洁净室黑名单词；`anping-demo.bundle.json` SHA-256 与冻结值完全一致 | **PASS** |

---

## 三、7 帧 `360×780 @ 2x` 真机截图逐帧目检记录

1. **`v111-1-skills-paper-tiers-new-preview.png`（宣纸武学页）**：
   - 上场配招顶卡 4 槽分别以绿/蓝/琥珀区分品阶并附 `· 有效95/85/125/90`，层次一眼分明。
   - `两仪玄剑 1级 [绝学·剑] [新]` 3px `#7F500F` 左线克制醒目；`装后：有效51(-44)` 诚实直观；方案 A 绝招元标与描述清爽无冗词。
   - 细微观测：`伤+32 命+20 劲+28 闪+6 架` 与 `+24` 在行尾跨行断开（记为 `P2-02`）。
2. **`v111-2-skills-night-tiers.png`（夜墨武学页）**：
   - 深底色下绝学暖金、上乘清蓝、入门苍绿对比柔和且清晰；`流风回雪步` 正确显示 `闪+24 架+8`；`归元吐纳功`、`两仪归元功` 与双招描述排版整齐。
   - 细微观测：`两仪归元功` 生效行尾 `劲` 与 `+38` 跨行断开（归入 `P2-02`）。
3. **`v111-3-skills-terminal-tiers.png`（古屏武学页）**：
   - 终端深色主题下 4 档色阶清晰；`基本功` 6 行与 `读书识字` 全部单行收束（含 `· 根骨+10` / `· 臂力+8` / `· 敏捷+8` / `· 悟性+6`）。
   - 针对总控重点问询的 `学识与被动` 视觉问题：`嗜血劲 60级 [上乘·学]` 与 `赤莲侠义录 90级 [上乘·学]` 因附带品阶槽位标，`· 进度 0/3721 · 吸血12%` 与 `· 进度 0/8281 · 满血+180` 整体折至次行，行首遗留孤立中点 `· `（记为 `P2-01`，详见第四节评估）。
4. **`v111-4-npc-learn-master-4tiers-and-new-tab.png`（宣纸玄微真人 4 档抽屉 + 底栏 `武学 新`）**：
   - `--acc #7F500F` 在 `--bg3` 浅灰暖底上清晰锐利，T3/T2/T1/T0 四档从上到下无双中点、无错位。
   - 底部 5 栏 `江湖 / 人物 / 武学 新 / 行囊 / 更多` 等分宽松，朱红 `新` 标紧贴 `武学` 右侧且零折行、零挤压。
5. **`v111-5-combat-4-specials-and-help-drawer.png`（4 招 2×2 满格 + 展开战斗说明）**：
   - `柔剑缠锋`、`云水连环剑`（5 汉字 + `65内·自定1合`）、`御风随势`、`化气卸锋` 2×2 规整零截断；展开 `战斗说明` 抽屉后仍完整保留底栏操作区，状态与绝招说明同源易读。
6. **`v111-6a-combat-3-specials-anping.png`（安平剑 3 招）**：
   - 首行 `流云疾刺 20内·自定1合` 与 `燕掠轻身 15内·免合` 均零截断；次行 `归元固气 18内·免合` 横跨两列水平居中，消除单键偏左空洞感。
7. **`v111-6b-combat-disarm-scroll.png`（缴械 6 招滚动兜底）**：
   - 绝招区锁高 `112px`，前两行展示 4 门可用招式，第三行 2 门受缴械禁用的剑法虚线置灰并自然露头提示可滚动，上方战报区保持充足可视空间。

---

## 四、发现清单与处理建议（P0=0, P1=0, P2=2）

### P2-01（非阻塞，值得微修）：`v111-3` 学识与被动上乘条目折行行首出现孤立中点 `· `

- **定位**：[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L591-L600)
- **现象与归因**：`basicSkills` 与 `knowledgeSkills` 共用单行排版，其中 `sk.tier === 0`（基本功与 `读书识字`）不含 `[上乘·学]` 标签，单行恰好容纳；但 `嗜血劲`、`赤莲侠义录`、`驻颜清心录`（`sk.tier > 0`）附带 `[上乘·学]` 后宽度超出一行，导致 `sn('ds nowrap', '· 进度 x/y')` 折入次行，在行首露出孤立中点 `· `。
- **领域/UX 评估**：**不阻塞发布**（数字与被动值均准确可读），但**值得以极小成本修掉**——因为 `sk.tier > 0` 条目在 360px 下本来就占 2 行，将其 `进度 x/y` 与 `fmtPassiveInline` 放入独立次行 `dv('ds', ...)`（去掉行首 `· `）既不增加任何垂直高度，又能让版面彻底干净，且 `基本功` 与 `读书识字` 仍维持单行紧凑。
- **建议改法与包体评估**：在 `L591-L600` 对 `sk.tier > 0` 分支改用次行 `dv('ds', \`进度 \${sk.progress}/\${sk.nextThreshold}\`, fmtPassiveInline(...))`，预估仅增 `~4~8 B gzip9`（在当前 `183,787 B` 距 Wave 2 `183,800 B` 目标线剩余 `13 B` 的裕量内，且远低于 `184,320 B` 硬上限）。

### P2-02（非阻塞，可选微修）：`v111-1/2` 装配预览修饰符在窄屏出现 `架 / +24`、`劲 / +38` 词内断行

- **定位**：[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L120-L121) 与 `L455/L461`
- **现象与归因**：`fmtMods` 拼接纯文本 `'伤+32 命+20 劲+28 闪+6 架+24'`，Chromium 按 UAX #14 规则允许在汉字与 ASCII `+` 间断行，导致 `v111-1` 的 `两仪玄剑`（`架` / `+24`）与 `v111-2` 的 `两仪归元功`（`劲` / `+38`）词内折断。
- **建议改法与包体评估**：若 R2 仍有余量，可将修饰符改为逐项渲染 `<span className="nowrap">`（保持 `textContent` 仍为精确 `'架+24'`，**严禁**插入 `\u2060` 以免破坏单测字符串匹配）；若为守住 `183,800 B` 软目标，亦可直接豁免留待后续版本。

---

## 五、签字结论

- **Round 1 阻断项统计**：`P0 = 0`，`P1 = 0`，`P2 = 2`（均属 360px 窄屏纯文本断行微瑕，无功能/数值/理解成本/合规风险）。
- **Round 1 签字**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=2)`**。

---

## 六、Wave 2 Round 2 增量复核与终签

- **复核范围**：`#987` 收口交付（[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L585-L602) 及重拍的 `v111-3-skills-terminal-tiers.png`）。
- **逐项复验**：
  1. **`P2-01` 已彻底闭环**：`PureTextOverlaySheet.tsx:L585-L601` 抽出 `prog`/`pas`，对 `sk.tier > 0` 学识条目以独立 `.ds` 次行 `dm(prog, pas)` 输出 `进度 x/y · 被动值`（去掉行首 `· `），`sk.tier === 0`（基本功与 `读书识字`）维持紧凑单行。高清目检重拍 `v111-3-skills-terminal-tiers.png` 确认：`嗜血劲 60级 [上乘·学]` 次行展示 `进度 0/3721 · 吸血12%`、`赤莲侠义录 90级 [上乘·学]` 次行展示 `进度 0/8281 · 满血+180`，彻底消除孤立前导中点且零增高；6 门基本功与 `读书识字` 全部保持单行齐整、零溢出。
  2. **`P2-02` 已由 PM 台账登记为非阻断豁免（`WAIVED`）**：不影响可读性、数值正确性与发布质量。
  3. **卫生与冻结核验**：R2 全部 4 份改动文件扫描 `R2_HYGIENE_ISSUES=0`（0 BOM、0 CRLF、0 Emoji、0 历史禁用术语、0 洁净室黑名单词）；`anping-demo.bundle.json` SHA-256 仍严格锁定 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`。
- **Round 2 终签结论**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=0 未结项 / 1 豁免)`**，同意 Wave 2 准出并进入 Wave 3 发布流程。
