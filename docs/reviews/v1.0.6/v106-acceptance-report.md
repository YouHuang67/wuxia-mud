# 《武侠文字坛（wuxia-mud）》`v1.0.6` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20261231_v106_release_and_verify`（发布封版与验收汇总：`release-v101-mgr`）
> **工作分支**：`feat/v1.0.6-entry-slots-and-special-ux`（基线 `main` / `origin/main`：`9449041` / `v1.0.5`；当前为发布前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **验收结论**：**`READY FOR 3-WAY RELEASE CR`**（Wave 1 与 Wave 2 经 `pm-v106-director`、`cr-domain-v2`、`cr-engineering-v2` **6/6 三方独立审阅全部首轮 `SIGN-OFF: PASS`**，残余 `P0 = 0, P1 = 0`，已封存达成 **`49/49` Sealed `0444`**；Wave 3 完成全仓升版 `1.0.6`、`CHANGELOG.md` 更新与 WSL 11 项全量发布门禁一次全绿）

---

## 一、`R1 ~ R6` 需求闭环矩阵（对照 [requirements-spec.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.6/requirements-spec.md)）

| 需求 | 目标与验收要点 | 落地实现与一手证据 | 状态 |
| :-: | :--- | :--- | :-: |
| **R1** | 彻底消除「内需」歧义 + 战中有绝招显 `内 0/0` + 不可用绝招可点一步引导 + `战斗说明` 顶部用法 | 引擎 [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts) 输出 `内力fp/fpCost` 与探索底行极简 `绝招需内力，` 提示；[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts) 补齐 7 情境拒招一步白话指引（0 状态/PRNG 副作用）；前端删 `内需` 替换、战斗顶栏在 `hasCombatActives` 时显 `内 0/0`（探索态仍隐藏）、不可用绝招改 `aria-disabled="true"` 可点发指令原位提示（0 IDB 写盘、退出回放态）、`combat-help-drawer` 顶部加用法；全仓 `内需/内力需` `0` 命中，真机图 `v106-3 / v106-4` 实证 | PASS |
| **R2** | 优化战斗单绝招全宽白框中间空洞，纸墨统一兼顾 1/2/3/4 招 | `.combat-specials-grid.is-single` 改为暖纸底居中虚线聚合排版，彻底消除 `200px` 空洞与割裂感；2~4 招 2 列实/虚线清晰、按钮 `>= 44px`、战斗顶栏稳守 `92px`，真机图 `v106-3 / v106-4` 实证 | PASS |
| **R3** | 战后「清风剑法 +X」白话化为免耗潜能武功进度 | 引擎 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts) 全 5 档统一 ` · 武功进度（免耗潜能）：…`，前端同步清零「招式熟练」与「熟练：」；全仓禁词 `0` 命中，真机图 `v106-5` 实证 | PASS |
| **R4** | 登录页内置共享「检查更新」（与游戏内「更多」零重复） | 抽取唯一共享组件 `VersionUpdateBar` 同时挂载登录页（选档态与新建/0 档态）及「更多」，零代码重复；0 档 `startBtnBottom=448 <= 780`，真机图 `v106-1 / v106-2 / v106-6` 实证 | PASS |
| **R5** | 登录页清晰分流「继续江湖」与「新建侠客」（有档不默认摊开捏人表） | `App.tsx` 传 `booted`（`!booted` 渲 `entry-booting-view` 防冷启闪烁）；有档默认进入选档大厅（按 `savedAt` 降序置顶主卡「继续江湖」，下配 `+ 新建侠客` / `导入存档码` / `检查更新`）；点新建再进创建页并带 `← 返回选档` 与目标空槽提示，真机图 `v106-1 / v106-2` 实证 | PASS |
| **R6** | 4 槽独立角色存档防互覆 + 「切换角色」 + 100% 兼容 `v0.1.2 ~ v1.0.5` 旧档 | [storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts) 保留 `['auto','slot_1','slot_2','slot_3']` 物理键（展示 `档位1~4`），补 `sectName` 与原子 `deleteSlot`（拒删 `future_locked`）；[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts) 严格落实 `R6-INV-1`（`activeSlotId` 值捕获 + 切槽前 `flushPendingSaveNow`）、`R6-INV-2`（按槽隔离 `wallIdle` + 覆/删清游标 + 旧手动档首开锚定 `nowMs`）、`R6-INV-3`（4/4 满槽显式选槽 + 400ms 二次确认 + 全入口保护 `future_locked`）；「更多」底新增「切换角色（返回登录页）」守住 `menuCount=4` 与 `17px` 零纵滚，真机图 `v106-1 / v106-6` 实证 | PASS |

---

## 二、Wave 1 / Wave 2 / Wave 3 交付与三方审查闭环矩阵（6/6 首轮 PASS）

