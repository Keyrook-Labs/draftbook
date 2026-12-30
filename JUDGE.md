# DRAFTBOOK v3.6.0 · 30-Second Judge Fast-Path

**Live Demo (0 login, 100% synthetic, offline-ready):** <https://keyrook-labs.github.io/draftbook/>

| # | Open / Click | What to Look For |
| --- | --- | --- |
| 1 | Open the [default desk](https://keyrook-labs.github.io/draftbook/) at **C9 vs Apex, G3 BP1**. Press `T` or click **2-Ply Tree**. | Inspect two ranked enemy double-pick replies, their roles, edge swing, next-game **G4 PINCH** comfort-pool target, and live **G4 DOMINO** critical role-cliff readout (`#tree-domino-readout`). Click **Copy Stage Call** for a 3-line headset script. |
| 2 | Choose **#2**, then **Fork 2-Ply Line → Branches**. Return to Draft Coach, open the same tree, and fork **#1**. | Two named branches open in **Compare**. Check **G4 COST**, pool entropy (**ΔH**), live **G4 DOMINO** strips, draft edge, and Fearless fallout at the same draft step. `Copy Discord Brief` and `Export Report (.md)` carry the saved branch Domino automatically. |
| 3 | Open [`?demo=mid`](https://keyrook-labs.github.io/draftbook/?demo=mid), start the clock, then press `1`. | Locks #1 into BP4, resets the 30s stage clock, and updates Pool Watch, damage split, spike curve and objective radar. `Z` undoes the pick. |
| 4 | Open `BRANCHES & PLAN`, click **TIER-1 CLIFF** → **Sim to G5** | **Series-Wide Hard vs Soft Fearless Matrix**: plays out Games 3→5 through the real legality engine (`20 → 30 → 40 → 50` locks) and flags which role pools run dry first (`CLIFF G4` / `CLIFF G5`). Click **Undo Sim** (or `Z`) to revert in one step. |
| 5 | Click tab `2 SCOUT` → **Import Match Log** → **Load GRID-Style Bo5 Series JSON** → **Load as opponent** | **Data-Driven Recompute**: swaps in a parsed Hard Fearless Bo5 log (`DATA-DRIVEN · 5 games parsed`, tiered by pick order) and recomputes comfort pools, pinch bans, macro DNA, and Draft Coach live. |
| 6 | Click **Stage sheet** ([`?demo=mid#/sheet`](https://keyrook-labs.github.io/draftbook/?demo=mid#/sheet)) | **Printable Single-Page A4 Stage Packet** + `Copy Link` (CRC-32 `?s=` permalink < 2,000 chars), `Copy Discord Brief`, and `Export Report (.md)`. |

**Open Proof** from the top bar or via [`#/proof`](https://keyrook-labs.github.io/draftbook/#/proof). The aggregate benchmark covers a 745-series, 1,740-game corpus and 16,430 scored picks. Empirical-Bayes reached **65.8% Hit@5** (95% CI 65.1–66.5%). Hard Fearless lock awareness added **16.8 percentage points** in Games 2–5, and **86.6%** of picks in the CRITICAL tier went off comfort. Press **Esc** to return to the desk.

## Optional Local Real GRID LoL Mode (745 Pro Series)

Zero GRID files are committed to this repo (`src/grid-license.test.ts` enforces the boundary). With a local clone of `cloud9esports/stl-hackathon-2026-grid-starter` alongside this repo:

```bash
# Reproduce the 745-series / 1,740-game / 16,430-pick walk-forward backtest (65.8% EB Hit@5 vs 14.1% chance; 86.6% off-comfort at CRITICAL)
STL_DATA_DIR=../stl-hackathon-2026-grid-starter npm run grid:backtest

# Export any real pro team locally to gitignored .cache/ for Import Match Log
STL_DATA_DIR=../stl-hackathon-2026-grid-starter npm run grid:export -- --team "Cloud9 Kia"
```

More: [README](README.md) · [Methodology](docs_dev/METHODOLOGY.md) · [JetBrains AI Workflow Story](AI_SHOWCASE.md)
