# v1.1.1 Wave 2 Round 2 前端运行态持久化、状态机与包体红线工程复审报告（Engineering & Risk CR R2）

- **复审角色**：`v111-cr-eng`（独立工程架构 / 复杂状态机 / 运行态持久化与包体红线对抗审查员，严格只读产品源码）
- **复审对象**：Wave 2 Round 2 收口交付（`#987`，分支 `feat/v1.1.1-skills-ui-combat-ai`，`/ws` 任务 `20270101_v111_wave2_skill_tier_ui_and_combat_deck`，`rev=4`）
- **对照基线**：`cr-eng-wave2-r1.md`（`#981`）、`#984` 合单修复清单与 Spec v1.1（`§5` & `§6`）
- **最终签字结论**：**`SIGN-OFF: PASS (P0=0, P1=0)`**

---

## 1. 复审结论摘要

经逐行核验 R2 全部代码改动、重跑独立 `tsx` 双标签页陈旧态复现探针及 WSL 全量静态/产物体积/单测门禁，Wave 2 Round 2 已**彻底闭环** R1 检出的 **`V111-W2-ENG-P1-01`**（多标签页 `clearSkillsLeave` 静默回滚新档漏洞）与 **`V111-W2-ENG-P2-01`**（卸下已装 `[新]` 武功单消），同时核实 `AppViewportShell.tsx`、`gameStore.ts` 与 `PureTextOverlaySheet.tsx` 全部微收改动 100% 行为等价、零新竞态、零白名单越权，**`code_gzip9 = 183,791 B <= 183,800 B`**（距 `184,320 B` 硬红线余 **`+529 B`**），正式签发 **`SIGN-OFF: PASS (P0=0, P1=0)`**。

---

## 2. R1 缺陷与 R2 微收逐项闭环核验表

| 编号 / 项 | R2 落点（精确文件与行号） | 核验结论 | 状态 |
| --- | --- | --- | --- |
| `V111-W2-ENG-P1-01`（P1，必修） | `apps/mobile-web/src/store/gameStore.ts:L738-767,L1287-1294,L1365,L1397,L1410,L1430`；`apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx:L701-784` | 提取共享 `isStaleTab(curState)` 供 `abortIfStaleTab` 与 `clearSkillsLeave(skipReload?)` 共用：命中陈旧页时绝不执行 `syncNewSkills` 与 `persistAutoSave`；`returnToCreateScreen`（位于 `withSlotOp` 内）传 `skipReload=true` 并清待写缓冲 `clrSave()` 防抢锁且零覆盖；`setActiveOverlay` / `openRep` / `openEndingSummary` / `openNpcFromDialogue` 命中陈旧页即刻触发 `abortIfStaleTab` 并早退（不擦除 `'其他页已更新，同步中…'`、不双发 `loadSlot`）。独立探针复跑验证 `idbSeqAfter = 4`、`clobbered = false`、`tab1Notice = '其他页已更新，同步中…'`；双真实 `createGameStore` 共享 `WebPlatformAdapter` 回归单测覆盖 `setActiveOverlay(null)` 与 `returnToCreateScreen()` 双路径 | **CLOSED** |
| `V111-W2-ENG-P2-01`（P2） | `apps/mobile-web/src/store/gameStore.ts:L1113-1115`；`v111-skill-tier-ui-and-combat-deck.test.tsx:L732-737` | `EQUIP_SKILL` 改为 `(command.skillId ?? prevState.player.equippedSkills[command.slot]) === id`，武学页内对已装带 `[新]` 武功点击「卸下」即时单消，回归单测验证通过 | **CLOSED** |
| `V111-W2-DOMAIN-P2-01` / `PM-P2-01`（P2） | `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:L585-602` | `sk.tier > 0` 学识行独立渲染次行 `dm(prog, pas)` 消除孤立前导中点；`sk.tier === 0` 基本功与 `读书识字` 维持单行紧凑 | **CLOSED** |
| `V111-W2-ADV-P2-01` / `P2-02`（P2） | `v111-skill-tier-ui-and-combat-deck.test.tsx:L571-615,L632-696` | `T-CBT-05c` 去 `if` 改硬断言 `expect(activeCombat).not.toBeNull()` 并提升夹具血内；`T-CBT-02b` 补齐 4 连免合满配（`吸气 -> 凝掌成锋 -> 迷烟障目 -> 踏影留痕 -> 主攻`）并硬断言第 1 合战报落盘与进入第 `2+` 合 | **CLOSED** |
| `gameStore.ts` / `AppViewportShell.tsx` 等价微收 | `gameStore.ts:L523-530,L854-857,L1204,L1270`；`AppViewportShell.tsx:L1-9,L76-84,L120-126` | `resetAuto` 收拢 token/counter/timer 清零；移除冗余 `handleSparBoutCompleted` 后 `finishBeatPlayback:L854-856` 严格保留 `advToken !== null && advToken === sparRunToken` 守卫；`AppViewportShell` 复用 `unpackMap` 与 `updateCheck.ev` 对称绑定/解绑事件且兼容 `visualViewport` 为空，100% 行为等价零新竞态 | **VERIFIED** |

