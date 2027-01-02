import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT, parseCsv, resolveDataDir } from '../scripts/lib/grid-lol.mjs';
import { BACKTEST_PROOF } from './data/backtestProof';
import { CHAMPIONS } from './data/champions';
import { PRESETS } from './data/presets';
import { SAMPLE_GRID_JSON, SAMPLE_PRO_CSV, importMatchData, parseProCsv } from './engine/importer';

/**
 * GRID license compliance (stl-hackathon-2026-grid-starter LICENSE.md §3a):
 * no GRID file, extract or export in this repository, and nothing but fictional
 * teams and players in the app's data and in both build outputs.
 * With a local clone of the data, the last block also checks every real name.
 */

const read = (path: string) => readFileSync(join(REPO_ROOT, path), 'utf8');

function walk(dir: string): string[] {
  const abs = join(REPO_ROOT, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
}

const git = (...args: string[]) => {
  try {
    return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) {
    // `check-ignore` exits 1 when nothing matches; anything else means no git here.
    if ((e as { status?: number }).status === 1) return '';
    return null;
  }
};

/** Raw feeds, database files, metadata tables, index files, caches, exports and clones of the data. */
const DATA_FILE =
  /\.(zst|jsonl|parquet|sqlite3?|duckdb)$|(^|\/)(games|rosters|teams|players|characters|tournaments|series)\.csv$|(^|\/)\.cache\/|grid-scouting\.json$|stl-hackathon-2026-grid-starter|stl-grid-data/i;

/** The app data, local MCP executable and both site builds. */
const BUILT = ['scripts/draftbook-mcp.mjs', ...['docs', 'dist'].flatMap(walk)];
const SHIPPED = [...walk('src/data'), 'src/components/ProofModal.tsx', ...BUILT.filter((f) => /\.(m?js|css|html|txt|json)$/.test(f))];

/** Quoted values, split on the separators a CSV or list would use. */
function values(source: string): string[] {
  return [...source.matchAll(/"((?:[^"\\\n]|\\.){1,80})"|'((?:[^'\\\n]|\\.){1,80})'|`((?:[^`\\]|\\.){1,4000})`/g)]
    .flatMap((m) => (m[1] ?? m[2] ?? m[3]).split(/[,|:;\n\t]+|\\n/))
    .map((v) => v.trim())
    .filter(Boolean);
}

/** Public names of professional League organisations. "Cloud9" alone is allowed: it is the demo's home team. */
const PRO_TEAMS = [
  'T1', 'Gen.G', 'Hanwha Life Esports', 'Dplus KIA', 'KT Rolster', 'Nongshim RedForce', 'DRX', 'BNK FearX', 'OKSavingsBank BRION', 'DN Freecs',
  'G2 Esports', 'Fnatic', 'Karmine Corp', 'Movistar KOI', 'Team Vitality', 'Team Heretics', 'SK Gaming', 'GIANTX', 'Team BDS', 'Natus Vincere',
  'Team Liquid', 'FlyQuest', '100 Thieves', 'Dignitas', 'Shopify Rebellion', 'Cloud9 Kia', 'LYON', 'Disguised',
  'paiN Gaming', 'FURIA', 'LOUD', 'RED Canids', 'Vivo Keyd', 'Isurus', 'Leviatán', 'Fluxo', 'Los Grandes',
];

const FICTIONAL_TEAMS = ['Cloud9', 'Apex Legion', 'Vanguard Five', 'Ironclad', 'Northwind Academy', 'Ironvale Esports', 'Tidewater Esports'];
const FICTIONAL_HANDLES = [
  'C9 Top', 'C9 Jungle', 'C9 Mid', 'C9 Bot', 'C9 Support',
  'Bastion', 'Wraithe', 'Solace', 'Kairo', 'Halberd', 'Ironclad', 'Mosswood', 'Quill', 'Sable', 'Anvil',
  'Rivet', 'Harrow', 'Cinder', 'Quarrel', 'Gantry', 'Ridgeline', 'Thicket', 'Ember', 'Volley', 'Lantern',
  'Crag', 'Fenwick', 'Lumen', 'Quiver', 'Bastille', 'Brine', 'Skua', 'Marrow', 'Kelpie', 'Fathom',
];

