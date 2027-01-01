# `wuxia-mud` 开发者与 Agent 快速接手手册（60 秒上手）

本文档为 `wuxia-mud`（武侠文字坛）权威工程基线、红线备忘、门禁命令与发版接手手册。新会话或新 Agent 接手时先读本文档，即可直接开展架构评审、开发验证与发布。

---

## 一、当前已上线基线（`v1.1.0`）

- **主干与线上状态**：
  - Git 主干：`main === origin/main === tag v1.1.0`（按十进制逢十进位由 `v1.0.10` 升版，合入真学满/真打坐热循环、学武单列防跳、战斗对称双卡、自动化连续切磋与全仓 50+ 项深度扫雷加固）
  - 线上环境：<https://youhuang67.github.io/wuxia-mud/>（GitHub Pages + Workbox 离线预缓存 `sw.js` `6/6` 条目 SHA-256 SRI 实测一致）
  - `/ws` 工作板：`v1.1.0` 封版后达成 `63/63` 历史任务全部 `sealed`（只读 `0444`），`Active = 0`，`doctor` `0 errors, 0 warnings`
- **4 包 Monorepo 与目录职责**：
  1. `packages/content-schema`（`@wuxia/content-schema`）：Zod L1 结构校验 + L2a 跨引用/反死锁/纯正武侠门禁（`strictPureWuxiaGates`）、`createContentRegistry` 与编译产物 `dist/wuxia-world.bundle.json`、`dist/anping-demo.bundle.json`。
  2. `packages/engine`（`@wuxia/engine`）：**零 DOM / React / Node 依赖**的纯 TypeScript 确定性状态机（`step(state, command, registry)`）、32 位确定性 PRNG、连续离线挂机（`mod-3600` 零漂移定点累加）、四维/装备重铸/战斗绝招推导、切磋胜师出师状态机（`flag_grad_cur`）、`SaveEnvelope v1` 与 `WXM1` 压缩存档码、`PureTextFormatter`（`TextBlock[] / TextSpan[]`）。
  3. `apps/cli-runner`（`@wuxia/cli-runner`）：Node 纯文字终端运行器与多流派通关/结局确定性剧本回归测试。
  4. `apps/mobile-web`（`@wuxia/mobile-web`）：React 19 + Vite + 原生 `useSyncExternalStore`（`makeStore`）+ Tailwind 纯文字竖屏单手 PWA，IndexedDB 主备双缓冲四槽独立角色存档（`auto` + `slot_1..slot_3`）、顶栏常驻「玩法指南」6 卡速查、战斗双卡主次视图与后台主动热更新提示。
  5. `content/`：YAML 真相源——`content/core/`（定名、平衡常量、50 档评价、公共基础武学与通用物品）+ `content/packs/`（`anping_demo` 冻结基线 + `pack1_anping_full` + `pack2_sects` + `pack3_jianghu_finale`；通过 `content/bundles.yaml` 仅对 `wuxia-world` 覆写 `max_learned_skills: 50`，合编为 `44` 节点 / `59` NPC / `49` 武学 / `82` 物品 / `59` 对话 / 六大门派 + 逍遥散人 / `5` 结局）。
  6. `scripts/`：`wsl-pnpm.sh` 单轨工具链封装、`check-balance.mjs`（`610` 场确定性对局平衡门禁，含 `Gate-M5E` 跨派满配宗师 96 场回归）、`check-pwa-artifacts.mjs`（PWA 预缓存与双包体 gzip 硬门禁）、`check-cleanroom.mjs`、`check-zero-graphics.mjs`。
  7. `docs/`：`DEVELOPMENT.md`（本手册）、`plans/`（各版本设计规格书）、`research/`（机制调研）、`reviews/`（历次独立工程与领域 CR 签字报告）。
  8. `workspace/`：`/ws` 单项目隔离任务板（`tasks/*.json` 为单真相源，`BOARD.md` 自动生成；严禁提交运行态 `.lock` / `tmp`）。
- **门禁量化基线（`v1.1.0` 实测值）**：
  - 单元测试：**`50 / 50` 文件，`308 / 308` 用例全绿**
  - 数值平衡：**`610 / 610` 场确定性闭式指标与实战模拟全绿**（含 `Gate-M5E` 跨派满配宗师 `96` 场，`draws = 0`, `anomalies = 0`）
  - 代码包体（`code_gzip9`）：**`184,107 B / 184,320 B`（`180 KiB` 硬上限，当前余量 `+213 B`）**
  - 世界数据包体（`world_gzip9`）：**`105,761 B / 262,144 B`（`256 KiB` 硬上限，当前余量 `+156,383 B`）**

