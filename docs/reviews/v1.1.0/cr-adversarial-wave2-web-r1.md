# `wuxia-mud` `v1.1.0` Wave 2 前端独立对抗式交叉 CR 报告（Round 1 · CR #3）

- **审查员**：`pm-checker`（独立对抗式边界复查与测试覆盖度审计员，`Gemini Carbon (High)`）
- **审查对象**：`#874`（`ui-v1011-dev` 在 `apps/mobile-web/{src,tests}/**` 的全部 22 文件改动）+ 5 张 `360×780 @ 2x` 真机截图（`v110-1..5.png`）
- **对照基线**：`docs/reviews/v1.0.11/v1011-requirements-spec.md`（支柱 2/3/4）、`#861`（门派武功在场请教与防劈字）、`#866`（16 项前端深度真 BUG）、`packages/engine/src/{protocol-types,save,queries}.ts` 跨模块契约
- **隔离与卫生核验**：审查全程严格只读业务源码/测试、未执行任何 workspace `pnpm` 命令；一手扫描 `apps/mobile-web/{src,tests}` 共 41 个文件确认 `BOM = 0`、`CRLF = 0`、`any = 0`、`Emoji = 0`、禁词（`心法/周天/内需/免耗潜能/停手`）`= 0`、公共 `data-testid` 与 `.span-*` 跨包语义类名 `0` 破坏。
- **本轮结论**：**`FAIL`（发现 `2×P0` 存档失明/反覆写丢档真缺陷 + `5×P1` 运行态/360×780 溢屏/跨模块边界缺陷 + `2×P2` 体验与截图缺口 + `6` 组高风险漏测/伪测项，退回定向修复并补齐真回归断言后复审）**

---

## 一、P0 阻断级缺陷（静默丢档失明 / 多标签防抖反覆写新档）

### 1. `[ADV-W2-P0-01]` `#866 P0-1` 写盘失败告警属“假修复”：游玩态（`screen === 'playing'`）下 `noticeBanner` 无任何可见渲染出口，且打开浮层瞬间被 `setActiveOverlay` 清零
- **位置**：
  - `apps/mobile-web/src/store/gameStore.ts:648-655`（`enqueueSlotWrite`）
  - `apps/mobile-web/src/store/gameStore.ts:1294-1298`（`setActiveOverlay`）
  - `apps/mobile-web/src/App.tsx:96-143`
  - `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:187`
- **一手复现与根因**：
  1. `enqueueSlotWrite`（`gameStore.ts:653`）捕获 IndexedDB 写入异常后仅执行 `set({ noticeBanner: '本地存档写入失败，建议导出存档码备份。' })`（同理 `settleIdle` `:1192` 时间回拨提示、`abortIfStaleTab` `:693` 多标签冲突提示）。
  2. 全仓扫描 `noticeBanner` 仅两处消费：`CharacterCreateView.tsx:164`（仅 `!isPlaying` 登录页渲染）与 `PureTextOverlaySheet.tsx:187`（仅 `ov !== null` 浮层打开时渲染）。玩家在探索、对话、战斗、NPC 抽屉、休整抽屉（占游玩时长 95%+）期间，屏幕上 **0 个组件渲染 `noticeBanner`**，写盘连续失败完全不可见。
  3. 更致命的是：一旦玩家点击底部任意页签（`人物 / 武学 / 行囊 / 更多`）打开 `PureTextOverlaySheet`，`gameStore.ts:1297` `setActiveOverlay(tab)` 立即执行 `set({ noticeBanner: null, activeOverlay: tab, ...CLEAR_OVERLAY_CHROME })`，**在浮层首帧渲染前就把 `noticeBanner` 抹为 `null`**！导致游玩态下 IDB 断连/配额满告警在全生命周期 100% 永不可见。
  4. **漏测成因**：`v110-ui-stability-and-continuous-spar.test.tsx:605-612` 仅在 `boot()` 阶段 mock 了 `listSlots` 并断言 `store.getState().noticeBanner`，完全未测游玩态 `saveSlot` 失败时的真实 DOM 可见性。
