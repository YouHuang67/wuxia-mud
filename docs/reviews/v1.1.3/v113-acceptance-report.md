# 《武侠文字坛（wuxia-mud）》`v1.1.3` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20270101_v113_release_and_verify`（Wave 3 十进制升版 `1.1.3`、文档刷新与全量 12 项门禁验收：`v113-release-mgr`）
> **工作分支**：`feat/v1.1.3-combat-settlement-and-proficiency`（基线 `main` / `origin/main`：`a0724cd` / `v1.1.2`；当前为发布双审前冻结预检态，严格未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **版本口径**：严格遵循十进制逢十进位规范（`1.1.2 -> 1.1.3`，`SaveEnvelope v1` / `CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变，`CombatGrowthTracker` 仅新增 3 个可选字段且 `WXM1` 省略 `0` 值，100% 兼容 `v0.1.2 ~ v1.1.2` 老档与 `WXM1` 存档码）
> **验收结论**：**`READY FOR WAVE 3 RELEASE CR`**（Spec v1.1 R2 双审全票 PASS；Wave 1 三路独立交叉 CR 全票 `PASS (P0=0, P1=0)` + 独立 `7,150` 场混沌对抗模糊测试 `0` 违例，已封存至 **`70/70` Sealed `0444`**；Wave 2 跳过零 UI/内容改动；Wave 3 升版 `1.1.3` 后全量 12 项 WSL 发布门禁一次全绿，代码包 **`code_gzip9 = 184,106 B <= 184,120 B < 184,320 B`** 余量 **`+214 B`**，较 `v1.1.2` 仅净增 **`+140 B`**）

---

## 一、`v1.1.3` 三大交付支柱与分波实装汇总

### 1.1 Wave 1：纯引擎累计有效总伤害、回合拉扯受击与二次锚定武功进度重塑（`20270101_v113_wave1_settlement_and_proficiency`，已封存 `70/70`）

- **轨道 A · 累计有效总伤害与回合拉扯受击结算（方案 A，零新必填存档字段）**：
  - [state-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L61-L72) 仅在 `CombatGrowthTracker` 新增 3 个可选字段（`totalDamageDealt?` / `enemyAttacksEndured?` / `fpSpent?`）；[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L314-L323) 在 `isValidActiveCombat` 做严格非负校验，[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L482-L490) `encodeSaveCode` 浅拷贝省略 `0` 值不污染入参；
  - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L139-L144) 建立唯一记账入口 `addTrackedDamage`（含 `Math.max(t.totalDamageDealt ?? 0, t.directDamageDealt)` 防低值畸形），完整接入招架余震（`chipDamage > 1` 截齐）、普攻/绝招直伤（`preHp - c.enemyHp` 去溢出）与回合末敌毒发 DOT，严格排除敌方 `self_hp_cost_pct` 自损，6 条战斗退出路径全部传递不可变 `enemyFullHp`；超出 `1.0×` 满血后走 $C^0$ 连续有界斜率凹递减 `overDmgFrac = min(0.5, 1 - 1/d)`（`2.0×` 硬顶封口、`r < 0.7` 严格归零）；
  - `enemyAttacksEndured` 仅在 `!isP` 敌方真实出招判定（命中/招架/闪避）时 `+1`（敌方定身跳过与 0 段架势严格 `+0`，结算严格按 `?? 0` 读取绝不回退 `roundsFought`），同步收口免回合 0 段架势虚增 `playerActions`；以三重防空转耦合 `effEx`、双曲凹饱和 `sEnd`（`effEx ∈ [6, 30]`）与实力比门控将长回合拉扯统一纳入胜/败结算，全矩阵严守 `0 <= effort <= glancing <= penetrated < modeWinExp <= effectiveWinExp`、`spar < duel` 与 `N = 6..200` `EXP/合` 严格递减。
- **轨道 B · 战斗武功进度重塑与攻/内/轻/架主次纠偏（方案 1 `k = 0.52`）**：
  - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L360-L418) 以升级阈值 `threshold = (L+1)^2` 构建二次锚定 `lScale`（`Lv <= 30` 恒 `1.0`，平滑反虐菜 `uG` 含 `isGmSk` 保护消除 `Lv 251..254` 对全部 9 位掌门级强敌倒跌）、角色权重 `roleW`（`1.0 / 0.85 / 0.75 / 0.65`）、`uses` 凹展至 `28` 及正交复用 `M_fight ∈ [1.00, 1.38]`（经共享 `fightGate = oldLevel > 30 && (ratio >= 0.7 || isGmSk)` 与 `uG2` 护卫消除断崖并封死高修带副功养弱回血怪）；
  - 统一 `addForceUseWeight(..., fpSpent)` 追踪普攻/绝招/战中吸气全口径耗内，结算按 `nbForceUses` 占比守恒分摊并受 `Math.min(uses, fpShare)` 自限，彻底封死战中切换多门内功克隆与首合耗内收手速刷；[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L55-L69) 上移共享 `hasCrossSectCatchup` 贯通培养与实战（战中同系 `+35%` 受当档唯一 `cap` 二次截断，`Lv 1..255` `effort` 零击穿、4 模式培养 `Xoshiro128**` 比特等价）；
  - 跨 17 份引擎源码落地 `OPT-113-01..07c` 纯等价瘦身（每项实测 `build:pwa` `gz9` 验真，反向增胖项全部回退），仅校准 [v104-combat-growth-and-skill-clarity.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L289) 无回血夹具（`700 -> 680`）并新增 [v113-combat-settlement-and-proficiency.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v113-combat-settlement-and-proficiency.test.ts) 12 组硬回归测试。

### 1.2 Wave 2：跳过前端与内容改动（`SKIPPED`）

- 本版严格聚焦纯引擎战斗结算与成长体系，`apps/mobile-web/src/**`、`apps/mobile-web/vite.config.ts`、`content/**` 及 `packages/content-schema/**` 源码保持 **`0` 改动**，零冲突于并行推进的 `v1.1.4` 审美叙事重构，磁盘上的 `docs/plans/v1.1.4/**`（5 文件）与 `docs/reviews/v1.1.4/**`（2 文件）完整原封保留。

### 1.3 Wave 3：十进制升版 `1.1.3`、文档刷新与全量 12 项门禁封版（`20270101_v113_release_and_verify`）

- 5 份 `package.json`（根、`@wuxia/content-schema`、`@wuxia/engine`、`@wuxia/cli-runner`、`@wuxia/mobile-web`）、[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L16-L17)（`ENGINE_VERSION = '1.1.3'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变）及 3 份引擎版本单测断言（`save.test.ts`、`v020-auto-shop-age-reconcile.test.ts`、`v100-full-hero-systems.test.ts`）同步升至 `1.1.3`，现役源码/配置/版本单测零残留 `'1.1.2'`；
- 同步更新 [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)、[README.md](file:///D:/projects/wuxia-mud/README.md)、[docs/DEVELOPMENT.md](file:///D:/projects/wuxia-mud/docs/DEVELOPMENT.md) 与 [v113-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-control-ledger.md)，并汇编本验收总报告（严守 `pnpm-lock.yaml` 与 `anping-demo.bundle.json` `0` diff）。

---

## 二、全流程调研、Spec v1.1 双签、Wave 1 三审与混沌压测索引

| 阶段 / 轮次 | 角色 / 维度 | 审查产物 / 规格 / 台账（带终签锚点） | 终审裁决 |
| :--- | :--- | :--- | :---: |
| Phase 1 双轨调研 | 轨道 A 伤害与拉扯 / 轨道 B 武功进度 | [research-damage-and-endurance-settlement.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/research-damage-and-endurance-settlement.md)（`#1060` 方案 A）、[research-combat-skill-proficiency.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/research-combat-skill-proficiency.md)（`#1059` 方案 1 `k = 0.52`） | 双轨齐报收敛 |
| Phase 2 冻结规格与总控台账 | `v113-pm-controller` | [v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md)（Spec v1.1）、[v113-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-control-ledger.md) | 唯一冻结规格与风险台账 |
| Phase 2 Spec R1 -> R2 独立双审 | `v113-cr-adversarial` / `v113-cr-eng` | [spec-cr-adversarial.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/spec-cr-adversarial.md#L199-L211)（R1 `#1074` `0/4/2` -> R2 PASS `#1082`）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/spec-cr-eng.md#L147-L160)（R1 `#1076` `0/3/3` -> R2 PASS `#1083`） | **`2/2 SPEC-SIGN-OFF: PASS (P0=0, P1=0)`** |
| Wave 1 三路独立交叉 CR | PM 对齐 / 对抗反漏洞 / 工程与包体 | [wave1-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/wave1-cr-pm.md#L70-L73)（`#1098` PASS）、[wave1-cr-adversarial.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/wave1-cr-adversarial.md#L66-L70)（`#1099` PASS）、[wave1-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/wave1-cr-eng.md#L98-L101)（`#1100` PASS） | **`3/3 WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`** |
| Wave 1 独立混沌对抗模糊测试 | `v113-fuzz-verifier` | [wave1-fuzz-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.3/wave1-fuzz-report.md#L141-L146)（`#1101`：`7,150` 场 / `142,386` 回合 / `3,256` 次战中双通道往返 / `70/70` 畸形拒载 / `8/8` 硬不变量 `0` 违例） | **`FUZZ-SIGN-OFF: PASS (0 violations)`**（已封存 `70/70`） |

---

## 三、`v1.1.3` 升版后全量 12 项 WSL 发布门禁一手实测记录

全部 12 项发布门禁均在升版 `1.1.3` 后的工作树上于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`，单脚本 `set -euo pipefail` 零 `tee` 掩码）及 Windows PowerShell `/ws` 侧逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 / 核验项 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh -r typecheck`（另同步跑 `content:lint`） | `4/4` 工作区包（`content-schema` / `engine` / `cli-runner` / `mobile-web`）`tsc --noEmit` 0 报错；`content:lint` **`[CONTENT-LINT-OK]`**（`anping-demo` `3/2/8/6/2`、`wuxia-world` `44/59/49/82/59`） | PASS |
| 2 | `wsl-pnpm.sh lint` & `-r --if-present lint` | 根 `eslint .` 与 `4/4` 工作区包均 `0` errors、`0` warnings | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`56/56` 测试文件、`348/348` 用例全绿**：`content-schema` `6/32`、`engine` `26/194`（含 `v113-combat-settlement-and-proficiency` `12/12`、`save` `6/6`、`v020` `13/13`、`v100` `11/11`、`v104` 校准夹具全绿）、`cli-runner` `3/7`、`mobile-web` `21/115` | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：总计 **`786` 场、`draws=0 (0.00%)`、`anomalies=0`**；`heavyPdef=152 <= 165`、7 派 DPS 偏差 `-12.7% ~ +15.5%`（`medianDPS=375.8`）；`Gate-M5E` `192` 场全绿（`P3` 掌门 `94%/6.1合`、`P5@Lv255` 掌门 `100%/6.0合`）；`Gate-M6A` `80` 场胜率 **`96.3%`**、`sparInhales=17`、`avgArmedSparMinFp=86.0%`、`duelSoftPauses=0`；识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` & `check:zero-graphics` | **`[CLEANROOM-OK]`**：扫描 `166` 份文件（`packages, apps, content`），**`0` violations**；**`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `96` 份源码/内容文件，**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh build:pwa` | Vite `6.4.6` 生产构建完成（`54` modules），产出 `dist-pwa/assets/index-DcxNoN4G.js`（raw `486,012 B`）、`index-DWJhTlKv.css`（raw `17,625 B`）、`content/wuxia-world.55b2926f0ca1.json`（raw `493,867 B`）、Workbox `sw.js`（`6` 条预缓存，`975.33 KiB`） | PASS |
| 7 | `wsl-pnpm.sh build:cap` | Capacitor 无 SW 构建完成（`54` modules），产出共 `5` 份文件（`sw_files = 0`） | PASS |
| 8 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 184,106 B <= 184,120 B < 184,320 B`**（`index-DcxNoN4G.js = 179,822 B` + `index-DWJhTlKv.css = 4,284 B`，距 `180 KiB` 硬上限余 **`+214 B`**，较 `v1.1.2` `183,966 B` 净增 `+140 B`）、`world_gzip9 = 109,726 B <= 262,144 B`（余 **`+152,418 B`** / `148.85 KiB`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 183,344 B`（JS `179,053 B` + CSS `4,291 B`，余 **`+976 B`**）、`world = 108,787 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 9 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`worldBundleRequests=1`、全屏 `scrollWidth=360`、`moreTop17.zeroVerticalScroll=true`、`combatDeck21` 全绿、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |
| 10 | 产物体版本字符串与双端一致核验 | `dist-pwa/assets/index-DcxNoN4G.js` 与 `dist-cap/assets/index-DcxNoN4G.js` 字节及 SHA-256 严格一致（`CC07E8BF370992C81666B0106B705DF947A6A7E11E93DD83C10033ECF9739642`，raw `486,012 B`），双端均精确实核 **`"1.1.3"` × 2 / `"1.1.2"` × 0**，5 项已淘汰前端术语在双端主 JS 与 `wuxia-world.bundle.json` 中均为 **`0`** | PASS |
| 11 | 冻结资产零漂移与全改动文件字节卫生 | `anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`pnpm-lock.yaml` / `apps/mobile-web/vite.config.ts` / `apps/mobile-web/src/**` / `content/**` 均 **`0` diff**；`docs/plans/v1.1.4/**`（5 文件）与 `docs/reviews/v1.1.4/**`（2 文件）完整零改动；全改动与新增文件机检 **UTF-8 无 BOM / LF（0 CRLF）/ 0 Emoji** | PASS |
| 12 | `/ws handoff` Wave 3 与 `/ws doctor` | Wave 1 封存件 `20270101_v113_wave1_settlement_and_proficiency.json` 已以 `0444` 只读归档（全板 **`70/70` Sealed**）；Wave 3 任务 `20270101_v113_release_and_verify` 已规范 `handoff` 为 **`1` Active（`pending_review`）**；`ws.py doctor` 输出 **`Doctor OK: 0 errors, 0 warnings.`**、`ws.py board --check` 输出 **`BOARD.md is in sync.`** | PASS |

---

## 四、真机 `21:02` 凌雪剑殿 `16合` 胜【白沉霜】复盘实证与混沌压测摘要

1. **真机痛点闭环复盘（`v113` Test #8 逐整数验证）**：
   - 同级 `Lv 190` 16 合切磋胜掌门【白沉霜】在 `int = 24 / 28 / 38` 三档下全部 **`21/21` 格**与 Spec v1.1 表 3-1 逐整数吻合：主力【寒梅剑法】由 `v1.1.1` `+39`（`0.11%` 级）/`v1.1.2` `+334~+420`（`< 1.15%` 级）提升至 **`+1,651 / +1,773 / +2,079`（`4.53% ~ 5.70%` 级）**，顺位稳定为 `寒梅剑法 > 寒玉心经 (+1,051~+1,324) > 惊鸿掠雪步 (+791~+996) > 基本内功 (+787~+991) > 基本剑法 (+551~+693) > 基本轻功 (+236~+297) > 基本招架 (+157~+198)`；不等级压测（`惊鸿175/寒梅195/寒玉190/基内200`, `int=24`）实得 `寒梅 +1,715 > 寒玉 +1,051 > 基本内功 +847 > 惊鸿 +704 > 基本剑法 +571`，彻底纠偏轻功反超主剑。
   - 经验与潜能拉扯结算同步生效：战前 `exp = 939,600` 口径实得 `+24,603 / +11,071`（较 `v1.1.2` `+16.0%`），截图战后 `exp = 960,000` 口径实得 `+24,859 / +11,187`（较 `v1.1.2` `+15.6%`），全 7 门武功总进度占同场潜能约 `3.3% ~ 3.6%`，牢牢守住请教与潜能核心主导权。
2. **独立混沌对抗模糊测试摘要（`wave1-fuzz-report.md`）**：
   - `7,150` 场真实战斗（`wuxia-world` `6,850` + `anping-demo` `300`，覆盖全 `59+2` 名 NPC、`Lv 1..255`、3 性别、5 兵刃与 `maxfp = 0 / 1,000` 边界），累计 `142,386` 回合、`179,270` 步、`3,256` 次战中双通道存取档往返（`1,628` `WXM1` + `1,628` `SaveEnvelope v1`）与 `70/70` 畸形字段双通道拒载，`8/8` 硬不变量实现 **`0` 违例**。

---

## 五、发布就绪清单与待签收动作

- [x] Spec v1.1 R2 独立双审全票 PASS（`#1082` / `#1083`）；Wave 1 三路独立交叉 CR 全票 PASS（`#1098` / `#1099` / `#1100`）+ `7,150` 场独立混沌模糊测试 `0` 违例（`#1101`），Wave 1 已以 `0444` 只读归档（全板 **`70/70` Sealed**）
- [x] 全仓十进制升版 `1.1.3`（5× `package.json` + `save.ts` + 3× 引擎测试），`SaveEnvelope v1` / `WXM1` 旧档 100% 兼容，`pnpm-lock.yaml`、`vite.config.ts`、`content/**` 与 `anping-demo.bundle.json` 严格 `0` diff，`docs/{plans,reviews}/v1.1.4/**` 完整保留
- [x] `CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`、`v113-control-ledger.md` 及本验收报告全部 UTF-8 无 BOM + LF + 0 Emoji + 0 禁词，全部 `file:///` 与相对外链及行锚点 100% 实存吻合
- [x] WSL 全部 12 项门禁一次全绿（`56/56` 文件 `348/348` 用例、`786` 场平衡、`code_gzip9 = 184,106 B <= 184,120 B < 184,320 B`、`sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5 files`、`VIEWPORT_SMOKE_OK`、双端主 JS `"1.1.3"` × 2 / `"1.1.2"` × 0）
- [ ] **待签收（下一步）**：`20270101_v113_release_and_verify` 已交接为 `pending_review`（当前 `70` Sealed + `1` Active `pending_review`），待独立 Wave 3 双路发布 CR 全票 PASS 且获 `@coordinator` 最终签发上线指令后，再封存 Wave 3（达成 `71/71` Sealed `0444`、`Active = 0`）、仅暂存 `v1.1.3` 变更执行洁净提交（确保 `docs/{plans,reviews}/v1.1.4/**` 不混入提交）、快进合入 `main`、打标 `v1.1.3`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages `6/6` SRI。
