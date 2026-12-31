# v1.0.8 Wave 1+2 独立领域 / 武侠原味 / 公式保真 / 视觉与截图审查报告

- **审查角色**: `cr-domain-v2`（独立领域 / 武侠原味 / 英雄坛保真 / 玩家体验 / 截图与文档 CR 专家）
- **审查对象**: `v1.0.8` Wave 1+2 合并交付（`/ws` 任务 `20261231_v108_prominent_wuxia_guide`，`rev=3`，分支 `feat/v1.0.8-prominent-wuxia-guide`，基线 `main` `eacf7d4` = `v1.0.7`）
- **需求依据**: 群板 `#762`（经典武侠口诀风 6 卡《玩法指南》+ 5 处零杂乱显眼入口 + 3 张实机图）与 `#765`（范围合入 `#764` 战斗顶栏敌我双卡 + `3px` 纯 CSS 细血条 + 战报左竖线区分与伤害行防尾字孤行 + 第 4 张实机图）
- **审查日期**: 2026-12-31
- **最终结论**: **`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 1` 非阻塞轻微观察项）

---

## 1. 范围边界、卫生与独立门禁实跑（一手证据）

### 1.1 范围边界与编码卫生

- **严格白名单核验**：`git diff --stat -- packages/ content/ vite.config.ts scripts/ package.json pnpm-lock.yaml CHANGELOG.md` 输出为空（**0 diff**）；全部 24 份变更/新增代码与测试文件均位于 `apps/mobile-web/{src,tests}/**` 内（外加 `/ws` 任务盘面更新）。
- **编码与类型卫生**：全部变更/新增源码与测试文件逐个扫描结果为 **`0` BOM、`0` CRLF、`0` Emoji、`0` TS `any`**。
- **动态样式类与禁词复查**：`tokens.css:168-175` 完整保留 `.span-emphasis`、`.span-accent`、`.span-damage`、`.span-heal`、`.span-warning`；`apps/mobile-web/src/ui/*.tsx` 中 `免耗潜能` / `免潜能` / `s-em` 均为 **0 命中**。
- **4 张真机截图双目录 SHA-256 逐字节一致**：
  - `v108-1-prominent-guide-entries.png`（`match=True`, `sha256=E8AEEA8136EBE41E`）
  - `v108-2-wuxia-guide-attributes-skills.png`（`match=True`, `sha256=D247F08E5139E73D`）
  - `v108-3-wuxia-guide-meditate-fpplus.png`（`match=True`, `sha256=A5651B278F15F3D0`）
  - `v108-4-combat-versus-clarity.png`（`match=True`, `sha256=ADA42FBFEC98389C`）

### 1.2 WSL 独立测试与门禁复跑（退出码 `0`）

| 门禁项 | 一手实跑结果 | 结论 |
| --- | --- | :---: |
| `./scripts/wsl-pnpm.sh --filter @wuxia/mobile-web test` | **`18 passed (18)`，`92 passed (92)`**（含 `v108-prominent-wuxia-guide.test.tsx` 3/3、`v107-update-banner-and-basic-clarity.test.tsx` 6/6） | PASS |
| `./scripts/wsl-pnpm.sh check:cleanroom` | `[CLEANROOM-OK] Scanned 153 file(s) under [packages, apps, content], 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:zero-graphics` | `[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 95 source/content file(s), 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK] code_gzip9=184128 B (< 184320 B; index-C3aDLQ49.css=4086B, index-Cy59q03i.js=180042B); world_gzip9=104735 B (<= 262144 B); sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.` / `[CAP-ARTIFACTS-OK] sw_files=0; total_files=5.` | PASS |

---

## 2. 逐条引擎公式保真核验（`WuxiaGuideBody` vs 引擎源码真源）

逐条比对 `apps/mobile-web/src/ui/VersionUpdateBar.tsx:177-208` 全部 6 卡 17 条口诀与 `packages/engine/src/{formulas,stats,clock,engine,cultivation}.ts`、`content/core/{balance,basic-skills}.yaml` 一手源码：

