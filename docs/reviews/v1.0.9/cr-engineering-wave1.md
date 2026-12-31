# `v1.0.9` Wave 1 独立工程架构 / 门禁 / 包体 / 布局与状态机 CR 报告

- **审查角色**：`cr-engineering-v2`（独立工程架构、状态机反作弊、存档兼容性、包体预算、布局与全量门禁审查）
- **审查分支**：`feat/v1.0.9-sect-graduation`（基线 `main @ 377a08a9fc25ada9d113f8d7a69c00b7d252d597`，`v1.0.8`）
- **对应 `/ws` 任务**：`20261231_v109_sect_graduation_and_transfer`（`rev=3`，`status=pending_review`）
- **审查结论**：**`SIGN-OFF: PASS`**（阻塞项 `P0 = 0`、`P1 = 0`，一般缺陷 `P2 = 0`）

---

## 一、核心工程架构与状态机逐行审查结论

### 1. 零 Schema 变更出师状态机与历史胜场反作弊（`effects.ts` / `combat.ts` / `conditions.ts`）
- **拜师换师清零（`packages/engine/src/effects.ts:947-955`）**：
  - `case 'join_sect'` 先读取 `prevTeacher = state.player.teacherId`，仅当 `eff.teacher_id !== undefined` 且新 `eff.teacher_id` 非空并与 `prevTeacher` 不同时执行 `delete state.flags['flag_grad_cur']`。
  - 彻底阻断「未拜师前曾切磋击败某师父（`npcOverrides[id].defeatedCount >= 1`）后拜入该师门下当拍免战自动出师」的状态污染漏洞；同师重复触发不会误删已有标记，新开档 `createNewGame()` 仍保持 `state.flags = {}`。
- **切磋胜与非致死决斗胜双路径挂钩（`packages/engine/src/combat.ts:2205-2279`）**：
  - `markTeacherGraduatedInPlace(state, npc, isSpar)` 统一校验 `state.player.teacherId === npc.id && !state.flags['flag_grad_cur']`，在 `spar_win`（`L2248`）与非致死 `duel` 胜利（`L2278`，全仓 19 位师父均为 `killable: false`）两条路径幂等置位 `state.flags['flag_grad_cur'] = true`，并仅在首次出师当拍追加 `\n【出师印证】已（切磋）胜过师尊【${npc.name}】出师，可升拜高师或改投他派！`（重复切磋同一已出师师父不重复刷屏，逃跑/平局/战败零误触）。
- **未满足条件白话格式化（`packages/engine/src/conditions.ts:282-290`）**：
  - `explainConditions` 的 `case 'flag'` 针对 `cond.key === 'flag_grad_cur' && cond.value !== false` 动态回查 `reg.getNpc(state.player.teacherId)?.name ?? '现任师父'`，输出 `需先切磋胜过现任师父【<师名>】出师`，不暴露任何内部 `flag` 键名。

### 2. 纯等价代码去重瘦身正确性核验（零行为漂移、零 PRNG 扰动）
- **`packages/engine/src/conditions.ts:185-204`（`readStatValue` 27 分支收敛）**：
  - 逐一比对 `STAT_ALIAS` 映射表与 `PlayerDerivedStats`（`packages/engine/src/stats.ts:39-69`）及 `PlayerState` 字段集合：全部 `27` 个 `StatKey`（`hp`、`maxhp`、`full_hp -> fullHp`、`fp`、`maxfp`、`full_fp -> fullFp`、`mp`、`maxmp`、`full_mp -> fullMp`、`food`、`max_food -> maxFood`、`water`、`max_water -> maxWater`、`exp`、`pot -> potential`、`gold`、`morals`、`age`、`str/agi/int/bon`、`base_str/agi/int/bon -> baseStr/Agi/Int/Bon`、`face`、`luck`、`atk`、`pdef`、`hit`、`eva`、`realm_index -> realmIndex`）命中目标对象与原 `switch` 100% 双射等价，无字段遮蔽风险。
- **`packages/engine/src/cultivation.ts`（5 处局部辅助函数抽取）**：
  - `applySkillGainInPlace`、`okCult`、`checkPracticeGates`、`applyFullHpGrowth`、`checkAcquireSkillGates`、`runBatchStudyTicks` 与 `autoRecoverInPlace` 内部 `inhaleOnce` 逐行核对：PRNG `nextInt` 调用顺序、虚拟时钟累加、首次 `0 -> 1` 自动装配、错误拒绝文案（含 `无法再学新武功` vs `无法再研习新武功`、`当前内力上限已达修为上限` vs `当前内力已达修为上限`）及 `emphasis` 高亮判定与重构前逐字一致。
- **`packages/engine/src/save.ts`（`failSave` 与 `pruneKeys` 抽取）**：
  - `deserializeSaveEnvelope`、`decodeSaveCode` 与 `reconcileStateWithRegistry` 的错误码、错误文案、边界上限与键清理逻辑 100% 等价保留。
- **`packages/engine/src/combat.ts:2211-2229`（`pushCombatEndedNotice` 抽取）**：
  - `TextBlock`、`COMBAT_ENDED` 事件（含 `killed: false` 可选属性精确保持）与 `pushRecentLog` 写入顺序完全不变。

### 3. 数据契约、跨派防跳级证明与 `anping-demo` 字节冻结
- **`wuxia-world` 技能栏扩容与 `anping-demo` 隔离（`content/bundles.yaml:17`）**：
  - 通过修改 `content/bundles.yaml` 中 `wuxia-world.balance_overrides.character.max_learned_skills: 30 -> 50`（保留 `content/core/balance.yaml:20` 为 `20`），既解除了跨派博采众长的技能槽上限（覆盖全仓 `49` 门武学），又保持 `packages/content-schema/dist/anping-demo.bundle.json` **字节级零变化**（编译前后 `SHA-256 = BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`）。
  - 注：`content/bundles.yaml` 替代 `/ws` 初始 scope 中的 `content/core/balance.yaml`，属更优的最小影响实现，已在本次审查中确认为合理精化。
