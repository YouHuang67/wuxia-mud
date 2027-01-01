# `wuxia-mud` `v1.1.0` 全量进展与缺陷闭环台账

- **正式发版号**：`v1.1.0`（分支 `feat/v1.0.11-ui-combat-learn-fixes`）
- **台账总控**：`pm-v1011-director`（独占维护，零源码/测试修改）
- **关联文档**：需求规格基线 `docs/reviews/v1.0.11/v1011-requirements-spec.md`、Wave 1 审查 `docs/reviews/v1.0.11/cr-{domain,engineering}-wave1.md`、Wave 2 Round 1 交叉 CR `docs/reviews/v1.1.0/cr-{domain,engineering,adversarial}-wave2-web-r1.md`、Wave 2.5 Round 1 交叉 CR `docs/reviews/v1.1.0/cr-{domain,engineering,adversarial}-wave25-r1.md`、Round 2 终审报告 `docs/reviews/v1.1.0/cr-{domain,engineering,adversarial}-r2-final.md`

---

## 一、全局波次进展与硬红线总览

| 波次 / 阶段 | `/ws` 任务 ID | 责任人 | 当前状态 | 关键量化指标 / 阻塞点 | 四方签字 |
| --- | --- | --- | --- | --- | --- |
| Wave 1（引擎支柱 1） | `20270101_v1011_engine_batch_and_combat_fixes` | `engine-v1011-dev` | **已封存（60/60 Sealed `0444`）** | `code_gzip9 = 184,166 B`（`+154 B` 余量），`48/48` 文件 `279/279` 用例，`610/610` 平衡 | `cr-domain` PASS (`#854`) / `pm` PASS (`#856`) / `cr-eng` PASS (`#857`) |
| Wave 2（前端支柱 2/3/4 + `#861` + `#866` 16 项） | `20270101_v1011_ui_stability_and_combat_sync` | `ui-v1011-dev` | **R2 合流终验中（`#899` 已冻结并 `/ws handoff`，`ws.py doctor` 0 错 0 警）** | R1 检出的 **`2×P0 + 7×P1 + 4×P2 + TEST-GAP-01..06 + WEB-SLIM-01`** 全量修复；`mobile-web` **19/19 文件 103/103 用例**全绿；5/5 态 `360×780@2x` 重拍截图目检全 PASS；`VIEWPORT_SMOKE_OK` | **`pm` R2 PASS (P0=0, P1=0, P2=0)** / `cr-domain` (`#902`)、`cr-eng` (`#903`)、`pm-checker` (`#904`) R2 终审中 |
| Wave 2.5（`#868` 引擎 10 项 + `#869` 内容 9 项 + 引擎瘦身） | `20270101_v110_deep_bugfix_and_engine_slim` | `engine-content-v110-dev` | **R2 合流终验中（`#900` 已冻结并 `/ws handoff`，`rev=5`）** | `#868` 10/10 + `#869` 9/9（`CNT-P2-1` 冻结跳过）+ R1 **`1×P1 + 5×P2`** 全量收口；引擎 `23/23` (`168/168`)、Schema `5/5` (`30/30`)、CLI `3/3` (`7/7`)、平衡 `610/0/0`；独立引擎 `terser-min gz9 = 80,384 B`（`-2,876 B`） | **`pm` R2 PASS (P0=0, P1=0, P2=0)** / `cr-domain` (`#902`)、`cr-eng` (`#903`)、`pm-checker` (`#904`) R2 终审中 |
| 全量合流硬红线与发版准入 | 待四方 R2 齐签后 `/ws seal` | `coordinator` / `release-v101-mgr` | **PM 终验 PASS，待三方 R2 签字合流封存** | 合流 `code_gzip9 = 184,109 B < 184,320 B`（`+211 B` 余量；JS `179,923 B` + CSS `4,186 B`）、`world_gzip9 = 105,761 B <= 262,144 B`、`sw_sri = 6/6`、`zod_leaks = 0`、`[CAP-ARTIFACTS-OK]`、`anping-demo` SHA-256 0 变、57 变更代码/内容文件 0 卫生违例、全仓 `50/50` 文件 `308/308` 用例全绿 | **`pm` R2 终验 PASS** / 待 `cr-domain`、`cr-eng`、`pm-checker` 齐签 |

---

## 二、Wave 1 台账（已封存 `60/60` Sealed）

| 编号 | 缺陷 / 需求摘要 | 状态 | 关闭证据（文件 / 行号 / 测试 / 签字） |
| --- | --- | --- | --- |
| `P1-01..05` | 真「学满/升1级/打坐修内/研读秘籍」（按级外提热循环 + 零分配 PRNG + `1_500_000` 保险丝 + `STUDY_MANUAL mode` + `BATCH_CAP_NOTICE` 防静默） | **CLOSED** | `prng.ts:43-85`, `cultivation.ts:20-199,1182-1222`, `batch.ts:27,377-552`, `protocol-types.ts:224`; `v1011-batch-and-combat-accuracy.test.ts` (11/11); 三方 PASS (`#854`/`#856`/`#857`) |
| `P1-06..11` | `buildEnergyPlusCycle` 不错显 0、`isFirstStrike` 精确 3 合、敌自损血入战报、回内药动态尾注、`auto.ts` 重内伤 `fullHp` 停机、多段全招架文案、`selectRestMenuPreview(liveOverrides)`、`canBuyFive`、`resolveCombatEffectivePlayerProfile` 导出 | **CLOSED** | `queries.ts:461-464,864-876,1513-1518`, `combat.ts:1946-1988,2101,2942-2960`, `auto.ts:354,371`; `v1011-batch-and-combat-accuracy.test.ts`; 三方 PASS (`#854`/`#856`/`#857`) |

---

## 三、Wave 2 前端台账（`#874` + `#899` R2 冻结：支柱 2/3/4 + `#861` + `#866` 16 项 + 5 态重拍截图）

