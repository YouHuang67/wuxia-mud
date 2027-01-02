# `wuxia-mud` `v1.2.0` Wave 2 独立需求对齐、配额核验与全局闭环审查报告（CR-2 · PM）

- **审查角色**：`req-align-auditor`（全周期独立需求对齐与 PM 总控；严格只读源码/YAML/测试，仅同步 Spec 文档并撰写本报告）
- **审查对象**：Wave 2 五组写手（`Squad S / A / B / C / D`）合拢交付（R1 `#1349` -> R2 `#1363`，`/ws` 任务 `20270103_v120_wave2_five_squad_corpus_authoring`，`pending_review` `rev=7`）
- **依据规格**：[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（Spec v1.2，已同步 `#1347` `world_gzip9 <= 220 KiB < 256 KiB`）、[v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md)（Tables A–H）、[v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md)
- **R1 签收结论**：`WAVE2-SIGN-OFF (R1): FAIL (P0=0, P1=1, P2=1)`（已 100% 闭环关闭）
- **R2 终审签收结论**：**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**（五组 R2 合计 **`2,856` 条全量模板** / `2,748` 句，Shot 1~8 全场景、22 名宿跨组一致性、五层非 seed 机检与全部核心门禁 100% 绿灯，放行封单 Wave 2 并启动 Wave 3 联调与实拍发版！）

---

## 一、Spec v1.2 同步确认（`#1347` 裁决）

- 已将 `#1347` 裁决（保留五组 `2,752` 条模板双倍丰度不裁文采，Wave 2 及终态 `world_gzip9` 软考线由 `190 KiB` 放宽至 **`<= 220 KiB (225,280 B) < 256 KiB (262,144 B)`**，硬上限 `256 KiB` 不变）同步落盘至 [v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md) 与 [v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md)（`DEC-120-09`），并同步更新 Wave 1 已封存（`82/82`）与 Wave 2 实测账本数据。

---

## 二、五组配额、规则权属、22 名宿跨组一致与核心门禁一手核验（全部实盘验真）

### 2.1 Table F 五组配额与规则权属隔离核对

| 写手组 | 独占文件 | Spec 配额 | 实测交付句量（不含 `poses`） | 达成率 | 规则权属与边界核查 |
| :--- | :--- |---:|---:|---:| :--- |
| **Squad S** | `social_graph.yaml` + `social_out_of_combat.yaml` | `~340` | **`617`**（`150` 进房 + `344` 交谈 + `99` 神态 + `24` 小事迹） | `181%` | 20/20 事迹全覆进房与交谈；6/6 小事迹各 4 句；4 名安平 NPC 共 7 条 `replaceOpeningLine`；`99/99` `look_suffix` 严格 8~14 汉字 |
| **Squad A** | `banter_core.yaml` | `~250` | **`320`**（`78` 结算 + `242` 公共规则） | `128%` | `13` 结算池各 6 变体（`sw` 全保双锚点、`dr/dw` 全保主句）；`70` 条规则 **`100% pri === -1`**（`0` 越权） |
| **Squad B** | `banter_voices_orthodox.yaml` | `~270` | **`669`**（`325` 五声线 + `171` 10 名宿覆写 + `173` 规则） | `248%` | `74` 条规则 `0` 越权泄漏；10 名宿全覆写；2 处 `心法` 已修正为 `内功` |
| **Squad C** | `banter_voices_jianghu.yaml` | `~250` | **`456`**（`213` 四声线 + `108` 6 名宿覆写 + `135` 规则） | `182%` | 6 名宿全覆写；8 良民全阶段 `R9_CIVILIAN_DUEL` 隔离归口无越界 |
| **Squad D** | `banter_voices_villain.yaml` | `~270` | **`582`**（`185` 四声线 + `116` 6 名宿/雪豹覆写 + `281` 规则） | `216%` | `R0_BEAST` 雪豹 0 引号 0 人话；24 悬赏 + 4 护镖 + `bty_r_zhemei` 5 条性别/年龄守卫规则完备 |
| **合计** | `6` 份隔离 YAML | `~1,380` | **`2,644` 句（`check:social-banter` 计 `2,752` 模板，含 `poses`+`settlements` 计 `2,830`）** | **`192%`** | **63 静态 NPC `social_graph.nodes` vs `combat_banter.meta` 差异 `= 0`** |

### 2.2 Table E.4 22 名宿跨组声线一致与历史铁律全量扫雷

1. **22 名宿跨组声线一致性（Squad S 战外 vs Squad B/C/D 战内）**：全量脚本逐一核对全部 22 名宿的 `{self}`、声线归属、极性、覆写存在性、门派禁词（非道门禁 `道友`、`周教头` 禁 `为师`、`黑衣神秘客` 非揭面句禁泄 `归墟/剑尊`、`守碑雪豹` 禁引号/人话）——**`E4_ALL_22_ISSUES = []`（`22/22` 零冲突）**！
2. **全库 2,830 条文本零违禁扫雷**：
   - 阿拉伯数字 **`0`**、英文 ASCII **`0`**、Emoji **`0`**、`心法` **`0`**、`周天` **`0`**；
   - 现代/仙侠/Cleanroom 词扫雷仅匹配到 `明心禅师` 2 处禅门本义词 `渡劫`（与 Table E.4 `#22 明心禅师·归墟：金刚渡劫` 完全一致），**实质违规 `=== 0`**；
   - 全部 6 份 YAML 文件字节卫生实测：**`0 BOM / 0 CRLF / 0 Emoji`**；`ws.py doctor` = `0 errors, 0 warnings`。
3. **独立 WSL 核心门禁与性能一手复跑（全部 exit=0）**：
   - 非 seed `pnpm check:social-banter`：**实测 `real 2.855s`**（零 CI 超时风险！），`[V120-GATE-OK] mode=full; L1=63+24+2/12ties/20deeds/10hubs OK; L2=1460 (0 ghost); L3A=9945 (0 Red-01..15); L3B=2752 templates/19 stages; L4=407 real bouts (0 PRNG drift)`；
   - `pnpm check:pwa-artifacts -- --all`：`code_gzip9 = 189,611 B`（`<= 190,000 B < 192,512 B`），`world_gzip9 = 208,453 B`（`203.57 KiB <= 220 KiB < 256 KiB`），`sw_sri = 6/6`，`zod_leaks = 0`，`CAP = 5 files / 0 sw_files`；
   - `pnpm content:balance-check`：**`duel·classic_free vs 明心禅师: winRate=100% (16/16), inhales=79`**（位级零漂移）、`Gate-M6 786/0/0`、`Gate-M5F 92/0/0`、`[BALANCE-GATE-OK]`；
   - `anping-demo.bundle.json` SHA-256 恒为 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（**0 diff**）；`.github/workflows/deploy.yml` 已在 `pnpm content:balance-check` 后准确挂载 `pnpm check:social-banter`（关闭 `W1-PM-R2-P2-01`）。

### 2.3 60 组盲审样本与 Wave 3 八帧实机脚本全场景实测

- 通读 `wave2-blind-sample-60.txt` 全部 60 组剧本，并直接用真实引擎试跑 **Wave 3 全部 8 帧验收场景**（Shot 1~8）及 **四幕弧光 / 5 类 `LEAP_*` / 六派掌门首战与复战 / 4 处 `replaceOpeningLine`**：
  - **Shot 1（严紫电现役师尊）**：`os`「来！拿出八卦刀掌真劲，让为师听听雷霆之声！」-> `esw`「哈哈痛快！压得住为师重刀，你已够格出师了！」（完美贴合出师印证）；
  - **Shot 2 & 3（88 岁驻颜 vs 黑风悍匪四幕）**：Act 1「小崽子乳臭未干，也敢往老子刀口上撞！」-> Act 2「这一击震得虎口发麻……前辈深不可测！」-> Act 3「磕头求饶！前辈大人大量饶过小的吧！」-> Act 4 复战「又是前辈！上次那顿苦头小的至今胆寒！」（四幕反差拉满，0 失忆）；
  - **Shot 4（周教头昔败雪耻 + 跨派绝学）**：`os`「好啊！当年败在武馆，今日衣锦归来雪耻啦！」-> `LEAP_CROSS_SECT`「竟将名门绝学练至化境，周某今日大开眼界！」；5 类 `LEAP_*` 均精准命中专属词条（含风百炼见自铸神兵「好家伙！地火神兵在你手里竟养出神韵了！」）；
  - **Shot 6（堡外叛徒闻名未识面 -> `fame_epiphany`）**：`od`「好嫩的筋骨，今日便叫你尝尝江湖险恶！」-> 顿悟「竟招惹了林清风，今日大祸临头！」；
  - **Shot 7（守碑雪豹 & 王阿婆）**：雪豹纯野性白描 0 引号、王阿婆良民护栏无杀气；
  - **Shot 8（黑衣神秘客老档苏醒）**：`replaceOpeningLine: 'mysterious_stale'`「当初安平一瞥，我便知你会走到古坛尽头。」；
  - **唯一检出违和处见下节 Shot 5（`W2-PM-P1-01`）**。

---

## 三、检出缺陷清单（0 P0 + 1 P1 + 1 P2）

### `W2-PM-P1-01`（归属 Squad S · `social_out_of_combat.yaml`）：`look_suffix` 缺 `relEvent: master_beaten` / `ally_killed` 规则，导致 Wave 3 必拍 Shot 5（寒玉山门）出现「进房敬赞胜掌门 + 同屏人物抽屉神情轻视」人格分裂

- **定位**：[content/packs/pack3_jianghu_finale/social_out_of_combat.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/social_out_of_combat.yaml)（`look_suffix` 规则段）。
- **一手实机复现证据（直跑 Shot 5 `hanmei_pass 寒玉山门`）**：
  - 玩家在剑殿胜 `白沉霜`（`npc_p2_lingxue_bai_chenshuang.defeatedCount = 1`）后步入 `寒玉山门`：
    - `room_ambient`（进房闲言）：`看山弟子：「风雪未歇，山门上下早已传开剑殿胜出之局。」`（`relEvent = master_beaten`，`stance = reverent`）；
    - 同门 `凌霜教习` `talk_open`：`「连白掌门都在剑殿略逊半招，阁下剑道令人心折。」`；
    - **但同屏打开 `看山弟子` / `凌霜教习` 人物抽屉，`lookAttitude` 却显示**：
      - `看山弟子` -> **`「上下扫你一眼，神情略显怠慢。」`**
      - `凌霜教习` -> **`「见你气息平平，眉梢隐露轻视。」`**
  - **根因**：`social_out_of_combat.yaml` 中 24 条 `look_suffix` 规则仅按 `percept / stance / voice / npc` 编写，未覆盖 `relEvent: master_beaten`（在 `banter.ts` `SOC_W` 中 `relEvent` 权重高达 `+11`，天然高于 `percept` `+8`！）与 `relEvent: ally_killed`。未曾交手的六派看山弟子（`seenRealm = 63`）在胜掌门后仍会因 `percept = underestimate_*`（`8+5=13`）胜出轻视尾缀，直接违背 Spec v1.2 §7.2 Shot 5 验收要求（`验证 room_header.quote 进房闲言 <= 22 字 + 人物抽屉行内 --ink2 lookAttitude 敬服尾缀`）及「NPC 关系网串通防违和」核心诉求。
- **最小修复方案（纯 YAML ~10 行，`+0 B code_gzip9`）**：
  - 在 `content/packs/pack3_jianghu_finale/social_out_of_combat.yaml` 的 `look_suffix` 段补充 2 条规则（均严格 8~14 汉字、通用六派不写死单一门派名）：
    1. `look_rel_master_beaten`：`when: { relEvent: master_beaten }`，`pri: 6`（总分 `11+6=17 > 13`），配 3~4 条敬服尾缀（如 `"闻知你胜过本门掌门，神色顿生敬服。"`、`"听闻掌门惜败你手，连忙敛容欠身。"`、`"望见挫败掌门之人，眼中满怀敬畏。"`）；
    2. `look_rel_ally_killed`：`when: { relEvent: ally_killed }`，`pri: 7`（总分 `11+7=18`），配 2~3 条敌意戒备尾缀（如 `"目露沉痛敌意，握兵之手青筋微起。"`、`"闻知同门遭害，眼神森寒戒备。"`）；
  - 注：`寒岭匪首` 等非同门敌对 NPC 无 `master_beaten` 边，仍正常保留 `underestimate_*` 轻敌神态，零副作用。

---

### `W2-PM-P2-01`（非阻断建议 · 归属 Squad S · `social_out_of_combat.yaml`）：`amb_guixu_clear` 通用归墟进房闲言含「满堂」一词，在室外西街（`anping_west` 明心禅师）与农家小院（`anping_home` 王阿婆）略显场所微瑕

- **一手实测**：`anping_home`（王阿婆）与 `anping_west`（明心禅师）均命中 `"听闻归墟石坛已破局，满堂皆在议论{fameName}。"`；建议顺手将通用 `amb_guixu_clear` 中的 `满堂` 改为 `四邻` 或 `处处`（客栈/茶肆专用规则继续保留 `满堂茶客`），进一步提升沉浸自然度。

---

## 四、Wave 2 R2 极速放行核验清单

- [x] `W2-PM-P1-01`（Squad S `social_out_of_combat.yaml`）：补齐 `look_rel_master_beaten`（`pri: 9`）与 `look_rel_ally_killed`（`pri: 10`）（8~14 汉字），实跑 `hanmei_pass 寒玉山门` 确认 `看山弟子` 与 `凌霜教习` `lookAttitude` 呈现敬服尾缀（与 Shot 5 验收标准 100% 对齐），同时完成 `W2-PM-P2-01`（`满堂 -> 四邻`）；
- [x] 重编 `content:build` + 非 seed `check:social-banter -- --sample 60` + `build:pwa/cap` + `check:pwa-artifacts -- --all`（确认 `world_gzip9 <= 220 KiB < 256 KiB`、`anping-demo` SHA-256 0 diff）。

**R1 签字**：`WAVE2-SIGN-OFF (R1): FAIL (P0=0, P1=1, P2=1)`

---

## 五、Wave 2 R2 终审独立复核与放行签字（`#1363`，Spec v1.2）

针对 R1 `W2-PM-P1-01`、`W2-PM-P2-01` 以及 `@v120-cr-ux` 全部 5×P0 / 4×P1 / 5×P2 的五组纯 YAML 修复，已完成独立实盘脚本与全量 WSL 门禁一手验真：

1. **`W2-PM-P1-01`（Shot 5 寒玉山门敬服尾缀）—— 100% 闭环**：
   - 直跑 `hanmei_pass 寒玉山门`（胜 `白沉霜` 后）：
     - `room_ambient`：`看山弟子：「风雪未歇，山门上下早已传开剑殿胜出之局。」`；
     - `看山弟子` `lookAttitude`：**`「听闻尊长惜败你手，连忙敛容欠身。」`**（`relEvent=master_beaten, stance=reverent`）；
     - `凌霜教习` `lookAttitude`：**`「闻知你胜过门中尊长，满眼敬服。」`**；
     - `寒岭匪首`（无 `master_beaten` 边）仍正常输出 `「上下扫你一眼，满脸流露不以为意。」`，零副作用。
2. **`W2-PM-P2-01` 与全 8 帧验收干跑 —— 100% 闭环**：
   - `anping_home`（王阿婆）与 `anping_west`（明心禅师）通用归墟闲言已改为 `「听闻归墟石坛已破局，四邻皆在议论林清风。」`，客栈保留 `「满堂茶客都在传颂林清风平定归墟的奇功。」`；
   - Wave 3 全部 **Shot 1 ~ Shot 8**、四幕反转弧光、5 类 `LEAP_*` 再震惊（无 `recognize_victor` 遮蔽）、六派掌门首战与复战（严紫电/余沧澜 L2 招牌词已解除空手开战劫持）及 R2 60 组盲审样本全部高质量过关。
3. **R2 五组配额、22 名宿一致性与核心门禁一手复验**：
   - **五组终态句量**：`Squad S 644`（`150/358/112/24`，112/112 `look_suffix` 严守 8~14 字）+ `Squad A 345`（`78` 结算 + `267` `pri:-1` 规则，`0` 越权）+ `Squad B 687`（`325+171+191`，`0` 越权）+ `Squad C 485`（`213+108+164`）+ `Squad D 587`（`166+115+306`）= **`2,748` 句**（`check:social-banter` 计 **`2,856` 模板**，含 `poses`+`settlements` 实扫 `2,934` 条）；
   - **一致性与零违禁**：`E4_ALL_22_ISSUES = []`、`63` 静态 NPC `nodes` vs `meta` 差异 `= 0`、`0` 数字 / `0` ASCII / `0` Emoji / `0` 心法周天 / `0` 现代仙侠违规；6 份 YAML `0 BOM / 0 CRLF / 0 Emoji`；`ws.py doctor` = `0 errors, 0 warnings`；
   - **独立 WSL 门禁全部 exit=0**：
     - 非 seed `pnpm check:social-banter`（**`5.41 s`**）：`[V120-GATE-OK] mode=full; L1=63+24+2/12ties/20deeds/10hubs OK; L2=1460 (0 ghost); L3A=9945 (0 Red-01..15); L3B=2856 templates/19 stages; L4=407 real bouts (0 PRNG drift)`；
     - `pnpm check:pwa-artifacts -- --all`：**`code_gzip9 = 189,611 B`**（`<= 190,000 B < 192,512 B`）、**`world_gzip9 = 211,651 B (206.69 KiB <= 220 KiB < 256 KiB)`**、`sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5 files / 0 sw_files`；
     - `pnpm content:balance-check`：**`duel·classic_free vs 明心禅师: winRate=100% (16/16), inhales=79`**、`Gate-M6 786/0/0`、`Gate-M5F 92/0/0`、`[BALANCE-GATE-OK]`；
     - `anping-demo.bundle.json` SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（**0 diff**）。

---

**Wave 2 终审最终签字**：**`WAVE2-SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**（放行封单 Wave 2 并启动 Wave 3 集成、三主题 8 帧高清实拍与 `v1.2.0` 发版！）
