# `wuxia-mud` `v1.1.2` Wave 2 前端 UI/UX 与 3 帧真机截图独立交叉审查报告（Round 1）

- **审查角色**：`v111-cr-domain`（独立领域 / 英雄坛原味 / UI 视觉与文案交叉审查员，严格只读全部源码与测试）
- **审查范围**：分支 `feat/v1.1.2-cross-sect-mastery-and-potential` Wave 2 交付（`#1030`：`apps/mobile-web/{src,tests}/**` 共 4 份文件）及 3 帧 `360×780 @ 2x` 真机截图（`v112-1..3`）
- **签字结论**：**`SIGN-OFF: REQUEST CHANGES (P0=0, P1=1, P2=0)`**

---

## 一、检出缺陷（1 项 P1 视觉排版缺陷，零增字节极简修法）

### `[V112-W2-DOMAIN-P1-01]`（P1，必修）：`v112-1` 人物属性页 `臂力` 与 `悟性` 行右侧出现孤立尾中点 `·`

- **精准根因定位**：[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L302-L304)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L90-L92) 与 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L292)（**明确排除 `queries.ts` 与 Wave 1 引擎责任**：四维计算值 `51 / 52 / 42 / 53` 与 `基础20` 均 100% 准确）。
- **几何机制复现**：
  - `L302-L304` 将每对属性写入 `.rw`（`display: flex; flex-wrap: wrap; gap: 4px 8px;`，`360px` 视口下 `.soft-card` 内净宽约 `304px`），并在两项之间显式插入独立 flex 子元素 `sn('ds', '·')`：
    ```tsx
    ...([['str', 'agi'], ['int', 'bon']] as const).map(([a, b]) =>
      rw(fmtStat(STAT_ZH[a]!, d[a], inn[a]), sn('ds', '·'), fmtStat(STAT_ZH[b]!, d[b], inn[b])),
    ),
    ```
  - 此前前期单派玩家较少同时出现四维均高于先天值；而 `v1.1.2`「博采众长」使跨派玩家普遍同时具备四维后天增益，导致 `fmtStat` 两侧均展开 `17px` 主字号的 `（基础20）`（两项 `nowrap` 宽 `~150px × 2` + `·` `~6px` + 双 `8px` 间距 `≈ 322px > 304px`）；
  - `flex-wrap: wrap` 遂在第 1 行保留 `臂力 51（基础20）` + `·`（`~164px`），把 `敏捷 52（基础20）` 独自折入第 2 行，直接在 `臂力` 与 `悟性` 右侧留下刺眼的**孤立尾中点 `·`**。
- **推荐最优修法（零新增 CSS、净字节约 `~0 B` 甚至微降、零破单测）**：
  1. 删除 `L303` 独立分隔符 `sn('ds', '·')`，从根本上杜绝在任何字号（`15/17/19/21px`）折行时产生孤立中点：
     ```tsx
     ...([['str', 'agi'], ['int', 'bon']] as const).map(([a, b]) =>
       rw(fmtStat(STAT_ZH[a]!, d[a], inn[a]), fmtStat(STAT_ZH[b]!, d[b], inn[b])),
     ),
     ```
  2. 同步优化 `L90-L92` `fmtStat`，将次级 `（基础${iVal}）` 用既有 `.ds`（`13px` 柔色辅字）弱化：
     ```tsx
     function fmtStat(label: string, dVal: number, iVal: number) {
       return sn('nowrap', `${label} ${dVal}`, dVal === iVal ? null : sn('ds', `（基础${iVal}）`));
     }
     ```
  - **实效收益**：① 主数值 `51/52/42/53` 与次级 `（基础20）` 主次分明；② 单项宽由 `~150px` 降至 `~124px`，双项同行 `~256px <= 304px`，在默认 `17px` 下四维重新整齐收为 2 行（省出 2 行纵高，整页人物属性更紧凑一屏可读）；③ 即便玩家切 `19/21px` 大字号自然折行也绝对零孤立中点；④ `textContent` 仍精确保持 `臂力 51（基础20）`，零破坏既有全部单测。修复后重拍 `v112-1-character-mastery-paper.png` 高清验真即可。

---

## 二、3 帧 `360×780 @ 2x` 真机截图逐帧目检与源码核验

