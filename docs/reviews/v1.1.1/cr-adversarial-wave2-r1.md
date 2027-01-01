# `wuxia-mud` `v1.1.1` Wave 2 前端对抗式交互边界审计、测试真实性与全仓门禁复验报告

- **审查角色**：`v111-cr-adversarial`（Wave 2 独立交叉 CR #3：对抗式交互边界深挖 + 测试真实性审计 + 独立全仓单测/门禁实跑，严格只读仓库全部源码、YAML 与测试文件）
- **审查对象**：Wave 2 前端交付（`#974`，分支 `feat/v1.1.1-skills-ui-combat-ai`，涉及 `apps/mobile-web/{src,tests}/**` 共 17 个文件，对照冻结规格书 [v111-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.1/v111-design-spec.md) `§5` 与 `#978`）
- **最终签字**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=2 非阻断单测精度加固项)`**

---

## 一、明确结论与分级清单

### 1.1 明确结论

1. **生产前端代码、包体门禁与全仓单测零阻断缺陷（`P0=0, P1=0, P2=0`）**：
   - 在 WSL `Ubuntu-24.04` 独立只读实跑全仓单测与门禁：**`pnpm -r test` 全 `53/53` 文件、`323/323` 用例全绿（`EXIT_TEST=0`）**，**`check:pwa-artifacts -- --all` 实测 `code_gzip9 = 183,787 B`**（`<= 183,800 B < 184,320 B`，余 `+533 B`；`CSS = 4,284 B`，`JS = 179,503 B`；`world_gzip9 = 109,605 B`；`sw_sri = 6/6`；`zod_leaks = 0`；`CAP = 5 files, sw_files = 0`），`check:cleanroom`（`163` 文件 `0` 违例）、`check:zero-graphics`（`5` 清单 `96` 文件 `0` 违例）全 PASS；
   - 冻结包 `packages/content-schema/dist/anping-demo.bundle.json` SHA-256 锁定 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff），禁改路径（`content/core/`、`content/packs/anping_demo/`、`vite.config.ts`、`pnpm-lock.yaml`）`0` diff；
   - 独立构造对抗探针（`adversarial-probe-w2.ts` / `w2b.ts` / `w2c.ts`）深挖 `[新]` 跨挂机/跨槽/全离页路径/多标签 `abortIfStaleTab`、4 连免合 + 普攻回合（`classic_free` 吸气 + `凝掌成锋` + `迷烟障目` + `踏影留痕`）、`288` 组全内功预览公式防倒挂、`COMBAT_STATUS_META` 优先级映射与 `#937` 回稳护栏、三主题对比度（宣纸 `--acc #7F500F` 在 4 层底色均 `4.96:1 ~ 6.53:1 >= 4.70:1`）、战斗 3/4/6 招与换招文案模式同步——**全部通过，未发现任何生产逻辑缺陷**。
2. **测试真实性深度审计（非阻断 `P2=2`）**：
   - 既有修改测试（[v012-ux-idle-help.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v012-ux-idle-help.test.tsx#L394-L400)、[v105-flat-specials-and-combat-help.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx#L309-L330)、[viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L675-L719)）经逐行 `git diff` 审计，严格按 Spec `§5.5.1` 精确适配，**0 削弱既有断言**；
   - 新增 [v111-skill-tier-ui-and-combat-deck.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx)（816 行，7 组用例）主体真测度极高，但反事实实测检出 **`2` 处非阻断单测精度缺口（`V111-W2-ADV-P2-01..02`）**：其中 `T-CBT-05c` 因 100 血角色首合被周教头秒杀触发 `if (activeCombat)` 跳过了 4 条断言，`T-CBT-02b` 仅覆盖到 3 连免合而非 4 连免合满配上限。**对应底层生产逻辑均已由独立探针实测 100% 正常**，建议与 Wave 1 的 `V111-ADV-R2-P2-01..03` 一并在 Wave 3 加固或轻量测试微调中补齐（0 生产代码变动、0 `code_gzip9` 影响）。

### 1.2 分级问题与观察项汇总

| 编号 | 级别 | 归属 | 说明 |
| :--- | :--- | :--- | :--- |
| `V111-W2-ADV-P2-01` | **P2 (非阻断)** | [v111-skill-tier-ui-and-combat-deck.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L642-L663) | `T-CBT-05c` 中 100 血角色首合被 `周教头` 击倒致 `activeCombat === null`，`L650` 的 `if` 保护跳过全部 4 条续战与 `preSpar` 复原断言（独立探针提高血内至 430 HP 后实测 `gameStore` 100% 正常） |
| `V111-W2-ADV-P2-02` | **P2 (非阻断)** | [v111-skill-tier-ui-and-combat-deck.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L566-L590) | `T-CBT-02b` 实测执行了 3 连免合（吸气 + 迷烟 + 踏影），但未断言三招真实落盘于第 1 合战报，亦未直接锁死合法 4 连免合满配上限（独立探针 `adversarial-probe-w2c.ts` 实测 4 连免合 + 普攻零误杀 `acMsg=null`） |
| `OBS-W2-MT-01` | 观察项 (非缺陷) | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L727-L763) | 多标签 `abortIfStaleTab` 在另一页推进 `eventSeq`（如学新功）时可无损同步 `newSkills`；仅当双页停在相同 `eventSeq` 且仅由 B 页进出武学页清标（不推进引擎 `eventSeq`）时，A 页下一次操作会按本页缓存回写 `newSkills`（因技能已学绝不形成幽灵标，进出武学页即清，属同序号乐观假设可接受边界） |

