import { CHAMPIONS, champ } from '../data/champions';
import {
  DRAFT_SEQUENCE,
  DraftError,
  act,
  activeGame,
  canAct,
  currentStep,
  fearlessLocks,
  gamePicks,
  laterUse,
  other,
  otherSide,
  placePick,
  roleOf,
  sideOfTeam,
  teamOnSide,
  teamProfile,
} from './draft';
import { CONCEALMENT_POINTS, concealment, flexCounterAlert, previewFlex, seatPick, type FlexAlert, type FlexOption } from './flex';
import {
  ROLES,
  ROLE_NAMES,
  type Champion,
  type CompTag,
  type PoolTier,
  type Role,
  type RoleMap,
  type Series,
  type Side,
  type TeamKey,
} from './types';

/**
 * DRAFTBOOK macro evaluator. Every number here is produced by the transparent
 * formulas documented in docs_dev/METHODOLOGY.md. No randomness, no LLM.
 */

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

// ── Damage split ────────────────────────────────────────────────────────────

/** Share of a champion's damage that is physical. */
export function physShare(c: Champion): number {
  switch (c.damage) {
    case 'AD': return 0.9;
    case 'AP': return 0.1;
    default: return 0.5;
  }
}

/** How much a champion contributes to the team's damage profile. */
export function damageWeight(c: Champion): number {
  if (c.damage === 'UTIL') return 0.35;
  if (c.tags.includes('Frontline')) return 0.6;
  return 1;
}

export interface DamageSplit {
  physical: number;
  magic: number;
  flag: 'full-ad' | 'full-ap' | null;
}

export function damageSplit(ids: string[]): DamageSplit {
  if (ids.length === 0) return { physical: 50, magic: 50, flag: null };
  let w = 0;
  let p = 0;
  for (const id of ids) {
    const c = champ(id);
    w += damageWeight(c);
    p += damageWeight(c) * physShare(c);
  }
  const physical = Math.round((p / w) * 100);
  let flag: DamageSplit['flag'] = null;
  if (ids.length >= 3 && physical >= 75) flag = 'full-ad';
  if (ids.length >= 3 && physical <= 25) flag = 'full-ap';
  return { physical, magic: 100 - physical, flag };
}

/** Whole percentages that always add up to 100 (largest remainder). Input shares must sum to 1. */
function toPercents(shares: number[]): number[] {
  const exact = shares.map((s) => s * 100);
  const out = exact.map((v) => Math.floor(v + 1e-9));
  const order = exact.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const missing = 100 - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < missing; k++) out[order[k][1]]++;
  return out;
}

export interface DamageProfile {
  ad: number;
  ap: number;
  trueDmg: number;
}

/**
 * Three-way AD / AP / True split. Uses the same weights as `damageSplit`, and
 * carves each champion's true-damage share out of its AD and AP proportionally.
 */
export function damageProfile(ids: string[]): DamageProfile | null {
  if (ids.length === 0) return null;
  let w = 0;
  let ad = 0;
  let ap = 0;
  let td = 0;
  for (const id of ids) {
    const c = champ(id);
    const k = damageWeight(c);
    w += k;
    ad += k * (1 - c.trueShare) * physShare(c);
    ap += k * (1 - c.trueShare) * (1 - physShare(c));
    td += k * c.trueShare;
  }
  const [a, b, t] = toPercents([ad / w, ap / w, td / w]);
  return { ad: a, ap: b, trueDmg: t };
}

// ── Power spike curve ───────────────────────────────────────────────────────

export interface SpikeCurve {
  early: number;
  mid: number;
  late: number;
}

export function spikeCurve(ids: string[]): SpikeCurve | null {
  if (ids.length === 0) return null;
  const sum = { early: 0, mid: 0, late: 0 };
  for (const id of ids) {
    const s = champ(id).spikes;
    sum.early += s.early;
    sum.mid += s.mid;
    sum.late += s.late;
  }
  const n = ids.length;
  return { early: round1(sum.early / n), mid: round1(sum.mid / n), late: round1(sum.late / n) };
}

export type GamePhase = keyof SpikeCurve;

export interface PowerWindow {
  phase: GamePhase;
  /** Average spike lead over the other side in that phase; null when the other side has no picks yet. */
  lead: number | null;
}

/**
 * The phase where `mine` holds its largest spike lead over `theirs`. Without
 * enemy picks it is simply the peak phase. Null when there are no picks or no
 * phase with a lead of at least one point.
 */
export function powerWindow(mine: SpikeCurve | null, theirs: SpikeCurve | null): PowerWindow | null {
  if (!mine) return null;
  const phases: GamePhase[] = ['early', 'mid', 'late'];
  const margin = (p: GamePhase) => mine[p] - (theirs ? theirs[p] : 0);
  const phase = phases.reduce((best, p) => (margin(p) > margin(best) ? p : best));
  if (!theirs) return { phase, lead: null };
  const lead = Math.round(margin(phase));
  return lead >= 1 ? { phase, lead } : null;
}

// ── Objective win-condition radar ───────────────────────────────────────────

export interface Radar {
  grubs: number;
  drake: number;
  siege: number;
  sideLane: number;
}

/**
 * The Season 2026 (Patch 26.x) windows behind the radar, in axis order:
 * Voidgrubs spawn once at 8:00, Rift Herald at 15:00 and Baron Nashor at 20:00.
 * The desk shows `label` over `clock`, the stage sheet `row`, the report `name`.
 */
export const OBJECTIVES: readonly { axis: keyof Radar; label: string; clock: string; row: string; name: string }[] = [
  { axis: 'grubs', label: 'Voidgrubs', clock: '8:00 · set 7:45', row: 'Grubs 8:00 · set 7:45', name: 'Voidgrubs (8:00, setup 7:45)' },
  { axis: 'drake', label: '2-Drake', clock: 'Herald 15:00', row: '2-Drake · Herald 15:00', name: '2-Drake / Rift Herald (15:00)' },
  { axis: 'siege', label: 'Baron siege', clock: '20:00+', row: 'Baron 20:00+', name: 'Baron Siege (20:00+)' },
  { axis: 'sideLane', label: 'Side lane', clock: '1-3-1', row: 'Side 1-3-1', name: 'Side-lane 1-3-1' },
];

const GRUB_W: Record<Role, number> = { TOP: 1, JGL: 1.4, MID: 1, BOT: 0.5, SUP: 0.6 };
const DRAKE_W: Record<Role, number> = { TOP: 0.4, JGL: 1.2, MID: 0.8, BOT: 1.2, SUP: 1 };

