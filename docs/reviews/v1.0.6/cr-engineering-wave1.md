# v1.0.6 Wave 1 Independent Engineering CR Report

- **Target Version / Wave**: `v1.0.6` Wave 1 (Engine Single-Source: `R1` Special FP Label, 7-Case Actionable Rejection Guidance & Concise Inner-Force Hint + `R3` Plain `武功进度（免耗潜能）` Settlement Copy)
- **Branch**: `feat/v1.0.6-entry-slots-and-special-ux` (based on `main @ 94490413e545`)
- **Workspace Task**: `20261231_v106_engine_special_guidance_and_progress_wording` (`rev=2`, `status=pending_review`)
- **Reviewer**: `cr-engineering-v2` (Independent Engineering Architecture / Gates / Package Size / Single-Source Equivalence CR)
- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 1` non-blocking Wave 2 guardrail)

---

## 1. Scope, Repository Hygiene & Workspace Integrity

| Check Item | Expected | Observed | Status |
|---|---|---|---|
| Wave 1 modified / added engine files | Strictly inside `packages/engine/src/{combat,queries}.ts` + `packages/engine/tests/**` | `4` files (`packages/engine/src/combat.ts` `+27/-6`, `packages/engine/src/queries.ts` `+168/-235`, `packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts` `+7/-0`, new `554`-line `packages/engine/tests/v106-special-guidance-and-progress-wording.test.ts`) | `[PASS]` |
| Out-of-scope Wave 1 diff (`apps/**`, `content/**`, `packages/content-schema/**`, `packages/engine/src/{formulas,clock,bounty,stats,save,...}.ts`, `package.json`, `pnpm-lock.yaml`, `scripts/**`, `vite.config.ts`) | `0` diff | `0` diff (`anping-demo` `sha256=9a356704a90a...`, `wuxia-world` `sha256=30af1b7aafee...`) | `[PASS]` |
| Source-level banned legacy jargon in `packages/engine/src/*.ts` | `0` hits for `内力需`, `内需`, `熟练：` | `0` hits across all engine source files | `[PASS]` |
| Encoding & line endings across all Wave 1 files + docs | UTF-8 without BOM + LF (`\n`) | `0` BOM, `0` CRLF | `[PASS]` |
| Zero-Emoji / Zero-Graphics / Cleanroom / TypeScript strictness | `0` Emoji, `0` graphics, `0` IP violations, `0` `any` | `0` Emoji, `0` graphics, `149` files cleanroom `0` violations, `0` `any` / `@ts-ignore` | `[PASS]` |
| `/ws` isolated panel health (`ws.py doctor` & `board --check`) | `0 errors, 0 warnings`, `47/47` sealed (`0444`) + `1` active (`pending_review`) | `Doctor OK: 0 errors, 0 warnings.` / `BOARD.md is in sync.` | `[PASS]` |

---

## 2. Independent WSL Full-Gate Execution Matrix

All Wave 1 gates were executed independently inside `WSL Ubuntu-24.04` (`/mnt/d/projects/wuxia-mud`, Node `v22.22.3`):

| Gate Command | Observed Result | Verdict |
|---|---|---|
| `pnpm -r typecheck` | `4/4` projects (`@wuxia/content-schema`, `@wuxia/engine`, `@wuxia/cli-runner`, `@wuxia/mobile-web`) `0` errors | `[PASS]` |
| `pnpm lint` & `pnpm -r lint` | Root + `4/4` projects `0` errors, `0` warnings | `[PASS]` |
| `pnpm --filter @wuxia/content-schema test` | `5/5` files, `30/30` tests `100%` green | `[PASS]` |
| `pnpm --filter @wuxia/engine test` | **`18/18` files, `128/128` tests `100%` green** (incl. `v106-special-guidance-and-progress-wording.test.ts` `4/4` & `v104-combat-growth-and-skill-clarity.test.ts` `5/5`) | `[PASS]` |
| `pnpm --filter @wuxia/cli-runner test` | `3/3` files, `7/7` tests `100%` green | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web test` | `14/15` files, `77/78` tests green; **sole failure** is the documented Wave 2 legacy assertion `v105-flat-specials-and-combat-help.test.tsx:220` expecting `内需42` while already receiving `绝太和护脉内力38/42` from the updated engine single source (`requirements-spec.md` §6) | `[PASS (Expected W2 Sync)]` |
| `pnpm content:balance-check` | `[BALANCE-GATE-OK]` Gate-M4 / Gate-M5 / Gate-M6 all passed (`bouts=514, draws=0 (0.00%), anomalies=0`, `medianDPS=355.3`, `literacy 0->180 gold=180700`) | `[PASS]` |
| `pnpm check:cleanroom` & `pnpm check:zero-graphics` | `149` files `0` cleanroom violations; `5` manifests + `94` files `0` graphic violations | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:pwa` + `pnpm check:pwa-artifacts -- --pwa` | `[PWA-ARTIFACTS-OK]` **`code_gzip9 = 183,315 B`** (`<= 183,350 B < 184,320 B`; `index-DN4aAfED.js = 179,108 B`, `index-TM4VIKcV.css = 4,207 B`, `+138 B` vs `v1.0.5` baseline `183,177 B`, `1,005 B` below `184,320 B` hard ceiling); `world_gzip9 = 104,735 B`; `sw_sri = 6/6 sha256 verified`; `zod_leaks = 0` | `[PASS]` |

---

## 3. Code & Architectural Equivalence Audit

### 3.1 `R1` Single-Source Special FP Label, 7-Case Rejection Copy & Side-Effect Purity

- **`selectCombatTextDeck` (`packages/engine/src/queries.ts:895-923`)**:
  - Preserves exact 5-tier disable priority (`blockedByDisarm > playerStunRounds > learnedLv < unlock_level > cd > 0 > fp < fp_cost`) while upgrading `内力需${move.fp_cost}` to `内力${state.player.fp}/${move.fp_cost}` (e.g. `内力0/20`, `内力38/42`).
- **`resolveCombatSpecialInPlace` (`packages/engine/src/combat.ts:2570-2619`)**:
  - Matches `requirements-spec.md` §4.1.2 character-for-character across all 5 rejection classes (7 player states): stunned (`余 N 合` + `跳过本合`), under-level (`需【…】达 N 级解锁（当前 M 级）`), disarmed (`战后自动取回兵刃`), cooldown (`还需 N 回合才可再次施放`), and 3-way insufficient FP (`maxfp < fp_cost` without equipped sect force -> `在「武学」装配内功心法，再去「休整 → 打坐修内」`; `maxfp < fp_cost` with equipped sect force -> `当前上限 M` + `去「休整 → 打坐修内」提升内力上限`; `maxfp >= fp_cost` depleted -> `内力已耗，战后在「休整」打坐回气或客栈休息即可回满`).
  - All rejection paths return via `rejectCombat(...)` prior to `state.player.fp -= move.fp_cost`, PRNG draws, or round mutation; verified `0` mutation on `state`, `rngState`, `virtualTimeSec`, `player`, and `activeCombat`.
- **`selectNextStepHint` Concise Inner-Force Prefix (`packages/engine/src/queries.ts:2210-2252`)**:
  - Single-pass O(skills × actives) scan computes `minSpecialFpCost` over unlocked martial specials (`mv.kind === 'martial' && mv.fp_cost > 0 && entry.level >= mv.unlock_level`), setting `spLead = '绝招需内力，'` only when `minSpecialFpCost > 0 && p.maxfp < minSpecialFpCost`.
  - Sits cleanly inside priority slot 5 (never preempting injury recovery, bounty turn-in, or `potential >= 20` present-teacher learning), adds non-safe-zone (`回安全区点右下「休整 → 打坐修内」即可修出内力`), no-teacher fallback (`先学内功心法再打坐修内`), and honest low-force-cap guidance (`p.maxfp >= d.fullFp` -> `先升内功再打坐修内`), and yields byte-for-byte identical strings to `v1.0.5` whenever `needsSpecialFp === false`.

### 3.2 `R3` Post-Combat `武功进度（免耗潜能）` Unification (`packages/engine/src/combat.ts:428-443`)

- Extracts `skPart = shownTokens.length > 0 ? \` · 武功进度（免耗潜能）：\${shownTokens.join('、')}\${overflowText}\` : ''` across all 5 non-`none` growth tiers (`effort`, `glancing`, `penetrated`, `spar_win`, `duel_win`).
- Front-loading `（免耗潜能）` before `：` prevents double-parenthesis collisions with `（突破 N 级！）`, `（已触上限）`, and `等N门`, while cleanly omitting the suffix when `shownTokens.length === 0`.
- `SaveEnvelope v1` (`CURRENT_SAVE_SCHEMA_VERSION = 1`), `WXM1` round-trip encoding, and all combat math/formulas remain 100% untouched.

### 3.3 Line-by-Line Truth-Table Audit of `queries.ts` Bundle-Tightening Refactorings

All 9 size-reduction hunks in `packages/engine/src/queries.ts` (`-67` net lines, keeping Wave 1 delta to `+138 B` gz9) were verified line-by-line for edge-case equivalence:

1. `selectStatusHeader` (`fmtRes`): Exact string equivalence across `< 10000` and `>= 10000` compact thresholds and optional suffixes (`injuredTag`, `fpPlusTag`, `mpPlusTag`).
2. `buildNpcShopVM`: `disabledReason` is strictly non-empty string or `undefined`; `canBuy: !disabledReason` and conditional property spread preserve exact object shape.
3. `buildNpcForgeVM`: `canForge` and `canReforge` explicitly retain `&& forgeCondMet` alongside `&& !forgeDisabledReason` / `&& !reforgeDisabledReason`, preventing truthy inversion even if `formatForgeConditionUnmetReason` ever returned `undefined`.
4. `evaluateTeachableSkill`: `canLearn: blockedBy === null` matches all 8 blocking branches 1:1.
5. `selectCombatTextDeck`: Preserves exact 5-way priority chain and conditional `disabledReason` spread.
6. `selectSkillsTextList`: `hardBlockedReason`, `practiceBlockedReason`, and `studyPotBlockedReason` are strictly non-empty strings or `undefined`; `canPractice` / `canStudyPot` booleans match 1:1.
7. `selectInventoryTextList`: `expReq = sk && sk.slot_category !== 'knowledge' ? computeExpGateForSkillLevel(currentLevel) : 0` with `expReq > 0 && effExp < expReq` is mathematically equivalent to the prior branch for all non-negative `effExp >= 0` (`computeExpGateForSkillLevel(0) === 0`).
8. `selectSectAffinityHints`: 3-way `fit` ternary (`ideal` / `mismatch` / `possible`) and `hint` lookup match the prior 4-branch `if/else` across all `(rules.length, metCount, hard_innate_gate)` combinations.
9. `selectRestMenuPreview`: `healEnabled = !healDisabledReason` and `restEnabled = !restDisabledReason` match all 6/6 branches identically.

---

## 4. Findings & Wave 2 Guardrail

- **`P0` (Blocking)**: `0`
- **`P1` (Major)**: `0`
- **`P2` (Non-Blocking Wave 2 Engineering Guardrail — `[V106-W1-E2-01]`)**:
  - **Bundle Budget & Multi-Slot Invariant Guardrail for Wave 2**: Wave 1 lands at `code_gzip9 = 183,315 B` (`1,005 B` headroom below `184,320 B`). Wave 2 (`R1 ~ R6` frontend) must execute `S1 ~ S5` structural deduplication (`requirements-spec.md` §5.3) to keep `code_gzip9 <= 183,500 B` (target `<= 183,200 B`), sync the 5 listed frontend test files (including `apps/mobile-web/tests/v105-flat-specials-and-combat-help.test.tsx:220`), and strictly enforce `R6-INV-1` (by-value `targetSlot` capture + `flushPendingSaveNow` prior to any slot switch/create/import/delete), `R6-INV-2` (per-slot `wallIdle` cursor reset on slot overwrite/create/import/delete), `R6-INV-3` (`future_locked` protection on all write/delete paths), and `viewport-smoke.mjs`'s 4 layout invariants.

---

## 5. Final Sign-Off

- **Wave 1 Engineering Gate Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 1` non-blocking Wave 2 guardrail)
- Ready for `@coordinator` to seal `20261231_v106_engine_special_guidance_and_progress_wording` (`48/48` Sealed) and launch `v1.0.6` Wave 2.
