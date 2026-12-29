# Devpost submission: DRAFTBOOK

**Category:** 2 (League of Legends): Macro Scouting & Fearless Draft Management System

**Tagline:** Fearless draft desk for LoL coaches: load an opponent's match log, watch pools and pinch bans recompute, see why each call ranks, and share Bo5 prep as a link, stage sheet or report.

## Inspiration

Fearless Draft changed series prep. Under Hard Fearless, a champion picked in
Game 1 is gone for both teams for the rest of the series, so the draft for
Game 3 depends on everything that happened in Games 1 and 2. Most staffs still
track this in spreadsheets. Those sheets don't enforce the rules, can't tell you
which opponent pool is close to empty, and fall apart once games are played on
alternating sides. We wanted the tool a Cloud9 analyst would actually keep open
between games.

## New in v3.0

- **Match logs drive the coach.** **Import Match Log** sits on the Scout tab. One click loads a 12-game split scrim CSV or a GRID-style Hard Fearless Bo5 JSON, two different synthetic opponents, and every pool, Phase-1 ban rate, macro tendency, pool-survival call and pinch-ban score is recomputed from the games, along with the Draft Coach.
- **`DATA-DRIVEN · N games parsed`.** The Scout tab and the printed stage sheet say when the opponent was parsed from a log, and keep the synthetic-data disclosure beside it.
- **Pool tiers that understand Fearless.** A champion can appear only once in a Fearless series, so a one-series log is tiered by pick order: what they took in Games 1–2 is Signature.
- **Season 2026 timing.** Turret plates no longer fall off since Patch 26.1, so Early / Mid / Late are labelled as game-state windows and no coaching note waits on a plate timer.
- **Complete license bundle.** The site serves the font, React, lucide-react and Vite notices in one file, and a test checks them against the installed packages.

## New in v2.9

- **Season 2026 macro clock.** The objective radar, stage sheet and coaching report call Voidgrubs at 8:00 (set up at 7:45), two Drakes going into the 15:00 Rift Herald, Baron from 20:00 and the 1-3-1 side lanes.
- **Bo3 never cuts Games 4 and 5.** Switching a Bo5 to Bo3 is refused while either holds a draft or a result, with the games named.
- **Undo keeps your flex calls.** A teammate you moved by hand goes back to that lane when you undo the pick that pushed it out.
- **The whole score on the #1 call.** Every signed reason is on the card, and they add up to the score beside it.

## New in v2.8

- **Counter-draft alert.** While the opponent still hides a lane, the Draft Coach lists the picks it cannot read, says to delay the blind lane counter until Phase 2 when it is still that early, and names a champion that neutralizes their flex or that they have no counter left for.
- **Stage hotkeys.** `1`–`5` lock the coach's ranked calls and `/` jumps to search. They stay quiet while someone is typing, while Import / Export is open and on browser shortcuts.
- **Sim to G5.** One click drafts every unfinished game with the coach's #1 calls and shows the locks climbing (`20 → 30 → 40 → 50` on `?demo=mid`) and which pools run dry before Game 5. It is a read-only preview that one key undoes.

## What it does

