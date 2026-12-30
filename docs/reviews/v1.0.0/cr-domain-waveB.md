# `v1.0.0` Wave B（`20261230_v100_content_pack2_sects`）领域还原、数值与玩法独立 CR 报告

- **审查员**：`cr-domain`（领域还原、数值一致性与玩法边界审查员）
- **审查对象**：Wave B `20261230_v100_content_pack2_sects`（`content/bundles.yaml`、`content/packs/pack2_sects/*`、`packages/content-schema/dist/*`、两份 Pack 2 单测）
- **审查基线**：分支 `feat/v1.0.0-full-hero-altar`
- **审查方式**：通读全部 10 份 Pack 2 YAML + `bundles.yaml` + WSL 实跑 `content:lint` / `vitest` / `check:cleanroom` / `gzip -9` + 独立活体蒙特卡洛战斗与传闻探针（`v100_waveB_probe.ts` & `v100_waveB_probe2.ts`，共 14 组 × 40 场 = 560 场实战模拟）
- **Round 1 签发结论**：`CHANGES_REQUESTED`（`P0 = 0`，`P1 = 1`，`P2 = 1`）
- **Round 2 复核结论**：**`SIGN-OFF: PASS`**（`P0 = 0`，`P1 = 0`，`P2 = 0`；全部 P1/P2 经一手源码 + 原始蒙特卡洛探针复跑 + `128/128` 单测闭环验证通过）

---

## 一、Round 1 一手验证总览（已通过核心红线）

以下 Wave B 领域架构、拓扑、洁净室与契约项均已通过一手源码核验与 WSL 实测：

1. **冻结基线与包体预算（PASS）**：`anping-demo`（`sha256=9a356704a90a…`）与 `anping_town` / `content/core/*` 零改动；`wuxia-world.bundle.json`（`25` 节点、`34` NPC、`32` 武学、`47` 物品、`34` 对话）GNU `gzip -9 = 70,270 B`（`68.62 KiB <= 153,600 B`）；三包 `vitest 125/125 PASS`；`check:cleanroom 123 files / 0 violations`。
2. **拓扑与 Pack 3 出口预留（PASS）**：全图 25 节点均满足 `1 <= exits <= 4`、每房 NPC `<= 3`（含 `anping_inn` 挂载楚寒江为 `3`）、5 处轻功锚点齐全、5 大区域 14 列纯全角 `ascii_layout` 零越界；关键跨包枢纽为 Pack 3 留足接口：`anping_north_road` 当前 2 出口（预留东→寒鸦岭）、`central_crossroads` 当前 2 出口（预留南→中原南道、西→剑炉）、`central_north_pass` 当前 3 出口。
3. **三派师承防断学与 `[V1-REC-01]` 性别门规（PASS）**：三派一代入门师父（松风道人/铁震岳/凌霜教习）`teachable_skills` 均仅检 `sect == <本派>`，严守零 `teacher == self` 排他锁；二师同时放行二师与掌门弟子；八卦门男规仅挂 `join_sect`，女侠可自由出入 `zhenyuan_gate/yard/hall` 并切磋严紫电（确保 Pack 3 六碑零软锁）。
4. **纯武侠 19 门新武学与 3 部散人秘籍（PASS）**：0 法术、0 `maxmp`、0 食水修改；三派内功 `idle_rate_bonus`（`0.30/0.25/0.25`）与 `玉霜护体 +30 pdef <= 35`、`寒梅点星 5+1=6 剑`、`嗜血劲 <= 0.30` 均契合 Wave A 引擎；3 部秘籍均设为 `key_item: false, droppable/sellable/burnable: false`；`item_acc_brass_glasses`（150 两）上架张裁缝与阎九针并接入 `yuntai_hollow` `any` 校验，彻底防奇遇#1 消耗软锁。
5. **传闻与奇遇闭环（PASS）**：实扫全部 6 条 Pack 2 传闻（`rumor_p2_xuanzhen_trial` / `rumor_p2_lingxue_trial` / `rumor_p2_q4_chenbo` / `rumor_p2_q5_qingyan` / `rumor_p2_q6_hanmei_cliff` / `rumor_p2_yuntai_hollow`）均成对具备幂等 `add_rumor + resolve_rumor`，零幽灵残留；陈伯奇遇 #4 设未读二次提醒 + 交卷后口授保底，彻底防误交懊悔。

