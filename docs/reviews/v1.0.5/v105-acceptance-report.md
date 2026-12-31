# 《武侠文字坛（wuxia-mud）》`v1.0.5` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20261231_v105_release_and_verify`（发布封版与验收汇总：`release-v101-mgr`）
> **工作分支**：`feat/v1.0.5-exp-pacing-and-combat-ui`（基线 `main` / `origin/main`：`8cdedf9` / `v1.0.4`；当前为发布前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（Wave 1 与 Wave 2 双高阶模型 **4 份独立 CR 全部首轮 `SIGN-OFF: PASS`**，残余 `P0 = 0, P1 = 0`，已封存达成 **`46/46` Sealed `0444`**；Wave 3 完成全仓升版 `1.0.5`、`CHANGELOG.md` 更新与 WSL 11 项全量发布门禁一次全绿）

---

## 一、`v1.0.5` Wave 1 / Wave 2 / Wave 3 核心交付改动汇总

### 1.1 Wave 1：原版英雄坛骨架不变、全渠道资源提档与绝招只读 VM（`20261231_v105_engine_exp_pacing_and_specials_vm`，已封存）

全部修改严格收敛于白名单内 `11` 个文件（`5` 引擎源码 + `3` 引擎单测 + `3` 前端挂机速率单测常量，`content/**`、`packages/content-schema/**`、`apps/mobile-web/src/**`、`package.json` 严格 `0` 改动，原版 `floor(lv^3/10)` 门槛与 514 场平衡零漂移）：

1. **挂机三次方提档（W1-1，[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts)）**：`computeIdleRates` 引入平滑 `r^3` 项贴合原版 `lv^3/10` 门槛（`r=0, int=20, fast` 实测 `[922, 492, 36]`，`归元吐纳功 Lv5` `[1073, 572, 36]`；`r=49, 2.15×` 10 年 `MAX_SAFE_IDLE_SEC` 安全整数余量 `>150×`，银两严格隔离 `M_idle`）。
2. **严格单调五档战斗成长与反套利护栏（W1-2，[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)）**：
   - `peerDuelExp(T) = round(55 + 0.38*T^2 + 0.0022*T^3)`，静态 `csExpReward > 0` 取 `max(round(csExpReward*2.5), peerDuelExp(eRef))`（悬赏目标战中 `0.40×`）；`spar_win` 提至 `0.55×`，180 虚拟秒同人物熟招衰减放宽至温和 `0.55×` 经验 / `0.60×` 熟练；
   - 完整落地 `Patch M1~M3`：新增 `glancing` 擦伤桥接档并计入敌格挡余伤（`chipDamage > 1` 计入 `chipDamage - 1`，1 点保底不计），非胜局统一锚定 `baseRef = Math.min(P, E) * stomp`，显式单调钳制 **`0 <= effort <= glancing <= penetrated < modeWinExp`**（经 `540` 组 `(P, E)` 矩阵验真恒成立），1 级 1 合送死封顶 `<= 6`，0 行动或 `< 2` 合未破防撤退严格 `0` 收益；用户实玩场景（`exp=2311` 战周教头 5 合未破防）彻底根治 `+1` 吝啬感；
   - 招式熟练系数 `1.6 -> 2.4`，`effort` 上限 `max(4, min(20, floor(threshold * 0.08)))`，统一 `addForceUseWeight` 在动用非基本内功心法耗内/吸气时同步给 `basic_force` `+1` 权重；文案精准区分 `过招擦伤未透甲，交手有所得` 与 `未能破开护体，过招亦有体悟`。
