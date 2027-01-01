import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CHAMPIONS, champ } from '../data/champions';
import { CLOUD9, DEMO_MID_STEPS, PRESETS, buildPreset, demoMidSeries } from '../data/presets';
import {
  DRAFT_SEQUENCE,
  DraftError,
  FearlessConflictError,
  MAX_BRANCHES,
  RefusalError,
  act,
  actingTeam,
  activeGame,
  canAct,
  createSeries,
  currentStep,
  deleteBranch,
  gameBans,
  fearlessConflicts,
  fearlessLocks,
  fromJSON,
  gamePicks,
  isComplete,
  loadBranch,
  lockProvenance,
  picksByTeam,
  playGame,
  saveBranch,
  setActive,
  setFormat,
  setMode,
  setWinner,
  seriesScore,
  sideOfTeam,
  swapRoles,
  swapSides,
  toJSON,
  undo,
} from './draft';
import {
  OBJECTIVES,
  autoFill,
  autoStep,
  cohesion,
  damageProfile,
  damageSplit,
  depletionAlerts,
  evaluate,
  objectiveRadar,
  opponentFlexAlert,
  pinchBanTargets,
  pinchValue,
  pinchWatch,
  poolStatus,
  powerWindow,
  recommend,
  recommendNextSlot,
  seriesAttrition,
  spikeCurve,
  tacticalCallout,
} from './macro';
import {
  ImportError,
  SAMPLE_GRID_JSON,
  SAMPLE_PRO_CSV,
  applyScoutProfile,
  importMatchData,
  parseProCsv,
  resolveChampion,
} from './importer';
import { DISCORD_LIMIT, discordSafe, formatDiscordBrief } from './brief';
import { COMFORT_FLOOR, compareBranches, saveComparisonPair } from './branchDiff';
import {
  TURN_MS,
  clockLabel,
  createClock,
  pauseClock,
  resetClock,
  startClock,
  syncTurn,
  tickClock,
  turnKeyOf,
  urgencyOf,
} from './turnClock';
import { flexCounterAlert, previewFlex, readFlex, seatPick, sideFlex, unresolvedFlex } from './flex';
import { stageHotkey } from './hotkeys';
import { dryPools, lockTrail, revertSimulation, sameDrafts, simRange, simulateRemainingSeries } from './seriesSim';
import { boardKey, resolveHighlight, type HighlightInput } from './highlight';
import { analyzePoolSurvival, sheetPinchBans, survivalStatus } from './poolSurvival';
import {
  SHARE_CHAMPIONS,
  SHARE_PRESETS,
  SHARE_URL_BUDGET,
  ShareError,
  buildShareLink,
  crc32,
  decodeShare,
  fromBase64Url,
  packShare,
  shareCodeFrom,
  toBase64Url,
} from './shareLink';
import { TIER1_BY_ROLE, cliffCall, cliffDemand, forecastCliff, projectSeries, tier1Cliff, type CliffBoard } from './cliff';
import { buildSeriesReport, mdSafe, reportFilename } from './seriesReport';
import { FULL_DEPTH, compareCost, lineCost, moveCost, poolEntropy, roleEntropy, type Depth } from './poolCost';
import { ROLES, type Branch, type PoolEntry, type Role, type Series, type TeamProfile } from './types';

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

/**
 * Apex G3 after RP4 as v2.6's `?demo=mid` drafted it: no flex picks. Behaviour
 * tests use this fixed board, so they do not move when the coach's ranking does.
 */
