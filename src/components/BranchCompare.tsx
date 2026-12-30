import { useMemo, type ReactNode } from 'react';
import { champ } from '../data/champions';
import { COMFORT_FLOOR, compareBranches, type BranchLine, type Burn, type PoolDiff, type TeamDiff } from '../engine/branchDiff';
import { sideOfTeam } from '../engine/draft';
import type { PowerWindow, SpikeCurve } from '../engine/macro';
import { compareCost, type LineCost, type TeamCost } from '../engine/poolCost';
import { ROLES, type Branch, type Series, type TeamKey } from '../engine/types';
import { DamageStack } from './Charts';
import { FearlessDominoStrip } from './FearlessDominoStrip';

interface Props {
  series: Series;
  a: Branch;
  b: Branch;
  onPick: (slot: 0 | 1, id: string) => void;
  onLoad: (id: string) => void;
  /** View switcher shown at the right of the header. */
  toggle: ReactNode;
}

const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0');
const short = (id: string | null) => (id ? champ(id).short : '—');
const PHASE = { early: 'Early', mid: 'Mid', late: 'Late' } as const;
const PHASES = ['early', 'mid', 'late'] as const;
const peakText = (w: PowerWindow | null) => (w ? `${PHASE[w.phase]}${w.lead === null ? ' peak' : ` +${w.lead}`}` : 'none');
const span = (from: number, to: number) => (from >= to ? `G${from}` : `G${from}–G${to}`);
const MAX_BURNS = 6;
const MAX_POOL_ROWS = 5;
const COMFORT_PIPS = 5;