3. **官府悬赏三次方奖励（W1-3，[bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts)）**：`rewardExp / rewardPot` 按 `tierLv = max(10, cbrt(10 * max(100, scaledExp)))` 三次方缩放，`BOUNTY_GOLD_CAP = 15,000` 与 PRNG 序列不动，全段位维持「挂机 < 连续切磋 < 同级决斗 < 悬赏」经济阶梯。
4. **绝招只读 VM 扩展与专项单测（W1-4 / W1-5，[protocol-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)）**：`CombatTextDeckVM.specials[i]` 补充 `skillName / desc / unlockLevel / cooldownRounds / cooldownLeft`，`SkillTextItem` 补充可选 `actives`（复用全库 26 招原味 `desc`，0 YAML 改动，0 额外 PRNG）；新增 [v105-exp-pacing-and-specials-vm.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v105-exp-pacing-and-specials-vm.test.ts)（`6/6` 用例全绿）。

### 1.2 Wave 2：平铺带「绝」标签绝招带、战中「说明」抽屉与武学绝招归属（`20261231_v105_web_flat_specials_and_combat_help`，已封存）

全部修改严格收敛于 `apps/mobile-web/{src,tests}/**`（`18` 文件，既有 `17` 文件净减 `-200` LOC + 新增 `321` 行 [v105-flat-specials-and-combat-help.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx)）：

1. **战斗绝招全面平铺 + `绝` 标签（W2-1）**：[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx)、[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css) 物理删除旧 `combat_specials` 折叠抽屉、`singleSpecial` 补丁及旧按钮；在 `combat-deck-row-1` 上方直接渲染平铺网格 `combat-specials-row`（0 招占 0px，1 招单列满宽 `.is-single`，2~5 招 2 列等宽 `>= 44px`），左侧纯文字 `绝` 印章标签 + 招名，右侧紧凑耗内/免合/停合或冷却/需等级/缺内/已缴械/定身中等状态；`onContextMenu` 同时挂载于按钮与网格容器，确保含禁用按钮在内的桌面右键/手机长按均稳定唤起 `combat_help`。
2. **战斗顶栏极简「说明」抽屉（W2-2）**：[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx) 在 `.header-combat-controls` 新增 `combat-help-btn`（收紧按钮确保 `.combat-ctrl-bar` 维持 `40px`、战斗顶栏 `92px`、`21px` 单行零折行），打开自动暂停自动托管且与回放/药囊/换招及出招严格互斥；`combat-help-drawer` 关闭态占 0px，展开仅按当前战局呈现「本战绝招（原生 `sp.desc`）」「本战可见操作」「当前生效状态」。
3. **武学门派卡自带绝招归属与包体瘦身（W2-3 / W2-4）**：[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx) 在门派武功卡片新增 `skill-actives-line-${sk.skillId}`（`绝招：…（耗N内/N级解锁 · 装配即上场）`）；借物理删抽屉与共享控件/状态元数据瘦身，将 `code_gzip9` 较 Wave 1 实减 `39 B` 至 **`183,177 B <= 183,200 B < 184,320 B`**。

### 1.3 Wave 3：升版 `1.0.5`、变更日志与发布冻结（`20261231_v105_release_and_verify`）

严格在 Wave 3 授权作用域内完成以下修改（`pnpm-lock.yaml`、`content/**` 与既有封存文件 `0` 越界改动）：

- 5 份 `package.json` 同步由 `"1.0.4"` 升版为 `"1.0.5"`：[package.json](file:///D:/projects/wuxia-mud/package.json)、[packages/content-schema/package.json](file:///D:/projects/wuxia-mud/packages/content-schema/package.json)、[packages/engine/package.json](file:///D:/projects/wuxia-mud/packages/engine/package.json)、[apps/cli-runner/package.json](file:///D:/projects/wuxia-mud/apps/cli-runner/package.json)、[apps/mobile-web/package.json](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json)；
- [packages/engine/src/save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)：`ENGINE_VERSION` 升至 `'1.0.5'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变；同步更新 3 处引擎测试断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts)）；
- [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)：新增 `## [1.0.5] - 2026-12-31` 变更记录，UTF-8 无 BOM + LF + 0 Emoji。

---

## 二、Wave 1–2 双模型独立并发 CR 闭环矩阵（4/4 首轮 PASS）

| 阶段 / `/ws` 任务 | 审查角色 | 报告产物 | 终审轮次与裁决 | 闭环与封存状态 |
| :--- | :--- | :--- | :---: | :--- |
| Wave 1：`20261231_v105_engine_exp_pacing_and_specials_vm` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.5/cr-domain-wave1.md)（`#688`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=1`（非阻断） |
| Wave 1：`20261231_v105_engine_exp_pacing_and_specials_vm` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.5/cr-engineering-wave1.md)（`#689`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=2`（已封存 `45/45`） |
| Wave 2：`20261231_v105_web_flat_specials_and_combat_help` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.5/cr-domain-wave2.md)（`#697`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=2`（4 图目检 PASS） |
| Wave 2：`20261231_v105_web_flat_specials_and_combat_help` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.5/cr-engineering-wave2.md)（`#698`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=0`（已封存 `46/46`） |

