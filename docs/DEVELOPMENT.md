# `wuxia-mud` 开发者与 Agent 快速接手手册（60 秒上手）

本文档为 `wuxia-mud`（武侠文字坛）权威工程基线、红线备忘、门禁命令与发版接手手册。新会话或新 Agent 接手时先读本文档，即可直接开展架构评审、开发验证与发布。

---

## 一、当前已上线基线（`v1.1.6`）

- **主干与线上状态**：
  - Git 主干：`main === origin/main === tag v1.1.6`（按十进制规范由 `1.1.5` 递增至 `1.1.6`，落地 24 流派动态悬赏真决斗 [县衙飞锚 / 7 室外快缉 / 5 环连缉 / 正邪对称 `+15%` / `2.5万` 封顶 / 保留 `* 18` 基准 / 切磋 `0` 银两 / 豁免切磋试探弹窗]、中原驿道沈少游 4 档护镖遇劫直战与兼营七折当铺 [有可当物置顶货架之上、剑炉缺银 2 步直达]、全 29 传闻/悬赏/地标统一纯文字 BFS+轻功地图指引与罗盘 `.cp-n` 角标、战斗 12 枚克制虚线态势签 [`font-weight: 400` + 三态单侧保持防抖 + 三路单一真源解封 `回稳`/`寒毒`/区分 `自滞`/`定身` + `<=4`/`<=3` 防折行上限] 及 Step 0 `world_copy` [242 条] 安全瘦身 [反低于 `v1.1.5` `-527 B`]）
  - 线上环境：<https://youhuang67.github.io/wuxia-mud/>（GitHub Pages + Workbox 离线预缓存 `sw.js` `6/6` 条目 SHA-256 SRI 实测一致）
  - `/ws` 工作板：`v1.1.6` 封版后达成 `80/80` 历史任务全部 `sealed`（只读 `0444`），`Active = 0`，`doctor` `0 errors, 0 warnings`
