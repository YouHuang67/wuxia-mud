# 《武侠文字坛（wuxia-mud）》M0 结项报告与 M1 衔接规划草案

> **文档角色**：M0（最小可玩骨架与纯文字竖切片）正式结项总览、用户本地试玩操作指南与 M1 下一阶段并发规划草案  
> **编写角色**：`pm-planner`（Gemini Neon XHigh）｜**终局抽检**：`pm-checker`（Gemini Carbon High）  
> **参考依据**：[m0-execution-plan.md](file:///D:/projects/wuxia-mud/docs/plans/m0-execution-plan.md)、[m0-plan-cr.md](file:///D:/projects/wuxia-mud/docs/plans/m0-plan-cr.md)、[m0-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/m0/m0-acceptance-report.md)、[cr-domain-m0.md](file:///D:/projects/wuxia-mud/docs/reviews/m0/cr-domain-m0.md)、[cr-engineering-m0.md](file:///D:/projects/wuxia-mud/docs/reviews/m0/cr-engineering-m0.md)、[BOARD.md](file:///D:/projects/wuxia-mud/workspace/BOARD.md)  
> **仓库状态提醒**：当前仓库**尚未执行 `git init` / `git commit` / `git push`**（`.gitignore` 已提前按 `E-R2-01` 与 `PM-R1-01` 加固完毕，是否初始化并首次提交留待用户明确授权）。

---

## 一、M0 全量达成矩阵

### 1.1 四大锁定红线履约核查

| 锁定红线 | M0 实测履约状态 | 核验依据 |
|---|---|---|
| **绝对零图形纯文字冒险（模式 A+B）** | **100% 达标** | `check:zero-graphics`（5 manifest + 59 源码/内容文件 `0 violations`）；`chrome-headless-shell` 真机视口实测 `graphicCount = 0`（0 `<svg>` / 0 `<canvas>` / 0 `<img>` / 0 Emoji / 0 图标库） |
| **零账号、纯本地离线优先** | **100% 达标** | 零登录页/零在线鉴权/零网络 API；CLI 本地原子 `.saves/` + `.bak` 回退，Web IndexedDB 双表原子存储 + `.bak` 回退；`WXM1` 密令实测 `1,034` 字符（`≤ 3,000`）双端无损互导；已预留空壳 `SyncAdapter` |
| **严格洁净室原创致敬** | **100% 达标** | `content/core/naming.yaml` 正式锁定 `02` §5.3 定名表（`D-R2-04`）；`check:cleanroom`（87 文件 `0 violations`）；零从 `refs/RMXP-Hero` 拷贝或脚本导出 |
| **`/ws` 隔离与双模型多轮 CR** | **100% 达标** | Phase 0（4 项）+ M0（6 项）共计 **10/10 任务不可变 `seal`（`0444`）**，`Active=0, Sealed=10`，`ws.py doctor` `0 errors, 0 warnings`；全波次经双高阶模型多轮独立并发 CR 核销至 **`P0=0, P1=0, P2=0`** |

### 1.2 M0 六项任务与全仓量化指标总览

| `/ws` 任务 ID | 波次 | 核心交付物 | 测试与量化实测结果 | 封板状态 |
|---|---|---|---|---|
| `20261227_m0_repo_bootstrap` | Wave 1 | Monorepo 根配置、4 子包冻结 `package.json`、单一 `pnpm-lock.yaml`（583 包 0 GPL/NC）、ESLint 纯度边界、`scripts/wsl-pnpm.sh`、洁净室与零图形守卫、`.gitignore`（`E-R2-01`） | `lint` / `check:cleanroom` / `check:zero-graphics` / ESLint 对抗探针全绿 | **Sealed (`0444`)** |
| `20261227_m0_content_schema` | Wave 2A | `@wuxia/content-schema`（纯类型 + `createContentRegistry` + L1/L2a/`E-R2-03` + 14 格全角栅格校验 + 强类型 `./bundle` 包装）、`content/core/`（`naming.yaml` + `SectMetaDef` + 50 档评价）、`anping_demo`（3 节点 / 2 原创 NPC） | `content:lint` 0 错；`10/10` 用例全绿；`dist/anping-demo.bundle.json` 原子编译 `exit=0` | **Sealed (`0444`)** |
| `20261227_m0_core_engine` | Wave 2B | 零 DOM/零 Node/零硬编码 ID 纯 TS 核心引擎：PRNG、属性/三层血量/50 档评价/6 槽退化、物理三次方攻防四拍 `beats[]`、`kill_morals_delta`、基础修炼与离散时钟、`createBatchStepper`、`PureTextFormatter`、`EngineQuery`、`parseTextCommand`、`WXM1` 抗炸弹密令 | `38/38` 用例全绿；v8 覆盖率 **Lines `87.56%`**（`>=85%`）、**Funcs `99.31%`** | **Sealed (`0444`)** |
| `20261227_m0_cli_runner` | Wave 3A | `apps/cli-runner` 纯文字终端试玩器（`pnpm play:cli` 交互 & 非交互回放、`confirmSpec` 不可跳过两步确认、14 列全角舆图、`.saves/` 原子写与 `.bak` 回退）+ 8 步固定 Seed 黄金剧本回归 | `5/5` 用例全绿（双跑 SHA-256 100% 确定性一致）；`play:cli` 冒烟 `exit=0` | **Sealed (`0444`)** |
| `20261227_m0_pwa_shell` | Wave 3B | `apps/mobile-web` 零图形纯文字单手竖屏 Web 壳层（Voronoi 22px 委托命中、`--font-size-chrome/body` 解耦、三主题、四拍无剧透、回看冻结裁剪、`400ms` 双锁、IndexedDB 双表回退、`build:pwa`/`build:cap` 分流） | `18/18` 用例全绿；`dist-pwa` 全量 `gzip -9` `149.88 KiB < 150 KiB`；`dist-cap` 0 `sw.js`；重建 Bundle `TOTAL_DIFFS = 0`；`chrome-headless-shell` `360×780` (`17px`/`21px`) `VIEWPORT_SMOKE_OK` | **Sealed (`0444`)** |
| `20261227_m0_cr_gate` | Wave 4 | 全仓 14 步端到端门禁实跑复验与双模型多轮 CR 汇总包（[m0-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/m0/m0-acceptance-report.md)） | **全仓 14/14 文件、71/71 用例 100% PASS**，`M0-G1 ~ M0-G6` 全绿 | **Sealed (`0444`)** |

---

## 二、用户本地立即试玩指南（当前 WSL 单轨执行面）

> **跨系统防踩坑红线**：当前依赖已锁定在 **WSL `Ubuntu-24.04`（`node v22.22.3` + `pnpm 10.34.10`）** 单轨；严禁使用 `wsl -- bash -ic`（避免 `.bashrc` 中 `node v24 / pnpm 11` 抢占 PATH），亦严禁在清空 `node_modules/` 前混用 Windows Node。以下命令可直接在 **Windows PowerShell** 中复制执行：

### 2.1 方式 A：终端纯文字试玩（`pnpm play:cli`）

- **交互式进入安平镇（推荐立刻上手）**：
  ```powershell
  wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh play:cli --seed 20261227
  ```
  *(进入后可输入数字编号点选意象/人物/去向，或输入 `look`、`map`、`status`、`skills`、`bag`、`dazuo`、`save slot1`、`export`、`help`、`quit`。)*
- **单条命令非交互冒烟回放**：
  ```powershell
  wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh play:cli --non-interactive --seed 20261227 --commands look,map,quit
  ```

### 2.2 方式 B：手机竖屏纯文字 Web / PWA 试玩（Windows 浏览器直开）

- **开发热更模式（默认端口 `5173`，启动后在 Windows Chrome/Edge 打开 `http://localhost:5173`，建议 `F12` 切换 `360×780` 手机视口体验）**：
  ```powershell
  wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh dev:web
  ```
- **或预览已构建的生产版 PWA 包（`dist-pwa/`）**：
  ```powershell
  wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/mobile-web preview --host 127.0.0.1 --port 4173
  ```
  *(启动后在 Windows 浏览器访问 `http://localhost:4173`；可在「卷宗」中导出 `WXM1` 密令并在 CLI 中输入 `import <密令>` 体验双端无损换机。)*

### 2.3 （可选）未来切换至 Windows 原生 Node 22 的 3 步无损 SOP

若后续希望在 Windows 原生直接运行并让同 Wi-Fi 手机直连局域网 IP：
1. 关闭全部 WSL Node/Vite 进程，彻底删除根及所有子包 `node_modules/`（含 `/tmp/wuxia-mud-vite-cache`）；
2. 在 Windows 安装 Node 22 LTS：`winget install -e --id OpenJS.NodeJS.LTS`，新开 PowerShell 执行 `corepack enable pnpm`；
3. 在 `D:\projects\wuxia-mud` 下执行 `pnpm install --frozen-lockfile` 重建 Win32 依赖。

---

## 三、M1 下一阶段规划草案（原版核心数值闭环 + Capacitor 7 安卓 APK 真机底座）

依据 [03-architecture-and-mobile.md](file:///D:/projects/wuxia-mud/docs/research/03-architecture-and-mobile.md) §7.2，M1 的核心目标是**在 M2 大规模填内容之前，一次性补全英雄坛说底层全量数值/防软锁护栏，并打通 GitHub Actions 自动签名 Release APK 真机离线闭环**。

### 3.1 建议 M1 正交任务切分（延续零冲突 `/ws` 并发范式）

| 建议 `/ws` 任务 | 波次 | 严格写域 Scope 预览 | 核心交付范围（明确承接 M0 延后项） | 量化验收门禁 |
|---|---|---|---|---|
| **`m1_deps_and_ci_bootstrap`** | Wave 1（串行） | 根 `package.json`, `pnpm-lock.yaml`, `apps/mobile-web/package.json`, `.github/workflows/ci.yml` | 锁入 `@capacitor/core`、`@capacitor/cli`、`@capacitor/android`、`@capacitor/filesystem`、`@capacitor/app`、`@capacitor/haptics`（零多余插件）；新增 `tools/balance-sim/package.json`；落地 CI 基础工作流 | `pnpm install` 锁包 0 GPL/NC；CI `typecheck`/`lint`/`test` 全绿 |
| **`m1_combat_and_systems`** | Wave 2（并发 A） | `packages/engine/{src,tests,dist,coverage}`, `packages/content-schema/{src,tests,dist,coverage}`, `content/core`, `content/packs/anping_demo`（仅最小验证夹具） | 补齐 M0 显式延后的全套原版硬核引擎机制：① 茅山法术命中先乘后除 + 法力 vs 内力反弹（`+target.fp_plus`）+ 三连法术 + 冰冻/烧毁；② `Miss.3` 残影分身 + 烟幕/变鹰/红莲出世精确增量回滚 Buff；③ 商店/当铺（含防套利与空包保护）、三大循环任务（修复 `4xy/(x+y)^2`）与捕快动态缩放、10 隐藏换物与 `GIVE_ITEM`；④ 9 锚点轻功飞渡（含室外+轻功≥30+耗200内力+`previousNodeId=null`）与自制神兵 `#31` 三段词缀重铸；⑤ **12 处原版高危 Bug + 3 类软锁 100% 专项回归单测**；⑥ 顺手吸收 M0 留存非阻塞 P2（`M0-W3A-D-01/02`, `M0-W3A-E-01/02`） | `engine` 覆盖率 `≥ 85%`；12 Bug + 3 软锁专项回归 100% 通过；0 硬编码业务 ID |
| **`m1_lint_l2b_l5_and_sim`** | Wave 2（并发 B） | `tools/balance-sim/**`, `packages/content-schema/src/lint-l2b-l5.ts`（或拆分独立校验模块避免与并发 A 冲突） | 启用 **L2b（Flag 生产/消费配对闭环）+ L5（6 条沙盒防软锁与当铺防套利规则，含 `D-R2-02` 跨支线禁消费 `key_item`）**；落地 `tools/balance-sim` 无头蒙特卡洛模拟器 | `balance:sim` 1,000 局 0 NaN/死循环（`≤200` 回合）、同阶胜率 `[0.42, 0.58]` 中位 `[4, 15]`、跨阶 `+30` 胜率 `≥0.90`、年龄曲线达标（40 级 `<18` 岁，终局 `[20, 32]` 岁） |
| **`m1_capacitor_android_base`** | Wave 3（并发 A） | `apps/mobile-web/capacitor.config.ts`, `apps/mobile-web/android/**`, `apps/mobile-web/src/platform/capacitor.ts`, `.github/workflows/android-apk.yml` | 接入 Capacitor 7（`webDir: 'dist-cap'`，禁用 SW + 启动清理残留 SW）；实现 `CapacitorPlatformAdapter`（`Directory.Data` 单次 `.tmp` + 原生 `rename` `.bak` 原子写、`allowBackup="false"`、物理返回键分层拦截、轻触觉反馈）；Gradle `release` 开启 R8（`minifyEnabled true` + `shrinkResources true` 控制 APK `~3.0–4.5 MB`）；CI 持久化 Release Keystore 签名与递增 `versionCode` 流水线 | `build:cap` 0 `sw.js`；GitHub Actions 成功产出签名 Release APK；真机飞行模式/强杀/同 Keystore 覆盖升级 100% 不丢档 |
| **`m1_cr_and_smoke_gate`** | Wave 4 | `docs/reviews/m1/**` | M1 双模型多轮独立并发 CR（`cr-domain` ∥ `cr-engineering`）+ 重复复核 + 真机离线 APK 冒烟验收封板 | `P0=0, P1=0` 双签 `PASS` |

### 3.2 待用户拍板以正式启动 M1（零假设前置项）

1. **Git 仓库初始化与托管**：是否授权执行 `git init` 与首次提交（M0 结项快照），并推送至 GitHub 仓库以启用 M1 的 GitHub Actions 自动构建 Android Release APK（免本机安装 JDK 21 / Android Studio）？
2. **M1 启动优先级**：确认按上述路线推进 **M1（核心数值全闭环 + L2b/L5 + 模拟器 + Capacitor 7 离线 APK）**，还是先在当前 M0 骨架上体验试玩并微调纯文字节奏/文案后再开启 M1？
3. **本机开发面偏好**：继续沿用零改动、已跑通全量门禁的 **WSL `v22.22.3 + pnpm 10.34.10` 单轨**，还是计划在 M1 开工前安装 Windows 原生 Node 22 LTS 按 §2.3 SOP 迁移？
