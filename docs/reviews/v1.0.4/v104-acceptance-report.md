# 《武侠文字坛（wuxia-mud）》`v1.0.4` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20261231_v104_release_and_verify`（发布封版与验收汇总：`release-v101-mgr`）
> **工作分支**：`feat/v1.0.4-combat-growth-and-minimal-ui`（基线 `main` / `origin/main`：`6dd631a` / `v1.0.3`；当前为发布前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（Wave 1 与 Wave 2 双高阶模型 **4 份独立 CR 全部首轮 `SIGN-OFF: PASS`**，残余 `P0 = 0, P1 = 0`，已封存达成 **`43/43` Sealed `0444`**；Wave 3 完成全仓升版 `1.0.4`、`CHANGELOG.md` 更新与 WSL 11 项全量发布门禁一次全绿）

---

## 一、`v1.0.4` Wave 1 / Wave 2 / Wave 3 核心交付改动汇总

### 1.1 Wave 1：引擎真实武侠实战成长与武学卡点重构（`20261230_v104_engine_combat_growth_and_skills`，已封存）

全部修改严格收敛于 `packages/engine/{src,tests}/**`（`11` 个引擎文件，`content/**` 与 `apps/mobile-web/**` 严格 `0` 改动，冻结基线 `anping-demo` 与 514 场平衡零扰动）：

1. **动态实战历练与招式熟练结算（W1-1）**：
   - [state-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts)、[state-utils.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts)、[save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)：`ActiveCombatState` 新增可选瞬态内存字段 `growthTrack?: CombatGrowthTracker`（含 `playerActions / roundsFought / directHitsLanded / piercedHits / directDamageDealt / internalInjuryDealt / usedSkills`），`cloneState` 深拷贝、`validateActiveCombat` 可选向后兼容校验、`reconcileStateWithRegistry` 清理失效 `skillId`，战毕随 `activeCombat = null` 销毁，`SaveEnvelope v1` 与旧战中档 100% 向后兼容；
   - [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts)：实现纯闭式零 PRNG 消耗函数 `computeCombatGrowthSettlement` 与单一真源 `applyCombatGrowthInPlace`，以防脱装/卸招压分的敌我真实实力标尺 `P / E` 统一接管全部 6 个战斗出口（`spar_win / spar_loss / duel_win[含 post_combat_choice spare|kill 延迟一次性结算，替代旧固定 cs.exp_reward 绝不双算] / defeat / fled / draw`）；
   - **反套利补丁 A 与物理补丁 B 全闭环**：切磋胜采用 `0.35×` 系数与 `eWinRef = min(E, P * 1.45 + 6)`，并复用既有 `state.cooldowns['spar_fam_' + npc.id]`（`180` 虚拟秒）对原地重复切磋同 NPC 乘 `0.25×` 经验（保底 `>= 1`）与 `0.35×` 熟练度并附 `·招路渐熟`，守住「挂机 < 切磋 < 恶徒决斗 < 悬赏」经济阶梯；有效破防收紧为 `piercedHits >= 1`（`totalDamage > effectiveTargetPdef || internalInjury > 0`）且满足伤害/内伤门槛，未破防仅获锚定自身 `P` 的微薄苦劳经验，0 回合秒逃严格 `0` 收益；
   - 切磋 3 个出口严格先 `restoreSparVitalsInPlace` 再结算历练（不破坏 `preSpar` 满还不变式）；实战动用武功按「先基本功、后门派功」结算熟练度，达阈值且未触经验/基本功上限时自然突破（单战至多 `+1` 级），触上限停在 `threshold - 1`；更新 `切磋无掉落，不伤性命` 为 `点到为止，不伤性命`。
2. **硬上限优先卡点、`teacherHint` 与旧日志清零（W1-2）**：
   - [protocol-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts)、[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)：`selectSkillsTextList(state, reg, liveOverrides?)` 接入只读 `liveOverrides`，扩展 `weaponType / requiredBasicName / requiredBasicLevel / hardBlockedReason / teacherHint`；严格按 `已满级 -> 已追平【基本功】（N级），请先升... -> 需实战经验 ≥ X（当前 Y） -> 免费自练专属前置` 排序；
   - [batch.ts](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts)、[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts)、[engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts)：彻底清除 `潜能速练 / 静心速练 / 随后中断 / 随后停止 / [第 1 次]` 残留旧词与机械拼接；新增 [v104-combat-growth-and-skill-clarity.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts)（`5/5` 组覆盖全 12 组数值标定与反套利压测）。

