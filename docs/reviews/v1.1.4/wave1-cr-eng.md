# `wuxia-mud` `v1.1.4` Wave 1 独立工程、契约、PRNG、`v1.1.3` 防回归与 `OPT-114` 代码级交叉审查报告

- **审查对象**：`v1.1.4` Wave 1 落地实现（分支 `feat/v1.1.4-pure-prose-and-aesthetic-harmony`，基线 `main @ f9af137`，交接 `#1111`，未提交/未推送）
- **对照基准**：冻结规范 [v114-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.4/v114-design-spec.md)（Spec v1.1）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.4/spec-cr-eng.md)（含 `MEMO-01..03`）与 `main @ f9af137`（`v1.1.3` 正式上线基线 `B_113 = 184,106 B`）
- **独立审查员**：`v114-cr-eng`（严格只读产品源码/YAML/测试/`workspace/`，独占写入本报告）
- **合规自检**：纯文本 Markdown（UTF-8 无 BOM / LF / `0` Emoji / `0` 洁净室禁词）

## 终审签字裁决（Round 2 终签确认）

- **Round 2 终签结论（`#1120`）**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0, P2=3)`**
- **审查结论**：R1 已逐行核验 `git diff main` 全部 `35` 份改动 + `2` 份新增文件；R2 已独立复核 `#1120` 针对 `v114-cr-aesthetic` 2 项 P1 + 3 项 P2 的全部修补（`combat.ts`、`patches.yaml`、`v114-pure-prose-and-harmony.test.ts`、`v111-schema-patches-and-guards.test.ts`），并在 WSL 实跑全量门禁、`anping-demo` 300 种子实战压测与 `WXM1` / 导出零丢失核验。R2 保持 `code_gzip9 = 184,079 B <= 184,080 B`（较 `B_113 = 184,106 B` 净降 **`-27 B`**，余 `+241 B`）、`world_gzip9 = 112,056 B`、`anping-demo` SHA-256 严格 `0` diff、`0` PRNG 漂移、`v1.1.3` 三锁完好，批准 Wave 1 封存并放行进入 Wave 2（详见 §四）。

---

## 一、一手 WSL 门禁与实测复核总表

