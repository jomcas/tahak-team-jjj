# Tahak Implementation Plan: Explore (Field-Guide Ledger), Profile Tab & Tahak Stars

**Status:** Approved by product owner (26 December 2026)  
**Visual Reference:** `.lavish/tahak-explore-profile-stars/index.html` (all 28 original native icons are already in `apps/mobile/`)  
**Design System:** Exact Tahak Day & Night tokens (`apps/mobile/src/theme/tokens.ts`) and typography (`apps/mobile/src/theme/typography.ts`). Strict ADR 0004 color law: red (`#A8201A`) is **danger only** (SOS, Flare, Deviation, destructive delete confirmation); amber (`butter`/`onButter`) is **caution only** (closures, access unclear, seasonal/treat water, simulation notice); trail orange (`#D9661F` / `#FF8A3D`) is for trails, **Tahak Stars**, and rank progress.

---

## 1. Locked Product Decisions

| Area | Approved Decision |
|---|---|
| **Explore layout** | **Field-Guide Ledger** — horizontal *On your phone* trail passes + compact regional hairline rows (tabular elevation, inline elevation sparkline, readiness indicator, quiet Tahak Stars mark). No heavy Bundok-style rounded card stack. |
| **Profile navigation** | **5th bottom tab** in exact order: **Explore → Hike → Ask → Guides → Profile** using the 28 new original native icons. Remove the standalone header gear icon on non-map tabs so `SOS` sits cleanly at top right. Keep `SettingsSheet` accessible inside `MoreSheet` during an active Hike. |
| **Tahak Stars scoring** | **1–5 ★ deterministic trail-effort formula**: `clamp(1, 5, ceil((distanceM + 4 * ascentM) / 4000))`. Backfill `ascent_m` on the 4 older Batulao / Ulap / Pulag trail seeds. |
| **Repeat climbs, manual logs & simulations** | **Once per unique trail** (repeat GPS climbs still add distance & elevation gain). **Manual logs ("Add earlier climb")** save to Past hikes with `0 ★` and never fabricate a GPS track. **Simulated hikes** always earn `0 ★`. **Ended partway** earns `0 ★` (still counts distance & gain). **Legacy hikes** saved before this change keep history with `0 ★`. |
| **Hiker rank ladder** | **Philippine landscape ladder** (never unlocks trails or hides warnings): `0` Foothills / *Paanan*, `1+` Forest / *Kagubatan*, `6+` Grassland / *Talahiban*, `15+` Ridge / *Gulod*, `36+` Sea of clouds / *Dagat ng ulap*. |
| **Safety & offline rules** | Zero star UI during an active Hike (no summit fever). Zero speed, streak, or bad-weather rewards. Zero ads, zero VIP paywalls, zero fake photos. Everything works 100% offline, saved locally on the phone. |

---

## 2. Phase 1 — Prerequisite Data Fixes & Tahak Stars Core

### 2.1 Expose Trail Ascent & Descent Metadata
- **`apps/mobile/src/modules/destination-pack/types.ts` & `catalog.ts`**:
  - Expose nullable `ascentM?: number | null` and `descentMinutes?: number | null` on `Trail` (already present in `supabase/migrations/20261225090000_mountains.sql` and all 137 trails in the 89 newer packs).
  - Backfill realistic `ascent_m` values for the 4 older Batulao (New/Old), Ulap (Eco-Trail), and Pulag (Ambangeg) seeds so they aren't under-scored.
- **`apps/mobile/src/modules/destination-pack/mountainTypes.ts` & `mountainsCacheStore.ts`**:
  - Cache lightweight Trail preview projections (`id`, `name`, `distanceM`, `ascentM`, `descentMinutes`, `tripLength`) alongside the directory snapshot so per-trail comparison and Tahak Stars render **before download** and **offline**.

### 2.2 Recording Source & Lifetime Stars Persistence
- **`apps/mobile/src/modules/hike/memories/memory.ts` & `runningCheckpoint.ts`**:
  - Add `simulated?: boolean` (or `source: 'gps' | 'simulated'`) to `SavedHike` and `RunningHikeCheckpoint` in both `finishHike` and `checkpointToSavedHike`.
  - Treat legacy `SavedHike` records missing `simulated` as unknown/legacy (`0 ★` awarded).
