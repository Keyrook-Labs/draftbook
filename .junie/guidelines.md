# DRAFTBOOK guidelines for Junie / JetBrains AI

DRAFTBOOK is an offline Fearless draft and macro prep desk for League of Legends coaching staffs. Vite 6, React 19, strict TypeScript, Vitest 4. No backend, no network calls, no LLM at runtime.

## Architecture

- `src/engine/` is pure and deterministic. Every command takes a `Series` and returns a new one; never mutate input. Illegal moves throw `DraftError` (draft) or `ImportError` (importer).
  - `types.ts`: plain serialisable domain types. A whole series must round-trip through JSON.
  - `flex.ts`: which lanes each pick can still play (bipartite matching over `champion.roles`), flex seating (`seatPick`), the Pick Phase 1 concealment score and the counter-draft call (`flexCounterAlert`; `macro.ts` `opponentFlexAlert` gathers its inputs). `draft.ts` seats every pick through it.
  - `seriesSim.ts`: Sim to G5. Plays every unfinished game with `autoFill` and reverts in one step. The desk keeps it a read-only preview (`sameDrafts`), and persistence, sharing and exports use the coach's own `draft` from `state.ts`, never the simulated series.
  - `hotkeys.ts`: what `T`, `1`–`5`, `/` and `Shift`+`1`–`5` do, given focus and modifiers. Change their suppression rules here, with tests, not inline in `App.tsx`.
  - `seriesReport.ts`: Markdown coaching report. Pass every imported or typed string through `mdSafe`, and never start a line with one. The DOM side of the download is `src/components/download.ts`.
  - `draft.ts`: 20-step tournament sequence, Hard/Soft/Standard Fearless locks and lock provenance, undo, side/role swaps, branches, validated `fromJSON` (replays every action through the rules). No command may leave a series that `fromJSON` would reject: check `fearlessConflicts` and throw `FearlessConflictError` (shown as a notice, not a toast).
  - Never discard drafted data. A command that would drop a drafted game or a recorded result throws `RefusalError`, shown as the same notice: `setFormat` refuses Bo5 → Bo3 while G4 or G5 holds anything.
  - Undo restores exactly the state before the last lock: `undo(act(s, x))` equals `s`, including roles the coach moved by hand. `rolesBefore` records a lineup only when replaying the draft cannot rebuild it.
  - `macro.ts`: damage split, spikes, objective radar (`OBJECTIVES` holds its Season 2026 windows: the desk, stage sheet and report all read timings from it), cohesion, pool status, pinch bans, recommendations, Step/Play out, `tacticalCallout` (pool hover card) and `seriesAttrition` (Bo5 lockout matrix).
  - `importer.ts`: Pro CSV and GRID-style JSON → opponent `TeamProfile`. A log that declares itself synthetic (`# Synthetic …` comment, `synthetic: true`) keeps that in `source.label`, which the sheet, report and brief print. A single series marked `fearless: true` is tiered by pick order. Both one-click samples are synthetic, use fictional teams, and the Bo5 must stay legal under Hard Fearless.
  - `lookahead.ts`: the bounded counter-reply preview and tree. Visit only the top two first replies for the selected candidate and replay its exact slots before saving a branch.
  - `branchDiff.ts`: side-by-side branch comparator (`compareBranches`) and the one-click comparison pair.
  - `brief.ts`: Discord Markdown series brief. Keep it under 2,000 characters and pass imported text through `discordSafe`.
  - `turnClock.ts`: 30-second turn clock. No timers or `Date.now` here; the UI passes elapsed time to `tickClock`.
  - `shareLink.ts`: `?s=` permalink codec. Decoded series are replayed through the rules. The champion and preset tables are append-only, and a change to the byte layout needs a new version tag; a pinned `v1` test guards old links.
  - `cliff.ts`: Tier-1 meta cliff per role across the series, Hard and Soft Fearless.
- `src/data/`: 71 hand-authored champions and synthetic presets. Never present synthetic data as GRID or official match data.
- `src/components/`, `src/App.tsx`: render engine views only. UI state changes go through `run(fn)` in `state.ts` so engine errors become toasts. An imported opponent is badged `DATA-DRIVEN · N games parsed` (`DataBadge.tsx`) on the Scout tab and stage sheet.
- `src/styles/app.css`: broadcast desk theme. The desk must fit 1280×800 with no scrolling.

## Rules

