# `wuxia-mud` `v1.1.0` Wave 2.5 独立领域 / 武侠内容 / 引擎瘦身文案等价性 CR 报告（Round 1）

- **审阅角色**：`cr-domain-v2`（独立领域 / 武侠内容 / 剧情条件 / 引擎瘦身文案等价性审计专家）
- **审阅对象**：`#886`（`engine-content-v110-dev` 在 `content/packs/{anping_town,pack2_sects,pack3_jianghu_finale}/**`、`packages/content-schema/dist/wuxia-world.bundle.json` 及 `packages/engine/{src,tests}/**` 的全部改动）
- **依据基线**：`#868`（10 项引擎 BUG）、`#869`（9 项内容 BUG + `P2-1` 跳过保 `anping-demo` 冻结）、`v1.0.10` 武侠术语守卫红线
- **审阅方式**：严格只读审阅全部 `git diff`、相关 YAML 上下文、已编产物 `wuxia-world.bundle.json` 与 `anping-demo.bundle.json`，未修改源码、未运行 workspace `pnpm build`（尊重 `ui-v1011-dev` 并发改前端）
- **最终结论**：**`SIGN-OFF: PASS（附 2 项轻量 P2 建议）`**（**`P0 = 0`，`P1 = 0`，`P2 = 2`**）

---

## 一、红线、卫生与冻结基线实证（全绿 PASS）

1. **`anping-demo.bundle.json` 严格零改动**：
   - `git diff -- content/packs/anping_demo/ packages/content-schema/dist/anping-demo.bundle.json` 输出为空；
   - 文件大小 `63,427 B`，实测 SHA-256 = `bbe50409ecedd22a8b3374c32732b2bcd81912ed871b691e52cb15b646038cb6`（与冻结基线逐字节一致；`#869 P2-1` 按协调规则明示跳过）。
2. **`wuxia-world.bundle.json` 同步实证**：
   - 文件已重编（`830,480 B`，`nodes=44, npcs=59, skills=49, items=82, dialogues=59`，SHA-256 = `f3eb14eb84e6549e0caabbf9f157d0f9597c0fdc17b99243cb6d15cd7d0f2144`），全部 9 项内容修复关键字均实测存在。
3. **文件卫生（35 个改动/新增文件全检）**：
   - `10` 个内容 YAML + `21` 个引擎源码 `.ts` + `4` 个引擎测试 `.ts` 全部为 **UTF-8 无 BOM**、**LF (`\n`)**、`Emoji = 0`、TS `any = 0`。
4. **武侠术语禁词全扫（`0` 命中）**：
   - 对 `packages/engine/src/**`、`content/packs/{anping_town,pack2_sects,pack3_jianghu_finale}/**` 与 `packages/content-schema/dist/wuxia-world.bundle.json` 全量扫描 `心法|周天|内需|内力需|免耗潜能|免潜能|不可再转投|命中·先手|停手|切磋战后回满`，命中 **`0`** 条；确认引擎 `-22,799 B` 瘦身未复原任何历史禁词。

---

## 二、`#869` 全部 9 项武侠内容与剧情条件逐项核验（9/9 PASS）

