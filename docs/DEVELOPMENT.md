# `wuxia-mud` 开发者与 Agent 快速接手手册（60 秒上手）

本文档为 `wuxia-mud`（武侠文字坛）权威工程基线、红线备忘、门禁命令与发版接手手册。新会话或新 Agent 接手时先读本文档，即可直接开展架构评审、开发验证与发布。

---

## 一、当前发布候选基线（`v1.2.0` · Wave 3 CR-3 终审态）

- **分支与版本状态**：
  - 线上已部署主干：`main === origin/main === tag v1.1.6`（`304b568`，Run `53278810402` `6/6` SRI 全绿）；当前发版分支 `feat/v1.2.0-living-jianghu-social-system` 已完成十进制大版本升格 **`1.1.6 -> 1.2.0`**（《活态江湖 · NPC 关系网与可持续反应系统》），待三路 CR-3 终签后合并 `main` 并打 `v1.2.0` tag；
  - 核心新增：`packages/engine/src/social.ts`（四大圈层 `63 + 24` 社会图谱投影、20-bit 稀疏单 NPC 记忆 `m`、20 项真仓无幽灵事迹、11 态对称眼界、真驻颜双锁、5 类合法跃迁 `LEAP_*` 与纯人物名词 `resolveSafeFameName`）、`packages/engine/src/banter.ts`（统一 Valve 评分语料引擎、19 阶段战内反应、`+0` 阻塞拍与严格 CQRS 读写分离战外三触点）、`content/packs/pack3_jianghu_finale/` 下 `6` 份物理隔离 YAML 分片（`2,856` 条模板 / `2,934` 总文本）、前端三主题轻渲染（`.ct-q`/`.sn-q`/`.q-sp`/`.sn-st`、`at === 1` 防剧透、连磋 `isMidSpar` 零闪屏、回放完整归档、人物抽屉行内 `--ink2` `lookAttitude`）与 `scripts/check-v120-social-banter.mjs`（5 层离线机检，已挂 `.github/workflows/deploy.yml`）；
  - 线上环境：<https://youhuang67.github.io/wuxia-mud/>（GitHub Pages + Workbox 离线预缓存 `sw.js` `6/6` 条目 SHA-256 SRI 实测一致）；
  - `/ws` 工作板：Wave 0~2 全部封存后达成 `83/83` 历史任务 `sealed`（只读 `0444`），当前 Wave 3 任务 `20270103_v120_release_screenshots_and_verify` 待 CR-3 终签后封存（`doctor` `0 errors, 0 warnings`）。
