# `wuxia-mud` `v1.1.1` Phase 2 规格书独立交叉审查报告（Domain / 英雄坛原味 / UI 视觉与文案 CR）

- **审查对象**：
  - [v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md)（冻结规格书草案）
  - [v111-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-control-ledger.md)（全流程进度与风险台账）
  - 联查上游调研与一手源码：[research-skill-tier-ui.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-skill-tier-ui.md)、[research-hero-combat-diversity.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-hero-combat-diversity.md)、[wuxia-world.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/wuxia-world.bundle.json)、[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)、[AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts)、[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts)、[check-cleanroom.mjs](file:///D:/projects/wuxia-mud/scripts/check-cleanroom.mjs)
- **审查人**：`v111-cr-domain`（独立领域 / 英雄坛原味 / UI 视觉与文案交叉审查员，严格只读产品源码与内容 YAML）
- **审查结论**：Round 1 `REQUEST CHANGES`（`0P0 / 5P1 / 4P2`）-> **Round 2 复审 `SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**
- **当前剩余缺陷**：**`P0 = 0`，`P1 = 0`，`P2 = 0`**（附 1 条 Wave 1/2 落地提醒，不阻断规格冻结）

---

## 一、总体评审结论（事实与核验分层）

### 1. 明确通过项（已逐项一手实测核验）

1. **49 门武学四档品阶公式（`9 基础 / 6 入门 / 14 上乘 / 20 绝学`）完全自洽、无反直觉错档**：
   - 基于 [wuxia-world.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/wuxia-world.bundle.json) 全量 49 门武学一手复算 `deriveSkillTier`（裁决 2 冻结公式），分布精确为 `T0 = 9 / T1 = 6 / T2 = 14 / T3 = 20`，`anping-demo` 8 门恒为 `6 基础 + 2 入门`。
   - PM 裁决 2 移除 `dodge` 的 `|| hasAct` 条件是关键纠偏，彻底避免 `燕回步`（`sum = 14`，上限 60 级）在补招后误晋 `3 绝学`。
   - 六大门派唯一毕业内功与散人 `太和养元功`（全为 245 级上限且均带绝招）齐入 `T3 绝学`；轻功仅两门专精极速身法（`幻影迷踪步 36`、`惊蝶步 34`）入 `T3 绝学`，其余 5 门门派/散人轻功（`24..32`）入 `T2 上乘`，既有清晰层级又避免 `T3` 过度通胀；3 门非基本秘传被动（`嗜血劲`/`赤莲侠义录`/`驻颜清心录`）入 `T2 上乘`，与 `读书识字`（`T0 基础`）清晰分层。
2. **26 -> 52 招正统武侠骨架纯正、零越界、零禁词、零洁净室隐患**：
   - 严守传统三槽出招（`[主攻, 轻功, 内功]`）、既有 9 种 `CombatStatusKind` 零扩张、单门武学 `<= 2` 招、常态战斗 `2~4` 招封顶，无玄幻词条或 `mp_cost > 0`。
   - 逐条核验全部 26 个新绝招 ID（与既有 26 招 0 重名）、招名（26/26 严格 4 汉字，与既有绝招 0 重名）、解锁级（安平 `10~15` 级、门派一阶 `35~50` 级、中坚 `55~65` 级、高阶 `85~105` 级，对照 [formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L28-L32) Lv15 玩家 `fullFp ≈ 220`，12~18 耗内顺滑无前期卡死）、门派状态分工（同派轻/内零重叠，启用 6 项引擎既有沉睡机制，无堆叠废招）。
   - 对 `v111-design-spec.md`、`v111-control-ledger.md` 及 26 个新招名全量扫描 [check-cleanroom.mjs](file:///D:/projects/wuxia-mud/scripts/check-cleanroom.mjs#L42-L122) 洁净室黑名单与全部历史废弃术语（`v1.0.3` / `v1.0.6` / `v1.0.10` 术语守卫词表）及 Emoji，结果均为 **0 命中**。
   - 裁决 1 将 `GUIDE_RAW` 迁至 `content/packs/anping_town/patches.yaml` 而非 `content/core/`，且 `归元固气` 走 `SkillPatchDefSchema.add_actives`，严密守住了 `anping-demo.bundle.json` 0 字节冻结红线。
3. **三主题 WCAG 2.1 AA 水墨色板复算 100% 达标**：
   - 基于 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L66) 精确复算 `paper / night / terminal` 三主题全 4 表面（`--bg / --bg2 / --bg3 / --bgp`）：
     - `paper` 宣纸 `--acc` 由 `#8C5A14`（on `--bg3` 仅 `4.22:1` FAIL）微调至 `#7F500F` 后，on `--bg3` 升至 **`4.96:1`**，同时 `.special-tag` 反白升至 `6.15:1`；`--ink2`（`5.49:1`）、`--rt3`（`4.70:1`）、`--rt4`（`5.37:1`）、`.sk-new`（`7.95:1`）全部 `>= 4.70:1`；
     - `night` 夜墨全表面 `5.59:1 ~ 8.80:1`，`.sk-new` `5.65:1`；
     - `terminal` 古屏全表面 `4.81:1 ~ 12.73:1`，`.sk-new` `10.63:1`。
   - 0 新增 CSS 变量、禁用警示红充当高品阶色、配合非纯色文字短标与 2px/3px 左线双编码，契合纯文字古籍水墨美学。

### 2. 需修订的阻塞项摘要（P1 须在冻结开发前补齐规格）

本次独立审查发现 **5 项 P1 规格缺口**（均已附源码行号与精确像素/公式实证）与 **4 项 P2 体验与一致性精修项**，集中在 `360px` 2 列战斗绝招自定招截断、战中换招规则文案脱节、装配预览数值基准失真、既有单测适配漏项及 6 态真机截图覆盖盲区。补齐后即可零返工入波。

---

## 二、问题清单（P0 / P1 / P2）

### P0 阻塞项（0 项）

无。

---

### P1 必改项（5 项，须修订入 `v111-design-spec.md` 后再准出开发）

#### `V111-SPEC-DOMAIN-P1-01`：`360px` 战斗底栏 2 列网格未核算 `XX内·自定1合`，扩招后新手双招与 5 字绝招将被截断

- **位置**：`v111-design-spec.md §5.2.3`；上游依据 [research-hero-combat-diversity.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-hero-combat-diversity.md#L272-L278)；一手源码 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L261-L269)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L107-L111)。
- **实证分析**：
  - `360px` 视口下 `.cs-g` 2 列按钮宽 `(360 - 24 - 6) / 2 = 165px`，扣除 `padding: 0 8px` 与 `2px` 边框，单键净宽 `147px`。
  - `#924 §4.2` 仅验算了 `42内·免合`（`54px`），遗漏了全仓既有 **7 招 `self_stun_rounds: 1` 绝招** 的 `fmtSpCost` 输出 **`XX内·自定1合`**（`12px` 字号下实宽约 **`72~74px`**）。
  - 在 `v1.1.0` 中安平新手仅 1 招，`.cs-g.is-single` 为全宽 `336px` 从未暴露；但 `v1.1.1` 补齐 `燕掠轻身` / `归元固气` / `崩拳破势` 后，新手安平剑（`流云疾刺`，`20内·自定1合`）与安平拳（`劈山直拳`，`25内·自定1合`）将**立刻进入 2 列网格**：
    - 4 汉字自定招：`19px [绝] + 4px 间距 + 54px 招名(13.5px) + 4px 间距 + 73px (20内·自定1合) = 154px > 147px`；
    - 5 汉字自定招（玄真剑 `云水连环剑` `65内·自定1合`）：`19 + 4 + 67.5 + 4 + 73 = 167.5px > 147px`。
  - 由于 `.cs-g .ds` 为 `flex: 0 0 auto` 而 `.cs-g strong` 带 `text-overflow: ellipsis`，全部 7 招自定绝招名（含新手第一战的 `流云疾刺`/`劈山直拳`）都会在 `360px` 上被静默截成 `流云疾…` / `劈山直…` / `云水连…`。
- **规格修补要求**：
  - 在 `v111-design-spec.md §5.2.3` 补充 `.cs-g` 2 列紧凑防截断规则（不改 `20内·自定1合` 文本以保 [v105-flat-specials-and-combat-help.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx#L122) 绿通，仅约 `+15~25 B` CSS）：
    - 收紧 `.cs-g > button` 为 `padding: 0 5px; gap: 3px;`（净宽增至 `153px`），`.cs-g .ir` 间距 `3px`，`.cs-g strong { font-size: 13px; }`，`.cs-g .ds { font-size: 11px; }`（`XX内·自定1合` 缩至 `~64px`，4 汉字招总宽 `~138px <= 153px`，5 汉字 `云水连环剑` 亦压至 `~151px <= 153px`）；若真机字宽仍有 1~2px 溢出，允许在 2 列 `.cs-g:not(.is-single)` 启用紧凑双行（上行 `[绝] 招名`，下行 `.ds` 代价，`min-height: 44px` 不变）彻底消灭任何 5 汉字招或 `内力38/70` 截断。

#### `V111-SPEC-DOMAIN-P1-02`：战中换招「每合限 1 次」漏改前端说明与抽屉标题，UI 与引擎规则正面矛盾

- **位置**：`v111-design-spec.md §2.3 (裁决 3.4)`、`§5`（Wave 2 全节遗漏）；一手源码 [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L267-L268) 与 [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L311-L328)。
- **实证分析**：
  - 裁决 3.4 冻结 `balanced` 模式下 `COMBAT_SWITCH_SKILL` 每合限换 1 次、定身禁换，并同步修改 `queries.ts:L841` `switchCostTag = isBalanced ? '·限1' : '·免'`。
  - 但 `ContextQuickTextRow.tsx` 中 `L268`（战斗说明）硬编码 `['换招', '战中切招·免合']`，`L328`（战中换招抽屉头）硬编码 `'不耗回合'`，均未区分 `isBal`（对比紧邻 `L267`/`L311` 的 `吃药` 已按 `isBal` 显示 `每合限1` / `每合限1次 · 不耗回合`）。Wave 2 规格未列出这两处联动修改，实装后将导致默认 `balanced` 模式下界面提示与引擎拒收行为自相矛盾。
- **规格修补要求**：
  - 在 `v111-design-spec.md §5.3` 或 `§5.4` 明确要求 Wave 2 同步更新 `ContextQuickTextRow.tsx:L268` 为 ``['换招', `战中切招·${isBal ? '每合限1' : '免合'}`]``、`L328` 为 `isBal ? '每合限1次 · 不耗回合' : '不耗回合'`（与 `吃药` 口径一致）。

#### `V111-SPEC-DOMAIN-P1-03`：装配效果 1 行预览存在 3 处数值口径失真（内功满血差值倒挂、未持兵刃虚高差值、轻功漏印招架）

- **位置**：`v111-design-spec.md §5.3.2`；上游 [research-skill-tier-ui.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-skill-tier-ui.md#L196-L208)；一手源码 [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L174-L180) 与 [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L306-L307)。
- **实证分析**：
  1. **内功「满血可达」差值基准错配**：`stats.ts:L306` 的 `derived.fullHp = computeFullHp(p.maxfp, ...)` 基于**当前已修 `p.maxfp`**，而预览的 `projFullHp = computeFullHp(max(p.maxfp, projFullFp), ...)` 是**打满该内功后的可达满血**。若拿 `projFullHp` 减去 `derived.fullHp`：当玩家已装 `两仪归元功 80级`（`derived.fullFp = 1100`）但仅打坐到 `p.maxfp = 200`（`derived.fullHp = 150`），查看更弱的 `归元吐纳功 60级`（`projFullFp = 900`，`projFullHp = 325`）时，将荒谬地显示 **`可修内限900(-200) · 满血可达325(+175)`**（内限红字大跌、满血却绿字大涨）！
  2. **兵刃未持对应兵器时盲算 `Δeff` 虚高**：`stats.ts:L175-177` 中空手无兵器时 `derived.slots.weapon.effectiveLevel = 0`。未持剑看 `清风剑法`（`eff = 45`）若盲算 `45 - 0`，会示 `装后：有效45(+45) · ... · 需持剑`，将实际尚未生效的槽位渲染出虚高绿字差值。
  3. **轻功预览漏印 `kf_pp`（`架+N`）**：全仓 8 门非基本轻功中 **5 门拥有 `kf_pp > 0`**（`流风回雪步 架+8`、`踏云借风步 架+6`、`云鹤纵步 架+6`、`惊蝶步 架+4`、`踏罡游步 架+4`，且其技能描述均明言「稳固拆招/助长招架」）。§5.3.2 仅印 `闪/命>0项`，会使 `流风回雪步`（`sum = 32`）看起来不如 `惊鸿掠雪步`（`sum = 31`）。
- **规格修补要求**：
  - 在 `v111-design-spec.md §5.3.2` 冻结三项精确口径：
    1. **内功同口径求差**：定义当前已装内功基准 `curCapFp = eq.force ? derived.fullFp : p.maxfp`、`curReachableHp = computeFullHp(Math.max(p.maxfp, curCapFp), p.age, derived.sectHpBonus)`，分别计算 `Δfp = projFullFp - curCapFp`、`Δhp = projFullHp - curReachableHp`（`0` 则省略括号），彻底杜绝内限跌而血限涨的倒挂；
    2. **兵刃未持对应兵器省略差值**：当 `slot === 'weapon' && (!derived.hasWeapon || def.weapon_type !== derived.weaponType)` 时，仅显示 `有效N · 伤/命/劲/闪/架>0项 · 需持X`，不打印误导性 `(+Δ)`；
    3. **轻功与攻功共用 `伤/命/劲/闪/架 > 0` 格式化器**：轻功 1 行预览完整显示 `闪/命/架 > 0` 项（至多 3 项，1 行轻松容纳且反而减少前端分支字节）。

#### `V111-SPEC-DOMAIN-P1-04`：既有单测同步清单漏列 `v105:L310-316` 精确断言，且未冻结 `skill-actives-line-*` 容器 `data-testid`

- **位置**：`v111-design-spec.md §5.3.3, §5.5.1`；一手源码 [v105-flat-specials-and-combat-help.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx#L309-L318) 与 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L428-L433)。
- **实证分析**：
  - `v111-design-spec.md §5.3.3` 将武学页绝招行改为方案 A（删除 `· 装配即上场`，改为 `绝招·<招名>（...）` + `active.desc`）。
  - 但 `§5.5.1` 仅列出更新 `v105-flat-specials-and-combat-help.test.tsx:L318`（归元吐纳功 0 招断言），漏列了紧邻其上的 **`L310-316`**——该处用 `.toBe('绝招：流云疾刺（耗20内 · 装配即上场）')` 与 `.toBe('绝招：柔劲暗涌（耗40内 · 装配即上场） / 圆转牵丝（100级解锁 · 装配即上场）')` 做全字符串精确断言，按方案 A 实施后必挂。
  - 同时，方案 A 从单行变为每门武学多行（1~2 招 × 标题+描述），规格未明确要求外层容器继续保留 `data-testid="skill-actives-line-${sk.skillId}"`（违反红线 3 公共 `data-testid` 锁定契约风险）。
- **规格修补要求**：
  - 在 `§5.3.3` 显式写明：外层绝招预览块必须继续携带 `data-testid="skill-actives-line-${sk.skillId}"`；
  - 在 `§5.5.1` 将适配范围补全为 `apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx:L310-318`（验证方案 A 标题元标、`active.desc` 直读与无 `· 装配即上场`，并将 0 招用例改为测 `basic_force` 或学识被动）。

#### `V111-SPEC-DOMAIN-P1-05`：6 态真机截图方案存在 3 处结构盲区，无法 100% 验真本版核心视觉与交互痛点

- **位置**：`v111-design-spec.md §5.5.3`。
- **实证分析**：
  1. **底栏 `武学 新` 徽标（`tab-skills`）0 帧覆盖**：按 `§5.4.2`，底栏 `武学` + `新` 仅在**未打开 `skills` 浮层**且 `newSkills.length > 0` 时渲染。`v111-1/2/3` 全部处于 `skills` 浮层内，`v111-4` 未约定刚习得新功状态，导致全部 6 张截图没有任何一张能验真 `360px` 底部 5 键均分下 `武学 新` 零折行、零溢出。
  2. **`v111-4` 允许拍「周教头」会漏检本版唯一改色 Token（宣纸 `--acc #7F500F` on `--bg3`）**：周教头仅授 `T1 入门` 与 `T0 基础`，不含任何 `T3 绝学` 行；若 `v111-4` 拍周教头，最关键的宣纸 `--acc` on `--bg3`（`4.96:1`）真机可读性将被彻底漏验。
  3. **`v111-6` 将两个互斥状态合写为 1 个文件名**：`v111-6-combat-3-specials-and-disarm-scroll.png` 要求同时展示「3 招尾键拉齐居中」与「缴械 5~6 招限高滚动」，两者在单次战斗界面中互斥，无法同帧拍摄。
- **规格修补要求**：
  - 将 `§5.5.3` 升级为 **7 帧精确验真矩阵**（全在 `360×780 @ 2x` 下实拍）：
    - `v111-1-skills-paper-tiers-new-preview.png`：宣纸主题武学页（含上场配招 `有效N`、4 档色阶 + 2/3px 左线 + `[新]` 标 + 兵刃/内功/轻功 1 行预览 + 方案 A 绝招描述，并另卷或同屏确认 `基本功/学识与被动` 内联被动值）；
    - `v111-2-skills-night-tiers.png`：夜墨主题武学页；
    - `v111-3-skills-terminal-tiers.png`：古屏主题武学页；
    - `v111-4-npc-learn-master-4tiers-and-new-tab.png`：**宣纸主题**打开全 4 档师父 **`玄微真人`** 学武抽屉（同屏含 T3 `绝·两仪归元功`/`绝·两仪玄剑`、T2 `上·踏云借风步`、T1 `入·清霜短刀`、T0 `基本内功`，实检 `--acc #7F500F` on `--bg3` 与 5 字名单行齐整），且在**刚习得 1 门新功、未切武学页**的状态下截帧，同步验真底栏 **`武学 新`** 零折行；
    - `v111-5-combat-4-specials-and-help-drawer.png`：4 招 `2×2` 满格（含 5 汉字自定招如玄真剑 `柔剑缠锋`/`云水连环剑`/`御风随势`/`化气卸锋`，实检 0 招名截断）+ 展开「战斗说明」不裁切底栏；
    - `v111-6a-combat-3-specials-anping.png`：安平剑 3 招（`流云疾刺 20内·自定1合` + `燕掠轻身` + `归元固气`）实检 3 招尾键居中 + 新手 2 列自定招零截断；
    - `v111-6b-combat-disarm-scroll.png`：缴械 5~6 招状态，实检 `.cs-g` `max-height: 112px; overflow-y: auto` 锁高且前 2 行 4 招可用、第 3 行 `已缴械` 露头可滚、战报区零溢屏。

---

### P2 建议精修项（4 项，低成本显著提升原味质感与工程稳健性）

#### `V111-SPEC-DOMAIN-P2-01`：八卦门空手构筑 `镇岳双推` 与内功 `镇岳刚气` 同前缀撞名

- **位置**：[research-hero-combat-diversity.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-hero-combat-diversity.md#L199-L200) & `v111-design-spec.md §4.2.2`。
- **问题**：八卦空手流 4 招为 `裂石崩掌`、`镇岳双推`（属 `定岳八方掌`）、`踏罡抢位`、`镇岳刚气`（属 `镇岳吐纳功`）。`定岳八方掌` 本名「定岳」，其高阶招却借用了内功名「镇岳」，使 2×2 底栏相邻两键同以「镇岳」开头，增加辨识成本。
- **建议**：将 `定岳八方掌` 的 `镇岳双推` 改名为 **`定岳双推`**（或 **`八方重推`**），令八卦空手 4 键首字互异（`裂/定/踏/镇`），名实完全相符。

#### `V111-SPEC-DOMAIN-P2-02`：NPC 学武抽屉 `T0 基础` 排序与武学页基本功经典序不一致

- **位置**：`v111-design-spec.md §4.6.1`；上游 [research-skill-tier-ui.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-skill-tier-ui.md#L180-L182)。
- **问题**：按当前 `SLOT_ORDER = { weapon:0, unarmed:1, force:2, dodge:3, parry:4 }` 对 NPC 学武列表全量排序后，全 19 位授武师长（含只授 8 门基本功的 `楚寒江` 与 `周教头`）的 `T0 基础` 会变为 `基本剑/刀/棍/鞭 -> 基本拳脚 -> 基本内功 -> 基本轻功 -> 基本招架`，与武学页经典序（`基本内功 -> 基本拳脚 -> 基本兵刃 -> 基本轻功 -> 基本招架`）相反，也将最核心的 `基本内功` 压至 4 门兵刃之后。
- **建议**：在 `compareSkillDefsStatic` 中仅对非基本功（`tier > 0`）采用 `weapon -> unarmed -> force -> dodge`（保证掌门/教头高阶兵刃拳掌置顶），对 `tier === 0` 统一沿用经典基本功序（`force -> unarmed -> weapon -> dodge -> parry -> knowledge`），使武学页与 19 位师父抽屉完全统一。

#### `V111-SPEC-DOMAIN-P2-03`：`WallIdleMeta.newSkills` 需补齐挂机重建透传、非 `setActiveOverlay` 离页清标与底栏 `52.8px` 宽度约束

- **位置**：`v111-design-spec.md §5.4`；一手源码 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L287-L310)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L782)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1294)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1325-L1333)、[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L274-L276)。
- **问题与建议**：
  1. `settleWallIdleOnState`（`L782`）、`enterPlayingWithState`（`L867`）均调用 `mkWallMeta(...)` 重建 `WallIdleMeta`，规格应明示 `mkWallMeta` 与 `parseWallIdleMeta` 必须透传 `newSkills`（并与 `state.player.skills` 取交集），避免 1 次挂机结算意外擦除未读 `[新]` 标；
  2. `setActiveOverlay('replay')` 在 `L1326` 提前 `return openRep()`，`returnToCreateScreen`（`L1294`）等也直接置 `activeOverlay: null`，建议将「离开 `skills` 批清 `newSkills`」收口为统一辅助并在 `L1326` 之前触发；
  3. `360px` 下底部 5 键每键净内容宽为 `(360 - 16) / 5 - 16 = 52.8px`，规格宜明示底栏 `tab-skills` 必须渲染无方括号的 `武学` + `<span className="sk-new">新</span>`（约 `47~49px <= 52.8px`，`margin-left: 2px` 以内），不可误用带方括号的 `[新]`（约 `59px` 会撑破等分）。

#### `V111-SPEC-DOMAIN-P2-04`：冻结单字槽位短标映射表并微调 NPC 可学行 `学 · 绝·` 双中点间距

- **位置**：`v111-design-spec.md §5.3.1`；一手源码 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L119-L125)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L585)。
- **问题与建议**：
  1. 既有 `getSkillCategoryTag` 返回双字（`剑法/刀法/棍杖/鞭法/拳脚/轻功/内功`），而 `§5.3.1` 示例采用单字 `[入门·剑] / [上乘·拳] / [绝学·剑]`。建议规格显式冻结单字映射（`剑/刀/棍/鞭/拳/轻/内/架/学`），避免开发保留双字导致 `[绝学·刀法]` 挤占 `360px` 标题行宽度；
  2. NPC 抽屉可学行 `学 · 绝·两仪玄剑` 中两个中点紧邻（`学 · ` 与 `绝·`），视觉略显顿挫；可在保留 `T0` 为 `学 · 基本剑法`（100% 兼容 `v101`/`v102`/`v110`/`viewport-smoke` 全部断言）的前提下，将 `T1~T3` 可学行渲染为 `学 ` + 着色 `绝·两仪玄剑`（或 `[绝]` 避让战斗 `[绝]` 仍用 `绝·`，仅省去 `学` 后多余中点），既清爽又省去字符拥挤。

---

## 三、核验清单与复审准出条件

`v111-pm-controller` 在 [v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md)（及同步台账）中闭环上述 **`P1-01 .. P1-05`**（建议一并吸纳 `P2-01 .. P2-04`）后，回提本审查员快速复核，确认无新增冲突即刻签发 **`SPEC-SIGN-OFF: PASS`**。

---

## 四、Round 2 Spec v1.1 独立复审与最终签字

- **复审对象**：[v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md)（Spec Freeze v1.1，`#933`）、[v111-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-control-ledger.md)
- **文件卫生复验**：`v111-design-spec.md` 与 `v111-control-ledger.md` 均通过 UTF-8 无 BOM、LF 换行、0 Emoji、0 洁净室与历史废弃术语扫描。

### 1. Round 1 全部 `5×P1 + 4×P2` 逐条关闭核验

| 缺陷 ID | 级别 | Spec v1.1 闭环位置 | 复核判定 |
| :--- | :---: | :--- | :---: |
| `V111-SPEC-DOMAIN-P1-01` | P1 | `v111-design-spec.md §5.2.3`（`.cs-g` 收紧至净宽 `153px`、字号 `13px/11px`，必要时 2 列双行保 `44px` 彻底防 7 招自定与 5 字招截断） | **VERIFIED** |
| `V111-SPEC-DOMAIN-P1-02` | P1 | `v111-design-spec.md §2 裁决 3.4`、`§5.3.4`（同步 `ContextQuickTextRow.tsx:L268, L328` 换招文案随 `isBal` 显示 `每合限1` / `每合限1次 · 不耗回合`） | **VERIFIED** |
| `V111-SPEC-DOMAIN-P1-03` | P1 | `v111-design-spec.md §5.3.2`（内功 `curReachableHp` 同口径求差防倒挂、未持对应兵器省 `(+Δ)`、兵刃/拳脚/轻功统一 `伤/命/劲/闪/架 > 0` 保留 5 门轻功 `架+N`） | **VERIFIED** |
| `V111-SPEC-DOMAIN-P1-04` | P1 | `v111-design-spec.md 红线 3`、`§5.3.3`、`§5.5.1`（锁定外层 `data-testid="skill-actives-line-${sk.skillId}"`，补全 `v105-flat-specials:L310-318` 全三处测试适配） | **VERIFIED** |
| `V111-SPEC-DOMAIN-P1-05` | P1 | `v111-design-spec.md §5.5.3`（升级为 7 帧矩阵：`v111-4` 宣纸 `玄微真人` 4 档全覆盖 + 刚学新功同步验底栏 `武学 新`；`v111-6` 拆为 `6a` 安平 3 招与 `6b` 缴械滚动） | **VERIFIED** |
| `V111-SPEC-DOMAIN-P2-01` | P2 | `v111-design-spec.md §2 裁决 4`、`§4.2.2`（`定岳八方掌` 第 2 招定名为 `定岳双推`，消除八卦空手 4 键同前缀撞名） | **VERIFIED** |
| `V111-SPEC-DOMAIN-P2-02` | P2 | `v111-design-spec.md §2 裁决 2`、`§4.6.1`（全端 `T0` 基本功统一经典序 `basic_force -> basic_unarmed -> weapon -> dodge -> parry -> literacy`） | **VERIFIED** |
| `V111-SPEC-DOMAIN-P2-03` | P2 | `v111-design-spec.md §5.4.1-5.4.2`（`mkWallMeta` 三重建点透传、`GameStoreState.newSkills` 响应化、全离页出口收口及底栏无方括号 `<= 52.8px` 护栏） | **VERIFIED** |
| `V111-SPEC-DOMAIN-P2-04` | P2 | `v111-design-spec.md §5.3.1`（冻结单字槽位标表 `剑/刀/棍/鞭/拳/轻/内/架/学` 与 NPC `T1~T3` `学 绝·XX` 去双中点，保 `T0` `学 · 基本剑法` 兼容） | **VERIFIED** |

### 2. Wave 1 / Wave 2 实现护栏提醒（非阻断，供开发与后续 Wave CR 盯防）

- **关于 `Spec v1.1 §2 裁决 3.5`（L97）新增的 `activeStatusLabels` 透出「回稳(1合)」**：
  1. 对照 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L806) 与 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L37-L38)，敌方标签前缀必须使用 `${enemyName}回稳(1合)` 而非字面 `'敌回稳(1合)'`，否则 `splitStatusLabel` 无法剥离敌名；
  2. 对照 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L46-L54) 与 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L172-L185)：Wave 2 需在 `collectCombatStatusItems` 为 `w === '回稳'` 补齐释义 `'暂免定身'`（防「战斗说明」出现空冒号 `自身回稳(1合)：`），并在 `mkPills` 过滤 `'回稳'`（确保按规格 L97 主双卡不增额外胶囊、且不因节拍播放前后 `pf` 切换发生胶囊闪烁）。此项细节将在 Wave 1 / Wave 2 独立 CR 中实测核验。

### 3. Round 2 最终签字

- **`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**
- 同意 `v1.1.1` Spec v1.1 正式冻结并进入 Wave 1 开发。
