# 《武侠文字坛（wuxia-mud）》`v1.2.0` 大版本设计规格书（Spec v1.2）

- **版本号与发布定位**：`v1.1.6` -> **`v1.2.0`**（大版本升格：「活态江湖 · NPC 关系网、可持续扮猪吃虎与战内外动态交互系统」）
- **编制角色**：`req-align-auditor`（全周期独立需求对齐与 PM 总控）
- **开发分支与当前状态**：`feat/v1.2.0-living-jianghu-social-system`（切自 `main @ 304b568`，`v1.1.6` 线上 `6/6` SRI 已全绿验收）；Spec v1.1 已获双路独立 Spec CR 全票 `PASS (P0=0, P1=0)`（`v120-cr-ux` #1297 + `v120-cr-eng` #1298），Wave 0 已双票 `PASS` 封存（`81/81` Sealed，`code_gzip9 = 180,588 B`），Wave 1 已双票 `PASS` 封存（`82/82` Sealed，`code_gzip9 = 189,610 B`，`L4 = 407`）；本稿按 `#1318` / `#1320` 与 `#1347` 协调者拍板补录 **Spec v1.2 修订条款**（透明校准 `MAX_CODE_GZIP_BYTES = 188 KiB` 与 Wave 2 `world_gzip9` 软考线 `<= 220 KiB < 256 KiB`，业务与功能契约 100% 沿用已冻结 Spec v1.1）。
- **配套单一真源数据表**：[v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md)（Tables A–H，含全图 63 静态 NPC + 24 悬赏、12 显式边 + 10 枢纽、20 无幽灵事迹、12+1 声线、22 名宿声线锚卡、二维称谓表、6 份隔离 YAML 分片、Wave 0 清单、完整 `BanterCtx`/`when` 枚举与 `Red-01..15` 红线总表）
- **配套总控台账**：[v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md)

---

## Spec v1.2 修订条款（`#1317` 实盘证据 + `#1318` 协调者拍板 · 方案 A 零技术债包体校准）

1. **`MAX_CODE_GZIP_BYTES` 透明升档（`180 KiB -> 188 KiB`）**：鉴于 Wave 1 R2 在严守 0 API 改名、0 白名单外越界、0 兜底退化后的实盘测量证实，完整 `social.ts` + `banter.ts` + 三主题轻渲染真实代码增量为 `~9.8 KiB` gz9（此前 `180 KiB / 184,320 B` 为 `v1.0.0` 内部基线），经协调者正式批准将 `v1.2.0` 大版本 `scripts/check-pwa-artifacts.mjs` 的 **`MAX_CODE_GZIP_BYTES` 透明调整为 `188 KiB (192,512 B)`**（仅 `+8 KiB / +4.4%`）。
2. **新分阶段门禁红线**（`#1318` + `#1320` + `#1347` 校准）：
   - **Wave 1 出口软门禁**：`code_gzip9 <= 190,000 B`（已实测 `189,610 B` 封存；Wave 2 为纯 YAML `+0 B` JS，硬红线下仍稳余 `>= +2,512 B`）；
   - **Wave 2 / 终态 `world_gzip9` 软考线（`#1347` 协调者裁决）**：由原估算 `190 KiB` 放宽至 **`<= 220 KiB (225,280 B) < 256 KiB (262,144 B)`**，以完整保留五组写手创作的 `2,752` 条双倍丰度高文采语料不裁文采（实测 `208,453 B / 203.57 KiB`，距 256 KiB 硬上限仍余 `+53,691 B / +52.43 KiB`）；
   - **`v1.2.0` 终态发布软门禁**：`code_gzip9 <= 190,500 B < 192,512 B`（硬上限 `188 KiB`）、`world_gzip9 <= 220 KiB < 256 KiB`（硬上限 `256 KiB`）；
   - **保持不变项**：`MAX_WORLD_GZIP_BYTES = 256 KiB (262,144 B)`、`apps/mobile-web/vite.config.ts` 严格 `0 diff`、`anping-demo.bundle.json` SHA-256 严格 `0 diff`、`sw_sri = 6/6`、`zod_leaks = 0`。
3. **代码洁净度永久禁令**：**严禁以混淆公开导出 API 命名或退化 `anping-demo` 可读中文兜底换取字节**（彻底禁止类似 R1 `mkPack('提示')` / `w('暂不可用')` / 重命名导出属性名等技术债手法）。

---

## Spec v1.0 -> v1.1 双路红队审查逐号闭环总表（10×P0 + 11×P1 + 7×P2 全清）

