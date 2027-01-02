#!/usr/bin/env node

// src/mcp/server.ts
import * as readline from "node:readline";

// src/data/backtestProof.ts
var BACKTEST_PROOF = {
  corpus: { series: 745, games: 1740, scoredPicks: 16430, scoredTeamSeries: 1402 },
  pickAccuracy: {
    eb: { rate: 65.8, ci: [65.1, 66.5] },
    meta: { rate: 64.7, ci: [63.9, 65.4] },
    history: { rate: 56.3, ci: [55.5, 57.1] },
    chance: { rate: 14.1 },
    historyLift: 9.5
  },
  fearless: { blind: 48, aware: 64.8, lift: 16.8 },
  survival: [
    { label: "SAFE", left: "4\u20135", rate: 39.9, ci: [38.3, 41.5], n: 3653 },
    { label: "WATCH", left: "3", rate: 52.3, ci: [50.7, 54], n: 3476 },
    { label: "PINCH RISK", left: "2", rate: 63.1, ci: [60.6, 65.4], n: 1527 },
    { label: "CRITICAL", left: "0\u20131", rate: 86.6, ci: [84.1, 88.9], n: 764 }
  ]
};

// src/data/champions.ts
var ROWS = [
  // ── Top ───────────────────────────────────────────────
  ["ksante", "K'Sante", ["TOP"], "AD", ["Frontline", "Engage"], [55, 70, 66], 62, 45, 1],
  ["rumble", "Rumble", ["TOP", "MID", "JGL"], "AP", ["Waveclear", "Engage"], [72, 74, 55], 72, 62, 1],
  ["aatrox", "Aatrox", ["TOP"], "AD", ["Frontline", "Splitpush"], [66, 72, 55], 66, 40, 1],
  ["ambessa", "Ambessa", ["TOP"], "AD", ["Engage", "Splitpush"], [72, 72, 54], 70, 42, 1],
  ["gnar", "Gnar", ["TOP"], "AD", ["Engage", "Frontline", "Poke"], [60, 70, 66], 60, 44, 1],
  ["jax", "Jax", ["TOP", "JGL"], "MIX", ["Splitpush", "Pick"], [50, 70, 82], 55, 40, 1],
  ["renekton", "Renekton", ["TOP"], "AD", ["Engage", "Frontline"], [82, 60, 38], 76, 42, 2],
  ["jayce", "Jayce", ["TOP", "MID"], "AD", ["Poke", "Waveclear"], [80, 66, 44], 70, 45, 2],
  ["camille", "Camille", ["TOP"], "AD", ["Splitpush", "Pick"], [55, 72, 72], 52, 38, 2],
  ["ornn", "Ornn", ["TOP"], "MIX", ["Frontline", "Engage"], [44, 70, 82], 40, 56, 2],
  ["gragas", "Gragas", ["TOP", "JGL", "SUP"], "AP", ["Engage", "Frontline", "Peel"], [60, 68, 56], 62, 60, 1],
  ["sion", "Sion", ["TOP"], "AD", ["Frontline", "Engage"], [40, 66, 76], 36, 48, 3],
  ["fiora", "Fiora", ["TOP"], "AD", ["Splitpush"], [56, 70, 86], 42, 32, 3],
  ["malphite", "Malphite", ["TOP", "SUP"], "AP", ["Engage", "Frontline"], [40, 70, 74], 36, 46, 3],
  ["kennen", "Kennen", ["TOP"], "AP", ["Engage", "Poke"], [62, 72, 60], 58, 46, 3],
  ["gwen", "Gwen", ["TOP", "JGL"], "AP", ["Splitpush"], [48, 70, 80], 50, 40, 3],
  // ── Jungle ────────────────────────────────────────────
  ["sejuani", "Sejuani", ["JGL"], "AP", ["Engage", "Frontline"], [56, 72, 62], 62, 66, 1],
  ["vi", "Vi", ["JGL"], "AD", ["Engage", "Pick"], [72, 70, 50], 72, 66, 1],
  ["xinzhao", "Xin Zhao", ["JGL"], "AD", ["Engage"], [82, 66, 40], 82, 72, 1, "Xin Zhao"],
  ["maokai", "Maokai", ["JGL", "SUP", "TOP"], "AP", ["Engage", "Frontline", "Peel"], [55, 70, 66], 58, 62, 1],
  ["skarner", "Skarner", ["JGL", "TOP"], "MIX", ["Engage", "Pick", "Frontline"], [62, 72, 60], 68, 70, 1],
  ["wukong", "Wukong", ["JGL", "TOP"], "AD", ["Engage", "Frontline"], [60, 72, 64], 66, 62, 1],
  ["leesin", "Lee Sin", ["JGL"], "AD", ["Pick", "Engage"], [82, 62, 38], 76, 70, 2, "Lee Sin"],
  ["jarvan", "Jarvan IV", ["JGL"], "AD", ["Engage", "Frontline"], [76, 68, 46], 76, 72, 2, "Jarvan IV"],
  ["viego", "Viego", ["JGL"], "AD", ["Pick"], [60, 72, 72], 60, 60, 2],
  ["kindred", "Kindred", ["JGL"], "AD", ["Hypercarry", "Poke"], [66, 68, 74], 60, 72, 2],
  ["poppy", "Poppy", ["JGL", "SUP", "TOP"], "AD", ["Peel", "Engage", "Frontline"], [66, 66, 54], 64, 64, 2],
  ["nidalee", "Nidalee", ["JGL"], "AP", ["Poke", "Pick"], [84, 56, 34], 70, 72, 3],
  ["elise", "Elise", ["JGL"], "AP", ["Pick"], [84, 56, 30], 74, 66, 3],
  ["nocturne", "Nocturne", ["JGL"], "AD", ["Engage", "Pick"], [52, 76, 60], 58, 54, 3],
  // ── Mid ───────────────────────────────────────────────
  ["azir", "Azir", ["MID"], "AP", ["Hypercarry", "Waveclear", "Engage"], [46, 66, 90], 48, 52, 1],
  ["orianna", "Orianna", ["MID"], "AP", ["Waveclear", "Engage", "Peel"], [56, 72, 76], 54, 58, 1],
  ["taliyah", "Taliyah", ["MID", "JGL"], "AP", ["Waveclear", "Pick"], [72, 72, 56], 74, 62, 1],
  ["ahri", "Ahri", ["MID"], "AP", ["Pick"], [62, 72, 60], 60, 56, 1],
  ["hwei", "Hwei", ["MID", "SUP"], "AP", ["Poke", "Waveclear", "Pick"], [52, 72, 74], 50, 54, 1],
  ["galio", "Galio", ["MID", "SUP"], "AP", ["Engage", "Peel", "Frontline"], [56, 72, 60], 58, 56, 1],
  ["aurora", "Aurora", ["MID", "TOP"], "AP", ["Pick", "Waveclear"], [62, 72, 68], 60, 52, 1],
  ["syndra", "Syndra", ["MID"], "AP", ["Pick", "Waveclear"], [60, 74, 68], 54, 54, 2],
  ["corki", "Corki", ["MID"], "MIX", ["Poke", "Waveclear"], [50, 72, 76], 48, 50, 2],
  ["sylas", "Sylas", ["MID", "JGL"], "AP", ["Engage"], [56, 72, 62], 58, 52, 2],
  ["viktor", "Viktor", ["MID"], "AP", ["Waveclear", "Poke"], [50, 70, 84], 46, 50, 2],
  ["leblanc", "LeBlanc", ["MID"], "AP", ["Pick"], [74, 68, 44], 64, 50, 2],
  ["yone", "Yone", ["MID", "TOP"], "AD", ["Engage", "Hypercarry"], [46, 70, 82], 50, 46, 2],
  ["tristana", "Tristana", ["MID", "BOT"], "AD", ["Hypercarry", "Waveclear"], [56, 70, 74], 58, 60, 2],
  ["ziggs", "Ziggs", ["MID", "BOT"], "AP", ["Poke", "Waveclear"], [56, 70, 72], 50, 60, 3],
  // ── Bot ───────────────────────────────────────────────
  ["kaisa", "Kai'Sa", ["BOT"], "MIX", ["Hypercarry"], [50, 72, 80], 44, 66, 1],
  ["varus", "Varus", ["BOT"], "AD", ["Poke", "Pick"], [58, 72, 68], 44, 64, 1],
  ["ezreal", "Ezreal", ["BOT"], "AD", ["Poke"], [60, 70, 62], 42, 62, 1],
  ["kalista", "Kalista", ["BOT"], "AD", ["Engage"], [82, 62, 44], 46, 86, 1],
  ["xayah", "Xayah", ["BOT"], "AD", ["Hypercarry", "Peel"], [50, 70, 78], 40, 62, 2],
  ["jinx", "Jinx", ["BOT"], "AD", ["Hypercarry", "Waveclear"], [40, 66, 90], 36, 58, 2],
  ["aphelios", "Aphelios", ["BOT"], "AD", ["Hypercarry", "Waveclear"], [46, 70, 88], 38, 60, 2],
  ["zeri", "Zeri", ["BOT"], "AD", ["Hypercarry"], [40, 68, 88], 36, 58, 2],
  ["ashe", "Ashe", ["BOT", "SUP"], "AD", ["Pick", "Engage", "Poke"], [56, 68, 68], 40, 62, 2],
  ["smolder", "Smolder", ["BOT", "MID"], "MIX", ["Hypercarry", "Poke"], [34, 66, 94], 34, 56, 2],
  ["lucian", "Lucian", ["BOT", "MID"], "AD", ["Pick"], [80, 62, 44], 52, 76, 3],
  ["jhin", "Jhin", ["BOT"], "AD", ["Pick", "Poke"], [56, 68, 64], 40, 60, 3],
  // ── Support ───────────────────────────────────────────
  ["rell", "Rell", ["SUP", "JGL"], "AP", ["Engage", "Frontline"], [60, 72, 60], 56, 66, 1],
  ["nautilus", "Nautilus", ["SUP"], "AP", ["Engage", "Pick", "Frontline"], [72, 68, 54], 56, 72, 1],
  ["rakan", "Rakan", ["SUP"], "AP", ["Engage", "Peel"], [62, 72, 62], 54, 66, 1],
  ["alistar", "Alistar", ["SUP"], "AP", ["Engage", "Peel", "Frontline"], [62, 70, 60], 56, 70, 1],
  ["leona", "Leona", ["SUP"], "AP", ["Engage", "Frontline"], [74, 66, 52], 52, 74, 2],
  ["braum", "Braum", ["SUP"], "UTIL", ["Peel", "Frontline"], [62, 66, 66], 46, 66, 2],
  ["renata", "Renata Glasc", ["SUP"], "UTIL", ["Peel"], [56, 72, 72], 48, 64, 2, "Renata"],
  ["thresh", "Thresh", ["SUP"], "UTIL", ["Pick", "Peel"], [62, 68, 62], 52, 64, 2],
  ["karma", "Karma", ["SUP", "MID"], "UTIL", ["Poke", "Peel"], [72, 64, 50], 54, 66, 2],
  ["neeko", "Neeko", ["SUP", "MID"], "AP", ["Engage", "Pick"], [60, 72, 60], 54, 60, 2],
  ["lulu", "Lulu", ["SUP"], "UTIL", ["Peel"], [56, 68, 76], 44, 60, 3],
  ["nami", "Nami", ["SUP"], "UTIL", ["Peel", "Poke"], [64, 68, 62], 46, 66, 3],
  ["milio", "Milio", ["SUP"], "UTIL", ["Peel"], [46, 68, 80], 42, 58, 3],
  ["bard", "Bard", ["SUP"], "UTIL", ["Pick"], [66, 68, 60], 58, 58, 3]
];
var SYNERGY_PAIRS = [
  ["kalista", "renata"],
  ["kalista", "alistar"],
  ["kalista", "rell"],
  ["kalista", "nautilus"],
  ["xayah", "rakan"],
  ["ezreal", "karma"],
  ["varus", "ashe"],
  ["varus", "alistar"],
  ["kaisa", "nautilus"],
  ["kaisa", "rell"],
  ["kaisa", "alistar"],
  ["kaisa", "leona"],
  ["jinx", "lulu"],
  ["zeri", "lulu"],
  ["zeri", "milio"],
  ["aphelios", "thresh"],
  ["aphelios", "lulu"],
  ["smolder", "milio"],
  ["lucian", "nami"],
  ["lucian", "braum"],
  ["jhin", "ashe"],
  ["orianna", "vi"],
  ["orianna", "xinzhao"],
  ["orianna", "jarvan"],
  ["orianna", "wukong"],
  ["orianna", "nocturne"],
  ["galio", "nocturne"],
  ["galio", "camille"],
  ["galio", "jarvan"],
  ["galio", "vi"],
  ["sejuani", "ksante"],
  ["sejuani", "yone"],
  ["sejuani", "ahri"],
  ["sejuani", "orianna"],
  ["azir", "rell"],
  ["azir", "sejuani"],
  ["azir", "maokai"],
  ["taliyah", "nidalee"],
  ["taliyah", "xinzhao"],
  ["taliyah", "ksante"],
  ["rumble", "sejuani"],
  ["rumble", "jarvan"],
  ["rumble", "maokai"],
  ["yone", "wukong"],
  ["yone", "rakan"],
  ["jax", "skarner"],
  ["jax", "nautilus"],
  ["ambessa", "skarner"],
  ["ambessa", "vi"],
  ["ambessa", "rell"],
  ["hwei", "jayce"],
  ["hwei", "varus"],
  ["hwei", "ezreal"],
  ["corki", "karma"],
  ["corki", "jayce"],
  ["ahri", "vi"],
  ["ahri", "skarner"],
  ["syndra", "leesin"],
  ["syndra", "thresh"],
  ["aurora", "skarner"],
  ["aurora", "wukong"],
  ["viktor", "maokai"],
  ["viktor", "braum"],
  ["gnar", "maokai"],
  ["gnar", "wukong"],
  ["ornn", "kaisa"],
  ["ornn", "kindred"],
  ["gragas", "kindred"],
  ["gragas", "taliyah"],
  ["malphite", "yone"],
  ["kennen", "jarvan"],
  ["tristana", "rell"],
  ["tristana", "galio"],
  ["neeko", "xinzhao"],
  ["poppy", "kalista"]
];
var COUNTER_PAIRS = [
  ["fiora", "ksante"],
  ["fiora", "sion"],
  ["fiora", "ornn"],
  ["jayce", "sion"],
  ["jayce", "ornn"],
  ["renekton", "jayce"],
  ["renekton", "aatrox"],
  ["kennen", "gnar"],
  ["kennen", "jax"],
  ["rumble", "ksante"],
  ["rumble", "sion"],
  ["aatrox", "gragas"],
  ["malphite", "aatrox"],
  ["malphite", "yone"],
  ["jax", "fiora"],
  ["jax", "camille"],
  ["camille", "ksante"],
  ["gnar", "jax"],
  ["gwen", "ksante"],
  ["ambessa", "jayce"],
  ["poppy", "vi"],
  ["poppy", "xinzhao"],
  ["poppy", "jarvan"],
  ["poppy", "wukong"],
  ["leesin", "kindred"],
  ["xinzhao", "kindred"],
  ["xinzhao", "nidalee"],
  ["vi", "nidalee"],
  ["vi", "viego"],
  ["sejuani", "viego"],
  ["nidalee", "sejuani"],
  ["elise", "maokai"],
  ["skarner", "kindred"],
  ["jarvan", "viego"],
  ["leblanc", "azir"],
  ["leblanc", "viktor"],
  ["leblanc", "hwei"],
  ["galio", "leblanc"],
  ["galio", "ahri"],
  ["galio", "syndra"],
  ["syndra", "ahri"],
  ["syndra", "yone"],
  ["sylas", "orianna"],
  ["sylas", "hwei"],
  ["taliyah", "azir"],
  ["corki", "syndra"],
  ["aurora", "galio"],
  ["yone", "azir"],
  ["ahri", "viktor"],
  ["kalista", "ezreal"],
  ["kalista", "jinx"],
  ["kalista", "zeri"],
  ["lucian", "jinx"],
  ["lucian", "aphelios"],
  ["varus", "smolder"],
  ["ezreal", "smolder"],
  ["xayah", "kalista"],
  ["jhin", "smolder"],
  ["ashe", "zeri"],
  ["braum", "kalista"],
  ["braum", "lucian"],
  ["nautilus", "zeri"],
  ["nautilus", "aphelios"],
  ["rell", "kaisa"],
  ["leona", "jinx"],
  ["alistar", "kaisa"],
  ["renata", "kalista"],
  ["renata", "zeri"],
  ["thresh", "smolder"],
  ["karma", "leona"],
  ["karma", "nautilus"],
  ["milio", "nautilus"],
  ["lulu", "kaisa"],
  ["rakan", "aphelios"],
  ["neeko", "jinx"],
  ["bard", "aphelios"],
  ["nami", "leona"],
  ["janna", "rell"]
];
var TRUE_DAMAGE = {
  fiora: 0.3,
  // vitals
  ahri: 0.2,
  // Q return
  camille: 0.2,
  // empowered Q
  gwen: 0.1,
  // Q centre
  yone: 0.1,
  // E echo
  smolder: 0.1,
  // stacked Q burn
  corki: 0.1,
  // passive on attacks
  syndra: 0.05,
  // upgraded W
  ksante: 0.05
  // All Out
};
function build() {
  const map = /* @__PURE__ */ new Map();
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
      counters: []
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
var CHAMPIONS = build();
var CHAMPION_MAP = new Map(CHAMPIONS.map((c) => [c.id, c]));
function champ(id) {
  const c = CHAMPION_MAP.get(id);
  if (!c) throw new Error(`Unknown champion id "${id}"`);
  return c;
}
function isChampion(id) {
  return typeof id === "string" && CHAMPION_MAP.has(id);
}

// src/engine/types.ts
var ROLES = ["TOP", "JGL", "MID", "BOT", "SUP"];
var ROLE_NAMES = {
  TOP: "Top",
  JGL: "Jungle",
  MID: "Mid",
  BOT: "Bot",
  SUP: "Support"
};

// src/engine/flex.ts
function seatPick(roles, champId) {
  return seatInRoles(roles, champId, champ(champId).roles);
}
function seatInRoles(roles, champId, firstRoles) {
  const takenBy = /* @__PURE__ */ new Map();
  const queue = [{ id: champId, leaves: null }];
  for (let k = 0; k < queue.length; k++) {
    for (const r of k === 0 ? firstRoles : champ(queue[k].id).roles) {
      if (takenBy.has(r)) continue;
      takenBy.set(r, queue[k]);
      const holder = roles[r];
      if (!holder) {
        const out = { ...roles };
        for (let at = r; at; at = takenBy.get(at).leaves) out[at] = takenBy.get(at).id;
        return out;
      }
      if (champ(holder).roles.includes(r)) queue.push({ id: holder, leaves: r });
    }
  }
  return null;
}
function previewFlex(roles, champId) {
  const listed = champ(champId).roles;
  const possibleRoles = ROLES.filter((role) => listed.includes(role) && seatInRoles(roles, champId, [role]));
  return {
    champ: champId,
    ambiguous: possibleRoles.length > 1,
    possibleRoles,
    ...possibleRoles.length === 1 ? { resolvedRole: possibleRoles[0] } : {}
  };
}
var CONCEALMENT_POINTS = 5;
function concealment(step, roles, champId) {
  if (step?.phase !== "Pick Phase 1") return null;
  const { ambiguous, possibleRoles } = previewFlex(roles, champId);
  return ambiguous ? `Flex hides ${possibleRoles.join("/")} until Phase 2` : null;
}

// src/engine/draft.ts
var DraftError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "DraftError";
  }
};
var RAW_SEQUENCE = [
  ["blue", "ban", "BB1"],
  ["red", "ban", "RB1"],
  ["blue", "ban", "BB2"],
  ["red", "ban", "RB2"],
  ["blue", "ban", "BB3"],
  ["red", "ban", "RB3"],
  ["blue", "pick", "BP1"],
  ["red", "pick", "RP1"],
  ["red", "pick", "RP2"],
  ["blue", "pick", "BP2"],
  ["blue", "pick", "BP3"],
  ["red", "pick", "RP3"],
  ["red", "ban", "RB4"],
  ["blue", "ban", "BB4"],
  ["red", "ban", "RB5"],
  ["blue", "ban", "BB5"],
  ["red", "pick", "RP4"],
  ["blue", "pick", "BP4"],
  ["blue", "pick", "BP5"],
  ["red", "pick", "RP5"]
];
function phaseOf(i) {
  if (i < 6) return "Ban Phase 1";
  if (i < 12) return "Pick Phase 1";
  if (i < 16) return "Ban Phase 2";
  return "Pick Phase 2";
}
var DRAFT_SEQUENCE = RAW_SEQUENCE.map(([side, kind, label], index) => ({
  index,
  side,
  kind,
  label,
  phase: phaseOf(index)
}));
var DRAFT_LENGTH = DRAFT_SEQUENCE.length;
function currentStep(game) {
  return DRAFT_SEQUENCE[game.actions.length] ?? null;
}
function isComplete(game) {
  return game.actions.length >= DRAFT_LENGTH;
}
var other = (t) => t === "home" ? "away" : "home";
var otherSide = (s) => s === "blue" ? "red" : "blue";
function teamOnSide(game, side) {
  return side === "blue" ? game.blueTeam : other(game.blueTeam);
}
function sideOfTeam(game, team) {
  return game.blueTeam === team ? "blue" : "red";
}
function teamProfile(series, team) {
  return team === "home" ? series.home : series.away;
}
function activeGame(series) {
  return series.games[series.active];
}
function emptyGame(n, blueTeam) {
  return { n, blueTeam, actions: [], roles: { blue: {}, red: {} }, winner: null };
}
function gamePicks(game) {
  const out = { blue: [], red: [] };
  game.actions.forEach((id, i) => {
    const s = DRAFT_SEQUENCE[i];
    if (s.kind === "pick") out[s.side].push(id);
  });
  return out;
}
function gameBans(game) {
  const out = { blue: [], red: [] };
  game.actions.forEach((id, i) => {
    const s = DRAFT_SEQUENCE[i];
    if (s.kind === "ban") out[s.side].push(id);
  });
  return out;
}
function picksByTeam(game, team) {
  return gamePicks(game)[sideOfTeam(game, team)];
}
function fearlessLocks(series, gi, team) {
  const out = /* @__PURE__ */ new Map();
  if (series.mode === "standard") return out;
  for (let k = 0; k < gi && k < series.games.length; k++) {
    const g = series.games[k];
    const picks = gamePicks(g);
    for (const side of ["blue", "red"]) {
      const by = teamOnSide(g, side);
      if (series.mode === "soft" && by !== team) continue;
      for (const id of picks[side]) if (!out.has(id)) out.set(id, { game: g.n, by });
    }
  }
  return out;
}
function lockOn(series, gi, actor, kind, champId) {
  return fearlessLocks(series, gi, kind === "pick" ? actor : other(actor)).get(champId);
}
function fearlessConflicts(series) {
  return series.games.flatMap(
    (g, gi) => g.actions.flatMap((champId, i) => {
      const { side, kind } = DRAFT_SEQUENCE[i];
      const lock = lockOn(series, gi, teamOnSide(g, side), kind, champId);
      return lock ? [{ champ: champId, lockedIn: lock.game, by: lock.by, usedIn: g.n, kind }] : [];
    })
  );
}
function laterUse(series, gi, team, champId) {
  if (series.mode === "standard") return null;
  for (const g of series.games.slice(gi + 1)) {
    const i = g.actions.indexOf(champId);
    if (i < 0) continue;
    const { side, kind } = DRAFT_SEQUENCE[i];
    const actor = teamOnSide(g, side);
    const needs = kind === "pick" ? actor : other(actor);
    if (series.mode === "hard" || needs === team) return { champ: champId, lockedIn: series.games[gi].n, by: team, usedIn: g.n, kind };
  }
  return null;
}
var RefusalError = class extends DraftError {
  title;
  lines;
  hint;
  constructor(title, lines, hint) {
    super(`${title}: ${lines.join("; ")}`);
    this.name = "RefusalError";
    this.title = title;
    this.lines = lines;
    this.hint = hint;
  }
};
var FearlessConflictError = class extends RefusalError {
  conflicts;
  constructor(title, lines, hint, conflicts) {
    super(title, lines, hint);
    this.name = "FearlessConflictError";
    this.conflicts = conflicts;
  }
};
var MODE_NAMES = { hard: "Hard Fearless", soft: "Soft Fearless", standard: "Standard" };
var gameList = (games) => {
  const names = [...games].sort((a, b) => a - b).map((n) => `G${n}`);
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};
function describeSwitch(series, conflicts) {
  const soft = series.mode === "soft";
  const rows = /* @__PURE__ */ new Map();
  for (const c of conflicts) {
    const key = soft ? `${c.by}:${c.champ}` : c.champ;
    const row = rows.get(key) ?? { champ: c.champ, by: c.by, picked: /* @__PURE__ */ new Set(), banned: /* @__PURE__ */ new Set() };
    row.picked.add(c.lockedIn);
    (c.kind === "pick" ? row.picked : row.banned).add(c.usedIn);
    rows.set(key, row);
  }
  return [...rows.values()].map((r) => {
    const name = champ(r.champ).name;
    const when = `${r.picked.size === 2 ? "both " : ""}${gameList(r.picked)}`;
    const played = soft ? `${teamProfile(series, r.by).tag} played ${name} in ${when}` : `${name} played in ${when}`;
    if (!r.banned.size) return played;
    const banner = soft ? `${teamProfile(series, other(r.by)).tag} banned it` : "banned";
    return `${played}, ${banner} in ${gameList(r.banned)}`;
  });
}
function canAct(series, champId) {
  if (!isChampion(champId)) return { ok: false, reason: `Unknown champion "${champId}"` };
  const g = activeGame(series);
  const step = currentStep(g);
  if (!step) return { ok: false, reason: `Game ${g.n} draft is complete` };
  if (g.actions.includes(champId)) return { ok: false, reason: `${champ(champId).name} already used in Game ${g.n}` };
  const actor = teamOnSide(g, step.side);
  const lock = lockOn(series, series.active, actor, step.kind, champId);
  if (lock) {
    const why = step.kind === "pick" ? `is Fearless-locked (picked in G${lock.game})` : "is already Fearless-locked for the opponent";
    return { ok: false, reason: `${champ(champId).name} ${why}` };
  }
  const later = step.kind === "pick" ? laterUse(series, series.active, actor, champId) : null;
  if (later) {
    const why = `is already ${later.kind === "pick" ? "picked" : "banned"} in G${later.usedIn}, so G${g.n} cannot take it`;
    return { ok: false, reason: `${champ(champId).name} ${why}` };
  }
  return { ok: true };
}
function autoRole(map, champId) {
  const c = champ(champId);
  for (const r of c.roles) if (!map[r]) return r;
  for (const r of ROLES) if (!map[r]) return r;
  throw new DraftError("No open role left on this side");
}
function roleOf(map, champId) {
  for (const r of ROLES) if (map[r] === champId) return r;
  return null;
}
function placePick(map, champId) {
  return seatPick(map, champId) ?? { ...map, [autoRole(map, champId)]: champId };
}
var autoLineup = (picks) => picks.reduce(placePick, {});
var sameRoles = (a, b) => ROLES.every((r) => a[r] === b[r]);
var rolesBeforeField = (kept) => kept && Object.keys(kept).length ? { rolesBefore: { ...kept } } : {};
function cloneGame(g) {
  return {
    ...g,
    actions: [...g.actions],
    roles: { blue: { ...g.roles.blue }, red: { ...g.roles.red } },
    ...rolesBeforeField(g.rolesBefore)
  };
}
function withGame(series, gi, fn) {
  const games = series.games.map((g, i) => i === gi ? fn(cloneGame(g)) : g);
  return { ...series, games };
}
function act(series, champId) {
  const check = canAct(series, champId);
  if (!check.ok) throw new DraftError(check.reason ?? "Illegal action");
  return withGame(series, series.active, (g) => {
    const step = DRAFT_SEQUENCE[g.actions.length];
    if (step.kind === "pick") {
      const before = g.roles[step.side];
      if (!sameRoles(before, autoLineup(gamePicks(g)[step.side]))) g.rolesBefore = { ...g.rolesBefore, [step.index]: before };
      g.roles[step.side] = placePick(before, champId);
    }
    g.actions.push(champId);
    return g;
  });
}
function setMode(series, mode) {
  const next = { ...series, mode };
  const conflicts = fearlessConflicts(next);
  if (conflicts.length) {
    const hint = `Still on ${MODE_NAMES[series.mode]}. Redraft the later game to switch.`;
    throw new FearlessConflictError(`Cannot switch to ${MODE_NAMES[mode]}`, describeSwitch(next, conflicts), hint, conflicts);
  }
  return next;
}
function setActive(series, gi) {
  if (gi < 0 || gi >= series.games.length) throw new DraftError(`No game ${gi + 1} in this series`);
  return { ...series, active: gi };
}
function setWinner(series, gi, winner) {
  const g = series.games[gi];
  if (winner && !isComplete(g)) throw new DraftError("Finish the draft before recording a result");
  return withGame(series, gi, (x) => ({ ...x, winner }));
}
function seriesScore(series) {
  const s = { home: 0, away: 0 };
  for (const g of series.games) if (g.winner) s[g.winner]++;
  return s;
}
var MAX_BRANCHES = 4;
function saveBranch(series, label) {
  if (series.branches.length >= MAX_BRANCHES) throw new DraftError(`Up to ${MAX_BRANCHES} branches can be saved`);
  const g = activeGame(series);
  const next = series.branches.reduce((m, b) => Math.max(m, Number(b.id.replace(/\D/g, "")) || 0), 0) + 1;
  const branch = {
    id: `br-${next}`,
    label: label.trim() || `Branch ${String.fromCharCode(64 + next)}`,
    game: g.n,
    blueTeam: g.blueTeam,
    actions: [...g.actions],
    roles: { blue: { ...g.roles.blue }, red: { ...g.roles.red } },
    ...rolesBeforeField(g.rolesBefore)
  };
  return { ...series, branches: [...series.branches, branch] };
}
function createSeries(init) {
  const first = init.firstBlue ?? "home";
  const games = [];
  for (let i = 0; i < init.format; i++) games.push(emptyGame(i + 1, i % 2 === 0 ? first : other(first)));
  return {
    version: 1,
    id: init.id,
    title: init.title,
    subtitle: init.subtitle ?? "",
    format: init.format,
    mode: init.mode ?? "hard",
    home: init.home,
    away: init.away,
    games,
    active: 0,
    branches: [],
    notes: init.notes ?? ""
  };
}
function playGame(series, gi, actions, winner = null) {
  let s = setActive(series, gi);
  s = withGame(s, gi, (g) => emptyGame(g.n, g.blueTeam));
  for (const a of actions) s = act(s, a);
  if (winner) s = setWinner(s, gi, winner);
  return s;
}