- **4 包 Monorepo 与目录职责**：
  1. `packages/content-schema`（`@wuxia/content-schema`）：Zod L1 结构校验 + L2a 跨引用/反死锁/纯正武侠门禁（`strictPureWuxiaGates`、含 `RISK-CBT-02/04` 绝招安全校验、`skill_patches.add_actives` / `ui_guide` / 紧凑 15 键 `combat_prose` [含 12 枚 `pt` 态势签] / `world_copy` [6 段 242 条] / `bounty_pool` [24 流派 + 4 兵刃] / `rumor_guides` [29 条传闻] 条件合并与零空白/零数字/零 Emoji/占位符门禁，零 `.default(...)` 保 `anping-demo` 0 diff）、`createContentRegistry` 与编译产物 `dist/wuxia-world.bundle.json`、`dist/anping-demo.bundle.json`。
  2. `packages/engine`（`@wuxia/engine`）：**零 DOM / React / Node 依赖**的纯 TypeScript 确定性状态机（`step(state, command, registry)`）、原生 `TextEncoder`/`TextDecoder({ fatal: true, ignoreBOM: true })`、32 位确定性 PRNG、连续离线挂机（`mod-3600` 零漂移定点累加、最高已学连续 `r_eff`、克制盘缠 `36*(1+0.3r+0.015r^2)` 与双闸 `2.50/2.95`）、博采众长单真源 `computeCrossSectMastery` 与同系 `+35%` 追赶、累计有效总伤害/回合拉扯受击与二次锚定战斗武功进度结算、24 流派动态悬赏真决斗（`ceil(2*eff/3)` 恒等拆分 / 7 室外快缉 / 5 环连缉 / 正邪对称 `+15%` / `25,000` 封顶）、统一只读 BFS + 轻功地图指引（`navigation.ts`：`planTravelRoute` / `selectMapGuidance` / `selectQuickLandmarks`）、纯文字武侠战斗爽感叙事引擎与 `CombatFrameSnapshot.pt` 三态单侧保持态势签、四维/装备重铸/战斗绝招与 `RISK-CBT-01..08` 状态防护、6 阶段确定性智能自动战斗（`auto.ts`）、纯数据四档品阶与全静态排序、切磋胜师出师状态机（`flag_grad_cur`）、`SaveEnvelope v1` 与 `WXM1` 压缩存档码、`PureTextFormatter`。
  3. `apps/cli-runner`（`@wuxia/cli-runner`）：Node 纯文字终端运行器（支持双分支 `[stamp]` 态势印章渲染、纯自益 0 段架势 2 拍输出与 `anping-demo` 完整可读中文兜底）与多流派通关/结局确定性剧本回归测试。
  4. `apps/mobile-web`（`@wuxia/mobile-web`）：React 19 + Vite + 原生 `useSyncExternalStore`（`makeStore`）+ Tailwind 纯文字竖屏单手 PWA，IndexedDB 主备双缓冲四槽独立角色存档（`auto` + `slot_1..slot_3`）、三主题 WCAG AA 关键文字差异化排版、方案 A 真·零条素笺双联精简卡与双层克制战斗状态签（单一真源 `collectCombatStatusItems` + 纯内存 `lastPt` 归并 + 实线机械签 vs 虚线 `400` 态势签 + `<=4`/`<=3` 防折行上限 + `combat_help` 释义与体魄速览）、统一纯文字探索单行 `.gd-bar` + 罗盘 `.cp-n` 保角标 + 到房 NPC 高亮 + 地图 `常用地标` 置顶 + 沈少游典当置顶与剑炉缺银 2 步直达、四档品阶与 YAML `ss` 流派特长、`[新]` 标识多标签防回滚、2×2 绝招防截断战斗底栏与后台主动热更新提示。
  5. `content/`：YAML 真相源——`content/core/`（定名、平衡常量、50 档评价、公共基础武学与通用物品）+ `content/packs/`（`anping_demo` 冻结基线 + `pack1_anping_full` + `pack2_sects` + `pack3_jianghu_finale`；仅对 `wuxia-world` 合编为 `44` 节点 / `63` NPC / `49` 武学 / `52` 招绝招 / `84` 物品 / `59` 对话 / `24` 流派悬赏池 / `29` 条传闻指引 / `15` 键 `combat_prose` + `242` 条 `world_copy` / 六大门派 + 逍遥散人 / `5` 结局）。
  6. `scripts/`：`wsl-pnpm.sh` 单轨工具链封装、`check-balance.mjs`（`878` 场确定性对局平衡门禁：原 `786` 场含 `Gate-M5E` `192` 场与 `Gate-M6A` `80` 场 + 新增 `Gate-M5F` 4 档悬赏与 4 档护镖 `92` 场）、`check-pwa-artifacts.mjs`（PWA 预缓存与双包体 gzip 硬门禁）、`check-cleanroom.mjs`、`check-zero-graphics.mjs`。
  7. `docs/`：`DEVELOPMENT.md`（本手册）、`plans/`（各版本设计规格书、数据详表与总控台账）、`research/`（机制调研）、`reviews/`（历次独立工程、领域、审美、对抗 CR 与终审验收报告）。
  8. `workspace/`：`/ws` 单项目隔离任务板（`tasks/*.json` 为单真相源，`BOARD.md` 自动生成；严禁提交运行态 `.lock` / `tmp`）。
- **门禁量化基线（`v1.1.6` 升版后实测值）**：
  - 单元测试：**`63 / 63` 文件，`391 / 391` 用例全绿**（`content-schema` `6/33`、`engine` `29/222`、`cli-runner` `4/9`、`mobile-web` `24/127`）
  - 数值平衡：**`878 / 878` 场确定性闭式指标与实战模拟全绿**（原 `Gate-M6 Aggregate` `786/0/0` + 新增 `Gate-M5F` 悬赏/护镖 `92/0/0`，含满级 `235.8万` vs 大镖 `100% / 7.6合`，`draws = 0`, `anomalies = 0`）
  - 视觉与视口：**`8` 张 `360×780 @ 2x` 三主题（宣纸/夜墨/古屏）真实 `dist-pwa` 高清实拍图逐帧像素通过** + `test:viewport` **`VIEWPORT_SMOKE_OK`**（`barCount = 0`, `headerHeight = 116 <= 210`, `anchorCount = 10`, `landmarksAboveFly = true`, `hasRingText = true`, `scrollWidth = 360`, `consoleErrors = 0`, `pageExceptions = 0`, `graphicCount = 0`）
  - 代码包体（`code_gzip9`）：**`183,564 B / 184,320 B`（`180 KiB` 硬上限，JS `179,066 B` + CSS `4,498 B`，较 `v1.1.5` `184,091 B` 逆势净降 `-527 B`，当前余量 `+756 B`；GNU `gzip -9 = 183,010 B`）**
  - 世界数据包体（`world_gzip9`）：**`123,985 B / 262,144 B`（`256 KiB` 硬上限，当前余量 `+138,159 B` / `134.92 KiB`；GNU `gzip -9 = 122,742 B`）**

---