- **最小修复方案（~+22 B gzip）**：
  - `enqueueSlotWrite` 写盘失败时，除设置持久化告警状态外，在游玩态同步向 `blocks` 推入带固定 `replaceKey: 'save_err_notice'` 的 `warning` 系统提示块（或顶栏轻量状态条），且 `setActiveOverlay(tab !== null)` 打开浮层时不清空未消费的错误 `noticeBanner`（改在 `tab === null` 关闭浮层或下次 `writeSlot` 成功后自动清除）。

### 2. `[ADV-W2-P0-02]` 多标签页防冲突 `abortIfStaleTab` 反杀新存档：旧标签未刷新的 300ms `pendingDebouncedSave` 在 `loadSlot` 首行先把其他标签页的新档覆盖销毁
- **位置**：
  - `apps/mobile-web/src/store/gameStore.ts:657-666`（`flushPendingSaveNow`）
  - `apps/mobile-web/src/store/gameStore.ts:688-697`（`abortIfStaleTab`）
  - `apps/mobile-web/src/store/gameStore.ts:1208-1210`（`loadSlot`）
- **一手复现与根因**：
  1. 标签页 A（`eventSeq = 10`）调整加力（`SET_FP_PLUS`，走 `debounceSave: true`），`persistAutoSave` 登记 `pendingDebouncedSave = ['auto', state11, meta11]` 并启动 300ms 定时器（此时尚未写入 IDB）。
  2. 300ms 内，标签页 B 推进游玩至 `eventSeq = 25`，成功写入 IDB 并更新 `localStorage`（`tabId = TabB, eventSeq = 25`）。
  3. 标签页 A 触发任意指令 / `settleIdle` / `launchSparBout` -> `abortIfStaleTab(state11)` 判定本页已过期（`local.tabId !== tabId && 25 > 11`），调用 `void withSlotOp(() => loadSlot(slotId))`（`:694`）意图从 IDB 同步标签页 B 的最新进度。
  4. 然而 `loadSlot` 第 1 行（`:1209`）无条件执行 **`await flushPendingSaveNow()`**！`flushPendingSaveNow` 立即把标签页 A 过时的 `pendingDebouncedSave`（`state11`）刷入 IDB，**直接覆盖并销毁标签页 B 的 `eventSeq = 25` 新档**，随后 `adapter.loadSlot` 读回的只剩旧档 `state11`！
- **最小修复方案（~+8 B gzip）**：
  - 在 `abortIfStaleTab`（`:691`）确认本标签过期时，先作废本标签挂起的陈旧槽位防抖写盘：`saveDebounceTimer = clrTimer(saveDebounceTimer); pendingDebouncedSave = null;`，再调用 `loadSlot(slotId)`。

---

## 二、P1 功能与边界缺陷（360×780 视口裁切 / IDB 死句柄残留 / 连磋丢战报 / 门派请教断链）

### 3. `[ADV-W2-P1-01]` `360×780` 战斗中展开「说明」（`combat-help-drawer`）导致底部指令区溢屏被腰斩，`出招/吸气/自动/逃跑` 完全掉出屏幕外
- **位置**：
  - `apps/mobile-web/src/ui/ContextQuickTextRow.tsx:252-395`（对比探索态 `:897`）
  - `apps/mobile-web/src/styles/tokens.css:82-97, 210`
  - **真机截图实锤**：`v110-3-combat-stun-injured-symmetry.png` 底部边缘（绝招按钮被水平切成半截，下方两排主战按钮完全消失）
