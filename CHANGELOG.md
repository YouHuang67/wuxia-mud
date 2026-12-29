# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.1] - 2026-12-29

### Fixed

- **底层数值与修炼/恢复机制 15 项 BUG 全修复（`AUD-01 ~ AUD-15`）**：
  - 彻底移除打坐/练功 `260ms` 定时器反复刷屏循环，改为同步一步批结算（支持「一息 / 破境」粒度），并保留 `20%` 气血安全底线、满上限明确提示瓶颈。
  - 修复卸下或切换内功时截断清零已修永久内力上限的 BUG，修复切磋误扣永久内伤上限的 BUG，修复满血空耗回血指令与不限地点宿歇问题。
  - 修复含活跃闭关存档在读档后立即执行原地动作时出现双份房间头叠屏的边界问题（`V11-W2-D-01`），并补齐 `save.ts` 深层子对象校验与 `clampInt(NaN)` 防护。

### Changed

- **休整五令正交分层与统一抽屉**：理顺 **吸气**（战中/战外运内力补气血）、**疗伤**（战外运功修内伤上限）、**打坐**（蓄力冲关破境提内力上限）、**歇息**（客栈/床榻全复气血与内伤）、**闭关**（1m–8h 离屏挂机冻结食水与年岁，返屏自动出关结算）五类指令边界与实时消耗预览。
- **纯文字界面清晰度与战斗可读性重构（对标《北大侠客行》）**：
  - 探索主舞台切回单帧聚焦（切房间清空旧正文），右上角常驻气血/内伤状态与危急 `<40%` 实心反白警示。
  - 战斗顶部固定 `92px` 两行全宽敌我血条与内力状态，主舞台仅展示当前最新一合、每招严格 3 行归属（`【出招者 → 受招者】武功` + 招式描写 + `└ 受招者: 气血 -X · 内伤上限 -Y`）；全量历史战报收进只读 `[回放(N)]` 抽屉，退战留存胜负结论与行内回放入口。
- **PWA 静态资源防更新错配**：在 `apps/mobile-web/vite.config.ts` 新增原生 SRI `sha256` 完整性注入，校验 `dist-pwa/sw.js` 全部预缓存条目，规避 GitHub Pages CDN 缓存窗跨版本混载。

## [0.1.0] - 2026-12-28

### Added

- **安平镇纯文字竖切片（Content-as-Data）**：建立 YAML 内容 Schema 与 L1/L2a 构建期校验（`@wuxia/content-schema`），覆盖 3 节点探索、NPC 对话、基础武学/装备与 50 档武学境界表。
- **确定性纯文字核心引擎（`@wuxia/engine`）**：实现角色创建、移动交互、回合制战斗（比武切磋 / 生死决斗与战后二次确认）、打坐/练功修炼循环，以及 `schema_version: 1` 存档序列化与 `WXM1` 便携密令。
- **终端试玩器（`@wuxia/cli-runner`）**：提供纯文本交互命令行与可复现种子回放模式，支持独立于界面的快速验证。
- **奥卡姆剃刀极简手机纯文字 Web / PWA（`@wuxia/mobile-web`）**：绝对零图形（0 SVG / 0 Canvas / 0 图标库），支持宣纸/暗夜/墨绿三套配色与 15–21px 独立字号缩放、单行顶栏与极简情境操作区、IndexedDB 离线存档及 `WXM1` 导入导出、Service Worker 离线缓存与 Capacitor 无 SW 构建产物。
- **GitHub Pages 自动验证与发布流**：新增 `.github/workflows/deploy.yml`，支持 `feat/*` / `exp/*` 分支 PR 自动验证而不触发发布，合入 `main` 后自动构建并部署 GitHub Pages。
