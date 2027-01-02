# `wuxia-mud` `v1.1.6` 独立用户体验、武侠意境与防杂乱红队审阅报告（Spec CR · UX）

- **审阅结论**：**`SPEC-SIGN-OFF: FAIL (P0=4, P1=6, P2=3)`**
- **审阅角色**：`v116-cr-ux`（独立用户体验、武侠意境与防杂乱红队挑战官；严格只读源码/规范/截图，零仓库代码/YAML/测试修改）
- **审阅基准**：
  - 冻结规格与总控台账：[v116-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-design-spec.md)（Spec v1.0）、[v116-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-control-ledger.md)
  - 调研底稿：[research-combat-status-tags.md](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/scratch/v116-analysis/research-combat-status-tags.md)、[research-unified-map-guidance.md](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/scratch/v116-analysis/research-unified-map-guidance.md)、[research-bounty-duels-and-escort.md](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/scratch/v116-analysis/research-bounty-duels-and-escort.md)、[research-bundle-slimming-budget.md](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/scratch/v116-analysis/research-bundle-slimming-budget.md)
  - 用户两张高清实机截图：[media_1798864898848_6433f1bb.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798864898848_6433f1bb.jpg)（`v1.1.5` 第 11 合切磋风百炼）、[media_1798862251692_66738208.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798862251692_66738208.jpg)（`百炼剑炉` 235.8 万经验仅 14,420 两卡炉）
  - 一手前端/引擎/数据核验：[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css)、[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)、[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts)、[wuxia-world.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/wuxia-world.bundle.json)

---

## 一、总评与签字裁决

### 明确结论

Spec v1.0 的整体方向高度贴合用户原话与 `v1.1.5` 极简纯文字美学：切磋保持 `0` 银两、24 流派真决斗、县衙补飞锚 + 7 室外快缉池、统一 BFS 轻功联运、双层机械/态势签与 Step 0 先瘦身后增量均切中要害。

但按**第一性原理 + 奥卡姆剃刀 + `0~1h/天` 轻松休闲节奏 + `360px` 窄屏洁癖**逐行对照真实代码、CSS 布局引擎与 44 节点实玩动线后，发现 **4 项 P0 级必改体验/视觉阻断缺陷** 与 **6 项 P1 级高摩擦/语义穿帮问题**。若直接按 Spec v1.0 实施，会在实机上直接复现：
1. 慢速托管观战时战斗顶栏每 1~2 秒上下弹跳 `±23px`、且 2 枚态势签是无法触发的死分支；
2. 同一张卡片同时挂着 `略受微伤` 与 `刚遭重创` 语义打架、以及 `回稳 1合` 与 `调息回稳` 同词同色撞名；
3. `360px` 窄屏罗盘（含新手出县衙第一步 `西·安平镇东街 赏`）在 Flexbox 居中溢出下直接把 `赏` 印章裁掉，且 `.gd-bar` 截断尾部步数、到房文案把下方人物行写反成「点上方」；
4. 刚从 `[引路接悬赏]` 抵达县衙并接下悬赏后，旧钉选反而劫持了刚接悬赏的 `[速行]`；打完悬赏真决斗哪怕只掉 1 点血若沿用既有伤势判定也会吞掉回衙 `[速行]`；且用户 `235.8万` 实机档打 20%~30% 动态悬赏时，还会弹出荒谬的「看不透深浅 / 建议先切磋试探」红字确认窗！

因此本次签字判定为 **`SPEC-SIGN-OFF: FAIL (P0=4, P1=6, P2=3)`**。全部 P0/P1 均有低字节、无存档破损的精确落地解药，修订至 Spec v1.1 后即可无阻断复审放行。

---

## 二、P0 阻断缺陷清单（必须写入 Spec v1.1 后方可开波）

### `UX-P0-01` 战斗态势签在慢速/托管实战会引发顶栏 `±23px` 频闪抖动，且存在 2 处代码死分支与实机第 11 合双卡清零漏洞

