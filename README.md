# 武侠文字坛（wuxia-mud）

零图形纯文字传统武侠冒险与养成 RPG（底层致敬《白金英雄坛说》经典硬核武学数值与沙盒框架），面向手机单手竖屏纯离线即开即玩，同时支持 Node 终端 CLI 试玩与确定性剧本/平衡回归。

- **当前正式版本**：`v1.1.5`（彻底移除战斗气血条/内力条与 ASCII 伪条 + 方案 A 素笺双联精简卡 + 写实 7 阶气血/3 阶内伤/6 阶内力全端统一 + 仅战斗我方撞顶 `·吸气已满` 与 `150ms` 同档轻脉动 + 14 招纯自益 2 拍收束 + 三主题 WCAG AA 与古屏虚底线护栏；全仓 `61/61` 文件 `381/381` 用例 + `786` 场平衡门禁 + 6 张 `360×780 @ 2x` 三主题实拍验真 + `barCount = 0` / `headerHeight = 123px` + `code_gzip9 = 184,091 B` / `world_gzip9 = 112,220 B`）
- **线上游玩地址（PWA 离线缓存）**：<https://youhuang67.github.io/wuxia-mud/>
- **开发者与 Agent 60 秒接手手册**：[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)
- **`v1.1.5` 冻结设计规格书（已实装交付）**：[`docs/plans/v1.1.5/v115-design-spec.md`](docs/plans/v1.1.5/v115-design-spec.md)
- **`v1.1.4` 冻结设计规格书（已实装交付）**：[`docs/plans/v1.1.4/v114-design-spec.md`](docs/plans/v1.1.4/v114-design-spec.md)
- **`v1.1.3` 冻结设计规格书（已实装交付）**：[`docs/plans/v1.1.3/v113-design-spec.md`](docs/plans/v1.1.3/v113-design-spec.md)
- **`v1.1.2` 冻结设计规格书（已实装交付）**：[`docs/plans/v1.1.2/v112-design-spec.md`](docs/plans/v1.1.2/v112-design-spec.md)
- **`v1.1.1` 冻结设计规格书（已实装交付）**：[`docs/plans/v1.1.1/v111-design-spec.md`](docs/plans/v1.1.1/v111-design-spec.md)
- **`v1.0.9` 出师与跨派改投规格书（已实装交付）**：[`docs/plans/v109-sect-graduation-and-transfer-spec.md`](docs/plans/v109-sect-graduation-and-transfer-spec.md)

## 核心设计原则

- **纯正传统武侠与绝对零图形（Typography-as-UI）**：严守金庸/古龙传统武侠审美（零仙侠修真魔法、零饥渴生存琐碎负担）；无 SVG/Canvas 地图、无图形坐标、无立绘、无图标库、无 Emoji、无图形进度条；一切交互统一为结构化纯文本语义流（`TextBlock[]` / `TextSpan[]`）。
- **纯本地离线优先（零账号、四槽存档与密令换机）**：无注册/登录/在线后端；采用 Web IndexedDB 主备双缓冲四槽存档（3 个手动独立角色槽 + 自动存档槽）+ 完整 `.json` 导入导出 + `<= 3,000` 字符 `WXM1` 压缩校验存档码跨设备自由迁移，`SaveEnvelope v1` 旧档 100% 向后兼容。
- **确定性内核与全量门禁护航**：完整江湖包 `wuxia-world`（44 节点 / 59 NPC / 49 门武学 / 52 招绝招 / 82 件物品 / 59 段对话 / 六大门派与逍遥散人 / 5 大终局 / 已学武学上限 50 门 / 132 串外置纯文字战斗与状态词库及流派特长），由 `61` 个测试文件（`381` 项单测）+ `786` 场确定性武学平衡对局（含 `Gate-M5E` 跨派满配宗师及 `P3/P5@Lv255` `192` 场与 `Gate-M6A` 8 流派智能自动战斗 `80` 场）+ `180 KiB` 前端代码 gzip 硬门禁（实测 `184,091 B`，`world_gzip9 = 112,220 B`）联合守护。
- **严格洁净室原创致敬**：`refs/` 仅作离线只读机制研究参考，彻底列入 `.gitignore` 与 `tsconfig` `exclude`，严禁从外部参考仓复制或脚本导出代码、数据或文案。

