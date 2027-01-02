# v1.1.6 Wave 2 独立工程与架构代码审查报告（R1 -> R2 终签）

- **审查对象**：`v1.1.6` Wave 2 前端交付（#1238 / R2 #1251）与 `#1233` 授权跨作用域包体瘦身（`world_copy.x[0..137]` / `navigation.ts`）
- **审查角色**：`v116-cr-eng`（独立工程与架构审查官，严格只读全仓源码/YAML/测试，仅落盘本报告）
- **最终审查结论（R2）**：**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**（R1 检出的 `W2-ENG-P1-01`、`W2-ENG-P2-01` 及 UX 侧 `W2-UX-P1-01` 已在 R2 #1251 全部验证闭环）
- **分支与基线**：`feat/v1.1.6-bounty-map-guide-combat-tags`（R2 全部独立 WSL 门禁均退出码 `0`，`code_gzip9 = 183,564 B <= 183,800 B <= 184,120 B < 184,320 B`，`63/63` 文件 `391/391` 用例全绿，`Gate-M6 786/0/0 + Gate-M5F 92/0/0`，`VIEWPORT_SMOKE_OK`）

---

## 1. 结论摘要与缺陷清单

Wave 2 前端三支柱实现、6 份必迁测试、新单测 `v116-guidance-and-combat-tags-ui.test.tsx`、包体瘦身与全部 9 项 WSL 门禁整体工程质量扎实（`code_gzip9 = 183,123 B`，`63/63` 文件 `390/390` 用例全绿，`Gate-M6 786/0/0 + Gate-M5F 92/0/0`，`VIEWPORT_SMOKE_OK`，禁改基线严格 `0` diff）。但针对 `#1233` 授权跨包瘦身新增的 `wcExt` 开展一手实测复现时，发现了 1 项直接破坏 `anping-demo` / 默认 `cli-runner` 兜底路径的 **`P1`** 工程缺陷（以及 1 项低优先级 `/ws` 元数据 `P2` 备忘）：

| 编号 | 级别 | 位置 | 问题描述 |
|---|---|---|---|
| `W2-ENG-P1-01` | **P1（阻断）** | `packages/engine/src/state-utils.ts:17-25`、`packages/engine/src/conditions.ts:150` 及引擎 9 模块共 74 处 `wcExt(..., '')` 调用点 | `wcExt` 将空兜底 `''` 统一降级为字面 `'!'`。因 `anping-demo.bundle.json` 字节冻结不含 `world_copy`，且 **`apps/cli-runner` 默认 `--bundle demo` 直接在运行时加载 `anping-demo`**，导致真实 CLI 试玩及无 `world_copy` 夹具在多条核心路径输出裸 `!`、语法残缺的 `!；过招未深，未获历练）。` 与 `需!`，同时 `conditions.ts:150` 对 `'!'` 执行 `unpackMap` 注入脏键 `{ '': '!' }`，违背 `#1233` 明确护栏「保留 `anping-demo`/mock 兜底」。 |
| `W2-ENG-P2-01` | P2（建议） | `workspace/tasks/20270102_v116_wave2_web_guidance_combat_tags_ui.json`（及 `workspace/BOARD.md`） | `Handoff` 已如实登记 `#1233` 跨包瘦身，但表头 `Scope` 仍仅列 `apps/mobile-web`，建议在 R2 更新说明或保持明确跨包注记以便审计追溯。 |

---

## 2. 阻断缺陷详析与精确修复方案

### `W2-ENG-P1-01`：`wcExt` 74 处空兜底降级为 `'!'` 导致 `anping-demo` / 默认 CLI 试玩器输出残缺与 `conditions.ts` 脏键

#### 2.1 一手代码证据
1. **`packages/engine/src/state-utils.ts:17-25`**：
   ```ts
   export function wcExt(
     reg: ContentRegistry | undefined,
     idx: number,
     fb = '!',
     ...args: (string | number)[]
   ): string {
     const tpl = reg?.bundle.world_copy?.x?.[idx] ?? (fb || '!');
     return args.length ? tpl.replace(/\{(\d+)\}/g, (_, k) => String(args[+k] ?? '')) : tpl;
   }
   ```
