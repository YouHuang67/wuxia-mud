# 《武侠文字坛（wuxia-mud）》`v1.0.2` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20261230_v102_release_and_verify`（发布封版与验收汇总：`release-v101-mgr`）
> **工作分支**：`feat/v1.0.2-ux-first-principles`（基线 `main` / `origin/main`：`38ab6b2`；当前为发布前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **拍板方案**：用户显式确认 **`1A + 2A + 3A`**（带中心地名参照锚点的真十字方位盘 + 保持双资源透明挂机 + 保留原版 `floor(lv^3 / 10)` 公式并由周教头开局领剑赠 `+50` 实战经验）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（Wave 1 与 Wave 2 双高阶模型 **4 份独立 CR 全部 `SIGN-OFF: PASS`**，残余 `P0 = 0, P1 = 0`，已封存达成 **`37/37` Sealed `0444`**；Wave 3 完成全仓升版 `1.0.2`、`CHANGELOG.md` 更新、WSL 11 项全量发布门禁一次全绿及终版 `v1.0.2` 截图重拍核验）

---

## 一、`v1.0.2` Wave 1 / Wave 2 / Wave 3 核心交付改动汇总

### 1.1 Wave 1：引擎双资源只读预览、学武/提示单一真源与开局破冰（`20261230_v102_engine_content_hint_exp`，已封存）

- **只读双资源挂机预览**（[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts)、[protocol-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts)、[index.ts](file:///D:/projects/wuxia-mud/packages/engine/src/index.ts)）：新增纯只读 `previewPendingIdle(state, reg, nowMs, options?)`，与实际结算共享 `computeIdleTick` 模 `3600` 定点算术（完整覆盖战斗暂停、时间回拨、`carry` 进位、`maxRates` 与 `offline_cap_sec`），零状态写回、零差 1 漂移；
- **单一真源根除假提示**（[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)）：抽取共享 `evaluateTeachableSkill()` 供 `selectNpcTextSheet()` 与 `selectNextStepHint()` 共用，双方同时支持只读 `liveOverrides` 实时解锁；修复武功因实战经验不足全灰时仍提示「可学武升级」的矛盾；当经验受阻时优先识别在场已解锁的必得经验对话（如 `basic_sword >= 5` 向周教头请教清风剑法），否则通过有界 `hasMarkCooldownEffect()`（仅命中真实可重复日常，按文案映射 `做义工 / 打工 / 代抄书卷 / 做杂活`）与收紧后的敌对筛选（`alignment === 'evil' && killable !== false && !is_boss`）动态给出准确经验获取引导；
- **开局破冰与世界包重编**（[dialogues.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml)）：周教头「领受武馆木牌与练手青钢剑」幂等赠予 `+50` 实战经验并附 1 句大白话点破「经验定上限、潜能用来学」；保留原版 `floor(lv^3 / 10)` 公式不变，重编 `wuxia-world.bundle.json`（`sha256=30af1b7aafee…`，44 节点 / 59 NPC / 49 武学 / 82 物品 / 59 对话），冻结基线 `anping-demo`（`sha256=9a356704a90a…`）比特级零污染；
- **回归单测**：新增 [v102-live-idle-hint-exp.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v102-live-idle-hint-exp.test.ts)（`6/6` 组端到端单测覆盖）。

### 1.2 Wave 2：第一性原理与奥卡姆剃刀移动端重构（`20261230_v102_web_ux_razor_compass_tabs`，已封存）

全部源码与测试改动严格收敛于 `apps/mobile-web/{src,tests}/**`（`13` 源码 + `10` 测试文件，含新增 [v102-first-principles-ux.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v102-first-principles-ux.test.tsx)）：

1. **实时双资源预览与当秒解锁**：[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts) 与 [App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx) 接入 `previewPendingIdle` 与 1 秒只读心跳（零 `step()`、零写盘），将 `liveOverrides` 同步传入 `selectNpcTextSheet` 与 `selectNextStepHint`，实战经验跨过门槛当秒点亮开着抽屉的学武按钮；
2. **双行轻状态栏 + 5 栏直达人物**：[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx) 与 [AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx) 升级为 `61px` 双行顶栏（上行地名 `▾`→地图、右侧血/内→休整；下行 `实战经验 · 潜能 · 银两`→人物）与 `江湖 | 人物 | 武学 | 行囊 | 更多` 五底栏；
3. **抽屉严格互斥 + 1A 中心地名十字罗盘**：[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx) 与 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css) 实现 `quickDrawer !== null` 时严格卸载 `.context-dock` 并加 `2px` 墨色顶线；探索态人物（暖底药丸）与去向（白底细框 + `1px` 分隔线 + 居中 `· 当前地名 ·` 锚点）分层清晰；师父学武区双显 `实战经验 · 潜能`、分段 `学满 | 升1级` 切换、严格按 Wave 1 交接护栏仅在全部武功受经验卡死时展示破局横幅，并修正 0 潜能文案；
4. **「更多」全树奥卡姆剃刀大瘦身与包体净减**：[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx) 与 [updateCheck.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/updateCheck.ts) 彻底删除 7 项低频「更多偏好」开关、`cmdInputBar`/`submitTextCommand` 死代码（Rollup 自动 Tree-Shake 剔除 `parser.ts`）、人物页 50 境界墙与同义重复项、悬赏页重复近期日志及存档页重复版本卡；「更多」一屏零滚动收口（顶部 `当前版本 v1.0.2 + 检查更新` + `地图 / 悬赏与传闻 / 玩法指南 / 存档` 4 菜单 + 3 项分段设置）；玩法指南压至 3 张两句话白话卡并清扫全部开发黑话，使 `code_gzip9` 较 Wave 1（`183,644 B`）**净降 `5,350 B`**。