// src/engine/macro.ts
var round1 = (n) => Math.round(n * 10) / 10;
var clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
function physShare(c) {
  switch (c.damage) {
    case "AD":
      return 0.9;
    case "AP":
      return 0.1;
    default:
      return 0.5;
  }
}
function damageWeight(c) {
  if (c.damage === "UTIL") return 0.35;
  if (c.tags.includes("Frontline")) return 0.6;
  return 1;
}
function damageSplit(ids) {
  if (ids.length === 0) return { physical: 50, magic: 50, flag: null };
  let w = 0;
  let p = 0;
  for (const id of ids) {
    const c = champ(id);
    w += damageWeight(c);
    p += damageWeight(c) * physShare(c);
  }
  const physical = Math.round(p / w * 100);
  let flag = null;
  if (ids.length >= 3 && physical >= 75) flag = "full-ad";
  if (ids.length >= 3 && physical <= 25) flag = "full-ap";
  return { physical, magic: 100 - physical, flag };
}
function toPercents(shares) {
  const exact = shares.map((s) => s * 100);
  const out = exact.map((v) => Math.floor(v + 1e-9));
  const order = exact.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const missing = 100 - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < missing; k++) out[order[k][1]]++;
  return out;
}
function damageProfile(ids) {
  if (ids.length === 0) return null;
  let w = 0;
  let ad = 0;
  let ap = 0;
  let td = 0;
  for (const id of ids) {
    const c = champ(id);
    const k = damageWeight(c);
    w += k;
    ad += k * (1 - c.trueShare) * physShare(c);
    ap += k * (1 - c.trueShare) * (1 - physShare(c));
    td += k * c.trueShare;
  }
  const [a, b, t] = toPercents([ad / w, ap / w, td / w]);
  return { ad: a, ap: b, trueDmg: t };
}
function spikeCurve(ids) {
  if (ids.length === 0) return null;
  const sum = { early: 0, mid: 0, late: 0 };
  for (const id of ids) {
    const s = champ(id).spikes;
    sum.early += s.early;
    sum.mid += s.mid;
    sum.late += s.late;
  }
  const n = ids.length;
  return { early: round1(sum.early / n), mid: round1(sum.mid / n), late: round1(sum.late / n) };
}
function powerWindow(mine, theirs) {
  if (!mine) return null;
  const phases = ["early", "mid", "late"];
  const margin = (p) => mine[p] - (theirs ? theirs[p] : 0);
  const phase = phases.reduce((best, p) => margin(p) > margin(best) ? p : best);
  if (!theirs) return { phase, lead: null };
  const lead = Math.round(margin(phase));
  return lead >= 1 ? { phase, lead } : null;
}
var OBJECTIVES = [
  { axis: "grubs", label: "Voidgrubs", clock: "8:00 \xB7 set 7:45", row: "Grubs 8:00 \xB7 set 7:45", name: "Voidgrubs (8:00, setup 7:45)" },
  { axis: "drake", label: "2-Drake", clock: "Herald 15:00", row: "2-Drake \xB7 Herald 15:00", name: "2-Drake / Rift Herald (15:00)" },
  { axis: "siege", label: "Baron siege", clock: "20:00+", row: "Baron 20:00+", name: "Baron Siege (20:00+)" },
  { axis: "sideLane", label: "Side lane", clock: "1-3-1", row: "Side 1-3-1", name: "Side-lane 1-3-1" }
];
var GRUB_W = { TOP: 1, JGL: 1.4, MID: 1, BOT: 0.5, SUP: 0.6 };
var DRAKE_W = { TOP: 0.4, JGL: 1.2, MID: 0.8, BOT: 1.2, SUP: 1 };
function tagCount(ids, tag) {
  return ids.reduce((n, id) => n + (champ(id).tags.includes(tag) ? 1 : 0), 0);
}
function roleOfIn(roles, id) {
  for (const r of ROLES) if (roles[r] === id) return r;
  return champ(id).roles[0];
}
function weightedMean(ids, roles, w, pick) {
  let tw = 0;
  let tv = 0;
  for (const id of ids) {
    const k = w[roleOfIn(roles, id)];
    tw += k;
    tv += k * pick(champ(id));
  }
  return tw ? tv / tw : 0;
}
function objectiveRadar(ids, roles = {}) {
  if (ids.length === 0) return { grubs: 0, drake: 0, siege: 0, sideLane: 0 };
  const curve = spikeCurve(ids);
  const fill = Math.min(1, ids.length / 5);
  const grubs = 0.7 * weightedMean(ids, roles, GRUB_W, (c) => c.grubs) + 0.3 * curve.early;
  const drake = 0.7 * weightedMean(ids, roles, DRAKE_W, (c) => c.drake) + 0.3 * ((curve.early + curve.mid) / 2);
  const siegeTags = tagCount(ids, "Poke") + 0.75 * tagCount(ids, "Waveclear") + 0.5 * tagCount(ids, "Frontline");
  const siege = 0.45 * curve.late + 0.55 * 100 * Math.min(1, siegeTags / (4 * fill || 1));
  const sideTags = tagCount(ids, "Splitpush") + 0.4 * tagCount(ids, "Waveclear") + 0.3 * tagCount(ids, "Pick");
  const sideLane = 0.3 * curve.mid + 0.7 * 100 * Math.min(1, sideTags / (2.4 * fill || 1));
  return {
    grubs: Math.round(clamp(grubs)),
    drake: Math.round(clamp(drake)),
    siege: Math.round(clamp(siege)),
    sideLane: Math.round(clamp(sideLane))
  };
}
function cohesion(ids, roles = {}) {
  const out = [];
  if (ids.length === 0) return out;
  const names = (tag) => ids.filter((id) => champ(id).tags.includes(tag)).map((id) => champ(id).name);
  const engage = names("Engage");
  const front = names("Frontline");
  const wave = names("Waveclear");
  const peel = names("Peel");
  const hyper = names("Hypercarry");
  const pick = names("Pick");
  const poke = names("Poke");
  const split = names("Splitpush");
  const dmg = damageSplit(ids);
  const late = ids.length >= 3;
  if (engage.length) out.push({ kind: "strength", label: `Primary engage: ${engage[0]}` });
  else if (late) out.push({ kind: "need", label: "Needs Primary Engage" });
  if (front.length) out.push({ kind: "strength", label: `Frontline: ${front.join(", ")}` });
  else if (late) out.push({ kind: "need", label: "No frontline to absorb dive" });
  const mid = roles.MID;
  if (mid && !champ(mid).tags.includes("Waveclear")) out.push({ kind: "need", label: "No Safe Blind Mid Waveclear" });
  else if (!wave.length && late) out.push({ kind: "need", label: "No waveclear vs siege" });
  if (hyper.length && !peel.length && late) out.push({ kind: "need", label: `${hyper[0]} has no peel` });
  if (dmg.flag === "full-ad") out.push({ kind: "need", label: `Full AD (${dmg.physical}% phys) \u2014 armor stack risk` });
  if (dmg.flag === "full-ap") out.push({ kind: "need", label: `Full AP (${dmg.magic}% magic) \u2014 MR stack risk` });
  if (pick.length >= 2 && engage.length) out.push({ kind: "strength", label: "Strong Pick + Reset Core" });
  if (poke.length >= 2) out.push({ kind: "strength", label: "Poke-siege identity" });
  if (split.length && wave.length >= 2) out.push({ kind: "strength", label: "1-3-1 side-lane threat" });
  if (hyper.length && peel.length >= 2) out.push({ kind: "strength", label: `Protect-the-${hyper[0]} shell` });
  return out;
}
function composite(curve, radar, items) {
  if (!curve) return 0;
  const r = (radar.grubs + radar.drake + radar.siege + radar.sideLane) / 4;
  const sp = (curve.early + curve.mid + curve.late) / 3;
  const coh = items.length ? 100 * items.filter((i) => i.kind === "strength").length / items.length : 50;
  return round1(0.5 * r + 0.3 * sp + 0.2 * coh);
}
function evaluateSide(ids, roles, side, team) {
  const curve = spikeCurve(ids);
  const radar = objectiveRadar(ids, roles);
  const items = cohesion(ids, roles);
  return { side, team, picks: ids, damage: damageSplit(ids), curve, radar, cohesion: items, composite: composite(curve, radar, items) };
}
function evaluate(series, gi = series.active) {
  const g = series.games[gi];
  const p = gamePicks(g);
  const blue = evaluateSide(p.blue, g.roles.blue, "blue", teamOnSide(g, "blue"));
  const red = evaluateSide(p.red, g.roles.red, "red", teamOnSide(g, "red"));
  return { blue, red, edge: round1(blue.composite - red.composite) };
}
function draftEdgeTrajectory(series, gi = series.active) {
  const g = series.games[gi];
  const blueTeam = teamOnSide(g, "blue");
  const redTeam = teamOnSide(g, "red");
  const bluePicks = [];
  const redPicks = [];
  let blueRoles = {};
  let redRoles = {};
  let prevEdge = 0;
  const points = [];
  const BASELINE = 60;
  const seat = (map, side, champId) => {
    const role = roleOf(g.roles[side], champId);
    return role && !map[role] ? { ...map, [role]: champId } : placePick(map, champId);
  };
  for (let idx = 0; idx < g.actions.length; idx++) {
    const step = DRAFT_SEQUENCE[idx];
    const champId = g.actions[idx];
    if (!step || !champId || step.kind !== "pick") continue;
    if (step.side === "blue") {
      bluePicks.push(champId);
      blueRoles = seat(blueRoles, "blue", champId);
    } else {
      redPicks.push(champId);
      redRoles = seat(redRoles, "red", champId);
    }
    const bEval = evaluateSide(bluePicks, blueRoles, "blue", blueTeam);
    const rEval = evaluateSide(redPicks, redRoles, "red", redTeam);
    const curEdge = redPicks.length === 0 ? round1(bEval.composite - BASELINE) : bluePicks.length === 0 ? round1(BASELINE - rEval.composite) : round1(bEval.composite - rEval.composite);
    const delta = round1(curEdge - prevEdge);
    points.push({ slot: step.label, side: step.side, champId, edge: curEdge, delta });
    prevEdge = curEdge;
  }
  let turningPoint = null;
  const paired = points.length >= 2 ? points.slice(1) : points;
  for (const pt of paired) {
    if (!turningPoint || Math.abs(pt.delta) > Math.abs(turningPoint.delta)) {
      turningPoint = pt;
    }
  }
  return { points, turningPoint, finalEdge: prevEdge };
}
var TIER_ORDER = { Signature: 0, Comfort: 1, Pocket: 2 };
var TIER1_BY_ROLE = new Map(ROLES.map((role) => [role, CHAMPIONS.filter((c) => c.tier === 1 && c.roles.includes(role))]));
var COUNTERS_BY_CHAMP = new Map(CHAMPIONS.map((c) => [c.id, CHAMPIONS.filter((o) => o.counters.includes(c.id))]));
function poolStatus(series, team, gi = series.active) {
  const prof = teamProfile(series, team);
  const g = series.games[gi];
  const locks = fearlessLocks(series, gi, team);
  const picks = gamePicks(g);
  const mySide = sideOfTeam(g, team);
  const bans = new Set(g.actions.filter((_, i) => i < 6 || i >= 12 && i < 16));
  return ROLES.map((role) => {
    const player2 = prof.roster.find((p) => p.role === role);
    const entries = (player2?.pool ?? []).slice().sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]).map((e) => {
      const lock = locks.get(e.champ);
      let state = "open";
      if (lock) state = "locked";
      else if (picks[mySide].includes(e.champ)) state = "picked";
      else if (bans.has(e.champ)) state = "banned";
      else if (picks[mySide === "blue" ? "red" : "blue"].includes(e.champ)) state = "taken";
      return { champ: e.champ, tier: e.tier, state, lockGame: lock?.game };
    });
    const tier1 = TIER1_BY_ROLE.get(role);
    return {
      role,
      player: player2?.handle ?? `${prof.tag} ${ROLE_NAMES[role]}`,
      entries,
      open: entries.filter((e) => e.state === "open").length,
      total: entries.length,
      alive: entries.filter((e) => e.state !== "locked").length,
      tier1Open: tier1.filter((c) => !locks.has(c.id)).length,
      tier1Total: tier1.length
    };
  });
}
var TIER_W = { Signature: 1, Comfort: 0.7, Pocket: 0.4 };
function pinchInPools(pools, roles, champId) {
  let value = 0;
  const reasons = [];
  for (const rp of pools) {
    if (roles[rp.role]) continue;
    const e = rp.entries.find((x) => x.champ === champId);
    if (!e || e.state !== "open") continue;
    const v = TIER_W[e.tier] * 2 / (rp.open + 1);
    value += v;
    reasons.push({
      label: `Denies ${rp.player} ${e.tier.toLowerCase()} (${rp.role}) \u2014 ${rp.open} left`,
      value: round1(v * 40)
    });
  }
  return { value, reasons };
}
function poolTierOf(series, team, champId, role) {
  for (const p of teamProfile(series, team).roster) {
    if (role && p.role !== role) continue;
    const e = p.pool.find((x) => x.champ === champId);
    if (e) return e.tier;
  }
  return null;
}
function openRoles(map) {
  return ROLES.filter((r) => !map[r]);
}
function seatedRole(map, champId) {
  const seated = seatPick(map, champId);
  return seated && roleOf(seated, champId);
}
function viableRoles(map, champId) {
  const { possibleRoles } = previewFlex(map, champId);
  return champ(champId).roles.filter((r) => possibleRoles.includes(r));
}
function recommend(series, limit = 5) {
  const g = activeGame(series);
  const step = currentStep(g);
  if (!step) return [];
  const actor = teamOnSide(g, step.side);
  const opp = other(actor);
  const oppSide = step.side === "blue" ? "red" : "blue";
  const used = new Set(g.actions);
  const myLocks = fearlessLocks(series, series.active, actor);
  const oppLocks = fearlessLocks(series, series.active, opp);
  const picks = gamePicks(g);
  const mine = picks[step.side];
  const theirs = picks[oppSide];
  const oppRoles = g.roles[oppSide];
  const oppOpen = openRoles(oppRoles);
  const oppPools = poolStatus(series, opp);
  const gamesLeftAfter = series.format - 1 - series.active;
  const nextGame = g.n + 1;
  const out = [];
  if (step.kind === "ban") {
    for (const c of CHAMPIONS) {
      if (used.has(c.id) || oppLocks.has(c.id)) continue;
      const reasons = [];
      const pinch = pinchInPools(oppPools, oppRoles, c.id);
      reasons.push(...pinch.reasons);
      if (c.tier === 1) reasons.push({ label: "Tier-1 meta threat", value: 12 });
      else if (c.tier === 2) reasons.push({ label: "Tier-2 meta", value: 5 });
      const fits = viableRoles(g.roles[oppSide], c.id);
      if (fits.length === 0) reasons.push({ label: "Opponent already filled its role", value: -20 });
      else if (c.roles.length >= 2 && fits.length >= 2) reasons.push({ label: `Flex threat (${fits.join("/")})`, value: 4 });
      for (const m of mine) if (c.counters.includes(m)) reasons.push({ label: `Counters our ${champ(m).name}`, value: 7 });
      for (const t of theirs) if (c.synergies.includes(t)) reasons.push({ label: `Breaks ${champ(t).name} synergy`, value: 6 });
      const ban = teamProfile(series, opp).bans[oppSide].find((b) => b.champ === c.id);
      if (ban && ban.rate >= 40 && step.index < 6) reasons.push({ label: `Opp. ${oppSide}-side P1 priority (${ban.rate}%)`, value: 3 });
      const own = !myLocks.has(c.id) ? poolTierOf(series, actor, c.id) : null;
      if (own) reasons.push({ label: `Our own ${own.toLowerCase()} pick`, value: own === "Signature" ? -14 : -8 });
      const score = reasons.reduce((s, r) => s + r.value, 0);
      out.push({ champ: c.id, kind: "ban", role: fits[0] ?? null, score: round1(score), reasons });
    }
  } else {
    const myDmg = damageSplit(mine);
    const myTags = new Set(mine.flatMap((id) => champ(id).tags));
    const myPool = poolStatus(series, actor);
    for (const c of CHAMPIONS) {
      if (used.has(c.id) || myLocks.has(c.id) || laterUse(series, series.active, actor, c.id)) continue;
      const role = seatedRole(g.roles[step.side], c.id);
      if (!role) continue;
      const reasons = [];
      if (c.tier === 1) reasons.push({ label: "Tier-1 meta pick", value: 14 });
      else if (c.tier === 2) reasons.push({ label: "Tier-2 meta pick", value: 8 });
      else reasons.push({ label: "Off-meta pick", value: 2 });
      if (role !== c.roles[0]) reasons.push({ label: `Flex into ${role}`, value: -2 });
      const hides = c.roles.length > 1 ? concealment(step, g.roles[step.side], c.id) : null;
      if (hides) reasons.push({ label: hides, value: CONCEALMENT_POINTS, flex: true });
      const tier = poolTierOf(series, actor, c.id, role);
      if (tier) reasons.push({ label: `${tier} for ${teamProfile(series, actor).tag} ${role}`, value: tier === "Signature" ? 12 : tier === "Comfort" ? 8 : 3 });
      for (const m of mine) if (c.synergies.includes(m)) reasons.push({ label: `Synergy with ${champ(m).name}`, value: 8 });
      for (const t of theirs) {
        if (c.counters.includes(t)) reasons.push({ label: `Counters ${champ(t).name}`, value: 7 });
        if (champ(t).counters.includes(c.id)) reasons.push({ label: `Countered by ${champ(t).name}`, value: -7 });
      }
      if (mine.length >= 2) {
        const ps = physShare(c);
        if (myDmg.physical >= 65 && ps <= 0.3) reasons.push({ label: "Fixes AP damage gap", value: 10 });
        if (myDmg.physical <= 35 && ps >= 0.7) reasons.push({ label: "Fixes AD damage gap", value: 10 });
        const after = damageSplit([...mine, c.id]);
        if (mine.length >= 3 && after.flag && !myDmg.flag) reasons.push({ label: `Creates ${after.flag === "full-ad" ? "full-AD" : "full-AP"} stack`, value: -8 });
      }
      if (!myTags.has("Engage") && c.tags.includes("Engage")) reasons.push({ label: "Adds primary engage", value: 8 });
      if (!myTags.has("Frontline") && c.tags.includes("Frontline")) reasons.push({ label: "Adds frontline", value: 6 });
      if (!myTags.has("Waveclear") && c.tags.includes("Waveclear") && (role === "MID" || mine.length >= 3)) reasons.push({ label: "Adds waveclear", value: 4 });
      if (myTags.has("Hypercarry") && !myTags.has("Peel") && c.tags.includes("Peel")) reasons.push({ label: "Peels for hypercarry", value: 6 });
      if (oppOpen.some((r) => c.roles.includes(r)) && !oppLocks.has(c.id)) {
        const deny = pinchInPools(oppPools, oppRoles, c.id);
        if (deny.value > 0) {
          const v = round1(deny.value * 20);
          const r0 = deny.reasons[0].label.match(/\((\w+)\)/)?.[1] ?? "";
          reasons.push({ label: `Denies opponent remaining ${c.tier === 1 ? "Tier-1" : "comfort"} ${r0}`, value: v });
        }
      }
      if (gamesLeftAfter > 0) {
        const rp = myPool.find((p) => p.role === role);
        if (rp && tier && rp.alive <= 3) reasons.push({ label: `Burns scarce G${nextGame} ${role} comfort (${rp.alive} alive)`, value: -6, carry: true });
        else if (rp && !tier && rp.alive <= 4 && c.tier <= 2) reasons.push({ label: `Preserves Game ${nextGame} ${role} pool`, value: 4, carry: true });
      }
      if (step.index < 12) {
        const openCounters = COUNTERS_BY_CHAMP.get(c.id).filter((o) => !used.has(o.id) && !oppLocks.has(o.id)).length;
        if (openCounters > 0) reasons.push({ label: `Blind risk: ${openCounters} open counter${openCounters > 1 ? "s" : ""}`, value: -Math.min(8, 2 * openCounters) });
        else reasons.push({ label: "Safe blind pick", value: 3 });
      }
      const score = reasons.reduce((s, r) => s + r.value, 0);
      out.push({ champ: c.id, kind: "pick", role, score: round1(score), reasons });
    }
  }
  out.sort((a, b) => b.score - a.score || a.champ.localeCompare(b.champ));
  const ranked = out.slice(0, limit);
  for (const r of ranked) r.reasons.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  return ranked;
}
function pinchBanTargets(series, target, limit = 6, gi = series.active) {
  const g = series.games[gi];
  const used = new Set(g.actions);
  const locks = fearlessLocks(series, gi, target);
  const pools = poolStatus(series, target, gi);
  const roles = g.roles[sideOfTeam(g, target)];
  return CHAMPIONS.filter((c) => !used.has(c.id) && !locks.has(c.id)).map((c) => {
    const p = pinchInPools(pools, roles, c.id);
    const metaBonus = c.tier === 1 ? 0.15 : c.tier === 2 ? 0.05 : 0;
    return { champ: c.id, value: round1((p.value + (p.value > 0 ? metaBonus : 0)) * 40), reasons: p.reasons };
  }).filter((x) => x.value > 0).sort((a, b) => b.value - a.value || a.champ.localeCompare(b.champ)).slice(0, limit);
}
function pinchWatch(series, target = "away", limit = 2, gi = series.active) {
  const g = series.games[gi];
  const bansLeft = DRAFT_SEQUENCE.slice(g.actions.length).some((s) => s.kind === "ban" && teamOnSide(g, s.side) !== target);
  const horizon = bansLeft ? "live" : gi + 1 < series.format ? "next" : "final";
  const game = horizon === "next" ? g.n + 1 : g.n;
  if (horizon === "final") return { horizon, game, alerts: [] };
  const filled = g.roles[sideOfTeam(g, target)];
  const lockedLater = locksAfter(series, gi, target, []);
  const alerts = poolStatus(series, target, gi).filter((rp) => horizon === "next" || !filled[rp.role]).map((rp) => {
    const left = rp.entries.filter((e) => horizon === "live" ? e.state === "open" : !lockedLater.has(e.champ));
    return { role: rp.role, player: rp.player, left: left.map((e) => e.champ), best: left.length ? TIER_W[left[0].tier] : 0 };
  }).sort((a, b) => a.left.length - b.left.length || b.best - a.best || ROLES.indexOf(a.role) - ROLES.indexOf(b.role)).slice(0, limit).map(({ role, player: player2, left }) => ({ role, player: player2, left }));
  return { horizon, game, alerts };
}
function recommendNextSlot(series) {
  const g = activeGame(series);
  const step = currentStep(g);
  if (!step) return null;
  const top = recommend(series, 1)[0];
  if (top && canAct(series, top.champ).ok) return top;
  const legal = CHAMPIONS.map((c) => c.id).sort().find((id) => canAct(series, id).ok);
  if (!legal) throw new DraftError(`No legal champion left for ${step.label}`);
  return { champ: legal, kind: step.kind, role: null, score: 0, reasons: [{ label: "Only legal option", value: 0 }] };
}
function autoStep(series) {
  const rec = recommendNextSlot(series);
  return rec ? act(series, rec.champ) : series;
}
function autoFill(series, steps = Infinity) {
  let s = series;
  for (let i = 0; i < steps && currentStep(activeGame(s)); i++) s = autoStep(s);
  return s;
}
function locksAfter(series, gi, team, extra) {
  const out = new Set(fearlessLocks(series, gi, team).keys());
  if (series.mode === "standard") return out;
  const g = series.games[gi];
  const p = gamePicks(g);
  const sides = series.mode === "hard" ? ["blue", "red"] : [sideOfTeam(g, team)];
  for (const s of sides) for (const id of p[s]) out.add(id);
  for (const id of extra) out.add(id);
  return out;
}

