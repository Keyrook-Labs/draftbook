import { FastForward, ShieldAlert, ShieldCheck, Undo2 } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { champ } from '../data/champions';
import { cliffCall, forecastCliff, type CliffBoard, type CliffCell, type CliffRole } from '../engine/cliff';
import { isComplete } from '../engine/draft';
import { dryPools, lockTrail, simRange, type SeriesSim } from '../engine/seriesSim';
import { ROLES, type Series, type TeamKey } from '../engine/types';
import { RoleCrest } from './Glyphs';

/** Colour step of a cell: none left, past the cliff, one pick of headroom or less, or healthy. */
function level(open: number, demand: number): 'dry' | 'short' | 'thin' | 'ok' {
  if (open === 0) return 'dry';
  if (open < demand) return 'short';
  return open <= demand + 1 ? 'thin' : 'ok';
}

interface Props {
  series: Series;
  toggle: ReactNode;
  sim: SeriesSim | null;
  onSimulate: () => void;
  onUndoSim: () => void;
}

/** "Dry going into G5: C9 BOT · APX TOP, BOT", or that no pool is. */
function dryCall(series: Series): string {
  const all = dryPools(series);
  const byTeam = (team: TeamKey) => {
    const roles = all.filter((d) => d.team === team).map((d) => d.role);
    return roles.length ? `${team === 'home' ? series.home.tag : series.away.tag} ${roles.join(', ')}` : '';
  };
  const dry = [byTeam('home'), byTeam('away')].filter(Boolean).join(' · ');
  return dry ? `No sig/comfort pick going into G${series.format}: ${dry}` : `Every pool keeps a sig/comfort pick going into G${series.format}`;
}

/** G1→G5 Tier-1 supply per role: Hard Fearless beside Soft Fearless for each team. */
export function CliffView({ series, toggle, sim, onSimulate, onUndoSim }: Props) {
  // Notes are deliberately not a dependency: typing them must not replay the series.
  const forecast = useMemo(() => forecastCliff(series), [series.games, series.mode, series.active, series.home, series.away]);
  const own = series.mode === 'soft' ? forecast.soft : series.mode === 'hard' ? forecast.hard : null;
  const Icon = own?.first ? ShieldAlert : ShieldCheck;
  const now = series.games[series.active].n;
  const simulated = new Set(sim?.simulated);
  // Compact, so the lock trail stays readable beside the three-way view toggle. The tooltip spells it out.
  const trail = sim && series.mode !== 'standard' ? `${series.mode === 'soft' ? `${series.home.tag} ` : ''}locked ${lockTrail(sim).join('→')}` : 'no lockouts';
  const headline = sim ? `Sim ${simRange(sim)} · ${trail}` : 'Tier-1 champions still unlocked going into each game';

  return (
    <div className="cliff">
      <div className="panel-h cmp-head">
        <span className="t">Tier-1 meta cliff · G1→G{series.format}</span>
        <span className={`label${sim ? ' simtrail' : ''}`} title={sim ? `Simulated ${simRange(sim)} · champions locked going into the first of these games, then after each` : headline}>
          {headline}
        </span>
        {sim ? (
          <button className="tbtn simbtn sim-on" onClick={onUndoSim} title="Return to your draft (Z)">
            <Undo2 size={11} /> Undo Sim
          </button>
        ) : (
          <button
            className="tbtn simbtn"
            onClick={onSimulate}
            disabled={series.games.every(isComplete)}
            title={series.games.every(isComplete) ? 'Every game is already drafted' : `Draft every unfinished game through G${series.format} with the coach's #1 picks and bans. A preview: Z takes it all back.`}
          >
            <FastForward size={11} /> Sim to G{series.format}
          </button>
        )}
        {toggle}
      </div>
      <div className="cliff-boards">
        <Board board={forecast.hard} title="Hard Fearless" sub="both teams" active={series.mode === 'hard'} now={now} simulated={simulated} />
        <Board board={forecast.soft} title={`Soft · ${series.home.tag}`} sub="own picks" active={series.mode === 'soft'} now={now} simulated={simulated} />
        <Board board={forecast.softOpp} title={`Soft · ${series.away.tag}`} sub="own picks" active={false} now={now} simulated={simulated} />
      </div>
      <div className={`cliff-call${own?.first ? ' hit' : ''}`}>
        <Icon size={14} />
        <span className="cliff-call-text">{cliffCall(series, forecast)}</span>
        <CliffTrajectorySvg hard={forecast.hard} soft={forecast.soft} />
      </div>
      <p className="cliff-key">
        {sim
          ? `${dryCall(series)}. Gold games are simulated; the draft is read-only until Undo Sim.`
          : "Cliff: fewer Tier-1s open than the game's picks for the role (Hard 2, Soft 1). Dashed games are projected with the coach's #1 picks. Bans never lock; flex picks count in every role."}
      </p>
    </div>
  );
}