### 1.3 Wave 3：升版 `1.0.2`、变更日志与发布冻结（`20261230_v102_release_and_verify`）

严格在 Wave 3 授权作用域内完成以下变更（`pnpm-lock.yaml` 与既有封存文件 `0` 越界改动）：

- 5 份 `package.json` 同步由 `"1.0.1"` 升版为 `"1.0.2"`：[package.json](file:///D:/projects/wuxia-mud/package.json)、[packages/content-schema/package.json](file:///D:/projects/wuxia-mud/packages/content-schema/package.json)、[packages/engine/package.json](file:///D:/projects/wuxia-mud/packages/engine/package.json)、[apps/cli-runner/package.json](file:///D:/projects/wuxia-mud/apps/cli-runner/package.json)、[apps/mobile-web/package.json](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json)；
- [packages/engine/src/save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)：`ENGINE_VERSION` 升至 `'1.0.2'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变；同步更新 3 处引擎测试断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts)）；
- [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)：新增 `## [1.0.2] - 2026-12-30` 白话变更记录，UTF-8 无 BOM + LF + 0 Emoji。

---

## 二、Wave 1–2 双模型独立并发 CR 闭环矩阵（4/4 PASS）

| 阶段 / `/ws` 任务 | 审查角色 | 报告产物 | 终审轮次与裁决 | 闭环与封存状态 |
| :--- | :--- | :--- | :---: | :--- |
| Wave 1：`20261230_v102_engine_content_hint_exp` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.2/cr-domain-wave1.md)（`#559` -> `#562`） | Round 2 **`SIGN-OFF: PASS`** | `P0=0, P1=0`（`D1-01`/`D2-01`/`D2-02` 全闭环） |
| Wave 1：`20261230_v102_engine_content_hint_exp` | `cr-engineering` / `cr-engineering-v2`（Carbon High） | [cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.2/cr-engineering-wave1.md)（`#556` -> `#569`） | Round 2 **`SIGN-OFF: PASS`** | `P0=0, P1=0`（Wave 1 已封存 `36/36`） |
| Wave 2：`20261230_v102_web_ux_razor_compass_tabs` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.2/cr-domain-wave2.md)（`#576`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0`（5 张真机截图高分目检 PASS） |
| Wave 2：`20261230_v102_web_ux_razor_compass_tabs` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.2/cr-engineering-wave2.md)（`#577`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0`（Wave 2 已封存 `37/37`） |

