# v1.0.6 Wave 2 Independent Engineering & Visual CR Report

- **Target Version / Wave**: `v1.0.6` Wave 2 (`R1` Clickable `aria-disabled` Specials & `内 0/0` Combat Header + `R2` Unified Warm-Paper Single/Multi Special Layout + `R3` Frontend `武功进度` Sync + `R4` Shared `VersionUpdateBar` + `R5` Save-First Entry Hub vs Create Toggle + `R6` 4-Slot Multi-Character Isolation `R6-INV-1/2/3` & `future_locked` Protection + `S1~S5` Bundle Deduplication)
- **Branch**: `feat/v1.0.6-entry-slots-and-special-ux` (based on `main @ 94490413e545`)
- **Workspace Task**: `20261231_v106_web_entry_slots_and_special_ux` (`rev=3`, `status=pending_review`)
- **Reviewer**: `cr-engineering-v2` (Independent Engineering Architecture / Multi-Slot State & Storage Invariants / Gates / Package Size / Viewport & Visual CR)
- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 0`)

---

## 1. Scope, Repository Hygiene & Workspace Integrity

| Check Item | Expected | Observed | Status |
|---|---|---|---|
| Wave 2 modified / added files | Strictly inside `apps/mobile-web/{src,tests}/**` | `22` files (`16` modified + `1` added `VersionUpdateBar.tsx` in `apps/mobile-web/src/**`, `4` modified + `1` added `v106-entry-slots-and-special-ux.test.tsx` in `apps/mobile-web/tests/**`) | `[PASS]` |
| Sealed Wave 1 & out-of-scope invariance (`packages/**`, `apps/cli-runner/**`, `content/**`, `scripts/**`, `apps/mobile-web/vite.config.ts`, `package.json`, `pnpm-lock.yaml`, `CHANGELOG.md`) | `0` Wave 2 diff | `packages/engine/**` byte-identical to sealed Wave 1 (`48/48` `0444`); all other paths `0` diff (`anping-demo` `sha256=9a356704a90a...`, `wuxia-world` `sha256=30af1b7aafee...`) | `[PASS]` |
| Source-level banned legacy jargon in `packages/engine/src` & `apps/mobile-web/src` | `0` hits for `内需`, `内力需`, `招式熟练` | `0` hits across all source files | `[PASS]` |
| Encoding, line endings & strict TypeScript across all 22 Wave 2 files | UTF-8 without BOM + LF (`\n`), `0` Emoji, `0` `any` | `0` BOM, `0` CRLF, `0` Emoji, `0` `any` / `@ts-ignore` / `@ts-expect-error` | `[PASS]` |
| `PureTextScrollStageProps` & `data-testid` contract preservation | `0` signature break, `0` stripped `data-testid` | `PureTextScrollStageProps` 100% unchanged; all existing & new `data-testid` hooks intact | `[PASS]` |
| `/ws` isolated panel health (`ws.py doctor` & `board --check`) | `0 errors, 0 warnings`, `48/48` sealed + `1` active (`pending_review`) | `Doctor OK: 0 errors, 0 warnings.` / `BOARD.md is in sync.` | `[PASS]` |

---

## 2. Independent WSL Full-Gate Execution Matrix (10/10 Green)

All 10 release gates were executed independently inside `WSL Ubuntu-24.04` (`/mnt/d/projects/wuxia-mud`, Node `v22.22.3`) with `set -euo pipefail`:

| Gate Command | Observed Result | Verdict |
|---|---|---|
| `pnpm -r typecheck` | `4/4` projects (`@wuxia/content-schema`, `@wuxia/engine`, `@wuxia/cli-runner`, `@wuxia/mobile-web`) `0` errors | `[PASS]` |
| `pnpm lint` & `pnpm -r lint` | Root + `4/4` projects `0` errors, `0` warnings | `[PASS]` |
| `pnpm -r test` | `4/4` projects, **`42` test files / `248` tests `100%` green** (`content-schema` `5/30`, `engine` `18/128`, `cli-runner` `3/7`, `mobile-web` `16/83` incl. `v106-entry-slots-and-special-ux.test.tsx` `4/4` & `update-check.test.tsx` `14/14`) | `[PASS]` |
| `pnpm content:balance-check` | `[BALANCE-GATE-OK]` Gate-M4 / Gate-M5 / Gate-M6 all passed (`bouts=514, draws=0 (0.00%), anomalies=0`, `medianDPS=355.3`, `literacy 0->180 gold=180700`) | `[PASS]` |
| `pnpm check:cleanroom` | `[CLEANROOM-OK]` Scanned `151` files under `[packages, apps, content]`, `0` violations | `[PASS]` |
| `pnpm check:zero-graphics` | `[ZERO-GRAPHICS-OK]` Audited `5` manifests and `95` source/content files, `0` violations | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:pwa` + `pnpm check:pwa-artifacts -- --pwa` | `[PWA-ARTIFACTS-OK]` **`code_gzip9 = 183,491 B`** (`<= 183,500 B` Wave 2 guardrail, `< 184,320 B` hard ceiling, **`+829 B` headroom**; `index-DN_3yllm.js = 179,209 B`, `index-CFcMtshF.css = 4,282 B`); `world_gzip9 = 104,735 B`; `sw_sri = 6/6 sha256 verified (0 mismatches)`; `zod_leaks = 0` | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:cap` + `pnpm check:pwa-artifacts -- --cap` | `[CAP-ARTIFACTS-OK]` `sw_files = 0; total_files = 5; world_gzip9 = 104,735 B` | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web test:viewport` | `VIEWPORT_SMOKE_OK` (`360x780@2x`, `worldBundleRequests=1`, `scrollWidth=360` across all `17px` & `21px` views; `createMetrics.startBtnBottom=448 <= 780`; `explore17.hasZeroFpNoise=false`; `moreTop17`: `zeroVerticalScroll=true, menuCount=4`; `combatDeck21`: `headerHeight=92, selfWidth=332, enemyWidth=332, minHeight=44, row1SingleLine=true, row2SingleLine=true`; `consoleErrors=0`, `pageExceptions=0`, `graphicCount=0`) | `[PASS]` |

---

## 3. Architecture, Invariants & Guardrail Closure Audit

### 3.1 Closure of Wave 1 Guardrail `[V106-W1-E2-01]` (Bundle Budget `183,491 B <= 183,500 B`)

- **Behavior-Preserving `S1 ~ S5` Structural Deduplication**:
  - `CyclingTextControl.tsx` (`mkEl` via `jsx`/`jsxs` from `react/jsx-runtime`, exporting `dv/dvt/dvk/sn/snt/bd` & `ib/cb/pb` with `BtnOpts`) matches TypeScript's automatic JSX runtime semantics (`jsx` for single child / `.map()` dynamic arrays, `jsxs` for static positional tuples) with `0` React key warnings.
  - `VersionUpdateBar.tsx` unifies `VersionUpdateBar`, `Wxm1ImportBox`, `formatSlotSummaryLine`, and `formatSlotConfirmText` across `CharacterCreateView` and `PureTextOverlaySheet` with zero duplicated SW update state machines.
  - `PureTextStatusHeader.tsx` exports `collectCombatStatusItems` shared with `gameStore` and `ContextQuickTextRow`; `storage.ts` shares `withSlotWrite` across `saveSlot` and `deleteSlot`; `tokens.css` adds only `+75 B` gz9 (`4,207 B -> 4,282 B`).
  - Net PWA code bundle lands at **`183,491 B <= 183,500 B`** (`+176 B` net over Wave 1 while adding full multi-slot isolation, Save Hub, `deleteSlot`, `VersionUpdateBar` on login, and clickable special guidance), leaving `829 B` below the `184,320 B` hard gate without touching `vite.config.ts` or stripping `data-testid`.

### 3.2 Multi-Character Slot Isolation & Storage Invariants (`R5` + `R6` + `R6-INV-1/2/3`)

- **Physical Compatibility & `future_locked` Atomic Guard (`storage.ts:25-39, 240-335`)**:
  - Retains exact IndexedDB keys `['auto', 'slot_1', 'slot_2', 'slot_3']` mapped to `档位1 ~ 档位4`, populates `sectName` in `listSlots`, and implements `deleteSlot(slotId)` deleting from both `STORE_SLOTS` and `STORE_SLOTS_BAK` in one `readwrite` transaction.
  - `withSlotWrite` inspects primary (and backup when primary is empty) for `UNSUPPORTED_FUTURE_VERSION` before mutating, throwing `FutureVersionProtectedError` so `future_locked` slots cannot be overwritten or deleted via either `saveSlot` or `deleteSlot`.
- **`R6-INV-1` Zero Cross-Slot Async Race (`gameStore.ts:475-545`)**:
  - `persistAutoSave(stateToSave, targetSlot, debounced)` captures `targetSlot` by value (`pendingDebouncedSave = [targetSlot, stateToSave, syncedMeta]`), serializes all IndexedDB writes onto `saveChain`, and executes `await flushPendingSaveNow()` at the entry of `returnToCreateScreen`, `loadFromSlot`, `commitNewSlot` (`startNewGame` / `importFromWxm1` / `importFromJson`), `saveToManualSlot`, and `deleteSlot` before changing `activeSlotId`.
- **`R6-INV-2` Per-Slot `wallIdle` Cursor Isolation & Legacy Migration (`gameStore.ts:413-421, 547-557, 687-717, 1280-1340`)**:
  - Maps `'auto'` -> `metaStorageKey` (preserving `v0.1.2 ~ v1.0.5` & multi-tab tests) and `'slot_1..3'` -> `${metaStorageKey}:${slotId}`, while persisting `{ wallIdle }` in `SaveEnvelope.extensions`.
  - `abortIfStaleTab` scopes staleness detection and reload to `get().activeSlotId` so two tabs playing different characters never collide.
  - `new_game`, `external_import`, cross-slot `saveToManualSlot` (`!isSame`), and `deleteSlot` explicitly clear `localStorage` for the target slot (`rwLocalMeta(slotId, null)`), preventing stale high `eventSeq` cursors from poisoning a new character.
  - Legacy `slot_1..3` saves without `extensions.wallIdle` anchor at `nowMs` on first load (zero 30-day offline explosion) and immediately persist `wallIdle` for subsequent independent offline progression, whereas legacy `'auto'` preserves `saved_at` offline continuity.
- **`R6-INV-3` Full-Slot & Cold-Boot Guards (`gameStore.ts:776-796`, `CharacterCreateView.tsx:54-145, 212-302`)**:
  - `App.tsx` passes `booted={s.booted}`; `!booted` renders `entry-booting-view` (`entry-booting-hint`), eliminating cold-boot creation-form flash.
  - When `validSaves.length > 0 && !creatingNew`, `CharacterCreateView` renders `entry-save-hub` sorted by `Date.parse(savedAt)` descending with primary `继续江湖` (`primary-ink-btn`), without mounting the creation `<form>`.
  - When `4/4` slots are occupied, `commitNewSlot` rejects implicit overwrites; UI requires explicit slot selection (`entry-overwrite-slot-picker`, with `future_locked` slots `disabled`) plus a `400ms` `TwoStepConfirmPrompt` (`entry-overwrite-confirm`).
  - `More` tab's `more-switch-character-btn` uses `chrome-action-btn is-pill more-switch-btn` (not `.more-nav-item`), keeping `menuCount === 4` and `17px` `zeroVerticalScroll === true`.

### 3.3 `R1 / R2 / R3` Combat Special UX & Layout Invariants

- **`R1` Clickable `aria-disabled` Guidance & Conditional `内 0/0` (`ContextQuickTextRow.tsx:127-131, 369-396`, `PureTextStatusHeader.tsx:167, 200-203`, `gameStore.ts:978-984`)**:
  - `fmtSpecialMeta` removes `.replace(/^内力需/, '内需')`, surfacing `内力0/20` / `内力38/42` directly from engine single source.
  - Special buttons use `aria-disabled={!sp.enabled || undefined}` instead of native `disabled`; left-click dispatches `COMBAT_SPECIAL` to engine `resolveCombatSpecialInPlace`, where `!res.accepted` updates `COMBAT_INLINE_NOTICE_KEY` in-place, exits `isReviewing` (`isReviewing: false`), keeps `committedState === prevState`, and performs **0 IndexedDB writes**; right-click / long-press (`onContextMenu`) still opens `combat-help-drawer` (with top `combat-help-special-howto`).
  - `PureTextStatusHeader` renders `内 0/0` strictly inside the combat header branch when `hasCombatActives` is true (`aMaxFp > 0 || aFp > 0 || hasCombatActives`), keeping exploration mode `hasZeroFpNoise === false` and 0-special combat headers clean.
- **`R2` Paper-Ink Single/Multi Special Styling (`tokens.css:342-354`)**:
  - `.combat-specials-grid > button` uses `background: var(--bg-page)` instead of stark `.compass-btn` white; `.is-single > button` centers content (`justify-content: center; gap: 10px`), eliminating the ~200px void; `[aria-disabled="true"]` uses `background: transparent; border-style: dashed; color: var(--ink-sub); opacity: 0.78; cursor: pointer`.
- **`R3` Frontend Copy Sync**:
  - `ContextQuickTextRow.tsx` (`npc-spar-growth-hint`) and `PureTextOverlaySheet.tsx` (`HELP_GUIDE_ITEMS`) both align on `武功进度（免耗潜能）`.

---

## 4. Real `360x780 @ 2x` (`720x1560`) Post-Build Visual Audit (6/6 Screenshots Inspected at High Resolution)

All 6 screenshots were verified byte-identical across `c4ec74c3-70ae-471a-8b9a-a44fb25d26f7\v106-screenshots` and `d9387f6f-b754-4ef2-a102-bbc7d9c06970\v106-screenshots`, exact PNG dimensions `720x1560` (`360x780 @ 2x`), and visually audited at `high` resolution:

1. **`v106-1-login-hub-multi-slots.png` (`83,043 B`, `sha256=7578e1bf4c768120`)**:
   - Displays `武侠文字坛` / `安平镇 · 本地存档 2/4` with primary card `【档位2】 青衫客` (`继续江湖`), secondary card `【档位1】 苏轻烟` (`继续` / `删除`), `+ 新建侠客` | `导入存档码`, and bottom `当前版本 v1.0.5` | `检查更新` — zero unfolded creation stat form.
2. **`v106-2-login-create-mode.png` (`96,453 B`, `sha256=d222ddc8c9c162f3`)**:
   - Displays `新建侠客` | `← 返回选档`, `存入【档位3】`, compact 80-point stat allocator, `踏入江湖`, `导入存档码`, and bottom `VersionUpdateBar`, fitting cleanly above the `780px` fold.
3. **`v106-3-combat-single-special-0fp.png` (`106,946 B`, `sha256=03efadeef0b2e39e`)**:
   - Combat top bar (`92px`) explicitly shows `内 0/0`; bottom single-special button renders centered `[绝] 流云疾刺  内力0/20` with warm-paper dashed border (zero 200px void, zero stark white box); stage displays the red actionable 1-step guidance explaining how to equip inner force in `武学` and meditate in `休整 → 打坐修内`.
4. **`v106-4-combat-multi-specials-and-help.png` (`222,225 B`, `sha256=6492ac200f596ea9`)**:
   - 4-special 2x2 grid cleanly distinguishes dashed `aria-disabled` moves (`[绝] 长袖拂兵 内力50/55`, `[绝] 落霞连鞭 需120级`) from solid warm-paper ready moves (`[绝] 霓裳轻身 35内·免`, `[绝] 太和护脉 42内·免`) with zero horizontal overflow; open `战斗说明` drawer prominently shows the top `用法：` line.
5. **`v106-5-post-combat-progress-and-fp-hint.png` (`142,759 B`, `sha256=2fe7d60e69804fd9`)**:
   - Post-combat exploration stage shows `实战经验 +20 · 武功进度（免耗潜能）：清风剑法 +4、基本剑法 +1` + `回放本战（2合）`, exploration top bar hides `内 0/0`, and bottom quick dock displays the concise 1-line `提示：绝招需内力，点「周教头」学「归元吐纳功」即可开启...`.
6. **`v106-6-more-switch-and-update.png` (`115,142 B`, `sha256=5057748e0f634e92`)**:
   - `更多` sheet at `17px` displays top `VersionUpdateBar`, 4 nav cards (`存档` `本地2份 · 导入导出`), `常用设置`, and bottom full-width `切换角色（返回登录页）` on a single screen with zero vertical scroll.

---

## 5. Final Sign-Off

- **Wave 2 Engineering & Visual Gate Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 0`)
- Ready for `@coordinator` / `@release-v101-mgr` to seal `20261231_v106_web_entry_slots_and_special_ux` (`49/49` Sealed) and execute `v1.0.6` Wave 3 release closure.
