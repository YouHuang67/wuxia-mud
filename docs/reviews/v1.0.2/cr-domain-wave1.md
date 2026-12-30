# v1.0.2 Wave 1 独立领域 / 武侠原味 / 玩家体验审查报告

- **审查角色**：`cr-domain-v2`（独立领域 / 武侠原味 / 玩家体验 / 文档与截图 CR）
- **审查对象**：Wave 1（`/ws` 任务 `20261230_v102_engine_content_hint_exp`，`rev=3 -> rev=5`，分支 `feat/v1.0.2-ux-first-principles`）
- **参考证据**：
  - 用户真机实拍截图 `media_1798611149261_3ebe3b34.jpg`
  - 全量 `git diff`：`packages/engine/src/{clock,queries,protocol-types,index}.ts`、`packages/engine/tests/v102-live-idle-hint-exp.test.ts`、`content/packs/anping_town/dialogues.yaml`
  - 对照核验源码：`packages/engine/src/{formulas,cultivation,stats,state-types}.ts`、`apps/mobile-web/src/store/gameStore.ts`、`content/core/balance.yaml`、`content/packs/anping_demo/dialogues.yaml`、`content/packs/anping_town/npcs.yaml`
  - 编译产物核验：`packages/content-schema/dist/{wuxia-world,anping-demo}.bundle.json`
- **Round 1 结论**：`REQUEST CHANGES`（`P0 = 0`，`P1 = 1`，`P2 = 3`）
- **Round 2 最终结论**：**`SIGN-OFF: PASS`**（`P0 = 0`，`P1 = 0`，`P2 = 1`［仅 Wave 2 前端交接护栏 `[V102-W1-D2-03]`，其余 1 项 P1 + 2 项 P2 已全部闭环并实测通过］）

---

## 一、核心核查维度结论总览

| 核查维度 | 结论 | 关键一手事实 |
| --- | --- | --- |
| 1. 原版英雄坛数值体系保真与周教头破冰台词 | **PASS** | `formulas.ts:99-102` `computeExpGateForSkillLevel`（`floor(lv^3 / 10)`）零改动；周教头 `claim_starter_gear` 新增 `+50` 实战经验由 `flag_got_wuguan_starter` 严格幂等保护；台词纯正武侠、大白话点破「实战经验定上限、潜能用来学」，0 魔法、0 黑话、0 Emoji。 |
| 2. 玩家心智与假提示根治（`evaluateTeachableSkill` / `selectNextStepHint`） | **PASS（Round 2 闭环）** | 假提示「上方全灰、下方喊可学武升级」已根治；`basic_sword >= 5` 命中周教头清风剑法引导精准；Round 2 新增 `hasMarkCooldownEffect()`、`all` 递归 `cooldown_ready` 识别及 `alignment === 'evil' && killable !== false && !is_boss` 敌对门控，原始 3 组误导复现全部消失。 |
| 3. 只读挂机双资源预览 `previewPendingIdle` | **PASS** | 纯只读（0 状态变更、0 RNG、0 墙钟调用），与 `gameStore.ts:836-979` `settleWallIdleOnState` 及 `clock.ts:349-486` `resolveWallIdleInPlace` 共享 `Math.floor((safeNowMs - safeLastMs) / 1000)` 与 `computeIdleTick` mod-3600 定点算术；覆盖战斗暂停、时间回拨（`maxSeenWallMs` / `now <= last` / 负值 / `NaN`）、`offline_cap_sec`（含 8h 上限 `28800` 与 `0` 不限时）、`carry` 进位、`maxRates` 及旧版 `offlineSession`；点击 `LEARN_SKILL` 前 `settleWallIdleOnState` 因 `tick.hasAnyGain === true` 立即入账，`liveOverrides` 点亮当秒可学不反悔。 |
| 4. 改动范围、卫生与独立实跑门禁 | **PASS** | `apps/mobile-web/{src,tests}`、`content/core/**`、`content/packs/anping_demo/**`、`package.json` 全部零改动；`anping-demo` `contentHash = 9a356704a90a3ed8...` 零污染；全部改动文件均为 UTF-8 无 BOM + LF + 0 Emoji；独立实跑 `@wuxia/engine test`（`14 files / 105 passed`）与 `check:cleanroom`（`141 files, 0 violations`）全绿。 |