function tagCount(ids: string[], tag: CompTag): number {
  return ids.reduce((n, id) => n + (champ(id).tags.includes(tag) ? 1 : 0), 0);
}

function roleOfIn(roles: RoleMap, id: string): Role {
  for (const r of ROLES) if (roles[r] === id) return r;
  return champ(id).roles[0];
}

function weightedMean(ids: string[], roles: RoleMap, w: Record<Role, number>, pick: (c: Champion) => number): number {
  let tw = 0;
  let tv = 0;
  for (const id of ids) {
    const k = w[roleOfIn(roles, id)];
    tw += k;
    tv += k * pick(champ(id));
  }
  return tw ? tv / tw : 0;
}

export function objectiveRadar(ids: string[], roles: RoleMap = {}): Radar {
  if (ids.length === 0) return { grubs: 0, drake: 0, siege: 0, sideLane: 0 };
  const curve = spikeCurve(ids) as SpikeCurve;
  const fill = Math.min(1, ids.length / 5);
  const grubs = 0.7 * weightedMean(ids, roles, GRUB_W, (c) => c.grubs) + 0.3 * curve.early;
  const drake = 0.7 * weightedMean(ids, roles, DRAKE_W, (c) => c.drake) + 0.3 * ((curve.early + curve.mid) / 2);
  const siegeTags = tagCount(ids, 'Poke') + 0.75 * tagCount(ids, 'Waveclear') + 0.5 * tagCount(ids, 'Frontline');
  const siege = 0.45 * curve.late + 0.55 * 100 * Math.min(1, siegeTags / (4 * fill || 1));
  const sideTags = tagCount(ids, 'Splitpush') + 0.4 * tagCount(ids, 'Waveclear') + 0.3 * tagCount(ids, 'Pick');
  const sideLane = 0.3 * curve.mid + 0.7 * 100 * Math.min(1, sideTags / (2.4 * fill || 1));
  return {
    grubs: Math.round(clamp(grubs)),
    drake: Math.round(clamp(drake)),
    siege: Math.round(clamp(siege)),
    sideLane: Math.round(clamp(sideLane)),
  };
}

// ── Comp cohesion ───────────────────────────────────────────────────────────

export interface CohesionItem {
  kind: 'strength' | 'need';
  label: string;
}

export function cohesion(ids: string[], roles: RoleMap = {}): CohesionItem[] {
  const out: CohesionItem[] = [];
  if (ids.length === 0) return out;
  const names = (tag: CompTag) => ids.filter((id) => champ(id).tags.includes(tag)).map((id) => champ(id).name);
  const engage = names('Engage');
  const front = names('Frontline');
  const wave = names('Waveclear');
  const peel = names('Peel');
  const hyper = names('Hypercarry');
  const pick = names('Pick');
  const poke = names('Poke');
  const split = names('Splitpush');
  const dmg = damageSplit(ids);
  const late = ids.length >= 3;

  if (engage.length) out.push({ kind: 'strength', label: `Primary engage: ${engage[0]}` });
  else if (late) out.push({ kind: 'need', label: 'Needs Primary Engage' });

  if (front.length) out.push({ kind: 'strength', label: `Frontline: ${front.join(', ')}` });
  else if (late) out.push({ kind: 'need', label: 'No frontline to absorb dive' });

  const mid = roles.MID;
  if (mid && !champ(mid).tags.includes('Waveclear')) out.push({ kind: 'need', label: 'No Safe Blind Mid Waveclear' });
  else if (!wave.length && late) out.push({ kind: 'need', label: 'No waveclear vs siege' });

  if (hyper.length && !peel.length && late) out.push({ kind: 'need', label: `${hyper[0]} has no peel` });
  if (dmg.flag === 'full-ad') out.push({ kind: 'need', label: `Full AD (${dmg.physical}% phys) — armor stack risk` });
  if (dmg.flag === 'full-ap') out.push({ kind: 'need', label: `Full AP (${dmg.magic}% magic) — MR stack risk` });

  if (pick.length >= 2 && engage.length) out.push({ kind: 'strength', label: 'Strong Pick + Reset Core' });
  if (poke.length >= 2) out.push({ kind: 'strength', label: 'Poke-siege identity' });
  if (split.length && wave.length >= 2) out.push({ kind: 'strength', label: '1-3-1 side-lane threat' });
  if (hyper.length && peel.length >= 2) out.push({ kind: 'strength', label: `Protect-the-${hyper[0]} shell` });
  return out;
}

// ── Side evaluation & draft edge ────────────────────────────────────────────

export interface SideEval {
  side: Side;
  team: TeamKey;
  picks: string[];
  damage: DamageSplit;
  curve: SpikeCurve | null;
  radar: Radar;
  cohesion: CohesionItem[];
  composite: number;
}

export interface DraftEval {
  blue: SideEval;
  red: SideEval;
  /** Positive = Blue ahead. */
  edge: number;
}

function composite(curve: SpikeCurve | null, radar: Radar, items: CohesionItem[]): number {
  if (!curve) return 0;
  const r = (radar.grubs + radar.drake + radar.siege + radar.sideLane) / 4;
  const sp = (curve.early + curve.mid + curve.late) / 3;
  const coh = items.length ? (100 * items.filter((i) => i.kind === 'strength').length) / items.length : 50;
  return round1(0.5 * r + 0.3 * sp + 0.2 * coh);
}

export function evaluateSide(ids: string[], roles: RoleMap, side: Side, team: TeamKey): SideEval {
  const curve = spikeCurve(ids);
  const radar = objectiveRadar(ids, roles);
  const items = cohesion(ids, roles);
  return { side, team, picks: ids, damage: damageSplit(ids), curve, radar, cohesion: items, composite: composite(curve, radar, items) };
}

export function evaluate(series: Series, gi = series.active): DraftEval {
  const g = series.games[gi];
  const p = gamePicks(g);
  const blue = evaluateSide(p.blue, g.roles.blue, 'blue', teamOnSide(g, 'blue'));
  const red = evaluateSide(p.red, g.roles.red, 'red', teamOnSide(g, 'red'));
  return { blue, red, edge: round1(blue.composite - red.composite) };
}

export interface DraftTrajectoryPoint {
  slot: string;
  side: Side;
  champId: string;
  edge: number;
  delta: number;
}

