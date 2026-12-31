# 《武侠文字坛（wuxia-mud）》`v1.0.10` 单波术语统一与发布冻结验收汇总报告

> **验收任务**：`/ws` `20270101_v1010_force_terminology_and_release`（单波实现 + 升版 + 验收汇总：`release-v101-mgr`）
> **工作分支**：`feat/v1.0.10-force-terminology-clarity`（基线 `main` / `origin/main`：`bb5ef03` / `v1.0.9`；当前为发布前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（全仓引擎、前端及完整 `wuxia-world` 六派 49 武学 / 59 NPC / 59 对话 / 82 物品 / 44 节点清零全部 `心法` 与 `周天` 术语混淆，100% 守住 `anping-demo.bundle.json` 字节级冻结，WSL 全部 11+ 项发布门禁实跑全绿）

---

## 一、`v1.0.10` 全仓术语清扫与核心交付汇总

### 1.1 引擎与前端面向玩家文案清零（`心法 = 0`, `周天 = 0`）

彻底消除历史文案中混用「心法 / 内功心法 / 周天」与界面「武学 → 门派 → 内功」不一致造成的玩家困惑，零改动任何 `.span-*` 样式类名或 `data-testid`：

1. **引擎 4 份核心文件（13 处玩家提示 + 1 处注释）**：
   - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)（`L2639`）：`装配内功心法` -> `装配门派内功`；
   - [cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts)（`L455, 481, 870, 872`）：`一门内功心法（仅学基本内功无法打坐）` -> `门派/武馆内功（仅基本内功不能打坐）`；`当前所配心法极限 / 借此心法` -> `当前所配内功极限 / 借此内功`；`装配内功心法` -> `装配门派内功`；
   - [effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts)（`L566`）：`装配内功心法` -> `装配门派内功`；
   - [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)（`L307, 1495, 1614, 1633, 1660, 2229, 2234, 2238`）：全量对齐 `门派内功` / `门派/武馆内功（仅基本内功不能打坐）` / `当前所配内功极限` / `借此内功`，注释 `周天速率` -> `挂机修内速率`。
2. **前端《玩法指南》第 3 卡（[VersionUpdateBar.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/VersionUpdateBar.tsx) `L191`）**：
   - 「怎么开内力」一语点明：`「武学」装门派/武馆内功（仅基本内功不能打坐），「休整→打坐修内」一键冲满`，与引擎提示词 100% 呼应。

### 1.2 全江湖内容包 `wuxia-world` 无疏漏核查与 `anping-demo` 字节冻结隔离

对全部 **6 大门派（玄真观、八卦门、凌雪剑派、花间阁、赤莲教、玄影门）+ 安平武馆 + 逍遥散人** 共 **49 武学 / 59 NPC / 59 对话 / 82 物品 / 44 节点** 逐项扫描审计并清零：

| 归属 / 文件 | 命中对象 | 改动前 | 改动后 |
| :--- | :--- | :--- | :--- |
| 安平武馆（[anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml)） | `skill_guiyuan_force`（归元吐纳功） | `入门内家心法`（共享自 `core/basic-skills.yaml`） | 通过新增编译期 `skill_patches` 仅对 `wuxia-world` 覆写为 `入门内功`（`anping-demo` 0 改动） |
| 安平武馆（[anping_town/dialogues.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/dialogues.yaml) `L232`） | `dlg_wu_instructor`（吴教头） | `入门心法与剑招` | `入门内功与剑招` |
| 玄真观（[pack2_sects/skills.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml) `L166`） | `skill_xuanzhen_liangyi_force`（两仪归元功） | `玄真观正宗内家心法…周天运转极快` | `玄真观正宗门派内功…挂机修内极快` |
| 玄真观（[pack2_sects/dialogues.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/dialogues.yaml) `L425`） | `dlg_p2_yuntai_xuanwei`（玄微真人） | `轻功与心法` | `轻功与内功` |
| 玄真观（[pack2_sects/map_yuntai.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/map_yuntai.yaml) `L84`） | `yuntai_hall`（两仪正殿） | `两仪柔拳…的无上心法` | `两仪柔拳…的无上拳理` |
| 八卦门（[pack2_sects/skills.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml) `L367`） | `skill_bagua_zhenyue_force`（镇岳吐纳功） | `稳固周天运转` | `挂机修内稳固` |
| 凌雪剑派 / 逍遥散人 | 全派武学/NPC/对话/物品 | 已全量逐项复核：0 处 `心法` / `周天`，槽位与前置一致 | 无概念错配，保持零冗余改动 |
| 花间阁（[pack3_jianghu_finale/skills.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/skills.yaml) `L121`） | `skill_huajian_fanghua_force`（芳华养气诀） | `花间阁正宗内家养气心法…周天运转极快` | `花间阁正宗养气内功…挂机修内极快` |
| 花间阁（[pack3_jianghu_finale/dialogues_sects.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_sects.yaml) `L37, L161`） | `dlg_p3_huajian_meipopo`（梅婆婆）与注释 | `驻颜心法` / 注释 `心法` | `养气内功` / 注释 `内功` |
| 赤莲教（[pack3_jianghu_finale/npcs.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/npcs.yaml) `L605`） | `npc_p3_chilian_tangzhu`（赤莲堂主） | `护元心法` | `护元内功` |
| 玄影门（[pack3_jianghu_finale/skills.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/skills.yaml) `L488` & [npcs.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/npcs.yaml) `L976`） | `skill_xuanying_cangming_force`（沧溟潜息功）与 `npc_p3_xuanying_shen_moyi`（沈墨衣） | `海岛潜息心法` / `潜息心法` | `海岛潜息内功` / `潜息内功` |

