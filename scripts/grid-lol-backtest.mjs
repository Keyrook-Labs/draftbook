#!/usr/bin/env node
/**
 * Walk-forward backtest on the Cloud9 x JetBrains GRID LoL corpus.
 *
 *   STL_DATA_DIR=/path/to/stl-hackathon-2026-grid-starter npm run grid:backtest
 *   npm run grid:backtest -- --team "Cloud9 Kia" --valid-only --json
 *
 * Reads the metadata tables only and prints aggregate numbers. Nothing is
 * written to disk.
 */
import { parseArgs } from 'node:util';
import { runBacktest, teamReport } from './lib/backtest.mjs';
import { DataError, ROLES, findTeam, loadCorpus } from './lib/grid-lol.mjs';

const HELP = `Usage: npm run grid:backtest -- [--team <name>] [--valid-only] [--json]

  --team <name>  Team for the aggregate Fearless section (default "Cloud9 Kia")
  --valid-only   Leave out series GRID marks valid:false
  --json         Print the aggregate results as JSON

STL_DATA_DIR points at the data (default ../stl-hackathon-2026-grid-starter).`;

const pct = (x, d = 1) => `${(100 * x).toFixed(d)}%`;
const ci = (r) => `[${(100 * r.ci[0]).toFixed(1)}, ${(100 * r.ci[1]).toFixed(1)}]`;
const pts = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(100 * x).toFixed(1)}`;
const num = (n) => n.toLocaleString('en-US');

const NAMES = {
  eb: 'EB: team history + league patch meta',
  history: 'Team history only',
  meta: 'League patch meta only',
  chance: 'Chance (random from the role’s pool)',
};

function printReport(corpus, r, team) {
  const s = corpus.stats;
  const out = [];
  out.push('DRAFTBOOK · GRID LoL walk-forward backtest (aggregate results only)');
  out.push('');
  out.push(`Corpus    ${num(s.series)} series · ${num(s.games)} games (${num(s.completeGames)} complete 5v5 drafts) · ${s.teams} teams · ${s.first} → ${s.last}`);
  out.push(`          ${s.longBo5} Bo5 series went 4–5 games · ${s.fearlessBreaks} of ${num(s.multiGame)} multi-game series repeat a champion (Hard Fearless)`);
  out.push(
    r.options.validOnly
      ? `          --valid-only: the ${s.invalidSeries} series GRID marks valid:false are left out`
      : `          ${s.invalidSeries} series are GRID-flagged valid:false: drafts scored, results left out of win rates`,
  );
  out.push(`Scored    ${num(r.evaluated.picks)} picks in ${num(r.evaluated.teamSeries)} team-series (${r.evaluated.series} series), each team with ≥${r.options.minPriorSeries} earlier series`);
  out.push(`          history half-life ${r.options.halfLifeDays} days · prior strength α=${r.alpha}, re-chosen before every series from earlier ones only`);
  out.push('');
  out.push('Next-series comfort picks (champions already locked in the series removed)');
  out.push(`  ${'Model'.padEnd(38)}Hit@3  95% CI          Hit@5  95% CI          G3–G5 Hit@5`);
  for (const m of ['eb', 'history', 'meta', 'chance']) {
    const o = r.overall[m];
    const late = r.stages['G3–G5'][m].hit5;
    const cell = (v) => `${pct(v.rate).padEnd(7)}${(v.ci ? ci(v) : '—').padEnd(16)}`;
    out.push(`  ${NAMES[m].padEnd(38)}${cell(o.hit3)}${cell(o.hit5)}${pct(late.rate)}`);
  }
  const l = r.lifts;
  out.push(`  EB lift at Hit@5, paired bootstrap over series: ${pts(l.history.diff)} pts vs history [${pts(l.history.lo)}, ${pts(l.history.hi)}] · ${pts(l.meta.diff)} pts vs meta [${pts(l.meta.lo)}, ${pts(l.meta.hi)}]`);
  out.push(`  Tracking Fearless locks from Game 2 on: EB Hit@5 ${pct(r.tracking.eb.pre.rate)} without → ${pct(r.tracking.eb.live.rate)} with`);
  const e = r.established;
  out.push(`  Players with ≥10 earlier games only (${num(e.eb.hit5.n)} picks): EB ${pct(e.eb.hit5.rate)} · history ${pct(e.history.hit5.rate)} · meta ${pct(e.meta.hit5.rate)}`);
  out.push(`  G4–G5 only (${num(r.stages['G4–G5'].eb.hit5.n)} picks): EB ${pct(r.stages['G4–G5'].eb.hit5.rate)} · history ${pct(r.stages['G4–G5'].history.hit5.rate)} · meta ${pct(r.stages['G4–G5'].meta.hit5.rate)} · chance ${pct(r.stages['G4–G5'].chance.hit5.rate)}`);
  out.push('');
  out.push('Fearless pinch-ban exposure, Game 2 on: picks outside the player’s pre-series top 5');
  for (const e of r.exposure) {
    const left = e.min === e.max ? `${e.min} left` : `${e.min}–${e.max} left`;
    out.push(`  ${`${e.label} (${left})`.padEnd(24)}${pct(e.rate).padEnd(7)}${ci(e).padEnd(16)}n=${num(e.n)}`);
  }
  if (team) {
    const t = team;
    out.push('');
    out.push(`${t.team} · aggregate Fearless record`);
    out.push(`  Series ${t.series.wins}–${t.series.losses} · games ${t.games.hits}–${t.games.n - t.games.hits} (${pct(t.games.rate)} ${ci(t.games)})`);
    out.push(`  Blue side ${t.blue.hits}/${t.blue.n} ${pct(t.blue.rate)} ${ci(t.blue)} · Red side ${t.red.hits}/${t.red.n} ${pct(t.red.rate)} ${ci(t.red)}`);
    out.push(`  Games 1–2 ${t.early.hits}/${t.early.n} ${pct(t.early.rate)} · Games 3–5 ${t.late.hits}/${t.late.n} ${pct(t.late.rate)}`);
    const f = t.formats;
    out.push(`  Pool breadth: Bo3 ${f.Bo3.series} series, ${f.Bo3.championsPerSeries.toFixed(1)} champions per series (${f.Bo3.distinct} distinct) · Bo5 ${f.Bo5.series} series, ${f.Bo5.championsPerSeries.toFixed(1)} per series (${f.Bo5.distinct} distinct)`);
    out.push(`  Effective pool per role, 2^H (distinct): ${ROLES.map((role) => `${role} ${t.roles[role].effective.toFixed(1)} (${t.roles[role].distinct})`).join(' · ')}`);
    out.push('  Attrition by game: top-5 comfort already locked · picks off that top 5');
    for (const a of t.attrition.filter((x) => x.picks)) out.push(`    G${a.game}  ${a.burned.toFixed(1)} locked · ${pct(a.offList.rate, 0)} off-list ${ci(a.offList)}  n=${a.picks}`);
    out.push(`  Predicting their next series: EB Hit@5 ${pct(t.scored.eb.hit5.rate)} [${(100 * t.scored.eb.hit5.ci[0]).toFixed(1)}, ${(100 * t.scored.eb.hit5.ci[1]).toFixed(1)}] on ${num(t.scored.eb.hit5.n)} picks`);
  }
  return out.join('\n');
}

try {
  const { values } = parseArgs({
    options: { team: { type: 'string', default: 'Cloud9 Kia' }, 'valid-only': { type: 'boolean', default: false }, json: { type: 'boolean', default: false }, help: { type: 'boolean', default: false } },
  });
  if (values.help) {
    console.log(HELP);
    process.exit(0);
  }
  const corpus = loadCorpus();
  const result = runBacktest(corpus, { validOnly: values['valid-only'] });
  const team = teamReport(corpus, result, findTeam(corpus, values.team));
  if (values.json) {
    const { trials: _trials, predictions: _predictions, ...aggregate } = result;
    console.log(JSON.stringify({ corpus: corpus.stats, ...aggregate, team }, null, 2));
  } else console.log(printReport(corpus, result, team));
} catch (e) {
  console.error(e instanceof DataError || e?.code?.startsWith('ERR_PARSE_ARGS') ? e.message : e);
  process.exit(1);
}
