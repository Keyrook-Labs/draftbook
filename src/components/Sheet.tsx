import { ArrowLeft, Printer } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { CHAMPIONS, champ } from '../data/champions';
import { RIOT_LEGAL_NOTICE, SYNTHETIC_NOTICE } from '../data/presets';
import {
  DRAFT_SEQUENCE,
  act,
  currentStep,
  fearlessLocks,
  gamePicks,
  isComplete,
  seriesScore,
  sideOfTeam,
  stepLabelOf,
  teamOnSide,
  teamProfile,
} from '../engine/draft';
import { projectBranchDomino } from '../engine/fearlessDomino';
import { counterReplyTree, type ForecastAction } from '../engine/lookahead';
import { OBJECTIVES, damageProfile, draftEdgeTrajectory, evaluate, powerWindow, recommend, type GamePhase } from '../engine/macro';
import { forecastPoolCost } from '../engine/poolCost';
import { analyzePoolSurvival, sheetPinchBans, type PoolSurvival, type RoleSurvival } from '../engine/poolSurvival';
import { ROLES, type FearlessMode, type GameDraft, type Series, type Side, type TeamKey } from '../engine/types';
import type { Toast } from '../state';
import { BriefButton } from './BriefButton';
import { DataBadge } from './DataBadge';
import { ReportButton } from './ReportButton';
import { ShareButton } from './ShareButton';
import { STATUS_CLASS } from './SurvivalStrip';
import '../styles/sheet.css';

const SIDES: readonly Side[] = ['blue', 'red'];
const TEAMS: readonly TeamKey[] = ['home', 'away'];
const SIDE_NAME: Record<Side, string> = { blue: 'Blue', red: 'Red' };
const MODE_NAME: Record<FearlessMode, string> = { hard: 'Hard Fearless', soft: 'Soft Fearless', standard: 'Standard' };
/** Game-state windows for the spike model, not turret-plate timers. */
const PHASES: [GamePhase, string][] = [['early', 'Early ≈0–14m'], ['mid', 'Mid ≈14–26m'], ['late', 'Late ≈26m+']];
const PHASE_NAME: Record<GamePhase, string> = { early: 'Early', mid: 'Mid', late: 'Late' };
const STAMP = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** The time on the sheet, refreshed when the print dialog opens so paper carries the print time. */
function usePrintStamp(): Date {
  const [at, setAt] = useState(() => new Date());
  useEffect(() => {
    const stamp = () => flushSync(() => setAt(new Date()));
    window.addEventListener('beforeprint', stamp);
    return () => window.removeEventListener('beforeprint', stamp);
  }, []);
  return at;
}

interface Props {
  series: Series;
  preset: string;
  flash: (text: string, err?: boolean) => void;
  toast: Toast | null;
  /** Screen-only notice beside the sheet actions. It is never printed. */
  note?: string;
}

