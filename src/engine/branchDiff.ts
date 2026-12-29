import { CHAMPIONS, champ } from '../data/champions';
import {
  DRAFT_SEQUENCE,
  act,
  activeGame,
  canAct,
  fearlessLocks,
  gameBans,
  gamePicks,
  otherSide,
  picksByTeam,
  saveBranch,
  sideOfTeam,
  teamOnSide,
  undo,
} from './draft';
import {
  autoFill,
  damageProfile,
  evaluateSide,
  powerWindow,
  recommend,
  recommendNextSlot,
  type DamageProfile,
  type PowerWindow,
  type SpikeCurve,
} from './macro';
import { ROLES, type Branch, type GameDraft, type Role, type Series, type TeamKey, type TeamProfile } from './types';

/**
 * Side-by-side comparison of two what-if branches. Pure and deterministic:
 * nothing here mutates a branch or a series.
 */

/** A role pool is depleted when fewer than this many scouted champions are left for it. */
export const COMFORT_FLOOR = 2;

/** What a comparison reads besides the two branches and the scouted opponent. */
export type CompareContext = Pick<Series, 'home' | 'mode' | 'format' | 'games'>;

export interface Burn {
  champ: string;
  /** Team that picks it in the branch. */
  by: TeamKey;
}

export interface BranchLine {
  id: string;
  label: string;
  game: number;
  /** Draft slots filled, 0-20. */
  step: number;
  blueTeam: TeamKey;
  /** Draft edge from the point of view of `BranchDiff.perspective`. */
  edge: number;
  /** First later game this line's picks are locked in, or null (final game or Standard draft). */
  carriesTo: number | null;
}

export interface RoleDiff {
  team: TeamKey;
  role: Role;
  a: string | null;
  b: string | null;
}

export interface TeamDiff {
  team: TeamKey;
  damage: { a: DamageProfile | null; b: DamageProfile | null; delta: DamageProfile | null };
  spikes: { a: SpikeCurve | null; b: SpikeCurve | null; delta: SpikeCurve | null };
  /** Phase with the largest spike lead over the other side (`powerWindow`). */
  peak: { a: PowerWindow | null; b: PowerWindow | null };
}

export interface PoolCount {
  /** Scouted champions unlocked going into the branch's game. */
  before: number;
  /** Still unlocked for later games once the branch's picks lock. */
  after: number;
}

export interface PoolDiff {
  team: TeamKey;
  role: Role;
  player: string;
  a: PoolCount;
  b: PoolCount;
}

export interface BranchDiff {
  /** Same game, sides, draft order and role assignment. */
  identical: boolean;
  /** Both branches are at the same draft slot. */
  sameStep: boolean;
  /** Team on Blue in branch A. Both edges are quoted for this team. */
  perspective: TeamKey;
  a: BranchLine;
  b: BranchLine;
  /** b.edge − a.edge */
  edgeDelta: number;
  /** Five roles for our team, then five for the opponent. */
  picks: RoleDiff[];
  bans: { onlyA: string[]; onlyB: string[] };
  /** Our team, then the opponent. */
  teams: TeamDiff[];
  /** Champions that one branch locks for later games and the other does not. */
  burns: { onlyA: Burn[]; onlyB: Burn[]; shared: number };
  pools: PoolDiff[];
}

const TEAMS: readonly TeamKey[] = ['home', 'away'];
const round1 = (n: number) => Math.round(n * 10) / 10 || 0;

function asGame(b: Branch): GameDraft {
  return { n: b.game, blueTeam: b.blueTeam, actions: b.actions, roles: b.roles, winner: null };
}

function readBranch(branch: Branch, ctx: CompareContext) {
  const game = asGame(branch);
  const picks = gamePicks(game);
  const evals = {
    blue: evaluateSide(picks.blue, game.roles.blue, 'blue', teamOnSide(game, 'blue')),
    red: evaluateSide(picks.red, game.roles.red, 'red', teamOnSide(game, 'red')),
  };
  const carriesTo = ctx.mode !== 'standard' && branch.game < ctx.format ? branch.game + 1 : null;
  const burns: Burn[] = carriesTo ? TEAMS.flatMap((by) => picksByTeam(game, by).map((id) => ({ champ: id, by }))) : [];
  return { game, evals, blueEdge: evals.blue.composite - evals.red.composite, carriesTo, burns };
}

