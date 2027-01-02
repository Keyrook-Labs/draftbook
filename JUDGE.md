# DRAFTBOOK v3.14.0 · 30-second judge path

**Cloud9 × JetBrains Sky’s the Limit 2026 · Category 2 (LoL) · Best AI-Powered Workflow Story**

[Open G3 at BP4](https://keyrook-labs.github.io/draftbook/?demo=mid) at 1280×800. The desk uses synthetic rosters and needs no login. Leave the pick unlocked for the first three steps.

| Step | What to do | What to check |
| --- | --- | --- |
| 1 | Find the blue **BP4** spotlight and the **#1** Draft Coach card. | Renekton TOP scores **24**. The card shows all four reasons, **+30 now** and **−6 for G4**. The team loses a TOP comfort option. |
| 2 | Open **Branches & Plan** and hover the **Edge Swing** chart. | **TP RP2 Aurora -8.1** marks the biggest swing. The tooltip separates the change from the resulting Blue edge of −7.4. |
| 3 | Select **Tier-1 Cliff**. | The **G1→G5 Supply Trajectory** SVG shows Hard **42→8** and Soft **42→21** for C9. Flex champions count in each playable role. Hard runs short at SUP in G4. **Sim to G5** previews the remaining slots and **Z** restores the draft. |
| 4 | Open the [default Apex desk](https://keyrook-labs.github.io/draftbook/) at **G3 BP1** and press **T** for **2-Ply Tree**. | Switch between the two enemy double picks and inspect the allied BP2 answer and G4/G5 costs. Fork a line to save it without changing the board. At BP4 the tree instead follows BP5 and the closing RP5. |

## Check the evidence and take it to stage

- [Proof](https://keyrook-labs.github.io/draftbook/#/proof) shows **65.8% Hit@5** (95% CI 65.1–66.5%) over **16,430** held-out picks across **745 series** and **1,740 games**. Hit@5 measures how often the actual pick appeared in the model’s top five. The hosted build carries only the aggregate GRID snapshot.
- [Stage Sheet](https://keyrook-labs.github.io/draftbook/?demo=mid#/sheet) opens a **one-page landscape A4** handoff. Check the draft, lockouts, Turning Point, objective timings and pinch targets, then select **Print A4 Sheet**.
- For a scouting drill, open **Scout → Import Match Log → Load GRID-Style Bo5 Series JSON** and load the opponent profile. The synthetic example recomputes the pools from five games.

## Try all ten tools in JetBrains Junie

Open the repository in WebStorm. [Junie’s configuration](.junie/mcp/mcp.json) launches `node scripts/draftbook-mcp.mjs` from the project root. The standalone server needs only Node 20+. Each call starts at the same synthetic G3 BP4 position as the mid-draft link. Browser edits stay in the browser.

| Ask Junie | Tools |
| --- | --- |
| “Rank the BP4 locks and show the reply to the first choice.” | `draftbook_recommend_next`, `draftbook_2ply_tree` |
| “Which pick swung the draft, and when does Hard run short?” | `draftbook_edge_trajectory`, `draftbook_fearless_cliff` |
| “Compare the top two locks and give me one pinch ban per phase for C9.” | `draftbook_compare_branches`, `draftbook_ban_sheet` |
| “Explain Hit@5, then write a 500-character stage call.” | `draftbook_grid_proof`, `draftbook_stage_brief` |
| “Simulate a legal multi-step sequence and build the opponent scouting dossier.” | `draftbook_simulate_sequence`, `draftbook_opponent_dossier` |

The default comparison puts Kindred **+2.5** edge points ahead of Renekton immediately after the lock. The recommendation also weighs player comfort, denial and future costs. With G3 bans closed, C9’s next ban turns start at G4 **RB1** and **RB4** after sides swap.

**Verified v3.14.0** · 342 Vitest checks passed offline with 5 corpus checks skipped (347 total across 16 files, including 32 MCP tests covering all 10 tools and 8 license guards). To reproduce the benchmark locally, point `STL_DATA_DIR` at the licensed clone outside the repository and run `npm run grid:backtest`.

[Tool reference](README.md#jetbrains-junie-mcp) · [Methodology](docs_dev/METHODOLOGY.md) · [AI workflow story](AI_SHOWCASE.md)
