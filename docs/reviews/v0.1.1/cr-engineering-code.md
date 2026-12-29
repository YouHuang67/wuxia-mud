# 《武侠文字坛（wuxia-mud）》`v0.1.1` Wave 1 引擎与内容层独立工程代码 CR（`20261229_v011_content_and_engine`）

> **审查角色**：`cr-engineering`（软件架构、纯函数确定性、存档反篡改兼容、下游契约与测试质量独立审查员）  
> **审查分支**：`feat/v0.1.1-mechanics-and-clarity`  
> **关联任务**：`/ws` `20261229_v011_content_and_engine`

---

## Round 1 独立代码审计报告（`2026-12-29`）

- **本轮裁决**：**`SIGN-OFF: CHANGES_REQUESTED`**（检出 **`P0 = 0, P1 = 1, P2 = 1`**）

### 1. 一手验证基线（WSL `scripts/wsl-pnpm.sh` + 对抗探针实测）

1. **纯函数与零依赖静态扫描（`packages/engine/src` 全部 19 个 `.ts` 文件）**：
   - `[ENGINE_PURITY_OK]`：**`0` DOM 全局对象、`0` Node 模块/全局对象、`0` `Date.now()` / `new Date` / `Math.random()` / 定时器、`0` `any` 类型断言、`0` 业务内容 ID 硬编码**。
2. **授权 Scope 与文件编码核验**：
   - `git diff --name-only main` 全部 24 个变更追踪文件 + 新增测试 `packages/engine/tests/v011-mechanics-and-clarity.test.ts` 均严格位于 `20261229_v011_content_and_engine` 授权 10 项路径内（**0 触碰 `apps/mobile-web/**`、根 `package.json`、`content/core/naming.yaml`**），且全部验证 `BOM=False | CR=0`（纯 UTF-8 LF）。
   - `ws.py doctor`：`Doctor OK: 0 errors, 0 warnings.`
3. **测试、覆盖率与红线门禁实跑结果**：
   - `pnpm content:lint` & `dist/anping-demo.bundle.json` 内存重编校验：PASS（`hash=e3afe2aa3056…`，文件 `sha256=26ab41fe6ce3…`，`anping_inn.rest_spot === 'inn'`，`anping_west.rest_spot === undefined`，`heal_min_force_lv === 10`）；
   - `@wuxia/content-schema`：`typecheck` / `eslint` / `vitest` **`11/11` PASS**；
   - `@wuxia/engine`：`typecheck` / `eslint` / `test:coverage` **8 文件 `48/48` PASS**（**Lines = `86.80% >= 85%`**，Stmts = `86.80%`，Funcs = `99.36%`，Branch = `74.06%`）；
   - `@wuxia/cli-runner`：`typecheck` / `eslint` / `vitest` **`5/5` PASS**（8 步固定种子黄金回放通过）+ `play:cli` 非交互含 `歇息/切磋/逃跑/吸气` 冒烟 PASS；
   - `check:cleanroom`（88 文件 **0 违规**）、`check:zero-graphics`（5 清单 + 59 文件 **0 违规**）。
4. **Wave 2 前端契约与旧 `v0.1.0` 存档向前兼容实测**：
   - `[LEGACY_V1_COMPAT_OK]`：移除 `restCooldownUntilSec` 的 `v0.1.0` 老 `SaveEnvelope v1` 反序列化 100% 正常通过；带 `restCooldownUntilSec` 的 `WXM1` 密令（`1,033 <= 3,000` 字符）往返编解码通过，负数 `restCooldownUntilSec` 正确拦截；
   - `@wuxia/engine` 桶文件完整导出 `selectRestMenuPreview`、`RestMenuPreviewVM`、`TextSpanKind`（含 `'accent'`）、3 拍 `['opening', 'exchange', 'impact']`（`flatSpans` 已注入 `\n`）、`RECOVER_HP`、`RESOLVE_OFFLINE`。

---

### 2. 检出问题与修改验收标准

#### `[P1] V11-W1-E-01` — `save.ts` 子结构浅校验与 `formulas.ts` `clampInt(NaN)` / `START_OFFLINE` 时间戳未消毒导致 `NaN` 状态污染（实跑探针 100% 复现）