describe('GRID license: nothing from the data in this repository', () => {
  it('holds no GRID file that is tracked, or would be by `git add .`', () => {
    const listed = git('ls-files', '--cached', '--others', '--exclude-standard');
    const files = listed === null ? walk('.').filter((f) => !/^\.\/(node_modules|\.git|\.cache|dist)\//.test(f)) : listed.split('\n').filter(Boolean);
    expect(files.length).toBeGreaterThan(50);
    expect(files.filter((f) => DATA_FILE.test(f))).toEqual([]);
  });

  it('has no data file in src/, public/, scripts/ or either build output', () => {
    const files = [...BUILT, ...['src', 'public', 'scripts', 'docs_dev'].flatMap(walk)];
    expect(files.filter((f) => DATA_FILE.test(f) || /\.csv$/i.test(f))).toEqual([]);
  });

  it('ignores every kind of GRID artifact, the export folder included', () => {
    const rules = read('.gitignore').split(/\r?\n/);
    for (const rule of ['.cache/', 'stl-hackathon-2026-grid-starter/', '*.zst', '*.jsonl', '*.parquet', '*.sqlite', '*.duckdb', '*-grid-scouting.json']) {
      expect(rules, rule).toContain(rule);
    }
    const samples = ['.cache/team-grid-scouting.json', 'events_1_grid.jsonl.zst', 'team-grid-scouting.json', 'stl-hackathon-2026-grid-starter/meta/games.csv', 'x.sqlite'];
    const ignored = git('check-ignore', '--no-index', ...samples);
    if (ignored !== null) expect(ignored.split('\n').filter(Boolean)).toEqual(samples);
  });

  it('ships no GRID identifiers or export files in the MCP bundle or built site', () => {
    for (const file of BUILT.filter((f) => /\.(m?js|css|html)$/.test(f))) {
      const text = read(file);
      // Champion and game ids in GRID tables are UUIDs; the app has none of its own.
      expect(text, file).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      expect(text, file).not.toContain('Licensed GRID data exported');
    }
  });

  it('limits the Proof snapshot to corpus totals, rates, intervals, lifts and survival tiers', () => {
    const rate = expect.any(Number);
    const total = expect.any(Number);
    const withInterval = { rate, ci: [rate, rate] };
    const tier = (label: string, left: string) => ({ label, left, ...withInterval, n: total });
    expect(BACKTEST_PROOF).toEqual({
      corpus: { series: total, games: total, scoredPicks: total, scoredTeamSeries: total },
      pickAccuracy: { eb: withInterval, meta: withInterval, history: withInterval, chance: { rate }, historyLift: rate },
      fearless: { blind: rate, aware: rate, lift: rate },
      survival: [tier('SAFE', '4–5'), tier('WATCH', '3'), tier('PINCH RISK', '2'), tier('CRITICAL', '0–1')],
    });
  });
});

describe('GRID license: only fictional teams and players in the app and the built site', () => {
  it('names every preset and sample team and player from the fictional list', () => {
    const profiles = [
      ...PRESETS.flatMap((p) => {
        const s = p.build();
        return [s.home, s.away];
      }),
      ...[SAMPLE_PRO_CSV, SAMPLE_GRID_JSON].map((t) => importMatchData(t).profile),
    ];
    const teams = new Set([...profiles.map((p) => p.name), ...parseProCsv(SAMPLE_PRO_CSV).games.map((g) => g.opponent)]);
    const handles = new Set(profiles.flatMap((p) => p.roster.map((x) => x.handle)));
    expect([...teams].filter((t) => !FICTIONAL_TEAMS.includes(t))).toEqual([]);
    expect([...handles].filter((h) => !FICTIONAL_HANDLES.includes(h))).toEqual([]);
  });

  it('names no professional organisation in the app data, MCP bundle or built site', () => {
    expect(SHIPPED.length).toBeGreaterThan(4);
    for (const file of SHIPPED) {
      const text = read(file);
      const seen = new Set(values(text).map((v) => (v === 'T1' ? v : v.toLowerCase())));
      for (const team of PRO_TEAMS) {
        expect(seen.has(team === 'T1' ? team : team.toLowerCase()), `${team} in ${file}`).toBe(false);
        // Multi-word names are distinctive enough to search for anywhere in the file.
        if (/[ .]/.test(team)) {
          const inline = new RegExp(`(^|[^\\p{L}\\p{N}])${team.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu');
          expect(inline.test(text), `${team} in ${file}`).toBe(false);
        }
      }
    }
  });
});

// ── Against the real names, when a local clone is available ──────────────────

const dataDir = (() => {
  try {
    return resolveDataDir();
  } catch {
    return null;
  }
})();

/**
 * Real handles and team names that are also ordinary words or identifiers in the
 * bundle: a champion, a CSS value, the `MIX` damage type, a minified `t1`, and
 * Cloud9 itself (the demo's home team, with role labels for players).
 */
const WORDS = ['clear', 'none', 'hidden', 'on', 'chips', 'route', 'mix', 't1', 'cloud9', ...CHAMPIONS.flatMap((c) => [c.id, c.name.toLowerCase()])];

describe.skipIf(!dataDir)('GRID license: no real name from the local corpus (set STL_DATA_DIR)', () => {
  it('has no real player handle or team name in the app data, MCP bundle or built site', () => {
    const table = (name: string) => parseCsv(readFileSync(join(dataDir!, 'meta', `${name}.csv`), 'utf8'));
    const real = new Set(
      [...table('players'), ...table('teams')].flatMap((r) => [r.name, ...r.other_names.split(';')]).map((n) => n.trim().toLowerCase()).filter(Boolean),
    );
    expect(real.size).toBeGreaterThan(1000);
    // Every fictional name is checked too: a real player must not share one.
    expect([...FICTIONAL_HANDLES, ...FICTIONAL_TEAMS].filter((n) => n !== 'Cloud9' && real.has(n.toLowerCase()))).toEqual([]);
    for (const file of SHIPPED) {
      const hits = values(read(file)).map((v) => v.toLowerCase()).filter((v) => real.has(v) && !WORDS.includes(v));
      expect([...new Set(hits)], file).toEqual([]);
    }
  });
});
