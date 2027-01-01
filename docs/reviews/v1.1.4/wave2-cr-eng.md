# `wuxia-mud` `v1.1.4` Wave 2 独立前端工程、CSS、包体、单测与防回归代码级交叉审查报告

- **审查对象**：`v1.1.4` Wave 2 移动端纯文字前端实现（分支 `feat/v1.1.4-pure-prose-and-aesthetic-harmony`，`git diff main -- apps/mobile-web`，交接 `#1125`，未提交/未推送）
- **对照基准**：冻结规范 [v114-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md)（Spec v1.1）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/spec-cr-eng.md)（含 `MEMO-01` / `MEMO-02`）与 Wave 1 封存基线（`code_gzip9 = 184,079 B` / `v1.1.3` `B_113 = 184,106 B`）
- **独立审查员**：`v114-cr-eng`（严格只读产品源码/测试/YAML/`workspace/`，独占写入本报告）
- **合规自检**：纯文本 Markdown（UTF-8 无 BOM / LF / `0` Emoji / `0` 洁净室禁词）

## 终审签字裁决

**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0, P2=2)`**

- **审查结论**：已逐行审查 `git diff main -- apps/mobile-web` 全部 `31` 份修改文件 + `1` 份新增测试文件（`852` 增 / `847` 删），并在 WSL `Ubuntu-24.04` 独立复跑全部门禁（`4/4 typecheck`、`eslint .`、`@wuxia/mobile-web` `22/22` 文件 `120/120` 用例、`test:viewport` `VIEWPORT_SMOKE_OK`、`check-pwa-artifacts --all`、`check-cleanroom`、`check-zero-graphics`、`anping-demo` SHA-256 与 `/ws doctor`）。`#1090` `MEMO-01` 与 `MEMO-02` 全部精准闭合，前端状态与零裸数/战外协调实现无空指针、无逻辑回退、无断言弱化；真实产物体 **`code_gzip9 = 183,993 B < 184,320 B`**（较 `v1.1.3` `B_113` 净降 **`-113 B`**、较 Wave 1 再降 **`-86 B`**，距红线余量 **`+327 B`**），PWA 与 CAP 双端均已同步至最新世界包。批准 Wave 2 封存并进入 Wave 3 发布流程。

---

## 一、一手 WSL 门禁与产物体复核总表

