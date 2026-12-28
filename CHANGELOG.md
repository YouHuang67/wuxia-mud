# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-28

### Added

- **安平镇纯文字竖切片（Content-as-Data）**：建立 YAML 内容 Schema 与 L1/L2a 构建期校验（`@wuxia/content-schema`），覆盖 3 节点探索、NPC 对话、基础武学/装备与 50 档武学境界表。
- **确定性纯文字核心引擎（`@wuxia/engine`）**：实现角色创建、移动交互、回合制战斗（比武切磋 / 生死决斗与战后二次确认）、打坐/练功修炼循环，以及 `schema_version: 1` 存档序列化与 `WXM1` 便携密令。
- **终端试玩器（`@wuxia/cli-runner`）**：提供纯文本交互命令行与可复现种子回放模式，支持独立于界面的快速验证。
- **奥卡姆剃刀极简手机纯文字 Web / PWA（`@wuxia/mobile-web`）**：绝对零图形（0 SVG / 0 Canvas / 0 图标库），支持宣纸/暗夜/墨绿三套配色与 15–21px 独立字号缩放、单行顶栏与极简情境操作区、IndexedDB 离线存档及 `WXM1` 导入导出、Service Worker 离线缓存与 Capacitor 无 SW 构建产物。
- **GitHub Pages 自动验证与发布流**：新增 `.github/workflows/deploy.yml`，支持 `feat/*` / `exp/*` 分支 PR 自动验证而不触发发布，合入 `main` 后自动构建并部署 GitHub Pages。