- **`apps/mobile/src/modules/stars/`** (pure, React-free module + unit tests):
  - `formula.ts`:
    ```ts
    export type StarValue = 1 | 2 | 3 | 4 | 5;
    export function trailStars(distanceM: number, ascentM: number | null | undefined): StarValue {
      const equivalentM = Math.max(0, distanceM) + 4 * Math.max(0, ascentM ?? 0);
      return Math.min(5, Math.max(1, Math.ceil(equivalentM / 4000))) as StarValue;
    }
    ```
  - `eligibility.ts`: Pure award eligibility rules:
    - Eligible iff `!simulated`, genuine GPS recording (≥ 2 accepted positions), destination is not reported closed, and qualifying completion (`ending === 'summit_and_back'` or `ending === 'summit_reached'` with substantial outbound coverage).
    - Unique per `destinationId:trailId` (earned once per unique trail; repeat GPS climbs contribute to total distance/gain/hike count but do not add duplicate stars).
    - `ended_partway`, `simulated`, manual logs, and legacy unknown-source hikes earn `0 ★`.
  - `starsStore.ts` (`tahak.stars.v1` in AsyncStorage):
    - Separate lifetime star awards keyed by `destinationId:trailId` from `historyStore.ts`'s 50-hike cap and media deletion.
    - Deleting a hike's media/recording preserves its earned stars (and the delete dialog states this clearly).
  - `progress.ts`: Computes total stars, landscape rank (`Paanan` → `Dagat ng ulap`) + next rank threshold, regional progress across the 15 trail regions, and safety-aligned milestones (*First summit*, *Good call* safe turn-back, *Back before dark*, *Above 2,000 m*, *Cordillera 3*, *Three islands*).
  - `index.ts`: Public exports for Explore, Hike, and Profile (per ADR 0001).

---

## 3. Phase 2 — Explore Second Pass (Field-Guide Ledger)

### 3.1 Field-Guide Ledger List (`apps/mobile/src/modules/explore/DestinationList.tsx`)
- **Search & Quick Chips**:
  - Keep offline search across all 2,882 mountains (normalize abbreviations like `Mt.` / `Mount`, include aliases & trail names; hide 2,703 `listed` peaks during empty browse and reveal them in search under *Name only*).
  - Quick chips: `Filters (N)`, `On phone`, `Good first hikes` (Trail-ready, difficulty ≤ 3/9, not reported closed), `Day hike`, `Major`.
- **Top Shelf — "On your phone" Trail Passes**:
  - Horizontal scroll strip of downloaded offline packs styled as compact tactile trail passes (name, elevation, tiny SVG ridge silhouette, offline badge, 1 tap to open).
- **Main Directory — Regional Hairline Ledger**:
  - Drop heavy rounded card boxes in the main list.
  - Group Trail-ready mountains by **Region** (`Cordillera (CAR)`, `Calabarzon`, `Central Luzon`, etc.) with crisp `1px` `line` hairlines.
  - Each 2-line row shows:
    - Left: Mountain name (`heading`/`bodyStrong`) + Municipality/Province + compact readiness indicator (`Offline trail`, `Facts only`, or `⚠ Reported closed` in `butter`/`onButter`).
    - Right: Tabular summit elevation (`2,926 m`), compact inline SVG elevation sparkline, and quiet **Tahak Stars** pill (`✓ ★ 4` in `tint`/`onTint` if earned, `★ 4` in `peach`/`onPeach` if unearned, `Est. ★ 5` neutral for facts-only, none for listed-only).
  - Keep `Facts only` (87) collapsed under an expandable *"87 more with facts only"* row during default browse.
- **Filter Sheet (`FilterSheet.tsx`) & Query (`mountainQuery.ts`)**:
  - Keep compact chip groups and live result count (*"Show N mountains"*).
  - Require combined trail filters to match the same trail; show honesty note when unknown-difficulty mountains are hidden by a difficulty filter.
  - Preserve search, filters, and scroll position when returning from Mountain Detail.

### 3.2 Mountain Detail (`apps/mobile/src/modules/explore/DestinationScreen.tsx`)
- **Topographic Elevation Hero**:
  - Offline-native SVG contour + elevation ridge hero (zero fake photos, reserved attribution slot for future CC BY photos).
  - Clear Access & Freshness box showing research date + source date separately (amber `butter` for `closed` / `unclear`; neutral `page`/`line` for `not_confirmed` with *"check with the local tourism office before going"*).
- **Per-Trail Comparison Selector (Before & After Download)**:
  - Radio-selectable trail cards displaying: Trail name, **one-way** distance (`km one way`), mapped ascent (`↑ m` when known — hide missing values, never print `0`), estimated descent, trip length, and **Tahak Stars** (`✓ ★ N` or `★ N`).
  - Switching trails updates the inline elevation profile, filtered waypoints (preserving `butter` *Treat water* / *Seasonal* badges), and sticky bottom CTA.