| 来源与编号 | 核心缺陷摘要 | Spec v1.1 精确闭环落点 |
| :--- | :--- | :--- |
| **`ENG-SPEC-P0-01`** | `L-B3` 已被 `v1.1.6` 清理且剩余回退分支锁死 2 份前端单测；可读兜底律下 `S1+60%S2` 仅压至 `~181,126 B`；`stats.ts:L678-686` 含 `detailHint/duelWarning` 单测锁；正则需限新增下标 | §1.1 / §2.1 / §2.2 / Table G：彻底移除 `L-B3`；`stats.ts` 禁动 `detailHint` 仅下沉 `duelWarning`（保留 `'生死决斗'` 与 `can_spar===false` 分支）；Wave 0 扩权至安全未测 `S1(135)+S2(75~85%)+必要安全S3` 确保带可读中文兜底压至 `<= 180,800 B`；正则门禁限定 `idx >= 138` |
| **`ENG-SPEC-P0-02`** + **`UX-P1-03`** | `TextBlockView` 不收 `DialogueTextVM`；React 只读选择器严禁写态污染；简单前置 `socialLead` 致归墟双身与王阿婆上下行人格分裂 | §4.2 / §4.4：冻结严格 CQRS 读写分离（`selectDialogueTextFrame`/`selectSceneTextView`/`selectNpcTextSheet` 100% 纯只读）；`room_ambient` 仅限 `enterNodeAndEmit`；`talk_open` 仅限 `engine.ts TALK_NPC`，暂存 `extensions._dq`（`WXM1` 剥离）经 `formatDialogueBlock` 映射 `TextBlock.quote` 并在 `ADVANCE_DIALOGUE` 保留；支持 `replaceOpeningLine` 仅对 4 处安平新人纯风味行替换 |
| **`ENG-SPEC-P0-03`** + **`UX-P0-04`** | `tokens.css` 不存在 `--t1/--t2`；`.is-combat .i-sn` `12px/--ink3` 致对比度跌破 `5.68:1`、`.sn-q` 三处字号分裂；古屏 `.ct-q` 暗底粘连；缺块内插槽顺序 | §4.4：修正为真实变量 `--ink/--ink2/--ink3/--ln/--bd/--bg2/--bgp/--acc/--rt4`；冻结完整 `.ct-q`（细框防古屏粘连）、`.sn-q`（统一字号与主墨对比度 `9.82~13.43:1`）、`.q-sp`（`5.68~6.59:1`）、`.sn-st` 样式；锁定战后 `结算->.sn-q->.sn-st`、抉择 `.sn-q` 置按钮上、进房 `.sn-q` 置正文下；增 Wave 1 CSS 变量完备单测 |
| **`ENG-SPEC-P0-04`** | 结算多变体漏保 `切磋点到为止`+`如常复原`、`v116` 决斗胜两句逐字断言与 `markTeacherGraduatedInPlace` | §4.2 / §5 / §6.2：采纳零破测方案 A——`sw` 全池必含 `切磋点到为止` 与 `如常复原`（禁 `切磋无掉落`）；`duel_win` 保留两句原主句，由 `.sn-q` 收招语承载丰富个性；`wcExt(reg, 55)` 不动；补齐 63 份单测精确行号对照表 |
| **`ENG-SPEC-P0-05`** | §3.2 `5` vs `6` 分片冲突、漏 `addr_table/settlements/minor_echoes`、缺 Partial Shard Schema、冒号 ID 撞死 `NonEmptyIdSchema` | §3.2 / Table B/C/D/F：统一为 **5 组写手独占 `6 份` YAML 分片**，明确两池顶层键清单、Partial Shard + Merged Bank 双阶 Schema 与 pack-generic 按键路由；**全量消除冒号 ID**（统一改下划线 `bty_<archId>` / `group_liuling` / `sect_xuanzhen` / `bty_xuanzhen`，100% 合规 `NonEmptyIdSchema`） |
| **`UX-P0-01`** + **`ENG-SPEC-P2-01`** | `resolveSafeFameName` 直拼 `那位+computeEndingEpitaph` 产病句/叠词/兵种错位/未抗卸装/明文禁词撞 Cleanroom | §4.1(5)：改为 `social.ts` 独立纯人物名词回退表（不自带 `那位`、按 `topDeedBit`+兵种+抗卸装 `playerTrueRealm` 选词、通用兜底 `神秘高人`）；`{fameName}` 句干禁前缀 `那位/这位`；复用 `forge.ts` `validateCustomWeaponBaseName` 码点禁词 |
| **`UX-P0-02`** | `isVisuallyAgeless` 误用 `||` 将 16~28 岁 `ageDelta=0` 真实年轻人判为驻颜老怪 | §4.1(2) / §6.1：修正为 `apparentAge <= 34 && (p.age - apparentAge >= 12)`；年少返璞奇才归 `sense_unfathomable`；Layer 3 扩至 15 画像（新增 `P15_young_prodigy: age=20, r=49`） |
| **`UX-P0-03`** | `钱掌柜`/`陆小胖` 绑 `rough` 与 `采花贼` 共池、`柳三娘` 绑女侠、`v_zen_monk` 错绑 `formal`、非道门喊 `道友`、`S3/S4` 尊称 50 岁菜鸟 `老前辈` | Table A / E.1 / E.2：`v_zen_monk -> monk`；增 `taoist`（仅玄真观）与 `senior`（`S3/S4` 对 `elder` 非 `awe` 用 `老兄/阁下`）；`formal × ageless -> 高人`、`peer × ageless -> 高手/高手/高人`；8 良民全阶段锁 `R9_CIVILIAN_DUEL`（`钱掌柜/柳三娘` 显式 `tone: formal`）；`陆小胖` 改归 `v_jianghu_ranger (tone: peer)` |
| **`UX-P0-05`** | 仓内缺 `rel`/`when` 枚举、`Red-01..15` 总表、6 槽位误记 `4+1`、缺 `ref_title` 防直呼掌门名讳/`『{skill}』`/禁前缀/`pose` 3~5 字及叠词律、2 声线缺 `mood` | §3.2 / §5 / Table E.1 / Table H：仓内新增 **Table H** 自包含固化全部 10 级 `rel`、16 项 `when` 枚举与 `Red-01..15` / `G01..10`；统一称 **6 槽位白名单**；`social_graph.yaml` 增可选 `ref_title`（2~4 字敬称）；锁 `『{skill}』`、`{addr}` 禁前缀、`pose` 3~5 字及防叠词；Table E.1 补 `v_scholar_gentle` `shock, bow` 与 `v_grandmaster` `fierce` |
| **`ENG-SPEC-P1-01`** | `playerTrueRealm` 混入 `cbrt(10*exp)/5` 造成面板与眼界脑裂 | §4.1(1)：移除 `exp` 项，直接复用 `computeBestLearnedCombatEffLevels`（与面板/驻颜/`resolvePerceivedNpcRealm` 100% 同源） |
| **`ENG-SPEC-P1-02`** | `WXM1` 实测基线 `2,909 / 3,000`；`b18` 写 `npcOverrides` 15 和平人即撑爆 `3,000`；漏剥 `_srt`；缺 `validateNpcOverrides` 与 `draw` 映射 | §0.1 / §1.3 / §3.1：更正基线 `2,909 / 3,000`；废除 `b18` 写 `npcOverrides`（交谈与首次揭面防复读 100% 归口 `extensions._sr`，`b18..19` 留作预留位 `0`，和平交谈 `WXM1 +0`）；`encodeSaveCode` 剥离 `_br/_sr/_srt/_dq`；`combat.ts` 禁对 `npc_p3_escort_bandit_1..4` 写 `m`；`draw` 归 `lastBeatType=6`；补 `save.ts` `validateNpcOverrides` |
| **`ENG-SPEC-P1-03`** | 1 合秒杀 `roundsFought===0` 漏写 `m`；`bM` 第 1 合冷却死锁；`b0..3` 4 位对 5 拐点冲突；`d_unarmed_vs_armed` 受缴械误判 | §3.1 B / §4.3：有效交锋改为 `(playerActions ?? 0) >= 1 \|\| (roundsFought ?? 0) >= 1`；冷却改 `spokenCount === 0 \|\| c.round - lastSpokenRound >= 2`（`ms_shock` 在 `shocked===0` 时可绕过）；锁定 `b0=mh, b1=mc, b2=mp, b3=mr`，`ms` 用 `c.round>=6 && spokenCount===0`（保 8-bit `b6..13` 兼容 `max_rounds_draw=200`）；`d_unarmed_vs_armed` 改查 `derivePlayerStats().hasWeapon` |
| **`ENG-SPEC-P1-04`** | `gameStore.ts:L1117/L1131` 回放漏开战/结算 `quote`；`at===1` 逐拍剧透；`registry.ts` 漏算客户端预算与零 `./schemas.js` 禁令 | §1.1 / §3.2 / §4.4：修正 `L1117` 与 `L1131` 归档；`TextBlockView` `at===1` 门控 `visibleBeatCount === undefined \|\| visibleBeatCount >= block.beats.length`；§1.1 补入 `registry.ts (+100~160 B)`，§3.2 严禁 `registry.ts` 新增 `./schemas.js` import |
| **`ENG-SPEC-P1-05`** | 离线机检须用 `tsx` 挂 `deploy.yml`；Layer 3 漏检 13 阶段；`content-schema` 单测防 15s 超时 | §6.1 / §6.3：冻结 `tsx scripts/check-v120-social-banter.mjs` 与 `deploy.yml` 挂点；新增 **Layer 3B 19 阶段全池穷举静检**；冻结 `v120` Schema 负例直测子 Schema（单 `it <= 3` 次全包校验 + `30_000` 超时、禁高回溯 `z.union`） |
| **`UX-P1-01`** | `LEAP_CROSS_SECT` 缺技能->门派推导且误判本门绝学；单场多跃迁次战违 `Red-11`；低眼界旧识开战透视 | §4.1(4)：固化 `deriveSkillSectCode` 前缀表并增 `curSect !== npcSectCode`；战后同步全部本场观测位（`seenRealm/seenTopRealm/seenForgeWeapon`）；低眼界旧识跃迁延迟至战中首击 `S1/S2` |
| **`UX-P1-02`** | `sparRun` 中间场 450ms 闪现完整 `.sn-q` 与 `[回放本战]` | §4.4(3)：冻结 `isMidSpar` 判断跳过探索舞台 `settlement`/`postRep`/`.ct-q` 仅留 `'sp'`，同时照常完整归档回放 |
| **`UX-P1-04`** | 邪道暗榜仅 1/12 为 `tp=a` 吃不到放宽线；`exp>=120万` 仅剩 `沧溟总魁(c)` | §4.1(3)：放宽线扩为 `isTransientFoe && (tp === 'arrogant' \|\| tp === 'proud_polite')`；诚实锁定 `exp>=120万` 轻敌活水主阵地为 24 悬赏，`沧溟总魁` 走枭雄硬核对决 |
| **`UX-P1-05`** + **`ENG-SPEC-P2-02`** | Squad A 与 B/C/D 规则权重撞车；Squad D 计数矛盾；缺 22 名宿跨组声线锚卡 | §5 / Table E.4 / Table F：Squad A 仅写 `pri: -1` 兜底规则，B/C/D 按独占 `voice` 认领 `pri: 0`；修正 §5 Squad D 为「5 枭雄 + 1 雪豹」；Table E.4 补齐 22 名宿跨组声线锚卡 |
| **`UX-P1-06`** + **`ENG-SPEC-P2-04`** | `lookDesc` 尾缀易被 `.ds` 灰色吞没且超长折 3 行 | §4.2 / §4.4：收紧至 `8~14` 汉字，行内 `<span className="ms">`（`--ink2` 轻提亮，0 新盒 0 边距），明确覆盖 `bounty_target_*` |
| **`UX-P2-01..03`** + **`ENG-SPEC-P2-03`** | 客栈休息循环闲言、采花贼性别守卫、Shot 4 单标量 `leap` 口径、`cli-runner` 作用域 | §4.2（增确定性 20% 日常闲言门控锁死静默率 `>=80%`）、§4.4（明确 `cli-runner` `renderer.ts` 0 改动）、§7.2 Shot 4、Table B 备注（`bty_r_zhemei` 性别/年龄守卫） |

---

## §0 基线锚点、全周期铁律与 5 项 PM 统一终裁

### 0.1 `v1.1.6` 不可回退一手基线

