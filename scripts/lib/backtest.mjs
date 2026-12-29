/**
 * Chronological walk-forward backtest of DRAFTBOOK's comfort-pick idea on the
 * GRID LoL corpus. Every prediction for a series uses only games that started
 * before it, so nothing later can leak into it. Pure: corpus in, numbers out.
 * Method and published results: docs_dev/METHODOLOGY.md §21.
 */
import { CHAMPION_ROLES, ROLES, comparePatch } from './grid-lol.mjs';
import { pairedBootstrap, wilson } from './stats.mjs';

export const DEFAULTS = {
  /** A team is scored once it has this many earlier series. */
  minPriorSeries: 2,
  /** Team history weight halves every this many days. */
  halfLifeDays: 60,
  /** Prior strengths tried; the best on all earlier series is used. */
  alphaGrid: [0.5, 1, 2, 4, 8, 16, 32, 64],
  defaultAlpha: 4,
  /** Team-games a patch window needs before it is trusted. */
  minWindow: 20,
  /** Drop series GRID marks `valid: false`. */
  validOnly: false,
  /** Keep each prediction, for tests. */
  keepPredictions: false,
};

export const MODELS = ['eb', 'history', 'meta'];
const KS = [3, 5];
const DAY = 86_400_000;

/** Pool survival statuses (SAFE 4+, WATCH 3, PINCH RISK 2, CRITICAL 0–1) over a top-5 list. */
export const EXPOSURE = [
  { label: 'SAFE', min: 4, max: 5 },
  { label: 'WATCH', min: 3, max: 3 },
  { label: 'PINCH RISK', min: 2, max: 2 },
  { label: 'CRITICAL', min: 0, max: 1 },
];

const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ── League patch meta ───────────────────────────────────────────────────────

function metaStore() {
  const patches = new Map(); // patch → region → { teamGames, roles }
  const everything = new Map(); // region → same
  const bucket = (map, region) => {
    if (!map.has(region)) map.set(region, { teamGames: 0, roles: new Map(ROLES.map((r) => [r, new Map()])) });
    return map.get(region);
  };
  return {
    add(patch, region, lineup) {
      if (!patches.has(patch)) patches.set(patch, new Map());
      for (const b of [bucket(patches.get(patch), region), bucket(patches.get(patch), 'ALL'), bucket(everything, 'ALL')]) {
        b.teamGames++;
        for (const p of lineup) {
          const counts = b.roles.get(p.role);
          counts.set(p.champ, (counts.get(p.champ) ?? 0) + 1);
        }
      }
    },
    /** This patch and the one before, for one league; all leagues, then all time, if thin. */
    window(patch, previous, region, minWindow) {
      for (const r of [region, 'ALL']) {
        const found = [patch, previous].map((p) => patches.get(p)?.get(r)).filter(Boolean);
        if (found.reduce((n, b) => n + b.teamGames, 0) >= minWindow) return found;
      }
      return [everything.get('ALL')].filter(Boolean);
    },
  };
}

function roleCounts(window, role) {
  const counts = new Map();
  let total = 0;
  for (const b of window) {
    for (const [champ, n] of b.roles.get(role)) {
      counts.set(champ, (counts.get(champ) ?? 0) + n);
      total += n;
    }
  }
  return { counts, total };
}

// ── Predictions ─────────────────────────────────────────────────────────────

