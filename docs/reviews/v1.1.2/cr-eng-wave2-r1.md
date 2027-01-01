# `v1.1.2` Wave 2 独立前端工程、数据一致性与包体红线交叉 CR 报告（Round 1）

- **评审角色**：`v111-cr-eng`（独立工程架构 / 数值数据一致性 / 包体红线对抗审查员，严格只读未改动任何源码）
- **被审交付**：`v112-wave2-web-dev`（分支 `feat/v1.1.2-cross-sect-mastery-and-potential`，`/ws` 任务 `v112_wave2_mastery_ui_and_renders`，看板 `#1030`）
- **评审基准**：[v112-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/v112-design-spec.md)（Spec v1.1 `§5` & `§6`）、看板 `#1025` / `#1030` / `#1032`
- **Round 1 结论**：`REQUEST CHANGES (P0=0, P1=1, P2=0)`
- **Round 2 终签**：**`SIGN-OFF: PASS (P0=0, P1=0)`**（`V112-W2-ENG-P1-01` 彻底闭环、净减 `-10 B`，同意 `v1.1.2` Wave 2 封存）

---

## 一、总评与签字结论

本次独立复核逐行审计 Wave 2 白名单内全部 `4` 份前端文件（`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx`、`apps/mobile-web/src/store/gameStore.ts`、`apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx`、`apps/mobile-web/tests/v112-mastery-ui.test.tsx`），高清逐帧目检全部 `3` 帧 `360×780 @ 2x` 真机截图，并在 WSL（`Ubuntu-24.04`）独立实跑全仓 4 包单测与构建/包体门禁：

- **新机制接入、三页数值口径、单测真实性与包体红线全部达标**：
  - `code_gzip9 = 183,976 B`（`<= 184,050 B < 184,320 B`，较 Wave 1 仅 `+97 B`，距 180 KiB 红线尚余 `+344 B`）；
  - 全仓 `-r test` 实跑 **`55/55` 文件、`336/336` 用例 100% 全绿**；
  - 人物页（`内限+487 / 气血+182`）、武学页（`两仪归元功 可修内限6017 · 满血可达2066`、`镇岳吐纳功 5617(-400) · 1966(-100)`）与休整抽屉（`打坐修内 上限 3200→6017`）逐位数学对账 100% 吻合；
  - `anping-demo.bundle.json` SHA-256 严格零变动，4 份前端文件 `0 BOM / 0 CRLF / 0 Emoji / 0 any / 0 禁词`。
- **精确定位 `1` 项阻断转签的 P1 移动端排版缺陷（`V112-W2-ENG-P1-01`）**：实查确认 `v112-1-character-mastery-paper.png` 中 `臂力 51（基础20） ·` 与 `悟性 42（基础20） ·` 右侧孤立尾中点 **并非 Wave 1 引擎 `queries.ts` 瘦身导致**，而是 `PureTextOverlaySheet.tsx:L302-L304` 在 `flex-wrap: wrap` 容器 `.rw` 内将 `·` 设为独立 flex 子项所致，在 `v1.1.2` 多修角色四维同时带 `（基础20）` 时 100% 必然触发折行悬挂。该问题无需新增 CSS、净体积约 `~0 B` 即可彻底根治，须修复并重拍 `v112-1` 后转签 `PASS`。

---

## 二、问题清单（P0 / P1 / P2）

### P0（阻断级）：`0` 项

无。

### P1（必须闭环后转签 PASS）：`1` 项

#### `V112-W2-ENG-P1-01`：人物页四维行在 `.rw` 弹性换行中遗留孤立尾中点 `·`（非 Wave 1 引擎缺陷）

- **位置**：
  - [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L90-L92)（`fmtStat`）
  - [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L302-L304)（四维两两配对 `rw(...)`）
  - [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L145-L146), [L158](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L158), [L283](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L283), [L292](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L292)
