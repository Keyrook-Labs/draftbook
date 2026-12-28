import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CHAMPIONS, champ } from '../data/champions';
import { CLOUD9, DEMO_MID_STEPS, PRESETS, buildPreset, demoMidSeries } from '../data/presets';
import {
  DRAFT_SEQUENCE,
  DraftError,
  MAX_BRANCHES,
  act,
  activeGame,
  canAct,
  createSeries,
  currentStep,
  deleteBranch,
  fearlessLocks,
  fromJSON,
  gamePicks,
  isComplete,
  loadBranch,
  playGame,
  saveBranch,
  setActive,
  setFormat,
  setMode,
  setWinner,
  seriesScore,
  swapRoles,
  swapSides,
  toJSON,
  undo,
} from './draft';
import {
  autoFill,
  autoStep,
  cohesion,
  damageSplit,
  depletionAlerts,
  evaluate,
  objectiveRadar,
  pinchBanTargets,
  pinchValue,
  poolStatus,
  recommend,
  recommendNextSlot,
  spikeCurve,
} from './macro';
import type { Series, TeamProfile } from './types';

// ── Fixtures ────────────────────────────────────────────────────────────────

const AWAY: TeamProfile = { ...CLOUD9, key: 'away', name: 'Test Rival', tag: 'TST' };

function fresh(format: 3 | 5 = 5, mode: Series['mode'] = 'hard'): Series {
  return createSeries({ id: 't', title: 'Test', format, mode, home: CLOUD9, away: AWAY });
}

/** Ten-pick game templates with disjoint picks so they can chain under Hard Fearless. */
const G1 = ['kalista', 'rumble', 'vi', 'azir', 'rell', 'ksante', 'orianna', 'kaisa', 'xinzhao', 'sejuani', 'varus', 'taliyah', 'alistar', 'jax', 'leona', 'aurora', 'nautilus', 'rakan', 'ambessa', 'gnar'];
const G2 = ['azir', 'kalista', 'rumble', 'skarner', 'ezreal', 'hwei', 'ksante', 'vi', 'ahri', 'wukong', 'xayah', 'rell', 'jax', 'aurora', 'syndra', 'renekton', 'jinx', 'renata', 'galio', 'aatrox'];
const G3 = ['azir', 'kalista', 'rumble', 'ezreal', 'hwei', 'syndra', 'skarner', 'jarvan', 'viktor', 'leesin', 'aphelios', 'alistar', 'aurora', 'jax', 'leona', 'renekton', 'thresh', 'braum', 'camille', 'jayce'];
const G4 = ['azir', 'kalista', 'rumble', 'ezreal', 'hwei', 'syndra', 'maokai', 'corki', 'sion', 'poppy', 'zeri', 'leona', 'aurora', 'jax', 'renekton', 'gwen', 'lulu', 'smolder', 'karma', 'fiora'];

// ── 1. Tournament draft order ───────────────────────────────────────────────

