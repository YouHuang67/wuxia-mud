# v1.0.9 Wave 1 独立领域 / 武侠玩法 / 出师转派平衡与文案审查报告

- **审查角色**: `cr-domain-v2`（独立领域 / 武侠原味 / 英雄坛保真 / 玩法体验与平衡 CR 专家）
- **审查对象**: `v1.0.9` Wave 1（`/ws` 任务 `20261231_v109_sect_graduation_and_transfer`，`rev=3`，分支 `feat/v1.0.9-sect-graduation`，基线 `main` `377a08a` = `v1.0.8`）
- **需求依据**: 群板 `#815` 与规格书 [v109-sect-graduation-and-transfer-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v109-sect-graduation-and-transfer-spec.md)（青出于蓝·切磋胜师出师、同派 2/3 阶门槛与花间平转、跨派改投禁跳级、旧武学保留与旧师停授、`max_learned_skills=50`、散人直入六派与回头重拜、跨派满配宗师平衡回归、`code_gzip9 < 184,320 B`）
- **审查日期**: 2027-01-01
- **最终结论**: **`SIGN-OFF: PASS`**（`P0 = 0`、`P1 = 0`、`P2 = 0`）

---

## 1. 范围边界、编码卫生与独立门禁复跑（一手证据）

### 1.1 范围边界与卫生

- **禁区零改动核验**：`package.json`（5 份）、`pnpm-lock.yaml`、`CHANGELOG.md`、`apps/mobile-web/vite.config.ts`、`packages/content-schema/dist/anping-demo.bundle.json` 均 **0 diff**。
- **智慧隔离 `anping-demo` 字节冻结**：实现方通过 `content/bundles.yaml:17` 将 `wuxia-world` 专属 `balance_overrides.character.max_learned_skills` 升至 `50`，保持 `content/core/balance.yaml` 为 `20`，既彻底消除跨派技能上限卡死，又完美守住 `anping-demo` 字节冻结。
- **全量编码卫生**：全部 Wave 1 变更/新增源码、内容与测试文件扫描结果为 **`0` BOM、`0` CRLF、`0` Emoji、`0` TS `any`**。

### 1.2 WSL 独立测试与门禁复跑（退出码 `0`）

| 门禁项 | 一手实跑结果 | 结论 |
| --- | --- | :---: |
| `./scripts/wsl-pnpm.sh --filter @wuxia/engine test` | **PASS**（20 测试文件、137 用例全绿，含新增 `v109-sect-graduation-and-transfer.test.ts` 5/5） | PASS |
| `./scripts/wsl-pnpm.sh content:balance-check` | **`[BALANCE-GATE-OK]`**：`610/610` 场（含新增 Gate-M5E 跨派满配宗师 96 场），`draws=0 (0.00%)`，`anomalies=0` | PASS |
| `./scripts/wsl-pnpm.sh check:cleanroom` | `[CLEANROOM-OK] Scanned 155 file(s) under [packages, apps, content], 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:zero-graphics` | `[ZERO-GRAPHICS-OK] Audited 5 manifest(s) and 95 source/content file(s), 0 violations.` | PASS |
| `./scripts/wsl-pnpm.sh check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK] code_gzip9=184141 B (< 184320 B，余量 +179 B，较 v1.0.8 净降 153 B; index-C5fkLzO7.js=180022B, index-CV_5ryib.css=4119B); world_gzip9=104922 B (<= 262144 B); sw_sri=6/6 sha256 verified (0 mismatches); zod_leaks=0.` / `[CAP-ARTIFACTS-OK] sw_files=0; total_files=5.` | PASS |

---

## 2. 编译成品 `wuxia-world.bundle.json` 全 19 位师父与 5 本秘籍一手逐项核验

直接解析编译后的 `packages/content-schema/dist/wuxia-world.bundle.json` 逐条校验全部 25 个 `join_sect` 分支与 5 本秘籍：

1. **全局旧锁词清零**：`不可再转投 = 0`、`不可转投 = 0`、`终身不可拜师 = 0`、`免耗潜能 = 0`；`balance.character.max_learned_skills = 50`。
2. **6 大门派 1 阶师父（6 初入 + 6 改投 = 12 分支）**：
   - 全部 `join_*` 均采用 `visibility: teacher == 'none'`（同步放行无门派 `sect_none` 与未拜师的 `sect_xiaoyao` 逍遥散人）；
   - 全部 `transfer_*` 均采用 `visibility: teacher != 'none' && sect != 'sect_X'`、`enable: flag_grad_cur == true`；
   - 八卦门（`join_bagua` / `transfer_bagua`）与花间阁（`join_huajian` / `transfer_huajian`）均严格保留 `gender == 'male'` / `'female'` 门派特色规矩。