| 阶段 / `/ws` 任务 | 审查角色 | 报告产物 | 终审裁决 | 封存与范围摘要 |
| :--- | :--- | :--- | :---: | :--- |
| Wave 1：`20261231_v106_engine_special_guidance_and_progress_wording` | `pm-v106-director` | 群板 `#714`（对照 [requirements-spec.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.6/requirements-spec.md)） | Round 1 **`SIGN-OFF: PASS`** | 仅改 4 个引擎文件，`P0=0, P1=0` |
| Wave 1：`20261231_v106_engine_special_guidance_and_progress_wording` | `cr-domain-v2` | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.6/cr-domain-wave1.md)（`#715`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=1`（非阻断） |
| Wave 1：`20261231_v106_engine_special_guidance_and_progress_wording` | `cr-engineering-v2` | [cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.6/cr-engineering-wave1.md)（`#716`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0`（已封存 `48/48`） |
| Wave 2：`20261231_v106_web_entry_slots_and_special_ux` | `pm-v106-director` | 群板 `#724`（`R1~R6` + 6 图终核） | Round 1 **`SIGN-OFF: PASS`** | 仅改 22 个前端文件，`P0=0, P1=0` |
| Wave 2：`20261231_v106_web_entry_slots_and_special_ux` | `cr-domain-v2` | [cr-domain-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.6/cr-domain-wave2.md)（`#725`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=2`（6 图目检 PASS） |
| Wave 2：`20261231_v106_web_entry_slots_and_special_ux` | `cr-engineering-v2` | [cr-engineering-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.6/cr-engineering-wave2.md)（`#726`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=0`（已封存 `49/49`） |

