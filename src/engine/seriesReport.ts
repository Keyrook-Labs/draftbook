import { CHAMPIONS, champ } from '../data/champions';
import { cliffCall, forecastCliff, tier1Cliff } from './cliff';
import {
  DRAFT_SEQUENCE,
  activeGame,
  currentStep,
  fearlessLocks,
  gameBans,
  gamePicks,
  isComplete,
  roleOf,
  seriesScore,
  stepLabelOf,
  teamOnSide,
  teamProfile,
} from './draft';
import { readFlex, sideFlex } from './flex';
import { projectBranchDomino, projectFearlessDomino } from './fearlessDomino';
import { counterReplyTree, type ForecastAction } from './lookahead';
import { OBJECTIVES, evaluate, recommend, type Radar } from './macro';
import { analyzePoolSurvival, sheetPinchBans, type RoleSurvival } from './poolSurvival';
import { ROLES, type FearlessMode, type GameDraft, type Series, type Side, type TeamKey } from './types';

/**
 * DRAFTBOOK Bo3/Bo5 coaching report as one Markdown file. Pure and
 * deterministic (no clock, no DOM); the UI turns it into a download.
 */

export interface SeriesReport {
  filename: string;
  markdown: string;
}

const NOTES_LIMIT = 5000;
const SIDES: readonly Side[] = ['blue', 'red'];
const SIDE_NAME: Record<Side, string> = { blue: 'Blue', red: 'Red' };
const MODE: Record<FearlessMode, { name: string; rule: string }> = {
  hard: { name: 'Hard Fearless', rule: 'every pick locks for both teams' },
  soft: { name: 'Soft Fearless', rule: 'each team locks only its own picks' },
  standard: { name: 'Standard draft', rule: 'nothing locks' },
};