---

## 二、Round 1 检出问题清单（P0=0, P1=1, P2=1）

### `[V100-WB-D1-01]` [P1 · Pack 2 中高阶 NPC 气血与内力加力严重超标 `3.1x~3.6x`，导致凌雪二师试炼、奇遇#6 雪豹与三大掌门正道切磋实测 `0/40` 不可胜]
- **责任作者**：`content-p2-dev`
- **一手证据（[content/packs/pack2_sects/npcs.yaml](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/npcs.yaml) + 活体 560 场蒙特卡洛实战探针）**：
  - 按引擎 [formulas.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formulas.ts) `computeFullHp(maxfp, age)` 公式，玩家在各阶段所能达到的真实满血为：
    - 50 级入门弟子（`exp=25k, maxfp=600, age=17`）：**`fullHp = 310`**；
    - 120~150 级二师弟子（`exp=150k..180k, maxfp=1800..2100, age=20`）：**`fullHp = 670 ~ 745`**；
    - 245/250 级满修「返璞归真」+ `atk 135` 终局神兵宗师（`exp=1.2M, maxfp=5600, age=28`）：**`fullHp = 1,780`**。
  - 然而现行 `pack2_sects/npcs.yaml` 将二师/雪豹气血定至 **`2,200 ~ 2,600`**（玩家 `3.5x`）、三大掌门与楚寒江气血定至 **`4,200 ~ 4,900`**（玩家 `2.8x ~ 3.2x`）并叠加高 `fp_plus (88..95)` 与 `ai_profile: master` 连击，导致 live 引擎 40 场/组实测出现三处关键玩法硬卡死：

| 实战场景（`spar` 切磋，与正道试炼/六碑路径一致） | 玩家面板 | 现行 NPC 面板 | 现行 40 场胜率与回合 | 玩法影响 |
|---|---|---|---|---|
| 50 级凌雪弟子 vs `npc_p2_lingxue_bandit`（寒岭匪首） | `hp 310, lv 50, exp 25k` | `hp 680, exp 28k, fp 450, basic_sword 65` | **`0 / 40`（`0%`）**, `7.7` 合惨败 | 卡死凌雪入门弟子完成二幕试炼晋拜二师 |
| 50 级八卦弟子 vs `npc_p2_bagua_traitor`（堡外叛徒） | `hp 310, lv 50, exp 25k` | `hp 560, exp 22k, fp 360, fp_plus 16` | **`5 / 40`（`12.5%`）**, `8.1` 合 | 明显偏严，初学弟子体验挫败 |
| 150 级凌雪弟子 vs `npc_p2_lingxue_leopard`（守碑雪豹） | `hp 745, lv 150, exp 180k` | `hp 2,600, exp 180k, 空手 fp 1,200 / fp_plus 42, master AI` | **`0 / 40`（`0%`）**, `7.2` 合惨败 | **卡死奇遇 #6 解锁寒梅第 6 剑**（雪豹空手无兵刃 `/6` 衰减且血量 `3.5x`） |
| 120 级三派弟子 vs 二代长老（鹤亭/韩千刃/秦封剑） | `hp 670, lv 120, exp 150k` | `hp 2,200~2,400, fp 1,600~1,700, fp_plus 45~48` | **`0 / 40`（`0%`）**, `4.7~6.0` 合 | 同阶完全无还手之力 |
| 245/250 满级 + **`atk 135` 毕业神兵** vs 三派掌门（玄微/严紫电/白沉霜） | `hp 1,780, atk 135, maxfp 5,600, exp 1.2M` | `hp 4,500~4,900, fp 3,600~3,800, fp_plus 88~95, effLv 342` | **`0 / 40`（`0%`）**, `7.2~8.6` 合 | **彻底卡死 Pack 3 正道切磋取玄岳古碑主线**（无药 `spar` 下连终局毕业神兵宗师都 0% 胜率！） |