- **一手复现与根因**：
  - 探索态展开 `quick-npc-sheet` 或 `quick-cultivate-drawer` 时（`:897`），代码隐藏了 `.context-dock`，抽屉贴底零溢屏。
  - 战斗态展开 `combat-help-drawer`（`max-height: 410px`）时，下方仍同时渲染完整 `<section class="cdk" data-testid="combat-command-deck">`（含绝招网格与两排操作钮约 `180~200px`）。加上顶栏对战双卡（含状态药丸约 `290px`），总高度达 `880~900px > 780px`：主舞台 `.sst` 被挤为 `0px`，`.ash`（`overflow: hidden`）将底栏直接截断在视口外。
- **最小修复方案（~+6 B gzip）**：
  - 战斗子抽屉（至少 `qk === 'combat_help'`，或统一 `qk === 'combat_help' || qk === 'combat_items' || qk === 'combat_switch'`）打开时暂隐下方 `<section className="cdk">`（点抽屉 `收起` 或顶栏 `说明` 即恢复指令区，与探索抽屉交互一致且彻底杜绝 780px 溢屏）；或对 `.sth.is-combat ~ .qd-box` 限高 `max-height: 220px`。

### 4. `[ADV-W2-P1-02]` `storage.ts` `openDb` 遇同步拒绝/同步 `SecurityError` 时 `c[1] ??= new Promise(...)` 仍永久缓存 Rejected Promise，且 `runTx` 遇 closing 态 `InvalidStateError` 未清缓存
- **位置**：`apps/mobile-web/src/platform/storage.ts:154-199`
- **一手复现与根因**：
  1. `openDb` 写为 `return (c[1] ??= new Promise((resolve, reject) => { if (typeof indexedDB === 'undefined') { c[1] = null; return reject(...); } const req = indexedDB.open(c[0], 1); ... }))`。`new Promise` 构造器回调**同步执行完毕后**才将返回的 Rejected Promise 赋给 `c[1]`：当 `indexedDB === undefined` 或受限 WebView / 严格隐私模式中 `indexedDB.open()` 同步抛 `SecurityError` 时，`req.onerror` 不会触发，`c[1]` 被永久赋为 Rejected Promise。
  2. 移动端后台回收 IDB 连接时，在 `db.onclose` 触发前调用 `db.transaction()` 会同步抛 `InvalidStateError`；`runTx`（`:186-190`）未在 `db.transaction` 抛错时清 `c[1] = null`，若宿主未触发 `onclose` 则无法自愈重连。
- **最小修复方案（~+14 B gzip）**：
  - `openDb` 对新建 Promise 链尾统一附加 `.catch((e) => { c[1] = null; throw e; })`；`runTx` 对 `db.transaction(stores, mode)` 用 `try/catch` 捕获同步异常并置 `c[1] = null` 后重抛。

### 5. `[ADV-W2-P1-03]` 连磋场间衔接态点击舞台出口/人物或派发手动战斗指令时，`dispatchCmd` 直接置 `sparRun = null` 吞掉累计战报；无参 `stopAutoCombat()` 遗留僵尸 `sparRun`
- **位置**：`apps/mobile-web/src/store/gameStore.ts:961-967, 1271`（对照规格书 `§5.6 #3`）
- **一手复现与根因**：
  1. 连磋场间 450~600ms 暂停窗口内 `isCombatDisplayActive === false`，探索舞台内联方向链接（`MOVE`）与人物链接（`INTERACT_NPC` / `TALK_NPC`）处于可点态。若玩家在已完成 `3/5` 场时点内联出口切房或触发手动指令，`dispatchCmd` `:961-967` 直接执行 `clearSparState(); set({ sparRun: null })` 而**未调用 `stopSpar()`**，导致最终累计战报未收束输出，且切房立刻冲掉原 `continuous_spar_progress` 块，累计战果统计丢失。
  2. 公共接口 `stopAutoCombat: (r?: string) => stopAutoCombatInternal(r, Boolean(r))`（`:1271`）在无参调用时，`stopAutoCombatInternal` 因 `reason` 为空跳过 `if (reason && cur.sparRun) return stopSpar(reason)`，导致 `autoCombatActive` 变 `false` 而 `sparRun` 残留非空（顶栏仍挂 `连磋k/N`，底栏却切回普通手操无 `停止连磋` 钮）。