- **排除 Wave 1 引擎根因**：一手核查 [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L1030-L1047)，`selectCharacterTextSheet` 仅输出原始数字 `innate` 与 `derived`（`51 / 52 / 42 / 53` 与基础 `20` 全部精确），Wave 1 与 Wave 2 均未破坏该数据结构。
- **精确布局几何根因**：
  1. `L303` 在 `.rw`（`display: flex; flex-wrap: wrap; gap: 4px 8px;`）中放入 `3` 个独立 flex 子项：`fmtStat(a)`、`sn('ds', '·')`、`fmtStat(b)`；
  2. 在 `360px` 视口下，`.osh`（左右各 `16px`）与 `.soft-card`（左右各 `12px`）扣减后卡片内可用净宽为 **`304px`**；
  3. 默认正文字号 `17px` 下，当 `d[k] !== inn[k]` 时单项 `臂力 51（基础20）`（`.nowrap`）实宽约 `155px`；子项 1 + `8px` gap + 子项 2 `·`（约 `7px`）仅占 `~170px <= 304px` 留于第 1 行，再拼 `8px` gap + 子项 3 `敏捷 52（基础20）`（`~155px`）总宽达 **`~333px > 304px`**，flexbox 必然将第 3 项折至下一行，使第 2 项 `·` 悬挂于行尾（实图 `v112-1` 呈现 `臂力 51（基础20） ·` / `敏捷 52（基础20）` / `悟性 42（基础20） ·` / `根骨 53（基础20）`）；
  4. `v1.1.2`「博采众长」让跨派玩家四维普遍同时高于基础值，因此该历史 flex 排版反模式在默认 `360×780` + `17px` 下对全部多修玩家成为 `100%` 必现视觉瑕疵。