export interface DraftTrajectory {
  points: DraftTrajectoryPoint[];
  turningPoint: DraftTrajectoryPoint | null;
  finalEdge: number;
}

/**
 * Replay the active game's picks sequentially to chart Blue vs Red composite draft edge
 * after each lock and pinpoint the single pick with the largest swing (Draft Turning Point).
 */
export function draftEdgeTrajectory(series: Series, gi = series.active): DraftTrajectory {
  const g = series.games[gi];
  const blueTeam = teamOnSide(g, 'blue');
  const redTeam = teamOnSide(g, 'red');
  const bluePicks: string[] = [];
  const redPicks: string[] = [];
  let blueRoles: RoleMap = {};
  let redRoles: RoleMap = {};
  let prevEdge = 0;
  const points: DraftTrajectoryPoint[] = [];

  const BASELINE = 60;
  // Seat each pick where the coach has it on the board (flex swaps included), so the
  // last point equals the desk's Draft Edge. Auto-seating is only a fallback.
  const seat = (map: RoleMap, side: Side, champId: string): RoleMap => {
    const role = roleOf(g.roles[side], champId);
    return role && !map[role] ? { ...map, [role]: champId } : placePick(map, champId);
  };
  for (let idx = 0; idx < g.actions.length; idx++) {
    const step = DRAFT_SEQUENCE[idx];
    const champId = g.actions[idx];
    if (!step || !champId || step.kind !== 'pick') continue;
    if (step.side === 'blue') {
      bluePicks.push(champId);
      blueRoles = seat(blueRoles, 'blue', champId);
    } else {
      redPicks.push(champId);
      redRoles = seat(redRoles, 'red', champId);
    }
    const bEval = evaluateSide(bluePicks, blueRoles, 'blue', blueTeam);
    const rEval = evaluateSide(redPicks, redRoles, 'red', redTeam);
    // Before Red has made its first pick, compare BP1 against neutral meta baseline (60)
    // so an empty Red roster does not create a spurious +65 cliff on pick 1.
    const curEdge =
      redPicks.length === 0
        ? round1(bEval.composite - BASELINE)
        : bluePicks.length === 0
          ? round1(BASELINE - rEval.composite)
          : round1(bEval.composite - rEval.composite);
    const delta = round1(curEdge - prevEdge);
    points.push({ slot: step.label, side: step.side, champId, edge: curEdge, delta });
    prevEdge = curEdge;
  }

  let turningPoint: DraftTrajectoryPoint | null = null;
  const paired = points.length >= 2 ? points.slice(1) : points;
  for (const pt of paired) {
    if (!turningPoint || Math.abs(pt.delta) > Math.abs(turningPoint.delta)) {
      turningPoint = pt;
    }
  }
  return { points, turningPoint, finalEdge: prevEdge };
}

// ── Fearless pool status & depletion alerts ────────────────────────────────

export type PoolState = 'open' | 'locked' | 'banned' | 'picked' | 'taken';

export interface PoolChamp {
  champ: string;
  tier: PoolTier;
  state: PoolState;
  lockGame?: number;
}

export interface RolePool {
  role: Role;
  player: string;
  entries: PoolChamp[];
  /** Comfort champions still draftable by this team in this game. */
  open: number;
  total: number;
  /** Comfort champions not fearless-locked (still alive for the rest of the series). */
  alive: number;
  /** Tier-1 meta champions for this role not fearless-locked for this team. */
  tier1Open: number;
  tier1Total: number;
}

const TIER_ORDER: Record<PoolTier, number> = { Signature: 0, Comfort: 1, Pocket: 2 };
const TIER1_BY_ROLE = new Map(ROLES.map((role) => [role, CHAMPIONS.filter((c) => c.tier === 1 && c.roles.includes(role))]));
const COUNTERS_BY_CHAMP = new Map(CHAMPIONS.map((c) => [c.id, CHAMPIONS.filter((o) => o.counters.includes(c.id))]));

export function poolStatus(series: Series, team: TeamKey, gi = series.active): RolePool[] {
  const prof = teamProfile(series, team);
  const g = series.games[gi];
  const locks = fearlessLocks(series, gi, team);
  const picks = gamePicks(g);
  const mySide = sideOfTeam(g, team);
  const bans = new Set(g.actions.filter((_, i) => i < 6 || (i >= 12 && i < 16)));
  return ROLES.map((role) => {
    const player = prof.roster.find((p) => p.role === role);
    const entries: PoolChamp[] = (player?.pool ?? [])
      .slice()
      .sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier])
      .map((e) => {
        const lock = locks.get(e.champ);
        let state: PoolState = 'open';
        if (lock) state = 'locked';
        else if (picks[mySide].includes(e.champ)) state = 'picked';
        else if (bans.has(e.champ)) state = 'banned';
        else if (picks[mySide === 'blue' ? 'red' : 'blue'].includes(e.champ)) state = 'taken';
        return { champ: e.champ, tier: e.tier, state, lockGame: lock?.game };
      });
    const tier1 = TIER1_BY_ROLE.get(role)!;
    return {
      role,
      player: player?.handle ?? `${prof.tag} ${ROLE_NAMES[role]}`,
      entries,
      open: entries.filter((e) => e.state === 'open').length,
      total: entries.length,
      alive: entries.filter((e) => e.state !== 'locked').length,
      tier1Open: tier1.filter((c) => !locks.has(c.id)).length,
      tier1Total: tier1.length,
    };
  });
}

export interface DepletionAlert {
  team: TeamKey;
  side: Side;
  role: Role;
  open: number;
  severity: 'critical' | 'warn';
  text: string;
}