---

## 二、前沿交互与边界漏洞深挖实证

### 2.1 `[新]` 标识全链路生命周期、全离页路径与多标签/多槽隔离

- **源码全路径追踪**：
  - 数据清洗与幽灵标拦截：[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L280-L315)（`cleanNewSkills` 与 `parseWallIdleMeta` 去重并按 `skills[x].level >= 1` 取交集，老档缺失字段默认 `[]`）；
  - 全链路透传：`settleWallIdleOnState`（[L827](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L827) 及 `dropEntry` [L780](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L780)）、`enterPlayingWithState`（[L910](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L910), [L943](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L943)）、`saveToManualSlot`（[L1515-L1517](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1515-L1517)，异槽覆写同步清旧 `localStorage` 防串标）；
  - 全离页清标覆盖：核验 `setActiveOverlay`（[L1392](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1392)，含物理返回键 / `Escape` 经 [App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L92) 路由至 `setActiveOverlay(null)` 及 `'replay'` 提前分支）、`openReplay`（[L1289](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1289)）、`openEndingSummary`（[L1405](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1405)）、`returnToCreateScreen`（[L1360](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1360)）、`openNpcFromDialogue`（[L1425](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1425)）、`startContinuousSpar`（[L1378](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1378)）、`dispatchCmd` 关浮层分支（[L1097-L1111](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1097-L1111)）——**全部 7 条离页路径无一遗漏**；
  - 页内交互单消：`EQUIP_SKILL`（含设招架）、`AUTO_EQUIP_BEST` 仅消实际变更槽位（[L1105-L1109](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1105-L1109)）、`runInstantBatch` 仅在 `executedSteps > 0` 时单消（[L1454](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1454)），被拒命令不误消；
  - 底栏护栏：[AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx#L140-L142) 未在武学页且 `s.newSkills.length > 0` 时渲染无方括号 `武学` + `<span className="sk-new">新</span>`，符合 `<= 52.8px` 护栏。
- **多标签 `abortIfStaleTab` 探针实测（`adversarial-probe-w2.ts` Audit 3）**：
  - 双 `createGameStore` 实例共享同一 `adapter` + `localStorage`：Tab B 在 `auto` 槽学得 `清风剑法`（`seq 0 -> 1`, `newSkills=['skill_qingfeng_sword']`）后，Tab A 发移动指令触发 `abortIfStaleTab` 自动重载，实测 `tabA.committedState.eventSeq === 1` 且 `tabA.newSkills === ['skill_qingfeng_sword']`（0 丢失、0 幽灵标）。

### 2.2 静态防跳排序、装配预览数值边界与 `OPT-B1 ui_guide` / `OPT-A3b`

- **静态防跳排序**：武学页与 NPC 学武抽屉均直消费引擎 `selectSkillsTextList` / `selectNpcTextSheet` 的静态序，前端零二次按动态字段重排；NPC 学武按钮（[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L560-L565)）`T1~T3` 渲染 `学 绝·/上·/入·`（0 双中点），`T0` 严格保留 `学 · 基本剑法`。
- **装配预览公式全量数学扫描（`adversarial-probe-w2.ts` Audit 4）**：
  - 核查 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L370-L371) & [L441-L465](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L441-L465)：`computeFullFp(sk.effectiveLevel, p.exp, p.age, p.baseBon)` 参数与引擎 [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L307) 100% 同源；`fmtPassiveInline`（[L125-L144](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L125-L144)）的 `hp_cap_bonus` 与 `passive_lifesteal` 公式与 [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L243-L256) 100% 一致；
  - 对全仓 8 门派内功 × `age(14/24/60)` × `maxfp(0/500/2000/5000)` × `eqForce(null/归元/两仪)` 共 **`288` 组状态**全扫：**`issues = 0`**（0 `NaN`、0 `Infinity`、0 内限跌/满血涨倒挂）；未持对应兵器时 `wMiss=true` 严格省去 `(+Δ)` 且先显 `mods` 再显 `· 需持X`。
