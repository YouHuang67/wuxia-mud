# 《武侠文字坛（wuxia-mud）》`v1.0.8` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20261231_v108_release_and_verify`（发布封版与验收汇总：`release-v101-mgr`）
> **工作分支**：`feat/v1.0.8-prominent-wuxia-guide`（基线 `main` / `origin/main`：`eacf7d4` / `v1.0.7`；当前为发布前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（Wave 1、Wave 2 与 Wave 2.5 双高阶模型 **6/6 独立 CR 全部首轮 `SIGN-OFF: PASS`**，残余 `P0 = 0, P1 = 0`，已封存达成 **`55/55` Sealed `0444`**；Wave 3 完成全仓升版 `1.0.8`、`CHANGELOG.md` 更新与 WSL 11 项全量发布门禁一次全绿）

---

## 一、`v1.0.8` 三大核心交付与 Wave 1 / 2 / 2.5 / 3 汇总

### 1.1 Wave 1：经典武侠口诀式《玩法指南》与 5 处显眼直达入口（`20261231_v108_prominent_wuxia_guide`，已封存）

严格收敛于 `apps/mobile-web/{src,tests}/**`（`24` 文件，`packages/**`、`content/**`、`pnpm-lock.yaml` 零改动）：

1. **6 卡 17 条 100% 引擎真源口诀图鉴（[VersionUpdateBar.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/VersionUpdateBar.tsx)）**：抽取唯一共享 `<WuxiaGuideBody />`，覆盖四维每 10 级 `+1`（拳脚/轻功/识字/内功 `divisor=10`）、敏捷加命中与脱战、道德 `128` 分界、威力 `门派 + 基本功÷2` 与基本功定自练上限、气血 `100 + 内力上限÷4 + 年龄加成`、加力上限 `内功有效等级÷2`、隐藏诀窍 `剩余内力÷20（上限+150）`、兵刃折算 `÷6` 及不限时真时挂机（`offline_cap_sec=0`），并以原生 `useSyncExternalStore` + `makeStore` 精简运行时包体；
2. **5 处零杂乱显眼入口**：探索底栏 `quick-guide-btn`（`休整` 旁）、休整抽屉 `rest-guide-btn`、武学/人物页 `sheet-guide-btn`、登录/选档/新建页 `entry-guide-btn`、以及「更多」首位 `more-open-help`（`属性 · 基本功 · 打坐 · 加力 · 战斗速查`，保持 `menuCount=4` 与 `17px` 零纵滚）；新增 [v108-prominent-wuxia-guide.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx)（`3/3`）。

### 1.2 Wave 2：手动实战潜能激励与前期悬赏潜能对齐（`20261231_v108_engine_active_pot_incentive`，已封存）

严格收敛于白名单 5 份文件（[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts)、[v108-active-pot-incentive.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v108-active-pot-incentive.test.ts)、[v104-combat-growth-and-skill-clarity.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts)、[VersionUpdateBar.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/VersionUpdateBar.tsx)）：

1. **单一出口动态战斗潜能（防双发 + 防送死）**：`computeCombatGrowthSettlement` 在 180 虚拟秒熟悉衰减（`0.55×`）与 Lv1 单合送死封顶（`exp <= 6 / pot <= 3`）后统一核算 `potGain`：`none / expGain <= 0 => 0`，`duel_win => max(pot_reward, round(expGain * 0.65))`，`spar` 及 `duel` 非胜档 `=> round(expGain * 0.45)`；由 `applyCombatGrowthInPlace` 单一出口累加并彻底移除 `grantDuelRewardsInPlace` 原 `pot_reward` 累加与文案；战报 `potGain > 0` 附 ` · 潜能 +N`，切磋保持 `0` 银两 / `0` 掉落；经 540 组 `(P,E)` 单调性矩阵 + 270 组跨模式严格不等式及高/低/0 `pot_reward` 三路径验证；
2. **前期悬赏潜能平滑对齐**：`bounty.ts` `rewardPot` 新增前期一次项 `+ 18 * tierLv`（`rewardGold <= 15,000` 与 `rewardExp` 不变），全分段 `Lv 10..240` 实跑对账如下：

