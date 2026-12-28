import type { Champion, CompTag, DamageType, Role } from '../engine/types';

/**
 * Curated pro-meta champion snapshot. All coaching metadata (spikes, objective
 * scores, tiers, synergies, counters) is hand-authored for DRAFTBOOK and is a
 * synthetic coaching model, not official Riot or GRID data. 100% offline.
 */

type Row = [
  id: string,
  name: string,
  roles: Role[],
  damage: DamageType,
  tags: CompTag[],
  spikes: [early: number, mid: number, late: number],
  grubs: number,
  drake: number,
  tier: 1 | 2 | 3,
  short?: string,
];

const ROWS: Row[] = [
  // ── Top ───────────────────────────────────────────────
  ['ksante', "K'Sante", ['TOP'], 'AD', ['Frontline', 'Engage'], [55, 70, 66], 62, 45, 1],
  ['rumble', 'Rumble', ['TOP', 'MID', 'JGL'], 'AP', ['Waveclear', 'Engage'], [72, 74, 55], 72, 62, 1],
  ['aatrox', 'Aatrox', ['TOP'], 'AD', ['Frontline', 'Splitpush'], [66, 72, 55], 66, 40, 1],
  ['ambessa', 'Ambessa', ['TOP'], 'AD', ['Engage', 'Splitpush'], [72, 72, 54], 70, 42, 1],
  ['gnar', 'Gnar', ['TOP'], 'AD', ['Engage', 'Frontline', 'Poke'], [60, 70, 66], 60, 44, 1],
  ['jax', 'Jax', ['TOP', 'JGL'], 'MIX', ['Splitpush', 'Pick'], [50, 70, 82], 55, 40, 1],
  ['renekton', 'Renekton', ['TOP'], 'AD', ['Engage', 'Frontline'], [82, 60, 38], 76, 42, 2],
  ['jayce', 'Jayce', ['TOP', 'MID'], 'AD', ['Poke', 'Waveclear'], [80, 66, 44], 70, 45, 2],
  ['camille', 'Camille', ['TOP'], 'AD', ['Splitpush', 'Pick'], [55, 72, 72], 52, 38, 2],
  ['ornn', 'Ornn', ['TOP'], 'MIX', ['Frontline', 'Engage'], [44, 70, 82], 40, 56, 2],
  ['gragas', 'Gragas', ['TOP', 'JGL', 'SUP'], 'AP', ['Engage', 'Frontline', 'Peel'], [60, 68, 56], 62, 60, 1],
  ['sion', 'Sion', ['TOP'], 'AD', ['Frontline', 'Engage'], [40, 66, 76], 36, 48, 3],
  ['fiora', 'Fiora', ['TOP'], 'AD', ['Splitpush'], [56, 70, 86], 42, 32, 3],
  ['malphite', 'Malphite', ['TOP', 'SUP'], 'AP', ['Engage', 'Frontline'], [40, 70, 74], 36, 46, 3],
  ['kennen', 'Kennen', ['TOP'], 'AP', ['Engage', 'Poke'], [62, 72, 60], 58, 46, 3],
  ['gwen', 'Gwen', ['TOP', 'JGL'], 'AP', ['Splitpush'], [48, 70, 80], 50, 40, 3],

  // ── Jungle ────────────────────────────────────────────
  ['sejuani', 'Sejuani', ['JGL'], 'AP', ['Engage', 'Frontline'], [56, 72, 62], 62, 66, 1],
  ['vi', 'Vi', ['JGL'], 'AD', ['Engage', 'Pick'], [72, 70, 50], 72, 66, 1],
  ['xinzhao', 'Xin Zhao', ['JGL'], 'AD', ['Engage'], [82, 66, 40], 82, 72, 1, 'Xin Zhao'],
  ['maokai', 'Maokai', ['JGL', 'SUP', 'TOP'], 'AP', ['Engage', 'Frontline', 'Peel'], [55, 70, 66], 58, 62, 1],
  ['skarner', 'Skarner', ['JGL', 'TOP'], 'MIX', ['Engage', 'Pick', 'Frontline'], [62, 72, 60], 68, 70, 1],
  ['wukong', 'Wukong', ['JGL', 'TOP'], 'AD', ['Engage', 'Frontline'], [60, 72, 64], 66, 62, 1],
  ['leesin', 'Lee Sin', ['JGL'], 'AD', ['Pick', 'Engage'], [82, 62, 38], 76, 70, 2, 'Lee Sin'],
  ['jarvan', 'Jarvan IV', ['JGL'], 'AD', ['Engage', 'Frontline'], [76, 68, 46], 76, 72, 2, 'Jarvan IV'],
  ['viego', 'Viego', ['JGL'], 'AD', ['Pick'], [60, 72, 72], 60, 60, 2],
  ['kindred', 'Kindred', ['JGL'], 'AD', ['Hypercarry', 'Poke'], [66, 68, 74], 60, 72, 2],
  ['poppy', 'Poppy', ['JGL', 'SUP', 'TOP'], 'AD', ['Peel', 'Engage', 'Frontline'], [66, 66, 54], 64, 64, 2],
  ['nidalee', 'Nidalee', ['JGL'], 'AP', ['Poke', 'Pick'], [84, 56, 34], 70, 72, 3],
  ['elise', 'Elise', ['JGL'], 'AP', ['Pick'], [84, 56, 30], 74, 66, 3],
  ['nocturne', 'Nocturne', ['JGL'], 'AD', ['Engage', 'Pick'], [52, 76, 60], 58, 54, 3],

  // ── Mid ───────────────────────────────────────────────
  ['azir', 'Azir', ['MID'], 'AP', ['Hypercarry', 'Waveclear', 'Engage'], [46, 66, 90], 48, 52, 1],
  ['orianna', 'Orianna', ['MID'], 'AP', ['Waveclear', 'Engage', 'Peel'], [56, 72, 76], 54, 58, 1],
  ['taliyah', 'Taliyah', ['MID', 'JGL'], 'AP', ['Waveclear', 'Pick'], [72, 72, 56], 74, 62, 1],
  ['ahri', 'Ahri', ['MID'], 'AP', ['Pick'], [62, 72, 60], 60, 56, 1],
  ['hwei', 'Hwei', ['MID', 'SUP'], 'AP', ['Poke', 'Waveclear', 'Pick'], [52, 72, 74], 50, 54, 1],
  ['galio', 'Galio', ['MID', 'SUP'], 'AP', ['Engage', 'Peel', 'Frontline'], [56, 72, 60], 58, 56, 1],
  ['aurora', 'Aurora', ['MID', 'TOP'], 'AP', ['Pick', 'Waveclear'], [62, 72, 68], 60, 52, 1],
  ['syndra', 'Syndra', ['MID'], 'AP', ['Pick', 'Waveclear'], [60, 74, 68], 54, 54, 2],
  ['corki', 'Corki', ['MID'], 'MIX', ['Poke', 'Waveclear'], [50, 72, 76], 48, 50, 2],
  ['sylas', 'Sylas', ['MID', 'JGL'], 'AP', ['Engage'], [56, 72, 62], 58, 52, 2],
  ['viktor', 'Viktor', ['MID'], 'AP', ['Waveclear', 'Poke'], [50, 70, 84], 46, 50, 2],
  ['leblanc', 'LeBlanc', ['MID'], 'AP', ['Pick'], [74, 68, 44], 64, 50, 2],
  ['yone', 'Yone', ['MID', 'TOP'], 'AD', ['Engage', 'Hypercarry'], [46, 70, 82], 50, 46, 2],
  ['tristana', 'Tristana', ['MID', 'BOT'], 'AD', ['Hypercarry', 'Waveclear'], [56, 70, 74], 58, 60, 2],
  ['ziggs', 'Ziggs', ['MID', 'BOT'], 'AP', ['Poke', 'Waveclear'], [56, 70, 72], 50, 60, 3],

  // ── Bot ───────────────────────────────────────────────
  ['kaisa', "Kai'Sa", ['BOT'], 'MIX', ['Hypercarry'], [50, 72, 80], 44, 66, 1],
  ['varus', 'Varus', ['BOT'], 'AD', ['Poke', 'Pick'], [58, 72, 68], 44, 64, 1],
  ['ezreal', 'Ezreal', ['BOT'], 'AD', ['Poke'], [60, 70, 62], 42, 62, 1],
  ['kalista', 'Kalista', ['BOT'], 'AD', ['Engage'], [82, 62, 44], 46, 86, 1],
  ['xayah', 'Xayah', ['BOT'], 'AD', ['Hypercarry', 'Peel'], [50, 70, 78], 40, 62, 2],
  ['jinx', 'Jinx', ['BOT'], 'AD', ['Hypercarry', 'Waveclear'], [40, 66, 90], 36, 58, 2],
  ['aphelios', 'Aphelios', ['BOT'], 'AD', ['Hypercarry', 'Waveclear'], [46, 70, 88], 38, 60, 2],
  ['zeri', 'Zeri', ['BOT'], 'AD', ['Hypercarry'], [40, 68, 88], 36, 58, 2],
  ['ashe', 'Ashe', ['BOT', 'SUP'], 'AD', ['Pick', 'Engage', 'Poke'], [56, 68, 68], 40, 62, 2],
  ['smolder', 'Smolder', ['BOT', 'MID'], 'MIX', ['Hypercarry', 'Poke'], [34, 66, 94], 34, 56, 2],
  ['lucian', 'Lucian', ['BOT', 'MID'], 'AD', ['Pick'], [80, 62, 44], 52, 76, 3],
  ['jhin', 'Jhin', ['BOT'], 'AD', ['Pick', 'Poke'], [56, 68, 64], 40, 60, 3],

  // ── Support ───────────────────────────────────────────
  ['rell', 'Rell', ['SUP', 'JGL'], 'AP', ['Engage', 'Frontline'], [60, 72, 60], 56, 66, 1],
  ['nautilus', 'Nautilus', ['SUP'], 'AP', ['Engage', 'Pick', 'Frontline'], [72, 68, 54], 56, 72, 1],
  ['rakan', 'Rakan', ['SUP'], 'AP', ['Engage', 'Peel'], [62, 72, 62], 54, 66, 1],
  ['alistar', 'Alistar', ['SUP'], 'AP', ['Engage', 'Peel', 'Frontline'], [62, 70, 60], 56, 70, 1],
  ['leona', 'Leona', ['SUP'], 'AP', ['Engage', 'Frontline'], [74, 66, 52], 52, 74, 2],
  ['braum', 'Braum', ['SUP'], 'UTIL', ['Peel', 'Frontline'], [62, 66, 66], 46, 66, 2],
  ['renata', 'Renata Glasc', ['SUP'], 'UTIL', ['Peel'], [56, 72, 72], 48, 64, 2, 'Renata'],
  ['thresh', 'Thresh', ['SUP'], 'UTIL', ['Pick', 'Peel'], [62, 68, 62], 52, 64, 2],
  ['karma', 'Karma', ['SUP', 'MID'], 'UTIL', ['Poke', 'Peel'], [72, 64, 50], 54, 66, 2],
  ['neeko', 'Neeko', ['SUP', 'MID'], 'AP', ['Engage', 'Pick'], [60, 72, 60], 54, 60, 2],
  ['lulu', 'Lulu', ['SUP'], 'UTIL', ['Peel'], [56, 68, 76], 44, 60, 3],
  ['nami', 'Nami', ['SUP'], 'UTIL', ['Peel', 'Poke'], [64, 68, 62], 46, 66, 3],
  ['milio', 'Milio', ['SUP'], 'UTIL', ['Peel'], [46, 68, 80], 42, 58, 3],
  ['bard', 'Bard', ['SUP'], 'UTIL', ['Pick'], [66, 68, 60], 58, 58, 3],
];