describe('tournament draft sequence', () => {
  it('follows the exact 20-step pro order', () => {
    expect(DRAFT_SEQUENCE.map((s) => s.label)).toEqual([
      'BB1', 'RB1', 'BB2', 'RB2', 'BB3', 'RB3',
      'BP1', 'RP1', 'RP2', 'BP2', 'BP3', 'RP3',
      'RB4', 'BB4', 'RB5', 'BB5',
      'RP4', 'BP4', 'BP5', 'RP5',
    ]);
  });

  it('has 5 bans and 5 picks per side across four phases', () => {
    for (const side of ['blue', 'red'] as const) {
      expect(DRAFT_SEQUENCE.filter((s) => s.side === side && s.kind === 'ban')).toHaveLength(5);
      expect(DRAFT_SEQUENCE.filter((s) => s.side === side && s.kind === 'pick')).toHaveLength(5);
    }
    expect(new Set(DRAFT_SEQUENCE.map((s) => s.phase)).size).toBe(4);
    expect(DRAFT_SEQUENCE[12].phase).toBe('Ban Phase 2');
    expect(DRAFT_SEQUENCE[12].side).toBe('red');
  });

  it('advances step by step and completes after 20 actions', () => {
    let s = fresh();
    G1.forEach((id, i) => {
      expect(currentStep(activeGame(s))?.index).toBe(i);
      s = act(s, id);
    });
    expect(isComplete(activeGame(s))).toBe(true);
    expect(currentStep(activeGame(s))).toBeNull();
    const p = gamePicks(activeGame(s));
    expect(p.blue).toEqual(['orianna', 'sejuani', 'varus', 'rakan', 'ambessa']);
    expect(p.red).toEqual(['kaisa', 'xinzhao', 'taliyah', 'nautilus', 'gnar']);
    expect(() => act(s, 'ahri')).toThrow(DraftError);
  });

  it('rejects duplicates within a game and unknown champions', () => {
    const s = act(fresh(), 'kalista');
    expect(canAct(s, 'kalista').ok).toBe(false);
    expect(() => act(s, 'kalista')).toThrow(/already used/);
    expect(() => act(s, 'not-a-champ')).toThrow(/Unknown champion/);
  });

  it('never mutates the input series', () => {
    const s = fresh();
    const before = toJSON(s);
    act(s, 'kalista');
    swapSides(s);
    expect(toJSON(s)).toBe(before);
  });
});

// ── 2. Fearless lockouts ────────────────────────────────────────────────────

describe('fearless lockout rules', () => {
  it('Hard Fearless locks G1 picks for BOTH teams in G2 (bans stay free)', () => {
    let s = playGame(fresh(), 0, G1, 'home');
    s = setActive(s, 1);
    const home = fearlessLocks(s, 1, 'home');
    const away = fearlessLocks(s, 1, 'away');
    expect(home.size).toBe(10);
    expect([...home.keys()].sort()).toEqual([...away.keys()].sort());
    expect(home.get('kaisa')).toEqual({ game: 1, by: 'away' });
    expect(home.has('kalista')).toBe(false); // banned, not picked
    expect(canAct(s, 'orianna').ok).toBe(false);
    expect(canAct(s, 'kalista').ok).toBe(true);
  });

  it('propagates cumulative locks across Games 1-5 under Hard Fearless', () => {
    let s = fresh();
    s = playGame(s, 0, G1, 'home');
    s = playGame(s, 1, G2, 'away');
    s = playGame(s, 2, G3, 'home');
    s = playGame(s, 3, G4, 'away');
    expect(fearlessLocks(s, 2, 'home').size).toBe(20);
    expect(fearlessLocks(s, 3, 'away').size).toBe(30);
    const g5 = fearlessLocks(s, 4, 'home');
    expect(g5.size).toBe(40);
    expect(g5.get('fiora')?.game).toBe(4);
    expect(g5.get('orianna')?.game).toBe(1);
    expect(seriesScore(s)).toEqual({ home: 2, away: 2 });
  });

  it('rejects replaying a series that violates Hard Fearless', () => {
    const s = playGame(fresh(), 0, G1);
    const bad = [...G2];
    bad[6] = 'orianna'; // BP1 in G2 = a G1 pick
    expect(() => playGame(s, 1, bad)).toThrow(/Fearless-locked \(picked in G1\)/);
  });

  it('Soft Fearless only locks a team out of its own earlier picks', () => {
    const s = setActive(playGame(fresh(5, 'soft'), 0, G1), 1);
    // In G2 sides alternate: away is Blue, home is Red.
    const home = fearlessLocks(s, 1, 'home');
    const away = fearlessLocks(s, 1, 'away');
    expect(home.has('orianna')).toBe(true);
    expect(home.has('kaisa')).toBe(false);
    expect(away.has('kaisa')).toBe(true);
    expect(away.has('orianna')).toBe(false);
    // away is on Blue and acts first pick at BP1: may take C9's G1 Orianna.
    const s2 = G2.slice(0, 6).reduce(act, s);
    expect(canAct(s2, 'orianna').ok).toBe(true);
    expect(canAct(s2, 'kaisa').ok).toBe(false);
  });

  it('Standard mode disables all lockouts', () => {
    const s = setMode(setActive(playGame(fresh(), 0, G1), 1), 'standard');
    expect(fearlessLocks(s, 1, 'home').size).toBe(0);
    const s2 = G2.slice(0, 6).reduce(act, s);
    expect(canAct(s2, 'orianna').ok).toBe(true);
  });

  it('cannot waste a ban on a champion already locked for the opponent', () => {
    const s = setActive(playGame(fresh(), 0, G1), 1);
    expect(canAct(s, 'orianna').ok).toBe(false);
    expect(canAct(s, 'orianna').reason).toMatch(/locked/);
  });
});