## 二、不可违背的工程红线与踩坑备忘

### 1. 纯正传统武侠与绝对零图形（Zero-Graphics / Zero-Emoji）
- **题材红线**：严禁混入仙侠/修真/玄幻/西幻词藻（如筑基、金丹、灵根、神识、法宝、魔法值等）；无饥饿/口渴生存惩罚机制（`consumeSurvival` 仅驱动自然气血内力调息与节奏时钟，不扣饱食饮水）。
- **零图形红线**：严禁引入 `<svg>`、`<canvas>`、`<img>`、图标字体、外部图片或任何 Emoji 字符（含源码、YAML 文案、测试与 Markdown 文档）；`check:zero-graphics` 会全仓扫描阻断。

### 2. `code_gzip9 < 184,320 B` 极紧预算与包体守卫（头号工程风险）
- `scripts/check-pwa-artifacts.mjs` 将前端 JS + CSS 的 `gzip -9` 总和严格卡死在 **`184,320 B`（`180 KiB`）**，而 `wuxia-world.<hash>.json` 独立计入 `world_gzip9`（上限 `262,144 B`，当前尚余 **`134.92 KiB` / `+138,159 B`**）。
- **开发铁律**：
  1. 凡能用现有条件/效果 AST（`flag`、`var`、`sect`、`teacher`、`skill`、`stat`、`npc_defeated`、`cooldown_ready`）或补丁元数据（如 `ui_guide` / `combat_prose` / `world_copy` / `bounty_pool` / `rumor_guides` / `skill_patches`）在 `content/**` YAML 表达的逻辑与文案，**一律放进 YAML（占 `code_gzip9` 0 B）**，不在 TS 代码里硬编码分支或长文案（并严禁对新 schema 字段使用 `.default(...)`，保证 `anping-demo` 0 diff 与可读短兜底）；
  2. `scripts/check-balance.mjs` 与 `packages/*/tests/**` 仅在开发/CI 运行，**不计入 `code_gzip9`**，可放心写详尽回归测试；
  3. `v1.1.6` 通过 Step 0 `world_copy` 安全外置（242 条）与纯等价结构精简，在交付完整 24 流派悬赏、4 档护镖、全 29 传闻 BFS 地图指引与 12 枚战斗虚线态势签后，实测 **`code_gzip9 = 183,564 B <= 183,800 B <= 184,120 B < 184,320 B`**（较 `v1.1.5` 逆势净降 **`-527 B`**，距 180 KiB 硬红线余 **`+756 B`**）；后续版本若需新增前端/引擎逻辑，务必优先走 YAML 数据化并同步做纯等价结构去重，严禁突破 `184,320 B` 或魔改 `vite.config.ts`。
- **高危踩坑警告（历史 P1 教训 `[V107-W1-E1-01]`）**：
  - **严禁为了省字节擅自缩写 `.span-*` 语义样式类名或公共 `data-testid`**！`packages/engine/src/formatter.ts` 中的 `SPAN_CLASS_MAP`（如 `.span-emphasis`、`.span-danger`、`.span-muted`、`.span-action`）与 `apps/mobile-web/src/styles/app.css` 跨包耦合；曾出现前端单侧缩写为 `.s-em` 导致主舞台 47 处重点加粗静默失效的事故。任何跨包类名或协议字段严禁单侧改名。

### 3. `SaveEnvelope v1` 与 `WXM1` 100% 向后兼容红线
- 任何版本升级必须保证老玩家浏览器 IndexedDB 四槽旧档（`v0.1.2` 至 `v1.1.6`）与历史导出的 `.json` / `WXM1.` 密令**免清档直接加载**。
- **状态扩展规范**：
  - 优先复用 `state.flags`（`Record<string, boolean>`）与 `state.vars`（`Record<string, number | string | boolean>`），无需改动 `SaveEnvelope v1`（`CURRENT_SAVE_SCHEMA_VERSION = 1`）或 `isValidCoreGameState`（`packages/engine/src/save.ts`）；
  - 若确需在 `GameState` / `PlayerState` / `ActiveCombatState` 新增字段，**必须声明为可选属性（`field?: ...`）**，在 `isValidCoreGameState` 中允许 `undefined` 并做严格整数/布尔校验，并在 `reconcileStateWithRegistry`（`packages/engine/src/save.ts`）中做幂等默认值补齐；
  - 保持 `createNewGame()` 初始 `state.flags` 为空对象 `{}`，避免破坏既有新档快照单测。