/** Symmetric pair synergies (both champions gain the bonus). */
const SYNERGY_PAIRS: [string, string][] = [
  ['kalista', 'renata'], ['kalista', 'alistar'], ['kalista', 'rell'], ['kalista', 'nautilus'],
  ['xayah', 'rakan'], ['ezreal', 'karma'], ['varus', 'ashe'], ['varus', 'alistar'],
  ['kaisa', 'nautilus'], ['kaisa', 'rell'], ['kaisa', 'alistar'], ['kaisa', 'leona'],
  ['jinx', 'lulu'], ['zeri', 'lulu'], ['zeri', 'milio'], ['aphelios', 'thresh'], ['aphelios', 'lulu'],
  ['smolder', 'milio'], ['lucian', 'nami'], ['lucian', 'braum'], ['jhin', 'ashe'],
  ['orianna', 'vi'], ['orianna', 'xinzhao'], ['orianna', 'jarvan'], ['orianna', 'wukong'], ['orianna', 'nocturne'],
  ['galio', 'nocturne'], ['galio', 'camille'], ['galio', 'jarvan'], ['galio', 'vi'],
  ['sejuani', 'ksante'], ['sejuani', 'yone'], ['sejuani', 'ahri'], ['sejuani', 'orianna'],
  ['azir', 'rell'], ['azir', 'sejuani'], ['azir', 'maokai'],
  ['taliyah', 'nidalee'], ['taliyah', 'xinzhao'], ['taliyah', 'ksante'],
  ['rumble', 'sejuani'], ['rumble', 'jarvan'], ['rumble', 'maokai'],
  ['yone', 'wukong'], ['yone', 'rakan'], ['jax', 'skarner'], ['jax', 'nautilus'],
  ['ambessa', 'skarner'], ['ambessa', 'vi'], ['ambessa', 'rell'],
  ['hwei', 'jayce'], ['hwei', 'varus'], ['hwei', 'ezreal'], ['corki', 'karma'], ['corki', 'jayce'],
  ['ahri', 'vi'], ['ahri', 'skarner'], ['syndra', 'leesin'], ['syndra', 'thresh'],
  ['aurora', 'skarner'], ['aurora', 'wukong'], ['viktor', 'maokai'], ['viktor', 'braum'],
  ['gnar', 'maokai'], ['gnar', 'wukong'], ['ornn', 'kaisa'], ['ornn', 'kindred'],
  ['gragas', 'kindred'], ['gragas', 'taliyah'], ['malphite', 'yone'], ['kennen', 'jarvan'],
  ['tristana', 'rell'], ['tristana', 'galio'], ['neeko', 'xinzhao'], ['poppy', 'kalista'],
];

