# `wuxia-mud` `v1.1.0` Wave 2 前端独立领域 / 视觉 / 实机截图交叉 CR 报告（Round 1）

- **审阅角色**：`cr-domain-v2`（独立领域 / 武侠原味 / 玩家体验 / 视觉与 5 态实机截图专家）
- **审阅对象**：`#874`（`ui-v1011-dev` 在 `apps/mobile-web/{src,tests}/**` 的全部 22 个改动文件，以及 `360×780 @ 2x` 实机截图 `v110-1..5`）
- **依据基线**：`docs/reviews/v1.0.11/v1011-requirements-spec.md`（支柱 2/3/4）、`#861`（武学页门派请教与 `[已装配]` 防劈字）、`#866`（16 项 Web 真 BUG，重点视觉/文案/对比度/360px/体验项）
- **审阅方式**：严格只读审阅源码、CSS、测试与 5 张高清实机截图（未修改业务代码、未运行 workspace `pnpm` 命令，尊重 Wave 2.5 并发编辑）
- **最终结论**：**`SIGN-OFF: REQUEST CHANGES`**（`P0 = 0`，`P1 = 2`，`P2 = 3`）

---

## 一、总评与静态卫生 / 术语 / 对比度实测

### 1.1 范围、卫生与武侠术语红线（全绿 PASS）
经 PowerShell 逐文件实扫 `apps/mobile-web/{src,tests}/**` 全部 22 个改动/新增文件：
- **改动白名单**：`git status --porcelain -- apps/mobile-web/` 仅 21 处修改 + 1 处新增测试（`v110-ui-stability-and-continuous-spar.test.tsx`），无越界改动，无截图入仓。
- **编码与图形红线**：`22/22` 文件全部 **UTF-8 无 BOM**、**LF (`\n`)**、`Emoji = 0`、`<svg>/<canvas>/<img> = 0`、TS `any = 0`。
- **武侠禁词红线**：全 `apps/mobile-web/src/**` 扫描 `心法|周天|内需|内力需|免耗潜能|免潜能|不可再转投|命中·先手|停手|切磋战后回满` 命中 **`0`** 条。
- **跨包语义类名保护**：`tokens.css` 完整保留 `.span-emphasis` / `.span-accent` / `.span-damage` / `.span-heal` / `.span-warning` / `.realm-tier-1..8`；公共 `data-testid`（含 `learn-skill-*`、`npc-action-START_COMBAT`、`equipped-skill-slots` 缺省条件等）全部向后兼容。
- **三主题 WCAG AA 对比度实算（`tokens.css:1-66`）**：
  - `paper`：`--ink4 #6D655C` 对 `--bg` 为 `5.13:1`、对 `--bg2` 为 `4.73:1`（`--ink3` 对 `--bg3` 为 `4.60:1`），全部达到 AA `>= 4.5:1`；
  - `night`：全前景 token 对 `--bg`/`--bg2` 为 `4.96:1 ~ 12.88:1`，全部达标；
  - `terminal`：`--ink3 #A8965E`（`6.41 / 5.93 / 5.02`）、`--ink4 #A1905A`（`5.93 / 5.49 / 4.64`）对三层底色均 `>= 4.64:1`（仅微瑕：`--ink2 #A79256` 亮度 `6.15` 略低于 `--ink3` `6.41`，无可读性障碍）。
- **包体说明**：按 `#867` 协调口径，本轮合并前 `code_gzip9 = 185,977 B`（`+1,657 B`）待 Wave 2.5 引擎瘦身合流后再统一压回 `< 184,320 B`，本轮不单独因合并前包体判负。

