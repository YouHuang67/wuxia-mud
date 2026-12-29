# 《武侠文字坛（wuxia-mud）》`v0.1.2` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20261229_v012_cr_gate`（统筹汇总：`pm-planner`）
> **工作分支**：`feat/v0.1.2-hero-ux-and-idle`（基线 `main` / `origin/main`：`6f2bc5770516f71da1b3dcca4d3a21f7a9509a78`，未执行 `git commit`/`git push`，未提前改 `package.json` 版本号）
> **验收结论**：**`PASS`**（Wave 1 + Wave 2 双高阶模型四份独立代码/视觉/安全 CR 全部 **`SIGN-OFF: PASS`**，残余 **`P0 = 0, P1 = 0, P2 = 0`**）

---

## 一、用户 3 项最终拍板与英雄坛本源三层架构落盘核验

1. **挂机不限制时长**：[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts) `offline_cap_sec` 放宽为 `.min(0)`，[balance.yaml](file:///D:/projects/wuxia-mud/content/core/balance.yaml) 置 `offline_cap_sec: 0` 且保持 `offline_advances_age: false`（冻结年岁不老死），[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts) 内置 10 年安全整数护栏（`315_360_000s`），前端全量显示 `不限时长 · 不增年岁`。
2. **门派充分参考原版**：[naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml) 仅删除 `sect_wanshou` 与 `sect_tianshi`，保留 6 大传统纯武侠门派 + 逍遥散人共 7 支，完整保留八卦门（男）与花间阁（女）传统门规及既有显示名。
3. **新增极简纯文字「江湖指南」页**：融入 `更多` 覆盖页（`SUB_TABS_UNDER_MORE`，严格 4 底栏零第 5 底栏、零图形），5 卡片纯文字简明涵盖资粮内伤、不限时持续周天、修炼休整分工、切磋 vs 决斗及本地卷宗/WXM1/检查更新，并与已封存 `v0.1.2` 设置页「版本与更新（检查更新 / 立即切换）」卡片完好共存。
4. **英雄坛本源回归与去过度发明**：回归经典 `0` 潜能 `[打坐冲关]` 与 `0` 潜能 `[演武练功]`，彻底裁撤 `grantSparMasteryInPlace`（切磋回归纯粹无损试招 + `preSpar` 4 出口精确回写快照 + 禁耗药 + `100%` 必成收手）。

---

## 二、双模型独立并发 CR 签收矩阵（4/4 PASS）

| 阶段 / `/ws` 任务 | 审查角色 | 报告产物 | 终审轮次与裁决 | 议题闭环 |
| :--- | :--- | :--- | :---: | :--- |
| Wave 1：`20261229_v012_engine_and_content` | `cr-domain`（Neon XHigh） | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v0.1.2/cr-domain-wave1.md)（`#369`） | Round 2 `SIGN-OFF: PASS` | `P0=0, P1=0, P2=0`（`W1-D1-01/02` CLOSED） |
| Wave 1：`20261229_v012_engine_and_content` | `cr-engineering`（Carbon High） | [cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v0.1.2/cr-engineering-wave1.md)（`#371`） | Round 2 `SIGN-OFF: PASS` | `P0=0, P1=0, P2=0`（协同 `#366` CLOSED） |
| Wave 2：`20261229_v012_web_ux_idle_help` | `cr-domain`（Neon XHigh） | [cr-domain-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v0.1.2/cr-domain-wave2.md)（`#380`） | Round 1 `SIGN-OFF: PASS` | `P0=0, P1=0`（非阻塞 `W2-D1-01` 已于 Round 2 顺手 CLOSED） |
| Wave 2：`20261229_v012_web_ux_idle_help` | `cr-engineering`（Carbon High） | [cr-engineering-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v0.1.2/cr-engineering-wave2.md)（`#386`） | Round 2 `SIGN-OFF: PASS` | `P0=0, P1=0, P2=0`（`W2-E1-01/E1-02/D1-01` 全部 CLOSED） |

---

## 三、全仓终审门禁实测汇总（来源：`#369 / #371 / #380 / #386` 独立复跑）