- Recommendation scores must equal the sum of their listed reasons, and the #1 coach card must show all of them (`src/components/coach.test.ts`). Document any new formula in `docs_dev/METHODOLOGY.md`.
- Objective names and timings follow the current season (2026: Voidgrubs 8:00, Rift Herald 15:00, Baron 20:00). A spec scans `src/` and the docs for retired 2025 terms; extend its pattern when a patch changes them.
- Early / Mid / Late are game-state windows for the spike model. Turret plates are permanent since Patch 26.1, so never time anything around them falling.
- `THIRD_PARTY_LICENSES.txt` and `public/THIRD_PARTY_LICENSES.txt` are identical and carry every runtime dependency's notice verbatim. `src/licenses.test.ts` reads `docs/`, so after adding a dependency run `Build Pages` before `Run Tests`.
- CSS hygiene is enforced by a test: shadows only `rgba(0, 0, 0, x)` or white ≤ 0.16 (or `--spec`/`--lift` vars), no `text-shadow`/`drop-shadow`, no purple, no pill radii, `border-left` only as a 1px `--hair` divider.
- Hover cards and modals use `position: fixed` and must not shift layout or leave the viewport.
- Every draft edit goes through `run(fn)` so a simulation can refuse it. Anything that saves or exports reads `draft`, not `series`.
- Do not add runtime dependencies without a strong reason.
- `Enter` locks the highlighted champion only when no control has focus (the search box and draftable tiles excepted). The desk stops mouse clicks from focusing buttons, so new buttons need no per-button handling.

## Junie MCP server · v3.13.0

`.junie/mcp/mcp.json` launches `node scripts/draftbook-mcp.mjs` from the project root. Edit `src/mcp/server.ts` and the pure adapters in `src/mcp/coaching.ts`. Run `npm run build:mcp` to regenerate the standalone esbuild bundle. Only Node built-ins may remain external. Keep stdout for newline-delimited JSON-RPC, preserve null-params handling and answer parse errors with `-32700`. Every request starts at `demoMidSeries()` (synthetic G3 BP4). Browser state and GRID inputs stay separate.

| Tool | Engine contract |
| --- | --- |
| `draftbook_recommend_next` | `recommend` and `evaluate` supply ranked reasons and edge. Default `limit` is 5, range 1–8. |
| `draftbook_2ply_tree` | Resolve `champion` or take #1. Validate the lock and follow real slots with `counterReplyTree`. |
| `draftbook_fearless_cliff` | Summarize `forecastCliff` for Hard, Soft home and Soft away. |
| `draftbook_grid_proof` | Serve only the aggregate `BACKTEST_PROOF` snapshot. |
| `draftbook_edge_trajectory` | Use `draftEdgeTrajectory` for picks and Turning Point. |
| `draftbook_ban_sheet` | Follow the team on the current `side` (blue/red, default on-clock) across swaps. Rank `pinchBanTargets` at the next legal turn in each phase, default 5 per phase, range 1–8. Use `poolEntropy`, `survivalStatus` and `tier1Cliff`. Bans never become series locks. |
| `draftbook_compare_branches` | Resolve `champA` and `champB` independently, default #1 and #2. Use `act`, `saveLineBranch` and `compareBranches` for immediate B − A, then `projectSeries` and `forecastPoolCost` for later games. |
| `draftbook_stage_brief` | Return plain Markdown in the MCP text block. Retain the current call, Turning Point, `OBJECTIVES`, ban priority and survival alerts at 500 characters. Include `formatDiscordBrief` when it fits. Default `maxChars` is 1900, range 500–2000. |

## Testing

```bash
npm run build:mcp
npm run typecheck && npm test && npm run build && npm run build:pages
```

- Verified v3.13.0 across 16 files. Offline Vitest passed 335 tests and skipped 5 corpus checks. With `STL_DATA_DIR` pointing to the local clone, 340/340 passed, including 25 MCP tests and all 8 GRID license guards. Repeat the corpus run after building both outputs.
- `src/mcp/server.test.ts` compares all eight stdio tools against the TypeScript handlers. Cover display names, illegal locks, bounded arguments and recovery after malformed input.
- Engine tests live in `src/engine/draft.test.ts` (node environment). Add them there for every behaviour change, including malformed-input cases. Behaviour tests that need a mid-draft board use `midBoard()`, so they do not move when the coach's ranking does. `src/components/sheet.test.ts` server-renders the stage sheet, `src/components/coach.test.ts` the Draft Coach cards, `src/components/scout.test.ts` the Scout tab and sheet after an import, and `src/components/export.test.ts` covers the report download and its buttons, which keeps React and the DOM out of `src/engine/`.
- Visual checks: `?demo=mid` loads a deterministic mid-draft G3. Verify the board, Scout (before and after each one-click log), Branches & Plan, the Import / Export modal and the stage sheet at 1280×800 with zero overflow and zero console errors.
- Run configurations for WebStorm / IntelliJ are in `.idea/runConfigurations/` (Dev Server, Run Tests, Build Pages, DRAFTBOOK MCP Server).
