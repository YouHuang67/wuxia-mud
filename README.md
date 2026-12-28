# 武侠文字坛（wuxia-mud）

零图形纯文字冒险武侠 RPG（底层承接经典文字武侠硬核数值与沙盒框架），面向安卓手机单手竖屏纯离线游玩，同时支持终端 CLI 试玩与剧本回归。

## 核心设计原则

- **绝对零图形（Typography-as-UI）**：无 SVG/Canvas 地图、无图形坐标、无立绘、无图标库、无 Emoji、无图形进度条；一切交互统一为结构化纯文本语义流（`TextBlock[]` / `TextSpan[]`）。
- **纯本地离线优先（零账号机制）**：一期不做注册/登录/在线后端；采用本地原子双缓冲存储（Web IndexedDB 主备双表 / M1 Capacitor 私有目录）+ 完整 `.json` 与 `≤ 3,000` 字符 `WXM1` 压缩密令自由换机。
- **严格洁净室原创致敬**：`refs/` 仅作离线只读机制研究参考，彻底列入 `.gitignore` 与 `tsconfig` `exclude`，严禁从外部参考仓复制或脚本导出代码、数据或文案。

## 仓库结构

```text
wuxia-mud/
├── packages/
│   ├── content-schema/    # Zod L1/L2a Schema、纯类型与 createContentRegistry、强类型 JSON Bundle
│   └── engine/            # 纯 TS 确定性内核（零 DOM/React/Node 依赖）与 PureTextFormatter
├── apps/
│   ├── cli-runner/        # Node 终端纯文字试玩器（pnpm play:cli）与固定 Seed 剧本回归
│   └── mobile-web/        # React 19 + Vite + Zustand + Tailwind 纯文字竖屏 Web/PWA（预留 build:cap 分流）
├── content/
│   ├── core/              # 洁净室定名表、50 档评价、平衡常量、基础武学与物品
│   └── packs/             # 按地域/门派正交分包（M0 竖切片：anping_demo）
├── scripts/               # WSL 单轨封装与洁净室/零图形守卫脚本
├── docs/                  # 调研文档、M0 执行计划与独立 CR 报告
└── workspace/             # /ws 单项目隔离任务板（JSON 单真相源，禁止手改 BOARD.md）
```

## 工具链单轨纪律（M0）

当前 M0 锁定 **WSL `Ubuntu-24.04`（Node `v22.22.3` + `pnpm@10.34.10`）单轨执行面**：

- **严禁跨 Windows / WSL 混装 `node_modules`**；
- **严禁使用 `wsl -- bash -ic`**（本机交互式 `.bashrc` 存在高版本 Node 抢占 PATH）；
- 所有 Node/pnpm 命令统一经非交互封装脚本 `scripts/wsl-pnpm.sh` 执行（自动锁定 `node v22.22.3`、`pnpm 10.34.10` 与 ext4 缓存 `WUXIA_VITE_CACHE_DIR`）；
- `/ws` 工作板命令统一在 Windows PowerShell 侧经 `py -3` 执行，不混传 `/mnt/d` 路径。

## 常用命令（Windows PowerShell 入口）

```powershell
# 1. 内容校验与编译（需先于全库 typecheck）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:lint
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:build

# 2. 类型检查、边界 Lint 与单元测试
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh typecheck
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh lint
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh test
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh test:coverage

# 3. 洁净室与零图形红线守卫
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:cleanroom
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:zero-graphics

# 4. 终端试玩与 Web 预览/构建
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh play:cli
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh dev:web
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh build:pwa

# 5. /ws 任务板检查（Windows 侧）
py -3 C:\Users\youhu\.gemini\config\skills\ws\scripts\ws.py --root D:\projects\wuxia-mud doctor
py -3 C:\Users\youhu\.gemini\config\skills\ws\scripts\ws.py --root D:\projects\wuxia-mud board --check
```
