# 《武侠文字坛（wuxia-mud）》M0 Wave 2 独立领域、数值与洁净室 CR 报告（Round 1）

- **审查对象**：
  - `/ws` 任务 `20261227_m0_content_schema`（`schema-dev`）：`content/core/*.yaml`、`content/packs/anping_demo/*.yaml`、`packages/content-schema/src/*`、`packages/content-schema/dist/anping-demo.bundle.json`
  - `/ws` 任务 `20261227_m0_core_engine`（`mobile-architect`）：`packages/engine/src/*`（19 模块）、`packages/engine/tests/*`（7 测试集）
- **审查方式**：全量一手源码逐行核读 + 对照 `refs/RMXP-Hero/Script/` 原始算式 + 经 `scripts/wsl-pnpm.sh` 实跑全套 Lint/单测/覆盖率/守卫脚本 + 实机 `tsx` 运行态探针复现（未改动仓库内任何业务代码或 `workspace/`）。
- **Round 1 评审结论**：**`SIGN-OFF: CHANGES_REQUESTED`**
  - 问题统计：**`P0 = 2`，`P1 = 3`，`P2 = 2`**（合计 7 项；其中 `mobile-architect` 主责 5 项、`schema-dev` 主责 2 项）
  - **关键定性**：尽管当前 `content:lint`、`9/9` schema 单测、`36/36` engine 单测（Lines `87.49%`）、`check:cleanroom` 与 `check:zero-graphics` 全部绿灯，但一手代码审计与实机运行探针直接复现出 **2 项阻塞 Wave 3 可玩性的 P0 运行态事故**（战斗每招打印原始 `{attacker}` 与 `{target}{part}` 模板乱码；`金创药` 因百分比口径错配 100 倍仅回 `1~2 HP`）以及 **3 项 P1 数值/防作弊缺陷**（`hit`/`eva` 未入三次方攻防 + `parry` 误加兵刃基本功与失配漏判；修炼时钟单步下限 15s + 突破双算导致复发 `D-R2-01` 暴老；周教头对话缺一次性 Flag 可无限刷经验潜能），须完成修订并经 Round 2 复核通过后再放行 Wave 3。

---

## 一、一手实测通过项与 M0 范围/合规肯定

1. **自动化门禁实跑结果（经 `scripts/wsl-pnpm.sh` 实测，全部 `exit=0`）**：
   - `content:lint`：`0` Error（`packs=[anping_demo], nodes=3, npcs=2, skills=8, items=6, dialogues=2`）
   - `@wuxia/content-schema test`：`9/9` 全绿
   - `@wuxia/engine test:coverage`：`7/7` 文件、`36/36` 用例全绿，行覆盖率 **`87.49%`**（达标 `>= 85%`）
   - `check:cleanroom`：`0 violations`（50 文件）；`check:zero-graphics`：`0 violations`（5 manifest + 33 文件）
2. **洁净室合规、定名表与 50 档词库核验通过**：
   - [naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml) 严格锁定 `02` §5.3 全部 9 门派及 `安平镇` 正式定名，且声明式 `affinity_rules` 完整支撑零硬编码 `selectSectAffinityHints`；
   - [realms.yaml](file:///D:/projects/wuxia-mud/content/core/realms.yaml) 经脚本逐档对照 `refs/RMXP-Hero/Script/106 - New_Data.rb:420-430`，**50/50 称号、6 级出手轻重、11 级内外伤区间、16 受击部位、6×8 伤词区间全部准确**（规范简体 `青出于蓝`/`了然于胸`/`震古烁今` 一致）；
   - [maps.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml) 3 节点 + 2 原创 NPC 零金庸/SNK/原库专名泄露，`ascii_layout` 经 Unicode East Asian Width 校验 **100% 纯全角（`non_FW=[]`，最大列 `14 <= 14`）**，动态渲染无隐藏秘境悬空连线。
3. **核心底座公式与不变量核验通过**：
   - `full_hp`、`full_fp`、`full_mp`、`max_food`、`max_water`、`face_level`、`50 档 S`、`hit_weight`、`exp >= lv^3/10`、`(lv+1)^2`、持械加力 `/6`、空手 25% 内伤、吸气消耗公式、战中严格禁 `HEAL_INJURY`、有符号 `kill_morals_delta`（含恶人主角 `<128` 杀恶徒 `+0` 防洗白边界）、`keyCollectibles` 不可丢不可售、20 格满包入 `overflowStash`、`previousNodeId` 在传送/还阳/`one_way` 清零、`WXM1` 密令 `<= 3000` 字符均已精确落地；
   - **M0 范围纪律严明**：全库 19 个引擎模块零提前膨胀 M1 茅山法术反弹/三连法术/残影 `Miss.3`/当铺商店/循环任务/9 锚点运行态，同时保留了合理的 `mp`/法点/冥思同构接口。

---

## 二、问题清单（按严重级别排序）

### `M0-W2-D-01` [P0 阻塞] 战斗评书战报模板占位符全量未替换，实机每回合打印原始 `{attacker}` 与 `{target}{part}` 乱码

- **责任作者**：`mobile-architect`
- **一手代码与实机复现证据**：
  1. [basic-skills.yaml](file:///D:/projects/wuxia-mud/content/core/basic-skills.yaml#L48-L221) 与 [realms.yaml](file:///D:/projects/wuxia-mud/content/core/realms.yaml#L149-L157) 全部攻击、闪避、招架与绝招文案均使用占位符 **`{attacker}`**（如 `"{attacker}沉肩坠肘，一记直拳朝{target}{part}平平击去。"`、`"{target}侧步滑开半尺，避过了{attacker}的锋芒。"`），且 `realms.yaml:102-147` 全部 `damage_words` 伤词均使用 **`{target}`** 与 **`{part}`**（如 `"剑尖轻擦{target}{part}，未能破皮"`）。
  2. 然而 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L36-L47) 的 `formatProseTemplate` **仅替换了 `{actor}`，根本没有替换 `{attacker}`**！
  3. 同时 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L368) 拼接命中伤词时直接写 `` `${dmgProse.prose}（${dmgProse.word}），` ``，**完全漏调了 `formatProseTemplate`**！
  4. **实机探针 stdout 直接复现**（对已编译 `anping-demo.bundle.json` 跑 `START_COMBAT` + `COMBAT_ATTACK`）：
     ```text
     {attacker}沉肩坠肘，一记直拳朝疤面恶徒左足平平击去。疤面恶徒侧步滑开半尺，避过了{attacker}的锋芒。
     {attacker}沉肩坠肘，一记直拳朝陆沉右腿平平击去。疤面恶徒凝神封挡，硬生生架开了{attacker}这一招。
     ```
     任意一次命中同样输出未替换的 `{target}{part}` 原始字符串，直接破坏纯文字冒险最核心的评书战报可读性。
- **可验证修改验收标准**：
  1. `combat.ts` 的 `formatProseTemplate` 同时替换 `{attacker}` 与 `{actor}`（以及 `{target}`、`{part}`、`{weapon}`），且 `combat.ts:368` 必须先对 `dmgProse.prose` 调用 `formatProseTemplate` 再拼入 `impactSpans`。
  2. 在 `packages/engine/tests/anping-demo-integration.test.ts` 与 `combat.test.ts` 中新增硬断言：遍历整场实战（涵盖命中、闪避、招架与绝招）产出的全部 `TextBlock` / `beats`，断言**任意渲染文本均不含 `{` 或 `}` 未替换占位符**，且正确包含真实攻守双方姓名与受击部位。

---

### `M0-W2-D-02` [P0 阻塞] `heal_pct` 百分比口径错配 100 倍（`金创药` 仅回 `1~2 HP`！）且 `target: 'maxhp'` 导致外伤双倍重复回复

- **责任作者**：`mobile-architect`
- **一手代码与实机复现证据**：
  1. [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L270-L273) 明确定义 `heal_pct` 的契约范围为 **`pct_of_full_hp: z.number().gt(0).lte(1)`**（即 `(0, 1]` 小数比例口径）；[common-items.yaml](file:///D:/projects/wuxia-mud/content/core/common-items.yaml#L81-L84) 的 `item_jinchuang_yao`（金创药）按该契约声明：
     ```yaml
     use_effects:
       - { type: heal_pct, target: maxhp, pct_of_full_hp: 0.25 }
       - { type: heal_pct, target: hp, pct_of_full_hp: 0.25 }
     ```
  2. 然而 [effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L325-L335) 却按 `0..100` 百分比多除了 `100`：
     ```ts
     const amount = Math.max(1, Math.floor((d.fullHp * eff.pct_of_full_hp) / 100));
     if (eff.target === 'maxhp') {
       state.player.maxhp = Math.min(d.fullHp, state.player.maxhp + amount);
       state.player.hp = Math.min(state.player.maxhp, state.player.hp + amount);
     }
     ```
  3. **双重缺陷叠加**：
     - **缺陷 A（100 倍缩水）**：当 `fullHp = 100`（开局）至 `340`（中期）时，`floor(fullHp * 0.25 / 100) = 0`，被 `Math.max(1, ...)` 兜成仅回 **`1` 点**！实机探针测试 `item_jinchuang_yao` 仅将 `hp` 从 `50` 回到 `52`（远非设计值 `25%`）！
     - **缺陷 B（外伤重复叠回）**：`target === 'maxhp'` 时既加了 `maxhp` 又顺带加了 `hp`；去掉 `/ 100` 后，紧随其后的 `target: 'hp'` 会再次加 `25%`，导致一包金创药把内伤回 `25%` 却把外伤 **重复回 `50%`**！
- **可验证修改验收标准**：
  1. `effects.ts` 的 `heal_pct` 严格对齐 `schemas.ts` 的 `(0, 1]` 比例契约，改为 `Math.max(1, Math.floor(d.fullHp * eff.pct_of_full_hp))`（移除错误的 `/ 100`）。
  2. `target === 'maxhp'` 仅恢复 `maxhp` 上限（不再隐式顺带加 `hp`，把外伤回复交由显式 `target: 'hp'` 控制），确保金创药两条 `0.25` 效果精确实现 `maxhp += 25%` 且 `hp += 25%`（且仍维持 `hp <= maxhp <= fullHp`）。
  3. 在单测中用真实 `item_jinchuang_yao`（`fullHp = 200`, `maxhp = 100`, `hp = 50`）验证服药后精确变为 `maxhp = 150, hp = 100`（各精确 `+50`）。

---

### `M0-W2-D-03` [P1 重要数值偏差] `combat.ts` 漏算装备 `hit`/`eva`；`stats.ts` 招架有效等级误用兵刃基本功、失配未比对攻击武功 ID，且招架槽允许装配内功/轻功/识字

- **责任作者**：`mobile-architect`
- **一手代码与 RMXP-Hero 源码实证**：
  1. **`hit` / `eva` 在三次方攻防中完全失灵**：`01` §5.2 与 `03` §4.2.2 明确攻 `attr1 = hit + attack_kf_lv + kf_ap`、闪 `attr1 = eva + dodge_kf_lv + kf_dp`、招 `attr1 = eva + parry_kf_lv + kf_pp`。但 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L154-L240) 的 `ExchangeParams` 未传入 `actorHit` 与 `targetEva`，`computeKfPower` 完全漏加 `hit`/`eva`，导致 `item_long_sword`（`hit: 4`）与 `npc_wu_instructor`（`hit: 8, eva: 8`）的命中/闪避成为死属性。
  2. **招架有效等级丢弃 `basic_parry`**：一手核对 [020 - Game_Battler 1.rb](file:///D:/projects/wuxia-mud/refs/RMXP-Hero/Script/020%20-%20Game_Battler%201.rb#L313-L328)，原版 `parry_kf_lv` 恒以 **`basic_parry / 2`** 为基础再加门派武功等级。但 [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L192-L204) 与 [L357](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L357)（`deriveNpcCombatProfile`）在 `slot === 'parry'` 时误读取 `equippedSkill.required_basic`（如 `basic_sword`）覆盖了 `basic_parry`，导致玩家苦练 `基本招架` 后配剑法招架时基本招架完全失效！
  3. **`parry_requires_matching_attack` 漏查攻击武功 ID**：[stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L161-L189) 仅校对了 `weapon_type === weaponType`，未比对当前招架武功 `equippedSkill.id` 是否等于当前生效攻击武功（`attackSlot.activeSkill?.id`，即原版 `parry_match_atk? and weapon_match_kf?`）。持剑且攻击槽配 `basic_sword`（或其他剑法）、招架槽配 `skill_qingfeng_sword` 时本应退化为 `basic_parry / 2`，当前代码漏判不退化。
  4. **招架槽位校验门洞**：[engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L606) 与 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1079) 的 `def.slot_category !== slot && slot !== 'parry'` 对 `parry` 槽无条件放行所有武学类别——允许玩家把 `basic_force`（内功）、`basic_dodge`（轻功）甚至战中把 `skill_literacy`（读书识字）强塞入招架槽！
