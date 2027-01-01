# `wuxia-mud` `v1.1.4` Wave 1 真实引擎战斗爽感、纯文字意境与防堆砌实跑审查报告（R1）

- **审查对象**：`v1.1.4` Wave 1 交付（分支 `feat/v1.1.4-pure-prose-and-aesthetic-harmony`，`#1111`）
- **审查员**：`v114-cr-aesthetic`（独立审美、战斗爽感、防堆砌与交互清晰度交叉审查员；严格只读仓库源码/YAML/`workspace/`）
- **实跑方式**：在 WSL `Ubuntu-24.04` 下通过 `tsx` 直接驱动本分支真实 `@wuxia/engine` 与编译产物 `wuxia-world.bundle.json` / `anping-demo.bundle.json`，全量实跑 **11 类实战场景、400+ 个真实 `combat_turn` 区块**，逐字、逐 span、逐像素宽（按 `360×780` 实时舞台 `318px / 15px = 21.2` 字/行与战报回放卡 `298px / 15px = 19.87` 字/行）验收并交叉核对 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml)、[skills.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml)、[forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts) 与 [renderer.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/src/renderer.ts)。
- **签字结论**：
  - **R1（`#1111`）**：`WAVE1-SIGN-OFF: REQUEST CHANGES (P0=0, P1=2, P2=3)`
  - **R2（`#1120`，终签）**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 一、实跑量化验收总表（400+ 真实 `combat_turn` 区块实测）

| 核验维度 | 实跑覆盖范围 | 实测结果 | 判定 |
| :--- | :--- | :--- | :---: |
| **零阿拉伯裸数字 / 零日志符号** | 全部 400+ 实跑 `combat_turn`（含正文与印章） | **`0` 阿拉伯数字、`0` `undefined`/`{placeholder}`、`0` `└`/`→`、`0` 空尾 `——。`** | **PASS** |
| **单拍着色锚点与印章上限** | 全部 400+ 实跑 `combat_turn` | **`0` 例着色锚点 `> 2`、`0` 例印章 `> 2`、`0` 例缺失 `actorSide`** | **PASS** |
| **持械/徒手/长鞭招架语义隔离** | 空手 vs 白沉霜、空手 vs 明心禅师、长鞭 vs 白沉霜、长剑 vs 明心禅师（`15` 次非硬兵刃招架） | **`0` 例违和**（空手与长鞭均未出 `金铁`/`兵锋`/`兵刃轻磕`/`虎口发麻`；双硬兵刃正常触发金铁/兵锋） | **PASS** |
| **全 15 招多段绝招量词 `{unit}`** | 全部 `15/15` 门多段绝招实跑（覆盖剑/刀/杖/鞭/掌/拳/指） | **`0` 例变「爪」**（`无定奇拳`/`折梅纤手` 精准出 `招`，`流霞长鞭` 出 `鞭`，`疾风铁杖法` 出 `杖`） | **PASS** |
| **多段绝招命中 `1` 击语法** | 全部 `15/15` 门多段绝招（含 9 门 2 段与 6 门 3~5 段） | **检出 `69` 例病句「连中一剑 / 连中一刀 / 连中一招 / 连中一杖 / 连中一鞭」**（且 2 段中 1 击时 Beat 2 与 Beat 3 同拍重复「连中一X」） | **FAIL (`W1-AES-P1-01`)** |
| **Beat 3 `<= 19` 字宽守卫与回放折行** | `360×780` 回放卡 `298px / 15px = 19.87` 字/行实算 | **全 5 条重招架句（`p[2]`/`p[3]`）无印章时达 `20` 字宽**（实跑白沉霜 T13/T29 等多处句号孤立折行、整拍涨至 `5` 行）；带 `[命悬一线]` 单印章时截半后 `19.34 > 19` 被整段抹空成干瘪句 | **FAIL (`W1-AES-P1-02`)** |
| **全 15 招 0 段架势/减益绝招** | `归元固气` 至 `太和护脉`（含攻击型 `迷烟障目`、`玉霜护体`、`凝掌成锋`） | **`15/15` 全绿**：均 `3` 行、`W = 9.2~14.4`、`C = 2`、`S = 1~2`、`0` 裸数 | **PASS** |
| **全 7 味战中丹药** | `金创药`/`凝气散`/`九转续命丹`/`清心解毒丹`/`生肌玉露膏`/`回元凝露散`/`回阳玉髓丹` | **`7/7` 全绿**：专属无数字武侠白话，脱危正常挂 `[info:气脉复顺]` | **PASS** |
| **双边毒发 / 双边定身 / 吸气 / 击倒归零** | 赤煞烈毒双边毒发、敌我定身跳过、吸气脱危与常态、敌我击倒归零 | **全绿**：双毒发拆 2 块且无「寒毒」穿帮；击倒归零输出 `颓然委地，再无还手之力` / `眼前一黑，踉跄倒地`，**`0` 例报「生机一线」** | **PASS** |
| **6 大无状态局势拐点** | `pv[0..5]` 全量定向实跑验证 | **`6/6` 全部真实触发**（占上风 / 敌垂危 / 我危急 / 吸气脱危 / 绝地反击 / 破门户） | **PASS** |
| **同伤势档连续命中防复读** | 白沉霜同档（tier 4）连续 `7` 次命中 | 整体已消除静态伤势词复读，但因 `pickDet` 权重 `mod 3` 抵消出现 `1` 例相邻同句 | **WARN (`W1-AES-P2-01`)** |
| **`anping-demo` 无 `combat_prose` 兜底** | 真实加载 `anping-demo.bundle.json` 实战多回合至击倒 | **全绿**：`0` 抛错、`0` `undefined`、`0` 空段、`0` 裸数，复读 `reg.realms` 自然通顺 | **PASS** |
| **战外文案洁净（`forge`/`renderer`/`skills`）** | 逐行核查 `git diff main` | `血煞燃脉` 去 `%`、`forge` 去 `/合` 与重复数字、`renderer` 双分支 `[stamp]` 均清晰到位 | **PASS** |