**Wave 3 升版与冻结范围（`20261231_v106_release_and_verify`）**：
- 5 份 `package.json` 统一升版为 `"1.0.6"`：[package.json](file:///D:/projects/wuxia-mud/package.json)、[packages/content-schema/package.json](file:///D:/projects/wuxia-mud/packages/content-schema/package.json)、[packages/engine/package.json](file:///D:/projects/wuxia-mud/packages/engine/package.json)、[apps/cli-runner/package.json](file:///D:/projects/wuxia-mud/apps/cli-runner/package.json)、[apps/mobile-web/package.json](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json)；
- [packages/engine/src/save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)：`ENGINE_VERSION` 升至 `'1.0.6'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变；同步更新 3 处引擎测试断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts)）；
- [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)：新增 `## [1.0.6] - 2026-12-31` 变更记录，UTF-8 无 BOM + LF + 0 Emoji。

---

## 三、`v1.0.6` 升版后 WSL 11 项全量发布门禁一手实测记录

全部 11 项门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`）在最终 `v1.0.6` 工作树上逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| 2 | `wsl-pnpm.sh lint` & `wsl-pnpm.sh -r lint` | 根 `eslint .` 与 `4/4` 包均 0 errors、0 warnings | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`42/42` 测试文件、`248/248` 用例全绿**：`content-schema` `5/30`、`engine` `18/128`（含 `v106-special-guidance-and-progress-wording.test.ts` `4/4`）、`cli-runner` `3/7`、`mobile-web` `16/83`（含 `v106-entry-slots-and-special-ux.test.tsx` `4/4` 与 `update-check.test.tsx` `14/14`） | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：`rhoHeavy=0.591, rhoLight=0.467, buffedPdef=187 <= 314.6, meanInj/fullHp=2.39%`；`medianDPS=355.3`；归墟双 Boss 各 28 场 `100% (minSect=100%) / 12.9合 & 12.7合`；总计 **`514` 场、`draws=0 (0.00%)`、`anomalies=0`**；读书识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `151` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `95` 份源码/内容文件，**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` | Vite `6.4.6` 生产构建完成（`4.33s`），产出 `dist-pwa/assets/index--iHjg2pP.js`（raw `526,887 B`）、`index-CFcMtshF.css`（raw `19,076 B`）、`content/wuxia-world.03c907aa8279.json`（raw `466,112 B`）、Workbox `sw.js`（`6` 条预缓存，`989.56 KiB`），时间戳 `2026-12-31 14:03:05 +0800` | PASS |
| 8 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` | Capacitor 无 SW 构建完成（`4.30s`），产出共 `5` 份文件 | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 183,491 B <= 183,500 B < 184,320 B`**（`index--iHjg2pP.js = 179,209 B` + `index-CFcMtshF.css = 4,282 B`，低于 `183,500 B` 护栏 `9 B`、低于 `180 KiB` 硬上限 **`829 B`**）、`world_gzip9 = 104,735 B <= 262,144 B`（`wuxia-world.03c907aa8279.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 182,511 B`（JS `178,210 B` + CSS `4,301 B`，余量 **`+1,809 B`**）、`world = 103,832 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 10 | 产物体内 `"1.0.6"` 版本号核查 | `dist-pwa/assets/index--iHjg2pP.js` 与 `dist-cap/assets/index--iHjg2pP.js` 均实核包含 **`"1.0.6"` × 2**（`__APP_VERSION__` 与 `ENGINE_VERSION`）、**`"1.0.5"` × 0** | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium，0 放宽断言）：`createMetrics.startBtnBottom=448 <= 780`、`explore17`（`headerHeight=61, tabCount=5, hasZeroFpNoise=false`）、`moreTop17`（`zeroVerticalScroll=true, menuCount=4, hasAdvToggle=false`）、`settings21`（`headerFontPx="14px", sheetFontPx="21px"`）、`combatDeck21`（`headerHeight=92, selfWidth=332, enemyWidth=332, minHeight=44, row1SingleLine=true, row2SingleLine=true`）、全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |

---

## 四、版本一致性、旧档兼容、6 张真机实拍截图与静态卫生核查

1. **版本单一真源与锁文件零漂移**：5 份 `package.json` = `"1.0.6"`、`save.ts` `ENGINE_VERSION = '1.0.6'`、产物体内 `"1.0.6"` × 2（`"1.0.5"` = `0`）；`git diff -- pnpm-lock.yaml` 与 `git diff -- content` 均为空（`0` 改动，保障 Ubuntu CI `--frozen-lockfile` 零阻断）。
2. **`SaveEnvelope v1` 与 4 槽旧档 100% 向后兼容（`0.1.2 ~ 1.0.5`）**：`CURRENT_SAVE_SCHEMA_VERSION` 维持 `1`，保留 `['auto','slot_1','slot_2','slot_3']` 物理存储键、`wuxia_auto_meta_v1` 兼容键与 `WXM1` 编解码格式，旧版 `slot_1..3` 无 `wallIdle` 扩展时首次打开锚定 `nowMs` 零离线暴涨，`content/**` 全量 0 改动。
3. **6 张 `360×780 @ 2x` 终版真机实拍截图（已由三方高分目检 PASS）**：
   - [v106-1-login-hub-multi-slots.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v106-screenshots/v106-1-login-hub-multi-slots.png)（有档登录页：多角色卡片 + 继续江湖 + 新建侠客 + 共享检查更新）
   - [v106-2-login-create-mode.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v106-screenshots/v106-2-login-create-mode.png)（新建侠客视图 + 返回选档 + 存入【档位3】）
   - [v106-3-combat-single-special-0fp.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v106-screenshots/v106-3-combat-single-special-0fp.png)（单绝招 0 内力战斗：顶栏 `内 0/0` + 聚合暖纸虚线招 `内力0/20` + 点击一步内力引导）
   - [v106-4-combat-multi-specials-and-help.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v106-screenshots/v106-4-combat-multi-specials-and-help.png)（4 绝招 2×2 实/虚线清晰 + 战斗说明顶部绝招用法）
   - [v106-5-post-combat-progress-and-fp-hint.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v106-screenshots/v106-5-post-combat-progress-and-fp-hint.png)（战后结算 `武功进度（免耗潜能）` + 探索底行极简内力引导）
   - [v106-6-more-switch-and-update.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v106-screenshots/v106-6-more-switch-and-update.png)（游戏内「更多」页：含切换角色与共享检查更新，17px 零纵滚）
4. **编码卫生与 `/ws` 盘面**：Wave 3 全部 `11` 份变更/新增文件均为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji**；`/ws` 当前盘面为 `49/49 Sealed (0444)` + `1` Active（`20261231_v106_release_and_verify`），`ws.py doctor` `0 errors, 0 warnings`。

---

## 五、发布就绪清单与待签收动作

- [x] Wave 1 与 Wave 2 经 `pm-v106-director`、`cr-domain-v2`、`cr-engineering-v2` 三方独立审阅 `6/6` 首轮 `SIGN-OFF: PASS` 并封存（`49/49 Sealed 0444`）
- [x] Wave 3 全仓升版 `1.0.6`、`pnpm-lock.yaml` 与 `content/**` 0 改动、`SaveEnvelope v1` 与 4 槽旧档兼容、`CHANGELOG.md` 更新
- [x] WSL 全部 11 项发布门禁一次实跑全绿（`42/42` 文件 `248/248` 单测、`514` 场平衡、`code_gzip9 = 183,491 B <= 183,500 B`、`6/6` SRI、`dist-pwa/dist-cap` 含 `"1.0.6"` × 2、`VIEWPORT_SMOKE_OK`）
- [ ] **待签收（下一步）**：移交 `@pm-v106-director`、`@pm-checker` 与 `@cr-domain-v2` 开展 Wave 3 独立并发发布终审；三方签发 `SIGN-OFF: PASS` 并经 `@coordinator` 授权后，再封存 Wave 3（达成 `50/50 Sealed 0444`）、洁净提交、快进合入 `main`、打标 `v1.0.6`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages。
