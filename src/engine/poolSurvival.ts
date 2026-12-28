import { CHAMPIONS, champ } from '../data/champions';
import { DRAFT_SEQUENCE, fearlessLocks, sideOfTeam, teamOnSide } from './draft';
import { TIER_W, pinchBanTargets } from './macro';
import { ROLES, ROLE_NAMES, type GameDraft, type PoolTier, type Role, type Series, type TeamKey, type TeamProfile } from './types';

/**
 * Bo3/Bo5 pool survival: how many Signature and Comfort champions each player on
 * both teams still has unlocked for the next game, and the one ban that hurts
 * the opponent most. Pocket picks are not counted, because a coach cannot plan a
 * series around them. Pure and deterministic.
 */

export type SurvivalStatus = 'SAFE' | 'WATCH' | 'PINCH RISK' | 'CRITICAL';

/** SAFE 4+ · WATCH 3 · PINCH RISK 2 · CRITICAL 1 or none. */
export function survivalStatus(left: number): SurvivalStatus {
  if (left >= 4) return 'SAFE';
  if (left === 3) return 'WATCH';
  return left === 2 ? 'PINCH RISK' : 'CRITICAL';
}

export interface SurvivalPick {
  champ: string;
  tier: Exclude<PoolTier, 'Pocket'>;
}

export interface RoleSurvival {
  team: TeamKey;
  role: Role;
  player: string;
  /** Signature and Comfort champions still available, best first. */
  left: SurvivalPick[];
  /** Signature and Comfort champions scouted. */
  total: number;
  status: SurvivalStatus;
  /** Last game only: the champion this role has already drafted. */
  picked: string | null;
}

export interface PoolSurvival {
  /** Game the counts are for. */
  game: number;
  /** `next`: what survives into the following game. `final`: what is still draftable in the last game. */
  horizon: 'next' | 'final';
  /** Five roles each, in role order. */
  home: RoleSurvival[];
  away: RoleSurvival[];
  /** Thinnest opponent role; null while every opponent role is SAFE. */
  target: RoleSurvival | null;
  /** Taken from `target`, or from the next thinnest role when `target` has nothing left. */
  pinchBan: { champ: string; role: Role; player: string } | null;
  /** Our thinnest role, when it is PINCH RISK or CRITICAL. */
  guard: RoleSurvival | null;
  /** One-line coach call. */
  alert: string;
}

function survivors(series: Series, profile: TeamProfile, team: TeamKey, final: boolean): RoleSurvival[] {
  const gi = series.active;
  const g = series.games[gi];
  // Locks for the next game include the picks already made in this one.
  const locks = fearlessLocks(series, final ? gi : gi + 1, team);
  const used = new Set(final ? g.actions : []);
  const side = sideOfTeam(g, team);
  return ROLES.map((role) => {
    const player = profile.roster.find((p) => p.role === role);
    const core = (player?.pool ?? []).flatMap((e) => (e.tier === 'Pocket' ? [] : [{ ...e, tier: e.tier }]));
    const left = core
      .filter((e) => !locks.has(e.champ) && !used.has(e.champ))
      .sort((a, b) => TIER_W[b.tier] - TIER_W[a.tier] || b.games - a.games || b.winRate - a.winRate || a.champ.localeCompare(b.champ))
      .map((e): SurvivalPick => ({ champ: e.champ, tier: e.tier }));
    return {
      team,
      role,
      player: player?.handle ?? `${profile.tag} ${ROLE_NAMES[role]}`,
      left,
      total: core.length,
      status: survivalStatus(left.length),
      picked: final ? (g.roles[side][role] ?? null) : null,
    };
  });
}

