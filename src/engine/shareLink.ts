import { buildPreset } from '../data/presets';
import { DRAFT_LENGTH, DRAFT_SEQUENCE, DraftError, MAX_BRANCHES, fromJSON, isComplete, playGame, roleOf, toJSON } from './draft';
import { ROLES, type Branch, type FearlessMode, type GameDraft, type PoolTier, type Role, type RoleMap, type RolesBefore, type Series, type TeamKey, type TeamProfile } from './types';

/**
 * Shareable series permalinks: `?s=v1.<base64url>`.
 *
 * The payload is a binary record of the series, followed by a CRC-32. Drafts and
 * gameplan notes are always stored. Titles and team profiles are stored only
 * where they differ from the preset the series started from. Decoding replays
 * every game and branch through the Fearless rules engine, so an edited link can
 * never produce an illegal draft. The checksum catches cut or mangled links; it
 * is not a signature.
 */

export const SHARE_VERSION = 'v1';
/** A whole link stays under this many characters, so it fits in one Discord message. */
export const SHARE_URL_BUDGET = 2000;
/** Longest `s` value the decoder will read. It bounds every string inside too. */
const MAX_CODE = 4000;

// Append-only code tables: the position of an id is what a v1 link stores.
export const SHARE_CHAMPIONS: readonly string[] = [
  'ksante', 'rumble', 'aatrox', 'ambessa', 'gnar', 'jax', 'renekton', 'jayce',
  'camille', 'ornn', 'gragas', 'sion', 'fiora', 'malphite', 'kennen', 'gwen',
  'sejuani', 'vi', 'xinzhao', 'maokai', 'skarner', 'wukong', 'leesin', 'jarvan',
  'viego', 'kindred', 'poppy', 'nidalee', 'elise', 'nocturne', 'azir', 'orianna',
  'taliyah', 'ahri', 'hwei', 'galio', 'aurora', 'syndra', 'corki', 'sylas',
  'viktor', 'leblanc', 'yone', 'tristana', 'ziggs', 'kaisa', 'varus', 'ezreal',
  'kalista', 'xayah', 'jinx', 'aphelios', 'zeri', 'ashe', 'smolder', 'lucian',
  'jhin', 'rell', 'nautilus', 'rakan', 'alistar', 'leona', 'braum', 'renata',
  'thresh', 'karma', 'neeko', 'lulu', 'nami', 'milio', 'bard',
];
export const SHARE_PRESETS: readonly string[] = ['c9-vs-apx-bo5', 'c9-vs-vg5-bo3', 'sandbox-bo5', 'c9-vs-icl-bo5-g5'];

const MODES: readonly FearlessMode[] = ['hard', 'soft', 'standard'];
const WINNERS: readonly (TeamKey | null)[] = [null, 'home', 'away'];
const TIERS: readonly PoolTier[] = ['Signature', 'Comfort', 'Pocket'];
const SOURCES = ['pro-csv', 'grid-json'] as const;
const SIDES = ['blue', 'red'] as const;

export class ShareError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ShareError';
  }
}

// ── Bytes ───────────────────────────────────────────────────────────────────

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const v = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    for (let k = 0; k <= Math.min(3, bytes.length - i); k++) out += B64[(v >>> (18 - 6 * k)) & 63];
  }
  return out;
}

/** Strict: unknown characters, impossible lengths and stray trailing bits are all rejected. */
export function fromBase64Url(text: string): Uint8Array {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const ch of text) {
    const v = B64.indexOf(ch);
    if (v < 0) throw new ShareError('the link has characters that do not belong in it');
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push(acc >>> bits);
      acc &= (1 << bits) - 1;
    }
  }
  if (acc !== 0 || text.length % 4 === 1) throw new ShareError('the link is cut short');
  return Uint8Array.from(out);
}

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

class Writer {
  private readonly out: number[] = [];
  byte(v: number): void {
    this.out.push(v & 0xff);
  }
  /** LEB128 whole number. */
  uint(v: number): void {
    if (!Number.isInteger(v) || v < 0 || v > 0xfffff) throw new ShareError(`${v} is not a number a link can carry`);
    for (; v > 0x7f; v >>>= 7) this.byte((v & 0x7f) | 0x80);
    this.byte(v);
  }
  pick<T>(list: readonly T[], value: T, what: string): void {
    const i = list.indexOf(value);
    if (i < 0) throw new ShareError(`unknown ${what} "${String(value)}"`);
    this.byte(i);
  }
  champ(id: string): void {
    this.pick(SHARE_CHAMPIONS, id, 'champion');
  }
  text(s: string): void {
    const b = new TextEncoder().encode(s);
    this.uint(b.length);
    for (const x of b) this.out.push(x);
  }
  list<T>(items: readonly T[], each: (x: T) => void): void {
    this.uint(items.length);
    items.forEach(each);
  }
  bytes(): Uint8Array {
    return Uint8Array.from(this.out);
  }
}

