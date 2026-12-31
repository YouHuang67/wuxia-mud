# 《武侠文字坛（wuxia-mud）》`v1.0.6` 全流程需求规格与防偏离控制书

> **版本目标**：`v1.0.6`（基于 `main @ 9449041` / `v1.0.5`）
> **编制角色**：`pm-v106-director`（全周期需求梳理、防偏离把关与阶段放行总控）
> **核心准则**：第一性原理 + 奥卡姆剃刀 + 原版英雄坛骨架不变（零黑话、零多余复杂度、零数值漂移、零旧档破坏）
> **门禁红线**：PWA 产物 `code_gzip9 < 184,320 B`（180 KiB 硬上限；当前基线 `183,177 B`，剩余空间仅 `1,143 B`，必须执行量化瘦身）

---

## 一、不可触碰底线（Scope & Invariants）

1. **原版英雄坛数值与内容骨架零改动**：
   - `content/**`、`packages/content-schema/**`、`pnpm-lock.yaml`、`scripts/**`、`apps/mobile-web/vite.config.ts` 严格 **0 改动**。
   - `packages/engine/src/{formulas,clock,bounty,stats,cultivation,effects,forge,ending,auto,batch,parser}.ts` 严格 **0 改动**；`514` 场平衡门禁（`content:balance-check`）与 `floor(lv^3 / 10)` 门槛 100% 零漂移。
2. **纯静态零服务端与旧档 100% 无损兼容**：
   - 保持 GitHub Pages 纯静态本地存储架构，绝不引入云账号、后端登录或新依赖包。
   - `SaveEnvelope v1`（`CURRENT_SAVE_SCHEMA_VERSION = 1`）零结构破坏；`v0.1.2 ~ v1.0.5` 已存在 IndexedDB（`wuxia_mud_local_v1`）中的 `auto`、`slot_1`、`slot_2`、`slot_3` 及旧 `WXM1` / JSON 存档必须 100% 无损可读、可续游。
3. **纯文字与仓库洁净硬规范**：
   - 全仓 `0` 图形（`svg / canvas / img = 0`）、`0` Emoji、UTF-8 无 BOM + LF（`\n`）、`0` TypeScript `any` / `@ts-ignore` / `@ts-expect-error`。
4. **PM 全程放行机制**：
   - Wave 1（引擎）、Wave 2（前端）、Wave 3（封版）每个阶段交接时，须经 `pm-v106-director` 对照本规格 `R1 ~ R6` 与实拍 `360x780@2x` 截图逐项复核签收，未通过不得放行下一阶段或发版。

---

## 二、一手问题审计（真机截图 + 源码根因定位）

基于用户最新反馈与 2 张真机实拍截图（`media_1798686969082_a16e9ae7.jpg`、`media_1798686970504_1b4e2f50.jpg`）及源码核查，锁定全部 6 项根因：

| 需求 | 真机截图 / 实测现象 | 源码根因定位 |
| :---: | :--- | :--- |
| **R1** | 图 2（切磋第 1 合）：底部绝招条显示 `[绝] 流云疾刺` + `内需20`，按钮灰掉点不动；战斗顶栏 `【你】 血 300/300` 右侧空白，玩家根本看不出自己内力是 `0/0`，也看不懂「内需20」且不知如何施放绝招 | 1) `packages/engine/src/queries.ts:948` 输出 `内力需${move.fp_cost}`；`apps/mobile-web/src/ui/ContextQuickTextRow.tsx:128` 强行缩写 `.replace(/^内力需/, '内需')` 制造歧义黑话。<br>2) `ContextQuickTextRow.tsx:434` 使用原生 `disabled={!sp.enabled}` 静默吞掉点击事件。<br>3) `PureTextStatusHeader.tsx:211` 在 `aMaxFp === 0 && aFp === 0` 时完全隐藏内力数值，即使玩家已上场耗内绝招。<br>4) `packages/engine/src/combat.ts:2596` 拒招文案仅提示 `内力不足（需 20，当前 0）`，未指明先装内功+打坐修内的一步解法。 |
| **R2** | 图 2：单绝招占满整行白底黑框（`#FBF9F4` + `border-strong`），左侧 `[绝] 流云疾刺` 与右侧 `内需20` 之间形成约 `200px` 空洞，与下方暖色无边框胶囊按钮（`普攻 / 自动 / 收手`，`--bg-chip`）视觉严重割裂 | `tokens.css:341, 350-351` 让 `.combat-specials-grid > button` 共用罗盘白底硬框 `.compass-btn`，且 `.is-single` 全宽下仍维持 `justify-content: space-between`，导致单招左右拉扯空洞并显突兀。 |
| **R3** | 图 1（安平武馆战后结算）：显示 `历练：实战经验 +417（越级破防） · 熟练：清风剑法 +26、基本轻功 +9、基本剑法 +9`，玩家不理解 `+26` 作用与「武学」页 `进度 X/Y` 的关系 | `packages/engine/src/combat.ts:374` 实际直接累加 `learned.progress`（与花潜能升级同进度条，战斗免费直涨），但 `combat.ts:439` 写作 `熟练：`、`combat.ts:431` 甚至省略前缀；`ContextQuickTextRow.tsx:695` 与 `PureTextOverlaySheet.tsx:115` 亦沿用「招式熟练」。 |
| **R4** | 玩家打开应用先落登录页，想确认线上是否已更新到新版时，必须先进游戏再点「更多」才能看到版本号与「检查更新」 | `PureTextOverlaySheet.tsx:212-238, 358-382` 将版本与 SW 更新检测状态/UI 内联在「更多」页内，`CharacterCreateView.tsx` 未挂载共享更新组件。 |
| **R5** | 已有存档的玩家每次打开/回到首页，屏幕大片区域仍直接摊开完整捏人属性表单（侠名、性别、80 点分配、推荐门派、踏入江湖），把继续游戏压在顶部一小行里，极易误点重开 | `CharacterCreateView.tsx:108-234` 无论 `validSaves.length` 是否大于 0，始终无条件同时渲染存档行与完整 `<form>` 捏人表单。 |
| **R6** | 玩家开新角色或切档时互相覆盖、无真正多角色隔离：开新档直接冲掉 `auto`；读 `slot_1` 后自动保存仍回写 `auto` 并丢弃该角色独立离线挂机进度；无法删档；游戏内「更多」缺少直达切换角色入口 | 1) `gameStore.ts:646` `persistAutoSave` 硬编码写 `'auto'`，`gameStore.ts:666` `abortIfStaleTab` 硬编码读 `'auto'`，`gameStore.ts:458` 全角色共用唯一 `wuxia_auto_meta_v1` 游标。<br>2) `startNewGame` / 登录页导入无空槽分配与满槽二次确认。<br>3) `storage.ts` 缺少 `deleteSlot`，`listSlots` 未填充 `sectName`；`returnToCreateScreen` 未先落盘挂起的防抖存档。 |