| 编号 | 修复内容与源码位置 | 语义、武侠原味与条件死锁核验结果 |
| --- | --- | --- |
| `P1-1` | `content/packs/pack2_sects/dialogues.yaml:468`（`recover_shenfa_scroll` 补 `not flag_p2_got_shenfa_scroll`） | **PASS**。彻底封堵 20/20 满包落入 `overflowStash` 后无限刷不可弃秘籍；无死锁——`item_manual_shenfa_scroll` 不可丢弃/不可典当/不可焚毁，玩家清出空位在「行囊→临时存放」领回后，`trade_scroll_warn`/`trade_scroll_safe` 正常解锁。 |
| `P1-2` | `content/packs/anping_town/items.yaml:297-316`（移入 `item_rod_frost_jade`）、`pack3_jianghu_finale/items.yaml`（移除原处）、`anping_town/dialogues.yaml:731,746-748` | **PASS**。将【寒玉钓叟竿】前移至 `anping_town/items.yaml` 避免 Pack 1 反向引用 Pack 3；`go_fishing` 支持青竹/寒玉双竿，`rebuy_rod` 双无竿互斥；全无竿时 `conditions.ts` 输出 `满足其一：需持有【青竹钓竿】×1（当前0） 或 需持有【寒玉钓叟竿】×1（当前0）`，语义清晰诚实；东海暗礁木箱掉落与描述保持一致。 |
| `P1-3` | `content/packs/pack3_jianghu_finale/dialogues_sects.yaml:197,258`（花间双二师 `promote_su` / `promote_sang` 互斥） | **PASS**。`promote_su` 排除 `sang_feihong`、`promote_sang` 排除 `su_wanci`，避免花间女弟子出师后误点另一二师无确认清空 `flag_grad_cur`；且双方拜师台词（`:232, :300`）本来就明示可向另一位师叔/师姐请教全部长鞭/短刀/内功/驻颜录，无武学断档或卡关。 |
| `P1-4` | `content/packs/pack3_jianghu_finale/dialogues_sects.yaml:378-386,772-780,1105-1113` + `patches.yaml:72-80,133-141,194-202`（6 掌门夺碑决斗） | **PASS**。全 6 处选项统一改为 `以实战全力印证夺碑（决斗·败则重伤/遣返）`，统一挂 `requires_confirm: true`、`confirm_label: 确认全力决斗`、`cancel_label: 改选无损切磋` 与诚实风险提示（明示落败可能身负内伤甚至魂游幽冥遣返安平小院，并指引无损「切磋」胜出同样获托古碑）；全仓内容包扫描 `不伤性命` 已彻底归 `0`。 |
| `P1-5` | `content/packs/pack3_jianghu_finale/dialogues_sects.yaml:731`（`promote_yu` 移除 `flag_p3_chilian_trial_done`） | **PASS**。与其余 5 派三阶掌门完全对齐，且与方执事 `chilian_path:629`（「二阶需出师、除恶霸、铁杖五十与经验三万；三阶需出师、铁杖百级、经验十二万、内力九百与臂力二十六」）文案 100% 吻合；二阶 `promote_tangzhu:680` 与 `promote_yu:730` 校友可见性均妥善保留。 |
| `P2-2` | `content/packs/pack3_jianghu_finale/dialogues_sects.yaml:481-484`（`close_peiyuan_self_used` 增确认防误点） | **PASS**。`requires_confirm: true` 明确提醒检查行囊与「临时存放」，并明示确认后永久放弃【金纹细鳞甲】兑换，防呆准确、武侠口吻自然。 |
| `P2-3` | `anping_town/maps.yaml:155-156,323-324` + `pack2_sects/map_central_roads.yaml:22-23,53-62`（4 枢纽描述与北境路碑同步） | **PASS**。`anping_north_road` 补「北通北境古道」，`anping_south_pond` 补「南通中原驿道」，`central_crossroads` 补南/东南两向，`central_north_pass` 改「四方交汇」+ `【北境路碑】` 四面刻字含「东入剑炉山谷·铸兵绝地」；全内容包残余 `三岔` 已归 `0`。 |
| `P2-4` | `pack2_sects/skills.yaml:493` + `pack3_jianghu_finale/skills.yaml:212,519,642`（3 绝招描述 + `act_xuanying_miyan.hit_bonus: 0`） | **PASS**。`寒梅点星` 补「收招露破绽定身一合」，`落霞连鞭` 补「收招略定身一合」，`太和护脉` 补「不占出招回合」，`迷烟障目` 冗余 `hit_bonus` 归 `0`；文案简练凝重，与战斗机制一一对应。 |
| `P2-5` | `anping_town/dialogues.yaml:849`（`dlg_evil_ruffian` 改判 `not flag_got_wuguan_starter`）+ `pack2_sects/dialogues.yaml:616-624`（`tie_zhenyue` 区分 `female`/`unknown`） | **PASS**。中后期卖剑/换刀后不再误导回武馆领剑；铁震岳对 `gender: female` 称「女侠」、对 `gender: unknown`（「隐」）称「侠客」，称谓得体无错位。 |

---

## 三、`packages/engine/src/**` 瘦身（`-22,799 B`）面向玩家文案等价性全量审计