- **4 包 Monorepo 与目录职责**：
  1. `packages/content-schema`（`@wuxia/content-schema`）：Zod L1 结构校验 + L2a 跨引用/反死锁/纯正武侠门禁（`strictPureWuxiaGates`、含 `jianghu_social` / `combat_banter` Partial Shard + Merged Bank 双阶 Schema 与 pack-generic 按键路由合并、6 槽位白名单编译期强检、零冒号 ID、零 `.default(...)` 保 `anping-demo` 0 diff）、`createContentRegistry`（预建只读 `socialAdj` / `banterRulesByStage` / `socialHubsByNode` 索引且**严禁新增 `./schemas.js` import** 保 `zod_leaks = 0`）与编译产物 `dist/wuxia-world.bundle.json`、`dist/anping-demo.bundle.json`。
  2. `packages/engine`（`@wuxia/engine`）：**零 DOM / React / Node 依赖**的纯 TypeScript 确定性状态机（`step(state, command, registry)`）；除既有成长、悬赏、护镖、地图指引、纯文字战斗与 `SaveEnvelope v1` / `WXM1` 外，新增双正交活态江湖子系统 **`social.ts`**（图谱实时投影、20-bit `NpcRuntimeOverride.m`、20 事迹位图、对称眼界、真驻颜双锁、5 类 `LEAP_*` 跃迁与纯人物名词安全名号门控）与 **`banter.ts`**（Valve 特化评分、6 槽位与辈分安全称谓、`mix32` + `_br` 零 PRNG 防重环、写态 `pickFreshLine` vs 纯只读 `pickReadOnlyLine` 严格 CQRS 隔离：`room_ambient` 仅 `engine.ts enterNodeAndEmit`、`talk_open` 仅 `engine.ts TALK_NPC` 暂存 `extensions._dq` 并支持 4 处 `replaceOpeningLine`、`lookAttitude` 仅 `selectNpcTextSheet` 纯只读调用）；`save.ts` 新增 `validateNpcOverrides`、`reconcileStateWithRegistry` 幂等清理 `bounty_target_*`、`encodeSaveCode` 剥离 `_br / _sr / _srt / _dq`。
  3. `apps/cli-runner`（`@wuxia/cli-runner`）：Node 纯文字终端运行器（`v1.2.0` 严守 `renderer.ts` `0` 改动，完整保 `cli-golden-replay` 与 `anping-demo` 可读中文兜底）。
  4. `apps/mobile-web`（`@wuxia/mobile-web`）：React 19 + Vite + 原生 `useSyncExternalStore` + Tailwind 纯文字竖屏单手 PWA；新增 `TextBlockView.tsx` `.ct-q` / `.sn-q` / `.q-sp` / `.sn-st` 三主题轻渲染（`at === 1` 防逐拍剧透、战后 `结算 -> .sn-q -> .sn-st` / 抉择置按钮上 / 进房置正文下 / 对话置顶）、`ContextQuickTextRow.tsx` 人物抽屉行内 `--ink2` `lookAttitude`（0 新盒 0 新按钮）、`gameStore.ts` 回放完整归档开战/战中/结算 `quote` 与 `isMidSpar` 连磋中间场静默，以及 `tokens.css` 零新增颜色变量（复用 `--ink/--ink2/--ink3/--ln/--bd/--bg2/--bgp/--acc/--rt4`）。
  5. `content/`：YAML 真相源——`content/core/` + `content/packs/`（`anping_demo` 冻结基线 + `pack1_anping_full` + `pack2_sects` + `pack3_jianghu_finale`，其中 `pack3_jianghu_finale/` 新增 `6` 份物理隔离活态江湖分片：`social_graph.yaml`、`social_out_of_combat.yaml`、`banter_core.yaml`、`banter_voices_orthodox.yaml`、`banter_voices_jianghu.yaml`、`banter_voices_villain.yaml`；仅合入 `wuxia-world`，`anping-demo` 严格 `0` diff）。
  6. `scripts/`：`wsl-pnpm.sh`、`check-balance.mjs`（`878` 场平衡门禁）、`check-v120-social-banter.mjs`（`v1.2.0` 5 层活态江湖离线机检）、`check-pwa-artifacts.mjs`（PWA/Cap 预缓存与双包体 gzip 硬门禁）、`check-cleanroom.mjs`、`check-zero-graphics.mjs`。
  7. `docs/`：`DEVELOPMENT.md`（本手册）、`plans/`（含 `v1.2.0/` Spec v1.2、数据总表 Tables A–H 与总控台账）、`research/`、`reviews/`（含 `v1.2.0/` Spec CR / Wave 0~2 CR 与 Wave 3 终审验收报告）。
  8. `workspace/`：`/ws` 单项目隔离任务板（`tasks/*.json` 为单真相源，`BOARD.md` 自动生成；严禁提交运行态 `.lock` / `tmp`）。
