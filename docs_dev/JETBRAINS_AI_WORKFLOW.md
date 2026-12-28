# JetBrains tooling and AI workflow

This file records what is configured in the repository for JetBrains IDEs and
JetBrains AI agents, and how the project is built and checked. It only describes
things that exist in the repo or in the work behind it.

## What is in the repository

| File | Purpose |
|---|---|
| `.idea/runConfigurations/Dev_Server.xml` | npm run configuration for `npm run dev` (Vite dev server) |
| `.idea/runConfigurations/Run_Tests.xml` | npm run configuration for `npm test` (Vitest, 126 tests) |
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

## Author session notes

The repository holds no IDE logs or Junie transcripts, so these notes claim no
IDE version and no JetBrains AI session.

### Working loop

1. Change behaviour in `src/engine/` first. It has no React or browser globals,
   and a test fails if that changes.
2. Cover it with a Vitest spec in `src/engine/draft.test.ts`.
3. Run `npm run typecheck && npm test && npm run build && npm run build:pages`,
   then `npm audit --omit=dev`.
4. Check the production build in a browser at 1280×800, starting from `?demo=mid`
   or a preset so the state is the same every time.

The Dev Server, Run Tests and Build Pages run configurations call the same
`package.json` scripts, so the IDE's Run widget and a terminal behave alike.

### v2.6 session

v2.6 was written by an AI coding agent (Kiro CLI) working in a terminal, not by
Junie and not inside a JetBrains IDE. The agent read `.junie/guidelines.md` for
the project's rules.

- Each legality bug was reproduced in a throwaway test before the fix: every case
  produced a series that `fromJSON` rejected. The same method turned up a third
  path, redrafting an earlier game.
- A throwaway probe of the new preset showed **Play out** putting a mid laner in
  Bot. The preset's bans were changed and a test now checks every role.
- Driving the built `docs/` bundle in headless Chrome caught what the tests had
  not: the first conflict notice covered the game tabs, and an alert called a
  Pocket-only pool "comfort".