### 4. `anping-demo` 字节冻结、锁文件洁净与跨系统字节卫生
- **冻结基线**：`content/packs/anping_demo/**` 与编译产物 `packages/content-schema/dist/anping-demo.bundle.json` 为 M0 独立回归基线，常规迭代必须保持 **0 改动**（除非专门立项修复引擎核心共享 schema）。
- **依赖锁文件**：不安装新 npm 依赖，保持 `pnpm-lock.yaml` **0 改动**。
- **编码与换行**：全仓所有文件必须为 **UTF-8（无 BOM）+ LF（`\n`）**。在 Windows PowerShell 用脚本处理文本或解析 `wsl.exe` 标准输出时注意：当本机开启代理时，`wsl.exe` 可能向 stderr/stdout 注入带 `\x00`（UTF-16LE）的 `localhost` 代理提示，落盘日志若需用文本工具读取，先剥离 `\x00` 字节。

---

## 三、Windows + WSL + `/ws` + GitHub 发布精确命令手册

### 1. 工具链铁律
- Windows PowerShell 5.1 中**严禁使用 `&&` 或 `||`**（用 `;` 并检查 `$LASTEXITCODE`），且只传 Windows 路径（`D:\projects\wuxia-mud\...`）。
- Node / `pnpm` 统一走 WSL `Ubuntu-24.04` 非交互封装脚本 `/mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh`（内部锁定 Node `v22.22.3` + `pnpm@10.34.10`），**严禁执行 `wsl -- bash -ic`**。

### 2. 发版前必跑 12 项全量门禁（按序全绿方可提交发布）

```powershell
# [1/12] YAML Schema + L2a 跨引用与纯正武侠校验
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:lint

# [2/12] 编译生成 dist/anping-demo.bundle.json 与 dist/wuxia-world.bundle.json（修改 content/ 时先于 typecheck / test / build:pwa）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:build

# [3/12] 878 场确定性武学与门派平衡门禁（原 786 场含 Gate-M5E 192 场与 Gate-M6A 80 场 + Gate-M5F 悬赏/护镖 92 场）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:balance-check

# [4/12] 全仓 TypeScript 严格类型检查
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh -r typecheck

# [5/12] 全仓 ESLint 架构边界与代码规范检查（engine 零外部副作用边界）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh lint
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh -r --if-present lint

# [6/12] 全仓单元测试（63 文件 / 391 用例：content-schema、engine、cli-runner、mobile-web）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh -r test

# [7/12] PWA 与 Capacitor 双目标生产包构建（生成 apps/mobile-web/dist-pwa 与 dist-cap）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh build:pwa
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh build:cap

# [8/12] PWA/Cap 预缓存完整性与 gzip -9 包体上限校验（code_gzip9 < 184,320 B & world_gzip9 <= 262,144 B）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:pwa-artifacts -- --all

# [9/12] 洁净室合规扫描
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:cleanroom

# [10/12] 零图形与零 Emoji 红线扫描
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:zero-graphics

# [11/12] 360x780 @ 2x 无头 Chromium 视口冒烟测试
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport

# [12/12] /ws 任务板健康度与 BOARD.md 同步校验（Windows 侧）
py -3 C:\Users\youhu\.gemini\config\skills\ws\scripts\ws.py --root D:\projects\wuxia-mud doctor
py -3 C:\Users\youhu\.gemini\config\skills\ws\scripts\ws.py --root D:\projects\wuxia-mud board --check
```

### 3. `/ws` 本地工作板常用命令（Windows PowerShell）

操作前若涉及任务流转，请先阅读全局技能说明 `C:\Users\youhu\.gemini\config\skills\ws\SKILL.md`。严禁手改 `workspace/BOARD.md`。

```powershell
$WS = "C:\Users\youhu\.gemini\config\skills\ws\scripts\ws.py"
$ROOT = "D:\projects\wuxia-mud"

# 查看全局状态 / 健康自检 / 校验 BOARD.md 同步
py -3 $WS --root $ROOT status
py -3 $WS --root $ROOT doctor
py -3 $WS --root $ROOT board --check

# 新建任务 -> 认领 -> 提交待审（附证据）-> 审批封存（0444 只读）
py -3 $WS --root $ROOT new --slug v109_sect_transfer --title "v1.0.9 切磋胜师出师与跨派改投" --priority P1
py -3 $WS --root $ROOT claim <task_id> --owner <agent_name>
py -3 $WS --root $ROOT handoff <task_id> --owner <agent_name> --summary "..." --next "..."
py -3 $WS --root $ROOT done <task_id> --owner <agent_name> --summary "..." --evidence "..."
py -3 $WS --root $ROOT seal <task_id> --approver coordinator --note "v1.0.9 verified"
```

