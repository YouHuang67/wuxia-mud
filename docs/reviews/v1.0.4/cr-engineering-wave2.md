# v1.0.4 Wave 2 Independent Engineering & Visual CR Report

- **Target Version / Wave**: `v1.0.4` Wave 2 (`W2-1` Minimalist 2-Block Skills Sheet, 1-Tap Weapon Equip & `1A` Anti-Silent-Pot-Burn + `W2-2` Character/Inventory Deduplication, Combat Growth UX & Typography Fix + `W2-3` Bundle Compression & Real `360x780@2x` Verification)
- **Branch**: `feat/v1.0.4-combat-growth-and-minimal-ui`
- **Workspace Task**: `20261231_v104_web_minimal_skills_and_combat_ux` (`rev=4`, `status=open`)
- **Reviewer**: `cr-engineering-v2` (Independent Engineering Architecture / Gates / Package Size / Layout & Visual CR)
- **Verdict**: **`SIGN-OFF: PASS`** (`P0 = 0`, `P1 = 0`, `P2 = 1` minor non-blocking typography polish note)

---

## 1. Scope, Repository Hygiene & Workspace Integrity

| Check Item | Expected | Observed | Status |
|---|---|---|---|
| Wave 2 modified / added files | Strictly inside `apps/mobile-web/{src,tests}/**` | `19` files (`15` modified in `apps/mobile-web/src/**`, `3` modified + `1` added in `apps/mobile-web/tests/**`; `-1,050` net LOC: `+2,175 / -3,225`) | `[PASS]` |
| Out-of-scope Wave 2 diff (`packages/content-schema/**`, `content/**`, `package.json`, `pnpm-lock.yaml`, `scripts/**`, `vite.config.ts`) | `0` diff | `0` diff (`packages/engine/**` remains exact Wave 1 sealed state; `anping-demo` `sha256=9a356704a90a...`, `wuxia-world` `sha256=30af1b7aafee...`) | `[PASS]` |
| Encoding & line endings across all 19 Wave 2 files + CR reports | UTF-8 without BOM + LF (`\n`) | `0` BOM, `0` CRLF | `[PASS]` |
| Zero-Emoji / Zero-Graphics / Cleanroom policy | `0` Emoji, `0` graphics, `0` IP violations | `0` Emoji, `0` graphics, `146` files cleanroom `0` violations | `[PASS]` |
| TypeScript strictness | `0` `any`, `0` `@ts-ignore` / `@ts-expect-error` | `0` occurrences across all `19` Wave 2 files | `[PASS]` |
| `/ws` isolated panel health (`ws.py doctor` & `board --check`) | `0 errors, 0 warnings`, `42/42` sealed + `1` active | `Doctor OK: 0 errors, 0 warnings.` / `BOARD.md is in sync.` | `[PASS]` |

---

## 2. Independent WSL Full-Gate Execution Matrix

All 10 release gates were executed independently inside `WSL Ubuntu-24.04` (`/mnt/d/projects/wuxia-mud`, Node `v22.22.3`) with `set -euo pipefail`:

| Gate Command | Observed Result | Verdict |
|---|---|---|
| `pnpm -r typecheck` | `4/4` projects (`@wuxia/content-schema`, `@wuxia/engine`, `@wuxia/mobile-web`, `@wuxia/cli-runner`) `0` errors | `[PASS]` |
| `pnpm lint` & `pnpm -r lint` | Root + `4/4` projects `0` errors, `0` warnings | `[PASS]` |
| `pnpm -r test` | `4/4` projects, **`38` test files / `230` tests `100%` green** (`content-schema` `5/30`, `engine` `16/118`, `cli-runner` `3/7`, `mobile-web` `14/75` incl. `v104-minimal-skills-and-combat-ux.test.tsx` `3/3`) | `[PASS]` |
| `pnpm content:balance-check` | `[BALANCE-GATE-OK]` Gate-M4 / Gate-M5 / Gate-M6 all passed (`bouts=514, draws=0 (0.00%), anomalies=0`, `literacy 0->180 gold=180700`) | `[PASS]` |
| `pnpm check:cleanroom` | `[CLEANROOM-OK]` Scanned `146` files under `[packages, apps, content]`, `0` violations | `[PASS]` |
| `pnpm check:zero-graphics` | `[ZERO-GRAPHICS-OK]` Audited `5` manifests and `94` source/content files, `0` violations | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:pwa` + `pnpm check:pwa-artifacts -- --pwa` | `[PWA-ARTIFACTS-OK]` **`code_gzip9 = 182,669 B`** (`<= 182,800 B < 184,320 B`; `index-bjZpKvjS.js = 178,574 B`, `index-C2gy-qgg.css = 4,095 B`, **`-1,442 B` vs Wave 1**, **`1,651 B` headroom**); `world_gzip9 = 104,735 B`; `sw_sri = 6/6 sha256 verified`; `zod_leaks = 0` | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web build:cap` + `pnpm check:pwa-artifacts -- --cap` | `[CAP-ARTIFACTS-OK]` `sw_files = 0; total_files = 5; world_gzip9 = 104,735 B` | `[PASS]` |
| `pnpm --filter @wuxia/mobile-web test:viewport` | `VIEWPORT_SMOKE_OK` (`360x780@2x`, `worldBundleRequests=1`, `scrollWidth=360` across all `17px` & `21px` views, `headerFontPx="14px"`, `sheetFontPx="21px"`, `minHeight=44`, `moreTop17.zeroVerticalScroll=true`, `row1SingleLine=true`, `row2SingleLine=true`, `graphicCount=0`, `consoleErrors=0`, `pageExceptions=0`) | `[PASS]` |