---

## 三、`R1 ~ R6` 需求追踪矩阵（RTM）

| ID | 需求主题 | 归属阶段 | 目标源码文件 | 锁定文案 / 交互 / `data-testid` 契约 | 可量化验收标准（AC） |
| :-: | :--- | :---: | :--- | :--- | :--- |
| **R1** | 消除「内需」歧义 + 绝招一看就懂 | Wave 1 + Wave 2 | `packages/engine/src/queries.ts`<br>`packages/engine/src/combat.ts`<br>`apps/mobile-web/src/ui/PureTextStatusHeader.tsx`<br>`apps/mobile-web/src/ui/ContextQuickTextRow.tsx`<br>`apps/mobile-web/src/store/gameStore.ts` | 1) 全仓彻底移除 `内需`；缺内短标统一为 `内力${fp}/${fpCost}`（例 `内力0/20`、`内力38/42`），冷却 `冷${cd}合`，缺级 `需${lv}级`，缴械 `已缴械`，定身 `定身中`。<br>2) 战中存在绝招且 `maxfp === 0` 时，顶栏 `combat-self-line` 显 `内 0/0`；探索态 0 内力仍不显 `内 0/0`。<br>3) 不可用绝招按钮改用 `aria-disabled="true"`（移除原生 `disabled`），点击走 `dispatchCommand(sp.command)`，由引擎 `resolveCombatSpecialInPlace` 产出一步白话引导并经 `COMBAT_INLINE_NOTICE_KEY` 原位展示于战局舞台（重复点击原位替换不刷屏、不写 IDB、不耗回合）。<br>4) `combat-help-drawer` 顶部增加 1 行 `combat-help-special-howto` 说明如何装配/打坐/施放绝招。 | 1) `grep "内需"` 在 `packages/ apps/`（除文档/历史测试说明外）为 `0`。<br>2) 图 2 同款场景（`流云疾刺`、`fp=0/0`）顶栏可见 `内 0/0`，绝招按钮显示 `内力0/20` 且点击可弹出含「装内功」「休整」「打坐」的引导文案。<br>3) 缺内（`maxfp=0` / `0<maxfp<cost` / `fp<cost<=maxfp`）、冷却、缺级、缴械、定身 5 类不可用态点击均有对应白话引导，且 `committedState` 与 `saveSlot` 零副作用。<br>4) 0 绝招战局不显 `内 0/0` 且不显绝招行。 |
| **R2** | 战斗单绝招排版 paper-ink 统一去违和 | Wave 2 | `apps/mobile-web/src/styles/tokens.css`<br>`apps/mobile-web/src/ui/ContextQuickTextRow.tsx` | 1) `.combat-specials-grid > button` 脱离 `.compass-btn`  stark-white 硬框，改用暖宣纸底 `var(--bg-page)` + 温和边框 `var(--border-strong)`（三主题一致）。<br>2) 不可用态（`[aria-disabled="true"]`）改用透明底 + 虚线边框 `border-style: dashed` + `opacity: 0.78` + `cursor: pointer`，明确传达「暂不可放但可点查原因」。<br>3) 单绝招 `.combat-specials-grid.is-single > button` 改为 `justify-content: center; gap: 10px;`，彻底消除中间 `~200px` 空洞。<br>4) `2/3/4/5` 招维持 2 列等宽网格（`justify-content: space-between; padding: 0 8px`）。 | 1) 实机截图（`360x780@2x`）目检 1 招（可用/不可用）、2 招、4 招均无中间空洞、无白框割裂、无文字截断或水平溢出（`scrollWidth <= 360`）。<br>2) 全部绝招按钮高度 `>= 44px`，战斗顶栏严格 `92px`（`90..94px`），`viewport-smoke` 100% 通过。 |
| **R3** | 结算「熟练：…」白话化为武功进度（免耗潜能） | Wave 1 + Wave 2 | `packages/engine/src/combat.ts`<br>`apps/mobile-web/src/ui/ContextQuickTextRow.tsx`<br>`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx` | 1) `combat.ts` 统一所有非 `none` 档位（`effort`/`glancing`/`penetrated`/`spar_win`/`duel_win`）的武功收益前缀为：` · 武功进度（免耗潜能）：${shownTokens.join('、')}${overflowText}`（前缀前置 `（免耗潜能）`，避免与 `（突破 N 级！）` / `（已触上限）` / `等N门` 括号冲突）。<br>2) `ContextQuickTextRow.tsx:695` 改为 `切磋可获少量实战经验与武功进度（免耗潜能）；决斗恶徒奖励更丰厚`。<br>3) `PureTextOverlaySheet.tsx:115` 改为 `「切磋」点到为止、战后回满，亦长实战经验与武功进度（免耗潜能），越级破防感悟更深；「决斗」分生死，胜恶徒赏更丰。` | 1) `combat.ts` 不再出现 `熟练：` 字样。<br>2) 引擎与前端单测验证普通进账、突破升级、触上限、超 3 门溢出、`effort`/`glancing` 均无嵌套双括号、零歧义，与「武学」页 `进度 X/Y` 口径一致。 |
| **R4** | 登录/入口界面内置「检查更新」 | Wave 2 | `apps/mobile-web/src/ui/VersionUpdateBar.tsx`（或合并入 `CyclingTextControl.tsx`）<br>`apps/mobile-web/src/ui/CharacterCreateView.tsx`<br>`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx` | 1) 抽取唯一共享组件 `VersionUpdateBar`，复用 `platform/updateCheck.ts`（`checkForAppUpdate` / `getPendingUpdateResult` / `getAppVersion` / `reloadForAppUpdate`），严禁复制状态机逻辑。<br>2) 挂载于登录页底部（选档态与 0 档/新建态均可见，`cardTestId="entry-version-card"`）以及游戏内「更多」顶部（`cardTestId="more-version-card"`）。<br>3) 保留既有内部 `data-testid`：`app-version-text`、`check-update-btn`、`apply-update-btn`、`update-status-text`。 | 1) 登录页 0 档态与有档态均清晰展示当前版本号 `vX.Y.Z`、`检查更新` 按钮及即时状态反馈（最新/发现新版`立即切换`/离线/失败/卸载清理零泄漏）。<br>2) 0 档首屏 `start-game-btn` 底部仍满足 `<= 780px`（`viewport-smoke` 绿灯）。<br>3) 游戏内「更多」原有更新单测 100% 通过。 |
| **R5** | 登录页明确区分「继续江湖」与「新建侠客」 | Wave 2 | `apps/mobile-web/src/ui/CharacterCreateView.tsx`<br>`apps/mobile-web/src/App.tsx`<br>`apps/mobile-web/src/styles/tokens.css` | 1) `booted === false` 时仅显简洁载入提示，绝不闪现捏人表单。<br>2) `validSaves.length > 0 && !creatingNew` 默认进入**选档/继续视图**（`data-testid="entry-save-hub"`）：不渲染捏人属性表单；按 `savedAt` 降序排布，首位角色展示大卡片 + 主按钮 `继续江湖`（`data-testid="resume-slot-${slotId}"` + `className="primary-ink-btn"`），其余角色紧凑列示（`继续` + `删除`）；下方提供 `+ 新建侠客`（`data-testid="entry-new-character-btn"`）、`导入存档码`（`toggle-wxm1-entry-btn`）与 `entry-version-card`。<br>3) 点 `+ 新建侠客` 进入捏人视图（顶栏带 `← 返回选档` `data-testid="back-to-slot-hub-btn"`）。<br>4) `validSaves.length === 0` 直接进入简洁新建视图（含 `导入存档码` 与 `entry-version-card`）。 | 1) 有存档启动时，屏幕上不存在 `hero-name-input`、`stat-val-str`、`start-game-btn`，主视觉聚焦 `继续江湖`。<br>2) 点 `+ 新建侠客` 切入捏人表单，点 `← 返回选档` 无损回选档页。<br>3) 0 存档启动首屏可见 `start-game-btn`（`<= 780px`）与 `entry-version-card`。<br>4) 删除最后 1 份存档后平滑落回 0 存档新建引导态。 |
| **R6** | 真正的多角色独立本地存档（防互盖 + 100% 旧档兼容） | Wave 2 | `apps/mobile-web/src/platform/storage.ts`<br>`apps/mobile-web/src/store/gameStore.ts`<br>`apps/mobile-web/src/ui/CharacterCreateView.tsx`<br>`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx`<br>`apps/mobile-web/src/App.tsx` | 1) 保留既有 4 物理键 `['auto', 'slot_1', 'slot_2', 'slot_3']`，展示名统一为 `档位1 ~ 档位4`；`listSlots` 补充 `sectName`；新增 `deleteSlot(slotId)` 原子删主+备双 store。<br>2) `gameStore` 新增 `activeSlotId: SaveSlotId | null`：`persistAutoSave` 写回当前 `activeSlotId`（按值捕获防异步串槽）；`wallIdle` 游标按槽隔离（`auto` 保持原 `wuxia_auto_meta_v1` 兼容，`slot_1..3` 用 `${metaKey}:${slotId}`，同时写入 `SaveEnvelope.extensions.wallIdle`）。<br>3) 新建侠客与登录页导入默认写入首个空槽；4/4 全满时禁用静默覆盖，必须显式选槽 + 400ms 二次确认（`future_locked` 槽位严格不可覆盖/删除）。<br>4) 登录页与游戏内「存档」页支持多角色一键切换、`当前使用中` 标注、删除存档（400ms 二次确认）。<br>5) 游戏内「更多」页底部新增 `切换角色（返回登录页）`（`data-testid="more-switch-character-btn"`，先安全 flush 当前档再切回，不改 `.more-nav-item` 4 项计数且维持 `zeroVerticalScroll`）。 | 1) 连续建 2 个角色并各自推进后互切，双方位置/属性/经验/独立离线挂机时长均 100% 独立、零互盖。<br>2) 4 槽全满时新建或登录页导入必须显式选覆盖槽并过 400ms 二次确认，取消则原档毫发无损。<br>3) `v0.1.2 ~ v1.0.5` 旧 `auto` 与 `slot_1..3` 存档零损读出，`auto` 保持无缝离线挂机，旧手动档首次打开不发生异常离线暴涨且后续独立挂机。<br>4) `future_locked` 槽位对新建覆盖/导入覆盖/删档/手存全部硬保护。<br>5) 「更多」页实测 `menuCount === 4` 且 `360x780` `17px` 仍 `zeroVerticalScroll === true`。 |