// src/data/presets.ts
var T = { S: "Signature", C: "Comfort", P: "Pocket" };
function player(handle, role, pool) {
  return {
    handle,
    role,
    pool: pool.map(([champ2, t, games, winRate]) => ({ champ: champ2, tier: T[t], games, winRate }))
  };
}
function dna(d, notes) {
  return { ...d, notes };
}
var CLOUD9 = {
  key: "home",
  name: "Cloud9",
  tag: "C9",
  roster: [
    player("C9 Top", "TOP", [["aatrox", "S", 14, 64], ["ambessa", "S", 11, 63], ["ksante", "C", 9, 55], ["jax", "C", 8, 62], ["camille", "P", 4, 50], ["renekton", "C", 6, 50]]),
    player("C9 Jungle", "JGL", [["sejuani", "S", 15, 66], ["vi", "S", 12, 58], ["maokai", "C", 8, 62], ["jarvan", "C", 7, 57], ["poppy", "P", 3, 67], ["viego", "C", 6, 50]]),
    player("C9 Mid", "MID", [["orianna", "S", 16, 62], ["ahri", "C", 10, 60], ["azir", "S", 9, 66], ["syndra", "C", 7, 57], ["viktor", "C", 6, 50], ["sylas", "P", 3, 33]]),
    player("C9 Bot", "BOT", [["varus", "S", 13, 61], ["jinx", "C", 9, 55], ["aphelios", "C", 8, 62], ["ezreal", "C", 10, 60], ["smolder", "P", 4, 50], ["ashe", "C", 6, 66]]),
    player("C9 Support", "SUP", [["rakan", "S", 14, 64], ["rell", "S", 12, 58], ["alistar", "C", 9, 66], ["braum", "C", 6, 50], ["thresh", "C", 7, 57], ["leona", "P", 3, 33]])
  ],
  bans: {
    blue: [{ champ: "kalista", rate: 58 }, { champ: "skarner", rate: 44 }, { champ: "azir", rate: 31 }],
    red: [{ champ: "rumble", rate: 52 }, { champ: "kalista", rate: 47 }, { champ: "taliyah", rate: 30 }]
  },
  macro: dna(
    { grubsPrio: 61, firstDrakePrio: 55, laneSwap: 18, jgPathTop: 48, heraldToTower: 62 },
    ["Bot-side 2v2 prio into first drake", "Sets vision early for the 20:00 Baron spawn"]
  )
};
var APEX_LEGION = {
  key: "away",
  name: "Apex Legion",
  tag: "APX",
  roster: [
    player("Bastion", "TOP", [["ksante", "S", 17, 65], ["gnar", "S", 12, 58], ["rumble", "C", 9, 67], ["renekton", "C", 7, 57], ["ornn", "C", 6, 50], ["jayce", "P", 3, 33]]),
    player("Wraithe", "JGL", [["xinzhao", "S", 15, 60], ["skarner", "S", 13, 69], ["wukong", "C", 8, 62], ["vi", "C", 7, 57], ["leesin", "C", 6, 50], ["jarvan", "C", 5, 60], ["nidalee", "P", 3, 67]]),
    player("Solace", "MID", [["taliyah", "S", 16, 69], ["azir", "S", 14, 64], ["galio", "C", 9, 55], ["syndra", "C", 8, 50], ["hwei", "C", 9, 66], ["aurora", "C", 6, 50], ["leblanc", "P", 4, 75]]),
    player("Kairo", "BOT", [["kaisa", "S", 18, 61], ["kalista", "S", 14, 71], ["xayah", "C", 9, 55], ["varus", "C", 8, 62], ["ezreal", "C", 10, 60], ["aphelios", "C", 5, 40], ["zeri", "P", 3, 67]]),
    player("Halberd", "SUP", [["nautilus", "S", 16, 62], ["alistar", "S", 12, 66], ["rell", "C", 9, 55], ["renata", "C", 8, 62], ["rakan", "C", 7, 57], ["leona", "C", 5, 60], ["braum", "P", 2, 50]])
  ],
  bans: {
    blue: [{ champ: "azir", rate: 62 }, { champ: "rumble", rate: 48 }, { champ: "skarner", rate: 41 }, { champ: "kalista", rate: 33 }],
    red: [{ champ: "kalista", rate: 55 }, { champ: "azir", rate: 46 }, { champ: "rumble", rate: 44 }, { champ: "hwei", rate: 29 }]
  },
  macro: dna(
    { grubsPrio: 68, firstDrakePrio: 41, laneSwap: 22, jgPathTop: 64, heraldToTower: 57 },
    [
      "Wraithe full-clears top-to-bot in 64% of games; sets 8:00 grubs at 7:45",
      "Gives first drake to trade grubs \xD73 \u2014 punish with bot 2v2 prio",
      "Lane-swaps when Kalista is on Blue side (22%)"
    ]
  )
};
var VANGUARD_FIVE = {
  key: "away",
  name: "Vanguard Five",
  tag: "VG5",
  roster: [
    player("Ironclad", "TOP", [["ksante", "S", 15, 60], ["aatrox", "C", 10, 60], ["ornn", "C", 8, 62], ["gragas", "C", 7, 57], ["sion", "P", 3, 67]]),
    player("Mosswood", "JGL", [["sejuani", "S", 14, 64], ["maokai", "S", 12, 66], ["poppy", "C", 8, 62], ["jarvan", "C", 7, 57], ["viego", "P", 3, 33]]),
    player("Quill", "MID", [["aurora", "S", 13, 62], ["orianna", "S", 15, 66], ["syndra", "C", 8, 50], ["viktor", "C", 9, 55], ["galio", "P", 3, 67]]),
    player("Sable", "BOT", [["varus", "S", 16, 62], ["ashe", "S", 11, 64], ["jhin", "C", 8, 62], ["ezreal", "C", 9, 55], ["jinx", "P", 3, 33]]),
    player("Anvil", "SUP", [["nautilus", "S", 14, 57], ["thresh", "S", 12, 66], ["braum", "C", 8, 62], ["leona", "C", 7, 57], ["alistar", "C", 6, 50]])
  ],
  bans: {
    blue: [{ champ: "kalista", rate: 51 }, { champ: "azir", rate: 47 }, { champ: "vi", rate: 35 }],
    red: [{ champ: "skarner", rate: 58 }, { champ: "rumble", rate: 42 }, { champ: "orianna", rate: 38 }]
  },
  macro: dna(
    { grubsPrio: 39, firstDrakePrio: 72, laneSwap: 9, jgPathTop: 31, heraldToTower: 44 },
    [
      "Bot-side drake team: 72% first drake, stacks Soul by 24 min",
      "Mosswood starts bot side and paths to drake at 5:00",
      "Rarely contests grubs \u2014 free top-side tempo for C9"
    ]
  )
};
var IRONCLAD = {
  key: "away",
  name: "Ironclad",
  tag: "ICL",
  roster: [
    player("Rivet", "TOP", [["ksante", "S", 16, 63], ["ornn", "S", 12, 58], ["rumble", "C", 10, 60], ["gnar", "C", 9, 56], ["gragas", "C", 6, 50], ["sion", "P", 3, 67]]),
    player("Harrow", "JGL", [["skarner", "S", 15, 67], ["wukong", "S", 13, 62], ["xinzhao", "C", 9, 56], ["leesin", "C", 8, 50], ["nocturne", "C", 6, 67], ["elise", "P", 3, 33]]),
    player("Cinder", "MID", [["taliyah", "S", 15, 67], ["azir", "S", 13, 62], ["aurora", "C", 9, 56], ["hwei", "C", 8, 62], ["galio", "C", 7, 57], ["leblanc", "P", 3, 67]]),
    player("Quarrel", "BOT", [["kalista", "S", 17, 65], ["kaisa", "S", 14, 57], ["xayah", "C", 9, 56], ["jhin", "C", 7, 57], ["zeri", "C", 6, 50], ["lucian", "P", 3, 33]]),
    player("Gantry", "SUP", [["nautilus", "S", 16, 62], ["renata", "S", 11, 64], ["leona", "C", 9, 55], ["karma", "C", 7, 57], ["bard", "C", 5, 60], ["lulu", "P", 2, 50]])
  ],
  bans: {
    blue: [{ champ: "azir", rate: 54 }, { champ: "orianna", rate: 46 }, { champ: "vi", rate: 33 }],
    red: [{ champ: "kalista", rate: 49 }, { champ: "rumble", rate: 43 }, { champ: "rakan", rate: 36 }]
  },
  macro: dna(
    { grubsPrio: 57, firstDrakePrio: 63, laneSwap: 14, jgPathTop: 41, heraldToTower: 66 },
    ["Cinder roams bot off the first reset when Galio is up", "Stacks drakes and fights late: weakest in the early game"]
  )
};
var NORTHWIND = {
  key: "away",
  name: "Northwind Academy",
  tag: "NWA",
  roster: [
    player("Ridgeline", "TOP", [["renekton", "S", 10, 60], ["gnar", "C", 8, 50], ["jayce", "C", 6, 50]]),
    player("Thicket", "JGL", [["leesin", "S", 11, 64], ["xinzhao", "C", 9, 55], ["elise", "P", 3, 67]]),
    player("Ember", "MID", [["leblanc", "S", 12, 58], ["ahri", "C", 9, 55], ["sylas", "C", 7, 57]]),
    player("Volley", "BOT", [["lucian", "S", 13, 62], ["ezreal", "C", 8, 50], ["kalista", "C", 6, 66]]),
    player("Lantern", "SUP", [["nami", "S", 12, 66], ["karma", "C", 9, 55], ["bard", "P", 4, 50]])
  ],
  bans: {
    blue: [{ champ: "azir", rate: 40 }, { champ: "skarner", rate: 35 }],
    red: [{ champ: "kalista", rate: 45 }, { champ: "rumble", rate: 30 }]
  },
  macro: dna(
    { grubsPrio: 52, firstDrakePrio: 50, laneSwap: 12, jgPathTop: 50, heraldToTower: 48 },
    ["Academy partner: early skirmish heavy, weak late macro"]
  )
};
function apexSeries() {
  let s = createSeries({
    id: "c9-vs-apx-bo5",
    title: "Cloud9 vs Apex Legion",
    subtitle: "Bo5 \xB7 Game 3 live \xB7 Hard Fearless",
    format: 5,
    mode: "hard",
    home: CLOUD9,
    away: APEX_LEGION,
    firstBlue: "home",
    notes: "G3 plan: deny Kairo the last hypercarries, take bot prio for drake 1, set 8:00 grubs at 7:45. Hold Azir/Aphelios ban for R-side G4. Baron setup at 20:00 with Rell/Sejuani-style engage."
  });
  s = playGame(s, 0, [
    "kalista",
    "rumble",
    "vi",
    "azir",
    "rell",
    "ksante",
    "orianna",
    "kaisa",
    "xinzhao",
    "sejuani",
    "varus",
    "taliyah",
    "alistar",
    "jax",
    "leona",
    "aurora",
    "nautilus",
    "rakan",
    "ambessa",
    "gnar"
  ], "home");
  s = playGame(s, 1, [
    "azir",
    "kalista",
    "rumble",
    "skarner",
    "ezreal",
    "hwei",
    "ksante",
    "vi",
    "ahri",
    "wukong",
    "xayah",
    "rell",
    "jax",
    "aurora",
    "syndra",
    "renekton",
    "jinx",
    "renata",
    "galio",
    "aatrox"
  ], "away");
  s = playGame(s, 2, ["kalista", "azir", "ezreal", "rumble", "skarner", "hwei"]);
  return setActive(s, 2);
}
var DEMO_MID_STEPS = 11;
function demoMidSeries() {
  return autoFill(apexSeries(), DEMO_MID_STEPS);
}