| Lv | r | 23h 挂机（经验 / 潜能） | 1h 切磋 40 场（经验h / 潜能h） | 1h 决斗 30 场（经验h / 潜能h） | 1h 悬赏 18 单（经验h / 潜能h） | 悬赏潜能较旧版变化 |
|---:|---:|---:|---:|---:|---:|---:|
| Lv 10 | 1 | 16,767 / 29,049 | 2.85h / 0.73h | 3.91h / 1.47h | 6.29h / 5.18h | +98.4% |
| Lv 30 | 6 | 72,197 / 105,524 | 3.20h / 0.99h | 4.36h / 1.94h | 6.85h / 5.68h | +64.1% |
| Lv 60 | 12 | 214,452 / 286,212 | 4.48h / 1.51h | 6.11h / 2.97h | 9.46h / 6.91h | +31.3% |
| Lv 100 | 20 | 548,481 / 680,570 | 5.59h / 2.03h | 7.62h / 3.99h | 12.47h / 8.66h | +16.5% |
| Lv 150 | 30 | 1,304,813 / 1,525,130 | 6.22h / 2.39h | 8.48h / 4.71h | 14.05h / 9.65h | +9.4% |
| Lv 200 | 40 | 2,486,875 / 2,787,117 | 6.68h / 2.68h | 9.12h / 5.29h | 15.32h / 10.57h | +6.2% |
| Lv 240 | 48 | 3,707,991 / 4,049,196 | 7.14h / 2.94h | 9.74h / 5.80h | 16.50h / 11.47h | +4.6% |

### 1.3 Wave 2.5：战斗界面视觉主次重构（`20261231_v108_combat_status_hierarchy`，已封存）

严格收敛于 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx)、[PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx)、[TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx)、[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css) 与前端测试：

- `[我]`/`[敌]` 双阵营卡升格视觉主体（`20×20` 纯文字印章、`18px` 大号气血数值与百分比、`10px` 绿/琥珀/朱红三色粗血条含丝血 `1%` 保底、`6px` 己方内力条、去冗余 `(加力N)`、敌名旁轻贴境界、独立行高对比状态药丸如 `停手 N合 · 无法出招` / `定身 N合 · 暂难反击` / `气血危急` / `内伤(满N)`）；
- 战报卷轴降格为 `13px / 1.48` 柔色 `--ink2` 紧凑注脚（`2px` 敌我彩边、扣血高亮、原子词组防孤立数字换行，同时保留 `.is-combat .i-pc` 战后饶杀二选一 `14px` 按钮），复用既有语义变量天然兼容 `paper / night / terminal` 三主题；`360×780 @ 2x` 三态真机实测占屏比如下：

| 战斗实态场景 | 顶栏 `.cb-bar` | 状态双卡 `.vs-box`（含顶栏 `.sth`） | 紧凑战报实占（容器 `.sst`） | 底栏 `.cdk` | 横向 / 图形 |
|---|---:|---:|---:|---:|---|
| 1. 常规对攻（`v108-4`） | `36px (4.6%)` | `212px (27.2%)`（`249px / 31.9%`） | `203px (26.0%)`（`374px / 47.9%`） | `157px (20.1%)` | `scrollWidth=360`, `0` 图形 |
| 2. 重创停手定身（`v108-5`） | `36px (4.6%)` | `239px (30.6%)`（`276px / 35.4%`） | `165px (21.2%)`（`347px / 44.5%`） | `157px (20.1%)` | `scrollWidth=360`, `0` 图形 |
| 3. 残血危急多态（`v108-6`） | `36px (4.6%)` | `291px (37.3%)`（`328px / 42.1%`） | `171px (21.9%)`（`295px / 37.8%`） | `157px (20.1%)` | `scrollWidth=360`, `0` 图形 |

### 1.4 Wave 3：升版 `1.0.8`、变更日志与发布冻结（`20261231_v108_release_and_verify`）