3. **7 位 2 阶长老与 6 位 3 阶掌门（13 个升拜/回拜分支）**：
   - `visibility` 精准设为 `teacher != self && (sect == sect_X || flag_p*_trial_done == true)`：既严防从未入过该派的外人跨派跳级直拜长老/掌门，又支持已过本派试炼的回流老弟子在出师后直接重拜原高师；
   - 全部 2 阶 `enable` 严格对齐：`flag_grad_cur == true` + 本派试炼 + 前置门派武学 `>= 50` + `exp >= 30,000`（八卦/花间含性别校验，花间苏晚词/桑飞虹平转通畅）；
   - 全部 3 阶 `enable` 严格对齐：`flag_grad_cur == true` + 核心门派武学 `>= 100` + `exp >= 120,000` + `maxfp >= 800~1000` + 核心主属性 `>= 26`（赤莲教含试炼、八卦/花间含性别）。
4. **5 本秘籍与前端文案同步**：
   - 全部 5 本秘籍（`item_manual_shenfa_scroll` / `pojun_fist` / `chisha_remnant` / `yangyuan_tome` / `duanchao_manual`）均保留 `逍遥散人` 契约字样并顺畅注明 `（日后仍可拜入六派）`；
   - `apps/mobile-web/src/ui/VersionUpdateBar.tsx:188`：《玩法指南》同步为 `拜六派或读秘籍自立「逍遥散人」；胜现任师父出师可升拜或改投他派，旧武学保留`，凝练直白；
   - `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:586`：研读确认提示同步为 `未拜师研读《...》将自立「逍遥散人」（日后仍可拜入六派），确认？`，彻底打消玩家误锁焦虑。

---

## 3. 引擎状态机闭环、武侠原味与 Gate-M5E 跨派平衡核验

1. **反作弊与状态清晰度（`effects.ts` / `combat.ts` / `conditions.ts`）**：
   - `effects.ts:948-954`：`join_sect` 更换师父时立即 `delete state.flags['flag_grad_cur']`，杜绝拜前历史胜场免战自动出师；
   - `combat.ts:2205-2209`：`markTeacherGraduatedInPlace` 统一覆盖 `spar_win` 与 `duel_win`，仅在 `state.player.teacherId === npc.id && !state.flags['flag_grad_cur']` 时置位并一次性追加白话印证：`【出师印证】已(切磋)胜过师尊【<师名>】出师，可升拜高师或改投他派！`（重复切磋不刷屏）；
   - `conditions.ts:278-283`：未出师时自动以当前师父真名格式化大白话阻断原因 `需先切磋胜过现任师父【<师名>】出师`，零技术键名泄漏。
2. **Gate-M5E 跨派满配宗师平衡实测（96 场回归局）**：
   - **宗师 A（寒梅六剑 + 赤莲侠义录 + 嗜血劲 + 两仪内功）**：对 6 大掌门 `winRate=94%, avgRounds=7.3`（36 场）；对黑衣剑尊 `100%, 13.3合`；对明心禅师 `100%, 14.8合`；
   - **宗师 B（八卦开山刀 + 赤莲侠义录 + 嗜血劲 + 赤莲护元功）**：对 6 大掌门 `winRate=100%, avgRounds=7.3`（36 场）；对黑衣剑尊 `100%, 14.0合`；对明心禅师 `100%, 11.2合`；
   - 结论：跨派博采众长带来良性构筑乐趣与高成就感，同时对掌门仍需 ~7.3 合、对归墟双 Boss 仍需 ~11.2~14.8 合真刀真枪过招，绝无秒杀割草或数值崩坏，完美守住「自由度 + 挑战性」平衡。

---

## 4. 问题分级清单与签收意见

- **P0（阻断）**: 0 项。
- **P1（需改）**: 0 项。
- **P2（观察）**: 0 项。

**Wave 1 独立领域 / 武侠体验 / 平衡 CR 结论：`SIGN-OFF: PASS`**。规则完整落地、全 19 师父与 5 秘籍精准闭环、跨派平衡 610 场零异常、包体逆势净降 `153 B`（`184,141 B < 184,320 B`），准予进入 `v1.0.9` Wave 2 发布冻结阶段。
