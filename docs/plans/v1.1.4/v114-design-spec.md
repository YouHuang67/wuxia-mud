# `wuxia-mud` `v1.1.4` 冻结候选设计规范书（Spec v1.1：去数值化沉浸武侠叙事 × 打击爽感阶梯 × 全端审美观感重构）

- **文档状态**：**冻结候选版 Spec v1.1（已完成 Phase 2 R1 双路独立交叉 CR 全部 `1×P0 + 8×P1 + 7×P2 = 16` 项缺陷逐条闭环修订；提交 `v114-cr-aesthetic` 与 `v114-cr-eng` Round 2 复审，双签 `PASS` 后正式冻结，严格等待 `v1.1.3` 上线打标后切分支实施）**
- **制定总控**：`v114-pm-aesthetic`（专职需求对齐、审美观感与爽感控度总控；规划期严格 `0` 改动产品源码/YAML/测试/`workspace/`，**零干扰正在推进的 `v1.1.3`**）
- **版本基线与承接顺位**：
  - 当前参考基线：`v1.1.2` `main @ a0724cd`（`code_gzip9 = 183,966 B < 184,320 B`，`world_gzip9 = 109,726 B <= 262,144 B`，`anping-demo.bundle.json` SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` 绝对冻结）；
  - 承接顺位：`v1.1.3` 优先合入 `main` 并打标；随后 `v1.1.4` 基于 `v1.1.3` tag 切出特性分支 `feat/v1.1.4-immersive-wuxia-prose-and-aesthetics`，**以 `v1.1.3` 正式打标态实测 `code_gzip9`（记为 `B_113 <= 184,120 B`）为 `0` 点重新起算包体预算**，严禁重复计账 `v1.1.3` 已收割瘦身。
- **上游三轨调研、台账与 R1 独立 CR 报告**：
  - 总控台账：[v114-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md)
  - 调研三轨：[research-combat-immersive-prose.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-combat-immersive-prose.md)（`#1067`）、[research-outcombat-aesthetic-harmony.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-outcombat-aesthetic-harmony.md)（`#1068`）、[research-wuxia-feedback-craft.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/research-wuxia-feedback-craft.md)（`#1075`）
  - R1 独立交叉 CR：[spec-cr-aesthetic.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/spec-cr-aesthetic.md)（`#1085`，`P0=0, P1=4, P2=4`）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/spec-cr-eng.md)（`#1086`，`P0=1, P1=4, P2=3`）
- **合规声明**：纯文本 Markdown（UTF-8 无 BOM + LF），`0` Emoji，`0` 第三方 IP 禁词，`0` 历史停用术语，`0` 图形/图标库依赖。

---

## 一、R1 交叉 CR 全量闭环索引（`1×P0 + 8×P1 + 7×P2`）与六条审美铁律

### 1.1 Spec v1.0 -> v1.1 缺陷闭环总表

| 缺陷 ID | 级别 | 症结摘要 | Spec v1.1 唯一闭环方案 | 落地章节 |
| :--- | :---: | :--- | :--- | :---: |
| **`V114-SPEC-ENG-P0-01`** | **P0** | Terser 实测 v1.0 `code_gzip9` 净增 `+1,860~+2,180 B` 穿顶 | 全量吸纳 7 项实测减重杠杆（`skill_styles` 37 门下沉 YAML `-315 B`、正则切分 `summaryText` `-184 B`、丹药复用 `outcome.narrations[0]` `-140 B`、11 短键分组结构 `-200~-240 B`、`anping-demo` 复用 `reg.realms` `-240 B`、CSS 删死类并合并古屏选择器至 `<= 4,370 B`、合并发块函数）+ Wave 1/2 必做 `OPT-114-01..06` 等价去重池 + 每批 `build:pwa` `gz9` 实测回退硬门禁与 P2 降级预案 | `§3.1`, `§4.2`, `§5.1`, `§6.1` |
| **`CR-AES-P1-01`** | **P1** | 招架 `_armed` 过宽与「虎口发麻」穿帮；多段 `{unit}` 致拳掌变「爪」；中文数词漏 `1→一` 且用 `二` 非 `两` | `_armed` 收紧为**攻防双方均持硬兵刃**（排除空手与鞭）；`parry_heavy[0]` 改「腕臂发麻」；多段 `{unit}` 优先按 `weapon_type`（`剑/刀/杖/鞭`）+ 空手 `internal→掌`/其余`→招`；中文数词锁 `['', '一', '两', '三', '四', '五', '六']` | `§3.2`, `§4.2.4-5` |
| **`CR-AES-P1-02`** | **P1** | 战报回放页仍 `17px` 致 5 段绝招飙至 6 行；最长 41 字 `cast_prose` 舞台破 4 行 | 将 `15px / 1.62 / --ink` 上提至 `.tbk.i-ct`（同步覆盖回放页与实时舞台），回放卡内边距收至 `8px 10px`（`298px = 19.87` 字/行）；`SEAM-114-02` 收紧至 **`<= 19` 字当量**；`multi_*` 精炼至 `14~19` 字，双端恒定 `<= 4` 行 | `§2.1`, `§3.2`, `§4.2.4`, `§5.1` |
| **`CR-AES-P1-03`** | **P1** | 零开关方案 A 漏补 `combat_help` 精确血内与 `.vs-bar` 内伤封顶暗区；探索顶栏轻伤直跳朱砂且内息阈值矛盾 | 坚守零开关方案 A；在 `combat_help` 顶部补 1 行精确体魄速览（`气血 cur/max（全盛 full） · 内力 cur/max`）；`.vs-bar` 增纯 CSS `.vs-cap` 内伤封顶暗区（0 文字）；探索顶栏锁死 `p.maxfp > 0 && p.fp * 5 < p.maxfp * 4`（`<80%`）附内息词，伤态按松青/古金/朱砂/反白红四阶平滑过渡 | `§1.2`, `§5.1`, `§5.3`, `§5.4` |
| **`CR-AES-P1-04`** | **P1** | 漏写 0 段架势/定身跳过规范；缺回内/解毒丹；`hpAfter<=0` 未短路；`fx` 词尾落位未定；4 处同拍碰撞 | 补齐 `emitPostureTurn`（15 招 0 段架势/减益）与 `emitStunTurn`；丹药全复用 `outcome.narrations[0]`；`hpAfter<=0` 短路输出终结句；`fx` 5 词尾按 Priority 3/4 入 `stamps` 队列；`poison_tick` 去寒毒特化、危急拐点对齐 `prevTier<8 && nextTier>=8`、`self_critical[0]` 改「势若风中残烛」、`same_tier_hit.mid[1]` 改「痛哼微退，急整门户」、吸气脱危停于单行 | `§3.2`, `§4.2.4-7` |
| **`V114-SPEC-ENG-P1-01`** | **P1** | 全仓 `55` 份单测实为 `22` 份必迁（含 `v103`/`v104`/`v110`/`v111`/`v112`/`storage-and-shell`/`v101` 及漏标行号） | 精确更新为 `22` 份必迁单测表（引擎 `9` + 前端 `13`）与 `33` 份 `0` 改动清单（含 `prng-hash-formulas`、`v102`、`v106(引擎)`、`cli-golden-replay`）；保留 `基础N`、`满血上限`、`切磋点到为止`、第 4 章 `÷20` 与第 5 章 `越级破防` 子句最小化无谓破坏；定身免疫保留 `[回稳]` 印章 | `§4.2.6`, `§5.4`, `§6.3` |
| **`V114-SPEC-ENG-P1-02`** | **P1** | `cli.ts:L482` 与返回结构断层；`multi_*` 缺模板替换与 Schema 校验；丹药缺分支；`anping-demo` 兜底与 `hpAfter<=0` 未冻；`effects.ts` 漏 `L598` | `cli.ts` 补 `'combat_prose' in record` 并升级返回 `{ uiGuide?, combatProse? }` + 补 `content-schema` 单测；统一 `tpl(s, m)` 支持全部占位符并在 `schemas.ts` 校验白名单 + `!/\d/` + `ts` 键 `'0'..'10'`；丹药复用 `outcome.narrations[0]`；冻结 `anping-demo` 全字段复用 `reg.realms` 零空段兜底表；同步改 `effects.ts:L598 & L658` | `§3.1`, `§4.2.2`, `§4.2.8`, `§4.3.3` |
| **`V114-SPEC-ENG-P1-03`** | **P1** | `state-utils.ts` 漏出 W1 白名单；`buildEnergyPlusCycle` 越界 `-1`；CLI 无 `beats` 块丢 `[stamp]`；`TextSpanButton` 缺 `severity` 空引用 | `state-utils.ts` 纳入 W1 白名单扩 `actorSide`；`buildEnergyPlusCycle` 先 `clampInt` 且兼容 `SET_MP_PLUS`、人物页直接复用；CLI `renderer.ts` 抽 `renderSpanTxt` 同时覆盖 `L50` 与 `L88`；`TextSpanButton` 写 `(span.meta?.severity ?? 'info')[0]` 并保印章间距 | `§4.1`, `§4.3.1`, `§4.3.4`, `§5.2`, `§6.2` |
| **`V114-SPEC-ENG-P1-04`** | **P1** | 与 `v1.1.3` 实仓 `combat.ts` 143 行改动存在 3 处重叠接缝 | 显式锁死 3 条防回归铁律：① 回合末毒发严禁删 `addTrackedDamage(c, actualPoison, false)`；② 外层采集 `hpBefore` 严禁触碰 `resolveSingleStrikeCore` 记账/RNG；③ 以 `v1.1.3` 正式打标 `dist-pwa` `code_gzip9` 重置 0 点 | `§4.2.9`, `§6.1` |
| **`CR-AES-P2-01..04`** + **`V114-SPEC-ENG-P2-01..03`** | **P2** | `700` 字重与古屏虚底线；37 门流派精校；消耗品去重正则缺句号前瞻；`combat_help` 遗漏词/`加力·半力`/终局 `fcn`；词表轻度重叠；我卡防双伤势词重复；双毒发极性；`OPT-TOPBAR-TICK` 真实 `+110~+145 B` | **全部 7 项 P2 一并吸纳闭环**：`.span-accent`/`.span-damage` 升 `700` 且 `[data-theme="terminal"] .i-ct .span-accent { border-bottom: 1px dotted var(--acc); }`；37 门 `ss` 表精校直落 YAML；消耗品正则改 `/（\+[^）]+）(?=。?$)/`；抽取共享 `formatActiveMoveMeta`、补 `长按收力`/`加力·半力`/终局 `fcn`；替换 3 处轻度意象重叠且 `multi_all_hit` 通适 2~6 段；我方非危急卡左标仅写 `气血` 防双伤势词；双毒发拆 2 块显式写 `actorSide`；全部 6 类 `combat_turn` 写 `actorSide`；更新 `OPT-TOPBAR-TICK` 真实成本 `+110~+145 B` | `§3.2`, `§4.2`, `§5.1-5.4`, `§6.1` |

