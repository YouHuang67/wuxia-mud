# 安卓纯文字冒险武侠 RPG（《武侠文字坛》）移动端方案、软件架构与 `/ws` 工程设计

> **文档角色**：移动端落地方案、纯文字冒险三层解耦软件架构、Content-as-Data 数据 Schema 框架、`/ws` 研发与质量门禁设计（**纯文字零图形架构重构版**，完整继承 CR Round 1–3 全部已签收防线）
> **产品视觉与交互基线**：**纯粹的文字冒险（Zero-Graphics Pure-Text Adventure）**——零图形地图、零 SVG/立绘/图标库、零图形血条与动画壳层；底层完整承接《白金英雄坛说》核心数值与沙盒武侠框架，前端以“纯文本叙事流 + 行内可点意象词 + 极简纯文字指令”驱动，并原生支持终端 CLI 无头试玩。
> **目标仓库**：`D:\projects\wuxia-mud`（项目代号 `wuxia-mud`，中文名《武侠文字坛》，已确认）

---

## 目录

1. [一、结论速览、环境实测基线与洁净室红线](#一结论速览环境实测基线与洁净室红线)
2. [二、安卓手机游玩方案对比与纯文字工程红利](#二安卓手机游玩方案对比与纯文字工程红利)
3. [三、总体软件架构（零图形三层解耦与构建隔离）](#三总体软件架构零图形三层解耦与构建隔离)
4. [四、Core Engine 核心引擎、结构化纯文本流与原版数值契约](#四core-engine-核心引擎结构化纯文本流与原版数值契约)
5. [五、Content-as-Data 纯文字内容分包 Schema 与五级校验体系](#五content-as-data-纯文字内容分包-schema-与五级校验体系)
6. [六、纯文字 UI 壳层与 Platform 移动端适配](#六纯文字-ui-壳层与-platform-移动端适配)
7. [七、基于 `/ws` 的开发流程、阶段路线与量化门禁](#七基于-ws-的开发流程阶段路线与量化门禁)
8. [八、待用户拍板的 3 个关键架构决策点](#八待用户拍板的-3-个关键架构决策点)
9. [九、CR Round 1–3 及纯文字架构重构追踪表](#九cr-round-13-及纯文字架构重构追踪表)

---

## 一、结论速览、环境实测基线与洁净室红线

### 1.1 一句话推荐方案

> **采用“纯文字语义流内核 + Web/PWA 与 Capacitor 7 双目标分流同源架构”**（技术栈：`TypeScript + Vite + React 19 + Zustand + Tailwind CSS + Capacitor 7`，**零图形/零图标库/零 SVG/零动画库**）：
> - **核心契约彻底纯文字化**：引擎经确定性状态演进 `step(state, cmd)` 产出 `GameEvent[]`，再由零 DOM 的 **`PureTextFormatter`** 转为 **`Structured Pure-Text Stream`（`TextBlock[]` + `TextSpan[]`）**。同一套内核既可驱动安卓竖屏纯文字界面，也可直接在终端运行 **`pnpm play:cli`** 进行纯文字试玩与剧本回归！
> - **同源双目标构建分流**：`build:pwa`（含 Service Worker）用于 HTTPS 静态站 PWA 体验；`build:cap`（**彻底禁用 Service Worker**）用于 Capacitor 7 纯离线安卓 APK，杜绝 WebView 覆盖升级缓存锁死。
> - **M1 前移 APK 真机底座**：M0 快速跑通纯逻辑内核 + CLI 试玩器 + Web/PWA 最小纯文字竖切片；**M1 即接入 Capacitor 7 + GitHub Actions 持久化签名 Release APK** 完成真机离线存档、返回键与安全区验收。
> - **内容与剧情收敛路线**：零运行时 `XState`；M0–M1 统一采用**增强型结构化 YAML + Zod 编译期打包 JSON Bundle**（支持多段连续台词 `lines[]`、双条件 `visibility_condition` / `enable_condition`、`extends` 原型继承与结构化纯全角栅格 `ascii_layout`），M2+ 预留受控 `DialogueScriptAdapter` 按需挂载 `inkjs`（MIT）。

### 1.2 一手实测环境基线与事实分层

| 状态 | 条目 | 一手核验依据 |
|---|---|---|
| **明确结论** | **Windows 原生环境**：已安装 `git`、`py -3`（`python` 指向 Store 别名）；未安装 `node`、`npm`、`pnpm`、`java`、`javac`、`adb` 及 `Android Studio`（仅残留空 `AppData\Local\pnpm\store`） | 本机 PowerShell 与 CR 实测（`E-R1-01`） |
| **明确结论** | **WSL (`Ubuntu-24.04`) 环境**：已通过 `nvm` 安装 Node `v22.22.3`（及 `v20.20.2`）、`npm 10.9.8`、`corepack 0.34.6`（`pnpm` 未激活）；仅含 OpenJDK 21 **JRE**（无 `javac` / `gradle` / Android SDK）；处于 **NAT 模式**且宿主机存在未镜像的 `localhost` 代理 | WSL 实测（`E-R1-01`） |
| **明确结论** | **Capacitor 7 安卓构建基线**：需 `Node.js 20+`、`JDK 21`、`Gradle 8.11+`、`targetSdkVersion = 35`，可完全由 GitHub Actions `ubuntu-latest` 无头构建签名 Release APK | Capacitor 7 官方文档与 CI 实践 |
| **明确结论** | **`RMXP-Hero` 领域基线与多协议冲突已全部核清**：10 门派、24 阶梯师父、59 武功 + 40 绝招/法术（6 武学槽）、50 级评价（0..49）、三层血量、内力/法力双池、8 装备槽 + #31 自制神兵、69 张地图（36 室外图、9 轻功锚点）、198 NPC（含 150~161 未摆放地府数据）及 12 处原版 Bug / 3 类软锁已完整落盘 | [01-rmxp-hero-analysis.md](file:///D:/projects/wuxia-mud/docs/research/01-rmxp-hero-analysis.md) 与 [cr-domain-review.md](file:///D:/projects/wuxia-mud/docs/research/cr-domain-review.md) |
| **明确结论** | **`/ws` 单项目工作板已在 `D:\projects\wuxia-mud\workspace\` 初始化**，当前 `lease_ttl_sec: 1800`、`git_policy: "ignore-runtime"`；项目尚未执行 `git init` | [config.json](file:///D:/projects/wuxia-mud/workspace/config.json) 与 [protocol.md](file:///C:/Users/youhu/.gemini/config/skills/ws/references/protocol.md) |

### 1.3 洁净室与多协议隔离红线（`D-R1-01` / `D-R1-02` / `D-R2-04`）

经一手审计 `refs/RMXP-Hero/Script/000 - 开源协议.rb` 与 `Script/106 - New_Data.rb`，原参考仓库同时存在 **根目录 GPL-3.0 与内嵌限制性非商用条款（禁止商用、禁止自由再分发）、闭源 Win32 DLL、文曲星原厂提取图块/字体** 的多协议冲突，且混杂金庸/古龙、SNK《侍魂/拳皇》、日漫《龙珠/哆啦A梦》、欧美《泰山》等第三方版权 IP。本项目架构层立下三条不可逾越红线：

1. **严禁脚本导出原库数据**：本仓库**永不编写任何从 `refs/RMXP-Hero` 自动提取/转换武功招式、NPC、剧情或地图数据的导入脚本**。`refs/` 仅作离线只读机制研究目录，彻底列入 `.gitignore` 与 `tsconfig.json` `exclude`，永不进入构建或内容编译管线。
2. **纯洁净室原创重建**：`content/` 下全部世界观、YAML 数据与文案均基于独立抽象的通用规则文档，采用洁净室手工编写或原创模板生成；文档与示例统一遵循**公版武侠文化 + 原创命名基线**（全面剔除金庸/古龙/SNK/日漫等受版权保护专名；文中暂留的 `平安镇` 等黄灯区风味示例名待用户拍板 `02` §6 选项 A 后，在 M0 初始化 `content/packs/` 时统一锁定为 `02` §5.3 原创定名表，如 `安平镇` / `万兽山庄`）。
3. **开源依赖许可审计**：所有第三方运行库严格选用 `MIT / Apache-2.0 / BSD / SIL OFL 1.1` 宽松协议（如 `React`、`Zustand`、`Zod`、`fflate`、`Capacitor`、`inkjs`），严禁混入 GPL / CC BY-NC / 无 License 代码。

### 1.4 本机开发拓扑与真机联调路径（解决 `E-R1-01`）

针对实测“Windows 无 Node、WSL2 为 NAT 模式且 `/mnt/d` 存在跨端 9P I/O 劣化与 `inotify` 失效”的现实约束，明确以下 M0 前置开发方案：

1. **首选开发路径（强烈推荐）：Windows 原生 Node.js 22 LTS + pnpm**
   - 在 Windows 原生安装 `Node.js 22 LTS`，执行 `corepack enable pnpm`，直接在原生 NTFS `D:\projects\wuxia-mud` 运行 Vite/Vitest/Zod 编译器与终端 `pnpm play:cli`。
   - **收益**：消除 `/mnt/d` 9P 跨系统 5~20 倍安装劣化，保证 Vite 文件监听热更（HMR）100% 生效，且 Windows 原生监听 `0.0.0.0:5173` 后同 Wi-Fi 安卓手机可直接访问，零 WSL NAT 转发负担。
2. **备选开发路径（仅当不愿在 Windows 装 Node 时）：纯 WSL 开发受限模式**
   - 必须完成三项硬配置：① 激活 `corepack enable pnpm`；② 在 Windows 用户目录 `.wslconfig` 配置 `networkingMode=mirrored`（同时解决宿主机 `localhost` 代理镜像与局域网手机访问问题）；③ 将 `pnpm` store 目录与 Vite `cacheDir` 显式指向 WSL 原生 ext4 路径（如 `~/.cache/wuxia-mud/`），并接受在 `/mnt/d` 上开启 `server.watch.usePolling` 的高 CPU 折中。
3. **两条安卓真机调试通道（职责分离，避免安全上下文踩坑）**：
   - **通道 A（日常文字排版/逻辑秒级热调）**：Windows 局域网 `http://<LAN-IP>:5173`（或 USB 连接执行 `adb reverse tcp:5173 tcp:5173` 后在手机打开 `http://localhost:5173` 安全上下文）。**明确提示**：安卓 Chrome 在非 HTTPS 的局域网 HTTP IP 下默认禁用 `navigator.serviceWorker` 与 `navigator.storage.persist()`，应用启动时静默降级为普通 IndexedDB 而非报错。
   - **通道 B（完整 PWA 离线验收与 APK 侧载）**：推送分支触发 Cloudflare Pages / GitHub Pages HTTPS 预览站验收 PWA 安装与 `storage.persist()`；M1 起通过 GitHub Actions 自动构建签名 Release APK 直接侧载验证原生离线运行。

---

## 二、安卓手机游玩方案对比与纯文字工程红利

### 2.1 候选方案定义

- **方案 A：纯 Web + PWA**（Vite + `vite-plugin-pwa` 离线缓存 + IndexedDB 存档 + 可选 TWA）
- **方案 B：原生跨端 App**（Flutter / React Native + Expo）
- **方案 C：混合轻量双目标同源方案（推荐底座）**（React 19 + TypeScript + Vite + **Capacitor 7**，通过独立构建目标同时产出 **Web/PWA** 与 **纯离线安卓 APK**）
- **方案 D：其他方案**（D1 微信小程序；D2 本地服务端 + 局域网/Tailscale；D3 Tauri 2 Mobile）

### 2.2 六维度客观量化对比（满分 5 分，已按 `E-R1-13` 校准）

| 评估维度 | A. 纯 Web + PWA | B. Flutter / RN (Expo) | C. TS Web + Capacitor 7（推荐） | D1. 微信小程序 | D2. 本地服务 + 局域网 | D3. Tauri 2 Mobile |
|---|---|---|---|---|---|---|
| **1. 开发迭代速度** | **5.0/5** 毫秒级 HMR | **3.5/5** 原生桥接/构建排错重 | **5.0/5** 日常全按 Web HMR + CLI 试玩，发版才跑 Capacitor | **3.0/5** 专用 IDE 与受限 API | **4.0/5** 需维护双端进程 | **3.0/5** Rust 编译与 NDK 链重 |
| **2. 安卓真机安装与更新** | **4.5/5** 链接直开零感知热更；但国产浏览器桌面快捷方式权限常受限 | **3.5/5** 需配本地 SDK/JDK 或受限于 Expo EAS 免费队列 | **4.0/5** 开发期借 PWA 秒更；正式 APK 经 CI 自动产出无需应用商店/软著，但**每次更新需手动下载覆盖安装且国产 ROM 有侧载确认弹窗** | **1.5/5** 个人主体限游戏类目、软著与版号审核高墙 | **2.0/5** 离开家庭局域网需自配穿透 | **3.0/5** 需 Rust + Android NDK |
| **3. 纯离线游玩与存档可靠性** | **3.0/5** SW 离线可用，但国产 ROM“手机管家清理”或清浏览器缓存易误删 IndexedDB | **5.0/5** 独立沙盒文件系统 + SQLite | **4.8/5** APK 内置静态包零联网运行；`@capacitor/filesystem` 私有目录免疫浏览器清理 + JSON/口令双逃生舱 | **1.5/5** 强依赖微信网络与运行环境 | **1.0/5** 断网不可玩 | **4.5/5** 原生文件系统可靠 |
| **4. 纯文字排版与长文本渲染** | **5.0/5** HTML/CSS 书卷级中文行内链接、混排、色彩层级与长文流最成熟 | **3.5/5** Flutter 大段行内可点混排 `TextSpan` + `TapGestureRecognizer` 生命周期繁琐 | **5.0/5** 与 Web 100% 一致，极简纯文字流渲染零图形负担，体验媲美电子书阅读器 | **3.5/5** WXML/WXSS 行内交互受限 | **5.0/5** 同 Web | **5.0/5** 同 WebView |
| **5. AI 辅助编码友好度** | **5.0/5** TS + React + Tailwind + Vitest 准确率最高 | **3.5/5** Dart/原生桥报错排错成本偏高 | **5.0/5** 98% 代码为纯 TS，无图形/动画样板代码，AI 生成与重构极稳 | **2.5/5** 封闭框架坑多 | **4.0/5** 多余后端样板 | **3.0/5** Rust/NDK 排错链长 |
| **6. 未来云存档/轻量联机平滑度** | **5.0/5** 标准 HTTP/WS | **4.5/5** 支持 HTTP/WS | **5.0/5** 与 Web 同源，挂载 `SyncAdapter` 即可无缝升级 | **4.0/5** 绑定微信云开发 | **3.0/5** 需自建公网服务 | **4.5/5** 可行但引入无必要复杂度 |
| **综合推荐度** | **4.25/5** | **3.72/5** | **4.80/5（首选推荐）** | **2.33/5** | **2.83/5** | **3.83/5** |

### 2.3 纯文字零图形形态带来的工程与体验红利（`#37` 核心减负清单）

将前端彻底瘦身为“零图形纯文字冒险”不仅契合用户心中的经典文字武侠美学，还带来五大可量化的硬核工程红利：

| 维度 | 剥离的图形化历史包袱 | 纯文字形态的替代方案与量化红利 |
|---|---|---|
| **包体与依赖瘦身** | 彻底移除 SVG 双层地图组件、图形坐标 `(x, y)`、立绘/剪影图床、第三方图标库（`lucide-react`/SVG sprite）、图形进度条/SVG 蓄力环、重型动效库（`framer-motion`） | 前端运行时依赖极简（仅 React + Zustand + fflate），纯文字 JS/CSS 产物体积 **`< 120 KB` gzip**；Capacitor 7 Android Release 构建启用 Gradle R8 收缩（`minifyEnabled true` + `shrinkResources true`）后，纯离线 APK 体积可控制在 **`~3.0–4.5 MB`**（未启 R8 约 `5.5–7.5 MB`；可选内置子集化宋体后加 `+1.8–2.5 MB`） |
| **低端/老旧安卓机性能与续航** | 无 SVG 重排、无 Canvas/GPU 图层合成、无复杂逐帧补间动画 | 仅渲染窗口化纯文本流（默认软上限 **`100` 块**，回看期冻结头部淘汰），在 Android 10/11 老旧 WebView（Chromium 83–103）上依然稳定 **60fps 丝滑长滚动**，静置阅读 CPU/电量占用趋近于 0 |
| **M0 交付与调试效率** | 无需为 UI 图标、地图连线算法、进度条窄屏溢出反复调像素 | 架构层原生赠送 **终端 CLI 试玩器（`apps/cli-runner` / `pnpm play:cli`）**：不启浏览器、不连手机即可在终端里实打实游玩整个江湖并跑自动化纯文本剧本回归 |
| **多端无障碍与单手读感** | 消除图形色块在单色主题下的语义坍缩与图形按钮挤占正文空间 | 天然回归“书卷阅读流”：正文字号无级缩放（14–22px）永不崩版面，宣纸/夜墨/复古终端三主题仅切文字色彩与底色即可达到 WCAG AAA 级可读性 |
| **内容创作聚焦度** | 创作者填新门派/地图不再需要摆像素坐标 `(x, y)` 或配立绘资源 | 只需专心写高质量武侠文字描写、招式评书文案与纯文字方位连接，内容扩充速度提升一倍以上 |

### 2.4 针对国产安卓机、字体与旧版 WebView 的工程现实清单

1. **国产 ROM 侧载与覆盖升级现实（`E-R1-06` / `E-R1-13`）**：
   - HyperOS/MIUI、HarmonyOS（纯净模式）、ColorOS、OriginOS 安装个人签名 APK 时会弹出“未备案/未知来源风险提示”，仅首次及覆盖更新时放行一次即可；HarmonyOS 需在安全设置开启“允许安装外部来源应用”，纯血鸿蒙 NEXT 暂不兼容 APK，可通过同步发布的 PWA 形态游玩。
   - **`AndroidManifest.xml` 备份策略显式配置**：设置 `android:allowBackup="false"`（或通过 `dataExtractionRules` 排除 `.tmp` 仅备份稳定主槽），防止厂商云备份把半写入临时文件回灌污染 `Directory.Data`，同时引导玩家用「江湖密令」/ JSON 导出确定性换机。
2. **中文字体与离线宋体预算（协同 `04` / `E-R1-10`）**：
   - 国产安卓 ROM 系统层通常仅预装无衬线黑体，无系统中文宋体。约定：**M0–M1 仅使用系统清晰黑体 + 等宽字体栈（`0 KB` 额外包体，绝不放无效假开关）；M2/M3 若启用“书卷宋体”切换，内置 `SIL OFL 1.1` 许可的子集化 `Noto Serif SC` WOFF2（常用 + 武侠生僻字约 4,500 字，`+1.8–2.5 MB`）**。
3. **旧版 Android System WebView 兼容底线（`E-R1-13`）**：
   - 根容器高度样式采用 `height: 100vh; height: 100dvh;` 双写并辅以 JS `window.innerHeight` 注入 `--app-height` 兜底；存档口令压缩采用纯 JS `fflate`（MIT），不依赖原生 `CompressionStream`。

---

## 三、总体软件架构（零图形三层解耦与构建隔离）

### 3.1 零图形三层架构总览图

```mermaid
flowchart TB
    subgraph L3["Layer 3: 纯文字表现层与多端运行壳"]
        MobileUI["apps/mobile-web (React 19 极简纯文字竖屏壳)\n纯文状态行 / 语义文本流 / 行内可点词 / 底部文字指令行"]
        CliUI["apps/cli-runner (Node 终端纯文字试玩与剧本回归壳)\nANSI 纯文字渲染 + 短指令输入"]
        Store["Zustand 双轨状态桥接\ncommittedState 落盘态 + presentedFrame 逐行播控游标"]
        Adapter["PlatformAdapter 平台抽象接口"]
        WebImpl["build:pwa 目标\nvite-plugin-pwa + IndexedDB + HTTPS"]
        CapImpl["build:cap 目标 (禁用 SW)\nCapacitor Filesystem 私有目录 + Haptics + 返回键"]
        MobileUI --> Store --> Adapter
        Adapter --> WebImpl
        Adapter --> CapImpl
    end

    subgraph L1["Layer 1: Core Engine 纯逻辑内核 + 纯文本语义格式化器 (packages/engine)"]
        CmdParse["Pure-Text Command Normalizer\n行内点选 / 快捷词条 / MUD短指令 -> GameCommand"]
        Dispatch["Command Dispatcher\nstep() & stepBatch() & resolveOfflineSession()"]
        Formatter["PureTextFormatter (零 DOM)\nGameEvent[] -> TextBlock[] (TextSpan[])"]
        Query["EngineQuery 纯文字只读选择器\n结构化纯文题头 / 房间快捷摘要 / 列表视图 / 纯全角栅格迷雾简图"]
        Combat["回合战斗 FSM\n三次方攻防 / 三重全免 / 内外伤 / 法术反弹 / 劈不劈"]
        Train["修炼与离散时钟子系统\n请教 / 练功 / 打坐 / 冥思 / 吸气疗伤 / virtualTimeSec"]
        Cond["声明式条件评估与解释器 (零 eval)"]
        Save["存档序列化 / Checksum / 迁移链 / WXM1 密令"]
        PRNG["确定性可序列化 Xoshiro128** PRNG"]
        CmdParse --> Dispatch
        Dispatch --> Combat
        Dispatch --> Train
        Dispatch --> Cond
        Dispatch --> Save
        Dispatch --> PRNG
        Dispatch --> Formatter
        Query -.-> Combat
        Query -.-> Cond
    end

    subgraph L2["Layer 2: Content-as-Data 纯文字领域分包与校验层"]
        YAML["content/core + content/packs/<pack_id>/*.yaml\n纯文字方位拓扑 / 可选 ASCII 简图 / extends 原型继承"]
        Schema["packages/content-schema\nZod Schema + L1~L5 校验器 + Bundle 编译器"]
        Bundle["静态索引化 ContentBundle JSON\n含 content_hash 溯源"]
        YAML --> Schema --> Bundle
    end

    Store -->|"GameCommand / RawTextCmd"| CmdParse
    CliUI -->|"RawTextCmd"| CmdParse
    Formatter -->|"TextBlock[]"| Store
    Formatter -->|"TextBlock[]"| CliUI
    MobileUI -->|"纯文字只读查询"| Query
    Bundle -.->|"只读 ContentRegistry"| Dispatch
    Bundle -.->|"只读 ContentRegistry"| Query
```

### 3.2 `build:pwa` 与 `build:cap` 构建彻底分流（解决 `E-R1-02`）

Capacitor 7 在 Android 上默认通过 `WebViewAssetLoader` 将内置资源映射在 **`https://localhost/`**。若将 PWA Service Worker 混入 APK，覆盖安装新版 APK 后旧 SW 仍会拦截 `https://localhost/` 并从 WebView Cache Storage 返回旧版 JS/内容包，引发升级锁死甚至白屏。故强制拆分为两个独立构建管线：

| 构建目标 | 命令与环境变量 | `vite-plugin-pwa` | Vite `base` 路径 | 运行时 SW 策略 |
|---|---|---|---|---|
| **Web / PWA** | `BUILD_TARGET=pwa pnpm build:pwa` | **启用**（Workbox 预缓存 + 提示更新） | 按部署环境注入（GitHub Pages `/wuxia-mud/`，Cloudflare Pages `/`） | 正常注册 SW；启动时请求 `navigator.storage.persist()` |
| **Capacitor APK** | `BUILD_TARGET=cap pnpm build:cap` | **彻底禁用**（零 `sw.js` 产物输出至 `dist-cap/`） | 固定 `/`（对齐 `https://localhost/`） | 入口检测 `Capacitor.isNativePlatform()` 时主动执行 `navigator.serviceWorker?.getRegistrations()` 清理历史残留 SW |

### 3.3 依赖方向硬约束与领域分包目录蓝图（解决 `E-R1-12`）

为彻底消除多 Agent / 多任务在 `/ws` 下的段前缀 Scope 锁冲突，**`content/` 采用 `core/` 共享底座 + `packs/<pack_id>/` 按门派/区域正交分包**，并新增轻量 `apps/cli-runner`：

```text
D:\projects\wuxia-mud\
├── workspace/                     # /ws 隔离工作板（BOARD.md, tasks/, runs/<YYYY-MM>/<id>/, locks/）
├── refs/                          # 外部参考只读隔离区（列入 .gitignore 与 tsconfig exclude）
├── docs/research/                 # 调研与架构设计文档
├── packages/
│   ├── content-schema/            # Zod Schema、Condition/Effect AST、extends 编译器、L1~L5 Lint CLI
│   └── engine/                    # 纯 TS 引擎 + PureTextFormatter + MUD 短指令解析（排除 DOM，禁业务 ID 硬编码）
├── content/
│   ├── core/                      # 全局共享底座（仅改动全局规则时触碰）
│   │   ├── balance.yaml           # 攻防/法术/修炼/时钟/经济参数与 paceMode 预设
│   │   ├── realms.yaml            # 50 级评价(0..49)、6 级轻重、11 级伤势、6×8/3×6 战报词库
│   │   ├── archetypes.yaml        # NPC / 喽啰 / 商贩 / 以物换物事件原型模板
│   │   ├── basic-skills.yaml      # 11 门基本功与知识武学
│   │   └── common-items.yaml      # 通用食物、饮水、金创药、生肌膏、基础装备
│   └── packs/                     # 正交领域内容包（每包独立 /ws scope，多任务零锁冲突！）
│       ├── world-hub/             # 失落的世界枢纽、东海/南海、9 处轻功锚点、纯字符世界简图
│       ├── pingan-town/           # 平安镇 19 场景、镇民 NPC、义工/运石/捕快/杀手/钓鱼/隐藏交换
│       ├── sect-bagua/            # 八卦门：驻地纯文拓扑、3 师父阶梯、门派武学与绝招
│       ├── sect-taiji/            # 太极门：驻地、师父阶梯、武学与7绝招、秘籍奇遇
│       ├── sect-maoshan/          # 茅山派：三系法术与12法术绝招、跨派令牌师父、捐赠确认
│       ├── sect-xueshan/          # 雪山剑派：驻地、师父阶梯、献胆解锁第6剑
│       ├── sect-others/           # 花间/红莲/玄影/万兽/逍遥派（按 02 §5.3 洁净室定名，可继续拆独立子包）
│       ├── side-forge-home/       # 铸剑谷(4兵器连考 + 自制神兵#31 + 修复步行出口) & 桃花源家园
│       └── endgame-main/          # 八大坛连环除恶、六块三角石板、时空尽头三结局与11称号
├── apps/
│   ├── cli-runner/                # 极简 Node 终端纯文字试玩器 & 自动化剧本回放（消费同一套 TextBlock[]）
│   └── mobile-web/                # Vite + React 19 + TS + Zustand + Tailwind + PWA + Capacitor 7（零图形/零图标库）
│       ├── src/
│       │   ├── ui/                # 极简纯文字竖屏视图（结构化题头 / 文本流渲染器 / 底部情境指令行 / 原地纯文覆盖页 Overlay）
│       │   ├── store/             # committedState + presentedFrame 双轨 Store
│       │   └── platform/          # PlatformAdapter（Web / Capacitor）
│       ├── android/               # Capacitor 7 安卓原生工程（M1 即建库验收）
│       ├── capacitor.config.ts    # webDir: 'dist-cap'（严禁含 server.url）
│       └── vite.config.ts         # 按 BUILD_TARGET 分流 pwa / cap
├── tools/
│   └── balance-sim/               # 无头蒙特卡洛战斗 + 10 门派可达性 + 年龄曲线模拟器
├── .github/workflows/
│   ├── ci.yml                     # typecheck + content:lint + engine:test + balance:sim + cli 剧本回归
│   └── android-apk.yml            # Capacitor 7 + JDK 21 + 持久化 Release Keystore 自动出包
├── .gitignore                     # 含 refs/、dist-pwa/、dist-cap/、*.jks、*.keystore、assets/public/ 等
├── pnpm-workspace.yaml
└── package.json
```

---

## 四、Core Engine 核心引擎、结构化纯文本流与原版数值契约

### 4.1 引擎核心契约：`Structured Pure-Text Stream` + 统一指令归一 + 纯文字选择器（`#37` 核心升级）

#### 1) 结构化纯文本语义流（`TextBlock[]` & `TextSpan[]`）
引擎核心仍保持语义事件驱动（`step -> { nextState, events: GameEvent[] }`），同时在 `packages/engine` 内置零 DOM、确定性的 **`PureTextFormatter`**，将所有事件实时格式化为可供手机前端、浏览器阅读器、乃至终端 CLI 直接渲染的**结构化纯文本流**：

```typescript
export type TextBlockKind =
  | 'room_header'      // 场景标题 + 时辰 + 分级折叠的在场人物与去向（支持首访详景/熟路简景）
  | 'narration'        // 环境描摹、行动结果、奇遇叙事（内含可点【意象词】）
  | 'dialogue'         // 人物对白（说话人称号 + 多段连续台词）
  | 'combat_turn'      // 四拍评书战报（经 beats[] 逐拍落字，并在 applyFrameAtBeat 拍同步刷新纯文气血）
  | 'system_notice'    // 升级、境界突破、得失物品、饥渴中断、存档回执
  | 'prompt_choices'   // 对话分支 / 战后「劈/不劈」/ 逐项 confirmSpec 纯文字确认选项块
  | 'ascii_box';       // 按需呼出的纯全角栅格迷雾简图（宽 ≤ 14 全角格 / ≤ 28 半角列，封顶 15px 零折行）

export type TextSpanKind =
  | 'plain'            // 普通正文
  | 'emphasis'         // 招式名、秘籍名、关键着墨强调
  | 'entity_link'      // 可点人物/物件（点按派发 INTERACT_NPC / INSPECT_ENTITY）
  | 'exit_link'        // 可点方位出口（如 北[商业街]，点按派发 MOVE）
  | 'inspect_link'     // 正文行内可点意象词（如【老水井】，点按派发 INSPECT_SCENE_OBJECT）
  | 'damage'           // 外伤/内伤/法术反弹警示色（配合括号/符号双编码）
  | 'heal'             // 气血/内力/内伤恢复正向色
  | 'warning'          // 危险提示、饥渴/内伤告警、未满足条件锁标文案
  | 'realm_rank';      // 50 级武功评价词（如「震古烁今」「返璞归真」带阶梯色标；注：原库 42 档作“震古铄今”）

export interface ConfirmSpec {
  warningText: string;            // 独立置顶警示行（如劈杀按 npc.kill_morals_delta 极性动态生成！）
  confirmLabel: string;           // 确认词条（简短防 360px 折行，如 "确认斩杀"）
  cancelLabel: string;            // 取消词条（如 "收剑饶命"）
  cooldownMs: 400;                // 第一步与第二步变形均强制施加 400ms 防连点锁
}

export interface CombatBeat {
  beatKind: 'opening' | 'exchange' | 'impact' | 'posture'; // 起势 -> 拆招 -> 定伤 -> 态势四拍
  spans: TextSpan[];
  applyFrameAtBeat?: boolean;     // 仅在第 3/4 拍置 true，防止第 1 拍起势即扣血剧透！
}

export interface TextSpan {
  kind: TextSpanKind;
  text: string;
  command?: GameCommand;          // 仅 *_link 携带，点击直接归一化派发
  confirmSpec?: ConfirmSpec;      // PT-E1-03：挂在具体高危选项上（如 [手起刀落]），不影响同块安全选项（如 [收剑饶命]）
  disabledReason?: string;        // 条件未满足时的纯文字锁标说明（如「需悟性≥25 · 当前20」）
  meta?: { realmTier?: number; severity?: 'info' | 'warn' | 'danger' };
}

export interface TextBlock {
  id: string;
  seq: number;
  kind: TextBlockKind;
  replaceKey?: string;            // PT-E1-03：相同 replaceKey 原地覆写旧块（用于连续修炼动态跳字防刷屏）
  spans: TextSpan[];
  beats?: CombatBeat[];           // PT-E1-03：仅 combat_turn 使用，驱动四拍逐拍落字与扣血同步
  frameSnapshot?: CombatFrameSnapshot; // 随 applyFrameAtBeat 拍生效的敌我纯文状态快照
}
```

#### 2) 统一纯文字指令模型（Pure-Text Command Dispatch）
无论玩家通过何种纯文字交互触发动作，最终全部归一化为同一套强类型确定性 **`GameCommand`** 联合类型，彻底消除多入口逻辑分叉：
- **入口 1：点正文行内可点词**（`TextSpan.command`：`【老水井】` -> `INSPECT_SCENE_OBJECT`、`白术郎中` -> `INTERACT_NPC`、`北[商业街]` -> `MOVE`）；
- **入口 2：点底部常驻情境纯文快捷行**（探索态常驻 `[去向(N)] · [人物(N)] · [←来路] · [环顾]` 及原地展开的 `[打坐]` `[冥思]` `[练功]` `[轻功]` `[舆图]`；战斗态 `[普攻]` `[绝招]` `[加力/法点]` `[吸气]` `[服药换装]` `[调招]` `[逃跑]`）；
- **入口 3（可选高级/CLI 模式）：经典 MUD 短指令解析器**（`parseTextCommand(input, state, reg) -> GameCommand | ParseHint`，支持 `n/s/e/w/北/南/东/西`、`back/退`、`l/看`、`dazuo/打坐`、`mingsi/冥思`、`fly/轻功`、`map/舆图`、`save/存档`、`help/帮助`），兼顾老 MUD 玩家与终端自动化测试！

#### 3) 核心演进、可中断修炼步进与纯文字只读查询接口（闭环 `E-R1-07` / `PT-E1-03` / `PT-D1-02` / `PT-D1-04`）

```typescript
// 1. 单步状态演进 + 同步产出结构化纯文本块（纯函数，禁 Math.random / Date.now / DOM）
export function step(
  state: GameState,
  command: GameCommand,
  registry: ContentRegistry,
): EngineStepResult; // { nextState, events, textBlocks: TextBlock[], accepted, rejectReason? }

// 2A. 可中断分片步进迭代器（用于前台动态连续修炼：UI 每 250~350ms 调 nextStep() 并以相同 replaceKey 原地跳字，玩家随时点 [收功停下] 优雅停在已完成步数！）
export function createBatchStepper(
  state: GameState,
  plan: BatchPlan,          // { kind: 'learn' | 'practice' | 'meditate_fp' | 'meditate_mp' | 'walk_path'; granularity: 'single' | 'one_step' | 'until_stop'; maxSteps; target? }
  stopPolicy: StopPolicy,   // { stopOnEncounter: true; stopOnBreakthrough: true; minHungerRatio?: number; minThirstRatio?: number; minHpRatio?: number }
  registry: ContentRegistry,
): { nextStep: () => BatchTickResult }; // 每步返回 { nextState, textBlock(含 replaceKey), done, stoppedBy? }

// 2B. 同步瞬时批处理（用于 [一键快进至突破] 或步进寻路 walk_path，直接收敛为单块古风小结）
export function stepBatch(
  state: GameState,
  plan: BatchPlan,
  stopPolicy: StopPolicy,
  registry: ContentRegistry,
): BatchStepResult;         // { nextState, events, textBlocks, executedSteps, stoppedBy: StopReason }

// 3. 离线闭关确定性结算（带时钟回拨防护、食水冻结与年龄门禁保护）
export function resolveOfflineSession(
  state: GameState,
  nowUnixMs: number,
  registry: ContentRegistry,
): EngineStepResult;

// 4. 结构化纯文字状态题头（替代超宽单串，确保中后期五位数三资源在 328px 下零折行！）
export interface StatusHeaderVM {
  locationText: string;           // 顶栏左端截断省略（text-overflow: ellipsis）
  timeText: string;               // 如 "申时"
  realmText: string;              // 如 "震古烁今"
  hpText: string;                 // 常规 "血320/360(伤)"，超万自动紧凑 "血1.2万/1.4万(伤)"
  fpText: string;                 // 常规 "内180(+20)"，超万紧凑 "内3.2万(+180)"
  mpText?: string;                // 仅 maxmp > 0 渐进浮现：如 "法2.8万(+90)"
  alerts: string[];               // 如 ["内伤二成", "饥渴<20%"]
  combatHeader?: { selfLine: string; enemyLine: string };
}

// 5. 统一纯文字只读选择器（零图形参数）
export interface EngineQuery {
  selectStatusHeader(state: GameState, reg: ContentRegistry): StatusHeaderVM;
  formatCliStatusLine(header: StatusHeaderVM): string; // 专供 apps/cli-runner 单行终端打印
  selectRoomQuickSummary(state: GameState, reg: ContentRegistry): RoomQuickSummaryVM;
  // 返回当前房间常驻去向列表、在场人物分组（超 4 项分级折叠）、以及 previousNodeId 对应的 [←退回来路]
  selectSceneTextView(state: GameState, reg: ContentRegistry): SceneTextVM;
  selectAsciiMap(state: GameState, scope: 'region' | 'world', reg: ContentRegistry): TextBlock;
  selectFlyAnchorsTextList(state: GameState, reg: ContentRegistry): FlyAnchorTextItem[];
  selectNpcTextSheet(state: GameState, npcId: string, reg: ContentRegistry): NpcTextVM;
  selectDialogueTextFrame(state: GameState, dlgState: ActiveDialogue, reg: ContentRegistry): DialogueTextVM;
  selectCombatTextDeck(state: GameState, reg: ContentRegistry): CombatTextDeckVM;
  // 动态导出各动作消耗标注（'·免' | '·限1' | '耗合'）及加力 fpPlusCycle / 法点 mpPlusCycle（≤4 档）
  selectCharacterTextSheet(state: GameState, reg: ContentRegistry): CharacterTextSheetVM;
  selectSkillsTextList(state: GameState, reg: ContentRegistry): SkillTextItem[]; // 含条件显现的 [冥思] 与批量粒度循环
  selectInventoryTextList(state: GameState, reg: ContentRegistry): InventoryTextVM;
  selectJournalTextList(state: GameState, reg: ContentRegistry): JournalTextVM;
  selectSectAffinityHints(innateStats: InnateStats, reg: ContentRegistry): SectAffinityHint[];
  previewEquipTextDiff(state: GameState, itemInstanceId: string, reg: ContentRegistry): string[];
  explainConditions(state: GameState, cond: ConditionExpr, reg: ContentRegistry): ConditionExplanation[];
}
```

- **拥挤房间分级折叠与「首访详景 / 熟路简景」（`PT-D1-02` / `PT-D1-07`）**：
  - 针对实测高密度房间（如单图 18 名 NPC 或 7 名 NPC + 10 处门户的商业街），`PureTextFormatter` 硬性规定：当在场人物 `> 4` 或去向 `> 4` 时，正文 `room_header` 仅置顶展示最多 **4 项高优项**（带任务标 `!`/师长/主干大道优先），其余折叠为可点纯文词条 `[尚有 N 位在场人物 ▾]` / `[其余 N 处门户 ▾]`（点击原地按「师长 / 商贩 / 镇民 / 室内门户」分组展开），彻底杜绝方括号按钮墙。
  - 引擎 `GameState.config.briefMode` 默认启用 **`'first_full_revisit_brief'`（经典 MUD 首访详景 / 熟路简景）**：首次踏足节点输出完整散文描摹，复访默认仅输出单行紧凑题头（`【商业中街】· 见：7人 · 去向：10处`），随时点底部 `[环顾]` 复看全文，彻底消除跑图刷屏疲劳。
- **`GameState.previousNodeId: string | null` 严格清零不变量（`PT-E1-03`）**：
  - 用于驱动底部常驻 `[←退回某地]` 一键回退；引擎单测强制保证在**施展轻功飞渡、剧情强制传送、战败还阳回老家、经过 `one_way: true` 单向出口、或进出独立秘境**时立即将 `previousNodeId` 置为 `null`，杜绝跨地图瞬移越狱漏洞。
- **确定性 PRNG 与四拍战报无剧透播控（`committedState` vs `presentedFrame`）**：
  - 内置可序列化 `Xoshiro128**`（存入 `state.rngState`）。
  - `combat_turn` 按 `beats[]` 四拍（起势 → 拆招 → 定伤 → 态势）逐拍落字；仅当播放游标走到 **`applyFrameAtBeat: true` 的第 3/4 拍**时才把 `frameSnapshot` 写入 `presentedFrame` 刷新顶部纯文气血数字，确保第 1 拍绝不提前剧透，而权威 `committedState` 已在后台即时落盘防强杀丢档。

### 4.2 原版核心数值与机制契约（完整保留 CR Round 1–3 全部已签收基线）

#### 1) 属性、三层血量、双池、8 装备槽与 50 级评价
- **先天与后天**：
  - 创角先天四维（膂力/敏捷/悟性/根骨）每项 `10–30`、总和 `80`；性别支持 `0(男) / 1(女) / 2(？)`；
  - 隐藏先天容貌 `base_fac = rand(20) + 30 - base_str`（区间 `0–39`），先天福缘 `base_luc = rand(20) + 10`（区间 `10–29`）；
  - 后天四维 = 先天 + 对应基本功 `/10` + 装备 + 临时增益（上限 `255`）；容貌 8 档（16 岁前固定显示“一脸稚气”）；福缘上限 `250`。
- **三层血量 & 双能量池**：
  - `hp ≤ maxhp ≤ full_hp`（外伤扣 `hp`，内伤扣 `maxhp`）；`full_hp = 100 + maxfp/4 + (min(age,29)-14)*20`（含特定门派教义 `age >= 20` 额外加成钩子）；
  - 内力 `fp / maxfp / full_fp`（上限 `65,535`）+ `+加力`（`0..fp_kf_lv/2`）；
  - 法力 `mp / maxmp / full_mp`（上限 `65,535`）+ `+法点`（`0..mp_kf_lv/2`）。
- **道德双坐标严格解耦（`PT-D1-01`）**：
  - **主角 `actor.morals`**：以 **`128`** 为正邪中线（`>= 128` 正派，`< 128` 恶人，正派结局 `>= 160`，大恶结局 `< 100` 且击杀关键僧侣）。
  - **NPC `alignment` + `kill_morals_delta`**：NPC **严禁**套用 128 坐标，拆分为 `alignment: 'righteous' | 'neutral' | 'evil'`（决定正派遇正派切磋留手及人物风评）与有符号斩杀道德变化量 **`kill_morals_delta: number`**（对齐原版 `enemy.morals` 语义：斩杀恶徒为**正增益**如 `+3..+5` 反增主角侠义道德；斩杀中立为 `0`；斩杀正道为**负扣减**如 `-2..-10`，当主角本身已为恶人 `< 128` 时杀正派扣减减半 `Math.trunc(delta / 2)`）。
  - **动态劈杀警示文案**：`PureTextFormatter` 必须按 `kill_morals_delta` 极性动态生成 `confirmSpec.warningText`——斩恶徒提示“除暴安良、增进正气，但其人永绝江湖”，杀正道才警示“折损阴德、永绝江湖”，严禁对恶徒硬编码“损阴德”！
- **6 武学装配槽与严格匹配规则**：
  - 槽位：`[unarmed, weapon, dodge, force, parry, magic]`；已学武功上限默认 `20`（配置化）。
  - 有效等级：`effLv = floor(basicLv / 2) + specialLv`（单门上限 `255`，单系最大有效等级 `382`）。
  - **严格退化规则**：所持武器类型与兵刃武功不匹配时，攻击退化为对应基本兵刃（有效等级 `floor(basicLv / 2)`）；招架槽武功与当前生效攻击武功不一致时，招架退化为 `floor(basic_parry / 2)`。
- **50 级武功评价公式（索引 `0..49`）**：
  - `S = floor((attack_kf_lv + floor((dodge_kf_lv + parry_kf_lv) / 2)) / 3)`，`realmIndex = min(floor(S / 5), 49)`。
  - 达 `49 返璞归真`（`S >= 245`）最低条件：三系均有效等级 `E = 368`（基本功 `246` + 门派武功 `245`，升级至 `246` 需 `exp >= floor(245^3 / 10) = 1,470,612`）。
  - 6 级出手轻重：`atk_level = min(floor((str + atk + fp_plus/2) / 20), 5)` -> `["极轻","很轻","不轻","不重","很重","极重"]`。

#### 2) 回合制纯文字战斗状态机（区分免费动作、禁战中疗伤、三次方攻防与法术反弹）

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> INIT: START_COMBAT (随机先手)
    INIT --> PLAYER_TURN: 玩家先手
    INIT --> ENEMY_TURN: 敌方先手

    PLAYER_TURN --> PLAYER_TURN: 免费动作 (加力/法点/吸气/吃药/换装/调招)*
    PLAYER_TURN --> RESOLVE_PLAYER: 耗回合动作 (普攻 / 绝招与法术 / 逃跑)
    RESOLVE_PLAYER --> CHECK_END: 三次方命中 -> 闪/招/影分身三重全免 -> 伤害与内外伤 / 法术反弹

    ENEMY_TURN --> RESOLVE_ENEMY: 敌方 AI (classic / plus 吃药吸气与修复版施法判定)
    RESOLVE_ENEMY --> CHECK_END

    CHECK_END --> NEXT_TURN: 双方存活且未逃脱
    NEXT_TURN --> PLAYER_TURN: 轮到玩家 (结算燃烧/僵直/冷却)
    NEXT_TURN --> ENEMY_TURN: 轮到敌方

    CHECK_END --> POST_COMBAT_CHOICE: 敌方倒地 (非切磋/非必死Boss -> 纯文二次确认“劈/不劈”)
    POST_COMBAT_CHOICE --> VICTORY: 劈(入kill_list/按kill_morals_delta结算道德/推坛主与杀手任务) 或 不劈(保留金钱/普品/石板)
    CHECK_END --> DEFEAT: 玩家倒地 (正派遇正派留手不死; 否则还阳家中清空未交任务)
    CHECK_END --> FLED: 逃跑成功
    VICTORY --> [*]
    DEFEAT --> [*]
    FLED --> [*]
```

> `*` **回合消耗、法点操控与战斗入口统一策略（`D-R1-07` / `D-R2-03` / `PT-D1-04`）**：
> - `combatFreeActionMode` 支持 **`'balanced'`（推荐默认：加力/法点/调招免费，吃药限每回合 1 次或耗回合）**与 **`'classic_free'`（经典怀旧：吸气/加力/法点/吃药/换装/调招均不耗回合）**；`EngineQuery.selectCombatTextDeck` 实时导出每个动作的 `actionCostTag`（`'·免' | '·限1' | '耗合'`），前端严禁写死 `·免`。
> - **茅山法点与冥思全闭环**：当 `maxmp > 0` 时，战斗指令栏同步暴露 `SET_MP_PLUS`（`法点` `≤ 4` 档循环词条，与 `SET_FP_PLUS` 对等），武学页与快捷行渐进浮现 `[冥思]`（`meditate_mp`）入口。
> - **战中绝对禁止内力疗伤（治内伤 `maxhp -> full_hp`）**：战斗内恢复内伤仅能使用金创药/生肌膏类物品；
> - `npcCombatEntryMode`：**推荐默认采用 `'dual'`（「安全切磋 + 生死决斗」双入口）**以降低手机单手误触风险与萌新挫败感——引擎硬性规定切磋模式零掉落、不推进任务与杀手/坛主计数、败北无惩罚且不触发「劈/不劈」；决斗模式完整还原原版奖惩与「劈/不劈」；同时在创角/设置页的「经典怀旧模式」保留 `'single'`（原版单一「战斗」入口）供自由切换。

- **核心战斗数学模型（全量对齐 `01` 并修复原版 Bug）**：
  1. **三次方战力权重 `kf_power(type)`**：攻 `attr1 = max(hit + attack_kf_lv + kf_ap, 0)`, `attr2 = 100 + floor((agi - 30)/2)`；闪 `attr1 = max(eva + dodge_kf_lv + kf_dp, 0)`, `attr2 = 100 + floor((int - 30)/2)`；招 `attr1 = max(eva + parry_kf_lv + kf_pp, 0)`, `attr2 = 100 + floor((str - 30)/2)`；`kf_power = floor((floor(attr1^3 / 300) + (attr1 == 0 ? floor(exp/200) : floor(exp/100))) * attr2 / 100)`。
  2. **三重完全免伤判定**：① 轻功闪避（`Miss.1`，僵直/定身时 `eva_para / 3`）→ ② 招架完全格挡（`Miss.2`，定身时 `parry_para / 3`）→ ③ 影分身概率残影（`Miss.3`，`max(efflv/5, 30)%`）。
  3. **物理与内伤计算**：加力 `fp_add = min(fp, fp_plus)`，**持兵器时 `fp_add = floor(fp_add / 6)`**（空手不衰减）；`rand(damage) > target.pdef` 时造成内伤 `damage - target.pdef`（**空手仅 25% 概率触发内伤**）；吸血被动按 `floor(lv * damage / 100)` 回血。
  4. **法术对抗与内力反弹（修复 Ruby 整型截断 Bug）**：命中先乘后除 `user_para = floor(((floor(exp/500000) + 1) * mp_kf_lv^3 + exp) * clamp(m_hit, 20, 500) / 100)`，`target_para = floor(target.exp * 4 / 3)`；伤害先乘后除 `m_damage * 2 * mp_plus / 100`；当 `user_dmg < target_dmg` 触发**内力反弹自伤**：`floor((target_dmg - user_dmg + target.fp_plus) * m_damage / 100)`；支持三连法术（`hits: 3`）；强化版敌方施法 AI 修复为 `hit_rate = 100 - fail_rate`。
  5. **逃跑公式**：`rand(actor.agi + 20 + 10 * failCount) >= enemy.agi`，Boss 战不可逃跑。
  6. **全量评书战报词库**：6 类伤型 × 8 档物理伤词 + 3 系法术 × 6 档法术伤词 + 11 档内外伤态 + 16 受击部位 + 6 级出手轻重。

#### 3) 修炼循环与 12 处原版 Bug / 3 类软锁强制免疫
- **请教 / 练功 / 打坐 / 冥思 / 吸气 / 疗伤**全部按 `01` §4.3 精确参数化（`exp >= lv^3/10`、升级 `(lv+1)^2`、练功须 `maxhp == full_hp` 且 `maxfp >= eff_lv * 10`、打坐/冥思蓄满 `2 * max` 突破 `+1`、非战疗伤须 `fp_kf_lv >= 45` & `maxfp >= 150` & `fp >= 100` & `maxhp >= full_hp/3`）。
- **引擎层强制免疫全部已知原版缺陷（写入 M1 必跑回归单测）**：
  1. 法术命中/伤害与三大任务奖励采用安全浮点/先乘后除（杜绝 `xy/(x+y)^2` 与 `m_para/100` 归零）；
  2. 烟幕/变鹰/红莲出世类 Buff 统一由 `StatusEffectInstance { stat, appliedDelta, remainingRounds }` 记录真实生效增量，到期精确回滚；
  3. 缴械类绝招（对应原版 `落英缤纷`）改为**本场战斗临时缴械**，严禁永久销毁背包武器或自制神兵；
  4. 神兵重铸基于空白对象重新构建词条，零旧词缀叠加残留，`rand(max(1, ...))` 防高福缘崩溃；
  5. 关键信物入独立 `keyCollectibles` 不占 20 格背包、不可丢弃/出售/烧毁；普通满包掉落自动转入 `overflowStash` 暂存箱，绝不静默蒸发；
  6. 商店数量边界钳制、当铺空包安全判空、结局文本严格由单一 `ending_id` 驱动、铸剑谷补全步行出口，且读档默认**保留玩家当前节点与已穿戴装备**（摒弃原版 `Scene_Begin.rb:280` 强制传回家中并卸装痛点）。

#### 4) 15 秒心跳转离散虚拟时钟换算表（完整保留 `D-R2-01` 精确核验口径）

彻底摒弃后台 15s 轮询线程，使用单调递增的 **`virtualTimeSec`（离散虚拟秒）** 统一锚定 `digesting`、年龄、昼夜时辰与任务冷却，并**严格区分“前台普通批量修炼”与“离线挂机/深度闭关”**：

| 行动 / 机制 | 推进 `virtualTimeSec` 精确粒度 | 食水与 `digesting` 规则 | 关键边界与年龄实算核验 |
|---|---|---|---|
| **节点移动（步行 1 步）** | `+15s`（1 周期） | 扣食/水 `-1`；均 `>0` 自动回血/内伤/内力/法力 | **饥渴归零绝不扣血致死**，仅停止自然回复与阻断前台普通修炼 |
| **轻功飞渡（9 锚点）** | `+30s`（2 周期） | 扣食/水 `-2`，额外耗内力 `200`（室外 + 有效轻功 `≥30`） | 室内或内力不足由纯文字列表灰显并说明门槛 |
| **交谈 / 查看 / 交易 / 调招 / 看舆图** | `+0s` | 不消耗食/水 | 保障纯阅读与思考零时间焦虑 |
| **战斗过程** | 战中冻结食/水；战后计 `+30s` | 战中不扣食/水（`$eat_flag = false`），战后推进冷却与年龄钟 | 防止持久战中途因饥渴中断体验 |
| **前台批量请教 / 练功（`stepBatch`：`learn`/`practice`）** | **按武功实际升级粒度计**：每升满 **1 级** 推进 **`+180s`**（不足 1 级按比例折算，单批下限 `+15s`） | **前台温和耗食水**：每推进 `60s` 扣食/水各 `-1`（`cultivation_hunger_interval_sec: 60`）；默认 `minHungerRatio / minThirstRatio = 0.20`，**低于 20% 自动中断并输出纯文字补给提醒**；归零阻断普通修炼 | 6 门起步武功练至 40 级（240 级）= `43,200s`（流畅 `+2 岁→16 岁` / 经典 `+1 岁→15 岁`，稳留 `<18 岁` 奇遇窗口）；6 门核心练至 150 级（900 级）= `162,000s`（流畅 `+7.5 岁→~21.5 岁`），杜绝单门暴老 |
| **前台批量打坐 / 冥思（`stepBatch`：`meditate_fp`/`mp`）** | **按上限突破粒度计**：每提升 **`+10` 上限** 推进 **`+300s`**（仅回满当前值计 `+30s`） | 同前台修炼：每 `60s` 温和耗食/水 `-1`，`<20%` 自动安全中断提醒补给，归零阻断 | 打坐突破 `1,500` 点上限推进 `45,000s`（流畅 `+2.08 岁` / 经典 `+1.04 岁`） |
| **主动休整 / 客栈歇宿 / 陈酿酒** | 客栈小憩 `+3,600s`、宿一夜 `+14,400s`（回满气血食水）；喝陈酿酒 `+10,800s`（快进 3h 缩冷却） | 客栈歇宿恢复食水；陈酿酒仅推冷却与年龄钟、不扣食水 | 为经典模式提供主动渡时入口，无需机械手点步行熬至 `20 岁` |
| **年龄增长与昼夜时辰** | 经典 `43,200s` / 流畅 `21,600s` = `+1岁` | `1 游戏日 = 3,600s`（每 300s 走 1 时辰供氛围描写） | 精准锚定 `16岁` 容貌、`<18岁` 奇遇、`≥20岁` 教义/结缘、`<48h` 速通称号 |
| **离线挂机 / 深度闭关（`RESUME_OFFLINE`）** | `clamp(now - startedAt, 0, 28,800s)`（8 小时封顶） | **独立冻结模式**：`offline_freezes_survival: true`（**不扣食水**）、`offline_advances_age: false`（**不推进年龄**）；`now < startedAt` 时钟回拨置 `0` 并报警 | 与前台批量修炼彻底解耦，绝不让睡一觉起来饿空或暴老错失 `<18 岁` 奇遇 |

#### 5) 权威 `SaveState`、低 IPC 原子写与「江湖密令」（`E-R1-06` / `E-R1-14`）
- **状态差异快照（Delta Snapshot）**：只存玩家状态（四维/容貌/福缘/性别/三层血量/`fp/mp`/加力法点/食水/年龄/道德/银两/经验/潜能/门派/6武学槽/8装备槽）、`inventory`（20 格普通物 + `#31` `CustomWeaponInstance` 三段词缀 + `overflowStash`）、`keyCollectibles`、`npcOverrides`（好感/`kill_list` 永久骷髅态/动态恶人实例）、`home`、`flags/vars`、`quests`、`endingStats`（杀人数/捕快杀手数/累计时长/小游戏高分/关键僧侣标记）、`config`、`rngState`、`virtualTimeSec`。
- **双模式备份载荷分离（防微信 5,000 字截断）**：
  1. **`.json` 完整文件导出**：含最近 50 条纯文字履历，约 `15KB–50KB`。
  2. **「江湖密令」剪贴板口令**：自动剥离纯展示性 `recentLogs`，经 **`fflate`（MIT 纯 JS deflate）** 压缩后编码为 `WXM1.<compressed_b64>.<crc32>`，单测硬性断言常规全通存档 **`≤ 3,000` 字符**，微信单条消息 100% 无损收发，截断即时报错拦截。
- **前向版本迁移**：`schema_version` 递增迁移链 `migrations[v -> v+1]`（迁移前自动留存 `pre_migration_backup`）；遇到 `schema_version > CURRENT` 时拒绝覆盖并提示升级；同版本原样保留 `extensions`。

---

## 五、Content-as-Data 纯文字内容分包 Schema 与五级校验体系

### 5.1 剧情与内容格式收敛裁决（`D-R1-04` / `E-R1-03` / `D-R1-13`）

- **统一裁决**：零运行时 `XState`；M0–M1 统一采用**增强型结构化 YAML + 构建期 Zod 校验编译为索引化 JSON Bundle**（支持多段连续台词 `lines[]`、`visibility_condition` 防剧透隐藏 vs `enable_condition` 纯文字锁标说明、`extends` 原型继承与事件预设宏）；M2+ 通过 `DialogueScriptAdapter` 预留受控 `inkjs`（MIT）可选扩展口（严禁绕过引擎 `Effect` 管道直接修改 `SaveState`）。

### 5.2 八大纯文字核心实体 Schema 规范（彻底剥离图形坐标与美术资源字段）

#### 1. 纯文字地图节点、方位拓扑、轻功列表与动态全角栅格简图（`maps.yaml`）
**彻底移除 `map_coord: { x, y }`、静态字符串 `ascii_map` 替词模板、立绘与图标字段**；69 张地图全部以纯文字方位与叙事描写建模，并采用**结构化纯全角字符栅格 `ascii_layout`（由 `selectAsciiMap` 按已探索/已解锁节点动态渲染）**——彻底解决安卓 `Droid Sans Mono` 竖线歪斜与未解锁秘境留悬空连线剧透问题（`PT-D1-05` / `PT-E1-02`）：
```yaml
# content/packs/pingan-town/maps.yaml
region_id: pingan_town
region_name: 平安镇
ascii_layout:                         # 结构化纯全角栅格拓扑（L4 强制 max_cols ≤ 14 全角格 = ≤ 28 半角列！）
  max_cols: 14                        # 禁用 ★/◆ 等东亚模糊宽度字符；当前位置用等宽【地名】替换［地名］零位移
  legend: "【当前所在】　［已探之地］"
  cells:                              # L4 校验所有节点 col + (label字数 + 2) ≤ 14 且零重叠！
    - { node_id: pingan_north_suburb, col: 5,  row: 0, label: "北郊",   always_visible: true } # 占 5..8
    - { node_id: pingan_market,       col: 4,  row: 2, label: "商业街", always_visible: true } # 占 4..8
    - { node_id: pingan_west_suburb,  col: 0,  row: 4, label: "西郊",   always_visible: true } # 占 0..3
    - { node_id: pingan_west,         col: 5,  row: 4, label: "镇西",   always_visible: true } # 占 5..8（col 4 绘横线）
    - { node_id: pingan_east,         col: 10, row: 4, label: "东街",   always_visible: true } # 占 10..13（col 9 绘横线，总宽恰 14 格）
    - { node_id: pingan_south_suburb, col: 5,  row: 6, label: "南郊",   always_visible: true } # 占 5..8
    - { node_id: pingan_east_suburb,  col: 10, row: 6, label: "东郊",   always_visible: true } # 占 10..13（东街下方折转接入）
  edges:                              # 仅当两端节点均已发现/解锁时才绘制连线，隐藏秘境 100% 零残线防剧透！
    - { from: pingan_north_suburb, to: pingan_market }
    - { from: pingan_market,       to: pingan_west }
    - { from: pingan_market,       to: pingan_east }
    - { from: pingan_west_suburb,  to: pingan_west }
    - { from: pingan_west,         to: pingan_east }
    - { from: pingan_east,         to: pingan_east_suburb }
    - { from: pingan_west,         to: pingan_south_suburb }
    - { from: pingan_east,         to: pingan_south_suburb }

nodes:
  - id: pingan_west
    name: 平安镇西街
    outdoor: true                     # 36 室外图标记：允许施展轻功飞渡
    fly_anchor:                       # 9 处轻功直达锚点之一（纯文字列表呼出）
      anchor_id: anchor_pingan_west
      label: 平安镇西
      min_dodge_efflv: 30
      fp_cost: 200
    desc: |
      青石长街尽头立着一口青苔斑驳的【老水井】，偶有挑水妇人驻足闲话。
      路旁几间青瓦旧舍错落排列，东面街口人声渐起，西头直通荒凉的镇外土路。
    inline_inspectables:              # 行内可点纯文字意象词（L4 校验 keyword 必存在于 desc 且同段间距 ≥ 4 字）
      - keyword: 老水井
        action_id: drink_well_water
        once: false
        visibility_condition: null
        enable_condition: null
        effects:
          - { type: set_stat, key: water, value_ref: max_water }
          - { type: narrative, text: "你俯身掬起一捧甘冽井水痛饮，暑气顿消。" }
    exits:                            # 纯文字方位导航，渲染为「去向：东[东街] · 北[商业街] · 西[西郊]」
      - { dir: east, target: pingan_east, label: 东街 }
      - { dir: north, target: pingan_market, label: 商业街 }
      - { dir: west, target: pingan_west_suburb, label: 西郊 }
      - dir: south
        target: pingan_hidden_cellar
        label: 隐秘地窖
        visibility_condition: { type: has_key_item, item_id: key_old_spectacles } # 满足才在纯文字出口中浮现
    npcs: [npc_liu_scholar, npc_baishu_medic]
```

#### 2. NPC、原型继承、跨派令牌显隐与有符号斩杀道德（`npcs.yaml`）
```yaml
# content/packs/sect-maoshan/npcs.yaml
npcs:
  - id: npc_maoshan_elder_yin
    extends: arch_sect_grandmaster    # 原型继承减负（D-R1-13）
    name: 茅真子                       # 洁净室原创示例名（无立绘/头像字段）
    title: 茅山隐世长老
    gender: male
    sect_id: sect_maoshan
    alignment: righteous              # PT-D1-01：正邪阵营（righteous | neutral | evil）
    kill_morals_delta: -8             # PT-D1-01：有符号斩杀道德增减量（杀正派扣8；恶人主角减半）
    look_desc: "道袍洗得发白，眉宇间却隐有雷霆之气，双目开阖精芒内敛。"
    killable: true
    spawn_condition:                  # 跨派令牌解锁显隐机制
      type: has_key_item
      item_id: key_maoshan_token
    fallback_unlock: null
    dialogue_root: dlg_maoshan_elder
    teachable_skills:
      - { skill_id: skill_maoshan_thunder, max_level: 250 }
    drops:
      - { item_id: item_huiqi_dan, chance: 0.4, min: 1, max: 1 }

  - id: npc_bounty_bandit_tpl
    template: true                    # 动态缩放模板（捕快追杀恶人）
    name_pool: [独眼恶匪, 过江黑蛟, 铁面悍贼]
    alignment: evil
    kill_morals_delta: 4              # PT-D1-01：斩杀恶徒反增主角道德 +4（除恶扬善，绝非损阴德！）
    scale_formula: { base_pct: 70, per_count_pct: 5, per_turn_pct: 5, cap_pct: 125 }
```

#### 3. 门派与 24 阶梯师父模型（`sect.yaml`）
```yaml
# content/packs/sect-bagua/sect.yaml
sect:
  id: sect_bagua
  name: 八卦门
  home_anchor: anchor_bagua
  allow_marriage: true
  gender_lock: male
  allow_betrayal: false
  teachers:
    - npc_id: npc_bagua_t1
      tier: 1
      join_conditions:
        all:
          - { type: sect, op: "==", value: sect_none }
          - { type: gender, op: "==", value: male }
    - npc_id: npc_bagua_t2
      tier: 2
      join_conditions:
        all:
          - { type: sect, op: "==", value: sect_bagua }
          - { type: stat, key: maxfp, op: ">=", value: 500 }
          - { type: skill, skill_id: skill_hunyuan_force, op: ">=", value: 50 }
    - npc_id: npc_bagua_master
      tier: 3
      join_conditions:
        all:                          # D-R2-02：外层硬约束防跨派跳过
          - { type: sect, op: "==", value: sect_bagua }
          - { type: gender, op: "==", value: male }
          - any:
              - { type: stat, key: maxfp, op: ">=", value: 800 }
              - { type: skill, skill_id: skill_bagua_blade, op: ">=", value: 120 }
```

#### 4. 武学、6 槽匹配约束与外功/法术绝招（`skills.yaml`）
```yaml
# content/packs/sect-maoshan/skills.yaml
skills:
  - id: skill_maoshan_thunder
    name: 五雷正法
    slot_category: magic              # unarmed | weapon | dodge | force | parry | magic | knowledge
    weapon_type: null                 # sword | blade | staff | whip | null
    is_basic: false
    required_basic: basic_magic
    parry_requires_matching_attack: false
    practice_constraints:
      allow_practice: false
      require_no_internal_injury: true
      require_maxfp_ratio: 10
    actives:
      - id: act_five_thunder
        kind: magic                   # martial | magic
        consumes_turn: true
        unlock_level: 60
        mp_cost: 80
        hits: 1                       # 支持三连法术/多段外功绝招（如设为 3）
        m_hit: 140                    # 先乘后除（修复原版截断 Bug）
        m_damage: 140
        rebound_enabled: true         # 触发法力 vs 内力反弹（含 +target.fp_plus）
        self_stun_rounds: 1           # 施招自僵直博弈张力
        element: thunder              # thunder | fire | ice
        cast_prose: "{attacker}剑指苍穹低喝一声，一道紫电挟焦雷轰然劈向{target}！"
        status_effect: { kind: debuff_hit, max_delta: 20, rounds: 3 }
```

#### 5. 物品、8 装备槽、独立信物与 #31 自制神兵实例（`items.yaml`）
```yaml
# content/packs/side-forge-home/items.yaml
items:
  - id: key_stone_tablet_bagua
    name: 三角石板（乾）
    type: key_item
    key_item: true                    # L5 强制：独立信物栏、不可丢/不可卖/不可烧毁
    droppable: false
    sellable: false
    burnable: false
    dedup_key: stone_tablet_1

  - id: item_forged_custom_weapon
    name: 自制神兵
    type: weapon
    slot: weapon                      # 8装备槽: weapon|clothes|vest|accessory|shoes|belt|cloak|rod
    stackable: false
    custom_forge_schema:
      allowed_weapon_types: [sword, blade, staff, whip]
      prefix_atk_tiers: 51
      infix_families: [poison, battle_regen, dodge, hit]   # 各 5 档
      suffix_stats: [str, agi, int, bon, face]             # 各 5 档
      reforge_exp_step: 100000
      reforge_gold_ratio: 0.5
      reset_affixes_on_reforge: true  # 修复原版重铸词缀叠加 Bug
```

#### 6. 增强型对话、隐藏换物与高危纯文字确认事件（`events.yaml`）
```yaml
# content/packs/pingan-town/events.yaml
dialogues:
  - id: dlg_baishu_medic_root
    speaker: npc_baishu_medic
    nodes:
      start:
        lines:                        # 多段连续台词（按行柔和淡入，零碎片节点）
          - { text: "白术郎中推开药碾，抬眼打量了你一番。" }
          - { text: "「气血浮躁，倒像是刚与人动过手。」", condition: { type: stat_ratio, key: hp_to_maxhp, op: "<", value: 0.8 } }
          - { text: "「抓药、诊内伤，还是打听镇上消息？」" }
        choices:
          - id: buy_meds
            label: 查看药柜
            effects: [{ type: open_shop, shop_id: shop_baishu }]
          - id: secret_exchange
            label: 递上「百年王蛇胆」
            visibility_condition: { type: has_item, item_id: item_king_snake_gall, count: 1 } # 隐藏防剧透
            enable_condition: { type: skill, skill_id: skill_snow_sword, op: ">=", value: 150 } # 纯文锁标说明
            effects:
              - { type: remove_item, item_id: item_king_snake_gall, count: 1 }
              - { type: unlock_move, skill_id: skill_snow_sword, move_id: snow_move_6 }
              - { type: add_rumor, rumor_id: rumor_snow_sixth }
          - id: leave
            label: 告辞
            end: true

events:
  - id: evt_donate_blessing
    trigger: on_talk
    npc_id: npc_mountain_taoist
    requires_confirm: true            # L5 强制：大额消耗必须纯文字二次确认
    confirm_prompt: "是否捐出 500,000 两香火钱以祈求福缘 +1？"
    condition:
      all:
        - { type: stat, key: gold, op: ">=", value: 500000 }
        - { type: stat, key: luck, op: "<", value: 250 }
    effects:
      - { type: add_stat, key: gold, delta: -500000 }
      - { type: add_stat, key: luck, delta: 1 }

  - id: evt_exchange_old_tailor
    preset: item_exchange
    trigger: on_give_item
    npc_id: npc_old_tailor
    exchange_mode: show_keep          # D-R2-02：被 §5.2.1 隐秘入口引用且无无限来源，L5 强制 show_keep
    need_item: key_old_spectacles
    reward_item: armor_fine_cloth
```

#### 7. 任务（`quests.yaml`）与 8. 全局数值参数表（`core/balance.yaml`）
- `quests.yaml` 覆盖主线（六块三角石板 + 3 结局判定条件）、八大坛连环除恶、3 类循环任务（修复后的浮点奖励公式 `4 * x * y / (x + y)^2`）、捕快动态恶人与 10 项隐藏交换，显式挂载 `rumor_clues`（自动收入「江湖录·传闻」）。
- `core/balance.yaml` 参数化管理全部核心公式与模式预设（**零魔法数字、零西式暴击占位**）：
  - `pace_presets`: `fast`（默认单周目 20–35h：义工×5、运石×3、冷却减半）与 `classic`（原版慢节奏）；
  - `combat`: `kf_power_divisor: 300`、`weapon_fp_divisor: 6`、`unarmed_internal_injury_prob: 0.25`、`stun_defense_divisor: 3`、`max_rounds_draw: 200`、`action_turn_costs`；
  - `economy`: `pawn_sell_rate: 0.7`、`literacy_tuition_tiers`；
  - `clock`: `digest_interval_sec: 15`、`cultivation_hunger_interval_sec: 60`、`cultivation_level_sec: 180`、`meditate_10cap_sec: 300`、`age_year_sec_classic: 43200`、`age_year_sec_fast: 21600`、`offline_cap_sec: 28800`、`offline_freezes_survival: true`、`offline_advances_age: false`；`display`: `brief_mode_default: 'first_full_revisit_brief'`（首访详景/熟路简景）。
- `core/realms.yaml`：严格对齐 `01`（`106 - New_Data.rb:420-430`）50 档索引 `0..49`（统一简体规范字 `青出于蓝`/`了然于胸`/`震古烁今`，注明原库 42 档作“震古铄今”）、6 级出手轻重 `[极轻, 很轻, 不轻, 不重, 很重, 极重]`、11 级内外伤描述、6 类×8 档物理伤词、3 系×6 档法术伤词与 16 受击部位。
- **未实装资产隔离（`D-R1-09`）**：原版未摆放的 `150~161`（地府/十殿阎罗）不列入 M0–M2 任何正式内容包，仅作为 M3+ 可选扩展包预留位。

### 5.3 五级内容校验与防软锁 Lint（分阶段启用，含纯文字排版守卫）

| 级别 | 校验范围 | 启用里程碑 | 报错级别 |
|---|---|---|---|
| **L1 结构契约** | Zod 强类型校验、必填字段、数值范围、全局跨 Pack ID 唯一性；禁止残留图形坐标/图片路径字段 | **M0 起** | `ERROR` |
| **L2 引用完整性** | L2a：跨文件 `node/npc/skill/item/quest/dialogue` ID 存在性检查（**M0 起**）；<br>L2b：Flag 生产/消费配对闭环检查（**M1 准出起**） | **M0(L2a) / M1(L2b)** | `ERROR` |
| **L3 图可达与死循环** | 出生点 BFS 孤岛检测（含隐藏入口单独核验）、单向路标注检查、对话树无出口环检测 | **M2 准入起** | `ERROR / WARN` |
| **L4 纯文字排版与手机窄屏规范** | ① `{placeholder}` 白名单与括号闭合；② 单段纯文本 >180 汉字分段提醒；③ `inline_inspectables.keyword` 必须存在于对应 `node.desc` 且**同段相邻意象词间距 `≥ 4` 汉字**（`PT-E1-01` 防触控歧义）；④ **`ascii_layout` 严格 `≤ 14` 全角格（`≤ 28` 半角列）**、禁用 `★/◆` 等东亚模糊宽度字符并校验空 Flag 渲染零隐藏秘境连线（`PT-D1-05` / `PT-E1-02`） | **M2 准入起** | `ERROR / WARN` |
| **L5 沙盒防软锁与经济安全** | ① 任务/解锁/结局引用物品必须 `key_item: true`（不可丢/卖/烧）；② 关键依赖 NPC 必须 `killable: false` 或含 `fallback_unlock`；③ 全物品 `floor(buy * pawn_rate) < buy` 防刷钱套利；④ 大额/不可逆事件必须 `requires_confirm: true`；⑤ `selectSectAffinityHints` 提供创角非剧透倾向提示；⑥ **跨支线防消费自锁（`D-R2-02`）**：凡被 `visibility/spawn/discover/ending` 引用的物品，无 `repeatable_source: true` 严禁 `consume` / `remove_item` | **M1 准出起** | `ERROR` |

---

## 六、纯文字 UI 壳层与 Platform 移动端适配

### 6.1 极简纯文字双轨状态桥接（`committedState` + `presentedFrame`）

- **纯文字渲染器与触控人因规范（零图形组件、零图标库，闭环 `PT-E1-01/02/04` & `PT-D1-02`）**：
  - 整个移动端界面仅由 **4 个极简纯文本区域** 构成，并严格解耦字号作用域（`--font-size-body: 15~21px` 仅作用于阅读卷轴与纯文覆盖页；固定顶/底壳层独立锁定 **`--font-size-chrome: 14~15px`**，确保 `21px` 特大字号绝不撑爆壳层）：
    1. **顶部结构化双行纯文题头**（消费 `selectStatusHeader`：首行地点截断省略 + 时辰 + 舆图/卷宗；次行三资源自适应紧凑格式，中后期五位数 `血1.2万/1.4万(伤) · 内3.2万(+180) · 法2.8万` 稳定 `≤ 310px ≤ 328px` 零折行）；
    2. **中部大面积纸面叙事卷轴**（消费 `TextBlock[]` + `TextSpan[]`）：
       - **行内 `inspect_link` 零重叠委托命中（`PT-E1-01`）**：禁用跨行负 `inset` 伪元素；由容器层 `PureTextScrollStage` 执行 **`22px` 容差半径最近中心点（Voronoi 中分线）委托命中**，单行享完整 `44×44px` 热区、相邻行零重叠零吞点击；
       - **统一 DOM 软上限与回看防跳行（`PT-E1-04`）**：卷轴默认保留最新 **`100` 块**；当玩家上滑回看历史（`.is-reviewing`，离底 `> 48px`）时启用 `overflow-anchor: auto` 并**冻结头部旧块淘汰**（临时缓冲至 `200` 块），滑回底部或点 `[↓ 回到当下]` 后一次性裁剪，杜绝视口窜跳；
       - **`ascii_box` 全角栅格防歪斜（`PT-E1-02`）**：字号封顶 `min(var(--font-size-body), 15px)`，纯全角栅格或 CSS 等宽网格渲染，确保 Android `Droid Sans Mono` 下竖线 100% 笔直且 `≤ 210px << 328px`；
    3. **底部常驻情境纯文快捷行（与 `04` 100% 统一，`PT-D1-02` / `PT-E1-04`）**：
       - **探索态**：常驻消费 `selectRoomQuickSummary`，提供 `[去向(N)] · [人物(N)] · [←来路] · [环顾]`（去向/人物 `≤ 4` 直接内联，`> 4` 点击原地展开分页纯文清单），杜绝互动后出口滚出视野；
       - **战斗态**：紧凑 2 行纯文指令带（每行实宽 `≤ 312px`），动态渲染 `actionCostTag`（`'·免' | '·限1' | '耗合'`），`maxmp > 0` 时与 `加力` 并列展示 `法点`；
       - **`Cycling Text Link` 人因护栏**：所有原地循环词条（`加力 / 法点 / 批量粒度 / 流速 / 走图详简`）严控 **`≤ 4` 档**，**长按 `400ms` 一键归零/复默认**，且状态写入采用 **`300ms` 防抖合并落盘**防连点高频 IO；
    4. **底部极简纯文导航行**（`江湖 · 人物 · 武学 · 行囊 · 江湖录`，切换后在**原地纯文字覆盖页 Overlay** 中渲染纯文字列表与纯文字操作词条）。
- **逐项 `confirmSpec` 高危纯文字防误触（`PT-E1-02` / `PT-E1-03`）**：
  - 战后「劈杀」、覆盖非空存档、大额消费、删档等不可逆操作由挂在具体危险 `TextSpan` 上的 `confirmSpec` 驱动：触发后上方独立行展示动态警示文案（如劈杀按 `kill_morals_delta` 显示除恶增德或折损阴德），下方单行 `flex justify-between` 左右贴边排布 `[收剑饶命]` …… `[确认斩杀]`（总宽 `< 210px << 328px` 永不折行），第一步与第二步变形均强制施加 `400ms` 静默防连点锁，手机与 CLI 完全同构。
- **四拍逐拍播控与动态修炼覆写（`PT-E1-03`）**：
  - `engine.step()` 产出 `committedState`（立即异步落盘）与 `TextBlock[]`；战斗中 `1x / 2x` 模式按 `combat_turn.beats[]` 逐拍落字，仅在 **`applyFrameAtBeat: true` 拍**同步刷新顶部气血数字防剧透，轻触文本区快进至本回合末拍；连续修炼通过 `createBatchStepper` + 相同 `replaceKey` 原地跳字覆写，随时点 `[收功停下]` 优雅中止。

### 6.2 `PlatformAdapter` 与安全落盘协议（完整保留 `E-R1-06` / `E-R1-14`）

```typescript
export interface PlatformAdapter {
  readonly runtime: 'web-pwa' | 'capacitor-android' | 'node-cli';
  readonly appVersionCode: number;
  storage: {
    readSlotWithFallback(slotId: string): Promise<ReadSlotResult>; // 主槽损坏自动回退 .bak
    writeSlotAtomic(slotId: string, serializedEnvelope: string): Promise<void>;
    snapshotPreUpgradeBackup(fromVersion: number, toVersion: number): Promise<void>;
    listSlots(): Promise<SaveSlotMeta[]>;
  };
  backup: {
    exportJsonFile(filename: string, fullJson: string): Promise<void>;
    importJsonFile(): Promise<string | null>;
    copySaveCode(codeUnder3000Chars: string): Promise<void>; // WXM1.<fflate-b64>.<crc32>
  };
  feedback: {
    haptic(kind: 'light' | 'medium' | 'heavy' | 'success'): Promise<void>;
    playSfx(sfxId: string): void;
  };
  lifecycle: {
    onBackground(cb: () => void): () => void; // 仅作最后防抖 flush 兜底
    onHardwareBack(cb: () => boolean): () => void; // 优先关闭原地纯文字覆盖页(Overlay)/取消确认块，主屏双击退出
  };
}
```

- **Capacitor 极简低竞态原子写**：在 JS 内存完成序列化与 `checksum_sha256` -> 单次 `Filesystem.writeFile` 写 `Directory.Data/saves/<slot>.tmp` -> 原生 `rename` 轮换（旧主档 -> `.bak`，`.tmp` -> 主档）；启动读档若主档异常自动无缝恢复 `.bak`。
- **Web/PWA 持久化**：IndexedDB 单事务双表原子更新（`slots` + `slots_bak`），HTTPS 下请求 `navigator.storage.persist()` 并在纯文字设置页展示授权状态。
- **云端扩展预留**：在 `PlatformAdapter` 下预留空壳 `SyncAdapter`，未来平滑接入云存档或异步战报码切磋，引擎与内容层零改动。

---

## 七、基于 `/ws` 的开发流程、阶段路线与量化门禁

### 7.1 `/ws` 隔离规范与仓库安全卫生（完整保留 `E-R1-11` / `E-R1-12` / `E-R2-01`）

- **`workspace/config.json` 口径**：`lease_ttl_sec: 1800`，`git_policy: "ignore-runtime"`，`ttl_days: { scratch: 7, outputs: 30, logs: 90 }`。
- **严守 `/ws` 运行路径规范**：临时脚本与中间输出必须落于 **`workspace/runs/<YYYY-MM>/<task_id>/scratch/`**；绝不手改 `BOARD.md`，绝不自动恢复手动 `paused` 任务。
- **根目录 `.gitignore` 必选安全清单（首次 `git init` 前核验到位，已合入 `E-R2-01`）**：
  ```gitignore
  refs/
  node_modules/
  dist/
  dist-pwa/
  dist-cap/
  apps/**/dist*/
  apps/**/android/app/src/main/assets/public/
  coverage/
  .env*
  *.keystore
  *.jks
  keystore.properties
  local.properties
  apps/**/android/app/build/
  apps/**/android/.gradle/
  apps/**/android/app/release/
  *.apk
  *.aab
  ```
- **CI 持久化 Release Keystore 与 R8 收缩规范（`E-R1-06` / `PT-E1-05`）**：M1 首次发包前生成唯一 Release Keystore 并加密冷备于本地 + 写入 GitHub Actions Encrypted Secrets；`android/app/build.gradle` 的 `release` 构建类型显式开启 **`minifyEnabled true` 与 `shrinkResources true`**（启用 R8 收缩以兑现 `~3.0–4.5 MB` 极小 APK）；CI 通过 `versionCode = 100 + github.run_number` 单调递增，确保全生命周期原地覆盖升级零丢档。

### 7.2 四阶段开发路线（纯文字形态加速 M0，M1 前移 APK 真机基座）

| 里程碑 | 核心目标 | 建议 `/ws` 任务与正交 `scope` | 量化准出标准（Exit Criteria） |
|---|---|---|---|
| **M0：纯文字内核骨架 + CLI 试玩器 + 最小 PWA 竖切片** | 借零图形红利极速跑通完整端到端纯文字闭环 | 1. `m0_repo_bootstrap`（根配置、Windows Node 22 + pnpm、ESLint 边界、补全 `.gitignore`）<br>2. `m0_schema_l1_l2a`（`packages/content-schema`：L1 Zod + L2a ID 检查 + Bundle 编译器）<br>3. `m0_engine_text_stream`（`packages/engine`：`step`/`PureTextFormatter`/`EngineQuery`/PRNG/基础探索对话战斗/存档 v1）<br>4. `m0_slice_pack`（`content/core` + `content/packs/pingan-town` 3 节点 + 2 原创 NPC + 1 战斗演示）<br>5. `m0_cli_runner`（`--scope apps/cli-runner` 终端纯文字试玩与剧本回放，与 `m0_pwa_shell` 并行零冲突）<br>6. `m0_pwa_shell`（`--scope apps/mobile-web` 极简纯文字竖屏 + `build:pwa` + 口令导出） | 1. 终端 `pnpm play:cli` 与手机浏览器均可离线完成探索->行内意象调查->对话->纯文字战斗->存读档；<br>2. `typecheck`、`content:lint`(L1+L2a)、引擎单测全绿；<br>3. `packages/engine` 零 DOM 依赖与零业务 ID 硬编码。 |
| **M1：原版核心数值闭环 + Capacitor 7 安卓 APK 真机基座（前移！）** | 完成全部英雄坛说底层数值与 12 处原版 Bug 免疫，**先跑通纯文字离线 APK 再大规模填内容** | 1. `m1_combat_cultivation`（三次方攻防、三重全免、三层血量、内外伤、法术反弹、6 动作、劈/不劈含 `kill_morals_delta`、请教/练功/打坐/冥思/离散时钟）<br>2. `m1_lint_l2b_l5_and_sim`（L2b/L5 防软锁全规则 + `tools/balance-sim` + Golden Replay + CLI 剧本回归）<br>3. `m1_capacitor_android_base`（`build:cap` 禁用 SW + R8 收缩 + `Filesystem` 原子写 + 返回键 + 持久化 Release Keystore + `.github/workflows/android-apk.yml`）<br>4. `m1_android_smoke_qa`（真机侧载 `~3.5MB` APK、飞行模式重启读档、覆盖升级不丢档验证） | 1. CI 自动产出签名 Release APK 且真机飞行模式/强杀/覆盖升级 100% 不丢档；<br>2. 12 处原版 Bug 与 3 类软锁回归单测 100% 通过；<br>3. `balance:sim` 量化门禁（含年龄曲线）全绿；<br>4. 引擎单测行覆盖率 ≥ 85%。 |
| **M2：高密度首发纯文字内容包填充（零改引擎验证）** | 按正交内容包并行填充，优先深做 3–4 个特色门派 + 完整新手镇 | 1. `m2_lint_l3_l4`（启用 L3 图可达/死循环 + L4 段长/意象词间距≥4字/`ascii_layout ≤ 14 全角格` Lint + `extends` 原型编译）<br>2. `m2_pack_pingan_full`（新手镇 19 场景、义工/运石/捕快/杀手/钓鱼/10 隐藏换物与传闻簿）<br>3. `m2_packs_initial_sects`（3–4 个机制迥异首发门派独立分包 + 动态全角栅格区域简图）<br>4. `m2_pure_text_polish`（四拍战报 `1x/2x` 播控、9 锚点纯文轻功列表、首访详景/熟路简景、宣纸/夜墨/古屏三主题、可选 MUD 短指令） | 1. 填内容阶段 `packages/engine/src/` 零业务特性改动（ESLint 零内容 ID 字面量）；<br>2. `content:lint` L1~L5 零 Error；<br>3. 手机单手连续阅读游玩 1 小时清爽不眼花、无软锁。 |
| **M3：全量江湖扩充、存档迁移演练与极致打磨** | 补齐余下门派与终局闭环，完成跨版本迁移与老旧安卓兼容封板 | 1. `m3_packs_remaining_sects`（补齐其余门派 + 逍遥派秘籍流）<br>2. `m3_pack_forge_home_endgame`（铸剑谷神兵 #31 + 桃花源家园 + 八大坛 + 六石板三结局）<br>3. `m3_save_migration_and_font`（v1->v2 迁移夹具、坏档 `.bak` 回退、Web/APK/CLI 三端密令互导、可选 `Noto Serif SC` 子集宋体包）<br>4. `m3_release_qa`（`360×780` 窄屏与旧版 WebView 回归、全门派通关模拟验收） | 1. 全 10 门派建角->拜师->三结局自动化可达性 100% 通过；<br>2. 全通密令 `≤ 3,000` 字符且跨 PWA/APK/CLI 无损互导；<br>3. 旧档升级与破坏主档自动回退 `.bak` 实测 100% 恢复。 |

### 7.3 量化质量门禁（Quality Gates）

| 门禁 | 启用节点 | 命令与硬性可断言指标 |
|---|---|---|
| **Gate 1：引擎单测、纯度与剧本回放** | M0 起（Replay M1 起） | `pnpm --filter @wuxia/engine test`：行覆盖率 ≥ 85%；`packages/engine/src/**` **0 DOM/Capacitor/SVG 导入、0 业务内容 ID 字面量**；固定 Seed 指令剧本输出 `TextBlock[]` 与终态哈希 100% 匹配 |
| **Gate 2：内容五级 Lint（L1–L5）** | M0(L1/L2a) -> M1(L2b/L5) -> M2(L3/L4) | `pnpm content:lint`：`0` Error；拦截跨 Pack 重名、悬空引用、无生产者 Flag、缺失 `desc` 意象词、同段意象词间距 `< 4` 字（`PT-E1-01`）、`ascii_layout > 14` 全角格或含东亚模糊宽度符号（`PT-D1-05`/`PT-E1-02`）、未标 `key_item: true` 任务道具、无再生来源却被支线 `consume` 的解锁道具（`D-R2-02`）、无兜底可杀关键 NPC、经济套利与未确认大额消耗 |
| **Gate 3：数值平衡、年龄曲线与可达性模拟** | M1 起 | `pnpm balance:sim`：① 1,000 局对战 `0` NaN/`Infinity`；② 单局上限 `≤ 200` 回合；③ 同阶镜像胜率 `∈ [0.42, 0.58]` 且中位回合 `∈ [4, 15]`；④ 跨阶 `+30` 胜率 `≥ 0.90`；⑤ 全 10 门派通关可达 `100%`；⑥ **年龄曲线断言（`D-R2-01`）**：流畅模式新手 40 级 `< 18 岁`，20–35h 通关终局 `[20, 32] 岁` |
| **Gate 4：纯文字移动端与真机验收** | M0(CLI+Web) / M1+(APK) | Playwright `360×780` & `390×844`（含 `21px` 特大字号与五位数三资源）E2E（0 横向溢出、`ascii_box` 零折行零歪斜、战后二次确认单行左右贴边、底部指令触控热区 ≥ 44px）；安卓真机飞行模式重启读档、强杀恢复、同 Keystore 覆盖升级不丢档、微信粘贴 `WXM1` 密令（`≤ 3,000` 字）完整互导 |

---

## 八、待用户拍板的 3 个关键架构决策点

### 决策点 1：安卓分发策略与本地开发环境
- **选项 A（强烈推荐）：Windows 原生 Node 22 + pnpm 开发，Web/PWA 与 Capacitor 7 签名 APK 双目标分流（M1 起 GitHub Actions 自动出包 + 附送终端 CLI 试玩）**
  - *优势*：本机免装 Android Studio/JDK；纯文字 APK 仅 `~3.0–4.5 MB`；开发期 CLI/局域网/PWA 秒级迭代，M1 即获纯离线沙盒 APK（免疫国产手机清理删档）与原地覆盖升级能力。
  - *代价*：需在 Windows 原生装一次 Node.js 22 LTS，且需一个免费 GitHub 仓库承载 CI 打包与 Release Keystore 托管。
- **选项 B：纯 PWA，彻底不做 APK**
  - *优势*：无 `android/` 目录，零侧载确认弹窗，更新完全静默。
  - *代价*：受国产手机浏览器清理 IndexedDB 威胁，无原生震动与物理返回键拦截，玩家需勤用「江湖密令」手动备份。

### 决策点 2：前端框架与长剧情脚本定位
- **前端框架**：推荐 **`React 19 + TypeScript + Zustand + Tailwind CSS`**（零图形/零图标库极简配置，AI 编程准确率与生态最优）；备选 `Vue 3 + Pinia`（若个人偏好 Vue 可无损替换表现层）。
- **内容与剧情层（已与 `02` 统一收敛）**：
  - **推荐项：M0–M1 统一增强型结构化 YAML + Zod 编译 JSON（支持 `lines[]` 多段台词、`visibility/enable` 双条件、`extends` 原型继承与结构化纯全角栅格 `ascii_layout`）；M2+ 按需通过 `DialogueScriptAdapter` 挂载受控 `inkjs`**。
  - *备选项*：全周期纯 YAML 绝不引入 `inkjs`（依赖更少，但超长分支剧情维护成本略高）。

### 决策点 3：现代改良开关默认值与联机定位（与 `04` §4.2 决策 3 共享同一配置项，合并拍板不重复提问）
- **选项 A（推荐）：内置双模式配置开关，默认启用「现代流畅单机模式」**（`paceMode: 'fast'` 单周目约 20–35h、`npcCombatEntryMode: 'dual'`「安全切磋（零损耗/不掉落/不计任务）+ 生死决斗」双入口防误触、`combatFreeActionMode: 'balanced'` 调招/加力/法点免费而吃药限次或耗回合、`briefMode: 'first_full_revisit_brief'` 首访详景/熟路简景、纯本地离线 + 密令换机 + 预留 `SyncAdapter`），并在创角/设置页保留一键切换原版「经典怀旧模式」（`'single'` 单入口「战斗」+ 经典慢节奏 + `'classic_free'` 原版全免费战中操作）。
- **选项 B：默认严格复刻原版慢节奏、单入口「战斗」与战中无限免费吃药/换装**，且一期即引入云后端（如 Supabase）做账号云存档（显著拉长 M0–M2 落地周期）。

---

## 九、CR Round 1–3 及纯文字架构重构追踪表

### 9.1 CR Round 1 & Round 2 闭环保留确认（28 项全数保留，零回退）
- **CR Round 1（23/23 保留）**：`D-R1-01/02/03/04/06/07/08/09/11/12/13` 与 `E-R1-01/02/03/04/06/07/08/10/11/12/13/14` 全部防线（洁净室红线、双目标 `build:pwa`/`build:cap`、CI Keystore、`allowBackup="false"`、三次方攻防与法术反弹修复、12 处原版 Bug 免疫、L5 防软锁、`/ws` `content/packs/` 分包、M1 前移 APK、`WXM1` `≤3,000` 字压缩密令、旧版 WebView 降级）100% 完整保留。
- **CR Round 2（5/5 保留）**：`D-R2-01`（成长里程碑虚拟时钟 + 前台修炼 `60s/-1` 温和耗食水 & `<20%` 中断 vs 离线闭关冻结食水与增龄 + Gate 3 年龄断言）、`D-R2-02`（L5 规则 ⑥ 防跨支线消费 `key_item` 自锁 + `evt_exchange_old_tailor` 改 `show_keep` + `npc_bagua_master` 外层 `all` 约束）、`D-R2-03`（统一推荐 `npcCombatEntryMode: 'dual'`）、`D-R2-04`（黄灯命名 M0 按 `02` §5.3 锁定）、`E-R2-01/03`（`.gitignore` 补齐 `dist-pwa/dist-cap/assets/public`、`BatchPlan.kind: 'learn'`、`selectSectAffinityHints`、`inline_inspectables` 可选 `once`/条件及 L4 `keyword` 校验）100% 完整保留。

### 9.2 纯文字零图形架构重构变更清单（响应 `#37` 用户方向纠偏）

| 变更维度 | 剥离的图形化设计 | 升级后的纯文字零图形架构契约 | 落盘位置 |
|---|---|---|---|
| **图形资产与依赖剥离** | 移除 SVG 双层地图、`map_coord (x, y)`、NPC 立绘/剪影、第三方图标库、图形进度条/SVG 蓄力环、重型动画库 | 零图形/零图标库/零 SVG；APK 体积降至 `~3.0–4.5 MB`，老旧安卓机 60fps 丝滑长文滚动 | §2.3、§3.3、§5.2.1、§6.1 |
| **地图与轻功 Schema** | 移除 `(x, y)` 图形坐标与图形连线结构 | 纯文字方位出口 `exits` + 动态渲染的纯全角字符栅格 `ascii_layout`（L4 强制 `≤ 14` 全角格 / `≤ 28` 半角列，禁 `★/◆` 防安卓竖线歪斜，隐藏秘境零连线）+ 9 处轻功纯文字列表 `selectFlyAnchorsTextList` | §4.1、§5.2.1、§5.3 |
| **引擎-UI 语义输出流** | 替换分散的图形 Widget Props 绑定 | 升级为 `PureTextFormatter` 产出 `TextBlock[]`（7 类块，含 `replaceKey` 与四拍 `beats[]`）+ `TextSpan[]`（9 类行内语义词，含逐项 `confirmSpec`），战报按 `applyFrameAtBeat` 拍同步刷新纯文气血防剧透 | §3.1、§4.1、§6.1 |
| **纯文字只读查询与交互归一** | 移除图形血条/视觉面板依赖 | `EngineQuery` 输出结构化纯文题头（`selectStatusHeader`）与房间快捷摘要（`selectRoomQuickSummary`）；行内可点词 + 底部常驻情境行 + 可选 MUD 短指令全归一至 `GameCommand` | §4.1、§6.1 |
| **高危防误触纯文字化** | 移除 `0.8s` SVG 环形蓄力动画依赖 | 改为挂在具体危险项的 `TextSpan.confirmSpec` 单行左右贴边确认 + `400ms` 双步防连点锁，手机与终端体验完全同构 | §4.1、§6.1 |
| **终端试玩与剧本回归** | 原需启动浏览器才可试玩 | 新增独立 Scope 的 `apps/cli-runner`（`m0_cli_runner` / `pnpm play:cli`），消费同一套 `TextBlock[]` 实现 M0 极速终端试玩与 Gate 1 纯文本剧本快照回归 | §2.3、§3.1、§3.3、§7.2 |

### 9.3 纯文字专项 CR Round 1（Phase 2）修订追踪表

| CR 编号 | 级别 | 来源审查 | 修订内容与落盘定位 |
|---|---|---|---|
| `PT-E1-01` | P0 | `cr-engineering` | §5.3 L4 增补“同段 `inline_inspectables` 关键词间距 `≥ 4` 汉字”；§6.1 明确 `PureTextScrollStage` 容器级 `22px` 半径最近中心点（Voronoi）委托命中，彻底消除跨行伪元素热区重叠 |
| `PT-E1-02` | P0 | `cr-engineering` | §4.1 升级结构化 `selectStatusHeader`（支持五位数三资源紧凑 `≤ 310px`）；§5.2.1/§5.3 L4 统一收紧 `ascii_layout ≤ 14` 全角格（`≤ 28` 半角列）+ 纯全角栅格禁 `★/◆` 防安卓竖线歪斜；§6.1 解耦 `--font-size-chrome` 与 `--font-size-body`、战后确认单行左右贴边 `< 210px` 与双步 `400ms` 锁 |
| `PT-D1-01` | P1 | `cr-domain` | §4.2.1/§4.2.2/§5.2.2 拆分主角 `morals`（128 中线）与 NPC `alignment` + 有符号 `kill_morals_delta`（斩恶徒正增益、杀正派扣减），劈杀文案按极性动态生成 |
| `PT-D1-02` | P1 | `cr-domain` | §4.1 增补 `selectRoomQuickSummary` 与拥挤房间（`>4` NPC/出口）分级折叠规范；§6.1 与 `04` 统一底部常驻 `[去向(N)] · [人物(N)] · [←来路] · [环顾]` 快捷行 |
| `PT-D1-03` | P1 | `cr-domain` | §3.3 彻底清除残余红灯门派「尹贺」改为 `玄影/万兽`；§1.3 统一黄灯占位名 M0 按 `02` §5.3 锁定说明 |
| `PT-D1-04` | P1 | `cr-domain` | §4.1 & §4.2.2 统一 `combatFreeActionMode: 'balanced' \| 'classic_free'` 动态导出 `actionCostTag`，完整纳入茅山 `SET_MP_PLUS`（`法点`）、`[冥思]` 与 `BatchPlan.granularity` 三档批量粒度 |
| `PT-D1-05` | P1 | `cr-domain` | §5.2.1/§5.3 L4 废弃静态字符串替词 `ascii_map`，改为结构化纯全角栅格 `ascii_layout` 动态渲染（等宽 `【地名】` 零位移、未解锁秘境零连线零剧透、`≤ 28` 半角列） |
| `PT-E1-03` | P1 | `cr-engineering` | §4.1 全量补齐 5 处语义流契约：`createBatchStepper` 可中断分片迭代 + `TextBlock.replaceKey`、`TextSpan.confirmSpec` 替代块级 `requiresConfirm`、`combat_turn.beats[]` + `applyFrameAtBeat`、结构化 `selectStatusHeader`、`GameState.previousNodeId` 与传送/飞渡/还阳/单向出口清零不变量 |
| `PT-E1-04` | P1 | `cr-engineering` | §2.3 & §6.1 统一 DOM 软上限为 `100` 块并在 `.is-reviewing` 回看期冻结头部淘汰（`overflow-anchor: auto`）；明确 `Cycling Text Link ≤ 4` 档、长按 `400ms` 归零与 `300ms` 防抖落盘 |
| `PT-D1-06` | P2 | `cr-domain` | §4.1 & §5.2.8 统一 50 档行号为 `106 - New_Data.rb:420-430`，统一 42 档简体规范用字 `震古烁今`（注明原库作“震古铄今”） |
| `PT-D1-07` | P2 | `cr-domain` | §4.1 & §5.2.8 增补经典 MUD `briefMode`（首访详景/熟路简景）防跑图疲劳；§8 决策点 3 与 `04` 共享互注去重 |
| `PT-E1-05` | P2 | `cr-engineering` | §7.2 M0 将 `m0_cli_runner`（`apps/cli-runner`）与 `m0_pwa_shell`（`apps/mobile-web`）拆分为独立 `/ws` Scope；§2.3 & §7.1 注明 Android Release Gradle 启用 R8（`minifyEnabled true` + `shrinkResources true`） |
| `PT-E1-06` | P2 | `cr-engineering` | §3.3 & §6.2 彻底清理残留“抽屉”旧术语统一改为“原地纯文字覆盖页（Overlay）”；§8 与 `04` 互注共享战斗入口决策项 |
