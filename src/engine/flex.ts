import { champ } from '../data/champions';
import { ROLES, type DraftStep, type Role, type RoleMap } from './types';

/**
 * DRAFTBOOK flex intelligence: the lanes each drafted champion can still play,
 * and so what the other team cannot read yet. A side is a bipartite matching of
 * champions to the five roles. Pure and deterministic.
 */

export interface FlexRead {
  champ: string;
  /** Two or more roles still fit, so the lane matchup is hidden. */
  ambiguous: boolean;
  /** Roles the pick can still play next to its teammates, in TOP→SUP order. */
  possibleRoles: Role[];
  /** Set once exactly one role fits. */
  resolvedRole?: Role;
}

type Lineup = (Role | null)[];

/** Every way to put as many of `ids` as possible on distinct roles they list, outside `closed`. */
function lineups(ids: readonly string[], closed: ReadonlySet<Role>): Lineup[] {
  const best: Lineup[] = [];
  let most = 0;
  const line: Lineup = [];
  const walk = (k: number, seated: number) => {
    if (seated + ids.length - k < most) return;
    if (k === ids.length) {
      if (seated > most) best.length = 0;
      most = seated;
      best.push([...line]);
      return;
    }
    for (const r of champ(ids[k]).roles) {
      if (closed.has(r) || line.includes(r)) continue;
      line[k] = r;
      walk(k + 1, seated + 1);
      line.length = k;
    }
    // Leaving one out covers comps that cannot all play a listed role.
    line[k] = null;
    walk(k + 1, seated);
    line.length = k;
  };
  walk(0, 0);
  return best;
}

const champsOn = (roles: RoleMap): string[] => ROLES.flatMap((r) => roles[r] ?? []);

/**
 * Flex read for every champion in `picks`. `roles` is the side's role map: a pick
 * the coach has moved to a role it does not list is taken at its word, and that
 * role is closed to the others.
 */
export function readFlex(picks: readonly string[], roles: RoleMap = {}): FlexRead[] {
  const offRole = new Map<string, Role>();
  for (const r of ROLES) {
    const id = roles[r];
    if (id && picks.includes(id) && !champ(id).roles.includes(r)) offRole.set(id, r);
  }
  const free = picks.filter((id) => !offRole.has(id));
  const all = lineups(free, new Set(offRole.values()));
  return picks.map((id) => {
    const set = offRole.get(id);
    if (set) return { champ: id, ambiguous: false, possibleRoles: [set], resolvedRole: set };
    const i = free.indexOf(id);
    const seen = new Set(all.map((line) => line[i]));
    const possibleRoles = ROLES.filter((r) => seen.has(r));
    const read: FlexRead = { champ: id, ambiguous: possibleRoles.length > 1, possibleRoles };
    if (possibleRoles.length === 1 && !seen.has(null)) read.resolvedRole = possibleRoles[0];
    return read;
  });
}

/** Flex reads for the champions on one side, in role order. */
export function sideFlex(roles: RoleMap): FlexRead[] {
  return readFlex(champsOn(roles), roles);
}

/**
 * `roles` with `champId` added so that it, and every teammate that was on a
 * listed role, still is: an open role if there is one, otherwise the fewest flex
 * teammates move over. Picks the coach placed off-role stay put. Null when there
 * is no such lineup.
 */
export function seatPick(roles: RoleMap, champId: string): RoleMap | null {
  return seatInRoles(roles, champId, champ(champId).roles);
}

function seatInRoles(roles: RoleMap, champId: string, firstRoles: readonly Role[]): RoleMap | null {
  // Breadth-first over "who takes which role", so the shortest chain of moves wins.
  const takenBy = new Map<Role, { id: string; leaves: Role | null }>();
  const queue: { id: string; leaves: Role | null }[] = [{ id: champId, leaves: null }];
  for (let k = 0; k < queue.length; k++) {
    for (const r of k === 0 ? firstRoles : champ(queue[k].id).roles) {
      if (takenBy.has(r)) continue;
      takenBy.set(r, queue[k]);
      const holder = roles[r];
      if (!holder) {
        const out = { ...roles };
        for (let at: Role | null = r; at; at = takenBy.get(at)!.leaves) out[at] = takenBy.get(at)!.id;
        return out;
      }
      if (champ(holder).roles.includes(r)) queue.push({ id: holder, leaves: r });
    }
  }
  return null;
}

/**
 * How `champId` would read if the side holding `roles` drafted it now. It is
 * never ambiguous when the side has no listed role left for it.
 */
