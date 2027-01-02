# `wuxia-mud` `v1.2.0` 全周期需求对齐与研发总控台账

- **目标版本**：`v1.2.0`（大版本升格自线上已验真基线 `v1.1.6` `main @ 304b568`，Run `53278810402` 线上 `6/6` SRI 全绿）
- **开发分支**：`feat/v1.2.0-living-jianghu-social-system`（切自 `main @ 304b568`）
- **全流程独立需求对齐与 PM 总控**：`req-align-auditor`
- **当前阶段**：**`RELEASED (v1.2.0)`**——Spec v1.1/v1.2 双路全票 `PASS`（`#1297/#1298`）；Wave 0 封存（`81/81` Sealed，`code_gzip9 = 180,588 B`）；Wave 1 经 R3 双审 `PASS` 封存（`82/82` Sealed，`code_gzip9 = 189,610 B`，`L4 = 407`，`inhales = 79`）；Wave 2 五组写手（Squad S/A/B/C/D）R2 交付 `2,856` 条模板（`world_gzip9 = 211,651 B / 206.69 KiB <= 220 KiB < 256 KiB`）并获三路 CR-2 R2 一致 `PASS`（`#1364 / #1365 / #1366`）封存至 **`83/83`**；Wave 3（`20270103_v120_release_screenshots_and_verify`）完成十进制大版本升格 `1.1.6 -> 1.2.0`、全量 13+ 项 WSL 发布门禁一枪全绿（`code_gzip9 = 189,610 B`、`world_gzip9 = 211,651 B`、`66/66` `406/406`、`inhales = 79`、`VIEWPORT_SMOKE_OK`）及 8 帧三主题 `360×780 @ 2x` 高清实拍，已获三路独立 CR-3 全票签发 **`RELEASE-SIGN-OFF: PASS (P0=0, P1=0)`**（`#1371 req-align-auditor`、`#1372 v120-cr-ux`、`#1374 v120-cr-eng`），正式封存达成 **`84/84` Sealed (`0444`)** 并执行合入 `main`、打标 `v1.2.0`、推送部署与线上 `6/6` SRI 验真。

---

## Spec v1.2 修订记录（`#1318` / `#1320` / `#1347` 协调者裁决）

- **`DEC-120-08`（`v1.2.0` `MAX_CODE_GZIP_BYTES` 升档与代码洁净度永久禁令）**：
  - `scripts/check-pwa-artifacts.mjs` 的 `MAX_CODE_GZIP_BYTES` 由 `v1.0.0` 基线 `180 * 1024 (184,320 B)` 透明调整为 **`188 * 1024 (192,512 B)`**（`+8 KiB / +4.4%`）；
  - **Wave 1 出口软门禁**：`code_gzip9 <= 190,000 B`（已实测 `189,610 B` 封存）；**`v1.2.0` 终态软门禁**：`code_gzip9 <= 190,500 B < 192,512 B`；
  - **硬红线禁令**：**严禁以混淆公开导出 API 命名或退化 `anping-demo` 可读中文兜底换取字节**；`MAX_WORLD_GZIP_BYTES = 256 KiB (262,144 B)`、`vite.config.ts` 0 diff、`anping-demo.bundle.json` SHA-256 0 diff 维持不变。
- **`DEC-120-09`（`#1347` Wave 2 `world_gzip9` 软考线放宽至 `<= 220 KiB < 256 KiB`）**：
  - Wave 2 五组写手 R2 终态合计交付 **`2,856` 条高文采模板**（`2,748` 台词/闲言/神态/结算，约为原估算 `1,380` 句的 2 倍），`world_gzip9` 实测 `211,651 B (206.69 KiB)`；
  - 经协调者 `#1347` 裁决，保留双倍丰度不裁文采，将 Wave 2 及终态 `world_gzip9` 软考线由 `190 KiB` 放宽至 **`<= 220 KiB (225,280 B)`**，硬上限 `MAX_WORLD_GZIP_BYTES = 256 KiB (262,144 B)` 严格不变（仍余 `+50,493 B / +49.31 KiB`）。