---

## 3. 一手实跑复验汇总（WSL + Windows）

| 门禁项 | 一手实测结果 | 判定 |
| --- | --- | --- |
| 独立多标签陈旧态探针（`probe-stale-tab.mts`） | 修复前：`idbSeqAfter = 1, clobbered = true` -> **修复后：`idbSeqAfter = 4, clobbered = false, tab1Notice = '其他页已更新，同步中…'`**（`localStorage` 与槽位均保留 `eventSeq = 4`） | **PASS** |
| 白名单与冻结区 | 17 个受控前端文件；`anping-demo.bundle.json` / `content/core/` / `content/packs/anping_demo/` / `pnpm-lock.yaml` / `vite.config.ts` / `package.json` 严格 **0 diff**；`anping-demo.bundle.json` SHA-256 = `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6` | **PASS** |
| PWA / Cap 产物体积与 SRI | `./scripts/wsl-pnpm.sh check:pwa-artifacts -- --all`：**`code_gzip9 = 183,791 B <= 183,800 B`**（`< 184,320 B` 硬红线，余 **`+529 B`**；`index-9qjY_iDK.js = 179,507 B`、`index-DWJhTlKv.css = 4,284 B`）；`world_gzip9 = 109,605 B`；`sw_sri = 6/6`；`zod_leaks = 0`；Cap `5 files (sw_files=0)` | **PASS** |
| 类型检查、ESLint、洁净室与零图形 | `-r typecheck`（4/4）、`lint`、`-r --if-present lint`（4/4）、`check:cleanroom`（`163` 文件 `0` 违规）、`check:zero-graphics`（`5` 清单 + `96` 文件 `0` 违规）全部退出码 `0` | **PASS** |
| `v1.1.1` 新增回归单测 | `vitest run tests/v111-skill-tier-ui-and-combat-deck.test.tsx`：**`1/1` 文件、`8/8` 用例全绿**（含新增多页防覆盖与卸下 `[新]` 单消回归） | **PASS** |
| 编码卫生与 `/ws` | `HYGIENE_ISSUES=0 ANY_HITS=0`（0 BOM / 0 CRLF / 0 Emoji / 0 `any`）；`ws.py doctor` `0 errors, 0 warnings`；`BOARD.md is in sync.` | **PASS** |

---

## 4. 最终签字

- **签字决定**：**`SIGN-OFF: PASS (P0=0, P1=0)`**
- 同意封存 Wave 2 任务 `20270101_v111_wave2_skill_tier_ui_and_combat_deck` 并进入 Wave 3 `v1.1.1` 发布双审与发版流程。
