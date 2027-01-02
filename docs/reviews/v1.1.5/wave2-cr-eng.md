# `wuxia-mud` `v1.1.5` Wave 2 独立工程交叉审查报告（Engineering, CSS, Bundle & Gate CR）

- **审查角色**：`v115-cr-eng`（独立工程、CSS、包体与门禁交叉审查员；严格只读仓库，零产品源码 / YAML / 测试 / `workspace/` 改动）
- **审查对象**：分支 `feat/v1.1.5-puretext-status-and-bar-removal`（基线 `main @ 8f2ad2d`，未 commit/push）Wave 2 全量改动（`#1166`）与 `/ws` 任务 [20270102_v115_wave2_bar_removal_and_puretext_ui.json](file:///D:/projects/wuxia-mud/workspace/tasks/active/20270102_v115_wave2_bar_removal_and_puretext_ui.json)
- **对照规范**：[v115-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md)（Spec v1.1）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/spec-cr-eng.md)

---

## 一、审查签字结论

**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0)`**

Wave 2 全部 4 份前端源码、8 份迁移测试与新增 `v115-bar-free-puretext-ui.test.tsx` 均严格对齐 Spec v1.1，彻底清零进度条与伪条、严守零 JS 新增中文兜底串、精准闭环全部 R1 Spec CR 护栏（`.vs-n` / `.vs-m > :not(.vs-fp)` / 古屏精确选择器 / `key={hp}`+`data-fade` / 防闪词 / 探索与人物口径统一），一手独立复跑全仓 4 包 61 文件 381 用例、视口冒烟与包体门禁 100% 全绿（**`code_gzip9 = 184,091 B <= 184,120 B < 184,320 B`**），准予封存 Wave 2 并切入 Wave 3 发布。

---

## 二、逐维度一手源码与 CSS 代码级审查

### 2.1 白名单、文件卫生与零禁止残留拉网

| 核验项 | 一手核查结果 | 判定 |
| :--- | :--- | :---: |
| 严格白名单与未提交约束 | 当前位于 `feat/v1.1.5-puretext-status-and-bar-removal`（0 新 commit / 0 push）；Wave 2 仅改动 `apps/mobile-web/src/{store/gameStore.ts,styles/tokens.css,ui/PureTextOverlaySheet.tsx,ui/PureTextStatusHeader.tsx}`、8 份既有测试（含 `apps/mobile-web/tests/viewport-smoke.mjs`）、新增 `apps/mobile-web/tests/v115-bar-free-puretext-ui.test.tsx` 与 `workspace/`；`packages/**`（Wave 1 已封存）、`content/**`、`apps/cli-runner/**`、`package.json`、`pnpm-lock.yaml`、`vite.config.ts` 严格 `0` 额外改动 | **PASS** |
| 编码与换行卫生 | 逐字节核验 Wave 2 全部 13 份改动/新增文件：13/13 均为 UTF-8 无 BOM（`BOM=false`）、严格 LF（`CR=false`）、`EMOJI=false` | **PASS** |
| 零进度条与零新中文兜底串拉网 | 全量扫描 `apps/mobile-web/src/**/*.{ts,tsx,css}`：`bar(`、`vs-bar`、`vs-fill`、`vs-cap`、`combat-self-hp-bar`、`combat-self-fp-bar`、`combat-enemy-hp-bar` 与全部 14 个新中文状态词（`略受微伤`、`轻伤在身`、`伤势不轻`、`身负重伤`、`伤重垂危`、`轻内伤`、`内伤颇重`、`内伤沉重`、`吸气已满`、`丹田将空`、`真气不济`、`真气半耗`、`真气尚足`、`真气充盈`）**合计 `0` 命中** | **PASS** |
| 线上构建产物一致性 | 直接核查 `apps/mobile-web/dist-pwa/assets/index-ykZ0kj7J.css` 与 `index-CJthUDi0.js`：CSS 含 `.vs-n` 与 `:not(.vs-fp)` 且不含 `.vs-bar`/`.vs-cap`；JS 含 `combat-self-fp-text` 与 `combat-self-internal-injury` 且不含 `combat-self-hp-bar` 与 `气血危急` | **PASS** |
| 冻结基线 `anping-demo` | `packages/content-schema/dist/anping-demo.bundle.json` SHA-256 实算 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（严格 `0` diff） | **PASS** |

### 2.2 四份产品源码逐行审计

1. **[gameStore.ts#L307-L343](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L307-L343)**：
   - `getInjuryScaleIndex(hp, fullHp)` 优先短路 `hp <= 0 -> 7`，其余映射 `HP_SCALE = [0, 1, 1, 1, 2, 3, 4, 4, 5, 6, 6]`；
   - `getExternalInjuryShort(hp, fullHp, reg, raw?)` 优先读 `reg.bundle.combat_prose?.hp?.[getInjuryScaleIndex(hp, fullHp)]`，一处根治 `combat.ts:1128` 与 `gameStore.ts:1215` 双源头 `pf.targetInjuryText` 在逐拍播放期闪回旧词 `衣衫染血`；`anping-demo` 缺省时零新词安全退回 `reg.realms`；
   - `getInternalInjuryBand` / `getInternalInjuryLabel` 全整数判定 `80% / 55%`（无浮点误差），`capped` 仅在显式传 `true` 且 `combat_prose.in` 存在时拼接 `·吸气已满`，`anping-demo` 回退 `'重内伤' / '内伤'` 绝不拼后缀；
   - `getInnerQiTierIndex` / `getInnerQiLabel` 全整数判定 `0% / 15% / 35% / 55% / 80%`，`maxfp <= 0`（含 `5/0` 异常态）稳定返回 `-1 -> '尚未修内'`，`anping-demo` 索引 `idx > 1 ? idx - 1 : idx` 精准回退 5 项 `DEFAULT_FP_TIERS`（0 新增中文串）。
2. **[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx)**：
   - 彻底删除 `hpBand`、`selfBand`、`selfTone`、`bar(...)` 及 3 处 `bar()` 调用与 `mkPills` 内伤追加逻辑；
   - `HP_CLS` 与 `FP_CLS` 均采用 `.vs-n`（绝不使用 `.vs-hp`）；
   - `injNode(hp, full, isSelf, raw?, tid?)` 携带 `key={hp}` 与 `data-fade={prefs.textFade ? 'true' : undefined}`，我方 `idx === 5 || idx === 6` 挂 `combat-self-crit-badge`（`idx === 7` `hp <= 0` 短路至 `.ds`，绝不进 `.hcb`）；敌方保留无胶囊时挂 `combat-enemy-status-badges` 的历史挂点；
   - 抽取共享 `inNode(maxHp, fullHp, capped, tid)` 复用于我方战斗副行（`capped = aHp >= aMaxHp`）、敌方战斗副行（`capped = false`）与探索顶栏（`capped = false`），既收紧 JS 体积又结构性保证 `·吸气已满` 仅现身战斗我方；
   - 探索顶栏满态无内伤保留 `气血充盈`（`.hp-num.span-heal`）与 `<80%` 6 阶内力后缀；伤态 `<20%` 直接渲染 `.hcb` 原词（无 `[危急]`），阶 2（`60~79%`）直用 `hp-num` 保持 `700` 字重（闭环 `P2-03`），内伤走 `explore-internal-injury-tag` 纯文字无方括号。
3. **[PureTextOverlaySheet.tsx#L231,L255-L256](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L231)**：
   - 人物页接入 `getInternalInjuryBand` 与 `getInternalInjuryLabel(charVm.maxhp, charVm.fullHp, registry)`（默认 `capped = false`，不附 `·吸气已满`），轻中档走 `span-accent`、重档走 `span-damage`，与战斗/探索口径 100% 统一。
4. **[tokens.css#L120-L188](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L120-L188)**：
   - 彻底清除全部 7 条进度条规则（`.vs-fill.is-d`、`.vs-bar`、`.vs-cap`、`.is-f .vs-bar`、`.vs-fill`、`.vs-fill.is-w`、`.is-f .vs-fill`），0 新增 CSS 颜色变量；
   - 精确落地 `.vs-r { flex: 0 0 auto; white-space: nowrap; font-size: 13.5px; }`、`.vs-n { color: var(--ink); font-weight: 600; }`、`.vs-m`、`.vs-m > :not(.vs-fp) { margin-left: auto; }`（零 `:last-child:first-child` 残留）、`:is(.tbk, .vs-r > span)[data-fade="true"]` 双向媒体查询与 `[data-theme="terminal"] :is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent { border-bottom: 1px dotted var(--acc); }`（严格隔离 `.vs-sts > span` 胶囊四边实线边框）。

### 2.3 全部 9 份测试审查（0 断言弱化）

- **8 份迁移测试**：逐行审查 `controls-and-combat.test.tsx`（`anping-demo` `气息匀长` 逐拍防剧透）、`cr-round1-regressions.test.tsx`（删 `.style.width` 补 `combat-enemy-hp-bar === null` 并保留 `已落败` 防剧透）、`v011-clarity-and-rest.test.tsx`（`hp=18` `<20%` 去 `[危急]`/`[`、`lateGame` `.hp-num.span-parry` + `内伤`）、`v106-entry-slots-and-special-ux.test.tsx`（`combat-self-fp-text` + 0 条）、`v108-prominent-wuxia-guide.test.tsx`（保留 `L247` `.vs-hp === null`、迁移 `L243/244/256/277/295/302`）、`v110-ui-stability-and-continuous-spar.test.tsx`（`679/680 -> 略受微伤`、`5/0 -> 内力 尚未修内` + 0 条）、`v114-pure-prose-ui-and-harmony.test.tsx`（保留 `L55` `not.toMatch(/\.vs-hp\b/)`、迁移 `L66/L72/L151-156/L195-240/L266-331/L394-398` 含 `0.50`/`0.15` 阈值夹具）与 `viewport-smoke.mjs`（永久零条守卫 `barCount === 0` + `95 <= headerHeight <= 210`），**全部 0 断言弱化**。
- **新增 [v115-bar-free-puretext-ui.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v115-bar-free-puretext-ui.test.tsx)**（4 项完整用例，408 行）：覆盖 CSS 规则与古屏隔离、15 组气血边界 / 3 阶内伤 / 11 组内力边界与 `anping-demo` 兜底、战斗 8 档色类与 `0%` 短路、同档 `key={hp}`+`data-fade` 轻脉动与 `textFade=false`、敌方不附 `·吸气已满`、播放期 `pFrame.targetInjuryText` 防闪词、`掠雪惊鸿` 2 拍 Beat 2 胶囊刷新及探索/人物页统一口径。

---

## 三、独立一手复跑 WSL 门禁证据

| 门禁项目 | 一手复跑实测结果（`scripts/wsl-pnpm.sh`） | 状态 |
| :--- | :--- | :---: |
| `pnpm -r typecheck` | 4/4 包（`content-schema` / `engine` / `cli-runner` / `mobile-web`）全部 `tsc --noEmit` Done | **PASS** |
| `pnpm lint` | `eslint .` 0 errors, 0 warnings | **PASS** |
| `pnpm -r test` | **`61/61` 文件、`381/381` 用例全绿**：`content-schema` `6/33`、`engine` `28/215`、`cli-runner` `4/9`、`mobile-web` `23/124`（含 `v115-bar-free-puretext-ui.test.tsx` 4 测） | **PASS** |
| `check:cleanroom` & `check:zero-graphics` | `cleanroom`: 171 文件 `0` 违规；`zero-graphics`: 5 manifest + 96 文件 `0` 违规 | **PASS** |
| `check:pwa-artifacts -- --all` | **`code_gzip9 = 184,091 B <= 184,120 B < 184,320 B`**（`index-CJthUDi0.js = 179,729 B` + `index-ykZ0kj7J.css = 4,362 B`，CSS 较 `v1.1.4` 净降 `-26 B`，Wave 2 较 Wave 1 仅 `+10 B`，距 180 KiB 恒留 `+229 B` 余量）；`world_gzip9 = 112,220 B`；`sw_sri = 6/6`；`zod_leaks = 0`；`dist-cap` `sw_files = 0, total_files = 5` | **PASS** |
| `--filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`combatDeck21`: `scrollWidth=360`, `headerHeight=123` [`95..210`], `selfWidth=340 === enemyWidth=340`, `barCount=0`, `stageIsCombat=true`, `minHeight=44`, `consoleErrors=0`, `pageExceptions=0`） | **PASS** |
| `/ws doctor` & 任务状态 | `Doctor OK: 0 errors, 0 warnings.`；Wave 1 已封存至 `workspace/tasks/done/2027-01/`，Wave 2 处于 `pending_review`（`rev=2, lease=null`） | **PASS** |
