# v1.0.8 Wave 2.5 Independent Engineering & Visual CR Report

- **Target Version / Wave**: `v1.0.8` Wave 2.5 (`#793` Combat Visual Hierarchy Overhaul: Prominent HP / FP / Multi-Status Hero Cards & Compact Secondary Combat Log)
- **Branch**: `feat/v1.0.8-prominent-wuxia-guide` (based on `main @ eacf7d42dbe0` = `v1.0.7`, on top of sealed Wave 1 + Wave 2)
- **Workspace Task**: `20261231_v108_combat_status_hierarchy` (`rev=3`, `status=pending_review`)
- **Reviewer**: `cr-engineering-v2` (Independent Engineering Architecture / CSS & Theme Contract Integrity / Viewport Proportions / Gates / Package Size / 3-State Visual CR)
- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 0`)

---

## 1. Scope, Repository Hygiene & Workspace Integrity

| Check Item | Expected | Observed | Status |
|---|---|---|---|
| Wave 2.5 modified files | Strictly `PureTextStatusHeader.tsx`, `PureTextScrollStage.tsx`, `TextBlockView.tsx`, `tokens.css`, and `apps/mobile-web/tests/**` | `4` frontend UI/CSS files (`PureTextStatusHeader.tsx`, `PureTextScrollStage.tsx`, `TextBlockView.tsx`, `tokens.css`) + `4` test files (`v108-prominent-wuxia-guide.test.tsx`, `cr-round1-regressions.test.tsx`, `v106-entry-slots-and-special-ux.test.tsx`, `viewport-smoke.mjs`) | `[PASS]` |
| Forbidden-zone invariance (`packages/**` beyond sealed Wave 2, `content/**`, `scripts/**`, `vite.config.ts`, `package.json`, `pnpm-lock.yaml`, `CHANGELOG.md`) | `0` diff | `0` diff (`FORBIDDEN_DIFF_BYTES = 0`) | `[PASS]` |
| CSS & `data-testid` contract preservation | `0` missing static or dynamic CSS selectors; `.span-*` & `.realm-tier-1..8` preserved; all core combat `data-testid` preserved + new `combat-self-fp-bar` | `161` defined selectors in `tokens.css`; `MISSING_MUST_CSS = []`; `MISSING_STATIC_CSS = []`; `combat-versus-banner`, `combat-self-line`, `combat-enemy-line`, `combat-self-hp-bar`, `combat-self-fp-bar`, `combat-enemy-hp-bar`, `combat-self-crit-badge`, `combat-self-status-badges`, `combat-enemy-status-badges` all intact | `[PASS]` |
| Encoding, line endings & strict TypeScript | UTF-8 without BOM + LF (`\n`), `0` Emoji, `0` TS `any` | `0` BOM, `0` CRLF, `0` Emoji, `0` `: any` / `as any` / `@ts-ignore` / `@ts-expect-error` across all repository source & test files | `[PASS]` |
| `/ws` isolated panel health (`ws.py doctor` & `board --check`) | `0 errors, 0 warnings`, `54/54` sealed (`0444`) + `2` active (`20261231_v108_combat_status_hierarchy` `pending_review`, `20261231_v108_release_and_verify` `open`) | `Doctor OK: 0 errors, 0 warnings.` / `BOARD.md is in sync.` | `[PASS]` |

---

## 2. Independent WSL Full-Gate Execution Matrix (10/10 Green)

All 10 release gates were executed independently inside `WSL Ubuntu-24.04` (`/mnt/d/projects/wuxia-mud`, Node `v22.22.3`) with `set -euo pipefail`:

| Gate Command | Observed Result | Verdict |
|---|---|---|
| `pnpm -r typecheck` | `4/4` projects (`@wuxia/content-schema`, `@wuxia/engine`, `@wuxia/cli-runner`, `@wuxia/mobile-web`) `0` errors | `[PASS]` |
| `pnpm lint` & `pnpm -r lint` | Root + `4/4` projects `0` errors, `0` warnings | `[PASS]` |
| `pnpm -r test` | `4/4` projects, **`45` test files / `261` tests `100%` green** (`content-schema` `5/30`, `engine` `19/132`, `cli-runner` `3/7`, `mobile-web` `18/92`) | `[PASS]` |
| `pnpm check:cleanroom` | `[CLEANROOM-OK]` Scanned `154` files under `[packages, apps, content]`, `0` violations | `[PASS]` |
| `pnpm check:zero-graphics` | `[ZERO-GRAPHICS-OK]` Audited `5` manifests and `95` source/content files, `0` violations | `[PASS]` |
| `pnpm content:balance-check` | `[BALANCE-GATE-OK]` Gate-M4 / Gate-M5 / Gate-M6 all passed (`bouts=514, draws=0 (0.00%), anomalies=0`) | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:pwa` + `build:cap` + `pnpm check:pwa-artifacts -- --all` | `[PWA-ARTIFACTS-OK]` **`code_gzip9 = 184,294 B`** (`< 184,320 B` `180 KiB` hard ceiling, **`+26 B` headroom**; `index-N2B8XgG9.js = 180,175 B`, `index-CV_5ryib.css = 4,119 B`, `54` Vite modules); `world_gzip9 = 104,735 B`; `sw_sri = 6/6 sha256 verified (0 mismatches)`; `zod_leaks = 0`; `[CAP-ARTIFACTS-OK]` `sw_files = 0; total_files = 5` | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web test:viewport` | `VIEWPORT_SMOKE_OK` (`360x780@2x`, `scrollWidth=360` across all `17px` & `21px` views; `createMetrics.startBtnBottom=448`; `moreTop17.zeroVerticalScroll=true, menuCount=4`; `help21.cardCount=6`; `combatDeck21`: `headerHeight=218` within `200..330`, `selfWidth=336 === enemyWidth=336`, `hpBarHeight=10 >= 9`, `stageIsCombat=true`, `stageFontPx="13px"`, `row1SingleLine=true`, `row2SingleLine=true`; `triggerLayout21`: `top=424, bottom=468 <= 780`; `consoleErrors=0`, `pageExceptions=0`, `graphicCount=0`) | `[PASS]` |

---

## 3. Architecture, Multi-Theme & Layout Hierarchy Deep-Dive (`P0 = 0, P1 = 0, P2 = 0`)

1. **Prominent Primary Hero Cards (`.sth.is-combat`, `.vs-box`, `.vs-c`, `.vs-bar`, `.vs-sts`)**:
   - `.sth.is-combat` switches to `height: auto` (`tokens.css:116`) so the dual self/enemy cards expand naturally from `212px` (`27.2%` of `780px` viewport in standard combat) to `239px` (`30.6%` with single stun pill) and `291px` (`37.3%` under extreme 5-pill multi-debuff + internal injury) while leaving `295–374px` (`37.8%–47.9%`) for the scrollable combat stage and `157px` (`20.1%`) for the thumb-zone command deck.
   - `[我]` card (`combat-self-line`, `PureTextStatusHeader.tsx:201-212`): `4px` `--hl` left camp border, `20x20` `我` stamp, `15px` bold `你` + active attack skill name, right-aligned external injury stage or solid `[气血危急]` badge (`<= 30%`, `combat-self-crit-badge`), `18px` bold tabular-nums `气血 aHp/aMaxHp` + right `%` + `10px` rounded pure-CSS bar (`combat-self-hp-bar` with 3-tier fill: `> 60%` `--hl`, `31–60%` `.is-w` `--acc`, `<= 30%` `.is-d` `--dmg`), `13.5px` bold `内力 aFp/aMaxFp` + `%` + `6px` rounded `--lnk` bar (`combat-self-fp-bar`), and dedicated `.vs-sts` status pill row (`combat-self-status-badges`).
   - `[敌]` card (`combat-enemy-line`, `PureTextStatusHeader.tsx:213-221`): `4px` `--dmg` left camp border, `20x20` `敌` stamp, `15px` bold `enemyName` + ellipsized perceived realm (`enemyRealm`), right-aligned external injury stage (carrying `combat-enemy-status-badges` fallback testid when `enemyPills` is empty to preserve backward test contracts), `18px` bold `气血 tHp/tMaxHp` + `内伤(满N)` + `%` + `10px` `--dmg` bar (`combat-enemy-hp-bar`), and dedicated `.vs-sts` pill row when enemy statuses are active.
   - Status priority & pill styling (`PureTextStatusHeader.tsx:33, 74, 158-171`, `tokens.css:137-138`): `(STATUS_PRIORITY_TOKENS.indexOf(w) + 1 || 99)` maps index `0` (`停手`) -> `1`, index `1` (`定身`) -> `2`, ..., `-1` -> `99` with zero off-by-zero error; hard crowd-control (`停手`/`定身`) renders solid `.hcb` (`--df`/`--dt`) with explicit action impact (`· 无法出招` / `· 暂难反击`), `缴械`/`中毒` render `--dmg` outlined pills, stat debuffs & `内伤(满N)` render `--acc` outlined pills, and buffs render `--hl` outlined pills.
2. **Compact Secondary Combat Log (`.sst.is-combat` & `TextBlockView.tsx:119-142`)**:
   - `PureTextScrollStage.tsx:180` attaches `.is-combat` when `isCombatDisplayActive` is true, locking combat scroll-stage typography to `13px`, `line-height: 1.48`, `padding: 8px 14px`, `color: var(--ink2)`, and `.tbk { margin-bottom: 0.5em }` (`tokens.css:306-311`) regardless of whether the user's exploration body font is `17px` or `21px`.
   - `is-combat .i-pc` (`tokens.css:309`) explicitly restores `font-size: 14px; line-height: 2.1; color: var(--ink)` so post-combat duel choice buttons (`饶其性命` / `痛下杀手`) remain full-sized and thumb-friendly (`triggerLayout21`: `top=424, bottom=468 <= 780`).
   - `TextBlockView.tsx:140` classifies `【你` / `└ 你` as `.ct-s` (`2px solid var(--hl)`) and enemy turns / `└ 毒素发作` as `.ct-e` (`2px solid var(--dmg)`), while `.ct-sub` (`12.5px`) + `.nowrap` prevent orphan digit wraps.
3. **3-Theme Token Compatibility (`paper` / `night` / `terminal`)**:
   - Every new rule in `tokens.css:116-139, 303-311` exclusively uses existing semantic CSS custom properties (`--bg`, `--bg2`, `--bg3`, `--bgp`, `--ln`, `--ink`, `--ink2`, `--ink3`, `--lnk`, `--hl`, `--acc`, `--dmg`, `--df`, `--dt`), ensuring high-contrast legibility across `paper`, `night`, and `terminal` themes with `0` hardcoded hex colors.

---

## 4. Real `360x780 @ 2x` (`720x1560`) 3-State Visual Audit (3/3 Verified)

All 3 post-build `720x1560` screenshots in `v108-screenshots\` were visually inspected at `high` resolution:

1. `v108-4-combat-versus-clarity.png` (`169,437 B`, `720x1560`, `sha256=58dbd830dd3d517b`): Round 3 normal exchange vs `周教头`; dual `[我]` (`气血 582/709 82%` `10px` green bar + `内力 2093/2436 86%` `6px` blue bar) and `[敌]` (`气血 572/680 84%` `10px` red bar) cards command immediate visual dominance at the top, while Round 2's 2-turn narrative sits compactly below in calm `13px` secondary ink with generous whitespace above the command deck.
2. `v108-5-combat-stun-debuff.png` (`150,940 B`, `720x1560`, `sha256=c85aa67976e94ccd`): Round 4 mid-HP stun scenario (`气血 334/709 47%` amber bar + solid red `停手 2合 · 无法出招` pill on its own row, matching bottom deck `定身中` / `跳过本合`); directly resolves the user's feedback by making character vitals and control lock unmistakable at first glance.
3. `v108-6-combat-crit-multistatus.png` (`176,349 B`, `720x1560`, `sha256=6410db664ef3b254`): Round 6 critical multi-status stress test (`[气血危急]`, red `185/530 26%`, 5 self pills wrapping cleanly in 2 rows + enemy `内伤(满680) 32%` and 2 enemy pills); zero clipping, zero horizontal overflow (`scrollWidth = 360`), and compact 3-entry Round 5 log remains fully visible without scrolling.

---

## 5. Final Sign-Off

- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 0`)
- `v1.0.8` Wave 2.5 combat visual hierarchy overhaul is approved to seal and proceed to final `v1.0.8` version freeze and release verification.