- **门禁量化基线（`v1.2.0` 升版后 WSL 一手实测真值）**：
  - 单元测试：**`66 / 66` 文件，`406 / 406` 用例全绿**（`content-schema` `7/39` [Vitest `26.73s`]、`engine` `30/227` [Vitest `21.99s`]、`cli-runner` `4/9` [`8.25s`]、`mobile-web` `25/131` [`132.63s`]）
  - 活态江湖 5 层离线机检（`check:social-banter`）：**`5.15 s` 全绿**（`mode=full`, `L1=63+24+2/12ties/20deeds/10hubs`, `L2=1,460 (0 ghost)`, `L3A=9,945 (0 Red-01..15)`, `L3B=2,856 templates/19 stages`, `L4=407 real bouts (0 PRNG drift)`）
  - 数值平衡：**`878 / 878` 场全绿**（`Gate-M6 Aggregate 786/0/0` + `Gate-M5F 92/0/0`，`duel·classic_free vs 明心禅师: inhales=79` 零 PRNG 漂移）
  - 视觉与视口：**`8` 张 `360×780 @ 2x` 三主题（宣纸/夜墨/古屏）真实 `dist-pwa` 高清实拍图逐帧像素与脚本断言全通过** + `test:viewport` **`VIEWPORT_SMOKE_OK`**（`barCount = 0`, `headerHeight = 116 <= 210`, `anchorCount = 10`, `landmarksAboveFly = true`, `hasRingText = true`, `scrollWidth = 360`, `consoleErrors = 0`, `pageExceptions = 0`, `graphicCount = 0`）
  - 代码包体（`code_gzip9`）：**`189,610 B / 192,512 B`（Spec v1.2 `188 KiB` 硬上限，软门禁 `<= 190,500 B`，JS `185,006 B` + CSS `4,604 B`，当前余量 `+2,902 B`；GNU `gzip -9 = 188,975 B`）**
  - 世界数据包体（`world_gzip9`）：**`211,651 B / 262,144 B`（`206.69 KiB <= 220 KiB` 软考线 `< 256 KiB` 硬上限，当前余量 `+50,493 B` / `49.31 KiB`；GNU `gzip -9 = 209,494 B`）**

---

## 二、不可违背的工程红线与踩坑备忘

### 1. 纯正传统武侠与绝对零图形（Zero-Graphics / Zero-Emoji）
- **题材红线**：严禁混入仙侠/修真/玄幻/西幻词藻（如筑基、金丹、灵根、神识、法宝、魔法值等）；无饥饿/口渴生存惩罚机制（`consumeSurvival` 仅驱动自然气血内力调息与节奏时钟，不扣饱食饮水）。
- **零图形红线**：严禁引入 `<svg>`、`<canvas>`、`<img>`、图标字体、外部图片或任何 Emoji 字符（含源码、YAML 文案、测试与 Markdown 文档）；`check:zero-graphics` 会全仓扫描阻断。

### 2. `code_gzip9 < 192,512 B`（`188 KiB`）与 `world_gzip9 <= 220 KiB < 256 KiB` 预算策略（Spec v1.2）
- `scripts/check-pwa-artifacts.mjs` 按 Spec v1.2（`DEC-120-08`）将前端 JS + CSS 的 `gzip -9` 硬上限由 `v1.0.0` 基线 `180 KiB` 透明校准为 **`192,512 B`（`188 KiB`）**（`v1.2.0` 终态软门禁 `<= 190,500 B`，实测 **`189,610 B`**，余 **`+2,902 B`**），而 `wuxia-world.<hash>.json` 独立计入 `world_gzip9`（硬上限 `262,144 B` / `256 KiB` 不变，Spec v1.2 `DEC-120-09` 软考线 `<= 220 KiB / 225,280 B`，实测 **`211,651 B / 206.69 KiB`**，余 **`+50,493 B` / `49.31 KiB`**）。
- **开发铁律**：
  1. 凡能用现有条件/效果 AST 或补丁元数据（如 `ui_guide` / `combat_prose` / `world_copy` / `bounty_pool` / `rumor_guides` / `skill_patches` / `jianghu_social` / `combat_banter`）在 `content/**` YAML 表达的逻辑与文案，**一律放进 YAML（占 `code_gzip9` 0 B）**，不在 TS 代码里硬编码分支或长文案（并严禁对新 schema 字段使用 `.default(...)`，保证 `anping-demo` 0 diff 与可读短兜底）；
  2. **代码洁净度永久禁令**：**严禁以混淆公开导出 API 命名或退化 `anping-demo` 可读中文兜底换取字节**；`packages/content-schema/src/registry.ts` 严禁从 `./schemas.js` 新增任何 import（确保 `zod_leaks = 0`）；
  3. 严格 CQRS 读写分离：`selectDialogueTextFrame` / `selectSceneTextView` / `selectNpcTextSheet` / `selectCombatTextDeck` 必须保持 100% 纯只读（绝不写入 `state` 或 `extensions`），全部状态写入收口于 `engine.ts` / `combat.ts` 命令执行期。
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