---

## 一、触发来源与全周期历史约束锚定

### 1.1 用户四连发一手原话与需求映射

| 轮次 | 用户原始核心诉求与凭证 | `v1.2.0` 规格落点 |
| :-: | :--- | :--- |
| **1** | 实机图 `media_1798871831845_7967451b.jpg`（八卦正堂胜 `严紫电 · 师` 后无人物台词）：「切磋或决斗开始、中途、结束都没说话，记录重复单调，每个 NPC 要有自己风格」 | 12+1 声线 + 22 名宿专属覆写与跨组锚卡覆盖 63 静态 NPC + 24 动态悬赏；开战/战中（`<=2` 句，终局 Boss `<=3` 句）/抉择/收招 + 零破测多变体结算；`mix32` + `_br` 零 PRNG 防重 |
| **2** | 「看下 NPC 和玩家的身份关系、等级年龄之类做出针对性反应，构建丰富的语料组合不违和」 | 10 级关系栈 + 防卸装真实境界差（同源 `computeBestLearnedCombatEffLevels`）+ 4 档外貌龄/真驻颜（`age - apparentAge >= 12`）+ 三态性别（男/女/隐）+ 四档道德 + 6 槽位极性锁定 + Valve 评分规则库 + `Red-01..15` 全自动防违和机检 |
| **3** | 「考虑高境界驻颜与深不可测/返璞归真，实力差距大不一定看得出导致判断失误，产生自信→震惊→不可置信反差」 | 对称主观眼界模型（`blindGap >= 5` + 敛息三境 `r>=47..49` + 真驻颜 `apparentAge <= 34 && ageDelta >= 12`），低眼界初见以貌取人 -> 战中 `S1..S4` 惊变破功 -> 战败不可置信 -> 复战彻底改口 |
| **4** | 「升格为 `1.2.0` 大版本：NPC 之间是有联系的、在英雄坛基础上串起来；同时破解“首次扮猪吃虎震惊 vs 第二次因为有记忆不应再震惊”的难题，始终有单独 subagent 把控全局对齐需求」 | 方案 B 标准大版本：4 大圈层 + 12 条显式跨圈/同源边串起 63+24 人物 + 20 项事迹实时投影传播 + 四层可持续扮猪吃虎（同境大佬排面 / 5 类合法跃迁再震惊 `leap_amazement` / 关联人物闻名未识面 / 24+4 正邪对称活水池）+ 战外三触点零按钮联动 + `req-align-auditor` 全程独立把关 |

### 1.2 全周期 6 项不可逾越历史铁律（`LAW-120-01..06`）

