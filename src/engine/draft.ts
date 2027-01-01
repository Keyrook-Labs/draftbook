import { CHAMPION_MAP, champ, isChampion } from '../data/champions';
import { seatPick } from './flex';
import {
  ROLES,
  type ActionKind,
  type Branch,
  type DraftStep,
  type FearlessMode,
  type GameDraft,
  type Role,
  type RoleMap,
  type RolesBefore,
  type Series,
  type Side,
  type TeamKey,
  type TeamProfile,
} from './types';

/**
 * DRAFTBOOK draft engine. Pure, deterministic and immutable: every operation
 * returns a new Series and never mutates its input.
 */

export class DraftError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DraftError';
  }
}

// ── Tournament sequence ─────────────────────────────────────────────────────

const RAW_SEQUENCE: [Side, 'ban' | 'pick', string][] = [
  ['blue', 'ban', 'BB1'], ['red', 'ban', 'RB1'], ['blue', 'ban', 'BB2'],
  ['red', 'ban', 'RB2'], ['blue', 'ban', 'BB3'], ['red', 'ban', 'RB3'],
  ['blue', 'pick', 'BP1'], ['red', 'pick', 'RP1'], ['red', 'pick', 'RP2'],
  ['blue', 'pick', 'BP2'], ['blue', 'pick', 'BP3'], ['red', 'pick', 'RP3'],
  ['red', 'ban', 'RB4'], ['blue', 'ban', 'BB4'], ['red', 'ban', 'RB5'], ['blue', 'ban', 'BB5'],
  ['red', 'pick', 'RP4'], ['blue', 'pick', 'BP4'], ['blue', 'pick', 'BP5'], ['red', 'pick', 'RP5'],
];

function phaseOf(i: number): DraftStep['phase'] {
  if (i < 6) return 'Ban Phase 1';
  if (i < 12) return 'Pick Phase 1';
  if (i < 16) return 'Ban Phase 2';
  return 'Pick Phase 2';
}

export const DRAFT_SEQUENCE: readonly DraftStep[] = RAW_SEQUENCE.map(([side, kind, label], index) => ({
  index,
  side,
  kind,
  label,
  phase: phaseOf(index),
}));

export const DRAFT_LENGTH = DRAFT_SEQUENCE.length; // 20

export function currentStep(game: GameDraft): DraftStep | null {
  return DRAFT_SEQUENCE[game.actions.length] ?? null;
}

export function isComplete(game: GameDraft): boolean {
  return game.actions.length >= DRAFT_LENGTH;
}

// ── Teams & sides ───────────────────────────────────────────────────────────

export const other = (t: TeamKey): TeamKey => (t === 'home' ? 'away' : 'home');
export const otherSide = (s: Side): Side => (s === 'blue' ? 'red' : 'blue');

export function teamOnSide(game: GameDraft, side: Side): TeamKey {
  return side === 'blue' ? game.blueTeam : other(game.blueTeam);
}

export function sideOfTeam(game: GameDraft, team: TeamKey): Side {
  return game.blueTeam === team ? 'blue' : 'red';
}

export function teamProfile(series: Series, team: TeamKey): TeamProfile {
  return team === 'home' ? series.home : series.away;
}

export function activeGame(series: Series): GameDraft {
  return series.games[series.active];
}

/** Team that is on the clock in the active game (null when the draft is complete). */
export function actingTeam(series: Series): TeamKey | null {
  const g = activeGame(series);
  const s = currentStep(g);
  return s ? teamOnSide(g, s.side) : null;
}

// ── Game helpers ────────────────────────────────────────────────────────────

export function emptyGame(n: number, blueTeam: TeamKey): GameDraft {
  return { n, blueTeam, actions: [], roles: { blue: {}, red: {} }, winner: null };
}

export interface SidePicks {
  blue: string[];
  red: string[];
}

export function gamePicks(game: Pick<GameDraft, 'actions'>): SidePicks {
  const out: SidePicks = { blue: [], red: [] };
  game.actions.forEach((id, i) => {
    const s = DRAFT_SEQUENCE[i];
    if (s.kind === 'pick') out[s.side].push(id);
  });
  return out;
}