2. **全仓扫描统计**：共 139 处 `wcExt` 调用覆盖 `world_copy.x[0..137]` 全部 138 项，其中 **74 处显式传入 `fb = ''`**（分布在 `batch.ts` 1 处、`bounty.ts` 5 处、`clock.ts` 1 处、`combat.ts` 21 处、`conditions.ts` 2 处、`cultivation.ts` 20 处、`effects.ts` 3 处、`engine.ts` 8 处、`forge.ts` 3 处、`queries.ts` 10 处）。
3. **`apps/cli-runner` 真实运行时依赖 `anping-demo`**：
   - `apps/cli-runner/src/cli.ts:29`：`let bundle: CliBundleChoice = 'demo';`（`pnpm play:cli` 默认即走 `--bundle demo`）。
   - `apps/cli-runner/src/session.ts:9,62-65`：`loadCliBundleRegistry('demo')` 直接调用 `loadAnpingDemoRegistry()` 加载冻结的 `anping-demo.bundle.json`（含 3 节点、周教头 8 门可学武功、可击杀/可切磋的疤面恶徒、`skill_qingfeng_sword` 绝招、悦来客栈，无 `world_copy`）。
4. **实机一手复现（只读执行 `pnpm --filter @wuxia/cli-runner exec tsx src/cli.ts --non-interactive --bundle demo --seed 20261227 --commands "rest,learn basic_sword 1,north,spar 疤面恶徒,south,flee"`）**：
   - `> rest`（`engine.ts:611`, `x[102]`）直接输出：**`!`**
   - `> south`（战中移动，`engine.ts:325`, `x[94]`）直接输出：**`!`**
   - `> flee`（切磋收手，`combat.ts:2667`, `x[74]`）直接拼接输出：**`!；过招未深，未获历练）。`**（右半括号孤立残缺）
   - 同源受损路径还包括：`combat.ts:1160`（击败 `疤面恶徒` 后生死决断首句输出 `!` + `［饶他一命］ ［痛下杀手］`）、`cultivation.ts:514-515`（向周教头学武升级/进境提示输出 `!`）、`combat.ts:2483-2517`（全部 9 条绝招拒绝提示输出 `!`）、`queries.ts:1369`（`healDisabledReason` 拼接输出 `需!`）。
5. **`packages/engine/src/conditions.ts:150` 隐性脏键缺陷**：
   - `pair = [unpackMap(wcExt(reg, 127, '')), unpackMap(wcExt(reg, 128, ''))]`。
   - 在无 `world_copy` 时 `wcExt` 返回 `'!'`，而 `unpackPairs('!')` 因 `indexOf(':') === -1` 执行 `pair.slice(0, -1)` 与 `pair.slice(0)`，生成 `['', '!']`，导致 `unpackMap` 写入脏条目 `{ '': '!' }` 而非空映射 `{}`。

#### 2.2 精确修复方案与包体预算评估
- **当前预算余量充足**：实测 `code_gzip9 = 183,123 B`，距离 `#1233` 目标 `183,800 B` 尚余 **`+677 B`**（距软线 `184,120 B` 余 `+997 B`，距硬线 `184,320 B` 余 `+1,197 B`）。
- **最小改动（预估净增 `~220..360 B` gzip9，联同 `W2-UX-P1-01` 的 `~+5 B` 后仍稳守 `<= 183,550 B <= 183,800 B`）**：
  1. `packages/engine/src/conditions.ts:150`：改为直接读取 `reg.bundle.world_copy?.x?.[127]` / `[128]`，缺失时返回空对象 `{}`（避免经过 `'!'` 污染 `unpackMap`），并在 `state-utils.ts` `unpackMap` 对空串早返 `{}`。
  2. 为其余 72 处用户可见 `wcExt(..., '')` 调用点补齐精炼、语法完整的中文短兜底（高频复用 gzip 词典已有词汇，如 `'此处不可休息。'`、`'战斗中无法移动。'`、`'你向【{0}】收手止招（'`、`'【{0}】已败，请决断生死：'`、`'向【{0}】学【{1}】升至{3}级！'`、`'向【{0}】学【{1}】{3}。'`、`'内功{0}级·上限{1}'` 等），同时同步把 `combat.ts:1604` (`x[61]`) 与 `bounty.ts:352` (`x[9]`) 的极简兜底完善为自然短句，杜绝 `anping-demo` / mock 输出任何孤立 `'!'`、残缺括号或 `'需!'`。
  3. 在 `packages/engine/tests/v116-bounty-escort-nav-tags.test.ts` 新增 1 组只读回归断言：在 `anping-demo` 上校验 `rest`、战中 `MOVE`、切磋 `FLEE`、`LEARN_SKILL`、`buildPostCombatChoiceBlock`、`selectRestMenuPreview` 与 `explainConditions` 均无 `'!'` / `'!）'` / `'需!'` 泄漏且 `conditions` 无空键污染。
  4. 同步配合 `v116-cr-ux`（#1242）`W2-UX-P1-01` 补齐 `tokens.css:304` `.rw { align-items: center; gap: 4px 8px; }` 后重编并复跑全量门禁，确认 `code_gzip9 <= 183,800 B`。

