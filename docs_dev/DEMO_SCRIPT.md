# DRAFTBOOK demo script (target 2:50)

Written for v2.7.0 (145 Vitest tests passing).

Record at 1280×800 or larger. Start from a fresh browser profile so the app
opens on the default preset: **C9 Blue vs Apex Legion, Bo5, Game 3 live**, with
C9 on the clock at BP1. At 1:05, open **`?demo=mid`** in the same window: the
same Game 3 after RP4 (10 bans, 7 picks, C9 on the clock at BP4). Demo mode is
never saved, so every take starts from the same state. Have a private window
ready for the share link at 1:25.

| Time | On screen | Voice-over |
|---|---|---|
| 0:00–0:10 | Full desk, no interaction | "Fearless Draft locks every champion already picked in a series. By Game 3, twenty are gone. DRAFTBOOK is built for that." |
| 0:10–0:20 | **Lock provenance:** hover the gold `G1` tile for Orianna, then any `G2` tile | "Every lock says where it came from: Game 1, Blue side, Cloud9, picked at BP1 by our mid." |
| 0:20–0:27 | Point at Apex's Fearless pool watch and the gold alert on the coach deck | "Apex's bot laner is down to two comfort picks, Aphelios and Zeri. A Phase-2 ban there pushes them off-meta." |
| 0:27–0:38 | **30-second turn clock:** click **Start**. On the Draft Coach tab, read the #1 pick's reasons and click it. The clock jumps back to `0:30` and keeps counting for RP1 | "The stage clock restarts on every pick and ban. The coach ranks the slot, and every point has a reason. No black box and no LLM." |
| 0:38–0:57 | **Flex bluff:** press `N` three times, so C9 is on the clock at BP3. Point at `FLEX · TOP/JGL` on Gragas, Apex's flex pills, and the coach's `+5 Flex hides MID/BOT until Phase 2`. Click **Lee Sin** and Gragas's pill goes. Press `Z` and it comes back | "Gragas can still go top or jungle, so Apex cannot read that lane. The coach scores it: plus five for a pick that keeps two lanes open. Take a jungler, and Gragas locks top." |
| 0:57–1:05 | **Keyboard:** press `/`, type `aph`, `Enter`, `Esc`; press `Z`; click **Play out G3** | "Slash to search, Enter to lock, Z to undo. Play out finishes the game through the same Fearless rules." |
| 1:05–1:25 | **Branch comparison:** open `?demo=mid`, click **Branches & Plan**, then **Save Current + Compare Alternate**. Point at the edge, the highlighted picks and the Fearless fallout | "Before locking BP4 and BP5, compare two plans in one click: Renekton and Syndra against Kindred and Viktor. For Blue, the draft edge moves from minus 4.5 to minus 3.3, and plan B leaves our top laner two comfort picks instead of one." |
| 1:25–1:37 | **Share link:** click **Copy Link**, paste into the private window. The same board and both saved branches appear | "One click copies a link that fits in a Discord message. An analyst opens the same Bo5, branches and notes included, replayed through the rules." |
| 1:37–1:48 | **Legality guard:** back in the first window, click **SOFT**, click the **Kai'Sa** tile, then **HARD**. Point at the notice. Then press `Esc`, `Z` and click **HARD** | "Under Soft Fearless, Cloud9 can take Kai'Sa, which Apex played in Game 1. Switch to Hard now and the desk refuses, naming the champion and both games." |
| 1:48–2:16 | **Silver Scrapes:** choose **C9 vs Ironclad — Bo5 G5 Decider** in the preset selector. Open the **Scout** tab, then **Branches & Plan → Tier-1 Cliff** | "Now the worst case: Game 5 at two-all. Forty champions are locked. Every pool on both teams is down to one pick or none. Galio is the only Tier-1 left, so the coach puts him first. Bot ran out of Tier-1s back in Game 3. Under Soft Fearless, no role would have." |
| 2:16–2:22 | Click **Discord Brief** and paste into a text editor | "Or copy a written brief for the staff channel: forty of seventy-one locked." |
| 2:22–2:34 | **JSON → Import Match Data → Load sample Pro CSV**, then close the dialog | "The scout dossier can be rebuilt from a pasted match log." |
| 2:34–2:50 | Click **Stage sheet**, then **Export Report (.md)** and open the file. Finish on **Print A4 Sheet** | "The whole series leaves the room as a report for the staff, and one page for the coach to carry on stage, all forty locks on it. Thanks for watching." |

Closing card: "All teams other than Cloud9, plus every player and stat, are synthetic. MIT licensed."
