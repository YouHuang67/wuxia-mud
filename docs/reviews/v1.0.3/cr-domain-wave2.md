# v1.0.3 Wave 2 独立领域 / 武侠原味 / 大白话 / 玩家体验与真机视觉 CR 报告

- **审查对象**：`v1.0.3` Wave 2（`/ws` 任务 `20261230_v103_web_human_ux_overhaul`，`rev=3`，分支 `feat/v1.0.3-human-friendly-ux`，群板 `#593` / `#614` / `#621`）
- **审查角色**：`cr-domain-v2`（独立领域 / 武侠原味 / 大白话 / 玩家体验与真机视觉 CR，代码全程只读）
- **审查结论**：**`SIGN-OFF: PASS`**（`P0 = 0`，`P1 = 0`，`P2 = 3` 项非阻断后续润色建议）

---

## 一、总体评价

逐行审阅全部 10 个 `apps/mobile-web/src/**` 修改文件（3,363 行 diff）、新增 `apps/mobile-web/tests/v103-human-ux-overhaul.test.tsx`（457 行），并对照用户原始痛点截图（`media_1798624472828_95b9df13.jpg`）与 5 张终版 `dist-pwa` 实拍图（`360×780 @ 2x` 高清逐像素目检）后，确认 `#593` W2-1 ~ W2-6 全部要求均已**高质量、零妥协、原汁原味**落地：

1. **W2-1 彻底根治潜能双计数与秘籍撕裂**：物理删除了 `App.tsx`、`gameStore.ts`、`PureTextOverlaySheet.tsx`、`ContextQuickTextRow.tsx` 中全部 5 处 `potBadge / potDeltaBadge / lastIdlePotDelta` 重复叠加徽章及死计时器；`PureTextOverlaySheet.tsx` 调用 `selectInventoryTextList(state, registry, liveOverrides)` 与 `selectNpcTextSheet(state, roomTeacher.npcId, registry, liveOverrides)`，行囊秘籍研读按钮与师父快捷条均随 1 秒实时预览同步点亮。
2. **W2-2 武学页零黑话、零刷屏、零骗点击**：
   - 未学任何非基本功时顶部折叠为 1 行直白说明（`当前均以基本功应敌；学会门派武功或内功心法后可在此装配`）；
   - 已有非基本功时保留 `skill-slot-row-${slot}`，仅展示武功名与等级，不配套时以大白话标明（`未生效：缺配套兵刃` / `未生效：兵刃不配套` / `未配妥：暂按基本招架`）；
   - 武功卡清零 `有效 N` 与刷屏 `毫不足虑`，改为 `[内功]/[剑法]/[刀法]/[拳脚]/[棍杖]/[鞭法]/[轻功]/[招架]/[学识]` + `[已装配]` + `进度 X/Y`；
   - 师父快捷条按真实 `canLearn` 过滤：`learnableCount > 0` 时渲染可点按钮直跳 `focusSection: 'learn'`，`0` 门可学时渲染静态白话原因不再骗点击；
   - 页内练功留页内刷新反馈（去掉 `onClose()`），`BATCH_GRANULARITY_OPTIONS` 改 `连升 | 升1级`（保持师父学武/秘籍研读 `LEARN_GRANULARITY_OPTIONS` `学满 | 升1级` 兼容 `viewport-smoke.mjs`），`潜能速练` 改 `耗潜能练`，显性展示 `免费自练受阻：...`，手动装配兵刃/拳脚武功时按匹配条件自动同步招架槽。
3. **W2-3 休整抽屉零烧潜能陷阱与战外加力闭环**：物理删除废弃 `'condense'` 分支；常驻展示 `打坐修内` 行（未配内功心法时置灰指引去学并装配心法，带内伤/非安全区时按引擎安全理由置灰，绝不静默烧潜能）；`maxfp > 0` 时底部提供紧凑战外 `加力` 档位切换（附 `每次出招多耗内力换额外伤害`）；保留 `quick-auto-recover-btn` 与 `quick-rest-inn-btn` 并清晰区分自动恢复与单次休息副文案。
4. **W2-4 行囊、请教、当铺与铸剑防误触闭环**：
   - 行囊：已穿戴装备隐藏「丢弃」，未穿戴装备「丢弃」接入 `TwoStepConfirmPrompt`（提示闲置可去当铺换银两）；全装备展示 `属性：equipStatsBrief`；`对比已装：` 独立成行并按正负分别绿/红着色（彻底终结 `-31 防御` 标绿的反直觉显示）；多技能秘籍去重合并相同 `disabledReason`；
   - 师父请教：横幅修正为 `实战经验不足（当前 X，下级需 Y）`，头部展示 `已学 X/20 门`（`>= 12` 门温和提示上限）与学费场景银两，禁用后缀收紧为短词并在底部汇总超长条件脚注；
   - 当铺：`全当(+X两)` 直观标明总得银，`quantity >= 3` 或总价 `>= 100` 两走内联二次确认防误触；
   - 铸剑：经验/银两经 `formatCompactNumber` 简写（`15万` / `2万两`），4 格 `SegmentedControl`（`剑 | 刀 | 棍杖 | 鞭`），空名提示 `请先输入 2~4 个汉字神兵名`，重铸二次确认注明无论留旧或换新均计入重铸次数。
