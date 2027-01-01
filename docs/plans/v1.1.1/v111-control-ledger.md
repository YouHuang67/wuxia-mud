# `wuxia-mud` `v1.1.1` 全流程进度、预算与风险闭环总控台账

- **目标版本**：`v1.1.1`（按十进制逢十进位自 `v1.1.0` 递增；基线 `main @ aba41d9`，开发分支 `feat/v1.1.1-skills-ui-combat-ai`）
- **台账总控**：`v111-pm-controller`（PM & Risk Director，专职进度把控、需求防偏、规格收敛与多轮 CR 缺陷闭环；严格只读产品源码）
- **规格、调研与审查归档目录**：
  - 三路调研：[research-skill-tier-ui.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-skill-tier-ui.md)（`#923`）、[research-hero-combat-diversity.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-hero-combat-diversity.md)（`#924`）、[research-auto-ai-and-combat-risks.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-auto-ai-and-combat-risks.md)（`#925`）
  - 冻结设计规格书（**Spec v1.1 · 双审 PASS 冻结**）：[v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md)
  - Phase 2 Spec CR 报告：[spec-cr-domain.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/spec-cr-domain.md)（R2 PASS `#937`）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/spec-cr-eng.md)（R2 PASS `#936`）
  - Wave 1 R1 CR 报告：[cr-domain-wave1-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-domain-wave1-r1.md)（PASS `#944`）、[cr-eng-wave1-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-eng-wave1-r1.md)（PASS 附 3×P2 `#946`）、[cr-adversarial-wave1-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-adversarial-wave1-r1.md)（REQUEST CHANGES `3×P1 + 2×P2` `#947`）
  - Wave 1 R2 终验报告：[cr-eng-wave1-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-eng-wave1-r2.md)（PASS `#961`）、[cr-adversarial-wave1-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-adversarial-wave1-r2.md)（PASS `#964`）、[fuzz-wave1-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/fuzz-wave1-report.md)（**7,840 场 / 87,217+ 回合 / 34,048 次双轨存读档 7/7 不变量 0 违例 `FUZZ-SIGN-OFF: PASS` `#966`**）
  - Wave 2 R1/R2 CR 报告：[cr-domain-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-domain-wave2-r1.md)（R1 PASS `#979`，**R2 PASS `#992`**）、[cr-eng-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-eng-wave2-r1.md)（R1 REQUEST CHANGES `#981`，R2 复审中）、[cr-adversarial-wave2-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-adversarial-wave2-r2.md)（**R2 PASS `#993`**）；PM R1/R2 PASS
- **当前阶段**：**Wave 1 已封存（`64/64` Sealed `0444`）；Wave 2 R2 收口已交付（`#987`，`code_gzip9 = 183,791 B`、`53/53` 文件 `324/324` 用例），Domain R2 (`#992`)、Adversarial R2 (`#993`) 与 PM R2 三方已签 PASS，待 Eng R2 签字后立即 `/ws seal` 封存 Wave 2 进入 Wave 3 `v1.1.1` 发布**

---

## 一、仓库基线与 Wave 1 实测一手核验

| 基线 / 阶段项 | `v1.1.0` 基线（`main @ aba41d9`） | Wave 1 一手实测（`feat/v1.1.1-skills-ui-combat-ai`） | 核验命令 / 依据 | 状态 |
| --- | --- | --- | --- | --- |
| Git 分支与白名单 | `main @ aba41d9`，tag `v1.1.0` | `feat/v1.1.1-skills-ui-combat-ai`；禁改路径（`apps/mobile-web`、`content/core`、`anping_demo`、`pnpm-lock.yaml`、`vite.config.ts`、5 份 `package.json`）严格 **0 diff** | `git diff main -- <forbidden>` | PASS |
| `/ws` 任务板健康度 | `63/63` Sealed，`Active = 0` | `20270101_v111_wave1_engine_content_ai` **已封存（`64/64` Sealed `0444`）**；`ws.py doctor` `0 errors, 0 warnings`；`BOARD.md` 同步 | `ws.py seal` / `doctor` / `board --check` | **SEALED 64/64** |
| 代码包体（`code_gzip9`） | `184,107 B`（CSS `4,186` + JS `179,921`，余 `+213 B`） | **R2 实测 `183,827 B`**（CSS `4,186` + JS `179,641`，较 `main` 净降 **`-280 B`**，距 Wave 1 门禁 `183,950 B` 余 `123 B`，距 `184,320 B` 硬上限余 **`+493 B`**） | `wsl-pnpm.sh check:pwa-artifacts -- --all` | PASS |
| 世界数据包体（`world_gzip9`） | `105,761 B`（余 `+156,383 B`） | **`109,605 B`**（`wuxia-world.7d223a649692.json`，余 **`+152,539 B`**；注：`dist-cap` 留待 Wave 2/3 合流重编） | `wsl-pnpm.sh check:pwa-artifacts -- --all` | PASS |
| PWA 完整性与零泄露 | `sw_sri = 6/6`，`zod_leaks = 0` | **`sw_sri = 6/6 sha256 verified (0 mismatches)`**，**`zod_leaks = 0`** | `wsl-pnpm.sh check:pwa-artifacts -- --all` | PASS |
| `anping-demo.bundle.json` 冻结 | SHA-256 `BBE50409...6038CB6` | SHA-256 **`BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`**（0 diff，`'ui_guide' in demo === false`，8 技能 / 1 绝招） | `Get-FileHash` + Python 校验 | FROZEN-PASS |
| `wuxia-world.bundle.json` 内容 | 49 技能 / 26 绝招（22/37 门） | **49 技能 / 52 绝招（37/37 非基本可装配武学）**，`ui_guide` 与 `VersionUpdateBar.tsx` `GUIDE_RAW` 逐字相等（`792 === 792`），`deriveSkillTier` 精准 `9/6/14/20` | Python 脚本逐字段核验 | PASS |
| 平衡门禁（`content:balance-check`） | `610` 场 / `0` 平 / `0` 异 | **R2 实测 `690` 场 / `0` 平局 (`0.00%`) / `0` 异常**（`Gate-M6A` 扩至 8 流派含纯空手 `80` 场胜率 **`96.3%`**、`avgArmedSparMinFp=86.0%`、单场景 `>=70%` / 总 `>=75%` / `freeInRound<5` 全绿） | `#953` WSL 全量实跑 + `check-balance.mjs` 一手核验 | PASS |
| 单元测试覆盖 | `50/50` 文件 `308/308` 用例 | Schema `6/6 (32/32)`、Engine `24/24 (174/174)`、CLI `3/3 (7/7)` 全绿；**一手实跑 `mobile-web` `18/19 (102/103)`**，唯一失败确系 Spec `§5.5.1` 预期 Wave 2 交接断言 `v105-flat-specials:L318`（`归元固气` 已上线） | `wsl-pnpm.sh --filter @wuxia/mobile-web test` + `#939` | PASS（符合 Wave 2 交接契约） |