### 3.1 支柱 2（学武防乱跳与全局交互稳态 `P2-01..P2-10`）
| 编号 | 需求 / 缺陷摘要 | 代码实现位置 | 单测 / 截图证据 | PM R2 终验 | 最终关闭证据 |
| --- | --- | --- | --- | --- | --- |
| `P2-01` | NPC 学武固定单列 `.rs-ls > .rcr` + 提示下移 + 删 `.npc-sk` + 去硬编码 `maxSteps` | `ContextQuickTextRow.tsx:511,574-617`; `PureTextOverlaySheet.tsx:354,463,476`; `tokens.css` | `v110-ui-stability-and-continuous-spar.test.tsx:60-83`; 重拍 `v110-1` 截图 PASS | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P2-02` | 删 `studyManualBatch` 慢循环改引擎直出 `STUDY_MANUAL mode` | `gameStore.ts`（已删）; `PureTextOverlaySheet.tsx:525-531`; `update-check.test.tsx` | `v110-ui-stability-and-continuous-spar.test.tsx:194,230-237` | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P2-03` | `.osh` 切页 `scrollTop=0` + 清 `localNotice`/`exportedCode`/`showImportPanel` + 吸顶 `.osh-hd` + `.sk-a` `min-height: 44px` | `PureTextOverlaySheet.tsx:153-164,453-480,855-866`; `tokens.css:158-160,213,221` | `v110` 测试 `:104,123-124,135-142`; 重拍 `v110-5` 截图 PASS | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P2-04` | `TwoStepConfirmPrompt` 安全项 `0ms` 与高危项双 `400ms` 共存 | `TwoStepConfirmPrompt.tsx:65-80,141-154` | `v110-ui-stability-and-continuous-spar.test.tsx:167-191` | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P2-05` | 休整抽屉不强收 + `selectRestMenuPreview(..., liveOverrides)` | `ContextQuickTextRow.tsx:415,860` | `v011`/`v102`/`v108` + `v110` 回归 | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P2-06` | 当铺 `全当` 置 `当1` 左侧防右移 | `ContextQuickTextRow.tsx:742-753` | `v110-ui-stability-and-continuous-spar.test.tsx:222-227` | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P2-07` | 商店 `×5` 原位灰显消费 `canBuyFive` 不卸载 | `ContextQuickTextRow.tsx:712-718` | `v110-ui-stability-and-continuous-spar.test.tsx:216-220` | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P2-08` | 战中禁用 `吸气`/`逃跑` 改 `ad:` 点即提示 + 终拍 `post_combat_choice` 走 `combat-finishing-deck` + `收手复原` | `ContextQuickTextRow.tsx:192,255,267,383` | `v110` 测试 `:355-366`; 重拍 `v110-3` 底栏完整露出 | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P2-09` | 手机返回键「更多」子页先退回 `'more'` + history 清理 + 未配门派招式轻提示卡（无 `equipped-skill-slots` testId） | `App.tsx:88-91`; `AppViewportShell.tsx:32-98`; `PureTextOverlaySheet.tsx:397` | `v110` 测试 `:126-132,144-152,1056-1068,1182-1192`; 重拍 `v110-5` 顶见轻提示卡 | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P2-10` (`#861`) | 门派武功师父在场全 3 分支直出 `请教` + 离房/受阻补 `请教：` 回退 + 仅 `已追平` 加 `自练：` + `[已装配]` `nowrap` | `PureTextOverlaySheet.tsx:418,460-462` | `v110` 测试 `:108-124,1009-1054`（全 4 分支实测）+ 重拍 `v110-5` 同框实证 `初雪十三式` + `[已装配]` + `自练：已追平` + `请教` | **PM-R2-PASS** | `PM-W2-P1-02` & `ADV-W2-P1-04` 已闭环 |

### 3.2 支柱 3（战斗信息对称性与全端视觉语法统一 `P3-01..P3-11`）
| 编号 | 需求 / 缺陷摘要 | 代码实现位置 | 单测 / 截图证据 | PM R2 终验 | 最终关闭证据 |
| --- | --- | --- | --- | --- | --- |
| `P3-01` | `[我] 你 <我方境界>` vs `[敌] <敌名> <敌方境界>` 首行对称（删我方裸武功名） | `PureTextStatusHeader.tsx:218-238` | `v110` 测试 `:322-328`; 重拍 `v110-2`, `v110-3` 截图 PASS | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P3-02` | `停手` 统一 `定身`（同步 3 处旧断言） | `PureTextStatusHeader.tsx:33,43,81`; `ContextQuickTextRow.tsx:271` | `v110` 测试 `:347-352`; 重拍 `v110-3` 截图（`定身 2合 · 无法出招`） | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P3-03` | 绝招 `自定N合` / `免合` 去暗号化 | `ContextQuickTextRow.tsx:107` | `v110` 测试 `:333-336`; 重拍 `v110-3` 截图（`20内·自定1合`） | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P3-04` | `bar()` `679/680 -> 99%`、`5/0 -> 100%`、双卡 `内伤(满X)` 紧凑数 | `PureTextStatusHeader.tsx:162,183,236` | `v110` 测试 `:330-331,340-346`; 重拍 `v110-3` 截图 | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P3-05` | `0` 血显 `已落败` + `injNode <= 60%` 琥珀色同步血条 | `PureTextStatusHeader.tsx:148-151` | `v110` 测试 `:332,369-375`; 重拍 `v110-3` 截图（53% 琥珀、99% 灰） | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P3-06` | 非多拍 `combat_turn` 透传 `blk.frameSnapshot` | `gameStore.ts:1160` | `v110` 测试 `:1113-1125`（`TEST-GAP-05` 平衡吸气单拍快照实测） | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P3-07` | `pMeta.enemyRealm` 冻结防剧透 + 播放中 `combat_help` 读 `pFrame` | `gameStore.ts:1153-1156`; `PureTextStatusHeader.tsx:129-134`; `ContextQuickTextRow.tsx:271` | `v110` 测试 `:1121-1134`（`TEST-GAP-05` 播拍期 `pMeta.enemyRealm` & `combat_help` 读 `pFrame` 实测） | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P3-08` | 创角页敏捷 `命中·先手` -> `命中·脱战` | `CharacterCreateView.tsx:31` | `v110` 测试 `:244-245` | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P3-09` | 武学页 `学识` -> `学识与被动` | `PureTextOverlaySheet.tsx:488` | `v110` 测试 `:106`; 重拍 `v110-5` 截图 PASS | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P3-10` | 战报回放页标题 `resolveCombatNpc` 兼容动态悬赏 | `PureTextOverlaySheet.tsx:179` | `v110` 测试 `:1136-1139`（`TEST-GAP-05` `对阵${activeB.targetName}` 实测） | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P3-11` | 中毒左彩边按 `spans[0]?.kind === 'damage'` 区分敌我 | `TextBlockView.tsx:140` | `v110` 测试 `:377-395` | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |

### 3.3 支柱 4（自动化「连续切磋 / 连磋」）
| 编号 | 核验项 | 代码实现位置 | 单测 / 截图证据 | PM R2 终验 | 最终关闭证据 |
| --- | --- | --- | --- | --- | --- |
| `P4-01` | 纯运行态 `ContinuousSparRun`（0 存档变更）+ 真实 `START_COMBAT(spar)` + `autoCombatActive` AI | `gameStore.ts:125-138,542-588,1309-1322` | `v110` 测试 `:403-574,866-962` | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P4-02` | NPC 抽屉独立 `连磋` 开关 + 单行 `3/5/10/20场`（不改 `切磋(不掉血)`） | `ContextQuickTextRow.tsx:769-826` | `v110` 测试 `:448-460`; 重拍 `v110-1` 截图 PASS | **PM-R2-PASS** | PM 终验闭环，待三方 R2 签字 |
| `P4-03` | 顶栏 `连磋k/N·第M合` + 3 态恒高 44px 底栏 `停止连磋`（含 `平Z`）+ 场间隐底 Tab（`450/500/600ms`） | `PureTextStatusHeader.tsx:196-198`; `ContextQuickTextRow.tsx:185-233`; `App.tsx:83` | `v110` 测试 `:466-484,911-927`; 重拍 `v110-2` 截图 PASS | **PM-R2-PASS** | `PM-W2-P2-02` 已闭环 |
| `P4-04` | `COMBAT_ENDED` 且 `settleWallIdleOnState` 前精准增量记账（含首合敌先手秒杀）+ 累计战报（含武功突破） | `gameStore.ts:542-560,975-995` | `v110` 测试 `:486-491,929-988`; 重拍 `v110-4` 截图 PASS | **PM-R2-PASS** | `CR-DOM-W2-P2-02` / `W2-ENG-P1-01` 已闭环 |
| `P4-05` | 9 类智能自动停机与防呆（首次胜师 `flag_grad_cur` / 完赛 / 手动 / 切房保战报 / NPC 离场 / 自动异常 / 切浮层 / 切后台 / 多标签 / 切档卸载） | `gameStore.ts:542-584,705-718,954-956,1170,1181,1307,1327,1338`; `App.tsx:52-62` | `v110` 测试 `:493-569,911-962`（默认 `'beat'` + 切房 + 无参 `stopAutoCombat` 全覆盖） | **PM-R2-PASS** | `ADV-W2-P1-03` 已闭环 |

### 3.4 `#866` Web 16 项深度 BUG 台账
| 编号 | 级别 | 缺陷摘要 | 代码修复位置 | 单测 / 实证 | PM R2 终验 | 最终关闭证据 |
| --- | --- | --- | --- | --- | --- | --- |
| `WEB-P0-1` | P0 | IDB 断连清缓存自愈重连 + `boot()` 隐私模式防白屏 + 写盘失败游玩态/浮层双可见告警 | `platform/storage.ts:160-199,250`; `gameStore.ts:656-672,1329` | `v110` 测试 `:578-586,719-775`（`TEST-GAP-01` 真实 DOM + `InvalidStateError` 自愈） | **PM-R2-PASS** | `ADV-W2-P0-01` & `W2-ENG-P1-02` 已闭环 |
| `WEB-P0-2` | P0 | 主档损坏 + 备份高版本 `future_locked` 双防线加固 | `platform/storage.ts:226,316` | `v110` 测试 `:598-633` | **PM-R2-PASS** | PM 终验闭环 |
| `WEB-P0-3` | P0 | `pagehide`/`visibilitychange` 调 `flushPendingSaveNow()` + 同步刷 `pendingPrefs` + `abortIfStaleTab` 清防抖防覆写 | `App.tsx:56`; `gameStore.ts:676-686,710-716` | `v110` 测试 `:588-593,777-850`（`TEST-GAP-02` 真事件刷盘 + 防覆写） | **PM-R2-PASS** | `ADV-W2-P0-02` 已闭环 |
| `WEB-P0-4` | P0 | `activeSlotOp` 互斥（含 `returnToCreateScreen`）+ `saveChain` 串行 + 删当前槽先同步清态 | `gameStore.ts:641-650,1286-1302,1406-1428` | `v110` 测试 `:652-656,852-858` | **PM-R2-PASS** | `ADV-W2-P1-05` 已闭环 |
| `WEB-P1-1` | P1 | 单异常/高版本槽位在登录页展示 `entry-abnormal-saves` | `CharacterCreateView.tsx:219-220` | `v110` 测试 `:634-640` | **PM-R2-PASS** | PM 终验闭环 |
| `WEB-P1-2` | P1 | 连磋切后台/手动/切房停机保留累计战报不被覆写 | `App.tsx:54-55`; `gameStore.ts:542-560,954-956,1170,1181` | `v110` 测试 `:506-532,929-946` | **PM-R2-PASS** | `ADV-W2-P1-03` 已闭环 |
| `WEB-P1-3` | P1 | `PureTextScrollStage` 缩容(`clientHeight>0`)自动清 `isReviewing` + 切浮层恢复 `scrollTop` | `PureTextScrollStage.tsx:82-92`; `gameStore.ts:1036-1044` | `v110` 测试 `:658-689,1153-1180` | **PM-R2-PASS** | `ADV-W2-P1-05` 已闭环 |
| `WEB-P1-4` | P1 | 360px 探索顶栏 `.ht-t { flex: 0 0 auto }` + `.ht-l > span:first-child` 省略 + `连磋k/N·第M合` | `tokens.css:103-118`; `PureTextStatusHeader.tsx:197` | 重拍 `v110-1..5` 全 PASS | **PM-R2-PASS** | PM 终验闭环 |
| `WEB-P1-5` | P1 | `TextBlockView` `fmt()` 仅短片段 `<=14` 字套 `nowrap` 防溢屏 | `TextBlockView.tsx:126` | `v110` 测试 `:1141-1151`（`TEST-GAP-06`） | **PM-R2-PASS** | PM 终验闭环 |
| `WEB-P1-6` | P1 | 休整抽屉战外加力复用引擎 `buildEnergyPlusCycle` 4 档吸附 + `length <= 1` 隐藏 | `ContextQuickTextRow.tsx:3,529,866` | `v110` 测试 `:691-711` | **PM-R2-PASS** | `WEB-SLIM-01` 已闭环 |
| `WEB-P1-7` | P1 | JSON 导出延迟 1s `revokeObjectURL` + 导入 `>2MB` 预检 + `try/finally` 清 `value` | `platform/storage.ts:389`; `VersionUpdateBar.tsx:156-162` | `v110` 测试 `:1070-1087`（`TEST-GAP-06` `textSpy` 未被调用） | **PM-R2-PASS** | PM 终验闭环 |
| `WEB-P2-1` | P2 | 吸顶 `.ofb` 正常折行不单行截断 | `tokens.css:160`; `PureTextOverlaySheet.tsx:865` | 重拍 `v110-5` 截图 PASS | **PM-R2-PASS** | PM 终验闭环 |
| `WEB-P2-2` | P2 | 创角 `属性 80/80（满）` 不劈字 | `CharacterCreateView.tsx:241` | 代码与测试实证 | **PM-R2-PASS** | PM 终验闭环 |
| `WEB-P2-3` | P2 | 当铺 `当1` 与剑炉改兵名/兵种清确认框 + `canAction` 守卫 | `ContextQuickTextRow.tsx:651,657,677,753` | 代码实证 | **PM-R2-PASS** | PM 终验闭环 |
| `WEB-P2-4` | P2 | `切磋战后复原` / 仅 `已追平` 加 `自练：` / 损坏覆盖无尾随点 / 删档成功绿字 / 共享 `useOverlayBackLayer`（含登录指南 + 500ms 兜底） | `VersionUpdateBar.tsx:208`; `PureTextOverlaySheet.tsx:418,460`; `CharacterCreateView.tsx:71,186`; `AppViewportShell.tsx:32-98` | `v110` 测试 `:1056-1068,1182-1192` | **PM-R2-PASS** | `W2-ENG-P2-01` 已闭环 |
| `WEB-P2-5` | P2 | 三主题 AA 对比度 + 存档 `.sl-a > .ol-b` `min-width: 44px` + `map-exit` `disabledReason` | `tokens.css:12,55-56,283`; `PureTextOverlaySheet.tsx:685` | 代码实证 | **PM-R2-PASS** | PM 终验闭环 |

