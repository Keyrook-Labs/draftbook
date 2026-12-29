import { champ } from '../data/champions';
import { activeGame, currentStep, fearlessLocks, gamePicks, other, sideOfTeam, teamOnSide, teamProfile } from './draft';
import type { Recommendation } from './macro';
import { ROLES, type Branch, type GameDraft, type Role, type Series, type TeamKey } from './types';

/**
 * "Win now or burn tomorrow": what a pick costs the games after this one under
 * the series' Fearless mode, and how fragile each team's remaining Signature and
 * Comfort pool is. Pure and deterministic. Formulas: docs_dev/METHODOLOGY.md §20.
 */

/** A role with this many comfort picks is fully stocked: the SAFE line of pool survival. */
export const FULL_DEPTH = 4;

export type Depth = Record<Role, number>;

/**
 * Shannon entropy of which of its `n` comfort champions a role brings (log₂ n
 * bits, all equally likely), as a share of a fully stocked role. Zero at 0–1
 * picks: the other side knows exactly what is coming, or there is nothing left.
 */
export function roleEntropy(n: number): number {
  return Math.min(1, Math.log2(Math.max(1, n)) / Math.log2(FULL_DEPTH));
}

/**
 * H_norm, 0–100: the mean role entropy, pulled down by the thinnest role, so one
 * role at 0–1 picks halves it. `scouted` leaves out roles the profile has no
 * comfort data for; null when it has none at all.
 */
export function poolEntropy(depth: Depth, scouted: readonly Role[] = ROLES): number | null {
  if (!scouted.length) return null;
  const h = scouted.map((r) => roleEntropy(depth[r]));
  const mean = h.reduce((a, b) => a + b, 0) / h.length;
  return Math.round((100 * mean * (1 + Math.min(...h))) / 2);
}

export interface PoolPick {
  role: Role;
  champ: string;
}

export interface TeamCost {
  team: TeamKey;
  /** Signature and Comfort champions the move locks for later games. */
  lost: PoolPick[];
  /** Pocket champions it locks. */
  pocket: PoolPick[];
  /** Comfort champions per role going into the next game, without and with the move. */
  before: Depth;
  after: Depth;
  hBefore: number | null;
  hAfter: number | null;
}

type TeamPicks = Record<TeamKey, string[]>;

const teamPicks = (game: GameDraft): TeamPicks => {
  const p = gamePicks(game);
  return { home: p[sideOfTeam(game, 'home')], away: p[sideOfTeam(game, 'away')] };
};

/** Champions `team` cannot pick after game `gi`, if `picks` were that game's picks. */
function lockedAfter(series: Series, gi: number, team: TeamKey, picks: TeamPicks): Set<string> {
  const out = new Set(fearlessLocks(series, gi, team).keys());
  if (series.mode === 'standard') return out;
  for (const id of picks[team]) out.add(id);
  if (series.mode === 'hard') for (const id of picks[other(team)]) out.add(id);
  return out;
}

function teamCost(series: Series, gi: number, team: TeamKey, before: TeamPicks, after: TeamPicks): TeamCost {
  return costOfLocks(series, team, lockedAfter(series, gi, team, before), lockedAfter(series, gi, team, after));
}

function costOfLocks(series: Series, team: TeamKey, then: ReadonlySet<string>, now: ReadonlySet<string>): TeamCost {
  const entries = teamProfile(series, team).roster.flatMap((p) => p.pool.map((e) => ({ role: p.role, champ: e.champ, tier: e.tier })));
  const core = entries.filter((e) => e.tier !== 'Pocket');
  const burned = (e: { champ: string }) => !then.has(e.champ) && now.has(e.champ);
  const depth = (locked: ReadonlySet<string>) =>
    Object.fromEntries(ROLES.map((r) => [r, core.filter((e) => e.role === r && !locked.has(e.champ)).length])) as Depth;
  const scouted = ROLES.filter((r) => core.some((e) => e.role === r));
  const depthBefore = depth(then);
  const depthAfter = depth(now);
  const strip = ({ role, champ: c }: PoolPick): PoolPick => ({ role, champ: c });
  return {
    team,
    lost: core.filter(burned).map(strip),
    pocket: entries.filter((e) => e.tier === 'Pocket' && burned(e)).map(strip),
    before: depthBefore,
    after: depthAfter,
    hBefore: poolEntropy(depthBefore, scouted),
    hAfter: poolEntropy(depthAfter, scouted),
  };
}

