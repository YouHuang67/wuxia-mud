# `wuxia-mud` `v1.1.5` Wave 1 独立工程交叉审查报告（Engineering, Schema, PRNG, Test & Budget CR）

- **审查角色**：`v115-cr-eng`（独立工程、Schema、PRNG、测试与包体代码级审查员；严格只读仓库，零产品源码 / YAML / 测试 / `workspace/` 改动）
- **审查对象**：分支 `feat/v1.1.5-puretext-status-and-bar-removal`（切自 `main @ 8f2ad2d324cf60075ac05b3dc00564800734137b`，未 commit/push）Wave 1 全量改动（`#1160`）与 `/ws` 任务 [20270102_v115_wave1_lexicon_schema_and_engine.json](file:///D:/projects/wuxia-mud/workspace/tasks/active/20270102_v115_wave1_lexicon_schema_and_engine.json)
- **对照基线**：[v115-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.5/v115-design-spec.md)（Spec v1.1）、[spec-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.5/spec-cr-eng.md)

---

## 一、审查签字结论

**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**

Wave 1 全部实现严格符合 Spec v1.1 与白名单边界，代码质量克制干净、无任何语义或 PRNG 漂移、测试无弱化且新增专项覆盖充分、一手独立复跑全部 WSL 工程门禁与 `/ws doctor` 100% 通过，Wave 1 增包 `+88 B` 优于 Spec 预估（`+101~109 B`），准予放行切入 Wave 2。

---

## 二、逐维度一手源码审查结果

### 2.1 分支、白名单与文件卫生审计

| 审查项 | 一手核验结果 | 判定 |
| :--- | :--- | :---: |
| 分支与未提交约束 | 当前位于 `feat/v1.1.5-puretext-status-and-bar-removal`（基线 `8f2ad2d`），0 新增 commit / 0 push | **PASS** |
| 严格文件白名单 | 仅修改 `content/packs/anping_town/patches.yaml`、`packages/content-schema/src/{types,schemas}.ts`、`packages/content-schema/tests/v111-schema-patches-and-guards.test.ts`、`packages/engine/src/combat.ts`、`packages/engine/tests/v114-pure-prose-and-harmony.test.ts`、`workspace/BOARD.md`，新增 `packages/engine/tests/v115-puretext-status-engine.test.ts` 与 `/ws` 任务文件；`content/core/**`、`anping_demo/**`、`apps/mobile-web/**`、`apps/cli-runner/**`、`package.json` 严格 `0` 改动 | **PASS** |
| 编码与换行规范 | 逐文件字节核验全部 7 份 Wave 1 改动/新增文件：均为 UTF-8 无 BOM（`BOM=false`）且严格 LF（`CR=false`） | **PASS** |
| 产物一致性 | `packages/content-schema/dist/wuxia-world.bundle.json` 与 `apps/mobile-web/dist-pwa/content/wuxia-world.54f9ec58fbd1.json` 的 `content_hash` 精确一致（`74a4032e54179240cc14e545bc226a086fa8e4364ed20511b25896e4115dcc0e`） | **PASS** |

### 2.2 Schema、YAML 与 `anping-demo` 冻结审计

1. **14 键 Schema 严格校验**：
   - [types.ts#L793-L801](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts#L793-L801)：`CombatProseBankDef` 升级 `ft` 为 6 元组，新增可选 `hp`（8 元组）、`in`（4 元组）、`ih`（2 元组），键名与长度 100% 对齐 Spec v1.1。
   - [schemas.ts#L89-L95](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L89-L95)：`NoDigitNoEmojiProseSchema` 额外补强 `text.trim().length === 0` 拒绝全空白串，[schemas.ts#L185-L215](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L185-L215) 保持 `.strict()` 且全部新增/升级元素均过 `CombatProsePlainTextSchema`（0 空白、0 数字、0 Emoji、0 非法占位符）。
2. **`patches.yaml` 写实词梯与 `ui_guide`**：
   - [patches.yaml#L49-L51,L71,L102-L105](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml#L49-L51)：`ts["9"]`（`气若游丝，难支数合`）、`ft`（6 项）、`hp`（8 项含 `略受微伤`）、`in`（4 项含 `吸气已满`）、`ih`（2 项）及 `ui_guide` 第五章两行与 Spec v1.1 逐字一致，0 数字 / 0 Emoji / 0 禁词。
3. **冻结基线与零 Zod 泄漏**：
   - `packages/content-schema/dist/anping-demo.bundle.json` 磁盘实算 SHA-256 为 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（严格 `0` diff），不含 `combat_prose` 键；
   - `dist-pwa` 复验 `zod_leaks = 0`。

### 2.3 引擎 `combat.ts` 代码级逻辑、0 PRNG 漂移与局部紧凑化审计

逐行审查 [packages/engine/src/combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts) 全部 7 处 diff hunk：

1. **双通道低血红印 `critStamp`（`L855-L856`, `L1519`, `L2264`）**：
   - `critStamp = (isEnemy, tier) => isEnemy ? '敌垂危' : tier >= 9 ? '命悬一线' : '己垂危'`；
   - 受击结算 `emitStrikeTurn`（`L1519` 传 `isP`，即敌方受击为 `true` -> `敌垂危`，玩家受击 `tier 8 -> 己垂危` / `tier >= 9 -> 命悬一线`）与毒发结算 `emitPoison`（`L2264` 传 `isEnemyTarget`）极性完全正确，彻底闭环 `ENG-SPEC-P1-02`。
2. **吸气分流与 1 点外伤边界（`L2531-L2553`）**：
   - 消费 `computeInhaleOutcome` 第 3 返回值 `partial`，按优先级 `prevTier >= 8 && nextTier < 8`（`pv[3]`）-> `partial && p.hp < p.maxhp`（`cp?.ih?.slice(0, 1)`）-> `p.hp >= p.maxhp && p.maxhp < playerStats.fullHp`（`cp?.ih?.slice(1, 2)`）-> `cp?.fx[2]` 统一传入 [pickDet](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L873-L884)；
   - 核验 `pickDet`：`cp` 缺失（`anping-demo`）或自定义包省略可选 `ih` 时 `pool` 为 `undefined`，自动安全回退 `'气息渐稳'`（0 新增中文兜底串、0 空段、0 抛错、0 PRNG 消耗）；`partial && p.hp < p.maxhp` 准确拦截 `missingHp === 1 && fp === 1` 边界。
3. **纯自益 0 段架势技 2 拍化（`L1830-L1846`）**：
   - `hasEnemyEff = effs.some((se) => se.target === 'enemy') || (move.target_stun_rounds ?? 0) > 0`；
   - 14 招纯自益 0 段架势技产出 `['opening', 'posture']`（`applyFrameAtBeat: true`，`spans: [...castSpans, pl('\n'), ...postureSpans]`），`pushCombatBlock` 扁平化 `block.spans` 与 `recentLogs` 比特级等价且无双重 `\n\n`；`act_xuanying_miyan` 保持 3 拍不变；0 PRNG 漂移。
4. **局部紧凑化零语义漂移核查（`L179-L337`, `L733-L742`, `L1785-L1936`, `L2184-L2194`, `L2316-L2344`）**：
   - 均为只读对象属性缓存（`const cs = npc.combat_stats`、`const p = state.player`、`const home = state.homeNodeId`），核对对应作用域内均无对象重赋值或引用替换，100% 零语义漂移，成功将 Wave 1 `code_gzip9` 增量压至 **`+88 B`**（优于 Spec 估算 `+101~109 B`）。

### 2.4 测试迁移无弱化与新增覆盖审计

- [v111-schema-patches-and-guards.test.ts#L263-L339](file:///D:/projects/wuxia-mud/packages/content-schema/tests/v111-schema-patches-and-guards.test.ts#L263-L339)：无任何断言弱化；扩充了 14 键精确值、数字/Emoji/空白/空串/错长元组负例，以及省略可选 `hp`/`in`/`ih` 的正例。
- [v114-pure-prose-and-harmony.test.ts#L603-L645,L1110-L1116](file:///D:/projects/wuxia-mud/packages/engine/tests/v114-pure-prose-and-harmony.test.ts#L603-L645)：无断言弱化；显式锁死 `act_lingxue_yushuang` / `act_bagua_ningzhang` 2 拍与 `act_xuanying_miyan` 3 拍，`L1113` 按终态 tier 稳健断言 `己垂危`/`命悬一线`。
- [v115-puretext-status-engine.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v115-puretext-status-engine.test.ts)（5 个完整用例）：全量覆盖 14 键词库与冻结 `anping-demo`、受击 + 毒发双通道 `critStamp` + `ts["9"]`、6 条吸气分支（含 1 点外伤双边界与 `anping-demo` 兜底）、全 15 招 0 段架势（14×2 拍 + 1×3 拍 + 0 PRNG）及多回合确定性重放。

---

## 三、独立一手复跑门禁证据（WSL `Ubuntu-24.04`）

| 门禁项目 | 一手复跑命令与实测结果 | 状态 |
| :--- | :--- | :---: |
| `content:lint` | `anping-demo`（`hash=9a356704a90a`）& `wuxia-world`（`44 nodes / 59 npcs / 49 skills / 82 items / 59 dialogues`，`hash=74a4032e5417`） | **PASS** |
| `pnpm -r typecheck` | 4/4 包全部 `tsc --noEmit` Done | **PASS** |
| `pnpm lint` | `eslint .` 0 errors, 0 warnings | **PASS** |
| Vitest（3 包） | `content-schema` `6/6`（`33/33`）、`engine` `28/28`（`215/215`）、`cli-runner` `4/4`（`9/9`），合计 **`38/38` 文件 `257/257` 用例全绿** | **PASS** |
| `content:balance-check` | `Gate-M4 / M5 / M6` 全过：**`786` 场、`0` 平、`0` 异**（0 漂移） | **PASS** |
| `check:cleanroom` & `check:zero-graphics` | `cleanroom`: 170 文件 `0` 违规；`zero-graphics`: 5 manifest / 96 文件 `0` 违规 | **PASS** |
| `check:pwa-artifacts -- --all` | **`code_gzip9 = 184,081 B`**（`index-DbWJa2nQ.js = 179,693 B` + `index-DrUKl5aK.css = 4,388 B`，较基线 `+88 B`，距 180 KiB 红线 `184,320 B` 余 `+239 B`）；**`world_gzip9 = 112,220 B`**；`sw_sri = 6/6`；`zod_leaks = 0`；`dist-cap` `sw_files = 0` | **PASS** |
| `/ws doctor` | `Doctor OK: 0 errors, 0 warnings.`；任务已合规 `handoff`（`rev=2, lease=null`） | **PASS** |

---

## 四、给 Wave 2 的包体接力提示（非缺陷，供参考）

Wave 1 实测收口于 **`184,081 B`**（距 Spec v1.1 硬门禁 `184,120 B` 余 `+39 B`，距 180 KiB 红线 `184,320 B` 余 `+239 B`，距冲刺目标 `183,993 B` 差 `88 B`）。Wave 2 拆除 3 处 `bar()` 与 7 条 CSS 规则时，请严格遵守 Spec v1.1 §3.1 零新增中文兜底串并在 `gameStore.ts` / `PureTextStatusHeader.tsx` 复用紧凑状态解析器，即可稳稳守住 `<= 184,120 B` 并向 `<= 183,993 B` 冲刺。