const MID_PICKS = ['alistar', 'renekton', 'aurora', 'leesin', 'syndra', 'jax', 'camille', 'aphelios', 'ashe', 'zeri', 'smolder'];
function midBoard(): Series {
  const apex = buildPreset('c9-vs-apx-bo5');
  return playGame(apex, 2, [...activeGame(apex).actions, ...MID_PICKS]);
}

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

  it('raises a depletion alert when an opponent role is down to two picks, naming a Pocket apart', () => {
    const bot = poolStatus(apex, 'away').find((r) => r.role === 'BOT');
    expect(bot?.open).toBe(2); // only Aphelios + Zeri left
    expect(bot?.entries.filter((e) => e.state === 'open').map((e) => `${e.champ} ${e.tier}`)).toEqual(['aphelios Comfort', 'zeri Pocket']);
    const alerts = depletionAlerts(apex);
    const a = alerts.find((x) => x.team === 'away' && x.role === 'BOT');
    expect(a?.text).toBe('Red Bot pool down to 1 sig/comfort (+1 pocket) — pinch ban on B4/B5 forces off-meta');

    // After all 10 bans are closed, never advise B4/B5 bans; reconcile sig/comfort vs pocket and prep G4
    const mid = midBoard();
    const sup = depletionAlerts(mid).find((x) => x.team === 'away' && x.role === 'SUP');
    expect(sup?.severity).toBe('critical');
    expect(sup?.text).toBe('Red Support pool down to 1 sig/comfort (+1 pocket) — bans closed; prep G4 pinch ban');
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

  it('refuses an import whose team profile the desk cannot render (no boot crash loop)', () => {
    const good = JSON.parse(toJSON(buildPreset('c9-vs-apx-bo5')));
    const broken: ((raw: any) => void)[] = [
      (raw) => { raw.away = { key: 'away', name: 'X', tag: 'X' }; },
      (raw) => { raw.home.roster = null; },
      (raw) => { raw.away.roster[0].pool = [{ champ: 'notachamp', tier: 'Signature', games: 1, winRate: 50 }]; },
      (raw) => { raw.away.roster[0].pool[0].tier = 'Main'; },
      (raw) => { raw.home.bans = { blue: [] }; },
      (raw) => { raw.away.macro.notes = 'text'; },
      (raw) => { delete raw.away.macro.grubsPrio; },
      (raw) => { raw.notes = null; },
    ];
    for (const edit of broken) {
      const raw = JSON.parse(JSON.stringify(good));
      edit(raw);
      expect(() => fromJSON(JSON.stringify(raw))).toThrow(DraftError);
    }
    for (const p of PRESETS) expect(() => fromJSON(toJSON(p.build()))).not.toThrow();
    expect(() => fromJSON(toJSON(demoMidSeries()))).not.toThrow();
  });

  it('refuses an imported result on an unfinished draft, like setWinner and share links do', () => {
    const raw = JSON.parse(toJSON(buildPreset('c9-vs-apx-bo5')));
    const open = raw.games.findIndex((g: { actions: string[] }) => g.actions.length < 20);
    raw.games[open].winner = 'home';
    expect(() => fromJSON(JSON.stringify(raw))).toThrow(/result on an unfinished draft/);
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

// ── 8. Match-data importer, tactical callout, attrition ────────────────────

const HEADER = 'game_id,side,opponent,picks,bans,first_grubs,first_drake,herald_tower,lane_swap,win';
const ROW = "G1,blue,Cloud9,K'Sante|Vi|Azir|Kai'Sa|Rell,Orianna|Sejuani|Ashe,1,0,1,0,1";

describe('GRID JSON & Pro CSV scouting importer', () => {
  it('builds a full opponent profile from the sample Pro CSV', () => {
    const r = importMatchData(SAMPLE_PRO_CSV);
    expect(r.format).toBe('pro-csv');
    expect(r.warnings).toEqual([]);
    expect([r.games.length, r.wins, r.losses]).toEqual([12, 8, 4]);
    const p = r.profile;
    expect([p.key, p.name, p.tag]).toEqual(['away', 'Ironvale Esports', 'IVE']);
    expect(p.roster.map((x) => x.handle)).toEqual(['Crag', 'Fenwick', 'Lumen', 'Quiver', 'Bastille']);
    const bot = p.roster.find((x) => x.role === 'BOT')!;
    expect(bot.pool.map((e) => [e.champ, e.tier, e.games])).toEqual([
      ['kaisa', 'Signature', 4], ['kalista', 'Signature', 4], ['varus', 'Comfort', 2], ['xayah', 'Pocket', 1], ['zeri', 'Pocket', 1],
    ]);
    expect(bot.pool[0].winRate).toBe(75); // Kai'Sa 3 of 4
    for (const pl of p.roster) expect(pl.pool.filter((e) => e.tier === 'Signature').length).toBeLessThanOrEqual(2);
    // Phase-1 bans = first three bans, rated per side (6 blue, 6 red games)
    expect(p.bans.blue[0]).toEqual({ champ: 'orianna', rate: 83 });
    expect(p.bans.red[0]).toEqual({ champ: 'corki', rate: 83 });
    expect(p.bans.blue.some((b) => b.champ === 'jinx')).toBe(false); // Jinx is only ever banned 4th
    expect(p.macro).toMatchObject({ grubsPrio: 83, firstDrakePrio: 33, heraldToTower: 67, laneSwap: 25 });
    expect(p.macro.notes[0]).toBe('Imported 12 games (8–4) from Pro CSV');
    expect(p.source).toEqual({ kind: 'pro-csv', games: 12, label: 'synthetic Pro CSV · 12 games' });
    expect(importMatchData(SAMPLE_PRO_CSV)).toEqual(r); // deterministic
  });

  it('parses GRID-style series JSON, auto-scouting the non-Cloud9 team and reading bans from draftActions', () => {
    const r = importMatchData(SAMPLE_GRID_JSON);
    expect(r.format).toBe('grid-json');
    expect([r.profile.name, r.profile.tag, r.games.length, r.wins, r.losses]).toEqual(['Tidewater Esports', 'TDW', 5, 3, 2]);
    expect(r.games.map((g) => g.side)).toEqual(['blue', 'red', 'blue', 'red', 'blue']);
    expect(r.games[0].bans).toEqual(['skarner', 'rumble', 'kalista', 'nautilus', 'ambessa']);
    expect(r.profile.roster[0].pool.map((e) => e.champ)).toEqual(['jayce', 'ornn', 'camille', 'gragas', 'sion']);
    expect(r.profile.bans.blue.map((b) => [b.champ, b.rate])).toEqual([['rumble', 100], ['kalista', 67], ['skarner', 67], ['aurora', 33]]);
    expect(r.profile.bans.red.map((b) => [b.champ, b.rate])).toEqual([['kalista', 100], ['rumble', 100], ['galio', 50], ['hwei', 50]]);
    expect(r.profile.macro).toMatchObject({ grubsPrio: 20, firstDrakePrio: 80, heraldToTower: 40, laneSwap: 20 });
    const c9 = importMatchData(SAMPLE_GRID_JSON, { scout: 'C9' });
    expect(c9.profile.name).toBe('Cloud9');
    expect(c9.profile.roster.find((x) => x.role === 'MID')!.pool.map((e) => e.champ)).toEqual(['azir', 'ahri', 'taliyah', 'aurora', 'galio']);
    // Roles are inferred when the feed omits them
    const raw = JSON.parse(SAMPLE_GRID_JSON);
    for (const g of raw.data.seriesState.games) for (const t of g.teams) for (const pl of t.players) delete pl.role;
    const inferred = importMatchData(JSON.stringify(raw));
    expect(inferred.profile.roster.find((x) => x.role === 'SUP')!.pool.map((e) => e.champ)).toEqual(['rakan', 'thresh', 'braum', 'karma', 'nami']);
  });

  it('resolves champion names, ids and aliases', () => {
    expect(resolveChampion("Kai'Sa")).toBe('kaisa');
    expect(resolveChampion('MonkeyKing')).toBe('wukong');
    expect(resolveChampion('Jarvan IV')).toBe('jarvan');
    expect(resolveChampion('renata glasc')).toBe('renata');
    expect(resolveChampion('Not A Champ')).toBeNull();
    const csv = parseProCsv(`${HEADER},players\nG1,b,X,ksante|vi|azir|kaisa|rell,,,,,,,A|B|C|D|E`);
    expect(csv.games[0].picks.map((p) => p.player)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(csv.games[0].firstGrubs).toBeNull(); // blank = unknown, not false
  });

  it('rejects malformed input with a specific, line-numbered error', () => {
    const bad = (text: string, re: RegExp) => {
      expect(() => importMatchData(text)).toThrow(ImportError);
      expect(() => importMatchData(text)).toThrow(re);
    };
    bad('', /Paste a Pro CSV/);
    bad('game_id,side\nG1,blue', /missing columns: opponent, picks/);
    bad(`${HEADER}\nG1,purple,C9,a|b|c|d|e,,1,0,1,0,1`, /Line 2: side must be blue or red/);
    bad(`${HEADER}\nG1,blue,C9,ksante|vi|azir,,1,0,1,0,1`, /Line 2: picks needs 5 champions/);
    bad(`${HEADER}\nG1,blue,C9,ksante|vi|azir|kaisa|rell,,maybe,0,1,0,1`, /Line 2: first_grubs must be/);
    bad(`${HEADER}\n${ROW},extra`, /Line 2: expected 10 fields, found 11/);
    bad(`${HEADER}\n"G1,blue`, /unterminated quoted field/);
    bad(HEADER, /No usable games/);
    bad('{"games": [', /not parseable/);
    bad('{"teams": []}', /needs a "games" array/);
    bad('{"games": [{"teams": [{"name": "X", "side": "green", "players": []}]}]}', /side must be blue or red/);
    expect(() => importMatchData(SAMPLE_GRID_JSON, { scout: 'Nobody' })).toThrow(/does not appear/);
    // Unknown champions are skipped with a warning instead of failing the whole import
    const r = importMatchData(`# team: Test Five (TF5)\n${HEADER}\nG1,blue,C9,ksante|Notachamp|azir|kaisa|rell,Ziggs|Nope,1,0,1,0,1`);
    expect(r.profile.tag).toBe('TF5');
    expect(r.warnings).toEqual(['Line 3: unknown champion "Notachamp" skipped', 'Line 3: unknown ban "Nope" skipped']);
    expect(r.profile.roster.find((x) => x.role === 'JGL')!.pool).toEqual([]);
  });

  it('loads into the active series as the scouted opponent without touching draft state', () => {
    const apex = buildPreset('c9-vs-apx-bo5');
    const s = applyScoutProfile(apex, importMatchData(SAMPLE_PRO_CSV).profile);
    expect(s.away.name).toBe('Ironvale Esports');
    expect(s.title).toBe('Cloud9 vs Ironvale Esports');
    expect(s.games).toEqual(apex.games);
    expect(s.home).toBe(apex.home);
    expect(fromJSON(toJSON(s))).toEqual(s); // persists through the validated round-trip
    expect(poolStatus(s, 'away').find((r) => r.role === 'BOT')!.player).toBe('Quiver');
    // Kai'Sa and Kalista were picked in G1/G2, so they are Fearless-locked in Quiver's imported pool
    const bot = poolStatus(s, 'away').find((r) => r.role === 'BOT')!;
    expect(bot.entries.filter((e) => e.state === 'locked').map((e) => e.champ).sort()).toEqual(['kaisa', 'varus', 'xayah']);
    expect(recommend(s, 3)).toHaveLength(3);
  });
});

// ── 8b. One-click match logs → live recomputation ─────────────────────────

describe('one-click match logs', () => {
  const logs = { csv: SAMPLE_PRO_CSV, bo5: SAMPLE_GRID_JSON };
  const load = (series: Series, text: string) => applyScoutProfile(series, importMatchData(text).profile);
  const apex = buildPreset('c9-vs-apx-bo5');

  it('parse cleanly into two different opponents, each marked synthetic', () => {
    const [csv, bo5] = [importMatchData(logs.csv), importMatchData(logs.bo5)];
    expect([csv.warnings, bo5.warnings]).toEqual([[], []]);
    expect([csv.profile.source, bo5.profile.source]).toEqual([
      { kind: 'pro-csv', games: 12, label: 'synthetic Pro CSV · 12 games' },
      { kind: 'grid-json', games: 5, label: 'synthetic GRID JSON · 5 games' },
    ]);
    const shape = (p: TeamProfile) => [p.name, p.tag, p.roster.map((x) => x.handle), p.roster.map((x) => x.pool[0].champ), p.bans, p.macro.firstDrakePrio];
    shape(csv.profile).forEach((part, i) => expect(part).not.toEqual(shape(bo5.profile)[i]));
  });

  it('ships a Bo5 that is legal under Hard Fearless: no repeat picks and no ban of a locked champion', () => {
    const games = JSON.parse(SAMPLE_GRID_JSON).data.seriesState.games as { teams: { players: { character: { name: string } }[] }[]; draftActions: { draftable: { name: string } }[] }[];
    const locked = new Set<string>();
    expect(games).toHaveLength(5);
    for (const g of games) {
      const picks = g.teams.flatMap((t) => t.players.map((p) => resolveChampion(p.character.name)!));
      const bans = g.draftActions.map((a) => resolveChampion(a.draftable.name)!);
      expect([picks.length, bans.length]).toEqual([10, 10]);
      expect(new Set([...picks, ...bans]).size).toBe(20);
      expect([...picks, ...bans].filter((id) => !id || locked.has(id))).toEqual([]);
      picks.forEach((id) => locked.add(id));
    }
    expect(locked.size).toBe(50);
  });

  it('tiers a single Fearless series by pick order, and counts games once a champion repeats', () => {
    const bot = (text: string) => importMatchData(text).profile.roster.find((x) => x.role === 'BOT')!.pool.map((e) => `${e.champ}:${e.tier}`);
    expect(bot(SAMPLE_GRID_JSON)).toEqual(['kaisa:Signature', 'jhin:Signature', 'varus:Comfort', 'aphelios:Comfort', 'lucian:Pocket']);
    const repeat = JSON.parse(SAMPLE_GRID_JSON);
    const games = repeat.data.seriesState.games;
    games.push({ ...games[1], id: 'g6' });
    const r = importMatchData(JSON.stringify(repeat));
    expect(r.profile.roster.find((x) => x.role === 'BOT')!.pool[0]).toMatchObject({ champ: 'jhin', tier: 'Signature', games: 2 });
    expect(r.profile.macro.notes.join()).not.toMatch(/pick order/);
    expect(importMatchData(SAMPLE_GRID_JSON).profile.macro.notes).toContain('Fearless series: tiers follow pick order (G1–G2 signature)');
    // One game cannot show a priority order
    const opener = JSON.parse(SAMPLE_GRID_JSON);
    opener.data.seriesState.games.length = 1;
    expect(importMatchData(JSON.stringify(opener)).profile.roster.every((x) => x.pool.every((e) => e.tier === 'Pocket'))).toBe(true);
    // Game order comes from sequenceNumber, not from where a game sits in the file
    const shuffled = JSON.parse(SAMPLE_GRID_JSON);
    shuffled.data.seriesState.games.reverse();
    expect(importMatchData(JSON.stringify(shuffled)).profile).toEqual(importMatchData(SAMPLE_GRID_JSON).profile);
  });

  it.each(Object.entries(logs))('%s recomputes pools, pinch bans and the Draft Coach the same way every time', (_, text) => {
    const next = load(apex, text);
    expect(next.games).toEqual(apex.games);
    expect(poolStatus(next, 'away').map((p) => p.player)).not.toEqual(poolStatus(apex, 'away').map((p) => p.player));
    expect(pinchBanTargets(next, 'away')).not.toEqual(pinchBanTargets(apex, 'away'));
    expect(analyzePoolSurvival(next, next.away).alert).not.toBe(analyzePoolSurvival(apex, apex.away).alert);
    expect(recommend(next, 71)).not.toEqual(recommend(apex, 71));
    expect(recommend(load(apex, text), 71)).toEqual(recommend(next, 71));
    expect(fromJSON(toJSON(next))).toEqual(next);
    expect(opened(codeOf(buildShareLink(next, APEX_ID, HERE).url)).series).toEqual(next);
  });

  it('give the Draft Coach different bans, each explained by the imported players', () => {
    const sandbox = buildPreset('sandbox-bo5'); // Cloud9 bans first
    const calls = Object.values(logs).map((text) => recommend(load(sandbox, text), 5));
    expect(calls[0].map((c) => c.champ)).not.toEqual(calls[1].map((c) => c.champ));
    const denies = calls.map((list) => list.flatMap((c) => c.reasons.map((r) => r.label)).filter((l) => l.startsWith('Denies ')));
    expect(denies[0].length).toBeGreaterThan(0);
    expect(denies[1].length).toBeGreaterThan(0);
    for (const l of denies[0]) expect(l).toMatch(/^Denies (Crag|Fenwick|Lumen|Quiver|Bastille) /);
    for (const l of denies[1]) expect(l).toMatch(/^Denies (Brine|Skua|Marrow|Kelpie|Fathom) /);
    for (const list of calls) for (const c of list) expect(Math.round(c.reasons.reduce((n, r) => n + r.value, 0) * 10) / 10).toBe(c.score);
  });

  it('call the pinch ban on the Bo5 opponent live on the Apex board', () => {
    const next = load(apex, SAMPLE_GRID_JSON);
    expect(analyzePoolSurvival(next, next.away).alert).toBe('PINCH RISK · Kelpie (TDW BOT) is down to 2 sig/comfort picks for G4: pinch-ban Jhin, leaving only Aphelios.');
    expect(pinchBanTargets(next, 'away', 1)[0]).toMatchObject({ champ: 'jhin' });
  });
});

describe('tactical callout and series attrition', () => {
  const apex = buildPreset('c9-vs-apx-bo5');
  const demo = midBoard();

  it('explains spikes, Fearless future impact and denial for a pick', () => {
    const c = tacticalCallout(demo, 'leona');
    expect(c).toMatchObject({ kind: 'pick', team: 'home', role: 'SUP', peak: 'Early' });
    expect(c.fearless.map((l) => l.text)).toEqual([
      'Leaves 5 Support Engage picks for G4–G5',
      'Burns C9 Support pocket: 2 pool picks left for G4–G5',
      'Denies Halberd comfort SUP for the series',
    ]);
    expect(c.matchup).toEqual([{ tone: 'neg', text: 'Blind risk: Karma & Nami still open' }]);
    // Alistar is Halberd's last Signature still alive at G3 BP1
    expect(tacticalCallout(apex, 'alistar').fearless.at(-1)).toEqual({ tone: 'pos', text: "Denies Halberd's last Signature SUP for the series" });
    expect(tacticalCallout(apex, 'vi').synergy[0].text).toBe('Adds the primary engage this comp lacks');
  });

  it('lists synergies with our picks and counters into drafted enemies', () => {
    // C9 blue: Sejuani picked; Apex red: Smolder picked
    let s = playGame(fresh(), 0, ['kalista', 'rumble', 'azir', 'skarner', 'rell', 'aurora', 'sejuani', 'smolder', 'jinx']);
    s = act(s, 'ksante'); // BP2
    const c = tacticalCallout(s, 'orianna'); // BP3 on the clock
    expect(c.kind).toBe('pick');
    expect(c.synergy[0]).toEqual({ tone: 'pos', text: 'Pairs with Sejuani' });
    const v = tacticalCallout(s, 'varus');
    expect(v.matchup[0]).toEqual({ tone: 'pos', text: 'Punishes Smolder weak early lane' });
    const t = tacticalCallout(s, 'thresh');
    expect(t.matchup.some((l) => l.text === 'Punishes Smolder weak early lane')).toBe(true);
    // Ban-phase perspective and mode-dependent Fearless lines
    const ban = tacticalCallout(fresh(), 'azir');
    expect(ban.kind).toBe('ban');
    expect(ban.fearless[0].text).toBe('Bans never lock: Azir stays open for G2–G5');
    expect(tacticalCallout(setMode(demo, 'standard'), 'leona').fearless).toEqual([{ tone: 'info', text: 'Standard draft: no Fearless cost' }]);
    const last = setActive(setFormat(fresh(), 3), 2);
    expect(tacticalCallout(last, 'leona').fearless[0].text).toMatch(/Final game/);
    expect(tacticalCallout(autoFill(apex), 'leona').kind).toBe('done');
  });

  it('tracks cumulative Bo5 lockout 10 → 50 and names the role that runs dry first', () => {
    const a = seriesAttrition(demo);
    expect(a.max).toBe(50);
    expect(a.games.map((g) => [g.locked, g.status])).toEqual([[10, 'done'], [20, 'done'], [27, 'live'], [37, 'projected'], [47, 'projected']]);
    const full = seriesAttrition(autoFill(apex));
    expect(full.games.map((g) => g.locked)).toEqual([10, 20, 30, 40, 50]);
    expect(a.critical).toMatchObject({ team: 'home', role: 'TOP', alive: 1, emptyBy: 5, severity: 'critical' });
    expect(a.roles).toHaveLength(10);
    expect(seriesAttrition(setMode(demo, 'soft')).max).toBe(25);
    const std = seriesAttrition(setMode(demo, 'standard'));
    expect(std.games.every((g) => g.locked === 0)).toBe(true);
    expect(std.critical).toBeNull();
  });
});

// ── 9. Pro turn clock ───────────────────────────────────────────────────────

describe('pro 30-second turn clock', () => {
  const running = () => startClock(createClock('t:1:0'));

  it('is paused at 0:30 by default and ignores time until started', () => {
    const c = createClock('t:1:0');
    expect(c).toEqual({ remainingMs: 30_000, running: false, turn: 't:1:0' });
    expect(clockLabel(c)).toBe('0:30');
    expect(tickClock(c, 5_000)).toBe(c);
    const paused = pauseClock(tickClock(startClock(c), 4_000));
    expect(clockLabel(paused)).toBe('0:26');
    expect(tickClock(paused, 4_000)).toBe(paused);
    expect(clockLabel(startClock(paused))).toBe('0:26');
    expect(resetClock(paused)).toEqual(c);
  });

  it('clamps ticks to the 0-30s range', () => {
    const c = running();
    for (const bad of [0, -5_000, Number.NaN]) expect(tickClock(c, bad).remainingMs).toBe(TURN_MS);
    const out = tickClock(c, 90_000);
    expect(out.remainingMs).toBe(0);
    expect(clockLabel(out)).toBe('TIME');
    expect(tickClock(out, 1_000)).toBe(out);
    expect(startClock(out).remainingMs).toBe(TURN_MS); // Start on TIME runs a fresh turn
  });

  it('turns urgent under 10 seconds and expires at zero', () => {
    const at = (ms: number) => tickClock(running(), TURN_MS - ms);
    expect([clockLabel(at(10_000)), urgencyOf(at(10_000))]).toEqual(['0:10', 'calm']);
    expect([clockLabel(at(9_001)), urgencyOf(at(9_001))]).toEqual(['0:10', 'calm']);
    expect([clockLabel(at(9_000)), urgencyOf(at(9_000))]).toEqual(['0:09', 'urgent']);
    expect([clockLabel(at(1)), urgencyOf(at(1))]).toEqual(['0:01', 'urgent']);
    expect([clockLabel(at(0)), urgencyOf(at(0))]).toEqual(['TIME', 'expired']);
  });

  it('gives each new pick or ban a fresh 30s while running', () => {
    let s = fresh();
    let c = tickClock(startClock(createClock(turnKeyOf(s))), 21_000);
    expect(syncTurn(c, turnKeyOf(s))).toBe(c); // same turn: untouched
    s = act(s, 'kalista'); // BB1 locked
    c = syncTurn(c, turnKeyOf(s));
    expect(c).toMatchObject({ remainingMs: TURN_MS, running: true });
    // also after TIME, and on the pick that follows the ban phase
    for (const id of G1.slice(1, 7)) {
      s = act(s, id);
      c = syncTurn(tickClock(c, 60_000), turnKeyOf(s));
      expect([c.remainingMs, c.running]).toEqual([TURN_MS, true]);
    }
    // a paused clock stays paused, but the new turn still starts from 0:30
    c = pauseClock(tickClock(c, 12_000));
    s = act(s, G1[7]);
    expect(syncTurn(c, turnKeyOf(s))).toMatchObject({ remainingMs: TURN_MS, running: false });
  });

  it('stops when the draft is complete and nobody is on the clock', () => {
    const done = playGame(fresh(), 0, G1);
    expect(turnKeyOf(done)).toBeNull();
    const c = syncTurn(running(), turnKeyOf(done));
    expect(c).toEqual({ remainingMs: TURN_MS, running: false, turn: null });
    expect(startClock(c)).toBe(c);
  });
});

// ── 10. Discord series brief ────────────────────────────────────────────────

describe('discord series brief', () => {
  it('formats the ?demo=mid Game 3 state exactly', () => {
    const s = demoMidSeries();
    const before = toJSON(s);
    expect(formatDiscordBrief(s)).toBe(
      [
        '### Cloud9 vs Apex Legion · G3 (Bo5)',
        '**Hard Fearless** · **20/71 locked** · Series C9 1–1 APX · BP4: C9 to pick',
        '🔵 **Blue · Cloud9**',
        '> Picks: TOP Gragas · JGL — · MID Tristana · BOT — · SUP Alistar',
        '> Bans: Kalista, Ezreal, Skarner, Ornn, Jayce',
        '🔴 **Red · Apex Legion**',
        '> Picks: TOP — · JGL Jarvan IV · MID Aurora · BOT Ashe · SUP Maokai',
        '> Bans: Azir, Rumble, Hwei, Smolder, Aphelios',
        '**Pinch-ban alerts · APX · prep for G4**',
        '1. SUP (Halberd) · 2 left: Leona, Braum',
        '2. JGL (Wraithe) · 3 left: Skarner, Lee Sin, Nidalee',
        '**Damage split (AD / AP / True)**',
        'C9 46% / 54% / 0% · APX 50% / 50% / 0%',
        '**Power-spike window (game state)**',
        'C9 Late (≈26m+) +1 · APX Early (≈0–14m) +3',
        '-# Synthetic scrim data · not official Riot or GRID stats',
      ].join('\n'),
    );
    expect(formatDiscordBrief(demoMidSeries())).toBe(formatDiscordBrief(s));
    expect(toJSON(s)).toBe(before);
  });

  it('formats Game 1 exactly, with pinch prep for Game 2', () => {
    expect(formatDiscordBrief(setActive(demoMidSeries(), 0))).toBe(
      [
        '### Cloud9 vs Apex Legion · G1 (Bo5)',
        '**Hard Fearless** · **0/71 locked** · Series C9 1–1 APX · Draft locked 20/20',
        '🔵 **Blue · Cloud9**',
        '> Picks: TOP Ambessa · JGL Sejuani · MID Orianna · BOT Varus · SUP Rakan',
        '> Bans: Kalista, Vi, Rell, Jax, Aurora',
        '🔴 **Red · Apex Legion**',
        "> Picks: TOP Gnar · JGL Xin Zhao · MID Taliyah · BOT Kai'Sa · SUP Nautilus",
        "> Bans: Rumble, Azir, K'Sante, Alistar, Leona",
        '**Pinch-ban alerts · APX · prep for G2**',
        "1. TOP (Bastion) · 5 left: K'Sante, Rumble, Renekton, Ornn, Jayce",
        '2. BOT (Kairo) · 5 left: Kalista, Xayah, Ezreal, Aphelios, Zeri',
        '**Damage split (AD / AP / True)**',
        'C9 45% / 55% / 0% · APX 50% / 50% / 0%',
        '**Power-spike window (game state)**',
        'C9 Late (≈26m+) +5 · APX Early (≈0–14m) +6',
        '-# Synthetic scrim data · not official Riot or GRID stats',
      ].join('\n'),
    );
  });

  it('reports this game while bans remain, per-team locks in Soft, and an empty board', () => {
    const apex = buildPreset('c9-vs-apx-bo5');
    expect(pinchWatch(apex)).toMatchObject({ horizon: 'live', game: 3 });
    // the thinnest pool is the one the desk is already alerting on
    expect(pinchWatch(apex).alerts[0]).toEqual({ role: 'BOT', player: 'Kairo', left: ['aphelios', 'zeri'] });
    expect(depletionAlerts(apex)[0].text).toContain('Red Bot pool down to 1 sig/comfort (+1 pocket)');
    expect(formatDiscordBrief(apex)).toContain('**Pinch-ban alerts · APX · G3 bans**\n1. BOT (Kairo) · 2 left: Aphelios, Zeri');

    const soft = formatDiscordBrief(setMode(apex, 'soft'));
    expect(soft).toContain('**Soft Fearless** · locked **C9 10/71**, **APX 10/71**');
    expect(formatDiscordBrief(setMode(apex, 'standard'))).toContain('**Standard draft** · **0/71 locked**');

    const empty = formatDiscordBrief(buildPreset('sandbox-bo5'));
    expect(empty).toContain('· G1 (Bo5)');
    expect(empty).toContain('BB1: C9 to ban');
    expect(empty).toContain('> Bans: —');
    expect(empty).toContain('C9 no picks · NWA no picks');

    let decider = apex;
    for (let gi = 2; gi < 5; gi++) decider = autoFill(setActive(decider, gi));
    expect(pinchWatch(decider)).toEqual({ horizon: 'final', game: 5, alerts: [] });
    expect(formatDiscordBrief(decider)).toContain('no bans left in the series');
  });

  it('defuses mentions and Markdown in imported names and fits one Discord message', () => {
    expect(discordSafe('@everyone **GG**\n<@123> [x](y)')).toBe('@\u200beveryone \\*\\*GG\\*\\* <\u200b@\u200b123> \\[x\\](y)');
    const apex = buildPreset('c9-vs-apx-bo5');
    const rude: Series = { ...apex, title: `@here ${'x'.repeat(500)}`, away: { ...apex.away, name: '__A__'.repeat(100), tag: '@@@@@@@@@@@@' } };
    const text = formatDiscordBrief(rude);
    expect(text).not.toMatch(/@(here|everyone|@)/);
    expect(text.length).toBeLessThan(DISCORD_LIMIT);
    expect(formatDiscordBrief(applyScoutProfile(apex, importMatchData(SAMPLE_PRO_CSV).profile))).toContain('pools from imported synthetic Pro CSV · 12 games');
    for (const p of PRESETS) expect(formatDiscordBrief(autoFill(p.build())).length).toBeLessThan(DISCORD_LIMIT);
  });

  it('carves true damage out of the AD / AP split without touching the desk split', () => {
    expect(damageProfile([])).toBeNull();
    expect(damageProfile(['orianna', 'varus'])).toEqual({ ad: 50, ap: 50, trueDmg: 0 });
    // Fiora: AD with 30% true -> 63 / 7 / 30
    expect(damageProfile(['fiora'])).toEqual({ ad: 63, ap: 7, trueDmg: 30 });
    expect(damageSplit(['fiora'])).toMatchObject({ physical: 90, magic: 10 });
    for (const c of CHAMPIONS) {
      const d = damageProfile([c.id])!;
      expect(d.ad + d.ap + d.trueDmg).toBe(100);
      expect(c.trueShare).toBeGreaterThanOrEqual(0);
      expect(c.trueShare).toBeLessThanOrEqual(0.5);
    }
  });

  it('names the phase with the largest spike lead', () => {
    const early = { early: 70, mid: 60, late: 50 };
    const late = { early: 55, mid: 60, late: 72 };
    expect(powerWindow(early, late)).toEqual({ phase: 'early', lead: 15 });
    expect(powerWindow(late, early)).toEqual({ phase: 'late', lead: 22 });
    expect(powerWindow(late, null)).toEqual({ phase: 'late', lead: null });
    expect(powerWindow(early, early)).toBeNull();
    expect(powerWindow(null, late)).toBeNull();
  });
});

// ── 11. Fearless lock provenance ────────────────────────────────────────────

describe('fearless lock provenance', () => {
  const apex = buildPreset('c9-vs-apx-bo5');

  it('says which game, side, team and mode created the lock', () => {
    expect(lockProvenance(apex, 2, 'home', 'orianna')).toEqual({
      champ: 'orianna',
      game: 1,
      by: 'home',
      side: 'blue',
      step: 'BP1',
      role: 'MID',
      player: 'C9 Mid',
      label: 'Locked · Game 1 · Blue Side (Cloud9) · Hard Fearless',
      effect: 'Neither team can pick it again this series',
    });
    expect(lockProvenance(apex, 2, 'home', 'aatrox')).toMatchObject({ label: 'Locked · Game 2 · Red Side (Cloud9) · Hard Fearless', step: 'RP5', role: 'TOP' });
    expect(lockProvenance(apex, 2, 'home', 'kaisa')).toMatchObject({ label: 'Locked · Game 1 · Red Side (Apex Legion) · Hard Fearless', player: 'Kairo' });
  });

  it('follows the team in Soft mode and is null when nothing is locked', () => {
    const soft = setMode(apex, 'soft');
    expect(lockProvenance(soft, 2, 'away', 'orianna')).toBeNull();
    expect(lockProvenance(soft, 2, 'home', 'orianna')).toMatchObject({
      label: 'Locked · Game 1 · Blue Side (Cloud9) · Soft Fearless',
      effect: 'C9 cannot pick it again this series',
    });
    expect(lockProvenance(setMode(apex, 'standard'), 2, 'home', 'orianna')).toBeNull();
    expect(lockProvenance(apex, 0, 'home', 'orianna')).toBeNull();
    expect(lockProvenance(apex, 2, 'home', 'leona')).toBeNull(); // only ever banned in G1: bans never lock
  });
});

// ── 13. What-if branch comparator ──────────────────────────────────────────

describe('what-if branch comparator', () => {
  const demo = midBoard(); // Apex G3, C9 on the clock at BP4
  const pairOf = (s: Series) => {
    const r = saveComparisonPair(s);
    const find = (id: string) => r.series.branches.find((b) => b.id === id)!;
    return { ...r, A: find(r.a), B: find(r.b) };
  };

  it('reports a zero delta everywhere for identical branches', () => {
    const s = saveBranch(saveBranch(autoFill(demo), 'A'), 'A copy');
    const d = compareBranches(s.branches[0], s.branches[1], s.away, s);
    expect([d.identical, d.sameStep, d.edgeDelta]).toEqual([true, true, 0]);
    expect([d.a.edge, d.b.edge]).toEqual([evaluate(s).edge, evaluate(s).edge]);
    expect(d.picks).toHaveLength(10);
    expect(d.picks.every((p) => p.a === p.b)).toBe(true);
    expect(d.bans).toEqual({ onlyA: [], onlyB: [] });
    expect(d.burns).toEqual({ onlyA: [], onlyB: [], shared: 10 });
    for (const t of d.teams) {
      expect(t.damage.delta).toEqual({ ad: 0, ap: 0, trueDmg: 0 });
      expect(t.spikes.delta).toEqual({ early: 0, mid: 0, late: 0 });
      expect(t.peak.a).toEqual(t.peak.b);
    }
    for (const p of d.pools) expect(p.a).toEqual(p.b);
  });

  it('diffs diverging picks by role, with the exact edge, damage and spike-peak shift', () => {
    const { A, B, series } = pairOf(demo);
    expect([A.label, B.label]).toEqual(['Gragas + Tristana', 'Ornn + Jhin']);
    const before = toJSON(series);
    const d = compareBranches(A, B, series.away, series);
    expect(d.perspective).toBe('home');
    expect(d.picks.filter((p) => p.a !== p.b)).toEqual([
      { team: 'home', role: 'TOP', a: 'gragas', b: 'ornn' },
      { team: 'home', role: 'BOT', a: 'tristana', b: 'jhin' },
    ]);
    expect([d.a.edge, d.b.edge, d.edgeDelta]).toEqual([-1.3, -1.8, -0.5]);
    // each edge is exactly what the desk shows once that branch is loaded
    expect(d.a.edge).toBe(evaluate(loadBranch(series, A.id)).edge);
    expect(d.b.edge).toBe(evaluate(loadBranch(series, B.id)).edge);
    const [c9, apx] = d.teams;
    expect(c9.damage.delta).toEqual({ ad: 6, ap: -6, trueDmg: 0 });
    expect([c9.peak.a, c9.peak.b]).toEqual([{ phase: 'early', lead: 7 }, { phase: 'early', lead: 4 }]);
    expect(apx.damage.delta).toEqual({ ad: 0, ap: 0, trueDmg: 0 });
    expect(compareBranches(B, A, series.away, series).edgeDelta).toBe(0.5);
    expect(toJSON(series)).toBe(before);
  });

  it('diffs the Game 4 Fearless fallout and flags pools drained below two comfort picks', () => {
    const { A, B, series } = pairOf(demo);
    const d = compareBranches(A, B, series.away, series);
    expect([d.a.carriesTo, d.b.carriesTo]).toEqual([4, 4]);
    expect(d.burns.onlyA).toEqual([{ champ: 'gragas', by: 'home' }, { champ: 'tristana', by: 'home' }]);
    expect(d.burns.onlyB).toEqual([{ champ: 'ornn', by: 'home' }, { champ: 'jhin', by: 'home' }]);
    expect(d.burns.shared).toBe(8);
    const pool = (diff: typeof d, team: 'home' | 'away', role: string) => diff.pools.find((p) => p.team === team && p.role === role)!;
    // Ornn is also in Bastion's pool, so under Hard Fearless branch B burns it for APX too
    expect([pool(d, 'away', 'TOP').a, pool(d, 'away', 'TOP').b]).toEqual([{ before: 4, after: 3 }, { before: 4, after: 2 }]);
    expect([pool(d, 'home', 'TOP').a, pool(d, 'home', 'TOP').b]).toEqual([{ before: 3, after: 1 }, { before: 3, after: 1 }]);
    expect(pool(d, 'home', 'TOP').a.after).toBeLessThan(COMFORT_FLOOR);
    // agrees with the locks Game 4 really gets from branch B
    const g4 = fearlessLocks(loadBranch(series, B.id), 3, 'away');
    expect(series.away.roster[0].pool.filter((e) => !g4.has(e.champ))).toHaveLength(2);

    // Soft: our picks cannot drain their pool. Standard and the final game carry nothing.
    const soft = compareBranches(A, B, series.away, setMode(series, 'soft'));
    expect([pool(soft, 'away', 'TOP').a.after, pool(soft, 'away', 'TOP').b.after]).toEqual([3, 3]);
    for (const ctx of [setMode(series, 'standard'), { ...series, format: 3 as const }]) {
      const none = compareBranches(A, B, series.away, ctx);
      expect([none.a.carriesTo, none.burns]).toEqual([null, { onlyA: [], onlyB: [], shared: 0 }]);
    }
  });

  it('is safe when branches sit at different draft steps', () => {
    let s = saveBranch(demo, 'Now');
    s = { ...saveBranch(autoFill(s), 'Done'), games: demo.games };
    s = saveBranch(playGame(s, 2, []), 'Empty');
    const [now, done, empty] = s.branches;
    const d = compareBranches(now, done, s.away, s);
    expect([d.identical, d.sameStep, d.a.step, d.b.step]).toEqual([false, false, 17, 20]);
    expect(d.picks.filter((p) => p.a !== p.b)).toEqual([
      { team: 'home', role: 'TOP', a: null, b: 'gragas' },
      { team: 'home', role: 'BOT', a: null, b: 'tristana' },
      { team: 'away', role: 'SUP', a: null, b: 'maokai' },
    ]);
    expect(d.burns.onlyA).toEqual([]);
    expect(d.burns.onlyB.map((x) => x.champ)).toEqual(['gragas', 'tristana', 'maokai']);
    const blank = compareBranches(empty, done, s.away, s);
    expect([blank.a.step, blank.a.edge, blank.burns.shared]).toEqual([0, 0, 0]);
    expect([blank.teams[0].damage.a, blank.teams[0].damage.delta, blank.teams[0].spikes.delta, blank.teams[0].peak.a]).toEqual([null, null, null, null]);
    // ban-phase branches differ only in bans, and are not called identical
    const bans = saveBranch({ ...saveBranch(act(fresh(), 'kalista'), 'K'), games: act(fresh(), 'azir').games }, 'A');
    const banDiff = compareBranches(bans.branches[0], bans.branches[1], bans.away, bans);
    expect([banDiff.identical, banDiff.bans]).toEqual([false, { onlyA: ['kalista'], onlyB: ['azir'] }]);
  });

  it('quotes both edges for the same team when the branches are on opposite sides', () => {
    let s = saveBranch(playGame(fresh(), 0, G1), 'C9 blue');
    s = saveBranch(playGame(swapSides(playGame(s, 0, [])), 0, G1), 'C9 red');
    const d = compareBranches(s.branches[0], s.branches[1], s.away, s);
    expect(d.a.edge).not.toBe(0);
    expect(d.b.edge).toBe(-d.a.edge);
    expect(d.picks.find((p) => p.team === 'home' && p.role === 'MID')).toMatchObject({ a: 'orianna', b: 'taliyah' });
  });

  it('one click saves two legal, complete lines and leaves the board alone', () => {
    const r = pairOf(demo);
    expect([r.a, r.b]).toEqual(['br-1', 'br-2']);
    expect(r.series.games).toEqual(demo.games);
    expect(r.A.actions).toEqual(activeGame(autoFill(demo)).actions);
    for (const b of [r.A, r.B]) {
      const loaded = loadBranch(r.series, b.id);
      expect(isComplete(activeGame(loaded))).toBe(true);
      expect(() => fromJSON(toJSON(loaded))).not.toThrow();
    }
    expect(saveComparisonPair(demo).series).toEqual(r.series); // deterministic
    expect(saveComparisonPair(r.series).series.branches).toHaveLength(2); // no duplicates
  });

  it('pairs the current line with a saved plan that diverges, else with a generated alternate', () => {
    const planned = { ...saveBranch(autoFill(act(demo, 'ornn')), 'My plan'), games: demo.games };
    const own = saveComparisonPair(planned);
    expect([own.a, own.b, own.series.branches.length]).toEqual(['br-2', 'br-1', 2]);
    // a snapshot of the board itself is not an alternative
    const snap = saveComparisonPair(saveBranch(demo, 'Snapshot'));
    expect([snap.a, snap.b, snap.series.branches.length]).toEqual(['br-2', 'br-3', 3]);
    // on a finished draft the alternate reopens our last pick only
    const done = pairOf(saveBranch(autoFill(demo), 'Done'));
    expect([done.a, done.b]).toEqual(['br-1', 'br-2']);
    const diff = compareBranches(done.A, done.B, done.series.away, done.series);
    expect(diff.picks.filter((p) => p.a !== p.b).map((p) => [p.team, p.role])).toEqual([['home', 'BOT']]);
  });

  it('one click works from every draft step of every preset, on either side', () => {
    for (const p of PRESETS) {
      let s = p.build();
      for (;;) {
        const { A, B, series } = pairOf(s);
        expect(A.actions).not.toEqual(B.actions);
        for (const b of [A, B]) expect(() => playGame(s, s.active, b.actions)).not.toThrow();
        expect(compareBranches(A, B, series.away, series).identical).toBe(false);
        if (!currentStep(activeGame(s))) break;
        s = autoStep(s);
      }
    }
  });

  it('rejects imported JSON with a tampered branch', () => {
    const s = saveBranch(demo, 'A');
    const load = (tamper: (b: Record<string, unknown> & { actions: string[] }) => void) => () => {
      const raw = JSON.parse(toJSON(s));
      tamper(raw.branches[0]);
      return fromJSON(JSON.stringify(raw));
    };
    expect(load((b) => b.actions.push(...b.actions))).toThrow(/branch champion/);
    expect(load((b) => delete b.roles)).toThrow(/branch roles/);
    expect(load((b) => (b.blueTeam = 'nobody'))).toThrow(/branch game/);
    expect(load(() => {})).not.toThrow();
  });
});

// ── 14. Default highlight ───────────────────────────────────────────────────

describe('default highlight: Enter locks the coach #1 call', () => {
  /** Lockable champions in the order the desk's grid shows them. */
  const grid = (s: Series) =>
    [...CHAMPIONS]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => c.id)
      .filter((id) => canAct(s, id).ok);
  const highlight = (s: Series, extra: Partial<HighlightInput> = {}) =>
    resolveHighlight({ board: boardKey(s), legal: grid(s), ranked: recommend(s, CHAMPIONS.length), ...extra });

  it('highlights Renekton on ?demo=mid, so Enter locks the same champion as Step', () => {
    const d = demoMidSeries();
    expect(grid(d)[0]).not.toBe('renekton'); // not just the first open tile
    expect(recommend(d, 1)[0].champ).toBe('renekton');
    expect(highlight(d)).toBe('renekton');
    expect(act(d, highlight(d)!)).toEqual(autoStep(d));
  });

  it("keeps the user's own choice only while the board is unchanged", () => {
    const d = midBoard();
    const choice = { board: boardKey(d), champ: 'bard' };
    expect(highlight(d, { choice })).toBe('bard');
    for (const moved of [act(d, 'gragas'), undo(d)]) {
      expect(boardKey(moved)).not.toBe(choice.board);
      expect(highlight(moved, { choice })).toBe(recommend(moved, 1)[0].champ);
    }
    expect(boardKey(swapSides(fresh()))).not.toBe(boardKey(fresh()));
  });

  it('follows the grid filter, lets a search win and returns null when nothing is legal', () => {
    const d = midBoard();
    const bot = grid(d).filter((id) => champ(id).roles.includes('BOT'));
    const hidden = { board: boardKey(d), champ: 'ornn' }; // filtered out by the BOT tab
    expect(highlight(d, { legal: bot, choice: hidden })).toBe('tristana');

    const typed = { board: 'b', legal: ['ornn', 'gragas'], ranked: [{ champ: 'gragas' }] };
    expect(resolveHighlight(typed)).toBe('gragas');
    expect(resolveHighlight({ ...typed, searching: true })).toBe('ornn');
    expect(highlight(autoFill(d))).toBeNull(); // draft complete
  });
});

// ── 15. Pool survival ───────────────────────────────────────────────────────

describe('pool survival forecast', () => {
  const apex = buildPreset('c9-vs-apx-bo5');
  const demo = demoMidSeries();
  const survive = (s: Series, scout = s.away) => analyzePoolSurvival(s, scout);
  const sup = (v: ReturnType<typeof survive>) => v.away.find((r) => r.role === 'SUP')!;
  const ids = (r: { left: { champ: string }[] }) => r.left.map((x) => x.champ);

  it('grades 4+ SAFE, 3 WATCH, 2 PINCH RISK and 1 or 0 CRITICAL', () => {
    expect([6, 4, 3, 2, 1, 0].map(survivalStatus)).toEqual(['SAFE', 'SAFE', 'WATCH', 'PINCH RISK', 'CRITICAL', 'CRITICAL']);
  });

  it("counts this game's picks against the next one and leaves Pocket picks out", () => {
    // Before BP1 Halberd has Alistar and Leona for G4. Braum is a Pocket pick.
    expect(ids(sup(survive(apex)))).toEqual(['alistar', 'leona']);
    const after = sup(survive(act(apex, 'alistar')));
    expect(after).toMatchObject({ total: 6, status: 'CRITICAL' });
    expect(ids(after)).toEqual(['leona']);
  });

  it('raises the CRITICAL (≤1) alert under Hard Fearless on ?demo=mid', () => {
    const v = survive(demo);
    expect(v).toMatchObject({ game: 4, horizon: 'next' });
    expect(v.target).toMatchObject({ player: 'Halberd', role: 'SUP', status: 'CRITICAL' });
    expect(v.pinchBan).toEqual({ champ: 'leona', role: 'SUP', player: 'Halberd' });
    expect(v.alert).toBe('CRITICAL · Halberd (APX SUP) is down to 1 sig/comfort pick for G4: pinch-ban Leona to force off-meta.');
    expect(v.guard).toMatchObject({ team: 'home', role: 'JGL', status: 'CRITICAL', left: [{ champ: 'viego', tier: 'Comfort' }] });
    expect(survive(demo)).toEqual(v); // deterministic
  });

  it('aims the ban at the next thinnest role when the CRITICAL player has nothing left', () => {
    const roster = demo.away.roster.map((p) => (p.role === 'SUP' ? { ...p, pool: p.pool.filter((e) => e.champ === 'alistar') } : p));
    const v = survive(demo, { ...demo.away, roster });
    expect(v.target).toMatchObject({ role: 'SUP', status: 'CRITICAL', left: [] });
    expect(v.alert).toBe('CRITICAL · Halberd (APX SUP) has no sig/comfort pick left for G4. Aim the pinch ban at Wraithe: Skarner.');
  });

  it('under Soft Fearless only a team’s own picks leave its pools', () => {
    const hard = survive(midBoard());
    const soft = survive(setMode(midBoard(), 'soft'));
    // APX lost Nautilus and Renata itself. C9's Rakan, Rell and Alistar stay open to Halberd.
    expect(ids(sup(soft))).toEqual(['alistar', 'rell', 'rakan', 'leona']);
    expect(sup(soft).status).toBe('SAFE');
    expect(soft.target).toMatchObject({ player: 'Bastion', role: 'TOP', status: 'PINCH RISK' });
    expect(soft.alert).toBe('PINCH RISK · Bastion (APX TOP) is down to 2 sig/comfort picks for G4: pinch-ban Rumble, leaving only Ornn.');
    for (const team of ['home', 'away'] as const) {
      soft[team].forEach((r, i) => expect(ids(r)).toEqual(expect.arrayContaining(ids(hard[team][i]))));
    }
  });

  it('forecasts no depletion in Standard draft', () => {
    const v = survive(setMode(demo, 'standard'));
    expect(v).toMatchObject({ target: null, pinchBan: null, guard: null });
    expect(v.alert).toMatch(/^Standard draft/);
    for (const r of [...v.home, ...v.away]) expect(r.left).toHaveLength(r.total);
  });

  it('switches to the open pool in the last game and marks drafted roles', () => {
    const v = survive(setFormat(demo, 3)); // G3 is now the last game
    expect(v).toMatchObject({ game: 3, horizon: 'final' });
    expect(v.home.find((r) => r.role === 'SUP')?.picked).toBe('alistar');
    expect(v.pinchBan).toBeNull(); // C9 has no bans left
  });

  it("leads the stage sheet's G4 ban list with the survival call's ban", () => {
    const v = survive(demo);
    const list = sheetPinchBans(demo, v);
    expect(list.game).toBe(v.game);
    expect(list.lead).toMatchObject({ ...v.pinchBan });
    expect(list.rest).toHaveLength(4);
    expect(list.rest.map((p) => p.champ)).not.toContain('leona');
    expect(list.rest[0].value).toBeGreaterThan(list.lead!.value); // value order alone would bury Leona
    // At G3 BP1 C9 still bans in G3, so the G4 call is not promoted into that list.
    expect(sheetPinchBans(apex, survive(apex))).toMatchObject({ game: 3, lead: null });
  });

  it('keeps the sheet list and the survival call in agreement at every draft step of every preset', () => {
    let checked = 0;
    for (const preset of PRESETS) {
      for (const mode of ['hard', 'soft'] as const) {
        let s = setMode(preset.build(), mode);
        for (let gi = s.active; gi < s.format; gi++) {
          s = setActive(s, gi);
          while (currentStep(activeGame(s))) {
            const v = survive(s);
            const list = sheetPinchBans(s, v);
            if (list.game === v.game && v.pinchBan) {
              expect(list.lead?.champ).toBe(v.pinchBan.champ);
              checked++;
            }
            s = autoStep(s);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(50);
  });
});

// ── 12. Data, engine purity & CSS hygiene ───────────────────────────────────

describe('dataset and anti-AI-slop CSS hygiene', () => {
  it('keeps the engine free of React and browser globals', () => {
    const dir = fileURLToPath(new URL('.', import.meta.url));
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    expect(files).toEqual(expect.arrayContaining(['branchDiff.ts', 'brief.ts', 'draft.ts', 'flex.ts', 'highlight.ts', 'hotkeys.ts', 'macro.ts', 'poolSurvival.ts', 'seriesReport.ts', 'seriesSim.ts', 'turnClock.ts']));
    for (const f of files) {
      const src = readFileSync(`${dir}${f}`, 'utf8');
      expect(src).not.toMatch(/from ['"]react|\b(window|document|navigator|localStorage|performance)\.|\bsetInterval\b|Date\.now|Math\.random/);
    }
  });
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

// ── 16. Share links (?s=) ──────────────────────────────────────────────────

const HERE = 'https://keyrook-labs.github.io/draftbook/?demo=mid#/';
const APEX_ID = 'c9-vs-apx-bo5';

/** `?demo=mid` as a v1 link. Links already pasted into chat must keep opening. */
const DEMO_V1 =
  'v1.EQAAAhQwAREeOQAfLRIQLiA8BT0kOjsDBFoykQAFFB4wARQvIgARIRUxOQUkJQYyPyMCiDKOAgARMB4vARQiPAYkFiUFCDM1N' +
  'DaEogwBAAAAogFHMyBwbGFuOiBkZW55IEthaXJvIHRoZSBsYXN0IGh5cGVyY2FycmllcywgdGFrZSBib3QgcHJpbyBmb3IgZHJha' +
  '2UgMS4gSG9sZCBBemlyL0FwaGVsaW9zIGJhbiBmb3IgUi1zaWRlIEc0LiBBdGFraGFuIHNldHVwIGF0IDIwOjAwIHdpdGggUmVsb' +
  'C9TZWp1YW5pLXN0eWxlIGVuZ2FnZS4AAE1rxc4';

const codeOf = (url: string) => url.split('?s=')[1];
const opened = (code: string) => {
  const r = decodeShare(code);
  if (!r.ok) throw new Error(r.reason);
  return r;
};
const refusal = (code: string) => {
  const r = decodeShare(code);
  return r.ok ? '' : r.reason;
};
/** Edit a link's bytes and give it a fresh, matching checksum, as a determined tamperer would. */
function reseal(code: string, edit: (body: number[]) => void): string {
  const body = [...fromBase64Url(code.slice(3))].slice(0, -4);
  edit(body);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc32(Uint8Array.from(body)));
  return `v1.${toBase64Url(Uint8Array.from([...body, ...sum]))}`;
}

describe('shareable series permalink (?s=)', () => {
  const demo = midBoard();

  it('keeps its code tables in step with the champion and preset data', () => {
    expect([...SHARE_CHAMPIONS].sort()).toEqual(CHAMPIONS.map((c) => c.id).sort());
    expect(new Set(SHARE_CHAMPIONS).size).toBe(SHARE_CHAMPIONS.length);
    expect(SHARE_PRESETS).toEqual(PRESETS.map((p) => p.id));
  });

  it('encodes URL-safe base64 and CRC-32 exactly, and refuses stray input', () => {
    for (let n = 0; n <= 48; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 97 + n * 31) & 0xff);
      const text = toBase64Url(bytes);
      expect(text).toBe(Buffer.from(bytes).toString('base64url'));
      expect(fromBase64Url(text)).toEqual(bytes);
    }
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    for (const bad of ['ab+/', 'a b', 'AAAAA', 'AB']) expect(() => fromBase64Url(bad)).toThrow(ShareError);
  });

  // A link carries the gameplan notes as they were typed, and the preset's have changed since v2.6.
  const pinned = { ...demo, notes: opened(DEMO_V1).series.notes };

  it('opens a v2.6 ?demo=mid link as the identical board, from a pinned v1 encoding', () => {
    const link = buildShareLink(pinned, APEX_ID, HERE);
    expect(link).toEqual({ url: `https://keyrook-labs.github.io/draftbook/?s=${DEMO_V1}`, notesTrimmed: false, droppedBranches: [] });
    expect(link.url.length).toBeLessThan(400);
    const back = opened(DEMO_V1);
    expect(back.preset).toBe(APEX_ID);
    expect(back.series).toEqual(pinned);
    expect(activeGame(back.series).actions.slice(6)).toEqual(['alistar', 'renekton', 'aurora', 'leesin', 'syndra', 'jax', 'camille', 'aphelios', 'ashe', 'zeri', 'smolder']);
  });

  it('builds a stage sheet link and reads the code from either end of the URL', () => {
    const { url } = buildShareLink(pinned, APEX_ID, HERE, 'sheet');
    expect(url).toBe(`https://keyrook-labs.github.io/draftbook/#/sheet?s=${DEMO_V1}`);
    const u = new URL(url);
    expect(shareCodeFrom(u.search, u.hash)).toBe(DEMO_V1);
    expect(shareCodeFrom('?s=abc', '#/sheet')).toBe('abc');
    expect(shareCodeFrom('?s=old', '#/sheet?s=new')).toBe('new');
    expect(shareCodeFrom('?demo=mid', '#/sheet')).toBeNull();
  });

  it('round-trips every preset under Hard, Soft and Standard Fearless in Bo3 and Bo5', () => {
    let longest = 0;
    for (const preset of PRESETS) {
      for (const mode of ['hard', 'soft', 'standard'] as const) {
        for (const format of [3, 5] as const) {
          let s = inFormat(setMode(preset.build(), mode), format);
          const check = () => {
            const { url, notesTrimmed } = buildShareLink(s, preset.id, HERE);
            longest = Math.max(longest, url.length);
            expect(notesTrimmed).toBe(false);
            const back = opened(codeOf(url));
            expect(back.preset).toBe(preset.id);
            expect(back.series).toEqual(s);
          };
          check(); // as the preset opens
          for (let gi = s.active; gi < format; gi++) s = setWinner(autoFill(setActive(s, gi)), gi, gi % 2 ? 'away' : 'home');
          check(); // every game drafted
        }
      }
    }
    expect(longest).toBeLessThan(600);
  });

  it('carries notes, flex and side swaps, branches and renamed series', () => {
    let s: Series = buildPreset(APEX_ID);
    s = swapRoles(s, 'blue', 'TOP', 'MID', 0);
    s = setActive(swapSides(setActive(s, 3)), 2);
    s = saveBranch(saveBranch(s, 'Pinch Bot'), 'Dive — Đội hình B');
    s = { ...s, id: 'scrim-0412', title: 'C9 vs APX · Bán kết', subtitle: '', notes: 'G3: ghim Kai’Sa 🎯\n\n  Take grubs ×3.' };
    const back = opened(codeOf(buildShareLink(s, APEX_ID, HERE).url)).series;
    expect(back).toEqual(s);
    expect(back.games[0].roles.blue.MID).toBe('ambessa');
    expect(back.games[3].blueTeam).toBe('home');
  });

  it('carries an imported scouting profile', () => {
    const s = applyScoutProfile(demo, importMatchData(SAMPLE_PRO_CSV).profile);
    const { url } = buildShareLink(s, APEX_ID, HERE);
    const back = opened(codeOf(url)).series;
    expect(back).toEqual(s);
    expect(back.away.source).toEqual({ kind: 'pro-csv', games: 12, label: 'synthetic Pro CSV · 12 games' });
    expect(poolStatus(back, 'away')).toEqual(poolStatus(s, 'away'));
    expect(url.length).toBeLessThan(SHARE_URL_BUDGET);
  });

  it('stays under 2,000 characters on the largest series, trimming only the notes', () => {
    let s: Series = applyScoutProfile(buildPreset(APEX_ID), importMatchData(SAMPLE_PRO_CSV).profile);
    for (let gi = 2; gi < 5; gi++) s = setWinner(autoFill(setActive(s, gi)), gi, gi % 2 ? 'away' : 'home');
    for (let i = 0; i < MAX_BRANCHES; i++) s = saveBranch(setActive(s, i), `Branch label of 28 chars ${i}…!`);
    s = { ...s, notes: 'Đội hình 🎯 siege. '.repeat(400) };
    const link = buildShareLink(s, APEX_ID, HERE, 'sheet');
    expect(SHARE_URL_BUDGET).toBe(2000);
    expect(link.url.length).toBeLessThan(2000);
    expect(link.url.length).toBeGreaterThan(1900); // uses the budget it has
    expect(link.notesTrimmed).toBe(true);
    const back = opened(codeOf(link.url)).series;
    expect(s.notes.startsWith(back.notes)).toBe(true);
    expect(back.notes.length).toBeGreaterThan(100);
    expect(back.notes).not.toMatch(/[\ud800-\udbff]$/); // never cut inside an emoji
    expect(back).toEqual({ ...s, notes: back.notes });
  });

  it('carries long imported names, and points to JSON when a series cannot fit', () => {
    const roster = demo.away.roster.map((p, i) => (i ? p : { ...p, handle: 'Đ'.repeat(120) }));
    const long: Series = { ...demo, away: { ...demo.away, roster } };
    expect(opened(codeOf(buildShareLink(long, APEX_ID, HERE).url)).series).toEqual(long);
    const huge: Series = { ...demo, away: { ...demo.away, name: 'X'.repeat(3000) } };
    expect(() => buildShareLink(huge, APEX_ID, HERE)).toThrow(/too large for a link. Use JSON/);
  });

  it('refuses every single-character edit, every truncation and junk, without throwing', () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    for (let i = 3; i < DEMO_V1.length; i++) {
      const swapped = alphabet[(alphabet.indexOf(DEMO_V1[i]) + 1) % alphabet.length];
      expect(decodeShare(DEMO_V1.slice(0, i) + swapped + DEMO_V1.slice(i + 1)).ok).toBe(false);
    }
    for (let n = 0; n < DEMO_V1.length; n++) expect(decodeShare(DEMO_V1.slice(0, n)).ok).toBe(false);
    for (const junk of ['hello', 'v1.', 'v1.%%%%', '{"games":[]}', `${DEMO_V1}.`]) expect(refusal(junk)).toMatch(/not a Draftbook share link|cut short/);
    expect(refusal(DEMO_V1.replace('v1.', 'v2.'))).toBe('link format v2 is not supported by this version of Draftbook');
    expect(refusal(`v1.${'A'.repeat(5000)}`)).toBe('the link is too long');
    expect(refusal(`${DEMO_V1.slice(0, -1)}A`)).toMatch(/checksum/);
  });

  it('refuses re-sealed links with out-of-range or inconsistent bytes', () => {
    // Layout: head, preset, base preset, then per game flags, count, champions, roles.
    const cases: [(b: number[]) => void, RegExp][] = [
      [(b) => (b[0] = 0x39), /bad series header/], // active game 8 of a Bo5
      [(b) => (b[1] = 9), /unknown preset/],
      [(b) => (b[4] = 21), /out of range/],
      [(b) => (b[5] = 200), /unknown champion/],
      [(b) => (b[6] = b[5]), /G1: .* already used in Game 1/],
      [(b) => b.fill(0, 25, 29), /bad role assignment/], // every pick in Top
      [(b) => b.push(0), /unexpected data/],
      [(b) => (b.length = 10), /cut short/],
    ];
    for (const [edit, why] of cases) expect(refusal(reseal(DEMO_V1, edit))).toMatch(why);
    expect(reseal(DEMO_V1, () => {})).toBe(DEMO_V1);
  });

  it('refuses well-formed links that describe an illegal Fearless state', () => {
    const g1 = playGame(fresh(), 0, G1, 'home');
    const repick = [...G2.slice(0, 6), 'orianna']; // a G1 pick taken at BP1 of G2
    const cheat = (s: Series, actions: string[]) => {
      const roles = { blue: { TOP: actions[6] }, red: {} };
      return { ...s, games: s.games.map((g, i) => (i === 1 ? { ...g, actions, roles } : g)) };
    };
    expect(refusal(packShare(cheat(g1, repick), APEX_ID))).toBe('G2: Orianna is Fearless-locked (picked in G1)');
    // Soft Fearless: the other team may take it, the team that played it may not.
    const soft = setMode(g1, 'soft');
    expect(decodeShare(packShare(cheat(soft, repick), APEX_ID)).ok).toBe(true);
    expect(refusal(packShare(cheat(soft, [...G2.slice(0, 6), 'kaisa']), APEX_ID))).toMatch(/G2: Kai'Sa is Fearless-locked/);
    const banLocked = [...G2.slice(0, 1), 'orianna'];
    expect(refusal(packShare({ ...g1, games: g1.games.map((g, i) => (i === 1 ? { ...g, actions: banLocked } : g)) }, APEX_ID))).toMatch(/already Fearless-locked for the opponent/);
    expect(refusal(packShare({ ...g1, games: g1.games.map((g, i) => (i === 2 ? { ...g, winner: 'home' as const } : g)) }, APEX_ID))).toBe('G3: a result on an unfinished draft');
    const branch = { id: 'br-1', label: 'Cheese', game: 2, blueTeam: 'away' as const, actions: repick, roles: { blue: { TOP: 'orianna' }, red: {} } };
    expect(refusal(packShare({ ...g1, branches: [branch] }, APEX_ID))).toBe('branch "Cheese": Orianna is Fearless-locked (picked in G1)');
  });

  it('will not hand out a link to an illegal board, and leaves stale branches behind', () => {
    // Legal under Soft, then switched to Hard.
    let s = setActive(playGame(fresh(5, 'soft'), 0, G1), 1);
    s = [...G2.slice(0, 6), 'orianna'].reduce(act, s);
    expect(() => buildShareLink(s, APEX_ID, HERE)).not.toThrow();
    // setMode refuses this switch now, so set the mode by hand: the codec must still not trust the board.
    expect(() => buildShareLink({ ...s, mode: 'hard' }, APEX_ID, HERE)).toThrow(/G2: Orianna is Fearless-locked/);

    // A branch saved before G1 was redrafted now repeats a G1 pick.
    let b = setActive(playGame(fresh(), 0, G1), 1);
    b = saveBranch([...G2.slice(0, 6), 'ahri'].reduce(act, b), 'Old plan');
    b = playGame(playGame(b, 1, []), 0, G1.map((id) => (id === 'orianna' ? 'ahri' : id)));
    const link = buildShareLink(b, APEX_ID, HERE);
    expect(link.droppedBranches).toEqual(['Old plan']);
    expect(opened(codeOf(link.url)).series.branches).toEqual([]);
    expect(b.branches).toHaveLength(1); // the desk's own copy is untouched
  });
});

// ── 17. Tier-1 meta cliff ──────────────────────────────────────────────────

describe('Tier-1 meta cliff forecast', () => {
  const demo = demoMidSeries();
  const counts = (b: CliffBoard) => Object.fromEntries(b.roles.map((r) => [r.role, r.cells.map((c) => c.open.length)]));
  const cliffs = (b: CliffBoard) => Object.fromEntries(b.roles.filter((r) => r.cliffAt).map((r) => [r.role, r.cliffAt]));
  /** G3 with two more Tier-1 supports drafted, so SUP is down to Hwei after three games. */
  const G3_DIVE = G3.map((id) => (id === 'jarvan' ? 'gragas' : id === 'leesin' ? 'maokai' : id));
  const three = playGame(playGame(playGame(fresh(), 0, G1), 1, G2), 2, G3_DIVE);

  it('counts Tier-1 champions per role, flex picks in every role they play', () => {
    expect(Object.fromEntries(ROLES.map((r) => [r, TIER1_BY_ROLE[r].length]))).toEqual({ TOP: 11, JGL: 11, MID: 8, BOT: 4, SUP: 8 });
    for (const r of ROLES) for (const id of TIER1_BY_ROLE[r]) expect([champ(id).tier, champ(id).roles.includes(r)]).toEqual([1, true]);
    expect([cliffDemand('hard'), cliffDemand('soft'), cliffDemand('standard')]).toEqual([2, 1, 0]);
  });

  it('counts finished games exactly: Hard locks both teams, Soft only your own picks, Standard nothing', () => {
    const upToG4 = (b: CliffBoard) => Object.fromEntries(b.roles.map((r) => [r.role, r.cells.slice(0, 4).map((c) => c.open.length)]));
    expect(upToG4(tier1Cliff(three, 'hard'))).toEqual({ TOP: [11, 9, 6, 3], JGL: [11, 8, 5, 2], MID: [8, 6, 4, 4], BOT: [4, 2, 2, 2], SUP: [8, 6, 4, 1] });
    expect(upToG4(tier1Cliff(three, 'soft', 'home'))).toEqual({ TOP: [11, 10, 9, 7], JGL: [11, 10, 8, 6], MID: [8, 7, 6, 6], BOT: [4, 3, 3, 3], SUP: [8, 7, 6, 5] });
    expect(upToG4(tier1Cliff(three, 'soft', 'away'))).toEqual({ TOP: [11, 10, 8, 7], JGL: [11, 9, 8, 7], MID: [8, 7, 6, 6], BOT: [4, 3, 3, 3], SUP: [8, 7, 6, 4] });
    expect(tier1Cliff(three, 'hard', 'away').roles).toEqual(tier1Cliff(three, 'hard', 'home').roles);
    for (const row of tier1Cliff(three, 'standard').roles) {
      expect(row.cells.map((c) => [c.open.length, c.projected])).toEqual(Array(5).fill([row.total, false]));
      expect([row.cliffAt, row.dryAt]).toEqual([null, null]);
    }
  });

  it('flags the role that runs short first: CLIFF G4 under Hard, none under Soft', () => {
    const hard = tier1Cliff(three, 'hard');
    expect(hard.first).toEqual({ role: 'SUP', game: 4, left: ['hwei'], also: [] });
    expect(hard.roles.find((r) => r.role === 'SUP')!.cells[3]).toEqual({ game: 4, open: ['hwei'], projected: false });
    expect(tier1Cliff(three, 'soft').first).toBeNull();
    expect(cliffCall(three, forecastCliff(three))).toMatch(/^CLIFF G4 · SUP hits the Tier-1 cliff first under Hard Fearless: only Hwei left for two picks in G4.*Soft Fearless: no cliff through G5\.$/);
  });

  it('projects G1→G5 from ?demo=mid with the coach’s picks', () => {
    const f = forecastCliff(demo);
    expect(counts(f.hard)).toEqual({ TOP: [11, 9, 6, 2, 2], JGL: [11, 8, 5, 2, 2], MID: [8, 6, 4, 3, 2], BOT: [4, 2, 2, 2, 1], SUP: [8, 6, 4, 1, 1] });
    expect(cliffs(f.hard)).toEqual({ BOT: 5, SUP: 4 });
    expect(f.hard.roles.find((r) => r.role === 'SUP')!.dryAt).toBeNull();
    expect(counts(f.soft)).toEqual({ TOP: [11, 10, 9, 8, 7], JGL: [11, 10, 8, 7, 6], MID: [8, 7, 6, 6, 4], BOT: [4, 3, 3, 2, 1], SUP: [8, 7, 6, 4, 3] });
    expect([cliffs(f.soft), cliffs(f.softOpp)]).toEqual([{}, {}]);
    // G1–G3 rest on real picks; G4 and G5 wait on the unfinished G3.
    expect(f.hard.roles[0].cells.map((c) => c.projected)).toEqual([false, false, false, true, true]);
    for (let gi = 0; gi <= demo.active; gi++) {
      const locks = fearlessLocks(demo, gi, 'home');
      for (const row of f.hard.roles) expect(row.cells[gi].open).toEqual(TIER1_BY_ROLE[row.role].filter((id) => !locks.has(id)));
    }
    expect(cliffCall(demo, f)).toBe(
      'CLIFF G4 · SUP hits the Tier-1 cliff first under Hard Fearless: only Hwei left for two picks in G4. Soft Fearless: no cliff through G5.',
    );
    expect(cliffCall(midBoard(), forecastCliff(midBoard()))).toContain('only Hwei left for two picks in G4, none by G5.');
    expect(cliffCall(setMode(demo, 'soft'), f)).toBe('No cliff under Soft Fearless: every role keeps C9 a Tier-1 through G5. Hard Fearless: SUP hits it in G4.');
    expect(forecastCliff(demo)).toEqual(f); // deterministic
  });

  it('projects only legal drafts and leaves the series alone', () => {
    const before = toJSON(demo);
    for (const mode of ['hard', 'soft'] as const) {
      const p = projectSeries(demo, mode);
      expect(p.games.every(isComplete)).toBe(true);
      expect(p.active).toBe(demo.active);
      expect(() => fromJSON(toJSON(p))).not.toThrow();
      expect(p.games.slice(0, 2)).toEqual(demo.games.slice(0, 2));
    }
    expect(projectSeries(demo, 'standard').games).toBe(demo.games);
    expect(toJSON(demo)).toBe(before);
  });

  it('handles Bo3, Standard draft and every preset in every mode', () => {
    const bo3 = buildPreset('c9-vs-vg5-bo3');
    expect(tier1Cliff(bo3).roles[0].cells.map((c) => c.game)).toEqual([1, 2, 3]);
    expect(tier1Cliff(bo3).first).toEqual({ role: 'BOT', game: 3, left: ['kalista'], also: [] });
    expect(cliffCall(setMode(demo, 'standard'), forecastCliff(demo))).toMatch(/^Standard draft locks nothing/);
    for (const preset of PRESETS) {
      for (const mode of ['hard', 'soft', 'standard'] as const) {
        const s = setMode(preset.build(), mode);
        const board = tier1Cliff(s);
        expect(board.mode).toBe(mode);
        for (const row of board.roles) {
          const n = row.cells.map((c) => c.open.length);
          expect(n).toHaveLength(s.format);
          expect(n[0]).toBe(row.total);
          expect(n).toEqual([...n].sort((a, b) => b - a)); // supply never grows back
        }
        expect(cliffCall(s, forecastCliff(s)).length).toBeGreaterThan(20);
      }
    }
  });
});

// ── 18. Fearless legality: mode switches, branch loads and redrafts ─────────

/** What a reload does: the saved series must replay through the rules, byte for byte. */
const reloads = (s: Series) => expect(fromJSON(toJSON(s))).toEqual(s);

/** The notice a refused command raises. */
function refused(command: () => unknown): FearlessConflictError {
  try {
    command();
  } catch (e) {
    expect(e).toBeInstanceOf(FearlessConflictError);
    return e as FearlessConflictError;
  }
  throw new Error('the command was allowed');
}

/** `n` draft actions of game `gi`, taken from `actions`. */
const draft = (s: Series, gi: number, actions: string[], n = actions.length) => playGame(s, gi, actions.slice(0, n));
/** `list` with the champion at each index replaced. */
const swap = (list: string[], edits: Record<number, string>) => list.map((id, i) => edits[i] ?? id);

describe('switching to a stricter Fearless mode', () => {
  // G1: C9 (Blue) picks Orianna, the rival picks Kai'Sa. In G2 the rival is Blue.
  const softG1 = draft(fresh(5, 'soft'), 0, G1);

  it('refuses Soft → Hard when a team picked the opponent’s earlier champion, naming champion and games', () => {
    const s = draft(softG1, 1, swap(G2, { 6: 'orianna' }), 7);
    const err = refused(() => setMode(s, 'hard'));
    expect(err.title).toBe('Cannot switch to Hard Fearless');
    expect(err.lines).toEqual(['Orianna played in both G1 and G2']);
    expect(err.message).toBe('Cannot switch to Hard Fearless: Orianna played in both G1 and G2');
    expect(err.hint).toBe('Still on Soft Fearless. Redraft the later game to switch.');
    expect(err.conflicts).toEqual([{ champ: 'orianna', lockedIn: 1, usedIn: 2, kind: 'pick', by: 'home' }]);
    expect(s.mode).toBe('soft');
    reloads(s);
    // This is the state v2.5 saved, and could not load again.
    expect(() => fromJSON(toJSON({ ...s, mode: 'hard' }))).toThrow(/Orianna is Fearless-locked/);
  });

  it('lists every conflicting champion', () => {
    const s = draft(softG1, 1, swap(G2, { 6: 'orianna', 7: 'kaisa' }), 8);
    expect(refused(() => setMode(s, 'hard')).lines).toEqual(['Orianna played in both G1 and G2', 'Kai\'Sa played in both G1 and G2']);
  });

  it('also refuses over a ban that Hard Fearless would not allow', () => {
    // Soft lets C9 ban its own G1 Orianna, because the rival could still pick it.
    const s = draft(softG1, 1, ['ahri', 'orianna']);
    const err = refused(() => setMode(s, 'hard'));
    expect(err.lines).toEqual(['Orianna played in G1, banned in G2']);
    expect(err.conflicts).toEqual([{ champ: 'orianna', lockedIn: 1, usedIn: 2, kind: 'ban', by: 'home' }]);
  });

  it('refuses Standard → Hard and Standard → Soft, where Soft counts each team separately', () => {
    let s = draft(fresh(5, 'standard'), 0, G1);
    s = draft(s, 1, swap(G2, { 6: 'kaisa' }), 7); // the rival repeats its own pick
    s = draft(s, 2, swap(G3, { 6: 'kaisa' }), 7); // and C9 takes it in G3
    expect(refused(() => setMode(s, 'hard')).lines).toEqual(['Kai\'Sa played in G1, G2 and G3']);
    const soft = refused(() => setMode(s, 'soft'));
    expect(soft.lines).toEqual(['TST played Kai\'Sa in both G1 and G2']);
    expect(soft.hint).toBe('Still on Standard. Redraft the later game to switch.');
  });

  it('switches cleanly when nothing conflicts, and loosening never conflicts', () => {
    const s = draft(draft(softG1, 1, G2), 2, G3);
    const hard = setMode(s, 'hard');
    expect(hard).toEqual({ ...s, mode: 'hard' });
    expect(fearlessConflicts(hard)).toEqual([]);
    reloads(hard);
    for (const preset of PRESETS) {
      const loose = setMode(setMode(preset.build(), 'soft'), 'standard');
      expect(setMode(setMode(loose, 'soft'), 'hard')).toEqual(preset.build());
    }
  });

  it('works again once the repeated pick is redrafted', () => {
    const s = draft(softG1, 1, swap(G2, { 6: 'orianna' }), 7);
    expect(setMode(act(undo(s), 'ahri'), 'hard').mode).toBe('hard');
  });

  it('still forecasts a Hard Fearless cliff for a Soft series that could not switch', () => {
    const s = draft(softG1, 1, swap(G2, { 6: 'orianna' }), 7);
    expect(forecastCliff(s).hard.mode).toBe('hard');
    expect(tier1Cliff(s, 'hard').roles).toHaveLength(5);
  });
});

describe('loading a What-If branch saved before an earlier game was redrafted', () => {
  /** A G2 plan using Ahri at BP1, saved; then G2 cleared and G1 redrafted so that G1 takes Ahri. */
  function stale(mode: Series['mode'] = 'hard'): Series {
    let s = setActive(draft(fresh(5, mode), 0, G1), 1);
    s = saveBranch(swap(G2, { 6: 'ahri' }).slice(0, 7).reduce(act, s), 'Old plan');
    return draft(draft(s, 1, []), 0, swap(G1, { 6: 'ahri' }));
  }

  it('is refused with the conflicting champion and game, and changes nothing', () => {
    const s = stale();
    const before = toJSON(s);
    const err = refused(() => loadBranch(s, 'br-1'));
    expect(err.title).toBe('Cannot load “Old plan” into G2');
    expect(err.lines).toEqual(['Ahri is Fearless-locked (picked in G1)']);
    expect(err.hint).toBe('Your series is unchanged and the branch stays saved.');
    expect(toJSON(s)).toBe(before);
  });

  it('leaves the saved series valid through a JSON reload and a ?s= link', () => {
    const s = stale();
    refused(() => loadBranch(s, 'br-1'));
    reloads(s);
    const link = buildShareLink(s, APEX_ID, HERE);
    expect(link.url.length).toBeLessThan(SHARE_URL_BUDGET);
    expect(link.droppedBranches).toEqual(['Old plan']);
    expect(opened(codeOf(link.url)).series).toEqual({ ...s, branches: [] });
  });

  it('is refused for a ban on a champion that is locked now', () => {
    let s = setActive(draft(fresh(), 0, G1), 1);
    s = saveBranch(act(s, 'ahri'), 'Ban Ahri'); // BB1 in G2
    s = draft(draft(s, 1, []), 0, swap(G1, { 6: 'ahri' }));
    expect(refused(() => loadBranch(s, 'br-1')).lines).toEqual(['Ahri is banned in this branch but Fearless-locked (picked in G1)']);
  });

  it('is refused when an earlier-game branch would take what a later game now uses', () => {
    let s = saveBranch(draft(fresh(), 0, G1), 'G1 plan');
    s = draft(s, 0, swap(G1, { 6: 'ahri' })); // Orianna is free again
    s = draft(s, 1, swap(G2, { 6: 'orianna' }), 7); // and G2 takes it
    expect(refused(() => loadBranch(s, 'br-1')).lines).toEqual(['Orianna is already picked in G2']);
    reloads(s);
  });

  it('follows the mode: Soft refuses only a team repeating its own pick', () => {
    // In G1 C9 takes Ahri, but the G2 plan gives Ahri to the rival, which Soft allows.
    expect(activeGame(loadBranch(stale('soft'), 'br-1')).actions[6]).toBe('ahri');
    // The same G1 Ahri for C9 does block a G2 plan where C9 takes her again.
    let s = setActive(draft(fresh(5, 'soft'), 0, G1), 1);
    s = saveBranch(swap(G2, { 7: 'ahri' }).slice(0, 8).reduce(act, s), 'C9 Ahri');
    s = draft(draft(s, 1, []), 0, swap(G1, { 6: 'ahri' }));
    expect(refused(() => loadBranch(s, 'br-1')).lines).toEqual(['Ahri is Fearless-locked for C9 (picked in G1)']);
  });

  it('refuses a hand-edited branch that would not survive a reload', () => {
    const raw = JSON.parse(toJSON(saveBranch(buildPreset(APEX_ID), 'Edited')));
    raw.branches[0].actions.push('kalista'); // already banned at BB1
    const s = fromJSON(JSON.stringify(raw));
    expect(() => loadBranch(s, 'br-1')).toThrow('Cannot load “Edited” into G3: game 3: Kalista already used in Game 3');
  });

  it('still loads a branch that does not conflict', () => {
    let s = setActive(draft(fresh(), 0, G1), 1);
    s = saveBranch(G2.slice(0, 7).reduce(act, s), 'Fine');
    s = draft(draft(s, 1, []), 0, swap(G1, { 6: 'ahri' }));
    const loaded = loadBranch(s, 'br-1');
    expect(activeGame(loaded).actions).toEqual(G2.slice(0, 7));
    reloads(loaded);
  });
});

describe('redrafting an earlier game cannot orphan a later one', () => {
  /** G1 and G2 drafted, then G1 wound back to BP1. */
  function redraft(mode: Series['mode'] = 'hard'): Series {
    let s = draft(draft(fresh(5, mode), 0, G1), 1, G2);
    s = setActive(s, 0);
    while (activeGame(s).actions.length > 6) s = undo(s);
    return s;
  }

  it('refuses a G1 pick that G2 already uses, and says where', () => {
    const s = redraft();
    expect(canAct(s, 'ahri')).toEqual({ ok: false, reason: 'Ahri is already picked in G2, so G1 cannot take it' });
    expect(canAct(s, 'hwei').reason).toBe('Hwei is already banned in G2, so G1 cannot take it');
    expect(() => act(s, 'ahri')).toThrow(DraftError);
    expect(canAct(redraft('standard'), 'ahri').ok).toBe(true);
  });

  it('under Soft Fearless blocks only what the later move needs open', () => {
    const s = redraft('soft'); // BP1 is C9. In G2 C9 picked Ahri; the rival picked Wukong and Xayah.
    expect(canAct(s, 'ahri').ok).toBe(false);
    expect(canAct(s, 'ezreal').reason).toBe('Ezreal is already banned in G2, so G1 cannot take it'); // the rival's ban
    const rp1 = act(s, 'wukong'); // the rival's G2 pick is C9's to take
    expect(canAct(rp1, 'ahri').ok).toBe(true);
    expect(canAct(rp1, 'xayah').ok).toBe(false);
    reloads(act(rp1, 'ahri'));
  });

  it('keeps those champions out of the coach’s picks, so Play out stays legal', () => {
    const s = redraft();
    const later = new Set(gamePicks(s.games[1]).blue.concat(gamePicks(s.games[1]).red));
    expect(recommend(s, CHAMPIONS.length).filter((r) => later.has(r.champ))).toEqual([]);
    const done = autoFill(s);
    expect(isComplete(activeGame(done))).toBe(true);
    reloads(done);
  });
});

describe('no series command can leave a state that will not load', () => {
  /** Seeded, so a failure replays exactly. */
  const random = (seed: number) => (n: number) => (seed = (seed * 48271) % 2147483647) % n;

  it('survives 2,400 random commands across mode, format, game, branch and draft changes', () => {
    const done: Record<string, number> = {};
    for (let seed = 1; seed <= 6; seed++) {
      const pick = random(seed * 7919);
      const one = <T>(list: readonly T[]) => list[pick(list.length)];
      // A small champion pool forces repeats across games.
      const pool = [...G1, ...G2].filter((id, i, all) => all.indexOf(id) === i);
      const commands: [string, number, (s: Series) => Series][] = [
        ['act', 10, (s) => act(s, one(pool))],
        // Drafting what a saved branch uses is what turns that branch stale.
        ['poach', 6, (s) => act(s, one(one(s.branches)?.actions ?? pool))],
        ['clear', 2, (s) => { while (activeGame(s).actions.length) s = undo(s); return s; }],
        ['step', 3, autoStep],
        ['undo', 6, undo],
        ['game', 3, (s) => setActive(s, pick(s.games.length))],
        ['mode', 5, (s) => setMode(s, one(['hard', 'soft', 'standard'] as const))],
        ['format', 1, (s) => setFormat(s, one([3, 5] as const))],
        ['sides', 1, swapSides],
        ['roles', 1, (s) => swapRoles(s, one(['blue', 'red'] as const), one(ROLES), one(ROLES))],
        ['save', 3, (s) => saveBranch(s, 'plan')],
        ['load', 6, (s) => loadBranch(s, one(s.branches)?.id ?? '')],
        ['delete', 2, (s) => deleteBranch(s, one(s.branches)?.id ?? '')],
      ];
      const deck = commands.flatMap(([name, weight, run]) => Array.from({ length: weight }, () => [name, run] as const));
      let s = fresh(5, 'standard');
      for (let i = 0; i < 400; i++) {
        const [name, run] = one(deck);
        try {
          s = run(s);
        } catch (e) {
          expect(e).toBeInstanceOf(DraftError);
          if (e instanceof FearlessConflictError) done[`refused ${name}`] = (done[`refused ${name}`] ?? 0) + 1;
          continue;
        }
        done[name] = (done[name] ?? 0) + 1;
        expect(fearlessConflicts(s), `seed ${seed}, command ${i} (${name})`).toEqual([]);
        reloads(s);
      }
    }
    // The run has to have exercised the guarded paths, not just avoided them.
    for (const k of ['mode', 'load', 'act', 'refused mode', 'refused load']) expect(done[k] ?? 0, k).toBeGreaterThan(0);
  });
});

// ── 19. Silver Scrapes: the Game 5 preset ──────────────────────────────────

describe('Silver Scrapes preset: C9 vs Ironclad, Game 5 at 2–2', () => {
  const ID = 'c9-vs-icl-bo5-g5';
  const g5 = buildPreset(ID);
  const offRole = (s: Series, gi: number) =>
    (['blue', 'red'] as const).flatMap((side) => Object.entries(s.games[gi].roles[side]).filter(([role, id]) => !champ(id).roles.includes(role as (typeof ROLES)[number])));

  it('is in the preset selector, appended to the share-link table', () => {
    expect(PRESETS.find((p) => p.id === ID)?.label).toBe('C9 vs Ironclad — Bo5 G5 Decider');
    expect(SHARE_PRESETS.indexOf(ID)).toBe(3); // earlier v1 links keep their preset indexes
  });

  it('opens on G5 BP1 at 2–2 with 40 of 71 champions Hard-Fearless locked', () => {
    expect([g5.format, g5.mode, g5.active]).toEqual([5, 'hard', 4]);
    expect(seriesScore(g5)).toEqual({ home: 2, away: 2 });
    expect([currentStep(activeGame(g5))?.label, actingTeam(g5)]).toEqual(['BP1', 'home']);
    for (const team of ['home', 'away'] as const) expect(fearlessLocks(g5, 4, team).size).toBe(40);
    expect(CHAMPIONS).toHaveLength(71);
  });

  it('replays Games 1–4 as complete, legal drafts with every pick on role', () => {
    const picked = (n: number) => new Set(g5.games.slice(0, n).flatMap((g) => [...gamePicks(g).blue, ...gamePicks(g).red])).size;
    expect(g5.games.slice(0, 4).every(isComplete)).toBe(true);
    expect([1, 2, 3, 4].map(picked)).toEqual([10, 20, 30, 40]);
    for (let gi = 0; gi < 4; gi++) expect(offRole(g5, gi)).toEqual([]);
    expect(fearlessConflicts(g5)).toEqual([]);
    reloads(g5);
    expect(buildPreset(ID)).toEqual(g5);
  });

  it('leaves all ten role pools CRITICAL at 0 or 1, with the coach call to match', () => {
    const v = analyzePoolSurvival(g5, g5.away);
    expect(v).toMatchObject({ game: 5, horizon: 'final' });
    expect(v.home.map((r) => r.left.length)).toEqual([1, 1, 0, 1, 1]);
    expect(v.away.map((r) => r.left.length)).toEqual([0, 0, 1, 0, 1]);
    expect([...v.home, ...v.away].every((r) => r.status === 'CRITICAL')).toBe(true);
    expect(v.alert).toBe('CRITICAL · Rivet (ICL TOP) has no sig/comfort pick left for G5. Aim the pinch ban at Cinder: Galio.');
    expect(v.guard).toMatchObject({ role: 'MID', left: [] });
    // An empty pool is reported as empty, not as something a ban could still squeeze.
    const alerts = depletionAlerts(g5).map((a) => a.text);
    expect(alerts).toContain('Blue Mid (C9) comfort pool is empty — plan a flex or off-pool pick');
    // Rivet has only the Pocket Sion, which pool survival does not count.
    expect(alerts[0]).toBe('Red Top has no sig/comfort pick, only pocket Sion');
  });

  it('forecasts the Tier-1 cliff: BOT ran out at G3 and Galio is the only Tier-1 left', () => {
    const locks = fearlessLocks(g5, 4, 'home');
    expect(CHAMPIONS.filter((c) => c.tier === 1 && !locks.has(c.id)).map((c) => c.id)).toEqual(['galio']);
    expect(recommend(g5, 1)[0].champ).toBe('galio');
    const f = forecastCliff(g5);
    expect(Object.fromEntries(f.hard.roles.map((r) => [r.role, r.cells.map((c) => c.open.length)]))).toEqual({
      TOP: [11, 9, 6, 2, 0], JGL: [11, 8, 4, 2, 0], MID: [8, 6, 3, 1, 1], BOT: [4, 2, 0, 0, 0], SUP: [8, 6, 4, 2, 1],
    });
    expect(f.hard.roles.map((r) => r.cliffAt)).toEqual([5, 5, 4, 3, 5]);
    expect(f.hard.roles.every((r) => r.cells.every((c) => !c.projected))).toBe(true); // all from finished games
    expect(f.soft.first).toBeNull();
    expect(cliffCall(g5, f)).toBe('CLIFF G3 · BOT hits the Tier-1 cliff first under Hard Fearless: no Tier-1 left in G3. Soft Fearless: no cliff through G5.');
  });

  it('copies as a ?s= link under 2,000 characters, for the desk and the stage sheet', () => {
    for (const route of ['desk', 'sheet'] as const) {
      const link = buildShareLink(g5, ID, HERE, route);
      expect(link.url.length).toBeLessThan(SHARE_URL_BUDGET);
      expect([link.notesTrimmed, link.droppedBranches]).toEqual([false, []]);
      const back = opened(codeOf(link.url));
      expect(back.preset).toBe(ID);
      expect(back.series).toEqual(g5);
    }
  });

  it('gives the stage sheet its G5 ban list and writes a Discord brief', () => {
    const list = sheetPinchBans(g5, analyzePoolSurvival(g5, g5.away));
    expect(list.game).toBe(5);
    expect(list.lead).toMatchObject({ champ: 'galio', player: 'Cinder' });
    expect(list.rest.map((p) => p.champ)).toContain('bard');
    const brief = formatDiscordBrief(g5);
    expect(brief).toContain('**Hard Fearless** · **40/71 locked** · Series C9 2–2 ICL · BP1: C9 to pick');
    expect(brief.length).toBeLessThanOrEqual(DISCORD_LIMIT);
  });

  it('plays out Game 5 legally with every pick still on role', () => {
    const done = autoFill(g5);
    expect(isComplete(activeGame(done))).toBe(true);
    expect(offRole(done, 4)).toEqual([]);
    reloads(done);
  });
});

// ── 20. Flex-bluff ambiguity (flex.ts) ─────────────────────────────────────

/** `champion → roles it can still play`, for readable expectations. */
const flexRoles = (picks: string[]) => Object.fromEntries(readFlex(picks).map((f) => [f.champ, f.possibleRoles.join('/')]));

/** Fresh Bo5 with G1's Phase-1 bans in: BP1 is on the clock. */
const atBp1 = () => G1.slice(0, 6).reduce(act, fresh());

describe('flex ambiguity', () => {
  it('reports every listed role a multi-role champion can still play', () => {
    expect(readFlex(['gragas'])).toEqual([{ champ: 'gragas', ambiguous: true, possibleRoles: ['TOP', 'JGL', 'SUP'] }]);
    expect(flexRoles(['aurora', 'poppy', 'tristana'])).toEqual({ aurora: 'TOP/MID', poppy: 'TOP/JGL/SUP', tristana: 'MID/BOT' });
    expect(readFlex([])).toEqual([]);
  });

  it('collapses as teammates take the other roles', () => {
    expect(flexRoles(['gragas', 'vi'])).toEqual({ gragas: 'TOP/SUP', vi: 'JGL' });
    expect(readFlex(['gragas', 'vi', 'nautilus'])[0]).toEqual({ champ: 'gragas', ambiguous: false, possibleRoles: ['TOP'], resolvedRole: 'TOP' });
  });

  it('solves pairs and chains that single-role elimination would miss', () => {
    // Jax and Skarner share TOP and JGL, so between them they hold both.
    expect(flexRoles(['jax', 'skarner', 'gragas'])).toEqual({ jax: 'TOP/JGL', skarner: 'TOP/JGL', gragas: 'SUP' });
    // K'Sante takes TOP, which pushes Jax to JGL, which pushes Maokai to SUP.
    expect(flexRoles(['maokai', 'jax', 'ksante'])).toEqual({ maokai: 'SUP', jax: 'JGL', ksante: 'TOP' });
  });

  it('never marks a single-role champion as flex', () => {
    const singles = CHAMPIONS.filter((c) => c.roles.length === 1);
    expect(singles.length).toBeGreaterThan(30);
    for (const c of singles) {
      expect(readFlex([c.id])).toEqual([{ champ: c.id, ambiguous: false, possibleRoles: c.roles, resolvedRole: c.roles[0] }]);
      expect(previewFlex({ TOP: 'gragas', MID: 'rumble' }, c.id).ambiguous).toBe(false);
    }
  });

  it('takes an off-role placement at its word, and copes with comps that cannot all play a listed role', () => {
    // The coach parks Vi top. Vi is settled there, and Jax is left with only the jungle.
    expect(sideFlex({ TOP: 'vi', JGL: 'jax' }).map((f) => [f.champ, f.resolvedRole])).toEqual([['vi', 'TOP'], ['jax', 'JGL']]);
    // Two top-only picks: neither is settled and neither is flex.
    expect(readFlex(['aatrox', 'ksante', 'gragas'])).toEqual([
      { champ: 'aatrox', ambiguous: false, possibleRoles: ['TOP'] },
      { champ: 'ksante', ambiguous: false, possibleRoles: ['TOP'] },
      { champ: 'gragas', ambiguous: true, possibleRoles: ['JGL', 'SUP'] },
    ]);
  });

  it('seats a pick by moving as few flex teammates as possible', () => {
    expect(seatPick({ TOP: 'jax' }, 'aatrox')).toEqual({ TOP: 'aatrox', JGL: 'jax' });
    expect(seatPick({ TOP: 'jax', JGL: 'gragas' }, 'aatrox')).toEqual({ TOP: 'aatrox', JGL: 'jax', SUP: 'gragas' });
    expect(seatPick({ TOP: 'jax', JGL: 'vi' }, 'aatrox')).toBeNull();
    expect(seatPick({ TOP: 'vi' }, 'aatrox')).toBeNull(); // an off-role placement stays put
    expect(previewFlex({ TOP: 'jax', JGL: 'vi' }, 'aatrox')).toEqual({ champ: 'aatrox', ambiguous: false, possibleRoles: [] });
  });

  it('locks a flex pick into its remaining role when a teammate takes the other, and undo moves it back', () => {
    const parked = act(act(act(atBp1(), 'jax'), 'kaisa'), 'xinzhao'); // BP1 Jax sits TOP
    const s = act(parked, 'aatrox'); // BP2 only plays TOP
    expect(activeGame(s).roles.blue).toEqual({ TOP: 'aatrox', JGL: 'jax' });
    expect(sideFlex(activeGame(s).roles.blue).some((f) => f.ambiguous)).toBe(false);
    reloads(s);
    expect(undo(s)).toEqual(parked);
    // Roles the coach rearranged after the pick are left alone.
    expect(activeGame(undo(swapRoles(s, 'blue', 'JGL', 'MID'))).roles.blue).toEqual({ MID: 'jax' });
  });
});

describe('flex concealment in the coach', () => {
  const apex = buildPreset('c9-vs-apx-bo5'); // G3, C9 on the clock at BP1
  const flexLines = (s: Series) => Object.fromEntries(recommend(s, CHAMPIONS.length).flatMap((r) => r.reasons.filter((x) => x.flex).map((x) => [r.champ, x.label])));
  const line = (s: Series, id: string) => tacticalCallout(s, id).flex[0]?.text;

  it('adds a deterministic +5 in Pick Phase 1 and keeps every score the sum of its reasons', () => {
    const recs = recommend(apex, CHAMPIONS.length);
    expect(recs.find((r) => r.champ === 'gragas')!.reasons).toContainEqual({ label: 'Flex hides TOP/JGL/SUP until Phase 2', value: 5, flex: true });
    expect(recs.find((r) => r.champ === 'alistar')!.reasons.some((x) => x.flex)).toBe(false);
    for (const r of recs) expect(r.score).toBeCloseTo(r.reasons.reduce((n, x) => n + x.value, 0), 5);
    expect(recommend(apex, CHAMPIONS.length)).toEqual(recs);
    expect(line(apex, 'gragas')).toBe('Flex hides TOP/JGL/SUP until Phase 2');
    expect(line(apex, 'alistar')).toBeUndefined();
  });

  it('counts only roles that are still open on our side', () => {
    const s = ['sejuani', 'kaisa', 'xinzhao', 'nautilus'].reduce(act, atBp1()); // blue holds JGL and SUP
    expect(flexLines(s).gragas).toBeUndefined(); // TOP is all Gragas has left
    expect(line(s, 'gragas')).toBeUndefined();
    expect(flexLines(s).aurora).toBe('Flex hides TOP/MID until Phase 2');
  });

  it('says nothing about bans or Pick Phase 2', () => {
    expect(flexLines(fresh())).toEqual({});
    const demo = demoMidSeries(); // BP4
    expect(previewFlex(activeGame(demo).roles.blue, 'jax').ambiguous).toBe(true);
    expect(flexLines(demo)).toEqual({});
    expect(line(demo, 'jax')).toBeUndefined();
  });

  it('keeps recommending a champion whose role a flex teammate can vacate', () => {
    const s = act(act(act(atBp1(), 'jax'), 'kaisa'), 'xinzhao');
    expect(recommend(s, CHAMPIONS.length).find((r) => r.champ === 'aatrox')?.role).toBe('TOP');
    expect(tacticalCallout(s, 'aatrox').role).toBe('TOP');
  });

  it('judges a ban by the roles the opponent can still free up', () => {
    // Red holds Jax (listed TOP), Kai'Sa and Taliyah. Blue is on BB4.
    const s = playGame(fresh(), 0, [...G1.slice(0, 6), 'orianna', 'jax', 'kaisa', 'sejuani', 'varus', 'taliyah', 'xayah']);
    const filled = (id: string) => recommend(s, CHAMPIONS.length).find((r) => r.champ === id)!.reasons.some((x) => x.label === 'Opponent already filled its role');
    expect([filled('aatrox'), filled('aphelios')]).toEqual([false, true]);
  });
});

// ── 21. Bo5 coaching report (seriesReport.ts) ──────────────────────────────

const headings = (md: string) => md.split('\n').filter((l) => l.startsWith('#'));

/** Each Markdown table's rows split into the same number of cells. */
function expectSquareTables(md: string) {
  let width = 0;
  for (const l of md.split('\n')) {
    const cells = l.startsWith('|') ? l.split(/(?<!\\)\|/).length : 0;
    if (cells && width) expect(cells, l).toBe(width);
    width = cells;
  }
}

describe('Bo5 coaching report', () => {
  const g5 = buildPreset('c9-vs-icl-bo5-g5');

  it('lays out the Silver Scrapes Game 5 series with all 40 locks', () => {
    const before = toJSON(g5);
    const { filename, markdown } = buildSeriesReport(g5);
    expect(filename).toBe('draftbook-cloud9-vs-ironclad-report.md');
    expect(headings(markdown)).toEqual([
      '# Draftbook coaching report: Cloud9 vs Ironclad',
      '## Series summary',
      '## Objective windows · G5 (Season 2026 clock)',
      '## Game-by-game drafts',
      '### G1 · C9 Blue vs ICL Red · C9 win',
      '### G2 · ICL Blue vs C9 Red · ICL win',
      '### G3 · C9 Blue vs ICL Red · C9 win',
      '### G4 · ICL Blue vs C9 Red · ICL win',
      '### G5 · C9 Blue vs ICL Red · draft in progress',
      '## Tier-1 meta cliff (G1→G5)',
      '## Pool survival and pinch bans',
      '### Pinch-ban targets vs ICL · G5',
      '## 2-Ply Counter-Reply & Fearless Domino',
      '## Coach gameplan notes',
    ]);
    const locked = g5.games.slice(0, 4).flatMap((g) => [...gamePicks(g).blue, ...gamePicks(g).red]);
    expect(locked).toHaveLength(40);
    for (const id of locked) expect(markdown).toContain(`| ${champ(id).name} (`);
    for (const row of [
      '| Series score | C9 2–2 ICL (Bo5) |',
      '| Cumulative Fearless locks | 40/71 going into G5 |',
      '| Slot | Blue · Cloud9 | Red · Ironclad |',
      '| Bans | Kalista, Rumble, K\'Sante, Leona, Renata Glasc | Azir, Vi, Rell, Alistar, Jax |',
      '| Role | G1 | G2 | G3 | G4 | G5 | Cliff |',
      '| BOT | 4 | 2 (Ezreal, Kalista) | 0 | 0 | 0 | **G3** |',
      '| MID | C9 Mid: none left | CRITICAL · 0 | Cinder: Galio | CRITICAL · 1 |',
      '1. **Pool break:** Galio (24.7), Cinder (MID)',
      '- C9: Maokai hid TOP/JGL/SUP into Phase 2 (locked JGL)',
      '> Silver Scrapes, 2–2: open on Galio',
      'Data: synthetic scrim data, not official Riot or GRID stats.',
    ]) {
      expect(markdown).toContain(row);
    }
    expectSquareTables(markdown);
    expect(toJSON(g5)).toBe(before);
    expect(buildSeriesReport(g5).markdown).toBe(markdown);
  });

  it('notes live flex picks, projected cliff columns and Soft Fearless lock counts', () => {
    const demo = demoMidSeries();
    const md = buildSeriesReport(demo).markdown;
    expect(md).toContain('| Cumulative Fearless locks | 20/71 going into G3 (27/71 with G3\'s picks) |');
    expect(md).toContain('- C9: Gragas FLEX TOP/JGL (assigned TOP); Tristana FLEX MID/BOT (assigned MID)');
    expect(md).toContain('- APX: Maokai FLEX TOP/SUP (assigned SUP); Aurora FLEX TOP/MID (assigned MID); Ashe FLEX BOT/SUP (assigned BOT)');
    expect(md).toContain('### G4 · APX Blue vs C9 Red · not drafted');
    expect(md).toContain('| SUP | 8 | 6 | 4 | 1 (Hwei) \\* | 1 (Hwei) \\* | **G4** |');
    expect(md).toContain('\\* Projected:');
    expect(buildSeriesReport(setMode(demo, 'soft')).markdown).toContain('| Cumulative Fearless locks | C9 10/71, APX 10/71 going into G3');
    const std = buildSeriesReport(setMode(demo, 'standard')).markdown;
    expect(std).toContain('under Standard draft');
    expectSquareTables(std);
    for (const p of PRESETS) expectSquareTables(buildSeriesReport(p.build()).markdown);
    expect(headings(buildSeriesReport(buildPreset('c9-vs-vg5-bo3')).markdown)).toContain('## Tier-1 meta cliff (G1→G3)');
  });

  it('neutralizes Markdown, HTML, table pipes, links and @mentions in imported and typed text', () => {
    expect(mdSafe('@everyone |a| **b** <img> [c](https://d.e)\n`f`')).toBe(
      '@\u200beveryone \\|a\\| \\*\\*b\\*\\* \\<img\\> \\[c\\](https://\u200bd.e) \\`f\\`',
    );
    expect(mdSafe('www.evil.test \u202Egnp.exe')).toBe('www.\u200bevil.test gnp.exe');
    const apex = buildPreset('c9-vs-apx-bo5');
    const rude: Series = {
      ...apex,
      title: '<script>alert(1)</script> @everyone',
      away: {
        ...apex.away,
        name: '# Pipe | Break\n## Fake',
        tag: '@here|x',
        roster: apex.away.roster.map((p) => ({ ...p, handle: `[x](http://evil.test)|${p.role}` })),
      },
      notes: '# Heading\n- list\n+ list\n1. one\n2) two\n| a | b |\n<b>\n```\n@C9 https://evil.test\n===\n---\n\n> quote',
    };
    const md = buildSeriesReport(rude).markdown;
    expect(md).not.toMatch(/@(everyone|here|C9)/);
    expect(md).not.toMatch(/(?<!\\)<\/?(script|b)\b/);
    expect(md).not.toMatch(/(?<!\\)\[x|:\/\/evil/);
    expectSquareTables(md);
    // No new headings, and every typed line stays inside the quote as plain text.
    expect(headings(md)).toHaveLength(headings(buildSeriesReport(apex).markdown).length);
    const notes = md.split('## Coach gameplan notes\n\n')[1].split('\n\n---')[0].split('\n');
    expect(notes).toHaveLength(13);
    for (const l of notes) expect(l).toMatch(/^>( (?![#+\-=|>`]|\d+[.)])|$)/);
    expect(notes[0]).toBe('> \\# Heading\\');
  });

  it('builds a safe file name from any team names', () => {
    const named = (home: string, away: string) => reportFilename({ ...g5, home: { ...g5.home, name: home }, away: { ...g5.away, name: away } });
    expect(named('Cloud9', 'Apex Legion')).toBe('draftbook-cloud9-vs-apex-legion-report.md');
    expect(named('../../etc/passwd', 'a<b>:"c"|d?*')).toBe('draftbook-etc-passwd-vs-a-b-c-d-report.md');
    expect(named('🔥', '   ')).toBe('draftbook-home-vs-away-report.md');
    expect(named('Đội Tuyển Số 1', 'x'.repeat(200))).toBe(`draftbook-đội-tuyển-số-1-vs-${'x'.repeat(40)}-report.md`);
  });
});

// ── 22. Sim to G5: the series attrition simulator (seriesSim.ts) ───────────

const MODES = ['hard', 'soft', 'standard'] as const;

/** Every preset, as loaded and from an empty board, in Bo3 and Bo5 under all three modes. */
function presetMatrix(): { name: string; series: Series }[] {
  return PRESETS.flatMap((p) => {
    const loaded = p.build();
    const empty = createSeries({ id: loaded.id, title: loaded.title, format: loaded.format, home: loaded.home, away: loaded.away });
    return ([loaded, empty] as const).flatMap((base) =>
      ([3, 5] as const).flatMap((format) =>
        MODES.map((mode) => ({ name: `${p.id} ${base === loaded ? 'loaded' : 'empty'} Bo${format} ${mode}`, series: setMode(inFormat(base, format), mode) })),
      ),
    );
  });
}

/** The Fearless rules checked from first principles, not through the engine's own conflict finder. */
function expectLegalSeries(s: Series, name: string) {
  const taken = { home: new Set<string>(), away: new Set<string>() };
  for (const g of s.games) {
    expect(new Set(g.actions).size, `${name} G${g.n} repeats a champion`).toBe(g.actions.length);
    for (const team of ['home', 'away'] as const) {
      const rival = team === 'home' ? 'away' : 'home';
      const side = sideOfTeam(g, team);
      // What this team cannot pick, and so what the other cannot usefully ban.
      const lockedFor = (t: typeof team) => (s.mode === 'hard' ? [...taken.home, ...taken.away] : s.mode === 'soft' ? [...taken[t]] : []);
      for (const id of picksByTeam(g, team)) expect(lockedFor(team), `${name} G${g.n} ${team} picks ${id}`).not.toContain(id);
      for (const id of gameBans(g)[side]) expect(lockedFor(rival), `${name} G${g.n} ${team} bans ${id}`).not.toContain(id);
    }
    for (const team of ['home', 'away'] as const) for (const id of picksByTeam(g, team)) taken[team].add(id);
  }
}

describe('series attrition simulator (Sim to G5)', () => {
  const apex = buildPreset('c9-vs-apx-bo5');

  it('drafts every unfinished game with zero Fearless violations: every preset, Bo3 and Bo5, Hard, Soft and Standard', () => {
    const matrix = presetMatrix();
    expect(matrix).toHaveLength(PRESETS.length * 2 * 2 * 3);
    for (const { name, series } of matrix) {
      const before = toJSON(series);
      const sim = simulateRemainingSeries(series);
      expect(toJSON(series), name).toBe(before);
      expect(sim.series.games.every(isComplete), name).toBe(true);
      expect(sim.simulated, name).toEqual(series.games.filter((g) => !isComplete(g)).map((g) => g.n));
      expect(fearlessConflicts(sim.series), name).toEqual([]);
      expectLegalSeries(sim.series, name);
      reloads(sim.series);
      // Picks already made stand; sides and results are left alone.
      sim.series.games.forEach((g, i) => {
        const was = series.games[i];
        expect(g.actions.slice(0, was.actions.length), name).toEqual(was.actions);
        expect([g.blueTeam, g.winner], name).toEqual([was.blueTeam, was.winner]);
      });
    }
  });

  it('locks exactly 50 champions after five Hard Fearless games: 10 → 20 → 30 → 40 → 50', () => {
    const sim = simulateRemainingSeries(fresh(5));
    expect(sim.games.map((g) => g.lockedBefore.home)).toEqual([0, 10, 20, 30, 40]);
    expect(sim.games.map((g) => g.lockedAfter.away)).toEqual([10, 20, 30, 40, 50]);
    expect(lockTrail(sim)).toEqual([0, 10, 20, 30, 40, 50]);
    const picks = sim.series.games.flatMap((g) => [...gamePicks(g).blue, ...gamePicks(g).red]);
    expect([picks.length, new Set(picks).size, fearlessLocks(sim.series, 5, 'home').size]).toEqual([50, 50, 50]);
    expect([simRange(sim), sim.series.active]).toEqual(['G1→G5', 4]);
    expect(lockTrail(simulateRemainingSeries(fresh(3)))).toEqual([0, 10, 20, 30]);
    // Soft locks each team's own five a game; Standard locks nothing.
    const soft = simulateRemainingSeries(fresh(5, 'soft'));
    expect([lockTrail(soft, 'home'), lockTrail(soft, 'away')]).toEqual([[0, 5, 10, 15, 20, 25], [0, 5, 10, 15, 20, 25]]);
    expect(lockTrail(simulateRemainingSeries(fresh(5, 'standard')))).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('collapses the Apex Bo5 from 20 locks to 50 across G3, G4 and G5', () => {
    const sim = simulateRemainingSeries(apex);
    expect([sim.simulated, simRange(sim), lockTrail(sim)]).toEqual([[3, 4, 5], 'G3→G5', [20, 30, 40, 50]]);
    expect(sim.series.active).toBe(4);
    expect(sim.series.games.map((g) => g.winner)).toEqual(['home', 'away', null, null, null]);
    // The preview's role cliffs are the board's own, now counted from real picks.
    expect(sim.cliff).toEqual(tier1Cliff(sim.series));
    expect(sim.cliff.roles.every((r) => r.cells.every((c) => !c.projected))).toBe(true);
    expect(sim.cliff.first).toEqual(tier1Cliff(apex).first);
  });

  it('names the pools with no Signature or Comfort pick going into the final game', () => {
    for (const p of PRESETS) {
      const sim = simulateRemainingSeries(p.build());
      const last = sim.series.games.length - 1;
      for (const team of ['home', 'away'] as const) {
        const locks = fearlessLocks(sim.series, last, team);
        for (const player of (team === 'home' ? sim.series.home : sim.series.away).roster) {
          const listed = sim.dry.some((d) => d.team === team && d.role === player.role);
          expect(listed, `${p.id} ${team} ${player.role}`).toBe(player.pool.filter((e) => e.tier !== 'Pocket').every((e) => locks.has(e.champ)));
        }
      }
    }
    const decider = simulateRemainingSeries(buildPreset('c9-vs-icl-bo5-g5'));
    expect(decider.dry).toEqual([{ team: 'home', role: 'MID' }, { team: 'away', role: 'TOP' }]);
    // A scouting profile swapped in during the preview is judged on its own pools, not the old opponent's.
    const rescouted = applyScoutProfile(decider.series, buildPreset('sandbox-bo5').away);
    expect(dryPools(rescouted)).toEqual([{ team: 'home', role: 'MID' }, { team: 'away', role: 'JGL' }]);
  });

  it('agrees with the Tier-1 cliff forecast, repeats exactly, and leaves a finished series alone', () => {
    for (const p of PRESETS) {
      for (const mode of ['hard', 'soft'] as const) {
        const series = setMode(p.build(), mode);
        const sim = simulateRemainingSeries(series);
        expect(sim.series.games).toEqual(projectSeries(series, mode).games);
        expect(simulateRemainingSeries(series)).toEqual(sim);
        const again = simulateRemainingSeries(sim.series);
        expect([again.simulated, lockTrail(again)]).toEqual([[], []]);
        expect(again.series).toBe(sim.series);
      }
    }
  });

  it('fills a skipped game without taking what a later, drafted game uses', () => {
    const skipped = playGame(apex, 3, G4);
    const sim = simulateRemainingSeries(skipped);
    expect([sim.simulated, simRange(sim)]).toEqual([[3, 5], 'G3, G5']);
    expect(sim.series.games[3]).toEqual(skipped.games[3]);
    expect(fearlessConflicts(sim.series)).toEqual([]);
    expectLegalSeries(sim.series, 'skipped G3');
  });

  it('undoes completely: in one revert, or one Undo at a time, back to the exact starting series', () => {
    for (const { name, series } of presetMatrix()) {
      const sim = simulateRemainingSeries(series);
      expect(revertSimulation(sim.series, sim), name).toEqual(series);
      let s = sim.series;
      for (let gi = s.games.length - 1; gi >= 0; gi--) {
        s = setActive(s, gi);
        while (activeGame(s).actions.length > series.games[gi].actions.length) s = undo(s);
      }
      expect(setActive(s, series.active), name).toEqual(series);
    }
  });

  it('reverts over hand-moved roles, and keeps notes and branches made during the preview', () => {
    let s = demoMidSeries();
    s = swapRoles(s, 'red', 'MID', 'TOP');
    s = swapRoles(s, 'blue', 'SUP', 'BOT');
    const sim = simulateRemainingSeries(s);
    const during = saveBranch({ ...sim.series, notes: 'hold Azir for G5' }, 'sim line');
    const back = revertSimulation(during, sim);
    expect(back.games).toBe(s.games);
    expect([back.active, back.mode, back.format]).toEqual([s.active, s.mode, s.format]);
    expect([back.notes, back.branches.map((b) => b.label)]).toEqual(['hold Azir for G5', ['sim line']]);
    reloads(back);
  });

  it('tells draft edits, which a preview refuses, from viewing and note taking, which it allows', () => {
    const sim = simulateRemainingSeries(apex).series;
    for (const allowed of [setActive(sim, 2), { ...sim, notes: 'x' }, saveBranch(sim, 'plan'), setFormat(sim, 5), swapRoles(sim, 'blue', 'TOP', 'TOP')]) {
      expect(sameDrafts(sim, allowed)).toBe(true);
    }
    for (const refusedEdit of [undo(sim), swapRoles(sim, 'blue', 'TOP', 'JGL'), setMode(sim, 'soft'), setWinner(sim, 4, 'home')]) {
      expect(sameDrafts(sim, refusedEdit)).toBe(false);
    }
    // The sim fills G4 and G5, so the engine itself refuses the Bo3 cut.
    expect(() => setFormat(sim, 3)).toThrow(RefusalError);
  });

  it('survives random mid-series states: drafted out of order, roles swapped, sides flipped', () => {
    const random = (seed: number) => (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let simulatedGames = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const pick = random(seed * 104729);
      const one = <T>(list: readonly T[]) => list[pick(list.length)];
      let s = fresh(one([3, 5] as const), one(MODES));
      for (let i = pick(80); i > 0; i--) {
        try {
          const legal = CHAMPIONS.filter((c) => canAct(s, c.id).ok);
          const move = one(['act', 'act', 'act', 'act', 'act', 'undo', 'game', 'roles', 'sides'] as const);
          if (move === 'act' && legal.length) s = act(s, one(legal).id);
          else if (move === 'undo') s = undo(s);
          else if (move === 'game') s = setActive(s, pick(s.games.length));
          else if (move === 'roles') s = swapRoles(s, one(['blue', 'red'] as const), one(ROLES), one(ROLES));
          else if (move === 'sides') s = swapSides(s);
        } catch (e) {
          expect(e).toBeInstanceOf(DraftError);
        }
      }
      const sim = simulateRemainingSeries(s);
      simulatedGames += sim.simulated.length;
      expect(fearlessConflicts(sim.series), `seed ${seed}`).toEqual([]);
      expectLegalSeries(sim.series, `seed ${seed}`);
      reloads(sim.series);
      expect(revertSimulation(sim.series, sim), `seed ${seed}`).toEqual(s);
    }
    expect(simulatedGames).toBeGreaterThan(200);
  });
});

// ── 23. Opponent flex-bluff counter alert ──────────────────────────────────

describe('opponent flex counter alert', () => {
  const apex = buildPreset('c9-vs-apx-bo5'); // G3: C9 blue at BP1
  const alertOn = (s: Series) => opponentFlexAlert(s, recommend(s, CHAMPIONS.length));
  const line = (s: Series) => {
    const a = alertOn(s);
    return a && `${a.headline} · ${a.advice}`;
  };
  const draft = (s: Series, ...ids: string[]) => ids.reduce(act, s);

  it('fires the moment the opponent holds a flex pick, naming every lane still open', () => {
    expect(alertOn(apex)).toBeNull();
    expect(alertOn(draft(apex, 'gragas'))).toBeNull(); // our own flex is not their alert
    const s = draft(apex, 'alistar', 'maokai');
    expect(line(s)).toBe('APX flexing Maokai (TOP/JGL/SUP) · delay blind lane counter until Phase 2 · safe blind: Ashe (BOT)');
  });

  it('narrows as the opponent fills lanes and clears once every lane can be read or the game is over', () => {
    let s = draft(apex, 'alistar', 'maokai', 'jarvan'); // RP2 takes the jungle
    expect(alertOn(s)!.headline).toBe('APX flexing Maokai (TOP/SUP)');
    const filled = draft(s, 'aphelios', 'syndra', 'leona'); // RP3 takes support
    expect(sideFlex(activeGame(filled).roles.red).some((f) => f.ambiguous)).toBe(false);
    expect(alertOn(filled)).toBeNull();
    expect(alertOn(undo(filled))!.headline).toBe('APX flexing Maokai (TOP/SUP)');
    s = draft(fresh(), 'kalista', 'rumble', 'vi', 'azir', 'rell', 'ksante', 'orianna', 'aatrox'); // one-lane picks only
    expect(alertOn(s)).toBeNull();
    // A drafted game can still hide lanes before load-in; a game with a result has nothing left to call.
    const drafted = autoFill(buildPreset('sandbox-bo5'));
    expect(alertOn(drafted)).not.toBeNull();
    expect(alertOn(setWinner(drafted, 0, 'away'))).toBeNull();
    expect(opponentFlexAlert(buildPreset('c9-vs-icl-bo5-g5'), [], 1)).toBeNull(); // G2, already won by ICL
  });

  it('lists several hidden lanes, most lanes first, and changes its advice with the draft phase', () => {
    expect(line(demoMidSeries())).toBe('APX flexing Maokai (TOP/SUP), Aurora (TOP/MID), Ashe (BOT/SUP) · safe blind: Renekton (TOP)');
    const bp2 = playGame(apex, 2, demoMidSeries().games[2].actions.slice(0, 9));
    expect(line(bp2)).toContain('APX flexing Maokai (TOP/JGL/SUP), Aurora (TOP/MID) · delay blind lane counter until Phase 2 · safe blind:');
    // APX's last pick settles every lane on the Apex board; the sandbox ends with two still swappable.
    expect(line(autoFill(demoMidSeries()))).toBeNull();
    expect(line(autoFill(buildPreset('sandbox-bo5')))).toBe('NWA flexing Wukong (TOP/JGL), Skarner (TOP/JGL) · confirm their lanes before load-in');
    // With no safe champion to name, the advice still stands on its own.
    const bare = { tag: 'APX', theirPicks: ['maokai'], theirRoles: { JGL: 'maokai' }, options: [], theirOpen: [] };
    expect(flexCounterAlert({ ...bare, picksLeft: 2, phase1: true })!.advice).toBe('delay blind lane counter until Phase 2');
    expect(flexCounterAlert({ ...bare, picksLeft: 2, phase1: false })!.advice).toBe('hold your lane counter for the last pick');
    expect(flexCounterAlert({ ...bare, picksLeft: 1, phase1: false })!.advice).toBe('draft for the comp, not the lane matchup');
    expect(unresolvedFlex(['aurora', 'maokai', 'vi'], { TOP: 'aurora', SUP: 'maokai', JGL: 'vi' }).map((f) => f.champ)).toEqual(['aurora', 'maokai']);
  });

  it('names a neutralizer that is strong into their flex pick, unless a counter to it is still open', () => {
    const open = (bans: string[]) => draft(playGame(buildPreset('sandbox-bo5'), 0, bans), 'vi', 'gragas', 'kaisa', 'taliyah');
    // Renekton and Malphite both punish Aatrox. Banned, he is the call into Gragas.
    const safe = open(['renekton', 'malphite', 'kalista', 'azir', 'rumble', 'skarner']);
    expect(alertOn(safe)!.answer).toEqual({ champ: 'aatrox', role: 'TOP', kind: 'neutralizer', counters: 'gragas' });
    expect(alertOn(safe)!.advice).toBe('delay blind lane counter until Phase 2 · neutralizer: Aatrox (TOP) counters Gragas');
    const exposed = open(['kalista', 'azir', 'rumble', 'skarner', 'jarvan', 'hwei']);
    expect(alertOn(exposed)!.answer).toMatchObject({ kind: 'safe-blind', counters: null });
  });

  it('only suggests a champion we can lock into that role, at every draft step of every preset', () => {
    let alerts = 0;
    for (const p of PRESETS) {
      let s = p.build();
      while (currentStep(activeGame(s))) {
        s = autoStep(s);
        const g = activeGame(s);
        const ours = sideOfTeam(g, 'home');
        const theirs = ours === 'blue' ? 'red' : 'blue';
        const a = alertOn(s);
        expect(a !== null, `${p.id} step ${g.actions.length}`).toBe(sideFlex(g.roles[theirs]).some((f) => f.ambiguous));
        if (!a?.answer) continue;
        alerts++;
        const { champ: id, role, kind, counters } = a.answer;
        expect(g.actions).not.toContain(id);
        expect(fearlessLocks(s, s.active, 'home').has(id)).toBe(false);
        expect(seatPick(g.roles[ours], id)![role]).toBe(id);
        for (const threat of gamePicks(g)[theirs]) expect(champ(threat).counters).not.toContain(id);
        if (kind === 'neutralizer') expect(champ(id).counters).toContain(counters);
      }
    }
    expect(alerts).toBeGreaterThan(20);
  });
});

// ── 24. Stage hotkeys (hotkeys.ts) ─────────────────────────────────────────

describe('stage hotkeys', () => {
  const digit = (n: number, extra: object = {}) => ({ key: String(n), code: `Digit${n}`, ...extra });

  it('lock coach call #1–#5 with 1–5, on the number row or the numpad', () => {
    for (let n = 1; n <= 5; n++) {
      expect(stageHotkey(digit(n))).toEqual({ action: 'lock', slot: n - 1 });
      expect(stageHotkey({ key: String(n), code: `Numpad${n}` })).toEqual({ action: 'lock', slot: n - 1 });
    }
    expect(stageHotkey(digit(3), { tag: 'BUTTON' })).toEqual({ action: 'lock', slot: 2 });
    // An AZERTY number row types punctuation unshifted; the physical key still counts.
    expect(stageHotkey({ key: '&', code: 'Digit1' })).toEqual({ action: 'lock', slot: 0 });
  });

  it('jump to champion search with /, however the layout types it', () => {
    expect(stageHotkey({ key: '/', code: 'Slash' })).toEqual({ action: 'search' });
    expect(stageHotkey({ key: '/', code: 'Digit7', shiftKey: true })).toEqual({ action: 'search' });
  });

  it('move the role filter to Shift+1–5, with 0 for all', () => {
    expect(stageHotkey({ key: '!', code: 'Digit1', shiftKey: true })).toEqual({ action: 'role', role: 'TOP' });
    expect(stageHotkey({ key: '%', code: 'Digit5', shiftKey: true })).toEqual({ action: 'role', role: 'SUP' });
    expect(stageHotkey(digit(0))).toEqual({ action: 'role', role: null });
  });

  it('stay out of the way while typing, in dialogs and with Ctrl, Cmd or Alt', () => {
    for (const press of [digit(1), digit(5), { key: '/', code: 'Slash' }]) {
      for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) expect(stageHotkey(press, { tag })).toBeNull();
      expect(stageHotkey(press, { tag: 'DIV', editable: true })).toBeNull();
      expect(stageHotkey(press, { tag: 'BODY', modal: true })).toBeNull();
      for (const mod of ['ctrlKey', 'metaKey', 'altKey', 'isComposing']) expect(stageHotkey({ ...press, [mod]: true })).toBeNull();
      expect(stageHotkey(press, { tag: 'BODY' })).not.toBeNull();
    }
  });

  it('never let a held key draft twice, and ignore every other key', () => {
    expect(stageHotkey(digit(1, { repeat: true }))).toBeNull();
    for (const key of ['6', '7', '9', 'a', 'z', 'n', 'Enter', 'Escape', 'ArrowDown']) expect(stageHotkey({ key })).toBeNull();
    expect(stageHotkey({ key: 'End', code: 'Numpad1' })).toBeNull(); // NumLock off: navigation
  });
});

// ── 25. Bo5 → Bo3 never erases Games 4 and 5 ───────────────────────────────

/** `s` with every draft step of G4 and G5 undone, which is how a coach empties them. */
function emptiedG4G5(s: Series): Series {
  let out = s;
  for (let gi = 3; gi < out.games.length; gi++) {
    out = setActive(out, gi);
    while (activeGame(out).actions.length) out = undo(out);
  }
  return setActive(out, s.active);
}

/** `s` as a Bo3 or Bo5. A Bo3 is only allowed once G4 and G5 hold nothing. */
const inFormat = (s: Series, format: 3 | 5) => setFormat(format === 3 ? emptiedG4G5(s) : s, format);

describe('switching Bo5 → Bo3', () => {
  const silver = buildPreset('c9-vs-icl-bo5-g5');

  /** The notice a refused switch raises. */
  function refusal(s: Series): RefusalError {
    try {
      setFormat(s, 3);
    } catch (e) {
      expect(e).toBeInstanceOf(RefusalError);
      return e as RefusalError;
    }
    throw new Error('Bo3 was allowed');
  }

  it('is refused on Silver Scrapes, naming what G4 and G5 hold, and keeps all five games', () => {
    const before = toJSON(silver);
    const err = refusal(silver);
    expect(err.title).toBe('Cannot switch to Bo3');
    expect(err.lines).toEqual(['G4 has 10 bans, 10 picks, ICL win', 'G5 has 6 bans']);
    expect(err.hint).toBe('Still on Bo5, nothing was removed. To switch, undo (Z) G4 and G5 back to empty.');
    expect(toJSON(silver)).toBe(before);
    expect([silver.format, silver.games.length, silver.active]).toEqual([5, 5, 4]);
    reloads(silver);
  });

  it('is refused for a single ban, a single pick or a result on its own, in either game', () => {
    const apex = buildPreset('c9-vs-apx-bo5'); // G3 live, G4 and G5 empty
    const oneBan = act(setActive(apex, 3), 'syndra');
    expect(refusal(oneBan).lines).toEqual(['G4 has 1 ban']);
    const onePick = playGame(apex, 4, ['leesin', 'maokai', 'jarvan', 'viktor', 'poppy', 'syndra', 'gragas']);
    expect(refusal(onePick).lines).toEqual(['G5 has 6 bans, 1 pick']);
    // Import refuses a result on an empty game; setFormat still guards a hand-built one.
    const raw = JSON.parse(toJSON(apex));
    raw.games[4].winner = 'home';
    expect(() => fromJSON(JSON.stringify(raw))).toThrow(/result on an unfinished draft/);
    const resultOnly = { ...apex, games: apex.games.map((g, i) => (i === 4 ? { ...g, winner: 'home' as const } : g)) };
    expect(refusal(resultOnly).lines).toEqual(['G5 has C9 win']);
  });

  it('switches cleanly while G4 and G5 are still empty, keeping G1–G3 and clamping the open game', () => {
    const apex = buildPreset('c9-vs-apx-bo5');
    const bo3 = setFormat(apex, 3);
    expect([bo3.format, bo3.games.length, bo3.active]).toEqual([3, 3, 2]);
    expect(bo3.games).toEqual(apex.games.slice(0, 3));
    reloads(bo3);
    expect(setFormat(setActive(fresh(), 4), 3).active).toBe(2);
  });

  it('switches once G4 and G5 are undone back to empty', () => {
    const cleared = emptiedG4G5(silver);
    const bo3 = setFormat(cleared, 3);
    expect([bo3.format, bo3.games.length, bo3.active]).toEqual([3, 3, 2]);
    expect(bo3.games).toEqual(silver.games.slice(0, 3));
    reloads(bo3);
  });
});

// ── 26. Undo keeps the roles a coach set by hand ───────────────────────────

describe('undo after a manual flex swap', () => {
  /** BP1 Gragas auto-seats Top; the coach moves him to Jungle. */
  const gragasJungle = () => swapRoles(act(atBp1(), 'gragas'), 'blue', 'TOP', 'JGL');
  const blue = (s: Series) => activeGame(s).roles.blue;

  it('Gragas Top → Jungle, pick Lee Sin, Undo: Lee Sin comes off and Gragas stays Jungle', () => {
    const coached = act(act(gragasJungle(), 'kaisa'), 'xinzhao'); // RP1, RP2
    expect(blue(coached)).toEqual({ JGL: 'gragas' });
    const picked = act(coached, 'leesin'); // BP2: Lee Sin only jungles, so Gragas moves over
    expect(blue(picked)).toEqual({ TOP: 'gragas', JGL: 'leesin' });
    const back = undo(picked);
    expect(blue(back)).toEqual({ JGL: 'gragas' });
    expect(back).toEqual(coached);
  });

  it('also holds when the next pick leaves the board looking like auto seating', () => {
    // K'Sante-style Top-only pick: Gragas is already in the jungle, so nobody moves.
    const coached = act(act(gragasJungle(), 'kaisa'), 'xinzhao');
    const picked = act(coached, 'aatrox');
    expect(blue(picked)).toEqual({ TOP: 'aatrox', JGL: 'gragas' });
    expect(undo(picked)).toEqual(coached);
  });

  it('keeps what the coach moved after the pick, and still puts the others back', () => {
    let s = act(act(gragasJungle(), 'kaisa'), 'xinzhao');
    s = act(s, 'orianna'); // BP2, Mid
    s = act(s, 'leesin'); // BP3: Gragas moves Top
    // Moving Gragas after the pick wins over the lineup the pick found.
    expect(blue(undo(swapRoles(s, 'blue', 'TOP', 'SUP')))).toEqual({ SUP: 'gragas', MID: 'orianna' });
    // Moving an unrelated champion does not stop Gragas going back to the jungle.
    expect(blue(undo(swapRoles(s, 'blue', 'MID', 'BOT')))).toEqual({ JGL: 'gragas', BOT: 'orianna' });
  });

  it('survives a reload and a saved branch', () => {
    const coached = act(act(gragasJungle(), 'kaisa'), 'xinzhao');
    const picked = act(coached, 'leesin');
    reloads(picked);
    expect(undo(fromJSON(toJSON(picked)))).toEqual(coached);
    const saved = saveBranch(picked, 'flex');
    const loaded = loadBranch(undo(saved), 'br-1');
    expect(blue(undo(loaded))).toEqual({ JGL: 'gragas' });
    reloads(loaded);
  });

  it('records nothing until a coach moves somebody, so ordinary series and links do not change', () => {
    const played = autoFill(buildPreset('c9-vs-apx-bo5'));
    expect(played.games.some((g) => 'rolesBefore' in g)).toBe(false);
  });

  it('drops a recorded lineup that does not fit the draft instead of trusting it', () => {
    const picked = act(act(act(gragasJungle(), 'kaisa'), 'xinzhao'), 'leesin');
    const raw = JSON.parse(toJSON(picked));
    raw.games[0].rolesBefore = { 9: { JGL: 'ahri' }, 3: { TOP: 'gragas' }, x: 1 };
    const loaded = fromJSON(JSON.stringify(raw));
    expect(activeGame(loaded)).not.toHaveProperty('rolesBefore');
    expect(blue(undo(loaded))).toEqual({ TOP: 'gragas' });
  });

  it('undo(act(s)) is s for every legal lock, with random role swaps in between', () => {
    const random = (seed: number) => (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let recorded = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const pick = random(seed * 15485863);
      const one = <T>(list: readonly T[]) => list[pick(list.length)];
      let s = fresh();
      for (let i = 0; currentStep(activeGame(s)); i++) {
        if (pick(3) === 0) {
          s = swapRoles(s, one(['blue', 'red'] as const), one(ROLES), one(ROLES));
          continue;
        }
        const legal = CHAMPIONS.filter((c) => canAct(s, c.id).ok);
        // Flex champions, and champions whose lane is taken, are the ones that move teammates.
        const lineup = activeGame(s).roles[currentStep(activeGame(s))!.side];
        const contested = legal.filter((c) => c.roles.length > 1 || lineup[c.roles[0]]);
        const next = act(s, one(contested.length && pick(4) ? contested : legal).id);
        expect(undo(next), `seed ${seed}, move ${i}`).toEqual(s);
        reloads(next);
        if (next.games[0].rolesBefore !== s.games[0].rolesBefore) recorded++;
        s = next;
      }
    }
    // The run has to have reached picks made over a hand-arranged lineup.
    expect(recorded).toBeGreaterThan(100);
  });
});

// ── 27. Season 2026 objective clock ────────────────────────────────────────

describe('Season 2026 objective clock', () => {
  it('lists the four radar windows at their Patch 26.x times', () => {
    expect(OBJECTIVES.map((o) => [o.axis, o.name])).toEqual([
      ['grubs', 'Voidgrubs (8:00, setup 7:45)'],
      ['drake', '2-Drake / Rift Herald (15:00)'],
      ['siege', 'Baron Siege (20:00+)'],
      ['sideLane', 'Side-lane 1-3-1'],
    ]);
  });

  it('puts each comp score under its window in the coaching report', () => {
    const demo = demoMidSeries();
    const ev = evaluate(demo);
    const md = buildSeriesReport(demo).markdown;
    expect(md).toContain('## Objective windows · G3 (Season 2026 clock)');
    for (const o of OBJECTIVES) expect(md).toContain(`| ${o.name} | ${ev.blue.radar[o.axis]} | ${ev.red.radar[o.axis]} |`);
    expect(buildSeriesReport(buildPreset('sandbox-bo5')).markdown).toContain('| Voidgrubs (8:00, setup 7:45) | — | — |');
  });

  it('keeps retired 2025 objective names and timings out of the app, its presets and its docs', () => {
    // Patch 26.1 removed an epic monster, put Baron at 20:00 and made turret plates permanent; grubs spawn at 8:00 and Herald at 15:00.
    const RETIRED = /atakhan|\b5:45\b|\b6:00\b|\b6m\s*grubs|grubs\s*\(?6\s*(m\b|-?min)|6-min|25-min|\b25:00\b|\b16:00\b|\b14:00\b/i;
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const sources = (readdirSync(`${root}src`, { recursive: true }) as string[])
      .filter((f) => /\.(ts|tsx|css)$/.test(f) && !f.endsWith('.test.ts'))
      .map((f) => `src/${f}`);
    const docs = ['README.md', '.junie/guidelines.md', ...readdirSync(`${root}docs_dev`).filter((f) => /\.(md|svg)$/.test(f)).map((f) => `docs_dev/${f}`)];
    expect(sources.length).toBeGreaterThan(30);
    expect(docs.length).toBeGreaterThan(5);
    for (const file of [...sources, ...docs]) expect(readFileSync(`${root}${file}`, 'utf8'), file).not.toMatch(RETIRED);
  });
});

// ── 28. v3.0.1 adversarial polish guards ───────────────────────────────────

describe('v3.0.1 adversarial polish guards', () => {
  it('preserves manual flex swap across Share Link -> open -> Undo', () => {
    let s = fresh();
    for (const b of ['kalista', 'azir', 'rumble', 'skarner', 'ezreal', 'hwei']) s = act(s, b);
    s = act(s, 'gragas'); // BP1 -> TOP by default
    s = swapRoles(s, 'blue', 'TOP', 'JGL'); // Coach moves Gragas to JGL
    expect(activeGame(s).roles.blue.JGL).toBe('gragas');
    s = act(s, 'ksante'); // RP1
    s = act(s, 'vi');     // RP2
    s = act(s, 'leesin'); // BP2 -> pushes Gragas back to TOP
    const code = packShare(s, 'sandbox-bo5');
    const decoded = decodeShare(code);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    const undone = undo(decoded.series);
    expect(activeGame(undone).roles.blue.JGL).toBe('gragas');
    expect(activeGame(undone).roles.blue.TOP).toBeUndefined();
  });

  it('never promotes a 4th ban into Phase 1 when an earlier ban is unknown, and marks blank objectives missing', () => {
    const csv = [
      '# team: Edge Squad (EDG)',
      'game_id,side,opponent,picks,bans,first_grubs,first_drake,herald_tower,lane_swap,win',
      'G1,blue,Cloud9,K\'Sante|Vi|Azir|Kai\'Sa|Rell,NotAChamp|Orianna|Ashe|Rumble,,,,,1',
    ].join('\n');
    const res = importMatchData(csv);
    expect(res.profile.bans.blue.map((b) => b.champ)).not.toContain('rumble');
    expect(res.profile.bans.blue.map((b) => b.champ)).toEqual(['ashe', 'orianna']);
    expect(res.profile.macro.missing).toEqual(expect.arrayContaining(['grubsPrio', 'firstDrakePrio', 'jgPathTop', 'heraldToTower', 'laneSwap']));
    expect(res.profile.macro.notes.join(' ')).not.toContain('Even objective split: Voidgrubs 0%');
  });

  it('rejects zero-pick GRID JSON games instead of awarding DATA-DRIVEN silently', () => {
    const emptyGrid = JSON.stringify({
      games: [
        {
          id: 'g1',
          teams: [
            { name: 'Ghost Team', side: 'blue', players: [] },
            { name: 'Cloud9', side: 'red', players: [] },
          ],
        },
      ],
    });
    expect(() => importMatchData(emptyGrid)).toThrow(/No usable games/i);
  });

  it('ships the required Riot Games non-endorsement notice in both Desk and Stage Sheet', () => {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    expect(readFileSync(`${root}src/App.tsx`, 'utf8')).toContain('RIOT_LEGAL_NOTICE');
    expect(readFileSync(`${root}src/components/Sheet.tsx`, 'utf8')).toContain('RIOT_LEGAL_NOTICE');
    expect(readFileSync(`${root}src/data/presets.ts`, 'utf8')).toContain("DRAFTBOOK isn't endorsed by Riot Games");
  });
});

// ── 29. Pool cost and pool entropy (win now vs burn tomorrow) ───────────────

const depthOf = (n: number[]): Depth => Object.fromEntries(ROLES.map((r, i) => [r, n[i]])) as Depth;

/** Two scouted comfort champions per role (plus one pocket), small enough to count by hand. */
function thinSeries(mode: Series['mode'] = 'hard'): Series {
  const pool = (list: string[]) => list.map((c): PoolEntry => ({ champ: c.replace('*', ''), tier: c.endsWith('*') ? 'Pocket' : 'Comfort', games: 3, winRate: 50 }));
  const team = (key: 'home' | 'away', tag: string, pools: string[][]): TeamProfile => ({
    ...CLOUD9,
    key,
    tag,
    name: tag,
    roster: ROLES.map((role: Role, i) => ({ role, handle: `${tag}-${role}`, pool: pool(pools[i]) })),
  });
  return createSeries({
    id: 'thin',
    title: 'Thin',
    format: 5,
    mode,
    home: team('home', 'C9', [['ksante', 'jax', 'camille*'], ['sejuani', 'vi'], ['azir', 'orianna'], ['kaisa', 'jinx'], ['rell', 'rakan']]),
    away: team('away', 'TST', [['ksante', 'ornn'], ['vi', 'wukong'], ['syndra', 'viktor'], ['varus', 'ezreal'], ['leona', 'braum']]),
  });
}

/** Six bans of champions nobody scouted, so Cloud9 (Blue) is on the clock for BP1. */
const QUIET_BANS = ['fiora', 'sion', 'lulu', 'nami', 'milio', 'bard'];
const atBP1 = (mode: Series['mode'] = 'hard') => QUIET_BANS.reduce(act, thinSeries(mode));
const rec = (champId: string, kind: 'pick' | 'ban', role: Role | null, reasons: { label: string; value: number; carry?: boolean }[] = []) => ({
  champ: champId,
  kind,
  role,
  reasons,
  score: reasons.reduce((s, r) => s + r.value, 0),
});

describe('Shannon pool entropy', () => {
  it('scores a role by the Shannon entropy of its comfort picks: nothing at 0–1, full at 4', () => {
    expect([0, 1, 2, 4, 9].map(roleEntropy)).toEqual([0, 0, 0.5, 1, 1]);
    expect(roleEntropy(3)).toBeCloseTo(Math.log2(3) / Math.log2(FULL_DEPTH));
  });

  it('averages the five roles and halves the index when one role has 0 or 1 picks', () => {
    expect(poolEntropy(depthOf([4, 5, 6, 4, 9]))).toBe(100);
    expect(poolEntropy(depthOf([4, 4, 4, 4, 2]))).toBe(68);
    expect(poolEntropy(depthOf([4, 4, 4, 4, 1]))).toBe(40);
    expect(poolEntropy(depthOf([4, 4, 4, 4, 0]))).toBe(40);
    expect(poolEntropy(depthOf([1, 1, 1, 1, 1]))).toBe(0);
    // A role the profile has no comfort data for is left out rather than counted as empty.
    expect(poolEntropy(depthOf([4, 4, 4, 4, 0]), ['TOP', 'JGL', 'MID', 'BOT'])).toBe(100);
    expect(poolEntropy(depthOf([0, 0, 0, 0, 0]), [])).toBeNull();
  });

  it('never rises when a champion is burned', () => {
    let seed = 7;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 2000; i++) {
      const before = [0, 1, 2, 3, 4].map(() => rand(8));
      const k = rand(5);
      if (!before[k]) continue;
      const after = before.map((v, j) => (j === k ? v - 1 : v));
      expect(poolEntropy(depthOf(after))!, `${before} → ${after}`).toBeLessThanOrEqual(poolEntropy(depthOf(before))!);
      if (after.some((v) => v <= 1)) expect(poolEntropy(depthOf(after))!).toBeLessThanOrEqual(50);
    }
  });
});

describe('next-game pool cost of a pick or ban', () => {
  it('counts the comfort picks a pick burns for us and denies them under Hard Fearless', () => {
    const c = moveCost(atBP1(), rec('ksante', 'pick', 'TOP', [{ label: 'Tier-1 meta pick', value: 14 }, { label: 'Burns scarce G2 TOP comfort', value: -6, carry: true }]))!;
    expect(c.badge).toBe('G2 COST: −1 C9 TOP · DENIES TST TOP');
    expect(c).toMatchObject({ nextGame: 2, today: 14, carry: -6, actor: 'home' });
    expect(c.us.before).toEqual(depthOf([2, 2, 2, 2, 2]));
    expect(c.us.after).toEqual(depthOf([1, 2, 2, 2, 2]));
    expect([c.us.hBefore, c.us.hAfter, c.them.hBefore, c.them.hAfter]).toEqual([38, 20, 38, 20]);
    expect(c.lines).toEqual(['Today +14 · next game −6', 'G2 C9 sig/comfort: TOP 2→1', 'G2 TST sig/comfort: TOP 2→1', 'G2 pool entropy: C9 38%→20% · TST 38%→20%']);
  });

  it('follows the Fearless mode: Soft costs only us, Standard and the last game cost nothing', () => {
    const soft = moveCost(atBP1('soft'), rec('ksante', 'pick', 'TOP'))!;
    expect(soft.badge).toBe('G2 COST: −1 C9 TOP');
    expect(soft.them.lost).toEqual([]);
    expect(moveCost(atBP1('standard'), rec('ksante', 'pick', 'TOP'))!.badge).toBe('STANDARD · NOTHING CARRIES');
    const g5 = QUIET_BANS.reduce(act, setActive(thinSeries(), 4));
    expect(moveCost(g5, rec('ksante', 'pick', 'TOP'))!).toMatchObject({ nextGame: null, badge: 'LAST GAME · NOTHING CARRIES' });
  });

  it('says when a pick spares a scarce role, or only spends a pocket pick', () => {
    expect(moveCost(atBP1(), rec('leesin', 'pick', 'JGL'))!.badge).toBe('PRESERVES C9 G2 JGL');
    expect(moveCost(atBP1(), rec('camille', 'pick', 'TOP'))!.badge).toBe('G2 COST: −1 C9 TOP POCKET');
    const deep = atBP1();
    deep.home.roster[1].pool.push(...['poppy', 'viego'].map((c): PoolEntry => ({ champ: c, tier: 'Comfort', games: 2, winRate: 50 })));
    expect(moveCost(deep, rec('leesin', 'pick', 'JGL'))!.badge).toBe('G2 COST: NONE');
  });

  it('shows that a ban locks nothing: the pool that keeps the champion keeps it for later', () => {
    const c = moveCost(thinSeries(), rec('vi', 'ban', 'JGL'))!;
    expect(c.badge).toBe('G2: NO LOCK · TST JGL + C9 JGL KEEP IT');
    expect(c.us.after).toEqual(c.us.before);
    expect(c.lines).toContain('Bans never lock: Vi stays open for G2');
    expect(moveCost(thinSeries(), rec('fiora', 'ban', null))!.badge).toBe('G2: NO LOCK');
  });

  it('works for every coach call at every draft step of every preset, and changes nothing', () => {
    for (const p of PRESETS) {
      let s = p.build();
      for (let i = 0; i < DRAFT_SEQUENCE.length && currentStep(activeGame(s)); i++) {
        const before = toJSON(s);
        for (const r of recommend(s, 5)) {
          const c = moveCost(s, r)!;
          for (const t of [c.us, c.them]) {
            if (t.hBefore !== null) expect(t.hAfter!).toBeLessThanOrEqual(t.hBefore);
            expect(t.hAfter === null || (t.hAfter >= 0 && t.hAfter <= 100)).toBe(true);
          }
          expect(c.today + c.carry).toBeCloseTo(r.score);
          if (r.kind === 'ban') expect([...c.us.lost, ...c.them.lost]).toEqual([]);
        }
        expect(toJSON(s)).toBe(before);
        s = autoStep(s);
      }
    }
    expect(moveCost(autoFill(buildPreset('sandbox-bo5')), rec('ksante', 'pick', 'TOP'))).toBeNull();
  });
});

describe('win now vs burn tomorrow across two branches', () => {
  const branch = (id: string, picks: string[]): Branch => ({ id, label: id, game: 1, blueTeam: 'home', actions: [...QUIET_BANS, ...picks], roles: { blue: {}, red: {} } });
  const a = branch('a', ['ksante', 'syndra', 'leona']);
  const b = branch('b', ['camille', 'syndra', 'leona']);

  it('prices each line: comfort picks burned and pool entropy going into the next game', () => {
    const x = lineCost(thinSeries(), a);
    expect(x.nextGame).toBe(2);
    expect(x.home.lost).toEqual([{ role: 'TOP', champ: 'ksante' }]);
    expect(x.away.lost.map((l) => l.champ)).toEqual(['ksante', 'syndra', 'leona']);
    expect([x.home.hAfter, x.away.hAfter]).toEqual([20, 10]);
  });

  it('calls who wins today and who wins the next game’s pools', () => {
    const s = thinSeries();
    const better = compareCost(s, a, b, 1);
    expect(better.delta).toEqual({ home: 18, away: 5 });
    expect(better.verdict).toBe('B wins now and the G2 pools');
    expect(compareCost(s, a, b, -1.5).verdict).toBe('Trade-off: A wins now, B wins the G2 pools');
    expect(compareCost(s, a, b, 0).verdict).toBe('Even now, B wins the G2 pools');
    expect(compareCost(s, a, a, 0.4).verdict).toBe('B wins now, G2 pools even');
    expect(compareCost(s, a, a, 0).verdict).toBe('Even now and for G2');
    expect(compareCost(thinSeries('standard'), a, b, 1).verdict).toBe('Nothing carries over: B wins on edge');
    expect(compareCost(s, a, { ...b, game: 2 }, 1).verdict).toBe('A and B pay their costs in different games');
  });
});