/** The game the cost is paid in: null in the last game or in Standard draft. */
const nextGameAfter = (series: Series, game: number): number | null => (series.mode !== 'standard' && game < series.format ? game + 1 : null);

const rolesOf = (list: PoolPick[]) => ROLES.filter((r) => list.some((x) => x.role === r)).join('+');
const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0');
const round1 = (n: number) => Math.round(n * 10) / 10 || 0;

export interface MoveCost {
  champ: string;
  kind: 'pick' | 'ban';
  actor: TeamKey;
  nextGame: number | null;
  /** Coach points that pay off in this game: the score without its next-game lines. */
  today: number;
  /** The next-game lines, e.g. −6 for burning a scarce pick. */
  carry: number;
  /** The team on the clock, and the other one. */
  us: TeamCost;
  them: TeamCost;
  /** Our scarce role that the pick leaves untouched. */
  preserves: Role | null;
  /** Pools that still hold a banned champion afterwards: bans never lock. */
  keeps: { team: TeamKey; role: Role }[];
  /** One line for the coach card, e.g. "G4 COST: −1 C9 TOP · DENIES APX BOT". */
  badge: string;
  /** The full breakdown, for the tooltip. */
  lines: string[];
}

/** What one coach recommendation for the slot on the clock costs after this game, or null once the draft is done. */
export function moveCost(series: Series, rec: Pick<Recommendation, 'champ' | 'kind' | 'role' | 'score' | 'reasons'>): MoveCost | null {
  const g = activeGame(series);
  const step = currentStep(g);
  if (!step) return null;
  const actor = teamOnSide(g, step.side);
  const opp = other(actor);
  const gi = series.active;
  const nextGame = nextGameAfter(series, g.n);
  const now = teamPicks(g);
  const after = rec.kind === 'pick' ? { ...now, [actor]: [...now[actor], rec.champ] } : now;
  const us = teamCost(series, gi, actor, now, after);
  const them = teamCost(series, gi, opp, now, after);
  const carry = round1(rec.reasons.filter((r) => r.carry).reduce((s, r) => s + r.value, 0));
  const today = round1(rec.score - carry);
  const tag = (t: TeamKey) => teamProfile(series, t).tag;

  const scarce = rec.role && teamProfile(series, actor).roster.some((p) => p.role === rec.role && p.pool.some((e) => e.tier !== 'Pocket')) && us.before[rec.role] <= 2;
  const preserves = nextGame && rec.kind === 'pick' && !us.lost.length && !us.pocket.length && scarce ? rec.role : null;
  const keeps =
    nextGame && rec.kind === 'ban'
      ? [opp, actor].flatMap((t) => {
          const locked = lockedAfter(series, gi, t, now);
          return teamProfile(series, t)
            .roster.filter((p) => !locked.has(rec.champ) && p.pool.some((e) => e.champ === rec.champ && e.tier !== 'Pocket'))
            .map((p) => ({ team: t, role: p.role }));
        })
      : [];

  let badge: string;
  if (!nextGame) badge = series.mode === 'standard' ? 'STANDARD · NOTHING CARRIES' : 'LAST GAME · NOTHING CARRIES';
  else if (rec.kind === 'ban') {
    badge = keeps.length
      ? `G${nextGame}: NO LOCK · ${keeps.map((k) => `${tag(k.team)} ${k.role}`).join(' + ')} KEEP${keeps.length > 1 ? '' : 'S'} IT`
      : `G${nextGame}: NO LOCK`;
  } else {
    const own = us.lost.length
      ? `G${nextGame} COST: −${us.lost.length} ${tag(actor)} ${rolesOf(us.lost)}`
      : preserves
        ? `PRESERVES ${tag(actor)} G${nextGame} ${preserves}`
        : us.pocket.length
          ? `G${nextGame} COST: −${us.pocket.length} ${tag(actor)} ${rolesOf(us.pocket)} POCKET`
          : `G${nextGame} COST: NONE`;
    badge = them.lost.length ? `${own} · DENIES ${tag(opp)} ${rolesOf(them.lost)}` : own;
  }

  const lines = [carry ? `Today ${signed(today)} · next game ${signed(carry)}` : `Today ${signed(today)}: no next-game lines`];
  if (nextGame) {
    for (const t of [us, them]) {
      const changed = ROLES.filter((r) => t.before[r] !== t.after[r]).map((r) => `${r} ${t.before[r]}→${t.after[r]}`);
      if (changed.length) lines.push(`G${nextGame} ${tag(t.team)} sig/comfort: ${changed.join(', ')}`);
    }
    if (rec.kind === 'ban') lines.push(`Bans never lock: ${champ(rec.champ).name} stays open for G${nextGame}`);
    const h = (t: TeamCost) => (t.hAfter === null ? null : `${tag(t.team)} ${t.hBefore === t.hAfter ? `${t.hAfter}%` : `${t.hBefore}%→${t.hAfter}%`}`);
    const entropy = [h(us), h(them)].filter(Boolean);
    if (entropy.length) lines.push(`G${nextGame} pool entropy: ${entropy.join(' · ')}`);
  }
  return { champ: rec.champ, kind: rec.kind, actor, nextGame, today, carry, us, them, preserves, keeps, badge, lines };
}

