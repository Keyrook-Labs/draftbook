# DRAFTBOOK

**Fearless Draft & Macro Prep Workbench for League of Legends coaching staffs.**
Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026, Category 2 (LoL): Macro Scouting & Fearless Draft Management.

![Mid-draft desk: Game 3 after RP4, with damage split, power-spike curve, objective radar and comp cohesion live](docs_dev/screenshot-board.png)

| Scout · APX dossier | A4 landscape stage sheet |
|---|---|
| ![Scout tab: Apex Legion comfort pools by tier, ban tendencies, macro DNA and ranked pinch-ban targets](docs_dev/screenshot-scout.png) | ![Printable stage sheet at #/sheet](docs_dev/screenshot-sheet.png) |

Screenshots are 1280×800 captures of the production build. The board shot uses `?demo=mid`; the scout shot is the default Game 3 BP1 state.

![Architecture](docs_dev/ARCHITECTURE.svg)

## The problem

Fearless Draft is now the default format for pro Bo3/Bo5 series: every champion
picked in an earlier game of the series is locked out for the rest of it. In
Hard Fearless the lock applies to both teams. That breaks the spreadsheet draft
trackers most staffs still use. By Game 3 of a Bo5, 20 champions are gone, each
player's comfort pool has shrunk, and the useful questions change:

- Which of the opponent's players is down to their last two comfort picks?
- Which ban squeezes them onto off-meta champions?
- What does this pick cost us in Game 4?

DRAFTBOOK answers those questions live during the draft.

## What it does

- **Tournament draft engine.** The exact 20-step pro order (`BB1 RB1 BB2 RB2 BB3 RB3 → BP1 RP1 RP2 BP2 BP3 RP3 → RB4 BB4 RB5 BB5 → RP4 BP4 BP5 RP5`), with undo, Blue/Red side swap, flex role swap (drag a pick onto another role, or click the ⇅ buttons), and Bo3/Bo5 game tabs.
- **Fearless modes.** Hard (both teams locked), Soft (own picks locked), and Standard. Locked champions carry a gold `LOCKED G1` / `LOCKED G2` badge and cannot be drafted.
- **Fearless pool watch.** A per-role pip strip for both teams shows open, locked and used comfort picks plus the remaining Tier-1 count. An alert fires when a role is down to two picks, e.g. *"Red Bot comfort pool down to 2 picks — pinch ban on B4/B5 forces off-meta"*.
- **Draft coach.** Ranks the top five picks or bans for the slot on the clock. Every point is explained (`+14 Tier-1 meta pick`, `+18.7 Denies Kairo comfort (BOT)`, `+10 Fixes AP damage gap`, `−6 Burns scarce G4 MID comfort`). Click a recommendation to lock it in.
- **Step / Play out.** Two buttons in the series bar play the draft forward with Draftbook's own #1 recommendation: **Step** (or `N`) locks one slot, **Play out G3** finishes the active game in one click. Both run through the same rules engine as a manual lock, so Fearless is enforced at every slot, and `Z` undoes one action at a time.
- **Comp evaluator.** Damage split with full-AD/full-AP flags, Early/Mid/Late power-spike curve, an objective radar (6-min Grubs, 2-Drake stack, Atakhan/Baron siege, side-lane 1-3-1), cohesion checks and a composite draft edge.
- **Scout dossier.** Opponent comfort pools by tier, Phase-1 ban tendencies by side, first-objective macro DNA, and pinch-ban targets that re-rank as Fearless narrows the pools.
- **What-if branches.** Save up to four alternative drafts (for example "Pinch Bot" and "Dive Comp") and switch between them instantly.
- **Stage sheet.** `#/sheet` renders an A4 landscape coach clipboard on light paper: series lockouts by game, pinch-ban targets, role pool depletion, and the macro gameplan.
- **Series JSON.** Copy, download or import the whole series. Imports are replayed through the rules engine, so a file with an illegal Fearless state is rejected.

The 71 champions ship with hand-authored coaching metadata and monogram emblems. The app needs no network, no images and no backend.

## Data disclaimer

All three preset series are **curated synthetic scrim scenarios**. Opponent team
names, player handles, comfort pools, win rates, ban tendencies and macro
tendencies are fictional. Cloud9 player slots are labelled by role only. None of
it is GRID or official match data. Scoring formulas are documented in
[`docs_dev/METHODOLOGY.md`](docs_dev/METHODOLOGY.md).

| Preset | State |
|---|---|
| Cloud9 Blue vs Apex Legion (Bo5) | Game 3 live, series 1–1, 20 champions locked, Phase-1 bans done, C9 on the clock at BP1 |
| Cloud9 Red vs Vanguard Five (Bo3) | Game 2 counter-pick prep after a G1 loss |
| Clean Slate Bo5 Scrim Sandbox | Empty board |

For demos and visual checks, open the app with **`?demo=mid`** (for example `http://localhost:5173/?demo=mid`). It loads the Apex Bo5 with Game 3 auto-played by the #1 recommendation through BP1, RP1, RP2, BP2, BP3, RP3, RB4, BB4, RB5, BB5 and RP4: all 10 bans and 7 picks are in, and C9 is on the clock at BP4. The result is deterministic, and changes made in demo mode are never written to saved state.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `/` or `⌘K` / `Ctrl+K` | Focus champion search |
| `1`–`5` / `0` | Filter Top / Jgl / Mid / Bot / Sup / all |
| `← →` `↑ ↓` | Move the highlighted champion |
| `Enter` | Lock the highlighted champion into the active slot |
| `N` | Step: lock Draftbook's #1 recommendation |
| `Z` | Undo one draft step |
| `Esc` | Clear search and cancel a pending role swap |

## Architecture

```
src/
  engine/types.ts      Plain serialisable domain types
  engine/draft.ts      Pure draft engine: sequence, Fearless locks, undo, swaps, branches, JSON
  engine/macro.ts      Pure evaluator: damage, spikes, radar, cohesion, pools, pinch, recommendations, Step/Play out
  engine/draft.test.ts Vitest suite (37 tests)
  data/champions.ts    71 champions + synergy/counter pairs
  data/presets.ts      Synthetic team profiles and series presets
  state.ts             React state + localStorage persistence, ?demo=mid
  components/          Side columns, series bar, champion pool, workbench, charts, stage sheet
  styles/              Broadcast desk CSS + print sheet CSS
```

Every engine function takes a `Series` and returns a new one. The UI never
changes draft state directly, so whatever the tests cover is exactly what the
desk runs.

## Run, test, build

Requires Node 20+.

```bash
npm install
npm run dev          # local dev server
npm run typecheck    # tsc --noEmit, strict
npm test             # vitest (37 tests)
npm run build        # typecheck + production build to dist/
npm run build:pages  # GitHub Pages bundle to docs/ (relative base, .nojekyll)
```

The desk is designed for 1280×800 and larger, and fits without scrolling at 1280×800. That was checked in headless Chrome across the default board, `?demo=mid`, the Scout and Branches & Plan tabs, the JSON modal and the stage sheet, with no console errors. `npm audit` reports 0 vulnerabilities.

Stack: Vite 6, React 19, TypeScript (strict), lucide-react, Vitest 4. Fonts (Barlow Condensed, DM Sans, JetBrains Mono) are bundled through Fontsource, so the app works offline.

## License

MIT. See [LICENSE](LICENSE).