### 3.5 5 态 `360×780 @ 2x` 真机截图 Round 2 逐帧复检台账（`11:49:41..47` 全量重拍，5/5 PASS）
| 截图 | R2 目检结论 | 复检观察明细 |
| --- | --- | --- |
| `v110-1-npc-learn-fixed-and-spar-picker.png` | **R2 PASS** | `交谈 / 切磋(不掉血) / 连磋 / 决斗` 单行排齐；展开 `3场 / 5场 / 10场 / 20场` 44px 齐整无顶跳；学武单列 `.rcr` 等宽等高，`.qd-box` 改缩容后零回归。 |
| `v110-2-continuous-spar-active.png` | **R2 PASS** | `连磋1/5·第1合` 含 `快进 回放(1) 速度 慢 说明` 无截断；`[我] 你 青出于蓝` vs `[敌] 凌霜教习 青出于蓝` 对称；底栏单行 `停止连磋` 醒目。 |
| `v110-3-combat-stun-injured-symmetry.png` | **R2 PASS**（R1 P1 已彻底根治） | 顶栏双卡、`定身 2合 · 无法出招`、`679/680 99%`、53% 琥珀 `内伤(满400)`、`20内·自定1合` 均精准；**`战斗说明` 抽屉柔和缩容带滚动条，底部 3 绝招 + `跳过本合 / 吸气(禁用) / 自动` + `加力0 / 逃跑(禁用)` 两行 100% 完整露全无半像素裁切**。 |
| `v110-4-continuous-spar-summary.png` | **R2 PASS** | 累计战报 `连磋完成（周教头）：已完成 3/3 场 · 胜0 负3 · 经验+672 · 潜能+302` 清晰醒目，探索罗盘与底 Tab 正常恢复。 |
| `v110-5-skills-sticky-header-and-passive.png` | **R2 PASS**（R1 P1+P2 已彻底根治） | 吸顶 `.osh-hd` 反馈 `学武【初雪十三式】升至 86 级（+1 级）。`、轻提示卡 `其余槽位暂按基本功应敌`、**门派武功 `初雪十三式 86级 [剑法] [已装配]`（不劈字）+ `自练：已追平【基本剑法】（80级），请先升基本剑法` + 右侧 `请教`**、`基本功`、`学识与被动` 同框实证；**底部 `驻颜清心录 40级 · 进度 0/1681` 首行不折断，次行完整呈现 `需拜入【花间阁】；需拜【李清漪】为师` 零 `…` 截断**。 |

---

## 四、Wave 2.5 引擎 + 内容台账（`#900` R2 冻结 -> PM 终验全 PASS）