| 指南条目 | 指南文案 | 引擎一手真源核对 | 结论 |
| --- | --- | --- | :---: |
| 一 · 臂力 | `加攻伤招架（基本拳脚每10级+1）` | `formulas.ts:113,171-181`（伤害与招架 `modifyingAttr=str`）；`basic-skills.yaml:34`（`passive_stat_bonus: { stat: str, divisor: 10 }`） | PASS |
| 一 · 敏捷 | `加命中脱战（基本轻功每10级+1）` | `formulas.ts:111`（攻击命中 `modifyingAttr=agi`）+ 脱战；`basic-skills.yaml:85`（`divisor: 10`）；实现方主动核实并删去草稿中不属本引擎的「出招先手」，严谨准确 | PASS |
| 一 · 悟性 | `加速练功闪避（读书识字每10级+1）` | `formulas.ts:112`（闪避 `modifyingAttr=int`）；`cultivation.ts:47`（练功进度）；`basic-skills.yaml:133`（`divisor: 10`） | PASS |
| 一 · 根骨 | `抬内力与血限（基本内功每10级+1）` | `formulas.ts:28-31`（内力上限年龄项 `baseBon`）；`stats.ts:334`（门派气血加成）；`basic-skills.yaml:11`（`divisor: 10`） | PASS |
| 一 · 道德/福缘/年岁 | `道德>=128正道、<128暗榜；福缘助学武；年岁真时增，高境驻颜` | `formulas.ts:13,217`（`MORALS_MIDLINE=128`）；`cultivation.ts:59`（`luck` 助学武进度）；`clock.ts:40` + `formulas.ts:314-359`（真时增岁与高境驻颜） | PASS |
| 二 · 基本功与门派武学 | `最终威力 = 门派武功 + 对应基本功 ÷ 2`；请教不卡基本功，自练/耗潜能练/实战进度不超基本功 | `formulas.ts:71`（`Math.floor(basicLv / 2) + specialLv`）；原版《白金英雄坛说》规则 100% 吻合 | PASS |
| 三 · 打坐修内与气血上限 | `气血上限 = 100 + 内力上限 ÷ 4 + 年龄加成`；上限随内功/基本内功/经验/年岁根骨升 | `formulas.ts:23-31`（`100 + floor(maxfp/4) + ageTerm + sectBonus`；`fpKfLv*10 + floor(exp/1000) + (age-14)*baseBon`） | PASS |
| 四 · 加力与内力增伤诀窍 | 最高「内功有效等级 ÷ 2」；`加力 > 0` 剩余内力 `÷20（上限 +150）` 灌入伤害，设 `0` 无效；持兵刃加力折算 `÷6`，空手吃满 | `engine.ts:654`（`floor(force.effectiveLevel / 2)`）；`formulas.ts:171-177`（`min(remainingFp, 3000) / 20` 即 `+150` 上限，`fpSpent===0` 不触发）；`balance.yaml:32`（`weapon_fp_divisor: 6`） | PASS |
| 五 · 战斗、疗伤与挂机 | 绝招带「绝」标、顶栏「说明」、外伤 vs 内伤、切磋 vs 决斗；挂机在线离线真时涨经验潜能银两，装内功与高悟性加速（离线不限时） | `clock.ts:125-146`（经验/潜能/银两三轨、`forceMultiplier * intMultiplier`）；`balance.yaml:65`（`offline_cap_sec: 0` 无时长上限，仅 10 年溢出护栏） | PASS |
| 六 · 多档存档与热更新 | 本机 4 独立角色互不覆盖、「更多」切角、换机存档码、新版顶栏提示刷新 | 与 `v1.0.6` / `v1.0.7` 实际能力完全吻合 | PASS |

---

## 3. 5 处显眼指南入口与战斗清晰度实机截图目检（`360x780 @ 2x`，高分核验）

1. **5 处零杂乱直达入口（源码 + 单测 + 实机图全部闭环）**：
   - 探索底栏 `quick-guide-btn`（`ContextQuickTextRow.tsx:838`）与 `休整` 并排，见 **`v108-1-prominent-guide-entries.png`**：暖琥珀细框 `[指南]` 醒目克制，与 `[周教头·师]`、`休整` 同行零拥挤、零增高、下方十字罗盘与 5 栏导航舒展平衡；
   - 休整抽屉标题栏 `rest-guide-btn`（`ContextQuickTextRow.tsx:812`）；
   - 武学/人物页标题栏 `sheet-guide-btn`（`PureTextOverlaySheet.tsx:844`，行囊页克制不挂）；
   - 登录大厅 / 创角页 / 新建子页 `entry-guide-btn`（`CharacterCreateView.tsx:75,173`，复用唯一 `<WuxiaGuideBody />` 与 `entry-guide-back-btn`，0 重复文案）；
   - 更多页置顶首项 `more-open-help`（副标 `属性 · 基本功 · 打坐 · 加力 · 战斗速查`，保持 `menuCount === 4` 与 `17px zeroVerticalScroll=true`）。
