# JetBrains tooling and AI workflow

This file records what is configured in the repository for JetBrains IDEs and
JetBrains AI agents. It only describes things that exist in the repo. The
author's own session notes go in the placeholder section at the end.

## What is in the repository

| File | Purpose |
|---|---|
| `.idea/runConfigurations/Dev_Server.xml` | npm run configuration for `npm run dev` (Vite dev server) |
| `.idea/runConfigurations/Run_Tests.xml` | npm run configuration for `npm test` (Vitest, 59 tests) |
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

## Author session notes (fill in before submission)

<!--
Replace this block with your own notes. Only describe sessions that actually
happened. Suggested points:
- Which JetBrains IDE and version (WebStorm / IntelliJ IDEA / JetBrains Air)
- Which AI features were used (Junie, AI Assistant chat, completion) and for which tasks
- A concrete example: prompt, what the agent changed, what you kept or rewrote
- How you verified the result (run configuration, test, screenshot)
-->

_TODO (author): add JetBrains Air / WebStorm session notes here._