| 锚点指标 | `v1.1.6` 实测真值 | `v1.2.0` 约束边界 |
| :--- | :--- | :--- |
| `code_gzip9` | `183,564 B`（JS `179,066 B` + CSS `4,498 B`） | Wave 0 实测 `180,588 B`；**Spec v1.2**：Wave 1 门禁 `<= 190,000 B`、终态软线 `<= 190,500 B`，硬红线 `< 192,512 B`（`188 KiB`）；严禁混淆公开 API 或退化 `anping-demo` 兜底 |
| `world_gzip9` | `123,985 B`（`121.08 KiB` / `256 KiB`） | **Spec v1.2（`#1347`）**：软考线 **`<= 220 KiB`**（保留 5 组 2,752 模板丰度，Wave 2 实测 `208,453 B / 203.57 KiB`），硬上限 **`<= 262,144 B`（256 KiB）** 不变（余 `> 52 KiB`） |
| `anping-demo.bundle.json` | `63,427 B`，SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` | **绝对 `0 diff`**（`anping_demo` 不含 `pack3_jianghu_finale`，双新顶层字段严格可选无 `.default(...)`） |
| 存档协议版本 | `CURRENT_SAVE_SCHEMA_VERSION = 1`（`SaveEnvelope v1`） | **保持 `1` 不跃迁**；`v1.0.0~v1.1.6` 老档 0 报错载入并即刻「追溯苏醒」 |
| `WXM1` 存档码长度 | `pack3` 满探索单测实测基线 **`2,909 / 3,000` 字符**（余 `91` 字符） | 稀疏实化 + 和平交谈 `0` 写 `npcOverrides` + 剥离 `_br/_sr/_srt/_dq` + 清理 `bounty_target_*`；既有单测 `<= 3,000` 100% 稳绿 |
| 战斗平衡与确定性 | `content:balance-check` `786/0/0 + Gate-M5F 92/0/0` | **`0` PRNG 漂移、`0` 数值公式变动、`0` 切磋银两变动**，位级恒等 |
| 既有全仓单测与门禁 | `63/63` 文件 `391/391` 用例、`sw_sri = 6/6`、`zod_leaks = 0` | 63 份既有单测全绿（仅 Wave 3 升版同步 3 处 `ENGINE_VERSION` 断言），零降级断言 |

### 0.2 全周期 6 项不可逾越铁律（`LAW-120-01..06`）

1. **`LAW-120-01`（0~1h/天轻松休闲，绝不墨迹、绝无刷分负担）**：彻底废弃 `affinity` 好感度条；战内台词严格 **`+0` 阻塞拍 / `+0ms` 延迟**（附挂 `TextBlock.quote` 不增 `playbackQueue`）；连磋中间场（`isMidSpar`）维持单行 `replaceKey:'sp'` 不闪卡不叠卡；战外 `0` 新增按钮、`0` 新增弹窗、`0` 额外点击，日常进房闲言静默率 `>= 80%`。
2. **`LAW-120-02`（《白金英雄坛说》纯正传统武侠洁净室底座）**：100% 锚定本仓原创 63 静态 NPC + 24 动态悬赏 + 11 区域 + 44 节点 + 六派与逍遥体系；`0` 仙侠/现代网游词、`0` Cleanroom 禁词；严守八卦男锁 / 花间女锁、`v1.0.9` 出师禁骂叛徒、`守碑雪豹` 严锁 `0` 人话、`resolveSafeFameName` 仅对 2~4 字纯简体侠名直呼大名（其余回退纯人物武侠名词，禁病句禁叠词）。
3. **`LAW-120-03`（第一性原理 + 奥卡姆剃刀 + 零图形零 Emoji 零色值膨胀）**：`0` 新增底部 Tab、`0` 新增 CSS 颜色变量、`0` 后台全图 NPC Tick、`0` 人物抽屉额外 `.npc-gr` 占位盒（改以 `lookDesc` 行内 `--ink2` 尾缀零高度呈现）；战斗台词硬尺 `<= 24` 汉字、进房闲言 `<= 22` 汉字，三主题（宣纸/墨夜/古屏）正文对比度 `>= 9.82:1`、说话人 `>= 5.68:1`（全达 WCAG AA）。
4. **`LAW-120-04`（零数值侵入、零 PRNG 漂移、切磋 0 银两）**：`social.ts` 与 `banter.ts` 严禁写入 `state.rngState`（仅只读 `rngState[0]` 作静态盐）、严禁修改伤害/命中/暴击/掉率/银两公式；既有 `786/0/0 + Gate-M5F 92/0/0` 与黄金回放逐位恒等；`cli-runner` `renderer.ts` 保持 `0` 改动。
5. **`LAW-120-05`（Day-1 兜底铁律、零 API 混淆与双包体红线）**：全部新增下标 `idx >= 138` 的 `wcExt` 调用**必须自带可读短中文兜底**（严禁传 `''` / `'!'` / 裸 `'{0}'` 或以 `mkPack('提示')` 掩盖退化），经 `cli-runner --bundle demo` 回归验真；**严禁以混淆公开导出 API 命名或退化 `anping-demo` 可读兜底换取字节**；`vite.config.ts`、`save.ts` 错误串、`TextBlockView.tsx:L132-140`、`stats.ts` `detailHint`、`anping-demo` 与全部既有单测断言串一律禁碰（`scripts/check-pwa-artifacts.mjs` 仅授权按 Spec v1.2 同步 `MAX_CODE_GZIP_BYTES = 188 * 1024`）。
6. **`LAW-120-06`（5 层离线自动化机检 + 3 轮独立 CR + 三主题高清实拍 + CI 防超时）**：新增测试一律采用模块级只读 `cachedWorld`、Schema 负例直测子 Schema（单 `it <= 3` 次全包校验 + `30_000` 超时），杜绝重演 CI Step 6 超时。

### 0.3 5 项 PM 统一终裁（唯一口径，禁止实施期擅自回退）

1. **单 NPC 持久记忆统一为 20-bit `NpcRuntimeOverride.m?: number`（零和平键写入）**：仅在静态 NPC（不含 `bounty_target_*`、`npc_p3_escort_bandit_1..4`、`npc_p2_lingxue_leopard`）真实交手或直属出师时稀疏写入 `m`；**零 `affinity` 写入、零独立 `vars.gm`、零和平交谈写 `npcOverrides`**（`talk_open` 含归墟首次揭面的防复读 100% 归口本地 `extensions._sr`，导出 `WXM1` 剥离 -> 和平交谈 `WXM1 +0`）。
2. **`bounty_target_*` 断流清理 + 护镖/悬赏活水池对称放宽**：`combat.ts` 停写 `bounty_target_*` 入 `npcOverrides` 且禁写 `m` 给 `npc_p3_escort_bandit_1..4`；`reconcileStateWithRegistry` 幂等清理老档历史 `bounty_target_*` 键；活水池轻敌放宽对称覆盖 `isTransientFoe && (tp === 'arrogant' || tp === 'proud_polite')`，使正邪两线 24 悬赏享同等爽感密度。
3. **废止「失忆再轻敌」，确立「四层可持续扮猪吃虎」**：已击败旧识绝不重新轻敌；同境复战走 Stage 2 大佬排面，达成 5 类硬质变触发合法 `leap_amazement` 并全量同步观测位（守住 `Red-11`）；`isVisuallyAgeless` 严格要求 `apparentAge <= 34 && (age - apparentAge >= 12)`（杜绝年轻宗师被误喊百年老怪）。
4. **图谱零冗余声明 + 零冒号 ID + 严格 CQRS 读写分离**：4 圈同组边属性自动推导 + 仅 12 条显式跨圈/同源边；全仓新增 ID 严守 `/^[a-z0-9_]+$/`（零冒号）；战外三触点所有状态写入收口在 `engine.ts step()`，React 只读选择器 `0` 状态写入。
5. **100% 真仓事迹对齐（0 幽灵事迹）+ 零破测结算**：20 项事迹（`bits 0..15` 派生 + `bits 16..19` `vars['jh_d']`）全部可达；结算多变体严守 5 处既有测试硬锚点（零改现有 63 份功能测试）。

---

## §1 双包体与 `WXM1` 收支预算契约

### 1.1 `code_gzip9 < 184,320 B` 收支平衡表（已纳入 `registry.ts` 与实盘可读兜底系数）

| 阶段 / 模块 | 净变化（`gzip-9` 实盘仿真/保守上限） | 累计 `code_gzip9` | 红线裕度（vs `184,320 B`） |
| :--- | ---: | ---: | ---: |
| `v1.1.6` 生产基线 | — | `183,564 B` | `+756 B` |
| **Wave 0 · 瘦身释放**（带可读短中文兜底：安全未测 `Tier S1` 135 串 `-1,637 B` + `Tier S2` 75~85% `~-1,050~-1,250 B` + 必要安全 `Tier S3` UI 串 `~-300~-500 B`；**已移除 `L-B3`**） | **`-2,800 ~ -3,200 B`** | **`<= 180,800 B`**（CR-1 硬门禁） | **`>= +3,520 B`** |
| Wave 1 · `packages/content-schema/src/registry.ts`（`socialAdj` / `banterRulesByStage` / `socialHubsByNode` 只读预索引，禁增 `./schemas.js` import） | `+100 ~ +160 B` | — | — |
| Wave 1 · `packages/engine/src/social.ts`（图谱投影 + 20-bit `m` + 20 事迹 + 对称眼界 + 5 类跃迁 + 纯名词 `resolveSafeFameName`） | `+420 ~ +560 B` | — | — |
| Wave 1 · `packages/engine/src/banter.ts`（Valve 评分器 + 6 槽位 + 安全双半句 + `mix32`/`_br`/`pickReadOnlyLine` + 战内外统一路由） | `+500 ~ +640 B` | — | — |
| Wave 1 · `packages/engine/src/combat.ts` 薄接入（三段 `quote` + `bM` + 4 惊变 + 结算 + 战后写回 `m`/`jh_d`/`ld` + 停写 `bounty_target_*`） | `+220 ~ +310 B` | — | — |
| Wave 1 · `engine.ts / queries.ts / effects.ts / save.ts / formatter.ts`（CQRS 战外写入 + `replaceOpeningLine` + `lookDesc` 尾缀 + 旧师 `b14` + `validateNpcOverrides` 与清理） | `+190 ~ +270 B` | — | — |
| Wave 1 · 前端轻渲染（`TextBlockView` `.ct-q/.sn-q/.q-sp/.sn-st` + `at===1` 防剧透 + `gameStore` `L1117/L1131` 回放与 `isMidSpar` 轻静 + `tokens.css` `~75 B`） | `+200 ~ +290 B` | — | — |
| **Wave 1~3 功能增量合计** | **`+1,630 ~ +2,230 B`** | **`182,000 ~ 183,030 B`** | **`+1,290 ~ +2,320 B`** |
| 极端压力情景（含 `+180 B` Rollup/Terser 重编词频漂移） | `+2,410 B` | **`<= 183,210 B`**（软线 `<= 184,120 B`） | **`>= +1,110 B`**（另有剩余 S2/S3 应急垫） |

### 1.2 `world_gzip9 <= 262,144 B`（`256 KiB`）预算表

| 内容块 | 规模 | `world_gzip9` 预估增量 |
| :--- | :--- | ---: |
| Wave 0 `world_copy.x` 下沉提示串 | `~200 ~ 230` 条 | `+3.4 ~ +4.3 KiB` |
| `combat_banter` 战内语料（87+2 档案 + 二维称谓表 + 12+1 声线 + 22 名宿 + 四幕/跃迁/悬赏/结算） | `~1,040` 句 + `~84` 微态 | `+35.0 ~ +40.0 KiB` |
| `jianghu_social` 图谱（63 节点含 `ref_title` + 12 显式边 + 20 事迹 + 10 枢纽） | 零冗余结构 | `+2.2 ~ +3.2 KiB` |
| 战外三触点语料（进房闲言 + 交谈首句 + `lookDesc` 态缀 + 6 小事迹回响） | `~320 ~ 380` 句 | `+10.5 ~ +13.5 KiB` |
| 跨段中文武侠字典 LZ77 协同红利（约 `-12%`） | — | `-5.5 ~ -7.0 KiB` |
| **净增与终态合计**（基线 `121.08 KiB`） | — | **`+45.6 ~ +54.0 KiB` -> `166.7 ~ 175.1 KiB`**（余 **`> 80 KiB`**） |

### 1.3 `WXM1` 体积预算契约（实盘校准版）

- 实盘校准：`pack3-finale-integration.test.ts:L625-720` 满探索基线为 **`2,909 / 3,000` 字符**（余 `91` 字），导出前含 `TELEPORT` 至 `anping_yamen`；
- 四道零膨胀防线：
  1. **和平交谈 `0` 写 `npcOverrides`**：彻底废除 `b18` 写入 `npcOverrides`，全部战外防复读（含归墟双身首次揭面标记）存本地 `extensions._sr`，导出 `WXM1` 剥离 -> 和平交谈净增 **`0` 字符**；
  2. **三类非静态/活水目标绝不写 `m`**：`bounty_target_*` 彻底不入 `npcOverrides`（`reconcileStateWithRegistry` 幂等清老档残留）、`npc_p3_escort_bandit_1..4` 绝不写 `m`（保留 `defeatedCount` 供老档 `d_escort_master` 回退）、`npc_p2_lingxue_leopard` 绝不写 `m`；
  3. **`encodeSaveCode` 全量剥离瞬态与零值**：强制剥离 `extensions._br`、`_sr`、`_srt`、`_dq`，剥离 `m === 0`、全零空 `NpcRuntimeOverride`、`vars['jh_d'] === 0`、`vars['ld'] === 0`；
  4. **单测标尺铁律**：`pack3-finale-integration.test.ts:L711-725` 与 `v100-full-hero-systems.test.ts:L949` 既有 `<= 3,000` 字符断言 100% 稳绿；`v110-deep-bugfixes` `wxmAfter < wxmBefore + 180` 稳绿。

---

## §2 Wave 0 规格：前置包体瘦身与契约冻结

### 2.1 目标与允许修改文件白名单

Wave 0 严格**零业务功能变化**，只做安全文案下沉与契约冻结：
- **引擎侧允许改动**：[packages/engine/src/](file:///D:/projects/wuxia-mud/packages/engine/src/) 中 12 个文件（`engine.ts`、`cultivation.ts`、`combat.ts`、`queries.ts`、`batch.ts`、`forge.ts`、`effects.ts`、`formatter.ts`、`bounty.ts`、`stats.ts`、`conditions.ts`、`auto.ts`），实盘安全未测 `Tier S1`（`135` 串）+ `Tier S2`（`75~85%` 约 `65~75` 串；其中 `stats.ts:L678-686` **仅允许下沉 `duelWarning` 且兜底必须含 `'生死决斗'` 并保留 `can_spar === false` 独立分支，严禁触碰 `detailHint`**）；
- **前端侧允许改动**：**严禁删除 `TextBlockView.tsx:L132-L140`（`L-B3` 已移除出白名单）**；仅当 `S1+S2` 带可读中文兜底实测尚未压至 `<= 180,800 B` 时，按 Table G.1 授权下沉部分经全仓单测排除的安全 `Tier S3` UI/Store 静态中文长句（`gameStore.ts` / `PureTextOverlaySheet.tsx` / `ContextQuickTextRow.tsx`，全部通过既有 `world_copy.x` 读取并自带可读短中文兜底）；
- **内容侧允许改动**：仅 [content/packs/anping_town/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_town/patches.yaml) `world_copy.x` 顺序顺延追加 `x[138+]`（严禁修改 `x[0..137]` 既有下标及 `ed/es/fp/ui/m` 定长数组！）。

### 2.2 Wave 0 绝对禁区与 Day-1 兜底铁律

1. **严禁触碰**：`packages/engine/src/save.ts`、`vite.config.ts`、`scripts/check-pwa-artifacts.mjs`、`TextBlockView.tsx:L132-L140`、`stats.ts` `detailHint`、`anping-demo.bundle.json` 源清单，以及 Table G.2 所列既有单测断言串。
2. **Day-1 可读中文短兜底铁律（精准作用域 `idx >= 138`）**：所有新增 `wcExt(reg, idx, fb, ...args)`（`idx >= 138`）的 `fb` 参数必须为包含可读汉字的短中文兜底（如 `'内力不足。'`、`'不可越界。'`），**严禁传 `''`、`""`、`'!'` 或裸 `'{0}'`/`'{1}'`**（不溯及 `idx < 138` 既有 `v1.1.6` 遗留的 7 处调用）。
3. **Wave 0 退出门禁（CR-1 硬签收门槛）**：
   - 真实 `pnpm build:pwa && node scripts/check-pwa-artifacts.mjs` 实测 **`code_gzip9 <= 180,800 B`**；
   - `anping-demo.bundle.json` SHA-256 严格 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0 diff`）；
   - 全仓 63 份单测（含 `v020`、`v110-ui-stability`、`v116-guidance`、`cli-golden-replay`）`0` 修改全绿；
   - `content:balance-check` 保持 **`786/0/0 + Gate-M5F 92/0/0`**；
   - `cli-runner --bundle demo` 端到端烟雾输出无 `'!'` 或空提示残留。

