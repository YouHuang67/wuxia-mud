# `wuxia-mud` `v1.1.2` 全流程进度、预算与风险闭环总控台账

- **目标版本**：`v1.1.2`（按十进制自已上线基线 `v1.1.1` `main @ 131ea86` 递增；拟建特性分支 `feat/v1.1.2-cross-sect-mastery-and-scaling`）
- **台账总控**：`v111-pm-controller`（专职进度把控、需求防偏、规格收敛与多轮 CR 缺陷闭环；严格只读产品源码/YAML）
- **规格、调研与审查归档目录**：
  - 调研双轨：[research-cross-sect-mastery.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/research-cross-sect-mastery.md)（`#959` 博采众长方案 B1）、[research-potential-scaling-math.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/research-potential-scaling-math.md)（`#960` 高阶潜能方案 A）
  - R1 交叉 CR：[cr-domain-progression-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-domain-progression-r1.md)（`#965`，`4×P1 + 3×P2`）、[cr-math-progression-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-math-progression-r1.md)（`#969`，`3×P0 + 4×P1 + 6×P2`）
  - 冻结设计规格书（**Spec v1.1 · 双审 PASS 冻结**）：[v112-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.2/v112-design-spec.md)
  - Spec R2 复核报告：[spec-cr-domain-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/spec-cr-domain-r2.md)（**PASS `#1006`**）、[spec-cr-eng-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/spec-cr-eng-r2.md)（**R2.1 PASS `#1010`**）
  - Wave 1 R1/R2 CR 报告：[cr-domain-wave1-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-domain-wave1-r1.md)（**R2 PASS `#1026`**）、[cr-eng-wave1-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-eng-wave1-r1.md)（**R2 PASS `#1027`**）；PM PASS（`#1020`）
  - Wave 2 R1/R2 CR 报告：[cr-domain-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-domain-wave2-r1.md)（R1 `#1034` 1×P1，R2 复签中）、[cr-eng-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.2/cr-eng-wave2-r1.md)（R1 `#1036` 1×P1，R2 复签中）；**PM R2 PASS（`#1038` 复核 `v112-1` 2×2 齐整零中点 + `code_gzip9 = 183,966 B`）**
- **当前阶段**：**Wave 1 已封存（`SEALED 67/67` `0444`）；Wave 2 R2 已收口交付（`#1038`，`code_gzip9 = 183,966 B <= 184,050 B`，`55/55` 文件 `336/336` 用例全绿），PM R2 已签 PASS，待 Domain / Eng R2 齐签后立即 `/ws seal` 封存 Wave 2 进入 Wave 3 `v1.1.2` 发布**

---

## 一、仓库上线基线核验（`v1.1.1 main @ 131ea86`）