export function gameBans(game: GameDraft): SidePicks {
  const out: SidePicks = { blue: [], red: [] };
  game.actions.forEach((id, i) => {
    const s = DRAFT_SEQUENCE[i];
    if (s.kind === 'ban') out[s.side].push(id);
  });
  return out;
}

export function picksByTeam(game: GameDraft, team: TeamKey): string[] {
  return gamePicks(game)[sideOfTeam(game, team)];
}

export function usedInGame(game: GameDraft): Set<string> {
  return new Set(game.actions);
}

/** Draft step label at which a champion was taken in this game (e.g. "BP2"). */
export function stepLabelOf(game: GameDraft, champId: string): string | null {
  const i = game.actions.indexOf(champId);
  return i >= 0 ? DRAFT_SEQUENCE[i].label : null;
}

// ── Fearless lockouts ───────────────────────────────────────────────────────

export interface LockInfo {
  /** Game number (1-based) in which the champion was first picked. */
  game: number;
  /** Team that picked it. */
  by: TeamKey;
}

/**
 * Champions locked for `team` in game index `gi` (0-based) under the series mode.
 *  - hard: every champion picked by either team in an earlier game
 *  - soft: only champions `team` itself picked in an earlier game
 *  - standard: nothing is locked
 */
export function fearlessLocks(series: Pick<Series, 'mode' | 'games'>, gi: number, team: TeamKey): Map<string, LockInfo> {
  const out = new Map<string, LockInfo>();
  if (series.mode === 'standard') return out;
  for (let k = 0; k < gi && k < series.games.length; k++) {
    const g = series.games[k];
    const picks = gamePicks(g);
    for (const side of ['blue', 'red'] as const) {
      const by = teamOnSide(g, side);
      if (series.mode === 'soft' && by !== team) continue;
      for (const id of picks[side]) if (!out.has(id)) out.set(id, { game: g.n, by });
    }
  }
  return out;
}

/** Earliest earlier-game pick of a champion regardless of mode (for badges). */
export function priorPick(series: Series, gi: number, champId: string): LockInfo | null {
  for (let k = 0; k < gi && k < series.games.length; k++) {
    const g = series.games[k];
    const picks = gamePicks(g);
    for (const side of ['blue', 'red'] as const) {
      if (picks[side].includes(champId)) return { game: g.n, by: teamOnSide(g, side) };
    }
  }
  return null;
}

export interface LockProvenance extends LockInfo {
  champ: string;
  /** Side the picking team was on in that game. */
  side: Side;
  /** Draft slot of the original pick, e.g. "BP1". */
  step: string;
  /** Role the champion ended that game in (after any flex swap). */
  role: Role | null;
  player: string | null;
  /** "Locked · Game 1 · Blue Side (Cloud9) · Hard Fearless" */
  label: string;
  /** Who cannot pick it from here on. */
  effect: string;
}

/** Where a Fearless lock on `champId` for `team` in game `gi` came from, or null if it is not locked. */
export function lockProvenance(series: Series, gi: number, team: TeamKey, champId: string): LockProvenance | null {
  const lock = fearlessLocks(series, gi, team).get(champId);
  if (!lock) return null;
  const game = series.games[lock.game - 1];
  const side = sideOfTeam(game, lock.by);
  const role = roleOf(game.roles[side], champId);
  const soft = series.mode === 'soft';
  return {
    ...lock,
    champ: champId,
    side,
    step: stepLabelOf(game, champId) ?? '',
    role,
    player: teamProfile(series, lock.by).roster.find((p) => p.role === role)?.handle ?? null,
    label: `Locked · Game ${lock.game} · ${side === 'blue' ? 'Blue' : 'Red'} Side (${teamProfile(series, lock.by).name}) · ${soft ? 'Soft' : 'Hard'} Fearless`,
    effect: soft ? `${teamProfile(series, lock.by).tag} cannot pick it again this series` : 'Neither team can pick it again this series',
  };
}

export function isLockedFor(series: Series, gi: number, team: TeamKey, champId: string): boolean {
  return fearlessLocks(series, gi, team).has(champId);
}

/** Can `team` still pick this champion in game `gi` (ignoring the current game's own usage)? */
export function pickableBy(series: Series, gi: number, team: TeamKey, champId: string): boolean {
  return !isLockedFor(series, gi, team, champId);
}

