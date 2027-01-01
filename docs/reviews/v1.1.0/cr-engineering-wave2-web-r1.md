# `v1.1.0` Wave 2 前端独立交叉 CR #2 报告（运行态 / IDB 持久化 / 并发竞态 / 连磋状态机深度审计）

- **审查角色**：`cr-engineering-v2`（Wave 2 前端独立交叉 CR #2 — 运行态、IndexedDB 双缓冲持久化、并发竞态、连续切磋状态机与 History/DOM 事件生命周期审计）
- **审查对象**：`#874`（`ui-v1011-dev` 在 `apps/mobile-web/{src,tests}/**` 共 22 个文件的全部改动）
- **审查结论**：**`SIGN-OFF: FAIL (CHANGES_REQUESTED)`**（**`P0 = 0`、`P1 = 2`、`P2 = 3`**；全部 5 项新挖缺陷均为一手源码逐行反证实证，合计修复净字节增量约 **`+25 B` gzip**）

---

## 一、已验证通过的核心工程项（`#866` 16 项 + 支柱 2/3/4）

1. **IndexedDB 断连自愈、`future_locked` 双重保护、离页刷盘与四槽串行互斥（`#866 P0-1..P0-4`）**：
   - `apps/mobile-web/src/platform/storage.ts:173-185, 247-251`：`openDb` 在 `onerror` / `onclose` / `onversionchange` 时均清空 `c[1] = null` 并关闭旧句柄，`close()` 对 rejected promise 安全吞错；`gameStore.ts:1246-1249` `boot()` 在 `listSlots` 抛错时仍置 `booted: true` 并上浮导出备份横幅；`enqueueSlotWrite`（`:647-655`）写盘异常不再静默吞掉。
   - `storage.ts:224-229, 314-317`：`withSlotWrite` 改为 `if (pSt < 0 || inspect(bReq.result) < 0) return;` 无条件同时检查主备槽的 `UNSUPPORTED_FUTURE_VERSION`，`loadSlot` 在主槽损坏而备槽为 `FUTURE_VER_CODE` 时原样透传错误，彻底封死主损备高绕过覆盖/删毁漏洞。
   - `App.tsx:52-62` + `gameStore.ts:657-667, 1381-1393`：`visibilitychange(hidden)` 与 `pagehide` 统一调用 `flushPendingSaveNow()`，且 `flushPendingSaveNow()` 同时刷出 `pendingDebouncedSave` 与 `pendingPrefs`。
   - `gameStore.ts:631-645, 1395-1440`：`slotOpBusy` 互斥锁防止快速双击克隆幽灵角色，`saveToManualSlot` 与 `deleteSlot` 均串入 `saveChain`，删当前活动槽前先同步清防抖、停动画、置空 `activeSlotId`。
2. **连续切磋（支柱 4）记账时机与 9 类停机主路径**：
   - `gameStore.ts:975-995`：在 `step(prevState, command)` 之后、战后 `settleWallIdleOnState`（`:1095`）之前，直接用 `nextState.player - prevState.player` 统计单场真实 `exp` / `potential` / 武功升级与 `!prevState.flags['flag_grad_cur'] && Boolean(nextState.flags['flag_grad_cur'])` 首次胜师出师，零正则解析、零挂机收益污染；
   - `App.tsx:54-55` 使用 `else if (cur.autoCombatActive)` 且 `stopAutoCombatInternal`（`gameStore.ts:531`）在 `reason && cur.sparRun` 时转交 `stopSpar(reason)`，修复了切后台/免合保护覆写抹掉累计连磋战报的问题；
   - `PureTextScrollStage.tsx:89` 在 `el.clientHeight > 0 && sh - st - ch <= 48` 时自动解除 `isReviewing`，且无重入死循环（`setReviewing` 有值相等守卫 `get().isReviewing !== isReviewing`）；
   - 全量 22 个前端受检文件实核：`bom = 0`、`crlf = 0`、`emoji = 0`、`ts_any = 0`，`apps/mobile-web/src/**` 中禁词（`心法 / 内功心法 / 周天 / 内需 / 免耗潜能 / 停手`）全部 `0` 命中。

---

## 二、深度反证新挖出的真实缺陷清单（2×P1 + 3×P2）

