import { AlertTriangle, Check, CircleDashed, GitBranch, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { champ } from '../data/champions';
import { MAX_BRANCHES, currentStep, gamePicks, sideOfTeam, teamOnSide } from '../engine/draft';
import type { CohesionItem, DepletionAlert, DraftEval, Recommendation, RolePool, SeriesAttrition } from '../engine/macro';
import { ROLES, type Series, type TeamKey } from '../engine/types';
import { DamageBar, RadarChart, SpikeChart } from './Charts';
import { Emblem, RoleCrest } from './Glyphs';

export type BenchTab = 'coach' | 'scout' | 'plan';

interface Props {
  series: Series;
  tab: BenchTab;
  setTab: (t: BenchTab) => void;
  recs: Recommendation[];
  ev: DraftEval;
  alerts: DepletionAlert[];
  oppPools: RolePool[];
  pinch: { champ: string; value: number; reasons: { label: string; value: number }[] }[];
  attrition: SeriesAttrition;
  canBanNow: boolean;
  onLock: (id: string) => void;
  onSaveBranch: (label: string) => void;
  onLoadBranch: (id: string) => void;
  onDeleteBranch: (id: string) => void;
  onNotes: (text: string) => void;
}

const fmt = (v: number) => (v > 0 ? `+${v}` : `${v}`);

export function Workbench(p: Props) {
  const { series } = p;
  const opp = series.away;
  return (
    <section className="bench" aria-label="Macro intelligence workbench">
      <div className="bench-tabs" role="tablist">
        <button className="btab" role="tab" aria-selected={p.tab === 'coach'} onClick={() => p.setTab('coach')}>
          Draft Coach
        </button>
        <button className="btab" role="tab" aria-selected={p.tab === 'scout'} onClick={() => p.setTab('scout')}>
          Scout · {opp.tag}
        </button>
        <button className="btab" role="tab" aria-selected={p.tab === 'plan'} onClick={() => p.setTab('plan')}>
          Branches & Plan <span className="mono muted">{series.branches.length}/{MAX_BRANCHES}</span>
        </button>
        {p.alerts.length > 0 && (
          <div className="alert" role="status" title={p.alerts.map((a) => a.text).join('\n')}>
            <AlertTriangle size={13} style={{ flex: 'none' }} />
            <span>{p.alerts[0].text}</span>
            {p.alerts.length > 1 && <span className="more">+{p.alerts.length - 1}</span>}
          </div>
        )}
      </div>
      <div className="bench-body">
        {p.tab === 'coach' && <Coach {...p} />}
        {p.tab === 'scout' && <Scout {...p} />}
        {p.tab === 'plan' && <Plan {...p} />}
      </div>
    </section>
  );
}

function Coach({ series, recs, ev, onLock }: Props) {
  const g = series.games[series.active];
  const step = currentStep(g);
  const actor = step ? teamOnSide(g, step.side) : null;
  const tagOf = (t: TeamKey) => (t === 'home' ? series.home.tag : series.away.tag);
  const edgeSide = ev.edge >= 0 ? 'BLUE' : 'RED';
  return (
    <div className="coach">
      <div className="col">
        <div className="panel-h">
          <span className="t">{step ? `Next ${step.kind} recommendations` : 'Next pick recommendations'}</span>
          <span className="label">
            {step && actor ? (
              <>
                <span className={`code ${step.side === 'blue' ? 'c-blue' : 'c-red'}`}>{step.label}</span> · {tagOf(actor)} · click to lock
              </>
            ) : (
              'Draft locked'
            )}
          </span>
        </div>
        {recs.length === 0 && <div className="empty-note">Draft complete. Record the result in the series bar, then open the next game tab.</div>}
        <div className="recs">
          {recs.map((r, i) => {
            const c = champ(r.champ);
            return (
              <button key={r.champ} className="rec" onClick={() => onLock(r.champ)} title={r.reasons.map((x) => `${fmt(x.value)} ${x.label}`).join('\n')}>
                <span className="rk">{i + 1}</span>
                <Emblem id={r.champ} size={28} />
                <span style={{ minWidth: 0 }}>
                  <span className="nm">
                    {c.name}
                    <small>{r.kind === 'pick' ? r.role : r.role ? `vs ${r.role}` : ''}</small>
                  </span>
                  <span className="why" style={{ display: 'block' }}>
                    {r.reasons.slice(0, 3).map((x, k) => (
                      <span key={k}>
                        {k > 0 && ' · '}
                        <b className={x.value >= 0 ? 'pos' : 'neg'}>{fmt(x.value)}</b> {x.label}
                      </span>
                    ))}
                  </span>
                </span>
                <span className="sc">
                  {r.score.toFixed(1)}
                  <small>{r.kind.toUpperCase()}</small>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="col">
        <div className="panel-h">
          <span className="t">Damage profile</span>
          <span className="edge" title="Composite = 0.5·radar + 0.3·spikes + 0.2·cohesion">
            <span className="edge-k">Edge</span> <span className={ev.edge >= 0 ? 'c-blue' : 'c-red'}>{edgeSide} {ev.edge >= 0 ? '+' : '−'}{Math.abs(ev.edge).toFixed(1)}</span>
          </span>
        </div>
        <div className="dmg">
          <DamageBar who={tagOf(ev.blue.team)} cls="c-blue" d={ev.blue.damage} />
          <DamageBar who={tagOf(ev.red.team)} cls="c-red" d={ev.red.damage} />
          {[ev.blue, ev.red].map((s) =>
            s.damage.flag ? (
              <div className="flag" key={s.side}>
                {tagOf(s.team)} {s.damage.flag === 'full-ad' ? `full AD (${s.damage.physical}%) — armor stacking punishes` : `full AP (${s.damage.magic}%) — MR stacking punishes`}
              </div>
            ) : null,
          )}
        </div>
        <div className="panel-h">
          <span className="t">Comp cohesion</span>
        </div>
        <div className="coh">
          <CohList title={tagOf(ev.blue.team)} cls="c-blue" items={ev.blue.cohesion} />
          <CohList title={tagOf(ev.red.team)} cls="c-red" items={ev.red.cohesion} />
        </div>
      </div>

      <div className="col charts">
        <div className="panel-h">
          <span className="t">Power spike curve</span>
          <span className="label">
            <span className="c-blue">■</span> {tagOf(ev.blue.team)} <span className="c-red">■</span> {tagOf(ev.red.team)}
          </span>
        </div>
        <SpikeChart blue={ev.blue.curve} red={ev.red.curve} width={212} height={104} fluid />
        <div className="panel-h" style={{ marginTop: 6 }}>
          <span className="t">Objective priority</span>
        </div>
        <div className="radar-wrap">
          <RadarChart blue={ev.blue.radar} red={ev.red.radar} size={104} />
          <table className="rtable">
            <tbody>
              {(
                [
                  ['grubs', 'Grubs 6m'],
                  ['drake', '2-Drake'],
                  ['siege', 'Baron siege'],
                  ['sideLane', 'Side 1-3-1'],
                ] as const
              ).map(([k, label]) => (
                <tr key={k}>
                  <td>{label}</td>
                  <td className="n c-blue">{ev.blue.radar[k]}</td>
                  <td className="n c-red">{ev.red.radar[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function CohList({ title, cls, items }: { title: string; cls: string; items: CohesionItem[] }) {
  return (
    <div>
      <span className={`label ${cls}`}>{title}</span>
      <ul>
        {items.length === 0 && <li className="muted">No picks yet</li>}
        {items.slice(0, 5).map((it) => (
          <li key={it.label} className={it.kind}>
            {it.kind === 'strength' ? <Check size={11} className="c-mint" /> : <CircleDashed size={11} className="c-gold" />}
            {it.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Scout({ series, oppPools, pinch, canBanNow, onLock }: Props) {
  const opp = series.away;
  const g = series.games[series.active];
  const oppSide = sideOfTeam(g, 'away');
  const m = opp.macro;
  const dna: [string, number][] = [
    ['First Voidgrubs priority', m.grubsPrio],
    ['First Drake priority', m.firstDrakePrio],
    ['Jungle path start top-side', m.jgPathTop],
    ['Herald → first tower ≤ 90s', m.heraldToTower],
    ['Lane-swap tendency', m.laneSwap],
  ];
  return (
    <div className="scout">
      <div className="col">
        <div className="panel-h">
          <span className="t">{opp.name} comfort pools</span>
          <span className="label">S sig · C comfort · P pocket</span>
        </div>
        <table className="roster">
          <tbody>
            {oppPools.map((rp) => (
              <tr key={rp.role}>
                <td className="rl">
                  <RoleCrest role={rp.role} size={12} /> {rp.role}
                </td>
                <td className="hd">{rp.player}</td>
                <td>
                  <div className="chips">
                    {rp.entries.map((e) => (
                      <span key={e.champ} className={`chip ${e.state}${e.tier === 'Signature' ? ' sig' : ''}`} title={`${champ(e.champ).name} · ${e.tier} · ${e.state}${e.lockGame ? ` (G${e.lockGame})` : ''}`}>
                        <i>{e.tier[0]}</i>
                        {champ(e.champ).short}
                      </span>
                    ))}
                  </div>
                </td>
                <td className={`ct${rp.open <= 2 ? ' c-gold' : ''}`}>
                  {rp.open}/{rp.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="dna-notes">
          {m.notes.map((n) => (
            <li key={n}>— {n}</li>
          ))}
        </ul>
      </div>

      <div className="col">
        <div className="panel-h">
          <span className="t">Phase-1 ban tendencies</span>
        </div>
        <div className="tend">
          {(['blue', 'red'] as const).map((s) => (
            <div key={s}>
              <span className={`label ${s === 'blue' ? 'c-blue' : 'c-red'}`}>
                On {s} {oppSide === s ? '· today' : ''}
              </span>
              <ul>
                {opp.bans[s].slice(0, 4).map((b) => (
                  <li key={b.champ}>
                    <span>{champ(b.champ).name}</span>
                    <span className="mono">{b.rate}%</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="panel-h">
          <span className="t">First-objective macro DNA</span>
        </div>
        {dna.map(([k, v]) => (
          <div className="mbar" key={k}>
            <span className="k">{k}</span>
            <span className="v">{v}%</span>
            <span className="track">
              <i style={{ width: `${v}%` }} />
            </span>
          </div>
        ))}
      </div>

      <div className="col">
        <div className="panel-h">
          <span className="t">Pinch-ban targets</span>
          <span className="label">{canBanNow ? 'Click to ban' : 'Live'}</span>
        </div>
        <div className="pinch">
          {pinch.length === 0 && <div className="empty-note">No open comfort picks left to pinch.</div>}
          {pinch.map((x) => (
            <button key={x.champ} className="pinch-row" disabled={!canBanNow} onClick={() => onLock(x.champ)} title={x.reasons.map((r) => r.label).join('\n')}>
              <Emblem id={x.champ} size={22} />
              <span style={{ minWidth: 0 }}>
                <span className="nm">{champ(x.champ).name}</span>
                <span className="why" style={{ display: 'block' }}>
                  {x.reasons[0]?.label}
                </span>
              </span>
              <span className="v">{x.value.toFixed(1)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Plan({ series, attrition, onSaveBranch, onLoadBranch, onDeleteBranch, onNotes }: Props) {
  const [label, setLabel] = useState('');
  const g = series.games[series.active];
  const full = series.branches.length >= MAX_BRANCHES;
  return (
    <div className="plan">
      <div className="col">
        <div className="panel-h">
          <span className="t">What-if branches</span>
          <span className="label">Snapshot G{g.n} · switch instantly</span>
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
          {Array.from({ length: MAX_BRANCHES }, (_, i) => {
            const b = series.branches[i];
            if (!b) return <div key={i} className="branch slot-empty">empty slot {String.fromCharCode(65 + i)}</div>;
            const bg = { ...g, blueTeam: b.blueTeam, actions: b.actions, roles: b.roles };
            const p = gamePicks(bg);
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
                  <span className="c-blue">{blueTag}</span> {p.blue.length}/5 · <span className="c-red">{redTag}</span> {p.red.length}/5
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
