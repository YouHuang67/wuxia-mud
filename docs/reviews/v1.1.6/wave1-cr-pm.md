# `wuxia-mud` `v1.1.6` Wave 1 独立需求对齐、武侠文案与内容质量 CR 报告

- **审查角色**：`req-align-auditor`（全流程独立需求对齐与 PM 总控）
- **审查对象**：Wave 1 实施交付（`#1217`，分支 `feat/v1.1.6-bounty-map-guide-combat-tags`，`/ws` 任务 `20270102_v116_wave1_schema_content_engine_slimming`）
- **对照基线**：冻结 Spec v1.2（[v116-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-design-spec.md)）、仓内单一真源附表 A~E（[v116-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.1.6/v116-data-tables.md)）、全周期 120 条用户原话审计铁律（`LAW-116-01..07`）
- **审查结论**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**（R1 检出 1 项 2 字地名错别字 `PM-P1-01` + 1 项标点建议 `PM-P2-01`；R2 已 100% 闭环并重编验真，批准 Wave 1 封存并放行启动 Wave 2）

---

## 一、分级缺陷清单

### `[PM-P1-01]` 六岭传闻导引 `rumor_p3_liuling_campaign` 两处地名错别字（与房间名/密图名直接冲突）

- **定位**：[content/packs/pack3_jianghu_finale/patches.yaml](file:///D:/projects/wuxia-mud/content/packs/pack3_jianghu_finale/patches.yaml) `rumor_guides.rumor_p3_liuling_campaign.steps`（第 2、3 步）
- **一手证据**（对照 `wuxia-world.bundle.json` 真实房间名与密图名）：
  1. `shuanglang_cove` 真实房间名为 **`霜狼坞`**、对应密图为 `霜狼坞密图`（`key_p3_map_shuanglang`），当前 `hint` 误写为 **`破霜狼坳`**；
  2. `tieji_slope` 真实房间名为 **`铁棘坡`**、对应密图为 `铁棘坡密图`（`key_p3_map_tieji`），当前 `hint` 误写为 **`破铁脊坡`**。
- **玩家影响**：Wave 2 传闻页导引行会将房间名与 `hint` 并排呈现，玩家推进六岭线时将直接看到「霜狼坞 / 破霜狼坳」「铁棘坡 / 破铁脊坡」字面冲突；且 Wave 2 白名单严禁修改 `content/**`，若不趁 Wave 1 封存前修正将直接带入线上 `v1.1.6`。
- **修复要求**：将 `破霜狼坳` 改为 **`破霜狼坞`**、`破铁脊坡` 改为 **`破铁棘坡`**，重跑 `content:build` 与 `content:lint` 即可（0 逻辑风险、0 字节膨胀）。

### `[PM-P2-01]` 动态悬赏 `look_desc` 中使用半角括号（非阻断建议）

- **定位**：[packages/engine/src/bounty.ts#L113](file:///D:/projects/wuxia-mud/packages/engine/src/bounty.ts#L113)
- **说明**：当前为 `` `${...}【${bounty.targetName}】(${bounty.targetTitle})，气机沉凝，见来者立时戒备。` ``，建议随手改为中文全角括号 `（${bounty.targetTitle}）`，与全仓 NPC 描述标点风格一致。

---

## 二、全维度一手核查矩阵

| 核查维度 | 核验项与一手实证 | 结果 |
| :--- | :--- | :---: |
| **1. 边界与文件卫生** | `apps/mobile-web/**`、`content/core/**`、`content/packs/anping_demo/**`、`vite.config.ts`、`pnpm-lock.yaml`、`package.json` 严格 `0` diff；`anping-demo.bundle.json` SHA-256 实测 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（0 diff）；全部 39 份代码/内容/测试文件实测 UTF-8 无 BOM + LF + 0 Emoji；`/ws` 任务已按规交接 `pending_review` | **PASS** |
| **2. `world_copy` 搬迁保真度** | Python 脚本逐条对照 `HEAD` 源码实测：`ed`(11)、`es`(4)、`fp`(50)、`ui`(13)、`m`(26) 共 **104/104 条逐字 100% 一致（0 字符偏差）**；`forge.ts:L71,L79` 留守单参实时校验、`lastIdx = 49` 固化；6 处 `demo/mock` 关键字兜底与 Spec 附表 E 严格一致 | **PASS** |
| **3. 历史铁律与切磋纯净性** | 核查 `combat.ts` 全量 diff：切磋仍严格 `0` 银两 / `0` 掉落；悬赏动态目标 `can_spar: false` 且在 `queries.ts:L639` 豁免 `duelConfirmSpec`，`stats.ts:L688` 对 `can_spar === false` 改用「建议继续练功或备齐丹药再战。」杜绝切磋穿帮提示 | **PASS** |
| **4. 支柱一 · 24 流派悬赏真决斗** | 全部 24 套（12 正 12 邪）`id`/`name`/`title` 零重复、`<=4` 字、纯正传统武侠味（无仙侠/现代黑话）；精确恒等式 `ceil(2*eff/3)` + `(eff-sp)*2`、全流派同档 `unarmed`、`r_liuxia`/`e_liuxia` `min_tier: 3`、2 档起 `master` AI、`anping_yamen` 飞锚、7 室外快缉池 + 防连抽、`* 18` 赏银基准、5 环连缉（弃单清零并明示提示）、正邪对称 `+15%`（`>=160`/`<=96` 且人物页同步 `'魔道恶名，暗榜悬赏赏银 +15%'`）、`25,000` 封顶、A1 整单结赏全部对齐 Spec v1.2 | **PASS**（附 P2-01） |
| **5. 支柱一 · 4 档护镖、沈少游兼当铺与对白** | 沈少游更名「商队行商」、`shop.mode: both`，首句对白自然交代货架+七折收当+商队押镖；4 档匪首（含 `item_jinchuang_yao` 与 2 件 7 折可当赃物 `1050`/`2800`）数值/武功与附表 B 100% 一致；选项因 `L1_GATE_M1_VIOLATION <=24` 字硬限精简至 20/22/23/23 字，完整保留档位/商队名/「决斗」警示/「宜X万」门槛/镖银，语义清晰无截断；三档加上限 `<1,200,000`、`0` 虚冷、`0` `advance_time`、`combat.ts:L207` 纳入 `0.4x` 成长缩放、`combat.ts:L2152` 严格写 `bounty_target_ \|\| (role_tag === 'hostile' && !npc.is_boss)`（实测归墟黑衣剑尊仍「抱拳退走」、拦路山魁「气尽溃逃」）；陈捕头、风百炼与 `ui_guide` 生财/回气指引贴合大白话常理；挂机盘缠 `36*(1+0.3r+0.015r^2)` 保持 `r=0 -> 36` 且远慢于主动行侠 | **PASS** |
| **6. 支柱二 · 29 条传闻指引与 BFS 联运** | 全部 29 条统一固化于 `pack3_jianghu_finale/patches.yaml`（31 传闻除 2 条永久风物外全覆盖），全部 4 字短题、目标 NPC 100% 实驻对应节点、多阶段规则与附表 C 吻合（含 `jianlu_valley` `npc_defeated`、`six_steles` 道德分双 Boss、`chenbo` 拆两步）；`navigation.ts` 纯函数 `planTravelRoute`（`FLY_MIN_SAVED_STEPS=2`、室内先出门可飞、不可达提示）、`selectMapGuidance`（`pin > bounty > latest rumor`）、`selectQuickLandmarks`（纯数据驱动 6 类地标）与 `SkillTeacherHint.nodeId` 全对齐 | **FAIL（仅 `PM-P1-01` 2 字地名错字）** |
| **7. 支柱三 · 12 枚全活态势签与机械真源** | `combat_prose.pt` 12 项与附表 D 逐字一致，全部 4 字短词 + 9 字白话释义、0 数字、0 Emoji、0 与机械签（`回稳`/`定身`/`自滞`/`寒毒`/`中毒`/`缴械`）撞名；三态单侧协议（`1..12` 覆写 / `0` 保持 / `-1` 阵亡清零）、`computeInjuryTierIndex >= 6` 精确对应 `<40%`、`fpSpent > 0 && maxFpPlus > 0` 守卫、0 PRNG 漂移、0 存档字段侵入全部核实到位 | **PASS** |
| **8. 补充测试迁移与 `Gate-M5F` 平衡实测** | ① `pack2-sects-integration.test.ts:L342,352`：一手核实原夹具在 `exp=15k` 时配了 160 级拳闪招（拉出 Tier 4 持兵绝招敌）却漏设 `basic_force`（致满血极低）且无限回合循环未复位内伤上限 `maxhp`，补 `basic_force: 160` 与 `maxhp = dr.fullHp` 属正当夹具修复、0 弱化业务断言；`v115:L243`（补 `'pt'`）与 `v100:L653,L694`（改 25k 注释）均正当。<br>② WSL 独立复跑 `content:balance-check` 实测：原有 **`786/0/0` 零漂移**，`literacy 0->180 = 180,700`；新增 **`Gate-M5F` 92 场 `0` 平局 `0` 异常**——悬赏 T1~T4 胜率 `75% / 100% / 100% / 100%`（平均 `13.1 / 8.0 / 7.5 / 6.1` 合）、护镖 1~4 档胜率 `100% / 100% / 75% / 83%`（平均 `6.0 / 8.8 / 9.3 / 7.8` 合）、**满级 `235.8万` 实档 vs 大镖胜率 `100%`、平均 `7.6` 合**（单场约 26 秒进账 `2万+` 银两即刻解卡炉，既无一招秒杀也无拖沓刮痧，高度契合 `0~1h/天` 轻松爽快节奏） | **PASS** |

---

## 四、R2 复审签字记录（针对 `#1224`）

- **R2 签字结论**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0)`**
- **一手核实**：
  1. **`PM-P1-01` 已闭环**：已一手核对 `content/packs/pack3_jianghu_finale/patches.yaml` 及重编产物 `packages/content-schema/dist/wuxia-world.bundle.json`，确认 `shuanglang_cove -> 破霜狼坞`、`tieji_slope -> 破铁棘坡` 均已落盘生效，六岭全 6 步地名与密图名 100% 吻合；
  2. **`PM-P2-01` 已顺手吸收**：`packages/engine/src/bounty.ts` `look_desc` 已改为全角括号 `（${bounty.targetTitle}）`；
  3. **卫生与基线不变**：`anping-demo.bundle.json` SHA-256 仍为 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（0 diff），R2 改动 4 份文件均实测 UTF-8 无 BOM + LF + 0 Emoji，`code_gzip9` 进一步优化至 **`183,175 B <= 183,500 B < 184,320 B`**。
- **放行判定**：Wave 1 全量满足 `v1.1.6` 冻结 Spec v1.2、附表 A~E 与用户全周期历史需求，准予封存并启动 Wave 2（`apps/mobile-web`）。
