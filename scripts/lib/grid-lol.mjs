/**
 * Loader for the metadata tables of cloud9esports/stl-hackathon-2026-grid-starter.
 *
 * Reads `$STL_DATA_DIR/meta/{games,rosters,teams,characters}.csv` into memory and
 * never writes anything. The data is licensed (see its LICENSE.md): never commit
 * it, or any file that contains it. Zero dependencies.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEFAULT_DATA_DIR = '../stl-hackathon-2026-grid-starter';
export const TABLES = ['games', 'rosters', 'teams', 'characters'];

export class DataError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DataError';
  }
}

// ── Reading ─────────────────────────────────────────────────────────────────

/** RFC 4180 CSV to objects keyed by the header row. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const [header = [], ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((key, i) => [key, r[i] ?? ''])));
}

/** `STL_DATA_DIR`, or the starter repo cloned next to this one. */
export function resolveDataDir(env = process.env, root = REPO_ROOT) {
  const dir = path.resolve(root, env.STL_DATA_DIR || DEFAULT_DATA_DIR);
  const missing = TABLES.filter((t) => !fs.existsSync(path.join(dir, 'meta', `${t}.csv`)));
  if (missing.length) {
    throw new DataError(
      `No GRID metadata in ${dir} (missing meta/${missing.join('.csv, meta/')}.csv).\n` +
        'Clone https://github.com/cloud9esports/stl-hackathon-2026-grid-starter next to this repository,\n' +
        'or point STL_DATA_DIR at your copy. Never copy the data into this repository.',
    );
  }
  return dir;
}

/** The LoL rows of the four metadata tables. */
export function readMeta(dir) {
  return Object.fromEntries(
    TABLES.map((t) => [t, parseCsv(fs.readFileSync(path.join(dir, 'meta', `${t}.csv`), 'utf8')).filter((r) => r.title === 'lol')]),
  );
}

// ── Champion positions ──────────────────────────────────────────────────────

export const ROLES = ['TOP', 'JGL', 'MID', 'BOT', 'SUP'];

/**
 * Usual positions per champion, primary first (T top, J jungle, M mid, B bot,
 * S support). The metadata has no role column, so this table and each player's
 * own history decide who played where. Public game knowledge, not GRID data.
 */
const POSITIONS = `
Aatrox:T Ahri:M Akali:MT Alistar:S Ambessa:T Amumu:JS Anivia:M Annie:MS Aphelios:B Ashe:BS
Aurelion_Sol:M Aurora:MT Azir:M Bard:S Blitzcrank:S Brand:SJM Braum:S Caitlyn:B Camille:TS
Cassiopeia:MT Cho'Gath:TM Corki:MB Darius:T Diana:JM Dr._Mundo:TJ Draven:B Ekko:JM Elise:JS
Ezreal:B Fiddlesticks:JS Fiora:T Galio:MS Gangplank:TM Garen:T Gnar:T Gragas:JTMS Gwen:TJ
Hecarim:J Hwei:MS Irelia:TM Ivern:JS Janna:S Jarvan_IV:J Jax:TJ Jayce:TM Jhin:B Jinx:B
K'Sante:T Kai'Sa:B Kalista:B Karma:SMT Karthus:JM Kassadin:M Kennen:T Kha'Zix:J Kindred:J
Kled:T Kog'Maw:BM LeBlanc:M Lee_Sin:J Leona:S Lillia:JT Lissandra:M Locke:JM Lucian:BM
Lulu:SM Lux:SM Malphite:TSMJ Malzahar:M Maokai:SJT Mel:MS Milio:S Miss_Fortune:B
Mordekaiser:TJ Morgana:SMJ Naafiri:MJ Nami:S Nasus:T Nautilus:S Neeko:MS Nidalee:J Nilah:B
Nocturne:J Olaf:JT Orianna:M Ornn:T Pantheon:STMJ Poppy:JTS Pyke:S Qiyana:JM Quinn:T
Rakan:S Rammus:J Rek'Sai:JT Rell:SJ Renata_Glasc:S Renekton:T Riven:T Rumble:TJM Ryze:MT
Sejuani:J Senna:SB Seraphine:SMB Sett:TSJ Shen:TS Shyvana:J Singed:T Sion:T Sivir:B
Skarner:JT Smolder:BM Sona:S Soraka:S Swain:SMB Sylas:MJ Syndra:M Tahm_Kench:ST Taliyah:MJ
Talon:MJ Taric:S Thresh:S Tristana:BM Trundle:JT Tryndamere:T Twisted_Fate:M Twitch:BS
Udyr:JT Urgot:T Varus:B Vayne:BT Veigar:MBS Vex:M Vi:J Viego:JM Viktor:M Vladimir:MT
Volibear:TJ Warwick:JT Wukong:JT Xayah:B Xerath:MS Xin_Zhao:J Yasuo:MBT Yone:MT Yorick:TJ
Yunara:B Yuumi:S Zaahen:TJ Zac:J Zed:MJ Zeri:B Ziggs:BM Zilean:SM Zoe:M Zyra:SJ
`;