- **架构说明（`skill_patches` 隔离机制）**：因 `skill_guiyuan_force` 定义于 `content/core/basic-skills.yaml` 且由 `anping-demo` 与 `wuxia-world` 共享，本次在构建期专用的 `@wuxia/content-schema`（[types.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts)、[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts)、[cli.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts)，不进入前端产物体、`code_gzip9` 增量 `0 B`）扩展了可选的 `skill_patches`（按 `skill_id` 校验防悬空引用），令 `wuxia-world.bundle.json` 彻底清零 `心法 / 周天` 的同时，严格保住 `packages/content-schema/dist/anping-demo.bundle.json` **字节级 0 改动**。
- **全 49 门武学槽位与前置自洽核验**：全部 9 门基础武学 `is_basic=true, required_basic=null`；全部 8 门非基础内功 `slot_category=force, required_basic=basic_force`；全部 3 门被动经义（`嗜血劲` / `驻颜清心录` / `赤莲侠义录`）`slot_category=knowledge, required_basic=null`；全部拳脚/轻功/兵刃武学与 `required_basic` 100% 匹配，全部绝招 0 处 `心法 / 周天`。

### 1.3 全量防回归测试、升版 `1.0.10` 与永久交接文档同步

- 新增 [v1010-force-terminology-guard.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v1010-force-terminology-guard.test.ts)（`2/2`），覆盖 `packages/engine/src`、`apps/mobile-web/src` 与 `wuxia-world.bundle.json` 全量 `心法 = 0 / 周天 = 0` 及 49 武学槽位前置校验；更新 [v103-human-clarity-and-safety.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v103-human-clarity-and-safety.test.ts) 禁用词表（移除旧禁词 `门派内功`，永久禁词新增 `内功心法 / 心法 / 周天`）及受影响的 4 份文案断言测试；
- 5 份 `package.json`、`packages/engine/src/save.ts`（`ENGINE_VERSION = '1.0.10'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变）与 3 份引擎版本单测断言同步升至 `1.0.10`；
- 同步更新 [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)（`## [1.0.10] - 2027-01-01`）、[README.md](file:///D:/projects/wuxia-mud/README.md) 与 [docs/DEVELOPMENT.md](file:///D:/projects/wuxia-mud/docs/DEVELOPMENT.md)。

---

## 二、`v1.0.10` WSL 全量发布门禁一手实测记录