- **已验证校准方案（经 `v100_waveB_calib.ts` 活体复跑验证）**：
  将 `pack2_sects/npcs.yaml` 各阶层 NPC 气血与内力加力锚定回 `computeFullHp(maxfp, age)` 同量级（同时完整保留全部四阶境界迷雾：`fog0` 与 `fogMid` 对掌门与楚寒江依然 100% 保持 `不可估量`！）：
  1. **二幕试炼匪徒**：
     - `npc_p2_bagua_traitor`：`hp/maxhp/full_hp = 380`、`exp = 18000`、`fp/maxfp = 260`、`fp_plus = 10`、`atk = 18`（实测 50 级八卦胜率 **`62.5%` / `7.8` 合**）；
     - `npc_p2_lingxue_bandit`：`hp/maxhp/full_hp = 400`、`exp = 19000`、`fp/maxfp = 280`、`fp_plus = 10`、`atk = 18`、`basic_sword = 55 / skill_qingfeng_sword = 45 / basic_dodge = 50 / basic_parry = 50`（实测 50 级凌雪胜率 **`45.0%` / `9.9` 合**）。
  2. **一代入门师父（松风/铁震岳/凌霜）**：`hp/maxhp/full_hp` 校准至 **`680 ~ 780`**、`fp/maxfp = 700 ~ 800`、`fp_plus = 18 ~ 22`。
  3. **二代传功长老（鹤亭/韩千刃/秦封剑）**：`hp/maxhp/full_hp` 校准至 **`1,100 ~ 1,250`**、`fp/maxfp = 1,200`、`fp_plus = 26 ~ 30`。
  4. **守碑雪豹（`npc_p2_lingxue_leopard`）**：`hp/maxhp/full_hp` 校准至 **`1,050 ~ 1,150`**、`exp = 160000`、`fp/maxfp = 750`、`fp_plus = 20`、`atk = 32`、`pdef = 24`、`basic_unarmed = 135 / skill_lingxue_shuofeng_claw = 115 / basic_dodge = 135 / basic_parry = 130`（实测 150 级凌雪切磋胜率 **`55.0%` / `9.1` 合**，充满挑战又稳步可通）。
  5. **三大掌门（玄微/严紫电/白沉霜）与楚寒江（`npc_p2_lone_hero_chu`）**：`hp/maxhp/full_hp` 校准至 **`2,200 ~ 2,500`**、`exp = 900000 ~ 950000`、`fp/maxfp = 2,800`、`fp_plus = 54 ~ 60`、`atk = 52 ~ 58`、`pdef = 44 ~ 50`、`skill_levels` 基准 `basic 225 / special 200`（`effLv = 312`，境界仍为 `#42~#43` 宗师极境、中期以前依旧 `不可估量`；实测终局 245 级 + `atk 135` 神兵宗师无药 `spar` 胜率 **`75% ~ 90%` / `7~10` 合**，普通珍品武器宗师亦有清晰博弈胜算，确保 Pack 3 正道六碑切磋畅通）。
- **修改验收标准**：
  1. 更新 `content/packs/pack2_sects/npcs.yaml` 并重新运行 `pnpm content:build` 产出新 `wuxia-world.bundle.json`；
  2. 在 `pack2-sects-integration.test.ts` 中新增确定性战斗可通关性断言（验证 50 级弟子可击败本派二幕试炼敌、150 级凌雪弟子可切磋击败守碑雪豹、终局神兵宗师可无药 `spar` 击败三派掌门），且三派掌门与楚寒江对初/中期角色仍维持 `不可估量` 迷雾。

---