### Wave 1 平衡微调 PM 专项备案（已审查裁定：合理可控，正式核准）

- **`npc_p3_guixu_mingxin`（明心禅师·归墟大宗师）气血 `3000 -> 3750`**：修复 `check-balance:L314` 免合误计回合且全流派扩充至 52 招后，原 `3000` 血触发 `Gate-M5` 归墟终极 Boss 最低 `12` 回合下限；调至 `3750` 后与同级双绝 `黑衣剑尊`（`3750`）完全对称，实测 `winRate = 93% (minSect = 75%), avgRounds = 12.9`（跨派宗师 `100% / 13.2合`，`Gate-M6A` `14/14 = 100%`），手感与门槛均衡。
- **5 项新增绝招数值微调（均在 Spec v1.1 裁决 4 授权范围内）**：`柔剑缠锋` `1.15x+12 -> 1.22x+15`、`镇岳刚气` `pdef+22/str+12 -> +20/+10`、`破军冲阵` `cd3 1.0x+16 -> cd4 0.88x+12`、`断浪孤斩` `cd3 1.85x+28 -> cd4 1.25x+16`、`惊澜破岸` `cd3 1.55x+22 -> cd4 1.32x+16`——令 7 派 DPS 偏差收紧至 `-12.7% ~ +15.5%`（全员稳守 `<= ±18%`），`680/0/0` 全绿。

---

## 二、用户原始需求逐条核对表（防遗漏、防漂移）

| 需求 ID | 需求域 | 用户原始诉求与验收核心 | 对应规格章节（Spec v1.1） | 目标 Wave | 当前状态 | 阶段核验 / 关闭证据 |
| --- | --- | --- | --- | --- | --- | --- |
| `REQ-A1` | 技能品阶与色板 | 4 档纯数据品阶（`9/6/14/20`）、三主题水墨 AA `>= 4.70:1`（宣纸 `--acc #7F500F`）、单字槽位标与非纯色双编码 | `§2 裁决 2`, `§4.6`, `§5.2`, `§5.3.1` | Wave 1 + Wave 2 | **Wave 1 SEALED / Wave 2 PM-PASS** | `tokens.css:L16` `--acc: #7F500F`、`.sk-t1..3/.sk-c2..3`、`PureTextOverlaySheet` 单字槽标 + 3 主题真机截图（`v111-1..3`）高清目检 PASS |
| `REQ-A2` | 技能稳定排序 | 武学页与 19 师父抽屉按全静态品质键排序 + `T0` 基本功经典序全端统一，0 跳位，适配 `viewport-smoke:L675-707` | `§2 裁决 2`, `§4.6`, `§5.3.1`, `§5.5.1` | Wave 1 + Wave 2 | **Wave 1 SEALED / Wave 2 PM-PASS** | 武学页与玄微/周教头抽屉全消费引擎全静态排序，T1-T3 `学 绝·/上·/入·` 去双中点、T0 保留 `学 · 基本XX`，`v111-4` + `viewport-smoke` + 回归单测 0 跳位 PASS |
| `REQ-A3` | 装配效果与绝招预览 | 同口径内功 `curReachableHp`、未持兵刃省 `(+Δ)`、轻功含 `架+N`、被动内联、方案 A 绝招预览保留 `skill-actives-line-*` | `§5.3.2-5.3.3`, `§5.5.1` | Wave 2 | **Wave 2 R2 PM-PASS** | `PureTextOverlaySheet.tsx:L370-371,441-505,585-602` 全量实装；R2 消除 `学识与被动` 次行前导中点并重拍 `v111-3` 高清目检 PASS（Domain R2 `#992` PASS） |
| `REQ-A4` | `[新]` 标识生命周期 | `WallIdleMeta.newSkills` 全路径透传 + `GameStoreState.newSkills` 响应化 + 全离页入口批清 + `level 0->1` 差分 + 底栏无括号 `<=52.8px` | `§5.4.1-5.4.2` | Wave 2 | **Wave 2 R2 PM-PASS** | R2 补齐共享 `isStaleTab` 多标签防回滚守卫与「卸下」单消 + 双标签单测；全链路 100% 闭环 |
| `REQ-B1` | 英雄坛绝招多样化 | 三槽协同 `2~4` 招封顶，Tier A 25 招（`定岳双推`）+ Tier B `归元固气` 共 52 招，激活 6 项沉睡机制，`anping-demo` 0 diff | `§2 裁决 4`, `§4.1-4.2` | Wave 1 | **CLOSED (SEALED 64/64)** | `37/37` 门 `52` 招闭环（7,840 场 52/52 实放零违例），`anping-demo` SHA-256 0 diff，五方全票 PASS |
| `REQ-B2` | 战斗多绝招移动端排布 | `.cs-g` 2 列防 `XX内·自定1合` 与 5 字招截断 + 奇数 3 招尾键居中 + 缴械 `max-height:112px` 滚动 + 7 帧真机截图验真 | `§5.2.3`, `§5.5.3` | Wave 2 | **Wave 2 PM-PASS（待三路 CR）** | `tokens.css:L263-272` 紧凑双行 0 截断 + 奇数尾键居中 + 112px 滚动兜底；`v111-5 / 6a / 6b` 真机截图高清验真 PASS |
| `REQ-C1` | 智能自动战斗升级 | 6 阶段确定性零作弊 AI：稳杀优先、决斗中毒无条件 `soft_pause`、切磋三窗口吸气（`minActiveCost=0`）、免合先手、比例制择优、切磋持刃 `>=0.25` 门控 | `§2 裁决 5`, `§4.5` | Wave 1 | **CLOSED (SEALED 64/64)** | `auto.ts` R2 闭环，`Gate-M6A` 80 场 96.3% 胜率，Fuzz 95,794 次决策 0 REJECTED / 500 次零作弊全过，五方全票 PASS |
| `REQ-D1` | 复杂战斗防 BUG 专项核查 | `RISK-CBT-01..08` 全闭环：来源布尔、换招与 `AUTO_EQUIP_BEST` 共享锁、敌非跳过递减、敌 AI 感知、非降级叠加、`MAX_STATUS_EVA_BUFF=55`、`gameStore:L617>=5`、换招文案同步、`Gate-M6A` | `§2 裁决 3`, `§4.1`, `§4.4`, `§4.7`, `§5.3.4`, `§5.4.3` | Wave 1 + Wave 2 | **Wave 1 SEALED / Wave 2 PM-PASS** | Wave 1 五方全票 PASS；Wave 2 实装 `gameStore:L612 >= 5`、`ContextQuickTextRow:L231,240,299` 换招文案同步、`PureTextStatusHeader:L52,60,87` `#937` 回稳护栏并经全量单测 PASS |
| `REQ-E1` | 包体安全垫与等价减负 | Wave 1 纯引擎 `OPT-A1/A2/A3a/A4..A6` + Wave 2 `OPT-B1`（`anping_town/patches.yaml` 专属）+ `OPT-A3b/A7/A8`，合流 `<= 183,800 B` | `§2 裁决 1`, `§3`, `§4.1`, `§4.3`, `§5.1`, `§5.5.1` | Wave 1 + Wave 2 | **Wave 1 SEALED / Wave 2 R2 PM-PASS** | PM 一手复测 R2 `check:pwa-artifacts -- --all`：**`code_gzip9 = 183,791 B`**（`<= 183,800 B < 184,320 B`，余 `+529 B`）、`sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5 files (sw=0)` |
| `REQ-E2` | `/ws` 治理与多轮独立交叉 CR | Spec R1/R2 PASS -> Wave 1 五方终验封存 -> Wave 2 交叉 CR -> Round 2 四方终审 -> Wave 3 发布双审与 `/ws` `0444` 封存 | `§6` | 全波次 | 进行中（Wave 2 R1 CR） | Spec R2 双签 PASS；Wave 1 `64/64` Sealed；Wave 2 `/ws handoff` 健康（`doctor 0/0`，`BOARD.md` 同步），PM 复核 PASS 待三路齐报 |