5. **W2-5 战斗、二次确认、人物/创角、地图/手札/指南收口**：
   - 战斗：`停止自动`、`速度 极速`、`(加力N)`（带伤时自动紧缩 `[伤]` 防止 360px 截断）、`跳过本合`、绝招显 `（耗X内 / 停Y合）` 与不可用原因、吃药显 `effectBrief`、无可替换未装配同槽武功时隐藏无意义的「换招」；
   - `TwoStepConfirmPrompt.tsx`：400ms 防误触锁严格仅锁红色确认按钮，`取消 / 手下留情 / 保留物品` 0ms 立即可点；
   - 人物与创角：首行 `姓名 + nowrap 门派`（彻底修复 `江湖初客` 单字孤行），次行 `性别 · 年龄 · 相貌 · 时辰`；境界补 `下一阶 X（修为 A/B）`；`先天N -> 基础N`；攻防标明 `装备加成：攻击 X · 防御 Y` 并显示非零命中/闪避（经对照 `stats.ts:424-427` 确认 `derived.atk/pdef/hit/eva` 确为纯装备加成汇总，口径 100% 准确）；侠义分界注明 `≥128正道悬赏 / <128暗榜`。创角页去除 `手动档1（手动）` 重复括号、余点为 0 置灰 `+` 禁偷扣臂力、`根骨` 补注 `内力上限·后续气血`、选 `女 / 隐` 显示 `注：八卦门仅收男弟子，花间阁仅收女弟子`；
   - 地图/手札/指南/舞台/存储：`本镇地图 -> 当前区域`；`江湖总览` 按 `registry.sectsMeta` 数据驱动标注各区域门派（经对照 `wuxia-world.bundle.json` 全部 11 区域实测，6 大门派总部 6/6 精准命中，城镇/官道/匪寨/归墟 0 误标）；手札悬赏前置区域名；`领取悬赏赏格 -> 领取悬赏奖励`；`未载入内存 -> 未记录刷新前的旧回合`；`storage.ts` / `gameStore.ts` 清除 `IndexedDB` / `校验` / `核验`；玩法指南补齐内功打坐与出镇拜师/逍遥散人核心指引；保留舞台 `环顾` 与 NPC 抽屉 `决斗` 原名兼容冒烟脚本。

---

## 二、5 张终版 `dist-pwa` 真机实拍图（`360×780 @ 2x`）独立视觉核查

经 SHA-256 与时间戳核验，5 张截图在 `30a1a34b-...` 与 `d9387f6f-.../v103-screenshots/` 字节完全一致，且全部拍摄于终版 `dist-pwa`（`index-CMnDPRYs.js`）构建之后。逐张高清目检如下：

| 截图 | 对照验收项 | 目检结果 |
| :--- | :--- | :--- |
| `v103-1-skills-zero-jargon.png` | 对比用户原图 `media_1798624472828_95b9df13.jpg`：0 `(+1)` 潜能双计数、0 `有效 N`、0 刷屏 `毫不足虑`、折叠基本功卡、静态防骗师父提示、分类短签 + `进度 X/Y` | **PASS**（视觉清爽度提升极显著，零换行截断、零溢出） |
| `v103-2-rest-meditate-fpplus.png` | 悦来客栈带内伤场景：`打坐修内` 常驻且安全置灰不偷烧潜能、`一键恢复` 与 `客栈休息` 副文案清晰区分、底部战外 `加力（当前 +11）` 4 档单排清晰、0 潜能双计数 | **PASS**（层级分明，无静默潜能陷阱） |
| `v103-3-bag-safe-drop-stats.png` | `金纹细鳞甲 已装备` 隐藏「丢弃」且展示完整 `属性`；`青烟轻罗衫` 独立 `对比已装：` 行绿字 `+13/+2`、红字 `-31/-2/-3` 清晰直观，0 潜能双计数 | **PASS**（装备对比一目了然，彻底根除误删与反色） |
| `v103-4-character-plain.png` | 首行 `陆沉` + 右侧 `江湖初客` 单行不折行；`下一阶 初学乍练（修为 10/15）`；`基础20`；`装备加成：攻击 12 · 防御 55 · 命中 +4 · 闪避 -4`；0 潜能双计数 | **PASS**（清晰易懂；仅括号数字偶有极轻微跨行折断，见 P2-03） |
| `v103-5-combat-controls-plain.png` | `速度 极速`、`内 260/260(加力16)` 无截断、绝招抽屉清晰显示 `回风叠刀（耗42内）` 与 `八方连斩（耗75内 / 停1合）`、无可换功隐藏「换招」 | **PASS**（按钮密度与可读性极佳） |

