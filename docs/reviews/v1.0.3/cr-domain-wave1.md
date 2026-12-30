# v1.0.3 Wave 1 独立领域 / 武侠原味 / 大白话与玩家体验 CR 报告

- **审查对象**：`v1.0.3` Wave 1（`/ws` 任务 `20261230_v103_engine_human_clarity`，`rev=3`，分支 `feat/v1.0.3-human-friendly-ux`，群板 `#593` / `#596` / `#598` / `#603`）
- **审查角色**：`cr-domain-v2`（独立领域 / 武侠原味 / 大白话 / 玩家体验 CR，代码全程只读）
- **审查结论**：Round 1 `REQUEST CHANGES` -> **Round 2 `SIGN-OFF: PASS`**（`P0 = 0`，`P1 = 0`，`P2 = 0`；全部 3 项 P1 + 2 项 P2 已闭环验证）

---

## 一、总体评价

Wave 1 绝大部分改动质量扎实，严格守住了 `content/**`、`apps/mobile-web/**`、`apps/cli-runner/**`、`package.json` 零改动边界，核心目标 W1-1 / W1-2 / W1-3 落地完成度高：

1. **术语清剿与大白话化整体彻底**：全引擎用户可见文案已清零 `有效`、`门派内功`、`锚点`、`杂持`、`无性`、`江湖密令`、`状态比例`、`内伤上限`、`退化为`、`无法出招`、`门户`、`赏格`、`江湖经验`、`束脩`、`卷宗`、`蓄力`、`冲关`、`前置机缘` 及 `SHA-256 / CRC32 / UTF-8 / JSON / schema_version` 等技术黑话。
2. **打坐防呆与原味数值保真**：`selectRestMenuPreview` 已彻底移除野外/带内伤自动切 `condense` 偷烧潜能的高危陷阱；`SaveEnvelope v1` 与 `DeserializeSaveError['code']` 枚举 100% 保持不变；`CharacterTextSheetVM` 新增 `realmScore`、`nextRealmMinScore`（核验与 `wuxia-world.bundle.json` 全部 50 阶 `min_score = index * 5` 一致）、`derived.hit`、`derived.eva` 精准无误；`formatItemEquipStatsBrief` 顺手修复了负属性（如 `玄铁锁子衫` 闪避 `-2`）原拼接为 `闪避+-2` 的瑕疵。
3. **新手内力与行囊断档补齐到位**：`selectNextStepHint` 补齐领赏、学内功心法、装配心法、安全区免费打坐修内、未入派出镇拜师/读秘籍引导链；`selectInventoryTextList` 接入 `liveOverrides` 并动态检索识字师父位置（不硬编码 NPC/节点 ID）。

但独立逐行对照 `combat.ts`、`cultivation.ts`、`queries.ts` 及 `wuxia-world.bundle.json` 一手数据后，发现 **3 项真实的玩家误导/信息缺失类 P1 缺陷** 与 **2 项低成本 P2 润色建议**，均在 15 行引擎代码内即可低风险闭环，须修复后再签收放行。

---

## 二、分层问题清单（P0 / P1 / P2）

### P0（阻断级）：0 项

无。

### P1（必须修复后复审）：3 项

#### 1. `[V103-W1-D1-01]` 邪道暗榜禁用理由给出与引擎机制及内容包双双矛盾的虚假引导（`击败正道可降道德`）
- **位置**：`packages/engine/src/bounty.ts:205`
- **现状代码**：
  ```ts
  disabledReason: `邪道暗榜需道德 < ${threshold}（当前 ${state.player.morals}；击败正道可降道德）`,
  ```
- **一手核验证据**：
  1. **引擎战斗机制（`packages/engine/src/combat.ts`）**：切磋胜出（`combat.ts:1669-1681`）、不可击杀 NPC 决斗胜出（`combat.ts:1690-1709`）、可击杀 NPC 战后选择饶命（`combat.ts:2716-2719`）均**完全不改动 `morals`**；仅当对 `killable === true` 的 NPC 在决斗胜出后选择 `kill`（斩杀，`combat.ts:2700-2715`）时才调用 `computeKillMoralsDelta`。
  2. **线上内容包事实（`packages/content-schema/dist/wuxia-world.bundle.json`）**：全部 42 名 `kill_morals_delta < 0` 的正道/中立 NPC 其 `killable` 均为 `false`（全图 14 名可击杀 NPC 仅为 13 名恶徒匪首 + 1 只中立雪豹）；15 处对话 `add_stat morals` 亦全为正值（`+1` 至 `+8`）。