---

## 三、`v1.0.2` 升版后 WSL 11 项全量发布门禁一手实测记录

全部 11 项门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`）在最终 `v1.0.2` 工作树上逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| 2 | `wsl-pnpm.sh lint` & `wsl-pnpm.sh -r lint` | 根 `eslint .` 与 `4/4` 包均 0 errors、0 warnings | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`34/34` 测试文件、`211/211` 用例全绿**：`content-schema` `5/30`、`engine` `14/106`（含 `v102-live-idle-hint-exp.test.ts` `6/6`）、`cli-runner` `3/7`、`mobile-web` `12/68`（含 `v102-first-principles-ux.test.tsx` `4/4` 与 `update-check.test.tsx` `13/13`） | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：`rhoHeavy=0.591, rhoLight=0.467, buffedPdef=187 <= 314.6, meanInj/fullHp=2.39%`；`medianDPS=355.3`（7 派极差 `<= ±18%`）；归墟双 Boss 各 28 场 `100% (minSect=100%) / 12.9合 & 12.7合`；总计 **`514` 场、`draws=0 (0.00%)`、`anomalies=0`**；读书识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `142` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `94` 份源码/内容文件，**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` | Vite `6.4.6` 生产构建完成（`4.13s`），产出 `dist-pwa/assets/index-BMTbi05d.js`（raw `547,357 B`）、`index-DRAI5eqa.css`（raw `17,781 B`）、`content/wuxia-world.03c907aa8279.json`（raw `466,112 B`）、Workbox `sw.js`（`6` 条预缓存，`1008.28 KiB`），时间戳 `2026-12-30 17:10:30` | PASS |
| 8 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` | Capacitor 无 SW 构建完成（`5.46s`），产出共 `5` 份文件 | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 178,294 B <= 182,000 B < 184,320 B`**（`index-BMTbi05d.js = 174,269 B` + `index-DRAI5eqa.css = 4,025 B`，距硬上限余量 **`+6,026 B`**，较 Wave 1 净降 `5,350 B`）、`world_gzip9 = 104,735 B <= 262,144 B`（`wuxia-world.03c907aa8279.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 177,696 B`（JS `173,646 B` + CSS `4,050 B`，余量 **`+6,624 B`**）、`world = 103,832 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 10 | 产物体内 `"1.0.2"` 版本号核查 | `dist-pwa/assets/index-BMTbi05d.js` 与 `dist-cap/assets/index-BMTbi05d.js` 均实核包含 **`"1.0.2"`**（各命中 `2` 处：`__APP_VERSION__` 与 `ENGINE_VERSION`） | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`headerHeight=61`、`tabCount=5`、`hasLiveBar=true`、`compassWest17.centerText="· 安平镇西街 ·"`（`wRight=122 < cLeft=142..cRight=218 < eLeft=262`）、`learnDrawer17`（`dockHidden=true, stageHeightWithDrawer=263, potLineText="向师父学武（实战经验 50 · 潜能 100）", hasSegmentedGran=true`）、`moreTop17`（`zeroVerticalScroll=true, menuCount=4, hasAdvToggle=false`）、`help21.cardCount=3`、`flyMetrics.hasRegionList=true, anchorCount=9`、`combatDeck21.headerHeight=92`、`17px/21px` 全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |

---

## 四、版本一致性、旧档兼容、终版截图与静态卫生核查

1. **版本单一真源与锁文件零漂移**：5 份 `package.json` = `"1.0.2"`、`save.ts` `ENGINE_VERSION = '1.0.2'`、产物体内 `"1.0.2"` 双双对齐；`git diff -- pnpm-lock.yaml` 为空（`0` 改动，保障 Ubuntu CI `--frozen-lockfile` 零阻断）。
2. **`SaveEnvelope v1` 100% 向后兼容（`0.1.2 / 0.2.0 / 1.0.0 / 1.0.1`）**：`CURRENT_SAVE_SCHEMA_VERSION` 维持 `1`，`isValidCoreGameState()` 与 `WXM1` 编码结构未破坏，同时 `storage.ts` 完整保留旧版 `UiPreferences` 字段兼容解析，零毁档。
3. **终版 `v1.0.2` 真机截图重拍与目检（`360×780 @ 2x`）**：
   - 基于 `17:10:30` 构建的 `v1.0.2` 终版 `dist-pwa`，于 `17:11:38` 重拍 [v102-4-more-razor-clean.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v102-screenshots/v102-4-more-razor-clean.png)（同步镜像留档于 [v102-4-more-razor-clean.png](file:///C:/Users/youhu/.gemini/antigravity/brain/4472ab41-598a-4d6f-9ad4-ee306df46a76/v102-4-more-razor-clean.png)，双份字节完全一致，`107,064 B`，`sha256=295e31aa5b3b7f95`）；
   - 高分辨率亲眼目检确认：双行轻状态栏清晰、底栏 5 栏规整、`更多` 主页顶栏版本卡清晰显示 **`当前版本 v1.0.2`** 与 **`[检查更新]`**，下方 4 项白话菜单（`地图 / 悬赏与传闻 / 玩法指南 / 存档`）与 3 项分段常用设置（`配色 / 字号 / 战斗速度`）单屏零滚屏完整呈现，0 图形、0 Emoji、0 截断；
   - 配套 Wave 2 终版截图（[v102-1-explore-compass-topbar.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v102-screenshots/v102-1-explore-compass-topbar.png)、[v102-2-npc-drawer-exclusive.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v102-screenshots/v102-2-npc-drawer-exclusive.png)、[v102-3-character-tab-direct.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v102-screenshots/v102-3-character-tab-direct.png)、[v102-5-map-and-save-plain.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v102-screenshots/v102-5-map-and-save-plain.png)）均已由 Wave 2 双模型高分目检通过。
4. **编码卫生与 `/ws` 盘面**：Wave 3 全部 `11` 份变更/新增文件均为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji**；`/ws` 当前盘面为 `37/37 Sealed (0444)` + `1` Active（`20261230_v102_release_and_verify`），`ws.py doctor` `0 errors, 0 warnings`。

---

## 五、发布就绪清单与待签收动作

- [x] Wave 1 与 Wave 2 双模型独立 CR 全部 `SIGN-OFF: PASS` 并封存（`37/37 Sealed 0444`）
- [x] Wave 3 全仓升版 `1.0.2`、`pnpm-lock.yaml` 0 改动、`SaveEnvelope v1` 旧档兼容、`CHANGELOG.md` 更新
- [x] WSL 全部 11 项发布门禁一次实跑全绿（`211/211` 单测、`514` 场平衡、`code_gzip9 = 178,294 B <= 182,000 B`、`6/6` SRI、`VIEWPORT_SMOKE_OK`）
- [x] 基于 `v1.0.2` 终版 `dist-pwa` 重拍 `v102-4-more-razor-clean.png` 并高分目检确认 `当前版本 v1.0.2` + `[检查更新]`
- [ ] **待签收（下一步）**：移交 `@pm-checker` 与 `@cr-domain-v2` 开展 Wave 3 独立并发发布终审；双双签发 `SIGN-OFF: PASS` 并经 `@coordinator` 授权后，再封存 Wave 3（达成 `38/38 Sealed 0444`）、洁净提交、快进合入 `main`、打标 `v1.0.2`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages。
