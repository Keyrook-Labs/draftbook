# How AI helped DRAFTBOOK turn a hunch into a draft plan

**DRAFTBOOK v3.14.0 · Cloud9 × JetBrains Sky’s the Limit · Category 2 (LoL) · $1,000 Best AI-Powered Workflow Story**

At Game 3 BP1, a coach has seconds to weigh a strong pick against two likely replies and the comfort picks it will cost in Game 4. Our first answer was a line of forecast text. In v3.3, the coach can open **2-Ply Tree**, choose either reply, see the next legal Cloud9 answer, and fork that exact line into **Branches & Plan**. Fork the other reply and the two plans can be compared side by side. The live draft stays on the board.

The work was a series of small AI-assisted changes reviewed through shared WebStorm run configurations, Junie guidelines, and reproducible tests. This is DRAFTBOOK’s case study for the $1,000 Best AI-Powered Workflow Story bonus. [December 29 “Tell Your AI Story” announcement](https://cloud9.devpost.com/updates/47942-tell-your-ai-story)

## Wave 32 · A coaching question Junie can check

**“Why take Renekton at BP4 if Kindred gives us the better draft edge? What do we ban next?”** This question is reproducible in WebStorm with the [Junie MCP configuration](.junie/mcp/mcp.json). Each tool call starts from the same synthetic [G3 BP4 position](https://keyrook-labs.github.io/draftbook/?demo=mid). The model can explain the decision while the local TypeScript engine checks legality and calculates the numbers.

1. **Check the disagreement.** `draftbook_recommend_next` ranks Renekton first at +24, including a −6 future comfort cost. `draftbook_compare_branches` locks Renekton and Kindred separately. Kindred improves Blue’s immediate composite edge by **2.5** and the late spike by **9**, but drops the early spike by **4**. The projected C9 TOP pool entering G4 retains one comfort pick with Kindred and none with Renekton.
2. **Rehearse the response.** `draftbook_2ply_tree` follows BP4 through the allied BP5 and enemy RP5. `draftbook_edge_trajectory` identifies **RP2 Aurora −8.1** as the earlier turning point. The same chart is visible in Branches & Plan.
3. **Check whose turn it is.** `draftbook_fearless_cliff` flags G4 support supply under Hard Fearless. G3 bans are over and C9 swaps to Red. `draftbook_ban_sheet` follows the forecast to G4 RB1 and RB4. At RB1, banning Azir leaves the opponent with Hwei as its sole MID comfort option and reduces normalized pool entropy by five points. That ban expires after G4.
4. **Hand off the call.** `draftbook_stage_brief` with `maxChars: 500` keeps the lock, turning point, objectives, pinch ban and pool warnings together. `draftbook_grid_proof` supplies a separate aggregate check on held-out pick prediction. The 65.8% Hit@5 result measures the backtest across 745 series. It gives no win probability for either branch.

**How to verify it.** Run `npm run build:mcp` and `npm test -- src/mcp/server.test.ts`. The [25 MCP tests](src/mcp/server.test.ts) start the actual Node bundle and compare all eight replies with the TypeScript server. One stream sends malformed JSON, null parameters and a locked K'Sante request before a legal Lee Sin comparison and a short brief. This checks that an error leaves the next call usable.

The v3.14.0 run covered **16 test files**. **342 tests passed offline** with five corpus checks skipped (347 total, including 32 MCP tests covering all 10 tools and all **8 license guards**). The checks include the standalone MCP bundle and both site builds. Chrome reported `scrollHeight === 800` at 1280×800, and the printed sheet occupied one landscape A4 page.

## JetBrains Tool Matrix & Verification Pipeline

| JetBrains Tool | Committed Evidence in Repo | Role in DRAFTBOOK |
| --- | --- | --- |
| **WebStorm / IntelliJ IDEA** | [`.idea/runConfigurations/`](.idea/runConfigurations/) (`Dev_Server`, `Run_Tests`, `Build_Pages`, `DRAFTBOOK_MCP_Server`) + [`.idea/inspectionProfiles/Project_Default.xml`](.idea/inspectionProfiles/Project_Default.xml) | Strict TypeScript type checking, unused-symbol inspections, Vitest gutter runners, MCP launch config, and one-click GitHub Pages verification. |
| **Junie (AI Coding Agent) & MCP Server** | [`.junie/guidelines.md`](.junie/guidelines.md) + [`.junie/mcp/mcp.json`](.junie/mcp/mcp.json) + [`scripts/draftbook-mcp.mjs`](scripts/draftbook-mcp.mjs) | Eight local coaching tools share the desk engine. Junie launches the standalone bundle over stdio. |
| **JetBrains Air** | [`docs_dev/JETBRAINS_AI_WORKFLOW.md`](docs_dev/JETBRAINS_AI_WORKFLOW.md) | Reproducible worktree setup for engine, desk and verification tasks. |

```mermaid
flowchart LR
  J["Junie (.junie/guidelines.md + 10-tool MCP)"] --> A["JetBrains Air Parallel Streams"]
  A --> E["Pure Draft, 2-Ply & Trajectory Engine (<1.2ms p95)"]
  A --> U["1280×800 Zero-Scroll Desk UI & A4 Stage Sheet"]
  E --> V["340/340 Vitest with GRID including 8 license checks"]
  U --> V
  V --> P["Zero-Scroll 1280×800 Chrome QA & Static Pages Bundle"]
```

![DRAFTBOOK's 1280×800 Game 3 desk with the Draft Coach, draft clock, role pools and Riot disclosure visible](docs_dev/screenshot-board.png)

*The archived Game 3 board capture shows the desk the drilldown had to fit. The tree opens in a fixed dialog above it.*

Try the default synthetic Apex Game 3 preset and open **Aurora** at BP1. Against Alistar + Jax, our answer is Gragas and the line ends at **+0.1 draft-edge points**. Against Maokai + Alistar, the same Gragas answer ends at **+7.1**. In the first line Cloud9’s G4 pool entropy falls from **55 to 29**. In the second it falls from **55 to 46**. The choice of what to rehearse is visible in two saved branches before a champion is locked.

## Three prompts and what shipped

These are replayable versions of the implementation briefs. Wave 14’s request set the shipping requirement directly in the line “Keep performance blistering (<5ms) and 100% deterministic.” The [JetBrains workflow log](docs_dev/JETBRAINS_AI_WORKFLOW.md) records earlier Junie prompts and their observed failures.

| Prompt | What it produced |
| --- | --- |
| **Walk-forward, 745 series.** “Build a local Empirical-Bayes walk-forward backtest over the 745 GRID LoL series. Freeze each team’s history before the series, score the actual pick against the role’s top five, compare with meta, history and chance, and give Wilson 95% intervals. Run it with and without the known Fearless locks. Publish aggregate metrics only.” | Across **16,430 held-out picks**, Empirical Bayes reached **65.8% Hit@5** (95% CI **65.1–66.5%**), versus **56.3%** on history and **14.1%** on chance. In Games 2–5, legal-pool awareness moved Hit@5 from **48.0% to 64.8%**. Vitest independently checks every published Proof metric against the local run. [Backtest](scripts/lib/backtest.mjs) · [Corpus specs](src/grid-scripts.test.ts) |
| **Keep the forecast under 2 ms p95.** “On the hot path, score only the top three Coach cards. When a coach opens the tree, expand the top two first replies for that candidate. Re-rank the second pick of a double turn on the board left by the first. Replay the real tournament slots through our next legal pick, and fork that precise line.” | One warm Node run over 300 calls of each path measured **1.20 ms p95** for the three strips and **0.74 ms p95** for a selected two-line tree with pool costs. The release specs gate both paths at **5 ms p95** and exercise allied double picks, enemy double picks, ban bridges and the final pick. [Engine](src/engine/lookahead.ts) · [Replay and timing specs](src/engine/lookahead.test.ts) |
| **Measure the Game 4/5 pool cliff.** “Show how a legal Game 3 answer changes each side’s Signature and Comfort depth in Games 4 and 5. Use Shannon entropy by role. Make the thinnest lane visible when it has zero or one options. Check Hard and Soft Fearless, and show the edge and the entropy change together in Branches.” | The Coach exposes both the immediate draft edge and the actual picks each line locks. The Game 3 tree projects G4 and G5 with the shown line and any recorded intervening picks. Separately, **86.6%** of corpus picks in the CRITICAL survival tier went off comfort. [Pool ledger](src/engine/poolCost.ts) · [Methodology](docs_dev/METHODOLOGY.md) |

![In-app Proof shows the aggregate 745-series GRID backtest, Hit@5 intervals, Fearless lift and off-comfort picks by survival tier](docs_dev/screenshot-proof.png)

## Bugs we could reproduce

- **1280×800 card overflow.** The earlier browser check measured 402 px of leading-card reasons in a 187 px box. The coach could see +14, +8 and +8 next to a score of 24.0, while the −6 was clipped. The card now wraps the full breakdown and a render spec verifies that every reason adds up. Wave 14 holds the two-line tree in a fixed dialog and keeps each recommendation’s tree control separate from the lock action. [Recorded browser check](docs_dev/JETBRAINS_AI_WORKFLOW.md) · [Coach card spec](src/components/coach.test.ts)
- **Cross-game Fearless contamination.** A saved early-game line can become illegal when a later game uses one of its champions. The regression tests redraft with later games already on the board, replay each simulated slot through the same legality checks, and verify that a fork only changes the branch list. A seeded 2,400-command fuzzer also reloads successful draft edits through the JSON validator. [Forecast and fork specs](src/engine/lookahead.test.ts) · [Draft engine specs](src/engine/draft.test.ts)
- **Draft slots, button order and focus in Wave 14–15.** A Game 4 test fixture stopped on the opponent’s BP1 because sides alternate. Moving it to our RP1 gave the test a real double-pick follow-through. In Wave 15, adding **Copy Stage Call** ahead of **Fork 2-Ply Line → Branches** inside the tree footer immediately tripped two assertions in `counterReply.test.ts` that protect the primary action’s focus/disabled contract when branch slots are full. Reordering **Fork** first kept all 285 offline (290 corpus-backed) tests green and preserved exact `1280×800` zero-scroll (`scrollH: 800 === innerH: 800`). [Game 4 fixture](src/engine/lookahead.test.ts) · [Desk interaction specs](src/components/counterReply.test.ts)

![DRAFTBOOK v3.4.0 2-Ply Counter-Reply Tree dialog at 1280×800 showing the gold G4 PINCH comfort-pool alert (APX loses Aurora MID), 1-click Fork 2-Ply Line → Branches, and 1-click Copy Stage Call](docs_dev/screenshot-2ply.png)
- **Licensed content in export paths.** Local export work exposed two distinct risks: copying raw metadata into a build and accidentally shipping real player or team names. Eight GRID guards check the worktree, build filenames, embedded identifiers, synthetic fixtures, the aggregate Proof schema and the real-name dictionary when the local corpus is attached. The Wave 14 guard also scans both `dist/` and `docs/`. [GRID guard specs](src/grid-license.test.ts)

## Shortcuts we rejected

| Suggested shortcut | Why we passed | What shipped |
| --- | --- | --- |
| Put the whole tree in an extra scrollable dashboard column. | The coach would have to leave the board’s main reading path during a 30-second turn. The original reason overflow made the cost of expanding the grid concrete. | An inline button and `T` open one fixed dialog. The live board, turn clock and recommendations keep their positions. |
| Bake actual GRID names, roster lookups or an exported scouting example into GitHub Pages. | Import and export belong on the coach’s machine. Shipping identifiers or example rows would cross the repository’s GRID data boundary. | Synthetic demo rosters, a local-only exporter, and the aggregates independently checked by Proof. |
| Present a black-box win-rate percentage for each recommendation. | The walk-forward result evaluates how often a model recovers the pick a team actually made. Match-win probability and reply-tree accuracy would need separate validation. | Signed score reasons, a reproducible Hit@5 benchmark, and draft-edge points alongside Fearless entropy. The coach makes the call. |

## Reproduce the JetBrains workflow

1. Open the repository root in **WebStorm** with the project Node interpreter (the release checks used Node **22.22.2**). Install dependencies with `npm ci`. The checked-in Run widget entries are [Dev Server](.idea/runConfigurations/Dev_Server.xml) (`npm run dev`), [Run Tests](.idea/runConfigurations/Run_Tests.xml) (`npm test`), and [Build Pages](.idea/runConfigurations/Build_Pages.xml) (`npm run build:pages`).
2. Give Junie the module and the specific invariant it must preserve. [.junie/guidelines.md](.junie/guidelines.md) records engine purity, Fearless replay, the 1280×800 layout and the test commands. The root [AGENTS.md](AGENTS.md) gives other agents the same starting point.
3. To reproduce the work in **JetBrains Air**, open **Agent Sessions**, select **New Local Worktree** for each session and base them on the same revision. Use an **engine** stream for `lookahead.ts` and its tests, a **desk** stream for the dialog, hotkeys and fork integration, and a **verification** stream for layout, corpus and release checks. Review the diffs together in the IDE. Run licensed-corpus verification locally using the mounted dataset path. The committed project setup comes from WebStorm and Junie. These Air streams describe a reproducible setup. [JetBrains Air session documentation](https://www.jetbrains.com/help/air/air-in-ides-start-a-session.html)
4. Run **Build Pages**, then **Run Tests**. For the corpus-backed pass, set `STL_DATA_DIR` to the local clone in a personal copy of **Run Tests** or the shell. Run `npm run grid:backtest` with the same variable to reproduce Proof. In the desk, use Apex G3 at BP1 to fork both reply lines. Use `?demo=mid` at 1280×800 to see the closing RP5 response with the G4/G5 cost.

[30-second judge path](JUDGE.md) · [Methodology](docs_dev/METHODOLOGY.md) · [Detailed JetBrains workflow log](docs_dev/JETBRAINS_AI_WORKFLOW.md)

## Wave 16–18 (v3.5.0–v3.7.0) · Fearless Domino & Graphic 2-Ply Branching Diagram

- The Fearless Domino projection compares a saved branch or active 2-Ply counter-reply line with the live picks for its game (`0.089 ms p99`). Regression tests cover bans, shared locks, distinct team pools, and the difference between a role already at critical depth and one the line pushes there.
- The **2-Ply Counter-Reply Tree** pairs the branching diagram with G4/G5 core-depth mini-bars and entropy deltas for both teams. At Alistar BP1, the two-pick reply leaves Cloud9 at −7.4 and the BP2 answer ends at −7.9, a −0.5 swing from the reply.
- The **Scout** roster shows each player’s open core picks, Fearless locks, and pick-priority bars scaled to the most-played champion in their role. Both views fit the 1280×800 desk.

![DRAFTBOOK v3.7.0 2-Ply Tree with the reply-to-answer swing and both teams’ G4/G5 core depth](docs_dev/screenshot-2ply-diagram-v37.png)

![DRAFTBOOK v3.7.0 Scout tab with opponent core depth and pick-priority sparkbars](docs_dev/screenshot-scout-v37.png)

## Wave 19 (v3.8.0) · Graphic branch comparison

- Compare branches shows AD, AP, and true damage in side-by-side stacks, Early/Mid/Late spike shifts on a shared zero line, and scouted pool depth as pips with the exact count. Gold marks one pick left and crimson marks zero.
- The updated 1280×800 screenshots show the [branch comparison](docs_dev/screenshot-branches.png) and the [A4 Stage Sheet](docs_dev/screenshot-sheet.png) with the 2-Ply Counter-Reply and a saved branch’s Fearless Domino.

## Waves 20–23 · How visual review caught a scoring error

- **Hard vs Soft Fearless G1→G5 Supply Trajectory SVG (`v3.9.0`):** Inline dual-curve sparkline (`Hard 42→8` vs `Soft 42→21` + crimson first-cliff dot) inside Tier-1 Cliff ([screenshot-cliff-v39.png](docs_dev/screenshot-cliff-v39.png)), holding strict `scrollHeight === 800`.
- **Visual QA catch on Pick-by-Pick Draft Edge Trajectory (`v3.11.0–v3.12.0`):** The first `draftEdgeTrajectory()` pass passed unit tests, but visually inspecting the `1280×800` screenshots immediately revealed a spurious **`TP BP1 Alistar +65.3`** spike caused by subtracting an empty Red roster (`0.0`) from Blue's first pick (`65.3`). Normalizing `BP1` against neutral meta baseline `60` and scoring turning points once both sides are on the board turned the curve into a true LCK/LCS momentum swing (**`TP RP2 Aurora -8.1`**) with hover tooltips on every pick dot. Follow-up MCP & UI verification hardened JSON-RPC `params: null` / `-32700` parse errors, display-name resolution (`"Lee Sin"`, `"K'Sante"`), `fromJSON` full profile validation, flex role-swap preservation in `draftEdgeTrajectory`, and broadcast lead-card clarity at `1280×800`.

![DRAFTBOOK v3.12.0 Branches & Plan at exact 1280×800 showing Edge Swing trajectory and TP RP2 Aurora -8.1](docs_dev/screenshot-plan-v311.png)
