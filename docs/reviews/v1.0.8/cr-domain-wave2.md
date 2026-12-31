# v1.0.8 Wave 2 独立领域 / 数值模型 / 单调性与武侠体验审查报告

- **审查角色**: `cr-domain-v2`（独立领域 / 武侠原味 / 英雄坛保真 / 数值与玩家体验 CR 专家）
- **审查对象**: `v1.0.8` Wave 2（`/ws` 任务 `20261231_v108_engine_active_pot_incentive`，`status=pending_review`，分支 `feat/v1.0.8-prominent-wuxia-guide`）
- **需求依据**: 群板 `#779`（切磋/决斗动态联动潜能、全链防双重发放、前期悬赏潜能平滑对齐、540 组单调性矩阵与 `Lv 10..240` 对账、严守 `< 184,320 B` 包体硬顶与 `SaveEnvelope v1` 兼容）
- **审查日期**: 2026-12-31
- **最终结论**: **`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 0`）

---

## 1. 变更范围、编码卫生与独立门禁实跑（一手证据）

### 1.1 范围边界与卫生

- **严格白名单核验**：`git diff --stat -- packages/engine/src/formulas.ts packages/engine/src/clock.ts packages/engine/src/stats.ts packages/engine/src/save.ts content/ pnpm-lock.yaml apps/mobile-web/vite.config.ts` 输出为空（**0 diff**）；Wave 2 仅触及授权文件：`packages/engine/src/combat.ts`、`packages/engine/src/bounty.ts`、`packages/engine/tests/v108-active-pot-incentive.test.ts`、`packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts` 与 `apps/mobile-web/src/ui/VersionUpdateBar.tsx`（1 处 4 字文案同步）。
- **编码与类型卫生**：5 份 Wave 2 变更/新增文件逐一检查均为 **UTF-8 无 BOM（`bom=False`）、LF（`crlf=False`）、`0` Emoji、`0` TS `any`**。

### 1.2 WSL 独立测试与门禁复跑（退出码 `0`）

| 门禁项 | 一手实跑结果 | 结论 |
| --- | --- | :---: |
| `./scripts/wsl-pnpm.sh --filter @wuxia/engine test` | **`19 passed (19)`，`132 passed (132)`**（含新增 `v108-active-pot-incentive.test.ts` 4/4） | PASS |
| `./scripts/wsl-pnpm.sh check:cleanroom` | `[CLEANROOM-OK] Scanned 154 file(s) under [packages, apps, content], 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:zero-graphics` | `[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 95 source/content file(s), 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK] code_gzip9=184172 B (< 184320 B; index-C3aDLQ49.css=4086B, index-Dx_TyY8E.js=180086B); world_gzip9=104735 B (<= 262144 B); sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.` / `[CAP-ARTIFACTS-OK] sw_files=0; total_files=5.` | PASS |

---

## 2. 全分段数值独立复算与单调性核验

### 2.1 悬赏潜能线性补强独立 Python 复算（`bounty.ts:319-322`）

公式由 `Math.max(120, Math.floor((110 + 0.7 * t^2 + 0.0038 * t^3) * scale))` 平滑升级为 `Math.max(120, Math.floor((110 + 18 * t + 0.7 * t^2 + 0.0038 * t^3) * scale))`（`rewardGold <= 15,000` 与 `rewardExp` 保持不变）。独立 Python 复算 `scale = 1.0` 与引擎实跑结果分毫不差：

| 分段 | 旧悬赏潜能基值 | 新悬赏潜能基值 | 增幅 | 1h切磋40场(潜能折合挂机) | 1h决斗30场(潜能折合挂机) | 1h悬赏18单(潜能折合挂机) | 经济阶梯判定 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| `Lv 10` (`r=1`) | `183` | `363` | `+98.4%` | `0.73h` | `1.47h` | `5.18h` | 严格递增 `< 23h` |
| `Lv 30` (`r=6`) | `842` | `1,382` | `+64.1%` | `0.99h` | `1.94h` | `5.68h` | 严格递增 `< 23h` |
| `Lv 60` (`r=12`) | `3,450` | `4,530` | `+31.3%` | `1.51h` | `2.97h` | `6.91h` | 严格递增 `< 23h` |
| `Lv 100` (`r=20`) | `10,910` | `12,710` | `+16.5%` | `2.03h` | `3.99h` | `8.66h` | 严格递增 `< 23h` |
| `Lv 150` (`r=30`) | `28,685` | `31,385` | `+9.4%` | `2.39h` | `4.71h` | `9.65h` | 严格递增 `< 23h` |
| `Lv 200` (`r=40`) | `58,510` | `62,110` | `+6.2%` | `2.68h` | `5.29h` | `10.57h` | 严格递增 `< 23h` |
| `Lv 240` (`r=48`) | `92,961` | `97,281` | `+4.6%` | `2.94h` | `5.80h` | `11.47h` | 严格递增 `< 23h` |