type Read = ReturnType<typeof readBranch>;

function teamDiff(team: TeamKey, a: Read, b: Read): TeamDiff {
  const read = (r: Read) => {
    const side = sideOfTeam(r.game, team);
    const mine = r.evals[side];
    return { damage: damageProfile(mine.picks), curve: mine.curve, peak: powerWindow(mine.curve, r.evals[otherSide(side)].curve) };
  };
  const x = read(a);
  const y = read(b);
  return {
    team,
    damage: {
      a: x.damage,
      b: y.damage,
      delta: x.damage && y.damage ? { ad: y.damage.ad - x.damage.ad, ap: y.damage.ap - x.damage.ap, trueDmg: y.damage.trueDmg - x.damage.trueDmg } : null,
    },
    spikes: {
      a: x.curve,
      b: y.curve,
      delta: x.curve && y.curve ? { early: round1(y.curve.early - x.curve.early), mid: round1(y.curve.mid - x.curve.mid), late: round1(y.curve.late - x.curve.late) } : null,
    },
    peak: { a: x.peak, b: y.peak },
  };
}

/**
 * Diff branch B against branch A: draft edge, picks by role, damage split, spike
 * peak and what each one costs in later games under the series' Fearless mode.
 * `scoutProfile` is the opponent; `ctx` supplies our pools and the locks from
 * the games before each branch. Branches may sit at different draft slots.
 */
export function compareBranches(branchA: Branch, branchB: Branch, scoutProfile: TeamProfile, ctx: CompareContext): BranchDiff {
  const a = readBranch(branchA, ctx);
  const b = readBranch(branchB, ctx);
  const perspective = teamOnSide(a.game, 'blue');
  const edgeFor = (r: Read) => round1(teamOnSide(r.game, 'blue') === perspective ? r.blueEdge : -r.blueEdge);
  const line = (branch: Branch, r: Read): BranchLine => ({
    id: branch.id,
    label: branch.label,
    game: branch.game,
    step: branch.actions.length,
    blueTeam: branch.blueTeam,
    edge: edgeFor(r),
    carriesTo: r.carriesTo,
  });

  const picks: RoleDiff[] = TEAMS.flatMap((team) =>
    ROLES.map((role) => ({
      team,
      role,
      a: branchA.roles[sideOfTeam(a.game, team)][role] ?? null,
      b: branchB.roles[sideOfTeam(b.game, team)][role] ?? null,
    })),
  );

  const bansOf = (r: Read) => [...gameBans(r.game).blue, ...gameBans(r.game).red];
  const bansA = bansOf(a);
  const bansB = bansOf(b);

  // Hard Fearless locks a pick for both teams; Soft only for the team that made it.
  const burnKey = (x: Burn) => (ctx.mode === 'soft' ? `${x.by}:${x.champ}` : x.champ);
  const keysA = new Set(a.burns.map(burnKey));
  const keysB = new Set(b.burns.map(burnKey));
  const onlyA = a.burns.filter((x) => !keysB.has(burnKey(x)));
  const onlyB = b.burns.filter((x) => !keysA.has(burnKey(x)));

  const pools: PoolDiff[] = TEAMS.flatMap((team) => {
    const roster = (team === 'home' ? ctx.home : scoutProfile).roster;
    return ROLES.flatMap((role) => {
      const player = roster.find((p) => p.role === role);
      if (!player) return [];
      const count = (branch: Branch, r: Read): PoolCount => {
        const locked = fearlessLocks(ctx, branch.game - 1, team);
        const burned = new Set(r.burns.filter((x) => ctx.mode === 'hard' || x.by === team).map((x) => x.champ));
        const open = player.pool.filter((e) => !locked.has(e.champ));
        return { before: open.length, after: open.filter((e) => !burned.has(e.champ)).length };
      };
      return [{ team, role, player: player.handle, a: count(branchA, a), b: count(branchB, b) }];
    });
  });

  return {
    identical:
      branchA.game === branchB.game &&
      branchA.blueTeam === branchB.blueTeam &&
      branchA.actions.join() === branchB.actions.join() &&
      picks.every((p) => p.a === p.b),
    sameStep: branchA.actions.length === branchB.actions.length,
    perspective,
    a: line(branchA, a),
    b: line(branchB, b),
    edgeDelta: round1(edgeFor(b) - edgeFor(a)),
    picks,
    bans: { onlyA: bansA.filter((id) => !bansB.includes(id)), onlyB: bansB.filter((id) => !bansA.includes(id)) },
    teams: TEAMS.map((team) => teamDiff(team, a, b)),
    burns: { onlyA, onlyB, shared: a.burns.length - onlyA.length },
    pools,
  };
}

