# `wuxia-mud` `v1.1.4` 候选规范独立审美、爽感反馈与交互清晰度交叉审查报告（Phase 2 · R1）

- **审查对象**：
  - 候选设计规格书：[v114-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md)（Spec v1.0，`#1078`）
  - 总控台账：[v114-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md)
  - 关联词表与三轨上游：[research-wuxia-feedback-craft.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-wuxia-feedback-craft.md)、[research-combat-immersive-prose.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-combat-immersive-prose.md)、[research-outcombat-aesthetic-harmony.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-outcombat-aesthetic-harmony.md)
- **审查员**：`v114-cr-aesthetic`（独立审美、打击爽感、防堆砌与交互清晰度交叉审查员；严格只读仓库源码/YAML/`workspace/`）
- **核验基线**：`main @ a0724cd` 实仓源码（[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css)、[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)、[TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts)、[realms.yaml](file:///D:/projects/wuxia-mud/content/core/realms.yaml) 与 `wuxia-world` 全量 49 门武学 / 52 招绝招 / 14 种消耗品编译数据）
- **签字结论**：
  - **R1（Spec v1.0）**：`SPEC-SIGN-OFF: REQUEST CHANGES (P0=0, P1=4, P2=4)`
  - **R2（Spec v1.1，终签）**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 一、总评与用户核心原话反证对照

### 1.1 肯定项（大方向与审美骨架扎实）

对照用户三段核心诉求，Spec v1.0 的整体设计方向正确、克制且具备很强的落地可行性：

1. **去数值单路径（`LAW-114-01`）**：彻底清除战报内逐击扣血串、剩余分数、耗内点数与 `自动加力 +1`，坚决否决双轨战报切换，并保留 `anping-demo` 0 diff 与 `Xoshiro128**` 0 PRNG 漂移。
2. **爽感架构骨架（`LAW-114-06`）**：以相对满血比 5 档体感重映射既有 `damage_words`、以单回合 `prevTier` vs `nextTier` 区分跨档跃迁与同档微动防复读、以 Beat 3 三槽互斥和 6 大无状态拐点控度，思路切中“去数不打棉花”的本质。
3. **三主题零新增色值与 WCAG AA 底线**：独立复算三主题全部语义前景色在 `--bg` 与 `--bg2` 上的相对亮度对比度，最低确为 **`5.38:1 >= 4.50:1`**（宣纸 `--rt3` on `--bg2`），全员超额通过 WCAG AA。
4. **战外保留决策基准 + 消灭五维缩写**：保留银两、潜能、经验、武功等级/装后差值、内限/血限与挂机效率，用槽位流派特长词 + 单一综合招势轻刻度取代 `伤+32 命+20...`，并用四档加力词贯通战内外，方向清晰。
5. **零 Emoji / 零禁词 / 原创版权洁净**：全量机检 Spec v1.0、台账与 82 条 `combat_prose` 词表：**`0` Emoji、`0` Cleanroom 黑名单命中、`0` 照抄版权原句**。

### 1.2 为何本次不能直签 PASS（4 项 P1 硬问题概览）

经结合实仓源码与全量武学/道具/样式逐项反证推演，发现 **4 项会直接伤害真机观感、造成文图穿帮或制造战术盲区的 P1 规格缺陷**，必须在冻结 Spec 并进入 Wave 1/2 之前修订收口：

| 编号 | 级别 | 所属维度 | 一句话症结 |
| :--- | :---: | :--- | :--- |
| **`CR-AES-P1-01`** | **P1** | 爽感闭环 / 持械徒手语义 | 招架 `_armed` 按「攻防任一方持械」合并导致空手打拳也出「金铁微鸣」「兵刃轻磕」，且通用池混入持械专属「虎口发麻」；多段 `{unit}` 按 `damage_category` 映射使 `无定奇拳`/`折梅纤手` 拳掌绝招输出「二爪」，且中文数词漏 `1→一`、量词前误用 `二` 非 `两`。 |
| **`CR-AES-P1-02`** | **P1** | `360×780` 排版控密 | Spec 仅把 `.sst.is-combat` 改为 `15px`，漏了用户实拍所在的**战报回放页（`.osh .soft-card .tbk.i-ct`）**——回放页仍为 `17px` 且有效宽仅 `294px`（`17.3` 字/行），白沉霜 5 段寒梅点星在回放页直接飙升至 **6 行正文（含眉标 7 行）** 击穿 `<= 4` 行红线；最长 41 字 `cast_prose` 在实时舞台亦破 4 行。 |
| **`CR-AES-P1-03`** | **P1** | 顶栏去数决策盲区 (`DEC-114-04/05`) | Spec §1.2.2 承诺「点『说明』可查精确血内」以支撑零开关方案 A，但实仓 `combat_help` 抽屉无精确血内展示且 Spec §5.4 漏补；去 `(满X)` 后血条缺少内伤封顶视觉区分导致玩家看不懂为何无法吸气；探索顶栏 `98%` 轻擦直跳朱砂色阶断层且 `<100%` vs `<80%` 口径矛盾。 |
| **`CR-AES-P1-04`** | **P1** | 爽感闭环 / 场景遗漏与同拍复读 | Spec §4.2 漏写 15 招 0 段架势/减益与定身跳过规范；战中 `凝气散`/`清心解毒丹` 缺纯回内与解毒文案；击倒归零（`hpAfter<=0`）未短路仍报「生机一线」；`fx_prose` 词尾落位未定义；词表存在 `poison_tick` 写死「寒毒」撞赤煞烈毒、`self_critical[0]` 与 `[命悬一线]` 贴脸复读、`same_tier_hit.mid[1]` 与 `generic[3]` 同拍复读「闷哼退步」及吸气 `已转步履踉跄` 错位等 4 处碰撞。 |

---

## 二、六大维度深度审查明细（分级 P0 / P1 / P2 清单与精确修订建议）

### 维度 1：爽感反馈闭环、持械/徒手语义与 82 条词表质检

#### [`CR-AES-P1-01`] P1 · 持械/徒手招架与多段量词/数词双穿帮

- **一手证据**：
  1. **招架持械条件过宽**：Spec v1.0 §4.2.4 写明「招架按 `chip / fullHp <= 0.015` 切 `parry_light` vs `parry_heavy`（**攻防任一方持械**则合并 `_armed` 池）」。对照 [research-wuxia-feedback-craft.md#L222-L233](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-wuxia-feedback-craft.md#L222-L233)，`_armed` 4 条分别为 `金铁微鸣，兵锋顺势荡偏`、`兵刃轻磕，余劲悄然卸去`、`兵锋巨震，虎口发麻震退半步`、`金铁闷响，双臂酸麻连退两步`，全部描写**双兵刃硬碰硬**。一旦玩家空手（如 `两仪柔拳` / `定岳八方掌`）迎战持剑的白沉霜，或持剑攻击空手恶徒，出现「金铁微鸣」「兵刃轻磕」「兵锋荡偏」会立刻穿帮。
  2. **通用池混入持械体感**：`parry_heavy[0]` 位于空手/持械通用池，却写了 `硬架吃力，虎口发麻震退半步`——「虎口发麻」是持握刀剑枪杖柄部震颤的专属触感，空手以腕臂格挡不合生理常理，且与 `parry_heavy_armed[0]` 重复了 7 字尾句 `虎口发麻震退半步`。
  3. **多段 `{unit}` 量词与武学实质错配**：Spec v1.0 §4.2.5 按 `damage_category` 映射 `{unit}`（`pierce→剑 / slash→刀 / internal→掌 / claw→爪 / blunt|generic→招`）。全量核查 `wuxia-world` 15 门多段绝招实据：
     - `无定奇拳 · 无定乱影`（2 段，`cast_prose` 写明「拳影虚实莫测……双拳交错疾击」）的 `damage_category` 为 **`claw`**——按 Spec 会吐出「二爪如星雨倾泻」「连中二爪」；
     - `折梅纤手 · 花影连拂`（2 段，`cast_prose` 写明「双袖翩飞，指掌连环」）的 `damage_category` 也为 **`claw`**，输出「爪」亦违和；
     - `流霞长鞭 · 落霞连鞭`（`weapon_type=whip`, `dcat=generic`）与 `疾风铁杖法 · 疾风二连杖`（`weapon_type=staff`, `dcat=blunt`）明明有精确 `weapon_type`，却被压平为 `招`。
  4. **中文数词漏 `1→一` 且量词前误用 `二` 非 `两`**：Spec §4.2.5 仅列 `二/三/四/五/六`。全仓 15 门多段绝招中有 **9 门（60%）为 2 段绝招**，代入模板会产出 `二剑如星雨倾泻`、`仅右腿挨了二剑`、`将二招锋芒尽数架住` 等明显生硬的机翻腔（Spec §4.2.4 自己写 `连中两剑` 反而证明 `两` 才是自然汉语）；且当 2~3 段绝招仅命中 1 击（`landed === 1` 走 `multi_mixed`）时，漏掉 `1→一` 会回退为阿拉伯数字 `1` 或空值。
- **精确修订建议**：
  1. `_armed` 招架池改为**仅当攻防双方均持硬兵刃**（`a.hasWeapon && t.hasWeapon && aWeaponType !== 'whip' && tWeaponType !== 'whip'`，或至少 `a.hasWeapon && t.hasWeapon`）时合并；任一方空手一律只走通用池。
  2. `parry_heavy[0]` 改为 `硬架吃力，腕臂发麻震退半步`（空手/持械通适，且消除与 `parry_heavy_armed[0]` 的 7 字重尾）。
  3. 多段 `{unit}` 改为优先按进攻方持械 `weapon_type` 映射（`sword→剑 / blade→刀 / staff→杖 / whip→鞭`），空手时 `internal→掌`，其余空手拳/指/爪多段统一映射为 `招`（经全仓 15 门多段绝招实测：`剑/刀/杖/鞭/掌/招` 15/15 零违和，彻底消灭 `无定奇拳` 变「爪」）。
  4. 中文量词数词表锁定为 `['', '一', '两', '三', '四', '五', '六']`（`1→一`、`2→两`，彻底覆盖 `landed=1` 与 9 门 2 段绝招）。

#### [`CR-AES-P1-04`] P1 · 战斗叙事闭环遗漏（0 段架势/定身/回内解毒丹/击倒短路）与 4 处同拍碰撞

- **一手证据**：
  1. **规格章节遗漏两类高频回合**：全仓 `52` 招绝招中有 **`15` 招为 0 段架势/增益/减益**（[combat.ts#L1686-L1701, L1841-L1867](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1686-L1701)，包含纯增益如 `玉霜护体`、`踏影留痕`、`凝掌成锋` 与攻击型 0 段减益 `沧溟潜息功·迷烟障目`），另有定身跳过回合（`emitStunTurn`，[combat.ts#L1130-L1146](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1130-L1146)）。Orbit A §4.3 曾给过样例，但 Spec v1.0 §4.2 冻结规格中完全漏写，Wave 1 实施缺乏明确定义。
  2. **战中回内丹与解毒丹缺词条**：核查 `wuxia-world` 全部 7 种战中可用丹药，除疗伤药外，还有纯回内的 **`凝气散` / `回元凝露散`** 与解毒的 **`清心解毒丹`**；但 `combat_prose.fx_prose` 仅有 `medicine_outer` 与 `medicine_both`，若战中服 `凝气散` 回退到「外创顿缓」将直接文不对题。
  3. **终结一击（`hpAfter <= 0`）槽 C 未短路**：当本击已将目标血量打至 `0` 时，`nextTier = 10` 若仍走 `injury_levels[10]` 会输出 `生机一线，随时倾颓`（已落败却仍说“生机一线”）。
  4. **`fx_prose` 五项附加词尾（`借势回气 / 归元滋息 / 寒毒入脉 / 震散敌息 / 燃脉自损`）在 Beat 3 中的装配落位未声明**：若追加进槽 C 会突破单行宽，若放进印章需明确其优先级。
  5. **四处实测同拍语义碰撞与阈值错位**：
     - **毒发写死「寒毒」**：全仓 4 个致毒源包含 `赤煞血爪·赤煞蚀脉`（「烈毒」）与 `无定奇拳·海雾刺脉`（「海雾阴毒」），但 `fx_prose.poison_tick` 两条分别写死 `经脉阴寒刺痛` 与 `寒毒发作`，中赤煞烈毒却报「寒毒发作」明显穿帮；
     - **`self_critical[0]` 与 `[命悬一线]` 印章贴脸复读 + 1% 阈值错位**：`self_critical[0]` 为 `气血大损，已是命悬一线`（双印章截断后为 `已是命悬一线`），与同拍必挂的 `[命悬一线]` 印章直接拼出 `重创难支——已是命悬一线 [命悬一线]`；同时 [formulas.ts#L238-L242](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L238-L242) 中 `computeInjuryTierIndex` 判定 `tier 8` 为 `pct < 20`（`pct === 20` 仍为 `tier 7`），与拐点条件 `<= 20%` 错位 1 个百分点；
     - **`same_tier_hit.mid[1]` 与 `realms.yaml` 同拍复读**：[realms.yaml#L114](file:///D:/projects/wuxia-mud/content/core/realms.yaml#L114) `damage_words.generic[3]` 原文含 `闷哼退步`，而 `same_tier_hit.mid[1]` 也是 `闷哼退步，重整门户`，`流霞长鞭` 等 `generic` 伤类同拍会连出两次 `闷哼退步`；
     - **吸气示范句与 `injury_levels[7]` 错位**：Spec §2.1 对照 3 写 `{松青加粗:吸气平复}——真气回流，绝境重稳阵脚，已转步履踉跄。`，但 `injury_levels[7]` 原文为 `重创深可见骨，步履踉跄`，按 `getExternalInjuryShort` 取前半段会得到 `已转重创深可见骨`（语病明显），且全句 25 字在 `360px` 屏留 3~4 字孤立尾行。
- **精确修订建议**：
  1. 在 Spec §4.2 正式补齐 `emitPostureTurn`（0 段架势/减益：眉标 `aName · skillName` + 缺括号时附 `accent` 招名，Beat 2 为 `cast_prose` 原位古金高光招名，Beat 3 为 4~6 字态势词 + `<= 2` 枚印章如 `[护体·三合]` / `[残影·三合]` / `[气势大盛]` / `[中毒·三合]`，清零 `└ 效果：` / `+N` / `耗内`）与 `emitStunTurn`（`aName · 身形受制 [定身·余一合]` / `经脉犹滞，本合无暇还手。`）。
  2. `fx_prose` 增补 `medicine_fp: [药力化入丹田，内息顿复几分]`、`medicine_detox: [清凉药力流遍经脉，余毒顿消]`；`poison_tick` 去寒毒特化，改为 `[余毒攻心，经脉一阵刺痛, 毒气发作，气血再损一分]`。
  3. `hpAfter <= 0` 时槽 C 直接短路输出终结句（敌方：`颓然委地，再无还手之力`；我方：`眼前一黑，踉跄倒地`），不走 `injury_levels[10]`；`fx_prose` 5 项附加词尾明确作为 Priority 3/4 印章进入同一 `stamps` 队列（严格服从单拍 `<= 2` 枚硬顶）。
  4. 危急拐点统一改为严格对齐 `computeInjuryTierIndex` 的 **`prevTier < 8 && nextTier >= 8`**（`rally_breath` 为 `prevTier >= 8 && nextTier < 8`）；`self_critical[0]` 改为 `气血大损，势若风中残烛` 避免与 `[命悬一线]` 复读；`same_tier_hit.mid[1]` 改为 `痛哼微退，急整门户` 避开 `generic[3]`；吸气触发 `rally_breath` 时直接止步于 `{heal:吸气平复}——真气回流，绝境重稳阵脚。`（稳占 1 行，零语病）。

#### [`CR-AES-P2-04`] P2 · 82 条词表内部轻度意象重叠与 2 段绝招修辞微调

- **证据**：机检全 82 条词表 4 字子串重叠发现：`tier_shifts["2"]` 与 `same_tier_hit.mid[2]` 共用 `步履微滞`；`parry_light[0]` 与 `parry_light_armed[1]` 共用 `余劲悄然卸去`；`dodge_enemy[2]` 与 `multi_all_dodge[1]` 共用 `衣袂翻飞`；4 个空手通用池偏高频使用兵刃词 `锋芒`；`multi_all_hit` 模板 1/3 的 `如星雨倾泻` / `势如骤雨` 用于 2 段拳掌（如 `两招如星雨倾泻`）略显夸张。
- **建议**：替换 3 处重叠尾句（如 `same_tier_hit.mid[2]` → `再受实劲，下盘微沉`，`parry_light_armed[1]` → `兵刃轻磕，顺势化开来劲`），空手通用闪避/招架酌情用 `劲风 / 来势` 替换 2 处 `锋芒`，`multi_all_hit` 将 `星雨/骤雨` 仅用于 `count >= 3` 或改为 2~6 段通适的 `接踵疾落`。

---

### 维度 2：`360×780` 排版控密、单拍行数与三主题色彩区分

#### [`CR-AES-P1-02`] P1 · 战报回放页未同步 `15px` 字号与宽尺失准，实拍场景回放破 `4` 行红线

- **一手代码与像素实算证据**：
  1. Spec v1.0 §5.1 仅调整了实时舞台 `.sst.is-combat` 的字号为 `max(14px, calc(var(--font-size-body, 17px) - 2px))`（默认 `15px`），并按 `318px / 15px = 21.2` 字/行核算了全部折行。
  2. 但核查 [PureTextOverlaySheet.tsx#L208-L224](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L208-L224) 与 [tokens.css#L149-L151, L295, L316](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L149-L151)：用户实拍截图所在的**战报回放（`tab === 'replay'`）**位于 `.osh`（`padding: 0 16px`，字号仍为 **`17px`**）→ `.soft-card`（`padding: 8px 12px`）→ `.tbk.i-ct.ct-e`（左竖线+内边距 `10px`）。
  3. **`360×780` 回放页真实有效宽仅 `360 - 32 - 24 - 10 = 294px`**，按 `17px` 计算每行仅容 **`17.29` 汉字**！代入 Spec §2.1 核心样稿「白沉霜 5 段寒梅点星」：
     - Beat 2（`57` 字）= `ceil(57 / 17.29) = 4` 行；
     - Beat 3（`五剑尽中 · 透骨剧痛` + `[命悬一线]` + `[敌滞一合]`，约 `18~19.4` 字当量）> `17.29` = `2` 行；
     - **正文合计 `6` 行（含眉标 `7` 行）**，在用户最重点对比的回放页直接击穿 `LAW-114-03` 硬顶！
  4. 即使在实时舞台（`318px / 15px = 21.2` 字/行），全仓最长多段 `cast_prose`（`开山劈风刀·八方连斩` `41` 字）+ `multi_all_hit`（`24` 字）= `65` 字 → Beat 2 占 `4` 行 + Beat 3 占 `1` 行 = **`5` 行**，同样突破 `<= 4` 行硬顶。
- **精确修订建议**：
  1. 将 `font-size: max(14px, calc(var(--font-size-body, 17px) - 2px)); line-height: 1.62; color: var(--ink);` 直接作用于 **`.tbk.i-ct`**（而非仅 `.sst.is-combat`），使实时舞台与战报回放 100% 统一为默认 `15px / 1.62`；同时将回放卡内边距微收为 `padding: 8px 10px`（`298px / 15px = 19.87` 字/行）。
  2. 将 `SEAM-114-02` 的 Beat 3 单行宽度守卫从 `<= 21` 字当量收紧至 **`<= 19` 汉字当量**（确保在 `298px` 回放卡与 `318px` 实时舞台双端稳占 1 行不折行；如 `五剑尽中 · 透骨剧痛` `9.5` + 双 4 字印章 `8.4` = `17.9 <= 19`）。
  3. 将 `multi_*` 5 组模板从 `22~25` 字精修至 **`15~19` 字**（如 `{count}{unit}疾贯{parts}，令{target}避无可避。` `15~17` 字；`{count}{unit}首尾相衔，连击{parts}。` `12~14` 字），使最长 `41` 字 `cast_prose` + 连招句 `<= 58` 字（实时/回放皆稳压 `<= 3` 行）+ Beat 3 `1` 行 = 恒定 **`<= 4` 行**！

#### [`CR-AES-P2-01`] P2 · 三主题 WCAG AA 复核通过，但 `terminal` 古金底线与字重层级可再提纯

- **三主题对比度与色相分离独立实算核验**：
  - `paper`：`ink 14.54 / 13.43`、`acc 6.15 / 5.68`、`dmg 6.68 / 6.17`、`parry(--rt3) 5.83 / 5.38`、`hl 6.40 / 5.91`、`stamp-d 7.95` —— 全绿；
  - `night`：`ink 12.88 / 11.90`、`acc 8.80 / 8.14`、`dmg 5.93 / 5.48`、`parry(--rt3) 7.36 / 6.80`、`hl 7.64 / 7.06`、`stamp-d 5.65` —— 全绿；
  - `terminal`：`ink(#DFC070, H=43° L=66%)`、`acc(#F2D27A, H=44° L=71%)`、`dmg(#F08A78, H=9° L=71%)`、`parry(--rt4 #8AC6D0, H=189° L=68%)`、`hl(#7CC488, H=130° L=63%)`、`stamp-d(#0F1310 on #DFC070, 10.63)` —— **全部对比度 `>= 7.10:1`**，且朱砂（`H=9°`）、古金（`H=44°`）、松青（`H=130°`）、淡青（`H=189°`）色相间隔 `35°~86°`，**不会糊成一片**！
- **两处细微审美瑕疵（P2）**：
  1. `tokens.css:L183, L188` 中 `.span-accent` 与 `.span-damage` 当前均为 `font-weight: 600`（与 `.span-emphasis` 同重），未体现 Spec §2.1 所写 `700` 加粗层次；建议显式改为 `font-weight: 700`。
  2. `terminal` 主题下 `acc` 与 `ink` 色相仅差 `1°`（对比度 `1.20:1`），Spec 为 `[data-theme="terminal"] .span-accent` 加 `border-bottom: 1px solid var(--acc)` 确实必要，但实下划线与可点击交互链接 `.span-inspect-link`（`border-bottom: 1px solid var(--lnk)`）视觉语义接近；建议限定为 `[data-theme="terminal"] .i-ct .span-accent { border-bottom: 1px dotted var(--acc); }`（虚底线区分非点击语义，且不误伤战外古金文本）。

---

### 维度 3：战斗顶栏与探索顶栏去数的决策盲区核查（`DEC-114-04 / 05`）

#### [`CR-AES-P1-03`] P1 · 「零开关方案 A」的两处决策盲区未闭环 + 探索顶栏轻伤色阶断层

- **「零开关方案 A」vs「保留 `OPT-TOPBAR-TICK`」客观裁决评估**：
  - **结论：赞同主线锁定「零开关方案 A」，不建议增加 `OPT-TOPBAR-TICK` 设置开关。**
  - **理由**：用户原话痛点是战斗数值割裂意境与界面简洁直观，从未索要双模式开关；保留开关会在「更多→常用设置」多塞第 4 行控件、引入 `UiPreferences` 变更与双态测试债并多占 `+95 B gz9`。
  - **前提条件（当前 Spec v1.0 存在 2 处真实决策盲区，必须补齐后方案 A 才成立）**：
    1. **放绝招（如 `70内`）与吸气余内算账盲区——且 Spec 承诺落空**：战斗顶栏隐去 `cur/max` 仅留 `内力 · 真气犹丰` 蓝条，但底部按钮显示绝对值 `70内·自定1合`；早中期 `maxfp=120` 时 `79%` 蓝条仅剩 95 内（放完 70 内后无余内吸气），后期 `maxfp=4100` 时 `15%` 蓝条（`真气微弱`）却还能连放 8 次绝招。Spec §1.2.2 明言「*点击休整或战斗「说明」抽屉可随时查精确气血/内力数值*」，但实查 [ContextQuickTextRow.tsx#L234-L275](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L234-L275)：战中无「休整」，现有 `combat_help` 抽屉**根本不显示精确血内**，Spec §5.4 亦漏写该改造！
    2. **内伤封顶吸气盲区**：玩家 `fullHp=1464`、重内伤致 `maxhp=900` 且当前 `hp=900` 时，顶栏去掉 `(满1464)` 后只见 61% 血条 + `[内伤]`，却看不出外伤已经抵顶（无法吸气）。Orbit A §5.3 曾建议在 `.vs-bar` 上加 0 文字 CSS 上限缺口标示，但 Spec §5.3 遗漏了该细节。
- **探索顶栏满态与伤态过渡核查**：
  - 满态青玉 `气血充盈` 极度清爽，释放了 `360px` 顶栏大量呼吸空间，体验优秀；
  - 但 Spec 存在两处细节瑕疵：① §1.2.3 写「内力未满时轻附内息词」而 §5.3.3 写「内力 `< 80%` 轻附」，口径不一（若 `< 100%` 会出现 `气血充盈 · 内息充盈` 的语义重复，必须锁死 `< 80%`）；② §5.3.3 将 `99%~40%` 全部标为**朱砂（`span-damage`）**，导致 `100%` 松青 `气血充盈` 跌 2% 血到 `98%` `衣角微损` 就瞬间变亮红，与战斗顶栏的松青/古金/朱砂三色阶断层！
- **精确修订建议**：
  1. 在 Spec §5.4 补入 **战斗「说明」抽屉（`combat_help`）顶部 1 行体魄速览**：`当前体魄：气血 ${hp}/${maxhp}${maxhp < fullHp ? `（全盛 ${fullHp}）` : ''} · 内力 ${fp}/${maxfp}`（约 `+25~35 B gz9`，一触即查精确数、收起即归纯粹意境，完美兑现 §1.2.2 承诺且 0 设置开关！）。
  2. 在 `.vs-bar` 血条槽内当 `max < full` 时增加纯 CSS 内伤封顶暗区（右端宽 `${100 - maxPct}%`、`background: var(--ln)` 或斜纹浅暗底，0 文字，约 `+25 B gz9`），玩家一眼看清外伤封顶线与为何 `吸气` 灰显。
  3. 探索顶栏统一口径：**`< 80%` 内力**（跌出 `内息充盈`）才在满血态轻附内息词；伤态色阶平滑对齐三段——`100%` 无内伤松青 `气血充盈`、`61~99%` 轻伤无内伤用**古金 `.span-accent`**、`40~60%` 或有内伤用**朱砂 `.span-damage`**、`< 40%` 用**朱砂实底 `.hcb`**（伤态不拼内息词防 `360px` 顶栏挤爆，点击直入休整看详数）。

---

### 维度 4：战斗外和谐度（武学预览、加力四档、人物/行囊/休整/结算/连磋）

整体战外减负与视觉节奏设计出色（消灭 `MOD_KEYS`、统一加力四档、压缩挂机与连磋六位大数、战后结算三段式突破古金高亮均直击痛点，无新造晦涩黑话）。经一手数据全量验算，发现以下 **2 项 P2 级精确修正点**：

#### [`CR-AES-P2-02`] P2 · `formatSkillStyleSummary` 全 37 门实测暴露 2 处阈值错位

- **实跑证据**：将轨道 B §2.2 算法在 `wuxia-world` 全部 37 门非基础战斗/轻/内功上实际运行核验：
  1. **`踏罡游步`**（`dp=18`）与 **`云鹤纵步`**（`dp=18`）均为 **`[上乘·轻]`** 品阶，却因 `< 20` 阈值被标为 **`轻身入门`**，与同行的 `[上乘·轻]` 徽标直接矛盾！
  2. **`芳华养气诀`**（`dp=8, pp=10`）被 `kf_pp >= 12` 漏掉，落入 `灵动暗劲`（偏沧溟毒功路数，与芳华柔和调性不协）。
- **精确修订建议**：轻功阈值调整为 `>= 26 身法绝伦 / >= 18 步法轻灵 / < 18 轻身入门`（仅 `[入门·轻]` 的 `燕回步 dp=14` 归入门）；内功 `浑厚圆融` 阈值微调为 `dp >= 6 && pp >= 10`，37/37 门全部与品阶、门派气质严丝合缝。

#### [`CR-AES-P2-03`] P2 · 消耗品去重正则失效隐坑 + 3 处战外残余细节补齐

- **一手实测证据**：
  1. **消耗品去重正则 100% 匹配失败**：Spec §5.4.3 写「前端轻量剥离 `desc` 尾部重复的 `/（\+[^）]+）$/`」。但一手核查 `wuxia-world` 全部 11 种含括注消耗品（如 `热肉包`：`……脱战食用可平复气血（+45 气血）。`），**中文句号 `。` 位于括号外侧末尾**！带 `$` 锚点的 `/（\+[^）]+）$/` 将匹配 **0 条**！
  2. **`combat_help` 抽屉残余旧词**：[ContextQuickTextRow.tsx#L239, L256](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L239) 中 `加力` 说明仍写 `增伤耗内，长按归0`，绝招列表仍用 `冷3合` / `无冷`，Spec §5.4 遗漏了同步。
  3. **加力 3 档退化按钮短词与终局大数**：Spec §4.3.1 规定 `len === 3` 时档位为 `['收力', '半力', '全力']`，需明确按钮紧凑短词同步含 `加力·半力`；另 [PureTextOverlaySheet.tsx#L830](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L830) 终局卷轴 `实战经验：${charVm.exp}` 建议顺手用 `fcn`（`96万`）与其余战外界面一致。
- **精确修订建议**：消耗品剥离正则修正为 **`/（\+[^）]+）(?=。?$)/`**；`combat_help` 同步为 `增伤耗内，长按收力` 与武学页同源绝招轻刻度；补全 `加力·半力` 按钮映射与终局 `fcn(charVm.exp)`。

---

### 维度 5 & 6：零 Emoji / 零禁词 / 原创版权洁净度终检

| 审查项 | 核验方法 | 核验结果 | 判定 |
| :--- | :--- | :--- | :---: |
| **零 Emoji** | 正则全量扫描 `v114-design-spec.md`、`v114-control-ledger.md` 与 `combat_prose` 82 条词表（覆盖 `U+2600-27BF`、`U+FE0F`、代理对 `U+1F000-1FFFF`） | `0` 命中 | **PASS** |
| **零 Cleanroom 黑名单词** | 对照 [check-cleanroom.mjs](file:///D:/projects/wuxia-mud/scripts/check-cleanroom.mjs) 全部 `FORBIDDEN_TERMS` 逐词核检上述三处文本 | `0` 命中 | **PASS** |
| **零系统黑话 / 网游腔** | 审查全部示范文案、词表、印章与战外界面样稿 | 战报、顶栏、武学、行囊、NPC 与 `ui_guide` 均已清零 `(-dmg)`、`切磋(不掉血)`、`解负面`、`24/合`；仅待按 `CR-AES-P2-03` 同步 `combat_help` 的 `长按归0` | **PASS (补 P2 后 100%)** |
| **原创版权洁净** | 逐条审读 82 条 `combat_prose` 与全部示范文案 | 均为 8~12 字精炼白描短句，无照抄任何第三方小说或既有游戏原句，无第三方 IP 典故 | **PASS** |

---

## 三、R2 复审准入清单（完成即签 `PASS`）

请 `v114-pm-aesthetic` 在 `v114-design-spec.md`（Spec v1.1）与 `combat_prose` 词表中闭环以下 **4 项 P1（必改）** 及建议一并吸纳的 **4 项 P2**：

1. **[P1 · `CR-AES-P1-01`]**：`_armed` 招架池收紧为双方均持硬兵刃才合并；`parry_heavy[0]` 去「虎口发麻」；多段 `{unit}` 优先按 `weapon_type`（`剑/刀/杖/鞭`）+ 空手 `掌/招` 映射彻底修复 `无定奇拳` 变爪；中文数词表锁定 `['', '一', '两', '三', '四', '五', '六']`。
2. **[P1 · `CR-AES-P1-02`]**：将 `15px / 1.62 / --ink` 上提至 `.tbk.i-ct` 令战报回放与实时舞台 100% 同宽同字号；`SEAM-114-02` 守卫收紧至 `<= 19` 字当量；`multi_*` 模板精炼至 `15~19` 字保双端多段恒定 `<= 4` 行。
3. **[P1 · `CR-AES-P1-03`]**：坚守零开关方案 A，但补齐 `combat_help` 抽屉顶部 1 行精确体魄速览（`气血 cur/max · 内力 cur/max`）与 `.vs-bar` 纯 CSS 内伤封顶暗区；探索顶栏锁死 `< 80%` 附内息词与松青/古金/朱砂三色平滑过渡。
4. **[P1 · `CR-AES-P1-04`]**：§4.2 补齐 0 段架势/减益与定身跳过规范；`fx_prose` 增 `medicine_fp` / `medicine_detox` 并将 `poison_tick` 去寒毒特化；明确 `hpAfter <= 0` 终结短路与 `fx_prose` 词尾进 `stamps` 队列；统一危急拐点为 `prevTier < 8 && nextTier >= 8`，修改 `self_critical[0]`、`same_tier_hit.mid[1]` 与吸气示范句消除 3 处同拍复读/错位。
5. **[P2 · `CR-AES-P2-01..04`]**：`.span-accent`/`.span-damage` 升 `700` 与 `terminal` 虚底线限定 `.i-ct`；校准 `formatSkillStyleSummary` 轻功/内功 2 处阈值；修正消耗品去重正则为 `/（\+[^）]+）(?=。?$)/`、同步 `combat_help` `长按收力`、加力 `半力` 短词与终局 `fcn`；微调词表 3 处轻度意象重叠。

修订完成后通知 `@v114-cr-aesthetic`，我将立即进行 R2 复审并签署最终放行意见。

---

## 四、Round 2 独立复审实证与终签（Spec v1.1 · `#1088`）

针对 `v114-pm-aesthetic` 提交的 Spec v1.1（[v114-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md) 与 [v114-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md)），已逐条对照 R1 全部 `4×P1 + 4×P2` 缺陷及联审减重改造（含 7 味丹药 `use_effects` 复用、37 门 `ss` 下沉 YAML、`ui_guide` 保护子句）执行脚本机检与一手源码复核：

### 4.1 R1 缺陷逐条闭环实证表

| 编号 | 级别 | R2 复核实证 | 状态 |
| :--- | :---: | :--- | :---: |
| **`CR-AES-P1-01`** | **P1** | §4.2.4 锁死 `bothRigidArmed = aHasWeapon && tHasWeapon && aWeaponType !== 'whip' && tWeaponType !== 'whip'`，彻底杜绝空手/长鞭出「金铁微鸣」「兵刃轻磕」；`cp.p[2][0]` 改「硬架吃力，腕臂发麻震退半步」；§4.2.5 多段 `{unit}` 优先按 `weapon_type`（`剑/刀/杖/鞭`）+ 空手 `internal→掌`/其余`→招`（15/15 多段零变爪）；`ZH_NUM = ['', '一', '两', '三', '四', '五', '六']` 补齐 `1→一` 与 `2→两`。 | **CLOSED** |
| **`CR-AES-P1-02`** | **P1** | §5.1 将 `15px / 1.62 / --ink` 上提至 `.tbk.i-ct` 同步覆盖实时舞台与战报回放，`.osh .soft-card` 收紧 `8px 10px`（`298px = 19.87` 字/行）；`SEAM-114-02` 守卫收至 `<= 19` 汉字当量；机检全部 11 条 `m[0..4]` 模板（`badPh = 0`），叠加全仓最长 41 字 `cast_prose`（`八方连斩`）后正文恒为 `54~59` 字（`<= 3` 行）+ Beat 3 `1` 行 = 双端严格 **`<= 4` 行**。 | **CLOSED** |
| **`CR-AES-P1-03`** | **P1** | 零开关方案 A 决策闭环补全：§5.4.5 在 `combat_help` 顶部增 1 行精确体魄速览（`当前体魄：气血 cur/max（全盛 full） · 内力 cur/max`）并在 `ui_guide` 第 5 章明示入口；§5.1/§5.3 `.vs-bar` 增纯 CSS `.vs-cap` 内伤封顶暗区；探索顶栏锁 `p.maxfp > 0 && p.fp * 5 < p.maxfp * 4`（`< 80%`）附内息词，伤态平滑走松青 / `61~99%` 古金 / `40~60%` 或内伤朱砂 / `< 40%` 反白红四阶。 | **CLOSED** |
| **`CR-AES-P1-04`** | **P1** | §4.2.6 补齐 15 招 0 段 `emitPostureTurn` 与 `emitStunTurn`；一手核验 `wuxia-world` 全部 7 味战中丹药（`金创药`/`凝气散`/`九转续命丹`/`清心解毒丹`/`生肌玉露膏`/`回元凝露散`/`回阳玉髓丹`）的 `use_effects.narrative` 均为 26~31 字零数字原生武侠白话，复用 `outcome.narrations[0]` 既兼顾回内/解毒又提升专属文气；§4.2.4 锁死 `hpAfter <= 0` 终结短路与 `fx[3..7]` 按 P4 入 `stamps` 队列；`poison_tick` 去寒毒特化、危急拐点对齐 `prevTier < 8 && nextTier >= 8`、`self_critical[0]` 改「势若风中残烛」、`same_tier_hit.mid[1]` 改「痛哼微退，急整门户」、吸气脱危止步单行。 | **CLOSED** |
| **`CR-AES-P2-01`** | **P2** | §5.1 `.span-accent, .span-damage { font-weight: 700; }` 拉开与 `.span-emphasis (600)` 层次；`[data-theme="terminal"] .i-ct .span-accent { border-bottom: 1px dotted var(--acc); }` 虚底线限定 `.i-ct`，不撞交互链接实下划线。 | **CLOSED** |
| **`CR-AES-P2-02`** | **P2** | 机检 §3.2 `ss` 键与 `wuxia-world` 全部 37 门非基础非学识武功 `37/37` 精确一一对应（`missing=0, extra=0`）；`踏罡游步` → `步法轻灵`、`云鹤纵步` → `步法轻灵 · 兼助稳守`、`芳华养气诀` → `浑厚圆融`、`燕回步` → `轻身入门`，与品阶和门派气质全数吻合。 | **CLOSED** |
| **`CR-AES-P2-03`** | **P2** | 实测修正正则 `/（\+[^）]+）(?=。?$)/` 跑遍全仓 14 种消耗品：精准剥离全部 11 项末尾重复括注且完整保留句号 `。`，其余 3 项零误伤；`combat_help` 同步 `长按收力` 与共享 `formatActiveMoveMeta`，补齐 `加力·半力` 与终局 `fcn(charVm.exp)`。 | **CLOSED** |
| **`CR-AES-P2-04`** | **P2** | 词表 3 处轻度意象重叠均已替换，通用招架/闪避池去除偏兵刃「锋芒」，`m[0]` 3 句均通适 2~6 段绝招。 | **CLOSED** |

### 4.2 新增联动与合规终检

- **零回归审美核验**：为保护单测而保留的 `基础N`、`满血上限`、`切磋点到为止`、第 4 章 `÷20` 与第 5 章 `越级破防` 均契合战外雅致明晰口径，无审美折损；战斗双卡我方非危急态左标仅写 `气血` 消除双伤势词重复，画面更洁净。
- **合规机检**：Spec v1.1、总控台账与 YAML 词库全量实测 **`0` Emoji、`0` Cleanroom 禁词、YAML 文案值 `0` 阿拉伯数字、`0` 非法占位符**。
- **Wave 1 零阻断微提示**：§4.2.7 战中服药输出 `{heal:服药}——${narr}` 时，7 味丹药的 `outcome.narrations[0]` 均以 `你服下/你吞下/你敷服` 开头，合长约 `30~34` 字（稳占 `1.5~2` 行），若实施时微觉 `服药——你服下` 略重一字，微调槽 B 为 `{heal:服丹}` 或保持 `{heal:服药}` 皆可（不影响本次放行）。

### 4.3 最终签字

**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**

批准冻结 `v1.1.4` Spec v1.1，待 `v1.1.3` 正式上线打标后承接切分支启动 Wave 1 开发；后续继续静默待命承担 `v1.1.4` Wave 1/2 复审与三主题 `360×780 @ 2x` 实机截图 CR。
