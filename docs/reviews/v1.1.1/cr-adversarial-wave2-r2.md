# `wuxia-mud` `v1.1.1` Wave 2 Round 2 对抗式复审与测试真实性终验报告

- **审查角色**：`v111-cr-adversarial`（专职对抗式边界深挖与测试真实性审查员，严格只读仓库全部源码、YAML 与测试文件）
- **审查对象**：Wave 2 Round 2 手术级收口交付（`#987`，对照 `#984` / `#989` 及 Round 1 报告 [cr-adversarial-wave2-r1.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.1.1/cr-adversarial-wave2-r1.md) `#982`）
- **最终签字**：**`SIGN-OFF: PASS (P0=0, P1=0, P2=0)`**

---

## 一、明确结论

Wave 2 Round 2 收口（`#987`）已 100% 闭环全部 Round 1 检出项（含 `V111-W2-ENG-P1-01`、`V111-W2-ENG-P2-01`、`V111-W2-DOMAIN-P2-01`、`V111-W2-ADV-P2-01`、`V111-W2-ADV-P2-02`），全部等价包体微收（`resetAuto`、移除冗余 `handleSparBoutCompleted`、`AppViewportShell.tsx` 复用 `ev`/`unpackMap`）无任何行为偏移或新回归；独立 WSL 复跑 `@wuxia/mobile-web` 单测 **`20/20` 文件、`111/111` 用例全绿**，`check:pwa-artifacts -- --all` 实测 **`code_gzip9 = 183,791 B <= 183,800 B`**（距 `184,320 B` 硬上限余 `+529 B`），`anping-demo.bundle.json` SHA-256 严格零变动。同意 Wave 2 封存准出。

---

## 二、逐项复核实证

| 编号 | 状态 | 代码与测试实证 |
| :--- | :--- | :--- |
| `V111-W2-ADV-P2-01` | **CLOSED** | [v111-skill-tier-ui-and-combat-deck.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L634-L696)：`T-CBT-05c` 夹具已设为 `age=20, maxfp=1000` 并保留残血 `stC.player.hp = Math.max(400, fullHp - 40)`，移除原 `if (activeCombat)` 条件包裹改为硬断言 `expect(activeCombat).not.toBeNull()` 与 `expect(savedRound).toBeGreaterThanOrEqual(2)`，全部 4 条续战与 `preSpar` 精确复原断言实跑通过 |
| `V111-W2-ADV-P2-02` | **CLOSED** | [v111-skill-tier-ui-and-combat-deck.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L571-L615)：`T-CBT-02b` 已补齐 `skill_bagua_zhuanbu_palm` 空手 45% 血 `classic_free` 满配 4 连免合，硬断言第 1 合战报真实落盘 `'吸气'`、`'凝掌成锋'`、`'迷烟障目'`、`'踏影留痕'` 四招，且推进至第 `2+` 合零 `免合保护` 误触发 |
| `V111-W2-ENG-P1-01` | **CLOSED** | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L738-L767) 提取共享 `isStaleTab(curState)` 供 `abortIfStaleTab` 与 `clearSkillsLeave(skipReload?)` 共用：命中陈旧标签时严禁写 `syncNewSkills`/`persistAutoSave`（`returnToCreateScreen` [L1365](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1365) 传 `true` 并 `clrSave()` 防抢锁及防刷出旧防抖写；`setActiveOverlay` [L1397](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1397) / `openRep` [L1294](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1294) / `openEndingSummary` [L1410](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1410) / `openNpcFromDialogue` [L1430](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1430) 命中即重载并早退）；[v111-skill-tier-ui-and-combat-deck.test.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L701-L784) 以双真实 `createGameStore` + 共享 `WebPlatformAdapter`/`localStorage` 真测 `setActiveOverlay(null)` 与 `returnToCreateScreen()` 两条路径均 0 回滚 Tab 2 存档 |
| `V111-W2-ENG-P2-01` | **CLOSED** | [gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1113-L1114) 对 `EQUIP_SKILL` 改为 `(command.skillId ?? prevState.player.equippedSkills[command.slot]) === id`，武学页内「卸下」（`skillId: null`）即时单消原槽带 `[新]` 武功，已于 [L732-L737](file:///D:/projects/wuxia-mud/apps/mobile-web/tests/v111-skill-tier-ui-and-combat-deck.test.tsx#L732-L737) 真测通过 |
| 等价微收回归审计 | **PASS** | `resetAuto()`（[gameStore.ts](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L523-L527)）与移除冗余 `handleSparBoutCompleted`（[L854-L856](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L854-L856) 已有 `advToken === sparRunToken` 守卫、[L1204](file:///D:/projects/wuxia-mud/apps/mobile-web/src/store/gameStore.ts#L1204) 同步直调 `settleSpar`）、[AppViewportShell.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/AppViewportShell.tsx#L1-L127) 复用 `unpackMap`/`ev` 对称解绑、[PureTextOverlaySheet.tsx](file:///D:/projects/wuxia-mud/apps/mobile-web/src/ui/PureTextOverlaySheet.tsx#L585-L601) `sk.tier > 0` 学识独立次行无前导中点，全部 100% 行为等价、0 副作用 |

---

## 三、一手 WSL 门禁与冻结资产实测

| 门禁项 | 实测结果 | 退出码 |
| :--- | :--- | ---: |
| `pnpm --filter @wuxia/mobile-web test` | **`20/20` 文件、`111/111` 用例全绿**（含 `v111-skill-tier-ui-and-combat-deck.test.tsx 8/8`） | `0` |
| `pnpm check:pwa-artifacts -- --all` | **`code_gzip9 = 183,791 B`**（`<= 183,800 B < 184,320 B`；JS `179,507 B` + CSS `4,284 B`）、`world_gzip9 = 109,605 B`、`sw_sri = 6/6`、`zod_leaks = 0`、`CAP = 5 files (sw_files=0)` | `0` |
| `anping-demo.bundle.json` SHA-256 & 禁改路径 | `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`；`content/core/`、`content/packs/anping_demo/`、`vite.config.ts`、`pnpm-lock.yaml` 全 `0` diff | `0` |

---

## 四、正式签字

- **结果**：`P0 = 0`，`P1 = 0`，`P2 = 0`；
- **签字意见**：**`SIGN-OFF: PASS (P0=0, P1=0)`**。