### 4. 版本号同步点、Git 代理推送、GitHub Actions 监控与线上 `6/6` SRI 验真

**版本号递增规范（十进制逢十进位，永久规则）**：本项目小版本号严格执行**十进制逢十进位**（如 `1.0.10 -> 1.1.0`，后续按 `1.1.0 -> 1.1.1 -> ... -> 1.1.9 -> 1.2.0` 演进，小版本满十即向次版本号进一，严禁再出现 `1.x.10` 或 `1.x.11`）。

每次发新版本（如 `1.1.6`），需同步版本号的文件固定为：
- 5 份 `package.json`（根、`packages/content-schema`、`packages/engine`、`apps/cli-runner`、`apps/mobile-web`）、`packages/engine/src/save.ts`（`ENGINE_VERSION`）及 3 处引擎版本单测断言（`save.test.ts`、`v020-auto-shop-age-reconcile.test.ts`、`v100-full-hero-systems.test.ts`）；发版后确保 `dist-pwa` / `dist-cap` 与线上 JS 均命中新版本号 `× 2` 且旧版本号残留为 `0`；`pnpm-lock.yaml` 保持 `0` 改动。

**Git 提交、独立代理推送与云端部署监控（需用户授权发版后执行）**：

```powershell
# 1. 特性分支快进合入 main 并打附注标签（确认 git status --porcelain 洁净）
git -C D:\projects\wuxia-mud checkout main
git -C D:\projects\wuxia-mud merge --ff-only feat/<branch-name>
git -C D:\projects\wuxia-mud tag -a v1.1.6 -m "release(v1.1.6): <summary>"

# 2. 独立命令经本地代理 127.0.0.1:7897 推送 main 与 tags
git -C D:\projects\wuxia-mud -c http.proxy=http://127.0.0.1:7897 -c https.proxy=http://127.0.0.1:7897 push origin main --tags

# 3. 使用 GitHub CLI 监控 "Verify and Deploy Pages" 双 Job（verify-and-build + deploy）全绿
$env:HTTPS_PROXY = "http://127.0.0.1:7897"
$env:HTTP_PROXY = "http://127.0.0.1:7897"
& "C:\Program Files\GitHub CLI\gh.cmd" run list --repo YouHuang67/wuxia-mud --limit 3
& "C:\Program Files\GitHub CLI\gh.cmd" run view <run_id> --repo YouHuang67/wuxia-mud
```

**线上 GitHub Pages `6/6` 预缓存与 SRI 实测验真标准**：
1. 拉取 `https://youhuang67.github.io/wuxia-mud/sw.js`（带防缓存查询参数或 `Cache-Control: no-cache`），解析 Workbox `__WB_MANIFEST` 中的 **6 个预缓存条目**（`index.html`、`registerSW.js`、`manifest.webmanifest`、`assets/index-*.js`、`assets/index-*.css`、`content/wuxia-world.*.json`）；
2. 逐一请求线上真实 URL，确认 **`6/6` 全部返回 `HTTP 200`**，且与本地 `apps/mobile-web/dist-pwa/` 构建产物的 **字节长度及 `sha256` 哈希 `6/6` 完全一致（`0` mismatch）**；
3. 核验线上 `assets/index-*.js` 命中目标版本号（如 `"1.1.6"`），`content/wuxia-world.*.json` 实体计数完整无缺。

---

## 四、已交付里程碑与下一阶段自由迭代池

