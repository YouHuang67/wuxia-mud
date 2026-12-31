# v1.0.8 Wave 1+2 Independent Engineering & Visual CR Report

- **Target Version / Wave**: `v1.0.8` Wave 1+2 Merged Delivery (`#762` Prominent Classic-Wuxia 6-Card Gameplay Guide & 5 Zero-Clutter Direct Entries + `#764`/`#765` Combat Versus Dual-Card Header & Battle-Log Camp Clarity)
- **Branch**: `feat/v1.0.8-prominent-wuxia-guide` (based on `main @ eacf7d42dbe0` = `v1.0.7`)
- **Workspace Task**: `20261231_v108_prominent_wuxia_guide` (`rev=3`, `status=pending_review`)
- **Reviewer**: `cr-engineering-v2` (Independent Engineering Architecture / Store & CSS Contract Integrity / Gates / Package Size / Viewport & Visual CR)
- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 0`)

---

## 1. Scope, Repository Hygiene & Workspace Integrity

| Check Item | Expected | Observed | Status |
|---|---|---|---|
| Wave 1+2 modified / added files | Strictly `apps/mobile-web/src/**` & `apps/mobile-web/tests/**` | `24` files (`17` modified in `apps/mobile-web/src/**`, `6` modified + `1` added `v108-prominent-wuxia-guide.test.tsx` in `apps/mobile-web/tests/**`) | `[PASS]` |
| Out-of-scope invariance (`packages/**`, `content/**`, `scripts/**`, `apps/cli-runner/**`, `apps/mobile-web/vite.config.ts`, `package.json`, `pnpm-lock.yaml`, `CHANGELOG.md`) | `0` diff | `0` diff (`FORBIDDEN_DIFF_BYTES = 0`; `anping-demo` `sha256=9a356704a90a...`, `wuxia-world` `sha256=30af1b7aafee...`) | `[PASS]` |
| CSS & `data-testid` contract preservation | `0` missing static or dynamic CSS selectors; `.span-emphasis` and all `TextSpanButton` classes preserved; `0` broken test-referenced `data-testid` | `160` defined selectors in `tokens.css`; `MISSING_MUST_CSS = []` (`.span-emphasis/.span-accent/.span-damage/.span-heal/.span-warning/.span-inspect-link/.span-entity-link/.s-ex/.s-ds/.realm-tier-1..8` all present); `MISSING_STATIC_CSS = []`; `REMOVED_TEST_REFERENCED_TOKENS = []` | `[PASS]` |
| Source-level banned tokens & encoding hygiene | UTF-8 without BOM + LF (`\n`), `0` Emoji, `0` `any`, `0` banned copy tokens | `0` BOM, `0` CRLF, `0` Emoji, `0` `any` / `@ts-ignore` / `@ts-expect-error`, `0` banned tokens across all 24 files | `[PASS]` |
| `/ws` isolated panel health (`ws.py doctor` & `board --check`) | `0 errors, 0 warnings`, `52/52` sealed (`0444`) + `1` active (`pending_review`) | `Doctor OK: 0 errors, 0 warnings.` / `BOARD.md is in sync.` | `[PASS]` |

---

## 2. Independent WSL Full-Gate Execution Matrix (10/10 Green)

All 10 release gates were executed independently inside `WSL Ubuntu-24.04` (`/mnt/d/projects/wuxia-mud`, Node `v22.22.3`) with `set -euo pipefail`:

| Gate Command | Observed Result | Verdict |
|---|---|---|
| `pnpm -r typecheck` | `4/4` projects (`@wuxia/content-schema`, `@wuxia/engine`, `@wuxia/cli-runner`, `@wuxia/mobile-web`) `0` errors | `[PASS]` |
| `pnpm lint` & `pnpm -r lint` | Root + `4/4` projects `0` errors, `0` warnings | `[PASS]` |
| `pnpm -r test` | `4/4` projects, **`44` test files / `257` tests `100%` green** (`content-schema` `5/30`, `engine` `18/128`, `cli-runner` `3/7`, `mobile-web` `18/92` incl. `v108-prominent-wuxia-guide.test.tsx` `3/3` and `v107` `.span-*` CSS contract test `6/6`) | `[PASS]` |
| `pnpm check:cleanroom` | `[CLEANROOM-OK]` Scanned `153` files under `[packages, apps, content]`, `0` violations | `[PASS]` |
| `pnpm check:zero-graphics` | `[ZERO-GRAPHICS-OK]` Audited `5` manifests and `95` source/content files, `0` violations | `[PASS]` |
| `pnpm content:balance-check` | `[BALANCE-GATE-OK]` Gate-M4 / Gate-M5 / Gate-M6 all passed (`bouts=514, draws=0 (0.00%), anomalies=0`, `medianDPS=355.3`, `literacy 0->180 gold=180700`) | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:pwa` + `build:cap` + `pnpm check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK]` **`code_gzip9 = 184,128 B`** (`<= 184,150 B` Wave 1+2 merged budget guardrail, `< 184,320 B` hard ceiling, **`+192 B` headroom**; `index-Cy59q03i.js = 180,042 B`, `index-C3aDLQ49.css = 4,086 B`, `54` Vite modules); `world_gzip9 = 104,735 B`; `sw_sri = 6/6 sha256 verified (0 mismatches)`; `zod_leaks = 0`; `[CAP-ARTIFACTS-OK]` `sw_files = 0; total_files = 5` | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web test:viewport` | `VIEWPORT_SMOKE_OK` (`360x780@2x`, `scrollWidth=360` across all `17px` & `21px` views; `createMetrics.startBtnBottom=448 <= 780`; `explore17.entitySingleRow=true, minBtnHeight=44`; `moreTop17.zeroVerticalScroll=true, menuCount=4`; `help21.cardCount=6`; `combatDeck21.headerHeight=112` within `100..118`, `selfWidth=336 === enemyWidth=336`, `row1SingleLine=true`, `row2SingleLine=true`; `consoleErrors=0`, `pageExceptions=0`, `graphicCount=0`) | `[PASS]` |

---

## 3. Architecture, Formula Fidelity & Layout Deep-Dive (`P0 = 0, P1 = 0, P2 = 0`)

1. **Shared 6-Card `WuxiaGuideBody` & 100% Engine Formula Fidelity (`VersionUpdateBar.tsx:176-225`)**:
   - Single data-driven `GUIDE_RAW` table shared across both `PureTextOverlaySheet` (`tab === 'help'`) and `CharacterCreateView` (`showGuide`) with zero copy duplication.
   - Cross-checked line-by-line against `packages/engine/src/formulas.ts`, `stats.ts`, and compiled `wuxia-world.bundle.json`:
     - Passive attribute divisors: `basic_unarmed -> str / 10`, `basic_dodge -> agi / 10` (accurately stating `加命中脱战` without fabricated turn-order claims), `skill_literacy -> int / 10`, `basic_force -> bon / 10`.
     - Core formulas: `computeEffectiveSkillLevel = specialLv + floor(basicLv / 2)`; `computeFullHp = max(100, 100 + floor(maxfp / 4) + ageTerm + sectBonus)`; `fpPlus <= min(maxfp, floor(forceEffLv / 2))`; `computePhysicalDamage` `fpSpent > 0` unlocks `floor(min(remainingFp, 3000) / 20)` (`+150` cap) while `fpSpent === 0` gives `0` and `hasWeapon` divides `fpSpent` by `6`; `MORALS_MIDLINE = 128`.
2. **5 Prominent Zero-Clutter Direct Guide Entries**:
   - Explore dock (`ContextQuickTextRow.tsx:793-797`): warm-amber bordered `指南` (`quick-guide-btn`, `.gd-b`) beside `休整` inside `.sh-act`, preserving single-row height (`entitySingleRow=true`).
   - Rest drawer (`ContextQuickTextRow.tsx:122-126, 767`): `指南` (`rest-guide-btn`) beside `收起` in sticky `.qd-hd`.
   - Skills & Character overlay headers (`PureTextOverlaySheet.tsx:744-747`): `指南` (`sheet-guide-btn`) beside `返回` only on `skills` and `character` tabs (omitted on `inventory`, `help`, `replay`, etc.).
   - Entry / Save Hub / New Character sub-view (`CharacterCreateView.tsx:71-76, 159-169`): `玩法指南` / `指南` (`entry-guide-btn`) aligned right on the title row (`startBtnBottom = 448 <= 780`), toggling in-place `<WuxiaGuideBody />` with `← 返回` (`entry-guide-back-btn`).
   - More sheet (`PureTextOverlaySheet.tsx:227-246`): `玩法指南` (`more-open-help`, `.gd-m` left accent bar) promoted to item `#1` with subtitle `属性 · 基本功 · 打坐 · 加力 · 战斗速查`, preserving `menuCount = 4` and `17px zeroVerticalScroll = true`.
3. **Combat Dual-Card Header & Battle-Log Camp Clarity (`PureTextStatusHeader.tsx:134-207`, `TextBlockView.tsx:133-152`, `tokens.css:108-126, 297-299`)**:
   - `.sth.is-combat` (`112px`, locked `--fc: 14px`) renders `.cb-bar` (`36px`) + `.vs-box` (`75px`) containing two symmetric `336px` cards (`.vs-c` for self with `--hl` border/stamp/bar, `.vs-c.is-e` for enemy with `--dmg` border/stamp/bar) and `3px` pure-CSS percentage HP bars (`combat-self-hp-bar`, `combat-enemy-hp-bar`, `0` `<svg>`/`<canvas>`/`<img>`).
   - Self card uses calm `--ink` when healthy (`> 30%` `fullHp`), switches to `.hcb` (`血 X/Y·危`) + `--dmg` bar fill only at `<= 30%`, preserves `[伤]` / `[伤·满Y]` internal-injury tags, and removes duplicate `(加力N)` from `内 X/Y`.
   - Enemy card places perceived realm (`enemyRealm`, `.ds.vs-rl` with `text-overflow: ellipsis`) immediately next to `enemyName`, and displays `血 X/Y` + status badges (prioritizing `--acc` active status over external injury description) on the right.
   - `TextBlockView.tsx:122-152` applies `.ct-s` (`border-left: 3px solid var(--hl)`) to player turns (`【你` / `└ 你`), `.ct-e` (`border-left: 3px solid var(--dmg)`) to enemy turns (`【<敌名>`), neutral border to non-directional blocks (item heal / poison tick), and `.ct-sub` (`0.88em`, `text-wrap: pretty`) + `.nowrap` per `' · '` clause inside parenthetical summaries—working identically both during live beat-by-beat playback and post-playback / replay views.
4. **Lossless Store & JSX Bundle Compression (`gameStore.ts:367-386`, `App.tsx:26`, `CyclingTextControl.tsx:172-179`)**:
   - Replacing external runtime `zustand` (`createStore` / `useStore` + shim, 3 modules) with an exact 20-line `StoreApi<T>`-compatible `makeStore` + React 19 native `useSyncExternalStore(store.subscribe, store.getState)` and `WebPlatformAdapter` private `this.c` field cleanly absorbed the entire 6-card guide + dual-card combat UI within `184,128 B < 184,320 B` without touching any engine logic, save schema, or `.span-*` dynamic contract.
   - Minor non-blocking observation for future bundle maintenance: `fr(...ch)` (`jsxs(Fragment, { children: ch })`) works cleanly in production React builds without warnings; in dev/test `react-jsx-dev` runtime, static arrays inside `jsxs` preserve existing behavior (`0` runtime errors, `257/257` tests green).

---

## 4. Real `360x780 @ 2x` (`720x1560`) Visual Audit (4/4 Verified)

All 4 post-build light-paper screenshots were visually inspected at `high` resolution and verified byte-identical between worker and coordinator directories:

1. `v108-1-prominent-guide-entries.png` (`122,090 B`, `720x1560`, `sha256=e8aeea8136ebe41e`): Explore view at `安平武馆`; warm-amber bordered `指南` button sits cleanly beside `休整` on a single 44px row (`人物 [周教头·师] ... 休整 [指南]`), zero crowding, compass and 5 bottom tabs crisp.
2. `v108-2-wuxia-guide-attributes-skills.png` (`284,588 B`, `720x1560`, `sha256=d247f08e5139e73d`): `玩法指南` overlay upper scroll (`一 · 四维属性与资历`, `二 · 基本功与门派武学`, top of `三 · 打坐修内与气血上限`); amber left accent border, bold key-value rhythm, high contrast, zero overflow.
3. `v108-3-wuxia-guide-meditate-fpplus.png` (`277,634 B`, `720x1560`, `sha256=a5651b278f15f3d0`): `玩法指南` lower scroll (`三 · 打坐修内与气血上限`, `四 · 加力与内力增伤诀窍`, `五 · 战斗、疗伤与挂机`); formulas and weapon-vs-unarmed `fpPlus` tips are immediately scannable in 1–2 lines per bullet.
4. `v108-4-combat-versus-clarity.png` (`203,669 B`, `720x1560`, `sha256=ada42fbfec98389c`): Spar vs `周教头` Round 2; `[我] 血 341/402 | 内 1168/1210 [停手1合]` (green camp border/stamp/3px HP bar, calm dark ink HP, zero duplicate `(加力22)`) and `[敌] 周教头 看不透深浅 | 血 562/680 数处淤青` (cinnabar camp border/stamp/3px HP bar) separate self vs enemy at a glance; battle log shows crisp green/red left turn bars and clean clause wrapping (`你耗内 42 · 自身定身 1 合）`, `敌耗内 20）` with zero orphan digit wraps).

---

## 5. Final Sign-Off

- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 0`)
- `v1.0.8` Wave 1+2 merged frontend delivery is approved to proceed to release packaging and final verification.
