# 《武侠文字坛（wuxia-mud）》线上 PWA 更新模式一手核查与风险审计

> **审计时间**：2026-12-28（含 Round 1 对抗审计修订） | **线上目标**：`https://youhuang67.github.io/wuxia-mud/` | **原则**：第一性原理 + 奥卡姆剃刀（只读核查，零源码改动，零 Git 写操作）

## 0. 一手实测结论速览（含 Round 1 关键结论纠偏）

> **结论纠偏声明**：撤回初版中“当前 `max-age=600` 仅造成 10 分钟延迟、零隐藏崩溃坑、永远 0 改动沿用”的绝对化结论。**当前线上仅有唯一版本 `v0.1.0`，故当下真机实测确为 0 风险**；但经一手实测 Fastly Varnish 与 `workbox-9c191d2f.js` 源码后确认，**在首次推送更新版（如 `v0.1.1`）前**，存在 GitHub Pages CDN `sw.js` 与 `index.html` 600s TTL 错位导致的 Workbox 预缓存投毒风险（`PWA-AUD-01`），须在发 `v0.1.1` 前用 ~12 行 `manifestTransforms` 注入原生 SRI `integrity` 闭环。

| 核查项 | 明确结论 | 关键一手证据 |
| :--- | :--- | :--- |
| **1. 懒加载分片 404 崩溃风险** | **当前版本：零风险（前提已失效）** | 实读 [App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L12) 与线上 `sw.js`：`PureTextOverlaySheet` 已为静态导入，全 `src/` **0 处 `React.lazy` / 动态 `import()` / `fetch()`**，`dist-pwa/assets/` 仅 1 个 JS + 1 个 CSS（`gzip -9 = 148.01 KiB < 150 KiB`）。 |
| **2. 默认 `registerSW.js` 会自动刷新吗？** | **不会** | 实读线上 `registerSW.js`（136 B）仅 1 行 `register('./sw.js', { scope: './' })`，未引入 `virtual:pwa-register`，无 `controllerchange` 自动 `reload()`，**不会打断战斗/修炼**。 |
| **3. GitHub Pages `max-age=600` 真实风险（P1 `PWA-AUD-01`）** | **当前单版本 0 风险；发新版（`v0.1.1+`）前存在 CDN TTL 错位预缓存投毒隐患（非自愈 404 白屏）** | 实测 `sw.js`（`expires: 15:23:42 GMT`）与 `index.html`（`expires: 15:31:15 GMT`）存在 **7m33s 独立过期错位**；Fastly 忽略 `Cache-Control: no-cache` 与 `?v=` 查询参数仍返 `X-Cache: HIT`；当前 `sw.js` 预缓存条目缺 `integrity` 校验。 |
| **4. 手机独立 PWA 长期挂后台与跨平台差异（P2 `PWA-AUD-02`）** | **不杀进程挂后台 >24h 亦不轮询；Android 联网冷启 2 次必进新版；iOS 主屏幕与 Safari 标签页存档隔离** | W3C 24h 规则仅为导航/功能事件检查节流上限而非后台定时器；Android `skipWaiting` 避免卡死 `waiting`；iOS Safari 切换主屏幕入口需用 `WXM1` 迁移且普通标签页受 7 天 ITP 清理。 |
| **5. IndexedDB 存档与战斗安全** | **常规更新 100% 安全（仅需防范 `PWA-AUD-01` 白屏诱发用户误点“清除网站数据”）** | Workbox `cleanupOutdatedCaches()` 只清 Cache Storage，不碰 IndexedDB `wuxia_mud_local_v1`；核心指令实时双表原子写 `auto` 槽 + 启动调用 `navigator.storage.persist()`。 |
| **最终决策** | **当前 `v0.1.0` 可直接试玩；发 `v0.1.1` 前按“方案 A+”补 ~12 行 `integrity` 注入（0 业务源码改动、0 B assets 增量）** | 复用 `workbox-9c191d2f.js` 已内置的原生 SRI 校验，遇 CDN 吐旧 `index.html` 时原子中止 `install` 保留旧版可用 SW，彻底消灭预缓存投毒死锁。 |

