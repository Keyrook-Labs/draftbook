import { CHAMPIONS, champ } from '../data/champions';
import {
  ROLES,
  ROLE_NAMES,
  type BanTendency,
  type MacroMetricKey,
  type Player,
  type PoolEntry,
  type PoolTier,
  type Role,
  type Series,
  type Side,
  type TeamProfile,
} from './types';

/**
 * DRAFTBOOK match-data importer. Turns a scouted team's match history into an
 * opponent TeamProfile (pools, Phase-1 ban rates, first-objective DNA).
 *
 * Two inputs are accepted:
 *  - Compact Pro Match CSV, one row per game of the scouted team:
 *    game_id,side,opponent,picks,bans,first_grubs,first_drake,herald_tower,lane_swap,win
 *  - GRID-style series JSON, modelled on the GRID Series State shape
 *    (games → teams → players → character, plus draftActions). It has not
 *    been tested against a live GRID feed.
 *
 * A log can declare itself synthetic (a `# Synthetic …` CSV comment, or
 * `synthetic: true` in JSON), which the profile's source label then carries.
 *
 * Pure and deterministic: same text in, same profile out. No network.
 */

export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportError';
  }
}

export type ImportFormat = 'pro-csv' | 'grid-json';

const SYNTHETIC_PREFIX = 'synthetic ';

/** True when the imported log declared itself synthetic. */
export const isSyntheticSource = (source: NonNullable<TeamProfile['source']>): boolean => source.label.startsWith(SYNTHETIC_PREFIX);

/** One game of the scouted team, normalised from either input format. */
export interface ScoutGame {
  id: string;
  side: Side;
  opponent: string;
  picks: { role: Role; champ: string; player?: string }[];
  /** The scouted team's own bans in draft order; the first three are Phase 1. */
  bans: string[];
  /** Exact first three ban slots before skipping unknown bans, so an unknown P1 ban never promotes ban #4. */
  phase1Bans?: (string | null)[];
  firstGrubs: boolean | null;
  firstDrake: boolean | null;
  heraldTower: boolean | null;
  laneSwap: boolean | null;
  win: boolean | null;
}

export interface ImportResult {
  format: ImportFormat;
  profile: TeamProfile;
  games: ScoutGame[];
  wins: number;
  losses: number;
  warnings: string[];
  /** One Fearless series: pool tiers come from pick order, not games played. */
  byPickOrder: boolean;
}

// ── Champion & value resolution ─────────────────────────────────────────────

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const ALIASES: Record<string, string> = {
  monkeyking: 'wukong',
  j4: 'jarvan',
  xin: 'xinzhao',
  lee: 'leesin',
  renataglasc: 'renata',
  ks: 'ksante',
};

const NAME_INDEX: ReadonlyMap<string, string> = (() => {
  const m = new Map<string, string>();
  for (const c of CHAMPIONS) {
    m.set(norm(c.id), c.id);
    m.set(norm(c.name), c.id);
  }
  for (const [k, v] of Object.entries(ALIASES)) if (m.has(v)) m.set(k, v);
  return m;
})();

/** Resolve a champion id, display name or common alias ("Kai'Sa", "MonkeyKing", "xin zhao"). */
export function resolveChampion(raw: string): string | null {
  return NAME_INDEX.get(norm(raw)) ?? null;
}

const ROLE_ALIASES: Record<string, Role> = {
  top: 'TOP', jungle: 'JGL', jgl: 'JGL', jg: 'JGL', mid: 'MID', middle: 'MID',
  bot: 'BOT', bottom: 'BOT', adc: 'BOT', carry: 'BOT', sup: 'SUP', support: 'SUP', utility: 'SUP',
};

function parseRole(raw: unknown): Role | null {
  return typeof raw === 'string' ? (ROLE_ALIASES[norm(raw)] ?? null) : null;
}

function parseSide(raw: unknown): Side | null {
  const v = typeof raw === 'string' ? norm(raw) : '';
  if (v === 'blue' || v === 'b' || v === '100') return 'blue';
  if (v === 'red' || v === 'r' || v === '200') return 'red';
  return null;
}

const TRUE = new Set(['1', 'true', 'yes', 'y', 'w', 'win', 'won']);
const FALSE = new Set(['0', 'false', 'no', 'n', 'l', 'loss', 'lost']);

