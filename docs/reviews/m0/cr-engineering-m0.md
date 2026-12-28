# 《武侠文字坛（wuxia-mud）》M0 独立工程与体验审查报告（`cr-engineering`）

- **审查员**：`cr-engineering`（`Gemini Carbon (High)`）
- **审查基准**：[m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md)、[02-ecosystem-references.md](file:///D:/projects/wuxia-mud/docs/research/02-ecosystem-references.md)、[03-architecture-and-mobile.md](file:///D:/projects/wuxia-mud/docs/research/03-architecture-and-mobile.md)、[04-ui-ux-design.md](file:///D:/projects/wuxia-mud/docs/research/04-ui-ux-design.md)
- **专属审查文件**：[cr-engineering-m0.md](file:///D:/projects/wuxia-mud/docs/reviews/m0/cr-engineering-m0.md)（与 `cr-domain-m0.md` 物理隔离，零共享写冲突）

---

## Wave 1：`20261227_m0_repo_bootstrap` — Round 1 独立审查

- **审查目标任务**：`20261227_m0_repo_bootstrap`（`rev: 3`, `status: pending_review`, 作者：`mobile-architect`）
- **本轮结论**：**`SIGN-OFF: CHANGES_REQUESTED`（`P0 = 0`, `P1 = 2`, `P2 = 1`）**
  - 基建骨架整体质量扎实（工具链单轨锁定、依赖瘦身与许可证洁净度、`.gitignore`、UTF-8 LF 编码与 Scope 隔离均一次达标）；但独立对抗探针实测检出 **2 项跨波次阻断级 `P1` 边界隐患**（因 `eslint.config.mjs` 与 `scripts/*` 仅属 Wave 1 Scope，一旦封板后 Wave 2/3 作者无权修改，必须在 Wave 1 内先行闭环）。

### 1. 一手实测核验矩阵（全部基于 WSL 非交互单轨 + 内存探针独立复验）

| 核验维度 | 实测命令 / 探针方法 | 一手实测结果 | 判定 |
|---|---|---|---|
| **Scope 正交与越界文件** | 全仓目录树扫描（排除 `refs/`, `node_modules/`, `workspace/`, `docs/`） | 仅含任务卡声明的 15 项基建产物；**0 个**子包 `tsconfig.json`、**0 个** `src/` 越界文件 | **PASS** |
| **编码与换行符卫生** | 逐文件字节级检测 UTF-8 BOM 与 `CR (0x0D)` | 全部 15 个交付文件（含 `pnpm-lock.yaml` 6,708 行）均为 **`BOM=False \| CR=0`** | **PASS** |
| **`/ws` 工作板一致性** | `ws.py doctor` & `ws.py board --check` | `Doctor OK: 0 errors, 0 warnings.`；`BOARD.md is in sync.`（`exit=0`） | **PASS** |
| **WSL 非交互工具链锁定** | `wsl-pnpm.sh -v` & `wsl-pnpm.sh list -r --depth 0` | 严格锁定 `/home/hy/.nvm/versions/node/v22.22.3/bin`（`node v22.22.3`）+ `pnpm 10.34.10` + 非 `VITE_` 前缀 `WUXIA_VITE_CACHE_DIR="/tmp/wuxia-mud-vite-cache"`；5 个 workspace 项目（48 项直接依赖）链接完整（`exit=0`） | **PASS** |
| **依赖许可证与克制性审计** | 遍历 `node_modules/.pnpm` 全量 583 个已安装包的 `package.json#license` | `MIT: 491`, `Apache-2.0: 26`, `ISC: 25`, `BlueOak-1.0.0: 13`, `BSD-2/3-Clause: 22`, `MPL-2.0: 2(dev)`, `MIT-0: 1`, `Python-2.0: 1`, `CC-BY-4.0: 1(caniuse-lite, dev)`, `(MIT OR CC0-1.0): 1`；**0 个 GPL/AGPL/SSPL/CC-BY-NC/私有包**；**0 个** M1/M2 提前膨胀依赖（无 `@capacitor/*`、`inkjs`、`xstate`、图标库或动画库） | **PASS** |
| **`.gitignore` 完备性** | 逐行核对 [`.gitignore`](file:///D:/projects/wuxia-mud/.gitignore) 与 `E-R2-01` / `PM-R1-01` | 完整包含 `refs/`、`dist/`、`dist-pwa/`、`dist-cap/`、`apps/**/dist*/`、`packages/**/dist*/`、`content/.generated/`、`apps/cli-runner/.saves/`、`*.tsbuildinfo`、`*.jks`、`*.keystore`、`keystore.properties`、`local.properties`、`apps/**/android/app/src/main/assets/public/`、`*.apk`、`*.aab` | **PASS** |
| **引擎零 `@types/node` / 零 `DOM` 编译可行性** | 内存 `ts.createProgram` 虚拟编译 `packages/engine`（导入 `fflate` + `vitest` + `vitest/config`） | 在 `tsconfig.base.json`（`"lib": ["ES2022"]`、无 `@types/node`）下 `fflate` 与 `vitest` 类型解析 **0 报错**，天然在 TS 编译期阻断 `window`/`document`/`Buffer`/`process` 泄漏 | **PASS** |
| **Emoji/符号正则与 `03`/`04` 蓝图兼容性** | 以 `check-zero-graphics.mjs` 的 `/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u` 全量扫描 `03`（897 行）与 `04`（596 行） | 仅命中文档中明确声明被禁用的 `★ (U+2605)` 说明行；`04` 全部合法纯文字排印字符（`■ □ × ← ▾ ─ │ 【】［］「」 － ｜ ／ ＼`）**0 误报** | **PASS** |
| **ESLint 跨包边界对抗探针** | 根 CWD 与子包 CWD 双端 `eslint --stdin` 正/负例探针 | 负例拦截生效，但**检出合法引擎契约字面量误杀与 `content-schema` 浏览器入口缺 Node/YAML 限制**（见 **`M0-W1-E-01`**） | **FAIL (`P1`)** |
| **零图形守卫跨波次兼容性** | 审计 [`scripts/check-zero-graphics.mjs`](file:///D:/projects/wuxia-mud/scripts/check-zero-graphics.mjs) 扫描路径与规则 | **检出 `packages/content-schema/src` `/\bmap_coord\b/` 校验器自命中隐患及 `vite.config.ts`/`.webmanifest` 漏扫**（见 **`M0-W1-E-02`**） | **FAIL (`P1`)** |

---

### 2. 问题清单与可量化验收标准

#### `M0-W1-E-01` · **`P1`（跨波次阻塞隐患）** — `eslint.config.mjs` 引擎 `no-restricted-syntax` 前缀正则过宽误杀架构契约合法字面量，且 `@wuxia/content-schema` 浏览器导出入口未隔离 Node/`yaml` 依赖

- **责任作者**：`mobile-architect`
- **具体依据**：
  1. 在 [eslint.config.mjs](file:///D:/projects/wuxia-mud/eslint.config.mjs#L131-L138) 中，`packages/engine/src/**/*.{ts,mts,cts}` 配置了：
     `Literal[value=/^(anping_|pingan_|npc_(?!id$)|sect_(?!id$)|skill_(?!id$|levels?$)|item_(?!id$)|key_stone_tablet|dlg_|evt_|q_|anchor_)/]`。
  2. 独立执行 `pnpm exec eslint --stdin --stdin-filename packages/engine/src/legit.ts` 实测证明，以下由 [03-architecture-and-mobile.md](file:///D:/projects/wuxia-mud/docs/research/03-architecture-and-mobile.md) 明确规定的引擎合法协议哨兵、字段名与标准事件判别字面量**全部被误杀报错（`status=1`）**：
     - `'sect_none'`（`03` §5.2.3 L581 明文规定无门派条件哨兵 `{ type: sect, op: "==", value: sect_none }`）；
     - `'anchor_id'`（`03` §5.2.1 L508 `fly_anchor.anchor_id`）、`'dlg_id'`；
     - 任意以 `npc_` / `item_` / `skill_` / `sect_` / `dlg_` / `evt_` / `q_` / `anchor_` 开头的引擎事件或状态判别字面量（实测 `'npc_defeated'`、`'item_acquired'`、`'skill_learned'` 均报错），而零插值模板字面量（如 `` `anping_west` ``）反而未被 `Literal[...]` 拦截。
     - 由于 Wave 2 的 `20261227_m0_core_engine` 无权修改 `eslint.config.mjs`，该过宽正则将直接阻塞 Wave 2 正常实现或迫使作者使用拼接字符串绕过 Lint。
  3. 同时，`eslint --stdin` 实测 `packages/content-schema/src/index.ts` 与 `packages/content-schema/src/bundle.ts` 导入 `node:fs` 与 `yaml` 时返回 `status=0`（零拦截），未在 Lint 层守护 [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L105-L108) §3.2 #2“`.` 与 `./bundle` 双入口零 Node `fs` 混入（浏览器/引擎安全消费）”硬约束。
- **修改验收标准**：
  1. 将 `packages/engine/src/**` 的 `no-restricted-syntax` 从宽泛通用实体前缀收敛为**真实世界观/分包内容 ID 命名空间**（并同时覆盖 `Literal` 与静态零插值 `TemplateLiteral[expressions.length=0] > TemplateElement`），例如拦截 `anping_*`、`pingan_*`、具体门派 ID `sect_(?:bagua|huajian|chilian|xuanying|xuanzhen|lingxue|wanshou|maoshan|tianshi|xiaoyao)`（显式放行 `'sect_none'` 与 `'sect_*'` 通用事件/字段）、具体内容包 NPC/奇物/对话/锚点 ID（`npc_(?:wu_|evil_|liu_|baishu_|maoshan_|bagua_|bounty_)`、`key_(?:stone_tablet|old_spectacles|maoshan_token)`、`anchor_(?:anping|pingan|bagua|huajian|chilian|xuanying|xuanzhen|lingxue|wanshou|maoshan)`、`dlg_(?:wu_|evil_|baishu|maoshan|anping|pingan)`）；
  2. 为浏览器/引擎共享入口 `packages/content-schema/src/{index,types,bundle,registry,schemas}.ts`（即除 `cli.ts` / Node 编译辅助模块外的公共导出模块，或精确锁定 `packages/content-schema/src/{index,types,bundle}.ts`）增加 `no-restricted-imports`，禁止导入 `NODE_BUILTIN_MODULES` 与 `'yaml'`；
  3. 复跑 `eslint --stdin` 验证：`'anping_west'`、`` `anping_west` ``、`'npc_wu_instructor'`、`'sect_bagua'`、`'key_stone_tablet_1'` 必报错（`exit=1`），而 `'sect_none'`、`'anchor_id'`、`'dlg_id'`、`'npc_defeated'`、`'item_acquired'`、`'skill_learned'` 零误报（`exit=0`）；`packages/content-schema/src/index.ts` 与 `bundle.ts` 导入 `node:fs`/`yaml` 必报错（`exit=1`），`packages/content-schema/src/cli.ts` 导入 `node:fs`/`yaml` 正常通过（`exit=0`）。

---

#### `M0-W1-E-02` · **`P1`（跨波次自命中阻塞隐患 + 配置漏扫）** — `scripts/check-zero-graphics.mjs` 对 `packages/content-schema/src` 套用 `/\bmap_coord\b/` 将导致 Wave 2 Schema 非法字段拦截器自命中失败，且漏扫 `apps/mobile-web/vite.config.ts` 与 `.webmanifest`

- **责任作者**：`mobile-architect`
- **具体依据**：
  1. [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L216-L218) §5.2 任务 2（`20261227_m0_content_schema`）明确要求 `packages/content-schema/src` 编写校验逻辑**“拒绝任何残留 `map_coord` / 图片路径字段”**。
  2. 但 [scripts/check-zero-graphics.mjs](file:///D:/projects/wuxia-mud/scripts/check-zero-graphics.mjs#L73-L88) 将 `'packages/content-schema/src'` 列入 `TARGET_PATHS` 并对所有行无差别执行 `/\bmap_coord\b/` 匹配。一旦 Wave 2 作者在 `packages/content-schema/src` 中编写显式校验代码、报错提示文案或注释（如 `if ('map_coord' in rawNode)` 或 `'禁止残留图形字段 map_coord'`），`pnpm check:zero-graphics` 将直接自命中报错退出，且 Wave 2 作者无 `scripts` 修改权限。
  3. 同时，`TARGET_PATHS` 遗漏了配置 PWA Manifest 的 `apps/mobile-web/vite.config.ts`，`TEXT_EXTENSIONS` 遗漏了 `.webmanifest`，且 `FORBIDDEN_PACKAGES`（L48–65）未与 `eslint.config.mjs` 的 `ICON_AND_GRAPHICS_PACKAGES` 对齐（缺 `'motion'`、`'lottie-web'`、`'lottie-react'`、`'react-konva'`）。
- **修改验收标准**：
  1. 在 `scripts/check-zero-graphics.mjs` 中，仅对 `packages/content-schema/src/**` 豁免 `\bmap_coord\b` 这一条字面量规则（仍保留对其扫描 `<svg`、`<canvas`、`data:image/svg+xml`、Emoji 与二进制图片后缀），确保 `content/**`、`packages/engine/src/**`、`apps/**` 中的 `map_coord` 依旧 100% 拦截；
  2. 将 `'apps/mobile-web/vite.config.ts'` 纳入 `TARGET_PATHS`，将 `'.webmanifest'` 纳入 `TEXT_EXTENSIONS`，并将 `'motion'`、`'lottie-web'`、`'lottie-react'`、`'react-konva'` 补入 `FORBIDDEN_PACKAGES`；
  3. 实测验证 `pnpm check:zero-graphics` 退出码 `0`。

---

#### `M0-W1-E-03` · **`P2`（建议同步收敛）** — `scripts/check-cleanroom.mjs` 黑名单词 `'不知火'` 存在古典武侠散文连词误伤风险

- **责任作者**：`mobile-architect`
- **具体依据**：
  [scripts/check-cleanroom.mjs](file:///D:/projects/wuxia-mud/scripts/check-cleanroom.mjs#L74-L75) 已收录 `'未知火舞'`（L74），同时单独收录了三字词 `'不知火'`（L75）。在后续 `content/packs/**` 武侠描写或对话文案中，正常汉语短语如“不知火候深浅”“不知火光从何而起”会子串命中 `'不知火'` 触发误报；对照 [02-ecosystem-references.md](file:///D:/projects/wuxia-mud/docs/research/02-ecosystem-references.md#L183) §5.2#③ 原库红灯实测记录为 `84 未知火舞`（简介写 `不知火流`）。
- **修改验收标准**：
  建议将 L75 `'不知火'` 精确化为 `'不知火舞'` 与 `'不知火流'`，既 100% 拦截 SNK《拳皇》商业 IP 专名，又避免正常古风散文“不知火候”误伤。

---

## Wave 1：`20261227_m0_repo_bootstrap` — Round 2 独立复核与终审签收

- **审查目标任务**：`20261227_m0_repo_bootstrap`（`rev: 5`, `status: pending_review`, 作者：`mobile-architect`）
- **终审结论**：**`SIGN-OFF: PASS`（`P0 = 0`, `P1 = 0`, `P2 = 0` · 3/3 项全数 `CLOSED`）**

### 1. Round 1 问题闭环逐项核验

| 问题编号 | 原级别 | 修订文件 | 独立复核实测证据 | 状态 |
|---|---|---|---|---|
| **`M0-W1-E-01`** | **`P1`** | [eslint.config.mjs](file:///D:/projects/wuxia-mud/eslint.config.mjs#L77-L169) | 内存 `new ESLint()` 对抗探针实测：① `packages/engine/src/probe.ts` 中 14 项违规（`react`, `node:fs`, `@wuxia/content-schema/bundle`, `window`, `Math.random()`, `Date.now()`, `'anping_west'`, `` `anping_inn` ``, `'npc_wu_instructor'`, `'sect_bagua'`, `` `sect_maoshan` ``, `'key_stone_tablet_1'`, `'anchor_anping_west'`, `'dlg_wu_root'`）**14/14 全部报错拦截**；② `packages/engine/src/legit.ts` 中合法契约字面量（`'sect_none'`, `'anchor_id'`, `'dlg_id'`, `'npc_defeated'`, `'item_acquired'`, `'skill_learned'`, `` `item_${seq}` ``）**0 误报**；③ `packages/content-schema/src/index.ts` 与 `bundle.ts` 导入 `node:fs`/`yaml` **全部拦截**，而 `src/cli.ts` **0 误报放行**。 | **CLOSED** |
| **`M0-W1-E-02`** | **`P1`** | [scripts/check-zero-graphics.mjs](file:///D:/projects/wuxia-mud/scripts/check-zero-graphics.mjs#L21-L169) | ① 仅对 `packages/content-schema/src/` 精确配置 `exemptPrefix` 豁免 `\bmap_coord\b` 字面量规则（仍扫描 `<svg`/`<canvas`/SVG URI/Emoji/图片后缀，其余目录保持 100% 拦截 `map_coord`），彻底解除 Wave 2 Schema 非法字段拦截器自命中隐患；② `'apps/mobile-web/vite.config.ts'` 已纳入 `TARGET_PATHS`，`'.webmanifest'` 已纳入 `TEXT_EXTENSIONS`，`'motion'`/`'lottie-web'`/`'lottie-react'`/`'react-konva'` 已补入 `FORBIDDEN_PACKAGES`；实测 `wsl-pnpm.sh check:zero-graphics` 退出码 `0`。 | **CLOSED** |
| **`M0-W1-E-03`** | **`P2`** | [scripts/check-cleanroom.mjs](file:///D:/projects/wuxia-mud/scripts/check-cleanroom.mjs#L74-L76) | L75 `'不知火'` 已精确化为 `'不知火舞'` 与 `'不知火流'`，兼顾 SNK 商业 IP 拦截与古典散文“不知火候”零误伤；实测 `wsl-pnpm.sh check:cleanroom` 退出码 `0`。 | **CLOSED** |

### 2. 编码、Lint 与 `/ws` 终审卫生核验

- **编码与换行符**：修改后的 `eslint.config.mjs`、`scripts/check-zero-graphics.mjs`、`scripts/check-cleanroom.mjs` 全部实测 **`BOM=False | CR=0`**（纯 UTF-8 LF）。
- **全套门禁命令**：`wsl-pnpm.sh check:cleanroom`（`exit=0`）、`wsl-pnpm.sh check:zero-graphics`（`exit=0`）、`wsl-pnpm.sh lint`（`exit=0`）。
- **`/ws` 工作板**：`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`（`exit=0`），`ws.py board --check` 输出 `BOARD.md is in sync.`（`exit=0`）。
- **放行裁决**：Wave 1（`20261227_m0_repo_bootstrap`）基建底座准予 `seal` 封板，可安全放行 Wave 2（`20261227_m0_content_schema` + `20261227_m0_core_engine`）并发实施。

---

## Wave 2：`20261227_m0_content_schema` & `20261227_m0_core_engine` — Round 1 独立审查

- **审查目标任务**：
  - `20261227_m0_content_schema`（`rev: 5`, `status: pending_review`, 作者：`schema-dev`）
  - `20261227_m0_core_engine`（`rev: 5`, `status: pending_review`, 作者：`mobile-architect`）
- **本轮结论**：**`SIGN-OFF: CHANGES_REQUESTED`（`P0 = 2`, `P1 = 2`, `P2 = 2`）**
  - `@wuxia/content-schema` 整体工程质量极高（双入口 `.` 与 `./bundle` 零类型拓宽、零 `node:*`/`yaml` 泄漏、原子写盘 `openSync -> fsyncSync -> renameSync`、路径穿越拦截、9/9 正负例单测全绿）；`@wuxia/engine` 亦实现了纯 ES2022 零 DOM/零 `@types/node`/零 `any` 与 `87.49%` 行覆盖率。
  - 但通过**跨包真实 Bundle 运行态探针与对抗安全复现**，检出 **2 项 `P0` 跨包运行态功能破损**、**1 项 `P1` `WXM1` 解压炸弹与残缺存档崩溃漏洞**、以及 **1 项 `P1`（含 4 处子缺口）Wave 3 `mobile-web`/`cli-runner` 契约阻塞项**，须在进入 Wave 3 前闭环并复核。

### 1. 一手命令与探针核验矩阵

| 核验维度 | 实测命令 / 探针方法 | 一手实测结果 | 判定 |
|---|---|---|---|
| **Scope 正交与越界审计** | 全仓文件树对比 Wave 1 封板快照 | Wave 1 全部基建文件（`package.json`, `pnpm-lock.yaml`, `eslint.config.mjs`, `scripts/*`, 4 子包 `package.json`）字节级零改动；`apps/*` 零越界写入 | **PASS** |
| **UTF-8 无 BOM + 纯 LF** | 全仓 62 个文本源码/配置/YAML 文件字节扫描 | 62/62 文件均为 **`BOM=False \| CR=0`**；编译产物 `anping-demo.bundle.json`（`63,182` bytes）亦为无 BOM + LF | **PASS** |
| **TS `strict` 与 `any` 审计** | `--filter @wuxia/content-schema typecheck`、`--filter @wuxia/engine typecheck`、全量正则扫描 | 两包 `tsc --noEmit` 均 `exit=0`；`packages/*/src` 与 `tests` 实测 **`ZERO_ANY_OR_TS_IGNORE`**（0 处 `any` / `@ts-ignore` / `@ts-expect-error`） | **PASS** |
| **内容 Lint、单测与引擎覆盖率** | `content:lint`、`content-schema test`、`engine vitest run --coverage`、`lint`、`check:cleanroom`、`check:zero-graphics`、`ws.py doctor` | `content:lint` 0 Error（`hash=09cd2249739c…`）；`content-schema` `9/9` 通过；`engine` `7/7` 文件 `36/36` 通过（**Lines `87.49%` ≥ 85%**，Funcs `99.25%`）；根 `lint`、`check:cleanroom`（50 文件 0 违规）、`check:zero-graphics`（5 manifest + 33 文件 0 违规）、`ws.py doctor`（0 errors）全绿 | **PASS** |
| **状态不可变性（Immutability）** | 审读 `engine.ts:step`、`state-utils.ts:cloneState`、`queries.ts` | `step()` 入口深拷贝全部嵌套容器（`skills`/`equippedSkills`/`equippedGear`/`inventory`/`keyCollectibles`/`overflowStash`/`npcOverrides`/`flags`/`vars`/`rumors`/`recentLogs`/`activeDialogue`/`activeCombat.playerCooldowns`）；`queries.ts` 只读包装 `{ ...state, eventSeq }` 不污染输入 `state` | **PASS** |
| **真实 Bundle 跨包战斗与服药探针** | `tsx` 直载 `loadAnpingDemoRegistry()` 实跑绝招/普攻与服 `金创药` | **检出战报原样泄露 `{attacker}` / `{target}{part}` 占位符（`M0-W2-E-01` `P0`）及 `heal_pct` 差 100 倍且双加外伤（`M0-W2-E-02` `P0`）** | **FAIL (`P0`)** |
| **`WXM1` 密令解压炸弹与畸形载荷探针** | 构造 `< 2,100` 字高压缩比合法 CRC `WXM1` 炸弹与 `185` 字残缺字段合法 CRC `WXM1` | **2,092 字密令无上限解压出 1.5 MB 字符串；185 字残缺密令 `decodeSaveCode -> ok: true` 后下一步 `step()` 直接抛未捕获 `TypeError` 崩溃（`M0-W2-E-03` `P1`）** | **FAIL (`P1`)** |
| **Wave 3（CLI + `360×780` Web）契约就绪度** | 实测 `selectStatusHeader` 5 位数三资源像素宽、`ascii_box` 结构、模式 B 对话流与满包舍弃指令 | **检出 5 位数三资源宽 `~376px > 328px`、`ascii_box` 缺 `gridRows` 且 `world` 混半角、对话缺 `replaceKey` 与 `prompt_choices` 块、`GameCommand` 缺 `DROP_ITEM`（`M0-W2-E-04` `P1`）** | **FAIL (`P1`)** |

---

### 2. 问题清单与可量化验收标准

#### `M0-W2-E-01` · **`P0`（跨包契约断裂 / 实机战报破损）** — `combat.ts` 占位符模板仅替换 `{actor}` 未替换 `{attacker}`，且漏对 `damage_words.*.prose` 执行模板插值，导致真实战报全量打印原始 `{attacker}` 与 `{target}{part}`

- **责任作者**：`mobile-architect`
- **具体依据**：
  1. [03-architecture-and-mobile.md](file:///D:/projects/wuxia-mud/docs/research/03-architecture-and-mobile.md#L616) §5.2.4、[content/core/basic-skills.yaml](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml#L47-L211) 与 [content/core/realms.yaml](file:///D:/projects/wuxia-mud/content/core/realms.yaml#L97-L157) 统一使用 `{attacker}`、`{target}`、`{part}` 占位符。
  2. 但 [packages/engine/src/combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L38-L49) `formatProseTemplate` 仅替换 `{actor}`（未替换 `{attacker}`），且 L411 直接拼接 `dmgProse.prose` 而未调用 `formatProseTemplate`。
  3. **一手实机探针输出**（加载真实 `anping-demo.bundle.json` 施展 `act_liuyun_jici` 对战 `npc_evil_ruffian`）：
     `"{attacker}屏息凝神，长剑清吟声中使出绝招「流云疾刺」，一道寒芒破空疾贯疤面恶徒！疤面恶徒闪避不及，左腿被结结实实击中！剑气直透{target}{part}，带出一蓬血雨（穿肉），气血 -69，内伤 -51。"`
     `"{attacker}踏步上前，翻掌向陆沉后心拍落。陆沉侧步滑开半尺，避过了{attacker}的锋芒。"`
  4. **漏测根因**：[packages/engine/tests/fixtures.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/fixtures.ts#L43-L606) 自造 Mock 未经 `validateContentBundle` 校验，私自使用了 `{actor}` 与无占位符 `damage_words`，而 `anping-demo-integration.test.ts` 未断言输出文本不含未替换 `{...}`。
- **修改验收标准**：
  1. `combat.ts` `formatProseTemplate` 同时兼容替换 `{attacker}` 与 `{actor}`（及 `{target}`、`{part}`、`{weapon}`），并对 `dmgProse.prose`（L402/L411）同样执行 `formatProseTemplate` 插值；
  2. 在 `tests/anping-demo-integration.test.ts` 中对真实 `anpingDemoBundle` 跑通普攻、闪避/招架与绝招 `act_liuyun_jici`，硬性断言所有产出 `TextBlock`（含 `spans` 与 `beats[].spans`）匹配 `/\{[a-z_]+\}/i` 为 `false`。

---

#### `M0-W2-E-02` · **`P0`（跨包单位错配 100 倍 + 双倍外伤叠加）** — `effects.ts` 的 `heal_pct` 将 `(0, 1]` 比例值重复除以 `100` 导致 `金创药` 仅回 `1` 点内伤，且 `target === 'maxhp'` 额外叠加回复外伤 `hp`

- **责任作者**：`mobile-architect`
- **具体依据**：
  1. [packages/content-schema/src/schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L253-L259) 严格约束 `pct_of_full_hp: z.number().gt(0).lte(1)`，且 [content/core/common-items.yaml](file:///D:/projects/wuxia-mud/content/core/common-items.yaml#L87-L90) 中 `item_jinchuang_yao` 配置为两条效果：`{ type: heal_pct, target: maxhp, pct_of_full_hp: 0.25 }` 与 `{ type: heal_pct, target: hp, pct_of_full_hp: 0.25 }`。
  2. 但 [packages/engine/src/effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L330-L338) 写成 `Math.max(1, Math.floor((d.fullHp * eff.pct_of_full_hp) / 100))`（多除了一次 `100`），且在 `eff.target === 'maxhp'` 分支内顺带执行了 `state.player.hp = Math.min(state.player.maxhp, state.player.hp + amount)`。
  3. **一手实机探针输出**：在 `fullHp = 200, maxhp = 100, hp = 50` 下服用真实 `item_jinchuang_yao`，实测仅恢复至 `{ afterHp: 52, afterMaxHp: 101 }`（期望 `maxhp: 150, hp: 100`）；且一旦去掉 `/ 100`，`target === 'maxhp'` 顺带加 `hp` 会与第二条 `target: 'hp'` 叠加成回复 `+50%` 外伤（`hp -> 150`）。
- **修改验收标准**：
  1. `effects.ts` `heal_pct` 统一按 `@wuxia/content-schema` 的 `(0, 1]` 比例口径计算 `Math.max(1, Math.floor(d.fullHp * eff.pct_of_full_hp))`（同步修正 `tests/conditions-effects-guards.test.ts:125` 与 `tests/fixtures.ts:911` 中违背 Schema 的 `20`/`30` 非法测试字面量为 `0.2`/`0.3`）；
  2. `eff.target === 'maxhp'` 仅提升 `state.player.maxhp`（治内伤上限），外伤 `hp` 由独立的 `{ type: 'heal_pct', target: 'hp' }` 控制；
  3. 新增真实 `item_jinchuang_yao` 集成单测：在 `fullHp = 200, maxhp = 100, hp = 50` 下服用 1 包金创药后精确断言 `maxhp === 150 && hp === 100`。

---

#### `M0-W2-E-03` · **`P1`（安全与崩溃防护）** — `save.ts` 解码 `WXM1` 密令缺少输入上限与 `fflate` 流式解压字节上限（Deflate 压缩炸弹 OOM 风险），且 `isValidCoreGameState` 校验过浅导致残缺载荷在后续 `step()` 抛未捕获 `TypeError`

- **责任作者**：`mobile-architect`
- **具体依据**：
  1. **Deflate 压缩炸弹实测**：[packages/engine/src/save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L199-L253) `decodeSaveCode` 未限制输入字符串长度，且在 CRC32 通过后直接调用无界 `inflateSync(compressed)` + 逐字符 `chars.push` 的 `utf8BytesToString`（`hash.ts:35`）。一手探针构造长度仅 **`2,092` 字符**（合法 `≤ 3,000` 字）且 CRC32 合法的 `WXM1` 密令，实测无阻拦解压出 **`1,500,000` 字符**；在安卓 WebView 中粘贴高压缩比恶意密令可瞬间触发内存暴涨（OOM 闪退）。
  2. **残缺载荷穿透后崩溃实测**：[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L159-L170) `isValidCoreGameState` 仅检查了 `currentNodeId`、`rngState.length === 4`、`player.name`、`player.hp` 4 个浅字段。一手探针构造 **`185` 字符**合法 CRC32 的残缺 `WXM1` 密令（缺 `player.skills`、`visitedNodeIds`、`inventory`、`config` 等），`decodeSaveCode` 返回 **`{ ok: true }`**，紧接着执行 `step(state, { type: 'LOOK' }, reg)` 直接抛出未捕获异常 **`TypeError: Cannot convert undefined or null to object`**，足以击穿 React/CLI 运行态甚至污染存档槽。
- **修改验收标准**：
  1. 为 `decodeSaveCode` 增加原始输入长度硬上限（如 `MAX_RAW_WXM1_INPUT_LENGTH = 16_384`）并为 `deserializeSaveEnvelope` 增加 JSON 长度上限（如 `2 * 1024 * 1024`）；将 `decodeSaveCode` 内的无界 `inflateSync` 改为 `fflate` 流式 `new Inflate()` 分块累计，一旦累计解压字节超过硬上限（如 `MAX_WXM1_DECOMPRESSED_BYTES = 512 * 1024`）立即中止解压并返回 `{ ok: false, code: 'DECOMPRESS_FAILED' }`（绝不进入 `utf8BytesToString`）；
  2. 补强 `isValidCoreGameState`（校验数值字段 `Number.isFinite`、`rngState` 4 项有限整数、所有必需数组 `visitedNodeIds`/`inspectedOnceIds`/`inventory`/`keyCollectibles`/`overflowStash`/`rumors`/`recentLogs` 为 `Array.isArray`、所有必需字典/对象 `player.skills`/`player.equippedSkills`/`player.equippedGear`/`npcOverrides`/`flags`/`vars`/`config` 非空且 `config` 四项枚举值合法）；
  3. 在 `tests/save.test.ts` 新增单测：断言上述 2,092 字压缩炸弹密令与 185 字残缺字段密令均安全返回 `{ ok: false }`，零异常抛出。

---

#### `M0-W2-E-04` · **`P1`（Wave 3 前端/CLI 跨波次契约阻塞项，共 4 处）** — `selectStatusHeader` 5 位数三资源超 `328px` 爆框、`ascii_box` 缺 `gridRows` 且 `world` 视图混半角、模式 B 对话流缺 `replaceKey`/`prompt_choices`、`GameCommand` 缺 `DROP_ITEM`

- **责任作者**：`mobile-architect`
- **具体依据**：
  1. **`selectStatusHeader` 5 位数三资源超宽爆框且漏 `(+加力)/(+法点)`**（[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L59-L70) & L102–108）：一手探针在 `hp=14200/15800(满16500), fp=65535/65535(+120), mp=65535/65535(+90)` 下实测输出 `血1.4万/1.5万(96%) · 内6.5万/6.5万 · 法6.5万/6.5万`，按 `14px` 壳层字号核算宽度达 **`~376px > 328px`**（`combatHeader.selfLine` 更超 `390px`），直接违反 [04-ui-ux-design.md](file:///D:/projects/wuxia-mud/docs/research/04-ui-ux-design.md#L206) §3.1 `≤ 308px ≤ 328px` 零折行硬预算，将在 Wave 3 `chrome-headless-shell` `360×780` 视口冒烟中触发折行破高，且丢失了 `(+fpPlus)`/`(+mpPlus)` 显示。
  2. **`ascii_box` 缺少 `gridRows?: string[][]` 且 `world` 视图混入半角字符破坏 14 列 CSS Grid**（[protocol-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L69-L77)、[formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts#L258-L341)）：`04` §1.3/§2.1 与执行计划任务 5 要求 Web `AsciiGridBox` 以 `.ascii-grid-box { display: grid; grid-template-columns: repeat(14, 1em) }` 渲染 `ascii_box.gridRows: string[][]`。当前 `TextBlock` 无 `gridRows` 字段，`renderRegionAsciiMap` 裁掉了行尾 `\u3000` 导致各行长度不等，且 `formatAsciiMapBlock(..., 'world')` 产出的 `ascii_box` 含有半角空格/数字/斜杠 `（已探 1/3 处）` 且超 14 列。
  3. **模式 B 对话步进缺 `replaceKey` 刷屏且未输出 `prompt_choices` 选项块**（[formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts#L343-L356)、[engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L476-L540)）：一手探针显示 `TALK_NPC` 后执行 `ADVANCE_DIALOGUE` 会追加第 2 个无 `replaceKey` 的 `dialogue` 块（重复打印第 1 句 + 第 2 句），且到末句 `!vm.hasMoreLines` 时 `step()` 未在 `textBlocks` 中产出 `prompt_choices` 块（违背 `04` §2.1 `prompt_choices`“对话段尾纵向单选”契约，迫使 CLI/Web 绕开 `TextBlock[]` 自行拼装选项 `TextSpan`）。
  4. **`GameCommand` 缺 `DROP_ITEM`（舍弃物品）指令**（[protocol-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L81-L114)）：`04` §3.5.C 要求行囊支持普通物品 `[舍弃]` 以腾出 20 格空位后 `[一键取回]` 暂存箱（`CLAIM_OVERFLOW`）；当前无 `DROP_ITEM` 指令，连引擎自身单测 `navigation-dialogue-formatter.test.ts:219` 都只能手写 `s.inventory.pop()` 模拟腾格。
- **修改验收标准**：
  1. `selectStatusHeader` 对齐 `03` §4.1 / `04` §3.1：附带非零 `(+fpPlus)`/`(+mpPlus)`；三资源并存或超万时采用紧凑格式（如 `血1.4万(伤)` + `内6.5万(+120)` + `法6.5万(+90)`），单测断言 `65,535` 极限三资源 + 内伤 + 加力法点下第 2 行与 `combatHeader.selfLine` 估算像素宽严格 `≤ 328px`（`14px` 字号下）；
  2. `TextBlock` 增补可选 `gridRows?: string[][]`（每行固定填充至 `maxCols <= 14` 个单码点纯全角字符，附可选 `asciiHeader?: string; asciiLegend?: string`，同时保留 `spans` 供 CLI 直接打印）；`scope === 'world'` 在无世界栅格时改为纯全角 `≤14` 格或输出 `system_notice`/`narration` 摘要块，确保所有 `kind === 'ascii_box'` 的 `gridRows` 100% 纯全角且列数 `<= 14`；
  3. 对话 `TextBlock` 赋予稳定 `replaceKey`（如 `dlg_${dialogueId}_${nodeId}`）消除逐句推进重复刷屏，并在 `TALK_NPC`/`ADVANCE_DIALOGUE`/`CHOOSE_DIALOGUE` 中同步输出带 `replaceKey` 的 `prompt_choices` `TextBlock`（未读完时提供 `ADVANCE_DIALOGUE` 推进词条，读完时输出含 `command`/`disabledReason`/`confirmSpec` 的对话选项 `TextSpan[]`）；
  4. `GameCommand` 与 `step()` 增补 `{ type: 'DROP_ITEM'; itemId: string; count?: number }`（严格校验 `item.droppable && !item.key_item`，战中平衡模式禁丢或统一脱战丢弃，并在 `InventoryTextVM.items[]` 暴露 `droppable`/`usableInCombat`/`usableOutOfCombat`/`equippable` 布尔标记），将 `navigation-dialogue-formatter.test.ts:219` 的 `s.inventory.pop()` 替换为正式 `step(..., { type: 'DROP_ITEM', ... })`。

---

#### `M0-W2-E-05` · **`P2`（测试夹具对齐与边界加固）** — `packages/engine/tests/fixtures.ts` Mock Bundle 未通过 `@wuxia/content-schema` 校验，`parser.ts` `look <arg>` 漏滤隐藏意象词，`hash.ts` UTF-8 续字节未验掩码

- **责任作者**：`mobile-architect`
- **具体依据**：
  1. 实测 `validateContentBundle(createMockBundle())` 返回 `ok: false`（共 13 处违规，如 `pct_of_full_hp: 30`、`tier_group: 0`、`content_hash` 非 64 位十六进制、`sect_free` 悬空），正是夹具跳过 Schema 校验掩盖了 `M0-W2-E-01/02`；
  2. [packages/engine/src/parser.ts](file:///D:/projects/wuxia-mud/packages/engine/src/parser.ts#L95) `look <arg>` 查找 `inline_inspectables` 时未像 `getVisibleNodeNpcs`/`getVisibleNodeExits` 那样先过滤 `evaluateCondition(state, i.visibility_condition, reg)`；
  3. [packages/engine/src/hash.ts](file:///D:/projects/wuxia-mud/packages/engine/src/hash.ts#L41-L61) `utf8BytesToString` 未校验多字节序列后续字节是否满足 `(b & 0xc0) === 0x80`。
- **修改验收标准**：
  修正 `fixtures.ts` 使 `createMockRegistry()` 先经 `assertValidContentBundle` 校验通过；`parser.ts:95` 增加 `visibility_condition` 过滤；`hash.ts` 补齐 UTF-8 续字节合法性校验。

---

#### `M0-W2-E-06` · **`P2`（Schema 边界防御增强）** — `AsciiLayoutCellDefSchema` 的 `row`/`col` 缺上界钳制，且 NPC `equipped_skills` L2a 校验建议核对 `slot_category` 槽位兼容性

- **责任作者**：`schema-dev`
- **具体依据**：
  1. [packages/content-schema/src/schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L627-L634) 中 `col: z.number().int().min(0)` 与 `row: z.number().int().min(0)` 未设上界（若 YAML 误填 `row: 999999` 会令渲染器分配百万行二维数组）；
  2. [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L1707-L1727) L2a 已校验 NPC `equipped_skills` 存在于 `skills` 与 `skill_levels`，但尚未校验所配武功的 `slot_category` 与槽位匹配（如防止将 `dodge`/`force`/`knowledge` 误配入 `weapon` 或 `unarmed` 槽）。
- **修改验收标准**：
  为 `AsciiLayoutCellDefSchema` 增加 `col: ...max(13)` 与 `row: ...max(64)`；在 L2a NPC `equipped_skills` 检查中补充槽位类别兼容性校验（`slotName === 'parry' ? eqSkill.slot_category === 'parry' || eqSkill.slot_category === 'unarmed' || eqSkill.slot_category === 'weapon' : eqSkill.slot_category === slotName`），并补充对应负例断言。

---

## Wave 2：`20261227_m0_content_schema` & `20261227_m0_core_engine` — Round 2 独立复核与终审签收

- **审查目标任务**：
  - `20261227_m0_content_schema`（`rev: 8`, `status: pending_review`, 作者：`schema-dev`）
  - `20261227_m0_core_engine`（`rev: 7`, `status: pending_review`, 作者：`mobile-architect`）
- **终审结论**：**`SIGN-OFF: PASS`（遗留 `P0 = 0`, `P1 = 0`, `P2 = 0` · 6/6 项全数 `CLOSED`，零新增回归缺陷）**

### 1. Round 1 问题闭环逐项实测核销

| 问题编号 | 原级别 | 责任作者 | 独立复核实机探针与单测证据 | 状态 |
|---|---|---|---|---|
| **`M0-W2-E-01`** | **`P0`** | `mobile-architect` | [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L43-L61) `formatProseTemplate` 已同时支持 `{attacker}`/`{actor}`/`{target}`/`{part}`/`{weapon}`/`{move}` 并对 `dmgProse.prose`（L402–409）同步插值；实机探针加载最新 `anping-demo.bundle.json` 触发 `act_liuyun_jici` 实测输出 `「陆沉屏息凝神…剑气直透疤面恶徒左腿，带出一蓬血雨（穿肉），气血 -69」`，`leakedBraces = 0`。 | **CLOSED** |
| **`M0-W2-E-02`** | **`P0`** | `mobile-architect` | [effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L330-L338) `heal_pct` 已统一按 `(0, 1]` 比例计算 `Math.max(1, Math.floor(d.fullHp * eff.pct_of_full_hp))` 且 `target === 'maxhp'` 仅回内伤上限；实机探针在 `fullHp=200, maxhp=100, hp=50` 下服用真实 `item_jinchuang_yao`，实测输出 **`{ hp: 100, maxhp: 150 }`**（内外伤各精确 `+50`）。 | **CLOSED** |
| **`M0-W2-E-03`** | **`P1`** | `mobile-architect` | [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L16-L19) 新增 `MAX_RAW_WXM1_INPUT_LENGTH=16384`、`MAX_RAW_SAVE_JSON_LENGTH=2MB` 与 `inflateBounded`（基于 `fflate.Inflate` 流式分块上限 `MAX_WXM1_DECOMPRESSED_BYTES=256KB`）及全字段 `isValidCoreGameState`（L243–347）；实机对抗探针实测：`2,092` 字合法 CRC 1.5MB 炸弹密令安全返回 `{ ok: false, code: 'DECOMPRESS_FAILED' }`，`185` 字残缺合法 CRC 密令安全返回 `{ ok: false, code: 'INVALID_ENVELOPE' }`，零异常崩溃。 | **CLOSED** |
| **`M0-W2-E-04`** | **`P1`** | `mobile-architect` | 四处 Wave 3 契约全量打通：① `selectStatusHeader` 在 `14200/15800(16500), 65535(+120), 65535(+90)` 下实测输出 `血1.4万(伤) · 内6.5万(+120) · 法6.5万(+90)`（`14px` 下实算 `316px <= 328px`，战斗行 `己 血1.4万(伤) 内6.5万(+120) 法6.5万(+90)` 实算 `307px <= 328px`）；② `ascii_box`（`region` 与 `world` 双模式）实测 `allLen14 = true` 且 `allPureFullwidth = true`；③ `TALK_NPC`/`ADVANCE_DIALOGUE` 实测携带稳定 `replaceKey` 并同步输出 `prompt_choices` 选项块；④ `DROP_ITEM`（及短令 `舍弃 青钢长剑`）与 `CLAIM_OVERFLOW` 实测满 20 格舍弃 1 件后取回暂存箱闭环通过，`InventoryTextVM` 完整暴露 `droppable`/`usableInCombat`/`usableOutOfCombat`/`equippable`。 | **CLOSED** |
| **`M0-W2-E-05`** | **`P2`** | `mobile-architect` | `validateContentBundle(createMockBundle())` 实测 `ok: true`；`parser.ts:95` 已过滤 `inline_inspectables.visibility_condition`；`hash.ts:43-78` 已补齐 UTF-8 续字节 `(b & 0xc0) === 0x80` 与过长编码拦截（实测 `[0xc2, 0x20]` 精确抛错）。 | **CLOSED** |
| **`M0-W2-E-06`** | **`P2`** | `schema-dev` | [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L627-L634) `AsciiLayoutCellDefSchema` 已补 `.max(13)` / `.max(64)`（实测 `row=65` 精确拦截），L2a NPC `equipped_skills` 已补 `L2A_SLOT_MISMATCH` 槽位类别校验（实测 `weapon='basic_dodge'` 精确拦截），并同步落地了 `ALLOWED_PROSE_PLACEHOLDERS` 模板白名单校验。 | **CLOSED** |

### 2. 新引入字段回归扫雷与全量门禁复验

- **新增状态字段一致性核查**：Round 1 修复离散时钟引入的 `GameState.cultivationTimeFracSec` 已同步在 `engine.ts:createNewGame`（初始化 `0`）、`state-utils.ts:cloneState`（深拷贝传递）、`save.ts:isValidCoreGameState`（`isFiniteNumber` 强校验）及 `tests/save.test.ts` 完整覆盖，无序列化脱节或不可变性回退。
- **全套门禁命令一手复跑（全部 `exit=0`）**：
  - `content:lint`：`0` Error（`nodes=3, npcs=2, skills=8, items=6, dialogues=2, hash=3c2f60cb8027…`，`anping-demo.bundle.json` `63,929` bytes）
  - `--filter @wuxia/content-schema typecheck` & `test`：`tsc --noEmit` `0` Error，Vitest `10/10` 全绿
  - `--filter @wuxia/engine typecheck` & `test:coverage`：`tsc --noEmit` `0` Error，Vitest `7/7` 文件 `38/38` 用例全绿，v8 行覆盖率 **`87.56% >= 85%`**（Funcs `99.31%`，Branches `73.02%`）
  - `lint`（根 ESLint）、`check:cleanroom`（50 文件 `0 violations`）、`check:zero-graphics`（5 manifest + 33 文件 `0 violations`）全绿
  - 全仓 62 文本文件 `BadEnc=0`（100% UTF-8 无 BOM + LF）、`AnyOrTsIgnore=0`、`ws.py doctor` `0 errors, 0 warnings`、`board --check` 同步通过。
- **放行裁决**：Wave 2（`20261227_m0_content_schema` 与 `20261227_m0_core_engine`）工程与安全质量达标，准予不可变 `seal` 封板，可立即放行 Wave 3（`20261227_m0_cli_runner` ∥ `20261227_m0_pwa_shell`）并发实施。

---

## Wave 3A：`20261227_m0_cli_runner` — Round 1 独立审查（终审签收）

- **审查目标任务**：`20261227_m0_cli_runner`（`rev: 4`, `status: pending_review`, 作者：`mobile-architect`）
- **终审结论**：**`SIGN-OFF: PASS`（`P0 = 0`, `P1 = 0`, `P2 = 2` · 零阻塞项，一次达标放行）**

### 1. 一手实测核验矩阵

| 核验维度 | 实测命令 / 对抗探针 | 一手实测结果 | 判定 |
|---|---|---|---|
| **Scope 写边界与存档隔离** | 扫描 `apps/cli-runner` 与仓库根目录散落文件 | 仅新增任务卡声明的 9 个 TS/配置文件（加 Wave 1 `package.json` 共 10 文件）；仓库根目录 `RootStraySaves=0`（默认落盘严格指向已 `.gitignore` 的 `apps/cli-runner/.saves`）；未触碰 `packages/**`、`content/**` 或 `apps/mobile-web/**` | **PASS** |
| **编码、类型严格度与 ESLint** | 字节级 BOM/CR 检测、正则扫描、`--filter @wuxia/cli-runner typecheck` & `lint` | 10/10 文件 **`BOM=False \| CR=0`**；`CliAnyOrTsIgnore=0`；`tsc --noEmit` 与 `eslint` 均 `0 errors, 0 warnings`（`exit=0`） | **PASS** |
| **`storage.ts` 原子落盘、`.bak` 防毒化自愈与路径穿越防护** | 审读 `storage.ts` + 实跑 `storage.test.ts` + 实机 `save ../evil` 探针 | ① `SLOT_ID_PATTERN`（`^[a-zA-Z0-9_-]{1,32}$`）+ `resolve` 目录前缀双保险，实机 `save ../evil` 精确拦截；② `atomicWriteUtf8` 完整执行 `openSync -> writeFileSync -> fsyncSync -> closeSync -> renameSync` 及异常 `.tmp` 清理；③ 覆写前**仅在旧主档校验通过（`existingCheck.ok`）时才更新 `.bak`**（防止损坏主档反向污染有效备份），主档损坏自动回退 `.bak`；④ `UNSUPPORTED_FUTURE_VERSION` 同时拒绝覆写与静默降级 | **PASS** |
| **`confirmSpec` 高危确认不可绕过性** | 审读 `session.ts:144-175, 386-402` + 8 步剧本实测 | 无论通过数字快捷菜单还是直接手敲 `kill`/`劈`/`斩杀` 短令，`dispatchCommand` 均强制拦截进入 `pendingConfirm` 两步确认门禁（实测 `cancel` 安全撤回、`确认` 方可执行） | **PASS** |
| **表现层纯净度与 8 步固定 Seed 剧本回归** | 审读 `session.ts`/`renderer.ts` + `--filter @wuxia/cli-runner vitest run --coverage` | 100% 薄消费 `@wuxia/content-schema/bundle` 与 `@wuxia/engine`，零重复数值/战斗公式；`5/5` 单测全绿（Lines `81.83%`, Funcs `87.50%`），从 `exp=0` 零作弊跑通完整 8 步 M0 闭环且双次重跑 `finalStateJson`、`wxm1Code` 与全文 `sha256` 100% 一致 | **PASS** |
| **CLI 参数透传、畸形输入与 EOF 稳定性** | 实跑 `play:cli --non-interactive --seed 20261227 --commands look,map,quit`、`play:cli -- --script '999;0;未知乱码;save ../evil;import WXM1.bad.00000000;save test_slot;load test_slot;quit'` 及管道 EOF 探针 | `--commands` 与前置 `--` `--script` 均零吞参正常执行；越界序号、未知指令、路径穿越槽位、损坏密令与管道 EOF 全部优雅提示并以 `exit=0` 正常退出，零未捕获异常 | **PASS** |

---

### 2. 非阻塞优化建议（`P2`，不阻塞 M0 封板，留作 M1 顺手打磨备忘）

#### `M0-W3A-E-01` · **`P2`（管道多行标准输入流式缓冲）** — `cli.ts` 交互循环使用 `while + rl.question` 在非 `--commands` 管道一次性灌入多行文本并立即关闭 `stdin` 时仅消费首行

- **责任作者**：`mobile-architect`
- **具体依据**：[apps/cli-runner/src/cli.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/src/cli.ts#L116-L135) 在交互态使用 `rl.question` 循环；实测通过 `printf 'look\n999\nstatus\n' | play:cli` 一次性管道写入并即刻触发 EOF 时，Node `readline/promises` 在首行解析微任务后收到流关闭事件使第 2 次 `rl.question` 抛出 `ERR_USE_AFTER_CLOSE` 被 `catch { break }` 退出（标准非交互入口 `--commands` / `--script` 及真人逐行输入不受影响）。
- **后续优化建议**：M1 可将交互循环改为 `rl.setPrompt('\n江湖指令> '); rl.prompt(); for await (const line of rl) { ... }` 异步迭代器，兼顾真人 TTY 与多行管道重定向。

#### `M0-W3A-E-02` · **`P2`（未来带显隐条件师长的名称解析对齐）** — `session.ts` 的 `resolveNodeNpcId` 建议复用可见 NPC 列表

- **责任作者**：`mobile-architect`
- **具体依据**：[apps/cli-runner/src/session.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/src/session.ts#L552-L560) `resolveNodeNpcId` 直接遍历 `node.npcs`（M0 两名 NPC 均无 `spawn_condition` 故无实际影响）；M1/M2 引入跨派令牌条件现身师父后，建议改为查询 `selectRoomQuickSummary(this.state, this.reg).npcs` 以确保未现身 NPC 不可通过 `learn <name>` 被提前感知。

---

## Wave 3B：`20261227_m0_pwa_shell` — Round 1 独立审查

- **审查目标任务**：`20261227_m0_pwa_shell`（`rev: 5`, `status: pending_review`, 作者：`ui-designer`）
- **本轮结论**：**`SIGN-OFF: CHANGES_REQUESTED`（`P0 = 1`, `P1 = 4`, `P2 = 3`）**
  - `apps/mobile-web` 的零图形纯文字架构基座完成度高：全量 29 个源码/配置/测试文件 `BOM=False | CR=0`、`WebAnyOrTsIgnore=0`、0 账号/0 联网请求、`tokens.css` 三套主题与 `04` §1.2 WCAG Token 100% 吻合、`--font-size-chrome: 14px` 与 `--font-size-body` 严格解耦、IndexedDB 单事务双表（`slots` + `slots_bak`）同步 SHA-256 核验与防毒化回退扎实、`BUILD_TARGET=pwa|cap` 双构建 SW 隔离且 `dist-*` 零宿主机路径泄漏、`chrome-headless-shell` `360×780`（`17px` / `21px`）无头排版断言一次全绿、CLI ↔ Web `WXM1` 密令双向无损互导实测通过。
  - 但经独立运行态对抗探针与构建字节审计，检出 **1 项 `P0` 战后生死决断读档永久硬死锁（附带对话态读档选项丢失）**、**2 项 `P1` 触控委托/高危防误触与防剧透破口**、**1 项 `P1` `M0-G5` 生产包 gzip `< 150 KB` 硬门禁超标（`zod` 被静态 `modulepreload` 进首屏致达 `165.16 KiB / 172.53 KiB`）**，以及 **1 项 `P1` 表现层越权推导/截断引擎领域状态**，须由 `ui-designer` 在 `apps/mobile-web` Scope 内修复并进入 Round 2 复核。

### 1. 一手实测核验矩阵

| 核验维度 | 实测命令 / 对抗探针 | 一手实测结果 | 判定 |
|---|---|---|---|
| **Scope 正交、编码与类型严格度** | 全仓 99 文本文件字节扫描、`--filter @wuxia/mobile-web typecheck` & `lint` | 仅落盘 `apps/mobile-web/**` 授权 Scope 内文件；29/29 文件 **`BOM=False \| CR=0`**；`WebAnyOrTsIgnore=0`；`tsc --noEmit` 与 `eslint` 均 `0` 报错（`exit=0`） | **PASS** |
| **零图形、洁净室与零账号/零联网** | `check:cleanroom`、`check:zero-graphics`、源码全量检索 `fetch`/`WebSocket`/`login` | 86 文件 `0` 洁净室违规；5 清单 + 59 文件 `0` 图形/图标/Emoji 违规；源码 `0` 联网 API、`0` 账号界面、`noopSyncAdapter.enabled === false`、无假宋体切换开关 | **PASS** |
| **双构建 SW 隔离与缓存路径防泄漏** | 审计 [vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts) + 逐文件扫描 `dist-pwa/`（10 文件）与 `dist-cap/`（7 文件） | `cacheDir` 显式绑定非 `VITE_` 前缀 `WUXIA_VITE_CACHE_DIR`；`dist-cap/` 含 **`0` 个** `sw.js`/`workbox-*.js`/`registerSW.js`（且 `initEnv()` 在 Capacitor 原生容器主动注销残留 SW）；双产物均 **`0` 处** `/tmp/wuxia-mud-vite-cache`、`/mnt/d`、`D:\projects` 泄漏 | **PASS** |
| **`360×780`（`17px` + `21px`）真实无头浏览器排版断言** | `--filter @wuxia/mobile-web test:viewport`（CDP 直连 WSL `chrome-headless-shell`） | `VIEWPORT_SMOKE_OK`：`17px` 与 `21px` 下全程 `scrollWidth=360`、`graphicCount=0`、`consoleErrors=0`、`pageExceptions=0`；顶栏固定 `14px`/`56px`、卷轴/覆盖页 `21px`；14 列全角 `AsciiGridBox` 实宽 `210px <= 328px`（`gridOverflow=false`）；`TwoStepConfirmPrompt` `21px` 下 `cancelTop === acceptTop === 686`（左右贴边单行零折行，按钮盒高 `44px`） | **PASS** |
| **IndexedDB 主备原子回退与 CLI ↔ Web `WXM1` 双向互导** | `--filter @wuxia/mobile-web test`（`11/11` 通过）+ 跨端互导探针 `Probe D` | 单事务 `[slots, slots_bak]` 同步 SHA-256 校验与主档损坏自动回退 `.bak`、未来版本 `schema_version > 1` 禁覆写验证通过；`CliGameSession` 导出 `986` 字 `WXM1` -> `mobile-web` 还原推进 -> 导出 `1,046` 字 `WXM1` -> `CliGameSession` 无损还原全绿 | **PASS** |
| **战中/战后决断与对话中途存读档 / `WXM1` 恢复探针** | 实机探针 `Probe A`（`post_combat_choice` 读档）与 `Probe B`（对话选项态读档） | **检出战后生死决断态刷新/读档后全屏 `<button> count = 0` 永久硬死锁，且对话态读档后 `prompt_choices` 归零丢失全部选项（`M0-W3B-E-01` `P0`）** | **FAIL (`P0`)** |
| **Voronoi `22px` 委托边界与组件点击冒泡探针** | 实机探针 `Probe C1`（直点 `enable_condition` 锁定选项）与 `Probe C2`（点 `TwoStepConfirmPrompt` 第二步按钮） | **直点锁定选项被 `18px <= 22px` 邻行 Voronoi 劫持误触发已解锁选项；`TwoStepConfirmPrompt` 第二步取消/确认按钮漏 `e.stopPropagation()` 且容器未过滤原生控件冒泡，误触上方 `22px` 内词条（`M0-W3B-E-02` `P1`）** | **FAIL (`P1`)** |
| **短令栏高危门禁一致性与四拍战报首尾防剧透审计** | 实机探针 `Probe E`（`submitTextCommand('kill')`）+ 审读 `gameStore.ts` / `PureTextStatusHeader.tsx` | **短令栏输入 `kill`/`劈` 一步跳过 `confirmSpec` 与双重 `400ms` 锁直接斩杀；终结回合 `t=0ms` `activeCombat` 置 `null` 致首拍提前切回探索界面，且 `capturePreCombatFrame` 空状态数组致首拍泄漏僵直标签（`M0-W3B-E-03` `P1`）** | **FAIL (`P1`)** |
| **`M0-G5` 生产包 `dist-pwa/` JS+CSS gzip `< 150 KB` 硬门禁** | 逐文件计算 `dist-pwa/` `gzip -9` 体积并解析 `dist-pwa/index.html` `modulepreload` 依赖图 | **`content-validator-*.js`（`zod` + `schemas.ts`，`20.00 KiB` gzip）被 `index.html` 静态 `modulepreload` 进首屏：首屏必需 JS+CSS gzip = `169,121 B`（`165.16 KiB`），`assets/*.{js,css}` 总计 = `176,669 B`（`172.53 KiB`），均超出 `< 150 KB` 硬门禁（`M0-W3B-E-04` `P1`）** | **FAIL (`P1`)** |
| **表现层零重复领域推导审计** | 逐行核对 `PureTextOverlaySheet.tsx`、`ContextQuickTextRow.tsx`、`CharacterCreateView.tsx` | **武学六槽展示未读每槽 `derivePlayerStats` 致兵器失配时双槽有效等级虚高，战中调招漏 `magic` 误映射至 `unarmed` 且未滤基本功；创角推演未按所选性别过滤单性别门派且误将中性提示当警告（`M0-W3B-E-05` `P1`）** | **FAIL (`P1`)** |

---

### 2. 问题清单与可量化验收标准

#### `M0-W3B-E-01` · **`P0`（运行态永久硬死锁 + 对话恢复断流）** — `gameStore.ts#enterPlayingWithState` 恢复存档或 `WXM1` 密令时遗漏重建 `post_combat_choice` 生死决断块与对话 `prompt_choices` 选项块

- **责任作者**：`ui-designer`
- **具体依据**：
  1. 在 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L502-L533) 中，每次指令步进（含生死决斗击倒对手进入 `nextState.activeCombat.phase === 'post_combat_choice'` 的那一拍）均立即调用 `persistAutoSave(nextState)` 写入 `auto` 自动存档槽。
  2. 但 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L321-L383) 的 `enterPlayingWithState` 在从任意槽位读档、`WXM1` 密令或 `.json` 恢复时，仅推入 `sceneVm.headerBlock`（及半成品 `activeDialogue` 文本块），**完全未处理 `workingState.activeCombat !== null`**：
     - 当 `workingState.activeCombat.phase === 'post_combat_choice'` 时，未调用引擎 `buildPostCombatChoiceBlock(workingState, enemyDef)` 推入战后生死决断 `prompt_choices` 块；而此时 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L62-L118) 处于战斗头（0 按钮）、[App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L75-L77) 隐藏底部五页签、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L87-L95) 仅渲染静态提示文字 `· 胜负已分…请于上方卷末定夺生死`（0 按钮）。**实机探针 `Probe A` 渲染 `<App />` 实测全屏 `<button> count = 0`**，且唯一的 `room_header` 因处于列表末尾（`ageTier === 0`）绕过了 [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L136) `ageTier > 0` 的历史战斗链接禁用判断，玩家既无法饶命/斩杀，也无法打开卷宗切档或退回创角页，**自动存档 100% 永久锁死**。
     - 当 `workingState.activeDialogue !== null` 时（L343–366），L344 存在无效死代码 `const dlgRes = step(workingState, { type: 'LOOK' }, registry); void dlgRes;`，且仅推入了 `kind: 'dialogue'` 台词块，**漏推了 `dlgVm.hasMoreLines` 时的续读提示及 `!dlgVm.hasMoreLines` 时的 `kind: 'prompt_choices'` 选项块**。实机探针 `Probe B` 实测恢复后 `prompt_choices` 从 `1` 变为 `0`，在底栏收起的模式 B 下所有对话分支均不可点选。
- **修改验收标准**：
  1. 在 `enterPlayingWithState` 中移除死代码 `step(..., { type: 'LOOK' })`：
     - 若 `workingState.activeCombat !== null`：当 `phase === 'post_combat_choice'` 时，查询 `registry.getNpc(workingState.activeCombat.enemyId)` 并通过 `@wuxia/engine` 导出的 `buildPostCombatChoiceBlock` 追加生死决断 `prompt_choices` 块；当 `phase === 'await_command'` 时追加一条战况恢复 `system_notice` 块；同时在 [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L136) 中将非交互判定修正为：`committedState?.activeCombat !== null` 时，除当前生效的最新 `prompt_choices` 块外，一切 `room_header` / 场景调查 / 移动链接（无论 `ageTier` 是否为 `0`）均禁用点击；
     - 若 `workingState.activeDialogue !== null`：根据 `selectDialogueTextFrame(workingState, registry)`，在 `dlgVm.hasMoreLines === true` 时附带续读提示，在 `!dlgVm.hasMoreLines && dlgVm.choices.length > 0` 时完整重建带 `CHOOSE_DIALOGUE`、`disabledReason` 与 `confirmSpec` 的 `prompt_choices` 块；
  2. 在 `apps/mobile-web/tests/` 新增回归单测：覆盖 `post_combat_choice` 与 `activeDialogue`（末段带选项）两种状态下的 `saveSlot -> loadFromSlot` 及 `exportCurrentWxm1 -> importFromWxm1` 往返，断言恢复后 `TwoStepConfirmPrompt` 饶命/斩杀按钮与对话选项词条 100% 可渲染并可点击闭环。

---

#### `M0-W3B-E-02` · **`P1`（触控人因与事件冒泡缺陷）** — `PureTextScrollStage` `22px` Voronoi 委托将直点锁定词条（`enable_condition` 未满足）劫持至邻行可用选项，且 `TwoStepConfirmPrompt` 第二步按钮冒泡误触邻近 Voronoi 词条

- **责任作者**：`ui-designer`
- **具体依据**：
  1. **直点锁定选项被邻行 Voronoi 吞噬劫持（`Probe C1` 实证）**：
     - [TextSpanButton.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextSpanButton.tsx#L46-L59) 渲染 `isDisabled`（如 `enable_condition` 未满足的 `span-disabled-link`，带 `aria-disabled="true"`）时未绑定 `onClick={(e) => e.stopPropagation()}`；
     - [PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L108) 在收集 Voronoi 候选集时直接跳过 `aria-disabled="true"`（`if (!node || node.getAttribute('aria-disabled') === 'true') continue;`），且入口未检查 `e.target` 是否落在禁用词条上。
     - 在 `17px × 1.80 = 30.6px` 标准行距下，相邻两行字形盒间距仅 `13.6px`（`< 22px`）。当第 1 行为可用对话选项（`y = 300..317`）、第 2 行为 `enable_condition` 锁定选项（`y = 330.6..347.6`）时，玩家手指直接点在第 2 行锁定选项上半部（`y = 335`，距第 1 行底边 `18px <= 22px`），实机探针 `Probe C1` 实测 **Voronoi 委托将其判定命中第 1 行并自动派发了 `{"type":"CHOOSE_DIALOGUE","choiceId":"ask_rules"}`**！
  2. **`TwoStepConfirmPrompt` 第二步按钮漏阻断冒泡误触 Voronoi / 空地逻辑（`Probe C2` 实证）**：
     - [TwoStepConfirmPrompt.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TwoStepConfirmPrompt.tsx#L185) 第一步按钮调用了 `e.stopPropagation()`，但 `mode="direct"`（L94–113）与 `mode="spans"` 第二步确认框（L127–149）的 `confirm-cancel-btn` 与 `confirm-danger-btn`（以及整个 `.two-step-confirm-box` 容器）**均未调用 `e.stopPropagation()`**；同时 `PureTextScrollStage.handleContainerClick`（L78）未排除来自内部原生交互控件的冒泡点击。
     - 实机探针 `Probe C2` 实测：在 `400ms` 变形静默锁期间或解锁后点击第二步 `[手下留情]` 取消按钮（`clientY = 435`），点击事件冒泡至 `PureTextScrollStage` 并触发上方 `18px` 处的 `{"type":"INSPECT_SCENE_OBJECT","actionId":"drink_anping_well"}`（或在多行对话中误触空地推进台词 / 快进战报）。
- **修改验收标准**：
  1. **双重防护根治冒泡与禁用劫持**：
     - 在 [PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L78-L99) `handleContainerClick` 起始处显式守卫：若 `(e.target as Element | null)?.closest('button, a, input, textarea, select, label, [data-voronoi-target="true"], [aria-disabled="true"], .two-step-confirm-box')` 非空则直接 `return`（直接点中目标控件本身由该控件自身 `onClick` 处理，容器 Voronoi 委托仅服务于空白间隙容差命中）；
     - **同时在 Voronoi 几何划分层封闭禁用词条缓冲区**：将 `.span-disabled-link`（`aria-disabled="true"`）一并纳入 `findVoronoiNearestTarget` 的候选几何分片（标记 `disabled: true`），当最近邻分片为 `disabled` 时静默消费且**绝不越界回退触发次近的可用词条**，从而保证即使玩家手指点在禁用选项旁 `4px` 的空白缝隙也不会误触上一行可用选项；
     - 在 `TwoStepConfirmPrompt.tsx` 的 `.two-step-confirm-box` 及全部第二步 `<button>`、以及 `TextSpanButton.tsx` 的 `.span-disabled-link` 上补齐 `onClick={(e) => e.stopPropagation()}`；
  2. 在 `voronoi-and-scroll.test.tsx` 与 `controls-and-combat.test.tsx` 补充上述两项负例回归单测。

---

#### `M0-W3B-E-03` · **`P1`（高危防误触绕过 + 四拍防剧透状态泄漏）** — 短令栏 `submitTextCommand` 绕过 `confirmSpec` 双重 `400ms` 确认直接斩杀，且四拍战报在僵直标签与战斗终结回合存在 `t=0ms` 提前剧透

- **责任作者**：`ui-designer`
- **具体依据**：
  1. **短令栏一步跳过高危确认（`Probe E` 实证）**：开启设置“底部短令栏”后，在 `post_combat_choice` 阶段输入 `kill` / `劈` / `斩杀`，[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L597-L615) `submitTextCommand` 解析出 `{ type: 'COMBAT_POST_CHOICE', decision: 'kill' }` 后直接调用 `cur.dispatchCommand(parsed.command)`，一步绕过 `TwoStepConfirmPrompt` 与双重 `400ms` 静默锁完成不可逆斩杀（对比 Wave 3A `apps/cli-runner/src/session.ts:144-175` 已严格强制拦截进入两步确认）。
  2. **四拍战报首尾防剧透破口**：
     - **终结回合 `t=0ms` 切回探索壳层**：在 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L557-L565) 中，切磋分出胜负或玩家战败回合使 `nextState.activeCombat` 变为 `null`，`dispatchCommand` 在 `t=0ms`（第 1 拍起势刚刚落字）即写入 `committedState: nextState`；因 [App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L75)、[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L60) 与 [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L82) 仅判断 `state.activeCombat !== null`，顶栏与底栏在 Beat 1（`0ms`）瞬间跳回日常探索题头与底部 5 页签，比第 3 拍定伤早 `720ms` 剧透战斗已结束！
     - **僵直/定身标签在 Beat 1–2 提前泄漏**：[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L130-L150) `capturePreCombatFrame` 将 `activeStatusLabels` 硬编码为空数组 `[]`（`targetInjuryText` 亦硬编码为 `''`），导致 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L89-L98) 命中 `else` 分支回退直读 `nextState.activeCombat.playerStunRounds / enemyStunRounds`，在施展 `act_liuyun_jici` 的第 1 拍起势瞬间即把招后才产生的 `自身僵直1合` 挂上顶栏。
- **修改验收标准**：
  1. 在 `submitTextCommand` 中检测待派发指令是否匹配当前生效 `prompt_choices` 块中带 `confirmSpec` 的高危选项（如 `COMBAT_POST_CHOICE` `kill` 或 `requires_confirm` 对话选项）：若带 `confirmSpec`，不得直接执行 `dispatchCommand`，而应向卷轴输出一条系统提示引导玩家在上方生死决断框内二次确认（或展开对应 `TwoStepConfirmPrompt` 确认态并走完 `400ms` 锁）；
  2. 修复四拍防剧透状态游标：
     - `capturePreCombatFrame` 须如实快照出招**前**的 `activeStatusLabels`（由 `prevState.activeCombat.playerStunRounds / enemyStunRounds` 生成）与出招前 `targetInjuryText`，且 `PureTextStatusHeader` 在 `presentedFrame !== null` 时**严格只读 `presentedFrame.activeStatusLabels`**，禁止回退读取 `nextState.activeCombat`；
     - 在 `isPlayingBeats && presentedFrame !== null` 播放终结回合四拍期间，`PureTextStatusHeader`、`App.tsx`（`showBottomTabs`）与 `ContextQuickTextRow` 保持战斗态展示（基于上一拍战斗快照/轮次并禁用出招按钮或仅开放 `[瞬出本合]`），直至四拍播放完毕（或点击快进）后再切换回探索顶/底栏（或在 `post_combat_choice` 下等待四拍播完再解锁生死决断交互）；
  3. 补充单测验证：① `submitTextCommand('kill')` 绝不一步直接杀死 NPC；② 施展带自僵直绝招与切磋终结回合在 Beat 1 & Beat 2（`< 720ms`）期间顶栏不泄漏新僵直标签、不提前跳回探索顶栏与底部 5 页签。

---

#### `M0-W3B-E-04` · **`P1`（硬门禁 `M0-G5` 体积超标）** — `zod` 与 `content-schema/src/schemas` 被静态 `modulepreload` 进浏览器首屏，致 `dist-pwa/` 首屏与总 JS+CSS gzip 达 `165.16 KiB / 172.53 KiB > 150 KB`

- **责任作者**：`ui-designer`
- **具体依据**：
  1. [m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md#L64) §2.2 `M0-G5` 与 §5.2 任务 5 明确规定量化硬门禁：**`dist-pwa/` JS+CSS gzip `< 150 KB`**。
  2. 当前 [vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L41-L43) 仅通过 `manualChunks` 将 `node_modules/zod` 与 `content-schema/src/schemas` 拆出 `content-validator-DNalmNKL.js`（`84,633 B` raw / **`20,482 B` = `20.00 KiB` gzip**），但因 `gameStore.ts` 顶层静态导入 `@wuxia/content-schema/bundle`（其顶层同步调用 `assertValidContentBundle`），[dist-pwa/index.html](file:///D:/projects/wuxia-mud/apps/mobile-web/dist-pwa/index.html#L13-L16) 实际输出了 `<link rel="modulepreload" crossorigin href="./assets/content-validator-DNalmNKL.js">`。
  3. 逐文件 `gzip -9` 实测数据：
     - `assets/index-D_Fv6p54.js`：`75,768 B`（`73.99 KiB`）
     - `assets/vendor-react-Bg9W9dCp.js`：`69,070 B`（`67.45 KiB`）
     - `assets/content-validator-DNalmNKL.js`：`20,482 B`（`20.00 KiB`，**首屏同步预加载**）
     - `assets/index-mPvnq9HT.css`：`3,801 B`（`3.71 KiB`）
     - `assets/PureTextOverlaySheet-CvSkso4Z.js`：`7,548 B`（`7.37 KiB`）
     - **首屏同步加载 JS+CSS 合计 = `169,121 B`（`165.16 KiB` / `169.12 KB`）> `150 KB`**；`dist-pwa/assets/*.{js,css}` 合计 = **`176,669 B`（`172.53 KiB` / `176.67 KB`）> `150 KB`**。
- **修改验收标准（已实测在 `apps/mobile-web` Scope 内 100% 可达成，无需越界修改 `packages/**`）**：
  1. `anping-demo.bundle.json` 已在构建期经 `pnpm content:lint` 与 `pnpm content:build` 完成完整 L1/L2a Zod 强校验（且玩家导入 `.json` / `WXM1` 存档走的是 `@wuxia/engine` 零 Zod 的 `isValidCoreGameState` 校验，浏览器运行期完全不需要携带 `84.6 KB` 的 `zod` + `schemas.ts`）。在 `apps/mobile-web/vite.config.ts` 中新增一个约 15 行的客户端打包插件（仅在 Vite 打包 `apps/mobile-web` 时拦截 `@wuxia/content-schema/bundle`，直接将 `../../packages/content-schema/dist/anping-demo.bundle.json` 传入 `../../packages/content-schema/src/registry.ts` 的 `createContentRegistry`，彻底树摇剔除浏览器端 `zod` 与 `schemas.ts`），同时启用已锁定在 `pnpm-lock.yaml` 中的 `minify: 'terser'`（`terser@5.51.4`）并对 `CharacterCreateView` 按需 `React.lazy` 分片；
  2. 重新执行 `build:pwa` 与 `build:cap`（确认 `dist-cap` 依旧 `0` `sw.js`），实测验证：**首屏同步加载 JS+CSS gzip `< 145 KiB`（`< 148 KB`）**，且 **`dist-pwa/assets/*.{js,css}` 全量合计 gzip 严格 `< 150 KiB`（`< 153,600 B`，若能压至 `< 150,000 B` 更佳）**，并在 `test:viewport` 中复验生产包运行 0 报错。

---

#### `M0-W3B-E-05` · **`P1`（分层边界：UI 越权重复/有损推导领域状态）** — 武学六槽面板与战中调招自行映射槽位致有效等级失真及 `magic` 误装入 `unarmed`，创角流派倾向未过滤性别门槛且混淆中性提示与硬门槛警告

- **责任作者**：`ui-designer`
- **具体依据**：
  1. **战中 `[调招]` 槽位映射缺失与未过滤基本功**：[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L99-L102) 仅过滤了 `slotCategory !== 'knowledge'`（未过滤不可直接激发的 `is_basic` 基本功），且 L194–203 手写三元链漏掉了 `'magic'` 分支直接回退为 `'unarmed'`，亦缺少将外功配入 `'parry'` 招架槽的操作入口。
  2. **武学录「当前激发六槽」未消费每槽独立 `derivePlayerStats` 结果**：[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L314-L354) 用 `allSkills.find((s) => s.skillId === eqId)`（每门武功仅单条汇总记录）替代 `@wuxia/engine` 的 `derivePlayerStats(state, registry).slots[slot]`，导致同一门剑法同时挂在 `weapon` 与 `parry` 槽且空手未持剑时，两槽显示相同虚高 `effectiveLevel` 与错位失配告警（真实引擎值应为 `weapon` 槽 `0`、`parry` 槽退化为 `floor(basic_parry / 2)`）。
  3. **创角「根器机缘推演」忽略所选性别并误标警告**：[CharacterCreateView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L94-L96) 未结合当前选中的 `gender`（结合 `registry.sectsMeta` 性别约束）过滤不收该性别的门派（默认 `gender=1` 男角首推仅收女徒的花间阁），且将全部 `fit !== 'ideal'` 的条目（含无硬门槛门派的正面风味描述）当作 `· 留意：` 警示渲染并用 `.slice(0, 2)` 截断了真正的硬门槛提示（万兽山庄 `bon <= 20` / 天师道 `int >= 24`）。
- **修改验收标准**：
  1. `PureTextOverlaySheet.tsx`「当前激发六槽」直接消费 `@wuxia/engine` 导出的 `derivePlayerStats(state, registry).slots[slot]` 展示每槽真实 `effectiveLevel` 与逐槽 `mismatch` 状态；
  2. `ContextQuickTextRow.tsx` 战中 `[调招]` 过滤掉 `def?.is_basic` 基本功，补齐 `sk.slotCategory === 'magic' ? 'magic' : ...` 精确映射，并为 `weapon`/`unarmed` 外功提供 `[配为招架]` 切换词条；
  3. `CharacterCreateView.tsx` 结合 `registry.sectsMeta` 按当前 `gender` 标注或过滤性别不符门派，且 `· 留意：` 仅展示真实未满足 `hard_condition`（`explainConditions` 非空）的门派门槛差值，不截断真实硬门槛；补充对应组件单测。

---

#### `M0-W3B-E-06` · **`P2`（安卓 PWA 返回手势体验增强）** — `AppViewportShell` 仅监听桌面键盘 `Escape`，建议补充浏览器 `History popstate` 分层退栈防误退应用

- **责任作者**：`ui-designer`
- **具体依据**：[AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx#L55-L68) 目前仅绑定 `keydown (e.key === 'Escape')`。在安卓真机 Chrome / 已安装独立 PWA 中，屏幕侧滑返回手势或系统三角返回键触发的是 `window` `popstate` 而非 `Escape` 键盘事件，若打开 `[人物志]` / `[武学录]` 覆盖页时侧滑返回会直接退出 PWA（对照 `04` §5.1“物理返回键分层拦截，优先关闭原地覆盖页”）。
- **优化建议**：当 `activeOverlay !== null || quickDrawer !== null` 从无到有打开时压入一条轻量 `history.pushState({ wuxiaLayer: true }, '')` 哨兵并在 `popstate` 中调用 `onCloseTopLayer()`（手动点 `[返回江湖]` 关闭时同步清理或复用同一哨兵栈位，避免污染历史栈）。

---

#### `M0-W3B-E-07` · **`P2`（触控细节与组件契约加固）** — `CyclingTextControl` 长按防原生上下文菜单 / 滑动取消与卸载防抖冲刷

- **责任作者**：`ui-designer`
- **具体依据**：[CyclingTextControl.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CyclingTextControl.tsx#L53-L135) 在安卓触屏上长按 `<button>` `400ms` 可能伴随触发系统 `contextmenu`，且手指在按钮盒内纵向拖动 `>10px` 准备滚屏时在 `pointercancel` 触发前缺少 `onPointerMove` 提前取消长按计时器；此外当外部消费者传入 `onCommitDebounced` 时，组件卸载 `useEffect` 直接 `clearTimeout` 而未冲刷待提交值（当前业务层防抖挂在 `gameStore.ts` 闭包故未丢数据，但补齐冲刷可令组件自身契约完备）。
- **优化建议**：记录 `pointerDown` 坐标并在 `onPointerMove` 位移 `> 10px` 时调用 `clearLongPressTimer()`，增加 `onContextMenu` 在长按触发后 `e.preventDefault()`，并在卸载清理时若有挂起的 `pendingCommitRef` 立即同步触发一次 `onCommitDebounced`。

---

#### `M0-W3B-E-08` · **`P2`（测试覆盖率配置卫生）** — `apps/mobile-web/vitest.config.ts` 未限定 `coverage.include`，致 v8 覆盖率统计混入 `dist-pwa/` 与 `dist-cap/` 产物

- **责任作者**：`ui-designer`
- **具体依据**：实跑 `vitest run --coverage` 时，因 [apps/mobile-web/vitest.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vitest.config.ts) 未像 `packages/engine/vitest.config.ts` 那样配置 `coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'] }`，`dist-pwa/**` 与 `dist-cap/**` 编译后的压缩 JS 被一并计入 `0%` 分母（将整体显示拉低至 `56.03%`）。
- **优化建议**：在 `apps/mobile-web/vitest.config.ts` 补齐 `coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'], exclude: ['src/vite-env.d.ts'] }`。

---

## Wave 3B（Round 2）+ Wave 4（`20261227_m0_cr_gate`）：M0 全链路独立复核与工程终审签收

- **审查目标任务**：
  - `20261227_m0_pwa_shell`（`rev: 9`, `status: pending_review`, 修订与收口：`ui-designer` / `mobile-architect`）
  - `20261227_m0_cr_gate`（M0 全链路端到端门禁 `M0-G1` ~ `M0-G6` 工程终审）
- **终审结论**：**`SIGN-OFF: PASS`（遗留 `P0 = 0`, `P1 = 0`, `P2 = 1` · Wave 3B Round 1 全部 `8/8` 项全数 `CLOSED`，M0 全仓 6 大硬门禁全绿准予封板）**

### 1. Wave 3B Round 1 问题闭环逐项实测核销（全部在原始失败场景独立重放验证）

| 问题编号 | 原级别 | 核验源码定位 | 原始失败探针重放与新增回归单测证据 | 状态 |
|---|---|---|---|---|
| **`M0-W3B-E-01`** | **`P0`** | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L455-L520)、[TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L151-L155) | ① `enterPlayingWithState` 在 `activeCombat?.phase === 'post_combat_choice'` 下调用 `buildPostCombatChoiceBlock` 完整重建生死决断块且不混入可点探索 `room_header`，`TextBlockView` 在 `isCombatDisplayActive` 下无论 `ageTier` 均禁点探索词条；重跑原始 `Probe A` 实测恢复后渲染 `["［饶他一命］","［痛下杀手］"]`、`voronoiSpans = 0`；② 对话态恢复已移除死代码 `step(LOOK)` 并调用 `formatDialogueBlock` + `formatDialogueChoicesBlock` 重建选项块，重跑原始 `Probe B` 实测 `prompt_choices = 1`；`cr-round1-regressions.test.tsx` 第 1 组专测通过。 | **CLOSED** |
| **`M0-W3B-E-02`** | **`P1`** | [voronoiTouch.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/voronoiTouch.ts#L46-L81)、[PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L87-L162)、[TextSpanButton.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextSpanButton.tsx#L47-L64)、[TwoStepConfirmPrompt.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TwoStepConfirmPrompt.tsx#L85-L243) | ① `.span-disabled-link`（标记 `data-voronoi-disabled="true"` + `e.stopPropagation()`）已纳入 Voronoi 几何分片作为屏蔽死区（命中 `hit.disabled` 静默消费绝不越界触发次近可用项），重跑原始 `Probe C1` 直点 `y=335` 锁定选项及 `y=326` 邻近缝隙实测 `hijacked = 0`；② `PureTextScrollStage.handleContainerClick` 入口过滤全部原生控件/确认框冒泡且 `TwoStepConfirmPrompt` 全分支补齐 `e.stopPropagation()`，重跑原始 `Probe C2` 实测 `bubbled = 0`。 | **CLOSED** |
| **`M0-W3B-E-03`** | **`P1`** | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L168-L287)、[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L65-L133)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L112-L128) | ① `submitTextCommand` 新增 `findRequiredConfirmSpec` 强制门禁，重跑原始 `Probe E` 输入 `kill` 返回 `{"ok":false,"requiresConfirm":true}`，NPC 未被直接斩杀且同步唤起 `TwoStepConfirmPrompt` `400ms` 变形锁；② `capturePreCombatFrame` 如实快照出招前僵直/伤势描述，`PureTextStatusHeader` 在 `presentedFrame !== null` 时严格只读快照，且 `presentedCombatMeta` 在终结回合四拍播放完毕前保持战斗头与 `combat-finishing-deck`（不提前跳回探索顶/底栏），单测逐拍（`0ms / 360ms / 720ms`）实证无剧透。 | **CLOSED** |
| **`M0-W3B-E-04`** | **`P1`** | [vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L1-L190)、[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css) | ① `prevalidatedContentBundlePlugin` 在客户端构建中直连 `createContentRegistry`，浏览器产物 **0 字节 `zod`/`schemas.ts`**；移除未使用的 `@tailwindcss/vite` 预置重置（全项目 41 个自定义语义 CSS 类在 `tokens.css` 74 个类定义中 **0 缺失**）并启用 `lightningcss` + Terser 5-pass；② 一手独立复测 `dist-pwa/`：**首屏同步加载 JS+CSS（`index-cfunwVjz.js` + `index-BYZu92Dx.css`）GNU `gzip -9` = `146,396 B`（`142.96 KiB < 145 KiB < 150 KB`；Node `zlib -9` = `147,516 B` / `144.06 KiB`）**；含懒加载覆盖页 `PureTextOverlaySheet-st1VFWIB.js`（`7,475 B`）的 `assets/*.{js,css}` 逐文件 GNU `gzip -9` 合计 `153,871 B`（`150.26 KiB`）；`dist-cap/` 严格 **`0` `sw.js`/`workbox-*.js`**，双产物 **`0` 宿主机路径泄漏**。 | **CLOSED** |
| **`M0-W3B-E-05`** | **`P1`** | [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L285-L337)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L148-L283)、[CharacterCreateView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L33-L120) | ① 武学六槽直接消费 `derivePlayerStats(state.player, registry).slots[slot]`（空手双挂清风剑法实测 `weapon` 槽 `有效 0`、`parry` 槽 `有效 2`）；② 战中 `[调招]` 已过滤 `is_basic` 与 `knowledge`、补齐 `'magic'` 精确映射并增设 `[配为招架]` 按钮；③ 创角倾向通过 `isSectCompatibleWithGender` 过滤单性别门派且 `· 留意：` 仅展示 `hard_innate_gate === true` 的真实硬门槛（万兽山庄与天师道均完整显示）。 | **CLOSED** |
| **`M0-W3B-E-06`** | **`P2`** | [AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx#L58-L90) | 打开覆盖页/抽屉时单哨兵压入 `history.pushState({ wuxiaOverlayLayer: true }, '')` 并监听 `popstate` 调用 `onCloseTopLayer()`（复用同一栈位零历史栈膨胀），单测触发 `PopStateEvent('popstate')` 实测关闭覆盖页不退应用。 | **CLOSED** |
| **`M0-W3B-E-07`** | **`P2`** | [CyclingTextControl.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CyclingTextControl.tsx#L59-L172) | 已补齐 `onPointerMove` 位移 `> 10px` 取消长按、`onContextMenu` 拦截原生菜单、以及卸载 `useEffect` 同步冲刷 `pendingCommitRef` 待提交防抖值，专测全绿。 | **CLOSED** |
| **`M0-W3B-E-08`** | **`P2`** | [vitest.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vitest.config.ts#L11-L15) | 已配置 `coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'], exclude: ['src/vite-env.d.ts', 'src/main.tsx'] }`，实跑覆盖率报告不再混入 `dist-pwa/` 与 `dist-cap/`（`src/**` 行覆盖率提升至 `69.37%`）。 | **CLOSED** |

---

### 2. Round 2 变更深度扫雷与非阻塞透明备忘（`P2 = 1`，不阻塞 M0 封板）

#### `M0-W3B-E-09` · **`P2`（M1 数据无损重建元数据对齐备忘）** — `vite.config.ts#prevalidatedContentBundlePlugin` 重建 `realms.realms[].tier_group` 使用十等分近似式（运行态零消费、零功能影响）

- **核查发现**：为严格核验 `#125` 要求的 `prevalidatedContentBundlePlugin` 无损性，独立在 `node:vm` 中执行该插件生成的虚拟模块并与原始 `packages/content-schema/dist/anping-demo.bundle.json` 做递归全字段 `deepDiff` 及 `validateContentBundle` 校验：
  1. `validateContentBundle(rebuilt)` 返回 **`{ ok: true, issueCount: 0 }`**；
  2. `contentHash`、`nodes`、`regions[].nodes`、`npcs`、`skills`、`items`、`dialogues`、`balance`、`naming`、`sectsMeta`、`injury_levels`、`damage_words`（5 类 × 8 档 = 40 条）及 50 档境界的 `{ index, title, min_score }` **100% 零差异（`0 diffs`）**；
  3. 唯一差异位于 [vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L97) 用 `tier_group: Math.floor(i / 10) + 1`（`1..5`）重建 `realms.yaml` 的 8 段 `tier_group`（`1..8`）。经全仓 `packages/**` 与 `apps/**` AST/文本检索核实，**运行态 0 处代码读取 `.tier_group` 字段**（前端 8 段墨色完全由 `TextSpanButton.tsx#realmIndexToTierGroup(realmIndex)` 按 `0..49 -> 1..8` 精确计算），故对 M0 运行态行为与视觉渲染 **0 影响**。
- **M1 顺手优化建议**：M1 可将 `vite.config.ts` L97 的 `tier_group` 表达式对齐为 `i<=5?1:i<=11?2:i<=19?3:i<=27?4:i<=35?5:i<=41?6:i<=46?7:8`（仅增约 40 字节），实现与原始 JSON 字节级 `0` 字段差异。

---

### 3. Wave 4（`20261227_m0_cr_gate`）M0 全仓量化完成门禁（`M0-G1` ~ `M0-G6`）一手终审总表

| 门禁编号 | 门禁指标 | 独立复跑命令与一手实测证据 | 终审判定 |
|---|---|---|---|
| **`M0-G1`** | 内容校验/编译、全仓 Typecheck 与生产构建 | `content:lint` `exit=0`（`packs=[anping_demo], nodes=3, npcs=2, skills=8, items=6, dialogues=2, hash=3c2f60cb8027…`，`anping-demo.bundle.json` `63,929 B`）；`-r typecheck` 4/4 子包 `tsc --noEmit` `exit=0`；`dist-pwa/`（8 文件）与 `dist-cap/`（5 文件，`0` `sw.js`）构建完好且 `0` 宿主机路径泄漏 | **PASS** |
| **`M0-G2`** | 内容 L1/L2a/`E-R2-03` 与洁净室合规 | `@wuxia/content-schema` 单测 `10/10` 全绿（覆盖悬空引用、重名、意象词缺失、`>14` 列或半角舆图、非法图形字段拦截）；`check:cleanroom` 扫描 `87` 个源码/内容文件 **`0 violations`**，`0` `refs/` 引用 | **PASS** |
| **`M0-G3`** | 引擎单测、覆盖率 `>=85%`、纯度与 `WXM1` | `@wuxia/engine` `7/7` 文件 **`38/38` 全绿**，v8 **Lines `87.56% >= 85%`**（`Funcs 99.31%`）；`-r lint` 4/4 子包 `0 errors`（引擎 `0` DOM/React/Node、`0` 业务内容 ID 硬编码）；`WXM1` 实测 `986–1,046 <= 3,000` 字且抗 `256 KB` 流式解压炸弹 | **PASS** |
| **`M0-G4`** | CLI 终端试玩与 8 步固定 Seed 剧本回归 | `@wuxia/cli-runner` `2/2` 文件 **`5/5` 全绿**（固定 Seed 8 步闭环哈希确定性复现）；`play:cli --non-interactive --seed 20261227 --commands look,map,quit` `exit=0`；CLI ↔ Web `WXM1` 双向无损互导实测通过 | **PASS** |
| **`M0-G5`** | Web 单测、`360×780` 无头真机视口、零图形与体积 | `@wuxia/mobile-web` `4/4` 文件 **`17/17` 全绿**（`src/**` Lines `69.37%`）；`test:viewport`（WSL `chrome-headless-shell` `360×780@2x` `17px` & `21px`）输出 `VIEWPORT_SMOKE_OK`（`scrollWidth=360`, `minBtnHeight=44`, 14 列全角舆图 `210px<=328px`, 战后确认 `21px` 单行 `cancelTop===acceptTop===10913`, `graphicCount=0`, `consoleErrors=0`, `pageExceptions=0`）；`check:zero-graphics` 扫描 5 清单 + 59 文件 **`0 violations`**；`dist-pwa` 首屏同步 JS+CSS gzip **`142.96 KiB < 150 KB`** | **PASS** |
| **`M0-G6`** | 双模型多轮独立 CR、UTF-8 LF 与 `/ws` 卫生 | Wave 1 / Wave 2 / Wave 3A / Wave 3B 全部 `P0`/`P1` 项 100% 验证核销（`P0=0, P1=0`）；全项目 `128/128` 源码/配置/内容/文档文件 **`BOM=False \| CR=0`**，`WebAnyOrTsIgnore=0`；`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`，`ws.py board --check` 输出 `BOARD.md is in sync.` | **PASS** |

- **工程终审放行裁决**：`20261227_m0_pwa_shell` 与 `20261227_m0_cr_gate`（M0 全链路工程、安全、纯文字人因与离线构建门禁）**准予 `SIGN-OFF: PASS` 封板归档（`seal`）**。

---

## `20261228_m0_ui_simplify` 奥卡姆剃刀极简重构 CR — Round 1 独立审查

- **审查目标任务**：`20261228_m0_ui_simplify`（`rev: 5`, `status: pending_review`, 作者：`ux-simplifier`）
- **本轮结论**：**`SIGN-OFF: CHANGES_REQUESTED`（`P0 = 0`, `P1 = 1`, `P2 = 2`）**
  - **视觉与工程总体评价**：逐张肉眼对比全部 11 张真实 `360×780@2x` 无头渲染截图（`before-1..5` vs `after-1..6`），本次奥卡姆剃刀重构视觉蜕变显著——彻底消除了满屏 `【】[]［］──` 括号轰炸、双行拥挤仪表盘顶栏、卷轴与底栏重复列去向/人物、创角首屏溢出（现 `踏入江湖` 主按钮 `bottom=490px <= 780px` 一屏直达，且修正了原性别码 `0=男/1=女` 错位）及未解锁零值信息噪音（`内0/0`、`加力0`、5 行空槽、空信物/暂存）；三套主题（`paper`/`night`/`terminal`）全前景 Token 在 `--bg-page`/`--bg-panel`/`--bg-chip` 上精确复算 **100% 满足 WCAG 2.1 AA（最低 `4.74:1 >= 4.5:1`，`below_4.5 = []`）**；全量 18/18 单测、`360×780`（`17px`/`21px`）视口冒烟、`TOTAL_DIFFS = 0`、`dist-pwa/assets` GNU `gzip -9 = 147.79 KiB < 150 KiB`、`dist-cap` `0 sw.js` 均零回退通过。
  - **唯一阻断项（`P1 = 1`）**：精简过程中将全 UI 唯一的 `{ type: 'LOOK' }`（`环顾`）触发器一并删除，导致在默认 `briefMode: 'first_full_revisit_brief'` 下**一旦玩家离开并复访任意已探索场景，当前块仅输出不含 `inspect_link` 的简景而旧块已被禁点，全场景行内景物（如唯一可重复补水源 `老水井`、客栈 `斑驳木箱`/`旧酒旗`）在触屏端永久断路不可交互**（且无 `brief_desc` 节点复访会渲染空白块），另附 2 项 CSS 层叠优先级与渐进式门控微瑕（`P2 = 2`）。

### 1. 一手视觉、数学与运行态核验矩阵

| 核验维度 | 实测方法 / 对抗探针 | 一手实测结果 | 判定 |
|---|---|---|---|
| **Before vs After 11 张 `360×780` 真实截图肉眼对比** | `read_file` 逐图审阅 `before-1..5.png` 与 `after-1..6.png` | ① `after-1-create`：去说明墙一屏直达（按钮底边 `490px`），`粘贴密令恢复` 与 `命数` 链接色清晰；② `after-2-explore`：`46px` 单行顶栏（左地名、右 `气血 100/100`，隐去 `内0/0`），卷轴如纸本书页，`老水井` 单实线下划线，下方统一情境双行胶囊 + 4 项纯字导航；③ `after-3-character`：性别已正为 `男 · 14岁`，`五十阶名录` 折叠且链接色清晰，末行无孤字；④ `after-4-skills` / `after-5-combat` / `after-6-more`：未解锁项全部静默收折，第 2 拍顶栏与底栏气血保持 `260/260` 零剧透 | **PASS** |
| **三套主题 WCAG 2.1 相对亮度对比度全矩阵复算** | Node 脚本对 `paper`/`night`/`terminal` 10 个前景色 × 3 个背景色（`page`/`panel`/`chip`）+ `danger` 逐对计算 | `paper`: `danger=7.95:1`, `dim@chip=4.95:1`；`night`: `danger=5.65:1`, `dim@chip=5.04:1`；`terminal`: `danger=10.63:1`, `dim@chip=4.74:1`；**全矩阵 `below_4.5 = []`（0 处低于 AA 4.5:1）** | **PASS** |
| **Scope 边界、编码、类型与测试覆盖率** | PowerShell 字节扫描、`typecheck`、`-r lint`、`vitest --coverage` | 仅修改 `apps/mobile-web/**` 授权文件（30/30 文件 `BOM=False \| CR=0`，`WebAnyOrTsIgnore=0`）；未触碰 `packages/**`/`package.json`/已封存任务；`18/18` 单测全绿（`src/**` Lines `71.88%`） | **PASS** |
| **Bundle 100% 无损重建、`gzip < 150 KiB` 与 `dist-cap` 零 SW** | `node:vm` 递归 `deepDiff` + `zlib -9` / GNU `gzip -9` 字节审计 | `validateOk=true, TOTAL_DIFFS=0`（此前 `M0-W3B-E-09` `tier_group` 亦已 100% 对齐归零）；全应用合为单 JS+单 CSS（首屏即全量）：GNU `gzip -9 = 151,341 B`（**`147.79 KiB < 150 KiB`**），`zlib -9 = 152,414 B`（**`148.84 KiB < 150 KiB`**）；`dist-cap` `0 sw.js`、`0` 路径泄漏 | **PASS** |
| **`360×780@2x`（`17px` & `21px`）无头 Chromium 真实视口冒烟** | `--filter @wuxia/mobile-web test:viewport` | `VIEWPORT_SMOKE_OK`：`scrollWidth=360`，顶栏恒 `46px`，`minBtnHeight=44px`，14 列全角舆图 `210px<=328px`，模式 B 对话 `stageHeight=734px`（94.1% 屏占比），`21px` 战后确认单行视口内 `cancelTop=acceptTop=629 ∈ [56, 780]`、`isReviewing=false`、`graphicCount=0`、`consoleErrors=0` | **PASS** |
| **既有防线与复访场景交互闭环探针** | 实机探针检验创角性别码、Voronoi 屏蔽、双重 `400ms` 锁、四拍防剧透及 `西街 -> 客栈 -> 返回西街` 复访探针 | 创角默认 `genderCode=0 -> 男` 及既有安全防线全部保持；但**复访探针实证 `afterRevisitVoronoi=[]` 且全屏 `0` 个 `环顾`/`LOOK` 触发器，行内景物交互永久断路（`M0-UX-E-01` `P1`）** | **FAIL (`P1`)** |

---

### 2. 问题清单与可量化验收标准

#### `M0-UX-E-01` · **`P1`（核心交互断路 + 空 `brief_desc` 空白块）** — 移除 `{ type: 'LOOK' }`（`环顾`）后，默认 `briefMode` 复访任何已探索场景均无法再次交互【老水井】/【斑驳木箱】等行内景物，且无 `brief_desc` 节点复访会渲染空白块

- **责任作者**：`ux-simplifier`
- **具体依据**：
  1. 全量检索 `apps/mobile-web/src/**` 确认 `{ type: 'LOOK' }` 派发点为 **`0` 处**。
  2. 在默认 `state.config.briefMode === 'first_full_revisit_brief'` 下，引擎 [formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts#L140-L150) 对复访房间仅输出 `brief_desc` 纯文本（不含 `parseInlineInspectableSpans` 生成的 `老水井`/`旧酒旗`/`斑驳木箱`/`界石残碑` 链接）；同时 [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L214-L216) 对历史旧 `room_header` 强制设置 `allowSpanLinks = false`（防止跨房误触）。
  3. 实机探针 `probe-ux-simplify.mts` 模拟真实游玩路径 `安平镇西街 -> 悦来客栈 -> ← 退回安平镇西街` 实测输出：
     `initialVoronoi=["老水井"] | afterRevisitVoronoi=[] | buttonsOnScreen=["安平镇西街","气血 100/100","周教头","← 悦来客栈","北郊林道","江湖","武学","行囊","更多"]`——玩家口渴返回西街想喝水或回客栈补查木箱时，**触屏界面没有任何途径触发景物调查或重展详景**。
  4. 此外，在 [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L53-L99) `declutterRoomHeaderSpans` 中，若某节点未配置可选字段 `brief_desc`，复访块的 `【地名】` 与 `· 见：...` 被双双裁掉后 `bodySpans` 为空数组 `[]`，且当前房间 `!isStaleRoomHeader` 不渲染 `roomTitle`，会在卷轴底部留下一个 `0` 字符空白 `<div class="text-block is-room-header">`。
- **修改验收标准（严守奥卡姆剃刀，首访界面与底栏 0 增员）**：
  1. 在 [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L48-L118) `declutterRoomHeaderSpans` 中识别复访简景 `room_header`（即 `rawSpans` 含 `· 见：` 段）：
     - 若 `sliced.length === 0 && roomTitle`，回退填入 `{ kind: 'plain', text: roomTitle }` 杜绝空白块；
     - 当该复访简景块为当前最新房间块（`isLatestRoomHeader === true`）时，在简景句末追加一枚轻量纯文字链接 `{ kind: 'plain', text: ' ' }` + `{ kind: 'inspect_link', text: '环顾', command: { type: 'LOOK', expand: 'all' } }`（自动复用现有清雅单实线下划线与容器 `22px` Voronoi 触控委托，首访详景画面与底部情境栏 **0 额外按钮**！）；
  2. 在 `apps/mobile-web/tests/` 新增回归单测：验证 `安平镇西街 -> 悦来客栈 -> GO_BACK 复访安平镇西街` 后点击句末 `环顾` 重展完整详景并成功点击 `老水井` 饮水。

---

#### `M0-UX-E-02` · **`P2`（CSS 单类层叠顺序覆盖高危警示色）** — `tokens.css` 中 `.overlay-inline-btn` 声明在 `.span-damage` 之后，致行囊 `舍弃` 与存档 `覆写` 按钮丢失朱砂红警示色

- **责任作者**：`ux-simplifier`
- **具体依据**：在 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L861)（物品 `舍弃`）与 [L1082](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L1082)（手动档 `覆写`）均使用了 `className="overlay-inline-btn span-damage"`；但在 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L266) 中 `.span-damage { color: var(--ink-damage); }` 位于第 266 行，而同为 `(0,1,0)` 特异度的 `.overlay-inline-btn { ... color: var(--ink-link); }` 位于第 337 行，导致 `舍弃` 与 `覆写` 被覆盖成普通蓝色链接色。
- **修改验收标准**：在 `tokens.css` `.overlay-inline-btn` 之后补充 `.overlay-inline-btn.span-damage, .chrome-action-btn.span-damage { color: var(--ink-damage); }`，使破坏性操作与常规 `穿戴`/`读档` 保持清晰色彩区分。

---

#### `M0-UX-E-03` · **`P2`（渐进式门控口径统一）** — `PureTextOverlaySheet` `武学` 页在未习得任何内功心法但受内伤时提前露出不可用的 `盘膝打坐` / `闭关修行`

- **责任作者**：`ux-simplifier`
- **具体依据**：[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L496-L499) 已精确按 `hasForceSkill`（`maxfp > 0` 或已习任一 `force` 武学）门控 `吐纳打坐`，但 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L553-L557) 在 `allSkills.length === 0 && state.player.maxhp < derived.fullHp`（零武学受内伤）时因 `showCultivationSection = true` 无条件渲染出 `盘膝打坐` 与 `闭关修行`（L730–771）。
- **修改验收标准**：在 `PureTextOverlaySheet.tsx` `武学` 页同步复用 `hasForceSkill` 门控 `盘膝打坐` 与 `闭关修行`（零内功受内伤时仅提示服药或习得内功后再运功疗伤），与探索底栏渐进式口径保持 100% 一致。

---

## `20261228_m0_ui_simplify` 奥卡姆剃刀极简重构 CR — Round 2 独立复核与终审签收

- **审查目标任务**：`20261228_m0_ui_simplify`（`rev: 7`, `status: pending_review`, 作者：`ux-simplifier`）
- **终审结论**：**`SIGN-OFF: PASS`（遗留 `P0 = 0`, `P1 = 0`, `P2 = 0` · Round 1 全部 `3/3` 项及交叉协同项全数 `CLOSED`，零新增回归缺陷）**

### 1. Round 1 问题闭环逐项实测核销（原始失败场景独立重放 + 新增单测双验证）

| 问题编号 | 原级别 | 核验源码定位 | 独立复核实机探针与单测证据 | 状态 |
|---|---|---|---|---|
| **`M0-UX-E-01`** | **`P1`** | [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L49-L137)、[storage-and-shell.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L202-L287)、[viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L494-L510) | ① `declutterRoomHeaderSpans` 对无 `brief_desc` 复访节点已补齐 `行至${roomTitle}。` 保底（杜绝 `0` 字空块），且仅在当前最新有效复访简景块句末附加清雅单实线 `inspect_link` `环顾`（派发 `{ type: 'LOOK', expand: 'all' }`，首访画面与底栏 `0` 新增按钮）；② 独立重跑原始失败探针 `probe-ux-simplify.mts` 实测：`revisitVoronoi=["环顾"]` -> 点击 `环顾` 后 `voronoiTargets=["老水井"]` -> 点击 `老水井` 饮水 `waterBefore=98 -> waterAfter=360` 完整闭环；`360×780` 无头真机冒烟同步验证通过。 | **CLOSED** |
| **`M0-UX-E-02`** | **`P2`** | [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L336-L337) | 已在 `.overlay-inline-btn` 后声明 `.overlay-inline-btn.span-damage, .chrome-action-btn.span-damage { color: var(--ink-damage); }`（特异度 `(0,2,0)`），行囊 `舍弃` 与存档 `覆写` 准确呈现朱砂红警示色。 | **CLOSED** |
| **`M0-UX-E-03`** | **`P2`** | [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L473-L501) | `武学` 页静修/闭关已与探索底栏统一按 `hasForceSkill` 门控（零内功受内伤时不再提前露出不可用的 `盘膝打坐`/`闭关修行`，改为温和文字指引“身负内伤，可先服伤药或习得内功心法后运功疗伤”），新增单测已覆盖断言；同时目视复核刷新后 `after-3-character.png` 确认 `境界 不堪一击 · 下一阶 毫不足虑` 与右侧 `五十阶名录` 单行齐整。 | **CLOSED** |

### 2. 全套工程与真机视口门禁终审复跑（全部 `exit=0`）

- **类型、Lint 与单测**：`--filter @wuxia/mobile-web typecheck`（`0` error）、`-r lint`（4/4 子包 `0` error）、`--filter @wuxia/mobile-web vitest`（**`4/4` 文件、`19/19` 用例全绿**，`src/**` v8 行覆盖率提升至 **`72.51%`**）。
- **生产构建体积、无损 Bundle 与零 SW 隔离**：`node:vm` 递归比对 `prevalidatedContentBundlePlugin` 产物 `validateOk=true, TOTAL_DIFFS=0`；`dist-pwa/assets/*.{js,css}` 全量单包 GNU `gzip -9 = 151,686 B`（**`148.13 KiB < 150 KiB`**）、`zlib -9 = 152,715 B`（**`149.14 KiB < 150 KiB`**）；`dist-cap/` 严格 **`0 sw.js`**，双产物 **`0` 宿主机路径泄漏**。
- **`360×780@2x`（`17px` + `21px`）无头 Chromium 视口冒烟**：`VIEWPORT_SMOKE_OK`（`scrollWidth=360`、创角 `startBtnBottom=490<=780`、顶栏恒 `46px`、`minBtnHeight=44px`、14 列全角舆图 `gridWidth=210<=328`、模式 B 对话 `stageHeight=734`、`21px` 战后确认单行视口内 `cancelTop=acceptTop=629 ∈ [56, 780]`、`graphicCount=0`、`consoleErrors=0`、`pageExceptions=0`）。
- **红线、编码与 `/ws` 卫生**：`check:cleanroom`（`0/87`）、`check:zero-graphics`（`0/(5+59)`）；`apps/mobile-web` 30/30 文件 `BOM=False | CR=0`、`WebAnyOrTsIgnore=0`；`ws.py doctor` `0 errors, 0 warnings`、`BOARD.md is in sync.`。准予不可变 `seal` 封板交付。
