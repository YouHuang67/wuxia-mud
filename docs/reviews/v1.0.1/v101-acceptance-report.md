# 《武侠文字坛（wuxia-mud）》`v1.0.1` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20261230_v101_release_and_verify`（发布接管与验收汇总：`release-v101-mgr`）
> **工作分支**：`feat/v1.0.1-ux-compass-learn-more`（基线 `main` / `origin/main`：`a6e708a`；当前为发布前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（Wave 1 双高阶模型两轮独立 CR 全部 `SIGN-OFF: PASS`，残余 `P0 = 0, P1 = 0, P2 = 0`，已封存达成 `34/34 Sealed 0444`；Wave 2 完成全仓 `1.0.1` 升版、`CHANGELOG.md` 更新、WSL 11 项全量发布门禁一次全绿及 `v1.0.1` 终版 `更多` 截图重拍核验）

---

## 一、`v1.0.1` Wave 1 / Wave 2 核心交付改动汇总

### 1.1 Wave 1：移动端纯文字交互体验三大重构（`20261230_v101_web_ux_compass_learn_more`，已封存）

全部源码与测试改动严格收敛于 `apps/mobile-web/{src,tests}/**`（`6` 份源码 + `4` 份测试），零触碰冻结基线 `content/**`、`packages/content-schema/**` 与引擎核心规则：

1. **对话直达学武与服务（零迷茫闭环）**：
   - [PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx) 与 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css)：在全屏对话选项呈现后自动识别人物服务能力，于选项下方渲染醒目直达主钮（双 `<span>` Flex 结构：左侧文案 `flex: 1 1 auto; min-width: 0` + 右侧固定箭头 `→` 杜绝孤立折行，大额潜能使用 `formatCompactNumber`；覆盖学武「向【周教头】学武（可学 12 门 · 潜能 X）→」、铸剑、悬赏、货架与当铺，复合功能 NPC 最多平铺 2 钮）；
   - [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts) 与 [App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx)：新增 `openNpcFromDialogue(npcId, focusSection)`，一键结束对话并直达人物抽屉对应功能区，同时在换房、开战、新对话、切换浮层、终局触发、读档与返回创角时完整清理抽屉焦点状态；
   - [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)：NPC 抽屉压缩描述浅注、焦点区置顶首屏并附 `10px` 左距与 `56px` 粘性顶栏滚动保护（`scroll-padding-top / scroll-margin-top: 56px`），授武按钮统一带 `学 · ` 前缀与轻巧 `单次 学满 / 升1级` 切换，潜能为 `0` 时提供白话获取指引，`切磋(不掉血)` 括号风格统一。
2. **12 方向纯文字空间罗盘 + 在场人物零折叠**：
   - [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)：彻底移除探索页出口与人物 `更多(N)` 折叠（零 `takeInlineBudget` / `quick-exits-btn` / `quick-npcs-btn`）及误导性左箭头 `←`，按真实方位渲染纯文字空间罗盘（北/西北/东北行带、西/东锁列双栏、南/西南/东南行带、进/出/上/下辅行，同向多出口自动标号 `北1·/北2·`，同目标多出口单次渲染 `seenExitTargets` 去重 `data-testid` 且全部实体出口统一派发含 `dir` 的 `MOVE`，来路标注 `(回)`，非出口回退钮为 `返回·地名`）；
   - 在场人物栏全量展开支持 3 人房自动换行防裁切，辅以单字身份角标（优先级 `倒 > 锻 > 赏 > 师 > 当 > 商 > 敌`，纯村民无角标）。
3. **`更多` 页全大白话重构 + 首屏置顶「检查更新」**：
   - [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx)：将 `当前版本 v1.0.1 + [检查更新]` 卡片直接置顶于 `更多` 主页首屏（零滚屏可见，同时保留 `存档与备份` 页兼容入口）；5 项菜单全改为大白话（`人物属性 / 地图与轻功 / 任务与记录 / 玩法指南 / 存档与备份`），常用设置收束为 3 项（`配色 / 字号 / 战斗速度`），其余 7 项偏好全部白话化并折叠于「更多偏好（一般不用改）」，同步更新「玩法指南」。