// src/engine/branchDiff.ts
var TEAMS = ["home", "away"];
var round12 = (n) => Math.round(n * 10) / 10 || 0;
function asGame(b) {
  return { n: b.game, blueTeam: b.blueTeam, actions: b.actions, roles: b.roles, winner: null };
}
function readBranch(branch, ctx) {
  const game = asGame(branch);
  const picks = gamePicks(game);
  const evals = {
    blue: evaluateSide(picks.blue, game.roles.blue, "blue", teamOnSide(game, "blue")),
    red: evaluateSide(picks.red, game.roles.red, "red", teamOnSide(game, "red"))
  };
  const carriesTo = ctx.mode !== "standard" && branch.game < ctx.format ? branch.game + 1 : null;
  const burns = carriesTo ? TEAMS.flatMap((by) => picksByTeam(game, by).map((id) => ({ champ: id, by }))) : [];
  return { game, evals, blueEdge: evals.blue.composite - evals.red.composite, carriesTo, burns };
}
function teamDiff(team, a, b) {
  const read = (r) => {
    const side = sideOfTeam(r.game, team);
    const mine = r.evals[side];
    return { damage: damageProfile(mine.picks), curve: mine.curve, peak: powerWindow(mine.curve, r.evals[otherSide(side)].curve) };
  };
  const x = read(a);
  const y = read(b);
  return {
    team,
    damage: {
      a: x.damage,
      b: y.damage,
      delta: x.damage && y.damage ? { ad: y.damage.ad - x.damage.ad, ap: y.damage.ap - x.damage.ap, trueDmg: y.damage.trueDmg - x.damage.trueDmg } : null
    },
    spikes: {
      a: x.curve,
      b: y.curve,
      delta: x.curve && y.curve ? { early: round12(y.curve.early - x.curve.early), mid: round12(y.curve.mid - x.curve.mid), late: round12(y.curve.late - x.curve.late) } : null
    },
    peak: { a: x.peak, b: y.peak }
  };
}
function compareBranches(branchA, branchB, scoutProfile, ctx) {
  const a = readBranch(branchA, ctx);
  const b = readBranch(branchB, ctx);
  const perspective = teamOnSide(a.game, "blue");
  const edgeFor = (r) => round12(teamOnSide(r.game, "blue") === perspective ? r.blueEdge : -r.blueEdge);
  const line = (branch, r) => ({
    id: branch.id,
    label: branch.label,
    game: branch.game,
    step: branch.actions.length,
    blueTeam: branch.blueTeam,
    edge: edgeFor(r),
    carriesTo: r.carriesTo
  });
  const picks = TEAMS.flatMap(
    (team) => ROLES.map((role) => ({
      team,
      role,
      a: branchA.roles[sideOfTeam(a.game, team)][role] ?? null,
      b: branchB.roles[sideOfTeam(b.game, team)][role] ?? null
    }))
  );
  const bansOf = (r) => [...gameBans(r.game).blue, ...gameBans(r.game).red];
  const bansA = bansOf(a);
  const bansB = bansOf(b);
  const burnKey = (x) => ctx.mode === "soft" ? `${x.by}:${x.champ}` : x.champ;
  const keysA = new Set(a.burns.map(burnKey));
  const keysB = new Set(b.burns.map(burnKey));
  const onlyA = a.burns.filter((x) => !keysB.has(burnKey(x)));
  const onlyB = b.burns.filter((x) => !keysA.has(burnKey(x)));
  const pools = TEAMS.flatMap((team) => {
    const roster = (team === "home" ? ctx.home : scoutProfile).roster;
    return ROLES.flatMap((role) => {
      const player2 = roster.find((p) => p.role === role);
      if (!player2) return [];
      const count = (branch, r) => {
        const locked = fearlessLocks(ctx, branch.game - 1, team);
        const burned = new Set(r.burns.filter((x) => ctx.mode === "hard" || x.by === team).map((x) => x.champ));
        const open = player2.pool.filter((e) => !locked.has(e.champ));
        return { before: open.length, after: open.filter((e) => !burned.has(e.champ)).length };
      };
      return [{ team, role, player: player2.handle, a: count(branchA, a), b: count(branchB, b) }];
    });
  });
  return {
    identical: branchA.game === branchB.game && branchA.blueTeam === branchB.blueTeam && branchA.actions.join() === branchB.actions.join() && picks.every((p) => p.a === p.b),
    sameStep: branchA.actions.length === branchB.actions.length,
    perspective,
    a: line(branchA, a),
    b: line(branchB, b),
    edgeDelta: round12(edgeFor(b) - edgeFor(a)),
    picks,
    bans: { onlyA: bansA.filter((id) => !bansB.includes(id)), onlyB: bansB.filter((id) => !bansA.includes(id)) },
    teams: TEAMS.map((team) => teamDiff(team, a, b)),
    burns: { onlyA, onlyB, shared: a.burns.length - onlyA.length },
    pools
  };
}
function sameDraft(b, g) {
  return b.game === g.n && b.blueTeam === g.blueTeam && b.actions.join() === g.actions.join() && ROLES.every((r) => b.roles.blue[r] === g.roles.blue[r] && b.roles.red[r] === g.roles.red[r]);
}
function saveLineBranch(series, line, label) {
  const existing = series.branches.find((b) => sameDraft(b, activeGame(line)));
  if (existing) return { series, id: existing.id };
  const { branches } = saveBranch({ ...line, branches: series.branches }, label);
  return { series: { ...series, branches }, id: branches[branches.length - 1].id };
}

