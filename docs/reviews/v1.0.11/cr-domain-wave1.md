# v1.1.0（任务代号 v1011）Wave 1 独立领域 / 玩法体验 / 战斗准确性与文案审查报告

- **审查角色**: `cr-domain-v2`（独立领域 / 武侠原味 / 英雄坛保真 / 玩法体验与文案 CR 专家）
- **审查对象**: `v1.1.0` Wave 1 引擎修复（`/ws` 任务 `20270101_v1011_engine_batch_and_combat_fixes`，分支 `feat/v1.0.11-ui-combat-learn-fixes`，基线 `main` `81bcfd6` = `v1.0.10`）
- **需求依据**: 群板 `#841` / `#842` / `#843` / `#846` 与规格书 [v1011-requirements-spec.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.0.11/v1011-requirements-spec.md)（真学满/升1级/打坐修内/研读秘籍 + 战斗数据与文案精确化 + Wave 2 支撑接口 + `< 184,320 B` 包体红线）
- **审查日期**: 2027-01-01
- **最终结论**: **`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 0`）

---

## 1. 范围边界、编码卫生与独立门禁复跑（一手证据）

### 1.1 范围边界与卫生

- **严格白名单核验**：`git diff --stat -- apps/ content/ packages/content-schema/ package.json pnpm-lock.yaml CHANGELOG.md` 输出为空（**0 diff**）；修改严格收敛于 `packages/engine/src/**`（12 份源码）与 `packages/engine/tests/v1011-batch-and-combat-accuracy.test.ts`（新增 11 项测试）。
- **编码与禁词卫生**：13 份引擎变更/新增文件逐一检查结果为 **`0` BOM、`0` CRLF、`0` Emoji、`0` TS `any`**，引擎源码 `心法 / 周天 / 内需 / 免耗潜能` **0 命中**。

### 1.2 WSL 独立测试与门禁复跑（退出码 `0`）

| 门禁项 | 一手实跑结果 | 结论 |
| --- | --- | :---: |
| `./scripts/wsl-pnpm.sh --filter @wuxia/engine test` | **PASS**（22 测试文件、150 用例全绿，含新增 `v1011-batch-and-combat-accuracy.test.ts` 11/11 及 `v1010-force-terminology-guard.test.ts` 2/2） | PASS |
| `./scripts/wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：`610/610` 场（含 `Gate-M5E` 跨派宗师 96 场），`draws=0 (0.00%)`，`anomalies=0`（注：修复敌先手状态多 +1 合与自动战斗重内伤阈值后，归墟双 Boss 与 7 流派胜率曲线更加真实合理且全指标稳过红线） | PASS |
| `./scripts/wsl-pnpm.sh check:cleanroom` | `[CLEANROOM-OK] Scanned 158 file(s) under [packages, apps, content], 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:zero-graphics` | `[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 96 source/content file(s), 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK] code_gzip9=184166 B (< 184320 B，余量 +154 B; index-CV_5ryib.css=4119B, index-WcajTyCm.js=180047B); world_gzip9=104902 B (<= 262144 B); sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.` / `[CAP-ARTIFACTS-OK] sw_files=0; total_files=5.` | PASS |

---

## 2. 领域体验、原版保真与战斗文案逐项核验

### 2.1 根治「学满/升1级/打坐修内/研读秘籍名不副实」（`#841` P0-2, P1-1, P1-2）

1. **真正的一键到底，彻底告别高段位 `+0 级` 卡顿**：
   - `MAX_BATCH_TICKS` / `MAX_STUDY_TICKS` 统一提至 `1_500_000` 并通过按级外提热循环 + 零分配 `nextIntInPlace` 实现 `0 -> 255` 实测 `< 20ms`，同时逐 tick 对比 100% 比特等价于原 PRNG、金币与潜能消耗（`learn` 含 `per_tick`/`per_level` 束脩、`practice`、`study_pot`、`STUDY_MANUAL` 全校验）。
   - `int=15` 的低悟性角色在周教头 `0 -> 60`、玄微真人 `100 -> 180`、`240 -> 241`（`one_step`）与 `240 -> 245`（`until_stop`）均真正一口气升完；`STUDY_MANUAL` 新增 `mode?: 'one_step' | 'until_stop'`，让 Wave 2 直接删掉前端 `gameStore.ts` 7000 次 `cloneState` 慢循环。
   - `meditate_fp` 彻底解除 50,000 虚拟 tick 截断，中后期 `fullFp = 4,550 / 8,560` 一键修满（`< 5ms`）。
