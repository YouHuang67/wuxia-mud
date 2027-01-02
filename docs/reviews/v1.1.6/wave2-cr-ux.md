# `wuxia-mud` `v1.1.6` Wave 2 独立像素级审美、360px 窄屏与 UX 体验审阅报告（Wave 2 CR · UX）

- **审阅结论**：**`WAVE2-SIGN-OFF: FAIL (P0=0, P1=1, P2=0)`**
- **审阅角色**：`v116-cr-ux`（独立用户体验、武侠意境与 360px 窄屏审美红队审阅官；严格只读源码与实拍，零代码/YAML/测试改动）
- **审阅基线**：
  - 冻结规格：[v116-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-design-spec.md)（Spec v1.2）、[v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md)、[spec-cr-ux.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/spec-cr-ux.md)
  - 用户一手实机对照图：[media_1798864898848_6433f1bb.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798864898848_6433f1bb.jpg)（`v1.1.5` 第 11 合）、[media_1798862251692_66738208.jpg](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/.user_uploaded/media_1798862251692_66738208.jpg)（`百炼剑炉` 卡炉）
  - Wave 2 全部 8 张 `360×780 @ 2x` 真实 `dist-pwa` 高清实拍（均经 `MediaResolution: "high"` 逐张像素目检）：
    - [v116-1-paper-combat-inhale-tags.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-1-paper-combat-inhale-tags.png)
    - [v116-2-night-combat-extreme-4cap.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-2-night-combat-extreme-4cap.png)
    - [v116-3-terminal-combat-dashed-vs-solid.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-3-terminal-combat-dashed-vs-solid.png)
    - [v116-4-bounty-gdbar-compass-5char.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-4-bounty-gdbar-compass-5char.png)
    - [v116-5-arrived-npc-highlight-rumor.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-5-arrived-npc-highlight-rumor.png)
    - [v116-6-map-landmarks-and-fly.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-6-map-landmarks-and-fly.png)
    - [v116-7-shen-shaoyou-pawn-above-buy.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-7-shen-shaoyou-pawn-above-buy.png)
    - [v116-8-forge-gold-guide-2step.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-8-forge-gold-guide-2step.png)
  - 前端一手核查源码：[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css)、[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx)、[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts)

---

## 一、总体评价

Wave 2 整体完成度极高：8 张实拍中 **Shot 1~7 全部达到发布级水准**，Spec v1.2 中关于三主题双层状态签、极限头高、`360px` 五字罗盘零裁切、`.gd-bar` 步数保护、到房目标 NPC 高亮、地图 `常用地标` 置顶、沈少游人设升级与典当置顶以及 `gameStore` 全链路交互闭环（`ACCEPT_BOUNTY` 清钉选收屉、`hp < 40%` 重伤退让红线、`lastPt` 单侧保持）均精准落地且视觉观感极佳。

但经高分逐像素目检，在触发本版本的旗舰场景之一 **Shot 8（剑炉缺银两步引路）** 发现 **1 项明确可见的 P1 垂直对齐缺陷**（`缺银：` 顶对齐浮高约 `14px`，与居中排列的 `引路接悬赏 / 引路去护镖` 呈阶梯断行错位），根因为 `.rw` 缺少 `align-items: center;`。修复仅需 `tokens.css` 增 1 条属性（`~+5 B` gzip9，当前尚余 `+1,197 B` 预算）并重拍 Shot 8，修正后 R2 即可秒签 `PASS`。

---

## 二、8 张 `360×780 @ 2x` 高清实拍逐张像素目检表

