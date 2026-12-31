# 《武侠文字坛（wuxia-mud）》`v1.0.9` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20270101_v109_release_and_verify`（发布封版、永久交接文档刷新与验收汇总：`release-v101-mgr`）
> **工作分支**：`feat/v1.0.9-sect-graduation`（基线 `main` / `origin/main`：`377a08a` / `v1.0.8`；当前为发布前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（Wave 1 双高阶模型 **2/2 独立 CR 全部首轮 `SIGN-OFF: PASS`**，残余 `P0 = 0, P1 = 0, P2 = 0`，已封存达成 **`57/57` Sealed `0444`**；Wave 2 完成全仓升版 `1.0.9`、`CHANGELOG.md`、三大永久交接文档刷新与 WSL 全量发布门禁一次全绿）

---

## 一、`v1.0.9` 核心交付与 Wave 1 / Wave 2 汇总

### 1.1 Wave 1：青出于蓝·切磋胜师出师、同派升师与跨派改投（`20261231_v109_sect_graduation_and_transfer`，已封存）

严格落实规格书 [v109-sect-graduation-and-transfer-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v109-sect-graduation-and-transfer-spec.md)，达成「门派流派自由演进 + 反作弊闭环 + 跨派平衡 + 包体逆势瘦身」四重目标：