| 核验维度 | 独立实跑命令 / 脚本 | 一手实测结果 | 判定 |
| :--- | :--- | :--- | :---: |
| **分支、提交态与 `/ws` 治理** | `git branch / rev-parse / status` + `ws.py doctor` | 分支 `feat/v1.1.4-pure-prose-and-aesthetic-harmony`，`HEAD === main === f9af137`（0 commit / 0 push）；`/ws doctor`：`Doctor OK: 0 errors, 0 warnings.` | **PASS** |
| **零触碰资产与 `anping-demo` 冻结** | Node SHA-256 + 文件清单审计 | [anping-demo.bundle.json](file:///D:/projects/wuxia-mud/packages/content-schema/dist/anping-demo.bundle.json) SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（严格 `0` diff，不含 `combat_prose`）；`content/core/**`、`content/packs/anping_demo/**`、`apps/mobile-web/**`、`formulas.ts`、`save.ts`、`auto.ts`、`prng.ts`、`package.json`、`pnpm-lock.yaml` 全为 `0` diff | **PASS** |
| **编码与洁净室/零图形卫生** | `check-cleanroom.mjs` + `check-zero-graphics.mjs` + 36 文件字节扫 | Cleanroom `168` 文件 `0` 违规；Zero-Graphics `5` 清单 + `96` 文件 `0` 违规；`36/36` 改动/新增产品与测试文件 `0` BOM、`0` CRLF、`0` Emoji | **PASS** |
| **内容 Lint、全仓 Typecheck 与 ESLint** | `wsl-pnpm.sh run content:lint && -r typecheck && run lint` | `content:lint` 双包全绿（`anping-demo` 3/2/8/6/2，`wuxia-world` 44/59/49/82/59）；`4/4` 包 `tsc --noEmit` 全绿（含 `apps/mobile-web` 零类型断裂）；`eslint .` `0` errors / `0` warnings | **PASS** |
| **Wave 1 三包全量单测** | `wsl-pnpm.sh --filter @wuxia/{content-schema,engine,cli-runner} test` | **`37/37` 测试文件，`251/251` 用例 100% PASS**（`content-schema` `6/33`、`engine` `27/209`、`cli-runner` `4/9`） | **PASS** |
| **战斗平衡门禁（PRNG / 数学零漂移）** | `wsl-pnpm.sh run content:balance-check` | `[Gate-M6 Aggregate] bouts=786, draws=0 (0.00%), anomalies=0`，`[BALANCE-GATE-OK]` | **PASS** |
| **产物体、包体红线与零 Zod 泄漏** | `node scripts/check-pwa-artifacts.mjs --all` | **`code_gzip9 = 184,076 B < 184,320 B`**（`index-Dfnt9RDB.js = 179,792 B` + `index-DWJhTlKv.css = 4,284 B`，较 `B_113 = 184,106 B` 净降 **`-30 B`**，余 **`+244 B`**）；**`world_gzip9 = 112,068 B <= 262,144 B`**；`sw_sri = 6/6 verified (0 mismatches)`；`zod_leaks = 0`；`CAP = 5 files (sw_files=0)` | **PASS** |
| **独立实时压测（`anping-demo` + 毒锁 + 存档 + 导出）** | WSL `tsx` 独立脚本实跑 | `anping-demo` `300` 种子 `1,955` 条 `combat_turn`（`299` 绝招 / `61` 吸气 / `10` 服药 / `300` KO）`0` 抛错、`0` 空段、`0` `undefined`、`0` 裸数、`100%` 显式 `actorSide`；`WXM1` & `SaveEnvelope v1` 战中往返 `schema_version=1` 且续打 `3` 合事件/RNG `0` 漂移；公共导出较 `main` `0` 丢失 | **PASS** |

---

## 二、逐模块代码级深度核验（明确结论）

### 2.1 数据契约、Schema 校验与 `anping-demo` 零 diff（`packages/content-schema` + `content/packs`）

- **[types.ts#L774-L863](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L774-L863)**：`CombatProseBankDef` 精确定义 11 短顶层键（`rl/rls/st/ts/p/d/m/pv/fx/ft/ss`），并在 `PackPatchesDef` 与 `ContentBundle` 挂为可选字段 `combat_prose?: CombatProseBankDef`。
- **[cli.ts#L477-L590, L621-L995](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts#L477-L590)**：补丁识别已补 `|| 'combat_prose' in record`；`applyPendingPatchesInPlace` 升级返回 `{ uiGuide?, combatProse? }` 并用 `structuredClone` 按 pack 声明序确定性覆写；`draftWithoutHash` 条件展开 `...(combatProse !== undefined ? { combat_prose: combatProse } : {})`，彻底隔离 `anping-demo`。
- **[schemas.ts#L35-L188, L2526-L2551](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L35-L188)**：`CombatProseBankDefSchema`（`.strict()`）完整门禁全部字符串非空、`!/\d/`、`0` Emoji、非 `m` 字段禁 `{`/`}`、`m[0..4]` 占位符严格白名单 `{count, landed, unit, parts, target}`、`ts` 键仅允许 `'0'..'10'`、`ss` 校验有效非基础 `skill_id`（并对不含 `pack3_jianghu_finale` 的子包做恰当豁免），按 `MEMO-03` 未硬编码总串数 `82`。
- **[anping_town/patches.yaml#L27-L140](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L27-L140)** & **[pack2_sects/skills.yaml#L932](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml#L932)**：词库与 Spec v1.1 §3.2 逐字一致（`80` 条叙事 + `37/37` 非基础非知识类 `ss`），`ui_guide` 保留第 4 章 `÷20` 与第 5 章 `越级破防`，`血煞燃脉` 去除 `8%` 裸数。

### 2.2 战斗核心、PRNG 与 `v1.1.3` 三道防回归硬锁（`packages/engine/src/combat.ts`）

- **§4.2.9 锁 1（回合末毒发记账）**：[combat.ts#L2209-L2257](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2209-L2257) 扣血前采集 `enemyHpBefore` / `playerHpBefore`，敌毒发原样保留 `const actualPoison = Math.min(enemyHpBefore, enemyPoison); c.enemyHp -= actualPoison; addTrackedDamage(c, actualPoison, false);`，双边毒发拆分为 2 块且分别显式写入 `actorSide: 'player' | 'enemy'`；敌毒发击倒（`enemyHp=15, delta=40`）实测正确短路输出 `周教头余毒发作——颓然委地，再无还手之力。 毒发`，无 `[敌垂危]` 污染。
- **§4.2.9 锁 2（`resolveSingleStrikeCore` 记账与 RNG 零漂移）**：[combat.ts#L1265-L1475](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1265-L1475) 完整保留入口 `enemyAttacksEndured += 1`、招架余震 `if (chipDamage > 1) addTrackedDamage(...)`、直接命中 `addTrackedDamage(c, actualDmg, true)` 及全部 RNG 调用序列（`rollPick`/`rollInt`/`computePhysicalDamage`/`rollFloat`）；`self_hp_cost_pct`（`L1787-L1790`）仍严格不计入 `addTrackedDamage`；`pickDet`（`L870-L879`）纯 `Math.imul` 零 PRNG 消耗；`hpBefore` 全部在 `executeSingleStrike`（`L1579`）与多段外层（`L1867`）采集。
- **§4.2.9 锁 3（基线锚定与公共导出）**：[formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts) `0` diff，`computeDamageProseTierIndex` 导出保留；`CombatGrowthSettlement.summaryText` 单源保留，[combat.ts#L2092](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2092) 用 `splitRegexSpans(msg, /(突破 \d+ 级！)/, 'accent', kind, meta)` 原位古金高亮。
- **核心叙事细节核验**：`computeRelativeDamageTier`（`L854-L864`）、`bothRigidArmed` 招架硬兵刃隔离（`L1519-L1525`）、`15/15` 多段 `{unit}` 读取父级 `skill.damage_category`（`L1915-L1920`，闭环 `MEMO-03`）、`zhR`（`L847`，`1->一`、`2->两`）、`hpAfter <= 0` KO 短路（`L1515, L1536, L2234`）、`fxMask` 5 位映射与 `cp.fx[3..7]` / `FX_FB[0..4]` 100% 对齐、`emitPostureTurn` 3 拍（`opening`/`exchange`/`posture`）与 2 招缺名眉标补全、`emitStunTurn` 双边 `actorSide` 与 `[定身·余X合]`/`[定身·本合]`、吸气与 7 味丹药复用 `outcome.narrations[0]`、以及 `SEAM-114-02` `<= 19` 汉字当量宽尺守卫均实现严密。

### 2.3 战外引擎单源、CLI 与跨文件 `OPT-114` 等价瘦身逐行审计

- **[protocol-types.ts#L35-L83](file:///D:/projects/wuxia-mud/packages/engine/src/protocol-types.ts#L35-L83)** & **[state-utils.ts#L98-L108](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts#L98-L108)**：扩展 `'parry' | 'stamp'` 与 `actorSide?: 'player' | 'enemy'`；核查 `packages/engine/src/` 全部 `12` 处 `createTextBlock` 调用点均无透传 `undefined` 属性键。
- **[queries.ts#L773-L807](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L773-L807)** & **[engine.ts#L533](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L533)**：`buildEnergyPlusCycle` 先 `clampInt(currentValue, 0, safeMax)` 再匹配档位下标并兜底 `'全力'`，实测 `9/9` 边界矩阵（负值、越界、上限 `0/1/2/30`、`prefix=''/'加力'`、`SET_MP_PLUS`）全通过；`formatConsumableEffectBrief`（`queries.ts:L426`）`解负面` → `祛毒解厄`；`engine.ts:L533` 同步运劲回执。
- **[effects.ts#L315, L566, L591](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L315)** & **[forge.ts#L35-L115](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts#L35-L115)**：`effects.ts` `add_stat` 与 `heal_pct` 双站点同步改为 `内伤平复 +N`（`resolveVitalSpec` 经逐行核对保持 `forSim=true/false` 对 `fp`/`mp`/`maxfp`/`maxmp` 边界 100% 等价）；`forge.ts` 删 `descFmt` 第 6 列，`handu` 摘要与本命神兵 `desc` 按 Spec §4.3.2 落地。
- **[apps/cli-runner/src/renderer.ts#L31-L95, L158](file:///D:/projects/wuxia-mud/apps/cli-runner/src/renderer.ts#L31-L95)**：`renderSpanTxt` 同时覆盖 `L53`（有 `beats` 块）与 `L93`（无 `beats` 的毒发/吸气/服药块），`L158` 更新为 `切磋点到为止（禁耗丹药，收手必成）`。
- **全量跨文件 `OPT-114` 等价瘦身核查**：逐行核验 [registry.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/registry.ts)、[batch.ts](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts)、[bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts)、[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts)、[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts)（含 `evalPracticeHardGate` 与 `runMultiStudyInPlace`）、[ending.ts](file:///D:/projects/wuxia-mud/packages/engine/src/ending.ts)、[formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts)、[hash.ts](file:///D:/projects/wuxia-mud/packages/engine/src/hash.ts)（`for..of` + `String.fromCodePoint` UTF-8 编解码等价）与 [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts)（`resolveSlotSkillCore` 合并玩家/NPC 槽位解析，严保 `basic_parry` 基底与零数值偏移）。导出比对确认 **`0` 丢失导出**，仅净增 6 个合法导出（`CombatProseBankDef`、`CombatProseBankDefSchema`、`ALLOWED_MULTI_PROSE_PLACEHOLDERS`、`validateMultiProseTemplatePlaceholders`、`computeRelativeDamageTier`、`evalPracticeHardGate`）。

### 2.4 单测迁移完整性与无弱化审查

- 逐行核验全部 `10` 份迁移引擎测试（Spec §6.3 `W1-1..W1-9` + `v1.1.3` 合入后的 `v113:L413` `敌自损气血 164` → `燃脉自损`）及 `pack2-sects-bundle.test.ts:L366`（同步 `血煞燃脉` `desc` 去 `8%` 并增补 `self_hp_cost_pct === 0.08` 强断言）：全部核心数值/状态/防作弊断言（`fp` 实扣、`playerStunRounds`/`StunImmunityRounds`、丹药血/内/解毒真实状态变化、`frameSnapshot.actorFullHp`、`v1.1.3` 毒伤与自损追踪）均完整保留或加强，`0` 断言弱化。
- 新增套件 [v114-pure-prose-and-harmony.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v114-pure-prose-and-harmony.test.ts)（15 组）、[v114-renderer-stamps.test.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/v114-renderer-stamps.test.ts)（2 组）与 [v111-schema-patches-and-guards.test.ts#L242-L325](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts#L242-L325) 覆盖了全部高风险边界。

---

## 三、非阻断 P2 工程备忘（3 项，无需打回 Wave 1）

1. **`W1-ENG-P2-01`（`OPT-114` 超出 Spec §6.2 窄白名单的 9 份引擎/注册表文件留痕）**：为换取 `-30 B` 净瘦身（`184,076 B`），Wave 1 将等价去重扩展至 [registry.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/registry.ts)、[batch.ts](file:///D:/projects/wuxia-mud/packages/engine/src/batch.ts)、[bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts)、[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts)、[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts)、[ending.ts](file:///D:/projects/wuxia-mud/packages/engine/src/ending.ts)、[formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts)、[hash.ts](file:///D:/projects/wuxia-mud/packages/engine/src/hash.ts) 与 [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts)。经本轮逐行复审全部语义等价且零回归、零丢导出，故不要求回退；后续 Wave 2 应严格锁定在 `apps/mobile-web/{src,tests}/**` 内收口，不再额外跨包大范围重构。
2. **`W1-ENG-P2-02`（两处轻度防御性编码备忘）**：① [state-utils.ts#L108](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts#L108) `Object.assign({ id, seq, kind, spans }, opts)` 在现仓 12 处调用点均安全，但后续若外部传入显式 `undefined` 键会保留在对象键集中；② [combat.ts#L989](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L989) `'atk hit str agi'.includes(k)` 对当前 9 个 `CombatStatusKind` 零误判，若未来扩展短名称状态枚举需改回显式匹配或前后补空格。
3. **`W1-ENG-P2-03`（敌方 `fp_drain` 印章措辞与 `dist-cap` 刷新备忘）**：① 现仓 6 名 NPC 持有 `两仪归元功 / 化气卸锋`（`fp_drain: 140`），敌方吸/扣我方内力时按 Spec §3.2 单一词条 `fx[6]` 仍贴 `[震散敌息]`（严格符合 Spec v1.1，可留作后续润色项）；② 当前 `apps/mobile-web/dist-cap` 仍停留在 `v1.1.3` 旧世界包（`wuxia-world.55b2926f0ca1.json`），系 Wave 1 不碰 `mobile-web` 预期状态，Wave 2/3 发版前须一并执行 `pnpm run build:cap` 同步双端资产。

---

## 四、Round 2 快速工程复核与终签实证（`#1120`）

**Round 2 终签结论：`WAVE1-SIGN-OFF: PASS (P0=0, P1=0, P2=3)`**

1. **R2 源码改动逐行核验（零新文件、零白名单漂移、零 PRNG/平衡风险）**：
   - [combat.ts#L870-L881](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L870-L881)：`pickDet` 改为纯无符号 32 位算术 `(((seq + 1) * 31 + (round + 1) * 13 + hpAfter * 7 + salt) >>> 0) % pool.length`，严格 `0` PRNG 消耗；`st` 传 `(0, c.round, 0, isP ? 0 : 1)` 因 `13 ≡ 1 (mod 3)` 保证相邻回合索引严格递增不碰撞；
   - [combat.ts#L1550-L1584, L1925](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1550-L1584)：多段槽 B 修正为 `${multi[1] > 1 ? '连中' : '命中'}${cnt}`、`mIdx` 修正为 `landed >= 2 && landed * 2 >= attempted ? 1 : landed > 0 ? 2`、Beat 3 宽守卫简化为 `else if (slotC && (has2 || over(slotC)))`，均不触碰 `resolveSingleStrikeCore`、`addTrackedDamage` 或任何 RNG；
   - [anping_town/patches.yaml#L78-L90](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L78-L90)：5 条重招架精炼至 11 字（逗号后 `<= 6` 字）、`m[1][0]` 改 `已挨{landed}{unit}`、`pv[2][1]` 改 `眼前微暗，须急谋脱险`，全量 `0` 数字/`0` Emoji/`0` 禁词；
   - [v114-pure-prose-and-harmony.test.ts#L1044-L1143](file:///D:/projects/wuxia-mud/packages/engine/tests/v114-pure-prose-and-harmony.test.ts#L1044-L1143) 新增 Test 16（16a/16b/16c）与 [v111-schema-patches-and-guards.test.ts#L325](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts#L325) `15_000ms` DrvFS 防抖超时核验无误。
2. **R2 一手 WSL 复跑实证**：
   - `check-pwa-artifacts.mjs --all`：**`code_gzip9 = 184,079 B <= 184,080 B < 184,320 B`**（`index-euprHQg1.js = 179,795 B` + `index-DWJhTlKv.css = 4,284 B`，较 `B_113 = 184,106 B` 净降 **`-27 B`**，余 **`+241 B`**）；`world_gzip9 = 112,056 B <= 262,144 B`；`sw_sri = 6/6 verified (0 mismatches)`；`zod_leaks = 0`；
   - `anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff）；`36/36` 文件 `0` BOM/`0` CRLF/`0` Emoji；Cleanroom `168` 文件 `0` 违规；Zero-Graphics `5+96` `0` 违规；`/ws doctor`：`0 errors, 0 warnings`；
   - `content:lint`（`wuxia-world` hash `0c7d1af945e6…`）、`4/4` `typecheck`、`eslint .`（`0/0`）、`@wuxia/engine`（`27/27` 文件 `210/210` 用例）与 `@wuxia/content-schema`（`6/6` 文件 `33/33` 用例）全绿；独立 `tsx` 复跑 `anping-demo` 300 种子 `1,955` 块 + 毒伤溢出 KO 锁 + `WXM1` 战中往返 + 公共导出比对（`0` 丢导出）+ `buildEnergyPlusCycle` 9/9 矩阵全 PASS。
