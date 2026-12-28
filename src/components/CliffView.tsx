import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { champ } from '../data/champions';
import { cliffCall, forecastCliff, type CliffBoard, type CliffCell, type CliffRole } from '../engine/cliff';
import { ROLES, type Series } from '../engine/types';
import { RoleCrest } from './Glyphs';

/** Colour step of a cell: none left, past the cliff, one pick of headroom or less, or healthy. */
function level(open: number, demand: number): 'dry' | 'short' | 'thin' | 'ok' {
  if (open === 0) return 'dry';
  if (open < demand) return 'short';
  return open <= demand + 1 ? 'thin' : 'ok';
}

/** G1→G5 Tier-1 supply per role: Hard Fearless beside Soft Fearless for each team. */
export function CliffView({ series, toggle }: { series: Series; toggle: ReactNode }) {
  // Notes are deliberately not a dependency: typing them must not replay the series.
  const forecast = useMemo(() => forecastCliff(series), [series.games, series.mode, series.active, series.home, series.away]);
  const own = series.mode === 'soft' ? forecast.soft : series.mode === 'hard' ? forecast.hard : null;
  const Icon = own?.first ? ShieldAlert : ShieldCheck;
  const now = series.games[series.active].n;

  return (
    <div className="cliff">
      <div className="panel-h cmp-head">
        <span className="t">Tier-1 meta cliff · G1→G{series.format}</span>
        <span className="label">Tier-1 champions still unlocked going into each game</span>
        {toggle}
      </div>
      <div className="cliff-boards">
        <Board board={forecast.hard} title="Hard Fearless" sub="both teams" active={series.mode === 'hard'} now={now} />
        <Board board={forecast.soft} title={`Soft · ${series.home.tag}`} sub="own picks" active={series.mode === 'soft'} now={now} />
        <Board board={forecast.softOpp} title={`Soft · ${series.away.tag}`} sub="own picks" active={false} now={now} />
      </div>
      <p className={`cliff-call${own?.first ? ' hit' : ''}`}>
        <Icon size={14} />
        <span>{cliffCall(series, forecast)}</span>
      </p>
      <p className="cliff-key">
        Cliff: fewer Tier-1s open than the game&apos;s picks for the role (Hard 2, Soft 1). Dashed games are projected with the coach&apos;s #1 picks. Bans never lock; flex picks count in every role.
      </p>
    </div>
  );
}

function Board({ board, title, sub, active, now }: { board: CliffBoard; title: string; sub: string; active: boolean; now: number }) {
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
              <th key={c.game} className={`${c.projected ? 'proj' : ''}${c.game === now ? ' now' : ''}`}>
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