---

## 三、英雄坛正统防魔改红线与工程不可违背约束

1. **基本体系坚守英雄坛正统**：保持四维、六武学槽、三槽出招（`[主攻, 轻功, 内功]`）、`门派 + 基本功 ÷ 2` 威力、`floor(lv^3 / 10)` 成长与传统回合节奏；严禁新增 `CombatStatusKind`（锁定既有 9 种）、严禁抽卡/升星/天赋树/连携槽/非传统武侠能量体系，严守 `Gate-M1` 禁止 `magic` 与 `mp_cost > 0`。
2. **纯正武侠与洁净室红线**：零修真玄幻词、零第三方版权名称、零历史废弃术语，全仓通过 `content:lint`、`check:cleanroom` 与术语防回归测试。
3. **零图形、零 Emoji 与三主题 AA 水墨美学**：`check:zero-graphics` 0 违例；三主题 `paper / night / terminal` 全表面对比度 `>= 4.70:1` + 非纯色双编码，杜绝刺眼霓虹色与警示红混用。
4. **`SaveEnvelope v1` / `WXM1` 100% 向后兼容**：`v0.1.2 ~ v1.1.0` 老档免清档直读；引擎新增 `ActiveCombatState` 字段可选且经严格整数/布尔校验并在序列化时省略 `0`/`false`；`[新]` 标走 `WallIdleMeta.newSkills?` 零侵入引擎与旧档；`createNewGame()` 初始 `flags` 保持 `{}`。
5. **冻结基线与零依赖膨胀**：严禁修改 `content/core/**` 与 `content/packs/anping_demo/**`，`anping-demo.bundle.json` SHA-256 锁定 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` 零变化；`pnpm-lock.yaml` 与 `vite.config.ts` 0 改动。
6. **`code_gzip9 < 184,320 B` 与跨包契约零破坏**：严守 Wave 1 `<= 183,950 B`、Wave 2 合流 `<= 183,800 B`；严禁单侧改名 `.span-*` 或公共 `data-testid`（含 `skill-actives-line-*`）。
7. **确定性与平衡门禁**：战斗与自动战斗 100% 确定性零 RNG；`610` 场原有平衡 + `Gate-M6A` `COMBAT_AUTO_TURN` 全流派回归均须 `draws = 0, anomalies = 0`；`360×780` 7 帧真机截图零裁切、零劈字、零跳位。
8. **字节卫生与 `/ws` + 多轮 CR 纪律**：全仓新建/修改文件 UTF-8（无 BOM）+ LF（`\n`）；全流程通过 `ws.py` 规范流转与 `0444` 封存，发版前跑通全部 12 项门禁。

---

## 四、`code_gzip9 < 184,320 B` 与 `world_gzip9 <= 262,144 B` 包体预算追踪栏

- **预警线**：Wave 1 结束超 `183,950 B` 或 Wave 2 合流超 `183,800 B` 标黄强制复查；任意时刻 `>= 184,320 B` 立即阻断合并；`OPT-B1` 锁死为承重柱不可回退。

| 里程碑 / 波次 | CSS `gz9` (B) | JS `gz9` (B) | `code_gzip9` 总计 (B) | 相对基线 Delta (B) | 距 `184,320 B` 余量 (B) | `world_gzip9` (B) | `world` 余量 (B) | 判定 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `v1.1.0` 冻结基线（`aba41d9`） | `4,186` | `179,921` | **`184,107`** | `0` | **`+213`** | `105,761` | `+156,383` | BASELINE |
| Wave 1 目标门禁 | `4,186` | `<= 179,764` | **`<= 183,950`** | `<= -157` | `>= +370` | `~110,500` | `~+151,644` | TARGET |
| Wave 1 R1 实测（`#939`） | `4,186` | `179,553` | `183,739` | `-368` | `+581` | `109,605` | `+152,539` | R1-PASS |
| **Wave 1 R2 一手实测（`#953`）** | **`4,186`** | **`179,641`** | **`183,827`** | **`-280`** | **`+493`** | **`109,605`** | **`+152,539`** | **PASS（距 W1 门禁余 `123 B`）** |
| Wave 2 目标门禁（含 `OPT-B1 -1,350 B` + `OPT-A3b/A7/A8`） | `~4,300` | `<= 179,500` | **`<= 183,800`** | `<= -307` | **`>= +520`** | `~109,605` | `~+152,539` | TARGET（Wave 2 空间充裕） |
| Wave 2 R1 一手实测（`#974` + PM 复验） | `4,284` | `179,503` | `183,787` | `-320` | `+533` | `109,605` | `+152,539` | R1-PASS |
| **Wave 2 R2 终版一手实测（`#987` + PM 复验）** | **`4,284`** | **`179,507`** | **`183,791`** | **`-316`** | **`+529`** | **`109,605`** | **`+152,539`** | **PASS（`<= 183,800 B`，`sw_sri=6/6`, `zod=0`, `CAP=5`）** |
| Wave 3 发版冻结（升 `1.1.1` + 12 项门禁含 `build:cap`） | 待测 | 待测 | 待测 | 待测 | 待测 | 待测 | 待测 | PENDING |

