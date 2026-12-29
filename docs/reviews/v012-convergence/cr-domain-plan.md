# 《武侠文字坛（wuxia-mud）》`v0.1.2` 第一性原理收敛总纲 — 独立领域与体验交叉审查报告（cr-domain）

> **审查角色**：`cr-domain`（领域还原、第一性原理防死锁、数值防套利与手机端体验独立审查员 · `Gemini Neon XHigh`）  
> **审查任务**：`20261229_first_principles_convergence`（Board `#316`）  
> **被审文档**：
> 1. 支柱一：[v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md)（`@resource-architect`，`50,366 B`，`316` 行）
> 2. 支柱二：[v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md)（`@mobile-architect`，`52,563 B`，`272` 行）  
> **一手实码核对基线**：`content/core/{balance,basic-skills,naming}.yaml`、`content/packs/anping_demo/{npcs,dialogues}.yaml`、`packages/engine/src/{cultivation,stats,combat,queries}.ts`、`apps/mobile-web/src/ui/{CharacterCreateView,PureTextOverlaySheet}.tsx`、`apps/mobile-web/src/styles/tokens.css`。

---

## Round 1 独立交叉审查（2026-12-29）

### 1. 审查结论与总览

- **Round 1 裁决**：**`SIGN-OFF: CHANGES_REQUESTED`**
- **问题统计**：**`P0 = 0`，`P1 = 4`，`P2 = 1`**
- **洁净室与卫生自动门禁核验（一手核查通过）**：
  - [v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md)：`bom=False`、`crlf=0`、`emoji=0`、`ip_hits=0`。
  - [v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md)：`bom=False`、`crlf=0`、`emoji=0`、`ip_hits=0`。
- **正向肯定（已核实的高价值收敛成果）**：
  1. **5 元正交资源与命名收敛极干净**：`气血 / 内力 / 潜能 / 经验 / 银两`（彻底剔除饱食、饮水、法力与茅山/万兽，零新增体力/专精点，且 1:1 零升版兼容 `SaveEnvelope v1`）完全符合《英雄坛说》灵魂与奥卡姆剃刀。
  2. **零选择无缝本地时间挂机模型大胜旧方案**：砍掉旧版手动闭关开关与 3 模式切换，改为默认常开、严格下取整（`cappedSec >= 60 && deltaPot >= 1` 无吞零头防碎片套利）、`GameState` 零时间戳、`SaveEnvelope.extensions` + `<96 B` 同步 `wuxia_auto_meta_v1`、战斗冻结/对话延后、手动槽/`WXM1` 隔离，既让 `[休整]` 抽屉极限瘦身到 2–3 行，又顺手删掉 `~30.2 KB` 死源码释放充足包体余量。
  3. **全屏减法切口精准**：清除 `naming.yaml#L86-L110` 过时茅山/万兽警告、创角页区分 `【自动卷宗】` vs `（定格）`、删 `skills` 页重复 `静修与闭关`（并保留 `#L710-L714` `isInjured` 提示）与 `offline-seclusion-bar`，均属直击要害的高 ROI 减法。
- **需阻塞修复的核心原因**：经逐行对照 `anping_demo` 实码数值、`tokens.css` 盒模型与手机首小时真实路径推演，发现 **4 处 P1 级死锁/数值断层/排版截断/体验遗漏**，必须在施工前在两份文档中闭环收敛。

---

### 2. Round 1 逐项审查发现（按严重级别排序）

#### `CONV-D1-01` [P1 阻塞 · 第一性原理死锁：`potential === 0` 时“有内功打不了坐、有招式演不了武”且与 `AUTO_RECOVER` 指引自相矛盾 + `STUDY_POT_SKILL` 缺 `allow_practice` 防越权锁]

