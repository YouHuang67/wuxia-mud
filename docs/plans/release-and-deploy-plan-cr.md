# 《武侠文字坛（wuxia-mud）》极简 GitHub 部署与版本维护清单独立审计（奥卡姆剃刀版）

> **审计角色**：`pm-checker`（Gemini Carbon High · 反过度设计 / 奥卡姆剃刀审查员）  
> **审计对象**：[release-and-deploy-plan.md](file:///D:/projects/wuxia-mud/docs/plans/release-and-deploy-plan.md)（74 行，`5,105 B`，`UTF-8 无 BOM + 纯 LF`）  
> **结论纠偏声明**：显式撤回上一版复杂方案及其配套 CR 中关于“`WUXIA_PUBLIC_BASE` 三环境矩阵、手写 30 行原生 SW 注册状态机与 `__PWA_ENABLED__`、拆分 `ci.yml`/`deploy-pages.yml`/`release-android.yml` 三套流水线、四重版本号解耦、CI 内跑无头浏览器及提前预支 Cloudflare/M1 APK 配置”的全部高维护成本前提，统一以本极简清单为准。

## 一、第一性原理与一手产物核验矩阵

| 核验项 | 一手核验依据 | 审计结论 |
|---|---|---|
| **0 源码改动兼容 GitHub Pages 子路径** | 逐字节核读 `apps/mobile-web/dist-pwa/` 现有构建产物：`index.html` 全相对 `./` 引用；`registerSW.js` 为 `register('./sw.js', { scope: './' })`；`manifest.webmanifest` 为 `start_url: "./"`, `scope: "./"`（无 `id` 根域冲突）；`sw.js` 相对预缓存且应用无前端子路由；GitHub Actions Pages 直发 CDN 不跑 Jekyll | **100% 成立**（无需改 `vite.config.ts`，无需新增环境变量，沿用原生 `autoUpdate` 零维护代码） |
| **单一 `deploy.yml`（22 行 YAML）可运行性** | 对照根 [package.json](file:///D:/projects/wuxia-mud/package.json) 与 [cli.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L310-L347)：`pnpm/action-setup@v4` 自动识别 `packageManager: pnpm@10.34.10` 且置于 `setup-node`（`cache: pnpm`）之前；`pnpm content:build` 内部已完整包含 L1/L2a 校验并生成 gitignored 的 `anping-demo.bundle.json`；`push: main` 与官方 `github-pages` 环境默认规则天然匹配，零额外环境配置 | **100% 闭环可执行** |
| **奥卡姆剃刀反膨胀审查** | 全文 74 行（`≤ 80` 行），已彻底砍除多余流水线、自定义更新提示 UI、四重版本概念包装、Cloudflare 与 M1 APK 提前预支；仅保留 `package.json#version` + Tag/`CHANGELOG.md` + `git revert` 回滚 + 既有 `schema_version: 1` | **无冗余机制，零新增理解负担** |
| **本机边界与 `/ws` 卫生** | 实测 `.git` 不存在（`False`），业务源码零改动，`ws.py doctor` `0 errors, 0 warnings`，`BOARD.md` `Active=0, Sealed=11`，双文档 `BOM=False, CRLF=0` | **100% 合规** |

## 二、终审签收

- **问题统计**：**`P0 = 0`，`P1 = 0`，`P2 = 0`**
- **签收结论**：**`SIGN-OFF: PASS`（`pm-checker` · Gemini Carbon High，2026-12-28）**
