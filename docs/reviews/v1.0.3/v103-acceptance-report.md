# 《武侠文字坛（wuxia-mud）》`v1.0.3` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20261230_v103_release_and_verify`（发布封版与验收汇总：`release-v101-mgr`）
> **工作分支**：`feat/v1.0.3-human-friendly-ux`（基线 `main` / `origin/main`：`180adc6`；当前为发布前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（Wave 1 与 Wave 2 双高阶模型 **4 份独立 CR 全部 `SIGN-OFF: PASS`**，残余 `P0 = 0, P1 = 0`，已封存达成 **`40/40` Sealed `0444`**；Wave 3 完成全仓升版 `1.0.3`、`CHANGELOG.md` 更新与 WSL 11 项全量发布门禁一次全绿）

---

## 一、`v1.0.3` Wave 1 / Wave 2 / Wave 3 核心交付改动汇总

### 1.1 Wave 1：引擎全站大白话清零与防陷阱契约升级（`20261230_v103_engine_human_clarity`，已封存）

全部修改严格收敛于 `packages/engine/{src,tests}/**`（`content/**` 与 `apps/mobile-web/**` 严格 `0` 改动，冻结基线 `anping-demo` 与 514 场平衡零扰动）：

1. **全引擎清零晦涩术语与开发黑话**：清除 `有效`（改为 `内功修为 / 轻功修为`）、`门派内功`（改为 `内功心法`）、`杂持`（改为 `钓具`）、`舆图 / 门户`（改为 `地图 / 出口`）、`轻功飞渡锚点`（改为 `轻功速行`）、`无性`（改为 `隐匿`）及 `save.ts` 内部术语（`DeserializeSaveError['code']` 枚举 100% 保持不变）；
2. **条件解释、配招退化、防误伤与休整安全闭环**：补齐 `STAT_RATIO_LABELS` 与剑炉试炼明确指引、大白话化 `stats.ts` 兵器/招架不配套提示、定身按键由 `无法出招` 改为 `跳过本合`、`内伤上限` 改为 `血上限(内伤)`、`selectRestMenuPreview` 严禁在野外/带伤时静默切换为耗潜能的 `condense`、清除 `autoRecover` 幽灵 `潜能修内` 提示、修复邪道暗榜诚实门槛文案并补全 `formatConsumableEffectBrief`（含 `maxfp` 如【九转培元丹】并移除废弃饱食/饮水死分支）；
3. **可选 ViewModel 增量与探索引导补全**：`selectInventoryTextList` 接入 `liveOverrides` 并增补 `equipStatsBrief` / `effectBrief`、`CombatTextDeckVM` 增补 `fpCost` / `selfStunRounds`、`CharacterTextSheetVM` 增补 `realmScore` / `nextRealmMinScore` / `hit` / `eva`、`selectNextStepHint` 补全悬赏待领赏、内功心法解锁打坐与数据驱动出镇拜师指引；新增 [v103-human-clarity-and-safety.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v103-human-clarity-and-safety.test.ts)（`7/7` 组专项回归）。

### 1.2 Wave 2：前端全页反人类交互与晦涩词汇大清剿（`20261230_v103_web_human_ux_overhaul`，已封存）

全部源码与测试改动严格收敛于 `apps/mobile-web/{src,tests}/**`（`10` 源码 + `8` 测试文件，含新增 [v103-human-ux-overhaul.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v103-human-ux-overhaul.test.tsx)）：

1. **零潜能双计数**：物理移除全站 5 处 `potBadge` / `potDeltaBadge` 及 `gameStore.ts` 死字段，`PureTextOverlaySheet.tsx` 传入 `liveOverrides` 调 `selectInventoryTextList` 与 `selectNpcTextSheet`，顶栏、人物、武学、行囊、师父抽屉实时完全一致；
2. **武学页零黑话**：彻底清除满屏 `有效 N` 与重复 `毫不足虑`，改用分类短签、`[已装配]` 与 `进度 X/Y`；未学非基本功时顶部折叠为 1 行轻量提示；同房师父快捷条按真实 `canLearn > 0` 过滤并直达学武区；页内练功留页内反馈、`连升 | 升1级` 切换与 `耗潜能练`，显性展示 `practiceBlockedReason`，手动装配攻击武功自动同步招架槽；
3. **休整防坑与战外加力**：物理移除前端废弃 `'condense'` 分支，常驻 `打坐修内` 行按 `hasActiveSectForce` / `meditate.disabledReason` 安全置灰绝不误烧潜能；`maxfp > 0` 时底部提供战外 `加力` 档位；
4. **行囊、师父请教、当铺与铸剑防误触**：已穿戴物品隐藏「丢弃」，未穿戴丢弃接 `TwoStepConfirmPrompt`（提示当铺换银）；全装备展示 `equipStatsBrief` 并在独立 `对比已装：` 行按正负绿红分色；多技能秘籍合并重复受阻原因；请教横幅改 `实战经验不足（当前 X，下级需 Y）`，头部显 `已学 X/N 门` 与银两并精简受阻后缀；当铺 `全当(+X两)` 在多件/高价时二次确认；铸剑面板大数字紧凑化、4 格兵种分段按钮、空名提示与重铸计数提醒；
5. **战斗、确认防抖、人物、创角、地图与指南收口**：战斗改 `停止自动`、`极速`、`(加力N)`、`跳过本合`，绝招显 `耗X内/停Y合` 及受阻原因，吃药显 `effectBrief`，无替换功隐藏「换招」；`TwoStepConfirmPrompt` 400ms 防抖仅锁红确认键，`取消 / 手下留情` 0ms 可点；人物首行 `nowrap` 门派 + 下一阶修为进度 + 基础属性 + 装备加成/命中闪避 + 侠义分界；创角去重括号、满点禁用 `+` 杜绝偷扣臂力、补根骨说明与女/隐门派提示；地图 `当前区域` + `registry.sectsMeta` 门派标注、手札悬赏前置区域名、清零 `赏格 / 未载入内存 / 校验` 等残留黑话，指南补全内力与出镇拜师指引。

