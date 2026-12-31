# v1.0.5 Wave 1 独立领域 / 原版英雄坛节奏 / 反套利与绝招只读 VM 审查报告（cr-domain-v2）

- **审查对象**：`v1.0.5` Wave 1（`/ws` 任务 `20261231_v105_engine_exp_pacing_and_specials_vm`，分支 `feat/v1.0.5-exp-pacing-and-combat-ui`；依据 `#680`、`#681`、`#682`、`#685`、`#687`）
- **审查结论**：**`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 1` Wave 2 包体护栏提醒）
- **审查范围**：独立逐行审阅全部 11 份变更/新增文件（5 份引擎源码、3 份引擎测试、3 份前端挂机速率断言同步），并独立执行引擎全量单测与洁净/构建门禁。

---

## 一、范围、卫生与独立门禁核验

1. **改动边界核验（`git status --porcelain` / `git diff --stat`）**：
   - 仅修改 `packages/engine/src/{bounty,clock,combat,protocol-types,queries}.ts`（5 份源码）、`packages/engine/tests/{cultivation-clock-replay,v104-combat-growth-and-skill-clarity,v105-exp-pacing-and-specials-vm}.test.ts`（3 份测试）及白名单内 3 份前端挂机速率测试常量（`v012-ux-idle-help.test.tsx`、`v102-first-principles-ux.test.tsx`、`v103-human-ux-overhaul.test.tsx`）。
   - `content/**`、`packages/content-schema/**`、`apps/mobile-web/src/**`、`package.json`、`pnpm-lock.yaml` 均为 **0 改动**。
2. **文件卫生**：全部 11 份变更/新增文件满足 `0 BOM`、`0 CRLF`（统一 LF）、`0 Emoji`、`0 TS any`。
3. **独立实跑门禁结果（WSL `Ubuntu-24.04`，exit 0）**：
   - `wsl-pnpm.sh --filter @wuxia/engine test`：`17 passed (17)`、`124 passed (124)`（含 `v105-exp-pacing-and-specials-vm.test.ts` 6/6 全绿）。
   - `wsl-pnpm.sh check:cleanroom`：`[CLEANROOM-OK] Scanned 147 file(s) under [packages, apps, content], 0 violations.`
   - `wsl-pnpm.sh check:zero-graphics`：`[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 94 source/content file(s), 0 violations.`
   - `wsl-pnpm.sh check:pwa-artifacts -- --pwa`：`[PWA-ARTIFACTS-OK] code_gzip9=183216 B (< 184320 B; index-C2gy-qgg.css=4095B, index-d0XTQW9W.js=179121B); world_gzip9=104735 B; sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.`

---

## 二、原版英雄坛保真、资源节奏与反套利核查

1. **原版骨架零破坏 + 挂机三次方增速（`clock.ts`）**：
   - 原版 `floor(lv^3 / 10)` 武功经验门槛、`basic/2 + special`、核心伤害/命中/514 场平衡与 `SaveEnvelope v1` 100% 保持原貌；
   - `computeIdleRates` 精准落地三次方公式（`pot 900 / exp 480 / gold 36`，银两严格隔离 `M_idle`），实测 `r=0, int=20, fast` 为 `[922, 492, 36]`，`归元吐纳功 Lv5` 为 `[1073, 572, 36]`，10 年 `MAX_SAFE_IDLE_SEC` 安全整数余量 `> 100×`，全流程纯挂机从约 12.3 天收敛至约 1.5 天，彻底消除挂机墨迹感。
2. **严格单调五档战斗成长与 `Patch M1~M3`（`combat.ts`）**：
   - `peerDuelExp(T) = round(55 + 0.38*T^2 + 0.0022*T^3)`、`csExpReward > 0` 取 `max(round(csExpReward*2.5), dyn)`（悬赏战 `0.40×`）、`spar_win` `0.55×`、`SPAR_FAMILIARITY` 放宽为温和 `0.55×` 经验 / `0.60×` 熟练；
   - 完整实现 `Patch M1~M3`：`baseRef = min(P, E) × stomp` 封死高打低刷苦劳/擦伤（`P=200 vs E=8` 收敛 `1 <= 1 <= 1 < 2`）；`minGlanceDmg = max(6, floor(fullEnemyHp*0.01))` 屏蔽 1 血保底刮痧；显式单调钳制确保 `0 <= effVal <= glanceVal <= penVal < modeWinExp` 在 540 组 `(P, E)` 矩阵全成立；1 级 1 合送死封顶 `<= 6`；0 行动与 `< 2` 合未破防撤退严格 `0` 收益；
   - 复现用户实玩痛点（`exp=2311` 战周教头 5 合未破防）：由旧版 `+4 / +1` 提升至 `>= +50`（首场）与 `>= +30`（180 秒招路渐熟），擦伤与真破防顺滑递进，彻底根治 `+1` 吝啬感；
   - 敌格挡且 `chipDamage > 1` 计入 `directDamageDealt += chipDamage - 1`（0 PRNG 消耗）；`addForceUseWeight` 统一在普攻加力/绝招耗内/战中吸气时同步给 `basic_force` `+1` 权重（无基本功重复计数），顺手闭环 `v1.0.4` 非阻断建议 `[V104-W1-D2-01]`；
   - 结算文案精准对应原版英雄坛破甲物理机制：`过招擦伤未透甲，交手有所得` vs `未能破开护体，过招亦有体悟`，纯正武侠大白话、无黑话无 Emoji。
3. **悬赏三次方同步（`bounty.ts`）**：
   - `rewardExp` 与 `rewardPot` 同步按 `tierLv = max(10, cbrt(10*max(100, scaledExp)))` 三次方缩放，保持 `BOUNTY_GOLD_CAP = 15,000` 与 PRNG 序列不动，守住「挂机 < 连续切磋 < 同级决斗 < 悬赏」经济阶梯。
4. **绝招只读 VM 扩展（`protocol-types.ts` + `queries.ts`）**：
   - `CombatTextDeckVM.specials[i]` 补齐 `skillName / desc / unlockLevel / cooldownRounds / cooldownLeft`（含 `Math.max(0, ...)` 防负冷却），直接复用 `wuxia-world.bundle.json` 全部 26 招原味 `desc`，0 YAML 改动、0 PRNG 消耗；
   - `SkillTextItem.actives` 仅在含 `kind === 'martial'` 绝招时填充，准确反映 `unlocked` 状态，为 Wave 2 极简平铺与武学卡自带绝招行提供干净单一真源。

---

## 三、问题清单与签收结论

- **P0（阻断）**：0 项
- **P1（需修复后签收）**：0 项
- **P2（非阻断提醒）**：1 项
  - **`[V105-W1-D2-01]`（Wave 2 包体预算护栏）**：Wave 1 后 `code_gzip9 = 183,216 B`（距 `184,320 B` 红线余量 `1,104 B`），Wave 2 须切实执行 `#682` W2-4（物理删除旧 `combat_specials` 抽屉与 `singleSpecial` 特判、收敛重复按钮 JSX），将终版稳控在 `<= 183,200 B < 184,320 B`。
- **签收结论**：**`SIGN-OFF: PASS`**（准予封存 Wave 1 并推进 Wave 2 前端极简平铺绝招与战中说明开发）。
