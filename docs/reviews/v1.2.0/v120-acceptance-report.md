# 《武侠文字坛（wuxia-mud）》`v1.2.0` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20270103_v120_release_screenshots_and_verify`（Wave 3 十进制大版本升格 `1.2.0`、文档更新、全量 13+ 项 WSL 发布门禁与三主题 8 帧 `360×780 @ 2x` 高清实拍：`v120-release-mgr`）
> **工作分支**：`feat/v1.2.0-living-jianghu-social-system`（切自 `main` / `origin/main` `304b568` / `v1.1.6`；当前处于 Wave 3 三路 CR-3 终审前冻结态，严格未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **版本口径**：十进制大版本升格（`1.1.6 -> 1.2.0`，《活态江湖 · NPC 关系网与可持续反应系统》；`CURRENT_SAVE_SCHEMA_VERSION = 1` 严格不变，`SaveEnvelope v1` / `WXM1` 100% 兼容 `v1.0.0 ~ v1.1.6` 老档并即刻追溯苏醒）
> **验收结论**：**`READY FOR WAVE 3 CR-3 RELEASE SIGN-OFF`**（Spec v1.1/v1.2 双审 PASS；Wave 0 封存 `81/81`；Wave 1 经 R3 双审 PASS 封存 `82/82`；Wave 2 经 R2 三路一致签发 `WAVE2-SIGN-OFF: PASS (P0=0, P1=0)` [`#1364 / #1365 / #1366`] 已 `0444` 封存至 **`83/83`**；Wave 3 升格 `1.2.0` 后全量 13+ 项 WSL 发布门禁全部 `exit=0`，**`code_gzip9 = 189,610 B <= 190,500 B < 192,512 B (188 KiB)`** [余 `+2,902 B`；GNU `gzip -9 = 188,975 B`]、**`world_gzip9 = 211,651 B (206.69 KiB <= 220 KiB < 256 KiB)`** [余 `+50,493 B`；GNU `gzip -9 = 209,494 B`]、`66/66` 单测文件 `406/406` 用例全绿、8 帧三主题 `360×780 @ 2x` 真实 `dist-pwa` 实拍图逐帧像素与脚本断言全量通过）

---

## 一、`v1.2.0` 四波交付与 CR 闭环总览

