import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runBacktest, teamReport } from '../scripts/lib/backtest.mjs';
import { buildTeamExport, cachePath, draftbookChampions, teamTag } from '../scripts/lib/export.mjs';
import {
  CHAMPION_ROLES,
  REPO_ROOT,
  ROLES,
  TABLES,
  assignRoles,
  buildCorpus,
  findTeam,
  parseCsv,
  readMeta,
  resolveDataDir,
  type Meta,
} from '../scripts/lib/grid-lol.mjs';
import { pairedBootstrap, wilson } from '../scripts/lib/stats.mjs';
import { BACKTEST_PROOF } from './data/backtestProof';
import { CHAMPIONS } from './data/champions';
import { importMatchData } from './engine/importer';

// ── A synthetic mini-corpus in the shape of the GRID metadata tables ─────────
// Fictional teams and handles only. No GRID data is bundled with these specs.

const POOLS = [
  ['Aatrox', 'Gnar', 'Ornn', 'Sion', 'Camille', 'Jax', 'Renekton', 'Rumble'],
  ['Vi', 'Xin Zhao', 'Sejuani', 'Lee Sin', 'Nocturne', 'Wukong', 'Viego', 'Jarvan IV'],
  ['Azir', 'Orianna', 'Ahri', 'Syndra', 'Viktor', 'Hwei', 'Taliyah', 'LeBlanc'],
  ['Jinx', 'Kalista', 'Varus', 'Ezreal', 'Xayah', 'Zeri', 'Aphelios', 'Jhin'],
  ['Rakan', 'Nautilus', 'Rell', 'Braum', 'Thresh', 'Leona', 'Alistar', 'Karma'],
];
const TEAMS = [
  { id: '900001', name: 'Moss Owls', tag: 'owl' },
  { id: '900002', name: 'Tide Foxes', tag: 'fox' },
];

interface SeriesSpec {
  id: string;
  day: number;
  games: number;
  shift: number;
  /** Replaces the champion picked by (team, game, role). */
  swap?: (team: number, game: number, role: number, champ: string) => string;
  /** Player ids per team; default `<team>-<role>`. */
  players?: (team: number, role: number) => string;
}

function corpusRows(specs: SeriesSpec[]): Meta {
  const games: Record<string, string>[] = [];
  const rosters: Record<string, string>[] = [];
  for (const spec of specs) {
    for (let g = 0; g < spec.games; g++) {
      const gameId = `${spec.id}-${g + 1}`;
      const start = new Date(Date.UTC(2026, 0, spec.day, 10 + g)).toISOString();
      games.push({
        title: 'lol', series_id: spec.id, game_id: gameId, game_number: String(g + 1), patch: spec.day < 20 ? '16.1' : '16.2',
        started_at: start, finished: 'True', winner_team_id: TEAMS[g === 1 ? 1 : 0].id,
        team1_id: TEAMS[0].id, team1_side: g % 2 ? 'red' : 'blue', team2_id: TEAMS[1].id, team2_side: g % 2 ? 'blue' : 'red',
        session: '1', session_valid: 'True',
      });
      TEAMS.forEach((team, t) => {
        // Rows arrive in a rotating order, as the real table does not order them by position.
        [0, 1, 2, 3, 4].map((k) => (k + g + t) % 5).forEach((role) => {
          let champ = POOLS[role][(spec.shift + 2 * g + t) % 8];
          champ = spec.swap?.(t, g, role, champ) ?? champ;
          const player = spec.players?.(t, role) ?? `${team.tag}-${ROLES[role].toLowerCase()}`;
          rosters.push({
            title: 'lol', series_id: spec.id, game_id: gameId, game_number: String(g + 1), team_id: team.id, team_name: team.name,
            player_id: player, player_name: `${player}-handle`, character_name: champ, participation_status: 'active', session: '1',
          });
        });
      });
    }
  }
  const teams = TEAMS.map((t) => ({ title: 'lol', team_id: t.id, name: t.name, other_names: '', events: 'LCS - Split 1 2026' }));
  const characters = [...CHAMPION_ROLES.keys()].map((name) => ({ title: 'lol', character_id: name, name, games_played: '1' }));
  return { games, rosters, teams, characters };
}