**数值体感评估**：
1. **前期痛点精准缓解、后期无通胀**：`Lv 10~60` 悬赏潜能提升 `+31.3% ~ +98.4%`，彻底改变早中期跑悬赏“经验够了但潜能明显偏瘦”的落差；`Lv 200`（`+6.2%`）与 `Lv 240`（`+4.6%`）波动均严格 `< 10%`，不破坏后期养成曲线。
2. **经济阶梯与休闲定位高度统一**：全分段严格维持 `0 < 切磋 < 决斗 < 悬赏 < 23h 挂机`；`Lv 30..240` 主动打 1 小时悬赏可换取 **`5.68h ~ 11.47h`** 挂机潜能（折合全天离线收益的 ~25%~50%），既有“上线手操一小时肉眼可见提速”的正反馈，又不逼肝、不废掉挂机主轴。

### 2.2 切磋/决斗潜能单调性、防双发与反作弊核验（`combat.ts`）

1. **统一单一出口防双发（`combat.ts:319-324, 500-502, 2150`）**：
   - `computeCombatGrowthSettlement` 在 180s 同人熟悉衰减（`SPAR_FAMILIARITY_EXP_MULT = 0.55`）作用于 `expGain` **之后**计算 `potGain`：
     - `tier === 'none' || expGain <= 0` => `0`；
     - `outcome === 'duel_win'` => `Math.max(npc.combat_stats.pot_reward ?? 0, Math.round(expGain * 0.65))`；
     - `spar` 全档与 `duel` 非胜档 => `Math.round(expGain * 0.45)`；
   - `applyCombatGrowthInPlace` 统一执行 `state.player.potential += settlement.potGain`，并彻底删除 `grantDuelRewardsInPlace` 中原有的 `cs.pot_reward` 累加与文案；经高/低/0 `pot_reward` 三类 NPC 在 non-killable 胜、killable `spare`、`kill` 三路径实测，均严格单次发放且不重复播报。
2. **540 组单调性与反作弊全闭环**：
   - `none` 严格 `0` 经验 `0` 潜能；
   - `0 <= effort <= glancing <= pen2 <= pen10 <= win` 在切磋与决斗双模式 540 组组合全通过，`duelWinExp >= 2` 时 `sparWinPot < duelWinPot` 且 `pen10Pot < duelWinPot` 270 组跨模式严格成立；
   - Lv1 1 回合送死上限严守 `exp <= 6`、`pot <= 3`；180s 熟悉衰减同步缩放经验与潜能；切磋仍严守 `0` 银两、`0` 掉落；`SaveEnvelope v1` 与 `WXM1` 100% 向后兼容。

---

## 3. 武侠直觉与文案审阅

- **战后结算播报（`combat.ts:441-450`）**：
  - `potGain > 0` 时统一于实战经验后紧跟 ` · 潜能 +${potGain}`（如 `历练：实战经验 +76 · 潜能 +49 · 武功进度：...` / `历练：实战经验 +35 · 潜能 +16（切磋·招路渐熟） · 武功进度：...`）；
  - `potGain === 0` 时省略潜能字段，杜绝 `潜能 +0` 噪音，直白清爽、0 冗余、0 Emoji。
- **《玩法指南》同步（`VersionUpdateBar.tsx:203`）**：
  - 切磋条目微调为 `切磋战后回满且涨经验与武功进度，越级破防感悟更深，亦涨潜能；决斗分生死、胜恶徒赏丰`，4 字精准同步新机制，自然顺口，且未破坏既有文案断言与包体红线（`code_gzip9 = 184,172 B < 184,320 B`）。

---

## 4. 问题分级清单与签收意见

- **P0（阻断）**: 0 项。
- **P1（需改）**: 0 项。
- **P2（观察）**: 0 项。

**Wave 2 独立领域 / 数值 / 文案 CR 结论：`SIGN-OFF: PASS`**。数值模型扎实、全分段阶梯合理、防双发与反作弊严谨、文案自然克制、门禁与 `< 184,320 B` 包体全绿，准予封存 Wave 2 并推进 `v1.0.8` 最终发版收口。