### 1.2 六条不可逾越铁律与核心架构裁决（`LAW-114-01..06` & `DEC-114-01..09`）

1. **`LAW-114-01`（去出戏数值，战斗纯文字单路径）**：实时舞台与战报回放 100% 清除逐击算式、残血分数、耗内点数、`自动加力 +N`、`└ ` 与 `→`，坚决否决双轨战报开关。
2. **`LAW-114-02`（关键文字差异化突出，东方克制审美）**：0 新色值、三主题 × 双底色 WCAG AA 实算全 `>= 5.38:1`；扩 `parry` + `stamp` 两枚举；单拍彩色文字锚点 `<= 2` 处 + 印章 `<= 2` 枚；`.span-accent`/`.span-damage` 升 `700` 字重；古屏 `.i-ct .span-accent` 用虚底线防与可点击链接混淆。
3. **`LAW-114-03`（细节微增，双端 `360×780` 控密）**：`.tbk.i-ct` 全端统一 `15px / 1.62 / --ink`，回放卡 `padding: 8px 10px`（`298px = 19.87` 字/行）；普通单招 `2~3` 行、多段绝招硬顶 **`<= 4` 行**、吸气/服药/毒发 `1.5~2` 行；Beat 3 单行硬锁 `<= 19` 汉字当量。
4. **`LAW-114-04`（战内纯意境 × 战外雅致明晰，决策零盲区）**：
   - **战斗顶部双卡**：默认 100% 纯意境（0 裸血内分数、0 `pv%`、0 `(满X)`），附纯 CSS 内伤封顶暗区 `.vs-cap`；
   - **战中精确查数出口（闭环零开关方案 A）**：点击顶栏「说明」抽屉（`combat_help`）首行即见精确体魄速览（`当前体魄：气血 cur/max（全盛 full） · 内力 cur/max`），一触即查、收起即归纯粹意境；
   - **底部指令甲板**：保留 `11px` 战术代价短标（`70内·自定1合` / 禁用 `内力0/20` / `冷2合`），同区加力钮统一 `加力·收力 / 半力 / 三分 / 七分 / 全力`；
   - **探索顶栏**：满血且无内伤态松青 `气血充盈`（`p.maxfp > 0 && p.fp * 5 < p.maxfp * 4` 即内力 `< 80%` 时轻附内息词），伤态平滑走 `61~99%` 古金 / `40~60%` 或内伤朱砂 / `< 40%` 反白红 `[危急]`；
   - **显数偏好开关（`DEC-114-05`）**：**主线锁定零开关极净方案 A**（0 新增设置项、0 改 `UiPreferences`）；预留唯一用户确认点 **`OPT-TOPBAR-TICK`**（随 `v1.1.3` 发版汇报附问用户，若勾选则 Wave 2 插入，真实成本 `+110 ~ +145 B` 仍受 `< 184,320 B` 硬约束）。
5. **`LAW-114-05`（零图形、WCAG AA、奥卡姆剃刀与包体零穿顶）**：`check-zero-graphics = 0`、`check-cleanroom = 0`、`zod_leaks = 0`、`anping-demo.bundle.json` 严格 `0` diff、`SaveEnvelope v1` / `WXM1` 100% 兼容、PRNG 与 `786+` 场平衡 `0` 漂移、**`code_gzip9 <= 184,120 B < 184,320 B`（以 `v1.1.3` 终版实测为基准，每批必跑 `build:pwa` `gz9` 验真）**。
6. **`LAW-114-06`（去数不丢爽感：5 档相对体感 × 跨档不复读跃迁 × 6 大拐点 × 防堆砌三槽互斥）**：杜绝“打棉花”与“写小作文”两个极端。

---

## 二、供用户直览：核心场景 1:1「改造前 vs 改造后」审美与爽感对照样稿（v1.1 校准）

> 全部样稿按 `360×780` 实时舞台（`318px = 21.2` 字/行）与战报回放卡（`298px = 19.87` 字/行）双端 `15px / 1.62` 精确验算，正文零 Emoji、零多余符号。

### 2.1 真机实拍图 1:1 复原：白沉霜之战（招架 + 5 段「寒梅点星」+ 绝境吸气 + 残血反击）

1. **截图第 1 拍（你施「寒梅剑法」，白沉霜持剑招架 · 轻余震，正文 3 行）**：
   - 改造前：`【你 → 白沉霜】寒梅剑法` / `...将你锋芒尽数封在三尺之外。` / `└ 白沉霜：招架卸力，仍受余震：气血 -17` / `（剩 150/2200 · 自动加力 +1）`
   - 改造后（双方皆持硬兵刃命中 `_armed` 池）：
     ```text
     你 · 寒梅剑法                                            [左松青竖线 · 轻眉标]
     你剑走偏锋，青钢长剑如寒星破雪疾袭白沉霜胸口！白沉霜剑花急卷如风雪护身，将你锋芒尽数封在三尺之外。
     {淡青:招架卸力}——金铁微鸣，兵锋顺势荡偏。 {朱砂印章:敌垂危}
     ```
   - *（对照：高加力沉劲硬架 `>1.5%` 余震——持硬兵刃互磕出 `{淡青:招架卸力}——兵锋巨震，虎口发麻震退半步。`，任一方空手则走通用池出 `{淡青:招架卸力}——硬架吃力，腕臂发麻震退半步。`，绝不穿帮！）*
2. **截图第 2 拍（白沉霜 5 段「寒梅点星」，我方由 `36%` 跌至 `7%`，8 行精炼至双端严格 `4` 行！）**：
   - 改造前：`【白沉霜 → 你】绝招·寒梅剑法「寒梅点星」（5段）` + 5 击 `(-80)(-75)...` + `└ 【你】受创：连中 5/5 招，气血 -418（你剩 108/1464 · 敌耗内 350 · 敌自定身 1 合）`
   - 改造后（Beat 2 `35+17=52` 字在 `298px` 回放卡严格 `3` 行；Beat 3 `17.9 <= 19` 字当量严格 `1` 行 -> **双端严格 `4` 行**）：
     ```text
     白沉霜 · 寒梅剑法                                        [左朱砂竖线 · 轻眉标]
     白沉霜催动剑意，手中寒玉细剑使出{古金加粗:「寒梅点星」}，漫天寒芒连环疾刺你右腿！五剑疾贯腰肋、右腿，令你避无可避。
     {朱砂加粗:五剑尽中 · 透骨剧痛} {朱砂印章:命悬一线} {古金印章:敌滞一合}
     ```
3. **高燃续拍（吸气脱危 `7% → 24%` → 残血反击破防，双端严格 `1.5` 行 / `3` 行）**：
   - 吸气脱危（触发 `rally_breath`，`prevTier 9 → nextTier 7`，单行止步无语病）：
     `{松青加粗:吸气平复}——真气回流，绝境重稳阵脚。`
   - 残血反击（触发 `counter_surge` + 双印章自动取逗号后半句，Beat 3 仅 `18.6 <= 19` 字当量，严格 1 行）：
     ```text
     你 · 寒梅剑法                                            [左松青竖线 · 轻眉标]
     你剑指如冰，青钢长剑施出{古金加粗:「寒锋侵脉」}，凛冽剑气直侵白沉霜胸口！
     {古金加粗:重创透劲}——一举反守为攻 {朱砂印章:敌垂危} {古金印章:迟缓}
     ```
4. **同档连刮不复读 vs 重击跨档 + 内伤（各 `3` 行）**：
   - 同档第 2 剑（`74% → 69%`，绝不复读「创口淌血」，亦不撞 `generic[3]`）：`{古金加粗:入肉吃痛}——痛哼微退，急整门户。`
   - 跨档重创 + 内伤（`54% → 35%`）：`{古金加粗:重创透劲}——{朱砂加粗:鲜血淋漓，身形摇晃}。 {古金印章:内伤}`
   - 终结一击（`hpAfter <= 0` 短路）：`{朱砂加粗:一击倾颓}——颓然委地，再无还手之力。`