/** Roles whose comfort pool has two or fewer draftable champions left in the active game. */
export function depletionAlerts(series: Series, gi = series.active): DepletionAlert[] {
  const g = series.games[gi];
  const out: DepletionAlert[] = [];
  const bansLeft = DRAFT_SEQUENCE.slice(g.actions.length).some((s) => s.kind === 'ban');
  const nextGame = gi + 1 < series.games.length ? `G${gi + 2}` : null;
  for (const team of ['away', 'home'] as const) {
    const side = sideOfTeam(g, team);
    const picks = gamePicks(g)[side];
    const filled = new Set(ROLES.filter((r) => g.roles[side][r]));
    for (const rp of poolStatus(series, team, gi)) {
      if (filled.has(rp.role) || picks.length >= 5) continue;
      if (rp.open > 2) continue;
      const S = side === 'blue' ? 'Blue' : 'Red';
      const who = `${S} ${ROLE_NAMES[rp.role]}`;
      const sigComfort = rp.entries.filter((e) => e.state === 'open' && e.tier !== 'Pocket').length;
      const mine = team === 'home' ? ` (${teamProfile(series, team).tag})` : '';
      let text: string;
      if (rp.open === 0) {
        // Nothing left to ban or secure.
        text = `${who}${mine} comfort pool is empty — ${team === 'away' ? 'forced off-meta, no ban needed' : 'plan a flex or off-pool pick'}`;
      } else if (sigComfort === 0) {
        // Pool survival counts this as 0 left, so do not call a pocket pick comfort.
        const pockets = rp.entries.filter((e) => e.state === 'open').map((e) => champ(e.champ).name).join(', ');
        text = `${who}${mine} has no sig/comfort pick, only pocket ${pockets}`;
      } else {
        // A Pocket pick is not a comfort pick: count it apart when the pool holds both.
        const pockets = rp.open - sigComfort;
        const count = pockets ? `${sigComfort} sig/comfort (+${pockets} pocket)` : `${rp.open} pick${rp.open === 1 ? '' : 's'}`;
        if (team === 'home') {
          text = `${who}${mine} ${pockets ? `pool down to ${count}` : `comfort down to ${rp.open}`} — secure it early or flex-pick`;
        } else if (bansLeft) {
          text = `${who} ${pockets ? '' : 'comfort '}pool down to ${count} — pinch ban on ${side === 'red' ? 'B4/B5' : 'R4/R5'} forces off-meta`;
        } else {
          text = nextGame
            ? `${who} pool down to ${count} — bans closed; prep ${nextGame} pinch ban`
            : `${who} pool down to ${count} — bans closed; steal on pick to force off-meta`;
        }
      }
      out.push({ team, side, role: rp.role, open: rp.open, severity: rp.open <= 1 || (!bansLeft && sigComfort <= 1) ? 'critical' : 'warn', text });
    }
  }
  return out;
}

// ── Pinch-ban value ─────────────────────────────────────────────────────────

export const TIER_W: Record<PoolTier, number> = { Signature: 1, Comfort: 0.7, Pocket: 0.4 };

export interface Reason {
  label: string;
  value: number;
  /** The flex concealment line, which the coach panel shows first. */
  flex?: boolean;
  /** Pays off in a later game (burns or preserves the next game's pool), not this one. */
  carry?: boolean;
}

/**
 * How much banning `champId` hurts `target`'s remaining comfort pools in game `gi`.
 * pinch = Σ over target players with champ in pool: tierWeight × 2 / (remaining + 1)
 */
export function pinchValue(series: Series, target: TeamKey, champId: string, gi = series.active): { value: number; reasons: Reason[] } {
  const g = series.games[gi];
  const side = sideOfTeam(g, target);
  return pinchInPools(poolStatus(series, target, gi), g.roles[side], champId);
}

function pinchInPools(pools: RolePool[], roles: RoleMap, champId: string): { value: number; reasons: Reason[] } {
  let value = 0;
  const reasons: Reason[] = [];
  for (const rp of pools) {
    if (roles[rp.role]) continue;
    const e = rp.entries.find((x) => x.champ === champId);
    if (!e || e.state !== 'open') continue;
    const v = (TIER_W[e.tier] * 2) / (rp.open + 1);
    value += v;
    reasons.push({
      label: `Denies ${rp.player} ${e.tier.toLowerCase()} (${rp.role}) — ${rp.open} left`,
      value: round1(v * 40),
    });
  }
  return { value, reasons };
}

// ── Recommendations ─────────────────────────────────────────────────────────

export interface Recommendation {
  champ: string;
  kind: 'ban' | 'pick';
  role: Role | null;
  score: number;
  reasons: Reason[];
}

function poolTierOf(series: Series, team: TeamKey, champId: string, role?: Role): PoolTier | null {
  for (const p of teamProfile(series, team).roster) {
    if (role && p.role !== role) continue;
    const e = p.pool.find((x) => x.champ === champId);
    if (e) return e.tier;
  }
  return null;
}

function openRoles(map: RoleMap): Role[] {
  return ROLES.filter((r) => !map[r]);
}

/** The listed role `champId` would play on this side, moving flex teammates if needed. */
function seatedRole(map: RoleMap, champId: string): Role | null {
  const seated = seatPick(map, champId);
  return seated && roleOf(seated, champId);
}

/** Every listed role `champId` could still take on this side, primary first. */
function viableRoles(map: RoleMap, champId: string): Role[] {
  const { possibleRoles } = previewFlex(map, champId);
  return champ(champId).roles.filter((r) => possibleRoles.includes(r));
}

