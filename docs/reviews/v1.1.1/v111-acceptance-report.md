# 《武侠文字坛（wuxia-mud）》`v1.1.1` 全链路终审验收汇总报告

> **验收任务**：`/ws` `20270101_v111_release_and_verify`（Wave 3 十进制升版 `1.1.1`、文档刷新与全量门禁验收：`v111-release-mgr`）
> **工作分支**：`feat/v1.1.1-skills-ui-combat-ai`（基线 `main` / `origin/main`：`aba41d9` / `v1.1.0`；当前为发布双审前冻结预检态，尚未执行 `git commit` / `git merge` / `git tag` / `git push`）
> **版本口径**：严格遵循十进制逢十进位规范（`1.1.0 -> 1.1.1`，`SaveEnvelope v1` / `CURRENT_SAVE_SCHEMA_VERSION = 1` 保持不变，100% 兼容 `v0.1.2 ~ v1.1.0` 老档与 `WXM1` 存档码）
> **验收结论**：**`READY FOR DUAL-MODEL RELEASE CR`**（Wave 1 五路终验含 7,840 场模糊压测 0 违例已封存 `64/64`、Wave 2 R2 四路交叉 CR 全票 `SIGN-OFF: PASS` 已封存至 **`65/65` Sealed `0444`**；Wave 3 升版 `1.1.1` 后 12 项全量 WSL 门禁一次全绿，代码包 `code_gzip9 = 183,791 B <= 183,800 B < 184,320 B` 余量 **`+529 B`**，较 `v1.1.0` 反降 **`316 B`**）

---

## 一、`v1.1.1` 四大需求支柱与三波次交付汇总

### 1.1 Wave 1：引擎 `RISK-CBT-01..08` 防线、6 阶段智能自动战斗、52 招扩展与纯等价瘦身（`20270101_v111_wave1_engine_content_ai`，已封存 `64/64`）

- **正统绝招 `26 -> 52` 招扩展与 Schema 强校验**：通过 `content/packs/{anping_town,pack2_sects,pack3_jianghu_finale}/skills.yaml` 与 `anping_town/patches.yaml`（`SkillPatchDefSchema.add_actives` 补入 `归元固气`，同步承载 `OPT-B1 ui_guide`），严守传统三槽出招与既有 `9` 种 `CombatStatusKind` 零扩张，覆盖全 `37/37` 门非基本武学（全部 `26` 个新招严格 4 汉字，激活持续破防、降攻、迟缓破闪、乏力削劲、疾行提速、强化内伤等 `6` 项沉睡机制）；`packages/content-schema/src/schemas.ts` 新增 4 条强拒规则（禁免合 0 冷却/自定身、禁 0 段缴械/重破防），`anping-demo.bundle.json` 严格字节冻结（`0` diff）。
- **`RISK-CBT-01..08` 复杂战斗防护**：实装敌控/自定分源与定身 `1` 合回稳免疫防永控（敌非定身 4 路径精准递减、`Path B` 保留、`${enemyName}回稳(1合)` 状态标、敌 AI 免控感知、`AUTO_EQUIP_BEST` 与战中换招共享守卫、`save.ts` 严格整数/布尔校验与 `WXM1` 零值省略）、`upsertCombatStatus` 严格非降级叠加、`MAX_STATUS_EVA_BUFF = 55` 仅封正增益、免合当合冷却显示夹紧。
- **6 阶段零作弊智能自动战斗（`auto.ts`）与 `Gate-M6A` 回归**：100% 确定性零 RNG、零隐藏属性窥探，按稳杀优先（含自伤联扣毒伤与决斗 `<=15%` 保护）、切磋/决斗分级生存吸气（决斗中毒无条件 `soft_pause`，切磋三窗口吸气与 `minActiveCost = 0` 兜底）、免合增益先手、同口径 `baseNormalDmgEval` 多绝招比例制择优与无效控/吸蓝守卫、切磋持刃 `fpPlus >= 0.25` 效益门控根除空蓝黑洞；`scripts/check-balance.mjs` 新增 `Gate-M6A` 8 流派（含纯空手）`80` 场回归，全量平衡增至 **`690` 场 `0` 平局 `0` 异常**。
- **纯数据四档品阶、静态排序与 `OPT-A1..A6` 瘦身**：`queries.ts` 导出 `deriveSkillTier`（全 `49` 门分布精确为 `9 基础 / 6 入门 / 14 上乘 / 20 绝学`）、全静态防跳排序键与共享 `COMBAT_STATUS_META`，完成多处纯等价引擎瘦身。

