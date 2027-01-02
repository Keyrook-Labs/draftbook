# DRAFTBOOK v3.14.0

> **Live Demo (0 login):** **[https://keyrook-labs.github.io/draftbook/](https://keyrook-labs.github.io/draftbook/)** · **Mid-Draft Preview:** [`?demo=mid`](https://keyrook-labs.github.io/draftbook/?demo=mid) · **Proof:** [`#/proof`](https://keyrook-labs.github.io/draftbook/#/proof) · **Stage Sheet:** [`#/sheet`](https://keyrook-labs.github.io/draftbook/#/sheet) · **30s Judge Fast-Path:** [`JUDGE.md`](JUDGE.md) · **JetBrains AI Story:** [`AI_SHOWCASE.md`](AI_SHOWCASE.md)

**Fearless Draft & Macro Prep Workbench for League of Legends coaching staffs (8 JetBrains Junie MCP tools · 340/340 Vitest checks with local GRID data).**
Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026, Category 2 (LoL): Macro Scouting & Fearless Draft Management.

## Visual Showcase

| Hard Fearless Bo5 Desk (`1280×800` Zero-Scroll) | Pick-by-Pick Edge Swing Trajectory (`TP RP2 Aurora -8.1`) |
| :---: | :---: |
| ![Mid-draft desk at 1280×800 with G4 Pool-Cost Delta, Shannon Pool Entropy and Season 2026 radar](docs_dev/screenshot-board.png) | ![Branches & Plan at exact 1280x800 with Pick-by-Pick Edge Swing Trajectory SVG and Turning Point](docs_dev/screenshot-plan-v311.png) |
| Pairs Today's Edge with G4 Pool-Cost Delta & Shannon Pool Entropy (`H`), Counter-Draft strip, and Season 2026 objective radar. | Replays every pick through `draftEdgeTrajectory()`, pinpointing the exact Draft Turning Point (`TP`) with hover tooltips. |

| 2-Ply Counter-Reply Tree + G4/G5 Pool Depth | Hard vs Soft Fearless Tier-1 Cliff Trajectory |
| :---: | :---: |
| ![DRAFTBOOK 2-Ply Counter-Reply SVG branching diagram with G4/G5 comfort depth bars](docs_dev/screenshot-2ply-diagram-v37.png) | ![Tier-1 meta cliff matrix with Hard vs Soft G1-G5 Supply Trajectory SVG sparkline](docs_dev/screenshot-cliff-v39.png) |
| Interactive SVG branching diagram (`Our Lock → Top-2 Replies → Counter-Answer`, `0.74 ms p95`) with 1-click Fork to Branches. | Dual-curve supply depletion chart (`Hard 42→8` vs `Soft 42→21`) + printable 1-page A4 Coach Stage Sheet (`#/sheet`). |

| Silver Scrapes · Game 5 with 40 champions locked | Soft → Hard refused |
|---|---|
| ![Game 5 preset, C9 vs Ironclad at 2–2: 40 champions locked in the pool grid, every role pool on both teams marked CRITICAL, and the coach call to pinch-ban Galio](docs_dev/screenshot-g5.png) | ![A notice reading Cannot switch to Hard Fearless: Orianna played in both G1 and G2, over a Soft Fearless board that has not changed](docs_dev/screenshot-guard.png) |

| Scout · built from a match log | A4 landscape stage sheet |
|---|---|
| ![Scout tab after importing the 12-game CSV: an Import Match Log button in the Pool Survival header, Ironvale Esports pools badged DATA-DRIVEN · 12 games parsed, ban tendencies, macro DNA and ranked pinch-ban targets](docs_dev/screenshot-scout.png) | ![Printable A4 stage sheet with Copy Link, Copy Discord Brief, Export Report (.md) and Print above it: lockouts for Games 1 to 5, the current draft, the four Season 2026 objective windows, pinch bans, the pool survival table and ruled coach notes](docs_dev/screenshot-sheet.png) |

Screenshots are 1280×800 captures of the production build. The board shot uses `?demo=mid` stepped back with `Z` to Cloud9's BP3, the sheet shot is `?demo=mid#/sheet`, the comparison shot is `?demo=mid` after one click on **Save Current + Compare Alternate**, and the cliff shot is `?demo=mid` on **Branches & Plan → Tier-1 Cliff**. The scout shot is the default Game 3 BP1 state after loading the 12-game CSV, and the import shot has the Bo5 JSON loaded. The Silver Scrapes shot is the Game 5 preset on the Scout tab. The refusal shot is Soft Fearless with Apex taking Orianna in Game 2, after a click on **HARD**.

![Import Match Log tab: two one-click samples, the GRID-style Bo5 JSON loaded, and the parsed preview for Tidewater Esports badged DATA-DRIVEN · 5 games parsed, tiers by pick order](docs_dev/screenshot-import.png)

![Architecture](docs_dev/ARCHITECTURE.svg)

## JetBrains Junie MCP

Wave 32 adds ban planning, branch comparisons and a stage brief to the five existing tools. [Junie’s configuration](.junie/mcp/mcp.json) runs `node scripts/draftbook-mcp.mjs` from the repository root. The checked-in ESM bundle needs only Node 20+ and speaks newline-delimited JSON-RPC 2.0 over stdio. The WebStorm run configuration is **DRAFTBOOK MCP Server (Junie)**.

Each request uses the synthetic Apex Bo5 at [G3 BP4](https://keyrook-labs.github.io/draftbook/?demo=mid). The server recalculates from that position independently of the browser’s local state. All arguments are optional.

| Tool | Arguments | Result |
| --- | --- | --- |
| `draftbook_recommend_next` | `limit` 1–8, default 5 | Ranked legal moves, signed reasons and current Blue edge |
| `draftbook_2ply_tree` | `champion` ID or display name, default #1 | Two opponent replies and any allied follow-through or counter-answer in actual slot order |
| `draftbook_fearless_cliff` | None | First role shortfall and G1–G5 Tier-1 supply under Hard and both teams’ Soft locks |
| `draftbook_grid_proof` | None | Aggregate 745-series walk-forward benchmark |
| `draftbook_edge_trajectory` | None | Pick-by-pick Blue edge and the largest swing after both teams have picked |
| `draftbook_ban_sheet` | `limit` 1–8 per phase, default 5. `side` is `blue` or `red`, defaulting to the team on the clock | Ranked denials at each phase’s first available ban, target role, survival tier, remaining Signature/Comfort picks, entropy change, cliff impact and rationale |
| `draftbook_compare_branches` | `champA`, `champB` as IDs or display names, defaulting independently to #1 and #2 | B minus A for edge, AD/AP/True split, Early/Mid/Late spikes and objective leads, plus G4/G5 comfort depth and entropy for both teams |
| `draftbook_stage_brief` | `maxChars` 500–2000, default 1900 | Paste-ready Markdown with the active call, Turning Point, Season 2026 objectives, pinch priority and pool alerts. Includes the full desk brief when it fits. |

**Try the trade-off.** Ask Junie to compare Renekton and Kindred. The immediate Blue edge moves from −4.8 to −2.3, while projected C9 TOP comfort depth entering G4 goes from zero to one. The projection fills later slots with the coach’s #1 move. Display names resolve before legality checks. `Lee Sin` is legal at BP4, while `K'Sante` returns the G2 Fearless lock.

**Read the ban sheet.** G3 bans are closed, so current Blue follows C9 to Red in G4. The Phase 1 and Phase 2 lists use the first C9 ban in each phase on the baseline forecast. Each candidate is a separate what-if. A negative `deltaH` means the opponent loses pool entropy for that draft. Bans expire at game end. Only changes to projected picks can alter the next game’s opening Tier-1 supply.

Rebuild with `npm run build:mcp` after engine or server edits. [The 25 MCP tests](src/mcp/server.test.ts) include subprocess checks against the executable. Across 16 test files, **335 passed offline and 5 were skipped**. With `STL_DATA_DIR` set, **340/340 passed**, including **8/8 GRID license guards**.

## What's new in v3.8.0–v3.12.0

- **Pick-by-Pick Draft Edge Trajectory & Turning Point (`v3.11.0–v3.12.0`).** Replays every locked pick sequentially through `draftEdgeTrajectory()` (normalized against neutral meta baseline on BP1) to render a compact broadcast-grade SVG momentum chart with hover tooltips and the exact **Draft Turning Point** (`TP RP2 Aurora -8.1`) in both **Branches & Plan** (strict `scrollHeight === 800`) and the **Printable 1-Page A4 Stage Sheet**.
- **Hard vs Soft Fearless `G1→G5` Trajectory SVG & Graphic Branch Comparison (`v3.8.0–v3.9.0`).** Dual-curve `H 42→8` vs `S 42→21` Tier-1 depletion sparkline in `Tier-1 Cliff` and stacked AD/AP/True damage bars + bipolar Early/Mid/Late spike shifts + segmented Fearless fallout pips in `Compare branches` — all strictly zero-scroll (`scrollHeight === 800`) at `1280×800`.

![DRAFTBOOK v3.12.0 Branches & Plan at exact 1280×800 showing Edge Swing trajectory and TP RP2 Aurora -8.1](docs_dev/screenshot-plan-v311.png)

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

## What's new in v3.6.0

- **Live G4/G5 Fearless Domino inside the 2-Ply Counter-Reply Tree.** Opening **2-Ply Tree** (`T`) on any Coach card now projects the selected reply line through `projectFearlessDomino()`, surfacing exact newly **CRITICAL** role cliffs (`≤ 1` Tier-1 Signature/Comfort pick left in G4/G5) right inside the modal alongside the **G4 PINCH** chip.
- **Full 2-Ply + Fearless Domino Export Parity (Markdown Report & Discord Brief).** `Export Report (.md)` now includes the structured **2-Ply Counter-Reply & Fearless Domino** table (both ranked replies, signed edge paths, next-game Domino notes, and saved branch burns), while `Copy Discord Brief` appends saved branch Fearless Domino summaries whenever branches are forked while guaranteeing `< 2,000` characters.

![DRAFTBOOK v3.6.0 2-Ply Counter-Reply Tree dialog at exact 1280×800 zero-scroll showing live G4 PINCH and G4 DOMINO role-cliff readout inside the modal, paired with 1-click Fork 2-Ply Line → Branches and Copy Stage Call](docs_dev/screenshot-domino-2ply-v36.png)

## What's new in v3.5.0

- **Fearless Domino.** Saved branches show which Tier-1 Signature and Comfort picks each team loses for the next game and which roles newly drop to one or zero options. Each strip compares the branch with the live draft for that game under Hard Fearless Bo5 rules (`0.089 ms p99`).
- **A4 Stage Sheet.** The top Coach pick now prints with the opponent’s top reply, our counter-answer when one remains, the projected Fearless pinch through G5, and a summary of saved branches.

![DRAFTBOOK v3.5.0 Branches & Plan side-by-side comparison at exact 1280×800 zero-scroll showing live G4 Fearless Domino Strips on both plans alongside Win Now vs. Burn Tomorrow pool costs](docs_dev/screenshot-domino-branches-v35.png)

## New in v3.4.0 · LoL Wave 15

- **1-Click Copy Stage Call & Next-Game Pinch Target Chip inside 2-Ply Tree.** Press `T` or click **2-Ply Tree**, inspect the ranked enemy double-pick reply, and read the **G4/G5 PINCH** chip highlighting the enemy comfort pick stripped by that line. Click **Copy Stage Call** for a compact 3-line headset-ready script (`Lock X -> If Away replies Y+Z -> counter W · Fearless G4 pinch target`) while keeping the main `1280×800` draft desk zero-scroll.

## New in v3.3.0 · LoL Wave 14

- **Interactive 2-Ply Counter-Reply Tree.** Click **2-Ply Tree** on any ranked home pick, or press `T` on the highlighted recommendation. The fixed dialog shows the two highest-ranked enemy lines, lane roles, counter-threats and signed draft-edge swings. It re-ranks the second slot of a double pick and follows the real draft order to our next pick when one remains. The selected line shows its added Signature/Comfort locks and pool entropy for Game 4 and Game 5 where applicable.
- **Fork 2-Ply Line → Branches.** Select a reply and fork it to save the exact forecast as a named branch in the active game. Fork the other reply to see both lines in **Branches & Plan** and compare edge now against what each line burns for later games. The live draft stays on the board.
- **JetBrains workflow case study.** Prompts, caught bugs, decisions and the repeatable WebStorm verification loop are in [AI_SHOWCASE.md](AI_SHOWCASE.md).

Try the default Apex Game 3 preset at BP1 for a double reply and our BP2 counter-answer. In `?demo=mid`, the projected RP5 reply closes Game 3, so the tree shows the final edge and the G4/G5 cost.

## New in v3.2.0

- **2-Ply Opponent Counter-Reply Lookahead.** On your pick turn, Coach cards #1–#3 show likely replies, the counter-threat, an earlier shield ban to prepare, and the composite edge from your side before and after the reply. Hover a card for slot labels and the assumed allied follow-up when you have two picks in a row. The same pick-and-ban scorer re-ranks after each simulated lock, so a double-pick reply accounts for its first pick.
- **Proof · 745-Series Backtest.** Open **Proof** beside **Discord Brief**, or load [`#/proof`](https://keyrook-labs.github.io/draftbook/#/proof) or [`?proof=1`](https://keyrook-labs.github.io/draftbook/?proof=1). The modal shows top-five pick accuracy, Hard Fearless lock lift, and off-comfort rates by survival tier. The hosted desk ships with synthetic rosters. The official GRID data stays local when reproducing the aggregate benchmark.

![DRAFTBOOK v3.2.0 Proof modal at 1280×800: walk-forward validation across 745 real GRID pro series and 16,430 picks (65.8% EB Hit@5, +16.8 pp Hard Fearless lock lift, 86.6% CRITICAL off-comfort rate) with reproducible CLI command](docs_dev/screenshot-proof.png)

## New in v3.1

- **Real GRID LoL Walk-Forward Backtest & Opt-In Team Exporter (`STL_DATA_DIR`).** Two zero-dependency Node ESM CLI scripts (`scripts/grid-lol-backtest.mjs`, `scripts/export-grid-team.mjs`) evaluate DRAFTBOOK's Empirical-Bayes comfort model and 4-tier Fearless pinch-ban survival scale chronologically across all **745 real GRID LoL series** (`1,740` games, `45` teams, `79` Bo5 series reaching Games 4–5, `53` Cloud9 Kia series) and export any pro team locally to gitignored `.cache/` for one-click loading in **Import Match Log**. Zero raw GRID files or real pro handles are committed or bundled in `docs/` (enforced by `src/grid-license.test.ts`).
- **Intertemporal "Win Now vs Burn Tomorrow" Pool-Cost Delta & Shannon Pool Entropy (`src/engine/poolCost.ts`).** Every Draft Coach card (`#1`–`#5`) now separates immediate game score (`NOW`) from next-game Fearless pool cost (`G4 COST: −1 C9 TOP · DENIES APX TOP`) and normalized role-pool Shannon entropy (`H 23→18`), while **Branches & Plan** headlines the exact trade-off (`Trade-off: B wins now, A keeps more for G4` + `ΔH`) with zero vertical scroll at `1280×800`.
- **Judge Fast-Path & JetBrains AI Showcase.** Added [`JUDGE.md`](JUDGE.md) (30-second verification path) and [`AI_SHOWCASE.md`](AI_SHOWCASE.md) documenting the JetBrains WebStorm / `.idea` / `.junie` verification workflow.

### Measured GRID LoL Corpus Benchmark (745 Real Pro Series)

Reproducible locally against your clone of `cloud9esports/stl-hackathon-2026-grid-starter` with `STL_DATA_DIR=../stl-hackathon-2026-grid-starter npm run grid:backtest` (aggregate statistics only; `src/grid-scripts.test.ts` cross-checks every figure below against the live script output):

- **Corpus:** 745 series · 1,740 games (1,738 complete 5v5 drafts) · 45 teams (`2025-01-15 → 2026-10-12`) · **0 of 570 multi-game series repeat a champion** (Hard Fearless).
- **Walk-forward next-series comfort picks** (`16,430` scored picks across `1,402` team-series, each team with ≥ 2 prior series; champions already locked in the series removed):

| Model | Hit@3 (95% CI) | Hit@5 (95% CI) | G3–G5 Hit@5 |
| --- | --- | --- | --- |
| **EB: team history + league patch meta** | **47.9% (47.1–48.6)** | **65.8% (65.1–66.5)** | **62.7%** |
| Team history only | 40.7% (40.0–41.5) | 56.3% (55.5–57.1) | 55.0% |
| League patch meta only | 46.3% (45.6–47.1) | 64.7% (63.9–65.4) | 60.8% |
| Chance (random from role pool) | 8.5% | 14.1% | 15.4% |

- **Paired bootstrap lift at Hit@5:** `+9.5 pts` vs team history (`[+8.7, +10.3]`) · `+1.1 pts` vs league patch meta (`[+0.5, +1.7]`). Tracking Hard Fearless locks from Game 2 on lifts EB Hit@5 from **48.0% → 64.8%** (`+16.8 pts`).
- **Empirical validation of DRAFTBOOK's 4-tier Fearless pinch-ban survival scale** (Game 2+, rate of picks forced outside a player's pre-series top-5 comfort pool):
  - `SAFE (4–5 left)`: **39.9%** (`38.3–41.5%`, `n = 3,653`)
  - `WATCH (3 left)`: **52.3%** (`50.7–54.0%`, `n = 3,476`)
  - `PINCH RISK (2 left)`: **63.1%** (`60.6–65.4%`, `n = 1,527`)
  - `CRITICAL (0–1 left)`: **86.6%** (`84.1–88.9%`, `n = 764`)
- **Cloud9 Kia aggregate Fearless record (LCS / LTA, local GRID corpus):** **38–15** series · **90–52** games (`63.4%`, CI `55.2–70.9%`) · Blue side **50/69** (`72.5%`) vs Red side **40/73** (`54.8%`) · Games 1–2 `66.3%` vs Games 3–5 `56.8%` · Bo5 pool breadth `19.7` champions/series (`85` distinct) · comfort attrition rises monotonically from `33%` off top-5 in Game 1 to `70%` off top-5 in Game 5 · next-series EB Hit@5 **64.2% (60.6–67.7)** on `685` picks.

## New in v3.0

- **Match logs drive the coach.** **Import Match Log** sits on the Scout tab and in the `JSON` dialog. Two one-click synthetic pro-scrim logs load there: a 12-game split CSV (Ironvale Esports, grubs-first) and a GRID-style Hard Fearless Bo5 JSON (Tidewater Esports, drake-first). Loading either one recomputes comfort pools, Phase-1 ban rates, macro DNA, pool survival, pinch-ban scores and the Draft Coach.
- **`DATA-DRIVEN · N games parsed`.** The Scout tab and the stage sheet badge a parsed opponent. When the log declares itself synthetic, as both samples do, the stage sheet footer, report and Discord brief say so.
- **Pool tiers that understand Fearless.** No champion repeats within a Fearless series, so games played cannot rank a one-series log. A GRID-style log marked `fearless: true` is tiered by pick order instead: Games 1–2 Signature, 3–4 Comfort, 5 Pocket.
- **Season 2026 timing.** Turret plates have been permanent since [Patch 26.1](https://www.leagueoflegends.com/en-us/news/game-updates/patch-26-1-notes/), so no note times a fight around them falling. Early / Mid / Late are labelled as game-state windows.
- **Complete license bundle.** [`THIRD_PARTY_LICENSES.txt`](THIRD_PARTY_LICENSES.txt) ships with the site: the OFL font licenses plus the React, lucide-react and Vite notices. A spec checks them against `node_modules/`.

## New in v2.9

- **Season 2026 macro clock.** The objective radar, stage sheet and coaching report call Voidgrubs at 8:00 (set up at 7:45), two Drakes going into the 15:00 Rift Herald, Baron from 20:00 and the 1-3-1 side lanes.
- **Bo3 never cuts Games 4 and 5.** Switching a Bo5 to Bo3 is refused while Game 4 or 5 holds a ban, a pick or a result, with the games named. All five games stay as they were.
- **Undo keeps your flex calls.** Move Gragas to Jungle, draft Lee Sin, press `Z`: Lee Sin comes off and Gragas stays in the jungle.
- **The whole score on the #1 call.** The coach's top card lists every signed reason, wrapped, and they add up to the number beside it. #2–#5 show their leading reason.

## New in v2.8

- **Counter-draft alert.** While an opponent pick can still go to two or more lanes, the Draft Coach shows a dashed `COUNTER-DRAFT` strip. On `?demo=mid` it reads `APX flexing Maokai (TOP/SUP), Aurora (TOP/MID), Ashe (BOT/SUP) · safe blind: Renekton (TOP)`. While you still have a pick, it names a champion you can lock that none of their picks counters: a **neutralizer** that counters one of the flex picks, or a **safe blind** they have no counter left for. Before Ban Phase 2 it also says to delay your blind lane counter. It clears once every lane can be read, or the game has a result.
- **Stage hotkeys.** `1`–`5` lock the coach's ranked calls, which now carry keycaps, and `/` jumps to champion search. Neither fires while you type in a field, while Import / Export is open, or with `Ctrl`, `⌘` or `Alt` held, and a held key locks only once. The role filter moved to `Shift`+`1`–`5`.
- **Sim to G5.** **Branches & Plan → Tier-1 Cliff → Sim to G5** drafts every unfinished game with the coach's #1 picks and bans, through the same rules as a manual lock. On `?demo=mid` the locks run `20 → 30 → 40 → 50`, and the view names the pools with no Signature or Comfort pick going into Game 5 (Cloud9's Top). It is a read-only preview: it is never saved, shared or exported, and `Z` or **Undo Sim** takes it back in one step.

## What it does

- **Tournament draft engine.** The exact 20-step pro order (`BB1 RB1 BB2 RB2 BB3 RB3 → BP1 RP1 RP2 BP2 BP3 RP3 → RB4 BB4 RB5 BB5 → RP4 BP4 BP5 RP5`), with undo, Blue/Red side swap, flex role swap (drag a pick onto another role, or click the ⇅ buttons), and Bo3/Bo5 game tabs. A pick that needs a lane held by a flex teammate moves that teammate over, and undo puts it back where it was, including a lane you chose by hand. Switching to Bo3 is refused while Game 4 or 5 holds a draft or a result.
- **Fearless modes.** Hard (both teams locked), Soft (own picks locked), and Standard. Locked champions carry a gold `LOCKED G1` / `LOCKED G2` badge and cannot be drafted. A switch that a drafted game would break is refused with the conflicting champions and games. So is redrafting an earlier game with a champion a later one uses (the tile reads `IN G3`).
- **The coach's #1 is already highlighted.** Each new slot highlights the top recommendation and previews it in the side column (on a ban turn, in the ban slot), so `Enter` locks it. If you move the highlight, your choice stays until the board changes.
- **Flex reads.** `FLEX · TOP/MID` marks a pick whose lane the other team cannot read yet. Champions with one listed role are never marked, and a role you drag a champion to outside its list is taken at your word.
- **Pool survival.** A strip at the top of the Scout tab counts the Signature and Comfort champions each player on both teams keeps for the next game: `SAFE` (4+), `WATCH` (3), `PINCH RISK` (2), `CRITICAL` (1 or none). It names the pinch ban to make and flags your own thinnest role.
- **Lock provenance.** Hovering or focusing a locked champion shows where the lock came from, e.g. `Locked · Game 1 · Blue Side (Cloud9) · Hard Fearless`, with the draft slot, role and player.
- **Stage turn clock.** A 30-second pro turn clock sits under the draft timeline with Start, Pause and Reset. It is paused at `0:30` until you start it. While it runs, every new pick or ban restarts it at 30 seconds. Under 10 seconds it turns amber, and at zero it shows `TIME` in crimson.
- **Copy Discord Brief.** The **Discord Brief** button (**Copy Discord Brief** on the stage sheet) copies a Markdown series brief for the staff Discord: Fearless mode and locked count (`X/71`), current game, both sides' picks and bans, the two thinnest opponent pools to pinch-ban, an AD / AP / True damage split and each side's power-spike window. It stays within one 2,000-character message and defuses `@` mentions from imported names.
- **Fearless pool watch.** A per-role pip strip for both teams shows open, locked and used comfort picks plus the remaining Tier-1 count. An alert fires when a role is down to two picks, with Pocket picks counted apart, e.g. *"Red Bot pool down to 1 sig/comfort (+1 pocket) — pinch ban on B4/B5 forces off-meta"*.
- **Draft coach.** Ranks the top five picks or bans for the slot on the clock. Every point is explained (`+14 Tier-1 meta pick`, `+18.7 Denies Kairo comfort (BOT)`, `+10 Fixes AP damage gap`, `+5 Flex hides TOP/MID until Phase 2`, `−6 Burns scarce G4 MID comfort`). The #1 card shows all of them, and #2–#5 their leading one (hover for the rest). Click a recommendation, or press `1`–`5`, to lock it in.
- **Step / Play out.** Two buttons in the series bar play the draft forward with Draftbook's own #1 recommendation: **Step** (or `N`) locks one slot, **Play out G3** finishes the active game in one click. Both run through the same rules engine as a manual lock, so Fearless is enforced at every slot, and `Z` undoes one action at a time.
- **Counter-draft call.** While the opponent hides a lane, the coach says which of their picks you cannot read yet, when to commit your lane counter, and which champion to lock meanwhile.
- **Comp evaluator.** Damage split with full-AD/full-AP flags, Early/Mid/Late power-spike curve, an objective radar on the Season 2026 clock (Voidgrubs 8:00 with a 7:45 setup, 2-Drake into the 15:00 Rift Herald, Baron siege 20:00+, side-lane 1-3-1), cohesion checks and a composite draft edge.
- **Scout dossier.** Opponent comfort pools by tier, Phase-1 ban tendencies by side, first-objective macro DNA, and pinch-ban targets that re-rank as Fearless narrows the pools.
- **What-if branches.** Save up to four alternative drafts (for example "Pinch Bot" and "Dive Comp") and switch between them instantly. A load is checked against the rest of the series first.
- **Side-by-side branch comparison.** Once two branches exist, Branches & Plan shows them as A and B: the draft-edge delta (`Blue −4.5 vs −3.3 → +1.2`), picks by role with differences highlighted, the AD / AP / True split, the power-spike window shift, and the Fearless fallout: which champions each line alone burns for later games, and which role pools drop under two comfort picks. With fewer than two branches, **Save Current + Compare Alternate** builds the pair in one click: the current draft played out with the coach's #1 picks, against the one plan you saved, or against a line where your side takes its next-best option at every remaining pick.
- **Guided coach tabs.** The three coach-deck tabs are numbered 1 to 3 (read the coach, check the scout, compare two plans) and tick off as you go, per game.
- **Tier-1 meta cliff.** **Branches & Plan → Tier-1 Cliff** shows how many Tier-1 champions stay unlocked per role going into each game, from Game 1 to Game 5: Hard Fearless beside Soft Fearless for each team. A role is flagged `CLIFF G4` or `CLIFF G5` in the first game where fewer are left than the game's picks for it. On `?demo=mid`, Support is first under Hard Fearless: one Tier-1 left for two picks in Game 4.
- **Sim to G5.** **Tier-1 Cliff → Sim to G5** (`Sim to G3` in a Bo3) plays the rest of the series out as a read-only preview, with the locks after each game and the pools that run dry.
- **Share the board as a link.** `Copy Link` in the top bar puts a `?s=` URL on the clipboard. Whoever opens it gets the same series: Fearless mode, format, every game's picks, bans and roles, the active game, results, branches, imported scouting pools and the gameplan notes. The `Copy Link` on the stage sheet makes a `#/sheet?s=` URL that opens straight on the A4 page. A link stays under 2,000 characters, so it fits in one Discord message; the `?demo=mid` board on the live demo makes a 382-character link.
  - Every link is replayed through the Fearless rules. A damaged, edited or illegal one is refused with a notice that says why, and your own board is shown instead.
  - A board opened from a link is **not saved** over your own prep. Click **Save** in the header (twice if you already have a saved series) to keep it.
- **Stage sheet.** `#/sheet` renders an A4 landscape coach clipboard on light paper: cumulative lockouts for every game in the series, the current draft, damage and power spikes, each comp's score for the four objective windows, pinch bans, opponent macro DNA, the pool survival table, and the gameplan above ruled lines. It also has **Copy Link**, **Copy Discord Brief** and **Export Report (.md)**.
- **Coaching report.** **Export Report (.md)** downloads the whole series as one Markdown file for the staff (also in the `JSON` dialog), including both comps' scores for the objective windows.
- **Match-log importer.** **Import Match Log** (Scout tab, or the second tab of the `JSON` dialog) parses a compact Pro CSV (`game_id,side,opponent,picks,bans,first_grubs,first_drake,herald_tower,lane_swap,win`) or GRID-style series JSON into an opponent scouting profile: Signature/Comfort/Pocket pools per player, Phase-1 ban rates by side, and first Voidgrubs / first drake / Herald-to-tower / lane-swap rates. **Load 12-Game Split Scrim CSV** and **Load GRID-Style Bo5 Series JSON** fill in the two synthetic logs, with a live preview. **Load as opponent scouting profile** swaps the opponent in without touching the draft. Malformed rows are rejected with a line number.
- **Tactical callout.** Hovering or focusing an open champion shows a floating card: archetype and Early/Mid/Late spikes, the lanes it would hide (**Flex bluff**, Pick Phase 1), synergy with your current picks, matchups into drafted enemies (`+ Punishes Smolder weak early lane`, `− Blind risk: Karma & Nami still open`), and the Fearless cost for the rest of the series (`Leaves 5 Support Engage picks for G4–G5`, `Denies Halberd's last Signature SUP for the series`). The card is fixed-position and clamped to the viewport, so the layout never moves.
- **Series attrition.** The Branches & Plan tab shows cumulative lockout across the series (`10 → 20 → 27 live → 37 → 47` in `?demo=mid`), each role's surviving pool for both teams, and the role that runs dry first (`APX SUP runs dry first: 2 pool picks left`).
- **Series JSON.** Copy, download or import the whole series. Imports are replayed through the rules engine, so a file with an illegal Fearless state is rejected.

The 71 champions ship with hand-authored coaching metadata and monogram emblems. The app needs no network, no images and no backend.

## Data disclaimer

All four preset series, and both importer samples (fictional teams "Ironvale Esports" and "Tidewater Esports"), are **curated synthetic scrim scenarios**. Opponent team
names, player handles, comfort pools, win rates, ban tendencies and macro
tendencies are fictional. Cloud9 player slots are labelled by role only. None of
it is GRID or official match data. Scoring formulas are documented in
[`docs_dev/METHODOLOGY.md`](docs_dev/METHODOLOGY.md).

| Preset | State |
|---|---|
| Cloud9 Blue vs Apex Legion (Bo5) | Game 3 live, series 1–1, 20 champions locked, Phase-1 bans done, C9 on the clock at BP1 |
| Cloud9 Red vs Vanguard Five (Bo3) | Game 2 counter-pick prep after a G1 loss |
| Clean Slate Bo5 Scrim Sandbox | Empty board |
| C9 vs Ironclad — Bo5 G5 Decider | Silver Scrapes: series 2–2, 40 champions locked, Game 5 Phase-1 bans done, C9 on the clock at BP1 |

For demos and visual checks, open the app with **`?demo=mid`** (for example `http://localhost:5173/?demo=mid`). It loads the Apex Bo5 with Game 3 auto-played by the #1 recommendation through BP1, RP1, RP2, BP2, BP3, RP3, RB4, BB4, RB5, BB5 and RP4: all 10 bans and 7 picks are in, and C9 is on the clock at BP4. The result is deterministic, and changes made in demo mode are never written to saved state.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `1`–`5` | Lock the coach's call #1–#5 into the active slot (number row or numpad) |
| `/` or `⌘K` / `Ctrl+K` | Focus champion search |
| `Shift`+`1`–`5` / `0` | Filter Top / Jgl / Mid / Bot / Sup / all |
| `← →` `↑ ↓` | Move the highlighted champion |
| `Enter` | Lock the highlighted champion (the coach's #1 unless you moved it) into the active slot. A focused button, tab or dropdown keeps its own `Enter` |
| `T` | Open the 2-Ply Tree for the highlighted or focused Draft Coach pick |
| `N` | Step: lock Draftbook's #1 recommendation |
| `Z` | Undo one draft step, or a whole simulation |
| `Esc` | Close the 2-Ply Tree or clear search and pending role swaps on the desk |

`1`–`5`, `/`, `Shift`+`1`–`5` and `0` are ignored while you type in a field or while Import / Export is open. `Tab` moves focus between controls. Mouse clicks do not leave focus on a button, so `Enter` after a click still locks the highlighted champion.

## Architecture

```
src/
  engine/types.ts      Plain serialisable domain types
  engine/draft.ts      Pure draft engine: sequence, Fearless locks, conflicts and provenance, undo, swaps, branches, JSON
  engine/flex.ts       Which lanes each pick can still play, flex seating, the +5 concealment and the counter-draft call
  engine/macro.ts      Pure evaluator: damage, spikes, radar, cohesion, pools, pinch, recommendations, Step/Play out,
                       tactical callout, series attrition
  engine/importer.ts   Pro CSV + GRID-style JSON → opponent scouting profile
  engine/branchDiff.ts Side-by-side branch comparator and the one-click alternate line
  engine/lookahead.ts  Bounded 2-ply reply tree and branch forks
  engine/brief.ts      Discord Markdown series brief
  engine/seriesReport.ts  Markdown coaching report for the series and its file name
  engine/turnClock.ts  30-second turn clock (time is passed in, so it is deterministic)
  engine/highlight.ts  Which champion is highlighted, and so what Enter locks
  engine/poolSurvival.ts  Next-game pool survival for both teams and the stage sheet's ban list
  engine/poolCost.ts   Intertemporal "Win Now vs Burn Tomorrow" G4/G5 pool-cost delta & Shannon pool entropy
  engine/shareLink.ts  ?s= permalink codec: binary, base64url, CRC-32, replay-validated
  engine/cliff.ts      Tier-1 meta cliff across the series, Hard against Soft Fearless
  engine/seriesSim.ts  Sim to G5: every unfinished game drafted with the coach's #1, and its one-step undo
  engine/hotkeys.ts    What 1–5, / and Shift+1–5 do, given focus and modifiers
  engine/draft.test.ts Vitest engine suite (198 tests)
  mcp/                 Junie stdio server, coaching adapters and 25 tests
  grid-license.test.ts Eight GRID license checks across source and build outputs
  grid-scripts.test.ts Backtest & exporter verification + live corpus benchmark cross-check (19 tests)
  data/champions.ts    71 champions + synergy/counter pairs
  data/presets.ts      Synthetic team profiles and series presets
  state.ts             React state + localStorage persistence, ?demo=mid, opening ?s= links
  components/          Side columns, series bar, champion pool, workbench, branch comparator, cliff matrix,
                       match-log dialog and DATA-DRIVEN badge, share and report buttons, the download
                       helper, link and conflict notices, charts, stage sheet
  components/sheet.test.ts  Server render of the stage sheet (7 tests)
  components/export.test.ts Report download and both Export buttons (3 tests)
  components/coach.test.ts  Server render of the Draft Coach cards & pool-cost badges (11 tests)
  components/scout.test.ts  Scout tab and stage sheet before and after a match-log import (6 tests)
  licenses.test.ts     The shipped license bundle against node_modules/ (3 tests)
  styles/              Broadcast desk CSS + print sheet CSS
scripts/
  draftbook-mcp.mjs     Standalone Junie MCP server built from src/mcp/server.ts
  grid-lol-backtest.mjs  Opt-in local GRID LoL chronological walk-forward backtest (reads $STL_DATA_DIR/meta/)
  export-grid-team.mjs   Opt-in local GRID team profile exporter to gitignored .cache/ for Import Match Log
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
npm run build:mcp    # rebuild the Node stdio bundle with esbuild
npm test             # Vitest, 335 offline or 340 with STL_DATA_DIR
npm run build        # typecheck + production build to dist/
npm run build:pages  # GitHub Pages bundle to docs/ (relative base, .nojekyll)

# Optional local GRID LoL mode (data stays strictly outside this repository)
STL_DATA_DIR=../stl-hackathon-2026-grid-starter npm run grid:backtest
STL_DATA_DIR=../stl-hackathon-2026-grid-starter npm run grid:export -- --team "Cloud9 Kia"
```

The desk is designed for 1280×800 and larger, and fits without scrolling at 1280×800. Headless Chrome QA at 1280×800 verifies zero vertical scroll, visible Riot non-endorsement notice, both one-click logs and local GRID team export loading, the pool-cost badges and branch comparator trade-off strip, and single-page A4 stage sheet print layout with zero console or network errors. `npm audit --omit=dev` reports 0 vulnerabilities.

Stack: Vite 6, React 19, TypeScript (strict), lucide-react, Vitest 4. Fonts (Barlow Condensed, DM Sans, JetBrains Mono) are bundled through Fontsource, so the app works offline.

## JetBrains setup

WebStorm / IntelliJ run configurations (Dev Server, Run Tests, Build Pages, DRAFTBOOK MCP Server) are in `.idea/runConfigurations/`, and Junie project guidelines are in `.junie/guidelines.md`. See [`AI_SHOWCASE.md`](AI_SHOWCASE.md) and [`docs_dev/JETBRAINS_AI_WORKFLOW.md`](docs_dev/JETBRAINS_AI_WORKFLOW.md).

## License

MIT. See [LICENSE](LICENSE). Notices for the bundled fonts and libraries are in [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt), which the site also serves.