### 2.2 战斗顶栏双卡、战斗「说明」体魄速览、探索顶栏与战外对照

- **战斗顶部双卡（非危急态左标仅 `气血` 防双伤势词，内伤右端纯 CSS `.vs-cap` 暗区）**：
  - 非危急有内伤：`[我] 你 炉火纯青 | 创口淌血` / `气血 [■■■■■■■░░░▓▓▓]`（右端暗区直示内伤封顶线）+ `[内伤]` / `内力 · 内息充盈 [■■■■■■■■■■]`；
  - 危急态：`[我] 你 炉火纯青 | [气血危急]` / `气血 · 伤重垂危 [■░░░░░░░░░]`；
  - **点击顶栏「说明」（`combat_help`）首行**：`当前体魄：气血 920/1200（全盛 1464） · 内力 3753/4103`（随时一触查精确数，收起即归纯粹意境！）。
- **探索顶栏**：满血满内松青 `气血充盈`（内力 `< 80%` 轻附 `· 内息半耗`）；`61~99%` 轻伤古金 `创口淌血`；`40~60%` 或内伤朱砂 `衣衫染血 [内伤]`；`< 40%` 反白红 `[危急] 鲜血淋漓 [内伤]`。
- **武学页 & 加力 & 战后结算**：
  - 武学：`装后：有效修为 140(+50) · 攻守兼备（招势 110）` / `绝招·云水连环剑  120级领悟 · 耗内65 · 调息3合 · 收招微滞`；
  - 加力：战中钮 `加力·收力 / 半力 / 三分 / 七分 / 全力`；休整 `加力 · 三分力（每招耗内 15） [ 收力 | 三分力 | 七分力 | 全力 ]`；人物 `内力 真气犹丰（1650/2200） · 运劲：三分力`；
  - 战后结算：`切磋点到为止，双方收招抱拳，你略胜【白沉霜】一筹，气血内息如常复原。` + 换行历练与武功进度（正则原位高亮 `{古金加粗:突破 191 级！}`）。

---

## 三、紧凑外置数据 Schema 与 100% 精校 YAML 词库（`packages/content-schema` + `content/packs`）

### 3.1 `CombatProseBankDef` 紧凑 11 键 Schema（`V114-SPEC-ENG-P0-01` Lever 1 & 4 + `P1-02` + `P2-02`）

为彻底消除 34 个长 `snake_case` 属性名在 Terser 中无法混淆导致的 `+288 B` 体积膨胀，将 `CombatProseBankDef` 收束为 **11 个短顶层键 + 定长有序分组数组**（含 37 门 `skill_styles` 精校表 `ss`）：

```ts
export interface CombatProseBankDef {
  /** 5 档我攻相对烈度标签 [0..4] */
  rl: [string, string, string, string, string];
  /** 5 档敌攻相对烈度标签 [0..4] */
  rls: [string, string, string, string, string];
  /** 同档微动 3 池：[0]=light, [1]=mid, [2]=heavy */
  st: [string[], string[], string[]];
  /** 伤势跨档跃迁（仅允许键 '0'..'10'，未配置档位直取 realms.yaml external_desc） */
  ts: Record<string, string>;
  /** 招架余震 4 池：[0]=light, [1]=light_armed, [2]=heavy, [3]=heavy_armed */
  p: [string[], string[], string[], string[]];
  /** 闪避 2 池：[0]=self, [1]=enemy */
  d: [string[], string[]];
  /** 多段收束 5 池（14~19 字）：[0]=all_hit, [1]=most_hit, [2]=mixed, [3]=all_parry, [4]=all_dodge */
  m: [string[], string[], string[], string[], string[]];
  /** 6 大无状态拐点：[0]=upper_hand, [1]=enemy_critical, [2]=self_critical, [3]=rally_breath, [4]=counter_surge, [5]=break_stance */
  pv: [string[], string[], string[], string[], string[], string[]];
  /** 杂项与印章短语：[0]=internal_hit[], [1]=poison_tick[], [2]=inhale_steady[], [3]=lifesteal, [4]=guiyuan, [5]=handu, [6]=fp_drain, [7]=self_burn */
  fx: [string[], string[], string[], string, string, string, string, string];
  /** 5 档内息意境词 [气海枯竭, 真气微弱, 内息半耗, 真气犹丰, 内息充盈] */
  ft: [string, string, string, string, string];
  /** 37 门非基础战斗/轻/内功流派特长精校表（skill_id -> 特长词，0 硬编码进 JS） */
  ss?: Record<string, string>;
}
```

