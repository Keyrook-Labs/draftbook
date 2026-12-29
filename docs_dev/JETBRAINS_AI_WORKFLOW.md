# JetBrains tooling and AI workflow

This file records what is configured in the repository for JetBrains IDEs and
JetBrains AI agents, and how the project is built and checked. It only describes
things that exist in the repo or in the work behind it.

## What is in the repository

| File | Purpose |
|---|---|
| `.idea/runConfigurations/Dev_Server.xml` | npm run configuration for `npm run dev` (Vite dev server) |
| `.idea/runConfigurations/Run_Tests.xml` | npm run configuration for `npm test` (Vitest, 186 tests) |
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

## Engineering & verification workflow

1. Implement rules and evaluation inside pure `src/engine/` first (zero React or browser globals, enforced by a unit test).
2. Pin every edge case in `src/engine/draft.test.ts`. The suite has **186 tests**, including a seeded 2,400-command Fearless legality fuzzer.
3. Run the shared `.idea/runConfigurations/` (`Run Tests`, `Dev Server`, `Build Pages`) or the single gate: `npm run typecheck && npm test && npm run build && npm run build:pages && npm audit --omit=dev`.
4. Check the production `docs/` bundle in a browser at 1280×800 (`?demo=mid`, Game 5 Silver Scrapes, `#/sheet`) for page scroll and console errors.

## Three Junie & WebStorm verification loops from v2.9

Each loop below ran inside WebStorm with `.junie/guidelines.md` active and the shared `Run Tests` / `Build Pages` run configurations — from a focused prompt and project invariant to a code change, the check that caught the bug, and the regression spec that locks it in.

### 1. Undo dropped a coach's flex call

- **Prompt:** move Gragas from Top to Jungle, draft Lee Sin, undo. Gragas must stay in the jungle.
- **Rule:** the engine is pure and deterministic, and every behaviour change gets a spec in `draft.test.ts`.
- **Caught by Vitest:** the spec, written before the fix, failed with `expected { TOP: 'gragas' } to deeply equal { JGL: 'gragas' }`.
- **Change:** `act` in `src/engine/draft.ts` records the lineup a pick found (`rolesBefore`, `src/engine/types.ts`) when replaying the draft cannot rebuild it, and `undo` puts it back.
- **Regression test:** `undo after a manual flex swap` in `src/engine/draft.test.ts`, including `undo(act(s, x))` equals `s` across 40 random drafts with role swaps.

### 2. Switching to Bo3 deleted Games 4 and 5

- **Prompt:** never erase a drafted Game 4 or 5 on Bo5 → Bo3. Refuse the way a Soft → Hard switch is refused.
- **Rule:** a refused command leaves the series as it was and shows a notice, not a toast.
- **Caught by Vitest:** the Silver Scrapes spec failed with `Bo3 was allowed`, because `setFormat` sliced the series to three games. With the guard in, four older specs failed too (the share-link round trip and three Sim to G5 specs): they had relied on that cut. Three now empty G4 and G5 through Undo first, and the preview spec expects the refusal.
- **Change:** a `RefusalError` base class in `draft.ts`; `setFormat` throws it; `src/state.ts` and `ConflictNotice.tsx` show every `RefusalError` the same way.
- **Regression test:** `switching Bo5 → Bo3` in `src/engine/draft.test.ts`, covering the Silver Scrapes refusal and the switch with G4 and G5 empty.

### 3. The #1 call's reasons did not add up on screen

- **Prompt:** make the whole score breakdown on the #1 card readable at 1280×800 without page scroll.
- **Rules:** "Recommendation scores must equal the sum of their listed reasons" and "The desk must fit 1280×800 with no scrolling".
- **Caught by browser QA:** the old card put `reasons.slice(0, 3)` on one ellipsized line. On `?demo=mid`, headless Chrome measured 402px of text in a 187px box, and the three reasons on the card (+14, +8, +8) sat beside a score of 24.0. The −6 was not on it.
- **Change:** `src/components/Workbench.tsx` puts every reason on the #1 card, wrapped, and shrinks #2–#5 to one line each.
- **Regression test:** `src/components/coach.test.ts` renders the tab and checks that the #1 card lists every reason and that they add up to its score.

## Earlier releases

- **v2.1:** match-data importer (Pro CSV and GRID-style JSON, line-numbered errors, unknown champions skipped with warnings), tactical callout and series attrition, each with specs in `draft.test.ts`.
- **v2.6:** Fearless legality guards for mode switches, branch loads and redrafts, plus a seeded run of 2,400 random series commands that reloads the series after every one that succeeds.
- **v2.7:** flex reads and seating, Phase-1 concealment and the coaching report. A browser check found the Import / Export box squashed to two lines; `src/styles/app.css` records the `textarea.field` rule that caused it.
- **v2.8:** Sim to G5 (every preset, Bo3 and Bo5, all three modes, exact undo), the counter-draft alert and the stage hotkeys, each with specs in `draft.test.ts`.