---

## 四、核心设计细则与硬性工程不变量

### 4.1 `R1` 绝招引导单真源协议（Engine -> Web 零重复）

1. **`packages/engine/src/queries.ts` (`selectCombatTextDeck`, L934-949)**：
   - 保持禁用优先级顺序不变：`blockedByDisarm` -> `playerStunRounds > 0` -> `learnedLv < move.unlock_level` -> `cd > 0` -> `state.player.fp < move.fp_cost`。
   - 将 L948 `disabledReason = \`内力需\${move.fp_cost}\`` 改为：
     `disabledReason = \`内力\${state.player.fp}/\${move.fp_cost}\``（如 `内力0/20`、`内力38/42`）。
   - 前端 `ContextQuickTextRow.tsx:128` 精简为：
     `return r.startsWith('已缴械') ? '已缴械' : r.replace(/^冷却/, '冷');`
     （彻底物理删除 `内需` 替换逻辑，既消除歧义又减字节；实测 `360px` 2 列宽 `165px` 按钮内 `内力38/42` 占约 `56px <= 69px` 可用空间，不挤压 4 字招名）。
2. **`packages/engine/src/combat.ts` (`resolveCombatSpecialInPlace`, L2570-2597)**：
   - 将 5 类拒招提示升级为直白一步引导（CLI 与 Web 共享同一引擎真源）：
     - 定身：`你正被定身（余 ${c.playerStunRounds} 合），无法施展绝招，点「跳过本合」缓过即可。`
     - 等级未解锁：`【${move.name}】需【${skill.name}】达 ${move.unlock_level} 级解锁（当前 ${learned?.level ?? 0} 级）。`
     - 缴械：`你已被缴械，暂无法施展兵刃绝招【${move.name}】（战后自动取回兵刃）。`
     - 冷却：`【${move.name}】冷却中，还需 ${cd} 回合才可再次施放。`
     - 内力不足（分 3 种真实玩家情境，精准指引）：
       - `state.player.maxfp < move.fp_cost` 且未装配非基本内功心法（`!forceActive || forceActive.is_basic`）：
         `【${move.name}】施放需 ${move.fp_cost} 内力（当前 ${state.player.fp}/${state.player.maxfp}）：战后在「武学」装配内功心法，再去「休整 → 打坐修内」修出内力即可施放。`
       - `state.player.maxfp < move.fp_cost` 但已装配内功心法：
         `【${move.name}】施放需 ${move.fp_cost} 内力（当前上限 ${state.player.maxfp}）：战后去「休整 → 打坐修内」提升内力上限即可施放。`
       - `state.player.maxfp >= move.fp_cost`（仅当前内力已消耗）：
         `【${move.name}】施放需 ${move.fp_cost} 内力（当前 ${state.player.fp}/${state.player.maxfp}）：内力已耗，战后在「休整」打坐回气或客栈休息即可回满。`
