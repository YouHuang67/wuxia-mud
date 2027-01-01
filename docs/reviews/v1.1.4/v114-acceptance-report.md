# 《武侠文字坛（wuxia-mud）》`v1.1.4` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20270102_v114_release_and_verify`（Wave 3 十进制升版 `1.1.4`、文档刷新与全量 12 项门禁验收：`v114-release-mgr`）
> **工作分支**：`feat/v1.1.4-pure-prose-and-aesthetic-harmony`（基线 `main` / `origin/main`：`f9af137` / `v1.1.3`；当前为发布双审前冻结预检态，严格未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **版本口径**：严格遵循十进制逢十进位规范（`1.1.3 -> 1.1.4`，`SaveEnvelope v1` / `CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变，零新增持久化字段，100% 兼容 `v0.1.2 ~ v1.1.3` 老档与 `WXM1` 存档码）
> **验收结论**：**`READY FOR WAVE 3 RELEASE CR`**（3 路并行调研收敛 + Spec v1.1 R1/R2 双审全票 PASS；Wave 1 经 R1/R2 三路独立交叉 CR 全票 `PASS (P0=0, P1=0)` 已封存至 **`72/72`**；Wave 2 经三路独立交叉 CR 全票 `PASS (P0=0, P1=0)` + **7 张三主题 `360×780 @ 2x` 高清实拍图逐帧通过**已封存至 **`73/73`**；Wave 3 升版 `1.1.4` 后全量 12 项 WSL 发布门禁一次全绿，代码包 **`code_gzip9 = 183,993 B <= 184,120 B < 184,320 B`** 较 `v1.1.3` 逆势净降 **`-113 B`**，余量 **`+327 B`**）

---

## 一、`v1.1.4` 三波交付实装汇总

### 1.1 Wave 1：词库 YAML 下沉、Schema 契约与纯文字武侠战斗爽感引擎（`20270101_v114_wave1_prose_schema_and_engine`，已封存 `72/72`）

- **紧凑 11 键 `combat_prose` 词库下沉与绝对零污染隔离**：
  - [types.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L774-L863)、[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L35-L188) 与 [cli.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L477-L590) 复用 `ui_guide` 同款编译期可选外置通道，仅在存在时写入 `wuxia-world.bundle.json`（`anping-demo` 零污染、`zod_leaks = 0`），严格校验 `!/\d/`、无 Emoji、`ts` 键 `0..10`、多段占位符白名单与有效非基础 `skill_id`；
  - [anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L27-L140) 下沉 `80` 条原创战斗叙事 + `37/37` 非基础非学识武功流派特长 `ss` = `117` 串并同步更新 `ui_guide` 第 1/4/5 章（保留 `÷20` 与 `越级破防` 关键子句）；[pack2_sects/skills.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml#L931-L933) 润色 `血煞燃脉` 去除 `8%` 裸数，实现全仓 `52/52` 绝招纯武侠白话。
- **单路径纯文字战斗爽感引擎与 `v1.1.3` 三道防回归硬锁**：
  - [protocol-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L35-L83) 与 [state-utils.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts#L95-L108) 扩展 `parry`/`stamp` 与显式 `actorSide`；
  - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L845-L1032) 及 [L1480-L1960](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1480-L1960) 彻底清零逐击扣血串、残血分数、耗内点数、`自动加力 +N`、`└ ` 与 `→`，落地 `computeRelativeDamageTier` 5 档相对体感、零 PRNG 确定性轮换 `pickDet`（同档相邻回合 0 复读）、单回合 `prevTier` vs `nextTier` 跨档体态跃迁、`bothRigidArmed` 硬兵刃招架隔离、全 `15/15` 多段绝招 `{unit}` 与 `ZH_NUM`（R2 收口 1 击 `命中一X` 零病句）、`hpAfter <= 0` 击倒短路、全 `15/15` 0 段架势与双边定身、全 `7` 味战中丹药复用原生叙事、双边毒发拆块、6 大无状态局势拐点、`<= 19` 汉字当量宽尺守卫与战后正则高亮 `突破 N 级！`；严保 `v1.1.3` 毒发/直伤 `addTrackedDamage`、`enemyAttacksEndured` 及 `Xoshiro128**` PRNG `0` 漂移；
  - [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L773-L807)、[effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L315)、[forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L35-L115) 与 [apps/cli-runner/src/renderer.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/src/renderer.ts#L31-L160) 统一四档运劲词、祛毒解厄、平复双层括号、清零 `24/合` 与 CLI 双分支 `[stamp]`，同步新增 [v114-pure-prose-and-harmony.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v114-pure-prose-and-harmony.test.ts)（16 组）与 [v114-renderer-stamps.test.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/v114-renderer-stamps.test.ts)（2 组）。

### 1.2 Wave 2：三主题 WCAG AA 差异化排版、战外审美协调与 7 图实拍（`20270102_v114_wave2_mobile_web_prose_and_harmony`，已封存 `73/73`）

- **三主题零新色值排版与双端 `<= 4` 行控密**：[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L120-L326) 清零全部废弃/冲突规则（闭合 `MEMO-01`），`.tbk.i-ct` 统一实时舞台与战报回放为 `15px / 1.62 / --ink` + `.osh .soft-card` `8px 10px`，`.span-accent`/`.span-damage` 升 `700` 字重、`.span-parry`/`.span-stamp` 三级分级（古屏 `--rt4` 淡青与 `.i-ct .span-accent` 细虚底线）；[TextSpanButton.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextSpanButton.tsx#L31-L42) 与 [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L112-L141) 落地空值安全印章与 `actorSide` 左竖线。
- **战内纯意境 × 战外雅致明晰闭环**：[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L162-L315) 落地零裸数战斗双卡、纯 CSS `.vs-cap` 内伤封顶暗区与探索顶栏四阶平滑色（`< 80%` 轻附内息）；[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L196-L245) 在 `combat_help` 首行同步 `pFrame` 补全精确体魄速览（闭环零开关方案 A）并统一休整四档运劲与去 `(不掉血)`；[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L247-L464) 落地人物页单源运劲、武学 37 门 YAML `ss` + 单一招势、消耗品正则去重 `/（\+[^）]+）(?=。?$)/` 与终局 `fcn` 压缩；迁移 13 份前端既有单测（含 `MEMO-02`）并新增 [v114-pure-prose-ui-and-harmony.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v114-pure-prose-ui-and-harmony.test.tsx)（5 组 426 行）。

### 1.3 Wave 3：十进制升版 `1.1.4`、文档刷新与全量 12 项门禁预检（`20270102_v114_release_and_verify`）

- 5 份 `package.json`（根、`@wuxia/content-schema`、`@wuxia/engine`、`@wuxia/cli-runner`、`@wuxia/mobile-web`）、[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L16-L17)（`ENGINE_VERSION = '1.1.4'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变）及 3 份引擎版本单测断言（`save.test.ts`、`v020-auto-shop-age-reconcile.test.ts`、`v100-full-hero-systems.test.ts`）同步升至 `1.1.4`，现役源码/配置/版本单测零残留 `'1.1.3'`；
- 同步更新 [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)（仅顶部新增 `1.1.4` 节，历史章节零改动）、[README.md](file:///D:/projects/wuxia-mud/README.md)、[docs/DEVELOPMENT.md](file:///D:/projects/wuxia-mud/docs/DEVELOPMENT.md)（登记 `v1.1.4` 并保留十进制逢十进位永久规则）、[v114-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md) 终态并汇编本验收报告（严守 `pnpm-lock.yaml`、`vite.config.ts`、`content/core/**`、`content/packs/anping_demo/**` 与 `anping-demo.bundle.json` 严格 `0` diff）。

---

## 二、全流程调研、Spec R1/R2 双审与 Wave 1/2 三路交叉 CR 索引

| 阶段 / 轮次 | 负责 / 审查维度 | 归档文档与终签锚点 | 终审裁决 |
| :--- | :--- | :--- | :---: |
| Phase 1 三路并行调研 | 战内纯文字 / 战外协调 / 联网爽感词库 | [research-combat-immersive-prose.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-combat-immersive-prose.md)（`#1067`）、[research-outcombat-aesthetic-harmony.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-outcombat-aesthetic-harmony.md)（`#1068`）、[research-wuxia-feedback-craft.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-wuxia-feedback-craft.md)（`#1075`） | 三轨齐报收敛 |
| Phase 2 冻结规格与台账 | `v114-pm-aesthetic` | [v114-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md)（Spec v1.1）、[v114-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md) | `LAW-114-01..06` & `DEC-114-01..09` 锁定 |
| Phase 2 Spec R1 -> R2 独立双审 | 审美与爽感 / 工程与包体 | [spec-cr-aesthetic.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/spec-cr-aesthetic.md#L202-L207)（R1 `#1085` `0/4/4` -> R2 PASS `#1089`）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/spec-cr-eng.md#L8-L12)（R1 `#1086` `1/4/3` -> R2 PASS `#1090`） | **`2/2 SPEC-SIGN-OFF: PASS (P0=0, P1=0)`** |
| Wave 1 R1 -> R2 三路独立 CR | PM 对齐 / 实跑审美爽感 / 工程包体 | [wave1-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave1-cr-pm.md#L10-L15)（`#1115` PASS）、[wave1-cr-aesthetic.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave1-cr-aesthetic.md#L208-L213)（R1 `0/2/3` -> R2 400+ 真实区块复跑 PASS `#1121`）、[wave1-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave1-cr-eng.md#L10-L13)（R2 PASS `#1122`） | **`3/3 WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**（已封存 `72/72`） |
| Wave 2 三路独立 CR + 7 图实拍 | PM 实拍对齐 / 像素审美 / 前端工程 | [wave2-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave2-cr-pm.md#L14-L21)（`#1130` PASS）、[wave2-cr-aesthetic.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave2-cr-aesthetic.md#L40-L44)（`#1131` PASS）、[wave2-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/wave2-cr-eng.md#L10-L14)（`#1129` PASS） | **`3/3 WAVE2-SIGN-OFF: PASS (P0=0, P1=0)`**（已封存 `73/73`） |

---

## 三、7 张三主题 `360×780 @ 2x` 真实 `dist-pwa` 高清实拍图验收证据

全部 7 张实拍图均由无头 Chromium 在真实 `dist-pwa` 产物上以 `360×780 @ 2x` 渲染并经 `v114-pm-aesthetic` 与 `v114-cr-aesthetic` 独立高分辨率逐帧像素核验通过：

| 序号 | 高清实拍截图凭证 | 主题与实拍场景 | 像素级复核要点 | 裁决 |
| :-: | :--- | :--- | :--- | :-: |
| 1 | [v114-1-combat-stage-paper.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-1-combat-stage-paper.png) | 宣纸 · 实时战斗舞台（对阵白沉霜） | 双卡 0 裸数/0 `%`/0 `(满X)`、`.vs-cap` 内伤暗区与 `[定身 1合]`/`[内伤]` 胶囊清晰；5 段「寒梅点星」严格 4 行、单屏稳容 2 拍完整交锋 | PASS |
| 2 | [v114-2-combat-replay-paper.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-2-combat-replay-paper.png) | 宣纸 · 战报回放（白沉霜原图 1:1 对照） | 旧版 8 行 `(-80)...` 算式与碎括号折行 100% 清零；`.tbk.i-ct` `15px / 1.62` + `.osh .soft-card` `8px 10px` 使 5 段绝招压回严格 4 行、普通招 3 行 | PASS |
| 3 | [v114-3-combat-stage-night.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-3-combat-stage-night.png) | 夜墨 · 实时战斗舞台 | 深墨底配素银正文、古金招名与珊瑚红重创对比舒适零晕光，`.vs-cap`（`--bd`）层次清晰，单屏稳容 2 拍 | PASS |
| 4 | [v114-4-combat-stage-terminal.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-4-combat-stage-terminal.png) | 古屏 · 实时战斗舞台 | `.i-ct .span-accent` 细虚底线将亮金绝招与琥珀正文清晰拉开且不撞交互链接；`--rt4` 淡青与绿系/古金/朱砂分色明确 | PASS |
| 5 | [v114-5-combat-help-and-explore-top.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-5-combat-help-and-explore-top.png) | 宣纸 · 战中「说明」抽屉 | 首行精确呈现 `当前体魄：气血 660/960（全盛 1300） · 内力 2528/4000`（联动 `pFrame` 防剧透），闭环零开关方案 A | PASS |
| 6 | [v114-6-skills-and-rest-harmony.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-6-skills-and-rest-harmony.png) | 宣纸 · 伤态探索顶栏 + 武学页 | 探索顶栏伤态呈朱砂 `创口淌血 [内伤]`；武学页清零五维缩写，直显 `有效修为 295 · 迅捷凌厉（招势 112）` 与绝招轻刻度 | PASS |
| 7 | [v114-7-explore-and-rest.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v114-screenshots/v114-7-explore-and-rest.png) | 宣纸 · 满态探索顶栏 + 休整抽屉 | 满态松青 `气血充盈 · 真气犹丰`（`< 80%`）留白舒朗；休整四档运劲 `[ 收力 \| 三分力 \| 七分力 \| 全力 ]` 与 `fcn` 压缩增长清朗可读 | PASS |

---

## 四、`v1.1.4` 升版后全量 12 项 WSL 发布门禁一手实测记录

全部 12 项发布门禁均在升版 `1.1.4` 后的工作树上于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`，单脚本 `set -euo pipefail` 零 `tee` 掩码）及 Windows PowerShell `/ws` 侧逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 / 核验项 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh content:lint` + `-r typecheck` | **`[CONTENT-LINT-OK]`**（`anping-demo` `3/2/8/6/2` `hash=9a356704a90a…`；`wuxia-world` `44/59/49/82/59` `hash=0c7d1af945e6…`）；`4/4` 工作区包（`content-schema` / `engine` / `cli-runner` / `mobile-web`）`tsc --noEmit` 0 报错 | PASS |
| 2 | `wsl-pnpm.sh lint` & `-r --if-present lint` | 根 `eslint .` 与 `4/4` 工作区包均 **`0` errors、`0` warnings** | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`59/59` 测试文件、`372/372` 用例 100% PASS**：`content-schema` `6/33`、`engine` `27/210`（含 `v114-pure-prose-and-harmony` `16/16`、`save` `6/6`、`v020` `13/13`、`v100` `11/11`）、`cli-runner` `4/9`（含 `v114-renderer-stamps` `2/2`）、`mobile-web` `22/120`（含 `v114-pure-prose-ui-and-harmony` `5/5`） | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：总计 **`786` 场、`draws=0 (0.00%)`、`anomalies=0`**；`heavyPdef=152 <= 165`、7 派 DPS 偏差 `-12.7% ~ +15.5%`（`medianDPS=375.8`）；`Gate-M5E` `192` 场全绿（`P3` `94%/6.1合`、`P5@Lv255` `100%/6.0合`）；`Gate-M6A` `80` 场胜率 **`96.3%`**、`sparInhales=17`、`avgArmedSparMinFp=86.0%`、`duelSoftPauses=0`；识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` & `check:zero-graphics` | **`[CLEANROOM-OK]`**：扫描 `169` 份文件（`packages, apps, content`），**`0` violations**；**`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `96` 份源码/内容文件，**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh build:pwa` | Vite `6.4.6` 生产构建完成（`54` modules），产出 `dist-pwa/assets/index-lTfSSLM-.js`（raw `479,913 B`）、`index-DrUKl5aK.css`（raw `17,924 B`）、`content/wuxia-world.733e4780c738.json`（raw `498,681 B`）、Workbox `sw.js`（`6` 条预缓存，`974.37 KiB`） | PASS |
| 7 | `wsl-pnpm.sh build:cap` | Capacitor 无 SW 构建完成（`54` modules），产出共 `5` 份文件（`sw_files = 0`） | PASS |
| 8 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 183,993 B <= 184,120 B < 184,320 B`**（`index-lTfSSLM-.js = 179,605 B` + `index-DrUKl5aK.css = 4,388 B`，较 `v1.1.3` `184,106 B` 逆势净降 **`-113 B`**，距 `180 KiB` 硬上限余 **`+327 B`**）、`world_gzip9 = 112,056 B <= 262,144 B`（余 **`+150,088 B`** / `146.57 KiB`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 183,185 B`（JS `178,793 B` + CSS `4,392 B`，余 **`+1,135 B`**）、`world = 111,013 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5`、`world_gzip9 = 112,056 B` | PASS |
| 9 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`worldBundleRequests=1`、全屏 `scrollWidth=360`、`moreTop17.zeroVerticalScroll=true`、`combatDeck21`（`headerHeight=207`、`selfWidth=336`、`enemyWidth=336`、`hpBarHeight=10`、`stageIsCombat=true`、`stageFontPx="21px"`、`minHeight=44`、`row1SingleLine=true`、`row2SingleLine=true`）、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |
| 10 | 产物体版本字符串与双端一致核验 | `dist-pwa/assets/index-lTfSSLM-.js` 与 `dist-cap/assets/index-lTfSSLM-.js` 字节及 SHA-256 严格一致（`100EB3672E189184AAE7BF4AF96BA35C97BC3B006ED955614564E41C7E8BB2DF`，raw `479,913 B`），双端 CSS 亦字节一致（raw `17,924 B`）；双端主 JS 均精确实核 **`"1.1.4"` × 2 / `"1.1.3"` × 0** | PASS |
| 11 | 冻结资产零漂移与全变动文件字节卫生 | `anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`pnpm-lock.yaml` / `apps/mobile-web/vite.config.ts` / `content/core/**` / `content/packs/anping_demo/**` 均 **`0` diff**；全变动与新增文件机检 **UTF-8 无 BOM / LF（0 CRLF）/ 0 Emoji / 0 禁词** | PASS |
| 12 | `/ws handoff` Wave 3 与 `/ws doctor` | Wave 1（`72`）与 Wave 2（`73`）均已 `0444` 只读封存（全板 **`73` Sealed**）；Wave 3 任务 `20270102_v114_release_and_verify` 已规范 `handoff` 为 **`1` Active（`pending_review`）**；`ws.py doctor` 输出 **`Doctor OK: 0 errors, 0 warnings.`**、`ws.py board --check` 输出 **`BOARD.md is in sync.`** | PASS |

---

## 五、发布就绪清单与待签收动作

- [x] Phase 1 三路并行调研 + Phase 2 Spec v1.1 R1/R2 独立双审全票 PASS（`#1089` / `#1090`）
- [x] Wave 1 经 R1/R2 三路独立交叉 CR 全票 PASS（`#1115` / `#1121` / `#1122`），已以 `0444` 封存（`72/72`）
- [x] Wave 2 经三路独立交叉 CR 全票 PASS（`#1129` / `#1130` / `#1131`）+ 7 张三主题 `360×780 @ 2x` 高清实拍图逐帧验真，已以 `0444` 封存（`73/73`）
- [x] 全仓十进制升版 `1.1.4`（5× `package.json` + `save.ts` + 3× 引擎测试），`SaveEnvelope v1` / `WXM1` 100% 兼容，`pnpm-lock.yaml`、`vite.config.ts`、`content/core/**`、`content/packs/anping_demo/**` 与 `anping-demo.bundle.json` 严格 `0` diff
- [x] `CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`、`v114-control-ledger.md` 及本验收报告全部 UTF-8 无 BOM + LF + 0 Emoji + 0 禁词，全部外链与行锚点实存有效
- [x] WSL 全部 12 项门禁一次全绿（`59/59` 文件 `372/372` 用例、`786/0/0` 平衡、`code_gzip9 = 183,993 B <= 184,120 B < 184,320 B`、`world_gzip9 = 112,056 B`、`sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5 files`、`VIEWPORT_SMOKE_OK`、双端主 JS `"1.1.4"` × 2 / `"1.1.3"` × 0）
- [ ] **待签收（下一步）**：`20270102_v114_release_and_verify` 已交接为 `pending_review`（当前 `73` Sealed + `1` Active `pending_review`），待独立 Wave 3 双路发布 CR 全票 PASS 且获 `@coordinator` 最终签发上线指令后，再封存 Wave 3（达成 `74/74` Sealed `0444`、`Active = 0`）、执行洁净提交、快进合入 `main`、打标 `v1.1.4`、经本地代理推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages `6/6` SRI。
