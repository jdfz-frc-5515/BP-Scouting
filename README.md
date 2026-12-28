# BPScouting

Mobile-first FRC scouting and alliance-selection app for **FRC Team 5515 Blue Power Robotics** (**2027 season**).

Built on the open-source architecture of **FRC 8810 Alphabots (AlphaScout)** and **4414 HighTide mentor Kenny Sandon's TideApp** — both MIT-licensed Convex + React + shadcn/ui scouting stacks — refactored with a season-swappable game config, live TBA + Statbotics EPA sync, bilingual EN/中文 UI, offline draft/retry resilience, hybrid match prediction, and live alliance selection.

## Features

- **5515 Branded Dashboard & EN/中文 Toggle** — Blue Power navy/electric/gold light & dark themes, runtime English / 中文 switcher (`localStorage` key `bp:lang`), Team 5515 snapshot card (TBA rank, W-L-T, EPA vs scout avg, next match link), and `React.lazy` route splitting.
- **Event Setup & Live Sync (Admin)** — TBA event import across Practice, Qualification, and Playoff matches (`pr`/`qm`/`ef`/`qf`/`sf`/`f`), manual Practice Match entry for practice day, 1-tap TBA rankings/scores + Statbotics v3 EPA sync, team invite-code config warning, active event switcher, and scout/admin role management.
- **Match Scouting & Super-Scout Notes** — Team 5515 spotlight + Next Un-Scouted quick jump, All/5515/Practice/Quals/Playoffs tabs, canonical `matchKey` routing, primary claim lock + 2nd-check/training mode (`secondary`), admin 1-tap claim Release and `?edit=<reportId>` editing, config-driven Auto/Teleop/Endgame scoring + live points bar, ratings, sentiment tags, and qualitative alliance Super-Scout notes.
- **Pit Scouting** — Config-driven pit capabilities (`pitFields`), camera robot photo upload to Convex file storage, Team 5515 highlight, and completion progress.
- **Offline Drafts & Auto-Retry Queue** — Continuous `localStorage` draft recovery (`bp:draft:*`) for Match, Pit, and Super-Scout forms; failed network submits enqueue to `bp:retryQueue` and auto-flush on reconnect or every 15 s via `<RetryQueueBanner />` (with manual Retry and Discard controls).
- **Analytics, Compare & CSV Export** — Sortable Teams table (Rank, EPA, Avg/Median, Auto/Teleop/Endgame, Climb %, Driver, Tier), Team Detail dialog with pure SVG `<MatchTrendChart />` (stacked phase bars + total polyline + median line), 2–4 team `/compare` matrix with sparklines, and UTF-8 BOM RFC 4180 CSV exports (Teams Summary, Raw Match Reports, Pit Reports).
- **Hybrid Match Predictor (`/predictor`)** — Scheduled match picker (`?match=` deep-link) and 3v3 custom sandbox using sample-size shrinkage between scouted averages and Statbotics EPA, adjustable prior `k` slider, win probability split, phase breakdown, and per-robot contribution table.
- **Pick Lists & Live Alliance Board (`/picklists`, `/alliance`)** — Personal and primary dnd-kit kanban lists with consensus merge and confirmation dialogs; live-synced 8-alliance selection board (Captain/Pick 1/Pick 2/Backup + Declined bar + undo) paired with a weighted Captain Partner Ranker tuned to complement Team 5515.
- **Team-Gated Auth** — `@convex-dev/auth` password login requiring a team invite code on sign-up (`TEAM_INVITE_CODE`, fallback `5515` with admin warning banner).

## Tech Stack

Bun · Vite 8 · React 19 · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui (Base UI) · React Router 7 · Convex (DB, auth, actions, file storage, live queries) · `@convex-dev/auth` · `@dnd-kit` · TBA API v3 · Statbotics API v3.

## Quick Start

```sh
bun install
bunx convex dev                                              # log in & create/link a Convex project
# In another terminal:
bun run dev
```

Configure the deployment:

```sh
bunx @convex-dev/auth --web-server-url http://localhost:5173 # generate JWT_PRIVATE_KEY / JWKS
bunx convex env set TEAM_INVITE_CODE <secret>                # replace default fallback "5515"
bunx convex env set TBA_API_KEY <key>                        # from thebluealliance.com/account
```

Optional test seed (includes Team 5515, EPA, and rankings) and local checks:

```sh
bunx convex run dev:seed
bun test
bun run typecheck && bun run lint && bun run build
```

Register the first account to become admin automatically, then open **Setup** (`/setup`) to import an event or switch active events.

## 2027 Kickoff Swap Guide (~30 min)

All season-specific fields, point values, tags, and bilingual labels live in one file: **`convex/gameConfig.ts`** (re-exported by `src/config/gameConfig.ts`).

1. **Confirm metadata** — update `SEASON_YEAR` (and `TEAM_NUMBER` / `TEAM_NAME` if reusing for another team).
2. **Replace `matchSections` (`auto`, `teleop`, `endgame`)** — edit `fields` (`type: "counter" | "choice" | "boolean"`), `bigStep`, `points`, `options`, `defaultValue`, and `isNegative` for waste/miss counters. Keep every `key` ASCII and free of `$` or leading `_`.
3. **Update `tags`** — keep `broke_down` (used by the partner-ranker reliability penalty) and revise the rest with `{ en, zh }` labels and `sentiment` (`"pos" | "neg" | "neutral"`).
4. **Update `pitFields`** — adjust drivetrain, intake, scoring, climb, capacity, auto routes, vision, weight, or new 2027 robot mechanisms.
5. **Verify & ship** — run `bun test && bun run typecheck && bun run lint && bun run build`, then update any seed fixtures in `convex/dev.ts`. Schema (`v.record`), analytics, forms, team detail, compare, and CSV exports adapt automatically.

> Note: `convex/lib/analytics.ts` checks `endgameClimb` option points for `climbSuccessRate` and `broke_down` for the reliability penalty — preserve those two keys or update their references if renamed.

## License & Attribution

MIT License. Based on **AlphaScout** by **FRC 8810 Alphabots** and inspired by **TideApp** by **4414 HighTide** (Kenny Sandon's "Scouting app in 20 minutes" tutorial on Chief Delphi), adapted and expanded for **FRC 5515 Blue Power Robotics**.