/** Ranked champion lists for one player, from data older than the series. */
function predict({ history, meta, listed, universe, at, alpha, halfLifeDays }) {
  const weight = new Map();
  const last = new Map();
  let H = 0;
  for (const h of history) {
    const w = 0.5 ** ((at - h.start) / (halfLifeDays * DAY));
    weight.set(h.champ, (weight.get(h.champ) ?? 0) + w);
    last.set(h.champ, Math.max(last.get(h.champ) ?? 0, h.start));
    H += w;
  }
  const pseudo = (c) => (listed.has(c) ? 0.5 : 0.02);
  let mass = meta.total;
  for (const c of universe) mass += pseudo(c);
  const pi = (c) => ((meta.counts.get(c) ?? 0) + pseudo(c)) / mass;
  const theta = (c, a) => ((weight.get(c) ?? 0) + a * pi(c)) / (H + a);

  const candidates = [...new Set([...listed, ...meta.counts.keys(), ...weight.keys()])];
  const scored = candidates.map((c) => ({ c, pi: pi(c), eb: theta(c, alpha) }));
  return {
    eb: [...scored].sort((a, b) => b.eb - a.eb || b.pi - a.pi || byName(a.c, b.c)).map((x) => x.c),
    history: [...weight.keys()].sort((a, b) => weight.get(b) - weight.get(a) || last.get(b) - last.get(a) || byName(a, b)),
    meta: [...scored].sort((a, b) => b.pi - a.pi || byName(a.c, b.c)).map((x) => x.c),
    theta,
  };
}

// ── Walk forward ────────────────────────────────────────────────────────────

export function runBacktest(corpus, options = {}) {
  const opt = { ...DEFAULTS, ...options };
  const series = opt.validOnly ? corpus.series.filter((s) => s.valid) : corpus.series;
  const pending = series
    .flatMap((s) => s.games)
    .filter((g) => g.complete)
    .sort((a, b) => a.start - b.start || byName(a.seriesId, b.seriesId) || a.n - b.n);

  const history = new Map(); // `${team}|${player}` → [{ champ, start }]
  const teamSeries = new Map(); // team → Set of series ids
  const played = new Map(ROLES.map((r) => [r, new Set()])); // champions seen in each role
  const universe = new Set(CHAMPION_ROLES.keys());
  const meta = metaStore();
  const patches = [];

  const ingest = (g) => {
    if (!patches.includes(g.patch)) patches.push(g.patch);
    for (const team of [g.blue, g.red]) {
      if (!teamSeries.has(team)) teamSeries.set(team, new Set());
      teamSeries.get(team).add(g.seriesId);
      for (const p of g.lineups[team]) {
        const key = `${team}|${p.playerId}`;
        if (!history.has(key)) history.set(key, []);
        history.get(key).push({ champ: p.champ, start: g.start });
        played.get(p.role).add(p.champ);
        universe.add(p.champ);
      }
      meta.add(g.patch, corpus.teams.get(team)?.region ?? 'OTHER', g.lineups[team]);
    }
  };

  const trials = [];
  const predictions = new Map();
  const logLikelihood = opt.alphaGrid.map(() => 0);
  let scoredPicks = 0;
  let scoredPairs = 0;
  let ptr = 0;

  for (const s of series) {
    while (ptr < pending.length && pending[ptr].start < s.start) ingest(pending[ptr++]);
    const alpha = scoredPicks ? opt.alphaGrid[logLikelihood.indexOf(Math.max(...logLikelihood))] : opt.defaultAlpha;
    const previous = patches
      .filter((p) => comparePatch(p, s.patch) < 0)
      .sort(comparePatch)
      .at(-1);
    const games = [...s.games].sort((a, b) => a.n - b.n);
    const learned = [];

    for (const team of s.teams) {
      if ((teamSeries.get(team)?.size ?? 0) < opt.minPriorSeries) continue;
      const lineups = games.filter((g) => g.complete);
      if (!lineups.length) continue;
      scoredPairs++;
      const region = corpus.teams.get(team)?.region ?? 'OTHER';
      const window = meta.window(s.patch, previous, region, opt.minWindow);
      const lists = new Map();
      const listsFor = (player) => {
        const key = `${player.playerId}|${player.role}`;
        if (!lists.has(key)) {
          const role = player.role;
          // Champions this position can play: the table plus what pros have already shown there.
          const listed = new Set(played.get(role));
          for (const [c, roles] of CHAMPION_ROLES) if (roles.includes(role)) listed.add(c);
          const out = predict({
            history: history.get(`${team}|${player.playerId}`) ?? [],
            meta: roleCounts(window, role),
            listed,
            universe,
            at: s.start,
            alpha,
            halfLifeDays: opt.halfLifeDays,
          });
          const pool = played.get(role).size ? [...played.get(role)] : [...listed];
          lists.set(key, { ...out, pool, seen: (history.get(`${team}|${player.playerId}`) ?? []).length });
          if (opt.keepPredictions) predictions.set(`${s.id}|${team}|${player.playerId}`, { alpha, ...Object.fromEntries(MODELS.map((m) => [m, out[m].slice(0, 5)])) });
        }
        return lists.get(key);
      };
      // A player keeps the position they started the series in.
      const roleInSeries = new Map();
      for (const g of lineups) for (const p of g.lineups[team]) if (!roleInSeries.has(p.playerId)) roleInSeries.set(p.playerId, p.role);

      for (const g of lineups) {
        // Hard Fearless: everything picked earlier in the series is gone for both teams.
        const locked = new Set(games.filter((x) => x.n < g.n).flatMap((x) => Object.values(x.lineups).flatMap((l) => l.map((p) => p.champ))));
        for (const p of g.lineups[team]) {
          const role = roleInSeries.get(p.playerId);
          const list = listsFor({ playerId: p.playerId, role });
          const trial = { series: s.id, team, game: g.n, format: s.format, role, champ: p.champ, hit: {}, pre: {}, chance: [] };
          trial.seen = list.seen;
          for (const m of MODELS) {
            const live = list[m].filter((c) => !locked.has(c));
            trial.hit[m] = KS.map((k) => Number(live.slice(0, k).includes(p.champ)));
            trial.pre[m] = KS.map((k) => Number(list[m].slice(0, k).includes(p.champ)));
          }
          const open = list.pool.filter((c) => !locked.has(c));
          trial.chance = KS.map((k) => (open.includes(p.champ) ? Math.min(k, open.length) / open.length : 0));
          const comfort = list.eb.slice(0, 5);
          trial.remaining = comfort.filter((c) => !locked.has(c)).length;
          trial.offList = !comfort.includes(p.champ);
          trials.push(trial);
          learned.push({ list, champ: p.champ });
        }
      }
    }
    // Only now may this series inform the prior strength for later ones.
    for (const { list, champ } of learned) {
      opt.alphaGrid.forEach((a, i) => (logLikelihood[i] += Math.log(list.theta(champ, a))));
      scoredPicks++;
    }
  }

  return {
    options: opt,
    evaluated: { teamSeries: scoredPairs, series: new Set(trials.map((t) => t.series)).size, picks: trials.length },
    alpha: scoredPicks ? opt.alphaGrid[logLikelihood.indexOf(Math.max(...logLikelihood))] : opt.defaultAlpha,
    ...summarise(trials),
    trials,
    predictions,
  };
}

