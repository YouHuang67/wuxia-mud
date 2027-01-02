# 《武侠文字坛（wuxia-mud）》`v1.1.5` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20270102_v115_release_and_verify`（Wave 3 十进制升版 `1.1.5`、文档刷新与全量 12 项门禁验真：`v115-release-mgr`）
> **工作分支**：`feat/v1.1.5-puretext-status-and-bar-removal`（基线 `main` / `origin/main`：`8f2ad2d` / `v1.1.4`；当前为发布双审前冻结预检态，严格未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **版本口径**：严格遵循十进制逢十进位规范（`1.1.4 -> 1.1.5`，`SaveEnvelope v1` / `CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变，零新增持久化字段，100% 兼容 `v0.1.2 ~ v1.1.4` 老档与 `WXM1` 存档码）
> **验收结论**：**`READY FOR WAVE 3 RELEASE CR`**（2 路并行调研 + 红队盲排挑战 + Spec v1.1 R1/R2 独立工程双审全票 PASS `#1158`；Wave 1 经双路独立 CR 全票 `PASS (P0=0, P1=0)` 已 `0444` 封存至 **`75/75`**；Wave 2 经三路一致放行 `PASS (P0=0, P1=0)` + **6 张三主题 `360×780 @ 2x` 高清实拍图逐帧通过**已 `0444` 封存至 **`76/76`**；Wave 3 升版 `1.1.5` 后全量 12 项 WSL 发布门禁一次全绿，代码包 **`code_gzip9 = 184,091 B <= 184,120 B < 184,320 B`**，CSS 较 `v1.1.4` 净降 **`-26 B`**，距 180 KiB 硬红线余 **`+229 B`**）

---

## 一、`v1.1.5` 三波交付实装汇总

### 1.1 Wave 1：14 键写实状态词库、Schema 契约与纯文字引擎核心（`20270102_v115_wave1_lexicon_schema_and_engine`，已封存 `75/75`）

- **14 键写实状态词库下沉 YAML 与绝对冻结隔离**：
  - [types.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L793-L801) 与 [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L89-L215) 将 `CombatProseBankDef` 由 11 键扩至 14 键（`ft` 升 6 元组，新增可选 `hp` 8 元组、`in` 4 元组、`ih` 2 元组），保持 `.strict()` 并补强 `text.trim().length === 0` 全空白串校验，严控 0 数字 / 0 Emoji / 0 非法占位符；`anping-demo` 保持无 `combat_prose` 键（`zod_leaks = 0`）；
  - [anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L49-L106) 写入写实 7 阶气血 `hp`（`毫发无伤 -> 略受微伤 -> 轻伤在身 -> 伤势不轻 -> 身负重伤 -> 伤重垂危 -> 命悬一线` + `已落败`）、3 阶内伤 `in`（`轻内伤 / 内伤颇重 / 内伤沉重` + `吸气已满`）、6 阶内力 `ft`（`气海枯竭 / 丹田将空 / 真气不济 / 真气半耗 / 真气尚足 / 真气充盈`）、2 项吸气分流 `ih`（`真气见底，仅略缓伤势` / `外伤已平，内伤犹存`）与 `ts["9"] = 气若游丝，难支数合`，并同步更新 `ui_guide` 第五章（`看懂战局` 与 `外伤与内伤`，总计 14 键 `95` 条叙事状态串 + `37` 门 `ss` = `132` 串）。
