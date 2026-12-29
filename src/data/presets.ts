import { createSeries, playGame, setActive } from '../engine/draft';
import { autoFill } from '../engine/macro';
import type { MacroDNA, Player, PoolEntry, PoolTier, Role, Series, TeamProfile } from '../engine/types';

/**
 * Curated SYNTHETIC pro-meta scrim scenarios. Team names other than Cloud9,
 * every player handle, pool, win rate and macro tendency are fictional and
 * hand-authored for demo purposes. No GRID or official player statistics.
 */

export const SYNTHETIC_NOTICE =
  'Curated synthetic pro-meta scrim scenario. Fictional handles and tendencies — not GRID or official match data.';

export const RIOT_LEGAL_NOTICE =
  "DRAFTBOOK isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.";

type P = [champ: string, tier: 'S' | 'C' | 'P', games: number, wr: number];
const T: Record<P[1], PoolTier> = { S: 'Signature', C: 'Comfort', P: 'Pocket' };

function player(handle: string, role: Role, pool: P[]): Player {
  return {
    handle,
    role,
    pool: pool.map(([champ, t, games, winRate]): PoolEntry => ({ champ, tier: T[t], games, winRate })),
  };
}

function dna(d: Omit<MacroDNA, 'notes'>, notes: string[]): MacroDNA {
  return { ...d, notes };
}

// ── Teams ───────────────────────────────────────────────────────────────────

export const CLOUD9: TeamProfile = {
  key: 'home',
  name: 'Cloud9',
  tag: 'C9',
  roster: [
    player('C9 Top', 'TOP', [['aatrox', 'S', 14, 64], ['ambessa', 'S', 11, 63], ['ksante', 'C', 9, 55], ['jax', 'C', 8, 62], ['camille', 'P', 4, 50], ['renekton', 'C', 6, 50]]),
    player('C9 Jungle', 'JGL', [['sejuani', 'S', 15, 66], ['vi', 'S', 12, 58], ['maokai', 'C', 8, 62], ['jarvan', 'C', 7, 57], ['poppy', 'P', 3, 67], ['viego', 'C', 6, 50]]),
    player('C9 Mid', 'MID', [['orianna', 'S', 16, 62], ['ahri', 'C', 10, 60], ['azir', 'S', 9, 66], ['syndra', 'C', 7, 57], ['viktor', 'C', 6, 50], ['sylas', 'P', 3, 33]]),
    player('C9 Bot', 'BOT', [['varus', 'S', 13, 61], ['jinx', 'C', 9, 55], ['aphelios', 'C', 8, 62], ['ezreal', 'C', 10, 60], ['smolder', 'P', 4, 50], ['ashe', 'C', 6, 66]]),
    player('C9 Support', 'SUP', [['rakan', 'S', 14, 64], ['rell', 'S', 12, 58], ['alistar', 'C', 9, 66], ['braum', 'C', 6, 50], ['thresh', 'C', 7, 57], ['leona', 'P', 3, 33]]),
  ],
  bans: {
    blue: [{ champ: 'kalista', rate: 58 }, { champ: 'skarner', rate: 44 }, { champ: 'azir', rate: 31 }],
    red: [{ champ: 'rumble', rate: 52 }, { champ: 'kalista', rate: 47 }, { champ: 'taliyah', rate: 30 }],
  },
  macro: dna(
    { grubsPrio: 61, firstDrakePrio: 55, laneSwap: 18, jgPathTop: 48, heraldToTower: 62 },
    ['Bot-side 2v2 prio into first drake', 'Sets vision early for the 20:00 Baron spawn'],
  ),
};