---

## 1. 当前仓库与线上真实更新链路（一手实测）

### 1.1 源码与本地构建产物核实
- [vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L152-L165)：`VitePWA({ registerType: 'autoUpdate', injectRegister: 'auto', includeAssets: [], manifest: false, workbox: { globPatterns: ['**/*.{js,css,html,json,webmanifest}'], cleanupOutdatedCaches: true } })`，`base: './'`。
- [App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L12) 与全 `apps/mobile-web/src/` 扫描：
  - `PureTextOverlaySheet` 自 `20261228_m0_ui_simplify` 起已改回静态导入；
  - 全 `src/` 扫描结果：**`0` 处 `React.lazy`、`0` 处动态 `import()`、`0` 处 `virtual:pwa-register`、`0` 处 `fetch()`**（仅 [storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts#L267-L269) 在 Capacitor 原生壳下清理历史 SW）。
- `dist-pwa/` 全部产物（已逐一核对 SHA-256，与线上 6/6 文件 100% 字节一致，GitHub Pages 无任何服务端改写）：
  - `assets/index-CuRNsVTC.js`（`468,527 B` raw / `148,751 B` `gzip -9`，`sha256=39a75baf95227072…`）
  - `assets/index-x0-v4NqY.css`（`10,443 B` raw / `2,812 B` `gzip -9`，`sha256=fcd988524011dbe5…`）
  - 合计 `assets/*.{js,css}` `gzip -9` = **`151,563 B`（`148.01 KiB < 150 KiB`）**
  - `index.html`（`678 B`，`sha256=67f742a60086c37f…`）、`manifest.webmanifest`（`307 B`，`sha256=c4c39cd0c86e58e5…`）、`registerSW.js`（`136 B`，`sha256=e12c8db54e3cc247…`）
  - `sw.js`（`1,094 B`）：引入 `./workbox-9c191d2f.js`（Workbox `7.4.0`），按序执行 `self.skipWaiting()`、`clientsClaim()`、`precacheAndRoute([registerSW.js, manifest.webmanifest, index.html, assets/index-x0-v4NqY.css, assets/index-CuRNsVTC.js])`（当前均**无 `integrity` 字段**）、`cleanupOutdatedCaches()`、`NavigationRoute(createHandlerBoundToURL("index.html"))`。
- 实读 `dist-pwa/workbox-9c191d2f.js` 核实两项关键底层行为：
  1. `__WB_REVISION__` 仅拼接在本地 Cache Storage 的 **`cacheKey`** 上（`i.searchParams.set("__WB_REVISION__", e); return { cacheKey: i.href, url: r.href }`），实际网络拉取的是**无查询参数原 URL**（如 `index.html`）配 `{ cache: 'reload' }`；
  2. Workbox `7.4.0` 已在预缓存拉取逻辑中**原生内置 SRI `integrity` 校验**（`new Request(t, { integrity: "no-cors" !== t.mode ? r || s : void 0 })`），且安装的 `workbox-build/build/types.d.ts` 中 `ManifestEntry` 原生支持 `integrity?: string`。

### 1.2 线上真实 HTTP 响应头与 Fastly 缓存行为实测（2026-12-28 15:13–15:26 GMT）
通过 `curl.exe -sI` 实测 `https://youhuang67.github.io/wuxia-mud/`：

| 测试请求 | 状态 / 长度 | `Cache-Control` / `expires` | CDN 实测结论 |
| :--- | :--- | :--- | :--- |
| `/sw.js`（首抓 15:13:42） | `200` / `1094 B` | `max-age=600` / `15:23:42 GMT` | `X-Cache: MISS, Age: 0` |
| `/sw.js`（47s 后二抓 15:14:29） | `200` / `1094 B` | `max-age=600` / `15:23:42 GMT` | **`X-Cache: HIT, Age: 47`** |
| `/sw.js`（带 `Cache-Control: no-cache` + `Pragma: no-cache`） | `200` / `1094 B` | `max-age=600` / `15:23:42 GMT` | **仍返 `X-Cache: HIT`**（Fastly 忽略客户端 `no-cache`） |
| `/index.html?v=audit1`（15:26:31） | `200` / `678 B` | `max-age=600` / `15:31:15 GMT` | **仍返 `X-Cache: HIT, Age: 316`**（Fastly 剥离 query，且与 `sw.js` 独立计时，实测存在 **7m33s 过期错位**） |
| `/registerSW.js` & `/manifest.webmanifest` | `200` / `136 B`, `307 B` | `max-age=600` | 与本地 SHA-256 100% 匹配 |

---

## 2. 五大真机核心问题逐项核查（权威规范 + 一手实测）

### 问题 1：懒加载分片 404 崩溃风险 & 默认 `registerSW.js` 是否自动刷新？
1. **懒加载分片 404 风险（当前版本 0 风险）**：当前已上线代码为**单 JS 静态全量打包**（`index-CuRNsVTC.js`），全 `src/` **0 处 `React.lazy` / 动态 `import()`**。旧页面运行期间即使后台新 SW 激活并清旧缓存，点击 `武学` / `行囊` / `更多` 纯走内存组件，**0 分片请求、0 404 崩溃风险**。
2. **默认 `registerSW.js` 不自动 `reload()`**：对照 `vite-plugin-pwa` 官方文档与线上 `registerSW.js`（136 B），未引入 `virtual:pwa-register` 时 `autoUpdate` 仅注入 `skipWaiting + clientsClaim`，**不监听 `controllerchange`、绝不强制刷新当前页面**，因此不会打断进行中的战斗或修炼。
3. **未来演进红线**：若 M1/M2 恢复任何 `React.lazy` / 动态 `import()`，旧页面点击未加载懒分片必撞新 SW/源站 404，届时须同步补 `vite:preloadError` 兜底或切 `prompt`。

### 问题 2：GitHub Pages `Cache-Control: max-age=600` 的真实影响与高危投毒机制（`[P1] PWA-AUD-01`）
1. **浏览器本地缓存 vs Fastly CDN 边缘缓存**：
   - **浏览器侧（W3C SW 规范 / Chrome Developers）**：未指定 `updateViaCache` 时默认为 `'imports'`，Chrome 拉取顶层 `sw.js` **绕过浏览器本地 HTTP 缓存**（`importScripts` 引入的 `./workbox-9c191d2f.js` 带内容哈希，无陈旧风险）。
   - **GitHub Pages Fastly/Varnish CDN 侧**：如 §1.2 实测，Fastly 无视客户端 `Cache-Control: no-cache`（即 Workbox `{ cache: 'reload' }`）与 `?v=` 参数，且 `sw.js` 与 `index.html` 在边缘节点**独立计 600s TTL**（存量用户启动只查 `sw.js`，新访客装 SW 会顺序拉 `index.html` 刷新其 600s TTL，实测出现 7m33s 错位）。
2. **升级时的真实高危链路（`PWA-AUD-01` 预缓存投毒死锁）**：
   - **当前阶段（仅 `v0.1.0` 单版本）**：不存在新旧版本差，当下真机 0 风险。
   - **发新版（如 `v0.1.1`）时**：若玩家恰好落入 **`[sw.js CDN 已吐新版, index.html CDN 仍未过期吐旧版]`** 错位窗口：
     1) 浏览器拉到新 `sw.js`（清单要求预缓存新 `index.html` 和 `index-<NEW>.js`）；
     2) Workbox `install` 发起无参 `index.html`（`cache: 'reload'`），被 Fastly 返回**缓存中的旧 `index.html`**（内部仍引用 `./assets/index-<OLD>.js`）；
     3) 因当前预缓存条目**缺 `integrity` 字节校验**，Workbox 误信旧 `index.html` 并写入新 `__WB_REVISION__` 键，随后 `skipWaiting + activate` 删除本地旧 `index-<OLD>.js`（源站也已替换为新文件）；
     4) 此后本地已激活的 `sw.js` 与线上最新 `sw.js` **字节完全一致，浏览器永远不再重跑 `install`**！玩家第 2 次打开起，被污染的新 `index.html` 去拉已不存在的 `index-<OLD>.js`，陷入**非自愈永久 404 白屏**（玩家若被迫在浏览器点“清除网站数据”自救，还会连带误删同源 IndexedDB 存档！）。