2. **《玩法指南》排版目检（`v108-2-wuxia-guide-attributes-skills.png`、`v108-3-wuxia-guide-meditate-fpplus.png`）**：
   - 6 张暖纸卡片左带 `3px` 琥珀竖边（`.gd-c`），标题沉稳清晰、每条「加粗短标：一句话口诀」扫读极快，无大段文字墙、无术语黑话、无溢出裁切。
3. **战斗顶栏双卡与战报区分目检（`v108-4-combat-versus-clarity.png`）**：
   - 完全落实 `#764` / `#765` 设计稿，较用户原反馈截图实现质变提升：
     - **我方卡（`combat-self-line`）**：左 `3px` 青黛/墨绿竖边 + `18x18` `[我]` 印章 + 正常血量 `血 341/402` 稳重深墨 `--ink`（不再误刺血红，仅 `<= 30%` 危血切红标）+ 右 `内 1168/1210 [停手1合]`（彻底去掉与底栏 `加力+22` 重复的 `(加力22)`）+ 底边 `3px` 墨绿纯 CSS 细血条（`combat-self-hp-bar`）；
     - **敌方卡（`combat-enemy-line`）**：左 `3px` 朱砂竖边 + `18x18` `[敌]` 印章 + `周教头` 紧贴浅灰境界 `看不透深浅` + 右 `血 562/680 数处淤青` + 底边 `3px` 朱砂纯 CSS 细血条（`combat-enemy-hp-bar`）；
     - **战报区（`TextBlockView.tsx:133-151`）**：我方出手 `【你 -> 周教头】` 左挂 `3px` 青黛竖边（`.ct-s`），敌方出手 `【周教头 -> 你】` 左挂 `3px` 朱砂竖边（`.ct-e`），回合攻防一眼分明；伤害子行（`.ct-sub` + `.nowrap` 原子分句）在 `·` 处整段换行（`（剩 562/680 ·` / `你耗内 42 · 自身定身 1 合）` 与 `（剩 341/402 ·` / `敌耗内 20）`），彻底消灭 `15)` 等尾字孤行断行；
     - **零图形与三主题兼容**：全部纯文字 + 纯 CSS（`svg/canvas/img = 0`），直接复用既有 `--hl / --dmg / --acc / --bgp / --bg3 / --bg` 变量，零新增主题变量即天然适配宣纸/夜墨/古屏三主题。

---

## 4. 问题分级清单（P0 / P1 / P2）

- **P0（阻断）**: 0 项。
- **P1（需改后再放行）**: 0 项。
- **P2（非阻塞轻微观察项）**: 1 项。
  - **`[V108-W1-D2-01]` 指南福缘词条可微补「铸兵」**（`apps/mobile-web/src/ui/VersionUpdateBar.tsx:183`）：当前写「福缘助学武」，在引擎中福缘还用于剑炉铸兵品质区间（`forge.ts:200`）。鉴于当前 `code_gzip9 = 184,128 B` 距 `184,320 B` 硬红线仅余 `192 B`，保持极精炼措辞完全合理，不建议为 2 字再冒挤破包体风险，留档备查即可。

---

## 5. 最终签收意见

`v1.0.8` Wave 1+2 合并交付在武侠指南口诀的引擎公式 100% 保真（并主动修正草稿「出招先手」偏差）、5 处零杂乱显眼入口、战斗顶栏 `[我]`/`[敌]` 双卡与 `3px` 纯 CSS 血条、战报左竖边敌我区分与防孤行断行以及包体红线控制（`184,128 B < 184,320 B`、`sw_sri=6/6`、`0` 图形、`0` Emoji）方面全部一次达标。

**领域与玩家体验 CR 结论：`SIGN-OFF: PASS`**，建议直接放行进入 `v1.0.8` 发布封版阶段。
