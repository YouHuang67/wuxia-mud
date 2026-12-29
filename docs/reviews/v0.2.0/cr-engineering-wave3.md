# v0.2.0 Wave 3 独立工程、包体预算、PWA/Cap 与真机视口审查报告（CR Engineering — Wave 3）

- **审查对象**：`/ws` 任务 `20261229_v020_web_plain_ux_auto_shop`（分支 `feat/v0.2.0-plain-ux-and-anping-town`）
- **审查员**：`cr-engineering`（`Gemini Carbon (High)`）
- **责任作者**：`mobile-architect`
- **最终结论**：**Round 1 `SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 0`）**

---

## 一、一手门禁、包体预算、SRI 与边界复验记录

1. **`/ws` 与 `--scope` 物理边界**：
   - `git diff` 实测全部 `5` 份 `package.json` 与冻结夹具 `packages/content-schema/dist/anping-demo.bundle.json` 均为 **`0` 字节差异**；Wave 1/Wave 2 共 `26` 份 `0444` 封存任务零触碰；
   - `WEB_CHANGED_COUNT = 20`，`OUT_OF_SCOPE = []`，`ws.py doctor` 输出 `Doctor OK: 0 errors, 0 warnings.`。
2. **编码、类型与全白话纯度卫生**：
   - 全量 `apps/mobile-web/src/**` 与变更测试文件实扫：`BOM = 0`、`CRLF = 0`、`Emoji = 0`、类型绕过 = `0`、旧黑话（`打坐冲关/蓄力冲关/潜能凝气/潜能研习/演武练功/激发槽位/卸下主槽/束脩/不增年岁/周天运转/周天结算/暂存箱/批量修炼/正气/卷宗`）= **`0` 命中**。
3. **双构建包体预算、零 Zod、Workbox `6/6` `sha256` SRI 与 `dist-cap` 隔离（`task-2760` + 磁盘哈希对账）**：
   - `dist-pwa/assets/*.{js,css}` WSL GNU `gzip -9`：
     - `index-BCVBPCSm.js`：`149,151 B`（客户端产物内 `ZodError` 计数 = `0`，`react-dom@19.3.1` 精确计数剪枝守卫完整保留）
     - `index-B5p_Bpc-.css`：`3,115 B`
     - **代码包总计 = `152,266 B`（`148.70 KiB < 153,600 B`，余量 `+1,334 B`）**
   - `dist-pwa/content/wuxia-world.45a05735fcc1.json` WSL GNU `gzip -9`：**`29,493 B`（`28.80 KiB <= 61,440 B`，余量 `+31,947 B`）**
   - `dist-pwa/sw.js` Workbox 预缓存清单：**`6/6` 条目（`registerSW.js`、`manifest.webmanifest`、`index.html`、`content/wuxia-world.45a05735fcc1.json`、JS、CSS）全部携带精确匹配的 `sha256-...` SRI（逐文件重算比对 `0` mismatch）**
   - `dist-cap/`：**`0` 个 `sw.js` / `workbox-*.js` 文件**，`dist-cap/content/wuxia-world.45a05735fcc1.json` 完整落盘。
4. **WSL 全仓 4 包与 Headless Chromium 真机视口实跑（`task-2760`）**：
   - `pnpm -r typecheck` & `pnpm -r lint`：4/4 包 PASS（`0` errors）
   - `pnpm -r test`：**`23/23` 测试文件、`149/149` 用例全绿**（`content-schema 17/17`、`engine 75/75`、`cli-runner 6/6`、`mobile-web 51/51`）
   - `pnpm --filter @wuxia/mobile-web test:viewport`（真实 Headless Chromium，`360×780 @ 2x`，`17px` & `21px`）：
     - **`VIEWPORT_SMOKE_OK`**：**`worldBundleRequests = 1`**（`<link rel="preload" as="fetch" crossorigin="anonymous">` 与 `fetch(..., { mode: 'cors', credentials: 'same-origin' })` 100% 命中预加载缓存，零双发请求、零 Console Warning），`wuFog.realmText = "不可估量（实力悬殊，远非敌手）"`，`map17.cellCount = 126`（`14×9`），`combatDeck21` 双行零折行（`minHeight = 44px`），`consoleErrors = 0`，`pageExceptions = 0`
   - `check:cleanroom`（`105` files，`0` violations）& `check:zero-graphics`（`5` manifests + `68` files，`0` violations）：PASS。

---

## 二、核心架构契约与 6 张 `360×780 @ 2x` 真机截图逐项核验

1. **外置世界包加载与首帧防崩**（[vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts)、[worldLoader.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/worldLoader.ts)、[main.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/main.tsx)）：`virtual:wuxia-world-url` 仅重导出 `registry.ts` 的 `createContentRegistry`（零 Zod 渗透），`configureServer` 直服 `/content/wuxia-world.<hash12>.json`，`main.tsx` 先渲染纯文字占位与错误重试界面、加载成功后再注入 `createGameStore`（已移除顶层急切单例）。
2. **`SaveEnvelope v1` 全入口读档自愈、1s 只读潜能预览与自动战斗全生命周期**（[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts)、[storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts)）：
   - `enterPlayingWithState` 与 `storage.listSlots` 双入口均执行 `reconcileStateWithRegistry(state, reg)`，老档列表摘要与读档入局 100% 零报错；
   - 开放面板 1s `getPendingIdlePot()` 纯只读内存计算（`0 step()`、`0 IDB` 写风暴），`FORCE_FLUSH_COMMANDS` 完整覆盖变率指令与 `TALK_NPC`；
   - 自动战斗完整落实后台隐藏/`pagehide`/回放/`post_combat_choice`/危血软暂停/跨页签中止/连续免回合招式 `>= 2` 保护，且不污染持久化 `player.fpPlus`。
3. **境界迷雾收口与动态版本号**（[PureTextStatusHeader.tsx#L86](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L86)、[ContextQuickTextRow.tsx#L670-L725](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L670-L725)、[update-check.test.tsx#L448](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/update-check.test.tsx#L448)）：顶栏直连漏洞已改为 `resolvePerceivedNpcRealm`，NPC 抽屉点击带 `confirmSpec` 的越级决斗唤起 400ms `<TwoStepConfirmPrompt mode="direct" />`（切磋直通），版本号单测已改为动态 `` `v${getAppVersion()}` ``，Wave 4 升版零撞车。
4. **6 张 `360×780 @ 2x` 真机截图高分辨率视觉核验**：
   - `v020-1-create.png`：创角页单屏完整呈现，属性说明全白话、零纵向挤压；
   - `v020-2-explore-rest.png`：安平小院探索舞台 + 1 行下一步提示 + 休整抽屉（`一键恢复 / 打坐修内 / 床榻小憩` + 挂机收益与高境驻颜说明）层次清晰；
   - `v020-3-map-12nodes.png`：12 节点 14 列全角安平镇舆图纵横严格对齐、零横溢；
   - `v020-4-npc-shop-fog.png`：集市购买反馈 + 聚宝当铺 7 折 `当1(+21两)` 列表准确屏蔽身上装备与重要信物；
   - `v020-5-combat-auto.png`：顶栏 `黑风悍匪 血 320/320` 与右侧 `看不透深浅·气息匀长` 留白充裕，底栏收束为单行 `托管出招中 · 第 1 合` + `暂停手操`；
   - `v020-6-skills-help.png`：武学页 `自动配招`、无可练武功时彻底隐藏倍率按钮、`去向【周教头】学武（消耗潜能）→` 一键直达清晰直观。
