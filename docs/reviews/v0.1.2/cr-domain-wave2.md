# `v0.1.2` Wave 2（`20261229_v012_web_ux_idle_help`）视觉、体验、周天壳层与江湖指南独立审查报告

- **审查角色**：`@cr-domain`（领域一致性、移动端纯文字 UX、视觉目检、周天壳层防套利与内容核验 · `Gemini Neon XHigh`）
- **审查对象**：`20261229_v012_web_ux_idle_help`（`apps/mobile-web/{src,tests}/**` 及 5 张 `360×780@2x` 真机截图）
- **参考基准**：[MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md)、`#358/#372/#378` 用户 3 项最终拍板与 Wave 2 交付标准
- **只读边界声明**：本轮对全仓业务源码、配置、`/ws` 与 Git 保持 100% 只读，动态对抗探针脚本隔离运行于会话 `scratch/` 目录。

---

## Round 1 审查结论

- **最终判定**：**`SIGN-OFF: PASS`**（**`P0=0, P1=0, P2=1 [非阻塞]`**）
- **分工边界说明**：本报告聚焦 5 张 `360×780@2x` 真机视觉目检、三主题 WCAG AA 对比度、6 屏减法与「江湖指南」文案一致性、持续周天墙钟壳层 `ZHOUTIAN-CR-01..04` 防套利与全链路交互体验；`apps/mobile-web/vite.config.ts` 的 React 19.3 死分支裁剪安全性与生产包体/SRI 硬核审计由 `@cr-engineering` 独立把关。

---

## 一、5 张 `360×780@2x` 真机截图高分辨率逐张目检

全部 5 张截图均通过 `read_file(MediaResolution=high)` 逐张人工目检，零图形（`0 SVG / 0 Canvas / 0 Img`）、零 Emoji、零横向溢出、零文字截断：