/** Control and bidirectional-override characters, which can hide or reorder text. */
const UNSAFE_CHARS = /[\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/**
 * Make imported or typed text inert in Markdown: one line, length capped, no
 * formatting, HTML, table pipes, `@mentions` or bare links.
 */
export function mdSafe(text: string, max = 60): string {
  const flat = text.replace(UNSAFE_CHARS, ' ').replace(/\s+/g, ' ').trim();
  const short = flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
  return short
    .replace(/[\\`*_~[\]|<>#&$]/g, '\\$&')
    .replace(/@/g, '@\u200b')
    .replace(/:\/\/|\bwww\./gi, '$&\u200b');
}

const slug = (name: string, fallback: string): string =>
  [...name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')].slice(0, 40).join('').replace(/^-+|-+$/g, '') || fallback;

/** `draftbook-<teamA>-vs-<teamB>-report.md`, safe on any file system. */
export function reportFilename(series: Series): string {
  return `draftbook-${slug(series.home.name, 'home')}-vs-${slug(series.away.name, 'away')}-report.md`;
}

const table = (head: string[], rows: string[][]): string[] => [head, head.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`);

const names = (ids: readonly string[]) => ids.map((id) => champ(id).name).join(', ');

const tagOf = (series: Series, team: TeamKey) => mdSafe(teamProfile(series, team).tag, 12);
const nameOf = (series: Series, team: TeamKey) => mdSafe(teamProfile(series, team).name);

function summary(series: Series): string[] {
  const g = activeGame(series);
  const step = currentStep(g);
  const score = seriesScore(series);
  const [us, them] = [tagOf(series, 'home'), tagOf(series, 'away')];
  // Locked going into the active game, and once its picks lock too.
  const count = (gi: number) => {
    const of = (t: TeamKey) => `${fearlessLocks(series, gi, t).size}/${CHAMPIONS.length}`;
    return series.mode === 'soft' ? `${us} ${of('home')}, ${them} ${of('away')}` : of('home');
  };
  const picks = gamePicks(g);
  const after = picks.blue.length && series.mode !== 'standard' ? ` (${count(series.active + 1)} with G${g.n}'s picks)` : '';
  return [
    '## Series summary',
    '',
    ...table(
      ['Item', 'Status'],
      [
        ['Fearless mode', `${MODE[series.mode].name}: ${MODE[series.mode].rule}`],
        ['Series score', `${us} ${score.home}–${score.away} ${them} (Bo${series.format})`],
        ['Cumulative Fearless locks', `${count(series.active)} going into G${g.n}${after}`],
        ['Current draft', step ? `G${g.n} ${step.label}: ${tagOf(series, teamOnSide(g, step.side))} to ${step.kind}` : `G${g.n} draft complete`],
      ],
    ),
  ];
}

/** The open game's comps against the Season 2026 objective clock. */
function objectiveSection(series: Series): string[] {
  const ev = evaluate(series);
  const score = (team: TeamKey, axis: keyof Radar) => {
    const side = ev.blue.team === team ? ev.blue : ev.red;
    return side.curve ? String(side.radar[axis]) : '—';
  };
  return [
    `## Objective windows · G${activeGame(series).n} (Season 2026 clock)`,
    '',
    "How well each comp's picks so far play the window, 0–100.",
    '',
    ...table(
      ['Window', tagOf(series, 'home'), tagOf(series, 'away')],
      OBJECTIVES.map((o) => [o.name, score('home', o.axis), score('away', o.axis)]),
    ),
  ];
}

/** What each flex champion on one side told the other team, in draft order. */
function flexNotes(g: GameDraft, side: Side): string[] {
  const picks = gamePicks(g)[side];
  const now = sideFlex(g.roles[side]);
  // Each side makes three of its picks in Pick Phase 1.
  const phase1 = readFlex(picks.slice(0, 3), g.roles[side]);
  const phase1Over = g.actions.length >= DRAFT_SEQUENCE.findIndex((s) => s.phase === 'Ban Phase 2');
  return picks.flatMap((id) => {
    const c = champ(id);
    if (c.roles.length < 2) return [];
    const role = roleOf(g.roles[side], id);
    const read = now.find((r) => r.champ === id)!;
    if (read.ambiguous) return [`${c.name} FLEX ${read.possibleRoles.join('/')} (assigned ${role})`];
    const early = phase1.find((r) => r.champ === id);
    if (phase1Over && early?.ambiguous) return [`${c.name} hid ${early.possibleRoles.join('/')} into Phase 2 (locked ${role})`];
    return [`${c.name} locked ${role}`];
  });
}

function gameSection(series: Series, g: GameDraft): string[] {
  const result = g.winner ? `${tagOf(series, g.winner)} win` : isComplete(g) ? 'drafted, no result' : g.actions.length ? 'draft in progress' : 'not drafted';
  const title = `### G${g.n} · ${tagOf(series, teamOnSide(g, 'blue'))} Blue vs ${tagOf(series, teamOnSide(g, 'red'))} Red · ${result}`;
  if (!g.actions.length) return [title, '', 'No bans or picks yet.'];
  const bans = gameBans(g);
  const flex = SIDES.flatMap((side) => {
    const notes = flexNotes(g, side);
    return notes.length ? [`- ${tagOf(series, teamOnSide(g, side))}: ${notes.join('; ')}`] : [];
  });
  return [
    title,
    '',
    ...table(
      ['Slot', ...SIDES.map((s) => `${SIDE_NAME[s]} · ${nameOf(series, teamOnSide(g, s))}`)],
      [
        ['Bans', ...SIDES.map((s) => names(bans[s]) || '—')],
        ...ROLES.map((role) => [
          role,
          ...SIDES.map((s) => {
            const id = g.roles[s][role];
            return id ? `${champ(id).name} (${stepLabelOf(g, id)})` : '—';
          }),
        ]),
      ],
    ),
    '',
    'Flex notes:',
    '',
    ...(flex.length ? flex : [gamePicks(g).blue.length ? '- No flex champions picked.' : '- No picks yet.']),
  ];
}

function cliffSection(series: Series): string[] {
  const forecast = forecastCliff(series);
  const board = series.mode === 'hard' ? forecast.hard : series.mode === 'soft' ? forecast.soft : tier1Cliff(series, 'standard');
  const who = series.mode === 'soft' ? ` for ${tagOf(series, 'home')}` : '';
  const projected = board.roles[0].cells.some((c) => c.projected);
  return [
    `## Tier-1 meta cliff (G1→G${series.format})`,
    '',
    `Tier-1 champions still unlocked${who} per role going into each game, under ${MODE[series.mode].name}. Names are shown once two or fewer are left.`,
    '',
    ...table(
      ['Role', ...series.games.map((g) => `G${g.n}`), 'Cliff'],
      board.roles.map((r) => [
        r.role,
        ...r.cells.map((c) => `${c.open.length}${c.open.length && c.open.length <= 2 ? ` (${names(c.open)})` : ''}${c.projected ? ' \\*' : ''}`),
        r.cliffAt ? `**G${r.cliffAt}**` : 'none',
      ]),
    ),
    '',
    ...(projected ? ["\\* Projected: assumes the coach's #1 pick and ban at every slot still to be drafted.", ''] : []),
    `**Coach call:** ${mdSafe(cliffCall(series, forecast), 400)}`,
  ];
}

function survivalSection(series: Series): string[] {
  const survival = analyzePoolSurvival(series, series.away);
  const { game, lead, rest } = sheetPinchBans(series, survival);
  const { guard } = survival;
  const cells = (r: RoleSurvival) => {
    const left = r.picked ? `drafted ${champ(r.picked).name}` : names(r.left.map((x) => x.champ)) || 'none left';
    return [`${mdSafe(r.player, 40)}: ${left}`, r.picked ? 'Drafted' : `${r.status} · ${r.left.length}`];
  };
  const bans = [
    // The survival call's ban leads even when another champion has a higher pinch value.
    ...(lead ? [`**Pool break:** ${champ(lead.champ).name} (${lead.value.toFixed(1)}), ${mdSafe(lead.player, 40)} (${lead.role})`] : []),
    ...rest.map((p) => `${champ(p.champ).name} (${p.value.toFixed(1)}): ${mdSafe(p.reasons[0]?.label.replace(/ — \d+ left$/, '') ?? '', 100)}`),
  ];
  return [
    '## Pool survival and pinch bans',
    '',
    `Signature and Comfort champions ${survival.horizon === 'final' ? 'still draftable in' : 'left for'} G${survival.game}. Pocket picks are not counted.`,
    '',
    ...table(
      ['Role', nameOf(series, 'home'), 'Risk', nameOf(series, 'away'), 'Risk'],
      ROLES.map((role, i) => [role, ...cells(survival.home[i]), ...cells(survival.away[i])]),
    ),
    '',
    `**Coach call:** ${mdSafe(survival.alert, 400)}`,
    ...(guard
      ? ['', `**Guard ${tagOf(series, 'home')} ${guard.role}:** ${guard.left.length ? `only ${names(guard.left.map((x) => x.champ))} left` : 'no sig/comfort pick left'} for G${survival.game}.`]
      : []),
    '',
    `### Pinch-ban targets vs ${tagOf(series, 'away')} · G${game}`,
    '',
    ...(bans.length ? bans.map((b, i) => `${i + 1}. ${b}`) : ['No open comfort picks left to pinch.']),
  ];
}

/** Typed notes as a quote block, one escaped line per line, so none can start a list or heading. */
function notesSection(notes: string): string[] {
  const text = notes.trim();
  const capped = text.length > NOTES_LIMIT ? `${text.slice(0, NOTES_LIMIT - 1)}…` : text;
  const lines = capped.split(/\r\n?|\n|\u2028|\u2029/).map((line) =>
    mdSafe(line, NOTES_LIMIT)
      .replace(/^[-+=]/, '\\$&')
      .replace(/^(\d+)([.)])/, '$1\\$2'),
  );
  // A trailing backslash keeps the coach's line breaks.
  const quoted = lines.map((line, i) => (line ? `> ${line}${lines[i + 1] ? '\\' : ''}` : '>'));
  return ['## Coach gameplan notes', '', ...(text ? quoted : ['No gameplan notes yet.'])];
}

const moveLabel = (m: ForecastAction) => `${m.slot} ${champ(m.champ).name}${m.role ? ` (${m.role})` : ''}`;
const signedEdge = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(1)}`;

function counterReplyDominoSection(series: Series): string[] {
  const g = activeGame(series);
  const step = currentStep(g);
  const top = step?.kind === 'pick' && teamOnSide(g, step.side) === 'home' ? recommend(series, 1)[0] : null;
  const tree = top ? counterReplyTree(series, top.champ) : null;
  if (!tree && series.branches.length === 0) return [];

  const out = ['## 2-Ply Counter-Reply & Fearless Domino', ''];
  if (tree) {
    const lockLine = [tree.lock, ...tree.followThrough].map(moveLabel).join(' + ');
    out.push(`Top Coach lock for G${g.n} (${tagOf(series, 'home')}): **${lockLine}** (edge before reply ${signedEdge(tree.beforeReplyEdge)}).`, '');
    if (tree.lines.length) {
      out.push(
        ...table(
          ['Reply Line', `${tagOf(series, 'away')} Reply`, `${tagOf(series, 'home')} Answer`, 'Edge Path', 'Next-Game Domino'],
          tree.lines.map((line) => {
            const picks = [tree.lock, ...tree.followThrough, ...line.replies, ...line.bridge, ...(line.answer ? [line.answer] : [])]
              .filter((m) => m.kind === 'pick')
              .map((m) => m.champ);
            const domino = projectFearlessDomino(series, picks, { game: g.n });
            const edgePath = line.answer
              ? `${signedEdge(line.afterReplyEdge)} → ${signedEdge(line.afterAnswerEdge)}`
              : `${signedEdge(line.afterReplyEdge)} (end)`;
            return [
              `#${line.rank}`,
              line.replies.map(moveLabel).join(' + '),
              line.answer ? moveLabel(line.answer) : line.outcome === 'final' ? 'Draft closes' : 'Hold',
              edgePath,
              mdSafe(domino.stagePacketNote, 80),
            ];
          }),
        ),
        '',
      );
    }
  }
  if (series.branches.length > 0) {
    out.push(
      ...table(
        ['Saved Branch', 'Game', 'Next-Game Domino', `${tagOf(series, 'away')} Burns`, `${tagOf(series, 'home')} Burns`],
        series.branches.map((branch) => {
          const domino = projectBranchDomino(series, branch);
          const awayBurns = domino.enemyComfortBurned.map((b) => champ(b.champion).name).join(', ') || '—';
          const homeBurns = domino.allyComfortBurned.map((b) => champ(b.champion).name).join(', ') || '—';
          return [
            mdSafe(branch.label, 40),
            `G${branch.game}`,
            mdSafe(domino.stagePacketNote, 80),
            awayBurns,
            homeBurns,
          ];
        }),
      ),
    );
  } else if (out.at(-1) === '') {
    out.pop();
  }
  return out;
}