---

## 五、Phase 1 三路调研齐报结论与 PM 交叉裁决归档

| 调研轨 | 责任人 | 汇报序号 | 产出文档 | 状态 | 核心结论摘要 | PM 裁决结果（Spec v1.1 冻结） |
| --- | --- | --- | --- | --- | --- | --- |
| 调研 1：品阶色调、排序、`[新]` 标与装配预览 | `v111-ux-tier-research` | `#923` | `research-skill-tier-ui.md` | **已闭环** | 4 档纯数据品阶、宣纸 `--acc #7F500F` AA `>=4.70:1`、全静态防跳排序、内功公式复用 + 方案 A 绝招预览、`WallIdleMeta.newSkills` | 修正 `dodge` 公式防 `燕回步` 误晋；T0 经典序全端统一；同口径内功差值/未持刃省差/轻功含 `架`；`WallIdleMeta.newSkills` 全路径透传与响应化；7 帧真机截图 |
| 调研 2：英雄坛正统绝招多样化 | `v111-hero-combat-res` | `#924` | `research-hero-combat-diversity.md` | **已闭环** | 26 -> 52 招（Tier A 25 招 + Tier B `add_actives` `归元固气` + Tier C `.cs-g`），激活 6 项引擎沉睡机制，常态 2~4 招 | 全量核准；`镇岳双推` -> `定岳双推`；补 `.cs-g` 2 列防 `XX内·自定1合` 与 5 字招截断细则；`玉霜护体` 保耗合；`v105:L683` `5->6` |
| 调研 3：智能自动战斗与复杂战斗防 BUG 预审 | `v111-ai-risk-auditor` | `#925` | `research-auto-ai-and-combat-risks.md` | **已闭环** | 8 根因 + 6 阶段智能 AI + `RISK-CBT-01..08` + 轨道 A/B1 减负盘点 | 锁死 `OPT-B1` 进 `anping_town/patches.yaml`（`v012` 优雅降级）+ 拆 `OPT-A3a/A3b`；决斗中毒保 `soft_pause` 护 `v100`；定身来源布尔 + `AUTO_EQUIP_BEST` 加锁 + 逃跑递减 + 敌 AI 感知；非降级状态叠加；`gameStore:L617 >= 5` |

---

## 六、冻结分波计划与 `/ws` 任务映射表（零文件冲突）

| 阶段 / 波次 | 独占文件写边界 | `/ws` 任务 ID / slug | 责任人 | 准入前置 | 独立交叉 CR 门禁 | 当前状态 |
| --- | --- | --- | --- | --- | --- | --- |
| Phase 1（调研与建档） | `docs/plans/v1.1.1/research-*.md` + `v111-control-ledger.md` | 规划期（0 源码改动） | `v111-pm-controller` + 3 调研员 | `v1.1.0` 基线 | 三路齐报 | **DONE** |
| Phase 2（Spec v1.1 + R2 复签） | `docs/plans/v1.1.1/v111-design-spec.md` + `v111-control-ledger.md` | 规格冻结审批 | `v111-pm-controller` + `v111-cr-domain` + `v111-cr-eng` | R1 全部 21 项修订闭环 | 双审 R2 转签 `SPEC-SIGN-OFF: PASS`（`#936` + `#937`） | **DONE (FROZEN)** |
| **Wave 1**（安全垫 `OPT-A1/A2/A3a/A4..A6` + Schema/52 招/`ui_guide` + `RISK-CBT-01..08` + 6 阶段智能 AI + 品阶/静态排序 + `Gate-M6A`） | `packages/content-schema/**`、`content/packs/{anping_town,pack2_sects,pack3_jianghu_finale}/**`、`packages/engine/**`、`scripts/check-balance.mjs` | `20270101_v111_wave1_engine_content_ai`（**SEALED 64/64 `0444`**） | `v111-wave1-dev` | Spec R2 双签 PASS | 五方全票 PASS：Domain (`#944`) + PM (`#958`) + Eng R2 (`#961`) + Adversarial R2 (`#964`) + **Fuzz 7,840 场 (`#966`)** | **SEALED 64/64** |
| **Wave 2**（`OPT-B1` + `OPT-A3b/A7/A8` + 品阶色板/静态排序/同口径预览/`[新]` 响应化 + `.cs-g` 防截断/Tier C + 换招文案 + `gameStore:L617 >= 5` + 7 帧截图） | `apps/mobile-web/**`、`scripts/viewport-smoke.mjs` | `20270101_v111_wave2_skill_tier_ui_and_combat_deck`（`rev=4`, `pending_review -> v111-cr-eng`） | `v111-wave2-web-dev`（R2 已交付 `#987`） | Wave 1 封存 | Domain R2 (`#992`) PASS + PM R2 PASS（`183,791 B`、`53/53` `324/324`、`v111-3` 重拍 0 中点），待 Eng R2 / Adv R2 齐签后即 `/ws seal` | **PENDING_FINAL_R2_SIGN_OFF** |
| **Round 2 全端合流交叉终审** | Wave 1 + Wave 2 全量缺陷复验清零 | Wave 1 & Wave 2 封存前 | 领域 + 工程 + 对抗 + PM | 全部 R1 缺陷修复 | 四方齐签 `PASS (P0=0, P1=0, P2=0)` -> `/ws seal` | PENDING |
| **Wave 3**（十进制 `v1.1.1` 发布冻结、文档同步、12 项门禁含 `build:cap`、双审、合入打标推送与线上 6/6 SRI 验真） | 5 份 `package.json`、`ENGINE_VERSION`、3 处单测、`CHANGELOG.md`、`docs/DEVELOPMENT.md`、`docs/reviews/v1.1.1/` | `v111_release_and_verify` | 发布专员 + 发布双审 | Round 2 齐签 PASS | 12 项全量门禁全绿 + 发布双审 PASS + 用户授权发版 | PENDING |