### 1. `v1.1.6` 已交付归档：24 流派悬赏真决斗 × 驿道护镖当铺 × 统一纯文字 BFS 地图指引 × 克制动态战斗状态标签
- **设计规格书、数据详表与总控台账**：[`docs/plans/v1.1.6/v116-design-spec.md`](plans/v1.1.6/v116-design-spec.md)、[`docs/plans/v1.1.6/v116-data-tables.md`](plans/v1.1.6/v116-data-tables.md)、[`docs/plans/v1.1.6/v116-control-ledger.md`](plans/v1.1.6/v116-control-ledger.md)
- **验收与 CR 归档**：`docs/reviews/v1.1.6/`（四路并行调研、Spec v1.2 R1/R2/R3 独立工程与 UX 双审、Wave 1 R1/R2 双路独立 CR、Wave 2 R1/R2 三方独立 CR + 8 张三主题 `360×780 @ 2x` 高清实拍图、`v116-acceptance-report.md` 及 Wave 3 双终审发布 CR `wave3-release-cr-pm.md` / `wave3-release-cr-eng.md`）。
- **核心落地摘要**：Step 0 `world_copy`（6 段 242 条，含 `x[0..137]` 138 条长句与完整可读 `anping-demo` 兜底）安全外置与跨端等价瘦身；24 流派动态悬赏池（`ceil(2*eff/3)` 恒等拆分解锁 Tier 2/3 绝招、`anping_yamen` 飞锚、7 室外快缉、保留 `* 18` 基准、5 环连缉、正邪对称 `+15%`、`25,000` 封顶、豁免切磋试探弹窗、切磋严守 `0` 银两）；中原驿道沈少游兼营七折当铺（有赃物置顶）与 4 档商队护镖强制真决斗（2 件赃物、`0.4x` 重复缩放、归墟双 Boss 保护、剑炉缺银 2 步直达）；全 29 传闻 `rumor_guides` 与只读 `navigation.ts` 统一 BFS+轻功地图指引（单行 `.gd-bar`、罗盘 `.cp-n` 保角标、到房 NPC 高亮、地图常用地标置顶）；战斗 12 枚克制虚线态势签（`pt` 三态单侧保持 + `lastPt` 归并 + 三路单一真源 `collectCombatStatusItems` 解封 `回稳`/`寒毒`/区分 `自滞`/`定身` + `<=4`/`<=3` 封顶与 `200px <= 204px <= 210px` 极限头高）；终版 **`code_gzip9 = 183,564 B <= 183,800 B <= 184,120 B < 184,320 B`**（反低于 `v1.1.5` `-527 B`，余 `+756 B`；GNU `gzip -9 = 183,010 B`）、`world_gzip9 = 123,985 B`、`63/63` 文件 `391/391` 用例、`786/0/0 + Gate-M5F 92/0/0`、`VIEWPORT_SMOKE_OK`（`barCount=0, headerHeight=116, anchorCount=10, landmarksAboveFly=true`）。

### 2. `v1.1.5` 已交付归档：彻底去血条内力条 × 方案 A 素笺双联精简卡 × 写实 7/3/6 全文字状态标尺
- **设计规格书与总控台账**：[`docs/plans/v1.1.5/v115-design-spec.md`](plans/v1.1.5/v115-design-spec.md)、[`docs/plans/v1.1.5/v115-control-ledger.md`](plans/v1.1.5/v115-control-ledger.md)
- **验收与 CR 归档**：`docs/reviews/v1.1.5/`（2 路并行调研 + 红队盲排挑战、Spec v1.1 R1/R2 独立工程双审、Wave 1 双路独立 CR、Wave 2 三路独立 CR + 6 张三主题 `360×780 @ 2x` 高清实拍图与 `v115-acceptance-report.md`）。
- **核心落地摘要**：`CombatProseBankDef` 升级 14 键（`ft` 6 + 可选 `hp` 8 / `in` 4 / `ih` 2，零空白/零数字/零 Emoji/占位符守卫，`anping-demo` 严格 `0` diff、`zod_leaks = 0`），`patches.yaml` 下沉写实 7 阶气血（含 `略受微伤`）、3 阶内伤（含 `吸气已满`）、6 阶内力、2 项吸气分流与 `ts["9"] = 气若游丝，难支数合` 并同步 `ui_guide` 第五章；`combat.ts` 抽出共享 `critStamp` 覆盖受击与毒发、`partial && p.hp < p.maxhp` 与撞顶吸气分流、14 招纯自益 0 段架势 2 拍收束（`act_xuanying_miyan` 保持 3 拍，`0` PRNG 漂移）；前端彻底删除 3 处 `bar()` 与 7 条 CSS 进度条规则（0 条形控件、0 伪条、0 新增 JS 中文兜底串、0 新色值），落地方案 A 素笺双联精简卡、`.vs-n`、`.vs-m > :not(.vs-fp)`、`key={hp}` `150ms` 轻脉动、古屏 `:is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent` 精确虚底线护栏（保护 `.vs-sts > span` 胶囊实线边框），探索顶栏、人物页与 `combat_help` 全端口径统一；终版 **`code_gzip9 = 184,091 B <= 184,120 B < 184,320 B`**（CSS 净降 `-26 B`，余 `+229 B`）、`world_gzip9 = 112,220 B`、`61/61` 文件 `381/381` 用例、`786/0/0` 平衡、`VIEWPORT_SMOKE_OK`（`barCount = 0`, `headerHeight = 123`）。