/** `#/sheet`: one A4 landscape page a head coach can carry onstage. */
export function Sheet({ series, preset, flash, toast, note }: Props) {
  const survival = analyzePoolSurvival(series, series.away);
  const g = series.games[series.active];
  const source = series.away.source;

  return (
    <div className="sheet-root">
      <nav className="sheet-tools" aria-label="Sheet actions">
        <button onClick={() => (window.location.hash = '#/')}>
          <ArrowLeft size={14} /> Back to Stage
        </button>
        {note && <span className="note">{note}</span>}
        <div className="right">
          <ShareButton series={series} preset={preset} route="sheet" flash={flash} />
          <BriefButton series={series} flash={flash} />
          <ReportButton series={series} flash={flash} />
          <button className="primary" onClick={() => window.print()}>
            <Printer size={14} /> Print A4 Sheet
          </button>
        </div>
      </nav>

      <article className="paper" aria-label="Stage sheet">
        <Masthead series={series} />
        <LockoutGrid series={series} />
        <div className="sh-row sh-mid">
          <DraftBoard series={series} />
          <DamageSpikes series={series} />
          <OpponentIntel series={series} survival={survival} />
        </div>
        <div className="sh-row sh-bottom">
          <SurvivalTable series={series} survival={survival} />
          <div className="sh-coach-column">
            <CounterReplyPacket series={series} />
            <CoachNotes notes={series.notes} />
          </div>
        </div>
        <footer className="sh-foot">
          <span>
            {source ? `${series.away.tag} pools from imported ${source.label}. Other data is synthetic, not official Riot or GRID stats.` : SYNTHETIC_NOTICE}{' '}
            {RIOT_LEGAL_NOTICE}
          </span>
          <span className="mono">
            {series.id} · G{g.n} · step {g.actions.length}/20
          </span>
        </footer>
      </article>
      {toast && (
        <div className={`toast${toast.err ? ' err' : ''}`} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
}

const packetMove = ({ champ: id, slot, role }: ForecastAction) => `${slot} ${champ(id).name}${role ? ` (${role})` : ''}`;

function CounterReplyPacket({ series }: { series: Series }) {
  const g = series.games[series.active];
  const step = currentStep(g);
  const top = step?.kind === 'pick' && teamOnSide(g, step.side) === 'home' ? recommend(series, 1)[0] : null;
  const tree = top ? counterReplyTree(series, top.champ) : null;
  const line = tree?.lines[0];
  const costs = line?.poolCost ?? (tree ? forecastPoolCost(
    series, [tree.lock, ...tree.followThrough].reduce((draft, move) => act(draft, move.champ), series),
  ) : []);
  const noCarry = series.mode === 'standard' ? 'Standard draft carries no locks'
    : `G${g.n} is the final game`;
  return (
    <section className="sh-packet">
      <h2>2-Ply Counter-Reply &amp; Next-Game Fearless Pinch</h2>
      {tree ? (
        <div className="sh-packet-forecast">
          <dl className="sh-reply-line">
            <div>
              <dt>Lock · {series.home.tag}</dt>
              <dd>{[tree.lock, ...tree.followThrough].map(packetMove).join(' + ')}</dd>
            </div>
            <div>
              <dt>Opponent Top Reply · {series.away.tag}</dt>
              <dd>{line ? line.replies.map(packetMove).join(' + ') : tree.stop === 'final' ? 'Draft closes' : 'No legal reply'}</dd>
            </div>
            <div>
              <dt>Our Counter-Answer</dt>
              <dd>{line?.answer ? packetMove(line.answer) : line?.outcome === 'final' ? 'Draft closes' : line ? 'Hold' : '—'}</dd>
            </div>
          </dl>
          <dl className="sh-packet-pinch">
            {costs.length ? costs.map(({ nextGame, home, away }) => {
              const target = away.lost[0];
              return (
                <div key={nextGame}>
                  <dt>G{nextGame} Pinch Alert</dt>
                  <dd>{target ? `${series.away.tag} loses ${champ(target.champ).name} (${target.role})`
                    : home.lost.length ? `${series.home.tag} loses ${home.lost.length} comfort ${home.lost.length === 1 ? 'pick' : 'picks'}`
                    : 'No new comfort burns'}</dd>
                </div>
              );
            }) : <div><dt>Fearless carryover</dt><dd>{noCarry}</dd></div>}
          </dl>
        </div>
      ) : <p className="sh-packet-empty">{step ? `Forecast available on a legal ${series.home.tag} pick turn.` : 'Draft complete.'}</p>}
      {series.branches.length > 0 && (
        <div className="sh-packet-branches">
          <h3>Saved Branch Domino</h3>
          <ul>
            {series.branches.map((branch) => (
              <li key={branch.id}><b>{branch.label}</b> · {projectBranchDomino(series, branch).stagePacketNote}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Masthead({ series }: { series: Series }) {
  const printed = usePrintStamp();
  const g = series.games[series.active];
  const score = seriesScore(series);
  const [left, right] = series.title.split(' vs ');
  const matchup = `${series.home.name} vs ${series.away.name}`;
  const locked = fearlessLocks(series, series.active, 'home').size;
  return (
    <header className="sh-head">
      <div className="sh-title">
        <div className="sh-kicker">Draftbook · Coach stage sheet{series.title === matchup ? '' : ` · ${matchup}`}</div>
        <h1>
          {right ? (
            <>
              {left} <span>vs</span> {right}
            </>
          ) : (
            series.title
          )}
        </h1>
      </div>
      <dl className="sh-meta">
        <div>
          <dt>Fearless mode</dt>
          <dd>
            {MODE_NAME[series.mode]} · Bo{series.format}
          </dd>
        </div>
        <div>
          <dt>Series score</dt>
          <dd>
            {series.home.tag} {score.home}–{score.away} {series.away.tag}
          </dd>
        </div>
        <div>
          <dt>Prep for</dt>
          <dd>
            Game {g.n} · {series.home.tag} {SIDE_NAME[sideOfTeam(g, 'home')]}
          </dd>
        </div>
        <div>
          <dt>Locked for {series.home.tag}</dt>
          <dd className="mono">
            {locked}/{CHAMPIONS.length}
          </dd>
        </div>
        <div>
          <dt>Printed</dt>
          <dd className="mono">
            <time dateTime={printed.toISOString()}>{STAMP.format(printed)}</time>
          </dd>
        </div>
      </dl>
    </header>
  );
}

function gameStatus(series: Series, x: GameDraft, i: number): string {
  if (x.winner) return `${teamProfile(series, x.winner).tag} win`;
  if (isComplete(x)) return 'drafted';
  if (x.actions.length > 0) return 'live';
  return i === series.active ? 'up next' : '';
}

/** Cumulative lockout once game `i`'s picks are in; blank until that game has picks. */
function lockedAfter(series: Series, i: number): string {
  const picks = gamePicks(series.games[i]);
  if (!picks.blue.length && !picks.red.length) return '';
  if (series.mode === 'standard') return 'none';
  const home = fearlessLocks(series, i + 1, 'home').size;
  if (series.mode === 'hard') return `${home} locked`;
  return `${series.home.tag} ${home} · ${series.away.tag} ${fearlessLocks(series, i + 1, 'away').size}`;
}

/** Every champion picked in every game, by role. Empty cells are left ruled for hand-filling. */
function LockoutGrid({ series }: { series: Series }) {
  const rule = { hard: 'Every pick locks for both teams', soft: 'Each team locks only its own picks', standard: 'Standard draft: picks shown, nothing locks' }[series.mode];
  const cur = (i: number) => (i === series.active ? ' cur' : '');
  // Games with no picks yet are filled in by hand, so their columns get more room.
  const weight = series.games.map((x) => (gamePicks(x).blue.length || gamePicks(x).red.length ? 1 : 1.3));
  const total = weight.reduce((a, b) => a + b, 0);
  return (
    <section className="sh-lockgrid">
      <h2>
        Cumulative Fearless lockouts · G1–G{series.format} <span>{rule}</span>
      </h2>
      <table>
        <colgroup>
          <col className="rl" />
          {series.games.map((x, i) =>
            // The role column takes 11mm (about 4%), and the two teams of each game split the rest.
            TEAMS.map((t) => <col key={`${x.n}-${t}`} style={{ width: `${(48 * weight[i]) / total}%` }} />),
          )}
        </colgroup>
        <thead>
          <tr>
            <th className="rl" rowSpan={2}>
              Role
            </th>
            {series.games.map((x, i) => (
              <th key={x.n} className={`game${cur(i)}`} colSpan={2}>
                G{x.n} <small>{gameStatus(series, x, i)}</small>
              </th>
            ))}
          </tr>
          <tr>
            {series.games.map((x, i) => (
              <Fragment key={x.n}>
                {TEAMS.map((t) => (
                  <th key={t} className={`team ${t}${cur(i)}`}>
                    {teamProfile(series, t).tag} <i className={sideOfTeam(x, t)}>{SIDE_NAME[sideOfTeam(x, t)]}</i>
                  </th>
                ))}
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROLES.map((r) => (
            <tr key={r}>
              <th className="rl">{r}</th>
              {series.games.map((x, i) =>
                TEAMS.map((t) => {
                  const id = x.roles[sideOfTeam(x, t)][r];
                  return (
                    <td key={`${x.n}-${t}`} className={`${t}${cur(i)}`}>
                      {id ? champ(id).name : ''}
                    </td>
                  );
                }),
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th className="rl">Total</th>
            {series.games.map((x, i) => (
              <td key={x.n} className={`home${cur(i)}`} colSpan={2}>
                {lockedAfter(series, i)}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

function DraftBoard({ series }: { series: Series }) {
  const g = series.games[series.active];
  const step = currentStep(g);
  const prof = (s: Side) => teamProfile(series, teamOnSide(g, s));
  return (
    <section className="sh-board">
      <h2>
        Game {g.n} draft <span>{step ? `${step.label}: ${prof(step.side).tag} to ${step.kind}` : 'Draft locked'}</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th className="rl" />
            {SIDES.map((s) => (
              <th key={s} className={s}>
                {SIDE_NAME[s]} · {prof(s).name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROLES.map((r) => (
            <tr key={r}>
              <th className="rl">{r}</th>
              {SIDES.map((s) => {
                const id = g.roles[s][r];
                return (
                  <td key={s} className="pick">
                    {id && (
                      <>
                        {champ(id).name} <small>{stepLabelOf(g, id)}</small>
                      </>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="banrow">
            <th className="rl">Bans</th>
            {SIDES.map((s) => (
              <td key={s}>
                {DRAFT_SEQUENCE.filter((x) => x.kind === 'ban' && x.side === s).map((x) => {
                  const id = g.actions[x.index];
                  return (
                    <span key={x.label} className={id ? '' : 'open'}>
                      {id ? champ(id).short : x.label}
                    </span>
                  );
                })}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </section>
  );
}

function DamageSpikes({ series }: { series: Series }) {
  const ev = evaluate(series);
  const sides = [ev.blue, ev.red];
  const tag = (t: TeamKey) => teamProfile(series, t).tag;
  const damage = sides.map((s) => damageProfile(s.picks));
  const windows = sides.map((s, i) => powerWindow(s.curve, sides[1 - i].curve));
  const ours = ev.blue.team === 'home' ? ev.blue : ev.red;
  const needs = ours.cohesion.filter((c) => c.kind === 'need').slice(0, 2);
  const edge = sides.every((s) => s.picks.length) ? `Edge ${ev.edge >= 0 ? 'Blue' : 'Red'} +${Math.abs(ev.edge).toFixed(1)}` : '';
  return (
    <section className="sh-dmg">
      <h2>
        Damage &amp; spikes <span>{edge}</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th />
            {sides.map((s) => (
              <th key={s.side} className={s.side}>
                {tag(s.team)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>AD / AP / True</th>
            {damage.map((d, i) => (
              <td key={i}>{d ? `${d.ad} / ${d.ap} / ${d.trueDmg}` : '—'}</td>
            ))}
          </tr>
          <tr>
            <th>Damage mix</th>
            {damage.map((d, i) => (
              <td key={i}>
                {d && (
                  <span className="mix">
                    <i className="ad" style={{ width: `${d.ad}%` }} />
                    <i className="ap" style={{ width: `${d.ap}%` }} />
                    <i className="td" style={{ width: `${d.trueDmg}%` }} />
                  </span>
                )}
              </td>
            ))}
          </tr>
          <tr className="sh-phase-head">
            <th colSpan={3}>Spikes by game-state window</th>
          </tr>
          {PHASES.map(([phase, label]) => (
            <tr key={phase}>
              <th>{label}</th>
              {sides.map((s, i) => {
                const other = sides[1 - i].curve;
                const ahead = !!s.curve && !!other && s.curve[phase] > other[phase];
                return (
                  <td key={s.side} className={ahead ? 'ahead' : ''}>
                    {s.curve ? s.curve[phase] : '—'}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <th>Spike window</th>
            {windows.map((w, i) => (
              <td key={i}>{w ? `${PHASE_NAME[w.phase]}${w.lead === null ? '' : ` +${w.lead}`}` : '—'}</td>
            ))}
          </tr>
          {OBJECTIVES.map((o) => (
            <tr key={o.axis}>
              <th>{o.row}</th>
              {sides.map((s) => (
                <td key={s.side}>{s.curve ? s.radar[o.axis] : '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {needs.length > 0 && (
        <ul className="sh-needs">
          {needs.map((n) => (
            <li key={n.label}>
              {tag('home')}: {n.label}
            </li>
          ))}
        </ul>
      )}
      <SheetTrajectory series={series} />
    </section>
  );
}

function SheetTrajectory({ series }: { series: Series }) {
  const traj = draftEdgeTrajectory(series);
  if (traj.points.length < 2) return null;
  const maxAbs = Math.max(8, ...traj.points.map((p) => Math.abs(p.edge)));
  const W = 210;
  const H = 28;
  const padX = 8;
  const padY = 4;
  const midY = H / 2;
  const all = [0, ...traj.points.map((p) => p.edge)];
  const xAt = (i: number) => padX + (i / (all.length - 1)) * (W - 2 * padX);
  const yAt = (v: number) => midY - (v / maxAbs) * (midY - padY);
  const pts = all.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
  const tp = traj.turningPoint;
  const tpIdx = tp ? traj.points.indexOf(tp) + 1 : -1;
  return (
    <div className="sh-traj" aria-label={`Pick-by-pick draft edge trajectory, final ${traj.finalEdge >= 0 ? '+' : ''}${traj.finalEdge.toFixed(1)}`}>
      <div className="sh-traj-head">
        <span>EDGE TRAJECTORY (BLUE + / RED −)</span>
        {tp && (
          <b>
            TP {tp.slot} {champ(tp.champId).short} {tp.delta >= 0 ? '+' : ''}
            {tp.delta.toFixed(1)}
          </b>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-hidden="true">
        <line x1={padX} x2={W - padX} y1={midY} y2={midY} stroke="#B9B3A6" strokeDasharray="2 2" strokeWidth="0.9" />
        <polyline points={pts} fill="none" stroke="#15181E" strokeWidth="1.6" />
        {traj.points.map((p, i) => {
          const isTp = i + 1 === tpIdx;
          return (
            <circle
              key={p.slot}
              cx={xAt(i + 1)}
              cy={yAt(p.edge)}
              r={isTp ? 3 : 1.7}
              fill={isTp ? '#C89B3C' : p.side === 'blue' ? '#0077B6' : '#B91C1C'}
              stroke={isTp ? '#15181E' : 'none'}
              strokeWidth={isTp ? 0.9 : 0}
            />
          );
        })}
      </svg>
    </div>
  );
}

/** Pinch bans for the next draft that still has our bans in it, and the opponent's objective habits. */
function OpponentIntel({ series, survival }: { series: Series; survival: PoolSurvival }) {
  const { game, lead, rest } = sheetPinchBans(series, survival);
  const m = series.away.macro;
  return (
    <section className="sh-intel">
      <h2>
        Pinch bans · G{game}
        {series.away.source ? <DataBadge source={series.away.source} /> : <span>{series.away.tag}</span>}
      </h2>
      <ol className="sh-pinch">
        {/* The survival call's ban gets its own row, boxed like the call itself. */}
        {lead && (
          <li className="lead">
            <b>{champ(lead.champ).name}</b>
            <em>
              Pool break: {lead.player} ({lead.role})
            </em>
            <span className="mono">{lead.value.toFixed(1)}</span>
          </li>
        )}
        {rest.map((p) => (
          <li key={p.champ}>
            <b>{champ(p.champ).name}</b>
            <span className="mono">{p.value.toFixed(1)}</span>
            {/* The pool-wide "N left" count is dropped: the survival table has the sig/comfort numbers. */}
            <em>{p.reasons[0]?.label.replace(/ — \d+ left$/, '')}</em>
          </li>
        ))}
        {!lead && rest.length === 0 && <li>No open comfort picks left to pinch.</li>}
      </ol>
      <h3>{series.away.tag} macro DNA</h3>
      <ul className="sh-dna">
        <li>
          First grubs <b>{m.grubsPrio}%</b>
        </li>
        <li>
          First drake <b>{m.firstDrakePrio}%</b>
        </li>
        <li>
          Top-side path{series.away.source ? ' (proxy)' : ''} <b>{m.jgPathTop}%</b>
        </li>
        <li>
          Herald → tower <b>{m.heraldToTower}%</b>
        </li>
        <li>
          Lane swap <b>{m.laneSwap}%</b>
        </li>
      </ul>
      <ul className="sh-bullets">
        {m.notes.slice(0, 2).map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </section>
  );
}

function SurvivalTable({ series, survival }: { series: Series; survival: PoolSurvival }) {
  const g = series.games[series.active];
  const { guard } = survival;
  return (
    <section className="sh-surv">
      <h2>
        Bo{series.format} pool survival · G{survival.game} <span>Signature + comfort {survival.horizon === 'final' ? 'still draftable' : 'unlocked after this game'}</span>
      </h2>
      <table>
        <thead>
          <tr>
            <th className="rl">Role</th>
            {TEAMS.map((t) => (
              <Fragment key={t}>
                <th className={sideOfTeam(g, t)}>{teamProfile(series, t).name}</th>
                <th className="risk">Risk</th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROLES.map((r, i) => (
            <tr key={r}>
              <th className="rl">{r}</th>
              <SurvivalCells rs={survival.home[i]} />
              <SurvivalCells rs={survival.away[i]} />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sh-call">{survival.alert}</p>
      {guard && (
        <p className="sh-guard">
          Guard {series.home.tag} {guard.role}: {guard.left.length ? `only ${guard.left.map((x) => champ(x.champ).name).join(' and ')} left` : 'no sig/comfort pick left'} for G{survival.game}.
        </p>
      )}
    </section>
  );
}

function SurvivalCells({ rs }: { rs: RoleSurvival }) {
  const names = rs.left.map((x) => champ(x.champ).name).join(', ');
  return (
    <>
      <td className="left">
        <b>{rs.player}</b> {rs.picked ? `drafted ${champ(rs.picked).name}` : names || 'none left'}
      </td>
      <td className="risk">
        {rs.picked ? (
          <span className="st drafted">Drafted</span>
        ) : (
          <span className={`st ${STATUS_CLASS[rs.status]}`}>
            {rs.status} · {rs.left.length}
          </span>
        )}
      </td>
    </>
  );
}

function CoachNotes({ notes }: { notes: string }) {
  return (
    <section className="sh-notes">
      <h2>
        Onstage coach notes <span>Gameplan from Branches &amp; Plan</span>
      </h2>
      {notes.trim() && <p className="sh-gameplan">{notes.trim()}</p>}
      <div className="sh-rules" aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
    </section>
  );
}