---

## 3. Architecture, Guardrail Closure & Code Audit

### 3.1 Closure of Wave 1 Guardrail `[V104-W1-E2-01]` (Genuine DOM/State Subtraction & Bundle Compression)

- **Physical Deletion of Redundant State & DOM**:
  - `PureTextOverlaySheet.tsx` physically deletes `skillFilter` state, the 4-tab filter bar (`skills-filter-group`), the duplicate `· 潜能` suffix on `已学武功（N）`, the 4 empty `仅用基本功` slot rows, the duplicate `卸下` button on sect skill cards, the duplicate `实战经验 · 潜能 · 银两` row in `人物属性`, and the duplicate bottom `卸下` button on equipped items in `行囊`.
  - Shared UI primitives (`pb` pill button, `seg` segmented group in `CyclingTextControl.tsx`; `ib` inline button, `fmtStat`, `shortenSkillBlockReason`, `fmtTeacherShort`, `directConfirm` in `PureTextOverlaySheet.tsx`; `drawerBox` and `wrapSec` in `ContextQuickTextRow.tsx`; `buildLiveResources` and `commitCombat` in `gameStore.ts`) cut `1,050` net source lines across `apps/mobile-web/src/**` without altering runtime state transitions, IndexedDB transaction ordering (`storage.ts`), cross-tab staleness guards (`abortIfStaleTab`), or Voronoi hit-testing (`voronoiTouch.ts`).
  - Net PWA gzip-9 bundle dropped from Wave 1's `184,111 B` (`209 B` margin) down to **`182,669 B`** (`1,651 B` margin below `184,320 B`, meeting the `<= 182,800 B` Wave 2 hard target).

### 3.2 Closure of Wave 1 Guardrail `[V104-W1-E2-02]` (Live Overrides & `viewport-smoke.mjs` Contracts)

- **Live Idle Overrides Wired End-to-End (`PureTextOverlaySheet.tsx:307, 605, 613, 909`)**:
  - `buildLiveResources(p, liveIdlePreview)` computes `liveOverrides` and passes it to `selectSkillsTextList(state, registry, liveOverrides)`, `selectNpcTextSheet(state, roomTeacher.npcId, registry, liveOverrides)`, and `selectInventoryTextList(state, registry, liveOverrides)`, ensuring 1s live idle ticks immediately refresh exp/potential gates without extra IDB writes.
- **Typography Hierarchy & `viewport-smoke.mjs` Compatibility (`tokens.css:234-245, 306-309, 355-360`)**:
  - `.overlay-sheet` retains `font-size: var(--font-size-body, 17px)` (`settings21.sheetFontPx === "21px"` verified in headless Chromium), while `.overlay-inline-btn` explicitly locks `font-size: var(--font-size-chrome)` (`14px`), permanently eliminating the `18px > 17px` button-larger-than-title inversion.
  - All `viewport-smoke.mjs` and legacy test hooks (`close-overlay-btn`, `more-version-card`, `npc-learn-pot-line`, `quick-rest-inn-btn`, `inventory-manual-pot-line`, stage `环顾` copy-safe span slicing in `TextBlockView.tsx:41-56`, and `切磋(不掉血)` / `决斗`) remain intact.

### 3.3 `W2-1` & `W2-2` Functional Closure

- **1-Tap Weapon Mismatch Closure (`PureTextOverlaySheet.tsx:640-654, 715-728`)**:
  - Scans `state.inventory` via `resolvePlayerItemDef` (supporting both standard weapons and forged custom weapons) for the highest-`atk` unequipped weapon matching `eqDef?.weapon_type`, rendering 1-tap `装备<兵器名>` (`EQUIP_ITEM`) directly beside `未生效：缺配套兵刃` / `未生效：兵刃不配套`, or `去行囊` when none is carried.
- **Hard-Cap-First & `1A` Anti-Silent-Pot-Burn (`PureTextOverlaySheet.tsx:817-856`)**:
  - When `sk.hardBlockedReason` is non-null, renders plain Chinese reason (`skill-hard-blocked-${skillId}`) with zero disabled/dead buttons.
  - Under `1A`, when `sk.allowPractice && !sk.canPractice`, never silently replaces `免费自练` with potential burn: primary area displays `免费自练：<原因>` plus 1-tap `装备<兵器名>` when blocked by missing weapon, while potential study is explicitly labeled `耗潜能练` on the right only when `sk.canStudyPot === true`.