---

## 二、分级问题清单（P0 / P1 / P2）

### P0（无）
无 P0 阻塞问题。

### P1（1 项，须修复后放行 Wave 1）

#### `[V102-W1-D1-01]` `findNearbyExpSources()` 将一次性领赏 / 试炼交差 / 宗师托付玄岳碑误标为「做杂活」，导致安平镇与六大门派出现事实误导与武侠出戏

- **位置**：`packages/engine/src/queries.ts:1889-1908`、`packages/engine/src/queries.ts:2035-2038`
- **根因**：
  - `findAvailableExpDialogueChoice()`（`queries.ts:1821`）已正确用 `choice.effects?.some((e) => e.type === 'mark_cooldown')` 区分一次性奖励与可重复日常，并用 `交谈「${choice.label}」` 如实陈述选项。
  - 但 `findNearbyExpSources()`（`queries.ts:1889-1908`）在 4 跳 BFS 中扫描附近 NPC 入口选项时，**未校验 `mark_cooldown`**，只要选项条件满足且含 `add_stat(exp)`、无 `remove_item` 就收入 `readyChore`；随后在 `queries.ts:2035-2038` 一律硬拼接为 `去${node.name}找${npc.name}${label.includes('义工') ? '做义工' : '做杂活'}`。
  - 全量扫描 `wuxia-world.bundle.json`（44 节点 / 59 对话）确认：除 5 条真正的日常义工/打工/抄书（均带 `mark_cooldown`）外，另有 **16 条一次性悬赏/试炼/玄岳碑/新手赐剑对话** 满足该条件，会直接抢占处于冷却期的王阿婆成为 `readyChore`。
- **一手实测复现**（使用 `wuxia-world.bundle.json` 直跑 `selectNextStepHint(state, reg)`）：
  1. **安平镇新手高频场景**（`anping_wuguan` 周教头处全技能 5 级、`exp = 10 < 12`、刚帮王阿婆干过一次活触发 `cd_anping_chores` 120s 冷却、已击败 `疤面恶徒` 但尚未去县衙领赏）：
     - 实测返回：`提示：实战经验不足（当前 10，下级需 12）：可去安平县衙找陈捕头做杂活、去北郊林道除恶，或等待自动增长`
     - 玩家按提示跑 4 步到安平县衙，陈捕头并无任何杂活可做（实为除暴悬赏领赏）。
  2. **六大门派全线场景（1 跳内直击掌门/长老）**：
     - 寒梅雪庭（持 `寒梅玉简`）实测返回：`提示：实战经验不足（当前 10，下级需 12）：可去凌雪剑殿找白沉霜做杂活、去北郊林道除恶，或等待自动增长`
     - 玄真前庭（切磋胜玄微真人未领碑）实测返回：`提示：实战经验不足（当前 10，下级需 12）：可去两仪正殿找玄微真人做杂活，或等待自动增长`
     - 同理波及 `八卦正堂·严紫电`、`赤莲大殿·余沧澜`、`芳华雅阁·李清漪`、`玄影密殿·谢无影`、`镇远演武场·韩千刃`、`赤莲广场·赤莲堂主`、`流霞花亭·苏晚词`、`听潮石崖·沈墨衣`、`五指山卡·南疆义士`、`安平武馆·周教头`。
- **修复建议（最小必要改动，零硬编码、零内容/Schema 变更）**：
  - 在 `findNearbyExpSources()`（`queries.ts:1893-1906`）中严格区分可重复日常（`const isRepeatableChore = Boolean(choice.effects?.some((e) => e.type === 'mark_cooldown'));`）：
    - **方案 A（最简奥卡姆剃刀）**：`chore` 仅匹配 `isRepeatableChore === true`（精准命中王阿婆日常义工、钓叟老沈日常打工、顾先生代抄课本 3 类真实杂活/义工；动词可细化为 `label.includes('义工') ? '做义工' : label.includes('打工') ? '打工' : '做杂活'`），彻底杜绝把掌门授碑、捕头领赏、教头赐剑错叫「做杂活」。
    - **方案 B（更贴心可选）**：若同时希望引导附近已解锁的一次性领赏/交差，将 `nearbyReward` 与 `nearbyChore` 分开字段返回，一次性奖励用准确表述（如 `去${node.name}找${npc.name}交谈领赏/领受指点` 或直接引用精简选项名），绝不复用「做杂活」。
  - 在 `packages/engine/tests/v102-live-idle-hint-exp.test.ts` 补 1 条回归断言：覆盖「王阿婆冷却中 + 已败疤面恶徒」及至少 1 处六大门派节点（如 `hanmei_garden` 持玉简），断言 `selectNextStepHint()` 绝不输出 `找陈捕头做杂活` / `找白沉霜做杂活`。

