# `wuxia-mud` `v1.1.4` 候选规范 Phase 2 独立工程、契约、PRNG、包体与零回归交叉审查报告

- **审查对象**：[v114-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md)（R1：`Spec v1.0 #1078` → R2：**`Spec v1.1 #1088`**）与 [v114-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md)
- **对照基线**：现网 `v1.1.2` `main @ a0724cd` 全仓源码与 `55` 份测试文件 + 实测 `dist-pwa` 产物（Node `v22.22.3` `zlib(9)` + 仓库内置 `terser@5.51.4`）+ `v1.1.3` 冻结规范 [v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md) 及实仓 Wave 1 `combat.ts` 变更点
- **独立审查员**：`v114-cr-eng`（严格只读仓库，产品源码 / YAML / 测试 / `workspace/` 严格 `0` 改动）
- **合规自检**：纯文本 Markdown（UTF-8 无 BOM / LF / `0` Emoji / `0` 洁净室禁词）

## 终审签字裁决（Round 2 终签更新）

- **Round 2 终签结论（Spec v1.1，`#1088`）**：**`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**（附 `3` 项非阻断 P2 实施阶段备忘，纳入 Wave 1 / Wave 2 CR 必查项，详见 §五）
- **历史轨迹（Round 1，Spec v1.0，`#1078`）**：`REQUEST CHANGES (P0=1, P1=4, P2=3)` —— 经 R2 独立 WSL Node `v22.22.3` + `terser@5.51.4` + `zlib(9)` 实测核验，R1 全部 **`1×P0 + 4×P1 + 3×P2 = 8` 项工程缺陷已 100% 闭环**，批准冻结 `v1.1.4` Spec v1.1（严格等待 `v1.1.3` 打标上 `main` 后以实测 `B_113` 为 `0` 点切分支实施）。

> *以下 §一至 §四保留 Round 1（Spec v1.0）原始审计记录以供追溯；Round 2（Spec v1.1）逐项闭环实证与 P2 实施备忘见文末 §五。*

---

## 一、一手核验通过项（明确结论）

