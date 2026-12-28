import { ArrowLeft, Printer } from 'lucide-react';
import { champ } from '../data/champions';
import { SYNTHETIC_NOTICE } from '../data/presets';
import { fearlessLocks, gameBans, seriesScore, sideOfTeam, teamProfile } from '../engine/draft';
import { depletionAlerts, evaluate, pinchBanTargets, poolStatus } from '../engine/macro';
import { ROLES, ROLE_NAMES, type Series, type TeamKey } from '../engine/types';
import '../styles/sheet.css';

const name = (id?: string) => (id ? champ(id).name : '—');

export function Sheet({ series }: { series: Series }) {
  const g = series.games[series.active];
  const score = seriesScore(series);
  const shown = series.games.slice(0, Math.max(1, Math.min(4, series.active + 1)));
  const pinch = pinchBanTargets(series, 'away', 6);
  const ev = evaluate(series);
  const alerts = depletionAlerts(series);
  const homeSide = sideOfTeam(g, 'home');
  const mine = homeSide === 'blue' ? ev.blue : ev.red;
  const locks = fearlessLocks(series, series.active, 'home');
  const mode = series.mode === 'hard' ? 'Hard Fearless' : series.mode === 'soft' ? 'Soft Fearless' : 'Standard';

  return (
    <div className="sheet-root">
      <div className="sheet-tools">
        <button onClick={() => (window.location.hash = '#/')}>
          <ArrowLeft size={14} /> Back to desk
        </button>
        <button className="primary" onClick={() => window.print()}>
          <Printer size={14} /> Print A4 landscape
        </button>
      </div>

      <article className="paper" aria-label="Stage sheet">
        <header className="sh-head">
          <div>
            <div className="sh-kicker">DRAFTBOOK · Coach stage sheet</div>
            <h1>
              {series.home.name} <span>vs</span> {series.away.name}
            </h1>
          </div>
          <dl className="sh-meta">
            <div><dt>Format</dt><dd>Bo{series.format}</dd></div>
            <div><dt>Mode</dt><dd>{mode}</dd></div>
            <div><dt>Score</dt><dd className="mono">{score.home}–{score.away}</dd></div>
            <div><dt>Prep for</dt><dd>Game {g.n} · {series.home.tag} {homeSide.toUpperCase()}</dd></div>
            <div><dt>Locked</dt><dd className="mono">{locks.size} champs</dd></div>
          </dl>
        </header>

        <section className="sh-locks">
          <h2>Series fearless lockouts</h2>
          <table>
            <thead>
              <tr>
                <th>Game</th>
                <th>Team</th>
                {ROLES.map((r) => <th key={r}>{r}</th>)}
                <th>Bans</th>
                <th>Res.</th>
              </tr>
            </thead>
            <tbody>
              {shown.flatMap((x) =>
                (['home', 'away'] as TeamKey[]).map((t, k) => {
                  const side = sideOfTeam(x, t);
                  const cur = x.n === g.n;
                  return (
                    <tr key={`${x.n}-${t}`} className={k === 0 ? 'first' : ''}>
                      {k === 0 && <td rowSpan={2} className="gn">G{x.n}{cur ? <small>current</small> : null}</td>}
                      <td className={`tm ${side}`}>{teamProfile(series, t).tag} <small>{side}</small></td>
                      {ROLES.map((r) => <td key={r}>{name(x.roles[side][r])}</td>)}
                      <td className="bans">{gameBans(x)[side].map((b) => champ(b).short).join(', ') || '—'}</td>
                      {k === 0 && <td rowSpan={2} className="res">{x.winner ? `${teamProfile(series, x.winner).tag} W` : cur ? 'LIVE' : '—'}</td>}
                    </tr>
                  );
                }),
              )}
            </tbody>
          </table>
        </section>

        <div className="sh-grid">
          <section>
            <h2>Opponent pinch-ban targets</h2>
            <ol className="sh-pinch">
              {pinch.map((p) => (
                <li key={p.champ}>
                  <b>{champ(p.champ).name}</b>
                  <span className="mono">{p.value.toFixed(1)}</span>
                  <em>{p.reasons[0]?.label}</em>
                </li>
              ))}
              {pinch.length === 0 && <li>No open comfort picks left to pinch.</li>}
            </ol>
          </section>

          <section>
            <h2>Role pool depletion</h2>
            <table className="sh-pool">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>{series.home.tag} open</th>
                  <th>{series.away.tag} open</th>
                  <th>{series.away.tag} remaining comfort</th>
                </tr>
              </thead>
              <tbody>
                {ROLES.map((r, i) => {
                  const h = poolStatus(series, 'home')[i];
                  const a = poolStatus(series, 'away')[i];
                  return (
                    <tr key={r}>
                      <td>{ROLE_NAMES[r]}</td>
                      <td className={`mono${h.open <= 2 ? ' low' : ''}`}>{h.open}/{h.total}</td>
                      <td className={`mono${a.open <= 2 ? ' low' : ''}`}>{a.open}/{a.total}</td>
                      <td>{a.entries.filter((e) => e.state === 'open').map((e) => champ(e.champ).short).join(', ') || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {alerts.length > 0 && (
              <ul className="sh-alerts">
                {alerts.slice(0, 3).map((a) => <li key={a.text}>{a.text}</li>)}
              </ul>
            )}
          </section>

          <section>
            <h2>Macro gameplan</h2>
            <p className="sh-notes">{series.notes || 'No notes yet — add them in Branches & Plan.'}</p>
            <h3>{series.away.tag} macro DNA</h3>
            <ul className="sh-dna">
              <li>First grubs <b>{series.away.macro.grubsPrio}%</b></li>
              <li>First drake <b>{series.away.macro.firstDrakePrio}%</b></li>
              <li>Top-side path <b>{series.away.macro.jgPathTop}%</b></li>
              <li>Herald → tower <b>{series.away.macro.heraldToTower}%</b></li>
              <li>Lane swap <b>{series.away.macro.laneSwap}%</b></li>
            </ul>
            <ul className="sh-bullets">
              {series.away.macro.notes.slice(0, 2).map((n) => <li key={n}>{n}</li>)}
              {mine.cohesion.filter((c) => c.kind === 'need').slice(0, 2).map((c) => <li key={c.label}>Our G{g.n} draft: {c.label}</li>)}
            </ul>
          </section>
        </div>

        <footer className="sh-foot">
          <span>{SYNTHETIC_NOTICE}</span>
          <span className="mono">{series.id} · G{g.n} · step {g.actions.length}/20</span>
        </footer>
      </article>
    </div>
  );
}