// ── Validation ──────────────────────────────────────────────────────────────

export interface ActCheck {
  ok: boolean;
  reason?: string;
}

/**
 * The earlier-game lock that forbids a move. A pick needs the champion open to
 * the picking team, a ban needs it open to the team it denies.
 */
function lockOn(series: Pick<Series, 'mode' | 'games'>, gi: number, actor: TeamKey, kind: ActionKind, champId: string): LockInfo | undefined {
  return fearlessLocks(series, gi, kind === 'pick' ? actor : other(actor)).get(champId);
}

/** A champion that a later game uses although an earlier pick locks it. */
export interface FearlessConflict {
  champ: string;
  /** Game number whose pick creates the lock. */
  lockedIn: number;
  /** Team the champion is locked for (both teams under Hard: the one that picked it). */
  by: TeamKey;
  /** Later game number that picks or bans it anyway. */
  usedIn: number;
  kind: ActionKind;
}

/** Every move the series' Fearless mode forbids, in draft order. A series with none replays cleanly. */
export function fearlessConflicts(series: Pick<Series, 'mode' | 'games'>): FearlessConflict[] {
  return series.games.flatMap((g, gi) =>
    g.actions.flatMap((champId, i) => {
      const { side, kind } = DRAFT_SEQUENCE[i];
      const lock = lockOn(series, gi, teamOnSide(g, side), kind, champId);
      return lock ? [{ champ: champId, lockedIn: lock.game, by: lock.by, usedIn: g.n, kind }] : [];
    }),
  );
}

/**
 * The later game that a pick of `champId` by `team` in game `gi` would make
 * illegal, or null. Locks carry forward, so redrafting an earlier game cannot
 * take what a later one already uses.
 */
export function laterUse(series: Pick<Series, 'mode' | 'games'>, gi: number, team: TeamKey, champId: string): FearlessConflict | null {
  if (series.mode === 'standard') return null;
  for (const g of series.games.slice(gi + 1)) {
    const i = g.actions.indexOf(champId);
    if (i < 0) continue;
    const { side, kind } = DRAFT_SEQUENCE[i];
    const actor = teamOnSide(g, side);
    // The team that later move needs the champion to stay open for.
    const needs = kind === 'pick' ? actor : other(actor);
    if (series.mode === 'hard' || needs === team) return { champ: champId, lockedIn: series.games[gi].n, by: team, usedIn: g.n, kind };
  }
  return null;
}

/** A command refused to protect the series, with the reasons. The desk shows it as a notice. */
export class RefusalError extends DraftError {
  readonly title: string;
  readonly lines: string[];
  readonly hint: string;
  constructor(title: string, lines: string[], hint: string) {
    super(`${title}: ${lines.join('; ')}`);
    this.name = 'RefusalError';
    this.title = title;
    this.lines = lines;
    this.hint = hint;
  }
}

/** A command refused because its result would break Fearless. */
export class FearlessConflictError extends RefusalError {
  readonly conflicts: FearlessConflict[];
  constructor(title: string, lines: string[], hint: string, conflicts: FearlessConflict[]) {
    super(title, lines, hint);
    this.name = 'FearlessConflictError';
    this.conflicts = conflicts;
  }
}

const MODE_NAMES: Record<FearlessMode, string> = { hard: 'Hard Fearless', soft: 'Soft Fearless', standard: 'Standard' };

