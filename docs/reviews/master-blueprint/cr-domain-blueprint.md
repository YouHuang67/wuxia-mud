# 《武侠文字坛（wuxia-mud）》全项目单一真理源总纲 — 独立领域与玩法一致性交叉审查报告（cr-domain）

> **审查角色**：`cr-domain`（领域还原、玩法一致性、洁净室合规与用户决策清晰度独立审查员 · `Gemini Neon XHigh`）  
> **审查任务**：`20261229_project_master_blueprint`（Board `#339`）  
> **被审文档**：
> 1. 唯一单一真理源总纲：[MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md)（`@mobile-architect`，`42,463 B`，`237` 行）
> 2. 跨文档冲突与实码漂移审计台账：[PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md)（`@conflict-auditor`，`56,886 B`，`244` 行）
> 3. 全部 8 份历史文档的 `L2` 零行偏移顶部状态标记（`08-hero-lore`、`m1-content`、`m1-skills`、`m1-extensibility`、`hero-altar-ops`、`v012-ops`、`v012-resource`、`v012-ux`）。  
> **一手实码核对基线**：[naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml)、[effects.ts#L504-L514](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L504-L514)、[save.ts#L1-L25](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L1-L25)、[content-schema.test.ts#L80-L125](file:///D:/projects/wuxia-mud/packages/content-schema/tests/content-schema.test.ts#L80-L125)、[cr-round1-regressions.test.tsx#L550-L600](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L550-L600)。

---

## Round 1 独立交叉审查（2026-12-29）

### 1. 审查结论与总览

- **Round 1 裁决**：**`SIGN-OFF: CHANGES_REQUESTED`**
- **问题统计**：**`P0 = 0`，`P1 = 2`，`P2 = 1`**
- **全量 10 份文档自动化门禁核验（一手核查通过）**：
  - `MASTER-BLUEPRINT.md`（`42,463 B / 237 行`）与 `PLAN-DRIFT-AUDIT.md`（`56,886 B / 244 行`）：均 **`bom=False`、`crlf=0`、`emoji=0`、`ip_hits=0`、`formula_jargon=0`**；
  - 全部 8 份历史文档：`10/10` 均 **`bom=False`、`crlf=0`、`emoji=0`**，且全部确认仅在 `L2` 替换单行顶部状态标记（准确反映审计评级并双向链接 `MASTER-BLUEPRINT.md` 与 `PLAN-DRIFT-AUDIT.md`，正文零偏移）；
  - 洁净室核查：全项目 6 大纯武侠门派 + 逍遥散人、49 门武学、5 元资源与全屏极简 UI 均 100% 独立原创，零第三方版权专名、零玄幻法术/变身残留、零手游数值公式腔。
- **正向肯定（高度认可的统合质量）**：
  1. **跨文档历史包袱清零彻底**：四代挂机演进（旧手动闭关 → Tier C 禁挂机 → 仅离屏抹平 → 全天候持续周天心法挂机 + `ZHOUTIAN-CR-01..04`）、M1 7 件茶饭转脱战 `+hp/+fp` 并砍微醺醒酒丸、老水井纯风物化、`Gate-M5` 重校（`5..15 / 10..28` 合 + 招架全周期零副作用）、44 节点 / 59 NPC / 49 武学与 AST `14/21` 终态、10 条防错读红线均严丝合缝。
  2. **用户决策减负极佳**：将此前散落 4 文的 10 项待确认项去重收口为 1 张 5 项轻量开关表，默认推荐高度契合《英雄坛说》骨架与手机碎片体验。
- **需阻塞修订的 2 项实码/数值细粒度缺口**：一手对照实码测试与改基底后的精确算术，发现 2 处会在 `v0.1.2` Wave 1/2 施工期直接引发单测爆红或改错代码行的 P1 隐性断层，须在封存前修平。

---

### 2. Round 1 逐项审查发现（按严重级别排序）

#### `MB-D1-01` [P1 阻塞 · 用户拍板卡 #4「默认取消门派性别硬锁」与 `naming.yaml` 门派简介及 `cr-round1-regressions.test.tsx#L567-L578` 存在直接口径与红灯冲突]

- **责任作者**：`@mobile-architect`（[MASTER-BLUEPRINT.md#L222](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md#L222)）+ `@conflict-auditor`（[PLAN-DRIFT-AUDIT.md#L226](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md#L226)）
- **一手实码证据**：
  1. [MASTER-BLUEPRINT.md#L222](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md#L222) 拍板项 #4 默认推荐「**取消性别硬锁（同步将 `naming.yaml#L15,#L27` `gender_lock` 置 `null`）**」，标注生效波次 `v0.1.2 / M2`、切换成本 **`改 naming.yaml 2 行`**；
  2. 实核 [content/core/naming.yaml#L14-L15,#L25-L27](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L14-L27)：
     - `sect_bagua` `L14` `style_summary` 写着 **`门规仅纳男徒`**；
     - `sect_huajian` `L25` `style_summary` 写着 **`隐世女侠门庭`**；
     若仅改 2 行 `gender_lock: null` 而不同步改这 2 行 `style_summary`，会导致创角/百科文案与实际拜师规则自相矛盾；
  3. 实核 [apps/mobile-web/tests/cr-round1-regressions.test.tsx#L567-L578](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L567-L578)：
     - `L567` 强断言默认男性 `20/20/20/20` **`expect(idealMale.textContent).not.toContain('花间阁')`**，`L576` 切女性后 `expect(...).toContain('花间阁')`；
     - 而 [v012-ux-simplicity-and-ops-audit.md#L248](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md#L248) 仍要求维持 `且性别流派推荐（花间阁/八卦门）正常`！若按总纲拍板项 #4 默认推荐在 `v0.1.2` 把 `gender_lock` 置 `null`，男性 `20/20/20/20` 也会推荐花间阁，导致 **`cr-round1-regressions.test.tsx#L567` 立即爆红**！
- **修改验收标准**：
  - 在 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) §五 拍板项 #4（及 §四 `v0.1.2` 施工清单测试说明）与 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md) `DRIFT-12` #4 明确写清完整联动闭环：
    - 采纳默认推荐「取消性别硬锁」并在 `v0.1.2` 落盘时，须同步修改 **`naming.yaml#L14-L15` 与 `#L25-L27` 共 4 行**（同步微调八卦门/花间阁 `style_summary` 去除仅纳单性别措辞 + 置 `gender_lock: null`）并**同步更新 `cr-round1-regressions.test.tsx#L567-L578`**（创角页改为断言男女均可匹配 `赤莲教`/`花间阁`，同时保留对 `isSectCompatibleWithGender()` 纯函数的独立单测覆盖）；若用户改选备选「保留传统单性别门规」，则 `naming.yaml#L14-L27` 与该性别推荐断言保持不变。

---

#### `MB-D1-02` [P1 阻塞 · 两处实码/数值落点未彻底收口：`P_spar` 改锚 `basePot=28` 后缺少四阶段精确基准值（旧 `v012-resource` 仍标有效含旧 `36` 基底数）+ `effects.ts#L510` 行号实指向 `case 'maxfp'`]

- **责任作者**：`@mobile-architect`（[MASTER-BLUEPRINT.md#L112,#L168](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md#L112)）+ `@conflict-auditor`（[PLAN-DRIFT-AUDIT.md#L48,#L106,#L152](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md#L48)）
- **一手实码与算术证据**：
  1. **切磋喂招 `P_spar` 四阶段基准值换底脱节**：两文正确将 `grantSparMasteryInPlace` 公式锁死为 **`P_spar = max(12, round(0.25 * basePot/h))`**（锚定 `28 * tier(r) * pace`，绝不乘 `M_idle`），但 [PLAN-DRIFT-AUDIT.md#L48](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md#L48) 仍将 `v012-resource#L139-L225` 整体列为“仍有效”（其中四阶段切磋对账表基于旧 `36` 基底算得 `12 / 46 / 110 / 314` 与周教头 `19 / 9`），未在总纲补全改锚 `28` 基底后的新精确基准值：
     - `r = 0`（新手）：`max(12, round(0.25 * 28)) = 12`（胜 `144` 进度）；
     - `r_eff = 2`（安平武馆周教头，`tier = 2.06`）：`round(0.25 * 28 * 2.06) = 14`（胜 `168` / 撑 3 合惜败 `7` 当量 = **`84` 进度**，仍一步跨过 `Lv 5->6` 的 `36` 门槛！）；
     - `r = 6`（入门）：`round(0.25 * 28 * 5.14) = 36`（胜 `468` 进度）；
     - `r = 12`（二师）：`round(0.25 * 28 * 12.16) = 85`（胜 `1,275` 进度）；
     - `r = 24`（宗师）：`round(0.25 * 28 * 34.84) = 244`（胜 `4,880` 进度）。
     若不注明，Wave 1 施工代理照抄 `v012-resource` 的 `46 / 110 / 314` 写 `combat.test.ts` 会立即与 `28` 基底公式打架。
  2. **`effects.ts#L510` 行号偏差指向 `case 'maxfp'`**：实核 [packages/engine/src/effects.ts#L504-L514](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L504-L514)，`case 'fp'` 的真实行号是 **`#L504-L508`**（`p.fp = clampInt(p.fp + delta, 0, Math.max(p.maxfp * 2, p.maxfp))` 在 **`#L506`**），而 `#L510` 实为 `case 'maxfp'` 内的 `const oldFullHp = d.fullHp;`！[MASTER-BLUEPRINT.md#L168](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md#L168) 与 [PLAN-DRIFT-AUDIT.md#L106](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md#L106) 均沿用了过时行号 `#L510`。
- **修改验收标准**：
  1. 在 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) §2.2 ③ 切磋喂招条目中补列 **`28*tier` 基底下四阶段 `P_spar` 精确基准值（`r=0: 12` / 周教头 `r_eff=2` 胜 `14`·惜败 `7` / `r=6: 36` / `r=12: 85` / `r=24: 244`）**，并在 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md) §一 #7 同步标注 `v012-resource` 旧切磋算例表按旧 `36` 基底已由总纲取代；
  2. 将 [MASTER-BLUEPRINT.md#L168](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md#L168) 与 [PLAN-DRIFT-AUDIT.md#L106](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md#L106) 中的 `effects.ts#L510` 更正为精确锚点 **`effects.ts#L504-L508`**（`case 'fp'`，`L506`）。

---

#### `MB-D1-03` [P2 建议优化 · 2 处提升 SSOT 自洽可读性的轻微润色]

- **责任作者**：`@mobile-architect`
- **具体项**：
  1. **在 `MASTER-BLUEPRINT.md` §2.2 ② 补 1 行精确验算的离屏归来周天摘要模板**：例如新手配 5 级《归元吐纳功》（`33/43/20`）离线 `2时15分`（`8,100s`）：`周天运转（2时15分）：潜能 +74 · 经验 +96 · 银两 +45两（归元吐纳功 +19% · 不增年岁）`（含条件尾注 `· 气血内息已调匀` / `· 尚余内伤`），使总纲完全自洽、无需回翻旧稿照搬文案；
  2. **在 `MASTER-BLUEPRINT.md` §五 拍板项 #2 备选补 1 句人话解释**：对「怀旧 `0` 潜能演武」简注 `（演武免潜，仅基本功/心法/读书与应急研习耗潜能）`，帮助用户 1 秒理解两档手感差异。

---

### 3. Round 1 移交说明与 Round 2 复核约定

- **待修复责任归属**：
  - `@mobile-architect`：修订 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) 闭环 **`MB-D1-01`、`MB-D1-02`、`MB-D1-03`**；
  - `@conflict-auditor`：修订 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md) 同步闭环 **`MB-D1-01`、`MB-D1-02`**。
- **Round 2 复核门禁**：两位作者修订对齐并 `@cr-domain` 后，本审查员将逐条复核并确认 `0 BOM / 0 CRLF / 0 Emoji / P0=0, P1=0` 后签发 `SIGN-OFF: PASS`。

---

## Round 2 独立复核与最终签收（2026-12-29）

### 1. 复核对象与自动化门禁核验

- **复核版本**（Board `#342`、`#343` 修订后全量核验）：
  1. [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md)：`43,679 B`，`237` 行，`bom=False`、`crlf=0`、`emoji=0`、`ip_hits=0`、`formula_jargon=0`。
  2. [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md)：`59,534 B`，`244` 行，`bom=False`、`crlf=0`、`emoji=0`、`ip_hits=0`、`formula_jargon=0`。

### 2. Round 1 误判行号显式纠偏声明（遵循 `core-engineering.md` §2）

- 经 UTF-8 精确 1-indexed 逐行脚本复核：
  1. 显式撤回 Round 1 `MB-D1-02` #2 中关于“`effects.ts#L504-L508` 才是 `case 'fp'`、`#L510` 指向 `case 'maxfp'`”的行号目测偏移；真实源码中 `effects.ts#L500-L507` 为 `case 'maxhp'`，**`effects.ts#L508-L514` 确为 `case 'fp': {`（其中 `#L510` 恰为 `p.fp = clampInt(p.fp + delta, 0, Math.max(p.maxfp * 2, p.maxfp));`）**，`#L515` 起才是 `case 'maxfp'`。两文现已统一标注为无歧义区间 `[effects.ts#L508-L514]`（`case 'fp'`，`L510`）；
  2. 同步核实 `content/core/naming.yaml` 精确 1-indexed 行号：`sect_bagua` `style_summary + gender_lock` 为 **`#L14-L15`**，`sect_huajian` 为 **`#L26-L27`**（`#L25` 为 `headquarters: 栖霞峰`），两文修订后的锚点 100% 精确。

### 3. Round 1 问题逐项复核闭环表（3/3 CLOSED）

| 编号 | 原级别 | 复核验证结果与两文证据落点 | 状态 |
| :--- | :---: | :--- | :---: |
| **`MB-D1-01`** | **P1** | `MASTER-BLUEPRINT.md`（§四 `v0.1.2`、§五 #4）与 `PLAN-DRIFT-AUDIT.md`（§一 #8、`DRIFT-12` #4、§3.2 #6）已全部闭环：明确采纳默认推荐「取消性别硬锁」于 `v0.1.2` 落盘时，须同步修改 `naming.yaml#L14-L15` 与 `#L26-L27` 共 4 行（去单性别 `style_summary` 措辞并置 `gender_lock: null`）+ 同步更新 `cr-round1-regressions.test.tsx#L566-L578` 创角男女匹配断言（保留 `isSectCompatibleWithGender()` 独立纯函数单测）；选备选保留传统门规则上述 4 行 YAML 与断言不变。 | **CLOSED** |
| **`MB-D1-02`** | **P1** | ① `MASTER-BLUEPRINT.md` §2.2 ③ 与 `PLAN-DRIFT-AUDIT.md` §一 #7 / `DRIFT-05` / §3.1 均已补齐 `28*tier` 基底下四阶段精确 `P_spar` 基准值（`r=0: 12`、`r_eff=2` 周教头胜 `14`/惜败 `7`［`84` 进度］、`r=6: 36`、`r=12: 85`、`r=24: 244`），并显式将 `v012-resource#L184-L190` 旧 `36` 基底切磋表标为作废取代；② 两文已统一明确锚定 `[effects.ts#L508-L514]`（`case 'fp'`，`L510`），经一手逐行脚本复验无歧义。 | **CLOSED** |
| **`MB-D1-03`** | **P2** | `MASTER-BLUEPRINT.md` §2.2 ② 已补入精确验算的离屏 `2时15分` 摘要模板（`周天运转（2时15分）：潜能 +74 · 经验 +96 · 银两 +45两（归元吐纳功 +19% · 不增年岁）`）；§五 #2 备选已补清晰人话解释。 | **CLOSED** |

### 4. Round 2 最终裁决

- **残余问题统计**：**`P0 = 0`，`P1 = 0`，`P2 = 0`**
- **最终签收**：**`SIGN-OFF: PASS`**（全项目唯一单一真理源总纲 `MASTER-BLUEPRINT.md` 与冲突台账 `PLAN-DRIFT-AUDIT.md` 准予与 `#340` `@cr-engineering` 汇合不可变封存并呈报用户拍板）