2. **杜绝静默停机误导**：
   - `batch.ts` 与 `STUDY_MANUAL` 在真撞安全上限时强制输出清晰人话 `已达单次操作上限，可再点继续`，绝不再悄悄以「完成」收场让玩家一头雾水。

### 2.2 战斗数据真实性与武侠文案纠偏（`#843` P0-1, P0-4, P0-5, P1-4, P1-5, P1-7）

1. **加力档位不再错显 `加力0`（`queries.ts` `buildEnergyPlusCycle`）**：
   - 当 `0 < fpPlus <= safeMax` 因升级/换功脱离原 4 档列表时，精准以当前 `fpPlus` 替换最接近的非零档位（保 `0` 在首位，仍 `<= 4` 档），按钮显示与实际耗内 100% 一致。
2. **开战首合敌先手状态与冷却精准不虚高（`combat.ts` `isFirstStrike`）**：
   - 修复首合敌先手放绝招时战报写 `3合`、顶栏与实际效果却变 `4合` 的严重口不对心问题，3 回合后状态精确消退。
3. **敌方自损气血绝招账目透明（`combat.ts`）**：
   - 霜狼毒手「血煞燃脉」等自损招按 `min(max(0, enemyHp-1), hpCost)` 实扣并写明 `敌自损气血 X`，玩家再也不会疑惑“敌人没挨打怎么血条掉了一截”。
4. **战中服药尾注名副其实（`combat.ts`）**：
   - 吃 `凝气散` 精准印 `现内 190/2400`（不再错印气血 `300/400`）；吃 `金创药` 且尚带内伤印 `现血 ...，满700`；吃 `回阳玉髓丹` 双印 `现血 · 现内`；吃 `解毒丹` 仅印 `解除中毒` 零多余杂音。
5. **重内伤自动战斗安全护航（`auto.ts`）**：
   - 统一以 `Math.min(hp/maxhp, hp/fullHp) <= 0.3` 触发停机，彻底对齐顶栏 `气血危急` 红标，杜绝重内伤时顶栏已亮红警报、自动托管却还在硬拼送死的致命体验断层。
6. **敌方多段绝招全招架文案自然地道（`combat.ts`）**：
   - 消灭反直觉的 `连中 0/3 招`，改为地道武侠味 **`招架卸力 X/Y 招`**，带内伤时同步标明 `，满<fullHp>`。
7. **Wave 2 前端支撑接口完备（`queries.ts` / `index.ts`）**：
   - `selectRestMenuPreview` 支持 `liveOverrides.exp` 只读实时推导 `fullFp`（挂机跨档即刻点亮打坐）；`buildNpcShopVM` 暴露 `canBuyFive`（同时校验可堆叠 + 5 倍银两 + 5 件背包与堆叠余量）；`resolveCombatEffectivePlayerProfile` 正常导出供前端消费。

---

## 3. 问题分级清单与签收意见

- **P0（阻断）**: 0 项。
- **P1（需改）**: 0 项。
- **P2（观察）**: 0 项。

**Wave 1 独立领域 / 体验 / 战斗准确性 CR 结论：`SIGN-OFF: PASS`**。全部痛点从引擎根源一次治本、PRNG 比特级等价、610 场平衡与禁词守卫全绿、包体几乎零增量（`184,166 B < 184,320 B`，余量 `+154 B`），准予封存 Wave 1 并推进 Wave 2 前端 UI 稳态、战斗对称视觉与「连磋」实现。
