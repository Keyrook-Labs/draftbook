# DRAFTBOOK · 30-Second Judge Fast-Path

**Live Demo (0 login, 100% synthetic, offline-ready):** <https://keyrook-labs.github.io/draftbook/>

| # | Open / Click | What to Look For |
| --- | --- | --- |
| 1 | [`?demo=mid`](https://keyrook-labs.github.io/draftbook/?demo=mid) | **Zero-scroll 1280×800 Broadcast Desk** at Game 3 BP4 (20 Hard Fearless locks in place). Every Draft Coach card `#1`–`#5` splits **Today's immediate score (`NOW`)** from **Next-Game Pool-Cost (`G4 COST`)** and **Shannon Pool Entropy (`H`)**, alongside the live **Counter-Draft** flex-bluff alert. |
| 2 | Press `Start` on the `0:30` turn clock, then press `1` (or click `#1`) | **Stage hotkeys (`1`–`5`, `N`, `Z`, `/`)**: locks `#1` straight into BP4, resets the 30s stage clock, updates Fearless Pool Watch, damage split, power-spike curve, and Season 2026 objective radar instantly. Press `Z` to undo cleanly. |
| 3 | Click tab `3 BRANCHES & PLAN` → **Save Current + Compare Alternate** | **Win-Now vs Burn-Tomorrow Comparator**: side-by-side Branch A vs Branch B showing `Trade-off: B wins now, A keeps more for G4`, draft-edge delta, **G4 Pool Cost**, **Role-Pool Entropy (`ΔH`)**, and exact Game 4 Fearless fallout. |
| 4 | Inside `BRANCHES & PLAN`, click **TIER-1 CLIFF** → **Sim to G5** | **Series-Wide Hard vs Soft Fearless Matrix**: plays out Games 3→5 through the real legality engine (`20 → 30 → 40 → 50` locks) and flags which role pools run dry first (`CLIFF G4` / `CLIFF G5`). Click **Undo Sim** (or `Z`) to revert in one step. |
| 5 | Click tab `2 SCOUT` → **Import Match Log** → **Load GRID-Style Bo5 Series JSON** → **Load as opponent** | **Data-Driven Recompute**: swaps in a parsed Hard Fearless Bo5 log (`DATA-DRIVEN · 5 games parsed`, tiered by pick order) and recomputes comfort pools, pinch bans, macro DNA, and Draft Coach live. |
| 6 | Click **Stage sheet** ([`?demo=mid#/sheet`](https://keyrook-labs.github.io/draftbook/?demo=mid#/sheet)) | **Printable Single-Page A4 Stage Packet** + `Copy Link` (CRC-32 `?s=` permalink < 2,000 chars), `Copy Discord Brief`, and `Export Report (.md)`. |

## Optional Local Real GRID LoL Mode (745 Pro Series)

Zero GRID files are committed to this repo (`src/grid-license.test.ts` enforces the boundary). With a local clone of `cloud9esports/stl-hackathon-2026-grid-starter` alongside this repo:

```bash
# Reproduce the 745-series / 1,740-game / 16,430-pick walk-forward backtest (65.8% EB Hit@5 vs 14.1% chance; 86.6% off-comfort at CRITICAL)
STL_DATA_DIR=../stl-hackathon-2026-grid-starter npm run grid:backtest

# Export any real pro team locally to gitignored .cache/ for Import Match Log
STL_DATA_DIR=../stl-hackathon-2026-grid-starter npm run grid:export -- --team "Cloud9 Kia"
```

More: [README](README.md) · [Methodology](docs_dev/METHODOLOGY.md) · [JetBrains AI Workflow Story](AI_SHOWCASE.md)
