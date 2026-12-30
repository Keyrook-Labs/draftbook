import { AlertTriangle, Check, CircleDashed, Shuffle, Upload } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { champ } from '../data/champions';
import { MAX_BRANCHES, currentStep, sideOfTeam, teamOnSide } from '../engine/draft';
import type { FlexAlert } from '../engine/flex';
import { counterReplyLookahead, counterReplyTree, type CounterReplyPreview, type CounterReplyTree } from '../engine/lookahead';
import { OBJECTIVES, type CohesionItem, type DepletionAlert, type DraftEval, type Reason, type Recommendation, type RolePool, type SeriesAttrition } from '../engine/macro';
import { moveCost, type MoveCost } from '../engine/poolCost';
import type { PoolSurvival } from '../engine/poolSurvival';
import type { SeriesSim } from '../engine/seriesSim';
import type { Branch, PoolEntry, Series, TeamKey } from '../engine/types';
import { BranchesTab, type PlanView } from './BranchesTab';
import { CounterReplyDialog } from './CounterReplyDialog';
import { DamageBar, RadarChart, SpikeChart } from './Charts';
import { DataBadge } from './DataBadge';
import { Emblem, RoleCrest } from './Glyphs';
import { SurvivalStrip } from './SurvivalStrip';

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
  survival: PoolSurvival;
  attrition: SeriesAttrition;
  canBanNow: boolean;
  /** Counter-draft call while the opponent still hides a lane. */
  flexAlert: FlexAlert | null;
  sim: SeriesSim | null;
  onSimulate: () => void;
  onUndoSim: () => void;
  onLock: (id: string) => void;
  highlight: string | null;
  treeCandidate: string | null;
  onTree: (id: string | null) => void;
  onForkReply: (tree: CounterReplyTree, rank: number) => Branch | null;
  onSaveBranch: (label: string) => void;
  onLoadBranch: (id: string) => void;
  onDeleteBranch: (id: string) => void;
  onNotes: (text: string) => void;
  onCompare: () => [string, string] | null;
  /** Open the match-log importer. */
  onImportLog: () => void;
}

const fmt = (v: number) => (v > 0 ? `+${v}` : `${v}`);

/** One line under a coach call: what it costs the next game, and our pool entropy after it. */
function CostBadge({ cost, side }: { cost: MoveCost; side: 'c-blue' | 'c-red' }) {
  const { hBefore, hAfter } = cost.us;
  return (
    <span className="cost">
      <span className="txt">
        {cost.badge.split(' · ').map((part, i) => (
          <span key={part} className={/^(DENIES|PRESERVES)/.test(part) ? 'good' : part.includes('−') ? 'pay' : undefined}>
            {i ? ' · ' : ''}
            {part}
          </span>
        ))}
      </span>
      {cost.nextGame !== null && hAfter !== null && (
        <span className={`h ${hBefore !== null && hBefore - hAfter >= 15 ? 'c-gold' : side}`}>
          H {hBefore !== hAfter ? `${hBefore}→` : ''}
          {hAfter}
        </span>
      )}
    </span>
  );
}

const Signed = ({ r }: { r: Reason }) => (
  <>
    <b className={r.value >= 0 ? 'pos' : 'neg'}>{fmt(r.value)}</b> {r.label}
  </>
);

const edgePoints = (edge: number) => `${edge < 0 ? '−' : '+'}${Math.abs(edge).toFixed(1)}`;

function replyDetail(preview: CounterReplyPreview): string[] {
  const { replies, followThrough, threat, shieldBan, onePlyEdge, beforeReplyEdge, afterReplyEdge, netSwing, stop } = preview;
  const moves = replies.map((r) => `${champ(r.champ).name} (${r.slot}${r.role ? ` ${r.role}` : ''})`).join(' + ');
  return [
    replies.length
      ? `If locked → Opp likely ${replies[0].kind === 'ban' ? 'bans' : 'answers'}: ${moves}`
      : stop === 'final' ? 'If locked → Final pick' : 'If locked → No legal reply',
    ...followThrough.map((r) => `Assumes our ${r.slot}: ${champ(r.champ).name}`),
    ...(threat ? [`Counter-threat: ${[threat.tag, threat.action.role].filter(Boolean).join(' / ')}${threat.countersCandidate ? ' · directly counters this pick' : ''}`] : []),
    ...(shieldBan ? [`Shield ban: ${champ(shieldBan).name} · earlier ban prep`] : []),
    ...(replies.length ? [`2-Ply Net Edge: ${edgePoints(onePlyEdge)} after our lock${followThrough.length ? ` · ${edgePoints(beforeReplyEdge)} before their turn` : ''} → ${edgePoints(afterReplyEdge)} after reply (${edgePoints(netSwing)} pts)`] : []),
  ];
}