- **`OPT-B1 ui_guide` & `OPT-A3b COMBAT_STATUS_META` & `#937` 回稳护栏**：
  - [VersionUpdateBar.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/VersionUpdateBar.tsx#L180-L202)：`WuxiaGuideBody` 消费 `registry.bundle.ui_guide`，空/未定义/纯空白安全降级 `'玩法指南暂不可用。'`，全 5 处入口统一传参；
  - [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L24-L91) & [L176-L189](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L176-L189)：核查引擎 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L654-L662) 键序首二位确为 `disarm(缴械)` 与 `poison(中毒)`，精准落入 `STATUS_PRIORITY_TOKENS` 的 `idx=1,2`（红字 `span-damage`）；`collectCombatStatusItems` 对 `回稳` 恒返回 `'暂免定身'`（0 空冒号），`parseStatusTokens:L87` 严格过滤 `回稳` 不上主双卡；
  - [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L231-L240) / [L299](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L299) 换招文案随 `balanced`（`每合限1` / `每合限1次 · 不耗回合`）与 `classic_free`（`免合` / `不耗回合`）精准同步引擎 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L2327) 规则；
  - [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L16) 宣纸 `--acc: #7F500F` 实算对比度：`--bg` `6.15:1`、`--bg2` `5.68:1`、`--bg3` `4.96:1`、`--bgp` `6.53:1`（全表面 `>= 4.70:1`）；`.cs-g`（[L263-L270](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L263-L270)）2 列双行、奇数尾键满行居中、4 招总高 `94px <= 112px` 无滚动条、5~6 招缴械自动触发 `max-height: 112px; overflow-y: auto` 滚动兜底。

### 2.3 `consecutiveFreeAutoTurns >= 5` 极限 4 连免合实测

- 源码 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L611-L613)：单合连续免合计数达 `1, 2, 3, 4` 均放行，主攻换合即归 `0`，仅在异常第 `5` 次同合免合时熔断 `'免合保护，切回手操。'`；
- 独立探针 `adversarial-probe-w2c.ts` 构造合法满配 4 免合角色（`classic_free` 45% 血 + `转步连环掌·凝掌成锋` + `沧溟潜息功·迷烟障目` + `幻影迷踪步·踏影留痕` 对阵 `玄微真人`）实跑 `startAutoCombat()`：第 1 合按序连放 **`吸气 -> 凝掌成锋 -> 迷烟障目 -> 踏影留痕 -> 转步连环掌普攻`** 共 4 免合 + 1 主攻，零触发免合保护（`acMsg=null, autoActive=true`），顺畅推进至第 4 合。

---

## 三、测试真实性审计明细（`P2=2` 复现与微调建议）

### `[V111-W2-ADV-P2-01]` `T-CBT-05c` 因 100 血角色首合暴毙触发 `if` 跳过全部 4 条断言

- **位置**：[v111-skill-tier-ui-and-combat-deck.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L642-L663)
- **复现证据（`adversarial-probe-w2.ts` Audit 2）**：
  - 用例中 `st` 为 14 岁、`maxfp = 0`（`fullHp = 100`），与 `npc_wu_instructor`（680 血）开切磋执行 1 次 `COMBAT_ATTACK` 后被周教头首合直接打空气血判负（`activeCombat === null`）；
  - 因 `L650` 使用了 `if (store.getState().committedState?.activeCombat) { ... }` 条件包裹，导致 `loadFromSlot('auto')`、`expect(autoCombatActive).toBe(false)`、`expect(round).toBe(savedRound)`、`COMBAT_FLEE` 与 `expect(hp).toBe(preHp)` **全部 4 条断言实际执行次数为 `0`**（假绿）。