- **Pinned Bottom Action Bar**:
  - Downloaded: `Start hike · <Trail>` + `Map`.
  - Not downloaded (`trail`): `Download offline pack (<size> MB)` with live progress bar.
  - Closed: disabled caution bar (*"Reported closed — check LGU before hiking"*).
  - Facts/Listed only: *"Log earlier climb in Profile"*.

---

## 4. Phase 3 — Profile Tab, Past Hikes & Preferences

### 4.1 Shell & Navigation Updates
- **`apps/mobile/src/modules/types.ts`, `apps/mobile/src/shell/tabs.ts`, `apps/mobile/src/shell/TabBar.tsx`**:
  - Add `'profile'` as the 5th tab: `Explore → Hike → Ask → Guides → Profile`, using the new native `Profile` icon (adjust active pill width to ~`52px` so all 5 tabs keep `≥48px` tap targets).
- **`apps/mobile/src/shell/Header.tsx`**:
  - Remove the standalone header gear icon on non-map tabs (`[Title] ... [SOS]`) now that Preferences lives in Profile.
  - Keep `SettingsSheet` accessible from `MoreSheet` during an active/immersive Hike (so hikers can toggle Night theme mid-hike without leaving the map).
- Update `CONTEXT.md` / ADR note if needed to document the approved 5th tab (`Profile`) and `Tahak Stars` domain term.

### 4.2 Profile Module (`apps/mobile/src/modules/profile/`)
- **`ProfileScreen.tsx`**:
  - **Hiker Banner**: Local avatar/initials (optional local nickname stored in `tahak.profile.v1`), total **Tahak Stars** (`#D9661F` / `#FF8A3D` icon, `ink` tabular number), Landscape Rank pill (*Foothills → Sea of clouds*), progress bar (`trail` fill on `tint` track), *"How Stars work ›"* explainer sheet, and subtle *"Saved only on this phone"* note.
  - **3-Metric Strip**: `GPS Peaks`, `Distance (km)`, `Elev. gain (m)` (tabular numerals, excluding simulations; no average pace or fastest time).
  - **Calm Empty State (0 Hikes)**: Warm bilingual invitation (*"Your first Hike starts here"* / *"Find a first hike"* CTA) — no sad zeros or locked badge wall.
  - **3-Way Segmented Control**:
    1. **`Hikes` (Past hikes)**: Reuses `PastHikesSheet` row component; shows GPS-verified (`sky`/`onSky`), *Added by you* (`neutral`, `0 ★`), and *Ended partway* (`0 ★`) cleanly; tap opens Hike Detail & Memories sheet with replay handoff to Hike tab + delete confirmation. Includes **"+ Add earlier climb"** button (`ManualHikeSheet.tsx`: mountain picker across 2,882 peaks, date, outcome, optional note — stored in `tahak.hike.manual.v1`).
    2. **`Stars`**: Regional progress bars (filled for GPS, outlined for manual) + 6 safety-aligned milestone badges (*First summit*, *Good call*, *Back before dark*, *Above 2,000 m*, *Cordillera 3*, *Three islands*).
    3. **`Preferences`**: Inline Theme (`Day`/`Night`), Language (`English`/`Filipino`), **Offline packs & storage** (proportional Maps vs Memories bar + per-pack remove with confirmation, blocking removal of an active Hike's pack), and **Simulation mode** under *For demos* (with `butter` notice when On: *"Simulated hikes do not earn Tahak Stars"*).

### 4.3 Hike Summary Integration
- **`apps/mobile/src/modules/hike/ui/HikeSummarySheet.tsx`**:
  - After recording finishes, evaluate `stars/eligibility.ts`, persist any newly earned trail star once, and display one quiet Tahak Stars row below the ending summary (showing earned stars only; never showing a missing-star gap on a safe turn-back).

---

## 5. Verification Checklist
1. `npm test` (or mobile workspace test suite) — all existing 544 tests + new unit tests for `stars/formula.ts`, `stars/eligibility.ts`, `stars/progress.ts`, `starsStore.ts`, `manualHikeStore.ts`, and `explore` ledger/query logic pass.
2. TypeScript typecheck (`tsc --noEmit`) and ESLint pass with zero errors.
3. Verify offline-first behavior, bilingual EN/FIL strings, Day/Night palette contrast, and strict ADR 0004 color compliance.
4. **Do NOT commit, push, or write to production Supabase** without explicit user confirmation.