- **可验证修改验收标准**：
  1. `combat.ts` `ExchangeParams` 补传 `actorHit` 与 `targetEva` 并计入 `ap / dp / pp` 的 `attr1Raw`（同时同步传入玩家与 NPC 两侧）。
  2. `stats.ts`（玩家与 NPC 两侧）修正 `parry` 槽：① 有效等级固定以 `basic_parry` 计算基础部分 `Math.floor(basicParryLv / 2) + specialLv`；② 当 `parry_requires_matching_attack` 为真时，必须同时校验兵器匹配与 `equippedSkill.id === attackSlot.activeSkill?.id`（须先解析 `unarmed/weapon` 确定 `attackSlot`，再解析 `parry`），不匹配则退化为 `basic_parry / 2` 并给出 `mismatchWarning`。
  3. `engine.ts` 与 `combat.ts` 收紧 `parry` 槽位白名单：仅允许 `slot_category` 为 `'parry' | 'unarmed' | 'weapon'` 的武学装配（明确拦截 `force / dodge / magic / knowledge`），并补齐对应回归单测。

---

### `M0-W2-D-04` [P1 重要数值回归] 修炼离散时钟复发 `D-R2-01` 暴老陷阱（实测放大 2.67×~34×），且离线练功绕过 4 项原版练功约束

- **责任作者**：`mobile-architect`
- **一手代码与实机探针证据**：
  1. **请教/练功单步强加 15s + 升级再加 180s 导致严重超龄**：[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L156-L165)（请教）与 [L330-L337](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L330-L337)（练功）每 1 次 1 潜能点击都强取 `Math.max(15, floor(180 * gain / threshold))`，升级当次又额外再记 `180s`。
     - **实机探针实测**：仅把 1 门 `basic_sword` 从 0 级请教到 **20 级**（248 步），`virtualTimeSec` 就高达 **`9,595s`**（设计值 `20 × 180 = 3,600s` 的 **`2.67×`**）；到 40 级时因 `threshold = 1,600` 每次全落入 `15s` 保底，单级暴涨至 `~2,500s`（**`14×`**），6 门起步武功练至 40 级将在流畅模式下令 14 岁主角直接暴老过 **22 岁**，彻底击穿 `D-R2-01` 保留 `<18 岁` 奇遇窗口的核心设计！
  2. **打坐每次非突破均推 30s 导致突破上限放大 34×**：[cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L414-L435) 每次未突破打坐都推 `meditate_fill_only_sec = 30s`；在 `maxfp = 1,000` 时蓄满 `2×1,000` 需 ~34 步，仅 `+1` 上限竟推进 `1,020s`（设计值 `30s/+1` 上限即 `300s/+10` 的 **34 倍**！）。
  3. **离线练功绕过原版四重约束**：[clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L207-L224) 执行 `offlineSession.kind === 'practice'` 时漏查：① `skillDef.practice_constraints.allow_practice`（可把 `allow_practice: false` 的内功挂机练级！）；② `require_no_internal_injury`（带内伤可离线练功）；③ 兵器类型匹配；④ `maxfp >= effLv * require_maxfp_ratio`；且误用先天 `baseInt` 而非后天 `derived.int`。
- **可验证修改验收标准**：
  1. 在 `GameState`（或时钟子结构）引入连续小数时间累加器（或精确按进度比例累积虚拟秒：请教/练功按 `cultivation_level_sec * gain / threshold` 精确累加、**绝不对单次 1 潜能点击施加 `max(15, ...)` 保底且不在突破时重复叠加整 180s**；打坐突破路径按 `30s * gain / (maxfp)` 精确累加至破 `+1` 上限总计恰好 `30s`、`+10` 上限总计 `300s`，仅当内力未满且未朝突破蓄力或整批结束不足 `15s` 时补足单批最小 `15s`）。
  2. 在 `cultivation-clock-replay.test.ts` 中补齐 `D-R2-01` 量化曲线断言：**请教 6 门武功至 40 级（或等价推演）每级均耗逼近 `180s`（误差 `≤ ±15%`）、流畅模式年龄严格 `< 18 岁`；打坐破 `+10` 上限累计推进逼近 `300s`（误差 `≤ ±15%`）**。
  3. `clock.ts` 的 `resolveOfflineSession` 离线练功分支补全全部 4 项 `practice_constraints` 门禁校验并改用后天 `derived.int`，并补齐负例单测（不可练内功/带内伤/无匹配兵器/内力上限不足均拒绝产生离线练功收益）。

---

### `M0-W2-D-05` [P1 经济与成长漏洞] `anping_demo/dialogues.yaml` 周教头「请教清风剑法要旨」漏设一次性 Flag 护栏，可无限刷经验潜能

