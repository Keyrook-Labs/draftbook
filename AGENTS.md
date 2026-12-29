# DRAFTBOOK agent guide

Read [.junie/guidelines.md](.junie/guidelines.md) for the architecture and draft invariants. Use the shared WebStorm run configurations under [.idea/runConfigurations](.idea/runConfigurations).

- Route picks, bans, simulations and branch loads through the pure TypeScript draft engine. A forecast follows the active game's real slot order. Forks save branch snapshots through the same rules and leave the live series on the board.
- Keep the desk and overlays within 1280×800. Use `?demo=mid` for the late Game 3 layout and the default Apex preset at BP1 to exercise both enemy replies and an allied counter-answer.
- Keep GRID input and generated exports local. Use `STL_DATA_DIR` for corpus verification. The hosted build uses synthetic rosters and an aggregate Proof snapshot.
- Before review, run `npm run typecheck`, `npm run build:pages`, and `npm test`. Run the same suite with the local GRID corpus when available.