全量提取 `git diff -- packages/engine/src/` 中全部 **1,753 行**含中文变动行，覆盖全部 21 个修改文件并逐行对照插值变量、标点与语义：
- **`combat.ts`**（152 行中文 diff）：`buildKillConfirmSpec` 四档道德分支、`executeSingleStrike` 闪避/招架/命中/内伤、`resolveCombatUseItemInPlace` 现血/现内尾注、`resolveCombatFleeInPlace` 收手复原、`max_rounds_draw` 移位、`STATUS_STAT_LABELS` 与多段连击汇总均 100% 语义/插值等价（并顺手将敌自定身旧写法 `敌自身定身` 统一为 `敌自定身`，更为规范）。
- **`queries.ts`**（90 行）、**`cultivation.ts`**（101 行）、**`engine.ts`**（112 行）、**`parser.ts`**（121 行）、**`forge.ts`**（58 行）、**`bounty.ts`**（42 行）、**`conditions.ts`**（38 行）、**`ending.ts`**（37 行）、**`batch.ts`**（28 行）、**`effects.ts`**（26 行）、**`formatter.ts`**（16 行）、**`formulas.ts`**（15 行）、**`stats.ts`**（14 行）、**`auto.ts`**（7 行）、**`save.ts`**（6 行）、**`state-utils.ts`**（4 行）：全部中文错误提示、表驱动前缀/铭纹（50 神兵前缀 + 4 铭纹 + 16 悬赏目标 + 11 终局评语 + 12 时辰 + 7 条槽位不配套警告）、新手指引 `selectNextStepHint`、指令别名与 ASCII 地图图例均 100% 字符级等价，无断句、丢变量、乱标点或语义偏移。
- **`clock.ts`**（4 行中文 diff）：检出 1 处有限时配置包下的空括号 `（）` 边界瑕疵（见下 `P2-01`）。

---

## 四、分级问题清单（P0 / P1 / P2）

### P0（阻断发布）：0 项
### P1（阻断放行）：0 项

### P2（轻量可顺手收口）：2 项

#### `[CR-DOM-W25-P2-01]` `clock.ts:408-423` 在有限时配置包（`offline_cap_sec > 0`）未触顶且无额外标签时输出空括号 `（）`
- **位置**：`packages/engine/src/clock.ts:408-423`
- **成因与复现**：`#868 P2-2` 将 `clock.ts:410` 的 `else` 收紧为 `else if (tick.capSec <= 0)` 后，若某配置包设置 `offline_cap_sec > 0`（如 `3600`）、离线未触顶、主角未装带加成的门派内功且未增龄，则 `metaParts` 为空数组 `[]`；但第 `423` 行仍无条件写死 `（${metaParts.join(' · ')}）`，导致实际输出 `挂机收益（10分）：潜能 +X · 经验 +Y · 银两 +Z两（）`（在 `v110-deep-bugfixes.test.ts:641` 的 `sCapped` 用例中即会产出该空括号；当前 `wuxia-world` 配置 `offline_cap_sec === 0`，主世界暂不触发）。
- **最简修法（~+6 B）**：第 `423` 行改为 `${metaParts.length > 0 ? `（${metaParts.join(' · ')}）` : ''}`，并在 `v110-deep-bugfixes.test.ts:643` 补断言 `.not.toContain('（）')`。

#### `[CR-DOM-W25-P2-02]` `v110-deep-bugfixes.test.ts:817-827` 对 `dlg_evil_ruffian`（`Content P2-5a`）的断言子串有误，属于空转假绿
- **位置**：`packages/engine/tests/v110-deep-bugfixes.test.ts:817-827`（对照 `content/packs/anping_town/dialogues.yaml:849`）
- **具体表现**：`anping_town/dialogues.yaml:849` 真实台词为「`不妨先回武馆找周教头领柄青钢长剑再来除恶`」（内容改动本身完全正确），但单测第 `826` 行写的是 `expect(frameRuffDone.visibleLines.join('\n')).not.toContain('先去东巷武馆')`——该字符串在原台词中从未存在，无论条件是否正确该断言都会恒定通过，且未验证 `flag_got_wuguan_starter` 未置位时的正向提示。
- **最简修法**：`v110-deep-bugfixes.test.ts:826` 改为正反双测——未设 `flag_got_wuguan_starter` 时 `visibleLines` 包含 `'领柄青钢长剑'`，设为 `true` 后不包含 `'领柄青钢长剑'`。

---

## 五、结论

- `v1.1.0` Wave 2.5 内容层 9 项真 BUG 修复全部准确、武侠原味纯正、无条件死锁；`anping-demo.bundle.json` 严格逐字节冻结；引擎 `-22,799 B` 瘦身未误伤面向玩家中文文案且保持全仓 `0` 禁词。
- 领域与内容视角给予 **`SIGN-OFF: PASS（P0=0, P1=0, P2=2）`**；如本轮汇总其余三路 CR 需安排 Wave 2.5 返修，建议顺手一并收口上述 2 项轻量 P2。