/** `undefined` means the value is malformed; `null` means it was left blank. */
function parseFlag(raw: unknown): boolean | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw === 1 ? true : raw === 0 ? false : undefined;
  if (typeof raw !== 'string') return undefined;
  const v = raw.trim().toLowerCase();
  if (v === '' || v === '-' || v === 'na' || v === 'n/a') return null;
  if (TRUE.has(v)) return true;
  if (FALSE.has(v)) return false;
  return undefined;
}

/** Assign roles to picks that arrived without one, using primary then flex roles. */
function fillRoles(list: { champ: string; role: Role | null; player?: string }[]): { role: Role; champ: string; player?: string }[] {
  const taken = new Set(list.map((p) => p.role).filter(Boolean) as Role[]);
  const out: { role: Role; champ: string; player?: string }[] = [];
  for (const p of list) {
    let role = p.role;
    if (!role) {
      role = champ(p.champ).roles.find((r) => !taken.has(r)) ?? ROLES.find((r) => !taken.has(r)) ?? null;
      if (role) taken.add(role);
    }
    if (role) out.push({ role, champ: p.champ, player: p.player });
  }
  return out;
}

// ── Pro CSV ─────────────────────────────────────────────────────────────────

export const CSV_COLUMNS = ['game_id', 'side', 'opponent', 'picks', 'bans', 'first_grubs', 'first_drake', 'herald_tower', 'lane_swap', 'win'] as const;

/** RFC 4180 field splitter for one line (quoted fields, doubled quotes). */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (q) throw new ImportError('unterminated quoted field');
  out.push(cur);
  return out.map((s) => s.trim());
}

const listTokens = (s: string) => s.split(/[|;]/).map((t) => t.trim()).filter(Boolean);

export interface TeamMeta {
  name: string;
  tag: string;
}

function tagFrom(name: string): string {
  const words = name.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w));
  const t = words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? 'OPP');
  return t.replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase() || 'OPP';
}

/** `# team: Ironvale Esports (IVE)` or `# team: Ironvale Esports [IVE]`. */
function parseTeamDirective(line: string): TeamMeta | null {
  const m = line.match(/^#\s*team\s*:\s*(.+?)\s*(?:[([]\s*([A-Za-z0-9]{1,5})\s*[)\]])?\s*$/i);
  if (!m) return null;
  return { name: m[1], tag: (m[2] ?? tagFrom(m[1])).toUpperCase() };
}

export function parseProCsv(text: string): { games: ScoutGame[]; meta: TeamMeta | null; warnings: string[]; synthetic: boolean } {
  const warnings: string[] = [];
  let meta: TeamMeta | null = null;
  let synthetic = false;
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  let header: string[] | null = null;
  const games: ScoutGame[] = [];
  let teamCol = -1;
  let playersCol = -1;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li].trim();
    const at = `Line ${li + 1}`;
    if (!line) continue;
    if (line.startsWith('#')) {
      meta = parseTeamDirective(line) ?? meta;
      synthetic ||= /^#\s*synthetic\b/i.test(line);
      continue;
    }
    let cells: string[];
    try {
      cells = splitCsvLine(line);
    } catch (e) {
      throw new ImportError(`${at}: ${(e as Error).message}`);
    }
    if (!header) {
      header = cells.map((c) => c.toLowerCase());
      const missing = CSV_COLUMNS.filter((c) => !header!.includes(c));
      if (missing.length) throw new ImportError(`CSV header is missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`);
      teamCol = header.indexOf('team');
      playersCol = header.indexOf('players');
      continue;
    }
    const h: string[] = header;
    if (cells.length !== h.length) throw new ImportError(`${at}: expected ${h.length} fields, found ${cells.length}`);
    const get = (col: string) => cells[h.indexOf(col)];
    const id = get('game_id') || `row-${games.length + 1}`;
    const side = parseSide(get('side'));
    if (!side) throw new ImportError(`${at}: side must be blue or red, got "${get('side')}"`);

    const handles = playersCol >= 0 ? listTokens(cells[playersCol]) : [];
    const pickTokens = listTokens(get('picks'));
    if (pickTokens.length !== 5) throw new ImportError(`${at}: picks needs 5 champions in TOP|JGL|MID|BOT|SUP order, found ${pickTokens.length}`);
    const picks: { role: Role; champ: string; player?: string }[] = [];
    pickTokens.forEach((tok, k) => {
      const colon = tok.indexOf(':');
      const player = colon > 0 ? tok.slice(0, colon).trim() : handles[k];
      const name = colon > 0 ? tok.slice(colon + 1).trim() : tok;
      const c = resolveChampion(name);
      if (!c) warnings.push(`${at}: unknown champion "${name}" skipped`);
      else picks.push({ role: ROLES[k], champ: c, player: player || undefined });
    });
    const rawBans = listTokens(get('bans'));
    const bans: string[] = [];
    const phase1Bans: (string | null)[] = [];
    rawBans.forEach((tok, idx) => {
      const c = resolveChampion(tok);
      if (idx < 3) phase1Bans.push(c ?? null);
      if (c) bans.push(c);
      else warnings.push(`${at}: unknown ban "${tok}" skipped`);
    });
    const flag = (col: string) => {
      const v = parseFlag(get(col));
      if (v === undefined) throw new ImportError(`${at}: ${col} must be 1/0, true/false or blank, got "${get(col)}"`);
      return v;
    };
    if (teamCol >= 0 && cells[teamCol] && !meta) meta = { name: cells[teamCol], tag: tagFrom(cells[teamCol]) };
    games.push({
      id,
      side,
      opponent: get('opponent') || 'Unknown',
      picks,
      bans,
      phase1Bans,
      firstGrubs: flag('first_grubs'),
      firstDrake: flag('first_drake'),
      heraldTower: flag('herald_tower'),
      laneSwap: flag('lane_swap'),
      win: flag('win'),
    });
  }
  if (!header) throw new ImportError('CSV is empty: expected a header row');
  return { games, meta, warnings, synthetic };
}

