# 《武侠文字坛（wuxia-mud）》`v1.1.6` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20270102_v116_release_and_verify`（Wave 3 十进制升版 `1.1.6`、文档刷新与全量 12 项 WSL 发布门禁验真：`v116-release-mgr`）
> **工作分支**：`feat/v1.1.6-bounty-map-guide-combat-tags`（基线 `main` / `origin/main`：`c3b3a7a` / `v1.1.5`；当前为 Wave 3 双终审 CR 前发布冻结预检态，严格未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **版本口径**：严格遵循十进制逢十进位规范（`1.1.5 -> 1.1.6`，`SaveEnvelope v1` / `CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变，仅 `ActiveBountyState` 增可选 `archId?`/`streakRank?`，100% 兼容 `v0.1.2 ~ v1.1.5` 老档与 `WXM1` 存档码）
> **验收结论**：**`READY FOR WAVE 3 RELEASE CR`**（四路并行调研 + Spec v1.2 R1/R2/R3 独立工程与 UX 双审全票 PASS；Wave 1 经 R2 双路独立 CR 全票 `PASS (P0=0, P1=0)` 已 `0444` 封存至 **`78/78`**；Wave 2 经 R2 三方无条件放行 [`req-align-auditor` `#1243`、`v116-cr-ux` `#1253` 8/8 高分实拍、`v116-cr-eng` `#1254` `P0=0, P1=0, P2=0`] 已 `0444` 封存至 **`79/79`**；Wave 3 升版 `1.1.6` 后全量 12 项 WSL 发布门禁一枪全绿，代码包 **`code_gzip9 = 183,564 B <= 183,800 B <= 184,120 B < 184,320 B`**，**较 `v1.1.5`（`184,091 B`）逆势净降 `-527 B`**，距 180 KiB 硬红线余 **`+756 B`**）

---

## 一、`v1.1.6` 三波交付实装汇总

### 1.1 Wave 1：Step 0 引擎瘦身、Schema/YAML 内容与三支柱引擎核心（`20270102_v116_wave1_schema_content_engine_slimming`，已封存 `78/78`）