const SPECS: SeriesSpec[] = [1, 5, 9, 13, 17, 21].map((day, i) => ({ id: `s${i + 1}`, day, games: 2 + (i % 2), shift: i }));
const corpusOf = (specs = SPECS) => buildCorpus(corpusRows(specs));

const csvOf = (rows: Record<string, string>[]) => {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [keys.join(','), ...rows.map((r) => keys.map((k) => cell(r[k] ?? '')).join(','))].join('\n');
};

/** The mini-corpus written out as a data directory, in a throwaway folder. */
function withDataDir<T>(meta: Meta, fn: (dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), 'draftbook-spec-'));
  try {
    mkdirSync(join(dir, 'meta'));
    for (const t of TABLES) writeFileSync(join(dir, 'meta', `${t}.csv`), csvOf(meta[t as keyof Meta]));
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('GRID script loader', () => {
  it('parses quoted CSV with a BOM, CRLF and embedded commas', () => {
    expect(parseCsv('\uFEFFa,b\r\n"x,""y""",2\r\n')).toEqual([{ a: 'x,"y"', b: '2' }]);
  });

  it('explains where the data should be when it is missing', () => {
    expect(() => resolveDataDir({ STL_DATA_DIR: join(tmpdir(), 'no-such-grid-dir') })).toThrow(/Clone https:\/\/github\.com\/cloud9esports/);
  });

  it('recovers positions from unordered rows, and keeps only complete drafts from the best session', () => {
    const rows = corpusRows(SPECS);
    // A second, empty feed session for the last series, as one real file has.
    rows.games.push({ ...rows.games.at(-1)!, session: '2', session_valid: 'False', winner_team_id: '', game_id: 'fragment' });
    // A game with only four picks on one side.
    rows.rosters = rows.rosters.filter((r) => !(r.game_id === 's1-2' && r.team_id === TEAMS[0].id && r.character_name === POOLS[0][2]));
    const corpus = buildCorpus(rows);
    expect(corpus.stats).toMatchObject({ series: 6, games: 15, completeGames: 14, teams: 2, fearlessBreaks: 0, invalidSeries: 0 });
    for (const g of corpus.series.flatMap((s) => s.games).filter((x) => x.complete)) {
      for (const lineup of Object.values(g.lineups)) {
        for (const p of lineup) expect(p.playerId.endsWith(p.role.toLowerCase()), `${p.champ} ${p.role}`).toBe(true);
      }
    }
    expect(corpus.series[0].format).toBe('Bo3');
    expect(corpus.teams.get(TEAMS[0].id)?.region).toBe('NA');
  });

  it('lets a player’s own history settle a flex champion', () => {
    const lineup = [
      { playerId: 'a', champ: 'Gragas' },
      { playerId: 'b', champ: 'Vi' },
      { playerId: 'c', champ: 'Azir' },
      { playerId: 'd', champ: 'Jinx' },
      { playerId: 'e', champ: 'Poppy' },
    ];
    expect(assignRoles(lineup)[0]).not.toBe('SUP');
    const history = new Map([['a', [0, 0, 0, 0, 9]], ['e', [9, 0, 0, 0, 0]]]);
    expect(assignRoles(lineup, history)).toEqual(['SUP', 'JGL', 'MID', 'BOT', 'TOP']);
  });
});

describe('GRID script statistics', () => {
  it('matches the Wilson interval', () => {
    expect(wilson(50, 100).map((v) => v.toFixed(4))).toEqual(['0.4038', '0.5962']);
    expect(wilson(0, 10)[0]).toBe(0);
    expect(wilson(0, 0)).toEqual([0, 1]);
  });

  it('bootstraps whole series with a fixed seed', () => {
    const clusters: [number, number, number][] = [[3, 1, 5], [4, 4, 5], [2, 0, 5], [5, 3, 5]];
    const a = pairedBootstrap(clusters);
    expect(a).toEqual(pairedBootstrap(clusters));
    expect(a.diff).toBeCloseTo(0.3);
    expect(a.lo).toBeGreaterThanOrEqual(0);
    expect(a.hi).toBeLessThanOrEqual(0.4);
  });
});

describe('walk-forward backtest', () => {
  it('scores a team only from its third series on, deterministically', () => {
    const r = runBacktest(corpusOf());
    expect(new Set(r.trials.map((t) => t.series))).toEqual(new Set(['s3', 's4', 's5', 's6']));
    const strip = (x: typeof r) => JSON.stringify([x.overall, x.exposure, x.trials, x.alpha]);
    expect(strip(runBacktest(corpusOf()))).toBe(strip(r));
  });

  it('never looks ahead: rewriting a series and everything after it leaves its predictions unchanged', () => {
    const rewritten = SPECS.map((s, i): SeriesSpec => (i < 3 ? s : { ...s, swap: (_t, _g, role, champ) => POOLS[role][(POOLS[role].indexOf(champ) + 3) % 8] }));
    const before = runBacktest(corpusOf(), { keepPredictions: true }).predictions;
    const after = runBacktest(corpusOf(rewritten), { keepPredictions: true }).predictions;
    const of = (map: typeof before, id: string) => [...map].filter(([k]) => k.startsWith(`${id}|`));
    expect(of(before, 's4')).toHaveLength(10);
    expect(of(after, 's4')).toEqual(of(before, 's4'));
    // Series after the rewrite do change: the predictions really are read from the past.
    expect(of(after, 's6')).not.toEqual(of(before, 's6'));
  });

  it('removes champions the series has locked before counting a hit or a comfort pick', () => {
    const corpus = corpusOf();
    const r = runBacktest(corpus, { keepPredictions: true });
    const later = r.trials.filter((t) => t.game >= 2);
    expect(later.length).toBeGreaterThan(0);
    for (const t of later) {
      const s = corpus.series.find((x) => x.id === t.series)!;
      const locked = new Set(s.games.filter((g) => g.n < t.game).flatMap((g) => Object.values(g.lineups).flatMap((l) => l.map((p) => p.champ))));
      const player = `${t.team === TEAMS[0].id ? 'owl' : 'fox'}-${t.role.toLowerCase()}`;
      const top5 = r.predictions.get(`${t.series}|${t.team}|${player}`)!.eb;
      expect(t.remaining).toBe(top5.filter((c) => !locked.has(c)).length);
      expect(t.offList).toBe(!top5.includes(t.champ));
    }
    expect(r.exposure.map((e) => e.label)).toEqual(['SAFE', 'WATCH', 'PINCH RISK', 'CRITICAL']);
    expect(r.exposure.reduce((n, e) => n + e.n, 0)).toBe(later.length);
  });

  it('reports a team in aggregate, naming no player', () => {
    const corpus = corpusOf();
    const report = teamReport(corpus, runBacktest(corpus), findTeam(corpus, 'moss'));
    expect(report).toMatchObject({ team: 'Moss Owls', series: { total: 6, wins: 3, losses: 0 }, games: { total: 15 } });
    expect(report.blue.n + report.red.n).toBe(report.games.n);
    expect(report.formats.Bo3.series).toBe(6);
    expect(JSON.stringify(report)).not.toMatch(/-handle|owl-|fox-/);
  });
});

describe('local team exporter', () => {
  it('writes GRID-style JSON that the Import Match Log reads as a scouting profile', () => {
    const corpus = corpusOf();
    const { json, summary } = buildTeamExport(corpus, findTeam(corpus, 'Tide Foxes'), { last: 3 });
    expect(summary).toMatchObject({ team: 'Tide Foxes', series: 3, games: 8, picks: 40, skipped: 0 });
    const parsed = importMatchData(JSON.stringify(json));
    expect(parsed.format).toBe('grid-json');
    expect(parsed.profile.name).toBe('Tide Foxes');
    expect(parsed.profile.source?.games).toBe(8);
    expect(parsed.profile.roster.map((p) => p.handle)).toEqual(ROLES.map((r) => `fox-${r.toLowerCase()}-handle`));
    expect(parsed.warnings).toEqual([]);
    expect(json.fearless).toBe(false);
    expect(buildTeamExport(corpus, findTeam(corpus, 'fox'), { last: 1 }).json.fearless).toBe(true);
    expect(() => buildTeamExport(corpus, findTeam(corpus, 'fox'), { since: '2030-01-01' })).toThrow(/No complete/);
  });

  it('drops former players’ picks unless asked, so a role pool belongs to one player', () => {
    const specs = SPECS.map((s, i): SeriesSpec => (i < 3 ? { ...s, players: (t, role) => `${TEAMS[t].tag}-${ROLES[role].toLowerCase()}${t === 0 && role === 2 ? '-old' : ''}` } : s));
    const corpus = corpusOf(specs);
    const owls = findTeam(corpus, 'Moss Owls');
    const mids = (all: boolean) =>
      buildTeamExport(corpus, owls, { last: 0, allPlayers: all }).json.games.flatMap((g) => g.teams[0].players!.filter((p) => p.role === 'mid').map((p) => p.name));
    expect(new Set(mids(false))).toEqual(new Set(['owl-mid-handle']));
    expect(new Set(mids(true))).toEqual(new Set(['owl-mid-handle', 'owl-mid-old-handle']));
  });

  it('writes only into a gitignored .cache/', () => {
    const root = mkdtempSync(join(tmpdir(), 'draftbook-root-'));
    try {
      const team = findTeam(corpusOf(), 'moss');
      expect(() => cachePath(team, root)).toThrow(/Refusing/);
      writeFileSync(join(root, '.gitignore'), 'node_modules\n.cache/\n');
      expect(cachePath(team, root)).toBe(join(root, '.cache', 'moss-owls-grid-scouting.json'));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
    expect(cachePath(findTeam(corpusOf(), 'moss'))).toBe(join(REPO_ROOT, '.cache', 'moss-owls-grid-scouting.json'));
  });

  it('knows exactly the champions DRAFTBOOK models, and makes short team tags', () => {
    expect(draftbookChampions().map((c) => c.id)).toEqual(CHAMPIONS.map((c) => c.id));
    expect(draftbookChampions().map((c) => c.name)).toEqual(CHAMPIONS.map((c) => c.name));
    expect([teamTag('Moss Owls'), teamTag('Cloud9 Kia'), teamTag('G2 Esports'), teamTag('Lantern')]).toEqual(['MO', 'C9K', 'G2', 'LAN']);
  });

  it('runs both command-line scripts against a data directory', () => {
    withDataDir(corpusRows(SPECS), (dir) => {
      const env = { ...process.env, STL_DATA_DIR: dir };
      const run = (script: string, ...args: string[]) => execFileSync(process.execPath, [join(REPO_ROOT, 'scripts', script), ...args], { env, encoding: 'utf8' });
      expect(readMeta(resolveDataDir(env)).games).toHaveLength(15);
      const out = run('grid-lol-backtest.mjs', '--team', 'Moss Owls');
      expect(out).toContain('walk-forward backtest');
      expect(out).toContain('Moss Owls · aggregate Fearless record');
      expect(out).not.toContain('-handle');
      expect(JSON.parse(run('grid-lol-backtest.mjs', '--team', 'Moss Owls', '--json'))).not.toHaveProperty('trials');
      expect(run('export-grid-team.mjs', '--help')).toContain('grid:export');
    });
  });
});

// ── Against the real corpus, when a local clone is available ─────────────────

const dataDir = (() => {
  try {
    return resolveDataDir();
  } catch {
    return null;
  }
})();

describe.skipIf(!dataDir)('the local GRID corpus (set STL_DATA_DIR)', () => {
  const corpus = dataDir ? buildCorpus(readMeta(dataDir)) : null!;
  const result = dataDir ? runBacktest(corpus) : null!;

  it('is Hard Fearless in every multi-game series and gives every complete draft five positions', () => {
    expect(corpus.stats.multiGame).toBeGreaterThan(500);
    expect(corpus.stats.fearlessBreaks).toBe(0);
    for (const g of corpus.series.flatMap((s) => s.games).filter((x) => x.complete)) {
      for (const lineup of Object.values(g.lineups)) expect(new Set(lineup.map((p) => p.role)).size).toBe(5);
    }
  });

  it('reproduces the benchmark published in README.md', () => {
    const readme = readFileSync(fileURLToPath(new URL('../README.md', import.meta.url)), 'utf8');
    const pct = (v: number) => (100 * v).toFixed(1);
    for (const m of ['eb', 'history', 'meta'] as const) {
      const r = result.overall[m].hit5;
      expect(readme, m).toContain(`${pct(r.rate)}% (${pct(r.ci[0])}–${pct(r.ci[1])})`);
    }
    expect(readme).toContain(`${pct(result.overall.chance.hit5.rate)}%`);
    for (const e of result.exposure) expect(readme, e.label).toContain(`${pct(e.rate)}%`);
    expect(readme).toContain(result.evaluated.picks.toLocaleString('en-US'));
    const c9 = teamReport(corpus, result, findTeam(corpus, 'Cloud9 Kia'));
    expect(readme).toContain(`${c9.series.wins}–${c9.series.losses}`);
    expect(readme).toContain(`${c9.blue.hits}/${c9.blue.n}`);
    expect(readme).toContain(`${c9.red.hits}/${c9.red.n}`);
  });

  it('reproduces every metric displayed in Proof', () => {
    const displayed = (value: number) => Number((100 * value).toFixed(1));
    const { pickAccuracy, fearless, survival } = BACKTEST_PROOF;
    expect(BACKTEST_PROOF.corpus).toEqual({
      series: corpus.stats.series,
      games: corpus.stats.games,
      scoredPicks: result.evaluated.picks,
      scoredTeamSeries: result.evaluated.teamSeries,
    });
    for (const model of ['eb', 'meta', 'history'] as const) {
      const metric = result.overall[model].hit5;
      expect(pickAccuracy[model]).toEqual({ rate: displayed(metric.rate), ci: metric.ci.map(displayed) });
    }
    expect(pickAccuracy.chance.rate).toBe(displayed(result.overall.chance.hit5.rate));
    expect(pickAccuracy.historyLift).toBe(displayed(result.lifts.history.diff));
    const { pre, live } = result.tracking.eb;
    expect(fearless).toEqual({ blind: displayed(pre.rate), aware: displayed(live.rate), lift: displayed(live.rate - pre.rate) });
    expect(survival).toEqual(result.exposure.map((tier) => ({
      label: tier.label,
      left: tier.min === tier.max ? String(tier.min) : `${tier.min}–${tier.max}`,
      rate: displayed(tier.rate),
      ci: tier.ci.map(displayed),
      n: tier.n,
    })));
  });

  it('exports Cloud9 Kia as a log the importer accepts', () => {
    const { json, summary } = buildTeamExport(corpus, findTeam(corpus, 'Cloud9 Kia'));
    const parsed = importMatchData(JSON.stringify(json));
    expect(parsed.profile.source?.games).toBe(summary.games);
    expect(parsed.profile.roster.every((p) => p.pool.length > 0)).toBe(true);
    expect(existsSync(join(REPO_ROOT, '.gitignore'))).toBe(true);
  });
});