---

## §3 持久化位布局与 Schema 规格（单一真源）

### 3.1 `SaveEnvelope v1` 状态扩展（零 Schema 版本跃迁）

#### A. `NpcRuntimeOverride.m?: number`（20-bit 唯一单 NPC 记忆整型，`0 .. 1,048,575`）

定义于 [packages/engine/src/state-types.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-types.ts#L39-L43)，**零 `affinity` 写入、零和平交谈写入**：

| Bit 区间 | 位宽 | 掩码 / 位移 | 字段名 | 精确值域与语义 |
| :--- | :---: | :---: | :--- | :--- |
| `bits 0..5` | 6b | `m & 0x3F` | `seenRealm` | `0..49` = 该 NPC 亲眼见证过的玩家最高真实境界（更新取 `Math.max`，永不回退）；**`63` (`0x3F`) = 未见证交手（unseen）**。8 档 `tier_group (1..8)` 直接 O(1) 查 `reg.bundle.realms.realms[seenRealm].tier_group`（`63 -> 0`） |
| `bits 6..8` | 3b | `(m >>> 6) & 0x7` | `seenSect` | `0=无/散招, 1=xuanzhen, 2=bagua, 3=lingxue, 4=huajian, 5=chilian, 6=xuanying, 7=xiaoyao` |
| `bits 9..11` | 3b | `(m >>> 9) & 0x7` | `lastBeatType` | `0=none, 1=spar_win, 2=spar_loss, 3=duel_spare, 4=duel_win, 5=oneshot_shock, 6=fled_or_draw(撤退或久战平局), 7=duel_loss`（确保任意有效交手后 `m > 0`，绝不被零值剥离误删） |
| `bit 12` | 1b | `1 << 12` (`0x1000`) | `wasShocked` | 曾对该玩家触发过 `shock_reversal` 或 `fame_epiphany` |
| `bit 13` | 1b | `1 << 13` (`0x2000`) | `lostBefore` | 玩家曾在该 NPC 手下战败（`spar_loss / duel_loss`），作为 `LEAP_ROLE_FLIP` 昔败雪耻伏笔 |
| `bit 14` | 1b | `1 << 14` (`0x4000`) | `formerDirectMaster` | 直属出师旧师位：在 `effects.ts` `join_sect` 清 `flag_grad_cur` 前，若 `prevTeacher && flags['flag_grad_cur']` 则对已存在的 `npcOverrides[prevTeacher].m` 置位 `b14`（0 额外键） |
| `bit 15` | 1b | `1 << 15` (`0x8000`) | `seenForgeWeapon` | 已见识玩家自铸剑炉神兵（每战结束按当场装备态同步置位，防 `Red-11` 次战复读） |
| `bit 16` | 1b | `1 << 16` (`0x10000`) | `seenCrossSectMove` | 已见识玩家施展跨派 `unlock_level >= 60` 绝学 |
| `bit 17` | 1b | `1 << 17` (`0x20000`) | `seenTopRealm` | 已见识玩家处于 `r >= 47` 敛息返璞三境（每战结束按 `playerTrueRealm >= 47` 同步置位） |
| `bits 18..19` | 2b | — | `reserved` | 恒写 `0` 预留（和平交谈与归墟首次揭面防复读 100% 归口本地 `extensions._sr`，绝不污染 `npcOverrides`） |

- **编码与老档懒回退约定**：
  - 仅由 `b14` 首次初始化且无交手记录时，`seenRealm` 初始化为 `63`；
  - 解码器 `decodeNpcMem(ov, npcRealm)` 对老档（`ov?.m === undefined`）：若 `(ov?.defeatedCount ?? 0) >= 1`，懒推 `seenRealm = npcRealm`、`lastBeatType = 1`、`seenTopRealm = npcRealm >= 47 ? 1 : 0`；否则视为未交手（`seenRealm = 63, flags = 0`）。

#### B. 全局事迹与瞬态掩码字段

| 存储位 | 位宽 / 类型 | 持久化范围 | 精确布局与语义 |
| :--- | :---: | :---: | :--- |
| `vars['jh_d']` | 31-bit 整型（现用 `bits 16..19`） | 全链路持久（`0` 不写） | 显式高光事迹位图（`bit 16=d_oneshot_elite`, `bit 17=d_unarmed_vs_armed`, `bit 18=d_spared_boss`, `bit 19=d_escort_master`），与 `bits 0..15` 零成本派生事迹按位或合为 31-bit `deedMask`（详表见 Table D） |
| `vars['ld']` | 5-bit 整型（`0..20`） | 全链路持久（`0` 不写） | 最新首次达成的大事迹编号（`bit + 1`），供 `柳三娘 / 陈捕头 / 10 枢纽` 优先播报新鲜热闻 |
| `activeCombat.bM` | 20-bit 整型（`< 2^20`） | 仅战中瞬态（脱战清零） | **`b0=mh`、`b1=mc`、`b2=mp`、`b3=mr`**（4 拐点独立位；`ms` 久战胶着无需独立位，仅在 `c.round >= 6 && spokenCount === 0` 触发一次即因 `spokenCount` 递增自然防重）+ `b4..5` 已播数 `spokenCount (0..3)` + **`b6..13` 上次播报回合 `lastSpokenRound (0..255`，兼容 `max_rounds_draw = 200`)** + `b14..17` 锁定 `perceptId (0..10)` + `b18` `shocked` + `b19` `fameRealized` |
| `extensions._br` | `number[]`（上限 `8` 项） | 本地 IndexedDB 保留，**`WXM1` 剥离** | 战内 + 战外写态渠道共用 32-bit FNV-1a 近期禁重环 |
| `extensions._sr` | `Record<string, number>` | 本地 IndexedDB 保留，**`WXM1` 剥离** | 单 NPC / 枢纽已感叹事迹位掩码（含交谈首次点破与归墟双身首次揭面 `bit 0`，防复读） |
| `extensions._srt` | `number` | 本地 IndexedDB 保留，**`WXM1` 剥离** | 上次日常进房闲言虚拟时间戳（`300s` 冷却） |
| `extensions._dq` | `CombatQuoteMeta` | 本地会话瞬态，**`WXM1` 剥离** | 当前活跃对话 `start` 节点的缓存 `talk_open` 卡片（`ADVANCE_DIALOGUE` 保留不闪烁，切节点或 `END_DIALOGUE` 清除） |