1. **内容包与静态编译**：`content:lint` & `content:build` PASS（`anping-demo.bundle.json`，`sha256=85ff1c8edfa232dd46bb6dc0726b66dd0770ef0e4081a4240831ea9504bfbe4c`；`skill_guiyuan_force` `idle_rate_bonus=0.15`；西街老水井纯风物+传闻）。
2. **全仓类型、Lint 与单元测试（`118/118` 全绿）**：
   - 4 包 `typecheck` & `eslint`：0 错误、0 警告；全仓改动 `0 any / 0 @ts-ignore`；`packages/engine/src/**` `0 Date.now / 0 Math.random`；
   - `@wuxia/content-schema`：`12/12` PASS；
   - `@wuxia/engine`：**`56/56` PASS**（v8 **Lines `86.65% >= 85%`**，Funcs `99.41%`，Branch `76.32%`；`SaveEnvelope v1` 旧档与旧 `offlineSession` 兼容、`ENGINE_VERSION='0.1.2'`、10 年安全整数护栏与模 `3600` 零漂移均实证通过）；
   - `@wuxia/cli-runner`：`5/5` PASS + `pnpm play:cli` 非交互冒烟 PASS；
   - `@wuxia/mobile-web`：**`8` 文件 `45/45` PASS**（含 `update-check 13/13`、`v012-ux-idle-help 8/8`、`vite-react-prune` 版本锁定与 `<ErrorBoundary>+<Suspense>` 生产态验证）。
3. **PWA 包体硬红线、React 19 裁剪安全、SRI 与 Capacitor 隔离**：
   - `build:pwa`：`dist-pwa/assets` GNU `gzip -9` = **`152,301 B < 153,600 B`**（`148.73 KiB < 150.00 KiB`，**安全余量 `+1,299 B`**；`index-BHulEnvc.js` `149,241 B` + `index-T3JUMYlk.css` `3,060 B`）；
   - `vite.config.ts`：`SUPPORTED_REACT_DOM_PRUNE_VERSION = '19.3.1'` + `replaceExact` 匹配次数强校验 + 异版安全降级，100% 保留 `ClassComponent / ErrorBoundary / Suspense / SuspenseList / Offscreen`，已在真实 Headless Chromium 生产包实跑验证 `LAZY_SUSPENSE_OK` + `PROD_ERROR_BOUNDARY_OK`；
   - `dist-pwa/sw.js`：**`5/5`** Precache 条目 `integrity:"sha256-..."` 逐字节核验 **`0` 误差**；
   - `build:cap`：严格 **`0` `sw.js`**。
4. **真机 `360×780@2x` 视觉、周天对抗探针与三主题 WCAG AA**：
   - 5 张最新真机截图（`v012-1-create`、`v012-2-explore-rest`、`v012-3-combat-fast`、`v012-4-skills`、`v012-5-help-settings`）经双高阶模型高分辨率目检全 PASS；
   - `test:viewport`（`17px / 21px`）：**`VIEWPORT_SMOKE_OK`** + `dist-pwa` E2E 走查 `consoleErrors=0, pageExceptions=0, graphicCount=0`；
   - `ZHOUTIAN-CR-01..04` 对抗探针 `12/12` PASS；`tokens.css` 三主题 `63/63` 组合 WCAG AA 实算全 `>= 4.5:1`（`paper 4.55 / night 4.95 / terminal 4.74`）。
5. **合规红线与仓库卫生**：
   - `check:cleanroom`：**`0/93` 违规**；`check:zero-graphics`：**`0/(5+60)` 违规**；
   - 全量改动 `0 BOM / 0 CRLF / 0 Emoji`、`NO_ORPHAN_PROCESSES`、未触碰 `package.json` / `pnpm-lock.yaml` / `.github` 及既有封存归档；
   - `/ws`：**`24/24 Sealed（0444）`**，`Active = 0`，`ws.py doctor` `0 errors, 0 warnings`，`BOARD.md is in sync.`。

---

## 四、发版前置备注（待用户确认后执行）

- 当前改动完整留存于 `feat/v0.1.2-hero-ux-and-idle` 工作树，`HEAD === main === origin/main === 6f2bc57`，未执行任何 `git commit` / `git push`；待用户验收并授权发版时，统一同步各 `package.json` 版本号至 `0.1.2` 与 `CHANGELOG.md`（使 `__APP_VERSION__` 注入 `0.1.2`）后提交合入 `main` 发布。