- Runs the exact 20-step tournament draft (ban/pick phases 1 and 2) with undo, side swap, flex role swaps, and Bo3/Bo5 game tabs.
- Enforces Hard Fearless, Soft Fearless or Standard rules. Locked champions are stamped `LOCKED G1` / `LOCKED G2` and cannot be drafted. Mode switches, branch loads and redrafts that would break a drafted game are refused with the reason, and so is a Bo3 switch that would drop a drafted Game 4 or 5.
- Shows where each lock came from on hover or focus (`Locked · Game 1 · Blue Side (Cloud9) · Hard Fearless`, plus draft slot, role and player).
- Runs a 30-second pro turn clock under the draft timeline: it restarts on every pick or ban while running, turns amber under 10 seconds and shows `TIME` at zero.
- **Copy Discord Brief** puts a one-message Markdown report on the clipboard: Fearless mode and `X/71` locked, picks and bans, the two thinnest opponent pools, AD / AP / True damage split and power-spike windows.
- Tracks every player's comfort pool live and alerts when a role is down to two picks, counting Pocket picks apart ("Red Bot pool down to 1 sig/comfort (+1 pocket) — pinch ban on B4/B5 forces off-meta").
- Ranks the top five picks or bans for the slot on the clock, with a signed, itemised reason for every point. The #1 card shows all of them. Click a recommendation, or press `1`–`5`, to lock it in.
- **Sim to G5** (`Sim to G3` in a Bo3) drafts the rest of the series as a read-only preview, with the locks after each game, the Tier-1 cliff counted from those picks and the pools left without a Signature or Comfort champion.
- Calls the counter-draft while the opponent hides a lane: what you cannot read yet and what to lock meanwhile.
- **Step** and **Play out** buttons play the draft forward with the #1 recommendation (one slot, or the rest of the game in one click) through the same Fearless rules, and `Z` undoes one slot at a time. `?demo=mid` opens Game 3 mid-draft with every chart populated.
- Evaluates both comps on damage split, power-spike curve, an objective radar on the Season 2026 clock (Voidgrubs 8:00 with a 7:45 setup, 2-Drake into the 15:00 Rift Herald, Baron siege 20:00+, side-lane 1-3-1), cohesion, and a composite draft edge.
- Marks every pick whose lane the other team cannot read yet (`FLEX · TOP/JGL`), and scores Phase-1 picks that keep two lanes open.
- Exports a Markdown coaching report for the whole series in one click.
- Includes an opponent scouting dossier: comfort pools by tier, Phase-1 ban tendencies by side, first-objective macro DNA, and pinch-ban targets.
- Forecasts pool survival for both teams over a Bo3 or Bo5: Signature and Comfort champions left per player for the next game (`SAFE` 4+, `WATCH` 3, `PINCH RISK` 2, `CRITICAL` 1 or none), under Hard or Soft Fearless.
- Imports a scouted team's match history from a compact Pro CSV or GRID-style series JSON and turns it into the opponent profile (pools by tier, Phase-1 ban rates by side, first-objective rates), badged `DATA-DRIVEN` on the Scout tab and stage sheet. Two one-click synthetic logs show it, and a live preview shows the parse before it is applied.
- Hovering any open champion shows a tactical callout: power spikes, synergy with your picks, matchups into drafted enemies, and the Fearless cost for later games.
- Forecasts the Tier-1 meta cliff across the series: champions left per role in every game under Hard and Soft Fearless, projected with the coach's own picks.
- Saves up to four what-if branches per series and switches between them instantly, next to a series attrition matrix (cumulative lockout G1→G5 and the role pool that runs dry first).
- Compares two branches side by side: draft-edge delta, picks by role, AD / AP / True split, power-spike window shift, and which champions each line burns for later games, flagging role pools that drop under two comfort picks. One click builds a pair to compare from the current draft.
- Numbers the coach tabs 1 to 3 (read, scout, compare) and ticks them off as the staff works through a game.
- Stays keyboard-first without traps: `1`–`5` lock the ranked calls, `/` searches, `Shift`+`1`–`5` filter by role, and `Enter` locks the highlighted champion (the coach's #1 unless you moved it) unless a button, tab or dropdown has focus.
- Shares prep across the staff as a link, a one-page A4 landscape stage sheet, or a JSON file. Links stay under 2,000 characters (382 for `?demo=mid`), every one is replayed through the rules, and a shared board does not overwrite the recipient's saved series unless they ask.

## How we built it

- **Vite + React 19 + strict TypeScript**, shipped as a static site with no backend.
- A **pure, immutable engine** (`draft.ts`, `macro.ts`, `flex.ts`, `poolSurvival.ts`, `branchDiff.ts`, `cliff.ts`, `shareLink.ts`, `seriesReport.ts`, `seriesSim.ts`, `hotkeys.ts`, `importer.ts`). Every command takes a series and returns a new one, and the React layer only renders engine views. That's why the 199 Vitest specs cover the same code the desk runs: draft order, Hard/Soft lock propagation across five games, lock provenance, the turn clock, the Discord brief (exact Markdown for Game 1 and `?demo=mid` Game 3), undo, side swap, flex swap, damage and spike math, pinch-ban ranking, Step/Play out determinism, the `?demo=mid` state, branches, the branch comparator (zero delta on identical branches, diverging picks, Game 4 Fearless fallout, mismatched draft steps, the one-click pair from every draft step of every preset), JSON round-trip, the CSV/GRID importer (including malformed input), both one-click logs (two distinct opponents, a Bo5 that is legal under Hard Fearless, pick-order tiers, and pools, pinch bans and coach calls that recompute identically on every run), the `DATA-DRIVEN` badge and disclosure on the Scout tab and stage sheet, the shipped license bundle, tactical callouts, series attrition, the default highlight, pool survival (Hard vs Soft Fearless, the `CRITICAL` alert), the stage sheet's ban list agreeing with the survival call at every draft step of every preset, lossless share-link round-trips for every preset in Hard, Soft and Standard Bo3 and Bo5, the 2,000-character budget, refusal of every single-character edit and truncation and of well-formed links that break Fearless, the Tier-1 cliff across Games 1 to 5, mode-switch, branch-load and redraft refusals, a seeded run of 2,400 random series commands that reloads the series after each one that succeeds, the Game 5 preset down to a server render of its stage sheet, flex matching (including chains that single-role elimination misses), flex teammates moving and undo moving them back, the Phase-1 concealment score, and the coaching report: its structure for a 40-lock Game 5 series, escaping of mentions, pipes, HTML and links, its file name and its download, the series simulator (every preset in Bo3 and Bo5 under all three modes, 50 Hard Fearless locks after five games, random mid-series states and exact undo), the counter-draft alert (every suggestion is a champion you can lock), the stage hotkeys (typing, dialogs, modifiers and held keys), the Bo3 switch guard, undo after hand-moved flex roles (`undo(act(s))` returns `s` across random drafts), the #1 card adding up to its score, and a scan that fails the test run if retired 2025 objective names or timings come back.
- **Replay-validated imports.** `fromJSON` replays every action through the rules, so a shared file or link cannot contain an illegal Fearless state.
- **A zero-dependency link codec.** A binary record (one byte per pick or ban, three bits per role), a CRC-32 and base64url. Team profiles travel only when they differ from the preset. The `v1` format is pinned by a test so links already in a chat keep opening.
- **Transparent math.** All formulas are in `docs_dev/METHODOLOGY.md`. A recommendation's score is exactly the sum of the reasons it lists.
- **Broadcast design.** A matte obsidian desk with Blue/Red side columns, gold for Fearless locks and mint for advantages, set in Barlow Condensed, DM Sans and JetBrains Mono (tabular numbers). It fits a 1280×800 screen without scrolling. Fonts and champion emblems are bundled, so it works offline.

## Challenges

- **Reading flex picks exactly.** Two champions that can only play Top or Jungle close both lanes to a third, which removing single-role teammates never notices. The engine enumerates every matching instead, so a `FLEX` pill is never wrong about which lanes remain.
- **A Bo5 in a chat message.** JSON for a full series runs far past Discord's 2,000-character limit. The binary format fits a completed Bo5 with an imported opponent and four branches in 1,315 characters, and trims only the notes if they ever push it over.
- **Keeping a saved series loadable.** The app reloads a series by replaying it through the rules, so any command that left an illegal game would cost the coach their prep. Mode switches and branch loads could do that in v2.5, and so could redrafting an earlier game. All three are now checked against the rest of the series.
- **Attribution under side swaps.** Locks have to follow the team, not the side, or Soft Fearless breaks as soon as teams switch sides between games. The engine records which team made each pick, and a test covers it.
- **Recommendations coaches can audit.** We dropped opaque scoring in favour of additive reasons. A coach can disagree with a specific line ("−6 Burns scarce G4 MID comfort") instead of having to distrust the whole output.
- **Density at 1280×800.** Fitting 71 champions, two full draft columns, a series bar and a three-panel workbench with no scrolling took careful use of hairline rules and condensed type.

## Accomplishments

- Opening the app drops you into a live Game 3 Bo5 state with 20 champions locked and a real pinch-ban decision to make.
- Each recommendation explains itself, and each formula is documented and tested.
- A pasted or one-click match log rebuilds the opponent in front of you: pools, ban rates, pinch bans and coach calls change on the same screen, and the numbers say how many games they came from.
- One click on **Play out G3** drafts the rest of the game with the coach's own recommendations, which fills the charts and carries the new lockouts into Game 4.
- Typecheck, tests, production build and GitHub Pages build all pass. A headless-Chrome pass of the v3.0 build at 1280×800 ran both one-click logs on all four presets, played each open game out slot by slot, and checked the badge, disclosure and one-page stage sheet. It found no page scroll, clipped panel or console error. `npm audit --omit=dev` reports 0 vulnerabilities.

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
labelled by role only. The two importer logs use fictional teams and declare
themselves synthetic, and that label travels with the imported profile. No GRID
or official player statistics are included or claimed.

## Try it

```bash
npm install && npm run dev
```

Add `?demo=mid` to the URL to start mid-way through Game 3.

Or open the static GitHub Pages bundle in `docs/`.