export function recommend(series: Series, limit = 5): Recommendation[] {
  const g = activeGame(series);
  const step = currentStep(g);
  if (!step) return [];
  const actor = teamOnSide(g, step.side);
  const opp = other(actor);
  const oppSide: Side = step.side === 'blue' ? 'red' : 'blue';
  const used = new Set(g.actions);
  const myLocks = fearlessLocks(series, series.active, actor);
  const oppLocks = fearlessLocks(series, series.active, opp);
  const picks = gamePicks(g);
  const mine = picks[step.side];
  const theirs = picks[oppSide];
  const oppRoles = g.roles[oppSide];
  const oppOpen = openRoles(oppRoles);
  const oppPools = poolStatus(series, opp);
  const gamesLeftAfter = series.format - 1 - series.active;
  const nextGame = g.n + 1;
  const out: Recommendation[] = [];

  if (step.kind === 'ban') {
    for (const c of CHAMPIONS) {
      if (used.has(c.id) || oppLocks.has(c.id)) continue;
      const reasons: Reason[] = [];
      const pinch = pinchInPools(oppPools, oppRoles, c.id);
      reasons.push(...pinch.reasons);
      if (c.tier === 1) reasons.push({ label: 'Tier-1 meta threat', value: 12 });
      else if (c.tier === 2) reasons.push({ label: 'Tier-2 meta', value: 5 });
      const fits = viableRoles(g.roles[oppSide], c.id);
      if (fits.length === 0) reasons.push({ label: 'Opponent already filled its role', value: -20 });
      else if (c.roles.length >= 2 && fits.length >= 2) reasons.push({ label: `Flex threat (${fits.join('/')})`, value: 4 });
      for (const m of mine) if (c.counters.includes(m)) reasons.push({ label: `Counters our ${champ(m).name}`, value: 7 });
      for (const t of theirs) if (c.synergies.includes(t)) reasons.push({ label: `Breaks ${champ(t).name} synergy`, value: 6 });
      const ban = teamProfile(series, opp).bans[oppSide].find((b) => b.champ === c.id);
      if (ban && ban.rate >= 40 && step.index < 6) reasons.push({ label: `Opp. ${oppSide}-side P1 priority (${ban.rate}%)`, value: 3 });
      const own = !myLocks.has(c.id) ? poolTierOf(series, actor, c.id) : null;
      if (own) reasons.push({ label: `Our own ${own.toLowerCase()} pick`, value: own === 'Signature' ? -14 : -8 });
      const score = reasons.reduce((s, r) => s + r.value, 0);
      out.push({ champ: c.id, kind: 'ban', role: fits[0] ?? null, score: round1(score), reasons });
    }
  } else {
    const myDmg = damageSplit(mine);
    const myTags = new Set(mine.flatMap((id) => champ(id).tags));
    const myPool = poolStatus(series, actor);
    for (const c of CHAMPIONS) {
      if (used.has(c.id) || myLocks.has(c.id) || laterUse(series, series.active, actor, c.id)) continue;
      const role = seatedRole(g.roles[step.side], c.id);
      if (!role) continue;
      const reasons: Reason[] = [];
      if (c.tier === 1) reasons.push({ label: 'Tier-1 meta pick', value: 14 });
      else if (c.tier === 2) reasons.push({ label: 'Tier-2 meta pick', value: 8 });
      else reasons.push({ label: 'Off-meta pick', value: 2 });
      if (role !== c.roles[0]) reasons.push({ label: `Flex into ${role}`, value: -2 });
      const hides = c.roles.length > 1 ? concealment(step, g.roles[step.side], c.id) : null;
      if (hides) reasons.push({ label: hides, value: CONCEALMENT_POINTS, flex: true });
      const tier = poolTierOf(series, actor, c.id, role);
      if (tier) reasons.push({ label: `${tier} for ${teamProfile(series, actor).tag} ${role}`, value: tier === 'Signature' ? 12 : tier === 'Comfort' ? 8 : 3 });
      for (const m of mine) if (c.synergies.includes(m)) reasons.push({ label: `Synergy with ${champ(m).name}`, value: 8 });
      for (const t of theirs) {
        if (c.counters.includes(t)) reasons.push({ label: `Counters ${champ(t).name}`, value: 7 });
        if (champ(t).counters.includes(c.id)) reasons.push({ label: `Countered by ${champ(t).name}`, value: -7 });
      }
      if (mine.length >= 2) {
        const ps = physShare(c);
        if (myDmg.physical >= 65 && ps <= 0.3) reasons.push({ label: 'Fixes AP damage gap', value: 10 });
        if (myDmg.physical <= 35 && ps >= 0.7) reasons.push({ label: 'Fixes AD damage gap', value: 10 });
        const after = damageSplit([...mine, c.id]);
        if (mine.length >= 3 && after.flag && !myDmg.flag) reasons.push({ label: `Creates ${after.flag === 'full-ad' ? 'full-AD' : 'full-AP'} stack`, value: -8 });
      }
      if (!myTags.has('Engage') && c.tags.includes('Engage')) reasons.push({ label: 'Adds primary engage', value: 8 });
      if (!myTags.has('Frontline') && c.tags.includes('Frontline')) reasons.push({ label: 'Adds frontline', value: 6 });
      if (!myTags.has('Waveclear') && c.tags.includes('Waveclear') && (role === 'MID' || mine.length >= 3)) reasons.push({ label: 'Adds waveclear', value: 4 });
      if (myTags.has('Hypercarry') && !myTags.has('Peel') && c.tags.includes('Peel')) reasons.push({ label: 'Peels for hypercarry', value: 6 });
      if (oppOpen.some((r) => c.roles.includes(r)) && !oppLocks.has(c.id)) {
        const deny = pinchInPools(oppPools, oppRoles, c.id);
        if (deny.value > 0) {
          const v = round1(deny.value * 20);
          const r0 = deny.reasons[0].label.match(/\((\w+)\)/)?.[1] ?? '';
          reasons.push({ label: `Denies opponent remaining ${c.tier === 1 ? 'Tier-1' : 'comfort'} ${r0}`, value: v });
        }
      }
      if (gamesLeftAfter > 0) {
        const rp = myPool.find((p) => p.role === role);
        if (rp && tier && rp.alive <= 3) reasons.push({ label: `Burns scarce G${nextGame} ${role} comfort (${rp.alive} alive)`, value: -6, carry: true });
        else if (rp && !tier && rp.alive <= 4 && c.tier <= 2) reasons.push({ label: `Preserves Game ${nextGame} ${role} pool`, value: 4, carry: true });
      }
      if (step.index < 12) {
        const openCounters = COUNTERS_BY_CHAMP.get(c.id)!.filter((o) => !used.has(o.id) && !oppLocks.has(o.id)).length;
        if (openCounters > 0) reasons.push({ label: `Blind risk: ${openCounters} open counter${openCounters > 1 ? 's' : ''}`, value: -Math.min(8, 2 * openCounters) });
        else reasons.push({ label: 'Safe blind pick', value: 3 });
      }
      const score = reasons.reduce((s, r) => s + r.value, 0);
      out.push({ champ: c.id, kind: 'pick', role, score: round1(score), reasons });
    }
  }
  out.sort((a, b) => b.score - a.score || a.champ.localeCompare(b.champ));
  const ranked = out.slice(0, limit);
  for (const r of ranked) r.reasons.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  return ranked;
}

/** Ranked pinch-ban targets against `target` for the active game, independent of whose turn it is. */
export function pinchBanTargets(series: Series, target: TeamKey, limit = 6, gi = series.active): { champ: string; value: number; reasons: Reason[] }[] {
  const g = series.games[gi];
  const used = new Set(g.actions);
  const locks = fearlessLocks(series, gi, target);
  const pools = poolStatus(series, target, gi);
  const roles = g.roles[sideOfTeam(g, target)];
  return CHAMPIONS.filter((c) => !used.has(c.id) && !locks.has(c.id))
    .map((c) => {
      const p = pinchInPools(pools, roles, c.id);
      const metaBonus = c.tier === 1 ? 0.15 : c.tier === 2 ? 0.05 : 0;
      return { champ: c.id, value: round1((p.value + (p.value > 0 ? metaBonus : 0)) * 40), reasons: p.reasons };
    })
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value || a.champ.localeCompare(b.champ))
    .slice(0, limit);
}