const APEX_LEGION: TeamProfile = {
  key: 'away',
  name: 'Apex Legion',
  tag: 'APX',
  roster: [
    player('Bastion', 'TOP', [['ksante', 'S', 17, 65], ['gnar', 'S', 12, 58], ['rumble', 'C', 9, 67], ['renekton', 'C', 7, 57], ['ornn', 'C', 6, 50], ['jayce', 'P', 3, 33]]),
    player('Wraithe', 'JGL', [['xinzhao', 'S', 15, 60], ['skarner', 'S', 13, 69], ['wukong', 'C', 8, 62], ['vi', 'C', 7, 57], ['leesin', 'C', 6, 50], ['jarvan', 'C', 5, 60], ['nidalee', 'P', 3, 67]]),
    player('Solace', 'MID', [['taliyah', 'S', 16, 69], ['azir', 'S', 14, 64], ['galio', 'C', 9, 55], ['syndra', 'C', 8, 50], ['hwei', 'C', 9, 66], ['aurora', 'C', 6, 50], ['leblanc', 'P', 4, 75]]),
    player('Kairo', 'BOT', [['kaisa', 'S', 18, 61], ['kalista', 'S', 14, 71], ['xayah', 'C', 9, 55], ['varus', 'C', 8, 62], ['ezreal', 'C', 10, 60], ['aphelios', 'C', 5, 40], ['zeri', 'P', 3, 67]]),
    player('Halberd', 'SUP', [['nautilus', 'S', 16, 62], ['alistar', 'S', 12, 66], ['rell', 'C', 9, 55], ['renata', 'C', 8, 62], ['rakan', 'C', 7, 57], ['leona', 'C', 5, 60], ['braum', 'P', 2, 50]]),
  ],
  bans: {
    blue: [{ champ: 'azir', rate: 62 }, { champ: 'rumble', rate: 48 }, { champ: 'skarner', rate: 41 }, { champ: 'kalista', rate: 33 }],
    red: [{ champ: 'kalista', rate: 55 }, { champ: 'azir', rate: 46 }, { champ: 'rumble', rate: 44 }, { champ: 'hwei', rate: 29 }],
  },
  macro: dna(
    { grubsPrio: 68, firstDrakePrio: 41, laneSwap: 22, jgPathTop: 64, heraldToTower: 57 },
    [
      'Wraithe full-clears top-to-bot in 64% of games; sets 8:00 grubs at 7:45',
      'Gives first drake to trade grubs ×3 — punish with bot 2v2 prio',
      'Lane-swaps when Kalista is on Blue side (22%)',
    ],
  ),
};

const VANGUARD_FIVE: TeamProfile = {
  key: 'away',
  name: 'Vanguard Five',
  tag: 'VG5',
  roster: [
    player('Ironclad', 'TOP', [['ksante', 'S', 15, 60], ['aatrox', 'C', 10, 60], ['ornn', 'C', 8, 62], ['gragas', 'C', 7, 57], ['sion', 'P', 3, 67]]),
    player('Mosswood', 'JGL', [['sejuani', 'S', 14, 64], ['maokai', 'S', 12, 66], ['poppy', 'C', 8, 62], ['jarvan', 'C', 7, 57], ['viego', 'P', 3, 33]]),
    player('Quill', 'MID', [['aurora', 'S', 13, 62], ['orianna', 'S', 15, 66], ['syndra', 'C', 8, 50], ['viktor', 'C', 9, 55], ['galio', 'P', 3, 67]]),
    player('Sable', 'BOT', [['varus', 'S', 16, 62], ['ashe', 'S', 11, 64], ['jhin', 'C', 8, 62], ['ezreal', 'C', 9, 55], ['jinx', 'P', 3, 33]]),
    player('Anvil', 'SUP', [['nautilus', 'S', 14, 57], ['thresh', 'S', 12, 66], ['braum', 'C', 8, 62], ['leona', 'C', 7, 57], ['alistar', 'C', 6, 50]]),
  ],
  bans: {
    blue: [{ champ: 'kalista', rate: 51 }, { champ: 'azir', rate: 47 }, { champ: 'vi', rate: 35 }],
    red: [{ champ: 'skarner', rate: 58 }, { champ: 'rumble', rate: 42 }, { champ: 'orianna', rate: 38 }],
  },
  macro: dna(
    { grubsPrio: 39, firstDrakePrio: 72, laneSwap: 9, jgPathTop: 31, heraldToTower: 44 },
    [
      'Bot-side drake team: 72% first drake, stacks Soul by 24 min',
      'Mosswood starts bot side and paths to drake at 5:00',
      'Rarely contests grubs — free top-side tempo for C9',
    ],
  ),
};

const IRONCLAD: TeamProfile = {
  key: 'away',
  name: 'Ironclad',
  tag: 'ICL',
  roster: [
    player('Rivet', 'TOP', [['ksante', 'S', 16, 63], ['ornn', 'S', 12, 58], ['rumble', 'C', 10, 60], ['gnar', 'C', 9, 56], ['gragas', 'C', 6, 50], ['sion', 'P', 3, 67]]),
    player('Harrow', 'JGL', [['skarner', 'S', 15, 67], ['wukong', 'S', 13, 62], ['xinzhao', 'C', 9, 56], ['leesin', 'C', 8, 50], ['nocturne', 'C', 6, 67], ['elise', 'P', 3, 33]]),
    player('Cinder', 'MID', [['taliyah', 'S', 15, 67], ['azir', 'S', 13, 62], ['aurora', 'C', 9, 56], ['hwei', 'C', 8, 62], ['galio', 'C', 7, 57], ['leblanc', 'P', 3, 67]]),
    player('Quarrel', 'BOT', [['kalista', 'S', 17, 65], ['kaisa', 'S', 14, 57], ['xayah', 'C', 9, 56], ['jhin', 'C', 7, 57], ['zeri', 'C', 6, 50], ['lucian', 'P', 3, 33]]),
    player('Gantry', 'SUP', [['nautilus', 'S', 16, 62], ['renata', 'S', 11, 64], ['leona', 'C', 9, 55], ['karma', 'C', 7, 57], ['bard', 'C', 5, 60], ['lulu', 'P', 2, 50]]),
  ],
  bans: {
    blue: [{ champ: 'azir', rate: 54 }, { champ: 'orianna', rate: 46 }, { champ: 'vi', rate: 33 }],
    red: [{ champ: 'kalista', rate: 49 }, { champ: 'rumble', rate: 43 }, { champ: 'rakan', rate: 36 }],
  },
  macro: dna(
    { grubsPrio: 57, firstDrakePrio: 63, laneSwap: 14, jgPathTop: 41, heraldToTower: 66 },
    ['Cinder roams bot off the first reset when Galio is up', 'Stacks drakes and fights late: weakest in the early game'],
  ),
};

