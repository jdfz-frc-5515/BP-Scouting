# BPScouting — Requirements (FRC 5515, 2027)

Locked-in specification matching the implemented BPScouting 5515 codebase.

## Overview

- **Team**: FRC Team 5515 — Blue Power Robotics
- **Season**: 2027 (placeholder `gameConfig.ts` ready for Kickoff swap)
- **Languages**: Runtime English / 中文 (`localStorage` `bp:lang`, zero restart)
- **Theme**: Blue Power navy (`#0B1E3D`), electric blue (`#1D74F5`), gold (`#F5B700`), light/dark/system modes
- **Lineage**: MIT-licensed adaptation of FRC 8810 Alphabots (AlphaScout) and 4414 HighTide (TideApp)

## Architecture & Game Config

- Single source of truth: `convex/gameConfig.ts` (pure TS, zero runtime imports), re-exported via `src/config/gameConfig.ts`.
- Dynamic game data stored in Convex `v.record(v.string(), v.union(v.number(), v.string(), v.boolean()))` maps (`matchReports.metrics`, `pitReports.answers`) so Kickoff swaps require editing only `convex/gameConfig.ts` (plus `convex/dev.ts` seed data).
- Pure analytics engine in `convex/lib/analytics.ts` (tested via `bun test`), zero chart library dependency (pure SVG `<MatchTrendChart />` and `<Sparkline />`).
- Code-split heavy routes (`/teams`, `/compare`, `/predictor`, `/alliance`, `/picklists/:listId`, `/setup`) with `React.lazy` + `<Suspense>`.
- Convex queries use `.withIndex(...)` and bounded `.take(N)` (no unbounded `.collect()` or Convex `.filter()`).

## Auth & Roles

- `@convex-dev/auth` Password provider with `email` normalized (`trim().toLowerCase()`).
- Sign-up requires `inviteCode` validated server-side in `convex/auth.ts` against `process.env.TEAM_INVITE_CODE` (fallback `"5515"`).
- `api.users.authConfig` returns `{ inviteCodeConfigured }` to admins only (`null` otherwise); `EventSetup` displays a warning banner when using the fallback code.
- First registered user becomes `admin`; admins promote/demote scouts in `/setup`.

## Implemented Features

1. **Event Setup (`/setup`, admin only)**
   - Idempotent TBA v3 import for teams and `pr` / `qm` / `ef` / `qf` / `sf` / `f` matches, reporting Practice/Qual/Playoff counts.
   - Manual **Add Practice Match** form for practice day schedules missing from TBA.
   - 1-tap **Sync Live TBA + Statbotics EPA** action updating rankings, match scores, winning alliance, and Statbotics v3 EPA (with sync timestamps and warning toasts).
   - Active event switcher and user role management.

2. **Home Dashboard (`/`)**
   - Active event header, Team 5515 snapshot card (TBA rank, W-L-T, EPA vs scout average, next/latest match + predictor link), and 6 bilingual navigation tiles.

3. **Match Scouting (`/matches`, `/matches/:matchKey`)**
   - Canonical `matchKey` routing to prevent `pr1`/`qm1`/`sf1m1`/`f1m1` collisions.
   - 5515 spotlight bar, Next Un-Scouted quick jump, All/5515/Practice/Quals/Playoffs tabs, live TBA scores, primary/secondary counts, Super-Scout note counts, and `/predictor?match=` links.
   - Robot board supports exclusive **primary** claims plus non-blocking **2nd-check / training** (`secondary`) co-scouting, admin 1-tap **Release**, and admin `?edit=<reportId>` report editing.
   - Form keys on `activeReport._id` so switching robots resets cleanly; config-driven `matchSections`, live points readout, defense/driver ratings, localized sentiment tags, notes, and `<SuperNotesPanel />` (`red` / `blue` / `overall` + focus teams).

4. **Pit Scouting (`/pit`, `/pit/:teamNumber`)**
   - Mobile-first team grid with completion bar and Team 5515 highlight.
   - Config-driven `pitFields`, camera robot photo upload to Convex storage, notes, draft recovery, and offline retry queue (warns when offline photo needs re-upload).

5. **Network Resilience (`src/lib/draftQueue.ts`, `<RetryQueueBanner />`)**
   - Auto-saves Match, Pit, and Super-Scout drafts to `localStorage` (`bp:draft:*`) and clears on submit.
   - Failed network submissions enqueue to `bp:retryQueue` and auto-flush on `window "online"` and every 15 s, with manual Retry Now, error details, and Discard actions.

6. **Teams, Detail, Compare & CSV Export (`/teams`, `/compare`)**
   - Sortable team table/cards (Team #, TBA Rank, EPA, Avg/Median, Auto, Teleop, Endgame, Climb %, Driver, Pick Tier) + search + multi-select compare (2–4 teams).
   - Team Detail dialog: TBA rank/record, EPA, tier, Avg/Median/Min–Max/SD stat tiles, `<MatchTrendChart />`, dynamic pit badges/photo, super-scout notes, match reports, and admin Edit/Delete controls.
   - Side-by-side `/compare` page (`?teams=` synced): KPI best-value highlighting, `<Sparkline />` cards, dynamic pit matrix, top tags.
   - On-demand UTF-8 BOM RFC 4180 CSV export for Teams Summary, Raw Match Reports, and Pit Reports (formula-injection safe on strings).

7. **Pick Lists (`/picklists`, `/picklists/:listId`)**
   - Personal dnd-kit kanban lists + admin primary board with consensus merge and confirmation dialogs before Merge and Delete.
   - Game-agnostic card metrics (`pts · epa · drv`); `updateTiers` called outside React state updaters.

8. **Hybrid Match Predictor (`/predictor`)**
   - Scheduled match picker (`?match=` deep-link, 5515 filter, TBA final Hit/Miss comparison) + custom 3v3 sandbox.
   - Sample-size shrinkage blend `w_s = n / (n + k)` (adjustable prior `k`, default `3`) over scouted phase averages and Statbotics EPA, logistic normal CDF win probability, phase bars, and per-robot breakdown.

9. **Live Alliance Selection & Partner Ranker (`/alliance`)**
   - Live-synced 8-alliance board (`Captain`, `Pick 1`, `Pick 2`, `Backup`, `Declined`) with active cursor badge, serpentine auto-advance, duplicate-team guards, 5515 status callout, admin Reset confirmation dialog, and scout read-only live view.
   - Weighted Captain Partner Ranker defaulting to Team 5515 with adjustable sliders, strategy presets, Hide-DNP toggle, breakdown penalty, synergy explanations, and admin 1-tap Pick/Declined controls.

## Analytics Formulas (`convex/lib/analytics.ts`)

- **Per-team canonicalization**: 1 observation per `(team, matchKey)` — latest `primary` report, or numeric average of `secondary` reports when no primary exists (prevents training scouts from double-counting).
- **Shrinkage blend**: `w_s = n / (n + k)`, `w_e = 1 - w_s`; phase fallback ratios `0.22 / 0.63 / 0.15` when only total EPA is available; win probability `clamp(1 / (1 + exp(-1.702 * diff / sigmaDiff)), 0.01, 0.99)`.
- **Partner Ranker**: min-max normalized phases, consistency, defense, captain-complement synergy gaps, configurable weights, minus `0.10 * breakdownRate`, scaled 0–100.

## Out of Scope (Current Version)

- Multi-tenant / multi-team shared databases (single active event per deployment).
- Full offline IndexedDB sync or QR-code transfer (local draft + retry queue covers spotty venue Wi-Fi).
- Automated video clip ingestion / timestamp tagging.