class Reader {
  private at = 0;
  private readonly buf: Uint8Array;
  constructor(buf: Uint8Array) {
    this.buf = buf;
  }
  get finished(): boolean {
    return this.at === this.buf.length;
  }
  byte(): number {
    if (this.at >= this.buf.length) throw new ShareError('the link is cut short');
    return this.buf[this.at++];
  }
  uint(max: number): number {
    let v = 0;
    for (let shift = 0; shift <= 21; shift += 7) {
      const b = this.byte();
      v |= (b & 0x7f) << shift;
      if (b < 0x80) {
        if (v > max) break;
        return v;
      }
    }
    throw new ShareError('a value in the link is out of range');
  }
  pick<T>(list: readonly T[], what: string): T {
    const i = this.byte();
    if (i >= list.length) throw new ShareError(`unknown ${what}`);
    return list[i];
  }
  champ(): string {
    return this.pick(SHARE_CHAMPIONS, 'champion');
  }
  text(): string {
    const n = this.uint(MAX_CODE);
    if (this.at + n > this.buf.length) throw new ShareError('the link is cut short');
    const s = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(this.buf.subarray(this.at, this.at + n));
    this.at += n;
    return s;
  }
  list<T>(max: number, each: () => T): T[] {
    return Array.from({ length: this.uint(max) }, each);
  }
}

// ── Drafts and team profiles ────────────────────────────────────────────────

/** Champions in draft order, then 3 bits per pick for the role it ended up in. */
function writeDraft(w: Writer, actions: string[], roles: { blue: RoleMap; red: RoleMap }): void {
  w.list(actions, (id) => w.champ(id));
  let bits = 0;
  let picks = 0;
  actions.forEach((id, i) => {
    const step = DRAFT_SEQUENCE[i];
    if (step.kind !== 'pick') return;
    const role = roleOf(roles[step.side], id);
    if (!role) throw new ShareError(`pick ${step.label} has no role`);
    bits |= ROLES.indexOf(role) << (3 * picks++);
  });
  for (let k = 0; k < Math.ceil((3 * picks) / 8); k++) w.byte(bits >>> (8 * k));
}

function readDraft(r: Reader): { actions: string[]; roles: { blue: RoleMap; red: RoleMap } } {
  const actions = r.list(DRAFT_LENGTH, () => r.champ());
  const picks = actions.flatMap((id, i) => (DRAFT_SEQUENCE[i].kind === 'pick' ? [{ id, side: DRAFT_SEQUENCE[i].side }] : []));
  let bits = 0;
  for (let k = 0; k < Math.ceil((3 * picks.length) / 8); k++) bits |= r.byte() << (8 * k);
  if (bits >>> (3 * picks.length) !== 0) throw new ShareError('bad role assignment');
  const roles: { blue: RoleMap; red: RoleMap } = { blue: {}, red: {} };
  picks.forEach(({ id, side }, k) => {
    const role = ROLES[(bits >>> (3 * k)) & 7];
    if (!role || roles[side][role]) throw new ShareError('bad role assignment');
    roles[side][role] = id;
  });
  return { actions, roles };
}

const ROLES_BEFORE_TAG = 0x52;

function writeRoleMap(w: Writer, map: RoleMap): void {
  const entries = Object.entries(map).filter((e): e is [Role, string] => typeof e[1] === 'string' && e[1].length > 0);
  w.list(entries, ([role, id]) => {
    w.pick(ROLES, role, 'role');
    w.champ(id);
  });
}

function readRoleMap(r: Reader): RoleMap {
  const out: RoleMap = {};
  const pairs = r.list(5, () => [r.pick(ROLES, 'role'), r.champ()] as const);
  for (const [role, id] of pairs) {
    if (out[role]) throw new ShareError('bad role assignment');
    out[role] = id;
  }
  return out;
}

