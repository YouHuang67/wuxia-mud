# `wuxia-mud` `v1.1.6` 全周期需求对齐与研发总控台账

- **目标版本**：`v1.1.6`（十进制递增自线上基线 `v1.1.5` `main @ c3b3a7a`）
- **开发分支**：`feat/v1.1.6-bounty-map-guide-combat-tags`（切自 `main @ c3b3a7a`）
- **全流程独立需求对齐与发布总控**：`req-align-auditor`（全周期需求对齐与 PM 总控）& `v116-release-mgr`（Wave 3 十进制升版 `1.1.5 -> 1.1.6`、文档刷新与全量 12 项 WSL 门禁验真）
- **当前阶段**：**`SEALED / RELEASED（80/80）`**——Spec v1.2 已获双路终签 PASS（`v116-cr-ux` R2 `#1210` + `v116-cr-eng` R3 PASS）；Wave 1 已获 R2 双路全票 PASS 并 `0444` 封存（`78/78`）；Wave 2 已获 R2 三方无条件放行（`req-align-auditor` `#1243`、`v116-cr-ux` `#1253` 8/8 高分实拍、`v116-cr-eng` `#1254` `P0=0/P1=0/P2=0`）并 `0444` 封存（`79/79`）；Wave 3（`20270102_v116_release_and_verify`）完成十进制升版 `1.1.5 -> 1.1.6`、全套文档刷新、验收报告落盘与全量 12 项 WSL 门禁一枪全绿（`code_gzip9 = 183,564 B` 反低于 `v1.1.5` `-527 B`），并获双终审发布 CR 全票 `RELEASE-SIGN-OFF: PASS (P0=0, P1=0, P2=0)`（`req-align-auditor` `#1262`、`v116-cr-eng` `#1263`）与 `@coordinator` 正式签发上线指令（`#1264`），现封存 `20270102_v116_release_and_verify` 至 `80/80`（`Active = 0`）、快进合入 `main`、打标 `v1.1.6` 并经代理推送部署与线上 `6/6` SRI 验真。

---

## 一、触发来源与全周期历史约束锚定

### 1.1 用户本轮一手原话与实拍凭证

| 需求维度 | 用户原始诉求与实机凭证 | 对应规格支柱 |
| :--- | :--- | :--- |
| **银两获取常理与去墨迹** | 实机图 [media_1798862251692_66738208.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798862251692_66738208.jpg)（`235.8万` 经验却仅 `14,420两`，卡在 `2万` 初铸）：「金钱这块有什么好的获取方案符合常理的，纯靠挂机又墨迹，切磋赢拿钱又比较奇怪，分析一下」 | 支柱一（切磋 `0` 银两 + 快缉悬赏 `* 18` 基准 5 环 `2.5万` 封顶 + 驿道 4 档护镖 + 沈少游兼当铺且有赃物置顶 + 剑炉 2 步直达 + 克制盘缠挂机） |
| **高频多样真决斗** | 「悬赏是会频繁刷出各种npc给打吗，这样避免每次都是切磋没有决斗」 | 支柱一（24 套正邪流派单字段 ID + `2/3` 恒等拆分解锁 Tier 2/3 绝招 + 4 档兵刃 + 2 档起 `master` AI + 4 档护镖强制真决斗 + 7 室外白名单 + 豁免切磋试探弹窗） |
| **全悬赏/全任务地图指引** | 「以及不管悬赏还是任务之类可以有地图指引方便找，联网检索调研分析并组织subagent处理以及确保有单独subagent去把控全程对齐需求处理好」 | 支柱二（29 条 `rumor_guides` 统一固化于 `pack3` + BFS 轻功联运 + 县衙补锚 + 双段 `.gd-bar` + 罗盘 `.cp-n` 保 `cp-g` 零裁切 + 抽屉 `[引路]` 与地标置顶） |
| **战斗多样化且克制状态标签** | `v1.1.5` 实机图 [media_1798864898848_6433f1bb.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798864898848_6433f1bb.jpg)（第 11 合切磋风百炼双卡空荡）：「人物状态描述太单调了，相互打斗中应该有多样化的状态标签，但也不能太复杂看不过来」 | 支柱三（保 `v1.1.5` 主档稳锚 + 三路单一真源解封 `回稳`/`寒毒`/`自滞` + 12 枚全活高频 YAML 虚线态势签 `font-weight:400` + 三态单侧保持杜绝跳动 + `<=maxCap` 防折行 + 极限头高 `<=204px`） |
| **合版推进批示** | 「组织 subagent 在下一个版本一块优化好」 | 全三支柱 + Step 0 瘦身合并发版 **`v1.1.6`** |