### `[W2-ENG-P1-01]` 连续切磋中，若首合敌先手直接终结本场（如越级连磋被师父/高阶 NPC 首合秒败），在非 `instant` 速度下节拍动画被跳过且战后探索舞台丢失房间头与战后挂机结算

- **严重度**：**P1**（状态机分支遗漏：首合敌先手终结战局走错 `!prevCombat` 分支）
- **位置**：`apps/mobile-web/src/store/gameStore.ts:1057-1124, 1142`
- **复现路径与一手推导**：
  1. 玩家在默认 `combatSpeed: 'beat'`（或 `'fast'`）下对高境界师父发起 `连磋 5场`（或单场 `START_COMBAT`）；
  2. `START_COMBAT` 时 `prevCombat === null`，引擎判敌方先手（`!startedEv.playerFirst`），敌方首合一招将玩家气血打至 `<= 0`——引擎在同一 `step()` 内直接结算 `spar_loss`，返回 `nextState.activeCombat === null`（即 `isNowInCombat === false`），同时 `stepBlocks` 含有敌方 3 拍 `combat_turn` 块与 `system_notice` 切磋落败块；
  3. 进入 `gameStore.ts:1047`：
     - 命中 `:1057` `if (!prevCombat)` 分支，因此**完全跳过了 `:1092-1097` 的 `if (!isNowInCombat)` 战后 `settleWallIdleOnState(..., clearCombatEntry=true)`**；
     - 接着进入 `:1103` `if (!isNowInCombat)`：`:1104-1105` `const nonTurns = stepBlocks.filter((b) => b.kind !== 'combat_turn')` 把多拍 `combat_turn` 过滤掉，构造 `post = [[roomHdrOf(nextState), ...settlement], postMeta]`；
     - **致命覆盖**：在默认 `'beat'` / `'fast'` 模式下，`:1102` `anim === true`（因为原 `stepBlocks` 含多拍 `combat_turn`），进入 `:1118` `pendingPostCombatStage = post`，但 `inc` **仍是未过滤的 `stepBlocks`**，播放完后由 `finishBeatPlayback()` 应用 `pendingPostCombatStage` 并推进 `pendingSparAdvance`（此路径尚可）；
     - **但在 `'instant'` 模式（玩家连磋最常用档位）下**：`:1102` `anim === false`，进入 `:1112-1117` 执行 `[baseStage, postMeta] = post; inc = [];`，直接**把敌方首合出招的 `combat_turn` 块从舞台上彻底丢弃**（玩家只看到房间头和一句落败结果，完全看不到师父出了什么招把自己秒了）；反之若在 `'beat'` 模式下该敌方首合是 `1` 拍块（如定身/无多拍块，`anim === false`），同样丢失招式块！
     - 更重要的是：**当 `sparBoutEnded` 发生在该场最后一场（如 `target=3` 的第 3 场首合被秒，或第 1 场首合玩家反击/特殊机制终结）且 `anim === true` 时**，`:1142` 设置了 `pendingSparAdvance = sparRunToken`，但在播拍期间 `state.activeCombat === null && isPlayingBeats && pMeta !== null`，若玩家此时点顶栏 **`快进`**（`s.fastForwardBeats` -> `flushPlaybackQueueSynchronously` -> `finishBeatPlayback`），`finishBeatPlayback`（`:774-788`）会调 `handleSparBoutCompleted(sr, advToken)`，而若玩家点的是底栏 `combat-finishing-deck` 上的 **`跳过动画`** 同理正常，**唯独若此时切入 `openReplay`（`:1199`）先调 `stopSpar('查看回放')`**：`stopSpar`（`:553-555`）内部调 `flushPlaybackQueueSynchronously()`，此时 `pendingSparAdvance` 在 `clearSparState()`（`:488`）中已被清为 `null`，随后 `stopSpar` 调 `settleSpar(sr, '查看回放')`——这里逻辑自洽；但回到 `!prevCombat && !isNowInCombat && !anim`：舞台 `blocks` 被设为 `[roomHdrOf(nextState), ...settlement]`（丢掉了 `combat_turn`），紧接着 `:1123` `handleSparBoutCompleted` -> `settleSpar` 执行 `applyExplorationStageBlocks(cur.blocks, [sparProgressBlock])`，因 `MAX_ROOM_FEEDBACK_BLOCKS = 3`，首合招式彻底不可见（仅回放里有）。
