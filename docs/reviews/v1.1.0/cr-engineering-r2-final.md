# v1.1.0 Round 2 全端联合独立工程终审报告（cr-engineering-v2）

- **审查角色**：`cr-engineering-v2`（独立工程架构 / 运行态状态机 / 并发持久化 / PRNG 确定性 / 包体预算终审）
- **审查分支**：`feat/v1.0.11-ui-combat-learn-fixes`（基线 `main @ 81bcfd6` = `v1.0.10`）
- **审查范围**：Wave 1（已封存）+ Wave 2 前端 R2 冻结代码（`#899`，22 个文件）+ Wave 2.5 引擎与内容 R2 冻结代码（`#900`，35 个文件）全端合流工作树
- **审查约束**：严格只读源码审阅与独立产物校验（未修改任何源码、单测、内容或 `/ws` 状态，未执行 `pnpm`）
- **终审结论**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**

---

## 一、Round 1 全端工程与对抗缺陷逐项闭环核验

### 1. 前端并发持久化、状态机与视图稳定性（Wave 2 R2，`#880` / `#882` -> `#899`）

| 编号 | 级别 | 核心风险与 R2 修复点 | 一手源码与边界反证核验 | 状态 |
|---|---|---|---|---|
| `ADV-W2-P0-01` | P0 | 游玩态（无浮层）IndexedDB 写盘失败时 `SAVE_ERR_MSG` 不可见，且打开浮层导出备份码时被 `setActiveOverlay` 清空 | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L652-L674) 在 `writeSlot` 抛错进入 `catch` 时同时置 `noticeBanner: SAVE_ERR_MSG` 并在 `screen === 'playing'` 下推入 `replaceKey: 'save_err_notice'` 的 `warning` 级 `system_notice`（战斗/对话走 `upsertCombatBlock`，探索走 `applyExplorationStageBlocks`，不刷屏、不冲掉房间头或对话选项）；[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1325-L1333) `setActiveOverlay(tab)` 在 `tab !== null && get().noticeBanner === SAVE_ERR_MSG` 时保留横幅直达「更多 -> 设置」导出备份码，仅在关闭浮层（`tab === null`）、`returnToCreateScreen` 或后续 `writeSlot` 成功（第 `656` 行）时自动清零。 | **CLOSED** |
| `ADV-W2-P0-02` | P0 | 多标签页并发写同一槽位时，旧标签 `abortIfStaleTab` 调 `loadSlot` 前未清 `pendingDebouncedSave`，导致 `flushPendingSaveNow` 反覆写新标签存档 | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L705-L719) 在调 `withSlotOp(() => loadSlot(slotId))` 前先行执行 `saveDebounceTimer = clrTimer(saveDebounceTimer); pendingDebouncedSave = null;`，确保 `loadSlot` 首步 `flushPendingSaveNow()` 仅等待在途 `saveChain` 落盘而绝不追加过期防抖快照；同时 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L914-L926) `deleteSlot` 删除当前活动槽位时亦先行清空防抖队列，杜绝删档后防抖定时器复活旧档。 | **CLOSED** |
| `W2-ENG-P1-02` / `ADV-W2-P1-02` | P1 | `openDb` 同步抛错锁死缓存 Promise；iOS WebKit 后台静默断开 `IDBDatabase` 后首次 `db.transaction` 抛 `InvalidStateError` 丢弃当次写盘 | [storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts#L160-L207) 在 `openDb` 链尾统一挂载 `.catch((e) => { c[1] = null; throw e; })`，覆盖同步与异步失败路径；`runTx` 对 `db.transaction(stores, mode)` 套 `try / catch`，首次抛错时置 `c[1] = null`、`await openDb(c)` 重连并重试一次事务（严格至多 1 次重连，无死循环；若二次仍抛 `QuotaExceededError` / `SecurityError` 则原样上抛至 `SAVE_ERR_MSG`）。 | **CLOSED** |
| `W2-ENG-P1-01` | P1 | `instant` 极速模式下首回合敌先手秒败（`!prevCombat && !isNowInCombat && !anim`）过滤掉 `combat_turn` 招式块并残留 `combatEntryRates` | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1077-L1080) 同步清理 `wallMeta.combatEntryRates`；[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1123-L1126) 改用 `stepBlocks.slice(-MAX_ROOM_FEEDBACK_BLOCKS)`，完整保留首合致命招式块。 | **CLOSED** |
| `ADV-W2-P1-03` / `W2-ENG-P2-02` | P1 / P2 | 连续切磋中手动发指令、`MOVE` 切房、`INTERACT_NPC` 或顶栏点「说明」触发无参 `stopAutoCombat()` 时吞累计战报或残留僵尸 `sparRun` | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L527-L560) 统一收口 `stopSpar`（正则剥离尾部 `(?:，切回手操)?[。！]?$`，冒号拼接 `胜X · 负Y · 平Z`、经验潜能及武功突破）；[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1306-L1310) `stopAutoCombat` 在 `get().sparRun` 存在时无条件委派 `stopSpar`；[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L954-L958) 与第 `1170`、`1181` 行在 `MOVE` 切房及进入对话时将 `[sparStopBlk]` 跨房拼接保留。 | **CLOSED** |
| `ADV-W2-P1-05` / `W2-ENG-P2-03` | P1 / P2 | 回看历史滚屏时开关浮层（`display: none -> block`）丢失 `scrollTop`；`returnToCreateScreen` 未接入 `activeSlotOp` 互斥且未清 `noticeBanner` | [PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L82-L94) 记录 `wasHidden`，在 `hidden: true -> false` 且 `isReviewing && t[0] > 0` 时恢复 `el.scrollTop = t[0]`；[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1286-L1302) `returnToCreateScreen` 先串行等待在途 `prev = activeSlotOp`，再加锁 `activeSlotOp = p` 执行 `flushPendingSaveNow` + `refreshSlotsQuietly` 并置 `noticeBanner: null`。**死锁反证**：`p` 内部仅等待独立的 `saveChain` 与只读 `listSlots()`，绝不递归调用 `withSlotOp`，锁序恒为 `activeSlotOp -> saveChain -> IDB` 单向无环，零死锁、零吞连点。 | **CLOSED** |
| `PM/CR-DOM/ADV-W2-P1-01` | P1 | `360x780` 战斗中展开「战斗说明」抽屉挤压底部 `.cdk` 绝招与 `吸气`/`逃跑` 行 | [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L157-L212) `.qd-box` 改为 `flex: 0 1 auto; min-height: 0;` 且 `.sst, .osh` 改为 `flex: 1 1 0;`，配合 `.qd-box.is-c` `max-height: 8.5rem; overflow-y: auto` 弹性缩容，顶底栏零挤压。 | **CLOSED** |
| `ADV-W2-P1-04` & `PM/CR-DOM-W2-P2-01` | P1 / P2 | `#861` 门派外功 `已追平` 且师父不在场时缺寻师提示；基本功/学识长阻断原因孤立 `· ` 折行及 `；…` 截断 | [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L418-L522) 抽取 `isCapBlk`，在 `!sk.canLearn && sk.teacherHint` 时追加 ` · 请教：${fmtTeacherShort(sk.teacherHint)}`，并将基本功/学识 `> 7` 字阻断原因移入左列次行完整渲染。 | **CLOSED** |
| `W2-ENG-P2-01` | P2 | WebView/iframe 历史栈底 `history.back()` 无操作时 `pendingSelfBacks` 悬挂吞下一次物理返回 | [AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx#L34-L41) 与第 `95-99` 行为 `pendingSelfBacks` 挂载 `500ms` 超时自动归零定时器，正常触发 `popstate` 时提前清定时器。 | **CLOSED** |
| `PM/CR-DOM-W2-P2-02/03` | P2 | 连磋底栏缺 `平Z`；前端加力 4 档循环与引擎重复实现 | [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L3-L185) 与第 `529` 行补齐 `平${sr.draws}`，并直接复用 `@wuxia/engine` 导出的 `buildEnergyPlusCycle`。 | **CLOSED** |

---

### 2. 引擎深层修复加固、安全边界与等价瘦身（Wave 2.5 R2，`#893` / `#894` -> `#900`）

| 编号 | 级别 | 核心风险与 R2 修复点 | 一手源码与边界反证核验 | 状态 |
|---|---|---|---|---|
| `ADV-W25-P1-01` | P1 | `bounty.ts` 背包防脱装扫描无条件计入所有背包兵刃，导致纯空手流派携带不可丢弃神兵或拾取未学外门重兵虚抬悬赏档位 | [bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L267-L300) 先按玩家已习得武学（`lv > 0`）计算最佳空手有效等级 `bestUnarmedEff` 与各兵种最佳有效等级 `bestWeaponEffByType[wt]`（公式 `basic/2 + special` 与战斗攻防口径严格一致）；扫描背包 `slot === 'weapon'` 时仅计入 `wEff !== undefined && wEff >= bestUnarmedEff` 的兵刃。**4 类边界反证**：(1) 拾取未学兵种（`wEff === undefined`）跳过；(2) 纯空手流派携自铸神兵（`wEff < bestUnarmedEff`）跳过；(3) 剑客脱剑入包白嫖（`wEff >= bestUnarmedEff`）照常计入拦截；(4) 0 武学新手脱木剑入包（`baseAtkFloor >= 8` 兜底）不虚高、不跌穿下限；防具/饰品槽位防脱装保持不变，且全程 0 PRNG 调用。 | **CLOSED** |
| `W25-ENG-P2-01` | P2 | `parser.ts` 普通字面量查表命中 `Object.prototype`（如 `铸剑 constructor 青霜`）且 `forge.ts` 缺运行态 `weaponType` 校验导致坏档（`INVALID_ENVELOPE`） | [parser.ts](file:///D:/projects/wuxia-mud/packages/engine/src/parser.ts#L14-L44) 与第 `265`、`280` 行：`dirAliasesCache` 与 `simpleVerbsCache` 改用 `Object.create(null)`，`lookupWeaponTypeAlias` 改用 `Object.hasOwn(WEAPON_TYPE_ALIASES, tok)`（零顶层副作用，`mobile-web` 侧 `parseTextCommand` 仍 100% tree-shake 剥离）；[forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L277-L293) 与第 `349-350` 行在 `forgeCustomWeaponInPlace` / `reforgeCustomWeaponInPlace` 入口新增 `isValidWeaponType`（`Object.hasOwn(WEAPON_TYPE_DAMAGE_CATEGORY, wt)`）运行态守卫，非法 `weaponType` 安全拦截且不污染 `SaveEnvelope`。 | **CLOSED** |
| `W25-ENG-P2-02` / `CR-DOM-W25-P2-01` | P2 | `clock.ts` 在 `max_offline_seconds > 0` 但未触顶且无突破时输出空括号 `（）` | [clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L423-L424) 改为 `metaParts.length > 0 ? \`（${metaParts.join(' · ')}）\` : ''`，仅在确有封顶或突破说明时渲染括号。 | **CLOSED** |
| `W25-ENG-P2-03` | P2 | `effects.ts` `matchesClearStatusTarget` 显式指定 `status` / `statuses` 时未过滤正负极性，可能误清同属性正向增益 | [effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L315-L329) 统一前置 `const isNeg = entry.kind === 'poison' || entry.kind === 'disarm' || entry.delta < 0; if (!isNeg) return false;`，无论缺省还是显式按状态种类清除均严格只清负面减益。 | **CLOSED** |
| `ADV-W25-P2-01` | P2 | `reconcileStateWithRegistry` 对畸形活跃战斗态 `hp <= 0` 存档未兜底；引擎 `buildEnergyPlusCycle` 未导出供前端复用 | [save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L707-L709) 简化为全相位 `if (next.player.hp <= 0) { next.player.hp = 1; }`；[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L797) 与 `index.ts` 正式导出 `buildEnergyPlusCycle`。 | **CLOSED** |
| `W25-ENG-P2-04` / `CR-DOM-W25-P2-02` / `ADV-W25-P2-02` | P2 | `dlg_evil_ruffian` 回归单测子串假绿 + 缺 `STUDY_MANUAL` `hp_cap_bonus` 等 R2 回归用例 | [v110-deep-bugfixes.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L426-L475) 与第 `590-634`、`753-866`、`1030-1045` 行扩充至 18 个 `it` 用例，完整覆盖 `'领柄青钢长剑'` 正反双测、`STUDY_MANUAL` 升级 `hp_cap_bonus` 零假内伤、纯空手携神兵悬赏零虚高、`铸剑 constructor 青霜` 拦截不坏档、`clock.ts` 无 `（）`、`clear_combat_status` 保留正增益及全相位 `hp <= 0` 修复。 | **CLOSED** |

---

## 二、合流静态安全、包体硬预算与工作区一致性一手核验

1. **PWA / Capacitor 生产构建产物独立校验**（使用 WSL Node `v22.22.3` 直接只读执行 [check-pwa-artifacts.mjs](file:///D:/projects/wuxia-mud/scripts/check-pwa-artifacts.mjs) `--all`，未运行 `pnpm`）：
   - **`code_gzip9 = 184,109 B < 184,320 B`**（`180 KiB` 硬红线以下，安全余量 **`+211 B`**；其中 `assets/index-BvkZzwfv.css = 4,186 B`、`assets/index-C06C_ju6.js = 179,923 B`）。
   - **`world_gzip9 = 105,761 B <= 262,144 B`**（`content/wuxia-world.8c4b346d946c.json`，`raw = 477,477 B`，>= 44 节点）。
   - **Service Worker 预缓存与 SRI 完整性**：`sw_sri = 6/6 sha256 verified (0 mismatches)`。
   - **Zod 运行时零泄漏**：`zod_leaks = 0`（客户端 JS 产物中 `0` 处 `ZodError`）。
   - **Capacitor 离线包纯净度**：`[CAP-ARTIFACTS-OK] sw_files = 0; total_files = 5`。
2. **代码与内容洁净度、编码与冻结基线核验**（Python 只读字节巡检全仓 63 个变更/未跟踪条目）：
   - **编码与换行符**：`UTF-8 BOM = 0`，`CRLF = 0`（100% UTF-8 无 BOM + LF）。
   - **零 Emoji 与零 `any`**：源码、内容与文档报告 `Emoji = 0`，TypeScript `any = 0`。
   - **原创武侠洁净室**：源码、内容与本次审查文档 `0` 禁词违例。
   - **演示包字节级冻结**：`packages/content-schema/dist/anping-demo.bundle.json` SHA-256 = `bbe50409ecedd22a8b3374c32732b2bcd81912ed871b691e52cb15b646038cb6`（与冻结基线逐字节一致）。
3. **单项目隔离工作板一致性**（只读执行 `ws.py doctor` 与 `ws.py board --check`）：
   - `ws.py doctor`：`Doctor OK: 0 errors, 0 warnings.`
   - `ws.py board --check`：`BOARD.md is in sync.`

---

## 三、终审签字

- **遗留阻塞项统计**：`P0 = 0`，`P1 = 0`，`P2 = 0`。
- **工程终审结论**：**`SIGN-OFF: PASS (P0=0, P1=0)`**。同意合流进入 `v1.1.0` 正式收口与发布封存。