全部门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`）在最终 `v1.0.10` 工作树上逐项实跑通过（退出码均为 `0`）：

| # | 门禁命令 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 0 | `content:lint` & `content:build` & 字节冻结核查 | **`[CONTENT-LINT-OK]` & `[CONTENT-BUILD-OK]`**：`anping-demo` 保持 `SHA-256 = BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff，`hash=9a356704a90a`）；`wuxia-world`（`44/59/49/82/59`, `hash=b091a0d02700`）实测 **`心法 = 0`、`周天 = 0`** | PASS |
| 1 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| 2 | `wsl-pnpm.sh lint` & `wsl-pnpm.sh -r lint` | 根 `eslint .` 与 `4/4` 包均 0 errors、0 warnings | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`47/47` 测试文件、`268/268` 用例全绿**：`content-schema` `5/30`、`engine` `21/139`（含新增 `v1010-force-terminology-guard.test.ts` `2/2`）、`cli-runner` `3/7`、`mobile-web` `18/92` | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：总计 **`610` 场、`draws=0 (0.00%)`、`anomalies=0`**（含 `Gate-M5E` 跨派满配宗师 96 场），识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `157` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `96` 份源码/内容文件，**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` | Vite `6.4.6` 生产构建完成（`54` modules，`9.38s`），产出 `dist-pwa/assets/index-Dhg2mrTU.js`（raw `519,003 B`）、`index-CV_5ryib.css`（raw `17,296 B`）、`content/wuxia-world.f26559f199e5.json`（raw `474,233 B`）、Workbox `sw.js`（`6` 条预缓存，`988.05 KiB`），时间戳 `2027-01-01 01:25:14 +0800` | PASS |
| 8 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` | Capacitor 无 SW 构建完成（`4.19s`），产出共 `5` 份文件 | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 184,162 B < 184,320 B`**（`index-Dhg2mrTU.js = 180,043 B` + `index-CV_5ryib.css = 4,119 B`，低于 `180 KiB` 硬上限 **`158 B`**）、`world_gzip9 = 104,902 B <= 262,144 B`（`wuxia-world.f26559f199e5.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 183,013 B`（JS `178,887 B` + CSS `4,126 B`，余量 **`+1,307 B`**）、`world = 104,006 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 10 | 产物体 `"1.0.10"` 与 `0 心法/周天` 核查 | `dist-pwa/assets/index-Dhg2mrTU.js` 与 `dist-cap/assets/index-Dhg2mrTU.js` 均实核包含 **`"1.0.10"` × 2**、**`"1.0.9"` × 0**、**`心法` × 0**、**`周天` × 0** | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`learnDrawer17.potLineText = "向师父学武（实战经验 50 · 潜能 100 · 已学 0/50 门）"`、`help21.cardCount=6`、`moreTop17.zeroVerticalScroll=true`、`combatDeck21` 全绿、全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |

---

## 三、版本一致性、旧档兼容、编码卫生与 `/ws` 盘面核查

1. **版本单一真源与冻结资产零漂移**：5 份 `package.json` = `"1.0.10"`、`save.ts` `ENGINE_VERSION = '1.0.10'`、双目标产物体内 `"1.0.10"` × 2（`"1.0.9"` = `0`）；`git diff -- pnpm-lock.yaml content/core content/packs/anping_demo packages/content-schema/dist/anping-demo.bundle.json` 严格为空（`0` 改动）。
2. **`SaveEnvelope v1` 与 4 槽旧档 100% 向后兼容（`0.1.2 ~ 1.0.9`）**：`CURRENT_SAVE_SCHEMA_VERSION` 维持 `1`，本次仅调整玩家文案与编译期 `skill_patches`，存档结构与 `WXM1` 协议零侵入。
3. **编码卫生与 `/ws` 盘面**：本次全部变更/新增文件均实核 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji**；`/ws` 当前盘面为 `58/58 Sealed (0444)` + `1` Active（`20270101_v1010_force_terminology_and_release`，`pending_review`），`ws.py doctor` `0 errors, 0 warnings`，`BOARD.md` 同步。

---

## 四、发布就绪清单与待签收动作

- [x] 全仓引擎/前端/完整 `wuxia-world`（6 大门派 + 武馆 + 散人，49 武学 / 59 NPC / 59 对话 / 82 物品 / 44 节点）清零 `心法` 与 `周天`，49 武学槽位前置 100% 一致，`anping-demo.bundle.json` 字节级零变化
- [x] 全量防回归守卫测试、升版 `1.0.10`、`CHANGELOG.md`、`README.md` 与 `docs/DEVELOPMENT.md` 同步完成
- [x] WSL 全部 11+ 项发布门禁实跑全绿（`47/47` 文件 `268/268` 单测、`610` 场平衡、`code_gzip9 = 184,162 B < 184,320 B`、`6/6` SRI、`dist-pwa/dist-cap` 命中 `"1.0.10"` × 2 及 `心法=0/周天=0`、`VIEWPORT_SMOKE_OK`）
- [ ] **待签收（下一步）**：移交 `@cr-domain-v2` 与 `@pm-checker` 开展双模型独立并发终审；双双签发 `SIGN-OFF: PASS` 并经 `@coordinator` 授权后，再封存任务（达成 `59/59 Sealed 0444`）、洁净提交、快进合入 `main`、打标 `v1.0.10`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages `6/6` SRI。