/** Undrafted, scouted roles, thinnest first: fewest left, then the better champion at stake, then role order. */
function thinnest(rows: RoleSurvival[]): RoleSurvival[] {
  const best = (r: RoleSurvival) => (r.left.length ? TIER_W[r.left[0].tier] : 0);
  return rows
    .filter((r) => r.total > 0 && !r.picked)
    .sort((a, b) => a.left.length - b.left.length || best(b) - best(a) || ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
}

/** The champion in `from` whose ban costs the opponent most, weighted like the desk's pinch value. */
function banChoice(from: RoleSurvival, field: RoleSurvival[]): string {
  const value = (id: string) =>
    field.reduce((sum, r) => {
      const e = r.left.find((x) => x.champ === id);
      return e ? sum + (TIER_W[e.tier] * 2) / (r.left.length + 1) : sum;
    }, 0);
  return from.left.reduce((best, e) => (value(e.champ) > value(best.champ) ? e : best)).champ;
}

function coachCall(tag: string, game: number, target: RoleSurvival | null, ban: PoolSurvival['pinchBan']): string {
  if (!target) return `SAFE · Every ${tag} role keeps 4+ sig/comfort picks for G${game}. No pinch ban needed yet.`;
  const who = `${target.player} (${tag} ${target.role})`;
  const n = target.left.length;
  if (n === 0) {
    const aim = ban ? ` Aim the pinch ban at ${ban.player}: ${champ(ban.champ).name}.` : '';
    return `CRITICAL · ${who} has no sig/comfort pick left for G${game}.${aim}`;
  }
  const lead = `${target.status} · ${who} is down to ${n} sig/comfort pick${n === 1 ? '' : 's'} for G${game}:`;
  if (!ban) return `${lead} bans are done, expect ${target.left.map((e) => champ(e.champ).name).join(' or ')} or off-meta.`;
  const others = target.left.filter((e) => e.champ !== ban.champ);
  const then = others.length === 0 ? ' to force off-meta' : others.length === 1 ? `, leaving only ${champ(others[0].champ).name}` : `, leaving ${others.length}`;
  return `${lead} pinch-ban ${champ(ban.champ).name}${then}.`;
}

/** Does our side still have a ban to make in this game's draft? */
function homeBansLeft(g: GameDraft): boolean {
  return DRAFT_SEQUENCE.slice(g.actions.length).some((s) => s.kind === 'ban' && teamOnSide(g, s.side) === 'home');
}

/**
 * The stage sheet's pinch list, for the next draft that still has our bans in it.
 * When that draft is the game the survival call forecasts, the call's ban is the
 * `lead`, even if another champion has a higher pinch value.
 */
export function sheetPinchBans(series: Series, survival: PoolSurvival, limit = 4) {
  const current = homeBansLeft(series.games[series.active]) || series.active + 1 >= series.format;
  const gi = current ? series.active : series.active + 1;
  const game = series.games[gi].n;
  const call = game === survival.game ? survival.pinchBan : null;
  const ranked = pinchBanTargets(series, 'away', CHAMPIONS.length, gi);
  const top = ranked.find((p) => p.champ === call?.champ);
  return {
    game,
    lead: call && top ? { ...top, role: call.role, player: call.player } : null,
    rest: ranked.filter((p) => p !== top).slice(0, limit),
  };
}

/** Forecast both rosters' pools. `scoutProfile` is the opponent; our roster is `series.home`. */
export function analyzePoolSurvival(series: Series, scoutProfile: TeamProfile): PoolSurvival {
  const g = series.games[series.active];
  const final = series.active + 1 >= series.format;
  const game = final ? g.n : g.n + 1;
  const home = survivors(series, series.home, 'home', final);
  const away = survivors(series, scoutProfile, 'away', final);
  const base = { game, horizon: final ? ('final' as const) : ('next' as const), home, away };
  const quiet = (alert: string): PoolSurvival => ({ ...base, target: null, pinchBan: null, guard: null, alert });

  if (series.mode === 'standard') return quiet('Standard draft: nothing carries over between games, so no pool runs out.');
  const field = thinnest(away);
  const ours = thinnest(home)[0];
  const guard = ours && ours.left.length <= 2 ? ours : null;
  if (!field.length) return { ...quiet(`${scoutProfile.tag} has no scouted role left to draft in G${game}.`), guard };

  const target = field[0].status === 'SAFE' ? null : field[0];
  // Bans never lock, so the pinch ban belongs to the game being forecast.
  const canBan = !final || homeBansLeft(g);
  const from = target && canBan ? field.find((r) => r.left.length > 0 && r.status !== 'SAFE') : undefined;
  const pinchBan = from ? { champ: banChoice(from, field), role: from.role, player: from.player } : null;
  return { ...base, target, pinchBan, guard, alert: coachCall(scoutProfile.tag, game, target, pinchBan) };
}