### 4.1 `#868` Engine 10 项真 BUG 台账
| 编号 | 级别 | 缺陷摘要 | 代码修复位置 | 单测 / 门禁证据 | PM R2 终验 | 最终关闭证据 |
| --- | --- | --- | --- | --- | --- | --- |
| `ENG-P0-1` | P0 | 决斗毒素同归于尽留存 `hp === 0` 僵尸态致下战 0 回合暴毙 | `combat.ts:2164,2889`; `save.ts:707-709`（R2 简化全相位 `hp <= 0 -> 1`） | `v110-deep-bugfixes.test.ts` P0-1（可杀/不可杀 + 全相位读档自愈） | **PM-R2-PASS** | `ADV-W25-P2-01` 已闭环 |
| `ENG-P1-1` | P1 | `hits === 0` 敌方负面绝招（`迷烟障目`）被敌 AI 与自动战斗 100% 跳过 | `combat.ts:1674-1683,1971-1982`; `auto.ts:419-437` | `v110-deep-bugfixes.test.ts` P1-1 + 平衡 `610/0/0` | **PM-R2-PASS** | PM 终验闭环 |
| `ENG-P1-2` | P1 | `upsertCombatStatus` 不按正负分桶致自增益反延长敌减益 | `combat.ts:602-617,815-845`; `effects.ts:315-329`（R2 补清状态极性过滤） | `v110-deep-bugfixes.test.ts` P1-2 + `:825-861`（清负面保留正增益） | **PM-R2-PASS** | `W25-ENG-P2-03` 已闭环 |
| `ENG-P1-3` | P1 | 升带 `hp_cap_bonus` 武学（`赤莲侠义录` 80+）未调 `applyFullHpGrowth` 造假内伤 | `stats.ts:350-358`; `cultivation.ts:176,184,704,710,760,763`; `effects.ts:578-580,719,735`; `combat.ts:497-518,999-1001`; `clock.ts:361-363` | `v110-deep-bugfixes.test.ts` P1-3 + `:426-475`（`STUDY_MANUAL` 无假内伤） | **PM-R2-PASS** | `ADV-W25-P2-02` 已闭环 |
| `ENG-P1-4` | P1 | `auto.ts` 决斗危急 3 漏洞（1 内力绕停机、2 点外伤浪吸气、低血烧血绝招） | `auto.ts:316-335,453-462` | `v110-deep-bugfixes.test.ts:477-539`（3 场景全覆盖） | **PM-R2-PASS** | PM 终验闭环 |
| `ENG-P1-5` | P1 | 悬赏目标脱装卸招压至 1/60 战力白嫖满额 15,000 两赏金（兼顾空手流派零误伤） | `stats.ts:360-400`; `bounty.ts:254-309`（R2 武器仅计已学且有效级 `>=` 最佳空手者） | `v110-deep-bugfixes.test.ts:541-634`（脱装拦截 + 空手揣神兵/重兵不误抬 `scaledAtk`） | **PM-R2-PASS** | `ADV-W25-P1-01` 已闭环 |
| `ENG-P1-6` | P1 | `驻颜清心录` 高境界 r=44..49 反显老 6 岁 + 结局年岁不一致 | `formulas.ts:345-349`; `queries.ts:977-981`; `ending.ts:138` | `v110-deep-bugfixes.test.ts:636-674`（`r=49 -> 22`、`r=30 -> 28` 双端一致） | **PM-R2-PASS** | PM 终验闭环 |
| `ENG-P1-7` | P1 | `selectSkillsTextList` 首槽 `break` 吞掉空手招架持兵刃降级警告 | `queries.ts:1124-1133` | `v110-deep-bugfixes.test.ts:676-693` | **PM-R2-PASS** | PM 终验闭环 |
| `ENG-P2-1` | P2 | `max_rounds_draw` 移至 `advanceRoundBookkeeping` 末尾完整回合后判平 | `combat.ts:2295-2313` | `v110-deep-bugfixes.test.ts:695-739`（第 200 合免合绝招不提前判平） | **PM-R2-PASS** | PM 终验闭环 |
| `ENG-P2-2` | P2 | `clock.ts` `offline_cap_sec > 0` 未触顶时不误印「离线不限时」且不留空括号 `（）` | `clock.ts:408-425`（R2 `metaPart` 判非空拼接） | `v110-deep-bugfixes.test.ts:741-763`（断言无 `离线不限时` 且无 `（）`） | **PM-R2-PASS** | `PM-W25-P2-02` 已闭环 |

### 4.2 `#869` Content 10 项台账（9 项执行 + 1 项明示冻结跳过）
| 编号 | 级别 | 缺陷摘要 | 代码修复位置 | 单测 / 门禁证据 | PM R2 终验 | 最终关闭证据 |
| --- | --- | --- | --- | --- | --- | --- |
| `CNT-P1-1` | P1 | 老仆陈伯 `recover_shenfa_scroll` 补 `not flag_p2_got_shenfa_scroll` 防无限刷卡包 | `pack2_sects/dialogues.yaml:468` | `v110-deep-bugfixes.test.ts:876-906` + `content:build` | **PM-R2-PASS** | PM 终验闭环 |
| `CNT-P1-2` | P1 | `go_fishing` 接受 `item_rod_frost_jade` + `rebuy_rod` 补排除（鱼竿定义迁至 `anping_town`） | `anping_town/items.yaml`; `anping_town/dialogues.yaml`; `pack3_jianghu_finale/items.yaml` | `v110-deep-bugfixes.test.ts:908-935` + `anping-demo` SHA-256 0 变 | **PM-R2-PASS** | PM 终验闭环 |
| `CNT-P1-3` | P1 | 花间双二师 `promote_su` / `promote_sang` 互斥防误清 `flag_grad_cur` | `pack3_jianghu_finale/dialogues_sects.yaml` | `v110-deep-bugfixes.test.ts` Content P1-3 + `v109-sect-graduation-and-transfer.test.ts` | **PM-R2-PASS** | PM 终验闭环 |
| `CNT-P1-4` | P1 | 六掌门夺碑决斗选项诚实标示风险并加 `requires_confirm: true` | `pack3_jianghu_finale/{dialogues_sects,patches}.yaml` | `v110-deep-bugfixes.test.ts` Content P1-4（6 掌门全覆盖） | **PM-R2-PASS** | PM 终验闭环 |
| `CNT-P1-5` | P1 | 删去 `promote_yu` 独有 `flag_p3_chilian_trial_done` 与其余五派对齐 | `pack3_jianghu_finale/dialogues_sects.yaml:731` | `v110-deep-bugfixes.test.ts:990-1003` + `pack3-finale-integration.test.ts` | **PM-R2-PASS** | PM 终验闭环 |
| `CNT-P2-1` | P2 | `content/core/basic-skills.yaml` 残留旧词（影响 `anping-demo`） | — | `#873` 明示跳过，`anping-demo.bundle.json` SHA-256 断言锁定 0 变化 | **WAIVED（`anping-demo` 字节冻结红线）** | 已由 `anping_town/patches.yaml` 覆盖 `wuxia-world` |
| `CNT-P2-2` | P2 | `close_peiyuan_self_used` 补 `requires_confirm` 提醒查「临时存放」 | `pack3_jianghu_finale/dialogues_sects.yaml` | `v110-deep-bugfixes.test.ts:1008-1013` | **PM-R2-PASS** | PM 终验闭环 |
| `CNT-P2-3` | P2 | 4 个交通枢纽描述/简述/`北境路碑` 同步补丁新增出口 | `pack2_sects/map_central_roads.yaml`, `anping_town/maps.yaml` | `v110-deep-bugfixes.test.ts:1015-1022` | **PM-R2-PASS** | PM 终验闭环 |
| `CNT-P2-4` | P2 | 3 绝招描述补齐自定/免合 + `act_xuanying_miyan.hit_bonus` 归 `0` | `pack2_sects/skills.yaml`, `pack3_jianghu_finale/skills.yaml` | `v110-deep-bugfixes.test.ts:1024-1028` | **PM-R2-PASS** | PM 终验闭环 |
| `CNT-P2-5` | P2 | `dlg_evil_ruffian` 改判 `not flag_got_wuguan_starter` + `tie_zhenyue` 对 `unknown` 称「侠客」 | `anping_town/dialogues.yaml:849`, `pack2_sects/dialogues.yaml` | `v110-deep-bugfixes.test.ts:1030-1065`（R2 修正为正反双测真实子串 `'领柄青钢长剑'`） | **PM-R2-PASS** | `PM-W25-P2-01` 已闭环 |

