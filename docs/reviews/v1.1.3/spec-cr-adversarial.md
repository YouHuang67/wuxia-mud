# `wuxia-mud` `v1.1.3` 设计规格书独立数值反漏洞与对抗边界审查报告（Phase 2 Spec CR）

- **审查对象**：[v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md)（R1 审查 Spec v1.0 `#1066` -> R2 复审 Spec v1.1 `#1079`）
- **审查角色**：`v113-cr-adversarial`（独立数值反漏洞、对抗边界与平衡交叉审查员；严格只读仓库，产品源码与 YAML 零修改）
- **对照基线**：`main @ a0724cd`（`v1.1.2`），对照一手源码 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[state-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts)、[formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts)、[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts)、[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts)、[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts) 及世界数据包 `packages/content-schema/dist/wuxia-world.bundle.json`
- **审查结论**：
  - R1（Spec v1.0）：`SPEC-SIGN-OFF: REQUEST CHANGES (P0=0, P1=4, P2=2)`
  - **R2（Spec v1.1 终签）**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**

---

## 一、审查总评与定量复算摘要

本轮审查基于 `wuxia-world.bundle.json` 全部 `59` 名 NPC、`49` 门武学、全部主动绝招及 `combat.ts` 精确 JS 舍入语义，在独立 scratch 环境中构建闭式结算复算与红队对抗压测脚本，完成以下核验：

1. **轨道 A（累计总伤害与拉扯受击经验/潜能结算）基础盘稳固**：
   - 全矩阵 `12,096` 组 $(P, E, \text{staticExp}, \text{potReward}, \text{bounty}, d, \text{effEx}, \text{mode})$ 组合核验通过：`0 <= effort <= glancing <= penetrated <= penCap < modeWinExp <= effectiveWinExp`、`sparWinExp < duelWinExp`、`sparWinPot < duelWinPot` 与 `penCap(spar) <= penCap(duel)` 均 **`0` 违规**；
   - `N = 6 .. 200` 连续回合压测确认 `EXP/合` 严格递减（`0` 次反涨），`2.0×` 伤害封顶与 `effEx = 30` 拉扯封顶在 `500%` 血量 / `200` 合下严格零增量；
   - 全部除数均受安全下界保护（`fullEnemyHp >= 1`、`playerRating >= 5`、`max(5, oldLevel) >= 5`、`uEnd + 12 >= 12`、`max(400, p.maxfp) >= 400`、`dmgRatio > 1` 才做 `1 / dmgRatio`），全域无 `NaN`、无除零；
   - 真机 `21:02` 凌雪剑殿 `16合` 胜【白沉霜】截图痛点对齐准确，表 3-1（`21/21` 项）、表 3-2（`9/9` 项，仅 `Lv 240` 严紫电因 `E = 211.79` vs `211.8` 差 `1` 点）、表 3-3（`11/11` 项，仅李清漪因 `E = 209.54` vs `209.5` 差 `1~4` 点）数值口径可复现。
2. **轨道 B（§3.3 战斗武功进度公式）检出 `4` 项必须修完再冻结的 P1 缺陷**：
   - **`ADV-SPEC-P1-01`**：全局 `fpUses` 叠加到 `usedSkills` 中每一门 `force` 武功，配合战中免费切换内功（`COMBAT_SWITCH_SKILL`）可实现 **`13.2×` 跨门派内功进度克隆刷分**（单场切磋 9 门内功刷出 `+12,346 ~ +17,588`），同时在低 `maxfp` 下引发 **1 回合 `寒梅点星` 耗内 `收手` `6.6×` 速刷内功漏洞**；
   - **`ADV-SPEC-P1-02`**：`hasCrossSectCatchup (+35%)` 放在 `effort` 封顶之后且仅按 `capNorm` 截断，在 `Lv 1..255` 全域引发 **`5,994` 处 `effort` 上限击穿**（`5` 合未破防跳至 `27 > 20`、`15` 合未破防跳至 `1.08% > 0.80%`、`Lv 1` 零伤送死跳至 `5 > threshold(4)` 直接升级），直接违背 Spec §5.2 第 10 条与 `v112:L527` 契约；
   - **`ADV-SPEC-P1-03`**：`uG` 漏加 `isGmSk` 保护，导致 `Lv 251~254` 满级冲刺阶段在全仓 **`9` 位掌门级强敌中的 `7` 位**（`楚寒江`/`风百炼`/`玄微真人`/`李清漪`/`黑风总舵主`/`白沉霜`/`谢无影`）上出现**高段武功进度倒跌**，在 `isGmSk` 边界 `E = 200` 处倒跌达 **`-18.9%`**；
   - **`ADV-SPEC-P1-04`**：`effortCap` 在 `effEx = 7 -> 8` 与 `rSk = 0.799 -> 0.800` 存在 **`17.5× ~ 18.1×` 断崖跳变**，`mFight` 在 `rSk = 0.749 -> 0.750` 存在 **`+39.5%` 断崖**且漏缺 `ratio >= 0.7` 门控导致满级号（`P = 240`）用低级副功（`Lv 60..120`）养弱回血怪【梅婆婆】（`E = 90, r = 0.375`）仍可吃满 `+38%` `mFight`。
