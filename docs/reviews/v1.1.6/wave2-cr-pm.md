# `wuxia-mud` `v1.1.6` Wave 2 独立需求对齐与文案保真 CR 报告

- **审查角色**：`req-align-auditor`（全流程独立需求对齐与 PM 把关官）
- **审查对象**：Wave 2 实施交付 + `#1233` 授权跨范围瘦身（`#1238`，分支 `feat/v1.1.6-bounty-map-guide-combat-tags`，`/ws` 任务 `20270102_v116_wave2_web_guidance_combat_tags_ui`）
- **对照基线**：冻结 Spec v1.2（[v116-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-design-spec.md)）、总控台账（[v116-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-control-ledger.md)）、全周期 120 条用户原话审计铁律（`LAW-116-01..07`）及用户两张原始手机实机截图
- **审查结论**：**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0, P2=2)`**
  - **整体定性**：Wave 2 在需求对齐度、`world_copy.x[0..137]` 138 条文案外置保真度、三主题战斗双层状态签分层效果、统一纯文字 BFS 地图指引与悬赏/护镖/当铺/剑炉实玩闭环上均 100% 对齐 Spec v1.2 与用户全部历史铁律，**`0` 项 P0、`0` 项 P1**；仅记录 **2 项非阻断 P2 观察/打磨建议**（Shot 8 剑炉 `缺银：` 与右侧按钮垂直居中微调；`wcExt` 74 处 `anping-demo` 极简兜底说明），准予从 PM 与需求对齐视角签字放行。

---

## 一、`world_copy.x[0..137]`（138 条外置长句）全量自动化机检与保真审计

通过 Python AST/正则脚本对 [content/packs/anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml)、重编产物 `packages/content-schema/dist/wuxia-world.bundle.json` 与 `packages/engine/src/*.ts` 全部 **139 处 `wcExt(...)` 调用点** 完成 100% 逐条比对：

| 核验维度 | 实测结果 | 一手证据说明 |
| :--- | :---: | :--- |
| **索引覆盖与越界检查** | **`138 / 138` 全覆盖** | 索引 `0..137` 无一闲置（`unused = []`）、无一越界（`oob = []`）；含三元索引 `prevStreak > 0 ? 11 : 10` 及跨行调用均已核实 |
| **模板插槽 `{0}..{k}` 参数个数一致性** | **`0 / 139` 误差** | 全 139 处调用传入实参数量与对应 `world_copy.x[idx]` 占位符数量 100% 精确匹配，0 漏参、0 错序、0 未展开占位符 |
| **与原引擎逐字保真度** | **`138 / 138` 逐字保真** | 逐句核对 `x[0..137]` 与 `git diff` 移除原句（含 `x[40/41/43]` 展开常量 `drugOrInn = '吃【金创药】或去客栈休息'`、`x[48..51]` 斩杀确认、`x[68..70]` 缺内指引、`x[112..120]` 配招提醒、`x[124..126]` 自动战斗暂停、`x[127..128]` 条件属性译名表、`x[135..137]` 挂机与博采众长）：0 错别字、0 词义走样、0 信息缩水 |
| **原有 `world_copy` 其余 5 段** | **`104 / 104` 不变** | `ed`(11) / `es`(4) / `fp`(50) / `ui`(13) / `m`(26) 维持原状；`ui[0..12]` 在 `apps/mobile-web` 13 处接点逐一核实，`ui[8]` 保留 `'身负内伤，请先疗伤'` 兜底 |
| **`anping-demo` / mock 兜底合理性** | **PASS（附 P2-02 说明）** | 一手全仓检索证实 `apps/mobile-web/src/**` 与 `apps/cli-runner/src/**` **均无任何 `anping-demo` 运行时引用**（仅作冻结单测夹具，`63/63` 套件 `390/390` 用例全绿）；65 处高频/断言路径均配有简洁中文兜底，另 74 处传 `'' -> '!'` 仅在无 `world_copy` 测试夹具生效、绝不触达 `wuxia-world` 真实玩家，以零玩家损耗换取约 `~500 B` 关键 `code_gzip9` 余量（稳压至 `183,123 B`） |
| **禁改红线与文件卫生** | **PASS** | `anping-demo.bundle.json` SHA-256 实测 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（0 diff）；`vite.config.ts` / `pnpm-lock.yaml` / `package.json` / `content/core/**` / `content/packs/anping_demo/**` 严格 `0` diff；全仓 64 处改动中非文档文件 0 BOM / 0 CR / 0 Emoji |

---

## 二、8 张 `360×780 @ 2x` 真实 `dist-pwa` 实拍高分目检与需求对齐核查

已使用 `read_file(MediaResolution: "high")` 逐张核验 `C:\Users\youhu\.gemini\antigravity\brain\d9387f6f-b754-4ef2-a102-bbc7d9c06970\v116-screenshots\` 全部 8 张实拍并逐行核对 `gameStore.ts` / `PureTextStatusHeader.tsx` / `ContextQuickTextRow.tsx` / `PureTextOverlaySheet.tsx` / `tokens.css` diff：

| 实拍编号 | 对应用户诉求与 Spec v1.2 验收条款 | 高分目检与代码核实结果 | 判定 |
| :--- | :--- | :--- | :---: |
| **Shot 1**<br>`v116-1-paper-combat-inhale-tags.png` | 解决 `v1.1.5` 实机战中状态单调；宣纸主题双层标签分层、吸气触发 `吐纳调息`（不与 `回稳 1合` 撞名）且不擦除敌方 `势如破竹` | 我方：`[护体 2合]`（绿实框粗）`[回稳 1合]`（青实框粗）`[吐纳调息]`（浅笺虚框 `400` 常规字重）；敌方周教头保留 `[护体 2合]` + `[势如破竹]` 虚框，零跳动、零图形、零进度条 | **PASS** |
| **Shot 2**<br>`v116-2-night-combat-extreme-4cap.png` | 墨夜 21px 特大字极限双内伤 + 宽 `定身` 3 枚上限 + 敌方 4 枚上限防折行与 `<=204px<=210px` 头高护栏 | 我方 `定身 1合 · 无法出招`（红底实心）+ `中毒 2合` + `+2` 严格 3 枚单行；敌方玄微真人双行伤势 + `寒毒 2合` `降攻 2合` `目眩 2合` `+2` 严格 4 枚单行，态势签正确退让不触 `+N`，实拍头高 `200px <= 204px <= 210px` | **PASS** |
| **Shot 3**<br>`v116-3-terminal-combat-dashed-vs-solid.png` | 古屏主题实线机械签 vs 虚线态势签清晰分层、`自滞` 与 `定身` 语义区分、毒发拍不擦除前拍态势 | 我方 `自滞 1合 · 无法出招`（琥珀实框）+ `护体 2合` + `刚遭重创`（红虚框）；敌方 `寒毒 2合` + `回稳 1合` + `势如破竹`（青虚框）；战报第 6 合末段毒发后双侧态势稳健保留，与正文虚底线零视觉打架 | **PASS** |
| **Shot 4**<br>`v116-4-bounty-gdbar-compass-5char.png` | 悬赏 `第 3/5 环` 告知 + 探索页单行 `.gd-bar`（0 新常驻行 / 0 新 Tab）+ 5 字出口 `西·安平镇东街 赏` 零裁切 | 战报明示 `第 3/5 环` 与 `飞贼惯盗·独行鼠`；`.gd-bar` 左 `赏·独行鼠(北郊林道)`、右 `往西4步`（nowrap 古金）+ `换`；罗盘 `西·安平镇东街` + 古金 `赏` 角标完整无裁切 | **PASS** |
| **Shot 5**<br>`v116-5-arrived-npc-highlight-rumor.png` | 传闻导引抵达目标房间精确提示 `已抵达·点「NPC」`（无上下方向错误）+ 同房目标 NPC 高亮 | `.gd-bar` 显 `任·寻老花镜(悦来客栈)` 与 `已抵达·点「柳三娘」`；人物行 `[柳三娘·商]` 亮起清晰古金边框，其余 NPC 保持平静 | **PASS** |
| **Shot 6**<br>`v116-6-map-landmarks-and-fly.png` | 地图抽屉 `常用地标` 上移至 `轻功速行` 之上 + 匹配锚点古金「推荐」高亮 | 顶部 6 枚紧凑地标钮（`武馆` `悬赏` `护镖当铺` `当铺` `客栈` `剑炉`）清晰居首；下方 `轻功速行` 正确为 `中原驿道` 亮起古金框与 `· 推荐` | **PASS** |
| **Shot 7**<br>`v116-7-shen-shaoyou-pawn-above-buy.png` | 沈少游兼营护镖与七折当铺，有可当物时 `典当换银（7折）` 置顶于 9 件货架之上 | 标题 `商队行商 · 沈少游` 与人设描摹贴合常理；`典当换银（7折）` 稳居货架之前，零长滚屏即可变现 | **PASS** |
| **Shot 8**<br>`v116-8-forge-gold-guide-2step.png` | 精准回应用户 `14,420两 < 20,000两` 卡炉原图，现场提供 2 步直达 `引路接悬赏` / `引路去护镖` | 缺银引导行功能完整、按钮清晰可用；**目检发现微小排版瑕疵（`PM-W2-P2-01`）**：`缺银：` 因 `.rw` 缺 `align-items: center` 相对右侧 `44px` 高按钮偏高约 `12px`，视觉微显错阶 | **PASS（附 P2-01）** |

---

## 三、全周期历史铁律终审对照（`LAW-116-01..07`）

- **`LAW-116-01`（武侠常理与切磋 0 银两）**：切磋全程 0 银两 / 0 掉落；悬赏 24 流派真决斗、护镖 4 档强制真决斗与当铺变现闭环顺畅，悬赏豁免「建议先切磋试探」红窗，0 仙侠/现代违和设定。
- **`LAW-116-02`（0~1h/天轻松爽快与不墨迹）**：`ACCEPT_BOUNTY` 清旧钉选并自动收屉亮出新悬赏指路，悬赏卡显 `第N/5环` 与弃单清零警告，空悬赏与剑炉缺银均提供 2 步直达引路；`code_gzip9 = 183,123 B` 保障秒开流畅。
- **`LAW-116-03`（第一性原理 + 奥卡姆剃刀 + 0 图形/0 Emoji/0 进度条）**：0 新增底部 Tab、0 新增常驻行、0 图形地图、0 血条/内力条、0 新增 CSS 色值变量，三主题实拍层次克制清晰；回退路径保留 `data-testid="next-step-hint"`，重伤退让严守 `kind !== 'pin' && hp * 100 < fullHp * 40`，`.gd-bar` 实现 `title === nodeName` 括号去重。
- **`LAW-116-04`（双层状态签防眼花防抖动）**：`collectCombatStatusItems` 3 参单一真源统一 `pf === null` / Beat 1-2 / `combat_help`（并补 `当前态势` 释义），`lastPt` 纯内存归并防抖、回放页禁渲 `pt`，机械签永远优先于虚线态势签。
- **`LAW-116-05..07`（包体、兼容与门禁）**：`code_gzip9 = 183,123 B <= 184,120 B < 184,320 B`（低于 Wave 1 基线 `-52 B`，余 `+1,197 B`），`world_gzip9 = 123,985 B`，`anping-demo.bundle.json` 与禁改区严格 `0` diff，`SaveEnvelope v1` / `WXM1` 100% 兼容。

---

## 四、非阻断 P2 建议清单（共 2 项）

1. **`PM-W2-P2-01`（Shot 8 剑炉缺银行垂直对齐微调）**：[ContextQuickTextRow.tsx#L683](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L683) `dvt('rw gt', 'forge-gold-guide-row', sn('ds', '缺银：'), ...fMoneyBtns)` 中 `.rw` 无 `align-items: center`，导致 `缺银：` 顶对齐而右侧两个 `44px` 按钮居中偏下约 `12px`（Shot 8 肉眼可见）。若 `v116-cr-ux` 一并要求修正或后续顺手微调，给 `.rw` 补 `align-items: center`（或用居中 flex 容器）即可 1 行抹平（约 `+6 B` gzip9）。
2. **`PM-W2-P2-02`（`wcExt` 74 处 `'' -> '!'` 兜底留档）**：当前 74 处非断言路径传 `''` 兜底仅影响不含 `world_copy` 的测试夹具 `anping-demo`（主世界 `wuxia-world` 100% 命中完整原句），在 `v1.1.6` 中属合理包体权衡；若未来 `cli-runner` 或外部内容包支持无 `world_copy` 游玩，建议将 `wcExt` 默认兜底改为统一中性中文短句（如 `'操作未能完成。'`）而非 `'!'`。