/** [a, b] means a is strong into b (lane or fight). */
const COUNTER_PAIRS: [string, string][] = [
  ['fiora', 'ksante'], ['fiora', 'sion'], ['fiora', 'ornn'], ['jayce', 'sion'], ['jayce', 'ornn'],
  ['renekton', 'jayce'], ['renekton', 'aatrox'], ['kennen', 'gnar'], ['kennen', 'jax'], ['rumble', 'ksante'],
  ['rumble', 'sion'], ['aatrox', 'gragas'], ['malphite', 'aatrox'], ['malphite', 'yone'], ['jax', 'fiora'],
  ['jax', 'camille'], ['camille', 'ksante'], ['gnar', 'jax'], ['gwen', 'ksante'], ['ambessa', 'jayce'],
  ['poppy', 'vi'], ['poppy', 'xinzhao'], ['poppy', 'jarvan'], ['poppy', 'wukong'], ['leesin', 'kindred'],
  ['xinzhao', 'kindred'], ['xinzhao', 'nidalee'], ['vi', 'nidalee'], ['vi', 'viego'], ['sejuani', 'viego'],
  ['nidalee', 'sejuani'], ['elise', 'maokai'], ['skarner', 'kindred'], ['jarvan', 'viego'],
  ['leblanc', 'azir'], ['leblanc', 'viktor'], ['leblanc', 'hwei'], ['galio', 'leblanc'], ['galio', 'ahri'],
  ['galio', 'syndra'], ['syndra', 'ahri'], ['syndra', 'yone'], ['sylas', 'orianna'], ['sylas', 'hwei'],
  ['taliyah', 'azir'], ['corki', 'syndra'], ['aurora', 'galio'], ['yone', 'azir'], ['ahri', 'viktor'],
  ['kalista', 'ezreal'], ['kalista', 'jinx'], ['kalista', 'zeri'], ['lucian', 'jinx'], ['lucian', 'aphelios'],
  ['varus', 'smolder'], ['ezreal', 'smolder'], ['xayah', 'kalista'], ['jhin', 'smolder'], ['ashe', 'zeri'],
  ['braum', 'kalista'], ['braum', 'lucian'], ['nautilus', 'zeri'], ['nautilus', 'aphelios'], ['rell', 'kaisa'],
  ['leona', 'jinx'], ['alistar', 'kaisa'], ['renata', 'kalista'], ['renata', 'zeri'], ['thresh', 'smolder'],
  ['karma', 'leona'], ['karma', 'nautilus'], ['milio', 'nautilus'], ['lulu', 'kaisa'], ['rakan', 'aphelios'],
  ['neeko', 'jinx'], ['bard', 'aphelios'], ['nami', 'leona'], ['janna', 'rell'],
];