const gameList = (games: Iterable<number>): string => {
  const names = [...games].sort((a, b) => a - b).map((n) => `G${n}`);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

/** "Orianna played in both G1 and G2": one line per champion, per team under Soft. */
function describeSwitch(series: Series, conflicts: FearlessConflict[]): string[] {
  const soft = series.mode === 'soft';
  const rows = new Map<string, { champ: string; by: TeamKey; picked: Set<number>; banned: Set<number> }>();
  for (const c of conflicts) {
    const key = soft ? `${c.by}:${c.champ}` : c.champ;
    const row = rows.get(key) ?? { champ: c.champ, by: c.by, picked: new Set<number>(), banned: new Set<number>() };
    row.picked.add(c.lockedIn);
    (c.kind === 'pick' ? row.picked : row.banned).add(c.usedIn);
    rows.set(key, row);
  }
  return [...rows.values()].map((r) => {
    const name = champ(r.champ).name;
    const when = `${r.picked.size === 2 ? 'both ' : ''}${gameList(r.picked)}`;
    const played = soft ? `${teamProfile(series, r.by).tag} played ${name} in ${when}` : `${name} played in ${when}`;
    if (!r.banned.size) return played;
    const banner = soft ? `${teamProfile(series, other(r.by)).tag} banned it` : 'banned';
    return `${played}, ${banner} in ${gameList(r.banned)}`;
  });
}

/** Why a branch for game `n` no longer fits the rest of the series. */
function describeBranch(series: Series, n: number, conflicts: FearlessConflict[]): string[] {
  return conflicts.map((c) => {
    const name = champ(c.champ).name;
    if (c.usedIn !== n) return `${name} is already ${c.kind === 'pick' ? 'picked' : 'banned'} in G${c.usedIn}`;
    const team = series.mode === 'soft' ? ` for ${teamProfile(series, c.by).tag}` : '';
    return `${name} is ${c.kind === 'pick' ? '' : 'banned in this branch but '}Fearless-locked${team} (picked in G${c.lockedIn})`;
  });
}

export function canAct(series: Series, champId: string): ActCheck {
  if (!isChampion(champId)) return { ok: false, reason: `Unknown champion "${champId}"` };
  const g = activeGame(series);
  const step = currentStep(g);
  if (!step) return { ok: false, reason: `Game ${g.n} draft is complete` };
  if (g.actions.includes(champId)) return { ok: false, reason: `${champ(champId).name} already used in Game ${g.n}` };
  const actor = teamOnSide(g, step.side);
  const lock = lockOn(series, series.active, actor, step.kind, champId);
  if (lock) {
    const why = step.kind === 'pick' ? `is Fearless-locked (picked in G${lock.game})` : 'is already Fearless-locked for the opponent';
    return { ok: false, reason: `${champ(champId).name} ${why}` };
  }
  const later = step.kind === 'pick' ? laterUse(series, series.active, actor, champId) : null;
  if (later) {
    const why = `is already ${later.kind === 'pick' ? 'picked' : 'banned'} in G${later.usedIn}, so G${g.n} cannot take it`;
    return { ok: false, reason: `${champ(champId).name} ${why}` };
  }
  return { ok: true };
}

// ── Role assignment ─────────────────────────────────────────────────────────

export function autoRole(map: RoleMap, champId: string): Role {
  const c = champ(champId);
  for (const r of c.roles) if (!map[r]) return r;
  for (const r of ROLES) if (!map[r]) return r;
  throw new DraftError('No open role left on this side');
}

export function roleOf(map: RoleMap, champId: string): Role | null {
  for (const r of ROLES) if (map[r] === champId) return r;
  return null;
}

/**
 * The side's role map once `champId` joins it. Flex teammates move over when
 * that keeps everyone on a listed role; otherwise it takes the first open one.
 */
export function placePick(map: RoleMap, champId: string): RoleMap {
  return seatPick(map, champId) ?? { ...map, [autoRole(map, champId)]: champId };
}

/** The roles the draft alone gives these picks, with no coach moves. */
const autoLineup = (picks: string[]): RoleMap => picks.reduce(placePick, {} as RoleMap);

const sameRoles = (a: RoleMap, b: RoleMap): boolean => ROLES.every((r) => a[r] === b[r]);

/**
 * The role map with the latest pick `champId` taken back. `rest` are the side's
 * earlier picks and `before` the lineup the pick found. A teammate still where
 * the pick left it goes back; one the coach has moved since stays put.
 */
function unplacePick(map: RoleMap, rest: string[], before: RoleMap, champId: string): RoleMap {
  const after = placePick(before, champId);
  const out: RoleMap = {};
  for (const id of rest) {
    const now = roleOf(map, id);
    const role = now === roleOf(after, id) ? roleOf(before, id) : now;
    if (!role || out[role]) {
      // Both cannot be honoured, so the board stays as the coach has it.
      const kept = { ...map };
      const taken = roleOf(map, champId);
      if (taken) delete kept[taken];
      return kept;
    }
    out[role] = id;
  }
  return out;
}

/** `rolesBefore` as a spreadable field, left out entirely when nothing is recorded. */
const rolesBeforeField = (kept: RolesBefore | undefined) => (kept && Object.keys(kept).length ? { rolesBefore: { ...kept } } : {});

/**
 * The recorded lineups of a loaded draft that still fit it. They only guide
 * Undo, so one that does not fit is dropped rather than refusing the file.
 */
function fittingRolesBefore(actions: string[], raw: unknown): RolesBefore | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: RolesBefore = {};
  for (const [key, map] of Object.entries(raw)) {
    const i = Number(key);
    const step = DRAFT_SEQUENCE[i];
    if (!step || step.kind !== 'pick' || i >= actions.length || !validRoleMap(map)) continue;
    const earlier = actions.slice(0, i).filter((_, k) => DRAFT_SEQUENCE[k].kind === 'pick' && DRAFT_SEQUENCE[k].side === step.side);
    if (Object.values(map).sort().join() === earlier.sort().join()) out[i] = map;
  }
  return out;
}