- **跨派防跳级与老弟子回头重拜状态机证明**：
  - 独立扫描编译后 `wuxia-world.bundle.json` 中全部写入 `*_trial_done` 的对话分支（`report_xuanzhen_trial`、`report_bagua_trial`、`report_lingxue_trial`、`report_huajian_trial`、`report_chilian_trial`、`report_xuanying_trial`），6 处 `visibility_condition` 均强制要求 `{ type: 'sect', op: '==', value: 'sect_<本派>' }`。
  - 因此 `flag_p*_<sect>_trial_done == true` 严格等价于「曾拜入该派 1 阶并完成本派入门试炼」：在 2/3 阶师父 `visibility_condition` 中使用 `any: [sect == sect_X, flag_p*_trial_done == true]`，既对从未入过该派的外派弟子 **100% 隐藏并阻断跨派跳级**，又允许已过试炼的老弟子在胜现任新师父（`flag_grad_cur == true`）后直接回拜原门派高阶师父。
- **既有契约门禁保持**：
  - 6 位 1 阶师父 `teachable_skills` 严守 `L2A_TEACHER_SOFTLOCK`（仅判 `sect == sect_X`，转派后自动停授旧派课）；
  - 八卦门与花间阁新增 `transfer_bagua` / `transfer_huajian` 完整保留 `gender` 条件，`[V1-REC-01]` 契约单测全绿；
  - 5 本秘籍 `desc` 完整保留 `逍遥散人` 字样；
  - 全仓 `.span-*` 跨包样式类与公共 `data-testid` **0 改动**。

### 4. `SaveEnvelope v1` 与 `WXM1` 向后兼容核验
- `CURRENT_SAVE_SCHEMA_VERSION` 保持 `1`，`GameState` / `PlayerState` 零新增必填字段；
- `packages/engine/tests/v109-sect-graduation-and-transfer.test.ts` 第 5 组单测实证验证了 `v1.0.8` 在派旧档（无 `flag_grad_cur` 键，自动灰显提示切磋胜现任师父后解锁 + `WXM1` 往返保真）与 `v0.1.2` 无派旧档平滑迁移直入山门。

---

## 二、独立实跑 12 项 WSL 全量门禁与工作树核验结果

全部门禁均由 `cr-engineering-v2` 通过 `scripts/wsl-pnpm.sh` 与 `ws.py` 独立实跑取证（总退出码 `0`）：

| 序号 | 门禁项 | 实测指标与结果 | 结论 |
| :-: | --- | --- | :-: |
| 1 | `content:lint` | L1 Zod + L2a 跨引用 / 反死锁 / 纯正武侠校验全过 | PASS |
| 2 | `content:build` | `wuxia-world`（`44/59/49/82/59`）重编一致；`anping-demo` SHA-256 零变化 | PASS |
| 3 | `typecheck` | 4/4 包 `tsc --noEmit` 0 errors | PASS |
| 4 | `lint` | 全仓 ESLint（含 `@wuxia/engine` 零外部依赖边界）0 errors, 0 warnings | PASS |
| 5 | `-r test` | **`46 / 46` 文件，`266 / 266` 用例全绿**（`content-schema` 5/30、`engine` 20/137、`cli-runner` 3/7、`mobile-web` 18/92） | PASS |
| 6 | `content:balance-check` | **`610 / 610` 场全绿**（含新增 `Gate-M5E` 2 套跨派满配宗师 × 48 场 = 96 场，`draws=0`，`anomalies=0`） | PASS |
| 7 | `check:cleanroom` | `[CLEANROOM-OK]` 155 文件 0 违规 | PASS |
| 8 | `check:zero-graphics` | `[ZERO-GRAPHICS-OK]` 5 manifest + 95 源码/内容文件 0 违规 | PASS |
| 9 | `build:pwa` & `build:cap` | PWA 与 Capacitor 双目标生产构建成功 | PASS |
| 10 | `check:pwa-artifacts -- --all` | **`code_gzip9 = 184,141 B < 184,320 B`**（余量 **`+179 B`**，较 `v1.0.8` 净降 **`153 B`**）；**`world_gzip9 = 104,922 B <= 262,144 B`**；**`sw_sri = 6/6`**（0 mismatch）；**`zod_leaks = 0`**；`[CAP-ARTIFACTS-OK]` `sw_files = 0` | PASS |
| 11 | `test:viewport` | `VIEWPORT_SMOKE_OK`（`360x780@2x`，`17px` / `21px` 全视图 `scrollWidth = 360`、`minBtnHeight >= 44`、抽屉实显 `已学 0/50 门`、`consoleErrors = 0`、`pageExceptions = 0`） | PASS |
| 12 | `/ws` & 字节卫生 | `ws.py doctor` `0 errors, 0 warnings`；`board --check` 同步；全量改动与新增文件 `bom=0 / crlf=0 / emoji=0 / ts_any=0`；`package.json` / `pnpm-lock.yaml` / `vite.config.ts` / `CHANGELOG.md` 均 0 diff | PASS |

---

## 三、最终签字

**`SIGN-OFF: PASS`**

`v1.0.9` Wave 1 代码质量优秀、反作弊状态机严密、旧档 100% 兼容，且在完整落地「切磋胜师出师 + 同派升阶 + 跨派改投」的同时使前端 `code_gzip9` 较 `v1.0.8` 逆势下降 `153 B`（`184,141 B / 184,320 B`），准予进入 Wave 2 版本冻结与正式发版流程。