function Board({ board, title, sub, active, now, simulated }: { board: CliffBoard; title: string; sub: string; active: boolean; now: number; simulated: ReadonlySet<number> }) {
  const games = board.roles[0].cells;
  return (
    <section className={`cliff-board${active ? ' active' : ''}`} aria-label={`${title} Tier-1 cliff`}>
      <header>
        <b>{title}</b>
        <span>{sub}</span>
        {board.first ? (
          <em className="cliff-tag first">
            Cliff G{board.first.game} {board.first.role}
          </em>
        ) : (
          <em className="cliff-none">No cliff</em>
        )}
      </header>
      <table>
        <thead>
          <tr>
            <th className="rl" />
            {games.map((c) => (
              <th key={c.game} className={`${c.projected ? 'proj' : ''}${simulated.has(c.game) ? ' sim' : ''}${c.game === now ? ' now' : ''}`}>
                G{c.game}
              </th>
            ))}
            <th className="flag-col" />
          </tr>
        </thead>
        <tbody>
          {ROLES.map((role, i) => {
            const row = board.roles[i];
            return (
              <tr key={role}>
                <th className="rl">
                  <RoleCrest role={role} size={10} /> {role}
                </th>
                {row.cells.map((c) => (
                  <Cell key={c.game} row={row} cell={c} demand={board.demand} />
                ))}
                <td className="flag-col">
                  {row.cliffAt && <em className={`cliff-tag${board.first?.role === role ? ' first' : ''}`}>Cliff G{row.cliffAt}</em>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Cell({ row, cell, demand }: { row: CliffRole; cell: CliffCell; demand: number }) {
  const names = cell.open.map((id) => champ(id).name).join(', ');
  const label = `${row.role} G${cell.game}${cell.projected ? ' (projected)' : ''}: ${cell.open.length} of ${row.total} Tier-1 open`;
  return (
    <td className={`cc ${level(cell.open.length, demand)}${cell.projected ? ' proj' : ''}`} title={names ? `${label} · ${names}` : label} aria-label={label}>
      <b>{cell.open.length}</b>
      <span className="track" aria-hidden="true">
        <i style={{ width: `${row.total ? (100 * cell.open.length) / row.total : 0}%` }} />
      </span>
    </td>
  );
}

/** Compact dual-line SVG sparkline comparing Hard vs Soft Fearless Tier-1 supply from G1 to G5. */
export function CliffTrajectorySvg({ hard, soft }: { hard: CliffBoard; soft: CliffBoard }) {
  const count = hard.roles[0]?.cells.length ?? 0;
  if (count < 2) return null;
  const totals = (b: CliffBoard) =>
    Array.from({ length: count }, (_, g) => b.roles.reduce((sum, r) => sum + (r.cells[g]?.open.length ?? 0), 0));
  const hTotals = totals(hard);
  const sTotals = totals(soft);
  const maxVal = Math.max(1, ...hTotals, ...sTotals);
  const W = 132;
  const H = 26;
  const padX = 6;
  const padY = 4;
  const xAt = (i: number) => padX + (i / (count - 1)) * (W - 2 * padX);
  const yAt = (v: number) => H - padY - (v / maxVal) * (H - 2 * padY);
  const pts = (arr: number[]) => arr.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
  const cliffIdx = hard.first ? hard.roles[0].cells.findIndex((c) => c.game === hard.first!.game) : -1;

  return (
    <div
      className="cliff-spark"
      role="img"
      aria-label={`Tier-1 supply trajectory: Hard Fearless ${hTotals[0]} to ${hTotals[count - 1]}, Soft Fearless ${sTotals[0]} to ${sTotals[count - 1]}`}
    >
      <span className="cliff-spark-meta">
        <i className="hard">H {hTotals[0]}→{hTotals[count - 1]}</i>
        <i className="soft">S {sTotals[0]}→{sTotals[count - 1]}</i>
      </span>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
        <polyline className="spark-soft" points={pts(sTotals)} fill="none" />
        <polyline className="spark-hard" points={pts(hTotals)} fill="none" />
        {hTotals.map((v, i) => (
          <circle
            key={i}
            cx={xAt(i)}
            cy={yAt(v)}
            r={i === cliffIdx ? 3 : 1.7}
            className={i === cliffIdx ? 'spark-dot cliff' : 'spark-dot'}
          />
        ))}
      </svg>
    </div>
  );
}