---

## 七、复杂战斗技能防 BUG 专项风险核查矩阵（Wave 1 实现核验同步）

| 风险 ID | 风险类别与级别 | 具体触发场景与一手证据 | 冻结缓解防线 | Wave 1 实装位置与回归用例 | 核验状态 |
| --- | --- | --- | --- | --- | --- |
| `RISK-CBT-01` | **无限控场 / 换招与配招绕锁**（**P0**） | 无定身免疫、允许已定身续期、换招/`AUTO_EQUIP_BEST` 未加锁、自定身误授免疫、敌 AI 漏检免疫；R1 实跑发现 R3 虚报回稳（`V111-ADV-P1-01`） | 4 可选字段 + 仅敌控置来源 + 敌非定身跳过执行路径定身判定后、最终 `frameSnapshot` 前递减 + 共享 `guardCombatSkillSwitch` + 敌 AI 感知 + `${enemyName}回稳(1合)` | Wave 1 `combat.ts` + Fuzz INV-2=0；Wave 2 `ContextQuickTextRow:L231,240,299` 换招文案随模式同步 + `PureTextStatusHeader:L52,60,87` `#937` 回稳护栏 + `v111` 实测 | **W1+W2 PM-VERIFIED** |
| `RISK-CBT-02` | **免合绝招无限连放 & 误杀连磋**（**P0**） | `gameStore.ts:L617` 误杀多免合；Schema 放行免合 0CD/自定；当合显示 `冷5合` | Schema 强拒免合 0CD/自定；`queries.ts:L855` CD 夹紧；Wave 2 `gameStore:L612 >= 5` | Wave 1 `schemas.ts` + Fuzz INV-3=0；Wave 2 `gameStore:L612 >= 5` + `T-CBT-02a/b` 实测 PASS | **W1+W2 PM-VERIFIED** |
| `RISK-CBT-03` | **多状态共存、强态防降级与正闪避硬帽**（**P1**） | 弱长延寿或反向降级强短状态；误改 `sourceName` 出假战报；`eva+phantom` 无正帽或吞负闪避；禁扩 `CombatStatusKind` | `upsertCombatStatus` 严格非降级返回状态码；`MAX_STATUS_EVA_BUFF = 55` 仅封正增益；Schema 拒 `hits:0` 配 `disarm`/`pdef<-15`；9 枚举零扩张 | `schemas.ts:L991-1010`, `combat.ts:L68,622,781-818,872,1409`; Fuzz INV-4=0（7,840 场 0 残留 0 降级 0 超帽） | **CLOSED (W1 SEALED)** |
| `RISK-CBT-04` | **多绝招 CD、缴械与 360px 截断/溢出**（**P1**） | 缴械暴露 5~6 招挤压战报；自定招与 5 字招 360px 2 列截断 | 引擎按 ID 独立 CD（`v105:L683` 实测缴械 `6` 招）；Wave 2 `.cs-g` 防截断 + 奇数居中 + `max-height:112px` | `tokens.css:L263-272` + `v111-5 / 6a / 6b` 真机截图高清验真 0 截断 0 溢屏 + `v111` 3/4/6 招单测 PASS | **W1+W2 PM-VERIFIED** |
| `RISK-CBT-05` | **自动战斗零 RNG、决斗中毒与连磋恢复**（**P1**） | 前后端双调禁混 RNG；决斗中毒护 `v100:L542`；切磋空集 `minActiveCost` 防 `Infinity`；R1 跨口径估值（`V111-ADV-P1-02`） | 100% 纯函数零 RNG；决斗中毒无条件 `soft_pause`；`minActiveCost=0` 兜底；同口径 `baseNormalDmgEval` + 每招 `skill.combat_modifiers` + `wastedUtility` 守卫 | Wave 1 `auto.ts` + Fuzz INV-5/6/7=0；Wave 2 `T-CBT-05b/c` 连磋终拍停战与战中读档恢复实测 PASS | **W1+W2 PM-VERIFIED** |
| `RISK-CBT-06` | **PRNG 确定性与 `610+` 场平衡漂移**（**P0**） | `check-balance:L314` `consumesTurn` 误判；强敌随新招变强；`Gate-M6A` 需补胜率底线、空手流派与 `freeInRound < 5` | 修复 `L314`；`Gate-M6A` 8 流派含纯空手 80 场 + 单场景 `>=70%` / 综合 `>=75%` + `freeInRound < 5`；微调 5 新招与 `明心禅师` `3750 HP` | `scripts/check-balance.mjs` **`690/0/0`** (`Gate-M6A 96.3%`) + Fuzz 7,840 场 `INV-1..7 = 0` | **CLOSED (W1 SEALED)** |
| `RISK-CBT-07` | **自伤 / 吸血 / 连击结算边界**（**P1**） | 自伤校验漏扣 `poisonDmg`；多段击杀与双亡保底 | `auto.ts` 联扣 `poisonDmg` + Stage 1 决斗 `<=15%` 保护；击杀短路、狭胜保底 `1 HP`、主/被动吸血封顶 `maxhp`；无反伤 | `auto.ts:L421,498`; Fuzz `86` 次互毒同死 + `456` 次 6 段寒梅 0 僵尸 0 越界 | **CLOSED (W1 SEALED)** |
| `RISK-CBT-08` | **`code_gzip9 < 184,320 B` 与 `anping-demo` 冻结**（**P0**） | 基线仅余 `+213 B`；`OPT-B1` 与 `OPT-A3a/A3b` 跨波衔接 | Wave 1 封存 `183,827 B`；Wave 2 R2 `OPT-B1` + `OPT-A3b/A7/A8` 合流实测 **`183,791 B`**（`<= 183,800 B`）+ `build:cap` 5 files `sw=0` | PM 一手实跑 R2 `check:pwa-artifacts -- --all` `183,791 B`, `sw_sri=6/6`, `zod=0`, `anping-demo` SHA-256 0 diff | **W1+W2 R2 PM-VERIFIED** |

