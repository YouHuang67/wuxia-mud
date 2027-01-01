# 《武侠文字坛（wuxia-mud）》`v1.1.2` 全链路终审验收汇总报告

> **验收任务**：`/ws` `v112_release_and_verify`（Wave 3 十进制升版 `1.1.2`、文档刷新与全量门禁验收：`v112-release-mgr`）
> **工作分支**：`feat/v1.1.2-cross-sect-mastery-and-potential`（基线 `main` / `origin/main`：`131ea86` / `v1.1.1`；当前为发布双审前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **版本口径**：严格遵循十进制逢十进位规范（`1.1.1 -> 1.1.2`，`SaveEnvelope v1` / `CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变，零新持久化字段，100% 兼容 `v0.1.2 ~ v1.1.1` 老档与 `WXM1` 存档码）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（Wave 1 三路终验全票 PASS 已封存 `67/67`、Wave 2 R2 三路交叉 CR 全票 `SIGN-OFF: PASS` 已封存至 **`68/68` Sealed `0444`**；Wave 3 升版 `1.1.2` 后 12 项全量 WSL 门禁一次全绿，代码包 `code_gzip9 = 183,966 B <= 184,050 B < 184,320 B` 余量 **`+354 B`**，较 `v1.1.1` 仅净增 **`+175 B`**）

---

## 一、`v1.1.2` 三大交付支柱与三波次实装汇总

### 1.1 Wave 1：博采众长方案 B1、6 堵断层墙拆除方案 A、授武延至 `255` 与 `-1,200 B` 瘦身（`20270101_v112_wave1_mastery_and_potential_engine`，已封存 `67/67`）

- **「博采众长」跨门派未装备武功底蕴（方案 B1，零新存档字段）**：
  - `packages/engine/src/stats.ts` 落地全仓唯一多修真源 `computeCrossSectMastery`（由 `player.skills` 实时派生，`deriveSkillTier` 上移导出并由 `queries.ts` 重导出）：仅计 `37` 门非基本武学中 `lv >= 20` 者，按内功/轻功/拳脚/兵刃四系降序剔除每系最高 `1` 门主修，单派 `4` 核与 `anping-demo` 严格 `+0.0%` 零扰动、换装与缴械零面板抖动，男/女/隐匿三性别公平（男/女 `32/28` 完全一致，隐匿 `27/23` 享 `>= 96%` 满配收益）；
  - 兼修余功按顺位衰减与凹饱和上限反哺传统武侠四维（`<= +16`）、气血上限（`<= +300`）、内力上限（`<= +800`，经 `formulas.ts` `computeFullFp` 第 5 参 `extraFullFp` 与 `clampInt(..., 0, MAX_ENERGY)` 封顶）、独立挂机潜能提速（`<= +30%`）与主动实战/悬赏潜能提速（`<= +20%`），零侵入攻防命闪，稳守 `Gate-M2 heavyPdef = 152 <= 165`。
- **同系「触类旁通 `+35%`」四模式追赶与 `Xoshiro128**` 比特等价**：
  - `packages/engine/src/cultivation.ts` 将 `F_CATCHUP = 32` 写入四模式逐级准备函数（`prepareLearnLevel` / `preparePracticeLevel` / `prepareStudyPotLevel` / `prepareStudyManualLevel`），跨 `Lv 19 -> 20` 与跨 `maxCatLv` 260 步单步 vs 批量实测 `rngState` / `level` / `progress` / `potential` / `gold` / `virtualTimeSec` 100% 比特等价。
- **轻爽拆除 6 堵高阶断层墙（方案 A + 连磋 `0.70/0.75` + `Lv 255` 授武 + 老档无伤）**：
  - `clock.ts` 以最高已学连续 `r_eff ∈ [0, 51.0]` 破除跨派换招 `58.6×` 挂机悬崖（`realmIndex` 锁整数 `0..49`），隔离兵刃底蕴悟性对经验的放大（`expPerHour` / `goldPerHour` 严格 `0%` 膨胀），双硬闸 `expMult <= 2.50 / potMult <= 2.95` 锁顶 `<= 276,207/h < 285,616/h`（10 年安全整数红线零溢出），并导出 `masteryPotPct` 供前端消费；
  - `bounty.ts` 采用立方根 `tierLv = max(10, expLv, bestComp * cbrt(scale))` 并将 `scaledEffLv` 双点一致扩至 `382`（`rewardGold <= 15,000` 不变，P4 40 种子全段稳居 `[5.5, 12.5]`）；
  - `combat.ts` 落地 `enemyRating >= 200` 掌门对称防倒挂（恒保 `spar < duel`）、连磋熟招回调 `0.70×` 经验 / `0.75×` 熟练度（保 `180s` 冷却）、实战熟练度 `levelScale`（带 `rSk >= 0.5` 防低级虐菜守卫、单战限 `+1` 级）以及 R2 修正 `combat.ts:L966` 双侧自定身日志；
  - 5 份内容包 YAML 将楚寒江 8 基本功（`250 -> 255`）、6 掌门核心（`245 -> 255`）及 5 本逍遥秘籍基本功与 4 门 T3 绝学延至 `255`（学识被动上限原样保留，`anping-demo.bundle.json` 严格字节冻结），`anping_town/patches.yaml` `ui_guide` 补入 1 条博采众长白话释义（0 B `code_gzip9`）；
  - `save.ts` `reconcileStateWithRegistry` 前置 `applyFullHpGrowth` 杜绝老档读入假内伤；跨 17 份引擎文件完成 `-1,200 B` 纯等价瘦身；`scripts/check-balance.mjs` `Gate-M5E` 新增 `P3` 与 `P5@Lv255` 回归，总平衡升至 **`786` 场 `0` 平局 `0` 异常**。

### 1.2 Wave 2：极简纯文本 UI、内功预览同口径与 3 帧 `360×780 @ 2x` 真机验真（`v112_wave2_mastery_ui_and_renders`，已封存 `68/68`）

- **人物页 2×2 齐整四维与 1~2 行底蕴摘要**：`apps/mobile-web/src/ui/PureTextOverlaySheet.tsx`（`L91`, `L303`, `L309-L311`）在 R2 移除 `.rw` 独立分隔中点并将次级 `（基础N）` 以 `.ds` 柔和弱化，实现 2×2 齐整双列、省 61px 纵高且任意字号零孤立尾中点；紧邻门派被动下方以 `.span-heal.ds`（`char-mastery-lines`）渲染非零 1~2 行底蕴摘要（单派及全零加成彻底隐藏）。
- **武学页 1 行汇总与内功 `extraFullFp` 透传**：`PureTextOverlaySheet.tsx:L424,L448` 紧接 `skills-list-header` 下方渲染 1 行 `.soft-card.ds`（`skills-mastery-summary`），并向 `computeFullFp` 透传第 5 参 `derived.mastery.extraFullFp`，确保人物、武学预览与休整打坐三处内限 `100%` 同口径（实图三处均精确为 `6017`）。
- **休整/人物挂机 `· 博采+X%` 无孤立中点与完整测试覆盖**：`apps/mobile-web/src/store/gameStore.ts:L270-L282` `formatIdleRateSummary` 改用非空 `.filter(Boolean).join(' · ')`，装/未装内功双态杜绝孤立前导中点；新增 `apps/mobile-web/tests/v112-mastery-ui.test.tsx`（`4/4` PASS）并同步 `v111-skill-tier-ui-and-combat-deck.test.tsx` 2 处 Wave 1 交接断言（`8/8` PASS）；终版 `code_gzip9 = 183,966 B <= 184,050 B`（较 Wave 2 R1 净降 `-10 B`）。

### 1.3 Wave 3：十进制升版 `1.1.2`、永久文档刷新与 12 项门禁封版（`v112_release_and_verify`）

- 5 份 `package.json`（根、`@wuxia/content-schema`、`@wuxia/engine`、`@wuxia/cli-runner`、`@wuxia/mobile-web`）、`packages/engine/src/save.ts`（`ENGINE_VERSION = '1.1.2'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变）及 3 份引擎版本单测断言（`save.test.ts`、`v020-auto-shop-age-reconcile.test.ts`、`v100-full-hero-systems.test.ts`）同步升至 `1.1.2`，现役源码/配置/测试零残留 `'1.1.1'`；
- 同步更新 [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)、[README.md](file:///D:/projects/wuxia-mud/README.md) 与 [docs/DEVELOPMENT.md](file:///D:/projects/wuxia-mud/docs/DEVELOPMENT.md)，并汇编本验收总报告（严守 `pnpm-lock.yaml` 与 `anping-demo.bundle.json` `0` diff）。

---

## 二、全波次调研、规格总控与多模型独立交叉 CR 索引

| 阶段 / 轮次 | 角色 / 维度 | 审查产物 / 规格 / 台账 | 终审裁决 |
| :--- | :--- | :--- | :---: |
| Phase 1 双轨调研 | 跨派底蕴 B1 / 潜能数学 A-B | [research-cross-sect-mastery.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/research-cross-sect-mastery.md)（`#959`）、[research-potential-scaling-math.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/research-potential-scaling-math.md)（`#960`） | 双轨齐报收敛 |
| Phase 1 R1 交叉 CR | 领域原味 / 数值反通胀 | [cr-domain-progression-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-domain-progression-r1.md)（`#965`，`4×P1 + 3×P2`）、[cr-math-progression-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-math-progression-r1.md)（`#969`，`3×P0 + 4×P1 + 6×P2`） | 全部 `20/20` 问题收敛入 Spec |
| Phase 2 冻结规格与总控台账 | `v111-pm-controller` | [v112-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/v112-design-spec.md)（Spec v1.1）、[v112-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/v112-control-ledger.md) | 唯一冻结规格与风险总台账 |
| Phase 2 Spec R2 双审 | `v111-cr-domain` / `v111-cr-eng` | [spec-cr-domain-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/spec-cr-domain-r2.md)（`#1006` PASS）、[spec-cr-eng-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/spec-cr-eng-r2.md)（`#1007` R2 -> `#1010` R2.1 PASS） | **`2/2 SPEC-SIGN-OFF: PASS`（`P0=0, P1=0`）** |
| Wave 1 R1 -> R2 三方终审 | 领域 / 工程 / PM | [cr-domain-wave1-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-domain-wave1-r1.md#L47-L53)（R1 `#1018` -> R2 PASS `#1026`）、[cr-eng-wave1-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-eng-wave1-r1.md#L137-L149)（R1 `#1019` -> R2 PASS `#1027`）、PM PASS（`#1020`） | **`3/3 SIGN-OFF: PASS (P0=0, P1=0)`**（已封存 `67/67`） |
| Wave 2 R1 -> R2 三方终审 | 领域 / PM / 工程 | [cr-domain-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-domain-wave2-r1.md#L58-L65)（R1 `#1034` -> R2 PASS `#1042`）、PM R2 PASS（`#1043`）、[cr-eng-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-eng-wave2-r1.md#L104-L118)（R1 `#1036` -> R2 PASS `#1044`） | **`3/3 SIGN-OFF: PASS (P0=0, P1=0)`**（已封存 `68/68`） |

---

## 三、`v1.1.2` 升版后 WSL 12 项全量发布门禁一手实测记录

全部 12 项门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`，单脚本 `set -euo pipefail` 零 `tee` 掩码）在最终 `v1.1.2` 工作树上逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 / 核验项 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh content:lint` | **`[CONTENT-LINT-OK]`**：`anping-demo`（`3/2/8/6/2`, `hash=9a356704a90a…`）与 `wuxia-world`（`44/59/49/82/59`, `hash=2c8a63f65454…`）L1 + L2a 全过 | PASS |
| 2 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包（`content-schema` / `engine` / `cli-runner` / `mobile-web`）`tsc --noEmit` 0 报错 | PASS |
| 3 | `wsl-pnpm.sh lint` & `-r --if-present lint` | 根 `eslint .` 与 `4/4` 工作区包均 `0` errors、`0` warnings | PASS |
| 4 | `wsl-pnpm.sh -r test` | 全仓 **`55/55` 测试文件、`336/336` 用例全绿**：`content-schema` `6/32`、`engine` `25/182`（含 `v112-cross-sect-mastery-and-potential` `8/8`、`save` `6/6`、`v020` `13/13`、`v100` `11/11`）、`cli-runner` `3/7`、`mobile-web` `21/115`（含 `v112-mastery-ui` `4/4`、`v111-skill-tier-ui-and-combat-deck` `8/8`） | PASS |
| 5 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：总计 **`786` 场、`draws=0 (0.00%)`、`anomalies=0`**；`heavyPdef=152 <= 165`、7 派 DPS 偏差 `-12.7% ~ +15.5%`（`medianDPS=375.8`）；`Gate-M5E` `192` 场全绿（`P3` 掌门 `94%/6.1合`、黑衣 `100%/13.8合`、明心 `100%/12.3合`；`P5@Lv255` 掌门 `100%/6.0合`、黑衣 `100%/11.8合`、明心 `100%/12.3合`）；`Gate-M6A` `80` 场胜率 **`96.3%`**、`sparInhales=17`、`avgArmedSparMinFp=86.0%`、`duelSoftPauses=0`；识字 `0->180` 总学费 `180,700` 两 | PASS |
| 6 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `165` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `96` 份源码/内容文件，**`0` violations** | PASS |
| 8 | `wsl-pnpm.sh build:pwa` | Vite `6.4.6` 生产构建完成（`54` modules），产出 `dist-pwa/assets/index-DfpP0wik.js`（raw `487,772 B`）、`index-DWJhTlKv.css`（raw `17,625 B`）、`content/wuxia-world.55b2926f0ca1.json`（raw `493,867 B`）、Workbox `sw.js`（`6` 条预缓存，`977.05 KiB`） | PASS |
| 9 | `wsl-pnpm.sh build:cap` | Capacitor 无 SW 构建完成（`54` modules），产出共 `5` 份文件（`sw_files = 0`） | PASS |
| 10 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 183,966 B <= 184,050 B < 184,320 B`**（`index-DfpP0wik.js = 179,682 B` + `index-DWJhTlKv.css = 4,284 B`，距 `180 KiB` 硬上限余 **`+354 B`**，较 `v1.1.1` `183,791 B` 仅净增 `+175 B`）、`world_gzip9 = 109,726 B <= 262,144 B`（余 **`+152,418 B`** / `148.85 KiB`，`wuxia-world.55b2926f0ca1.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 183,231 B`（JS `178,940 B` + CSS `4,291 B`，余 **`+1,089 B`**）、`world = 108,787 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`learnDrawer17`（`stageHeightWithDrawer=263, firstIsQingfeng=true, qingfengText="学 入·清风剑法 0/60可学", swordText="学 · 基本剑法 0/60可学", potLineText="实战经验 50 · 潜能 100 · 已学 0/50 门"`）、`moreTop17.zeroVerticalScroll=true`、`combatDeck21` 全绿、全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |
| 12 | 产物静态核查、冻结资产与 `/ws` 体检 | `dist-pwa` 与 `dist-cap` `index-DfpP0wik.js`（SHA-256 严格一致：`44B00329A41A682B1ED4A4A68715AFF0B730856FE7DA47FD63F26683596FD3E5`）均实核 **`"1.1.2"` × 2 / `"1.1.1"` × 0 / `心法=0` / `周天=0` / `停手=0` / `内需=0` / `免耗潜能=0`**；`wuxia-world.bundle.json` 3 项历史禁用术语均为 `0`；现役源码/配置/测试引述 `'1.1.1'` / `"1.1.1"` 残留 = `0`；`anping-demo.bundle.json` `SHA-256 = BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`pnpm-lock.yaml` / `content/core` / `content/packs/anping_demo` / `vite.config.ts` 全 `0` diff；`ws.py doctor` `0 errors, 0 warnings`、`BOARD.md is in sync.` | PASS |

---

## 四、3 张 `360×780 @ 2x` 终版真机实拍截图清单（均经 Round 2 三方高清目检 PASS）

1. [v112-1-character-mastery-paper.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v112-screenshots/v112-1-character-mastery-paper.png)（`200,810 B`：R2 重拍宣纸主题人物属性页，`scrollWidth=360`，四维 2×2 齐整双列 `臂力 51（基础20） / 敏捷 52（基础20）` 与 `悟性 42（基础20） / 根骨 53（基础20）` 零孤立尾中点，下方 2 行绿色底蕴摘要 `武学底蕴（兼修10门）：根骨+9 · 敏捷+8 · 臂力+7 · 悟性+6` 与 `底蕴增幅：气血+182 · 内限+487 · 潜能+16%` 零 `+0` 噪音、零溢出）
2. [v112-2-skills-mastery-and-force-preview.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v112-screenshots/v112-2-skills-mastery-and-force-preview.png)（`222,239 B`：武学页 `scrollWidth=360`，同框展示 1 行 `博采众长（兼修10门生效）：已汇入人物四维血内 · 潜能+16% · 同系追赶+35%`、`两仪归元功 [已装配]`（`可修内限6017 · 满血可达2066`）与 `镇岳吐纳功`（`可修内限5617(-400) · 满血可达1966(-100)`），与休整打坐上限 `6017` `100%` 同口径）
3. [v112-3-rest-idle-mastery-tag.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v112-screenshots/v112-3-rest-idle-mastery-tag.png)（`179,176 B`：休整抽屉 `scrollWidth=360`，清晰展示 `打坐修内 上限 3200→6017` 与 `（两仪归元功 +129% · 博采+16% · 离线不限时 · 真时增岁，高境驻颜）`，装/未装内功双态零孤立前导中点）

---

## 五、发布就绪清单与待签收动作

- [x] Wave 1（三路终验全票 `SIGN-OFF: PASS`，已封存 `67/67`）与 Wave 2（三路 R2 全票 `SIGN-OFF: PASS`，已封存 `68/68`）均已规范归档为 **`68/68` Sealed `0444`（`NOT_READONLY=0`）**
- [x] 全仓十进制升版 `1.1.2`（5× `package.json` + `save.ts` + 3× 引擎测试），`SaveEnvelope v1` 旧档 100% 兼容、零新持久化字段，`pnpm-lock.yaml` 与 `anping-demo.bundle.json` 严格 `0` diff
- [x] `CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md` 及本验收报告全部 UTF-8 无 BOM + LF + 0 Emoji，全部外链报告、行锚点与 3 张真机截图 100% 实存且字节吻合
- [x] WSL 全部 12 项门禁单脚本一次全绿（`55/55` 文件 `336/336` 用例、`786` 场平衡、`code_gzip9 = 183,966 B <= 184,050 B < 184,320 B`、`6/6` SRI、`VIEWPORT_SMOKE_OK`、产物体 `"1.1.2"` × 2 / `"1.1.1"` × 0 / 历史禁用术语全 0）
- [ ] **待签收（下一步）**：已将 `v112_release_and_verify` 交接为 `pending_review`（目标 `v111-cr-eng`），待发布双审全部 PASS 且获 `@coordinator` 二次授权后，再封存 Wave 3（达成 `69/69` Sealed `0444`）、执行洁净提交、快进合入 `main`、打标 `v1.1.2`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages `6/6` SRI。