// ── Summaries ───────────────────────────────────────────────────────────────

const rate = (hits, n) => ({ hits, n, rate: n ? hits / n : 0, ci: wilson(hits, n) });

function scores(trials) {
  const out = {};
  for (const m of MODELS) out[m] = Object.fromEntries(KS.map((k, i) => [`hit${k}`, rate(trials.reduce((s, t) => s + t.hit[m][i], 0), trials.length)]));
  out.chance = Object.fromEntries(KS.map((k, i) => [`hit${k}`, { n: trials.length, rate: trials.length ? trials.reduce((s, t) => s + t.chance[i], 0) / trials.length : 0 }]));
  return out;
}

function clusters(trials, a, b, k) {
  const bySeries = new Map();
  for (const t of trials) {
    const c = bySeries.get(t.series) ?? [0, 0, 0];
    c[0] += t.hit[a][k];
    c[1] += t.hit[b][k];
    c[2]++;
    bySeries.set(t.series, c);
  }
  return [...bySeries.values()];
}

export function summarise(trials) {
  const later = trials.filter((t) => t.game >= 2);
  return {
    overall: scores(trials),
    /** Picks by players with at least 10 earlier games for this team, where history has its best chance. */
    established: scores(trials.filter((t) => t.seen >= 10)),
    stages: {
      G1: scores(trials.filter((t) => t.game === 1)),
      'G3–G5': scores(trials.filter((t) => t.game >= 3)),
      'G4–G5': scores(trials.filter((t) => t.game >= 4)),
    },
    /** What tracking the Fearless locks is worth from Game 2 on: the same lists with and without it. */
    tracking: Object.fromEntries(MODELS.map((m) => [m, { live: rate(later.reduce((s, t) => s + t.hit[m][1], 0), later.length), pre: rate(later.reduce((s, t) => s + t.pre[m][1], 0), later.length) }])),
    lifts: {
      history: pairedBootstrap(clusters(trials, 'eb', 'history', 1)),
      meta: pairedBootstrap(clusters(trials, 'eb', 'meta', 1)),
    },
    exposure: EXPOSURE.map((b) => {
      const rows = later.filter((t) => t.remaining >= b.min && t.remaining <= b.max);
      return { ...b, ...rate(rows.filter((t) => t.offList).length, rows.length) };
    }),
  };
}