| 核验维度 | 独立实跑命令 | 一手实测结果 | 判定 |
| :--- | :--- | :--- | :---: |
| **分支、提交态与 `/ws` 治理** | `git branch / rev-parse` + `ws.py doctor` | 分支 `feat/v1.1.4-pure-prose-and-aesthetic-harmony`，`HEAD === main === f9af137`（0 commit / 0 push）；Wave 1 已封存，Wave 2 `pending_review`；`/ws doctor`：`Doctor OK: 0 errors, 0 warnings.` | **PASS** |
| **产物体、包体红线与双端同步** | `node scripts/check-pwa-artifacts.mjs --all` | **`code_gzip9 = 183,993 B < 184,320 B`**（`index-B1JgTxn-.js = 179,605 B` + `index-DrUKl5aK.css = 4,388 B`，较 `B_113 = 184,106 B` **`-113 B`**，余 **`+327 B`**）；**`world_gzip9 = 112,056 B <= 262,144 B`**（`wuxia-world.733e4780c738.json`）；`sw_sri = 6/6 verified (0 mismatches)`；`zod_leaks = 0`；**`CAP = 5 files (sw_files=0, world_gzip9=112,056 B)`** 双端同步 | **PASS** |
| **`anping-demo` 冻结与编码卫生** | Node SHA-256 + 32 文件字节扫 + Cleanroom + Zero-Graphics | [anping-demo.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/anping-demo.bundle.json) SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`32/32` Wave 2 文件 `0` BOM / `0` CRLF / `0` Emoji；Cleanroom `169` 文件 `0` 违规；Zero-Graphics `5` 清单 + `96` 文件 `0` 违规 | **PASS** |
| **Typecheck 与 ESLint** | `wsl-pnpm.sh -r typecheck && run lint` | `4/4` 包 `tsc --noEmit` 全绿；`eslint .` `0` errors / `0` warnings | **PASS** |
| **前端全量单测** | `wsl-pnpm.sh --filter @wuxia/mobile-web test` | **`22/22` 测试文件，`120/120` 用例 100% PASS**（叠加 Wave 1 达全仓 `59/59` 文件 `372/372` 用例） | **PASS** |
| **移动端视口冒烟（Playwright）** | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360x780@2x`，`consoleErrors=0`，`pageExceptions=0`，`graphicCount=0`，`combatDeck21: { scrollWidth: 360, headerHeight: 207, selfWidth: 336, enemyWidth: 336, hpBarHeight: 10, stageIsCombat: true, stageFontPx: "21px", minHeight: 44, row1SingleLine: true, row2SingleLine: true }`） | **PASS** |

---

## 二、逐文件前端工程与防回归核验（明确结论）

### 2.1 CSS 层叠与三主题排版（[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css)）

- **`MEMO-01` 完整闭合**：已删除全部废弃/冲突规则（`.vs-hp`、`.is-f .vs-hp`、`.is-f .vs-r`、`.ct-sub`、`.is-combat .ct-sub`、`.is-combat .span-emphasis` 及 `L320` 的 `line-height: 1.48`）；`.tbk.i-ct` 合并共享 `font-size: max(14px, calc(var(--font-size-body, 17px) - 2px))` 并锁 `line-height: 1.62; color: var(--ink);`，同步覆盖实时舞台（`.sst.is-combat { padding: 10px 16px; }`）与回放页（`.osh .soft-card { padding: 8px 10px; }`）。
- **三主题 WCAG AA 与零新色值**：`.span-accent, .span-damage { font-weight: 700; }`；`.span-parry { color: var(--rt3); }`；`.span-stamp` 采用 `border: 1px solid` 继承 `currentColor`（`is-i` `--rt3`、`is-w` `--acc`、`is-d` 反白 `--df/--dt`、古屏 `[data-theme="terminal"] .span-parry, .span-stamp.is-i` 映 `--rt4`），兼顾语义与压缩效率（总 CSS 仅 `4,388 B`）；`[data-theme="terminal"] .i-ct .span-accent { border-bottom: 1px dotted var(--acc); }` 限定 `.i-ct` 不误伤战外；`.vs-bar { position: relative }` + `.vs-cap` 实现纯 CSS 内伤暗区。

### 2.2 战斗核心组件与顶栏状态（`TextSpanButton` / `TextBlockView` / `PureTextStatusHeader`）

- **[TextSpanButton.tsx#L32-L41](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextSpanButton.tsx#L32-L41)**：`parry` 映射 `span-parry`，`stamp` 使用空值安全表达式 `` `span-stamp is-${(span.meta?.severity ?? 'info')[0]}` ``，经 [v114-pure-prose-ui-and-harmony.test.tsx#L78-L98](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v114-pure-prose-ui-and-harmony.test.tsx#L78-L98) 覆测 `info/warn/danger/undefined` 4 态。
- **[TextBlockView.tsx#L112-L141](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L112-L141)**：彻底清除 `\n└ ` 与 `.nowrap` 括号拆分；按 `block.beats`（受 `visibleBeatCount` 控制防剧透）渲染，`opening` 拍套 `.ct-hd`；左竖线优先消费 `block.actorSide === 'player' ? 'ct-s' : block.actorSide === 'enemy' ? 'ct-e'` 并保留旧前缀回退兼容缓存回放。
- **[PureTextStatusHeader.tsx#L21-L41, L179-L315](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L21-L41)**：
  - 导出共享 `getFpPlusCycle`（对照 [formulas.ts#L23-L25](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L23-L25) `computeMaxFpPlus` 数学完全一致）与 `formatActiveMoveMeta`，供人物页、休整抽屉、武学页与 `combat_help` 单源复用；
  - 战斗双卡 `100%` 纯意境：零裸血内分数、零 `pv%`、零 `(满X)`；我方非危急左标仅写 `气血` 防双伤势词重复，危急态右上 `[气血危急]`、左标 `气血 · 伤势词`；内力左标消费 `getInnerQiLabel`（`maxfp <= 0` 守卫 `尚未修内`）；`capW = !fp && full > 0 && max < full ? Math.max(1, 100 - Math.round((max * 100) / full)) : 0` 渲染 `.vs-cap`，且 `maxHp < fullHp` 在敌我双侧均产出 `内伤` / `重内伤`（`<65%`）胶囊且不冲突 `data-testid="combat-enemy-status-badges"`；
  - 探索顶栏完整实现 4 阶色过渡（满血无内伤松青 `气血充盈` + `p.maxfp > 0 && p.fp * 5 < p.maxfp * 4` 附内息词；`>60%` 无内伤古金；`40~60%` 或内伤朱砂 + `[内伤]`；`<40%` 反白红 `[危急]` + `[内伤]`）。

### 2.3 战外界面协调与全量前端 `OPT-114` 等价去重审计

- **[ContextQuickTextRow.tsx#L196-L236, L758-L845](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L196-L236)**：`combat_help` 顶部新增 `data-testid="combat-help-vitals"` 精确体魄速览（且与 `isPlayingBeats ? s.pFrame : null` 同步防剧透！）、`加力` 说明更新为 `增伤耗内，长按收力`、绝招说明复用 `formatActiveMoveMeta`；底部甲板保留 `70内·自定1合` / `内力0/20` / `冷2合` 战术短标；NPC 按钮清去 `(不掉血)` 与刷新 `npc-spar-growth-hint`；休整抽屉统一 `（内伤未愈 · 全盛 X）`、`fcn(livePot)` 与四档 `加力 · ${restFpCycle.currentLabel}（每招耗内 N）`。
- **[PureTextOverlaySheet.tsx#L228-L270, L393-L465, L650, L811](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L228-L270)**：人物页前置伤势/内息词、单源复用 `getFpPlusCycle` 运劲档名、保留 `（基础N）` / `满血上限` / `装备加成：` 并附 `· 出手${charVm.hitWeightLabel}`（0 `力道` 字样）；武学页删去 `MOD_KEYS`/`fmtMods`，查表 `registry.bundle.combat_prose?.ss?.[sid]` + 兵刃/拳脚单一 `（招势 sum）`（`anping-demo` 缺 `ss` 时安全回退 `· 招势 sum` 零 `undefined`）；行囊消耗品按 `/（\+[^）]+）(?=。?$)/` 剥离尾部重复括注并保句号；终局卷轴 `实战经验` 用 `fcn`。
- **[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts) 与其余 10 份前端源码等价瘦身逐行审计**：逐行核验 [App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx)、[storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts)、[updateCheck.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/updateCheck.ts)、[AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx)、[CharacterCreateView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx)、[CyclingTextControl.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CyclingTextControl.tsx)、[PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx)、[TwoStepConfirmPrompt.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TwoStepConfirmPrompt.tsx)、[VersionUpdateBar.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/VersionUpdateBar.tsx) 与 [voronoiTouch.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/voronoiTouch.ts)：`saveToManualSlot`/`deleteSlot` 收束为 `runSlotWrite` 原子写链、`restoreExternalPayload` 保留 `withSlotOp` 锁、`PureTextScrollStage` `t[6]` 更新顺序等价、Voronoi 最近邻命中与滚动回看逻辑零偏移、`getExternalInjuryShort`/`getInnerQiLabel`/`formatIdleRateSummary`/`fmtSparStats`（`fcn` 压缩）全部无空引用与状态脱节。

### 2.4 单测迁移与新增套件核验（`13` 份迁移 + `1` 份新增 + `viewport-smoke.mjs`）

- 逐行核验 `diff_w2_tests.patch` 全部 `13` 份迁移测试（`controls-and-combat`、`cr-round1-regressions`、`storage-and-shell`、`v011-clarity-and-rest`、`v101`、`v103`、`v104`、`v105`、`v106`、`v108`、`v110`、`v111`、`v112`）与 `viewport-smoke.mjs`：
  - **`MEMO-02` 精准闭环**：[v011-clarity-and-rest.test.tsx#L44-L65](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L44-L65) 对 `lateGame` 内伤态断言 `.hp-num.span-damage`、`not.toContain('气血充盈')`、`toContain('[内伤]')` 及休整抽屉精确 `气血 14200/14200` + `全盛 14400`；
  - **防剧透与核心断言零弱化**：`controls-and-combat` 与 `cr-round1-regressions` 改按 `combat-enemy-hp-bar.style.width` 精确核验 Beat 1/2 不跌、Beat 3 才跌（及终结态 `0%` + `已落败`）；`v103:L405`（`not.toContain('先天')`）、`v104:L252`（`越级破防感悟更深`）、`v108:L43`（`÷20`）、`v102` 全文件零改动保持全绿。
- 新增 [v114-pure-prose-ui-and-harmony.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v114-pure-prose-ui-and-harmony.test.tsx)（5 组 426 行）完整覆盖 `MEMO-01` CSS 静态守卫、`parry`/`stamp`/`actorSide`、双卡 `.vs-cap` + `combat_help` + 回放 `.tbk.i-ct`、探索顶栏 4 阶色与 `<80%` 内息、37 门 `ss`/11 项消耗品正则/终局 `fcn`/`anping-demo` 兜底。

---

## 三、非阻断 P2 工程备忘（2 项，无需打回 Wave 2）

1. **`W2-ENG-P2-01`（`.vs-cap` 极端负值边界与 `--bd` 选色记录）**：[PureTextStatusHeader.tsx#L182](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L182) 中 `capW = Math.max(1, 100 - Math.round((max * 100) / full))` 在正常 `[0, full-1]` 区间恒为 `1..100%`；若极端畸形输入导致 `max < 0` 会产生 `>100%`（已被 `.vs-bar { overflow: hidden }` 视觉裁切无越界）；另记 [tokens.css#L131](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L131) `.vs-cap` 采用 `var(--bd)` 替代 Spec 初稿 `var(--ln)`，0 新色值且在三主题 `--bg3` 轨道上辨识度明显优于 `--ln`，属正向工程优化。
2. **`W2-ENG-P2-02`（`stripOuterBrackets` 单行假设与前端内部等价瘦身留痕）**：[TwoStepConfirmPrompt.tsx#L68](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TwoStepConfirmPrompt.tsx#L68) 正则 `/^(\[.*\]|［.*］|【.*】)$/` 未带 `/s` 标志，对全仓单行房间名与按钮标签完全等价（不含换行符）；Wave 2 将前端等价瘦身覆盖至 `apps/mobile-web/src/**` 全部 17 文件（收紧若干仅应用内消费的导出，将 `code_gzip9` 压至 `183,993 B`），全量 `typecheck` / `22/22` 前端单测 / `VIEWPORT_SMOKE_OK` 均已验证零回归。