---

## 3. 逐项源码与架构审计明细

### 3.1 禁改红线与冻结基线（PASS）
核查 `git status` 与 `git diff` 覆盖的全部 57 处已修改及 4 处新增代码/任务文件：
- **严格 `0` diff 验证通过**：`apps/mobile-web/vite.config.ts`、`pnpm-lock.yaml`、全部 `package.json`、`apps/cli-runner/**`、`content/core/**`、`content/packs/anping_demo/**`、`packages/content-schema/dist/anping-demo.bundle.json`。
- **`anping-demo.bundle.json` SHA-256**：实测 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（完全未变，`world_copy` / `bounty_pool` / `rumor_guides` 均未注入）。
- **`SaveEnvelope v1` / `WXM1` 兼容**：仅 `ActiveBountyState` 增加可选字段 `archId?: string` 与 `streakRank?: number`，且 `packages/engine/src/save.ts:268-269` 以 `isOpt` 严格兼容旧档；前端 `lastPt`、`pinnedGuide`、`activeGuideId` 全属纯内存 Zustand 状态，零持久化结构变更。

### 3.2 `#1233` 授权跨作用域瘦身核查（除 `W2-ENG-P1-01` 外均 PASS）
- **Schema 规范（`packages/content-schema/src/{types,schemas}.ts`）**：
  - `WorldCopyBundleSchema` 第 458 行定义为 `x: z.array(CleanCopyTextSchema).min(1).optional()`：零 `.default(...)`、受 `CleanCopyTextSchema`（禁空白/禁 Emoji）校验、编译产物 `zod_leaks = 0`。
- **`world_copy.x[0..137]` 逐字保真度机检**：
  - 全 138 项被 `139` 处调用点 **100% 覆盖**（`unused = 0`、`oob = 0`、`m[0..25]` 亦 `26/26` 覆盖）。
  - 占位符 `{0}..{k}` 与实参个数逐点校验 `0` 错配，无乱码/代理对字符。
  - 逐字对照原引擎源码：138/138 与 `wuxia-world` 原字面 100% 一致（其中 22 处仅因原源码合并局部常量 `pauseTail` / `tail` / `prefix` / `drugOrInn` / `autoFix` / `swapOrAuto` 展开，及 `x[6/9/11]` 对应 v1.1.6 悬赏 5 环文案更新）。
- **`packages/engine/src/navigation.ts` 精简**：
  - 使用 `mk` / `add` 局部助手与 `rows` 表格收紧结构，保留 0-FP/无锁 BFS 语义、钥匙门控、`arrived`/`walk`/`fly`/`unreachable` 四态与 `anping-demo` 3 节点小图安全兜底，无行为回退。
- **存在缺陷**：74 处 `wcExt(..., '')` 兜底降级为 `'!'` 及 `conditions.ts:150` 脏键（详见第 2 节 `W2-ENG-P1-01`）。

