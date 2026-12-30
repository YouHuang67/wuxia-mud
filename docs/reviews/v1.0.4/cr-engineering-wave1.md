# v1.0.4 Wave 1 Independent Engineering CR Report

- **Target Version / Wave**: `v1.0.4` Wave 1 (`W1-1` Combat Growth Settlement & Anti-Arbitrage + `W1-2` Hard-Cap-First Skill Blockers, Teacher Hints & Plain Batch Logs)
- **Branch**: `feat/v1.0.4-combat-growth-and-minimal-ui` (based on `main` `6dd631a`, tag `v1.0.3`)
- **Workspace Task**: `20261230_v104_engine_combat_growth_and_skills` (`rev=3`, `status=open`)
- **Reviewer**: `cr-engineering-v2` (Independent Engineering Architecture / Gates / Package Size / Layout CR)
- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 2` non-blocking Wave 2 handoff guardrails)

---

## 1. Scope, Repository Hygiene & Workspace Integrity

| Check Item | Expected | Observed | Status |
|---|---|---|---|
| Modified / added source & test files | Strictly inside `packages/engine/{src,tests}/**` | `11` files (`9` modified in `packages/engine/src/**`, `1` modified + `1` added in `packages/engine/tests/**`) | `[PASS]` |
| Out-of-scope file diff (`content/**`, `apps/**`, `packages/content-schema/**`, `package.json`, `pnpm-lock.yaml`) | `0` diff | `0` diff (`anping-demo` `sha256=9a356704a90a...`, `wuxia-world` `sha256=30af1b7aafee...` byte-identical) | `[PASS]` |
| Encoding & line endings across all changed/review files | UTF-8 without BOM + LF (`\n`) | `0` BOM, `0` CRLF | `[PASS]` |
| Zero-Emoji / Zero-Graphics / Cleanroom policy | `0` Emoji, `0` graphics, `0` IP violations | `0` Emoji, `0` graphics, `145` files cleanroom `0` violations | `[PASS]` |
| TypeScript strictness | `0` `any`, `0` `@ts-ignore` / `@ts-expect-error` | `0` occurrences across diff and new test suite | `[PASS]` |
| `/ws` isolated panel health (`ws.py doctor`) | `0 errors, 0 warnings` | `Doctor OK: 0 errors, 0 warnings.` | `[PASS]` |

### Changed Files Audited (`11 files changed, 1345 insertions(+), 1414 deletions(-)` + `885`-line test file)

1. `packages/engine/src/state-types.ts`
2. `packages/engine/src/state-utils.ts`
3. `packages/engine/src/save.ts`
4. `packages/engine/src/combat.ts`
5. `packages/engine/src/cultivation.ts`
6. `packages/engine/src/engine.ts`
7. `packages/engine/src/batch.ts`
8. `packages/engine/src/protocol-types.ts`
9. `packages/engine/src/queries.ts`
10. `packages/engine/tests/v011-mechanics-and-clarity.test.ts`
11. `packages/engine/tests/v104-combat-growth-and-skill-clarity.test.ts` (new, `885` lines, `5` integration/calibration test groups)

---

## 2. Independent WSL Full-Gate Execution Matrix

All commands were executed independently inside `WSL Ubuntu-24.04` (`/mnt/d/projects/wuxia-mud`, Node `v22.22.3`) with `set -euo pipefail`:

| Gate Command | Observed Result | Verdict |
|---|---|---|
| `pnpm -r typecheck` | `4/4` projects (`@wuxia/content-schema`, `@wuxia/engine`, `@wuxia/mobile-web`, `@wuxia/cli-runner`) `0` errors | `[PASS]` |
| `pnpm lint` (`eslint .`) | `0` errors, `0` warnings | `[PASS]` |
| `pnpm -r test` | `4/4` projects, **`37` test files / `227` tests `100%` green** (`content-schema` `5/30`, `engine` `16/118`, `cli-runner` `3/7`, `mobile-web` `13/72`) | `[PASS]` |
| `pnpm content:balance-check` | `[BALANCE-GATE-OK]` Gate-M4 / Gate-M5 / Gate-M6 all passed (`bouts=514, draws=0 (0.00%), anomalies=0`, `literacy 0->180 gold=180700`) | `[PASS]` |
| `pnpm check:cleanroom` | `[CLEANROOM-OK]` Scanned `145` files under `[packages, apps, content]`, `0` violations | `[PASS]` |
| `pnpm check:zero-graphics` | `[ZERO-GRAPHICS-OK]` Audited `5` manifests and `94` source/content files, `0` violations | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:pwa` + `pnpm check:pwa-artifacts -- --pwa` | `[PWA-ARTIFACTS-OK]` `code_gzip9=184,111 B (< 184,320 B; js=180,054 B, css=4,057 B)`; `world_gzip9=104,735 B (<= 262,144 B)`; `sw_sri=6/6 sha256 verified`; `zod_leaks=0` | `[PASS]` |

---

## 3. Engineering Architecture & Invariant Audit

### 3.1 Closed-Form Determinism, PRNG Isolation & Anti-Arbitrage (`packages/engine/src/combat.ts:131-539`)

- **Zero PRNG Consumption**: `computeCombatGrowthSettlement` and `applyCombatGrowthInPlace` are purely deterministic closed-form integer/floating functions with zero PRNG draws. Existing deterministic fixed-seed combat trajectories (including all `514` automated balance bouts and `pack2`/`pack3` fixed-seed trials) remain `100%` invariant.
- **Anti-Stripping Intrinsic Rating (`computeIntrinsicPlayerRating`)**: Computes `P = max(5, compositeRealmScore, floor(topCombatLv * 0.75), cbrt(10 * exp))` across **all owned non-literacy skills** (`state.player.skills`), ignoring whether the player unequipped weapons/armor or unmounted active skill slots. Stripping gear or active skills cannot artificially inflate `E / P`.
- **Patch A (`spar_win` `0.35x` + `180s` Same-NPC Familiarity Decay)**:
  - `spar_win` applies `outcomeFactor = 0.35` and `eWinRefSpar = min(E, P * 1.45 + 6)`.
  - `applyCombatGrowthInPlace` checks `state.player.cooldowns['spar_fam_' + npc.id] > checkTimeSec` using `preAdvanceTimeSec` captured before `post_combat_sec` is added (`finishSparExitGrowth`), preventing `post_combat_sec` from prematurely expiring a tight window.
  - Under familiarity decay, `expGain` decays by `0.25x` (retaining `>= 1` whenever raw `expGain >= 1`), skill proficiency decays by `0.35x`, `'·招路渐熟'` is appended to the settlement log, and whenever any growth (`expGain > 0` or `skillGains.length > 0`) occurs on a `spar_*` exit, `cooldowns['spar_fam_' + npc.id]` is refreshed to `state.virtualTimeSec + 180`.
- **Patch B (Physical `piercedHits` Penetration Gate)**:
  - `recordPlayerStrikeGrowth` only increments `piercedHits` on direct `'hit'` outcomes where `result.totalDamage > effectiveTargetPdef || result.internalInjury > 0` (excluding counter damage and 1-damage armor-floor scratches).
  - `penetrated` strictly requires `piercedHits >= 1 && (directDamageDealt >= max(5, floor(fullEnemyHp * 0.02)) || internalInjuryDealt > 0)`. Zero-round flee, 1-round flee, and unpierced turtle/scratch sparring against high-defense masters yield `0` exp and `0` skill proficiency.
- **Skill Breakthrough Ordering & Hard Cap Clamping (`combat.ts:350-439`)**:
  - Uses `postBattleExp = state.player.exp + expGain` so combat experience earned in the bout immediately applies toward skill level thresholds.
  - Sorts `usedSkills` entries with `is_basic` skills ahead of special skills (`aBasic !== bBasic`) and deterministic lexicographical tie-breaking, ensuring a basic skill breaking through in the same bout immediately lifts the level cap of its paired special skill.
  - Enforces a single-battle max `+1` level cap (`Math.min(newProgress - threshold, nextThreshold - 1)`) and hard-clamps blocked skills (at `max_level`, `lv >= basicLv`, or `(lv+1)^3 > postBattleExp * 10`) to `Math.min(threshold - 1, Math.max(curProgress, newProgress))` with zero overflow corruption.

### 3.2 All Six Combat Exits & `preSpar` Vitals Invariant (`combat.ts:791-806, 2166-2275, 2980-3105`)

- **No Double-Counting on Killable Duels (`post_combat_choice`)**:
  - When a killable NPC is defeated (`combat.ts:2193-2214`), combat enters `phase = 'post_combat_choice'` without settling rewards prematurely; `resolveCombatPostChoiceInPlace` (`spare` at `:3030-3031` and `kill` at `:3054-3055`) calls `applyCombatGrowthInPlace(state, registry, cs, 'duel_win', logs)` exactly once, and `grantDuelRewardsInPlace` (`:2166-2189`) no longer grants static `cs.exp_reward` while preserving `pot_reward`, `gold_drop`, item `drops`, and `defeatedCount`.
  - Non-killable duel wins (`:2221`) settle `duel_win` immediately before `grantDuelRewardsInPlace`.
- **`preSpar` Exact Vitals Invariant**:
  - `finishSparExitGrowth` (`:791-806`) covers all 3 spar exits (`spar_win` at `:2217`, `spar_loss` at `:2240`, `spar_flee` at `:3000`). It captures `preAdvanceTimeSec`, clears `state.activeCombat = null`, restores `hp`, `maxhp`, `fp`, `mp`, and `fpPlus` from `cs.preSpar`, advances `post_combat_sec`, and then runs `applyCombatGrowthInPlace`.
  - Inside `applyCombatGrowthInPlace`, if `basic_force` breaks through by `+1` level, `syncPlayerDerivedCaps` recomputes `fullHp` cap without mutating the restored `hp / maxhp / fp / mp / fpPlus` values (`player.hp <= player.maxhp <= player.fullHp` remains strictly valid).
- **Duel Loss Settlement Ordering**:
  - On `duel_loss` (`:2249-2257`), `applyCombatGrowthInPlace(state, registry, cs, 'duel_loss', logs)` executes before `applyDeathResetInPlace`, ensuring hard-fought defeats (`roundsElapsed >= 2 && penetrated`) retain their `0.25x` experience/proficiency gain across respawn.

### 3.3 `SaveEnvelope v1` Compatibility, Deep Cloning & Registry Reconciliation (`state-types.ts`, `state-utils.ts`, `save.ts`)

- `ActiveCombatState.growthTrack` is typed as optional (`growthTrack?: CombatGrowthTrack`).
- `cloneState` (`state-utils.ts:105-112`) performs a full deep copy of `growthTrack` and `growthTrack.usedSkills`, preventing cross-snapshot mutation between preview/rollback and live engine state.
- `validateActiveCombat` (`save.ts:419-429`) accepts legacy `SaveEnvelope v1` mid-combat payloads where `growthTrack === undefined`, while strictly rejecting malformed payloads (`directDamageDealt < 0`, `internalInjuryDealt < 0`, `piercedHits < 0`, non-integer/NaN values, or non-object `usedSkills`).
- `reconcileStateWithRegistry` (`save.ts:890-896`) prunes stale `skillId` keys from `ac.growthTrack.usedSkills` if a content update removes a skill.

### 3.4 Hard-Cap-First Skill VM, O(V + N) Teacher Hints, Batch Copy & Engine Deduplication (`queries.ts`, `batch.ts`, `engine.ts`, `cultivation.ts`)

- **Hard-Cap-First `selectSkillsTextList(state, registry, liveOverrides?)` (`queries.ts:1141-1330`)**:
  - Applies `liveOverrides` (`hp`, `maxhp`, `fp`, `maxfp`, `exp`, `pot`, `virtualTimeSec`) before evaluating skill blockers, eliminating stale UI reads during live idle ticks.
  - Strictly orders `hardBlockedReason`: `已满级` -> `已追平【<基本功中文名>】（N级），请先升<基本功中文名>` -> `需实战经验 >= X（当前 Y）`, and keeps `practiceBlockedReason = hardBlockedReason ?? softPracticeBlockedReason` backward-compatible while exposing both fields + `teacherHint` on `SkillTextItem`.
  - Pre-indexes visible living teachers across all registry nodes in `O(V + N_npcs)` outside the skill loop (`buildTeacherCandidates`), avoiding `O(S * V * N)` quadratic scans, and ranks teachers accurately (current room + learnable > current room + capped > `player.teacherId` or visited room > none, never leaking unvisited fog-of-war NPC locations).
- **Plain Batch Logs (`batch.ts:75-100`)**:
  - `mergeBatchSummaryWithStop` merges batch cultivation outcomes and stop reasons into a single concise Chinese sentence (`潜心钻研...，直练至...；内力不济，暂且收功`), and all legacy jargon (`潜能速练`, `静心速练`, `随后中断`, `随后停止`, `切磋无掉落`) has `0` remaining hits across `packages/engine/src/**`.
- **Behavior-Preserving Code Size Refactors**:
  - Audited `wrapActionOutcome` (`engine.ts:46-54`), `rejectCult` & `applyIntLuckSkillTick` (`cultivation.ts:19-46`), `rejectCombat` / `buildPlayerStrikeParams` / `buildEnemyStrikeParams` / unified disarm branch (`combat.ts:54-60, 1290-1370, 1525-1565`), and `EQUIP_STAT_LABELS` (`queries.ts:1388-1402`). All helper extractions preserve exact return types, mutation boundaries, event emission order, and error strings while saving ~70 lines of duplicated engine boilerplate.

---

## 4. Non-Blocking `P2` Findings & Mandatory Wave 2 Guardrails

### `[V104-W1-E2-01]` (`P2` — Critical Wave 2 Bundle Budget Guardrail: Only `209 B` Margin Below `180 KiB` Ceiling)

- **Evidence**: After Wave 1 added `computeCombatGrowthSettlement`, `growthTrack` save validation, `hardBlockedReason`, and `resolveBestTeacherHint`, total PWA gzip-9 code size is `code_gzip9 = 184,111 B` (`index.js = 180,054 B` + `index.css = 4,057 B`), leaving only **`209 B`** below the hard `check:pwa-artifacts` ceiling of `184,320 B` (`180 KiB`), up `+2,520 B` from `v1.0.3` (`181,591 B`).
- **Mandatory Wave 2 Action (`apps/mobile-web/**`)**:
  - Wave 2 **must execute genuine DOM/state subtraction** rather than hiding unused branches, targeting **`code_gzip9 <= 182,800 B` (`< 184,320 B`, >= `1.5 KiB` safety buffer)**:
    1. Physically delete `skillFilter` state and the 4-tab filter bar (`全部 / 可练 / 装备槽 / 基本功`) in `PureTextOverlaySheet.tsx`;
    2. Physically delete the 4 empty `仅用基本功` slot rows (`轻功 / 招架 / 内功 / 拳脚`) when no special skill is mounted, the redundant `卸下` button on mounted skill cards, and the duplicate resource header line in Skills;
    3. Physically delete the duplicate `经验 · 潜能 · 银两` row in Character (`人物`) and duplicate `已穿戴摘要行 [卸下]` in Bag (`行囊`);
    4. Consolidate repetitive inline button/row JSX in `PureTextOverlaySheet.tsx` and `ContextQuickTextRow.tsx`.

### `[V104-W1-E2-02]` (`P2` — Wave 2 `viewport-smoke.mjs` & Live-Override Contract Guardrails)

- **Evidence**: `scripts/viewport-smoke.mjs` and existing `apps/mobile-web/tests/*.test.tsx` assert specific DOM hooks and CSS contracts that Wave 2 (`W2-1..W2-3`) touches.
- **Mandatory Wave 2 Action (`apps/mobile-web/**`)**:
  1. Pass `liveOverrides` into `selectSkillsTextList(engineState, registry, liveOverrides)` in `App.tsx` (matching `selectCharacterSheet` and `selectInventoryTextList`) so live idle exp/maxfp ticks immediately update `hardBlockedReason` / `softPracticeBlockedReason` in the Skills sheet.
  2. Keep `.overlay-sheet` root `font-size: var(--font-size-body, 17px)` intact so `viewport-smoke.mjs:838` (`settings21.sheetFontPx === '21px'`) continues to pass; fix the `18px > 17px` button typography inversion solely by setting `.overlay-inline-btn { font-size: var(--font-size-chrome); }` (and slimming `.sheet-header-title` cleanly).
  3. Preserve `[data-testid="close-overlay-btn"]` in `.sheet-header`, `more-version-card` at top of `更多`, `npc-learn-pot-line`, `quick-rest-inn-btn`, `inventory-manual-pot-line`, stage `环顾`, and NPC shortcut labels `切磋(不掉血)` / `决斗`.

---

## 5. Final Sign-Off

- **Wave 1 Engineering Gate Verdict**: **`SIGN-OFF: PASS`**
- Ready for `@coordinator` to seal `20261230_v104_engine_combat_growth_and_skills` and launch `v1.0.4` Wave 2 (`apps/mobile-web/**`).