### 1.2 Wave 2：前端极简 2 区块武学页与全站去重减重（`20261231_v104_web_minimal_skills_and_combat_ux`，已封存）

全部修改严格收敛于 `apps/mobile-web/{src,tests}/**`（`15` 源码 + `4` 测试文件，净减 `1,050` 行，含新增 [v104-minimal-skills-and-combat-ux.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v104-minimal-skills-and-combat-ux.test.tsx)）：

1. **武学页极简 2 区块重构（W2-1）**：[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx) 传入 `liveOverrides` 调用 `selectSkillsTextList`；[tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css) 保持 `.overlay-sheet` 根 `var(--font-size-body, 17px)` 并将 `.overlay-inline-btn` 锁定为 `14px`；物理删除 `skillFilter` + 4 页签栏、重复 `· 潜能`、4 行空 `仅用基本功` 墙与重复 `卸下` 按钮；区块 1 仅渲染已装配门派功槽位 + 底部 1 行 `其余槽位暂按基本功应敌`，缺兵器红字同行在包内有匹配兵器时直出 `[装备XX]`（无则 `[去行囊]`）；区块 2 同屏分「门派武功 / 基本功细线卡 / 学识细线卡」，硬上限受阻时零灰死按钮直出人话原因，严格落地 `1A` 防静默偷烧潜能双路主次布局，基本功与内功/学识在同房师父可学时行右直接提供 `[请教]` 原地升级。
2. **人物、行囊、切磋说明与战中/指南去噪（W2-2）**：人物页删除与顶栏重复的资粮行并对四维 `(基础N)` 包 `.nowrap` 实现单屏全览；行囊已穿戴物品删底部重复 `卸下`；NPC 抽屉保持 `切磋(不掉血)` / `决斗` 原名并补 `npc-spar-growth-hint` 历练说明；战中第 2 行 `加力+N` 补齐 `is-pill` 统一药丸样式；同步更新 `玩法指南`；通过真实 DOM/状态删除将 `code_gzip9` 较 Wave 1 实减 `-1,442 B` 至 **`182,669 B <= 182,800 B`**。

### 1.3 Wave 3：升版 `1.0.4`、变更日志与发布冻结（`20261231_v104_release_and_verify`）

严格在 Wave 3 授权作用域内完成以下修改（`pnpm-lock.yaml`、`content/**` 与既有封存文件 `0` 越界改动）：

- 5 份 `package.json` 同步由 `"1.0.3"` 升版为 `"1.0.4"`：[package.json](file:///D:/projects/wuxia-mud/package.json)、[packages/content-schema/package.json](file:///D:/projects/wuxia-mud/packages/content-schema/package.json)、[packages/engine/package.json](file:///D:/projects/wuxia-mud/packages/engine/package.json)、[apps/cli-runner/package.json](file:///D:/projects/wuxia-mud/apps/cli-runner/package.json)、[apps/mobile-web/package.json](file:///D:/projects/wuxia-mud/apps/mobile-web/package.json)；
- [packages/engine/src/save.ts](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts)：`ENGINE_VERSION` 升至 `'1.0.4'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变；同步更新 3 处引擎测试断言（[save.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/save.test.ts)、[v020-auto-shop-age-reconcile.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v020-auto-shop-age-reconcile.test.ts)、[v100-full-hero-systems.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts)）；
- [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)：新增 `## [1.0.4] - 2026-12-31` 变更记录，UTF-8 无 BOM + LF + 0 Emoji。

---

## 二、Wave 1–2 双模型独立并发 CR 闭环矩阵（4/4 首轮 PASS）

| 阶段 / `/ws` 任务 | 审查角色 | 报告产物 | 终审轮次与裁决 | 闭环与封存状态 |
| :--- | :--- | :--- | :---: | :--- |
| Wave 1：`20261230_v104_engine_combat_growth_and_skills` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.4/cr-domain-wave1.md)（`#652`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=2`（非阻断） |
| Wave 1：`20261230_v104_engine_combat_growth_and_skills` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.4/cr-engineering-wave1.md)（`#653`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=2`（已封存 `42/42`） |
| Wave 2：`20261231_v104_web_minimal_skills_and_combat_ux` | `cr-domain-v2`（Neon XHigh） | [cr-domain-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.4/cr-domain-wave2.md)（`#660`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=2`（4 图目检 PASS） |
| Wave 2：`20261231_v104_web_minimal_skills_and_combat_ux` | `cr-engineering-v2`（Carbon High） | [cr-engineering-wave2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.4/cr-engineering-wave2.md)（`#661`） | Round 1 **`SIGN-OFF: PASS`** | `P0=0, P1=0, P2=1`（已封存 `43/43`） |

