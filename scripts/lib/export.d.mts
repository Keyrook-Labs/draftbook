/** Types for export.mjs, used by the Vitest specs. */
import type { Corpus, Team } from './grid-lol.mjs';

export interface ExportSummary {
  team: string;
  series: number;
  games: number;
  skipped: number;
  from: string | undefined;
  to: string | undefined;
  picks: number;
  perRole: Record<string, number>;
  outside: [string, number][];
}
export interface GridExport {
  note: string;
  scoutTeam: string;
  fearless: boolean;
  games: {
    id: string;
    sequenceNumber: number;
    teams: { name: string; side: string; won?: boolean; players?: { name: string; role: string; character: { name: string } }[] }[];
  }[];
}
export function draftbookChampions(root?: string): { id: string; name: string }[];
export function teamTag(name: string): string;
export function slug(name: string): string;
export function buildTeamExport(corpus: Corpus, team: Team, options?: { last?: number; since?: string | null; allPlayers?: boolean }): { json: GridExport; summary: ExportSummary };
export function cachePath(team: Team, root?: string): string;