- **玩家体验危害**：玩家在阎九针处看到 `击败正道可降道德` 后，按提示去找正道 NPC 切磋或决斗并将其击败，道德值却纹丝不动（维持 128），构成 Wave 1 新引入的**虚假指引**，与 `v1.0.3`“零误导、诚实大白话”原则直接冲突。
- **修复建议**：移除不实的 `击败正道可降道德`，改为诚实说明门槛本身，例如：
  ```ts
  disabledReason: `邪道暗榜需道德 < ${threshold}（当前 ${state.player.morals}；仅限身入邪途者承接）`,
  ```

#### 2. `[V103-W1-D1-02]` 一键恢复禁用/拒绝文案仍残留已被 v1.0.3 移除的幽灵入口「潜能修内」
- **位置**：
  - `packages/engine/src/queries.ts:1581`（`selectRestMenuPreview` `autoRecoverDisabledReason`）
  - `packages/engine/src/cultivation.ts:1214`（`autoRecoverInPlace` `rejectReason`）
  - 对应旧断言：`packages/engine/tests/cultivation-clock-replay.test.ts:249,253`
- **现状代码**：
  - `queries.ts:1581`：`'有内伤且内力上限为 0，请吃药/去客栈休息或潜能修内'`
  - `cultivation.ts:1214`：`'身负内伤且内力上限为 0，无法自行恢复，请先吃【金创药】或去客栈休息治愈内伤（也可用「潜能修内」提升内力）。'`
- **一手核验证据**：
  - `#593` 总收敛裁决（一.2 / W1-3 / W2-3）明确规定：`selectRestMenuPreview` 禁止再自动切 `condense`，且移动端「休整」抽屉**不设「潜能修内」按钮**，始终固定 1 个免费的「打坐修内 / 打坐回气」按钮。
  - 玩家若已装配内功心法但尚未打坐（`maxfp = 0`）且身负内伤，移动端界面直接展示 `autoRecover.disabledReason` 中的 `或潜能修内`，会引导玩家去寻找一个 **UI 上根本不存在的按钮**；且从玩法逻辑上看，`潜能修内` 并不治愈内伤，正确且大白话的脱困顺序就是先吃金创药或去客栈休息治好内伤，再回安全区免费打坐修内。
- **修复建议**：
  - `queries.ts:1581` 改为：`'有内伤且内力上限为 0，请先吃金创药或去客栈休息治好内伤'`
  - `cultivation.ts:1214` 改为：`'身负内伤且内力上限为 0，无法自行恢复，请先吃【金创药】或去客栈休息治好内伤，再回安全区免费打坐修内。'`
  - 同步更新 Wave 1 范围内的 `packages/engine/tests/cultivation-clock-replay.test.ts:249-254` 断言（验证包含 `金创药` / `客栈休息` 且不再包含 `潜能修内`）。

#### 3. `[V103-W1-D1-03]` `formatConsumableEffectBrief` 遗漏 `maxfp` 导致孤品【九转培元丹】丢失核心药效，且混入已废弃的 `饱食/饮水` 死代码
- **位置**：`packages/engine/src/queries.ts:375-427`
- **现状代码**：
  - `queries.ts:392-398` 仅聚合了 `hp`、`maxhp`、`fp`、`food`、`water`，**漏掉了 `maxfp`**。