---

## 二、真实引擎实跑战报采样（一手凭证）

以下均为 WSL `tsx` 驱动真实 `@wuxia/engine` 产出的原始 `TextBlock` / `TextSpan` 序列（`{kind:文本}` 表语义着色，`[sev:文本]` 表印章，`R=NL` 表 `360×780` 回放卡正文行数，`W` 表 Beat 3 加权字宽）：

### 2.1 白沉霜实跑多回合节选（意境、爽感阶梯、吸气脱危与跨档表现优秀）

```text
[T6 side=enemy R=4L W=16 C=1 S=0]
  H: {emphasis:白沉霜 · 寒梅剑法}
  E: 白沉霜剑走偏锋，寒玉细剑如寒星破雪疾袭你右足！凌厉剑芒刺穿你右足，鲜血汩汩而涌。
  I: {damage:透骨剧痛}——鲜血淋漓，身形摇晃。

[T7 side=player R=4L W=16 C=1 S=0]
  H: {emphasis:你 · 寒梅剑法}
  E: 你剑走偏锋，寒玉细剑如寒星破雪疾袭白沉霜右足！剑气直透白沉霜右足，带出一蓬血雨。
  I: {accent:入肉吃痛}——痛哼微退，急整门户。

[T8 side=enemy R=4L W=17.34 C=1 S=1]
  H: {emphasis:白沉霜 · 寒梅剑法}
  E: 白沉霜手腕疾抖，寒玉细剑挽出数朵冷梅，一式{emphasis:「疏影横斜」}直点你左臂！凌厉剑芒刺穿你左臂，鲜血汩汩而涌。
  I: {damage:透骨剧痛}——势若风中残烛。 [danger:命悬一线]

[T9 side=player R=1L W=18 C=1 S=0]
  I: {heal:吸气平复}——险夺一线生机，气脉复顺。

[T10 side=enemy R=4L W=13.84 C=2 S=1]
  H: {emphasis:白沉霜 · 寒梅剑法}
  E: 白沉霜催动剑意，手中寒玉细剑使出{accent:「寒梅点星」}，漫天寒芒连环疾刺你腰肋！五剑接踵疾落，尽中腰肋、左足。
  I: {damage:五剑尽中 · 险象环生} [warn:敌滞一合]

[T11 side=player R=4L W=16 C=1 S=0]
  H: {emphasis:你 · 寒梅剑法}
  E: 你剑走偏锋，寒玉细剑如寒星破雪疾袭白沉霜后心！寒锋疾贯白沉霜后心，痛得身躯剧颤。
  I: {accent:重创透劲}——衣襟染红，气息渐乱。
```