3. **正常生效时序（修复投毒后）**：仍为**“第 1 次打开静默下载并激活，第 2 次刷新/冷启生效”**；若撞上 CDN 错位窗口，带 `integrity` 校验后浏览器自动中止本次 `install`、保留旧版可用 SW，待 ≤10 分钟 CDN 同步完成后再原子升级。

### 问题 3：手机独立 PWA 长期挂后台与跨平台真机边界（`[P2] PWA-AUD-02`）
1. **长期挂后台不检查更新（24h 规则澄清）**：
   - 按 W3C Service Worker 规范，**24 小时规则仅为文档导航（navigation）或功能事件（`push`/`sync`）触发更新检查时的节流上限，绝非后台定时器**。
   - 本应用是零运行期 `fetch()` 的单页纯离线 SPA：只要 Android/iOS 系统未杀掉后台进程，独立 PWA（`display: standalone`）切回前台不发生文档导航、不触发 `window.load`，**即使挂后台超过 24 小时也不会主动轮询 `sw.js`**。
2. **Android Chrome 确定拿新版步骤**：
   - 划掉多任务卡片冷启 1 次（联网停留 1–2 秒下完 ~148 KiB，因 `skipWaiting + clientsClaim` 直接激活，不会卡死在 `waiting` 态）→ 再划掉冷启第 2 次（或浏览器访问连刷 2 次），**在 CDN 生效后 2 次冷启 100% 进新版**。