function ReplyStrip({ preview }: { preview: CounterReplyPreview }) {
  const { replies, threat, shieldBan, onePlyEdge, afterReplyEdge, netSwing, stop } = preview;
  return (
    <span className="rec-reply" aria-hidden="true">
      <span className="reply-line">
        <b>{replies[0]?.kind === 'ban' ? 'Opp ban' : 'Reply'}</b>{' '}
        {replies.length ? replies.map((r) => champ(r.champ).short).join(' + ') : stop === 'final' ? 'Final pick' : 'No legal reply'}
        {threat && <span className={threat.countersCandidate ? 'reply-threat' : undefined}> · {threat.action.role ?? threat.tag}</span>}
        {shieldBan && <> · Shield {champ(shieldBan).short}</>}
      </span>
      {replies.length > 0 && (
        <span className="reply-edge">
          2-PLY <span className={netSwing < 0 ? 'reply-threat' : netSwing > 0 ? 'pos' : undefined}>{edgePoints(onePlyEdge)}→{edgePoints(afterReplyEdge)}</span>
        </span>
      )}
    </span>
  );
}

export function Workbench(p: Props) {
  const { series } = p;
  const opp = series.away;
  const g = series.games[series.active];
  const [planView, setPlanView] = useState<PlanView>('compare');
  const [pair, setPair] = useState<[string, string] | null>(null);
  const tree = useMemo(() => p.treeCandidate ? counterReplyTree(series, p.treeCandidate) : null, [series, p.treeCandidate]);

  const fork = (rank: number) => {
    if (!tree) return;
    const branch = p.onForkReply(tree, rank);
    if (!branch) return;
    const others = series.branches.filter((b) => b.id !== branch.id);
    const sameGame = others.filter((b) => b.game === branch.game);
    const peer = sameGame.filter((b) => b.actions.length === branch.actions.length && b.blueTeam === branch.blueTeam).at(-1)
      ?? sameGame.at(-1) ?? others.at(-1);
    setPair(peer ? [peer.id, branch.id] : null);
    setPlanView('compare');
    p.setTab('plan');
    p.onTree(null);
  };

  // ── Coach progression: read the coach, check the scout, compare two plans. Restarts each game. ──
  const gameKey = `${series.id}:${g.n}`;
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const seenKey = `${gameKey}:${p.tab}`;
  useEffect(() => setSeen((x) => (x.has(seenKey) ? x : new Set(x).add(seenKey))), [seenKey]);
  const visited = (t: BenchTab) => t !== p.tab && seen.has(`${gameKey}:${t}`);
  const done: Record<BenchTab, boolean> = {
    coach: visited('coach'),
    scout: visited('scout'),
    plan: series.branches.filter((b) => b.game === g.n).length >= 2,
  };
  const next = (['coach', 'scout', 'plan'] as const).find((t) => !done[t] && t !== p.tab);

  const tabButton = (t: BenchTab, n: number, hint: string, children: ReactNode) => {
    const state = done[t] ? 'done' : t === p.tab ? 'on' : t === next ? 'next' : 'idle';
    return (
      <button className="btab" role="tab" aria-selected={p.tab === t} onClick={() => p.setTab(t)} title={`Step ${n} of 3 · ${hint}${done[t] ? ' · done' : ''}`}>
        <span className={`step-badge ${state}`} aria-hidden="true">
          {state === 'done' ? <Check size={9} strokeWidth={3.5} /> : n}
        </span>
        {children}
      </button>
    );
  };

  return (
    <section className="bench" aria-label="Macro intelligence workbench">
      <div className="bench-tabs" role="tablist">
        {tabButton('coach', 1, 'Read the ranked picks and bans', 'Draft Coach')}
        {tabButton('scout', 2, `Check ${opp.tag} pools, bans and pinch targets`, `Scout · ${opp.tag}`)}
        {tabButton(
          'plan',
          3,
          'Compare two plans before you lock',
          <>
            Branches & Plan <span className="mono muted">{series.branches.length}/{MAX_BRANCHES}</span>
          </>,
        )}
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
        {p.tab === 'plan' && <BranchesTab {...p} view={planView} setView={setPlanView} pair={pair} setPair={setPair} />}
      </div>
      {tree && p.tab === 'coach' && (
        <CounterReplyDialog
          key={tree.lock.champ}
          tree={tree}
          series={series}
          home={series.home.tag}
          away={series.away.tag}
          branchesFull={series.branches.length >= MAX_BRANCHES}
          onClose={() => p.onTree(null)}
          onFork={fork}
        />
      )}
    </section>
  );
}