### 1.3 Wave 3：升版 `1.0.3`、变更日志与发布冻结（`20261230_v103_release_and_verify`）

严格在 Wave 3 授权作用域内完成以下修改（`pnpm-lock.yaml` 与既有封存文件 `0` 越界改动）：

- 5 份 `package.json` 同步由 `"1.0.2"` 升版为 `"1.0.3"`：[package.json](file:///D:/projects/wuxia-mud/package.json)、[packages/content-schema/package.json](file:///D:/projects/wuxia-mud/packages/content-schema/package.json)、[packages/engine/package.json](file:///D:/projects/wuxia-mud/packages/engine/package.json)、[apps/cli-runner/package.json](file:///D:/projects/wuxia-mud/apps/cli-runner/package.json)、[apps/mobile-web/package.json](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json)；
- [packages/engine/src/save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)：`ENGINE_VERSION` 升至 `'1.0.3'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变；同步更新 3 处引擎测试断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts)）；
- [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)：新增 `## [1.0.3] - 2026-12-30` 大白话变更记录，UTF-8 无 BOM + LF + 0 Emoji。

---

## 二、Wave 1–2 双模型独立并发 CR 闭环矩阵（4/4 PASS）

| 阶段 / `/ws` 任务 | 审查角色 | 报告产物 | 终审轮次与裁决 | 闭环与封存状态 |
| :--- | :--- | :--- | :---: | :--- |
| Wave 1：`20261230_v103_engine_human_clarity` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.3/cr-domain-wave1.md)（`#605` -> `#610`） | Round 2 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=0`（3 P1 + 2 P2 全闭环） |
| Wave 1：`20261230_v103_engine_human_clarity` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.3/cr-engineering-wave1.md)（`#604` -> `#611`） | Round 2 **`SIGN-OFF: PASS`** | `P0=0, P1=0`（Wave 1 已封存 `39/39`） |
| Wave 2：`20261230_v103_web_human_ux_overhaul` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.3/cr-domain-wave2.md)（`#622`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0`（36 项禁用词 0 命中 + 5 图 PASS） |
| Wave 2：`20261230_v103_web_human_ux_overhaul` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.3/cr-engineering-wave2.md)（`#623`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0`（Wave 2 已封存 `40/40`） |

---

## 三、`v1.0.3` 升版后 WSL 11 项全量发布门禁一手实测记录