// ── One-click comparison: current line vs an alternate ──────────────────────

/**
 * The same draft as `line` up to our first pick at or after slot `from` (on a
 * finished draft, our last pick). From there our team takes its best option that
 * `line` did not use; every other slot repeats `line` when that is still legal.
 */
export function alternateLine(line: Series, from: number): Series {
  const game = activeGame(line);
  const ourSide = sideOfTeam(game, 'home');
  const ourSlots = DRAFT_SEQUENCE.filter((s) => s.kind === 'pick' && s.side === ourSide).map((s) => s.index);
  const pivot = ourSlots.find((i) => i >= from) ?? ourSlots[ourSlots.length - 1];
  const used = new Set(game.actions);
  let s = line;
  while (activeGame(s).actions.length > pivot) s = undo(s);
  for (let i = activeGame(s).actions.length; i < game.actions.length; i++) {
    const slot = DRAFT_SEQUENCE[i];
    const next =
      slot.kind === 'pick' && slot.side === ourSide
        ? recommend(s, CHAMPIONS.length).find((r) => !used.has(r.champ))?.champ
        : canAct(s, game.actions[i]).ok
          ? game.actions[i]
          : undefined;
    s = act(s, next ?? recommendNextSlot(s)!.champ);
  }
  return s;
}

/** A short label from the picks of ours that `line` makes and `other` does not. */
function pickLabel(line: GameDraft, other: GameDraft): string {
  const theirs = picksByTeam(other, 'home');
  const only = picksByTeam(line, 'home').filter((id) => !theirs.includes(id));
  if (!only.length) return 'Current line';
  return `${only.slice(0, 2).map((id) => champ(id).short).join(' + ')}${only.length > 2 ? ` +${only.length - 2}` : ''}`;
}

function sameDraft(b: Branch, g: GameDraft): boolean {
  return (
    b.game === g.n &&
    b.blueTeam === g.blueTeam &&
    b.actions.join() === g.actions.join() &&
    ROLES.every((r) => b.roles.blue[r] === g.roles.blue[r] && b.roles.red[r] === g.roles.red[r])
  );
}

/** Save `line`'s active draft as a branch of `series`, reusing an identical one. */
export function saveLineBranch(series: Series, line: Series, label: string): { series: Series; id: string } {
  const existing = series.branches.find((b) => sameDraft(b, activeGame(line)));
  if (existing) return { series, id: existing.id };
  const { branches } = saveBranch({ ...line, branches: series.branches }, label);
  return { series: { ...series, branches }, id: branches[branches.length - 1].id };
}

export interface ComparisonPair {
  series: Series;
  /** Branch ids: A is the current line, B is what it is compared against. */
  a: string;
  b: string;
}

/**
 * "Save Current + Compare Alternate". Saves the current draft, played out with
 * the #1 recommendation if unfinished, and pairs it with the one branch already
 * saved if that diverges from it, or else with a generated alternate. The draft
 * on the board is not touched.
 */
export function saveComparisonPair(series: Series): ComparisonPair {
  const line = autoFill(series);
  const main = activeGame(line);
  const lone = series.branches.length === 1 ? series.branches[0] : null;
  const rival =
    lone && lone.game === main.n && lone.blueTeam === main.blueTeam && lone.actions.some((id, i) => id !== main.actions[i]) ? lone : null;
  const alt = rival ? null : alternateLine(line, activeGame(series).actions.length);
  const other = rival ? asGame(rival) : activeGame(alt!);
  const a = saveLineBranch(series, line, pickLabel(main, other));
  if (!alt) return { series: a.series, a: a.id, b: rival!.id };
  const b = saveLineBranch(a.series, alt, pickLabel(other, main));
  return { series: b.series, a: a.id, b: b.id };
}