| 实拍编号 | 场景与主题 | 像素级审美与 360px 窄屏核查实证 | 单图判定 |
| :---: | :--- | :--- | :---: |
| **Shot 1** | 宣纸 · 第 12 合吸气平复双层状态签 | 我方 `[护体 2合]`（实线松青 700）+ `[回稳 1合]`（实线青灰 700）+ `[吐纳调息]`（虚线青灰 400 + `--bgp` 底）；敌方周教头 `[护体 2合]` + `[势如破竹]`（虚线 400）。对比用户 `v1.1.5` 第 11 合空荡实机图，双卡活气跃然屏上且毫不杂乱；实/虚边框 + `700`/`400` 字重分层一眼可辨，`回稳 1合` 与 `吐纳调息` 零撞名。 | **PASS** |
| **Shot 2** | 墨夜 · 21px 特大字极限双卡 3/4 签封顶 | 我方 `略受微伤` + `内力 真气半耗` + `[定身 1合 · 无法出招]`（朱红实底 `.hcb`）+ `[中毒 2合]` + `[+2]`（严格 `maxCap = 3` 枚单行，右侧余白充裕）；敌方玄微真人 `身负重伤 / 内伤沉重` + `[寒毒 2合]` + `[降攻 2合]` + `[目眩 2合]` + `[+2]`（严格 `maxCap = 4` 枚单行，态势签正确退让不触发 `+N`）。即便我方同步触发内伤也复用既有 `.vs-m` 右侧槽位（`+0px` 高），故 `200px <= 204px <= 210px` 为全场景真极值。 | **PASS** |
| **Shot 3** | 古屏 · 实虚双层状态签与虚底线兼容性 | 我方 `轻伤在身` + `[自滞 1合 · 无法出招]`（实线金 700）+ `[护体 2合]`（实线绿 700）+ `[刚遭重创]`（虚线珊瑚红 400，对照中区 `透骨剧痛` 属 `relTier >= 3` 重创，无语义矛盾）；敌方 `[寒毒 2合]`（实线红 700）+ `[回稳 1合]`（实线青蓝 700）+ `[势如破竹]`（虚线青蓝 400）。中区 `「流云疾刺」` 与 `周教头余毒发作` 保留古屏 `1px dotted` 金虚底线，与顶栏 `.vs-sts` 胶囊零冲突、不糊金、对比度通透。 | **PASS** |
| **Shot 4** | 宣纸 · 县衙接悬赏（第 3/5 环）+ `.gd-bar` + 五字罗盘 | 接单后自动收起陈捕头抽屉；`.gd-bar` 呈现 `赏·独行鼠(北郊林道)` + 右侧古金 `往西4步`（`nowrap` 零截断）+ `换`（严格 `<= 2` 键）；底栏罗盘 **`西·安平镇东街 赏`** 完整展示 5 汉字地名 + 方向前缀 + 古金实心 `赏` 印章 + 古金内描边，**0 裁切、0 折行、0 溢出**。 | **PASS** |
| **Shot 5** | 宣纸 · 抵达 `悦来客栈` 目标 NPC 高亮与传闻引路 | `.gd-bar` 呈现 `任·寻老花镜(悦来客栈)` + 古金 `已抵达·点「柳三娘」`（无“上方/下方”错向文案）+ `换`；下方人物行 **`柳三娘·商`** 亮起 `.dnb.is-guide` 古金内描边，一眼锁人；罗盘恢复常规态无多余印章。 | **PASS** |
| **Shot 6** | 宣纸 · 地图页 `常用地标` 置顶与轻功「推荐」 | `常用地标`（`武馆 / 悬赏 / 护镖当铺 / 当铺 / 客栈 / 剑炉` 6 枚 44px 舒适药丸）清爽置顶于 `轻功速行` 之上，首屏一瞥直达；下方 `中原驿道 · 中原官道 · 推荐` 呈现 `.fl-row.is-guide` 古金框与 `[前往]` 按钮，零拥挤零溢出。 | **PASS** |
| **Shot 7** | 宣纸 · 中原驿道 `商队行商 · 沈少游` 典当置顶 | 称号已同步为 `商队行商 · 沈少游`，`look_desc` 自然交代「打理往来镖货，备着各路中阶兵甲亦收七折旧货赃物」；`典当换银（7折）` 稳居 9 件 `货架` 之上，首屏零滚动即可原地当赃变现。 | **PASS** |
| **Shot 8** | 宣纸 · `百炼剑炉` 缺银 2 步直达引路 | 精准复现用户卡炉场景（`1.4万两 / 2万两`），`引路接悬赏` / `引路去护镖` 两钮直出抽屉内；**但存在明确 P1 视觉对齐缺陷**：左侧 `缺银：` 顶对齐浮高在按钮文字上方约 `14px`，肉眼呈阶梯错行（详见 §三 `W2-UX-P1-01`）。 | **FAIL (P1×1)** |

---

## 三、发现缺陷清单（P0=0, P1=1, P2=0）

### `W2-UX-P1-01` [P1 · 视觉对齐缺陷] Shot 8 剑炉缺银直达行 `缺银：` 顶对齐浮高 `~14px`，与 `引路接悬赏 / 引路去护镖` 呈明显阶梯错位

