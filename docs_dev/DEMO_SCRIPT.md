# DRAFTBOOK demo script (target 2:50)

Written for v2.6.0 (126 Vitest tests passing).

Record at 1280×800 or larger. Start from a fresh browser profile so the app
opens on the default preset: **C9 Blue vs Apex Legion, Bo5, Game 3 live**, with
C9 on the clock at BP1. At 1:00, open **`?demo=mid`** in the same window: the
same Game 3 after RP4 (10 bans, 7 picks, C9 on the clock at BP4). Demo mode is
never saved, so every take starts from the same state. Have a private window
ready for the share link at 1:22.

| Time | On screen | Voice-over |
|---|---|---|
| 0:00–0:10 | Full desk, no interaction | "Fearless Draft locks every champion already picked in a series. By Game 3, twenty are gone. DRAFTBOOK is built for that." |
| 0:10–0:22 | **Lock provenance:** hover the gold `G1` tile for Orianna, then any `G2` tile | "Every lock says where it came from: Game 1, Blue side, Cloud9, picked at BP1 by our mid." |
| 0:22–0:30 | Point at Apex's Fearless pool watch and the gold alert on the coach deck | "Apex's bot laner is down to two comfort picks, Aphelios and Zeri. A Phase-2 ban there pushes them off-meta." |
| 0:30–0:46 | **30-second turn clock:** click **Start**. On the Draft Coach tab, read the #1 pick's reasons and click it. The clock jumps back to `0:30` and keeps counting for RP1 | "The stage clock restarts on every pick and ban. The coach ranks the slot, and every point has a reason. No black box and no LLM." |
| 0:46–0:54 | **Keyboard:** press `/`, type `aph`, `Enter`, `Esc`; press `Z` | "Slash to search, Enter to lock, Z to undo." |
| 0:54–1:00 | Click **Play out G3** | "Play out finishes the game through the same Fearless rules." |
| 1:00–1:22 | **Branch comparison:** open `?demo=mid`, click **Branches & Plan**, then **Save Current + Compare Alternate**. Point at the edge, the highlighted picks and the Fearless fallout | "Before locking BP4 and BP5, compare two plans in one click: Gragas and Tristana against Ornn and Jhin. For Blue, the draft edge moves from minus 1.3 to minus 1.8. Plan B also burns Ornn, who is in their top laner's pool." |
| 1:22–1:36 | **Share link:** click **Copy Link**, paste into the private window. The same board and both saved branches appear | "One click copies a link that fits in a Discord message. An analyst opens the same Bo5, branches and notes included, replayed through the rules." |
| 1:36–1:48 | **Legality guard:** back in the first window, click **SOFT**, click the **Kai'Sa** tile, then **HARD**. Point at the notice. Then press `Esc`, `Z` and click **HARD** | "Under Soft Fearless, Cloud9 can take Kai'Sa, which Apex played in Game 1. Switch to Hard now and the desk refuses, naming the champion and both games." |
| 1:48–2:16 | **Silver Scrapes:** choose **C9 vs Ironclad — Bo5 G5 Decider** in the preset selector. Open the **Scout** tab, then **Branches & Plan → Tier-1 Cliff** | "Now the worst case: Game 5 at two-all. Forty champions are locked. Every pool on both teams is down to one pick or none. Galio is the only Tier-1 left, so the coach puts him first. Bot ran out of Tier-1s back in Game 3. Under Soft Fearless, no role would have." |
| 2:16–2:22 | Click **Discord Brief** and paste into a text editor | "Or copy a written brief for the staff channel: forty of seventy-one locked." |
| 2:22–2:36 | **JSON → Import Match Data → Load sample Pro CSV**, then close the dialog | "The scout dossier can be rebuilt from a pasted match log." |
| 2:36–2:50 | Click **Stage sheet**, then **Print A4 Sheet** | "And one page for the coach to carry on stage, all forty locks on it. Thanks for watching." |

Closing card: "All teams other than Cloud9, plus every player and stat, are synthetic. MIT licensed."