### 1.2 Wave 2：三主题 WCAG AA 四档色阶、同口径预览、`[新]` 防回滚与 2×2 战斗底栏（`20270101_v111_wave2_skill_tier_ui_and_combat_deck`，已封存 `65/65`）

- **三主题 WCAG AA 色板、静态防跳排序与同口径预览**：`tokens.css` 宣纸 `--acc` 调深至 `#7F500F`（三主题全表面 `>= 4.70:1`），四档品阶配单字槽位标与 `2px/3px` 左线双编码；武学页与 `19` 师父抽屉全静态排序零跳位（`T1~T3` 去双中点、`T0` 保持经典序）；内功同口径 `curReachableHp` 求差防倒挂、未持对应兵刃省 `(+Δ)`、轻功全量展示 `闪/架` 与 `30` 级速行解锁、学识被动次行无孤立前导中点、方案 A 绝招预览保留 `skill-actives-line-*` 并直显原生描述。
- **`[新]` 标识全生命周期与多标签防回滚**：`WallIdleMeta.newSkills` 清洗透传 + 响应式底栏无括号 `武学 新` 零折行，按 `level 0 -> >=1` 点亮，单门交互/卸下即时单消，全离页路径批清并经共享 `isStaleTab` + `clearSkillsLeave(skipReload?)` 彻底阻断陈旧标签页回滚新档。
- **战斗底栏 `2×2` 防截断与跨端收口**：`.cs-g` 紧凑双行零截断（覆盖 5 字招名与 `XX内·自定1合`）、奇数 `3` 招尾键居中、缴械 `5~6` 招锁高 `112px` 滚屏；`gameStore.ts` 免合连发保护升至 `>= 5`、`ContextQuickTextRow.tsx` 换招文案随 `balanced`/`classic_free` 同步、`PureTextStatusHeader.tsx` 消费引擎 `COMBAT_STATUS_META` 并落实 `#937` 回稳展示护栏；落地 `OPT-B1`（`WuxiaGuideBody` 消费 `registry.bundle.ui_guide` 且 `anping-demo` 优雅降级）与 `OPT-A3b/A7/A8` 等价瘦身，使 `code_gzip9` 降至 **`183,791 B <= 183,800 B`**。

### 1.3 Wave 3：十进制升版 `1.1.1`、永久文档刷新与 12 项门禁封版（`20270101_v111_release_and_verify`）