- **一手核验证据**：
  - `wuxia-world.bundle.json` 中 14 种消耗品里，`item_med_peiyuan_pill`（【九转培元丹】，东海孤岛孤品、亦是南疆义士换取【金纹细鳞甲】的二选一核心任务道具）的 `use_effects` 为：
    `[{"type": "add_stat", "key": "maxfp", "delta": 80}, {"type": "add_stat", "key": "fp", "delta": 80}, ...]`
  - 按当前实现，`九转培元丹` 的 `effectBrief` 仅输出 **`内力+80`**，完全隐藏了最关键的永久 **`内力上限+80`**，让它在行囊中看起来比 30 两一包的 `凝气散`（`内力+90`）还弱，严重误导玩家判断其价值（自服 vs 换甲）。
  - 与此同时，`queries.ts:383-384, 396-397, 419-420` 新增的 `饱食+` / `饮水+` 在 `v0.1.2` 已彻底砍除生存条，全库（`wuxia-world` 82 物品、`anping-demo` 6 物品）0 个物品含 `food`/`water` 效果，属于易致困惑的冗余死分支。
- **修复建议**：
  - 增加 `addMaxFp` 聚合与输出：`if (eff.key === 'maxfp') addMaxFp += eff.delta;` -> `if (addMaxFp > 0) parts.push(\`内力上限+${addMaxFp}\`);`（置于 `内力+` 之前，使九转培元丹展示 `内力上限+80 内力+80`）。
  - 删除 `addFood` / `addWater` 死分支，保持与 `v0.1.2` 无饱食/饮水体系一致。

---

### P2（建议顺手润色，非阻断）：2 项

1. **`[V103-W1-D2-01]` `packages/engine/src/queries.ts:410-416` 疗伤药简述偏反直觉**
   - 现状：金创药/九转续命丹/生肌玉露膏/回阳玉髓丹输出 `内外伤+25%` / `内外伤+50%` / `内外伤+100%`（单看字面容易误读为“增加内伤”）。经核查全仓单测（`packages/engine/tests` 与 `apps/mobile-web/tests`）均无 `内外伤+` 字符串断言，可安全优化为 **`疗内外伤25%`**（以及 `疗内伤25%`、`疗内伤+${addMaxHp}`），玩家一眼即懂。
2. **`[V103-W1-D2-02]` `packages/engine/src/queries.ts:2230` 已出镇散人仍提示「可出镇」**
   - 现状：未入派玩家只要满足 `effExp >= 800 || maxMartialLv >= 20`，即便已经离开新手镇身处中原官道或各门派山脚，仍提示 `可出镇前往中原各处寻访门派拜师...`。
   - 建议：通过数据驱动判断当前节点所属区域 `reg.getRegionForNode(effectiveState.currentNodeId)?.region_id === reg.naming.starter_town.id`，在新手镇内保留 `可出镇前往中原各处...`，已出镇时平滑切换为 `可前往中原各处寻访门派拜师，或研读秘籍成散人（点左上地名可看江湖总览）`。

---

## 三、刻意核查但确认无需改动项（附 Wave 2 交接备注）

1. **`packages/engine/src/engine.ts:928`（`须臾飞渡至【...】`）**：经核查 `apps/cli-runner/tests/v100-cli-commands.test.ts:93` 显式断言 `toContain('飞渡至【北郊林道】')`，在 Wave 1 严禁改动 `apps/cli-runner/**` 的边界下保留该叙事动词属合理兼容，**不判缺陷**。
2. **`packages/engine/src/parser.ts:114,125,283`（`舆图` / `凝气` / `飞渡` 命令别名）**：属于 CLI 旧指令向后兼容入口，符合 `#593` 约束，**不判缺陷**。
3. **Wave 2 交接提示（非 Wave 1 缺陷）**：
   - `apps/mobile-web/tests/v011-clarity-and-rest.test.tsx:140` 预期失败已由 `#598` 裁定留归 Wave 2（W2-3）收口。
   - `packages/engine/src/queries.ts:102` 的 `selectStatusHeader` 当前仍输出 `(+${p.fpPlus})` 供顶栏使用，Wave 2 落实 `#593` W2-5「顶栏战况 `(+15)` -> `(加力15)`」时需在 UI 渲染层转换或按需同步。

---

## 四、独立门禁与卫生复核证据

