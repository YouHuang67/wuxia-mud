# v1.0.7 Wave 1 Independent Engineering & Visual CR Report (Round 1 & Round 2 Final)

- **Target Version / Wave**: `v1.0.7` Wave 1 (`#737` Proactive SW Update Listener, Throttled Background Probe, Safe-Flush `AppUpdateBanner`, One-Time Post-Upgrade Confirmation & Hero-Altar Basic-Skill Clarity + `#738` 3-Spot `（免耗潜能）` Removal)
- **Branch**: `feat/v1.0.7-update-prompt-and-basic-clarity` (based on `main @ eb940d84f9e6`)
- **Workspace Task**: `20261231_v107_update_notice_and_basic_clarity` (Round 1 `rev=3` -> Round 2 `rev=5`, `status=pending_review`)
- **Reviewer**: `cr-engineering-v2` (Independent Engineering Architecture / SW Update State Machine / CSS & DOM Contract Integrity / Gates / Package Size / Visual CR)
- **Round 1 Verdict**: `SIGN-OFF: CHANGES_REQUESTED` (`P0 = 0`, `P1 = 1` `[V107-W1-E1-01]`, `P2 = 0`)
- **Round 2 Final Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0` — `[V107-W1-E1-01]` closed & regression-locked, `P2 = 0`)

---

## 1. Scope, Repository Hygiene & Workspace Integrity

| Check Item | Expected | Observed | Status |
|---|---|---|---|
| Wave 1 modified / added files | Strictly `apps/mobile-web/{src,tests}/**` + `#738` authorized 3 engine files (`combat.ts:430` + `v104`/`v106` tests) | `24` files (`18` modified in `apps/mobile-web/src/**`, `2` modified + `1` added `v107-update-banner-and-basic-clarity.test.tsx` in `apps/mobile-web/tests/**`, `1` line in `packages/engine/src/combat.ts`, `2` modified in `packages/engine/tests/**`) | `[PASS]` |
| Out-of-scope invariance (`packages/content-schema/**`, `packages/engine/src/{queries,formulas,clock,bounty,stats,save,...}.ts`, `apps/cli-runner/**`, `content/**`, `scripts/**`, `apps/mobile-web/vite.config.ts`, `package.json`, `pnpm-lock.yaml`, `CHANGELOG.md`) | `0` diff | `0` diff (`anping-demo` `sha256=9a356704a90a...`, `wuxia-world` `sha256=30af1b7aafee...`) | `[PASS]` |
| Source-level banned tokens in `packages/engine/src` & `apps/mobile-web/src` | `0` hits for `免耗潜能`, `免潜能`, `基本功 · 定门派上限`, `内需`, `内力需`, `招式熟练`, `熟练：` | `0` hits across all source files | `[PASS]` |
| Encoding, line endings & strict TypeScript across all 24 files | UTF-8 without BOM + LF (`\n`), `0` Emoji, `0` `any` | `0` BOM, `0` CRLF, `0` Emoji, `0` `any` / `@ts-ignore` / `@ts-expect-error` | `[PASS]` |
| `/ws` isolated panel health (`ws.py doctor` & `board --check`) | `0 errors, 0 warnings`, `50/50` sealed (`0444`) + `1` active (`pending_review`) | `Doctor OK: 0 errors, 0 warnings.` / `BOARD.md is in sync.` | `[PASS]` |

---

## 2. Independent WSL Full-Gate Execution Matrix (10/10 Green)

All 10 release gates were executed independently inside `WSL Ubuntu-24.04` (`/mnt/d/projects/wuxia-mud`, Node `v22.22.3`) with `set -euo pipefail`:

| Gate Command | Observed Result | Verdict |
|---|---|---|
| `pnpm -r typecheck` | `4/4` projects (`@wuxia/content-schema`, `@wuxia/engine`, `@wuxia/cli-runner`, `@wuxia/mobile-web`) `0` errors | `[PASS]` |
| `pnpm lint` & `pnpm -r lint` | Root + `4/4` projects `0` errors, `0` warnings | `[PASS]` |
| `pnpm -r test` | `4/4` projects, **`43` test files / `253` tests `100%` green** (`content-schema` `5/30`, `engine` `18/128`, `cli-runner` `3/7`, `mobile-web` `17/88` incl. `v107-update-banner-and-basic-clarity.test.tsx` `5/5`) | `[PASS]` |
| `pnpm content:balance-check` | `[BALANCE-GATE-OK]` Gate-M4 / Gate-M5 / Gate-M6 all passed (`bouts=514, draws=0 (0.00%), anomalies=0`, `medianDPS=355.3`, `literacy 0->180 gold=180700`) | `[PASS]` |
| `pnpm check:cleanroom` & `pnpm check:zero-graphics` | `152` files `0` cleanroom violations; `5` manifests + `95` files `0` graphic violations | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:pwa` + `build:cap` + `pnpm check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK]` **`code_gzip9 = 183,641 B`** (`<= 183,750 B` Wave 1 guardrail, `< 184,320 B` hard ceiling, **`+679 B` headroom**; `index-aBQd4MEU.js = 179,581 B`, `index-D-lFnlH3.css = 4,060 B`); `world_gzip9 = 104,735 B`; `sw_sri = 6/6 sha256 verified (0 mismatches)`; `zod_leaks = 0`; `[CAP-ARTIFACTS-OK]` `sw_files = 0; total_files = 5` | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web test:viewport` | `VIEWPORT_SMOKE_OK` (`360x780@2x`, `scrollWidth=360` across all `17px` & `21px` views; `createMetrics.startBtnBottom=448 <= 780`; `explore17.hasZeroFpNoise=false`; `moreTop17.zeroVerticalScroll=true, menuCount=4`; `combatDeck21.headerHeight=92`; `consoleErrors=0`, `pageExceptions=0`, `graphicCount=0`) | `[PASS]` |

---

## 3. Subsystems Verified Clean (`P0 = 0`)

1. **SW Proactive Update State Machine (`updateCheck.ts`, `VersionUpdateBar.tsx`, `App.tsx`, `gameStore.ts`)**:
   - `subscribePendingUpdate` & `setPending` cleanly notify both `AppUpdateBanner` and `VersionUpdateBar` on `controllerchange`, `reg.waiting`, `installing -> installed`, or manual `checkForAppUpdate() -> ready`, with proper unsubscribe cleanup on unmount.
   - `probeAppUpdateInBackground` safely skips Capacitor, missing SW, and offline states without consuming the `30s` throttle, guards against cold first-ever SW installation (`!prevCtrl && !sw.controller && !reg.active`), never forces automatic reload, and cleans up `statechange` / `abort` listeners on `installed`, `activated`, `redundant`, or superseded probes.
   - `consumeJustUpdatedVersion` (`wuxia_last_seen_ver_v1`) silently records initial version returning `null` on first visit (preserving `0px` normal banner height and `viewport-smoke` compatibility), returns `prev` once on cross-version upgrade (safe under both production builds and React `<StrictMode>` `mountStateImpl`), and catches private-mode `localStorage` errors.
   - `handleSafeReload` in `App.tsx` guards against double-click re-entry via `reloadingRef`, awaits `store.getState().flushPendingSaveNow()` so debounced state writes reach IndexedDB first, and only then invokes `reloadForAppUpdate()`.
   - `AppUpdateBanner` degrades gently in active combat (`新版已就绪，战后可刷新` + `[稍后]`, omitting `[立即刷新]`).
2. **Hero-Altar Basic-Skill Clarity & `#738` `（免耗潜能）` Purge**:
   - `PureTextOverlaySheet.tsx` updates the Skills basic section header to `基本功 · 半数加威力 · 定自练上限` and `HELP_GUIDE_ITEMS[0]` to `向师父请教不卡基本功，自练与实战武功进度卡基本功，基本功按一半直接加成战力与血内上限...`.
   - `packages/engine/src/combat.ts:430`, `ContextQuickTextRow.tsx:822`, and `PureTextOverlaySheet.tsx:99` cleanly remove `（免耗潜能）` (`0` hits across the entire repository source).
3. **Real `360x780 @ 2x` (`720x1560`) Visual Audit**:
   - Both `v107-1-update-banner-and-applied.png` (`103,869 B`, `sha256=889b99df39805654`) and `v107-2-skills-basic-clarity.png` (`142,493 B`, `sha256=632e3d38afa9ff12`) match byte-for-byte across worker and coordinator directories at exact `720x1560` resolution, with crisp paper-ink alignment and zero overflow.

---

## 4. Blocking Finding Requiring Round 2 Fix (`P1 = 1`)

### `[V107-W1-E1-01]` (`P1` Major) — CSS Class Rename Mismatch Between `tokens.css` (`.s-em`) and `TextSpanButton.tsx` (`span-emphasis`) Drops Bold Typography Across All 47 Scroll-Stage `emphasis` Spans

- **Evidence (Firsthand Cross-File CSS Audit)**:
  - `apps/mobile-web/src/styles/tokens.css:265` renamed `.span-emphasis { font-weight: 600; }` to `.s-em { font-weight: 600; }` (`span-emphasis` is no longer defined anywhere in `tokens.css`).
  - Meanwhile, `apps/mobile-web/src/ui/TextSpanButton.tsx:39-42` replaced `SPAN_CLASS_MAP` with dynamic template interpolation:
    ```ts
    : /^(?:emphasis|accent|damage|heal|warning)$/.test(span.kind)
      ? `span-${span.kind}`
      : 'span-plain';
    ```
    For `span.kind === 'emphasis'`, `renderTextSpan` still emits `<span className="span-emphasis">`, while `span-accent`, `span-damage`, `span-heal`, and `span-warning` remain defined in `tokens.css:266-272`.
  - Full-codebase AST/class cross-check confirmed all other `145` defined classes in `tokens.css` are properly matched; `span-emphasis` is the sole broken class link.
- **Impact**:
  - `kind: 'emphasis'` is used across **47 call sites** in `packages/engine/src/**` and `apps/mobile-web/src/store/gameStore.ts` (including every combat round divider `── 第 N 合 ──` at `gameStore.ts:448`, combat opening/victory/defeat headlines and move opening beats across 15 sites in `combat.ts`, dialogue speaker names via `TextBlockView.tsx:146-148`, room titles in `formatter.ts:150, 160`, skill breakthroughs in `batch.ts`/`cultivation.ts`, offline idle settlements in `clock.ts:484`, bounty completions, and custom weapon forge notices).
  - In a 100% zero-graphics pure-text MUD, silently dropping `font-weight: 600` on all 47 `emphasis` spans flattens the entire main scroll-stage typographic hierarchy into uniform `400`-weight body text.
- **Minimal Zero-Byte Fix**:
  1. Restore `.span-emphasis { font-weight: 600; }` in `apps/mobile-web/src/styles/tokens.css:265` and align the 3 JSX sites currently using `'s-em'` (`apps/mobile-web/src/ui/ContextQuickTextRow.tsx:590` and `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:228, 735`) back to `'span-emphasis'` — **or** map `span.kind === 'emphasis' ? 's-em'` in `apps/mobile-web/src/ui/TextSpanButton.tsx:39-40` (restoring `.span-emphasis` across all 4 sites is cleaner and compresses via gzip LZ77 prefix sharing with `.span-accent/.span-damage/.span-heal/.span-warning` at `~0 B` delta).
  2. Add a regression assertion in `apps/mobile-web/tests/v107-update-banner-and-basic-clarity.test.tsx` verifying that every non-plain class emitted by `renderTextSpan` (`emphasis`, `accent`, `damage`, `heal`, `warning`, `inspect_link`, `entity_link`, `exit_link`, `disabled`, `realm_rank`) has a matching selector in `src/styles/tokens.css`.

---

## 5. Round 1 Sign-Off

- **Round 1 Verdict**: **`SIGN-OFF: CHANGES_REQUESTED`** (`P0 = 0`, `P1 = 1` `[V107-W1-E1-01]`, `P2 = 0`)
- Ready for immediate Round 2 re-verification as soon as `[V107-W1-E1-01]` is patched and rebuilt.

---

## 6. Round 2 Incremental Re-Verification & Final Sign-Off (`rev=5`)

### 6.1 Closure Audit of `[V107-W1-E1-01]` (`CLOSED`)

1. **CSS & Component Parity Restored**:
   - `apps/mobile-web/src/styles/tokens.css:265` restores `.span-emphasis { font-weight: 600; }` and removes `.s-em`.
   - `apps/mobile-web/src/ui/ContextQuickTextRow.tsx:581` (`'meta-sm span-emphasis'`) and `apps/mobile-web/src/ui/PureTextOverlaySheet.tsx:228, 735` (`'meta-sm span-emphasis gap-b'`, `'meta-sm span-emphasis'`) align all 3 JSX call sites back to `'span-emphasis'`.
   - Full word-boundary scan across `apps/mobile-web/{src,tests}` confirms `0` residual `s-em` CSS tokens, and full cross-check of `TextSpanButton.tsx:1-78` against all `145` selectors in `tokens.css` confirms every emitted non-plain class (`realm-tier-1..8`, `span-emphasis`, `span-accent`, `span-damage`, `span-heal`, `span-warning`, `s-ds`, `span-inspect-link`, `span-entity-link`, `s-ex`) has a live selector in `tokens.css`.
2. **Regression Test Coverage**:
   - `apps/mobile-web/tests/v107-update-banner-and-basic-clarity.test.tsx:483-495` adds `defines every non-plain TextSpanButton span-${kind} class in tokens.css`, rendering `renderTextSpan` across all 5 `emphasis | accent | damage | heal | warning` kinds and asserting both emitted `class="span-${kind}"` and matching `.span-${kind}` rule presence in `src/styles/tokens.css`.

### 6.2 Round 2 Independent WSL Full-Gate Matrix (10/10 Green)

| Gate Command | Round 2 Observed Result | Verdict |
|---|---|---|
| Scope, Hygiene & `/ws` Audit | `24` Wave 1 files, `0` out-of-scope diffs, `0` banned tokens, `0` BOM, `0` CRLF, `0` Emoji, `0` `any`; `ws.py doctor`: `0 errors, 0 warnings`; `BOARD.md is in sync.` (`rev=5`, `status=pending_review`) | `[PASS]` |
| `pnpm -r typecheck` | `4/4` projects `0` errors | `[PASS]` |
| `pnpm lint` & `pnpm -r lint` | Root + `4/4` projects `0` errors, `0` warnings | `[PASS]` |
| `pnpm -r test` | `4/4` projects, **`43` test files / `254` tests `100%` green** (`content-schema` `5/30`, `engine` `18/128`, `cli-runner` `3/7`, `mobile-web` `17/89` incl. `v107-update-banner-and-basic-clarity.test.tsx` `6/6`) | `[PASS]` |
| `pnpm check:cleanroom` & `pnpm check:zero-graphics` | `152` files `0` cleanroom violations; `5` manifests + `95` files `0` graphic violations | `[PASS]` |
| `pnpm content:balance-check` | `[BALANCE-GATE-OK]` Gate-M4 / Gate-M5 / Gate-M6 all passed (`bouts=514, draws=0 (0.00%), anomalies=0`, `medianDPS=355.3`, `literacy 0->180 gold=180700`) | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:pwa` + `build:cap` + `pnpm check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK]` **`code_gzip9 = 183,650 B`** (`+9 B` vs Round 1; strictly `<= 183,750 B` Wave 1 guardrail and `< 184,320 B` hard ceiling, **`+670 B` headroom**; `index-Bx8SLqaY.js = 179,584 B`, `index-Bijgbno4.css = 4,066 B`); `world_gzip9 = 104,735 B`; `sw_sri = 6/6 sha256 verified (0 mismatches)`; `zod_leaks = 0`; `[CAP-ARTIFACTS-OK]` `sw_files = 0; total_files = 5` | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web test:viewport` | `VIEWPORT_SMOKE_OK` (`360x780@2x`, `scrollWidth=360` across all `17px` & `21px` views; `startBtnBottom=448`; `explore17.hasZeroFpNoise=false`; `moreTop17.zeroVerticalScroll=true, menuCount=4`; `combatDeck21.headerHeight=92`; `consoleErrors=0`, `pageExceptions=0`, `graphicCount=0`) | `[PASS]` |

### 6.3 Final Wave 1 Sign-Off

- **Round 2 Final Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 0`)
- `v1.0.7` Wave 1 is approved from the independent engineering architecture, gate, bundle-budget, and visual CR perspective to advance to Wave 2 release preparation.