3. **验证完毕的一揽子修复方案**：文末 §2.3 给出的统一闭式补丁已通过 **`393,216` 组边界点零违规复测**，**表 3-1 全部 `21/21` 格数值 100% 比特不变**，且因统一 `cap` 变量合并了重复三元分支，整体 `code_gzip9` 净增极微（合并至既有 `candidates` 循环后约 `+15 ~ +25 B`，稳在 `OPT-113-01..07` 安全余量内）。

---

## 二、分级缺陷清单（P0 = 0, P1 = 4, P2 = 2）与闭式修补建议

### 2.1 P1 阻断项（冻结进入 Wave 1 前必须修订 Spec §3.3）

#### `ADV-SPEC-P1-01`（P1 · 防刷漏洞）：`fpUses` 全局克隆至所有切换内功（`13.2×` 倍增）+ 首合耗内切磋收手速刷（`6.6×`）

- **定位**：[v113-design-spec.md:L271-L272, L294](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L271-L294)；联动源码 [combat.ts:L2329-L2338, L2581-L2599](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2581-L2599)。
- **对抗复现**：
  1. **多门内功克隆漏洞**：`t.fpSpent` 为整场共享标量，而 Spec `L294` 对 `usedSkills` 中**每一门** `slot_category === 'force'` 武功都无条件叠加完整 `fpUses`。在现网 [combat.ts:L2581-L2599](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2581-L2599) 中，战中换招 `COMBAT_SWITCH_SKILL` 免费不耗回合（`balanced` 每合可换 1 槽，`classic_free` 不限次）。拥有 `v1.1.2` 跨派底蕴的玩家（共 `8` 门门派内功 + `1` 门基本内功）在切磋【李清漪】时先用内功 #1 耗 `2,100` 内力把 `fpUses` 顶满 `12`，再每合切换 1 门其余内功、加力 `1` 点普攻（每门仅实际耗 `1` 内力、`uses = 1`）：
     - 结算时这 7 门「1 点内力蹭单」内功全部获得 `uRaw = 1 + 12 = 13`（叠加同系触类旁通 `+35%`）；
     - `Lv 190` 单场每门蹭单内功暴涨 **`+1,343`**（正常 `uses = 1` 仅 `+102`，**放大 `13.2×`**），单场 9 门内功合计 **`+12,346`**；`Lv 245` 每门 **`+1,915`**（正常 `+147`），9 门合计 **`+17,588`**；
     - 若配合 24 合多兵刃/轻功/内功轮切（`int = 24`），单场切磋武功总进度飙至 **`+16,430`**，占同场潜能等效进度的 **`8.93%`**（远超 `RL-113-05` 口径）。
  2. **1 回合 `fpUses` 暴涨收手速刷漏洞**：玩家 `Lv 190`（`maxfp = 1,000` 未打坐拉满，合法状态）对【白沉霜】首合施放免回合内功架势（`42` 内）+ 5 段【寒梅点星】（`70 + 5 × 142 = 780` 内，`runMultiHitLoop` 每段扣 `fpPlus`），总耗 `822` 内力打出破防，次合直接点「收手」结束切磋（`spar` 战后免费回满全部气血与内力）：
     - 因 `fpUses = min(12, floor(822 * 16 / 1000)) = 12` 不受该门武功实际 `uses` 约束，`uses = 2` 直接被拔高 7 倍至 `uRaw = 14`；
     - 仅 **1 回合** 即可刷出【寒玉心经】 **`+584/合`**（`maxfp = 2,800` 时亦达 `+250/合`），是 16 合正常胜【白沉霜】（`+1,324 / 16 = 82.8/合`）单位回合效率的 **`3.0× ~ 6.6×`**。
- **修复建议**：
  - 在既有 `candidates` 收集循环（`combat.ts:L323-L330`）中顺带累加所有**非基本内功**的总使用权重 `nbForceUses`（0 额外循环、0 新增存档字段）；
  - 结算内功加成时严格按占比守恒分配并受自身 `uses` 封顶：
    `const fpShare = def.is_basic ? fpUses : Math.floor((fpUses * uses) / Math.max(1, nbForceUses));`
    `const uRaw = uses + (def.slot_category === 'force' && oldLevel > 30 ? Math.min(uses, fpShare) : 0);`
  - **修复验证**：单内功常规战中 `uses === nbForceUses` 且 `uses >= fpUses`，表 3-1 数值 **100% 不变**；多内功 1 点内力蹭单克隆从 `13.2× (+1,343)` 归零至 `0` 额外加成（`+102`）；首合 `uses = 2` 耗内收手被锁在 `min(2, 12) = 2`，效率崩跌 `-71%` 彻底封死。

#### `ADV-SPEC-P1-02`（P1 · 硬红线违背）：`hasCrossSectCatchup (+35%)` 击穿 `effort` 档 `<= 20` 与 `<= 0.8%` 硬上限