---

### P2（3 项，不阻塞 Wave 1，建议顺手优化或由 Wave 2 承接）

#### `[V102-W1-D2-01]` `isChoreEnableConditionEligible()` 未展开复合 `all` 内的 `cooldown_ready`
- **位置**：`packages/engine/src/queries.ts:1833-1841`
- **说明**：`安平书院` 顾先生 `copy_books_job` 的 `enable_condition` 为 `{ all: [{ type: 'skill', skill_id: 'skill_literacy', op: '>=', value: 5 }, { type: 'cooldown_ready', key: 'cd_anping_copy_book' }] }`。当玩家读书识字已达 5 级且刚抄完书进入冷却时，当前实现仅检查顶层 `'type' in cond && cond.type === 'cooldown_ready'`，会将其判为 `'blocked'` 而非 `'cooldown'`。建议顺手支持 `all` 子句中「其余条件均满足、仅 `cooldown_ready` 未就绪」返回 `'cooldown'`。

#### `[V102-W1-D2-02]` `findNearbyExpSources()` 敌对筛选未排除终局不可击杀 Boss 与中立/正派试炼对象
- **位置**：`packages/engine/src/queries.ts:1910-1917`、`2039-2041`
- **说明**：当前仅判断 `(npc.role_tag === 'hostile' || npc.alignment === 'evil') && exp_reward > 0 && threatLevel === 'normal'`，并统一拼接为 `去${node.name}除恶`。在后期解锁 `归墟古坛`（`明心禅师` 正派 / `黑衣剑尊` 中立，`killable: false`）或 `雪崖剑碑`（`守碑雪豹` 中立）且邻近恶徒已击杀时，可能输出 `去归墟古坛除恶` / `去雪崖剑碑除恶`。建议补充 `npc.killable !== false && !npc.is_boss`（或仅对 `alignment === 'evil'` 使用「除恶」，中立异兽用「历练」）。

#### `[V102-W1-D2-03]` Wave 2 前端交接护栏：`NpcTextVM.blockedByExpMinReq` 的部分受阻语义
- **位置**：`packages/engine/src/queries.ts:712-721`
- **说明**：若玩家主修剑法（如把 `基本剑法/基本内功/基本轻功/基本招架` 学到 5 级卡在 `exp >= 12`），但从未学过 `基本刀法/基本棍法/基本鞭法`（仍为 0 级，`canLearn === true`），此时 `selectNpcTextSheet()` 返回的 `blockedByExpMinReq` 仍为 `12`，同时 `teachableSkills.some(s => s.canLearn)` 为 `true`。Wave 2 渲染师父抽屉顶部「全部武功卡实战经验」提示条时，须结合 `!vm.teachableSkills.some(s => s.canLearn) && vm.blockedByExpMinReq !== null`（或区分「部分武功受限」文案），避免与下方仍亮着的 0 级武功按钮产生新矛盾。

---

## 三、逐项细节核验记录

