# CR Round 1 独立交叉审查报告（软件架构、安卓落地、UI/UX 与 `/ws` 工程流程）

> **审查员**：`cr-engineering`（独立工程与体验对抗审计）  
> **审查轮次**：Round 1  
> **主审对象**：
> - [03-architecture-and-mobile.md](file:///D:/projects/wuxia-mud/docs/research/03-architecture-and-mobile.md)（作者：`mobile-architect`）
> - [04-ui-ux-design.md](file:///D:/projects/wuxia-mud/docs/research/04-ui-ux-design.md)（作者：`ui-designer`）  
> **交叉核对基线**：
> - [01-rmxp-hero-analysis.md](file:///D:/projects/wuxia-mud/docs/research/01-rmxp-hero-analysis.md)（作者：`repo-analyst`）
> - [02-ecosystem-references.md](file:///D:/projects/wuxia-mud/docs/research/02-ecosystem-references.md)（作者：`web-researcher`）
> - 本机 Windows / WSL (`Ubuntu-24.04`) 工具链实测、[BOARD.md](file:///D:/projects/wuxia-mud/workspace/BOARD.md)、[config.json](file:///D:/projects/wuxia-mud/workspace/config.json)、[workspace/.gitignore](file:///D:/projects/wuxia-mud/workspace/.gitignore) 与根目录 [.gitignore](file:///D:/projects/wuxia-mud/.gitignore)

---

## 一、审计结论总览与一手环境核验基线

### 1.1 问题统计

| 严重级别 | 数量 | 问题编号 | 核心阻断点 |
|---|---:|---|---|
| **P0 阻塞** | **5** | `E-R1-01` ~ `E-R1-05` | 本机/WSL 工具链与局域网/NTFS 现实阻塞；PWA SW 与 Capacitor WebView 同包升级锁死；`inkjs`/`XState` vs 纯 YAML 跨文档路线冲突；`03` 引擎/Schema 漏配或违背 `01` 12 项核心机制；`04` 主屏在 `360×780` 纵向挤占仅剩 `124px~160px` 阅读区 |
| **P1 重要缺口或跨文档冲突** | **7** | `E-R1-06` ~ `E-R1-12` | CI 签名密钥与覆盖升级丢档/切后台落盘竞态；引擎缺失只读 Query 层与 `1x/2x` 播放状态游标；M0 门禁过重且 APK 验证滞后至 M3；69 图舆图架空 9 轻功锚点且缺隐藏地图防剧透；高危操作防误触与文曲星主题语义坍缩/安卓缺宋体；当前 `/ws` 非标 `runs/` 目录逃逸 `.gitignore`；内容目录横切引发 `/ws` Scope 锁冲突 |
| **P2 建议优化** | **3** | `E-R1-13` ~ `E-R1-15` | 方案对比客观性校准与旧版 WebView `100dvh` 降级；Base64 存档口令超微信 5,000 字截断隐患；左手镜像模式严禁翻转罗盘方位 |
| **合计** | **15** | `E-R1-01` ~ `E-R1-15` | **不通过，须完成 P0/P1 修订后进入 Round 2 复核** |

### 1.2 本机与项目现状一手实测证据（纠正 `03` §1.2 待核项）

经本轮只读命令实测，项目宿主机与 `D:\projects\wuxia-mud` 真实状态如下（**明确结论**）：

1. **Windows 原生环境**：`node`、`npm`、`pnpm`、`bun`、`java`、`javac`、`adb` 均**未安装**（仅残留空缓存目录 `C:\Users\youhu\AppData\Local\pnpm\store`）；已安装 `git` 与 `py -3`（`python` 指向 `WindowsApps` 别名）。
2. **WSL (`Ubuntu-24.04`) 环境**：
   - 已通过 `nvm` 安装 **Node.js `v22.22.3`**（及 `v20.20.2`）、`npm 10.9.8`、`corepack 0.34.6`，但**尚未启用 `pnpm`**（`pnpm => MISSING`，可执行 `corepack enable pnpm` 激活）。
   - 仅安装了 **OpenJDK 21 JRE**（`/usr/lib/jvm/java-21-openjdk-amd64/bin` 下仅有 `java`、`keytool`、`jpackage`、`rmiregistry`，**无 `javac` 编译器**），且无 `gradle`、`sdkmanager`、`adb`。
   - **网络代理与局域网限制（关键实测发现）**：每次启动 WSL 均输出警告：`wsl: 检测到 localhost 代理配置，但未镜像到 WSL。NAT 模式下的 WSL 不支持 localhost 代理。`——当前 WSL2 处于 **NAT 模式** 且宿主机开有 `localhost` 代理。
3. **项目 Git 与 `/ws` 现状**：
   - `D:\projects\wuxia-mud` 尚未执行 `git init`（无 `.git` 目录）。
   - `ws.py doctor` 当前返回 `0 errors, 0 warnings`，但物理目录存在非标路径 `workspace/runs/20261227_research_rmxp_hero/scratch/` 逃逸 `.gitignore` 规则，且 4 个调研任务在 `BOARD.md` 上的状态/租约与实际落盘文档未同步（详见 `E-R1-11`）。

---

## 二、P0 阻塞级问题详单（必须全部闭环）

### `E-R1-01` [P0 阻塞] 本机 Windows/WSL 双端工具链断层、WSL2 NAT 局域网手机不可达与 `/mnt/d` 跨系统 I/O 陷阱未闭环

- **责任作者**：`mobile-architect`
- **关联章节**：`03` §1.1（第 28 行）、§1.2（第 42 行）、§3.3（第 207–209 行）、§7.2 `m0_repo_bootstrap` / `m0_mobile_pwa_shell`
- **具体依据与对抗核验**：
  1. `03` §1.2 将 WSL 环境列为“待核”，同时在 §1.1 承诺 M0–M2“通过 HTTPS 静态托管或**局域网服务**以 PWA 形态直连安卓手机浏览器，改代码秒级更新”。
  2. 一手实测表明：Windows 原生无 `node/pnpm`；若直接在 WSL (`Ubuntu-24.04`) 内对 `/mnt/d/projects/wuxia-mud` 执行开发，立即撞上三重现实阻塞：
     - **局域网手机无法直连**：当前 WSL2 为 NAT 模式，在 WSL 内启动 `vite --host 0.0.0.0` 仅绑定在 WSL 虚拟网卡子网内，家庭 Wi-Fi 下的安卓手机**无法通过 PC 局域网 IP 访问**（除非配置 Windows `netsh interface portproxy` + 防火墙放行，或切换 `.wslconfig` 为 `networkingMode=mirrored`）；此外宿主机 `localhost` 代理未镜像到 WSL，直接影响 WSL 内 `corepack`/`pnpm` 拉包与 GitHub 推送。
     - **跨系统 DrvFS (`/mnt/d`) 高频小文件 I/O 劣化**：在 `/mnt/d/projects/wuxia-mud` 上由 WSL 执行 `pnpm install`（数万个 `node_modules` 小文件）与 Vite HMR 文件监听，不仅违反 I/O 规范“高频小写入与构建缓存应落高速本地原生存储，避免压在跨系统挂载目录”，还会触发 WSL2 DrvFS `inotify` 跨端失效（Windows 侧编辑器改文件时 WSL 内 Vite 不触发热更）及 5~20 倍安装耗时劣化。
     - **PWA Service Worker 的安全上下文约束**：Chrome Android 对非 `localhost` 的局域网 HTTP IP（如 `http://192.168.x.x:5173`）**默认禁用 `navigator.serviceWorker` 与 `navigator.storage.persist()`**，导致局域网 HTTP 直连根本测不了离线 SW 与持久化授权！
- **修改验收标准**：
  1. 更新 `03` §1.2 环境基线表，填入本机实测结论（Windows 无 Node/JDK；WSL 含 Node `v22.22.3` + `corepack`、仅 JRE 21 无 `javac`、NAT 模式）。
  2. 给出明确、无歧义的**本机开发拓扑推荐与 M0 前置准备步骤**：
     - **首选路径**：在 Windows 原生安装 `Node.js 22 LTS` + `corepack enable pnpm`，直接在 `D:\projects\wuxia-mud` 原生 NTFS 磁盘运行 Vite/Vitest（彻底消除 `/mnt/d` 9P I/O 瓶颈、DrvFS `inotify` 失灵与 WSL2 NAT 端口转发问题）；
     - **备选路径（纯 WSL 开发）**：明确写出 `.wslconfig` `networkingMode=mirrored`（或端口转发）、`usePolling` 限制，以及将 Vite `cacheDir` / `pnpm store` 置于 WSL 原生 ext4（`~/.cache/`）的配置约束。
  3. 明确区分**手机真机联调通道**：① 局域网 `http://<LAN-IP>:5173` 仅用于 UI/逻辑 HMR 快调（明确标注非 HTTPS 下 SW/`storage.persist` 降级行为，或通过 USB `adb reverse tcp:5173 tcp:5173` 走手机 `http://localhost:5173` 安全上下文）；② Cloudflare Pages / GitHub Pages HTTPS 预览环境用于验证完整 PWA 离线安装与 `storage.persist()`。

---

### `E-R1-02` [P0 阻塞] PWA Service Worker（`vite-plugin-pwa`）与 Capacitor 7 WebView 同包混装导致 APK 升级锁死旧缓存与资源双倍膨胀

- **责任作者**：`mobile-architect`
- **关联章节**：`03` §1.1（第 29 行）、§3.3（第 198 行 `vite.config.ts # base: './' + vite-plugin-pwa 配置`）
- **具体依据与技术约束**：
  1. Capacitor 7 在 Android 上默认通过 `WebViewAssetLoader` 将打包进 APK `assets/public` 的静态资源映射在 **`https://localhost`** 域下运行。
  2. 若按 `03` §1.1/§3.3“基于同一套前端构建产物（开启 `vite-plugin-pwa` + `base: './'`）”直接 `cap sync android` 打进 APK：
     - **覆盖升级锁死旧版 Bug（致命）**：`https://localhost` 满足安全上下文，Service Worker 会在 WebView 内激活并把整包 JS/CSS/`ContentBundle.json` 写入 WebView Cache Storage（Workbox 默认 ` Precache / CacheFirst`）。当玩家下载新版本 `v0.2.0.apk` 侧载覆盖安装 `v0.1.0.apk` 时，APK 内的 `assets/public` 虽已更新，但 WebView 持久化目录中的旧 Service Worker 仍拦截请求并返回 Cache Storage 里的 `v0.1.0` 旧脚本与旧剧情包（甚至因新旧 chunk hash 不一致直接白屏报错）！
     - **本地资源双倍占用**：APK 内置 `assets/public` 已是 100% 纯离线本地文件，SW 再复制一份到 WebView Cache Storage 属于无意义的存储双倍浪费。
     - **`base` 路径冲突**：GitHub Pages 部署通常位于子路径（如 `/wuxia-mud/`），而 Capacitor `https://localhost/` 位于根路径 `/`，单一 `base: './'` 与 PWA Manifest `scope`/`start_url` 混用极易导致路由与图标加载404。
- **修改验收标准**：
  1. 在 `03` §3.3 与 §6 中明确拆分构建目标环境变量（如 `pnpm build:pwa` 与 `pnpm build:cap`）：
     - `build:cap` 构建期**彻底关闭 `vite-plugin-pwa` 注入**（不生成 `sw.js`），并在客户端启动入口检测 `Capacitor.isNativePlatform()` 时主动调用 `navigator.serviceWorker?.getRegistrations()` 注销任何历史残留 SW；
     - 显式规定 `build:pwa` 与 `build:cap` 各自的 Vite `base` 与 Manifest 配置策略。

---

### `E-R1-03` [P0 阻塞] 剧情脚本与状态机技术路线跨文档严重冲突（`02` 强推 `inkjs` + `XState` vs `03` 纯手写扁平 YAML 对话 + 无依赖自研 FSM）

- **责任作者**：`mobile-architect`、`web-researcher`
- **关联章节**：`02` §1（第 18 行）、§4.2（第 102–104 行）、§4.4（第 127–128 行）、§6（第 185–188 行） vs `03` §4.2.2、§5.1（第 329–336 行）、§5.2.7（第 472–494 行）、§8（第 648–685 行）
- **具体依据与工程裁决分析**：
  1. **跨文档直接矛盾**：`02` 给 `inkjs` 打出 `★★★★★ 强烈推荐`、给 `XState` 打出 `★★★★☆ 推荐用于引擎核心状态管理`，并在 `02` §6 提请用户拍板“`inkjs` vs 全量 JSON/YAML”；而 `03` §5.1 的选型表完全未评估 `inkjs`，直接定案纯手写 YAML `nodes -> choices -> next` 跳转图，且 `03` §8 的 3 个待拍板决策点与 `02` §6 口径不一，若直接呈交用户会造成决策混乱。
  2. **两边各自方案的真实工程短板（对抗审计）**：
     - **纯手写扁平 YAML 对话图（`03` §5.2.7）的设计不足**：在 `03` §5.2.7 中，每个 `node` 仅有一段 `text: string` + `choices[]`。面对 `01` §6.2–§6.3 中的复杂多轮交互（如铸剑谷干匠/墨邪 4 兵器连考与命名重铸、桃花源 5 步迷雾寻路、多师父拜师条件盘问、六石板三结局长演出），哪怕一段 8 句的线性师徒对白也得拆成 `node_1` -> `choice: 继续` -> `node_2` ... 8 个具名节点；一旦加入基于门派/性别/道德的插值台词与汇合分支（Gather/Weave），手写 YAML 很快退化为不可维护的 `goto` 标签地狱。
     - **直接裸上 `inkjs`（`02` §4.2）的契约断裂**：`04` §3.4 的核心交互亮点是 **`ConditionChip` 锁标透明化**（不满足条件时选项不消失，而是半透明灰显 `[需银两 10 两 · 当前仅 4 两] 🔒` 以引导养成，仅对隐藏剧情如 `[持有: 三角石板]` 未满足时完全隐藏）；且 `03` §5.3 L2 要求静态检查 **Flag 生产/消费配对**。原生 Ink 语法 `* {gold >= 10} ...` 在条件为假时会**直接吞掉该选项**，不返回未满足选项及其结构化差值解释，且把状态读写藏进 `.ink` 脚本会击穿 `packages/content-schema` 的 Zod 静态引用图检查！
     - **`XState`（`02` §4.2）在确定性单机引擎中的冗余**：`packages/engine` 采用纯函数 `step(state, cmd) -> { nextState, events }` 配合可序列化 `SaveState`（Delta JSON），引入 `XState v5` Actor 运行时反而增加状态快照序列化耦合与包体复杂度。
- **修改验收标准（清晰工程收敛裁决）**：
  1. **状态机裁决**：`02` 与 `03` 统一明确 **`packages/engine` 不引入运行时 `XState` 依赖**，采用零依赖纯 TypeScript 可辨识联合（Discriminated Union）纯函数状态机（`02` 将 `XState` 调整为“状态图建模思路参考，不作运行时强依赖”）。
  2. **剧情层收敛架构（结构化 YAML 底座 + 增强型序列对话 IR + 按需挂载 Ink 编译器）**：
     - **M0–M1 统一采用增强后的结构化 YAML Schema**（保证 100% 静态 Lint 与 `explainConditions` 契约），但 `03` §5.2.7 **必须补齐三个关键表达力缺口**：① 支持多段连续台词序列 `lines: Array<{ speaker?: string; text: string; condition?: Condition }>`（消除无分支对白的 `node` 碎片爆炸）；② 选项显式区分 `visibility_condition`（不满足则彻底隐藏，用于三角石板/隐藏交换防剧透）与 `enable_condition`（可见但灰显锁标，驱动 `04` 的 `ConditionChip`！）；③ 支持内联条件文本片段或模板宏。
     - **预留标准 `DialogueScriptAdapter` 接口**：若 M2+ 长篇原创支线需要引入 `inkjs`（MIT），仅允许通过构建期编译为统一中间对话帧或通过受控外部函数（`EXTERNAL has_flag` / `#requires:` 标签）桥接，严禁绕过引擎 `Effect` 执行器直接改写 `SaveState`。
  3. 同步对齐 `02` §6 与 `03` §8 的待拍板表述，消除跨文档推荐冲突。

---

### `E-R1-04` [P0 阻塞] `03` 的引擎公式与数据 Schema 遗漏或违背 `01` 一手核实的 12 项核心机制与数值模型

- **责任作者**：`mobile-architect`（对照 `repo-analyst` 的 `01` 报告校准）
- **关联章节**：`03` §4.2.1~§4.2.5、§5.2.1~§5.2.8 vs `01` §1.3、§2.2~§2.3、§4.1~§4.3、§5.1~§5.4、§6.1~§6.4
- **具体依据（逐项核实的 12 处硬冲突/漏配）**：
  1. **物理战斗核心公式模型错位**（`03` §4.2.2/§5.2.8 vs `01` §5.2）：`03` 编写了传统西式 RPG 线性百分比常量（`base_hit_rate: 0.78`、`crit_base_rate: 0.08`、`crit_multiplier: 1.5`、`parry_damage_reduction: 0.65`）。而 `01` §5.2 源码证实原版**无暴击率/暴击倍率**，**招架是完全格挡免伤（`Miss.2`）而非减伤 65%**，核心采用 **`kf_power` 有效等级三次方权重 + 三重命中判定（轻功闪避 `Miss.1` -> 招架格挡 `Miss.2` -> 尹贺谷忍法影分身 `Miss.3`）**，且持兵器时加力收益 `/ 6`、空手仅 25% 概率打出内伤扣减 `maxhp`、习得《吸血大法》普攻按比例回血。
  2. **茅山法术命中与内力反弹自伤缺失**（`03` §5.2.4 vs `01` §5.3）：原版法术存在独立失败率公式，且当施法者 `user_dmg < target_dmg` 时会触发**被敌方深厚内力反弹炸伤自己**，以及 `三昧火(35)` 永久烧毁非关键掉落物、`暴风雪(39)` 5~19 回合冰冻。`03` 的 `special_actives` 仅有 `{ hits, damage_mult_per_hit }`，完全无法表达法术对抗与反弹。
  3. **回合内“免费动作”与“疗伤禁入战斗”冲突**（`03` §4.2.2 vs `01` §4.3/§5.1）：`01` 证实原版战斗内**调加力/吸气、吃药/换装、调整招式均不消耗行动回合**，且**内力疗伤（治内伤 `maxhp -> full_hp`）仅限非战斗使用**（战斗内恢复内伤只能吃金创药/生肌膏）！而 `03` §4.2.2 状态图将全部 6 动作画为推进 `回合+1`，且与 `04` §3.3 一并误把“内力疗伤”放进了战斗内 `FORCE_OP`！（若计划做现代平衡改造限制每回合免费吃药次数，必须在 `balance` 配置中显式参数化，不可误作原版基线。）
  4. **战报词库维度残缺且轻重词有误**（`03` §4.2.2/§5.2.8 vs `01` §3.2/§5.4）：原版 6 级出手轻重原文为 `[极轻, 很轻, 不轻, 不重, 很重, 极重]`（`03` 误写为 `甚轻/较轻...`），且 `03` 遗漏了 **6 类物理伤型 × 8 档伤害词**、**3 系法术 × 6 档法术伤词** 与 **16 个受击部位**。
  5. **69 张地图拓扑层级与 9 处轻功飞行锚点缺失**（`03` §5.2.1 vs `01` §6.1）：`03` `maps/nodes` 缺少 `outdoor: boolean`（原版 36 张室外图允许施展轻功）、`fly_anchor_id`（9 处轻功直达锚点，需有效轻功 `>=30` 且耗内力 `200`）以及隐藏入口前置发现条件 `visibility_condition`（用于八大坛持图现身、铸剑谷挑战解锁、武当山间盆地）。
  6. **15 秒实时心跳（`digesting`）转离散步进时钟的换算断层与饥饿致死误判**（`03` §4.2.4/§5.2.8 vs `01` §2.3/§6.3）：
     - `01` §2.3 证实原版饥渴归零**不会扣血致死**（仅停止自然恢复气血/内伤/内力/法力），而 `03` §5.2.8 凭空增加了 `starving_hp_penalty_ratio: 0.05`；
     - 原版 **12 现实小时（43,200 秒）= 年龄 +1 岁**（直接决定 `<18岁` 拿菜花宝典、`>=20岁` 红莲教义加成与结婚、`14~29/60岁` 气血内力上限成长、`<48小时` 神行太保结局），且运石（180s）、捕快（300s）、三大任务超时（20min）、喝女儿红（快进 3h）均绑定现实秒。`03` 改为离散 `Tick = 1 刻钟` 后，**未定义行动 Tick、离线闭关现实耗时与年龄增长/任务冷却/任务超时的精确换算锚点**。
  7. **善恶道德基线自相矛盾 + 战后「劈/不劈」世界永久状态缺失**（`03` §4.2.1/§5.2.3 vs `01` §2.3/§5.4）：`03` §4.2.1 写明“道德初始 `128`”，却在 §5.2.3 `sect_bagua` 写出 `{ key: alignment, op: ">=", value: -50 }`（误套用 `0` 中线正负坐标系！原版中线为 `128`，`<128` 即为恶人）。同时 `SaveState` 缺少 `kill_list`（选“劈”后 NPC 永久变骷髅、喽啰消失、推进八大坛 `tan_id`；选“不劈”不扣道德但仍掉落金钱、普品与六掌门三角石板）。
  8. **24 位分层师父阶梯与跨派令牌现身机制缺失**（`03` §5.2.3 vs `01` §4.1）：原版无“门派贡献度 `min_contribution`”，而是 **24 位师父独立拜师门槛**（含性别、先后天属性、前置武功等级，以及**留孙真人掉「兽王令牌」解锁兽王派娜可露、北海鳄神掉「茅山令牌」解锁茅山派茅盈**的跨派闭环，加上未拜师读秘籍自动归入**逍遥派**及禁叛师规则）。
  9. **武学 6 槽严格兵器匹配与招架退化规则漏配**（`03` §5.2.4 vs `01` §4.2）：武器类别不匹配兵刃武功时退化为 `基本兵刃/2`；招架槽武功与当前攻击武功不一致时退化为 `基本招架/2`；以及请教经验立方门槛 `exp >= lv^3 / 10`、升级平方阈值 `(lv+1)^2`、练功禁内伤（`maxhp == full_hp`）且需 `maxfp >= eff_lv * 10`。
  10. **铸剑谷 4 兵器连考与 #31 自制神兵运行时实例 Schema 缺失**（`03` §5.2.5 vs `01` §6.3.6）：静态 YAML 仅有 `customizable: false`，未定义 `SaveState` 中的 `CustomWeaponInstance`（自定义名称、剑/刀/杖/鞭子类型、重铸次数 `reforgeCount`、51 档攻击前缀、4×5 毒/回/闪/命特殊词缀、5×5 属性后缀）。
  11. **10 个隐藏以物易物任务与特殊捐赠动作缺失**（`03` §5.2.6/§5.2.7 vs `01` §6.3.5）：缺少 `GIVE_ITEM` 交互命令与 `on_give_item` 触发器（覆盖 10 项隐藏交换、献王蛇胆解锁雪花六出第 6 剑、向华岳捐 50 万两可重复 `+1 福缘` 至 250）。
  12. **六石板三结局分支、11 档通关称号计数器与原版 `GmudConfig` 模式开关缺失**（`03` §4.2.6 vs `01` §1.3/§6.2/§6.4）：`SaveState` 需补充结局统计计数器（杀人数、捕快/杀手完成数、累计游戏时长/Ticks、小游戏最高分、是否杀 `125 道德和尚`），并在配置中显式收录 `paceMode: 'classic' | 'fast'`（对齐 `$fast_mode`）、`enemyAiMode: 'classic' | 'plus'`（对齐 `$npc_plus` 64 位强化 NPC）及修复原版 4 处 Bug + 铸剑谷步行出口。
- **修改验收标准**：
  1. `03` 全面移除 §1.2/§5.2.8 中“待 `01` 落盘后填入”的过时表述，将上述 12 项实测机制完整对齐至 §4 子系统设计与 §5.2 八大实体 + `SaveState` Schema 中。
  2. 修正 `alignment: -50` 坐标系错误（统一使用 `morals` 基线 `128` 或显式说明映射），修正饥饿致死与战斗内疗伤偏差（或在“经典 vs 现代改良配置表”中明确标注哪些是刻意改良开关）。
  3. 给出清晰的 **离散时间 Tick 换算表**（1 步移动 / 1 次请教 / 1 次打坐 / 1 小时离线闭关 分别推进多少 Tick，多少 Tick 增长 1 岁、恢复多少自然气血内伤、扣减多少饥渴与任务冷却）。

---

### `E-R1-05` [P0 阻塞] 江湖主屏纵向空间严重超支（像素级核算：主流 `360×780` / `390×844` 安卓屏仅剩 `124px~220px` 阅读区，且 `360px` 窄屏顶栏与战斗头横向折行溢出）

- **责任作者**：`ui-designer`
- **关联章节**：`04` §3.2（第 218–252 行）、§3.3（第 273–296 行）、§4.3（第 584–598 行）、§5 决策 2（第 622–627 行）
- **具体依据（像素级硬核算）**：
  1. **纵向预算核算（按 `04` 自身 44~48px 最小触控热区、`8px` 间距、`16px / 1.7` 行高 = `27.2px/行` 硬规范逐块累加）**：
     - **主流安卓可用视口高度（扣除顶部挖孔状态栏 `32~36px` 与底部手势小白条 `20px`）**：
       - `360×780`（M0–M2 Chrome 浏览器含 `56px` 地址栏）：可用高度仅 **`692px`**；
       - `360×780`（全屏 APK / 已安装 PWA）：可用高度 **`728px`**；
       - `390×844`（中屏全屏 APK）：可用高度 **`788px`**。
     - **`04` §3.2 主屏固定与操作区块实际总高**：
       - ① `TopStatusHeader`：线框注释写 `(48px)`，但实际画了 **3 整行**（第 1 行姓名/境界 + 须满足热区的 `[舆图][设置]` 约 `36px`；第 2 行三层血条 + 内力条约 `24px`；第 3 行地点 + 饥渴补给胶囊 + 时辰天气约 `28px` + 边距）=> **实占 `88px ~ 96px`**（比注释虚标多出近一倍！）。
       - ② `SceneBriefCard`（默认展开态）：外边距 + 标题折叠栏 `28px` + 2~3 行正文 `55~82px` + 内边距 => **实占 `96px ~ 120px`**。
       - ③ `SceneEntityTray`（场景人物与物件）：标题 `24px` + 线框所示 2 行胶囊（`2 × 44px + 8px 间距`）+ 上下内边距 `14px` => **实占 `138px`**（在平安镇商业街 `M15` 等多 NPC 场景若折出第 3 行则高达 **`190px`**！）。
       - ④ `DirectionNavigator`（默认 3×3 九宫格罗盘）：标题切换栏 `26px` + **3 行方向按钮**（北 / 西·中·东 / 南，按 §4.3 热区底线 `3 × 44px + 2 × 8px 间距`）+ 内边距 `10px` => **实占 `184px`**（注：`04` §5 决策 2 声称 3×3 罗盘比单行胶囊“多占约 `56px`”，实算 `3 行 vs 1 行` 多占 `2 × (44+8) = 104px`！）。
       - ⑤ `BottomNav`（底部 5-Tab 栏）：**`56px`**。
       - **固定框架与交互区合计**：`90 + 102 + 138 + 184 + 56 =` **`570px`**！
     - **留给核心 `NarrativeLogFeed`（叙事阅读区）的真实剩余高度**：
       - `360×780` 浏览器态：`692 - 570 =` **`122px`（仅占屏 `15.6%`，只够显示 4 行 `16px` 汉字；若用户调至 `20px` 大字号，仅剩不到 3.5 行！）**；
       - `360×780` 全屏 APK 态：`728 - 570 =` **`158px`（仅占屏 `20.3%`，约 5.5 行字）**；
       - `390×844` 全屏 APK 态：`788 - 570 =` **`218px`（占屏 `25.8%`，约 7.5 行字）**——均远低于 `04` §3.2 线框自称的 `占屏 ~38–42%` 与 §4.3 规划的 `36%` 阅读区！
  2. **`360px` 窄屏横向溢出实算（两处）**：
     - **主屏顶栏第 2 行**（`04` §3.2 第 221、264 行）：`360px` 屏宽扣除左右 `16px` 边距仅剩 **`328px`**。`血 + 进度条 + 360/420(500)`（约 `158px`）+ `内 + 进度条 + 240/400(+20)`（约 `152px`）已占 `310px`；一旦按第 264 行习得茅山法术后“在内力右侧自动并列法力微条 `法 120/200`（约 `95px`）”，总宽达 **`405px` > `328px`**，必然强行折成第 4 行并再度挤压阅读区！
     - **战斗页 `CombatHeaderBoard`**（`04` §3.3 第 278–279 行）：左右双栏并排对比，每侧仅宽 **`156px`**，根本放不下 `血 ████░░▓▓ 180/280(420)`（进度条 + 12 位等宽数字至少需 `165px`），小屏必发生文字截断或错位折行。
- **修改验收标准**：
  1. 在 `04` §3.2 中附入针对 **`360×780` 与 `390×844` 的真实像素预算核算表**，并对主屏做紧凑化重构，确保在 **`360×780` 全屏态下 `NarrativeLogFeed` 净高 ≥ `320px`（≥ 11 行 `16px` 正文，占可用高 ≥ 44%）**：
     - **重构项 A（顶栏瘦身至真 2 行 `≤ 64px` 且防 `360px` 溢出）**：首行合并 `📍地点·时辰 | 角色名[境界] | [图][⚙]`；次行采用紧凑血内双条（数字叠排或默认显示 `360/420`，内伤满值 `(500)` 通过斜纹占比呈现并在点按气泡展开；法力条作为内力条下方 `3px` 幽紫副轨或三栏紧凑叠字，确保 `328px` 内绝不折行）。
     - **重构项 B（取消独立常驻 `SceneBriefCard` 盒子，回收 `~100px`）**：将“进入新场景时的标题与环境描写”作为**叙事流内的置顶首段场景卡**随阅读自然上滚（点击罗盘中心/顶栏地点名可随时重现或展开环境描写）。
     - **重构项 C（`SceneEntityTray` 限高防膨胀，回收 `~60px`）**：改为**单行横向可滚胶囊轨**（或最多 1 行常驻 + 超出 `[更多人物/设施 (N) ▾]` 抽屉展开），彻底杜绝商业街 6~8 个 NPC 撑爆下半屏。
     - **重构项 D（出口导航默认轻量化，回收 `~88px`）**：默认采用**自适应紧凑方位胶囊条**（1~2 行，`52~96px`）或**可折叠迷你十字罗盘**，将“常驻 3×3 全尺寸九宫格（`184px`）”调整为大屏可选或抽屉态，并修正 §5 决策 2 中失实的 `56px` 空间代价描述。
  2. 修正 `04` §3.3 `CombatHeaderBoard` 窄屏排版：在 `≤ 390px` 宽度下将敌我血条与 `180/280(420)` 数值改为**上下双行叠排**（条在上、等宽数字在下），保证 `156px` 单栏宽度内零溢出。

---

## 三、P1 重要缺口与跨文档冲突详单

### `E-R1-06` [P1 重要缺口] CI 签名密钥持久化（防覆盖安装丢档）、国产 ROM 侧载拦截与切后台异步落盘竞态缺失

- **责任作者**：`mobile-architect`
- **关联章节**：`03` §1.1、§2.2、§2.3、§6.2~§6.3、§7.2 `m3_ci_apk_pipeline`
- **具体依据**：
  1. **签名不一致 = 强制卸载 = 私有目录存档全毁**：Android 系统强制校验升级 APK 的签名证书指纹。若前期试玩安装 CI Debug 签名（或临时生成 Keystore）APK，后期切换为正式 Release Keystore（或 CI 重建丢失密钥），手机覆盖安装会直接报 `INSTALL_FAILED_UPDATE_INCOMPATIBLE`。用户一旦卸载旧版重装，`03` §6.3 赖以防清理的 **`@capacitor/filesystem` `Directory.Data` 私有沙盒目录会被安卓系统连根清除**！
  2. **切后台 `onBackground` 多步跨桥异步写竞态**：`03` §4.2.6 与 §6.2 设计在 `onBackground` 时通过 `writeSlotAtomic` 执行“写 `.bak.tmp` -> 读回解析校验 SHA-256 -> `rename`”。在 Capacitor 中每次 `Filesystem` 调用都是一次 WebView <-> Native 异步 Bridge IPC；当用户在国产 ROM 上滑划掉最近任务卡片或系统低内存强杀时，`onPause` 留给 WebView JS Promise 链的时间极短，3~4 次连续异步 IPC 极易被半途挂起或杀断。
  3. **国产 ROM 侧载与更新现实未告知**：HarmonyOS（含纯净模式/纯血鸿蒙兼容约束）、HyperOS/MIUI、ColorOS、OriginOS 对侧载未备案个人签名 APK 会触发多级风险拦截弹窗，且 APK 无内置热更时每次更新需重新下载安装（需单调递增 `versionCode`）。
- **修改验收标准**：
  1. 在 `03` §7 / CI 设计中规定：**首次分发 APK 前即生成唯一持久化 Release Keystore**，存入 GitHub Actions Encrypted Secrets（`ANDROID_KEYSTORE_BASE64` 等）并由用户本地加密冷备；CI 按 Git Tag / `github.run_number` 自动递增 `versionCode`，确保全生命周期 100% 原地覆盖升级不丢档。
  2. 优化持久化时机与原子写协议：**每次关键 `engine.step()`（移动、战后、交易、修炼结算、任务推进）完成后立即异步落盘**，不等切后台才存；写盘改为“单次写 `slot.tmp`（内含 `checksum_sha256`）-> 原生 `rename` 轮换 `slot.json` 与 `slot.bak`”，将耗时的校验前置到内存序列化与**启动读档回退（主槽校验失败自动回退 `.bak`）**，缩短单次落盘 IPC 链路；并在每次检测到 App `versionCode` 升级首启前自动冻结备份一份 `pre_app_upgrade_backup`。
  3. 在 `03` §2.3 补充国产安卓 ROM 侧载纯净模式放行指引与 `AndroidManifest.xml` 备份策略（如 `allowBackup` 显式配置）。

---

### `E-R1-07` [P1 跨文档契约缺口] 引擎 `step(state, cmd)` 契约缺失只读查询（Query/Selector）层、`1x/2x` 战报播放状态游标与批量行动中断协议

- **责任作者**：`mobile-architect`、`ui-designer`
- **关联章节**：`03` §4.1（第 218–232 行）、§4.2.3、§6.1 vs `04` §1.2 #6、§3.2~§3.7
- **具体依据**：
  1. **只读派生态查询（Query API）空白**：`03` 仅定义了状态变更入口 `step(state, command, registry)` 和单个 `explainConditions`。但 `04` 的大量交互发生在发令前：
     - 点开 `NpcActionSheet`（§3.2）：需计算 NPC 50 阶评价徽章、可触发动作集（是否可拜师/请教/交易/隐藏换物）；
     - `DialogueStage`（§3.4）：需过滤 `visibility_condition` 并对所有可见分支输出 `ConditionChip` 状态列表；
     - 战斗 `[施展绝招]` / `[临阵调招]` 抽屉（§3.3）：需实时预览各绝招内力/法力消耗、剩余冷却、兵器是否匹配及不可用原因；
     - 行囊页（§3.7）装备攻防差值（`+12 / -4`）与人物页（§3.5）距下一境界百分比进度（`72%`）及四维公式气泡。
     若不在 `packages/engine` 暴露统一只读 `Selectors / ViewModels`，UI 层必将重写一套公式与条件判断，直接破坏 `03` §3.2 同源约束。
  2. **`1x / 2x` 战报逐招播放与顶栏血条“秒跳剧透”竞态**：`engine.step(state, ATTACK)` 在 `<1ms` 内同步算完玩家出招 + 敌方反击 + 胜负，直接返回终态 `nextState`。若 UI 顶栏/战斗头直接绑定 `SaveState.hp`，在 `1x` 逐招播放战报文本的第 0 毫秒，**血条就已经瞬间扣到底甚至直接弹出「劈 / 不劈」结算框**，彻底毁掉逐招战报悬念；且播放期间玩家连点按钮会引发重复派发竞态。
  3. **连续修炼与步进寻路的批量中断契约缺失**：`04` 设计的“连续打坐/练功至瓶颈或饥渴 <20% 自动停下”以及舆图“步进前往（6 步，途中遇奇遇停下）”，缺少引擎层的受控批处理步进协议。
  4. **离线闭关时钟回拨防护与确定性读档随机数说明**：`RESUME_OFFLINE` 需明确应对系统时间回拨（`now < startedAt`）与封顶裁剪；且多槽手动存档读档后因 `GameState.rngState` 确定性保留，相同操作结果恒定（天然防 S/L 刷铸剑词条，或需明确是否在特定节点混入操作熵）。
- **修改验收标准**：
  1. `03` §4.1 增补 **`EngineQuery` 只读选择器接口集**（`selectSceneView`、`selectNpcInteraction`、`selectDialogueFrame`、`selectCombatDeck`、`selectCharacterSheet`、`previewEquipDiff`），确保 `04` 所有派生数值与芯片零 UI 重复计算。
  2. `03` §6.1 与 `04` §3.3 明确**“权威落盘态（`committedState`）与演出呈现游标（`presentedFrame`）双轨同步协议”**：`engine.step()` 后 `committedState` 立即持久化防丢档，每个 `COMBAT_ACTION` 携带帧后快照 `{ actorHp, actorMaxHp, targetHp, targetMaxHp, injuryLevel }`；`1x/2x` 模式下战斗头按事件播放游标逐帧更新血条（播放期锁定指令面板或“轻触快进至当前回合末帧”）。
  3. `03` §4.1 增补 `stepBatch(state, plan, stopPolicy)` 批处理中断契约（遇奇遇、突破、瓶颈、饥渴阈值、战斗即刻停在精确中间帧）及离线时钟单调裁剪规范。

---

### `E-R1-08` [P1 流程风险] M0 门禁前置过重阻塞最小可玩原型，且 Capacitor 安卓 APK 真机验证被高风险推迟至最末阶段 M3

- **责任作者**：`mobile-architect`
- **关联章节**：`03` §5.3（第 521–539 行）、§7.2（第 584–590 行）、§7.3（第 594–601 行）
- **具体依据**：
  1. **M0 过度工程化**：M0 目标仅为“平安镇 3 节点 + 2 NPC + 1 场战斗演示”，`03` 却要求在 M0 一次性建齐 8 大完整 Schema 编译器 + 4 级静态 Lint（含 Flag 生产/消费跨文件 AST 图配对、BFS 孤岛检测、对话环检测、180 字文案检查）+ Golden Replay 快照框架，显著拉长首版可玩反馈周期。
  2. **安卓 APK 真机集成滞后倒置**：用户核心诉求是“先搭好安卓手机可玩的基础框架，再持续填充人物、剧情、事件”。但 `03` §7.2 把整个平安镇、3~5 大门派、主支线规模化填充全部塞在 M2，直到**最后一站 M3** 才首次接入 `Capacitor 7`、真机 `Filesystem` 私有目录存档、物理返回键与 GitHub Actions APK 流水线！一旦 WebView 路由、存储权限、挖孔安全区或 CI 打包在真机暴露兼容问题，返工面将波及 M0–M2 全量 UI 与平台代码。
- **修改验收标准**：
  1. **M0 减重聚焦最小可玩闭环**：M0 仅强制要求 **L1（Zod Schema 结构校验）+ L2a（基础跨文件 ID 存在性检查）+ 核心引擎状态演进单测**；将 **L2b（Flag 生产/消费闭环）+ L3（BFS 可达性/死循环图检测）+ L4（移动端段长检查）** 后移至规模化填内容前的 **M1 准出 / M2 准入** 门禁。
  2. **前移安卓 APK 真机基座至 M1（或拆设 M1 为“安卓 APK 双形态底座 + 原版核心数值闭环”）**：在规模化填充平安镇与十大门派内容（M2+）之前，必须先跑通 Capacitor 7 真机离线 APK 安装、`Filesystem` 原子存档、返回键拦截与 CI 自动出包，形成“每填一批内容即可直接装 APK 试玩”的稳固流水线。

---

### `E-R1-09` [P1 跨文档脱节] 69 张地图双层舆图未对齐 `01` 实测拓扑，免费「快捷前往」架空原版 9 锚点轻功机制，且缺隐藏地图防剧透规则

- **责任作者**：`ui-designer`
- **关联章节**：`04` §3.6.A（第 392–423 行） vs `01` §6.1（第 247–296 行）
- **具体依据**：
  1. `01` 已完成全部 69 张地图与传送坐标的一手解码（`M01 失落的世界` 枢纽串联平安镇 20 图、八大门派 34 图、东海/南海、八大坛 8 图、桃花源 4 图、铸剑谷 `M67`、时空的尽头 `M22`，外加 `M02` 组织空节点），而 `04` §3.6.A 仍停留在待核示意连线（如误将桃花源挂在茅山派下方，实测桃花源在 `M01` 西侧 `(3,22)`，铸剑谷才挂在茅山干匠挑战之后）。
  2. **机制冲突**：`04` 舆图底部直接提供无门槛 `[🐎 快捷前往]`，架空了 `01` §6.1 解码的原版标志性玩法——**轻功飞行（`Scene_Fly.rb`：室外地图 + 有效轻功 `≥30` + 消耗 `200` 内力 -> 直达 9 大门派/城镇锚点）**。
  3. **局部拥挤与剧透**：平安镇单区就有 **20 张地图**，若在 `360px` 宽的「平安镇详图」单层平铺 20 个可点胶囊（每个热区 ≥44px），依然会严重重叠杂乱；且线框用虚线画出 `┄┄[? 铸剑谷]`、`┄┄[? 桃花源]`，对八大坛、时空尽头、山间盆地等隐藏秘境会造成提前剧透。
- **修改验收标准**：
  1. `04` §3.6.A 依据 `01` §6.1 真实拓扑更新双层（含街区聚合）舆图方案：
     - **世界大域层**：以 `失落的世界` 为中心展示已解锁区域节点（平安镇 + 八大门派 + 东海/南海等，共约 12~15 个大域锚点，`360px` 屏清爽不挤）；
     - **区域内景层**：对平安镇 20 图按 **5 个子片区**（镇西生活圈、镇东官武圈、商业街、四郊、室内子房）聚合或焦点展开，确保同屏可点节点 `≤ 10` 个且满足 `44px` 热区与 `8px` 间距。
  2. **轻功融合导航**：将无条件 `[🐎 快捷前往]` 升级为 **`[🦅 轻功直达 (-200内力)]`**（仅对 **9 个原版轻功锚点** 且满足室外 + 有效轻功 `≥30` 时亮起，未满足时用芯片提示门槛）+ **`[🧭 步进前往]`**（沿已探索路径按步推进时间/饥渴并正常判定奇遇）。
  3. **严格迷雾防剧透**：未发现的普通相邻节点显示 `[? 未探之地]`；**强条件隐藏秘境（八大坛 8 图、铸剑谷、桃花源、时空的尽头、武当山间盆地）在未获得对应地图/传闻/Flag 前在舆图上完全隐匿（零连线、零问号占位）**。

---

### `E-R1-10` [P1 体验与实现缺陷] 高危不可逆操作防误触保护不足、「文曲星」主题语义色坍缩违反无障碍规范、安卓离线缺少中文字体资产预算

- **责任作者**：`ui-designer`（字体打包协同 `mobile-architect`）
- **关联章节**：`04` §2.2（第 75–97 行）、§2.3（第 103–105 行）、§3.3（第 293–317 行）、§3.6.B（第 427–458 行）、§3.7（第 467 行）、§4.2（第 556–578 行）
- **具体依据**：
  1. **三大高危操作误触陷阱**：
     - **战斗 `[🏃 尝试逃跑]`**（§3.3）：位于底部 2×3 网格**右下角**——恰好是右手单手持机时大拇指根部（大鱼际）最易误碰区域；逃跑失败白挨一刀，逃跑成功直接中断 Boss 战。
     - **战后 `[⚔️ 手起刀落（劈杀）]`**（§3.3）：玩家在 `2x/即时` 战斗连点屏幕快进战报时，胜负结算浮层突然弹出，`[劈杀]` 仅带“暗红描边”而无防连点锁！一旦误触，按 `01` §5.4 机制 **NPC 永久进入 `kill_list` 变成地图骷髅且大幅扣道德**，可能直接废掉拜师或隐藏交换链！
     - **手动存档覆盖与「歪脖树上吊」删档**（§3.6.B / `01` §5.4）：`[槽位1 手动覆盖保存]` 未规定新旧档摘要对比二次确认（极易用新建小号误覆盖几十小时大号）；原版西郊歪脖树上吊永久删档也须最高等级防误触。
  2. **「文曲星怀旧（`retro`）」主题语义色全面坍缩**：
     - 核查 `04` §4.2 CSS：`[data-theme="retro"]` 中 `--ink-primary`、`--accent-primary`、`--stat-hp`、`--semantic-success`、`--semantic-danger` **5 个完全对立的语义 Token 全部指向同一个色值 `#1D2818`**；`--stat-fp`、`--stat-mp`、`--semantic-warning` 全部指向 `#2D3B24`！
     - 这导致 §3.7“攻防差值（绿色 `+12` / 红色 `-4`）”、§3.4 条件芯片（满足 vs 危险警示）、血条与法力条在文曲星主题下完全失去颜色区分，同时违反 WCAG 1.4.1（不得仅靠颜色传递语义）。
  3. **安卓真机“书卷宋体”离线失效**：
     - `04` §2.3 与 §3.6.B 设计了 `(● 清晰黑体) (○ 书卷宋体)` 切换，CSS 字体栈写为 `"Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", serif`。
     - **安卓系统现实**：绝大部分国产安卓 ROM 系统仅内置无衬线黑体（`Noto Sans CJK` / `HarmonyOS Sans` / `MiSans`），**系统层根本没有预装任何中文宋体/衬线体**（`serif` 会直接回退到系统黑体）！若不内置子集化中文字体包（WOFF2，常用字 + 武侠生僻字约 `1.5MB ~ 2.8MB`），安卓离线 APK 切换“书卷宋体”将完全无效；若内置，则必须纳入 `03` 的 APK 包体预算（`4~8MB` 需上调或按需分包）。
- **修改验收标准**：
  1. **补齐分级防误触规范**（写入 `04` §3.3、§3.6.B、§4.3）：
     - 战后「劈 / 不劈」浮层弹出时强制施加 **`400ms` 防连点输入保护期**，且 `[手起刀落（劈杀）]` 采用**长按 `0.8s` 蓄力环确认**（或明确二次确认弹窗，提示“该人物将永久死亡且道德下降”）；
     - 战斗 `[尝试逃跑]` 调整至网格低误触位（如左下/中下）或非碾压战点击时弹轻确认条；
     - 非空存档槽 `[覆盖保存]`、导入覆盖、重置/歪脖树删档强制展示 **新旧档关键摘要（姓名/门派/境界/时长）对比确认**（删档需长按或输入确认词）。
  2. **双编码无障碍加固**：所有依赖红/绿/紫语义色的组件（装备差值 `▲+12 / ▼-4`、条件芯片 `✓ / 🔒 / ⚠`、三层血条实心/留白/45°斜纹、内力/法力前缀字标 `血/内/法`）必须强制绑定**形状/符号/纹理第二编码**，确保 `retro` 单色液晶主题下 100% 清晰可辨。
  3. **安卓宋体落地方案裁决**：`03` 与 `04` 对齐明确——要么在 APK/PWA 中内置**子集化开源宋体 WOFF2**（如 `Noto Serif SC` 常用 4,500 字子集，明确标注约 `+1.8MB` 包体预算与 `SIL OFL 1.1` 许可证合规），要么在 M0–M1 暂移除“书卷宋体”开关、待 M3 作为可选离线字体包接入，严禁保留点击无效的假开关。

---

### `E-R1-11` [P1 仓库与 `/ws` 卫生] 当前仓库存在非标 `runs/` 临时文件逃逸 `.gitignore`、`BOARD.md` 进度失同步及根 `.gitignore` 漏配密钥/安卓产物

- **责任作者**：`repo-analyst`、`mobile-architect`、`ui-designer`（`coordinator` 统筹同步）
- **关联文件**：`D:\projects\wuxia-mud\workspace\runs\20261227_research_rmxp_hero\scratch\`、[workspace/.gitignore](file:///D:/projects/wuxia-mud/workspace/.gitignore)、[BOARD.md](file:///D:/projects/wuxia-mud/workspace/BOARD.md)、[.gitignore](file:///D:/projects/wuxia-mud/.gitignore)、`03` §7.1
- **具体依据（一手目录核查）**：
  1. **非标 `scratch/` 逃逸 Git 忽略规则**：`/ws` 标准运行目录为 `workspace/runs/<YYYY-MM>/<task_id>/scratch/`（对应 `workspace/.gitignore` 中的 `runs/*/*/scratch/` 两级通配）。但实测发现 `workspace/runs/` 下多出了手工建的一级目录 `workspace/runs/20261227_research_rmxp_hero/scratch/`（内含 `catalog_rxdata.json`、`maps_extracted.json`、`parse_maps.py`、`verify_data.py`）。因少了一层 `<YYYY-MM>`，**`workspace/.gitignore` 无法命中该目录**，后续一旦 `git init && git add .` 就会把逆向解析临时 JSON/脚本直接提交进仓库！
  2. **`BOARD.md` 状态与真实交付脱节**：`20261227_design_mobile_arch` 与 `20261227_design_ui_ux` 在 `BOARD.md` 上仍为 `open`（`rev: 1`，无 `artifacts`/`evidence`）；`20261227_research_rmxp_hero` 虽已交稿但仍持有 `in_progress` 活跃租约未 `handoff` 或转 `pending_review`。
  3. **根目录 `.gitignore` 防护不全且 `03` §7.1 配置描述不一致**：根 `.gitignore` 尚未包含安卓签名密钥与构建产物规则（`*.keystore`、`*.jks`、`local.properties`、`apps/**/android/app/build/`、`apps/**/android/.gradle/`、`*.apk`、`*.aab`、`.env*`、`coverage/`）；同时 `03` §7.1 示例写 `lease_ttl_sec: 3600`，而实际 `workspace/config.json` 为 `1800`。
- **修改验收标准**：
  1. 将 `workspace/runs/20261227_research_rmxp_hero/scratch/*` 迁移至规范路径 `workspace/runs/2026-12/20261227_research_rmxp_hero/scratch/` 并移除空非标目录，确保 `runs/*/*/scratch/` 100% 生效。
  2. 通过 `ws.py` 补齐 4 个研究任务的 `update` / `handoff`（或 `pending_review`），使 `workspace/BOARD.md` 与 `docs/research/01~04.md` 真实状态严格一致，且 `ws.py doctor` 与 `ws.py board --check` 退出码均为 `0`。
  3. 在 `03` §7.1 明确根目录 `.gitignore` 必选安全条目（特别是 **`*.jks` / `*.keystore` / `local.properties` 必须在首次 `git init` 前写入**），并统一 `lease_ttl_sec` 口径。

---

### `E-R1-12` [P1 工程协同隐患] `content/` 按实体类别横切目录引发 `/ws` 段前缀 Scope 锁冲突，且里程碑质量门禁缺具体量化阈值

- **责任作者**：`mobile-architect`
- **关联章节**：`03` §3.3（第 180–189 行）、§7.1（第 570–577 行）、§7.2~§7.3（第 584–601 行）
- **具体依据**：
  1. **`/ws` 段前缀锁冲突**：根据 `/ws` `protocol.md` §4，活跃租约下的 `--scope` 采用段前缀重叠互斥检测。在 `03` §3.3 中，`content/` 按技术实体横切为 `maps/`、`npcs/`、`quests/`、`events/`、`items/`；而在 M2+“持续填充门派、人物、剧情和事件”时，每做一个门派或支线包（如“太极门”或“平安镇支线”）都必须同时修改 `maps`、`npcs`、`skills`、`quests`、`events` 5 个目录！若 Agent A 认领 `--scope content/quests` 写主线任务，Agent B 就无法并行认领任何门派日常任务（除非频繁滥用 `--shared-scope` 绕过保护，失去写域隔离意义）。
  2. **验收标准不可直接断言**：
     - `03` §7.2 M1 写“1,000 局战斗模拟无 NaN/死循环/不合理秒杀”——在 `01` §5.2 三次方 `kf_power` 公式下，跨阶（高 30 级有效武功）本来就会合法秒杀；若不限定“同评价段位镜像/标准配装对局胜率区间与中位回合数”，自动化测试脚本无法写 `expect()` 断言！
     - M2 写“引擎代码变更率为 0（或仅允许修 Bug）”——需转化为静态架构断言（如 `packages/engine` 内零具体内容 ID 硬编码引用）。
- **修改验收标准**：
  1. 重组 `content/` 目录或细化命名约定以支持**按领域内容包（Pack / Region / Sect）正交切片**：例如采用 `content/packs/<pack_id>/{maps,npcs,quests,events}.yaml`（如 `content/packs/pingan-town/`、`content/packs/sect-taiji/`、`content/packs/sect-maoshan/`），共享底座放 `content/core/{balance,basic-skills,common-items}.yaml`。如此每个新增门派或剧情DLC对应**唯一独立子目录 `--scope content/packs/sect-xxx`**，多 Agent 并行扩充内容时**零锁冲突、零跨目录散落**，构建编译器只需扫描 `content/**/*.yaml` 合并索引并校验全局 ID 唯一性即可！
  2. 量化 M1/M2 门禁指标：
     - `balance:sim` 明确断言：`0` NaN/Infinity、单局上限 `≤ 200` 回合强制判平防死循环、同阶标准模板对局中位回合数落在 `[4, 15]` 回合；
     - 架构洁净断言：ESLint / 单测禁止 `packages/engine` 出现具体业务内容 ID 字符串字面量（除测试夹具外）。

---

## 四、P2 建议优化项详单

### `E-R1-13` [P2 建议优化] 安卓方案横向评分客观性微调与中低端国产机旧版 Android System WebView 降级兼容

- **责任作者**：`mobile-architect`、`ui-designer`
- **关联章节**：`03` §2.2~§2.3、`04` §4.3
- **具体依据**：
  1. `03` §2.2 给方案 C“安装与更新”打 `4.5/5` 略偏乐观（忽视了无应用商店分发时每次 APK 更新均需用户手动下载覆盖安装及国产 ROM 纯净模式弹窗摩擦；相比之下纯 PWA 更新确实零感知，只是输在浏览器存储易被清理）。如实写明“首次安装与大版本更新有侧载确认摩擦，但换取了 100% 离线沙盒防丢档”更具说服力。
  2. `03` §2.3 假设 `Android System WebView (Chromium 110+)`，而 `04` §4.3 强依赖 CSS `100dvh`（Chromium `108+` 才支持）。在部分未更新系统 WebView 的国产 Android 10/11 旧机（WebView 停留在 Chromium 83~103）上，`height: 100dvh` 会因不识别而直接失效塌陷！
- **修改验收标准**：
  1. `03` §2.2 补充 APK 手动覆盖更新 vs 内容静态热更边界说明。
  2. `04` §4.2/§4.3 规定根容器 CSS 必须采用渐进增强双写：`height: 100vh; height: 100dvh;`（并配合 `min-height: -webkit-fill-available` 或 JS `--app-height` 兜底），避免旧版 WebView 布局崩塌。

---

### `E-R1-14` [P2 建议优化] Base64「江湖密令」剪贴板备份未剥离历史日志，存在超微信单条文本上限（~5,000 字符）被截断坏档风险

- **责任作者**：`mobile-architect`
- **关联章节**：`03` §4.2.6（第 303 行）、§6.2（第 427 行）、§6.3（第 443 行）
- **具体依据**：
  - `03` 规划单档 JSON 约 `15KB~60KB`（含最近 50 条江湖履历中文文本），并承诺支持“压缩 Base64 存档口令（一键复制粘贴到微信/备忘录）”。
  - 实操约束：微信聊天单条纯文本消息上限约为 **5,000 字符**（超出会被拒绝发送或转文件/截断）。`40KB` 含中文日志的 JSON 即便经 `deflate` 压缩仍有 `8KB~12KB`，转 Base64 后长达 `11,000~16,000` 字符，**粘贴到微信根本发不出去**！此外旧版 WebView 可能不支持原生 `CompressionStream`。
- **修改验收标准**：
  1. 明确区分两种备份载荷：**① `.json` 文件导出**保留完整存档（含最近 50 条江湖履历）；**②「江湖密令」剪贴板口令**在序列化时自动剥离纯展示性的 `recentLogs`（仅编码核心玩家数值、背包/神兵实例、NPC 覆写、Flags/Tasks 与 RNG 种子），配合 `fflate`（轻量纯 JS MIT 压缩，兼容全版本 WebView）+ 版本头与 CRC32/SHA-256 短校验码（如 `WXM1.<payload>.<checksum>`），将口令长度硬控在 **`≤ 3,000` 字符**以内，确保微信单条消息 100% 完整收发，且粘贴被截断时能在校验阶段精准报错拦截。

---

### `E-R1-15` [P2 建议优化] 「左手单手模式」镜像边界未做方位豁免约束

- **责任作者**：`ui-designer`
- **关联章节**：`04` §3.6.B（第 456 行）、§4.3（第 590 行）
- **具体依据**：
  - `04` 提出支持 `(○ 左手镜像)` 将“罗盘偏向与悬浮按钮镜像”。若前端开发实现时简单对容器施加水平反转（如 `flex-direction: row-reverse`），极易误把方向导航中的 **「西（左） / 东（右）」** 一并水平翻转，造成灾难性的空间方位错乱。
- **修改验收标准**：
  1. 在 `04` §4.3 明确规定：**左手模式仅镜像单侧悬浮控件（如 `[↓ 最新动态]`、抽屉关闭钮、单侧对齐操作区）的水平停靠位置，严禁改变东南西北空间方位（永远保持“上北下南、左西右东”）与正文从左至右阅读流**。

---

## 五、分作者修订责任矩阵（供 Round 2 逐条核销）

| 责任作者 | 必改 P0 项 | 必改 P1 项 | 建议 P2 项 | 核心交付动作 |
|---|---|---|---|---|
| **`mobile-architect`** (`03`) | `E-R1-01`, `E-R1-02`, `E-R1-03`, `E-R1-04` | `E-R1-06`, `E-R1-07`, `E-R1-08`, `E-R1-10`(字体预算), `E-R1-11`(.gitignore/config), `E-R1-12` | `E-R1-13`, `E-R1-14` | 闭环本机/WSL 开发链路；隔离 Capacitor 与 PWA SW；收敛对话 Schema 与 `02` 冲突；全量对齐 `01` 12 项机制与离散时钟换算；补齐 `EngineQuery` 与播放游标契约；调整 M0 减重/M1 前移 APK + `content/packs/` 防锁目录 |
| **`ui-designer`** (`04`) | `E-R1-05` | `E-R1-07`(播放游标UI), `E-R1-09`, `E-R1-10`, `E-R1-11`(看板同步) | `E-R1-13`(`100dvh`兜底), `E-R1-15` | 给出 `360×780`/`390×844` 像素预算表并重构主屏释放 `≥320px` 阅读区及修复 `360px` 横向溢出；接入 `01` 真实 69 图分片 + 9 轻功锚点 + 秘境全隐匿；加固劈杀/逃跑/覆盖存档防误触与文曲星双编码无障碍 + 宋体离线方案 |
| **`web-researcher`** (`02`) | `E-R1-03`(协同对齐) | — | — | 与 `03` 统一 `XState`（仅作建模参考，不作运行时依赖）及剧情层分阶段收敛表述，消除跨文档待拍板项矛盾 |
| **`repo-analyst`** (`01` / `/ws`) | — | `E-R1-11` | — | 迁移非标 `workspace/runs/20261227_.../scratch/` 至 `runs/2026-12/.../scratch/` 并释放/交接已完成任务的 `/ws` 租约 |


---

## 六、CR Round 2 独立回归复核与签收报告

> **复核轮次**：Round 2（独立一手回归验证 + 跨文档双边契约与新引入风险审计）  
> **复核方式**：全量通读修订后的 `01`（444 行）、`02`（252 行）、`03`（737 行）、`04`（765 行）全文，执行关键词交叉扫描、像素级独立复算、双边接口字段核对，并实地核查 `D:\projects\wuxia-mud\.gitignore`、`workspace/runs/` 目录树、`ws.py doctor` 与 `ws.py board --check`（全部文档均实测确认 `UTF-8 无 BOM`、`CR=0` 纯 `LF` 换行）。  
> **总体签收结论**：**`SIGN-OFF: PASS`**（Round 1 共 15 项问题 **15/15 全部 `CLOSED`**；遗留 `P0 = 0`, `P1 = 0`；新增 `P2 = 3` 项均为 M0 工程脚手架落地期轻量实施备忘，无架构冲突或设计阻塞，可正式提请用户拍板并进入 M0 开发）。

### 6.1 Round 1 问题逐条回归核销表（`E-R1-01 ~ E-R1-15`）

| 编号 | 原级别 | 状态 | 一手核验依据与独立复算结论 |
|---|:---:|:---:|---|
| **`E-R1-01`** | **P0** | **`CLOSED`** | `03` §1.2 与 §1.4 已完整录入金本机实测状态（Windows 无 Node/JDK；WSL `v22.22.3` + JRE 21 + NAT 代理告警），确立 **Windows 原生 Node.js 22 LTS + `corepack enable pnpm`** 为首选开发拓扑（根除 `/mnt/d` 9P I/O 劣化与 `inotify` 失效），补齐 WSL `networkingMode=mirrored` 备选约束，并清晰分离局域网 HTTP 热调（声明非 HTTPS 下 SW/`storage.persist()` 静默降级或走 `adb reverse` `localhost`）与 HTTPS 预览站 / M1 APK 两条真机通道。 |
| **`E-R1-02`** | **P0** | **`CLOSED`** | `03` §3.2、§3.3 已彻底拆分为 `BUILD_TARGET=pwa pnpm build:pwa`（输出 `dist-pwa/`）与 `BUILD_TARGET=cap pnpm build:cap`（输出 `dist-cap/`，`capacitor.config.ts -> webDir: 'dist-cap'`，彻底禁用 `vite-plugin-pwa` 零 `sw.js`、固定 `base: '/'`），且规定客户端检测到 `Capacitor.isNativePlatform()` 时主动注销任何历史残留 SW，彻底根除 APK 覆盖升级缓存锁死。 |
| **`E-R1-03`** | **P0** | **`CLOSED`** | `02`（§1/#3、§4.2、§4.4、§6）、`03`（§1.1、§5.1、§5.2.6、§8）、`04`（§3.4、§4.1.3）三方口径已 100% 统一：弃用运行时 `XState`；M0–M1 统一采用增强型结构化 YAML 单一真相源（支持 `lines[]` 多段连续台词、`visibility_condition` 防剧透全隐藏 vs `enable_condition` 虚线 `🔒` 差值芯片分离、`extends` 原型继承）；预留 `DialogueScriptAdapter` 供 M2+ 按需挂载受控 `inkjs`，并消除了 `02` 与 `03` 末尾待拍板项的冲突提问。 |
| **`E-R1-04`** | **P0** | **`CLOSED`** | 全文检索确认 `03` 已彻底清除 `crit_base_rate`/`parry_damage_reduction`/`starving_hp_penalty` 及 `alignment: -50` 错误坐标；12 项原版核心机制全部对齐 `01`（三次方 `kf_power`、闪/招/影分身三重全免、兵器加力÷6、空手 25% 内伤、先乘后除修复版法术命中/伤害与 `+target.fp_plus` 内力反弹、战中免费动作开关与**严禁战中内力疗伤**、道德 `128` 坐标系、`kill_list` 骷髅态、69 图 `outdoor` + 9 处 `fly_anchor`、24 阶梯师父与跨派令牌 `spawn_condition`、6 槽兵器/招架退化、`#31` 神兵三段词缀重铸实例、10 项 `on_give_item` 隐藏换物、`virtualTimeSec` 离散时钟换算表且饥渴不扣血/离线不超龄、12 处原版 Bug 与 3 类软锁强制回归单测、未实装“十殿阎罗”移出 M0–M2）。 |
| **`E-R1-05`** | **P0** | **`CLOSED`** | **像素级独立复算通过**：<br>1) **纵向复算**：`04` §3.2.1 固定壳层压缩为双行顶栏 `60px` + 单行横滑实体轨 `54px` + 默认单行出口胶囊 `54px` + 底栏 `52px` = **`220px`**（原独立常驻房间盒改为叙事流首段卡随阅读自然上滚）。在 `360×780` 浏览器态（可用 `692px`）释放 **`472px`（68.2% · 17.3 行）**，全屏 APK 态（可用 `728px`）释放 **`508px`（69.8% · 18.7 行）**，`390×844` 全屏态（可用 `788px`）释放 **`568px`（72.1% · 20.9 行）**；即便玩家手动钉住 3×3 罗盘（`3×44 + 2×8 + 12 = 160px`，较 `54px` 单行胶囊净增 **`+106px`**，与 §5 决策 2 完全一致），`360×780` APK 阅读区仍余 **`402px`（55.2% · 14.8 行）**，无任何虚标。<br>2) **横向 `360px`（净宽 `328px`）复算**：顶栏首行 `156 + 64 + 96 = 316px ≤ 328px`（右侧 `[图][⚙]` 占 `96px` 双 `44×44px` 热区，与左侧状态点击区水平无重叠）；次行左栏 `160px` + 间距 `8px` + 右栏 `DualResourceBar` 上下双轨微条 `160px` = `328px`（习法术后不增列、零折行）；战斗页 `CombatHeaderBoard` 单栏 `156px` 改为“进度条在上、等宽数字在下”叠排，彻底消除窄屏横向溢出。 |
| **`E-R1-06`** | **P1** | **`CLOSED`** | `03` §2.3、§6.2、§7.1 已明确 M1 首次发包前建立唯一持久化 Release Keystore（GitHub Secrets + 本地冷备）与单调递增 `versionCode = 100 + github.run_number`（保障 100% 原地覆盖升级不丢 `Directory.Data`），显式配置 `AndroidManifest.xml` `allowBackup="false"`，补充国产 ROM 侧载与纯血鸿蒙 PWA 兜底说明，并将存档时机改为**关键 `step` 后即时低 IPC 原子写 + `.bak` 自动回退 + 升级前快照备份**。 |
| **`E-R1-07`** | **P1** | **`CLOSED`** | `03` §4.1/§6.1 与 `04` §3.3/§3.5.B/§4.1.3 已完成双边对齐：补齐 `EngineQuery` 只读选择器、`committedState`（即时落盘）与 `presentedFrame`（基于 `COMBAT_ACTION.frameSnapshot` 逐招推进血条与延后胜负浮层，根绝 0ms 秒跳剧透）双轨协议、`stepBatch` 批量中断契约及 `resolveOfflineSession` 时钟回拨单调钳制。 |
| **`E-R1-08`** | **P1** | **`CLOSED`** | `03` §5.3 与 §7.2 已完成里程碑重排：M0 仅保留 L1 + L2a + 核心单测以最快跑通可玩竖切片；**Capacitor 7 安卓原生工程、CI 签名 Release APK 流水线与真机飞行模式/覆盖升级验收全部前移至 M1**（早于 M2 大规模填内容）；L3/L4 图与段长 Lint 延至 M2 准入启用。 |
| **`E-R1-09`** | **P1** | **`CLOSED`** | `04` §3.6.A 已按 `01` §6.1 真实坐标重绘 `M01` 大域方位（含东海/南海与 `★` 9 处轻功落点），将平安镇 19 张可玩图聚合为 5 片区（同屏节点 `≤ 8`），以 **`[🦅 轻功飞渡 (-200内力)]`**（校验室外 + 有效轻功 `≥30`）+ `[🧭 步进前往]` 替代免费传送，并对八大坛、铸剑谷（补齐步行出口）、桃花源、时空的尽头、山间盆地实施未解锁前零连线、零 `[?]` 占位的彻底迷雾隐匿。 |
| **`E-R1-10`** | **P1** | **`CLOSED`** | `04` §2.2、§2.3、§3.3、§3.6.B、§4.2、§4.3 已补齐四大高危防误触（战后劈杀 `400ms` 全局锁 + **长按 `0.8s` 环形蓄力确认**、逃跑移至左下角避开右手大鱼际、覆盖存档新旧双栏摘要对比、大额银两 `≥1000两` 二次确认）；文曲星主题升级 4 阶液晶灰阶 + 反白警示块并全局强制符号/45°斜纹/点划纹双编码（符合 WCAG 1.4.1，且三主题 `--ink-muted` 均达 `≥4.5:1 AA`）；安卓离线宋体策略在 `03` 与 `04` 统一为 M0–M1 系统黑体（`0 KB`，无假开关）、M2/M3 可选内置 `SIL OFL 1.1` 子集化 `Noto Serif SC` WOFF2（`+1.6~2.5 MB`）。 |
| **`E-R1-11`** | **P1** | **`CLOSED`** | 实地检查确认：非标目录 `workspace/runs/20261227_research_rmxp_hero/` 已彻底清除，临时脚本均位于受 `workspace/.gitignore` 保护的 `workspace/runs/2026-12/20261227_research_rmxp_hero/scratch/`；`ws.py doctor` 输出 `0 errors, 0 warnings`（`exit=0`），`ws.py board --check` 输出 `BOARD.md is in sync.`（`exit=0`），4 个任务均已同步至 `pending_review` 且无悬空租约；根 `.gitignore` 已补齐 `*.jks`、`*.keystore`、`keystore.properties`、`local.properties`、`*.apk`、`*.aab` 等安全防护；`03` §7.1 `lease_ttl_sec: 1800` 已与 `workspace/config.json` 对齐。 |
| **`E-R1-12`** | **P1** | **`CLOSED`** | `03` §3.3 已重构为 `content/core/` + `content/packs/<pack_id>/` 按地域/门派正交分包，完美规避多任务并行扩充内容时的 `/ws` 段前缀 Scope 锁冲突；§7.3 已为 4 道质量门禁设定精确可断言阈值（`0` DOM/业务 ID 字面量、单局 `≤200` 回合、同阶镜像胜率 `[0.42, 0.58]` 且中位回合 `[4, 15]`、`+30` 跨阶胜率 `≥0.90`、10 门派通关可达 `100%`）。 |
| **`E-R1-13`** | **P2** | **`CLOSED`** | `03` §2.2 已客观下调方案 C 安装更新评分为 `4.0/5` 并说明手动侧载摩擦；`04` §4.2 `.app-shell` 已落地 `height: 100vh; height: 100dvh; height: var(--app-vh, 100dvh);` 渐进降级以兼容 Android 10/11 旧版 WebView。 |
| **`E-R1-14`** | **P2** | **`CLOSED`** | `03` §4.2.5/§6.2 与 `04` §3.6.B 已一致拆分为完整 `.json` 文件导出与剥离 `recentLogs` + `fflate`（纯 JS MIT）压缩的 `WXM1.<b64>.<crc32>`「江湖密令」，并纳入单测硬断言 `≤ 3,000` 字符，彻底规避微信单条文本截断。 |
| **`E-R1-15`** | **P2** | **`CLOSED`** | `04` §3.6.B 与 §4.3 #3 已立下硬规：左手模式仅镜像单侧悬浮停靠控件，严禁对罗盘/出口/舆图施加 `row-reverse`，恒保“上北下南、左西右东”。 |

---

### 6.2 跨文档契约一致性与待拍板决策收敛核验

1. **`03` 引擎 <-> `04` UI 双边契约核对**：
   - `EngineQuery`、`committedState`/`presentedFrame`（`frameSnapshot`）、`stepBatch`、`lines[]` + `visibility_condition`/`enable_condition`、`inline_inspectables`、`keyCollectibles`（`key_item: true` 独立信物栏）+ `overflowStash`（满包暂存箱）、`WXM1` `≤3,000` 字压缩密令、`Noto Serif SC` 子集包预算及 `100vh/100dvh` 降级在 `03` 与 `04` 之间**全部一一对应，无语义偏差**。
2. **`02` / `03` / `04` 待用户拍板决策点核对**：
   - 已彻底消除 Round 1 中“YAML vs `inkjs`”的矛盾提问；当前三份文档的待拍板项正交互补、职责边界清晰：
     - `02` §6（1 项）：世界观与内容致敬尺度（洁净室原创致敬 vs 私人离线怀旧）；
     - `03` §8（3 项）：安卓双目标分发与本地 Node 环境、前端框架（React 19 vs Vue 3）与 M2+ 可选叙事插件、现代流畅/平衡默认开关与纯单机离线定位；
     - `04` §5（3 项）：默认视觉主题（宣纸+夜墨+文曲星皮肤）、主屏默认出口导航形态（`54px` 单行胶囊 vs `160px` 常驻罗盘）、叙事淡入节奏与 NPC 双战斗入口（安全切磋 + 生死决斗）。

---

### 6.3 Round 2 新增轻量实施备忘（`E-R2-01 ~ E-R2-03`，均为 P2，零阻塞）

以下 3 项为本轮交叉细查发现的 M0 代码落地期细节护栏，**无需返工调研文档，直接在 M0 初始化任务（`m0_repo_bootstrap` / `m0_schema_l1_l2a` / `m0_engine_core`）中顺手落实即可**：

1. **`E-R2-01` [P2 实施备忘 | 归属 M0 `m0_repo_bootstrap`] 根目录 `.gitignore` 补齐分流构建目录通配**：
   - **依据**：`03` §3.2 与 §7.1 新增了双目标构建输出目录 `dist-pwa/` 与 `dist-cap/`（且 Capacitor `cap sync android` 会将前端产物同步至 `apps/mobile-web/android/app/src/main/assets/public/`），而当前物理根目录 `D:\projects\wuxia-mud\.gitignore` 仅写了 `dist/` 与 `build/`（Git 规则中 `dist/` 不会匹配 `dist-pwa/` 或 `dist-cap/`）。
   - **M0 落地动作**：在执行 `git init` 前，向根 `.gitignore` 追加 `dist-pwa/`、`dist-cap/`、`apps/**/dist*/` 与 `apps/**/android/app/src/main/assets/public/`。
2. **`E-R2-02` [P2 实施备忘 | 归属 M0 `m0_slice_pack`] 用户拍板后锁定单一标准地名/术语词汇表**：
   - **依据**：`03` 与 `04` 已 100% 清除所有 🔴 红灯区第三方版权专名，但示例地名仍沿用黄灯区公版风味词 `平安镇`（而 `02` §5.3 建议原创致敬可改名 `安平镇` 或 `青溪镇`）。
   - **M0 落地动作**：待用户对 `02` §6 致敬尺度拍板后，在 `content/core/` 建立单一地名与门派标准命名表，统一 Pack 目录名与 UI 文案。
3. **`E-R2-03` [P2 实施备忘 | 归属 M0 `m0_schema_l1_l2a` & `m0_engine_core`] `inline_inspectables` 状态防刷与 TS 接口小项同步**：
   - **依据**：① `03` §5.2.1 新增的 `inline_inspectables` 示例仅含 `keyword / action_id / effects`，实际交互（如 `04` §3.2.2 撬开【旧木箱】）需支持一次性领奖或前置条件；② `03` §5.3 L5 引用了 `EngineQuery.selectSectAffinityHints` 且 `04` §3.5.B 批量请教依赖 `BatchPlan.kind` 包含 `'learn'`，这两项尚未写进 `03` §4.1 的 TypeScript 代码块示意中。
   - **M0 落地动作**：在 `packages/content-schema` 中为 `inline_inspectables` 增加可选 `once?: boolean`、`visibility_condition`、`enable_condition` 并在 Lint 中校验 `keyword` 必存在于 `node.desc`；在 `packages/engine` 的 `EngineQuery` 与 `BatchPlan.kind` 正式类型定义中纳入 `selectSectAffinityHints` 与 `'learn'`。


---

## 纯文字冒险转向专项 CR（Phase 2 · Round 1）

> **审查轮次**：Phase 2 · Round 1（零图形纯文字冒险转向专项对抗审计）  
> **审查对象**：
> - 新增专题报告：[05-pure-text-adventure-benchmark.md](file:///D:/projects/wuxia-mud/docs/research/05-pure-text-adventure-benchmark.md)（作者：`web-researcher`，256 行）
> - 纯文字架构重构版：[03-architecture-and-mobile.md](file:///D:/projects/wuxia-mud/docs/research/03-architecture-and-mobile.md)（作者：`mobile-architect`，814 行）
> - 零图形重写版：[04-ui-ux-design.md](file:///D:/projects/wuxia-mud/docs/research/04-ui-ux-design.md)（作者：`ui-designer`，553 行）  
> **审查结论**：**`SIGN-OFF: FAIL`**（共发现 **`P0 = 2`, `P1 = 2`, `P2 = 2`**，合计 **6 项**。零图形视觉清洗本身完成度极高、已确认 0 Emoji / 0 SVG / 0 图标偷渡且既有 28 项 CR 防线无回退；但在**行内可点词 CSS 热区碰撞几何学、`360px`/`21px` 特大字号真实折行与安卓等宽字体中西文对齐、以及 `03` ↔ `04` `TextBlock` 纯文本语义流契约字段**上存在硬性工程缺口，须定向修订后进入 Phase 2 · Round 2 复核）。

---

### 一、零图形纯净度与既有防线保持核验（通过项）

1. **“抓偷渡图形”自动化扫描结果（通过）**：
   - 对 `03`（814 行）与 `04`（553 行）执行全文件正则扫描（Unicode Surrogate Pair Emoji `U+10000..U+10FFFF`、杂项符号 `U+2600..U+27BF` 及图形关键词 `SVG/Canvas/map_coord/立绘/剪影/罗盘/进度条/蓄力/图标/徽章/篆印`）：**确认全篇零 Emoji 残留、零 SVG/Canvas/图标库依赖、零 `map_coord (x, y)` 图形坐标、零 CSS 图形进度条与图形蓄力环**（仅在 `03` §5.2.1 `ascii_map` 示例中含 `★/◆` 纯文本字符，其等宽渲染隐患已归入 `PT-E1-02`）。
2. **Phase 1 已签收防线继承核查（通过）**：
   - 洁净室红线、双目标分流 `build:pwa`/`build:cap`、CI 持久化 Release Keystore、`allowBackup="false"`、三次方攻防与法术反弹修复、12 处原版 Bug 免疫、50 档评价（`0..49`）、`D-R2-01` 前后台食水分治与里程碑时钟、`D-R2-02` L5 六条防软锁、`D-R2-03` 双战斗词条默认口径、`WXM1` `≤3,000` 字压缩密令、`100vh/100dvh` 降级与左手地理方位豁免均完整保留，零回退；`05` 引用的全部开源项目（`adarkroom` MPL-2.0、`choicescript` CSL v1.0、`Candy Box 2` GPL-3.0、`SugarCube` BSD-2-Clause、`yayapoi/mud` GPL-3.0 等）许可证与禁抄声明准确完备；所有 `.md` 文件均为纯 `UTF-8 无 BOM + LF`（`CR=0`）。

---

### 二、Phase 2 问题详单（`PT-E1-01 ~ PT-E1-06`）

#### `PT-E1-01` [P0 阻塞] 行内 `【意象词】` `.span-inspect-link::after` 实际热区不足 `44px`（仅 `~36px`），且强扩至 `44px` 在 `30.6px` 行距下必发生上下行 `13.4px` 热区重叠吞点击

- **责任作者**：`ui-designer`（协同 `mobile-architect` L4 间距规则）
- **关联章节**：`04` §1.3（第 103–112 行 CSS）、§2.2（第 161 行 `inspect_link`）、§3.2（第 213–215 行）
- **具体依据（CSS 行内盒模型几何实算）**：
  1. **当前 CSS 实算未达 `44px` 底线**：`04` §1.3 定义 `.span-inspect-link` 为默认 `display: inline` 行内元素，正文字号 `17px`、行高 `1.80`（行距步长 `30.6px`）。注意 CSS 规范中 `inline` 元素的盒高度由字体字面高度（ascender + descender ≈ `20px`）决定而非 `line-height`！施加 `::after { inset: -8px -6px; }` 后，真实纵向触控高度仅为 **`20 + 8 + 8 = 36px < 44px`**，未达到 `04` §2.2 自称的 `≥ 44×44px` 与 Gate 4 门禁。
  2. **强扩至 `44px` 触发上下行必撞死局**：若将 `inset` 改为 `-12px -8px` 使热区真达 `44px`（中心上下各 `±22px`），由于相邻两行基线中心垂直间距仅为 `17px × 1.80 = 30.6px < 44px`，当上下相邻两行恰好各有一个 `【意象词】` 时（如 `04` §3.2 `【旧酒旗】` 与折行后的 `【斑驳木箱】`，或 `05` `【老槐树】` 与下一行 `【麻绳】`），第 1 行下沿（`+22px`）与第 2 行上沿（`30.6 - 22 = +8.6px`）在垂直方向上必然产生 **`22 - 8.6 = 13.4px`（近半行字高！）的热区重叠带**！按 DOM 后渲染覆盖前渲染规则，第 2 行的透明 `::after` 会直接吞掉第 1 行词条下半部分的点击；同理，同行仅隔 1 个汉字（`17px`）的两个词条左右外扩 `6px + 6px` 后间距仅剩 `5px < 8px`。
- **修改验收标准**：
  1. **废除会跨行互相遮挡的负 `inset` 伪元素重叠方案**，在 `04` §1.3 与 §2.2 改用**「容器级最近中心点委托命中（Nearest-Centroid Touch Delegation）」**：
     - `.span-inspect-link` 本身保持不跨行的干净内联盒（仅设视觉 `border-bottom: 1px dotted` 与 `padding: 2px 1px`）；
     - 在 `PureTextScrollStage` 容器层监听点击/触控事件：当触摸点未直接落在元素盒内时，在 **`22px` 容差半径（等效 `44×44px` 靶区）** 内检索所有 `[data-command]` 词条的 `getClientRects()`，**按触摸点到各词条矩形的欧氏最短距离（Voronoi 中分线）唯一命中最近词条**——单行独立词条天然享完整 `44×44px` 舒适热区，上下相邻行词条严格以两行中线（`15.3px`）平分边界，**0 重叠、0 吞点击、0 撑裂行高**！
  2. **双保险兜底**：① 在 `03` §5.3 L4 Lint 规定同一自然段内相邻两个 `【意象词】` 间隔不少于 `4` 个汉字；② 可选在 `此处可见：` 行末尾同步聚合场景可调查物（或保持正文点击等价触发），兼顾无障碍屏幕阅读器焦点顺序。

---

#### `PT-E1-02` [P0 阻塞] `360px` 窄屏与 `21px` 特大字号下存在 4 处真实横向爆框折行（含战后水平错位防误触折成上下叠排失效）及安卓等宽字体 `ascii_box` 竖线错位

- **责任作者**：`ui-designer`、`mobile-architect`
- **关联章节**：`04` §1.3（第 66、78、93–95 行）、§3.1（第 185–192 行）、§3.3（第 274–296 行）、§3.5.D（第 377–416 行）；`03` §4.1（第 305–306 行）、§5.2.1（第 438–450 行）、§5.3 L4（第 540 行）
- **具体依据（逐处像素硬复算）**：
  1. **爆框点 1 — `.app-shell` 字号全局继承撑爆固定高壳层**：`04` §1.3 将 `font-size: var(--font-size-body, 17px)` 直接挂在 `.app-shell` 根节点。当玩家切换至 **`特大 21px`**（行高 `37.8px`）时，固定限高 `56px` 的两行顶栏（两行需 `75.6px`！）与固定 `48px` 的底部纯文快捷行/页签行会瞬间纵向裁切或横向挤爆折行！
  2. **爆框点 2 — 顶栏三资源文本在 `03` 与中后期五位数数值下超出 `328px`**：
     - `03` §4.1 `selectStatusTextLine` 示例输出 `"气血 320/360(满400) · 内力 180/200(+20) · 震古铄今 · 申时 · 法力 120/200"`（20 汉字 + 29 半角字符），即使按 `14px` 算也宽达 **`~526px >> 328px`**，必折成 2~3 行；
     - `04` §3.1 虽写了缩写 `血360/420(伤) · 内240(+20) · 法120`（早期三位数约 `296px`），但按 `01` §2.2 实测上限（内力/法力上限 **`65,535`**，气血上万），中后期茅山角色 `血12500/14200(伤) · 内32000(+180) · 法28000` 仅半角数字就增至 23 位，在 `15px` 下宽达 **`~385px > 328px`**，同样折行撑破 `56px` 顶栏！
  3. **爆框点 3 — 战斗页底栏与 `48px` 单行预算自相矛盾且第 3 行横向超宽**：
     - `04` §3.1 预算表规定底部 `ContextQuickTextRow` 固定单行 `48px`，但 §3.3 战斗态却画了 **3 行指令（实占 `~136px`）**；
     - 且战斗第 3 行 `应变：[抽身逃跑] · [服药换装·免] · [调招·免]` 按 §2.2 每个按钮 `padding: 8px 10px`（3 钮水平内边距共 `60px`）+ 17 个全角字（`15px × 17 = 255px`）+ 6 个半角括号与间距（`~60px`）= **`~375px > 328px`**，在 `360px` 手机上必发生意外折行！
  4. **爆框点 4（高危防误触失效！）— 战后「水平错位变形确认」在 `360px` 屏必折成上下两行**：
     - `04` §3.3 第 295 行：`请再定夺： [收剑饶命（取消）]          [确定斩杀，后果自负]`，单行含 22 个汉字（`17px × 22 = 374px`）+ 括号与内边距（`~66px`）= **`~440px >> 328px`**（`21px` 字号下更高达 **`~530px`**）！在 `360px` 屏上必然折成上下叠排，`[确定斩杀，后果自负]` 掉到下一行后极可能正好落回第一步 `[手起刀落]` 的手指连点热区，令“水平错位防误杀”机制失效！
  5. **爆框与错位点 5 — `ascii_map` 列宽上限两端冲突（`34` vs `28`）且忽视安卓中西文等宽非 `2:1` 现实**：
     - `03` §5.3 L4 允许 `≤ 34` 半角列（17 全角字），在 `19px`/`21px` 下 `17 × 21px = 357px > 328px` 必爆框；
     - 更关键的是，安卓系统无预装 `JetBrains Mono`，回退至 `Droid Sans Mono / Roboto Mono`（西文半角宽约 `0.6em`）混排 `Noto Sans CJK`（汉字全角宽 `1.0em`）时，**1 个汉字 = `1.67` 个半角西文而非 `2.0` 个**！且 `03` §5.2.1 使用的 `★ (U+2605)`、`◆ (U+25C6)`、`─ (U+2500)`、`│ (U+2502)` 属于 Unicode 东亚模糊宽度字符（`East_Asian_Width = A`），在安卓西文等宽字体下按半角渲染，与 `04` §3.5.D 混用 ASCII `- | / \` 和全角汉字时，跨行竖线 `|` 在真机上必发生左右错位歪斜！
- **修改验收标准**：
  1. **字号作用域解耦**：`--font-size-body`（`15/17/19/21px`）**仅作用于 `PureTextScrollStage` 与 `PureTextOverlaySheet` 阅读卷轴区**；固定壳层（顶栏、底部快捷行、底部页签行）独立锁定 `--font-size-chrome: 14px`（大字号档最高 `15px`），确保 `21px` 档位下固定壳层永不爆框。
  2. **顶栏与战斗底栏 `328px` 极限宽度兜底**：
     - 顶栏第 1 行地点名设 `max-width` + `text-overflow: ellipsis`；第 2 行五位数三资源态规定紧凑格式（如超万采用 `1.2万` 或省略满值仅留 `血12500(伤) · 内32000(+180) · 法28000` ≤ `310px`），并与 `03` 同步；
     - `04` §3.1 诚实补列“战斗态底部三行指令面板高 `~132px`（此时战斗阅读卷轴在 `360×780` APK 净高 `540px - 84px = 492px` / `67.6%`，依然极宽裕）”，并将战斗第 3 行词条精简至 4 字以内（如 `应变：[逃跑] · [服药换装·免] · [调招·免]`，水平总宽 `≤ 312px`）。
  3. **战后二次确认行强制单行 `flex` 左右分置**：将提示语 `请再定夺：` 移至上方警示段末尾，按钮行仅放两个短词条并使用 `display: flex; justify-content: space-between`（左：`[收剑饶命（取消）]`，右：`[决意斩杀]`，总字宽 `≤ 260px`），且规定第一步 `[手起刀落]` 靠左/居中排布、第二步 `[决意斩杀]` 强制贴右边缘并**再次施加 `400ms` 变形静默锁**，确保 `21px` 字号下亦 100% 单行水平错位。
  4. **`ascii_box` 统一列宽与全角栅格对齐方案**：
     - `03` §5.3 L4 与 `04` 统一将 `ascii_map` 上限收紧为 **`≤ 28` 半角列（14 全角格）**，且 `ascii_box` 字号独立封顶 `min(var(--font-size-body), 15px)`（`14 × 15px = 210px << 328px`）；
     - 解决安卓中西文非 `2:1` 错位：明确 `ascii_box` 采用**纯全角字符栅格**（全角空格 `　` U+3000 + 统一 CJK 字体渲染的制表符 `─ │ ┌ ┐ └ ┘` 与全角括号 `［］【】`，禁用宽度模糊的 `★/◆` 嵌入对齐行，改用 `【镇西】` 表当前位置、`［镇东］` 表普通节点）或由前端按等宽字符网格（CSS Grid `1ch/1em` 单元格）渲染，彻底根绝真机竖线歪斜！

---

#### `PT-E1-03` [P1 跨文档契约缺口] `03` ↔ `04` 纯文本语义流（`TextBlock / TextSpan / EngineQuery`）存在 5 处字段与时序断层

- **责任作者**：`mobile-architect`、`ui-designer`
- **关联章节**：`03` §4.1（第 236–331 行）、§6.1（第 690–695 行） vs `04` §2.1~§2.2（第 144–171 行）、§3.2~§3.3（第 218–299 行）
- **具体依据**：
  1. **连续修炼“原地跳字 + `[收功停下]`”时序与覆写字段缺失**：`04` §2.1/§3.2 要求修炼时“同 `block.id` 原地跳字覆写”且玩家可随时点 `[收功停下]` 中断。但 `03` §4.1 `stepBatch` 是 `<1ms` 一次性跑完的同步纯函数（跑完即终态，用户根本没机会点 `[收功停下]`），且 `TextBlock` 未声明 `updateMode?: 'append' | 'replace'`（或固定 `replaceKey?: string`）。须明确：**可手动叫停的动态连续修炼**由前端定时器每 `250~350ms` 调单步里程碑 `step(state, CULTIVATE_STEP)` 并通过相同 `replaceKey` 原地覆写同一 `TextBlock`（点 `[收功停下]` 即停定时器）；而 `[一键快进至突破]` 或步进寻路才直接调同步 `stepBatch`！
  2. **高危选项缺逐项 `confirmSpec` 元数据**：`03` 仅在整块 `TextBlock` 上挂了布尔值 `requiresConfirm?: boolean`。但在战后 `prompt_choices` 中，`[收剑饶命]` 单击即生效（无需二次确认），唯独 `[手起刀落]` 需要原地变形为特定警示文案（`斩杀此人将损阴德...`）与确认词条！块级 `boolean` 无法驱动 `04` 的 `TwoStepConfirmPrompt`。应在 `TextSpan`（或 choice 项）上补充 `confirmSpec?: { warningText: string; confirmLabel: string; cancelLabel: string }`。
  3. **四拍评书战报缺分拍子结构与扣血触发拍标记**：`04` §2.1/§3.3 要求 `combat_turn` 按“起势→拆招→定伤→态势”四拍间隔 `~380ms/拍` 逐拍落字，且“顶栏气血随第 3、4 拍落字同步刷新”。但 `03` 的 `combat_turn` 仅有扁平 `spans: TextSpan[]` 和块级 `frameSnapshot`——若不在 `TextBlock` 中提供分拍数组 `beats?: Array<{ spans: TextSpan[]; applySnapshot?: boolean }>`，前端在播第 1 拍“起势”时要么不知道在哪里断拍，要么在第 1 拍就应用 `frameSnapshot` 提前剧透了该招是否命中！
  4. **`selectStatusTextLine` 单长串与 `04` 双行置顶题头结构失配**：`03` §4.1 `selectStatusTextLine` 返回拼接好的单行长串（含时辰与境界），而 `04` §3.2 顶栏第 1 行放 `地点 [时辰] + [舆图][卷宗]`、第 2 行仅放 `气血 + 内力(+法力)`（战斗态则切换为敌我对峙头）。应升级为结构化纯文摘要 `selectStatusHeader(state, reg): { locationText, timeText, hpText, fpText, mpText?, realmText, alerts: string[], combatHeader?: ... }`（保留 `formatStatusLine` 供 CLI 单行打印）。
  5. **`[←退回来路]` 缺少引擎状态锚点**：`04` §3.2 与 `05` §4.1 核心防迷路机制包含一键 `[←退回十字街口]`，但 `03` 未在 `GameState` 声明 `previousNodeId: string | null` 及其失效边界（**施展轻功飞渡、剧情强制传送、战败还阳回老家、单向跌落出口后必须将 `previousNodeId` 置 `null`**，防止玩家一键“退回”跨越半个江湖或逃出死地！）。
- **修改验收标准**：
  1. `03` §4.1 在 `TextBlock` / `TextSpan` / `EngineQuery` / `GameState` 中补齐上述 5 项精确字段（`replaceKey` + 动态定时单步 vs 瞬时 `stepBatch` 边界、`TextSpan.confirmSpec`、`combat_turn.beats[]` + `applySnapshot`、`selectStatusHeader` 结构化纯文字对象、`previousNodeId` 及传送清零不变量），`04` §2.1/§5.1 同步对齐字段名。

---

#### `PT-E1-04` [P1 触控与阅读人因] 上滑回看（`.is-reviewing`）期流式淘汰头部 DOM 导致视口剧烈跳行，且 `Cycling Text Link` 多档循环缺防过冲/落盘防抖规范

- **责任作者**：`ui-designer`（协同 `mobile-architect` 统一窗口化常量）
- **关联章节**：`04` §1.3（第 73–76 行）、§2.3（第 173–179 行）；`03` §6.1（第 686 行）
- **具体依据**：
  1. **回看期头部裁剪引发视口跳动（Scroll Jump）**：`03` 写保留最新 `150` 块、`04` 写保留最近 `80` 块（常量未对齐）。更重要的是：当玩家在战斗或连续事件中向上滑动回看前几合战报（触发 `.is-reviewing`）时，底部新战报拍仍在追加；若此时环形缓冲区按上限从列表头部移除第 1 个 DOM 节点，浏览器滚动容器上方内容高度瞬间塌缩，玩家正在阅读的那一行字会突然向上窜跳！
  2. **`Cycling Text Link` 单向循环过冲与高频写盘**：`[加力：不加力 → 三成 → 六成 → 全力]` 等 4~5 档循环词条在单手快速点按时一旦多点一下就必须再连点 3~4 下绕一圈；且若每次轻触切换加力都立即触发 `PlatformAdapter.writeSlotAtomic` 文件写入，连点 4 次会发起 4 轮无意义的文件系统 `write + rename`。
- **修改验收标准**：
  1. `03` 与 `04` 统一主卷轴 DOM 驻留上限（如默认 `120` 块），并在 `04` §1.3/§5.1 明确**回看期防跳行规则**：`.scroll-stage` 启用 `overflow-anchor: auto`，且**当处于 `.is-reviewing`（离底距离 `> 48px`）期间暂停头部旧块裁剪（允许临时缓冲至 `200` 块），待玩家滑回底部或点 `[↓ 回到当下]` 时再一次性裁剪超限旧块**。
  2. `04` §2.3 补充 `Cycling Text Link` 人因护栏：档位数严格限制在 `≤ 4` 档（超过 4 档改用原地展开单行词条组选择），支持**长按 `400ms` 一键重置回默认首档（如 `[加力]` 长按秒归 `+0`）**，且循环偏好/加力切换采用 **`300ms` 防抖合并落盘**。

---

#### `PT-E1-05` [P2 建议优化] M0 `/ws` 任务混绑 `cli-runner` 与 `mobile-web` 阻碍并行，且 APK `~3.0–4.5 MB` 包体估算需绑定 Gradle R8 压缩配置

- **责任作者**：`mobile-architect`
- **关联章节**：`03` §2.3（第 93 行）、§7.2 `m0_cli_and_pwa_shell`（第 756 行）
- **具体依据**：
  1. `apps/cli-runner` 本身非常轻量（约百行 Node `readline` 脚本），纳入 M0 极具价值；但 `03` §7.2 将 `apps/cli-runner` 与 `apps/mobile-web` 捆进同一个 `/ws` 任务 `m0_cli_and_pwa_shell`，导致两个原本天然解耦的目录无法由不同 Agent 并行认领。
  2. Capacitor 7 默认生成的 `android/app/build.gradle` 若未开启 R8 代码与资源收缩（默认 `minifyEnabled false`），仅 AndroidX + Kotlin stdlib + Capacitor 核心空壳 Release APK 即达 `5.5~7.5 MB`，达不到 §2.3 宣称的 `~3.0–4.5 MB`。
- **修改验收标准**：
  1. `03` §7.2 将 M0 任务拆为独立 Scope 的 `m0_cli_runner`（`--scope apps/cli-runner`）与 `m0_pwa_shell`（`--scope apps/mobile-web`）。
  2. `03` §2.3 或 §7.1 注明 Capacitor Android Release 构建默认开启 `minifyEnabled true` 与 `shrinkResources true` 以兑现 `~3.0–4.5 MB` 极小包体。

---

#### `PT-E1-06` [P2 建议优化] 清理 `03` 两处残留“抽屉”旧术语并合并 `03`/`04` 重复的 NPC 战斗入口拍板项

- **责任作者**：`mobile-architect`、`ui-designer`
- **关联章节**：`03` §3.3（第 208 行）、§6.2（第 717 行）、§8 决策点 3（第 792 行）；`04` §4.2 决策 3（第 515 行）
- **具体依据**：
  1. `04` 已统一采用零图形“原地纯文字覆盖卷轴（`PureTextOverlaySheet`）”，而 `03` 第 208、717 行仍残留“纯文抽屉 / 优先关闭抽屉”旧称谓。
  2. `03` §8 决策点 3 与 `04` §4.2 决策 3 均在询问用户“默认双词条（切磋+决斗）vs 单一战斗入口”（虽然两边推荐默认值已一致为 `'dual'`），汇总呈现时应说明该项为跨架构与 UI 共享的同一决策开关，避免向用户重复发问。
- **修改验收标准**：
  1. `03` 将“抽屉”统一表述为“原地纯文字覆盖页（Overlay）”；`03` §8 与 `04` §4.2 交叉互注该战斗入口开关为同一共享配置项。

---

### 三、Phase 2 分作者修订责任汇总

| 责任作者 | 必改 P0 项 | 必改 P1 项 | 建议 P2 项 | 核心修订动作 |
|---|---|---|---|---|
| **`ui-designer`** (`04`) | `PT-E1-01`, `PT-E1-02` | `PT-E1-03`(UI侧), `PT-E1-04` | `PT-E1-06` | 行内【意象词】改用 `22px` 半径最近中心点委托命中消除跨行 `13.4px` 重叠；解耦 `--font-size-chrome` 与 `--font-size-body` 防 `21px` 爆框；修复顶栏五位数三资源、战斗第 3 行与战后变形确认行在 `328px` 下的折行；`ascii_box` 锁全角字符栅格防安卓竖线歪斜；补回看期冻结头部淘汰与循环词条长按归零/防抖 |
| **`mobile-architect`** (`03`) | `PT-E1-01`(L4间距), `PT-E1-02`(L4 `≤28`列 & 顶栏对象) | `PT-E1-03` | `PT-E1-05`, `PT-E1-06` | L4 收紧 `ascii_map ≤ 28` 半角列 + 全角对齐约束 + 意象词最小间距；补齐 `TextBlock.replaceKey`（明确动态定时单步 vs 瞬时 `stepBatch`）、`TextSpan.confirmSpec`、`combat_turn.beats[]`、`selectStatusHeader` 结构化输出与 `GameState.previousNodeId` 传送清零规则；拆分 `m0_cli_runner` Scope 并注明 Gradle R8 压缩 |


---

## 纯文字冒险转向专项 CR（Phase 2 · Round 2 终审签收报告）

> **复核轮次**：Phase 2 · Round 2（零图形纯文字冒险专项终审回归验证与跨文档契约签收）  
> **复核方式**：全量一手核读修订后的 `03`（897 行）、`04`（596 行）、`05`（268 行），运行自动化正则与 Unicode 码点扫描（Emoji/图形关键词/东亚模糊宽度字符/全角栅格列数逐行实算），独立复算 `360×780` 与 `21px` 特大字号像素预算，并校验全库 `.md` 编码卫生（确认全部文件 `BOM=False`、`CR=0` 纯 `LF`）。  
> **终审签收结论**：**`SIGN-OFF: PASS`**（Phase 2 Round 1 共 6 项问题 **`6/6` 全部 `CLOSED`**；遗留 **`P0 = 0`, `P1 = 0`, `P2 = 0`**，无新引入风险或跨文档冲突，准予终审放行）。

### 一、`PT-E1-01 ~ PT-E1-06` 逐条回归核销表

| 编号 | 原级别 | 状态 | 一手核验依据与独立复算结果 |
|---|:---:|:---:|---|
| **`PT-E1-01`** | **P0** | **`CLOSED`** | 全文检索确认 `04` 已彻底删除 `.span-inspect-link::after` 跨行负 `inset` 伪元素（§1.3 第 115–121 行仅留纯净 `inline` `1px dotted` 样式）；`04` §2.2/§5.1 与 `03` §6.1 已一致落地 **`PureTextScrollStage` 容器级 `22px` 容差半径 Voronoi 最近中心点委托命中**（相邻行严格以 `15.3px` 中线平分，0 重叠、0 吞点击、0 撑行距，且保留 `role="button" tabindex="0"` 无障碍焦点），并联动 `03` §5.3 L4 同段相邻意象词间距 `≥ 4` 汉字静态规则。 |
| **`PT-E1-02`** | **P0** | **`CLOSED`** | **五处窄屏与码点实算全部通过**：<br>1) **字号解耦**：`04` §1.3 `.app-shell` 锁定 `--font-size-chrome: 14px`，`--font-size-body (15~21px)` 仅作用于 `.scroll-stage` 与 `.overlay-sheet`，`21px` 特大字绝不撑爆固定顶/底壳层。<br>2) **五位数 `65,535` 三资源顶栏**：`selectStatusHeader` 对 `≥10,000` 启用万字紧凑态 `血1.42万(伤) · 内6.55万(+120) · 法6.55万`（实算 `~295px ≤ 328px`，`03` 带上限版 `~317px ≤ 328px`），全周期零折行。<br>3) **三模态高度与战斗行实宽**：`04` §3.1 完整分列探索态（`152px` 壳层，主卷轴 `576px / 79.1%`）、对话态（`56px`，`672px / 92.3%`）、战斗态（`64px` 头 + `136px` 三行指令带 = `200px`，主卷轴 `528px / 72.5%`；以 `04` §3.1 三行 `136px` 为权威 UI 预算），战斗三行（含 `加力` + `法点` 并存态）实算宽度分别为 `298px / 254px / 228px ≤ 328px`，零溢出。<br>4) **战后与覆写确认单行错位**：警示语独立成上段（且按 `npc.kill_morals_delta` 动态生成正邪提示），操作行仅留 `[收剑饶命（取消）]` 与右贴边 `[决意斩杀]`（`flex justify-between`），即便在 `21px` 下亦 `≤ 320px ≤ 328px`（壳层 `14~15px` 下仅 `~236px`），配合初态与变形态**双重 `400ms` 静默锁**，100% 单行水平错位防误杀。<br>5) **全角舆图码点级核验**：`03` §5.2.1/§5.3 L4 与 `04` §1.3/§3.5.D 统一收紧 `ascii_layout ≤ 14` 全角格（`≤ 28` 半角列）+ 字号封顶 `15px`（`210px << 328px`）；经脚本逐字符码点校验，`04` §3.5.D 两张舆图所有行长度 `8~14` 格且 **`NonFullwidth = []`（0 半角 ASCII、0 `★/◆/─/│` 东亚模糊宽度字符，100% 纯 `Fullwidth/Wide` 字符 + CSS `repeat(14, 1em)` 网格）**，`03` §5.2.1 全部节点 `col + len ≤ 14` 零重叠，彻底根除安卓真机竖线歪斜。 |
| **`PT-E1-03`** | **P1** | **`CLOSED`** | `03` §4.1 与 `04` §2.1/§2.3/§3.2/§3.3/§5.1 已实现 5 处契约 1:1 字段级闭环：① `createBatchStepper` 可中断分片迭代 + `TextBlock.replaceKey` 原地跳字（随时点 `[收功停下]`）与同步 `stepBatch` 边界清晰；② `TextSpan.confirmSpec` 逐项驱动局部两步确认，彻底取代粗粒度块级布尔值；③ `combat_turn.beats: CombatBeat[]` + `applyFrameAtBeat` 确保仅在第 3/4 定伤拍同步扣血防剧透；④ 结构化 `selectStatusHeader` + CLI 专用 `formatCliStatusLine`；⑤ `GameState.previousNodeId` 及其在轻功飞渡/强制传送/战败还阳/`one_way`/进出秘境时的置 `null` 清零不变量（同步驱动底部常驻 `selectRoomQuickSummary`）。 |
| **`PT-E1-04`** | **P1** | **`CLOSED`** | `03`（§2.3/§6.1）与 `04`（§1.3/§2.3/§5.1）已统一主卷轴 DOM 软上限为 **`100` 块**，启用 `overflow-anchor: auto` 并在 `.is-reviewing`（离底 `> 48px`）回看期间**冻结头部旧块淘汰**（临时缓冲 `200` 块，回底后静默裁剪），根除回看窜跳；`CyclingTextControl` 统一锁定 **`≤ 4` 档 + 长按 `400ms` 一键归零 + `300ms` 防抖合并落盘**。 |
| **`PT-E1-05`** | **P2** | **`CLOSED`** | `03` §7.2 M0 已将 `m0_cli_runner`（`--scope apps/cli-runner`）与 `m0_pwa_shell`（`--scope apps/mobile-web`）拆分为独立正交 `/ws` 任务支持双 Agent 无锁并行；§2.3 与 §7.1 已明确要求 Android Release 构建启用 Gradle R8（`minifyEnabled true` + `shrinkResources true`）以兑现 `~3.0–4.5 MB` 极小离线 APK。 |
| **`PT-E1-06`** | **P2** | **`CLOSED`** | 全文扫描确认 `03` 与 `04` 正文已零残余“抽屉”旧术语（统一为“原地纯文字覆盖页 Overlay”）；`03` §8 决策点 3 与 `04` §4.2 决策 3 已显式互注为同一跨层共享配置开关（默认 `'dual'` 双战斗词条 + `'balanced'` 均衡免费动作 + `'first_full_revisit_brief'` 熟路简景），汇总呈交用户时仅提问一次。 |

### 二、零图形纯净度与跨文档最终一致性核签

1. **零图形纯净度复查**：`03`、`04`、`05` 全文 **0 Emoji、0 SVG/Canvas/图标库、0 CSS 图形进度条与图形蓄力环、0 图形坐标 `map_coord`**，100% 符合用户“纯文字冒险（零图形）外壳 × 《白金英雄坛说》硬核内核”定位。
2. **待用户拍板清单一致性复查**：`02` §6（世界观致敬尺度）、`03` §8（安卓双目标分发与本地 Node 环境、前端框架与 M2+ 可选叙事插件、现代流畅/双战斗入口默认开关）与 `04` §4.2（纯文字主交互流派、默认纸色主题与逐句战报流速）逻辑严密、无重复无矛盾，可直接汇总提请用户拍板并启动 M0。