### 1.2 从 `transcript.jsonl` 补回的 6 项 Compaction 历史铁律（全流程强制核查）

1. **0~1 小时/天轻松休闲节奏**（绝不硬核、不墨迹、比较爽的方案）；
2. **挂机慢、手动快；挂机通用、手动专项**（主动行侠效率保持挂机 `13~25x`）；
3. **第一性原理 + 奥卡姆剃刀 + 低理解成本**（零新增底部 Tab / 常驻行，大白话零黑话）；
4. **纯正传统武侠《白金英雄坛说》底座**（零仙侠/法术、零吃喝惩罚、切磋点到为止严格 `0` 银两）；
5. **绝对纯文字零图形零 Emoji 零进度条 + 三主题 WCAG AA**（继承 `v1.1.4` 战内去数值与 `v1.1.5` 零条写实状态）；
6. **十进制版本号 + 专人需求对齐把关 + 多轮独立并发交叉 CR + 高清实拍与线上 `6/6` SRI 验真**。

---

## 二、规划、调研、Spec CR 与固化产物归档

| 阶段 / 轨道 | 负责角色 | 交付文档路径 | 核心结论与状态 | 状态 |
| :--- | :--- | :--- | :--- | :---: |
| **压缩后需求审计 & 交叉复核** | `req-align-auditor` | [post-compact-requirements-audit.md](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/scratch/v116-analysis/post-compact-requirements-audit.md) | 全 120 条原话审计 + 补回 6 项压缩铁律 | **DONE (`#1173/#1179`)** |
| **四路只读调研底稿** | `v116-{bounty-duel,map-guide,combat-tags,bundle-budget}` | `scratch/v116-analysis/research-*.md` | 四路源码/拓扑/竞品/产物联合实测完成 | **DONE (`#1196~#1199`)** |
| **独立工程 Spec CR (R1/R2/R3)** | `v116-cr-eng` | [spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/spec-cr-eng.md) | R1（`5×P0+6×P1+4×P2`）与 R2（`1×P0+1×P1+1×P2`）全清入 Spec v1.2，R3 终签 **`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`** | **PASS (R3)** |
| **独立 UX Spec CR (R1/R2)** | `v116-cr-ux` | [spec-cr-ux.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/spec-cr-ux.md) | R2 终签 **`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**（#1210 括号去重微项亦已顺手吸收） | **PASS (`#1210`)** |
| **冻结设计规格书（Spec v1.2）** | `req-align-auditor` | [v116-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-design-spec.md) | 双路终签冻结并已全量实装交付 | **IMPLEMENTED** |
| **仓内单一真源实施详表** | `req-align-auditor` | [v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md) | 固化附表 A~E（24 流派/4 匪首/29 传闻/12 态势/Step 0 白名单），R2 双路验真零差错 | **VERIFIED** |
| **Wave 1 / Wave 2 / Wave 3 CR 与验收报告** | `req-align-auditor` + `v116-cr-eng` + `v116-cr-ux` + `v116-release-mgr` | [wave1-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave1-cr-pm.md)、[wave1-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave1-cr-eng.md)、[wave2-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave2-cr-pm.md)、[wave2-cr-ux.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave2-cr-ux.md)、[wave2-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave2-cr-eng.md)、[v116-acceptance-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/v116-acceptance-report.md)、[wave3-release-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave3-release-cr-pm.md)（**PASS `#1262`**）、[wave3-release-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave3-release-cr-eng.md)（**PASS `#1263`**） | Wave 1 R2 双票 PASS（`78/78` Sealed）；Wave 2 R2 三方 PASS + 8/8 高分实拍（`79/79` Sealed）；Wave 3 全量 12 项门禁一枪全绿且双终审 CR 全票 PASS（`#1262`/`#1263`），已封存至 **`80/80`** 并合入发布 | **SEALED (`80/80`)** |

---

## 三、已锁定核心裁决表（`DEC-116-01..07`，Spec v1.2 校准定案）