1. **范围核验（`git status --porcelain` / `git diff --stat HEAD`）**：
   - 分支：`feat/v1.0.3-human-friendly-ux`；
   - 变更仅限 `packages/engine/src/*.ts`（14 文件）、`packages/engine/tests/*.test.ts`（3 修改 + 1 新增 `v103-human-clarity-and-safety.test.ts`）及 `workspace/` 任务记录；
   - `content/**`、`apps/mobile-web/**`、`apps/cli-runner/**`、`package.json`、`pnpm-lock.yaml` 均为 **0 diff**。
2. **文件卫生核验（全部 18 个 engine 变更/新增文件）**：
   - UTF-8 无 BOM：全部通过；
   - LF（`\n`）换行：全部通过（0 CRLF）；
   - 新增 Emoji：0（仅 `navigation-dialogue-formatter.test.ts` 未触碰的既有行含旧符号）。
3. **独立 WSL 实跑门禁（exit 0）**：
   - `bash /mnt/d/projects/wuxia-mud/scripts/wsl-pnpm.sh --filter @wuxia/engine test`：`15 passed (15)`，`112 passed (112)`（含 `v103-human-clarity-and-safety.test.ts` 6/6）；
   - `check:cleanroom`：`[CLEANROOM-OK] Scanned 143 file(s) under [packages, apps, content], 0 violations.`；
   - `check:zero-graphics`：`[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 94 source/content file(s), 0 violations.`。

---

## 五、Round 2 复核结论与放行签字（`SIGN-OFF: PASS`）

经对 `#609`（`/ws` `20261230_v103_engine_human_clarity`，`rev=5`）全部修复逐行复核与独立 WSL 实测，Round 1 所列 **3 项 P1 + 2 项 P2 均已彻底闭环**：

1. **`[V103-W1-D1-01]` 已关闭**：`packages/engine/src/bounty.ts:205` 已删除虚假的 `击败正道可降道德`，改为诚实门槛文案 `邪道暗榜需道德 < ${threshold}（当前 ${state.player.morals}；仅限身入邪途者承接）`。
2. **`[V103-W1-D1-02]` 已关闭**：`packages/engine/src/queries.ts:1578` 与 `packages/engine/src/cultivation.ts:1214` 已彻底清除幽灵入口 `潜能修内`，统一改为明确引导 `先吃【金创药】或去客栈休息治好内伤`；`packages/engine/tests/cultivation-clock-replay.test.ts:229-258` 断言同步更新。
3. **`[V103-W1-D1-03]` 已关闭**：`packages/engine/src/queries.ts:375-424` 已补齐 `eff.key === 'maxfp'` -> `内力上限+${addMaxFp}`（【九转培元丹】现准确输出 `内力上限+80 内力+80`），并移除 `v0.1.2` 已废弃的 `饱食 / 饮水` 死分支。
4. **`[V103-W1-D2-01]` & `[V103-W1-D2-02]` 已关闭**：`queries.ts:408-414` 统一优化为 `疗内外伤X%` / `疗内伤X%` / `疗内伤X`；`queries.ts:2227-2231` 按 `reg.getRegionForNode(reg.balance.character.starter_node_id)?.region_id` 数据驱动判断是否保留「出镇」二字。
5. **回归单测与独立门禁复验（全绿）**：
   - `packages/engine/tests/v103-human-clarity-and-safety.test.ts:598-668` 完整覆盖 3 项 P1 + 2 项 P2 回归；
   - `git status --porcelain` 确认仅触碰 `packages/engine/{src,tests}/**`（19 个文件，0 BOM / 0 CRLF / 0 新增 Emoji），`content/**`、`apps/**`、`package.json`、`pnpm-lock.yaml` 仍严格 0 diff；
   - 独立 WSL 实跑 `@wuxia/engine test`：**`15 passed (15)`、`113 passed (113)`**（含 `v103-human-clarity-and-safety.test.ts` 7/7）；`check:cleanroom` 143 文件 0 违规；`check:zero-graphics` 5 manifests + 94 文件 0 违规。

**最终结论：`SIGN-OFF: PASS`（`P0 = 0, P1 = 0, P2 = 0`），准予进入 Wave 2。**