// ── 3. Undo, side swap, flex roles ──────────────────────────────────────────

describe('undo, side swap and flex roles', () => {
  it('undo steps back one action and clears the role slot', () => {
    let s = G1.slice(0, 7).reduce(act, fresh());
    expect(activeGame(s).roles.blue.MID).toBe('orianna');
    s = undo(s);
    expect(activeGame(s).actions).toHaveLength(6);
    expect(activeGame(s).roles.blue.MID).toBeUndefined();
    expect(currentStep(activeGame(s))?.label).toBe('BP1');
    const empty = fresh();
    expect(undo(empty)).toBe(empty);
  });

  it('side swap flips Blue/Red before the first ban and refuses afterwards', () => {
    const s = swapSides(fresh());
    expect(activeGame(s).blueTeam).toBe('away');
    const s2 = act(s, 'kalista');
    expect(() => swapSides(s2)).toThrow(/before the first ban/);
  });

  it('side swap keeps Fearless attribution by team, not by side', () => {
    let s = swapSides(fresh(5, 'soft')); // home is RED in G1
    s = playGame(s, 0, G1);
    // home (red) picked kaisa in G1 under soft mode -> locked for home only
    expect(fearlessLocks(s, 1, 'home').has('kaisa')).toBe(true);
    expect(fearlessLocks(s, 1, 'away').has('kaisa')).toBe(false);
  });

  it('auto-assigns primary role first, then flex roles', () => {
    let s = G1.slice(0, 6).reduce(act, fresh());
    s = act(s, 'gragas'); // BP1 primary TOP
    expect(activeGame(s).roles.blue.TOP).toBe('gragas');
    s = act(act(s, 'kaisa'), 'xinzhao'); // RP1, RP2
    s = act(s, 'jax'); // BP2: TOP taken -> flex JGL
    expect(activeGame(s).roles.blue.JGL).toBe('jax');
  });

  it('flex role swap exchanges two champions (or moves into an empty role)', () => {
    let s = G1.slice(0, 7).reduce(act, fresh()); // orianna MID
    s = act(act(s, 'kaisa'), 'xinzhao');
    s = act(s, 'sejuani');
    s = swapRoles(s, 'blue', 'MID', 'JGL');
    expect(activeGame(s).roles.blue).toEqual({ MID: 'sejuani', JGL: 'orianna' });
    s = swapRoles(s, 'blue', 'JGL', 'SUP');
    expect(activeGame(s).roles.blue).toEqual({ MID: 'sejuani', SUP: 'orianna' });
  });
});

// ── 4. Macro math ───────────────────────────────────────────────────────────