- **审阅维度**：打斗状态标签 · 托管/慢速播放体验与防晃眼
- **一手代码与截图实证**：
  1. **顶栏高度频闪弹跳（Layout Thrashing）**：[PureTextStatusHeader.tsx#L209](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L209) 仅在 `list.length > 0` 时渲染 `.vs-sts`（高约 `23px`）。对照 Spec §3.4（L155）的 14 枚触发条件，在最常见的普通攻防命中（`relTier = 0` 或 `1`，无破势/无多段/无重创）中，**攻守双方态势码均产出 `0`**。在用户实机图 [media_1798864898848_6433f1bb.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798864898848_6433f1bb.jpg) 同款的「托管 + 速度 慢 + 0 机械签」场景下：招架/闪避/吸气拍 `.vs-sts` 弹出把中区战报往下顶 `23px`，下一拍普通命中态势码归 `0` `.vs-sts` 消失把战报弹回 `-23px`，整场战斗中区文字不断上下弹跳，观感远比空卡更折磨眼睛。
  2. **实机第 11 合无法保住敌方态势、且极速模式直接吞掉「吸气」态势**：
     - [combat.ts#L2554-L2558](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2554-L2558) `resolveCombatInhaleInPlace` 推完无分拍吸气块后立即同步执行 `finishPlayerTurnInPlace`（敌方反击 3 拍）。
     - 因 Spec §3.4（L153）规定 `pt` 不入 `ActiveCombatState`，引擎发射吸气块时并不知道风百炼第 10 合的态势码，只能发 `[11, 0]`；若前端直接用新帧 `pt` 覆盖，风百炼卡片的态势签瞬间被清零（与 `#1197` L178/L191 宣称“敌方保留上合 `[刚遭重创]`”直接矛盾）。同时在 `instant` 极速模式下，UI 只读末条 `combat_turn`（即敌方反击帧），玩家的吸气态势完全不可见。
  3. **2 枚态势签实为死分支 + 1 枚全游仅 1 招触发**：
     - `13 变招易势`：[combat.ts#L2616](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2616) `resolveCombatSwitchSkillInPlace` 返回的是 `createNoticeBlock`（`kind: 'system_notice'`，无 `frameSnapshot`），根本无法携带 `pt`，而在下一招攻击时优先级 6 又会被任意攻防签覆盖，**实战中永远不会亮出**。
     - `14 退路受封`：[combat.ts#L2656-L2658](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2656-L2658) 脱战失败同样只推 `createNoticeBlock`（无 `frameSnapshot`）并立刻进入敌方反击回合，依然没有 `combat_turn` 帧承载 `pt`。
     - `1 燃脉搏命`：全仓 49 门武学经实盘核查仅 `skill_xiaoyao_chisha_claw` 的 `act_chisha_ranmai`（1 招）带 `self_hp_cost_pct > 0`，且战报正文已有红印章 `[燃脉自损]`。
- **精确可落地修订要求（Spec v1.1）**：
  1. **前端单侧态势保持协议（零存档变更，约 `+20 B` JS）**：约定 `CombatFrameSnapshot.pt` 为 `[selfCode, enemyCode]`，其中 **`0` 表示「本拍该侧态势未变更，沿用该侧上拍态势」**，**`-1` 表示「明确清除（如该侧 `hp <= 0` 或战初）」**。`gameStore` 在每次推进 `pFrame` / 扫取 `s.blocks` 时按侧合并有效 `pt`（遇 `> 0` 更新、遇 `-1` 清零、遇 `0` 沿用上拍，新战开始与离战重置为 `[0, 0]`）。这样第 11 合我方 `吸气平复` 发 `[11, 0]` 时，我方立刻切换态势、风百炼稳稳保留上合态势，且普通命中不再令 `.vs-sts` 反复消失引发 `±23px` 顶栏抖动！
  2. **按奥卡姆剃刀收敛态势词表为 12 枚全活真源签**：移除 2 枚无 `frameSnapshot` 的死分支（`13 变招易势`、`14 退路受封`——除非明确改写 [combat.ts#L2616](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2616) 与 [combat.ts#L2656](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2656) 产出带 `frameSnapshot` 的 `combat_turn` 块，否则绝不允许死标签进 Spec）及仅 1 招的 `1 燃脉搏命`（复用 `背水反扑` 或保留正文 `[燃脉自损]` 印章）；补入 1 枚高频中档受创签（见 `UX-P0-02` `受创吃痛`）与 1 枚高频常规攻势签（如 `稳步进招` / `锋芒渐露`），保证每场普通切磋/决斗前 2 合内双卡即可活起来且全程零高度跳动。

---

### `UX-P0-02` 同卡语义直接打架（`略受微伤` + `刚遭重创` 并在）与 `回稳 1合` / `调息回稳` 同词同色撞名

- **审阅维度**：打斗状态标签 · 防语义打架与低理解成本
- **一手代码实证**：
  1. **1% 擦伤触发 `刚遭重创` 荒谬冲突**：
     - Spec §3.4（L155）写明 `6 刚遭重创` 触发条件为「守方吃 `relTier >= 2` 或跨伤势档（`nextTier > prevTier`）」。
     - 查一手源码 [combat.ts#L866-L867](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L866-L867)：`relTier >= 2` 门槛仅 `dmg / fullHp >= 0.11`（11%）；而 `computeInjuryTierIndex` 为 11 细档（100% -> 99.9% 即 `prevTier = 0 -> nextTier = 1`），即便按 7 阶 `HP_SCALE`（[gameStore.ts#L307](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L307)），满血吃 **1 点轻伤（100% -> 99%）** 也跨入第 1 档 `略受微伤`。
     - 实机表现：同一张卡片右上角写着冷静的 **`略受微伤`**，左下角却赫然挂着朱红虚线 **`刚遭重创`**，自相矛盾！同理，`5 势如破竹` 在仅打掉对手 11% 血（对手仍 `略受微伤`）时即亮出，过于浮夸。
  2. **`背水反扑` 与 `[伤重垂危]` 双朱红视觉打架**：
     - Spec §3.4 将 `2 背水反扑`（自身 `< 30%` 血打出重手）定为 `.span-damage` 朱红色，与同卡右上角实底朱红 `[伤重垂危]`（`.hcb`）形成双红警报。但 `背水反扑` 表达的是「残血爆发反打」的进攻势头，用朱红易被误读为“又受了一次负面重击”。
  3. **`回稳 1合` 与 `调息回稳` 同词同色二义性撞车**：
     - Wave 2 刚刚在 `.vs-sts` 解封了机械签 **`回稳 1合`**（`.span-parry` 淡青，含义：刚脱定身、暂免定身）；同时又把态势签 `11` 命名为 **`调息回稳`**（同样 `.span-parry` 淡青，含义：吸气平复/战中服药）。当玩家刚脱定身随即吸气时，卡片直接并排显示两个淡青标签 **`[回稳 1合] [调息回稳]`**，语义严重混淆。
- **精确可落地修订要求（Spec v1.1）**：
  1. **`刚遭重创` 严卡重伤门槛**：仅当 `relTier >= 3`（单次实伤 `>= 26%` 满血）**或** `getInjuryScaleIndex` 跨入重伤档（`prevScale < 4 && nextScale >= 4`，即跌破 `40%` 进入 `身负重伤/伤重垂危/命悬一线`）时触发 `刚遭重创`（`.span-damage`）；单次 `relTier === 2`（11%~25%）且仍在 `>= 40%` 血时，改显克制词 **`受创吃痛`**（`.span-accent`），彻底消除与 `略受微伤` 的语义打架。
  2. **`势如破竹` 收紧 + `背水反扑` 改古金破势色**：`势如破竹` 收紧为 `relTier >= 3` 或战局拐点 `pv[0]`（己方 `> 50%` 将对手压破 `<= 50%`）；`背水反扑` 的 `sev` 由 `'d'`（朱红）改为 **`'a'`（古金 `.span-accent`）**，严格契合 `ui_guide`「古金为绝招破势，朱砂为重创危急」色系心智。
  3. **态势签 `11` 去撞名**：将 `11 调息回稳` 更名为 **`吐纳调息`**（释放 `回稳` 专指免控机械签 `回稳 1合`），战中服药可共用 `吐纳调息` 或单列 `药力化开`（视最终 12 枚配额而定）。

---

### `UX-P0-03` `360px` 窄屏罗盘 Flexbox 溢出直接裁掉 `cp-g` 印章，且 `.gd-bar` 截断关键方向步数、存在 3 钮冲突与“点上方”写反方向

- **审阅维度**：统一地图指引 · `360px` 窄屏洁癖与信息零误导
- **一手代码与 44 节点实测实证**：
  1. **罗盘 `赏/任/引` 印章在 `360px` 下将被硬裁**：
     - [tokens.css#L108,L146,L257](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L257)：`.compass-btn` 继承 `.ca-b` 的 `display: inline-flex; justify-content: center;`，并直接在按钮本体上写 `overflow: hidden; text-overflow: ellipsis;`。而 [ContextQuickTextRow.tsx#L411](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L411) 中 `ex.label` 是裸文本节点。
     - **CSS Flexbox 铁律**：`text-overflow: ellipsis` 对 `inline-flex` 容器本身**完全不生效**！匿名文本子节点不能自动收缩。
     - 实盘核查 `wuxia-world.bundle.json` 全 44 节点，共有 **10 处 5 汉字出口**，其中正包含**新手出县衙领赏/追贼必经第一步** `anping_yamen` 西侧的 `西·安平镇东街` 与 `zhenyuan_gate` 西侧的 `西·镇远演武场`。在 `360px` `.compass-center-grid`（中栏 `· 安平县衙 ·` 占 `76px`、双间距 `12px`，左右各仅 `124px`）下，`西·安平镇东街` + `<span class="cp-g">赏</span>` 总宽 `127~132px > 124px`，因 `justify-content: center` + `overflow: hidden`，**右侧 `赏` 印章与左侧 `西·` 会被直接硬裁出按钮边缘**！
  2. **`.gd-bar` 截断最核心的方向/步数信息**：
     - Spec §4.2（L199）与 `#1198`（L413-418）把整段引路文案塞进单一 `.sh-inf` 容器做 `text-overflow: ellipsis`，且直达锚点时重复写两次地名（`赏·厉三刀(寒玉山门) 飞寒玉山门即达`）。
     - 当目标名较长（Spec §3.1 允许传闻 `title <= 8字` + 5 字节点名，如 `任·寒梅玄岳碑(凌雪剑殿) 飞寒玉山门+2步` 或 `引·神兵剑炉·风百炼(百炼剑炉) 飞剑炉谷口+1步`）且右侧带 2 枚按钮（宽 `~88px`，左文余 `248px`）时，尾部最关键的 **`飞寒玉山门+2步` / `往西2步` 会率先被截成 `…`**，留下一句没法走的地名。
  3. **`.gd-bar` 右侧按钮“至多 2 枚”规范自相矛盾**：
     - Spec §4.2（L199）规定右侧“至多 2 枚”，却列出 3 个可同时为真的条件：`[速行]`（`mode === 'fly'`）、`[换]`（`targets.length >= 2`）、`[×]`（`kind === 'pin'`）。只要玩家身上有传闻/悬赏，同时从地图钉选了一个可轻功到达的地标，**三个条件同时成立**，Spec 未规定删谁。
  4. **到房提示文案方向写反**：
     - 查 [ContextQuickTextRow.tsx#L856-L859](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L856-L859)：`.nsh` / `.gd-bar` 渲染在 `exploration-entity-row`（人物行）的**正上方**；但 `#1198`（L416）到房文案写为 `赏·厉三刀在此处，点上方「厉三刀」`，实际按钮在 `.gd-bar` 的**下方**！
- **精确可落地修订要求（Spec v1.1）**：
  1. **罗盘强制包裹 `.cp-n` 保印章永不裁切**：[ContextQuickTextRow.tsx#L411](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L411) 将 `ex.label` 包入 `<span className="cp-n">{ex.label}</span>`，在 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css) 补充 `.cp-n { min-width: 0; overflow: hidden; text-overflow: ellipsis; }` 且 `.cp-d, .cp-g { flex: 0 0 auto; }`。如此在 `360px` 下 5 字出口只会极轻地缩略地名尾字（如 `西·安平镇东… 赏`），方向字与 `赏/任/引` 印章 **100% 永不被切**；未来若出现同向多出口节点（`东1·` / `东2·`），因只对 `(firstDir, firstHopId)` 单按钮挂 `is-guide` + `cp-g`，同样清晰不乱码。
  2. **`.gd-bar` 左侧拆为「可缩略目标名 + 永不缩略行动步数」双段，并去掉锚点重复名**：
     - 结构：`<span className="sh-inf">{badge}·{title}({nodeName})</span><span className="nowrap gd-st">{stepSummary}</span>`。
     - 直达锚点（`afterFlySteps === 0`）写 `速行即达`（省 4 字，如 `赏·厉三刀(寒玉山门) 速行即达`），中转写 `飞{anchor短名}+{N}步`，步行写 `往{dir}{N}步`，到房写 `已抵达·点「{npcName}」`（彻底避免「上方/下方」错误与歧义）。
  3. **严格 `<= 2` 键互斥规则**：`kind === 'pin'` 时右侧仅渲染 `[速行]`（若 `mode === 'fly'`）+ `[×]`（点 `[×]` 取消钉选后立即无缝回落到悬赏/传闻，天然无需 `[换]`）；非 `pin` 时仅渲染 `[速行]`（若 `mode === 'fly'`）+ `[换]`（若 `targets.length >= 2`）。按钮数数学恒 `<= 2`，且 `ca-b` 在 `.gd-bar` 下给 `min-height: 36px`（对齐 `.cb-bar` 触控高度）。

---

### `UX-P0-04` 44 节点实玩闭环三大“引路被劫持/消失 + 悬赏弹窗拦路”卡点

- **审阅维度**：统一地图指引 × 动态悬赏全链路爽感与零反人类点击
- **一手代码实证（按「剑炉缺银 -> 引路接悬赏 -> 追贼 -> 决斗 -> 回衙领赏 -> 续单」全链路推演）**：
  1. **旧 `pinnedGuide` 劫持刚接悬赏的 `[速行]`**：
     - 玩家在百炼剑炉点 `[引路接悬赏]`，写入 `pinnedGuide = { nodeId: 'anping_yamen', npcId: 'npc_anping_chen_butou' }` -> 一键 `[速行]` 飞抵安平县衙。
     - 此时按 Spec §4.2（L197）“离开该房后才自动清除钉选”，`pinnedGuide`（`P0`）**仍处于激活态**。
     - 玩家点陈捕头 -> 点 `[接悬赏]` -> 收起抽屉，期待直接点 `[速行]` 飞去追贼——结果因为 `P0 pinnedGuide > P1 activeBounty`，`.gd-bar` 依然死锁在旧的 **`引·安平县衙(已抵达) [×]`**！玩家必须先手动点 `[×]`（甚至如果此前用 `[换]` 切看过某条传闻导致 `activeGuideId` 停在旧传闻，接新悬赏后也不会自动切到新悬赏！），才能看到刚接悬赏的 `[速行]`！
     - 同时，`ACCEPT_BOUNTY` 当前不在 `MOVE_CLOSE_COMMANDS` 中（[gameStore.ts#L1087](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1087)），点完 `[接悬赏]` 后陈捕头抽屉不收起，还强迫玩家每次多点 1 次 `收起` 才能看见 `.gd-bar` 与罗盘。
  2. **Spec 未锁定「重伤退让阈值」，导致打完真决斗微伤直接吞掉回衙 `[速行]`**：
     - Spec §4.2（L199）仅模糊写“非重伤优先态才显示 `.gd-bar`”，未定义精确公式。
     - 现有前端 [ContextQuickTextRow.tsx#L366](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L366) 与 [queries.ts#L1572](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L1572) 的伤势判断均为 `p.hp < d.fullHp || p.maxhp < d.fullHp`（**只要掉 1 点血或 1% 内伤就为真**）。
     - 悬赏与护镖都是真决斗，几乎每打完 1 场都会掉 10%~30% 血或挂轻内伤。若沿用该阈值，**每打完一单悬赏，`.gd-bar` 的回衙 `[速行]` 都会立刻被 `提示：气血有损...` 顶掉**！更糟的是，若重伤玩家主动在地图点 `[引路]` 去 `悦来客栈` 疗伤，也会被伤势回退把自己的客栈指引给吞掉！
  3. **中后期 20%~30% 动态悬赏触发荒谬的「看不透深浅 + 建议先切磋试探」红字拦路弹窗**：
     - 经一手核算 [bounty.ts#L205-L218](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L205-L218)、[formulas.ts#L80-L91](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L80-L91) 与 [stats.ts#L692-L694](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L692-L694)：当玩家平均有效修为 `>= 160`（约 40 万经验起，**涵盖用户 `235.8万` 实机档**）且悬赏 `scale` 随到 `1.14~1.25` 时，`realmGap = floor(1.25*eff*2/3/5) - floor(eff*2/3/5) >= +5`，直接命中 `high_gap` 境界迷雾。
     - 导致 [queries.ts#L637-L640](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L637-L640) 对一个**根本不允许切磋（`can_spar: false`）的常规悬赏通缉犯**，先标 `看不透深浅`，点 `[决斗]` 时还不直接开打，而是弹出 400ms 冷却红字警告：**「对方实力远高于你，生死决斗胜算极低，建议先切磋试探或继续练功。」**——既自相矛盾又严重打断 5 环连缉节奏。
- **精确可落地修订要求（Spec v1.1）**：
  1. **`ACCEPT_BOUNTY` 丝滑三联清**：在 `gameStore.ts` 中，`ACCEPT_BOUNTY` 成功时立刻 `pinnedGuide = null`、`activeGuideId = null`、`quickDrawer = null`（一接单即刻收起陈捕头/阎九针抽屉，主屏直接亮出新悬赏 `[速行]`！）；`CLAIM_BOUNTY` 成功时保持抽屉开启（方便 1 秒连点续接下一环），若 `pinnedGuide` 指向当前房亦同步清空；此外当玩家在 `pinnedGuide.nodeId` 内已与 `pinnedGuide.npcId` 对话或开战后，顺手清除该过期钉选。
  2. **精确锁死 `.gd-bar` 伤势退让红线**：
     - 玩家手动钉选（`guidance.active?.kind === 'pin'`）**永远优先显示 `.gd-bar`**（绝不拦截玩家自己钉选客栈/药铺）；
     - 非钉选自动指引仅在**重伤/危急（`p.hp * 100 < derived.fullHp * 40`，即 `getInjuryScaleIndex >= 4`）**时才回退 `selectNextStepHint` 提醒休整；轻中伤与轻内伤绝不屏蔽悬赏/传闻 `[速行]`（右侧红字 `休整·伤` 已常驻醒目提醒）。
  3. **动态悬赏豁免荒谬“切磋试探”弹窗**：在 [queries.ts#L637](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L637) 中，对动态悬赏目标（`npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX)`）豁免 `duelConfirmSpec`（同时在 [stats.ts#L689,L693](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L689) 或调用侧保证 `can_spar === false` 的 NPC 绝不出现「建议先切磋试探」的穿帮文案），并在悬赏通缉犯身上不隐藏其正常境界名（可选按 `npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX)` 或仅豁免 `duelConfirmSpec`）。

---

## 三、P1 高优先级体验与意境问题清单（建议同步在 Spec v1.1 闭环）

### `UX-P1-01` 古屏（`terminal`）/ 墨夜（`night`）双层胶囊层级偏糊（CJK `600` 字重塌陷）+ 溢出 `+N` 可能渲染 5 枚胶囊踩破单行

- **一手核验**：
  1. **古屏冲突专项核查结论**：首先确认 [tokens.css#L188](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L188) 的虚底线选择器 `[data-theme="terminal"] :is(.i-ct, .vs-r, .vs-m, .hpc) .span-accent` 确实**不命中** `.vs-sts`，无 CSS 选择器冲突；且三主题 WCAG 2.1 实算对比度均 `>= 5.48:1`（古屏 `7.10~12.73:1`），无对比度违规。
  2. **但存在真实视觉糊层风险**：
     - `night`（`--bgp #141615` vs `--bg2 #1B1E1D`）与 `terminal`（`--bgp #0F1310` vs `--bg2 #161C17`）的胶囊底色差极小；
     - `terminal` 下 `.hcb` 实底（`#DFC070`）、正文 `--ink`（`#DFC070`）、`.vs-r`/`.vs-m` 虚底线 `--acc`（`#F2D27A`）、机械减益实线框 `--acc` 与态势签虚线框 `--acc` 全是近似荧光金，视觉层级极易糊成一片；
     - Android `Noto Sans CJK SC` 与 Windows `Microsoft YaHei` 普遍缺 `600` 字重，`.vs-pt` 设 `font-weight: 600` 会直接向上塌陷为 **`700` 粗体**，抹平与机械签的字重区分！
  3. **5 枚胶囊折行破 `210px` 红线风险**：[PureTextStatusHeader.tsx#L200-L208](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L200-L208) 在 `tokens.length > 4` 时输出 `4 枚 + "+N"` 共 **5 枚胶囊**，按现有 `padding: 1px 7px` 计算宽达 `304~314px`（卡片可用宽仅 `316px`），在较宽中文字体下会折出第 2 行，直接把极限双内伤头高从 `201px` 推爆至 `224px > 210px`！
- **修复要求**：
  1. `.vs-pt` 改为 **`font-weight: 400`**（常规体 vs 机械签 `700` 粗体，跨 Android/iOS/Windows 均形成一眼可辨的粗细断层）；态势签主色系尽量走 `--rt3`/`--rt4`（`.span-parry`，古屏下为清爽青蓝 `#8AC6D0`，与荧光金机械/血量层级自然错开），仅真正重创/危局用 `.span-damage`（珊瑚红 `#F08A78`），尽量减少古屏 `.vs-pt.span-accent` 堆积。
  2. 严格执行「含 `+N` 总数不超过 `maxCap`」：当机械签 `tokens.length > maxCap` 时仅保留前 `maxCap - 1` 枚 + `+N`（常规至多 `3 + "+N"` = 4 枚，含 `定身/自滞` 至多 `2 + "+N"` = 3 枚），并将 `.vs-sts > span` 水平内距微调为 `padding: 1px 6px`，数学锁死 `360px` 零折行。

### `UX-P1-02` `自滞` 术语三处分裂，且战斗「说明」抽屉漏写 `自滞` 释义导致空值渲染

- **一手核验**：
  - 武学页/说明称 `收招微滞`（[PureTextStatusHeader.tsx#L50](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L50)），战斗绝招按钮称 `自定1合`（[ContextQuickTextRow.tsx#L313](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L313)，命中 `v110:L342` 断言），Spec §4.3 顶栏改称 `自滞 1合 · 无法出招`。
  - 更严重的是 [PureTextStatusHeader.tsx#L77](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L77) `collectCombatStatusItems` 仅对 `w === '定身' || w === '僵直'` 与 `w === '回稳'` 填充释义，Spec §4.3 遗漏了 `w === '自滞'` 分支，打开「说明」抽屉将渲染出断尾残句 **`自身自滞(1合)：`**！
- **修复要求**：
  - Spec §4.3 必须显式要求 `collectCombatStatusItems`（L77）补上 `w === '自滞'` -> `self ? '收招微滞，本合无法出招' : '收招微滞，暂难反击'`，既解释了“自滞”大白话含义，又与武学页「收招微滞」自然桥接（同时保留绝招按钮 `自定1合` 零破坏 `v110:L342`）。

### `UX-P1-03` 沈少游护镖 4 档下限越级直战无预警、匪首败退穿帮“抱拳退走”、且原地典当被 9 件货架埋底

- **一手核验**：
  1. **越级直死无提示**：Spec §3.2（L121-124）4 档护镖显现下限 `3k / 50k / 200k / 1000k`，匪首经验高达 `12k / 120k / 420k / 1050k`（初/中/重镖高出玩家 `2.1x~4.0x` 且全员 `master` AI），但对话选项直调 `start_combat(duel)` 不触发 `resolvePerceivedNpcRealm` 警告，新手 3k 经验点初镖无任何提示就会被压杀遣返。
  2. **武侠常理穿帮**：Spec §3.2（L105）只把 `npc.id.startsWith('bounty_target_')` 改成了「气尽溃逃」，漏掉了 4 名 `killable: false` 的劫镖巨盗（`npc_p3_escort_bandit_1..4`），导致击溃劫匪总魁后系统依然输出 **`你击败了【沧溟总魁】，对方抱拳退走。战利：银两 +20000`**！
  3. **原地典当反人类滚动**：[pack2_sects/npcs.yaml#L86-L95](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/npcs.yaml#L86-L95) 沈少游货架有 9 件中阶装备（高约 `520px`），而抽屉 `.qd-box` 限高 `410px`（[tokens.css#L215](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L215)），[ContextQuickTextRow.tsx#L671-L733](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L671-L733) 先画货架再画典当，中后期玩家护镖拿到 `劫掠官银锭`/`贡银玉匣` 想原地典当，每次都必须滚过整屏无用货架才能典当！
  4. **人物人设未同步**：[pack2_sects/npcs.yaml#L72,L78](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/npcs.yaml#L72) 沈少游称号仍是 `驿道茶客`、描述与首句对白只提卖装备与桂花米糕，完全未铺垫“商队押镖 + 兼收典当”的江湖身份。
- **修复要求**：
  1. 4 档护镖对话选项标明「决斗 · 推荐经验 · 镖银」（如 `初镖·护安平商车（决斗·宜1万经验·900两）`），并微调可接条件或于 `Gate-M5F` 按各档下限验真玩家胜率 `>= 65%`；
  2. [combat.ts#L2152](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2152) 击溃分支判断改为 `npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || npc.role_tag === 'hostile'`，一次覆盖全部动态通缉犯与 4 档护镖匪首；
  3. [ContextQuickTextRow.tsx#L671-L733](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L671-L733) 对双模商人（`shop.buyItems.length > 0 && shop.canPawnSell`），当背包存在可当物（`shop.pawnItems.length > 0`）时将 **`典当换银（7折）` 置顶于 `货架` 之前**，实现「护镖得赃 -> 点沈少游 -> 0 滚动一键全当」；
  4. 同步补全沈少游 `look_desc` 与主对白首句（YAML `0 B` JS），使其“走商雇镖兼兑旧货”完全符合武侠常理。

### `UX-P1-04` 地图页 `常用地标` 埋在 10 行轻功列表（`~850px`）之下首屏不可见 + 不可达区域（未领密图之六岭）引路缺提示

- **一手核验**：
  - Spec §4.2（L203）将 `常用地标` 置于轻功列表下方。实测 [PureTextOverlaySheet.tsx#L672-L741](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L672-L741) 在 `360×780` 视口中，顶部标签 + ASCII 区域图（~240px）+ 相邻地点（~80px）+ 10 处轻功锚点（`10 × 50px = 500px`）总高已超 `850px`，玩家点开地图找师父/悬赏/护镖/剑炉时**必须滚过一整屏才看得到 `常用地标`**。
  - 全图 11 区域中 `liuling_ridges`（六岭匪寨）首节点 `hanya_ridge` 在领取 `key_p3_map_hanya` 前不可达；Spec 未定义 `mode === 'unreachable'` 时 `[引路]` 与 `.gd-bar` 的呈现，且 `world-region` 行左侧容器缺 `sh-inf`、`journal-active-rumors` 传闻行缺行分隔（[PureTextOverlaySheet.tsx#L715,L780](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L715)）。
- **修复要求**：
  - 将紧凑 `常用地标` 药丸行（`rw` 排布 5~6 枚短钮，仅占 `~64px`）上移至 **`轻功速行` 之上**，让玩家打开地图一瞥即达；
  - `江湖总览` 当前所在区域隐藏 `[引路]`；`planTravelRoute` 为 `unreachable` 的区域将 `[引路]` 置灰为 `暂未通路`（`title` 明示前置密图/信物），`.gd-bar` 对 `unreachable` 输出 `暂未通路，需先寻前置信物`；`world-region` 左侧补 `sh-inf`，`journal-active-rumors` 每条传闻用 `.cl-row`（`rb` + 左 `sh-inf` + 右 `[引路]`/`追踪中`）隔开防段落糊成一团。

### `UX-P1-05` 5 环连缉与邪道对称 `+15%` 缺少前台透明提示，放弃悬赏未警告清零连缉

- **一手核验**：
  - [PureTextOverlaySheet.tsx#L760-L761](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L760-L761) 活跃悬赏卡未展示当前处于第几环（`streakRank/5`），且放弃弹窗仍写 **`（可重接）`**——对处于第 2~5 环的玩家隐瞒了“放弃会清零连缉回到第 1 环”的惩罚。
  - [queries.ts#L921-L928](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L921-L928) 人物属性页 `moralsHint` 仅正道 `>= 160` 写了 `官府悬赏赏银 +15%`，未同步给新增邪道对称档 `<= 96` 补写 `暗榜赏银 +15%`。
- **修复要求**：
  - `journal-active-bounty-card` 标题加 `第 ${bounty.streakRank ?? 1}/5 环`；放弃弹窗当 `(bounty.streakRank ?? 1) > 1` 时明示 `将重置连缉至第1环`；
  - [queries.ts#L926-L928](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L926-L928) 同步更新为 `p.morals <= 96 ? '魔道恶名，暗榜赏银 +15%' : '可接暗榜悬赏'`。

### `UX-P1-06` 剑炉实机卡炉现场（`14,420 / 20,000 两`）仍需 5 步才能飞去赚钱，缺 1 步直达入口

- **一手核验**：
  - 对照用户第一张触发实拍图 [media_1798862251692_66738208.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798862251692_66738208.jpg)，玩家此时正停在风百炼的铸剑抽屉内，看到 `需银两 20000 两（现有 14420 两）`。
  - Spec §3.2（L127）仅加了纯文字尾注，玩家仍须 `收起 -> 点地图/更多 -> 悬赏与传闻 -> 点引路 -> 点速行` 共 **5 步**。
- **修复要求**：
  - 在 [ContextQuickTextRow.tsx#L637](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L637) 剑炉因缺银不可铸（`liveGold < goldCost`）时，在缺银提示下方紧接 1 行轻内联链接（复调 `selectQuickLandmarks` + `pinMapGuide`）：`[引路接悬赏]` + `[引路去护镖]`（约 `+45 B` gzip9），让卡炉玩家 **2 步直达（点引路 -> 点速行）**，直击用户实拍痛点！

---

## 四、P2 卫生与顺滑度建议（非阻断，可顺手落入 Spec v1.1）

1. **`UX-P2-01` `江湖总览` 区域 `[引路]` 优先落点飞锚节点**：当前 `anping_town` 的 `nodes[0]` 是 `anping_home`（安平小院），若 `江湖总览` 取 `region.nodes.find((n) => n.fly_anchor) ?? region.nodes[0]`，其余 9 个有锚区域结果不变，而安平镇会直接引向飞锚 `anping_west`（省去最后 1 步进小院），零硬编码、零额外字节。
2. **`UX-P2-02` 战后缺内力回退步行时的轻提示**：若玩家在 `寒玉山门` 打完真决斗内力跌破 `200`（`maxfp >= 200` 但 `fp < 200`），`planTravelRoute` 因内力不足静默回退 `往南6步`；若不改引擎结构，可在 `ui_guide`「生财与真决斗」条目顺带一句「战后缺内点休整一键回气即可轻功速行回衙」（`0 B` JS），防玩家傻走 6 步。
3. **`UX-P2-03` Wave 1 文件白名单勘误**：Spec §3.1（L53）白名单写了 `content/packs/pack3_jianghu_finale/{items,npcs,dialogues,patches}.yaml`，经一手查证该目录实际仅有 `dialogues_finale.yaml` 与 `dialogues_sects.yaml`（无 `dialogues.yaml`）；沈少游 4 档护镖对话建议统一经 `pack3_jianghu_finale/patches.yaml` 的 `dialogue_patches` 挂载并修正白名单。

---

## 五、三维度专项核验汇总表

| 专项审查维 | 亮点肯定 | 发现缺陷 | 签字结论 |
| :--- | :--- | :--- | :---: |
| **1. 战斗双层状态签** | 守住 7+1 气血主档与 `.vs-m`；YAML 下沉 `combat_prose.pt`；古屏虚底线选择器无冲突、三主题对比度全过 AA | `UX-P0-01`（顶栏 ±23px 跳动 + 2 死分支 + 第 11 合清零）、`UX-P0-02`（`略受微伤`+`刚遭重创` 打架 + `回稳` 撞名）、`UX-P1-01`（CJK `600` 塌陷 + 5 枚折行风险）、`UX-P1-02`（`自滞` 说明抽屉空释义） | **FAIL**（待修 P0×2, P1×2） |
| **2. 统一纯文字地图指引** | 0 新 Tab/0 图形小地图；县衙补锚消 4 倍跑图不公；29 条 `rumor_guides` 多阶段条件精准；`(firstDir, firstHopId)` 天然兼容同向多出口 | `UX-P0-03`（360px Flex 裁 `cp-g` + `.gd-bar` 截步数 + 3 钮冲突 + 方向写反）、`UX-P0-04`（旧钉选劫持新悬赏 + 微伤吞 `[速行]`）、`UX-P1-04`（`常用地标` 埋屏底 + 不可达缺提示） | **FAIL**（待修 P0×2, P1×1） |
| **3. 银两 × 悬赏真决斗 × 护镖** | 切磋严格 0 银两；24 流派覆盖全兵刃/绝招策略；7 室外快缉池剔深洞；A1 整单无拆分漏洞；护镖 0 虚冷坑；经济倍率 `13~25x` 符合 `0~1h/天` 爽感 | `UX-P0-04`（中后期悬赏误弹「看不透深浅/建议先切磋试探」+ 接单不收抽屉）、`UX-P1-03`（护镖下限无预警 + 匪首“抱拳退走” + 典当埋货架底）、`UX-P1-05`（连缉/邪道透明提示）、`UX-P1-06`（剑炉 2 步直达缺口） | **FAIL**（待修 P0×1, P1×3） |

---

## 六、复审放行条件（Spec v1.1 达成以下 10 项即签 `PASS`）

1. **[P0]** `combat_prose.pt` 明确前端单侧保持协议（`0` 沿用、`-1` 清零）并删去/修活死分支，消除慢速托管顶栏 `±23px` 跳动与第 11 合敌方清零；
2. **[P0]** 收紧 `刚遭重创` 门槛（`relTier >= 3` 或跨入 `< 40%` 重伤档）、补中档 `受创吃痛`、`背水反扑` 改古金 `.span-accent`、`调息回稳` 更名 `吐纳调息` 去重；
3. **[P0]** 罗盘 `ex.label` 包裹 `.cp-n`（`min-width: 0; ellipsis`）保护 `cp-g` 零裁切；`.gd-bar` 拆分目标名与 `nowrap` 步数、直达去重地名、修到房文案去“上方”、锁死 `<= 2` 键互斥；
4. **[P0]** `ACCEPT_BOUNTY` 成功清 `pinnedGuide`/`activeGuideId` 并自动收屉；锁死 `.gd-bar` 伤势退让红线为 `kind !== 'pin' && hp < 40% fullHp`；动态悬赏豁免「建议先切磋试探」`duelConfirmSpec`；
5. **[P1]** `.vs-pt` 改 `font-weight: 400` 避 CJK 字重塌陷、机械签溢出总数含 `+N` 严控 `<= maxCap` 且 `padding: 1px 6px`；
6. **[P1]** `collectCombatStatusItems` 补 `自滞` 白话释义，消灭说明抽屉空尾；
7. **[P1]** 护镖对话显式标注推荐经验/决斗/镖银，[combat.ts#L2152](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2152) 统一按 `role_tag === 'hostile'` 改写溃逃文案，沈少游有可当物时典当置顶于货架之上并更新人设文案；
8. **[P1]** 地图页 `常用地标` 上移至 `轻功速行` 之上，处理不可达区域与传闻行分隔；
9. **[P1]** 悬赏卡与放弃弹窗明示连缉环数与重置风险，人物页 `moralsHint` 补齐邪道 `<= 96` `+15%` 提示；
10. **[P1]** 剑炉缺银态补充 1 行 `[引路接悬赏]`/`[引路去护镖]` 直达链接（并同步修正 Wave 1 白名单 `pack3` 文件名）。

---

**最终签字**：**`SPEC-SIGN-OFF: FAIL (P0=4, P1=6, P2=3)`**


---

## 七、R2 复审记录与最终签字（针对 Spec v1.1 + 附表 A~E）

- **复审时间**：`2027-01-02`
- **复审范围**：[v116-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-design-spec.md)（Spec v1.1）、[v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md)（附表 A~E）、[v116-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-control-ledger.md)
- **复审结论**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**

### 7.1 R1 全部问题逐项核验表（`4×P0 + 6×P1 + 3×P2` 100% 闭环）

| R1 编号 | 级别 | Spec v1.1 实测落地锚点 | R2 复审核验结论 |
| :--- | :---: | :--- | :---: |
| **`UX-P0-01`** | P0 | Spec §3.4（L153-160）、§4.3（L224-226）、附表 D（L113-131） | **CLOSED**：确立 `1..12` 覆盖 / `0` 沿用上拍 / `-1` 清零的三态单侧保持协议与 `gameStore` 纯内存 `lastPt` 归并；砍除无 `frameSnapshot` 死分支 `13/14` 与单招 `1`，收敛为 12 枚全活高频签；`emitPoison`/`emitStunTurn` 发 `[0, 0]` 不擦前态；第 11 合吸气发 `[12, 0]` 完整保留敌卡态势且消除慢速托管 `±23px` 顶栏跳动。 |
| **`UX-P0-02`** | P0 | Spec §3.4（L157-159）、附表 D（L119-130） | **CLOSED**：`刚遭重创` 严卡 `relTier >= 3`（`>=26%`）或跨入 `<40%` 重伤档，中档 `11%~25%` 改 `受创吃痛('a')`，彻底消除 `略受微伤`+`刚遭重创` 语义打架；`势如破竹` 同步收紧；`背水反扑` 改古金 `'a'` 不与 `[伤重垂危]` 双红冲突；`11 调息回稳` 更名 **`吐纳调息`** 彻底与 `回稳 1合` 去撞名。 |
| **`UX-P0-03`** | P0 | Spec §4.2（L209-211）、§4.3（L233） | **CLOSED**：罗盘 `ex.label` 包入 `.cp-n`（`min-width: 0; overflow: hidden; text-overflow: ellipsis`）且 `.cp-d, .cp-g` `flex: 0 0 auto`，彻底堵死 `360px` 下 5 字出口（含 `西·安平镇东街 赏`）裁切印章漏洞；`.gd-bar` 拆双段保步数 `nowrap`、直达写 `速行即达`、到房写 `已抵达·点「NPC」`（消除“点上方”写反）、锁死 `<=2` 键互斥（`pin`: `[速行]+[×]`；非 `pin`: `[速行]+[换]`）且按钮 `min-height: 36px`。 |
| **`UX-P0-04`** | P0 | Spec §3.2（L119）、§4.2（L206, L208） | **CLOSED**：`ACCEPT_BOUNTY` 成功自动三联清 `pinnedGuide`/`activeGuideId`/`quickDrawer`，`CLAIM_BOUNTY` 保抽屉开启连点续单；`.gd-bar` 伤势退让红线精准锁死为 `guidance.active.kind !== 'pin' && p.hp * 100 < derived.fullHp * 40`（轻中伤/轻内伤绝不吞回衙 `[速行]`，手钉客栈永不被拦）；动态悬赏豁免 `duelConfirmSpec` 且 `can_spar === false` 禁提切磋试探。 |
| **`UX-P1-01`** | P1 | Spec §4.3（L229-232）、附表 D（L115） | **CLOSED**：`.vs-pt` 改 `font-weight: 400` 避 CJK `600->700` 塌陷（12 签中 8 枚走青蓝 `'p'`，古屏层级干净不糊金）；机械签超限仅渲 `maxCap - 1` + `+N` 且 `padding: 1px 6px`，数学锁死单行与极限头高 `<= 204px <= 210px`。 |
| **`UX-P1-02`** | P1 | Spec §4.3（L221-223） | **CLOSED**：三路单一真源 `collectCombatStatusItems` 补齐 `'自滞'`（`收招微滞，无法出招`/`暂难反击`）与 `'寒毒'` 释义，彻底消除战斗「说明」抽屉空尾。 |
| **`UX-P1-03`** | P1 | Spec §3.2（L129-133）、§4.2（L216）、附表 B（L51-71） | **CLOSED**：4 档护镖选项直标「决斗·宜N经验·镖银」并封顶三档 `<1,200k`；`combat.ts:L2152` 扩至 `bounty_target_ || role_tag === 'hostile'` 统一溃逃文案；双模商人沈少游有可当物时 `典当换银` 置顶于 `货架` 之上，并同步润色人设与开场白。 |
| **`UX-P1-04`** | P1 | Spec §4.2（L213-214） | **CLOSED**：地图页 `常用地标` 上移至 `轻功速行` 之上首屏触达；`江湖总览` 隐本区 `[引路]`、不可达灰显 `暂未通路`、左侧补 `sh-inf`；传闻列表用 `.cl-row` 分行隔开。 |
| **`UX-P1-05`** | P1 | Spec §3.2（L126）、§4.2（L214） | **CLOSED**：悬赏卡标题明示 `第 N/5 环`，放弃弹窗在 `streak > 0` 时警告重置连缉；人物页 `queries.ts:L926-928` 补齐邪道 `<=96` `暗榜赏银 +15%`。 |
| **`UX-P1-06`** | P1 | Spec §4.2（L216） | **CLOSED**：剑炉缺银抽屉现场紧跟 `[引路接悬赏]` + `[引路去护镖]` 2 步直达入口，直击用户实拍卡炉痛点。 |
| **`UX-P2-01..03`** | P2 | Spec §3（L75）、§3.2（L136）、§4.2（L213） | **CLOSED**：`江湖总览` 优先落点 `fly_anchor` 节点；`ui_guide` 补战后缺内一键回气提示；Wave 1 白名单勘误为经 `pack3_jianghu_finale/patches.yaml` `dialogue_patches` 挂载。 |

### 7.2 附表 A~E 新引入内容专项复检

- **附表 A（24 套流派）**：名号全为 3~4 汉字、称号全为 4 汉字，正邪对称且含 3 名女侠/邪婢，零仙侠违和词，`2/3` 等级拆分保障 Tier 2/3 起全流派真发绝招。
- **附表 B（4 档护镖与 2 件赃物）**：选项标尺直白、收益递进平滑（`900 -> 4,200+赃 -> 10,500+赃 -> 20,000+匣`），叠加沈少游原地典当置顶与溃逃文案修复，武侠常理与爽感闭环。
- **附表 C（29 条 `rumor_guides`）**：全部 29 条 `title` 统一精炼为 **4 汉字**、`hint` 为 2~5 汉字，在 `360px` `.gd-bar` 中排布极度规整，0 截断压力。
- **附表 D（12 枚 `combat_prose.pt`）**：全部为 4 字白描大白话，0 数字、0 Emoji、0 黑话，与气血 7+1 档及机械胶囊无任何语义冲突或撞名。
- **Wave 2 顺手微建议（非阻断，0 规格阻塞）**：`.gd-bar` 渲染左侧 `{badge}·{title}({nodeName})` 时，若 `title === nodeName`（如从 `江湖总览` 钉选区域入口），建议直接折叠为 `{badge}·{title}`，避免 `引·寒玉山门(寒玉山门)` 的同词重复。

---

**R2 最终签字**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**