3. **Web 端点击反馈与零副作用保护 (`ContextQuickTextRow.tsx` + `gameStore.ts`)**：
   - 绝招 `<button>` 移除原生 `disabled={!sp.enabled}`，改为 `aria-disabled={!sp.enabled || undefined}`。
   - 点击直接调用 `onDispatchCommand(sp.command)`；在 `gameStore.ts:1217-1225` 战中 `!res.accepted` 分支中：
     - 保留 `replaceKey: COMBAT_INLINE_NOTICE_KEY` 原位替换，不刷屏；
     - 同步设置 `isReviewing: false`，保证即使用户上翻战报也能立刻看到底部提示；
     - 仅在 `res.accepted` 时调用 `persistAutoSave`，拒招点击 **0 IDB 写入**。
4. **战斗顶栏按需显 `内 0/0` (`PureTextStatusHeader.tsx:211`)**：
   - 战斗态计算 `const hasCombatActives = collectPlayerCombatActives(state, registry).length > 0;`（仅在 `combatMeta` 分支调用，探索态不调用、保持 `viewport-smoke` `hasZeroFpNoise === false` 严格不变）。
   - 条件改为 `{aMaxFp > 0 || aFp > 0 || hasCombatActives ? ... : null}`。
5. **`战斗说明` 顶部明确写「如何施放绝招」 (`ContextQuickTextRow.tsx:318`)**：
   - 在 `combat-help-specials` 区域顶部展示 1 行 `data-testid="combat-help-special-howto"`：
     `用法：在「武学」装配门派招式即自动上场；耗内绝招需先装内功心法并在「休整 → 打坐修内」修出内力，战中点招名施放（点虚线招可看缺项）。`

### 4.2 `R2` 战斗绝招纸墨风排版细则（`tokens.css`）