const NORTHWIND: TeamProfile = {
  key: 'away',
  name: 'Northwind Academy',
  tag: 'NWA',
  roster: [
    player('Ridgeline', 'TOP', [['renekton', 'S', 10, 60], ['gnar', 'C', 8, 50], ['jayce', 'C', 6, 50]]),
    player('Thicket', 'JGL', [['leesin', 'S', 11, 64], ['xinzhao', 'C', 9, 55], ['elise', 'P', 3, 67]]),
    player('Ember', 'MID', [['leblanc', 'S', 12, 58], ['ahri', 'C', 9, 55], ['sylas', 'C', 7, 57]]),
    player('Volley', 'BOT', [['lucian', 'S', 13, 62], ['ezreal', 'C', 8, 50], ['kalista', 'C', 6, 66]]),
    player('Lantern', 'SUP', [['nami', 'S', 12, 66], ['karma', 'C', 9, 55], ['bard', 'P', 4, 50]]),
  ],
  bans: {
    blue: [{ champ: 'azir', rate: 40 }, { champ: 'skarner', rate: 35 }],
    red: [{ champ: 'kalista', rate: 45 }, { champ: 'rumble', rate: 30 }],
  },
  macro: dna(
    { grubsPrio: 52, firstDrakePrio: 50, laneSwap: 12, jgPathTop: 50, heraldToTower: 48 },
    ['Academy partner: early skirmish heavy, weak late macro'],
  ),
};

// ── Presets ─────────────────────────────────────────────────────────────────

function apexSeries(): Series {
  let s = createSeries({
    id: 'c9-vs-apx-bo5',
    title: 'Cloud9 vs Apex Legion',
    subtitle: 'Bo5 · Game 3 live · Hard Fearless',
    format: 5,
    mode: 'hard',
    home: CLOUD9,
    away: APEX_LEGION,
    firstBlue: 'home',
    notes:
      'G3 plan: deny Kairo the last hypercarries, take bot prio for drake 1, set 8:00 grubs at 7:45. Hold Azir/Aphelios ban for R-side G4. Baron setup at 20:00 with Rell/Sejuani-style engage.',
  });
  // Game 1 — C9 Blue. C9 win.
  s = playGame(s, 0, [
    'kalista', 'rumble', 'vi', 'azir', 'rell', 'ksante',
    'orianna', 'kaisa', 'xinzhao', 'sejuani', 'varus', 'taliyah',
    'alistar', 'jax', 'leona', 'aurora',
    'nautilus', 'rakan', 'ambessa', 'gnar',
  ], 'home');
  // Game 2 — C9 Red. Apex win.
  s = playGame(s, 1, [
    'azir', 'kalista', 'rumble', 'skarner', 'ezreal', 'hwei',
    'ksante', 'vi', 'ahri', 'wukong', 'xayah', 'rell',
    'jax', 'aurora', 'syndra', 'renekton',
    'jinx', 'renata', 'galio', 'aatrox',
  ], 'away');
  // Game 3 — C9 Blue, live: Phase-1 bans done, C9 on the clock for BP1.
  s = playGame(s, 2, ['kalista', 'azir', 'ezreal', 'rumble', 'skarner', 'hwei']);
  return setActive(s, 2);
}

function vanguardSeries(): Series {
  let s = createSeries({
    id: 'c9-vs-vg5-bo3',
    title: 'Cloud9 vs Vanguard Five',
    subtitle: 'Bo3 · Game 2 counter-pick prep · Hard Fearless',
    format: 3,
    mode: 'hard',
    home: CLOUD9,
    away: VANGUARD_FIVE,
    firstBlue: 'home',
    notes: 'Down 0-1. On Red side we hold last pick: keep a counter for Quill. Concede drake 1, trade 8:00 grubs ×3 and the 15:00 Herald top.',
  });
  s = playGame(s, 0, [
    'skarner', 'kalista', 'azir', 'vi', 'rumble', 'orianna',
    'xinzhao', 'aurora', 'ksante', 'taliyah', 'ezreal', 'sejuani',
    'rakan', 'rell', 'jax', 'ambessa',
    'nautilus', 'karma', 'gnar', 'varus',
  ], 'away');
  return setActive(s, 1);
}