- **受击/毒发垂危同频、吸气分流与 14 招纯自益 2 拍收束**：
  - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L855-L856) 抽出共享 `critStamp(isEnemy, tier)`，同步接入受击（`emitStrikeTurn` `L1519`）与毒发（`emitPoison` `L2264`），使玩家 `10~19%` 盖 `[己垂危]`、`1~9%` 盖 `[命悬一线]`、敌方盖 `[敌垂危]`，彻底消除顶栏与战报低血同屏错位；
  - `resolveCombatInhaleInPlace`（`L2531-L2553`）消费 `partial && p.hp < p.maxhp`（拦截 1 点外伤边界）与 `p.hp >= p.maxhp && p.maxhp < fullHp` 分流部分吸气与内伤撞顶战报，`anping-demo` 零新中文兜底串安全回退 `'气息渐稳'`；
  - 全部 14 招纯自益 0 段架势技（`!hasEnemyEff && !target_stun_rounds`，含 `掠雪惊鸿`）合并起手与态势至 Beat 2（`applyFrameAtBeat: true`，`L1830-L1846`），1 招敌向减益 0 段技（`act_xuanying_miyan`）保持 3 拍，`block.spans`/`recentLogs` 完整等价、`Xoshiro128**` PRNG `0` 漂移；
  - 同步迁移 [v111-schema-patches-and-guards.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts) 与 [v114-pure-prose-and-harmony.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v114-pure-prose-and-harmony.test.ts)，新增 [v115-puretext-status-engine.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v115-puretext-status-engine.test.ts)（5 项全覆盖）。

### 1.2 Wave 2：彻删进度条、方案 A 素笺双联精简卡与全端统一（`20270102_v115_wave2_bar_removal_and_puretext_ui`，已封存 `76/76`）

- **全端纯文字状态解析器（0 新增 JS 中文兜底串）**：[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L307-L343) 落地 `getInjuryScaleIndex`（`hp <= 0` 优先短路 `7`）、`getExternalInjuryShort`（优先查 `combat_prose?.hp` 一处根治播放期闪词）、全整数判定 `getInternalInjuryBand` / `getInternalInjuryLabel`（`80% / 55%`，仅显式 `capped=true` 时拼 `·吸气已满`）与 `getInnerQiTierIndex` / `getInnerQiLabel`（`0% / 15% / 35% / 55% / 80%`，`maxfp <= 0` 含 `5/0` 稳定回退 `尚未修内`）。
- **真·零进度条方案 A 与三主题古屏护栏**：
  - [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L160-L290) 彻底删除 `bar()` 及全部 3 处调用，落地 `HP_CLS` / `FP_CLS`（统一 `.vs-n` 避开 `.vs-hp` 守卫）、`injNode`（`key={hp}` + `data-fade` 同档轻脉动、`hp <= 0` 落 `.ds` 不进 `.hcb`）与共享 `inNode`（仅战斗我方传 `capped = aHp >= aMaxHp`，敌方与探索恒传 `false`）；探索顶栏去除 `[危急]`/`[内伤]` 方括号，阶 2 直用 `hp-num` 保持 `700` 字重；
  - [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L231-L257) 人物页接入 3 阶内伤词与色阶（不附 `·吸气已满`），与战斗/探索 100% 口径统一；
  - [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L120-L188) 彻底删除 7 条进度条规则（CSS 净降 `-26 B`，0 新色值变量），落地 `.vs-r { white-space: nowrap; }`、`.vs-n`、`.vs-m > :not(.vs-fp) { margin-left: auto; }`、`:is(.tbk, .vs-r > span)[data-fade="true"]` 双向媒体查询及古屏精确选择器 `[data-theme="terminal"] :is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent`（保护 `.vs-sts > span` 四边实线边框）。
- **测试迁移与永久零条守卫**：迁移 8 份前端既有测试（含 [viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs) 永久 `barCount === 0` + `95 <= headerHeight <= 210` 守卫），新增 [v115-bar-free-puretext-ui.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v115-bar-free-puretext-ui.test.tsx)（4 项 408 行全覆盖）。

### 1.3 Wave 3：十进制升版 `1.1.5`、文档刷新与全量 12 项门禁验真（`20270102_v115_release_and_verify`）

