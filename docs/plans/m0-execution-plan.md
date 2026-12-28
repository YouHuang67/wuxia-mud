# 《武侠文字坛（wuxia-mud）》M0 进展规划与质量把控总控文档

> **文档角色**：M0（最小可玩骨架与纯文字竖切片）执行总控计划、工具链决策、并发依赖拓扑、`/ws` 正交建板映射与双模型多轮 CR 质量门禁规范  
> **主责角色**：`pm-planner`（Gemini Neon XHigh）｜**独立审计员**：`pm-checker`（Gemini Carbon High）  
> **生效前提**：Phase 0 全套调研与架构设计文档（[01-rmxp-hero-analysis.md](file:///D:/projects/wuxia-mud/docs/research/01-rmxp-hero-analysis.md)、[02-ecosystem-references.md](file:///D:/projects/wuxia-mud/docs/research/02-ecosystem-references.md)、[03-architecture-and-mobile.md](file:///D:/projects/wuxia-mud/docs/research/03-architecture-and-mobile.md)、[04-ui-ux-design.md](file:///D:/projects/wuxia-mud/docs/research/04-ui-ux-design.md)、[05-pure-text-adventure-benchmark.md](file:///D:/projects/wuxia-mud/docs/research/05-pure-text-adventure-benchmark.md)）已经 [cr-domain-review.md](file:///D:/projects/wuxia-mud/docs/research/cr-domain-review.md) 与 [cr-engineering-review.md](file:///D:/projects/wuxia-mud/docs/research/cr-engineering-review.md) 双模型终审双签 `PASS`（`P0=0, P1=0`），对应 4 项 `/ws` 任务已完成不可变 `seal` 归档（见 [BOARD.md](file:///D:/projects/wuxia-mud/workspace/BOARD.md)）。

---

## 一、已拍板锁定方向与 M0 边界宣言（严防范围膨胀）

### 1.1 四条不可漂移顶层红线

1. **产品形态**：绝对零图形纯文字冒险（**模式 A+B 融合**——日常改良纯文 MUD 沙盒 + 剧情段尾小说选项；底层 100% 承接《白金英雄坛说》硬核数值与机制框架）；全工程 **0 SVG / 0 Canvas / 0 图形地图坐标 / 0 立绘 / 0 第三方图标库 / 0 Emoji / 0 图形进度条与蓄力环**。
2. **存档与登录**：一期**绝不做账号注册/登录/鉴权与在线后端**，坚持纯本地离线优先（Web/PWA + M1 Capacitor 7 离线 APK + 本地原子双缓冲存档 + `≤ 3,000` 字 `WXM1`「江湖密令」/ `.json` 自由换机，仅在平台抽象层预留空壳 `SyncAdapter` 接口）。
3. **合规红线**：严格洁净室原创致敬（M0 初始化 `content/core/` 时即按 [02-ecosystem-references.md](file:///D:/projects/wuxia-mud/docs/research/02-ecosystem-references.md) §5.3 锁定正式定名表，**永不从 `refs/RMXP-Hero` 拷贝或脚本导出任何代码、数值表、拓扑或文案**）。
4. **研发与质量铁律**：全程遵守 `/ws` 隔离工作板与正交 Scope 约束；每个代码包与里程碑交付均须经过**双模型多轮独立并发 CR + 重复 CR 回归验证**，直到 `P0=0, P1=0` 双签 `PASS` 方可 `seal`。

### 1.2 M0 范围边界（In-Scope vs Explicitly Out-of-Scope）

M0 唯一核心战略是**用最小必要复杂度、以最快速度跑出 CLI 终端 + 手机竖屏 Web 双端同源的“基本可玩纯文字竖切片”**，严禁把 M1/M2/M3 重型内容提前塞入 M0：

| 维度 | M0 明确纳入（In-Scope） | 明确排除出 M0（Out-of-Scope，归口后续里程碑） |
|---|---|---|
| **内容规模** | `content/core/` 洁净室正式定名表 + 50 档评价 + 基础参数/基础武学/基础物品；`content/packs/anping_demo/` **最小竖切片（3 个互联节点 + 2 名洁净室原创 NPC + 最小对话/战斗/修炼/调查闭环）** | 完整安平镇 19 场景、全 69 张地图、9 锚点完整世界大域图、全部 8–10 门派与 24 师父、铸剑谷神兵 `#31`、桃花源、八大坛、六石板三结局、隐藏 10 换物链（归口 **M2/M3**） |
| **Content Lint** | **L1（Zod 强类型结构与跨 Pack ID 唯一性）+ L2a（基础跨文件 ID 存在性）+ `E-R2-03`（`inline_inspectables.keyword ∈ node.desc` 与 `once`/条件校验）** + 洁净室/零图形静态扫描 | L2b Flag 生产/消费图闭环、L5 完整防软锁与经济套利校验（归口 **M1**）；L3 BFS 孤岛/死循环图论检测、L4 全量 180 字长文与全图意象词间距分析（归口 **M2**） |
| **核心引擎** | 确定性 `Xoshiro128**` PRNG、核心属性/三层血量/50 档评价/6 武学槽有效等级与失配退化、**物理三次方攻防 + 闪/招双免（`Miss.1`/`Miss.2`）+ 物理内外伤 + 兵刃加力÷6 + 1 个演示外功绝招（含自僵直）+ 逃跑 + 战中禁疗伤 + 四拍 `beats[]` 战报**、`kill_morals_delta` 动态劈杀结算、请教/练功/打坐/脱战疗伤（`mp` 双池与冥思仅保留同构基础字段/空态兼容）+ 离散时钟 `virtualTimeSec` + `createBatchStepper`/`stepBatch` + `resolveOfflineSession`、`PureTextFormatter`、`EngineQuery`、`parseTextCommand`、`SaveState v1` 与 `WXM1` 压缩密令 + 单测 | 茅山法术命中/内力反弹/三连法术与冰冻烧毁、`Miss.3` 残影与烟幕/变鹰持续 Buff 回滚、商店当铺、三大循环任务/捕快动态缩放、9 锚点轻功飞渡运行态、12 处原版专项完整回归矩阵、`tools/balance-sim` 1,000 局蒙特卡洛与 10 门派可达性模拟（归口 **M1**）；`v1 -> v2` 跨版本存档迁移演练与 `DialogueScriptAdapter`/`inkjs`（归口 **M2/M3**） |
| **端壳与构建** | `apps/cli-runner`（`pnpm play:cli` 终端试玩 + 固定 Seed 剧本回归）与 `apps/mobile-web`（零图形单手竖屏纯文字 UI + IndexedDB 主备双表原子存读档 + `.json`/`WXM1` 密令互导 + `build:pwa` 生产构建，预配置 `build:cap` 禁用 SW 的 Vite 分流钩子） | Capacitor 7 `android/` 原生工程初始化、JDK 21 / Gradle R8 收缩打包、Release Keystore 与 GitHub Actions APK 流水线、真机飞行模式/覆盖升级验收（归口 **M1**）；子集化 `Noto Serif SC` 宋体字体包（归口 **M2/M3**）；账号/云同步后端（远期） |

---

## 二、M0 阶段目标与“基本可玩”完成定义（DoD）

### 2.1 端到端“基本可玩”核心闭环（CLI 与 Web 双端同源可完整走通）

玩家在 `pnpm play:cli` 终端与 `apps/mobile-web`（`360×780` 竖屏视口）中，使用同一份 `anping_demo` 编译产物 JSON Bundle，**零报错、零图形、零联网、零账号**走通以下 8 步闭环即达“基本可玩”功能基准：

1. **创角与开局入镇**：分配先天四维（总和 `80`，每项 `10–30`）与性别（`0/1/2`），确定性派生容貌/福缘、三层血量（`hp ≤ maxhp ≤ full_hp`）与 50 档评价初始态，踏入 `anping_west`（安平镇西街）输出首访详景 `room_header`。
2. **三节点纯文字漫游与简图**：在 3 个节点（`anping_west` 安平镇西街 ↔ `anping_inn` 悦来客栈 ↔ `anping_north_road` 北郊林道）间流畅往返；验证默认 `briefMode`（初访详景 / 复访两行简景 + `[环顾]` 重看详景）、底栏常驻 `[去向(N)] · [人物(N)] · [←来路]` 与 `previousNodeId` 规则、以及按需展开 `≤ 14` 全角格 `ascii_layout` 简图（100% 纯全角字符零折行）。
3. **正文行内【意象词】调查**：点击正文内【老水井】（反复补水）与【斑驳木箱】（`once: true` 一次性获碎银/金创药）；Web 端经由 `PureTextScrollStage` 容器 **`22px` 容差半径 Voronoi 最近中心点委托命中**触发，零跨行重叠吞点击。
4. **模式 B 对话与双条件选项**：与洁净室原创 NPC 1（`npc_wu_instructor` 安平武馆教头，正派）对话，体验底部栏收起后的小说段尾多段台词 `lines[]`；同时验证 `visibility_condition`（条件未满足零字符全隐）与 `enable_condition`（可见但纯文字虚线锁标并解释差值）。
5. **修炼、动态跳字与离散时钟**：向武师请教基础武功、体验 `createBatchStepper` 可中断动态打坐/练功（相同 `replaceKey` 原地跳字，可随时点击 `[收功停下]` 停在精确步数）；验证前台修炼按里程碑推进 `virtualTimeSec`、每 `60s` 温和耗食水、`< 20%` 自动安全中断提醒、归零不扣血仅停自愈与阻断普通修炼；验证 `resolveOfflineSession` 冻结食水与年龄且防御时钟回拨。
6. **双战斗入口与四拍无剧透评书战报**：
   - 与 `npc_wu_instructor` 发起 **`[比武切磋]`**（安全切磋：零掉落、无伤亡、无劈杀、不扣道德）；
   - 与洁净室原创 NPC 2（`npc_evil_ruffian` 拦路恶徒，`alignment: 'evil'`, `kill_morals_delta: 4`）发起 **`[生死决斗]`**，验证三次方 `kf_power`、闪避/招架完全格挡、内外伤与兵刃加力 ÷6、战中禁内力疗伤（仅可用金创药）、动态 `actionCostTag`（`balanced` 默认 `[服药·限1]` vs `classic_free` `[服药·免]`）、`combat_turn.beats[]` 四拍逐拍落字且仅在第 3 拍 `applyFrameAtBeat: true` 时刷新置顶气血防剧透；
   - 胜出后触发 `TextSpan.confirmSpec` 战后「饶命 / 斩杀」确认：**按 `kill_morals_delta: +4` 动态显示除恶增德文案（严禁硬编码“损阴德”）**、初态与变形态双重 `400ms` 静默锁、单行 `flex justify-between` 左右贴边不折行。
7. **原地纯文字覆盖页与主题排印**：切换 `[人物]`（核验 `full_hp` 与 50 档评价公式）、`[武学]`（6 槽装配与兵器/招架失配提示、`批量` `≤4` 档循环词条长按 `400ms` 归零）、`[行囊]`（独立信物栏 + 服药/食水）、`[舆图]`（14 格全角栅格）、`[录]`（传闻/履历）、`[卷宗]`（宣纸/幽篁夜墨/古屏终端三主题切换、`15/17/19/21px` 正文字号与 `14px` 壳层字号解耦）。
8. **纯本地离线存读档与双端密令互导**：Web 端 IndexedDB 主备双表（`slots` + `slots_bak`）原子写盘与主槽损坏自动回退 `.bak`；导出完整 `.json` 与 `≤ 3,000` 字符 `WXM1.<b64>.<crc32>`「江湖密令」，并验证 **CLI 导出的 `WXM1` 密令可在 Web 端无损恢复（反之亦然）**。

### 2.2 M0 量化完成门禁（Hard Exit Criteria）

| 门禁编号 | 门禁指标 | 量化通过条件 |
|---|---|---|
| **M0-G1** | 内容编译、全工作区类型检查与构建 | 按序执行 `pnpm content:build` → `pnpm -r typecheck` → `pnpm build:pwa`，全部退出码 `0`（须先编译出 `anping-demo.bundle.json` 再执行全库类型检查） |
| **M0-G2** | 内容 L1/L2a 与洁净室合规 | `pnpm content:lint`（L1 + L2a + `E-R2-03`）0 Error；`pnpm check:cleanroom` 0 红灯/未定名黄灯命中、0 `refs/` 引用 |
| **M0-G3** | 引擎单测、覆盖率与纯度 | `pnpm --filter @wuxia/engine test:coverage` 全绿且行覆盖率 `≥ 85%`；ESLint 验证 `packages/engine/src/**` **0 DOM/React/Capacitor 导入、0 业务内容 ID 硬编码**；`WXM1` 密令长度断言 `≤ 3,000` 字符 |
| **M0-G4** | CLI 终端试玩与确定性剧本回归 | `pnpm --filter @wuxia/cli-runner test` 全绿（固定 Seed 跑通上述 8 步闭环，输出 `TextBlock[]` 与终态哈希 100% 可复现） |
| **M0-G5** | Web 纯文字组件单测、真实 `360×780` 无头排版断言与零图形红线 | `pnpm --filter @wuxia/mobile-web test` 全绿（含 Voronoi 22px 委托命中、回看冻结裁剪、`400ms` 双重防误触、IndexedDB 主备回退与三主题渲染）；基于本机 WSL 已缓存 `chrome-headless-shell` 必跑 `apps/mobile-web/tests/viewport-smoke.mjs`（实测 `360×780` 下 `17px` 与 `21px` 字号 `scrollWidth <= 360`、固定壳层不破高、底部指令盒高 `>= 44px`、`ascii_layout` 与战后确认单行零折行）；`pnpm check:zero-graphics` 确认 `0 <svg / 0 <canvas / 0 图标库 / 0 Emoji`；`dist-pwa/` JS+CSS gzip `< 150 KB` |
| **M0-G6** | 双模型多轮并发 CR 与 `/ws` 卫生 | 6 项 M0 任务全部经双模型独立并发 CR + Round 2 重复复核至 `P0=0, P1=0` 双签 `PASS`；`ws.py doctor` 输出 `0 errors, 0 warnings` 且 `ws.py board --check` 退出码 `0` |

---

## 三、依赖拓扑与并发调度方案（Mermaid DAG）

### 3.1 四波次（Wave 1–4）依赖拓扑图

```mermaid
flowchart TD
    W0["Phase 0 已封板归档 (4 tasks sealed)"] --> T1["Wave 1 串行底座: 20261227_m0_repo_bootstrap"]
    T1 --> G1{"Wave 1 快速 CR 门禁 (锁定 pnpm-lock 与 4 子包 manifest)"}

    G1 --> T2["Wave 2 并发 A: 20261227_m0_content_schema"]
    G1 --> T3["Wave 2 并发 B: 20261227_m0_core_engine"]
    T2 -. "Checkpoint 1: 冻结 src/types.ts 契约签名" .-> T3

    T2 --> G2{"Wave 2 双模型并发 CR (Round 1 -> 修订 -> Round 2 复核)"}
    T3 --> G2

    G2 --> T4["Wave 3 并发 A: 20261227_m0_cli_runner"]
    G2 --> T5["Wave 3 并发 B: 20261227_m0_pwa_shell"]
    T3 -. "可选提前搭接: Engine 导出签名冻结后预建 UI/CLI 骨架" .-> T4
    T3 -. "可选提前搭接: Engine 导出签名冻结后预建 UI/CLI 骨架" .-> T5

    T4 --> T6["Wave 4 总控验收: 20261227_m0_cr_gate"]
    T5 --> T6
    T6 --> DONE["M0 双签 PASS 封板 (CLI + Web 最小可玩竖切片交付)"]
```

### 3.2 防并发写冲突核心工程设计（根除 `pnpm-lock.yaml` 与 Scope 竞态）

1. **单次锁依赖机制（消除并行 `pnpm install` 损坏 `node_modules`）**：
   - `20261227_m0_repo_bootstrap`（Wave 1，**强制串行先于所有编码任务**）一次性声明并创建根目录与 4 个子包的最小 `package.json`（预锁定全部 M0 依赖：`typescript`、`vitest`、`@vitest/coverage-v8`、`tsx`、`eslint`、`@typescript-eslint/*`、`zod`、`yaml`、`fflate`、`react`、`react-dom`、`zustand`、`vite`、`@vitejs/plugin-react`、`vite-plugin-pwa`、`tailwindcss`、`@tailwindcss/vite`、`jsdom`、`@testing-library/react`、`fake-indexeddb`），并在锁定工具链下执行**唯一一次权威 `pnpm install`** 冻结 `pnpm-lock.yaml` 与 `workspace:*` 内部链接。
   - **Wave 2 与 Wave 3 的并发工人严禁触碰任意 `package.json` 或 `pnpm-lock.yaml`，严禁私自并发执行 `pnpm install` / `pnpm add`**；若开发期间确需增补新依赖，必须向 `coordinator`/`pm-planner` 发起变更申请，串行暂停窗口统一更新锁文件。
2. **静态与运行态双重 Scope 100% 正交与强类型跨包边界（闭环 `PM-R1-01` / `PM-R1-02`）**：
   - 经自动化段前缀检测验证，当前 `/ws` 工作板中 6 个活跃 M0 任务的全部 `--scope` 路径（已含各自必写的 `dist`/`dist-pwa`/`dist-cap`/`coverage`/`.saves` 输出目录）满足**任意两两之间 0 段前缀重叠**（`Active tasks: 6, Total scopes: 45, Scope conflicts: 0`）。
   - **唯一标准 Bundle 产物与零类型拓宽导出表**：M0 唯一编译产物路径统一锁定为 `packages/content-schema/dist/anping-demo.bundle.json`（已被根 `.gitignore` 的 `dist/` 忽略）。为同时隔离 Node `fs` 与杜绝 `resolveJsonModule` 将字面量联合拓宽为 `string` 引发 `tsc --noEmit` 失败，`packages/content-schema/package.json` 在 Wave 1 冻结以下双入口导出：
     - `"."` → `"./src/index.ts"`：仅导出纯 TS 类型（含 `SectMetaDef`）与**零 Node 依赖的纯函数 `createContentRegistry(bundle: ContentBundle): ContentRegistry`**（明确归属 `@wuxia/content-schema`）；
     - `"./bundle"` → `"./src/bundle.ts"`：强类型包装模块，导入 `../dist/anping-demo.bundle.json` 并以强类型 `ContentBundle` 及 `loadAnpingDemoRegistry(): ContentRegistry` 导出供 `apps/cli-runner` 与 `apps/mobile-web` 消费；
     - Node 侧 YAML 编译与 L1/L2a Lint CLI 独立置于 `packages/content-schema/src/cli.ts`，由根 `package.json` 通过 `tsx` 直调，绝不混入 `"."` 或 `"./bundle"`。
3. **Wave 2 契约先行与明确就绪通知时序（闭环 `PM-R1-02`）**：
   - Wave 2 并发启动（`t=0`）时：`m0_content_schema` 优先完成 **Checkpoint 1**——落盘 `packages/content-schema/src/types.ts` 与零 Node 依赖的 `src/index.ts`（含 `createContentRegistry`，此时暂不引入依赖未生成 JSON 的 `src/bundle.ts`），本地自测 `tsc --noEmit` 通过后立即在板发 `@engine-architect [checkpoint-1] @wuxia/content-schema 类型与 Registry 契约已冻结`；
   - 与此同时，`m0_core_engine` 在 `t=0` 先行并发实现零外部包依赖模块（`Xoshiro128**` PRNG、基础数学公式、`SaveState`/`WXM1` `fflate` 编解码与单测），收到 Checkpoint 1 通知后立刻绑定 `@wuxia/content-schema`（`"."` 入口）完成其余子系统，无需等待 `anping-demo.bundle.json` 即可全速推进。

---

## 四、工具链一手实测结论与跨系统防踩坑策略

### 4.1 本机 Windows 与 WSL (`Ubuntu-24.04`) 一手核验基线

经 2026-12-27 直接在宿主机 PowerShell 5.1 与 WSL `Ubuntu-24.04` 实测确认（全部为**明确结论**）：

| 检测项 | Windows 原生 (`D:\projects\wuxia-mud`) | WSL `Ubuntu-24.04` (`/mnt/d/projects/wuxia-mud`) |
|---|---|---|
| **Node.js** | `NOT_FOUND`（未安装） | **已通过 `nvm` 安装 `v22.22.3` 与 `v20.20.2`**；注意 `nvm default` 指向 `v20.20.2`、非交互登录 `PATH` 无 `node`，且**独立实测发现 `~/.bashrc` 末尾将 `/home/hy/.local/node/node-v24.22.0-linux-x64/bin`（`node v24.22.0` + `pnpm 11.28.6`）置于交互式 PATH 最前**（故严禁 `bash -ic`！） |
| **npm / corepack / pnpm** | `npm / npx / corepack / pnpm` 全部 `NOT_FOUND` | `v22` 内置 `npm` 与 `corepack 0.34.6` 已存在；非交互下 `pnpm` 未激活（须在 `v22.22.3` 下 `corepack enable pnpm` 锁定 `10.34.10`） |
| **包源网络连通性** | 系统代理 `127.0.0.1:7897`；`winget` 可用（`choco/scoop/fnm/nvm/volta` 均无） | 实测 `curl -sI https://registry.npmjs.org/` 与 `node v22` `fetch("https://registry.npmjs.org/pnpm/10.34.10")` 均直接返回 **`HTTP 200`**（虽有 NAT 模式下 localhost 代理未镜像告警，但公网 npm registry 直连畅通） |
| **Git / Python / Java** | `git 2.54.0.windows.1`、`py -3` (`Python 3.14.8`)；尚无 `.git` | `git` (`/usr/bin/git`)、`python3` (`/usr/bin/python3`)、`java`（仅 OpenJDK 21 JRE，无 `javac`/`gradle`/`adb`） |
| **浏览器与测试环境** | Chrome 与 Edge 均已安装 | 系统无 `chromium`/`firefox`，但 `~/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell` 实测可零下载直跑，返回 **`Google Chrome for Testing 156.0.8078.4` (`exit=0`)** |
| **跨系统挂载与网络模式** | 原生 NTFS；`%USERPROFILE%\.wslconfig` 仅含 `vmIdleTimeout=-1` | `/mnt/d` 为 **`9p` (`drvfs`) 挂载**（独立实测支持 POSIX 相对 `ln -s` 符号链接），`/home/hy/projects -> /mnt/d/projects` 软链接已存在；处于 **WSL2 NAT 模式**（未开启 `networkingMode=mirrored`） |

### 4.2 零歧义 M0 执行面决策（严禁跨系统混用 `node_modules`）

遵循 `projects-workspace.md` §2–§3（路径隔离、OS 原生依赖与 `node_modules` 绝不跨端混用）与 `03` §1.4，做出如下**零歧义工程决策**：

> **【M0 生效执行面拍板】**
> - **默认即刻执行面（路径 B · 纯 WSL `Ubuntu-24.04` Node `v22.22.3` + `pnpm` 单轨）**：鉴于 Windows 原生当前无 Node/pnpm，而 WSL `Ubuntu-24.04` 已就绪 Node `v22.22.3`、`corepack 0.34.6` 且实测直连 `registry.npmjs.org` 返回 `HTTP/2 200`，为确保 M0 多 Agent 团队**无需停工等待即可立即推进编码、单测、CLI 试玩与 Vite 构建**，M0 全程默认锁定在 **WSL `Ubuntu-24.04`（Linux 路径 `/mnt/d/projects/wuxia-mud`）** 单端执行所有 Node/pnpm 命令。
> - **唯一前置覆写口（路径 A · 纯 Windows 原生 Node 22 LTS）**：仅当用户在 `m0_repo_bootstrap` 认领开工**之前**先在 Windows 安装 Node 22 LTS（`winget install -e --id OpenJS.NodeJS.LTS` + `corepack enable pnpm`）并由 `coordinator` 通告切换时，全队才切换为纯 Windows 原生执行面。**一旦 `m0_repo_bootstrap` 执行完 `pnpm install`，整个 M0 期间绝对禁止在另一侧 OS 运行 `pnpm` / `node` / `vite` / `vitest`！**
> - **`/ws` 任务板统一执行端**：`ws.py` 为纯 Python stdlib 无原生二进制依赖，继续统一由 Windows 侧 `py -3 C:\Users\youhu\.gemini\config\skills\ws\scripts\ws.py --root D:\projects\wuxia-mud` 操作，不混传 `/mnt/d` 路径，避免跨 OS 锁识别与命名空间差异。

### 4.3 WSL `/mnt/d`（9P DrvFS）防踩坑 5 条硬措施

1. **统一封装脚本、严禁交互式 `bash -ic` 与安全缓存变量（闭环 `PM-R1-03`）**：
   - 实测存在两大隐形踩坑点：① Windows PowerShell 5.1 向 `wsl bash -lc` 传复杂引号或管道文本会触发双引号剥离与 UTF-8 BOM 语法错误；② 本机 WSL `~/.bashrc` 末尾硬编码了 `node v24.22.0 + pnpm 11.28.6` 抢占交互式 PATH。
   - **硬性禁令**：M0 全程**严禁使用 `wsl -- bash -ic`**（交互式 Shell），所有 Node/pnpm 命令**唯一允许**经由 `m0_repo_bootstrap` 固化的非交互封装脚本 `scripts/wsl-pnpm.sh`（UTF-8 无 BOM + LF）执行；同时**严禁使用 `VITE_` 前缀命名缓存目录环境变量**（Vite 原生不读 `VITE_CACHE_DIR`，反而会把 `VITE_*` 注入前端客户端包泄漏宿主机路径！），统一改用 **`WUXIA_VITE_CACHE_DIR`** 并在 `apps/mobile-web/vite.config.ts` 中显式绑定 `cacheDir`：
     ```bash
     #!/usr/bin/env bash
     set -euo pipefail
     export PATH="/home/hy/.nvm/versions/node/v22.22.3/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
     export WUXIA_VITE_CACHE_DIR="/tmp/wuxia-mud-vite-cache"
     node_ver="$(node -v)"
     if [[ "$node_ver" != "v22.22.3" ]]; then
       echo "[wsl-pnpm] expected node v22.22.3, got $node_ver" >&2
       exit 1
     fi
     cd /mnt/d/projects/wuxia-mud
     exec pnpm "$@"
     ```
   - 任何 Agent 在 Windows PowerShell 中触发构建/测试时，统一调用零引号歧义的单一命令（保留真实退出码，严禁接 `tee` 吞码）：
     ```powershell
     wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh test
     if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
     ```
2. **pnpm 首次激活、锁版本与 `esbuild` 构建脚本白名单**：经一手核验 `registry.npmjs.org/pnpm` `dist-tags`（`latest-10: 10.34.10`、`latest-11: 11.29.1`、`latest: 12.31.0`），在 `m0_repo_bootstrap` 内于非交互 WSL 下执行一次：
   `export PATH="/home/hy/.nvm/versions/node/v22.22.3/bin:$PATH"; corepack enable pnpm; corepack prepare pnpm@10.34.10 --activate`（稳定 `v10` 末代维护版），将 `"packageManager": "pnpm@10.34.10"` 与 `"pnpm": { "onlyBuiltDependencies": ["esbuild"] }`（防止 `pnpm@10` 默认拦截 `esbuild` postinstall）锁定写入根 `package.json`；并在 `scripts/wsl-pnpm.sh` 激活后校验 `pnpm -v == 10.34.10`。
3. **跨挂载点 I/O 与缓存隔离**：
   - 根 `.npmrc` 显式配置 `package-import-method=copy`（实测 `/mnt/d` 9P DrvFS 原生支持 POSIX 相对软链，可保留默认 pnpm 严格隔离布局；若出现极少数 DrvFS 符号链接异常再回退 `node-linker=hoisted` 并以 ESLint 边界规则兜底）；
   - `pnpm` 全局 store 保持在 WSL 原生 ext4（`~/.local/share/pnpm/store`）；Vite 预构建缓存由 `apps/mobile-web/vite.config.ts` 显式读取 `cacheDir: process.env.WUXIA_VITE_CACHE_DIR || 'node_modules/.vite'` 落于 WSL 原生 `/tmp/wuxia-mud-vite-cache`；`vite.config.ts` 仅在检测到 `process.env.WSL_DISTRO_NAME` 且运行 `serve`（dev）时启用 `server.watch.usePolling: true, interval: 300`。
4. **NAT 模式下预览与真机调试实况**：
   - **M0 本机验收**：WSL2 默认将 `localhost` 端口转发给 Windows，在 WSL 启动 `vite --host 127.0.0.1 --port 5173` 后，Windows 原生 Chrome/Edge 可直接访问 `http://localhost:5173` 并以 DevTools `360×780` 仿真验收；
   - **同 Wi-Fi 安卓真机调试**：WSL2 NAT 模式下局域网手机不可直连 WSL 虚拟网卡，需等待切换路径 A（Windows Node 22）、或在 `.wslconfig` 配置 `networkingMode=mirrored` 重启 WSL、或推送 HTTPS 静态预览站（M1 CI APK 则直接侧载安装，完全不依赖本机局域网）。
5. **未来切换至路径 A（Windows 原生 Node 22）的 3 步无损迁移 SOP**：
   1. 关闭全部 WSL Node/Vite 进程，彻底删除仓库内所有 `node_modules/`（根 + `packages/*/node_modules` + `apps/*/node_modules`）及 `/tmp/wuxia-mud-vite-cache`；
   2. 在 Windows 安装 Node 22 LTS（`winget install -e --id OpenJS.NodeJS.LTS`），新开 PowerShell 执行 `corepack enable pnpm`；
   3. 在 `D:\projects\wuxia-mud` 下执行 `pnpm install --frozen-lockfile` 重建 Win32 原生二进制（`@esbuild/win32-x64` / `@rollup/rollup-win32-x64-msvc`）并重跑 `pnpm -r test` 复核通过。

---

## 五、M0 任务清单、正交 Scope 与验收/CR 门禁矩阵

### 5.1 Phase 0 非阻塞实施备忘（`D-R2-04`, `E-R2-01..03`）全量闭环映射表

| 来源编号 | 原备忘内容 | M0 承接任务 | 具体落盘与可验证断言 |
|---|---|---|---|
| **`E-R2-01`** | 根 `.gitignore` 补齐 `dist-pwa/`、`dist-cap/`、`apps/**/dist*/`、`apps/**/android/app/src/main/assets/public/` | `20261227_m0_repo_bootstrap` | 更新 `D:\projects\wuxia-mud\.gitignore` 并增列 `apps/cli-runner/.saves/`（及防御性忽略 `content/.generated/`；M0 唯一标准 Bundle 产物固定输出至 `packages/content-schema/dist/anping-demo.bundle.json`）；由脚本断言全部忽略条目存在（在任何 `git init` 前完成） |
| **`D-R2-04`** & **`E-R2-02`** | 锁定 `02` §5.3 洁净室正式定名表，消除黄灯占位名（`平安镇` → `安平镇`、`兽王派` → `万兽山庄` 等） | `20261227_m0_content_schema` | 建立 `content/core/naming.yaml` 单一洁净室定名表并纳入 `SectMetaDef` 声明式门派先天倾向元数据；Demo 内容包强制命名 `content/packs/anping_demo/`；`scripts/check-cleanroom.mjs` 将 `平安镇`/`兽王派` 与红灯专名一并拦截 |
| **`E-R2-03`** | `inline_inspectables` 支持 `once?: boolean`、`visibility_condition`、`enable_condition` 及 `keyword ∈ node.desc` 校验；`EngineQuery.selectSectAffinityHints` 与 `BatchPlan.kind: 'learn'` 入正式 TS 类型 | `20261227_m0_content_schema` + `20261227_m0_core_engine` | `content-schema` Zod Schema 与 L2a Lint 强制校验 `keyword ∈ node.desc` 与 `once`/条件字段，并将 `SectMetaDef` 随 Bundle 注入 `ContentRegistry.sectsMeta`；`engine` 正式导出 `BatchPlan.kind` 含 `'learn'` 及纯数据驱动（0 硬编码 ID）的 `EngineQuery.selectSectAffinityHints` |
| **CR3 TS 字面量备忘** | 统一 `BatchPlan.kind` 与 `npcCombatEntryMode: 'dual' \| 'single'` 单一 TS 枚举真相源 | `20261227_m0_core_engine` | 以 `packages/engine/src/types.ts` 导出的正式联合类型为全库唯一真相源，UI/CLI 严禁自定义重复字面量类型 |

---

### 5.2 六项 M0 `/ws` 任务明细卡

> 下表所有验收命令在当前锁定的路径 B（WSL 单轨）下均通过 `scripts/wsl-pnpm.sh <args>` 执行（若开工前切换为路径 A，则直接用 Windows PowerShell `pnpm <args>` 等价执行）。

#### 任务 1：`20261227_m0_repo_bootstrap`（Wave 1 · P0 · 串行阻塞门）
- **建议责任角色**：`infra-builder`（工程基建工程师，单人串行落地）
- **严格 `/ws` Scope（13 项，与其余 5 任务 0 重叠）**：
  `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.base.json`, `.gitignore`, `.npmrc`, `eslint.config.mjs`, `README.md`, `scripts`, `packages/content-schema/package.json`, `packages/engine/package.json`, `apps/cli-runner/package.json`, `apps/mobile-web/package.json`
- **核心交付物**：
  1. 补全根 `.gitignore`（闭环 `E-R2-01` & `PM-R1-01`：`dist-pwa/`, `dist-cap/`, `apps/**/dist*/`, `apps/**/android/app/src/main/assets/public/`, `apps/cli-runner/.saves/`, `content/.generated/`；保持 `refs/` 与密钥/APK 忽略）。
  2. 根 `package.json`（声明 `"packageManager": "pnpm@10.34.10"`、`"private": true`、`"pnpm": { "onlyBuiltDependencies": ["esbuild"] }` 及零吞参统一根脚本：`typecheck`, `lint`, `content:lint` 直调 `tsx packages/content-schema/src/cli.ts lint`, `content:build` 直调 `tsx packages/content-schema/src/cli.ts build`, `test`, `play:cli` 直调 `tsx apps/cli-runner/src/cli.ts` 杜绝嵌套 `pnpm` 吞 `--seed`/`--commands` 参数, `dev:web`, `build:pwa`, `build:cap`, `check:cleanroom`, `check:zero-graphics`）、`pnpm-workspace.yaml`、`tsconfig.base.json`（strict 模式 + 明确 `exclude: ["refs"]`）、`.npmrc`（`package-import-method=copy`）。
  3. 4 个子包最小 `package.json`：
     - `@wuxia/content-schema`：冻结 `"exports": { ".": "./src/index.ts", "./bundle": "./src/bundle.ts" }`（零 JSON 宽类型污染、零 Node `fs` 混入）；
     - `@wuxia/engine`：零 DOM/零前端依赖，显式声明 `"test": "vitest run"` 与 `"test:coverage": "vitest run --coverage"`；
     - `@wuxia/cli-runner` 与 `@wuxia/mobile-web`（零图标库/零动画库；`mobile-web` 显式声明 `preview` 与 `test:viewport` 脚本）；
     并执行单次权威 `pnpm install` 冻结 `pnpm-lock.yaml`。
  4. `eslint.config.mjs`：硬性禁止 `packages/engine/src/**` 导入 `react` / `react-dom` / `@capacitor/*` / `window` / `document` 及 `refs/` 路径；禁止 `apps/mobile-web/src/**` 导入任何第三方图标库或动画库。
  5. 守卫与封装脚本（闭环 `PM-R1-03` & `PM-R1-05`）：
     - `scripts/wsl-pnpm.sh`（固定 WSL Node `v22.22.3` + `WUXIA_VITE_CACHE_DIR` + 版本自检，严禁 `bash -ic`）；
     - `scripts/check-cleanroom.mjs`：**精确扫描** `packages/**`、`apps/**`、`content/**`（显式排除 `node_modules/`、`dist*/`、`coverage/`、`scripts/`、`docs/`、`refs/`、`workspace/`，防止脚本自身黑名单词表与调研文档自命中），拦截 `refs/` 引用与 `02` §5.2–5.3 红/黄灯黑名单词；
     - `scripts/check-zero-graphics.mjs`：**精确扫描** `packages/*/src/**`、`apps/*/src/**`、`apps/*/index.html`、`apps/*/public/**`、`content/**` 及 `apps/mobile-web/package.json` 依赖表（豁免 `scripts/` 及 `packages/content-schema/tests/**` 中专用于验证 Schema 拒绝非法 `map_coord`/图片字段的负例夹具），拦截 `<svg` / `<canvas` / 图标库 / 动画库 / Emoji / SVG data URI；
     - `README.md`（写清项目定位、工具链单轨铁律、禁 `bash -ic` 警示与启动命令）。
  6. **Git 安全提示**：本任务不擅自执行 `git commit` / `git push`；若需初始化 `git init`，须经用户确认且必须在 `.gitignore` 补齐后进行。
- **可量化验收命令**：
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh -v`（确认锁定 `pnpm 10.34.10` 与 `node v22.22.3`）
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh list -r --depth 0`（确认 4 个 workspace 包链接完整）
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:cleanroom`（退出码 `0`）
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:zero-graphics`（退出码 `0`）
  - 核查 `.gitignore` 包含全部 `E-R2-01` 规则及 `refs/`、`*.jks`、`*.keystore`
- **CR 门禁清单**：Wave 1 快速双视角审查（检查依赖许可全为 MIT/Apache-2.0/BSD、无多余 M1/M3 依赖如 Capacitor/inkjs/lucide-react、ESLint 边界生效、`pnpm-lock.yaml` 洁净无冲突）。

---

#### 任务 2：`20261227_m0_content_schema`（Wave 2 · P0 · 与 `m0_core_engine` 并发）
- **建议责任角色**：`content-engineer`（Schema 与内容工具链工程师）
- **严格 `/ws` Scope（8 项，含编译与覆盖率写盘目录）**：
  `packages/content-schema/src`, `packages/content-schema/tests`, `packages/content-schema/tsconfig.json`, `packages/content-schema/vitest.config.ts`, `packages/content-schema/dist`, `packages/content-schema/coverage`, `content/core`, `content/packs/anping_demo`
- **核心交付物**：
  1. **Checkpoint 1（优先冻结并 `@engine-architect` 通知并发对接）**：
     - `packages/content-schema/src/types.ts`（覆盖 `ContentBundle`, `ContentRegistry`, `SectMetaDef`, `NodeDef`, `AsciiLayoutDef`, `InlineInspectableDef` 含 `once`/`visibility_condition`/`enable_condition`, `NpcDef` 含 `alignment` + 有符号 `kill_morals_delta`, `SkillDef`, `ItemDef`, `DialogueDef` 含 `lines[]` + 双条件, `ConditionExpr`, `EffectExpr`, `BalanceConfig`, `RealmsConfig`）；
     - `packages/content-schema/src/index.ts`（零 Node `fs` 依赖，导出全部纯 TS 类型、Zod Schema 与纯函数 `createContentRegistry(bundle: ContentBundle): ContentRegistry`，并自测 `tsc --noEmit` 通过）。
  2. **Zod L1 Schema + L2a Lint + JSON Bundle 编译器（`src/cli.ts`）+ 强类型 Bundle 包装（`src/bundle.ts`）**：
     - 校验必填字段、数值范围、全局跨 Pack ID 唯一性，**拒绝任何残留 `map_coord` / 图片路径字段**；
     - L2a 校验 `exits[].target`、`node.npcs[]`、`npc.dialogue_root`、`teachable_skills[].skill_id`、`drops[].item_id`、`effects` 引用目标均真实存在；
     - 落实 `E-R2-03`：校验每条 `inline_inspectables[].keyword` 必存在于对应 `node.desc` 中；
     - 校验 `ascii_layout.max_cols <= 14` 且全字符属 Fullwidth/Wide、节点零坐标重叠；
     - Node CLI `src/cli.ts` 通过 `pnpm content:build` 生成带 `contentHash`（SHA-256）的唯一标准产物 `packages/content-schema/dist/anping-demo.bundle.json`；
     - `packages/content-schema/src/bundle.ts`（映射为 `"./bundle"` 导出）导入该 JSON 并经强类型 Schema 解析导出 `anpingDemoBundle: ContentBundle` 与 `loadAnpingDemoRegistry(): ContentRegistry`，彻底消除 TS `strict` 下 JSON 字面量拓宽为 `string` 报错。
  3. **`content/core/` 全局底座（闭环 `D-R2-04` 与 `PM-R1-02`）**：
     - `naming.yaml`（严格锁定 `02` §5.3 洁净室正式定名表：`安平镇`、`北境堡寨·八卦门`、`栖霞峰·花间阁`、`五指山·赤莲教`、`东海孤岛·玄影门`、`云台山·玄真观`、`寒玉山寨·凌雪剑派`、`长白林海·万兽山庄`、`茅山·天师道`、`逍遥散人`，并附各门派声明式 `SectMetaDef` 先天四维契合条件与非剧透提示文案，供 `selectSectAffinityHints` 零硬编码消费）；
     - `realms.yaml`（精确 `0..49` 共 50 档规范简体评价：`0 不堪一击` … `11 粗通皮毛` … `18 青出于蓝` … `22 了然于胸` … `42 震古烁今` … `49 返璞归真` + 6 级出手轻重 `[极轻,很轻,不轻,不重,很重,极重]` + 11 级内外伤态 + 最小战报伤词与受击部位库）；
     - `balance.yaml`（三次方攻防参数、兵刃加力÷6、空手 25% 内伤、离散时钟 `15s/60s/180s/300s`、流畅/经典年龄系数、离线 8h 冻结开关、`briefMode` 默认值）；
     - `basic-skills.yaml` & `common-items.yaml`（最小基本功 5–6 门 + 1 门入门剑/拳演示武学含 1 个外功绝招；基础食物/水/金创药/长剑/1 件测试 `key_item: true` 奇物信物）。
  4. **`content/packs/anping_demo/` 最小竖切片（严格控量：3 节点 / 2 原创 NPC）**：
     - **3 节点**：`anping_west`（安平镇西街，含可重复【老水井】意象词）、`anping_inn`（悦来客栈，含 `once: true`【斑驳木箱】意象词）、`anping_north_road`（北郊林道），配 1 份 `≤ 14` 全角格 `ascii_layout` 局部简图；
     - **2 NPC（100% 洁净室原创）**：
       - `npc_wu_instructor`（安平武馆周教头，`alignment: 'righteous'`, `kill_morals_delta: -6`，支持多段 `lines[]` 对话、1 条 `visibility_condition` 隐藏选项 + 1 条 `enable_condition` 锁标选项、传授基础武学、支持安全切磋）；
       - `npc_evil_ruffian`（黑风口拦路恶徒，`alignment: 'evil'`, `kill_morals_delta: 4`，支持安全切磋与生死决斗、掉落金创药与碎银、验证正邪劈杀动态文案）。
- **可量化验收命令（严格按 `lint -> build -> typecheck -> test` 顺序）**：
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:lint`（0 Error）
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:build`（生成 `packages/content-schema/dist/anping-demo.bundle.json`）
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/content-schema typecheck`（验证 `src/bundle.ts` 强类型包装 0 报错）
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/content-schema test`（含正例编译 + 负例单测：悬空 ID、重名 ID、`keyword` 不在 `desc`、`ascii_layout > 14` 格、非法图形字段均必须报错拦截）
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:cleanroom`（0 违规）
- **CR 门禁清单**：双模型并发审阅（领域视角核对 50 档索引 `0..49` 与 `02` §5.3 定名表 100% 一致、无红/黄灯污染、无从 `refs/` 导出痕迹；工程视角核对 L1/L2a 负例测试有效性、`ascii_layout` 码点纯全角性、`anping_demo` 严守 3 节点 / 2 NPC 无膨胀）。

---

#### 任务 3：`20261227_m0_core_engine`（Wave 2 · P0 · 与 `m0_content_schema` 并发）
- **建议责任角色**：`engine-architect`（核心引擎工程师）
- **严格 `/ws` Scope（6 项，含构建与覆盖率写盘目录）**：
  `packages/engine/src`, `packages/engine/tests`, `packages/engine/tsconfig.json`, `packages/engine/vitest.config.ts`, `packages/engine/dist`, `packages/engine/coverage`
- **核心交付物（严格切分 M0 必做核心 vs M1 延后钩子，闭环 `PM-R1-04` 防范围膨胀）**：
  1. **确定性 PRNG**：可序列化 `Xoshiro128**`（存入 `SaveState.rngState`，全引擎严禁调用 `Math.random()` / `Date.now()`）。
  2. **核心属性、三层血量、6 武学槽与 50 档评价**：
     - 先天四维（每项 `10–30`、总和 `80`）、性别 `0/1/2`、容貌/福缘派生；后天四维上限 `255`；
     - `full_hp = 100 + floor(maxfp / 4) + (min(age, 29) - 14) * 20`、`hp ≤ maxhp ≤ full_hp`、内力与 `+加力`（`mp / maxmp / mpPlus` 仅保留同构状态字段与空态兼容，保证 `selectStatusHeader` 五位数三资源单测可验证）；
     - 6 武学槽有效等级 `floor(basicLv / 2) + specialLv` 及严格兵器/招架失配退化规则；
     - 角色综合评价 `S = floor((attackEff + floor((dodgeEff + parryEff) / 2)) / 3)` → `min(floor(S / 5), 49)` 与单门评价 `min(floor(lv / 5), 49)`。
  3. **M0 物理回合战斗 FSM 与道德结算**：
     - 物理三次方 `kf_power` 攻防、轻功闪避（`Miss.1`）→ 招架完全格挡（`Miss.2`）双重完全免伤、持兵刃加力 `floor(fpAdd / 6)`、空手 25% 概率内伤、**1 个演示外功绝招（含施招自僵直 `self_stun_rounds`）**与逃跑公式；
     - 战中绝对禁止内力疗伤（仅允许丹药治内伤）；支持 `combatFreeActionMode: 'balanced' | 'classic_free'` 与 `npcCombatEntryMode: 'dual' | 'single'`（安全切磋零掉落/零损耗/无劈杀）；
     - 道德双坐标：主角 `morals` 中线 `128` vs NPC `alignment` + 有符号 `kill_morals_delta`（恶人主角杀正派扣减减半、恶人杀恶徒不洗白，按极性动态生成劈杀 `confirmSpec.warningText`）；
     - 四拍评书战报 `combat_turn.beats[]`（起势 → 拆招 → 定伤 `applyFrameAtBeat: true` → 态势）+ `frameSnapshot`。
  4. **基础修炼、离散时钟与中断步进**：
     - 请教（`exp >= lv^3 / 10`、升级 `(lv+1)^2`）、练功（禁内伤 `maxhp == full_hp` 且 `maxfp >= effLv * 10`）、打坐（蓄满 `2 * maxfp` 突破 `+1`）、脱战疗伤；
     - `virtualTimeSec` 离散时钟（步行 `+15s`、每升 1 级 `+180s`、每破 `+10` 上限 `+300s`、前台修炼每 `60s` 扣食水 `-1` 且 `<20%` 自动中断、归零不扣血；`resolveOfflineSession` 8h 封顶、冻结食水与年龄、拦截时钟回拨）；
     - `createBatchStepper`（可中断分片迭代，产出带固定 `replaceKey` 的 `TextBlock`）与 `stepBatch`（`BatchPlan.kind` 含 `'learn' | 'practice' | 'meditate_fp' | 'meditate_mp' | 'walk_path'` 与 `granularity` 三档，M0 核心实测前 3 类 + 步行，`'meditate_mp'` 保留接口契约与空态安全返回）。
  5. **`PureTextFormatter`、`EngineQuery` 与指令归一**：
     - 零 DOM 产出 7 类 `TextBlock` 与 9 类 `TextSpan`（含逐项 `confirmSpec`、`replaceKey`、`beats[]`、`>4` 拥挤房间分级折叠、`briefMode` 首访详景/熟路简景）；
     - 完整暴露 `EngineQuery`（`selectStatusHeader` 含超万紧凑格式、`formatCliStatusLine`、`selectRoomQuickSummary`、`selectSceneTextView`、`selectAsciiMap` 动态全角栅格、`selectNpcTextSheet`、`selectDialogueTextFrame`、`selectCombatTextDeck` 含动态 `actionCostTag`、`selectCharacterTextSheet`、`selectSkillsTextList`、`selectInventoryTextList`、`selectJournalTextList`、`selectSectAffinityHints` 纯数据驱动消费 `reg.sectsMeta`、`previewEquipTextDiff`、`explainConditions`）；
     - `GameState.previousNodeId` 在强制传送 / 战败还阳 / `one_way` 单向出口时置 `null` 不变量（单测覆盖）；`parseTextCommand` 短指令解析。
  6. **本地存档 v1 与 `WXM1` 压缩密令**：
     - `SaveState v1` JSON 序列化/反序列化 + SHA-256 校验 + 未来版本 `schema_version > 1` 拒绝覆盖保护；
     - `fflate`（纯 JS MIT）剥离 `recentLogs` 编码 `WXM1.<b64>.<crc32>`，单测硬断言完整状态密令 `≤ 3,000` 字符且篡改/截断 1 字符必报错拦截；
     - 导出空壳 `SyncAdapter` 接口类型（M0 零网络实现）。
  7. **【明确延后至 M1，M0 严禁提前膨胀实现】**：茅山法术命中先乘后除/内力反弹（`+target.fp_plus`）/三连法术/冰冻烧毁、`Miss.3` 残影分身、烟幕/变鹰/红莲出世持续多回合 Buff 回滚、商店当铺、三大循环任务与捕快动态缩放、9 锚点轻功飞渡运行态入口（及对应 `previousNodeId` 轻功清零分支）、自制神兵 `#31` 重铸与 10 隐藏换物。
- **可量化验收命令**：
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/engine typecheck`
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/engine lint`（含 0 DOM/React/Capacitor 与 0 业务内容 ID 字面量规则）
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/engine test:coverage`（显式脚本防 `--` 透传歧义；全部用例通过，行覆盖率 `≥ 85%`）
- **CR 门禁清单**：双模型独立并发 CR（领域视角逐式复算 `full_hp`、50 档评价、`kf_power` 三次方、兵刃÷6、空手 25% 内伤、`kill_morals_delta` 极性、离散时钟边界与无饿死逻辑，并核查未越界提前膨胀 M1 法术/商店子系统；工程视角审计 PRNG 确定性、纯函数无副作用、0 DOM / 0 业务 ID 硬编码、`beats[]` 无剧透顺序、`WXM1` 截断/坏校验测试完备性）。

---

#### 任务 4：`20261227_m0_cli_runner`（Wave 3 · P1 · 与 `m0_pwa_shell` 并发）
- **建议责任角色**：`cli-engineer`（终端试玩与剧本回归工程师）
- **严格 `/ws` Scope（7 项，含 CLI 本地存档、构建与覆盖率写盘目录）**：
  `apps/cli-runner/src`, `apps/cli-runner/tests`, `apps/cli-runner/tsconfig.json`, `apps/cli-runner/vitest.config.ts`, `apps/cli-runner/.saves`, `apps/cli-runner/dist`, `apps/cli-runner/coverage`
- **核心交付物**：
  1. 交互式终端试玩器 `pnpm play:cli`（入口 `apps/cli-runner/src/cli.ts`）：从 `@wuxia/content-schema/bundle` 加载强类型 `loadAnpingDemoRegistry()`，消费 `@wuxia/engine` 产出的 `TextBlock[]` 与 `formatCliStatusLine`，支持数字序号选行内/选项词条、输入经典 MUD 短指令（`n/s/e/w/l/back/dazuo/map/save/load/code/help/quit`）、本地 JSON 存读档（**默认统一写盘至已 `.gitignore` 的 `apps/cli-runner/.saves/`，支持 `--save-dir` 覆写，严禁写向仓库根目录**）与 `WXM1` 密令导出/导入，支持交互式两步确认（对应 `confirmSpec`）。
  2. 自动化固定 Seed 剧本回放回归测试套件（`apps/cli-runner/tests/`）：无交互驱动完整 8 步 M0 闭环（开局 → 三节点移动含 `briefMode` 与回退 → 调查【老水井】与【斑驳木箱】→ 与教头对话验证双条件分支并请教 → 打坐/练功步进 → 安全切磋 → 与恶徒生死决斗四拍战报 + 劈杀增德 → 存档恢复与 `WXM1` 密令还原），断言终态核心字段哈希与关键文本块快照 100% 确定性复现。
- **可量化验收命令**：
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/cli-runner typecheck`
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/cli-runner test`（固定 Seed 8 步闭环回归全绿）
  - 非交互命令行冒烟（直调 `tsx` 零吞参，支持 `--commands` 参数避免 PowerShell 5.1 管道 BOM 与引号转义坑）：`wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh play:cli --non-interactive --seed 20261227 --commands look,map,quit`（退出码 `0` 且输出纯文字场景与全角简图）
- **CR 门禁清单**：双模型独立并发 CR（确认 CLI 仅作表现层零重复写数值逻辑、`confirmSpec` 高危动作不可跳过确认、本地存档严格落于 `apps/cli-runner/.saves/`、固定 Seed 剧本覆盖全部 8 步且无脆弱时间依赖）。

---

#### 任务 5：`20261227_m0_pwa_shell`（Wave 3 · P1 · 与 `m0_cli_runner` 并发）
- **建议责任角色**：`web-ui-engineer`（纯文字前端壳层工程师）
- **严格 `/ws` Scope（10 项，含双目标构建与覆盖率写盘目录）**：
  `apps/mobile-web/src`, `apps/mobile-web/tests`, `apps/mobile-web/public`, `apps/mobile-web/index.html`, `apps/mobile-web/tsconfig.json`, `apps/mobile-web/vite.config.ts`, `apps/mobile-web/vitest.config.ts`, `apps/mobile-web/dist-pwa`, `apps/mobile-web/dist-cap`, `apps/mobile-web/coverage`
- **核心交付物**：
  1. **严格落实 `04` 零图形纯文字组件体系**（`apps/mobile-web/src/ui/`）：
     - `AppViewportShell`：`100vh / 100dvh / var(--app-vh)` 渐进兜底、`safe-area-inset`、**`--font-size-chrome: 14px` 与 `--font-size-body (15/17/19/21px)` 严格作用域解耦**；
     - `PureTextStatusHeader`：消费 `EngineQuery.selectStatusHeader`（五位数万字紧凑格式零折行）；
     - `PureTextScrollStage`：实现 **`22px` 容差半径 Voronoi 最近中心点委托命中**（零负 `inset` 伪元素）、`100` 块软上限 + **`.is-reviewing`（离底 `>48px`）回看期冻结头部裁剪**（临时缓冲 `200` 块）+ `overflow-anchor: auto`、以及同 `replaceKey` 原地跳字覆写；
     - `TextBlockView`、`AsciiGridBox`（CSS `repeat(14, 1em)` 字号封顶 `15px`）、`TextSpanButton`（`role="button" tabindex="0"`）、`CyclingTextControl`（限 `≤4` 档 + 长按 `400ms` 归零 + `300ms` 防抖落盘）、`TwoStepConfirmPrompt`（初态与变形态双重 `400ms` 静默锁 + `flex justify-between` 单行左右贴边）、`PureTextOverlaySheet`（人物志/武学录/行囊/舆图/江湖录/卷宗设置，保留主卷轴位置）。
  2. **三套纯文字阅读主题与双轨状态桥接**：
     - 宣纸墨韵（`paper`）、幽篁夜墨（`night`）、古屏终端（`terminal`）严格对齐 `04` §1.2 WCAG 对比度 Token 与标点双编码；
     - Zustand 双轨 Store：`committedState`（每次关键 `step` 后异步原子落盘）+ `presentedFrame`（按 `combat_turn.beats[]` 逐拍落字，仅在 `applyFrameAtBeat: true` 时刷新顶栏气血，轻触可快进至末拍）；探索态底栏常驻 `[去向(N)]·[人物(N)]·[←来路]·[修炼]·[环顾]`，剧情对话态自动收起底栏（模式 B），战斗态 3 行紧凑指令带。
  3. **纯本地离线存储、构建分流与无头浏览器真实排版脚本（闭环 `PM-R1-03` & `PM-R1-04`）**：
     - `WebPlatformAdapter`（实现 `PlatformAdapter` 接口）：IndexedDB 单事务双表原子存读档（`slots` + `slots_bak`，主槽校验失败自动回退 `.bak`），HTTPS 下静默尝试 `navigator.storage.persist()`、非 HTTPS 静默降级不报错；完整 `.json` 导出导入 + `WXM1` 密令复制/粘贴恢复；预留 `SyncAdapter` 空接口；**绝无账号登录页面或 API 请求**。
     - `vite.config.ts`：显式绑定 **`cacheDir: process.env.WUXIA_VITE_CACHE_DIR || 'node_modules/.vite'`**（彻底杜绝 `VITE_` 泄漏路径）；按 `BUILD_TARGET=pwa|cap` 分流（`pwa` 启用 `vite-plugin-pwa` 输出 `dist-pwa/`；`cap` 彻底禁用 SW 输出 `dist-cap/` 供 M1 衔接；WSL 下 dev 自动启用 `usePolling`）。
     - `apps/mobile-web/tests/viewport-smoke.mjs`（零额外 npm 依赖，使用 Node 22 原生 `fetch`/`WebSocket` 通过 CDP 直连 WSL 本地已缓存 `/home/hy/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell` 访问本地 `vite preview`）：必跑 `360×780` 视口下 `17px` 默认与 `21px` 特大字号的真实布局断言（`scrollWidth <= 360`、固定顶/底壳层高度不破框、底部可点指令盒高 `>= 44px`、展开 `ascii_layout` 零折行、战后确认单行左右贴边不折行）。
- **可量化验收命令**：
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/mobile-web typecheck`
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/mobile-web lint`
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/mobile-web test`（jsdom + Testing Library + fake-indexeddb 覆盖 Voronoi 22px 相邻行中分线无重叠、回看期冻结裁剪、`400ms` 双重防误触、四拍防剧透扣血、IndexedDB 主槽损坏自动回退 `.bak`、`WXM1` 密令导入导出、三主题切换与字号解耦）
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh build:pwa`（退出码 `0` 且验证 `dist-pwa/` JS+CSS gzip `< 150 KB`）
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport`（调用 `chrome-headless-shell` 必跑 `360×780` 真实排版断言，退出码 `0`）
  - `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:zero-graphics`（退出码 `0`）
- **CR 门禁清单**：双模型独立并发 CR（UX/排印视角严查零图形纯净度、`360×780` 无头实测证据与 `21px` 特大字无折行爆框、`TwoStepConfirmPrompt` 单行错位与双重 `400ms` 锁、无假宋体开关、无账号登录 UI；工程视角严查 UI 零重复数值计算、Voronoi 边界条件、IndexedDB 事务原子性、`WUXIA_VITE_CACHE_DIR` 不泄漏客户端、双目标 `build:pwa`/`build:cap` SW 隔离与 `100dvh` 旧 WebView 兜底）。

---

#### 任务 6：`20261227_m0_cr_gate`（Wave 4 · P0 · 总控多轮 CR 与端到端验收门禁）
- **建议责任角色**：双模型独立 CR 组——`cr-domain`（Gemini Neon XHigh / 或交叉配对）∥ `cr-engineering`（Gemini Carbon High），确保每个代码包的审阅员**与代码作者模型异构且角色严格独立**
- **严格 `/ws` Scope（1 项，双审阅员文件隔离，闭环 `PM-R1-06`）**：
  `docs/reviews/m0`（并发写隔离约定：`cr-domain` **仅写入** `docs/reviews/m0/cr-domain-m0.md`，`cr-engineering` **仅写入** `docs/reviews/m0/cr-engineering-m0.md`，按 Wave 1/2/3 分节追加、互不触碰对方文件；双签 `PASS` 后由单点主责汇总生成 `docs/reviews/m0/m0-acceptance-report.md`）
- **核心交付物**：
  1. 分波次/全量独立并发 CR 审阅报告与 Round 2 重复复核签收报告：`docs/reviews/m0/cr-domain-m0.md` 与 `docs/reviews/m0/cr-engineering-m0.md`。
  2. M0 端到端全量门禁实测证据包：`docs/reviews/m0/m0-acceptance-report.md`（记录全套自动化命令原始退出码、引擎覆盖率、`dist-pwa/` gzip 体积、CLI↔Web `WXM1` 密令双向互导实证、`chrome-headless-shell` `360×780` 真实排版断言实测结果）。
- **可量化验收命令（严格按依赖顺序串行核验，每步保留真实退出码）**：
  1. `scripts/wsl-pnpm.sh content:lint`
  2. `scripts/wsl-pnpm.sh content:build`
  3. `scripts/wsl-pnpm.sh -r typecheck`
  4. `scripts/wsl-pnpm.sh -r lint`
  5. `scripts/wsl-pnpm.sh --filter @wuxia/content-schema test`
  6. `scripts/wsl-pnpm.sh --filter @wuxia/engine test:coverage`
  7. `scripts/wsl-pnpm.sh --filter @wuxia/cli-runner test`
  8. `scripts/wsl-pnpm.sh play:cli --non-interactive --seed 20261227 --commands look,map,quit`
  9. `scripts/wsl-pnpm.sh --filter @wuxia/mobile-web test`
  10. `scripts/wsl-pnpm.sh build:pwa`
  11. `scripts/wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport`（必跑 `chrome-headless-shell` `360×780` `17px`/`21px` 真实排版断言）
  12. `scripts/wsl-pnpm.sh check:cleanroom`
  13. `scripts/wsl-pnpm.sh check:zero-graphics`
  14. Windows 侧：`py -3 C:\Users\youhu\.gemini\config\skills\ws\scripts\ws.py --root D:\projects\wuxia-mud doctor` 与 `board --check`
- **封板准出条件**：`cr-domain` 与 `cr-engineering` 均完成至少 **Round 1 独立并发审阅 + Round 2 重复回归复核**，所有问题核销至 **`P0 = 0, P1 = 0`** 并双签 `SIGN-OFF: PASS`，全部 6 项 M0 `/ws` 任务按序 `seal` 归档。

---

## 六、双模型多轮独立并发 CR + 重复 CR 质量流转机制

```mermaid
flowchart LR
    DEV["作者完成包实现与自测 (ws update/handoff -> pending_review)"] --> R1A["CR Round 1 并发 A: cr-domain (领域数值/玩法/洁净室)"]
    DEV --> R1B["CR Round 1 并发 B: cr-engineering (架构/纯文字人因/安全/测试)"]
    R1A --> J1{"双审汇总: P0=0 且 P1=0 ?"}
    R1B --> J1
    J1 -- "否 (存在 P0/P1)" --> FIX["作者按编号逐条修订并补充防复发回归单测"]
    FIX --> R2A["CR Round 2 重复复核 A: cr-domain (逐条验签 + 新风险扫雷)"]
    FIX --> R2B["CR Round 2 重复复核 B: cr-engineering (逐条验签 + 新风险扫雷)"]
    J1 -- "是 (首轮即清零仍须独立交叉复核)" --> R2A
    J1 -- "是 (首轮即清零仍须独立交叉复核)" --> R2B
    R2A --> J2{"Round 2 终审双签 PASS ?"}
    R2B --> J2
    J2 -- "否 (复发或新引入 P0/P1)" --> FIX
    J2 -- "是 (P0=0, P1=0)" --> SEAL["ws.py seal 不可变归档 (附测试命令与双签证据)"]
```

**刚性质量纪律**：
1. **作者与审阅员严格隔离（禁自审自签）**：审阅员严禁直接修改被审代码或内容文件，只将结构化问题单（编号分 `P0/P1/P2`、附精确文件行号与复现命令）写入 `docs/reviews/m0/` 并打回原作者修订。
2. **双高阶异构模型对抗**：`cr-domain` 与 `cr-engineering` 分别运行在不同高阶模型（`Gemini Neon XHigh` 与 `Gemini Carbon High`）上独立并发审阅，避免单模型思维盲区。
3. **强制重复 CR（至少两轮验证）**：即便 Round 1 发现问题已在修订后宣称解决，Round 2 必须独立重跑真实命令、逐行核对改后源码与新增回归用例，并专门扫雷修订过程是否引入新缺陷；若出现缺陷复发，须立即撤回先前通过结论并在原始失败场景复现闭环。
4. **Wave 级早截断防返工**：Wave 1（`m0_repo_bootstrap`）与 Wave 2（`m0_content_schema` + `m0_core_engine`）均在本波次内先过 CR 放行，再大规模展开 Wave 3（CLI + Web），避免底层契约瑕疵放大为全栈返工。
5. **并发 CR 独立落盘文件与 `/ws` 租约闭环规范（闭环 `PM-R1-06`）**：
   - **审阅文件零冲突**：同波次并发执行时，`cr-domain` 仅写 `docs/reviews/m0/cr-domain-m0.md`，`cr-engineering` 仅写 `docs/reviews/m0/cr-engineering-m0.md`（按 Wave 1/2/3 分节追加，严禁交叉写对方文件）；双签 `PASS` 后再由单点生成 `docs/reviews/m0/m0-acceptance-report.md`。
   - **`/ws` 租约流转纪律**：编码工人开工先 `ws.py claim <task_id> --owner <agent>`；自测通过提审 CR 时执行 `ws.py handoff <task_id> --owner <agent> --to cr-gate --status pending_review --summary "..." --next "..." --evidence "..."` 立即释放活跃租约；CR Round 1 退回修订时原作者重新 `claim` 并在修复后再次 `handoff` 释放；仅当该任务经 Round 2 双模型均签 `P0=0, P1=0` `PASS` 后，由 `coordinator`/`pm-planner` 统一执行不可变 `ws.py seal <task_id>`。

---

## 七、M0 风险登记册与 M1 衔接前置护栏

| 风险 ID | 风险类别 | 风险描述 | 概率 / 影响 | 预防措施与 M0 落地检查点 | 应急兜底方案 | 责任角色 |
|---|---|---|---|---|---|---|
| **R-01** | **工具链/跨系统** | Windows 与 WSL 混装 `node_modules`，或使用 `wsl -- bash -ic` 误触发 `.bashrc` 内 `node v24 / pnpm 11` 破坏单轨锁定 | 高 / 极高 | 锁定路径 B（纯 WSL `v22.22.3 + pnpm@10.34.10` 单轨），严禁 `bash -ic`，统一走含版本自检的 `scripts/wsl-pnpm.sh`；Wave 1 单次锁依赖，Wave 2/3 禁跑 `pnpm install` | 立即按 §4.3 3 步 SOP 清空全库 `node_modules/` 并单端重建 | `infra-builder` / `pm-planner` |
| **R-02** | **WSL 9P I/O** | `/mnt/d` 9P 挂载下 `pnpm` 跨挂载点 hardlink 失败、Vite 缓存写 9P 慢或 `VITE_` 环境变量泄漏路径进前端包 | 中 / 高 | `.npmrc` 设 `package-import-method=copy`；用非 `VITE_` 变量 `WUXIA_VITE_CACHE_DIR=/tmp/wuxia-mud-vite-cache` 并显式绑定 `vite.config.ts#cacheDir`；WSL dev 启 `usePolling` | 若 DrvFS symlink 偶发异常切 `node-linker=hoisted` 并靠 ESLint 守边界；或按路径 A 装 Windows Node 22 | `infra-builder` |
| **R-03** | **并发契约漂移** | Wave 2 `content-schema` 与 `core-engine` 并发期间类型签名分叉，或直接导 `.json` 触发 TS 宽类型报错 | 中 / 中 | `m0_content_schema` 首步完成 Checkpoint 1（冻结 `src/types.ts` + 零 Node `src/index.ts` 含 `createContentRegistry` 并 `@` 通知）；`"./bundle"` 走 `src/bundle.ts` 强类型包装；`naming.yaml` 含 `SectMetaDef` | Wave 2 CR 门禁拦截任何类型/字面量不一致，要求在进 Wave 3 前统一至单一真相源 | `content-engineer` / `engine-architect` |
| **R-04** | **浏览器打包污染** | `apps/mobile-web` 误导入含 Node `fs`/`path` 的 YAML 读取器导致 Vite 构建失败 | 中 / 高 | `packages/content-schema` 严格分离 `"."`（纯类型+`createContentRegistry`）、`"./bundle"`（`src/bundle.ts` 静态 JSON 强类型包装）与独立 Node CLI `src/cli.ts` | `pnpm build:pwa` 作为 M0 硬门禁立即暴露任何 Node 内置模块泄漏 | `content-engineer` / `web-ui-engineer` |
| **R-05** | **洁净室合规污染** | 编码或写 `anping_demo` 文案时无意带入 `refs/RMXP-Hero` 原句、红灯专名或黄灯未定名（`平安镇`/`兽王派`） | 低 / 极高 | `refs/` 严格进 `.gitignore` 与 `tsconfig exclude`；`content/core/naming.yaml` 锁定 `02` §5.3 定名表；`scripts/check-cleanroom.mjs`（白名单防自命中）全库扫描拦截 | CR 阶段任何洁净室违规直接定级 `P0` 阻断，必须彻底重写后二次复扫 | `content-engineer` / `cr-domain` |
| **R-06** | **零图形红线偷渡** | 前端开发顺手引入 `lucide-react`、内联 `<svg>`、Emoji 表情、CSS 图形血条或 `360×780` 窄屏/21px 真实爆框 | 中 / 高 | `apps/mobile-web/package.json` 在 Wave 1 冻结禁止图标/动画依赖；`scripts/check-zero-graphics.mjs` + ESLint + 必跑 `chrome-headless-shell` `360×780` 实测断言 | 发现即标 `P0` 退回，改回 `04` 标点语法与纯文字词条 | `web-ui-engineer` / `cr-engineering` |
| **R-07** | **范围膨胀拖慢可玩** | M0 开发中提前塞入茅山法术/残影/商店/任务/9 锚点轻功、L3/L5 全量 Lint、完整门派或 Capacitor Android 工程 | 中 / 高 | 严格执行 §1.2 与 §5.2 任务 3 的 M0/M1 切割红线；`pm-planner` 与 `pm-checker` 审查各任务交付边界，超出 M0 项一律剥离记入 M1/M2 backlog | 发现越界功能立即拆出暂缓，确保优先交付 CLI + Web 双端可玩竖切片 | `pm-planner` / `pm-checker` |
| **R-08** | **M1 APK 衔接返工** | M0 若忽视 Capacitor 7 与旧版 WebView 约束，M1 接入安卓 APK 时需大改构建与存储层 | 低 / 高 | **M0 零成本前置护栏**：① `.gitignore` 已含 `dist-cap/`、`assets/public/`、`*.jks`/`*.keystore`/`*.apk`（`E-R2-01`）；② `vite.config.ts` 已按 `BUILD_TARGET=pwa\|cap` 分流（`cap` 禁用 SW）；③ `PlatformAdapter` 与 `SyncAdapter` 抽象就位；④ `100vh/100dvh/--app-vh` 与 `fflate` 纯 JS 压缩直接落地 | M1 仅需新增 `apps/mobile-web/android/`、`CapacitorPlatformAdapter` 与 `.github/workflows/android-apk.yml`，零返工引擎与 UI 壳层 | `web-ui-engineer` / `infra-builder` |

---

## 八、PM 审批与开工放行流程

1. 本计划落盘至 [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md)，且 4 项 Phase 0 调研任务已完成 `seal`、6 项正交 M0 任务已建板至 [BOARD.md](file:///D:/projects/wuxia-mud/workspace/BOARD.md)（`ws doctor` `0 errors, 0 warnings`，45 条 Scope 路径两两冲突 `0`）。
2. **当前严禁提前唤醒编码工人**；先提交独立 PM 审计员 `@pm-checker`（Carbon High）执行 **PM Plan CR（Round 1 → 修订 → Round 2 复核）**，核查意见落盘至 [m0-plan-cr.md](file:///D:/projects/wuxia-mud/docs/plans/m0-plan-cr.md)。
3. 经 `@pm-planner` 与 `@pm-checker` 双签 `SIGN-OFF: PASS`（`P0=0, P1=0`）后，由 `@pm-checker` 汇总回报 `@coordinator`，由 `@coordinator` 正式派发 Wave 1（`20261227_m0_repo_bootstrap`）启动 M0 构建。

---

## 九、PM Plan CR Round 1 修订追踪表（对应 `m0-plan-cr.md`）

| CR 编号 | 级别 | 修订闭环措施与精确落盘定位 | 状态 |
|---|---|---|---|
| **`PM-R1-01`** | **P1** | 通过 `ws.py update --add-scope` 为 4 项编码任务补齐全部构建/覆盖率/CLI 存档写盘目录（`content-schema`: `dist`/`coverage`；`engine`: `dist`/`coverage`；`cli-runner`: `.saves`/`dist`/`coverage`；`mobile-web`: `dist-pwa`/`dist-cap`/`coverage`）；同步更新 §3.2、§5.1、§5.2 与 `.gitignore` 清单，统一 Bundle 唯一产物路径为 `packages/content-schema/dist/anping-demo.bundle.json`，实测 45 条 Scope 两两 `0` 冲突且 `ws doctor` `0 errors, 0 warnings` | **已闭环** |
| **`PM-R1-02`** | **P1** | §3.2 #2/#3 与 §5.2 任务 1–2 冻结 `@wuxia/content-schema` 双导出表：`"."` → `./src/index.ts`（纯类型 + 归属明确的 `createContentRegistry`），`"./bundle"` → `./src/bundle.ts`（强类型包装消除 JSON 字面量拓宽报错），Node CLI 独立置 `src/cli.ts`；在 `content/core/naming.yaml` 纳入 `SectMetaDef` 声明式门派倾向元数据消除 `selectSectAffinityHints` 与 `M0-G3` 死锁；明确 Wave 2 Checkpoint 1 就绪 `@` 通知时序与 `content:build -> typecheck` 顺序 | **已闭环** |
| **`PM-R1-03`** | **P1** | §4.1、§4.3 与 §5.2 任务 1/3/4/5 将 `VITE_CACHE_DIR` 改名为非 `VITE_` 前缀 `WUXIA_VITE_CACHE_DIR` 并在 `vite.config.ts` 显式绑定 `cacheDir`；根 `play:cli` 直调 `tsx` 防嵌套吞参、显式增设 `test:coverage`、根 `package.json` 补 `"pnpm": { "onlyBuiltDependencies": ["esbuild"] }`；明令禁止 `wsl -- bash -ic` 并在 `scripts/wsl-pnpm.sh` 增加 `node v22.22.3` 版本自检防 `.bashrc` 内 `node v24/pnpm 11` 抢占 | **已闭环** |
| **`PM-R1-04`** | **P1** | §1.2 与 §5.2 任务 3 显式切割 `m0_core_engine` M0 必做（物理三次方、`Miss.1/Miss.2` 双免、1 外功绝招自僵直、基础修炼与离散时钟、`previousNodeId` 传送/还阳/`one_way` 清零）与 M1 延后（茅山法术命中/反弹/三连、`Miss.3`/烟幕/变鹰 Buff、商店当铺、任务与 9 锚点轻功）；§2.2 `M0-G5` 与 §5.2 任务 5–6 固化基于 WSL 本地已缓存 `chrome-headless-shell` 的 `apps/mobile-web/tests/viewport-smoke.mjs` 为必跑 `360×780`（`17px`/`21px`）真实排版断言 | **已闭环** |
| **`PM-R1-05`** | **P2** | §5.2 任务 1 精确限定 `check-cleanroom.mjs` 扫描 `packages/**`、`apps/**`、`content/**`（排除 `scripts/`/`docs/`/`refs/`/`workspace/` 防自命中）与 `check-zero-graphics.mjs` 扫描源码/资源/`mobile-web/package.json`（豁免 `packages/content-schema/tests/**` 负例夹具） | **已闭环** |
| **`PM-R1-06`** | **P2** | §5.2 任务 6 与 §6 #5 明确 `cr-domain` 仅写 `cr-domain-m0.md`、`cr-engineering` 仅写 `cr-engineering-m0.md`（双签 PASS 后单点生成 `m0-acceptance-report.md`），并固化 `claim -> handoff --status pending_review -> 退回重 claim -> Round 2 PASS 后统一 seal` 的 `/ws` 租约流转闭环 | **已闭环** |
