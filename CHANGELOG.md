# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-30

### Added

- **全九州 44 节点 / 11 大区域纯武侠完整江湖（`wuxia-world`）**：在不改动冻结基线 `anping-demo` 与 `anping_town` 的前提下，以跨包只增式 `patches.yaml` 编译器无缝并入 `pack2_sects` 与 `pack3_jianghu_finale`，扩展至 **44 个互通节点（含 9 处轻功飞渡锚点、全区 14 列纯全角舆图、0 内力双向安全退路）、59 位原创人物、49 门纯武侠武学（0 法术 / 0 食水）、82 件物品（含 14 件 `dedup_key` 关键信物）、59 组对话与 10 条连环奇遇**，涵盖安平古镇、中原南北官道、六大纯武侠门派（玄真观、八卦门、凌雪剑派、花间阁、赤莲教、玄影门，完整保留八卦男 / 花间女传统门规且仅挂 `join_sect` 绝不锁大门与取碑切磋）、逍遥散人、中原剑炉山谷、六岭匪寨纵深与归墟古坛。
- **全英雄坛八大底层核心架构（`SaveEnvelope v1` 100% 向后兼容 `v0.1.0 ~ v0.2.0` 老档）**：
  1. **门派师承阶梯**：新增 `teacherId`、`join_sect`、`teacher` 条件与一代入门师父按门派放行防断学门禁（`L2A_TEACHER_SOFTLOCK`），并全面支持赤莲厚血（`hp_cap_bonus`）、花间驻颜（`face_bonus` 联动容貌与冻龄）、邪道吸血（`passive_lifesteal <= 0.30`）三大门派与武学被动；
  2. **轻功飞渡（`FLY_TO_ANCHOR`）**：在 `地图 → 江湖总览` 直飞已探 9 处九州锚点（支持安全室内起飞，明示有效轻功与耗内）；
  3. **散人秘籍研读（`STUDY_MANUAL`）**：在 `行囊` 直出研读及「学满 / 升 1 级」批研读，无门派首次研读走 400ms 二次确认并归入「逍遥散人」，绝不误锁六派；
  4. **战中深度状态 + 高阶 NPC AI + 自动战斗升级**：支持多段连招（`hits <= 6` 与 `bonus_hits_when` 六剑落梅）、9 类战中状态（攻防命闪/臂身/残影/缴械/中毒，单发 `+pdef <= 35`、缴械零毁装战后自动归还、招架严格零副作用）、`clear_combat_status` 解毒丹、`NpcDef.ai_profile`（`basic / master / boss` 含内功槽护体绝招），以及 `auto.ts` 缴械自动切拳脚、姿态/6 剑识别与严格零自动耗药铁律；
  5. **正邪双轨动态悬赏（`ACCEPT_BOUNTY` / `ABANDON_BOUNTY`）**：正派陈捕头与邪道阎九针按玩家实战经验与条件可达 BFS 动态生成逃犯，取消 20 分钟超时清空压迫并设 `15,000` 两单次赏银封顶；
  6. **剑炉自铸神兵与重铸对比（`FORGE_CUSTOM_WEAPON` / `REFORGE_CUSTOM_WEAPON` / `RESOLVE_REFORGE`）**：支持四兵试炼门控、`2~4` 纯简体汉字命名与洁净室校验、`resolvePlayerItemDef` 全链统一解析及断线安全的旧/新神兵上下行对比；
  7. **六块玄岳古碑与归墟古坛三结局（`trigger_ending`）**：切磋胜出饶命赠碑与决斗双路 `dedup_key` 集碑，按 `morals` 三分域开启正道 / 入魔 / 自在三条终局对决，落盘 `completedEndings` 并展示纯文字终局书卷与 **11 档纯武侠评语**，支持通关后「继续游历江湖」；
  8. **终盘满档 `WXM1 <= 3,000` 压缩与自动化平衡门禁**：`encodeSaveCode` 剥离静态传闻文本并在读档时由 `reconcileStateWithRegistry` 无损回填；新增 `scripts/check-balance.mjs`（`pnpm content:balance-check`）固化 `Gate-M4..M6`（514 场确定性对阵、7 派 DPS 极差 `<= ±18%`、0 平局 0 异常）并接入 `.github/workflows/deploy.yml`。