### 3.3 Wave 2 前端三支柱与 CSS 逐行审计（PASS）
- **支柱三 · 双层战斗状态签与纯内存 `lastPt`**：
  - `PureTextStatusHeader.tsx:89-115` `collectCombatStatusItems(ac, enemyName, labels?)` 作为单一真源，统一服务于顶栏 `parseStatusTokens`（`L124`）、`gameStore.ts` 慢速首帧 `pFrame`（`L1284`）及 `ContextQuickTextRow.tsx` `combat_help` 抽屉（`L231`）；完整支持 `自滞`、`寒毒`、`回稳` 及 3 枚（含宽签 `定身`/`自滞`）或 4 枚上限溢出 `+N` 压缩，态势签主动让位且仅在 `tokens.length < maxCap && hp > 0` 时渲染 `.vs-pt`。
  - `gameStore.ts:177-187` `mergePt(prev, snap)` 实现严格幂等的三态归并（`h <= 0 || c === -1 -> 0`、`c > 0 -> c`、否则保旧值），在慢速 3 拍 `stepBeat`、快进 `flushPlaybackQueueSynchronously`（`L916-921` 逐帧顺序 `applyPlaybackItem` 后再 `finishBeatPlayback`）、`enterPlayingWithState`、`returnToCreateScreen`、脱战及新开战全部路径零错拍、零串帧、零残留。
  - 回放页（`PureTextOverlaySheet.tsx:176-192`）仅调用 `renderTextBlock`，零 `.vs-pt` 渲染；`openRep` 先执行 `haltCombatAnim()` 防动画残留。
  - `tokens.css:120-136` 零新增颜色变量；`.vs-sts > .vs-pt` 为 `border-style: dashed; background: var(--bgp); font-weight: 400;`。
- **支柱二 · 统一纯文字 BFS 地图指引**：
  - `ContextQuickTextRow.tsx:397` 精确执行重伤退让：`guidance.active && (guidance.active.kind === 'pin' || p.hp * 100 >= derived.fullHp * 40)`；退让时回落 `nextStepHint` 且完整保留 `data-testid="next-step-hint"`。
  - `.gd-bar`（`L913-929`）同节点名去重、步数 `.nowrap.gd-st` 不换行、右侧严格 `<= 2` 键互斥（`pin`: `[速行]+[×]`；非 `pin`: `[速行]+[换]`）。
  - 罗盘出口（`L448-453` + `tokens.css:111,140,263-266`）以 `.cp-n` 弹性截断保护 `.cp-d` 与 `.cp-g`，命中指引出口时隐藏 `(回)` 避免双标挤占。
  - `gameStore.ts:1112-1135`：`ACCEPT_BOUNTY` 清理 `pinnedGuide` / `activeGuideId` 并收起抽屉；`CLAIM_BOUNTY` / `ABANDON_BOUNTY`、离开钉选房或与目标 NPC 对话/开战自动清钉；`PureTextOverlaySheet.tsx` 地图常用地标置顶于轻功速行之上、推荐锚点高亮、卷宗与武学页引路接入闭环。
- **支柱一 · 悬赏/典当/剑炉前端闭环**：
  - `queries.ts:639` 动态悬赏豁免 `duelConfirmSpec`（`!npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX)`），无切磋误导弹窗。
  - `ContextQuickTextRow.tsx:783-789` 沈少游（`mode: both`）在存在可典当物品时将 `典当换银（7折）` 置顶于货架之上；`L644,683` 剑炉缺银时渲染 `forge-gold-guide-row` 两步引路（注：`.rw` 缺 `align-items: center` 属 `v116-cr-ux` 已记 `W2-UX-P1-01`，从源码证实加 `align-items: center` 安全无副作用）。
- **测试迁移完整性**：
  - 全部 6 份必迁测试（`cr-round1-regressions`、`v105-flat-specials-and-combat-help`、`v108-prominent-wuxia-guide`、`v110-ui-stability-and-continuous-spar`、`v111-skill-tier-ui-and-combat-deck`、`viewport-smoke.mjs`）与新增 `v116-guidance-and-combat-tags-ui.test.tsx` 逐行核验，零弱化原断言。

---

## 4. 独立 WSL 全量门禁复跑实证

以下全部门禁均由审查官本人在 WSL（`Ubuntu-24.04`）独立重跑验证（`OVERALL_FAIL=0`）：