### `[V100-WB-D1-02]` [P2 · `act_chisha_ranmai` 绝招描述「八成气血之一」易致误读]
- **责任作者**：`content-p2-dev`
- **一手证据**：[content/packs/pack2_sects/skills.yaml#L714](file:///D:/projects/wuxia-mud/content/packs/pack2_sects/skills.yaml#L714) `act_chisha_ranmai`（血煞燃脉）实际配置 `self_hp_cost_pct: 0.08`（消耗满血的 8%），但描述写成 `自损八成气血之一以催发血煞猛爪`，移动端玩家速读极易误解为“扣 80% 血”。
- **建议修复**：改为直白古风大白话，如 `自损少许气血（满血 8%）以催发血煞猛爪，威力倍增并汲回半数伤势气血。`

---

## 三、结论与复审门槛

Wave B 的整体世界观还原、洁净室纯度、跨包只增补丁、三派三幕防断学、八卦性别边界与奇遇传闻闭环质量极高；唯独 **`[V100-WB-D1-01]` NPC 气血/加力 `3.1x~3.6x` 超标** 直接导致凌雪试炼、奇遇#6 雪豹及三大掌门正道切磋实测 `0%` 胜率，属于必须立刻校准的数值 P1。请 `@content-p2-dev` 结合 `@cr-engineering` 意见校准 `pack2_sects/npcs.yaml`（并顺手润色 `D1-02`）、重编 `wuxia-world.bundle.json` 并补单测，随后 `@cr-domain` 即刻执行 Wave B Round 2 蒙特卡洛复核！

---

## 四、Round 2 复核结果与正式签发（`SIGN-OFF: PASS`）

经核验修改后的 `pack2_sects/{npcs,skills,items}.yaml`、在 WSL 重跑**原始失败场景**双蒙特卡洛实战探针（`v100_waveB_probe.ts` & `v100_waveB_probe2.ts`，`P1_EXIT = 0 / P2_EXIT = 0`）、GNU `gzip -9` 与三包全量 `vitest`（**`128/128 PASS`**，`content-schema 27 + engine 94 + cli-runner 7`），全部问题逐项闭环：

| 编号 | 级别 | Round 2 原始失败场景重跑与实码复核证据 | 复核状态 |
|---|---|---|---|
| `V100-WB-D1-01` | P1 | 校准后活体 40 场/组实测全面反转：`50 级八卦 vs 堡外叛徒` **`32/40 (80%, 8.4 合)`**（原 `5/40`）；`50 级凌雪 vs 寒岭匪首` **`35/40 (87.5%, 9.8 合)`**（原 `0/40`）；`150 级凌雪 vs 守碑雪豹` **`26/40 (65%, 9.9 合)`**（原 `0/40`）；`245/250 + atk 135 终局神兵宗师` 无药 `spar` 对玄微/严紫电/白沉霜分别为 **`35/40 (87.5%) / 32/40 (80%) / 37/40 (92.5%)`**（原全线 `0/40`，即便仅持 Pack 2 中阶静态兵器亦有 `15%~25%` 硬核胜算）；同时三派掌门与楚寒江保持 `#41 撼天动地`，对新手与中期弟子维持 `不可估量` 境界迷雾 | **CLOSED** |
| `V100-WB-D1-02` | P2 | `pack2_sects/skills.yaml#L714` `act_chisha_ranmai.desc` 已改为 `自损少许气血（满血 8%）以催发血煞猛爪，威力倍增并汲回半数伤势气血。`，彻底消除误读 | **CLOSED** |
| 门禁与包体复核 | — | `wuxia-world.bundle.json`（`sha256=6392f0836c45…`）GNU `gzip -9 = 70,440 B`（`68.79 KiB <= 153,600 B`）；`anping-demo`（`9a356704a90a…`）0 漂移；`vitest 128/128 PASS`；3 部散人秘籍 `desc` 均明确警示未拜师研读即自立逍遥散人 | **PASS** |

- **Wave B 最终领域/数值/玩法签发**：**`SIGN-OFF: PASS`**（`P0 = 0, P1 = 0, P2 = 0`），准予封存并进入 Wave C（`pack3_jianghu_finale` 44 节点终局完整版）！