---

## 三、`v1.0.4` 升版后 WSL 11 项全量发布门禁一手实测记录

全部 11 项门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`）在最终 `v1.0.4` 工作树上逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包 `tsc --noEmit` 0 报错 | PASS |
| 2 | `wsl-pnpm.sh lint` & `wsl-pnpm.sh -r lint` | 根 `eslint .` 与 `4/4` 包均 0 errors、0 warnings | PASS |
| 3 | `wsl-pnpm.sh -r test` | 全仓 **`38/38` 测试文件、`230/230` 用例全绿**：`content-schema` `5/30`、`engine` `16/118`（含 `v104-combat-growth-and-skill-clarity.test.ts` `5/5`）、`cli-runner` `3/7`、`mobile-web` `14/75`（含 `v104-minimal-skills-and-combat-ux.test.tsx` `3/3`） | PASS |
| 4 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：`rhoHeavy=0.591, rhoLight=0.467, buffedPdef=187 <= 314.6, meanInj/fullHp=2.39%`；`medianDPS=355.3`；归墟双 Boss 各 28 场 `100% (minSect=100%) / 12.9合 & 12.7合`；总计 **`514` 场、`draws=0 (0.00%)`、`anomalies=0`**；读书识字 `0->180` 总学费 `180,700` 两 | PASS |
| 5 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `146` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 6 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `94` 份源码/内容文件，**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:pwa` | Vite `6.4.6` 生产构建完成（`4.27s`），产出 `dist-pwa/assets/index-CpVaVGEQ.js`（raw `538,740 B`）、`index-C2gy-qgg.css`（raw `18,055 B`）、`content/wuxia-world.03c907aa8279.json`（raw `466,112 B`）、Workbox `sw.js`（`6` 条预缓存，`1000.14 KiB`），时间戳 `2026-12-31 01:45:36 +0800` | PASS |
| 8 | `wsl-pnpm.sh --filter @wuxia/mobile-web build:cap` | Capacitor 无 SW 构建完成（`4.34s`），产出共 `5` 份文件 | PASS |
| 9 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 182,669 B <= 182,800 B < 184,320 B`**（`index-CpVaVGEQ.js = 178,574 B` + `index-C2gy-qgg.css = 4,095 B`，低于 `182,800 B` 护栏 `131 B`、低于 `180 KiB` 硬上限 **`1,651 B`**，较 Wave 1 实减 **`1,442 B`**）、`world_gzip9 = 104,735 B <= 262,144 B`（`wuxia-world.03c907aa8279.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 181,757 B`（JS `177,642 B` + CSS `4,115 B`，余量 **`+2,563 B`**）、`world = 103,832 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 10 | 产物体内 `"1.0.4"` 版本号核查 | `dist-pwa/assets/index-CpVaVGEQ.js` 与 `dist-cap/assets/index-CpVaVGEQ.js` 均实核包含 **`"1.0.4"`**（各命中 `2` 处：`__APP_VERSION__` 与 `ENGINE_VERSION`） | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`headerHeight=61`、`tabCount=5`、`hasLiveBar=true`、`compassWest17.centerText="· 安平镇西街 ·"`、`learnDrawer17`（`dockHidden=true, stageHeightWithDrawer=263, potLineText="向师父学武（实战经验 50 · 潜能 100 · 已学 0/30 门）", hasSegmentedGran=true`）、`moreTop17`（`zeroVerticalScroll=true, menuCount=4, hasAdvToggle=false`）、`settings21`（`headerFontPx="14px", sheetFontPx="21px"`）、`help21.cardCount=3`、`combatDeck21`（`headerHeight=92, row1SingleLine=true, row2SingleLine=true`）、`17px/21px` 全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |

---

## 四、版本一致性、旧档兼容、实拍截图与静态卫生核查

1. **版本单一真源与锁文件零漂移**：5 份 `package.json` = `"1.0.4"`、`save.ts` `ENGINE_VERSION = '1.0.4'`、产物体内 `"1.0.4"` 双双对齐；`git diff -- pnpm-lock.yaml` 与 `git diff -- content` 均为空（`0` 改动，保障 Ubuntu CI `--frozen-lockfile` 零阻断）。
2. **`SaveEnvelope v1` 100% 向后兼容（`0.1.2 ~ 1.0.3`）**：`CURRENT_SAVE_SCHEMA_VERSION` 维持 `1`，`ActiveCombatState.growthTrack?` 为可选瞬态内存字段且战毕销毁，`state.cooldowns['spar_fam_' + npc.id]` 复用既有持久字典，`DeserializeSaveError['code']` 与 `WXM1` 格式 100% 保持不变，`content/**` 全量 0 改动（`wuxia-world.03c907aa8279.json` 与 `anping-demo` 零变化），老存档零损续游。
3. **4 张 `360×780 @ 2x` 终版真机实拍截图（已由 Wave 2 双模型高分目检 PASS）**：
   - [v104-1-skills-minimal-2block.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v104-screenshots/v104-1-skills-minimal-2block.png)（极简 2 区块武学页、同行一键 `[装备青钢长剑]`、追平提示零灰死按钮、基本功细线卡直显 `需经验 685` 与原地 `[请教]`）
   - [v104-2-character-bag-dedup.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v104-screenshots/v104-2-character-bag-dedup.png)（人物页去重复资粮行、`(基础20)` 不拆行一屏全览）
   - [v104-3-spar-npc-and-growth.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v104-screenshots/v104-3-spar-npc-and-growth.png)（实打切磋战报历练结算 + NPC 抽屉切磋历练说明）
   - [v104-4-combat-pill-and-guide.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v104-screenshots/v104-4-combat-pill-and-guide.png)（战中第 2 行 `加力+4` 与 `收手` 统一药丸样式）
4. **编码卫生与 `/ws` 盘面**：Wave 3 全部 `11` 份变更/新增文件（5× `package.json`、`save.ts`、3× 引擎测试、`CHANGELOG.md`、本验收报告）均为 **UTF-8 无 BOM、LF（`\n`）、`0` Emoji**；`/ws` 当前盘面为 `43/43 Sealed (0444)` + `1` Active（`20261231_v104_release_and_verify`），`ws.py doctor` `0 errors, 0 warnings`。

---

## 五、发布就绪清单与待签收动作

- [x] Wave 1 与 Wave 2 双模型独立 CR 全部首轮 `SIGN-OFF: PASS` 并封存（`43/43 Sealed 0444`）
- [x] Wave 3 全仓升版 `1.0.4`、`pnpm-lock.yaml` 与 `content/**` 0 改动、`SaveEnvelope v1` 旧档兼容、`CHANGELOG.md` 更新
- [x] WSL 全部 11 项发布门禁一次实跑全绿（`38/38` 文件 `230/230` 单测、`514` 场平衡、`code_gzip9 = 182,669 B <= 182,800 B`、`6/6` SRI、`dist-pwa/dist-cap` 含 `"1.0.4"`、`VIEWPORT_SMOKE_OK`）
- [ ] **待签收（下一步）**：移交 `@pm-checker` 与 `@cr-domain-v2` 开展 Wave 3 独立并发发布终审；双双签发 `SIGN-OFF: PASS` 并经 `@coordinator` 授权后，再封存 Wave 3（达成 `44/44 Sealed 0444`）、洁净提交、快进合入 `main`、打标 `v1.0.4`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages。