- 取消 `.combat-specials-grid > button` 对 `.compass-btn` 白底规则的共用（`.compass-btn` 保持探索罗盘原样不动）。
- 独立纸墨规则：
  - `.combat-specials-grid > button`：`background: var(--bg-page); border: 1px solid var(--border-strong); border-radius: 4px; color: var(--ink-main); justify-content: space-between; gap: 4px; width: 100%; min-width: 0; padding: 0 8px;`
  - `.combat-specials-grid.is-single > button`：`justify-content: center; gap: 10px;`（彻底消除图 2 中约 `200px` 空洞，与下方居中三钮对称协调）。
  - `.combat-specials-grid > button[aria-disabled="true"]`：`background: transparent; border-style: dashed; opacity: 0.78; cursor: pointer;`（消除灰白死块感，同时保持可点语义与三主题可读对比度）。

### 4.3 `R3` 战后武功进度统一口径（`combat.ts` + 2 处 UI 提示）

- `packages/engine/src/combat.ts:429-441`：
  - 将 `skPart` 提取到 `if/else` 之前统一生成：
    `const skPart = shownTokens.length > 0 ? \` · 武功进度（免耗潜能）：\${shownTokens.join('、')}\${overflowText}\` : '';`
  - 示例效果：
    - `penetrated`: `历练：实战经验 +417（越级破防） · 武功进度（免耗潜能）：清风剑法 +26、基本轻功 +9、基本剑法 +9`
    - `effort`: `未能破开护体，过招亦有体悟：实战经验 +58 · 武功进度（免耗潜能）：清风剑法 +12、基本剑法 +6`
    - 突破态：`历练：实战经验 +40（越级破防） · 武功进度（免耗潜能）：基本剑法 +5（突破 2 级！）、基本轻功 +5`
- 同步更新 2 处仍残存「招式熟练」的 UI 说明文案：
  - `apps/mobile-web/src/ui/ContextQuickTextRow.tsx:695`
  - `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:115`

### 4.4 `R5` + `R6` 多角色独立存档与状态机不变量

1. **物理存储与旧档兼容 (`storage.ts`)**：
   - `ALL_SAVE_SLOT_IDS = ['auto', 'slot_1', 'slot_2', 'slot_3'] as const`（物理键 0 变化）。
   - `SLOT_DISPLAY_LABELS = { auto: '档位1', slot_1: '档位2', slot_2: '档位3', slot_3: '档位4' }`。
   - `PlatformAdapter` 新增 `deleteSlot(slotId: SaveSlotId): Promise<void>`：单事务同时删除 `STORE_SLOTS` 与 `STORE_SLOTS_BAK` 的 `slotId`；若主槽为 `UNSUPPORTED_FUTURE_VERSION` 则拒绝删除并抛 `FutureVersionProtectedError`（防误删高版本存档）。
   - `listSlots(reg)` 在 `ok` 条目中补充 `sectName: charVm.sectName`。
2. **`R6-INV-1` 异步防串槽红线 (`gameStore.ts`)**：
   - `persistAutoSave(stateToSave, targetSlot, debounced)` 必须按值捕获 `targetSlot`，严禁在 `setTimeout` 内读取可变 `get().activeSlotId`。
   - 维护当前挂起写盘引用（`pendingSaveTask` / `pendingDebouncedFlush`），新增内部 `flushPendingSaveNow(): Promise<void>`：取消防抖定时器并立即完成当前 `activeSlotId` 落盘。
   - `returnToCreateScreen()`、`loadFromSlot()`、`startNewGame()`、`importFromWxm1()`、`importFromJson()`、`deleteSlot()` 在变更 `activeSlotId` 或读/删目标槽前，必须先执行 `flushPendingSaveNow()`。
3. **`R6-INV-2` 按槽 `wallIdle` 隔离与防旧游标污染 (`gameStore.ts`)**：
   - 键映射 `wallMetaKeyForSlot(slotId)`: `'auto'` -> `metaStorageKey`（100% 兼容 `v0.1.2 ~ v1.0.5` 及既有跨标签单测）；`'slot_1' | 'slot_2' | 'slot_3'` -> `${metaStorageKey}:${slotId}`。
   - `abortIfStaleTab` 读取并仅重载当前 `activeSlotId`，双标签玩不同角色互不干扰，同角色双标签仍保持防脏写。
   - 任何覆写、新建、导入、删除 `slotId` 的操作，必须清除或重置该槽 `localStorage[wallMetaKeyForSlot(slotId)]`，禁止前任角色的更高 `eventSeq` 污染新角色。
   - 读档游标恢复规则：
     - 若存在该槽 `local` 且 `local.eventSeq >= workingState.eventSeq` -> 用 `local`；
     - 否则若存在 `envelope.extensions.wallIdle` -> 用该扩展游标；
     - 否则（旧版无 `wallIdle` 存档）：`slotId === 'auto'` 沿用 `saved_at` 锚点续算离线；旧版 `slot_1..3` 首次打开以 `nowMs` 锚定（防陈年旧手动备份异常暴涨），并立即写入该槽 `wallIdle` 供此后正常独立离线挂机。
4. **`R6-INV-3` 槽位分配与满槽保护 (`gameStore.ts` + `CharacterCreateView.tsx`)**：
   - `startNewGame(options, targetSlotId?)` 返回 `Promise<{ ok: boolean; message?: string }>`：
     - 未传 `targetSlotId` 时自动选取首个 `status === 'empty'` 槽位；4 槽全满时拒绝静默覆盖并返回提示，由 UI 引导用户显式选定非 `future_locked` 槽位并经 `TwoStepConfirmPrompt`（400ms 冷却）二次确认后再传 `targetSlotId`。
   - `importFromWxm1(rawCode, targetSlotId?)` / `importFromJson(rawJson, targetSlotId?)`：
     - 登录页（`screen === 'create'`）：优先写入 `targetSlotId ?? firstEmptySlot`；4 槽全满且未传 `targetSlotId` 时返回错误提示并由 UI 展示覆槽二次确认。
     - 游戏内（`screen === 'playing'`）：默认写入 `targetSlotId ?? activeSlotId ?? firstEmptySlot`（兼容所有既有游戏内导入单测与 `viewport-smoke`）。