// ── Immutable update helpers ────────────────────────────────────────────────

function cloneGame(g: GameDraft): GameDraft {
  return {
    ...g,
    actions: [...g.actions],
    roles: { blue: { ...g.roles.blue }, red: { ...g.roles.red } },
    ...rolesBeforeField(g.rolesBefore),
  };
}

function withGame(series: Series, gi: number, fn: (g: GameDraft) => GameDraft): Series {
  const games = series.games.map((g, i) => (i === gi ? fn(cloneGame(g)) : g));
  return { ...series, games };
}

// ── Commands ────────────────────────────────────────────────────────────────

/** Lock a champion into the active slot (ban or pick). Throws DraftError if illegal. */
export function act(series: Series, champId: string): Series {
  const check = canAct(series, champId);
  if (!check.ok) throw new DraftError(check.reason ?? 'Illegal action');
  return withGame(series, series.active, (g) => {
    const step = DRAFT_SEQUENCE[g.actions.length];
    if (step.kind === 'pick') {
      const before = g.roles[step.side];
      if (!sameRoles(before, autoLineup(gamePicks(g)[step.side]))) g.rolesBefore = { ...g.rolesBefore, [step.index]: before };
      g.roles[step.side] = placePick(before, champId);
    }
    g.actions.push(champId);
    return g;
  });
}

/** Step back one draft action in the active game. */
export function undo(series: Series): Series {
  const g0 = activeGame(series);
  if (g0.actions.length === 0) return series;
  return withGame(series, series.active, ({ rolesBefore, ...g }) => {
    const idx = g.actions.length - 1;
    const step = DRAFT_SEQUENCE[idx];
    const id = g.actions.pop() as string;
    const { [idx]: recorded, ...earlier } = rolesBefore ?? {};
    if (step.kind === 'pick') {
      const rest = gamePicks(g)[step.side];
      g.roles[step.side] = unplacePick(g.roles[step.side], rest, recorded ?? autoLineup(rest), id);
    }
    g.winner = null;
    return { ...g, ...rolesBeforeField(earlier) };
  });
}

/** Swap which team plays Blue side in the active game. Only legal before the first action. */
export function swapSides(series: Series): Series {
  const g0 = activeGame(series);
  if (g0.actions.length > 0) throw new DraftError('Side swap is only allowed before the first ban');
  return withGame(series, series.active, (g) => ({ ...g, blueTeam: other(g.blueTeam) }));
}

/** Swap the champions assigned to two roles on one side (flex role assignment). */
export function swapRoles(series: Series, side: Side, a: Role, b: Role, gi = series.active): Series {
  if (a === b) return series;
  return withGame(series, gi, (g) => {
    const m = g.roles[side];
    const ca = m[a];
    const cb = m[b];
    if (cb) m[a] = cb; else delete m[a];
    if (ca) m[b] = ca; else delete m[b];
    return g;
  });
}

/** Change the Fearless mode. Refused when a drafted game would break the new rules. */
export function setMode(series: Series, mode: FearlessMode): Series {
  const next = { ...series, mode };
  const conflicts = fearlessConflicts(next);
  if (conflicts.length) {
    const hint = `Still on ${MODE_NAMES[series.mode]}. Redraft the later game to switch.`;
    throw new FearlessConflictError(`Cannot switch to ${MODE_NAMES[mode]}`, describeSwitch(next, conflicts), hint, conflicts);
  }
  return next;
}

