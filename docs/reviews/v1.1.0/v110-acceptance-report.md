# 《武侠文字坛（wuxia-mud）》`v1.1.0` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20270101_v110_release_and_verify`（Wave 3 十进制逢十进位封版与全量验收：`release-v101-mgr`）
> **工作分支**：`feat/v1.0.11-ui-combat-learn-fixes`（基线 `main` / `origin/main`：`81bcfd6` / `v1.0.10`；当前为发布双审前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **版本口径**：严格遵循用户定稿的**十进制逢十进位规范**（`1.0.10 -> 1.1.0`，后续 `1.1.1..1.1.9 -> 1.2.0`，已永久固化至 [docs/DEVELOPMENT.md](file:///D:/projects/wuxia-mud/docs/DEVELOPMENT.md)）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（Wave 1 三方 CR 全绿、Wave 2 + Wave 2.5 历经 Round 1 + Round 2 **四方独立交叉 CR 全票 `SIGN-OFF: PASS (P0=0, P1=0, P2=0)`** 并全部封存至 **`62/62` Sealed `0444`**；Wave 3 升版 `1.1.0` 后 12 项全量 WSL 门禁一次全绿，代码包 `code_gzip9 = 184,107 B < 184,320 B` 余量 **`+213 B`**）

---

## 一、`v1.1.0` 四大需求支柱与三波次交付汇总

### 1.1 Wave 1：引擎真学满/真打坐热循环与战斗精度基建（`20270101_v1011_engine_batch_and_combat_fixes`，已封存）

- **按级外提热循环 + 零分配 PRNG**：`prng.ts` 新增原地零分配随机（100% 比特等价），`cultivation.ts` / `batch.ts` 将门控、属性派生、学费与时钟结算外提至每级边界；`MAX_BATCH_TICKS` / `MAX_STUDY_TICKS` 统一提至 `1_500_000`，`meditate_fp` 解除 `50,000` 虚拟 tick 截断（`0->255` 实测 `18.30 ms`、`fullFp=8560` 实测 `1.85 ms`）；`STUDY_MANUAL` 原生支持 `mode?: 'one_step' | 'until_stop'`；撞上限强制写入 `已达单次操作上限，可再点继续` 杜绝静默停机。
- **战斗数据与口径精度**：`buildEnergyPlusCycle` 脱离 4 档不误显 `加力0`；首合敌先手 `isFirstStrike` 状态与冷却精确 3 合；敌自损血记入战报；战中服回内药按 `recoveryNotes` 精准印 `现内` / `现血（满X）`；`auto.ts` 危急停机按 `min(hp/maxhp, hp/fullHp) <= 30%` 对齐顶栏；敌多段全招架输出 `招架卸力` 无 `连中 0/`；提供 `selectRestMenuPreview(..., liveOverrides)`、`canBuyFive` 与 `buildEnergyPlusCycle` 导出支撑前端。

### 1.2 Wave 2：前端学武防乱跳、战斗对称双卡、自动化连续切磋与全端加固（`20270101_v1011_ui_stability_and_combat_sync`，已封存）

- **学武零跳位与 `#861` 门派请教直出**：NPC 抽屉学武改用固定单列等高 `.rs-ls` + `.rcr` 行（44px 高）且动态提示下移列表下方；武学页门派武功在师父在场时无论自练是否追平基本功均直出 `请教` 按钮，`[已装配]` 加 `nowrap` 防劈字，长阻断原因下沉次行完整展示，「学识」更名「学识与被动」；删前端 `studyManualBatch` 慢循环。
- **战斗视觉语法统一**：`[我]`/`[敌]` 双卡首行彻底对称（`[我] 你 <我方境界>` vs `[敌] <敌名> <敌方境界>`，删顶栏裸武功名）；全端清零 `停手` 统一为 `定身`，绝招标改 `自定N合` / `免合`；`679/680 -> 99%`、`0` 血显 `已落败`、伤势琥珀阈值对齐 `<=60%`；补全非多拍 `frameSnapshot`、回放 `pFrame` / `pMeta.enemyRealm`；`.qd-box` 改 `flex: 0 1 auto; min-height: 0` 确保 360px 展开战斗说明不挤压底栏。
- **自动化「连续切磋 / 连磋」**：纯 `gameStore` 运行态逐场真切磋队列，NPC 抽屉展开单行 `3/5/10/20 场`，顶栏 `连磋 k/N · 第 M 合`，底栏三态恒定 44px 带 `停止连磋`（含 `胜/负/平`），覆盖 9 类智能停机（含首次胜现任师父 `flag_grad_cur` 停机庆祝）与跨房保留累计战报。
- **存储与并发深度加固（含 `#866` 16 项 + R1 13 项闭环）**：`openDb` 失败清缓存 + `runTx` 透明重连一次自愈 WebKit `InvalidStateError`、`boot()` 隐私模式防白屏、主档损坏不绕过 `future_locked` 备份、`pagehide`/`visibilitychange` 同步刷存档与偏好防抖、游玩态存盘失败推入 `save_err_notice` 红字块且跨浮层保留、`abortIfStaleTab` 与删活动槽先清防抖防覆写新档、`returnToCreateScreen` 接入 `activeSlotOp` 串行互斥、切页归零 `scrollTop` + 回看滚动恢复 + 物理返回键子页层级与 `500ms` 兜底。

### 1.3 Wave 2.5：引擎与内容全仓扫雷根治 + 引擎纯等价瘦身（`20270101_v110_deep_bugfix_and_engine_slim`，已封存）

- **引擎 10 项深挖 + R1 6 项加固**：决斗毒素同归于尽消除 `hp === 0` 僵尸态（含全相位 `reconcile` 保底）；修复 0 段敌方负面招（`迷烟障目`）在双端 AI 被跳过问题；`upsertCombatStatus` 按正负号分桶、`effects.ts` 清负保正；悬赏目标战力托底（拦截脱装卸招白嫖，纯空手携神兵与拾取未学重兵零误伤）；花间驻颜高境不反老且与结局卷轴一致；`selectSkillsTextList` 不吞招架降级警告；`parser.ts` / `forge.ts` 拦截原型链注入；有限时包离线总结无空括号。
- **内容包 9 项缺陷根治 + 严守 `anping-demo` 冻结**：修复老仆陈伯无限刷残卷、寒玉钓叟竿可垂钓、花间双二师互斥不误清出师、掌门夺碑文案、南疆义士满包误结确认、交通枢纽描述与绝招描述；`packages/content-schema/dist/anping-demo.bundle.json` 严格字节冻结（`0` diff）；完成引擎纯等价结构去重释放充裕空间。

### 1.4 Wave 3：十进制升版 `1.1.0`、永久文档刷新与 12 项门禁封版（`20270101_v110_release_and_verify`）

- 5 份 `package.json`、`packages/engine/src/save.ts`（`ENGINE_VERSION = '1.1.0'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变）及 3 份引擎版本单测同步升至 `1.1.0`；
- 更新 [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)、[README.md](file:///D:/projects/wuxia-mud/README.md) 与 [docs/DEVELOPMENT.md](file:///D:/projects/wuxia-mud/docs/DEVELOPMENT.md)（永久固化十进制逢十进位发版规则）。

---

## 二、全波次多模型独立交叉 CR 与总控台账索引（Round 1 + Round 2 全闭环）

| 阶段 / 轮次 | 角色 / 维度 | 审查产物 / 追踪台账 | 终审裁决 |
| :--- | :--- | :--- | :---: |
| 需求总规格 | `pm-v1011-director` | [v1011-requirements-spec.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.11/v1011-requirements-spec.md) | 唯一规格基准 |
| 全量闭环台账 | `pm-v1011-director` | [v110-bugfix-tracking-ledger.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.0/v110-bugfix-tracking-ledger.md)（`#906`） | **`PM-R2-PASS` (`P0=0, P1=0, P2=0`)** |
| Wave 1 引擎 CR | `cr-domain-v2` / `cr-engineering-v2` | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.11/cr-domain-wave1.md)（`#854`）、[cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.11/cr-engineering-wave1.md)（`#857`） | **`2/2 SIGN-OFF: PASS`**（已封存 `60/60`） |
| Wave 2 Round 1 三方 CR | 领域 / 工程 / 对抗 | [cr-domain-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.0/cr-domain-wave2-r1.md)、[cr-engineering-wave2-web-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.0/cr-engineering-wave2-web-r1.md)、[cr-adversarial-wave2-web-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.0/cr-adversarial-wave2-web-r1.md) | 2×P0 + 7×P1 + 4×P2 + 6 TEST-GAP（已于 R2 全部关闭） |
| Wave 2.5 Round 1 三方 CR | 领域 / 工程 / 对抗 | [cr-domain-wave25-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.0/cr-domain-wave25-r1.md)、[cr-engineering-wave25-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.0/cr-engineering-wave25-r1.md)、[cr-adversarial-wave25-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.0/cr-adversarial-wave25-r1.md) | 1×P1 + 5×P2（已于 R2 全部关闭） |
| Round 2 联合终审 #1 | `cr-domain-v2`（领域/视觉/截图） | [cr-domain-r2-final.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.0/cr-domain-r2-final.md)（`#905`） | **`SIGN-OFF: PASS (P0=0, P1=0, P2=0)`** |
| Round 2 联合终审 #2 | `cr-engineering-v2`（并发/工程/包体） | [cr-engineering-r2-final.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.0/cr-engineering-r2-final.md)（`#908`） | **`SIGN-OFF: PASS (P0=0, P1=0, P2=0)`** |
| Round 2 联合终审 #3 | `pm-checker`（对抗/测试真性/单测实跑） | [cr-adversarial-r2-final.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.0/cr-adversarial-r2-final.md)（`#907`） | **`SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**（已封存 `62/62`） |