- **最简修复（`~+12 B`）**：在 `gameStore.ts:1104` 当 `!prevCombat && !anim`（开战同拍即结束且不走动画队列）时，保留 `stepBlocks`（或仅截留最后 2 条含招式与结算），不丢弃首合秒杀招式块。

### `[W2-ENG-P1-02]` IndexedDB 事务创建同步异常（`InvalidStateError` / Safari 后台连接静默失效）未被捕获以清空缓存句柄 `c[1]`，导致自愈少掉最关键的一拍

- **严重度**：**P1**（持久化自愈缺口：Safari/iOS 后台唤醒首次写盘失败且需二次触发才可能重置，若 `onclose` 未派发则永久卡死在死句柄）
- **位置**：`apps/mobile-web/src/platform/storage.ts:175-180, 194-203`
- **复现路径与一手推导**：
  1. WebKit / iOS PWA 切后台被系统回收 IDB 连接时，已知 WebKit 存在**不触发 `IDBDatabase.onclose` 事件**直接令现有 `IDBDatabase` 实例进入 closed 状态的经典宿主缺陷；
  2. 玩家回到前台操作，`runTx`（`storage.ts:194-196`）执行 `const db = await openDb(c);` 拿到缓存中已失效的 `db`，随即在 `new Promise` 构造器内同步调用 `db.transaction(stores, mode)`；
  3. `db.transaction(...)` **同步抛出 `DOMException: InvalidStateError`**，`new Promise` 自动转为 rejected，但 **`c[1]` 依然指向那个已 resolve 为死 `db` 的 Promise**！
  4. 结果：因为 `onclose` 没触发、`c[1]` 也未被 `runTx` 置 `null`，后续所有 `saveSlot` / `loadSlot` / `savePreferences` 每次都会继续拿到同一个死 `db` 并永远抛 `InvalidStateError`——`#866 P0-1` 的断连自愈在 WebKit 不派发 `onclose` 场景下彻底失效！
- **最简修复（`~+14 B`）**：在 `runTx`（`storage.ts:195-202`）中捕获 `db.transaction` 同步抛错（特别是连接关闭类异常），将 `c[1] = null` 清空并重开一次（或至少置 `c[1] = null` 让下一次写入立即重连成功）：
  ```ts
  let db = await openDb(c);
  let tx: IDBTransaction;
  try {
    tx = db.transaction(stores, mode);
  } catch {
    c[1] = null;
    db = await openDb(c);
    tx = db.transaction(stores, mode);
  }
  ```
  仅 6 行即可做到**当次写盘透明无感重连成功、0 丢档**！

---

### `[W2-ENG-P2-01]` `useOverlayBackLayer` 使用模块级全局可变计数 `pendingSelfBacks` / `swallowedPopEvent`，多组件挂载或测试多实例卸载时跨实例串扰

- **严重度**：**P2**（React Hook 状态作用域污染 / 卸载残留）
- **位置**：`apps/mobile-web/src/ui/AppViewportShell.tsx:32-34, 50-89`、`CharacterCreateView.tsx:71`
- **复现路径与一手推导**：
  1. `AppViewportShell`（始终挂载）与 `CharacterCreateView`（登录页挂载）同时调用了 `useOverlayBackLayer`，两者各自向 `window` 注册了一个独立的 `popstate` 监听器，却**共享模块级全局变量 `pendingSelfBacks` 与 `swallowedPopEvent`**；
  2. 当玩家在登录页点开「玩法指南」（`showGuide = true` -> `pushState({ wuxiaOverlayLayer: true })`），再点 UI 按钮「← 返回」（`showGuide = false`）：`CharacterCreateView` 的 `useEffect` 将 `pendingSelfBacks` 设为 `1` 并调用异步 `window.history.back()`；
  3. 此时异步 `popstate` 触发：先注册的 `AppViewportShell` `onPop` 先执行，命中 `if (pendingSelfBacks > 0)` 将 `pendingSelfBacks` 减为 `0` 并置 `swallowedPopEvent = e`；后执行的 `CharacterCreateView` `onPop` 命中 `if (swallowedPopEvent === e)` 吞掉。单次看似配合，但若在 `history.back()` 尚未派发异步 `popstate` 的微任务窗口内（或 JSDOM 等不自动派发 `popstate` 的环境、或玩家点返回后立即点「继续江湖」卸载了 `CharacterCreateView`），`pendingSelfBacks` 永久残留 `1`，导致玩家进入游戏后第一次打开「武学」再按**真手机物理返回键**时，被残留的 `pendingSelfBacks > 0` 当作自发 `back()` 直接吞掉并反向重新 `pushLayer()`，物理返回键彻底失灵一次！