---

## 八、多轮独立交叉 CR 缺陷闭环总表

- **编号规范**：`V111-<SPEC|W1|W2|W3>-<来源角色>-<P0|P1|P2>-<两位序号>`
- **状态流转**：`OPEN` -> `FIXED` -> `VERIFIED` -> `CLOSED`

### 8.1 Phase 2 Spec 独立交叉 CR 缺陷表（`4×P0 + 10×P1 + 7×P2` -> **21/21 CLOSED**）

| 发现 ID | 轮次 | 来源角色 | 级别 | 目标波次 | 问题描述摘要 | Spec v1.1 修订位置 | R2 复验签字 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `V111-SPEC-ENG-P0-01` | Spec R1 | `v111-cr-eng` (`#931`) | **P0** | Wave 1+2 | `v012:L394-400` 加载 `anping-demo` 必挂；`cli.ts:L472-479` 漏识别与合并/省略键契约 | `Spec v1.1 §2 裁决 1`, `§4.1.2`, `§5.5.1` | `v111-cr-eng` R2 PASS (`#936`) | **CLOSED** |
| `V111-SPEC-ENG-P0-02` | Spec R1 | `v111-cr-eng` (`#931`) | **P0** | Wave 1 | `AUTO_EQUIP_BEST` 绕过换招锁；`self_stun` 误授免控矛盾；逃跑失败漏减免疫 | `Spec v1.1 §2 裁决 3`, `§4.4.1`, `§4.7.3` | `v111-cr-eng` R2 PASS (`#936`) | **CLOSED** |
| `V111-SPEC-ENG-P0-03` | Spec R1 | `v111-cr-eng` (`#931`) | **P0** | Wave 1 | 决斗中毒改优先吸气必挂 `v100:L542-546` | `Spec v1.1 §2 裁决 5`, `§4.5 Stage 2` | `v111-cr-eng` R2 PASS (`#936`) | **CLOSED** |
| `V111-SPEC-ENG-P0-04` | Spec R1 | `v111-cr-eng` (`#931`) + `v111-cr-domain` (`#930`) | **P0** | Wave 1+2 | 漏列 `v105-flat-specials:L310-316` 精确断言及 `v105-exp-pacing:L683` `5 -> 6` | `Spec v1.1 §4.7.3`, `§5.3.3`, `§5.5.1` | 双审 R2 PASS (`#936`/`#937`) | **CLOSED** |
| `V111-SPEC-DOMAIN-P1-01` | Spec R1 | `v111-cr-domain` (`#930`) | **P1** | Wave 2 | `360px` 2 列 `.cs-g` 漏算 7 招 `XX内·自定1合` 与 5 字招致截断 | `Spec v1.1 §5.2.3` | `v111-cr-domain` R2 PASS (`#937`) | **CLOSED** |
| `V111-SPEC-DOMAIN-P1-02` | Spec R1 | `v111-cr-domain` (`#930`) + `v111-cr-eng` (`#931`) | **P1** | Wave 2 | 漏同步 `ContextQuickTextRow.tsx:L268, L328` 换招每合限 1 文案 | `Spec v1.1 §2 裁决 3.4`, `§5.3.4` | 双审 R2 PASS (`#936`/`#937`) | **CLOSED** |
| `V111-SPEC-DOMAIN-P1-03` | Spec R1 | `v111-cr-domain` (`#930`) | **P1** | Wave 2 | 装配预览 3 处口径失真（内功满血倒挂、未持兵器虚高 `(+Δ)`、轻功漏 `架`） | `Spec v1.1 §5.3.2` | `v111-cr-domain` R2 PASS (`#937`) | **CLOSED** |
| `V111-SPEC-DOMAIN-P1-04` | Spec R1 | `v111-cr-domain` (`#930`) | **P1** | Wave 2 | 未冻结 `skill-actives-line-${sk.skillId}` 且漏列 `v105:L310-316` | `Spec v1.1 §5.3.3`, `§5.5.1` | `v111-cr-domain` R2 PASS (`#937`) | **CLOSED** |
| `V111-SPEC-DOMAIN-P1-05` | Spec R1 | `v111-cr-domain` (`#930`) | **P1** | Wave 2 | 6 态截图 3 处盲区 -> 升级 7 帧矩阵 | `Spec v1.1 §5.5.3` | `v111-cr-domain` R2 PASS (`#937`) | **CLOSED** |
| `V111-SPEC-ENG-P1-01` | Spec R1 | `v111-cr-eng` (`#931`) | **P1** | Wave 1 | `upsertCombatStatus` 乘积规则反向降级强短状态并误改 `sourceName` | `Spec v1.1 §4.4.3` | `v111-cr-eng` R2 PASS (`#936`) | **CLOSED** |
| `V111-SPEC-ENG-P1-02` | Spec R1 | `v111-cr-eng` (`#931`) | **P1** | Wave 2 | `gameStore.ts:L617` `>=4` 对 `classic_free` 吸气+3 免合满配差 1 步误杀 -> `>=5` | `Spec v1.1 §2 裁决 5`, `§5.4.3` | `v111-cr-eng` R2 PASS (`#936`) | **CLOSED** |
| `V111-SPEC-ENG-P1-03` | Spec R1 | `v111-cr-eng` (`#931`) + `v111-cr-domain` (`#930`) | **P1** | Wave 2 | `WallIdleMeta.newSkills` 透传、响应化、离页全路径与 `level 0->1` 差分 | `Spec v1.1 §5.4.1-5.4.2` | 双审 R2 PASS (`#936`/`#937`) | **CLOSED** |
| `V111-SPEC-ENG-P1-04` | Spec R1 | `v111-cr-eng` (`#931`) | **P1** | Wave 1+2 | 敌 AI 免控、换招文案、`minActiveCost=0`/零作弊、正闪避帽 | `Spec v1.1 §2 裁决 3.5/5`, `§4.4.3`, `§4.5`, `§5.3.4` | `v111-cr-eng` R2 PASS (`#936`) | **CLOSED** |
| `V111-SPEC-ENG-P1-05` | Spec R1 | `v111-cr-eng` (`#931`) | **P1** | Wave 1+2 | 拆分 `OPT-A3a`/`OPT-A3b`、修正预算表、锁死 `OPT-B1` 承重柱 | `Spec v1.1 §2 裁决 1`, `§3`, `§4.3`, `§5.1` | `v111-cr-eng` R2 PASS (`#936`) | **CLOSED** |
| `V111-SPEC-DOMAIN-P2-01..04` | Spec R1 | `v111-cr-domain` (`#930`) | **P2** | Wave 1+2 | `定岳双推`、T0 经典序、底栏 `<=52.8px`、单字槽位标与去双中点 | `Spec v1.1 §2`, `§4.2.2`, `§4.6.1`, `§5.3.1`, `§5.4.2` | `v111-cr-domain` R2 PASS (`#937`) | **CLOSED** |
| `V111-SPEC-ENG-P2-01..03` | Spec R1 | `v111-cr-eng` (`#931`) | **P2** | Wave 1 | `activeStatusLabels` 透 `回稳(1合)`、`save.ts` 严整/严布尔+省默认值、`Gate-M6A` `soft_pause` 接管 | `Spec v1.1 §2 裁决 3.1/3.5`, `§4.7.2` | `v111-cr-eng` R2 PASS (`#936`) | **CLOSED** |