- **Single-Card Hairline Basic & Knowledge Groups (`PureTextOverlaySheet.tsx:863-897`)**:
  - Consolidates all basic skills into one `.soft-card.pref-seg-card` (`skills-basic-group-card`) with `.compact-list-row` hairline dividers, showing `需经验 685` / `缺潜能` / `找<地点>·<师父>` or 1-tap inline `请教` (`runBatch({ kind: 'learn', ... })`) without leaving the Skills overlay.

---

## 4. Real `360x780 @ 2x` Post-Build Visual Audit (4/4 Screenshots Inspected at High Resolution)

All 4 screenshots (verified byte-identical across `ad33d065-9453-4b63-91c9-69813e365817` and `d9387f6f-b754-4ef2-a102-bbc7d9c06970\v104-screenshots`) were visually audited at `high` resolution:

1. **`v104-1-skills-minimal-2block.png` (`173,971 B`)**:
   - Reproduces the exact user pain-point state (`实战经验 647 · 潜能 464 · 银两 206两` in top strip, `清风剑法 19级`, `基本剑法 19级`, `青钢长剑` unequipped in bag).
   - `上场配招` shows only the 2 active slots (`兵刃 清风剑法 19级` with `未生效：缺配套兵刃` + 1-tap `装备青钢长剑`; `招架 清风剑法 19级` with `未配妥：暂按基本招架`) and 1-line `其余槽位暂按基本功应敌` (zero 4-row `仅用基本功` wall).
   - `已学武功（7）` omits duplicate potential and 4-tab filter bar; `清风剑法 19级` clearly states `已追平【基本剑法】（19级），请先升基本剑法` with zero dead gray buttons; right below on the same screen, `基本功 · 找师父学，决定门派武功上限` shows `基本剑法 19级 · 进度 10/400 | 需经验 685` and `基本内功 12级 · 进度 5/169 | 请教`.
2. **`v104-2-character-bag-dedup.png` (`175,878 B`)**:
   - `人物属性` fits cleanly on a single `360x780` screen with zero vertical scrollbar clutter, zero duplicate `实战经验 · 潜能 · 银两` row inside `状态`, and `（基础20）` kept intact on one line via `.nowrap`.
3. **`v104-3-spar-npc-and-growth.png` (`215,296 B`)**:
   - Main stage displays real post-spar growth settlement (`虽未破防，交手亦有所悟：实战经验 +2 · 清风剑法 +2、基本轻功 +1、基本剑法 +1`) + `回放本战（2合）` + room `环顾`; open NPC drawer (`周教头`) preserves `交谈 | 切磋(不掉血) | 决斗` pills, renders `切磋可获少量实战经验与招式熟练；决斗恶徒奖励更丰厚`, and preserves `向师父学武` live resource header & `学满 | 升1级`.
4. **`v104-4-combat-pill-and-guide.png` (`189,268 B`)**:
   - Active spar (`切磋 · 第 2 合`) displays crisp `360px` combat header & versus banner (`【你】 血 38/100·危 [伤] | 内 180/180(加力4)`) and uniform 2-row pill command deck (`普攻 | 流云疾刺 | 吸气 | 自动` on Row 1, `加力+4 | 收手` both rendered as matching `.chrome-action-btn.is-pill` buttons on Row 2).

---

## 5. Non-Blocking `P2` Observation

- **`[V104-W2-E2-01]` (`P2` — Minor Line-Wrap Polish on `char-gear-bonus-line`)**:
  - In `PureTextOverlaySheet.tsx:576-584` (`v104-2-character-bag-dedup.png`), `装备加成：攻击 12 · 防御 24 · 命中 +4 · 闪避 +9` concatenates optional `命中`/`闪避` segments as plain text, allowing `闪避` and `+9` to wrap across lines (`闪避` / `+9`) when all 4 stats are non-zero at `360px` width. Wrapping each `属性 数值` pair in `<span className="nowrap">` (matching `fmtStat`) in a future pass would keep `闪避 +9` together on wrap. Non-blocking; readability and one-screen fit remain completely unaffected.

---

## 6. Final Sign-Off

- **Wave 2 Engineering & Visual Gate Verdict**: **`SIGN-OFF: PASS`**
- All `v1.0.4` Wave 1 + Wave 2 functional, mathematical, anti-arbitrage, bundle budget (`182,669 B < 184,320 B`), dual-target (`pwa` + `cap`), viewport (`360x780@2x`), and cleanroom/zero-graphics gates are verified green. Ready for `@coordinator` / `@release-v101-mgr` to seal Wave 2 and execute `v1.0.4` release closure.
