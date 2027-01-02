# `wuxia-mud` `v1.1.6` Wave 1 独立工程、Schema、引擎、平衡与包体审查报告（CR — Engineering）

- **审查结论**：**`WAVE1-SIGN-OFF: FAIL (P0=0, P1=1, P2=3)`**
- **审查对象**：`#1217`（`v116-wave1-dev` Wave 1 全量交付，共 40 份修改/新增业务与测试文件 + `/ws` 任务 `20270102_v116_wave1_schema_content_engine_slimming`）
- **对照基线**：Spec v1.2（[v116-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-design-spec.md)）+ 仓内附表 A~E（[v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md)）
- **审查角色**：`v116-cr-eng`（严格只读，零业务代码/YAML/测试改动）

---

## 一、总体工程评判与独立门禁复跑实测

Wave 1 整体实现质量非常扎实：**0 项 P0 缺陷**，Step 0 包体瘦身、三支柱引擎实现、`SaveEnvelope v1` / `WXM1` 老存档兼容、`anping-demo` 字节冻结、原 `786/0/0` 平衡零漂移与新增 `Gate-M5F` 92 场自动化验真全部独立复跑通过。

唯一阻断项为 1 处 YAML 数据一致性错误（**`ENG-W1-P1-01`**，`rumor_p3_liuling_campaign` 两处 `hint` 地名与实际房间名不符），因 Wave 2 严禁修改 `content/**` 且 Wave 3 为发布冻结，必须在 Wave 1 封存前修正并重编 `wuxia-world.bundle.json` 及刷新 `dist-pwa`/`dist-cap`。

### 独立 WSL 门禁全量复跑实测（全部 `EXIT=0`）