### 1.2 支柱 2 / 3 / 4、`#861` 与 `#866` 视觉/文案/体验项代码核验总览
- **支柱 2（`P2-01..P2-10`）**：NPC 学武固定单列 `.rs-ls > .rcr` + 提示下移 + 删 `.npc-sk` 与 `maxSteps`（`ContextQuickTextRow.tsx:573-618`）；删 `studyManualBatch` 直调 `STUDY_MANUAL`（`PureTextOverlaySheet.tsx:525-531`）；`.osh` 切页归零并清状态 + `.osh-hd`/`.ofb` 吸顶换行（`PureTextOverlaySheet.tsx:153-164,855-866`）；`#861` 门派武功三分支右侧直出 `请教` + 仅 `已追平` 前缀 `自练：` + 类别与 `[已装配]` 加 `nowrap`（`PureTextOverlaySheet.tsx:422-480`）；`TwoStepConfirmPrompt` 安全首排 0ms / 高危与二步确认 400ms（`TwoStepConfirmPrompt.tsx:141-154`）；休整抽屉不强收 + 接 `liveOverrides` + 4 档吸附与单钮隐藏（`ContextQuickTextRow.tsx:415,526-535,866`）；当铺 `全当` 左置 + `当1` 清确认（`ContextQuickTextRow.tsx:742-753`）；商店 `×5` 原位灰显（`ContextQuickTextRow.tsx:712-718`）；剑炉改名/改兵种清确认并判 `canAction`（`ContextQuickTextRow.tsx:651,657,677`）；禁用 `吸气`/`逃跑` 改 `aria-disabled` 零写盘提示（`ContextQuickTextRow.tsx:255,383`）；手机返回键 `more` 子页先退回 `more` 且覆盖登录页指南（`App.tsx:86-95`、`CharacterCreateView.tsx:71`）；未配门派招式轻提示卡无 `equipped-skill-slots` testId（`PureTextOverlaySheet.tsx:397`）——**代码逻辑均已落地**。
- **支柱 3（`P3-01..P3-11`）**：双卡首行彻底对称 `[我] 你 <我方境界>` vs `[敌] <敌名> <敌方境界>`（`PureTextStatusHeader.tsx:218-238`）；全端统一 `定身`（0 `停手`）；绝招 `自定N合` / `免合`（`ContextQuickTextRow.tsx:106-110`）；`bar()` 精确百分比（`679/680 -> 99%`、`5/0 -> 100%`）+ `hp <= 0 -> 已落败` + `<= 60%` 琥珀色对齐（`PureTextStatusHeader.tsx:148-171`）；非多拍 `frameSnapshot` 透传与 `pMeta.enemyRealm` 冻结（`gameStore.ts:1133-1141`）；`combat_help` 播放中读 `pFrame`（`ContextQuickTextRow.tsx:271`）；`命中·脱战`（`CharacterCreateView.tsx:31`）；`学识与被动`（`PureTextOverlaySheet.tsx:488`）；回放动态悬赏目标 `resolveCombatNpc`（`PureTextOverlaySheet.tsx:179`）；中毒左彩边按 `spans[0]?.kind === 'damage'` 区分（`TextBlockView.tsx:140`）——**代码逻辑均已落地**。
- **支柱 4（连续切磋 / 连磋）**：纯内存运行态 `ContinuousSparRun`（零存档 Schema 改动）、NPC 抽屉独立 `连磋` + 单行 `3场/5场/10场/20场`、紧凑顶栏 `连磋k/N·第M合`、3 态恒高 44px 底栏与 `停止连磋`、`COMBAT_ENDED` 且 `settleWallIdleOnState` 之前精准增额记账、9 类停机边界含首次胜师父 `flag_grad_cur` 立即停机并高亮 `【出师印证】`——**核心闭环扎实，体验直观，但存在 2 处轻量文案/展示 P2 瑕疵**。
- **`#866` 视觉/文案/体验项**：单坏槽登录页展示（`P1-1`）、连磋切后台保累计战报（`P1-2`）、360px 探索顶栏 `.ht-t { flex: 0 0 auto }` 与紧凑连磋顶栏（`P1-4`）、`TextBlockView` 长段不套 `nowrap`（`P1-5`）、休整加力 4 档吸附（`P1-6`）、`.ofb` 换行（`P2-1`）、`属性 80/80（满）`（`P2-2`）、当铺/剑炉清确认（`P2-3`）、`切磋战后复原` / 仅 `已追平` 加 `自练：` / 坏槽覆盖 `原：未知` / 删档成功绿字（`P2-4`）、三主题 AA 对比度 + 存档钮 `min-width: 44px` + `map-exit` `title` 提示（`P2-5`）——**均已落地**。

---

## 二、5 态真机实拍截图（`360×780 @ 2x`）逐帧高清目检