### 8.2 Wave 1 独立交叉 CR 与混沌压测缺陷闭环表（R1 `3×P1 + 3×P2` 全部收口；Wave 1 五方全票 PASS 封存 `64/64`）

| 发现 ID | 轮次 | 来源角色 | 级别 | 目标波次 | 问题描述与一手复现证据（文件:行号） | 修复位置与回归测试（`#953`） | 独立复验签字 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `V111-ADV-P1-01` | Wave 1 R1 | `v111-cr-adversarial` (`#947`) | **P1** | Wave 1 | 玩家 `playerStunImmunityRounds` 在 R2 挡下敌回合后未清零，致 R3 虚报 `自身回稳(1合)` 与当场再定 | `combat.ts:L1451,1836,1900,1912`（敌 4 非定身路径定身判定后、敌 `frameSnapshot` 前调 `if (!isP) tickStunImmunity(c, true)`）；补真敌定身/Path B/`!playerFirst` 实测 | `v111-cr-eng` (`#961`) + `v111-cr-adversarial` (`#964`) + `v111-fuzz-verifier` (`#966` INV-2=0) PASS | **CLOSED** |
| `V111-ADV-P1-02` / `V111-W1-ENG-P2-02` | Wave 1 R1 | `v111-cr-adversarial` (`#947`) + `v111-cr-eng` (`#946`) | **P1** | Wave 1 | `auto.ts` `baseNormalDmg0` 对比 `evalFpPlus=1` 跨口径且错用主攻槽 `kf_damage`；`L551` 自定惩罚待修正 | `auto.ts:L369,407-408,458,495,525,557,565,583-586`（`evalFpFor` + `baseNormalDmgEval` 同口径、招式 `skill.combat_modifiers`、`wastedUtility` 守卫、自定惩罚修正） | `v111-cr-eng` (`#961`) + `v111-cr-adversarial` (`#964` 1,664 扫 0 违例) + Fuzz (`#966` INV-5=0) PASS | **CLOSED** |
| `V111-ADV-P1-03` / `V111-W1-ENG-P2-01` | Wave 1 R1 | `v111-cr-adversarial` (`#947`) + `v111-cr-eng` (`#946`) | **P1** | Wave 1 | `v111-combat-ai-and-risk-guards.test.ts` 测试真实性缺口 | `v111-combat-ai-and-risk-guards.test.ts`（959 行）补齐真 Boss AI、主/被动吸血封顶、`expect(hit).toBe(true)` + 四象限及全套 `auto.ts` 回归 | `v111-cr-eng` (`#961`) + `v111-cr-adversarial` (`#964`) PASS | **CLOSED** |
| `V111-ADV-P2-01` | Wave 1 R1 | `v111-cr-adversarial` (`#947`) | **P2** | Wave 1 | `scripts/check-balance.mjs` `Gate-M6A` 缺胜率底线、纯空手流派与 `freeInRound < 5` 校验 | `scripts/check-balance.mjs:L372,421-422,1141,1236,1247`（8 流派含纯空手 80 场、`>=70%` / `>=75%`、`freeInRound < 5`，总 `690/0/0`） | `v111-cr-eng` (`#961`) + `v111-cr-adversarial` (`#964`) PASS | **CLOSED** |
| `V111-ADV-P2-02` | Wave 1 R1 | `v111-cr-adversarial` (`#947`) | **P2** | Wave 1 | Stage 1 决斗极低血自伤安全垫；Schema 补内存 `anping-demo` 与独立 `skill_patches` 识别 | `auto.ts:L421`（`<=15%` 保护）+ `v111-schema-patches-and-guards.test.ts`（241 行）全补实 | `v111-cr-eng` (`#961`) + `v111-cr-adversarial` (`#964`) PASS | **CLOSED** |
| `V111-W1-ENG-P2-03` | Wave 1 R1 | `v111-cr-eng` (`#946`) | **P2** | Wave 1 | `bounty.ts:L140-143` `visitedDangerNodes` 注册表序；`Gate-M6A` `duelSoftPauses=0` 静态已审 | 非阻断观察项（0 战斗 RNG 影响，静态逻辑已核验无死循环） | `v111-cr-eng` (`#961`) 确认非阻断 | **OBSERVED (NON-BLOCKING)** |
| `V111-ADV-R2-P2-01..03` | Wave 1 R2 | `v111-cr-adversarial` (`#964`) | **P2** | Wave 3 备忘 | `v111-combat-ai-and-risk-guards.test.ts` 3 处单测夹具精度加固：`L540-558` `T-CBT-07b2` 设 `enemyStunRounds=1` 实触 `毒素发作`、`L397-426,467-473` 改 `1合 vs 3合/2合` 强锁不延寿、`L782-794` 改 `enemyHp=70` 实测 `12%` 拦/`24%` 斩（对应引擎均已独立探针实测 100% 正常，0 生产代码/0 包体影响） | 备忘：可在 Wave 3 发布加固顺手补齐单测夹具精度 | `v111-cr-adversarial` (`#964`) 确认非阻断 | **MEMO (NON-BLOCKING, 0 PROD IMPACT)** |

### 8.3 Wave 2 独立交叉 CR 缺陷表（R1 `0×P0 + 1×P1 + 5×P2` -> R2 `#987` 全部收口，Domain R2 `#992` + PM R2 已签 PASS）