export function setFormat(series: Series, format: 3 | 5): Series {
  if (format === series.format) return series;
  let games = series.games;
  if (format === 5) {
    games = [...games];
    while (games.length < 5) {
      const prev = games[games.length - 1];
      games.push(emptyGame(games.length + 1, other(prev.blueTeam)));
    }
  } else {
    // A Bo3 has no Game 4 or 5, so switching must never take a draft or a result with it.
    const used = games.slice(3).filter((g) => g.actions.length > 0 || g.winner);
    if (used.length) {
      const hint = `Still on Bo5, nothing was removed. To switch, undo (Z) ${gameList(used.map((g) => g.n))} back to empty.`;
      throw new RefusalError('Cannot switch to Bo3', used.map((g) => describeGame(series, g)), hint);
    }
    games = games.slice(0, 3);
  }
  return { ...series, format, games, active: Math.min(series.active, format - 1) };
}

/** "G4 has 10 bans, 10 picks, ICL win": what a game holds. */
function describeGame(series: Series, g: GameDraft): string {
  const bans = g.actions.filter((_, i) => DRAFT_SEQUENCE[i].kind === 'ban').length;
  const count = (n: number, noun: string) => (n ? [`${n} ${noun}${n === 1 ? '' : 's'}`] : []);
  const result = g.winner ? [`${teamProfile(series, g.winner).tag} win`] : [];
  return `G${g.n} has ${[...count(bans, 'ban'), ...count(g.actions.length - bans, 'pick'), ...result].join(', ')}`;
}

export function setActive(series: Series, gi: number): Series {
  if (gi < 0 || gi >= series.games.length) throw new DraftError(`No game ${gi + 1} in this series`);
  return { ...series, active: gi };
}

export function setWinner(series: Series, gi: number, winner: TeamKey | null): Series {
  const g = series.games[gi];
  if (winner && !isComplete(g)) throw new DraftError('Finish the draft before recording a result');
  return withGame(series, gi, (x) => ({ ...x, winner }));
}

export function seriesScore(series: Series): Record<TeamKey, number> {
  const s = { home: 0, away: 0 };
  for (const g of series.games) if (g.winner) s[g.winner]++;
  return s;
}

export function winsNeeded(series: Series): number {
  return Math.ceil(series.format / 2);
}

// ── Branches ("what-if" snapshots) ──────────────────────────────────────────

export const MAX_BRANCHES = 4;

export function saveBranch(series: Series, label: string): Series {
  if (series.branches.length >= MAX_BRANCHES) throw new DraftError(`Up to ${MAX_BRANCHES} branches can be saved`);
  const g = activeGame(series);
  const next = series.branches.reduce((m, b) => Math.max(m, Number(b.id.replace(/\D/g, '')) || 0), 0) + 1;
  const branch: Branch = {
    id: `br-${next}`,
    label: label.trim() || `Branch ${String.fromCharCode(64 + next)}`,
    game: g.n,
    blueTeam: g.blueTeam,
    actions: [...g.actions],
    roles: { blue: { ...g.roles.blue }, red: { ...g.roles.red } },
    ...rolesBeforeField(g.rolesBefore),
  };
  return { ...series, branches: [...series.branches, branch] };
}

/**
 * Load a branch into its game and make that game active. The branch was legal
 * when saved, but games redrafted since may have taken its champions, so the
 * whole series is checked before anything changes.
 */
