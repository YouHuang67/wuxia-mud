# v1.0.8 Wave 2 Independent Engineering & Gate CR Report

- **Target Version / Wave**: `v1.0.8` Wave 2 (`#779` Active Combat Potential Incentive & Early Bounty Alignment Merged into `v1.0.8`)
- **Branch**: `feat/v1.0.8-prominent-wuxia-guide` (based on `main @ eacf7d42dbe0` = `v1.0.7`, on top of sealed Wave 1 `20261231_v108_prominent_wuxia_guide`)
- **Workspace Task**: `20261231_v108_engine_active_pot_incentive` (`rev=3`, `status=pending_review`)
- **Reviewer**: `cr-engineering-v2` (Independent Engineering Architecture / Potential Single-Grant Call-Graph / Save Compatibility / Gates / Package Size CR)
- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 0`)

---

## 1. Scope, Repository Hygiene & Workspace Integrity

| Check Item | Expected | Observed | Status |
|---|---|---|---|
| Wave 2 modified / added files | Strictly `packages/engine/src/{combat,bounty}.ts`, `packages/engine/tests/**`, `apps/mobile-web/src/ui/VersionUpdateBar.tsx` (1-phrase guide sync) | `5` Wave 2 files (`combat.ts` `+18/-5`, `bounty.ts` `+4/-1`, `v104-combat-growth-and-skill-clarity.test.ts` `+2/-2`, new `v108-active-pot-incentive.test.ts` `762` lines, `VersionUpdateBar.tsx` `+4 chars` `，亦涨潜能`) | `[PASS]` |
| Forbidden-zone invariance (`packages/content-schema/**`, `packages/engine/src/{formulas,clock,stats,save,queries,engine}.ts`, `content/**`, `scripts/**`, `apps/cli-runner/**`, `apps/mobile-web/vite.config.ts`, `apps/mobile-web/src/styles/tokens.css`, `package.json`, `pnpm-lock.yaml`, `CHANGELOG.md`) | `0` diff | `0` diff (`FORBIDDEN_DIFF_BYTES = 0`; `CURRENT_SAVE_SCHEMA_VERSION === 1`) | `[PASS]` |
| Encoding, line endings & strict TypeScript | UTF-8 without BOM + LF (`\n`), `0` Emoji, `0` TS `any` | `0` BOM, `0` CRLF, `0` Emoji, `0` `: any` / `as any` / `@ts-ignore` / `@ts-expect-error` across all modified & added files | `[PASS]` |
| `/ws` isolated panel health (`ws.py doctor` & `board --check`) | `0 errors, 0 warnings`, `53/53` sealed (`0444`) + `2` active (`20261231_v108_engine_active_pot_incentive` `pending_review`, `20261231_v108_release_and_verify` `open`) | `Doctor OK: 0 errors, 0 warnings.` / `BOARD.md is in sync.` | `[PASS]` |

---

## 2. Full Call-Graph & Single-Grant Anti-Duplication Audit (`P0 = 0`)

A full source scan of every `player.potential` mutation and combat exit path across `packages/engine/src/*.ts` confirmed an exact single-exit architecture with zero double-granting and zero dropped floors:

1. **Exhaustive Engine `player.potential` Mutation Sites (`6` total across `packages/engine/src`)**:
   - `combat.ts:500-501` (`applyCombatGrowthInPlace`): `if (settlement.potGain > 0) { state.player.potential += settlement.potGain; }` — **the sole combat potential mutation in the entire engine**.
   - `bounty.ts:423` (`claimBountyInPlace`): `state.player.potential += active.rewardPot;` (only upon turning in a completed bounty at the issuer NPC; dynamic bounty targets carry `combat_stats.pot_reward: 0` at `bounty.ts:148`).
   - `clock.ts:384` (`resolveWallIdleInPlace`): `state.player.potential += tick.deltaPot;`.
   - `cultivation.ts:55, 495`: `state.player.potential -= 1;` (`learnSkillInPlace` / `studyPotSkillCommandInPlace`).
   - `effects.ts:730`: `p.potential = Math.max(0, p.potential + delta);` (scripted dialogue / inspectable effects).
2. **1-to-1 Bijection on `duel_win` & Removal of Legacy `grantDuelRewardsInPlace` `pot_reward`**:
   - `grantDuelRewardsInPlace` (`combat.ts:2141-2183`) removed `state.player.potential += cs.pot_reward` and its duplicate `潜能 +...` loot token, retaining only `defeatedCount`, `gold_drop`, and `npc.drops`.
   - Every caller of `grantDuelRewardsInPlace` in the codebase (`combat.ts:2240-2241` for non-killable duel victory; `combat.ts:3124-3133` for killable duel post-combat `spare` and `kill`) immediately invokes `applyCombatGrowthInPlace(state, npc, 'duel', 'duel_win', growthTrack, enemyFullHp, reg)` once and clears `state.activeCombat = null`.
   - When a killable NPC reaches `enemyHp <= 0` (`combat.ts:2232-2236`), combat transitions to `phase = 'post_combat_choice'` with **zero** premature `exp` or `potential` mutation; settlement executes strictly once on `COMBAT_POST_CHOICE`.
   - Inside `computeCombatGrowthSettlement` (`combat.ts:215-218, 284-287, 319-324`), `outcome === 'duel_win'` unconditionally assigns `tier = 'duel_win'` (evaluated before any `roundsFought === 0 && playerActions === 0` check) and `expGain = duelWinExp >= 1`, guaranteeing `tier !== 'none' && expGain > 0` so `Math.max(npc.combat_stats.pot_reward ?? 0, Math.round(expGain * 0.65))` never drops static high-`pot_reward` floors (e.g., `疤面恶徒` `35`, `黑衣剑尊` `8000`) even under extreme level stomp or poison-tick victory.
3. **Spar & Non-Win Duel Paths + Anti-Arbitrage Invariants**:
   - All 4 spar exits (`spar_win` `combat.ts:2221`, `spar_loss` `combat.ts:2265`, `draw` `combat.ts:2322`, `fled` `combat.ts:3056`) settle via `finishSparExitGrowth` (`combat.ts:958`), while `restoreSparVitalsInPlace` (`combat.ts:2185-2203`) restores only `maxhp / hp / fp / mp / fpPlus`, preserving `exp` and `potential` gains while keeping spar `gold_drop = 0` and `drops = []`.
   - All 4 non-win duel exits (righteous mercy `defeat` `combat.ts:2284`, true `defeat` `combat.ts:2301`, `draw` `combat.ts:2327`, `fled` `combat.ts:3091`) invoke `applyCombatGrowthInPlace` once after `state.activeCombat = null`.
   - `potGain` is computed at `combat.ts:319-324` **after** `SPAR_FAMILIARITY_EXP_MULT` (`0.55x`, `180s` per-NPC `spar_fam_<npcId>` cooldown at `combat.ts:315-317`) and **after** the Lv1 1-round suicide cap (`rawEff <= 6` at `combat.ts:261-263`), bounding 1-round Lv1 suicide to `expGain <= 6, potGain <= 3` and `0`-action instant quit/flee to `tier = 'none', expGain = 0, potGain = 0`.
4. **Save Schema & Backward Compatibility**:
   - `CombatGrowthSettlement` (`combat.ts:106-114`) is an ephemeral step-return struct, not persisted in `GameState`. `GameState`, `SaveEnvelope` (`CURRENT_SAVE_SCHEMA_VERSION = 1`), and `WXM1` binary/base64 save codes remain 100% unchanged and backward-compatible with `v0.1.2 ~ v1.0.7` saves.

---

## 3. Independent WSL Full-Gate Execution Matrix (10/10 Green)

All 10 release gates were executed independently inside `WSL Ubuntu-24.04` (`/mnt/d/projects/wuxia-mud`, Node `v22.22.3`) with `set -euo pipefail`:

| Gate Command | Observed Result | Verdict |
|---|---|---|
| `pnpm -r typecheck` | `4/4` projects (`@wuxia/content-schema`, `@wuxia/engine`, `@wuxia/cli-runner`, `@wuxia/mobile-web`) `0` errors | `[PASS]` |
| `pnpm lint` & `pnpm -r lint` | Root + `4/4` projects `0` errors, `0` warnings | `[PASS]` |
| `pnpm -r test` | `4/4` projects, **`45` test files / `261` tests `100%` green** (`content-schema` `5/30`, `engine` `19/132` incl. `v108-active-pot-incentive.test.ts` `4/4`, `cli-runner` `3/7`, `mobile-web` `18/92`) | `[PASS]` |
| `pnpm check:cleanroom` | `[CLEANROOM-OK]` Scanned `154` files under `[packages, apps, content]`, `0` violations | `[PASS]` |
| `pnpm check:zero-graphics` | `[ZERO-GRAPHICS-OK]` Audited `5` manifests and `95` source/content files, `0` violations | `[PASS]` |
| `pnpm content:balance-check` | `[BALANCE-GATE-OK]` Gate-M4 / Gate-M5 / Gate-M6 all passed (`bouts=514, draws=0 (0.00%), anomalies=0`, `medianDPS=355.3`, `literacy 0->180 gold=180700`) | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:pwa` + `build:cap` + `pnpm check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK]` **`code_gzip9 = 184,172 B`** (`< 184,320 B` `180 KiB` hard ceiling, **`+148 B` headroom**; `+44 B` delta over Wave 1 `184,128 B`; `index-Dx_TyY8E.js = 180,086 B`, `index-C3aDLQ49.css = 4,086 B`); `world_gzip9 = 104,735 B`; `sw_sri = 6/6 sha256 verified (0 mismatches)`; `zod_leaks = 0`; `[CAP-ARTIFACTS-OK]` `sw_files = 0; total_files = 5` | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web test:viewport` | `VIEWPORT_SMOKE_OK` (`360x780@2x`, `scrollWidth=360` across all `17px` & `21px` views; `startBtnBottom=448`; `entitySingleRow=true`; `moreTop17.zeroVerticalScroll=true, menuCount=4`; `help21.cardCount=6`; `combatDeck21.headerHeight=112, selfWidth=enemyWidth=336`; `consoleErrors=0`, `pageExceptions=0`, `graphicCount=0`) | `[PASS]` |

---

## 4. Final Sign-Off

- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 0`)
- `v1.0.8` Wave 2 engine active potential incentive & early bounty alignment is approved to seal and proceed to final `v1.0.8` release packaging.