function sandboxSeries(): Series {
  return createSeries({
    id: 'sandbox-bo5',
    title: 'Clean Slate Scrim Sandbox',
    subtitle: 'Bo5 · empty board · Hard Fearless',
    format: 5,
    mode: 'hard',
    home: CLOUD9,
    away: NORTHWIND,
    firstBlue: 'home',
  });
}

/**
 * Game 5 at 2–2. Games 1–4 used 40 different champions, so Hard Fearless has
 * locked 40 of 71 and Galio is the only Tier-1 pick left.
 */
function silverScrapesSeries(): Series {
  let s = createSeries({
    id: 'c9-vs-icl-bo5-g5',
    title: 'Cloud9 vs Ironclad',
    subtitle: 'Silver Scrapes · Bo5 Game 5 decider at 2–2 · Hard Fearless',
    format: 5,
    mode: 'hard',
    home: CLOUD9,
    away: IRONCLAD,
    firstBlue: 'home',
    notes:
      'Silver Scrapes, 2–2: open on Galio, the last Tier-1 and Cinder’s last Comfort mid. Take whichever of Renekton or Viego survives their double pick, hold BB4 for Bard, and force early-game fights before they scale.',
  });
  // Game 1 — C9 Blue. C9 win.
  s = playGame(s, 0, [
    'kalista', 'azir', 'rumble', 'vi', 'ksante', 'rell',
    'orianna', 'kaisa', 'xinzhao', 'sejuani', 'varus', 'taliyah',
    'alistar', 'leona', 'jax', 'renata',
    'nautilus', 'rakan', 'aatrox', 'gnar',
  ], 'home');
  // Game 2 — C9 Red. Ironclad win.
  s = playGame(s, 1, [
    'ambessa', 'aurora', 'maokai', 'wukong', 'jarvan', 'jinx',
    'kalista', 'vi', 'azir', 'skarner', 'rumble', 'ezreal',
    'braum', 'renata', 'alistar', 'gragas',
    'ksante', 'hwei', 'leona', 'rell',
  ], 'away');
  // Game 3 — C9 Blue. C9 win.
  s = playGame(s, 2, [
    'gragas', 'jax', 'zeri', 'aphelios', 'karma', 'jarvan',
    'ahri', 'xayah', 'wukong', 'maokai', 'jinx', 'aurora',
    'braum', 'leesin', 'syndra', 'viktor',
    'renata', 'alistar', 'ambessa', 'ornn',
  ], 'home');
  // Game 4 — C9 Red. Ironclad win, 2–2.
  s = playGame(s, 3, [
    'renekton', 'lucian', 'viego', 'bard', 'thresh', 'jayce',
    'zeri', 'jarvan', 'syndra', 'leesin', 'viktor', 'aphelios',
    'galio', 'ashe', 'nocturne', 'camille',
    'braum', 'karma', 'gragas', 'jax',
  ], 'away');
  // Game 5 — C9 Blue, live: Phase-1 bans done, C9 on the clock for BP1.
  s = playGame(s, 4, ['jhin', 'sylas', 'nocturne', 'poppy', 'yone', 'jayce']);
  return setActive(s, 4);
}

export interface Preset {
  id: string;
  label: string;
  build: () => Series;
}

export const PRESETS: Preset[] = [
  { id: 'c9-vs-apx-bo5', label: 'C9 Blue vs Apex Legion — Bo5 G3 live', build: apexSeries },
  { id: 'c9-vs-vg5-bo3', label: 'C9 Red vs Vanguard Five — Bo3 G2 prep', build: vanguardSeries },
  { id: 'sandbox-bo5', label: 'Clean Slate Bo5 Scrim Sandbox', build: sandboxSeries },
  // Append only: share links store a preset by its position in SHARE_PRESETS.
  { id: 'c9-vs-icl-bo5-g5', label: 'C9 vs Ironclad — Bo5 G5 Decider', build: silverScrapesSeries },
];

export function buildPreset(id: string): Series {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0];
  return p.build();
}

/**
 * `?demo=mid`: the Apex Bo5 with Game 3 auto-played by Draftbook's own top
 * recommendations through BP1 … RP4 (all 10 bans, 7 picks), so the charts,
 * radar and cohesion are populated and C9 is on the clock for BP4.
 */
export const DEMO_MID_STEPS = 11;

export function demoMidSeries(): Series {
  return autoFill(apexSeries(), DEMO_MID_STEPS);
}