| 序号 | 截图文件 | 核验结论 | 逐帧观察细节 |
| --- | --- | --- | --- |
| 1 | `v110-1-npc-learn-fixed-and-spar-picker.png` | **PASS** | 周教头抽屉 4 动作钮（`交谈 / 切磋(不掉血) / 连磋 / 决斗`）单行排齐零换行；下方 `连磋` 档位（`3场 / 5场 / 10场 / 20场`）单行等宽零顶跳；`向师父学武` + `学满\|升1级` 固定两行表头 + 等高单列 `.rcr` 行清晰稳固，列表上方无动态横幅顶推。 |
| 2 | `v110-2-continuous-spar-active.png` | **PASS** | 顶栏 `连磋1/5·第1合` 与右侧 `快进 回放(1) 速度 慢 说明` 单行零裁切；`[我] 你 青出于蓝` 与 `[敌] 凌霜教习 青出于蓝` 首行彻底对称（无裸武功名）；底栏 `连磋 1/5 · 自动出招中` + 主钮 `停止连磋` 恒高 44px 醒目好点。 |
| 3 | `v110-3-combat-stun-injured-symmetry.png` | **FAIL（对应 P1-1）** | 上半部表现优秀：`定身 2合 · 无法出招`（零 `停手`）、`气血 210/320 53%` 配琥珀 `衣衫染血` 与 `内伤(满400)`、`敌 679/680 99%` 不误进 `100%`、`战斗说明` 内准确显示 `自定1合` / `免合`。**但最底部出现严重裁断**：`.qd-box`（战斗说明抽屉）把底部战斗指令区 `.cdk` 挤出 `780px` 视口，绝招行（`流云疾刺 / 霓裳轻身`）被水平腰斩，`攻击 / 吸气 / 逃跑`（含 spec 要求验真的 `aria-disabled` 禁用样式）全部掉出屏幕外不可见。 |
| 4 | `v110-4-continuous-spar-summary.png` | **PASS** | 舞台清晰展示 `连磋完成（周教头）：已完成 3/3 场 · 胜0 负3 · 经验+672 · 潜能+302`（加粗强调）及 `回放本战（4合）`，下方探索提示、人物、休整、指南、罗盘与底部 5 页签完全恢复无残留。 |
| 5 | `v110-5-skills-sticky-header-and-passive.png` | **FAIL（对应 P1-2 & P2-1）** | 吸顶头 `.osh-hd`（`武学` + `指南`/`返回` + 反馈 `学武【初雪十三式】升至 86 级（+1 级）。`）与底部组标题 `学识与被动` 正常；**但存在两项明显问题**：(1) 页面滚动越过了门派外功 `初雪十三式`，视口仅留本就有 `请教` 的内功 `寒玉心经`，**未同框验真 `#861` 门派外功 `自练：已追平【基本剑法】（80级）` + 右侧直出 `请教` + `[已装配]` 防劈字**；(2) 底部 `驻颜清心录 40级` 行被右侧 `需拜入【花间阁】；…` 挤压，导致左侧折出孤立前导中点 `· 进度 0/1681` 且右侧带悬空分号 `；…` 截断，触屏无法阅读后半句解锁条件。 |

---

## 三、分级问题清单（P0 / P1 / P2）

### P0（阻断发布）：0 项

### P1（必须修复并重拍截图后放行）：2 项

#### `[CR-DOM-W2-P1-01]` 战斗中展开「战斗说明」在 `360×780` 裁断底部指令区，且 `v110-3` 缺失完整绝招栏与禁用态 `吸气`/`逃跑` 画面验真
- **位置**：
  - `apps/mobile-web/src/styles/tokens.css:99`（`.ub, .sth, .qd-box, ... { flex: 0 0 auto; }`）
  - `apps/mobile-web/src/styles/tokens.css:157`（`.sst, .osh { flex: 1 1 auto; min-height: 0; }`）
  - `apps/mobile-web/src/styles/tokens.css:212`（`.qd-box { max-height: 410px; overflow-y: auto; }`）
  - 实拍证据：`v110-3-combat-stun-injured-symmetry.png` 底部像素级腰斩
- **根因与玩家影响**：
  - `.ash` 为 `height: 100dvh; overflow: hidden;` 纵向 Flex 容器；多状态药丸的战斗顶栏 `.sth.is-combat` 约 `332px`，`.qd-box` 设 `flex: 0 0 auto`（永不缩容）且撑满 `max-height: 410px`，叠加底部指令区 `.cdk` 约 `156px`，总高 `898px > 780px`（在 `360×640` / `375×667` 小屏上更严重）。由于 `.qd-box` 不让步，整个底部 `.cdk` 被推入 `overflow: hidden` 裁切区，玩家打开 `说明` 对照绝招时无法直接点底部指令，视觉上绝招按钮被从中间截成两半。