1. **`LAW-120-01`（0~1h/天轻松节奏，绝不墨迹、绝无刷分条）**：彻底废弃 `affinity` 好感度条；战内台词 `+0` 阻塞拍；连磋中间场（`isMidSpar`）维持单行 `replaceKey:'sp'` 零闪卡；战外 `0` 新增按钮/弹窗，日常进房闲言静默率 `>= 80%`（300s 冷却 + 确定性 20% 门控防客栈休息循环）。
2. **`LAW-120-02`（《白金英雄坛说》纯正传统武侠底座）**：100% 原创洁净室世界观，0 仙侠/现代黑话；严守八卦男锁 / 花间女锁、`v1.0.9` 出师禁骂叛徒、`守碑雪豹` 严锁 0 人话、纯人物名词 `resolveSafeFameName` 门控（复用 `forge.ts` 码点禁词）。
3. **`LAW-120-03`（第一性原理 + 奥卡姆剃刀 + 零图形零 Emoji 零色值膨胀）**：0 新增底部 Tab/CSS 色值变量/后台 NPC Tick/抽屉 `.npc-gr` 盒（神态预告走行内 `--ink2` `8~14` 字尾缀）；战斗台词 `<= 24` 汉字、进房闲言 `<= 22` 汉字，三主题真实变量 `--ink/--ink2` 正文对比度 `>= 9.82:1`、说话人 `>= 5.68:1`。
4. **`LAW-120-04`（零数值侵入、零 PRNG 漂移、切磋 0 银两）**：`social.ts` 与 `banter.ts` 仅只读 `rngState[0]`、不改任何伤害/命中/掉率/银两公式，`786/0/0 + Gate-M5F 92/0/0` 位级恒等，`cli-runner` 0 改动。
5. **`LAW-120-05`（Day-1 兜底铁律、零 API 混淆与双包体/老档红线）**：`code_gzip9` Wave 0 实测 `180,588 B`、**Spec v1.2** Wave 1 软门禁 `<= 190,000 B`、终态软线 `<= 190,500 B < 192,512 B`（`188 KiB`）；**严禁以混淆公开导出 API 命名或退化 `anping-demo` 可读兜底换取字节**；新增 `idx >= 138` `wcExt` 强制带可读短中文兜底并通过 `cli-runner --bundle demo`；`world_gzip9 <= 262,144 B`；`SaveEnvelope v1` 兼容 `v1.0.0~v1.1.6` 老档追溯苏醒；`anping-demo.bundle.json` SHA-256 `BBE50409...` 严格 `0 diff`。
6. **`LAW-120-06`（5 层离线自动机检 + 3 轮独立 CR + 三主题高清实拍 + CI 防超时）**：`tsx` 挂 `deploy.yml` 覆全 19 阶段 3B 静检；Schema 负例直测子 Schema（单 `it <= 3` 次全包校验 + `30_000` 超时），严防 CI Step 6 超时。

---

## 二、规划、调研、Spec CR 与固化产物归档

| 阶段 / 轨道 | 负责角色 | 交付文档路径 | 核心结论与状态 | 状态 |
| :--- | :--- | :--- | :--- | :---: |
| **前序 `v1.1.7` 5 路基础调研** | `v117-*` | `scratch/v117-analysis/research-*.md` | 12+1 声线、22 名宿、Valve 评分、11 态对称眼界与四幕弧光基座 | **DONE (`#1230..#1256`)** |
| **`v1.2.0` 三路升格深度调研** | `v120-{underdog-arc,social-graph,arch-roadmap}-res` | `scratch/v120-analysis/research-v120-*.md` | 四层可持续扮猪吃虎、63+24 社会图谱与双包体/WXM1/四波次总规划 | **DONE (`#1277/#1278/#1280`)** |
| **全局需求对齐与方案 B 拍板** | `req-align-auditor` | `scratch/v120-analysis/v120-master-alignment-proposal.md` | 交叉收口 5 处分歧并确认方案 B 标准大版本 | **DONE (`#1282`)** |
| **独立工程 Spec CR (R1 -> R2)** | `v120-cr-eng` | [spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/spec-cr-eng.md) | 实体 100% 实盘命中；拦截 `5×P0 + 5×P1 + 4×P2`（R1 `FAIL` -> R2 全清 `PASS`，`#1298`） | **DONE (R2 PASS)** |
| **独立 UX Spec CR (R1 -> R2)** | `v120-cr-ux` | [spec-cr-ux.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/spec-cr-ux.md) | 拦截 `5×P0 + 6×P1 + 3×P2`（R1 `FAIL` -> R2 全清 `PASS`，`#1297`） | **DONE (R2 PASS)** |
| **设计规格书（Spec v1.1 -> v1.2）** | `req-align-auditor` | [v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md) | 逐号闭环全部 `10×P0 + 11×P1 + 7×P2`，附 63 份既有测试锚定表与 CQRS/CSS/预算冻结契约 | **DONE (R2 PASS)** |
| **单一真源数据总表（Tables A–H）** | `req-align-auditor` | [v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md) | 零冒号 ID、声线/良民/道禅称谓修复、22 名宿锚卡、自包含 Table H（`rel/when/Red-01..15`） | **DONE (R2 PASS)** |

---

## 三、已锁定核心裁决表（`DEC-120-01..07`，Spec v1.1 修订定案）