---

## 三、分层问题清单（P0 / P1 / P2）

### P0（阻断级）：0 项
无。

### P1（阻断放行）：0 项
无。

### P2（非阻断后续润色建议）：3 项

1. **`[V103-W2-D2-01]` `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:621-647` 双师同室优先匹配有可学武功的师父**
   - 现状：`roomTeacher` 沿用既有逻辑仅取房间内第一位 `roleGroup === 'teacher'` 的 NPC。在玄真前庭（松风道人/鹤亭道人）、镇远演武场（铁震岳/韩千刃）、寒梅雪庭（凌霜教习/秦封剑）等双师同室场景中，当外门师父已学满而同室二代师父仍有可学武功时，快捷条可能展示第一位师父的“所授武功均已学满”。后续版本可遍历在场所有师父并优先选中 `learnableCount > 0` 者。
2. **`[V103-W2-D2-02]` `apps/mobile-web/src/ui/ContextQuickTextRow.tsx:1322-1323, 2116` 战外加力上限为 0 时免展示单档 `[0]`**
   - 现状：条件为 `p.maxfp > 0`。极早期新手若刚修出少许内力但内功修为仅 1 级（`Math.floor(1/2) === 0` 且 `p.fpPlus === 0`），休整底部会显示仅含单个 `0` 选项的控件。后续版本收紧为 `p.maxfp > 0 && (maxRestFpPlus > 0 || p.fpPlus > 0)` 即可。
3. **`[V103-W2-D2-03]` `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx`（人物页 `v103-4-character-plain.png`）360px 括号短语防孤折**
   - 现状：在 360px 视口下，`（修为` / `10/15）` 与 `（基础` / `20）` 在行尾有轻微拆行（完全可读、无溢出）。后续版本可给对应括号片段套 `.nowrap` 使排版更利落。

---

## 四、独立作用域、卫生与 WSL 门禁复核证据

1. **作用域核验（`git status --porcelain` & `git diff --stat HEAD`）**：
   - Wave 2 改动严格限定于 `apps/mobile-web/src/**`（10 文件）与 `apps/mobile-web/tests/**`（7 修改 + 1 新增 `v103-human-ux-overhaul.test.tsx`）；
   - `content/**`、`packages/content-schema/**`、`apps/cli-runner/**`、`package.json`、`pnpm-lock.yaml` 均为 **0 diff**，`packages/engine/**` 与已封存的 Wave 1 一致零额外触碰。
2. **文件卫生与全站黑话扫描（全部 18 个 `apps/mobile-web/**` 变更/新增文件）**：
   - `0 BOM`、`0 CRLF`、`0 Emoji`、`0 TS any`；
   - 全目录扫描 `apps/mobile-web/src/**`：全部 36 项禁用黑话/旧残留（含 `有效`、`门派内功`、`锚点`、`杂持`、`无性`、`江湖密令`、`状态比例`、`内伤上限`、`退化为`、`无法出招`、`门户`、`赏格`、`江湖经验`、`IndexedDB`、`校验`、`核验`、`潜能修内`、`潜能速练`、`暂停手操`、`本镇地图`、`未载入内存`、`轻功飞渡`、`先天`、`potDeltaBadge`、`potBadge`、`lastIdlePotDelta`、`已达当前实战经验上限`）均为 **0 命中**。
3. **独立 WSL 门禁实测（全部 exit 0）**：
   - `wsl-pnpm.sh --filter @wuxia/mobile-web test`：**`13 passed (13)`，`72 passed (72)`**（含 `v103-human-ux-overhaul.test.tsx` 4/4 及 `v011-clarity-and-rest.test.tsx` 4/4）；
   - `check:cleanroom`：**`[CLEANROOM-OK] Scanned 144 file(s) under [packages, apps, content], 0 violations.`**；
   - `check:zero-graphics`：**`[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 94 source/content file(s), 0 violations.`**；
   - `check:pwa-artifacts -- --pwa`：**`[PWA-ARTIFACTS-OK] code_gzip9=181590 B (< 182500 B 护栏 < 184320 B 硬上限; JS 177533 B + CSS 4057 B); world_gzip9=104735 B; sw_sri=6/6; zod_leaks=0.`**。

---

## 五、签收结论

**`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 3` 非阻断建议）**，准予封存 Wave 2 并进入 `v1.0.3` Wave 3 终版发布流水线。