const LETTER = { T: 'TOP', J: 'JGL', M: 'MID', B: 'BOT', S: 'SUP' };

/** name → positions, primary first. */
export const CHAMPION_ROLES = new Map(
  POSITIONS.trim()
    .split(/\s+/)
    .map((entry) => {
      const [name, letters] = entry.split(':');
      return [name.replaceAll('_', ' '), [...letters].map((l) => LETTER[l])];
    }),
);

function championAffinity(champ, role) {
  const roles = CHAMPION_ROLES.get(champ);
  if (!roles) return 0.2;
  const i = roles.indexOf(role);
  return i < 0 ? 0.02 : i === 0 ? 1 : 0.5;
}

const PERMUTATIONS = (function permute(items) {
  if (items.length === 0) return [[]];
  return items.flatMap((x, i) => permute(items.filter((_, k) => k !== i)).map((rest) => [x, ...rest]));
})([0, 1, 2, 3, 4]);

/**
 * The five roles of one team in one game: the assignment that best fits each
 * champion's usual position and each player's earlier roles. `history` maps a
 * player id to per-role counts from earlier games only.
 */
export function assignRoles(lineup, history = new Map()) {
  const score = lineup.map(({ playerId, champ }) => {
    const seen = history.get(playerId) ?? [0, 0, 0, 0, 0];
    const total = seen.reduce((a, b) => a + b, 0);
    return ROLES.map((role, r) => Math.log(championAffinity(champ, role)) + 2 * Math.log((seen[r] + 0.25) / (total + 1.25)));
  });
  let best = PERMUTATIONS[0];
  let bestScore = -Infinity;
  for (const perm of PERMUTATIONS) {
    const s = perm.reduce((sum, r, i) => sum + score[i][r], 0);
    if (s > bestScore + 1e-12) {
      best = perm;
      bestScore = s;
    }
  }
  return best.map((r) => ROLES[r]);
}

// ── Corpus ──────────────────────────────────────────────────────────────────

/** A team's home league, from the events teams.csv lists for it. */
export function regionOf(events) {
  const votes = { LCK: 0, EMEA: 0, NA: 0, BR: 0 };
  for (const e of String(events).split(';').map((x) => x.trim())) {
    if (e.startsWith('LCK')) votes.LCK++;
    else if (e.startsWith('LEC')) votes.EMEA++;
    else if (e.startsWith('LCS') || e.startsWith('LTA North')) votes.NA++;
    else if (e.startsWith('LTA South')) votes.BR++;
  }
  const [region, n] = Object.entries(votes).reduce((a, b) => (b[1] > a[1] ? b : a));
  return n ? region : 'OTHER';
}

/** Numeric patch order: 15.2 sorts before 15.10. */
export function comparePatch(a, b) {
  const [a1, a2] = a.split('.').map(Number);
  const [b1, b2] = b.split('.').map(Number);
  return a1 - b1 || a2 - b2;
}

const completeDraft = (lineups, teams) => {
  if (!teams.every((t) => lineups[t]?.length === 5)) return false;
  return new Set(teams.flatMap((t) => lineups[t].map((p) => p.champ))).size === 10;
};

function formatOf(games) {
  const wins = new Map();
  for (const g of games) if (g.winner) wins.set(g.winner, (wins.get(g.winner) ?? 0) + 1);
  const most = Math.max(0, ...wins.values());
  if (most >= 3) return 'Bo5';
  return most <= 1 && games.length === 1 ? 'Bo1' : 'Bo3';
}

/**
 * Series in start order, each with its games and line-ups. Roles are assigned
 * walking games in time order, so a role never depends on a later game.
 */
