# 《武侠文字坛（wuxia-mud）》极简 GitHub 部署与版本维护清单

> **原则**：第一性原理 + 奥卡姆剃刀——零源码改动、零多余流水线、零提前预支。本阶段只读核查，**未执行 `git init/commit/push`，未改源码，未提前建 `/ws` 任务**。

## 1. 一手实测：现有产物已原生兼容 GitHub Pages（0 源码改动）

实地核读 `apps/mobile-web/dist-pwa/` 全部 4 个产物文件，确认均为纯相对路径 `./`：
- [index.html](file:///D:/projects/wuxia-mud/apps/mobile-web/dist-pwa/index.html)：`./manifest.webmanifest`、`./assets/index-*.js`、`./assets/index-*.css`、`./registerSW.js`
- [registerSW.js](file:///D:/projects/wuxia-mud/apps/mobile-web/dist-pwa/registerSW.js)：`navigator.serviceWorker.register('./sw.js', { scope: './' })`
- [sw.js](file:///D:/projects/wuxia-mud/apps/mobile-web/dist-pwa/sw.js) 与 [manifest.webmanifest](file:///D:/projects/wuxia-mud/apps/mobile-web/dist-pwa/manifest.webmanifest)：`start_url: "./"`、`scope: "./"`（省略 `id` 自动取解析后路径）、Workbox 相对预缓存且无拆分子路由。

**结论**：托管到 `https://<user>.github.io/wuxia-mud/` 时，`base: './'` 直接 100% 可用。**不新增 `WUXIA_PUBLIC_BASE`，不改 `vite.config.ts` / `manifest.webmanifest`，直接沿用 `vite-plugin-pwa` 原生 `autoUpdate`**（零自研 SW 状态机，零维护负担）。

## 2. 极简部署：只需 1 个文件 `.github/workflows/deploy.yml`

仅新增 **1 个**工作流文件，兼顾**多分支探索 + 主干自动部署**：`feat/*` / `exp/*` 分支提 PR 至 `main` 时仅跑验证与构建（不发布）；合入 `main` 或手动触发时自动通过官方 Artifact 部署至 GitHub Pages（零 `gh-pages` 脏分支）：

```yaml
name: Verify and Deploy Pages
on:
  push: { branches: [main] }
  pull_request: { branches: [main] }
  workflow_dispatch:
permissions: { contents: read }
jobs:
  verify-and-build:
    runs-on: ubuntu-latest
    concurrency:
      group: verify-${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}
      cancel-in-progress: ${{ github.event_name == 'pull_request' }}
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: |
          pnpm content:build
          pnpm -r typecheck
          pnpm -r test
          pnpm check:cleanroom
          pnpm check:zero-graphics
          pnpm build:pwa
      - if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'
        run: touch apps/mobile-web/dist-pwa/.nojekyll
      - if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'
        uses: actions/upload-pages-artifact@v3
        with: { path: apps/mobile-web/dist-pwa }
  deploy:
    needs: verify-and-build
    if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'
    permissions: { pages: write, id-token: write }
    concurrency: { group: pages, cancel-in-progress: false }
    environment: { name: github-pages, url: "${{ steps.deployment.outputs.page_url }}" }
    runs-on: ubuntu-latest
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

- **仓库唯一一次性设置**：建仓后在 `Settings → Pages → Source` 选 **`GitHub Actions`**（仅此一步）。
- **安全边界**：根 [.gitignore](file:///D:/projects/wuxia-mud/.gitignore) 与 [workspace/.gitignore](file:///D:/projects/wuxia-mud/workspace/.gitignore) 已拦截 `refs/`、`dist-*`、`.saves/`、密钥与运行态锁，首次提交前看一眼 `git status` 即可。

## 3. 极简多分支探索、版本维护与回滚

- **多分支探索流**：日常保持 `main` 绿灯；探索新玩法/门派/实验时拉短期分支（`feat/*` / `exp/*`）开发 → 提 PR 至 `main` 自动跑全套测试（**不部署线上**）→ 确认满意合入 `main` 后自动部署 Pages。
- **版本号与回滚**：只维护根 [package.json](file:///D:/projects/wuxia-mud/package.json) 的 `version`（当前 `0.1.0`），里程碑顺手打 `git tag v0.1.0` + 在 `CHANGELOG.md` 记 3 行更新摘要；线上出问题直接 `git revert <commit> && git push` 自动重部署旧版。
- **存档兼容**：直接用引擎已有的 `schema_version: 1` + `WXM1` 密令（零新增抽象）；未来真的改动存档结构时，再升 `schema_version` 补 1 个迁移函数。

## 4. 本机首次初始化与推送（Windows 原生 Git，4 条命令）

一手核查：Windows 已装 `git 2.54.0` + 内置 GCM（推送 HTTPS 直接弹浏览器登录，免配 PAT），仅缺 `user.name`/`user.email` 且系统默认 `autocrlf=true`、`defaultBranch=master`；双端未装 `gh`，在 GitHub 网页新建空仓（不勾选 README/.gitignore）后于 PowerShell 执行：

```powershell
git init -b main
git config user.name "YouHuang67"; git config user.email "youhuang0607@gmail.com"
git config core.autocrlf false; git config core.eol lf; git config core.filemode false
git add . ; git status   # 确认零 refs/、dist-*、.saves/
git commit -m "chore: initial M0 playable pure-text slice (v0.1.0)"
git remote add origin https://github.com/<user>/wuxia-mud.git
git push -u origin main
```

## 5. 已拍板落地任务（`/ws`: `20261228_m0_deploy_pages`）

- **单任务 Scope**：`.github/workflows/deploy.yml` + `CHANGELOG.md` + `docs/plans/release-and-deploy-plan.md`（**0 应用源码改动**；`main` 为主干自动部署 + 多分支 `feat/*`/`exp/*` PR 验证探索）。
- *（注：未来 M1 Android APK 发布、国内镜像等均等真开工时再按需加，当下零预支。）*