- **责任作者**：`@resource-architect`（[v012-resource-and-idle-convergence.md#L130-L220](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md#L130-L220)、[#L279-L295](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md#L279-L295)）+ `@mobile-architect`（[v012-ux-simplicity-and-ops-audit.md#L97-L165](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md#L97-L165)、`U4`）
- **一手实码与新手路径核验**：
  1. **开局即撞 `pot === 0` 打坐死锁**：现网开局 `initial_pot = 100`（[balance.yaml#L16](file:///D:/projects/wuxia-mud/content/core/balance.yaml#L16)），且 `v0.1.2` 请教默认 **`一键学满`**（天然会把玩家潜能一次性花至 `potential === 0`）。当新手向周教头学会《归元吐纳功》并点完 `[请教 基本内功 一键学满]` 后，此时 `hasActiveSectForce === true`、`maxfp === 0`、`fullFp >= 50`、`potential === 0`：
     - `AUTO_RECOVER`（`U4`）向玩家提示：**「内力上限尚为 0，请先点一次『打坐冲关』凝炼内力」**；
     - 玩家依指引点开 `[休整]` 的 `[打坐冲关]`，却因方案 3A 要求消耗潜能而**被拒单（潜能不足）**——形成直接自相矛盾的死锁闭环！
     - 且支柱一 §2.3 自己测算出方案 3A 全周目累计仅消耗 **`517` 潜能**（不足全周目潜能需求的 `1.1%`），几乎没有真实经济回收意义，却制造了违背《英雄坛说》经典直觉（“有门派内功站安全区居然不能打坐”）的高频卡手，并额外破坏既有 `meditateFp` 0 潜能单测契约。
  2. **`PRACTICE_SKILL` 改耗潜能后的双锁挫败**：在《英雄坛说》中，玩家花完潜能请教 `基本剑法` 升至 15 级（`pot === 0`）后，下一步本应打开 `[武学]` 用 `0` 潜能演练《清风剑法》追平 `基本剑法`；当前方案把 `PRACTICE_SKILL`（`1.5x`）与 `STUDY_POT_SKILL`（`1.0x`）全部绑死 `pot >= 1`，导致 `pot === 0` 时两档均灰显不可用。
  3. **`STUDY_POT_SKILL` 漏写 `allow_practice === true` 硬门控**：[PureTextOverlaySheet.tsx#L649](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L649) 对全部 `canEquip` 武学（包括 `allow_practice: false` 的《归元吐纳功》等门派内功心法！）均渲染了演练按钮；支柱一 §2.3 环节二 #1 未在 `STUDY_POT_SKILL` 显式写死 **`def.practice_constraints.allow_practice === true && !def.is_basic`**，若施工期仅按 `!sk.canPractice && lv < basicLv && exp >= expGate` 切按钮，会意外允许门派内功心法或不可自演绝学在野外借 `STUDY_POT_SKILL` 绕过师父传授上限升级！
- **修改验收标准**：
  1. **彻底消除 `[打坐冲关]` 的 `pot === 0` 死锁（将 `0` 潜能打坐升格为默认主路径，而非放进备选 3B！）**：
     - 明确在两文确立：**安全静地且无内伤的 `[打坐冲关]`（`MEDITATE_FP`）严格保持 `0` 潜能**（借 `+1 maxfp` 解析步进推进经典虚拟时钟一步直冲 `fullFp`），**绝不以 `pot >= 1` 锁死打坐**！通用「潜能」通过 `[请教]` 抬高 `基本内功` 与 `门派内功心法` 决定 `fullFp = forceEffLv * 10` 天花板，已天然贯通内力成长；若需保留「险地/带内伤/不增年岁速冲 `maxfp`」的通用便利通道，可仅将其作为额外分支 `[潜能凝气]`（或在无内伤安全区时默认走 `0` 潜能 `[打坐冲关]`），确保 `pot === 0` 永远不死锁且 100% 对齐 `AUTO_RECOVER` 指引。
  2. **明确化解招式精进在 `pot === 0` 时的断档（两文择一统一闭环）**：
     - **方案甲（保留 `PRACTICE_SKILL` 省潜能 `1.5x`）**：明确在 `pot === 0` 时给直白指引（`潜能已尽，可切磋/除恶或离屏历练攒潜能`），且必须配合下文 `CONV-D1-02` 确保安平镇新手全阶段都能通过 `0` 潜能 `[切磋]` 推进招式；
     - **方案乙（纯英雄坛经典 `0` 潜能演武）**：保持 `PRACTICE_SKILL` 为 `0` 潜能手动专项（须齐备 4 项经典武侠约束 + 推进虚拟时钟，定位为“条件齐备时免潜能省资源”），而 `STUDY_POT_SKILL` / `LEARN_SKILL` 为通用潜能路径（免苛刻约束、随点随升、`请教` 可直达师父上限）。
  3. **锁死 `STUDY_POT_SKILL` 边界并清掉心法死按钮**：两文明文规定 `STUDY_POT_SKILL` 仅对 **`allow_practice === true && !is_basic`** 的武学开放；对 `allow_practice === false` 的非基础武学（如《归元吐纳功》），`skills` 页直接**移除**灰显演练钮、仅附 1 行浅字 `须向师长请教`。

---

#### `CONV-D1-02` [P1 阻塞 · `grantSparMasteryInPlace`（切磋喂招）经实码精算暴露双重失衡：安平镇新手 `Lv 6..25` 全图 0 有效目标 + 中后期友好 NPC 无限无损刷满反噬演武]

- **责任作者**：`@resource-architect`（[v012-resource-and-idle-convergence.md#L140-L185](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md#L140-L185)）+ `@mobile-architect`（[v012-ux-simplicity-and-ops-audit.md#L165,#L190](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md#L165)）
- **一手实码逐级精算证据**（[npcs.yaml#L45-L115](file:///D:/projects/wuxia-mud/content/packs/anping_demo/npcs.yaml#L45-L115)、[stats.ts#L345-L495](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L345-L495)、[basic-skills.yaml#L170-L200](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml#L170-L200)）：
  1. **安平镇新手 `Lv 6..25` 全图死区（100% 实码复算）**：
     - `npc_evil_ruffian`（疤面恶徒）：`basic_unarmed 6 / dodge 4 / parry 4` → `attackEff = 3, defenseAvg = 2` → **`enemyComposite = floor((3 + 2) / 3) = 1`**（`realmIndex = 0`）；
     - `npc_wu_instructor`（周教头）：`basic_sword 30 + qingfeng 25` → `attackEff = 40, parryEff = 40, dodgeEff = 15` → **`enemyComposite = 22`**（`hp 260, exp 3500`，新手前期必败）；
     - 玩家刚学会《清风剑法》`Lv 5`（前置 `basic_sword 5`，`effLv = 7`）：① 按现方案锁 `4)` 须 `maxfp >= 7 * 10 = 70`，但刚学会的《归元吐纳功》`Lv 5` 的 `fullFp` 仅 `50 < 70`，首场就吃闭门羹；② 只要《清风剑法》升 **1 级到 `Lv 6`**（`basic_sword 6 + qingfeng 6` → `attackEff 9, parryEff 6` → `playerComposite = 4`），按锁 `3)` `floor(4 * 0.6) = 2 > 1`，**`疤面恶徒` 立刻被拒（“对手身手与你悬殊”）！** 从 `Lv 6` 直到能赢 `composite = 22` 的周教头（`Lv 25+`）的整个安平镇成长期，**全镇居然找不到 1 个能触发切磋喂招的 NPC！**
  2. **中后期友好 NPC 无限 0 成本刷满架空演武与除恶**：
     - 一旦进入 Pack 1–3 出现可稳定战胜的同阶友好师兄/教头，按现公式 `P_spar = max(45, potPerHour(r_eff))`（单场给 `540 ~ 25,080` 进度 = 等价同时间决斗的 **`1.50x ~ 1.85x`**），叠加 `preSpar` 战后满血满内 **0 药耗、0 战损、0 冷却、无限连点**，玩家只需站在同一友好 NPC 面前连点 3–6 次 `[切磋]`（约 90 秒），即可 `0` 潜能把招式一路白冲 10 级追平 `basicLv`——反而把 `[演武专练]`（`1 pot -> 1.5x`）与 `[潜能研习]`（`1 pot -> 1.0x`）彻底架空，并退化为“站师兄面前疯狂连点切磋”的新点击器！
- **修改验收标准**：
  1. **彻底消除 `anping_demo` `Lv 5..25` 死区**：
     - 对 `role_tag === 'teacher'`（或 `enemyComposite > playerComposite` 的高阶教习/师门长辈）增设纯武侠**「师长指点喂招」**：切磋撑满 **`>= 3` 回合**（即便惜败 `spar_loss`，非逃跑/收手）亦可得约 **`50%~60%`** 拆招心得（`preSpar` 同样满态复原），让新手在安平镇找周教头对练真正有正反馈；
     - 同时对初入江湖阶段（`playerComposite <= 6`）将对手实力下限平滑为 `enemyComposite >= 1`，避免 `Lv 6` 刚起步就被疤面恶徒一刀切断。
  2. **给 `切磋喂招` 增加清晰防刷节制阀（守住与演武/除恶的生态平衡）**：
     - 合理收敛单场 `P_spar` 强度（或加入清晰的虚拟时间推进 + 同对手递减/虚拟日次数或冷却节制，例如单场推进适量虚拟时辰 `post_combat_sec` 且收紧同阶单场进度至“真手动切磋 1 场省下约 15%~25% 刷怪/潜能成本，但绝不能 90 秒无限无损连刷替代演武与除恶”），并在支柱一更新经复算的 4 阶段对账表。

---

#### `CONV-D1-03` [P1 阻塞 · 按钮文案“手游数值公式味”偏重，且在 `360px @ 21px` 下存在 `.rest-cmd-meta` 严重截断与 `skills` 按钮折行隐患]

- **责任作者**：`@mobile-architect`（[v012-ux-simplicity-and-ops-audit.md#L100-L175](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md#L100-L175)）+ `@resource-architect`（[v012-resource-and-idle-convergence.md#L250-L275](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md#L250-L275)）
- **一手实码排版证据**（[tokens.css#L243-L246](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L243-L246)、[PureTextOverlaySheet.tsx#L620-L660](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L620-L660)）：
  1. **`[休整]` 抽屉 `21px` 截断实算**：`.rest-cmd-row` 在 `360px` 屏内净宽约 `312px`，`.rest-cmd-title` 带有 `white-space: nowrap; flex: 0 0 auto;`。两文草图将左标题定为 **`打坐冲关 · 专项2倍效`**（10 字，`21px` 字号下宽约 `~200–210px`），右侧副标 **`耗 2X 潜能 → 上限 A→B · 无伤回镇打坐加双倍`**（22 字）只剩不到 `95px`，必然被 `text-overflow: ellipsis` 截成残废的 `耗 2X 潜能…`！
  2. **`skills` 页单卡按钮挤行**：单卡 `row-wrap` 同行已含 `激发` + `配为招架` + 主钮，主钮塞入 **`演武专练 · 1.5倍效`**（9 字）在 `360px @ 21px` 下会挤折到次行。
  3. **文字气质失真**：`专项2倍效`、`通用1倍`、`1.5倍效`、`0潜能涨招式` 带有浓厚的手游数值公式腔，偏离《武侠文字坛》朴素古风与“直白不造黑话”原则。
- **修改验收标准**：
  - 两文将所有高频按钮标题统一收敛为 **`<= 4` 字朴素纯武侠动词**，将“通用 vs 专项（更省/加得多）”用人话自然写在紧凑副标或单行浅注中（保证 `360px @ 21px` 下左右双栏完整可读不截断、单卡不折行）：
    - `[休整]` 抽屉：标题 `一键调息`（副标 `全复气血与内力`）、标题 `打坐冲关`（副标 `静室破境 · 直冲 A→B`；如含通用潜能辅助则 `潜能凝气` 副标 `速冲 A→B · 不增岁`）、标题 `客栈宿歇`（副标 `免费全复伤内`）；
    - `skills` 页单卡：主钮仅 4 字 **`演武专练`**（副注 `省三成潜能` 或 `免潜精进`）或 **`潜能研习`**（副注 `通用直升 · 疗伤配兵后演武更省`）；
    - NPC 抽屉：标题 `请教武艺（潜能 X）`，`[切磋]` 副标 `无损喂招`。

---

#### `CONV-D1-04` [P1 阻塞 · 创角页删 `sect_tianshi` 后 `颖悟` 预设失配 + 离屏归来“自动复外伤/内力”在摘要中失声]

- **责任作者**：`@mobile-architect`（[v012-ux-simplicity-and-ops-audit.md#L30-L95](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md#L30-L95)）+ `@resource-architect`（[v012-resource-and-idle-convergence.md#L110-L120,#L255](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md#L110-L120)）
- **一手实码核验**：
  1. [CharacterCreateView.tsx#L27-L33](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L27-L33) 的第 4 预设 **`颖悟 { str: 14, agi: 18, int: 28, bon: 20 }`** 原先专为 `sect_tianshi`（`int >= 28`）硬门槛定制；删除 `sect_tianshi` 后，现存 7 支纯武侠流派无一要求 `int >= 28`（`逍遥散人` `int >= 22`，`玄真观` `int >= 21, bon >= 21`），导致选 `颖悟` 反倒以 `bon: 20` 差 1 点错过道家内宗 `玄真观`、且 `str: 14` 偏脆。同时删除唯二 `hard_innate_gate: true` 门派后，`CharacterCreateView.tsx#L86-L90` 的 `gateWarnings` 恒为空，须明确是否保留为纯数据驱动扩展钩子。
  2. 支柱一 §2.2 规定 `RESOLVE_IDLE` 结算时顺手把 `hp` 回满至 `maxhp`、`fp` 补至 `Math.max(fp, maxfp)`（严禁洗内伤），但两文归来 1 行摘要均只印 `潜能 +X · 经验 +Y · 银两 +Z两`，未交代血内恢复状态——玩家若带伤下线归来突然发现外伤回满而内伤仍在，会缺乏清晰反馈。
- **修改验收标准**：
  1. 在 [v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md) §1.1 将 `颖悟` 预设微调为纯武侠适配值 **`{ str: 16, agi: 18, int: 25, bon: 21 }`**（同时契合 `玄真观` 与 `逍遥散人`，仍保留高悟性读书优势），并明确 `gateWarnings` 保留为纯数据驱动零开销扩展点；
  2. 两文同步补充离屏归来摘要的条件尾注：当本次离屏实际恢复了外伤或内力时，于摘要中附简短 1 句 `· 气血内息已调匀`（若仍余内伤则附 `· 尚余内伤`；满血满内离屏则零多余字）。

---

#### `CONV-D1-05` [P2 建议优化 · 2 处细粒度展示与测试口径完善]

- **责任作者**：`@mobile-architect`
- **具体项**：
  1. **人物页资粮行 `银两 0 两` 恒显**：现网 [PureTextOverlaySheet.tsx#L459](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L459) 在 `gold === 0` 时隐藏银两；建议随三元正交资粮行 **`经验 X · 潜能 Y · 银两 Z 两`** 改为恒显（`0 两` 也稳位展示），避免花光钱后资源行突然少一项。
  2. **移出创角主面 `命数 {seed}` 后的确定性默认留口**：确认删除主面按钮后 `CharacterCreateView` 默认仍沿用确定性种子 `20261228`（或仅在展开 `粘贴密令恢复` 折叠区时提供轻量切换），不破坏既有确定性开局单测。

---

### 3. Round 1 移交说明与 Round 2 复核约定

- **待修复责任归属**：
  - `@resource-architect`：修订 [v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md) 闭环 **`CONV-D1-01`、`CONV-D1-02`、`CONV-D1-03`、`CONV-D1-04`**；
  - `@mobile-architect`：修订 [v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md) 同步闭环 **`CONV-D1-01`、`CONV-D1-02`、`CONV-D1-03`、`CONV-D1-04`、`CONV-D1-05`**。
- **Round 2 复核门禁**：两位作者对齐修订并 `@cr-domain` 后，本审查员将逐条复核两文实码数值闭环、跨文档一致性与洁净室/UTF-8 LF/0 Emoji 门禁，确认 `P0 = 0, P1 = 0` 后签发 `SIGN-OFF: PASS`。

---

## Round 2 独立复核与最终签收（2026-12-29）

### 1. 复核对象与自动化门禁核验

- **复核版本**（Board `#319`、`#320` 全量修订后逐行通读核验）：
  1. 支柱一 [v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md)：`58,006 B`，`329` 行，`bom=False`、`crlf=0`、`emoji=0`、`ip_hits=0`（线上 UI 文案 0 残留公式腔）。
  2. 支柱二 [v012-ux-simplicity-and-ops-audit.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ux-simplicity-and-ops-audit.md)：`63,609 B`，`289` 行，`bom=False`、`crlf=0`、`emoji=0`、`ip_hits=0`（全篇 0 残留公式腔）。

### 2. Round 1 问题逐项复核闭环表（5/5 CLOSED）

| 编号 | 原级别 | 复核验证结果与两文证据落点 | 状态 |
| :--- | :---: | :--- | :---: |
| **`CONV-D1-01`** | **P1** | 两文显式撤回旧版方案 3A 默认打坐耗潜能，确立 `MEDITATE_FP { mode?: 'breakthrough' \| 'condense' \| 'refill' }`：① 安全无伤默认 `[打坐冲关]`（`'breakthrough'`）严格 **`0` 潜能**原子破境步（兼容 `stepBatch(maxSteps: 2/10)` 与 CLI `打坐 12`，前端走 `runInstantBatch(50000)` 解析步进 `<0.8 ms` 一步直冲 `fullFp`），彻底根除 `potential === 0` 与 `AUTO_RECOVER` 死锁；② `'refill'` 永免潜能回 `fp -> maxfp`；③ `'condense'` 明确用于险地/带伤/冻年岁通用速冲；④ `STUDY_POT_SKILL` 首行硬锁 `allow_practice === true && !is_basic`、`MAX_STUDY_TICKS = 20_000`、单条 `recentLogs`，`skills` 页对《归元吐纳功》等不可自演心法彻底删去灰显演练钮改为浅字 `须向师长请教`；§四拍板项 #3 清晰列出「演武专练省三成潜能 vs 怀旧 0 潜能」。 | **CLOSED** |
| **`CONV-D1-02`** | **P1** | 复算闭环确认：① `anping_demo` 新手死区彻底消除——切磋内力门槛柔和为 `maxfp >= floor(effLv * 5)`（`Lv 5` `effLv=7 -> 35 <= 50` 立即可用）、`playerComposite <= 6` 平滑放宽下限至 `enemyComposite >= 1`（`Lv 6..12` 疤面恶徒持续可用）、对 `role_tag === 'teacher'` 或 `enemyComposite > playerComposite` 师长/前辈撑满 `c.round >= 3` 即便 `spar_loss` 惜败亦得 `50%` 心得（新手找周教头 `r_eff=2` 撑 3 合惜败即得 `9` 潜当量 = `108` 进度）；② 6 秒无限宏刷漏洞彻底封堵——`P_spar` 回调至 `max(12, round(0.25 * potPerHour(r_eff)))`、`c.round >= 3`、写入纯虚拟时钟同人冷却 `state.vars['spar_cd_' + npc.id] = virtualTimeSec + 300`（1 时辰，零系统时钟零升版）及逐级重检 `basicLv/exp/maxfp` 墙，4 阶段对账表已全部重算核平。 | **CLOSED** |
| **`CONV-D1-03`** | **P1** | 两文高频按钮全部去除手游公式腔并严守 `<= 4` 字纯武侠短标题（`一键调息`/`打坐冲关`/`潜能凝气`/`客栈宿歇`/`卧榻小憩`/`演武专练`/`潜能研习`/`切磋`）+ 朴素人话短副标（`全复气血与内力`/`免潜破境 · 上限 A→B`/`演武省三成潜能`/`无损喂招`）；`360×780 @ 21px` 下左标题仅占 `~84px`，右侧副标留足 `~220px` 空间，零截断、零单卡挤行。 | **CLOSED** |
| **`CONV-D1-04`** | **P1** | ① 创角 `颖悟` 预设两文同步调为 `{ str: 16, agi: 18, int: 25, bon: 21 }`（总和 `80`，同时契合 `玄真观` 与 `逍遥散人`），并明文保留 `gateWarnings` 为纯数据驱动扩展钩子；② `RESOLVE_IDLE` 归来 1 行摘要已补齐条件复伤尾注（实际恢复外伤/内力附 `· 气血内息已调匀`，余内伤附 `· 尚余内伤`，满态零多余字）。 | **CLOSED** |
| **`CONV-D1-05`** | **P2** | ① 人物页资粮行 `经验 X · 潜能 Y · 银两 Z 两` 明确 `0 两` 亦恒显防跳行；② 移出创角主面 `命数` 按钮后明确代码内继续沿用确定性默认 `seed = 20261228`（零破坏确定性开局单测）。 | **CLOSED** |

### 3. 跨文档一致性与工程侧合流项确认

- **两文 100% 拉齐确认**：5 元正交命名（`气血 / 内力 / 潜能 / 经验 / 银两`）、精确命令集（`RESOLVE_IDLE / STUDY_POT_SKILL / PRACTICE_SKILL / MEDITATE_FP / AUTO_RECOVER / START_COMBAT(spar)`）、前台防双领 4 条完备不变量（含 `r=0` `100s/164s` 实算边界与 `[休整]` 静态注脚修正）、`SaveEnvelope v1` 零升版契约、`152.1 ~ 153.1 KiB < 153,600 B` 字节账本与 3 项用户拍板项（`8h/12h`、`潜能/武学修为`、`演武专练省潜能/怀旧 0 潜能`）均已完全同步。

### 4. Round 2 最终裁决

- **残余问题统计**：**`P0 = 0`，`P1 = 0`，`P2 = 0`**
- **最终签收**：**`SIGN-OFF: PASS`**（准予与 `@cr-engineering` 汇合封存并呈报用户拍板 3 项轻量口径后启动 `v0.1.2` 施工）