| 核验对象 | 一手高清目检与源码核验明细 | 结果 |
| --- | --- | :---: |
| **`v112-1-character-mastery-paper.png`**（人物属性页） | `char-mastery-lines`（`PureTextOverlaySheet.tsx:L309-L311`）绿色 `.span-heal.ds` 清晰展示 `武学底蕴（兼修10门）：根骨+9 · 敏捷+8 · 臂力+7 · 悟性+6` 与 `底蕴增幅：气血+182 · 内限+487 · 潜能+16%`（0 `+0` 噪音、0 溢出）；`char-idle-rate-line` 展示 `两仪归元功 +129% · 博采+16%` 无孤立中点。唯一缺陷为 `角色属性` 区 `臂力`/`悟性` 右侧孤立尾中点 `·`（记为 `P1-01`） | **REQUEST CHANGES (`P1-01`)** |
| **`v112-2-skills-mastery-and-force-preview.png`**（武学页） | `skills-mastery-summary`（`L424`）紧接 `已学武功（21）` 下方极简 1 行展示 `博采众长（兼修10门生效）：已汇入人物四维血内 · 潜能+16% · 同系追赶+35%`，清爽不与人物页重复；`L448` `computeFullFp` 准确透传第 5 参 `derived.mastery.extraFullFp`，`两仪归元功` 显示 `可修内限6017 · 满血可达2066`，`镇岳吐纳功` 显示 `可修内限5617(-400) · 满血可达1966(-100)`，与休整打坐上限 `6017` 100% 同口径 | **PASS** |
| **`v112-3-rest-idle-mastery-tag.png`**（休整抽屉） | `打坐修内 上限 3200→6017 · 增血限` 与武学页 `6017` 精确一致；`formatIdleRateSummary`（[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L270-L282)）采用 `.filter(Boolean).join(' · ')`，实拍展示 `（两仪归元功 +129% · 博采+16% · 离线不限时 · 真时增岁，高境驻颜）`，单测并覆盖未装内功态确认零孤立前导 `（· ` | **PASS** |
| 单测、卫生与冻结基线 | [v112-mastery-ui.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v112-mastery-ui.test.tsx) 4 组用例完整真测多修 2 行、局部 1 行、单派 4 核与单门 `T1 lv 20/26` 全零双页隐藏、装/未装内功休整与 `ui_guide`；`v111` 2 处交接断言合理同步无削弱；全部 4 份前端文件 `W2_HYGIENE_ISSUES=0`（0 BOM / 0 CRLF / 0 Emoji / 0 禁词），`anping-demo.bundle.json` SHA-256 锁定无变动 | **PASS** |

---

## 三、签字结论

- **Round 1 阻断项统计**：`P0 = 0`，`P1 = 1`（`V112-W2-DOMAIN-P1-01`，`PureTextOverlaySheet.tsx:L90-L92, L302-L304` 消除孤立尾中点并重拍 `v112-1`），`P2 = 0`。
- **Round 1 签字**：**`SIGN-OFF: REQUEST CHANGES (P0=0, P1=1, P2=0)`**。

---

## 四、Wave 2 Round 2 增量复核与终签

- **复核范围**：`#1038` 收口交付（[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L90-L92)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L302-L304)、[v112-mastery-ui.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v112-mastery-ui.test.tsx#L129-L138) 及重拍的 `v112-1-character-mastery-paper.png`）。
- **逐项复验**：
  1. **`V112-W2-DOMAIN-P1-01` 已彻底闭环**：`PureTextOverlaySheet.tsx:L91` 已将次级 `（基础${iVal}）` 以 `.ds` 柔和区分，`L303` 删除 `.rw` 中间独立 `sn('ds', '·')`；`v112-mastery-ui.test.tsx:L130-L138` 已补齐双行 `.rw` 恰含 2 子项、无孤立 `·` 且含 `.ds` 基础标注的防回归断言。
  2. **重拍 `v112-1-character-mastery-paper.png` 高清目检 PASS**：`臂力 51（基础20）  敏捷 52（基础20）` 与 `悟性 42（基础20）  根骨 53（基础20）` 呈齐整 2×2 双列，主数字醒目、次级基础柔和、彻底消除孤立尾中点且省出 2 行纵高，下方 2 行绿色底蕴摘要一屏留白舒朗、零溢出。
  3. **卫生与冻结核验**：R2 改动 2 份文件均为 `BOM=False, CRLF=0, EMOJI=0`；`anping-demo.bundle.json` SHA-256 严格锁定 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`。
- **Round 2 终签结论**：**`SIGN-OFF: PASS (P0=0, P1=0)`**，同意 `v1.1.2` Wave 2 封存并推进 Wave 3 发布流程。