- 5 份 `package.json` 同步升版为 `"1.0.8"`：[package.json](file:///D:/projects/wuxia-mud/package.json)、[packages/content-schema/package.json](file:///D:/projects/wuxia-mud/packages/content-schema/package.json)、[packages/engine/package.json](file:///D:/projects/wuxia-mud/packages/engine/package.json)、[apps/cli-runner/package.json](file:///D:/projects/wuxia-mud/apps/cli-runner/package.json)、[apps/mobile-web/package.json](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json)；
- [packages/engine/src/save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)：`ENGINE_VERSION` 升至 `'1.0.8'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变；同步更新 3 处引擎测试断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts)）；
- [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)：新增 `## [1.0.8] - 2026-12-31` 完整覆盖三大交付，UTF-8 无 BOM + LF + 0 Emoji。

---

## 二、Wave 1 / 2 / 2.5 双模型独立并发 CR 闭环矩阵（6/6 首轮 PASS）

| 阶段 / `/ws` 任务 | 审查角色 | 报告产物 | 终审轮次与裁决 | 闭环与封存状态 |
| :--- | :--- | :--- | :---: | :--- |
| Wave 1：`20261231_v108_prominent_wuxia_guide` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.8/cr-domain-wave1.md)（`#774`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=1`（非阻断） |
| Wave 1：`20261231_v108_prominent_wuxia_guide` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.8/cr-engineering-wave1.md)（`#775`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=0`（已封存 `53/53`） |
| Wave 2：`20261231_v108_engine_active_pot_incentive` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.8/cr-domain-wave2.md)（`#786`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=0` |
| Wave 2：`20261231_v108_engine_active_pot_incentive` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.8/cr-engineering-wave2.md)（`#787`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=0`（已封存 `54/54`） |
| Wave 2.5：`20261231_v108_combat_status_hierarchy` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave25.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.8/cr-domain-wave25.md)（`#795`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=1`（3 图目检 PASS） |
| Wave 2.5：`20261231_v108_combat_status_hierarchy` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave25.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.8/cr-engineering-wave25.md)（`#797`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=0`（已封存 `55/55`） |

---

## 三、`v1.0.8` 升版后 WSL 11 项全量发布门禁一手实测记录