- **最简修复（`~+6 B`）**：在 `pushLayer()` 之外，组件卸载 cleanup 时若当前实例曾处于 `wasOpen` 或重置流程，或在 `setTimeout(..., 80)` 超时后自动归零 `pendingSelfBacks = 0`（防止宿主未派发 `popstate` 时永久残留毒化下一次真返回键）。

### `[W2-ENG-P2-02]` 手动操作打断进行中的「连磋」（如通过命令输入框、快进后点其他交互或触发移动/对话指令）时，静默清空 `sparRun` 未输出已完成场次的累计战报

- **严重度**：**P2**（状态收束一致性瑕疵）
- **位置**：`apps/mobile-web/src/store/gameStore.ts:933-939`
- **复现路径**：
  - `dispatchCmd` 开头写为：
    ```ts
    if (isManualCombat(cmdType) || (cmdType !== 'START_COMBAT' && MOVE_CLOSE_COMMANDS.has(cmdType))) {
      stopAutoCombatInternal();
      if (get().sparRun) {
        clearSparState();
        set({ sparRun: null });
      }
    }
    ```
  - 若连磋已完成 3/5 场，处于场间 450~600ms 窗口（或通过开启的命令输入/快捷键触发了移动、交谈、手操战斗指令），此处直接 `set({ sparRun: null })` 而不走 `stopSpar('手动操作')`，已打完 3 场的累计胜负/经验/潜能汇总未做最终结项提示。
- **最简修复（净省 `~8 B`）**：将 `:934-938` 简化为：`if (get().sparRun) stopSpar('手动接管'); else stopAutoCombatInternal();`，既省字节又统一全部停机出口。

### `[W2-ENG-P2-03]` 切换角色回登录页（`returnToCreateScreen`）再进入另一存档槽后，上一角色残留的 `noticeBanner` 未清空

- **严重度**：**P2**（跨槽 UI 横幅残留）
- **位置**：`apps/mobile-web/src/store/gameStore.ts:212-225, 1266-1271`
- **复现路径**：槽位 A 出现过 `noticeBanner`（如时间回调提示、备份恢复提示或上次导入成功横幅 `'已读档。'` / `'已保存。'`），点击「更多 → 切换角色（返回登录页）」，`returnToCreateScreen()` 未清 `noticeBanner: null`，登录页顶部直接挂着上一槽位的绿色/红色旧横幅。
- **最简修复（`~+4 B`）**：`returnToCreateScreen` 的 `set({...})` 补入 `noticeBanner: null`。

---

## 三、汇总结论与整改建议

- **当前判定**：**`FAIL (CHANGES_REQUESTED)`**（`P0 = 0`、`P1 = 2`、`P2 = 3`）。
- **必改项（P1）**：
  1. `[W2-ENG-P1-02]` `storage.ts:194-202` `runTx` 对 `db.transaction(...)` 同步 `InvalidStateError` 清空 `c[1] = null` 并透明重连一次（堵死 WebKit 后台断连不发 `onclose` 的永久丢档盲区）；
  2. `[W2-ENG-P1-01]` `gameStore.ts:1103-1118` 修复 `!prevCombat && !isNowInCombat && !anim`（首合敌先手同拍终结战局）过滤丢弃首合招式块的问题。
- **建议顺手收口项（P2，合计约 `~0 B` 净增量）**：
  3. `[W2-ENG-P2-01]` `AppViewportShell.tsx` `pendingSelfBacks` 增加短超时自动归零防永久残留吞真返回键；
  4. `[W2-ENG-P2-02]` `gameStore.ts:934-938` 复用 `stopSpar('手动接管')`（净省字节且保留累计战报）；
  5. `[W2-ENG-P2-03]` `gameStore.ts:1270` `returnToCreateScreen` 清空 `noticeBanner: null`。
