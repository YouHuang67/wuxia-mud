# `wuxia-mud` `v1.1.0` Wave 2.5（引擎 + 内容 + 纯等价瘦身）独立对抗式交叉 CR 报告（Round 1 · CR #3）

- **审查员**：`pm-checker`（独立对抗式边界漏洞深挖与测试真实性审计员，`Gemini Carbon (High)`）
- **审查对象**：`#886`（`engine-content-v110-dev` 在 `packages/engine/{src,tests}/**`、`content/packs/{anping_town,pack2_sects,pack3_jianghu_finale}/**`、`packages/content-schema/dist/wuxia-world.bundle.json` 的全部改动）及 `anping-demo.bundle.json` 冻结基线
- **对照基线**：`#868`（10 项引擎深度真 BUG）、`#869`（9 项可执行内容真 BUG + `P2-1` 明示冻结跳过）、`#873` 任务简报、跨模块前端契约（`apps/mobile-web/src/**`）
- **隔离与卫生核验**：审查全程严格只读业务源码/测试、未执行任何 workspace `pnpm build` 命令；一手扫描全部 76 个引擎/内容受检文件确认 `BOM = 0`、`CRLF = 0`、源码 `TS any = 0`、源码 `Emoji = 0`、禁词（`心法/周天/内需/免耗潜能/停手`）`= 0`；`anping-demo.bundle.json` SHA-256 = `bbe50409ecedd22a8b3374c32732b2bcd81912ed871b691e52cb15b646038cb6`（`git diff = 0`，100% 字节冻结）。
- **本轮结论**：**`FAIL (MINOR CHANGES REQUESTED)`（`P0 = 0`、`P1 = 1`、`P2 = 2`；19 文件 `-22,799 B` 瘦身纯等价性与 `:neg` 跨模块状态键一致性全部验证通过，仅悬赏防脱装对“纯空手流派/跨兵种不可丢弃神兵”存在 1 项真实误伤边界，约 `+25 B` 即可精准收口）**

---

## 一、核心对抗审计通过项（一手逐行反证结论）

1. **`upsertCombatStatus` `:neg` 分桶跨模块 100% 兼容无错配**：
   - 全仓检索 `activeStatuses`、`hasActiveCombatStatus`、`summarizeCombatStatuses`、`clear_combat_status` 在 `packages/engine/src/**` 与 `apps/mobile-web/src/**` 的全部读写点（共 27 处）：**仅 `upsertCombatStatus`（`combat.ts:827-828`）按 `st.id` 查重**；其余全部读取方（`summarizeCombatStatuses`、`hasActiveCombatStatus`、`formatStatusEntryLabel`、`effects.ts` 解毒/清负面判定、`PureTextStatusHeader.tsx` 顶栏药丸与说明抽屉）均按 `(st.side, st.kind, st.delta, st.remainingRounds)` 语义字段消费，`save.ts:285` 反序列化校验 `isStr(st['id'])` 对 `:neg` 后缀完全兼容。
   - 核对 `wuxia-world.bundle.json` 全 49 门武学全部 11 条 `status_effects`：`disarm`（`delta: undefined -> 0`）、`poison`（`delta: 24 > 0`）、`phantom_dodge`（`delta: 35 > 0`）、自增益（`delta > 0`）均落入正桶且 `hasActiveCombatStatus` 以 `st.delta >= 0` 精确命中；负向属性减益（如 `act_xuanying_miyan` `hit: -20`）落入 `:neg` 桶且以 `st.delta < 0` 精确命中，无 `delta === 0` 歧义。
2. **19 文件 `-22,799 B` 瘦身等价性与 PRNG 确定性核验通过**：
   - 逐文件核验 `prng.ts`、`hash.ts`、`formulas.ts`、`state-utils.ts`（`cloneState` 顶层 `...state` 保全 `eventSeq` 等标量）、`save.ts`（`hasKeys`/`oneOf`/`isOpt`/`isOptNull` 严格保持全部必填与可选字段校验语义及 `WXM1` 压缩还原）、`cultivation.ts`（每级外层 `prepareLevel` 实时重算 `读书识字` 升级后的 `derived.int`，与逐 tick PRNG 100% 比特等价）、`batch.ts`、`combat.ts`、`auto.ts`、`clock.ts`、`effects.ts`、`ending.ts`、`forge.ts`、`formatter.ts`、`conditions.ts`、`parser.ts`、`queries.ts`，未发现 PRNG 漂移、取整偏差或公共导出签名破坏。
