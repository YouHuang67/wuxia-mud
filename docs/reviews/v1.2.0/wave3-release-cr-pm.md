# `wuxia-mud` `v1.2.0` 全生命周期需求对齐、发布文档与验收台账终审报告（CR-3 · PM）

- **审查角色**：`req-align-auditor`（全周期独立需求对齐与 PM 总控；严格只读源码/YAML/测试，仅撰写本终审报告）
- **审查对象**：`v120-release-mgr` 交付的 `v1.2.0` Wave 3 发布候选态（`#1369`，分支 `feat/v1.2.0-living-jianghu-social-system`，`/ws` 任务 `20270103_v120_release_screenshots_and_verify` `pending_review`，严格止步于 `git commit / merge / tag / push` 前）
- **依据基准**：用户原始 4 轮核心诉求、[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（Spec v1.2）、[v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md)（Tables A–H）、[v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md)（`LAW-120-01..06`、`DEC-120-01..09`）
- **终审签收结论**：**`RELEASE-SIGN-OFF: PASS (P0=0, P1=0, P2=1)`**（全生命周期需求 100% 闭环零漂移，文档与实测指标逐字节吻合，正式放行合入 `main`、打 `v1.2.0` tag、推送发版并执行线上 `6/6` SRI 验真！）

---

## 一、全生命周期需求闭环核验（用户 4 轮原始诉求 + `LAW-120-01..06` + `DEC-120-01..09`）

| 维度 | 核心需求 / 铁律 | 终态实盘落地与一手验真证据 | 判定 |
| :--- | :--- | :--- | :-: |
| **用户诉求 1** | 切磋/决斗开战、中途、结束全有风格化台词，告别重复单调 | `13` 声线 + `22` 名宿跨组锚卡覆写 + `400` 规则 + `13×6 = 78` 零破测多变体结算，合计 **`2,856` 条模板**（含结算 `2,934` 条文本）；`mix32` + `_br` 零 PRNG 防重环，Shot 1~7 实拍验证开战/战中/抉择/结算全链路自然鲜活 | **PASS** |
| **用户诉求 2** | 依身份关系、等级年龄、性别道德针对性反应且不违和 | 10 级关系栈 + 防卸装 `playerTrueRealm` + 4 档外貌龄/真驻颜双锁 + 三态性别 + 四档道德 + 9 极性二维称谓表 + `bty_r_zhemei` 性别年龄守卫；`L3A = 9,945` 实景 0 `Red-01..15`、`L3B = 2,856` 全 19 阶段穷举 0 违规、`E4` 22 名宿跨组一致性 0 冲突 | **PASS** |
| **用户诉求 3** | 高境界驻颜与深不可测/返璞归真令低眼界误判，产生自信->震惊->不可置信反差 | 对称主观眼界（`blindGap >= 5`、`r >= 47..49` 敛息三境、`apparentAge <= 34 && ageDelta >= 12` 真驻颜）+ 未识破低眼界称谓降回肉眼视龄防「怪胎年纪轻轻」；Shot 2 & 3 实拍完整呈现 Act 1 轻敌 -> Act 2 惊变破功 -> Act 3 抉择求饶 | **PASS** |
| **用户诉求 4** | 升格 `1.2.0` 大版本：NPC 间建立英雄坛式关联 + 破解「首次震惊 vs 复战不失忆」+ 全程独立把关 | 四大圈层 `63+24` 社会图谱 + `12` 显式边（含安平/归墟双身 `E6_ALIAS_OF`）+ `20` 项零幽灵事迹实时投影；稀疏 20-bit `NpcRuntimeOverride.m` 驱动四层可持续扮猪吃虎（同境排面 + 5 类 `LEAP_*` 再震惊 + `fame_epiphany` 闻名未识面 + 24+4 正邪活水池）；Shot 3/4/5/6/8 全景实拍验证；全流程 3 轮独立 CR 闭环 | **PASS** |
| **`LAW-120-01..03`** | 0~1h/天轻松无负担、纯正传统武侠洁净室、零图形零 Emoji 零新色值 | 0 好感度条、战内台词 `+0` 阻塞拍、`isMidSpar` 零闪屏、战外 `0` 新增按钮/弹窗/DOM 盒、进房日常静默率 `>= 80%`、`0` 心法/周天/现代仙侠词、`0` 图形、`0` Emoji、三主题复用真实变量（Shot 4/5/8 高清实拍目检通过） | **PASS** |
| **`LAW-120-04..06`** | 0 PRNG 漂移、0 公开 API 混淆/兜底退化、Spec v1.2 包体预算、老档兼容与 5 层自动机检 | `inhales = 79`（`786/0/0 + M5F 92/0/0`）0 漂移；`code_gzip9 = 189,610 B <= 190,500 B < 192,512 B`、`world_gzip9 = 211,651 B (206.69 KiB <= 220 KiB < 256 KiB)`、`sw_sri = 6/6`、`zod_leaks = 0`；`SaveEnvelope v1` 兼容 `v1.1.6` 老档（Shot 8 实拍验真）；`check:social-banter` 挂入 `deploy.yml` | **PASS** |

---

## 二、版本升格、禁改红线、文档逐字核对与 `/ws` 终检（100% 一手实盘核验）

1. **十进制升格 `1.1.6 -> 1.2.0` 与禁改区守恒**：
   - `5` 份 `package.json`（根 / `content-schema` / `engine` / `cli-runner` / `mobile-web`）均准确升为 `"version": "1.2.0"`；
   - `packages/engine/src/save.ts`：`ENGINE_VERSION = '1.2.0'`、`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变；
   - 既有 `63` 份单测仅按 Spec §6.2 更新指定 `3` 行版本断言（`save.test.ts:L131`、`v020-auto-shop-age-reconcile.test.ts:L97`、`v100-full-hero-systems.test.ts:L878`），其余 `0` 修改；
   - 禁改区（`apps/mobile-web/vite.config.ts`、`pnpm-lock.yaml`、`content/core/**`、`content/packs/anping_demo/**`、`apps/cli-runner/src/**`）`git diff` 严格 `0` 字节；
   - `packages/content-schema/dist/anping-demo.bundle.json` SHA-256 恒为 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0 diff`）。
2. **五份发布与架构文档逐字核对**：
   - [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)：顶部新增 `## [1.2.0] - 2027-01-03`，实测 **`CHANGELOG_DELETED_LINES = 0`**（历史旧行零删改），全部指标（`2,856` 模板 / `189,610 B` / `211,651 B` / `66/66` / `406/406` / `inhales=79` / `5.15s`）与实盘 100% 吻合；
   - [README.md](file:///D:/projects/wuxia-mud/README.md)：当前版本已更新为 `v1.2.0`，核心特性、仓库结构、门禁命令（含 `check:social-banter`）与指标口径准确一致；
   - [docs/DEVELOPMENT.md](file:///D:/projects/wuxia-mud/docs/DEVELOPMENT.md)：完整准确记录 `social.ts` / `banter.ts`、6 份隔离 YAML 分片、CQRS 纯只读边界、`check:social-banter` 5 层机检、Spec v1.2 `MAX_CODE_GZIP_BYTES = 188 KiB (192,512 B)` 与 `world_gzip9 <= 220 KiB < 256 KiB` 策略及 13 项发版门禁；
   - [docs/plans/v1.2.0/v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md)：已推进至 `WAVE 3 CR-3 IN REVIEW`，Wave 0~2 封存记录（`81/81 -> 82/82 -> 83/83`）、Wave 3 实测账本与 CR-3 三方签字位完整准确；
   - [docs/reviews/v1.2.0/v120-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/v120-acceptance-report.md)：13 项 WSL 门禁、双构建逐文件 SHA-256、老档追溯苏醒、8 帧高清实拍验收与免清档回滚预案均与一手复测完全一致。
3. **双构建产物、WSL 核心门禁、关键实拍与 `/ws` 独立复验**：
   - 双构建 `dist-pwa` vs `dist-cap`：JS（`E8CBCE0989193DB6...`）、CSS（`EC5C2A9B21FAB849...`）、World（`6A33C3FE0097A70D...`）100% 字节一致；`"1.2.0"` 出现 `2` 次、`"1.1.6"` 出现 `0` 次、`.vs-bar` `0` 处；
   - 独立复跑 WSL 核心门禁全部 `exit=0`：
     - `check:pwa-artifacts -- --all`：`code_gzip9 = 189,610 B < 192,512 B`（`css=4,604 B`, `js=185,006 B`）、`world_gzip9 = 211,651 B <= 262,144 B`、`sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5 files / 0 sw_files`；
     - 非 seed `check:social-banter`（`6.24 s`）：`[V120-GATE-OK] mode=full; L1=63+24+2/12ties/20deeds/10hubs OK; L2=1460 (0 ghost); L3A=9945 (0 Red-01..15); L3B=2856 templates/19 stages; L4=407 real bouts (0 PRNG drift)`；
     - `content:balance-check`：`duel·classic_free vs 明心禅师: inhales = 79`、`Gate-M6 786/0/0`、`Gate-M5F 92/0/0`、`[BALANCE-GATE-OK]`；
   - 关键实拍 `high` 分辨率抽核（`v120-4` / `v120-5` / `v120-8`）：Shot 4 顶卡 `无与伦比`（`r=47`）属 Spec v1.2 §3.1/§4.1 定义的「敛息返璞三境（`r=47..49`）」，周教头赞「今竟成返璞宗师」完全符合 `LEAP_REALM_TOP` 规格口径；Shot 5 墨夜寒玉山门进房闲言 + 抽屉行内 `--ink2` 敬服尾缀零溢出；Shot 8 `v1.1.6` 老档归墟苏醒去过时句且保留全部 3 项原选项；协调者目录 8/8 PNG 完整存在且尺寸匹配；
   - 仓库卫生与 `/ws`：全部 `70` 份变更/新增文件实扫 **`0 BOM / 0 CRLF / 0 Emoji`**，零临时脚本污染；`/ws` 已达成 `83` 份历史任务 `sealed` + Wave 3 `pending_review`，`ws.py doctor` = `0 errors, 0 warnings`，`BOARD.md is in sync`。

---

## 三、非阻断观察项（P2，1 项，不阻断发版）

- **`W3-PM-P2-01`（`v120-control-ledger.md` 第二节历史快照表）**：第二节「规划、调研、Spec CR 与固化产物归档」表格最后 4 行仍保留 Phase 0 时的历史状态标注（`R1 ADDRESSED -> R2` / `IN R2 REVIEW`），而第四节流水表已准确标为 `2/2 PASS (#1297/#1298)`；属于纯历史归档展示措辞，可在 Wave 3 终签封存归档时顺手同步为 `DONE (2/2 PASS)`，不影响发布准确性。

---

**Wave 3 发布终审最终签字**：**`RELEASE-SIGN-OFF: PASS (P0=0, P1=0, P2=1)`**（需求对齐、版本升格、文档一致性、门禁实测与 `/ws` 交付全量闭环，正式放行 `v1.2.0` 合入发布！）