- **修复建议（附 Flexbox 防反压提醒）**：
  1. 将 `.qd-box` 移出 `tokens.css:99` 的 `flex: 0 0 auto`，改为 `flex: 0 1 auto; min-height: 0;`（保留 `max-height: 410px; overflow-y: auto;`）；
  2. **关键细节（防长战报反压抽屉）**：请同步把 `.sst`（或 `.sst.is-combat`）的 `flex: 1 1 auto` 调整为 **`flex: 1 1 0`**。原因：当 `.sst` 使用 `flex-basis: auto` 且战斗日志已滚满数屏（如 `scrollHeight = 1200px`）时，CSS Flexbox 会按 `flex-basis` 比例同时缩容 `.sst` 与 `.qd-box`，可能把 `.qd-box` 反向压扁到不足 `100px`；改 `.sst` 为 `flex: 1 1 0` 后，空间充裕时 `.sst` 依然自动填满余高（探索抽屉完全不变），空间紧张时 `.sst` 先归零而 `.qd-box` 独享 `780 - 332 - 156 = 292px` 可滚动空间，`.cdk` 100% 完整不被裁切。
  3. 修复后重拍 `v110-3-combat-stun-injured-symmetry.png`，确认顶栏 `定身 2合 · 无法出招` / `99%` / `内伤(满400)`、`战斗说明`、完整无裁切的绝招栏（`自定1合` / `免合`）以及 `aria-disabled` 样式的 `吸气` / `逃跑` 全部同屏清晰入镜。

#### `[CR-DOM-W2-P1-02]` `v110-5` 实机截图滚动越过门派外功卡片，未直观验真 `#861`（`P2-10`）核心场景
- **位置**：
  - 需求依据：`docs/reviews/v1.0.11/v1011-requirements-spec.md:75,228` 与 `#861`
  - 实拍证据：`v110-5-skills-sticky-header-and-passive.png`
- **问题说明**：
  - `v110-5` 的吸顶反馈为 `学武【初雪十三式】升至 86 级（+1 级）。`，但内容区向下滚动幅度过大，已把 `初雪十三式` 整张卡片滚出视口上方，画面中仅余本来就有 `请教` 的内功 `寒玉心经 55级`。
  - 这导致用户真实截图中反馈的两项核心体验（门派剑/拳/轻功达基本功上限时同卡显示 `自练：已追平【基本剑法】（80级）` + 右侧可点 `请教`；长武功名 `[已装配]` 整体折行不劈成 `[已装` / `配]`）缺乏 `360×780 @ 2x` 真机画面直接实证。
- **整改要求**：
  - 调整 `v110-5` 滚位或增拍一张（如 `v110-5a` 门派外功 `初雪十三式` + 吸顶反馈同框、`v110-5b` 底部 `学识与被动` + 修复后的 `驻颜清心录 40级`），确保两处均在真实 `360×780 @ 2x` 下直观验真。

---

### P2（体验与文案瑕疵，建议本轮一并收口）：3 项

#### `[CR-DOM-W2-P2-01]` 武学页「基本功 / 学识与被动」长阻断与长寻师文案在 360px 下挤压折出孤立中点 `· ` 且截断成悬空分号 `；…`
- **位置**：
  - `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:104-117,499-513`
  - 实拍证据：`v110-5-skills-sticky-header-and-passive.png` 最底部 `驻颜清心录 40级` 行
- **根因与影响范围**：
  - 卡片内宽仅 `304px`，右侧 `<span className="ds nowrap">` 一旦超过 ~7 字（约 `100~125px`），会强制压缩左侧 `.sh-inf`，使带 `.nowrap` 的 `· 进度 0/1681` 整段掉到第二行，行首出现突兀的前导中点 `· ` 且与右侧垂直错位；
  - 更严重的是，**该问题不只影响 `驻颜清心录`**（`需拜入【花间阁】；…` 被 `shortenSkillBlockReason:112` 硬切在第 9 字留下悬空分号 `；…`，触屏手机无 hover 永远读不到后半句解锁条件）；只要玩家离开师父所在房间，`fmtTeacherShort` 返回 9~11 字寻师提示（如 `找寒梅雪庭·凌霜教习`，宽 `~120px`），**全部 5 门基本功与读书识字行在 `360px` 下都会同步发生 `· 进度 X/Y` 折行错位**！