export interface PinchAlert {
  role: Role;
  player: string;
  /** Scouted champions still available to this player, best tier first. */
  left: string[];
}

export interface PinchWatch {
  /** `live`: bans for this game. `next`: this game's bans are done, look ahead. `final`: no bans left. */
  horizon: 'live' | 'next' | 'final';
  /** Game number the alerts apply to. */
  game: number;
  alerts: PinchAlert[];
}

/**
 * The thinnest role pools of `target`, for the next bans the other team gets to
 * make: fewest champions left, then the higher best tier (a ban there costs
 * more), then role order.
 */
export function pinchWatch(series: Series, target: TeamKey = 'away', limit = 2, gi = series.active): PinchWatch {
  const g = series.games[gi];
  const bansLeft = DRAFT_SEQUENCE.slice(g.actions.length).some((s) => s.kind === 'ban' && teamOnSide(g, s.side) !== target);
  const horizon: PinchWatch['horizon'] = bansLeft ? 'live' : gi + 1 < series.format ? 'next' : 'final';
  const game = horizon === 'next' ? g.n + 1 : g.n;
  if (horizon === 'final') return { horizon, game, alerts: [] };

  const filled = g.roles[sideOfTeam(g, target)];
  const lockedLater = locksAfter(series, gi, target, []);
  const alerts = poolStatus(series, target, gi)
    .filter((rp) => horizon === 'next' || !filled[rp.role])
    .map((rp) => {
      // Entries are already ordered Signature → Comfort → Pocket.
      const left = rp.entries.filter((e) => (horizon === 'live' ? e.state === 'open' : !lockedLater.has(e.champ)));
      return { role: rp.role, player: rp.player, left: left.map((e) => e.champ), best: left.length ? TIER_W[left[0].tier] : 0 };
    })
    .sort((a, b) => a.left.length - b.left.length || b.best - a.best || ROLES.indexOf(a.role) - ROLES.indexOf(b.role))
    .slice(0, limit)
    .map(({ role, player, left }) => ({ role, player, left }));
  return { horizon, game, alerts };
}

// ── Autopilot: play the draft forward with Draftbook's own top recommendation ─

/**
 * The single move Draftbook would make in the active slot: the #1 ranked
 * recommendation, or (if no candidate scores) the first legal champion by id.
 * Returns null once the active game's draft is complete.
 */
export function recommendNextSlot(series: Series): Recommendation | null {
  const g = activeGame(series);
  const step = currentStep(g);
  if (!step) return null;
  const top = recommend(series, 1)[0];
  if (top && canAct(series, top.champ).ok) return top;
  const legal = CHAMPIONS.map((c) => c.id).sort().find((id) => canAct(series, id).ok);
  if (!legal) throw new DraftError(`No legal champion left for ${step.label}`);
  return { champ: legal, kind: step.kind, role: null, score: 0, reasons: [{ label: 'Only legal option', value: 0 }] };
}

/** Lock the top recommendation into the active slot. No-op on a complete draft. */
export function autoStep(series: Series): Series {
  const rec = recommendNextSlot(series);
  return rec ? act(series, rec.champ) : series;
}

/** Play the active game forward with `autoStep`, at most `steps` actions (default: to the end). */
export function autoFill(series: Series, steps = Infinity): Series {
  let s = series;
  for (let i = 0; i < steps && currentStep(activeGame(s)); i++) s = autoStep(s);
  return s;
}

// ── Tactical callout (champion-pool hover card) ─────────────────────────────

export interface CalloutLine {
  tone: 'pos' | 'neg' | 'info';
  text: string;
}

export interface TacticalCallout {
  champ: string;
  /** What the slot on the clock would do with this champion. */
  kind: 'pick' | 'ban' | 'done';
  /** Team on the clock (perspective of every line). */
  team: TeamKey;
  role: Role;
  peak: 'Early' | 'Mid' | 'Late';
  spikes: Champion['spikes'];
  /** Set when locking it now would still hide its lane (Pick Phase 1 only). */
  flex: CalloutLine[];
  synergy: CalloutLine[];
  matchup: CalloutLine[];
  fearless: CalloutLine[];
}

const joinNames = (ids: string[]) => {
  const n = ids.map((id) => champ(id).name);
  return n.length <= 2 ? n.join(' & ') : `${n.slice(0, -1).join(', ')} & ${n[n.length - 1]}`;
};

/** Short, data-backed description of what a counter exploits in the target. */
export function weaknessOf(c: Champion): string {
  if (c.spikes.early <= 50) return 'weak early lane';
  if (c.tags.includes('Hypercarry')) return 'scaling window';
  if (c.tags.includes('Poke')) return 'poke lane';
  if (c.tags.includes('Splitpush')) return 'side-lane split';
  if (c.tags.includes('Frontline')) return 'frontline';
  if (c.tags.includes('Engage')) return 'engage angles';
  return 'lane';
}

export function peakOf(s: Champion['spikes']): TacticalCallout['peak'] {
  if (s.early >= s.mid && s.early >= s.late) return 'Early';
  return s.mid >= s.late ? 'Mid' : 'Late';
}

function futureLabel(series: Series, gi: number): string {
  const next = series.games[gi].n + 1;
  return next >= series.format ? `G${next}` : `G${next}–G${series.format}`;
}

/** Champions that will be Fearless-locked for `team` once game `gi` ends, if `extra` were also picked. */
function locksAfter(series: Series, gi: number, team: TeamKey, extra: string[]): Set<string> {
  const out = new Set(fearlessLocks(series, gi, team).keys());
  if (series.mode === 'standard') return out;
  const g = series.games[gi];
  const p = gamePicks(g);
  const sides: Side[] = series.mode === 'hard' ? ['blue', 'red'] : [sideOfTeam(g, team)];
  for (const s of sides) for (const id of p[s]) out.add(id);
  for (const id of extra) out.add(id);
  return out;
}

/**
 * Hover card for one champion in the pool: power spikes, synergy with the
 * acting team's picks, matchups into the drafted enemies, and what locking it
 * now does to the rest of the series under the active Fearless mode.
 */