| 裁决 ID | 核心议题 | Spec v1.2 冻结终裁（已吸收 R1+R2 全部审查项） |
| :--- | :--- | :--- |
| **`DEC-116-01`** | **包体先瘦身后增量（Step 0）** | 分波零冲突落地 `world_copy`（严禁 `.default(...)`、条件展开守 `anping-demo` 0 diff）+ `L-A1/A2/A4/A5(26条)` + `L-B1(ignoreBOM:true)/B2/B3/B4`；移出 `forge.ts:L71,L79`、锁定 6 处 `demo/mock` 关键字兜底与 `ui[0..12]` 逐字一致；固化 `forge.ts` `lastIdx=49`；保守终值 `183,115 ~ 183,735 B <= 184,120 B < 184,320 B`（`L-A6/L-A7` `-632 B` 缓冲，`vite.config.ts` 0 diff）。 |
| **`DEC-116-02`** | **动态悬赏真决斗多样性与快缉** | 24 套单字段 ID 固化于 `pack3/patches.yaml`（`R8/E6 min_tier=3`）；等级改精确恒等式 `ceil(2*eff/3)` + `(eff-sp)*2` 且全流派配同档 `unarmed`；`anping_yamen` 补锚 + 7 室外白名单；**保留 `* 18` 赏银基准** + 5 环连缉（悬赏卡/弃单明示）+ 正邪对称 `+15%`（同步人物页 `<=96` `'魔道恶名，暗榜悬赏赏银 +15%'`）+ `25,000` 封顶 + A1 整单领赏；豁免悬赏 `duelConfirmSpec` 切磋试探弹窗。 |
| **`DEC-116-03`** | **驿道护镖、兼营当铺与盘缠挂机** | 沈少游 `mode: both` + 有可当物时典当置顶货架之上 + 润色人设对白；4 档孤立护镖匪首全字段固化附表 B（经 `pack3/patches.yaml` `dialogue_patches` 挂载，三档加上限 `<1,200k`、选项标推荐经验/决斗/镖银、0 虚冷、`combat.ts:L207` 纳入 `0.4x` 缩放、`L2152` 精确收窄为 `bounty_target_ \|\| (role_tag === 'hostile' && !npc.is_boss)` 保护归墟双 Boss）；挂机盘缠 `36*(1+0.3r+0.015r^2)`；剑炉缺银补 2 步直达引路。 |
| **`DEC-116-04`** | **全图统一 BFS + 轻功联运地图指引** | 全部 29 条 `rumor_guides` 统一放 `pack3/patches.yaml`（附表 C，吸收 3 处精准阶段优化）；纯函数 `planTravelRoute`（省步 `>=2` 才飞）/ `selectMapGuidance` / `selectQuickLandmarks` + `SkillTeacherHint.nodeId`（原 `selectNextStepHint` 0 破坏）。 |
| **`DEC-116-05`** | **探索与抽屉零拥挤纯文字导航 UI** | 回退路径保留 `data-testid="next-step-hint"`；`.gd-bar` 拆两段保步数 `nowrap`（`title===nodeName` 省括号重复）、直达写 `速行即达`、到房写 `已抵达·点「NPC」`、锁死 `<=2` 键互斥、仅 `kind!=='pin' && hp<40%` 才退让；`ACCEPT_BOUNTY` 清钉选并自动收屉；罗盘 `ex.label` 包 `.cp-n` 保 `cp-g` 零裁切；地图 `常用地标` 上移至轻功之上、江湖总览落锚点/隐本区/灰显 `暂未通路`、传闻用 `.cl-row` 分行。 |
| **`DEC-116-06`** | **战斗双层克制状态标签（方案 A）** | 保 `v1.1.5` 主档与 `.vs-m`；三路单一真源 `collectCombatStatusItems` 同步 `pf===null`/Beat 1-2/`combat_help`（补 `自滞`/`寒毒` 释义与显式样式）；`CombatFrameSnapshot.pt` 三态单侧保持协议（`0`=沿用、`-1`=清零）+ `gameStore` 内存 `lastPt` 归并；收敛为 **12 枚全活高频签**（`刚遭重创` 严卡 `relTier>=3` 或 `<40%`、补 `受创吃痛`/`稳步进招`、`背水反扑` 改古金、`吐纳调息` 去撞名、`运劲蓄势` 加 `fpSpent>0 && maxFpPlus>0` 守卫）；`.vs-pt` `font-weight: 400`；超限仅渲 `maxCap-1 + "+N"` + `padding: 1px 6px` 保极限头高 `<=204px <= 210px`。 |
| **`DEC-116-07`** | **全仓 14 份必迁测试与自由迭代池** | 精确锁定 Wave 1 8 份 + Wave 2 6 份必迁测试与行号（含 `v111:L796-L881` 3 参迁移、`v108:L279-280` 与 `v105:L208` `*StunFromTarget=true`，严禁改动 `queries.ts` `'定身中'`）；`[80]` 历史 2 项微衔接留自由迭代池。 |

---

## 四、实施流水与独立 CR 签字追踪表