#### C. `save.ts` 兼容、校验与清理契约
- `packages/engine/src/save.ts` 新增 `validateNpcOverrides(raw)`：校验 `raw` 为纯对象，且每项仅含合法可选字段（兼容老档 `affinity`、`killed`、`defeatedCount` 及新增 `m` 满足 `isNonNegInt(n) && n < 0x100000`）；`activeCombat` 增 `isOpt(v['bM'], (n) => isNonNegInt(n) && n < 0x100000)`；
- `reconcileStateWithRegistry`：幂等删除 `npcOverrides` 中前缀为 `bounty_target_` 或不存在于 `reg.npcsById` 的废弃 key；
- `encodeSaveCode`：剥离 `extensions._br / _sr / _srt / _dq`、剥离 `m === 0` 与全零空 `NpcRuntimeOverride` 及零值 `vars['jh_d'] / vars['ld']`；
- `combat.ts`：战后写回时，若 `npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX)` 直接跳过 `npcOverrides` 全部写入；若 `npc.id.startsWith('npc_p3_escort_bandit_')` 或 `npc.id === 'npc_p2_lingxue_leopard'` 保留原 `defeatedCount/killed` 但**跳过 `m` 写入**。

### 3.2 `ContentBundle` 顶层 Schema、6 份隔离 YAML 分片与 `cli.ts` 通用合并规格

- **顶层字段与 `anping-demo` 0 diff 守恒**：在 [packages/content-schema/src/types.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/types.ts) `ContentBundle` 顶层新增两个严格可选字段（**绝不放入 `combat_prose`** 以保 `v115` 15 键测试；**`schemas.ts` 严禁 `.default(...)`**）：
  1. `jianghu_social?: JianghuSocialBankDef`
  2. `combat_banter?: CombatBanterBankDef`
- **5 组写手独占 `6 份` YAML 分片精确顶层键归属**（全置于 `content/packs/pack3_jianghu_finale/`）：
  - **归入 `jianghu_social` 合并池（2 份）**：
    1. `social_graph.yaml`：`nodes`（含可选 `ref_title`）、`ties`、`deeds`、`hubs`；
    2. `social_out_of_combat.yaml`：`social_lines`、`minor_echoes`。
  - **归入 `combat_banter` 合并池（4 份）**：
    3. `banter_core.yaml`：`meta`、`addr_table`、`settlements`、`rules`（`pri: -1` 兜底）；
    4. `banter_voices_orthodox.yaml`：`voices`、`overrides`、`rules`（`pri: 0`）；
    5. `banter_voices_jianghu.yaml`：`voices`、`overrides`、`rules`（`pri: 0`）；
    6. `banter_voices_villain.yaml`：`voices`、`overrides`、`rules`（`pri: 0`）。
- **两阶段 Zod 校验 + `cli.ts` pack-generic 路由（零硬编码路径、零冒号 ID）**：
  1. **单分片校验（Partial Shard Schema）**：`schemas.ts` 导出 `JianghuSocialShardSchema` 与 `CombatBanterShardSchema`（全部子键 `.optional()`，零 `.default(...)`）；`cli.ts` 扫描任意 pack 目录下 `*.yaml` 时按顶层键路由（`'jianghu_social' in record || 'combat_banter' in record`），零硬编码 `pack3_jianghu_finale` 路径；
  2. **合并后校验（Merged Bank Schema）**：对 `nodes / hubs / meta / addr_table / settlements / voices / overrides` 按键深合并（遇重复 key 立即 `L1_DUPLICATE_KEY` 报错）；对 `ties / deeds / social_lines / minor_echoes / rules` 按序拼接并校验 `id` 全局唯一；合并完毕后在 `ContentBundleSchema` 用完整 `JianghuSocialBankDefSchema` / `CombatBanterBankDefSchema` 强校验必选字段齐全；
  3. **零冒号 ID 铁律（100% 兼容 `NonEmptyIdSchema = /^[a-z0-9_]+$/`）**：全仓新增键一律仅用小写字母/数字/下划线——悬赏档案键 **`bty_<archId>`**（含 `bty_default_r` / `bty_default_e`）、边目标群组 **`group_liuling`**、事迹传播范围 **`sect_<id>`** / **`bty_<sect>`**，严禁冒号 `:`；
  4. **6 槽位白名单编译期 Zod 强检**：仅允许 `{addr}`、`{self}`、`{skill}`（仅 `ma` 且强制写为 `『{skill}』`）、`{enemy}`（仅 `settlements`）、`{refNpc}`（仅含 `relEvent` 规则）、`{fameName}`（仅 `fame_epiphany` / 顿悟规则）；任何非法 `{...}` 直接 `build` 报错；
  5. **`zod_leaks = 0` 强禁令**：[packages/content-schema/src/registry.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/registry.ts) 一次性预建只读索引 `socialAdj` / `banterRulesByStage` / `socialHubsByNode`，**严禁从 `./schemas.js` 新增任何 import**（在不修改 `vite.config.ts` 的前提下保持 `zod_leaks === 0`）。

---

## §4 Wave 1 规格：引擎双正交子系统与前端三主题轻渲染

### 4.1 子系统一：`packages/engine/src/social.ts`（认知、图谱投影与可持续扮猪吃虎）

控制在 `~210 ~ 250` 行纯净 TS（`0` 条中文长句硬编码，纯名词短回退表可置 `jianghu_social` 或极简查表），核心接口与不变量冻结如下：

```ts
export type NpcTemperament = 'arrogant' | 'proud_polite' | 'cautious' | 'civilian';
export type PerceptKind =
  | 'beast_instinct'       // 0
  | 'know_disciple'        // 1
  | 'recognize_victor'     // 2
  | 'civilian_alarm'       // 3
  | 'see_through_ageless'  // 4
  | 'sense_unfathomable'   // 5
  | 'accurate_gauge'       // 6
  | 'sense_unease'         // 7
  | 'underestimate_youth'  // 8
  | 'underestimate_elder'  // 9
  | 'underestimate_plain'; // 10

export type LeapKind =
  | 'none'
  | 'LEAP_REALM_TOP'       // r >= 47 且 !seenTopRealm
  | 'LEAP_ROLE_FLIP'       // lostBefore === 1 && defeatedCount === 0 && playerTrueRealm >= npcRealm
  | 'LEAP_REALM_BAND'      // curTierGroup - seenTierGroup >= 2 || curRealm - seenRealm >= 8
  | 'LEAP_CUSTOM_WEAPON'   // 佩剑炉神兵 且 !seenForgeWeapon
  | 'LEAP_CROSS_SECT';     // 战中施放他派 unlock>=60 绝学（详见 §4.1(4) 门控）

export type SocialAcquaintance = 'face_known' | 'name_heard' | 'stranger';
export type SocialStance = 'reverent' | 'warm' | 'respectful' | 'cautious' | 'hostile' | 'fearful';

export interface NpcSocialContext {
  acquaintance: SocialAcquaintance;
  percept: PerceptKind;
  perceptId: number;            // 0..10，直写 bM[14..17]
  leap: LeapKind;               // 仅 seenRealm < 63 且非活水池/异兽/良民时判定
  blindGap: number;             // playerTrueRealm - npcRealm
  apparentAge: number;
  isConcealedRealm: boolean;    // playerTrueRealm >= 47
  isVisuallyAgeless: boolean;   // apparentAge <= 34 && (p.age - apparentAge >= 12)
  topDeedBit: number;           // -1 = 无, 0..19 对应可见最高优事迹
  topDeedFresh: boolean;        // topDeedBit + 1 === Number(state.vars['ld'] ?? 0)
  topDeedUnremarked: boolean;   // 查 extensions._sr
  relEvent: null | { kind: 'ally_defeated' | 'ally_killed' | 'rival_beaten' | 'master_beaten'; refNpcId: string; refNpcLabel: string };
  lastBeatType: number;         // 0..7
  stance: SocialStance;
  isFormerDirectMaster: boolean;// 查 m b14
  isAliasResolved: boolean;     // 归墟双身（安平明心/黑衣客）且 bit 0 已达
}
```

#### 关键算法不变量（已全量吸收 Spec CR 修正）
1. **抗卸装真实境界（与面板 100% 同源，去 `exp` 项）**：
   `playerTrueRealm = Math.max(d.realmIndex, computeRealmIndex(bestLearnedComposite))`（直接复用 `stats.ts` `computeBestLearnedCombatEffLevels(p, d, reg)`，杜绝高经验低技能脑裂）。
2. **真驻颜外貌双锁（严格要求真实显龄差）**：
   `isVisuallyAgeless = apparentAge <= 34 && (p.age - apparentAge >= 12)`（同时成立：`78岁 r=18 -> 51岁` 为 `false`；`22岁 r=49 -> delta=0` 为 `false`，走 `sense_unfathomable` 惊叹年少宗师绝不喊百年老怪；`45岁 r=43 -> 28岁 delta=17` 为 `true`）。
3. **护镖与悬赏活水池对称放宽**：
   - `isTransientFoe = npc.id.startsWith(BOUNTY_ENEMY_ID_PREFIX) || npc.id.startsWith('npc_p3_escort_bandit_')`；
   - `isTransientFoe === true` 时，跳过 Step 1b 个体旧败记忆锁（`seenRealm = 63`），仍经 `E4_FACTION_CHAIN` 与 `E7_GLOBAL_LEGEND` 承接江湖事迹 `topDeedBit`；
   - 盲区轻敌线放宽为 **`isTransientFoe && (tp === 'arrogant' || tp === 'proud_polite')`** 且 `blindGap >= 3 || (blindGap >= 1 && apparentAge <= 24)`（兼顾正道 9/12 与邪道 9/12 流派）；
   - 大后期口径对齐：`exp >= 120万` 时驿道仅留 `沧溟总魁 (r=42, tp=c)` 承担枭雄硬核大镖对决，巅峰期轻敌打脸活水主阵地为 **24 套动态悬赏（含 5 环连缉）**。