export function tacticalCallout(series: Series, champId: string, gi = series.active): TacticalCallout {
  const c = champ(champId);
  const g = series.games[gi];
  const step = currentStep(g);
  const side: Side = step?.side ?? sideOfTeam(g, 'home');
  const team = teamOnSide(g, side);
  const opp = other(team);
  const oppSide: Side = side === 'blue' ? 'red' : 'blue';
  const picks = gamePicks(g);
  const ally = picks[side];
  const enemy = picks[oppSide];
  const used = new Set(g.actions);
  const kind: TacticalCallout['kind'] = step ? step.kind : 'done';
  const oppOpen = openRoles(g.roles[oppSide]);
  const role = (kind === 'ban' ? viableRoles(g.roles[oppSide], champId)[0] : seatedRole(g.roles[side], champId)) ?? c.roles[0];
  const out: TacticalCallout = { champ: champId, kind, team, role, peak: peakOf(c.spikes), spikes: c.spikes, flex: [], synergy: [], matchup: [], fearless: [] };
  if (kind === 'done') {
    out.fearless.push({ tone: 'info', text: `Game ${g.n} draft is complete` });
    return out;
  }
  const allyTags = new Set(ally.flatMap((id) => champ(id).tags));

  if (kind === 'pick') {
    const pairs = c.synergies.filter((id) => ally.includes(id));
    if (pairs.length) out.synergy.push({ tone: 'pos', text: `Pairs with ${joinNames(pairs)}` });
    if (!allyTags.has('Engage') && c.tags.includes('Engage')) out.synergy.push({ tone: 'pos', text: 'Adds the primary engage this comp lacks' });
    else if (!allyTags.has('Frontline') && c.tags.includes('Frontline') && ally.length >= 2) out.synergy.push({ tone: 'pos', text: 'Adds the missing frontline' });
    if (ally.length >= 2) {
      const before = damageSplit(ally);
      const after = damageSplit([...ally, champId]);
      if (after.flag && !before.flag) out.synergy.push({ tone: 'neg', text: `Tips the comp into ${after.flag === 'full-ad' ? 'full AD' : 'full AP'} (${after.flag === 'full-ad' ? after.physical : after.magic}%)` });
      else if (before.physical >= 65 && physShare(c) <= 0.3) out.synergy.push({ tone: 'pos', text: 'Fixes the AP damage gap' });
      else if (before.physical <= 35 && physShare(c) >= 0.7) out.synergy.push({ tone: 'pos', text: 'Fixes the AD damage gap' });
    }
    const hides = concealment(step, g.roles[side], champId);
    if (hides) out.flex.push({ tone: 'pos', text: hides });
    for (const e of enemy) if (c.counters.includes(e)) out.matchup.push({ tone: 'pos', text: `Punishes ${champ(e).name} ${weaknessOf(champ(e))}` });
    for (const e of enemy) if (champ(e).counters.includes(champId)) out.matchup.push({ tone: 'neg', text: `Countered by ${champ(e).name}` });
    if (step && step.index < 19) {
      const oppLocks = fearlessLocks(series, gi, opp);
      const open = CHAMPIONS.filter((o) => o.counters.includes(champId) && !used.has(o.id) && !oppLocks.has(o.id) && o.roles.some((r) => oppOpen.includes(r)));
      if (open.length) out.matchup.push({ tone: 'neg', text: `Blind risk: ${joinNames(open.slice(0, 2).map((o) => o.id))}${open.length > 2 ? ` +${open.length - 2}` : ''} still open` });
      else if (!out.matchup.some((l) => l.tone === 'neg')) out.matchup.push({ tone: 'pos', text: 'Safe blind: no open counter' });
    }
  } else {
    const pairs = c.synergies.filter((id) => enemy.includes(id));
    if (pairs.length) out.synergy.push({ tone: 'pos', text: `Ban breaks ${teamProfile(series, opp).tag} pair with ${joinNames(pairs)}` });
    const threats = c.counters.filter((id) => ally.includes(id));
    if (threats.length) out.matchup.push({ tone: 'pos', text: `Ban removes a counter to our ${joinNames(threats)}` });
    const pinch = pinchValue(series, opp, champId, gi);
    if (pinch.reasons.length) out.matchup.push({ tone: 'pos', text: pinch.reasons[0].label });
    const own = poolTierOf(series, team, champId);
    if (own && !fearlessLocks(series, gi, team).has(champId)) out.matchup.push({ tone: 'neg', text: `Bans our own ${own.toLowerCase()} pick` });
  }

  // Fearless future impact
  const gamesLeft = series.format - 1 - gi;
  const later = gamesLeft > 0 ? futureLabel(series, gi) : '';
  if (series.mode === 'standard') out.fearless.push({ tone: 'info', text: 'Standard draft: no Fearless cost' });
  else if (kind === 'ban') {
    out.fearless.push({ tone: 'info', text: gamesLeft > 0 ? `Bans never lock: ${c.name} stays open for ${later}` : 'Final game: bans carry no Fearless cost' });
  } else if (gamesLeft === 0) out.fearless.push({ tone: 'info', text: 'Final game: no Fearless cost' });
  else {
    const mine = locksAfter(series, gi, team, [champId]);
    const tag = c.tags[0];
    const depth = CHAMPIONS.filter((o) => o.id !== champId && o.tier <= 2 && o.roles.includes(role) && o.tags.includes(tag) && !mine.has(o.id)).length;
    out.fearless.push({ tone: depth <= 2 ? 'neg' : 'info', text: `Leaves ${depth} ${ROLE_NAMES[role]} ${tag} pick${depth === 1 ? '' : 's'} for ${later}` });
    const me = teamProfile(series, team).roster.find((p) => p.role === role);
    const entry = me?.pool.find((e) => e.champ === champId);
    if (me && entry) {
      const left = me.pool.filter((e) => !mine.has(e.champ)).length;
      out.fearless.push({ tone: left <= gamesLeft ? 'neg' : 'info', text: `Burns ${me.handle} ${entry.tier.toLowerCase()}: ${left} pool pick${left === 1 ? '' : 's'} left for ${later}` });
    }
    const theirs = series.mode === 'hard' ? locksAfter(series, gi, opp, [champId]) : null;
    for (const p of teamProfile(series, opp).roster) {
      const e = p.pool.find((x) => x.champ === champId);
      if (!e || fearlessLocks(series, gi, opp).has(champId)) continue;
      if (!theirs) {
        out.fearless.push({ tone: 'pos', text: `Denies ${p.handle} ${e.tier.toLowerCase()} ${p.role} this game only (Soft)` });
        break;
      }
      const sigLeft = p.pool.filter((x) => x.tier === 'Signature' && !theirs.has(x.champ)).length;
      const text =
        e.tier === 'Signature' && sigLeft === 0
          ? `Denies ${p.handle}'s last Signature ${p.role} for the series`
          : `Denies ${p.handle} ${e.tier.toLowerCase()} ${p.role} for the series`;
      out.fearless.push({ tone: 'pos', text });
      break;
    }
  }
  return out;
}