- 5 份 `package.json`（根、`@wuxia/content-schema`、`@wuxia/engine`、`@wuxia/cli-runner`、`@wuxia/mobile-web`）、[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L16-L17)（`ENGINE_VERSION = '1.1.5'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 严格不变）及 3 份引擎版本单测断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts#L131)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L97)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L878)）同步升至 `1.1.5`，现役源码/配置/版本断言零残留 `'1.1.4'`；
- 同步更新 [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)（仅顶部新增 `1.1.5` 节，历史版本零改动）、[README.md](file:///D:/projects/wuxia-mud/README.md)、[docs/DEVELOPMENT.md](file:///D:/projects/wuxia-mud/docs/DEVELOPMENT.md)、[v115-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-control-ledger.md) 与本验收报告（严守 `pnpm-lock.yaml`、`vite.config.ts`、`content/core/**`、`content/packs/anping_demo/**` 与 `anping-demo.bundle.json` 严格 `0` diff）。

---

## 二、全流程调研、Spec R1/R2 审查与 Wave 1/2 交叉 CR 索引

| 阶段 / 轮次 | 负责 / 审查维度 | 归档文档与终签锚点 | 终审裁决 |
| :--- | :--- | :--- | :---: |
| Phase 1 并行调研 | 词库语义梯队 / 纯文字 UI 架构 | [research-puretext-state-lexicon.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/research-puretext-state-lexicon.md)（`#1144`）、[research-puretext-status-ux.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/research-puretext-status-ux.md)（`#1145`） | 双轨齐报收敛 |
| Phase 2-3 方案与红队盲排 | `v115-pm-puretext` / `v115-cr-challenger` | [v115-puretext-status-proposal.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-puretext-status-proposal.md)（v1.1）、[proposal-cr-challenger.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/proposal-cr-challenger.md)（`#1148` `0/6/5` 全量闭环） | 用户拍板锁定方案 A + 写实词梯 |
| Phase 4 规格与 R1->R2 工程 CR | `v115-pm-puretext` / `v115-cr-eng` | [v115-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md)（Spec v1.1）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/spec-cr-eng.md#L126-L140)（R1 `1/4/3` -> R2 PASS `#1158`） | **`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`** |
| Wave 1 双路独立 CR | PM 需求文案 / 工程 Schema 包体 | [wave1-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave1-cr-pm.md#L8-L12)（`#1163` PASS）、[wave1-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave1-cr-eng.md#L9-L13)（`#1164` PASS） | **`2/2 WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**（已封存 `75/75`） |
| Wave 2 三方一致放行 + 6 图实拍 | PM 像素审美 / 原始需求对齐 / 前端工程 | [wave2-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave2-cr-pm.md#L10-L15)（`#1172` PASS）、`req-align-auditor`（`#1173` `V115-REQ-ALIGN: PASS`）、[wave2-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/wave2-cr-eng.md#L9-L13)（`#1174` PASS） | **`3/3 WAVE2-SIGN-OFF: PASS (P0=0, P1=0)`**（已封存 `76/76`） |

---

## 三、6 张三主题 `360×780 @ 2x` 真实 `dist-pwa` 高清实拍图验收证据

全部 6 张实拍图均在真实 `dist-pwa` 产物上以 `360×780 @ 2x` 无头 Chromium 渲染落盘，并经 `v115-pm-puretext` 以高分辨率逐帧像素复核通过（零进度条、零伪条、零溢出）：

| 序号 | 高清实拍截图凭证（Coordinator 归档目录） | 文件大小 | 主题与实拍场景 | 逐帧像素复核要点 | 裁决 |
| :-: | :--- | ---: | :--- | :--- | :-: |
| 1 | [v115-1-combat-r12-paper.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v115-screenshots/v115-1-combat-r12-paper.png) | `126,337 B` | 宣纸 · 第 12 合切磋白沉霜（对标 `08:49` 原图） | 3 根进度条彻底清零；右侧同轴主墨 `轻伤在身` 正对古金 `伤势不轻` 0.2 秒立判高下；`内力 真气半耗` 左锚不跳位；`掠雪惊鸿` 2 拍同步点亮 `气机护身 [疾行·三合] [身法·三合]` 与顶卡胶囊 | PASS |
| 2 | [v115-2-combat-critical-paper.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v115-screenshots/v115-2-combat-critical-paper.png) | `118,692 B` | 宣纸 · 极限决斗压测（残血 + 撞顶 + 4 胶囊） | 我方红底反白块直显 `伤重垂危`；副行左锚 `内力 丹田将空`、右锚 `内伤沉重·吸气已满` 与灰显 `吸气` 钮形成因果闭环；4 枚胶囊稳折 2 行零溢出；敌方右齐单显 `轻内伤`（不附 `·吸气已满`） | PASS |
| 3 | [v115-3-combat-stage-night.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v115-screenshots/v115-3-combat-stage-night.png) | `128,352 B` | 墨夜 · 零条实战舞台 | 暗墨底与深灰素卡层次分明；素墨 `轻伤在身`、月蓝 `内力 真气尚足`、翠绿胶囊与敌方丹红 `身负重伤` + 暖金 `轻内伤` 对比清晰零晕光 | PASS |
| 4 | [v115-4-combat-stage-terminal.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v115-screenshots/v115-4-combat-stage-terminal.png) | `133,135 B` | 古屏 · 虚底线防撞色与胶囊保护 | `伤势不轻` / `真气不济` / `轻内伤` 精确显示 1px 细虚底线与主琥珀清晰区分，且下方 `[破防 3合]` 胶囊四边 1px 实线边框 100% 完好零破损 | PASS |
| 5 | [v115-5-explore-injured-and-char.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v115-screenshots/v115-5-explore-injured-and-char.png) | `202,393 B` | 宣纸 · 探索顶栏伤势 + 人物页状态卡 | 探索顶栏直显 `身负重伤 内伤颇重`（无 `[危急]`/`[内伤]`/`·吸气已满`），与人物页 `气血 身负重伤（323/646） 内伤颇重（满血上限 950）` 逐字同源 | PASS |
| 6 | [v115-6-combat-help-exact-vitals.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v115-screenshots/v115-6-combat-help-exact-vitals.png) | `209,873 B` | 宣纸 · 战斗说明精确血内速览联动 | 顶栏零条双联卡（`伤重垂危` / `丹田将空` / `内伤沉重·吸气已满`）与 `combat_help` 首行 `当前体魄：气血 152/152（全盛 950） · 内力 260/2600` 数值 100% 互证 | PASS |

---

## 四、`v1.1.5` 升版后全量 12 项 WSL 发布门禁一手实测记录

全部 12 项发布门禁均在升版 `1.1.5` 后的工作树上于 WSL `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`，`set -euo pipefail` 零 `tee` 掩码）及 Windows PowerShell `/ws` 侧逐项实跑一枪全绿（总退出码 `0`）：

| # | 门禁命令 / 核验项 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh content:lint` | **`[CONTENT-LINT-OK]`**：`anping-demo`（`nodes=3, npcs=2, skills=8, items=6, dialogues=2, hash=9a356704a90a…`）；`wuxia-world`（`nodes=44, npcs=59, skills=49, items=82, dialogues=59, hash=74a4032e5417…`） | PASS |
| 2 | `wsl-pnpm.sh -r typecheck` | **`4/4`** 工作区包（`content-schema` / `engine` / `cli-runner` / `mobile-web`）`tsc --noEmit` 全部 Done，0 报错 | PASS |
| 3 | `wsl-pnpm.sh lint` & `-r --if-present lint` | 根 `eslint .` 与 `4/4` 工作区包均 **`0` errors、`0` warnings** | PASS |
| 4 | `wsl-pnpm.sh -r test` | 全仓 **`61/61` 测试文件、`381/381` 用例 100% PASS**：`content-schema` `6/33`、`engine` `28/215`（含 `v115-puretext-status-engine` `5/5` 与 3 处 `ENGINE_VERSION === '1.1.5'` 断言）、`cli-runner` `4/9`、`mobile-web` `23/124`（含 `v115-bar-free-puretext-ui` `4/4` 与 7 份迁移单测） | PASS |
| 5 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：总计 **`786` 场、`draws=0 (0.00%)`、`anomalies=0`**；`heavyPdef=152 <= 165`、7 派 DPS 偏差 `-12.7% ~ +15.5%`（`medianDPS=375.8`）；`Gate-M5E` `192` 场全绿（`P3` `94%/6.1合`、`P5@Lv255` `100%/6.0合`）；`Gate-M6A` `80` 场胜率 **`96.3%`**、`sparInhales=17`、`avgArmedSparMinFp=86.0%`、`duelSoftPauses=0`；识字 `0->180` 总学费 `180,700` 两 | PASS |
| 6 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `171` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `96` 份源码/内容文件，**`0` violations** | PASS |
| 8 | `wsl-pnpm.sh build:pwa` + `build:cap` | Vite `6.4.6` 双目标生产构建完成（各 `54` modules）：`dist-pwa` 产出 `index-C4G7Ye79.js`（raw `480,106 B`）、`index-ykZ0kj7J.css`（raw `17,795 B`）、`wuxia-world.54f9ec58fbd1.json`（raw `499,035 B`）及 Workbox `sw.js`（`6` 条预缓存，`974.77 KiB`）；`dist-cap` 产出 `5` 文件 `0` SW | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 184,091 B <= 184,120 B < 184,320 B`**（`index-C4G7Ye79.js = 179,729 B` + `index-ykZ0kj7J.css = 4,362 B`，CSS 较 `v1.1.4` 净降 `-26 B`，距 180 KiB 硬上限余 **`+229 B`**，距 `184,120 B` 软门禁余 **`+29 B`**）、**`world_gzip9 = 112,220 B <= 262,144 B`**（余 **`+149,924 B`** / `146.41 KiB`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 183,290 B`（JS `178,929 B` + CSS `4,361 B`，余 **`+1,030 B`**）、`world = 111,165 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5`、`world_gzip9 = 112,220 B` | PASS |
| 10 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`worldBundleRequests=1`、全屏 `scrollWidth=360`、`moreTop17.zeroVerticalScroll=true`、`combatDeck21`（**`barCount=0`**、**`headerHeight=123 <= 210`**、`selfWidth=340`、`enemyWidth=340`、`stageIsCombat=true`、`stageFontPx="21px"`、`minHeight=44`、`row1SingleLine=true`、`row2SingleLine=true`、`hasAutoBtn=true`）、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |
| 11 | 双构建产物版本字符串与 SHA-256 一致核验 | `dist-pwa/assets/index-C4G7Ye79.js` 与 `dist-cap/assets/index-C4G7Ye79.js` 字节及 SHA-256 严格一致（`AE6E2FC763212177E851E0EF45749DAD2A8441534110BBCE6D342E8E584B817B`，raw `480,106 B`）；双端 CSS 字节一致（`03A01867E21B7F597674CD6E07F946D338FFAFB27A2E270CF9C0BBD37E903076`，raw `17,795 B`）；双端主 JS 均精确命中 **`"1.1.5"` × 2 / `"1.1.4"` × 0** | PASS |
| 12 | 冻结文件、字节卫生与 `/ws` 核验 | `anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`pnpm-lock.yaml` / `apps/mobile-web/vite.config.ts` / `content/core/**` / `content/packs/anping_demo/**` 均 **`0` diff**；全部变动与新增文件机检 **UTF-8 无 BOM / LF（0 CRLF）/ 0 Emoji / 0 禁词**；`/ws` 状态 `76` Sealed + `1` Active（`20270102_v115_release_and_verify` `pending_review`），`ws.py doctor` 输出 **`Doctor OK: 0 errors, 0 warnings.`**、`ws.py board --check` 输出 **`BOARD.md is in sync.`** | PASS |

### 4.1 生产包体逐文件明细（`dist-pwa` vs `dist-cap`）

| 产物文件 | Raw (B) | Node `zlib(9)` (B) | GNU `gzip -9` (B) | SHA-256（双端 100% 一致） |
| :--- | ---: | ---: | ---: | :--- |
| `assets/index-C4G7Ye79.js` | `480,106` | `179,729` | `178,929` | `AE6E2FC763212177E851E0EF45749DAD2A8441534110BBCE6D342E8E584B817B` |
| `assets/index-ykZ0kj7J.css` | `17,795` | `4,362` | `4,361` | `03A01867E21B7F597674CD6E07F946D338FFAFB27A2E270CF9C0BBD37E903076` |
| **代码包合计（`code_gzip9`）** | **`497,901`** | **`184,091`**（`< 184,320` 余 `+229`） | **`183,290`**（余 `+1,030`） | `sw_sri = 6/6`, `zod_leaks = 0` |
| `content/wuxia-world.54f9ec58fbd1.json` | `499,035` | `112,220`（`<= 262,144` 余 `+149,924`） | `111,165` | `54F9EC58FBD109230BF16E0FB4B31454DFE80C622DC9CFC56F93C5623780B327` |

---

## 五、`/ws` 任务板状态、发布就绪清单与回滚方案

### 5.1 `/ws` 任务板状态与待签收动作

- [x] Phase 1 双轨调研 + 红队盲排挑战（`#1148`）+ Spec v1.1 R1/R2 独立工程双审全票 PASS（`#1158`）
- [x] Wave 1（`20270102_v115_wave1_lexicon_schema_and_engine`）经双路独立 CR 全票 PASS（`#1163` / `#1164`），已 `0444` 封存（`75/75`）
- [x] Wave 2（`20270102_v115_wave2_bar_removal_and_puretext_ui`）经三方一致放行（`#1172` / `#1173` / `#1174`）+ 6 张 `360×780 @ 2x` 高清实拍验真，已 `0444` 封存（`76/76`）
- [x] 全仓十进制升版 `1.1.5`（5× `package.json` + `save.ts` + 3× 版本断言），`SaveEnvelope v1` / `WXM1` 100% 兼容，冻结资产 `0` diff
- [x] `CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`、`v115-control-ledger.md` 及本验收报告全量刷新，机检 UTF-8 无 BOM + LF + 0 Emoji + 0 禁词
- [x] WSL 全部 12 项门禁一次全绿，`/ws` 任务 `20270102_v115_release_and_verify` 交接为 `pending_review`（`76` Sealed + `1` Active `pending_review`，`doctor` `0/0`）
- [ ] **待签收（下一步）**：严守本阶段零 `git commit / merge / tag / push`；待 Wave 3 双终审 CR 全票 PASS 且获 `@coordinator` 最终放行指令后，再封存 Wave 3（达成 `77/77` Sealed `0444`、`Active = 0`）、执行洁净提交、快进合入 `main`、打标 `v1.1.5`、经本地代理推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages `6/6` SRI。

### 5.2 回滚方案（零存档损毁保障）

因 `v1.1.5` 严守 `CURRENT_SAVE_SCHEMA_VERSION = 1` 不变、零新增持久化字段且零改动 `anping-demo` 基线，玩家浏览器 IndexedDB 四槽存档与 `WXM1` 存档码在 `v1.1.4 <-> v1.1.5` 间 **100% 双向免清档兼容**：

1. **推送前（本地分支冻结期）**：当前所有改动均在未提交工作区且未触碰 `main`（`8f2ad2d`），若 Wave 3 CR 检出阻断项，可直接在 `feat/v1.1.5-puretext-status-and-bar-removal` 就地定点修补并重跑 12 项门禁，无需任何强制历史重写；
2. **推送上线后（紧急回滚预案）**：若线上部署后发现不可接受回归，在 `main` 上执行非破坏性 `git revert <v1.1.5-commit>` 并按十进制递增发修补版（或临时将 GitHub Pages 工作流重跑 `v1.1.4` 锚点 `8f2ad2d`），Workbox `sw.js` 下次检新即自动切回旧版资源且 100% 保留玩家全部四槽存档进度。