---

## 三、`v1.1.0` 升版后 WSL 12 项全量发布门禁一手实测记录

全部 12 项门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`，`set -euo pipefail` 无 `tee` 掩码）在最终 `v1.1.0` 工作树上逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 / 核验项 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh content:lint` | **`[CONTENT-LINT-OK]`**：`anping-demo`（`3/2/8/6/2`, `hash=9a356704a90a`）与 `wuxia-world`（`44/59/49/82/59`, `hash=3c9c6da23cf8`）L1 + L2a 全过 | PASS |
| 2 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| 3 | `wsl-pnpm.sh lint` & `wsl-pnpm.sh -r lint` | 根 `eslint .` 与 `4/4` 包均 0 errors、0 warnings | PASS |
| 4 | `wsl-pnpm.sh -r test` | 全仓 **`50/50` 测试文件、`308/308` 用例全绿**：`content-schema` `5/30`、`engine` `23/168`（含 `v1011-batch-and-combat-accuracy` `11/11`、`v110-deep-bugfixes` `18/18`、`v1010-force-terminology-guard` `2/2`）、`cli-runner` `3/7`、`mobile-web` `19/103`（含 `v110-ui-stability-and-continuous-spar` `11/11`） | PASS |
| 5 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：总计 **`610` 场、`draws=0 (0.00%)`、`anomalies=0`**（含 `Gate-M5E` 跨派满配宗师 96 场），识字 `0->180` 总学费 `180,700` 两 | PASS |
| 6 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `160` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `96` 份源码/内容文件，**`0` violations** | PASS |
| 8 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` | Vite `6.4.6` 生产构建完成（`54` modules，`4.39s`），产出 `dist-pwa/assets/index-DWktLmRd.js`（raw `499,296 B`）、`index-BvkZzwfv.css`（raw `17,624 B`）、`content/wuxia-world.8c4b346d946c.json`（raw `477,477 B`）、Workbox `sw.js`（`6` 条预缓存，`972.29 KiB`），时间戳 `2027-01-01 12:11:50 +0800` | PASS |
| 9 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` | Capacitor 无 SW 构建完成（`4.25s`），产出共 `5` 份文件 | PASS |
| 10 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 184,107 B < 184,320 B`**（`index-DWktLmRd.js = 179,921 B` + `index-BvkZzwfv.css = 4,186 B`，低于 `180 KiB` 硬上限 **`213 B`**，较 `v1.0.10` 反降 `55 B`）、`world_gzip9 = 105,761 B <= 262,144 B`（`wuxia-world.8c4b346d946c.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 183,111 B`（JS `178,920 B` + CSS `4,191 B`，余量 **`+1,209 B`**）、`world = 104,846 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`learnDrawer17`（`stageHeightWithDrawer=263, swordText="学 · 基本剑法 0/60可学", potLineText="实战经验 50 · 潜能 100 · 已学 0/50 门"`）、`moreTop17.zeroVerticalScroll=true`、`combatDeck21` 全绿、全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |
| 12 | 产物静态核查、冻结资产与 `/ws` 体检 | `dist-pwa` 与 `dist-cap` `index-DWktLmRd.js` 均实核 **`"1.1.0"` × 2 / `"1.0.10"` × 0 / `心法 = 0` / `周天 = 0` / `停手 = 0`**；`wuxia-world.bundle.json` `心法 = 0` / `周天 = 0`；`anping-demo.bundle.json` `SHA-256 = BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`pnpm-lock.yaml` `0` diff；`ws.py doctor` `0 errors, 0 warnings`、`BOARD.md is in sync.` | PASS |

---

## 四、5 态 `360×780 @ 2x` 终版真机实拍截图清单（均经 Round 2 多方高清目检 PASS）

1. [v110-1-npc-learn-fixed-and-spar-picker.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v110-screenshots/v110-1-npc-learn-fixed-and-spar-picker.png)（`212,629 B`：周教头固定单列学武行 + 展开单行「连磋 3/5/10/20 场」选择器）
2. [v110-2-continuous-spar-active.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v110-screenshots/v110-2-continuous-spar-active.png)（`110,739 B`：连磋进行中顶栏 `连磋 k/N` + 对称境界双卡 + 底栏 `停止连磋`）
3. [v110-3-combat-stun-injured-symmetry.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v110-screenshots/v110-3-combat-stun-injured-symmetry.png)（`191,305 B`：定身/内伤 `99%` 对称双卡 + 展开可滚「战斗说明」`自定1合`/`免合` + 底部 3 绝招与 `吸气`/`逃跑` 两行 100% 露全零裁切）
4. [v110-4-continuous-spar-summary.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v110-screenshots/v110-4-continuous-spar-summary.png)（`177,422 B`：连磋完赛累计战报结算）
5. [v110-5-skills-sticky-header-and-passive.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v110-screenshots/v110-5-skills-sticky-header-and-passive.png)（`185,674 B`：吸顶反馈 + `初雪十三式` `自练：已追平` 与右侧 `请教` + `[已装配]` 零劈字 + `学识与被动` + `驻颜清心录` 次行完整寻师原因同框）

---

## 五、发布就绪清单与待签收动作

- [x] Wave 1（`60/60`）与 Wave 2 + Wave 2.5（Round 2 四方全票 `SIGN-OFF: PASS (P0=0, P1=0, P2=0)`）均已封存至 **`62/62` Sealed `0444`**
- [x] 全仓十进制逢十进位升版 `1.1.0`（5× `package.json` + `save.ts` + 3× 引擎测试），`SaveEnvelope v1` 旧档 100% 兼容，`pnpm-lock.yaml` 与 `anping-demo.bundle.json` 严格 `0` diff
- [x] `CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`（固化十进制版本规范）及本验收报告全部 UTF-8 无 BOM + LF + 0 Emoji + 0 禁词
- [x] WSL 全部 12 项门禁一次全绿（`50/50` 文件 `308/308` 用例、`610` 场平衡、`code_gzip9 = 184,107 B < 184,320 B`、`6/6` SRI、`VIEWPORT_SMOKE_OK`、产物体 `1.1.0` × 2 / `1.0.10` × 0 / `心法=0` / `周天=0` / `停手=0`）
- [ ] **待签收（下一步）**：已将 `20270101_v110_release_and_verify` 交接为 `pending_review`，待 `pm-checker` 与 `cr-domain-v2` 完成最终发布双审并经 `@coordinator` 授权后，再封存 Wave 3（达成 `63/63 Sealed 0444`）、洁净提交、快进合入 `main`、打标 `v1.1.0`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages `6/6` SRI。