| 基线项 | `v1.1.1` 上线基线实测（`main @ 131ea86`，Actions `53124316512`） | `v1.1.2` 硬约束 | 状态 |
| :--- | :--- | :--- | :---: |
| Git 基线与 `/ws` | `main === origin/main === 131ea86`，tag `v1.1.1`；`/ws` **`66/66` Sealed (`0444`, `Active=0`)** | 基于 `131ea86` 开 `feat/v1.1.2-cross-sect-mastery-and-scaling`，严守 `/ws` | BASELINE |
| 代码包体（`code_gzip9`） | **`183,791 B`**（JS `179,507 B` + CSS `4,284 B`，距 `< 184,320 B` 实余 **`+528 B`**） | 必做 **`>= -180 B`** 纯等价瘦身；净增 `<= +260 B`；合流 **`<= 184,050 B < 184,320 B`**（余 `>= +270 B`） | HARD-GATE |
| 世界数据包体（`world_gzip9`） | `109,605 B`（距 `262,144 B` 余 `+152,539 B`） | `<= 262,144 B`（预计仅增 `~+100 B`） | PASS |
| `anping-demo.bundle.json` | SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` | 严格 **0 diff**（禁碰 `content/core/**` 与 `content/packs/anping_demo/**`） | FROZEN |
| 单元测试与平衡门禁 | **`53/53` 文件、`324/324` 用例全绿**；`content:balance-check` **`690` 场 / `0` 平 / `0` 异** | Spec 同步 2 文件 4 行 + `#1013` 核准同步 3 份引擎测试（`v104`/`v100:L627`/`v109:L411`）+ 2 处前端 `v111` 交接 Wave 2（`L181`/`L611`）；新增 `v112` 与 `Gate-M5E @ Lv 255`（初测 `786` 场 `0/0`） | BASELINE |
| PWA / Cap 与洁净室 | `sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5 files (sw=0)`、`cleanroom = 0`、`zero-graphics = 0` | 全项继续 0 退化 | BASELINE |

---

## 二、用户原始需求与设计拍板逐条核对表

| 需求 ID | 需求域 | 用户诉求与拍板口径（`#971`「比较爽的方案」） | 对应 Spec v1.1 章节 | 目标 Wave | 当前状态 |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `REQ-112-01` | 博采众长跨派底蕴（B1） | `37` 门非基本武学剔除同系最高主修、`lv >= 20`、顺位衰减与凹饱和反哺四维（内根/轻敏/拳力/兵悟）+ 血内上限 + 独立潜能提速，单派/demo `0` 扰动、三性别公平 | `§3.1`, `§3.2`, `§5.3` | Wave 1 | **CLOSED (SEALED 67/67)** |
| `REQ-112-02` | 同系「触类旁通」`+35%` | 非基本武学低于同系最高非基本等级时四模式（请教/自练/耗潜/秘籍）进度 `+35%`，`F_CATCHUP = 32` 写入 `prepare*Level()` 保持 `Xoshiro128**` 比特等价 | `§3.6` | Wave 1 | **CLOSED (SEALED 67/67)** |
| `REQ-112-03` | 挂机双闸解封与零断崖（方案 A） | 最高已学底蕴连续 `r_eff ∈ [0, 51.0]`（`realmIndex` 锁整数 `0..49`）；分段解封 `M_force <= 2.05`（锁当前装备内功）与 `M_int <= 1.22`；经验隔离 `d.int - d.mastery.int`、`expMult <= 2.50` / `potMult <= 2.95`（硬顶 `276,207/h < 285,616/h`） | `§3.3` | Wave 1 | **CLOSED (SEALED 67/67)** |
| `REQ-112-04` | 掌门防倒挂、连磋友好与悬赏立方根 | `enemyRating >= 200` 双模式（`duel + spar`）对称防倒挂；`SPAR_FAMILIARITY_EXP_MULT: 0.55 -> 0.70`、`SKILL_MULT: 0.60 -> 0.75`（保 `180s`）；`activePotPct` 仅乘动态潜能项；悬赏 `tierLv = max(10, expLv, bestComp * cbrt(scale))` + 两处 `scaledEffLv <= 382` | `§3.4`, `§3.5` | Wave 1 | **CLOSED (SEALED 67/67)** |
| `REQ-112-05` | 破 `Lv 245 -> 255` 终极十级死墙与老档无伤 | 实战熟练 `levelScale`（含 PM 核准 `rSk >= 0.5` 防低级碾压守卫、保 `effort <= 20`）；楚寒江（`250->255`）、6 掌门核心（`245->255`）及逍遥 T3 秘籍延至 `255`（学识被动上限不变）；`save.ts:L707` 补 `applyFullHpGrowth` 杜绝老档假内伤；`ui_guide` 补 1 行白话 | `§3.4`, `§3.7`, `§4.1-4.2` | Wave 1 | **CLOSED (SEALED 67/67)** |
| `REQ-112-06` | 极简纯文本 UI 与包体瘦身 | `PureTextOverlaySheet.tsx`（`L91` `.ds` 弱化先天、`L303` 删孤立 `·`、`L309-311` 人物 1~2 行、`L424` 武学 1 行、`L448` `extraFullFp` 透传）+ `gameStore.ts:L270-282` 非空 `join(' · ')` 全闭环；R2 实测 **`183,966 B <= 184,050 B`**（余 `+354 B`），重拍 `v112-1` 2×2 齐整省 61px 纵高 | `§5.1-5.2`, `§6.1` | Wave 1 + Wave 2 | **Wave 1 SEALED / Wave 2 R2 PM-PASS** |
| `REQ-112-07` | 平衡、PRNG、双审与发布治理 | `55/55` 文件 `336/336` 用例全绿（含 `v112-mastery-ui.test.tsx 4/4`）、`786` 场 `0/0`、`VIEWPORT_SMOKE_OK`；Wave 1 `67/67` 封存，Wave 2 R2 PM-PASS 待 Domain/Eng 终签 | `§6.2`, `§7.1-7.2` | Wave 1~3 | **Wave 1 SEALED / Wave 2 R2 PM-PASS** |

---

## 三、`code_gzip9 < 184,320 B` 包体预算追踪栏（锚定 `183,791 B`）

| 里程碑 / 波次 | CSS `gz9` (B) | JS `gz9` (B) | `code_gzip9` 总计 (B) | 相对 `131ea86` Delta (B) | 距 `184,320 B` 余量 (B) | `world_gzip9` (B) | 判定 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| **`v1.1.1` 上线基线（`131ea86`）** | **`4,284`** | **`179,507`** | **`183,791`** | **`0`** | **`+529`** | **`109,605`** | BASELINE |
| Wave 1 目标门禁（含 `deriveSkillTier` 上移等引擎瘦身） | `4,284` | `<= 179,706` | **`<= 183,990`** | `<= +199` | `>= +330` | `~109,705` | TARGET |
| Wave 1 R1 一手实测（`#1014` + PM 复验） | `4,284` | `179,590` | `183,874` | `+83` | `+446` | `109,726` | R1-PASS |
| **Wave 1 R2 封存实测（`#1022` + `#1027`）** | **`4,284`** | **`179,595`** | **`183,879`** | **`+88`** | **`+441`** | **`109,726`** | **SEALED PASS（`<= 183,990 B` 余 `111 B`，`sw_sri=6/6`, `zod=0`, `CAP=5`）** |
| Wave 2 目标门禁（含前端极简接入与必做瘦身） | `4,284` | `<= 179,766` | **`<= 184,050`** | `<= +259` | **`>= +270`** | `~109,705` | TARGET |
| Wave 2 R1 一手实测（`#1030` + PM 复验） | `4,284` | `179,692` | `183,976` | `+185` | `+344` | `109,726` | R1-REWORKED (`L303` 尾中点) |
| **Wave 2 R2 终版一手实测（`#1038` + PM 复验）** | **`4,284`** | **`179,682`** | **`183,966`** | **`+175`** | **`+354`** | **`109,726`** | **PASS（较 R1 净降 `-10 B`，`<= 184,050 B` 余 `84 B`；`sw_sri=6/6`, `zod=0`, `CAP=5`）** |
| Wave 3 `v1.1.2` 发版冻结（12 项门禁全绿） | 待测 | 待测 | 待测 | 待测 | 待测 | 待测 | PENDING |

---

## 四、零冲突分波计划与 `/ws` 映射表

| 波次 | 独占文件写边界 | 建议 `/ws` slug | 准入前置 | 独立交叉 CR 门禁 | 当前状态 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Phase 1 & 2**（调研 + Spec v1.1 双审） | `docs/{plans,reviews}/v1.1.2/**` | 规划期（0 源码改动） | `v1.1.1` 上线 | Domain R2 PASS (`#1006`) + Eng R2.1 PASS (`#1010`) | **DONE (FROZEN)** |
| **Wave 1**（引擎公式/底蕴/追赶/老档 + `deriveSkillTier` 上移瘦身 + 内容 255/`ui_guide` + `Gate-M5E @ Lv 255`） | `packages/engine/**`、`content/packs/{anping_town,pack2_sects,pack3_jianghu_finale}/**`、`scripts/check-balance.mjs` | `20270101_v112_wave1_mastery_and_potential_engine`（**SEALED 67/67 `0444`**） | Spec R2 双签 PASS | 三方全票 PASS：PM (`#1020`) + Domain R2 (`#1026`) + Eng R2 (`#1027`)，`183,879 B`、`786/0/0`、`anping-demo` 0 diff | **SEALED 67/67** |
| **Wave 2**（极简纯文本 UI + `L444` 预览透传 + `formatIdleRateSummary` + 前端瘦身 + 移动端视口截图） | `apps/mobile-web/{src,tests}/**` | `v112_wave2_mastery_ui_and_renders`（`rev=4`, `pending_review -> v111-cr-domain`） | Wave 1 封存 | PM R2 核验 PASS（`183,966 B`、`v112-1` 2×2 齐整无中点、`55/55` `336/336` 全绿），待 Domain / Eng R2 齐签后立即封存 | **PENDING_FINAL_R2_SIGN_OFF** |
| **Wave 3**（十进制 `1.1.2` 冻结、文档同步、12 项门禁、发布双审、合入打标推送与线上 `6/6` SRI 验真） | 5 份 `package.json`、`save.ts`、3 份版本单测、`CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`、`docs/reviews/v1.1.2/` | `v112_release_and_verify` | Wave 2 封存 | 发布双审 PASS + 12 项全绿 + 线上 `6/6` SRI 验真 | PENDING |

---

## 五、Spec R1 / R2 交叉 CR 缺陷闭环总表（`3×P0 + 11×P1 + 11×P2`）

| 轮次 / 来源 | 数量 | 关键缺陷摘要 | Spec v1.1 闭环位置 | 复签状态 |
| :--- | :--- | :--- | :--- | :---: |
| Phase 1 R1 Domain (`#965`) | `4×P1 + 3×P2` | 多修单一真源、经验隔离、`兼修余功 N 门` 极简文案、`245->255` 破墙、三性别公平表、清旧称、日常克制 | `v112-design-spec.md §2, §3.1/3.3, §4, §5` | **7/7 CLOSED (`#1006` PASS)** |
| Phase 1 R1 Math (`#969`) | `3×P0 + 4×P1 + 6×P2` | 双闸 `2.50/2.95` 保 `276,207 < 285,616`、悬赏 `cbrt(scale)` + `382`、双模式防倒挂、`save.ts:L707` 防假内伤、`F_CATCHUP = 32` 比特等价、`realmIndex` 整数、`activePotPct` 顺序、`Gate-M5E @ Lv 255` | `v112-design-spec.md §2, §3.1-3.7, §6, §7` | **13/13 VERIFIED (`#1007`)** |
| **Spec R2 Eng (`#1007`)** | **`3×P1 + 2×P2`** | `P1-01` 补列 `v1011:L261,L322` (`245->255`)；`P1-02` `computeFullFp` 精确 `clampInt(raw + bonus, 0, MAX_ENERGY)`；`P1-03` 锚定 `183,791 B` 并固化 `>= -180 B` 瘦身锁 `<= 184,050 B`；`P2-01/02` 校准行号/`sMax`、`deriveSkillTier` 上移 `stats.ts`、`formatIdleRateSummary` 非空 `join(' · ')` | `v112-design-spec.md` v1.1 `§1.2, §2, §3.1-3.3, §5.1-5.2, §6.1, §7.1` | **CLOSED (`#1010` R2.1 PASS)** |
| Spec R2 Domain 备忘 (`#1006`) | `2` 条非阻断备忘 | `queries.ts` 以 `masteryLines.length > 0` 控制 `masterySkillLine` 显隐；对齐 `PureTextOverlaySheet:L444` | `v112-design-spec.md` v1.1 `§5.1-5.2` | **CLOSED** |

### Wave 1 实施期专项授权、PM 核准与交接备案（`#1012` / `#1013` / `#1014` / `#1017`）

1. **PM 正式核准 `combat.ts:L349` `rSk >= 0.5` `levelScale` 防低级碾压守卫（已同步写入 Spec v1.1 `§3.4`）**：
   - `const levelScale = rSk >= 0.5 ? 1 + Math.max(0, oldLevel - 30) * 0.045 : 1;`
   - 经复算：玩家 `Lv 255` 切磋六派掌门/归墟双尊（`E = 209.5 ~ 238.1`）仍有 `rSk >= 0.82 >= 0.5` 享全额 `10.9× ~ 11.1×` 提速；对低级弱敌（`rSk < 0.5`）锁定 `1.0×`，有效堵住 `Lv 50..255` 碾压低级恶徒刷熟练度漏洞并守护 `v104` 场景 8c `0` 收益。
2. **PM 一手 diff 审核通过全部 5 份引擎侧既有测试同步（`0` 断言削弱，均已同步备案入 Spec `§7.1.2`）**：
   - `packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts:L443-444`：`0.55/0.6 -> 0.70/0.75`；
   - `packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts:L261,L322`：`245 -> 255`；
   - `packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts`：`L166/204/273/311-312/430` 随 `peerDuelExp(t)` `+5*max(0, t-10)` 精确对齐数值（`40->41, 60->69, 449->530, 2463->2760, 1355->1518`），`L447/L450` 熟招字面量 `0.55/0.6 -> 0.70/0.75`；
   - `packages/engine/tests/v100-full-hero-systems.test.ts:L175,L189`：mock 夹具中 `skill_youth_face` / `skill_blood_sutra` 修正 `slot_category: 'knowledge'` 对齐 `wuxia-world` 真实包；
   - `packages/engine/tests/v109-sect-graduation-and-transfer.test.ts:L358-361`：夹具直接内存写入 `skill_xuanzhen_liangyi_force` 后同步 `fullHp/maxhp/hp` 对齐真实习得路径。
3. **正式交接给 Wave 2 的 2 处前端既有断言（Wave 1 严格 0 碰 `apps/mobile-web/**`，其余 `19/20` 前端单测文件维持全绿）**：
   - `apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx:L181`：随 Wave 2 `PureTextOverlaySheet.tsx:L444` 透传 `computeFullFp` 第 5 参 `extraFullFp` 同步更新（2 门非基本内功实加 `extraFullFp = +72`）；
   - `apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx:L611`（`T-CBT-02b`）：随 Wave 2 隔离 `T-CBT-02b` 初始夹具，避免复用 `T-CBT-02a` 连磋 5 场后的 `0.70/0.75` + `levelScale` 状态轨迹漂移。

---

## 六、多轮交叉 CR 与签字门禁记录表

| 门禁节点 | Domain / 原味 CR | Eng / 数值 / 包体 CR | Adversarial / 边界 CR | Fuzz 压测 | PM 总控复核 | 门禁结果 |
| :--- | --- | --- | --- | --- | --- | --- |
| Phase 1 调研 R1 CR | REQUEST CHANGES (`#965`) | REQUEST CHANGES (`#969` Math) | — | — | 收敛 Spec v1.0 (`#972`) | REVISED |
| **Phase 2 Spec R2 终签** | **PASS (`#1006`, `0/0`)** | **PASS (`#1010`, R2.1 `0/0`)** | — | — | Spec v1.1 + 台账建档 (`#1009`) | **PASS (FROZEN)** |
| **Wave 1 交叉 CR（R1）** | **REQUEST CHANGES (`#1018`, `0/1×P1/0`：`combat.ts:L966` `自身自定身`)** | **REQUEST CHANGES (`#1019`, `0/1×P1/1×P2`：`combat.ts:L966` + `L174` JSDoc)** | — | — | **PM R1 PASS (`#1020`)** | **REWORKED (`#1022`)** |
| **Wave 1 交叉 CR（R2）与封存** | **PASS (`#1026`, `0/0`)** | **PASS (`#1027`, `0/0`, `183,879 B`)** | — | — | **PM PASS (`#1020`) + `/ws seal 67/67`** | **SEALED 67/67 (`0444`)** |
| **Wave 2 交叉 CR（R1）** | **REQUEST CHANGES (`#1034`, `0/1×P1/0`：`L91+L303` 尾中点)** | **REQUEST CHANGES (`#1036`, `0/1×P1/0`：`L91+L303` 尾中点)** | — | — | **PM R1 独立命中同根因 (`#1035`)** | **REWORKED (`#1038`)** |
| **Wave 2 交叉 CR（R2）与封存** | IN_PROGRESS (`#1039`) | IN_PROGRESS (`#1040`) | — | — | **PM R2 PASS（`183,966 B`，重拍 `v112-1` 2×2 齐整无尾中点，`V112-W2-DOMAIN/ENG-P1-01` 闭环）** | **PENDING (待 Domain/Eng R2 齐签即封存)** |
| Wave 3 发布双审 & 线上验真 | PENDING | PENDING | — | — | PENDING | PENDING |
