/** Small statistics helpers for the GRID backtest. Zero dependencies. */

const Z95 = 1.959963984540054;

/** Wilson score interval for `hits` successes in `n` trials. */
export function wilson(hits, n, z = Z95) {
  if (!n) return [0, 1];
  const p = hits / n;
  const d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

/** Seeded PRNG, so a bootstrap repeats exactly. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 95% interval for the difference of two hit rates measured on the same
 * trials, resampling whole clusters (series). Picks inside a series are not
 * independent, so this is the interval to trust for a model-against-model gap.
 * `clusters` holds [hitsA, hitsB, trials] per cluster.
 */
export function pairedBootstrap(clusters, { iterations = 2000, seed = 31 } = {}) {
  const total = clusters.reduce((s, [a, b, n]) => [s[0] + a, s[1] + b, s[2] + n], [0, 0, 0]);
  if (!total[2]) return { diff: 0, lo: 0, hi: 0 };
  const rand = mulberry32(seed);
  const diffs = new Float64Array(iterations);
  for (let i = 0; i < iterations; i++) {
    let a = 0;
    let b = 0;
    let n = 0;
    for (let k = 0; k < clusters.length; k++) {
      const c = clusters[(rand() * clusters.length) | 0];
      a += c[0];
      b += c[1];
      n += c[2];
    }
    diffs[i] = (a - b) / n;
  }
  diffs.sort();
  return {
    diff: (total[0] - total[1]) / total[2],
    lo: diffs[Math.floor(0.025 * (iterations - 1))],
    hi: diffs[Math.ceil(0.975 * (iterations - 1))],
  };
}