/**
 * Kits with a true-damage component. The share is a rough hand-authored
 * coaching estimate, not a measured stat. Champions not listed are 0.
 */
const TRUE_DAMAGE: Record<string, number> = {
  fiora: 0.3, // vitals
  ahri: 0.2, // Q return
  camille: 0.2, // empowered Q
  gwen: 0.1, // Q centre
  yone: 0.1, // E echo
  smolder: 0.1, // stacked Q burn
  corki: 0.1, // passive on attacks
  syndra: 0.05, // upgraded W
  ksante: 0.05, // All Out
};

function build(): Champion[] {
  const map = new Map<string, Champion>();
  for (const [id, name, roles, damage, tags, [early, mid, late], grubs, drake, tier, short] of ROWS) {
    map.set(id, {
      id,
      name,
      short: short ?? name,
      roles,
      damage,
      trueShare: TRUE_DAMAGE[id] ?? 0,
      tags,
      spikes: { early, mid, late },
      grubs,
      drake,
      tier,
      synergies: [],
      counters: [],
    });
  }
  for (const [a, b] of SYNERGY_PAIRS) {
    const ca = map.get(a);
    const cb = map.get(b);
    if (!ca || !cb) continue;
    if (!ca.synergies.includes(b)) ca.synergies.push(b);
    if (!cb.synergies.includes(a)) cb.synergies.push(a);
  }
  for (const [a, b] of COUNTER_PAIRS) {
    const ca = map.get(a);
    if (!ca || !map.has(b)) continue;
    if (!ca.counters.includes(b)) ca.counters.push(b);
  }
  return [...map.values()];
}

export const CHAMPIONS: readonly Champion[] = build();

export const CHAMPION_MAP: ReadonlyMap<string, Champion> = new Map(CHAMPIONS.map((c) => [c.id, c]));

export function champ(id: string): Champion {
  const c = CHAMPION_MAP.get(id);
  if (!c) throw new Error(`Unknown champion id "${id}"`);
  return c;
}

export function isChampion(id: unknown): id is string {
  return typeof id === 'string' && CHAMPION_MAP.has(id);
}