4. **自动化测试同步升级**：
   - 新增 [v101-compass-learn-more.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v101-compass-learn-more.test.tsx)（`5` 组专项用例），同步更新 [storage-and-shell.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx)、[v020-plain-ux-auto-shop.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v020-plain-ux-auto-shop.test.tsx) 与 [viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs)（新增四向罗盘坐标几何、对话主钮双 `<span>` 同行右置、抽屉 `10px / 56px` 样式、3 人集市零折叠与 `更多` 首屏更新卡断言）。

### 1.2 Wave 2：版本升版、变更日志与发布冻结（`20261230_v101_release_and_verify`）

严格按 Wave 2 授权作用域完成以下修改（`content/**`、`pnpm-lock.yaml` 与 Wave 1 已封存文件均零越界改动）：

- 5 份 `package.json` 同步由 `"1.0.0"` 升版为 `"1.0.1"`：[package.json](file:///D:/projects/wuxia-mud/package.json)、[packages/content-schema/package.json](file:///D:/projects/wuxia-mud/packages/content-schema/package.json)、[packages/engine/package.json](file:///D:/projects/wuxia-mud/packages/engine/package.json)、[apps/cli-runner/package.json](file:///D:/projects/wuxia-mud/apps/cli-runner/package.json)、[apps/mobile-web/package.json](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json)；
- [packages/engine/src/save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)：`ENGINE_VERSION` 由 `'1.0.0'` 升至 `'1.0.1'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变；同步对齐 3 处引擎测试的版本断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts)）；
- [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)：新增 `## [1.0.1] - 2026-12-30` 节，精炼白话汇总三大 UX 改动并与终版实际按钮文案（「向【周教头】学武（可学 12 门 · 潜能 X）→」）完全对齐，UTF-8 无 BOM + LF + 0 Emoji。

---

## 二、Wave 1 双模型独立并发 CR 闭环记录

| 阶段 / `/ws` 任务 | 审查角色 | 报告产物 | Round 1 -> Round 2 裁决 | 议题闭环与封存状态 |
| :--- | :--- | :--- | :---: | :--- |
| Wave 1：`20261230_v101_web_ux_compass_learn_more` | `cr-domain`（Neon XHigh） | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.1/cr-domain-wave1.md)（`#529` -> `#533`） | Round 1 `REQUEST CHANGES` -> Round 2 **`SIGN-OFF: PASS`** | `D1-01/02`、`D2-01/02` 全闭环，`P0=0, P1=0, P2=0` |
| Wave 1：`20261230_v101_web_ux_compass_learn_more` | `cr-engineering`（Carbon High） | [cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.1/cr-engineering-wave1.md)（`#530` -> `#534`） | Round 1 `REQUEST CHANGES` -> Round 2 **`SIGN-OFF: PASS`** | `E1-01/02`、`E2-01/02` 全闭环，`P0=0, P1=0, P2=0` |

- **Wave 1 封存核实**：`20261230_v101_web_ux_compass_learn_more` 已由 `pm-planner` 执行 `/ws seal --published` 归档，当前 `workspace/tasks/done/` 共计 **`34/34` 条历史任务且全部为 `0444` 只读封存态**。

---

## 三、`v1.0.1` 升版后 WSL 11 项全量发布门禁一手实测记录

