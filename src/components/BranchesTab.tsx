import { GitBranch, GitCompareArrows, Save, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { champ } from '../data/champions';
import { tier1Cliff } from '../engine/cliff';
import { MAX_BRANCHES, gamePicks } from '../engine/draft';
import { draftEdgeTrajectory, type SeriesAttrition } from '../engine/macro';
import type { SeriesSim } from '../engine/seriesSim';
import { ROLES, type Series, type TeamKey } from '../engine/types';
import { BranchCompare } from './BranchCompare';
import { CliffView } from './CliffView';
import { FearlessDominoStrip } from './FearlessDominoStrip';
import { RoleCrest } from './Glyphs';

export type PlanView = 'compare' | 'snapshots' | 'cliff';

interface Props {
  series: Series;
  attrition: SeriesAttrition;
  view: PlanView;
  setView: (v: PlanView) => void;
  /** Branch ids shown as A and B; falls back to the first two saved. */
  pair: [string, string] | null;
  setPair: (pair: [string, string]) => void;
  /** Save the current line plus an alternate; returns the ids to compare. */
  onCompare: () => [string, string] | null;
  onSaveBranch: (label: string) => void;
  onLoadBranch: (id: string) => void;
  onDeleteBranch: (id: string) => void;
  onNotes: (text: string) => void;
  sim: SeriesSim | null;
  onSimulate: () => void;
  onUndoSim: () => void;
}

/** Branches & Plan: the side-by-side comparator, the snapshot slots with attrition and notes, or the Tier-1 cliff. */
export function BranchesTab(p: Props) {
  const { branches } = p.series;
  const a = branches.find((x) => x.id === p.pair?.[0]) ?? branches[0];
  const b = branches.find((x) => x.id === p.pair?.[1] && x !== a) ?? branches.find((x) => x !== a);
  const comparable = branches.length >= 2;
  // With nothing to compare yet, `compare` shows the plan, so saving a second branch still opens the comparison.
  const views: [PlanView, string][] = comparable
    ? [['compare', 'COMPARE'], ['snapshots', 'SNAPSHOTS & NOTES'], ['cliff', 'TIER-1 CLIFF']]
    : [['compare', 'PLAN & NOTES'], ['cliff', 'TIER-1 CLIFF']];
  const pressed: PlanView = !comparable && p.view !== 'cliff' ? 'compare' : p.view;
  const toggle = (
    <div className="seg view-seg" role="group" aria-label="Branches view">
      {views.map(([v, label]) => (
        <button key={v} aria-pressed={pressed === v} onClick={() => p.setView(v)}>
          {label}
        </button>
      ))}
    </div>
  );

  if (p.view === 'cliff') return <CliffView series={p.series} toggle={toggle} sim={p.sim} onSimulate={p.onSimulate} onUndoSim={p.onUndoSim} />;
  if (comparable && p.view === 'compare' && a && b) {
    const onPick = (slot: 0 | 1, id: string) => {
      const next: [string, string] = [a.id, b.id];
      // Picking the branch already on the other plate swaps the two.
      if (next[1 - slot] === id) next[1 - slot] = next[slot];
      next[slot] = id;
      p.setPair(next);
    };
    return (
      <div className="cmp">
        <BranchCompare series={p.series} a={a} b={b} onPick={onPick} onLoad={p.onLoadBranch} toggle={toggle} />
      </div>
    );
  }
  return <Snapshots {...p} toggle={toggle} />;
}

function Snapshots({ series, attrition, setPair, setView, onCompare, onSaveBranch, onLoadBranch, onDeleteBranch, onNotes, toggle }: Props & { toggle: ReactNode }) {
  const [label, setLabel] = useState('');
  const g = series.games[series.active];
  const count = series.branches.length;
  const full = count >= MAX_BRANCHES;
  const compare = () => {
    const pair = onCompare();
    if (!pair) return;
    setPair(pair);
    setView('compare');
  };
  return (
    <div className="plan">
      <div className="col">
        <div className="panel-h">
          <span className="t">What-if branches</span>
          {toggle}
        </div>
        <form
          className="save-row"
          onSubmit={(e) => {
            e.preventDefault();
            onSaveBranch(label);
            setLabel('');
          }}
        >
          <input className="field" style={{ flex: 1 }} value={label} onChange={(e) => setLabel(e.target.value)} placeholder={`Branch label, e.g. "Pinch Bot" or "Dive Comp"`} maxLength={28} aria-label="Branch label" />
          <button className="tbtn primary" type="submit" disabled={full}>
            <Save size={12} /> Save G{g.n} branch
          </button>
        </form>
        <div className="branches">
          {series.branches.map((b) => {
            const picks = gamePicks(b);
            const cur = b.game === g.n && b.actions.join() === g.actions.join() && b.blueTeam === g.blueTeam;
            const blueTag = b.blueTeam === 'home' ? series.home.tag : series.away.tag;
            const redTag = b.blueTeam === 'home' ? series.away.tag : series.home.tag;
            return (
              <div key={b.id} className={`branch${cur ? ' cur' : ''}`}>
                <div className="bl" title={b.label}>
                  <GitBranch size={11} /> <span>{b.label}</span>
                </div>
                <div className="bm">
                  G{b.game} · {b.actions.length}/20 {cur ? '· ACTIVE' : ''}
                </div>
                <ol>
                  {ROLES.map((r) => (
                    <li key={r}>
                      <span className="c-blue">{b.roles.blue[r] ? champ(b.roles.blue[r] as string).short : '—'}</span>
                      <span className="c-red">{b.roles.red[r] ? champ(b.roles.red[r] as string).short : '—'}</span>
                    </li>
                  ))}
                </ol>
                <div className="bm">
                  <span className="c-blue">{blueTag}</span> {picks.blue.length}/5 · <span className="c-red">{redTag}</span> {picks.red.length}/5
                </div>
                <FearlessDominoStrip series={series} branch={b} />
                <div className="ba">
                  <button className="tbtn" onClick={() => onLoadBranch(b.id)} disabled={cur}>
                    Load
                  </button>
                  <button className="tbtn" onClick={() => onDeleteBranch(b.id)} aria-label={`Delete ${b.label}`}>
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
            );
          })}
          {count >= 2 ? (
            Array.from({ length: MAX_BRANCHES - count }, (_, i) => (
              <div key={i} className="branch slot-empty">
                empty slot {String.fromCharCode(65 + count + i)}
              </div>
            ))
          ) : (
            <div className="branch cta" style={{ gridColumn: `span ${MAX_BRANCHES - count}` }}>
              <div className="bl">
                <GitCompareArrows size={13} /> Compare two plans side by side
              </div>
              <p>
                Saves this draft, played out with the coach&apos;s #1 picks, and pairs it with {count ? 'your saved plan (or a next-best alternate)' : 'a next-best alternate'}. See edge, picks by role, damage, spike window and what each burns for later games.
              </p>
              <button className="tbtn primary" onClick={compare}>
                <GitCompareArrows size={13} /> Save Current + Compare Alternate
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="col">
        <Attrition series={series} a={attrition} onCliff={() => setView('cliff')} />
        <EdgeTrajectoryStrip series={series} />
        <div className="panel-h">
          <span className="t">Macro gameplan notes</span>
          <span className="label">On stage sheet</span>
        </div>
        <textarea className="field" value={series.notes} onChange={(e) => onNotes(e.target.value)} placeholder="Level-1, 8:00 grubs vs drake, 20:00 Baron setup, side-lane assignments…" aria-label="Gameplan notes" />
      </div>
    </div>
  );
}

function EdgeTrajectoryStrip({ series }: { series: Series }) {
  const traj = useMemo(() => draftEdgeTrajectory(series), [series.games, series.active]);
  if (traj.points.length < 2) return null;
  const maxAbs = Math.max(8, ...traj.points.map((p) => Math.abs(p.edge)));
  const W = 132;
  const H = 22;
  const padX = 5;
  const padY = 3;
  const midY = H / 2;
  const all = [0, ...traj.points.map((p) => p.edge)];
  const xAt = (i: number) => padX + (i / (all.length - 1)) * (W - 2 * padX);
  const yAt = (v: number) => midY - (v / maxAbs) * (midY - padY);
  const pts = all.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
  const tp = traj.turningPoint;
  const tpIdx = tp ? traj.points.indexOf(tp) + 1 : -1;
  return (
    <div className="traj-strip" role="img" aria-label={`Game ${series.games[series.active].n} draft edge trajectory`}>
      <div className="traj-meta">
        <span>EDGE SWING</span>
        {tp && (
          <b>
            TP {tp.slot} {champ(tp.champId).short} {tp.delta >= 0 ? '+' : ''}
            {tp.delta.toFixed(1)}
          </b>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
        <line x1={padX} x2={W - padX} y1={midY} y2={midY} stroke="rgba(236,239,244,0.22)" strokeDasharray="2 2" strokeWidth="1" />
        <polyline points={pts} fill="none" stroke="#E5E9F0" strokeWidth="1.5" />
        {traj.points.map((p, i) => {
          const isTp = i + 1 === tpIdx;
          const tip = `${p.slot} ${champ(p.champId).name} · Edge ${p.edge >= 0 ? '+' : ''}${p.edge.toFixed(1)} (Δ ${p.delta >= 0 ? '+' : ''}${p.delta.toFixed(1)})`;
          return (
            <circle
              key={p.slot}
              cx={xAt(i + 1)}
              cy={yAt(p.edge)}
              r={isTp ? 2.8 : 1.7}
              fill={isTp ? '#F2C94C' : p.side === 'blue' ? '#00AEEF' : '#FF5A67'}
            >
              <title>{tip}</title>
            </circle>
          );
        })}
      </svg>
    </div>
  );
}

const MODE_UNIT: Record<Series['mode'], string> = {
  hard: 'locked for both teams',
  soft: 'locked per team',
  standard: 'Standard: no lockouts',
};

function Attrition({ series, a, onCliff }: { series: Series; a: SeriesAttrition; onCliff: () => void }) {
  // Only the series' own mode, and never re-run for a keystroke in the notes box.
  const cliff = useMemo(() => tier1Cliff(series), [series.games, series.mode, series.active, series.home, series.away]).first;
  const short = cliff ? [cliff.role, ...cliff.also] : [];
  const tagOf = (t: TeamKey) => (t === 'home' ? series.home.tag : series.away.tag);
  const per = a.max / series.format || 1;
  const byTeam = (t: TeamKey) => a.roles.filter((r) => r.team === t);
  const away = byTeam('away');
  const home = byTeam('home');
  const crit = a.critical;
  return (
    <div className="attr">
      <div className="panel-h">
        <span className="t">Series attrition G1→G{series.format}</span>
        <span className="label">{MODE_UNIT[a.mode]}</span>
      </div>
      <div className="attr-bar" style={{ gridTemplateColumns: `repeat(${series.format}, 1fr)` }} aria-label="Cumulative Fearless lockout by game">
        {a.games.map((g) => (
          <div key={g.n} className={`attr-seg ${g.status}${g.n === series.games[series.active].n ? ' cur' : ''}`} title={`G${g.n}: +${g.added} → ${g.locked} ${g.status === 'projected' ? '(projected)' : ''}`}>
            <b className="mono">{g.locked}</b>
            <span className="track">
              <i style={{ width: `${Math.min(100, (100 * g.added) / per)}%` }} />
            </span>
            <small>G{g.n}{g.status === 'live' ? ' live' : g.status === 'projected' ? ' proj.' : ''}</small>
          </div>
        ))}
      </div>
      <table className="attr-roles">
        <thead>
          <tr>
            <th />
            <th className="c-red">{tagOf('away')} pool</th>
            <th className="c-blue">{tagOf('home')} pool</th>
            <th>Meta</th>
          </tr>
        </thead>
        <tbody>
          {ROLES.map((r, i) => {
            const o = away[i];
            const h = home[i];
            return (
              <tr key={r}>
                <td className="rl">
                  <RoleCrest role={r} size={10} /> {r}
                </td>
                <PoolPips x={o} />
                <PoolPips x={h} />
                <td className="mt mono" title={`Tier-1/2 ${r} champions still unlocked for ${tagOf('home')} after this game`}>
                  {h?.metaOpen ?? 0}/{h?.metaTotal ?? 0}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className={`attr-crit${crit ? (crit.severity === 'critical' ? ' c-gold' : '') : ' c-mint'}`}>
        {crit
          ? `${tagOf(crit.team)} ${crit.role} runs dry first: ${crit.alive} pool pick${crit.alive === 1 ? '' : 's'} left${crit.emptyBy ? ` → empty by G${crit.emptyBy}` : ''}`
          : a.mode === 'standard'
            ? 'No Fearless lockouts in Standard draft'
            : `No role pool at risk before G${series.format}`}
      </div>
      {series.mode !== 'standard' && (
        <button className="attr-cliff" onClick={onCliff} title="Open the G1 to G5 Tier-1 matrix, Hard against Soft Fearless">
          {cliff ? <em className="cliff-tag first">Cliff G{cliff.game}</em> : <em className="cliff-none">No cliff</em>}
          <span>{cliff ? `Tier-1 ${short.join(', ')} run${short.length > 1 ? '' : 's'} short first` : `Tier-1 meta holds through G${series.format}`}</span>
          <u>Matrix</u>
        </button>
      )}
    </div>
  );
}

function PoolPips({ x }: { x?: SeriesAttrition['roles'][number] }) {
  if (!x) return <td />;
  return (
    <td className={`pp ${x.severity}`} title={`${x.player}: ${x.alive}/${x.total} pool picks alive after this game`}>
      <span className="pips">
        {Array.from({ length: x.total }, (_, k) => (
          <i key={k} className={`pip ${k < x.alive ? 'open' : 'locked'}`} />
        ))}
      </span>
      <span className="n mono">{x.alive}</span>
    </td>
  );
}