- **零新增 CSS、~`0 B` 根治方案**（已核实 [CyclingTextControl.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CyclingTextControl.tsx#L163-L165) `sn(cls, ...ch)` 原生支持多子节点、`tokens.css:L146` `.ds` 为 `12px` 浅墨色）：
  1. [PureTextOverlaySheet.tsx:L303](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L303) 删除独立分隔符子项 `sn('ds', '·')`：
     ```tsx
     ...([['str', 'agi'], ['int', 'bon']] as const).map(([a, b]) =>
       rw(fmtStat(STAT_ZH[a]!, d[a], inn[a]), fmtStat(STAT_ZH[b]!, d[b], inn[b])),
     ),
     ```
     从根源杜绝任何字号（`15 / 17 / 19 / 21px`）折行时产生孤立中点；
  2. [PureTextOverlaySheet.tsx:L90-L92](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L90-L92) 弱化次级括号字号：
     ```tsx
     function fmtStat(label: string, dVal: number, iVal: number) {
       return sn('nowrap', `${label} ${dVal}`, dVal === iVal ? null : sn('ds', `（基础${iVal}）`));
     }
     ```
     单项宽由 `~155px` 缩至 **`~121px`**，两项同行 `~250px << 304px`（`17px` 默认与 `19px` 大字号均可稳稳 2×2 双列对齐，节省 2 行纵向空间；即便 `21px` 特大字号折行亦无孤立中点）；`textContent` 保持 `臂力 51（基础20）` 不变，对既有单测零破坏；
  3. 建议在 `v112-mastery-ui.test.tsx` 增补 1 条断言确认四维 `.rw` 容器不含独立 `·` 子节点，修后重构建验包体（仍须 `<= 184,050 B`）并重拍 `v112-1-character-mastery-paper.png` 复核。

### P2（非阻断观察）：`0` 项

无。

---

## 三、Wave 2 前端核心变更与三帧截图逐项核验

| 核验项 | 文件 / 证据 | 核验结论 | 状态 |
| :--- | :--- | :--- | :---: |
| **人物页底蕴块** | [PureTextOverlaySheet.tsx:L309-L311](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L309-L311)、`v112-1` | 复用 `.span-heal.ds`（`data-testid="char-mastery-lines"`），每行带显式 `key={i}`；实图展示 `武学底蕴（兼修10门）：根骨+9 · 敏捷+8 · 臂力+7 · 悟性+6` 与 `底蕴增幅：气血+182 · 内限+487 · 潜能+16%`，0 `+0`、0 溢出；单派及单门 `T1 lv 20/26` 全零加成时彻底隐藏。 | PASS |
| **人物页四维行排版** | [PureTextOverlaySheet.tsx:L90-L92,L302-L304](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L302-L304)、`v112-1` | 实图出现 `臂力 51（基础20） ·` / `悟性 42（基础20） ·` 孤立尾中点，已精准定性为 `.rw` 独立 `·` 子项折行悬挂。 | **FAIL (P1-01)** |
| **武学页 1 行底蕴摘要** | [PureTextOverlaySheet.tsx:L427](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L427)、`v112-2` | 复用 `.soft-card.ds`（`data-testid="skills-mastery-summary"`，带 `data-testid` 零干扰既有无 `data-testid` 门派卡片查询）；实图单框展示 `博采众长（兼修10门生效）：已汇入人物四维血内 · 潜能+16% · 同系追赶+35%`，清爽无重复。 | PASS |
| **内功预览 `computeFullFp` 第 5 参透传** | [PureTextOverlaySheet.tsx:L448](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L448)、`v112-2` / `v112-3` | 全量检索 `apps/mobile-web/src/**`，`computeFullFp` 仅有 `L448` 唯一前端调用点，已准确传入 `derived.mastery.extraFullFp`。实图数学核对：`两仪归元功 240级` `3600 + 1650 + 280 + 487 = 6017`、`满血可达` `100 + 1504 + 280 + 182 = 2066`；`镇岳吐纳功 200级` `5617(-400)` / `1966(-100)`；与休整抽屉 `打坐修内 上限 3200→6017` 三处 100% 一致。 | PASS |
| **休整 / 人物挂机摘要 `formatIdleRateSummary`** | [gameStore.ts:L270-L283](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L270-L283)、`v112-1` / `v112-3` | 改用非空数组 `.filter(Boolean).join(' · ')`，全前端两处调用点（`PureTextOverlaySheet.tsx:L298`、`ContextQuickTextRow.tsx:L843`）自动受益；装/未装内功及 `masteryPotPct === 0 / > 0` 全部组合均无孤立前导 `（· ` 或连续 `· ·`。 | PASS |
| **`v111` 2 处交接断言同步** | [v111-skill-tier-ui-and-combat-deck.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L178-L184), [L528-L595](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L528-L595) | `L181` 反映多修 `+72` 底蕴内限（`内限1972(-400)（已修2000）`，仍保留 `maxfp > projFullFp` 不倒挂断言）；`T-CBT-02b` 从独立 `baseState` 构建解除对 `T-CBT-02a` 战后状态耦合，4 连免合与 `>= 2` 回合断言 100% 保留，零削弱。 | PASS |
| **新增 `v112-mastery-ui.test.tsx`** | [v112-mastery-ui.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v112-mastery-ui.test.tsx#L1-L407) | 4 组完整端到端 + 单元测试：多修 2 行 & 单行（省 `+0`）+ 武学 1 行 + `computeFullFp` 实算对比、单派 4 核与单门 `T1 lv 20/26` 全零加成双页彻底隐藏、`formatIdleRateSummary` 4 组合 + 休整抽屉装/卸内功双态无孤立前导中点、`ui_guide` 6 卡片与「博采众长 / 百兵通招增悟性」真测；无水测、无跳过。 | PASS |

---

## 四、白名单、卫生与 WSL 全量门禁一手实跑记录（2027-01-01）

| 检查项 | 实跑结果 | 判定 |
| :--- | :--- | :---: |
| Wave 2 文件白名单（仅 `apps/mobile-web/{src,tests}/**` 4 文件） | `PureTextOverlaySheet.tsx`、`gameStore.ts`、`v111-skill-tier-ui-and-combat-deck.test.tsx`、`v112-mastery-ui.test.tsx`（`+23/-10` + 1 新测试） | PASS |
| 编码卫生与冻结校验 | 4 份前端文件 `BOM=False / CRLF=False / EMOJI=False / ANY=False`；`anping-demo.bundle.json` SHA-256 锁定 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` | PASS |
| `pnpm run check:pwa-artifacts -- --all` | **`code_gzip9 = 183,976 B`**（`<= 184,050 B < 184,320 B`，余量 `+344 B`；JS `179,692 B` + CSS `4,284 B`）；`world_gzip9 = 109,726 B`；`sw_sri = 6/6`；`zod_leaks = 0`；`CAP: sw_files = 0, total_files = 5` | PASS |
| `pnpm -r typecheck` & `lint` & `-r --if-present lint` | 全部 `EXIT = 0` | PASS |
| `check:cleanroom` & `check:zero-graphics` | `165` 文件 `0` 违规；`5` manifest + `96` 源码/内容文件 `0` 违规 | PASS |
| `pnpm -r test`（全仓 4 包） | **`55/55` 文件、`336/336` 用例全绿**（`content-schema` `6/32`、`engine` `25/182`、`cli-runner` `3/7`、`mobile-web` `21/115`） | PASS |
| `ws.py doctor` & `ws.py board --check` | `Doctor OK: 0 errors, 0 warnings.`；`BOARD.md is in sync.` | PASS |

---

## 五、R2 复审转签条件

完成以下闭环动作后即可极速复审转签 **`SIGN-OFF: PASS (P0=0, P1=0)`**：
1. 修复 **`V112-W2-ENG-P1-01`**：按第二节方案修正 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L90-L92)（`fmtStat` 将 `（基础${iVal}）` 放入 `sn('ds', ...)`）与 [L303](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L303)（删除 `.rw` 独立 `sn('ds', '·')` 子项），并在 `v112-mastery-ui.test.tsx` 补 1 条四维行无孤立 `·` 断言；
2. 重拍 `v112-1-character-mastery-paper.png` 实证 `360×780 @ 2x` 下四维 2×2 齐整无尾中点、0 溢出；
3. 重跑 `@wuxia/mobile-web test`、`build:pwa`、`build:cap` 与 `check:pwa-artifacts -- --all`，确认 **`code_gzip9 <= 184,050 B < 184,320 B`** 与 `sw_sri = 6/6`。

---

## 六、Round 2 增量复核与终签结论（2027-01-01，基于 `#1038`）

已对 `v112-wave2-web-dev` 在 `#1038` 的 R2 收口改动、重拍的 `v112-1-character-mastery-paper.png` 及 WSL 全量前端门禁执行一手独立核验：

1. **`V112-W2-ENG-P1-01`（彻底闭环）**：
   - [PureTextOverlaySheet.tsx:L91](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L91) 已修正为 `sn('nowrap', `${label} ${dVal}`, dVal === iVal ? null : sn('ds', `（基础${iVal}）`))`；
   - [PureTextOverlaySheet.tsx:L303](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L303) 已删除 `.rw` 独立分隔子项 `sn('ds', '·')`，任意字号（`15/17/19/21px`）彻底杜绝孤立尾中点；
   - [v112-mastery-ui.test.tsx:L130-L138](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v112-mastery-ui.test.tsx#L130-L138) 已补入断言验证 2 行 `.rw` 四维各恰含 2 子项、不含 `·` 且各自渲染 `.ds` 基础提示。
2. **重拍 `v112-1-character-mastery-paper.png` 高清目检 PASS**：四维在 `360×780 @ 2x` 下呈现齐整 2×2 双列（`臂力 51（基础20）  敏捷 52（基础20）` 与 `悟性 42（基础20）  根骨 53（基础20）`），主次分明、零孤立尾中点、零溢出，纵向省出 2 行空间。
3. **一手复跑门禁全绿**：
   - `pnpm run check:pwa-artifacts -- --all`：**`code_gzip9 = 183,966 B`**（`<= 184,050 B < 184,320 B`，较 R1 净减 **`-10 B`**，距 180 KiB 硬红线余 **`+354 B`**；JS `179,682 B` + CSS `4,284 B`）；`world_gzip9 = 109,726 B`；`sw_sri = 6/6`；`zod_leaks = 0`；`CAP: sw_files = 0, total_files = 5`；
   - `pnpm --filter @wuxia/mobile-web typecheck` / `lint` / `test`：**`21/21` 文件、`115/115` 用例全绿**（合流全仓 `55/55`、`336/336`）；
   - R2 改动文件 `BOM = False / CRLF = False / EMOJI = False`，`anping-demo.bundle.json` SHA-256 锁定无变动，`ws.py doctor` `0 errors, 0 warnings`，`BOARD.md is in sync`。

**最终签字：`SIGN-OFF: PASS (P0=0, P1=0)`**。同意 `v1.1.2` Wave 2 封存，静默待命承接 `v1.1.2` Wave 3 发布工程与 12 项门禁终审。
