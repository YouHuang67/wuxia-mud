# v1.0.5 Wave 1 Independent Engineering CR Report

- **Target Version / Wave**: `v1.0.5` Wave 1 (`W1-1` Cubic Idle Clock + `W1-2` Strictly Monotonic `Patch M1~M3` Combat Growth & `basic_force` Proficiency Symmetry + `W1-3` Cubic Bounty Rewards + `W1-4` Read-Only Combat Specials & Skill Actives VM + `W1-5` Cross-Package Regression Suite)
- **Branch**: `feat/v1.0.5-exp-pacing-and-combat-ui` (based on `main` `8cdedf9ac584`, tag `v1.0.4`)
- **Workspace Task**: `20261231_v105_engine_exp_pacing_and_specials_vm` (`rev=3`, `status=open`)
- **Reviewer**: `cr-engineering-v2` (Independent Engineering Architecture / Gates / Package Size / Math & Anti-Arbitrage CR)
- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 2` non-blocking synthetic/Wave 2 handoff notes)

---

## 1. Scope, Repository Hygiene & Workspace Integrity

| Check Item | Expected | Observed | Status |
|---|---|---|---|
| Modified / added files | Strictly inside Wave 1 `/ws` scope (`packages/engine/{src,tests}/**` + 3 whitelisted frontend idle-rate test files) | `11` files (`5` in `packages/engine/src/**`, `2` modified + `1` added in `packages/engine/tests/**`, `3` idle-rate test constants in `apps/mobile-web/tests/**`) | `[PASS]` |
| Out-of-scope file diff (`content/**`, `packages/content-schema/**`, `apps/mobile-web/src/**`, `package.json`, `pnpm-lock.yaml`) | `0` diff | `0` diff (`OUT_OF_SCOPE = []`, `anping-demo` `sha256=9a356704a90a...`, `wuxia-world` `sha256=30af1b7aafee...` byte-identical) | `[PASS]` |
| Encoding & line endings across all changed/new files | UTF-8 without BOM + LF (`\n`) | `0` BOM, `0` CRLF | `[PASS]` |
| Zero-Emoji / Zero-Graphics / Cleanroom policy | `0` Emoji, `0` graphics, `0` IP violations | `0` Emoji, `0` graphics, `147` files cleanroom `0` violations | `[PASS]` |
| TypeScript strictness | `0` `any`, `0` `@ts-ignore` / `@ts-expect-error` | `0` occurrences across all `11` changed/added files | `[PASS]` |
| `/ws` isolated panel health (`ws.py doctor` & `board --check`) | `0 errors, 0 warnings`, `44/44` sealed + `1` active | `Doctor OK: 0 errors, 0 warnings.` / `BOARD.md is in sync.` | `[PASS]` |

---

## 2. Independent WSL Full-Gate Execution Matrix

All commands were executed independently inside `WSL Ubuntu-24.04` (`/mnt/d/projects/wuxia-mud`, Node `v22.22.3`) with `set -euo pipefail`:

| Gate Command | Observed Result | Verdict |
|---|---|---|
| `pnpm -r typecheck` | `4/4` projects (`@wuxia/content-schema`, `@wuxia/engine`, `@wuxia/cli-runner`, `@wuxia/mobile-web`) `0` errors | `[PASS]` |
| `pnpm lint` & `pnpm -r lint` | Root + `4/4` projects `0` errors, `0` warnings | `[PASS]` |
| `pnpm -r test` | `4/4` projects, **`39` test files / `236` tests `100%` green** (`content-schema` `5/30`, `engine` `17/124` incl. `v105-exp-pacing-and-specials-vm.test.ts` `6/6`, `cli-runner` `3/7`, `mobile-web` `14/75`) | `[PASS]` |
| `pnpm content:balance-check` | `[BALANCE-GATE-OK]` Gate-M4 / Gate-M5 / Gate-M6 all passed (`bouts=514, draws=0 (0.00%), anomalies=0`, `literacy 0->180 gold=180700`) | `[PASS]` |
| `pnpm check:cleanroom` | `[CLEANROOM-OK]` Scanned `147` files under `[packages, apps, content]`, `0` violations | `[PASS]` |
| `pnpm check:zero-graphics` | `[ZERO-GRAPHICS-OK]` Audited `5` manifests and `94` source/content files, `0` violations | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:pwa` + `pnpm check:pwa-artifacts -- --pwa` | `[PWA-ARTIFACTS-OK]` `code_gzip9=183,216 B (< 184,320 B; css=4,095 B, js=179,121 B)`; `world_gzip9=104,735 B (<= 262,144 B)`; `sw_sri=6/6 sha256 verified`; `zod_leaks=0` | `[PASS]` |

---

## 3. Mathematical, Anti-Arbitrage & VM Invariant Audit

### 3.1 Cubic Idle Curve & Safe-Integer Overflow Guardrail (`packages/engine/src/clock.ts:118-163`)

- Classic Hero-Altar skill experience gate `floor(lv^3 / 10)` (`computeExpGateForSkillLevel`) is `100%` untouched.
- `computeIdleRates` introduces `r^3` scaling (`basePot = 900 * (1 + 0.35r + 0.02r^2 + 0.00025r^3)`, `baseExp = 480 * (1 + 0.45r + 0.032r^2 + 0.00055r^3)`, `baseGold = 36 * (1 + 0.30r)` strictly isolated from `totalMultiplier`), yielding `[922, 492, 36]` at `r=0, int=20, fast` and `[1073, 572, 36]` with `归元吐纳功 Lv5`.
- Even at maximum realm `r = 49` with `totalMultiplier = 2.15`, `potPerHour * MAX_SAFE_IDLE_SEC (315,360,000s) ~= 5.83e13 << Number.MAX_SAFE_INTEGER (9.01e15)`, preserving `> 150x` safe-integer margin and exact `mod-3600` zero-drift fixed-point arithmetic.

### 3.2 Monotonic `Patch M1~M3` Combat Growth & Proficiency Symmetry (`packages/engine/src/combat.ts:68-568, 1303-1308, 2907-2910`)

- **Zero PRNG Consumption & 514-Bout Invariance**: Neither `computeCombatGrowthSettlement`, `addForceUseWeight`, nor parry `chipDamage - 1` tracking draws from `state.rngState`. All `514` automated balance bouts remain bit-for-bit identical.
- **Patch M1 (`baseRef = Math.min(playerRating, enemyRating)` + `stomp`)**: Eliminates high-vs-low farming on non-win exits (`P=200 vs E=8`: `effort=1 <= glancing=1 <= penetrated=1 < spar_win=2`).
- **Patch M2 (Explicit Monotonic Clamping `0 <= effVal <= glanceVal <= penVal < modeWinExp`)**: Verified across `540` `(P, E, variant, mode)` combinations in `v105-exp-pacing-and-specials-vm.test.ts:167-286`. Eliminates unpierced-greater-than-pierced inversions across all peer and cross-tier matchups.
- **Patch M3 (`minGlanceDmg = Math.max(6, Math.floor(fullEnemyHp * 0.01))` & Parry `chipDamage - 1`)**: Prevents 1-HP armor-floor scratches from entering `glancing` while crediting genuine `>1`-HP parry chip damage without inflating `piercedHits`. User's `exp = 2311` 5-round spar vs `周教头` cleanly upgrades from `+4 / +1` to `>= +50` (`未能破开护体，过招亦有体悟`) and `>= +30` under `180s` `0.55x` familiarity (`切磋·招路渐熟`).
- **`basic_force` Proficiency Symmetry (`addForceUseWeight`)**: When a non-basic sect force is active and FP is spent on normal attack (`fpPlus > 0`), special move (`fp_cost > 0`), or combat inhale (`COMBAT_INHALE`), both the sect force and `basic_force` receive `+1` weight; when only `basic_force` is active, `basic_force` receives `+1` without double-counting.

### 3.3 Cubic Bounty Scaling (`packages/engine/src/bounty.ts:315-318`)

- `tierLv = Math.max(10, Math.cbrt(10 * Math.max(100, scaledExp)))` aligns bounty `rewardExp` and `rewardPot` cubically with `lv^3 / 10` while keeping `BOUNTY_GOLD_CAP = 15,000` and PRNG call sequence unchanged.

### 3.4 Read-Only Specials & Skill Actives VM (`packages/engine/src/protocol-types.ts`, `queries.ts:928-965, 1331-1343`)

- `CombatTextDeckVM.specials` exposes `skillName`, `desc`, `unlockLevel`, `cooldownRounds`, and `cooldownLeft = Math.max(0, c.playerCooldowns[move.id] ?? 0)` directly from registry metadata with zero PRNG or state mutation.
- `SkillTextItem.actives` is populated only when `def.actives.filter((a) => a.kind === 'martial')` is non-empty, keeping `SaveEnvelope v1` untouched and avoiding empty array overhead on basic/knowledge skills.

---

## 4. Non-Blocking `P2` Notes & Wave 2 Guardrails

### `[V105-W1-E2-01]` (`P2` — Synthetic `modeWinExp === 1` Zero-Gain Summary Edge Case)

- **Observation**: In `combat.ts:156-168, 411`, when `modeWinExp >= 2` (which holds for `100%` of real encounters in `wuxia-world`, since `peerDuelExp(5) = 65` -> `round(round(65 * 0.05) * 0.55) = 2`), `effVal >= 1`. Only in a synthetic unit-test construct combining a `bounty_target_*` prefix (`0.4x`) at `E=5` vs `P=200` in `spar` mode does `modeWinExp === 1 -> maxNonWin === 0 -> expGain === 0`, which formats `summaryText` with `+0` if `tier !== 'none'`. Non-blocking because `bounty_target_*` NPCs only ever enter `duel` at `scaledExp >= 0.7 * player.exp` (`modeWinExp >= 18`).

### `[V105-W1-E2-02]` (`P2` — Mandatory Wave 2 Bundle & `21px` Viewport Guardrails)

- **Bundle Budget**: Wave 1 `code_gzip9 = 183,216 B` (`1,104 B` below `184,320 B` hard ceiling, `+547 B` over `v1.0.4`'s `182,669 B`). Wave 2 (`apps/mobile-web/**`) must physically delete `combat_specials` drawer state/JSX, `singleSpecial` branch, and `combat-specials-btn`, reuse `drawerBox` + `sp.desc` (zero hardcoded move encyclopedia), and consolidate raw `<button className="chrome-action-btn">` elements in `ContextQuickTextRow.tsx` / `PureTextStatusHeader.tsx` to land **`code_gzip9 <= 183,200 B < 184,320 B`**.
- **`viewport-smoke.mjs` `21px` Combat Header & Deck Guardrail**: Keep `.status-header.is-combat` at `92px` (`90..94px`) by tightening `.combat-ctrl-bar .chrome-action-btn` (`min-width: 36px; min-height: 38px; padding: 0 5px;`) so `快进 + 回放(N) + 速度 + 说明` never wraps; place `combat-specials-row` above `combat-deck-row-1` and preserve `data-testid="combat-special-item-${sp.activeId}"`, `row1SingleLine`, `row2SingleLine`, and `minHeight >= 44`.

---

## 5. Final Sign-Off

- **Wave 1 Engineering Gate Verdict**: **`SIGN-OFF: PASS`**
- Ready for `@coordinator` / `@release-v101-mgr` to seal `20261231_v105_engine_exp_pacing_and_specials_vm` and launch `v1.0.5` Wave 2 (`apps/mobile-web/**`).
