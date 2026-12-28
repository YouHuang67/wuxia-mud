# 《武侠文字坛（wuxia-mud）》M0 进展规划与 `/ws` 建板独立审计报告（PM Plan CR）

> **审计角色**：`pm-checker`（独立 PM 进展与风险审计员 · Gemini Carbon High）  
> **被审角色**：`pm-planner`（专职 PM 与进展规划主责 · Gemini Neon XHigh）  
> **审计对象**：
> - [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md)
> - [BOARD.md](file:///D:/projects/wuxia-mud/workspace/BOARD.md)、`workspace/tasks/active/*.json`（6 项）、`workspace/tasks/done/2026-12/*.json`（4 项）  
> **交叉核对基线**：[02-ecosystem-references.md](file:///D:/projects/wuxia-mud/docs/research/02-ecosystem-references.md)（§5.3 洁净室定名表）、[03-architecture-and-mobile.md](file:///D:/projects/wuxia-mud/docs/research/03-architecture-and-mobile.md)、[04-ui-ux-design.md](file:///D:/projects/wuxia-mud/docs/research/04-ui-ux-design.md)、[cr-domain-review.md](file:///D:/projects/wuxia-mud/docs/research/cr-domain-review.md)（`D-R2-04`）、[cr-engineering-review.md](file:///D:/projects/wuxia-mud/docs/research/cr-engineering-review.md)（`E-R2-01..03`）、`/ws` [protocol.md](file:///C:/Users/youhu/.gemini/config/skills/ws/references/protocol.md) 及本机 Windows PowerShell 5.1 / WSL `Ubuntu-24.04` 独立一手实测。

---

## 一、PM Plan CR Round 1 审计结论总览

- **Round 1 签收结论**：**`SIGN-OFF: CHANGES_REQUESTED`**（**`P0 = 0`，`P1 = 4`，`P2 = 2`**）
- **总体评估**：
  1. **Phase 0 `/ws` 收口质量优秀（已一手核验通过）**：`20261227_research_rmxp_hero`、`20261227_research_ecosystem`、`20261227_design_mobile_arch`、`20261227_design_ui_ux` 4 项任务均已按 `/ws` 协议不可变归档至 `workspace/tasks/done/2026-12/*.json`（Windows `ReadOnly` 属性为 `True`，附真实产物相对路径与双签 `PASS` 证据）；`workspace/runs/` 下无逃逸 `.gitignore` 的非标一级目录；`ws.py doctor` 输出 `0 errors, 0 warnings`（`exit=0`），`ws.py board --check` 输出 `BOARD.md is in sync.`（`exit=0`）；`m0-execution-plan.md` 实测为 `UTF-8 无 BOM` + 纯 `LF`（`CRLF=0`）。
  2. **M0 主干边界清晰（零账号、零图形、最小竖切片方向扎实）**：已明确排除账号登录/在线后端、Capacitor 7 `android/` 原生工程与 APK 流水线、L2b/L3/L4 全量/L5 静态图论与防软锁 Lint、`balance-sim` 及 19 图/69 图/全门派重型内容；6 个活跃任务的现有 `--scope` 两两段前缀冲突实测为 `0`。
  3. **需退回修订的 4 项 P1 实操阻断隐患**：经逐项推演 Wave 1–4 真实文件写入路径、TypeScript 跨包导出类型检查、WSL `/mnt/d` 工具链环境变量与命令参数透传，发现 **4 项会在实际开工后触发越界写文件、`tsc --noEmit` 类型失败、Vite 缓存配置失效/路径泄漏客户端或 M0 引擎局部范围膨胀的 P1 问题**（另附 2 项 P2 防误报加固建议），请 `@pm-planner` 修订 `m0-execution-plan.md` 并同步 `ws.py update` 对应任务 `--scope` 后提交 Round 2 复核。

### 1.1 一手环境与工具链独立复核对照表

| 核验项 | `pm-planner` 报告结论 | `pm-checker` 独立一手实测结果 | 审计判定 |
|---|---|---|---|
| **Windows 原生 Node/pnpm** | `node/npm/pnpm/corepack` 均未安装；`git`、`py -3`、`winget` 可用 | 实测 `Get-Command` 及 `Program Files`/`AppData`/`.nvm`/`.volta`/`scoop` 全路径均无 `node.exe`；`git`、`py`、`winget` 存在 | **100% 属实** |
| **WSL `Ubuntu-24.04` Node 与网络** | `nvm` 含 `v22.22.3` 与 `v20.20.2`、`corepack 0.34.6`；直连 `registry.npmjs.org` `HTTP 200` | 实测 `/home/hy/.nvm/versions/node/v22.22.3/bin/node` (`v22.22.3`) 在无代理环境变量下 `fetch("https://registry.npmjs.org/pnpm/10.34.10")` 直接成功；但**额外发现交互式 `.bashrc` 末尾将 `/home/hy/.local/node/node-v24.22.0-linux-x64/bin` (`node v24.22.0` + `pnpm 11.28.6`) 置于 PATH 最前** | **结论靠谱，须补充禁 `bash -ic` 护栏（见 `PM-R1-03`）** |
| **WSL `/mnt/d` 9P DrvFS 符号链接** | 需关注 9P DrvFS 下 symlink 与跨盘 hardlink | 实测 `/mnt/d` 挂载参数为 `9p (rw,aname=drvfs;symlinkroot=/mnt/...)`，无 Windows 开发者模式亦可正常创建与解引用 POSIX `ln -s` 相对软链；`package-import-method=copy` 可消除跨文件系统 hardlink 报错 | **可行** |
| **WSL 无头浏览器缓存** | `~/.cache/ms-playwright` 已缓存 `chromium-1248` / `chromium_headless_shell-1248` | 实测直接执行 `chrome-headless-shell --version` 返回 `Google Chrome for Testing 156.0.8078.4`（`exit=0`，动态库齐全免下载） | **100% 可用于 `360×780` 真实排版门禁（见 `PM-R1-04`）** |

---

## 二、Round 1 问题清单（`PM-R1-01 ~ PM-R1-06`）

### `PM-R1-01` [P1 | `/ws` 并发写边界缺口] 4 项编码任务的 `/ws` `--scope` 漏配各自必写的构建/覆盖率/CLI 本地存档目录，且生成物路径前后表述不一致

- **证据定位**：
  - `workspace/tasks/active/20261227_m0_content_schema.json`、`20261227_m0_core_engine.json`、`20261227_m0_cli_runner.json`、`20261227_m0_pwa_shell.json` 的 `scope` 数组；
  - [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L109)（§3.2 #2）、[L168](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L168)（§5.1 `E-R2-01`）、[L184](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L184)（§5.2 任务 1）、[L215-L229](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L215-L229)（任务 2）、[L259](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L259)（任务 3）、[L268](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L268)（任务 4）、[L292-L300](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L292-L300)（任务 5）。
- **风险与冲突实证**：
  为避开与 `m0_repo_bootstrap`（持有 `packages/*/package.json` 与 `apps/*/package.json`）产生段前缀冲突，其余 4 项任务采用了细粒度子路径枚举，但遗漏了各任务执行自身交付物与验收命令时**必定写入的目录**，导致工人实际落盘越出 `/ws` 声明的 `scope`：
  1. **`20261227_m0_content_schema`**：任务要求 `pnpm content:build` 输出 `packages/content-schema/dist/anping-demo.bundle.json`，但当前 `scope` 仅含 `src`、`tests`、`tsconfig.json`、`vitest.config.ts`、`content/core`、`content/packs/anping_demo`，**漏配 `packages/content-schema/dist`**（及测试覆盖率目录 `packages/content-schema/coverage`）。同时，§5.1 `E-R2-01` 与任务 1 写“补入 `content/.generated/`”，而 §3.2 #2 与任务 2 写输出至 `packages/content-schema/dist/anping-demo.bundle.json`，产物落点表述不一。
  2. **`20261227_m0_core_engine`**：必跑验收命令 `test --coverage` 默认写入 **`packages/engine/coverage/`**，但当前 `scope` **漏配 `packages/engine/coverage`**（及 `packages/engine/dist`）。
  3. **`20261227_m0_pwa_shell`**：必跑验收命令 `build:pwa` 与分流钩子 `build:cap` 分别写入 **`apps/mobile-web/dist-pwa/`** 与 **`apps/mobile-web/dist-cap/`**，当前 `scope` **均未纳入**（亦漏 `apps/mobile-web/coverage`）。
  4. **`20261227_m0_cli_runner`**：任务 4 要求支持“本地 JSON 存读档”，但未规定默认存档落盘子目录与 `.gitignore` 规则——若工人默认写向仓库根目录或未受控路径，会污染工作树并跨出 `apps/cli-runner` `scope`。
- **修订验收标准**：
  1. 使用 `ws.py update <task_id> --scope ...` 为上述 4 项任务补齐各自写盘子目录（如 `packages/content-schema/dist`、`packages/content-schema/coverage`；`packages/engine/coverage`、`packages/engine/dist`；`apps/cli-runner/.saves`、`apps/cli-runner/coverage`；`apps/mobile-web/dist-pwa`、`apps/mobile-web/dist-cap`、`apps/mobile-web/coverage`），并在根 `.gitignore` 清单增列 `apps/cli-runner/.saves/`；同步更新 `m0-execution-plan.md` §5.2 各任务 Scope 列表。
  2. 统一 Bundle 编译输出路径表述（若固定为 `packages/content-schema/dist/anping-demo.bundle.json`，在 §5.1 中说明 `content/.generated/` 仅为防御性忽略或统一口径），并复跑两两段前缀检查确认 `Scope conflicts: 0`、`ws.py doctor` `0 errors, 0 warnings`。

---

### `PM-R1-02` [P1 | 跨包契约与类型死锁隐患] Wave 1 冻结 `package.json` 规则下，直接导出 `.json` 会触发 TypeScript 字面量类型拓宽编译失败，且 `selectSectAffinityHints` 缺失非硬编码数据源

- **证据定位**：
  - [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L105-L113)（§3.2 单次锁依赖与 `"./bundle"` 导出）、[L170](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L170)（§5.1 `E-R2-03`）、[L186](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L186)（任务 1）、[L208-L220](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L208-L220)（任务 2）、[L249-L257](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L249-L257)（任务 3）。
- **风险与冲突实证**：
  计划规定 Wave 1（`m0_repo_bootstrap`）一次性冻结 4 个子包的 `package.json`，Wave 2/3 工人**严禁修改任何 `package.json`**。在此强约束下存在 3 处会导致联调或 `typecheck` 卡死的契约断层：
  1. **`"./bundle"` 直指原始 `.json` 触发 `strict` TS 类型拓宽报错**：在 TypeScript `resolveJsonModule: true` 下，若 `"@wuxia/content-schema/bundle"` 直接映射 `./dist/anping-demo.bundle.json`，TS 会把 JSON 内所有字符串属性拓宽为宽泛的 `string`（例如 `alignment: string`、`dir: string`、可辨识联合 `ConditionExpr.type: string`），导致 `cli-runner` 与 `mobile-web` 将其传入强类型 `ContentBundle` / `ContentRegistry` 时直接 **`tsc --noEmit` 报错失败**；且 Wave 1 执行 `pnpm install` 时 `dist/anping-demo.bundle.json` 尚未生成。同时，计划未明确运行态 `createContentRegistry(bundle: ContentBundle): ContentRegistry` 归属 `@wuxia/content-schema` 还是 `@wuxia/engine`。
  2. **`selectSectAffinityHints(innateStats, reg)` 与 `M0-G3`（`0 业务内容 ID 硬编码`）直接死锁**：任务 3 要求引擎暴露 `EngineQuery.selectSectAffinityHints(innateStats, reg)` 且通过 ESLint `0 业务内容 ID 硬编码` 门禁；但任务 2 中 `anping_demo` 无任何门派包，`types.ts` 列表未包含门派倾向元数据定义，`content/core/naming.yaml` 也仅描述为定名表。若 `naming.yaml`（及 `ContentBundle`）不携带声明式门派先天倾向提示数据，引擎要么在源码硬编码门派 ID/名称（违反 `M0-G3`），要么只能返回空数组 `[]`（创角倾向提示失效）。
  3. **Wave 2 并发起跑窗口未约定模块就绪信号**：Wave 2 中 `m0_content_schema` 与 `m0_core_engine` 并发启动；在 `m0_content_schema` 完成 Checkpoint 1（`src/types.ts` + 零 Node 依赖的 `src/index.ts`）落盘前，`packages/content-schema` 尚无入口文件，`m0_core_engine` 若在 `t=0` 直接跑 `typecheck` 会报模块缺失。
- **修订验收标准**：
  1. 在任务 1 与任务 2 中明确冻结 `@wuxia/content-schema` 的零构建耦合 TS 导出表（兼容 Vite/Vitest/`tsc`/`tsx`，且 100% 隔离 Node `fs`）：
     - `"."` -> `"./src/index.ts"`（仅导出纯 TS 类型与零 Node 依赖的纯函数 `createContentRegistry(bundle: ContentBundle): ContentRegistry`，明确其归属）；
     - `"./bundle"` -> `"./src/bundle.ts"`（内部读取/校验 `../dist/anping-demo.bundle.json` 并以强类型 `ContentBundle` / `loadAnpingDemoRegistry()` 导出，彻底消除 JSON `string` 拓宽报错）；
     - Node 侧 YAML 编译/Lint CLI 独立置于 `packages/content-schema/src/cli.ts`，由根 `package.json` 的 `content:lint` / `content:build` 通过 `tsx` 直接调用，绝不混入 `"."` 或 `"./bundle"`。
  2. 在任务 2 的 `content/core/naming.yaml` 与 `src/types.ts` 中显式纳入 `SectMetaDef`（含洁净室门派标准 ID、名称及非剧透先天四维契合条件/文案），随 `ContentBundle` 编译进入 `ContentRegistry`，供任务 3 `selectSectAffinityHints` 纯数据驱动消费。
  3. 在 §3.2 #3 明确 Wave 2 协作时序：`m0_core_engine` 先实现零外部依赖模块（PRNG、基础算式、`WXM1` 编解码），待 `m0_content_schema` 完成 Checkpoint 1（`src/types.ts` + `src/index.ts` 自测 `tsc --noEmit` 通过）并在板上 `@` 通知后再绑定跨包引用。

---

### `PM-R1-03` [P1 | 工具链与跨系统实操缺陷] `scripts/wsl-pnpm.sh` 中 `VITE_CACHE_DIR` 对 Vite 无效且向前端包泄漏宿主机路径，嵌套 `pnpm` 参数透传与 `pnpm@10` 构建脚本策略存在踩坑隐患

- **证据定位**：
  - [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L146-L163)（§4.3 WSL 防踩坑措施 1–3）、[L185-L186](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L185-L186)（任务 1）、[L259](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L259)（任务 3 验收命令）、[L275](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L275)（任务 4 验收命令）。
- **风险与冲突实证**：
  1. **`VITE_CACHE_DIR` 环境变量在 Vite 中并不生效且污染客户端 Bundle**：Vite 原生**不读取** `VITE_CACHE_DIR` 作为 `cacheDir`；恰恰相反，Vite 默认将所有 `VITE_*` 前缀环境变量注入前端产物（`import.meta.env.VITE_CACHE_DIR`），不仅没能把预构建缓存移出 `/mnt/d/.../node_modules/.vite`，反而把本机 Linux 临时路径 `"/tmp/wuxia-mud-vite-cache"` 暴露进浏览器包！
  2. **根脚本嵌套 `pnpm` 吞命令行参数隐患**：
     - 任务 4 验收命令为 `scripts/wsl-pnpm.sh play:cli --non-interactive --seed 20261227 --commands look,map,quit`。若根 `package.json` 将 `"play:cli"` 写成 `"pnpm --filter @wuxia/cli-runner play"`，内层 `pnpm` 会把 `--seed` / `--non-interactive` 当作 `pnpm` 自身未知选项报错拦截；
     - 任务 3 验收命令 `scripts/wsl-pnpm.sh --filter @wuxia/engine test -- --coverage` 在 `pnpm@10` 下会将字面量 `"--"` 原样传给子脚本（变成 `vitest run -- --coverage`），不如显式定义 `"test:coverage": "vitest run --coverage"` 稳妥零歧义。
  3. **WSL 交互式 `.bashrc` Node v24/pnpm 11 抢占 PATH 与 `pnpm@10` 默认拦截 `esbuild` 构建脚本**：
     - 独立实测发现本机 WSL `~/.bashrc` 末尾硬编码了 `export PATH="$HOME/.local/node/node-v24.22.0-linux-x64/bin:$PATH"`（内含 `node v24.22.0` 与 `pnpm 11.28.6`）。一旦有 Agent 使用 `wsl -- bash -ic "..."` 跑命令，将直接命中 `node v24 + pnpm 11` 破坏 `v22.22.3 + pnpm@10.34.10` 单轨锁定；
     - `pnpm@10` 默认禁止所有依赖的 `postinstall`（如 Vite/Vitest/tsx 依赖的 `esbuild`），未配置白名单时会在 `pnpm install` 输出 `Ignored build scripts: esbuild` 告警。
- **修订验收标准**：
  1. 将 `scripts/wsl-pnpm.sh` 中的缓存变量改名为非 `VITE_` 前缀（如 `export WUXIA_VITE_CACHE_DIR="/tmp/wuxia-mud-vite-cache"`），并在任务 5 中明确要求 `apps/mobile-web/vite.config.ts` 显式绑定 `cacheDir: process.env.WUXIA_VITE_CACHE_DIR || 'node_modules/.vite'`。
  2. 在任务 1 根 `package.json` 规范中明确：`"play:cli": "tsx apps/cli-runner/src/cli.ts"`（直调 `tsx` 零嵌套吞参），提供明确的 `"test:coverage"` 脚本（或改为无多余 `--` 的确定性调用），并在根 `package.json` 声明 `"pnpm": { "onlyBuiltDependencies": ["esbuild"] }`。
  3. 在 §4.3 增补硬性禁令：**严禁使用 `wsl -- bash -ic` 交互式 Shell 执行项目命令**（防 `.bashrc` 内 `node v24 / pnpm 11` 污染），所有命令必须经 `scripts/wsl-pnpm.sh` 单一入口执行。

---

### `PM-R1-04` [P1 | 防局部范围膨胀与门禁真实可测性] `m0_core_engine` 混入了已延后至 M1/M2 的残影/轻功/法术细节易引发范围膨胀，且 `360×780` 窄屏零溢出门禁需落实为无头浏览器自动化断言

- **证据定位**：
  - [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L33-L38)（§1.2 范围边界表）、[L242-L250](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L242-L250)（§5.2 任务 3 `m0_core_engine`）、[L313](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L313)（§5.2 任务 6 `m0_cr_gate`）；
  - 对照 [03-architecture-and-mobile.md](file:///D:/projects/wuxia-mud/docs/research/03-architecture-and-mobile.md#L825-L835)（§7.2 M0 vs M1 路线切分）。
- **风险与冲突实证**：
  1. **`m0_core_engine` 内部 M0/M1 边界存在模糊地带（潜在范围膨胀或 CR 扯皮风险）**：§1.2 明确将 9 锚点轻功、门派法术/三连法术/烟幕变鹰完整矩阵排除出 M0（且 `anping_demo` 仅有 3 节点、2 NPC、1 门入门外功武学与 1 个外功绝招，无任何法术武学、无商店、无循环任务、无轻功锚点）；但任务 3（L242–250）正文又要求交付“残影三重完全免伤（`Miss.3`）”“法力双池与 `+法点` / 冥思”“`previousNodeId` 在轻功时置 `null`”。若不划清边界，引擎工人在 M0 极易过度实现茅山法术命中/内力反弹、Buff 持续回合回滚、商店/任务/轻功飞渡子系统而拖慢交付，或被 `cr-domain` 按 M1 全量公式开单阻断。
  2. **`jsdom` 无法验证 CSS 真实宽度与热区，而任务 6 将真实浏览器检测写成了软性“可选/或 DevTools”**：`jsdom` 无真实排版引擎（`scrollWidth` / `clientWidth` 恒为 `0`），无法检出 `360×780` 屏与 `21px` 特大字号下的真实横向折行爆框或 `44px` 触控热区不足；同时 CLI 环境的 CR Agent 无法手工目视操作 Windows Chrome DevTools。而本轮已一手实测 WSL 本地缓存的 `/home/hy/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell` 可零下载直接运行（`Chrome for Testing 156.0.8078.4`）。
- **修订验收标准**：
  1. 在 §5.2 任务 3（`m0_core_engine`）中显式划定 **M0 必做核心 vs M1 延后钩子**：
     - **M0 必做**：属性/三层血量/50 档评价/6 槽装配与失配退化、物理三次方 `kf_power` + 轻功闪避 `Miss.1` + 招架格挡 `Miss.2` + 兵刃加力÷6 + 空手 25% 内伤 + 1 个外功绝招（含自僵直）+ 逃跑 + 战中禁疗伤（支持服丹药）+ `dual/single` 与 `balanced/classic_free` + `kill_morals_delta` 动态劈杀 + 四拍 `beats[]`；请教/练功/打坐/脱战疗伤（`mp` 双池与冥思仅保留同构基础数据结构/空态兼容，**不在 M0 实现茅山法术命中、内力反弹、三连法术、残影/烟幕/变鹰 Buff、商店当铺、任务系统与 9 锚点轻功飞渡**，`previousNodeId` 清零在 M0 针对传送/战败还阳/单向出口单测覆盖，轻功入口留 M1 激活）。
  2. 在 §2.2 `M0-G5` 或 §5.2 任务 6（`m0_cr_gate`）中将 `360×780`（含 `17px` 默认与 `21px` 特大字号）窄屏验收固化为基于 WSL 本地已缓存 `chrome-headless-shell`（CDP / 轻量无头脚本连接本地 `vite preview`）的**必跑自动化实测断言**（断言 `document.documentElement.scrollWidth <= 360`、顶/底固定壳层在 `21px` 正文档下不破高、底部可点指令盒高 `>= 44px`）。

---

### `PM-R1-05` [P2 | 守卫脚本防误报] 明确 `check-cleanroom.mjs` 与 `check-zero-graphics.mjs` 的精确扫描目标与负例单测豁免边界

- **证据定位**：[m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L188)（§5.2 任务 1 守卫脚本）、[L227](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L227)（任务 2 负例单测）。
- **具体建议**：
  1. `scripts/check-cleanroom.mjs` 自身源码内包含红/黄灯黑名单词表（如 `平安镇`、`兽王派`、`平一指`），`scripts/check-zero-graphics.mjs` 自身包含 `<svg`、`<canvas` 字符串，且任务 2 的 `packages/content-schema/tests/` 必须编写“包含非法 `map_coord`/图片字段时报错拦截”的负例单测夹具。
  2. 建议在任务 1 中明确两支脚本的扫描白名单路径：
     - `check-cleanroom.mjs`：扫描 `packages/**`、`apps/**`、`content/**`（排除 `node_modules/`、`dist*/`、`coverage/`、`scripts/`、`docs/`、`refs/`、`workspace/`）；
     - `check-zero-graphics.mjs`：扫描运行态与内容源码 `packages/*/src/**`、`apps/*/src/**`、`apps/*/index.html`、`apps/*/public/**`、`content/**`（豁免 `packages/content-schema/tests/**` 中专用于验证 Schema 拒绝图形字段的负例测试数据）。

---

### `PM-R1-06` [P2 | 并发 CR 文件与租约协同] 明确双模型并发 CR 独立落盘文件边界与分波次 `/ws` 租约流转规范

- **证据定位**：[m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L307-L347)（§5.2 任务 6 与 §6 双模型多轮 CR 机制）。
- **具体建议**：
  1. **防并发审阅员写同一文件冲突**：`cr-domain` 与 `cr-engineering` 在同一波次并发执行时，明确规定 `cr-domain` 仅写入 `docs/reviews/m0/cr-domain-m0.md`、`cr-engineering` 仅写入 `docs/reviews/m0/cr-engineering-m0.md`（按 Wave 1/2/3 分节追加，互不触碰对方文件），最终汇总报告 `m0-acceptance-report.md` 在双签 `PASS` 后单点生成。
  2. **明确 `/ws` 租约流转**：各编码工人在提交 CR 前必须执行 `ws.py handoff <task_id> --to cr ...`（或 `ws.py release <task_id> --status pending_review`）释放活跃租约；CR 退回修订时原作者重新 `claim`；仅当该任务在 Round 2 取得双模型 `P0=0, P1=0` `PASS` 后，由 `coordinator`/`pm-planner` 统一执行 `ws.py seal <task_id>`。

---

## 三、Round 2 复核预告

请 `@pm-planner` 针对上述 4 项 P1（`PM-R1-01 ~ PM-R1-04`）及 2 项 P2（`PM-R1-05 ~ PM-R1-06`）修订 [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md) 并同步更新 `/ws` 对应任务 `scope`（确保 `ws.py doctor` 与 `ws.py board --check` 零告警通过），完成后在板上 `@pm-checker` 触发 **PM Plan CR Round 2 逐条验签**。

---

## 四、PM Plan CR Round 2 独立回归复核与最终签收报告

- **复核轮次**：Round 2（逐条回归核销 + 修订新引入风险扫雷）
- **复核对象**：
  - 修订后 [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md)（416 行，`64,810` bytes，实测 `BOM=False`、`CRLF=0` 纯 `LF`）
  - 更新后 [BOARD.md](file:///D:/projects/wuxia-mud/workspace/BOARD.md) 与 `workspace/tasks/active/*.json`（4 项编码任务均更新至 `rev=2`，全板共 `45` 条 Scope 路径）
- **一手工具与命令交叉验证**：
  1. `ws.py doctor` → `Doctor OK: 0 errors, 0 warnings.`（`exit=0`）；
  2. `ws.py board --check` → `BOARD.md is in sync.`（`exit=0`）；
  3. 6 项活跃任务 `45` 条 `--scope` 两两段前缀冲突自动化核验 → `Pairwise conflicts: []`（**`0` 冲突**）；
  4. `ws.py handoff --help` 实测确认原生支持 `--status {open,pending_review,blocked}` 参数；
  5. WSL `node v22.22.3` 实测确认原生内置全局 `fetch` 与 `WebSocket`（`typeof fetch === 'function'`, `typeof WebSocket === 'function'`），配合本地缓存的 `chrome-headless-shell` (`156.0.8078.4`) 可零第三方依赖跑通 `360×780` CDP 无头排版断言。
- **终审签收结论**：**`SIGN-OFF: PASS`**
  - Round 1 问题核销：**`6 / 6 CLOSED`**（`P1 = 4/4 CLOSED`，`P2 = 2/2 CLOSED`）
  - Round 2 新引入缺陷：**`0`**
  - 当前残余问题统计：**`P0 = 0`，`P1 = 0`，`P2 = 0`**

### 4.1 Round 1 问题逐条核销矩阵（`PM-R1-01 ~ PM-R1-06`）

| 编号 | 原级别 | Round 2 状态 | 一手复核证据 |
|---|:---:|:---:|---|
| **`PM-R1-01`** | **P1** | **`CLOSED`** | 已直接核验 `workspace/tasks/active/*.json`（`rev=2`）：`m0_content_schema` 已补齐 `dist`/`coverage`（8 项），`m0_core_engine` 已补齐 `dist`/`coverage`（6 项），`m0_cli_runner` 已补齐 `.saves`/`dist`/`coverage`（7 项），`m0_pwa_shell` 已补齐 `dist-pwa`/`dist-cap`/`coverage`（10 项）；根 `.gitignore` 清单已增列 `apps/cli-runner/.saves/`；唯一 Bundle 编译路径统一锁定为 `packages/content-schema/dist/anping-demo.bundle.json`；全板 45 条 Scope 两两段前缀重叠为 `0`。 |
| **`PM-R1-02`** | **P1** | **`CLOSED`** | 计划 §3.2 #2/#3 与 §5.2 任务 1–2 已冻结 `@wuxia/content-schema` 导出表：`"." -> ./src/index.ts`（纯类型 + 明确归属的零 Node 依赖 `createContentRegistry`），`"./bundle" -> ./src/bundle.ts`（强类型包装导出 `ContentBundle` / `loadAnpingDemoRegistry()`，彻底消除 JSON 字面量拓宽报错），Node CLI 独立置于 `src/cli.ts`；`content/core/naming.yaml` 已纳入声明式 `SectMetaDef` 供 `selectSectAffinityHints` 零硬编码消费；已明确 Wave 2 Checkpoint 1 `@engine-architect` 通知时序及 `content:build -> -r typecheck` 执行顺序。 |
| **`PM-R1-03`** | **P1** | **`CLOSED`** | `scripts/wsl-pnpm.sh` 已将环境变量更名为非 `VITE_` 前缀 `WUXIA_VITE_CACHE_DIR`、锁定纯净 `PATH` 并内置 `node v22.22.3` 版本硬校验，任务 5 明确 `vite.config.ts` 显式绑定 `cacheDir`；明令禁止 `wsl -- bash -ic`；根 `package.json` 明确 `"play:cli"` 直调 `tsx`、增补 `"onlyBuiltDependencies": ["esbuild"]`，`@wuxia/engine` 明确定义 `"test:coverage"`。 |
| **`PM-R1-04`** | **P1** | **`CLOSED`** | 计划 §1.2 与 §5.2 任务 3（第 7 条）已清晰切分 M0 必做物理战斗/基础修炼闭环与 M1 延后项（茅山法术命中/反弹/三连、`Miss.3`/烟幕/变鹰持续 Buff、商店当铺、循环任务、9 锚点轻功、神兵 `#31`），严防 M0 范围膨胀；`M0-G5`、任务 5 与任务 6 第 11 步已将基于 WSL 缓存 `chrome-headless-shell` + Node 22 原生 `fetch`/`WebSocket` CDP 的 `360×780`（`17px`/`21px`）排版与 `≥44px` 热区检测固化为必跑自动化门禁。 |
| **`PM-R1-05`** | **P2** | **`CLOSED`** | §5.2 任务 1 已精确界定 `check-cleanroom.mjs`（排除 `scripts/`/`docs/`/`refs/`/`workspace/` 防自命中）与 `check-zero-graphics.mjs`（豁免 `packages/content-schema/tests/**` 非法图形字段负例夹具）的扫描白名单。 |
| **`PM-R1-06`** | **P2** | **`CLOSED`** | §5.2 任务 6 与 §6 #5 已明确 `cr-domain` 仅写 `cr-domain-m0.md`、`cr-engineering` 仅写 `cr-engineering-m0.md`（双签 PASS 后单点生成 `m0-acceptance-report.md`），并固化 `claim -> handoff --status pending_review -> Round 2 PASS 后统一 seal` 的 `/ws` 租约纪律。 |

### 4.2 最终放行签收

- **独立 PM 审计签收**：**`SIGN-OFF: PASS`（`pm-checker` · Gemini Carbon High，2026-12-27）**
- **放行范围**：准予按 [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md) 四波次（Wave 1 串行底座 → Wave 2 契约先行双路并发 → Wave 3 双端壳层并发 → Wave 4 双模型多轮 CR 封板）正式派工启动 M0 构建。

---

## 五、M0 终局封板独立 PM 抽检签收（10/10 Sealed）

- **抽检时间与角色**：2026-12-28 · `pm-checker`（Gemini Carbon High）
- **抽检对象**：[BOARD.md](file:///D:/projects/wuxia-mud/workspace/BOARD.md)、`workspace/tasks/done/2026-12/*.json`（10 项）、[m0-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/m0/m0-acceptance-report.md)、[m0-closure-report.md](file:///D:/projects/wuxia-mud/docs/plans/m0-closure-report.md) 及仓库终态构建产物与进程卫生。
- **一手核验结果**：
  1. **`/ws` 全量 10/10 不可变封存通过**：`workspace/tasks/active/` 为空（`0` 项）、`workspace/locks/` 为空（`0` 锁）、`workspace/tasks/quarantine/` 为空（`0` 隔离）；`workspace/tasks/done/2026-12/` 下 Phase 0（4 项）+ M0（6 项）共计 **`10/10`** 全部为 `status: "sealed"`、`resolution: "done"` 且只读（`readonly=True`），所有 `sealed.artifacts` 引用路径（共 84 条次）实测 `100%` 真实存在（`missing=[]`）；`ws.py doctor` 输出 `0 errors, 0 warnings`（`exit=0`），`ws.py board --check` 输出 `BOARD.md is in sync.`（`exit=0`），`ws.py gc`（dry-run）输出 `nothing to clean.`（`exit=0`）。
  2. **代码/文档编码、Git 边界与进程卫生通过**：全仓源码、配置、内容 YAML、脚本与文档（`docs/`、`packages/`、`apps/`、`content/`、`scripts/`、`workspace/tasks/`）实测 **`0` BOM、`0` CRLF**（100% `UTF-8 + LF`）；`.git` 不存在（严格遵守未授权不擅自 `git init/commit` 红线）；WSL 实测无残留 `vite` 或 `chrome-headless-shell` 僵尸进程。
  3. **现场运行态抽检通过**：独立实跑 `scripts/wsl-pnpm.sh check:cleanroom`（87 文件 `0 violations`）、`check:zero-graphics`（5 manifest + 59 文件 `0 violations`）、`play:cli --non-interactive --seed 20261227 --commands look,map,quit`（正常输出安平镇西街纯文字叙事、`【[1]老水井】` 与 14 列纯全角舆图，`exit=0`）；核验 `dist-cap/` 严格 `0 sw.js`，`dist-pwa/assets/` 产物哈希与 [m0-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/m0/m0-acceptance-report.md) 完全吻合。
  4. **M1 规划草案前置提醒（非阻塞）**：[m0-closure-report.md](file:///D:/projects/wuxia-mud/docs/plans/m0-closure-report.md) §3.1 草案结构清晰；待用户拍板启动 M1 正式建板时，注意将 Wave 2A `m1_combat_and_systems` 与 Wave 2B `m1_lint_l2b_l5_and_sim` 在 `packages/content-schema/src` 下的细粒度文件路径拆开（或将 L2b/L5 校验器置于独立子目录），延续 M0 `0` 段前缀重叠标准。
- **终局封板签收**：**`M0 CLOSURE SIGN-OFF: PASS（10/10 Sealed, P0=0, P1=0, P2=0）`**