全部 11 项门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`）在最终 `v1.0.3` 工作树上逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| 2 | `wsl-pnpm.sh lint` & `wsl-pnpm.sh -r lint` | 根 `eslint .` 与 `4/4` 包均 0 errors、0 warnings | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`36/36` 测试文件、`222/222` 用例全绿**：`content-schema` `5/30`、`engine` `15/113`（含 `v103-human-clarity-and-safety.test.ts` `7/7`）、`cli-runner` `3/7`、`mobile-web` `13/72`（含 `v103-human-ux-overhaul.test.tsx` `4/4` 与 `update-check.test.tsx` `13/13`） | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：`rhoHeavy=0.591, rhoLight=0.467, buffedPdef=187 <= 314.6, meanInj/fullHp=2.39%`；`medianDPS=355.3`；归墟双 Boss 各 28 场 `100% (minSect=100%) / 12.9合 & 12.7合`；总计 **`514` 场、`draws=0 (0.00%)`、`anomalies=0`**；读书识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `144` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `94` 份源码/内容文件，**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` | Vite `6.4.6` 生产构建完成（`7.91s`），产出 `dist-pwa/assets/index-CkB0Bp3Z.js`（raw `553,026 B`）、`index-q5WzKDL2.css`（raw `17,869 B`）、`content/wuxia-world.03c907aa8279.json`（raw `466,112 B`）、Workbox `sw.js`（`6` 条预缓存，`1013.91 KiB`），时间戳 `2026-12-30 20:41:19` | PASS |
| 8 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` | Capacitor 无 SW 构建完成（`4.51s`），产出共 `5` 份文件 | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 181,591 B <= 182,500 B < 184,320 B`**（`index-CkB0Bp3Z.js = 177,534 B` + `index-q5WzKDL2.css = 4,057 B`，低于 `182,500 B` 护栏 `909 B`、低于硬上限 **`2,729 B`**）、`world_gzip9 = 104,735 B <= 262,144 B`（`wuxia-world.03c907aa8279.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 180,720 B`（JS `176,640 B` + CSS `4,080 B`，余量 **`+3,600 B`**）、`world = 103,832 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 10 | 产物体内 `"1.0.3"` 版本号核查 | `dist-pwa/assets/index-CkB0Bp3Z.js` 与 `dist-cap/assets/index-CkB0Bp3Z.js` 均实核包含 **`"1.0.3"`**（各命中 `2` 处：`__APP_VERSION__` 与 `ENGINE_VERSION`） | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`headerHeight=61`、`tabCount=5`、`hasLiveBar=true`、`compassWest17.centerText="· 安平镇西街 ·"`、`learnDrawer17`（`dockHidden=true, stageHeightWithDrawer=263, potLineText="向师父学武（实战经验 50 · 潜能 100 · 已学 0/30 门）", hasSegmentedGran=true`）、`moreTop17`（`zeroVerticalScroll=true, menuCount=4, hasAdvToggle=false`）、`help21.cardCount=3`、`combatDeck21.headerHeight=92`、`17px/21px` 全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |

---

## 四、版本一致性、旧档兼容、实拍截图与静态卫生核查

1. **版本单一真源与锁文件零漂移**：5 份 `package.json` = `"1.0.3"`、`save.ts` `ENGINE_VERSION = '1.0.3'`、产物体内 `"1.0.3"` 双双对齐；`git diff -- pnpm-lock.yaml` 为空（`0` 改动，保障 Ubuntu CI `--frozen-lockfile` 零阻断）。
2. **`SaveEnvelope v1` 100% 向后兼容（`0.1.2 ~ 1.0.2`）**：`CURRENT_SAVE_SCHEMA_VERSION` 维持 `1`，`DeserializeSaveError['code']` 枚举与 `WXM1` 编解码格式 100% 保持不变，`content/**` 全量 0 改动（`wuxia-world.03c907aa8279.json` 与 `anping-demo` 零变化），老存档零损续游。
3. **5 张 `360×780 @ 2x` 终版真机实拍截图（已由 Wave 2 双模型高分目检 PASS）**：
   - [v103-1-skills-zero-jargon.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v103-screenshots/v103-1-skills-zero-jargon.png)（武学页 0 潜能双计数 / 0 `有效` / 0 刷屏 `毫不足虑` / 折叠基本功提示）
   - [v103-2-rest-meditate-fpplus.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v103-screenshots/v103-2-rest-meditate-fpplus.png)（休整安全置灰打坐 + 战外加力档位）
   - [v103-3-bag-safe-drop-stats.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v103-screenshots/v103-3-bag-safe-drop-stats.png)（行囊已穿戴无丢弃 + 装备属性 + 绿正红负分色对比）
   - [v103-4-character-plain.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v103-screenshots/v103-4-character-plain.png)（人物首行不折行门派 + 下一阶修为进度 + 基础属性）
   - [v103-5-combat-controls-plain.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v103-screenshots/v103-5-combat-controls-plain.png)（战斗极速 / `(加力16)` / 绝招耗内停合）
4. **编码卫生与 `/ws` 盘面**：Wave 3 全部 `11` 份变更/新增文件均为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji**；`/ws` 当前盘面为 `40/40 Sealed (0444)` + `1` Active（`20261230_v103_release_and_verify`），`ws.py doctor` `0 errors, 0 warnings`。

---

## 五、发布就绪清单与待签收动作

- [x] Wave 1 与 Wave 2 双模型独立 CR 全部 `SIGN-OFF: PASS` 并封存（`40/40 Sealed 0444`）
- [x] Wave 3 全仓升版 `1.0.3`、`pnpm-lock.yaml` 0 改动、`SaveEnvelope v1` 旧档兼容、`CHANGELOG.md` 更新
- [x] WSL 全部 11 项发布门禁一次实跑全绿（`36/36` 文件 `222/222` 单测、`514` 场平衡、`code_gzip9 = 181,591 B <= 182,500 B`、`6/6` SRI、`VIEWPORT_SMOKE_OK`）
- [ ] **待签收（下一步）**：移交 `@pm-checker` 与 `@cr-domain-v2` 开展 Wave 3 独立并发发布终审；双双签发 `SIGN-OFF: PASS` 并经 `@coordinator` 授权后，再封存 Wave 3（达成 `41/41 Sealed 0444`）、洁净提交、快进合入 `main`、打标 `v1.0.3`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages。
