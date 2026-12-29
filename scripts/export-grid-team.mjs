#!/usr/bin/env node
/**
 * Export one real team's GRID LoL history for DRAFTBOOK's Import Match Log.
 *
 *   STL_DATA_DIR=/path/to/stl-hackathon-2026-grid-starter npm run grid:export -- --team "Cloud9 Kia"
 *
 * Writes `.cache/<team>-grid-scouting.json`, which is gitignored. The file holds
 * licensed data: load it on your own machine and do not share it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { buildTeamExport, cachePath } from './lib/export.mjs';
import { DataError, REPO_ROOT, ROLES, findTeam, loadCorpus } from './lib/grid-lol.mjs';

const HELP = `Usage: npm run grid:export -- --team <name> [--last <n>] [--since <date>] [--all-players]

  --team <name>   Team name as GRID records it, e.g. "Cloud9 Kia" (required)
  --last <n>      Most recent series to include (default 12, 0 = all)
  --since <date>  Only series from this day on, e.g. 2026-04-01
  --all-players   Keep former players' picks (default: the latest line-up only)

STL_DATA_DIR points at the data (default ../stl-hackathon-2026-grid-starter).`;

try {
  const { values } = parseArgs({
    options: { team: { type: 'string' }, last: { type: 'string', default: '12' }, since: { type: 'string' }, 'all-players': { type: 'boolean', default: false }, help: { type: 'boolean', default: false } },
  });
  if (values.help || !values.team) {
    console.log(HELP);
    process.exit(values.help ? 0 : 1);
  }
  const last = Number(values.last);
  if (!Number.isInteger(last) || last < 0) throw new DataError(`--last needs a whole number, got "${values.last}"`);
  const corpus = loadCorpus();
  const team = findTeam(corpus, values.team);
  const out = cachePath(team);
  const { json, summary: s } = buildTeamExport(corpus, team, { last, since: values.since ?? null, allPlayers: values['all-players'] });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(json, null, 1)}\n`, { mode: 0o600 });

  const outsidePicks = s.outside.reduce((n, [, k]) => n + k, 0);
  console.log(`${s.team}: ${s.series} series, ${s.games} games (${s.from} → ${s.to}), ${s.picks} picks`);
  console.log(`  by role  ${ROLES.map((r) => `${r} ${s.perRole[r]}`).join(' · ')}`);
  if (s.skipped) console.log(`  skipped  ${s.skipped} game(s) without a complete 5v5 draft`);
  if (outsidePicks) {
    const list = s.outside.slice(0, 8).map(([c, n]) => `${c} ×${n}`).join(', ');
    console.log(`  note     ${outsidePicks} picks are champions outside DRAFTBOOK's 71 and the importer skips them: ${list}${s.outside.length > 8 ? ', …' : ''}`);
  }
  console.log(`\nWrote ${path.relative(REPO_ROOT, out)} (gitignored; licensed data, do not share).`);
  console.log('Next: npm run dev → Scout tab → Import Match Log → Open log file → Load as opponent scouting profile.');
} catch (e) {
  console.error(e instanceof DataError || e?.code?.startsWith('ERR_PARSE_ARGS') ? e.message : e);
  process.exit(1);
}