describe('macro evaluator math', () => {
  it('damage split weights carries, frontliners and utility differently', () => {
    expect(damageSplit(['orianna', 'varus'])).toEqual({ physical: 50, magic: 50, flag: null });
    // K'Sante AD frontline (w 0.6, 0.9 phys) + Lulu UTIL (w 0.35, 0.5) -> 0.715 / 0.95
    expect(damageSplit(['ksante', 'lulu']).physical).toBe(75);
    expect(damageSplit(['kalista', 'varus', 'ezreal'])).toEqual({ physical: 90, magic: 10, flag: 'full-ad' });
    expect(damageSplit(['azir', 'orianna', 'syndra']).flag).toBe('full-ap');
    expect(damageSplit([])).toEqual({ physical: 50, magic: 50, flag: null });
  });

  it('power spike curve is the mean early/mid/late of picks', () => {
    // Renekton 82/60/38, Jinx 40/66/90
    expect(spikeCurve(['renekton', 'jinx'])).toEqual({ early: 61, mid: 63, late: 64 });
    expect(spikeCurve([])).toBeNull();
  });

  it('objective radar stays within 0-100 and rewards early jungle tempo for grubs', () => {
    const early = objectiveRadar(['xinzhao', 'renekton', 'leblanc'], { JGL: 'xinzhao', TOP: 'renekton', MID: 'leblanc' });
    const late = objectiveRadar(['kindred', 'ornn', 'azir'], { JGL: 'kindred', TOP: 'ornn', MID: 'azir' });
    for (const r of [early, late]) for (const v of Object.values(r)) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(100);
    expect(early.grubs).toBeGreaterThan(late.grubs);
    const split = objectiveRadar(['fiora', 'jax', 'camille'], {});
    expect(split.sideLane).toBeGreaterThan(early.sideLane);
  });

  it('comp cohesion flags missing engage and an unsafe blind mid', () => {
    const items = cohesion(['ezreal', 'ahri', 'lulu'], { BOT: 'ezreal', MID: 'ahri', SUP: 'lulu' });
    const labels = items.map((i) => i.label);
    expect(labels).toContain('Needs Primary Engage');
    expect(labels).toContain('No Safe Blind Mid Waveclear');
    const good = cohesion(['vi', 'ahri', 'nautilus'], { JGL: 'vi', MID: 'ahri', SUP: 'nautilus' });
    expect(good.map((i) => i.label)).toContain('Strong Pick + Reset Core');
  });

  it('draft edge is blue composite minus red composite', () => {
    const s = buildPreset('c9-vs-apx-bo5');
    const ev = evaluate(s, 0);
    expect(ev.edge).toBeCloseTo(ev.blue.composite - ev.red.composite, 1);
    expect(ev.blue.picks).toHaveLength(5);
  });
});

// ── 5. Presets, depletion, pinch bans, recommendations ──────────────────────

describe('scouting, pinch bans and recommendations', () => {
  const apex = buildPreset('c9-vs-apx-bo5');

  it('Apex preset opens on Game 3 BP1 with 20 champions Fearless-locked', () => {
    expect(apex.active).toBe(2);
    expect(currentStep(activeGame(apex))?.label).toBe('BP1');
    expect(fearlessLocks(apex, 2, 'home').size).toBe(20);
    expect(seriesScore(apex)).toEqual({ home: 1, away: 1 });
    for (const p of PRESETS) expect(() => fromJSON(toJSON(p.build()))).not.toThrow();
  });

  it('raises a depletion alert when an opponent role is down to two comfort picks', () => {
    const bot = poolStatus(apex, 'away').find((r) => r.role === 'BOT');
    expect(bot?.open).toBe(2); // only Aphelios + Zeri left
    const alerts = depletionAlerts(apex);
    const a = alerts.find((x) => x.team === 'away' && x.role === 'BOT');
    expect(a?.text).toBe('Red Bot comfort pool down to 2 picks — pinch ban on B4/B5 forces off-meta');
  });

  it('pinch value grows as Fearless narrows a player pool', () => {
    // Before G3 bans, Kairo has 4 open (kalista, ezreal, aphelios, zeri); after, 2.
    const before = playGame(apex, 2, []);
    const wide = pinchValue(before, 'away', 'aphelios').value;
    const narrow = pinchValue(apex, 'away', 'aphelios').value;
    expect(narrow).toBeGreaterThan(wide);
    expect(narrow).toBeCloseTo((0.7 * 2) / 3, 5);
  });

  it('pinch-ban targets rank scarce signatures above comfort picks', () => {
    const t = pinchBanTargets(apex, 'away', 30);
    const ids = t.map((x) => x.champ);
    expect(ids.indexOf('alistar')).toBeLessThan(ids.indexOf('leona'));
    expect(t.every((x, i) => i === 0 || t[i - 1].value >= x.value)).toBe(true);
    expect(ids).not.toContain('kaisa'); // fearless-locked
  });

  it('ban recommendations are ranked, transparent and only target live opponent picks', () => {
    const s = undo(undo(apex)); // back to BB3, C9 banning
    expect(currentStep(activeGame(s))?.label).toBe('BB3');
    const recs = recommend(s, 5);
    expect(recs).toHaveLength(5);
    expect(recs[0].champ).toBe('skarner');
    const locks = fearlessLocks(s, 2, 'away');
    for (const r of recs) {
      expect(r.kind).toBe('ban');
      expect(locks.has(r.champ)).toBe(false);
      expect(r.score).toBeCloseTo(r.reasons.reduce((a, x) => a + x.value, 0), 1);
    }
    expect(recs.every((r, i) => i === 0 || recs[i - 1].score >= r.score)).toBe(true);
    expect(recs[0].reasons.some((x) => /Denies Wraithe/.test(x.label))).toBe(true);
  });

  it('pick recommendations fill open roles, skip locks and explain every point', () => {
    const recs = recommend(apex, 5);
    const g = activeGame(apex);
    for (const r of recs) {
      expect(r.kind).toBe('pick');
      expect(champ(r.champ).roles).toContain(r.role);
      expect(canAct(apex, r.champ).ok).toBe(true);
      expect(g.roles.blue[r.role!]).toBeUndefined();
      expect(r.reasons.length).toBeGreaterThan(0);
    }
    const denies = recommend(apex, 70).find((r) => r.champ === 'aphelios');
    expect(denies?.reasons.some((x) => x.label === 'Denies opponent remaining comfort BOT')).toBe(true);
    // Clicking a recommendation locks it directly into the slot
    const after = act(apex, recs[0].champ);
    expect(activeGame(after).actions[6]).toBe(recs[0].champ);
  });
});