全部 11 项门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`）在最终 `v1.0.1` 工作树上逐项实跑并通过（总退出码 `0`）：

| # | 门禁命令 | 实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包（`content-schema` / `engine` / `cli-runner` / `mobile-web`）`tsc --noEmit` 0 报错 | PASS |
| 2 | `wsl-pnpm.sh lint` & `wsl-pnpm.sh -r lint` | 根 `eslint .`（含 `scripts/`）与 `4/4` 包递归 lint 均 0 errors、0 warnings | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`32/32` 测试文件、`201/201` 用例全绿**：`content-schema` `5/30`、`engine` `13/100`、`cli-runner` `3/7`、`mobile-web` `11/64`（含 `v101-compass-learn-more.test.tsx` `5/5` 与 `update-check.test.tsx` `13/13`） | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：`rhoHeavy=0.591, rhoLight=0.467, buffedPdef=187 <= 314.6, meanInj/fullHp=2.39%`；7 派 DPS 极差 `-11.8%..+13.9% <= ±18%`；归墟双终局 Boss 各 28 场 `100% (minSect=100%) / 12.9合 & 12.7合`；总计 **`514` 场、`draws=0 (0.00%)`、`anomalies=0`**；读书识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `140` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `94` 份源码/内容文件，**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` | Vite `6.4.6` 生产构建完成（`4.32s`），产出 `dist-pwa/assets/index-DfetDpPt.js`（raw `555,767 B`）、`index-B2_0GYAw.css`（raw `15,438 B`）、`content/wuxia-world.5e1bf1a7d1e0.json`（raw `465,814 B`）、Workbox `sw.js`（6 条预缓存，`1013.92 KiB`），时间戳 `2026-12-30 13:19:39` | PASS |
| 8 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` | Capacitor 无 SW 构建完成（`7.00s`），产物共 `5` 份文件（`index.html`、`index-DfetDpPt.js`、`index-B2_0GYAw.css`、`wuxia-world.5e1bf1a7d1e0.json` 等） | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` 交叉验算 | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` `code_gzip9 = 181,397 B < 184,320 B`（`index-B2_0GYAw.css = 3,650 B` + `index-DfetDpPt.js = 177,747 B`，余量 `+2,923 B`）、`world_gzip9 = 104,609 B <= 262,144 B`、`sw_sri = 6/6 sha256 verified (0 mismatches)`、`zod_leaks = 0`；**GNU `gzip -9`**：`code = 180,531 B`（JS `176,855 B` + CSS `3,676 B`，余量 `+3,789 B`）、`world = 103,716 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 10 | 产物体内 `"1.0.1"` 版本号核查 | `dist-pwa/assets/index-DfetDpPt.js` 与 `dist-cap/assets/index-DfetDpPt.js` 均实核包含 `"1.0.1"`（各命中 `2` 处：`__APP_VERSION__` 与 `ENGINE_VERSION`） | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`17px/21px` 全屏 `scrollWidth = 360`、`worldBundleRequests = 1`、`dialogueLearnShortcut`（`height=44, hasDualSpans=true, arrowRightOfLabel=true, arrowSameLine=true`）、`learnDrawer17`（`focusedPaddingLeft="10px", drawerScrollPaddingTop="56px", focusedScrollMarginTop="56px", granNoPill=true`）、`compassWest17`（`nTop=588 < wTop=636 === eTop=636 < sTop=684`, `wLeft=12 < eLeft=249`, `westIsBack=true`）、`market3Npc`（零折叠 3 NPC 角标）、`moreTop17`（`cardTop=125, btnBottom=179, btnHeight=44`）、`combatDeck21.headerHeight = 92`、`journalV100`（`6 / 6` 古碑）、`flyMetrics.anchorCount = 9`、`endingMetrics21` 通过、`consoleErrors = 0`、`pageExceptions = 0`、`graphicCount = 0` | PASS |

> 注：工作区实际包名为 `@wuxia/mobile-web`（根脚本 `check:pwa-artifacts`），以上门禁均按仓库真实脚本名执行并完整覆盖全部 11 项检查。

---

## 四、`v1.0.1` 版本一致性、旧档兼容与静态卫生核查

1. **版本单一真源一致**：根与 4 个子包共 5 份 `package.json` 均为 `"1.0.1"`，`packages/engine/src/save.ts` 为 `ENGINE_VERSION = '1.0.1'`，`apps/mobile-web/vite.config.ts` 读取 `apps/mobile-web/package.json` 注入 `__APP_VERSION__ = "1.0.1"`，已于 `dist-pwa` 与 `dist-cap` 产物 JS 中双双实核。
2. **锁文件零漂移**：`git diff -- pnpm-lock.yaml` 输出为空（`0` 字节改动），确保 GitHub Actions Ubuntu CI `pnpm install --frozen-lockfile` 零阻断。
3. **`SaveEnvelope v1` 向后兼容（`0.1.2 / 0.2.0 / 1.0.0`）**：
   - `CURRENT_SAVE_SCHEMA_VERSION` 保持 `1`，`isValidCoreGameState()` 与 `WXM1` 编解码格式较 `v1.0.0` 零字段变更；
   - `deserializeSaveEnvelope()` 仅拦截 `schema_version > 1` 的未来版本，保留旧档原有 `engine_version` 字段并放行合法 `v1` 载荷，读档后由 `reconcileStateWithRegistry()` 完成 5 面自愈与传闻无损回填；
   - 已由 `save.test.ts`、`v020-auto-shop-age-reconcile.test.ts`（显式验证 `engine_version: '0.1.2'` 缺可选字段读档 + 篡改拦截）、`v100-full-hero-systems.test.ts`（显式验证 `engine_version: '0.2.0'` 读档与 44 节点满档 `WXM1 <= 3,000`）与 `pack3-world44-integration.test.ts` 全绿实证。