| 裁决 ID | 核心议题 | Spec v1.1 冻结口径（已吸收 R1 全部 28 项审查意见） |
| :--- | :--- | :--- |
| **`DEC-120-01`** | **统一单 NPC 20-bit 记忆 `m` 与零和平键写入** | `NpcRuntimeOverride.m?: number`（`<2^20`）：`b0..5 seenRealm(63=unseen)`、`b6..8 seenSect`、`b9..11 lastBeatType(含 6=fled_or_draw)`、`b12..17`（含 `b14=formerDirectMaster` 零独立 `vars.gm`）、`b18..19` 预留 `0`；和平交谈与归墟首次揭面防复读 100% 归口本地 `extensions._sr`（和平交谈 `WXM1 +0`）；`encodeSaveCode` 剥离 `_br/_sr/_srt/_dq`；`save.ts` 新增 `validateNpcOverrides`；`WXM1` 实盘基线锚定 `2,909 / 3,000`。 |
| **`DEC-120-02`** | **`bounty_target_*` 清理与正邪对称活水池** | `combat.ts` 停写 `bounty_target_*` 入 `npcOverrides` 且禁写 `m` 给 `npc_p3_escort_bandit_1..4` 与雪豹；`reconcileStateWithRegistry` 幂等清老档残留 `bounty_target_*`；活水池盲区放宽覆盖 `isTransientFoe && (tp === 'arrogant' \|\| tp === 'proud_polite')`（正邪 24 悬赏对称）；大后期 `exp>=120万` 轻敌活水主阵地为 24 悬赏，`沧溟总魁` 走枭雄硬核对决。 |
| **`DEC-120-03`** | **四层可持续扮猪吃虎、纯名词 `resolveSafeFameName` 与真驻颜锁** | `playerTrueRealm` 复用 `computeBestLearnedCombatEffLevels`（去 `exp` 项）；`isVisuallyAgeless = apparentAge<=34 && (age-apparentAge>=12)`（年少宗师归 `sense_unfathomable`）；`LEAP_CROSS_SECT` 加 `curSect !== npcSectCode`，战后同步全部观测位守 `Red-11`，低眼界旧识跃迁延迟至首击；`resolveSafeFameName` 独立纯人物名词回退表（按兵种选字、抗卸装、零 `那位` 前缀、复用 `forge.ts` 码点禁词）；1 合秒杀有效交锋改判 `playerActions>=1 \|\| roundsFought>=1`，第 1 合无冷却死锁，`b0..3=mh/mc/mp/mr`。 |
| **`DEC-120-04`** | **零冗余图谱、6 份隔离 YAML 分片与零冒号 ID** | 4 圈同组边自动推导 + 12 显式边（含 2 `E6_ALIAS_OF`）；5 组写手独占 **6 份** YAML 分片（Partial Shard + Merged Bank 双阶 Schema + pack-generic 按键路由）；**全量消除冒号 ID**（`bty_<archId>` / `group_liuling` / `sect_xuanzhen` / `bty_xuanzhen`）；声线与称谓全闭环（`v_zen_monk->monk`、增 `taoist/senior`、8 良民全阶段锁 `R9_CIVILIAN_DUEL`、`陆小胖` 移入 `v_jianghu_ranger`、补 22 名宿跨组锚卡与 `ref_title`、Squad A `pri:-1` 兜底 vs B/C/D `pri:0`）；`registry.ts` 严禁新增 `./schemas.js` import。 |
| **`DEC-120-05`** | **严格 CQRS 战外三触点与三主题真实 CSS 契约** | `selectDialogueTextFrame`/`selectSceneTextView`/`selectNpcTextSheet` 100% 纯只读；`room_ambient` 仅 `enterNodeAndEmit`（增确定性 20% 门控锁死静默率 `>=80%`）；`talk_open` 仅 `engine.ts TALK_NPC` 暂存 `extensions._dq` 经 `formatDialogueBlock` 映射 `TextBlock.quote` 并支持 4 处 `replaceOpeningLine`；`lookAttitude` `8~14` 字行内 `--ink2` 覆及悬赏；CSS 修正为真实 `--ink/--ink2/--ink3/--ln/--bd/--bg2/--bgp/--acc/--rt4`，冻结 `.ct-q` 细框、`.sn-q` 统一字号主墨对比度、块内三层插槽、`at===1` 防剧透门控、`gameStore L1117/L1131` 回放与 `isMidSpar` 零闪屏；`cli-runner` 0 改动。 |
| **`DEC-120-06`** | **Wave 0 实盘安全瘦身与 Day-1 `idx>=138` 兜底律** | **彻底移除 `L-B3`**，`stats.ts` 禁动 `detailHint` 仅下沉 `duelWarning`（保 `'生死决斗'` 与 `can_spar===false` 分支）；授权安全未测 `S1(135)+S2(75~85%)+必要安全S3` 带 4~5 字可读中文兜底实测压至 `code_gzip9 <= 180,800 B`（已纳入 `registry.ts +100~160 B`）；正则门禁限定 `idx >= 138`；全仓 63 份单测 0 修改通过。 |
| **`DEC-120-07`** | **5 层自动化机检、零破测结算与 CI 防超时** | `tsx scripts/check-v120-social-banter.mjs` 挂 `deploy.yml`，覆 Layer 1 拓扑 + Layer 2 `20×63+10` + Layer 3A `9,870` 情境（含 `P15_young_prodigy`）+ **Layer 3B 19 阶段全池穷举** + Layer 4 `400+` 仿真 + Layer 5 `--sample 60`；结算采用零破测方案 A（`sw` 保 `切磋点到为止`+`如常复原`，`duel_win` 保原两主句）；Schema 负例直测子 Schema 防 15s 超时。 |