### 3.1 原版数值与周教头破冰台词
- `packages/engine/src/formulas.ts:99-102`：`computeExpGateForSkillLevel(lv) = Math.floor((lv ** 3) / 10)` 未作任何改动（`lv 5 -> 12`，`lv 8 -> 51`，`lv 10 -> 100`）。
- `content/packs/anping_town/dialogues.yaml:169-180, 229-237`：
  - `claim_starter_gear` 新增 `{ type: add_stat, key: exp, delta: 50 }`，由 `visibility_condition: not: { flag_got_wuguan_starter: true }` + `set_flag: true` 保证严格幂等。
  - 新手领剑后持 `50` 经验，按原版公式可直接学至 8 级（`lv 7 -> 34 <= 50`，`lv 8 -> 51` 仅差 1 点），中途基本剑法到 5 级解锁周教头清风剑法再得 `+50` 经验直达 `100`（平滑越过 10 级），既根除开局 5 级硬墙，又不破坏 `Gate-M4/M5/M6` 全流程数值平衡。
  - 新增台词：「周教头自兵器架取下一柄青钢长剑，又递来一枚刻着「习武修身」的枣木腰牌，顺手喂了几招基本功架，让你平添五十点实战经验。」「切记，实战经验决定武功能学到几级，潜能用来学招；平时自动增长、去小院帮王阿婆做义工或去北郊除恶，都能长实战经验。」——用「喂了几招基本功架」自然承接 50 实战经验，并用一句无术语大白话讲清经验与潜能分工及三大获取途径，武侠感与易懂度兼得。

### 3.2 `evaluateTeachableSkill()` 与 `liveOverrides`
- `packages/engine/src/queries.ts:529-651`：
  - `applyLiveResourceOverrides` 对非有限值（`NaN`/`Infinity`）回退至原值，对小数向下取整（`Math.floor`），对负数归零（`Math.max(0, ...)`），绝不因浮点提前解锁 `expReq`，且零修改原 `GameState`。
  - 6 类阻断枚举（`condition` / `max_level` / `max_learned_skills` / `potential` / `exp` / `gold`）完整对齐 `cultivation.ts:122-240` `learnSkillInPlace`，且知识类技能（`slot_category === 'knowledge'`）正确豁免实战经验门；将 `max_level` / `max_learned_skills` 置于 `potential`/`exp` 之前展示，玩家体验优于先报潜能不足。
  - `selectNpcTextSheet` 与 `selectNextStepHint` 均调用同一 `evaluateTeachableSkill(effectiveState, ts, reg)`，在「在场师父无任何可学武功」时彻底消灭假提示；当 `basic_sword >= 5` 且未领清风剑法时，优先命中 `提示：「基本剑法」已达 5 级，点「周教头」交谈可领清风剑法与实战经验`，贴合截图核心痛点。

### 3.3 `previewPendingIdle()` 零漂移对账
- `packages/engine/src/clock.ts:276-332` 与 `apps/mobile-web/src/store/gameStore.ts:836-979` 逐行核对一致：
  - `activeCombat !== null`：两者均返回 0 增益。
  - `state.offlineSession !== null`：两者均调用 `resolveLegacyOfflineSessionSec(state, safeNowMs) ?? 0` + `carry = [0, 0, 0]` + 无 `maxRates`。
  - 时间回拨与异常入参：`!Number.isFinite(nowMs)`、缺失或非法 `lastWallClockMs`、`safeNowMs < Math.floor(maxSeenWallMs)`、`safeNowMs <= safeLastMs`、亚秒差 `rawSec <= 0` 全部安全返回 0 增益并仍输出有效时薪速率。
  - 结算算术：统一复用 `computeIdleTick(state, reg, rawSec, options?.carry, options?.maxRates)`，覆盖 `paceMode`、心法倍速、8h 封顶（如 mock bundle `28800s`）或 `0` 不限时、mod-3600 `carry` 进位；且 `gameStore.ts:941` 在 `tick.hasAnyGain` 为真时于命令执行前自动入账，保证前端每秒只读预览点亮学武按钮后，玩家立刻点击 `LEARN_SKILL` 必然成功。