// src/engine/fearlessDomino.ts
function poolShift(profile, before, after) {
  const burned = [];
  const shifts = ROLES.map((role) => {
    const pool = profile.roster.find((player2) => player2.role === role)?.pool ?? [];
    const core = new Set(pool.filter((entry) => entry.tier !== "Pocket" && CHAMPION_MAP.get(entry.champ)?.tier === 1).map((entry) => entry.champ));
    let beforeComfort = 0;
    let afterComfort = 0;
    for (const champion of core) {
      if (!after.has(champion)) afterComfort++;
      if (before.has(champion)) continue;
      beforeComfort++;
      if (after.has(champion)) burned.push({ champion, role });
    }
    return {
      role,
      beforeComfort,
      afterComfort,
      status: afterComfort <= 1 ? "CRITICAL" : afterComfort === 2 ? "TIGHT" : "SAFE",
      newlyCritical: beforeComfort > 1 && afterComfort <= 1
    };
  });
  return { burned, shifts };
}
function projectFearlessDomino(series, candidatePicks, options = {}) {
  const game = options.game ?? series.games[series.active].n;
  const gi = series.games.findIndex((draft) => draft.n === game);
  const hardBo5 = series.mode === "hard" && series.format === 5;
  const nextGame = hardBo5 && gi >= 0 ? series.games[gi + 1]?.n ?? null : null;
  const prior = new Set(hardBo5 ? fearlessLocks(series, gi, "home").keys() : []);
  const before = new Set(prior);
  if (nextGame !== null) {
    const { blue, red } = gamePicks(series.games[gi]);
    for (const id of [...blue, ...red]) before.add(id);
  }
  const after = nextGame === null ? before : /* @__PURE__ */ new Set([...options.replaceGamePicks ? prior : before, ...candidatePicks.filter(isChampion)]);
  const enemy = poolShift(series.away, before, after);
  const ally = poolShift(series.home, before, after);
  const teams = [{ tag: series.away.tag, ...enemy }, { tag: series.home.tag, ...ally }];
  const critical = teams.flatMap(({ tag, shifts }) => shifts.filter((r) => r.newlyCritical).map((r) => `${tag} ${r.role} ${r.afterComfort}`));
  const lead = teams.find((team) => team.shifts.some((r) => r.newlyCritical));
  const cliff = lead?.shifts.filter((r) => r.newlyCritical).sort((a, b) => a.afterComfort - b.afterComfort)[0];
  const burn = lead?.burned.find((pick) => pick.role === cliff?.role) ?? enemy.burned[0] ?? ally.burned[0];
  const scope = !hardBo5 ? "Hard Fearless Bo5 only" : gi < 0 ? `G${game} is outside this series` : `G${game} is the final game`;
  const title = `G${nextGame} DOMINO`;
  const headline = nextGame === null ? scope : [title, lead && cliff && `${lead.tag} ${cliff.role} \u2192 CRITICAL (${cliff.afterComfort} left)`, burn ? `Burns ${champ(burn.champion).name}` : "No new Tier-1 comfort burns"].filter(Boolean).join(" \xB7 ");
  const stagePacketNote = nextGame === null ? scope : [
    `G${nextGame} \xB7 ${after.size} locked`,
    burn ? teams.map(({ tag, burned }) => `${tag} \u2212${burned.length}`).join(" / ") : "No new comfort burns",
    critical.length && `CRITICAL ${critical.join(", ")}`
  ].filter(Boolean).join(" \xB7 ");
  return {
    nextGame,
    totalLockedAfter: after.size,
    headline,
    stagePacketNote,
    enemyComfortBurned: enemy.burned,
    allyComfortBurned: ally.burned,
    roleShifts: { enemy: enemy.shifts, ally: ally.shifts }
  };
}
function projectBranchDomino(series, branch) {
  const { blue, red } = gamePicks(branch);
  return projectFearlessDomino(series, [...blue, ...red], { game: branch.game, replaceGamePicks: true });
}