- **一手证据**：
  1. **实拍目检**（[v116-8-forge-gold-guide-2step.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-8-forge-gold-guide-2step.png)）：`需银两 20000 两（现有 14420 两）` 下方，`缺银：` 紧贴顶边显示，其文字底沿甚至高于右侧蓝色按钮 `引路接悬赏`、`引路去护镖` 文字的顶沿，整体视觉割裂成「第 1 行左端孤零零的 `缺银：` + 第 2 行缩进的蓝色按钮」，且下方 `[铸造神兵（2万两）]` 按钮因额外 `gt` 顶距被抽屉底沿半裁更多。
  2. **代码根因**：
     - [ContextQuickTextRow.tsx#L683](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L683)：`dvt('rw gt', 'forge-gold-guide-row', sn('ds', '缺银：'), ...fMoneyBtns)`；
     - [tokens.css#L303-L304](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L303-L304)：`.rw` 仅设 `display: flex; flex-wrap: wrap; gap: 4px 8px;`，**未设 `align-items: center`**（默认 `stretch`）；而右侧 `ib(...)` 按钮带 `.ol-b`（[tokens.css#L108](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L108) `display: inline-flex; align-items: center; min-height: 44px`），文字垂直居中于 `44px` 中轴，与顶对齐的 `12px` `sn('ds', '缺银：')` 形成约 `14px` 垂直错位。
     - 顺查全仓全部 16 处 `.rw` 使用点，[PureTextOverlaySheet.tsx#L521](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L521) 的 `rw(snt('ds', ...), renderWeaponBtn(...))` 存在同类 `ds + ol-b` 错位，其余 14 处均为等高按钮/徽章或表单项，补齐 `align-items: center` 均安全且更工整。
- **精确最小修复方案（约 `+5 B` `code_gzip9`，零回归风险）**：
  1. [tokens.css#L304](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L304)：将 `.rw { gap: 4px 8px; }` 改为 **`.rw { align-items: center; gap: 4px 8px; }`**（一次修复 Shot 8 与武学页 `L521`）；
  2. [ContextQuickTextRow.tsx#L683](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L683)：将 `'rw gt'` 精简为 `'rw'`（因 `.ol-b` `min-height: 44px` 已自带上下呼吸留白，省去多余 `6px` 顶距并让下方 `铸造神兵（2万两）` 在 `410px` 抽屉首屏露出更饱满）；
  3. 仅重跑受影响构建/门禁并重拍 `v116-8-forge-gold-guide-2step.png`（同步更新至 coordinator 截图目录），确认 `缺银：` 与 `引路接悬赏 / 引路去护镖` 严丝合缝居中对齐在同一水平中轴线上。

---

## 四、前端交互逻辑与 Spec v1.2 对齐抽核（均 PASS）

- **单行引路条退让阈值与防重复括号**：[ContextQuickTextRow.tsx#L397](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L397) 严格实现 `guidance.active.kind === 'pin' || p.hp * 100 >= derived.fullHp * 40`，[L916](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L916) 已纳入 `title === nodeName` 括号去重，[L920-L927](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L920-L927) 严格互斥 `<= 2` 键，[L931](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L931) 回退保留 `data-testid="next-step-hint"`。
- **悬赏与钉选全生命周期**：[gameStore.ts#L1112-L1135](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1112-L1135) 完整落实 `ACCEPT_BOUNTY` 三联清（清钉选、清 `activeGuideId`、自动收屉）、`CLAIM_BOUNTY` 保抽屉连点续单、抵达目标房与目标 NPC 对话/开战或离开房间自动清过期钉选。
- **悬赏卡/传闻/地图/武学抽屉闭环**：[PureTextOverlaySheet.tsx#L731-L860](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L731-L860) 落实 `江湖总览` 优先落飞锚、隐本区 `[引路]`、不可达灰显 `暂未通路`；悬赏卡明示 `第N/5环` 与弃单重置连缉警告；空态引路与传闻 `.cl-row` 分行；武学师父一键引路。
- **战斗双层状态签与 `lastPt`**：[PureTextStatusHeader.tsx#L219-L246](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L219-L246) 与 [gameStore.ts#L207-L216,L884,L1263-L1268](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L207-L216) 完整实现三态归并、显式词项色阶、宽控 `maxCap = 3`、超限 `maxCap - 1 + "+N"` 与 `combat_help` 当前态势释义同步。

---

**最终签字**：**`WAVE2-SIGN-OFF: FAIL (P0=0, P1=1, P2=0)`**（完成 `W2-UX-P1-01` 单行 CSS 修复并重拍 Shot 8 后，R2 即可秒签 `PASS`）


---

## 五、Wave 2 R2 复审记录与最终签字

- **复审时间**：`2027-01-02`
- **复审对象**：`#1251` Wave 2 R2 修复提交与重拍终版 Shot 8（[v116-8-forge-gold-guide-2step.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-8-forge-gold-guide-2step.png)，经 `MediaResolution: "high"` 逐像素核看）
- **核查结论**：
  1. **`W2-UX-P1-01`（已 100% 闭环）**：
     - 源码实证：[tokens.css#L304](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L304) 已补齐 `.rw { align-items: center; gap: 4px 8px; }`，[ContextQuickTextRow.tsx#L683](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L683) 已精简为 `'rw'`；
     - 像素目检：重拍终版 Shot 8 中，`缺银：` 与右侧蓝色按钮 `引路接悬赏`、`引路去护镖` 严丝合缝居中对齐在同一水平中轴线上，阶梯错位彻底消失；同时省去多余 `6px` 顶距后，下方 `[铸造神兵（2万两）]` 按钮完整露出于 `410px` 抽屉首屏内、不再被底栏半裁，视觉整体更紧凑协调。
  2. **8/8 实拍终态全绿**：Shot 1~8 在宣纸/墨夜/古屏三主题与 `360×780 @ 2x` 窄屏下均达成 0 裁切、0 折行、0 错位、0 语义打架、0 图形/0 Emoji/0 进度条。

---

**R2 最终签字**：**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0)`**