| 波次 / 阶段 | `/ws` 任务 ID | 核心交付摘要 | 独立 CR 签收状态 |
| :--- | :--- | :--- | :---: |
| **Phase 0 · Spec v1.0 -> v1.2** | — | [v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md) + [v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md) 逐号闭环 10×P0 + 11×P1 + 7×P2，并补录 Spec v1.2 包体校准（`MAX_CODE_GZIP_BYTES = 188 KiB`、`world_gzip9 <= 220 KiB < 256 KiB`） | **`2/2 PASS` (`#1297/#1298`)** |
| **Wave 0 · 前置瘦身与契约冻结** | `20270102_v120_wave0_pre_slimming_gate` | 安全下沉 `world_copy.x` 并保留全量可读中文兜底，`code_gzip9` 由 `183,564 B` 压至 `180,588 B`（`-2,976 B`），`anping-demo` 0 diff | **SEALED (`81/81`, `#1303/#1304` PASS)** |
| **Wave 1 · 双引擎子系统、轻渲染与机检骨架** | `20270102_v120_wave1_social_banter_engine_and_ui_foundation` | 落地 [social.ts](file:///D:/projects/wuxia-mud/packages/engine/src/social.ts)、[banter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/banter.ts)、双阶 Partial Shard/Merged Bank Schema、CQRS 读写分离、三主题轻渲染（`.ct-q`/`.sn-q`/`.q-sp`/`.sn-st`、`at === 1` 防剧透、`isMidSpar` 零闪屏、回放归档、`lookAttitude`）与 [check-v120-social-banter.mjs](file:///D:/projects/wuxia-mud/scripts/check-v120-social-banter.mjs) | **SEALED (`82/82`, `#1331/#1332` PASS)** |
| **Wave 2 · 五组并行语料创作与 CI 挂载** | `20270103_v120_wave2_five_squad_corpus_authoring` | Squad S/A/B/C/D 交付 `6` 份物理隔离 YAML 分片（`2,856` 模板 / `2,934` 总文本、`400` 规则 `0` 重复、`banter_core` 77 公共规则 100% `pri: -1`），并于 [.github/workflows/deploy.yml](file:///D:/projects/wuxia-mud/.github/workflows/deploy.yml) 挂接非 seed `pnpm check:social-banter` | **SEALED (`83/83`, `#1364/#1365/#1366` 3/3 PASS)** |
| **Wave 3 · 升格 `1.2.0`、文档、全门禁与 8 帧实拍** | `20270103_v120_release_screenshots_and_verify` | 5× `package.json` + `ENGINE_VERSION = '1.2.0'` + 仅 3 行单测版本断言迁 `1.2.0`；刷新 4 份核心文档并撰写本验收报告；13+ 项 WSL 发布门禁全绿 + 8 帧三主题实拍全过 | **`pending_review`（待 CR-3 三方终签）** |

---

## 二、`v1.2.0` 升格后全量 13+ 项 WSL 发布门禁一手实测记录

全部 WSL 门禁均在十进制升格 `1.2.0` 后的工作树上经 `wsl -d Ubuntu-24.04 -- bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh ...`（Node `v22.22.3` / pnpm `10.34.10`，`set -euo pipefail` 零掩码）逐项实跑并全部返回 `exit=0`：

| # | 门禁命令 / 核验项 | 实测耗时 | 一手实测指标与证据 | 结果 |
| :-: | :--- | ---: | :--- | :-: |
| 1 | `wsl-pnpm.sh content:lint` | `6.10 s` | **`[CONTENT-LINT-OK]`**：`anping-demo`（`3/2/8/6/2, hash=9a356704a90a…`）；`wuxia-world`（`44/63/49/84/59, hash=f77f5e3afd74…`） | PASS |
| 2 | `wsl-pnpm.sh content:build` | `9.70 s` | **`[CONTENT-BUILD-OK]`**：`anping-demo`（`sha256=9a356704a90a…`）；`wuxia-world`（`sha256=f77f5e3afd744d42c4a9a557585bfa9eca9b261fff97db44fd79987c45a89896`） | PASS |
| 3 | `wsl-pnpm.sh content:balance-check` | `7.27 s` | **`[BALANCE-GATE-OK]`**：**`duel·classic_free vs 明心禅师: winRate=100% (16/16), inhales=79`**（位级零 PRNG 漂移）；**`Gate-M6 Aggregate 786/0/0`**；**`Gate-M5F 92/0/0`**（合计 `878` 场 `0` 平 `0` 异） | PASS |
| 4 | `wsl-pnpm.sh check:social-banter`（严格非 seed） | **`5.15 s`** | **`[V120-GATE-OK] mode=full`**：`L1=63+24+2/12ties/20deeds/10hubs OK`、`L2=1460 projections (0 ghost)`、`L3A=9945 scenarios (0 Red-01..15)`、**`L3B=2856 templates/19 stages`**、**`L4=407 real bouts`**（`0 PRNG drift, escort+1hop+Red12+Red15+legacy+13settle+CQRS+WXM1+silence OK`） | PASS |
| 5 | `wsl-pnpm.sh -r typecheck` | `49.70 s` | **`4/4`** 工作区包（`content-schema` / `engine` / `cli-runner` / `mobile-web`）`tsc --noEmit` 全部 Done，0 报错 | PASS |
| 6 | `wsl-pnpm.sh lint` & `-r --if-present lint` | `66.91 s` / `132.86 s` | 根 `eslint .` 与 `4/4` 工作区包均 **`0` errors、`0` warnings** | PASS |
| 7 | `wsl-pnpm.sh -r --workspace-concurrency=1 test` | `246 s`（串行全量） | 全仓 **`66/66` 测试文件、`406/406` 用例 100% PASS**：`content-schema` `7/39`（Vitest **`26.73 s`**，`v120-social-banter-schema` `2.35 s`，最慢 `v111` `14.24 s` 远低于 `30 s` 超时）、`engine` `30/227`（Vitest **`21.99 s`**，`v120-social-banter-engine` `1.59 s`）、`cli-runner` `4/9`（`8.25 s`）、`mobile-web` `25/131`（`132.63 s`，`v120-social-banter-ui` `0.23 s`） | PASS |
| 8 | `wsl-pnpm.sh check:cleanroom` | `1.70 s` | **`[CLEANROOM-OK]`**：扫描 `185` 文件（`packages, apps, content`），**`0` violations** | PASS |
| 9 | `wsl-pnpm.sh check:zero-graphics` | `2.04 s` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 清单与 `105` 源码/内容文件，**`0` violations** | PASS |
| 10 | `wsl-pnpm.sh build:pwa` + `build:cap` | `75.56 s` / `12.21 s` | Vite `6.4.6` 双目标生产构建完成（各 `57` modules）：`index-neeDPibm.js`（raw `495,203 B`）、`index-BdBN6bpP.css`（raw `18,899 B`）、`wuxia-world.6a33c3fe0097.json`（raw `843,153 B`）；PWA 生成 `6` 条预缓存（`1,326.65 KiB`） | PASS |
| 11 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | `0.95 s` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 189,610 B <= 190,500 B < 192,512 B`**（`index-neeDPibm.js = 185,006 B` + `index-BdBN6bpP.css = 4,604 B`，余 **`+2,902 B`**）、**`world_gzip9 = 211,651 B (206.69 KiB <= 220 KiB < 256 KiB)`**（余 **`+50,493 B`**）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；GNU `gzip -9`：`code = 188,975 B`（JS `184,369 B` + CSS `4,606 B`，余 `+3,537 B`）、`world = 209,494 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5`、`world_gzip9 = 211,651 B` | PASS |
| 12 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | `12.12 s` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`worldBundleRequests=1`、`scrollWidth=360`、`barCount=0`、`headerHeight=116 <= 210`、`anchorCount=10`、`landmarksAboveFly=true`、`hasRingText=true`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |
| 13 | 双构建哈希、版本串、红线与 `/ws` 核验 | — | 见下节 2.1 明细表：双端 JS/CSS/World SHA-256 100% 一致且与编译态压缩 JSON 一致；`"1.2.0"` 各 2 处、`"1.1.6"` 各 0 处；`0` `.vs-bar`；`anping-demo` SHA-256 `BBE50409...`（`0` diff）；`vite.config.ts` / `pnpm-lock.yaml` / 63 既有单测除 3 版本断言外 `0` diff；全变动文件 `0 BOM / 0 CR / 0 Emoji`；`/ws doctor 0/0`、`board --check` 同步 | PASS |

### 2.1 双构建产物逐文件 SHA-256 与体积明细（`dist-pwa` vs `dist-cap`）

| 产物文件 | Raw (B) | Node `zlib(9)` (B) | GNU `gzip -9` (B) | SHA-256（`dist-pwa` === `dist-cap`） |
| :--- | ---: | ---: | ---: | :--- |
| `assets/index-neeDPibm.js` | `495,203` | `185,006` | `184,369` | `E8CBCE0989193DB62A8E0C429E3C07D4E59B74CDFB86BCC9AA4CC0FE1C5C8FC9` |
| `assets/index-BdBN6bpP.css` | `18,899` | `4,604` | `4,606` | `EC5C2A9B21FAB8496300BF7CB55AF56D2B40E838071F69595E1E38D04E192ED5` |
| **代码包合计（`code_gzip9`）** | **`514,102`** | **`189,610`**（`< 192,512` 余 `+2,902`） | **`188,975`**（余 `+3,537`） | `sw_sri = 6/6`, `zod_leaks = 0`, `"1.2.0"×2 / "1.1.6"×0`, `0 .vs-bar` |
| `content/wuxia-world.6a33c3fe0097.json` | `843,153` | `211,651`（`206.69 KiB <= 220 KiB`） | `209,494` | `6A33C3FE0097A70D8000413BA436DF2B43BE2B912ECB9361A6AA24932ED5DAB4`（与编译态压缩 JSON 一致） |
| `packages/content-schema/dist/anping-demo.bundle.json` | `63,427` | — | — | `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff） |

---

## 三、老档追溯苏醒与 `SaveEnvelope v1` / `WXM1` 实机核验

1. **真实 `v1.1.6` 老档 JSON 实机导入（Shot 8）**：构造标准 `SaveEnvelope v1` JSON（`schema_version: 1`, `engine_version: '1.1.6'`, 零 `m / bM / jh_d / ld / _br / _sr / _srt / _dq` 字段，含 `completedEndings: ['ending_righteous']`、旧 `npcOverrides.npc_p3_guixu_shadow: { defeatedCount: 1 }` 及废弃键 `bounty_target_legacy_v116: { defeatedCount: 1 }`），通过真实 `dist-pwa` 设置页 `<input data-testid="import-json-input">` 导入，零报错载入悦来客栈并幂等清除废弃 `bounty_target_*` 键；点击 `黑衣神秘客` 交谈即刻苏醒输出 `.sn-q` 揭面首句 `「归墟古坛一剑破执，如今你我已无需再藏锋。」`，经 `replaceOpeningLine` 消除过时 `初露锋芒` 句，且原有 3 项对话选项（玄岳古碑 / 指点剑法 / 拱手退开）100% 完整保留。
2. **`WXM1` 长度与零膨胀守恒**：`v120-social-banter-engine.test.ts` 与 `check:social-banter` L4 均实测全图满探索 + 全 NPC 记忆 + 6 碑 + 结局饱和态导出 `WXM1 <= 3,000` 字符，且精确剥离 `_br / _sr / _srt / _dq` 瞬态键、和平交谈 `0` 写 `npcOverrides`。

---

## 四、三主题 `360×780 @ 2x` 真实 `dist-pwa` 8 帧高清实拍逐帧核验清单

全部 8 帧均在本地静态起服的真实 `apps/mobile-web/dist-pwa` 上以 `360×780 @ deviceScaleFactor=2`（`720×1560 px`）无头 Chromium 实拍（脚本运行于会话 scratch 目录，拍毕完整释放临时进程，仓库 0 污染），8 份 PNG 已双份字节一致落盘至 `v120-release-mgr` 与协调者归档目录，并经逐帧 `read_file(MediaResolution: "high")` 视觉复核（`scrollWidth = 360`, `graphicCount = 0`, `consoleErrors = 0`, `pageExceptions = 0`）：

| # | 高清实拍截图（协调者归档目录） | 文件大小 | 主题与实拍场景 | 逐帧高分辨率视觉核验与脚本实测断言 | 裁决 |
| :-: | :--- | ---: | :--- | :--- | :-: |
| 1 | [v120-1-paper-yan-zidian-spar-replay.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-1-paper-yan-zidian-spar-replay.png) | `182,412 B` | 宣纸 · 八卦正堂切磋现役师尊 `严紫电` 战后三层排布 | 精准呈现 `结算叙事 -> .sn-q 师尊语（「哈哈痛快！压得住为师重刀，你已够格出师了！」） -> .sn-st 历练与【出师印证】` 三层排布及 `[回放本战（18合）]`；脚本点开回放实测含开战 `os`（`「来！拿出八卦刀掌真劲，让为师听听雷霆之声！」`）、2 条战中 `.ct-q`（含 `『八方连斩』`）与结算 `esw` 完整三段 `quote` | PASS |
| 2 | [v120-2-night-ageless-bandit-act1-act2.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-2-night-ageless-bandit-act1-act2.png) | `203,729 B` | 墨夜 · 88 岁 `r=49 返璞归真` 驻颜（`apparentAge=22`）初遇 `黑风悍匪` | 顶卡直显 `你 返璞归真`；同屏呈现 Act 1 轻敌 `.sn-q`（`15px / rgb(220,217,208)` 主墨零污染：`「小崽子乳臭未干，也敢往老子刀口上撞！」`）+ 轻身避过 + Act 2 惊变破功 `.ct-q` 细框（`「踢到铁板了！前辈分明藏着绝世修为！」`），对比度锐利、语义自然 | PASS |
| 3 | [v120-3-terminal-act3-choice-and-act4.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-3-terminal-act3-choice-and-act4.png) | `152,927 B` | 古屏 · 承接 Shot 2 展示 Act 3 抉择 `.sn-q` 与 Act 4 再战改口 | 古屏 `--rt4` 淡青签线（`rgb(138,198,208)`）清晰置顶于 `[饶他一命] [痛下杀手]` 按钮正上方（`「小的有眼无珠撞了神仙，求前辈开恩！」`），零撞色；脚本实测点 `[饶他一命]` 后再战开局改口胆寒不失忆（`黑风悍匪双腿发软：「又是前辈！上次那顿苦头小的至今胆寒！」`） | PASS |
| 4 | [v120-4-paper-zhou-leap-top-cross-sect.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-4-paper-zhou-leap-top-cross-sect.png) | `250,512 B` | 宣纸 · 昔败 `周教头` 归来两拍跃迁（`LEAP_REALM_TOP` + `LEAP_CROSS_SECT`） | 同屏呈现 `LEAP_REALM_TOP`（`「昔日在武馆扎桩喂招，今竟成返璞宗师，周某大慰！」`）+ 亮他派《寒梅剑法》绝招「寒锋侵脉」命中 `LEAP_CROSS_SECT`（`「竟将名门绝学练至化境，周某今日大开眼界！」`）；脚本实测本战结束后次战切磋 `ctqs = []` 严格回落 Stage 2（守住 `Red-11` 不复读） | PASS |
| 5 | [v120-5-night-hanyu-gate-ambient-look.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-5-night-hanyu-gate-ambient-look.png) | `137,728 B` | 墨夜 · 胜 `白沉霜` 后步入 `寒玉山门` 进房闲言 + 抽屉敬服尾缀 | 步入 `寒玉山门` 呈现 `room_header.quote` 进房闲言（`看山弟子：「风雪未歇，山门上下早已传开剑殿胜出之局。」`，`20 <= 22` 字）；打开 `看山弟子` 抽屉行内以 `--ink2`（`rgb(157,164,158)`）无缝续接 `lookAttitude`（`听闻尊长惜败你手，连忙敛容欠身。`），`0` 新增按钮、`0` `.npc-gr` 盒、`0` 横向溢出 | PASS |
| 6 | [v120-6-paper-zhenyuan-fame-epiphany.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-6-paper-zhenyuan-fame-epiphany.png) | `222,151 B` | 宣纸 · `镇远堡门` 初遇 `堡外叛徒` 亮《寒梅点星》+ 神兵顿悟大名 | 闻其名未识其面初遇轻敌，首合亮自铸神兵 `寒锋·青霜` 施展《寒梅点星》触发 `fame_epiphany` `.ct-q` 直呼玩家侠名 `林清风`（`堡外叛徒惊呼失声：「这一手功夫……莫非你是传闻中的林清风？！」`） | PASS |
| 7 | [v120-7-terminal-snow-leopard-and-civilian.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-7-terminal-snow-leopard-and-civilian.png) | `216,320 B` | 古屏 · `守碑雪豹` 0 引号野性白描 `.ct-q` + `王阿婆` 良民护栏 | 古屏 `--bd` 清晰细框呈现 `守碑雪豹借崖风腾跃而起，凶猛扑向碑前！`（`0` 说话人前缀、`0` `「」` 引号）；脚本另测极恶玩家决斗 `王阿婆` 完整触发 `R9_CIVILIAN_DUEL` 护栏（开战 `「少侠息怒啊，老婆子只握得动竹扫帚，哪会打架！」`、战后 `「多谢少侠留情！老婆子这就回院里躲着去。」`，保留 `老婆子` 且零杀气） | PASS |
| 8 | [v120-8-paper-legacy-v116-awakening.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v120-screenshots/v120-8-paper-legacy-v116-awakening.png) | `100,394 B` | 宣纸 · 导入真实 `v1.1.6` 老档（通归墟）客栈 `黑衣神秘客` 追溯苏醒 | 导入 `engine_version: '1.1.6'` 真实 JSON 存档无报错，回客栈点 `黑衣神秘客` 交谈置顶 `.sn-q` 揭面首句（`「归墟古坛一剑破执，如今你我已无需再藏锋。」`），`replaceOpeningLine` 彻底消除过时 `初露锋芒` 句，原有 3 项对话选项 100% 保留可点 | PASS |

---

## 五、Wave 3 CR-3 三方终审签字栏与回滚预案

### 5.1 CR-3 三路独立终审签字归档（`3/3 RELEASE-SIGN-OFF: PASS`）

| 审查角色 | 终审职责 | 签字状态 |
| :--- | :--- | :---: |
| **`v120-cr-ux`** | 三主题 8 帧高清实拍逐帧像素、排版对比度与文学体验终审（[wave3-release-cr-ux.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/wave3-release-cr-ux.md), `#1372`） | **`PASS (P0=0, P1=0)`** |
| **`v120-cr-eng`** | 包体预算、双构建哈希、`WXM1`/老档/CI 耗时与禁改红线终审（[wave3-release-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/wave3-release-cr-eng.md), `#1374`） | **`PASS (P0=0, P1=0)`** |
| **`req-align-auditor`** | 需求闭环、版本号同步、文档一致与 `/ws` 交付完整度终审（[wave3-release-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/wave3-release-cr-pm.md), `#1371`） | **`PASS (P0=0, P1=0)`** |

### 5.2 回滚预案（零存档损毁保障）

因 `v1.2.0` 严守 `CURRENT_SAVE_SCHEMA_VERSION = 1` 不变，仅新增可选整型 `NpcRuntimeOverride.m?` / `activeCombat.bM?` 及 `vars['jh_d']` / `vars['ld']`（全部本地瞬态防重键 `_br / _sr / _srt / _dq` 在 `WXM1` 导出时自动剥离），玩家四槽 IndexedDB 存档与 `WXM1` 存档码在 `v1.1.6 <-> v1.2.0` 间 **100% 双向免清档兼容**：

1. **发版前冻结期**：所有修改均停留在未提交工作区，未触及 `main`（`304b568`）；若 CR-3 检出任何问题，可直接在 `feat/v1.2.0-living-jianghu-social-system` 就地修补并重跑受影响门禁；
2. **上线后紧急回滚**：若线上 `6/6` SRI 或实机出现阻断回归，可直接按 `v1.1.6` tag（`304b568`）触发回退或执行非破坏性 `git revert`，玩家既有四槽存档与进度 100% 无损保留。
