/** Types for stats.mjs, used by the Vitest specs. */
export function wilson(hits: number, n: number, z?: number): [number, number];
export function mulberry32(seed: number): () => number;
export function pairedBootstrap(clusters: [number, number, number][], options?: { iterations?: number; seed?: number }): { diff: number; lo: number; hi: number };