全部 11 项门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`）在最终 `v1.0.8` 工作树上逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| 2 | `wsl-pnpm.sh lint` & `wsl-pnpm.sh -r lint` | 根 `eslint .` 与 `4/4` 包均 0 errors、0 warnings | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`45/45` 测试文件、`261/261` 用例全绿**：`content-schema` `5/30`、`engine` `19/132`（含 `v108-active-pot-incentive.test.ts` `4/4`）、`cli-runner` `3/7`、`mobile-web` `18/92`（含 `v108-prominent-wuxia-guide.test.tsx` `3/3`） | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：`rhoHeavy=0.591, rhoLight=0.467, buffedPdef=187 <= 314.6, meanInj/fullHp=2.39%`；`medianDPS=355.3`；归墟双 Boss 各 28 场 `100% (minSect=100%) / 12.9合 & 12.7合`；总计 **`514` 场、`draws=0 (0.00%)`、`anomalies=0`**；读书识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `154` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `95` 份源码/内容文件，**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` | Vite `6.4.6` 生产构建完成（`54` modules，`4.50s`），产出 `dist-pwa/assets/index-BTn-Gjf-.js`（raw `522,833 B`）、`index-CV_5ryib.css`（raw `17,296 B`）、`content/wuxia-world.03c907aa8279.json`（raw `466,112 B`）、Workbox `sw.js`（`6` 条预缓存，`983.86 KiB`），时间戳 `2026-12-31 22:45:48 +0800` | PASS |
| 8 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` | Capacitor 无 SW 构建完成（`4.47s`），产出共 `5` 份文件 | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 184,294 B < 184,320 B`**（`index-BTn-Gjf-.js = 180,175 B` + `index-CV_5ryib.css = 4,119 B`，低于 `180 KiB` 硬上限 **`26 B`**，等长升版增量 `0 B`）、`world_gzip9 = 104,735 B <= 262,144 B`（`wuxia-world.03c907aa8279.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 183,209 B`（JS `179,083 B` + CSS `4,126 B`，余量 **`+1,111 B`**）、`world = 103,832 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 10 | 产物体内 `"1.0.8"` 版本号核查 | `dist-pwa/assets/index-BTn-Gjf-.js` 与 `dist-cap/assets/index-BTn-Gjf-.js` 均实核包含 **`"1.0.8"` × 2**（`__APP_VERSION__` 与 `ENGINE_VERSION`）、**`"1.0.7"` × 0** | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`startBtnBottom=448`、`explore17`（`headerHeight=61, tabCount=5, entitySingleRow=true, hasZeroFpNoise=false`）、`moreTop17`（`zeroVerticalScroll=true, menuCount=4`）、`help21.cardCount=6`、`combatDeck21`（`headerHeight=218, selfWidth=enemyWidth=336, hpBarHeight=10, stageIsCombat=true, stageFontPx="13px", minHeight=44, row1SingleLine=true, row2SingleLine=true`）、`triggerLayout21`（`top=424, bottom=468`）、全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |

---

## 四、版本一致性、旧档兼容、6 张真机实拍截图索引与静态卫生核查

1. **版本单一真源与锁文件零漂移**：5 份 `package.json` = `"1.0.8"`、`save.ts` `ENGINE_VERSION = '1.0.8'`、产物体内 `"1.0.8"` × 2（`"1.0.7"` = `0`）；`git diff -- pnpm-lock.yaml` 与 `git diff -- content` 均为空（`0` 改动）。
2. **`SaveEnvelope v1` 与 4 槽旧档 100% 向后兼容（`0.1.2 ~ 1.0.7`）**：`CURRENT_SAVE_SCHEMA_VERSION` 维持 `1`，`CombatGrowthSettlement.potGain` 为纯内存结算值零侵入存档结构，`WXM1` 与 `content/**` 零变更。
3. **6 张 `360×780 @ 2x` 终版真机实拍截图索引（均经双模型高分目检 PASS）**：
   - [v108-1-prominent-guide-entries.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v108-screenshots/v108-1-prominent-guide-entries.png)（探索底栏 `[指南]` 与 `休整` 并排醒目零拥挤）
   - [v108-2-wuxia-guide-attributes-skills.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v108-screenshots/v108-2-wuxia-guide-attributes-skills.png)（6 卡口诀《玩法指南》属性与基本功板块）
   - [v108-3-wuxia-guide-meditate-fpplus.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v108-screenshots/v108-3-wuxia-guide-meditate-fpplus.png)（6 卡口诀《玩法指南》打坐/加力/战斗/挂机板块）
   - [v108-4-combat-versus-clarity.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v108-screenshots/v108-4-combat-versus-clarity.png)（常规对攻：`[我]`/`[敌]` `10px` 血条 + `6px` 内力条主体 + `13px` 紧凑战报）
   - [v108-5-combat-stun-debuff.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v108-screenshots/v108-5-combat-stun-debuff.png)（重创停手定身：`47%` 琥珀血条 + 独立行朱红实底 `停手 2合 · 无法出招`）
   - [v108-6-combat-crit-multistatus.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v108-screenshots/v108-6-combat-crit-multistatus.png)（残血危急 + 内伤 + 双方 7 枚状态药丸工整折行零溢出）
4. **编码卫生与 `/ws` 盘面**：Wave 3 全部 `11` 份变更/新增文件均为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji**；`/ws` 当前盘面为 `55/55 Sealed (0444)` + `1` Active（`20261231_v108_release_and_verify`），`ws.py doctor` `0 errors, 0 warnings`。

---

## 五、发布就绪清单与待签收动作

- [x] Wave 1、Wave 2 与 Wave 2.5 双模型独立 CR `6/6` 首轮 `SIGN-OFF: PASS` 并封存（`55/55 Sealed 0444`）
- [x] Wave 3 全仓升版 `1.0.8`、`pnpm-lock.yaml` 与 `content/**` 0 改动、`SaveEnvelope v1` 旧档兼容、`CHANGELOG.md` 完整覆盖三大交付
- [x] WSL 全部 11 项发布门禁一次实跑全绿（`45/45` 文件 `261/261` 单测、`514` 场平衡、`code_gzip9 = 184,294 B < 184,320 B`、`6/6` SRI、`dist-pwa/dist-cap` 含 `"1.0.8"` × 2、`VIEWPORT_SMOKE_OK`）
- [ ] **待签收（下一步）**：移交 `@pm-checker` 与 `@cr-domain-v2` 开展 Wave 3 独立并发发布终审；双双签发 `SIGN-OFF: PASS` 并经 `@coordinator` 授权后，再封存 Wave 3（达成 `56/56 Sealed 0444`）、洁净提交、快进合入 `main`、打标 `v1.0.8`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages。