export interface LineCost {
  nextGame: number | null;
  home: TeamCost;
  away: TeamCost;
}

/** Added locks from a forecast, including all recorded picks before each target game. */
export function forecastPoolCost(before: Series, after: Series): LineCost[] {
  if (before.mode === 'standard') return [];
  const cost = (gi: number, team: TeamKey) => costOfLocks(
    before, team, new Set(fearlessLocks(before, gi, team).keys()), new Set(fearlessLocks(after, gi, team).keys()),
  );
  return before.games.slice(before.active + 1).map(({ n }) => ({
    nextGame: n,
    home: cost(n - 1, 'home'),
    away: cost(n - 1, 'away'),
  }));
}

/** What a saved branch's picks cost after its game, against the locks from the games before it. */
export function lineCost(series: Series, branch: Branch): LineCost {
  const gi = branch.game - 1;
  const picks = teamPicks({ n: branch.game, blueTeam: branch.blueTeam, actions: branch.actions, roles: branch.roles, winner: null });
  const none = { home: [], away: [] };
  return {
    nextGame: nextGameAfter(series, branch.game),
    home: teamCost(series, gi, 'home', none, picks),
    away: teamCost(series, gi, 'away', none, picks),
  };
}

export interface CostComparison {
  a: LineCost;
  b: LineCost;
  /** Pool entropy of line B minus line A going into the next game, per team. */
  delta: Record<TeamKey, number | null>;
  /** Which line keeps the better pool: ours minus theirs, then comfort picks lost. */
  tomorrow: 'A' | 'B' | null;
  /** Which line wins this game on draft edge. */
  today: 'A' | 'B' | null;
  verdict: string;
}

/**
 * Two branches side by side. `edgeDelta` is line B's draft edge minus line A's
 * from our side, as the comparator shows it.
 */
export function compareCost(series: Series, a: Branch, b: Branch, edgeDelta: number): CostComparison {
  const x = lineCost(series, a);
  const y = lineCost(series, b);
  const diff = (t: TeamKey) => (x[t].hAfter === null || y[t].hAfter === null ? null : y[t].hAfter - x[t].hAfter);
  const swing = (l: LineCost) => (l.home.hAfter ?? 0) - (l.away.hAfter ?? 0);
  const net = (l: LineCost) => l.away.lost.length - l.home.lost.length;
  const later = Math.sign(swing(y) - swing(x)) || Math.sign(net(y) - net(x));
  const today = edgeDelta > 0 ? 'B' : edgeDelta < 0 ? 'A' : null;
  const tomorrow = x.nextGame === null || x.nextGame !== y.nextGame ? null : later > 0 ? 'B' : later < 0 ? 'A' : null;
  const g = `G${x.nextGame}`;
  const verdict =
    x.nextGame !== y.nextGame
      ? 'A and B pay their costs in different games'
      : x.nextGame === null
        ? `Nothing carries over${today ? `: ${today} wins on edge` : ''}`
        : today && tomorrow
          ? today === tomorrow
            ? `${today} wins now and the ${g} pools`
            : `Trade-off: ${today} wins now, ${tomorrow} wins the ${g} pools`
          : today
            ? `${today} wins now, ${g} pools even`
            : tomorrow
              ? `Even now, ${tomorrow} wins the ${g} pools`
              : `Even now and for ${g}`;
  return { a: x, b: y, delta: { home: diff('home'), away: diff('away') }, today, tomorrow, verdict };
}