- **手机端 4 底栏全功能大白话 UI 与理性包体预算**：在严守 0 图形 / 0 Emoji / 4 底栏 / `360×780 @ 17px/21px` 零横溢前提下落地全部 6 处 `v1.0.0` 纯文字交互（含探索态 4 类高危短指令 400ms 拦截、`92px` 双行对战顶栏最多 2 枚状态短标、全仓统一「臂力」），并升级 `scripts/check-pwa-artifacts.mjs`（代码包 `< 180 KiB`、44 节点外置世界包 `<= 256 KiB`、`6/6` Workbox `sha256` SRI、`zod_leaks = 0`、`dist-cap` 严格 `0 sw.js`）。

### Changed

- 同步将根及 4 个子包共 5 份 `package.json` 升版至 `"1.0.0"`，与 `ENGINE_VERSION = '1.0.0'` 及产物体内 `__APP_VERSION__ = "1.0.0"` 保持单一真源一致；升级 `.github/workflows/deploy.yml` 在云端 CI 强制串联执行 `content:lint`、`content:build`、`content:balance-check`、4 包 `typecheck`、`lint`、`test`、`cleanroom`、`zero-graphics`、`build:pwa + check-pwa-artifacts --pwa` 与 `build:cap + check-pwa-artifacts --cap`。

## [0.2.0] - 2026-12-30

### Added

- **完整 12 节点「安平古镇」纯武侠世界（`wuxia-world`）**：扩建 14 列全角 12 节点古镇地图（自家小院、西街、东街、武馆、集市、客栈、铁铺、药铺、书院、县衙、南郊河畔、北郊土路）与 15 位常驻人物，补齐 `基本刀法 / 基本杖法 / 基本鞭法` 共 8 门基础功；新增日常义工（扫地/挑水/劈柴）与南郊垂钓（`random_branch` + 确定性 `virtualTimeSec` 冷却）、3 条可交叉乱序收尾的连环奇遇（糖葫芦换老花镜→细织青绸劲装、鲜猪肉→精钢厚背刀、15 尾青鲤→秋水青锋剑）、NPC 抽屉商店买入（`×1 / ×5`）与 7 折当铺（`当1 / 全当`，自动屏蔽已装备与任务信物），同步保留老档 5 个核心 ID 并以 `reconcileStateWithRegistry()` 5 面读档自愈，确保 `v0.1.2` 旧档与 `WXM1` 100% 零毁档无缝衔接。
- **一键自动配招与托管自动战斗（`AUTO_EQUIP_BEST` / `COMBAT_AUTO_TURN`）**：武学页新增「自动配招」（智能装配已学最强拳脚/兵刃/轻功/招架/内功并在持械无对应兵刃功法时给出提示）；战斗底栏新增首行「自动」一键托管与单行「暂停手操」，内建零作弊视角、多段绝招保底蓝预算、临时 `fpPlusOverride`（零污染持久加力）及切后台/切页签/危血软暂停全生命周期熔断。
- **高境/碾压对手「境界迷雾」**：新增纯函数 `resolvePerceivedNpcRealm`，按「5 境代差 ∪ 碾压战力比（带 `realmGap >= 2` 平民防误判与卸械眼界保底）」将远超自身的对手在房间列表、NPC 抽屉与战斗顶栏遮蔽为「看不透深浅 / 不可估量」（零混淆 50 阶称号 `#47 深藏不露 / #48 深不可测`），并对强敌生死决斗挂 400ms 二次确认警示，切磋保持零弹窗自由试手。
- **秒级可见挂机潜能 + 真实时间计岁与高境驻颜**：解耦挂机基础产出（`360/120/24`）并在主面板提供 1 秒纯只读内存潜能预览（0 `step()`、0 IndexedDB 写风暴）；真实时间以「1 周 = 100 岁（`6,048 秒/+1 岁`）」`$O(1)$` 进位计岁，武学境界提升可平滑减缓衰老，达 `r >= 43`（超凡入圣）锁死青春容貌（`22 + (49 - r)` 岁，貌若青春、驻颜不老）。
- **多目标内容编译与外置世界包 CI 门禁**：新增 `content/bundles.yaml`（冻结 3 节点 `anping-demo` 回归夹具，独立编译 `wuxia-world.bundle.json`）与 Vite 外置插件 `virtual:wuxia-world-url`（零 Zod 泄露、落盘 `dist-pwa/content/wuxia-world.<hash12>.json` + `<link rel="preload">` + Workbox `4 MiB` `6/6` `sha256` SRI）；新增零依赖校验脚本 `scripts/check-pwa-artifacts.mjs` 并接入 `.github/workflows/deploy.yml` 强制门禁。