### 2. 发版前必跑 13 项全量门禁（按序全绿方可提交发布）

```powershell
# [1/13] YAML Schema + L2a 跨引用与纯正武侠校验
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:lint

# [2/13] 编译生成 dist/anping-demo.bundle.json 与 dist/wuxia-world.bundle.json（修改 content/ 时先于 typecheck / test / build:pwa）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:build

# [3/13] 878 场确定性武学与门派平衡门禁（原 786 场含 Gate-M5E 192 场与 Gate-M6A 80 场 + Gate-M5F 悬赏/护镖 92 场）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:balance-check

# [4/13] v1.2.0 5 层活态江湖离线自动机检（L1 拓扑 / L2 1,460 投影 / L3A 9,945 情境 / L3B 2,856 模板 / L4 407 实战，非 seed）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:social-banter

# [5/13] 全仓 TypeScript 严格类型检查
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh -r typecheck

# [6/13] 全仓 ESLint 架构边界与代码规范检查（engine 零外部副作用边界）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh lint
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh -r --if-present lint

# [7/13] 全仓串行单元测试（66 文件 / 406 用例：content-schema、engine、cli-runner、mobile-web）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh -r --workspace-concurrency=1 test

# [8/13] PWA 与 Capacitor 双目标生产包构建（生成 apps/mobile-web/dist-pwa 与 dist-cap）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh build:pwa
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh build:cap

# [9/13] PWA/Cap 预缓存完整性与 gzip -9 包体上限校验（code_gzip9 < 192,512 B & world_gzip9 <= 262,144 B）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:pwa-artifacts -- --all

# [10/13] 洁净室合规扫描
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:cleanroom

# [11/13] 零图形与零 Emoji 红线扫描
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:zero-graphics

# [12/13] 360x780 @ 2x 无头 Chromium 视口冒烟测试
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport

# [13/13] /ws 任务板健康度与 BOARD.md 同步校验（Windows 侧）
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

### 1. `v1.2.0` 发布候选归档：活态江湖 · NPC 关系网与可持续反应系统（Wave 0~3 实装完成，待 CR-3 终签）
- **设计规格书、数据详表与总控台账**：[`docs/plans/v1.2.0/v120-design-spec.md`](plans/v1.2.0/v120-design-spec.md)（Spec v1.2）、[`docs/plans/v1.2.0/v120-data-tables.md`](plans/v1.2.0/v120-data-tables.md)（Tables A–H）、[`docs/plans/v1.2.0/v120-control-ledger.md`](plans/v1.2.0/v120-control-ledger.md)
- **验收与 CR 归档**：`docs/reviews/v1.2.0/`（Spec CR 双审 PASS、Wave 0/1 双审 PASS 封存、Wave 2 R2 三方一致 PASS [`wave2-cr-literary.md` / `wave2-cr-pm.md` / `wave2-cr-eng.md`] 封存至 `83/83`，以及 Wave 3 全门禁与 8 帧高清实拍验收报告 [`v120-acceptance-report.md`](reviews/v1.2.0/v120-acceptance-report.md)）。
- **核心落地摘要**：`social.ts` + `banter.ts` 双正交子系统与 6 份隔离 YAML 分片（`2,856` 模板 / `2,934` 总文本）；四大圈层 `63 + 24` 图谱、12 显式边、20 真仓事迹、10 枢纽；20-bit 稀疏记忆 `m`、四层可持续扮猪吃虎（不失忆 + 5 类合法跃迁 + `fame_epiphany` + 正邪 24+4 活水池 + 真驻颜双锁）；19 阶段战内 `+0` 阻塞拍反应与 CQRS 严格纯只读战外三触点；`check:social-banter` 5 层离线机检（`5.15 s` 挂入 `deploy.yml`）；`v1.0.0~v1.1.6` 老档追溯苏醒；终版 **`code_gzip9 = 189,610 B < 192,512 B (188 KiB)`**（GNU `gzip -9 = 188,975 B`）、**`world_gzip9 = 211,651 B (206.69 KiB <= 220 KiB < 256 KiB)`**、`66/66` 文件 `406/406` 用例、`786/0/0 + Gate-M5F 92/0/0`（`inhales = 79`）、`VIEWPORT_SMOKE_OK` 及 8 张三主题 `360×780 @ 2x` 真实 `dist-pwa` 实拍图全量验真。

### 2. `v1.1.6` 已交付归档：24 流派悬赏真决斗 × 驿道护镖当铺 × 统一纯文字 BFS 地图指引 × 克制动态战斗状态标签
- **设计规格书、数据详表与总控台账**：[`docs/plans/v1.1.6/v116-design-spec.md`](plans/v1.1.6/v116-design-spec.md)、[`docs/plans/v1.1.6/v116-data-tables.md`](plans/v1.1.6/v116-data-tables.md)、[`docs/plans/v1.1.6/v116-control-ledger.md`](plans/v1.1.6/v116-control-ledger.md)
- **验收与 CR 归档**：`docs/reviews/v1.1.6/`（四路并行调研、Spec v1.2 R1/R2/R3 独立工程与 UX 双审、Wave 1 R1/R2 双路独立 CR、Wave 2 R1/R2 三方独立 CR + 8 张三主题 `360×780 @ 2x` 高清实拍图、`v116-acceptance-report.md` 及 Wave 3 双终审发布 CR `wave3-release-cr-pm.md` / `wave3-release-cr-eng.md`）。
- **核心落地摘要**：Step 0 `world_copy`（6 段 242 条，含 `x[0..137]` 138 条长句与完整可读 `anping-demo` 兜底）安全外置与跨端等价瘦身；24 流派动态悬赏池（`ceil(2*eff/3)` 恒等拆分解锁 Tier 2/3 绝招、`anping_yamen` 飞锚、7 室外快缉、保留 `* 18` 基准、5 环连缉、正邪对称 `+15%`、`25,000` 封顶、豁免切磋试探弹窗、切磋严守 `0` 银两）；中原驿道沈少游兼营七折当铺（有赃物置顶）与 4 档商队护镖强制真决斗（2 件赃物、`0.4x` 重复缩放、归墟双 Boss 保护、剑炉缺银 2 步直达）；全 29 传闻 `rumor_guides` 与只读 `navigation.ts` 统一 BFS+轻功地图指引（单行 `.gd-bar`、罗盘 `.cp-n` 保角标、到房 NPC 高亮、地图常用地标置顶）；战斗 12 枚克制虚线态势签（`pt` 三态单侧保持 + `lastPt` 归并 + 三路单一真源 `collectCombatStatusItems` 解封 `回稳`/`寒毒`/区分 `自滞`/`定身` + `<=4`/`<=3` 封顶与 `200px <= 204px <= 210px` 极限头高）；终版 **`code_gzip9 = 183,564 B <= 183,800 B <= 184,120 B < 184,320 B`**（反低于 `v1.1.5` `-527 B`，余 `+756 B`；GNU `gzip -9 = 183,010 B`）、`world_gzip9 = 123,985 B`、`63/63` 文件 `391/391` 用例、`786/0/0 + Gate-M5F 92/0/0`、`VIEWPORT_SMOKE_OK`（`barCount=0, headerHeight=116, anchorCount=10, landmarksAboveFly=true`）。

### 3. `v1.1.5` 已交付归档：彻底去血条内力条 × 方案 A 素笺双联精简卡 × 写实 7/3/6 全文字状态标尺
- **设计规格书与总控台账**：[`docs/plans/v1.1.5/v115-design-spec.md`](plans/v1.1.5/v115-design-spec.md)、[`docs/plans/v1.1.5/v115-control-ledger.md`](plans/v1.1.5/v115-control-ledger.md)
- **验收与 CR 归档**：`docs/reviews/v1.1.5/`（2 路并行调研 + 红队盲排挑战、Spec v1.1 R1/R2 独立工程双审、Wave 1 双路独立 CR、Wave 2 三路独立 CR + 6 张三主题 `360×780 @ 2x` 高清实拍图与 `v115-acceptance-report.md`）。
- **核心落地摘要**：`CombatProseBankDef` 升级 14 键（`ft` 6 + 可选 `hp` 8 / `in` 4 / `ih` 2，零空白/零数字/零 Emoji/占位符守卫，`anping-demo` 严格 `0` diff、`zod_leaks = 0`），`patches.yaml` 下沉写实 7 阶气血（含 `略受微伤`）、3 阶内伤（含 `吸气已满`）、6 阶内力、2 项吸气分流与 `ts["9"] = 气若游丝，难支数合` 并同步 `ui_guide` 第五章；`combat.ts` 抽出共享 `critStamp` 覆盖受击与毒发、`partial && p.hp < p.maxhp` 与撞顶吸气分流、14 招纯自益 0 段架势 2 拍收束（`act_xuanying_miyan` 保持 3 拍，`0` PRNG 漂移）；前端彻底删除 3 处 `bar()` 与 7 条 CSS 进度条规则（0 条形控件、0 伪条、0 新增 JS 中文兜底串、0 新色值），落地方案 A 素笺双联精简卡、`.vs-n`、`.vs-m > :not(.vs-fp)`、`key={hp}` `150ms` 轻脉动、古屏 `:is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent` 精确虚底线护栏（保护 `.vs-sts > span` 胶囊实线边框），探索顶栏、人物页与 `combat_help` 全端口径统一；终版 **`code_gzip9 = 184,091 B <= 184,120 B < 184,320 B`**（CSS 净降 `-26 B`，余 `+229 B`）、`world_gzip9 = 112,220 B`、`61/61` 文件 `381/381` 用例、`786/0/0` 平衡、`VIEWPORT_SMOKE_OK`（`barCount = 0`, `headerHeight = 123`）。

### 4. `v1.1.4` 已交付归档：去数值化纯文字沉浸战斗叙事 × 打击爽感阶梯 × 三主题排版与战外审美协调
- **设计规格书与总控台账**：[`docs/plans/v1.1.4/v114-design-spec.md`](plans/v1.1.4/v114-design-spec.md)、[`docs/plans/v1.1.4/v114-control-ledger.md`](plans/v1.1.4/v114-control-ledger.md)
- **验收与 CR 归档**：`docs/reviews/v1.1.4/`（3 路并行调研、Spec v1.1 R1/R2 双审、Wave 1 R1/R2 三路独立 CR、Wave 2 三路独立 CR + 7 张三主题 `360×780 @ 2x` 高清实拍图与 `v114-acceptance-report.md`）。
- **核心落地摘要**：在 `content/packs/anping_town/patches.yaml` 外置 11 键 `combat_prose` 词库（`80` 条叙事 + `37/37` `ss` = `117` 串，仅合入 `wuxia-world`、`anping-demo` 严格 `0` diff、`zod_leaks = 0`）并润色 `血煞燃脉` 与 `ui_guide` 第 1/4/5 章；战斗引擎单路径清零逐击算式、残血分数、耗内点数与 `自动加力 +N`，落地 5 档相对体感、零 PRNG `pickDet` 同档不复读、跨档体态跃迁、`bothRigidArmed` 招架硬兵刃隔离、15/15 多段量词 `{unit}` 与中文数词 `一/两/三/四/五/六`、`hpAfter <= 0` KO 短路、15/15 0 段架势、双边定身与双毒发拆块、7 味丹药复用原生叙事、6 大局势拐点、`<= 19` 宽尺守卫与 `v1.1.3` 三道防回归硬锁；前端零新色值落地 `parry`/`stamp`、`700` 字重、古屏 `.i-ct .span-accent` 虚底线、双端统一 `.tbk.i-ct` `15px / 1.62` + `.osh .soft-card` `8px 10px`（双端单招 `2~3` 行、多段 `<= 4` 行）、纯意境双卡 + `.vs-cap` + `combat_help` 精确体魄速览、四阶探索顶栏、37 门 YAML `ss` + 单一招势、单源四档运劲词及战外去重净化；跨端 `OPT-114` 等价瘦身将终版 **`code_gzip9` 逆势压至 `183,993 B`**（较 `v1.1.3` 净降 `-113 B`，余 `+327 B`），`world_gzip9 = 112,056 B`，`59/59` 文件 `372/372` 用例、`786` 场平衡 `0/0`、`VIEWPORT_SMOKE_OK`。

### 5. `v1.1.3` 已交付归档：累计总伤害与拉扯受击结算 × 战斗武功进度重塑
- **设计规格书与总控台账**：[`docs/plans/v1.1.3/v113-design-spec.md`](plans/v1.1.3/v113-design-spec.md)、[`docs/plans/v1.1.3/v113-control-ledger.md`](plans/v1.1.3/v113-control-ledger.md)
- **验收与 CR 归档**：`docs/reviews/v1.1.3/`（Spec v1.1 R1/R2 双审、Wave 1 三路独立 CR、`7,150` 场独立混沌模糊测试报告与 `v113-acceptance-report.md`）。
- **核心落地摘要**：`CombatGrowthTracker` 3 个可选字段（`totalDamageDealt?` / `enemyAttacksEndured?` / `fpSpent?`，`WXM1` `0` 省略、`SaveEnvelope v1` 100% 兼容）；唯一 `addTrackedDamage` 去溢出且排除敌自损、`2.0×` 凹递减超伤封顶、`enemyAttacksEndured` 真实承招 + 三重防空转 `effEx` + `effEx ∈ [6, 30]` 双曲凹饱和拉扯结算（全段 `EXP/合` 严格递减）；战斗武功进度 `k = 0.52` 二次锚定、角色权重 `1.0/0.85/0.75/0.65`、`uG` 含 `isGmSk` 防掌门倒跌、统一 `addForceUseWeight(..., fpSpent)` 配合 `nbForceUses` 占比守恒与 `min(uses, fpShare)` 自限封死多内功克隆、`hasCrossSectCatchup` 战中 `+35%` 受唯一 `cap` 截断（`Lv 1..255` `effort` 零击穿、4 模式培养 `Xoshiro128**` 比特等价）；跨 17 份引擎源码 `OPT-113-01..07c` 纯等价瘦身（零 UI/内容改动），终版 **`code_gzip9 = 184,106 B`**（余 `+214 B`），`56/56` 文件 `348/348` 用例、`786` 场平衡 `0/0`、`7,150` 场混沌压测 `0` 违例。

### 6. `v1.1.2` 已交付归档：博采众长跨派底蕴、6 堵高阶断层墙拆除与极简纯文本 UI
- **设计规格书与总控台账**：[`docs/plans/v1.1.2/v112-design-spec.md`](plans/v1.1.2/v112-design-spec.md)、[`docs/plans/v1.1.2/v112-control-ledger.md`](plans/v1.1.2/v112-control-ledger.md)
- **验收与 CR 归档**：`docs/reviews/v1.1.2/`（Phase 1 调研双轨 CR、Spec R2/R2.1 双审、Wave 1/2 多轮独立工程/领域 CR 与 `v112-acceptance-report.md`）。
- **核心落地摘要**：单真源 `computeCrossSectMastery`（37 门非基本武学 `lv >= 20` 剔除四系最高主修、单派 `+0.0%`、换装零抖动、三性别公平、凹饱和反哺四维 `+16`/气血 `+300`/内限 `+800`/挂潜 `+30%`/主潜 `+20%`）与同系「触类旁通 `+35%`」4 模式 `Xoshiro128**` 比特等价追赶；方案 A 拆除 6 堵高阶墙（最高已学 `r_eff` 破 `58.6×` 悬崖、经验悟性隔离与双闸 `2.50/2.95` 锁顶 `<= 276,207/h`、悬赏 `cbrt(scale)` + `382`、掌门对称防倒挂 `spar < duel`、连磋 `0.70/0.75`、实战 `levelScale` + `rSk >= 0.5` 防虐菜守卫 + `Lv 255` 授武延展、老档 `applyFullHpGrowth` 杜绝假内伤）；极简纯文本 UI（人物 2×2 四维 + 1~2 行底蕴、武学 1 行 + 内功 `extraFullFp` 透传、休整 `· 博采+X%` 无孤立中点、`ui_guide` 白话释义）与 `-1,200 B` 引擎纯等价瘦身，终版 **`code_gzip9 = 183,966 B`**（余 `+354 B`），`55/55` 文件 `336/336` 用例、`786` 场平衡 `0/0`。

### 7. `v1.0.9` ~ `v1.1.1` 已交付里程碑归档
- **`v1.1.1`**：[`docs/plans/v1.1.1/v111-design-spec.md`](plans/v1.1.1/v111-design-spec.md)（纯数据 4 档品阶 `9/6/14/20` 与三主题 WCAG AA、静态防跳排序、同口径预览、`[新]` 防回滚、`26 -> 52` 招绝招与 2×2 战斗底栏、6 阶段智能自动战斗与 `RISK-CBT-01..08`、`7,840` 场模糊压测、`OPT-B1 ui_guide` 外移，`docs/reviews/v1.1.1/`）。
- **`v1.1.0`**：自动化连续切磋（连磋 3/5/10/20 场）、真学满/真打坐按级外提热循环、学武单列防跳、`[我]`/`[敌]` 对称双卡与全仓 50+ 项深度扫雷加固（`docs/reviews/v1.1.0/`）。
- **`v1.0.9`**：[`docs/plans/v109-sect-graduation-and-transfer-spec.md`](plans/v109-sect-graduation-and-transfer-spec.md)（`flag_grad_cur` 切磋胜师出师、全 19 师父三阶升师与跨派改投、`max_learned_skills = 50`、`Gate-M5E` 96 场跨派宗师回归，`docs/reviews/v1.0.9/`）。

### 8. 下一阶段自由迭代池（按用户后续反馈驱动，非阻塞）
1. **移动端刷新与长交互微衔接**：
   - 外壳与卷轴加 `overscroll-behavior-y: contain` 防手机手滑下拉误触发整页刷新；
   - `pendingCustomWeapon` 重铸二选一在刷新重进探索态时于进房提示/下一步建议给出 1 句轻提醒。
2. **门派性别门规可配置开关或更多自由江湖内容扩展**：
   - 如后续希望放开八卦/花间性别门规或扩展新奇遇/地图节点，可优先利用 `world_gzip9` 尚余的 **`+50,493 B`（`49.31 KiB`）** 内容预算零代码扩张。
3. **代码包体深度预留（当 `code_gzip9` 再次逼近 `192,512 B` 时）**：
   - 保持 `.span-*` 跨包语义类名与公共 `data-testid` 零重命名铁律，严禁以混淆公开 API 或退化 `anping-demo` 兜底换取字节，优先通过纯等价共享组件抽取与数据驱动化（迁移至 `content/**` YAML）释放空间。