export function loadBranch(series: Series, id: string): Series {
  const b = series.branches.find((x) => x.id === id);
  if (!b) throw new DraftError(`Unknown branch ${id}`);
  const gi = series.games.findIndex((g) => g.n === b.game);
  if (gi < 0) throw new DraftError(`Branch targets Game ${b.game}, which is not in this series`);
  const s = withGame(series, gi, (g) => ({
    n: g.n,
    blueTeam: b.blueTeam,
    actions: [...b.actions],
    roles: { blue: { ...b.roles.blue }, red: { ...b.roles.red } },
    winner: null,
    ...rolesBeforeField(fittingRolesBefore(b.actions, b.rolesBefore)),
  }));
  const next = { ...s, active: gi };
  const title = `Cannot load “${b.label}” into G${b.game}`;
  const conflicts = fearlessConflicts(next);
  if (conflicts.length) {
    const hint = 'Your series is unchanged and the branch stays saved.';
    throw new FearlessConflictError(title, describeBranch(next, b.game, conflicts), hint, conflicts);
  }
  // Refuse now anything else the next reload would reject, such as a hand-edited branch.
  try {
    fromJSON(toJSON(next));
  } catch (e) {
    throw new DraftError(`${title}: ${(e as Error).message.replace('Invalid series JSON: ', '')}`);
  }
  return next;
}

export function deleteBranch(series: Series, id: string): Series {
  return { ...series, branches: series.branches.filter((b) => b.id !== id) };
}

// ── Construction ────────────────────────────────────────────────────────────

export interface SeriesInit {
  id: string;
  title: string;
  subtitle?: string;
  format: 3 | 5;
  mode?: FearlessMode;
  home: TeamProfile;
  away: TeamProfile;
  /** Which team is Blue in Game 1. Later games alternate by default. */
  firstBlue?: TeamKey;
  notes?: string;
}

export function createSeries(init: SeriesInit): Series {
  const first = init.firstBlue ?? 'home';
  const games: GameDraft[] = [];
  for (let i = 0; i < init.format; i++) games.push(emptyGame(i + 1, i % 2 === 0 ? first : other(first)));
  return {
    version: 1,
    id: init.id,
    title: init.title,
    subtitle: init.subtitle ?? '',
    format: init.format,
    mode: init.mode ?? 'hard',
    home: init.home,
    away: init.away,
    games,
    active: 0,
    branches: [],
    notes: init.notes ?? '',
  };
}

/** Replay a list of actions into game `gi` through the rules engine. */
export function playGame(series: Series, gi: number, actions: string[], winner: TeamKey | null = null): Series {
  let s = setActive(series, gi);
  s = withGame(s, gi, (g) => emptyGame(g.n, g.blueTeam));
  for (const a of actions) s = act(s, a);
  if (winner) s = setWinner(s, gi, winner);
  return s;
}

// ── JSON round-trip ─────────────────────────────────────────────────────────

export function toJSON(series: Series): string {
  return JSON.stringify(series, null, 2);
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new DraftError(`Invalid series JSON: ${msg}`);
}

function validRoleMap(m: unknown): m is RoleMap {
  if (!m || typeof m !== 'object') return false;
  return Object.entries(m as Record<string, unknown>).every(
    ([k, v]) => (ROLES as readonly string[]).includes(k) && isChampion(v),
  );
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const arrayOf = (v: unknown, ok: (x: unknown) => boolean): boolean => Array.isArray(v) && v.every(ok);
const TIERS: readonly string[] = ['Signature', 'Comfort', 'Pocket'];
const MACRO_KEYS = ['grubsPrio', 'firstDrakePrio', 'laneSwap', 'jgPathTop', 'heraldToTower'] as const;

/**
 * Every field the desk reads from a team profile. An imported file is persisted
 * and re-read on every boot, so a profile the UI cannot render must be refused
 * here, or one bad import blanks the desk on every reload.
 */
function validProfile(p: unknown): boolean {
  type Rec = Record<string, unknown>;
  const rec = (v: unknown): Rec | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : null);
  const poolEntry = (v: unknown) => {
    const e = rec(v);
    return !!e && isChampion(e.champ) && TIERS.includes(e.tier as string) && isNum(e.games) && isNum(e.winRate);
  };
  const player = (v: unknown) => {
    const pl = rec(v);
    return !!pl && (ROLES as readonly unknown[]).includes(pl.role) && typeof pl.handle === 'string' && arrayOf(pl.pool, poolEntry);
  };
  const ban = (v: unknown) => {
    const b = rec(v);
    return !!b && isChampion(b.champ) && isNum(b.rate);
  };
  const t = rec(p);
  const bans = rec(t?.bans);
  const m = rec(t?.macro);
  const src = t?.source === undefined ? undefined : rec(t.source);
  return (
    !!t && typeof t.name === 'string' && typeof t.tag === 'string' && arrayOf(t.roster, player) &&
    !!bans && arrayOf(bans.blue, ban) && arrayOf(bans.red, ban) &&
    !!m && MACRO_KEYS.every((k) => isNum(m[k])) && arrayOf(m.notes, (n) => typeof n === 'string') &&
    (m.missing === undefined || arrayOf(m.missing, (k) => (MACRO_KEYS as readonly unknown[]).includes(k))) &&
    (src === undefined || (!!src && (src.kind === 'pro-csv' || src.kind === 'grid-json') && isNum(src.games) && typeof src.label === 'string'))
  );
}