// ── 6. Branches, format, JSON ───────────────────────────────────────────────

describe('series branching, format and JSON round-trip', () => {
  it('saves, switches and deletes what-if branches (max 4)', () => {
    let s = buildPreset('c9-vs-apx-bo5');
    s = saveBranch(s, 'Branch A: Pinch Bot');
    s = act(s, 'aphelios');
    s = saveBranch(s, 'Branch B: Dive Comp');
    expect(s.branches.map((b) => b.id)).toEqual(['br-1', 'br-2']);
    s = loadBranch(s, 'br-1');
    expect(activeGame(s).actions).toHaveLength(6);
    s = loadBranch(s, 'br-2');
    expect(activeGame(s).actions[6]).toBe('aphelios');
    expect(activeGame(s).roles.blue.BOT).toBe('aphelios');
    s = saveBranch(saveBranch(s, 'C'), 'D');
    expect(s.branches).toHaveLength(MAX_BRANCHES);
    expect(() => saveBranch(s, 'E')).toThrow(/Up to 4/);
    s = deleteBranch(s, 'br-1');
    expect(s.branches).toHaveLength(3);
    expect(saveBranch(s, '').branches.at(-1)?.id).toBe('br-5');
  });

  it('switching format keeps completed games and clamps the active game', () => {
    const s = buildPreset('c9-vs-apx-bo5');
    const bo3 = setFormat(s, 3);
    expect(bo3.games).toHaveLength(3);
    expect(bo3.active).toBe(2);
    const back = setFormat(bo3, 5);
    expect(back.games).toHaveLength(5);
    expect(back.games[3].blueTeam).toBe('away');
    expect(() => setWinner(back, 3, 'home')).toThrow(/Finish the draft/);
  });

  it('JSON round-trip is lossless and tampered Fearless states are rejected', () => {
    let s = buildPreset('c9-vs-apx-bo5');
    s = swapRoles(saveBranch(s, 'A'), 'blue', 'TOP', 'MID', 0);
    const back = fromJSON(toJSON(s));
    expect(back).toEqual(s);
    const raw = JSON.parse(toJSON(s));
    raw.games[2].actions.push('orianna'); // G1 pick at BP1 in G3
    expect(() => fromJSON(JSON.stringify(raw))).toThrow(/Fearless-locked/);
    expect(() => fromJSON('{nope')).toThrow(/not parseable/);
    const badRoles = JSON.parse(toJSON(s));
    badRoles.games[0].roles.blue.TOP = 'ahri';
    expect(() => fromJSON(JSON.stringify(badRoles))).toThrow(/roles/);
  });
});

