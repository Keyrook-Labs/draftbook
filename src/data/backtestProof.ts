/** Published aggregate snapshot. Reproduce it with the local GRID backtest CLI. */
export const BACKTEST_PROOF = {
  corpus: { series: 745, games: 1740, scoredPicks: 16430, scoredTeamSeries: 1402 },
  pickAccuracy: {
    eb: { rate: 65.8, ci: [65.1, 66.5] },
    meta: { rate: 64.7, ci: [63.9, 65.4] },
    history: { rate: 56.3, ci: [55.5, 57.1] },
    chance: { rate: 14.1 },
    historyLift: 9.5,
  },
  fearless: { blind: 48.0, aware: 64.8, lift: 16.8 },
  survival: [
    { label: 'SAFE', left: '4–5', rate: 39.9, ci: [38.3, 41.5], n: 3653 },
    { label: 'WATCH', left: '3', rate: 52.3, ci: [50.7, 54.0], n: 3476 },
    { label: 'PINCH RISK', left: '2', rate: 63.1, ci: [60.6, 65.4], n: 1527 },
    { label: 'CRITICAL', left: '0–1', rate: 86.6, ci: [84.1, 88.9], n: 764 },
  ],
} as const;