- **最小修复方案（净省 ~12 B gzip）**：
  - `:961-967` 统一收口为 `if (isManualCombat(cmdType) || (cmdType !== 'START_COMBAT' && MOVE_CLOSE_COMMANDS.has(cmdType))) { if (get().sparRun) stopSpar('手动操作'); else stopAutoCombatInternal(); }`；`:1271` `stopAutoCombat` 在 `get().sparRun` 非空时转调 `stopSpar(r)`。

### 6. `[ADV-W2-P1-04]` `#861` 门派外功高于基本功（`已追平`）且当前不可直点 `请教` 时（离房 / 缺潜能 / 缺经验 / 达师父上限），卡片完全吞掉师父去向与请教受阻原因
- **位置**：`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:465-469`（联动 `packages/engine/src/queries.ts:1141-1147`）
- **一手复现与根因**：
  - 玩家按「向师父请教不卡基本功」将 `初雪十三式` 学至 `123级`（高于 `基本剑法 110级`），引擎固定给出 `hardBlockedReason = '已追平【基本剑法】（110级），请先升基本剑法'`。
  - 只要 `canLearn === false`（例如玩家走出师父房间、潜能用尽归 0、实战经验不够下一级、或已学至该师父 `180级` 传授上限），右侧 `请教` 按钮隐藏，左侧 `:465-469` 仅渲染 `自练：已追平【基本剑法】（110级），请先升基本剑法`，**完全丢弃了 `sk.teacherHint`（`找寒梅雪庭·凌霜教习` / `缺潜能` / `需经验 X` / `师父已倾囊`）**，误导玩家以为师父请教同样被基本功锁死。
- **最小修复方案（~+18 B gzip，100% 兼容 `v104:93` 与 `v110:101`）**：
  - 在 `PureTextOverlaySheet.tsx:468`，当 `sk.allowPractice && sk.hardBlockedReason.startsWith('已追平') && !canLearn && sk.teacherHint` 时，追加 ` · 请教：${fmtTeacherShort(sk.teacherHint)}`。

### 7. `[ADV-W2-P1-05]` 回看模式（`isReviewing === true`）下开关底部页签浮层，`display: none` 导致真实浏览器 `scrollTop` 归零跳回历史最顶端；`returnToCreateScreen` 未走 `withSlotOp` 互斥
- **位置**：
  - `apps/mobile-web/src/ui/PureTextScrollStage.tsx:81-91, 184`
  - `apps/mobile-web/src/store/gameStore.ts:1262-1267`
- **一手复现与根因**：
  1. 长文本舞台上滑回看（如 `scrollHeight = 1400, clientHeight = 500, scrollTop = 700, isReviewing = true`）时点底栏切去「武学/人物」再点「返回」：浮层打开期间 `<main class="sst">` 被设 `display: none`（`:184`），Chromium/WebKit 原生将 `display: none` 元素 `scrollTop` 归零；关闭浮层后 `1400 - 0 - 500 = 900 > 48`，既不解除回看也不恢复 `t[0] (700)`，阅读位置直接丢失跳到最顶部。
  2. `returnToCreateScreen()`（`gameStore.ts:1262`）未受 `slotOpBusy` / `withSlotOp` 保护：在「存档」页点「切换」槽位（IDB 异步读盘中）紧接着点「返回首页」，两个异步流程竞态覆写 `screen` 与 `activeSlotId`。
- **最小修复方案（~+16 B gzip）**：
  - `PureTextScrollStage.tsx` 记录 `wasHidden`（或复用 `t` 槽位），当 `hidden` 由 `true -> false` 且 `isReviewing` 为真时执行 `el.scrollTop = t[0]`；`returnToCreateScreen` 接入 `if (slotOpBusy) return;` / `withSlotOp`。

---