// ── 7. Autopilot (Step / Play out) and ?demo=mid ───────────────────────────

describe('autopilot step, play-out and ?demo=mid', () => {
  const apex = buildPreset('c9-vs-apx-bo5');

  it('Step locks exactly the #1 ranked recommendation into the active slot', () => {
    const top = recommend(apex, 1)[0];
    expect(recommendNextSlot(apex)).toEqual(top);
    const next = autoStep(apex);
    expect(activeGame(next).actions).toEqual([...activeGame(apex).actions, top.champ]);
    expect(currentStep(activeGame(next))?.label).toBe('RP1');
    expect(activeGame(apex).actions).toHaveLength(6); // input untouched
  });

  it('Play out completes the active game legally, deterministically, and leaves other games alone', () => {
    const a = autoFill(apex);
    const b = autoFill(apex);
    expect(a).toEqual(b);
    const g = activeGame(a);
    expect(isComplete(g)).toBe(true);
    expect(new Set(g.actions).size).toBe(20);
    expect(Object.keys(g.roles.blue).sort()).toEqual(['BOT', 'JGL', 'MID', 'SUP', 'TOP']);
    expect(Object.keys(g.roles.red).sort()).toEqual(['BOT', 'JGL', 'MID', 'SUP', 'TOP']);
    expect(a.games.slice(0, 2)).toEqual(apex.games.slice(0, 2));
    expect(a.games.slice(3)).toEqual(apex.games.slice(3));
    // Hard Fearless held at every slot: the replay through the rules engine accepts it.
    expect(() => fromJSON(toJSON(a))).not.toThrow();
    // Each step matches what Step would have done one slot at a time.
    let s = apex;
    for (let i = 6; i < 20; i++) s = autoStep(s);
    expect(activeGame(s).actions).toEqual(g.actions);
    // No-op once complete; recommendNextSlot reports nothing left.
    expect(autoStep(a)).toBe(a);
    expect(recommendNextSlot(a)).toBeNull();
  });

  it('Undo rolls a play-out back one slot at a time to the exact starting state', () => {
    let s = autoFill(apex);
    for (let i = 0; i < 14; i++) s = undo(s);
    expect(activeGame(s)).toEqual(activeGame(apex));
  });

  it('a played-out G3 feeds Game 4 Fearless locks and depletion', () => {
    const done = setActive(setWinner(autoFill(apex), 2, 'home'), 3);
    expect(fearlessLocks(done, 3, 'home').size).toBe(30);
    expect(fearlessLocks(done, 3, 'away').size).toBe(30);
    const before = poolStatus(setActive(apex, 3), 'away').reduce((n, r) => n + r.alive, 0);
    const after = poolStatus(done, 'away').reduce((n, r) => n + r.alive, 0);
    expect(after).toBeLessThan(before);
    expect(recommend(done, 3).length).toBe(3);
  });

  it('?demo=mid lands on Apex G3 after RP4: 10 bans, 7 picks, C9 on the clock for BP4', () => {
    const d = demoMidSeries();
    const g = activeGame(d);
    expect(d.active).toBe(2);
    expect(g.actions).toHaveLength(6 + DEMO_MID_STEPS);
    expect(currentStep(g)?.label).toBe('BP4');
    expect(gamePicks(g).blue).toHaveLength(3);
    expect(gamePicks(g).red).toHaveLength(4);
    expect(DRAFT_SEQUENCE.slice(0, g.actions.length).filter((x) => x.kind === 'ban')).toHaveLength(10);
    expect(g.actions.slice(0, 6)).toEqual(activeGame(apex).actions);
    expect(d).toEqual(demoMidSeries()); // deterministic
    expect(d.games.slice(0, 2)).toEqual(apex.games.slice(0, 2));
    expect(fromJSON(toJSON(d))).toEqual(d);
    const ev = evaluate(d);
    expect(ev.blue.curve).not.toBeNull();
    expect(ev.red.curve).not.toBeNull();
    expect(ev.blue.cohesion.length + ev.red.cohesion.length).toBeGreaterThan(0);
    expect(ev.blue.radar.grubs).toBeGreaterThan(0);
  });
});