### 3. `v1.1.4` 已交付归档：去数值化纯文字沉浸战斗叙事 × 打击爽感阶梯 × 三主题排版与战外审美协调
- **设计规格书与总控台账**：[`docs/plans/v1.1.4/v114-design-spec.md`](plans/v1.1.4/v114-design-spec.md)、[`docs/plans/v1.1.4/v114-control-ledger.md`](plans/v1.1.4/v114-control-ledger.md)
- **验收与 CR 归档**：`docs/reviews/v1.1.4/`（3 路并行调研、Spec v1.1 R1/R2 双审、Wave 1 R1/R2 三路独立 CR、Wave 2 三路独立 CR + 7 张三主题 `360×780 @ 2x` 高清实拍图与 `v114-acceptance-report.md`）。
- **核心落地摘要**：在 `content/packs/anping_town/patches.yaml` 外置 11 键 `combat_prose` 词库（`80` 条叙事 + `37/37` `ss` = `117` 串，仅合入 `wuxia-world`、`anping-demo` 严格 `0` diff、`zod_leaks = 0`）并润色 `血煞燃脉` 与 `ui_guide` 第 1/4/5 章；战斗引擎单路径清零逐击算式、残血分数、耗内点数与 `自动加力 +N`，落地 5 档相对体感、零 PRNG `pickDet` 同档不复读、跨档体态跃迁、`bothRigidArmed` 招架硬兵刃隔离、15/15 多段量词 `{unit}` 与中文数词 `一/两/三/四/五/六`、`hpAfter <= 0` KO 短路、15/15 0 段架势、双边定身与双毒发拆块、7 味丹药复用原生叙事、6 大局势拐点、`<= 19` 宽尺守卫与 `v1.1.3` 三道防回归硬锁；前端零新色值落地 `parry`/`stamp`、`700` 字重、古屏 `.i-ct .span-accent` 虚底线、双端统一 `.tbk.i-ct` `15px / 1.62` + `.osh .soft-card` `8px 10px`（双端单招 `2~3` 行、多段 `<= 4` 行）、纯意境双卡 + `.vs-cap` + `combat_help` 精确体魄速览、四阶探索顶栏、37 门 YAML `ss` + 单一招势、单源四档运劲词及战外去重净化；跨端 `OPT-114` 等价瘦身将终版 **`code_gzip9` 逆势压至 `183,993 B`**（较 `v1.1.3` 净降 `-113 B`，余 `+327 B`），`world_gzip9 = 112,056 B`，`59/59` 文件 `372/372` 用例、`786` 场平衡 `0/0`、`VIEWPORT_SMOKE_OK`。

### 4. `v1.1.3` 已交付归档：累计总伤害与拉扯受击结算 × 战斗武功进度重塑
- **设计规格书与总控台账**：[`docs/plans/v1.1.3/v113-design-spec.md`](plans/v1.1.3/v113-design-spec.md)、[`docs/plans/v1.1.3/v113-control-ledger.md`](plans/v1.1.3/v113-control-ledger.md)
- **验收与 CR 归档**：`docs/reviews/v1.1.3/`（Spec v1.1 R1/R2 双审、Wave 1 三路独立 CR、`7,150` 场独立混沌模糊测试报告与 `v113-acceptance-report.md`）。
- **核心落地摘要**：`CombatGrowthTracker` 3 个可选字段（`totalDamageDealt?` / `enemyAttacksEndured?` / `fpSpent?`，`WXM1` `0` 省略、`SaveEnvelope v1` 100% 兼容）；唯一 `addTrackedDamage` 去溢出且排除敌自损、`2.0×` 凹递减超伤封顶、`enemyAttacksEndured` 真实承招 + 三重防空转 `effEx` + `effEx ∈ [6, 30]` 双曲凹饱和拉扯结算（全段 `EXP/合` 严格递减）；战斗武功进度 `k = 0.52` 二次锚定、角色权重 `1.0/0.85/0.75/0.65`、`uG` 含 `isGmSk` 防掌门倒跌、统一 `addForceUseWeight(..., fpSpent)` 配合 `nbForceUses` 占比守恒与 `min(uses, fpShare)` 自限封死多内功克隆、`hasCrossSectCatchup` 战中 `+35%` 受唯一 `cap` 截断（`Lv 1..255` `effort` 零击穿、4 模式培养 `Xoshiro128**` 比特等价）；跨 17 份引擎源码 `OPT-113-01..07c` 纯等价瘦身（零 UI/内容改动），终版 **`code_gzip9 = 184,106 B`**（余 `+214 B`），`56/56` 文件 `348/348` 用例、`786` 场平衡 `0/0`、`7,150` 场混沌压测 `0` 违例。