| 门禁命令 | 退出码 | 实测关键指标 |
|---|---|---|
| `pnpm content:lint` | `0` | `anping-demo`（3/2/8/6/2，`9a356704a90a…`）、`wuxia-world`（44/63/49/84/59，`65b4674568e9…`）全过 |
| `pnpm -r typecheck` | `0` | 4/4 workspace 包全部 `Done` |
| `pnpm lint` | `0` | `eslint .` 0 errors / 0 warnings |
| `pnpm -r test` | `0` | **63/63 文件、390/390 用例全绿**（`content-schema` 6/33、`engine` 29/221、`cli-runner` 4/9、`mobile-web` 24/127） |
| `pnpm content:balance-check` | `0` | `Gate-M6 Aggregate` **`786/0/0`** 零漂移 + `Gate-M5F` **`92/0/0`** 全绿 |
| `pnpm check:cleanroom` | `0` | 174 files, 0 violations |
| `pnpm check:zero-graphics` | `0` | 5 manifests + 97 files, 0 violations |
| `pnpm check:pwa-artifacts -- --all` | `0` | `code_gzip9 = 183,123 B`（`index-COtI-cS1.js = 178,625 B` + `index-CrCbTeRa.css = 4,498 B`，`<= 184,120 B < 184,320 B`）；`world_gzip9 = 123,985 B`（`<= 262,144 B`）；`sw_sri = 6/6`；`zod_leaks = 0`；`dist-cap` 5 files / 0 SW |
| `pnpm --filter @wuxia/mobile-web run test:viewport` | `0` | `VIEWPORT_SMOKE_OK`（`360x780@2x`，`barCount=0`，`headerHeight=116 <= 210`，`scrollWidth=360`，`anchorCount=10`，`landmarksAboveFly=true`，`hasRingText=true`，`consoleErrors=0`，`pageExceptions=0`） |
| 编码卫生与 `/ws doctor` | `0` | 全部 60 处变动/新增仓内文件 `0 BOM / 0 CR / 0 Emoji`；`/ws doctor`: `0 errors, 0 warnings` |

---

## 5. R1 放行条件（历史记录）

完成 `W2-ENG-P1-01`（补齐 `conditions.ts:150` 空串安全解析与 72 处 `wcExt` 精炼中文兜底 + 补 1 组 `anping-demo` 防 `'!'` 回归断言，同步配合 `W2-UX-P1-01` `.rw` 对齐修复），重编产物并复跑全量门禁确认 `code_gzip9 <= 183,800 B <= 184,120 B < 184,320 B` 且 `anping-demo` 零 `'!'` 泄漏后，进入 R2 复审签字放行。

---

## 6. R2 独立复审验真（针对 #1251 交付）

### 6.1 R1 缺陷闭环逐项核验
1. **`W2-ENG-P1-01`（已闭环 PASS）**：
   - `packages/engine/src/state-utils.ts:17-25,52-54`：`wcExt` 签名收紧为必传 `fb: string`，彻底移除 `fb || '!'` 硬编码退化；`unpackMap` 补齐 `raw ? Object.fromEntries(unpackPairs(raw)) : {}` 空串早返。
   - `packages/engine/src/conditions.ts:147-156`：`getStatMaps` 显式判空 `s0 ? unpackMap(s0) : {}` / `s1 ? unpackMap(s1) : {}`，零脏键 `{ '': '!' }` 注入。
   - 机检全仓 `139` 处 `wcExt` 调用：覆盖全部 `138/138` 条 `world_copy.x`（`unused = 0`、`oob = 0`、`world_copy.x` 零修改），除 `conditions.ts:150-151` 映射表读取外，其余 `137/137` 处用户可见路径均具备可读、语法完整的中文短兜底（`0` 处空兜底/`'!'` 兜底、`0` 处孤立残缺括号）。
   - 独立复现原始失败命令 `pnpm --filter @wuxia/cli-runner exec tsx src/cli.ts --non-interactive --bundle demo --seed 20261227 --commands "rest,learn basic_sword 1,north,spar 疤面恶徒,south,flee"`：实测输出 `此处无法休息。`、`战斗中无法走动。`、`向【疤面恶徒】止招（气血内力已复原；过招未深，未获历练）。`，彻底清零裸 `!` 与残缺括号。
   - `packages/engine/tests/anping-demo-integration.test.ts:173-221` 新增 `W2-ENG-P1-01` 回归用例，覆盖 `REST_AT_INN`、`LEARN_SKILL`、`MOVE`、`COMBAT_FLEE`、`selectRestMenuPreview` 与 `explainConditions` 零 `!` / 零未解析占位符校验。