3. **测试真实性与 2 处旧单测修订合理性核验通过**：
   - `packages/engine/tests/v110-deep-bugfixes.test.ts` 共 17 条用例全部基于真实 `@wuxia/engine` 状态机与真实 `wuxia-world.bundle.json`（仅在测有限时 `offline_cap_sec = 3600` 与不可杀毒桩时使用最小配置覆写），0 内部 mock、0 空洞假绿，逐一覆盖了 `#868` 10 项引擎 BUG、`#869` 9 项内容 BUG 与 `anping-demo` SHA-256 冻结。
   - **2 处旧断言修改审查结论（均合理）**：
     - `v109-sect-graduation-and-transfer.test.ts:320-341`：原测例验证花间阁从苏晚词出师后横转桑飞虹并清空 `flag_grad_cur`，正是 `#869 P1-3` 指出的无收益清进度陷阱；新断言同时验证了 `promote_sang` 被拦截、`flag_grad_cur` 保留、且仍可直接向桑飞虹学习 `流霞长鞭`，契约更严密。
     - `pack3-finale-integration.test.ts:218-224`：配合 `#873` 明确指令（删去 `promote_yu` 独有的 `flag_p3_chilian_trial_done` 对齐 `chilian_path` 台词与其余五派掌门），将恶霸试炼门禁断言移至二阶 `promote_tangzhu`，完全符合规格。
4. **正常低级玩家悬赏数值核验**：
   - 对安平镇正常初级玩家（如 `exp = 800`，剑法 15~20 级，持 `青钢长剑 atk=12`、`粗布衣 pdef=3`）实算：`tierLv = 20`，`floor(tierLv * 0.9) = 18` 与真实 `equippedAvgEffLv = 18` 持平，`baseAtkFloor = max(8, 12, 12, 8) = 12`——**不会误伤正常持械低级玩家**。但对**空手流派 / 携未习得外门重兵玩家**存在下述 `P1` 误伤边界。

---

## 二、检出问题清单（1×P1 + 2×P2）

### 1. `[ADV-W25-P1-01]` 悬赏防脱装 `bestSlotAtk['weapon']` 无条件计入背包任意兵刃攻击力，严重误伤「纯空手武学流派（含转派携不可丢弃神兵者）」与「拾获未习得外门重兵的玩家」
- **位置**：`packages/engine/src/bounty.ts:264-284`（联动 `packages/engine/src/forge.ts:138-140`）
- **一手复现与根因**：
  1. `bounty.ts:267-279` 遍历 `state.inventory`，将背包中所有装备槽的最大 `atk` 求和计入 `bestBagAtk`，并取 `baseAtkFloor = Math.max(8, d.atk, bestBagAtk, Math.floor(tierLv * 0.4))`。
  2. 全包非兵刃槽装备最高攻击仅 `破军虎纹佩 (atk=6)` + `熟铁护腕 (atk=2)`，因此**纯空手流派**（花间 `折梅纤手`、逍遥 `赤煞魔爪`、玄真 `两仪柔拳`、八卦 `游身掌`、赤莲 `破阵长拳`、玄影 `无定迷踪拳`）正常空手应敌时 `d.atk = 0 ~ 6`（装备任何兵刃反而会使空手门派武功立即失效降级为 0 级基本兵刃）。
  3. **致命不可逆场景（`v1.0.9` 出师转派 + 本命神兵）**：玩家若曾铸造本命神兵 `custom_weapon_player`（`atk = 55 ~ 145`，`forge.ts:138-139` 硬编码 **`droppable: false, sellable: false`**，**永远无法丢弃或典当出背包**），后出师改投空手流派（或空手流派为收集结局评语铸兵后卸下不用）；在 `exp = 300,000`（`tierLv = 144 -> floor(tierLv * 0.4) = 57`）接悬赏时，`bestBagAtk` 被背包中无法使用的神兵永久顶到 **`136~151`**，令悬赏目标 `scaledAtk` 暴涨至 **`136~160`（满上限，较正常空手基准翻倍以上）**！
  4. **常规探索误伤场景**：初级剑客持 `青钢长剑 (atk=12)`，在商店或战利品中获得一把 `0` 级未习得兵种的高攻棍杖/大刀（如 `盘铁浑元杖 atk=54` / `赤莲降魔杖 atk=84`），尚未拿去典当前接取悬赏，敌人 `scaledAtk` 也会按其根本无法施展的 `84` 攻武器暴涨 `4~7` 倍。
