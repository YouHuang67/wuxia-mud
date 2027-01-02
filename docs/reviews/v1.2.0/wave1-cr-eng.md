# v1.2.0 Wave 1 独立工程与架构红队审查报告（CR-ENG · R1 + R2 + R3 终审）

- **审查对象**：`@v120-wave1-core` Wave 1 R3 终版交付（板报 `#1330`；遵循 `#1316` / `#1318` 方案 A / `#1320` / `#1321` Spec v1.2 / `#1327`）
- **审查基准**：[v120-design-spec.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-design-spec.md)（v1.2）、[v120-data-tables.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-data-tables.md)、[v120-control-ledger.md](file:///D:/projects/wuxia-mud/docs/plans/v1.2.0/v120-control-ledger.md)（v1.2）、[wave0-cr-eng.md](file:///D:/projects/wuxia-mud/docs/reviews/v1.2.0/wave0-cr-eng.md)
- **审查方式**：严格只读源码/YAML/测试，独立重跑全套 WSL 门禁 + 全仓 66 份单测 + `/ws doctor` + 静态/卫生/SHA-256 审计 + 逐行 R3 diff 核查
- **历轮结论**：
  - R1：`FAIL (P0=3, P1=3, P2=2)`（已于 R2 全部清零）
  - R2：`FAIL (P0=1, P1=2, P2=1)`（已于 R3 全部清零）
- **最终签字**：**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0, P2=1)`**（准予封单 Wave 1 并拉起 Wave 2 五组并行创作）

---

## 1. Wave 1 R3 独立门禁终验总表（全部 exit=0）

| 门禁 / 核查项 | R3 独立复验实测结果 | 判级 |
|---|---|---|
| `pnpm -r typecheck` | `4/4` 包通过（`content-schema` / `engine` / `cli-runner` / `mobile-web`） | PASS |
| `pnpm lint` (`eslint .`) | `0` errors / `0` warnings | PASS |
| `pnpm content:lint` | `anping-demo` (`3/2/8/6/2`, `hash=9a356704a90a`) & `wuxia-world` (`44/63/49/84/59`, `hash=3943d3678368`) | PASS |
| `anping-demo.bundle.json` 字节冻结 | SHA-256 `BBE50409ECEDD22A8B3374C32732B2BCD81912ED871B691E52CB15B646038CB6`（`0` diff） | PASS |
| 禁改区 & 既有 63 份单测 & API 命名 | `0` 禁改区改动（`vite.config.ts` / `pnpm-lock.yaml` / `content/core/**` / `content/packs/anping_demo/**` / `apps/cli-runner/**`）；`0` 既有 63 份测试改动；`0` 公开导出 API 改名（`formulas.ts` / `stats.ts` `0` diff，`protocol-types.ts` 仅新增 `+11` 行）；变更文件 `29` 个 | PASS |
| 文件卫生 & `patches.yaml` | `39` 个非文档变更/新增文件 `0` BOM / `0` CRLF / `0` Emoji；`patches.yaml` 对 `HEAD` 严格纯追加（`world_copy.x` 长度 `525`）；`mkPack` / `w(...)` / `'已处理'` / `'提示'` = `0` | PASS |
| `pnpm check:pwa-artifacts -- --all` | `code_gzip9=189,610 B`（`<= 190,000 B` Wave 1 软线，`< 192,512 B` 188 KiB 硬红线，余量 **`+2,902 B`**；`css=4,604 B` + `js=185,006 B`）；`world_gzip9=148,384 B`（`<= 262,144 B`）；`sw_sri=6/6`；`zod_leaks=0`；`CAP=5/0` | PASS |
| `pnpm check:social-banter -- --seed-mode --sample 10` | `[V120-GATE-OK]`：`L1=63+24+2/12ties/20deeds/10hubs`、`L2=1460 (0 ghost)`、`L3A=9945 (0 Red-01..15 & 0 RED02A_AGELESS_ADDR_LEAK)`、`L3B=601/19`、**`L4=407 real bouts`**（含 4/4 真实隔离护镖决斗 + bit 19 + 0 PRNG 漂移）；`#02/#07` 均已自然输出 `小崽子年纪轻轻就敢拦路，今天叫你长长记性！` | PASS |
| `pnpm content:balance-check` | `Gate-M6 786/0/0` + `Gate-M5F 92/0/0`；**`duel·classic_free vs 明心禅师: inhales=79`**（与 `v1.1.6` / Wave 0 位级 100% 一致，0 PRNG 漂移） | PASS |
| 全仓单测（66 文件） | `66/66` 文件 / `406/406` 用例 100% 全绿：`content-schema` `7/39`（`16.41s`，`v120-social-banter-schema.test.ts` `1.65s`）、`engine` `30/227`（`15.31s`，`v120-social-banter-engine.test.ts` `5/5` `904ms`）、`cli-runner` `4/9`（`6.98s`）、`mobile-web` `25/131`（`90.18s`，`v120-social-banter-ui.test.tsx` `4/4` `200ms`） | PASS |
| `pnpm --filter @wuxia/mobile-web test:viewport` | `VIEWPORT_SMOKE_OK`（`360x780@2x`，`consoleErrors=0`，`pageExceptions=0`，`graphicCount=0`，`wxm1Length=1094`） | PASS |
| `cli-runner --bundle demo` & `cleanroom` / `zero-graphics` | R2 实机复跑 `demo` 全指令 100% 干净自然中文（R3 仅微调 `banter.ts` / `combat.ts:L750` / `queries.ts:L633`，不影响 `anping-demo` 路径）；`cleanroom` `185/0`、`zero-graphics` `105/0` | PASS |
| `/ws doctor` | `Doctor OK: 0 errors, 0 warnings.` | PASS |

---

## 2. R2 三项阻断缺陷 R3 实盘核销（100% CLOSED）

| R2 缺陷编号 | R3 实盘修复锚点与一手验证证据 | 状态 |
|---|---|---|
| `W1-CR-R2-P0-01`（联动 `W1-PM-R2-P0-01`） | [banter.ts](file:///D:/projects/wuxia-mud/packages/engine/src/banter.ts#L166-L170)、[#L226](file:///D:/projects/wuxia-mud/packages/engine/src/banter.ts#L226)：`fmtLine` 接入 `shocked` 参数，对 `sc && sc[7] === 'ageless' && sc[0] !== 4 && sc[0] !== 5 && sc[0] !== 2 && !shocked` 按肉眼 `sc[6] <= 28 ? 'youth' : 'adult'` 查表；[check-v120-social-banter.mjs](file:///D:/projects/wuxia-mud/scripts/check-v120-social-banter.mjs#L277-L280) 新增 `RED02A_AGELESS_ADDR_LEAK` 守卫，[v120-social-banter-engine.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v120-social-banter-engine.test.ts#L609-L629) 覆盖 3 性别 × `黑风悍匪/凌霜教习/孙二屠夫` 及高眼界 `苏晚词` / `ms_shock` 正反向断言；实跑 `--sample 10 #07` 为 `翻山虎：「小崽子年纪轻轻就敢拦路，今天叫你长长记性！」` | **CLOSED** |
| `W1-CR-R2-P1-01`（联动 `W1-PM-R2-P1-01`） | [combat.ts](file:///D:/projects/wuxia-mud/packages/engine/src/combat.ts#L750-L751) `buildPostCombatChoiceBlock(..., readOnly = false)` 透传 `readOnly` 至 `resolveCombatBanter`；[queries.ts](file:///D:/projects/wuxia-mud/packages/engine/src/queries.ts#L633) `selectCombatTextDeck` 传 `true`；[v120-social-banter-engine.test.ts](file:///D:/projects/wuxia-mud/packages/engine/tests/v120-social-banter-engine.test.ts#L597-L605) 双调校验 `extensions._br` 零变异且台词完全幂等 | **CLOSED** |
| `W1-CR-R2-P1-02`（护镖死循环修复） | [check-v120-social-banter.mjs](file:///D:/projects/wuxia-mud/scripts/check-v120-social-banter.mjs#L618-L667)：移除 `nd.npcs` 误跳过，直接调用 `startCombatInPlace(cur, eid, 'duel', reg)` + `'COMBAT_POST_CHOICE'` 跑完 4 场隔离护镖决斗，强制校验 `escortChecked === 4`（实跑 `L4=407 real bouts`）、`defeatedCount >= 1`、`m === undefined`、`percept !== 'recognize_victor'` 与 `escort_bandit_4` 置位 `bit 19` | **CLOSED** |

---

## 3. R1 全部 6 项 P0/P1 历史闭环汇总（均已于 R2 核销且 R3 无回归）

- **`W1-CR-P0-01`（PRNG 守恒）**：`combat.ts:L1020-L1059` 延迟 `runPhys()`，`duel·classic_free vs 明心禅师: inhales=79` 保持 0 漂移。
- **`W1-CR-P0-02`（`LAW-120-05` 兜底）**：`mkPack` / `w(...)` / `'已处理'` / `'提示'` 全面清零，`social.ts:L170` 回退 `'神秘高人'`，`cli-runner --bundle demo` 100% 可读中文。
- **`W1-CR-P0-03`（死接线与 `reg`）**：`settlements.{dr,dw,drw}` 全部接入，`selectCombatTextDeck` 传入 `reg` 且只读零变异。
- **`W1-CR-P1-01`（核心社交/喊话/存档语义）**：`AWE_ST` 精确 `Set`、`save.ts:L266` 精确 4 键剥离、非枢纽新事迹进房闲言 + `fmtOut` 经 `resolveEffectiveTone`、`talk_open` 预过滤保留重逢规则、`b16` 借 `bM & 0x80000` 仅真放 Lv60+ 跨派绝招置位且不被 `shk` 拦截。
- **`W1-CR-P1-02`（API 命名与 Spec v1.2 包体）**：0 公开导出 API 改名，`social.ts`（393 行）/ `banter.ts`（308 行）结构精简，`code_gzip9=189,610 B <= 190,000 B < 192,512 B`。
- **`W1-CR-P1-03`（5 层离线门禁）**：L1~L5 全部补齐并通过，护镖 4 场已实质执行（`L4=407`）。

---

## 4. P2 非阻断记档（1 项）

- **`W1-CR-R2-P2-01`**：
  - `packages/engine/src` 保留的 `9` 处拒绝态 `'暂不可用'` 兜底系 Wave 0 原封继承（0 新增退化，不影响 `anping-demo` 正常流程）；
  - `.github/workflows/deploy.yml` 尚未接入 `pnpm check:social-banter`，按计划留待 Wave 2 全量文案落地后挂载非 `--seed-mode` 正式门禁。

---

## 5. 最终签字结论

**`WAVE1-SIGN-OFF: PASS (P0=0, P1=0, P2=1)`**

Wave 1 双阶段 Schema + 6 分片合并 + `social.ts` / `banter.ts` 引擎与存档接线 + 3 主题轻 UI + 5 层离线机检门禁均已全部达标，与 `@req-align-auditor`（`#1331`）达成双路一致 PASS，正式放行封单 Wave 1 并启动 Wave 2 五组并行创作！
