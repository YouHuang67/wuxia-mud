# 《武侠文字坛（wuxia-mud）》第一性原理全屏极简减法审计与 `v0.1.2` 统一收敛施工蓝图
> **【文档状态 · 部分过期（最新施工底本，`U5` 挂机与 Wave 1 Scope 已升级）】**：全项目唯一单一真理源请以 [MASTER-BLUEPRINT.md](file:///D:/projects/wuxia-mud/docs/plans/MASTER-BLUEPRINT.md) 为准；本文 6 屏减法、`U1-U4/U6-U8` 与 13 处测试定位继续有效，`U5` 已升级为全天候持续周天心法挂机（`ZHOUTIAN-CR-01..04`）、Wave 1 Scope 补齐 `packages/content-schema/src/**` 与 `content/core/basic-skills.yaml`、终版包体更新为 `152,274~153,324 B`，逐行核对见 [PLAN-DRIFT-AUDIT.md](file:///D:/projects/wuxia-mud/docs/plans/PLAN-DRIFT-AUDIT.md)。  
> **文档定位**：承接 `/ws` 任务 `20261229_first_principles_convergence` 支柱二，与 [v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md)（`@resource-architect`）共同构成 `v0.1.2` 唯一终版收敛总纲。  
> **核心理念（第一性原理 + 奥卡姆剃刀）**：在《英雄坛说》经典纯传统武侠骨架上，同步完成两件事——① **全屏做减法**：逐屏清掉残留的饱食/饮水、茅山法术/万兽山庄入口、重复按钮、冗余数字与“手动进出闭关”模态锁；② **操作与成长做直觉化收敛**：离屏即按本地系统时间（`Date.now()`）**零选择、无缝自动产通用潜能**，上线后在各增强环节清晰呈现 **「花通用潜能灵活强化」vs「手动专项更省/加得多」**。  
> **整合范围**：本蓝图收口并升级原 [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) 的全部 Tier A 精华（A1–A5）、已双签封存的「版本与检查更新」按钮、`#308` 经对抗 CR 实证的 `AFK-CR-01..05` 系统时间工程契约，以及本次全屏减法审计。  
> **硬红线声明**：100% 洁净室纯传统武侠（6 大传统纯武侠门派 + 逍遥散人，彻底去除饱食/饮水/茅山法术/万兽变身）；0 Emoji 及杂项符号；0 SVG / 0 Canvas / 0 图形进度条；雷打不动保持 4 底部页签（`江湖 / 武学 / 行囊 / 更多`）；`SaveEnvelope v1` 零升版 100% 兼容老档；`dist-pwa/assets` GNU `gzip -9 < 153,600 B`；本规划波次 **0 业务源码修改、0 Git 写操作**。

---

## 0. 执行摘要：为什么「大减法」反而让功能更强、包体更小？

经逐行实测现网 `6` 屏前端组件、`naming.yaml` 与 `packages/engine/src/{clock,cultivation,combat,effects,engine,save}.ts` 源码，发现当前手机端体验摩擦与 `153,584 B / 153,600 B`（仅余 `16 B`）包体窒息实为**同一根源——过多与纯武侠核心循环无关的历史冗余**。一旦按第一性原理果断删减，用户体验与包体空间同步释放：

| 维度 | 现网 `v0.1.1 / v0.1.2` 基线痛点 `[已验证]` | 收敛后 `v0.1.2` 终版状态 `[设计定案]` | 量化收益 |
|---|---|---|---|
| **创角首屏** | 默认四维即弹出 2 条过时的**万兽山庄 / 茅山天师道**硬门槛警告；`膂力` 误标 `负重`；`颖悟` 预设（`bon=20`）删茅山后反倒错过玄真观；`自动卷宗` 与 `卷宗其一` 外观一模一样易误点覆盖；底部暴露极客 `命数 20261228` 按钮 | 清零茅山/万兽，仅留 **7 支纯武侠流派**（6 派 + 逍遥散人）；`颖悟` 调为 `{16,18,25,21}` 兼契玄真观与逍遥散人；`膂力` 改 `外攻·招架`；续游显式标 `【自动卷宗】` vs `（定格）`；移出极客 `命数` 按钮（仍保留确定性默认 `seed=20261228`） | 首屏零违和警告、零误覆隔夜挂机档；删 `1,131 B` 死 YAML |
| **顶部状态栏** | 探索顶栏带 4 态 `饥饿/腹饥/干渴/口渴` 红字与死 `法力` 分支；战斗顶栏残留死 `法` 分支 | 探索顶栏仅留 `[地名] [·暂存待取]` + `[血 X/Y [内伤] · 内 A/B]`，点击右侧即开极简 `[休整]`；战斗顶栏零法力噪音 | 顶栏零无关红字；删食水与法力全链路分支 |
| **`[休整]` 抽屉与离线挂机** | 抽屉塞满 **5–6 行 + 顶部粒度钮 + 食水数值 + 独立 `offline-seclusion-bar` 锁操作横幅**；忘点闭关即 0 收益，闭关后手误乱点 `<60s` 作废 | 彻底砍除手动闭关开关、粒度钮、食水行与锁操作横幅；抽屉瘦身至极致 **2–3 行**（`<=4` 字纯武侠短标题：`一键调息` + 安全无伤 **`0` 潜能 `打坐冲关`** [险地/带伤自动切 `潜能凝气`] + 仅客栈/卧榻 `客栈宿歇/卧榻小憩`）+ 1 行静默说明；离屏**自动按本地时间产通用潜能** | 点击 `6~10 → 1`、忘点闭关归零、零 `pot=0` 死锁；原地删 `clock.ts` `273` 行 + 抽屉/横幅 `~2.3 KB` |
| **武学 / 请教与双轨增强** | `skills` 页末尾重复塞了 `静修与闭关` 4 个按钮，且对《归元吐纳功》等不可自演心法显示灰显演练钮；请教/演练默认 3 档且 `maxSteps: 40` 频繁半途截断 | 删 `skills` 页重复 `静修与闭关`（保留 `身负内伤` 提示）；对 `allow_practice=false` 心法删去灰显演练钮仅显浅字 `须向师长请教`；`[请教 / 演练]` 瘦为 **2 档（`一键学满 / 升1级`，`maxSteps: 5000`）**；可演武招式以 `<=4` 字纯武侠短钮 **`演武专练` / `潜能研习`** 呈现 | `skills` 页去重省 `2.2 KB` 源码；请教 `40 → 1` 下；`360px@21px` 零截断折行 |
| **战斗与整备节奏** | 强盗战 `15.5~24` 合互闪；切磋完残血逼调息且收手可能失败；单绝招要点 2 下；战败还阳只留 `1 HP` | 命中 `10:3:2` + 招架 `25%` 余震（招架不触发定身）压至 **`5.8` 合**；切磋 `preSpar` 精确赋值复原 + `[收手]` 100% 必成/藏 `[服药]` + 防刷节制喂招（`300s` 同人冷却 + 师长指点）；单绝招 `<=6` 字首行直出；战败满血 | 战斗节奏提速 **`3x`**，零切磋白嫖/宏刷/新手死区 |
| **包体与存档** | `dist-pwa/assets` GNU `gzip -9 = 153,584 B / 153,600 B`（仅余 **`16 B`**！） | 全屏减法 + 删食水/死魔法桩 + 原地替换 `clock.ts` 273 行旧闭关合计删 **`~30.2 KB` 源文（经 WSL GNU `gzip -9 -c` 仅 4 块实测即省 `-1,570 B`，总计 `-2,180 ~ -2,810 B`）**，抵消全部新增（`+1,300 ~ +1,650 B`）后**净减 `-530 ~ -1,510 B`**！ | 预测落点 **`152,074 ~ 153,054 B`**（稳留 **`546 ~ 1,526 B`** 余量），`SaveEnvelope v1` 零升版 100% 兼容！ |

---

## 一、第一性原理全屏「做减法」逐文件实码审计（6 屏 + `naming.yaml`）

本节所有问题均基于当前仓库源码逐行一手核实 **`[已验证]`**，按玩家游玩动线逐屏列出**「删什么 / 合并什么 / 保留什么」**与 `360×780` 手机纯文字布局草图。

> **跨文档命名对齐声明（已与支柱一 100% 拉齐）**：全仓统一采用 [v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md) §1.3 终定的纯武侠 5 元正交命名——即时态 **`气血` / `内力`** + 成长态 **`潜能`**（唯一核心通用成长资源，`player.potential`；备选「武学修为」列拍板项 #2）与 **`经验`**（只增不耗的实战经验门槛，`player.exp`）+ 经济态 **`银两`**（单位「两」，`player.gold`），消除“阅历/纹银”与现网战报“经验/银两”的名词分裂。

---

### 1.1 屏 1：创角与续游页（[CharacterCreateView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx) + [naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml)）

#### ① 现网实码噪音逐行定位 `[已验证]`
| 文件与精确行号 | 现网实码问题 | 第一性原理减法处置 |
|---|---|---|
| [naming.yaml#L86-L110](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L86-L110) | 仍保留 `sect_wanshou`（万兽山庄，悟性 `<=18`）与 `sect_tianshi`（茅山·天师道，悟性 `>=28`，雷火冰三系道法），且两者均标 `hard_innate_gate: true`——导致新手用默认均衡 `20/20/20/20` 刚进游戏就在首屏挨 2 条突兀且已被废弃的门派警告！ | **彻底删除 `sect_wanshou` 与 `sect_tianshi`**，只留 **7 支纯传统武侠流派**（八卦门、花间阁、赤莲教、玄影门、玄真观、凌雪剑派 + 逍遥散人）；`schemas.ts#L425` 仅校验 `sects.min(1)`，零 Schema 破坏；`CharacterCreateView.tsx#L86-L90` 的 `gateWarnings` 渲染逻辑保留为纯数据驱动零开销扩展钩子（`CONV-D1-04`）；直省 `1,131 B` 原始 YAML |
| [CharacterCreateView.tsx#L27-L33](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L27-L33) | 第 4 预设 **`颖悟 { str: 14, agi: 18, int: 28, bon: 20 }`** 原专为 `sect_tianshi`（`int >= 28`）定制，删茅山后反而以 `bon=20` 差 1 点错过道家内宗 `玄真观`（`CONV-D1-04`） | 将 `颖悟` 预设调为纯武侠适配值 **`{ str: 16, agi: 18, int: 25, bon: 21 }`**（兼契 `玄真观` 与 `逍遥散人`，仍保留高悟性读书优势） |
| [CharacterCreateView.tsx#L117-L137](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L117-L137) | 续游区渲染 `<strong>{slot.playerName}</strong> · {slot.locationName} · {slot.realmName}`，**漏显 `slot.slotLabel`**！`自动卷宗` 与手动 `卷宗其一` 长得一模一样，玩家早起若误点手动备份槽，现网 `enterPlayingWithState` 会立刻覆写 `auto` 槽并冲掉隔夜挂机锚点（`AFK-CR-03`）！ | 显式渲染角色与卷宗属性标签：自动槽标 **`【自动卷宗】`**（副注 `离屏行功`），手动槽标 **`卷宗其一（定格）`**（仅展示不自动覆盖结算）；同步保留 `data-testid="resume-slot-${slot.slotId}"` 兼容全部既有测试 |
| [CharacterCreateView.tsx#L22](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L22) | `['str', '膂力', '外攻·负重']`——游戏内并无负重系统，误导玩家以为不点膂力背不动东西 | 改为准确纯武侠机制副标 **`外攻·招架`** |
| [CharacterCreateView.tsx#L254-L263](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L254-L263) | 主创建区底部暴露极客按钮 **`命数 {seed}`**（99% 手机玩家不知所云，全仓测试对该文案 `0` 引用） | 从创角主面移除 `命数` 按钮，**代码内继续沿用确定性初始默认值 `seed = 20261228`**（可选仅在展开 `粘贴密令恢复` 折叠区时提供轻量切换，`CONV-D1-05`），既去开发术语又零破坏既有确定性开局单测 |

#### ② 减法后 `360×780` 创角首屏纯文字草图
```text
┌──────────────────────────────────────┐
│ 武侠文字坛                           │
│ 安平镇 · 初涉江湖                    │
├──────────────────────────────────────┤
│ 【自动卷宗】陆沉 · 西街 · 粗通皮毛 [续游]│ <- 自动槽与定格备份一眼区分, 杜绝误覆!
│ 卷宗其一(定格) 陆沉 · 武馆 · 初学  [续游]│
├──────────────────────────────────────┤
│ 名号 [陆沉        ]     [男] [女] [隐]│
│ 先天禀赋 80/80   [均衡][刚猛][轻灵][颖悟]│
│ 膂力 外攻·招架          [-]  20  [+] │ <- 修正"负重"误导
│ 敏捷 出手·身法          [-]  20  [+] │
│ 悟性 参悟·拆招          [-]  20  [+] │
│ 根骨 气血·内息          [-]  20  [+] │
│ 相契流派：赤莲教                     │ <- 零茅山/万兽过期警告!
│ [            踏入江湖              ] │
│ 粘贴密令恢复                         │ <- 删去"命数 20261228"极客噪音
└──────────────────────────────────────┘
```

---

### 1.2 屏 2：顶部状态栏（[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx)）

#### ① 现网实码噪音逐行定位 `[已验证]`
| 精确行号 | 现网实码噪音 | 减法处置 |
|---|---|---|
| [#L228-L238](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L228-L238) | 探索顶栏左侧计算 `minH/minT` 并弹出 4 态红字 **`饥饿 / 腹饥 / 干渴 / 口渴`** | **整块删除**，左侧告警仅保留高价值 **`state.overflowStash.length > 0 ? '暂存待取' : null`** |
| [#L172, #L225, #L278](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L172) | 战斗顶栏与探索顶栏均残留 `法 {formatCompactNumber(aMp)}` 与 `hasMp` 死分支 | **整块删除**，顶栏严格只呈现纯武侠 `血`、`[内伤]`、`内`、`(+加力)` 与 `[僵直/定身]` |
| [#L250-L280](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L250-L280) | 探索顶栏左区点开 `人物`、右区血内胶囊点开 `[休整]`，单行极清爽 | **完整保留**——删去食水与法力后，在 `360px @ 21px` 下空间更充裕，零挤压折行 |

---

### 1.3 屏 3：主阅读舞台与文本块（[PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx) + [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx)）

#### ① 实码复核结论 `[已验证]`
- **已做得极佳、严禁画蛇添足的 4 项设计**：① 探索舞台单顶置 `room_header`（`V11-W2-D-01`）；② Voronoi 最近邻点击热区；③ 复访简景句末已实装可点 `环顾`（[TextBlockView.tsx#L90-L95](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L90-L95)，**严禁再在 `formatter.ts` 重复塞 `［细察景物］`**）；④ 战后内联 `回放本战（N合）`（[PureTextScrollStage.tsx#L257-L279](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L257-L279)）。
- **本轮仅做 2 处零噪音纯文字增强**：
  1. **离屏归来 1 条自然流式摘要（0 弹窗、0 遮罩、`< 60s` 或 `deltaPot < 1` 100% 静默且不吞零头，附条件复伤尾注 `CONV-D1-04`）**：探索态离开系统时间满足 `cappedSec >= 60 && deltaPot >= 1` 返回时，自动在 `room_header` 下方顺排 **1 条 `system_notice`**，无需点「确认」关闭弹窗即可直接继续走图或点 `[休整]` / `[武学]` 消费通用潜能：
     ```text
     离屏历练（2时15分）：潜能 +96 · 经验 +120 · 银两 +45两（自动结算 · 不增年岁）
     ```
     - **条件尾注（`CONV-D1-04`）**：若本次离屏实际恢复了外伤或内力，则在句末自然附加 **`· 气血内息已调匀`**（若仍余内伤 `maxhp < fullHp` 附加 **`· 尚余内伤`**；满血满内离屏则零多余字）；若离开超过封顶上限，括号内简注 `已达 8 小时封顶 · 不增年岁`；若设备时钟明显回拨 `> 5 分钟`，仅吐 1 条温和灰字提示。
  2. **招架 `25%` 卸力余震双色战报**：直接复用 `TextBlockView` 的 `damage`（己受震）/ `accent`（敌受震）与 `applyFrameAtBeat: true`，零新增前端组件。

---

### 1.4 屏 4：底部指令区与 4 大抽屉（[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)）

#### ① 现网实码冗余逐行清单 `[已验证]`
| 区域与精确行号 | 现网实码冗余 / 摩擦 | 第一性原理减法处置 |
|---|---|---|
| **`[休整]` 抽屉顶栏与副头**<br/>[#L684-L711](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L684-L711) | 顶部挂着 `rest-granularity-cycle`（`粒度：破境/单次/连修`）；副头打印 `饱食 X/100 · 饮水 Y/100` | **全部删除**！抽屉顶部仅留标题 `休整与修炼` + `[收起]`，副头只留简洁的 `气血 X/Y（内伤 -Z）` 与 `内力 A/B（心法上限 C）`（无内力时自动隐藏内力行） |
| **`[休整]` 抽屉指令列表**<br/>[#L455-L527](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L455-L527) | 多达 **5–6 行**：`吸气` + `疗伤`（两项分开逼玩家来回点 6–10 下）+ `打坐`（默认 1 次只破 +1）+ `歇息` + `闭关 · 离线修行`（手点进出）+ `冥思 · 修炼法力`（死分支） | **合并删减至极致 2–3 行（全部 `<=4` 字纯武侠短标题，防 `360px@21px` 截断，闭环 `CONV-D1-01/03` & `CONV-PLAN-E-02`）**：<br/>① **`一键调息`**（副标 `全复气血与内力`，`AUTO_RECOVER`，`0` 潜能吸收探索 `吸气` + `疗伤` + `mode:'refill'` 免费回气，7 分支紧循环 1 下全复）；<br/>② **智能内力上限突破行（有门派内功且 `maxfp < fullFp` 时显示）**：<br/>· 安全静地且无内伤显 **`打坐冲关`**（副标 `免潜破境 · 上限 A→B`，**默认 `0` 潜能**走 `runInstantBatch({ kind: 'meditate_fp', maxSteps: 50000 })`，彻底杜绝 `pot === 0` 死锁！）；<br/>· 非安全区或身负内伤时，若仅缺当前内力且 `pot===0` 先由 `一键调息` 免费回满 `fp->maxfp`，破境钮显 **`潜能凝气`**（副标 `耗 X 潜能 · 不增岁`，显式传 `mode: 'condense'` 每潜 `max(3, floor(bon/7))`；潜能为 0 灰显 `回安全区无伤可免费打坐`）；<br/>③ **`客栈宿歇` / `卧榻小憩`**（副标 `免费全复伤内` / `免费复外伤内力`，仅客栈/卧榻节点显示，街巷野外自动隐藏）；<br/>④ **彻底删除 `quick-offline-btn`、`quick-meditate-mp-btn`**，仅在抽屉底部放 **1 行极浅静态注脚**：`离屏自动历练攒潜能（封顶 8h · 不增年岁）`（规避 `r=0` 满 1 潜需 `100s` 与“满 1 分钟”文案偏差，`CONV-PLAN-E-03`） |
| **闭关锁操作横幅**<br/>[#L531-L545](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L531-L545) | 占整行高度的 `offline-seclusion-bar`（`闭关修行中（食水与年岁已冻结） [出关结算]`） | **整块删除**！（仅保留极简兼容：若读入 `v0.1.0`/`v0.1.1` 旧闭关存档，载入时一次性调用 `RESOLVE_IDLE` 并显式清零 `offlineSession = null`，UI 永不再需要锁操作横幅） |
| **战斗底栏**<br/>[#L191, #L306-L413](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L306-L413) | 残留 `combat-mp-plus-cycle`（`#L372`）；仅 1 招绝招也要点 `[绝招]` 开二级抽屉；切磋态仍显示 `[服药]` 且 `[逃跑]` 可能失败反挨一剑 | ① **删除 `combat-mp-plus-cycle`**；<br/>② **单绝招 1-tap 直出（`QoL-2`）**：仅当 `deck.specials.length === 1 && Array.from(sp.name).length <= 6` 时首行直显招名（严禁拼接长 `disabledReason`，冷却最多显 `招名(N)` 或灰显招名，`tokens.css#L252` 补 `white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`）；<br/>③ **切磋态**隐藏 `[服药]` 钮、`[逃跑]` 改名 **`[收手]`**（100% 必成） |
| **师承请教与切磋抽屉**<br/>[#L38-L42, #L648-L677](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L648-L677) | `BATCH_GRANULARITY_OPTIONS` 含无用 `单次` 共 3 档，默认 `'one_step'` 且 `maxSteps: 40`；切磋无招式专项成长价值 | ① 瘦身为 **2 档：`一键学满`（默认，`maxSteps: 5000`）/ `升1级`**；请教区标题简洁明示 **`请教武艺（潜能 X）`**；<br/>② NPC 行动栏既有 **`[切磋]`** 钮（0 新增按钮）副标精简为 **`无损喂招`**（`CONV-D1-03`），胜出或向师长对练撑满 `>=3` 合惜败由 `grantSparMasteryInPlace`（带 `300s` 虚拟时钟同人冷却）注入专项招式进度 |

#### ② 减法后 `360×780` `[休整]` 抽屉与战斗底栏对比草图（`21px` 特大字号稳不截断）
```text
【改造前 [休整] 抽屉（5-6行 + 粒度钮 + 食水 + 横幅）】
┌──────────────────────────────────────┐
│ 休整与修炼     粒度:破境 [收起]       │ <- 视觉拥挤
│ 气血 60/85（满值100 · 内伤-15）      │
│ 内力 30/40 · 饱食 78/100 · 饮水 62/100│ <- 食水噪音
│ [吸气 · 内力补血]      耗15内->+25血  │
│ [疗伤 · 修复内伤]      耗20内->+10伤  │
│ [打坐 · 修炼内力]      蓄力30/80      │ <- 点90下才满
│ [歇息 · 安全宿歇]      客栈全复伤内   │
│ [闭关 · 离线修行]      1m~8h冻结食水  │ <- 忘点即0收益
│ [冥思 · 修炼法力]      (死分支)       │
└──────────────────────────────────────┘

【改造后 [休整] 抽屉（极致 2-3 行 · 4字纯武侠短标题 · 0潜能打坐不死锁）】
┌──────────────────────────────────────┐
│ 休整与修炼                     [收起]│ <- 删粒度钮!
│ 气血 60/85（满值 100 · 内伤 -15）    │ <- 删饱食/饮水!
│ 内力 30/40（心法上限 100）           │
├──────────────────────────────────────┤
│ [一键调息]             全复气血与内力 │ <- 1. 0潜能1下全复(含免费回内)!
│ [打坐冲关]         免潜破境·上限40->100│ <- 2. 安全无伤0潜能直冲(险地/带伤自动切[潜能凝气]不增岁)!
│ [客栈宿歇]             免费全复伤内   │ <- 3. 仅客栈/卧榻出现, 其余场景仅2行!
│ 离屏自动历练攒潜能（封顶8h · 不增年岁）│ <- 零按钮/零模式切换!
└──────────────────────────────────────┘

【改造后战斗底栏（单绝招1-tap直出 + 切磋防误吃药）】
┌──────────────────────────────────────┐
│ [普攻]    [流云疾刺]    [吸气]       │ <- <=6字单绝招直出, nowrap绝不折行
│ [加力+8]  [服药]   [调招]   [逃跑]   │ <- 切磋态自动隐藏[服药], [逃跑]变[收手]必成
└──────────────────────────────────────┘
```

---

### 1.5 屏 5：4 底栏覆盖页（[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx)）

#### ① 逐页签实码减法清单 `[已验证]`
| 页签与精确行号 | 现网实码冗余 / 噪音 | 第一性原理减法处置 |
|---|---|---|
| **`character` 人物页**<br/>[#L430-L465](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L430-L465) | 打印 `法力`（`#L448-L453`）与 `饱食/饮水`（`#L454-L456`）；内伤旁挂旧版单项 `疗伤 · 修复内伤`（`#L438`）；`gold === 0` 时隐藏银两造成排版跳动（`#L459`） | **删 `法力` 与 `饱食/饮水` 两行**；内伤快捷钮统一为 `一键调息`（派发 `AUTO_RECOVER`）；资粮行恒显 **1 行三元正交资源**：**`经验 X · 潜能 Y · 银两 Z 两`**（`0 两` 亦恒显不跳行，`CONV-D1-05`） |
| **`skills` 武学页**<br/>[#L95, #L196, #L491, #L521-L533, #L652, #L664-L714](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L664-L714) | ① `SKILL_SLOTS` 残留 `['magic', '法术']`（`#L95`）与 `hasMagic` 死分支；<br/>② 末尾 **`静修与闭关`（`#L664-L709`）** 与顶部 `[休整]` 抽屉完全重复（4 个重复按钮共 `2,222 B` 源文！）；<br/>③ 演练按钮硬编码 `maxSteps: 40`（`#L652`），且对《归元吐纳功》等 `allow_practice: false` 心法渲染了灰显死按钮（`#L649`）；<br/>④ 无可演练武学时仍常驻 `skills-batch-cycle` 粒度控件（`#L524`） | ① **仅在 UI `SKILL_SLOTS` 隐藏 `magic` 并删 `hasMagic` 死分支（硬红线 `CONV-PLAN-E-04`：严禁修改 `SkillSlotKey`、`equippedSkills.magic` 与 [save.ts#L201](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L201) `REQUIRED_SKILL_SLOTS`！）**；<br/>② **整块删除 `#L664-L709` 重复 `静修与闭关` 4 按钮**，统一引导走顶部血量胶囊 1 键 `[休整]`，但**严格保留 `#L710-L714` `: isInjured ? (<div>身负内伤…</div>)` 提示分支**（保障 [storage-and-shell.test.tsx#L232](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L232) 强断言 `/身负内伤/` 零回归！）；<br/>③ 对 `allow_practice === false` 的非基础心法（如《归元吐纳功》），**直接移除灰显演练钮、仅附 1 行浅字 `须向师长请教`**（`CONV-D1-01`）；<br/>④ 仅存在 `allow_practice === true` 武学时在页顶显示 **`武学（潜能 X）`** + **`一键学满 / 升1级`**（`maxSteps: 5000`）；每门可演武招式只放 **1 枚 4 字纯武侠智能主钮**（`CONV-D1-03`）——齐备 4 项演武约束显 **`演武专练`**（`PRACTICE_SKILL`，保 `practice-skill-${id}`），未满足但未触 `basicLv`/`exp` 墙切为 **`潜能研习`**（`STUDY_POT_SKILL`，严格硬锁 `allow_practice === true && !is_basic`，下附 1 行浅字提示） |
| **`inventory` 行囊页**<br/>[#L721-L824](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L721-L824) | 整体已非常简洁（已穿披挂 + 随身物件 + 信物 + 满包暂存一键取回） | 保持零增重；仅随内容改造同步呈现热肉包（`脱战回血 +45`）与竹筒清水（`脱战回内 +35，上限不超过内力上限`）清晰描述 |
| **`more` 更多页 & `settings` 卷宗存档**<br/>[#L345-L390, #L995-L1172](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L995-L1172) | ① 进阶设置 7 项已收进折叠区（很好）；② `卷宗存档` 列表未区分 `自动卷宗`（离屏行功）与 `卷宗其一~三`（定格备份）；③ 已封存的版本与检查更新卡片在 `卷宗存档` 底部 | ① **100% 完整保留已封存 `settings-version-card`（`#L1132-L1172`）与 `updateCheck.ts`**；<br/>② `more` 页 `卷宗存档` 副标轻露 `v{getAppVersion()}`（若有待切新版则显 `发现新版`），零增层级；<br/>③ `settings` 页与 `storage.ts#L25` 明确标注 **`自动卷宗（离屏自动行功）`** vs **`卷宗其一~三（定格备份）`** |
| **4 底部页签**<br/>[AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx) | `江湖 / 武学 / 行囊 / 更多`（每钮 `86px × 46px` 单手热区） | **永久锁死 4 页签**，绝不加第 5 页签、绝不加悬浮挂机球 |

---

### 1.6 关键交互设计：如何在 UI 上 1 眼看懂「通用资源一键强化」vs「手动专项累积（加更多）」？

遵循用户核心指示（**挂机慢产通用资源、手动快；手动增强可选通用资源累积，也可做专项累积，区别是专项加得多**），绝不造新界面或复杂弹窗，直接在玩家本就要点的 **3 个既有触点** 上用朴素纯文字形成直观对比：

1. **离屏归来（自动慢产通用资源）**：主舞台 1 条自然流式文字——`离屏历练（2时15分）：潜能 +96 · 经验 +120 · 银两 +45两（自动结算 · 不增年岁）`（如实际恢复外伤/内力附 `· 气血内息已调匀`，余内伤附 `· 尚余内伤`）。
2. **手动赚资源（手动快 `10x~15x`）**：北郊除恶 / 悬赏 / 奇遇战后结算同口径直报 `经验 +60 · 潜能 +30 · 银两 +45两`（单场 20 秒抵挂机近 1 小时，体感差距清晰可见）。
3. **资源投向增强（`<=4` 字纯武侠短钮 + 朴素人话副注，`360px @ 21px` 零公式腔、零折行截断）**：
   ```text
   ┌──────────────────────────────────────┐
   │ 武学（潜能 320）    [一键学满 / 升1级]│ <- 顶行一眼见通用潜能余量
   ├──────────────────────────────────────┤
   │ 清风剑法 12级 · 粗通皮毛   有效 22   │
   │ 激发 · 配为招架 · [演武专练]         │ <- 4字纯武侠短钮同行稳不折行!
   │ 演武省三成潜能                       │ <- 1行朴素人话副注, 去手游公式腔
   ├──────────────────────────────────────┤
   │ 踏雪无痕 8级 · 初窥门径    有效 18   │
   │ 激发 · [潜能研习]                    │ <- 带伤/内力未足时自动切通用潜能不卡手
   │ 通用直升 · 疗伤配兵后演武更省        │
   ├──────────────────────────────────────┤
   │ 归元吐纳功 10级 · 初学乍练  有效 15  │
   │ 激发 · 须向师长请教                  │ <- 删去不可自演心法的灰显死按钮!
   └──────────────────────────────────────┘
   ```
   - **武学根基/心法/读书**：NPC 抽屉 **`请教`**（`LEARN_SKILL`，通用潜能一键学满）；
   - **门派招式**：`skills` 页单卡 **1 枚 4 字智能主钮**自动在 **`演武专练`**（`PRACTICE_SKILL`，耗 1 潜省三成；若 `pot===0` 灰显提示 `潜能不足，可切磋喂招或历练获取`，备选怀旧 `0` 潜能见支柱一 §四拍板项 #3）与 **`潜能研习`**（`STUDY_POT_SKILL`，严格限 `allow_practice === true && !is_basic`）间切换；同时 NPC 抽屉 **`切磋`**（副标 `无损喂招`）打赢同阶对手或向师长对练撑满 `>=3` 合惜败（`50%` 心得）均可 **`0` 潜能**注入专项招式进度（带 `300s` 同人虚拟时钟节制防宏刷）；
   - **内力上限（`maxfp -> fullFp`）**：回当下内力永远 `0` 潜能归 **`一键调息`**（`AUTO_RECOVER` / `mode:'refill'`）；安全无伤 **`打坐冲关`** 升格为默认 **`0` 潜能**（推进虚拟时钟，由 `runInstantBatch(maxSteps: 50000)` 同步一键直冲，彻底杜绝 `pot === 0` 死锁！）；非安全区或带内伤时提供 **`潜能凝气`**（`mode: 'condense'`，每潜 `max(3, floor(bon/7))`，免时辰不增岁速冲上限），让通用潜能仍可贯通内力环节。

---

## 二、统一 `v0.1.2` 终版施工清单（`U1`–`U8` 单一权威基线）

本清单正式收口此前 [v012-ops-engineering-plan.md](file:///D:/projects/wuxia-mud/docs/plans/v012-ops-engineering-plan.md) 的 A1–A5、`#308` 对抗 CR 裁决 `AFK-CR-01..05`、本次全屏减法及已封存版本更新能力，供 Wave 1 / Wave 2 工程代理照单施工（不再分头查阅多份旧草稿）：

| 编号 | 模块名称 | 精确源码落点与硬工程契约 |
|---|---|---|
| **`U1`** | **战斗命中重算 + 招架 `25%` 余震（3 处耦合点闭环）** | ① [formulas.ts#L114](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L114) `computeKfPower` 补低阶线性底数 `12 + 3·attr1`（`Lv 210` 仅占 `0.8%`）；<br/>② [combat.ts#L307-L370](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L307-L370) 改为单骰 `10·AP : 3·DP : 2·PP`（直击 `66.7%` / 闪避 `20.0%` 零伤 / 招架 `13.3%` 严格 `0` 内伤 + `25%` 卸力余震 `max(1, floor(base*0.25) - floor(pdef/4))`）；<br/>③ **3 处必改联动**：`#L445` & `#L1084` 严格按 `core.outcome === 'hit' \|\| core.outcome === 'special'` 判定直击命中（**招架余震永不触发 `#L1002-L1013` 点穴定身、不增 `landedCount`**）；`#L456-L484` 拆出独立 `parry` 双色余震分支（`applyFrameAtBeat: true`，返回真实 `hpDamage: core.hpDamage` 令 `#L599/#L921/#L1058` `COMBAT_TURN.damage` 准确）；`#L1084-L1118` 多段绝招单列 `else if (core.outcome === 'parry')` 及全招架合计文案；<br/>④ [content/packs/anping_demo/dialogues.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/dialogues.yaml) `dlg_evil_ruffian` 补 1 句新手空手领剑提示。 |
| **`U2`** | **彻底去食水 + 清茅山/万兽入口 + 清理死魔法桩 + 防 `fp` 灌穿套利** | ① `clock.ts#L159-L171` 停扣 `food/water`（脱战慢回血回内无条件生效）；移除 `cultivation.ts#L136,#L301,#L448,#L609`、`batch.ts#L44-L64`、`queries.ts#L82-L90,#L941` 食水阻塞与告警；**`SaveEnvelope v1` 静默保留 `food/water/mp/maxmp/mpPlus` 数值字段**；<br/>② 删除 [naming.yaml#L86-L110](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L86-L110) `sect_wanshou` 与 `sect_tianshi`；将 `meditateMpInPlace`（[cultivation.ts#L582-L680](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L582-L680)）缩为 5 行纯武侠拒绝桩；<br/>③ **防套利必修**：修正 [effects.ts#L508-L514](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L508-L514) 正向 `add_stat: fp` 封顶于 **`Math.max(p.fp, p.maxfp)`**（绝不灌穿 `2*maxfp`）；`checkItemUseEffectiveness`（`#L286-L293`）对 `maxfp === 0` 喝清水返回专有提示；<br/>④ [common-items.yaml#L40-L71](file:///D:/projects/wuxia-mud/content/core/common-items.yaml#L40-L71) 热肉包改脱战 `+45 hp`、清水改脱战 `+35 fp`；[anping_demo/maps.yaml#L25-L31](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml#L25-L31) 西街【老水井】按方案甲改为纯风物叙事 + `add_rumor`（零 HP/FP 套利）。 |
| **`U3`** | **切磋 `preSpar` 精确赋值复原 + 切磋「收手」必成/禁耗药 + 防刷节制切磋喂招** | ① `ActiveCombatState` 增 Tier 1 可选字段 `preSpar?: { hp, maxhp, fp, mp }`（`cloneState` 深拷、`save.ts#L277` 可选校验）；<br/>② `restoreSparVitalsInPlace` 统一覆盖 `spar_win / spar_loss / COMBAT_FLEE / max_rounds_draw` 全部 4 出口，采用**精确赋值还原快照**（`p.maxhp=snap.maxhp; p.hp=snap.hp; p.fp=snap.fp; p.mp=snap.mp; syncPlayerDerivedCaps`，**严禁 `Math.max(cur, snap)` 防切磋吸气→收手白嫖**）；<br/>③ `spar` 态禁止消耗丹药并隐藏前端 `[服药]`；`spar` 态逃跑显示 **`收手`** 且跳过掷骰/僵直/Boss 拦截 100% 必成，维持 `result: 'fled'` 且**不增 `defeatedCount`**；<br/>④ **防刷节制 `grantSparMasteryInPlace`（闭环 `CONV-D1-02` & `CONV-PLAN-E-01`）**：回调单场基准 `P_spar = Math.max(12, Math.round(potPerHour(r_eff) * 0.25))`（15 分钟挂机当量）；在 `state.vars['spar_cd_' + npcId] = state.virtualTimeSec + 300` 加纯虚拟时钟同人领悟冷却（1 时辰，零系统时钟零升版，仅实际发放时写入，堵死 6 秒宏刷）；秒杀锁收紧为 **`c.round >= 3`**；同时打通安平镇新手期——对 `role_tag === 'teacher'` 或 `enemyComposite > playerComposite` 师长撑满 `c.round >= 3` 即便惜败（`spar_loss`，非收手）亦获 **`50%`** 指点心得、`playerComposite <= 6` 初学期平滑放宽对手门槛至 `enemyComposite >= 1`、切磋内力门槛柔和为 **`maxfp >= Math.floor(effLv * 5)`**（逐级重检 `basicLv/exp/maxfp` 墙不越级）。 |
| **`U4`** | **`AUTO_RECOVER`（7 分支）+ `MEDITATE_FP` 三模式原子步 + `STUDY_POT_SKILL` + CLI 同构** | ① 新增纯命令 `AUTO_RECOVER`（`parser.ts` 与 `cli-runner/src/renderer.ts` 补 `调息/tiaoxi`、`研习 <武学>` 与 `凝气`，删 `冥思/闭关/出关`；底层保留 `RECOVER_HP`/`HEAL_INJURY`），`0` 潜能覆盖全 7 态：满态 `0s` 早退 → 客栈/无内伤卧榻优先 → 有内功且 `maxfp>0` 紧循环（含带内伤卧榻兜底与 `MAX_RECOVER_STEPS=240` 进益守卫）→ `hasActiveSectForce && maxfp===0` 指引先打坐 → `!hasActiveSectForce && fp>0` 保留存量吸气（护 `AUD-04/11`）→ 无内功指引；<br/>② **`MEDITATE_FP` 显式可选 `mode?: 'breakthrough' | 'condense' | 'refill'`（闭环 `CONV-D1-01` & `CONV-PLAN-E-02`）**：`'breakthrough'`（默认）为**安全无伤 `0` 潜能原子破境步**（完美兼容 `stepBatch(maxSteps: 2/10/12)` 单测与 CLI `打坐 12`，前端 `[打坐冲关]` 调 `runInstantBatch({ kind: 'meditate_fp', maxSteps: 50000 })` 带 `remainingTicks` 解析步进 `<2ms` 一键直冲 `fullFp`）；`'refill'` 永免潜能回 `fp -> maxfp`（野外/带伤且 `pot===0` 绝不锁死免费回内）；`'condense'` 供非安全区/带伤耗潜能每潜 `max(3, floor(bon/7))` `0s` 不增岁一键凝气；<br/>③ **`STUDY_POT_SKILL { skillId }`（闭环 `CONV-D1-01` & `CONV-PLAN-E-05`）**：严格硬锁 **`def.practice_constraints.allow_practice === true && !def.is_basic`**，内部硬设 `MAX_STUDY_TICKS = 20_000` 熔断且整次至多写 `1` 条 `recentLogs`（`AUD-03`）；`learn`/`practice`/`study_pot` 前端全部调用点（`ContextQuickTextRow.tsx#L666` 与 `PureTextOverlaySheet.tsx#L652`）统一 `maxSteps: 5000` 默认 `'until_stop'`；<br/>④ 同步重构 [packages/engine/src/queries.ts#L865-L1010](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L865-L1010)（`selectRestMenuPreview` 移除已删 `validateOfflineStart` 调用并输出 `autoRecover` + `meditate` 模式预览；`selectSkillsTextList` 输出 `canPractice`/`canStudyPot`）及 [apps/cli-runner/src/session.ts#L537](file:///D:/projects/wuxia-mud/apps/cli-runner/src/session.ts#L537)（移除 `'meditate_mp'` 联合类型防 `typecheck` 报错）；同步清理 [packages/engine/src/index.ts](file:///D:/projects/wuxia-mud/packages/engine/src/index.ts) 与组件死导出保障 Rollup Tree-shaking（`CONV-PLAN-E-06`）。 |
| **`U5`** | **零选择无缝本地系统时间自动挂机（完全闭环 `AFK-CR-01..05` & `CONV-PLAN-E-03`）** | ① **原地替换 `clock.ts` 273 行旧手动闭关**：移除旧 `validateOfflineStart`（76 行）与旧多分支 `resolveOfflineSession`（197 行）及 `engine.ts` `OFFLINE_ALLOWED_COMMANDS` 锁，替换为极简 `O(1)` 纯确定性命令 **`RESOLVE_IDLE { elapsedSec }`**（严格按支柱一 §2.2 下取整闭式产出 `潜能` + 配套 `经验/银两`；禁用 `max(1, ...)`，**仅当 `cappedSec >= 60 && deltaPot >= 1` 才结算并推进 `anchorMs`**；离屏回满外伤 `hp=maxhp` 与 `fp=max(fp, maxfp)` 且在摘要附条件尾注 `· 气血内息已调匀`/`· 尚余内伤`，严禁白洗内伤、严格 `advanceAge: false`）；**幂等清零旧闭关（`CONV-PLAN-E-04`）**：保留 `state-types.ts#L145`、`state-utils.ts#L65`、`engine.ts#L169` 与 `save.ts#L240-L246,#L371` 的 `offlineSession` 校验兼容旧档，且 **`engine.ts` 处理 `RESOLVE_IDLE` 必显式执行 `next.offlineSession = null`** 杜绝旧档重复折算；<br/>② **系统时钟 100% 留在壳层且 `GameState` 零新增字段（`AFK-CR-01`）**：`GameState` 零新增持久化字段；真实墙钟锚点 `{ idleAnchorMs, maxSeenWallMs }` 存于 **`SaveEnvelope.extensions`**（`save.ts#L59,#L152`）；<br/>③ **同步 `<96 B` `localStorage` 水位键 + 沙箱容错（`AFK-CR-02` & `CONV-PLAN-E-06`）**：维护 `wuxia_auto_meta_v1 = { eventSeq, anchorMs, maxSeenMs, tabId }`（读 `< 0.02 ms`），全部读写包裹 **`try / catch`** 平滑降级至内存态 + `SaveEnvelope.extensions`（防 Android WebView 无痕/沙箱 `SecurityError` 阻断同步操作）；<br/>④ **完备 4 条前台防双领不变量（闭环 `CONV-PLAN-E-03`）**：<br/>· *前台非只读行动前检与刷新*：`dispatchCommand`（除 `RESOLVE_IDLE / LOOK / SHOW_MAP / SET_CONFIG`）与 `runInstantBatch` 前若 `activeCombat===null && activeDialogue===null && nowMs - idleAnchorMs >= 60_000` 先补结 `RESOLVE_IDLE`，随后前台行动落盘刷新 **`idleAnchorMs = nowMs`**（彻底封死“前台打怪 1h + 切屏 5s 双领 1h 离线潜能”漏洞！）；<br/>· *纯切屏暗中观察不丢秒*：`hidden / pagehide` 只 flush 防抖存档（写入当前内存 `idleAnchorMs`，**严禁改写为 `nowMs`**）；`visible` 若 `<60s` 或 `deltaPot===0` 且未点操作则保留 `idleAnchorMs` 不吞一秒；<br/>· *战斗冻结 vs 对话延后*：`activeCombat !== null` 冻结挂机并在退战转 `null` 时置 `idleAnchorMs = nowMs`；`activeDialogue !== null` 暂缓结算且不重置 `idleAnchorMs`，关对话转 `null` 瞬间立即补结整段收益再置 `idleAnchorMs = nowMs`；<br/>· *4 来源初始化表*：`new_game / manual_slot / external_import` 一律强制重置 `idleAnchorMs = nowMs` 并覆写 `wuxia_auto_meta_v1`（防新角色继承旧缓存 8h）；`auto_slot` 若触发旧 `offlineSession` 一次性折算则折算后立刻置 `idleAnchorMs = nowMs` 禁二次结算，否则取 `max(extensions.idleAnchorMs ?? validSavedAtMs ?? nowMs, matchingLocalMetaAnchorMs)`；NTP `[-300s, 0)` 静默 `0` 收益、`< -300s` 温和提示并锁 `maxSeenWallMs`；单次硬封顶复用 `balance.yaml#L65` `offline_cap_sec`（`8h`，改 `12h` 仅 1 行 YAML）。 |
| **`U6`** | **3 项 `< 30` 行高 ROI 微优化（`QoL-1/2/3`）** | ① **QoL-1**：`stats.ts` `autoEquipNewSkillIfSlotEmpty` 严格在 `effects.ts#L672` 与 `cultivation.ts#L230-L235`（`0→1` 突破后）调用，外加 `effects.ts#L134` 主动穿剑唯一匹配空槽联动；**硬锁：仅当本次确实写入了原本为空的 `weapon`/`unarmed` 主槽时才联动写空 `parry` 槽**（防主槽已有 `basic_sword` 时失配降防），且严禁拾取兵器自动穿戴；<br/>② **QoL-2**：`ContextQuickTextRow.tsx#L317-L326` 单绝招直出限定 `deck.specials.length === 1 && Array.from(sp.name).length <= 6`，严禁拼长 `disabledReason`，`tokens.css#L252` 补 `white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`；<br/>③ **QoL-3**：`combat.ts#L737-L738` 战败还阳默认 `maxhp = fullHp; hp = maxhp;`。 |
| **`U7`** | **全屏纯文字减法 UI 落盘（§一 全部改造）** | 按 §1.1–1.6 逐屏落地：创角续游区分 `【自动卷宗】` vs `（定格）` + `颖悟` 调 `{16,18,25,21}` + 去 `负重`/`命数`（保留确定性默认 `seed=20261228` 与 `gateWarnings` 留口）；顶栏删食水/法力；`[休整]` 瘦身极致 2–3 行（`<=4` 字短标题）+ 删 `offline-seclusion-bar` & `rest-granularity-cycle`；`character` 页恒显 `经验 X · 潜能 Y · 银两 Z 两`（`0 两` 不隐藏）；`skills` 页删重复 `静修与闭关`（严格保留 `#L710-L714` `isInjured`）、UI `SKILL_SLOTS` 隐藏 `magic`（严禁动 `save.ts#L201`）、心法删灰显演练钮改 `须向师长请教`、可演武单卡 4 字短钮 `演武专练` / `潜能研习`；NPC `[切磋]` 补 `无损喂招` 副标；`more` 页轻露版本号；`settings` 标清自动/定格卷宗。 |
| **`U8`** | **已封存版本与检查更新原样保留** | 完整保留 [PureTextOverlaySheet.tsx#L1132-L1172](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L1132-L1172) 与 [updateCheck.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/updateCheck.ts)（已于 `20261229_v012_check_update_btn` 双签封存，零改动）。 |

---

## 三、`dist-pwa/assets < 150 KiB`（`153,600 B`）实证字节账本与 `SaveEnvelope v1` 契约

### 3.1 基于一手源码测量（`~30 KB` 死源码删减）的终版 GNU `gzip -9` 字节账本

现网基线（已含 `U8` 检查更新按钮）：`dist-pwa/assets` GNU `gzip -9 =` **`153,584 B / 153,600 B`**（仅余 `16 B`）。

| 类别 | 模块与实测删改源文规模 | 预估 GNU `gzip -9` 增量 |
|---|---|---:|
| **大减法削减项** | ① **食水全链路清零**（`PureTextStatusHeader` 4 态告警 + `queries.ts` + `cultivation.ts` 4 处 + `batch.ts` + 人物页/休整/客栈文案，`~4.5 KB` TS/TSX） | **`-400 ~ -500 B`** |
| | ② **纯武侠死魔法桩清零**（`meditateMpInPlace` `3,661 B` + `ContextQuickTextRow` 2 处死分支 `1,176 B` + `PureTextOverlaySheet` 冥思/法术 `~450 B` + `PureTextStatusHeader` `法` 分支，`~5.3 KB` TS/TSX） | **`-420 ~ -540 B`** |
| | ③ **清创角茅山/万兽冗余 YAML**（`naming.yaml#L86-L110` `sect_wanshou` + `sect_tianshi`，实测 `1,131 B` YAML / `615 B` 独立 gz） | **`-260 ~ -360 B`** |
| | ④ **原地替换旧手动闭关引擎**（`clock.ts` `validateOfflineStart` `3,241 B` + `resolveOfflineSession` `8,029 B` + `engine.ts` `OFFLINE` 锁与处理器 `2,800 B`，实测 `14,070 B` TS！） | **`-680 ~ -860 B`** |
| | ⑤ **全屏 UI 合并瘦身**（探索 `吸气+疗伤` 合并 + `BATCH_GRANULARITY_OPTIONS` 3→2 + 删 `quick-offline-btn` / `offline-seclusion-bar` `1,809 B` + 删 `rest-granularity-cycle` `464 B` + 删 `skills` 页重复 `静修与闭关` `2,222 B`，实测 `~5.2 KB` TSX） | **`-420 ~ -550 B`** |
| **削减合计（`~30.2 KB` 源文）** | | **`-2,180 ~ -2,810 B`** |
| **终版新增项** | ① `U1` 战斗命中 `10:3:2` + 招架 `25%` 余震 + `combat.ts` 3 处联动 + 恶徒领剑提示 | **`+200 ~ +240 B`** |
| | ② `U2` `effects.ts#L510` 正向 `fp` 封顶 + `maxfp===0` 提示 + 肉包/清水/老水井纯风物 YAML | **`+25 ~ +40 B`** |
| | ③ `U3` `preSpar` 精确赋值快照 + 4 出口统一 + 切磋禁药/收手必成 + `grantSparMasteryInPlace`（~35 行喂招专项） | **`+265 ~ +325 B`** |
| | ④ `U4` `AUTO_RECOVER` 7 分支 + 双轨一步打坐 + `STUDY_POT_SKILL`（~20 行）+ 单拷贝请教/演练紧循环 | **`+250 ~ +320 B`** |
| | ⑤ `U5` 极简 `O(1)` `RESOLVE_IDLE`（含 8 行旧 `offlineSession` 垫片，`GameState` 零新增字段）+ `SaveEnvelope.extensions` 锚点 + `<96 B` `wuxia_auto_meta_v1` 同步水位键 + 智能双轨标签 | **`+430 ~ +555 B`** |
| | ⑥ `U6` + `U7` `QoL-1/2/3`（含穿剑联动/招架锁/`<=6` 字直出/`nowrap`）+ 创角卷宗区分标签 + `更多` 页版本露白 | **`+130 ~ +170 B`** |
| **新增合计** | | **`+1,300 ~ +1,650 B`** |
| **最终净增量** | **大减法对冲全部新增后的真实落点** | **`-530 B ~ -1,510 B`（预测落点 `152,074 ~ 153,054 B`，即 `148.5 ~ 149.5 KiB`！）** |

> **关键架构裁决与一手真机压缩验证（`CONV-PLAN-E-06`）**：独立工程 CR 在 WSL 下对现网 `dist-pwa/assets/index-wk10QVa1.js` 仅剥离 4 块连续死代码并实跑 GNU `gzip -9 -c` 实测即省 **`-1,570 B`**（`resolveOfflineSession -847 B`、`meditateMpInPlace -370 B`、`skills 静修与闭关 -208 B`、`offline-seclusion-bar -111 B`），叠加上 `validateOfflineStart`、`naming.yaml` 茅山/万兽、顶栏食水与休整合并，实证 `-2,180 ~ -2,810 B` 缩减完全可靠！施工期同步清理 `packages/engine/src/index.ts` 及组件死导出保障 Rollup Tree-shaking，即可在无需强绑异步 JSON 外置的前提下将整个 `v0.1.2` 终版稳落 **`152.1 ~ 153.1 KiB`（距 `153,600 B` 硬红线留出 `546 ~ 1,526 B` 余量）**；如实测仍有紧绷，仍保留 [m1-extensibility-and-maintenance-architecture.md](file:///D:/projects/wuxia-mud/docs/plans/m1-extensibility-and-maintenance-architecture.md) §1.4 内容 JSON 外置（立省 `13.33 KiB`）作为终极结构安全阀。

### 3.2 `SaveEnvelope v1` 零迁移兼容与系统时间安全契约（落实 `AFK-CR-01..05` & `CONV-PLAN-E-03/04/06`）

| 持久化层 | 精确变更与兼容性保障 | 防踩坑 / 防作弊红线 |
|---|---|---|
| `SaveEnvelope.schema_version` | 严格保持 **`1`**（零升版、零迁移器） | `v0.1.0`/`v0.1.1` 本地 IndexedDB 与所有已发 `WXM1` 100% 原生秒读 |
| `GameState`（受 SHA-256 保护） | ① 静默保留 `player.food / water / mp / maxmp / mpPlus`（保 [save.ts#L213](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L213) 校验）；**严禁改动 `SkillSlotKey`、`equippedSkills.magic` 及 [save.ts#L201](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L201) `REQUIRED_SKILL_SLOTS`**；<br/>② `ActiveCombatState.preSpar?` 为 Tier 1 可选字段；<br/>③ 完整保留 `state-types.ts#L145`、`state-utils.ts#L65`、`engine.ts#L169` 与 [save.ts#L240-L246,#L371](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L240) 的 `offlineSession` 校验（且 `RESOLVE_IDLE` 必显式置 `next.offlineSession = null`）；<br/>④ **严禁在 `GameState` 存放任何 `Date.now()` 墙钟时间戳** | 保全 `cli-golden-replay` `finalStateJson` / `wxm1Code` 100% 确定性；跨机 `WXM1` 密令零旧设备时间戳污染、体积零膨胀；旧闭关存档一次性折算后绝不重复结算 |
| `SaveEnvelope.extensions`（位于 `state` SHA-256 之外） | `auto` 槽存 `{ idleAnchorMs: number, maxSeenWallMs: number }`（[save.ts#L59,#L152](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L59) 已原生透传保留）；`slot_1..3` 与 `WXM1` 不参与自动结算 | `new_game`/`manual_slot`/`external_import` 一律强制重置 `idleAnchorMs = nowMs` 覆写缓存；`auto_slot` 折算完旧 `offlineSession` 后立刻置 `nowMs` 禁二次结算 |
| `localStorage` 同步键 `wuxia_auto_meta_v1` | `< 96 B` JSON：`{ eventSeq, anchorMs, maxSeenMs, tabId }`（读 `< 0.02 ms`），全部读写包裹 **`try / catch`** 沙箱容错 | ① 前台非只读操作前先补结并刷新 `idleAnchorMs = nowMs`（防前台活跃 + 切屏 5s 双领）；② `pagehide`/`hidden` 只 flush 防抖存档**严禁重置 `anchorMs`**；③ 多页签检出更高 `eventSeq` 拒重算并拉最新 `auto`；④ 无痕受限 WebView 自动降级不抛错 |

---

## 四、全仓受影响测试与烟测总清单（13 处实码定位，施工零盲跑红灯）

经静态全仓扫描 `18` 个测试/烟测文件，确认以下 **13 处测试文件** 须随 Wave 1 / Wave 2 同步更新并补齐回归用例（同时明确 [packages/engine/tests/fixtures.ts#L82-L90](file:///D:/projects/wuxia-mud/packages/engine/tests/fixtures.ts#L82-L90) 的引擎单测 Mock `ins_well` / `item_water_gourd` **保持不变**，零改动 [navigation-dialogue-formatter.test.ts#L148-L151](file:///D:/projects/wuxia-mud/packages/engine/tests/navigation-dialogue-formatter.test.ts#L148-L151)）：

| 波次 | 测试文件与精确行号 | 须同步更新的既有断言 | 须新增的核心回归用例 |
|---|---|---|---|
| **W1** | [packages/content-schema/tests/content-schema.test.ts#L94-L102](file:///D:/projects/wuxia-mud/packages/content-schema/tests/content-schema.test.ts#L94-L102) | `reg.sectsMeta` 长度由 `9` 改为 **`7`**（6 纯武侠门派 + 逍遥散人），断言 `sect_tianshi` / `sect_wanshou` 已彻底移除 | 校验剩余 7 派 `affinity_rules` 与 `gender_lock` 全部通过 Schema 检验 |
| **W1** | [packages/engine/tests/prng-hash-formulas.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/prng-hash-formulas.test.ts) | 4 处 `computeKfPower` 期望值补线性底数 `12 + 3·attr1` | 验证 `Lv 0..8` 武器命中生效 & `Lv 210` 渐近偏差 `< 1%` |
| **W1** | [packages/engine/tests/combat.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/combat.test.ts) | 更新既有 `spar` 战后 `hp=1` 与战败 `hp=1` 断言 | `10:3:2` 分布与招架 `25%` 余震（严格 `0` 内伤、真实 `COMBAT_TURN.damage`、**招架永不触发定身**、多段全招架无空括号）；`preSpar` 全 4 出口精确赋值还原（含「切磋吸气→收手」零白嫖、收手不增 `defeatedCount`、老档无 `preSpar` 兜底）；切磋禁吃药 & 收手必成；**`grantSparMasteryInPlace` 防刷节制单测（`c.round >= 3`、`spar_cd_<npcId>` `300s` 冷却、师长惜败指点心得、`playerComposite<=6` 平滑下限、逐级防越墙）** |
| **W1** | [packages/engine/tests/cultivation-clock-replay.test.ts#L73-L82,#L152-L305](file:///D:/projects/wuxia-mud/packages/engine/tests/cultivation-clock-replay.test.ts#L73-L82) & [conditions-effects-guards.test.ts#L198-L265](file:///D:/projects/wuxia-mud/packages/engine/tests/conditions-effects-guards.test.ts#L198-L265) | ① 清理 `cultivation-clock-replay.test.ts#L73-L82` `medMp` 链（`s = medMp.nextState` → `s = med.nextState`）；<br/>② 移除 `conditions-effects-guards.test.ts#L222-L229` `thirst_low` 断言，确保 `#L198` `practice` 前置符合新契约；保留 `#L208` `maxSteps: 2` 原样通过；<br/>③ 迁移旧 `START_OFFLINE` 用例至 `RESOLVE_IDLE { elapsedSec }` | ① `RESOLVE_IDLE` 闭式通用资源产出（`<60s` 或 `deltaPot<1` 静默不吞零头、严格下取整子加性、`8h` 封顶、年岁 `+0`、外伤满不洗内伤及条件尾注、战斗态拒绝、显式 `offlineSession = null` 防重复折算）；② `STUDY_POT_SKILL`（硬锁 `allow_practice && !is_basic`、`MAX_STUDY_TICKS=20000`、单条 `recentLogs`）、`PRACTICE_SKILL` 与 `MEDITATE_FP` 三模式（`'breakthrough'` 0 潜能 / `'refill'` 永免潜能 / `'condense'` 耗潜能免岁）；③ `AUTO_RECOVER` 全 7 分支；④ `learn` `0→40` `maxSteps: 5000` `< 5 ms`；⑤ QoL-1 突破 `0→1`、主动穿剑联动与主槽非空禁写空 `parry` |
| **W1** | [packages/engine/tests/v011-mechanics-and-clarity.test.ts#L176-L232,#L371-L390,#L416-L645](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L176-L232) | ① `#L176-L232` `AUD-13` 僵直禁逃用例从 `spar` 切为 `duel`，补 `spar` 僵直/Boss 必成收手正交断言；② `#L371-L390` 保持 `executedSteps === 10` 原样通过（得益于单步 `MEDITATE_FP` 原子破境）；③ 更新食水拦截、旧 `START_OFFLINE` 锁及 `#L635-L645` `NaN/Infinity` 守卫迁移至 `RESOLVE_IDLE` | 验证 `effects.ts#L510` 正向 `fp` 封顶 `Math.max(p.fp, p.maxfp)` + `maxfp===0` 清水 `AUD-14` 提示；验证【老水井】纯风物+传闻零数值套利；验证 `potential === 0` 时安全区 `[打坐冲关]` 与野外 `mode:'refill'` 永不死锁 |
| **W1** | [packages/engine/tests/anping-demo-integration.test.ts#L16,#L42-L45](file:///D:/projects/wuxia-mud/packages/engine/tests/anping-demo-integration.test.ts#L16) | ① **`#L16` 必改（`CONV-PLAN-E-04`）**：`expect(reg.sectsMeta.length).toBeGreaterThanOrEqual(8)` 同步改为 **`toBe(7)`**；<br/>② `#L42-L45` 检视 `drink_anping_well` 改为断言风物叙事 + 收录传闻且 `hp/fp/water` 零套利变动 | 锁定 7 支纯武侠门派与【老水井】方案甲行为零回归 |
| **W1** | [packages/engine/tests/save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts) | 保持老 `SaveEnvelope v1` / `WXM1` 与 `REQUIRED_SKILL_SLOTS`（`save.ts#L201`）全绿 | 新增 `preSpar` 战中档、`SaveEnvelope.extensions` 墙钟锚点透传、`WXM1` 不携旧墙钟时间戳回归单测 |
| **W1** | [apps/cli-runner/tests/cli-golden-replay.test.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts) | 同步 Step 2 老水井文案、Step 4 肉包时机、Step 6–7 新战斗回合数与切磋后状态；`#L119` `打坐 12` 因原子破境步保持自然绿灯；同步 `cli-runner/src/session.ts#L537` 去 `'meditate_mp'` | 继续断言两次固定种子运行 `finalStateJson` / `transcriptHash` / `wxm1Code` 100% 逐字节一致 |
| **W2** | [apps/mobile-web/tests/cr-round1-regressions.test.tsx#L570-L573](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L570-L573) | 移除 `sect-gate-warn-sect_wanshou` 与 `sect-gate-warn-sect_tianshi` 断言，改为断言创角首屏 0 茅山/万兽警告、`颖悟` 预设匹配 `玄真观` 与 `逍遥散人`、且性别流派推荐（花间阁/八卦门）正常 | 校验创角页 `【自动卷宗】` vs `（定格）` 显式标签、`外攻·招架` 文案与确定性默认 `seed=20261228` |
| **W2** | [apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L64-L186,#L299-L335](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L64-L186) | ① `quick-recover-hp-btn`/`quick-heal-injury-btn` → `quick-auto-recover-btn`；② 移除旧 `quick-offline-btn` / `offline-seclusion-bar` 断言，改为校验极致 2–3 行 `[休整]` 抽屉（`<=4` 字短标题）、无粒度钮及静默说明；③ 保留 `#L299` `V11-W2-D-01` 旧 `offlineSession` 读档一次性兼容单测！ | ① `visibilitychange` 归来 `<60s` / `r=0` 仅 `70s` 均静默且保留余数，推进 `>= 120_000 ms` 自动流式结算 1 条摘要（含条件复伤尾注）；② 前台活跃操作刷新 `idleAnchorMs` 杜绝双领、`hidden/pagehide` 只 flush 不重置 `anchorMs`；③ 战斗冻结退战重锚 vs 对话延后关对话即补发；④ `startNewGame` / `slot_1` / `WXM1` 强制重锚；⑤ 多页签 `wuxia_auto_meta_v1` 防双倍结算 + `localStorage` 异常降级；⑥ 单绝招 `<=6` 字直出 + 切磋隐藏 `[服药]` 显 `[收手]` |
| **W2** | [apps/mobile-web/tests/storage-and-shell.test.tsx#L214-L255](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L214-L255) | 保留 `#L232` `skills` 页 `/身负内伤/` 强断言；`#L254` 点 `环顾 → 老水井` 改为断言舞台呈现井边叙事并收录传闻 | 校验 `skills` 页已去重 `静修与闭关`、心法仅显 `须向师长请教`、可演武单卡 4 字主钮在 `演武专练` / `潜能研习` 间自动切换、人物页恒显 `银两 0 两` |
| **W2** | [apps/mobile-web/tests/viewport-smoke.mjs#L476-L520,#L704-L760](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L476-L520) | `#L481-L482` `quick-recover-hp-btn`/`quick-heal-injury-btn` 同步改为 `quick-auto-recover-btn`；补战斗单绝招 `row1SingleLine=true` 检查 | `360×780@2x`（`17px` & `21px`）`VIEWPORT_SMOKE_OK` + 4 张真机截图目检（创角清零首屏 / 探索无食水顶栏与归来摘要 / 2–3 行极简 `[休整]` 抽屉 / 战斗单绝招与切磋 `[收手]`） |

---

## 五、两波次 `/ws` 施工排期、验收门禁与证据分层

### 5.1 串行两波次 `/ws` 施工（1 个短周期直发 `v0.1.2`）
1. **Wave 1 · 引擎与内容底座（Scope：`packages/engine/**`, `packages/content-schema/tests/**`, `content/core/{naming,balance,common-items}.yaml`, `content/packs/anping_demo/**`, `apps/cli-runner/**`）**：
   - 落地 `U1`–`U6` 全部引擎与内容变更；
   - 门禁：`pnpm content:build`、`typecheck`、`lint`、`@wuxia/engine` 覆盖率 `Lines >= 85%`、`cli-golden-replay` PASS、`check:cleanroom = 0`、`check:zero-graphics = 0`。
2. **Wave 2 · 全屏极简 UI、本地时间壳层与包体守卫（Scope：`apps/mobile-web/{src,tests,dist-pwa,dist-cap}`）**：
   - 落地 `U5` 前端系统时间生命周期（`SaveEnvelope.extensions` + `wuxia_auto_meta_v1` + 战斗冻结/对话延后 + 来源隔离）、`U6` `QoL-2` 单绝招 `nowrap`、`U7` 全屏减法 UI；保持 `U8` 检查更新零破坏；
   - 门禁：`typecheck`、`lint`、`vitest` 全绿、**`dist-pwa/assets` GNU `gzip -9 < 153,600 B`**、`dist-pwa/sw.js` `5/5` 逐字节 `sha256` SRI `0` 误差、`dist-cap` `0 sw.js`、`test:viewport` `VIEWPORT_SMOKE_OK` + 4 张 `360×780@2x` 真实截图目检，经双高阶模型独立 CR 签收封存后，随根 `package.json` 升 `0.1.2` + `CHANGELOG.md` 统一发布。

### 5.2 证据分层与跨文档对齐检查点
- **明确结论（均经一手源码与字节脚本实核）**：
  1. 现网创角页确有 2 条过时茅山/万兽硬门槛警告（`naming.yaml#L86-L110`）、续游区确缺 `slot.slotLabel`（`CharacterCreateView.tsx#L117-L137`）、`skills` 页确有 `2,222 B` 重复 `静修与闭关` 块（`PureTextOverlaySheet.tsx#L664-L709`）、`clock.ts` 旧手动闭关确占 `11,270 B` 源文；
  2. 全屏做减法 + 原地替换旧闭关累计删减 `~30.2 KB` 源文（`-2,180 ~ -2,810 B` gzip），令整合后的 `v0.1.2` 终版预测包体反而降至 **`152,074 ~ 153,054 B`（低于现网基线 `153,584 B`，稳留 `546 ~ 1,526 B` 余量）**，无需为 `v0.1.2` 强绑异步 JSON 外置；
  3. 采用 `SaveEnvelope.extensions` 存墙钟锚点 + `<96 B` `localStorage` 同步键 `wuxia_auto_meta_v1`，可在保持 `GameState` 100% 确定性（且零新增 `idlePlan` 字段）与 `SaveEnvelope v1` 零升版的同时，一次性闭环多标签页、Android `pagehide`、战斗冻结/对话延后、手动槽与 `WXM1` 隔离全部 6 大边界。
- **待验证项（待核 · Wave 2 实测）**：
  - **统一终版合并后的精确 `dist-pwa/assets` GNU `gzip -9` 字节数**：**[待核]** 最小核验条件为 Wave 2 `pnpm build:pwa` 实测总字节 `< 153,600 B`。
  - **单绝招 `<=6` 字首行与 `skills` 页智能单主钮在 `360×780@2x`（`17px/21px`）下的实际换行表现**：**[待核]** 最小核验条件为 `test:viewport` `row1SingleLine: true` 及 4 张真机截图目检通过。
- **跨文档对齐核验状态（已按 Round 1 CR 全部闭环）**：
  - 本文档与支柱一 [v012-resource-and-idle-convergence.md](file:///D:/projects/wuxia-mud/docs/plans/v012-resource-and-idle-convergence.md) 已全量同步闭环 `@cr-domain`（`CONV-D1-01..05`）与 `@cr-engineering`（`CONV-PLAN-E-01..06`）共 11 项 Round 1 发现（含 2 项 P0 阻塞项），现可进入双高阶模型 Round 2 复核。

---

## 六、CR Round 1 修订闭环追踪表

| 编号 | 审查员与级别 | 核心问题摘要 | 本文档闭环落点 |
|---|---|---|---|
| `CONV-D1-01` & `CONV-PLAN-E-02` | `cr-domain` [P1]<br/>`cr-engineering` [P0] | `pot===0` 时方案 3A 锁死打坐筑基与免费回内；`MEDITATE_FP` 缺 `mode` 参数；单步直冲击穿 `stepBatch(maxSteps:2/10/12)`；`STUDY_POT_SKILL` 漏锁 `allow_practice` | §0、§1.4–1.6、§2 `U4`、§4：安全无伤 `打坐冲关` 升格默认 `0` 潜能原子破境步（UI 走 `runInstantBatch(50000)` 一键直冲）；`MEDITATE_FP` 增 `mode:'breakthrough'\|'condense'\|'refill'`；`STUDY_POT_SKILL` 硬锁 `allow_practice && !is_basic`，心法删灰显演练钮改 `须向师长请教` |
| `CONV-D1-02` & `CONV-PLAN-E-01` | `cr-domain` [P1]<br/>`cr-engineering` [P0] | `grantSparMasteryInPlace` 6 秒无损宏刷漏洞（`600x` 挂机）；`c.round>=2` 盲区；`anping_demo` 新手 `Lv 6..25` 0 目标死区 | §2 `U3` ④、§4：`P_spar` 下调至 `0.25*potPerHour`；`state.vars['spar_cd_'+npcId]` 加 `300s` 虚拟时钟冷却；锁紧 `c.round>=3`；增师长惜败指点心得（`50%`）、`playerComposite<=6` 平滑下限与切磋内力门槛 `effLv*5` |
| `CONV-D1-03` | `cr-domain` [P1] | 按钮文案“手游公式腔”且 `360px@21px` 截断/折行 | §0、§1.4–1.6、§2 `U7`：全部高频主钮收敛为 `<=4` 字纯武侠动词（`一键调息`/`打坐冲关`/`潜能凝气`/`客栈宿歇`/`演武专练`/`潜能研习`/`无损喂招`）+ 朴素人话副标 |
| `CONV-D1-04` & `CONV-D1-05` | `cr-domain` [P1/P2] | `颖悟` 预设差 1 根骨错过玄真观；离屏复伤摘要失声；人物页 `银两 0 两` 隐藏跳行；`命数` 默认种子确认 | §1.1 `颖悟` 调 `{16,18,25,21}` + 留 `gateWarnings` 钩子 + 保持默认 `seed=20261228`；§1.3 补条件尾注 `· 气血内息已调匀`/`· 尚余内伤`；§1.5 人物页恒显 `银两 0 两` |
| `CONV-PLAN-E-03` | `cr-engineering` [P1] | 前台活跃操作未刷 `idleAnchorMs` 致双领漏洞；新档/旧档初始化竞态；`r=0` 满 1 潜需 `100s` 与“满 1 分钟”文案偏差 | §1.4、§2 `U5` ④、§3.2、§4：补齐 4 条前台防双领不变量（前检补结 + 行动刷新 `idleAnchorMs`、`hidden` 仅 flush、战斗冻结/对话延后、4 来源初始化表）；注脚改 `离屏自动历练攒潜能`，`r=0` 单测推进 `>=120_000 ms` |
| `CONV-PLAN-E-04` | `cr-engineering` [P1] | 漏列 6 处真实编译/测试断点（`anping-demo#L16`、`cli session.ts#L537`、`queries.ts#L865-1010`、`offlineSession=null`、`thirst_low`/`medMp`、`save.ts#L201`） | §1.5、§2 `U4/U5`、§3.2、§4：全部 6 处精确行号与处置契约补齐入表，明确严禁改动 `save.ts#L201` `REQUIRED_SKILL_SLOTS` |
| `CONV-PLAN-E-05` & `CONV-PLAN-E-06` | `cr-engineering` [P2] | `STUDY_POT_SKILL` 循环熔断与单条日志 + CLI 同构；WSL 实测包体验证 + Tree-shaking 导出清理 + `localStorage` 沙箱容错 | §2 `U4/U5`、§3.1–3.2：`MAX_STUDY_TICKS=20_000` + 单条 `recentLogs` + `parser.ts` 补 `调息/研习`；引 WSL `-1,570 B` 实测；补 `index.ts` 死导出清理与 `localStorage` `try/catch` 降级 |