---

## 四、四波次实施流水与独立 CR 签字追踪表

| 阶段 / 波次 | 负责角色 | `/ws` 任务 ID | 核心门禁与实测指标 | 独立 CR 签字状态 |
| :--- | :--- | :--- | :--- | :---: |
| **Phase 0 · Spec v1.0 -> v1.1 与双路 Spec CR** | `req-align-auditor` + `v120-cr-eng` + `v120-cr-ux` | — | R2 双路全票签发 `SPEC-SIGN-OFF: PASS (P0=0, P1=0)`（`#1297` / `#1298`）；`#1318` 补录 Spec v1.2 透明包体校准 | **`2/2` PASS** |
| **Wave 0 · 前置瘦身与契约冻结** | `v120-wave0-slim` + `req-align-auditor` + `v120-cr-eng` | `20270102_v120_wave0_pre_slimming_gate` | 实测 `code_gzip9 = 180,588 B`（`-2,976 B`）、`world_gzip9 = 128,124 B`、`306/306` 逐字保真、`anping-demo` 0 diff、63/63 全绿 | **SEALED (`81/81`, `#1303/#1304` PASS)** |
| **Wave 1 · 双引擎子系统、前端轻渲染与机检骨架** | `v120-wave1-core` + `v120-cr-eng` + `req-align-auditor` | `20270102_v120_wave1_social_banter_engine_and_ui_foundation` | R3 实测 `code_gzip9 = 189,610 B`（`<= 190,000 B < 192,512 B`）、`L4 = 407`、`inhales = 79`、66/66（406/406）全绿 | **SEALED (`82/82`, `#1331/#1332` PASS)** |
| **Wave 2 · 五组写手并行内容创作与全矩阵扫雷** | `v120-w2-squad-{s,a,b,c,d}` + 三路 CR-2 | `20270103_v120_wave2_five_squad_corpus_authoring` | R2 实测 `2,856` 模板、`9,945` 情境 + 全 19 阶段 3B + `407` 实战 0 违规（`5.41s`）、`world_gzip9 = 211,651 B (206.69 KiB <= 220 KiB < 256 KiB)`、`.github/workflows/deploy.yml` 已挂非 seed 门禁 | **SEALED (`83/83`, `#1364/#1365/#1366` 3/3 PASS)** |
| **Wave 3 · 联调、三主题 8 帧高清实拍与封版发布** | `v120-release-mgr` + 三路 CR-3 | `20270103_v120_release_screenshots_and_verify` | 全量 13+ 项 WSL 门禁全绿、`code_gzip9 = 189,610 B <= 190,500 B < 192,512 B`（GNU `188,975 B`）、`world_gzip9 = 211,651 B (206.69 KiB <= 220 KiB < 256 KiB)`、双构建 SHA-256 一致、8 帧三主题实拍全过、3 处单测版本断言迁 `1.2.0`、`anping-demo` 0 diff | **SEALED (`84/84`, `#1371/#1372/#1374` 3/3 PASS)** |

