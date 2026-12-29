# 《武侠文字坛（wuxia-mud）》`v0.2.0` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20261230_v020_cr_gate_and_release`（统筹汇总：`pm-planner`）
> **工作分支**：`feat/v0.2.0-plain-ux-and-anping-town`（基线 `main` / `origin/main`：`83aca67`；当前为发布前冻结预检态，尚未执行 `git commit` / `git push` / `git tag`）
> **验收结论**：**`PASS`**（Wave 1 + Wave 2 + Wave 3 双高阶模型 6 份独立代码 / 内容 / 视觉 / 工程 CR 全部 **`SIGN-OFF: PASS`**，残余 **`P0 = 0, P1 = 0`**；全仓升版 `0.2.0` 与 CI 门禁固化后 WSL 全套 8 项门禁一次复跑全绿）

---

## 一、`v0.2.0` 核心交付板块闭环核验

1. **全 6 屏 UI 与引擎大白话化改造**：全面清零「打坐冲关 / 蓄力冲关 / 激发槽位 / 潜能凝气 / 束脩 / 卷宗 / 周天运转 / 不增年岁」等晦涩术语，统一为「打坐修内 / 一键恢复 / 当前装配 / 学费 / 道德 / 临时存放 / 自动存档 / 挂机收益 / 免费自练 / 潜能速练」；探索页顶栏新增纯数据驱动（零内容 ID 硬编码）的 1 行「下一步建议」，武学页无功不显倍率切换并提供房内直达师长按钮，5 卡片大白话「江湖指南」与 `settings-version-card` 全量保留。
2. **一键自动配招 + 托管自动战斗（`#394` 5 锁闭环）**：武学页接入 `AUTO_EQUIP_BEST`（`自动配招`），战斗底栏接入首行 `自动`（`COMBAT_AUTO_TURN`）与单行 `暂停手操`；严守临时 `fpPlusOverride`（不污染持久 `player.fpPlus`、`preSpar` 同步复原）、多段绝招 `fp_cost + hits * fpPlus` 预算保底蓝、零作弊视角、切后台 / 切页签 / 危血 / 连续免回合循环全生命周期 `stopAutoCombat()` 熔断。
3. **秒级可见挂机潜能 + 真实时间计岁（`1 周 = 100 岁`）+ 完整三分支驻颜公式**：解耦基础挂机产出（`360/120/24`）并实现主面板 1 秒纯只读内存潜能预览（0 `step()` / 0 IDB 写风暴）及微操作不吃 `carry` 余数；真实时间唯一在 `RESOLVE_IDLE` 以 `$O(1)$` 整除 `6,048 秒/+1 岁` 计岁；`computeApparentAge(age, r)` 完整落实三分支连续公式（`r >= 43` 锁死青春 `Math.min(age, 22 + (49 - r))`、`r = 1..42` 平滑减缓衰老）。
4. **高境 / 碾压对手「境界迷雾」（`#410/#411/#412`）**：`resolvePerceivedNpcRealm(player, npc, reg)` 统一收口房间摘要、NPC 抽屉、战斗顶栏（[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx)）与 CLI 渲染，按「5 境代差 ∪ 碾压战力比（带 `realmGap >= 2` 防误判与卸械眼界保底）」输出 `看不透深浅 / 不可估量`（零碰撞 50 阶称号 `#47 深藏不露 / #48 深不可测`），零真值泄露，仅对强敌生死决斗挂 400ms 二次确认，切磋零弹窗直通。
5. **完整 12 节点安平古镇（`wuxia-world`）+ 商店 / 7 折当铺 + 3 奇遇 + 旧档自愈**：
   - [content/bundles.yaml](file:///D:/projects/wuxia-mud/content/bundles.yaml) 严格隔离冻结夹具 `anping-demo`（比特级零改动）与 12 节点 / 15 NPC / 13 武学 / 28 物品 / 15 对话的 `wuxia-world`（含 8 门基础功、`tuition_mode: per_level`、商店 `×1/×5` 买入、7 折当铺屏蔽装备件与信物、王阿婆义工与南郊垂钓 `random_branch` + 确定性 `virtualTimeSec` 冷却、3 条可乱序结项连环奇遇）；
   - 老档 5 个核心 ID 完整保留，配合 `SaveEnvelope v1` SHA-256 校验序保护与 5 面 `reconcileStateWithRegistry()` 实现 `v0.1.2 -> v0.2.0` 零毁档迁移；
   - Vite 虚拟模块 `virtual:wuxia-world-url` 外置 `dist-pwa/content/wuxia-world.<hash12>.json`（零 Zod 泄露）并接入 `<link rel="preload">` 与 Workbox `6/6` `sha256` SRI；[scripts/check-pwa-artifacts.mjs](file:///D:/projects/wuxia-mud/scripts/check-pwa-artifacts.mjs) 已固化入 [.github/workflows/deploy.yml](file:///D:/projects/wuxia-mud/.github/workflows/deploy.yml)。

---

## 二、Wave 1–3 双模型独立并发 CR 签收矩阵（6/6 PASS）

| 阶段 / `/ws` 任务 | 审查角色 | 报告产物 | 终审轮次与裁决 | 议题闭环 |
| :--- | :--- | :--- | :---: | :--- |
| Wave 1：`20261229_v020_schema_engine_cli` | `cr-domain`（Neon XHigh） | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v0.2.0/cr-domain-wave1.md)（`#417`） | Round 2 `SIGN-OFF: PASS` | `P0=0, P1=0, P2=0`（对抗探针 `10/10 PASS`） |
| Wave 1：`20261229_v020_schema_engine_cli` | `cr-engineering`（Carbon High） | [cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v0.2.0/cr-engineering-wave1.md)（`#418`） | Round 2 `SIGN-OFF: PASS` | `P0=0, P1=0, P2=0`（9 门禁全绿） |
| Wave 2：`20261229_v020_content_anping_town` | `cr-domain`（Neon XHigh） | [cr-domain-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v0.2.0/cr-domain-wave2.md)（`#429`） | Round 2 `SIGN-OFF: PASS` | `P0=0, P1=0, P2=1`（非阻断备忘） |
| Wave 2：`20261229_v020_content_anping_town` | `cr-engineering`（Carbon High） | [cr-engineering-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v0.2.0/cr-engineering-wave2.md)（`#430`） | Round 2 `SIGN-OFF: PASS` | `P0=0, P1=0`（`FROZEN_DIFF=0`） |
| Wave 3：`20261229_v020_web_plain_ux_auto_shop` | `cr-domain`（Neon XHigh） | [cr-domain-wave3.md](file:///D:/projects/wuxia-mud/docs/reviews/v0.2.0/cr-domain-wave3.md)（`#438`） | Round 1 `SIGN-OFF: PASS` | `P0=0, P1=0, P2=1`（6 张真机截图实看通过） |
| Wave 3：`20261229_v020_web_plain_ux_auto_shop` | `cr-engineering`（Carbon High） | [cr-engineering-wave3.md](file:///D:/projects/wuxia-mud/docs/reviews/v0.2.0/cr-engineering-wave3.md)（`#439`） | Round 1 `SIGN-OFF: PASS` | `P0=0, P1=0`（包体 / SRI / 视口全过） |

---

## 三、`v0.2.0` 升版后全仓终审门禁实测汇总（WSL 一手复跑）

全部 5 份 `package.json`（根 + 4 子包）已同步升版为 `"0.2.0"`，与 `ENGINE_VERSION = '0.2.0'` 及产物体内 `__APP_VERSION__ = "0.2.0"` 完全一致：

1. **多目标内容编译（`content:lint` & `content:build`）**：
   - `anping-demo`：`nodes=3, npcs=2, skills=8, items=6, dialogues=2`，`sha256=9a356704a90a3ed8988cb0eeeb31a0579fde4d2521ef63366c52f83e7340320b`（冻结夹具比特级不变）；
   - `wuxia-world`：`nodes=12, npcs=15, skills=13, items=28, dialogues=15`，`sha256=a212aada7d714912594b728be973bb9ac1eff24da6c7703bfd5633c189a1cb83`。
2. **全仓类型检查、ESLint 与单元测试（`23/23` 文件、`149/149` 用例全绿）**：
   - `pnpm -r typecheck`（4/4 包）：PASS，0 错误；
   - `pnpm lint`（`eslint .`，含 `scripts/check-pwa-artifacts.mjs`）& `pnpm -r lint`：PASS，0 错误、0 警告；
   - `@wuxia/content-schema`：`2` 文件 `17/17` PASS；
   - `@wuxia/engine`：**`10` 文件 `75/75` PASS**（`test:coverage`：**Lines `87.46% >= 85%`**、Stmts `87.46%`、Branch `76.72%`、Funcs `99.48%`）；
   - `@wuxia/cli-runner`：`2` 文件 `6/6` PASS + `play:cli` 默认 `anping-demo` 与 `--bundle world` 双模式非交互冒烟均 PASS；
   - `@wuxia/mobile-web`：**`9` 文件 `51/51` PASS**。
3. **PWA 双包体预算、`6/6` `sha256` SRI、Capacitor 隔离与 CI 脚本实测**：
   - `build:pwa` + `node scripts/check-pwa-artifacts.mjs --pwa`：
     - Node `zlib(level=9)`：`code_gzip9 = 152,868 B < 153,600 B`（`index-BqYZMcX_.js = 149,779 B` + `index-B5p_Bpc-.css = 3,089 B`）；`world_gzip9 = 29,876 B <= 61,440 B`（`wuxia-world.45a05735fcc1.json`）；`zod_leaks = 0`；`APP_VERSION_IN_JS = 0.2.0_OK`；
     - WSL GNU `gzip -9` 交叉验算：`js = 149,151 B` + `css = 3,115 B` = **`152,266 B`（`148.70 KiB < 150 KiB`，余量 `+1,334 B`）**；`world = 29,493 B`（`28.80 KiB <= 60 KiB`）；
     - `dist-pwa/sw.js` Workbox 预缓存：**`6/6` `sha256` SRI 逐文件比对 `0` mismatch**；
   - `build:cap` + `node scripts/check-pwa-artifacts.mjs --cap`：严格 **`sw_files = 0`**，`total_files = 5`，外置世界包完整落盘。
4. **真机 `360×780 @ 2x` 视口冒烟（`test:viewport`）与 6 张真机截图路径**：
   - `VIEWPORT_SMOKE_OK`：`worldBundleRequests = 1`（preload 精确命中零双发）、`wuFog.realmText = "不可估量（实力悬殊，远非敌手）"`、`map17/21` `gridWidth = 210 / cellCount = 126 / gridOverflow = false`、`settings21.wxm1Length = 1364`、`help21.cardCount = 5`、`combatDeck21.hasAutoBtn = true`、`consoleErrors = 0`、`pageExceptions = 0`、`graphicCount = 0`；
   - 6 张 `360×780 @ 2x` 真机实拍截图（已由 `@cr-domain`、`@cr-engineering`、`@coordinator` 逐张高分目检通过）：
     1. [v020-1-create.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v020-screenshots/v020-1-create.png)（大白话创角页）
     2. [v020-2-explore-rest.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v020-screenshots/v020-2-explore-rest.png)（探索主舞台 + 1 行下一步建议 + 休整抽屉「打坐修内」）
     3. [v020-3-map-12nodes.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v020-screenshots/v020-3-map-12nodes.png)（12 节点完整安平古镇 14 列纯文字舆图）
     4. [v020-4-npc-shop-fog.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v020-screenshots/v020-4-npc-shop-fog.png)（NPC 抽屉：境界迷雾 / 买卖货架 / 7 折当铺）
     5. [v020-5-combat-auto.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v020-screenshots/v020-5-combat-auto.png)（自动战斗与单行暂停手操 + 顶栏境界迷雾）
     6. [v020-6-skills-help.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v020-screenshots/v020-6-skills-help.png)（武学页自动配招 / 隐藏无用倍率钮 / 直达师长 + 人物驻颜 / 新版帮助）
5. **合规红线、文件卫生与 `/ws` 盘面**：
   - `check:cleanroom`：`105` files，`0` violations；`check:zero-graphics`：`5` manifests + `68` files，`0` violations；
   - Wave 4 全量变更文件 `0 BOM / 0 CRLF`，`git status` 洁净无临时草稿、无未忽略大产物；
   - `/ws` 当前盘面：`27/27 Sealed (0444)` + `1` Active (`20261230_v020_cr_gate_and_release` `open`, handed off → `pm-checker,cr-engineering`)，`ws.py doctor` `0 errors, 0 warnings`，`BOARD.md is in sync.`。

---

## 四、发布前待签收动作

- 移交 `@pm-checker` 与 `@cr-engineering` 做 Wave 4 独立并发终审；双双签发 `PASS` 并经 `@coordinator` 授权后，再封存 `20261230_v020_cr_gate_and_release`（达成 `28/28 Sealed 0444`），合入 `main`、打标 `v0.2.0`、推送 `origin main --tags` 并核验 GitHub Actions `deploy.yml` 与 GitHub Pages 线上实态。