### Changed

- **全 6 屏 UI 与引擎日志大白话化改造**：全面清除「打坐冲关 / 蓄力冲关 / 激发槽位 / 潜能凝气 / 束脩 / 卷宗 / 周天运转」等晦涩黑话，统一为「打坐修内 / 一键恢复 / 当前装配 / 学费 / 道德 / 临时存放 / 自动存档 / 挂机收益 / 免费自练 / 潜能速练」；探索页顶部新增纯数据驱动的 1 行「下一步建议」，武学页无功不显倍率切换并支持直达房内师长学武，同步重写 5 卡片大白话「江湖指南（帮助）」与按级一次性学费（`tuition_mode: per_level`），并将 `ENGINE_VERSION` 与全部 5 份 `package.json` 同步升至 `0.2.0`。

## [0.1.2] - 2026-12-29

### Added

- **全天候持续周天心法挂机（不限时长 · 不增年岁）**：按本地系统时间持续积累通用 `潜能 / 经验 / 银两`（`offline_cap_sec: 0` 不设时长封顶，内建 10 年安全整数防溢出守卫与冻结年岁），支持门派内功心法（`SkillDef.idle_rate_bonus`，如《归元吐纳功》`+19%` 起步）与《读书识字》悟性叠加提速至 `2.15x`（银两不乘防通胀）；采用模 `3600` 独立三元定点余数，每次操作/开面板/切回静默核算零丢秒不刷屏，带防切心法回溯与战中静默延后护栏。
- **纯文字「江湖指南（帮助）」**：融入现有 `更多` 覆盖页（零第 5 底栏、零图形），5 段人话随时查阅资粮与内伤、持续周天挂机、修炼休整分工、切磋与决斗、存档与更新说明。
- **纯文字「版本与检查更新」按钮**：融入 `更多 → 系统设置` 底部，内置模块级 `controllerchange` 会话锁存器，一键检查新版并手动「立即切换」，绝不自动刷新打断战斗。
- **一键整备与应急通用增强**：新增 `AUTO_RECOVER`（一键调息全复血内）、三态 `MEDITATE_FP`（安全无伤默认 `0` 潜能 `breakthrough` / 永免潜 `refill` / 险地不增岁 `condense`）与 `STUDY_POT_SKILL`（条件未齐时以通用潜能研习招式），`stepBatch` 升级单次克隆紧循环并支持「一键学满 / 直冲上限」。

### Changed

- **快节奏战斗命中与无损切磋**：`computeKfPower` 补低阶线性底数，废除两段 `50%×50%` 乘法门改为单骰三态 `10:3:2` + 招架 `25%` 卸力余震（严格 `0` 内伤、永不触发定身），新手强盗战从 20+ 合收敛至 5–8 合；切磋（`spar`）开战记 `preSpar` 快照并在 4 个退战出口精确复原，切磋收手 100% 必成且禁误耗伤药；单绝招首行直出、首学/穿剑自动激发空槽、战败还阳满外伤气血。
- **第一性原理纯武侠收口与 6 屏极简减法**：从 `naming.yaml` 移除茅山天师道与万兽山庄，保留原版 6 大传统纯武侠门派与八卦男/花间女传统门规及逍遥散人；彻底砍除饱食/饮水生存消耗与界面噪音（`SaveEnvelope v1` 静默保留字段 100% 兼容旧档与 `WXM1`），老水井转为纯风物传闻、肉包/清水转为脱战补给；回归原版 `0` 潜能 `演武练功` 与 `打坐冲关`；`[休整]` 抽屉瘦身至 2–3 行、创角页显式区分「【自动卷宗】」与「（定格）」并同步将 `ENGINE_VERSION` 升至 `'0.1.2'`。

### Fixed

- 修复低根骨初学心法（`maxfp < 5`）单步打坐时 `syncPlayerDerivedCaps` 误截断 `fp` 导致原地踏步催老的 BUG（`W1-D1-01`），以及 `effects.ts` 正向 `fp` 补给越顶至 `2*maxfp` 漏洞。
- 优化 `apps/mobile-web/vite.config.ts` 纯 SSR Hydration 裁剪并增加 `react-dom@19.3.1` 版本与精确匹配数强断言，完整保留 React `ClassComponent / ErrorBoundary / Suspense / Offscreen` 的同时将 `dist-pwa/assets` GNU `gzip -9` 压至 `152,301 B`（`< 150 KiB`）。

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