| 截图文件 | 画面核查要点与实观结论 | 状态 |
|---|---|---|
| [v012-1-create.png](file:///C:/Users/youhu/.gemini/antigravity/brain/1cc252e6-17ac-4906-935f-6f98ec704fc7/v012-1-create.png) | 顶部续游卡片清晰区分 `【自动卷宗】` 与 `卷宗其一（定格）`；四维标签更新为 `膂力 外攻·招架`，预设含 `颖悟`（实码 `{16,18,25,21}`）；主面移除极客 `命数` 钮；流派提示仅显纯武侠 `相契流派：赤莲教`（0 万兽/天师，保留原版八卦男/花间女传统门规与显示名）。 | **PASS** |
| [v012-2-explore-rest.png](file:///C:/Users/youhu/.gemini/antigravity/brain/1cc252e6-17ac-4906-935f-6f98ec704fc7/v012-2-explore-rest.png) | 探索顶栏只留 `安平镇西街` + `气血 100/100`（0 食水、0 死 `法`）；主舞台自然流式呈现 `周天运转（2时15分）：潜能 +74 · 经验 +96 · 银两 +45两（归元吐纳功 +19% · 不增年岁）`；`[休整]` 抽屉瘦身至 2 行（`一键调息` + `打坐冲关 · 免潜破境 · 上限 0→30`）+ 1 行浅注 `周天运转：约 +33 潜能/时（归元吐纳功 +19% · 不限时长 · 不增年岁）`，0 旧闭关栏与粒度钮。 | **PASS** |
| [v012-3-combat-fast.png](file:///C:/Users/youhu/.gemini/antigravity/brain/1cc252e6-17ac-4906-935f-6f98ec704fc7/v012-3-combat-fast.png) | 战报双色层次极清晰：攻敌为琥珀 `└ 疤面恶徒：气血 -31`，受击招架为朱红 `└ 【你】招架卸力，仍受余震：气血 -3`；底栏 `2×2` 对称排布，单绝招 `流云疾刺` 首行 1 键直出、单行无折行（未拼长禁用原因），切磋态干净隐藏 `[服药]`、保留 `调招` 与 `收手`。 | **PASS** |
| [v012-4-skills.png](file:///C:/Users/youhu/.gemini/antigravity/brain/1cc252e6-17ac-4906-935f-6f98ec704fc7/v012-4-skills.png) | 激发槽仅含 5 槽（0 `magic` 槽）；彻底移除重复「静修与闭关」（实码保留 `isInjured` 提示兼容既有单测）；《归元吐纳功》无死按钮改浅字 `须向师长请教`；《清风剑法》4 字主钮 `演武练功`（实码及单测已验证条件未齐自动切 `潜能研习`）。 | **PASS** |
| [v012-5-help-settings.png](file:///C:/Users/youhu/.gemini/antigravity/brain/1cc252e6-17ac-4906-935f-6f98ec704fc7/v012-5-help-settings.png) | 顶部 `← 更多  江湖指南  返回` 层级清晰；卡片排版舒朗，严格维持 4 底部页签 `江湖 / 武学 / 行囊 / 更多`（0 第 5 底栏、0 图形）；文案 5 段准确通俗且与实码 100% 一致（详 §二）。 | **PASS** |

---

## 二、周天壳层、6 屏减法、「江湖指南」与合规全量核验台账

| 审查维度 | 一手核验坐标与独立实跑证据 | 结论 |
|---|---|---|
| **1. `ZHOUTIAN-CR-01..04` 墙钟壳层全边界** | 逐行审计 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts)、[App.tsx#L30-L47](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L30-L47)、[storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts)，并独立编写运行 WSL `tsx` 对抗探针（`12/12 PASS, fails=0`）：<br/>· `E1` 旧 `v0.1.0/v0.1.1` `offlineSession` 读档一次性折算 `+58 pot` 并清 `null`，5 秒后重载零二次折算；<br/>· `E2` 对话中挂机 2 小时暂缓结算，自对话选项直入切磋并在退战瞬间完整补发 2 小时（`+58 pot`，零丢时）；<br/>· `E3` 建非零 `carry` 后跨 7 天载入 `slot_1` 或导入 `WXM1`，强制归零 `carry` 且发放 `0` 挂机（杜绝定格档刷 7 天）；<br/>· `E4` 挂机 1 小时后 `EQUIP_SKILL` 激发《归元吐纳功》，先按旧率结算 `+29 pot`（绝不回溯套利 `33`），并附实时提速反馈 `周天运转升至约 +33 潜能/时（+19%）`；<br/>· `E5` `localStorage` 抛 `SecurityError/QuotaExceededError` 时平滑降级内存态零崩溃，仍正常结息 `+29 pot`；<br/>· `E6` `pot === 0` 挂机 1 小时后直接调 `runInstantBatch(learn)`，前置静默结息立获 `29 pot` 并成功升至 `Lv 1`。 | **PASS** |
| **2. 不限时长与 5 段「江湖指南」逐字校对** | 逐字核对 [PureTextOverlaySheet.tsx#L106-L127](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L106-L127) `HELP_GUIDE_ITEMS` 全部 5 卡片：<br/>· 卡片一准确区分外伤（调息/吸气/吃肉包）与内伤（疗伤/金创药/客栈宿歇）及 5 项正交资粮；<br/>· 卡片二明确写出「不限时长 · 不增岁」「不设封顶时长且绝不催老年岁」「心法与读书识字提速（银两独立稳定）」「主动远快于挂机」；<br/>· 卡片三准确对照顶栏右端（[PureTextStatusHeader.tsx#L238-L245](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L238-L245) 触发休整抽屉）/「休整」一键调息、`0` 潜能「打坐冲关」与「演武练功」、通用潜能「请教」与应急「潜能凝气」「潜能研习」；<br/>· 卡片四准确区分切磋精确复原/随时收手与决斗生死道德/二次确认；<br/>· 卡片五准确覆盖 `【自动卷宗】`、三定格卷宗、`WXM1`/JSON 与「检查更新」。全 19 份源码文件自动化正则扫查 `封顶 8 / 8 小时 / 演武专练 / 切磋喂招 / 无损喂招 / 万兽山庄 / 天师道 / 饱食 / 饮水 / 闭关 / 外攻·负重 / 命数` 全部 **`0` 命中**。 | **PASS** |
| **3. 「版本与更新」卡片保留与全量 `vitest`** | 核实 [PureTextOverlaySheet.tsx#L1131-L1178](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L1131-L1178) `settings-version-card` 与 `更多` 页 `v{getAppVersion()}` 完好无退化；WSL 独立复跑 `pnpm --filter @wuxia/mobile-web test`：**`7/7` 测试文件、`43/43` 用例全绿**（含 `update-check.test.tsx 13/13`、`v012-ux-idle-help.test.tsx 7/7`、`cr-round1-regressions.test.tsx 7/7`）。 | **PASS** |
| **4. 三主题 WCAG AA 对比度与文件卫生** | 独立机算 [tokens.css#L1-L55](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L55) 全部 3 主题 × 3 背景 × 7 前景（`63/63` 组合）：`paper min=4.55`、`night min=4.95`、`terminal min=4.74`，**`63/63 >= 4.5:1`**；全 19 份 `apps/mobile-web/src/**` 文件实测 **`0 BOM / 0 CRLF / 0 Emoji`**。 | **PASS** |

---

## 三、非阻塞体验打磨建议（P2，不阻塞 `v0.1.2`）

- **`W2-D1-01` [P2 非阻塞] `武学` 页轻露当前「潜能」余额**：
  - 现状：[ContextQuickTextRow.tsx#L670](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L670)（NPC 请教抽屉）已展示 `请教武艺（潜能 X）`，而 [PureTextOverlaySheet.tsx#L622](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L622)（`武学` 页）标题行仅显 `所习武学（{allSkills.length}）`；当玩家带伤或未持兵而触发应急 `潜能研习`（`STUDY_POT_SKILL`）时，若顺手在标题行轻露 `所习武学（${allSkills.length} · 潜能 ${state.player.potential}）`（仅增约 18 字节），无需切回人物页即可掌握潜能余额。鉴于当前包体余量收窄，留待后续顺手改动或 M1 双预算解耦后补齐即可，不阻塞 `v0.1.2` 发布。

---

- **`@cr-domain` 终审签字**：**`SIGN-OFF: PASS`**（`P0=0, P1=0, P2=1 非阻塞`，待与 `@cr-engineering` 工程与打包安全审查汇合收口）。