## 三、P2 细节体验与真机截图验收缺口

### 8. `[ADV-W2-P2-01]` 武学页「学识与被动」对已读秘籍习得的被动武学（如凌雪弟子已学 `驻颜清心录 40级`）在右列硬塞跨门派条件 `需拜入【花间阁】；…`，360px 挤压左列折行且触屏无法查看 `title`
- **位置**：`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:504-512`（实锤见 `v110-5-skills-sticky-header-and-passive.png` 底行）
- **最小修复方案（~+10 B gzip）**：`sk.slotCategory === 'knowledge'` 且无在场可学师父时，若非 `缺潜能 / 需银两 / 已满级` 等通用短原因（如跨门派条件受阻），简显 `秘籍研习` 或允许合理缩略，避免右列 `120px` `.nowrap` 把左列 `驻颜清心录 40级 · 进度 0/1681` 挤断成两行。

### 9. `[ADV-W2-P2-02]` 真机截图 `v110-3` 与 `v110-5` 未完整覆盖规格书 `§7` 必验要素
- `v110-3` 因 `[ADV-W2-P1-01]` 抽屉溢屏，未能同框展示禁用 `吸气/逃跑` 的 `aria-disabled` 态；
- `v110-5` 滚动跳过了门派外功卡片（如 `初雪十三式`），未同框实证 `#861`（`自练：已追平…` + 右侧可点 `请教` + `[已装配]` 不劈字）。修复上述问题后需重拍这两张截图核验。

---

## 四、测试真实性与覆盖度审计清单（`v110-ui-stability-and-continuous-spar.test.tsx` 必补项）

逐项对照规格书 `§5.7`、`#861` 与 `#866`（16 项），当前新增单测（7 个 `it`）存在以下 **6 组高风险漏测 / 浅层 mock 盲区**，必须在返修时补齐真触发失败模式的回归断言：

| 编号 | 漏测 / 伪测项 | 现状诊断 | 必须补齐的真回归断言 |
| --- | --- | --- | --- |
| `TEST-GAP-01` | `#866 P0-1` IDB 断连自愈与写盘失败可见告警 | `:607` 仅 `spyOn(adapter, 'listSlots')` 测了 `boot()`，0 覆盖 `openDb` 重连与游玩态 `saveSlot` 失败 UI 告警 | ① 模拟 `db.onclose` / `open` 失败后再次读写自愈成功；② 游玩态 `saveSlot` reject 时渲染出玩家可见的 DOM 告警文本（验证 `ADV-W2-P0-01`）。 |
| `TEST-GAP-02` | `#866 P0-3` / `P0-4` 离页自动刷盘、跨标签防抖不反覆写、删档不复活 | `:616` 仅直接调 `flushPendingSaveNow()`；`:681` 仅测双调 `startNewGame` | ① `<App />` 在 300ms 防抖期内派发 `visibilitychange(hidden)` / `pagehide` 自动刷盘 `SET_FP_PLUS` 与 `prefs`；② `abortIfStaleTab` 挂着 `pendingDebouncedSave` 时绝不覆写他页新档（验证 `ADV-W2-P0-02`）；③ `deleteSlot(activeSlot)` 不被队列复活。 |
| `TEST-GAP-03` | 支柱 4 连磋默认 `'beat'` 动画节拍态 + 场间点停 + 其余 5 类停机边界 | `:461, :578` 全部强制 `combatSpeed: 'instant'`，0 覆盖默认 `'beat'` 终拍衔接与场间 `combat-spar-between-bar` 点停 | ① 默认 `'beat'` 速度下终拍 `pendingSparAdvance` 推进下场 + 终拍中点 `combat-finishing-deck` `停止连磋` 刹停出战报；② 场间 `combat-spar-between-bar` 点 `停止连磋` 收束战报（规格 `§5.7 #4`）；③ 场间点 `MOVE` / 触发 `soft_pause` / 开浮层均保留累计战报停机（验证 `ADV-W2-P1-03`）。 |
| `TEST-GAP-04` | `#861` 门派武功在场 `请教` 其余两分支与离场回退 | `:98-115` 仅测了 `hardBlockedReason` 单一分支 | 补测 `!hardBlockedReason && canPractice`（左 `免费自练` + 右 `请教` 同屏）、`!hardBlockedReason && !canPractice`（左受阻/`耗潜能练` + 右 `请教` 同屏），以及 `已追平` 且 `!canLearn` 时显示请教提示（验证 `ADV-W2-P1-04`）。 |
| `TEST-GAP-05` | 支柱 3 `P3-06` / `P3-07` / `P3-10` 动态播放与回放契约 | 0 单测断言 | 补测 `'beat'` 速度下非多拍 `frameSnapshot`（吸气/毒发）实时更新顶栏血内、终拍期 `pMeta.enemyRealm` 冻结防剧透 + `combat_help` 读 `pFrame`、动态悬赏 NPC 回放标题正常解析。 |
| `TEST-GAP-06` | `#866 P1-5 / P1-7 / P2-4④` 子行折行、2MB 文件拦截与真实 `popstate` | `:143` 仅测了 `Escape` 键，未触发 `PopStateEvent('popstate')` | 补测 ① `TextBlockView` >14 字含 `（` 子行不套 `.nowrap`；② `import-json-input` >2MB 文件拦截且 `input.value` 清空；③ 真实派发 `PopStateEvent('popstate')` 验证「更多」二级页退回「更多」及登录页「玩法指南」退回。 |