### 2.2 0 段架势/减益、7 味丹药、双毒发、定身、击倒与 `anping-demo` 兜底采样

```text
[0H 寒玉心经.玉霜护体] side=player R=3L W=9.2 C=2 S=1
  H: {emphasis:你 · 寒玉心经} {accent:「玉霜护体」}
  E: 你屏息运转寒玉真气，周身顿时凝起一层清冽霜劲护住要害！
  P: {parry:气机护身} [info:护体·三合]

[0H 沧溟潜息功.迷烟障目] side=player R=3L W=11.82 C=2 S=2
  H: {emphasis:你 · 沧溟潜息功}
  E: 你袖底寒烟乍起，施出{accent:「迷烟障目」}，暗劲夹毒雾直罩陈捕头周身！
  P: {accent:暗劲骤发} [warn:目眩] [warn:中毒·三合]

[MED 凝气散]     side=player | {heal:服药}——你服下一包凝气散，一股温润药劲汇入气海，内力迅速回升。
[MED 清心解毒丹] side=player | {heal:服药}——你吞下一粒清心解毒丹，清凉药气贯通经脉，体内余毒顿时消散大半。
[MED 九转续命丹] side=player | {heal:服药}——你吞下一粒九转续命丹，醇厚药力游走周身，内外重伤立见起色。 [info:气脉复顺]

[STUN-PLAYER] side=enemy  | {warning:你 · 身形受制} [danger:定身·余一合] / 经脉犹滞，本合无暇还手。
[POISON-ENM]  side=player | {accent:白沉霜余毒发作}——余毒攻心，经脉一阵刺痛。 [danger:毒发]
[POISON-SELF] side=enemy  | {damage:体内余毒骤发}——眼前微暗，须急谋脱险之法。 [danger:毒发] [danger:命悬一线]

[ENEMY-KO]    side=player | ...剑气如长虹贯入白沉霜面门，重创难支。 / {damage:一击倾颓}——颓然委地，再无还手之力。
[DEMO-FALLBK] side=enemy  | {emphasis:周教头 · 清风剑法} / ...剑气如长虹贯入你头顶，重创难支。 / {damage:惊虹}——浑身浴血，摇摇欲坠。 [danger:命悬一线]
```

### 2.3 实跑直接暴露的 2 项 P1 问题真机样本

```text
# 问题 1（W1-AES-P1-01）：多段仅中 1 击大面积输出「连中一剑/一招/一刀/一杖/一鞭」
[HIT1 破军刚拳.破军冲阵(2h)]
  E: 你大步前踏，双拳齐进施出{accent:「破军冲阵」}，两记重拳连捣白沉霜左肩！白沉霜拆解难全，左肩连中一招。
  I: {emphasis:连中一招 · 轻掠未深}——略添擦痕。

[HIT1 白沉霜.寒梅点星(5h)]
  E: 白沉霜催动剑意，手中寒玉细剑使出{accent:「寒梅点星」}，漫天寒芒连环疾刺你后心！你拆解难全，小腹连中一剑。
  I: {damage:连中一剑 · 险象环生} [warn:敌滞一合]

# 问题 2（W1-AES-P1-02）：重招架 Beat 3 达 20 字宽回放折 2 行（整拍 5 行），带危急印章反被整段抹空
[T13 白沉霜重招架（无印章） R=5L W=20]
  E: 你剑指如冰，手中寒玉细剑施出{accent:「寒锋侵脉」}，凛冽剑气直侵白沉霜头顶！白沉霜剑花急卷如风雪护身，将你锋芒尽数封在三尺之外。
  I: {parry:招架卸力}——兵锋巨震，虎口发麻震退半步。          <- 20 字 > 19.87，回放卡独留句号孤立折行！

[1_bai 重招架（带命悬一线单印章） W=8.34]
  I: {parry:招架卸力} [danger:命悬一线]                      <- 逗号后 8 字致 19.34 > 19，整句体感被抹空！
```