4. **终版 `v1.0.1` 真机截图重拍与目检（`360×780 @ 2x`）**：
   - 基于 `13:19:39` 构建的 `v1.0.1` 终版 `dist-pwa`，于 `13:20:38` 重拍 [v101-4-more-update-top.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v101-screenshots/v101-4-more-update-top.png)（同步留档于 [v101-4-more-update-top.png](file:///C:/Users/youhu/.gemini/antigravity/brain/4472ab41-598a-4d6f-9ad4-ee306df46a76/v101-4-more-update-top.png)，双份字节完全一致，`110,862 B`，`sha256=349373c377f713bd`）；
   - 高分辨率目检确认：`更多` 页最顶部卡片清晰显示 **`当前版本 v1.0.1`** 与 **`[检查更新]`** 按钮，下方 5 项白话菜单、3 项常用设置与折叠「更多偏好（一般不用改）」单屏零滚屏完整呈现，0 截断、0 图形、0 Emoji；
   - 配套 Wave 1 终版截图（[v101-1-dialogue-to-learn.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v101-screenshots/v101-1-dialogue-to-learn.png)、[v101-2-npc-learn-drawer.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v101-screenshots/v101-2-npc-learn-drawer.png)、[v101-3-compass-market.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v101-screenshots/v101-3-compass-market.png)）此前已由 `@cr-domain` 与 `@cr-engineering` 双模型高分目检 PASS。
5. **编码卫生与 `/ws` 盘面**：
   - Wave 2 全部 `11` 份变更/新增文件（5× `package.json`、`save.ts`、3 份引擎测试、`CHANGELOG.md`、`v101-acceptance-report.md`）均为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji**；
   - `/ws` 盘面：`34/34 Sealed (0444)` + `1` Active（`20261230_v101_release_and_verify`），`ws.py doctor` `0 errors, 0 warnings`。

---

## 五、发布就绪清单与后续待签收动作

- [x] Wave 1 双模型两轮独立 CR（`cr-domain` + `cr-engineering`）全部 `SIGN-OFF: PASS` 并封存（`34/34 Sealed 0444`）
- [x] Wave 2 全仓升版 `1.0.1`、`pnpm-lock.yaml` 0 改动、`SaveEnvelope v1` 向后兼容核验、`CHANGELOG.md` 更新
- [x] WSL 全部 11 项发布门禁一次实跑全绿（含 `201/201` 单测、`514` 场平衡门禁、双包体预算与 `6/6` SRI、`VIEWPORT_SMOKE_OK`）
- [x] 基于 `v1.0.1` 终版 `dist-pwa` 重拍 `v101-4-more-update-top.png` 并高分目检确认 `当前版本 v1.0.1` + `[检查更新]`
- [ ] **待签收（下一步）**：移交 `@pm-checker`（Carbon High，工程/门禁/产物/版本兼容核验）与 `@cr-domain`（Neon XHigh，CHANGELOG/验收报告/`v1.0.1` 截图核验）开展 Wave 2 独立并发发布 CR；双双签发 `SIGN-OFF: PASS` 并经 `@coordinator` 授权后，再执行 Wave 2 `/ws seal`（达成 `35/35 Sealed 0444`）、`git commit`、合并 `main`、打标 `v1.0.1`、推送 `origin main --tags` 并核验 GitHub Actions `deploy.yml` 与线上 GitHub Pages。