2. **`W2-UX-P1-01` CSS/DOM 工程核查（已闭环 PASS）**：
   - `apps/mobile-web/src/styles/tokens.css:304` 改为 `.rw { align-items: center; gap: 4px 8px; }`（CSS gzip9 仍恒为 `4,498 B`，`+0 B` 开销）；`apps/mobile-web/src/ui/ContextQuickTextRow.tsx:683` 将 `'rw gt'` 收敛为 `'rw'`。
3. **`W2-ENG-P2-01`（已闭环 PASS）**：
   - `workspace/BOARD.md` 与任务 JSON 已补全 `#1233` 授权跨包 `Scope`；`/ws doctor` 实测 `0 errors, 0 warnings`。

### 6.2 R2 独立 WSL 全量门禁复跑实证

| 门禁项 | 退出码 | R2 实测关键指标 |
|---|---|---|
| 禁改基线 `git diff` 核查 | `0` | `vite.config.ts`、`pnpm-lock.yaml`、全 `package.json`、`apps/cli-runner/**`、`content/core/**`、`content/packs/anping_demo/**`、`anping-demo.bundle.json` 严格 `0` diff |
| `anping-demo.bundle.json` SHA-256 | `0` | `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` 严格一致 |
| `cli-runner --bundle demo` 实机复现 | `0` | 全部输出完整中文，零裸 `!` / 零残缺括号 |
| `pnpm content:lint` | `0` | `anping-demo`（3/2/8/6/2）与 `wuxia-world`（44/63/49/84/59）全过 |
| `pnpm -r typecheck` | `0` | 4/4 workspace 包全绿 |
| `pnpm lint` | `0` | `eslint .` 0 errors / 0 warnings |
| 全仓 4/4 包单测（无并发抖动复核） | `0` | **63/63 文件、391/391 用例全绿**（`content-schema` 6/33、`engine` 29/222、`cli-runner` 4/9、`mobile-web` 24/127；注：首次并跑时 `v1011` `elapsed255Ms < 100` 受后台并发 CPU 争抢抖动至 `128ms`，独立复跑 29/29 全绿确认非性能回退） |
| `pnpm content:balance-check` | `0` | `Gate-M6 Aggregate` **`786/0/0`** + `Gate-M5F` **`92/0/0`** 全绿 |
| `pnpm check:cleanroom` | `0` | 174 files, 0 violations |
| `pnpm check:zero-graphics` | `0` | 5 manifests + 97 files, 0 violations |
| `pnpm check:pwa-artifacts -- --all` | `0` | **`code_gzip9 = 183,564 B`**（`index-D_-ePsVT.js = 179,066 B` + `index-DZDU6p6n.css = 4,498 B`，`<= 183,800 B <= 184,120 B < 184,320 B`）；`world_gzip9 = 123,985 B`（`<= 262,144 B`）；`sw_sri = 6/6`；`zod_leaks = 0`；`dist-cap` 5 files / 0 SW |
| `pnpm --filter @wuxia/mobile-web run test:viewport` | `0` | `VIEWPORT_SMOKE_OK`（`360x780@2x`，`barCount=0`，`headerHeight=116 <= 210`，`scrollWidth=360`，`anchorCount=10`，`landmarksAboveFly=true`，`hasRingText=true`，`consoleErrors=0`，`pageExceptions=0`） |
| 编码卫生与 `/ws doctor` | `0` | 全部 62 处仓内变动/新增文件 `0 BOM / 0 CR / 0 Emoji`；`/ws doctor`: `0 errors, 0 warnings` |

### 6.3 最终签字

**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**