| 阶段 / 波次 | 负责角色 | `/ws` 任务 ID | 门禁与实测指标 | 独立 CR 签字状态 |
| :--- | :--- | :--- | :--- | :---: |
| **Phase 0 · Spec v1.0 -> v1.2 与双路 Spec CR** | `req-align-auditor` + `v116-cr-eng` + `v116-cr-ux` | — | `v116-cr-ux` R2 `PASS`（`#1210`）；`v116-cr-eng` R1+R2 全清入 Spec v1.2 + 附表 A~E，R3 终签 `PASS` | **`2/2` PASS** |
| **Wave 1 · Step 0 瘦身 + Schema/YAML + 引擎** | `v116-wave1-dev` + `req-align-auditor` + `v116-cr-eng` | `20270102_v116_wave1_schema_content_engine_slimming` | R2 闭环 `破霜狼坞`/`破铁棘坡` + 3×P2：`code_gzip9 = 183,175 B <= 183,500 B`、`world_gzip9 = 119,734 B`、`anping-demo` `0` diff、`62/62` 文件 `387/387` 用例、原 `786/0/0` + `Gate-M5F` `92/0/0` | **SEALED (`78/78`, R2 双票 PASS)** |
| **Wave 2 · 前端瘦身 + 地图指引 + 动态状态签** | `v116-wave2-web-dev` + `req-align-auditor` + `v116-cr-ux` + `v116-cr-eng` | `20270102_v116_wave2_web_guidance_combat_tags_ui` | 含 `#1233` 授权 `world_copy.x[0..137]` 安全瘦身 + R2（`#1251`）闭环 `W2-UX-P1-01` `.rw` 居中与重拍 Shot 8、`W2-ENG-P1-01` 全可读中文兜底与回归用例：`code_gzip9 = 183,564 B <= 183,800 B`、`world_gzip9 = 123,985 B`、`63/63` 文件 `391/391` 用例、`VIEWPORT_SMOKE_OK`（`barCount=0`, `headerHeight=116`, `anchorCount=10`）、8/8 高分实拍通过 | **SEALED (`79/79`, `#1243`/`#1253`/`#1254` 三方 PASS)** |
| **Wave 3 · 十进制升版 `1.1.6` + 12 项门禁验真与发布** | `v116-release-mgr` + `req-align-auditor` + `v116-cr-eng` | `20270102_v116_release_and_verify` | 交付 `#1259`：升版 `1.1.5 -> 1.1.6`（`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变）、全套文档与验收报告刷新、12/12 WSL 门禁一枪全绿：**`code_gzip9 = 183,564 B`**（JS `179,066 B` + CSS `4,498 B`，GNU `gz9 = 183,010 B`，较 `v1.1.5` 净降 `-527 B`）、`world_gzip9 = 123,985 B`、`sw_sri = 6/6`、`zod_leaks = 0`、`dist-pwa/cap` JS SHA-256 一致且命中 `"1.1.6" × 2 / "1.1.5" × 0`、`anping-demo` & `pnpm-lock` 0 diff、`/ws doctor` 0/0；获双终审 CR 全票 PASS（`#1262`/`#1263`）与 `@coordinator` 签发上线指令（`#1264`） | **SEALED (`80/80`, `#1262`/`#1263` PASS, 正式发布 `v1.1.6`)** |

---

## 五、Wave 1 / Wave 2 / Wave 3 实测指标与包体追踪账本

| 里程碑 / 波次 | CSS `gz9` (B) | JS `gz9` (B) | `code_gzip9` (B) | 相对 `v1.1.5` Delta (B) | 距 `184,320 B` 余量 (B) | `world_gzip9` (B) | 单测与平衡门禁 | `/ws` 与 CR 状态 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- | :---: |
| `v1.1.5` 线上基线（`main @ c3b3a7a`） | `4,362` | `179,729` | **`184,091`** | `0` | `+229` | `112,220` | `61/61` (`381`), `786/0/0` | `77/77` Sealed |
| Wave 1 R2 · Step 0 + Schema/YAML + 引擎（`#1224`） | `4,362` | `178,813` | **`183,175`** | `-916` | `+1,145` | `119,734` | `62/62` (`387`), `786/0/0 + M5F 92/0/0` | **`78/78` Sealed** (R2 双票 PASS) |
| Wave 2 R2 · 前端三支柱 + `#1233` 瘦身 + 8 图（`#1251`） | `4,498` | `179,066` | **`183,564`** | `-527` | `+756` | `123,985` | `63/63` (`391`), `barCount=0, h=116` | **`79/79` Sealed** (`#1243`/`#1253`/`#1254` PASS) |
| Wave 3 · 升版 `1.1.6` 终审封版（`#1262`/`#1263`/`#1264`） | **`4,498`** | **`179,066`** | **`183,564`** | **`-527`** | **`+756`** | **`123,985`** | **12/12 WSL 门禁全绿**（GNU `gz9 = 183,010 B`） | **`80/80` Sealed (`Active = 0`, `#1262`/`#1263` PASS, 正式发布 `v1.1.6`)** |
