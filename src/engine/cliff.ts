import { CHAMPIONS, champ } from '../data/champions';
import { fearlessLocks, isComplete, setActive, teamProfile } from './draft';
import { autoFill } from './macro';
import { ROLES, type FearlessMode, type Role, type Series, type TeamKey } from './types';

/**
 * Tier-1 meta cliff: how many Tier-1 champions are still unlocked for each role
 * going into every game of the series, and which role runs short first. Pure and
 * deterministic.
 *
 * Drafted picks are taken as they are. Every unfinished game is then played out
 * with the coach's #1 pick and ban at each slot, the same moves as Play out.
 * Bans never lock, so a Tier-1 champion that keeps being banned stays open.
 */

/** Tier-1 champions that can play each role. Flex champions count in every role they play. */
export const TIER1_BY_ROLE = ROLES.reduce(
  (acc, r) => ({ ...acc, [r]: CHAMPIONS.filter((c) => c.tier === 1 && c.roles.includes(r)).map((c) => c.id) }),
  {} as Record<Role, readonly string[]>,
);

/**
 * Picks one game draws from the counted pool for a role. Under Hard Fearless both
 * teams share it, under Soft each team has its own. A role is past the cliff when
 * fewer Tier-1 champions are left than that.
 */
export const cliffDemand = (mode: FearlessMode): number => (mode === 'hard' ? 2 : mode === 'soft' ? 1 : 0);

export interface CliffCell {
  /** Game number (1-based) the count is for. */
  game: number;
  /** Tier-1 champions for the role still unlocked going into this game. */
  open: string[];
  /** True when the count depends on a draft that is not finished yet. */
  projected: boolean;
}

export interface CliffRole {
  role: Role;
  total: number;
  cells: CliffCell[];
  /** First game with fewer Tier-1 champions open than the game draws, or null. */
  cliffAt: number | null;
  /** First game with none open, or null. */
  dryAt: number | null;
}

export interface CliffBoard {
  mode: FearlessMode;
  /** Whose locks are counted. Hard Fearless gives both teams the same board. */
  team: TeamKey;
  demand: number;
  roles: CliffRole[];
  /** Role that hits the cliff first, with any others that hit it in the same game. */
  first: { role: Role; game: number; left: string[]; also: Role[] } | null;
}

export interface CliffForecast {
  hard: CliffBoard;
  /** Soft Fearless for our team. */
  soft: CliffBoard;
  /** Soft Fearless for the opponent. */
  softOpp: CliffBoard;
}

/** Every unfinished game, in order, played out with the coach's #1 pick or ban under `mode`. */
export function projectSeries(series: Series, mode: FearlessMode): Series {
  // A forecast, not a mode switch: picks already made stand even where `setMode` would refuse.
  let s: Series = { ...series, mode };
  if (mode === 'standard') return s;
  for (let gi = 0; gi < s.games.length; gi++) {
    if (!isComplete(s.games[gi])) s = autoFill(setActive(s, gi));
  }
  return setActive(s, series.active);
}

function readBoard(series: Series, projected: Series, team: TeamKey): CliffBoard {
  const demand = cliffDemand(projected.mode);
  const locks = series.games.map((_, gi) => fearlessLocks(projected, gi, team));
  const roles = ROLES.map((role): CliffRole => {
    const cells = series.games.map((g, gi): CliffCell => ({
      game: g.n,
      open: TIER1_BY_ROLE[role].filter((id) => !locks[gi].has(id)),
      projected: projected.mode !== 'standard' && series.games.slice(0, gi).some((x) => !isComplete(x)),
    }));
    return {
      role,
      total: TIER1_BY_ROLE[role].length,
      cells,
      cliffAt: cells.find((c) => c.open.length < demand)?.game ?? null,
      dryAt: demand ? (cells.find((c) => c.open.length === 0)?.game ?? null) : null,
    };
  });
  const leftAt = (r: CliffRole) => r.cells[(r.cliffAt as number) - 1].open;
  const short = roles
    .filter((r) => r.cliffAt !== null)
    .sort((a, b) => (a.cliffAt as number) - (b.cliffAt as number) || leftAt(a).length - leftAt(b).length || ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
  const first = short.length
    ? {
        role: short[0].role,
        game: short[0].cliffAt as number,
        left: leftAt(short[0]),
        also: short.slice(1).filter((r) => r.cliffAt === short[0].cliffAt).map((r) => r.role),
      }
    : null;
  return { mode: projected.mode, team, demand, roles, first };
}

/** The cliff board for one team under `mode`, which need not be the series' own mode. */
export function tier1Cliff(series: Series, mode: FearlessMode = series.mode, team: TeamKey = 'home'): CliffBoard {
  return readBoard(series, projectSeries(series, mode), team);
}

/** Hard against Soft Fearless for the whole series. */
export function forecastCliff(series: Series): CliffForecast {
  const soft = projectSeries(series, 'soft');
  return {
    hard: tier1Cliff(series, 'hard'),
    soft: readBoard(series, soft, 'home'),
    softOpp: readBoard(series, soft, 'away'),
  };
}

/** One-line coach call for the series' own Fearless mode, with the other mode for contrast. */
export function cliffCall(series: Series, forecast: CliffForecast): string {
  if (series.mode === 'standard') return 'Standard draft locks nothing, so no role runs short. The boards show what Hard or Soft Fearless would do.';
  const hard = series.mode === 'hard';
  const board = hard ? forecast.hard : forecast.soft;
  const other = hard ? forecast.soft : forecast.hard;
  const us = teamProfile(series, 'home').tag;
  const [mode, otherMode] = hard ? ['Hard', 'Soft'] : ['Soft', 'Hard'];
  const contrast = other.first ? `${otherMode} Fearless: ${other.first.role} hits it in G${other.first.game}.` : `${otherMode} Fearless: no cliff through G${series.format}.`;
  if (!board.first) {
    const keeps = hard ? 'a Tier-1 for both teams' : `${us} a Tier-1`;
    return `No cliff under ${mode} Fearless: every role keeps ${keeps} through G${series.format}. ${contrast}`;
  }
  const { role, game, left, also } = board.first;
  const dryAt = board.roles.find((r) => r.role === role)!.dryAt;
  const who = `${hard ? '' : `${us} `}${role}${also.length ? ` (with ${also.join(', ')})` : ''}`;
  const supply = left.length ? `only ${left.map((id) => champ(id).name).join(', ')} left for two picks` : 'no Tier-1 left';
  const dry = dryAt && dryAt > game ? `, none by G${dryAt}` : '';
  return `CLIFF G${game} · ${who} hits the Tier-1 cliff first under ${mode} Fearless: ${supply} in G${game}${dry}. ${contrast}`;
}
