import { CHAMPION_MAP, champ, isChampion } from '../data/champions';
import { fearlessLocks, gamePicks } from './draft';
import { ROLES, type Branch, type Role, type Series, type TeamProfile } from './types';

export interface ComfortBurn {
  champion: string;
  role: Role;
}

export interface DominoRoleShift {
  role: Role;
  beforeComfort: number;
  afterComfort: number;
  status: 'CRITICAL' | 'TIGHT' | 'SAFE';
  newlyCritical: boolean;
}

export interface FearlessDomino {
  nextGame: number | null;
  totalLockedAfter: number;
  enemyComfortBurned: ComfortBurn[];
  allyComfortBurned: ComfortBurn[];
  roleShifts: { enemy: DominoRoleShift[]; ally: DominoRoleShift[] };
  headline: string;
  stagePacketNote: string;
}

interface DominoOptions {
  /** Game number of the picks. Defaults to the active game. */
  game?: number;
  /** The candidate is the full pick list for an alternate draft of this game. */
  replaceGamePicks?: boolean;
}

function poolShift(profile: TeamProfile, before: ReadonlySet<string>, after: ReadonlySet<string>) {
  const burned: ComfortBurn[] = [];
  const shifts = ROLES.map((role): DominoRoleShift => {
    const pool = profile.roster.find((player) => player.role === role)?.pool ?? [];
    const core = new Set(pool.filter((entry) => entry.tier !== 'Pocket' && CHAMPION_MAP.get(entry.champ)?.tier === 1).map((entry) => entry.champ));
    let beforeComfort = 0;
    let afterComfort = 0;
    for (const champion of core) {
      if (!after.has(champion)) afterComfort++;
      if (before.has(champion)) continue;
      beforeComfort++;
      if (after.has(champion)) burned.push({ champion, role });
    }
    return {
      role, beforeComfort, afterComfort,
      status: afterComfort <= 1 ? 'CRITICAL' : afterComfort === 2 ? 'TIGHT' : 'SAFE',
      newlyCritical: beforeComfort > 1 && afterComfort <= 1,
    };
  });
  return { burned, shifts };
}

/**
 * Compare added picks from either side with the live locks going into the next game.
 * A saved branch replaces only its own game's picks. Later drafts and hypothetical
 * picks play no part in the next game's baseline. Bans never become series locks.
 */
export function projectFearlessDomino(series: Series, candidatePicks: readonly string[], options: DominoOptions = {}): FearlessDomino {
  const game = options.game ?? series.games[series.active].n;
  const gi = series.games.findIndex((draft) => draft.n === game);
  const hardBo5 = series.mode === 'hard' && series.format === 5;
  const nextGame = hardBo5 && gi >= 0 ? series.games[gi + 1]?.n ?? null : null;
  const prior = new Set(hardBo5 ? fearlessLocks(series, gi, 'home').keys() : []);
  const before = new Set(prior);
  if (nextGame !== null) {
    const { blue, red } = gamePicks(series.games[gi]);
    for (const id of [...blue, ...red]) before.add(id);
  }
  const after = nextGame === null
    ? before
    : new Set([...(options.replaceGamePicks ? prior : before), ...candidatePicks.filter(isChampion)]);
  const enemy = poolShift(series.away, before, after);
  const ally = poolShift(series.home, before, after);
  const teams = [{ tag: series.away.tag, ...enemy }, { tag: series.home.tag, ...ally }];
  const critical = teams.flatMap(({ tag, shifts }) => shifts.filter((r) => r.newlyCritical).map((r) => `${tag} ${r.role} ${r.afterComfort}`));
  const lead = teams.find((team) => team.shifts.some((r) => r.newlyCritical));
  const cliff = lead?.shifts.filter((r) => r.newlyCritical).sort((a, b) => a.afterComfort - b.afterComfort)[0];
  const burn = lead?.burned.find((pick) => pick.role === cliff?.role) ?? enemy.burned[0] ?? ally.burned[0];
  const scope = !hardBo5 ? 'Hard Fearless Bo5 only' : gi < 0 ? `G${game} is outside this series` : `G${game} is the final game`;
  const title = `G${nextGame} DOMINO`;
  const headline = nextGame === null ? scope
    : [title, lead && cliff && `${lead.tag} ${cliff.role} → CRITICAL (${cliff.afterComfort} left)`, burn ? `Burns ${champ(burn.champion).name}` : 'No new Tier-1 comfort burns']
      .filter(Boolean).join(' · ');
  const stagePacketNote = nextGame === null ? scope
    : [
        `G${nextGame} · ${after.size} locked`,
        burn ? teams.map(({ tag, burned }) => `${tag} −${burned.length}`).join(' / ') : 'No new comfort burns',
        critical.length && `CRITICAL ${critical.join(', ')}`,
      ].filter(Boolean).join(' · ');
  return {
    nextGame, totalLockedAfter: after.size, headline, stagePacketNote,
    enemyComfortBurned: enemy.burned,
    allyComfortBurned: ally.burned,
    roleShifts: { enemy: enemy.shifts, ally: ally.shifts },
  };
}

export function projectBranchDomino(series: Series, branch: Branch): FearlessDomino {
  const { blue, red } = gamePicks(branch);
  return projectFearlessDomino(series, [...blue, ...red], { game: branch.game, replaceGamePicks: true });
}