---

## 三、`v1.0.5` 升版后 WSL 11 项全量发布门禁一手实测记录

全部 11 项门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`）在最终 `v1.0.5` 工作树上逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| 2 | `wsl-pnpm.sh lint` & `wsl-pnpm.sh -r lint` | 根 `eslint .` 与 `4/4` 包均 0 errors、0 warnings | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`40/40` 测试文件、`239/239` 用例全绿**：`content-schema` `5/30`、`engine` `17/124`（含 `v105-exp-pacing-and-specials-vm.test.ts` `6/6`）、`cli-runner` `3/7`、`mobile-web` `15/78`（含 `v105-flat-specials-and-combat-help.test.tsx` `3/3`） | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：`rhoHeavy=0.591, rhoLight=0.467, buffedPdef=187 <= 314.6, meanInj/fullHp=2.39%`；`medianDPS=355.3`；归墟双 Boss 各 28 场 `100% (minSect=100%) / 12.9合 & 12.7合`；总计 **`514` 场、`draws=0 (0.00%)`、`anomalies=0`**；读书识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `148` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `94` 份源码/内容文件，**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` | Vite `6.4.6` 生产构建完成（`4.41s`），产出 `dist-pwa/assets/index-QzXx6ln6.js`（raw `535,797 B`）、`index-TM4VIKcV.css`（raw `18,777 B`）、`content/wuxia-world.03c907aa8279.json`（raw `466,112 B`）、Workbox `sw.js`（`6` 条预缓存，`997.97 KiB`），时间戳 `2026-12-31 10:36:15 +0800` | PASS |
| 8 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` | Capacitor 无 SW 构建完成（`7.81s`），产出共 `5` 份文件 | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 183,177 B <= 183,200 B < 184,320 B`**（`index-QzXx6ln6.js = 178,970 B` + `index-TM4VIKcV.css = 4,207 B`，低于 `183,200 B` 护栏 `23 B`、低于 `180 KiB` 硬上限 **`1,143 B`**，较 Wave 1 实减 **`39 B`**）、`world_gzip9 = 104,735 B <= 262,144 B`（`wuxia-world.03c907aa8279.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 182,302 B`（JS `178,074 B` + CSS `4,228 B`，余量 **`+2,018 B`**）、`world = 103,832 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 10 | 产物体内 `"1.0.5"` 版本号核查 | `dist-pwa/assets/index-QzXx6ln6.js` 与 `dist-cap/assets/index-QzXx6ln6.js` 均实核包含 **`"1.0.5"` × 2**（`__APP_VERSION__` 与 `ENGINE_VERSION`）、**`"1.0.4"` × 0** | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`headerHeight=61`、`tabCount=5`、`hasLiveBar=true`、`compassWest17.centerText="· 安平镇西街 ·"`、`learnDrawer17`（`dockHidden=true, stageHeightWithDrawer=263, hasSegmentedGran=true`）、`moreTop17`（`zeroVerticalScroll=true, menuCount=4, hasAdvToggle=false`）、`settings21`（`headerFontPx="14px", sheetFontPx="21px"`）、`help21.cardCount=3`、`combatDeck21`（`headerHeight=92, selfWidth=332, enemyWidth=332, minHeight=44, row1SingleLine=true, row2SingleLine=true, hasAutoBtn=true`）、`17px/21px` 全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |

---

## 四、版本一致性、旧档兼容、实拍截图与静态卫生核查

1. **版本单一真源与锁文件零漂移**：5 份 `package.json` = `"1.0.5"`、`save.ts` `ENGINE_VERSION = '1.0.5'`、产物体内 `"1.0.5"` 双双对齐（`"1.0.4"` = `0`）；`git diff -- pnpm-lock.yaml` 与 `git diff -- content` 均为空（`0` 改动，保障 Ubuntu CI `--frozen-lockfile` 零阻断）。
2. **`SaveEnvelope v1` 100% 向后兼容（`0.1.2 ~ 1.0.4`）**：`CURRENT_SAVE_SCHEMA_VERSION` 维持 `1`，`v1.0.5` 未新增任何持久存档必填字段，`CombatTextDeckVM.specials` 与 `SkillTextItem.actives` 均为纯只读派生字段，`content/**` 全量 0 改动（`wuxia-world.03c907aa8279.json` 与 `anping-demo` 零变化），老存档零损续游。
3. **4 张 `360×780 @ 2x` 终版真机实拍截图（已由 Wave 2 双模型高分目检 PASS）**：
   - [v105-1-combat-flat-specials.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v105-screenshots/v105-1-combat-flat-specials.png)（双绝招直接 2 列平铺 + 纯文字 `绝` 印章标签 + 顶栏 `说明` 单行不挤）
   - [v105-2-combat-multi-specials.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v105-screenshots/v105-2-combat-multi-specials.png)（4 绝招极限配招 2×2 整齐平铺，含可用 / `内需68` / `冷5合` / `42内·免` 态）
   - [v105-3-combat-help-drawer.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v105-screenshots/v105-3-combat-help-drawer.png)（战中 `说明` 抽屉直出引擎原生 `sp.desc` 与当前战局实际按钮说明）
   - [v105-4-skills-actives-and-exp.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v105-screenshots/v105-4-skills-actives-and-exp.png)（武学页门派卡 1 行直显 `绝招：…（装配即上场）`）
4. **编码卫生与 `/ws` 盘面**：Wave 3 全部 `11` 份变更/新增文件（5× `package.json`、`save.ts`、3× 引擎测试、`CHANGELOG.md`、本验收报告）均为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji**；`/ws` 当前盘面为 `46/46 Sealed (0444)` + `1` Active（`20261231_v105_release_and_verify`），`ws.py doctor` `0 errors, 0 warnings`。

---

## 五、发布就绪清单与待签收动作

- [x] Wave 1 与 Wave 2 双模型独立 CR 全部首轮 `SIGN-OFF: PASS` 并封存（`46/46 Sealed 0444`）
- [x] Wave 3 全仓升版 `1.0.5`、`pnpm-lock.yaml` 与 `content/**` 0 改动、`SaveEnvelope v1` 旧档兼容、`CHANGELOG.md` 更新
- [x] WSL 全部 11 项发布门禁一次实跑全绿（`40/40` 文件 `239/239` 单测、`514` 场平衡、`code_gzip9 = 183,177 B <= 183,200 B`、`6/6` SRI、`dist-pwa/dist-cap` 含 `"1.0.5"`、`VIEWPORT_SMOKE_OK`）
- [ ] **待签收（下一步）**：移交 `@pm-checker` 与 `@cr-domain-v2` 开展 Wave 3 独立并发发布终审；双双签发 `SIGN-OFF: PASS` 并经 `@coordinator` 授权后，再封存 Wave 3（达成 `47/47 Sealed 0444`）、洁净提交、快进合入 `main`、打标 `v1.0.5`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages。
