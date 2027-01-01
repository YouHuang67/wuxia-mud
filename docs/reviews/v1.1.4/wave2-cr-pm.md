# `wuxia-mud` `v1.1.4` Wave 2 独立总控需求对齐与真机实拍审美观感审查报告

- **审查对象**：`v1.1.4` Wave 2 前端排版与战外 UI 协调交付（分支 `feat/v1.1.4-pure-prose-and-aesthetic-harmony`，基线 `main @ f9af137` `v1.1.3`，Wave 1 已封存，交接帖 `#1125`）
- **对标基准**：
  - 用户实拍痛点原图（`v1.1.2` 白沉霜战报）：[media_1798809927713_58e73140.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798809927713_58e73140.jpg)
  - 冻结设计规范：[v114-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md)（Spec v1.1，R2 双签 PASS `#1089` / `#1090`）
  - 总控台账：[v114-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md)（`LAW-114-01..06` & `DEC-114-01..09`）
- **独立审查员**：`v114-pm-aesthetic`（严格只读全部产品源码、YAML、测试与 `workspace/`，仅独占写入本审查报告）
- **合规声明**：纯文本 Markdown（UTF-8 无 BOM / LF / `0` Emoji / `0` 洁净室禁词 / `0` 历史停用术语 / 100% 有效文件链接）

---

## 一、签字裁决

