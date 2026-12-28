import { CHAMPIONS, champ } from '../data/champions';
import {
  DraftError,
  act,
  activeGame,
  canAct,
  currentStep,
  fearlessLocks,
  gamePicks,
  other,
  sideOfTeam,
  teamOnSide,
  teamProfile,
} from './draft';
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

// ── Objective win-condition radar ───────────────────────────────────────────

export interface Radar {
  grubs: number;
  drake: number;
  siege: number;
  sideLane: number;
}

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
    const tier1 = CHAMPIONS.filter((c) => c.tier === 1 && c.roles.includes(role));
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
  for (const team of ['away', 'home'] as const) {
    const side = sideOfTeam(g, team);
    const picks = gamePicks(g)[side];
    const filled = new Set(ROLES.filter((r) => g.roles[side][r]));
    for (const rp of poolStatus(series, team, gi)) {
      if (filled.has(rp.role) || picks.length >= 5) continue;
      if (rp.open > 2) continue;
      const S = side === 'blue' ? 'Blue' : 'Red';
      const who = `${S} ${ROLE_NAMES[rp.role]}`;
      const text =
        team === 'away'
          ? `${who} comfort pool down to ${rp.open} pick${rp.open === 1 ? '' : 's'} — pinch ban on ${side === 'red' ? 'B4/B5' : 'R4/R5'} forces off-meta`
          : `${who} (${teamProfile(series, team).tag}) comfort down to ${rp.open} — secure it early or flex-pick`;
      out.push({ team, side, role: rp.role, open: rp.open, severity: rp.open <= 1 ? 'critical' : 'warn', text });
    }
  }
  return out;
}

// ── Pinch-ban value ─────────────────────────────────────────────────────────

const TIER_W: Record<PoolTier, number> = { Signature: 1, Comfort: 0.7, Pocket: 0.4 };

export interface Reason {
  label: string;
  value: number;
}

/**
 * How much banning `champId` hurts `target`'s remaining comfort pools in game `gi`.
 * pinch = Σ over target players with champ in pool: tierWeight × 2 / (remaining + 1)
 */
export function pinchValue(series: Series, target: TeamKey, champId: string, gi = series.active): { value: number; reasons: Reason[] } {
  const g = series.games[gi];
  const side = sideOfTeam(g, target);
  const filled = new Set(ROLES.filter((r) => g.roles[side][r]));
  let value = 0;
  const reasons: Reason[] = [];
  for (const rp of poolStatus(series, target, gi)) {
    const e = rp.entries.find((x) => x.champ === champId);
    if (!e || e.state !== 'open' || filled.has(rp.role)) continue;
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
  const myOpen = openRoles(g.roles[step.side]);
  const oppOpen = openRoles(g.roles[oppSide]);
  const gamesLeftAfter = series.format - 1 - series.active;
  const nextGame = g.n + 1;
  const out: Recommendation[] = [];

  if (step.kind === 'ban') {
    for (const c of CHAMPIONS) {
      if (used.has(c.id) || oppLocks.has(c.id)) continue;
      const reasons: Reason[] = [];
      const pinch = pinchValue(series, opp, c.id);
      reasons.push(...pinch.reasons);
      if (c.tier === 1) reasons.push({ label: 'Tier-1 meta threat', value: 12 });
      else if (c.tier === 2) reasons.push({ label: 'Tier-2 meta', value: 5 });
      const fits = c.roles.filter((r) => oppOpen.includes(r));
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
      if (used.has(c.id) || myLocks.has(c.id)) continue;
      const role = c.roles.find((r) => myOpen.includes(r));
      if (!role) continue;
      const reasons: Reason[] = [];
      if (c.tier === 1) reasons.push({ label: 'Tier-1 meta pick', value: 14 });
      else if (c.tier === 2) reasons.push({ label: 'Tier-2 meta pick', value: 8 });
      else reasons.push({ label: 'Off-meta pick', value: 2 });
      if (role !== c.roles[0]) reasons.push({ label: `Flex into ${role}`, value: -2 });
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
        const deny = pinchValue(series, opp, c.id);
        if (deny.value > 0) {
          const v = round1(deny.value * 20);
          const r0 = deny.reasons[0].label.match(/\((\w+)\)/)?.[1] ?? '';
          reasons.push({ label: `Denies opponent remaining ${c.tier === 1 ? 'Tier-1' : 'comfort'} ${r0}`, value: v });
        }
      }
      if (gamesLeftAfter > 0) {
        const rp = myPool.find((p) => p.role === role);
        if (rp && tier && rp.alive <= 3) reasons.push({ label: `Burns scarce G${nextGame} ${role} comfort (${rp.alive} alive)`, value: -6 });
        else if (rp && !tier && rp.alive <= 4 && c.tier <= 2) reasons.push({ label: `Preserves Game ${nextGame} ${role} pool`, value: 4 });
      }
      if (step.index < 12) {
        const openCounters = CHAMPIONS.filter((o) => o.counters.includes(c.id) && !used.has(o.id) && !oppLocks.has(o.id)).length;
        if (openCounters > 0) reasons.push({ label: `Blind risk: ${openCounters} open counter${openCounters > 1 ? 's' : ''}`, value: -Math.min(8, 2 * openCounters) });
        else reasons.push({ label: 'Safe blind pick', value: 3 });
      }
      const score = reasons.reduce((s, r) => s + r.value, 0);
      out.push({ champ: c.id, kind: 'pick', role, score: round1(score), reasons });
    }
  }
  out.sort((a, b) => b.score - a.score || a.champ.localeCompare(b.champ));
  for (const r of out) r.reasons.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  return out.slice(0, limit);
}

/** Ranked pinch-ban targets against `target` for the active game, independent of whose turn it is. */
export function pinchBanTargets(series: Series, target: TeamKey, limit = 6, gi = series.active): { champ: string; value: number; reasons: Reason[] }[] {
  const g = series.games[gi];
  const used = new Set(g.actions);
  const locks = fearlessLocks(series, gi, target);
  return CHAMPIONS.filter((c) => !used.has(c.id) && !locks.has(c.id))
    .map((c) => {
      const p = pinchValue(series, target, c.id, gi);
      const metaBonus = c.tier === 1 ? 0.15 : c.tier === 2 ? 0.05 : 0;
      return { champ: c.id, value: round1((p.value + (p.value > 0 ? metaBonus : 0)) * 40), reasons: p.reasons };
    })
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value || a.champ.localeCompare(b.champ))
    .slice(0, limit);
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