// ── One team ────────────────────────────────────────────────────────────────

/** 2^H of the pick shares: how many champions a position effectively rotates. */
export function effectivePool(champs) {
  const counts = new Map();
  for (const c of champs) counts.set(c, (counts.get(c) ?? 0) + 1);
  let h = 0;
  for (const n of counts.values()) h -= (n / champs.length) * Math.log2(n / champs.length);
  return champs.length ? 2 ** h : 0;
}

/** Aggregate Fearless record of one team. No player names or per-match rows. */
export function teamReport(corpus, result, team) {
  const series = corpus.series.filter((s) => s.teams.includes(team.id) && (!result.options.validOnly || s.valid));
  const games = series.flatMap((s) => s.games.map((g) => ({ ...g, series: s })));
  const counted = games.filter((g) => g.valid && g.winner);
  const record = (list) => rate(list.filter((g) => g.winner === team.id).length, list.length);
  const seriesWins = series
    .filter((s) => s.valid)
    .map((s) => {
      const mine = s.games.filter((g) => g.winner === team.id).length;
      const theirs = s.games.filter((g) => g.winner && g.winner !== team.id).length;
      return Math.sign(mine - theirs);
    });

  const formats = {};
  for (const f of ['Bo1', 'Bo3', 'Bo5']) {
    const list = series.filter((s) => s.format === f);
    const lineups = list.map((s) => s.games.filter((g) => g.complete).flatMap((g) => g.lineups[team.id]));
    formats[f] = {
      series: list.length,
      games: list.reduce((n, s) => n + s.games.length, 0),
      /** Mean distinct champions the team itself put on stage in one series. */
      championsPerSeries: list.length ? lineups.reduce((n, l) => n + new Set(l.map((p) => p.champ)).size, 0) / list.length : 0,
      distinct: new Set(lineups.flat().map((p) => p.champ)).size,
    };
  }

  const picks = games.filter((g) => g.complete).flatMap((g) => g.lineups[team.id]);
  const roles = Object.fromEntries(
    ROLES.map((r) => {
      const champs = picks.filter((p) => p.role === r).map((p) => p.champ);
      return [r, { picks: champs.length, distinct: new Set(champs).size, effective: effectivePool(champs) }];
    }),
  );

  const mine = result.trials.filter((t) => t.team === team.id);
  const attrition = [1, 2, 3, 4, 5].map((game) => {
    const rows = mine.filter((t) => t.game === game);
    return {
      game,
      picks: rows.length,
      /** Mean champions of a player's top five already locked going into this game. */
      burned: rows.length ? rows.reduce((s, t) => s + (5 - t.remaining), 0) / rows.length : 0,
      offList: rate(rows.filter((t) => t.offList).length, rows.length),
    };
  });

  return {
    team: team.name,
    region: team.region,
    series: { total: series.length, wins: seriesWins.filter((x) => x > 0).length, losses: seriesWins.filter((x) => x < 0).length },
    games: { total: games.length, ...record(counted) },
    blue: record(counted.filter((g) => g.blue === team.id)),
    red: record(counted.filter((g) => g.red === team.id)),
    early: record(counted.filter((g) => g.n <= 2)),
    late: record(counted.filter((g) => g.n >= 3)),
    formats,
    roles,
    attrition,
    scored: scores(mine),
  };
}
