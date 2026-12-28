# Devpost submission: DRAFTBOOK

**Category:** 2 (League of Legends): Macro Scouting & Fearless Draft Management System

**Tagline:** A broadcast-grade Fearless draft desk that tracks every lockout, shows which opponent pools are running dry, and explains every pick and ban it recommends.

## Inspiration

Fearless Draft changed series prep. Under Hard Fearless, a champion picked in
Game 1 is gone for both teams for the rest of the series, so the draft for
Game 3 depends on everything that happened in Games 1 and 2. Most staffs still
track this in spreadsheets. Those sheets don't enforce the rules, can't tell you
which opponent pool is close to empty, and fall apart once games are played on
alternating sides. We wanted the tool a Cloud9 analyst would actually keep open
between games.

## New in v2.4

- The coach's #1 pick or ban is highlighted as soon as a slot opens, so `Enter` locks it. On `?demo=mid` that is Gragas.
- A Pool Survival strip on the Scout tab shows how many Signature and Comfort champions every player keeps for the next game, with a `CRITICAL` alert at one or none and the pinch ban to make.
- A rebuilt one-page A4 stage sheet: cumulative lockouts with room to write future games, the survival table, and a pinch-ban list led by the survival call.

## What it does

- Runs the exact 20-step tournament draft (ban/pick phases 1 and 2) with undo, side swap, flex role swaps, and Bo3/Bo5 game tabs.
- Enforces Hard Fearless, Soft Fearless or Standard rules. Locked champions are stamped `LOCKED G1` / `LOCKED G2` and cannot be drafted.
- Shows where each lock came from on hover or focus (`Locked · Game 1 · Blue Side (Cloud9) · Hard Fearless`, plus draft slot, role and player).
- Runs a 30-second pro turn clock under the draft timeline: it restarts on every pick or ban while running, turns amber under 10 seconds and shows `TIME` at zero.
- **Copy Discord Brief** puts a one-message Markdown report on the clipboard: Fearless mode and `X/71` locked, picks and bans, the two thinnest opponent pools, AD / AP / True damage split and power-spike windows.
- Tracks every player's comfort pool live and alerts when a role is down to two picks ("Red Bot comfort pool down to 2 picks — pinch ban on B4/B5 forces off-meta").
- Ranks the top five picks or bans for the slot on the clock, with a signed, itemised reason for every point. Clicking a recommendation locks it in.
- **Step** and **Play out** buttons play the draft forward with the #1 recommendation (one slot, or the rest of the game in one click) through the same Fearless rules, and `Z` undoes one slot at a time. `?demo=mid` opens Game 3 mid-draft with every chart populated.
- Evaluates both comps on damage split, power-spike curve, an objective radar (Grubs, 2-Drake, Atakhan/Baron siege, side-lane 1-3-1), cohesion, and a composite draft edge.
- Includes an opponent scouting dossier: comfort pools by tier, Phase-1 ban tendencies by side, first-objective macro DNA, and pinch-ban targets.
- Forecasts pool survival for both teams over a Bo3 or Bo5: Signature and Comfort champions left per player for the next game (`SAFE` 4+, `WATCH` 3, `PINCH RISK` 2, `CRITICAL` 1 or none), under Hard or Soft Fearless.
- Imports a scouted team's match history from a compact Pro CSV or GRID-style series JSON and turns it into the opponent profile (pools by tier, Phase-1 ban rates by side, first-objective rates). A one-click synthetic sample shows the parse.
- Hovering any open champion shows a tactical callout: power spikes, synergy with your picks, matchups into drafted enemies, and the Fearless cost for later games.
- Saves up to four what-if branches per series and switches between them instantly, next to a series attrition matrix (cumulative lockout G1→G5 and the role pool that runs dry first).
- Compares two branches side by side: draft-edge delta, picks by role, AD / AP / True split, power-spike window shift, and which champions each line burns for later games, flagging role pools that drop under two comfort picks. One click builds a pair to compare from the current draft.
- Numbers the coach tabs 1 to 3 (read, scout, compare) and ticks them off as the staff works through a game.
- Stays keyboard-first without traps: `Enter` locks the highlighted champion (the coach's #1 unless you moved it), unless a button, tab or dropdown has focus.
- Exports a one-page A4 landscape stage sheet and a JSON file for sharing prep across the staff.

## How we built it

- **Vite + React 19 + strict TypeScript**, shipped as a static site with no backend.
- A **pure, immutable engine** (`draft.ts`, `macro.ts`, `poolSurvival.ts`, `branchDiff.ts`). Every command takes a series and returns a new one, and the React layer only renders engine views. That's why the 80 Vitest specs cover the same code the desk runs: draft order, Hard/Soft lock propagation across five games, lock provenance, the turn clock, the Discord brief (exact Markdown for Game 1 and `?demo=mid` Game 3), undo, side swap, flex swap, damage and spike math, pinch-ban ranking, Step/Play out determinism, the `?demo=mid` state, branches, the branch comparator (zero delta on identical branches, diverging picks, Game 4 Fearless fallout, mismatched draft steps, the one-click pair from every draft step of every preset), JSON round-trip, the CSV/GRID importer (including malformed input), tactical callouts, series attrition, the default highlight, pool survival (Hard vs Soft Fearless, the `CRITICAL` alert) and the stage sheet's ban list agreeing with the survival call at every draft step of every preset.
- **Replay-validated imports.** `fromJSON` replays every action through the rules, so a shared file cannot contain an illegal Fearless state.
- **Transparent math.** All formulas are in `docs_dev/METHODOLOGY.md`. A recommendation's score is exactly the sum of the reasons it lists.
- **Broadcast design.** A matte obsidian desk with Blue/Red side columns, gold for Fearless locks and mint for advantages, set in Barlow Condensed, DM Sans and JetBrains Mono (tabular numbers). It fits a 1280×800 screen without scrolling. Fonts and champion emblems are bundled, so it works offline.

## Challenges

- **Attribution under side swaps.** Locks have to follow the team, not the side, or Soft Fearless breaks as soon as teams switch sides between games. The engine records which team made each pick, and a test covers it.
- **Recommendations coaches can audit.** We dropped opaque scoring in favour of additive reasons. A coach can disagree with a specific line ("−6 Burns scarce G4 MID comfort") instead of having to distrust the whole output.
- **Density at 1280×800.** Fitting 71 champions, two full draft columns, a series bar and a three-panel workbench with no scrolling took careful use of hairline rules and condensed type.

## Accomplishments

- Opening the app drops you into a live Game 3 Bo5 state with 20 champions locked and a real pinch-ban decision to make.
- Each recommendation explains itself, and each formula is documented and tested.
- One click on **Play out G3** drafts the rest of the game with the coach's own recommendations, which fills the charts and carries the new lockouts into Game 4.
- Typecheck, tests, production build and GitHub Pages build all pass. An interactive headless-Chrome pass at 1280×800 found no overflow and no console errors, and `npm audit` reports 0 vulnerabilities.

## What we learned

Fearless turns drafting into a resource problem across the whole series. Comfort
picks are a budget, and every pick spends some of it. A good tool should show
that budget directly.

## What's next

- Connect the importer to GRID's API directly (with proper authorisation). Today it parses pasted GRID-style JSON and has not been tested against a live feed.
- Multi-seat sync so the head coach and analysts can co-edit branches.
- A patch-diff mode that flags pool entries affected by balance changes.

## Data & compliance note

The presets are **curated synthetic scrim scenarios**. Opponent teams, player
handles, pools, win rates and tendencies are fictional, and Cloud9 slots are
labelled by role only. The importer samples use a fictional team. No GRID or official player statistics are included or
claimed.

## Try it

```bash
npm install && npm run dev
```

Add `?demo=mid` to the URL to start mid-way through Game 3.

Or open the static GitHub Pages bundle in `docs/`.
