# JetBrains tooling and AI workflow

This file records what is configured in the repository for JetBrains IDEs and
JetBrains AI agents, and how the project is built and checked. It only describes
things that exist in the repo or in the work behind it.

## What is in the repository

| File | Purpose |
|---|---|
| `.idea/runConfigurations/Dev_Server.xml` | npm run configuration for `npm run dev` (Vite dev server) |
| `.idea/runConfigurations/Run_Tests.xml` | npm run configuration for `npm test` (Vitest, 165 tests) |
| `.idea/runConfigurations/Build_Pages.xml` | npm run configuration for `npm run build:pages` (GitHub Pages bundle in `docs/`) |
| `.junie/guidelines.md` | Project guidelines that Junie reads before working: architecture, invariants, CSS rules, test commands |

`.gitignore` ignores the rest of `.idea/` so personal workspace files stay out
of the repo while the shared run configurations are committed.

Opening the folder in WebStorm or IntelliJ IDEA Ultimate shows the three run
configurations in the Run widget. They use the project Node interpreter and
`package.json` scripts, so they behave the same as the terminal commands in the
README.

## How the codebase is set up for agent work

- The engine (`src/engine/`) is pure and deterministic, so an agent can change
  behaviour and prove it with a Vitest spec without starting a browser.
- One verification command covers everything that CI would:
  `npm run typecheck && npm test && npm run build && npm run build:pages`.
- A CSS hygiene test guards the broadcast visual language (no glows, no pill
  chips, no coloured side stripes, 1280×800 frame), so automated edits that drift
  from the design fail the suite.
- `?demo=mid` gives a fixed mid-draft state for screenshot comparisons.

## v2.1 changes covered by tests

- Match-data importer (`src/engine/importer.ts`): Pro CSV and GRID-style JSON,
  name/alias resolution, line-numbered errors for malformed input, unknown
  champions skipped with warnings.
- Tactical callout (`tacticalCallout` in `src/engine/macro.ts`): spikes,
  synergy, matchups, Fearless future impact for picks and bans in all three modes.
- Series attrition (`seriesAttrition`): cumulative lockout per game and the
  first role pool to run dry.

## v2.6 changes covered by tests

- Legality guards (`setMode`, `loadBranch`, `act` in `src/engine/draft.ts`):
  refusals name the champion and game, the refused series is unchanged, and it
  reloads from JSON and `?s=`.
- A seeded run of 2,400 random series commands asserts that the series reloads
  after every command that succeeds.
- The Game 5 preset: 40 locks, legal Games 1–4, pool survival, Tier-1 cliff,
  share link, Discord brief, Play out, and a server render of its stage sheet.

## v2.7 changes covered by tests

- Flex reads and seating (`src/engine/flex.ts`): multi-role detection, collapse
  as teammates fill lanes, chains that need a full matching, single-lane
  champions never marked, teammates moving over and undo moving them back.
- Phase-1 concealment in `recommend` and `tacticalCallout`.
- Coaching report (`src/engine/seriesReport.ts`, `src/components/download.ts`):
  a 40-lock Game 5 series, escaping, file names, the download and both buttons.

## Engineering & verification workflow

### Iterative loop

1. Implement rules and evaluation inside pure `src/engine/` first (zero React or browser globals — enforced by an automated unit test).
2. Pin every edge case in `src/engine/draft.test.ts` (currently **165 tests**, including a seeded 2,400-command Fearless legality fuzzer).
3. Run the shared `.idea/runConfigurations/` (`Run Tests`, `Dev Server`, `Build Pages`) or equivalent single gate: `npm run typecheck && npm test && npm run build && npm run build:pages && npm audit --omit=dev`.
4. Verify the production `docs/` bundle at 1280×800 (`?demo=mid`, Game 5 Silver Scrapes, `#/sheet`) with zero page scroll and zero console errors.

### Real bugs caught by `.junie/guidelines.md` & verification loops

- **Fearless legality guards (v2.6):** Reproducing invalid `Soft → Hard` switches, stale branch loads, and earlier-game redrafts caught three paths that previously created un-reloadable series. Every transition is now verified by a 2,400-command randomized fuzzer, and Chrome QA caught an overlapping conflict banner and a Pocket-vs-Comfort label drift.
- **Bipartite flex resolution & oracle proof (v2.7):** Verified `src/engine/flex.ts` against a brute-force oracle across 20,000 random compositions and 30,000 undo sequences. Browser inspection also surfaced an older CSS rule (`textarea.field { flex: 1 }`) that squashed the Import/Export JSON box to two lines tall.
- **Bo5 attrition simulation & stage hotkeys (v2.8):** Added `Sim to G5` (verified across every preset, Bo3/Bo5, Hard/Soft/Standard with zero Fearless violations and full Undo reversibility), opponent flex counter-draft alerts, and `1–5` / `/` stage hotkeys. Headless 1280×800 checks caught three subtle header/headline truncations and fixed all three before release.