- **定位**：[v113-design-spec.md:L299-L314](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L299-L314)；违背 [v113-design-spec.md:L426](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L426)（§5.2 第 10 条）及 [v112-cross-sect-mastery-and-potential.test.ts:L527](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L527)。
- **对抗复现**：
  - Spec `L300-L306` 先把 `tier === 'effort'` 限制在 `effSkillCap`（短战 `<= 20`，长战 `<= floor(threshold * 0.008)`），但随后 `L312-L314` 对 `baseGain` 乘 `135 / 100` 时**只按 `capNorm`（`45%` 级）钳制**，完全绕过了 `effSkillCap`！
  - 全域遍历 `Lv 1..255` 检出 **`5,994` 处击穿**：
    - 任意跨派副功在 `5` 合未破防（`effEx = 5`）下，`Lv 50 / 150 / 190 / 250` 均由 `20` 涨至 **`27`**（直接违背 Spec §5.2 "`5` 合未破防锁 `<= 20`"，若 `v112:L527` 角色学有更高同系武功即直接挂测）；
    - `Lv 250` `15~30` 合未破防由 `504 (0.800%)` 涨至 **`508 ~ 680`（最高 `1.080%`）**，违背 "`<= 0.8%`" 承诺；
    - `Lv 1` 跨派新武功（`threshold = 4`）在零伤送死 `effort` 档由 `4` 涨至 **`5 > 4`**，导致零伤害战败直接突破升级。
- **修复建议**：
  - 将当前档位生效封顶 `cap` 上提定义（`effort` 档取 `effSkillCap`，其余档取 `capNorm`），统一 `baseGain` 计算并将 `L313` 改为 **`baseGain = Math.min(cap, Math.floor((baseGain * 135) / 100))`**。此修改不仅实现 `Lv 1..255` 全域 **`0` 击穿**，还同步合并了 `L300-L311` 重复的三元分支，**反向节省 `code_gzip9` 字节**。

#### `ADV-SPEC-P1-03`（P1 · 终局倒挂回归）：`uG` 漏缺 `isGmSk` 保护，致 `Lv 251~254` 战 7/9 掌门出现进度倒跌

- **定位**：[v113-design-spec.md:L283-L293](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L283-L293)；违背 Spec §1.1 第 3 条「复用高段掌门防倒挂 `gmFloor`」。
- **对抗复现**：
  - Spec 已对 `mSk`、`mFight`、`effort` 三处加了 `isGmSk = enemyRating >= 200 && oldLevel > enemyRating`，但 `uG = Math.max(0, Math.min(1, (rSk - 0.5) * 3))` 仅在 `rSk >= 0.8333` 时才达 `1.0`。
  - 实查 `wuxia-world.bundle.json` 全部 `9` 位掌门级强敌（`200 <= E < 220`）：当玩家冲击满级 `Lv 250 -> 254` 时，`0.8333 × 254 = 211.67`，导致 **7 位掌门全部跌破 `uG = 1.0`**，出现绝对进度的反向倒跌：
    - 【玄微真人】/【李清漪】/【黑风总舵主】（`E = 209.54`）：`Lv 251: +2,980` -> `Lv 252: +2,964` -> `Lv 253: +2,923` -> `Lv 254: +2,883`（连跌 3 级）；
    - 【白沉霜】（`E = 210.29`）：`Lv 252: +3,003` -> `Lv 253: +2,982` -> `Lv 254: +2,940`；
    - 【楚寒江】/【风百炼】（`E = 208.01`）：`Lv 250` 即跌破 `uG = 1.0`，`Lv 254` `uG^2` 跌至 `0.9154`（`-8.5%`）；
    - `isGmSk` 下界 `E = 200.0`（如未来新增或悬赏 `E = 200` 强敌）：`Lv 240: +2,726` -> `Lv 250: +2,350` -> `Lv 254: +2,211`（**剧烈倒挂 `-18.9%`**）。
- **修复建议**：
  - 将 `L285` 改为 **`const uG = isGmSk ? 1 : Math.max(0, Math.min(1, (rSk - 0.5) * 3));`**（仅增 `~+3~5 B gz9`）。因 `isGmSk` 锁定 `E >= 200` 且 `oldLevel <= 255`（恒有 `rSk >= 0.784`），零虐菜风险，修复后【玄微真人】`Lv 240..254` 单调顺滑爬升 `2,803 -> 2,964 -> 2,996 -> 3,013 -> 3,029`。

#### `ADV-SPEC-P1-04`（P1 · 严重断崖与反虐菜缺口）：`effortCap` `18×` 阶跃断崖、`mFight` `+39.5%` 断崖及 `r < 0.7` 副功养怪漏洞

