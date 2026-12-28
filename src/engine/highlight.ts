import { activeGame } from './draft';
import type { Series } from './types';

/**
 * Which champion the desk previews, and therefore what `Enter` locks. Pure: the
 * UI passes in what the grid shows and what the coach ranks.
 */

/** Identity of the position on the board. A pick, ban, undo, branch load or side swap changes it. */
export function boardKey(series: Series): string {
  const g = activeGame(series);
  return `${series.id}:${g.n}:${g.blueTeam}:${g.actions.join(',')}`;
}

/** A champion the user moved the highlight to, and the position they did it on. */
export interface HighlightChoice {
  board: string;
  champ: string;
}

export interface HighlightInput {
  board: string;
  /** Champions in the grid that can be locked right now, in grid order. */
  legal: readonly string[];
  /** Coach recommendations for the slot on the clock, best first. */
  ranked: readonly { champ: string }[];
  choice?: HighlightChoice | null;
  /** A search is typed: its first match wins over the ranking. */
  searching?: boolean;
}

/**
 * 1. The user's own choice, while the board is unchanged and it is still legal and visible.
 * 2. Otherwise the best-ranked recommendation the grid shows (skipped during a search).
 * 3. Otherwise the first legal champion in the grid, or null if there is none.
 */
export function resolveHighlight({ board, legal, ranked, choice, searching }: HighlightInput): string | null {
  if (choice && choice.board === board && legal.includes(choice.champ)) return choice.champ;
  const top = searching ? undefined : ranked.find((r) => legal.includes(r.champ));
  return top?.champ ?? legal[0] ?? null;
}