5. **登录页分流防闪烁与「更多」零滚动约束**：
   - `CharacterCreateView` 新增可选 `booted = true`（`App.tsx` 传入 `s.booted`），`!booted` 仅显示轻量载入态；`booted` 后以 `const [creatingNew, setCreatingNew] = useState(false)` 派生视图（`validSaves.length > 0 && !creatingNew` -> 选档 Hub；否则 -> 新建表单）。
   - `validSaves` 按 `Date.parse(savedAt)` 降序排列（同值按 `ALL_SAVE_SLOT_IDS` 顺序），首位为「继续江湖」主卡。
   - 游戏内「更多」页底部新增 `切换角色（返回登录页）`（`data-testid="more-switch-character-btn"`，样式用全宽药丸/柔卡按钮，**不加 `.more-nav-item` 类**），严格保持 `viewport-smoke.mjs` 的 `menuCount === 4` 与 `zeroVerticalScroll === true`（实测 `overlay-sheet-more` 剩余高度约 `138px`，新增 `44px+8px` 按钮后仍留约 `86px` 富余）。

---

## 五、包体红线与量化字节瘦身方案（关键约束）

### 5.1 基线与毛增量测算（一手实测）

- **当前基线（`v1.0.5 @ 9449041`，Node `zlib(9)`）**：
  - `assets/index-*.js`：`178,970 B`（raw `507,061 B`）
  - `assets/index-*.css`：`4,207 B`（raw `18,777 B`）
  - **合计 `code_gzip9 = 183,177 B`**
- **硬上限（`scripts/check-pwa-artifacts.mjs:14`）**：`< 184,320 B`（`180 KiB`）
- **当前可用余量**：仅 **`1,143 B`**
- **`R1 ~ R6` 预估毛增量（未瘦身前）**：
  - Wave 1（`combat.ts` + `queries.ts`）：`+120 ~ +180 B`
  - Wave 2（`R1` UI + `R2` CSS + `R3` UI + `R4` 共享更新条 + `R5` 选档/新建双视图 + `R6` 独立槽位/`deleteSlot`/满槽确认/切换角色）：`+1,215 ~ +1,720 B`
  - **合计毛增量**：**`+1,335 ~ +1,900 B`**（不瘦身将突破 `184,320 B` 硬红线约 `+200 ~ +750 B`！）

### 5.2 分阶段硬预算护栏

| 阶段 | `code_gzip9` 硬护栏 | 目标值 | 距离 `184,320 B` 硬顶余量 |
| :--- | :---: | :---: | :---: |
| 基线（`v1.0.5`） | `183,177 B` | — | `1,143 B` |
| Wave 1 完成（引擎） | `<= 183,350 B` | `<= 183,300 B` | `>= 970 B` |
| Wave 2 完成（前端 + 瘦身） | **`<= 183,500 B`** | **`<= 183,200 B`** | **`>= 820 B`（目标 `>= 1,120 B`）** |
| Wave 3 封版（升版 `1.0.6`） | **`< 184,320 B`**（门禁必过） | **`<= 183,500 B`** | **`>= 820 B`** |

### 5.3 五项可落地、零行为回归的量化瘦身策略（合计预计回收 `1,400 ~ 2,100 B` gz9）

全部采用**纯粹结构去重与公共原语收敛**，**严禁**修改 `vite.config.ts` React 裁剪表、**严禁**剥离 `data-testid`、**严禁**删除 `UiPreferences` schema 字段或弱化任何数据校验：

1. **`S1`（预计 `-350 ~ -500 B` gz9）**：高重复 JSX 容器/标签收敛。
   - 一手审计显示 `PureTextOverlaySheet.tsx`（`62.7 KB`）尚存 `75` 处原始 `<div className=...>` + `36` 处原始 `<span className=...>`，`ContextQuickTextRow.tsx`（`48.6 KB`）尚存 `44` 处 raw `<div>` + `29` 处 raw `<span>`，`CharacterCreateView.tsx`（`9.3 KB`）尚存 `17` 处 raw `<div>`。
   - 复用已有 `dv` / `cb` / `pb` / `ib` 并在 `CyclingTextControl.tsx` 增加极简 `sp(className, children, testId?, key?)` 辅助函数，统一替换高频重复标签。
2. **`S2`（预计 `-250 ~ -400 B` gz9）**：彻底消除登录页与游戏内「更多/存档」三块重复代码。
   - 共用 `VersionUpdateBar`（登录页 + 更多页，0 逻辑复制）；
   - 共用 `Wxm1ImportBox`（登录页导入 + 存档页导入，消除 `CharacterCreateView.tsx:236-259` 与 `PureTextOverlaySheet.tsx:1429-1459` 整块重复）；
   - 共用槽位摘要行格式化辅助（登录页角色卡 + 存档页槽位卡共享姓名/门派/境界/地点与异常态渲染）。
3. **`S3`（预计 `-350 ~ -550 B` gz9）**：`gameStore.ts`（`59.2 KB`）与 `PureTextOverlaySheet.tsx` 分支去重。
   - `gameStore.ts` 抽取统一 `resolveWriteSlot` / `flushPendingSaveNow` / `commitSlotWrite`，合并 `startNewGame` / `saveToManualSlot` / `importFromWxm1` / `importFromJson` 重复的写盘与异常回执路径；
   - `PureTextOverlaySheet.tsx` 移除对必选 `GameStoreState` 方法的冗余防御性三元/可选链分支（先核对 `update-check.test.tsx` mockStore 补齐必要方法），并将重复的 inline `style={{ marginTop / marginBottom }}`（Terser 无法混淆对象属性名）替换为既有 CSS 间距规则。