- **定位**：[v113-design-spec.md:L273, L296, L302-L304](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L273-L304)。
- **对抗复现**：
  1. **`effort` 档 `17.5× ~ 18.1×` 断崖**：`Lv 250` 未破防苦战中，`effEx = 7` 仅给 **`+20`**，多扛 1 招至 `effEx = 8` 骤跳 **`+351`（`17.55×`）**；同理 `rSk = 0.799` 给 `+20`，`rSk = 0.800` 骤跳 **`+363`（`18.15×`）**——例如玩家切磋【霜狼毒手】（`E = 198 < 200`，非 `isGmSk`），武功从 `Lv 247`（`rSk = 0.802`）升到 `Lv 248`（`rSk = 0.798`）时，15 合未破防进度瞬间从 `+360` 暴跌 `18×` 至 `+20`。
  2. **`mFight` `+39.5%` 硬阶跃**：`Lv 190` 满 `fightBonus = 0.38` 时，`rSk = 0.749` 得 `+547`，`rSk = 0.750` 骤跳 **`+763`（`+39.5%`）**；反向升级跨过 `E / 0.75` 时掉阶 `-28.3%`。
  3. **`r < 0.7` 弱敌养回血副功缺口**：`fightBonus = 0.4 * overDmgFrac + 0.18 * sEnd` 未受 `ratio >= 0.7` 门控。满级号（`P = 240`）装备 `Lv 60..120` 跨派副功去养无威胁弱怪【梅婆婆】（`E = 90, r = 0.375 < 0.7`）吸血 `2.0×` 拖 `24` 合，轨道 A 已将经验/潜能拉扯与超伤严格清零，但轨道 B 仍对该副功放行满额 **`mFight = 1.38`**（单场给到 `Lv 60` 的 `13.09%` 级、`Lv 90` 的 `9.55%` 级），与 `RL-113-01/02` 口径不一致。
- **修复建议**：
  - 复用 `uG2 = uG * uG` 与轨道 A 已有 `sEnd`、`ratio`，同时抹平两处硬断崖并闭合 `r < 0.7` 缺口：
    - `mFight`：`oldLevel > 30 && (ratio >= 0.7 || isGmSk) && t.playerActions >= 3 ? 1 + fightBonus * uG2 : 1`
    - `effortCap`：`oldLevel > 30 && sEnd > 0 ? Math.max(20, Math.floor(threshold * 0.008 * sEnd * uG2)) : Math.max(4, Math.min(20, Math.floor(threshold * 0.08)))`
  - **修复验证**：`effEx <= 6`（含 `v112:L527`）因 `sEnd === 0` 严格锁死 `<= 20`；`effEx = 6 -> 7 -> 8 -> 10 -> 15 -> 20 -> 30` 平滑递进 `20 -> 58 -> 108 -> 189 -> 324 -> 407 -> 504`，彻底消除 `18×` 断崖；`rSk = 0.749 -> 0.750` 平滑过渡 `+663 -> +671`；`P = 240` 养【梅婆婆】`mFight` 严格锁定 `1.00`；表 3-1 与表 3-2 常规强敌完全不变。

---

### 2.2 P2 改进建议（非阻断，建议修订 Spec v1.1 时一并精准化）

#### `ADV-SPEC-P2-01`（P2 · 规格口径与数学表述精确化）

1. **`RL-113-05`「全 7 门单场武功进度合计占同场潜能 `<= 4%`」口径需加限定条件**（[v113-design-spec.md:L39](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L39)）：
   - 复算实证：`Lv 190` / `Lv 250` 常规单派新鲜/连磋切磋稳落 **`3.28% ~ 3.59%`**（符合 `<= 4%`）；但在跨派追赶 `+35%` + 低悟性连磋（`exp 0.70×` vs `skill 0.75×`）或悬赏（`0.4×` 经验）场景下，实测为：`Lv 190` 悬赏 `4.18%`、`Lv 190` 追赶连磋 `4.71%`、`Lv 250` 追赶连磋 2x 血 `5.73%`、`Lv 60` 追赶连磋 2x 血 `9.06%`、`Lv 20` 前期固有 `15% ~ 26.8%`。仍远不架空潜能体系（`Lv 60..250` 潜能占 `91% ~ 97%` 主导），建议将 `RL-113-05` 措辞精准化为「`Lv 60..250` 常规单派全 7 门占比 `<= 4%`，含跨派追赶/悬赏/长战极限不超 `10%`」。
2. **「$C^1$ 平滑凹递减」术语修正**（[v113-design-spec.md:L22, L53](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L22)）：
   - `overDmgFrac(d) = d > 1 ? min(0.5, 1 - 1 / d) : 0` 在 $d = 1$ 处左导数 `0`、右导数 `1`（在 $d = 2$ 处左导数 `0.25`、右导数 `0`），数学上为 **$C^0$ 连续、有界斜率（消除 $\sqrt{d-1}$ 无穷斜率）、分段 $C^\infty$ 凹递减**，并非全局 $C^1$。建议同步更正表述以保持数学严谨。