- **编译管线闭环（[packages/content-schema/src/{types,schemas,cli}.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L475-L655)）**：
  1. `types.ts`：`PackPatchesFile` 与 `ContentBundle` 平级新增 `combat_prose?: CombatProseBankDef`；
  2. `cli.ts:L482` 补丁识别补入 `|| 'combat_prose' in record`；`applyPendingPatchesInPlace`（`L599-655`）升级返回 `{ uiGuide?: string; combatProse?: CombatProseBankDef }`；`draftWithoutHash` 条件展开 `...(combatProse !== undefined ? { combat_prose: combatProse } : {})`，确保 **`anping-demo.bundle.json` 严禁含 `combat_prose` 键、SHA-256 严格 `0` diff 且 `zod_leaks = 0`**；
  3. `schemas.ts` 静态门禁（仅编译/lint 期运行，0 进浏览器）：校验全部字符串非空、**严禁任何阿拉伯数字 `!/\d/.test(s)`**、`0` Emoji、`ts` 键仅允许 `'0'..'10'`、`m[0..4]` 占位符严格白名单 `{count}|{landed}|{unit}|{parts}|{target}`（非法占位符报 `L1_PROSE_TEMPLATE_INVALID`）、`ss` 键必须命中有效非基础 `skill_id`；
  4. 在 [packages/content-schema/tests/v111-schema-patches-and-guards.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts#L108-L165) 补测 `anping-demo` 严格不含 `combat_prose` 及多 pack 确定性覆写。

### 3.2 `content/packs/anping_town/patches.yaml` 完整精校词库（已闭环全部 CR-AES 修订）

以下原创词库直接落入 [content/packs/anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml)（`world_gzip9` 总增量约 **`+2.4 KiB`**，总计 `<= 112,500 B << 262,144 B`）：

```yaml
combat_prose:
  rl: [轻掠未深, 入肉吃痛, 重创透劲, 透骨剧震, 一击倾颓]
  rls: [微擦略痛, 受创吃痛, 重创难支, 透骨剧痛, 险象环生]
  st:
    - [衣角微震，步势略沉, 再添浅创，眉峰微锁, 身形微晃，下盘尚稳]
    - [旧伤未平又添新痛，呼吸一促, 痛哼微退，急整门户, 再受实劲，下盘微沉]
    - [身躯剧震，险些失衡, 痛哼连退，气血翻涌, 连遭重手，守势大乱]
  ts:
    "2": 皮肉见红，步履微滞
    "4": 创口淌血，步法渐沉
    "5": 衣襟染红，气息渐乱
    "6": 鲜血淋漓，身形摇晃
    "8": 浑身浴血，摇摇欲坠
    "9": 伤重垂危，难支数合
  p:
    - [来势荡偏，余劲悄然卸去, 门户严整，仅震得腕口微麻, 巧劲斜引，来势尽数化开]
    - [金铁微鸣，兵锋顺势荡偏, 兵刃轻磕，顺势化开来劲]
    - [硬架吃力，腕臂发麻震退半步, 沉劲透臂，双臂酸麻气血微浮, 勉力格挡，连退两步稳住架势]
    - [兵锋巨震，虎口发麻震退半步, 金铁闷响，双臂酸麻连退两步]
  d:
    - [劲风擦袖落空，毫发未损, 身随影动，已蓄还击之势, 劲风掠肩而过，步履轻稳]
    - [来势落向空处，未伤分毫, 一招落空，敌趁势拉开半步, 身形一晃，险险避过要害]
  m:
    - ["{count}{unit}疾贯{parts}，令{target}避无可避。", "{count}{unit}首尾相衔，连击{parts}。", "{count}{unit}接踵疾落，尽中{parts}。"]
    - ["{target}拆解难全，{parts}连中{landed}{unit}。", "{count}{unit}急袭，{parts}仍中{landed}{unit}。"]
    - ["{target}连架带闪，仅{parts}中了{landed}{unit}。", "攻防瞬息，{target}仅{parts}挨了{landed}{unit}。"]
    - ["{target}门户严密，将{count}{unit}尽数架住。", "格挡声连作，{target}沉腕接下{count}{unit}。"]
    - ["{target}连错数步，{count}{unit}尽数落空。", "步法连变，{target}将{count}{unit}全数闪过。"]
  pv:
    - [攻守易势，你已占得上风, 敌势渐衰，战局尽入掌控]
    - [敌已摇摇欲坠，胜机在握, 强弩之末，再进一招可胜]
    - [气血大损，势若风中残烛, 眼前微暗，须急谋脱险之法]
    - [真气回流，绝境重稳阵脚, 险夺一线生机，气脉复顺]
    - [残血反扑，一举反守为攻, 绝地反击，气势骤然大振]
    - [趁隙锁死气机，敌势顿断, 一击破其门户，抢得良机]
  fx:
    - [暗劲透脉，经络隐隐作痛, 真气震伤腑脏，已留内伤]
    - [余毒攻心，经脉一阵刺痛, 毒气发作，气血再损一分]
    - [沉息吐纳，外伤略缓，气息渐稳, 运劲归元，创口止血，步履复沉]
    - 借势回气
    - 归元滋息
    - 寒毒入脉
    - 震散敌息
    - 燃脉自损
  ft: [气海枯竭, 真气微弱, 内息半耗, 真气犹丰, 内息充盈]
  ss:
    skill_qingfeng_sword: 轻快利落
    skill_xuanzhen_liangyi_sword: 攻守兼备
    skill_xuanzhen_qingshuang_blade: 稳重均衡
    skill_bagua_kaishan_blade: 刚猛重劈
    skill_lingxue_chuxue_sword: 轻快利落
    skill_lingxue_hanmei_sword: 迅捷凌厉
    skill_huajian_qingliu_blade: 轻快利落
    skill_huajian_liuxia_whip: 灵动重创
    skill_chilian_jifeng_staff: 重势善架
    skill_xuanying_duanchao_blade: 疾猛重创
    skill_xiaoyao_jinglan_blade: 疾猛重创
    skill_wuguan_changquan: 劲力稳健
    skill_xuanzhen_liangyi_fist: 绵劲善架
    skill_bagua_zhuanbu_palm: 劲力稳健
    skill_bagua_dingyue_palm: 刚猛厚劲
    skill_lingxue_shuofeng_claw: 劲力稳健
    skill_xiaoyao_pojun_fist: 刚猛厚劲
    skill_xiaoyao_chisha_claw: 狠辣凌厉
    skill_huajian_zhemei_hand: 灵巧迅捷
    skill_chilian_pozhen_fist: 刚猛厚劲
    skill_xuanying_wuding_fist: 灵巧迅捷
    skill_wuguan_yanhui_step: 轻身入门
    skill_xuanzhen_tayun_step: 步法轻灵 · 兼助稳守
    skill_bagua_tagang_step: 步法轻灵
    skill_lingxue_jinghong_step: 步法轻灵 · 兼利抢攻
    skill_xiaoyao_liufeng_step: 步法轻灵 · 兼助稳守
    skill_huajian_jingdie_step: 身法绝伦
    skill_chilian_yunhe_step: 步法轻灵 · 兼助稳守
    skill_xuanying_mizong_step: 身法绝伦 · 兼利抢攻
    skill_guiyuan_force: 平和绵长
    skill_xuanzhen_liangyi_force: 浑厚圆融
    skill_bagua_zhenyue_force: 刚猛护体
    skill_lingxue_hanyu_force: 平和绵长
    skill_huajian_fanghua_force: 浑厚圆融
    skill_chilian_huyuan_force: 刚猛护体
    skill_xuanying_cangming_force: 灵动暗劲
    skill_xiaoyao_yangyuan_force: 浑厚圆融
```

### 3.3 `ui_guide` 修订与 `pack2_sects/skills.yaml` 微润（严格保历史单测关键子句）

- [content/packs/anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L23-L55) `ui_guide` 同步调整（**0 B 代码成本**）：
  - 第 1 章 `道德/福缘/年岁` 润色为 `侠义满128行正道悬赏，未满入暗榜；福缘助学武；年岁真时增，高境驻颜`；
  - 第 4 章改标题为 `四 · 加力运劲与内力诀窍`：
    - `四档运劲|分「收力 / 三分力 / 七分力 / 全力」，出招耗内增伤，顶档随「内功有效等级 ÷ 2」水涨船高`
    - `余内灌劲|只要非「收力」（挂三分力亦可），便把剩余内力 ÷20（上限 +150）灌入伤害；收力则不触发`（**严格保 `v108:L43` 零破！**）
    - `兵刃与空手|持兵刃加力折算 ÷6，宜挂三分力省内留放绝招；空手吃满加力，全力爆发最烈`
  - 第 5 章新增首条 `看懂战局|战中以招式劲词与体态判强弱（气息匀长→衣衫染血→摇摇欲坠）；古金为绝招破势，朱砂为重创危急，淡青为招架卸力，松青为回气疗伤；点顶栏「说明」可查精确血内`，并严格保留 `切磋战后复原且涨经验与武功进度，越级破防感悟更深`（**严格保 `v104(前端):L252` 零破！**）。
- [content/packs/pack2_sects/skills.yaml#L932](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml#L932) `血煞燃脉` `desc` 改为：`自损少许精血以催发血煞猛爪，威力倍增并汲回半数伤势气血。`

---

## 四、引擎协议与纯文字爽感叙事冻结规格（`packages/engine/src/` + `apps/cli-runner`）

### 4.1 最小协议与 `createTextBlock` 扩展（`0` 存档变更）

1. [protocol-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L25-L88)：`TextSpanKind` 扩 `'parry' | 'stamp'`；`TextBlock` 增可选 `actorSide?: 'player' | 'enemy'`。
2. [state-utils.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts#L81-L94)（**已纳入 Wave 1 写白名单**）：`createTextBlock(..., opts?)` 扩展 `actorSide?: 'player' | 'enemy'` 并透传写入返回对象。
3. **全 6 类 `combat_turn` 块强制显式写 `actorSide`**（单招、多段、0 段架势/减益、定身跳过、回合末毒发、战中吸气/服药）：我方出手/我方毒伤敌/我方吸气服药写 `'player'`，敌方出手/我方毒发/我方定身跳过写 `'enemy'`（敌方定身跳过写 `'player'` 或 `'enemy'`：敌方自身受制以 `'enemy'` 丹线表敌方动向；敌我双毒发拆为 2 块，敌毒发 `'player'`、我毒发 `'enemy'`，严守 `v110:L393` 丹线警醒极性！）。

### 4.2 战斗核心叙事重构（[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)）

1. **相对满血比 5 档体感（保留旧 `formulas.ts` `computeDamageProseTierIndex` 不动）**：
   `computeRelativeDamageTier(dmg, fullHp, hpAfter)` 返回 `[relTier: 0..4, wordIdx: 0..7]`（阈值 `0.015 / 0.04 / 0.075 / 0.11 / 0.20 / 0.26 / 0.32`，`hpAfter <= 0` 直归 `[4, 7]`），用于索引 `reg.realms.damage_words[dmgCat]`。
2. **统一占位符模板与零 PRNG 确定性选词**：
   - 统一 `tpl(s: string, vars: Record<string, string>)`（`s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')`）同时承接旧 `formatProseTemplate` 与 `multi_*` 5 占位符（`{count}`/`{landed}`/`{unit}`/`{parts}`/`{target}`），消灭旧 6 连 `.replaceAll`；
   - `pickDet(pool, fb, seq, round, hpAfter, salt)` 纯 `Math.imul` 无状态确定性选词，**严禁调用任何 RNG**。
3. **眉标去重与正文招名高光**：眉标统一 `${aName} · ${skillLabel}`（仅 `cast_prose` 未含 `「${move.name}」` 的 2 招于眉标补 `{ kind: 'accent', text: '「' + move.name + '」' }`）；`splitBracketSpans` 将正文 `「${move.name}」` 拆为 `accent`（普攻子招式拆为 `emphasis`）。
4. **单拍三槽互斥结果装配（Beat 3 `impact`，`<= 19` 字当量硬锁，合并单/多段共用 `emitStrikeTurn`）**：
   - **击倒归零短路（`hpAfter <= 0`）**：直接跳过 `injury_levels[10]` 与全部拐点，槽 B 用 `damage`（单招 `一击倾颓` / 多段 `{count}{unit}尽中 · 一击倾颓`），槽 C 短路输出终结句（敌方：`颓然委地，再无还手之力`；我方：`眼前一黑，踉跄倒地`）；
   - **印章队列 `stamps`（硬限 `<= 2` 枚，按优先级截断）**：
     - P1（`danger`）：`hpAfter > 0 && nextTier >= 8`（我方 `命悬一线` / 敌方 `敌垂危`）、`毒发`；
     - P2（`warn`）：定身/自滞（`敌滞一合` / `定身·两合`）、`破防`、`缴械`、`内伤`、`迟缓`、`降攻`、`燃脉`；
     - P3（`info`）：`护体·三合`、`残影`、`气势大盛`、`回稳`（**定身免疫必保 `[回稳]` 印章，闭环 `v111:L158/240`**）；
     - P4（`fx` 附加词尾入队）：`借势回气`(info)、`归元滋息`(info)、`寒毒入脉`(warn)、`震散敌息`(warn)、`燃脉自损`(danger)，严格服从单拍总计 `<= 2` 枚硬顶；
   - **槽 C 三选一互斥 + 精确阈值对齐（`prevTier < 8 && nextTier >= 8`）**：
     1. 6 大无状态拐点（`pv[0..5]`）：`counter_surge`（我 `hpNow < 0.3 * fullHp` 且打出 `relTier >= 2` 或敌跨入 `<30%`）> `enemy_critical`（我攻令敌 `prevTier < 8 && nextTier >= 8`） / `self_critical`（敌攻/毒发令我 `prevTier < 8 && nextTier >= 8`）> `rally_breath`（吸气/服药令我 `prevTier >= 8 && nextTier < 8`）> `break_stance`（我命中并施加定身/缴械/破防）> `upper_hand`（我攻令敌首次跌破 `<=50%` 且我 `>50%`）；
     2. 伤势跨档（`nextTier > prevTier`）：取 `cp.ts[String(nextTier)] ?? reg.realms.injury_levels[nextTier].external_desc`（当 `nextTier >= 6` 且槽 B 非 `damage` 时染 `damage`，单拍恰 2 处彩色文字）；
     3. 同档微动（`nextTier === prevTier`）：严禁复读旧伤势词，按 `relTier`（`0 / 1 / >=2`）取 `cp.st[0|1|2]`；内伤仅在无跨档/拐点时取 `cp.fx[0]`，否则仅挂 `[内伤]` 印章；
   - **双端 `<= 19` 汉字当量单行宽度守卫（`SEAM-114-02` 强化版）**：多段绝招若挂 `>= 2` 枚印章且含危急实底印章，省略槽 C 过渡句；单招若挂 `>= 2` 枚印章，截取槽 C 最后一个 `，` 后半句（`4~6` 字），确保在 `298px` 回放卡与 `318px` 实时舞台均严格占 `1` 行！
   - **招架持械收紧（`CR-AES-P1-01`）**：`const bothRigidArmed = aHasWeapon && tHasWeapon && aWeaponType !== 'whip' && tWeaponType !== 'whip';` 仅当 `bothRigidArmed` 为真时才合并 `cp.p[1]`（轻）/ `cp.p[3]`（重）；否则仅用通用池 `cp.p[0]` / `cp.p[2]`。若目标已处危急档（`nextTier >= 8`），追加危急实底印章 `[敌垂危]`/`[命悬一线]`。
5. **多段绝招量词与数词（`CR-AES-P1-01`）**：
   - 中文数词锁 **`const ZH_NUM = ['', '一', '两', '三', '四', '五', '六'];`**；
   - 动态量词 `{unit}` 锁：持械优先按 `weapon_type`（`sword→剑 / blade→刀 / staff→杖 / whip→鞭`），空手时 `dmgCat === 'internal' ? '掌' : '招'`（全仓 15/15 多段绝招实测 100% 精准无违和）。
6. **0 段架势/减益与定身跳过（`CR-AES-P1-04`）**：
   - `emitPostureTurn`（覆盖全部 15 招 0 段绝招含 `玉霜护体` / `迷烟障目`）：`actorSide` 显式写入；Beat 1 `${aName} · ${skill.name}`（`cast_prose` 缺「招名」时补 `accent` 招名）；Beat 2 `cast_prose` 原位古金突出招名；Beat 3 为 4~6 字态势锚词（增益用 `parry` 如 `气机护身` / `蓄势待发`，减益用 `accent`/`damage` 如 `暗劲骤发`）+ `<= 2` 枚去数值化印章（`[护体·三合]` / `[残影·三合]` / `[中毒·三合]` / `[敌滞一合]` / `[回稳]`），清零 `└ 效果：`、`+N` 与 `耗内 N`。
   - `emitStunTurn`：Beat 1 `${who} · 身形受制` + `[定身·余${ZH_NUM[rem] || rem}合]`（`danger`）；Beat 2 `经脉犹滞，本合无暇还手。`（2 行）。
7. **吸气、战斗服药、毒发与战后结算（`Lever 2 & 3`）**：
   - **战中吸气**：触发 `rally_breath`（`prevTier >= 8 && nextTier < 8`）→ `{heal:吸气平复}——${pickDet(cp.pv[3], ...)}。`（1 行止步，无错位病句）；否则 `{heal:吸气平复}——${pickDet(cp.fx[2], ...)}。`；
   - **战中服药（覆盖全 7 味丹药含 `凝气散`/`回元凝露散`/`清心解毒丹`）**：直接复用 `use_effects` 既有纯武侠 `outcome.narrations[0]`（缺省兜底 `你服下【${item.name}】，药力缓缓化开。`），输出 `{heal:服药}` + `——${narr}` + 若触发 `rally_breath` 附 `[气脉复顺]`（`info`）印章；
   - **回合末毒发**：`enemyPoison > 0` 与 `playerPoison > 0` 各自发射独立 `combat_turn` 块（`actorSide: 'player'` / `'enemy'`），使用去寒毒特化的 `cp.fx[1]` + `[毒发]`（`danger`）印章（危急时附 `[敌垂危]`/`[命悬一线]`）；
   - **战后结算（Lever 2 单源正则切分）**：`spar_win` 精简为 `切磋点到为止，双方收招抱拳，你略胜【${npc.name}】一筹，气血内息如常复原。`（保留 `切磋点到为止` 保 `v011:L261` 全绿！）；保留 `growth.summaryText` 单源，用 4 行正则 `/突破 \d+ 级！/g` 将突破句拆为 `accent` span 写入战后 `TextBlock`，较双写省 `-184 B`！
8. **`anping-demo` 零空段安全回退契约（Lever 5 + `P1-02`）**：
   当 `reg.bundle.combat_prose` 为 `undefined` 时，严禁输出 `undefined` 或空段 `——。`：
   - `rl/rls` → 复用 `reg.realms.damage_words[dmgCat][wordIdx].word`（兜底 `'受创'`）；
   - `st`/`ts`/`pv` → 复用 `reg.realms.injury_levels[nextTier].external_desc`（同档极简兜底 `'身形微晃'`）；
   - `p`/`d` → 极简 4 字兜底 `'余劲卸去'` / `'招架略沉'` / `'毫发未损'`；
   - `m` → 统一兜底 `"{count}{unit}连袭{parts}。"` / `"{target}架住{count}{unit}。"` / `"{target}避过{count}{unit}。"`；
   - `fx` → 极简短词 `'暗劲透脉'` / `'余毒发作'` / `'气息渐稳'` 与 5 个 4 字词尾；
   - `ft` → `['气海枯竭', '真气微弱', '内息半耗', '真气犹丰', '内息充盈']`（与前端共享唯一常量）。
9. **与 `v1.1.3` `combat.ts` 三处高危耦合防回归硬锁（`V114-SPEC-ENG-P1-04`）**：
   1. **回合末毒发**：重写毒发叙事时**严禁删除或旁路 `v1.1.3` 的 `const actualPoison = Math.min(c.enemyHp, enemyPoison); c.enemyHp -= actualPoison; addTrackedDamage(c, actualPoison, false);`**，且 `hpBefore` 必须在扣血前采集；
   2. **单/多段攻击记账与 RNG**：`hpBefore` 一律在外层 `executeSingleStrike` / `runMultiHitLoop` 采集，**严禁在 `resolveSingleStrikeCore` 内修改 `enemyAttacksEndured`、`addTrackedDamage` 或任何 `rollFloat / rollInt / rollPick` 调用**；
   3. **包体基线重置**：切出 `v1.1.4` 分支后必须立即实测 `v1.1.3` 终版 `code_gzip9` 为 `0` 点，严禁重复计账 `OPT-113-02/07` 已收割字节。

### 4.3 战外引擎单源与 CLI 同步（`queries.ts` / `forge.ts` / `effects.ts` / `engine.ts` / `renderer.ts`）

1. **[queries.ts#L775-L805](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L775-L805) `buildEnergyPlusCycle`（`V114-SPEC-ENG-P1-03`）**：
   - `commandType === 'SET_MP_PLUS'` 保持原数字格式；
   - `commandType === 'SET_FP_PLUS'`：先 `const clamped = clampInt(currentValue, 0, safeMax)` 再匹配 `uniqueSteps` 下标（兜底 `?? '全力'`），按 `uniqueSteps.length` 映射全名 `['收力']` / `['收力','全力']` / `['收力','半力','全力']` / `['收力','三分力','七分力','全力']`；按钮带 `prefix` 时自动取 2 字短名（`收力/半力/三分/七分/全力` → `加力·收力 / 加力·半力 / 加力·三分 / 加力·七分 / 加力·全力`）；无 `prefix`（`prefix === ''`）时返回完整档名供人物页与休整标题单源复用；
   - [engine.ts#L544-L548](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L544-L548) `SET_FP_PLUS` 提示同步为 `运劲调至「${tierLabel}」（每招耗内 ${val}，上限 ${maxAllowed}；调为「收力」则不耗内力）。`。
2. **[forge.ts#L32-L129](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L32-L129)**：删除 `INFIX_DEFS` 废弃的第 6 列 `descFmt`（顺带省字节）；`handu` 摘要改为 `「寒毒」铭纹（蚀毒烈度 ${val}）`；`deriveCustomWeaponItemDef` `desc` 改为 `剑炉亲铸本命神兵，刃身暗刻「${def[1]}」铭纹，与主心神相通。`。
3. **[queries.ts#L388-L421](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L388-L421) & [effects.ts#L598, L658](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L598)**：`解负面` → `祛毒解厄`；`effects.ts` **同时修改 `L598`（`add_stat`）与 `L658`（`heal_pct`）** 为 `内伤平复 +${actual}`，彻底拍平双层括号。
4. **[apps/cli-runner/src/renderer.ts#L46-L90, L153-L159](file:///D:/projects/wuxia-mud/apps/cli-runner/src/renderer.ts#L46-L90)**：抽共享 `const renderSpanTxt = (sp: TextSpan) => sp.kind === 'stamp' ? \`[${sp.text}]\` : sp.text;` 同时用于 `L50`（含 `beats` 块）与 `L88`（无 `beats` 的毒发/吸气/服药块）；`L153-159` `切磋不掉血` → `切磋点到为止（禁耗丹药，收手必成）`。

---

## 五、前端三主题排版与战外审美协调冻结规格（`apps/mobile-web/src/`）

### 5.1 三主题 CSS 规范与死规则清理（[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css)，Lever 6 + `CR-AES-P1-02/P2-01`）

- **删除 4 条废弃死规则**（实省 `-45 B gz9`）：删除 `.vs-hp`、`.is-f .vs-hp`、`.ct-sub`、`.is-combat .ct-sub`；
- **新增/修订极简规则（0 新颜色变量、三主题实算 WCAG AA 全 `>= 5.38:1`、总 CSS 稳控 `<= 4,370 B`）**：
  1. `.span-accent, .span-damage { font-weight: 700; }`（与 `.span-emphasis { font-weight: 600; }` 拉开字重层次）；
  2. `.span-parry { color: var(--rt3); font-weight: 600; }`；
  3. `.span-stamp { display: inline-block; padding: 0 5px; margin-left: 3px; border: 1px solid var(--rt3); border-radius: 3px; background: var(--bg2); color: var(--rt3); font-size: .86em; font-weight: 700; line-height: 1.35; }`；`.span-stamp.is-d { background: var(--df); border-color: var(--df); color: var(--dt); }`；`.span-stamp.is-w { border-color: var(--acc); color: var(--acc); }`；
  4. 古屏合并覆写：`[data-theme="terminal"] .span-parry,[data-theme="terminal"] .span-stamp.is-i { color: var(--rt4); border-color: var(--rt4); }` 与 `[data-theme="terminal"] .i-ct .span-accent { border-bottom: 1px dotted var(--acc); }`（虚底线且限定 `.i-ct`，不误伤战外古金文本、不撞交互链接实下划线）；
  5. **同步修复实时舞台与战报回放字号（`CR-AES-P1-02`）**：将 `font-size: max(14px, calc(var(--font-size-body, 17px) - 2px)); line-height: 1.62; color: var(--ink);` 直接上提至 **`.tbk.i-ct`**；`.sst.is-combat` 仅留 `padding: 10px 16px;`；`.osh .soft-card` 内边距收紧为 `padding: 8px 10px;`（回放有效宽 `298px = 19.87` 字/行）；`.ct-hd { font-size: .84em; font-weight: 600; color: var(--ink2); }`；
  6. **内伤封顶纯 CSS 暗区（`CR-AES-P1-03`）**：`.vs-bar { position: relative; ... }`，新增 `.vs-cap { position: absolute; top: 0; right: 0; bottom: 0; background: var(--ln); }`（宽 `${100 - maxPct}%`，0 文字，清晰标识外伤封顶线）。

### 5.2 战斗阅读组件重构（`TextBlockView.tsx` + `TextSpanButton.tsx`）

1. [TextSpanButton.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextSpanButton.tsx#L31-L39)：`parry` → `span-parry`；`stamp` → `` `span-stamp is-${(span.meta?.severity ?? 'info')[0]}` ``（空值安全！）。
2. [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L119-L142)：删除 `\n└ ` 与 `.nowrap` 括号拆分；按 `block.beats`（缺省回退 `block.spans`）渲染，`opening` 拍套 `.ct-hd`；左竖线优先 `block.actorSide === 'player' ? 'ct-s' : block.actorSide === 'enemy' ? 'ct-e' : ...`（缺省回退旧前缀兼容缓存回放）。

### 5.3 战斗顶部双卡、探索顶栏与共享状态词（`PureTextStatusHeader.tsx` + `gameStore.ts`）

1. [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L327-L330)：导出 `getExternalInjuryShort(hp, fullHp, reg)`（保留 `getEnemyExternalInjury` 别名）与 `getInnerQiLabel(fp, maxfp, reg)`（`maxfp <= 0 ? '尚未修内' : (reg.bundle.combat_prose?.ft ?? DEFAULT_FP_TIERS)[idx]`）。
2. **战斗顶部双卡（[PureTextStatusHeader.tsx#L132-L246](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L132-L246)）**：
   - 删除 `pv%`、`(满X)` 与 `.vs-hp` 裸数；我方非危急态右上角保持 `injNode(aHp, aFullHp)`、血条左标保持简洁 `气血`（防双伤势词重复，`V114-SPEC-ENG-P2-01`），仅危急态右上显 `[气血危急]`、左标显 `气血 · ${injuryShort}`；内力条左标显 `内力 · ${getInnerQiLabel(aFp, aMaxFp, registry)}`；
   - `max < full` 时在 `.vs-bar` 内渲染 `<div className="vs-cap" style={{ width: `${100 - maxPct}%` }} />` 并在状态胶囊呈现 `内伤`（`<65%` 显 `重内伤`）印章；保留进度条宽度 `style={{ width: `${pv}%` }}`。
3. **探索顶栏（[PureTextStatusHeader.tsx#L257-L295](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L257-L295)）**：
   - `hasInternalInjury = p.maxhp < derived.fullHp`，`hpPct = derived.fullHp > 0 ? (p.hp * 100) / derived.fullHp : 100`；
   - 满血无内伤（`p.hp >= p.maxhp && !hasInternalInjury`）：松青 `.span-heal` `气血充盈`，若 `p.maxfp > 0 && p.fp * 5 < p.maxfp * 4` 轻附次墨 `· ${getInnerQiLabel(p.fp, p.maxfp, registry)}`；
   - 轻伤无内伤（`hpPct > 60 && !hasInternalInjury`）：古金 `.span-accent` `${injuryShort}`；
   - 中伤或内伤（`hpPct >= 40`）：朱砂 `.span-damage` `${injuryShort}` + 可选 `[内伤]`；
   - 危急（`hpPct < 40`）：朱砂实底 `.hcb`（`explore-hp-crit-badge`）`[危急] ${injuryShort}` + 可选 `[内伤]`。

### 5.4 战斗外全界面协调与 `combat_help` 闭环（`PureTextOverlaySheet.tsx` + `ContextQuickTextRow.tsx` + `gameStore.ts`）

1. **共享绝招轻刻度助手（`OPT-114-03` + `CR-AES-P2-03`）**：抽共享 `formatActiveMoveMeta(a, curLv?)` 输出 `120级领悟 · 耗内65 · 调息3合 · 收招微滞` / `不占回合`，同时服务武学页与 `combat_help` 抽屉。
2. **武学页（[PureTextOverlaySheet.tsx#L87-L122, L446-L509](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L446-L509)，Lever 1）**：删除 `MOD_KEYS` 与 `fmtMods`，2 行查表 `reg.bundle.combat_prose?.ss?.[def.id]` + 兵刃/拳脚附单一 `（招势 ${sum}）`（内功/轻功不印招势分）。
3. **人物页（[PureTextOverlaySheet.tsx#L264-L314](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L264-L314)）**：气血/内力行前置意境词；**保留 `（基础${iVal}）`、`满血上限 ${charVm.fullHp}` 与 `装备加成：` 前缀**（零破 `v103:L405`、`v102:L247`、`v103:L403`）；`装备加成` 末尾自然附 `· 出手${charVm.hitWeightLabel}`（绝不带「力道」二字，零破 `v102:L245`）；内力行直接消费 `buildEnergyPlusCycle(p.fpPlus, maxFpPlus, 'SET_FP_PLUS', '').currentLabel` 呈现 `· 运劲：${tierName}`；道德规则条润色为 `正邪分界：侠义满 128 行正道，未满入暗榜`。
4. **行囊页 & 终局卷轴（[PureTextOverlaySheet.tsx#L619-L702, L830](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L619-L702)）**：保留 `属性：` 前缀；消耗品 `desc` 若上方已有 `效果：` 行，按修正正则 **`/（\+[^）]+）(?=。?$)/`** 剥离尾部重复括注（0 改 `content/core/common-items.yaml`）；终局卷轴 `实战经验` 改用 `fcn(charVm.exp)`。
5. **战斗「说明」抽屉、休整抽屉 & NPC 抽屉（[ContextQuickTextRow.tsx#L233-L275, L754-L845](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L233-L275)）**：
   - **`combat_help` 顶部 1 行体魄速览（`CR-AES-P1-03`）**：`当前体魄：气血 ${p.hp}/${p.maxhp}${p.maxhp < derived.fullHp ? \`（全盛 ${derived.fullHp}）\` : ''} · 内力 ${p.fp}/${p.maxfp}`；`加力` 项更新为 `增伤耗内，长按收力`；绝招说明复用 `formatActiveMoveMeta`；
   - NPC `切磋(不掉血)` → `切磋`，下方提示润色为 `切磋点到为止、战后气血内息复原，亦可获历练与招意精进；决斗分生死，除恶赏丰`；
   - 休整顶行 `（满X · 内伤-Y）` → `（内伤未愈 · 全盛 X）`、潜能 `fcn(livePot)`；加力标题 `加力 · ${tierName}${p.fpPlus > 0 ? \`（每招耗内 ${p.fpPlus}）\` : ''}`，下方提示呼应四档运劲与余内灌劲。
6. **挂机速率与连磋压缩（[gameStore.ts#L270-L283, L497-L510](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L270-L283)）**：`formatIdleRateSummary` 保留 `自动增长：实战经验 +` 前缀（保 `v011`/`v102`），对 `expPerHour`/`potPerHour` 用 `fcn` 并删去重复的 `真时增岁，高境驻颜`；`fmtSparStats` 对 `totalExp`/`totalPot` 用 `fcn`。

---

## 六、Terser 实测校准包体账本、分波白名单与 22 份单测精确迁移表

### 6.1 Terser 5.51.4 + Node `zlib(9)` 真实校准预算账本（闭合 `V114-SPEC-ENG-P0-01`）

> **硬基准纪律**：切出 `v1.1.4` 分支后，须先在 WSL `Ubuntu-24.04` 对 `v1.1.3` 正式打标态执行 `pnpm run build:pwa && pnpm run check:pwa-artifacts -- --all` 录得实测基线 **`B_113`（预计 `<= 184,120 B`）** 作为 `0` 点，严禁双计 `OPT-113-02/07` 已收割字节。以下为基于 `v114-cr-eng` 真实 Terser 压测结果校正后的全口径账本：

| 类别 / 工程杠杆 | Terser + `zlib(9)` 实测估算 (B) | 落地手段与硬约束 |
| :--- | :---: | :--- |
| **旧战报与旧前端代码拆除（保守扣去 `v1.1.3` 重叠）** | **`-1,500 ~ -1,600 B`** | 拆除 `combat.ts` 单/多段/状态/架势/吃药/毒发/吸气/`fmtHpRem`/自动加力拼装 + `TextBlockView` `\n└ ` + `StatusHeader` `pv%`/`injTag` + `MOD_KEYS`/`fmtMods` |
| **新增 JS 原始体量（已应用 Levers 1~5 & 7a）** | **`+2,150 ~ +2,350 B`** | 较 Spec v1.0 原始 `+3,646 B` 实压 **`-1,300 ~ -1,490 B`**：Lever 1 `ss` 37 门入 YAML (`-315 B`) + Lever 2 正则切分 `summaryText` (`-184 B`) + Lever 3 丹药复用 `outcome.narrations[0]` (`-140 B`) + Lever 4 11 短键分组 (`-220 B`) + Lever 5 `anping-demo` 复用 `reg.realms` (`-240 B`) + Lever 7a 合并 `emitStrikeTurn`/`tpl`/删 `descFmt` (`-220~-300 B`)；已含 `CR-AES-P1-03` `combat_help` 速览 (`+30 B`) 与 `.vs-cap` (`+25 B`) |
| **必做纯等价去重池 `OPT-114-01..06`（Wave 1 + Wave 2 一等条款）** | **`-750 ~ -950 B`** | 见下表 6 项非重叠等价去重池（集中收割 `v1.1.3` 未触碰的 `apps/mobile-web/src/**` 与 `combat.ts` 公共发块胶水） |
| **CSS (`tokens.css`)（已应用 Lever 6 删 4 死类 + 合并古屏选择器）** | **`+82 ~ +95 B`** | 删 `.vs-hp`/`.is-f .vs-hp`/`.ct-sub`/`.is-combat .ct-sub`；总 CSS **`<= 4,379 B`**（目标 `<= 4,370 B`） |
| **`v1.1.4` 相对 `B_113` 终版目标净变化（零开关主方案 A）** | **`-120 ~ +0 B`** | **Wave 1 硬门禁 `<= B_113`；Wave 2 终版硬门禁 `<= 184,120 B < 184,320 B`（保 `>= +200 B` 余量）** |
| **`world_gzip9` 增量（`anping_town/patches.yaml` + `pack2` 1 行）** | **`+2,350 ~ +2,550 B`** | 实测 `~112,200 B <= 115,000 B << 262,144 B`（余量 `> +149 KiB`） |
| *（附：若用户勾选 `OPT-TOPBAR-TICK` 顶栏刻度开关）* | *`+110 ~ +145 B`* | *仅当用户明确勾选才启用，同样受终版 `<= 184,120 B` 硬门禁约束* |

- **`OPT-114-01..06` 必做等价瘦身池与逐批验真铁律**：
  1. `OPT-114-01`（`combat.ts`）：统一 `pushCombatBlock` 公共发块助手，合并单招/多段/架势/定身/毒发/吸气/服药的 `frameSnapshot` 与 `recentLogs` 胶水（`-140 ~ -200 B`）；
  2. `OPT-114-02`（`combat.ts`）：删除废弃 `fmtHpRem` 与重复状态文本分支，统一 `st(text, sev)` 印章短工厂（`-80 ~ -120 B`）；
  3. `OPT-114-03`（`PureTextOverlaySheet.tsx` & `ContextQuickTextRow.tsx`）：抽共享 `formatActiveMoveMeta` 并消除两处绝招元标重复 JSX（`-100 ~ -140 B`）；
  4. `OPT-114-04`（`PureTextStatusHeader.tsx` & `PureTextOverlaySheet.tsx`）：合并双卡 `bar()` 与人物/武学/行囊重复 `soft-card` 渲染短助手（`-150 ~ -220 B`）；
  5. `OPT-114-05`（`ContextQuickTextRow.tsx` & `gameStore.ts`）：收束休整/NPC/战斗抽屉重复按钮工厂与 `formatCompactNumber` 别名调用（`-140 ~ -200 B`）；
  6. `OPT-114-06`（`packages/engine/src/{queries,effects,engine}.ts`）：非 `v1.1.3` 触碰站点的等价表格化压缩（`-140 ~ -180 B`）。
  - **强制验真与降级保底铁律**：每批实现后**必须**执行 `pnpm run build:pwa && pnpm run check:pwa-artifacts -- --all` 核验真实 `code_gzip9`；任何瘦身改写若实测反向增胖，**必须立即回退**；若 Wave 2 接近 `184,120 B` 红线，按优先级仅裁减非核心 P2 战外修辞（如终局 `fcn` / 道德长提示微调），**绝不妥协 `LAW-114-01..06` 战斗纯文字爽感核心与 `< 184,320 B` 红线**。

### 6.2 严格隔离 `v1.1.3` 后的分波独占写白名单

- **Wave 1（`v114_wave1_immersive_combat_prose_engine`，须等 `v1.1.3` 发版封存 + `v1.1.4` Spec R2 双签 PASS）**：
  - 独占白名单：`packages/content-schema/src/{types,schemas,cli}.ts`、`packages/content-schema/tests/v111-schema-patches-and-guards.test.ts`、`content/packs/anping_town/patches.yaml`、`content/packs/pack2_sects/skills.yaml`、`packages/engine/src/{protocol-types,state-utils,combat,queries,forge,effects,engine}.ts`、`apps/cli-runner/src/renderer.ts`，下表 W1 9 份单测 + 新增 `packages/engine/tests/v114-immersive-combat-prose-and-craft.test.ts`；
  - 严格 `0` 触碰：`content/core/**`、`content/packs/anping_demo/**`、`packages/content-schema/dist/anping-demo.bundle.json`、`apps/mobile-web/**`、`packages/engine/src/{formulas,save,auto,prng}.ts`。
- **Wave 2（`v114_wave2_aesthetic_typography_and_ui`，须等 Wave 1 `/ws seal` 封存）**：
  - 独占白名单：`apps/mobile-web/src/styles/tokens.css`、`apps/mobile-web/src/store/gameStore.ts`、`apps/mobile-web/src/ui/{TextSpanButton,TextBlockView,PureTextStatusHeader,PureTextOverlaySheet,ContextQuickTextRow}.tsx`，下表 W2 13 份单测 + 新增 `apps/mobile-web/tests/v114-aesthetic-typography-and-harmony.test.tsx`。
- **Wave 3（`v114_release_and_verify`）**：十进制升版 `1.1.3 -> 1.1.4`、文档同步、12 项 WSL 门禁、发布双审、合入 `main` 打标推送与线上 `6/6` HTTP 200 & SHA-256 SRI 验真。

### 6.3 全仓 `55` 份既有单测精确迁移表（`22` 份必迁 / `33` 份 `0` 改动，闭合 `V114-SPEC-ENG-P1-01`）

> 经 `v114-cr-eng` 逐文件实查全仓 `55/55` 份测试并叠加 Spec v1.1 零破坏保护（保留 `基础N`、`满血上限`、`切磋点到为止`、第 4 章 `÷20`、第 5 章 `越级破防`、底部绝招按钮 `70内·自定1合`/`内力0/20`），**`33/55` 份测试 100% 零改动全绿**（含全部 6 份 `content-schema`、全部 3 份 `cli-runner` 含 `cli-golden-replay`、`prng-hash-formulas`、`v102`、`v106(引擎)` 等），精准迁移以下 **`22` 份**（引擎 `9` + 前端 `13`）：

| 波次 | 单测文件 | 精确受影响行号（逐行核实） | 零削弱迁移口径 |
| :---: | :--- | :--- | :--- |
| W1-1 | [combat.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/combat.test.ts#L418-L426) | `L418-426` | 保留 `招架卸力`、`applyFrameAtBeat` 与 `ev.damage >= 1`，首 span 同步为 `parry` + 校验 `actorSide` |
| W1-2 | [v011-mechanics-and-clarity.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L147-L532) | `L147-149, L215, L532` | `L147-215` 迁为验 `清风剑诀`、`「清风三连刺」`（`accent`）、3 拍 `beats`、`招架卸力`、零 `(-`/`└` 与 `player.fp` 扣内；`L532` 同步 `内伤平复 +10` |
| W1-3 | [v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L318) | `L318` | 保留 `fpPlusOverride > 0`、`fp` 实扣与持久 `fpPlus === 0`，改断言战报不泄 `自动加力 +` |
| W1-4 | [v1011-batch-and-combat-accuracy.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts#L417-L724) | `L417, L538, L569-609, L704-724` | `L417` 对齐四档加力；`L538` 改验燃脉后敌血扣减与 `[燃脉自损]`；`L569-609` 改验丹药 `outcome.narrations` 与 `state.player` 真实血/内/毒数值变化；`L704-724` 保留 `招架卸力` 与 `frameSnapshot.actorFullHp` |
| W1-5 | [v103-human-clarity-and-safety.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v103-human-clarity-and-safety.test.ts#L258-L259) | `L258-259` | 同步 `SET_FP_PLUS` 新回执（含每招耗内 `10` 与 `调为「收力」则不耗内力`） |
| W1-6 | [v104-combat-growth-and-skill-clarity.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L679) | `L679`（`L143-145` 保持 0 改动） | `L679` 同步为断言 `切磋点到为止` 与 `如常复原`（去除重复括号旧句） |
| W1-7 | [v110-deep-bugfixes.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L864) | `L864` | `cyc.currentLabel` 同步为对应四档词（并继续断言 `cyc.currentValue === 20`） |
| W1-8 | [v111-combat-ai-and-risk-guards.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L127-L240) | `L127, L158, L209, L240` | 同步为断言定身印章（`定身` / `敌滞`）与免疫定身 `[回稳]` 印章，行为状态 `StunRounds`/`StunImmunityRounds` 断言 100% 保留 |
| W1-9 | [v112-cross-sect-mastery-and-potential.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L571) | `L571` | 同步为断言自定身印章（含 `自滞` / `定身`）并保留 `playerStunRounds` 精确数值断言 |
| W2-1 | [controls-and-combat.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/controls-and-combat.test.tsx#L200-L243) | `L200-243`（注 `L97-150` 系 mock 选项 0 影响） | 防剧透改为断言 `combat-enemy-hp-bar` `style.width`（Beat 1/2 不跌、Beat 3 才跌），防剧透强度不降 |
| W2-2 | [cr-round1-regressions.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L532-L549) | `L532-549` | 终结防剧透改断言 `combat-enemy-hp-bar` `style.width`（`>0%` → `0%` + `已落败`） |
| W2-3 | [storage-and-shell.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L142) | `L142` | 满血探索顶栏同步为断言 `气血充盈`（并验点击可开休整） |
| W2-4 | [v011-clarity-and-rest.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L38-L57) | `L38, L57`（`L119-121, L261, L321` 保持 0 改动） | `L38` 同步 `explore-hp-crit-badge` 为 `[危急]` + 伤势词；`L57` 同步满态 `气血充盈` + 休整抽屉精确 `14000/14000` |
| W2-5 | [v101-compass-learn-more.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v101-compass-learn-more.test.tsx#L104) | `L104` | `切磋(不掉血)` 同步为 `切磋` |
| W2-6 | [v103-human-ux-overhaul.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v103-human-ux-overhaul.test.tsx#L228-L404) | `L228, L404`（`L236, L403, L405` 保持 0 改动） | `L228` 同步休整加力四档说明；`L404` 同步 `侠义满 128 行正道，未满入暗榜` |
| W2-7 | [v104-minimal-skills-and-combat-ux.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v104-minimal-skills-and-combat-ux.test.tsx#L258-L261) | `L258, L261`（`L252` 保持 0 改动） | 同步 `切磋` 与新版 `npc-spar-growth-hint` 提示文案 |
| W2-8 | [v105-flat-specials-and-combat-help.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx#L312-L327) | `L312, L327`（`L122/201/202` 保持 0 改动） | 同步武学页雅致绝招轻刻度（`耗内20 · 调息2合 · 收招微滞` / `不占回合`） |
| W2-9 | [v106-entry-slots-and-special-ux.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v106-entry-slots-and-special-ux.test.tsx#L86-L160) | `L86, L160`（`L93` 保持 0 改动） | 保留 `combat-self-fp-bar` 与按钮 `内力0/20`，顶栏 `内力 0/0` 迁为 `尚未修内` |
| W2-10 | [v108-prominent-wuxia-guide.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L29-L300) | `L29, L44, L243-256, L268, L294-300`（`L43` 保持 0 改动） | 同步第 4 章标题、四档加力钮、`combat_help` 体魄速览、纯意境双卡 + `内伤` 印章 + `.vs-cap`；`L268` `.ct-sub` 迁为验 `.ct-hd`/`.span-stamp` |
| W2-11 | [v110-ui-stability-and-continuous-spar.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L336-L1146) | `L336, L387-399, L455, L494-496, L1146`（`L335/337/339-340` 保持 0 改动） | `L336` 去 `99%` 改验伤势词；`L387-399` 同步新版毒发块与 `actorSide`；`L455` 同步 `切磋`；`L494-496` 对齐 `fcn`；`L1146` 迁为验新版无孤立括号折行排版 |
| W2-12 | [v111-skill-tier-ui-and-combat-deck.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L152-L183) | `L152-183` | 迁为验 `ss` 流派特长词、`（招势 110）`、有效修为差值 `(+50)` 与新绝招轻刻度；品阶色/排序/内功差值 100% 保留 |
| W2-13 | [v112-mastery-ui.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v112-mastery-ui.test.tsx#L341-L368) | `L341, L350, L360, L368`（`L144-243` 保持 0 改动） | 同步压缩精简后的 `formatIdleRateSummary` 期望串 |

---

## 七、新增回归套件与三主题真机高分辨率截图验收门禁

1. **新增 2 份 `v1.1.4` 专项测试套件**：
   - `packages/engine/tests/v114-immersive-combat-prose-and-craft.test.ts`：覆盖全部 18 类战斗文本 `0` 裸数正则断言；5 档相对体感 `Lv 1` vs `Lv 255`；同档不复读 vs 跨档跃迁；招架双方硬兵刃 vs 空手/长鞭语义隔离；15 招多段 `{unit}`（含 `无定奇拳`/`折梅纤手` 零出「爪」）与 `ZH_NUM`（`1→一`、`2→两`）；15 招 0 段架势/减益与定身跳过；7 味战斗丹药复用 `outcome.narrations`；`hpAfter <= 0` 击倒短路；6 大拐点与 `prevTier < 8 && nextTier >= 8` 精准对齐；4 档加力 `len=1..4` 退化与越界钳制；`v1.1.3` 毒发/单多段 `addTrackedDamage` 与 PRNG 比特等价；`anping-demo` 缺 `combat_prose` 零空段兜底。
   - `apps/mobile-web/tests/v114-aesthetic-typography-and-harmony.test.tsx`：覆盖 `parry`/`stamp`（含缺省 `severity`）/`actorSide` 渲染；`.tbk.i-ct` 在实时舞台与回放页双端 `15px / 1.62`；双卡 0 `pv%` / 0 `(满X)` / 0 重复伤势词 / `尚未修内` / `.vs-cap` 内伤暗区；`combat_help` 精确体魄速览；探索顶栏四阶色（松青/古金/朱砂/反白红）与 `< 80%` 内息附注；武学 `ss` 37 门查表与招势刻度；消耗品正则 `/（\+[^）]+）(?=。?$)/` 11/11 命中；Beat 3 `<= 19` 字当量与着色 `<= 2` 处硬检。
2. **三主题 `360×780 @ 2x` 真机高分辨率视口实拍验真（6 张必拍清单，PM 逐像素审核签字）**：
   - `v114-1-replay-baichenshuang-paper.png`（宣纸回放：白沉霜 1:1 复原——验证单招 3 行、5 段寒梅点星回放页严格 `<= 4` 行、0 裸数、0 孤立折行）；
   - `v114-2-live-combat-night.png`（夜墨实时舞台 + 纯意境双卡含 `.vs-cap` 内伤暗区 + 加力四档钮）；
   - `v114-3-live-combat-terminal.png`（古屏实时舞台：验证 `.i-ct .span-accent` 虚底线与 `--rt4` 招架色清晰区分不糊）；
   - `v114-4-combat-help-and-skills-paper.png`（宣纸：战中「说明」体魄速览 + 武学页 37 门流派特长与招势轻刻度）；
   - `v114-5-character-and-rest-paper.png`（宣纸：人物页 + 休整抽屉伤势领衔、加力四档与压缩潜修）；
   - `v114-6-explore-header-and-settlement-paper.png`（宣纸：探索顶栏满态青玉 `气血充盈` / 轻伤古金过渡 + 战后突破古金高亮结算）。
3. **12 项全仓工程与平衡门禁全绿**：`content:lint`、`typecheck`、`lint`、`check:cleanroom`（`0`）、`check:zero-graphics`（`0`）、全量单测 `100%` PASS、`content:balance-check` `786+` 场 `0/0`、`anping-demo.bundle.json` SHA-256 `0` diff、`check:pwa-artifacts -- --all` 实测 **`code_gzip9 <= 184,120 B < 184,320 B`**、`world_gzip9 <= 115,000 B`、`sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5 files (sw=0)`。