| 门禁命令 | 退出码 | 独立实测关键指标 |
| :--- | :---: | :--- |
| `content:lint` | `0` | `anping-demo` (3/2/8/6/2) + `wuxia-world` (nodes=44, npcs=63, skills=49, items=84, dialogues=59) |
| `-r typecheck` | `0` | 4/4 workspace 包全绿 |
| `lint` | `0` | ESLint 0 errors / 0 warnings |
| `-r test` | `0` | 4/4 包、**62/62 文件、387/387 用例 100% 全绿**（`content-schema` 6/33、`engine` 29/221 含新 `v116` 6/6、`cli-runner` 4/9、`mobile-web` 23/124 零改动全绿） |
| `content:balance-check` | `0` | 原 **`786/0/0`** 零漂移 + 新增 **`Gate-M5F` 92 场 0 平 0 异**（悬赏 T1~T4 胜率 75%~100%、6.1~13.1 合；护镖 1~4 档与 235.8 万满级 vs 大镖胜率 75%~100%、6.0~9.3 合） |
| `check:cleanroom` | `0` | 173 文件 0 违规 |
| `check:zero-graphics` | `0` | 5 manifests + 97 文件 0 违规 |
| `check:pwa-artifacts -- --all` | `0` | **`code_gzip9 = 183,209 B <= 183,500 B < 184,320 B`**（JS `178,847 B` + CSS `4,362 B`，较 v1.1.5 净降 `-882 B`）；**`world_gzip9 = 119,733 B <= 262,144 B`**；**`sw_sri = 6/6` (0 mismatches)**；**`zod_leaks = 0`**；`dist-cap` 5 files / 0 sw |
| 冻结基线与卫生核验 | `0` | `anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（0 diff、0 新顶层键）；禁改路径（`apps/mobile-web/**`、`apps/cli-runner/**`、`content/core/**`、`content/packs/anping_demo/**`、`vite.config.ts`、`pnpm-lock.yaml`、`package.json`）严格 0 diff；40 份变动/新增文件 0 BOM / 0 CR / 0 Emoji；`/ws doctor` 0 errors / 0 warnings |

---

## 二、逐项深度代码与数据核验

### 1. Step 0 包体瘦身与 Schema 扩展（PASS）
- [types.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts)、[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts)、[cli.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/cli.ts)、[registry.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/registry.ts)：
  - 4 项可选扩展（`world_copy` / `bounty_pool` / `rumor_guides` / `combat_prose.pt`）均未加 `.default(...)`，`cli.ts` 做顶层 patch 键探测与条件展开，`registry.ts` 零 Zod 引入（`zod_leaks = 0`）；
  - L2a 完整校验了 `bounty_pool` 兵器槽位/兵种、技能槽位/兵种、ID 去重、`name`/`title` `<= 6` 字，以及 `rumor_guides` 键存在于 `rumorTextById`、`title <= 8` 字、`node_id`/`npc_id`/`when` AST 引用。
- 文案搬迁保真度自动化逐条比对：
  - `world_copy.ed`（11 条）、`es`（4 条）、`fp`（50 阶）、`ui`（13 条）、`m`（26 条）共 **104/104 条与 `HEAD` 源码逐字节 100% 一致**；
  - [forge.ts](file:///D:/projects/wuxia-mud/packages/engine/src/forge.ts)：`lastIdx = 49` 常量固化、`validateCustomWeaponBaseName`（`L71/L79`）与 `FORGE_TRIAL_HINT`（`L212`）完整保留在 JS；
  - [cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts) & [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts)：5 处 `demo/mock` 关键字兜底全部锁定；
  - [hash.ts](file:///D:/projects/wuxia-mud/packages/engine/src/hash.ts)：使用 `globalThis.TextEncoder` 与 `new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })`，未改 `tsconfig.json`，`v116` 单测已覆盖 `\uFEFF` BOM 往返与非法字节抛错；
  - [combat.ts#L1091](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1091)：`getInjuryText` 已导出（`L-B2` 就绪）。

### 2. 支柱一：悬赏 24 流派真决斗 × 4 档护镖 × 沈少游当铺 × 挂机盘缠（PASS）
- [bounty.ts](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts)：
  - 精准落地 `sp = clampInt(Math.ceil((targetEffLv * 2) / 3), 1, 255)` 与 `b = clampInt((targetEffLv - sp) * 2, 1, 255)`，全区间 `1..382` 恒等通过；
  - 全流派必写同档 `unarmed`、`r_liuxia`/`e_liuxia` `min_tier: 3`、2 档起 `ai_profile: 'master'`、`fp = maxfp = eff * 8`、`fp_plus <= 50`、`pdef <= 115`、持兵 `atk = Math.max(scaledAtk, weaponAtk + 6)`；
  - 快缉白名单实测精确收敛 7 大室外畅达点（`anping_north_road`, `central_north_pass`, `hanmei_pass`, `yuntai_foot`, `zhenyuan_gate`, `chilian_post`, `xuanying_ferry`），且均双向无门控；
  - 保留 `* 18` 赏银基准 + 正邪对称 `+15%`（同步 [queries.ts#L927-L929](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L927-L929) `'魔道恶名，暗榜悬赏赏银 +15%'`）+ 5 环连缉 `[1.0, 1.1, 1.2, 1.3, 1.5]` + 弃单清零 + `BOUNTY_GOLD_CAP = 25_000` + `SaveEnvelope v1` 可选字段 `archId?`/`streakRank?` 老档兼容；
  - [queries.ts#L639](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L639) 豁免动态悬赏 `duelConfirmSpec`，[stats.ts#L688](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L688) 对 `can_spar === false` 消除「建议先切磋试探」穿帮。
- 4 档护镖与沈少游当铺：
  - `pack2_sects/npcs.yaml` 沈少游 `mode: both` + `pack3_jianghu_finale/{items,npcs,patches}.yaml` 2 件赃物与 4 档护镖匪首全字段与附表 B 100% 吻合（选项精简至 19~23 字合规 `L1_GATE_M1_VIOLATION <= 24`）；
  - [combat.ts#L207](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L207) 将 `npc_p3_escort_bandit_` 纳入 `0.4x` 重复决斗缩放；
  - [combat.ts#L2203](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2203) 精确实现 `npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || (npc.role_tag === 'hostile' && !npc.is_boss)`，单测实证拦路山魁输出溃逃而归墟黑衣剑尊保留抱拳退走；
  - [clock.ts#L128](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L128) `36 * (1 + 0.3 * rEff + 0.015 * r2) * paceScale`，`r=0` 仍恒 `36`。

### 3. 支柱二：统一 BFS 地图指引与 29 条 `rumor_guides`（1 项 P1）
- [navigation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/navigation.ts)：
  - `planTravelRoute`、`selectMapGuidance`、`selectQuickLandmarks` 均为纯只读无副作用函数，原 `selectNextStepHint` 零变动；
  - `FLY_MIN_SAVED_STEPS = 2`、室内禁飞先引导 1 步出门（`往X出门可飞`）、不可达 `暂未通路，需先寻前置信物`、P0>P1>P2 排序、0 悬赏 0 传闻新开局返回 `{ targets: [], active: null }`、`SkillTeacherHint.nodeId`（[queries.ts#L1107](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L1107)）均精准实现；
  - 29 条 `rumor_guides` 统一固化在 `pack3_jianghu_finale/patches.yaml`（但 `rumor_p3_liuling_campaign` 有 2 字地名错别字，见 `ENG-W1-P1-01`）。

### 4. 支柱三：战斗 `pt?: [number, number]` 与机械状态真源（PASS）
- [combat.ts#L1105-L1140,L1611-L1660,L1895,L2607,L2631](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1105-L1140)：
  - 12 枚态势码三态协议（`1..12` 覆写 / `0` 保持前拍 / `hp <= 0` 转 `-1` 清零）完全在战报帧瞬态派生，0 PRNG 调用、0 `ActiveCombatState` 字段、0 存档改动、0 伤害/命中公式扰动；
  - 核实 `computeInjuryTierIndex`（[formulas.ts#L242](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts#L242)）中 `tier >= 6` 精确等价 `< 40%`（即 `getInjuryScaleIndex >= 4`），故 `combat.ts:L1649` 的 `relTier >= 3 || (prevTier < 6 && nextTier >= 6)` 与 Spec v1.2 附表 D 严格数学等价；
  - 码 `8 运劲蓄势` 具 `fpSpent > 0 && maxFpPlus > 0 && fpSpent >= maxFpPlus * 0.67` 守卫（传入实际消耗 `fp` / `strikeFp`）；0 段自益发 `[8, 0]`/`[0, 8]`，吸气/服药发 `[12, 0]`，`emitPoison`/`emitStunTurn` 默认 `[0, 0]`（KO 侧自动转 `-1`）；
  - `寒毒`（仅 `sourceName === '寒毒'`）与 `自滞`/`定身`（只读 `*StunFromTarget`，不改写持久化字段）实现精确无误。

### 5. 补充修改的 3 份既有测试专项审查（PASS，无弱化断言）
- [pack2-sects-integration.test.ts#L342,L353-L354](file:///D:/projects/wuxia-mud/packages/engine/tests/pack2-sects-integration.test.ts#L342)：该用例测试悬赏「接单->击杀->交单计数」闭环，原夹具给英雄配了 160 级拳脚/轻功/招架（推高悬赏目标至 3/4 档）却漏配 `basic_force` 且循环只补 `hp` 不补内伤上限 `maxhp`。新武装 `master` AI 流派造成真实内伤导致无甲测试夹具被反杀。补齐 `basic_force = 160` 与循环同步复位 `maxhp = dr.fullHp` 属正当夹具修正，**未弱化任何业务断言**。
- [v115-puretext-status-engine.test.ts#L243](file:///D:/projects/wuxia-mud/packages/engine/tests/v115-puretext-status-engine.test.ts#L243)：`combat_prose` 精确键集合新增第 15 键 `'pt'`，属 Spec v1.2 必然同步（Spec 表中漏列该文件，Wave 1 开发者主动补迁正确）。
- [v100-full-hero-systems.test.ts#L653,L694](file:///D:/projects/wuxia-mud/packages/engine/tests/v100-full-hero-systems.test.ts#L653)：仅同步注释/标题 `15,000 -> 25,000`，符合 Spec v1.2 §3.5 要求。

---

## 三、分级问题清单

### P0（0 项）
无。

### P1（1 项，须在 Wave 1 封存前修正并重编包体）
- **`ENG-W1-P1-01`**（同步 `PM-P1-01`）：[content/packs/pack3_jianghu_finale/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/patches.yaml) 中 `rumor_guides.rumor_p3_liuling_campaign` 两处 `hint` 地名与 `wuxia-world.bundle.json` 实际节点名不一致：
  1. `shuanglang_cove` 实际节点名为 **`霜狼坞`**，当前 `hint` 误作 `破霜狼坳` -> 修正为 **`破霜狼坞`**；
  2. `tieji_slope` 实际节点名为 **`铁棘坡`**，当前 `hint` 误作 `破铁脊坡` -> 修正为 **`破铁棘坡`**。
  - 修正后须重跑 `content:build`、`content:lint`、`build:pwa`、`build:cap` 与 `check:pwa-artifacts -- --all`，确保 `wuxia-world.bundle.json` 与双端产物哈希同步更新且 `anping-demo.bundle.json` 仍 0 diff。

### P2（3 项非阻断优化建议，可在本次 R2 顺手带入）
1. **`W1-P2-01`**（[combat.ts#L1616-L1626](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1616-L1626)）：计算敌方 `maxFpPlus` 时手动 8 行重算了 `enemyForceEffLv`（且对仅配 `basic_force` 的 NPC 少除 2），而 `enemyEff`（`EnemyCombatStatsResolved`）已直接带有经 `resolveSlotSkillCore` 算好的 `enemyEff.forceEffLv`。改为直读 `enemyEff.forceEffLv` 既更准确又能额外省约 `~40 B` gzip 包体。
2. **`W1-P2-02`**（[navigation.ts#L31-L35](file:///D:/projects/wuxia-mud/packages/engine/src/navigation.ts#L31-L35) & [bounty.ts#L221-L228](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L221-L228)）：`findBestFlyHop` 决胜条件可顺手补全安全区优先与 `anchor_id` 字典序（与 Spec §3.3 完整对齐）；`nearVisitedAnchor` 当前检测 `n -> anchor` 出口，若未来引入单向门控室外点建议改为反查 `anchor -> n` 入口。
3. **`W1-P2-03`**（[bounty.ts#L113](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L113)）：`look_desc` 中 `(${bounty.targetTitle})` 改为全角 `（${bounty.targetTitle}）` 以统一纯中文排版。

---

## 四、Wave 1 R2 秒签条件
修正 `ENG-W1-P1-01` 两字地名并重编验证 `content:build`/`content:lint`/`build:pwa`/`build:cap`/`check:pwa-artifacts -- --all` 后，本审查官即可在 R2 快速复核签发 **`WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**。

---

## 五、R2 最终复审签字记录（针对 `#1224` Wave 1 R2 交付）

- **最终签字结论**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**
- **R1 全部问题逐条核销（1×P1 + 3×P2 全清）**：
  1. **`ENG-W1-P1-01` [CLOSED]**：已一手核实 [patches.yaml#L584-L591](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/patches.yaml#L584-L591) 与重编产物 `wuxia-world.bundle.json`（UTF-8 校验 `BUNDLE_WU=True, BUNDLE_JI=True, BUNDLE_OLD=False`），`shuanglang_cove -> 破霜狼坞`、`tieji_slope -> 破铁棘坡` 100% 与实际房间名一致。
  2. **`W1-P2-01` [CLOSED]**：[combat.ts#L1616-L1618](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1616-L1618) 已改直读 `enemyEff.forceEffLv`，精简 8 行重复手算且实测 `code_gzip9` 再降 `-34 B`。
  3. **`W1-P2-02` [CLOSED]**：[navigation.ts#L22-L52](file:///D:/projects/wuxia-mud/packages/engine/src/navigation.ts#L22-L52) `findBestFlyHop` 已补全 `safe_zone` 优先与 `anchor_id` 字典序决胜；[bounty.ts#L216-L228](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L216-L228) 已改为从已访 `fly_anchor` 正向展开 `nearVisitedAnchorIds`。
  4. **`W1-P2-03` [CLOSED]**：[bounty.ts#L113](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L113) `look_desc` 已改为全角 `（${bounty.targetTitle}）`。
- **R2 独立复跑门禁实测（全部 `EXIT=0`）**：
  - `content:lint` PASS；`-r typecheck` 4/4 PASS；`lint` 0/0；`@wuxia/content-schema`（6/33）+ `@wuxia/engine`（29/221）100% 全绿；
  - `check:pwa-artifacts -- --all` PASS：**`code_gzip9 = 183,175 B <= 183,500 B < 184,320 B`**（JS `178,813 B` + CSS `4,362 B`，较 v1.1.5 净降 **`-916 B`**）、**`world_gzip9 = 119,734 B`**（`wuxia-world.eb6229d4d8ae.json`）、**`sw_sri = 6/6`**、**`zod_leaks = 0`**、`dist-cap` 5 files / 0 sw；
  - `anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（0 diff）；禁改区严格 0 diff；4 份改动文件均 UTF-8 无 BOM + LF + 0 Emoji；`/ws doctor` 0 errors / 0 warnings。
- **工程放行声明**：批准封存 Wave 1（`20270102_v116_wave1_schema_content_engine_slimming`）并正式启动 Wave 2（`apps/mobile-web`）。