// ── GRID-style JSON ─────────────────────────────────────────────────────────

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

function charName(p: Obj): string {
  if (isObj(p.character)) return str(p.character.name) || str(p.character.id);
  return str(p.champion) || str(p.character);
}

function teamFlag(t: Obj, ...keys: string[]): boolean | null {
  for (const k of keys) {
    for (const src of [t, isObj(t.objectives) ? t.objectives : {}]) {
      if (k in src) {
        const v = parseFlag((src as Obj)[k]);
        if (v !== undefined) return v;
      }
    }
  }
  return null;
}

const CLOUD9_RE = /^(cloud ?9|c9)$/i;

/**
 * Parse GRID-style series JSON. `scout` picks which team to profile (name or
 * tag); by default it is the team that is not Cloud9 and appears most often.
 */
export function parseGridJson(text: string, scout?: string): { games: ScoutGame[]; meta: TeamMeta; warnings: string[]; synthetic: boolean; fearless: boolean } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ImportError('GRID JSON is not parseable');
  }
  // Unwrap a GraphQL envelope ({ data: { seriesState: … } }) or a bare series.
  let root: unknown = raw;
  if (isObj(root) && isObj(root.data)) root = root.data;
  if (isObj(root) && isObj(root.seriesState)) root = root.seriesState;
  if (isObj(root) && isObj(root.series) && Array.isArray((root.series as Obj).games)) root = root.series;
  if (!isObj(root) || !Array.isArray(root.games)) throw new ImportError('GRID JSON needs a "games" array');
  const listedGames = root.games as unknown[];
  if (listedGames.length === 0) throw new ImportError('GRID JSON has no games');
  // Series order matters for pick-order tiers, so trust sequenceNumber over file order.
  const seq = (g: unknown) => (isObj(g) ? Number(g.sequenceNumber) : NaN);
  const rawGames = listedGames.every((g) => Number.isFinite(seq(g))) ? [...listedGames].sort((a, b) => seq(a) - seq(b)) : listedGames;
  const synthetic = root.synthetic === true;
  const fearless = root.fearless === true;
  const scoutHint = scout ?? (str(root.scoutTeam) || undefined);

  // Pick the scouted team.
  const counts = new Map<string, { n: number; tag: string }>();
  rawGames.forEach((g, gi) => {
    if (!isObj(g) || !Array.isArray(g.teams)) throw new ImportError(`Game ${gi + 1}: "teams" must be an array`);
    for (const t of g.teams as unknown[]) {
      if (!isObj(t)) continue;
      const name = str(t.name);
      if (!name) continue;
      const tag = str(t.tag) || str(t.code) || str(t.nameShortened);
      const prev = counts.get(name);
      counts.set(name, { n: (prev?.n ?? 0) + 1, tag: prev?.tag || tag });
    }
  });
  if (counts.size === 0) throw new ImportError('GRID JSON teams have no names');
  let target: string | undefined;
  if (scoutHint) {
    const h = norm(scoutHint);
    target = [...counts.entries()].find(([n, v]) => norm(n) === h || norm(v.tag) === h)?.[0];
    if (!target) throw new ImportError(`Team "${scoutHint}" does not appear in the GRID JSON`);
  } else {
    const ranked = [...counts.entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
    target = (ranked.find(([n, v]) => !CLOUD9_RE.test(n) && !CLOUD9_RE.test(v.tag)) ?? ranked[0])[0];
  }
  const meta: TeamMeta = { name: target, tag: (counts.get(target)?.tag || tagFrom(target)).toUpperCase().slice(0, 5) };

  const warnings: string[] = [];
  const games: ScoutGame[] = [];
  rawGames.forEach((g, gi) => {
    const at = `Game ${gi + 1}`;
    const gObj = g as Obj;
    const teams = (gObj.teams as unknown[]).filter(isObj);
    const me = teams.find((t) => str(t.name) === target);
    if (!me) {
      warnings.push(`${at}: ${target} did not play, skipped`);
      return;
    }
    const opp = teams.find((t) => t !== me);
    const side = parseSide(me.side);
    if (!side) throw new ImportError(`${at}: team side must be blue or red, got "${str(me.side)}"`);
    if (!Array.isArray(me.players)) throw new ImportError(`${at}: "players" must be an array`);

    const listed: { champ: string; role: Role | null; player?: string }[] = [];
    for (const p of me.players as unknown[]) {
      if (!isObj(p)) continue;
      const name = charName(p);
      const c = resolveChampion(name);
      if (!c) {
        warnings.push(`${at}: unknown champion "${name || '?'}" skipped`);
        continue;
      }
      listed.push({ champ: c, role: parseRole(p.role ?? p.position), player: str(p.name) || str(p.nickname) || undefined });
    }

    if (listed.length === 0) {
      warnings.push(`${at}: no recognised picks found, skipped`);
      return;
    }

    // Bans: an explicit team.bans list, else this team's ban draftActions in sequence order.
    let banNames: string[] = [];
    if (Array.isArray(me.bans)) banNames = (me.bans as unknown[]).map((b) => (isObj(b) ? str(b.name) || charName(b) : str(b)));
    else if (Array.isArray(gObj.draftActions)) {
      const ids = new Set([str(me.id), str(me.name)].filter(Boolean));
      banNames = (gObj.draftActions as unknown[])
        .filter(isObj)
        .filter((a) => str(a.type).toLowerCase() === 'ban' && isObj(a.drafter) && (ids.has(str(a.drafter.id)) || ids.has(str(a.drafter.name))))
        .sort((a, b) => Number(a.sequenceNumber ?? 0) - Number(b.sequenceNumber ?? 0))
        .map((a) => (isObj(a.draftable) ? str(a.draftable.name) || str(a.draftable.id) : ''));
    }
    const bans: string[] = [];
    const phase1Bans: (string | null)[] = [];
    banNames.forEach((b, idx) => {
      const c = resolveChampion(b);
      if (idx < 3) phase1Bans.push(c ?? null);
      if (c) bans.push(c);
      else if (b) warnings.push(`${at}: unknown ban "${b}" skipped`);
    });

    games.push({
      id: str(gObj.id) || str(gObj.sequenceNumber) || `G${gi + 1}`,
      side,
      opponent: opp ? str(opp.name) || 'Unknown' : 'Unknown',
      picks: fillRoles(listed),
      bans,
      phase1Bans,
      firstGrubs: teamFlag(me, 'firstVoidgrubs', 'firstGrubs', 'first_grubs'),
      firstDrake: teamFlag(me, 'firstDragon', 'firstDrake', 'first_drake'),
      heraldTower: teamFlag(me, 'heraldTower', 'firstHeraldTower', 'herald_tower'),
      laneSwap: teamFlag(me, 'laneSwap', 'lane_swap'),
      win: parseFlag(me.won ?? me.win) ?? null,
    });
  });
  return { games, meta, warnings, synthetic, fearless };
}