// src/engine/brief.ts
var DISCORD_LIMIT = 2e3;
function discordSafe(text, max = 40) {
  const flat = text.replace(/\s+/g, " ").trim();
  const short = flat.length > max ? `${flat.slice(0, max - 1)}\u2026` : flat;
  return short.replace(/[\\`*_~|[\]]/g, "\\$&").replace(/[@<]/g, "$&\u200B");
}
var SIDE = {
  blue: { dot: "\u{1F535}", name: "Blue" },
  red: { dot: "\u{1F534}", name: "Red" }
};
var PHASE = { early: "Early (\u22480\u201314m)", mid: "Mid (\u224814\u201326m)", late: "Late (\u224826m+)" };
function formatDiscordBrief(series) {
  const g = activeGame(series);
  const step = currentStep(g);
  const ev = evaluate(series);
  const score = seriesScore(series);
  const tag = (t) => discordSafe(teamProfile(series, t).tag, 8);
  const locked = (t) => `${fearlessLocks(series, series.active, t).size}/${CHAMPIONS.length}`;
  const names = (ids) => ids.map((id) => champ(id).name).join(", ");
  const mode = series.mode === "hard" ? `**Hard Fearless** \xB7 **${locked("home")} locked**` : series.mode === "soft" ? `**Soft Fearless** \xB7 locked **${tag("home")} ${locked("home")}**, **${tag("away")} ${locked("away")}**` : `**Standard draft** \xB7 **${locked("home")} locked**`;
  const clock = step ? `${step.label}: ${tag(teamOnSide(g, step.side))} to ${step.kind}` : "Draft locked 20/20";
  const lines = [
    `### ${discordSafe(series.title, 80)} \xB7 G${g.n} (Bo${series.format})`,
    `${mode} \xB7 Series ${tag("home")} ${score.home}\u2013${score.away} ${tag("away")} \xB7 ${clock}`
  ];
  const bans = gameBans(g);
  for (const side of ["blue", "red"]) {
    const picks = ROLES.map((r) => {
      const id = g.roles[side][r];
      return `${r} ${id ? champ(id).name : "\u2014"}`;
    });
    lines.push(
      `${SIDE[side].dot} **${SIDE[side].name} \xB7 ${discordSafe(teamProfile(series, teamOnSide(g, side)).name)}**`,
      `> Picks: ${picks.join(" \xB7 ")}`,
      `> Bans: ${names(bans[side]) || "\u2014"}`
    );
  }
  const watch = pinchWatch(series, "away", 2);
  const scope = watch.horizon === "live" ? `G${watch.game} bans` : watch.horizon === "next" ? `prep for G${watch.game}` : "no bans left in the series";
  lines.push(`**Pinch-ban alerts \xB7 ${tag("away")} \xB7 ${scope}**`);
  watch.alerts.forEach((a, i) => {
    const pool = a.left.length ? `${a.left.length} left: ${names(a.left)}` : "pool empty, forced off-meta";
    lines.push(`${i + 1}. ${a.role} (${discordSafe(a.player, 24)}) \xB7 ${pool}`);
  });
  const sides = [ev.blue, ev.red];
  const damage = sides.map((s) => {
    const d = damageProfile(s.picks);
    return `${tag(s.team)} ${d ? `${d.ad}% / ${d.ap}% / ${d.trueDmg}%` : "no picks"}`;
  });
  lines.push("**Damage split (AD / AP / True)**", damage.join(" \xB7 "));
  const windows = sides.map((s, i) => {
    const w = powerWindow(s.curve, sides[1 - i].curve);
    if (!s.curve) return `${tag(s.team)} no picks`;
    if (!w) return `${tag(s.team)} no window`;
    return `${tag(s.team)} ${PHASE[w.phase]}${w.lead === null ? " peak" : ` +${w.lead}`}`;
  });
  lines.push("**Power-spike window (game state)**", windows.join(" \xB7 "));
  const footer = series.away.source ? `-# ${tag("away")} pools from imported ${discordSafe(series.away.source.label)} \xB7 other data synthetic` : "-# Synthetic scrim data \xB7 not official Riot or GRID stats";
  if (series.branches.length > 0) {
    const branchLines = ["**Saved branches \xB7 Fearless Domino**"];
    for (const branch of series.branches.slice(0, 4)) {
      const domino = projectBranchDomino(series, branch);
      branchLines.push(`- ${discordSafe(branch.label, 32)} (G${branch.game}): ${domino.stagePacketNote}`);
    }
    const candidate = [...lines, ...branchLines, footer].join("\n");
    if (candidate.length <= DISCORD_LIMIT) {
      return candidate;
    }
  }
  lines.push(footer);
  return lines.join("\n");
}

// src/engine/cliff.ts
var TIER1_BY_ROLE2 = ROLES.reduce(
  (acc, r) => ({ ...acc, [r]: CHAMPIONS.filter((c) => c.tier === 1 && c.roles.includes(r)).map((c) => c.id) }),
  {}
);
var cliffDemand = (mode) => mode === "hard" ? 2 : mode === "soft" ? 1 : 0;
function projectSeries(series, mode) {
  let s = { ...series, mode };
  if (mode === "standard") return s;
  for (let gi = 0; gi < s.games.length; gi++) {
    if (!isComplete(s.games[gi])) s = autoFill(setActive(s, gi));
  }
  return setActive(s, series.active);
}
function readBoard(series, projected, team) {
  const demand = cliffDemand(projected.mode);
  const locks = series.games.map((_, gi) => fearlessLocks(projected, gi, team));
  const roles = ROLES.map((role) => {
    const cells = series.games.map((g, gi) => ({
      game: g.n,
      open: TIER1_BY_ROLE2[role].filter((id) => !locks[gi].has(id)),
      projected: projected.mode !== "standard" && series.games.slice(0, gi).some((x) => !isComplete(x))
    }));
    return {
      role,
      total: TIER1_BY_ROLE2[role].length,
      cells,
      cliffAt: cells.find((c) => c.open.length < demand)?.game ?? null,
      dryAt: demand ? cells.find((c) => c.open.length === 0)?.game ?? null : null
    };
  });
  const leftAt = (r) => r.cells[r.cliffAt - 1].open;
  const short = roles.filter((r) => r.cliffAt !== null).sort((a, b) => a.cliffAt - b.cliffAt || leftAt(a).length - leftAt(b).length || ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
  const first = short.length ? {
    role: short[0].role,
    game: short[0].cliffAt,
    left: leftAt(short[0]),
    also: short.slice(1).filter((r) => r.cliffAt === short[0].cliffAt).map((r) => r.role)
  } : null;
  return { mode: projected.mode, team, demand, roles, first };
}
function tier1Cliff(series, mode = series.mode, team = "home") {
  return readBoard(series, projectSeries(series, mode), team);
}
function forecastCliff(series) {
  const soft = projectSeries(series, "soft");
  return {
    hard: tier1Cliff(series, "hard"),
    soft: readBoard(series, soft, "home"),
    softOpp: readBoard(series, soft, "away")
  };
}

// src/engine/poolCost.ts
var FULL_DEPTH = 4;
function roleEntropy(n) {
  return Math.min(1, Math.log2(Math.max(1, n)) / Math.log2(FULL_DEPTH));
}
function poolEntropy(depth, scouted = ROLES) {
  if (!scouted.length) return null;
  const h = scouted.map((r) => roleEntropy(depth[r]));
  const mean = h.reduce((a, b) => a + b, 0) / h.length;
  return Math.round(100 * mean * (1 + Math.min(...h)) / 2);
}
function costOfLocks(series, team, then, now) {
  const entries = teamProfile(series, team).roster.flatMap((p) => p.pool.map((e) => ({ role: p.role, champ: e.champ, tier: e.tier })));
  const core = entries.filter((e) => e.tier !== "Pocket");
  const burned = (e) => !then.has(e.champ) && now.has(e.champ);
  const depth = (locked) => Object.fromEntries(ROLES.map((r) => [r, core.filter((e) => e.role === r && !locked.has(e.champ)).length]));
  const scouted = ROLES.filter((r) => core.some((e) => e.role === r));
  const depthBefore = depth(then);
  const depthAfter = depth(now);
  const strip = ({ role, champ: c }) => ({ role, champ: c });
  return {
    team,
    lost: core.filter(burned).map(strip),
    pocket: entries.filter((e) => e.tier === "Pocket" && burned(e)).map(strip),
    before: depthBefore,
    after: depthAfter,
    hBefore: poolEntropy(depthBefore, scouted),
    hAfter: poolEntropy(depthAfter, scouted)
  };
}
function forecastPoolCost(before, after) {
  if (before.mode === "standard") return [];
  const cost = (gi, team) => costOfLocks(
    before,
    team,
    new Set(fearlessLocks(before, gi, team).keys()),
    new Set(fearlessLocks(after, gi, team).keys())
  );
  return before.games.slice(before.active + 1).map(({ n }) => ({
    nextGame: n,
    home: cost(n - 1, "home"),
    away: cost(n - 1, "away")
  }));
}

// src/engine/poolSurvival.ts
function survivalStatus(left) {
  if (left >= 4) return "SAFE";
  if (left === 3) return "WATCH";
  return left === 2 ? "PINCH RISK" : "CRITICAL";
}
function survivors(series, profile, team, final) {
  const gi = series.active;
  const g = series.games[gi];
  const locks = fearlessLocks(series, final ? gi : gi + 1, team);
  const used = new Set(final ? g.actions : []);
  const side = sideOfTeam(g, team);
  return ROLES.map((role) => {
    const player2 = profile.roster.find((p) => p.role === role);
    const core = (player2?.pool ?? []).flatMap((e) => e.tier === "Pocket" ? [] : [{ ...e, tier: e.tier }]);
    const left = core.filter((e) => !locks.has(e.champ) && !used.has(e.champ)).sort((a, b) => TIER_W[b.tier] - TIER_W[a.tier] || b.games - a.games || b.winRate - a.winRate || a.champ.localeCompare(b.champ)).map((e) => ({ champ: e.champ, tier: e.tier }));
    return {
      team,
      role,
      player: player2?.handle ?? `${profile.tag} ${ROLE_NAMES[role]}`,
      left,
      total: core.length,
      status: survivalStatus(left.length),
      picked: final ? g.roles[side][role] ?? null : null
    };
  });
}
function thinnest(rows) {
  const best = (r) => r.left.length ? TIER_W[r.left[0].tier] : 0;
  return rows.filter((r) => r.total > 0 && !r.picked).sort((a, b) => a.left.length - b.left.length || best(b) - best(a) || ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
}
function banChoice(from, field) {
  const value = (id) => field.reduce((sum, r) => {
    const e = r.left.find((x) => x.champ === id);
    return e ? sum + TIER_W[e.tier] * 2 / (r.left.length + 1) : sum;
  }, 0);
  return from.left.reduce((best, e) => value(e.champ) > value(best.champ) ? e : best).champ;
}
function coachCall(tag, game, target, ban) {
  if (!target) return `SAFE \xB7 Every ${tag} role keeps 4+ sig/comfort picks for G${game}. No pinch ban needed yet.`;
  const who = `${target.player} (${tag} ${target.role})`;
  const n = target.left.length;
  if (n === 0) {
    const aim = ban ? ` Aim the pinch ban at ${ban.player}: ${champ(ban.champ).name}.` : "";
    return `CRITICAL \xB7 ${who} has no sig/comfort pick left for G${game}.${aim}`;
  }
  const lead = `${target.status} \xB7 ${who} is down to ${n} sig/comfort pick${n === 1 ? "" : "s"} for G${game}:`;
  if (!ban) return `${lead} bans are done, expect ${target.left.map((e) => champ(e.champ).name).join(" or ")} or off-meta.`;
  const others = target.left.filter((e) => e.champ !== ban.champ);
  const then = others.length === 0 ? " to force off-meta" : others.length === 1 ? `, leaving only ${champ(others[0].champ).name}` : `, leaving ${others.length}`;
  return `${lead} pinch-ban ${champ(ban.champ).name}${then}.`;
}
function homeBansLeft(g) {
  return DRAFT_SEQUENCE.slice(g.actions.length).some((s) => s.kind === "ban" && teamOnSide(g, s.side) === "home");
}
function analyzePoolSurvival(series, scoutProfile) {
  const g = series.games[series.active];
  const final = series.active + 1 >= series.format;
  const game = final ? g.n : g.n + 1;
  const home = survivors(series, series.home, "home", final);
  const away = survivors(series, scoutProfile, "away", final);
  const base = { game, horizon: final ? "final" : "next", home, away };
  const quiet = (alert) => ({ ...base, target: null, pinchBan: null, guard: null, alert });
  if (series.mode === "standard") return quiet("Standard draft: nothing carries over between games, so no pool runs out.");
  const field = thinnest(away);
  const ours = thinnest(home)[0];
  const guard = ours && ours.left.length <= 2 ? ours : null;
  if (!field.length) return { ...quiet(`${scoutProfile.tag} has no scouted role left to draft in G${game}.`), guard };
  const target = field[0].status === "SAFE" ? null : field[0];
  const canBan = !final || homeBansLeft(g);
  const from = target && canBan ? field.find((r) => r.left.length > 0 && r.status !== "SAFE") : void 0;
  const pinchBan = from ? { champ: banChoice(from, field), role: from.role, player: from.player } : null;
  return { ...base, target, pinchBan, guard, alert: coachCall(scoutProfile.tag, game, target, pinchBan) };
}

// src/mcp/coaching.ts
function* banTurns(series, actor) {
  let line = series;
  let seenPhaseOne = false;
  while (true) {
    const game = activeGame(line);
    const step = currentStep(game);
    if (!step) {
      if (seenPhaseOne || line.active + 1 >= line.format) return;
      line = setActive(line, line.active + 1);
      continue;
    }
    if (step.kind === "ban" && teamOnSide(game, step.side) === actor) {
      if (step.phase === "Ban Phase 2") {
        yield line;
        return;
      }
      if (!seenPhaseOne) yield line;
      seenPhaseOne = true;
    }
    line = autoStep(line);
  }
}
function rankBans(line, target, limit) {
  const game = activeGame(line);
  const step = currentStep(game);
  const pools = poolStatus(line, target);
  const filled = game.roles[sideOfTeam(game, target)];
  const scouted = pools.filter((p) => p.entries.some((e) => e.tier !== "Pocket")).map((p) => p.role);
  const core = pools.map((p) => ({
    role: p.role,
    open: p.entries.filter((e) => e.state === "open" && e.tier !== "Pocket").map((e) => e.champ)
  }));
  const entropy = (ban) => poolEntropy(Object.fromEntries(
    core.map((p) => [p.role, p.open.filter((id) => id !== ban).length])
  ), scouted);
  const hBefore = entropy();
  const baseline = tier1Cliff(line, line.mode, target);
  const targets = pinchBanTargets(line, target, limit).map(({ champ: id, value, reasons }) => {
    const pool = pools.find((p) => !filled[p.role] && p.entries.some((e) => e.champ === id && e.state === "open"));
    const role = pool.role;
    const before = core.find((p) => p.role === role).open;
    const remaining = before.filter((c) => c !== id);
    const hAfter = entropy(id);
    const after = tier1Cliff(act(line, id), line.mode, target);
    const base = baseline.roles.find((r) => r.role === role);
    const projected = after.roles.find((r) => r.role === role);
    const cliff = projected.cells.slice(line.active).map((cell) => ({
      game: cell.game,
      openTier1: cell.open.length,
      delta: cell.open.length - base.cells[cell.game - 1].open.length,
      belowDemand: cell.open.length < after.demand
    }));
    return {
      champ: id,
      name: champ(id).name,
      role,
      score: value,
      survivalTier: survivalStatus(before.length),
      comfortBefore: before.length,
      remainingComfort: remaining,
      comfortAfter: remaining.length,
      tierAfter: survivalStatus(remaining.length),
      deltaH: hBefore === null || hAfter === null ? null : hAfter - hBefore,
      cliff,
      rationale: reasons.map((r) => r.label).join(" \xB7 ")
    };
  });
  return { phase: step.phase, slot: step.label, game: game.n, side: step.side, targets };
}
function banSheet(series, side, limit) {
  const game = activeGame(series);
  const actor = teamOnSide(game, side);
  const target = other(actor);
  const phases = Array.from(banTurns(series, actor), (line) => rankBans(line, target, limit));
  return { game: game.n, slot: currentStep(game)?.label, mode: series.mode, side, actor, target, phases };
}
function compareLocks(series, champA, champB) {
  const a = act(series, champA);
  const b = act(series, champB);
  const first = saveLineBranch(series, a, champ(champA).name);
  const pair = saveLineBranch(first.series, b, champ(champB).name);
  const branch = (id) => pair.series.branches.find((x2) => x2.id === id);
  const diff = compareBranches(branch(first.id), branch(pair.id), series.away, series);
  const edge2 = (line) => {
    const { blue, red } = evaluate(line);
    return OBJECTIVES.map(({ axis }) => blue.radar[axis] - red.radar[axis]);
  };
  const x = edge2(a);
  const y = edge2(b);
  const objectives = OBJECTIVES.map(({ axis, name }, i) => ({ axis, name, a: x[i], b: y[i], delta: y[i] - x[i] }));
  const forecast = (line) => forecastPoolCost(series, projectSeries(line, series.mode));
  const costsA = forecast(a);
  const costsB = forecast(b);
  const fallout = costsA.map((cost, i) => {
    const team = (key) => ({
      a: cost[key].after,
      b: costsB[i][key].after,
      entropyA: cost[key].hAfter,
      entropyB: costsB[i][key].hAfter
    });
    return { game: cost.nextGame, home: team("home"), away: team("away") };
  });
  return {
    game: activeGame(series).n,
    slot: currentStep(activeGame(series))?.label,
    mode: series.mode,
    perspective: diff.perspective,
    delta: "B - A",
    a: { champ: champA, name: champ(champA).name, edge: diff.a.edge },
    b: { champ: champB, name: champ(champB).name, edge: diff.b.edge },
    edgeDelta: diff.edgeDelta,
    teams: diff.teams,
    objectives,
    burns: diff.burns,
    fallout
  };
}
function stageBrief(series, maxChars) {
  const game = activeGame(series);
  const step = currentStep(game);
  const top = recommend(series, 1)[0];
  const tp = draftEdgeTrajectory(series).turningPoint;
  const survival = analyzePoolSurvival(series, series.away);
  const actor = teamOnSide(game, step.side);
  const [turn] = banTurns(series, actor);
  const ban = turn && pinchBanTargets(turn, other(actor), 1)[0];
  const alert = (row) => row && `${discordSafe(series[row.team].tag, 8)} ${row.role} ${row.status} \xB7 ${row.left.length} comfort left`;
  const alerts = [alert(survival.target), alert(survival.guard)].filter(Boolean);
  const signed = (n) => n > 0 ? `+${n}` : String(n);
  const summary = [
    `**Coach Brief \xB7 G${game.n} ${step.label} \xB7 ${step.side} ${step.kind}**`,
    `#1 ${champ(top.champ).name} ${top.role ?? ""} (${signed(top.score)})`,
    tp && `Turning Point \xB7 ${tp.slot} ${champ(tp.champId).name} ${signed(tp.delta)}`,
    `2026 \xB7 ${OBJECTIVES.map((o) => o.name).join(" \xB7 ")}`,
    ban && `Pinch-ban G${activeGame(turn).n} ${currentStep(activeGame(turn)).label} \xB7 ${champ(ban.champ).name}`,
    `Fearless G${survival.game} \xB7 ${alerts.join(" / ") || discordSafe(survival.alert, 130)}`
  ].filter(Boolean).join("\n");
  const full = `${summary}

${formatDiscordBrief(series)}`;
  return full.length <= maxChars ? full : summary.slice(0, maxChars);
}
function simulateSequence(series, champIds, mode) {
  let line = mode && mode !== series.mode ? setMode(series, mode) : series;
  const startGame = activeGame(line);
  const startSlot = currentStep(startGame)?.label ?? "complete";
  const startEdge = evaluate(line).edge;
  const steps = [];
  for (let i = 0; i < champIds.length; i += 1) {
    const g = activeGame(line);
    const cur = currentStep(g);
    if (!cur) throw new Error(`Step ${i + 1}: Game ${g.n} draft is already complete.`);
    const id = champIds[i];
    const check = canAct(line, id);
    if (!check.ok) throw new Error(`Step ${i + 1} (${cur.label}): ${check.reason}`);
    const edgeBefore = evaluate(line).edge;
    line = act(line, id);
    const edgeAfter = evaluate(line).edge;
    steps.push({
      step: i + 1,
      game: g.n,
      slot: cur.label,
      side: cur.side,
      kind: cur.kind,
      champ: id,
      name: champ(id).name,
      edgeBefore,
      edgeAfter,
      delta: Number((edgeAfter - edgeBefore).toFixed(1))
    });
  }
  const endGame = activeGame(line);
  const nextStep = currentStep(endGame);
  const evalEnd = evaluate(line);
  const nextRecs = nextStep ? recommend(line, 3).map((r) => ({
    champ: r.champ,
    name: champ(r.champ).name,
    role: r.role,
    score: r.score
  })) : [];
  return {
    mode: line.mode,
    startGame: startGame.n,
    startSlot,
    startEdge,
    endGame: endGame.n,
    nextSlot: nextStep?.label ?? "complete",
    finalEdge: evalEnd.edge,
    netDelta: Number((evalEnd.edge - startEdge).toFixed(1)),
    damageSplit: {
      blue: evalEnd.blue.damage,
      red: evalEnd.red.damage
    },
    steps,
    nextRecommendations: nextRecs
  };
}
function opponentDossier(series, team = "away", banLimit = 5) {
  const game = activeGame(series);
  const squad = series[team];
  const side = sideOfTeam(game, team);
  const pools = poolStatus(series, team);
  const survival = analyzePoolSurvival(series, squad);
  const cliff = tier1Cliff(series, series.mode, team);
  const topBans = pinchBanTargets(series, team, banLimit).map((b) => ({
    champ: b.champ,
    name: champ(b.champ).name,
    value: b.value,
    reasons: b.reasons.map((r) => r.label)
  }));
  const roles = pools.map((p) => {
    const openCore = p.entries.filter((e) => e.state === "open" && e.tier !== "Pocket");
    const locked = p.entries.filter((e) => e.state !== "open");
    const cliffRole = cliff.roles.find((r) => r.role === p.role);
    const futureMin = cliffRole ? Math.min(...cliffRole.cells.slice(series.active).map((c) => c.open.length)) : 0;
    const rosterEntry = squad.roster.find((r) => r.role === p.role);
    return {
      role: p.role,
      player: p.player,
      filledInGame: game.roles[side][p.role] ? champ(game.roles[side][p.role]).name : null,
      openCoreCount: openCore.length,
      survivalTier: survivalStatus(openCore.length),
      openChampions: p.entries.filter((e) => e.state === "open").map((e) => {
        const meta = rosterEntry?.pool.find((m) => m.champ === e.champ);
        return {
          champ: e.champ,
          name: champ(e.champ).name,
          tier: e.tier,
          games: meta?.games ?? null,
          winRate: meta?.winRate ?? null
        };
      }),
      lockedOrSpent: locked.map((e) => ({
        champ: e.champ,
        name: champ(e.champ).name,
        state: e.state
      })),
      minProjectedTier1Supply: futureMin
    };
  });
  const mostVulnerable = [...roles].sort((a, b) => a.openCoreCount - b.openCoreCount)[0] ?? null;
  return {
    game: game.n,
    mode: series.mode,
    teamKey: team,
    teamName: squad.name,
    teamTag: squad.tag,
    side,
    fearlessAlert: survival.alert,
    firstCliffGame: cliff.first?.game ?? null,
    mostVulnerableRole: mostVulnerable ? {
      role: mostVulnerable.role,
      player: mostVulnerable.player,
      openCoreCount: mostVulnerable.openCoreCount,
      survivalTier: mostVulnerable.survivalTier
    } : null,
    roles,
    topTargetBans: topBans
  };
}

// src/engine/lookahead.ts
var REPLY_LIMIT = 2;
function play(series, step, id, role) {
  const next = act(series, id);
  return {
    next,
    action: { champ: id, slot: step.label, kind: step.kind, role: step.kind === "pick" ? roleOf(activeGame(next).roles[step.side], id) : role }
  };
}
function forecastAction(series, step) {
  let rec;
  try {
    rec = recommendNextSlot(series);
  } catch (error) {
    if (error instanceof DraftError) return null;
    throw error;
  }
  return rec ? play(series, step, rec.champ, rec.role) : null;
}
var edge = (state, side) => {
  const value = evaluate(state).edge;
  return side === "blue" ? value : -value || 0;
};
var swing = (a, b) => Math.round((b - a) * 10) / 10 || 0;
function homePickStep(series) {
  const game = activeGame(series);
  const step = currentStep(game);
  return step?.kind === "pick" && teamOnSide(game, step.side) === "home" ? step : null;
}
function prepare(series, turn, candidate) {
  const lock = play(series, turn, candidate, null);
  const onePlyEdge = edge(lock.next, turn.side);
  const followThrough = [];
  let state = lock.next;
  let step = currentStep(activeGame(state));
  while (step?.side === turn.side) {
    const forecast = forecastAction(state, step);
    if (!forecast) break;
    followThrough.push(forecast.action);
    state = forecast.next;
    step = currentStep(activeGame(state));
  }
  return { lock: lock.action, onePlyEdge, followThrough, state, step, beforeReplyEdge: followThrough.length ? edge(state, turn.side) : onePlyEdge };
}
function finishReply(first, step) {
  const replies = [first.action];
  let state = first.next;
  let next = currentStep(activeGame(state));
  while (next?.side === step.side && next.kind === step.kind) {
    const forecast = forecastAction(state, next);
    if (!forecast) break;
    replies.push(forecast.action);
    state = forecast.next;
    next = currentStep(activeGame(state));
  }
  if (step.kind === "pick") {
    for (const reply of replies) reply.role = roleOf(activeGame(state).roles[step.side], reply.champ);
  }
  return { replies, state, next };
}
function strongestThreat(state, side, candidate, replies) {
  const ourPicks = gamePicks(activeGame(state))[side];
  const threats = replies.map((action) => {
    const c = champ(action.champ);
    const counters = action.kind === "pick" ? ourPicks.filter((id) => c.counters.includes(id)) : [];
    return { action, tag: c.tags[0] ?? null, countersCandidate: counters.includes(candidate), counters };
  });
  return threats.find((t) => t.countersCandidate) ?? threats.find((t) => t.counters.length) ?? threats[0] ?? null;
}
function counterReplyTree(series, candidate) {
  const turn = homePickStep(series);
  if (!turn || !canAct(series, candidate).ok) return null;
  const { lock, followThrough, state, step, onePlyEdge, beforeReplyEdge } = prepare(series, turn, candidate);
  const lines = [];
  if (step && step.side !== turn.side) {
    const ranked = recommend(state, REPLY_LIMIT);
    const firstReplies = ranked.map((rec) => play(state, step, rec.champ, rec.role));
    if (!firstReplies.length) {
      const fallback = forecastAction(state, step);
      if (fallback) firstReplies.push(fallback);
    }
    for (const first of firstReplies) {
      const reply = finishReply(first, step);
      const afterReplyEdge = edge(reply.state, turn.side);
      const threat = strongestThreat(reply.state, turn.side, candidate, reply.replies);
      const bridge = [];
      let next = reply.next;
      let end = reply.state;
      let answer = null;
      while (next) {
        const forecast = forecastAction(end, next);
        if (!forecast) break;
        end = forecast.next;
        if (next.side === turn.side && next.kind === "pick") {
          answer = forecast.action;
          break;
        }
        bridge.push(forecast.action);
        next = currentStep(activeGame(end));
      }
      lines.push({
        rank: lines.length + 1,
        replies: reply.replies,
        threat,
        afterReplyEdge,
        netSwing: swing(beforeReplyEdge, afterReplyEdge),
        bridge,
        answer,
        afterAnswerEdge: end === reply.state ? afterReplyEdge : edge(end, turn.side),
        outcome: answer ? "answered" : next ? "no-legal-move" : "final",
        poolCost: forecastPoolCost(series, end)
      });
    }
  }
  return {
    start: activeGame(series),
    lock,
    mode: series.mode,
    followThrough,
    onePlyEdge,
    beforeReplyEdge,
    lines,
    stop: lines.length ? "answered" : step ? "no-legal-move" : "final"
  };
}

// src/mcp/server.ts
var PROTOCOL_VERSION = "2024-11-05";
var SERVER_INFO = { name: "draftbook-mcp", version: "3.14.0" };
var TOOLS = [
  {
    name: "draftbook_recommend_next",
    description: "Return the top ranked Fearless Draft recommendations for the active slot with signed score reasons and composite draft edge.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 8, default: 5 }
      },
      additionalProperties: false
    }
  },
  {
    name: "draftbook_2ply_tree",
    description: "Expand a 2-ply counter-reply lookahead tree (Our Lock -> Opponent Top 2 Replies -> Our Cleanest Answer) with G4/G5 Fearless pool cost.",
    inputSchema: {
      type: "object",
      properties: {
        champion: { type: "string", description: "Optional champion ID to evaluate; defaults to the #1 recommendation." }
      },
      additionalProperties: false
    }
  },
  {
    name: "draftbook_fearless_cliff",
    description: "Forecast G1->G5 Tier-1 champion depletion across Hard Fearless and Soft Fearless for both squads.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "draftbook_grid_proof",
    description: "Return the verified license-clean aggregate walk-forward backtest across 745 GRID LoL series (16,430 held-out picks).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "draftbook_edge_trajectory",
    description: "Replay locked picks in the active game sequentially to return pick-by-pick composite edge trajectory and the exact Draft Turning Point.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "draftbook_ban_sheet",
    description: "Rank legal pinch bans per phase at the next ban turns for the selected team. Includes comfort depth, entropy change and projected Tier-1 supply.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 8, default: 5, description: "Maximum targets per phase." },
        side: { type: "string", enum: ["blue", "red"], description: "Current side of the banning team. Defaults to the team on the clock." }
      },
      additionalProperties: false
    }
  },
  {
    name: "draftbook_compare_branches",
    description: "Compare two legal locks at the current slot. Deltas are B minus A. Project remaining slots with the top recommendation for G4/G5 comfort fallout.",
    inputSchema: {
      type: "object",
      properties: {
        champA: { type: "string", description: "Champion ID or display name. Defaults to #1." },
        champB: { type: "string", description: "Champion ID or display name. Defaults to #2." }
      },
      additionalProperties: false
    }
  },
  {
    name: "draftbook_stage_brief",
    description: "Return paste-ready Discord Markdown with the active call, Turning Point, objective windows, pinch ban and Fearless alerts.",
    inputSchema: {
      type: "object",
      properties: { maxChars: { type: "integer", minimum: 500, maximum: 2e3, default: 1900 } },
      additionalProperties: false
    }
  },
  {
    name: "draftbook_simulate_sequence",
    description: "Replay and validate a sequence of 1-10 legal champion picks/bans from the active Fearless slot (defaults to a 3-step #1 projection), reporting step-by-step edge deltas, damage split, and next calls.",
    inputSchema: {
      type: "object",
      properties: {
        actions: {
          type: "array",
          minItems: 1,
          maxItems: 10,
          items: { type: "string" },
          description: "Champion IDs or display names to lock sequentially. Omit to simulate 3 top-ranked steps."
        },
        mode: {
          type: "string",
          enum: ["hard", "soft", "standard"],
          description: "Optional Fearless ruleset override (hard, soft, or standard)."
        }
      },
      additionalProperties: false
    }
  },
  {
    name: "draftbook_opponent_dossier",
    description: "Return a full scouting dossier for the opponent (or own squad): per-role Signature/Comfort/Pocket depth, Fearless pool erosion, most vulnerable pinch-ban role, and top target bans.",
    inputSchema: {
      type: "object",
      properties: {
        team: {
          type: "string",
          enum: ["away", "home"],
          default: "away",
          description: "away = opponent scouting dossier (default), home = Cloud9 self-scout."
        },
        banLimit: {
          type: "integer",
          minimum: 1,
          maximum: 8,
          default: 5
        }
      },
      additionalProperties: false
    }
  }
];
var normalize = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
function resolveChampion(input) {
  const key = normalize(input);
  if (!key) return null;
  return CHAMPIONS.find((c) => c.id === key || normalize(c.name) === key)?.id ?? null;
}
function integerArg(args, key, min, max, fallback) {
  const value = args[key];
  if (value === void 0) return fallback;
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${key} must be an integer from ${min} to ${max}.`);
  }
  return value;
}
function executeTool(name, args = {}) {
  const series = demoMidSeries();
  if (name === "draftbook_recommend_next") {
    const limit = Math.max(1, Math.min(8, Number(args.limit) || 5));
    const game = series.games[series.active];
    const step = currentStep(game);
    const recs = recommend(series, limit);
    return {
      game: game.n,
      mode: series.mode,
      slot: step?.label ?? "complete",
      currentEdge: evaluate(series).edge,
      recommendations: recs.map((r) => ({
        champ: r.champ,
        name: champ(r.champ).name,
        role: r.role,
        score: r.score,
        reasons: r.reasons
      }))
    };
  }
  if (name === "draftbook_2ply_tree") {
    const game = series.games[series.active];
    const step = currentStep(game);
    if (!step || step.kind !== "pick" || teamOnSide(game, step.side) !== "home") {
      throw new Error(`2-ply tree needs a ${series.home.tag} pick slot; active G${game.n} slot is ${step?.label ?? "complete"}.`);
    }
    const asked = typeof args.champion === "string" && args.champion.trim() ? args.champion : null;
    const targetId = asked === null ? recommend(series, 1)[0]?.champ : resolveChampion(asked);
    if (!targetId) throw new Error(asked === null ? `No legal candidate available for ${step.label}.` : `Unknown champion "${asked}".`);
    const check = canAct(series, targetId);
    if (!check.ok) throw new Error(`${check.reason} \u2014 cannot lock at G${game.n} ${step.label}.`);
    const tree = counterReplyTree(series, targetId);
    if (!tree) throw new Error(`No 2-ply tree for ${champ(targetId).name} at ${step.label}.`);
    return tree;
  }
  if (name === "draftbook_fearless_cliff") {
    const f = forecastCliff(series);
    const summarize = (b) => ({
      firstCliff: b.first,
      totalsByGame: b.roles[0].cells.map((c, idx) => ({
        game: c.game,
        openTier1: b.roles.reduce((sum, r) => sum + (r.cells[idx]?.open.length ?? 0), 0)
      }))
    });
    return {
      mode: series.mode,
      hard: summarize(f.hard),
      softHome: summarize(f.soft),
      softAway: summarize(f.softOpp)
    };
  }
  if (name === "draftbook_grid_proof") {
    return BACKTEST_PROOF;
  }
  if (name === "draftbook_edge_trajectory") {
    const game = series.games[series.active];
    const traj = draftEdgeTrajectory(series);
    return {
      game: game.n,
      mode: series.mode,
      finalEdge: traj.finalEdge,
      turningPoint: traj.turningPoint ? { ...traj.turningPoint, name: champ(traj.turningPoint.champId).name } : null,
      points: traj.points.map((p) => ({ ...p, name: champ(p.champId).name }))
    };
  }
  if (name === "draftbook_ban_sheet") {
    const side = args.side === void 0 ? currentStep(series.games[series.active])?.side : args.side;
    if (side !== "blue" && side !== "red") throw new Error("side must be blue or red.");
    return banSheet(series, side, integerArg(args, "limit", 1, 8, 5));
  }
  if (name === "draftbook_compare_branches") {
    const recs = recommend(series, 2);
    const candidate = (key, rank) => {
      const input = args[key] === void 0 ? recs[rank]?.champ : args[key];
      if (typeof input !== "string" || !input.trim()) throw new Error(`${key} must be a champion ID or display name.`);
      const id = resolveChampion(input);
      if (!id) throw new Error(`Unknown champion "${input}".`);
      return id;
    };
    return compareLocks(series, candidate("champA", 0), candidate("champB", 1));
  }
  if (name === "draftbook_stage_brief") {
    return stageBrief(series, integerArg(args, "maxChars", 500, 2e3, 1900));
  }
  if (name === "draftbook_simulate_sequence") {
    const modeArg = args.mode;
    let mode;
    if (modeArg !== void 0) {
      if (modeArg !== "hard" && modeArg !== "soft" && modeArg !== "standard") {
        throw new Error("mode must be hard, soft, or standard.");
      }
      mode = modeArg;
    }
    let ids;
    if (args.actions === void 0) {
      let probe = mode && mode !== series.mode ? setMode(series, mode) : series;
      ids = [];
      for (let i = 0; i < 2; i += 1) {
        const next = recommend(probe, 1)[0]?.champ;
        if (!next) break;
        ids.push(next);
        probe = act(probe, next);
      }
    } else {
      if (!Array.isArray(args.actions) || args.actions.length < 1 || args.actions.length > 10) {
        throw new Error("actions must be an array of 1 to 10 champion IDs or display names.");
      }
      ids = args.actions.map((raw, idx) => {
        if (typeof raw !== "string" || !raw.trim()) {
          throw new Error(`actions[${idx}] must be a non-empty champion ID or display name.`);
        }
        const resolved = resolveChampion(raw);
        if (!resolved) throw new Error(`Unknown champion "${raw}" at actions[${idx}].`);
        return resolved;
      });
    }
    return simulateSequence(series, ids, mode);
  }
  if (name === "draftbook_opponent_dossier") {
    const team = args.team === void 0 ? "away" : args.team;
    if (team !== "away" && team !== "home") throw new Error("team must be away or home.");
    return opponentDossier(series, team, integerArg(args, "banLimit", 1, 8, 5));
  }
  throw new Error(`Unknown MCP tool: ${name}`);
}
var isRecord = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var PARSE_ERROR = { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } };
function handleMcpRequest(msg) {
  if (!isRecord(msg)) return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } };
  const method = typeof msg.method === "string" ? msg.method : void 0;
  const id = typeof msg.id === "string" || typeof msg.id === "number" ? msg.id : null;
  const params = isRecord(msg.params) ? msg.params : {};
  if (method?.startsWith("notifications/")) return null;
  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: { protocolVersion: PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo: SERVER_INFO }
    };
  }
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  if (method === "tools/call") {
    const toolName = String(params.name ?? "");
    const toolArgs = isRecord(params.arguments) ? params.arguments : {};
    try {
      const data = executeTool(toolName, toolArgs);
      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }], isError: false }
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: `Error: ${err instanceof Error ? err.message : String(err)}` }], isError: true }
      };
    }
  }
  if (id === null) return null;
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}
function startStdioServer() {
  process.stdout.on("error", () => {
  });
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.toLowerCase().startsWith("content-length:")) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      process.stdout.write(`${JSON.stringify(PARSE_ERROR)}
`);
      return;
    }
    const resp = handleMcpRequest(msg);
    if (resp) process.stdout.write(`${JSON.stringify(resp)}
`);
  });
}
if (typeof process !== "undefined" && process.argv[1]?.endsWith("draftbook-mcp.mjs")) {
  startStdioServer();
}
export {
  PARSE_ERROR,
  PROTOCOL_VERSION,
  SERVER_INFO,
  TOOLS,
  executeTool,
  handleMcpRequest,
  resolveChampion,
  startStdioServer
};
