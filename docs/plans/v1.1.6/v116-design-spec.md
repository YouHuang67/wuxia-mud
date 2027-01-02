# `wuxia-mud` `v1.1.6`「悬赏多样真决斗 × 驿道护镖当铺 × 统一纯文字 BFS 地图指引 × 克制动态战斗状态标签」冻结设计规格书（Spec v1.2）

- **规格书状态**：**`SPEC v1.2 — v116-cr-ux PASS (R2 #1210) & CLOSED ALL R1+R2 ENG-CR FINDINGS`**——由全流程独立需求对齐与 PM 总控 `req-align-auditor` 全量吸收双路独立 Spec CR（[spec-cr-ux.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/spec-cr-ux.md) `#1204/#1210` 已签 `SPEC-SIGN-OFF: PASS (P0=0, P1=0)`；[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/spec-cr-eng.md) `#1205/#1211` R1 全部 `5×P0 + 6×P1 + 4×P2` 与 R2 新增 `R2-P0-01` / `R2-P1-01` / `R2-P2-01` 已 100% 闭环）修订定稿，交由 `@v116-cr-eng` 完成 R3 秒签后即刻启动 Wave 1 / Wave 2 / Wave 3 实施。
- **版本与基线锚点**：
  - 承接线上基线：`v1.1.5`（`main @ c3b3a7a`；`code_gzip9 = 184,091 B` [JS `179,729 B` + CSS `4,362 B`，距 `184,320 B` 红线余 `+229 B`]；`world_gzip9 = 112,220 B / 262,144 B` [余 `+149,924 B`]；`anping-demo.bundle.json` SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`；`/ws` `77/77` Sealed；`61/61` Vitest + `viewport-smoke.mjs`；`786/0/0` 平衡）。
  - 开发分支：`feat/v1.1.6-bounty-map-guide-combat-tags`（切自 `main @ c3b3a7a`）。
  - **仓内单一真源关联文档**（Wave 1/2 施工零依赖临时 scratch 目录）：[v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md)（全 5 张实施详表）、[v116-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-control-ledger.md)、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/spec-cr-eng.md)、[spec-cr-ux.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.6/spec-cr-ux.md)。

---

## 零、Spec v1.2 修订响应总表（100% 闭环 R1 全部 9×P0 + 12×P1 + 7×P2 与 R2 新增 1×P0 + 1×P1 + 2 微项）

| 审查编号 | 原缺陷摘要 | Spec v1.2 精确闭环条款与锚点 |
| :--- | :--- | :--- |
| **`ENG-P0-01` + `R2-P0-01`** | R1 漏列 6 份必挂测试 + R2 移除 `collectCombatStatusItems` 第 3 参引发 `v111:L796` 编译错及 `v108`/`v105` 未设 `*StunFromTarget` 必挂 | 补齐全仓全部 **14 份必迁测试**（Wave 1 `8` 份 + Wave 2 `6` 份，含 `v111:L796-L881` 3 参迁移、`v108:L279-280` 双侧 `*StunFromTarget=true`、`v105:L208` `enemyStunFromTarget=true`），禁改 `queries.ts` `'定身中'`（§3.5, §4.4） |
| **`ENG-P0-02`** | `L-A4/L-A5` 撞碎 4 处 `demo/mock` 断言 + 毁坏铸兵实时校验 | 从 `L-A5` 移出 `forge.ts:L71,L79`（缩为 26 条）；6 处 `demo/mock` 命中断言锁定含关键字短兜底；`world_copy.ui[0..12]` 严禁改词（§3.1 B, §4.1, 附表 E） |
| **`ENG-P0-03`** | `bounty.ts:L63-64` 锁死 Tier 2 14/20 流派绝招、`流霞长鞭` 连锁两档 | 改为精确恒等拆分 `sp = ceil(2*eff/3)`、`b = (eff-sp)*2`（全区间 `floor(b/2)+sp === eff` 过 `v112:L609`）；全流派写入同档 `unarmed`；`R8/E6` 升 `min_tier: 3`；固化 24 套单字段 ID（§3.2, 附表 A） |
| **`ENG-P0-04`** | 双层状态签三路真源脱节 + `combat_help` 空白 + 下标错位 | 冻结单一真源 `collectCombatStatusItems`（直读 `StunFromTarget`/`StunImmunity`/`sourceName==='寒毒'`，补 `'自滞'`/`'寒毒'` 释义），三路统一复用并改显式词项样式映射（§4.3） |
| **`ENG-P0-05` + `UX-P0-01`** | `pt` 慢速顶栏 `±23px` 跳动、第 11 合擦敌态、死分支 `13/14`、毒发/定身清屏、`maxFpPlus=0` 假阳性 | 确立三态单侧保持协议（`0`=沿用上拍、`-1`=清零、`1..12`=更新）+ `gameStore` 纯内存 `lastPt` 逐帧归并；砍除死分支 `13/14` 与单招 `1`，收敛为 **12 枚全活高频签**；`运劲蓄势` 加 `fpSpent > 0 && maxFpPlus > 0` 守卫；锁定回放页不渲 `pt`（§3.4, §4.3, 附表 D） |
| **`UX-P0-02`** | `略受微伤`+`刚遭重创` 语义打架、`背水反扑` 双红打架、`回稳`/`调息回稳` 撞名 | `刚遭重创` 收紧至 `relTier >= 3` 或跨入 `<40%` 重伤档；补中档 `受创吃痛`（`'a'`）；`势如破竹` 收紧至 `relTier >= 3` 或 `pv[0]`；`背水反扑` 改古金 `'a'`；`调息回稳` 更名 **`吐纳调息`**（§3.4, 附表 D） |
| **`UX-P0-03` + `ENG-P2-02`** | `360px` 罗盘硬裁 `cp-g` 印章、`.gd-bar` 截步数、3 钮冲突、到房写反方向、同名括号重复 | 罗盘 `ex.label` 包 `<span className="cp-n">`（`min-width:0;ellipsis`），`.cp-d,.cp-g` `flex:0 0 auto`；`.gd-bar` 拆两段保步数 `nowrap`、当 `title === nodeName` 时省去括号重复（#1210）、直达写 `速行即达`、到房写 `已抵达·点「NPC」`、锁死 `<=2` 键互斥（§4.2） |
| **`UX-P0-04`** | 旧 `pinnedGuide` 劫持新悬赏、微伤吞回衙 `[速行]`、235.8 万档悬赏弹「建议先切磋试探」红窗 | `ACCEPT_BOUNTY` 清 `pinnedGuide`/`activeGuideId` 并自动收屉；`.gd-bar` 仅 `kind!=='pin' && hp*100 < fullHp*40` 才退让；动态悬赏豁免 `duelConfirmSpec` 且 `can_spar===false` 禁提切磋试探（§3.2, §4.2） |
| **`ENG-P1-01`** | Spec 误写 `* 14` 倒砍中前期悬赏赏银 `-22%` | 恢复保留现行系数 **`* 18`**，叠加 5 环、正邪对称 `+15%` 与 `25,000` 封顶（§3.2） |
| **`ENG-P1-02` + `UX-P1-03` + `R2-P1-01`** | 护镖 3 档无上限可刷钱、缺 `0.4x` 成长缩放、缺全字段数值、匪首「抱拳退走」、`role_tag==='hostile'` 误伤归墟双 Boss、沈少游典当埋货架底 | 三档加上限 `exp < 1,200,000`；`combat.ts:L207` 纳入 `0.4x` 缩放；附表 B 冻结 4 匪首完整 YAML 字段；选项标推荐经验/决斗/镖银；`combat.ts:L2152` 精确收窄为 `bounty_target_ || (role_tag === 'hostile' && !npc.is_boss)` 保护归墟终局双 Boss；沈少游有可当物时典当置顶于货架之上并更新人设对白（§3.2, §4.2, 附表 B） |
| **`ENG-P1-03`** | `rumor_guides` 分包放 `anping_town` 会崩 L2a、`.default()` 破 `anping-demo` | 强制全部 29 条 `rumor_guides` 与 `bounty_pool` 统一放 `pack3_jianghu_finale/patches.yaml`；`schemas.ts` 禁 `.default(...)`；`cli.ts` 补 3 键探测与条件展开（§3.1 A, 附表 C） |
| **`ENG-P1-04`** | `.nsh -> .gd-bar` 遗漏 `data-testid="next-step-hint"` 契约 | 锁死回退路径保留 `data-testid="next-step-hint"`；引路条用 `data-testid="map-guide-bar"`（§4.2） |
| **`ENG-P1-05`** | `hash.ts` `TextDecoder` 缺 `ignoreBOM: true` 吞 `\uFEFF` | 锁死 `new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })` 并补 BOM 往返单测（§3.1 B） |
| **`ENG-P1-06`** | `code_gzip9` 预算偏乐观 + 详表耦合临时 scratch | 按保守口径重算终值 **`183,100 ~ 183,750 B <= 184,120 B`**（保留 `L-A6/L-A7` `-632 B` 缓冲）；全 5 张详表固化进仓内 [v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md)（§2） |
| **`UX-P1-01`** | CJK `600` 字重塌陷糊层 + 机械签超限出 5 枚折行破 `210px` | `.vs-pt` 改 `font-weight: 400`；超限仅渲 `maxCap - 1` 枚 + `+N`；`.vs-sts > span` 收至 `padding: 1px 6px`（§4.3） |
| **`UX-P1-02`** | `collectCombatStatusItems` 缺 `自滞` 释义 | 同 `ENG-P0-04` 补全 `自滞` 与 `寒毒` 释义（§4.3） |
| **`UX-P1-04`** | 地图 `常用地标` 埋 `850px` 屏底 + 不可达区域缺提示 + 传闻无分隔 | `常用地标` 上移至 `轻功速行` 之上；本区隐 `[引路]`、不可达灰显 `暂未通路`；`world-region` 补 `sh-inf`；传闻用 `.cl-row` 隔行（§4.2） |
| **`UX-P1-05` + `ENG-P2-03` + `R2-P2-01`** | 悬赏卡/放弃弹窗未明示连缉与清零风险；人物页缺邪道 `+15%` 悬赏对称提示 | 悬赏卡显 `第 N/5 环`，放弃弹窗在 `streak > 0` 时明示重置连缉；`queries.ts:L926-928` 补邪道 `<=96` `'魔道恶名，暗榜悬赏赏银 +15%'` 与正道严格对称（§3.2, §4.2） |
| **`UX-P1-06` + `UX-P2-03`** | 剑炉缺银仍需 5 步找钱；Wave 1 白名单写了不存在的 `pack3/dialogues.yaml` | 剑炉缺银抽屉现场补 `[引路接悬赏]`/`[引路去护镖]` 2 步直达；白名单勘误为经 `pack3_jianghu_finale/patches.yaml` `dialogue_patches` 挂载（§3, §4.2） |
| **`ENG-P2-01/04` + `UX-P2-01/02`** | 3 条传闻精准阶段、态势越界兜底、江湖总览落锚点、缺内提示 | 全量吸收：`rumor_p3_jianlu_valley` 改 `npc_defeated`、`rumor_anping_six_steles` 终步分道德、`rumor_p2_q4_chenbo` 拆两步；`pt` 渲染强判越界；江湖总览优先取 `fly_anchor` 节点；`ui_guide` 补战后缺内一键回气提示 |

---

## 一、全周期历史铁律与 `v1.1.6` 不可逾越红线（`LAW-116-01..07`）

| 铁律 ID | 硬性约束 | 反模式（触犯即 P0 阻断） |
| :--- | :--- | :--- |
| **`LAW-116-01`** | **武侠常理与切磋纯净性**：切磋严格保持 `0 银两 / 0 掉落`；银两与高频真决斗走正统武侠行当（官府悬赏/邪道暗榜、商队护镖、六岭剿匪、当铺变现），零仙侠/现代网游违和设定 | 禁止切磋掉钱/掉装；禁止给护镖挂长虚冷造成离线/休息穿冷；禁止对悬赏通缉犯弹「建议先切磋试探」 |
| **`LAW-116-02`** | **轻松休闲 `0~1h/天` × 挂机慢/手动快 × 绝不墨迹**：单次主动悬赏/护镖收益维持挂机 `13~25x`，15 万经验约 `3~4` 分钟立铸 `2万` 神兵，`235.8万` 现档 1 单立解卡炉；单场真决斗控在 `6~14` 合（`25~50` 秒） | 禁止削弱中前期赏银系数（必须保留 `* 18`）；禁止保留 3~7 步无飞锚深洞刷点；禁止三档护镖无上限被满级号原地刷钱 |
| **`LAW-116-03`** | **第一性原理 + 奥卡姆剃刀 + 零图形/零 Emoji/零进度条**：`0` 新增底部 Tab、`0` 新增常驻探索行、`0` 图形小地图、`0` 血条/内力条/伪条、`0` 新增 CSS 颜色变量、宣纸/夜墨/古屏三主题 WCAG AA 全 `>= 5.48:1` | 禁止罗盘 `cp-g` 被 Flex 裁切；禁止 `.gd-bar` 裁掉步数；禁止破坏 `v1.1.5` 7+1 气血主档盲排与 `.vs-m` 结构 |
| **`LAW-116-04`** | **防眼花且防抖动双层状态签护栏**：机械签（实线/实底+`700`+`N合`）永远优先于实时态势签（虚线+`--bgp`+`400`+无 `N合`、每卡 `<= 1` 枚）；单卡总胶囊（含 `+N`）硬上限 `<= 4` 枚（含宽 `定身/自滞` 自动缩至 `<= 3` 枚），态势签绝不触发 `+N`；单侧保持协议杜绝 `±23px` 顶栏跳动；`360px` 极限头高严守 `<= 204px <= 210px` | 禁止同卡并显 `略受微伤`+`刚遭重创` 或 `回稳 1合`+`调息回稳`；禁止无 `frameSnapshot` 的死分支进表；禁止 `pf===null` 闪回旧词 |
| **`LAW-116-05`** | **先瘦身后增量，硬守 `code_gzip9 <= 184,120 B < 184,320 B`**：Wave 1/Wave 2 先落地安全瘦身再合入增量；严禁改 `vite.config.ts`、`pnpm-lock.yaml` 或 `check-pwa-artifacts.mjs` 阈值，严禁 `zod_leaks > 0` | 禁止在 `L-A4/L-A5` 中破坏 `demo/mock` 关键字断言或单参铸兵实时校验；禁止改构建脚本作弊 |
| **`LAW-116-06`** | **基线与存档 100% 绝对兼容**：`content/core/**`、`content/packs/anping_demo/**`、`anping-demo.bundle.json`（SHA-256 `BBE50409...`）严格 `0` diff；`SaveEnvelope v1`（`CURRENT_SAVE_SCHEMA_VERSION = 1`）与 `WXM1` 100% 兼容老档；`Xoshiro128**` PRNG 与原有 `786/0/0` 平衡 `0` 漂移 | 禁止 `schemas.ts` 对新字段用 `.default(...)`；禁止改 `FORGE_PREFIXES` `lastIdx=49`；禁止改动 `playerStunFromTarget` 持久化写入 |
| **`LAW-116-07`** | **十进制升版与多轮独立交叉 CR**：版本号严格由 `1.1.5 -> 1.1.6`；UTF-8 无 BOM + LF + 0 Emoji；全仓 14 份必迁测试精准迁完零弱化、8 张 `360×780 @ 2x` 三主题实拍与线上 `6/6` SRI 验真 | 禁止漏迁 14 份中的任一测试；禁止跳阶段宣称完成 |

---

## 二、保守口径总包体收支预算与分波安全边界（闭环 `ENG-P1-06`）

> **去重与保守口径**：`L-A3` 仅在 Track 1 净值中抵扣一次；已扣除 `forge.ts:L71/L79` 移出、`P0-02` 关键字短兜底、`P0-04` 三路状态真源、`UX-P0-01/P0-03/P1-06` 轻量体验增强；`L-B4` 按保守区间 `-100 ~ -180 B` 入账。

| 阶段 / 轨道 | `code_gzip9` 保守预算 | `world_gzip9` 预算 | 阶段出口硬门禁 |
| :--- | :---: | :---: | :--- |
| **`v1.1.5` 线上基线（`main @ c3b3a7a`）** | `184,091 B` | `112,220 B` | 锚点（距 180 KiB 余 `+229 B`） |
| **Wave 1 · Step 0 引擎瘦身**（`world_copy` 管线 + `L-A1` `-836` + `L-A2` `-275` + `L-A5` 26 条含兜底 `-650` + `L-B1` `-225`） | **`-1,986 B`** | `+1,850 B` | 先压至 `~182,105 B` |
| **Wave 1 · 三支柱引擎+内容新增**（Track 1 A1 `+145~210` + Track 2 引擎/注册表 `+585~770` + Track 3 `pt`/`寒毒`/`自滞` `+130~170`） | **`+860 ~ +1,150 B`** | `+4,770 ~ +5,720 B` | **Wave 1 出口硬门禁：`code_gzip9 <= 183,500 B`** |
| **Wave 2 · Step 0 前端瘦身**（`L-A4` 含 `L329` 兜底 `-525` + `L-B2` `-59` + `L-B3` `-46` + `L-B4` 保守 `-100~-180`） | **`-730 ~ -810 B`** | `+427 B`（已在 Wave 1 预置进 `world_copy.ui`） | 抵消前端新增增量 |
| **Wave 2 · 前端三支柱 UI/Store/CSS 新增**（Track 2 Store+UI+CSS+剑炉直达 `+780~1,040` + Track 3 三路真源+`lastPt`+UI/CSS `+180~250`） | **`+960 ~ +1,290 B`** | `0 B` | **Wave 2 / 终版硬门禁：`code_gzip9 <= 184,120 B < 184,320 B`** |
| **全版预计保守终值（Standard 档）** | **`183,115 ~ 183,735 B`** | **`~119,267 ~ 120,217 B`** | 距软目标余 `+385 ~ +1,005 B`；距 180 KiB 余 **`+585 ~ +1,205 B`**；`world_gzip9` 余 `+138.6 KiB` |
| **战略缓冲储备（按需启用）** | `L-A6` (`-249 B`) + `L-A7` (`-383 B`) = **`-632 B`** | `+728 B` | 若实测逼近 `184,000 B` 立即启用，稳压 `<= 183,500 B` |

---

## 三、Wave 1 实施契约：Step 0 瘦身 + Schema/YAML 内容 + 三支柱引擎核心

- **建议 `/ws` 任务名**：`20270102_v116_wave1_slimming_schema_and_engine`
- **严格文件白名单**（已勘误 `UX-P2-03` 与 `ENG-P0-01`）：
  - `packages/content-schema/src/{types,schemas,cli,registry}.ts`
  - `content/packs/anping_town/{maps,dialogues,patches}.yaml`
  - `content/packs/pack2_sects/{npcs,dialogues,patches}.yaml`（仅沈少游 `mode: both` 与人设对白更新）
  - `content/packs/pack3_jianghu_finale/{items,npcs,patches}.yaml`（全部护镖对话通过 `patches.yaml` `dialogue_patches` 挂载，**无 `dialogues.yaml`**）
  - `packages/content-schema/dist/wuxia-world.bundle.json`（构建产物；`anping-demo.bundle.json` 必须 `0` diff）
  - `packages/engine/src/{protocol-types,state-types,hash,ending,forge,cultivation,bounty,clock,combat,queries,stats,navigation,save,index}.ts`
  - `scripts/check-balance.mjs`（追加 `Gate-M5F`）
  - **8 份必迁测试**（见 §3.5）+ 新增 `packages/engine/tests/v116-bounty-escort-nav-tags.test.ts`
- **绝对禁碰**：`apps/mobile-web/**`、`apps/cli-runner/**`、`content/core/**`、`content/packs/anping_demo/**`、`packages/content-schema/dist/anping-demo.bundle.json`、`pnpm-lock.yaml`、`package.json`。

### 3.1 Step 0：Schema 外置管线与引擎侧安全瘦身（闭环 `ENG-P0-02/P1-03/P1-05`）

#### A. `packages/content-schema` 4 项严格可选扩展（`CONTENT_SCHEMA_VERSION = 1` 不变、`zod_leaks = 0`）

- **防 `anping-demo` 污染铁律**：4 项新字段在 [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts) 中**严禁使用 `.default(...)`**；[cli.ts#L473-L482](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L473-L482) 补齐 `world_copy` / `bounty_pool` / `rumor_guides` 顶层 patch 键探测，[cli.ts#L586-L587](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L586-L587) 严格使用 `...(x !== undefined ? { x } : {})` 条件展开，确保 `anping-demo.bundle.json` 0 键新增、SHA-256 严格等于 `BBE50409...`。
- **精确归属防分包 L2a 崩库（闭环 `ENG-P1-03`）**：
  1. `world_copy?: WorldCopyBundle`（放 `content/packs/anping_town/patches.yaml`）：含 `ed`（11 项）、`es`（4 项）、`fp`（50 项）、`ui`（13 项，与现行 UI 逐字一致）、`m`（26 项，不含 `forge.ts:L71,L79`）；Zod 校验非空无空白、0 Emoji、精确数组长度；
  2. `combat_prose.pt?: readonly [string, string, 'p' | 'a' | 'd'][]`（放 `content/packs/anping_town/patches.yaml`，为 `CombatProseBankDef` 第 **15** 键）：精确 **12 元组**（索引 `0..11` 对应态势码 `1..12`），短词 2~4 汉字 + 白话释义，均过 `CombatProsePlainTextSchema`（0 数字 / 0 Emoji）；
  3. `bounty_pool?: BountyPoolDef`（**统一放 `content/packs/pack3_jianghu_finale/patches.yaml`**）：`weapons`（4 兵种 × 4 阶 ID）+ `archetypes`（24 套单字段 ID，详见 [v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md) 附表 A）；L2a 强校验全部 `skill_id`、`weapon_id` 实存且槽位/兵种匹配、`name`/`title` `<= 6` 字、无重 ID、0 禁词 0 Emoji；
  4. `rumor_guides?: Record<string, RumorGuideDef>`（**强制统一放 `content/packs/pack3_jianghu_finale/patches.yaml`**，不拆分到 `anping_town` 以免单包测试 L2a 报跨包引用错）：全部 29 条传闻阶段表（详见附表 C）；L2a 强校验每个键存在于 `rumorTextById`、每步 `node_id` 存于 `nodeSet`、`npc_id` 存于 `npcSet`、`when` 过 `validateConditionRefs`、`title <= 8` 字、0 Emoji；`registry.ts` 暴露 `rumorGuidesById: ReadonlyMap<string, RumorGuideDef>`（缺省为空 Map）。

#### B. Wave 1 引擎侧 5 项瘦身防坑契约（详见附表 E）

1. **`L-A1`（[ending.ts#L55-L86](file:///D:/projects/wuxia-mud/packages/engine/src/ending.ts#L55-L86)）**：11 条 `epitaphDesc` + 4 条 `defaultSummary` 查 `reg?.bundle.world_copy?.ed`/`es`；**11 条 `epitaphTitle` 与 4 条 `defaultTitle` 绝对留在 JS**；`resolveEndingTitleAndSummary` 补可选 `reg?: ContentRegistry` 并透传。
2. **`L-A2`（[forge.ts#L27-L30,L176-L179](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L27-L30)）**：50 阶 `FORGE_PREFIXES` 迁入 `world_copy.fp`；**`rollCustomWeaponSpec` 中 `lastIdx` 固化常量 `49`**（0 PRNG/atk 漂移）；保留兼容导出 `export const FORGE_PREFIXES: readonly string[] = ['青锋']`。
3. **`L-A3`（[bounty.ts#L28-L34,L90-L93](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L28-L34)）**：删除硬编码 16 名号与 `look_desc`，由 `bounty_pool` 驱动（保留极简兜底）。
4. **`L-A5`（26 条，`world_copy.m[0..25]`，闭环 `ENG-P0-02`）**：
   - **移出 `forge.ts:L71, L79`**（保 `validateCustomWeaponBaseName(rawName)` 单参签名与实时校验 100% 不退化）与 **`forge.ts:L212`（`FORGE_TRIAL_HINT`）**；
   - **锁定 5 处 `demo/mock` 关键字短兜底**：`cultivation.ts:L908` -> `'战中不可运功疗伤'`、`L998` -> `'请先打坐修内'`、`L816` -> `'身负内伤，请先疗伤'`、`queries.ts:L1440` -> `'身负内伤，请先疗伤'`、`L1441` -> `'回安全区打坐修内'`（确保 `combat.test.ts:L147` 与 `cultivation-clock-replay.test.ts:L240/241/248` 100% 全绿）。
5. **`L-B1` & `L-B2`（闭环 `ENG-P1-05`）**：[hash.ts#L6-L43](file:///D:/projects/wuxia-mud/packages/engine/src/hash.ts#L6-L43) 替换为 `globalThis.TextEncoder` 与 **`new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })`**（不改 `tsconfig.json`）；[combat.ts#L1091](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1091) 导出 `getInjuryText`（`index.ts` 重导出）供 Wave 2 复用。

---

### 3.2 支柱一：悬赏 24 流派真决斗 × 驿道 4 档护镖与兼营当铺（闭环 `ENG-P0-03/P1-01/P1-02` + `UX-P0-04/P1-03/P1-05`）

1. **切磋永远 `0` 银两 / `0` 掉落**；动态悬赏强制 `can_spar: false` 真决斗。
2. **24 套流派通缉犯装配与 `2/3` 精确恒等等级公式（闭环 `ENG-P0-03`）**：
   - 全量 24 套流派精确单字段 ID 固化于 [v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md) 附表 A（`R8 血煞姬` 与 `E6 梅影女侠` 设为 **`min_tier: 3`**）；
   - 等级拆分统一改用精确恒等式：
     ```ts
     const pairedSpecialLv = clampInt(Math.ceil((targetEffLv * 2) / 3), 1, 255);
     const pairedBasicLv = clampInt((targetEffLv - pairedSpecialLv) * 2, 1, 255);
     ```
     （全区间 `1..382` 严守 `Math.floor(pairedBasicLv / 2) + pairedSpecialLv === targetEffLv`，通过 `v100:L1407-1409` 与 `v112:L609`）；
   - **全流派空手槽强约束**：无论是否持兵，`equipped_skills.unarmed` 必设为 `arch.unarmed_skill`，并按同档 `(pairedBasicLv, pairedSpecialLv)` 写入 `basic_unarmed` 与 `arch.unarmed_skill`（兼顾缴械降级安全与 `v112:L606-609` 断言）；
   - 分档与 AI：`tier = scaledEffLv < 45 ? 1 : scaledEffLv < 105 ? 2 : scaledEffLv < 180 ? 3 : 4`；`tier === 1` 保 `ai_profile: 'basic'`，**`tier >= 2` 升 `ai_profile: 'master'`**；`fp = maxfp = Math.floor(scaledEffLv * 8)`、`fp_plus = clampInt(Math.floor(scaledEffLv / 6), 0, 50)`、`scaledPdef` 封顶 `115`；持兵总攻保底 `Math.max(bounty.scaledAtk, weaponAtk + 6)`；
   - 复用 `state.vars['bounty_last_arch']` 与 `state.vars['bounty_last_node']` 排除连抽同流派与同地点；
   - **悬赏豁免荒谬切磋确认窗（闭环 `UX-P0-04`）**：[queries.ts#L637](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L637) 对 `npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX)` 豁免 `duelConfirmSpec`（且对任意 `can_spar === false` 的 NPC，[stats.ts#L689,L693](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L689) 绝不输出「建议先切磋试探」穿帮文案）。
3. **县衙飞锚 + 快缉 7 室外白名单 + 保留 `* 18` 赏银基准 + 5 环连缉 + 正邪对称 + A1 整单领赏（闭环 `ENG-P1-01` + `UX-P1-05`）**：
   - `anping_town/maps.yaml` 为 `anping_yamen` 新增 `fly_anchor: { anchor_id: anchor_anping_yamen, label: 安平县衙, min_dodge_efflv: 30, fp_cost: 200 }`；
   - 快缉首选池：已访 + `safe_zone !== true && outdoor === true` + 无 `ai_profile === 'boss'` NPC +（自身带 `fly_anchor` 或有可达出口直连已访 `fly_anchor`），精准收敛为 7 大室外畅达点（剔除 5 深洞与归墟古坛），兜底链 `visitedOutdoor -> allOutdoor -> visitedDanger -> allDanger -> otherNodes -> [curNode]`；
   - **赏银公式（恢复保留 `* 18`！）**：
     - `export const BOUNTY_GOLD_CAP = 25_000;`
     - `rawGold = Math.floor((60 + Math.sqrt(Math.max(1, scaledExp)) * 18) * scale)`；
     - 正邪对称：`if ((track === 'righteous' && p.morals >= 160) || (track === 'evil' && p.morals <= 96)) rawGold = Math.floor(rawGold * 1.15)`；同步更新人物页 [queries.ts#L926-L928](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L926-L928) 为 `p.morals <= 96 ? '魔道恶名，暗榜悬赏赏银 +15%' : '可接暗榜悬赏'`（与正道 `'官府悬赏赏银 +15%'` 严格对称）；
     - 5 环连缉：`streak = clampInt(Number(state.vars['bounty_streak'] ?? 0), 0, 4)`，倍率 `[1.0, 1.1, 1.2, 1.3, 1.5][streak]!`，最终 `clampInt(Math.floor(rawGold), 40, BOUNTY_GOLD_CAP)`；`ActiveBountyState` 仅增可选 `archId?: string`、`streakRank?: number`（`1..5`），`save.ts` 做可选校验；
     - **A1 整单结赏**：`claimBountyInPlace` 推进 `bounty_streak = (streak + 1) % 5`；`abandonBountyInPlace` 清零 `bounty_streak = 0`。
4. **沈少游 4 档护镖（带上限 + `0.4x` 缩放 + 全字段冻结）+ 兼营当铺 + 溃逃文案修复（闭环 `ENG-P1-02` + `UX-P1-03`）**：
   - `pack2_sects/npcs.yaml`：沈少游 `shop.mode: both`，同步润色 `title`/`look_desc` 及 `pack2_sects/dialogues.yaml` 首句对白铺垫「商队押镖兼收旧货」人设；
   - `pack3_jianghu_finale/{items,npcs,patches}.yaml`：新增 2 件赃物与 4 名孤立强制真决斗匪首（完整 YAML 字段表固化于 [v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md) 附表 B），经 `patches.yaml` `dialogue_patches` 挂载至 `dlg_p2_shen_shaoyou.start`（**0 长虚冷、0 `advance_time`**），显隐条件：**一档 `3k <= exp < 150k`、二档 `50k <= exp < 800k`、三档 `200k <= exp < 1,200k`、四档 `exp >= 1,000k`**，选项直标「决斗 · 推荐经验 · 镖银」；
   - [combat.ts#L207](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L207)：`const isBounty = npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || npc.id.startsWith('npc_p3_escort_bandit_');`（护镖与悬赏共享 `0.4x` 重复决斗成长缩放，防止冲垮切磋/悬赏定位）；
   - [combat.ts#L2152](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2152)：击败 `killable: false` 对手时，若 `npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || (npc.role_tag === 'hostile' && !npc.is_boss)` 输出「你击溃了【${npc.name}】，对方气尽溃逃。」，不再「抱拳退走」（`!npc.is_boss` 严格保护归墟终局双 Boss `npc_p3_guixu_shadow` 与 `npc_p3_guixu_mingxin`，闭环 `R2-P1-01`）。
5. **挂机盘缠微调与生财指引**：
   - [clock.ts#L128](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L128)：`baseGoldPerHour = 36 * (1 + 0.3 * rEff + 0.015 * r2) * paceScale`（`r=0` 仍恒 `36`，严格隔离 `M_idle`）；
   - 更新 `anping_town/patches.yaml` `ui_guide`（新增「生财与真决斗」条目并附「战后缺内点休整一键回气即可轻功速行回衙」提示）与陈捕头主对白。

---

### 3.3 支柱二：统一纯文字 BFS + 轻功联运地图指引引擎（闭环 `ENG-P1-03` + `ENG-P2-01`）

1. **29 条全传闻 `rumor_guides`**（统一固化于 `pack3_jianghu_finale/patches.yaml`，精确多阶段规则见 [v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md) 附表 C，已吸收 `rumor_p3_jianlu_valley` 改 `npc_defeated`、`rumor_anping_six_steles` 终步按 `morals < 100` 分明心/剑尊、`rumor_p2_q4_chenbo` 按叛徒拆两步）。
2. **纯函数契约（保留 `selectNextStepHint` 100% 稳定，0 破坏既有测试）**：
   - `planTravelRoute(state, targetNodeId, reg, allowFly = true): TravelRoutePlan | null`：复用 `bfsReachableNodes` 与 `evaluateFlyToAnchorEligibility`，`FLY_MIN_SAVED_STEPS = 2`（室内禁飞自动先走 1 步出门，缺内力/未解锁回退步行，不可达返回 `mode: 'unreachable'`）；
   - `selectMapGuidance(state, reg, options?: { pinned?: PinnedGuideInput | null; activeGuideId?: string | null }): MapGuidanceVM`：按 `P0 pinned ('引') > P1 activeBounty ('赏') > P2 最新活跃 rumor ('任')` 排序；0 悬赏 0 传闻 0 钉选返回 `{ targets: [], active: null }`；
   - `selectQuickLandmarks(state, reg): QuickLandmarkVM[]`（纯数据驱动，0 硬编码节点 ID）：师父/教头、悬赏发榜人（按道德分正邪）、商队护镖兼当铺（`shop.mode === 'both'` 沈少游）、聚宝当铺（`shop.mode === 'pawn'`）、免费客栈（`rest_spot === 'inn'`）、神兵剑炉（`forge_smith === true`）；
   - `SkillTeacherHint` 补 `nodeId: string`（`queries.ts`）。

---

### 3.4 支柱三：战斗双层状态签引擎真源与 12 枚全活态势码（闭环 `ENG-P0-04/P0-05` + `UX-P0-01/P0-02`）

1. **`CombatFrameSnapshot.pt?: readonly [number, number]`（[protocol-types.ts#L52-L65](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L52-L65)）**：
   - 仅存瞬态战报帧，绝不入 `ActiveCombatState` / `SaveEnvelope v1` / `WXM1`，0 PRNG 漂移、0 原 `786` 场平衡扰动；
   - **三态单侧语义**：`1..12` = 本帧该侧新态势（覆盖该侧上拍）、`0` = 本帧该侧无新事件（**沿用该侧上拍态势**，杜绝毒发/定身/普攻/吸气拍擦除另一侧态势或引起顶栏 `±23px` 跳动）、`-1` = 显式清零（当对应侧 `hp <= 0` 时输出 `-1`）。
2. **12 枚全活高频态势码精确定义**（全部下沉 `patches.yaml` `combat_prose.pt`，详表与互斥优先级见 [v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md) 附表 D）：
   - 攻方侧：`1 背水反扑('a')`、`2 破其门户('p')`、`3 连击压制('p')`、`4 势如破竹('p')`、`5 稳步进招('p')`、`8 运劲蓄势('p')`（0 段自益架势技或 **`fpSpent > 0 && maxFpPlus > 0 && fpSpent >= maxFpPlus * 0.67`** 实扣守卫）；
   - 守方侧：`6 刚遭重创('d')`（严卡 `relTier >= 3` 或跨入 `< 40%` 重伤档，杜绝与 `略受微伤` 打架）、`7 受创吃痛('a')`（`relTier === 2` 且仍 `>= 40%`）、`9 硬架微震('a')`、`10 稳守卸力('p')`、`11 身法游走('p')`；
   - 调息侧：`12 吐纳调息('p')`（`吸气平复` / `战中服药`，彻底与 `回稳 1合` 去撞名）；
   - 彻底移除无 `frameSnapshot` 死分支 `变招易势`、`退路受封` 及单招 `燃脉搏命`；`emitPoison` 与 `emitStunTurn` 传 `[0, 0]`（hp<=0 侧传 `-1`），绝不擦除前拍有效态势！
3. **3 项机械状态真源解放（0 持久化变动）**：
   - `寒毒`：[combat.ts#L1114](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1114) 若 `s.kind === 'poison' && s.sourceName === '寒毒'`（仅神兵寒毒铭纹写入），输出 `${prefix}寒毒(${s.remainingRounds}合)`；
   - `自滞` vs `定身`：**严禁改动 `ActiveCombatState.playerStunFromTarget` 写入**（守住 `v111:L201/L944`）；[combat.ts#L1108](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1108) `pushStun(prefix, stun, imm, fromTarget)` 仅当 `fromTarget === true` 输出 `${prefix}定身(${stun}合)`，否则输出 `${prefix}自滞(${stun}合)`；
   - `回稳`：引擎既有 `${prefix}回稳(1合)` 保持不变。

### 3.5 Wave 1 必迁测试（8 份，闭环 `ENG-P0-01`）、`Gate-M5F` 与新增套件

| 序号 | Wave 1 必迁测试文件与行号 | 精确迁移要求（严禁弱化其他断言） |
| :-: | :--- | :--- |
| 1 | [v111-schema-patches-and-guards.test.ts#L266](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts#L266) | `combat_prose` 迁为 15 键（含 `pt` 12 元组），新增 `world_copy`/`bounty_pool`/`rumor_guides` 正负例及 `anping-demo` 严格缺席断言 |
| 2 | [pack3-world44-bundle.test.ts#L113,L118-L128](file:///D:/projects/wuxia-mud/packages/content-schema/tests/pack3-world44-bundle.test.ts#L113) | `reg.npcs` `59 -> 63`（`L185` `placedNpcIds.size` 维持 `59`），锚点 `9 -> 10`（补 `anchor_anping_yamen`） |
| 3 | [pack2-sects-bundle.test.ts#L134-L141](file:///D:/projects/wuxia-mud/packages/content-schema/tests/pack2-sects-bundle.test.ts#L134-L141) | 锚点 `5 -> 6`（补 `anchor_anping_yamen`） |
| 4 | [v1010-force-terminology-guard.test.ts#L47,L49](file:///D:/projects/wuxia-mud/packages/engine/tests/v1010-force-terminology-guard.test.ts#L47) | `npcs` `59 -> 63`、`items` `82 -> 84`（`dialogues` 保持 `59`） |
| 5 | [pack3-finale-integration.test.ts#L427-L441](file:///D:/projects/wuxia-mud/packages/engine/tests/pack3-finale-integration.test.ts#L427-L441) | 补访 `'anping_yamen'`，`selectFlyAnchorsTextList` `9 -> 10` |
| 6 | [v105-exp-pacing-and-specials-vm.test.ts#L599](file:///D:/projects/wuxia-mud/packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts#L599) | 标题 `<= 15,000` -> `<= 25,000`（并同步 `v100-full-hero-systems.test.ts:L653,L694` 注释） |
| 7 | [v011-mechanics-and-clarity.test.ts#L254](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L254) | `自身定身` -> `自身自滞`（**严禁改动 `L267/L269` `queries.ts` 的 `'定身中'` 按钮禁用文案**） |
| 8 | [v112-cross-sect-mastery-and-potential.test.ts#L573-L575](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L573-L575) | `自身定身(...)` -> `自身自滞(...)` |

- **平衡门禁 `Gate-M5F`（`scripts/check-balance.mjs`）**：原 `786/0/0` 零漂移，新增 4 档动态悬赏代表流派 + 4 档护镖匪首（含各档推荐门槛与满级号对四档 `>= 6` 合验真）自动化模拟，`0` 平局、`0` NaN、同阶胜率 `>= 65%`、单场 `5~20` 合。
- **新增 `packages/engine/tests/v116-bounty-escort-nav-tags.test.ts`**：覆盖 Step 0（含 `FORGE_PREFIXES` `lastIdx=49` 与 `hash.ts` UTF-8 BOM 往返+非法 `0xff` 抛错）、24 流派 `2/3` 公式与 Tier 2/3 绝招实战触发、7 室外池、5 环连缉/弃单归零、`* 18` 赏银、4 档护镖 `0.4x` 与 `mode:both`、BFS 联运与 29 条传闻多阶段、`pt` 12 码三态规则与 `fpSpent > 0 && maxFpPlus > 0` 守卫、老档兼容。

---

## 四、Wave 2 实施契约：`apps/mobile-web` 瘦身 + 统一地图指引 UI + 双层克制战斗状态签

- **建议 `/ws` 任务名**：`20270102_v116_wave2_mobile_web_guide_and_tags`
- **严格文件白名单**：
  - `apps/mobile-web/src/store/gameStore.ts`
  - `apps/mobile-web/src/ui/{ContextQuickTextRow,PureTextOverlaySheet,PureTextStatusHeader,CharacterCreateView,TextBlockView}.tsx`
  - `apps/mobile-web/src/styles/tokens.css`
  - **6 份必迁测试**（见 §4.4）+ 新增 `apps/mobile-web/tests/v116-map-guide-and-combat-tags.test.tsx`
  - 8 张 `360×780 @ 2x` 三主题高清实拍图（存 artifact 目录验收，绝不入 Git）
- **绝对禁碰**：`packages/**`、`content/**`、`apps/cli-runner/**`、`apps/mobile-web/vite.config.ts`、`package.json`。

### 4.1 Step 0 前端瘦身（`L-A4` + `L-B2` + `L-B3` + `L-B4`）

1. **`L-A4`（附表 E）**：13 处文案读 `reg.bundle.world_copy?.ui?.[i] ?? shortFb`；**`world_copy.ui[0..12]` 严禁改动原字句**；[PureTextOverlaySheet.tsx#L329](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L329) 短兜底锁死 `'身负内伤，请先疗伤'`（守 `storage-and-shell.test.tsx:L233` `anping-demo` `/身负内伤/` 断言）。
2. **`L-B2`**：`gameStore.ts` 复用/重导出 `@wuxia/engine` 的 `getInjuryText`。
3. **`L-B3`**：`TextBlockView.tsx:L132-140` 删 `'└ 你'` 死分支（**保留 L89 `'· 见：'`**）。
4. **`L-B4`**：结合 §4.3 单一状态真源重构，收拢 `PureTextStatusHeader.tsx` 重复状态解析逻辑。

### 4.2 统一地图指引与实玩闭环 UI 契约（闭环 `UX-P0-03/P0-04/P1-03/P1-04/P1-05/P1-06` + `ENG-P1-04`）

1. **`gameStore.ts` 内存指引与 `ACCEPT_BOUNTY` 丝滑闭环（0 存档变动）**：
   - 新增内存态 `pinnedGuide`、`activeGuideId` 及 `pinMapGuide` / `cycleMapGuide` / `clearPinnedGuide`（切角/读档自动清零）；
   - **`ACCEPT_BOUNTY` 成功三联清**：自动置 `pinnedGuide = null; activeGuideId = null; quickDrawer = null;`（即刻收屉亮出新悬赏 `[速行]`）；`CLAIM_BOUNTY` 保持抽屉开启方便连缉续单（若 `pinnedGuide` 指当前房则清）；在 `pinnedGuide.nodeId` 内与 `pinnedGuide.npcId` 对话/开战或离开该房自动清除过期钉选。
2. **探索页单行引路条 `.gd-bar` + 罗盘 `.cp-n`（0 新增行 / 0 新增 Tab）**：
   - **回退与 `testid` 锁死**：仅当 `guidance.active` 非空，且满足 `guidance.active.kind === 'pin' || p.hp * 100 >= derived.fullHp * 40` 时渲染 `.gd-bar`（`data-testid="map-guide-bar"`）；其余情况（含 0 悬赏 0 传闻新开局与重伤 `<40%` 非钉选态）回退 `selectNextStepHint` 并**保留 `data-testid="next-step-hint"`**；
   - **双段防截步数**：`<span className="sh-inf">{badge}·{title === nodeName ? title : `${title}(${nodeName})`}</span><span className="nowrap gd-st">{stepSummary}</span>`（`title === nodeName` 时省去括号重复）；`stepSummary` 规范：直达 `速行即达`、中转 `飞{anchor}+{N}步`、步行 `往{dir}{N}步`、到房 `已抵达·点「{npcName}」`（无「上方/下方」）、不可达 `暂未通路，需先寻前置信物`；
   - **严格 `<= 2` 键互斥**：`kind === 'pin'` -> `[速行]`（若 `fly`，`data-testid="map-guide-fly-btn"`）+ `[×]`（`map-guide-clear-btn`）；非 `pin` -> `[速行]`（若 `fly`）+ `[换]`（若 `targets.length >= 2`，`map-guide-cycle-btn`）；`.gd-bar .ca-b` `min-height: 36px`；
   - **罗盘防裁 `cp-g`**：`ex.label` 包裹 `<span className="cp-n">{ex.label}</span>`，CSS 加 `.cp-n { min-width: 0; overflow: hidden; text-overflow: ellipsis; }`、`.cp-d, .cp-g { flex: 0 0 auto; }`；匹配 `(firstDir, firstHopId)` 加 `.is-guide` + `<span className="cp-g">{badge}</span>` + `aria-label`（同格隐去 `(回)`）；到房目标 NPC `.dnb` 加 `.is-guide`。
3. **四大抽屉体验闭环**：
   - **地图页**：紧凑 `常用地标`（`rw` 短钮）**上移至 `轻功速行` 之上**；`江湖总览` 优先落点 `region.nodes.find(n => n.fly_anchor) ?? region.nodes[0]`，当前区域隐藏 `[引路]`，不可达区域灰显 `暂未通路`，左侧补 `sh-inf`；轻功匹配 `route.fly.anchorId` 加古金「推荐」；
   - **悬赏与传闻页**：活跃悬赏卡标题显 `第 ${bounty.streakRank ?? 1}/5 环` + 联运距离 + `[引路]`；放弃确认弹窗在 `Number(state.vars['bounty_streak'] ?? 0) > 0`（或 `(bounty.streakRank ?? 1) > 1`）时明示 `将重置连缉至第1环`；无活跃悬赏时渲染 1 行空态引路（`[引路接悬赏]` + `[引路去护镖]`）；每条可导传闻用 `.cl-row` 隔开并附 `[引路]`/`追踪中`；
   - **武学页**：非当前房间师父提示（`teacherHint.nodeId`）升级为可点击内联按钮一键引路；
   - **NPC 抽屉（剑炉与沈少游）**：剑炉因缺银不可铸（[ContextQuickTextRow.tsx#L637](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L637)）下方紧跟 1 行 `[引路接悬赏]` + `[引路去护镖]`（2 步直达）；双模商人沈少游（`shop.buyItems.length > 0 && shop.canPawnSell`）当 `shop.pawnItems.length > 0` 时将 **`典当换银（7折）` 置顶于 `货架` 之前**。

### 4.3 双层克制战斗状态签与三路单一真源（闭环 `ENG-P0-04/P0-05` + `UX-P0-01/P0-02/P1-01/P1-02`）

1. **三路状态单一真源**：
   - `collectCombatStatusItems(ac, enemyName, labels?)` 直接消费 `ac.playerStunFromTarget`、`ac.enemyStunFromTarget`、`ac.playerStunImmunityRounds`、`ac.enemyStunImmunityRounds` 及 `st.sourceName === '寒毒'`，移除 `selfStunWord` 参数；
   - 补全释义：`'定身'` -> `self ? '无法出招' : '暂难反击'`、`'自滞'` -> `self ? '收招微滞，无法出招' : '收招微滞，暂难反击'`、`'回稳'` -> `'暂免定身'`、`'寒毒'` -> `'每合损耗气血'`；
   - `PureTextStatusHeader.tsx`（`pf === null`）、`gameStore.ts:L1236`（Beat 1/2 初始帧）、`ContextQuickTextRow.tsx:L209`（`combat_help`）100% 共用该单一真源。
2. **`lastPt` 瞬态归并与反剧透防闪灭**：
   - `gameStore` 维护纯内存 `lastPt: [number, number]`（战始/读档/战后清 `[0, 0]`）；每次 `step()` 同步推进 `lastPt`（极速/静止态按序归并新块中所有 `frameSnapshot.pt`，播放态随已落地 `applyFrameAtBeat` 逐帧归并），`hp <= 0` 或 `-1` 清零、`0` 保持前态、`1..12` 覆盖；
   - 渲染时读取 `combat_prose?.pt?.[code - 1]` 并强判 `code >= 1 && code <= ptBank.length`；**回放页仅渲染纯文字 `TextBlock`，不渲染 `pt`**；`combat_help` 抽屉同步列出当前生效态势签的白话释义。
3. **显式样式、防折行与 `360px` 头高护栏**：
   - 显式词项样式（废 `idx < 3` 魔数）：`定身` -> `.hcb` + 宽后缀（`maxCap = 3`）；`自滞` -> `.span-accent` + 宽后缀（`maxCap = 3`）；`缴械`/`中毒`/`寒毒` -> `.span-damage`；其他负减益 -> `.span-accent`；正增益 -> `.span-heal`；`回稳` -> `.span-parry`（排正增益后、态势签前）；
   - **严控含 `+N` 总数 `<= maxCap`**：当机械签数 `> maxCap` 时仅渲前 **`maxCap - 1`** 枚 + `+N`（常规 `3 + "+N"`，宽控 `2 + "+N"`），此时态势签退让隐藏绝不触发 `+N`；仅当 `mechCount < maxCap` 且态势码有效时追加 1 枚虚线态势签；
   - **CSS 精确增量（0 新色值变量，三主题实算 AA `>= 5.48:1`）**：
     - `.vs-sts > .vs-pt { border-style: dashed; background: var(--bgp); font-weight: 400; }`（`400` 避 CJK `600->700` 塌陷）；
     - `.vs-box { padding: 5px 10px; gap: 5px; }`、`.vs-c { padding: 5px 10px; gap: 3px; }`、`.vs-sts { gap: 4px 5px; }`、`.vs-sts > span { padding: 1px 6px; }`（锁死单行防折行与极限双内伤头高 `<= 204px <= 210px`）；
     - 地图指引规则：`.compass-btn.is-guide, .dnb.is-guide, .fl-row.is-guide { border-color: var(--acc); box-shadow: inset 0 0 0 1px var(--acc); }`、`.cp-n { min-width: 0; overflow: hidden; text-overflow: ellipsis; }`、`.cp-d, .cp-g { flex: 0 0 auto; }`、`.cp-g { margin-left: 3px; padding: 0 3px; border-radius: 2px; background: var(--acc); color: var(--bg); font-size: 11px; font-weight: 700; line-height: 1.2; }`、`.gd-bar` 双段与 `36px` 触控钮。

### 4.4 Wave 2 必迁测试（6 份，全仓共 14 份，闭环 `ENG-P0-01` + `R2-P0-01`）、新增套件与 8 张实拍矩阵

| 序号 | Wave 2 必迁测试文件与行号 | 精确迁移要求 |
| :-: | :--- | :--- |
| 1 | [v111-skill-tier-ui-and-combat-deck.test.tsx#L796-L881](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L796-L881) | `L796-L801` 4 参调用同步迁为 3 参 `collectCombatStatusItems({ playerStunRounds: 0, enemyStunRounds: 0 }, '周教头', ['自身回稳(1合)', '周教头回稳(1合)'])`；`L815-L881` 反转过滤断言，验双卡显示低权重 `.span-parry` `回稳 1合`（排常规增益后）且抽屉显 `暂免定身` |
| 2 | [v110-ui-stability-and-continuous-spar.test.tsx#L350](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L350) | 敌控夹具补 `stunned.activeCombat!.playerStunFromTarget = true;`，其余 `定身` 断言不动 |
| 3 | [cr-round1-regressions.test.tsx#L483-L492](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L483-L492) | `act_liuyun_jici` 自滞断言 `'定身'` -> `'自滞'`（覆盖 `pf !== null` 与 `pf === null` 两态） |
| 4 | [viewport-smoke.mjs#L1058](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L1058) | `flyMetrics.anchorCount` `9 -> 10`（同步加验 `.gd-bar` / 双层状态签帧零溢出与 `headerHeight <= 210`） |
| 5 | [v108-prominent-wuxia-guide.test.tsx#L279-L280](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L279-L280) | 敌控夹具补 `critSt.activeCombat!.playerStunFromTarget = true; critSt.activeCombat!.enemyStunFromTarget = true;`，原 `L297`/`L309` `'定身'` 断言不动 |
| 6 | [v105-flat-specials-and-combat-help.test.tsx#L208](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx#L208) | 敌控夹具补 `stMod.activeCombat!.enemyStunFromTarget = true;`，原 `L229` `'定身(1合)'` 断言不动 |

- **新增 `apps/mobile-web/tests/v116-map-guide-and-combat-tags.test.tsx`** + **8 张 `360×780 @ 2x` 三主题高清实拍图**（同 v1.0 矩阵，重点像素核验出县衙 `西·安平镇东街 赏` 零裁切、第 11 合 `吐纳调息` + 敌方态势保持、极限宽 `定身` 3 枚单行 `headerHeight <= 204px`、古屏虚线框与实线框分层）。

---

## 五、Wave 3 发布冻结、12 项门禁与线上验真契约

- **建议 `/ws` 任务名**：`20270102_v116_wave3_release_and_verify`
- **十进制升版**：`1.1.5 -> 1.1.6`（5 份 `package.json`、`ENGINE_VERSION = '1.1.6'` [保 `CURRENT_SAVE_SCHEMA_VERSION = 1`]、3 份版本单测、`CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`、`docs/plans/v1.1.6/v116-control-ledger.md`、`docs/reviews/v1.1.6/v116-acceptance-report.md`）。
- **12 项 WSL 发布门禁硬红线**：
  1. `code_gzip9 <= 184,120 B < 184,320 B`、`world_gzip9 <= 262,144 B`、`sw_sri = 6/6`、`zod_leaks = 0`、`dist-cap` `5` 文件 `0` SW；
  2. `anping-demo.bundle.json` SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` 严格 `0` diff；`vite.config.ts` / `pnpm-lock.yaml` / `content/core/**` / `content/packs/anping_demo/**` 严格 `0` diff；
  3. `content:lint`、`-r typecheck`（4/4）、`lint`（0/0）、`-r test` 100% 全绿、`content:balance-check`（原 `786/0/0` + `Gate-M5F` 全绿）、`check:cleanroom`（0 违规）、`check:zero-graphics`（0 违规）、`test:viewport`（`VIEWPORT_SMOKE_OK`，`barCount=0`，`headerHeight <= 210`，`scrollWidth=360`，`anchorCount=10`）；
  4. 双构建产物 `dist-pwa`/`dist-cap` JS 精确命中 `"1.1.6" × 2 / "1.1.5" × 0`；全仓新增/修改文件 UTF-8 无 BOM + LF + 0 Emoji；
  5. Wave 1 / Wave 2 / Wave 3 独立交叉 CR 全票 `PASS (P0=0, P1=0)`、`/ws` 全量 `0444` 封存（`Active = 0`）、`--ff-only` 合入 `main`、打标 `v1.1.6`、代理推送、Actions `success` 与线上 `6/6` SRI 实测验真。