- **责任作者**：`mobile-architect`
- **具体依据与复现证据**：
  1. **`save.ts` 嵌套运行态对象仅做浅层 `isPlainObject` 校验**：
     在 [save.ts#L308-L310](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L308-L310) 中，`isValidCoreGameState` 对非 `null` 的 `offlineSession`、`activeDialogue`、`activeCombat` 仅检查了 `isPlainObject(...)`：
     - 对抗探针构造 `offlineSession: { kind: 'meditate_fp', startedAtUnixMs: 'not_a_number' }` 的签名存档，实测 `deserializeSaveEnvelope` 返回 **`ok: true`**，随后调用 `resolveOfflineSession` 算出 **`elapsedSec: NaN, cappedSec: NaN`**！
     - 同理，若导入畸形 `activeCombat: {}`，进入 `combat.ts` 后 `c.enemyHp - totalDamage`、`c.round + 1`、`c.playerStunRounds` 会将 `PlayerState.hp` 直接污染为 `NaN`。
  2. **`START_OFFLINE` / `RESOLVE_OFFLINE` 未校验时间戳有限性，且 `clampInt(NaN)` 原样透传 `NaN`**：
     - [formulas.ts#L14-L19](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L14-L19) `clampInt(value, min, max)` 中，当 `value` 为 `NaN` 时 `floored < min` 与 `floored > max` 均为 `false`，直接返回 `NaN`；
     - [clock.ts#L12-L23](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L12-L23) `validateOfflineStart` 与 [engine.ts#L716-L747](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L716-L747) 未校验 `Number.isFinite(startedAtUnixMs)` 与 `Number.isFinite(nowUnixMs)`；
     - 探针实测：对已激发门派内功角色调用 `step(s, { type: 'START_OFFLINE', kind: 'meditate_fp', startedAtUnixMs: Number.NaN }, reg)` 返回 **`accepted: true`**，随后 `RESOLVE_OFFLINE` 直接产出崩溃文案：**`「闭关打坐共结算 NaN 分钟（封顶 8 小时）…」`**！
- **修改验收标准**：
  1. [formulas.ts#L14](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L14) `clampInt` 增加非有限数守卫：`if (!Number.isFinite(value)) return min;`。
  2. [save.ts#L308-L310](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L308-L310) `isValidCoreGameState` 补齐三个可选运行态子对象的核心字段类型校验（保持 `null` 与老 v1 正常存档 100% 兼容）：
     - `offlineSession !== null`：`kind === 'meditate_fp' || kind === 'practice'`，`isFiniteNumber(startedAtUnixMs) && startedAtUnixMs >= 0`，`skillId === undefined || typeof skillId === 'string'`（且 `kind === 'practice'` 时须为非空 string）；
     - `activeDialogue !== null`：`dialogueId` / `npcId` / `nodeId` 均为非空 string，`isFiniteNumber(lineIndex) && lineIndex >= 0`；
     - `activeCombat !== null`：`enemyId` 为非空 string，`mode === 'spar' || mode === 'duel'`，`phase === 'active' || phase === 'post_combat_choice'`，`turn === 'player' || turn === 'enemy'`，核心数值字段（`round`, `enemyHp`, `enemyMaxHp`, `enemyFullHp`, `enemyFp`, `enemyMaxFp`, `enemyFpPlus`, `playerStunRounds`, `enemyStunRounds`, `escapeFailCount`）均为 `isFiniteNumber`，`typeof usedItemThisRound === 'boolean'`，`typeof switchedSkillThisRound === 'boolean'`，`isPlainObject(playerCooldowns)` 且值均为 `isFiniteNumber`。
  3. [engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts) / [clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts) 对 `START_OFFLINE.startedAtUnixMs` 与 `RESOLVE_OFFLINE.nowUnixMs` 校验 `Number.isFinite(...) && ... >= 0`（非法值直接 `rejectStep` 拒绝）。
  4. 新增单测覆盖畸形 `offlineSession` / `activeCombat` 反序列化拦截与 `START_OFFLINE` / `RESOLVE_OFFLINE` `NaN` 时间戳拒绝。

---

#### `[P2] V11-W1-E-02` — `queries.ts` `selectStatusHeader` 在 `>= 10000` 紧凑模式下仍丢弃 `/maxhp` 与 `/maxfp` 上限

- **责任作者**：`mobile-architect`
- **具体依据**：
  [queries.ts#L64-L70](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L64-L70) 与 [L108-L111](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L108-L111) 在 `compactMode`（`maxhp >= 10000` 等）下仍输出 `血${formatCompactNumber(p.hp)}${injuredTag}` 与 `血${formatCompactNumber(enemyHp)}`，丢失了 `/max` 上限，导致 CLI 状态行（`formatCliStatusLine`）与任何直接消费 `StatusHeaderVM` 的视图在大后期看不见内伤折损上限（与 `V11-E1-01` 双紧凑 `cur/max` 约定不一致）。
- **修改验收标准**：
  将 `selectStatusHeader` 中 `maxhp >= 10000` / `maxfp >= 10000` / `enemyMaxHp >= 10000` 的紧凑分支统一改为双紧凑 `cur/max`（如 `血${formatCompactNumber(p.hp)}/${formatCompactNumber(p.maxhp)}${injuredTag}`），按每个资源自身是否 `>= 10000` 独立判断紧凑化（不因开启 `showMp` 就把三位数的 `hp/maxhp` 砍掉分母）。

---

## Round 2 独立复核终审结论（`2026-12-29`）

- **终审裁决**：**`SIGN-OFF: PASS`**（遗留 **`P0 = 0, P1 = 0, P2 = 0`**；Round 1 检出的 **`2/2` 项全部 `CLOSED`**）

### 1. 原始失败场景探针复跑与逐项核销

| 编号 | 原级别 | 核验文件与行号 | 一手复核与原始失败探针实测结果 | 状态 |
| :--- | :---: | :--- | :--- | :---: |
| **V11-W1-E-01** | **P1** | [formulas.ts#L14-L20](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L14-L20)<br/>[save.ts#L244-L291](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L244-L291)<br/>[clock.ts#L204-L224](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L204-L224)<br/>[engine.ts#L761-L786](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L761-L786) | ① `clampInt` 已增加 `if (!Number.isFinite(value)) return min;`，杜绝 `NaN`/`±Infinity` 穿透；<br/>② `save.ts` 新增 `isValidOfflineSession`、`isValidActiveDialogue`、`isValidActiveCombat` 完整校验全部枚举、非空 ID、布尔与有限数值字段，同时保持 `null` 与缺 `restCooldownUntilSec` 的 `v0.1.0` 老存档 100% 向前兼容；<br/>③ `START_OFFLINE`、`RESOLVE_OFFLINE` 与 `resolveOfflineSession` 均严格拦截非有限或负时间戳；<br/>④ 复跑原始对抗探针输出 `[MALFORMED_SUBOBJECTS_REJECTED_OK]` 与 `[NAN_TIMESTAMP_GUARDS_OK]`，且 `v011-mechanics-and-clarity.test.ts` 新增单测全过。 | **CLOSED** |
| **V11-W1-E-02** | **P2** | [queries.ts#L64-L119](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L64-L119) | `selectStatusHeader` 已改为按 `hp / fp / mp / enemyHp` 各自是否 `>= 10000` 独立判断紧凑化，且始终保留双紧凑 `cur/max` 分母（如 `血1.2万/1.5万`），大后期内伤上限折损零丢失。 | **CLOSED** |

### 2. 全量门禁复核结果（WSL `scripts/wsl-pnpm.sh`）
- **引擎纯度扫描**：`[ENGINE_PURITY_OK]`（19 个引擎源码文件：0 DOM / 0 Node / 0 `Date.now` / 0 `Math.random` / 0 `any` / 0 业务 ID 硬编码）；
- **编码与看板卫生**：26 个 Wave 1 变更/新增文件全部 `BOM=False | CR=0`（纯 UTF-8 LF），100% 位于授权 Scope 内；`ws.py doctor` `0 errors, 0 warnings`；
- **测试与覆盖率**：`@wuxia/content-schema` `11/11` PASS、`@wuxia/engine` 8 文件 **`49/49` PASS**（**Lines = `86.93% >= 85%`**，Funcs = `99.37%`，Branch = `74.40%`）、`@wuxia/cli-runner` **`5/5` PASS**；
- **洁净室与零图形门禁**：`check:cleanroom`（89 文件 0 违规）、`check:zero-graphics`（5 清单 + 59 文件 0 违规）。


---

# 《武侠文字坛（wuxia-mud）》`v0.1.1` Wave 2 前端清晰度重构、真机截图、PWA SRI 与全仓终审 CR（`20261229_v011_web_clarity_and_sri`）

> **审查角色**：`cr-engineering`（前端状态机架构、窄屏触控与三主题对比度、PWA SRI 安全、包体预算与全仓门禁独立终审员）  
> **审查分支**：`feat/v0.1.1-mechanics-and-clarity`（审定版本：`/ws` `20261229_v011_web_clarity_and_sri` `rev=9`）  
> **审查范围**：[vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts)、`apps/mobile-web/src/**`、`apps/mobile-web/tests/**`、`apps/mobile-web/dist-pwa/**`、`apps/mobile-web/dist-cap/**` 及 6 张 `360×780@2x` Headless Chromium 真机渲染截图

---

## Round 1（含 `rev=9` 同步核验）独立终审结论（`2026-12-29`）

- **终审裁决**：**`SIGN-OFF: PASS`**（检出 **`P0 = 0, P1 = 0, P2 = 1`［非阻塞 M1 优化备忘］**）

---

### 1. 6 张 `360×780@2x` 真实渲染截图与三主题对比度硬核审查

经一手逐张高分辨检视全部 6 张 `360×780@2x` 真机视口截图，并配合 Headless Chromium CDP 几何断言（[viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs)）复核：

1. **探索单帧聚焦与 `46px` 双热区顶栏（`v011-1-explore.png` & `v011-6-explore-injured.png`）**：
   - 顶栏严格收敛为左右双热区（左地点 `安平镇西街` 开 `人物`，右气血胶囊开 `[休整]` 抽屉；`headerHeight = 46px`，`21px` 特大字号下顶栏字号解耦锁定 `14px` 不撑破）；
   - 满血无内力时隐藏 `内 0/0` 噪音，仅显 `气血 100/100`；气血 `< 40% fullHp`（如 `1/20`）切换实心反白危急胶囊 `血 1/20·危` + `[内伤]`，底栏同步高亮朱砂 `休整·伤`；`>= 10000` 大数值经单测核验保持 `1.4万/1.4万` 双紧凑分母；
   - 主屏舞台高 `581px`（占 `780px` 屏高 `74.5%`），锚定当前房间 `room_header` + 最多 `3` 条 FIFO 反馈；退战后保留房间头、战果结算与行内 `［回放本战（1合）］` 直至跨房移动或新对话/战斗。
2. **`[休整]` 五令正交抽屉（`v011-2-rest-drawer.png`）**：
   - 在 `悦来客栈`（`rest_spot: 'inn'`）且激发门派内功时，五项正交指令（`吸气 · 内力补血`、`疗伤 · 修复内伤`、`打坐 · 修炼内力`、`歇息 · 安全宿歇`、`闭关 · 离线修行`）单屏完整呈现，**零内部纵向滚动条、零孤字折行**；
   - 严格校验 `hasActiveSectForce`（仅学 `basic_force` 或未激发门派内功时不泄露打坐/闭关）与 `node.rest_spot`（街道不泄露宿歇）；`打坐` 默认 `one_step`（`破境`）同步 `stepBatch` 瞬时结算，彻底移除旧 `260ms` `setInterval` 刷屏定时器；`闭关` 支持 `document.visibilitychange` 回前台与任意非只读动作前自动 `RESOLVE_OFFLINE`。
3. **战斗 `92px` 置顶两行全宽敌我态势栏与三拍双色战报（`v011-3-combat-round.png` & `v011-5-post-combat.png`）**：
   - 置顶战斗栏实测 `headerHeight = 92px`（`40px` 控制栏 + `52px` 两行全宽敌我态势栏），敌我两行净宽均为 `332px`（`scrollWidth = 360px`），彻底移除底部旧血条遮挡与不等宽字符槽，**零文字裁切、零横向溢出**；
   - 战报严格聚焦当前最新 `1` 合，采用 3 行 3 拍双色结构（敌受创采用鎏金 `.span-accent` `└ 疤面恶徒：气血 -23 · 内伤上限 -20`，己受创采用朱砂 `.span-damage`），`presentedFrame` 绑定第 3 拍 `applyFrameAtBeat: true` 防剧透（含对话效果 `CHOOSE_DIALOGUE -> start_combat` 敌先手伏击兜底 `buildPreCombatForNpc`）；
   - 战后生死决断（`post_combat_choice`）在 `17px` 与 `21px` 特大字号下均单行左右贴边稳落首屏（`21px` 实测 `cancelTop = acceptTop = 503px ∈ [56, 780]`，左右间距 `104px >= 12px`，双 `400ms` 静默防误触锁生效）。
4. **战中独立只读 `[战报回放]` 严密防逃逸（`v011-4-combat-replay.png`）**：
   - 战中点击 `回放(18)` 先同步冲刷未播完节拍队列（`flushPlaybackQueueSynchronously()`），仅允许打开 `'replay'` 覆盖层；
   - `'replay'` 严格排除在 `SUB_TABS_UNDER_MORE` 之外，顶栏仅渲染标题与 `[返回战局]`（**无 `← 更多` 按钮、无底部四页签**），杜绝战中越权切入行囊穿脱装备或覆写存档；`combatReplays` 仅驻留内存（上限 3 场 × 200 合），`WXM1` 导出体积 `1,033 <= 3,000` 字符零膨胀。
5. **三套主题（`paper` / `night` / `terminal`）全色阶 WCAG 2.1 AA 对比度矩阵实算**：
   - 对 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L59) 全部前景语义色（`--ink-main`、`--ink-sub`、`--ink-dim`、`--ink-link`、`--ink-damage`、`--ink-heal`、`--ink-accent`、`--realm-t3/t4/t5`）在三层背景（`--bg-page`、`--bg-panel`、`--bg-chip`）及反白徽章（`--danger-text` / `--danger-fill`）、主按钮（`--bg-page` / `--ink-main`）共 **96 组配对**逐一精确计算相对亮度比：
   - **`< 4.5:1` 违规数 = `0`**：`--bg-page` / `--bg-panel` 最低对比度为 **`4.84:1`**（宣纸 `--ink-accent #8C5A14` on `--bg-panel #EFE9DC` = `4.84:1`，on `--bg-page #F6F2E9` = `5.24:1`；夜墨 `--ink-accent` = `8.14:1`~`8.80:1`；古屏 `--ink-accent` = `11.77:1`~`12.73:1`），`--bg-chip` 最低对比度为 **`4.55:1`**，反白危急徽章在三主题下分别为 `7.95:1` / `5.65:1` / `10.63:1`，全量满足 WCAG 2.1 AA 正文标准。

---

### 2. PWA SRI 逐字节哈希验真、Capacitor 隔离与 `150 KiB` 包体门禁

经独立探针读取 [vite.config.ts#L312-L337](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L312-L337) 产出的 `dist-pwa/` 与 `dist-cap/` 磁盘字节核验：

1. **`dist-pwa/sw.js` 5/5 Precache SRI 逐字节 100% 匹配（`SRI_MISMATCHES = 0`）**：
   - `precacheAndRoute` 清单文件集合与 `dist-pwa/` 磁盘静态文件集合（排除 `sw.js` 与 `workbox-9c191d2f.js`）严格 1:1 相等，全部携带合法 `sha256-<base64>` `integrity` 且与磁盘文件实算 `SHA-256`、`MD5 revision` 逐字节一致：
     - `registerSW.js`（`136 B`）：`sha256-4SyNtU48wkcDRCfytmGzBaeP6n583sHqwXn+zsPaD8c=`（匹配 ✅）
     - `manifest.webmanifest`（`307 B`）：`sha256-xMOc0MhuWOUmY/WkBmOkkI246W0Bs9myO/D+LUxBXco=`（匹配 ✅）
     - `index.html`（`678 B`）：`sha256-UukXzn9yKTasjVgO4dRAprODUH8yvZT1KR4WzkCA4e0=`（匹配 ✅）
     - `assets/index-n8EyBhwo.css`（`11,928 B`）：`sha256-X2i/gpTBnSJ9rI8k/cxbYT/xkkq+ENWh9jI1+jm0IMQ=`（匹配 ✅）
     - `assets/index-DUT1FFaT.js`（`467,068 B`）：与磁盘最新构建产物 `SHA-256` Base64 100% 相等（匹配 ✅）
   - 核查 `dist-pwa/workbox-9c191d2f.js` 运行时源码：`PrecacheController.install` 确已构造 `new Request(e, { integrity: n, cache: i, credentials: "same-origin" })`，可有效阻断 GitHub Pages Fastly CDN 600s 独立 TTL 偏移导致的跨版本半新半旧 Precache 污染。
2. **Capacitor `dist-cap` 零 SW 污染**：`dist-cap/` 共 4 个产物文件，**`0` `sw.js`、`0` `workbox-*.js`、`0` `registerSW.js`**，`dist-cap/index.html` 无任何 SW 注册脚本注入。
3. **无损 Bundle 还原校验**：复跑 `prevalidatedContentBundlePlugin` 打包/解包算法并与 `packages/content-schema/dist/anping-demo.bundle.json` 深度比对，**`TOTAL_DIFFS = 0`**。
4. **GNU `gzip -9` 包体硬预算**：
   - `assets/index-DUT1FFaT.js`：raw `467,068 B` → GNU `gzip -9` = **`150,030 B`**
   - `assets/index-n8EyBhwo.css`：raw `11,928 B` → GNU `gzip -9` = **`3,051 B`**
   - **合计 `dist-pwa/assets` GNU `gzip -9` = `153,081 B`（`149.49 KiB < 150.00 KiB = 153,600 B`，安全余量 `519 B`）**。

---

### 3. 全仓终审门禁独立复跑清单（WSL `scripts/wsl-pnpm.sh` + Windows `/ws`）

- `pnpm content:lint` & `pnpm content:build`：PASS（`sha256=e3afe2aa30560a255a661de3d028fdbcf1115811fed2f1850df3321eeb48a726`）
- `pnpm -r typecheck`（4/4 包）& `pnpm lint`（全仓 `eslint .`）：**0 错误、0 警告**
- 全仓单元测试（**`11 + 49 + 5 + 23 = 88/88` 全绿**）：
  - `@wuxia/content-schema`：**`11/11` PASS**
  - `@wuxia/engine`（含 V8 覆盖率）：8 文件 **`49/49` PASS**（**Lines = `86.93% >= 85%`**，Funcs = `99.37%`，Branch = `74.40%`）
  - `@wuxia/cli-runner`：**`5/5` PASS** + `pnpm play:cli` 含 `歇息/切磋/逃跑` 非交互冒烟 PASS
  - `@wuxia/mobile-web`：5 文件 **`23/23` PASS**（含 `V11-W2-D-01` 闭关存档导入单 `room_header` 置顶回归与 `V11-W2-D-02` 对话伏击 `preFrame` 防剧透探针）
- `pnpm --filter @wuxia/mobile-web test:viewport`：**`VIEWPORT_SMOKE_OK`**（`360×780@2x`，`17px`/`21px` 全断言通过，`consoleErrors = 0`，`pageExceptions = 0`，`graphicCount = 0`，测试后 `NO_ORPHAN_PROCESSES`）
- 静态与红线门禁：全仓 70 个 `.ts`/`.tsx` 文件 **`0 any` / `0 @ts-ignore` / `0 @ts-expect-error`**；引擎 19 个源码文件 **`[ENGINE_PURITY_OK]`**；`check:cleanroom` **0/89 违规**；`check:zero-graphics` **0/(5+59) 违规**；全部变更与新增文件 **`0 BOM / 0 CRLF`**；未触碰根 `package.json`、`pnpm-lock.yaml`、`.github` 及已封存 Wave 1 文件；`ws.py doctor` **`0 errors, 0 warnings`**，`BOARD.md is in sync`。

---

### 4. 非阻塞建议备忘（M1 顺手优化，不阻塞 `v0.1.1` 封存）

#### `[P2 · 非阻塞备忘] V11-W2-E-01` — `PureTextOverlaySheet` 跨页签直接跳转时 `localNotice` 未随 `tab` 重置

- **位置**：[App.tsx#L154](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L154)、[PureTextOverlaySheet.tsx#L144-L162](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L144-L162)
- **现象说明**：用户在 `卷宗存档`（`tab="settings"`）执行录档或复制密令写入组件局部状态 `localNotice` 后，若**不关闭覆盖层**而是直接点底部 `行囊` / `武学` 或 `← 更多 -> 人物` 切换页签，因 `<PureTextOverlaySheet>` 实例保持挂载且 `feedbackMessage = localNotice ?? overlayFeedback ?? noticeBanner`，旧 `localNotice` 会继续显示在目标页签顶部并遮蔽新触发的 `overlayFeedback`（关闭覆盖层返回主屏后即自动销毁恢复）。
- **M1 建议**：在 M1 扩充 UI 或清理包体余量时，于 [App.tsx#L154](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L154) 为 `<PureTextOverlaySheet key={s.activeOverlay} ... />` 增加 `key={s.activeOverlay}`，切换覆盖页签时即可零成本自动重置局部状态与滚动位置。