3. **免回合毒招【迷烟障目】边界注记**（[v113-design-spec.md:L148](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md#L148)）：
   - 经全量扫描 `wuxia-world.bundle.json`，【沧溟潜息功·迷烟障目】（`act_xuanying_miyan`）是全仓唯一 `hits: 0, consumes_turn: false` 且施加敌方中毒（`24/合 × 3`）的招式。保持 `countsAction = move.consumes_turn` 不给免回合招加 `playerActions` 是**正确且必须的防刷裁决**（否则开免回合招后首合点「收手」将绕过 `playerActions === 0` 守卫）；唯一边际取舍是若玩家只放【迷烟障目】+ 吸气且整场零普攻（`pa = 0`）后战败，毒伤虽记入 `totalDamageDealt` 但因 `glanced` 需 `pa >= 1` 会落入 `effort`（毒杀获胜仍正常按 `win` 结算）。正常出招即 `pa >= 1` 无影响，建议在 Spec 中简注此有意取舍。

#### `ADV-SPEC-P2-02`（P2 · 既有首合破防收手与短战 `SkillGain/合` 峰值留痕）

- `EXP/合` 在 `N = 6..200` 经独立复算严格递减（`0` 次反涨）；对 `SkillGain/合`，因 `uses <= 16` 线性、`> 16` 凹展至 `28`，单位回合武功进度在 `N ≈ 6` 处达自然峰值（`169.8/合`），随后 `N = 10 -> 16 -> 30 -> 60` 严格下降（`148.1 -> 131.5 -> 83.4 -> 41.7/合`），**长战拖延对武功进度同样绝无效率套利**。
- 现网 `v1.0.5` 既有逻辑中 `penetrated` 判别先于 `outcome === 'fled' && (rounds < 2 || pa < 2)`（[combat.ts:L288-L294](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L288-L294)），首合 5 段【寒梅点星】破防后次合「收手」会进 `penetrated`。修完 `ADV-SPEC-P1-01` 后该路径不再出现 `fpUses` 暴涨（主剑 `+145/合`、内功 `+167/合`，连磋受 `0.70×/0.75×` 熟招约束），属于既有意图的战术撤退容错，保留现状即可。

---

### 2.3 一揽子闭式修补对照块（供 Spec v1.1 直接采纳，经 `393,216` 点复测 `0` 违规）

在既有 `candidates` 收集循环（`combat.ts:L322-L330`）中增加 `let nbForceUses = 0;` 并在入队时累加 `if (!def.is_basic && def.slot_category === 'force') nbForceUses += uses;`，将 Spec §3.3 `L285-L315` 收敛为：

```ts
const uG = isGmSk ? 1 : Math.max(0, Math.min(1, (rSk - 0.5) * 3));
const uG2 = uG * uG;
const roleW = def.is_basic
  ? 0.65
  : def.slot_category === 'force'
    ? 0.85
    : def.slot_category === 'dodge' || def.slot_category === 'parry'
      ? 0.75
      : 1;
const lScale = 1 + Math.max(0, threshold / 961 - 1) * 0.52 * roleW * uG2;
const fpShare = def.is_basic ? fpUses : Math.floor((fpUses * uses) / Math.max(1, nbForceUses));
const uRaw = uses + (def.slot_category === 'force' && oldLevel > 30 ? Math.min(uses, fpShare) : 0);
const uEff = uRaw <= 16 ? uRaw : 16 + Math.min(12, (uRaw - 16) * 0.4);
const mFight = oldLevel > 30 && (ratio >= 0.7 || isGmSk) && t.playerActions >= 3 ? 1 + fightBonus * uG2 : 1;
const rawG = Math.floor(uEff * 2.4 * intFactor * quality * mSk * lScale * mFight);
const capNorm = Math.floor(threshold * 0.45) + 4;
const cap =
  tier === 'effort'
    ? oldLevel > 30 && sEnd > 0
      ? Math.max(20, Math.floor(threshold * 0.008 * sEnd * uG2))
      : Math.max(4, Math.min(20, Math.floor(threshold * 0.08)))
    : capNorm;
let baseGain = rawG < 1 ? (rSk >= 0.5 ? 1 : 0) : Math.min(cap, rawG);
if (baseGain > 0 && hasCrossSectCatchup(p, def, oldLevel, reg)) {
  baseGain = Math.min(cap, Math.floor((baseGain * 135) / 100));
}
const gain = mode === 'spar' && sparFamiliar ? Math.floor(baseGain * SPAR_FAMILIARITY_SKILL_MULT) : baseGain;
```

---

## 三、八大防刷漏洞红队压测闭环表

| 压测维度 | 刁钻对抗样本 | Spec v1.0 实测结果 | 判定 | 修复后状态 |
| :--- | :--- | :--- | :---: | :--- |
| 1. 养回血/吸血怪（李清漪/梅婆婆/霜狼毒手） | 李清漪 `500%` 血 80 合胜 / 200 合平；霜狼毒手自损 `8%`；`P=240` 养梅婆婆（`E=90`）主功与 `Lv 60..120` 副功 | 经验/潜能与主功在 `2.0×` 严格封顶（`500% === 200%`），自损 `0` 计入；**但** `P=240` 用 `Lv 60..120` 副功养梅婆婆仍获 `mFight=1.38`（`ADV-SPEC-P1-04`） | **PARTIAL (P1)** | `ratio >= 0.7 \|\| isGmSk` 封死后全项 `0` 漏洞 |
| 2. 原地吸气/防御/换招拖 200 合 | 1 拳 + 199 合吸气；`N = 6..200` 全程拉扯；多门内功 1 点内力轮切克隆 `fpUses` | 经验 `effEx <= 1`、`EXP/合` `0` 次反涨；**但**战中切换 8 门内功各耗 `1` 内力触发 `13.2×` 克隆（`+12,346 ~ +17,588`），低 `maxfp` 首合耗内收手达 `6.6×` 效率（`ADV-SPEC-P1-01`） | **FAIL (P1)** | 占比守恒 + `min(uses, fpShare)` 彻底封死 |
| 3. 连续定身白打 | 敌方 15 合全定身（`enemyAttacksEndured = 0`）+ `WXM1` 导出再回导 | `effEx = 0`，`enduranceFactor = 0`，`sEnd = 0`，`WXM1` 省略 `0` 后读档严格按 `0` 处理（`SEAM-01`） | **PASS** | 保持 |
| 4. 低级弱敌虐菜（`r < 0.7` / `rSk < 0.5`） | `P=250` 虐强盗（`r=0.16`）拖 30 合；`Lv 190` 虐 `rSk=0.49/0.50/0.51`；`Lv 250` 虐恶徒 `bully250` | 经验/潜能 `+0.0%`；`rSk=0.50` 进 `+20`、`rSk=0.51` 仅 `+22`（彻底消除 `0.5` 断崖）；`bully250 === 0` | **PASS** | 保持 |
| 5. 主动撤退/逃跑（`收手` / 逃跑） | 0 行动收手；免回合 0 段架势后首合收手；1 合未破防逃跑；首合破防收手 | 前三项全部严格 `tier = 'none'`（`0` 经 `0` 潜 `0` 技）；首合破防收手需 `ADV-SPEC-P1-01` 锁死 `fpUses` 防内功速刷 | **PARTIAL (P1)** | 随 `P1-01` 闭合 |
| 6. 切磋败局反超胜局 / 切磋反超决斗 | `12,096` 组 $(P, E, d, \text{effEx}, \text{mode})$ 全矩阵（含静奖/悬赏/高段掌门/500%血/200合） | `0 <= effort <= glancing <= penetrated <= penCap < modeWinExp <= effectiveWinExp`、`sparWin < duelWin`（经/潜双项） **`0` 违规** | **PASS** | 保持 |
| 7. `effSkillCap <= capNorm` 与 `effort` 封顶 | `Lv 0..255` 全域遍历（含 `hasCrossSectCatchup = false / true`） | 无追赶时 `0` 违规；**开启 `hasCrossSectCatchup` 时出现 `5,994` 处击穿 `effort` 上限**（`20 -> 27`、`0.80% -> 1.08%`、`Lv 1` `4 -> 5` 直接升级，`ADV-SPEC-P1-02`） | **FAIL (P1)** | 统一 `cap` 后 `393,216` 点 `0` 违规 |
| 8. 单战多门武功总进度挤压潜能经济 | `Lv 20 / 60 / 190 / 250` 常规 7 门、连磋追赶、悬赏 `0.4×`、多内功轮切 | 常规单派 `Lv 190/250` 为 **`3.28%~3.59%`**（健康）；多内功轮切因 `P1-01` 飙至 `8.93%`；`RL-113-05` `<= 4%` 表述未涵盖 `Lv 20/60` 与追赶连磋（`P2-01`） | **PARTIAL (P1/P2)** | `P1-01` 压回合理区间 + `P2-01` 精准口径 |

---

## 四、公式连续性与极端边界核查表

| 边界变量 | 探测采样点 | 独立复算实证 | 连续性 / 安全结论 |
| :--- | :--- | :--- | :--- |
| 伤害倍率 `d` | `0 / 0.01 / 1.0 / 1.01 / 2.0 / 5.0` | `overDmgFrac = 0 / 0 / 0 / 0.00990 / 0.5 / 0.5`；`P=E=210` 胜局 `21,003 -> 21,003 -> 21,003 -> 21,107 -> 26,254 === 26,254`；败局 `5,346 (effort) -> 7,771 (glancing) -> 17,852 -> 17,940 -> 19,322 === 19,322` | **PASS**（$C^0$ 连续有界斜率，无除零，`2.0×` 硬顶严密；注 `P2-01` 术语） |
| 有效拉扯 `effEx` | `0 / 6 / 7 / 30 / 200` | `sEnd = 0 / 0 / 0.1154 / 1.0 / 1.0`；经验胜局 `21,003 === 21,003 -> 21,488 -> 25,204 === 25,204`；**但 `effort` 武功封顶在 `effEx = 7 -> 8` 骤跳 `17.55×`（`+20 -> +351`）** | **FAIL (P1-04)**（改 `0.008 * sEnd * uG2` 后平滑递进 `20 -> 58 -> 108 -> 504`） |
| 武功等级 `Lv` | `0 / 29 / 30 / 31 / 190 / 245 / 254 / 255` | `Lv 0` 被前置守卫 `level >= 1` 过滤且本身无 `NaN`；`Lv 30 -> 31` 四类角色均向上平滑/正跃升无掉阶；**但 `Lv 251..254` 对 7 位掌门因 `uG < 1` 出现倒跌**（`ADV-SPEC-P1-03`）；`Lv 255` 严锁 `已满级` | **FAIL (P1-03)**（`uG` 补 `isGmSk ? 1` 后全程单调无倒跌） |
| 技能实力比 `rSk` | `0.49 / 0.50 / 0.83 / 1.0 / 2.0`（及 `0.749 / 0.750 / 0.799 / 0.800`） | `0.49 -> 0.50 -> 0.51` 为 `+19 -> +20 -> +22`（极平滑）；**但 `0.749 -> 0.750` `mFight` 断崖 `+39.5%`，`0.799 -> 0.800` `effort` 断崖 `18.15×`** | **FAIL (P1-04)**（改用 `uG2` 平滑后全程连续） |
| 除零与零值保护 | `enemyFullHp = 0 / -1 / 0.5`、`fpSpent = 0`、`maxfp = 0` | `fullEnemyHp` 经 `Math.max(1, Math.floor(enemyFullHp \|\| npc.combat_stats.full_hp \|\| 1))` 恒 `>= 1`；`fpSpent = 0` 或 `maxfp = 0` 时 `fpUses = 0` 且分母 `Math.max(400, p.maxfp) >= 400`；全域 `0` `NaN`/`Infinity` | **PASS** |
| 中毒独杀 | `directDamageDealt = 0, totalDamageDealt = fullEnemyHp, piercedHits = 0` | 毒杀获胜正常进 `duel_win`/`spar_win` 得完整胜局经验/潜能/武功进度；毒伤 `400` 未破防有出招（`pa >= 1`）进 `glancing`；零出招（仅免回合【迷烟障目】+ 吸气）战败落 `effort`（有意防刷取舍，见 `P2-01`） | **PASS**（附 `P2-01` 注记） |
| 招架余震 `1` 点擦伤 | `chipDamage = 1 / 2 / 5`（含残血 `preHp = 1` 致命余震） | `chipDamage = 1` 计 `0`（守住 `v105:L547`）；`chipDamage = 2` 计 `1`；`preHp = 1, chipDamage = 5` 经 `Math.min(preHp - c.enemyHp, chipDamage - 1)` 精确截齐为 `1`（无溢出），函数 `max(0, chip - 1)` 连续无跳变 | **PASS** |

---

## 五、用户体验与 `21:02` 凌雪剑殿截图复盘核验

对照用户真机 `21:02` 截图（凌雪剑殿 `16合` 切磋胜掌门【白沉霜】`E = 210.294, full_hp = 2,200`，战后经验 `96万`，`v1.1.1` 显示 `实战经验 +20376 · 潜能 +9169 · 武功进度：惊鸿掠雪步 +42、寒梅剑法 +39、基本内功 +35等6门`），独立复算 `v1.1.3`（含 §2.3 补丁）结果如下：

1. **经验与潜能拉扯反馈自然**：16 合高强度承招（`effEx = 20`）由 `v1.1.2` `+21,506 / +9,678` 升至 **`+24,854 / +11,184`（`+15.6%`）**，既明显高于 4~6 合快胜，又严格保持 `EXP/合` 递减；
2. **武功进度量级彻底对齐直觉**：`Lv 190` 单级阈值 `36,481` 下，主力【寒梅剑法】从 `v1.1.1` `+39`（`0.11%`，约 `912` 场/级）与 `v1.1.2` `+334~+420`（`< 1.15%`，连磋 `116~146` 场/级）升至 **`+1,651 / +1,773 / +2,079`（`4.53% ~ 5.70%`，新鲜 `18~22` 场、连磋 `24~29` 场突破 1 级）**，兼顾以战养武爽感与《英雄坛说》请教/潜能核心主导权（7 门合计仅占同场潜能 `3.28% ~ 3.59%`）；
3. **攻/内/轻/架/基本功顺位彻底纠偏**：
   - 同级 `Lv 190`（`int = 24 / 28 / 38`）：`寒梅剑法 (+1,651~+2,079) > 寒玉心经 (+1,051~+1,324) > 惊鸿掠雪步 (+791~+996) > 基本内功 (+787~+991) > 基本剑法 (+551~+693) > 基本轻功 (+236~+297) > 基本招架 (+157~+198)`；
   - 不等级压测（`惊鸿 175 / 寒梅 195 / 寒玉 190 / 基内 200`, `int = 24`）：`寒梅剑法 +1,715 > 寒玉心经 +1,051 > 基本内功 +847 > 惊鸿掠雪步 +704 > 基本剑法 +571`，彻底终结「轻功反超主剑法」倒挂，且战报 Top-3 直观呈现主攻 + 内功 + 轻功/根基梯度；
4. **7 档全周期衔接稳健**：`Lv 60 / 100 / 150 / 190 / 240 / 250` 主力单场占比恒稳在 **`4.71% ~ 5.54%`**，修补 `ADV-SPEC-P1-03` 后 `Lv 250 -> 254` 满级冲刺对全部六派掌门亦无倒跌。

---

## 六、Spec v1.1 复签准入清单

请 `@v113-pm-controller` 在 `v113-design-spec.md` 中合入以下 4 项 P1 修订（建议同时采纳 2 项 P2 表述校准），并同步在 §5.2 新增单测清单中补齐对应回归断言（多内功切换 `fpUses` 守恒、跨派追赶 `effort` 封顶不越界、`Lv 254` 战【玄微真人】/【白沉霜】无倒跌、`r < 0.7` 副功养【梅婆婆】`mFight === 1`、`effEx = 6..15` 平滑爬坡）：

- [x] **修复 `ADV-SPEC-P1-01`**：`nbForceUses` 占比守恒分配 + `Math.min(uses, fpShare)` 封死多内功克隆与首合耗内收手速刷；
- [x] **修复 `ADV-SPEC-P1-02`**：统一 `cap` 封顶并在 `hasCrossSectCatchup` 后按 `Math.min(cap, ...)` 截断，确保 `Lv 1..255` 全域 `effort` 零击穿；
- [x] **修复 `ADV-SPEC-P1-03`**：`uG` 补齐 `isGmSk ? 1 : ...`，消除 `Lv 251~254` 战 7/9 掌门倒跌；
- [x] **修复 `ADV-SPEC-P1-04`**：`mFight` 与 `effortCap` 引入共享 `fightGate`（含 `ratio >= 0.7 || isGmSk`）与 `uG2`、`sEnd * uG2`，同步抹平 `18×` / `+39.5%` 断崖并闭合 `r < 0.7` 副功养怪缺口。

---

## 七、Round 2 独立复审结论与终签（Spec v1.1，`#1079`）

已逐行精读修订后的 [v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md)（Spec v1.1，`50,478 B`，UTF-8 无 BOM / LF / `0` Emoji）与 [v113-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-control-ledger.md)，并对 Spec v1.1 §3.1~§3.3 精确闭式代码执行独立 Python 全矩阵回归复算，结果全部通过：

| 复核项 | Spec v1.1 精确落点 | R2 独立复算实证 | 判定 |
| :--- | :--- | :--- | :---: |
| **`ADV-SPEC-P1-01`** | `§3.3 L283-L292, L324-L325` & `§5.2 #9` | `nbForceUses` 在既有 `candidates` 循环累加；8 门内功轮切 `1` 点内力蹭单由 `+1,343` 降至 **`+102`（`0` 额外克隆）**；`maxfp=1,000` 首合耗内破防收手由 `+584` 降至 **`+166`（`-71.6%`）**；表 3-1 全部 `21/21` 格 `100%` 比特一致。 | **CLOSED** |
| **`ADV-SPEC-P1-02` / `V113-SPEC-ENG-P1-01`** | `§3.3 L330-L339` & `§5.2 #10` | 统一当档 `cap` 封顶 + 简写 `Math.min(cap, Math.max(rSk >= 0.5 ? 1 : 0, rawG))`（因全域 `cap >= 4 >= 1` 与分段三元严格等价）+ 追赶后 `Math.min(cap, ...)` 二次截断；`393,216` 组边界点（`Lv 0..255`、含追赶）**`0` 违规**。 | **CLOSED** |
| **`ADV-SPEC-P1-03`** | `§3.3 L314` & `§5.2 #7` | `const uG = isGmSk ? 1 : Math.max(0, Math.min(1, (rSk - 0.5) * 3));`；`Lv 240..254` 对全仓全部 `9` 位掌门级强敌及 `E = 200.0` 下界全程严格单调递增、**`0` 倒跌**。 | **CLOSED** |
| **`ADV-SPEC-P1-04`** | `§3.3 L327-L335` & `§5.2 #5/#10` | 共享 `fightGate = oldLevel > 30 && (ratio >= 0.7 || isGmSk)` 同步护卫 `mFight` 与 `effortCap`（`P=240` 带低级副功养【梅婆婆】严格 `mFight === 1.0` 且 `effort <= 20`）；`effEx = 5..30` 与 `rSk` 全段平滑连续无断崖。 | **CLOSED** |
| **`ADV-SPEC-P2-01/02` & 附加核查** | `§1.1-1.2, §3.1 L107, L162, §3.3 L266, L344` | `RL-113-05` 措辞精准化、`$C^0$` 有界斜率更正、【迷烟障目】免回合施毒注记、`SkillGain/合` 峰值留痕全部到位；`addTrackedDamage` `Math.max(t.totalDamageDealt ?? 0, t.directDamageDealt)` 防御与 `hasCrossSectCatchup` 复用 `MASTERY_CATS.includes(cat)` 均逻辑等价无副作用。 | **CLOSED** |

**R2 最终签字**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**。同意冻结 `v1.1.3` Spec v1.1 进入 Wave 1 引擎开发，继续静默待命承担 Wave 1 与 Wave 3 独立交叉 CR。