### CR-3 发布终审三方终签归档（`3/3 PASS`）

| 审查角色 | 职责范围 | 终审报告路径 | 签字结论 |
| :--- | :--- | :--- | :---: |
| **`v120-cr-ux`** | 三主题 8 帧 `360×780 @ 2x` 高清实拍逐帧像素与文学/节奏终审 | [wave3-release-cr-ux.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/wave3-release-cr-ux.md)（`#1372`） | **`PASS (P0=0, P1=0)`** |
| **`v120-cr-eng`** | 包体/双构建哈希/`WXM1`/老档/CI 超时/红线零改动独立工程复核 | [wave3-release-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/wave3-release-cr-eng.md)（`#1374`） | **`PASS (P0=0, P1=0)`** |
| **`req-align-auditor`** | 需求闭环、版本升格、文档一致性与 `/ws` 验收报告终审 | [wave3-release-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/wave3-release-cr-pm.md)（`#1371`） | **`PASS (P0=0, P1=0)`** |

---

## 五、包体与核心门禁实测追踪账本

| 里程碑 / 波次 | CSS `gz9` (B) | JS `gz9` (B) | `code_gzip9` (B) | 相对 `v1.1.6` Delta (B) | 距 `192,512 B` 余量 (B) | `world_gzip9` (B) | 单测与机检状态 | CR / `/ws` 状态 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- | :---: |
| `v1.1.6` 线上基线（`main @ 304b568`） | `4,498` | `179,066` | **`183,564`** | `0` | `+8,948`（旧线 `+756`） | `123,985` | `63/63` (`391`), `786/0/0 + M5F 92/0/0` | `80/80` Sealed (`6/6` SRI OK) |
| Wave 0 · 前置瘦身（实测封存） | `4,498` | `176,090` | **`180,588`** | `-2,976` | `+11,924`（旧线 `+3,732`） | `128,124` | `63/63` (`393`), `demo` 0 异常 | **`81/81` Sealed (`#1303/#1304` PASS)** |
| Wave 1 · 双引擎与轻渲染（实测封存） | `4,604` | `185,006` | **`189,610`** | `+6,046` | `+2,902` | `148,384` | `66/66` (`406`), `L4=407`, `inhales=79` | **`82/82` Sealed (`#1331/#1332` PASS)** |
| Wave 2 · 五组内容合拢（R2 终态封存） | `4,604` | `185,007` | **`189,611`** | `+6,047` | `+2,901` | **`211,651`**（`206.69 KiB <= 220 KiB`） | 非 seed `2,856` 模板 / `9,945` / `407` 0 违规（`5.41s`） | **`83/83` Sealed (`#1364/#1365/#1366` 3/3 PASS)** |
| Wave 3 · `v1.2.0` 终审封版（`RELEASED`） | `4,604` | `185,006` | **`189,610`**（GNU `188,975`） | `+6,046` | `+2,902` | **`211,651`**（`206.69 KiB <= 220 KiB`，GNU `209,494`） | 全 13+ WSL 门禁全绿、`66/66` (`406`)、`check:social-banter 5.15s`、8 帧实拍 PASS | **`84/84` Sealed (`#1371/#1372/#1374` 3/3 PASS)** |