- **Step 0 安全瘦身与 Schema 扩展（严守 `anping-demo` 0 diff 与 `zod_leaks = 0`）**：
  - [types.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts)、[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts)、[cli.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts) 与 [registry.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/registry.ts) 新增 4 项可选外置字段（`world_copy` / `bounty_pool` / `rumor_guides` / `combat_prose.pt`），全量禁止 `.default(...)` 并经 L2a 跨引用、零空白、零数字、零 Emoji 强校验；[hash.ts](file:///D:/projects/wuxia-mud/packages/engine/src/hash.ts) 迁移至原生 `TextEncoder` / `TextDecoder('utf-8', { fatal: true, ignoreBOM: true })` 并补齐 `\uFEFF` BOM 往返断言；
  - [anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml) 承接 `world_copy` 外置长文案（Wave 1 首批 `ed/es/fp/ui/m` 104 条逐字保真，Wave 2 按 `#1233` 授权追加 `x[0..137]` 138 条长句，合计 6 段 242 条），`forge.ts` 保留单参实时校验与 `lastIdx = 49` 常量。
- **支柱一 · 24 流派动态悬赏真决斗、4 档商队护镖、沈少游兼当铺与克制盘缠**：
  - [pack3_jianghu_finale/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/patches.yaml) 固化 24 套（12 正 / 12 邪）流派悬赏池 `bounty_pool` 与 4 档兵刃，[bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts) 落地 `sp = ceil(2*eff/3)` 与 `b = (eff - sp) * 2` 精确恒等拆分（`1..382` 全区间解锁 Tier 2/3 绝招、全流派配同档 `unarmed`、`r_liuxia`/`e_liuxia` 设 `min_tier: 3`、2 档起 `master` AI）、`anping_yamen` 补飞锚、7 室外快缉池防连抽、保留 `* 18` 赏银基准、5 环连缉 `[1.0, 1.1, 1.2, 1.3, 1.5]`、正邪对称 `+15%`（`>= 160` / `<= 96`，人物页同步提示）与 `25,000` 两封顶（A1 整单结赏），严守切磋 `0` 银两 / `0` 掉落并豁免悬赏切磋试探弹窗；
  - [pack2_sects/npcs.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/npcs.yaml) 与 [pack3_jianghu_finale/{items,npcs,patches}.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/npcs.yaml) 落地沈少游更名「商队行商」+ `mode: both` 兼营七折当铺、2 件可当赃物与 4 档护镖匪首强制真决斗（三档设上限防满级刷钱、`0` 虚冷、`combat.ts` 纳入 `0.4x` 重复缩放并精确保护归墟终局双 Boss 战后叙事）；[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts) 落地克制盘缠 `36 * (1 + 0.3r + 0.015r^2)`（`r=0` 仍恒 `36`）。
- **支柱二与支柱三引擎内核 + `Gate-M5F` 平衡门禁**：
  - 全部 29 条 `rumor_guides` 统一固化于 `pack3_jianghu_finale/patches.yaml`（R2 修正 `破霜狼坞` / `破铁棘坡` 地名一致），新增纯只读 [navigation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/navigation.ts)（`planTravelRoute` / `selectMapGuidance` / `selectQuickLandmarks`）且 `selectNextStepHint` 零破坏；
  - `combat_prose` 扩至 15 键新增 12 枚全活态势签 `pt`，[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts) 落地 `CombatFrameSnapshot.pt` 三态单侧保持协议（`1..12` 覆写 / `0` 保持 / `-1` 阵亡清零）、`0` PRNG 漂移；[check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs) 追加 **`Gate-M5F` 92 场**（4 档悬赏 + 4 档护镖 + 满级 `235.8万` 实档 vs 大镖）且原 `786/0/0` 零漂移；完成 Wave 1 8 份必迁测试并新增 [v116-bounty-escort-nav-tags.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v116-bounty-escort-nav-tags.test.ts)。

### 1.2 Wave 2：前端瘦身、纯文字地图指引、双层动态状态签与 8 张实拍（`20270102_v116_wave2_web_guidance_combat_tags_ui`，已封存 `79/79`）

- **支柱一前端闭环与 `#1233` 授权安全瘦身**：
  - [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx) 落地沈少游有可当物时 `典当换银（7折）` 置顶于货架之上、百炼剑炉缺银 `forge-gold-guide-row` 两步直达引路（`引路接悬赏` / `引路去护镖`，R2 经 `.rw { align-items: center; gap: 4px 8px; }` 闭环 `W2-UX-P1-01` 垂直对齐）；
  - 按 `#1233` 授权新增可选 `world_copy.x[0..137]`（138 条长句 100% 逐字保真、`0` 未用/`0` 越界），R2 彻底闭环 `W2-ENG-P1-01`：去除 `wcExt` 的 `'!'` 退化、为 `unpackMap` / `conditions.ts` 补空串早返、补齐全仓 137 处用户可见完整可读中文兜底（实跑 `cli-runner --bundle demo` 零裸 `!`）并在 [anping-demo-integration.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/anping-demo-integration.test.ts) 新增回归用例。
- **支柱二统一纯文字 BFS 地图指引 UI**：
  - 探索单行 `.gd-bar`（0 新常驻行 / 0 新 Tab，同节点名省略重复括号、步数 `nowrap`、到房显 `已抵达·点「NPC」`、严格 `<= 2` 键互斥、仅非钉选且 `hp < 40%` 退让并保留 `data-testid="next-step-hint"`）；[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts) 落地 `ACCEPT_BOUNTY` 清旧钉选并自动收屉及抵达/离开自动清钉；罗盘以 `.cp-n` 弹性截断保 `.cp-d`/`.cp-g` 角标 `360px` 零裁切；同房目标 NPC 亮 `.dnb.is-guide`；[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx) 将 `常用地标` 上移至 `轻功速行` 之上并高亮推荐锚点、不可达灰显 `暂未通路`、卷宗悬赏卡显 `第 N/5 环` 与弃单重置连缉警告、传闻与武学页全面接入 `[引路]`。
- **支柱三双层克制战斗状态签与三主题零新增色值**：
  - [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx) 建立三路单一真源 `collectCombatStatusItems(ac, enemyName, labels?)` 同步驱动顶栏、`pFrame` 与 `combat_help` 抽屉，解封 `[回稳 1合]` / `[寒毒 N合]` 并区分 `[自滞]` / `[定身]`；[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts) 落地纯内存 `lastPt` 逐帧三态归并；[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css) 零新增色值变量落地 `.vs-sts > .vs-pt` 虚线常规字重分层与 `<= 4` / 宽签 `<= 3` 超限 `+N` 折叠（`360px` 21px 极限头高 `200px <= 204px <= 210px`）；完成 Wave 2 6 份必迁测试并新增 [v116-guidance-and-combat-tags-ui.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v116-guidance-and-combat-tags-ui.test.tsx)。

### 1.3 Wave 3：十进制升版 `1.1.6`、文档刷新与全量 12 项门禁验真（`20270102_v116_release_and_verify`）

- 5 份 `package.json`（根、`@wuxia/content-schema`、`@wuxia/engine`、`@wuxia/cli-runner`、`@wuxia/mobile-web`）、[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L16-L17)（`ENGINE_VERSION = '1.1.6'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 严格不变）及 3 份引擎版本单测断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts#L131)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts#L97)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L878)）同步升至 `1.1.6`，现役源码/配置/版本断言零残留 `'1.1.5'`；
- 同步更新 [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)（仅顶部新增 `1.1.6` 节，历史版本零改动）、[README.md](file:///D:/projects/wuxia-mud/README.md)、[docs/DEVELOPMENT.md](file:///D:/projects/wuxia-mud/docs/DEVELOPMENT.md)、[v116-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-control-ledger.md) 与本验收报告（严守 `pnpm-lock.yaml`、`vite.config.ts`、`content/core/**`、`content/packs/anping_demo/**` 与 `anping-demo.bundle.json` 严格 `0` diff）。

---

## 二、全流程调研、Spec R1/R2/R3 审查与 Wave 1/2 交叉 CR 索引

| 阶段 / 轮次 | 负责 / 审查维度 | 归档文档与终签锚点 | 终审裁决 |
| :--- | :--- | :--- | :---: |
| Phase 0 需求审计与四路调研 | 需求审计 / 悬赏护镖 / 地图指引 / 战斗标签 / 包体预算 | [v116-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-control-ledger.md)（`#1173/#1179` + `#1196~#1199`） | 四路齐报收敛 |
| Spec v1.0 -> v1.2 与双路 CR | UX 审美 / 工程架构与附表 A~E | [v116-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-design-spec.md)、[v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md)、[spec-cr-ux.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/spec-cr-ux.md#L251)（R2 `#1210` PASS）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/spec-cr-eng.md#L371-L381)（R1+R2 全清 -> R3 PASS） | **`2/2 SPEC-SIGN-OFF: PASS (P0=0, P1=0)`** |
| Wave 1 R1/R2 双路独立 CR | PM 需求文案 / 工程 Schema 引擎平衡 | [wave1-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave1-cr-pm.md#L40-L50)（R2 PASS）、[wave1-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave1-cr-eng.md#L101-L113)（R2 PASS） | **`2/2 WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**（已封存 `78/78`） |
| Wave 2 R1/R2 三方一致放行 + 8 图实拍 | 需求对齐文案保真 / 像素审美 UX / 前端工程架构 | [wave2-cr-pm.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave2-cr-pm.md#L7-L9)（`#1243` PASS）、[wave2-cr-ux.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave2-cr-ux.md#L75-L87)（`#1253` R2 8/8 PASS）、[wave2-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/wave2-cr-eng.md#L156-L158)（`#1254` R2 `P0=0, P1=0, P2=0` PASS） | **`3/3 WAVE2-SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**（已封存 `79/79`） |

---

## 三、8 张三主题 `360×780 @ 2x` 真实 `dist-pwa` 高清实拍图验收证据

全部 8 张实拍图均在真实 `dist-pwa` 产物上以 `360×780 @ 2x` 无头 Chromium 渲染落盘，并经 `req-align-auditor` 与 `v116-cr-ux` 以 `MediaResolution: "high"` 逐帧像素复核全票通过（含 R2 重拍终版 Shot 8 闭环 `W2-UX-P1-01`）：

| 序号 | 高清实拍截图凭证（Coordinator 归档目录） | 文件大小 | 主题与实拍场景 | 逐帧像素复核要点 | 裁决 |
| :-: | :--- | ---: | :--- | :--- | :-: |
| 1 | [v116-1-paper-combat-inhale-tags.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-1-paper-combat-inhale-tags.png) | `106,478 B` | 宣纸 · 第 12 合吸气平复双层状态签 | 我方 `[护体 2合]` + `[回稳 1合]`（实线粗）+ `[吐纳调息]`（虚线常规 400 + `--bgp`），敌方周教头稳保留 `[护体 2合]` + `[势如破竹]`；双层视觉一眼可辨、零跳动零撞名 | PASS |
| 2 | [v116-2-night-combat-extreme-4cap.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-2-night-combat-extreme-4cap.png) | `98,815 B` | 墨夜 · 21px 特大字极限双卡 3/4 签封顶 | 我方含宽 `[定身 1合 · 无法出招]` + `[中毒 2合]` + `[+2]` 严守 3 枚单行；敌方玄微真人双行伤势 + `[寒毒 2合]` `[降攻 2合]` `[目眩 2合]` `[+2]` 严守 4 枚单行且态势签退让，实拍头高 `200px <= 204px <= 210px` | PASS |
| 3 | [v116-3-terminal-combat-dashed-vs-solid.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-3-terminal-combat-dashed-vs-solid.png) | `201,821 B` | 古屏 · 实虚双层状态签与 `自滞`/`定身` 区分 | 我方 `[自滞 1合 · 无法出招]`（琥珀实框）+ `[护体 2合]` + `[刚遭重创]`（红虚框）；敌方 `[寒毒 2合]` + `[回稳 1合]` + `[势如破竹]`；毒发后双侧态势保留且与古屏正文细虚底线零冲突 | PASS |
| 4 | [v116-4-bounty-gdbar-compass-5char.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-4-bounty-gdbar-compass-5char.png) | `165,252 B` | 宣纸 · 县衙接悬赏（第 3/5 环）+ `.gd-bar` + 五字罗盘 | 接单后自动收屉；`.gd-bar` 显 `赏·独行鼠(北郊林道)` + 右侧 `往西4步`（nowrap）+ `换`；底栏罗盘 `西·安平镇东街 赏` 五字地名与古金印章 0 裁切、0 折行、0 溢出 | PASS |
| 5 | [v116-5-arrived-npc-highlight-rumor.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-5-arrived-npc-highlight-rumor.png) | `132,423 B` | 宣纸 · 抵达 `悦来客栈` 目标 NPC 高亮与传闻引路 | `.gd-bar` 精准显示 `任·寻老花镜(悦来客栈)` + `已抵达·点「柳三娘」`；下方人物行 `柳三娘·商` 亮起 `.dnb.is-guide` 古金内描边一眼锁人 | PASS |
| 6 | [v116-6-map-landmarks-and-fly.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-6-map-landmarks-and-fly.png) | `175,088 B` | 宣纸 · 地图页 `常用地标` 置顶与轻功「推荐」 | 6 枚 44px `常用地标`（`武馆 / 悬赏 / 护镖当铺 / 当铺 / 客栈 / 剑炉`）稳居 `轻功速行` 之上；`中原驿道 · 中原官道 · 推荐` 呈现古金框与 `[前往]` 按钮 | PASS |
| 7 | [v116-7-shen-shaoyou-pawn-above-buy.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-7-shen-shaoyou-pawn-above-buy.png) | `204,629 B` | 宣纸 · 中原驿道 `商队行商 · 沈少游` 典当置顶 | 称号与 `look_desc` 自然交代押镖兼营七折收当；`典当换银（7折）` 稳居 9 件 `货架` 之上，首屏零滚动即可原地当赃变现 | PASS |
| 8 | [v116-8-forge-gold-guide-2step.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v116-screenshots/v116-8-forge-gold-guide-2step.png) | `206,445 B` | 宣纸 · `百炼剑炉` 缺银 2 步直达引路（R2 重拍终版） | 精准复现 `14,420两 < 20,000两` 卡炉场景；R2 修复后 `缺银：` 与右侧 `引路接悬赏 / 引路去护镖` 严丝合缝居中对齐在同一水平中轴，下方 `[铸造神兵（2万两）]` 完整露出无半裁 | PASS |

---

## 四、`v1.1.6` 升版后全量 12 项 WSL 发布门禁一手实测记录

全部 12 项发布门禁均在升版 `1.1.6` 后的工作树上于 WSL `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`，`set -euo pipefail` 零 `tee` 掩码）及 Windows PowerShell `/ws` 侧逐项实跑一枪全绿（总退出码 `0`）：

| # | 门禁命令 / 核验项 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh content:lint` | **`[CONTENT-LINT-OK]`**：`anping-demo`（`nodes=3, npcs=2, skills=8, items=6, dialogues=2, hash=9a356704a90a…`）；`wuxia-world`（`nodes=44, npcs=63, skills=49, items=84, dialogues=59, hash=65b4674568e9…`） | PASS |
| 2 | `wsl-pnpm.sh -r typecheck` | **`4/4`** 工作区包（`content-schema` / `engine` / `cli-runner` / `mobile-web`）`tsc --noEmit` 全部 Done，0 报错 | PASS |
| 3 | `wsl-pnpm.sh lint` & `-r --if-present lint` | 根 `eslint .` 与 `4/4` 工作区包均 **`0` errors、`0` warnings** | PASS |
| 4 | `wsl-pnpm.sh -r test` | 全仓 **`63/63` 测试文件、`391/391` 用例 100% PASS**：`content-schema` `6/33`、`engine` `29/222`（含 `v116-bounty-escort-nav-tags`、`anping-demo-integration` `W2-ENG-P1-01` 回归与 3 处 `ENGINE_VERSION === '1.1.6'` 断言）、`cli-runner` `4/9`、`mobile-web` `24/127`（含 `v116-guidance-and-combat-tags-ui` 与 6 份迁移单测） | PASS |
| 5 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：原 `Gate-M6 Aggregate` **`786` 场、`draws=0 (0.00%)`、`anomalies=0`**（`heavyPdef=152 <= 165`、`medianDPS=375.8`、`Gate-M6A` `80` 场胜率 **`96.3%`**、`sparInhales=17`、`avgArmedSparMinFp=86.0%`、`duelSoftPauses=0`、识字 `0->180` 总学费 `180,700` 两）+ 新增 **`Gate-M5F` `92` 场、`draws=0`、`anomalies=0`**（悬赏 T1~T4 胜率 `75%/100%/100%/100%` `13.1/8.0/7.5/6.1合`；护镖 1~4 档 `100%/100%/75%/83%` `6.0/8.8/9.3/7.8合`；满级 `235.8万` vs 大镖 **`100% / 7.6合`**；合计 **`878` 场全绿**） | PASS |
| 6 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `174` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `97` 份源码/内容文件，**`0` violations** | PASS |
| 8 | `wsl-pnpm.sh build:pwa` + `build:cap` | Vite `6.4.6` 双目标生产构建完成（各 `55` modules）：`dist-pwa` 产出 `index-DzUCDiSq.js`（raw `481,618 B`）、`index-DZDU6p6n.css`（raw `18,330 B`）、`wuxia-world.ea7bf1057aa3.json`（raw `542,532 B`）及 Workbox `sw.js`（`6` 条预缓存，`1,019.25 KiB`）；`dist-cap` 产出 `5` 文件 `0` SW | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 183,564 B <= 183,800 B <= 184,120 B < 184,320 B`**（`index-DzUCDiSq.js = 179,066 B` + `index-DZDU6p6n.css = 4,498 B`，**较 `v1.1.5` 净降 `-527 B`**，距 180 KiB 硬上限余 **`+756 B`**，距 `184,120 B` 软门禁余 **`+556 B`**）、**`world_gzip9 = 123,985 B <= 262,144 B`**（余 **`+138,159 B`** / `134.92 KiB`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 183,010 B`（JS `178,510 B` + CSS `4,500 B`，余 **`+1,310 B`**）、`world = 122,742 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5`、`world_gzip9 = 123,985 B` | PASS |
| 10 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`worldBundleRequests=1`、全屏 `scrollWidth=360`、`moreTop17.zeroVerticalScroll=true`、`combatDeck21`（**`barCount=0`**、**`headerHeight=116 <= 210`**、`selfWidth=340`、`enemyWidth=340`、`stageIsCombat=true`、`stageFontPx="21px"`、`minHeight=44`、`row1SingleLine=true`、`row2SingleLine=true`、`hasAutoBtn=true`）、`journalV100`（`hasBounty=true`、**`hasRingText=true`**）、`flyMetrics`（**`anchorCount=10`**、**`landmarksAboveFly=true`**）、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |
| 11 | 双构建产物版本字符串与 SHA-256 一致核验 | `dist-pwa/assets/index-DzUCDiSq.js` 与 `dist-cap/assets/index-DzUCDiSq.js` 字节及 SHA-256 严格一致（`DFA0285ACD8F849DED3056E4C64E6A85B7553B1343DE1F753661B3BF26D6CB61`，raw `481,618 B`）；双端 CSS 字节一致（`7CBA4BBA8F90CD3468C70BC84E7E025D61CDF541B03C7FD793292374A5EFE515`，raw `18,330 B`）；双端世界包字节一致（`EA7BF1057AA36EC1A59FF10B6689001BCD8AEBC71F7A6568E7C227D1269E2018`，raw `542,532 B`）；双端主 JS 均精确命中 **`"1.1.6"` × 2 / `"1.1.5"` × 0** | PASS |
| 12 | 冻结文件、字节卫生与 `/ws` 核验 | `anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`pnpm-lock.yaml` / `apps/mobile-web/vite.config.ts` / `content/core/**` / `content/packs/anping_demo/**` 均 **`0` diff**；全部变动与新增文件机检 **UTF-8 无 BOM / LF（0 CRLF）/ 0 Emoji**；`/ws` 状态 `79` Sealed + `1` Active（`20270102_v116_release_and_verify` `pending_review`），`ws.py doctor` 输出 **`Doctor OK: 0 errors, 0 warnings.`**、`ws.py board --check` 输出 **`BOARD.md is in sync.`** | PASS |

### 4.1 生产包体逐文件明细（`dist-pwa` vs `dist-cap`）

| 产物文件 | Raw (B) | Node `zlib(9)` (B) | GNU `gzip -9` (B) | SHA-256（双端 100% 一致） |
| :--- | ---: | ---: | ---: | :--- |
| `assets/index-DzUCDiSq.js` | `481,618` | `179,066` | `178,510` | `DFA0285ACD8F849DED3056E4C64E6A85B7553B1343DE1F753661B3BF26D6CB61` |
| `assets/index-DZDU6p6n.css` | `18,330` | `4,498` | `4,500` | `7CBA4BBA8F90CD3468C70BC84E7E025D61CDF541B03C7FD793292374A5EFE515` |
| **代码包合计（`code_gzip9`）** | **`499,948`** | **`183,564`**（`< 184,320` 余 `+756`） | **`183,010`**（余 `+1,310`） | `sw_sri = 6/6`, `zod_leaks = 0` |
| `content/wuxia-world.ea7bf1057aa3.json` | `542,532` | `123,985`（`<= 262,144` 余 `+138,159`） | `122,742` | `EA7BF1057AA36EC1A59FF10B6689001BCD8AEBC71F7A6568E7C227D1269E2018` |

---

## 五、`/ws` 任务板状态、发布就绪清单与回滚方案

### 5.1 `/ws` 任务板状态与待签收动作

- [x] Phase 0 需求审计、四路调研与 Spec v1.2 R1/R2/R3 独立工程/UX 双审全票 PASS
- [x] Wave 1（`20270102_v116_wave1_schema_content_engine_slimming`）经 R2 双路独立 CR 全票 PASS，已 `0444` 封存（`78/78`）
- [x] Wave 2（`20270102_v116_wave2_web_guidance_combat_tags_ui`）经 R2 三方无条件放行（`#1243` / `#1253` / `#1254`）+ 8 张 `360×780 @ 2x` 高清实拍验真，已 `0444` 封存（`79/79`）
- [x] 全仓十进制升版 `1.1.6`（5× `package.json` + `save.ts` + 3× 版本断言），`SaveEnvelope v1` / `WXM1` 100% 兼容，冻结资产 `0` diff
- [x] `CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`、`v116-control-ledger.md` 及本验收报告全量刷新，机检 UTF-8 无 BOM + LF + 0 Emoji
- [x] WSL 全部 12 项门禁一枪全绿，`/ws` 任务 `20270102_v116_release_and_verify` 交接为 `pending_review`（`79` Sealed + `1` Active `pending_review`，`doctor` `0/0`）
- [ ] **待签收（下一步）**：严守本阶段零 `git commit / merge / tag / push`；待 Wave 3 双终审 CR 全票 PASS 且获 `@coordinator` 最终放行指令后，再封存 Wave 3（达成 `80/80` Sealed `0444`、`Active = 0`）、执行洁净提交、快进合入 `main`、打标 `v1.1.6`、经本地代理推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages `6/6` SRI。

### 5.2 回滚方案（零存档损毁保障）

因 `v1.1.6` 严守 `CURRENT_SAVE_SCHEMA_VERSION = 1` 不变、仅在 `ActiveBountyState` 新增向后兼容可选字段 `archId?`/`streakRank?`（前端 `lastPt` / `pinnedGuide` / `activeGuideId` 全为纯内存态）且零改动 `anping-demo` 基线，玩家浏览器 IndexedDB 四槽存档与 `WXM1` 存档码在 `v1.1.5 <-> v1.1.6` 间 **100% 双向免清档兼容**：

1. **推送前（本地分支冻结期）**：当前所有改动均在未提交工作区且未触碰 `main`（`c3b3a7a`），若 Wave 3 双终审 CR 检出阻断项，可直接在 `feat/v1.1.6-bounty-map-guide-combat-tags` 就地定点修补并重跑 12 项门禁，无需任何历史重写；
2. **推送上线后（紧急回滚预案）**：若线上部署后发现不可接受回归，在 `main` 上执行非破坏性 `git revert <v1.1.6-commit>` 并按十进制递增发修补版（或临时将 GitHub Pages 工作流重跑 `v1.1.5` 锚点 `c3b3a7a`），Workbox `sw.js` 下次检新即自动切回旧版资源且 100% 保留玩家全部四槽存档进度。