### 4.3 合流包体瘦身与全量 WSL 门禁实测（`#899` + `#900` 最终冻结态）
| 门禁 / 指标 | 基线（`#874` Wave 2 R1） | R2 最终合流实测（`#899` + `#900`） | 目标红线 | 状态 |
| --- | --- | --- | --- | --- |
| `code_gzip9`（合流引擎 + 前端） | `185,977 B`（超 `+1,657 B`） | **`184,109 B`**（JS `179,923 B` + CSS `4,186 B`，较基线净减 **`-1,868 B`**） | `< 184,320 B`（剩余 **`+211 B`** 余量） | **PASS** |
| 独立 `@wuxia/engine` 消费子集 `terser-min gz9` | `83,260 B` | **`80,384 B`**（净省 **`-2,876 B`**） | `<= 80,760 B` | **PASS** |
| `world_gzip9` | — | **`105,761 B`** | `<= 262,144 B` | **PASS** |
| `sw_sri` / `zod_leaks` / `cap` | — | **`6/6 sha256`** / **`0`** / **`[CAP-ARTIFACTS-OK] sw=0, files=5`** | `6/6` / `0` / PASS | **PASS** |
| `anping-demo.bundle.json` SHA-256 | 冻结基线 | **`bbe50409ecedd22a8b3374c32732b2bcd81912ed871b691e52cb15b646038cb6`（0 diff）** | 0 变化 | **PASS** |
| 全仓测试 / 平衡 / 视口 / 合规 / 卫生 | — | **`50/50` 文件 `308/308` 用例**（Schema `30` + Engine `168` + CLI `7` + Web `103`）· 平衡 **`610/0/0`** · `VIEWPORT_SMOKE_OK` · `cleanroom`/`zero-graphics` 0 违例 · 57 变更代码/内容文件 `0` 卫生违例 | 全绿 0 违例 | **PASS** |

---

## 五、Round 1 / Round 2 独立交叉 CR 新增发现与闭环追踪

### 5.1 Round 1 Wave 2 前端四方交叉 CR 合单缺陷表（去重汇总：`2×P0 + 7×P1 + 4×P2` -> **13/13 PM R2 CLOSED**）