4. **`S4`（预计 `-150 ~ -250 B` gz9）**：`PureTextOverlaySheet.tsx` 内部子页结构压缩。
   - 提取轻量子卡片与操作按钮组辅助函数（覆盖 `skills` / `inventory` / `journal` / `settings` / `ending` 高频重复段），不改变任何 DOM 文本、语义与 `data-testid`。
5. **`S5`（预计 `-100 ~ -200 B` gz9）**：`storage.ts` 与 `tokens.css` 紧凑化。
   - `storage.ts` 复用 `runTx` 与 `wallMeta` 辅助，精简 `deleteSlot`/`saveSlot` 共享校验；
   - `tokens.css` 复用 `.soft-card`、`.row-between`、`.inline-row`、`.primary-ink-btn`、`.chrome-action-btn.is-pill`，将 `v1.0.6` 新增 CSS 严格控制在 `<= +80 B` gz9 以内（总 CSS `<= 4,300 B`）。
- **兜底备选（仅当 `S1 ~ S5` 后仍超过 `183,500 B` 时启用）**：清理 `PureTextScrollStage.tsx` / `ContextQuickTextRow.tsx` 内部冗余中间变量与重复条件表达式（保持 `PureTextScrollStageProps` 签名 100% 向后兼容，避免改动 8 处直接单测调用）。

---

## 六、Wave 1 / Wave 2 / Wave 3 严格拆分与文件边界

### Wave 1：引擎文案与绝招引导单真源（`R1` 引擎侧 + `R3` 引擎侧）
- **允许改动文件（白名单）**：
  - `packages/engine/src/combat.ts`（`R1` `resolveCombatSpecialInPlace` 5 类白话引导 + `R3` 统一 `武功进度（免耗潜能）：`）
  - `packages/engine/src/queries.ts`（`R1` `selectCombatTextDeck` 将 `内力需${move.fp_cost}` 改为 `内力${state.player.fp}/${move.fp_cost}`）
  - `packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts`（核查并补充 `武功进度（免耗潜能）：` 断言）
  - `packages/engine/tests/v106-special-guidance-and-progress-copy.test.ts`（新增专项单测，覆盖 `R1` 全部 7 种拒招情境 + `R3` 全档位/突破/触上限/溢出文案）
- **禁止改动**：`apps/**`、`content/**`、`packages/content-schema/**`、`packages/engine/src/save.ts`、其余引擎数值文件、`package.json`。
- **Wave 1 门禁**：`typecheck` + `lint` + `-r test` + `content:balance-check`（514 场零漂移）+ `build:pwa` 实测 `code_gzip9 <= 183,350 B` + PM 复核签收。

### Wave 2：前端全量 `R1 ~ R6` + 包体瘦身 + 实机截图验收
- **允许改动文件（白名单）**：
  - `apps/mobile-web/src/platform/storage.ts`（`deleteSlot`、`SLOT_DISPLAY_LABELS`、`listSlots` 填 `sectName`、`future_locked` 删档保护）
  - `apps/mobile-web/src/store/gameStore.ts`（`activeSlotId`、按槽 `wallIdle`、`R6-INV-1/2/3`、`deleteSlot`、`returnToCreateScreen` 安全落盘、`!res.accepted` 零写盘且退出 `isReviewing`）
  - `apps/mobile-web/src/App.tsx`（向 `CharacterCreateView` 传递 `booted`、`onDeleteSlot` 等必要回调）
  - `apps/mobile-web/src/ui/CharacterCreateView.tsx`（`R4` 挂共享 `VersionUpdateBar` + `R5` 选档/新建分流 + `R6` 多角色切换/删档/空槽新建/满槽覆写确认/导入空槽或覆槽）
  - `apps/mobile-web/src/ui/PureTextStatusHeader.tsx`（`R1` 战中有绝招时显示 `内 0/0`）
  - `apps/mobile-web/src/ui/ContextQuickTextRow.tsx`（`R1` 删 `内需`、`aria-disabled` 可点引导、`战斗说明` 顶部用法行 + `R3` NPC 切磋提示同步 + `S1` 瘦身）
  - `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx`（`R3` 玩法指南同步 + `R4` 复用 `VersionUpdateBar` + `R6` 「更多」底 `切换角色` 按钮与「存档」页当前档标记/切档/覆写/删档 + `S1/S2/S3/S4` 瘦身）
  - `apps/mobile-web/src/ui/CyclingTextControl.tsx`（可选加极简 `sp` 辅助与导出共享 `VersionUpdateBar` / `Wxm1ImportBox`，或拆独立轻量 `ui/VersionUpdateBar.tsx`）
  - `apps/mobile-web/src/styles/tokens.css`（`R2` 纸墨绝招样式 + `R5/R6` 轻量卡片间距）
  - **需同步调整的既有测试**（精确清单）：
    1. `apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx`（L197/215/217/219 `toBeDisabled()` -> `aria-disabled="true"`；L220 `内需42` -> `内力38/42`）
    2. `apps/mobile-web/tests/v104-minimal-skills-and-combat-ux.test.tsx`（L251/260 `招式熟练` -> `武功进度（免耗潜能）`）
    3. `apps/mobile-web/tests/v012-ux-idle-help.test.tsx`（L266-317 适配 `R5` 有档先见 Hub 再点 `+ 新建侠客` 及 `档位1`/`档位2` 文案）
    4. `apps/mobile-web/tests/v102-first-principles-ux.test.tsx`（若调整 L305 存档页返回登录页文案则同步断言）
    5. `apps/mobile-web/tests/update-check.test.tsx`（补充登录页挂载 `VersionUpdateBar` 验证；若 `PureTextOverlaySheet` 引用 `s.activeSlotId` / `s.deleteSlot` 则同步补齐 mockStore 字段）
  - **新增专项测试**：`apps/mobile-web/tests/v106-entry-slots-and-special-ux.test.tsx`（完整覆盖 `R1 ~ R6` 交互、多角色不互盖、独立离线挂机、4 槽满覆写二次确认、旧档 `auto`/`slot_1` 兼容、`future_locked` 防护、登录页更新检测）。