---

## 五、跨模块契约与前端安全瘦身建议（配合 `< 184,320 B` 红线）

### 5.1 跨模块契约与存档向后兼容核验（已通过项）
- **`SaveEnvelope v1` / `WXM1` 100% 向后兼容**：一手核验 `ContinuousSparRun`（`sparRun`）完全驻留 `gameStore` 内存态，`RESET_PLAY_SESSION`、`enterPlayingWithState`、`returnToCreateScreen`、`deleteSlot` 均归零，零写入 `GameState` 或 `SaveEnvelope`；网页战中刷新后按单场普通切磋 `续战：<NPC>（第N合）。` 安全恢复，无死锁。
- **Wave 1 引擎接口契约对齐**：`STUDY_MANUAL` `{ itemId, skillId, mode }`、`selectRestMenuPreview(state, registry, liveOverrides)`、`shop.buyItems[].canBuyFive`、`resolveCombatNpc` 类型与运行态语义完全匹配。

### 5.2 前端 `apps/mobile-web/src/**` 可安全再释放 `~110 ~ 160 B` gzip 的纯等价去重项
当前合并前前端 `code_gzip9 = 185,977 B`（超 `+1,657 B`），除等待 Wave 2.5 引擎瘦身外，前端自身可零风险顺手再省 `~110 ~ 160 B` gzip（足以完全抵消本报告全部 P0/P1 修复的 `~+68 B` 增量并净省 `~60+ B`）：
1. **删除 `ContextQuickTextRow.tsx:524-533` 手写 10 行加力 4 档吸附循环，直接复用引擎 `buildEnergyPlusCycle`**（**约省 `50~60 B` gzip**，消除战内/战外加力双轨代码）。
2. **`gameStore.ts:961-967` 与 `:1271` 统一收口调用 `stopSpar`**（**净省 `~12 B` gzip**，同时修复 `ADV-W2-P1-03`）。
3. **`formatIdleRateSummary` 直接接收 `registry.balance.clock` 对象**（消除 `ContextQuickTextRow.tsx:888` 与 `PureTextOverlaySheet.tsx:280` 两处超长参数链重复，**约省 `25 B` gzip**）。
4. **合并 `CharacterCreateView.tsx` 与 `PureTextOverlaySheet.tsx` 重复的槽位确认详情拼装逻辑**（**约省 `25~40 B` gzip**）。