1. **零 Schema 变更出师状态机与历史胜场反作弊（[effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts)、[combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)、[conditions.ts](file:///D:/projects/wuxia-mud/packages/engine/src/conditions.ts)）**：
   - `effects.ts` `join_sect` 换师时立即 `delete state.flags['flag_grad_cur']`，杜绝拜前历史胜场免战自动出师；新开档保持 `state.flags = {}`；
   - `combat.ts` `markTeacherGraduatedInPlace` 统一挂钩 `spar_win` 与非致死 `duel_win`（全仓 19 师父均为 `killable: false`），仅当 `state.player.teacherId === npc.id && !state.flags['flag_grad_cur']` 时幂等置位并一次性追加白话印证 `【出师印证】已（切磋）胜过师尊【<师名>】出师，可升拜高师或改投他派！`；
   - `conditions.ts` `explainConditions` 将未满足的 `flag_grad_cur` 格式化为大白话 `需先切磋胜过现任师父【<师名>】出师`，零内部键名泄漏。
2. **全 19 位师父三阶门槛、跨派防跳级、老弟子回头重拜与技能上限扩容（[bundles.yaml](file:///D:/projects/wuxia-mud/content/bundles.yaml)、[pack2_sects/dialogues.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/dialogues.yaml)、[pack2_sects/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/patches.yaml)、[pack3_jianghu_finale/dialogues_sects.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/dialogues_sects.yaml)）**：
   - 6 位 1 阶师父提供 `join_*`（`teacher == 'none'`，同步放行无门派与未拜师的逍遥散人）与 `transfer_*`（`teacher != 'none' && sect != sect_X` + `flag_grad_cur == true`），严格保留八卦门限男、花间阁限女门规；
   - 7 位 2 阶长老与 6 位 3 阶掌门采用 `visibility: teacher != self && (sect == sect_X || flag_p*_trial_done == true)`：因 6 处试炼结单分支均锁定本派校验，严防从未入过该派的外人跨派跳级，同时允许已过本派试炼的回流老弟子在出师后直接重拜原高师；花间阁二阶平转通畅；转派后保留全部已学旧派武学且旧师自动停授（严守 `L2A_TEACHER_SOFTLOCK`）；
   - 通过 `content/bundles.yaml` 仅对 `wuxia-world` 将 `balance_overrides.character.max_learned_skills` 升至 `50`（覆盖全仓 49 门武学），保留 `content/core/balance.yaml` 为 `20`，使 `packages/content-schema/dist/anping-demo.bundle.json` 保持字节级冻结（`SHA-256 = BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`）。
3. **散人秘籍与指南文案同步 + 引擎纯等价去重瘦身（[VersionUpdateBar.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/VersionUpdateBar.tsx)、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx)、[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts)、[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)）**：
   - 5 本秘籍均注明 `（日后仍可拜入六派）` 并清零全部旧锁词；同步《玩法指南》门派说明与行囊首次研读确认文案；
   - 对 `conditions.ts`（`readStatValue` 27 分支收敛）、`cultivation.ts`、`save.ts`、`combat.ts` 实施纯等价辅助抽取（零行为漂移、零 PRNG 扰动），在新增完整出师转派系统后令前端 `code_gzip9` 较 `v1.0.8`（`184,294 B`）逆势净降 **`154 B`** 至 **`184,140 B`**（余量 `+180 B`）。
4. **专项回归单测与 `Gate-M5E` 跨派满配宗师 96 场平衡验证（[v109-sect-graduation-and-transfer.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v109-sect-graduation-and-transfer.test.ts)、[check-balance.mjs](file:///D:/projects/wuxia-mud/scripts/check-balance.mjs)）**：
   - 新增 5 组引擎集成单测，覆盖拜前胜师反作弊、胜师出师升拜、跨派改投旧武学保留/旧师停授/回头重拜、散人读秘籍后直入六派，以及 `v1.0.8` / `v0.1.2` 旧档加载与 `WXM1` 往返；
   - `Gate-M5E` 实测 2 套跨派满配宗师共 96 场回归局：
     - 宗师 A（寒梅六剑 + 赤莲侠义录 + 嗜血劲 + 两仪内功）：vs 6 大掌门 `winRate=94%, avgRounds=7.3`（36 场）；vs 黑衣剑尊 `100%, 13.3合`（6 场）；vs 明心禅师 `100%, 14.8合`（6 场）；
     - 宗师 B（八卦开山刀 + 赤莲侠义录 + 嗜血劲 + 赤莲护元功）：vs 6 大掌门 `winRate=100%, avgRounds=7.3`（36 场）；vs 黑衣剑尊 `100%, 14.0合`（6 场）；vs 明心禅师 `100%, 11.2合`（6 场）。

### 1.2 Wave 2：升版 `1.0.9`、`CHANGELOG.md`、永久交接文档刷新与发布冻结（`20270101_v109_release_and_verify`）

- 5 份 `package.json` 同步升版为 `"1.0.9"`：[package.json](file:///D:/projects/wuxia-mud/package.json)、[packages/content-schema/package.json](file:///D:/projects/wuxia-mud/packages/content-schema/package.json)、[packages/engine/package.json](file:///D:/projects/wuxia-mud/packages/engine/package.json)、[apps/cli-runner/package.json](file:///D:/projects/wuxia-mud/apps/cli-runner/package.json)、[apps/mobile-web/package.json](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json)；
- [packages/engine/src/save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)：`ENGINE_VERSION` 升至 `'1.0.9'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变；同步更新 3 处引擎单测断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts)）；
- [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)：新增 `## [1.0.9] - 2027-01-01` 完整覆盖出师转派、技能上限、跨派平衡与包体瘦身；
- 三大永久交接文档同步刷新至 `v1.0.9` 终态基线：[README.md](file:///D:/projects/wuxia-mud/README.md)、[docs/DEVELOPMENT.md](file:///D:/projects/wuxia-mud/docs/DEVELOPMENT.md)、[docs/plans/v109-sect-graduation-and-transfer-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v109-sect-graduation-and-transfer-spec.md)（标注 `已实装交付` 并记录 `max_learned_skills: 50` 落于 `content/bundles.yaml` 隔离 `anping-demo`）。

---

## 二、Wave 1 双模型独立并发 CR 闭环矩阵（2/2 首轮 PASS）

| 阶段 / `/ws` 任务 | 审查角色 | 报告产物 | 终审轮次与裁决 | 闭环与封存状态 |
| :--- | :--- | :--- | :---: | :--- |
| Wave 1：`20261231_v109_sect_graduation_and_transfer` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.9/cr-domain-wave1.md)（`#819`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=0` |
| Wave 1：`20261231_v109_sect_graduation_and_transfer` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.9/cr-engineering-wave1.md)（`#820`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=0`（已封存 `57/57`） |

---

## 三、`v1.0.9` 升版后 WSL 全量发布门禁一手实测记录

全部门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`）在最终 `v1.0.9` 工作树上逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 0 | `wsl-pnpm.sh content:lint` | **`[CONTENT-LINT-OK]`**：`anping-demo`（`3/2/8/6/2`, `hash=9a356704a90a`）与 `wuxia-world`（`44/59/49/82/59`, `hash=8c4a70861c3b`）L1 + L2a 全过 | PASS |
| 1 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| 2 | `wsl-pnpm.sh lint` & `wsl-pnpm.sh -r lint` | 根 `eslint .` 与 `4/4` 包均 0 errors、0 warnings | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`46/46` 测试文件、`266/266` 用例全绿**：`content-schema` `5/30`、`engine` `20/137`（含 `v109-sect-graduation-and-transfer.test.ts` `5/5`）、`cli-runner` `3/7`、`mobile-web` `18/92` | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：`rhoHeavy=0.591, rhoLight=0.467, buffedPdef=187 <= 314.6, meanInj/fullHp=2.39%`；`medianDPS=355.3`；归墟双 Boss 各 28 场 `100% (minSect=100%) / 12.9合 & 12.7合`；新增 `Gate-M5E` 跨派满配宗师 96 场全绿；总计 **`610` 场、`draws=0 (0.00%)`、`anomalies=0`**；读书识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `155` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `95` 份源码/内容文件，**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` | Vite `6.4.6` 生产构建完成（`54` modules，`4.46s`），产出 `dist-pwa/assets/index-mnrzDSvE.js`（raw `518,959 B`）、`index-CV_5ryib.css`（raw `17,296 B`）、`content/wuxia-world.5cd575825fe6.json`（raw `474,245 B`）、Workbox `sw.js`（`6` 条预缓存，`988.02 KiB`），时间戳 `2027-01-01 00:29:31 +0800` | PASS |
| 8 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` | Capacitor 无 SW 构建完成（`4.41s`），产出共 `5` 份文件 | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 184,140 B < 184,320 B`**（`index-mnrzDSvE.js = 180,021 B` + `index-CV_5ryib.css = 4,119 B`，低于 `180 KiB` 硬上限 **`180 B`**，较 `v1.0.8` 净降 **`154 B`**）、`world_gzip9 = 104,922 B <= 262,144 B`（`wuxia-world.5cd575825fe6.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 182,998 B`（JS `178,872 B` + CSS `4,126 B`，余量 **`+1,322 B`**）、`world = 104,022 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 10 | 产物体内 `"1.0.9"` 版本号核查 | `dist-pwa/assets/index-mnrzDSvE.js` 与 `dist-cap/assets/index-mnrzDSvE.js` 均实核包含 **`"1.0.9"` × 2**（`__APP_VERSION__` 与 `ENGINE_VERSION`）、**`"1.0.8"` × 0** | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`learnDrawer17.potLineText = "向师父学武（实战经验 50 · 潜能 100 · 已学 0/50 门）"`、`explore17`（`headerHeight=61, tabCount=5, entitySingleRow=true, hasZeroFpNoise=false`）、`moreTop17`（`zeroVerticalScroll=true, menuCount=4`）、`help21.cardCount=6`、`combatDeck21`（`headerHeight=218, selfWidth=enemyWidth=336, hpBarHeight=10, stageIsCombat=true, stageFontPx="13px"`）、全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |

---

## 四、版本一致性、旧档兼容、编码卫生与 `/ws` 盘面核查

1. **版本单一真源与冻结资产零漂移**：5 份 `package.json` = `"1.0.9"`、`save.ts` `ENGINE_VERSION = '1.0.9'`、双目标产物体内 `"1.0.9"` × 2（`"1.0.8"` = `0`）；`git diff -- pnpm-lock.yaml packages/content-schema/dist/anping-demo.bundle.json` 为空（`0` 改动）。
2. **`SaveEnvelope v1` 与 4 槽旧档 100% 向后兼容（`0.1.2 ~ 1.0.8`）**：`CURRENT_SAVE_SCHEMA_VERSION` 维持 `1`，出师状态完全复用 `state.flags['flag_grad_cur']` 零新增必填字段，且经 `v109-sect-graduation-and-transfer.test.ts` 第 5 组用例实测验证 `v1.0.8` 在派旧档与 `v0.1.2` 无派旧档平滑加载及 `WXM1` 往返保真。
3. **编码卫生与 `/ws` 盘面**：Wave 2 全部 `14` 份变更/新增文件（5 份 `package.json`、`save.ts`、3 份引擎测试、`CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md`、`docs/plans/v109-sect-graduation-and-transfer-spec.md`、`docs/reviews/v1.0.9/v109-acceptance-report.md`）均为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji**；`/ws` 当前盘面为 `57/57 Sealed (0444)` + `1` Active（`20270101_v109_release_and_verify`，`pending_review`），`ws.py doctor` `0 errors, 0 warnings`，`BOARD.md` 同步。

---

## 五、发布就绪清单与待签收动作

- [x] Wave 1 双模型独立 CR `2/2` 首轮 `SIGN-OFF: PASS` 并封存（`57/57 Sealed 0444`）
- [x] Wave 2 全仓升版 `1.0.9`、`pnpm-lock.yaml` 与 `anping-demo.bundle.json` 0 改动、`SaveEnvelope v1` 旧档兼容、`CHANGELOG.md` 与三大永久交接文档同步刷新
- [x] WSL 全量发布门禁一次实跑全绿（`content:lint`、`46/46` 文件 `266/266` 单测、`610` 场平衡、`code_gzip9 = 184,140 B < 184,320 B`、`6/6` SRI、`dist-pwa/dist-cap` 含 `"1.0.9"` × 2、`VIEWPORT_SMOKE_OK`）
- [ ] **待签收（下一步）**：移交 `@pm-checker` 与 `@cr-domain-v2` 开展 Wave 2 独立并发发布终审；双双签发 `SIGN-OFF: PASS` 并经 `@coordinator` 授权后，再封存 Wave 2（达成 `58/58 Sealed 0444`）、洁净提交、快进合入 `main`、打标 `v1.0.9`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages `6/6` SRI。