4. **合法跃迁再震惊（`leap_amazement`）精确门控与防复读同步**：
   - `deriveSkillSectCode(skillId)` 按前缀确定性映射：`skill_xuanzhen_ -> 1`、`skill_bagua_ -> 2`、`skill_lingxue_ -> 3`、`skill_huajian_ -> 4`、`skill_chilian_ -> 5`、`skill_xuanying_ -> 6`、`skill_xiaoyao_ -> 7`、其余 `0`；
   - **`LEAP_CROSS_SECT` 硬门控**：`curSect >= 1 && curSect <= 6 && curSect !== npcSectCode && seenSect >= 1 && curSect !== seenSect && !seenCrossSectMove`（彻底杜绝把本门绝学误判为跨派震惊）；
   - **低眼界旧识延迟震惊**：对 `blindGap >= 5 && !hasHighInsight` 的旧识（如疤面恶徒），`LEAP_REALM_TOP / LEAP_REALM_BAND` 延迟至战中首击 `S1/S2` 爆发，开战仍先按旧识态落口，保证全图眼界规则自洽；
   - **单场多跃迁同步刷新（严守 `Red-11`）**：战后 `recordCombatMemoryInPlace` 统一同步本场全部已观测玩家态——`seenRealm = Math.max(seenRealm, playerTrueRealm)`、`seenTopRealm |= (playerTrueRealm >= 47)`、`seenForgeWeapon |= wearingCustomWeapon`（及本场施展过的跨派绝学置 `seenCrossSectMove`），保证同态次战 100% 回落 Stage 2 大佬排面，绝不连场复读！
5. **纯人物名词安全名号门控 `resolveSafeFameName(state, reg, topDeedBit, playerTrueRealm)`**：
   - 仅当 `raw = state.player.name.trim()` 满足 `/^[\u4e00-\u9fff]{2,4}$/` && `raw !== '无名侠客'` && **复用 `forge.ts` `validateCustomWeaponBaseName(raw)` 码点禁词校验通过**（防 `check:cleanroom` 撞明文禁词）时，返回 `raw`；
   - 否则从纯人物武侠名词回退表按优先级返回（**绝不自带 `那位` 前缀、绝不复用 `computeEndingEpitaph` 的 `初露锋芒/风华绝代/博古通玄`**）：
     1. `topDeedBit === 0`（通归墟）：`morals < 100 ? '归墟魔尊' : '归墟高人'`；
     2. `topDeedBit === 8`（平六岭）：`morals < 100 ? '破寨煞星' : '平岭奇侠'`；
     3. `topDeedBit === 10`（剑炉神兵）：按 `customWeapon.weaponType`（`sword->剑 / blade->刀 / staff->杖 / whip->鞭`）动态返回 **`百炼{剑/刀/杖/鞭}主`**；
     4. `topDeedBit === 12`（正十赏）：`'铁血名捕'`；`topDeedBit === 13`（邪十赏）：`'幽影孤客'`；
     5. `playerTrueRealm >= 35 && morals < 60`：`'绝世魔星'`；`playerTrueRealm >= 35 && morals >= 200`：`'当世大侠'`；
     6. 通用兜底：**`'神秘高人'`**。
   - `{fameName}` 句干硬约定：一律写「莫非你是传闻中的{fameName}？！」「竟是{fameName}当面！」，**禁止在 `{fameName}` 前写 `那位 / 这位`**。
6. **`{refNpc}` 敬称解析**：取 `social_graph.nodes[refNpcId]?.ref_title ?? reg.npcsById.get(refNpcId)?.name`（如 `白掌门 / 严堡主 / 玄微真人 / 李阁主 / 余教主 / 谢岛主`），杜绝弟子直呼掌门名讳 OOC。

### 4.2 子系统二：`packages/engine/src/banter.ts`（统一战内外 Valve 评分语料引擎与严格 CQRS）

控制在 `~170 ~ 210` 行纯净 TS（`0` 条中文硬编码）：

1. **统一特化权重向量（16 项精确谓词枚举见 Table H.1）**：
   `npc (+16)` > `relEvent (+13)` > `rel (+10)` > `leap (+10)` > `percept (+9)` > `shocked (+8)` > `gap (+7)` > `deed (+6)` > `age (+6)` > `morals (+5)` > `voice (+4)` > `rematch / unarmed (+3)` > `gender / mode (+2)` + 可选 `pri`（Squad A 兜底规则为 `-1`，Squad B/C/D 声线规则为 `0`）。
2. **严格合取匹配 + 四层瀑布 + 辈分安全称谓解析**：
   - `resolveAddr(addrTable, tone, speakerSeniority, gap, gender, ageTier)`：若 `speakerSeniority ∈ {S3, S4}` 且 `ageTier === 'elder'` 且 `tone ∈ {formal, peer}` 且 `gap !== 'crush' && gap !== 'strong_p'`，自动切用 `senior` 极性（`老兄 / 阁下 / 阁下`），严禁 68 岁大宗师尊称 50 岁菜鸟「老前辈」。
3. **写态 vs 纯读双选句通道（CQRS 严格隔离）**：
   - `pickFreshLine(state, candidates, poolKey, salt)`：仅允许在 `engine.ts` / `combat.ts` 命令执行期（`step()` 内部）调用；只读 `state.rngState[0]` ^ `hashStr(poolKey)` ^ `salt` 经 `mix32` 洗牌，查并更新 `state.extensions._br`（上限 `8` 项）；
   - `pickReadOnlyLine(state, candidates, poolKey, salt)`：供 React 只读选择器（`selectNpcTextSheet`）使用，纯函数只读 `mix32`、**绝对不写 `state` 或 `extensions`**！
4. **5 渠道统一入口与严格挂载点**：
   - `resolveCombatBanter(state, npc, stage, reg, extra)` -> 战内 19 阶段（`combat.ts`）；
   - `resolveSettlementText(state, npc, key, reg)` -> 开战 4 态 + 9 出口结算（**`sw` 全池保留 `切磋点到为止` + `如常复原`；`dr / dw` 保留原两句主锚点，`markTeacherGraduatedInPlace` 不动**）；
   - `resolveRoomAmbientQuote(state, nodeId, reg)` -> **仅在 `engine.ts enterNodeAndEmit`（`MOVE / GO_BACK / TELEPORT / FLY_TO_ANCHOR`）内调用并写 `_sr / _srt / _br`**，将结果作为可选 `quote` 传入 `formatRoomHeaderBlock`；新未感叹事迹 100% 必出 1 次并置 `_sr`；无新事迹仅在 10 枢纽且满足 `virtualTimeSec - _srt >= 300` **且确定性 20% 门控 `mix32(hubHash ^ Math.floor(virtualTimeSec / 300)) % 5 === 0`** 时轻出 1 句（防客栈休息 300s 循环刷屏，数学级锁死日常静默率 `>= 80%`）；`LOOK`、`selectSceneTextView`、战后返场 100% 静默；
   - `resolveDialogueSocialLead(state, npc, reg)` -> **仅在 `engine.ts TALK_NPC` 进入 `entryNodeId` 时调用**，写入 `extensions._sr / _br` 并暂存结果至 `extensions._dq`（含可选 `replaceOpeningLine?: 'first' | 'mysterious_stale'`），传给 `formatDialogueBlock(next, vm, quote)` 映射至 `TextBlock.quote`；`ADVANCE_DIALOGUE` 保留 `extensions._dq` 不闪烁，切节点或 `END_DIALOGUE` 清除；`selectDialogueTextFrame` 保持 **100% 纯只读、不改 `DialogueTextVM.visibleLines`**；
   - `resolveLookAttitudeSuffix(state, npc, reg)` -> 在 `selectNpcTextSheet` 中纯只读调用 `pickReadOnlyLine`，返回 `8~14` 汉字神态短句（覆盖静态存活非异兽 NPC **及 `bounty_target_*`**，以 `NpcTextVM.lookAttitude?: string` 透出，不改原有 `lookDesc` 文本）。

### 4.3 战内薄接入（`combat.ts`）与 4 惊变触发精确规则

- **开战（`startCombatInPlace`）**：调 `resolveNpcSocialContext` 锁 `perceptId` 至 `activeCombat.bM[14..17]`，开战喝词附挂开战 `system_notice.quote`（`+0` 拍）；
- **战中惊变与冷却（`emitStrikeTurn` / `executeActiveMoveInPlace`）**：
  - 常规战中插话冷却门控：**`spokenCount === 0 || c.round - lastSpokenRound >= 2`**（彻底消灭第 1 回合 `1 - 0 < 2` 冷却死锁！）；单场上限：普通/掌门 `<= 2` 句，归墟终局 Boss `<= 3` 句；
  - Act 2 `ms_shock`（惊变破功）监听条件：`percept ∈ underestimate_* && shocked === 0 && enemyHpAfter > 0`（KO 短路保护：一招秒杀直入 Act 3 `disbelief_oneshot`），命中 `S1_EFFORTLESS_DEFEND` / `S2_SHOCKING_STRIKE` / `S3_HIGH_ACTIVE` / `S4_HP_DROP` 之一即刻触发（**`shocked === 0` 时可绕过 2 合冷却**），置 `b18 = 1`；若同时满足 `acquaintance === 'name_heard'` + 身份指纹，置 `b19 = 1` 触发 `fame_epiphany` 顿悟大名；
  - `b0..3` 拐点映射冻结：`b0 = mh`、`b1 = mc`、`b2 = mp`、`b3 = mr`；`ms`（久战胶着）仅在 `c.round >= 6 && spokenCount === 0` 触发一次；
- **战后写回门槛与缴械免疫**：
  - 有效交锋判定：**`(c.growthTrack?.playerActions ?? 0) >= 1 || (c.growthTrack?.roundsFought ?? 0) >= 1`**（确保玩家先手 1 合秒杀 `roundsFought === 0` 照常写回 `m` 与 `d_oneshot_elite`，同时过滤 0 动作直接撤退/止招）；
  - `d_unarmed_vs_armed (bit 17)` 判定：`!derivePlayerStats(state.player, reg).hasWeapon && Boolean(npc.combat_stats.equipped_weapon_id)`（免疫战中被缴械误判）；
  - 重伤还阳回家不播敌语防隔空穿音；`bounty_target_*` 跳写 `npcOverrides`、`escort_bandit_1..4` 与 `守碑雪豹` 跳写 `m`。

### 4.4 前端三主题纯文字轻渲染（`apps/mobile-web`）与 `cli-runner` 边界