- **最小修复方案（~+25 B gzip，当前余量 `749 B` 充裕，且 100% 不削弱防脱装保护）**：
  - 在 `bounty.ts:269` 处理 `slot === 'weapon'` 时，仅当玩家**习得对应 `def.weapon_type` 的武学（`level > 0`）且该兵种最佳有效等级不低于玩家最佳空手有效等级**（即玩家确实属于该兵种持械流派而非纯空手流派）时，才将该兵刃计入 `bestSlotAtk['weapon']`：
    - 持械剑客脱剑白嫖时：已学高阶剑法有效等级 `270 > 空手 0`，背包宝剑 `atk` 照常全额托底（`v110-deep-bugfixes.test.ts:482` 100% 原样通过）；
    - 纯空手流派携不可丢弃神兵，或剑客包里揣着 0 级棍杖时：自动跳过不可用兵刃，按非兵刃饰品 + `Math.floor(tierLv * 0.4)` 公允定标。

### 2. `[ADV-W25-P2-01]` `reconcileStateWithRegistry` 对 `player.hp <= 0` 的修复条件可覆盖全相位并净省字节 + 建议顺手 `export buildEnergyPlusCycle` 供前端去重
- **位置**：
  - `packages/engine/src/save.ts:696-698`
  - `packages/engine/src/queries.ts:797`
- **分析与最小改进**：
  1. `save.ts:696` 现为 `if ((!next.activeCombat || next.activeCombat.phase === 'post_combat_choice') && next.player.hp <= 0) next.player.hp = 1;`。由于 `isValidCoreGameState` 对 `hp` 仅校验 `isFiniteNumber`，若外部导入一份 `activeCombat.phase === 'active'` 且 `player.hp === 0` 的异常存档，仍会以 `0` 血活体进入战斗。直接简化为 `if (next.player.hp <= 0) next.player.hp = 1;` 既堵住全相位 `0` 血坏档，又**净省 `~15 B`**。
  2. `queries.ts:797` 的 `buildEnergyPlusCycle` 目前未加 `export`（`index.ts` 已 `export * from './queries.js'`）。顺手补上 `export`（`0 B` 逻辑改动）即可让前端 `ContextQuickTextRow.tsx:524-533` 直接删掉手写的 10 行战外加力 4 档吸附重复代码（前端再省 `~55 B` gzip，见 `#882/#884`）。

### 3. `[ADV-W25-P2-02]` `v110-deep-bugfixes.test.ts` 建议补齐 2 条反向边界断言
- **位置**：`packages/engine/tests/v110-deep-bugfixes.test.ts:316-399, 448-485`
- **建议补强**：
  1. 在 `P1-5` 用例尾部补 1 条「纯空手流派（`折梅纤手`）背包携带不可丢弃神兵 `custom_weapon_player`（剑 `atk=130`）或未学兵种重兵时，接取悬赏 `scaledAtk` 不被误抬至兵刃档」（验证 `ADV-W25-P1-01`）；
  2. 在 `P1-3` 用例补 1 条 `STUDY_MANUAL`（秘籍热循环）升带 `hp_cap_bonus` 武学时 `maxhp / hp` 同步满额增长无假内伤。
