/**
 * One team's GRID LoL history as GRID-style series JSON, the shape DRAFTBOOK's
 * Import Match Log reads. The output holds licensed data: it goes to the
 * gitignored `.cache/` and nowhere else.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DataError, REPO_ROOT, ROLES } from './grid-lol.mjs';

const ROLE_WORDS = { TOP: 'top', JGL: 'jungle', MID: 'mid', BOT: 'bot', SUP: 'support' };
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Champions DRAFTBOOK models, read from src/data/champions.ts so the two cannot drift. */
export function draftbookChampions(root = REPO_ROOT) {
  const src = fs.readFileSync(path.join(root, 'src', 'data', 'champions.ts'), 'utf8');
  // A champion row is `['id', 'Name', [roles], …`; the synergy and counter pairs have no role array.
  return [...src.matchAll(/^\s*\['([a-z0-9]+)', (?:"([^"]+)"|'([^']+)'), \[/gm)].map((m) => ({ id: m[1], name: m[2] ?? m[3] }));
}

export function teamTag(name) {
  const words = name.split(/\s+/).filter((w) => !/^(esports|gaming|team)$/i.test(w));
  const list = words.length ? words : [name];
  if (list.length === 1) return norm(list[0]).slice(0, 3).toUpperCase();
  return list
    .map((w) => (/^cloud9$/i.test(w) ? 'C9' : w.length <= 2 ? w : w[0]))
    .join('')
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 5)
    .toUpperCase();
}

export const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'team';

/**
 * The team's last `last` series (0 = all), oldest first. By default only the
 * picks of players who played its most recent series, so a role pool never
 * mixes a former player's champions into the current one's.
 */
export function buildTeamExport(corpus, team, { last = 12, since = null, allPlayers = false } = {}) {
  let series = corpus.series.filter((s) => s.teams.includes(team.id) && s.games.some((g) => g.complete));
  if (since) {
    const from = Date.parse(since);
    if (!Number.isFinite(from)) throw new DataError(`--since needs a date like 2026-01-31, got "${since}"`);
    series = series.filter((s) => s.start >= from);
  }
  if (last > 0) series = series.slice(-last);
  if (!series.length) throw new DataError(`No complete ${team.name} games in that range`);

  const latest = series[series.length - 1].games.filter((g) => g.complete).flatMap((g) => g.lineups[team.id]);
  const roster = new Set(latest.map((p) => p.playerId));
  const games = [];
  const skipped = series.flatMap((s) => s.games).filter((g) => !g.complete).length;
  const outside = new Map();
  const perRole = Object.fromEntries(ROLES.map((r) => [r, 0]));
  const modelled = new Set(draftbookChampions().flatMap((c) => [norm(c.id), norm(c.name)]));
  let picks = 0;

  for (const s of series) {
    for (const g of s.games) {
      if (!g.complete) continue;
      const mine = g.lineups[team.id].filter((p) => allPlayers || roster.has(p.playerId));
      if (!mine.length) continue;
      const opponent = s.teams.find((t) => t !== team.id);
      const side = g.blue === team.id ? 'blue' : 'red';
      for (const p of mine) {
        picks++;
        perRole[p.role]++;
        if (!modelled.has(norm(p.champ))) outside.set(p.champ, (outside.get(p.champ) ?? 0) + 1);
      }
      games.push({
        id: `${s.id}-G${g.n}`,
        sequenceNumber: games.length + 1,
        patch: g.patch,
        startedAt: new Date(g.start).toISOString(),
        teams: [
          {
            id: team.id,
            name: team.name,
            code: teamTag(team.name),
            side,
            ...(g.valid && g.winner ? { won: g.winner === team.id } : {}),
            players: [...mine]
              .sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role))
              .map((p) => ({ name: p.name, role: ROLE_WORDS[p.role], character: { name: p.champ } })),
          },
          { id: opponent, name: corpus.teams.get(opponent)?.name ?? 'Unknown', side: side === 'blue' ? 'red' : 'blue' },
        ],
      });
    }
  }

  const json = {
    note: 'Licensed GRID data exported for Sky’s The Limit 2026 coach prep. Keep it local: do not commit, upload or share it.',
    scoutTeam: team.name,
    // One whole Fearless series is tiered by pick order; several are tiered by games played.
    fearless: series.length === 1 && games.length > 1,
    games,
  };
  const summary = {
    team: team.name,
    series: series.length,
    games: games.length,
    skipped,
    from: games[0]?.startedAt.slice(0, 10),
    to: games[games.length - 1]?.startedAt.slice(0, 10),
    picks,
    perRole,
    outside: [...outside].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
  };
  return { json, summary };
}

/** Where an export goes. Refuses unless `.cache/` is ignored by git. */
export function cachePath(team, root = REPO_ROOT) {
  const ignored = fs.existsSync(path.join(root, '.gitignore')) && /^\.cache\/?$/m.test(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'));
  if (!ignored) throw new DataError('Refusing to write licensed data: add ".cache/" to .gitignore first');
  return path.join(root, '.cache', `${slug(team.name)}-grid-scouting.json`);
}