// ── Profile builder ─────────────────────────────────────────────────────────

const pct = (vals: (boolean | null)[]): number | null => {
  const known = vals.filter((v): v is boolean => v !== null);
  return known.length ? Math.round((100 * known.filter(Boolean).length) / known.length) : null;
};

/** Tier of a champion picked in game `i` (0-based) of one Fearless series. */
const tierByOrder = (i: number): PoolTier => (i < 2 ? 'Signature' : i < 4 ? 'Comfort' : 'Pocket');

/**
 * Pool tier rule per role, after ranking by games, then wins, then name:
 *  - Signature: ≥2 games and ≥25% of that role's games (at most two per role)
 *  - Comfort:   ≥2 games
 *  - Pocket:    1 game
 * At most 7 entries per role are kept.
 */
export function tierFor(games: number, roleGames: number, signaturesSoFar: number): PoolTier {
  if (games >= 2 && games >= 0.25 * roleGames && signaturesSoFar < 2) return 'Signature';
  return games >= 2 ? 'Comfort' : 'Pocket';
}

export function buildScoutProfile(
  games: ScoutGame[],
  meta: TeamMeta,
  format: ImportFormat,
  log: { synthetic?: boolean; fearless?: boolean } = {},
): Omit<ImportResult, 'warnings'> {
  if (games.length === 0) throw new ImportError('No usable games found in the match data');
  // Within one Fearless series no champion repeats, so games played cannot rank a pool.
  // What the team took first can. A repeat means this is not a single Fearless series.
  const picked = games.flatMap((g) => g.picks.map((p) => p.champ));
  const byPickOrder = !!log.fearless && games.length >= 2 && games.length <= 5 && new Set(picked).size === picked.length;
  const roster: Player[] = ROLES.map((role) => {
    const stats = new Map<string, { games: number; wins: number; first: number }>();
    const handleCount = new Map<string, number>();
    let roleGames = 0;
    games.forEach((g, i) => {
      const p = g.picks.find((x) => x.role === role);
      if (!p) return;
      roleGames++;
      const s = stats.get(p.champ) ?? { games: 0, wins: 0, first: i };
      s.games++;
      if (g.win) s.wins++;
      stats.set(p.champ, s);
      if (p.player) handleCount.set(p.player, (handleCount.get(p.player) ?? 0) + 1);
    });
    const ranked = [...stats.entries()].sort((a, b) =>
      byPickOrder ? a[1].first - b[1].first : b[1].games - a[1].games || b[1].wins - a[1].wins || champ(a[0]).name.localeCompare(champ(b[0]).name),
    );
    let sig = 0;
    const pool: PoolEntry[] = ranked.slice(0, 7).map(([id, s]) => {
      const tier = byPickOrder ? tierByOrder(s.first) : tierFor(s.games, roleGames, sig);
      if (tier === 'Signature') sig++;
      return { champ: id, tier, games: s.games, winRate: Math.round((100 * s.wins) / s.games) };
    });
    const handle = [...handleCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? `${meta.tag} ${ROLE_NAMES[role]}`;
    return { handle, role, pool };
  });

  const bansFor = (side: Side): BanTendency[] => {
    const onSide = games.filter((g) => g.side === side);
    const n = new Map<string, number>();
    for (const g of onSide) {
      const p1 = (g.phase1Bans ?? g.bans.slice(0, 3)).filter((b): b is string => !!b);
      for (const b of new Set(p1)) n.set(b, (n.get(b) ?? 0) + 1);
    }
    return [...n.entries()]
      .map(([c, k]) => ({ champ: c, rate: Math.round((100 * k) / onSide.length) }))
      .sort((a, b) => b.rate - a.rate || champ(a.champ).name.localeCompare(champ(b.champ).name))
      .slice(0, 4);
  };

  const grubs = pct(games.map((g) => g.firstGrubs));
  const drake = pct(games.map((g) => g.firstDrake));
  const herald = pct(games.map((g) => g.heraldTower));
  const swap = pct(games.map((g) => g.laneSwap));
  const missing: MacroMetricKey[] = [];
  if (grubs === null) missing.push('grubsPrio', 'jgPathTop');
  if (drake === null) missing.push('firstDrakePrio');
  if (herald === null) missing.push('heraldToTower');
  if (swap === null) missing.push('laneSwap');
  const wins = games.filter((g) => g.win === true).length;
  const losses = games.filter((g) => g.win === false).length;
  const src = format === 'pro-csv' ? 'Pro CSV' : 'GRID JSON';

  const notes: string[] = [`Imported ${games.length} games (${wins}–${losses}) from ${src}`];
  const top = roster
    .flatMap((p) => p.pool.slice(0, 1).map((e) => ({ p, e })))
    .sort((a, b) => b.e.games - a.e.games || b.e.winRate - a.e.winRate || a.p.role.localeCompare(b.p.role))[0];
  if (byPickOrder) notes.push('Fearless series: tiers follow pick order (G1–G2 signature)');
  else if (top) notes.push(`${top.p.handle} most-played ${champ(top.e.champ).name} ×${top.e.games} (${top.e.winRate}% WR)`);
  const g = grubs ?? 0;
  const d = drake ?? 0;
  if (grubs !== null && drake !== null) {
    if (g >= 60 && d <= 45) notes.push(`Grubs-first: ${g}% first Voidgrubs, ${d}% first drake. Take bot 2v2 prio for drake 1`);
    else if (d >= 60 && g <= 45) notes.push(`Drake-first: ${d}% first drake, ${g}% first Voidgrubs. Free top-side grubs`);
    else if ((swap ?? 0) >= 30) notes.push(`Lane-swaps in ${swap}% of games`);
    else notes.push(`Even objective split: Voidgrubs ${g}% / drake ${d}%`);
  } else if ((swap ?? 0) >= 30) {
    notes.push(`Lane-swaps in ${swap}% of games`);
  }
  if (missing.length > 0) notes.push('Some objective flags were blank and are shown as — (unknown)');

  const profile: TeamProfile = {
    key: 'away',
    name: meta.name,
    tag: meta.tag,
    roster,
    bans: { blue: bansFor('blue'), red: bansFor('red') },
    macro: {
      grubsPrio: g,
      firstDrakePrio: d,
      laneSwap: swap ?? 0,
      // Jungle start side is not in either input; Voidgrubs priority is used as the proxy.
      jgPathTop: g,
      heraldToTower: herald ?? 0,
      ...(missing.length > 0 ? { missing } : {}),
      notes: notes.slice(0, 4),
    },
    source: { kind: format, games: games.length, label: `${log.synthetic ? SYNTHETIC_PREFIX : ''}${src} · ${games.length} game${games.length === 1 ? '' : 's'}` },
  };
  return { format, profile, games, wins, losses, byPickOrder };
}

/** Detect the format, parse, and build the scouted opponent profile. */
export function importMatchData(text: string, opts: { scout?: string } = {}): ImportResult {
  const t = text.trim();
  if (!t) throw new ImportError('Paste a Pro CSV or GRID-style JSON first');
  if (t.startsWith('{') || t.startsWith('[')) {
    const parsed = parseGridJson(t, opts.scout);
    return { ...buildScoutProfile(parsed.games, parsed.meta, 'grid-json', parsed), warnings: parsed.warnings };
  }
  const parsed = parseProCsv(t);
  const meta = parsed.meta ?? { name: opts.scout || 'Imported Opponent', tag: tagFrom(opts.scout || 'Imported Opponent') };
  return { ...buildScoutProfile(parsed.games, meta, 'pro-csv', parsed), warnings: parsed.warnings };
}

/** Load an imported profile as the scouted opponent of the active series. Draft state is untouched. */
export function applyScoutProfile(series: Series, profile: TeamProfile): Series {
  const away: TeamProfile = { ...profile, key: 'away' };
  const autoTitle = series.title === `${series.home.name} vs ${series.away.name}`;
  return { ...series, away, title: autoTitle ? `${series.home.name} vs ${away.name}` : series.title };
}

// ── Samples (synthetic, fictional team and handles) ─────────────────────────

export const SAMPLE_PRO_CSV = `# Synthetic sample: fictional team and handles written for the importer demo. Not official match data.
# team: Ironvale Esports (IVE)
game_id,side,opponent,picks,bans,first_grubs,first_drake,herald_tower,lane_swap,win
W1-G1,blue,Cloud9,Crag:K'Sante|Fenwick:Xin Zhao|Lumen:Taliyah|Quiver:Kai'Sa|Bastille:Nautilus,Orianna|Sejuani|Ashe|Jinx|Braum,1,0,1,0,1
W1-G2,red,Cloud9,Crag:Rumble|Fenwick:Skarner|Lumen:Azir|Quiver:Kalista|Bastille:Rell,Corki|Vi|Ambessa|Sejuani|Lulu,1,0,0,1,0
W1-G3,blue,Cloud9,Crag:Gnar|Fenwick:Vi|Lumen:Hwei|Quiver:Varus|Bastille:Alistar,Orianna|Sejuani|Corki|Ezreal|Thresh,1,1,1,0,1
W2-G1,red,Vanguard Five,Crag:K'Sante|Fenwick:Xin Zhao|Lumen:Taliyah|Quiver:Kai'Sa|Bastille:Nautilus,Corki|Jinx|Ambessa|Ashe|Thresh,1,0,1,0,0
W2-G2,blue,Vanguard Five,Crag:Rumble|Fenwick:Skarner|Lumen:Azir|Quiver:Kalista|Bastille:Rell,Orianna|Ashe|Jayce|Jinx|Braum,0,1,0,0,1
W2-G3,red,Vanguard Five,Crag:Renekton|Fenwick:Lee Sin|Lumen:LeBlanc|Quiver:Zeri|Bastille:Renata Glasc,Vi|Corki|Jinx|Ezreal|Braum,1,0,1,1,0
W3-G1,blue,Apex Legion,Crag:K'Sante|Fenwick:Skarner|Lumen:Taliyah|Quiver:Kai'Sa|Bastille:Alistar,Sejuani|Orianna|Ashe|Ezreal|Thresh,1,0,1,0,1
W3-G2,red,Apex Legion,Crag:Rumble|Fenwick:Xin Zhao|Lumen:Azir|Quiver:Kalista|Bastille:Nautilus,Corki|Ambessa|Jinx|Orianna|Lulu,0,1,0,0,1
W3-G3,blue,Apex Legion,Crag:Gnar|Fenwick:Vi|Lumen:Hwei|Quiver:Varus|Bastille:Rell,Corki|Ambessa|Ashe|Smolder|Lulu,1,0,1,0,0
W3-G4,red,Apex Legion,Crag:Kennen|Fenwick:Wukong|Lumen:Aurora|Quiver:Xayah|Bastille:Rakan,Jinx|Vi|Jayce|Smolder|Thresh,1,0,1,1,1
W4-G1,blue,Northwind Academy,Crag:K'Sante|Fenwick:Xin Zhao|Lumen:Azir|Quiver:Kai'Sa|Bastille:Rell,Orianna|Sejuani|Ambessa|Jinx|Braum,1,1,1,0,1
W4-G2,red,Northwind Academy,Crag:Gnar|Fenwick:Skarner|Lumen:Taliyah|Quiver:Kalista|Bastille:Nautilus,Corki|Ambessa|Vi|Ezreal|Braum,1,0,0,0,1
`;

function gridTeam(name: string, code: string, side: Side, won: boolean, picks: [string, string, string][], flags: Obj = {}) {
  return {
    id: code.toLowerCase(),
    name,
    code,
    side,
    won,
    players: picks.map(([player, role, character]) => ({ name: player, role, character: { name: character } })),
    objectives: flags,
  };
}

/**
 * One synthetic Hard Fearless Bo5: 50 different champions, and no ban of a
 * champion an earlier game locked. Per game, from Tidewater's side: blue or red,
 * result, [first grubs, first drake, herald tower, lane swap], then Tidewater's
 * picks (TOP → SUP), Cloud9's picks, Tidewater's bans and Cloud9's bans.
 */
const BO5: [Side, boolean, [boolean, boolean, boolean, boolean], string, string, string, string][] = [
  ['blue', true, [false, true, false, false], 'Jayce|Lee Sin|LeBlanc|Kai\'Sa|Rakan', 'Aatrox|Sejuani|Azir|Ezreal|Rell', 'Skarner|Rumble|Kalista|Nautilus|Ambessa', 'Wukong|Orianna|Hwei|Aurora|Vi'],
  ['red', false, [false, true, true, false], 'Ornn|Nidalee|Syndra|Jhin|Thresh', 'Ambessa|Vi|Ahri|Xayah|Alistar', 'Rumble|Kalista|Hwei|Orianna|Nocturne', 'Skarner|Gnar|Kennen|Ashe|Tristana'],
  ['blue', true, [false, true, false, true], 'Camille|Jarvan IV|Viktor|Varus|Braum', 'K\'Sante|Maokai|Taliyah|Jinx|Leona', 'Rumble|Aurora|Skarner|Wukong|Renata Glasc', 'Kalista|Hwei|Ashe|Neeko|Bard'],
  ['red', false, [true, false, false, false], 'Gragas|Viego|Corki|Aphelios|Karma', 'Jax|Xin Zhao|Aurora|Zeri|Nautilus', 'Kalista|Rumble|Galio|Poppy|Renekton', 'Skarner|Hwei|Orianna|Ziggs|Milio'],
  ['blue', true, [false, true, true, false], 'Sion|Kindred|Sylas|Lucian|Nami', 'Renekton|Poppy|Galio|Smolder|Lulu', 'Rumble|Kalista|Orianna|Gnar|Yone', 'Skarner|Wukong|Hwei|Tristana|Ziggs'],
];

const TIDEWATER_HANDLES = ['Brine', 'Skua', 'Marrow', 'Kelpie', 'Fathom'];
const C9_HANDLES = ['C9 Top', 'C9 Jungle', 'C9 Mid', 'C9 Bot', 'C9 Support'];

function bo5Game([side, won, [grubs, drake, herald, swap], mine, theirs, myBans, theirBans]: (typeof BO5)[number], i: number) {
  const lineup = (handles: string[], picks: string) => picks.split('|').map((c, k): [string, string, string] => [handles[k], ROLE_NAMES[ROLES[k]].toLowerCase(), c]);
  const blue = (side === 'blue' ? myBans : theirBans).split('|');
  const red = (side === 'blue' ? theirBans : myBans).split('|');
  const [bt, rt] = side === 'blue' ? ['tdw', 'c9'] : ['c9', 'tdw'];
  // Tournament ban order: B R B R B R, then R B R B in Phase 2.
  const bans: [number, string, string][] = [
    [1, bt, blue[0]], [2, rt, red[0]], [3, bt, blue[1]], [4, rt, red[1]], [5, bt, blue[2]], [6, rt, red[2]],
    [13, rt, red[3]], [14, bt, blue[3]], [15, rt, red[4]], [16, bt, blue[4]],
  ];
  return {
    id: `g${i + 1}`,
    sequenceNumber: i + 1,
    teams: [
      gridTeam('Tidewater Esports', 'TDW', side, won, lineup(TIDEWATER_HANDLES, mine), { firstVoidgrubs: grubs, firstDragon: drake, heraldTower: herald, laneSwap: swap }),
      gridTeam('Cloud9', 'C9', side === 'blue' ? 'red' : 'blue', !won, lineup(C9_HANDLES, theirs)),
    ],
    draftActions: bans.map(([sequenceNumber, team, name]) => ({ sequenceNumber, type: 'ban', drafter: { id: team }, draftable: { name } })),
  };
}

/** GRID Series State–shaped Bo5 (GraphQL envelope, draftActions for bans). Synthetic. */
export const SAMPLE_GRID_JSON = JSON.stringify(
  {
    data: {
      seriesState: {
        id: 'synthetic-tdw-c9-bo5',
        format: 'best-of-5',
        fearless: true,
        synthetic: true,
        note: 'Synthetic sample shaped like GRID Series State. Fictional team and handles. Not official match data.',
        games: BO5.map(bo5Game),
      },
    },
  },
  null,
  2,
);
