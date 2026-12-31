# v1.0.5 Wave 2 Independent Engineering & Visual CR Report

- **Target Version / Wave**: `v1.0.5` Wave 2 (`W2-1` Zero-Drawer Flat Combat Specials Grid with `绝` Tag + `W2-2` Zero-Clutter Combat Topbar `说明` & Dynamic `combat-help-drawer` + `W2-3` Skills Sect Card Innate Specials Hint + `W2-4` Bundle Budget `<= 183,200 B` & Real `360x780@2x` Verification)
- **Branch**: `feat/v1.0.5-exp-pacing-and-combat-ui`
- **Workspace Task**: `20261231_v105_web_flat_specials_and_combat_help` (`rev=3`, `status=pending_review`)
- **Reviewer**: `cr-engineering-v2` (Independent Engineering Architecture / Gates / Package Size / Layout & State Mutual-Exclusion CR)
- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 0`)

---

## 1. Scope, Repository Hygiene & Workspace Integrity

| Check Item | Expected | Observed | Status |
|---|---|---|---|
| Wave 2 modified / added files | Strictly inside `apps/mobile-web/{src,tests}/**` | `18` files (`13` modified in `apps/mobile-web/src/**`, `4` modified + `1` added in `apps/mobile-web/tests/**`; `-200` net LOC on modified files: `+1,071 / -1,271` + `321`-line test suite) | `[PASS]` |
| Out-of-scope Wave 2 diff (`packages/content-schema/**`, `content/**`, `package.json`, `pnpm-lock.yaml`, `scripts/**`, `vite.config.ts`, `CHANGELOG.md`) | `0` diff | `0` diff (`packages/engine/**` remains exact Wave 1 sealed state; `anping-demo` `sha256=9a356704a90a...`, `wuxia-world` `sha256=30af1b7aafee...`) | `[PASS]` |
| Encoding & line endings across all 18 Wave 2 files + CR reports | UTF-8 without BOM + LF (`\n`) | `0` BOM, `0` CRLF | `[PASS]` |
| Zero-Emoji / Zero-Graphics / Cleanroom policy | `0` Emoji, `0` graphics, `0` IP violations | `0` Emoji, `0` graphics, `148` files cleanroom `0` violations | `[PASS]` |
| TypeScript strictness | `0` `any`, `0` `@ts-ignore` / `@ts-expect-error` | `0` occurrences across all `18` Wave 2 files | `[PASS]` |
| `/ws` isolated panel health (`ws.py doctor` & `board --check`) | `0 errors, 0 warnings`, `45/45` sealed + `1` active (`pending_review`) | `Doctor OK: 0 errors, 0 warnings.` / `BOARD.md is in sync.` | `[PASS]` |

---

## 2. Independent WSL Full-Gate Execution Matrix (10/10 Green)

All 10 release gates were executed independently inside `WSL Ubuntu-24.04` (`/mnt/d/projects/wuxia-mud`, Node `v22.22.3`) with `set -euo pipefail`:

| Gate Command | Observed Result | Verdict |
|---|---|---|
| `pnpm -r typecheck` | `4/4` projects (`@wuxia/content-schema`, `@wuxia/engine`, `@wuxia/cli-runner`, `@wuxia/mobile-web`) `0` errors | `[PASS]` |
| `pnpm lint` & `pnpm -r lint` | Root + `4/4` projects `0` errors, `0` warnings | `[PASS]` |
| `pnpm -r test` | `4/4` projects, **`40` test files / `239` tests `100%` green** (`content-schema` `5/30`, `engine` `17/124`, `cli-runner` `3/7`, `mobile-web` `15/78` incl. `v105-flat-specials-and-combat-help.test.tsx` `3/3`) | `[PASS]` |
| `pnpm content:balance-check` | `[BALANCE-GATE-OK]` Gate-M4 / Gate-M5 / Gate-M6 all passed (`bouts=514, draws=0 (0.00%), anomalies=0`, `literacy 0->180 gold=180700`) | `[PASS]` |
| `pnpm check:cleanroom` | `[CLEANROOM-OK]` Scanned `148` files under `[packages, apps, content]`, `0` violations | `[PASS]` |
| `pnpm check:zero-graphics` | `[ZERO-GRAPHICS-OK]` Audited `5` manifests and `94` source/content files, `0` violations | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:pwa` + `pnpm check:pwa-artifacts -- --pwa` | `[PWA-ARTIFACTS-OK]` **`code_gzip9 = 183,177 B`** (`<= 183,200 B < 184,320 B`; `index-D9HusNbb.js = 178,970 B`, `index-TM4VIKcV.css = 4,207 B`, **`-39 B` vs Wave 1**, **`1,143 B` headroom**); `world_gzip9 = 104,735 B`; `sw_sri = 6/6 sha256 verified`; `zod_leaks = 0` | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:cap` + `pnpm check:pwa-artifacts -- --cap` | `[CAP-ARTIFACTS-OK]` `sw_files = 0; total_files = 5; world_gzip9 = 104,735 B` | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web test:viewport` | `VIEWPORT_SMOKE_OK` (`360x780@2x`, `worldBundleRequests=1`, `scrollWidth=360` across all `17px` & `21px` views, `combatDeck21`: `headerHeight=92`, `selfWidth=332`, `enemyWidth=332`, `minHeight=44`, `row1SingleLine=true`, `row2SingleLine=true`, `hasAutoBtn=true`, `graphicCount=0`, `consoleErrors=0`, `pageExceptions=0`) | `[PASS]` |

---

## 3. Architecture, Guardrail Closure & Code Audit

### 3.1 Closure of Wave 1 Guardrail `[V105-W1-E2-02]` (Bundle Budget `183,177 B <= 183,200 B` & `21px` Viewport Contract)

- **Genuine Subtraction & Behavior-Preserving Structural Deduplication**:
  - Physically deleted `combat_specials` from `QuickDrawerState`, `combat-specials-drawer`, `singleSpecial` branch, and `combat-specials-btn`.
  - Extracted shared primitives (`cb` chrome button, `dv` container helper in `CyclingTextControl.tsx`; `s: GameStoreState` prop consolidation on `AppViewportShell` and `PureTextOverlaySheet`; `finishOrCommitCombat` & `RESET_PLAY_SESSION` in `gameStore.ts`; unified `STATUS_META` table in `PureTextStatusHeader.tsx`, verified 17/17 token order identical to legacy `STATUS_PRIORITY_TOKENS`; `realmIndexToTierGroup` threshold lookup in `TextSpanButton.tsx`).
  - Net PWA gzip-9 bundle size decreased from Wave 1's `183,216 B` to **`183,177 B`** (`<= 183,200 B` target, `1,143 B` below the `184,320 B` hard ceiling) while adding flat specials, `战斗说明`, and Skills innate actives.
- **`21px` Combat Header & Deck Invariants (`tokens.css:191-202, 349-358`)**:
  - `.combat-ctrl-bar .chrome-action-btn { min-width: 36px; min-height: 38px; padding: 0 5px; }` and `.header-combat-controls { flex: 0 0 auto; }` keep `.status-header.is-combat` at exact `92px` (`90..94px`) with `快进 + 回放(N) + 速度 + 说明` single-line at `360px` width.
  - `.combat-specials-grid` (`grid-template-columns: repeat(2, minmax(0, 1fr))` and `.is-single { grid-template-columns: 1fr }`) sits cleanly above `combat-deck-row-1`, preserving `row1SingleLine=true`, `row2SingleLine=true`, and `minHeight=44` in `viewport-smoke.mjs`.

### 3.2 Flat Specials Grid, `onContextMenu` Disabled-Button Reliability & Strict Mutual Exclusion

- **0..5 Specials Flat Grid (`ContextQuickTextRow.tsx:346-374`)**:
  - `0` specials omits `combat-specials-row` completely (`0px` height); `1` special uses `.is-single` full-width button; `2..5` specials render a 2-column equal-width grid (`min-height: 44px`, `min-width: 0`, `text-overflow: ellipsis`) with pure-text `<span className="special-tag">绝</span>`, bold move name, and compact right-aligned cost/status (`42内`, `75内·停1`, `42内·免`, `冷2合`, `需120级`, `内需68`, `已缴械`, `定身中`).
  - Attaches `onContextMenu={openCombatHelp}` on **both** each `<button>` and the parent `<div data-testid="combat-specials-row">`, ensuring right-click / mobile long-press opens `combat-help-drawer` even on `disabled` special buttons where browsers suppress button-level mouse events.
- **State & Drawer Mutual Exclusion (`PureTextStatusHeader.tsx:118-123`, `gameStore.ts:1080-1082`)**:
  - Opening `说明` (`toggleCombatHelp`) pauses `autoCombatActive` if running, closes any active `replay` overlay, and toggles `{ kind: 'combat_help' }` (`aria-expanded` synced on `combat-help-btn`).
  - `combat_help`, `combat_items`, `combat_switch`, and `replay` are strictly mutually exclusive; any manual combat command (`MANUAL_COMBAT_COMMANDS`) or combat exit (`wasInCombat && !isNowInCombat`) resets `drawer = null`.
  - `combat-help-btn` renders only when `ac?.phase === 'active'`, keeping `post_combat_choice` (`饶命 / 击杀`) clean.
- **Occam's Razor Dynamic Help & Skills Innate Actives (`ContextQuickTextRow.tsx:310-377`, `PureTextOverlaySheet.tsx:746-757`)**:
  - `combat-help-drawer` renders zero hardcoded move encyclopedias: `本战绝招` reads `deck.specials` (`sp.name`, `sp.skillName`, `sp.desc`, cost/cooldown/availability), `本战操作` lists only controls currently mounted on the deck, and `当前状态` mounts only when active stuns/statuses exist.
  - `PureTextOverlaySheet.tsx` renders `data-testid="skill-actives-line-${sk.skillId}"` (`绝招：流云疾刺（耗20内 · 装配即上场）` / `100级解锁 · 装配即上场`) solely on sect cards with `sk.actives?.length > 0`.

---

## 4. Real `360x780 @ 2x` Post-Build Visual Audit (4/4 Screenshots Inspected at High Resolution)

All 4 screenshots (verified byte-identical across `f16865c6-0e74-4685-937b-eb164b64a5ae` and `d9387f6f-b754-4ef2-a102-bbc7d9c06970\v105-screenshots`) were visually audited at `high` resolution:

1. **`v105-1-combat-flat-specials.png` (`208,006 B`)**:
   - Top bar (`92px`) cleanly shows `切磋 · 第 2 合` | `回放(1)  速度 极速  说明` on a single line.
   - Bottom deck displays `[绝] 回风叠刀 42内` and `[绝] 八方连斩 75内·停1` side-by-side above `普攻 | 吸气 | 自动` and `加力+23 | 收手`, with clear visual distinction between amber-badged bordered special cards and basic action pills.
2. **`v105-2-combat-multi-specials.png` (`142,243 B`)**:
   - 4-special loadout renders as a crisp 2x2 grid (`[绝] 长袖拂兵 55内`, `[绝] 落霞连鞭 内需68` disabled, `[绝] 霓裳轻身 冷5合` disabled, `[绝] 太和护脉 42内·免` enabled) above `普攻 | 吸气 | 自动` and `加力0 | 换招 | 收手`, with zero horizontal overflow or clipping at `360px`.
3. **`v105-3-combat-help-drawer.png` (`194,137 B`)**:
   - `说明` active state opens `战斗说明` drawer showing `本战绝招` (`回风叠刀` & `八方连斩` with skill origin, cost/cooldown/availability, and native wuxia `sp.desc`) and `本战操作` (only the 5 active controls), while keeping the flat combat deck visible below.
4. **`v105-4-skills-actives-and-exp.png` (`201,348 B`)**:
   - `武学` sheet displays `清风剑法 24级` (`绝招：流云疾刺（耗20内 · 装配即上场）`) and `两仪柔拳 70级` (`绝招：柔劲暗涌（耗40内 · 装配即上场） / 圆转牵丝（100级解锁 · 装配即上场）`), while `归元吐纳功 30级` (no martial active) omits the line cleanly.

---

## 5. Final Sign-Off

- **Wave 2 Engineering & Visual Gate Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 0`)
- Ready for `@coordinator` / `@release-v101-mgr` to seal `20261231_v105_web_flat_specials_and_combat_help` (`46/46` Sealed) and execute `v1.0.5` Wave 3 release closure.
