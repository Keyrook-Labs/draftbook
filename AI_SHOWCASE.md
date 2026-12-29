# AI_SHOWCASE · How JetBrains Tooling & Spec-Locked AI Built DRAFTBOOK

> **Cloud9 × JetBrains: Sky's The Limit Hackathon 2026** — Category 2 (LoL) + **Best AI-Powered Workflow Story**

DRAFTBOOK is a zero-backend, deterministic **Hard Fearless Bo3/Bo5 League of Legends draft workbench** backed by **240 automated Vitest specs** and a real **745-series GRID LoL walk-forward backtest**. Every rule, layout invariant, and license boundary was built with **JetBrains WebStorm** (`.idea/runConfigurations/`) and **Junie project guidelines** (`.junie/guidelines.md`) keeping AI-assisted iterations strictly verifiable.

## 1. The JetBrains Architecture That Keeps AI Honest

Instead of letting an AI assistant edit UI components and game logic ad-hoc, we organized DRAFTBOOK around four machine-checked guardrails in `.junie/guidelines.md` and `.idea/runConfigurations/`:

1. **Pure Engine Core (`src/engine/`):** Every draft rule, flex solver, intertemporal pool-cost calculator (`poolCost.ts`), Shannon entropy metric, and share-link CRC-32 codec is a pure TypeScript function (`(Series) => Series`) with zero React or DOM imports — verified in seconds via the shared **`Run Tests`** WebStorm run configuration.
2. **Design-System Regression Test:** A CSS & layout spec checks that the broadcast desk keeps its 1280×800 zero-scroll geometry, visible Riot non-endorsement notice, and crisp broadcast styling (catching AI "purple gradient / rounded SaaS pill" drift automatically).
3. **Executable Benchmark Proof (`src/grid-scripts.test.ts`):** Instead of hand-pasting stale benchmark numbers into docs, a Vitest spec runs our walk-forward backtest against `$STL_DATA_DIR` and asserts that every Hit@5, Wilson 95% CI, pinch-ban exposure rate, and Cloud9 Kia record published in `README.md` matches the live script output.
4. **Automated GRID License Guard (`src/grid-license.test.ts`):** Fails the build immediately if any raw `.zst`/`.jsonl` file, `meta/*.csv`, or real pro handle ever enters `src/data/` or `docs/`.

## 2. Four Concrete AI + JetBrains Loops That Caught Real Bugs

| Iteration | Bug Caught by `Run Tests` / Chrome QA | Root Cause | Permanent Regression Guard |
| --- | --- | --- | --- |
| **v2.9** | Undo after manual flex swap dropped Gragas back from Jungle to Top | Replay couldn't reconstruct manual role assignment | Recorded `rolesBefore` on `act()`, verified `undo(act(s,x)) === s` across 40 randomized flex drafts |
| **v2.9** | Switching Bo5 → Bo3 silently erased Games 4–5 | `setFormat` truncated array without checking drafted slots | Added `RefusalError` guard naming every occupied G4/G5 slot |
| **v3.0** | Hard Fearless Bo5 log classified every pick as `Pocket` | Tiering counted repeated games played — impossible in Hard Fearless! | Added `fearless: true` pick-order tiering (G1–2 Signature, G3–4 Comfort, G5 Pocket) |
| **v3.1** | Real GRID metadata export lacked ban rows, leaving empty scout ban cards | GRID `meta/` tables carry picks/rosters but not raw ban envelopes | Export explicitly labels metadata-only logs (`bans: omitted`) and UI renders an honest notice instead of blank space |

## 3. Shared JetBrains Artifacts Committed to the Repo

- [`.idea/runConfigurations/Dev_Server.xml`](.idea/runConfigurations/Dev_Server.xml) — `npm run dev`
- [`.idea/runConfigurations/Run_Tests.xml`](.idea/runConfigurations/Run_Tests.xml) — full Vitest suite (`240` tests)
- [`.idea/runConfigurations/Build_Pages.xml`](.idea/runConfigurations/Build_Pages.xml) — `npm run build:pages` static GitHub Pages bundle
- [`.junie/guidelines.md`](.junie/guidelines.md) — architecture, invariants, CSS hygiene, and verification gate
- Deep dive log: [`docs_dev/JETBRAINS_AI_WORKFLOW.md`](docs_dev/JETBRAINS_AI_WORKFLOW.md)