function Coach({ series, recs, ev, flexAlert, sim, onLock, highlight, onTree, treeCandidate }: Props) {
  const g = series.games[series.active];
  const step = currentStep(g);
  const actor = step ? teamOnSide(g, step.side) : null;
  const hasTree = step?.kind === 'pick' && actor === 'home';
  const tagOf = (t: TeamKey) => (t === 'home' ? series.home.tag : series.away.tag);
  const edgeSide = ev.edge >= 0 ? 'BLUE' : 'RED';
  const costs = useMemo(() => recs.map((r) => moveCost(series, r)), [series, recs]);
  const previews = useMemo(() => counterReplyLookahead(series, recs.map((r) => r.champ)), [series, recs]);
  const actorSide = step?.side === 'red' ? 'c-red' : 'c-blue';
  return (
    <div className={`coach${flexAlert ? ' alerted' : ''}${previews.length ? ' with-replies' : ''}`}>
      {flexAlert && (
        <div className="flexcall" role="status" title={`${flexAlert.headline} · ${flexAlert.advice}`}>
          <span className="fk">
            <Shuffle size={10} /> Counter-draft
          </span>
          {/* When space runs out, the list of hidden lanes is cut, never the call. */}
          <span className="msg">
            <b>{flexAlert.headline}</b> <span>· {flexAlert.advice}</span>
          </span>
        </div>
      )}
      <div className="col">
        <div className="panel-h" title="Under each call: what it costs the next game under Fearless, and H, the Shannon entropy of our Signature and Comfort pool across the five roles going into it (100 = every role stocked, halved by a role with 0–1 picks).">
          <span className="t">{step ? `Next ${step.kind} recommendations` : 'Next pick recommendations'}</span>
          <span className="label">
            {step && actor ? (
              <>
                <span className={`code ${step.side === 'blue' ? 'c-blue' : 'c-red'}`}>{step.label}</span> · {tagOf(actor)} · 1–5 or click
              </>
            ) : (
              'Draft locked'
            )}
          </span>
        </div>
        {recs.length === 0 && (
          <div className="empty-note">
            {sim ? 'Simulated series. Open a game tab to inspect it, or press Z to return to your draft.' : 'Draft complete. Record the result in the series bar, then open the next game tab.'}
          </div>
        )}
        <div className="recs">
          {recs.map((r, i) => {
            const c = champ(r.champ);
            const topScore = Math.max(1, recs[0]?.score ?? 1);
            const scorePct = Math.max(12, Math.min(100, Math.round((r.score / topScore) * 100)));
            // The #1 call shows its whole sum. The alternates show their leading reason.
            const lead = i === 0;
            // Flex concealment leads, so it is read first and truncation never hides it.
            const reasons = [...r.reasons.filter((x) => x.flex), ...r.reasons.filter((x) => !x.flex)];
            const cost = costs[i];
            const preview = previews.find((p) => p.candidate === r.champ);
            const detail = preview ? replyDetail(preview) : [];
            // Shown when this game and the next pull apart: the score without the next-game lines.
            const split = cost?.carry ? cost.today : null;
            return (
              <div key={r.champ} className={`rec-card${preview ? ' has-preview' : ''}`} data-tree-candidate={hasTree ? r.champ : undefined}>
                <button
                  className={lead ? 'rec lead' : 'rec alt'}
                  style={{ '--rec-pct': `${scorePct}%` } as React.CSSProperties}
                  data-highlighted={r.champ === highlight ? '' : undefined}
                  data-split={split === null ? undefined : ''}
                  onClick={() => onLock(r.champ)}
                  title={[
                    `Press ${i + 1} to lock`,
                    ...(preview ? ['', ...detail, ''] : []),
                    ...r.reasons.map((x) => `${fmt(x.value)} ${x.label}`),
                    ...(cost ? ['', ...cost.lines] : []),
                  ].join('\n')}
                  aria-description={preview ? detail.join('. ') : undefined}
                  aria-keyshortcuts={String(i + 1)}
                >
                  <kbd className="rk">{i + 1}</kbd>
                  <Emblem id={r.champ} size={lead ? 26 : 18} />
                  <span className="nm">
                    <span>
                      {c.name}
                      <small>{r.kind === 'pick' ? r.role : r.role ? `vs ${r.role}` : ''}</small>
                    </span>
                    {lead && split !== null && (
                      <span className="split">
                        NOW {fmt(split)} · G{cost!.nextGame} <span className={cost!.carry < 0 ? 'neg' : 'pos'}>{fmt(cost!.carry)}</span>
                      </span>
                    )}
                  </span>
                  {!lead && <span className={reasons[0]?.flex ? 'why flexwhy' : 'why'}>{reasons[0] && <Signed r={reasons[0]} />}</span>}
                  <span className="sc">{r.score.toFixed(1)}</span>
                  {cost && <CostBadge cost={cost} side={actorSide} />}
                  {!lead && split !== null && <span className="now">NOW {fmt(split)}</span>}
                  {lead && (
                    <span className="breakdown">
                      {reasons.map((x, k) => (
                        <span key={k} className={x.flex ? 'flexwhy' : undefined}>
                          <Signed r={x} />
                        </span>
                      ))}
                    </span>
                  )}
                  {preview && <ReplyStrip preview={preview} />}
                </button>
                {hasTree && (
                  <button
                    type="button"
                    className="tree-trigger"
                    aria-haspopup="dialog"
                    aria-expanded={treeCandidate === r.champ}
                    aria-label={`2-Ply Tree for ${c.name}`}
                    aria-keyshortcuts="T"
                    title={`Inspect ${c.name}'s reply tree · T when highlighted`}
                    onClick={() => onTree(r.champ)}
                  >
                    2-Ply Tree
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="col">
        <div className="panel-h">
          <span className="t">Damage profile</span>
          <span className="edge" title="Composite = 0.5·radar + 0.3·spikes + 0.2·cohesion">
            <span className="edge-k">Edge</span> <span className={ev.edge >= 0 ? 'c-blue' : 'c-red'}>{edgeSide} +{Math.abs(ev.edge).toFixed(1)}</span>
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
        <div className="panel-h" title="Comp strength by game state: Early ≈0–14, Mid ≈14–26, Late ≈26+ minutes. Not turret-plate timers; plates are permanent since Patch 26.1.">
          <span className="t">Game-state spikes</span>
          <span className="label">
            <span className="c-blue">■</span> {tagOf(ev.blue.team)} <span className="c-red">■</span> {tagOf(ev.red.team)}
          </span>
        </div>
        <SpikeChart blue={ev.blue.curve} red={ev.red.curve} width={212} height={104} fluid />
        <div className="panel-h" style={{ marginTop: 6 }}>
          <span className="t">Objective priority</span>
          <span className="label">Season 2026</span>
        </div>
        <div className="radar-wrap">
          <RadarChart blue={ev.blue.radar} red={ev.red.radar} size={92} />
          <table className="rtable">
            <tbody>
              {OBJECTIVES.map((o) => (
                <tr key={o.axis} title={o.name}>
                  <td>
                    {o.label}
                    <small>{o.clock}</small>
                  </td>
                  <td className="n c-blue">{ev.blue.radar[o.axis]}</td>
                  <td className="n c-red">{ev.red.radar[o.axis]}</td>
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

function ScoutRoleRow({ pool, history }: { pool: RolePool; history: PoolEntry[] }) {
  const core = pool.entries.filter((pick) => pick.tier !== 'Pocket');
  const open = core.filter((pick) => pick.state === 'open').length;
  const locked = core.filter((pick) => pick.state === 'locked').length;
  const games = new Map(history.map((pick) => [pick.champ, pick.games]));
  const ranked = pool.entries.map((pick) => ({ ...pick, games: games.get(pick.champ) ?? 0 }))
    .sort((a, b) => b.games - a.games);
  const peak = ranked[0]?.games || 1;
  const describePick = (pick: typeof ranked[number]) =>
    `${champ(pick.champ).name} · ${pick.tier} · ${pick.games} game${pick.games === 1 ? '' : 's'} · ${pick.state}${pick.lockGame ? ` (G${pick.lockGame})` : ''}`;
  const visiblePicks = ranked.length > 8 ? ranked.slice(0, 7) : ranked;
  const morePicks = ranked.slice(visiblePicks.length);

  return (
    <tr>
      <th scope="row" className="scout-player" title={pool.player}>
        <span className="scout-role"><RoleCrest role={pool.role} size={12} /> {pool.role}</span>
        <span className="scout-handle">{pool.player}</span>
      </th>
      <td className="scout-depth">
        {core.length ? (
          <>
            <span
              className="pool-segments"
              role="img"
              aria-label={`${open} of ${core.length} core picks open, ${locked} Fearless-locked, ${core.length - open - locked} unavailable this game`}
              title="Signature and Comfort picks · ivory open, gold Fearless-locked, dim unavailable this game"
            >
              {core.map((pick, i) => (
                <i key={pick.champ} className={i < open ? 'open' : i < open + locked ? 'locked' : undefined} aria-hidden="true" />
              ))}
            </span>
            <span className="scout-depth-counts">
              <b className={open <= 2 ? 'c-gold' : undefined}>{open}/{core.length}</b>
              <span className={locked ? 'c-gold' : 'muted'}>{locked} lock</span>
            </span>
          </>
        ) : <span className="muted" title="No Signature or Comfort picks scouted">—</span>}
      </td>
      <td>
        {ranked.length ? (
          <div className="scout-priority">
            {visiblePicks.map((pick) => (
              <span
                className={`scout-pick is-${pick.state}`}
                key={pick.champ}
                role="img"
                aria-label={describePick(pick)}
                title={describePick(pick)}
              >
                <span>{champ(pick.champ).short}</span>
                <span className="scout-spark" aria-hidden="true"><i style={{ width: `${(100 * pick.games) / peak}%` }} /></span>
              </span>
            ))}
            {morePicks.length > 0 && (
              <span className="scout-pick muted" role="img" aria-label={morePicks.map(describePick).join('; ')} title={morePicks.map(describePick).join('\n')}>
                +{morePicks.length}
              </span>
            )}
          </div>
        ) : <span className="muted">No picks scouted</span>}
      </td>
    </tr>
  );
}

function Scout({ series, oppPools, pinch, survival, canBanNow, onLock, onImportLog }: Props) {
  const opp = series.away;
  const g = series.games[series.active];
  const oppSide = sideOfTeam(g, 'away');
  const m = opp.macro;
  const missing = new Set(m.missing ?? []);
  const dna: [string, number, boolean][] = [
    ['First Voidgrubs priority', m.grubsPrio, missing.has('grubsPrio')],
    ['First Drake priority', m.firstDrakePrio, missing.has('firstDrakePrio')],
    // Match logs carry no jungle start, so an imported profile shows the Voidgrubs proxy and says so.
    [opp.source ? 'Top-side path (grubs proxy)' : 'Jungle path start top-side', m.jgPathTop, missing.has('jgPathTop')],
    ['Herald → first tower ≤ 90s', m.heraldToTower, missing.has('heraldToTower')],
    ['Lane-swap tendency', m.laneSwap, missing.has('laneSwap')],
  ];
  return (
    <div className="scout">
      <SurvivalStrip
        series={series}
        survival={survival}
        action={
          <button className="import-log" onClick={onImportLog} title="Parse a Pro CSV or GRID-style JSON match log into the opponent profile">
            <Upload size={10} /> Import Match Log
          </button>
        }
      />
      <div className="col">
        <div className="panel-h scout-pools">
          <span className="t">
            {opp.name} pools
          </span>
          {opp.source && <DataBadge source={opp.source} />}
        </div>
        <table className="roster" aria-label={`${opp.name} role pools and pick priority`}>
          <thead>
            <tr>
              <th scope="col">Player</th>
              <th scope="col" title="Signature and Comfort picks">Core depth</th>
              <th scope="col" title="Games played, scaled to each role's most-played champion">Pick priority · games</th>
            </tr>
          </thead>
          <tbody>
            {oppPools.map((rp) => (
              <ScoutRoleRow key={rp.role} pool={rp} history={opp.roster.find((player) => player.role === rp.role)?.pool ?? []} />
            ))}
          </tbody>
        </table>
        <ul className="dna-notes">
          {m.notes.map((n) => (
            <li key={n} title={n}>
              — {n}
            </li>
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
                {opp.bans[s].length === 0 && <li className="muted">{opp.source ? 'Not in the log' : 'None scouted'}</li>}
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
        {dna.map(([k, v, unk]) => (
          <div className="mbar" key={k} title={unk ? 'Not recorded in imported match log' : undefined}>
            <span className="k">{k}</span>
            <span className="v">{unk ? '—' : `${v}%`}</span>
            <span className="track">
              <i style={{ width: `${unk ? 0 : v}%` }} />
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