/** Side-by-side diff of two saved branches. All numbers come from `compareBranches`. */
export function BranchCompare({ series, a, b, onPick, onLoad, toggle }: Props) {
  const d = useMemo(() => compareBranches(a, b, series.away, series), [a, b, series]);
  const tag = (t: TeamKey) => (t === 'home' ? series.home.tag : series.away.tag);
  const sideCls = (t: TeamKey) => (sideOfTeam({ n: a.game, blueTeam: a.blueTeam, actions: [], roles: a.roles, winner: null }, t) === 'blue' ? 'c-blue' : 'c-red');
  const g = series.games[series.active];
  const onBoard = (x: Branch) => x.game === g.n && x.blueTeam === g.blueTeam && x.actions.join() === g.actions.join();
  const sameSides = d.a.blueTeam === d.b.blueTeam;
  const forUs = d.perspective === 'home' ? d.edgeDelta : -d.edgeDelta;
  const cost = useMemo(() => compareCost(series, a, b, forUs), [series, a, b, forUs]);
  /** What this line leaves for the next game: comfort picks it burns, then each team's pool entropy. */
  const costRow = (line: LineCost) => {
    if (line.nextGame === null) return <span className="cmp-cost muted">{series.mode === 'standard' ? 'Standard draft: nothing carries over' : 'Last game: nothing carries over'}</span>;
    const teams: TeamCost[] = [line.home, line.away];
    const title = teams
      .map((t) => `${tag(t.team)} loses ${t.lost.map((x) => `${champ(x.champ).name} (${x.role})`).join(', ') || 'no comfort pick'} for G${line.nextGame}+; pool entropy ${t.hBefore ?? '—'}% → ${t.hAfter ?? '—'}%`)
      .join('\n');
    return (
      <span className="cmp-cost" title={title}>
        <span>
          <b>G{line.nextGame} COST</b>
          {teams.map((t) => (
            <span key={t.team} className={sideCls(t.team)}>
              {' '}
              {tag(t.team)} {t.lost.length ? `−${t.lost.length}` : '0'}
            </span>
          ))}
        </span>
        <span>
          <b>POOL H</b>
          {teams.map((t, i) => (
            <span key={t.team} className={sideCls(t.team)}>
              {i ? ' · ' : ' '}
              {t.hAfter ?? '—'}
            </span>
          ))}
        </span>
      </span>
    );
  };

  const plate = (slot: 0 | 1, branch: Branch, line: BranchLine, burn: LineCost) => (
    <div className={`cmp-line ${slot ? 'b' : 'a'}`}>
      <span className="cmp-tag">{slot ? 'B' : 'A'}</span>
      <div className="cmp-id">
        <select className="cmp-pick" value={branch.id} onChange={(e) => onPick(slot, e.target.value)} aria-label={`Branch ${slot ? 'B' : 'A'}`}>
          {series.branches.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        <span className="cmp-meta">
          G{line.game} · {line.step}/20 · {tag('home')} {line.blueTeam === 'home' ? 'blue' : 'red'}
        </span>
      </div>
      <span className="cmp-edge" title={`Draft edge for ${tag(d.perspective)}`}>
        {signed(line.edge)}
      </span>
      <button className="tbtn" onClick={() => onLoad(branch.id)} disabled={onBoard(branch)} title={onBoard(branch) ? 'Already on the board' : `Load ${branch.label} into the G${branch.game} draft`}>
        Load
      </button>
      {costRow(burn)}
      <FearlessDominoStrip series={series} branch={branch} />
    </div>
  );

  return (
    <>
      <div className="panel-h cmp-head">
        <span className="t">Compare branches</span>
        <span className="label" title="Win now vs burn tomorrow: draft edge today against each team’s pool entropy going into the next game">
          {d.identical ? 'A and B are the same draft' : d.sameStep ? cost.verdict : `Different draft steps: A ${d.a.step}/20, B ${d.b.step}/20`}
        </span>
        {toggle}
      </div>

      <div className="cmp-score">
        {plate(0, a, d.a, cost.a)}
        <div className="cmp-delta" aria-label={`Draft edge ${signed(d.a.edge)} versus ${signed(d.b.edge)}, change ${signed(d.edgeDelta)}`}>
          <span className="k">
            {sameSides ? 'Blue' : tag(d.perspective)} {signed(d.a.edge)} vs {signed(d.b.edge)}
          </span>
          <b className={forUs > 0 ? 'c-mint' : forUs < 0 ? 'neg' : ''}>→ {signed(d.edgeDelta)}</b>
          {cost.delta.home !== null && cost.delta.away !== null && cost.a.nextGame !== null && (
            <span className="dh" title={`Pool entropy going into G${cost.a.nextGame}, B minus A. Higher is better for us, lower is better against them.`}>
              ΔH {tag('home')} <span className={cost.delta.home > 0 ? 'c-mint' : cost.delta.home < 0 ? 'neg' : ''}>{signed(cost.delta.home)}</span> · {tag('away')}{' '}
              <span className={cost.delta.away < 0 ? 'c-mint' : cost.delta.away > 0 ? 'neg' : ''}>{signed(cost.delta.away)}</span>
            </span>
          )}
        </div>
        {plate(1, b, d.b, cost.b)}
      </div>

      <div className="cmp-grid">
        <section className="cmp-card" aria-label="Pick differences by role">
          <table className="cmp-picks">
            <thead>
              <tr>
                <th rowSpan={2}>Picks</th>
                <th colSpan={2} className={sideCls('home')}>{tag('home')}</th>
                <th colSpan={2} className={`${sideCls('away')} gap`}>{tag('away')}</th>
              </tr>
              <tr>
                <th>A</th>
                <th>B</th>
                <th className="gap">A</th>
                <th>B</th>
              </tr>
            </thead>
            <tbody>
              {ROLES.map((role) => (
                <tr key={role}>
                  <td className="rl">{role}</td>
                  {d.picks
                    .filter((p) => p.role === role)
                    .map((p) => {
                      const cls = p.a === p.b ? 'same' : 'diff';
                      return (
                        <PickCells key={p.team} a={p.a} b={p.b} cls={cls} gap={p.team === 'away'} />
                      );
                    })}
                </tr>
              ))}
            </tbody>
          </table>
          {(d.bans.onlyA.length > 0 || d.bans.onlyB.length > 0) && (
            <div className="cmp-bans">
              {([['A', d.bans.onlyA], ['B', d.bans.onlyB]] as const).map(([k, ids]) => (
                <p key={k} title={ids.map((x) => champ(x).name).join(', ')}>
                  <b>Bans only {k}</b> {ids.map(short).join(', ') || 'none'}
                </p>
              ))}
            </div>
          )}
        </section>

        <section className="cmp-card" aria-label="Damage split and power spike">
          <DamageDiff team={d.teams[0]} who={tag('home')} />
          <div className="cmp-sub">Power-spike window · A → B</div>
          {d.teams.map((t) => (
            <div className="cmp-kv" key={t.team}>
              <span className={sideCls(t.team)}>{tag(t.team)}</span>
              <span>
                {peakText(t.peak.a)} → {peakText(t.peak.b)}
              </span>
            </div>
          ))}
          <div className="cmp-sub">{tag('home')} spike curve, B − A</div>
          <SpikeDelta curve={d.teams[0].spikes.delta} />
        </section>

        <section className="cmp-card" aria-label="Fearless fallout">
          <Fallout series={series} a={d.a} b={d.b} onlyA={d.burns.onlyA} onlyB={d.burns.onlyB} shared={d.burns.shared} pools={d.pools} tag={tag} sideCls={sideCls} />
        </section>
      </div>
    </>
  );
}

function PickCells({ a, b, cls, gap }: { a: string | null; b: string | null; cls: string; gap: boolean }) {
  return (
    <>
      <td className={`${cls}${gap ? ' gap' : ''}`} title={a ? champ(a).name : undefined}>{short(a)}</td>
      <td className={cls} title={b ? champ(b).name : undefined}>{short(b)}</td>
    </>
  );
}

function DamageDiff({ team, who }: { team: TeamDiff; who: string }) {
  const { a, b, delta } = team.damage;
  return (
    <div className="cmp-dmg">
      <div className="cmp-dmg-head">
        <span>{who} damage</span>
        <span className="cmp-dmg-key">
          <span><i className="ph" /> AD</span>
          <span><i className="mg" /> AP</span>
          <span><i className="td" /> True</span>
        </span>
      </div>
      <div className="cmp-dmg-pair">
        {([['A', a], ['B', b]] as const).map(([k, v]) => (
          <div key={k}>
            <div className="cmp-dmg-values" aria-hidden="true">
              <b>{k}</b>
              <span>{v ? `${v.ad} / ${v.ap} / ${v.trueDmg}` : '—'}</span>
            </div>
            <DamageStack label={`Branch ${k} damage`} profile={v} />
          </div>
        ))}
      </div>
      <div className="cmp-dmg-delta" title="Damage share change in percentage points · AD / AP / True">
        <span>B − A</span>
        <span>{delta ? [delta.ad, delta.ap, delta.trueDmg].map(signed).join(' / ') : '—'}</span>
      </div>
    </div>
  );
}

function SpikeDelta({ curve }: { curve: SpikeCurve | null }) {
  // All three phases share a zero and a scale, with at least ten points on either side.
  const max = Math.max(10, ...PHASES.map((phase) => Math.abs(curve?.[phase] ?? 0)));
  return (
    <div className="cmp-curve">
      {PHASES.map((phase) => {
        const value = curve?.[phase];
        const sign = value === undefined || value === 0 ? '' : value > 0 ? 'up' : 'down';
        return (
          <div className={`cmp-phase ${sign}`.trimEnd()} key={phase}>
            <small>{PHASE[phase]}</small>
            <span className="cmp-phase-track" aria-hidden="true">
              {!!value && <i style={{ width: `${(Math.abs(value) / max) * 50}%` }} />}
            </span>
            <b>{value === undefined ? '—' : signed(value)}</b>
          </div>
        );
      })}
    </div>
  );
}

function ComfortPips({ count }: { count: number }) {
  const state = count === 0 ? 'empty' : count < COMFORT_FLOOR ? 'low' : '';
  return (
    <span className={`cmp-comfort ${state}`.trimEnd()}>
      <span className="pool-segments" aria-hidden="true">
        {Array.from({ length: COMFORT_PIPS }, (_, i) => (
          <i key={i} className={i < count ? 'open' : undefined} />
        ))}
      </span>
      <b>{count}</b>
    </span>
  );
}

interface FalloutProps {
  series: Series;
  a: BranchLine;
  b: BranchLine;
  onlyA: Burn[];
  onlyB: Burn[];
  shared: number;
  pools: PoolDiff[];
  tag: (t: TeamKey) => string;
  sideCls: (t: TeamKey) => string;
}

function Fallout({ series, a, b, onlyA, onlyB, shared, pools, tag, sideCls }: FalloutProps) {
  const title = <span className="t">Fearless fallout</span>;
  if (a.carriesTo === null && b.carriesTo === null) {
    return (
      <>
        <div className="panel-h">{title}</div>
        <div className="empty-note">{series.mode === 'standard' ? 'Standard draft: no lockouts to carry.' : 'Final game: these picks lock nothing later.'}</div>
      </>
    );
  }
  const low = (p: PoolDiff) => Math.min(p.a.after, p.b.after) < COMFORT_FLOOR;
  const rows = pools
    .filter((p) => low(p) || p.a.after !== p.b.after)
    .sort((x, y) => Number(low(y)) - Number(low(x)) || Math.min(x.a.after, x.b.after) - Math.min(y.a.after, y.b.after));
  const burned = (list: Burn[]) =>
    `${list.slice(0, MAX_BURNS).map((x) => champ(x.champ).short).join(', ')}${list.length > MAX_BURNS ? ` +${list.length - MAX_BURNS}` : ''}`;
  const carries = (line: BranchLine) => (line.carriesTo === null ? 'none' : span(line.carriesTo, series.format));
  const full = (list: Burn[]) => list.map((x) => `${champ(x.champ).name} (${tag(x.by)})`).join(', ');
  return (
    <>
      <div className="panel-h">
        {title}
        <span className="label">{a.carriesTo === b.carriesTo ? `Burned for ${carries(a)}` : `Burns carry: A ${carries(a)} · B ${carries(b)}`}</span>
      </div>
      {([['a', onlyA], ['b', onlyB]] as const).map(([k, list]) => (
        <div className={`cmp-burn ${k}`} key={k} title={full(list)}>
          <span className="cmp-tag">{k.toUpperCase()}</span>
          <span>{list.length ? <><i>only</i> {burned(list)}</> : <i>no extra burns</i>}</span>
        </div>
      ))}
      <div className="cmp-shared">{shared} burns shared by A and B</div>
      {rows.length > 0 && <table className="cmp-pools">
        <thead>
          <tr>
            <th>Scouted picks left</th>
            <th>A</th>
            <th>B</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, MAX_POOL_ROWS).map((p) => (
            <tr key={`${p.team}-${p.role}`}>
              <td>
                <span className={sideCls(p.team)}>{tag(p.team)}</span> {p.role} {p.team === 'away' && <em>{p.player}</em>}
              </td>
              {[p.a, p.b].map((n, i) => (
                <td key={i} title={`${n.before} before this game, ${n.after} after`}>
                  <ComfortPips count={n.after} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>}
      <div className="cmp-foot">
        {rows.length === 0
          ? `Both leave every role pool at ${COMFORT_FLOOR}+ scouted picks`
          : rows.some(low)
            ? `Gold 1 · Crimson 0${rows.length > MAX_POOL_ROWS ? ` · +${rows.length - MAX_POOL_ROWS} more pools differ` : ''}`
            : `No pool drops under ${COMFORT_FLOOR}${rows.length > MAX_POOL_ROWS ? ` · +${rows.length - MAX_POOL_ROWS} more differ` : ''}`}
      </div>
    </>
  );
}
