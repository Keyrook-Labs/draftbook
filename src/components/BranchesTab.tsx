import { GitBranch, GitCompareArrows, Save, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { champ } from '../data/champions';
import { MAX_BRANCHES, gamePicks } from '../engine/draft';
import type { SeriesAttrition } from '../engine/macro';
import { ROLES, type Series, type TeamKey } from '../engine/types';
import { BranchCompare } from './BranchCompare';
import { RoleCrest } from './Glyphs';

export type PlanView = 'compare' | 'snapshots';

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
}

/** Branches & Plan: the side-by-side comparator, or the snapshot slots with attrition and notes. */
export function BranchesTab(p: Props) {
  const { branches } = p.series;
  const a = branches.find((x) => x.id === p.pair?.[0]) ?? branches[0];
  const b = branches.find((x) => x.id === p.pair?.[1] && x !== a) ?? branches.find((x) => x !== a);
  const comparable = branches.length >= 2;
  const toggle = comparable ? (
    <div className="seg view-seg" role="group" aria-label="Branches view">
      <button aria-pressed={p.view === 'compare'} onClick={() => p.setView('compare')}>
        COMPARE
      </button>
      <button aria-pressed={p.view === 'snapshots'} onClick={() => p.setView('snapshots')}>
        SNAPSHOTS & NOTES
      </button>
    </div>
  ) : null;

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
          {toggle ?? <span className="label">Snapshot G{g.n} · switch instantly</span>}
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
            const bg = { ...g, blueTeam: b.blueTeam, actions: b.actions, roles: b.roles };
            const picks = gamePicks(bg);
            const cur = b.game === g.n && b.actions.join() === g.actions.join() && b.blueTeam === g.blueTeam;
            const blueTag = b.blueTeam === 'home' ? series.home.tag : series.away.tag;
            const redTag = b.blueTeam === 'home' ? series.away.tag : series.home.tag;
            return (
              <div key={b.id} className={`branch${cur ? ' cur' : ''}`}>
                <div className="bl">
                  <GitBranch size={11} /> {b.label}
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
        <Attrition series={series} a={attrition} />
        <div className="panel-h">
          <span className="t">Macro gameplan notes</span>
          <span className="label">On stage sheet</span>
        </div>
        <textarea className="field" value={series.notes} onChange={(e) => onNotes(e.target.value)} placeholder="Level-1, grubs vs drake call, Atakhan setup, side-lane assignments…" aria-label="Gameplan notes" />
      </div>
    </div>
  );
}

const MODE_UNIT: Record<Series['mode'], string> = {
  hard: 'locked for both teams',
  soft: 'locked per team',
  standard: 'Standard: no lockouts',
};

function Attrition({ series, a }: { series: Series; a: SeriesAttrition }) {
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