export function buildCorpus({ games, rosters, teams }) {
  const rosterKey = (seriesId, gameId, session) => `${seriesId}|${gameId}|${session}`;
  const rows = new Map();
  for (const r of rosters) {
    if (r.participation_status !== 'active' || !r.character_name) continue;
    const key = rosterKey(r.series_id, r.game_id, r.session);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(r);
  }

  const teamMap = new Map(
    teams.map((t) => [
      t.team_id,
      { id: t.team_id, name: t.name, otherNames: t.other_names.split(';').map((x) => x.trim()).filter(Boolean), region: regionOf(t.events) },
    ]),
  );

  // Three feeds hold two sessions; keep the one with the most complete drafts.
  const bySession = new Map();
  for (const g of games) {
    const lineups = {};
    for (const r of rows.get(rosterKey(g.series_id, g.game_id, g.session)) ?? []) {
      (lineups[r.team_id] ??= []).push({ playerId: r.player_id, name: r.player_name, champ: r.character_name });
    }
    const teamIds = [g.team1_id, g.team2_id];
    const game = {
      id: g.game_id,
      seriesId: g.series_id,
      n: Number(g.game_number),
      patch: g.patch,
      start: Date.parse(g.started_at) || null,
      valid: g.session_valid === 'True',
      winner: g.winner_team_id || null,
      blue: g.team1_side === 'blue' ? g.team1_id : g.team2_id,
      red: g.team1_side === 'blue' ? g.team2_id : g.team1_id,
      lineups,
      complete: completeDraft(lineups, teamIds),
    };
    const sessions = bySession.get(g.series_id) ?? new Map();
    bySession.set(g.series_id, sessions);
    if (!sessions.has(g.session)) sessions.set(g.session, []);
    sessions.get(g.session).push(game);
  }

  const series = [...bySession].map(([id, sessions]) => {
    const rank = (list) => list.filter((g) => g.complete).length;
    const [, list] = [...sessions].sort((a, b) => rank(b[1]) - rank(a[1]) || Number(a[0]) - Number(b[0]))[0];
    list.sort((a, b) => a.n - b.n);
    const start = Math.min(...list.map((g) => g.start ?? Infinity));
    for (const g of list) g.start ??= start;
    const first = list.find((g) => g.patch) ?? list[0];
    return {
      id,
      start,
      patch: first.patch,
      teams: [first.blue, first.red],
      format: formatOf(list),
      valid: list.every((g) => g.valid),
      games: list,
    };
  });
  series.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));

  const roleHistory = new Map();
  const ordered = series.flatMap((s) => s.games).sort((a, b) => a.start - b.start || a.seriesId.localeCompare(b.seriesId) || a.n - b.n);
  for (const g of ordered) {
    if (!g.complete) continue;
    for (const team of [g.blue, g.red]) {
      const roles = assignRoles(g.lineups[team], roleHistory);
      g.lineups[team].forEach((p, i) => {
        p.role = roles[i];
        const seen = roleHistory.get(p.playerId) ?? [0, 0, 0, 0, 0];
        seen[ROLES.indexOf(roles[i])]++;
        roleHistory.set(p.playerId, seen);
      });
    }
  }

  const all = series.flatMap((s) => s.games);
  return {
    series,
    teams: teamMap,
    stats: {
      series: series.length,
      games: all.length,
      completeGames: all.filter((g) => g.complete).length,
      teams: new Set(series.flatMap((s) => s.teams)).size,
      longBo5: series.filter((s) => s.format === 'Bo5' && s.games.length >= 4).length,
      invalidSeries: series.filter((s) => !s.valid).length,
      multiGame: series.filter((s) => s.games.length > 1).length,
      fearlessBreaks: series.filter((s) => {
        const picks = s.games.filter((g) => g.complete).flatMap((g) => [g.blue, g.red].flatMap((t) => g.lineups[t].map((p) => p.champ)));
        return new Set(picks).size !== picks.length;
      }).length,
      first: series.length ? new Date(series[0].start).toISOString().slice(0, 10) : null,
      last: series.length ? new Date(series[series.length - 1].start).toISOString().slice(0, 10) : null,
    },
  };
}

export function loadCorpus(env = process.env) {
  return buildCorpus(readMeta(resolveDataDir(env)));
}

/** A team by id, current name, earlier name or unique part of a name. */
export function findTeam(corpus, query) {
  const q = String(query).trim().toLowerCase();
  const teams = [...corpus.teams.values()];
  const names = (t) => [t.name, ...t.otherNames].map((n) => n.toLowerCase());
  const exact = teams.filter((t) => t.id === q || names(t).includes(q));
  const found = exact.length ? exact : teams.filter((t) => q.length >= 2 && names(t).some((n) => n.includes(q)));
  if (found.length === 1) return found[0];
  if (!found.length) throw new DataError(`No LoL team matches "${query}"`);
  throw new DataError(`"${query}" matches ${found.length} teams: ${found.map((t) => t.name).sort().join(', ')}`);
}