// ── Opponent flex-bluff counter alert ───────────────────────────────────────

/** Our pool first (Signature → Pocket), then meta tier: the order for a call made outside our pick turn. */
function rosterOrder(series: Series, team: TeamKey): string[] {
  const weight = new Map(CHAMPIONS.map((c) => {
    const tier = poolTierOf(series, team, c.id);
    return [c.id, tier ? TIER_W[tier] : 0];
  }));
  return CHAMPIONS.slice()
    .sort((a, b) => weight.get(b.id)! - weight.get(a.id)! || a.tier - b.tier || a.id.localeCompare(b.id))
    .map((c) => c.id);
}

/**
 * Counter-draft call for game `gi` while the opponent still hides a lane, or
 * null, which is also the answer once the game has a result. `ranked` is the coach's ranking for the slot on the clock in that game;
 * the suggested pick follows it when the slot is our pick. Off-meta champions
 * nobody on our roster plays are never suggested.
 */
export function opponentFlexAlert(series: Series, ranked: readonly { champ: string }[] = [], gi = series.active): FlexAlert | null {
  const g = series.games[gi];
  if (g.winner) return null;
  const side = sideOfTeam(g, 'home');
  const theirSide = otherSide(side);
  const step = currentStep(g);
  const used = new Set(g.actions);
  const locks = fearlessLocks(series, gi, 'home');
  const theirLocks = fearlessLocks(series, gi, 'away');
  const mine = g.roles[side];
  const theirs = g.roles[theirSide];

  const ourPick = step?.kind === 'pick' && step.side === side && ranked.length > 0;
  const options = (ourPick ? ranked.map((r) => r.champ) : rosterOrder(series, 'home')).flatMap((id): FlexOption[] => {
    if (used.has(id) || locks.has(id) || laterUse(series, gi, 'home', id)) return [];
    if (champ(id).tier === 3 && !poolTierOf(series, 'home', id)) return [];
    const role = seatedRole(mine, id);
    return role ? [{ champ: id, role }] : [];
  });

  return flexCounterAlert({
    tag: series.away.tag,
    theirPicks: gamePicks(g)[theirSide],
    theirRoles: theirs,
    picksLeft: DRAFT_SEQUENCE.slice(g.actions.length).filter((s) => s.kind === 'pick' && s.side === side).length,
    phase1: g.actions.length < DRAFT_SEQUENCE.findIndex((s) => s.phase === 'Ban Phase 2'),
    options,
    theirOpen: CHAMPIONS.filter((c) => !used.has(c.id) && !theirLocks.has(c.id) && seatPick(theirs, c.id)).map((c) => c.id),
  });
}

// ── Bo3/Bo5 cumulative Fearless attrition ───────────────────────────────────

export interface AttritionGame {
  n: number;
  /** Champions this game adds to the lockout (actual picks, or 10/5 projected). */
  added: number;
  /** Cumulative locked after this game. */
  locked: number;
  status: 'done' | 'live' | 'projected';
}

export interface RoleAttrition {
  role: Role;
  team: TeamKey;
  player: string;
  /** Comfort champions still alive once the active game's picks lock. */
  alive: number;
  total: number;
  /** Tier-1/2 meta champions for the role still unlocked for this team after the active game. */
  metaOpen: number;
  metaTotal: number;
  /** First game in which this pool has no comfort pick left (assumes one comfort pick per game), or null. */
  emptyBy: number | null;
  severity: 'critical' | 'warn' | 'ok';
}

export interface SeriesAttrition {
  mode: Series['mode'];
  /** Maximum lockout at the end of the series under this mode. */
  max: number;
  games: AttritionGame[];
  roles: RoleAttrition[];
  /** Role pool that runs dry first, if any is at risk. */
  critical: RoleAttrition | null;
}

export function seriesAttrition(series: Series): SeriesAttrition {
  const per = series.mode === 'hard' ? 10 : series.mode === 'soft' ? 5 : 0;
  let locked = 0;
  const games: AttritionGame[] = series.games.map((g, k) => {
    const p = gamePicks(g);
    const actual = series.mode === 'hard' ? p.blue.length + p.red.length : series.mode === 'soft' ? Math.max(p.blue.length, p.red.length) : 0;
    const status: AttritionGame['status'] = k < series.active || g.actions.length >= 20 ? 'done' : k === series.active ? 'live' : 'projected';
    const added = status === 'projected' ? per : actual;
    locked += added;
    return { n: g.n, added, locked, status };
  });
  const gi = series.active;
  const gamesLeft = series.format - 1 - gi;
  const n = series.games[gi].n;
  const roles: RoleAttrition[] = [];
  for (const team of ['away', 'home'] as const) {
    const after = locksAfter(series, gi, team, []);
    for (const p of teamProfile(series, team).roster) {
      const alive = p.pool.filter((e) => !after.has(e.champ)).length;
      const meta = CHAMPIONS.filter((c) => c.tier <= 2 && c.roles.includes(p.role));
      const emptyAt = n + alive + 1;
      const severity: RoleAttrition['severity'] = series.mode === 'standard' ? 'ok' : alive < gamesLeft || alive === 0 ? 'critical' : alive <= gamesLeft + 1 ? 'warn' : 'ok';
      roles.push({
        role: p.role,
        team,
        player: p.handle,
        alive,
        total: p.pool.length,
        metaOpen: meta.filter((c) => !after.has(c.id)).length,
        metaTotal: meta.length,
        emptyBy: series.mode !== 'standard' && emptyAt <= series.format ? emptyAt : null,
        severity,
      });
    }
  }
  const order = { critical: 0, warn: 1, ok: 2 };
  const ranked = [...roles].sort((a, b) => order[a.severity] - order[b.severity] || a.alive - b.alive || Number(a.team === 'home') - Number(b.team === 'home') || ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
  const critical = ranked[0] && ranked[0].severity !== 'ok' ? ranked[0] : null;
  return { mode: series.mode, max: per * series.format, games, roles, critical };
}