// ── 8. Data & CSS hygiene ───────────────────────────────────────────────────

describe('dataset and anti-AI-slop CSS hygiene', () => {
  it('ships 65+ champions with complete, consistent coaching metadata', () => {
    expect(CHAMPIONS.length).toBeGreaterThanOrEqual(65);
    const ids = new Set(CHAMPIONS.map((c) => c.id));
    expect(ids.size).toBe(CHAMPIONS.length);
    for (const c of CHAMPIONS) {
      expect(c.roles.length).toBeGreaterThan(0);
      expect(c.tags.length).toBeGreaterThan(0);
      for (const v of [c.spikes.early, c.spikes.mid, c.spikes.late, c.grubs, c.drake]) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(100);
      for (const x of [...c.synergies, ...c.counters]) expect(ids.has(x)).toBe(true);
    }
    for (const r of ['TOP', 'JGL', 'MID', 'BOT', 'SUP'] as const) expect(CHAMPIONS.filter((c) => c.roles[0] === r).length).toBeGreaterThanOrEqual(10);
  });

  it('app.css uses the broadcast palette with no neon glow, pill chips or severity stripes', () => {
    const css = readFileSync(fileURLToPath(new URL('../styles/app.css', import.meta.url)), 'utf8');
    for (const token of ['#0B0E14', '#12161F', 'rgba(235, 239, 246, 0.09)', '#ECEFF4', '#00AEEF', '#E63946', '#C89B3C', '#2DD4A8']) {
      expect(css).toContain(token);
    }
    for (const font of ['Barlow Condensed', 'DM Sans', 'JetBrains Mono', 'tabular-nums']) expect(css).toContain(font);
    // no purple / violet neon
    expect(css).not.toMatch(/#(8b5cf6|a855f7|7c3aed|9333ea|c084fc|6d28d9|d946ef|e879f9)/i);
    expect(css).not.toMatch(/\b(purple|violet|magenta|fuchsia)\b/i);
    // shadows are elevation only: dark rgba(0,0,0,x) drops and faint white specular bevels (alpha <= 0.16),
    // never coloured glows; no text glows or drop-shadow filters at all
    const shadows = [...css.matchAll(/(?:box-shadow|--spec(?:-hi)?|--lift(?:-sm)?):([^;]+);/g)].map((m) => m[1]);
    expect(shadows.length).toBeGreaterThan(0);
    for (const sh of shadows) {
      expect(sh).not.toMatch(/#[0-9a-f]{3,8}\b|hsla?\(|\b(?:white|black|blue|red|cyan|gold)\b/i);
      for (const [, r, gg, bb, alpha] of sh.matchAll(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/g)) {
        const rgb = `${r},${gg},${bb}`;
        expect(['0,0,0', '255,255,255']).toContain(rgb);
        if (rgb === '255,255,255') expect(Number(alpha)).toBeLessThanOrEqual(0.16);
      }
      const vars = sh.match(/var\(--[a-z-]+\)/g) ?? [];
      for (const v of vars) expect(['var(--spec)', 'var(--spec-hi)', 'var(--lift)', 'var(--lift-sm)']).toContain(v);
    }
    expect(css).not.toMatch(/text-shadow/);
    expect(css).not.toMatch(/drop-shadow/);
    // zero-scroll 1280x800 desk frame stays intact
    expect(css).toMatch(/\.desk \{[^}]*min-width: 1280px; min-height: 800px;[^}]*overflow: hidden;/);
    expect(css).toMatch(/\.grid \{[^}]*repeat\(15, 1fr\)/);
    // no pill / oval chips
    expect(css).not.toMatch(/border-radius:\s*(9{2,}px|[2-9]\dpx|50%|\d+rem)/);
    // border-left only ever as a neutral 1px hairline divider, never a coloured stripe
    const lefts = css.match(/border-left:[^;]+;/g) ?? [];
    for (const l of lefts) expect(l).toMatch(/border-left:\s*1px solid var\(--hair(-2)?\);/);
    expect(css).not.toMatch(/border-left-color/);
  });
});