---

## 三、分级缺陷清单与精确代码/词表修订建议

### P1 · 必改阻断项（2 项）

#### 1. [`W1-AES-P1-01`] P1 · 多段绝招仅命中 `1` 击时高频输出病句「连中一剑/一招/一刀/一杖/一鞭」

- **精确锚点**：
  - [packages/engine/src/combat.ts#L1524-L1526](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1524-L1526)
  - [packages/engine/src/combat.ts#L1864-L1867](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1864-L1867)
- **实跑根因**：
  1. `combat.ts:L1525` 未区分 `multi[1] === 1` 与 `multi[1] >= 2`，导致凡非全中且命中 1 击（`landed === 1`）的多段绝招，Beat 3 槽 B 必出病句 **`连中一剑`** / **`连中一招`** / **`连中一刀`** / **`连中一杖`** / **`连中一鞭`**（实跑 369 拍命中 **`69` 次**）；
  2. `combat.ts:L1864` 条件 `landed > 0 && landed * 2 >= attempted` 对全仓 9 门 2 段绝招（`attempted === 2`）在 `landed === 1` 时为真，误落入 `m[1]`（[patches.yaml#L83](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L83) `{target}拆解难全，{parts}连中{landed}{unit}。`），令 Beat 2 与 Beat 3 同拍连续说出两遍「连中一招 / 连中一剑」。
- **精确修订建议（约 `+8 ~ +12 B gz9`，0 PRNG/接口影响）**：
  1. `combat.ts:L1525` 改为：
     ```ts
     const bText = multi
       ? `${multi[1] === multi[0] ? `${zhR(multi[0])}${multi[2]}尽中` : `${multi[1] > 1 ? '连中' : '命中'}${zhR(multi[1])}${multi[2]}`} · ${relLabel}`
       : relLabel;
     ```
  2. `combat.ts:L1864` 改为：
     ```ts
     const mIdx =
       landed === attempted
         ? 0
         : landed >= 2 && landed * 2 >= attempted
           ? 1
           : landed > 0
             ? 2
             : parry > 0
               ? 3
               : 4;
     ```
     （2 段绝招命中 1 击自然落入 `m[2]`「连架带闪，仅……中了一招 / 攻防瞬息，仅……挨了一招」，与 Beat 3「命中一招 · 轻掠未深」零病句、零复读！）

#### 2. [`W1-AES-P1-02`] P1 · 重招架 Beat 3 达 `20` 字宽突破 `<= 19` 守卫（回放折 2 行/整拍 5 行），且带危急印章时反被整段抹空

- **精确锚点**：
  - [content/packs/anping_town/patches.yaml#L78-L79](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L78-L79)（`combat_prose.p[2]` 与 `p[3]` 全部 5 条重招架句，每条 13 字、逗号后半句 8 字）
  - [packages/engine/src/combat.ts#L1579-L1583](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1579-L1583)（无印章单招跳过 `over(slotC)` 守卫）
- **实跑根因**：
  1. 全部 5 条 `p[2]` / `p[3]` 重招架句拼上 `招架卸力——` 与 `。` 后恒达 **`20` 汉字**（超过 `360×780` 回放卡 `19.87` 字/行与 Spec `SEAM-114-02` `<= 19` 硬锁），且 `combat.ts:L1580` 的 `(isMulti || stampSpans.length) && over(slotC)` 在无印章单招时直接放行，导致白沉霜 T13/T29 等多处重招架在回放卡里独留一个 **`。`** 孤立折行并把整拍撑到 **5 行正文**；
  2. 当同一重招架恰带 1 枚 `[命悬一线]` / `[敌垂危]` 印章时，截断逗号后半句仍长 8 字（如 `腕臂发麻震退半步`），`4 + 2 + 8 + 1 + 4.34 = 19.34 > 19`，触发 `if (over(slotC)) slotC = ''` 将沉劲招架的触觉反馈整段抹成空串，退化为干瘪的 `{parry:招架卸力} [danger:命悬一线]`！
- **精确修订建议（JS 反而减短省字节，YAML 亦减重！）**：
  1. 将 [content/packs/anping_town/patches.yaml#L78-L79](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L78-L79) 5 条重招架句各精炼 2 字至 11 字（逗号后 `<= 6` 字）：
     ```yaml
     - [硬架吃力，腕臂发麻微退, 沉劲透臂，双臂酸麻微浮, 勉力格挡，连退两步稳势]
     - [兵锋巨震，虎口发麻微退, 金铁闷响，双臂酸麻连退]
     ```
     校验：无印章总宽 **`4 + 2 + 11 + 1 = 18 <= 19`**（回放卡稳占 1 行、零孤立句号）；带 `[命悬一线]` 截后半句总宽 **`4 + 2 + 6 + 1 + 4.34 = 17.34 <= 19`**（完整保留沉劲触感不抹空！）。
  2. 将 [packages/engine/src/combat.ts#L1580](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1580) 简化为：
     ```ts
     else if (slotC && (has2 || over(slotC))) {
     ```
     删去多余的 `(isMulti || stampSpans.length) &&`，代码更短且对无印章单拍也 100% 生效！

---

### P2 · 建议顺手一并润色的体验提纯项（3 项）

1. **`W1-AES-P2-01`（`pickDet` 同档连续命中偶发相邻复读）**：
   - 锚点：[packages/engine/src/combat.ts#L878](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L878)。
   - 现象：实跑 `Part2-D` 白沉霜同档（tier 4）连续命中中，`rd=2 (seq=4, hp=1716)` 与 `rd=3 (seq=6, hp=1686)` 连续两拍输出相同的 `身形微晃，下盘尚稳`。原因是 `31 ≡ 13 ≡ 7 ≡ 1 (mod 3)`，1v1 相邻回合 `Δseq=+2` 与 `Δround=+1` 之和恒 `≡ 0 (mod 3)`，凡单击伤害恰为 3 的倍数（约 `1/3` 概率）就会相邻撞句。
   - 建议：对 `st`（同档微动）池（或将 `pickDet` 的 `round` 乘子改 `14` 且 `st` 池传入 `hpAfter = 0`）使相邻回合索引严格 `+1 (mod 3)`，彻底实现同档连击 `0` 相邻复读。
2. **`W1-AES-P2-02`（`m[1][0]` 与 Beat 3 槽 B 轻微同拍回声）**：
   - 锚点：[content/packs/anping_town/patches.yaml#L83](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L83) `"{target}拆解难全，{parts}连中{landed}{unit}。"`。
   - 现象：3~5 段绝招命中 2~4 击时，Beat 2 刚说完「连中两刀 / 连中四剑」，Beat 3 槽 B 紧接着又说「连中两刀 · 入肉吃痛」。
   - 建议：将 `m[1][0]` 微调为 `"{target}拆解难全，{parts}已挨{landed}{unit}。"`（等长 0 字节成本，消除 Beat 2/3 同拍回声）。
3. **`W1-AES-P2-03`（`pv[2][1]` 逗号后 7 字在双印章单招中险超 `19` 字被裁空）**：
   - 锚点：[content/packs/anping_town/patches.yaml#L90](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L90) `眼前微暗，须急谋脱险之法`。
   - 现象：白沉霜 T14（`险象环生` + `[命悬一线]` + `[迟缓]`）中逗号后 7 字使宽达 `19.96 > 19` 被裁为空串；微缩为 `眼前微暗，须急谋脱险`（逗号后 5 字 → `17.96 <= 19`）即可在双印章危急拍中完整保留警觉句。

---

## 四、Wave 1 R2 复审准入条件

待 `v114-wave1-dev` 闭环上述 **2 项 P1**（并建议顺手吸纳 3 项零风险 P2），在 `v114-pure-prose-and-harmony.test.ts` 补加「多段命中 1 击不含 `连中一`」与「重招架单拍 `W <= 19` 且带 `[命悬一线]` 不抹空槽 C」断言，重跑 WSL 门禁与 `content:build` 后通知 `@v114-cr-aesthetic` 即刻复跑验证并签署 `WAVE1-SIGN-OFF: PASS`。

---

## 五、Round 2 真实引擎复跑实证与终签（`#1120`）

针对 `v114-wave1-dev` 提交的 Wave 1 R2 修订，在 WSL `Ubuntu-24.04` 下用同一套 `tsx` 实跑脚本全量复跑 **11 类实战场景、400+ 个真实 `combat_turn` 区块**并逐行核验 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1515-L1600) 与 [patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L65-L100)，全部 R1 缺陷（`2×P1 + 3×P2`）均已 100% 闭环：

### 5.1 R1 缺陷逐条复跑实证表

| 编号 | 级别 | R2 实跑前后量化对比与真实战报凭证 | 状态 |
| :--- | :---: | :--- | :---: |
| **`W1-AES-P1-01`** | **P1** | 369 拍实跑 `GRAMMAR_LIANZHONG_YI` 由 **`69` → `0`**；全 15 门多段命中 1 击均自然落入 `m[2]` + `命中一X`，实跑样本：`白沉霜连架带闪，仅左肩中了一招。 \|\| {emphasis:命中一招 · 轻掠未深}——略添擦痕。`、`攻防瞬息，白沉霜仅左足挨了一鞭。 \|\| {emphasis:命中一鞭 · 轻掠未深} [warn:自滞一合]`。 | **CLOSED** |
| **`W1-AES-P1-02`** | **P1** | 369 拍实跑 `BEAT3_WRAP_REPLAY` 由 **`5` → `0`**、`BEAT3_OVER_19` 由 **`5` → `0`**；白沉霜 T13 重招架由 `R=5L W=20` 压回 **`R=4L W=18`**（`{parry:招架卸力}——兵锋巨震，虎口发麻微退。`）；危急重招架完整保留沉劲触感不抹空，实跑样本：`{parry:招架卸力}——腕臂发麻微退。 [danger:命悬一线]`（`W=17.34 <= 19`）、`{parry:招架卸力}——双臂酸麻微浮。 [danger:命悬一线]`。 | **CLOSED** |
| **`W1-AES-P2-01`** | **P2** | 白沉霜同档（tier 4）连续 7 次命中按回合稳定轮换（`衣角微震，步势略沉` → `再添浅创，眉峰微锁` → `身形微晃，下盘尚稳`），相邻回合 exact repeat 由 **`1` → `0`**。 | **CLOSED** |
| **`W1-AES-P2-02`** | **P2** | 369 拍实跑 `BEAT2_BEAT3_OVERLAP` 由 **`20` → `0`**；实跑 T2：`你拆解难全，右腿、面门已挨四剑。` / `{damage:连中四剑 · 险象环生} [warn:敌滞一合]`，零同拍回声。 | **CLOSED** |
| **`W1-AES-P2-03`** | **P2** | 白沉霜 T14 双印章危急拍由被裁空恢复为完整警示句：`{damage:险象环生}——须急谋脱险 [danger:命悬一线] [warn:迟缓]`（`R=4L W=17.96 <= 19`）。 | **CLOSED** |

### 5.2 最终签字

**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**

Wave 1 真实引擎叙事爽感、纯文字意境、持械/徒手隔离、回放控密与防堆砌质量全部达标，批准封存 Wave 1 并推进 Wave 2 前端排版与三主题 `360×780 @ 2x` 真机实拍验真；现静默待命承接 Wave 2 与实机截图 CR。