### 3.4 独立实跑与卫生核验结果
- **范围纯净度**：`git diff --name-status HEAD` 仅修改 `content/packs/anping_town/dialogues.yaml`、`packages/engine/src/{clock,protocol-types,queries}.ts`、`workspace/BOARD.md`，新增 `packages/engine/tests/v102-live-idle-hint-exp.test.ts`、`workspace/tasks/active/20261230_v102_engine_content_hint_exp.json` 及本审查目录文档；`apps/mobile-web/{src,tests}`、`content/core/**`、`content/packs/anping_demo/**`、`package.json` 零改动。
- **文本卫生**：实检 6 个 Wave 1 目标源码/内容/测试文件，全部满足 UTF-8 无 BOM、`crlf = False`（LF）、0 Emoji。
- **包哈希核验**：`anping-demo.bundle.json` `contentHash = 9a356704a90a3ed8988cb0eeeb31a0579fde4d2521ef63366c52f83e7340320b`（零污染）；`wuxia-world.bundle.json` `contentHash = 30af1b7aafee0153970c26d61059a9094e1997d565dfa9c3a53f7cdc71c62d21`（已含周教头 `+50` 经验更新）。
- **WSL 实跑门禁**：
  - `wsl-pnpm.sh --filter @wuxia/engine test`（注：包实际名为 `@wuxia/engine`）：`14 passed (14)`，`105 passed (105)`（含 `tests/v102-live-idle-hint-exp.test.ts` 5/5），exit 0。
  - `wsl-pnpm.sh check:cleanroom`：`[CLEANROOM-OK] Scanned 141 file(s) under [packages, apps, content], 0 violations.`，exit 0。

---

## 四、Round 2 复核记录与最终签字（`rev=5`，`SIGN-OFF: PASS`）

1. **逐项闭环核验（`packages/engine/src/queries.ts:1833-1952, 2060-2078` 与 `packages/engine/tests/v102-live-idle-hint-exp.test.ts:454-644`）**：
   - **`[V102-W1-D1-01]`（P1 -> 已闭环）**：新增 `hasMarkCooldownEffect()`（含 `random_branch` 递归），`findNearbyExpSources()` 仅将含 `mark_cooldown` 的真实可重复日常归入 `chore`，并按文案准确映射动词（`义工 -> 做义工`、`打工 -> 打工`、`抄 -> 代抄书卷`、其余 -> `做杂活`）。
   - **`[V102-W1-D2-01]`（P2 -> 已闭环）**：`isChoreEnableConditionEligible()` 已支持递归展开 `{ all: [...] }`，覆盖顾先生 `copy_books_job` 在 `skill_literacy >= 5` 且冷却中的正确回落，同时在技能未达标时保持 `'blocked'`。
   - **`[V102-W1-D2-02]`（P2 -> 已闭环）**：敌对筛选收紧为 `npc.alignment === 'evil' && npc.killable !== false && !npc.is_boss && exp_reward > 0 && threatLevel === 'normal'`，排除不可击杀终局 Boss 及中立/正派对象误标「除恶」。
   - **`[V102-W1-D2-03]`（P2 保留为 Wave 2 前端交接护栏）**：Wave 2 渲染师父抽屉「全部受限」横幅时结合 `!vm.teachableSkills.some(s => s.canLearn) && vm.blockedByExpMinReq !== null`。
2. **原始失败场景一手重测结果（直跑 `wuxia-world.bundle.json`）**：
   - 安平武馆（王阿婆 120s 冷却 + 已败疤面恶徒未领赏）：`提示：实战经验不足（当前 10，下级需 12）：可去南郊清塘找钓叟老沈打工、去北郊林道除恶，或等待自动增长`（原误导「找陈捕头做杂活」已消除）。
   - 寒梅雪庭（持 `寒梅玉简`）：`提示：实战经验不足（当前 10，下级需 12）：可去北郊林道除恶，或等待自动增长`（原误导「找白沉霜做杂活」已消除）。
   - 玄真前庭（已胜玄微真人未领碑）：`提示：实战经验不足（当前 10，下级需 12）：可去南郊清塘找钓叟老沈打工，或等待自动增长`（原误导「找玄微真人做杂活」已消除）。
3. **Round 2 范围、卫生与 WSL 门禁实跑**：
   - `git status --porcelain` 确认改动仅增补 `packages/engine/src/queries.ts` 与 `packages/engine/tests/v102-live-idle-hint-exp.test.ts`，零越界；均满足 UTF-8 无 BOM + LF + 0 Emoji。
   - `wsl-pnpm.sh --filter @wuxia/engine test`：`14 passed (14)`，`106 passed (106)`（含 `v102-live-idle-hint-exp.test.ts` 6/6），exit 0。
   - `wsl-pnpm.sh check:cleanroom`：`[CLEANROOM-OK] Scanned 141 file(s) under [packages, apps, content], 0 violations.`，exit 0。
4. **最终签字**：**`SIGN-OFF: PASS`**（Wave 1 准予放行，可进入 Wave 2 前端对接）。