- **修复建议（~+8 B，100% 兼容 `v103:130` / `v104:106,115`）**：
  - 在 `PureTextOverlaySheet.tsx:500-513` 渲染 `basicSkills` / `knowledgeSkills` 时：若右侧状态为短文本（`请教` 按钮，或 `<= 7` 字短标签如 `已满级` / `缺潜能` / `需150两` / `需经验 685`），保持清爽单行右对齐；若为长阻断或长寻师提示（`> 7` 字或含截断），将**完整未截断文案**下置为左侧 `.sh-inf` 的第二行 `dm(fullReason)`，彻底消除 `· 进度` 孤立折行与触屏 `；…` 不可读问题。

#### `[CR-DOM-W2-P2-02]` 连磋战中因异常/后台停机时提示存在双括号、重复「切回手操」且漏报已完成场次的武功突破
- **位置**：`apps/mobile-web/src/store/gameStore.ts:491-492,531,547-551,601,611,613`
- **具体表现**：
  1. `gameStore.ts:549`：`sr.done > 0` 且带 `reason` 时（如第 2 场切后台），拼出相邻双括号 `连磋已停止（后台暂停）（已完成 1/5 场 · 胜0 负1 · 经验+220 · 潜能+99），本场已切回手操。`；
  2. `gameStore.ts:531` 接收 `runSingleAutoCombatStep` 的 `'免合保护，切回手操。'` / `'自动未推进，切回手操。'` / `'后台暂停自动战斗。'` 转发给 `stopSpar(reason)`，会拼出 `连磋已停止（免合保护，切回手操。），本场已切回手操。`（括号内带句号且两度重复「切回手操」）；
  3. `gameStore.ts:549` 调用 `fmtSparStats(sr)` 未传 `true`，若前几场触发过武功突破，战中停机提示会遗漏 `武功突破：...`。
- **修复建议（~0 B）**：
  - `stopSpar` 战中拼句前对 `reason` 去掉尾部 `，切回手操。` / `。`（如 `const r = reason?.replace(/(?:，切回手操)?。$/, '')`），并用冒号连接累计战果与突破：`连磋已停止${r ? `（${r}）` : ''}：${fmtSparStats(sr, true)}，本场已切回手操。`（`sr.done === 0` 时为 `${r ? `连磋已停止（${r}）` : '已停止连磋'}，本场已切回手操。`）。

#### `[CR-DOM-W2-P2-03]` 连磋底栏极罕见 200 合平局未显 `平Z`（与战报统计口径轻度差异）
- **位置**：`apps/mobile-web/src/ui/ContextQuickTextRow.tsx:208,227`
- **具体表现**：场间条 `连磋 ${sr.done}/${sr.target} · 胜${sr.wins} 负${sr.losses} · 准备下场…` 与战中托管条 `胜${sr.wins} 负${sr.losses}` 在极罕见触发 200 回合上限平局（`sr.draws > 0`）时未展示 `平${sr.draws}`（而最终战报 `gameStore.ts:492` 有展示）。如包体宽裕，建议补 `${sr.draws ? ` 平${sr.draws}` : ''}` 保持全链路口径一致。

---

## 四、复审放行条件（Round 2）

请待三方 CR 汇总后由 `ui-v1011-dev` 统一完成以下整改，我方将在 Round 2 对照源码与重拍截图复验签字：
1. 修复 `[CR-DOM-W2-P1-01]`（`tokens.css` `.qd-box` 柔和缩容 + `.sst` `flex: 1 1 0` 防反压），重拍 `v110-3` 确认绝招栏与禁用态 `吸气`/`逃跑` 完整无裁切；
2. 补足 `[CR-DOM-W2-P1-02]` 与修复 `[CR-DOM-W2-P2-01]`（`PureTextOverlaySheet.tsx` 基本功/学识长文案次行完整展示），重拍 `v110-5`（或 `5a/5b`）直观验真 `#861` 门派外功 `自练：已追平...` + `请教` + `[已装配]` 防劈字，以及无折行无截断的 `驻颜清心录 40级`；
3. 顺手收口 `[CR-DOM-W2-P2-02]`（与可选 `[CR-DOM-W2-P2-03]`）连磋提示文案。
