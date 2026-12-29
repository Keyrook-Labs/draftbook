/** Types for grid-lol.mjs, used by the Vitest specs. */
export type GridRole = 'TOP' | 'JGL' | 'MID' | 'BOT' | 'SUP';
export interface LineupPick {
  playerId: string;
  name: string;
  champ: string;
  role: GridRole;
}
export interface Game {
  id: string;
  seriesId: string;
  n: number;
  patch: string;
  start: number;
  valid: boolean;
  winner: string | null;
  blue: string;
  red: string;
  lineups: Record<string, LineupPick[]>;
  complete: boolean;
}
export interface Series {
  id: string;
  start: number;
  patch: string;
  teams: string[];
  format: 'Bo1' | 'Bo3' | 'Bo5';
  valid: boolean;
  games: Game[];
}
export interface Team {
  id: string;
  name: string;
  otherNames: string[];
  region: string;
}
export interface CorpusStats {
  series: number;
  games: number;
  completeGames: number;
  teams: number;
  longBo5: number;
  invalidSeries: number;
  multiGame: number;
  fearlessBreaks: number;
  first: string | null;
  last: string | null;
}
export interface Corpus {
  series: Series[];
  teams: Map<string, Team>;
  stats: CorpusStats;
}
export type Rows = Record<string, string>[];
export interface Meta {
  games: Rows;
  rosters: Rows;
  teams: Rows;
  characters: Rows;
}
export const REPO_ROOT: string;
export const DEFAULT_DATA_DIR: string;
export const TABLES: readonly string[];
export const ROLES: readonly GridRole[];
export const CHAMPION_ROLES: Map<string, GridRole[]>;
export class DataError extends Error {}
export function parseCsv(text: string): Rows;
export function resolveDataDir(env?: Record<string, string | undefined>, root?: string): string;
export function readMeta(dir: string): Meta;
export function assignRoles(lineup: { playerId: string; champ: string }[], history?: Map<string, number[]>): GridRole[];
export function regionOf(events: string): string;
export function comparePatch(a: string, b: string): number;
export function buildCorpus(meta: Pick<Meta, 'games' | 'rosters' | 'teams'>): Corpus;
export function loadCorpus(env?: Record<string, string | undefined>): Corpus;
export function findTeam(corpus: Corpus, query: string): Team;