function rolesBeforeEntries(rb: RolesBefore | undefined): [number, RoleMap][] {
  if (!rb) return [];
  return Object.entries(rb)
    .map(([k, v]) => [Number(k), v] as [number, RoleMap])
    .filter(([k, v]) => Number.isInteger(k) && k >= 0 && k < DRAFT_LENGTH && Object.keys(v).length > 0)
    .sort((a, b) => a[0] - b[0]);
}

function writeRolesBeforeList(w: Writer, items: { rolesBefore?: RolesBefore }[]): void {
  const populated = items
    .map((item, idx) => ({ idx, entries: rolesBeforeEntries(item.rolesBefore) }))
    .filter((x) => x.entries.length > 0);
  w.list(populated, ({ idx, entries }) => {
    w.uint(idx);
    w.list(entries, ([stepIdx, map]) => {
      w.uint(stepIdx);
      writeRoleMap(w, map);
    });
  });
}

function readRolesBeforeList(r: Reader, count: number): Map<number, RolesBefore> {
  const out = new Map<number, RolesBefore>();
  const rows = r.list(count, () => {
    const idx = r.uint(Math.max(0, count - 1));
    const entries = r.list(DRAFT_LENGTH, () => [r.uint(DRAFT_LENGTH - 1), readRoleMap(r)] as const);
    return { idx, entries };
  });
  for (const { idx, entries } of rows) {
    const rb: RolesBefore = {};
    for (const [stepIdx, map] of entries) rb[stepIdx] = map;
    if (Object.keys(rb).length > 0) out.set(idx, rb);
  }
  return out;
}

function writeProfile(w: Writer, p: TeamProfile): void {
  w.text(p.name);
  w.text(p.tag);
  w.list(p.roster, (player) => {
    w.pick(ROLES, player.role, 'role');
    w.text(player.handle);
    w.list(player.pool, (e) => {
      w.champ(e.champ);
      w.pick(TIERS, e.tier, 'pool tier');
      w.uint(e.games);
      w.uint(e.winRate);
    });
  });
  for (const side of SIDES) {
    w.list(p.bans[side], (b) => {
      w.champ(b.champ);
      w.uint(b.rate);
    });
  }
  const m = p.macro;
  for (const v of [m.grubsPrio, m.firstDrakePrio, m.laneSwap, m.jgPathTop, m.heraldToTower]) w.uint(v);
  w.list(m.notes, (n) => w.text(n));
  w.byte(p.source ? 1 : 0);
  if (p.source) {
    w.pick(SOURCES, p.source.kind, 'data source');
    w.uint(p.source.games);
    w.text(p.source.label);
  }
}

function readProfile(r: Reader, key: TeamKey): TeamProfile {
  const name = r.text();
  const tag = r.text();
  const roster = r.list(10, () => ({
    role: r.pick(ROLES, 'role'),
    handle: r.text(),
    pool: r.list(30, () => ({ champ: r.champ(), tier: r.pick(TIERS, 'pool tier'), games: r.uint(100_000), winRate: r.uint(100) })),
  }));
  const bans = () => r.list(20, () => ({ champ: r.champ(), rate: r.uint(100) }));
  const blue = bans();
  const red = bans();
  const pct = () => r.uint(100);
  const macro = { grubsPrio: pct(), firstDrakePrio: pct(), laneSwap: pct(), jgPathTop: pct(), heraldToTower: pct(), notes: r.list(8, () => r.text()) };
  const profile: TeamProfile = { key, name, tag, roster, bans: { blue, red }, macro };
  const hasSource = r.pick([false, true], 'data source');
  if (hasSource) profile.source = { kind: r.pick(SOURCES, 'data source'), games: r.uint(100_000), label: r.text() };
  return profile;
}

// ── Series ──────────────────────────────────────────────────────────────────

/** Key-order independent form, to tell whether a team still matches its preset. */
const canon = (value: unknown): string =>
  JSON.stringify(value, (_key, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));

/**
 * Serialise a series as it stands. `presetId` is the preset shown in the header.
 * No rules are checked here: `buildShareLink` does that before handing out a link.
 */
