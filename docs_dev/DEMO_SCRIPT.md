# DRAFTBOOK demo script (target 2:50)

Written for v3.0.0 (199 Vitest tests passing).

Record at 1280×800 or larger. Start from a fresh browser profile so the app
opens on the default preset: **C9 Blue vs Apex Legion, Bo5, Game 3 live**, with
C9 on the clock at BP1. The match-log segment at 0:08 swaps the opponent and
ends by choosing that preset again, so the rest of the script runs on the default
board. At 1:22, open **`?demo=mid`** in the same window: the same Game 3 after
RP4 (10 bans, 7 picks, C9 on the clock at BP4). Demo mode is never saved, so
every take starts from the same state. Have a private window ready for the share
link at 1:50.

| Time | On screen | Voice-over |
|---|---|---|
| 0:00–0:08 | Full desk, no interaction | "Fearless Draft locks every champion already picked in a series. By Game 3, twenty are gone. DRAFTBOOK is built for that." |
| 0:08–0:32 | **Match log to coach call:** open **Scout**, click **Import Match Log**, then **Load GRID-Style Bo5 Series JSON**. Let the preview show `DATA-DRIVEN · 5 games parsed`, then click **Load as opponent scouting profile**. Point at the badge, Kelpie's pool and the Jhin pinch ban. Click **Stage sheet** to show the badge on the printed page, then **Back to Stage**, and choose **C9 Blue vs Apex Legion** in the preset selector | "Scouting starts from games. Load an opponent's Fearless Bo5 and every pool, ban rate and pinch ban is recomputed. Their bot laner is down to two picks for Game 4, so ban Jhin. The stage sheet says the numbers came from that log." |
| 0:32–0:40 | **Lock provenance:** hover the gold `G1` tile for Orianna, then any `G2` tile | "Every lock says where it came from: Game 1, Blue side, Cloud9, picked at BP1 by our mid." |
| 0:40–0:46 | Point at Apex's Fearless pool watch and the gold alert on the coach deck | "Apex's bot laner is down to one comfort pick, Aphelios, plus a pocket Zeri. A Phase-2 ban there pushes them off-meta." |
| 0:46–0:55 | **Turn clock and hotkeys:** click **Start**. On the Draft Coach tab, read the #1 call's reasons and press `1`. The clock jumps back to `0:30` and keeps counting for RP1 | "Every point in the coach's ranking has a reason. Press one: the top call locks and the stage clock restarts. No black box and no LLM." |
| 0:55–1:15 | **Flex bluff and counter-draft:** press `N` three times, so C9 is on the clock at BP3. Point at Apex's flex pills, the `COUNTER-DRAFT` strip, then `FLEX · TOP/JGL` on Gragas and the coach's `+5 Flex hides MID/BOT until Phase 2`. Click **Lee Sin** and Gragas's pill goes. Press `Z` and it comes back | "Apex has two picks we cannot read yet, so the coach says hold our lane counter until Phase 2 and offers a safe blind. We bluff too: a pick that keeps two lanes open scores extra. Gragas can still go top or jungle. Take a jungler, and Gragas locks top." |
| 1:15–1:22 | **Keyboard:** press `/`, type `aph`, `Enter`, `Esc`; press `Z`; click **Play out G3** | "Slash to search, Enter to lock, Z to undo. Play out finishes the game through the same Fearless rules." |
| 1:22–1:38 | **Branch comparison:** open `?demo=mid`, click **Branches & Plan**, then **Save Current + Compare Alternate**. Point at the edge, the highlighted picks and the Fearless fallout | "Before locking BP4 and BP5, compare two plans in one click: Renekton and Syndra against Kindred and Viktor. For Blue, the draft edge moves from minus 4.5 to minus 3.3, and plan B leaves our top laner two comfort picks instead of one." |
| 1:38–1:50 | **Sim to G5:** click **Tier-1 Cliff**, then **Sim to G5**. Point at the lock trail, the gold `G3`–`G5` column headers and the note under the matrix. Press `Z` | "Now run the series out. Twenty locks become thirty, forty, fifty, and our top laner reaches Game 5 with no comfort pick. It is only a preview: one key takes it back." |
| 1:50–2:00 | **Share link:** click **Copy Link**, paste into the private window. The same board and both saved branches appear | "One click copies a link that fits in a Discord message. An analyst opens the same Bo5, branches and notes included, replayed through the rules." |
| 2:00–2:10 | **Legality guard:** back in the first window, click **SOFT**, click the **Kai'Sa** tile, then **HARD**. Point at the notice. Then press `Esc`, `Z` and click **HARD** | "Under Soft Fearless, Cloud9 can take Kai'Sa, which Apex played in Game 1. Switch to Hard now and the desk refuses, naming the champion and both games." |
| 2:10–2:32 | **Silver Scrapes:** choose **C9 vs Ironclad — Bo5 G5 Decider** in the preset selector. Open the **Scout** tab, then **Branches & Plan → Tier-1 Cliff** | "Now the worst case: Game 5 at two-all. Forty champions are locked. Every pool on both teams is down to one pick or none. Galio is the only Tier-1 left, so the coach puts him first. Bot ran out of Tier-1s back in Game 3. Under Soft Fearless, no role would have." |
| 2:32–2:37 | Click **Discord Brief** and paste into a text editor | "Or copy a written brief for the staff channel: forty of seventy-one locked." |
| 2:37–2:50 | Click **Stage sheet**, then **Export Report (.md)** and open the file. Finish on **Print A4 Sheet** | "The whole series leaves the room as a report for the staff, and one page for the coach to carry on stage, all forty locks on it. Thanks for watching." |

Closing card: "All teams other than Cloud9, plus every player and stat, are synthetic. MIT licensed."