1. **`TextBlockView.tsx`**：
   - `combat_turn`：`quote.at === 0` 渲染于招式前；**`quote.at === 1` 严格门控 `visibleBeatCount === undefined || visibleBeatCount >= block.beats.length`** 渲染于末拍后（防逐拍剧透，依然 `+0` 阻塞拍）；`narration === true`（雪豹）不渲染说话人前缀与 `「」` 引号；
   - **三类 `.sn-q` 块内插槽顺序冻结**：
     - 战后 `system_notice`：`结算叙事 -> .sn-q 台词卡 -> .sn-st 退淡历练账单`（突破 N 级保留 `--acc` 加粗）；
     - `prompt_choices`：`.sn-q` 求饶语置于 `[饶他一命] [痛下杀手]` 按钮**正上方**；
     - `room_header`：`.sn-q` 进房闲言置于房间正文/环顾链接**正下方**；
     - `dialogue`：`.sn-q` 动态首句置顶于对话正文之上（不改动任何 `choices` 按钮位置）。
   - **严禁改动 `TextBlockView.tsx:L132-L140`** 既有 `actorSide` 回退链。
2. **`ContextQuickTextRow.tsx`**：
   - 人物抽屉 `.ds.npc-lk` 段落内，若 `npcSheet.lookAttitude` 非空，行内追加 `<span className="ms"> {npcSheet.lookAttitude}</span>`（`var(--ink2)` 墨色轻提亮，**0 新增 DOM 盒、0 额外边距**，覆盖静态 NPC 与 `bounty_target_*`）。
3. **`tokens.css`（0 新增颜色变量，严格复用既有真实变量，约 `+75 B` `gzip-9`）**：
   - 复用真实变量：`--ink / --ink2 / --ink3 / --ln / --bd / --bg2 / --bgp / --acc / --rt4`（彻底删除 Spec v1.0 误写的 `--t1 / --t2`）；
   - 冻结样式规则（三主题正文 `9.82:1 ~ 13.43:1`、说话人 `5.68:1 ~ 6.59:1` 全过 AA）：
     - `.ct-q { margin-top: 4px; padding: 3px 8px; background: var(--bg2); border: 1px solid var(--ln); border-radius: 3px; color: var(--ink); font-size: 0.93em; line-height: 1.5; }`
     - `[data-theme="terminal"] .ct-q { border-color: var(--bd); }`（防古屏暗底 `1.08:1` 粘连）
     - `.sn-q { display: block; margin: 6px 0; padding: 5px 10px; background: var(--bg2); border-left: 2px solid var(--acc); border-radius: 0 3px 3px 0; color: var(--ink); font-size: max(14px, calc(var(--font-size-body, 17px) - 2px)); line-height: 1.58; }`（显式覆盖 `.is-combat .i-sn` `12px / --ink3` 与 `.is-room-header` `17..21px`）
     - `[data-theme="terminal"] .sn-q { border-left-color: var(--rt4); }`
     - `.q-sp { font-weight: 600; color: var(--ink2); }`
     - `.sn-st { display: block; margin-top: 4px; font-size: 0.92em; color: var(--ink3); }`
   - Wave 1 前端测试强制校验 `tokens.css` 中所有 `var(--xxx)` 均在 `:root` 中定义。
4. **`gameStore.ts`（回放完整归档 + 连磋中间场零闪屏）**：
   - 修复 `L1117`：无论 `playerFirst` 真假，均将开战 `system_notice`（含 `.sn-q`）归档进 `upsertReplayRound`；
   - 修复 `L1131`：战终回合同时归档非 `prompt_choices` 的结算 `system_notice`（含 `.sn-q`），并保 `v011-clarity-and-rest.test.tsx:L251-252` 全绿；
   - 冻结连磋中间场静默门控：`const isMidSpar = Boolean(nextSparRun && nextSparRun.done > 1 && nextSparRun.done < nextSparRun.target && !nextSparRun.gr);`——`isMidSpar === true` 时战报仍完整归档至 `combatReplays`，但探索舞台跳过 `settlement` 与 `postRep` 仅示 `[roomHdrOf(nextState), sparProgress('sp')]`；连磋中间场极速/托管期间战中跳过主舞台 `.ct-q` 闪烁渲染（回放仍保留）。
5. **`apps/cli-runner` 边界**：`v1.2.0` 明确不修改 `apps/cli-runner/src/renderer.ts`，保障 `cli-golden-replay.test.ts` 与 `anping-demo` 0 变动。

---

## §5 Wave 2 规格：五组写手并行内容创作、规则所有权分层与文风红线

利用 `content/packs/pack3_jianghu_finale/` 下 **6 份物理隔离 YAML 分片**（Table F），由 5 组写手并行产出，严守 **规则所有权分层（防 Valve 同分串味）**：
- **Squad S（图谱与战外组）**：独占 `social_graph.yaml` + `social_out_of_combat.yaml`（63 节点含 `ref_title`、12 显式边、20 事迹、10 枢纽、战外三触点 `~340` 句，含 4 处安平 `replaceOpeningLine` 规则）；
- **Squad A（骨架、称谓与兜底规则组）**：独占 `banter_core.yaml`（87+2 `meta`、`addr_table`、开战 4 态 + 9 出口结算多变体、以及 **`pri: -1` 的兜底公共四幕 / 5 类 `LEAP_*` / `fame_epiphany` 规则**）；
- **Squad B（名门正道与儒雅组）**：独占 `banter_voices_orthodox.yaml`（5 声线 + 10 正派名宿 `#01,#04,#07,#10,#12,#14,#17,#18,#21,#22` + 本组声线独占 `pri: 0` 四幕/跃迁/师徒/道德规则）；
- **Squad C（豪侠江湖与市井组）**：独占 `banter_voices_jianghu.yaml`（4 声线 + 6 名宿 `#02,#03,#05,#08,#11,#15` + 本组声线独占 `pri: 0` 四幕/跃迁/八卦赤莲师徒 + **8 良民全阶段 `R9_CIVILIAN_DUEL` 规则**）；
- **Squad D（反派黑道与异兽组）**：独占 `banter_voices_villain.yaml`（3 反派声线 + 守碑雪豹 `v_beast (#13)` + **5 枭雄名宿 `#06,#09,#16,#19,#20`** + 本组声线独占 `pri: 0` 四幕/跃迁/24 悬赏 5 环/4 护镖/斩杀遗言，含 `bty_r_zhemei` 性别与年龄守卫）。

**全员创作 6 项硬红线（编译期 + 离线机检双拦截）**：
1. 战斗台词正文 `<= 24` 汉字（L3 配 `pose` 时正文 `<= 20` 字、`pose` 限 `3~5` 汉字且禁兵器名、禁与正文首字同义动作/叹词叠词），进房闲言 `<= 22` 汉字，`look_suffix` `8~14` 汉字；
2. **`0` 阿拉伯数字、`0` Emoji、`0` 英文、`0` 现代/仙侠词、`0` Cleanroom 禁词**；
3. 6 槽位硬语法律：含 `{addr}` 句干禁硬写年龄/性别称谓词且**严禁前接 `你这/小/老/臭/好个` 修饰前缀**；含 `{self}` 句干禁硬写自称词；`{skill}` 仅限 `ma` 且强制用 `『{skill}』`；含 `{fameName}` 句干严禁前接 `那位/这位`；
4. 切磋（`spar`）严禁生死黑话（`饶命/买路银/扒皮/留全尸/风紧扯呼`）；决斗（`duel`）严禁切磋客套（`让三招/班门弄斧/点到为止`）；
5. 切磋结算 `sw` 每条必同时含 **`切磋点到为止`** 与 **`如常复原`** 且不含 `切磋无掉落`；`duel_win` 保留原两句主锚点；
6. 全部写手（Squad S 与 B/C/D）严格共守 Table E.4《22 名宿跨组声线锚卡》，确保战内外自称与口吻 100% 统一。

---

## §6 五层全自动离线机检与 63 份既有单测守护体系

### 6.1 统一离线门禁脚本（`scripts/check-v120-social-banter.mjs`）

- **执行器与 CI 挂载**：`package.json` 注册 **`"check:social-banter": "tsx scripts/check-v120-social-banter.mjs"`**，并在 `.github/workflows/deploy.yml` 挂于 `pnpm content:balance-check` 之后；直接加载真实 `wuxia-world.bundle.json` 与 `social.ts` / `banter.ts`（零 Mock），任何违规直接 `exit(1)`：

| 门禁层 | 检验对象与规模 | 硬断言清单（0 容忍） |
| :--- | :--- | :--- |
| **Layer 1 · 图谱拓扑与建档完备** | 63 静态 NPC + 24+2 悬赏 + 12 显式边 + 20 事迹 + 10 枢纽 | ① `63 + 24 + 2` 建档 `0` 遗漏；② 零悬空 `npc_id / node_id / sect_id`、零冒号 ID；③ 12 边无自环无重复且双向索引完整；④ `E6_ALIAS_OF` 精确闭环归墟双身；⑤ `守碑雪豹` 锁 `it=0, v_beast, narration=true` |
| **Layer 2 · 事迹传播可达性矩阵** | `20` 事迹 × `63` 静态 NPC + `10` 枢纽（`1,460` 投影） | ① 每项事迹在预期圈层内可达目标 `> 0`（0 幽灵事迹）；② 闭塞/异兽/越界 NPC 误收 `=== 0`；③ 高名望驻颜未谋面 NPC 必命中 `name_heard` |
| **Layer 3A · 情境投影笛卡尔扫雷** | 战内 `87 × 15 × 6 = 7,830`（含 `P15_young_prodigy: age=20, r=49` 防误判老怪）+ 战外 `63 × 15 × 2 = 1,890` + 枢纽 `10 × 15 = 150` = **`9,870` 实景** | 全量覆盖 Table H.2 `G01..G10` + `G05a/b/c` + **`Red-01 .. Red-15`** |
| **Layer 3B · 19 阶段全池 100% 穷举静检** | 全库全部 `19` 战内阶段 + `3` 战外渠道 + `9` 结算池 + 全 `voices / overrides / rules / social_lines` 逐句展开（全 `tone × 3 性别 × 4 龄`） | 彻底消除 13 阶段静检盲区：100% 句级扫雷字数、数字、Emoji、Cleanroom、6 槽位语法（禁前接修饰/`『{skill}』`/禁 `那位那位`）、`pose` 3~5 字及叠词、`Red-13`、`sw` 双锚点 |
| **Layer 4 · 跨场次记忆演进端到端仿真** | **`>= 400` 场真实引擎仿真**（4 类长周期剧本） | ① 初见四幕 -> `defeatedCount>=1` 禁失忆（`Red-02C`）；② 5 类 `LEAP_*` 触发 -> 全量同步观测位 -> 同态次战必退回 Stage 2（`Red-11`）+ 1 合先手秒杀写回 `m` + 第 1 合无冷却死锁；③ 1-Hop 关联反应（`{refNpc}` 敬称）+ `escort_bandit_1..4` 豁免 + 0 剧透（`Red-12`）；④ `v1.0.0~v1.1.6` 老档追溯苏醒 + `bounty_target_*` 自动清理 + `WXM1 <= 3,000` + **4 槽 `rngState` 0 漂移** + 交谈 `choices` 100% 全等（`Red-15`） |
| **Layer 5 · 盲审抽样与全仓 CI 串联** | `--sample 60` 高反差剧本导出 + 全仓 12 条既有 CI 门禁 | 导出 60 组剧本交 CR-2 独立文学盲审；串联 `content:lint / build / balance-check (786/0/0 + M5F 92/0/0)`、`check:cleanroom`、`check:zero-graphics`、`build:pwa/cap`、`check:pwa-artifacts` |