export function packShare(series: Series, presetId: string): string {
  const shown = SHARE_PRESETS.includes(presetId) ? presetId : SHARE_PRESETS[0];
  // Preset series keep their preset's id; anything else is diffed against the one in the header.
  const baseId = SHARE_PRESETS.includes(series.id) ? series.id : shown;
  const base = buildPreset(baseId);
  const w = new Writer();
  w.byte((series.format === 5 ? 1 : 0) | (MODES.indexOf(series.mode) << 1) | (series.active << 3));
  w.pick(SHARE_PRESETS, shown, 'preset');
  w.pick(SHARE_PRESETS, baseId, 'preset');
  for (const g of series.games) {
    w.byte((g.blueTeam === 'away' ? 1 : 0) | (WINNERS.indexOf(g.winner) << 1));
    writeDraft(w, g.actions, g.roles);
  }

  w.text(series.notes);
  const changed = [
    series.title !== base.title,
    series.subtitle !== base.subtitle,
    series.id !== base.id,
    canon(series.home) !== canon(base.home),
    canon(series.away) !== canon(base.away),
  ];
  w.byte(changed.reduce((bits, on, i) => bits | (Number(on) << i), 0));
  if (changed[0]) w.text(series.title);
  if (changed[1]) w.text(series.subtitle);
  if (changed[2]) w.text(series.id);
  if (changed[3]) writeProfile(w, series.home);
  if (changed[4]) writeProfile(w, series.away);

  w.list(series.branches, (b) => {
    w.text(b.id);
    w.text(b.label);
    w.byte(b.game | (b.blueTeam === 'away' ? 8 : 0));
    writeDraft(w, b.actions, b.roles);
  });

  const hasRolesBefore =
    series.games.some((g) => rolesBeforeEntries(g.rolesBefore).length > 0) ||
    series.branches.some((b) => rolesBeforeEntries(b.rolesBefore).length > 0);
  if (hasRolesBefore) {
    w.byte(ROLES_BEFORE_TAG);
    writeRolesBeforeList(w, series.games);
    writeRolesBeforeList(w, series.branches);
  }

  const body = w.bytes();
  const bytes = new Uint8Array(body.length + 4);
  bytes.set(body);
  new DataView(bytes.buffer).setUint32(body.length, crc32(body));
  return `${SHARE_VERSION}.${toBase64Url(bytes)}`;
}