- **禁止改动**：`packages/**`、`content/**`、`scripts/**`、`vite.config.ts`、`package.json`、`CHANGELOG.md`。
- **Wave 2 门禁与实拍截图要求**：
  - 全量 `typecheck` / `lint` / `-r test` / `check:cleanroom` / `check:zero-graphics` / `build:pwa` / `build:cap` / `check:pwa-artifacts -- --all`（**`code_gzip9 <= 183,500 B`**）/ `test:viewport` 全绿；
  - 产出 **6 张 `360x780 @ 2x` 真机视口实拍截图**交 PM 与 CR 高清目检：
    1. `v106-1-entry-hub-multi-saves.png`（有 2+ 角色时的选档/继续江湖页：主卡「继续江湖」、无摊开捏人表单、`+ 新建侠客`、`导入存档码`、底部版本+`检查更新`）
    2. `v106-2-entry-create-with-back.png`（点 `+ 新建侠客` 后的新建页：顶栏 `← 返回选档`、底部版本+`检查更新`；以及 0 档首屏不超 `780px`）
    3. `v106-3-combat-single-special-zero-fp.png`（图 2 同款场景：`流云疾刺` + `maxfp=0`，顶栏显 `内 0/0`，单绝招纸墨风居中无空洞显示 `内力0/20`）
    4. `v106-4-combat-disabled-special-guide.png`（点击灰色 `流云疾刺` 后战局舞台弹出一步引导 + `战斗说明` 顶部用法行）
    5. `v106-5-post-combat-progress-copy.png`（图 1 同款战后结算：`武功进度（免耗潜能）：清风剑法 +…`）
    6. `v106-6-more-switch-and-save-slots.png`（游戏内「更多」含 `切换角色（返回登录页）` 零滚屏 + 「存档」页 4 档位独立标识与删档/覆写保护）

### Wave 3：升版 `1.0.6`、变更日志与发布终验
- 5 份 `package.json` 升版 `1.0.6` + `packages/engine/src/save.ts` `ENGINE_VERSION = '1.0.6'` + 3 处引擎版本单测更新 + `CHANGELOG.md` + 11 项全量 WSL 门禁 + PM 终验签收。

---

## 七、防偏离与高发风险预警台账

1. **`viewport-smoke.mjs` 四大刚性断言不可破坏**：
   - 0 档启动 `start-game-btn` 必须立即可见且 `bottom <= 780`（`viewport-smoke.mjs:448-461`）；
   - 探索态 `maxfp === 0` 顶栏仍禁显 `内 0/0`（`viewport-smoke.mjs:503`），仅**战斗态且存在绝招**时显示 `内 0/0`；
   - `overlay-sheet-more` 必须维持 `menuCount === 4`（`.more-nav-item` 数量）与 `zeroVerticalScroll === true`（`viewport-smoke.mjs:782-799`）；
   - 战斗顶栏严格 `90..94px`（`92px`），按钮 `minHeight >= 44`（`viewport-smoke.mjs:903-912`）。
2. **`boot()` 异步首帧表单闪烁**：`App.tsx` 初次渲染时 `booted === false`，`CharacterCreateView` 须等待 `booted === true` 再决定渲染 Hub 还是新建表单，防止有存档玩家冷启闪过捏人页。
3. **快速切角色/删档竞态串槽（`R6-INV-1`）**：必须先取消并 flush 挂起的 `saveDebounceTimer` 再修改 `activeSlotId`，且 `persistAutoSave` 按值捕获槽位 ID。
4. **覆槽后 `wallIdle` 历史游标污染（`R6-INV-2`）**：覆写/新建/导入/删档 `slotId` 时必须同步清理 `localStorage[wallMetaKeyForSlot(slotId)]`，避免前任角色的高 `eventSeq` 被新角色误继承。
5. **高版本只读锁（`future_locked`）贯穿全部入口**：不仅 `saveSlot` 拦截，新建满槽覆写、登录页导入覆写、`deleteSlot` 均须禁止覆写或删除 `future_locked` 槽位。
6. **避免盲目修改 `PureTextScrollStageProps`**：全仓测试有 `8` 处直接渲染 `<PureTextScrollStage ... />`，瘦身应聚焦 `PureTextOverlaySheet`、`ContextQuickTextRow`、`CharacterCreateView`、`gameStore` 与共享组件，避免引发无谓的大面积测试返工。
7. **绝招按钮 `onContextMenu` 与可点引导兼容**：改为 `aria-disabled="true"` 后，左键/单击触发一步引导提示，右键/长按仍可正常唤起 `combat-help-drawer`，两者互不冲突。
8. **杜绝过度设计**：不新增云同步、不新增第 5+ 动态无限槽位（维持 4 独立角色档位以保证 IndexedDB 轻量与 UI 零滚屏）、不改 `SaveEnvelope v1` schema 版本号。