## 仓库结构

```text
wuxia-mud/
├── packages/
│   ├── content-schema/    # Zod L1/L2a Schema、纯正武侠门禁校验、createContentRegistry 与编译后 JSON Bundle
│   └── engine/            # 纯 TS 确定性游戏内核（零 DOM/React/Node 依赖）、连续离线挂机、存档编解码与 PureTextFormatter
├── apps/
│   ├── cli-runner/        # Node 终端纯文字试玩器（play:cli）与固定 Seed 全链路剧本回归
│   └── mobile-web/        # React 19 + Vite + 原生 useSyncExternalStore + Tailwind 纯文字单手竖屏 Web/PWA（预留 build:cap 分流）
├── content/
│   ├── core/              # 洁净室定名表、50 档武学评价、平衡常量、基础武学与通用物品
│   └── packs/             # 正交内容分包：anping_demo（冻结基线）+ pack1_anping_full + pack2_sects + pack3_jianghu_finale
├── scripts/               # WSL 单轨封装（wsl-pnpm.sh）、786 场平衡校验、PWA 包体/洁净室/零图形守卫脚本
├── docs/                  # DEVELOPMENT.md 接手手册、plans/ 版本规格书、research/ 调研与 reviews/ 独立 CR 报告
└── workspace/             # /ws 单项目隔离任务板（JSON 单真相源，v1.1.5 封版后达 77/77 已封存，严禁手改 BOARD.md）
```

## 工具链单轨纪律

全仓锁定 **WSL `Ubuntu-24.04`（Node `v22.22.3` + `pnpm@10.34.10`）单轨执行面**：

- **严禁跨 Windows / WSL 混装 `node_modules`**；
- **严禁使用 `wsl -- bash -ic`**（避免交互式 `.bashrc` 中其他版本 Node 抢占 PATH）；
- 所有 Node/pnpm 命令统一经非交互封装脚本 `scripts/wsl-pnpm.sh` 执行（自动锁定 `node v22.22.3`、`pnpm 10.34.10` 与 ext4 缓存 `WUXIA_VITE_CACHE_DIR`）；
- `/ws` 工作板命令统一在 Windows PowerShell 侧经 `py -3` 执行，严禁跨 Shell 混传 `D:\...` 与 `/mnt/d/...` 路径；
- 全仓源码、配置与文档统一保持 **UTF-8（无 BOM）+ LF（`\n`）+ 0 Emoji**。

## 常用验证与构建命令（Windows PowerShell 入口）

```powershell
# 1. 内容校验、编译与 786 场确定性数值平衡门禁（修改 content/ 后须先运行 content:build）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:lint
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:build
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh content:balance-check

# 2. 类型检查、ESLint 边界守卫与全量单元测试（61 files / 381 tests）
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh typecheck
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh lint
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh test

# 3. PWA 生产构建与包体 / 洁净室 / 零图形红线门禁
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh build:pwa
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:pwa-artifacts
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:cleanroom
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh check:zero-graphics

# 4. 本地终端试玩与 Web 开发预览
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh play:cli
wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh dev:web

# 5. /ws 任务板一致性检查（Windows 侧）
py -3 C:\Users\youhu\.gemini\config\skills\ws\scripts\ws.py --root D:\projects\wuxia-mud doctor
py -3 C:\Users\youhu\.gemini\config\skills\ws\scripts\ws.py --root D:\projects\wuxia-mud board --check
```

完整架构约束、包体余量预警、发布推送代理与线上 SRI 验真流程详见 [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)。