/** Why `actions` cannot be drafted in game `gi` after the games before it, or null when they can. */
function draftProblem(series: Series, gi: number, blueTeam: TeamKey, actions: string[]): string | null {
  // Later games are emptied: each is judged on its own turn, against the games before it.
  const games = series.games.map((g, i) => (i < gi ? g : i === gi ? { ...g, blueTeam } : { ...g, actions: [] }));
  try {
    playGame({ ...series, games }, gi, actions);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

/** Replay every game and branch through the Fearless rules. The only way a decoded series gets out. */
function verify(series: Series): Series {
  series.games.forEach((g, gi) => {
    const why = draftProblem(series, gi, g.blueTeam, g.actions);
    if (why) throw new ShareError(`G${g.n}: ${why}`);
    if (g.winner && !isComplete(g)) throw new ShareError(`G${g.n}: a result on an unfinished draft`);
  });
  for (const b of series.branches) {
    const why = draftProblem(series, b.game - 1, b.blueTeam, b.actions);
    if (why) throw new ShareError(`branch "${b.label}": ${why}`);
  }
  return fromJSON(toJSON(series));
}

function unpack(code: string): { series: Series; preset: string } {
  if (code.length > MAX_CODE) throw new ShareError('the link is too long');
  const m = /^v(\d+)\.([A-Za-z0-9_-]+)$/.exec(code);
  if (!m) throw new ShareError('this is not a Draftbook share link');
  if (`v${m[1]}` !== SHARE_VERSION) throw new ShareError(`link format v${m[1]} is not supported by this version of Draftbook`);
  const bytes = fromBase64Url(m[2]);
  if (bytes.length < 5) throw new ShareError('the link is cut short');
  const body = bytes.subarray(0, -4);
  if (new DataView(bytes.buffer).getUint32(body.length) !== crc32(body)) {
    throw new ShareError('the checksum does not match, so the link was cut short or edited');
  }

  const r = new Reader(body);
  const head = r.byte();
  const format = head & 1 ? 5 : 3;
  const mode = MODES[(head >> 1) & 3];
  const active = head >> 3;
  if (!mode || active >= format) throw new ShareError('bad series header');
  const preset = r.pick(SHARE_PRESETS, 'preset');
  const base = buildPreset(r.pick(SHARE_PRESETS, 'preset'));
  const games = Array.from({ length: format }, (_, i): GameDraft => {
    const flags = r.byte();
    const winner = WINNERS[flags >> 1];
    if (winner === undefined) throw new ShareError(`G${i + 1}: bad result`);
    return { n: i + 1, blueTeam: flags & 1 ? 'away' : 'home', ...readDraft(r), winner };
  });

  const notes = r.text();
  const changed = r.byte();
  if (changed > 31) throw new ShareError('bad series header');
  const title = changed & 1 ? r.text() : base.title;
  const subtitle = changed & 2 ? r.text() : base.subtitle;
  const id = changed & 4 ? r.text() : base.id;
  const home = changed & 8 ? readProfile(r, 'home') : base.home;
  const away = changed & 16 ? readProfile(r, 'away') : base.away;

  const branches = r.list(MAX_BRANCHES, (): Branch => {
    const branchId = r.text();
    const label = r.text();
    const where = r.byte();
    const game = where & 7;
    if (where > 15 || game < 1 || game > format) throw new ShareError(`branch "${label}" is for a game this series does not have`);
    return { id: branchId, label, game, blueTeam: where & 8 ? 'away' : 'home', ...readDraft(r) };
  });
  if (!r.finished) {
    if (r.byte() !== ROLES_BEFORE_TAG) throw new ShareError('unexpected data after the series');
    const gameRb = readRolesBeforeList(r, games.length);
    const branchRb = readRolesBeforeList(r, branches.length);
    gameRb.forEach((rb, gi) => {
      games[gi] = { ...games[gi], rolesBefore: rb };
    });
    branchRb.forEach((rb, bi) => {
      branches[bi] = { ...branches[bi], rolesBefore: rb };
    });
  }
  if (!r.finished) throw new ShareError('unexpected data after the series');

  return { preset, series: verify({ version: 1, id, title, subtitle, format, mode, home, away, games, active, branches, notes }) };
}

export type ShareResult = { ok: true; series: Series; preset: string } | { ok: false; reason: string };

/** Decode an `s` value. Never throws: anything wrong with it comes back as a reason. */
export function decodeShare(code: string): ShareResult {
  try {
    return { ok: true, ...unpack(code) };
  } catch (e) {
    return { ok: false, reason: e instanceof ShareError || e instanceof DraftError ? e.message : 'the link is damaged' };
  }
}

/** The `s` value of a URL, from `#/sheet?s=` or else from `?s=`. */
export function shareCodeFrom(search: string, hash: string): string | null {
  const q = hash.indexOf('?');
  return (q < 0 ? null : new URLSearchParams(hash.slice(q + 1)).get('s')) ?? new URLSearchParams(search).get('s');
}

export interface ShareLink {
  url: string;
  /** Gameplan notes were cut to keep the link under `SHARE_URL_BUDGET`. */
  notesTrimmed: boolean;
  /** Labels of branches that no longer replay legally, and so were left out. */
  droppedBranches: string[];
}

/**
 * A link that reopens this series. `here` is the current page URL. Throws
 * ShareError when the draft on the board breaks the series' Fearless rules, or
 * when the series cannot fit in a link even without its notes.
 */
export function buildShareLink(series: Series, presetId: string, here: string, route: 'desk' | 'sheet' = 'desk'): ShareLink {
  const prefix = `${here.split(/[?#]/)[0]}${route === 'sheet' ? '#/sheet' : ''}?s=`;
  // A branch saved before an earlier game was redrafted may break Fearless now.
  const legal = (b: Branch) => b.game <= series.format && !draftProblem(series, b.game - 1, b.blueTeam, b.actions);
  const sent = { ...series, branches: series.branches.filter(legal) };
  const pack = (notes: string) => packShare({ ...sent, notes }, presetId);
  const fits = (code: string) => prefix.length + code.length < SHARE_URL_BUDGET;

  // Check everything but the notes, so an illegal draft always says why.
  const bare = pack('');
  if (!fits(bare)) throw new ShareError('this series is too large for a link. Use JSON → Download instead');
  const check = decodeShare(bare);
  if (!check.ok) throw new ShareError(check.reason);

  let notes = series.notes;
  let code = pack(notes);
  if (!fits(code)) {
    // Longest prefix that fits, counted in code points so no character is split.
    const chars = Array.from(notes);
    let lo = 0;
    let hi = chars.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (fits(pack(chars.slice(0, mid).join('')))) lo = mid;
      else hi = mid - 1;
    }
    notes = chars.slice(0, lo).join('');
    code = pack(notes);
  }
  return {
    url: prefix + code,
    notesTrimmed: notes !== series.notes,
    droppedBranches: series.branches.filter((b) => !legal(b)).map((b) => b.label),
  };
}