| 审查维度 | 一手核验依据与实测凭证 | 判定 |
| :--- | :--- | :---: |
| **`anping-demo` 零 diff 架构可行性** | [content/bundles.yaml](file:///D:/projects/wuxia-mud/content/bundles.yaml) 确认 `anping-demo` 仅打包 `anping_demo` 而不含 `anping_town`；当前 SHA-256 实测 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`，`ui_guide` 键不存在；仅在 `anping_town/patches.yaml` 写入 `combat_prose` 与 `ui_guide` 修订且 `cli.ts` 仅在非 `undefined` 时展开键，即可严格保 `anping-demo.bundle.json` `0` diff。 | **PASS** |
| **`zod_leaks = 0` 隔离机制** | 核查 [vite.config.ts#L90-L96](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L90-L96)、[registry.ts#L103](file:///D:/projects/wuxia-mud/packages/content-schema/src/registry.ts#L103) 与 [worldLoader.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/platform/worldLoader.ts)：`registry.ts` 已直接透出 `bundle`，浏览器端消费 `reg.bundle.combat_prose` 无需引入 `./schemas.js` 运行时校验，Vite 虚拟替换 `extractRumorTextMap` 保持 `zod_leaks = 0`。 | **PASS** |
| **PRNG 零漂移 & 存档向后兼容** | `computeRelativeDamageTier`、`prevTier` vs `nextTier`（单回合栈局部 `hpBefore`）、`pickProseDeterministic`（纯 `Math.imul` 无状态确定性哈希）严格 `0` 调用 `rollInt`/`rollFloat`/`rollPick`、`0` 新增 `GameState` 字段、`SaveEnvelope v1` / `WXM1` `100%` 向后兼容；`formulas.ts` 原 `computeDamageProseTierIndex` 保留导出，`prng-hash-formulas.test.ts` 零影响。 | **PASS** |
| **`world_gzip9` 预算与洁净室合规** | WSL Node `v22.22.3` `zlib(9)` 在真实 `wuxia-world.55b2926f0ca1.json`（`109,726 B`）上实测：82 条 `combat_prose` 精确为 `82` 串、`+1,978 B`（`111,704 B`）；叠加 `ui_guide` 修订与增补丹药词后 `111,865 B`（`+2,139 B`），稳低于 `<= 113,000 B << 262,144 B`；对照 [check-cleanroom.mjs](file:///D:/projects/wuxia-mud/scripts/check-cleanroom.mjs) 全部 `75` 个禁词与 [check-zero-graphics.mjs](file:///D:/projects/wuxia-mud/scripts/check-zero-graphics.mjs) 规则：`0` 禁词、`0` Emoji、`0` 阿拉伯数字扣血算式。 | **PASS** |
| **三主题 WCAG AA 对比度实算** | 对 [tokens.css#L1-L66](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L1-L66) 三主题（`paper` / `night` / `terminal`）× 双底色（`--bg` / `--bg2`）全量实算相对亮度对比度：最低值为 `paper` 下 `--rt3` on `--bg2` = **`5.38:1` >= `4.50:1`**，其余 `5.48:1 ~ 14.54:1`，`0` 新增颜色变量。 | **PASS** |
| **52 招绝招与前端文件全量巡检** | 实查 `wuxia-world` 全部 `52` 招武学绝招：`cast_prose` 确仅 `转步连环掌/凝掌成锋` 与 `寒玉心经/玉霜护体` 2 招未含 `「绝招名」`；`desc` 确仅 [pack2_sects/skills.yaml#L932](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml#L932) `赤煞血爪/血煞燃脉` 含数字。现仓 `apps/mobile-web/src/ui/` 无独立 `PureTextScreens` 文件，实为 `App.tsx` + 12 个 UI 组件，全量巡检除下文 P1/P2 所列外无遗漏旧数字战报渲染路径。 | **PASS** |

---

## 二、分级缺陷清单与精确代码级修订建议

### P0（硬红线阻断项 — 1 项）

#### `V114-SPEC-ENG-P0-01` · `code_gzip9` 包体账本严重失真（Terser + `zlib(9)` 实测净增 `+1,860 ~ +2,180 B`，直接击穿 `184,320 B` 硬红线！）

- **涉及位置**：[v114-design-spec.md §5.1 #5 / §6.1 / §6.2](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md)、[v114-control-ledger.md §3.1-3.2](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md)
- **一手实测根因与精确账本**（在 WSL `Ubuntu-24.04` 使用仓库内置 `terser@5.51.4` + [vite.config.ts#L483-L508](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L483-L508) 完全相同的压缩配置，在实测生产包 `apps/mobile-web/dist-pwa/assets/index-*.js` 与 `index-DWJhTlKv.css` 上按 Node `v22.22.3` `zlib(9)` 逐项实测）：

| 分项 | Spec v1.0 估算 | Terser 5.51.4 + `zlib(9)` 实测 | 失真根因 |
| :--- | :---: | :---: | :--- |
| 拆除 `combat.ts` 全部旧数值拼装（保留全部状态/扣血/RNG/`growthTrack` 逻辑） | `-760 ~ -820 B` | **`~-1,400 ~ -1,450 B`**（各点合计：单招 `-357`、多段汇总 `-423`、多段逐击 `-114`、状态 `-184`、架势 `-160`、吃药 `-182`、毒发 `-42`、吸气 `-27`、`fmtHpRem` `-26`、自动加力 `-14`，扣去保留的 `makeThreeBeatTurnBlock`/日志/返回） | 注：若 `v1.1.3` `OPT-113-02/07` 已提前精简 `runMultiHitLoop`/`metaParts`，该部分收益不可对 `v1.1.4` 重复计账 |
| 简化 `TextBlockView.tsx` + `PureTextStatusHeader.tsx` + 删 `MOD_KEYS`/`fmtMods` | `-125 ~ -185 B`（外加删 `MOD_KEYS`） | **`~-185 B`**（`TextBlockView` 旧 `-247` 换新 `+187` = 净 `-60 B`；顶栏 `pv%`/`injTag` `-55 B`；`MOD_KEYS`/`fmtMods` `-70 B`） | `TextBlockView` 新 `beats`/`ct-hd`/`actorSide` 吃回 `+187 B` |
| 新增 `combat.ts` 核心纯文字爽感引擎（5 档相对体感 + 哈希 + 括号拆分 + 5 占位符 + Beat 3 三槽互斥 + 6 拐点 + 跨/同档 + 招架轻重持械 + 宽度守卫 + 多段 5 分支，**零中文兜底**） | `+450 ~ +560 B` | **`+1,439 B`**（仅 34 个 Terser 无法混淆的长 `snake_case` JSON 属性名就独占 **`+288 B`**！） | Spec 沿用了轨道 A 未合并轨道 C 时的 `+450~+560 B` 估算，漏算轨道 C 4 层逻辑与 34 个长属性名 |
| `anping-demo` 缺省中文兜底（即便极简压缩版） | 未单独计入 | **`+303 B`** | Spec 仅称「极短兜底」未入账 |
| 状态印章 + 吸气 + 吃药 + 毒发 + `buildGrowthNoticeSpans`（按 `SEAM-114-04` 与 `summaryText` 双写） | 含入上项或 `+30~+55 B` | **`+945 B`**（仅 `buildGrowthNoticeSpans` 重复排序/拼装一项即占 **`+306 B`**） | 双写保留 `summaryText` 与新 Span 构造器开销严重低估 |
| 轨道 B `formatSkillStyleSummary`（22 个硬编码中文流派词 + 4 槽位分支） | `-10 ~ +40 B` | **`+436 B`**（仅 22 个中文词串即占 **`+212 B`**） | UTF-8 中文硬编码在 JS 中压缩率远逊英文，净增 `+366 B`（抵掉删 `MOD_KEYS` `-70 B`） |
| 轨道 B 其余战外协调（4 档加力退化 + `getInnerQiLabel`/`尚未修内` + 探索顶栏 `气血充盈` + 绝招轻刻度 + 行囊正则 + 人物/休整/NPC + `TextSpanButton`） | `-10 ~ +70 B` | **`+552 B`** | 全部实测为新增分支与中文模板串 |
| **JS 合并实测净变**（含跨模块 gzip 词典共享） | `-310 ~ -205 B` | **`+3,446 B` 新增（未含调用点胶水 `~+150~+250 B`） − `~1,600 ~ 1,650 B` 删除 = `+1,750 ~ +2,050 B`** | **反向爆表约 `+2,000 B`！** |
| **CSS (`tokens.css`) 实测净变**（在真实 `4,284 B` `index-DWJhTlKv.css` 上实测） | `+55 ~ +85 B`（`<= 4,370 B`） | **`+127 B`**（`4,411 B`）；即便删 `.ct-sub` 与 `.is-combat .ct-sub` 仍为 **`+109 B`**（`4,393 B`） | 漏计 `.ct-hd`、`terminal` 覆盖与 `calc(var(--font-size-body,17px)-2px)` |
| **总 `code_gzip9` 净变化** | `-150 ~ -250 B` | **`+1,860 ~ +2,180 B`** -> 叠加 `v1.1.3`（`<= 184,120 B`）将达 **`~185,980 ~ 186,300 B`（穿顶 `+1,660 ~ +1,980 B`！）** | **P0 阻断** |

- **精确架构级修订方案（经 WSL Node `terser@5.51.4` + `zlib(9)` 逐项验真）**：
  1. **下沉 37 门武功特长词至 YAML（实省 `-315 B` JS）**：在 `anping_town/patches.yaml` 的 `combat_prose` 中新增可选 `skill_styles?: Record<string, string>`（37 条仅增 `world_gzip9 ~+350 B`），`PureTextOverlaySheet.tsx` 删去 22 个硬编码中文词与 4 槽位阈值树，改为 2 行查表 `const tag = reg.bundle.combat_prose?.skill_styles?.[def.id];` + 兵刃/拳脚拼 `（招势 ${sum}）`（实测从 `+436 B` 降至 **`+121 B`**，叠删 `MOD_KEYS` `-70 B` 后净增仅 **`+51 B`**）；
  2. **战后突破古金高亮改用单一真源正则切分（实省 `-184 B` JS）**：废除 `buildGrowthNoticeSpans` 重复排序/拼装循环（`+306 B`），改为仅用 4 行正则 `/突破 \d+ 级！/g` 对既有 `growth.summaryText`（或单源换行拼接结果）原位拆出 `accent` span（实测仅 **`+122 B`**，且保 `summaryText` 100% 单源兼容）；
  3. **战斗服药直接复用 `outcome.narrations[0]`（实省 `-120 ~ -160 B` JS，同时根治下文 `P1-02 #3`）**：实查 `wuxia-world` 全部 7 种战斗丹药的 `use_effects` 均已自带纯武侠 `narrative` 句，直接输出 `{ kind: 'heal', text: '服药疗伤' }` + `——${outcome.narrations[0]}`，删去 `medicine_outer`/`medicine_both` 等 4 路分支（实测仅 **`+97 B`**）；
  4. **压缩 `combat_prose` 键名/结构（实省 `-130 ~ -160 B` JS）**：将 `CombatProseBankDef` 34 个长 `snake_case` 属性收束为更紧凑的分组结构（或短键名，如 `same_tier_hit: [string[], string[], string[]]`、`pivots` 定长 6 元组、`multi` 定长 5 元组），将属性名开销由 `+288 B` 压至 `~+128 B`；
  5. **`anping-demo` 兜底零重复复用 `reg.realms`（实省 `-220 ~ -250 B` JS）**：缺省 `combat_prose` 时直接回退复用冻结只读的 `reg.realms.damage_words`（`word`）、`reg.realms.injury_levels[idx].external_desc`、`reg.realms.dodge_prose` 与 `reg.realms.parry_prose`，JS 内仅留极少短词兜底（`+303 B -> ~+60 B`）；
  6. **CSS 同步清理死规则并合并古屏选择器（实省 `-45 B` CSS）**：删除失去消费者的 `.vs-hp`、`.is-f .vs-hp`、`.ct-sub`、`.is-combat .ct-sub`，并合并 `[data-theme="terminal"] .span-parry,[data-theme="terminal"] .span-stamp.is-i { color: var(--rt4); border-color: var(--rt4); }`，实测 CSS 增量由 `+127 B` 降至 **`+82 B`**（总 CSS **`4,366 B <= 4,370 B`**）；
  7. **合并单/多段公共发块函数 + 建立 `OPT-114-*` 等价瘦身硬条款**：合并 `executeSingleStrike` 与 `emitMultiHitActiveSummary` 共用 `emitStrikeTurn`，删 `forge.ts` `INFIX_DEFS` 废弃的第 6 列 `descFmt`；将 Spec §6.1 预算账本重算为真实 Terser 校准值，明确列出 Wave 1/2 必做引擎/UI 等价去重池（补齐剩余 `~-300 ~ -500 B`），并立下 **「每批改动必经 `pnpm run build:pwa && pnpm run check:pwa-artifacts -- --all` 实测 `code_gzip9` 验真，实测不降反增立即回退、终版死守 `<= 184,120 B < 184,320 B`」** 硬门禁！

---

### P1（工程契约 / 边界 / 单测 / 耦合阻断项 — 4 项）

#### `V114-SPEC-ENG-P1-01` · 全仓 `55` 份单测迁移表严重漏报（实为 `22` 份必迁而非 `14` 份，且 `v103` / `v104` / `v102` 存在错判）

- **涉及位置**：[v114-design-spec.md §6.3](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md) 与 [v114-control-ledger.md `DEC-114-08`](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md)
- **一手逐文件扫仓实证（全仓 `55/55` 测试文件逐行核验）**：
  1. **Spec 宣称「100% 零改动全绿」但实际必爆的 `3` 份测试**：
     - [apps/mobile-web/tests/v103-human-ux-overhaul.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v103-human-ux-overhaul.test.tsx#L228-L405)：`L228` 断言 `'每次出招多耗内力换额外伤害'`、`L404` 断言 `'≥128正道悬赏 / <128暗榜'`、**`L405` 显式反向断言 `expect(charSheet.textContent).not.toContain('先天')`**（被 §5.4 #2 将 `基础N` 改 `先天N` 直接击穿！）；
     - [packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L679](file:///D:/projects/wuxia-mud/packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts#L679)：`expect(endText).toContain('点到为止，不伤性命')`（被 §4.2 #6 精简 `spar_win` 文案直接击穿）；
     - [packages/engine/tests/v103-human-clarity-and-safety.test.ts#L258-L259](file:///D:/projects/wuxia-mud/packages/engine/tests/v103-human-clarity-and-safety.test.ts#L258-L259)：断言 `SET_FP_PLUS` 日志含 `'每次出招多耗 10 内力换额外伤害'` 与 `'设 0 不耗内力'`（被 §4.3 #1 修改 `engine.ts:L545` 击穿）。
  2. **Spec §6.3 完全遗漏未列入的 `6` 份必爆测试 + `1` 份条件必爆测试**：
     - [apps/mobile-web/tests/storage-and-shell.test.tsx#L142](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L142)：`expect(header.textContent).toContain('血 100/100')`（被 §5.3 #3 探索顶栏改 `气血充盈` 击穿）；
     - [apps/mobile-web/tests/v101-compass-learn-more.test.tsx#L104](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v101-compass-learn-more.test.tsx#L104)：`expect(sparBtn?.textContent).toBe('切磋(不掉血)')`（被 §5.4 #4 改 `切磋` 击穿）；
     - [apps/mobile-web/tests/v104-minimal-skills-and-combat-ux.test.tsx#L258-L261](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v104-minimal-skills-and-combat-ux.test.tsx#L258-L261)：断言 `切磋(不掉血)` 与 `npc-spar-growth-hint` 精确相等 `'切磋可获少量实战经验与武功进度；决斗恶徒奖励更丰厚'`（均被 §5.4 #4 击穿；另 `L252` 断言 `ui_guide` 含 `'战后复原且涨经验与武功进度，越级破防感悟更深'`，修订 `ui_guide` 第 5 章时须严格保留）；
     - [packages/engine/tests/v110-deep-bugfixes.test.ts#L864](file:///D:/projects/wuxia-mud/packages/engine/tests/v110-deep-bugfixes.test.ts#L864)：`expect(cyc.currentLabel).toBe('加力+20')`（被 §4.3 #1 击穿）；
     - [packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L127-L240](file:///D:/projects/wuxia-mud/packages/engine/tests/v111-combat-ai-and-risk-guards.test.ts#L127-L240)：`L127 / L158 / L209 / L240` 断言战报 span 含 `'敌定身 1 合'`、`'气机回稳，暂免定身'`、`'你被定身 1 合'`、`'你气机回稳，暂免定身'`（被 §4.2 #4 改定身印章与去除旧 `stunNotes` 击穿；须明确免疫定身时仍输出 `回稳` 印章或短语，不丢战术反馈！）；
     - [packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L571](file:///D:/projects/wuxia-mud/packages/engine/tests/v112-cross-sect-mastery-and-potential.test.ts#L571)：`expect(castLog).toContain(\`自身定身 ${selfStunMove.self_stun_rounds} 合\`)`（被 §4.2 #4 改自定身印章击穿）；
     - *(条件必爆)* [apps/mobile-web/tests/v102-first-principles-ux.test.tsx#L245-L249](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v102-first-principles-ux.test.tsx#L245-L249)：`L247` 断言人物页含 `'满血上限'`（若人物页按轨道 B 样稿改为 `全盛 X` 则必爆），`L245` 断言不含 `'力道'`（新增 `hitWeightLabel` 时严禁带 `'力道'` 标签），`L249` 断言 `char-idle-rate-line` 匹配 `/自动增长：实战经验 \+\d+\/时 · 潜能 \+\d+\/时/`。
  3. **已列入 14 份清单中漏标必爆行号的 `5` 份文件**（以及 1 份误报）：
     - [packages/engine/tests/v011-mechanics-and-clarity.test.ts#L532](file:///D:/projects/wuxia-mud/packages/engine/tests/v011-mechanics-and-clarity.test.ts#L532)：漏标 `expect(text).toContain('内伤好转（血上限 +10）')`（被 §4.3 #3 改 `effects.ts` 击穿）；
     - [packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts#L417-L609](file:///D:/projects/wuxia-mud/packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts#L417-L609)：漏标 `L417`（`加力+15`）、`L538`（`敌自损气血 ${expectedActual}`）与 `L569-L609`（战中吃 `凝气散`/`金创药`/`回阳玉髓丹`/`解毒丹` 断言 `内力 +90`/`现内 190/2400`/`现血`/`，满700`/`解除中毒`）；
     - [apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L38](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L38) & [L261](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L261)：漏标 `L38`（`explore-hp-crit-badge` 断言 `血 22/96·危`）与 `L261`（`expect(stage.textContent).toMatch(/点到为止/)`，被 §4.2 #6 删 `spar_win` 的 `点到为止` 击穿）；
     - [apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L43](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L43) & [L268](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v108-prominent-wuxia-guide.test.tsx#L268)：漏标 `L43`（`ui_guide` 断言 `'剩余内力 ÷20（上限 +150）灌入伤害'`，轨道 B 第 4 章删去 `÷20` 将击穿）与 `L268`（`expect(container.querySelector('.ct-sub')).not.toBeNull()`，删 `.ct-sub` 将击穿）；
     - [apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L455](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L455) & [L1146](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v110-ui-stability-and-continuous-spar.test.tsx#L1146)：漏标 `L455`（`切磋(不掉血)`）与 `L1146`（`.nowrap` 子行测试在移除 `.nowrap` 后将空转）；
     - *(校准)* [apps/cli-runner/tests/cli-golden-replay.test.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts) 全文 374 行实测 **0 处**断言旧伤害数字或 `加力+N`（仅需保证不泄 `{...}` 占位符，即可 `0` 改动全绿）。
- **精确修订建议**：将 Spec §6.3 更新为准确的 **`22` 份必迁单测表（引擎 9 + 前端 13，另标 1 份条件触发 `v102`；确认 `prng-hash-formulas`、`v106(引擎)`、`cli-golden-replay` 0 改动）**，补齐全部漏标行号，并决策 `v103:L405`（若保持 `基础N` 而非改 `先天N` 可少破一处强历史约束）与 `v102:L247` 口径。

#### `V114-SPEC-ENG-P1-02` · `combat_prose` 编译通道、模板占位符、战中丹药分支与 `anping-demo` 缺省回退存在 5 处未闭环契约缺口

- **涉及位置**：[v114-design-spec.md §3.1 / §4.2 / §4.3 #3](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md)
- **一手源码核验**：
  1. **`cli.ts` 补丁识别与返回值断层**：[packages/content-schema/src/cli.ts#L476-L483](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L476-L483) 仅按 `node_patches | dialogue_patches | npc_patches | skill_patches | ui_guide` 识别补丁文件，缺少 `|| 'combat_prose' in record`；且 [cli.ts#L599-L639](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L599-L639) `applyPendingPatchesInPlace` 当前仅返回 `string | undefined`（单字段 `uiGuide`），须升级返回 `{ uiGuide?: string; combatProse?: CombatProseBankDef }`，在 `draftWithoutHash` 中按 `...(combatProse !== undefined ? { combat_prose: combatProse } : {})` 条件注入，并参照 [v111-schema-patches-and-guards.test.ts#L108-L165](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts#L108-L165) 补测 `anping-demo` 严格不含 `combat_prose` 键与多 pack 确定性覆写。
  2. **`multi_*` 新占位符未接 `formatProseTemplate` 与 Schema 校验**：`multi_*` 使用 5 个占位符 `{count}`、`{landed}`、`{unit}`、`{parts}`、`{target}`，但现网 [combat.ts#L1028-L1042](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1028-L1042) `formatProseTemplate` 仅替换 `{attacker}/{actor}/{target}/{part}/{weapon}/{move}`；须在 Spec 中显式定义多段模板替换函数与 `schemas.ts` `L1_PROSE_TEMPLATE_INVALID` 白名单校验，杜绝占位符原样泄漏。
  3. **`fx_prose` 遗漏纯回内丹药与解毒丹药**：实查 `wuxia-world` 全部 7 种 `usable_in_combat: true` 丹药包含纯回内（`item_ningqi_powder` 凝气散、`item_med_huichun_san` 回元凝露散）与解毒（`item_med_jiedu_pill` 清心解毒丹），而 `CombatProseBankDef.fx_prose` 仅有 `medicine_outer` 与 `medicine_both`。建议按 `P0-01 Lever 3` 直接复用 7 味丹药 `use_effects` 中既有的纯武侠 `outcome.narrations[0]`（无 `narrative` 时才退回 `fx_prose`），既全覆盖 4 类丹药又省包体。
  4. **`anping-demo` 缺省回退矩阵与击倒态（`hpAfter <= 0`）边界未冻结**：`anping-demo` 无 `combat_prose` 键（且含 `act_liuyun_jici` 绝招与 `item_jinchuang_yao`），Spec 未明确全部字段缺省时的安全回退规则（尤其当 `rel_labels` / `multi_*` / `pivots` / `same_tier_hit` / `fp_tiers` 为 `undefined` 时禁止产出 `undefined` 或空段 `——。`），且当 `hpAfter <= 0` 击倒瞬间须明确跳过 `tier_shifts` 的 `生机一线，随时倾颓`（否则已倒地却描述“随时倾颓”）。
  5. **`effects.ts` 双站点漏标**：[packages/engine/src/effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts) 中 `内伤好转（血上限 +N）` 实际位于 **`L598`（`add_stat`）与 `L658`（`heal_pct`）两处**，Spec §4.3 #3 漏改 `L598`。
- **精确修订建议**：在 Spec §3.1 与 §4.2 补齐 `cli.ts` 识别键/返回结构、多段模板替换与白名单校验、战斗服药复用 `outcome.narrations`、`anping-demo` 完整零空段兜底表（复用 `reg.realms`）与 `hpAfter <= 0` 分支，并在 §4.3 #3 同步修改 `effects.ts:L598 & L658`。

#### `V114-SPEC-ENG-P1-03` · 端到端类型契约、`buildEnergyPlusCycle` 越界 `undefined` 隐患、CLI 缺 `beats` 块与 Wave 1 写白名单缺失

- **涉及位置**：[v114-design-spec.md §4.1 / §4.3 #1/#4 / §5.2 #1 / §5.4 #2 / §6.2](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md)
- **一手源码核验**：
  1. **`state-utils.ts` 漏出 Wave 1 白名单导致 `tsc` 编译失败**：[packages/engine/src/state-utils.ts#L81-L94](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts#L81-L94) `createTextBlock(..., opts?)` 未声明 `actorSide?: 'player' | 'enemy'`，而 Spec §6.2 Wave 1 独占白名单遗漏 `packages/engine/src/state-utils.ts`。须纳入白名单并扩展 `opts`。
  2. **`buildEnergyPlusCycle` 越界索引 `undefined` 风险与 `SET_MP_PLUS` 兼容**：[packages/engine/src/queries.ts#L775-L805](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L775-L805) 若 `currentValue > safeMax`（如更换内功后 `p.fpPlus` 暂未刷新），`currentValue` 不会插入 `uniqueSteps`，按下标查四档词表将得 `-1 -> undefined`！须在映射标签前 `const clamped = clampInt(currentValue, 0, safeMax)` 再匹配下标并兜底 `?? '全力'`；若 `commandType === 'SET_MP_PLUS'` 保持原数字格式避免把法力加点错标成「加力」。同时明确人物页（[PureTextOverlaySheet.tsx#L296](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L296)）直接调用 `buildEnergyPlusCycle(..., '').currentLabel` 获取 `fpTierName`，严禁前端另写一份档位推导。
  3. **CLI `renderer.ts` 无 `beats` 战斗块漏包 `[stamp]`**：[apps/cli-runner/src/renderer.ts#L46-L90](file:///D:/projects/wuxia-mud/apps/cli-runner/src/renderer.ts#L46-L90) 仅 `block.beats?.length > 0` 走第 2 分支（`L50`），而 `combat.ts` 中回合末毒发（`L2205`）、战中吸气（`L2509`）、战中服药（`L2552`）均生成无 `beats` 的 `combat_turn`，会落入第 3 分支 `L88` 直接 `parts.push(sp.text)` 致 `[毒发]` 丢括号粘连！须抽取 `const renderSpanTxt = (sp: TextSpan) => sp.kind === 'stamp' ? \`[${sp.text}]\` : sp.text;` 在 `L50` 与 `L88` 两处复用。
  4. **`TextSpanButton.tsx` 缺 `meta.severity` 空引用隐患**：Spec §5.2 #1 的 `is-${sev[0]}` 在 `span.meta?.severity` 缺省时将抛 `TypeError`，须写为 `span-stamp is-${(span.meta?.severity ?? 'info')[0]}`，且须明确在引擎层或 CSS 中保证相邻印章间有空格/`margin-left: 4px` 间距。

#### `V114-SPEC-ENG-P1-04` · 与 `v1.1.3`（实仓 `combat.ts` 143 行改动）叠加耦合的 3 处高危锚点须显式锁死

- **涉及位置**：[v114-design-spec.md §4.2 / §6.1-6.2](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md) 对照 [v113-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.3/v113-design-spec.md) 及实仓 `git diff packages/engine/src/combat.ts`
- **一手核验结论**：`v1.1.3` 的核心数学（`computeCombatGrowthSettlement`、`save.ts`、`stats.ts`、`cultivation.ts`、`state-types.ts`）与 `v1.1.4` 完全正交、**无架构冲突**；但两版在 `combat.ts` 有 **3 处直接重合的代码行与包体接缝**，若 Spec 不显式设防，Wave 1 极易在重构叙事时引入静默回归：
  1. **回合末毒发记账耦合（`combat.ts` `v1.1.3` `L2242-L2246`）**：`v1.1.3` 在敌毒发处注入了 `const actualPoison = Math.min(c.enemyHp, enemyPoison); c.enemyHp -= actualPoison; addTrackedDamage(c, actualPoison, false);`，紧邻 `v1.1.4` 要重写的 `poisonParts`。Spec 须明文锁定：**`v1.1.4` 重写毒发叙事时严禁删除或旁路 `addTrackedDamage(c, actualPoison, false)`**，并在扣血前记录 `hpBefore` 供伤势跃迁；
  2. **单/多段攻击记账耦合（`resolveSingleStrikeCore` `L1249, L1351-L1405`）**：`v1.1.3` 在入口写入 `enemyAttacksEndured += 1` 并在招架余震(`>1`)/直伤处截齐调用 `addTrackedDamage`。Spec 须明文锁定：**`v1.1.4` 在 `executeSingleStrike` / `runMultiHitLoop` 外层采集 `hpBefore`，严禁在 `resolveSingleStrikeCore` 改动任何记账钩子或 RNG 序列**；
  3. **包体基线与瘦身防双计账**：`v1.1.3` `OPT-113-02`（`runMultiHitLoop` 前缀抽取）与 `OPT-113-07`（合并 `combat.ts` `metaParts`）已提前收割部分旧战报代码体积。Spec §6.1 须明文锁定：**`v1.1.4` 切分支后必须以 `v1.1.3` 正式打标态实测 `code_gzip9` 为 0 点重新记账，绝不可沿用 `v1.1.2 @ a0724cd` 上的旧删除估算**。

---

### P2（非阻断加固与边界细化 — 3 项）

#### `V114-SPEC-ENG-P2-01` · 前端双卡/顶栏/毒发极性/人物页 4 处精细边界口径校准
- **探索顶栏低内力判据（§5.3 #3）**：将「若有门派内功但内力 `< 80%`」改为 `p.maxfp > 0 && p.fp * 5 < p.maxfp * 4`，与 `SEAM-114-01` `maxfp <= 0` 守卫保持同源且避免卸下内功后空内力隐身；
- **我方战斗卡防双伤势词重复（§5.3 #2）**：[PureTextStatusHeader.tsx#L226](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L226) 非危急态右上角已有 `injNode(aHp, aFullHp)`（且被 `v110:L337` 断言 `.vs-r .span-accent`），血条左标若同时印 `气血 · ${injuryShort}` 会造成非危急态同卡重复 2 次相同 4 字伤势词；建议非危急态血条左标保持简洁 `气血`（与敌卡对称），仅危急态右上显 `[气血危急]`、左标显 `气血 · ${injuryShort}`；
- **敌我同回合双毒发极性**：当 `enemyPoison > 0 && playerPoison > 0` 时，建议拆成 2 条带各自 `actorSide`（`'player'` / `'enemy'`）的 `combat_turn` 块（或单块时以我方受创优先设 `actorSide: 'enemy'`），严守 `v110:L393` 丹色左竖线告警极性；
- **全部 6 类 `combat_turn` 显式写 `actorSide`**：包括单招、多段、0 段架势、定身跳过、毒发、吸气/服药，彻底消除 `TextBlockView` 对文本前缀的依赖。

#### `V114-SPEC-ENG-P2-02` · `schemas.ts` 静态门禁收紧建议
- Spec §3.1 #4 对 `combat_prose` 仅拦截 `-?\d+/\d+` 仍可能放过 `-80`、`+16`、`3合` 等裸数字；实测 82 条原创词表全部 `0` 阿拉伯数字，建议在 `schemas.ts` 直接校验 `!(/\d/.test(s))`、校验 `tier_shifts` 键仅允许 `'0'..'10'`，并对 `multi_*` 校验仅允许白名单占位符 `{count}` / `{landed}` / `{unit}` / `{parts}` / `{target}`；
- 另注：实测轨道 B 37 门武功规则中 `芳华养气诀` 落入 `灵动暗劲`（而非调研原文括号示例中的 `浑厚圆融`）；采用 `P0-01 Lever 1` 下沉 `skill_styles` 至 YAML 后，37 门标签可由数据直接精校，零偏差。

#### `V114-SPEC-ENG-P2-03` · `OPT-TOPBAR-TICK` 预留接口的工程预算备忘
- 若用户在 `v1.1.3` 发版汇报后勾选启用 `OPT-TOPBAR-TICK`（顶栏轻量刻度开关），须同时在 `v1.1.4` 校准后预算中为其预留真实 Terser `gz9` 成本（`UiPreferences` 1 布尔 + 「更多」第 4 行控件 + `PureTextStatusHeader` 附显 `formatVitalPair`，实约 `+110 ~ +145 B`，且需保留 `formatVitalPair` 导入不可删），同样受 `code_gzip9 <= 184,120 B < 184,320 B` 硬门禁约束。

---

## 三、全仓 `55` 份单测实查汇总（`22` 份必迁 / `33` 份 `0` 改动）

| 分类 | 文件数 | 精确清单 |
| :--- | :---: | :--- |
| **W1 引擎必迁（`9` 份）** | `9` | `combat.test.ts`（L418-426）、`v011-mechanics-and-clarity.test.ts`（L147-215, **L532**）、`v020-auto-shop-age-reconcile.test.ts`（L318）、`v1011-batch-and-combat-accuracy.test.ts`（**L417, L538, L569-609**, L704-724）、**`v103-human-clarity-and-safety.test.ts`（L258-259）**、**`v104-combat-growth-and-skill-clarity.test.ts`（L679）**、**`v110-deep-bugfixes.test.ts`（L864）**、**`v111-combat-ai-and-risk-guards.test.ts`（L127, L158, L209, L240）**、**`v112-cross-sect-mastery-and-potential.test.ts`（L571）** |
| **W2 前端必迁（`13` 份）** | `13` | `controls-and-combat.test.tsx`（L200-243；注 L97-150 系 mock 选项）、`cr-round1-regressions.test.tsx`（L532-549）、**`storage-and-shell.test.tsx`（L142）**、`v011-clarity-and-rest.test.tsx`（**L38**, L57, **L261**）、**`v101-compass-learn-more.test.tsx`（L104）**、**`v103-human-ux-overhaul.test.tsx`（L228, L404, L405）**、**`v104-minimal-skills-and-combat-ux.test.tsx`（L258, L261）**、`v105-flat-specials-and-combat-help.test.tsx`（L312-327）、`v106-entry-slots-and-special-ux.test.tsx`（L86, L160）、`v108-prominent-wuxia-guide.test.tsx`（L29, **L43**, L44, L243-256, **L268**, L294-300）、`v110-ui-stability-and-continuous-spar.test.tsx`（L336, L387-399, **L455**, L494-496, **L1146**）、`v111-skill-tier-ui-and-combat-deck.test.tsx`（L152-183）、`v112-mastery-ui.test.tsx`（L341-368） |
| **零改动全绿（`33` 份）** | `33` | 全部 `6` 份 `content-schema` 测试、`3` 份 `cli-runner` 测试（含 `cli-golden-replay.test.ts`）、`16` 份引擎测试（含 `prng-hash-formulas`、`save`、`v106`、`v105`、`v108`、`v109`、`v100`、`v102`、`pack2/3` 等）、`8` 份前端测试（含 `v012`、`v020`、`v100`、`v102`、`v107`、`voronoi`、`update-check`、`vite-react-prune`；注 `v102:L247` 仅当人物页删 `满血上限` 时才变为第 `23` 份） |

---

## 四、Round 2 复审准入清单

请 `v114-pm-aesthetic` 在修订 Spec v1.1 时逐项闭环以下 5 项硬要求（完成后直接 `@v114-cr-eng` 复签）：
1. 完整采纳 `V114-SPEC-ENG-P0-01` 的 Terser 校准包体账本与 7 项架构减重杠杆（尤其是 `skill_styles` 下沉 YAML、正则切分战后突破、复用丹药既有 `narrative`、压缩 `combat_prose` 结构、`anping-demo` 复用 `reg.realms`、CSS 清死规则与 `OPT-114-*` 验真铁律）；
2. 将 Spec §6.3 单测迁移表修正为精确的 **`22` 份（引擎 9 + 前端 13，含全部漏标行号）**，并明确 `v103:L405`、`v102:L247`、`v104:L252` 与 `v111:L158/240` 的处理口径；
3. 补全 `V114-SPEC-ENG-P1-02` 的 5 处契约闭环（`cli.ts` 识别与返回、多段 5 占位符与 Schema 校验、丹药复用 `outcome.narrations`、`anping-demo` 兜底与 `hpAfter <= 0` 分支、`effects.ts:L598 & L658` 双站点）；
4. 补全 `V114-SPEC-ENG-P1-03` 的 4 处端到端接口闭环（`state-utils.ts` 纳入 Wave 1 白名单、`buildEnergyPlusCycle` 越界钳制与人物页复用、`renderer.ts` `L50/L88` 双分支 `[stamp]`、`TextSpanButton` 缺省 `severity` 防护）；
5. 显式写入 `V114-SPEC-ENG-P1-04` 与 `v1.1.3` 在 `combat.ts` 的 3 处防回归锁死条款及 `P2-01..03` 细化口径。

---

## 五、Round 2 复审独立实证与终签结论（Spec v1.1，`#1088`）

**Round 2 独立复审裁决：`SPEC-SIGN-OFF: PASS (P0=0, P1=0)`**

### 5.1 R1 全量缺陷逐项闭环实证（`1×P0 + 4×P1 + 3×P2 = 8/8 CLOSED`）

| 缺陷 ID | 级别 | R2 独立一手核验与实测数据 | 闭环判定 |
| :--- | :---: | :--- | :---: |
| **`V114-SPEC-ENG-P0-01`** | **P0** | 全部 7 项减重杠杆已写入 Spec v1.1（§3.1/§3.2/§4.2/§5.1/§6.1）。WSL Node `v22.22.3` + `terser@5.51.4` + `zlib(9)` 实测 Spec v1.1 紧凑 11 键（`rl/rls/st/ts/p/d/m/pv/fx/ft/ss`）战斗核心 + 7 类发块 + `anping-demo` 复用 `reg.realms` 兜底 + 丹药复用 `outcome.narrations[0]` + 战后突破正则切分 + `ss` YAML 查表 + `combat_help` 速览 + `.vs-cap` + 探索顶栏四阶色合并实增 **`+2,356 B`**（与 Spec §6.1 估算 `+2,150 ~ +2,350 B` 高度吻合，较 Spec v1.0 `+3,646 B` 实压 **`-1,290 B`**）；叠加拆旧 `-1,500 ~ -1,600 B` 与覆盖 `~375 KB` 源码的 6 项等价瘦身池 `OPT-114-01..06`（`-750 ~ -950 B`）+ 重锚 `v1.1.3` 打标基线 `B_113` + 每批 `build:pwa` `gz9` 不降反增立即回退硬门禁，终版稳控 `<= 184,120 B < 184,320 B` 路径成立。 | **CLOSED** |
| **`V114-SPEC-ENG-P1-01`** | **P1** | Spec §6.3 已精准更新为 **`22` 份必迁（引擎 `9` + 前端 `13`）+ `33` 份 `0` 改动**，补齐全部漏标行号（`v011:L532`、`v1011:L417/538/569-609`、`v103(eng):L258-259`、`v104(eng):L679`、`v110(eng):L864`、`v111(eng):L127/158/209/240`、`v112(eng):L571`、`storage-and-shell:L142`、`v011(web):L38`、`v101:L104`、`v103(web):L228/404`、`v104(web):L258/261`、`v108:L268`、`v110(web):L455/1146`）；显式保留 `基础N`、`满血上限`、`切磋点到为止`、第 4 章 `÷20`、第 5 章 `越级破防` 与定身免疫 `[回稳]` 印章，保 `v102`/`v103:L405`/`cli-golden-replay`/`prng-hash-formulas` 等 `33` 份 `0` 改动全绿。 | **CLOSED** |
| **`V114-SPEC-ENG-P1-02`** | **P1** | §3.1 补齐 `cli.ts:L482` `'combat_prose' in record` + `{ uiGuide?, combatProse? }` 条件展开 + [v111-schema-patches-and-guards.test.ts](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts) 补测；§4.2.2/§3.1 统一 `tpl(s, vars)` 与 `schemas.ts` 占位符白名单/`!/\d/`/`ts` 键 `'0'..'10'`/`ss` 有效 `skill_id` 门禁；§4.2.7 丹药全复用 `outcome.narrations[0]`；§4.2.8 冻结 `anping-demo` 零空段 `reg.realms` 兜底表；§4.2.4 锁死 `hpAfter <= 0` 击倒短路；§4.3.3 同步修改 `effects.ts:L598 & L658`。 | **CLOSED** |
| **`V114-SPEC-ENG-P1-03`** | **P1** | [state-utils.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts) 已纳入 §6.2 Wave 1 写白名单并扩展 `actorSide`；§4.3.1 `buildEnergyPlusCycle` 先 `clampInt(currentValue, 0, safeMax)`、兼容 `SET_MP_PLUS` 原数字格式并由人物页传 `''` 单源复用；§4.3.4 CLI [renderer.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/src/renderer.ts) 抽 `renderSpanTxt` 覆盖 `L50` 与 `L88` 双分支；§5.2 [TextSpanButton.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextSpanButton.tsx) 写 `(span.meta?.severity ?? 'info')[0]` 并由 CSS 补 `margin-left: 3px`。 | **CLOSED** |
| **`V114-SPEC-ENG-P1-04`** | **P1** | §4.2.9 显式锁死与 `v1.1.3` `combat.ts` 3 处防回归硬约束：① 毒发严禁删除或旁路 `addTrackedDamage(c, actualPoison, false)` 且扣血前采 `hpBefore`；② 外层采 `hpBefore`，严禁改动 `resolveSingleStrikeCore` 记账与任何 RNG 序列；③ 切分支后以 `v1.1.3` 正式打标态实测 `B_113` 重置包体 `0` 点，零双计账 `OPT-113-02/07`。 | **CLOSED** |
| **`V114-SPEC-ENG-P2-01..03`** | **P2** | 探索顶栏低内力判据改为 `p.maxfp > 0 && p.fp * 5 < p.maxfp * 4`；我卡非危急左标仅写 `气血` 防双伤势词重复；双毒发拆 2 块显式写 `actorSide`；6 类 `combat_turn` 全写 `actorSide`；`schemas.ts` 收紧 `!/\d/`；`OPT-TOPBAR-TICK` 更新真实成本 `+110 ~ +145 B`。 | **CLOSED** |

### 5.2 Spec v1.1 新增内容机检实证（WSL Node `v22.22.3` 只读实跑）

1. **YAML 11 键结构与 `37` 门 `ss` 全量对账**：解析 [v114-design-spec.md §3.2](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md) 完整 YAML 块，精确匹配 `11` 顶层键（`rl/rls/st/ts/p/d/m/pv/fx/ft/ss`），共 `80` 条战斗叙事串 + `37` 条 `ss` 流派词 = `117` 串；全量机检 **`0` 阿拉伯数字、`0` 空串、`0` Emoji、`0` 洁净室禁词（`75` 词全扫）、`0` 非法 `ts` 键、`0` 非法占位符与孤立括号**；`37` 条 `ss` 键对照现仓 `wuxia-world.bundle.json` 全部 `49` 门武学：**`37/37` 精确命中全部非基础非 `knowledge` 武学**（`0` 拼写错、`0` 遗漏、`0` 多余；未列入的 12 门恰好为 9 门基础武学 + 3 门 `slot_category: 'knowledge'` 知识类武学）。
2. **`world_gzip9` 与 `anping-demo` 零 diff**：将 Spec v1.1 完整 `combat_prose`（含 37 门 `ss`）+ §3.3 `ui_guide` 修订 + `血煞燃脉` 润色注入紧凑 `wuxia-world.bundle.json`，实测 `world_gzip9` 由 `109,726 B` 升至 **`111,898 B`（净增 `+2,172 B`）**，优于 Spec 估算且远低于 `<= 115,000 B << 262,144 B`；`anping-demo.bundle.json` SHA-256 仍严格为 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`。
3. **多段/0 段绝招与消耗品正则机检**：现仓 `52` 招绝招中 `15/15` 多段绝招按 `weapon_type`（`剑×3 / 刀×5 / 杖×1 / 鞭×1`）+ 空手 `招×5` 全覆盖且零出「爪」；`15/15` 0 段绝招与仅 2 招缺「招名」核对无误；消耗品剥离正则 `/（\+[^）]+）(?=。?$)/` 对现仓 `14` 种消耗品实测 **`11/11` 精准命中且 `0` 漏网、`0` 误伤句号**。
4. **文档卫生机检**：[v114-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md)（`62,248 B`、`53/53` 链接有效）与 [v114-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-control-ledger.md)（`35,517 B`、`44/44` 链接有效）均通过 UTF-8 无 BOM、LF、`0` Emoji、`0` 洁净室禁词核验。

### 5.3 非阻断 P2 实施备忘（3 项，纳入 Wave 1 / Wave 2 CR 必查清单）

以下 3 项细节不构成规范阻断，无需打回 R3，须由 Wave 1 / Wave 2 研发直接落地并在后续代码 CR 中必查关闭：

1. **`V114-R2-MEMO-01`（Wave 2 `tokens.css:L320` 层叠陷阱与真实 CSS `gz9` 校准）**：
   - **层叠必改点**：现仓 [tokens.css#L320](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L320) 存在 `.is-combat .tbk { margin-bottom: 0.5em; line-height: 1.48; }`，其选择器权重 `(0,2,0)` 与 [tokens.css#L174](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L174) 的 `.tbk.i-ct` 相同且声明在后；若 Wave 2 仅改 `.tbk.i-ct` 而不删去 `L320` 的 `line-height: 1.48;`，实时战斗行高仍会被静默覆写回 `1.48`。Wave 2 必须同步将 `L320` 收简为 `.is-combat .tbk { margin-bottom: 0.5em; }` 并删除因 `.sst.is-combat` 去掉 `color: var(--ink2)` 而失效的 `L323` `.is-combat .span-emphasis { color: var(--ink); }`。
   - **CSS 实测校准**：因 Spec v1.1 新增古屏 `.i-ct .span-accent` 虚底线、`.osh .soft-card` 与 `.vs-cap` 3 条规则，在现仓 `index-DWJhTlKv.css`（`4,284 B`）上实测净增 **`+130 B`（`4,414 B`）**，应用上述 `L320/L323` 清理后为 **`+122 B`（`4,406 B`）**（较 §6.1 所写 `+82 ~ +95 B` 高约 `+27 B`）；该 `+27 B` 差额可由 JS 侧 `OPT-114-01..06` 直接覆盖，Wave 2 以总 `code_gzip9 = JS + CSS <= 184,120 B < 184,320 B` 为唯一硬门禁。
2. **`V114-R2-MEMO-02`（Wave 2 `W2-4` `v011-clarity-and-rest.test.tsx:L57` 夹具状态纠偏）**：
   - Spec §6.3 `W2-4` 备注写「`L57` 同步满态 `气血充盈`」，但实查 [v011-clarity-and-rest.test.tsx#L52-L58](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v011-clarity-and-rest.test.tsx#L52-L58) 中 `lateGame` 夹具为 `fullHp: 15000, maxhp: 14200, hp: 14200`（`maxhp < fullHp` 属有内伤态），按 §5.3 #3 规则应断言 `.span-damage` 伤势词 + `[内伤]`（与既有 `L58` `[内伤]` 断言一致），而非 `气血充盈`。
3. **`V114-R2-MEMO-03`（Wave 1 三处编码细节备忘）**：
   - Spec §3.2 删除冗余丹药 2 词后实际叙事词条为 **`80` 串 + `37` 条 `ss` = `117` 串**（文案处仍偶见沿用“82 条”），`schemas.ts` 仅做结构与非空/`!/\d/` 校验，勿硬编码总串数 `82`；
   - 多段 `{unit}` 判定中的 `damage_category` 位于父级 `SkillDef`（`skill.damage_category`）而非 `ActiveMoveDef`，Wave 1 实现须从 `skill.damage_category` 读取；
   - `emitStunTurn` 我方定身与敌方定身的 `actorSide` 极性须在 `v114-immersive-combat-prose-and-craft.test.ts` 中显式断言，确保与 Wave 2 `TextBlockView` 左竖线色一致。