export function formatSeriesReport(series: Series): string {
  const source = series.away.source;
  const counterSection = counterReplyDominoSection(series);
  return [
    `# Draftbook coaching report: ${mdSafe(series.title, 120)}`,
    '',
    `Matchup: ${nameOf(series, 'home')} (${tagOf(series, 'home')}) vs ${nameOf(series, 'away')} (${tagOf(series, 'away')}) · Bo${series.format} · ${MODE[series.mode].name}`,
    '',
    ...summary(series),
    '',
    ...objectiveSection(series),
    '',
    '## Game-by-game drafts',
    '',
    ...series.games.flatMap((g) => [...gameSection(series, g), '']),
    ...cliffSection(series),
    '',
    ...survivalSection(series),
    ...(counterSection.length ? ['', ...counterSection] : []),
    '',
    ...notesSection(series.notes),
    '',
    '---',
    '',
    source
      ? `Data: ${tagOf(series, 'away')} pools come from imported ${mdSafe(source.label, 80)}. Everything else is synthetic, not official Riot or GRID stats.`
      : 'Data: synthetic scrim data, not official Riot or GRID stats.',
    '',
  ].join('\n');
}

export function buildSeriesReport(series: Series): SeriesReport {
  return { filename: reportFilename(series), markdown: formatSeriesReport(series) };
}
