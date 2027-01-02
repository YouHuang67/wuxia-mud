# `wuxia-mud` `v1.2.0` 独立用户体验、武侠防违和（Anti-OOC）与 360px 防杂乱红队审阅报告（Spec CR · UX）

- **R2 复审最终结论**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**（R1 原判 `FAIL (P0=5, P1=6, P2=3)` 已于 Spec v1.1 逐号 100% 闭环验真）
- **审阅角色**：`v120-cr-ux`（独立用户体验、武侠文学防违和与 360px 防杂乱红队挑战官；严格只读源码/规范/截图，零源码/YAML/测试修改）
- **审阅基准（全部一手核验）**：
  - 终审规格与真源表：[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（**Spec v1.1**，411 行）、[v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md)（**Tables A–H**，363 行）、[v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md)（80 行）
  - 用户高清实机截图：[media_1798871831845_7967451b.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798871831845_7967451b.jpg)（八卦正堂胜 `严紫电 · 师`）、[media_1798864898848_6433f1bb.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798864898848_6433f1bb.jpg)（第 11 合切磋 `风百炼`）
  - 源码与实盘数据：[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css)、[TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx)、[PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)、[CharacterCreateView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[ending.ts](file:///D:/projects/wuxia-mud/packages/engine/src/ending.ts)、[formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)、[formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts)、[bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts)、[wuxia-world.ea7bf1057aa3.json](file:///D:/projects/wuxia-mud/apps/mobile-web/dist-pwa/content/wuxia-world.ea7bf1057aa3.json)

---

## 一、总评与签字裁决

### 明确结论

Spec v1.0 的大方向正确且克制：废止好感度刷分条、用「同境复战排面 + 5 类合法跃迁再震惊 + 关联 NPC 闻其名未识其面 + 悬赏/护镖活水池」破解初见打脸与持久记忆的矛盾、战内以 `TextBlock.quote` 做到 `+0` 阻塞拍、战外以零按钮三触点与 `>= 80%` 静默率守住 `0~1h/天` 轻松节奏，实体盘点（63 静态 NPC、24 悬赏、10 真仓枢纽、15 个真实剧情旗标）均经实盘核对成立。

但按**第一性原理 + 奥卡姆剃刀 + 武侠爽文防违和 + `360px` 窄屏洁癖**逐行核对真实源码、CSS 色板、`ending.ts` 评语表与全部 59 份现役对话后，发现 **5 项 P0 级必改阻断缺陷** 与 **6 项 P1 级高风险逻辑/体验/并发创作漏洞**。若不修订 Spec 即启动 Wave 1/2，将在实机上直接产出：
1. `resolveSafeFameName` 拼出「莫非你是胜白掌门的**那位初露锋芒 / 那位风华绝代 / 那位博古通玄**？！」及「**那位那位**」病句；
2. 20 岁真实年轻人练到 `r=43..49` 被宗师误喊成「百年老怪 / 驻颜老前辈」；
3. 安平良民 `钱掌柜` 与 20 岁 `陆小胖` 共用 `rough` 粗鄙采花贼声线、客栈老板娘 `柳三娘` 共用飒爽女侠声线、禅僧 `v_zen_monk` 错绑 `formal` 丢失施主称谓、全图非道门人物（含王阿婆/白沉霜/李清漪）喊男高人「道友」、68 岁玄微真人尊称 50 岁菜鸟「老前辈」；
4. Spec §4.4 引用了 `tokens.css` 中完全不存在的 `--t1 / --t2`，且未处理 `.is-combat .i-sn` 的 `12px / --ink3` 覆盖（跌破 `5.68:1` 对比度红线）、古屏 `.ct-q` 暗底粘连（`1.08:1`）、`.sn-q` 在进房/开战/战后出现 `17px / 12px / 15px` 三套失控字号；
5. 仓内 Spec 自身缺失 10 级 `rel`、`when` 谓词值域、`Red-01..15` 完整定义、以及 `{refNpc}` 弟子禁直呼掌门名讳/`『{skill}』` 防双括号嵌套/`pose` 字数与动作叠词契约，Wave 1 引擎与 Wave 2 五组写手（冷启动只读仓内 Spec）必然发生契约漂移与声线串味。

因此本次签字判定为 **`SPEC-SIGN-OFF: FAIL (P0=5, P1=6, P2=3)`**。下列全部问题均有极低字节、零存档破坏的手术刀式修订解药，纳入 Spec v1.1 后即可复审放行。

---

## 二、P0 阻断缺陷清单（必须写入 Spec v1.1 后方可开波）

### `UX-P0-01` `resolveSafeFameName` 回退 `computeEndingEpitaph` 产出严重病句（`那位初露锋芒 / 风华绝代 / 博古通玄`）、`那位那位` 叠词、兵种错位及卸装跌评

- **审阅维度**：四层扮猪吃虎闭环 · 闻名顿悟与安全名号门控
- **一手代码与规格实证**：
  - [v120-design-spec.md §4.1(5)](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L168-L170) 规定：玩家名未过 `/^[\u4e00-\u9fff]{2,4}$/` 或等于 `'无名侠客'` 时，直接回退 `那位` + `computeEndingEpitaph(state, reg).epitaphTitle`。
  - 核查 [ending.ts#L55-L70](file:///D:/projects/wuxia-mud/packages/engine/src/ending.ts#L55-L70)，11 档评语中有 **3 项是形容/动宾成语而非人物名词**，其中 **`初露锋芒` 更是默认兜底项**：
    1. **硬语病**：`那位风华绝代`、`那位博古通玄`、`那位初露锋芒` 无法作人称宾语，代入战中顿悟直接生成「莫非你就是胜白掌门的那位初露锋芒？！」「莫非你就是那位博古通玄？！」，严重出戏。
    2. **最爽高光撞最弱兜底**：默认名 `无名侠客` 或英文名玩家，若道德在 `128..159`、未满十赏、未铸 `atk>=110` 神兵，哪怕已连败六派掌门、踏平黑风总舵，依然落入兜底 `初露锋芒`，导致敌人惊呼「端了黑风总舵的那位初露锋芒」。
    3. **兵种穿帮**：[ending.ts#L62](file:///D:/projects/wuxia-mud/packages/engine/src/ending.ts#L62) 对任意 `customWeapon.atk >= 110`（含刀、棍杖、鞭）一律返回 `百炼剑主`；挥舞自铸长刀或铁杖破势却被喊「百炼**剑**主」。
    4. **叠词与卸装漏洞**：若句干写 `莫非你就是那位{fameName}`（配合真名 `林清风`），回退再补 `那位` 会拼出 `那位那位百炼剑主`；且 `computeEndingEpitaph` 读穿戴态 `d.realmIndex`（未抗卸装），空手扮猪吃虎时直接跌破 `>=35` 阈值，连 `侠之大者 / 绝世魔星` 都会丢失。
- **精确修订要求（Spec v1.1）**：
  1. `resolveSafeFameName(state, reg, topDeedBit, playerTrueRealm)` 改为复用 `social.ts` 极简 **纯人物名词回退表（不自带「那位」前缀）**，优先按已触发的 `topDeedBit` 与抗卸装 `playerTrueRealm` 映射：`归墟高人 / 归墟魔尊`（`d_guixu_clear`）、`平岭奇侠 / 破寨煞星`（`d_liuling_cleared`）、`百炼{剑/刀/杖/鞭}主`（按 `customWeapon.weaponType` 动态选字，防兵种错位）、`铁血名捕`（正十赏）、`幽影孤客`（邪十赏）、`绝世魔星`（`morals<60 && playerTrueRealm>=35`）、`当世大侠`（`morals>=200 && playerTrueRealm>=35`）、通用兜底 **`神秘高人`**（彻底消灭 `初露锋芒 / 风华绝代 / 博古通玄`）。
  2. 冻结 `{fameName}` 句干契约：所有含 `{fameName}` 句干统一写「莫非你是传闻中的{fameName}？！」「竟是{fameName}当面！」，**禁止在 `{fameName}` 前硬写 `那位 / 这位`**（同时回退值也不带 `那位`），真名与回退雅号 100% 语法兼容且零叠词。

---

### `UX-P0-02` `isVisuallyAgeless` 逻辑错误将 16~28 岁真实年轻人（`ageDelta = 0`）误判为驻颜老怪

- **审阅维度**：年龄与驻颜机制 · 抗错龄 OOC
- **一手代码与数学实证**：
  - [v120-design-spec.md §4.1(2)](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L157) 定义：`isVisuallyAgeless = apparentAge <= 34 && (effectiveAgeRealm >= 43 || p.age - apparentAge >= 15)`。
  - 对照真实公式 [formulas.ts#L293-L305](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L293-L305)（`r >= 43` 返回 `Math.min(age, 22 + (49 - r))`）实算：
    - `age=16, r=49 -> apparentAge=16, ageDelta=0` -> **`spec.isVisuallyAgeless = TRUE`**；
    - `age=22, r=49 -> apparentAge=22, ageDelta=0` -> **`spec.isVisuallyAgeless = TRUE`**；
    - `age=28, r=43 -> apparentAge=28, ageDelta=0` -> **`spec.isVisuallyAgeless = TRUE`**；
    - `age=35, r=43 -> apparentAge=28, ageDelta=7` -> **`spec.isVisuallyAgeless = TRUE`**。
  - 根因：公式误用 `||`（或），导致尚未步入中年、根本没有产生驻颜年龄差的真实年轻宗师（如前两日高强度游玩或速通到 `r >= 43` 的 20 岁侠客）直接落入 `see_through_ageless`，被 `S4` 掌门与花间师长惊呼「貌锁弱冠实则年逾古稀 / 驻颜不老的百年老怪」，属于硬性事实穿帮。
- **精确修订要求（Spec v1.1）**：
  - 强制改为要求真实显龄差：**`isVisuallyAgeless = apparentAge <= 34 && (p.age - apparentAge >= 12)`**（同时覆验：`78岁 r=18 -> apparentAge=51` 为 `false`；`22岁 r=49 -> delta=0` 为 `false`；`45岁 r=43 -> apparentAge=28, delta=17` 为 `true`；`64岁 r=49 -> apparentAge=22, delta=42` 为 `true`）。
  - 明确 `age <= 32 && playerTrueRealm >= 47`（年少返璞奇才）走 `sense_unfathomable`（惊叹年少宗师、气机如渊），绝不套「驻颜老怪 / 实龄高寿」池；并在 Layer 3 机检画像补入 `age=20, r=49` 年少宗师对照用例。

---

### `UX-P0-03` Table A / E.1 / E.2 声线归属与二维称谓表存在 4 处系统性 OOC 穿帮与严重声线串味

- **审阅维度**：人物声线隔离 · 性别/辈分/身份防违和
- **一手数据表实证**：
  1. **安平良民 `钱掌柜` 与友善小弟 `陆小胖` 误绑 `v_market_shrewd`（`tone = rough`）并与 `采花贼 / 独行鼠` 共池**：
     - [v120-data-tables.md Table A #08, #45](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L18-L55) 将良民当铺老板 `钱掌柜`（`tp=v`，`{self}=小的`）与东海渡口 20 岁憨厚小弟 `陆小胖`（`tp=c`，`{self}=我`）归入 `v_market_shrewd`；但 [Table E.1](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L219-L234) 中 `v_market_shrewd` 默认 `tone = rough`、`poses = cocky, wary, aghast, dread`，且与 Table B 的 `采花贼`、`独行鼠` 共享同一 L3 词池。一旦任一战中/战后阶段回落 L3，钱掌柜与 20 岁陆小胖就会张口骂玩家 `小崽子 / 婆娘 / 蠢货 / 老匹夫 / 妖女` 并摆出 `cocky` 嚣张姿态，直接击穿 `Red-09`（良民护栏）与角色人设。
  2. **无武客栈老板娘 `柳三娘`（`r=0`, `tp=v`）误绑 `v_heroine_swift`（女侠飒爽）**：
     - [Table A #09](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L19) `柳三娘`（`{self}=奴家`）无 L2 名宿覆写；一旦遭决斗且战中/战后阶段回落 L3 `v_heroine_swift`（`poses = calm, fierce, shock, bow, cocky, aghast`），零武功老板娘秒变飒爽拔剑女侠，违背 `Red-09`。
  3. **`v_zen_monk` 漏绑 `monk` 极性，且 `formal × m × ageless = 道友` 导致全图非道门人物串味道士/仙侠**：
     - [Table E.1](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L225) 将 `v_zen_monk` 默认 `tone` 误写为 `formal` 而非 Table E.2 的 `monk`，令明心禅师 L3 回落喊「少侠/阁下/道友」而非「施主」；
     - [Table E.2](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L240) 将 `formal × (m / f / u) × ageless` 设为 `道友 / 前辈 / 高人`。`formal` 覆盖 `王阿婆 / 张裁缝 / 白药师 / 白沉霜 / 李清漪 / 梅婆婆 / 黑衣剑尊` 等全体非道门人物——62 岁农妇王阿婆或凌雪掌门白沉霜开口喊男性高人 **`道友`** 严重串味修仙/道门，且同格对女性却改喊 **`前辈`**，造成男女辈分不对称。
  4. **二维 `addr_table` 丢弃说话人辈分（`S3/S4`），导致 68 岁宗师称 50 岁菜鸟「老前辈」**：
     - [Table E.2](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L240-L241) 中 `formal × elder = 老前辈 / 老夫人 / 前辈`，`peer × elder = 老前辈 / 前辈 / 前辈`。当 52 岁 `r=5` 新手（`apparentAge=50`）挑战 68 岁 `玄微真人`（`r=41`）、60 岁 `严紫电`（`r=41`）或 64 岁 `梅婆婆` 时，这些更年长且高出 36 境的大宗师会被迫尊称菜鸟为「老前辈 / 老夫人」。
- **精确修订要求（Spec v1.1）**：
  1. **声线与极性纠偏**：`v_zen_monk` 的 `tone` 修正为 `monk`；新增轻量 `taoist` 极性（仅归 `玄真观` 道士，用 `道友 / 居士 / 小友`）；将 `formal × ageless` 改为武侠通用 **`高人 / 高人 / 高人`**（或 `阁下 / 阁下 / 阁下`，按辈分分流），`peer × ageless` 统一为 **`高手 / 高手 / 高人`**（男女对等）。
  2. **说话人辈分安全门控**：`addr_table` 补 1 行 `senior` 极性（供 `S3/S4` 面对 `elder` 且非 `awe` 态时使用：`老兄 / 阁下 / 阁下`，绝不对弱于自己的 50 岁菜鸟喊「老前辈」；仅当 `gap` 为玩家明显占优/碾压或晚辈 `S1/S2` 面对 `elder` 时才用 `老前辈 / 老夫人 / 前辈`）。
  3. **良民与 `陆小胖` 彻底防串味隔离**：
     - 规定 L1 `R9_CIVILIAN_DUEL`（覆盖全图 8 名良民/商贩：`王阿婆 / 铁老汉 / 白药师 / 张裁缝 / 钱掌柜 / 柳三娘 / 顾先生 / 老仆陈伯`）**必须全阶段覆盖决斗槽位**（`od / mh / mc / edw / edm / edf / edrw`），严禁任何阶段落回 `v_market_shrewd` 或 `v_heroine_swift`；且 `钱掌柜` / `柳三娘` 的 `meta` 显式覆写 `tone: formal`（礼称 `客官 / 大侠 / 女侠`）。
     - `陆小胖`（20 岁，友善贪吃少年）脱离 `v_market_shrewd`（`rough`），改归 `v_jianghu_ranger`（`tone: peer`）或在 `meta` 显式锁 `tone: peer` + 专属轻量 L1/L2，与 `采花贼 / 独行鼠` 物理切割。

---

### `UX-P0-04` Spec §4.4 引用不存在的 CSS 变量 `--t1 / --t2`，且遗漏 `.is-combat .i-sn` 字号/对比度坍塌、古屏 `.ct-q` 暗底粘连与三场景排版落位

- **审阅维度**：`360px` 窄屏视觉层级 · 宣纸/墨夜/古屏三主题 WCAG AA 实算
- **一手源码、截图与 WCAG 实算实证**：
  1. **引用不存在的 CSS 变量**：[v120-design-spec.md §4.4(2)](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L211-L214) 声明复用 `--t1 / --t2`，但全量扫描 [apps/mobile-web/src/](file:///D:/projects/wuxia-mud/apps/mobile-web/src/) 命中 `0` 次；[tokens.css#L1-L66](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L66) 的真实文字变量是 `--ink / --ink2 / --ink3 / --ink4`。按 Spec 写代码将导致颜色声明全部失效、回落继承色。
  2. **`.sn-q` 在三类宿主块中字号分裂成 `12px / 15px / 17~21px`，且战中开战句跌破 `5.68:1` 对比度红线**：
     - 查 [tokens.css#L161-L165](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L161-L165) 与 [tokens.css#L330-L333](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L330-L333)：
       - 战中开战 `system_notice` 位于 `.sst.is-combat .i-sn` -> 继承 **`font-size: 12px; color: var(--ink3);`**；
       - 战后结算 `system_notice` 位于 `.tbk.i-sn` -> 继承 `max(14px, body - 2px)`（默认 `15px`）；
       - 进房 `room_header` 位于 `.tbk.is-room-header` -> 继承 **`var(--font-size-body)`（默认 `17px`，特大字号 `21px`！）**。
     - 实测 WCAG 2.1 对比度：若 `.sn-q` 未显式覆盖 `color: var(--ink)` 而继承 `.is-combat .i-sn` 的 `--ink3` 在 `--bg2` 上，宣纸为 **`5.27:1`**、墨夜为 **`5.59:1`**，**双双跌破 Spec §0.2 `>= 5.68:1` 红线**；且开战台词缩成 `12px` 小字、进房闲言涨成 `21px` 巨字（`360px` 折成 3 行），视觉严重失衡。
  3. **古屏主题 `.ct-q` 浅笺底无边框与主背景肉眼粘连**：
     - 实算 [tokens.css#L45-L65](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L45-L65) 三主题 `--bg` vs `--bg2` 亮度对比度均为极柔的 `1.08:1`；在古屏（`#0F1310` vs `#161C17`）与墨夜（`#141615` vs `#1B1E1D`）极暗色域下，`.ct-q` 按设计去掉了左竖线（防与 `.ct-s / .ct-e` 外层 2px 竖线形成双竖线挤压），若仅靠 `--bg2` 底色、不加极细边框区分，台词在手机低亮度下会与上方招式白描糊成一块，一眼难辨「台词」vs「招式」。
  4. **战后结算与生死抉择块内 `.sn-q` 落位缺失**：
     - 对照用户实机图 [media_1798871831845_7967451b.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798871831845_7967451b.jpg)，战后 `system_notice` 同时含「胜负结算叙事」与 `\n历练：...` 3 行数值账单。Spec §4.4 未规定 `.sn-q` 放在哪儿：若直接附在块尾，严紫电的收招语会被压在 3 行经验数值下面，违背「先看人物反应、再扫历练账单」的视觉动线；同理，`prompt_choices` 生死抉择块的求饶语必须在 `[饶他一命] [痛下杀手]` 按钮**正上方**渲染。
- **精确修订要求（Spec v1.1）**：
  1. 修正变量名为真实存在的 **`--ink / --ink2 / --ink3 / --ln / --bd / --bg2 / --acc / --rt4`**，并在 Spec §4.4 冻结完整 CSS 契约（约 `+75 B` `gzip-9`，三主题正文 `9.82:1 ~ 13.43:1`、说话人 `5.68:1 ~ 6.59:1` 全达标）：
     - `.ct-q`：`margin-top: 4px; padding: 3px 8px; background: var(--bg2); border: 1px solid var(--ln); border-radius: 3px; color: var(--ink); font-size: 0.93em; line-height: 1.5;`（无内竖线防双线打架，细框 `--ln` 保证墨夜/古屏一眼分层，古屏可选 `border-color: var(--bd)`）；
     - `.sn-q`：`display: block; margin: 6px 0; padding: 5px 10px; background: var(--bg2); border-left: 2px solid var(--acc); border-radius: 0 3px 3px 0; color: var(--ink); font-size: max(14px, calc(var(--font-size-body, 17px) - 2px)); line-height: 1.58;`（彻底统一进房/开战/战后三处字号与主墨对比度，不受 `.is-combat .i-sn` 的 `12px / --ink3` 污染）；
     - `[data-theme="terminal"] .sn-q { border-left-color: var(--rt4); }`；`.q-sp { font-weight: 600; color: var(--ink2); }`；`.sn-st { display: block; margin-top: 4px; font-size: 0.92em; color: var(--ink3); }`。
  2. 冻结三类块内插槽位置：**战后 `system_notice`** 固定为「结算叙事 -> `.sn-q` 台词卡 -> `.sn-st` 退淡历练账单（突破 N 级保持 `--acc` 加粗）」三层排布；**`prompt_choices`** 固定 `.sn-q` 置选项按钮正上方；**`room_header`** 固定 `.sn-q` 置房间正文/环顾链接正下方。

---

### `UX-P0-05` 仓内冻结规格自包含断链（缺 10 级 `rel` / `when` 枚举、`Red-01..15` 完整定义、6 槽位实为 `4+1` 误记及 `{refNpc}` 敬称 / `『{skill}』` / `pose` 叠词契约）

- **审阅维度**：5 组写手并行创作规约与文学质量防漂移
- **一手规格实证**：
  - Wave 1 引擎 Agent 与 Wave 2 五组写手均从冷启动上下文开工，唯一权威真源是仓内 `docs/plans/v1.2.0/` 三文档（而非外部 `scratch/` 调研稿）。但当前三文档存在 4 处关键契约空白：
    1. **10 级关系栈 `rel` 与 `when` 16 个谓词的值域枚举全缺失**：[v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md#L17) 提「10 级关系栈」、[Table E.2](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L244) 提 `R4`、[Spec §4.2](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L176) 列了 `npc / relEvent / rel / leap / percept / shocked / gap / deed / age / morals / voice / rematch / unarmed / gender / mode / pri` 16 项权重，却**通篇未定义 `rel / gap / age / morals / rematch` 的精确字符串枚举**（历史调研稿中 `#1237` 与 `#1236` 本身就用了两套不同命名如 `R4_ACTIVE_TEACHER` vs `teacher`）。五组并行写 YAML 必出现字段名与值域不匹配。
    2. **槽位数量口径冲突与 3 处语法拼接雷区未封口**：
       - [Spec §3.2](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L121) 允许 **6 个槽位**（`{addr}`、`{self}`、`{skill}`、`{enemy}`、`{refNpc}`、`{fameName}`），而 §1.1 仍写 `4+1` 槽位；
       - **`{refNpc}` 弟子直呼掌门名讳 OOC**：若 `看山弟子` 或 `铁震岳` 的 `relEvent` 规则写「竟连{refNpc}都败在你手下！」而 `{refNpc}` 展开为裸姓名 `白沉霜 / 严紫电`，在传统武侠中属弟子直呼师尊/掌门名讳大不敬（实盘 6 掌门头衔为 `玄微真人 / 严堡主 / 白掌门 / 李阁主 / 余教主 / 谢岛主`，必须按敬称展开！）；
       - **`{skill}` 未锁定双直角书名号 `『{skill}』`**：台词外层已固定用 `「…」`，若写手在 `ma` 里写 `「接我「{skill}」！」` 会产生难看的同形嵌套括号；
       - **`{addr}` 禁前接修饰词未写入 Spec §5**：若写手写 `你这{addr}` / `小{addr}` / `好个{addr}`，遇到 `前辈 / 老前辈 / 施主` 直接拼出「你这老前辈」「小前辈」病句。
    3. **`pose × mood` 组合缺字数锁、防动作叠词律与 2 条声线 `mood` 缺口**：
       - Spec §5 仅写 `poses 禁出现兵器名`，未限制 `pose` 长度（必须硬锁 `3~5` 汉字）及 `pose` 与 `line` 禁用同义动作/叹词叠词（如 `pose=冷哼一声` 配 `line=哼，找死` 拼出「冷哼一声：「哼，找死」」；`pose=抱拳一礼` 配 `line=抱拳领教` 拼出双抱拳）；
       - [Table E.1](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L222-L229) 中 `v_scholar_gentle` 仅给了 `calm, respect, wary`，但归属该声线的 `知客小道`（17 岁，`tp=p`）与 `侍墨清墨`（22 岁，`tp=p`）均会触发 `underestimate_youth -> ms_shock -> esw`，缺少 `shock / aghast / bow` 起势词；`v_grandmaster` 亦缺 `fierce` 起势词用于 `od` 生死决斗开战。
    4. **`G01..G10` 与 `Red-01..Red-15` 未在仓内建表**：Spec §6 与 Table F 多处直接引用代号（如 `G05a/b/c`、`Red-02B/C`、`Red-09`、`Red-11..15`），但仓内无一处给出完整条款表，机检脚本作者与五组写手无唯一对照真源。
- **精确修订要求（Spec v1.1）**：
  1. 在 `v120-data-tables.md` 增补 **Table H（冻结 `BanterCtx` / `when` 全谓词枚举契约与 `Red-01..15` 完整红线总表）**，统一全仓唯一枚举值（含 `R0_BEAST..R9_GUEST` 10 级栈、5 档 `gap`、4 档 `age`、4 档 `morals`、L3 `slots` 结构 `string[] | { m, l }` 与 `pose` 3~5 字 + 防叠词规则）。
  2. 统一称「6 槽位白名单」，并在 `social_graph.yaml` 为关键人物增 1 个可选短称 `ref_title`（2~4 字，如 `白掌门 / 严堡主 / 玄微真人 / 李阁主 / 余教主 / 谢门主 / 黑风总舵主`，未填则回退 `npc.name`），让 `{refNpc}` 彻底杜绝弟子直呼掌门名讳；锁定 `ma` 内强制用 `『{skill}』`、锁定 `{addr}` 前严禁加 `你这/小/老/臭/好个` 前缀。
  3. 补齐 `v_scholar_gentle` 的 `shock, bow` 与 `v_grandmaster` 的 `fierce` `pose` 情绪键（或将 `知客小道 / 侍墨清墨` 的 `tp=p` 惊变走 L1 整句，并在 Table E.1 显式对齐）。

---

## 三、P1 高优先级体验与逻辑问题清单（建议同步在 Spec v1.1 闭环）

### `UX-P1-01` `LEAP_CROSS_SECT` 缺技能->门派映射真源且会把「对本派师尊用本门绝学」误判为跨派震惊；单场多跃迁易在次战违反 `Red-11`

- **审阅维度**：四层可持续扮猪吃虎 × 真实记忆闭环
- **一手代码与实机图实证**：
  1. 实盘核查 [wuxia-world.ea7bf1057aa3.json](file:///D:/projects/wuxia-mud/apps/mobile-web/dist-pwa/content/wuxia-world.ea7bf1057aa3.json)：`SkillDef` **没有 `sect_id` 字段**，只能通过 `skill.id` 前缀（`skill_xuanzhen_ / bagua_ / lingxue_ / huajian_ / chilian_ / xuanying_ / xiaoyao_`）或师父授艺表反推门派码 `0..7`，Spec 未写明真源推导规则。
  2. 结合用户实机图 [media_1798871831845_7967451b.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798871831845_7967451b.jpg)（玩家现拜 `严紫电` 为师却使凌雪 `寒梅剑法`）：若第 1 场切磋用 `寒梅剑法` 写入 `seenSect = 3 (lingxue)`，第 2 场玩家改用八卦门本门绝学 `裂石崩掌`（`curSect = 2`），按 Spec §4.1 `seenSect >= 1 && curSect !== seenSect && !seenCrossSectMove` 会对 **严紫电本门武功** 触发「怎连他派绝学也炉火纯青？！」的荒谬穿帮！必须追加 **`curSect !== npcSectCode`** 护栏（对无门派 NPC 如周教头，`npcSectCode === 0`，需满足 `seenSect >= 1 && curSect !== seenSect`；对门派 NPC 则要求 `curSect !== npcSectCode && curSect !== seenSect`）。
  3. **单场多跃迁刷新与低眼界开战穿帮**：若玩家从 `r=6` 带着自铸神兵以 `r=49` 返璞归来（如 Spec §7.2 Shot 4），开战按优先级触发 `LEAP_REALM_TOP`；若战后仅置位 `b17 (seenTopRealm)` 而未把本场玩家已展示的 `b15 (seenForgeWeapon)` 一并落盘，则下一场在玩家**装备/境界毫无变化**的情况下又触发 `LEAP_CUSTOM_WEAPON`，直接击穿 `Red-11`（同态次战必须回落 Stage 2）！另：对 `r=0` 疤面恶徒等低眼界旧识，开战第 0 帧若看不透 `r >= 47`，`LEAP_REALM_TOP` 应延迟到战中首击 `S1/S2` 爆发，避免低阶小贼开战未交手又获得透视眼；且 `LEAP_ROLE_FLIP` 在玩家开战 1 合即止招/逃跑（`defeatedCount` 仍 `0`）时不应无休止复读同一句开战台词。
- **精确修订要求（Spec v1.1）**：
  1. 在 Spec §4.1 固化 `deriveSkillSectCode(skillId)` 推导表与 `LEAP_CROSS_SECT` 门控 **`curSect >= 1 && curSect <= 6 && curSect !== npcSectCode && seenSect >= 1 && curSect !== seenSect && !seenCrossSectMove`**。
  2. 战后 `recordCombatMemoryInPlace` 统一同步全部「本场已观测到的玩家状态位」（`seenRealm = max`, `seenTopRealm |= (playerTrueRealm >= 47)`, `seenForgeWeapon |= (wearingCustomWeapon)`），彻底守住 `Red-11`；对 `blindGap >= 5 && !hasHighInsight` 的旧识，`LEAP_REALM_TOP / LEAP_REALM_BAND` 归口战中首击惊叹，开战仍先按旧识态落口，保证眼界规则全图自洽。

---

### `UX-P1-02` 连续切磋（`sparRun`）中间场在现有 `gameStore.ts` 中会 450ms 闪现完整 `.sn-q` 结算卡片与 `[回放本战]`

- **审阅维度**：连磋 / 极速节奏 · 防刷屏防闪屏
- **一手代码实证**：
  - 查 [gameStore.ts#L1249-L1266](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1249-L1266) 与 [gameStore.ts#L550-L568](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L550-L568)：每场连磋结束时，`dispatchCmd` 先将探索舞台设为 `[roomHdrOf(nextState), ...postPrefix, ...settlement]`（其中 `settlement` 含完整 `.sn-q` 浅笺台词卡与 3 行历练），再设 `postRep` 挂 `[回放本战]`，紧接着 `settleSpar` 再把单行 `replaceKey: 'sp'` 进度卡追加其后。
  - 若不显式改写中间场分支，连磋 20 场时每场之间 `450~600ms` 都会在舞台上闪出一整套「结算句 + `.sn-q` 台词卡 + 历练账单 + `[回放本战]` + `连磋进度`」随后被下一场清屏，违背 [v120-design-spec.md §4.4(3)](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L216-L217)「中间场走单行 `replaceKey:'sp'` 静默不叠卡，仅首尾场展示完整人物台词」的承诺。
  - 同时须确认：`resolveRoomAmbientQuote` 仅挂在 [engine.ts#L211-L234](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L211-L234) `enterNodeAndEmit`（移动/速行/传送），**绝不挂在 `formatRoomHeaderBlock` 或 `selectSceneTextView`**，以防 `roomHdrOf(nextState)` 在战后返场和 `LOOK` 时误刷进房闲言。
- **精确修订要求（Spec v1.1）**：
  - 在 Spec §4.4(3) 明确 `gameStore.ts` 中间场判定：`const isMidSpar = Boolean(nextSparRun && nextSparRun.done > 1 && nextSparRun.done < nextSparRun.target && !nextSparRun.gr);`——当 `isMidSpar === true` 时，战报照常完整归档至 `combatReplays`，但探索舞台跳过 `settlement` 与 `postRep`，仅展示 `[roomHdrOf(nextState), sparProgress('sp')]`（首场 `done === 1` 与终场/出师/手动停止场完整展示 `.sn-q` 收招语与 `[回放本战]`）；同时明确连磋中间场（`sr.current > 1`）在极速/自动托管期间跳过开战与战中主舞台 `.ct-q` 渲染（仍保留在回放数据中），杜绝 220ms 闪烁。

---

### `UX-P1-03` 战外 `DialogueTextVM.socialLead` 简单前置会导致归墟双身与王阿婆上下行「人格分裂 OOC」，且缺失纯查询与翻页契约

- **审阅维度**：战外三触点 · Anti-OOC 与零副作用架构
- **一手代码与 59 份对话实盘实证**：
  - 实盘扫描全仓 59 份对话，**`46/59` 份的 `start` 节点为多行逐拍翻页**，且关键故人 `start.lines[0]` 写死了初出茅庐新人寒暄：
    - `dlg_anping_mingxin`（无条件第 1 行）：`明心禅师合十微揖：「阿弥陀佛。施主步履轻健，正是初入江湖的年纪。」`
    - `dlg_anping_wang_apo`（无条件第 1 行）：`王阿婆停下扫帚笑眯眯打量你：「出门闯荡别着急，先打好底子最要紧。」`
    - `dlg_anping_mysterious_guest`（`realm_index >= 10` 第 2 行）：`「嗯？气息凝实了些许，倒有几分初露锋芒的意思。想听点镇外的旧事，还是试一试剑？」`
  - 若按 Spec §4.4 仅在正文首行「前置」`socialLead`，在 **Shot 8（归墟通关后返安平揭面）** 中，玩家点交谈会同时看到：
    - 上行（`socialLead`）：`黑衣神秘客：「归墟古坛一剑破执，你我无需再藏锋了。」`（或明心揭面）
    - 下行（原 `start` 句）：`「嗯？气息凝实了些许，倒有几分初露锋芒的意思。」` / `「正是初入江湖的年纪。」`
    形成赤裸裸的上下两行人格分裂！
  - **数据流与 React 渲染副作用隐患**：
    1. [formatter.ts#L345-L354](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts#L345-L354) `formatDialogueBlock` 将 `DialogueTextVM` 转为 `TextBlock(kind:'dialogue')`，[TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L144-L148) 只接收 `TextBlock`，并不直接读取 `DialogueTextVM`。
    2. [PureTextScrollStage.tsx#L110](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L110) 在 React 渲染期直接调用 `selectDialogueTextFrame(committedState, registry)`！若在 `selectDialogueTextFrame` 内写回 `b18 (heardFameOnce)` 或 `extensions._sr`，会直接引发 React 渲染期状态污染与回退失效。
- **精确修订要求（Spec v1.1）**：
  1. `selectDialogueTextFrame` 严格保持**纯只读查询（0 状态写入）**；`b18` 与 `b19 (aliasResolved)` 的写回统一放在 [engine.ts#L387-L398](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L387-L398) `TALK_NPC` 命令处理分支（且仅在进入 `start` 节点时记入本次对话缓存）。
  2. `formatDialogueBlock` 将 `vm.socialLead` 挂载至 `dialogue` 块的 `block.quote`（复用 `.sn-q` 样式，0 额外 CSS），并明确多行 `start` 翻页（`ADVANCE_DIALOGUE`）期间保留 `socialLead` 置顶不跳动。
  3. 对 `social_out_of_combat.yaml` `talk_open` 增加可选布尔 **`replaceOpeningLine?: boolean`**（默认 `false`）：仅针对上述 3~4 处纯风味新人开场白（`dlg_anping_mingxin / dlg_anping_wang_apo / dlg_anping_mysterious_guest / dlg_anping_old_angler`）在归墟揭面或高境回乡时替换原纯风味第 0 行，**100% 保留其余提示行与全部 `choices`**，根治上下行人格分裂。

---

### `UX-P1-04` 邪道暗榜（12 流派）与大后期护镖（`exp >= 120万`）活水池结构失衡

- **审阅维度**：第三层永不枯竭活水池 · 正邪路线体验对称性
- **一手数据与源码实证**：
  1. **邪道暗榜几乎吃不到轻敌放宽线**：[v120-design-spec.md §4.1(3)](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L160) 仅对 `isTransientFoe && tp === 'arrogant'` 放宽盲区至 `blindGap >= 3 || (blindGap >= 1 && apparentAge <= 24)`。实数 [Table B](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L84-L110)：正道 12 悬赏有 **`9/12`** 是 `tp = a (arrogant)`，而邪道 12 暗榜仅有 **`1/12`**（`e_chuxue 清风剑卫`）是 `tp = a`（其余 `8` 名为 `tp = p proud_polite`、`3` 名为 `tp = c`）。结果走魔道/暗榜路线的玩家在 5 环连缉中，轻敌->惊变爽感频率不到正道线的零头。
  2. **大后期（`exp >= 120万`）护镖活水干涸**：一手实查 `dlg_p2_shen_shaoyou` 对话条件——`p3_escort_tier_1..3` 分别在 `exp >= 15万 / 80万 / 120万` 后**从对话选项中彻底隐藏**！玩家破百万经验、进入 `r=43..49` 驻颜返璞巅峰期后，全驿道仅剩唯一一档护镖 `p3_escort_tier_4`（`沧溟总魁`，`r=42`, `tp=c cautious`），既因 `tp=c` 又因 `npcRealm=42 >= 36`（高眼界），**绝不会触发轻敌弧光**。玩家满级返璞后若想体验护镖扮猪吃虎，实际零可用目标。
- **精确修订要求（Spec v1.1）**：
  1. 将活水池放宽条件统一为 **`isTransientFoe && (tp === 'arrogant' || tp === 'proud_polite')`**，让邪道暗榜的 8 名正道傲气劲敌（如 `铁衣捕头 / 寒霜剑姬 / 镇关刀客 / 梅影女侠`）也能以「正道倨傲轻视魔道嫩脸/散客 -> 战中惊变认出魔星」的差异化语域，与正道线达成同等级爽感密度。
  2. 诚实校正 Spec 文案口径：写明 `exp >= 120万` 巅峰期的「轻敌打脸活水」主阵地为 **24 套动态悬赏（含 5 环连缉）**，`沧溟总魁 (r=42)` 承担的是「枭雄眼界硬核大镖对决 + 识破/敬畏大镖主威名」体验（避免误导测试和验收把 `沧溟总魁` 当作轻敌目标）。

---

### `UX-P1-05` 5 组写手规则所有权重叠（Valve 同分合并串味）+ Squad D 计数矛盾 + 缺 22 名宿跨组声线锚卡

- **审阅维度**：5 组写手并行创作规约 · 文学质量与声线统一
- **一手规格实证**：
  1. **Squad A 与 Squad B/C/D 规则所有权重叠**：[Table F](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L257-L263) 将「公共四幕 (`underestimate_* / ms_shock / disbelief_*`) + 5 类 `LEAP_*` + `fame_epiphany`」划给 Squad A，同时把「24 悬赏 5 环 + 4 护镖 + 遗言」划给 Squad D、「师徒/出师/正道道德」划给 Squad B、「八卦/赤莲师徒 + 良民护栏」划给 Squad C。由于 Valve 评分器在**最高分打平的规则间合并候选池**：
     - 若 Squad A 写出不带 `voice` 过滤的通用 `LEAP_*` 或 `underestimate_*` 规则，正派宗师、禅僧、儒生和黑道悍匪会在跃迁再震惊这一全游最高光时刻撞进同一份通用腔调，彻底抹平人物声线；
     - 若 Squad A 与 Squad D 同时给 `bounty` / `arrogant` 写同分 `underestimate_youth` 规则，两套语域混抽极易风格跳戏。
  2. **Squad D 计数自相矛盾**：[v120-design-spec.md §5](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L228) 写 Squad D 含「守碑雪豹 `v_beast` + **6** 枭雄名宿」，而 [Table F](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L263) 与 Table A 实为「`#13 守碑雪豹` + **5** 枭雄（`#06,#09,#16,#19,#20`）」，二者相差 1 人。
  3. **Squad S（战外）与 Squad B/C/D（战内）缺共享 22 名宿声线锚卡**：Squad S 负责全部 63 人（含 22 位名宿）的进房闲言与交谈首句，而 22 位名宿的战内台词分属 B/C/D 三组。若无统一锚卡，极易出现战外 `严紫电` 自称 `老夫`、战内自称 `严某`（Table A 锁为 `严某`），或战外 `白沉霜` 热情客套、战内冰冷惜字的割裂感。
- **精确修订要求（Spec v1.1）**：
  1. 冻结 **规则所有权与权重分层铁律**：Squad A 仅写 **`pri: -1` 的兜底公共四幕/跃迁/顿悟规则**（保障任何声线长尾零空洞）；Squad B / C / D 必须各自按独占 `voice` 列表认领本组声线的 `underestimate_* / ms_shock / disbelief_* / LEAP_* / fame_epiphany`（默认 `pri: 0`，自动自然压过 Squad A 兜底），实现零撞车、零声线漂移。
  2. 修正 Spec §5 Squad D 描述为「3 反派声线 + 守碑雪豹 `v_beast (#13)` + 5 枭雄名宿（`#06,#09,#16,#19,#20`）」。
  3. 在 Table A 或 Table F 附 22 行极简 **22 名宿声线锚卡**（每名 1 栏：`固定自称 + 语气关键词 + 禁词`，如 `#11 严紫电：严某 / 豪迈铿锵刀掌气 / 禁阴阳怪气`、`#12 白沉霜：我 / 清冷惜字如雪 / 禁热情啰嗦`），供 Squad S 与 B/C/D 严格共守。

---

### `UX-P1-06` `360px` 人物抽屉 `lookDesc` 尾缀易被全灰 `.ds` 吞没且超 55 字折为 3 行

- **审阅维度**：`360px` 窄屏视觉辨识与高度预算
- **一手数据与源码实证**：
  - 实测 `wuxia-world.ea7bf1057aa3.json` 63 名 NPC 的 `look_desc` 长度为 **`32 ~ 50` 汉字（均值 `39.1` 字**，如 `沈少游` 50 字、`周教头` 48 字、`柳三娘` / `黑风悍匪` 45 字）。
  - 查 [tokens.css#L207,L229](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L207)：`.qd-box` 在 `360px` 下净宽 `332px`，`.ds.npc-lk` 为 `12px var(--ink3)`，每行约 `27.6` 汉字。现有 45~50 字已是完整 2 行；再拼 `16` 字尾缀达 `61~66` 字会折成 **3 行**（增高 `+17px`，并非严格“零高度”）。
  - 更影响体验的是辨识度：[ContextQuickTextRow.tsx#L808](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L808) 用纯灰 `.ds`（`var(--ink3)`）整段渲染 `lookDesc`。老玩家早已习惯略过看熟的 `look_desc`，若直接硬拼成同一灰色字符串，极易根本注意不到末尾的「战前轻敌/敬服神态预告」。
- **精确修订要求（Spec v1.1）**：
  1. 将 `look_suffix` 字数上限从 `8~16` 字收紧为 **`8~14` 汉字**（尽量控制多数 NPC 保持 2 行不折 3 行）。
  2. 在 `NpcTextVM` 保留 `lookDesc` 不破坏既有测试的同时，可选加 `lookAttitude?: string`（或前端轻渲染 `lookDesc` 后的行内 `<span className="ms">` `var(--ink2)` 墨色提亮，依然处于同一个 `.npc-lk` 段落内，**0 新增 DOM 盒、0 额外边距**），让战前神态预告一眼可辨。
  3. 明确 `bounty_target_*` 在房间抽屉同样享有 `look_suffix`（其原 `look_desc` 仅 20 余字，天然单行，叠加轻敌神态预告对活水池战前爽感增益极大）。

---

## 四、P2 体验打磨建议（非阻断，建议顺手纳入 Spec v1.1）

1. **`UX-P2-01`（进房日常闲言防客栈休息循环复读）**：实盘核实 `balance.clock.walk_step_sec = 15`，常规赶路 `300s` 冷却等于 20 步（天然静默率 `>= 90%`）；但在客栈休息一次会推进 `300s`，若玩家休整完即刻切回大堂/集市，纯靠 `300s` 冷却会每次必出闲言。建议日常无新事迹分支叠加确定性 20% 门控（`mix32(hubHash ^ Math.floor(virtualTimeSec / 300)) % 5 === 0`），新事迹仍 100% 必出 1 次，数学级锁死日常静默率 `>= 80%`。
2. **`UX-P2-02`（`bty:r_zhemei` 采花贼三态性别守卫）**：Table B `#06 r_zhemei`（采花贼 · 淫邪浪子）的专属/规则台词必须严格加 `gender` 守卫（绝不对男/`隐` 玩家或高龄显老玩家说出轻佻调戏词，且恪守传统武侠尺度）。
3. **`UX-P2-03`（Shot 4 验收口径与单标量 `leap` 对齐）**：[v120-design-spec.md §7.2 Shot 4](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md#L270) 写「命中 `LEAP_REALM_TOP + LEAP_ROLE_FLIP + LEAP_CROSS_SECT`」，因 `NpcSocialContext.leap` 为单标量，建议精确写为「开战命中 `LEAP_REALM_TOP`（或合并 `lostBefore` 昔败雪耻语境）+ 战中亮出他派绝招命中 `LEAP_CROSS_SECT`」，使两拍验证与状态机契约 100% 严丝合缝。

---

## 五、Spec v1.1 R2 复审逐项核验闭环表（14/14 全部验真关闭）

对照 [v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（Spec v1.1）、[v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md)（Tables A–H）与 [v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md) 逐行复核，并经脚本校验 Table A（63 静态 NPC）与 Table B（24 悬赏流派）声线计数与 Table E.1 逐项零误差、零冒号 ID、三文档 `BOM=False, CR=0, Emoji=0`：

- [x] `UX-P0-01`：**已闭环**——Spec v1.1 §4.1(5) 改为 `social.ts` 独立纯人物名词回退表（按 `topDeedBit` + 兵种选字 `百炼{剑/刀/杖/鞭}主` + 抗卸装 `playerTrueRealm`，复用 `forge.ts` 码点禁词，不带 `那位` 前缀，兜底 `神秘高人`）；`{fameName}` 句干禁前缀 `那位/这位`，Table H.2 `Red-14` 机检零病句零叠词。
- [x] `UX-P0-02`：**已闭环**——Spec v1.1 §4.1(2) 修正为 `isVisuallyAgeless = apparentAge <= 34 && (p.age - apparentAge >= 12)`，年少宗师（`age=20, r=49`）归入 `sense_unfathomable`；Layer 3A 扩至 15 画像补入 `P15_young_prodigy`、`Red-04` 显式加锁。
- [x] `UX-P0-03`：**已闭环**——Table E.1 `v_zen_monk -> monk`；Table E.2 新增 `taoist`（仅玄真观 4 人）与 `senior`（`S3/S4` 对 `elder` 非压制态自动切用），`formal/peer × ageless` 修正为男女对等 `高人 / 高手`；8 名良民（含 `钱掌柜 / 柳三娘` 并入 `v_scholar_gentle (formal)`）全阶段锁 `R9_CIVILIAN_DUEL`；`陆小胖` 移入 `v_jianghu_ranger (peer)`，与 `采花贼 / 独行鼠` 物理切割。
- [x] `UX-P0-04`：**已闭环**——Spec v1.1 §4.4 彻底清除 `--t1 / --t2`，冻结真实变量 `--ink / --ink2 / --ink3 / --ln / --bd / --bg2 / --bgp / --acc / --rt4` 及 Wave 1 变量完备单测；`.ct-q` 增 `1px solid var(--ln)`（古屏 `var(--bd)`）防 `1.08:1` 暗底粘连；`.sn-q` 显式锁 `color: var(--ink)` 与统一字号（覆盖 `.is-combat .i-sn` `12px/--ink3` 及 `.is-room-header` `17..21px`），三主题正文 `9.82~13.43:1`、说话人 `5.68~6.59:1`；三类块内插槽顺序全部冻结。
- [x] `UX-P0-05`：**已闭环**——仓内新增 Table H 100% 自包含固化 10 级 `rel`、16 项 `when` 枚举与 `Red-01..15` / `G01..10`；统一称 6 槽位白名单（零残留 `4+1`）；Table A 补 `ref_title` 防弟子直呼掌门名讳；锁定 `『{skill}』`、`{addr}` 禁前接修饰、`pose` `3~5` 字及防叠词；Table E.1 补全 `v_scholar_gentle (shock, bow)` 与 `v_grandmaster (fierce)`。
- [x] `UX-P1-01`：**已闭环**——Spec v1.1 §4.1(4) 固化 `deriveSkillSectCode` 前缀表、`LEAP_CROSS_SECT` 增 `curSect !== npcSectCode`、低眼界旧识跃迁延迟至战中首击 `S1/S2`、战后 `recordCombatMemoryInPlace` 全量同步当场观测位守住 `Red-11`。
- [x] `UX-P1-02`：**已闭环**——Spec v1.1 §4.4(4) 冻结 `isMidSpar` 门控隐藏连磋中间场舞台 `settlement / postRep / .ct-q` 仅留单行 `'sp'`（回放照常完整归档）；`resolveRoomAmbientQuote` 严锁仅挂 `enterNodeAndEmit`。
- [x] `UX-P1-03`：**已闭环**——Spec v1.1 §4.2(4) 冻结严格 CQRS：`selectDialogueTextFrame` 100% 纯只读，`talk_open` 仅在 `engine.ts TALK_NPC` 写 `_sr/_br` 并暂存 `extensions._dq`（`WXM1` 剥离）经 `formatDialogueBlock` 映射 `TextBlock.quote` 跨翻页保留，并支持 4 处安平 `replaceOpeningLine` 消除上下行人格分裂。
- [x] `UX-P1-04`：**已闭环**——Spec v1.1 §4.1(3) 活水池放宽线对称覆盖 `isTransientFoe && (tp === 'arrogant' || tp === 'proud_polite')`（正邪各 9/12 流派对等），并诚实对齐 `exp >= 120万` 仅剩 `沧溟总魁 (c)` 的后期护镖口径。
- [x] `UX-P1-05`：**已闭环**——Spec v1.1 §5 与 Table F 锁定 Squad A（`pri: -1` 兜底）vs Squad B/C/D（按独占 `voice` 认领 `pri: 0`）防 Valve 同分串味；修正 §5 Squad D 为「5 枭雄 + 1 雪豹」；Table E.4 补齐 22 名宿跨组声线锚卡。
- [x] `UX-P1-06`：**已闭环**——Spec v1.1 §4.2(4) & §4.4(2) 将 `lookAttitude` 收紧为 `8~14` 汉字，以行内 `<span className="ms">`（`--ink2` 轻提亮，0 新盒 0 边距）呈现并明确覆盖 `bounty_target_*`。
- [x] `UX-P2-01..03`：**已全部吸纳**——进房日常闲言叠加确定性 20% 门控锁死静默率 `>= 80%`、Table B 增 `bty_r_zhemei` 性别与年龄守卫、§7.2 Shot 4 精确对齐单标量 `leap` 两拍验收。

---

**R2 复审最终签字**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**（冻结 Spec v1.1，放行启动 Wave 0）