### 5. `v1.1.2` 已交付归档：博采众长跨派底蕴、6 堵高阶断层墙拆除与极简纯文本 UI
- **设计规格书与总控台账**：[`docs/plans/v1.1.2/v112-design-spec.md`](plans/v1.1.2/v112-design-spec.md)、[`docs/plans/v1.1.2/v112-control-ledger.md`](plans/v1.1.2/v112-control-ledger.md)
- **验收与 CR 归档**：`docs/reviews/v1.1.2/`（Phase 1 调研双轨 CR、Spec R2/R2.1 双审、Wave 1/2 多轮独立工程/领域 CR 与 `v112-acceptance-report.md`）。
- **核心落地摘要**：单真源 `computeCrossSectMastery`（37 门非基本武学 `lv >= 20` 剔除四系最高主修、单派 `+0.0%`、换装零抖动、三性别公平、凹饱和反哺四维 `+16`/气血 `+300`/内限 `+800`/挂潜 `+30%`/主潜 `+20%`）与同系「触类旁通 `+35%`」4 模式 `Xoshiro128**` 比特等价追赶；方案 A 拆除 6 堵高阶墙（最高已学 `r_eff` 破 `58.6×` 悬崖、经验悟性隔离与双闸 `2.50/2.95` 锁顶 `<= 276,207/h`、悬赏 `cbrt(scale)` + `382`、掌门对称防倒挂 `spar < duel`、连磋 `0.70/0.75`、实战 `levelScale` + `rSk >= 0.5` 防虐菜守卫 + `Lv 255` 授武延展、老档 `applyFullHpGrowth` 杜绝假内伤）；极简纯文本 UI（人物 2×2 四维 + 1~2 行底蕴、武学 1 行 + 内功 `extraFullFp` 透传、休整 `· 博采+X%` 无孤立中点、`ui_guide` 白话释义）与 `-1,200 B` 引擎纯等价瘦身，终版 **`code_gzip9 = 183,966 B`**（余 `+354 B`），`55/55` 文件 `336/336` 用例、`786` 场平衡 `0/0`。

### 6. `v1.0.9` ~ `v1.1.1` 已交付里程碑归档
- **`v1.1.1`**：[`docs/plans/v1.1.1/v111-design-spec.md`](plans/v1.1.1/v111-design-spec.md)（纯数据 4 档品阶 `9/6/14/20` 与三主题 WCAG AA、静态防跳排序、同口径预览、`[新]` 防回滚、`26 -> 52` 招绝招与 2×2 战斗底栏、6 阶段智能自动战斗与 `RISK-CBT-01..08`、`7,840` 场模糊压测、`OPT-B1 ui_guide` 外移，`docs/reviews/v1.1.1/`）。
- **`v1.1.0`**：自动化连续切磋（连磋 3/5/10/20 场）、真学满/真打坐按级外提热循环、学武单列防跳、`[我]`/`[敌]` 对称双卡与全仓 50+ 项深度扫雷加固（`docs/reviews/v1.1.0/`）。
- **`v1.0.9`**：[`docs/plans/v109-sect-graduation-and-transfer-spec.md`](plans/v109-sect-graduation-and-transfer-spec.md)（`flag_grad_cur` 切磋胜师出师、全 19 师父三阶升师与跨派改投、`max_learned_skills = 50`、`Gate-M5E` 96 场跨派宗师回归，`docs/reviews/v1.0.9/`）。

### 7. 下一阶段自由迭代池（按用户后续反馈驱动，非阻塞）
1. **移动端刷新与长交互微衔接**：
   - 外壳与卷轴加 `overscroll-behavior-y: contain` 防手机手滑下拉误触发整页刷新；
   - `pendingCustomWeapon` 重铸二选一在刷新重进探索态时于进房提示/下一步建议给出 1 句轻提醒。
2. **门派性别门规可配置开关或更多自由江湖内容扩展**：
   - 如后续希望放开八卦/花间性别门规或扩展新奇遇/地图节点，可优先利用 `world_gzip9` 尚余的 **`+138,159 B`（`134.92 KiB`）** 内容预算零代码扩张。
3. **代码包体深度预留（当 `code_gzip9` 再次逼近 `184,320 B` 时）**：
   - 保持 `.span-*` 跨包语义类名与公共 `data-testid` 零重命名铁律，优先通过纯等价共享组件抽取与数据驱动化（迁移至 `content/**` YAML）释放空间。
