import { tier1Cliff, type CliffBoard } from './cliff';
import { fearlessLocks, isComplete, setActive, teamProfile } from './draft';
import { autoFill } from './macro';
import type { Role, Series, TeamKey } from './types';

/**
 * DRAFTBOOK series attrition simulator: every unfinished game played out, in
 * order, with the coach's #1 pick or ban at every slot, through the same rules
 * as a manual lock. Picks already made stand, sides are as the series has them
 * and no result is recorded. Pure and deterministic.
 */

export interface SimGame {
  /** Game number (1-based). */
  n: number;
  /** Champions Fearless-locked for each team going into the game. */
  lockedBefore: Record<TeamKey, number>;
  /** The same once this game's picks lock. */
  lockedAfter: Record<TeamKey, number>;
}

/** The Series Attrition Preview. */
export interface SeriesSim {
  /** The series the simulation started from. */
  before: Series;
  /** That series with every unfinished game drafted, on the last game drafted. */
  series: Series;
  /** Numbers of the games the simulation drafted into, in order. */
  simulated: number[];
  /** Every game of the series. */
  games: SimGame[];
  /** Tier-1 supply per role going into each game, for our team under the series' mode. */
  cliff: CliffBoard;
  /** Role pools with no Signature or Comfort champion unlocked going into the final game. */
  dry: { team: TeamKey; role: Role }[];
}

const TEAMS: readonly TeamKey[] = ['home', 'away'];

export function simulateRemainingSeries(before: Series): SeriesSim {
  let s = before;
  const simulated: number[] = [];
  for (let gi = 0; gi < s.games.length; gi++) {
    if (isComplete(s.games[gi])) continue;
    s = autoFill(setActive(s, gi));
    simulated.push(s.games[gi].n);
  }
  const series = simulated.length ? setActive(s, simulated[simulated.length - 1] - 1) : before;
  const locked = (gi: number) => ({ home: fearlessLocks(series, gi, 'home').size, away: fearlessLocks(series, gi, 'away').size });
  const games = series.games.map((g, gi): SimGame => ({ n: g.n, lockedBefore: locked(gi), lockedAfter: locked(gi + 1) }));
  return { before, series, simulated, games, cliff: tier1Cliff(series), dry: dryPools(series) };
}

/**
 * Role pools with no Signature or Comfort champion unlocked going into the final
 * game. Scouting can be replaced during a preview, so the desk reads this from
 * the series on screen.
 */
export function dryPools(series: Series): SeriesSim['dry'] {
  return TEAMS.flatMap((team) => {
    const locks = fearlessLocks(series, series.games.length - 1, team);
    return teamProfile(series, team).roster.flatMap((p) => {
      const core = p.pool.filter((e) => e.tier !== 'Pocket');
      return core.length && core.every((e) => locks.has(e.champ)) ? [{ team, role: p.role }] : [];
    });
  });
}

/**
 * Undo a whole simulation: the drafts, mode, format and active game it started
 * from. Notes, branches and scouting stay as they are in `current`.
 */
export function revertSimulation(current: Series, sim: SeriesSim): Series {
  const { games, active, mode, format } = sim.before;
  return { ...current, games, active, mode, format };
}

/**
 * Whether two states of a series hold the same drafts. The desk uses it to keep
 * a simulation read-only: viewing, notes and branches pass, draft edits do not.
 */
export function sameDrafts(a: Series, b: Series): boolean {
  return a.games === b.games && a.mode === b.mode && a.format === b.format;
}

/** "G3→G5", "G5", or "G3, G5" when a finished game sits in between. */
export function simRange({ simulated }: SeriesSim): string {
  const [first] = simulated;
  const last = simulated[simulated.length - 1];
  if (simulated.length > 1 && last - first === simulated.length - 1) return `G${first}→G${last}`;
  return simulated.map((n) => `G${n}`).join(', ');
}

/** Champions locked for `team` going into the first simulated game, then after each one: 20 → 30 → 40 → 50. */
export function lockTrail(sim: SeriesSim, team: TeamKey = 'home'): number[] {
  const played = sim.games.filter((g) => sim.simulated.includes(g.n));
  return played.length ? [played[0].lockedBefore[team], ...played.map((g) => g.lockedAfter[team])] : [];
}