### 6.2 全仓 63 份既有单测精确锚定与零破测契约

| 保护/迁移类别 | 精确文件与行号 | 强制守恒/处置规则 |
| :--- | :--- | :--- |
| **Wave 0 必保（0 修改）** | `v110-ui-stability:L401-417`、`v116-guidance:L75-102`、`v020:L863-961`、`v116-bounty:L358-359`、`v116-guidance:L226`、`cli-golden-replay:L142,161,365` | 撤销删除 `L-B3`；`stats.ts` 禁动 `detailHint`、`duelWarning` 保 `'生死决斗'` 与 `can_spar===false` 独立分支；`anping-demo` 0 diff |
| **Wave 1/2 必保（0 修改）** | `v104:L683-685`、`v114:L871`、`v116-bounty:L389,401`、`v109:L239,256`、`v110-ui:L590`、`v011:L143-144,279`、`v114:L104-119,610,631,648`、`v115:L575-645`、`v110-deep-bugfixes:L1042-1068`、`v011-clarity-ui:L251-293`、`pack3-finale:L711-725`、`v100:L949`、`v111-schema:L122-125,247-292` | `sw` 保 `切磋点到为止`+`如常复原`；`duel_win` 保两原主句；`wcExt 55` 不动；`quote` 禁入 `spans/beats/recentLogs`；`selectDialogueTextFrame` 0 改 `visibleLines`；`WXM1` 剥 `_br/_sr/_srt/_dq` 且和平 0 写 `npcOverrides`；`combat_prose` 保持 15 键 |
| **Wave 3 升版必迁（仅 3 行）** | `packages/engine/tests/save.test.ts:L131`、`v020-auto-shop-age-reconcile.test.ts:L97`、`v100-full-hero-systems.test.ts:L878` | 随十进制升版 `1.1.6 -> 1.2.0` 同步更新 `expect(ENGINE_VERSION).toBe('1.2.0')` |

### 6.3 CI 防 15s 超时单测硬纪律
- 全部新增 `v120-*.test.ts` 共享模块级 `beforeAll` 只读 `cachedWorld`；
- `packages/content-schema/tests/v120-*.test.ts` 负例测试**直接调用子 Schema**（`JianghuSocialShardSchema` / `CombatBanterShardSchema` / `JianghuSocialBankDefSchema` / `CombatBanterBankDefSchema`，`< 5ms/例`），单 `it` 调用全包 `validateContentBundle(world)` 严控 **`<= 3` 次**且加 `30_000` 超时；`schemas.ts` 禁止高回溯嵌套 `z.union`。

---

## §7 四波次实施计划、文件白名单与 3 轮独立 CR 签收矩阵

### 7.1 四波次文件所有权与过关门禁

| 波次 | 负责角色 | 严格文件白名单 | 强制过关门禁 |
| :--- | :--- | :--- | :--- |
| **Wave 0**（瘦身与冻结） | 瘦身工程 Agent + `req-align-auditor` | 12 引擎文件（Table G，含 `stats.ts` 仅 `duelWarning`）+ 必要安全 `Tier S3` UI 串 + `anping_town/patches.yaml`(`x[138+]`) + `docs/plans/v1.2.0/*`（**禁碰 `TextBlockView L132-140` / `save.ts` / `vite.config.ts`**） | **CR-1 签收**：`code_gzip9 <= 180,800 B`、`anping-demo` 0 diff、新增 `idx>=138` 全可读中文兜底、`cli-runner --bundle demo` 0 异常、全仓 63 份单测 & `786/0/0` 全绿 |
| **Wave 1**（引擎与机检） | Schema/CLI Agent + Engine Agent + UI Agent（3 路并行，文件零重叠） | `packages/content-schema/src/{types,schemas,cli,registry}.ts`、`packages/engine/src/{social,banter,state-types,combat,engine,queries,effects,save,formatter}.ts`、`apps/mobile-web/src/{ui/TextBlockView.tsx,ui/ContextQuickTextRow.tsx,store/gameStore.ts,styles/tokens.css}`、`scripts/check-v120-social-banter.mjs`、`scripts/check-pwa-artifacts.mjs`（仅同步 `MAX_CODE_GZIP_BYTES = 188 * 1024`）、`package.json`、`.github/workflows/deploy.yml`、`tests/v120-*.test.ts` | 最小种子库跑通 5 层机检（`tsx`）、**Spec v1.2 `code_gzip9 <= 190,000 B < 192,512 B`**（0 API 混淆/0 兜底退化）、`zod_leaks = 0`、`tokens.css` 变量完备单测绿、`786/0/0 + M5F 92/0/0`（`inhales=79`）0 漂移 |
| **Wave 2**（五组并行内容） | `Squad S / A / B / C / D`（5 路零冲突并行） | 仅各自独占的 `content/packs/pack3_jianghu_finale/{social_graph,social_out_of_combat,banter_core,banter_voices_orthodox,banter_voices_jianghu,banter_voices_villain}.yaml`（及集成挂 `.github/workflows/deploy.yml`） | **CR-2 签收**：Layer 1~4（`9,945` 情境 + 全 19 阶段 3B 穷举 + `407` 仿真）`0` 违规；非执笔文学 CR 盲审 `--sample 60` `PASS`；**Spec v1.2（`#1347`）`world_gzip9 <= 220 KiB < 256 KiB`** |
| **Wave 3**（联调、实拍与发布） | 集成与发布 Agent + 3 路独立 CR | 5 处 `package.json` = `1.2.0`、`ENGINE_VERSION = '1.2.0'` + 3 处单测版本断言、`CHANGELOG.md`（禁删旧行）、`README.md`、`docs/DEVELOPMENT.md`、`docs/plans/v1.2.0/v120-{control-ledger,acceptance-report}.md` | **CR-3 终版签收**：3 主题 8 帧 `360×780 @ 2x` 高清实拍全验真、全 12+1 条 CI 门禁绿灯、**Spec v1.2 `code_gzip9 <= 190,500 B < 192,512 B`**、双构建 SHA-256、打 `v1.2.0` tag、线上 `6/6` SRI 验真 |

### 7.2 三主题 `360×780 @ 2x` 实机截图验收矩阵（Wave 3 必拍 8 帧）

1. **Shot 1（宣纸）**：八卦正堂切磋现役师尊 `严紫电`（验证战后三层排布 `结算叙事 -> .sn-q 师尊语 -> .sn-st 历练` + 回放完整含开战/战中/结算 `quote`）；
2. **Shot 2（墨夜）**：88 岁 `r=49 返璞归真` 驻颜（`apparentAge=22`）初遇 `黑风悍匪` -> Act 1 轻敌（验证 `.sn-q` 不受 `12px/--ink3` 污染）-> Act 2 惊变破功（验证 `.ct-q` 细框不粘连）；
3. **Shot 3（古屏）**：承接 Shot 2 -> Act 3 抉择 `.sn-q` 置按钮正上方（验证 `--rt4` 淡青签线零撞色）+ Act 4 再战胆寒改口；
4. **Shot 4（宣纸）**：昔败 `周教头` 跨阶宗师归来 -> 开战命中 `LEAP_REALM_TOP`（含昔败雪耻语境）+ 战中亮他派绝招命中 `LEAP_CROSS_SECT`（验证两拍合法跃迁与次战回落 Stage 2）；
5. **Shot 5（墨夜）**：剑殿胜 `白沉霜` 后步入 `寒玉山门`（验证 `room_header.quote` 进房闲言 `<= 22` 字 + 人物抽屉行内 `--ink2` `lookAttitude` 敬服尾缀 0 按钮外溢）；
6. **Shot 6（宣纸）**：`镇远堡门` 初遇 `堡外叛徒` 闻其名未识其面 -> 战中亮《寒梅点星》+ 神兵触发 `fame_epiphany` 直呼侠名 `林清风`；
7. **Shot 7（古屏）**：`守碑雪豹`（0 引号纯野性白描）与 `王阿婆` 良民护栏；
8. **Shot 8（宣纸）**：导入真实 `v1.1.6` 老档验真「追溯苏醒」（归墟通关后回悦来客栈点 `黑衣神秘客` 交谈：`.sn-q` 揭面首句 + `replaceOpeningLine` 消除过时 `初露锋芒` 句 + 原有对话选项 100% 保留）。

### 7.3 3 轮独立 CR 签收矩阵与回滚守则

- **CR-1（Wave 0 出口）**：`v120-cr-eng` + `req-align-auditor` 联签 `WAVE0-SIGN-OFF: PASS` 方可启动 Wave 1；
- **CR-2（Wave 2 出口）**：`v120-cr-ux`（含 `--sample 60` 独立文学盲审）+ `v120-cr-eng` + `req-align-auditor` 三方签 `WAVE2-SIGN-OFF: PASS` 方可进入 Wave 3；
- **CR-3（Wave 3 发布出口）**：`v120-cr-ux`（8 帧高清实拍）+ `v120-cr-eng`（包体/安全/`WXM1`/老档/CI 红队）+ `req-align-auditor`（需求/文档全闭环终审）三方全签 `RELEASE-SIGN-OFF: PASS (P0=0, P1=0)` 方可合并 `main`、打 `v1.2.0` tag 并推送；线上 `6/6` SRI 任一异常立即按 `v1.1.6` tag 回滚排查。
