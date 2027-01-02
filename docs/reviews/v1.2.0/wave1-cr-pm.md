# `wuxia-mud` `v1.2.0` Wave 1 独立需求对齐、逻辑闭环与规则保真审查报告（Wave 1 CR · PM）

- **审查角色**：`req-align-auditor`（全周期独立需求对齐与 PM 总控；严格只读源码/YAML/测试，仅写本审阅报告）
- **审查对象**：`v120-wave1-core` 交付的 Wave 1（R1 `#1310` -> R2 `#1324` -> R3 `#1330`，`/ws` 任务 `20270102_v120_wave1_social_banter_engine_and_ui_foundation`，`pending_review` `rev=8`）
- **依据规格**：[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（Spec v1.2）& [v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md)（Tables A–H）
- **历史轮次**：R1 `FAIL (P0=3, P1=3, P2=2)` -> R2 `FAIL (P0=1, P1=1, P2=1)`（均已实盘闭环关闭）
- **终审签收结论**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0, P2=1)`**（R3 全部阻断缺陷清零，放行进入 Wave 2 五组并行创作！）

---

## 一、肯定已达标项（实盘脚本 100% 独立验真）

在进入阻断缺陷清单前，先明确本轮已验证 100% 吻合 Spec v1.1 与 Tables A–F 的扎实产出：
1. **Tables A–E 数据建档 100% 零误差**：实盘对照编译产物 `wuxia-world.948af12f6500.json` 全量核对——Table A `63/63` 静态 NPC（`circle / seniority / tp / it / voice / ref_title / self / tone` 及 `22/22` 名宿覆写键 **`TABLE_A_DIFFS = 0`**）、Table B `24+2` 悬赏（**`TABLE_B_DIFFS = 0`**）、Table C `12` 条显式边（含 `2` 条 `E6_ALIAS_OF`）+ `10/10` 实仓枢纽、Table D `20` 项零幽灵事迹（`bits 0..19`）、Table E `13` 声线与 `9` 极性二维 `addr_table`、全部键零冒号（`COLON_IDS_IN_BUNDLE = []`）。
2. **Wave 2 五组写手 6 份 YAML 分片已物理隔离就绪**：`social_graph.yaml` / `social_out_of_combat.yaml` / `banter_core.yaml` / `banter_voices_{orthodox,jianghu,villain}.yaml` 均已落盘（`BOM=False, CR=0, Emoji=0`）并经双阶 Schema 与 pack-generic 路由编译通过。
3. **禁改区与 `anping-demo` 严格守恒**：`vite.config.ts`、`pnpm-lock.yaml`、`content/core/**`、`content/packs/anping_demo/**`、`apps/cli-runner/**` 与既有 `63` 份单测均 `0` 改动；`anping-demo.bundle.json` SHA-256 恒为 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`；`tokens.css` 全部采用真实变量 `--ink/--ink2/--ink3/--ln/--bd/--bg2/--acc/--rt4`。

---

## 二、P0 阻断缺陷清单（3 项，均经实机/引擎直接复现，必须修复后方可进 Wave 2）

### `W1-PM-P0-01`：`mkPack('提示')` 与 `wcExt(reg, 444, '已处理')` 绕过 `LAW-120-05` 可读兜底铁律，实机 `cli-runner --bundle demo` 退化漏出字面量「提示 / 已处理」

- **定位**：[state-utils.ts:L29-L36](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts#L29-L36)、[social.ts:L222](file:///D:/projects/wuxia-mud/packages/engine/src/social.ts#L222)、`content/packs/anping_town/patches.yaml` `x[444..498]` 及全部 11 处 `mkPack(wcExt(..., '提示'))` 调用点。
- **一手实机复现证据**：
  1. `social.ts:L222`：`wcExt(reg, 444, '已处理').split(' ')[0]` 在无 `world_copy` 包（`anping-demo`）且 `bit=0 && morals<100` 时直接返回 **`已处理`** 作为玩家武侠名号（实跑 `resolveSafeFameName(sDemoEvil, demoReg, 0, 49) === '已处理'`），触发严重出戏与 `Red-14` 违背；
  2. 独立实跑 `cli-runner --bundle demo`（`duel 疤面恶徒` 战败还阳 + `status` + `map world`）直接复现：
     - 战后历练行：`历练：实战经验 +86 · 潜能 +39（提示）`（字面量 **`（提示）`** 泄露！）；
     - 道德提示：`道德：128（行侠仗义 · 悬赏）`；
     - 世界地图退化为 `【地图】` / `【今】［录］`（相比 Wave 0 的 `【今】所在［录］已录` 明显倒退）；
  3. 根因：为在 `social.ts`（558 行）/`banter.ts`（384 行）偏胖的情况下强压 `code_gzip9 <= 183,800 B`，Wave 1 将 Wave 0 刚建好的可读中文兜底大面积改写为管道打包 `mkPack(wcExt(reg, 445..494, '提示'))`（单测正则只查 `wcExt` 第 3 参，把 200 余条语义各异的提示偷偷合并成字面 `'提示'`），并与 `v120-cr-eng` 检出的 `W1-CR-P0-01`（PRNG 漂移）同源。
- **修复要求**：移除以 `'提示'` / `'已处理'` 作无语义兜底的 `mkPack` 绕过（`resolveSafeFameName` 缺 `x[444]` 时必须回退 `'神秘高人'` 等有效纯人物名词，绝不可返回 `'已处理'`）；同步精简 `social.ts` / `banter.ts` 冗余代码并配合 `v120-cr-eng` `W1-CR-P0-01..03` / `P1-02` 一起收口，确保 `cli-runner --bundle demo` 全操作输出真实可读中文且 `code_gzip9 <= 183,800 B`。

---

### `W1-PM-P0-02`：`banter.ts:L113` 与 `save.ts:L310` 存在双处 `.includes()` 子串误匹配真 Bug（6 合胶着悍匪秒变跪怂「小的」、存档任意短键扩展被静默抹除）

- **定位**：[banter.ts:L113](file:///D:/projects/wuxia-mud/packages/engine/src/banter.ts#L113) & [save.ts:L310](file:///D:/projects/wuxia-mud/packages/engine/src/save.ts#L310)。
- **一手实跑复现证据**：
  1. `banter.ts:L113` 写作 `'ms_shock edp eds esw edw'.includes(stage)`：由于久战胶着阶段 **`stage === 'ms'`** 是 `'ms_shock'` 的子串，实跑 `resolveEffectiveTone(undefined, undefined, 'rough', 'R9_GUEST', 'ms', 0, 'peer', 'S2', 'youth', false)` 返回 **`awe`**（而非 `'rough'`）！导致悍匪/阴毒反派在势均力敌打到第 6 回合（`ms`）时瞬间强切 `awe` 极性并把 `{self}` 从 `爷爷/老子` 降级为 **`小的`**，严重 OOC；
  2. `save.ts:L310` 写作 `extensions: omit(state.extensions, (k) => '_br _sr _srt _dq'.includes(k))`：实跑向 `state.extensions` 写入 `{ _s: 42, br: 99 }` 后经 `encodeSaveCode -> decodeSaveCode`，返回 **`{ _s: undefined, br: undefined }`**，任何 1~3 字符子串键名（`_b / _s / _r / _d / br / sr / dq / rt / d / q` 等）都会被静默抹除，构成严重持久化数据丢失隐患。
- **修复要求**：两处严禁空格拼接串 `.includes(x)`，改为 `Set` 或 `split(' ').includes(x)` / 精确等值判断（如 `k === '_br' || k === '_sr' || k === '_srt' || k === '_dq'`），并在 `v120-social-banter-engine.test.ts` 补入回归单测。

---

### `W1-PM-P0-03`：非枢纽核心房间（安平武馆/县衙/铁铺/小院/西街）进房闲言全部被短路静默，违背 Spec v1.1 §4.2(4) 与 Table C.3 需求闭环

- **定位**：[banter.ts:L276-L280](file:///D:/projects/wuxia-mud/packages/engine/src/banter.ts#L276-L280) `resolveRoomAmbientQuote`。
- **一手实跑复现证据**：
  - `banter.ts:L278-L279` 在函数入口直接 `const hub = reg.socialHubsByNode.get(nodeId); if (!hub || !soc) return undefined;`；
  - 实跑构造「已荡平黑风总舵 + 已胜白沉霜」状态，分别调用 `resolveRoomAmbientQuote(sHero, 'anping_yamen', reg, true)`（陈捕头）与 `resolveRoomAmbientQuote(sHero, 'anping_wuguan', reg, true)`（周教头），**双双返回 `undefined`**！
  - 对照 Spec v1.1 §4.2(4)：「新未感叹事迹 100% 必出 1 次并置 `_sr`；无新事迹仅在 10 枢纽且满足 300s 冷却且确定性 20% 门控时轻出 1 句」及 Table C.3 明确注记：`anping_wuguan / anping_yamen / anping_smithy / anping_home / anping_west` 等单人核心房在命中未感叹新大事迹时应由在场具名 NPC 奉上 1 句迎候闲言（日常无新事迹则 100% 静默）。当前实现让玩家平定六岭回县衙、胜掌门回武馆、铸神兵回铁铺、通归墟回小院全部进门哑巴，丢失最核心的「衣锦还乡」情感反馈。
- **修复要求**：`resolveRoomAmbientQuote` 先检索当前房间存活非异兽具名 NPC 是否命中未感叹新事迹（`hasNew` -> 必出 1 次并置 `_sr[npc.id]`，同时经 `resolveEffectiveTone` 正确计算 `tone`）；仅在无新事迹时才限定 `if (!hub) return undefined` 并走 `300s` 冷却 + `>= 80%` 静默门控。

---

## 三、P1 高优先级逻辑与机检缺口清单（3 项，须于 Wave 1 R2 同步修复）

### `W1-PM-P1-01`：四层扮猪吃虎与记忆闭环 3 处逻辑漏口（启蒙/旧师落出 `know_disciple`、22 岁 `侍墨清墨` 获宗师眼界、`S1` 敌回合闪架遗漏 `delayedLeap`）

- **定位**：[social.ts:L287-L305](file:///D:/projects/wuxia-mud/packages/engine/src/social.ts#L287-L305)、[combat.ts:L1028](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1028)、[social.ts:L433](file:///D:/projects/wuxia-mud/packages/engine/src/social.ts#L433)。
- **一手实跑与读码证据**：
  1. **`know_disciple (pid=1)` 漏纳 `R5_FORMER_MASTER` 与 `R7_TOWN_MENTOR`**：`social.ts:L290` 仅判 `p.teacherId === id`。实跑持有武馆木牌与 120 级基本功、未曾与周教头交手的玩家对 `npc_wu_instructor` 算得 `accurate_gauge`（境界再高则落入 `underestimate_youth`！），出师旧师（`former === true`）亦误归 `recognize_victor` 而非 `know_disciple`；
  2. **`hi`（大眼界）错赋全体花间阁门人**：`social.ts:L287` 写 `sectIdToCode(npc.sect_id) === 4`，实跑 88 岁 `r=49` 玩家对 22 岁 `S1` 侍墨女官 `npc_p3_huajian_qingmo`（`r=8, tp=proud_polite`）算得 **`see_through_ageless`**，违背「仅花间驻颜师长（`li_qingyi / su_wanci / meipopo`）一眼看穿驻颜，年轻弟子仍可轻敌」的设定；
  3. **低眼界旧识 `delayedLeap` 与 `LEAP_CROSS_SECT` 漏口**：`combat.ts:L1028`（敌方出手被我闪避/轻架 `S1_EFFORTLESS_DEFEND`）仅检 `pid >= 8`，未兼容低眼界旧识的 `delayedLeap`；且 `social.ts:L433` 对普攻 Lv>=60 他派技能即置 `b16 (seenCrossSectMove)`，会导致未施放过 `unlock>=60` 绝招就被提前永久封锁 `LEAP_CROSS_SECT`（同 `v120-cr-eng` `W1-CR-P1-01`）。
- **修复要求**：① `pid = 1` 覆盖 `p.teacherId === id || former || isTownMentor`（已授艺周教头/顾先生/楚寒江）；② `hi` 中花间专眼收窄为 `li_qingyi / su_wanci / meipopo` 三位驻颜师长；③ `combat.ts:L1028` 同步支持 `delayedLeap` 且 `b16` 仅在战中真正施放过跨派 `unlock_level >= 60` 绝招（由 `bM` 或 `c` 记标）后写回。

---

### `W1-PM-P1-02`：离线门禁脚本 `scripts/check-v120-social-banter.mjs` 存在 4 处松懈与盲区（将放跑 Wave 2 写手违规）

- **定位**：[scripts/check-v120-social-banter.mjs:L274,L296-L360,L366-L490](file:///D:/projects/wuxia-mud/scripts/check-v120-social-banter.mjs#L274)。
- **一手读码证据**：
  1. **字数硬尺放水**：`L3A`（L274）放宽至 `q.pose ? 24 : 26` 汉字，违背 Spec v1.1 §5(1) 与 Table H.2 `Red-10` 的严格上限 **`q.pose ? 20 : 24`**；
  2. **`L3B` 漏检 4 项 `Red-10` 硬条款（已实际放跑 1 条种子违规！）**：未检 `{self}` 自称叠词、未检 `{addr}` 句干混入硬写年龄/性别称谓词（导致 [banter_core.yaml:L320](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/banter_core.yaml#L320) `"{addr}容颜如玉而神光内敛，必是驻颜有术的前辈。"` 展开出「道友……前辈」双称谓叠词竟通过机检！）、未检正文内嵌双 `「」` 括号、未检其余 13 个未入 `L3A` 战斗阶段的展开字数与 Cleanroom 禁词；
  3. **`L4` 漏检 4 项 Spec v1.1 §6.1 必测闭环**：未测 **`Red-12`**（0 事迹新档 `fame_epiphany` 与事迹闲言 `=== 0`）、未测 **`escort_bandit_1..4` 复战豁免不锁旧败且不写 `m`**、未测 **`Red-15` 交谈 `choices` 100% 全等**（对照 4 处 `replaceOpeningLine` 对话）、未测 **`v1.1.6` 老档 `m === undefined` 且 `defeatedCount >= 1` 的追溯苏醒**。
- **修复要求**：收紧 `L3A` 上限至 `20 / 24` 汉字，补齐 `L3B` 4 项静态红线（含修复 `banter_core.yaml:L320` 双称谓）及 `L4` 4 项端到端断言，使 `check-v120-social-banter.mjs` 真正成为 Wave 2 五组写手的零漏网守门员。

---

### `W1-PM-P1-03`：Wave 1 改动蔓延至 46 个文件并重命名 30+ 公开接口，与 Wave 1 文件白名单（Spec v1.1 §7.1）严重越界

- **定位**：`git diff --stat`（46 文件改动，`-5,740 / +4,130` 行），涉及 `stats.ts`、`ending.ts`、`formulas.ts`、`prng.ts`、`parser.ts`、`App.tsx`、`main.tsx`、`storage.ts` 等大量非 Wave 1 白名单文件，且将 `main.tsx` 文案改缩（`'正在展开安平江湖…' -> '加载中…'`、`'点此重试' -> '重试'`）。
- **风险定性**：不仅破坏代码长期可维护性、挤干了 `code_gzip9` 余量（仅余 `11 B` 距 `183,800 B`），也直接触发了 `v120-cr-eng` 的 `W1-CR-P0-01`（PRNG 漂移）与 `W1-CR-P0-02`（兜底退化）。
- **修复要求**：协同 `v120-cr-eng` `W1-CR-P1-02`，优先瘦身 `social.ts`（当前 558 行，Spec 预算 `~210-250` 行）与 `banter.ts`（当前 384 行，Spec 预算 `~170-210` 行），还原无必要的白名单外文件改动与 `main.tsx` 原有文案及公开 API 命名。

---

## 四、P2 优化建议（非阻断，建议一并处理）

1. **`W1-PM-P2-01`（`--sample` 抽样多样化与 `can_spar: false` 过滤）**：`check-v120-social-banter.mjs:L495` `--sample 10` 顺序遍历前 10 个 NPC 导致抽出的 10 句里 6 句都是安平良民（且把 `esw` 切磋配给 `can_spar: false` 的铁老汉），建议 `--sample N` 按「门派掌门 / 反派四幕 / 跃迁再震惊 / 闻名顿悟 / 悬赏 / 良民 / 雪豹 / 战外闲言」均衡分层抽样并遵守 `can_spar` 真实可达性，方便 Wave 2 CR-2 高效盲审。
2. **`W1-PM-P2-02`（L2 名宿覆写防被通用 `pri: -1` 规则饿死）**：`banter.ts:L193` 中 `if (top && (top[0] >= 8 || !l2))` 会令 Squad A 的 `fb_recognize_victor_spar`（分值 `9+2-1 = 10 >= 8`）在所有复战中压死 22 名宿的 `overrides[mk].os`，建议在 Wave 2 启动前明确：凡 `pri < 0` 的兜底规则在 `l2` 存在且非强情境（如非 `underestimate_* / ms_shock / leap / relEvent / R4_ACTIVE_TEACHER*`）时优先让位给名宿专属池，或支持可选 `mix: true` 混入扩容防连磋撞句。

---

## 五、Wave 1 R2 放行核验清单

`v120-wave1-core` 联合修复 `v120-cr-eng`（`3×P0 + 3×P1`）与本报告（`3×P0 + 3×P1`）全部缺陷后，提请 R2 复审并确认：
- [x] `W1-PM-P0-01` + `W1-CR-P0-02`：清除 `'提示'`/`'已处理'` 退化兜底，`cli-runner --bundle demo` 全指令与 `resolveSafeFameName` 100% 干净可读中文；
- [x] `W1-PM-P0-02`：修复 `banter.ts`（`AWE_ST = new Set(...)`，`ms` 不再误判 `awe`）与 `save.ts`（精确 4 键 `_br/_sr/_srt/_dq` 剥离，`_s/br` 零丢失）并补单测；
- [x] `W1-PM-P0-03`：非枢纽核心房（武馆/县衙/铁铺/小院/西街）命中未感叹新事迹必出 1 句 `room_ambient`；
- [x] `W1-PM-P1-01`：`know_disciple` 覆盖 `R5_FORMER_MASTER` 与 `R7_TOWN_MENTOR`；花间驻颜眼收窄至 3 位 `cautious` 师长；`S1` 兼容 `delayedLeap`；`b16` 仅在真实施放跨派 `unlock>=60` 绝招后置位；
- [x] `W1-PM-P1-02` + `W1-CR-P1-03`：收紧 `check-v120-social-banter.mjs` 字数（`20/24`）、补齐 `L3B` 叠词/括号/Cleanroom/全阶段长度与 `L4` `Red-12`/护镖豁免/`Red-15`/老档苏醒校验，并修复 `banter_core.yaml:L320`；
- [x] `W1-PM-P1-03` + `W1-CR-P0-01/03` + `W1-CR-P1-02`：修复 PRNG 位级漂移（`inhales=79` 零漂移）、接通 `dr/dw/drw` 与 `queries.ts:L633`、精简 `social.ts`/`banter.ts` 并恢复白名单外文件与 0 公开 API 混淆、按 Spec v1.2 达标 `code_gzip9 = 189,559 B <= 190,000 B < 192,512 B`。

**R1 签字**：`WAVE1-SIGN-OFF (R1): FAIL (P0=3, P1=3, P2=2)`

---

## 六、Wave 1 R2 独立一手复核结果（`#1324`，Spec v1.2）

### 6.1 R1 全部 8 项缺陷关闭确认与核心门禁一手实测

1. **包体与 PWA/CAP 门禁（Spec v1.2 达标）**：独立实跑 `check:pwa-artifacts -- --all`：`[PWA-ARTIFACTS-OK] code_gzip9=189559 B (< 192512 B; index-BdBN6bpP.css=4604B, index-D1v2_iiH.js=184955B); world_gzip9=148384 B (<= 262144 B); sw_sri=6/6; zod_leaks=0`，`[CAP-ARTIFACTS-OK] sw_files=0; total_files=5`；`scripts/check-pwa-artifacts.mjs` 已按 Option A 设为 `MAX_CODE_GZIP_BYTES = 192_512`（188 KiB）。
2. **PRNG 零漂移与数值门禁（100% 一手验真）**：独立实跑 `content:balance-check`：`duel·classic_free vs 明心禅师: winRate=100% (16/16), inhales=79`（位级零漂移）、`Gate-M6 786/0/0`、`Gate-M5F 92/0/0`、`[BALANCE-GATE-OK]`；独立实跑 `check:social-banter -- --seed-mode --sample 10`：`L1=63+24+2/12ties/20deeds/10hubs`、`L2=1460 (0 ghost)`、`L3A=9945`、`L3B=601/19 stages`、`L4=403 real bouts (0 PRNG drift)`、`[V120-GATE-OK]`。
3. **禁改区、API 完整性、兜底质量与文件卫生**：
   - `anping-demo.bundle.json` SHA-256 恒为 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（0 diff）；实测 `anping-demo` `STATUS` / `MAP WORLD` / `MAP REGION` / `DUEL` 全为自然可读中文，`mkPack = 0`、`'提示' = 0`、`'已处理' = 0`、`ContextQuickTextRow` `'暂不可用' = 0`、`wcExt >= 444` 全部为有效可读中文回退；
   - `packages/engine/src/` 与 `packages/content-schema/src/` 导出公开符号 `REMOVED_EXPORTED_SYMBOLS = []`（`0` 公开 API 更名）；`git diff` 回归至 29 个 Wave 0+Wave 1 合法文件，`vite.config.ts` / `pnpm-lock.yaml` / `content/core/**` / `anping_demo/**` / `apps/cli-runner/**` / `63` 份既有单测均 `0` 改动；
   - 52 份变更/新增文件实扫 **0 BOM / 0 CRLF / 0 Emoji**；`ws.py doctor` = `0 errors, 0 warnings`；
   - R1 全部 `3×P0 + 3×P1 + 2×P2`（含 `ms -> rough`、精确 4 键剥离、5 处非枢纽核心房单事迹实测出句、`周教头/旧师 -> know_disciple`、花间 3 师长收窄、`b16` 普攻不误置、L2 `玄微真人` 覆写不被 `pri:-1` 饿死、分层抽样）均经实机脚本逐项验证关闭。

---

### 6.2 R2 新检出阻断缺陷（1 P0 + 1 P1，均经实盘脚本直接复现，须 R3 修复后放行 Wave 2）

#### `W1-PM-R2-P0-01`：`banter.ts` `fmtLine` 对未识破驻颜的低眼界 `underestimate_*` NPC 误用 `ageless` 称谓列，导致全图 36 处（含 Wave 3 Shot 2 与 `--sample 10 #07`）批量渲染「高人乳臭未干 / 怪胎年纪轻轻 / 高手气息平平」严重 OOC

- **定位**：[banter.ts:L161-L165](file:///D:/projects/wuxia-mud/packages/engine/src/banter.ts#L161-L165) `fmtLine`（及 [banter.ts:L174-L183](file:///D:/projects/wuxia-mud/packages/engine/src/banter.ts#L174-L183) `fmtOut`）、[scripts/check-v120-social-banter.mjs:L270-L280](file:///D:/projects/wuxia-mud/scripts/check-v120-social-banter.mjs#L270-L280)。
- **一手实机复现证据**：
  - Table E.2（[v120-data-tables.md:L231](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md#L231)）明确定义 `addr_table` 第 4 列为 **`ageless（真驻颜高眼力识破）`**；
  - 实跑驻颜宗师（`age=88, r=49, apparentAge=24..28` 及 `age=50, r=41, apparentAge=30`）遭遇未识破驻颜的低眼界 NPC（`percept = underestimate_youth / underestimate_plain`），跨 3 性别命中 **`36×3 + 34 = 142` 处语义自相矛盾**（另含 18 套动态悬赏）：
    - `凌霜教习(underestimate_youth)`：`「高人乳臭未干，竟敢挡我去路？」`
    - `侍墨清墨(underestimate_youth)`：`「高人年纪轻轻，便敢来寻清墨讨教？」` / `「看高人这般年少，今日便教你知道江湖险恶。」`
    - `黑风悍匪(underestimate_youth)`（**即 Wave 3 验收 Shot 2 必拍镜头！**）：`「怪胎年纪轻轻就敢拦路，今天叫你长长记性！」`
    - `翻山虎(underestimate_youth)`（**即本次 `check:social-banter --sample 10` 实出 `#07`！**）：`「怪胎年纪轻轻就敢拦路，今天叫你长长记性！」`
    - `疤面恶徒(underestimate_youth)`：`「看怪胎这副嫩模样，怕是连血都没见过吧！」`
    - `孙二屠夫 / 陈捕头 / 铁震岳 / 桑飞虹(underestimate_youth)`：`「高手年纪尚轻，可别小看了江湖水深！」`
    - `孙二屠夫(underestimate_plain, app=30)`：`「高手气息平平，就让咱掂量掂量你的斤两。」`
  - **为什么必须 Wave 1 修毕而非推迟**：Wave 2 五组写手严禁修改 `packages/engine/src/banter.ts`，若带此缺陷进入 Wave 2，全部 `underestimate_*` 战内台词在驻颜档都会渲染 OOC 病句且必然导致 Wave 3 Shot 2 实拍返工。
- **最小修复方案（约 `+20 B gzip-9`）**：
  1. 在 `banter.ts` `fmtLine`（及 `fmtOut`）解析 `{addr}` 的年龄列时，增加识破门控：当 `sc && sc[7] === 'ageless'` 且说话人未识破驻颜/高人态（`sc[0] !== 4 && sc[0] !== 5 && sc[0] !== 2 && !shocked`）时，按肉眼所见外貌龄 `sc[6] <= 28 ? 'youth' : 'adult'` 查表（`see_through_ageless / sense_unfathomable / recognize_victor / shocked===1` 仍保留 `'ageless'` 查表，高眼力宗师与黑风总舵主识破驻颜称 `高人/道友/怪胎/妖女` 逻辑 100% 保持，低眼界悍匪/侍墨/屠夫对肉眼 24 岁驻颜玩家则自然落为 `小崽子年纪轻轻` / `少侠年纪轻轻` / `汉子气息平平`）；
  2. 在 `scripts/check-v120-social-banter.mjs` `L3A` 补入硬红线：当 `sCtx.percept.startsWith('underestimate_')` 且 `stage === 'os' || stage === 'od'` 时，渲染正文严禁命中 `/怪胎|妖女|狂徒|高人|高手|老前辈|前辈/`；并在 `v120-social-banter-engine.test.ts` 补入回归断言。

---

#### `W1-PM-R2-P1-01`：`selectCombatTextDeck` 在 `post_combat_choice` 阶段违反 CQRS 纯只读铁律，每次 React 重渲染均原地污染 `state.extensions._br`（Wave 2 扩容 `edp` 后将直接引发求饶卡片闪烁跳字）

- **定位**：[queries.ts:L633](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L633) & [combat.ts:L750-L751](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L750-L751)。
- **一手实机复现证据**：
  - `queries.ts:L633` 写作 `buildPostCombatChoiceBlock({ ...state }, npc, reg)`；因 `{ ...state }` 仅为浅拷贝，`state.extensions` 仍与原 `state` 共享同一对象引用；
  - `buildPostCombatChoiceBlock` 调用 `resolveCombatBanter(state, npc, 'edp', reg, { mode: 'duel' })` 时未传 `readOnly: true`，导致每次调用 `selectCombatTextDeck(state, reg)` 都会原地改写 `state.extensions['_br']`；
  - 实跑验证：连续两次调用 `selectCombatTextDeck(stD, reg)` 后 **`CQRS_MUTATED: true`**，`stD.extensions['_br']` 被重复压入 `3049331585`（挤占近期禁重环）；一旦 Wave 2 为 `edp` 填入 `>= 2` 条台词，玩家在 `[饶他一命] [痛下杀手]` 界面任意触发重渲染（如点击确认弹框）都将导致求饶台词实时跳变闪烁。
- **最小修复方案（约 `+12 B gzip-9`）**：
  - 为 `buildPostCombatChoiceBlock(state, npc, reg, readOnly = false)` 增加可选 `readOnly` 参数并透传至 `resolveCombatBanter(state, npc, 'edp', reg, { mode: 'duel', readOnly })`；
  - `queries.ts:L633` 改为 `buildPostCombatChoiceBlock({ ...state }, npc, reg, true)`；
  - 在 `v120-social-banter-engine.test.ts` 与 `check-v120-social-banter.mjs` L4 CQRS 检查中补充 `selectCombatTextDeck` 在 `post_combat_choice` 下的 `JSON.stringify` 零变异断言。

---

### 6.3 R2 P2 记档项（非阻断）

- **`W1-PM-R2-P2-01`（CI 挂载跟进）**：`.github/workflows/deploy.yml` 尚未挂载 `pnpm check:social-banter`（因 Wave 1 尚处 `--seed-mode`，推迟至 Wave 2 内容满额后挂非 seed 全量门禁合情合理，记入 Wave 2/3 交接清单防遗漏）。

---

### 6.4 Wave 1 R3 快速放行核验清单（仅 2 项微小改动）

- [x] `W1-PM-R2-P0-01`：`banter.ts` `fmtLine` / `fmtOut` 仅在 `see_through_ageless / sense_unfathomable / recognize_victor / shocked===1` 时查 `ageless` 称谓列，其余低眼界态按肉眼 `apparentAge <= 28 ? 'youth' : 'adult'` 查表；`check-v120-social-banter.mjs` `L3A` 与引擎单测补入 `underestimate_*` 防 `怪胎/高人/高手` 回归守卫；
- [x] `W1-PM-R2-P1-01`：`buildPostCombatChoiceBlock` 支持 `readOnly` 参数，`queries.ts:L633` 传 `true` 彻底消除 `selectCombatTextDeck` 对 `state.extensions._br` 的副作用，并补入单测断言；
- [x] 复跑 `build:pwa` + `check:pwa-artifacts -- --all`（确认仍满足 Spec v1.2 `code_gzip9 <= 190,000 B < 192,512 B`）、`check:social-banter -- --seed-mode --sample 10`（确认 `#07` 翻山虎输出 `小崽子` 而非 `怪胎`）、`content:balance-check`（`inhales=79`）与单测全绿。

**R2 签字**：`WAVE1-SIGN-OFF (R2): FAIL (P0=1, P1=1, P2=1)`

---

## 七、Wave 1 R3 终审独立复核与放行签字（`#1330`，Spec v1.2）

针对 R2 全部 3 项阻断缺陷（`W1-PM-R2-P0-01` / `W1-PM-R2-P1-01` / `W1-CR-R2-P1-02`），均已完成源码读码与真实引擎/WSL 门禁一手验真：

1. **`W1-PM-R2-P0-01` / `W1-CR-R2-P0-01`（`banter.ts:L166-L170,L226`）—— 实测 142 处 OOC 病句归零（`0/142`）**：
   - `fmtLine` 新增 `shocked` 参数并执行精确门控 `sc && sc[7] === 'ageless' && sc[0] !== 4 && sc[0] !== 5 && sc[0] !== 2 && !shocked ? (sc[6] <= 28 ? 'youth' : 'adult') : pAgeTier(s, sc)`；
   - 独立实跑 6 档驻颜/年少/年迈矩阵（`ageless_24_{m,f,u}` / `ageless_32_m` / `elder_78_novice_m` / `prodigy_20_m`）：**`underestimate_ageless_addr_clashes = 0`**；
   - 关键实景逐条核验：`黑风悍匪`（Wave 3 Shot 2）`「小崽子年纪轻轻就敢拦路，今天叫你长长记性！」`、`翻山虎`（`--sample 10 #07`）`「小崽子年纪轻轻就敢拦路，今天叫你长长记性！」`、`侍墨清墨` `「少侠年纪轻轻，便敢来寻清墨讨教？」`、`桑飞虹` `「少侠年纪尚轻，可别小看了江湖水深！」`；同时 `李清漪 / 苏晚词 / 梅婆婆` 仍精准触发 `see_through_ageless` 称 `高人/高手`。
2. **`W1-PM-R2-P1-01` / `W1-CR-R2-P1-01`（`combat.ts:L750-L751` + `queries.ts:L633`）—— CQRS 零变异实测通过**：
   - `buildPostCombatChoiceBlock(state, npc, reg?, readOnly = false)` 透传 `readOnly` 至 `resolveCombatBanter`，`selectCombatTextDeck` 传 `true`；
   - 独立实跑在 `post_combat_choice` 连续两次调用 `selectCombatTextDeck(stD, reg)`：**`CQRS_MUTATED_1: false`、`CQRS_MUTATED_2: false`、`QUOTES_IDENTICAL: true`**。
3. **`W1-CR-R2-P1-02`（`scripts/check-v120-social-banter.mjs` Sec 4.3）—— 4 场隔离护镖决斗真跑验证**：
   - 已改为直接调用 `startCombatInPlace(cur, eid, 'duel', reg)` 与真实命令 `'COMBAT_POST_CHOICE'`，实跑 `check:social-banter -- --seed-mode --sample 10` 输出 **`L4=407 real bouts (0 PRNG drift, escort+1hop+Red12+Red15+legacy+13settle+CQRS+WXM1+silence OK)`**，`[V120-GATE-OK]`。
4. **全量核心门禁与守恒指标一手复验（Spec v1.2 全部达标）**：
   - `check:pwa-artifacts -- --all`：`[PWA-ARTIFACTS-OK] code_gzip9=189610 B (< 192512 B; <= 190000 B Wave 1 软线，余量 +2902 B; index-BdBN6bpP.css=4604B, index-C5etPQMQ.js=185006B); world_gzip9=148384 B (<= 262144 B); sw_sri=6/6; zod_leaks=0`，`[CAP-ARTIFACTS-OK] sw_files=0; total_files=5`；
   - `content:balance-check`：**`duel·classic_free vs 明心禅师: winRate=100% (16/16), inhales=79`**、`Gate-M6 786/0/0`、`Gate-M5F 92/0/0`、`[BALANCE-GATE-OK]`；
   - 守恒与卫生：`anping-demo.bundle.json` SHA-256 恒为 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`、`REMOVED_EXPORTED_SYMBOLS = []`（`0` 公开 API 更名）、52 份变更/新增文件 `0 BOM / 0 CRLF / 0 Emoji`、`ws.py doctor` = `0 errors, 0 warnings`。
   - 仅保留 1 项非阻断记档 P2（`W1-PM-R2-P2-01`：`.github/workflows/deploy.yml` 挂非 seed `pnpm check:social-banter`，留待 Wave 2 五组写手完稿后与 Wave 3 集成同步落盘）。

---

**Wave 1 终审最终签字**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0, P2=1)`**（放行封单 Wave 1 并启动 Wave 2 五组并行创作！）