---

## 二、不可违背的工程红线与踩坑备忘

### 1. 纯正传统武侠与绝对零图形（Zero-Graphics / Zero-Emoji）
- **题材红线**：严禁混入仙侠/修真/玄幻/西幻词藻（如筑基、金丹、灵根、神识、法宝、魔法值等）；无饥饿/口渴生存惩罚机制（`consumeSurvival` 仅驱动自然气血内力调息与节奏时钟，不扣饱食饮水）。
- **零图形红线**：严禁引入 `<svg>`、`<canvas>`、`<img>`、图标字体、外部图片或任何 Emoji 字符（含源码、YAML 文案、测试与 Markdown 文档）；`check:zero-graphics` 会全仓扫描阻断。

### 2. `code_gzip9 < 184,320 B` 极紧预算与包体守卫（头号工程风险）
- `scripts/check-pwa-artifacts.mjs` 将前端 JS + CSS 的 `gzip -9` 总和严格卡死在 **`184,320 B`（`180 KiB`）**，而 `wuxia-world.<hash>.json` 独立计入 `world_gzip9`（上限 `262,144 B`，尚余 **`153.5 KiB`**）。
- **开发铁律**：
  1. 凡能用现有条件/效果 AST（`flag`、`var`、`sect`、`teacher`、`skill`、`stat`、`npc_defeated`、`cooldown_ready`）在 `content/**` YAML 表达的逻辑与文案，**一律放进 YAML（占 `code_gzip9` 0 B）**，不在 TS 代码里硬编码分支或长文案；
  2. `scripts/check-balance.mjs` 与 `packages/*/tests/**` 仅在开发/CI 运行，**不计入 `code_gzip9`**，可放心写详尽回归测试；
  3. `v1.0.9` 已落地 `conditions.ts`、`cultivation.ts`、`save.ts`、`combat.ts` 等多处纯等价去重，叠加 `v1.1.0` 引擎与前端多处纯等价结构去重，使 `v1.1.0` `code_gzip9` 保持在 **`184,107 B`**（余量 **`+213 B`**）；后续版本若需新增前端/引擎逻辑，务必同步做纯等价结构去重，严禁直接突破 `184,320 B` 或魔改 `vite.config.ts`。
- **高危踩坑警告（历史 P1 教训 `[V107-W1-E1-01]`）**：
  - **严禁为了省字节擅自缩写 `.span-*` 语义样式类名或公共 `data-testid`**！`packages/engine/src/formatter.ts` 中的 `SPAN_CLASS_MAP`（如 `.span-emphasis`、`.span-danger`、`.span-muted`、`.span-action`）与 `apps/mobile-web/src/styles/app.css` 跨包耦合；曾出现前端单侧缩写为 `.s-em` 导致主舞台 47 处重点加粗静默失效的事故。任何跨包类名或协议字段严禁单侧改名。

### 3. `SaveEnvelope v1` 与 `WXM1` 100% 向后兼容红线
- 任何版本升级必须保证老玩家浏览器 IndexedDB 四槽旧档（`v0.1.2` 至 `v1.1.0`）与历史导出的 `.json` / `WXM1.` 密令**免清档直接加载**。
- **状态扩展规范**：
  - 优先复用 `state.flags`（`Record<string, boolean>`）与 `state.vars`（`Record<string, number | string | boolean>`），无需改动 `SaveEnvelope v1`（`CURRENT_SAVE_SCHEMA_VERSION = 1`）或 `isValidCoreGameState`（`packages/engine/src/save.ts:433-589`）；
  - 若确需在 `GameState` / `PlayerState` 新增字段，**必须声明为可选属性（`field?: ...`）**，在 `isValidCoreGameState` 中允许 `undefined`，并在 `reconcileStateWithRegistry`（`packages/engine/src/save.ts:802-961`）中做幂等默认值补齐；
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

### 2. 发版前必跑 11 项全量门禁（按序全绿方可提交发布）