export function previewFlex(roles: RoleMap, champId: string): FlexRead {
  // The current seats already match every listed pick. A candidate can take
  // a role exactly when an augmenting path starting in that role has room.
  const listed = champ(champId).roles;
  const possibleRoles = ROLES.filter((role) => listed.includes(role) && seatInRoles(roles, champId, [role]));
  return {
    champ: champId,
    ambiguous: possibleRoles.length > 1,
    possibleRoles,
    ...(possibleRoles.length === 1 ? { resolvedRole: possibleRoles[0] } : {}),
  };
}

/** Picks on one side whose lane is still open, most lanes first, then in the order of `picks`. */
export function unresolvedFlex(picks: readonly string[], roles: RoleMap = {}): FlexRead[] {
  return readFlex(picks, roles)
    .filter((f) => f.ambiguous)
    .sort((a, b) => b.possibleRoles.length - a.possibleRoles.length);
}

/** A champion we could lock now, in the role it would take. */
export interface FlexOption {
  champ: string;
  role: Role;
}

export interface FlexAlert {
  /** Their picks whose lane is still open, most lanes first. */
  threats: FlexRead[];
  /**
   * A pick of ours that holds up whichever lanes they take: a `neutralizer` is
   * strong into one of those picks, a `safe-blind` leaves them no counter.
   */
  answer: (FlexOption & { kind: 'neutralizer' | 'safe-blind'; counters: string | null }) | null;
  /** "APX flexing Maokai (TOP/JGL/SUP)" */
  headline: string;
  /** "delay blind lane counter until Phase 2 · safe blind: Sejuani (JGL)" */
  advice: string;
}

export interface FlexAlertInput {
  /** The other team's tag. */
  tag: string;
  /** Their picks in draft order, and the role map holding them. */
  theirPicks: readonly string[];
  theirRoles: RoleMap;
  /** Our picks still to make in this game. */
  picksLeft: number;
  /** True until Ban Phase 2 starts: they still have picks that can settle their lanes. */
  phase1: boolean;
  /** Champions we could lock into an open role, best first. */
  options: readonly FlexOption[];
  /** Champions they could still draft into an open role, to judge whether a blind pick is safe. */
  theirOpen: readonly string[];
}

const strongInto = (a: string, b: string) => champ(a).counters.includes(b);

/**
 * The counter-draft call while the other side still hides a lane, or null once
 * every lane of theirs can be read. No pick of theirs is strong into the
 * suggested champion. In Phase 1 it must also leave them no counter, because
 * the advice is not to commit a lane counter yet.
 */
export function flexCounterAlert(input: FlexAlertInput): FlexAlert | null {
  const threats = unresolvedFlex(input.theirPicks, input.theirRoles);
  if (!threats.length) return null;
  const headline = `${input.tag} flexing ${threats.map((t) => `${champ(t.champ).name} (${t.possibleRoles.join('/')})`).join(', ')}`;
  if (!input.picksLeft) return { threats, answer: null, headline, advice: 'confirm their lanes before load-in' };

  const sound = input.options.filter((o) => !input.theirPicks.some((id) => strongInto(id, o.champ)));
  const unpunishable = (o: FlexOption) => !input.theirOpen.some((id) => strongInto(id, o.champ));
  const pool = input.phase1 ? sound.filter(unpunishable) : sound;
  let answer: FlexAlert['answer'] = null;
  for (const t of threats) {
    const hit = pool.find((o) => strongInto(o.champ, t.champ));
    if (hit) {
      answer = { ...hit, kind: 'neutralizer', counters: t.champ };
      break;
    }
  }
  if (!answer) {
    const blind = sound.find(unpunishable);
    if (blind) answer = { ...blind, kind: 'safe-blind', counters: null };
  }

  const pick = answer ? `${champ(answer.champ).name} (${answer.role})` : '';
  const call = !answer ? '' : answer.counters ? `neutralizer: ${pick} counters ${champ(answer.counters).name}` : `safe blind: ${pick}`;
  const wait = input.phase1
    ? 'delay blind lane counter until Phase 2'
    : answer
      ? ''
      : input.picksLeft > 1
        ? 'hold your lane counter for the last pick'
        : 'draft for the comp, not the lane matchup';
  return { threats, answer, headline, advice: [wait, call].filter(Boolean).join(' · ') };
}

/** Coach points for a Pick Phase 1 pick that still hides its lane. */
export const CONCEALMENT_POINTS = 5;

/**
 * The coach line for drafting `champId` in `step` next to `roles`, e.g.
 * "Flex hides TOP/MID until Phase 2". Null outside Pick Phase 1, or when the
 * other team could read the lane straight away.
 */
export function concealment(step: DraftStep | null, roles: RoleMap, champId: string): string | null {
  if (step?.phase !== 'Pick Phase 1') return null;
  const { ambiguous, possibleRoles } = previewFlex(roles, champId);
  return ambiguous ? `Flex hides ${possibleRoles.join('/')} until Phase 2` : null;
}