- 5 份 `package.json`（根、`@wuxia/content-schema`、`@wuxia/engine`、`@wuxia/cli-runner`、`@wuxia/mobile-web`）、`packages/engine/src/save.ts`（`ENGINE_VERSION = '1.1.1'`，`CURRENT_SAVE_SCHEMA_VERSION = 1` 不变）及 3 份引擎版本单测断言（`save.test.ts`、`v020-auto-shop-age-reconcile.test.ts`、`v100-full-hero-systems.test.ts`）同步升至 `1.1.1`，现役源码/配置/测试零残留 `'1.1.0'`；
- 同步更新 [CHANGELOG.md](file:///D:/projects/wuxia-mud/CHANGELOG.md)、[README.md](file:///D:/projects/wuxia-mud/README.md) 与 [docs/DEVELOPMENT.md](file:///D:/projects/wuxia-mud/docs/DEVELOPMENT.md)，并汇编本验收总报告（严守 `pnpm-lock.yaml` 与 `anping-demo.bundle.json` `0` diff）。

---

## 二、全波次多模型独立交叉 CR、7,840 场模糊压测与总控台账索引

| 阶段 / 轮次 | 角色 / 维度 | 审查产物 / 规格 / 台账 | 终审裁决 |
| :--- | :--- | :--- | :---: |
| Phase 1 三路调研 | 技能品阶 / 绝招多样 / AI 与防 BUG | [research-skill-tier-ui.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-skill-tier-ui.md)（`#923`）、[research-hero-combat-diversity.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-hero-combat-diversity.md)（`#924`）、[research-auto-ai-and-combat-risks.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/research-auto-ai-and-combat-risks.md)（`#925`） | 三路齐报闭环 |
| Phase 2 冻结规格与总控台账 | `v111-pm-controller` | [v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md)（Spec v1.1）、[v111-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-control-ledger.md) | 唯一规格与风险闭环总台账 |
| Phase 2 Spec CR（R1 -> R2） | `v111-cr-domain` / `v111-cr-eng` | [spec-cr-domain.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/spec-cr-domain.md)（`#937`）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/spec-cr-eng.md)（`#936`） | **`2/2 SPEC-SIGN-OFF: PASS`（21/21 CLOSED）** |
| Wave 1 Round 1 三方 CR | 领域 / 工程 / 对抗 | [cr-domain-wave1-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-domain-wave1-r1.md)（PASS `#944`）、[cr-eng-wave1-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-eng-wave1-r1.md)（PASS 附 3×P2 `#946`）、[cr-adversarial-wave1-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-adversarial-wave1-r1.md)（REQUEST CHANGES `3×P1 + 2×P2` `#947`） | R1 全部 P1/P2 已于 R2 收口 |
| Wave 1 Round 2 终验 CR | 工程 / 对抗 | [cr-eng-wave1-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-eng-wave1-r2.md)（`#961`）、[cr-adversarial-wave1-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-adversarial-wave1-r2.md)（`#964`） | **`SIGN-OFF: PASS (P0=0, P1=0)`** |
| Wave 1 混沌模糊压测 | `v111-fuzz-verifier` | [fuzz-wave1-report.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/fuzz-wave1-report.md)（`#966`：**7,840 场 / 87,217+ 回合 / 34,048 组双轨存取档 / 500 次零作弊探测 / `7/7` 不变量 `0` 违例**） | **`FUZZ-SIGN-OFF: PASS`**（Wave 1 已封存 `64/64`） |
| Wave 2 Round 1 三方 CR | 领域 / 工程 / 对抗 | [cr-domain-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-domain-wave2-r1.md)（R1 PASS + R2 终签 `#992`）、[cr-eng-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-eng-wave2-r1.md)（REQUEST CHANGES `1×P1 + 1×P2` `#981`）、[cr-adversarial-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-adversarial-wave2-r1.md)（R1 PASS `2×P2` `#982`） | R1 全部 1×P1 + 5×P2 已于 R2 `#987` 收口 |
| Wave 2 Round 2 四方终审 | 领域 / 对抗 / PM / 工程 | [cr-domain-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-domain-wave2-r1.md#L82-L89)（`#992`）、[cr-adversarial-wave2-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-adversarial-wave2-r2.md)（`#993`）、PM R2（`#994`）、[cr-eng-wave2-r2.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-eng-wave2-r2.md)（`#995`） | **`4/4 SIGN-OFF: PASS (P0=0, P1=0)`**（已封存 `65/65`） |

---

## 三、`v1.1.1` 升版后 WSL 12 项全量发布门禁一手实测记录

全部 12 项门禁均于 `Ubuntu-24.04`（Node `v22.22.3` / pnpm `10.34.10`，入口 `scripts/wsl-pnpm.sh`，单脚本 `set -euo pipefail` 零 `tee` 掩码）在最终 `v1.1.1` 工作树上逐项实跑通过（总退出码 `0`）：

| # | 门禁命令 / 核验项 | 一手实测指标与证据 | 结果 |
| :-: | :--- | :--- | :-: |
| 1 | `wsl-pnpm.sh content:lint` | **`[CONTENT-LINT-OK]`**：`anping-demo`（`3/2/8/6/2`, `hash=9a356704a90a…`）与 `wuxia-world`（`44/59/49/82/59`, `hash=ead4b3cd3ce5…`）L1 + L2a 全过 | PASS |
| 2 | `wsl-pnpm.sh -r typecheck` | `4/4` 工作区包（`content-schema` / `engine` / `cli-runner` / `mobile-web`）`tsc --noEmit` 0 报错 | PASS |
| 3 | `wsl-pnpm.sh lint` & `-r --if-present lint` | 根 `eslint .` 与 `4/4` 工作区包均 `0` errors、`0` warnings | PASS |
| 4 | `wsl-pnpm.sh -r test` | 全仓 **`53/53` 测试文件、`324/324` 用例全绿**：`content-schema` `6/32`（含 `v111-schema-patches-and-guards` `2/2`）、`engine` `24/174`（含 `v111-combat-ai-and-risk-guards` `6/6`、`save` `6/6`、`v020` `13/13`、`v100` `11/11`）、`cli-runner` `3/7`、`mobile-web` `20/111`（含 `v111-skill-tier-ui-and-combat-deck` `8/8`） | PASS |
| 5 | `wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：总计 **`690` 场、`draws=0 (0.00%)`、`anomalies=0`**；7 派 DPS 偏差 `-12.7% ~ +15.5%`（`medianDPS=375.8`）；`Gate-M5E` `96` 场全绿；**`Gate-M6A`** 8 流派含纯空手 `80` 场胜率 **`96.3%`**、`sparInhales=17`、`avgArmedSparMinFp=86.0%`、`duelSoftPauses=0`；识字 `0->180` 总学费 `180,700` 两 | PASS |
| 6 | `wsl-pnpm.sh check:cleanroom` | **`[CLEANROOM-OK]`**：扫描 `163` 份文件（`packages, apps, content`），**`0` violations** | PASS |
| 7 | `wsl-pnpm.sh check:zero-graphics` | **`[ZERO-GRAPHICS-OK]`**：审计 `5` 份清单与 `96` 份源码/内容文件，**`0` violations** | PASS |
| 8 | `wsl-pnpm.sh build:pwa` | Vite `6.4.6` 生产构建完成（`54` modules），产出 `dist-pwa/assets/index-DIZAj3rW.js`（raw `489,469 B`）、`index-DWJhTlKv.css`（raw `17,625 B`）、`content/wuxia-world.7d223a649692.json`（raw `493,678 B`）、Workbox `sw.js`（`6` 条预缓存，`978.52 KiB`） | PASS |
| 9 | `wsl-pnpm.sh build:cap` | Capacitor 无 SW 构建完成（`54` modules），产出共 `5` 份文件（`sw_files = 0`） | PASS |
| 10 | `wsl-pnpm.sh check:pwa-artifacts -- --all` + GNU `gzip -9` | **`[PWA-ARTIFACTS-OK]`**：Node `zlib(9)` **`code_gzip9 = 183,791 B <= 183,800 B < 184,320 B`**（`index-DIZAj3rW.js = 179,507 B` + `index-DWJhTlKv.css = 4,284 B`，距 `180 KiB` 硬上限余 **`+529 B`**，较 `v1.1.0` `184,107 B` 净降 **`316 B`**）、`world_gzip9 = 109,605 B <= 262,144 B`（余 **`+152,539 B`**，`wuxia-world.7d223a649692.json`）、**`sw_sri = 6/6 sha256 verified (0 mismatches)`**、**`zod_leaks = 0`**；**GNU `gzip -9`**：`code = 183,032 B`（JS `178,741 B` + CSS `4,291 B`，余 **`+1,288 B`**）、`world = 108,672 B`；**`[CAP-ARTIFACTS-OK]`**：`sw_files = 0`、`total_files = 5` | PASS |
| 11 | `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport` | **`VIEWPORT_SMOKE_OK`**（`360×780 @ 2x` 真无头 Chromium）：`learnDrawer17`（`stageHeightWithDrawer=263, firstIsQingfeng=true, qingfengText="学 入·清风剑法 0/60可学", swordText="学 · 基本剑法 0/60可学", potLineText="实战经验 50 · 潜能 100 · 已学 0/50 门"`）、`moreTop17.zeroVerticalScroll=true`、`combatDeck21` 全绿、全屏 `scrollWidth=360`、`worldBundleRequests=1`、`consoleErrors=0`、`pageExceptions=0`、`graphicCount=0` | PASS |
| 12 | 产物静态核查、冻结资产与 `/ws` 体检 | `dist-pwa` 与 `dist-cap` `index-DIZAj3rW.js` 均实核 **`"1.1.1"` × 2 / `"1.1.0"` × 0 / `心法=0` / `周天=0` / `停手=0` / `内需=0` / `免耗潜能=0`**；`wuxia-world.bundle.json` `心法=0 / 周天=0 / 停手=0`；现役源码/配置/测试引述 `'1.1.0'` 残留 = `0`；`anping-demo.bundle.json` `SHA-256 = BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`pnpm-lock.yaml` / `content/core` / `content/packs/anping_demo` / `vite.config.ts` 全 `0` diff；`ws.py doctor` `0 errors, 0 warnings`、`BOARD.md is in sync.` | PASS |

---

## 四、7 张 `360×780 @ 2x` 终版真机实拍截图清单（均经 Round 2 多方高清目检 PASS）

1. [v111-1-skills-paper-tiers-new-preview.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v111-screenshots/v111-1-skills-paper-tiers-new-preview.png)（`199,736 B`：宣纸主题 `--acc #7F500F` 武学页四档品阶色阶 + 顶卡有效等级 + `两仪玄剑 [绝学·剑] [新]` 3px 左线 + 同口径装配预览与方案 A 绝招说明）
2. [v111-2-skills-night-tiers.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v111-screenshots/v111-2-skills-night-tiers.png)（`217,622 B`：夜墨主题四档色阶 + `流风回雪步 闪+24 架+8` 轻功全修饰 + `归元吐纳功` / `两仪归元功` 同口径内功预览与双招展示）
3. [v111-3-skills-terminal-tiers.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v111-screenshots/v111-3-skills-terminal-tiers.png)（`205,625 B`：古屏主题四档色阶 + 基本功/读书识字单行收束 + R2 重拍验真 `嗜血劲` / `赤莲侠义录` 次行 `进度 x/y · 被动值` 零孤立前导中点）
4. [v111-4-npc-learn-master-4tiers-and-new-tab.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v111-screenshots/v111-4-npc-learn-master-4tiers-and-new-tab.png)（`193,395 B`：宣纸主题玄微真人 `4` 档静态防跳学武抽屉 + 底部 5 栏无括号 `武学 新` 零折行零挤压）
5. [v111-5-combat-4-specials-and-help-drawer.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v111-screenshots/v111-5-combat-4-specials-and-help-drawer.png)（`191,683 B`：战斗 `4` 招 `2×2` 满格双行零截断含 5 字招 `云水连环剑 65内·自定1合` + 展开「战斗说明」抽屉零挤裁底栏）
6. [v111-6a-combat-3-specials-anping.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v111-screenshots/v111-6a-combat-3-specials-anping.png)（`104,033 B`：安平剑开荒 `3` 招 `流云疾刺 20内·自定1合` / `燕掠轻身 15内·免合` + 尾键 `归元固气 18内·免合` 居中对齐）
7. [v111-6b-combat-disarm-scroll.png](file:///C:/Users/youhu/.gemini/antigravity/brain/d9387f6f-b754-4ef2-a102-bbc7d9c06970/v111-screenshots/v111-6b-combat-disarm-scroll.png)（`112,491 B`：缴械态 `6` 招绝招区 `max-height: 112px` 滚动兜底 + 第 3 行禁招自然露头不压占战报）

---

## 五、发布就绪清单与待签收动作

- [x] Wave 1（五路终验含 `7,840` 场压测 `0` 违例，已封存 `64/64`）与 Wave 2（四路 R2 全票 `SIGN-OFF: PASS`，已封存 `65/65`）均已规范归档为 **`65/65` Sealed `0444`**
- [x] 全仓十进制升版 `1.1.1`（5× `package.json` + `save.ts` + 3× 引擎测试），`SaveEnvelope v1` 旧档 100% 兼容，`pnpm-lock.yaml` 与 `anping-demo.bundle.json` 严格 `0` diff
- [x] `CHANGELOG.md`、`README.md`、`docs/DEVELOPMENT.md` 及本验收报告全部 UTF-8 无 BOM + LF + 0 Emoji + 0 禁词，全部外链报告与 7 张真机截图 100% 实存且字节吻合
- [x] WSL 全部 12 项门禁单脚本一次全绿（`53/53` 文件 `324/324` 用例、`690` 场平衡、`code_gzip9 = 183,791 B <= 183,800 B < 184,320 B`、`6/6` SRI、`VIEWPORT_SMOKE_OK`、产物体 `"1.1.1"` × 2 / `"1.1.0"` × 0 / `心法=0` / `周天=0` / `停手=0`）
- [ ] **待签收（下一步）**：已将 `20270101_v111_release_and_verify` 交接为 `pending_review`（目标 `v111-cr-eng`），待发布双审全部 PASS 且获 `@coordinator` 二次授权后，再封存 Wave 3（达成 `66/66` Sealed `0444`）、执行洁净提交（仅纳入 `v1.1.1` 本版资产）、快进合入 `main`、打标 `v1.1.1`、推送 `origin main --tags` 并核验 GitHub Actions 与线上 GitHub Pages `6/6` SRI。
