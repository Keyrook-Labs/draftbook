/** Types for backtest.mjs, used by the Vitest specs. */
import type { Corpus, Team } from './grid-lol.mjs';

export type Model = 'eb' | 'history' | 'meta';
export interface Rate {
  hits: number;
  n: number;
  rate: number;
  ci: [number, number];
}
export interface Scores {
  eb: { hit3: Rate; hit5: Rate };
  history: { hit3: Rate; hit5: Rate };
  meta: { hit3: Rate; hit5: Rate };
  chance: { hit3: { n: number; rate: number }; hit5: { n: number; rate: number } };
}
export interface Trial {
  series: string;
  team: string;
  game: number;
  format: string;
  role: string;
  champ: string;
  hit: Record<Model, number[]>;
  pre: Record<Model, number[]>;
  chance: number[];
  seen: number;
  remaining: number;
  offList: boolean;
}
export interface Prediction {
  alpha: number;
  eb: string[];
  history: string[];
  meta: string[];
}
export interface BacktestResult {
  options: { minPriorSeries: number; halfLifeDays: number; validOnly: boolean; alphaGrid: number[] };
  evaluated: { teamSeries: number; series: number; picks: number };
  alpha: number;
  overall: Scores;
  established: Scores;
  stages: Record<'G1' | 'G3–G5' | 'G4–G5', Scores>;
  tracking: Record<Model, { live: Rate; pre: Rate }>;
  lifts: { history: { diff: number; lo: number; hi: number }; meta: { diff: number; lo: number; hi: number } };
  exposure: (Rate & { label: string; min: number; max: number })[];
  trials: Trial[];
  predictions: Map<string, Prediction>;
}
export interface TeamReport {
  team: string;
  region: string;
  series: { total: number; wins: number; losses: number };
  games: Rate & { total: number };
  blue: Rate;
  red: Rate;
  early: Rate;
  late: Rate;
  formats: Record<'Bo1' | 'Bo3' | 'Bo5', { series: number; games: number; championsPerSeries: number; distinct: number }>;
  roles: Record<string, { picks: number; distinct: number; effective: number }>;
  attrition: { game: number; picks: number; burned: number; offList: Rate }[];
  scored: Scores;
}
export const DEFAULTS: Record<string, unknown>;
export const MODELS: readonly Model[];
export const EXPOSURE: readonly { label: string; min: number; max: number }[];
export function runBacktest(corpus: Corpus, options?: Record<string, unknown>): BacktestResult;
export function summarise(trials: Trial[]): Pick<BacktestResult, 'overall' | 'established' | 'stages' | 'tracking' | 'lifts' | 'exposure'>;
export function effectivePool(champs: string[]): number;
export function teamReport(corpus: Corpus, result: BacktestResult, team: Team): TeamReport;