- **责任作者**：`schema-dev`
- **一手内容包与实机探针证据**：
  1. [dialogues.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/dialogues.yaml#L32-L45) 中 `ask_sword_essence` 仅写了 `enable_condition: { type: skill, skill_id: basic_sword, op: ">=", value: 5 }`，**漏设一次性 `flag` 判定与写入**（同文件上下两条奖励分支 `claim_starter_gear`、`show_badge_secret` 均有完整 `flag` 护栏）。
  2. **实机探针直接复现**：`basic_sword = 5` 后重复点选该对话分支 3 次，角色经验从 `0` 刷到 `150`（`3×50`）、潜能从 `100` 刷到 `220`（`100 + 3×40`），构成无限零成本刷经验潜能漏洞。
- **可验证修改验收标准**：
  1. 在 `content/packs/anping_demo/dialogues.yaml` 为 `ask_sword_essence` 增补一次性 Flag（如 `flag_qingfeng_essence_taught`）：在 `visibility_condition`（或拆为首教领奖分支 + 复习无奖励分支）拦截重复领奖，在 `effects` 中写入 `{ type: set_flag, key: flag_qingfeng_essence_taught, value: true }`，重新运行 `content:lint` 与 `content:build` 更新 `anping-demo.bundle.json`。
  2. 在 `content-schema` 或 `engine` 集成单测中验证重复进入周教头对话无法二次领取该项经验与潜能。

---

### `M0-W2-D-06` [P2 建议优化] `REST_AT_INN` 缺少安全区校验；拥挤房间折叠词条派发 `{ type: 'LOOK' }` 无效自循环

- **责任作者**：`mobile-architect`
- **一手代码证据**：
  1. [engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L624-L638) 的 `REST_AT_INN` 仅判断了 `!next.activeCombat`，未校验当前所在节点是否允许歇息（`node.safe_zone === true`），玩家可在野外 `anping_north_road`（`safe_zone: false`）恶徒眼皮底下免费满血满食水。
  2. [formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts#L171-L214) 在拥挤房间（`>4` NPC/出口）生成的折叠提示 `[尚有 N 位在场人物 ▾]` / `[其余 N 处门户 ▾]` 均绑定 `{ type: 'LOOK' }`；在纯引擎或 CLI 端点击后仅重印完全相同的 4 项折叠头，无法真正展开隐藏人物或门户。
- **修改验收标准**：
  1. `REST_AT_INN` 增加 `node.safe_zone === true` 校验（非安全区拒绝并提示「荒郊野外不便安歇，请回镇内安全之处或客栈休整」）。
  2. 为 `LOOK` 命令增加可选字段（如 `expand?: 'npcs' | 'exits' | 'all'`）并在 `formatRoomHeaderBlock` 响应展开，使拥挤房间折叠词条在 CLI 与 Web 端均可真正展开全量分组清单。

---

### `M0-W2-D-07` [P2 防复发加固] `content-schema` 校验器补齐战报 `*_prose` 占位符白名单守卫

- **责任作者**：`schema-dev`
- **一手代码证据**：[schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L767-L815) 当前仅校验 `attack_prose` / `dodge_prose` / `parry_prose` / `cast_prose` / `damage_words.*.prose` 为非空字符串，未校验其中 `{...}` 占位符属于引擎支持的白名单集合（`{attacker}`, `{target}`, `{part}`, `{weapon}`），导致 `M0-W2-D-01` 的 `{attacker}` vs `{actor}` 跨包脱节未能在编译期暴露。
- **修改验收标准**：在 `packages/content-schema/src/schemas.ts` 增加 `{placeholder}` 闭合与白名单静态校验（仅放行 `{attacker}`, `{target}`, `{part}`, `{weapon}`），并补 1 条负例单测验证非法占位符（如 `{unknown_var}` 或未闭合 `{attacker`）被 `content:lint` 拦截报错。

---

## 三、Round 1 签收结论与后续路径

- **当前判定**：**`SIGN-OFF: CHANGES_REQUESTED`（`P0 = 2`, `P1 = 3`, `P2 = 2`）**。
- **放行条件**：请 `mobile-architect`（`M0-W2-D-01/02/03/04/06`）与 `schema-dev`（`M0-W2-D-05/07`）分别修订并重跑全套测试与 `content:build` 后，交回本侧执行 **Wave 2 Round 2 重复独立复核**（并同步复跑实机探针确认 0 残余占位符、金创药精确回 25%、修炼年龄曲线落入 `<18` 岁窗口、对话不可重复刷分），待 `P0 = 0, P1 = 0` 即签发 `PASS` 放行 Wave 3。


---

# M0 Wave 2 独立领域、数值与洁净室 CR 复核报告（Round 2 终审签收）

- **审查轮次**：Wave 2 · Round 2（针对 `M0-W2-D-01 ~ M0-W2-D-07` 全量回归复验与新缺陷扫雷）
- **审查对象**：修订后的 `20261227_m0_content_schema`（#86，最新编译包 `anping-demo.bundle.json` `sha256=3c2f60cb8027…`）与 `20261227_m0_core_engine`（#88）
- **复核方式**：一手复读变更源码 + 经 `scripts/wsl-pnpm.sh` 重跑全套 `content:lint` / `test:coverage` / `check:cleanroom` / `check:zero-graphics` + 运行独立实机 `tsx` 对抗探针逐项实测（未修改仓库内任何业务代码或 `workspace/`）。
- **终审签收结论**：**`SIGN-OFF: PASS`**
  - Round 1 检出问题闭环统计：**`7 / 7 CLOSED`**（`P0: 2/2 CLOSED`、`P1: 3/3 CLOSED`、`P2: 2/2 CLOSED`）
  - 新增缺陷扫雷：**`P0 = 0`，`P1 = 0`，`P2 = 0`**
  - 当前遗留：**`P0 = 0`，`P1 = 0`，`P2 = 0`**

---

## 一、一手实跑自动化门禁与覆核证据

经 `scripts/wsl-pnpm.sh` 独立复跑全部门禁命令，退出码均为 `0`：
- `content:lint`：`0` Error（`packs=[anping_demo], nodes=3, npcs=2, skills=8, items=6, dialogues=2, hash=3c2f60cb8027…`）
- `@wuxia/content-schema test`：`10 / 10` 全绿
- `@wuxia/engine test:coverage`：`7 / 7` 文件、`38 / 38` 用例全绿，覆盖率 **Lines `87.56%`**（`>= 85%`）、Statements `87.56%`、Functions `99.31%`、Branches `72.94%`
- `check:cleanroom`：50 文件 `0 violations`；`check:zero-graphics`：5 manifest + 33 文件 `0 violations`

---

## 二、`M0-W2-D-01 ~ M0-W2-D-07` 逐条复核与实机探针验收表

| 编号 | 级别 | 终审状态 | 一手源码定位与实机 `tsx` 探针实测结果 |
| :--- | :---: | :---: | :--- |
| **`M0-W2-D-01`** | **P0** | **`CLOSED`** | [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L45-L58) 的 `formatProseTemplate` 已全量替换 `{attacker}` / `{actor}` / `{target}` / `{part}` / `{weapon}` / `{move}`，且 [L396-L408](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L396-L408) 对 `dmgProse.prose` 同步调用插值。独立实机探针对真实 `anping-demo.bundle.json` 触发绝招 `act_liuyun_jici` 与 15 轮攻防，核验 `blocks_checked=25`（含全部 `spans` 与 `beats`），**`raw_braces_leaked=0`**，实测完整输出「陆沉屏息凝神…使出绝招『流云疾刺』…剑气直透疤面恶徒左足，带出一蓬血雨（穿肉），气血 -69，内伤 -51」。 |
| **`M0-W2-D-02`** | **P0** | **`CLOSED`** | [effects.ts](file:///D:/projects/wuxia-mud/packages/engine/src/effects.ts#L325-L333) 移除错误 `/ 100`，直接按 `(0, 1]` 比例计算 `Math.max(1, Math.floor(d.fullHp * eff.pct_of_full_hp))`，且 `target === 'maxhp'` 仅恢复内伤上限不再连带双加外伤。独立实机探针用真实 `item_jinchuang_yao`（`age=19`, `fullHp=200`, `maxhp=100`, `hp=50`）实测服药后精确变为 **`maxhp=150, hp=100, fullHp=200`**（内伤与外伤各精确 `+50`）。 |
| **`M0-W2-D-03`** | **P1** | **`CLOSED`** | ① [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L174-L254)（及调用点 `L489/502`、`L809/822`、`L928/941`）已补传双侧 `actorHit` / `targetEva` 并计入三次方 `ap / dp / pp`；② [stats.ts](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L86-L270) 与 [L430-L465](file:///D:/projects/wuxia-mud/packages/engine/src/stats.ts#L430-L465) 玩家与 NPC 招架槽均恒以 `basic_parry` 计算基础有效等级并校对攻击武功 ID 匹配，实机探针验算 `basic_sword=60, basic_parry=20, qingfeng=30` 匹配时 `parry effLv=40`（`20/2+30`）、切攻击槽为 `basic_sword` 后即时退化为 `effLv=10, degraded=true`；③ [engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L628) 与 [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L1127) 经 `isSkillAllowedInSlot` 实测拦截 `basic_force`、`basic_dodge`、`skill_literacy` 装配入招架槽（`reject=true`）。 |
| **`M0-W2-D-04`** | **P1** | **`CLOSED`** | ① [cultivation.ts](file:///D:/projects/wuxia-mud/packages/engine/src/cultivation.ts#L33-L73) 引入 `cultivationTimeFracSec` 连续小数累加器与进度分段精确折算（无单步 `15s` 保底放大与突破双算），实机探针连续请教 6 门武功共 `230` 级（含 5 门 0→40 级 + 1 门 0→30 级），总计 `virtualTimeSec=40,951s` vs `230×180=41,400s`（**精度 `0.989×`**），流畅模式年龄 **`15 岁 < 18 岁`**；打坐 `maxfp 500→510`（`+10` 上限，70 步）精准推进 **`300s`**！② [clock.ts](file:///D:/projects/wuxia-mud/packages/engine/src/clock.ts#L199-L246) 离线练功已补齐 `allow_practice`、无内伤、兵器匹配与 `maxfp` 四重门禁并改用后天 `derived.int`，实机探针验证 `allow_practice=false` 与带内伤均精确返回 `gainedSteps=0`。 |
| **`M0-W2-D-05`** | **P1** | **`CLOSED`** | [dialogues.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/dialogues.yaml#L24-L48) 已为 `ask_sword_essence` 补齐 `flag_qingfeng_essence_taught` 一次性护栏并新增零奖励纯对话重温分支 `review_sword_essence`（已原子重建 `anping-demo.bundle.json`）。实机探针实测首次领奖 `accepted=true (exp=50, pot=140)`，二次触发 `ask_sword_essence` 被拦截（`accepted=false`），重温分支 `review_sword_essence` 正常通过且零额外经验潜能。 |
| **`M0-W2-D-06`** | **P2** | **`CLOSED`** | ① [engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L684-L689) `REST_AT_INN` 已补 `curNode?.safe_zone` 校验，实机探针验证野外 `anping_north_road` 拒绝歇息（`wilderness_blocked=true`）、安全区 `anping_west` 允许歇息；② [formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts#L168-L220) 与 [engine.ts](file:///D:/projects/wuxia-mud/packages/engine/src/engine.ts#L238-L245) 已将拥挤房间折叠按钮升级为 `{ type: 'LOOK', expand: 'npcs' \| 'exits' }` 并支持原地展开。 |
| **`M0-W2-D-07`** | **P2** | **`CLOSED`** | [schemas.ts](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L21-L55) 与 [L1485](file:///D:/projects/wuxia-mud/packages/content-schema/src/schemas.ts#L1485) 已实现 `ALLOWED_PROSE_PLACEHOLDERS = ['attacker', 'target', 'part', 'weapon', 'move']` 与 `validateProseTemplatePlaceholders`（合法返回 `null`，非法占位符或未闭合花括号报 `L1_PROSE_TEMPLATE_INVALID`），并有对应负例单测覆盖。 |

---

## 三、最终放行意见

- **Wave 2 领域、数值与洁净室终审签收**：**`SIGN-OFF: PASS`（遗留 `P0 = 0`，`P1 = 0`，`P2 = 0`）**。
- `20261227_m0_content_schema` 与 `20261227_m0_core_engine` 领域与数值正确性、洁净室合规及 M0 范围纪律已全部达标，领域侧准予封板并放行 Wave 3（`cli-runner` 与 `pwa-shell`）并发实施。


---

# M0 Wave 3A 独立领域与玩法闭环 CR 报告（`20261227_m0_cli_runner` · Round 1）

- **审查对象**：`/ws` 任务 `20261227_m0_cli_runner`（`mobile-architect`，`apps/cli-runner/` 全部 5 源码模块 + 2 测试集）
- **审查方式**：全量一手源码逐行通读（`src/session.ts`、`src/renderer.ts`、`src/cli.ts`、`src/storage.ts`、`src/index.ts`、`tests/cli-golden-replay.test.ts`、`tests/storage.test.ts`）+ 经 `scripts/wsl-pnpm.sh` 实跑 `test`、真实非交互 `play:cli` 剧本冒烟与洁净室/零图形守卫（未改动仓库内任何业务代码或 `workspace/`）。
- **评审结论**：**`SIGN-OFF: PASS`**
  - 问题统计：**`P0 = 0`，`P1 = 0`，`P2 = 2`**（均为非阻塞终端体验打磨建议，不阻挡 `seal` 与 Wave 3/4 推进）

---

## 一、一手实跑与三项核心审计核验结果

1. **自动化测试与实机冒烟证据（经 `scripts/wsl-pnpm.sh` 独立复跑，全部 `exit=0`）**：
   - `@wuxia/cli-runner test`：`2 / 2` 文件、`5 / 5` 用例全绿（`storage.test.ts` 3 项 + `cli-golden-replay.test.ts` 2 项）；
   - 实机非交互冒烟 `play:cli -- --non-interactive --seed 20261227 --commands look,map,1,e,2,back,quit`：`exit=0`，真实呈现单行状态头、四段式场景与带编号行内意象词 `【[1]老水井】`/`【[2]斑驳木箱】`、14 列纯全角 `【安平镇舆图】`、一次性宝箱发金创药与热肉包、以及 `back` 触发熟路简景 `【安平镇西街】· 见：1人 · 去向：2处`；
   - `check:cleanroom`（86 文件 `0 violations`）、`check:zero-graphics`（5 manifest + 59 文件 `0 violations`）。
2. **纯表现层零逻辑重复核验（PASS）**：
   - 逐行审查 `session.ts` 与 `renderer.ts`，确认 CLI 100% 委托 `@wuxia/engine` 的 `createNewGame` / `step` / `createBatchStepper` / `parseTextCommand` / `EngineQuery` / `encodeSaveCode` / `decodeSaveCode`，未在终端层重复实现任何攻防、血量、道德或修炼公式，未直接 mutate `GameState`。
3. **8 步固定 Seed 玩法闭环与防误触核验（PASS）**：
   - [cli-golden-replay.test.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/tests/cli-golden-replay.test.ts#L31-L296) **零作弊从 `exp=0` 起步**，完整走通：① 创角入镇 → ② 老水井/旧酒旗/一次性木箱与熟路简景 → ③ 周教头多段对话、双条件锁定与木牌传功、自然触发 `exp>=lv^3/10` 门 → ④ 吃肉包与 `打坐 12` 批量修炼 → ⑤ 14 列纯全角区域与九州舆图（断言每行 14 全角格且无 ASCII/模糊宽字符）→ ⑥ 北郊残碑与切磋四拍战报（断言 `〔起势〕`/`〔定伤〕` 且零未替换占位符）→ ⑦ 客栈歇息后生死决斗、`confirmSpec` 两步确认防跳过（手敲 `kill`/`劈` 均弹出 `【高危确认】` 含 `除暴安良` 动态正邪文案，先 `cancel` 再 `确认` 实得 `道德 +4` 至 `132`）及回镇习一次性清风剑法并验重温零重复奖励 → ⑧ 原子存读档与 `WXM1` 密令（`<= 3000` 字）跨会话无损还原，且双次独立重跑校验 `finalStateJson`、`wxm1Code` 与规范化全文 SHA-256 100% 确定性一致。
   - 确认 [session.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/src/session.ts#L139-L170) 与 [L404-L418](file:///D:/projects/wuxia-mud/apps/cli-runner/src/session.ts#L404-L418) 对数字选单和手敲 `kill`/`劈` 均强制走 `pendingConfirm` 两步闸门，无法绕过。

---

## 二、非阻塞 P2 体验打磨建议（不阻挡放行）

- **`M0-W3A-D-01` [P2]（`mobile-architect`）查看舆图或探查意象后清空当前数字菜单**：[session.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/src/session.ts#L436) 每次 `dispatchCommand` 均无条件重置 `this.currentMenu = []`，导致在实机输入 `look` 后再输 `map`（或探查 `[1]老水井`）立即丢失场景人物/去向编号，续输 `1`/`2` 会提示 `未找到编号` 而需多敲一次 `look`。后续迭代可对 `SHOW_MAP`、`INSPECT_SCENE_OBJECT` 等非切场景/非入战指令保留原 `currentMenu`，令终端单手数字连点更顺畅。
- **`M0-W3A-D-02` [P2]（`mobile-architect`）CLI 启动参数支持自定义先天四维与性别**：当前 [cli.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/src/cli.ts#L22-L67) 支持 `--seed` 与 `--name`，先天四维与性别使用默认 `20/20/22/18` 与 `0`；后续（M1）可顺手补 `--innate 22,20,20,18 --gender 1` 方便 CLI 试玩不同门派开局倾向。

---

## 三、Wave 3A 领域侧最终签收

- **结论**：**`SIGN-OFF: PASS`**（`P0 = 0`，`P1 = 0`，`P2 = 2` 非阻塞建议），领域与玩法闭环维度准予放行 `20261227_m0_cli_runner`。


---

# M0 Wave 3B（`20261227_m0_pwa_shell`）独立领域与纯文体验审查报告（Round 1）

- **审查员**：`cr-domain`（领域还原、纯文字冒险体验、零图形与洁净室合规审查员 · `Gemini Neon XHigh`）
- **审查对象**：`/ws` 任务 `20261227_m0_pwa_shell`（`ui-designer`，`apps/mobile-web/**` 全量 29 文件，重点审计 `src/store/gameStore.ts`、`src/platform/storage.ts`、`src/App.tsx`、`src/styles/tokens.css` 及 `src/ui/**` 全部 12 个组件 + 5 个测试脚本）
- **审查方式**：全量一手源码逐行通读 + 经 `scripts/wsl-pnpm.sh` 独立复跑 `test`、`test:viewport`、`-r typecheck`、`-r lint`、`build:pwa`、`build:cap`、`content:lint`、`check:cleanroom`、`check:zero-graphics` + 运行独立对抗探针复现 7 项核心场景（含 CLI ↔ Web `WXM1` 双向密令互导与状态恢复压测）；严守只读纪律，未修改任何业务源码或 `workspace/`。
- **评审结论**：**`SIGN-OFF: CHANGES_REQUESTED`**
  - 问题统计：**`P0 = 1`，`P1 = 4`，`P2 = 3`**（须先修复全部 P0/P1 并补充防复发回归单测后进入 Round 2 重复复核）

---

## 一、一手独立实跑与基线达标项核验

1. **全量自动化命令实测（全部 `exit=0`）**：
   - `@wuxia/mobile-web test`：`3 / 3` 测试集、`11 / 11` 用例通过（Voronoi 22px 委托、`.is-reviewing` 冻结裁剪、`400ms` 双重锁、`CyclingTextControl`、中盘四拍防剧透、IndexedDB 主备双表回退、高版本拒覆写、`WXM1` 往返、三主题与 `21px` 字号解耦）；
   - `@wuxia/mobile-web test:viewport`（`HeadlessChrome @ 360×780 DPR 2`，`17px` / `21px` 双字号）：实测 `VIEWPORT_SMOKE_OK`，`explore17`（`scrollWidth=360, headerHeight=56, stageHeight=627, minBtnHeight=44, quickSingleRow=true, tabSingleRow=true, graphicCount=0`）、`map17/map21`（`gridWidth=210 <= 328, gridOverflow=false, cellCount=42`）、`settings21`（`headerFontPx="14px", sheetFontPx="21px", wxm1Length=1034`）、`dialogue21`（`stageHeight=724, hasBottomTab=false`）、`combatDeck21`（3 行全 `SingleLine=true, minHeight=44`）、`confirmLayout21`（`cancelTop=686 === acceptTop=686, cancelLeft=26..111, acceptLeft=215..334, graphicCount=0`）、`consoleErrors=0, pageExceptions=0`；
   - `-r typecheck` & `-r lint`：全仓 4 包全部 `0 errors, 0 warnings`；
   - `build:pwa` & `build:cap`：`exit=0`，确认 `dist-pwa/` 含 `sw.js` + `workbox-*.js`、`dist-cap/` 严格 `0 sw.js`；首屏 `index.js (72.42 KiB) + vendor-react.js (67.63 KiB) + index.css (3.73 KiB) = 143.78 KiB (< 150 KiB)`；
   - `content:lint`（`exit=0`）、`check:cleanroom`（86 文件 `0 violations`）、`check:zero-graphics`（5 清单 + 59 文件 `0 violations`）。
2. **零重复公式、洁净室、零账号/零网络与跨端密令互导核验（PASS）**：
   - 全量扫描 `apps/mobile-web/src/**`、`index.html`、`manifest.webmanifest`、`vite.config.ts`：`BOM=0`、`CRLF=0`、`0` 网络/账号/登录关键字（`fetch/WebSocket/login/oauth/http://`）、`0` 业务内容 ID 硬编码（`npc_*/item_*/skill_*/anping_*/sect_*`）、`0` `<svg>/<canvas>/<img>/Emoji`；
   - 动态 `actionCostTag`（`ContextQuickTextRow.tsx:266-312`）、行囊独立禁售 `keyCollectibles` 与 `overflowStash`/`DROP_ITEM`（`PureTextOverlaySheet.tsx:480-650`）、`createBatchStepper` 可中断连修与 `START_OFFLINE`/`resolveOfflineSession` 8h 闭关、14 列纯全角 `AsciiGridBox` 与 50 档名录均真实消费 `@wuxia/engine` 产出；
   - **CLI ↔ Web `WXM1` 跨端双向实证通过（Probe 5）**：CLI 导出 `WXM1`（`992` 字）经 `WebPlatformAdapter.importWxm1Code` 无损还原，再由 Web 导出 `WXM1`（`1030` 字）经引擎 `decodeSaveCode` 还原，`name`/`currentNodeId`/`gold`/`visitedNodeIds` 100% 一致。

---

## 二、问题清单（P0 / P1 阻塞与 P2 建议）

### P0 阻塞问题（1 项）

#### `M0-W3B-D-01` [P0 阻塞 · 读档/导入永久硬死锁] `enterPlayingWithState` 恢复存档时漏建战后生死抉择与对话选项块，致战后抉择态刷新即永久卡死
- **责任作者**：`ui-designer`（[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L325-L384)）
- **一手证据**：
  1. `dispatchCommand` 每次 `step` 后都会执行 `persistAutoSave(nextState)` 将最新 `committedState` 落盘至 `auto` 卷宗。当玩家在决斗胜出进入 `activeCombat.phase === 'post_combat_choice'` 时，自动卷宗已保存该阶段；
  2. 然而 [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L325-L384) 的 `enterPlayingWithState`（被 `loadFromSlot`、`importFromWxm1`、`importFromJson` 共同调用）在重建初始卷轴 `initialBlocks` 时**完全未检查 `workingState.activeCombat?.phase === 'post_combat_choice'`**！
  3. 此时 [App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L76-L78) 因 `inCombat === true` 隐藏了底部 5 页签并禁用全部覆盖页，[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L61-L115) 隐藏 `[舆图]`/`[卷宗]`，[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L86-L94) 仅输出无交互纯文本 `· 胜负已分（当前道德：…），请于上方卷末定夺生死`，而卷轴内**没有任何 `prompt_choices` 按钮**——玩家无法饶命、无法斩杀、无法回标题页、无法读档，构成 **100% 不可逆硬死锁**！
  4. **对话态同类缺陷**：[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L346-L369) 恢复 `workingState.activeDialogue` 时，不仅多跑了一次被丢弃的 `step(workingState, { type: 'LOOK' }, registry)` 并手工拼装 `dialogue` 块，还**漏推 `formatDialogueChoicesBlock(workingState, dlgVm)`**；当停在选项页（`hasMoreLines === false`）读档/导密令时，全部对话选项凭空消失，玩家只能点 `[暂离]` 强行退出。
  5. **实机探针复现**：
     - Probe 7（战后抉择态 `importFromWxm1`）：引擎 `selectCombatTextDeck(st7, reg).postCombatChoices === true`，但恢复后 `store.blocks` 仅为 `['room_header:blk_55_u1', 'system_notice:wxm1_restore_...']`，`has prompt_choices: false`；
     - Probe 2（周教头对话选项页 `importFromWxm1`）：`activeDialogue.lineIndex=1, hasMoreLines=false, choices=4`，但恢复后 `store.blocks` 仅含 `room_header`/`dialogue`/`system_notice`，`has prompt_choices: false`。
- **修改与验收标准**：
  1. 在 `enterPlayingWithState` 中，若 `workingState.activeDialogue !== null`，直接调用 `@wuxia/engine` 导出的 `formatDialogueBlock(workingState, dlgVm)` 与 `formatDialogueChoicesBlock(workingState, dlgVm)`（删除多余的空跑 `step(..., { type: 'LOOK' })`）；
  2. 若 `workingState.activeCombat?.phase === 'post_combat_choice'`，调用 `selectCombatTextDeck(workingState, registry)?.postCombatChoices` 将战后生死抉择 `prompt_choices` 块追加进 `initialBlocks`；
  3. 补充自动化单测：覆盖“战后 `post_combat_choice` 存档经 `loadFromSlot` / `importFromWxm1` 恢复后可见 `TwoStepConfirmPrompt` 且能正常走完饶命/斩杀”及“对话选项页存档恢复后可见全部选项并可正常选择”。

---

### P1 重要缺口与规则偏差（4 项）

#### `M0-W3B-D-02` [P1 高危二次确认被绕过] Web 底部短令输入栏 `submitTextCommand` 允许一步跳过 `confirmSpec` 直接斩杀，且 `TwoStepConfirmPrompt` 第二步按钮未阻断事件冒泡
- **责任作者**：`ui-designer`（[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L547-L565)、[TwoStepConfirmPrompt.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TwoStepConfirmPrompt.tsx#L90-L147)）
- **一手证据**：
  1. [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L547-L565) 的 `submitTextCommand(rawInput)` 调用 `parseTextCommand` 得到 `{ type: 'COMBAT_POST_CHOICE', decision: 'kill' }` 后未校验 `confirmSpec`，直接执行 `cur.dispatchCommand(parsed.command)`；
  2. **实机探针复现（Probe 4）**：在 `post_combat_choice` 阶段调用 `submitTextCommand('kill')`，直接返回 `{ ok: true }`，绕过 `TwoStepConfirmPrompt` 警示语与双重 `400ms` 锁将 `npc_evil_ruffian` 永久斩杀（`killed: true`, `morals: 128 -> 132`），违背与 CLI 端（[session.ts](file:///D:/projects/wuxia-mud/apps/cli-runner/src/session.ts#L404-L418)）同源的不可绕过红线；
  3. [TwoStepConfirmPrompt.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TwoStepConfirmPrompt.tsx#L90-L108) 与 [L126-L147](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TwoStepConfirmPrompt.tsx#L126-L147) 第二步 `[手下留情]` / `[确认痛下杀手]` 的 `onClick` 未调用 `e.stopPropagation()`，事件冒泡至 `PureTextScrollStage.handleContainerClick` 时会触发 `22px` Voronoi 委托扫描，可能误触紧邻上方的历史可点词条。
- **修改与验收标准**：
  1. `submitTextCommand` 在派发前检查待执行指令是否对应 `postCombatChoices` 或 `selectDialogueTextFrame` 中的 `confirmSpec`：若是高危指令，拒绝直发 `step` 并输出提示引导在上方 `TwoStepConfirmPrompt` 完成两步确认（或展开挂起的 `TwoStepConfirmPrompt`）；
  2. `TwoStepConfirmPrompt` 全部 `<button>` 的 `onClick` 均调用 `e.stopPropagation()`；
  3. 新增单测断言 `submitTextCommand('kill')` / `'劈'` 在 `post_combat_choice` 下不会直接执行斩杀。

#### `M0-W3B-D-03` [P1 领域展示失真] 创角页「根器机缘推演」把普通未达标门派的正面夸赞文案当成“留意”警示、截断真正硬门槛门派，且未按性别过滤单性别门派
- **责任作者**：`ui-designer`（[CharacterCreateView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L95-L97) & [L354-L367](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L354-L367)）
- **一手证据**：
  1. [CharacterCreateView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L95-L97) 用 `gateWarnings = affinityHints.filter((h) => h.fit === 'mismatch')` 并 `.slice(0, 2)` 展示 `· 留意：{w.hint}`；
  2. 但按 [naming.yaml](file:///D:/projects/wuxia-mud/content/core/naming.yaml#L9-L115) 与 [queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L818-L837)，只有 `hard_innate_gate: true` 的 `sect_wanshou`（万兽山庄，悟性 `≤18`）与 `sect_tianshi`（天师道，悟性 `≥28`）带 `gate_warning_hint`；普通未达标门派回退返回的是正面夸赞句 `affinity_hint`；
  3. **实机探针复现（Probe 1 · 默认 `男 · 20/20/20/20`）**：
     - “相契”区首位向**男性角色**推荐仅收女徒的 `「花间阁」`（`gender_lock: 'female'`）；
     - “留意”区输出的是 `sect_bagua`（`筋骨刚猛、臂力过人，颇契北境堡寨·八卦门…`）和 `sect_xuanying`（`步履轻捷、出手迅疾，合于东海孤岛·玄影门…`）两句与当前 `20/20/20/20` 相反的正面赞美语，而真正不可逆的先天硬门槛警告（`万兽山庄`、`天师道`）被 `.slice(0, 2)` 完全裁掉！
- **修改与验收标准**：
  1. `gateWarnings` 仅筛选 `registry.getSectMeta(h.sectId)?.hard_innate_gate === true && h.fit === 'mismatch'` 的硬门禁警告（全量展示不可逆先天门槛提示，不被普通门派挤掉）；
  2. `idealHints` 结合当前选定 `gender`（`1 -> male`, `2 -> female`, `0 -> neutral`）过滤不符 `gender_lock` 的单性别门派（男不推 `花间阁`，女不推 `八卦门`）；
  3. 补充单测验证默认 `男 · 20/20/20/20` 不再推 `花间阁` 且“留意”区准确显示 `万兽山庄` 与 `天师道` 两条硬门槛警示。

#### `M0-W3B-D-04` [P1 四拍防剧透漏洞] 切磋/战败终结回合与僵直/定身标签在 Beat 1 (`t=0ms`) 提前剧透，违背“仅第 3 拍同步状态”契约
- **责任作者**：`ui-designer`（[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L127-L166) & [L517-L536](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L517-L536)、[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L61-L108)、[App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L76-L79)）
- **一手证据**：
  1. **终结回合 Beat 1 立即跳出战斗态剧透（Probe 3 复现）**：在默认 `combatSpeed: 'beat'` 下，切磋胜负或决斗战败最后一击使 `step()` 返回 `nextState.activeCombat = null`。实测第 22 合收尾瞬间 `isPlayingBeats: true`、`presentedFrame.targetHp: 4`，但 `committedState.activeCombat` 已变为 `null`；因 [App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L76) 与 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L61) 仅判断 `state.activeCombat !== null`，导致 **Beat 1 起势（`t=0ms`）瞬间战斗头与战斗底栏即刻消失、探索底栏与还阳血量（如 `血1/100`）提前弹出**，比 Beat 3 定伤提前 `720ms` 剧透胜负；
  2. **僵直/定身状态标签在 Beat 1–2 提前剧透**：[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L144) 的 `capturePreCombatFrame` 写死 `activeStatusLabels: []`，而 [PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L90-L98) 写为 `if (presentedFrame && presentedFrame.activeStatusLabels.length > 0) ... else { 直读 activeCombat.playerStunRounds / enemyStunRounds }`，导致施放 `流云疾刺`（附 `self_stun_rounds: 1`）或致晕绝招时，Beat 1（`t=0ms`）就因数组为空回落直读终态而在顶栏提前泄露出 `〔自身僵直1合〕`/`〔敌定身1合〕`。
- **修改与验收标准**：
  1. `gameStore` 在 `isPlayingBeats === true` 期间保留当前演出的战斗头元信息（如 `presentedCombatMeta: { mode, round, enemyId, enemyName } | null`），`PureTextStatusHeader`、`App` 与 `ContextQuickTextRow` 在战斗收尾演出播放完毕前保持战斗头与 `presentedFrame` 冻结显示（直至 Beat 3 更新为击后帧，末拍完毕再切回探索态）；
  2. `capturePreCombatFrame` 如实采集回合前 `prevState.activeCombat` 的僵直/定身标签，且 `PureTextStatusHeader` 将判断改为 `if (presentedFrame)`（绝不因空数组回落直读 `activeCombat`）；
  3. 补充单测覆盖“切磋收尾最后一击在 Beat 1–2 仍保持战斗头与击前血量”及“绝招自僵直在 Beat 1–2 不提前显示”。

#### `M0-W3B-D-05` [P1 武学六槽派生展示错位] 武学录「当前激发六槽」未读槽位真值导致招架与失配显示虚高有效等级，且战中「调招」误列基本功并错把 `magic` 映至 `unarmed`
- **责任作者**：`ui-designer`（[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L298-L320)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L101-L104) & [L192-L212](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L192-L212)）
- **一手证据**：
  1. **武学录六槽展示与引擎真值矛盾（Probe 6 复现）**：当角色 `basic_sword=20, basic_parry=4, skill_qingfeng_sword=10` 且**未持剑**、将 `清风剑法` 同时激发至 `兵刃` 与 `招架` 两槽时，引擎 `derivePlayerStats` 真实派生为 `weapon: eff=0（未装备对应兵器，所配兵刃武学无法发挥。）`、`parry: eff=2（所持兵器与招架武学不符，退化为基本招架。）`；但 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L298-L320) 通过 `allSkills.find(s => s.skillId === eqId)` 复用单门未退化值，导致**两槽均错误显示 `有效 20` 与同一条 `未装备对应兵器`**！即便持剑正常生效，`招架` 槽真实有效等级应按 `floor(basic_parry/2) + 10 = 12` 计，UI 仍误显为按 `basic_sword` 算出的 `20`；
  2. **战中 `[调招]` 缺陷**：[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L101-L104) 与 [L192-L212](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L192-L212) 未过滤 `is_basic` 基本功（易误点覆写门派激发槽），且 `targetSlot` 三元分支漏掉 `'magic'` 将法术错发往 `'unarmed'`（必被引擎拒单），同时缺失将外功配为 `parry`（招架）的快捷入口。
- **修改与验收标准**：
  1. `PureTextOverlaySheet` 渲染「当前激发六槽」时直接消费 `@wuxia/engine` 导出的 `derivePlayerStats(state.player, registry).slots[slot]`，如实展示各槽真实 `effectiveLevel` 与本槽专属 `mismatchWarning`；
  2. `ContextQuickTextRow` 战中 `[调招]` 抽屉仅列出非基本门派武学，补全 `sk.slotCategory === 'magic' ? 'magic'` 映射，并对 `weapon`/`unarmed` 门派武学同时提供主槽与 `[配为招架]` 切换；
  3. 补充单测验证未持剑双激发 `清风剑法` 时，武学录 `兵刃` 槽显示 `有效 0`、`招架` 槽显示 `有效 2` 及各自专属失配告警。

---

### P2 非阻塞体验与优化建议（3 项）

- **`M0-W3B-D-06` [P2] 原地覆盖页内直发动作（`[运功疗伤]`/`[深度闭关]`/`[出关结算]`/`[使用]`/`[舍弃]`/`[激发装配]`）缺少页内即时反馈**：[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L219-L228) / [L444-L473](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L444-L473) / [L556-L600](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L556-L600) 产生的 `system_notice`（含成功回报与被拒理由）落于被 `display: none` 隐藏的主卷轴中，覆盖页顶栏未同步回显，玩家点按被拒动作时视觉上“毫无反应”。建议把最近一条 `system_notice` 同步回显至当前覆盖页提示条。
- **`M0-W3B-D-07` [P2] 跨房间后历史 `room_header` 词条仍保持可点与 Voronoi 目标态**：[TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L129-L157) 仅在战斗态禁用历史链接，探索跨房后滚屏历史中的旧房间【意象词】/人物/去向仍挂 `data-voronoi-target="true"`，误触会返回引擎拒单提示。建议仅保持最新一块 `room_header` 为可点态，历史场景块转为纯阅读回顾。
- **`M0-W3B-D-08` [P2] `dist-pwa` 全分片 gzip 体积口径备注**：实测核心首屏 `index.js (72.42 KiB) + vendor-react.js (67.63 KiB) + index.css (3.73 KiB) = 143.78 KiB (< 150 KiB)` 达标，但加上按需/校验分片 `PureTextOverlaySheet.js (7.24 KiB)` 与 `content-validator.js (20.04 KiB)` 后 5 份 JS+CSS 合计 `171.07 KiB`；后续（M1）可评估 `anping-demo.bundle.json` 生产态直出预校验对象以剥离客户端 `zod` 运行时进一步瘦身。

---

## 三、Wave 3B 领域侧 Round 1 最终签收

- **结论**：**`SIGN-OFF: CHANGES_REQUESTED`**（`P0 = 1`，`P1 = 4`，`P2 = 3`）。
- **放行前提**：待 `ui-designer` 逐条闭环 `M0-W3B-D-01`（P0）及 `M0-W3B-D-02 ~ M0-W3B-D-05`（P1）并补齐对应回归单测与 `test:viewport` 复测后，提交 `cr-domain` 执行 Round 2 重复独立核验。


---

# M0 Wave 3B + Wave 4（`20261227_m0_pwa_shell` + 全仓领域终审）独立 CR 复核报告（Round 2）

- **审查员**：`cr-domain`（领域还原、纯文字冒险体验、零图形与洁净室合规审查员 · `Gemini Neon XHigh`）
- **审查对象**：`mobile-architect` 接管修订后的 `20261227_m0_pwa_shell`（`apps/mobile-web/**` 全量 30 文件）及 Wave 4 M0 全仓 4 包端到端一致性核验
- **审查方式**：逐行核验全部 Round 1 修订源码、`vite.config.ts`、`tokens.css` 与新增 `tests/cr-round1-regressions.test.tsx` + 对 `prevalidatedContentBundlePlugin` 重建对象与权威 `anping-demo.bundle.json` 做全字段递归 Diff + 经 `scripts/wsl-pnpm.sh` 独立全量串行重跑 M0 11 项全仓门禁（并二次复跑 `test:viewport` 核验确定性）；严守只读纪律，未改动仓库内任何业务代码或 `workspace/`。
- **评审结论**：**`SIGN-OFF: CHANGES_REQUESTED`**
  - Round 1 遗留核销：**`7 / 7` 全部 CLOSED**（`M0-W3B-D-01` P0、`M0-W3B-D-02 ~ D-05` P1、`M0-W3B-D-06 ~ D-07` P2 均已验证闭环）；
  - Round 2 扫雷新发现：**`P0 = 0`，`P1 = 2`，`P2 = 0`**（1 项 `vite.config.ts` 无损重建静默篡改 42/50 档武艺评价 `tier_group`，1 项真实 Chromium 连续战斗点击暴露的卷轴自动滚底竞态致战后确认框飞出 780px 视口达 `10,913–11,847px`）。

---

## 一、Round 1 问题（`M0-W3B-D-01 ~ M0-W3B-D-07`）逐条核销追踪表

| 编号 | 原级别 | 一手核验定位与回归证据 | Round 2 状态 |
|---|---|---|---|
| **`M0-W3B-D-01`** | **P0** | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L384-L441) `enterPlayingWithState` 已在战斗态恢复时不混入可点 `room_header` 并针对 `post_combat_choice` 重建 `buildPostCombatChoiceBlock`；对话态删去空跑 `step(LOOK)`，直接调用 `formatDialogueBlock` + `formatDialogueChoicesBlock`。[cr-round1-regressions.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L39-L143) 实测通过 | **CLOSED** |
| **`M0-W3B-D-02`** | **P1** | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L785-L816) `submitTextCommand` 经 `findRequiredConfirmSpec` 拦截 `kill`/`劈` 并唤起 `externalConfirmRequest`（不可跳过 `TwoStepConfirmPrompt` 与双重 400ms 锁）；[TwoStepConfirmPrompt.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TwoStepConfirmPrompt.tsx#L84-L246) 全部按钮与容器均补齐 `e.stopPropagation()`，实测通过 | **CLOSED** |
| **`M0-W3B-D-03`** | **P1** | [CharacterCreateView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L31-L40) & [L100-L112](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/CharacterCreateView.tsx#L100-L112) 按所选性别过滤单性别门派（默认男角不再推仅收女徒的 `花间阁`），且 `gateWarnings` 仅展示 `hard_innate_gate === true` 真硬门槛（`万兽山庄`/`天师道` 完整可见），实测通过 | **CLOSED** |
| **`M0-W3B-D-04`** | **P1** | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L165-L248) 增设 `presentedCombatMeta` 与回合前 `activeStatusLabels` 快照；[PureTextStatusHeader.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextStatusHeader.tsx#L62-L108)、[App.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/App.tsx#L76-L78) 与 [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L107-L125) 在 `isPlayingBeats` 期间完整冻结战斗头、血量与僵直状态直至第 3 拍/末拍，实测通过 | **CLOSED** |
| **`M0-W3B-D-05`** | **P1** | [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L283-L329) 激发六槽直读 `derivePlayerStats(state.player, registry).slots[slot]`（实测未持剑双激发清风剑法显示 `兵刃 有效 0`、`招架 有效 2`）；[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L148-L262) 战中 `[调招]` 已过滤 `is_basic`、补齐 `'magic'` 映射并增加 `[配为招架]`，实测通过 | **CLOSED** |
| **`M0-W3B-D-06`** | **P2** | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L714-L717) & [L949](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L949) 将覆盖页内动作/离线结算反馈同步至 `overlayFeedback` 并在 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L147-L151) 顶部即时回显 | **CLOSED** |
| **`M0-W3B-D-07`** | **P2** | [PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L177-L186) 与 [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L149-L151) 将跨房后历史 `room_header` 与战中/对话中非选项链接脱敏禁点，且 `.span-disabled-link` 已纳入 Voronoi 屏蔽分片 | **CLOSED** |

---

## 二、Wave 4 全仓 M0 端到端门禁一手实测记录

经 `scripts/wsl-pnpm.sh` 独立全量串行重跑，以下 11 项全仓基线均退出码 `0`：
- `content:lint`：`packs=[anping_demo] (nodes=3, npcs=2, skills=8, items=6, dialogues=2, hash=3c2f60cb8027…)` `exit=0`
- `-r typecheck` & `-r lint`：全仓 4 包全部 `0 errors, 0 warnings`
- `@wuxia/content-schema test`：`1/1` 文件 `10/10` 通过
- `@wuxia/engine test:coverage`：`7/7` 文件 `38/38` 通过，`Lines 87.56% (≥ 85%)`，`Funcs 99.31%`
- `@wuxia/cli-runner test`：`2/2` 文件 `5/5` 通过；`play:cli -- --non-interactive --seed 20261227 --commands look,map,quit` `exit=0`
- `@wuxia/mobile-web test`：`4/4` 文件 `17/17` 通过（含 `cr-round1-regressions.test.tsx` 6 项）
- `check:cleanroom`：87 文件 `0 violations`；`check:zero-graphics`：5 清单 + 59 文件 `0 violations`
- 独立字节审计：`apps/mobile-web` 全部 30 文件 `BOM=0, CRLF=0, NET/AUTH=0, BIZ_ID=0, GFX=0`；`dist-pwa` 首屏同步 `index.js (143,749 B) + index.css (2,413 B) = 146,162 B (142.74 KiB)`，全量 `assets/*.{js,css}` 合计 `153,564 B (149.96 KiB < 150 KiB)`；`dist-cap` 严格 `0 sw.js`。

---

## 三、Round 2 独立扫雷新发现（P1 = 2 项阻塞）

#### `M0-W3B-D-09` [P1 新引入 · 生产包领域数据静默篡改] `vite.config.ts#prevalidatedContentBundlePlugin` 错误硬编码 `tier_group`，致浏览器构建内 50 档武艺评价 `42 / 50` 档与 `realms.yaml` 失配
- **责任作者**：`mobile-architect`（[vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L97)）
- **一手证据**：
  1. [content/core/realms.yaml](file:///D:/projects/wuxia-mud/content/core/realms.yaml#L2-L51) 与 `packages/content-schema/dist/anping-demo.bundle.json` 定义了 50 档评价精确的 8 段 `tier_group`（`0..5 -> 1`, `6..11 -> 2`, `12..19 -> 3`, `20..27 -> 4`, `28..35 -> 5`, `36..41 -> 6`, `42..46 -> 7`, `47..49 -> 8`）；
  2. 但 [vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L97) 重建语句写死 `tier_group: Math.floor(i / 10) + 1`（仅产生 `1..5`），经 Python 递归全字段对比原始 `anping-demo.bundle.json` 与插件重建产物，实测 **`TOTAL_DIFFS = 42`**（全部 42 处均为 `realms.realms[i].tier_group` 被静默篡改，如 `49 返璞归真` 变为 `5` 而非 `8`、`42 震古烁今` 变为 `5` 而非 `7`、`6 初出茅庐` 变为 `1` 而非 `2`），违背“100% 无损重建与原 Bundle 运行时对象完全一致”的声明与验收要求。
- **修改与验收标准**：
  1. 在 `prevalidatedContentBundlePlugin` 中从原始 JSON 动态提取真实 `tier_group` 序列（如 `const realmTiers = rawObj.realms.realms.map((r) => r.tier_group).join('')`，重建为 `tier_group: +_rg[i]`），并在构建期或单测中校验重建对象与原始 `anping-demo.bundle.json` 全字段 `deepStrictEqual`（`TOTAL_DIFFS = 0`）；
  2. 复核 `build:pwa` 全量 `assets/*.{js,css}` gzip 仍严格 `< 150 KiB (153,600 B)`。

#### `M0-W3B-D-10` [P1 真机视口实测暴露 · 连续战斗卷轴竞态致战后生死确认框飞出 780px 视口 `10,913–11,847px`] `PureTextScrollStage` 程序化滚底与异步 `scroll` 事件竞态误触发 `.is-reviewing`，导致战后确认框完全滚出手机屏幕不可见
- **责任作者**：`mobile-architect`（[PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L53-L68)、[viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L720-L742)）
- **一手证据（两次独立运行 `test:viewport` 100% 复现）**：
  1. 独立执行 `wsl-pnpm.sh --filter @wuxia/mobile-web test:viewport`（`360×780@2x`）两次，原始 JSON 输出均捕获到战后确认按钮纵坐标严重偏离 `780px` 视口：
     - 第 1 次实测：`confirmLayout21 = { scrollWidth: 360, cancelTop: 10913, acceptTop: 10913, cancelHeight: 44, ... }`；
     - 第 2 次实测：`confirmLayout21 = { scrollWidth: 360, cancelTop: 11847, acceptTop: 11847, cancelHeight: 44, ... }`；
  2. **根因分析**：[PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L53-L68) 在 `useEffect` 内直接赋值 `el.scrollTop = el.scrollHeight` 后，Chromium 会异步派发原生 `scroll` 事件；当玩家连续点击 `[普攻]`（如间隔 `30ms`）令新一轮战报块在上一帧异步 `scroll` 事件到达前先撑高 `el.scrollHeight`（或底部抽屉展开缩窄 `el.clientHeight` 超 `48px`）时，`handleScroll` 算得 `distFromBottom > 48`，**将程序化滚底/内容增长误判为用户主动上滑并置 `isReviewing = true`**。此后 `if (hidden || isReviewing) return;` 永久停用自动滚底，导致整场决斗战报与战后「饶命/斩杀」确认框全部落于可视区下方 1 万余像素处，手机端玩家完全看不到确认框；
  3. **测试盲区**：[viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L734-L737) 仅断言横向坐标 `cancelLeft >= 0 && acceptRight <= 360` 与同行 `cancelTop === acceptTop`，遗漏了纵向可视区断言（`cancelTop >= 56 && cancelTop + cancelHeight <= 780`），因此放行了 `cancelTop = 11847`。
- **修改与验收标准**：
  1. 修复 `PureTextScrollStage.tsx`：记录程序化滚底标志与上一次 `scrollTop`（或使用 `useLayoutEffect` 同步滚底并忽略由程序化滚底 / `scrollHeight` 增大 / `clientHeight` 缩小引发的非用户上滑 `scroll` 事件），仅当用户真实向上滚动（`scrollTop` 主动减小且离底 `> 48px`）时才进入 `.is-reviewing`；同时在 `TwoStepConfirmPrompt` 变形为第二步或新关键抉择块到达且非回看态时保持稳固贴底；
  2. 在 `apps/mobile-web/tests/viewport-smoke.mjs` 中补齐纵向可视区硬断言：`confirmLayout21.cancelTop >= 56 && confirmLayout21.cancelTop + confirmLayout21.cancelHeight <= 780`（以及 `isReviewing === false`），确保连续快速战斗点击后战后确认框 100% 落于 `360×780` 可视区底部；
  3. 复跑 `vitest`（含手动上滑进入 `.is-reviewing` 与 `[回到当下]` 回归用例不退化）与 `test:viewport`（实测 `cancelTop` 稳定落于 `[56, 736]`）。

---

## 四、Wave 3B + Wave 4 领域侧 Round 2 签收结论

- **结论**：**`SIGN-OFF: CHANGES_REQUESTED`**（Round 1 `7/7 CLOSED`，Round 2 扫雷新发现 **`P0 = 0`，`P1 = 2`，`P2 = 0`**）。
- **放行前提**：待 `mobile-architect` 闭环 `M0-W3B-D-09`（`vite.config.ts` `tier_group` 100% 无损重建）与 `M0-W3B-D-10`（`PureTextScrollStage` 自动滚底竞态与 `viewport-smoke.mjs` 纵向可视区断言）并复跑 `build:pwa` + `test` + `test:viewport` 后，提交 `cr-domain` 执行快速 Round 3 终审签收。


---

# M0 Wave 3B + Wave 4（`20261227_m0_pwa_shell` + 全仓领域终审）最终签收报告（Round 3）

- **审查员**：`cr-domain`（领域还原、纯文字冒险体验、零图形与洁净室合规审查员 · `Gemini Neon XHigh`）
- **审查对象**：`mobile-architect` 完成 Round 2 两项 P1 修复后的 `apps/mobile-web/{vite.config.ts,src/ui/PureTextScrollStage.tsx,tests/viewport-smoke.mjs,tests/cr-round1-regressions.test.tsx}` 与双构建产物及全仓 M0 领域一致性终审
- **审查方式**：逐行审读全部 4 处改动文件 + 递归全字段对比插件重建对象与原始 `anping-demo.bundle.json` + 核查 `dist-pwa` / `dist-cap` 精确 `gzip -9` 与路径/编码卫生 + 经 `scripts/wsl-pnpm.sh` 独立复跑 `typecheck`、`lint`、`test`、**连续两次 `test:viewport`**、`check:cleanroom`、`check:zero-graphics`（严守只读纪律，未修改业务源码或 `workspace/`）。
- **评审结论**：**`SIGN-OFF: PASS`**
  - 问题统计：**`P0 = 0`，`P1 = 0`，`P2 = 0`**（Wave 3B Round 1 `7/7` + Round 2 `2/2` 合计 **`9 / 9` 全部验证 CLOSED**，Wave 2 / Wave 3A / Wave 3B / Wave 4 全线领域终审签收通过）。

---

## 一、Round 2 两项 P1 逐条核销证据

| 编号 | 原级别 | 一手核验源码与独立复跑实证 | Round 3 状态 |
|---|---|---|---|
| **`M0-W3B-D-09`** | **P1** | [vite.config.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/vite.config.ts#L53-L128) 已从原始 `anping-demo.bundle.json` 动态提取真实 50 字符 `realmTierGroups`（`11111122222233333333444444445555555566666677777888`）并在构建期对 `index`/`min_score`/`tier_group`/`damage_words` 阈值实施 fail-closed 校验；独立递归全字段 Diff 实测 **`TOTAL_DIFFS = 0`**（`49 返璞归真` 还原 `tier_group: 8`），`dist-pwa` 与 `dist-cap` JS 均含精确 50 字符串且 `leaks = []`；实测 `gzip -9` 首屏同步 **`146,072 B`（`142.65 KiB < 145 KiB`）**，全量 `assets/*.{js,css}` **`153,475 B`（`149.88 KiB < 150 KiB`）**，`dist-cap` 严格 `0 sw.js` | **CLOSED** |
| **`M0-W3B-D-10`** | **P1** | [PureTextScrollStage.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextScrollStage.tsx#L53-L162) 已改用 `useLayoutEffect` 同步滚底 + rAF 程序化保护标志 + `MutationObserver`/`ResizeObserver` 锚底，并精确区分真实用户上滑与程序化滚底/`scrollHeight` 增高/`clientHeight` 收缩，进入 `post_combat_choice` 或收到 `externalConfirmRequest` 时可靠贴底；[cr-round1-regressions.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/cr-round1-regressions.test.tsx#L694-L816) 补齐竞态与真上滑单测；[viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L708-L770) 补齐 Step 1 & Step 2 纵向可视区 `[56, 780]` 与 `!isReviewing` 硬断言；**连续两次独立实跑 `test:viewport` 像素级一致**：`triggerLayout21 = { top: 658, bottom: 702, isReviewing: false }`、`confirmLayout21 = { scrollWidth: 360, cancelTop: 650, acceptTop: 650, cancelLeft: 26..111, acceptLeft: 215..334, cancelHeight: 44, acceptHeight: 44, isReviewing: false, graphicCount: 0 }`、`consoleErrors: 0, pageExceptions: 0` | **CLOSED** |

---

## 二、Wave 3B + Wave 4 M0 领域侧最终全线验收清单

1. **自动化测试与门禁全绿（全仓 4 包合计 `71 / 71` 通过）**：
   - `@wuxia/content-schema`：`content:lint` `exit=0` + `10/10` 通过；
   - `@wuxia/engine`：`38/38` 通过（v8 `Lines 87.56% >= 85%`）；
   - `@wuxia/cli-runner`：`5/5` 通过 + `play:cli` 非交互冒烟 `exit=0` + CLI↔Web `WXM1` 双向无损互导实证通过；
   - `@wuxia/mobile-web`：`typecheck` 0 错、`lint` 0 错、`4/4` 文件 `18/18` 通过、`build:pwa`（全量 `assets` `149.88 KiB < 150 KiB`）与 `build:cap`（`0 sw.js`）全绿、连续两次 `test:viewport`（`360×780@2x` `17px`/`21px`）`VIEWPORT_SMOKE_OK`；
   - 合规守卫：`check:cleanroom`（87 文件 `0 violations`）、`check:zero-graphics`（5 清单 + 59 文件 `0 violations`）、30/30 文件 `BOM=False, CRLF=0`、0 账号/0 网络/0 业务内容 ID 硬编码。
2. **最终签收**：**`SIGN-OFF: PASS`**（`P0 = 0`，`P1 = 0`，`P2 = 0`），领域还原、纯文字冒险玩法闭环、洁净室与零图形维度正式准予不可变 `seal` `20261227_m0_pwa_shell` 并进入 Wave 4 `20261227_m0_cr_gate` 总控封板。


---

## 20261228_m0_ui_simplify 奥卡姆剃刀极简重构 CR（Round 1 · 视觉截图 + 领域玩法无损审计）

- **审查员**：`cr-domain`（领域还原、纯文字冒险体验、零图形与洁净室合规审查员 · `Gemini Neon XHigh`）
- **审查对象**：`/ws` 任务 `20261228_m0_ui_simplify`（`ux-simplifier`，`apps/mobile-web/**` 极简重构）
- **审查方式**：
  1. 亲自以高分辨率 `read_file` 逐张肉眼对比全部 11 张 `360×780@2x` 真实无头截图（`before-1-create.png`~`before-5-combat.png` vs `after-1-create.png`~`after-6-more.png`）；
  2. 全量逐行通读重构后的 `App.tsx`、`AppViewportShell.tsx`、`PureTextStatusHeader.tsx`、`ContextQuickTextRow.tsx`、`PureTextOverlaySheet.tsx`、`TextBlockView.tsx`、`CharacterCreateView.tsx`、`TwoStepConfirmPrompt.tsx`、`CyclingTextControl.tsx`、`PureTextScrollStage.tsx`、`tokens.css` 及 `viewport-smoke.mjs`；
  3. 经 `scripts/wsl-pnpm.sh` 独立复跑 `typecheck`、`lint`、`test`（`18/18`）、`test:viewport`、`check:cleanroom`、`check:zero-graphics`，并独立核算三套主题 WCAG 对比度与 `dist-pwa`/`dist-cap` `gzip -9` 体积（严守只读纪律，未修改任何源码）。
- **评审结论**：**`SIGN-OFF: CHANGES_REQUESTED`**
  - 问题统计：**`P0 = 0`，`P1 = 1`，`P2 = 2`**（视觉排印与奥卡姆剃刀瘦身成果非常出色，唯一 P1 为删除 `[环顾]` 入口导致默认熟路简景下复访场景无法再触发任何行内【意象词】的核心玩法死入口）。

---

### 一、Before vs After（`360×780`）肉眼视觉对比与基线达标项核验

1. **视觉极简与阅读书卷感显著跃升（肉眼实证 PASS）**：
   - `before-1-create.png` → `after-1-create.png`：清除了满屏 `【】──[]` 与说明墙，`踏入江湖` 主按钮稳落首屏 `bottom=490px <= 780px`；底部 `粘贴密令恢复` 与 `命数 20261228` 均为清晰 `--ink-link` 蓝色；同时彻底修复了此前隐藏的性别码错位 Bug（按 [state-utils.ts](file:///D:/projects/wuxia-mud/packages/engine/src/state-utils.ts#L125-L134) `0=男/1=女/2=无性`，重构前 `before-3-character.png` 错显 `陆沉（女 · 14岁）`，重构后 `after-3-character.png` 已正确显示 `陆沉 男 · 14岁 · 江湖初客` 且 `isSectCompatibleWithGender` 完全对齐）。
   - `before-2-explore.png` → `after-2-explore.png`：顶栏瘦身为 `46px` 单行（左 `安平镇西街`，右 `气血 100/100`，开局无内力不漏 `内0/0`）；正文剔除重复 `此处人物 / 去向` 列表，行内 `老水井` 改为干净单实线下划线；底栏统一为温润色块情境区（`人物 [周教头]` + `去向 [悦来客栈] [北郊林道]`）与 4 项极简纯字底导航（`江湖 · 武学 · 行囊 · 更多`），彻底消除“不知道点上面还是点下面”的分裂感。
   - `before-3-character.png` / `before-4-skills.png` / `before-5-combat.png` / `after-6-more.png`：未解锁/为 0 机制（`内0/0`、`加力0`、5 空槽位、8 空披挂、空信物/暂存、十格刻度、短令栏、50 阶全表）均实现优雅渐进式呈现；`after-5-combat.png` 第 2 拍展示敌人反击击中文案时底部状态带仍锁定 `己 血100/100`（肉眼实证四拍防剧透有效），底栏仅留 `普攻 / 逃跑` 双键；`after-3-character.png` 根骨卡末行已拆成两行零孤字、`五十阶名录` 与 `after-6-more.png` 底部 `进阶规则与极客选项` 均恢复清晰链接蓝。
2. **核心玩法路径（除下方 P1 外）与全量工程门禁核验（PASS）**：
   - 逐项核查解锁内功/法力（`maxfp>0` / `maxmp>0` 顶栏与战中 `吸气`/`加力`/`法点` 及 `调息` 抽屉渐进显现）、受伤（顶栏 `· 伤` 与 `疗伤` 入口）、行囊穿戴/禁售 `随身信物`/`满包暂存`+`取回`、拥挤房间（`takeInlineBudget` 溢出自动折为 `更多(N)` 且 `>4` 人按师长/行商/街坊/劲敌分组）、50 阶名录、14 列纯全角舆图、离线闭关、多槽覆写二次确认、`WXM1` 密令恢复，全部链路完整可达；
   - 三主题 WCAG 对比度独立复算全部达 AA `>= 4.5:1`（最弱的 `--ink-dim` on `--bg-chip`：`paper 4.95:1`、`night 5.04:1`、`terminal 4.74:1`）；
   - 独立复跑全部门禁 `exit=0`：`typecheck` 0 错、`lint` 0 错、`test` `4/4` 文件 `18/18` 通过、`test:viewport` `VIEWPORT_SMOKE_OK`（`headerHeight=46, minBtnHeight=44, dialogue21.stageHeight=734, confirmLayout21.cancelTop=acceptTop=629 ∈ [56, 780], graphicCount=0, consoleErrors=0`）、`check:cleanroom`（`0/87`）、`check:zero-graphics`（`0/(5+59)`）、`dist-pwa` `all_assets_gz9 = 151,266 B (147.72 KiB < 150 KiB)`、`dist-cap` 严格 `0 sw.js`、30/30 文件 `0 BOM, 0 CRLF, 0 网络/账号, 0 业务 ID 硬编码`。

---

### 二、问题清单（P1 阻塞与 P2 建议）

#### `M0-UX-D-01` [P1 玩法死入口 · 默认熟路简景复访无法再交互任何行内【意象词】] 极简重构移除 `[环顾]` (`LOOK`) 入口，致复访已探场景后永久丢失 `老水井` / `斑驳木箱` / `旧酒旗` 等行内奇物交互
- **责任作者**：`ux-simplifier`（[TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L48-L108) & [L218-L243](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L218-L243)、[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L773-L860)）
- **一手证据**：
  1. 扫描 `apps/mobile-web/src/**` 全部源码，仅余 `ContextQuickTextRow.tsx:126` 隐藏命令栏占位符提到 `环顾`，**全 UI 已不存在任何派发 `{ type: 'LOOK' }` 的可点击入口**；
  2. 在默认配置（`briefMode = 'first_full_revisit_brief'` 熟路简景、`showCmdInput = false` 隐藏短令栏）下，按 [formatter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/formatter.ts#L138-L145) 与 [maps.yaml](file:///D:/projects/wuxia-mud/content/packs/anping_demo/maps.yaml#L24-L82)，玩家复访任何节点（如从 `悦来客栈` 或 `北郊林道` 折返 `安平镇西街`）时，引擎仅输出纯文本 `brief_desc`（`青石街口立着老井，东接悦来客栈，北通出镇林道。`），**不含可点 `老水井` / `旧酒旗` / `斑驳木箱` / `界石残碑` 词条**；
  3. 与此同时，[TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L220-L222) 按 `M0-W3B-D-07` 禁用了历史 `room_header` 的交互（避免跨房误点）。因此当玩家出镇练功/打架后口渴返回 `安平镇西街` 时，**既无法点击旧记录里的 `老水井`，也无任何按钮触发 `LOOK` 展开详景，完全无法在 Demo 唯一可重复水源补水**（若初访客栈错过 `斑驳木箱`/`旧酒旗` 折返后亦彻底失联），除非翻进 `更多 → 进阶规则与极客选项` 修改全局走图模式或开启极客短令栏。
  4. **关联空块边界**：若未来（M1/M2）某节点未填 `brief_desc`，复访该节点时 `declutterRoomHeaderSpans` 剔除标题与 `· 见：...` 后 `bodySpans` 为空且 `!isStaleRoomHeader` 隐去了 `roomTitle`，会渲染出空 `room_header` 空白块。
- **奥卡姆剃刀式修复建议与验收标准（零污染首访极简画面）**：
  1. 在 `TextBlockView.tsx` 识别**当前最新 `room_header` 是否为复访简景**（即 `rawSpans` 含 `· 见：...` 标记）：仅在最新复访简景且非战斗/非对话态时，于简景句末附一枚轻量纯文字链接 **`环顾`**（经 `TextSpanButton` 享 `22px` Voronoi 触控命中，派发 `{ type: 'LOOK' }`）；首访详景画面（`after-2-explore.png`）**零额外元素**，复访时一眼轻触 `环顾` 即重展详景与 `老水井`/`斑驳木箱` 等全部行内意象词；
  2. 当 `bodySpans.length === 0 && roomTitle` 时保底输出 `roomTitle`（或 `回到${roomTitle}。`），防止无 `brief_desc` 节点渲染空块；
  3. 补充自动化单测：验证在默认 `briefMode` 下由 `安平镇西街` → `悦来客栈` → `← 安平镇西街` 后，点击复访简景的 `环顾` 可重展详景并点击 `老水井` 将 `water` 补至 `maxWater`。

#### 非阻塞 P2 优化建议（2 项）
- **`M0-UX-D-02` [P2] 战中规则模式（`均衡` vs `经典`）动作成本轻量提示**：[ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L220-L388) 去除了战斗按钮上的 `耗合`/`·限1`/`·免` 后缀后非常干净，但玩家在 `更多 → 进阶规则` 切换 `均衡 / 经典` 时，战中 `吸气`（均衡态耗回合、经典态免费）与 `丹药` 抽屉（均衡态每回合限 1 次）无任何文案提示。建议保持主按钮清爽，仅在 `丹药`/`临阵调招` 抽屉标题右侧以 `.dim-sm` 轻量附注（如 `每合限一` / `不耗回合`）及 `吸气` 按钮 `title` 传达规则差异。
- **`M0-UX-D-03` [P2] `人物` 首卡排版微对齐**：`after-3-character.png` 首卡第 2 行 `武艺境界 不堪一击 下一阶：毫不足虑` 三段略紧凑，且 `五十阶名录` 单独折落第 3 行左端；可在 `下一阶` 前加轻间隔点 `·` 并将 `五十阶名录` 置右对齐，与首行 `陆沉 ... / 辰时` 左右呼应并进一步收紧卡片高度。

---

### 三、`20261228_m0_ui_simplify` 领域与视觉侧 Round 1 签收结论

- **结论**：**`SIGN-OFF: CHANGES_REQUESTED`**（`P0 = 0`，`P1 = 1`，`P2 = 2`）。
- **放行前提**：待 `ux-simplifier` 闭环 `M0-UX-D-01`（复访简景 `环顾` 重展详景与行内意象词 + 单测回归，保持首访极简零增员及 `dist-pwa` `gzip -9 < 150 KiB`）后，提交 `cr-domain` 执行快速 Round 2 复核签收。

---

### 四、`20261228_m0_ui_simplify` Round 2 独立复核与最终签收（PASS）

> **复核时间**：2026-12-28 | **复核人**：`cr-domain`（领域玩法、数值与纯文字视觉审查员）
> **复核对象**：`ux-simplifier` 提交的 Round 1 修复（对应 `#155`）

#### 1. Round 1 全部议题逐项核验（5/5 CLOSED）

| 编号 | 级别 | 原始缺陷 | Round 2 一手核验证据 | 状态 |
|---|---|---|---|---|
| `M0-UX-D-01` / `M0-UX-E-01` | **P1** | 复访熟路简景丢弃所有 `LOOK` 入口，无法再触发 `老水井`/`斑驳木箱`/`旧酒旗`/`界石残碑`，且无 `brief_desc` 节点渲染空块 | 逐行审阅 [TextBlockView.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/TextBlockView.tsx#L46-L133)：`declutterRoomHeaderSpans` 精准识别 `· 见：` 复访简景，仅在 `isBriefRevisit && appendRevisitLookLink` 时于简景句末附轻量行内 `inspect_link` **`环顾`**（派发 `{ type: 'LOOK', expand: 'all' }`，享 `22px` Voronoi 触控），首访详景与底栏**零增员**；无 `brief_desc` 节点保底渲染 `行至${roomTitle}。`。[storage-and-shell.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L202-L287) 新增端到端回归（`安平镇西街 -> 悦来客栈 -> 返街 -> 环顾 -> 老水井` 补满水 + 模拟无 `brief_desc` 节点 `荒村古渡`）；[viewport-smoke.mjs](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/viewport-smoke.mjs#L494-L510) 在真实 `360×780` Headless Chrome 中复验复访 `环顾` 后 `老水井` 恢复可点。 | **CLOSED** |
| `M0-UX-D-02` | P2 | 战中 `balanced` vs `classic_free` 动作成本缺少轻量提示 | 逐行审阅 [ContextQuickTextRow.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L251-L285) 与 [L362-L376](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/ContextQuickTextRow.tsx#L362-L376)：主按钮保持清爽零后缀，`丹药` 抽屉标题右侧按规则附注 `每合限一 · 不耗回合` / `不耗回合`，`临阵调招` 附注 `不耗回合`，`吸气` 按钮通过 `title` 提示 `吸气回血（耗一回合）` / `吸气回血（不耗回合）`。 | **CLOSED** |
| `M0-UX-D-03` | P2 | `人物` 首卡第 2 行境界排版紧凑、`五十阶名录` 折落第 3 行 | 人工高分辨率目视复查刷新后的 `after-3-character.png`：第 2 行左端 `境界 不堪一击 · 下一阶 毫不足虑`、右端蓝色 `五十阶名录` 单行左右呼应，与第 1 行 `陆沉 男 · 14岁 · 江湖初客 / 辰时` 对齐工整。 | **CLOSED** |
| `M0-UX-E-02` | P2 | 危险操作 `舍弃` / `覆写` 红色语义被通用按钮样式覆盖 | 核查 [tokens.css](file:///D:/projects/wuxia-mud/apps/mobile-web/src/styles/tokens.css#L337)：显式声明 `.overlay-inline-btn.span-damage, .chrome-action-btn.span-damage { color: var(--ink-damage); }`，危险操作恢复朱红强调。 | **CLOSED** |
| `M0-UX-E-03` | P2 | 无内功时 `武学` 页仍展示不可用修炼/疗伤按钮组 | 核查 [PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L403-L421) 与 [L524-L542](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L524-L542)：`修炼与离线挂机` 块由 `hasForceSkill` 门控隐藏，受伤且零武学时给予清晰就医/丹药引导；并在 [storage-and-shell.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/storage-and-shell.test.tsx#L202-L234) 覆盖回归测试。 | **CLOSED** |

#### 2. 独立全量命令与产物门禁实测（WSL Node `v22.22.3` + `scripts/wsl-pnpm.sh`）

- **`typecheck`**：`tsc --noEmit` 退出码 `0`（0 errors）。
- **`lint`**：`eslint --no-error-on-unmatched-pattern src tests` 退出码 `0`（0 errors / 0 warnings）。
- **`vitest run`**：`4/4` 测试文件、`19/19` 用例全绿（`voronoi-and-scroll` 4、`controls-and-combat` 3、`cr-round1-regressions` 7、`storage-and-shell` 5）。
- **`test:viewport`（真实 `360×780@2x` Headless Chrome）**：`VIEWPORT_SMOKE_OK`，`consoleErrors: 0`、`pageExceptions: 0`、`graphicCount: 0`；探索态 `stageHeight: 581` / `headerHeight: 46` / `quickHeight: 44` / `tabHeight: 46` / `tabCount: 4` / `entitySingleRow: true` / `quickSingleRow: true` / `tabSingleRow: true` / `hasZeroFpNoise: false` / `hasDuplicateScrollExitList: false`；`21px` 大字号下舆图 `gridWidth: 210`、`gridOverflow: false`、`confirmLayout21` `cancelTop = acceptTop = 629`（`isReviewing: false`），且复访 `环顾 -> 老水井` 全程通过。
- **体积与构建隔离**：`dist-pwa` 全资产 `gzip -9 = 151,563 B`（**`148.01 KiB < 150 KiB`**，含 `registerSW.js` / `sw.js` / `workbox-*.js`）；`dist-cap` 同为 `151,563 B` 且含 **`0` 个 Service Worker 文件**。
- **零泄密与零图形守卫**：`check:cleanroom` 扫描 `87` 文件 **`0 violations`**；`check:zero-graphics` 审计 `5` manifest + `59` 源码/内容文件 **`0 violations`**。
- **文件卫生**：`apps/mobile-web` 全部 `30/30` 源码/测试文件 `0 BOM`、`0 CRLF`。

#### 3. 最终签收结论

- **结论**：**`SIGN-OFF: PASS`**（`P0 = 0`，`P1 = 0`，`P2 = 0`）。
- 极简纯文字重构在显著提升移动端阅读呼吸感与一屏留白的同时，完整保留了江湖探索（含复访 `环顾` 意象词）、50 阶武艺、门派拜师、回合战局与移动端可及性，可交由 `@coordinator` 与 `cr-engineering` 汇合封板 `20261228_m0_ui_simplify`。