| 发现 ID | 来源角色 | 轮次 | 级别 | 目标波次 | 问题与复现证据（文件:行号） | 状态 | 最终关闭证据（文件 / 行号 / 测试 / 复检签字） |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ADV-W2-P0-01` | `pm-checker` (`#882`) | R1 | **P0** | Wave 2 | 存盘失败告警游玩态不可见且开浮层被清空。 | **CLOSED (PM-R2-PASS)** | `gameStore.ts:656-672,1329` 游玩态推 `save_err_notice` 块、开浮层保留 `SAVE_ERR_MSG`、下次写盘成功自动清零；`v110` 测试 `:747-770` 真 DOM 实证。 |
| `ADV-W2-P0-02` | `pm-checker` (`#882`) | R1 | **P0** | Wave 2 | `abortIfStaleTab` 调 `loadSlot` 前未清 `pendingDebouncedSave` 反覆写他页新档。 | **CLOSED (PM-R2-PASS)** | `gameStore.ts:710-716` 同步清 `saveDebounceTimer` 与 `pendingDebouncedSave = null`；`v110` 测试 `:824-850` 实证 `gold=9999` 不被覆写。 |
| `PM-W2-P1-01` / `CR-DOM-W2-P1-01` / `ADV-W2-P1-01` | `pm` (`#879`) + `cr-domain` (`#881`) + `pm-checker` (`#882`) | R1 | **P1** | Wave 2 | 战斗态展开「战斗说明」抽屉在 `360×780` 裁切底部绝招与普攻/吸气/逃跑两行。 | **CLOSED (PM-R2-PASS)** | `tokens.css:157,212`（`.qd-box` `flex: 0 1 auto; min-height: 0;` + `.sst, .osh` `flex: 1 1 0`）；重拍 `v110-3` 高清目检全底栏 100% 露全，`VIEWPORT_SMOKE_OK` (`stageHeightWithDrawer=263`)。 |
| `W2-ENG-P1-02` / `ADV-W2-P1-02` | `cr-eng` (`#880`) + `pm-checker` (`#882`) | R1 | **P1** | Wave 2 | `openDb` 同步抛错残留 Rejected 缓存；`runTx` `InvalidStateError` 未清缓存重连。 | **CLOSED (PM-R2-PASS)** | `platform/storage.ts:160-199`（`openDb` `.catch` 清 `c[1]` + `runTx` `try/catch` 重连一次）；`v110` 测试 `:731-745` 模拟 `InvalidStateError` 当次写盘成功。 |
| `W2-ENG-P1-01` | `cr-eng` (`#880`) | R1 | **P1** | Wave 2 | 首合敌先手同拍终结且 `instant` 删光 `combat_turn` 块致看不到敌方出手。 | **CLOSED (PM-R2-PASS)** | `gameStore.ts:1125` `!prevCombat && !anim` 保留首合招式块并清 `combatEntryRates`；`v110` 测试 `:964-988` 实证。 |
| `ADV-W2-P1-03` / `W2-ENG-P2-02` | `pm-checker` (`#882`) + `cr-eng` (`#880`) | R1 | **P1** | Wave 2 | 手动指令/切房打断连磋吞战报；无参 `stopAutoCombat()` 遗留僵尸 `sparRun`。 | **CLOSED (PM-R2-PASS)** | `gameStore.ts:542-560,954-956,1170,1181,1307` 统一收口 `stopSpar` 且跨房保留 `sparStopBlk`；`v110` 测试 `:929-962` 实证。 |
| `ADV-W2-P1-04` | `pm-checker` (`#882`) | R1 | **P1** | Wave 2 | `#861` `已追平` 且 `!canLearn` 时丢弃 `teacherHint` 无请教指引。 | **CLOSED (PM-R2-PASS)** | `PureTextOverlaySheet.tsx:418,460-462` 补 ` · 请教：${fmtTeacherShort(sk.teacherHint)}`；`v110` 测试 `:1046-1054` 实证。 |
| `ADV-W2-P1-05` / `W2-ENG-P2-03` | `pm-checker` (`#882`) + `cr-eng` (`#880`) | R1 | **P1** | Wave 2 | 回看开关浮层 `scrollTop` 归零跳回顶；`returnToCreateScreen` 漏互斥且残留 `noticeBanner`。 | **CLOSED (PM-R2-PASS)** | `PureTextScrollStage.tsx:82-92` 恢复 `el.scrollTop = t[0]`；`gameStore.ts:1286-1302` 接入 `activeSlotOp` 串行互斥并置 `noticeBanner: null`；`v110` 测试 `:1153-1180` 实证。 |
| `PM-W2-P1-02` / `CR-DOM-W2-P1-02` / `ADV-W2-P2-02` | `pm` (`#879`) + `cr-domain` (`#881`) + `pm-checker` (`#882`) | R1 | **P1** | Wave 2 | `v110-5` 未同框实证 `#861` 门派外功 `初雪十三式` 与 `[已装配]` 防劈字。 | **CLOSED (PM-R2-PASS)** | 重拍 `v110-5` 高清目检确认 `初雪十三式 86级 [剑法] [已装配]`、`自练：已追平`、`请教`、吸顶反馈与 `学识与被动` 完整同框。 |
| `PM-W2-P2-01` / `CR-DOM-W2-P2-01` / `ADV-W2-P2-01` | `pm` (`#879`) + `cr-domain` (`#881`) + `pm-checker` (`#882`) | R1 | **P2** | Wave 2 | 基本功/学识右侧长阻断文案挤压左行折出孤立中点并被省略截断。 | **CLOSED (PM-R2-PASS)** | `PureTextOverlaySheet.tsx:509-518` 超长原因移至次行 `dm(rawReason ?? shortTag)`；`v110` 测试 `:1033-1036` + 重拍 `v110-5` `驻颜清心录 40级` 零截断实证。 |
| `CR-DOM-W2-P2-02` | `cr-domain` (`#881`) | R1 | **P2** | Wave 2 | 连磋战中停机文案叠双括号、重复「切回手操」且漏报武功突破。 | **CLOSED (PM-R2-PASS)** | `gameStore.ts:548-559` 剥离尾部 `(?:，切回手操)?[。！]?$` 后以冒号连接 `fmtSparStats(sr)`（含突破）。 |
| `W2-ENG-P2-01` | `cr-eng` (`#880`) | R1 | **P2** | Wave 2 | `pendingSelfBacks` 在无异步 `popstate` 窗口残留吞掉下次物理返回键。 | **CLOSED (PM-R2-PASS)** | `AppViewportShell.tsx:32-34,67-69,95-98` 增 `500ms` 超时自动归零兜底。 |
| `PM-W2-P2-02` / `CR-DOM-W2-P2-03` | `pm` (`#879`) + `cr-domain` (`#881`) | R1 | **P2** | Wave 2 | 连磋底栏在 200 合平局时漏显 `平Z`。 | **CLOSED (PM-R2-PASS)** | `ContextQuickTextRow.tsx:185,210,229` 抽 `sparWl` 补 `${r.draws ? \` 平\${r.draws}\` : ''}`。 |

### 5.2 Round 1 测试真实性缺口（`TEST-GAP-01..06`）与前端瘦身追踪（**7/7 PM R2 CLOSED**）

| 缺口 / 优化 ID | 来源 | 必补回归断言 / 纯等价瘦身目标 | 状态 | 最终关闭证据 |
| --- | --- | --- | --- | --- |
| `TEST-GAP-01` | `pm-checker` (`#882`) | 真实 IDB 断连自愈重连 + 游玩态/浮层 `saveSlot` 失败 DOM 可见告警 | **CLOSED (PM-R2-PASS)** | `v110-ui-stability-and-continuous-spar.test.tsx:719-775` |
| `TEST-GAP-02` | `pm-checker` (`#882`) | 300ms 防抖期 `visibilitychange(hidden)` 刷入 `SET_FP_PLUS` + `prefs`、`abortIfStaleTab` 不覆写、`deleteSlot(active)` 不复活 | **CLOSED (PM-R2-PASS)** | `v110-ui-stability-and-continuous-spar.test.tsx:777-864` |
| `TEST-GAP-03` | `pm-checker` (`#882`) | 连磋默认 **`combatSpeed: 'beat'`** 终拍衔接 + `combat-spar-between-bar` 点停 + 切房 `MOVE` 保战报 + 无参 `stopAutoCombat` | **CLOSED (PM-R2-PASS)** | `v110-ui-stability-and-continuous-spar.test.tsx:866-962` |
| `TEST-GAP-04` | `pm-checker` (`#882`) | `#861` 门派 `canPractice` / `!canPractice` 同出 `请教` 与离房 `请教：` 回退 | **CLOSED (PM-R2-PASS)** | `v110-ui-stability-and-continuous-spar.test.tsx:1009-1054` |
| `TEST-GAP-05` | `pm-checker` (`#882`) | 支柱 3 `P3-06`（非多拍 `frameSnapshot`）、`P3-07`（`pMeta.enemyRealm` & `combat_help` 读 `pFrame`）、`P3-10`（动态悬赏回放标题） | **CLOSED (PM-R2-PASS)** | `v110-ui-stability-and-continuous-spar.test.tsx:1089-1139` |
| `TEST-GAP-06` | `pm-checker` (`#882`) | `TextBlockView` `>14` 字免 `nowrap`、`>2MB` JSON 导入拦截、真实 `PopStateEvent('popstate')` 返回栈、`scrollTop` 恢复 | **CLOSED (PM-R2-PASS)** | `v110-ui-stability-and-continuous-spar.test.tsx:1056-1087,1141-1192` |
| `WEB-SLIM-01` | `pm-checker` (`#882`) | 删除 `ContextQuickTextRow.tsx` 手写加力 4 档吸附改复用引擎 `buildEnergyPlusCycle` + `stopSpar` / `isCapBlk` / `formatIdleRateSummary` 收口 | **CLOSED (PM-R2-PASS)** | `ContextQuickTextRow.tsx:3,529` 复用引擎 `buildEnergyPlusCycle`；合流 `code_gzip9 = 184,109 B < 184,320 B`（`+211 B` 余量） |