```powershell
# [1/11] YAML Schema + L2a 跨引用与纯正武侠校验
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:lint

# [2/11] 编译生成 dist/anping-demo.bundle.json 与 dist/wuxia-world.bundle.json（先于 typecheck / test / build:pwa）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:build

# [3/11] 610 场确定性武学与门派平衡门禁（含 Gate-M5E 跨派满配宗师 96 场）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:balance-check

# [4/11] 全仓 TypeScript 严格类型检查
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh -r typecheck

# [5/11] 全仓 ESLint 架构边界与代码规范检查（engine 零外部副作用边界）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh lint
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh -r lint

# [6/11] 全仓单元测试（含 content-schema、engine、cli-runner 剧本、mobile-web 组件与 Store）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh -r test

# [7/11] PWA 与 Capacitor 双目标生产包构建（生成 apps/mobile-web/dist-pwa 与 dist-cap）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/mobile-web build:cap

# [8/11] PWA/Cap 预缓存完整性与 gzip -9 包体上限校验（code_gzip9 < 184,320 B & world_gzip9 <= 262,144 B）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:pwa-artifacts -- --all

# [9/11] 洁净室合规扫描
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:cleanroom

# [10/11] 零图形与零 Emoji 红线扫描
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:zero-graphics

# [11/11] /ws 任务板健康度与 BOARD.md 同步校验（Windows 侧）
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

每次发新版本（如 `1.1.1`），需同步版本号的文件固定为：
- 5 份 `package.json`（根、`packages/content-schema`、`packages/engine`、`apps/cli-runner`、`apps/mobile-web`）、`packages/engine/src/save.ts`（`ENGINE_VERSION`）及 3 处引擎版本单测断言（`save.test.ts`、`v020-auto-shop-age-reconcile.test.ts`、`v100-full-hero-systems.test.ts`）；发版后确保 `dist-pwa` / `dist-cap` 与线上 JS 均命中新版本号 `× 2` 且旧版本号残留为 `0`；`pnpm-lock.yaml` 保持 `0` 改动。

**Git 提交、独立代理推送与云端部署监控（需用户授权发版后执行）**：

```powershell
# 1. 特性分支快进合入 main 并打附注标签（确认 git status --porcelain 洁净）
git -C D:\projects\wuxia-mud checkout main
git -C D:\projects\wuxia-mud merge --ff-only feat/<branch-name>
git -C D:\projects\wuxia-mud tag -a v1.0.9 -m "release(v1.0.9): <summary>"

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
3. 核验线上 `assets/index-*.js` 命中目标版本号（如 `"1.1.0"`），`content/wuxia-world.*.json` 实体计数完整无缺。

---

## 四、已交付里程碑与下一阶段自由迭代池

### 1. `v1.0.9` 已交付归档：青出于蓝·切磋胜师出师、同派升师与跨派改投
- **设计规格书（已实装交付）**：[`docs/plans/v109-sect-graduation-and-transfer-spec.md`](plans/v109-sect-graduation-and-transfer-spec.md)
- **验收与 CR 归档**：`docs/reviews/v1.0.9/`（`cr-domain-wave1.md`、`cr-engineering-wave1.md`、`v109-acceptance-report.md`、`cr-domain-v109-release.md`、`pm-v109-release-check.md`）。
- **核心落地摘要**：复用 `state.flags['flag_grad_cur']`（零 Schema 变更，换师清零防历史胜场免战）、全 19 师父三阶门槛与跨派/回拜规则、八卦限男/花间限女保留、散人可随时入六派、`content/bundles.yaml` 仅对 `wuxia-world` 放宽 `max_learned_skills = 50`（`anping-demo` 字节冻结）、`Gate-M5E` 跨派满配宗师 `96` 场平衡回归（总 `610` 场 `0` 平局 `0` 异常）、以及引擎纯等价去重令 `code_gzip9` 逆势降至 `184,140 B`（余量 `+180 B`）。

### 2. 下一阶段自由迭代池（按用户后续反馈驱动，非阻塞）
1. **移动端刷新与长交互微衔接**：
   - 外壳与卷轴加 `overscroll-behavior-y: contain` 防手机手滑下拉误触发整页刷新；
   - `pendingCustomWeapon` 重铸二选一在刷新重进探索态时于进房提示/下一步建议给出 1 句轻提醒。
2. **门派性别门规可配置开关或更多自由江湖内容扩展**：
   - 如后续希望放开八卦/花间性别门规或扩展新奇遇/地图节点，可优先利用 `world_gzip9` 尚余的 **`+157 KiB`** 内容预算零代码扩张。
3. **代码包体深度预留（当 `code_gzip9` 再次逼近 `184,320 B` 时）**：
   - 保持 `.span-*` 跨包语义类名与公共 `data-testid` 零重命名铁律，优先通过纯等价共享组件抽取与数据驱动化（迁移至 `content/**` YAML）释放空间。