/**
 * Parse and fully validate a series. Every game is replayed through the rules
 * engine so an imported file can never smuggle an illegal Fearless state.
 */
export function fromJSON(text: string): Series {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new DraftError('Invalid series JSON: not parseable');
  }
  const s = raw as Series;
  assert(s && typeof s === 'object', 'root must be an object');
  assert(s.version === 1, 'unsupported version');
  assert(s.format === 3 || s.format === 5, 'format must be 3 or 5');
  assert(['hard', 'soft', 'standard'].includes(s.mode), 'bad mode');
  assert(Array.isArray(s.games) && s.games.length === s.format, 'games must match format');
  assert(s.home?.key === 'home' && s.away?.key === 'away', 'team profiles missing');
  assert(validProfile(s.home) && validProfile(s.away), 'team profile is incomplete (name, tag, roster, bans or macro)');
  assert([s.id, s.title, s.subtitle, s.notes].every((v) => typeof v === 'string'), 'series id, title, subtitle and notes must be text');
  assert(Number.isInteger(s.active) && s.active >= 0 && s.active < s.games.length, 'bad active game');
  assert(Array.isArray(s.branches) && s.branches.length <= MAX_BRANCHES, 'bad branches');

  let rebuilt: Series = { ...s, games: s.games.map((g, i) => emptyGame(i + 1, g.blueTeam === 'away' ? 'away' : 'home')) };
  s.games.forEach((g, i) => {
    assert(Array.isArray(g.actions) && g.actions.length <= DRAFT_LENGTH, `game ${i + 1} actions`);
    g.actions.forEach((a) => assert(isChampion(a), `unknown champion "${String(a)}"`));
    try {
      rebuilt = playGame(rebuilt, i, g.actions);
    } catch (e) {
      throw new DraftError(`Invalid series JSON: game ${i + 1}: ${(e as Error).message}`);
    }
    assert(validRoleMap(g.roles?.blue) && validRoleMap(g.roles?.red), `game ${i + 1} roles`);
    const picks = gamePicks(rebuilt.games[i]);
    for (const side of ['blue', 'red'] as const) {
      const assigned = Object.values(g.roles[side]).sort();
      assert(JSON.stringify(assigned) === JSON.stringify([...picks[side]].sort()), `game ${i + 1} ${side} roles mismatch`);
    }
    const winner = g.winner === 'home' || g.winner === 'away' ? g.winner : null;
    // Same rule as setWinner and share links: a result needs all 20 actions.
    assert(!winner || isComplete(rebuilt.games[i]), `game ${i + 1} has a result on an unfinished draft`);
    rebuilt = withGame(rebuilt, i, (x) => ({
      ...x,
      roles: { blue: { ...g.roles.blue }, red: { ...g.roles.red } },
      winner,
      ...rolesBeforeField(fittingRolesBefore(g.actions, g.rolesBefore)),
    }));
  });
  s.branches.forEach((b) => {
    assert(typeof b.id === 'string' && typeof b.label === 'string', 'branch id/label');
    assert(Number.isInteger(b.game) && b.game >= 1 && b.game <= 5 && (b.blueTeam === 'home' || b.blueTeam === 'away'), 'branch game');
    assert(Array.isArray(b.actions) && b.actions.length <= DRAFT_LENGTH && b.actions.every((a) => CHAMPION_MAP.has(a)), 'branch champion');
    assert(validRoleMap(b.roles?.blue) && validRoleMap(b.roles?.red), 'branch roles');
  });
  return { ...rebuilt, active: s.active };
}