### 5.3 Round 1 Wave 2.5 引擎+内容四方交叉 CR 合单缺陷表（去重汇总：`0×P0 + 1×P1 + 5×P2` -> **6/6 PM R2 CLOSED**）

| 发现 ID | 来源角色 | 轮次 | 级别 | 目标波次 | 问题与复现证据（文件:行号） | 状态 | 最终关闭证据（文件 / 行号 / 测试 / 复检签字） |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ADV-W25-P1-01` | `pm-checker` (`#893`) | R1 | **P1** | Wave 2.5 | `bounty.ts` `bestSlotAtk['weapon']` 无条件计入背包任意兵刃 `atk`，误伤纯空手携神兵与拾获未学重兵玩家。 | **CLOSED (PM-R2-PASS)** | `bounty.ts:264-300` 仅计入已习得 `def.weapon_type`（`lv > 0`）且 `wEff >= bestUnarmedEff` 的兵刃；`v110-deep-bugfixes.test.ts:590-634` 双场景实证。 |
| `W25-ENG-P2-01` | `cr-eng` (`#894`) | R1 | **P2** | Wave 2.5 | `parser.ts` 普通 `{}` 查表与 `forge.ts` 缺枚举校验，`铸剑 constructor 青霜` 命中原型链函数致坏档。 | **CLOSED (PM-R2-PASS)** | `parser.ts:14,39,44` 改 `Object.create(null)` / `Object.hasOwn`；`forge.ts:277-279,293,350` 补 `isValidWeaponType`；`v110-deep-bugfixes.test.ts:765-824` 实证拒绝且不扣银不坏档。 |
| `PM-W25-P2-02` / `CR-DOM-W25-P2-01` / `W25-ENG-P2-02` | `pm` (`#892`) + `cr-domain` (`#891`) + `cr-eng` (`#894`) | R1 | **P2** | Wave 2.5 | `clock.ts:423` 在 `offline_cap_sec > 0` 未触顶且 `metaParts` 为空时输出空括号 `（）`。 | **CLOSED (PM-R2-PASS)** | `clock.ts:423-424` 改为 `metaParts.length > 0 ? \`（...）\` : ''`；`v110-deep-bugfixes.test.ts:751-753` 补 `.not.toContain('（）')`。 |
| `W25-ENG-P2-03` | `cr-eng` (`#894`) | R1 | **P2** | Wave 2.5 | `effects.ts:315-328` `matchesClearStatusTarget` 按属性名清除时缺极性过滤可能误清正增益。 | **CLOSED (PM-R2-PASS)** | `effects.ts:315-329` 统一加 `isNeg = kind === 'poison' || kind === 'disarm' || delta < 0`；`v110-deep-bugfixes.test.ts:825-861` 实证保留 `player:hit` 正增益。 |
| `ADV-W25-P2-01` | `pm-checker` (`#893`) | R1 | **P2** | Wave 2.5 | `save.ts` `hp <= 0` 保底可覆盖全相位并省字节；`queries.ts` `buildEnergyPlusCycle` 未导出阻塞前端瘦身。 | **CLOSED (PM-R2-PASS)** | `save.ts:707-709` 简化为全相位 `if (next.player.hp <= 0) next.player.hp = 1;`；`queries.ts:797` 导出 `buildEnergyPlusCycle`（`v110-deep-bugfixes.test.ts:862-866` + 前端复用）。 |
| `PM-W25-P2-01` / `CR-DOM-W25-P2-02` / `W25-ENG-P2-04` / `ADV-W25-P2-02` | 四方共识 (`#891`..`#894`) | R1 | **P2** | Wave 2.5 | `v110-deep-bugfixes.test.ts:826` 假绿子串 `'先去东巷武馆'` 与 5 项回归缺测。 | **CLOSED (PM-R2-PASS)** | `v110-deep-bugfixes.test.ts:1030-1045` 正反双测 `'领柄青钢长剑'`，同步补齐 5 项真实回归（本文件扩至 `18` 用例）。 |

---

## 六、Round 2 PM 总控终验签字

- **PM 总控结论**：**`SIGN-OFF: PASS (P0 = 0, P1 = 0, P2 = 0)`**
- **核验覆盖**：4 大用户需求支柱（`P1-01..11`、`P2-01..10`、`P3-01..11`、`P4-01..05`）+ `#861` + `#866` Web 16 项 + `#868` Engine 10 项 + `#869` Content 9 项（`CNT-P2-1` 冻结跳过）+ Wave 2 R1 13 项缺陷 + `TEST-GAP-01..06` + `WEB-SLIM-01` + Wave 2.5 R1 6 项缺陷 + 5/5 态 `360×780@2x` 高清真机截图 + `code_gzip9 = 184,109 B < 184,320 B` + `anping-demo` 字节冻结 + 57 文件 `0` 卫生违例，**100% 闭环且未检出新回归**。
- **后续动作**：待 `cr-domain-v2`（`#902`）、`cr-engineering-v2`（`#903`）、`pm-checker`（`#904`）齐报 Round 2 终审 PASS 后，交 `@coordinator` 与 `release-v101-mgr` 执行 `/ws seal` 与 `v1.1.0` 发版。