**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0, P2=3)`**

- **总控判定**：
  1. **真机高分辨率实拍全通过**：逐像素复核 7 张 `360x780 @ 2x` 真机视口实拍图（覆盖宣纸实时战局、宣纸白沉霜战报回放 1:1 复原、夜墨实时战局、古屏实时战局、战中说明体魄速览、武学页流派与招势、探索顶栏满态与内伤态、休整四档运劲与压缩自动增长），**彻底根治用户原拍图中的数值解说破坏意境、长串算式拥挤与回放字号偏大三大核心痛点**；战斗纯文字层次分明、古金/朱砂/淡青/松青与印章克制醒目、单拍严格 `<= 4` 行不显局促、三主题读感雅致统一且 `0` 水平溢出（`scrollWidth = 360`）。
  2. **源码与 Spec v1.1 逐项闭合**：逐行核验 `apps/mobile-web/src/**` 与 `v114-pure-prose-ui-and-harmony.test.tsx`，`MEMO-01` 死规则清理、`.tbk.i-ct` 双端 `15px / 1.62`、纯意境双卡 + `.vs-cap` 内伤封顶暗区、`combat_help` 一行精确体魄（含逐拍防剧透 `pFrame` 联动）、探索顶栏四阶平滑色与 `< 80%` 内息附注、武学 37 门 YAML `ss` 查表与单一招势刻度、人物/行囊/休整/NPC/终局协调及 `OPT-114` 瘦身文件中文零漂移全部 `100%` 达标。
  3. **包体与隔离纪律超额达标**：`code_gzip9 = 183,993 B` 较 `v1.1.3` 基线（`184,106 B`）实测净降 **`-113 B`**，距硬顶 `184,320 B` 保留 **`+327 B`** 充足安全余量；`packages/**`、`content/**`、`anping-demo.bundle.json`（SHA-256 零 diff）与 `package.json`（保持 `1.1.3`）未被 Wave 2 越界触碰。
  4. **证据分层**：仅记录 `3` 条非阻断 P2 观察备忘，不影响 Wave 2 封存及进入 Wave 3 发布准备。

---

## 二、7 张真机 `360x780 @ 2x` 实拍逐图审美与痛点对照核验

| 序号 | 实拍截图文件 | 对应主题与场景 | 逐像素视觉核验与对比用户原拍图结论 | 判定 |
| :---: | :--- | :--- | :--- | :---: |
| 1 | [v114-1-combat-stage-paper.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-1-combat-stage-paper.png) | 宣纸 · 实时战斗（对阵白沉霜） | 顶部双卡 `0` 裸血内分数、`0` 百分比、`0` 满血括注；我方非危急态仅右标 `衣衫染血`、左标简洁 `气血`（无双伤势词重复），气血条右端 `.vs-cap` 暗色内伤封顶区清晰可见，状态胶囊 `[定身 1合 · 无法出招]`（朱砂实底）+ `[内伤]`（古金描边）醒目克制；我方 5 段 `「寒梅点星」` 古金 `700` 加粗突出，`连中四剑 · 透骨剧震` + `[自滞一合]` 严格收束于 1 行；敌方 `「疏影横斜」` 落朱砂 `700` `重创难支——衣襟染红，气息渐乱。`；底部保留 `11px` 战术短标与 `加力·三分`。 | **PASS** |
| 2 | [v114-2-combat-replay-paper.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-2-combat-replay-paper.png) | 宣纸 · 战报回放（白沉霜 1:1 复原） | 与用户原拍 `v1.1.2` 白沉霜回放图直接 1:1 对比：旧版 8-9 行满屏 `第1击命中（-80）...`、`气血 -418`、`你剩 108/1464`、`敌耗内 350`、`自动加力 +1`、`└` 与孤立括号折行已 **100% 清零**；`.tbk.i-ct` 统一 `15px / 1.62` + `.osh .soft-card` `8px 10px` 生效，5 段绝招块正文严格 4 行、普通单招块正文严格 3 行，留白疏朗、重点一眼直达。 | **PASS** |
| 3 | [v114-3-combat-stage-night.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-3-combat-stage-night.png) | 夜墨 · 实时战斗 | 深墨底色下双卡与正文层次明晰：琥珀气血条右端 `.vs-cap`（`--bd`）与深灰轨道清晰分层，内力蓝条与 `内力 · 真气犹丰` 沉稳不刺眼，古金 `「寒梅点星」` / `连中四剑 · 透骨剧震` 与珊瑚红 `透骨剧痛` 对比度舒适耐看，零刺眼色块与溢界。 | **PASS** |
| 4 | [v114-4-combat-stage-terminal.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-4-combat-stage-terminal.png) | 古屏 · 实时战斗 | 专检古屏两项防混淆约束：① `.i-ct .span-accent` 精确呈现古金细虚底线（`1px dotted var(--acc)`），视觉突出 `「寒梅点星」` 与 `连中两剑 · 重创透劲`，且不与普通可点实线下划线混淆、未误伤战外按钮；② `[身法 二合]` / `[疾行 二合]` 精确采用 `--rt4` 淡青，与绿系链接及古金 `[自滞一合]`、珊瑚红 `透骨剧痛` 分色清朗不糊。 | **PASS** |
| 5 | [v114-5-combat-help-and-explore-top.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-5-combat-help-and-explore-top.png) | 宣纸 · 战中「说明」抽屉 | 闭环零开关方案 A 的战中查数出口：抽屉首行精确展示 `当前体魄：气血 660/960（全盛 1300） · 内力 2528/4000`（与图 1 的 `衣衫染血`、`.vs-cap` 暗区、`真气犹丰` 100% 数值一致）；`绝 寒锋侵脉（寒梅剑法）` 下复用共享轻刻度 `耗内42 · 调息3合 · 定身中`，一触即查、收起即归纯粹意境。 | **PASS** |
| 6 | [v114-6-skills-and-rest-harmony.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-6-skills-and-rest-harmony.png) | 宣纸 · 探索顶栏（内伤态）+ 武学页 | 探索顶栏于内伤态准确呈现朱砂 `创口淌血 [内伤]`，未误显 `气血充盈`；武学页彻底消灭五维数值清单，两门剑法清爽展示 `有效修为 295 · 迅捷凌厉（招势 112）` 与 `有效修为 255(-40) · 攻守兼备（招势 110）`，绿/红差值与流派特长一目了然，绝招轻刻度 `耗内42 · 调息3合` 干净雅致。 | **PASS** |
| 7 | [v114-7-explore-and-rest.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-7-explore-and-rest.png) | 宣纸 · 探索顶栏（满血态）+ 休整抽屉 | 探索顶栏满血无内伤且内力 `2800/4000 = 70% < 80%` 时，精确呈现松青 `气血充盈` + 次墨 `· 真气犹丰`；休整抽屉顶行精确保留 `气血 1300/1300 · 内力 2800/4000 · 潜能 2.4万`，运劲区统一为 `加力 · 三分力（每招耗内 45）` + `[ 收力 | 三分力 | 七分力 | 全力 ]` 与 `分四档运劲增伤；非「收力」时余内亦灌入劲力`，底行压缩为 `自动增长：实战经验 +9.3万/时 · 潜能 +11.4万/时（寒玉心经 +99% · 博采+7% · 离线不限时）`。 | **PASS** |

---

## 三、Spec v1.1 前端源码与瘦身零漂移一手核验矩阵

| 核验模块 | 实仓一手锚点（`apps/mobile-web/src/**`） | Spec v1.1 / `LAW` / `MEMO` 对齐核验结果 | 判定 |
| :--- | :--- | :--- | :---: |
| **三主题 CSS 与 `MEMO-01` 清理** | [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L120-L192)、[L287-L326](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L287-L326) | `0` 新增颜色变量；彻底删除 `.vs-hp`、`.is-f .vs-hp`、`.ct-sub`、`.is-combat .ct-sub` 及 `MEMO-01` 点名的 `line-height: 1.48` 与 `.is-combat .span-emphasis`；`.tbk.i-ct` 统一 `15px / 1.62 / --ink`、`.osh .soft-card` `8px 10px`、`.span-accent`/`.span-damage` 升 `700` 字重；`.span-parry` 与 `.span-stamp` 三级完整落地（古屏 `--rt4` + `.i-ct .span-accent` 虚底线）；`.vs-cap` 采用 `var(--bd)` 替代 Spec 初拟的 `var(--ln)`，在三主题 `--bg3` 轨道上区分度显著更清晰且仍遵守 `0` 新色值（正向优化，予以认可）。 | **PASS** |
| **战斗阅读渲染组件** | [TextSpanButton.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextSpanButton.tsx#L31-L42)、[TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L112-L142) | `parry` 映射 `span-parry`，`stamp` 带空值保护 `` `span-stamp is-${(span.meta?.severity ?? 'info')[0]}` ``；`TextBlockView` 移除 `\n└ ` 与括号拆段，按 `beats` 渲染（`opening` 套 `.ct-hd`），左竖线优先读 `block.actorSide` 并保留旧前缀回退。 | **PASS** |
| **战斗双卡与探索顶栏** | [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L162-L264)、[L278-L320](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L278-L320)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L307-L323) | 战斗双卡 `0` 裸血内分数/`%`/`(满X)`，我方非危急左标仅 `气血` 防双伤势词，危急才切 `[气血危急]` + `气血 · 伤势词`，未修内时显 `尚未修内`，`.vs-cap` 按 `Math.max(1, 100 - round(max*100/full))` 显示且 `<65%` 切 `重内伤`；探索顶栏严格实现四阶色（满态松青 + `fp*5 < maxfp*4` 轻附内息 / `>60%` 无内伤古金 / `40-60%` 或内伤朱砂 / `<40%` 反白红 `[危急]`）。 | **PASS** |
| **战中说明、休整与 NPC** | [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L196-L245)、[L296-L355](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L296-L355)、[L799-L847](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L799-L847) | `combat_help` 顶部 1 行 `combat-help-vitals` 联动 `pFrame` 防逐拍剧透，`加力` 同步 `增伤耗内，长按收力`，绝招共享 `formatActiveMoveMeta`；底部保留 `11px` 战术短标与四档加力；NPC 去除 `(不掉血)` 并同步润色提示；休整抽屉同步 `内伤未愈 · 全盛 X`、`fcn(livePot)`、四档运劲及精简 `formatIdleRateSummary`。 | **PASS** |
| **武学、人物、行囊与终局** | [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L168-L184)、[L247-L274](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L247-L274)、[L401-L464](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L401-L464)、[L648-L651](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L648-L651)、[L811](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L811) | 回放页 `.tbk.i-ct` 统一字号；人物页前置伤势/内息词、单源消费 `getFpPlusCycle` 输出 `运劲`、完整保留 `基础N` / `满血上限` / `装备加成：` / `出手`（零「力道」）及润色后 `正邪分界`；武学页删除 `MOD_KEYS`，查 `combat_prose?.ss?.[sid]` 且仅兵刃/拳脚附 `（招势 N）`（内功/轻功不印招势，`anping-demo` 缺 `combat_prose` 安全回退零 `undefined`）；行囊页按 `/（\+[^）]+）(?=。?$)/` 剥离重复括注保句号；终局实战经验改用 `fcn(charVm.exp)`。 | **PASS** |
| **瘦身文件文案零漂移与新增单测** | `git diff main -- apps/mobile-web/src/**`、[v114-pure-prose-ui-and-harmony.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v114-pure-prose-ui-and-harmony.test.tsx) | 逐条排查 `OPT-114` 前端瘦身触及的 `App.tsx` / `storage.ts` / `gameStore.ts` / `CharacterCreateView.tsx` / `PureTextScrollStage.tsx` / `VersionUpdateBar.tsx` / `TwoStepConfirmPrompt.tsx` / `voronoiTouch.ts` 全部中文 diff：除 Spec v1.1 明确指定的压缩项外，面向玩家文案 `100%` 保持原貌零漂移；新增 426 行专项测试覆盖三主题 CSS、`parry`/`stamp`/`actorSide`、双卡 `.vs-cap`、探索四阶色、`combat_help`、37 门 `ss`、11 味丹药去重正则、终局 `fcn` 与 `anping-demo` 兜底。 | **PASS** |

---

## 四、非阻断 P2 观察备忘（3 项，均不阻塞 Wave 2 封存）

1. **`P2-01`（武学页绝招轻刻度外括注形式微差）**：[PureTextOverlaySheet.tsx#L457-L458](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L457-L458) 渲染为 `绝招·寒锋侵脉（耗内42 · 调息3合）`（实拍 `v114-6`），与 Spec v1.1 §2.2 样稿的双空格无括注写法略有差异；但在 `360px` 实机上外括注反而使招名与刻度归属更紧致、折行不散，建议保留现行实现，在发版说明中与实机口径统一即可。
2. **`P2-02`（证据分层说明：4 类辅场景由源码与自动化单测覆盖，未单独进 7 图帧）**：7 张实拍重点验真了三主题核心战斗、白沉霜回放、`combat_help`、武学、休整与探索顶栏两态；`人物属性` 页、`行囊消耗品去重`、`战后突破古金高亮结算` 与 `招架卸力（--rt3/--rt4）` 均已通过源码逐行审查及 `v114-pure-prose-ui-and-harmony.test.tsx` / Wave 1 专项单测验证对齐（非真机像素帧）。如需在 Wave 3 发版汇报中向用户展示人物页与招架效果，可顺手增拍参考图，不阻塞 Wave 2 封存。
3. **`P2-03`（`360px` 窄屏 2 处次要信息自然折行与 CSS 分项微差记录）**：实拍 `v114-5` 战中说明首行含 `（全盛 1300）` 时 `2528/4000` 自然折至第 2 行、`v114-7` 休整 `加力 · 三分力（每招耗内 45）` 括注在 4 档分段钮旁自然折至第 2 行，两处均可读无截断无重叠；另 CSS 单项 `4,388 B` 略高于 §6.1 软估算 `4,370 B`（`+18 B`），但总包体 `code_gzip9 = 183,993 B` 远低于 `184,120 B` 目标（净降 `-113 B`），全盘包体健康优异。

---

## 五、总控结论与下一步建议

- Wave 2 视觉观感、纯文字意境、关键文字突出层次、战外数值协调与包体纪律全部达到 `v1.1.4` 冻结规范高标准，正式签发 **`WAVE2-SIGN-OFF: PASS (P0=0, P1=0, P2=3)`**。
- 待 `v114-cr-aesthetic` 与 `v114-cr-eng` 齐签 `PASS` 后，可由 `@coordinator` 推进 Wave 2 `/ws seal` 并进入 Wave 3 `v1.1.4` 发版与线上验收流程。