- **生产代码真伪核验（`adversarial-probe-w2b.ts`）**：同用例将角色设为 `age=20, maxfp=1000` 并保留残血 `preHp=430` 后实跑：`savedRound=2 -> afterLoadRound=2`，`autoActiveAfterLoad=false`，`COMBAT_FLEE` 后 `activeCombat=null` 且 `hpAfterFlee=430 === preHp`（**`gameStore` 与引擎逻辑 100% 正确**）。
- **建议微调**：为 `T-CBT-05c` 给 `st` 置 `age=20, maxfp=1000, fp=1000`（并设残血如 `maxhp - 40`），删除 `L650` 的 `if` 包裹改为硬断言 `expect(store.getState().committedState?.activeCombat).not.toBeNull()`。

### `[V111-W2-ADV-P2-02]` `T-CBT-02b` 仅覆盖 3 连免合且缺少第 1 合落盘断言

- **位置**：[v111-skill-tier-ui-and-combat-deck.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L566-L590)
- **复现证据（`adversarial-probe-w2.ts` Audit 1 & `w2c.ts`）**：
  - 经探针确认 `T-CBT-02b` 在第 1 合确实真实执行了 3 连免合（`吸气` + `迷烟障目` + `踏影留痕` + `沧溟三叠刀`），非空跑；
  - 但测试本身仅断言 `acMsg === null` 与 `not.toContain('免合保护')`，未验证 3 连免合真实出现在 `combatReplays[0]` 第 1 合中，且未覆盖 `skill_bagua_zhuanbu_palm`（`凝掌成锋`）加持下的 **4 连免合满配上限**（`consecutiveFreeAutoTurns === 4` 放行，防未来有人误改为 `>= 4` 时漏检）。
- **生产代码真伪核验（`adversarial-probe-w2c.ts`）**：4 连免合满配在 `gameStore.ts:L612` 下已实测 100% 通过。
- **建议微调**：在 `T-CBT-02b` 中补装 `skill_bagua_zhuanbu_palm`（空手）并断言 `combatReplays[0].rounds[0]` 同时包含 `吸气`、`凝掌成锋`、`迷烟障目`、`踏影留痕`。

---

## 四、独立一手全仓门禁实跑清单（WSL `Ubuntu-24.04`）

| 门禁命令 | 实跑结果 | 退出码 |
| :--- | :--- | ---: |
| `pnpm -r test` | **`53/53` 文件、`323/323` 用例全绿**（`content-schema 6/32`、`engine 24/174`、`cli-runner 3/7`、`mobile-web 20/110`） | `0` |
| `pnpm check:pwa-artifacts -- --all` | **`code_gzip9 = 183,787 B`**（`<= 183,800 B < 184,320 B`；CSS `4,284 B` + JS `179,503 B`）、`world_gzip9 = 109,605 B`、`sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5 files (sw_files=0)` | `0` |
| `pnpm check:cleanroom` | `163 files, 0 violations` | `0` |
| `pnpm check:zero-graphics` | `5 manifests + 96 files, 0 violations` | `0` |
| `anping-demo.bundle.json` SHA-256 & 禁改路径 | `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`；`content/core/`、`content/packs/anping_demo/`、`vite.config.ts`、`pnpm-lock.yaml` 均为 `0` diff | `0` |
| 对抗探针 `adversarial-probe-w2/w2b/w2c.ts` | 4 连免合零误杀、288 组内功公式 0 倒挂、多标签 `abortIfStaleTab` 同步、`T-CBT-05c` 真实复现与引擎验真全 PASS | `0` |

---

## 五、正式签字

- **生产前端源码、包体红线与全仓门禁**：`P0 = 0`，`P1 = 0`，`P2 = 0`；
- **新增前端单测夹具精度加固（非阻断）**：`P2 = 2`（`V111-W2-ADV-P2-01..02`，对应底层逻辑均已独立实测 100% 正常，零生产风险、零包体增量，可随 Wave 3 发布加固或轻量测试补丁一并收敛）；
- **签字意见**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=2 非阻断单测精度加固项)`**。