3. **iOS Safari 真机额外边界**：
   - 不同于 Android Chrome WebAPK 与普通浏览器标签页共享同源存储，**iOS Safari 普通标签页与“添加到主屏幕”独立图标的 IndexedDB 分区物理隔离**——iPhone 玩家若从 Safari 切到主屏幕图标游玩，须先用 `WXM1` 密令导出再导入迁移一次；
   - 未添加到主屏幕的普通 iOS Safari 标签页受 WebKit ITP **7 天未访问自动清理脚本存储**策略限制（添加到主屏幕后可规避该 7 天清理上限），仍建议大版本前顺手备份 `WXM1` 密令。

### 问题 4：更新瞬间与本地 IndexedDB 存档及进行中战斗/修炼的安全性
经一手核查 [storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts) 与 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts) 并对照 Workbox 文档：
1. **Workbox 绝不触碰应用 IndexedDB**：`cleanupOutdatedCaches()` 只清理 Cache Storage API 内的 `workbox-precache-*` 缓存桶；存档存于独立 IndexedDB 库 `wuxia_mud_local_v1`（`slots` / `slots_bak` / `prefs`），与 SW 缓存物理隔离。
2. **持久化保护与原子双表事务**：[storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts#L276-L280) 在 HTTPS 下已主动调用 `navigator.storage.persist()`；[storage.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/storage.ts#L315-L348) 每次存盘在同一 `readwrite` 事务内先备份旧有效档至 `slots_bak` 再写入 `slots`，遇高版本 `schema_version` 直接中止防覆盖。
3. **战斗/修炼实时落盘 + 零强制刷新**：[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L680-L710) 对移动、对话、战斗每回合、战后抉择、修炼每一跳均以 `debounced = false` **即时写 `auto` 槽**（仅 `SET_FP_PLUS` / `SET_MP_PLUS` / `SET_CONFIG` 3 项设置微调有 `300ms` 防抖），叠加默认 `registerSW.js` 不自动 `reload()`，正常更新瞬间**既不断战、也不丢档**；仅需通过 §3 方案 A+ 根治 `PWA-AUD-01`，避免白屏误导玩家手动清空站点数据。

---

## 3. 第一性原理 + 奥卡姆剃刀方案对比与最终决策

| 方案 | 代码改动 | `dist-pwa/assets` `gzip -9` | 防 CDN 投毒 (`PWA-AUD-01`) | 防分片 404 & 断战 | 维护成本 | 结论 |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **A. 现状不动**（单 JS + `autoUpdate` + 无 `integrity`） | 0 行 | `148.01 KiB` | **否**（发 `v0.1.1` 时有 600s 错位投毒死锁风险） | 是 | 极低 | **仅限当前 `v0.1.0` 单版本；发 `v0.1.1` 前必须升级为 A+** |
| **A+. 现状 + `manifestTransforms` 注入原生 SRI `integrity`**（仅改 `vite.config.ts` ~12 行，Node 内置 `node:crypto`） | **~12 行构建配置（0 业务源码）** | **`148.01 KiB`（`+0 B`！）** | **100% 根治**（遇旧 `index.html` 浏览器 SRI 直接拒装，保留旧版可用 SW） | **是**（0 懒分片、0 自动 reload） | **极低**（0 新依赖、复用 Workbox `7.4.0` 原生能力） | **推荐采用（发 `v0.1.1` 前必做最小护栏）** |
| **B. 改为 `NetworkFirst` 缓存 `index.html`** | ~15 行 | `148.01 KiB` | 部分缓解（仍受 Fastly 600s 边缘缓存制约） | 弱网阻塞首屏、首装断网空缓存盲区 | 中 | **不推荐**（不如方案 A+ 离线秒开且原子可靠） |
| **C. 未来若恢复 `React.lazy` + `vite:preloadError`** | ~6 行 | 视分片而定 | 需配合 A+ | 防旧分片 404 | 低 | **记作未来红线**（恢复懒加载时必配） |
| **D. 切 `prompt` + 弹窗更新条 + `workbox-window`** | ~60+ 行 | 预计 `~150.5+ KiB`（击穿 `150 KiB` 门禁） | **仍无法防 CDN 投毒**（缺 `integrity` 一样会写入旧 `index.html`） | 是 | 高 | **明确否决**（治标不治本且违背奥卡姆剃刀） |

### 方案 A+ 最小落地形态（发 `v0.1.1` 前仅改 `vite.config.ts` 约 12 行）
在 `apps/mobile-web/vite.config.ts` 的 `VitePWA({ workbox: { ... } })` 中添加 `manifestTransforms`（使用 Node 内置 `node:crypto` 读取 `dist-pwa` 对应文件字节生成 `sha256-<base64>` 写入每条 `ManifestEntry.integrity`；若需更极简也可至少覆盖 `index.html` / `manifest.webmanifest` / `registerSW.js` 等无哈希文件名条目，推荐全量 5 条统一注入）：
- **0 新增依赖、0 应用源码改动、`dist-pwa/assets/*.{js,css}` `gzip -9` 严格 `+0 B`**；
- **原子防投毒闭环**：GitHub Pages 实测 6/6 静态文件零改写（SHA-256 100% 一致），当新 `sw.js` 在 `install` 阶段撞上 Fastly 未过期的旧 `index.html` 时，浏览器原生 SRI 直接拒收并中止本次 `install`，旧版 SW 与完整旧缓存继续无缝服务，待 ≤10 分钟 CDN 同步完成后下次冷启自动原子升级。
- **用户真机实操口诀**：发新版后等 CDN 同步（通常数十秒，最坏 ≤10 分钟）→ Android 桌面 PWA **联网冷启 1 次（停 2 秒）→ 划掉再冷启 1 次**即稳拿新版；iOS 从 Safari 切到主屏幕图标时用 `WXM1` 密令迁移一次存档即可。