| 发现 ID | 轮次 | 来源角色 | 级别 | 目标波次 | 问题描述与一手复现证据（文件:行号） | R2 修复实装与回归测试（`#987`） | 独立复验签字 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `V111-W2-ENG-P1-01` | Wave 2 R1 | `v111-cr-eng` (`#981`) | **P1** | Wave 2 R2（必修） | `gameStore.ts:L727-737`：`clearSkillsLeave()` 缺多标签陈旧态校验，旧页关武学页静默回滚新页存档与哨兵 | `gameStore.ts:L738-767,1288,1365,1397,1430` 提取共享 `isStaleTab` + `clearSkillsLeave(skipReload?)`（`returnToCreateScreen` 传 `true` 并 `clrSave()` 防抢锁）；补双标签 `setActiveOverlay` + `returnToCreateScreen` 回归单测（`v111:L701-784`） | PM R2 核验 PASS；待 `v111-cr-eng` R2 终签 | **FIXED (PM-VERIFIED)** |
| `V111-W2-ENG-P2-01` | Wave 2 R1 | `v111-cr-eng` (`#981`) | **P2** | Wave 2 R2（顺修） | 武学页内对仍带 `[新]` 的已装武功点「卸下」（`EQUIP_SKILL { skillId: null }`）未单消 `[新]` 标 | `gameStore.ts:L1113-1114` `(command.skillId ?? prevState.player.equippedSkills[command.slot]) === id` + 单测 `v111:L732-737` 覆盖 | PM R2 核验 PASS；待 `v111-cr-eng` R2 终签 | **FIXED (PM-VERIFIED)** |
| `V111-W2-DOMAIN-P2-01` / `V111-W2-PM-P2-01` | Wave 2 R1 | `v111-cr-domain` (`#979`) + `v111-pm-controller` (`#980`) | **P2** | Wave 2 R2（顺修） | `PureTextOverlaySheet.tsx:L595-599`：`学识与被动` 中 `嗜血劲` / `赤莲侠义录` 次行出现孤立前导中点 `· ` | `PureTextOverlaySheet.tsx:L585-602`：`sk.tier > 0` 学识行改为无前导中点的独立 `.ds` 次行，重拍 `v111-3` 高清目检零孤立中点 | **`v111-cr-domain` R2 PASS (`#992`) + PM R2 PASS** | **CLOSED** |
| `V111-W2-DOMAIN-P2-02` | Wave 2 R1 | `v111-cr-domain` (`#979`) | **P2** | 可选豁免 | `v111-1/2` 装配预览修饰符正常换行出现 `架 / +24`、`劲 / +38` | `#979` / `#992` 明示豁免，零截断零溢出 | `v111-cr-domain` (`#979`/`#992`) 确认豁免 | **WAIVED (NON-BLOCKING)** |
| `V111-W2-ADV-P2-01` | Wave 2 R1 | `v111-cr-adversarial` (`#982`) | **P2** | Wave 2 R2（顺修·0包体） | `v111:L642-663` `T-CBT-05c` 夹具仅 `100 HP` 致 `if (activeCombat)` 跳过 4 条续战与 `preSpar` 断言 | `v111:L634-696` 提高夹具至 `age=20, maxfp=1000` 残血态并改为硬断言 `expect(activeCombat).not.toBeNull()`，4 条断言全实跑 | **`v111-cr-adversarial` R2 PASS (`#993`) + PM R2 PASS** | **CLOSED** |
| `V111-W2-ADV-P2-02` | Wave 2 R1 | `v111-cr-adversarial` (`#982`) | **P2** | Wave 2 R2（顺修·0包体） | `v111:L566-590` `T-CBT-02b` 仅跑 3 连免合且未校验首合战报，未锁死 4 连免合满配上限 | `v111:L571-615` 补齐 `skill_bagua_zhuanbu_palm` 满配 4 连免合（`吸气->凝掌成锋->迷烟障目->踏影留痕->主攻`）并硬断言首合战报与第 2+ 合 | **`v111-cr-adversarial` R2 PASS (`#993`) + PM R2 PASS** | **CLOSED** |

---

## 九、多轮交叉 CR 与发布签字门禁记录表

| 门禁节点 | 领域 / 英雄坛正统 CR | 工程 / 包体 / 架构 CR | 对抗式 / 复杂战斗 CR | 7,840 场混沌压测 | PM 总控复核 | 门禁结果 |
| --- | --- | --- | --- | --- | --- | --- |
| Phase 2 Spec CR Round 1 | REQUEST CHANGES (`#930`) | REQUEST CHANGES (`#931`) | — | — | 全量收口 Spec v1.1 (`#933`) | REVISED |
| **Phase 2 Spec CR Round 2** | **PASS (`#937`)** | **PASS (`#936`)** | — | — | **21/21 CLOSED** | **PASS (FROZEN)** |
| **Wave 1 交叉 CR（R1）** | **PASS (`#944`, `0/0/0`)** | **PASS (`#946`, `0/0/3P2`)** | **REQUEST CHANGES (`#947`, `0/3P1/2P2`)** | — | **PM 核验 (`#945`) + Spec 修订 (`#950`)** | **REWORKED (`#953`)** |
| **Wave 1 交叉 CR（R2）与封存** | **沿用 R1 PASS (`#944`)** | **PASS (`#961`, `0/0/1obs`)** | **PASS (`#964`, `0/0/3memo`)** | **PASS (`#966`, `7,840` 场 `7/7` 0 违例)** | **PM R2 PASS (`#958`) + `/ws seal 64/64`** | **SEALED 64/64 (`0444`)** |
| **Wave 2 交叉 CR（R1）** | **PASS (`#979`, `0/0/2×P2`)** | **REQUEST CHANGES (`#981`, `0/1×P1/1×P2`)** | **PASS (`#982`, `0/0/2×P2`)** | — | **PASS (`#980`, `0/0/1×P2`)** | **REWORKED (`#987`)** |
| **Wave 2 交叉 CR（R2）与合流终审** | **PASS (`#992`, `0/0/0`)** | IN_PROGRESS (`#988`) | **PASS (`#993`, `0/0/0`)** | — | **PM R2 PASS（`183,791 B`、`20/20` `111/111`、`v111-3` 0 孤立中点，全项收口）** | **PENDING (仅待 Eng R2 签字即封存)** |
| Wave 3 发布双审（12 项全绿） | PENDING | PENDING | — | — | PENDING | PENDING |
