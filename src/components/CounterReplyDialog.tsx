import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Copy, GitBranch, X } from 'lucide-react';
import { champ } from '../data/champions';
import { sideOfTeam } from '../engine/draft';
import { projectFearlessDomino } from '../engine/fearlessDomino';
import { stageCallText, type CounterReplyLine, type CounterReplyTree, type ForecastAction } from '../engine/lookahead';
import type { TeamCost } from '../engine/poolCost';
import { ROLES, type Series, type Side } from '../engine/types';
import { Emblem } from './Glyphs';

const points = (value: number) => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(1)}`;
const mood = (value: number) => value < 0 ? 'neg' : value > 0 ? 'pos' : 'muted';

function Moves({ actions }: { actions: ForecastAction[] }) {
  return (
    <span className="tree-moves">
      {actions.map((action) => (
        <span className="tree-move" key={action.slot}>
          <span className="mono muted">{action.slot}</span>
          <b>{champ(action.champ).name}</b>
          <span className="mono muted">{action.kind === 'ban' ? [action.role, 'BAN'].filter(Boolean).join(' · ') : action.role ?? 'FLEX'}</span>
        </span>
      ))}
    </span>
  );
}

function PoolImpact({ team, tag, side }: { team: TeamCost; tag: string; side: Side }) {
  const before = ROLES.reduce((sum, role) => sum + team.before[role], 0);
  const after = ROLES.reduce((sum, role) => sum + team.after[role], 0);
  const names = team.lost.map(({ champ: id, role }) => `${champ(id).name} (${role})`).join(', ');
  const delta = team.hBefore !== null && team.hAfter !== null ? team.hAfter - team.hBefore : null;
  return (
    <span className="tree-pool-team">
      <span className="tree-pool-meta">
        <b className={`c-${side}`}>{tag}</b>
        <b title="Signature and Comfort picks remaining out of the pre-line pool">{delta === null ? '—' : `${after}/${before}`}</b>
      </span>
      <span
        className={`pool-segments side-${side}`}
        role="img"
        aria-label={delta === null ? 'No comfort data' : `${after} of ${before} core picks remain, ${team.lost.length} newly locked`}
        title={names ? `New locks: ${names}` : delta === null ? 'No comfort data' : 'No additional core picks locked'}
      >
        {Array.from({ length: Math.max(1, before) }, (_, i) => (
          <i key={i} className={i < after ? 'open' : i < before ? 'locked' : undefined} aria-hidden="true" />
        ))}
      </span>
      <span className="tree-pool-meta" title="Pool entropy (0–100) before and after the forecast line">
        <span>H {delta === null ? '—' : `${team.hBefore} → ${team.hAfter}`}</span>
        {delta !== null && (
          <>
            <span className="tree-entropy-meter" aria-hidden="true">
              <i style={{ width: `${team.hBefore}%` }} />
              <i style={{ width: `${team.hAfter}%` }} />
            </span>
            <b className={delta < 0 ? 'c-gold' : 'muted'}>Δ{delta < 0 ? `−${Math.abs(delta)}` : delta}</b>
          </>
        )}
      </span>
    </span>
  );
}

function AnswerEdge({ line }: { line: CounterReplyLine }) {
  const swing = Math.round((line.afterAnswerEdge - line.afterReplyEdge) * 10) / 10 || 0;
  return (
    <div className="tree-edge-path">
      <span className="tree-edge-stat">After reply <b>{points(line.afterReplyEdge)}</b></span>
      <ArrowRight size={12} aria-hidden="true" />
      <span className="tree-edge-stat is-result">Resulting edge <b className={mood(line.afterAnswerEdge)}>{points(line.afterAnswerEdge)}</b></span>
      <span className="tree-edge-stat is-swing">
        Swing vs reply <b className={mood(swing)}>{swing ? points(swing) : '0.0'}</b>
      </span>
    </div>
  );
}

interface Props {
  tree: CounterReplyTree;
  series?: Series;
  home: string;
  away: string;
  branchesFull: boolean;
  onClose: () => void;
  onFork: (rank: number) => void;
}

export function CounterReplyDialog({ tree, series, home, away, branchesFull, onClose, onFork }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rank, setRank] = useState(1);
  const [copiedCall, setCopiedCall] = useState(false);
  const line = tree.lines.find((x) => x.rank === rank);
  const game = tree.start.n;
  const nextAwayPinch = line?.poolCost[0]?.away.lost[0] ?? null;
  const domino = useMemo(() => {
    if (!series || !line) return null;
    const picks = [tree.lock, ...tree.followThrough, ...line.replies, ...line.bridge, ...(line.answer ? [line.answer] : [])]
      .filter((move) => move.kind === 'pick')
      .map((move) => move.champ);
    return projectFearlessDomino(series, picks, { game });
  }, [series, tree, line, game]);
  const newlyCritical = useMemo(() => {
    if (!domino || domino.nextGame === null) return [];
    return [
      ...domino.roleShifts.enemy.filter((s) => s.newlyCritical).map((s) => `${away} ${s.role} (${s.afterComfort} left)`),
      ...domino.roleShifts.ally.filter((s) => s.newlyCritical).map((s) => `${home} ${s.role} (${s.afterComfort} left)`),
    ];
  }, [domino, away, home]);

  const copyStageCall = () => {
    const text = stageCallText(tree, rank, home, away);
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedCall(true);
    window.setTimeout(() => setCopiedCall(false), 1800);
  };
  useEffect(() => {
    const el = dialog.current!;
    const previous = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="tree-dialog"
      aria-labelledby="tree-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="tree-body">
        <header className="tree-head">
          <div>
            <span className="tree-kicker">G{game} · {home} draft coach</span>
            <h2 id="tree-title">2-Ply Counter-Reply Tree</h2>
          </div>
          <button type="button" className="tbtn tree-close" aria-label="Close 2-Ply Tree" onClick={onClose}>
            <X size={14} /> <kbd>Esc</kbd>
          </button>
        </header>
        <section className="tree-root" aria-label="Candidate lock">
          <Emblem id={tree.lock.champ} size={28} />
          <div>
            <span className="tree-kicker">Our lock</span>
            <Moves actions={[tree.lock]} />
          </div>
          {tree.followThrough.length > 0 && (
            <div className="tree-follow">
              <span className="tree-kicker">Allied follow-through</span>
              <Moves actions={tree.followThrough} />
            </div>
          )}
          <div className="tree-root-edge">
            <span className="tree-kicker">Edge before reply</span>
            <b>{points(tree.beforeReplyEdge)}</b>
          </div>
        </section>
        {line ? (
          <>
            <div className="tree-diagram" aria-hidden="true">
              <svg viewBox="0 0 680 74" width="100%" height="74">
                <defs>
                  <linearGradient id="db-edge-on" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#00aeef" />
                    <stop offset="100%" stopColor="#f0d28a" />
                  </linearGradient>
                </defs>
                <rect x="4" y="19" width="150" height="36" rx="4" fill="#141b28" stroke="#00aeef" strokeWidth="1.4" />
                <text x="14" y="33" fill="#8fb3d4" fontSize="8.5" fontFamily="var(--f-mono)" fontWeight="600">{home} LOCK · {tree.lock.slot}</text>
                <text x="14" y="47" fill="#eceff4" fontSize="12" fontFamily="var(--f-display)" fontWeight="700">{champ(tree.lock.champ).name.toUpperCase()}</text>
                {tree.lines.slice(0, 2).map((item, idx) => {
                  const y = idx === 0 ? 19 : 55;
                  const active = item.rank === rank;
                  const replyNames = item.replies.map((r) => champ(r.champ).short).join(' + ');
                  return (
                    <g key={item.rank} className={`td-branch${active ? ' is-on' : ''}`} onClick={() => setRank(item.rank)} style={{ cursor: 'pointer' }}>
                      <path d={`M154 37 C 190 37, 186 ${y}, 220 ${y}`} fill="none" stroke={active ? 'url(#db-edge-on)' : '#2b3446'} strokeWidth={active ? 2.2 : 1.2} />
                      <rect x="220" y={y - 15} width="206" height="30" rx="4" fill={active ? '#1d1a12' : '#111622'} stroke={active ? '#c89b3c' : '#2b3446'} strokeWidth={active ? 1.5 : 1} />
                      <text x="230" y={y - 2} fill={active ? '#f0d28a' : '#7b879a'} fontSize="8.5" fontFamily="var(--f-mono)" fontWeight="600">#{item.rank} {away} {item.replies[0].kind.toUpperCase()}</text>
                      <text x="230" y={y + 10} fill={active ? '#eceff4' : '#9ca7ba'} fontSize="11" fontFamily="var(--f-display)" fontWeight="700">{replyNames.toUpperCase()}</text>
                      <text x="418" y={y + 4} textAnchor="end" fill={item.netSwing < 0 ? '#f87171' : '#2dd4a8'} fontSize="9.5" fontFamily="var(--f-mono)" fontWeight="700">{points(item.netSwing)}</text>
                      {active && (
                        <path d={`M426 ${y} C 452 ${y}, 452 37, 476 37`} fill="none" stroke="#2dd4a8" strokeWidth="2.2" />
                      )}
                    </g>
                  );
                })}
                <rect x="476" y="16" width="198" height="42" rx="4" fill="#101d21" stroke="#2dd4a8" strokeWidth="1.4" />
                <text x="486" y="31" fill="#2dd4a8" fontSize="8.5" fontFamily="var(--f-mono)" fontWeight="600">{home} COUNTER-ANSWER</text>
                <text x="486" y="47" fill="#eceff4" fontSize="12" fontFamily="var(--f-display)" fontWeight="700">
                  {line.answer ? `${champ(line.answer.champ).name.toUpperCase()} (${line.answer.slot})` : 'DRAFT CLOSES'}
                </text>
                <text x="665" y="47" textAnchor="end" fill={line.afterAnswerEdge >= 0 ? '#2dd4a8' : '#f87171'} fontSize="10" fontFamily="var(--f-mono)" fontWeight="700">
                  {points(line.afterAnswerEdge)}
                </text>
              </svg>
            </div>
            <div className="tree-columns">
              <section aria-label={`${away} ranked replies`}>
                <h3>{away} · Likely replies</h3>
                <div className="tree-options" role="group" aria-label="Select opponent reply">
                  {tree.lines.map((item) => (
                    <button
                      type="button"
                      key={item.rank}
                      className="tree-option"
                      aria-pressed={rank === item.rank}
                      onClick={() => setRank(item.rank)}
                    >
                      <span className="tree-option-head">
                        <span>#{item.rank} {item.replies[0].kind === 'ban' ? 'Ban line' : 'Pick line'}</span>
                        <b className={mood(item.netSwing)}>{points(item.netSwing)} pts</b>
                      </span>
                      <Moves actions={item.replies} />
                      {item.threat && (
                        <span className={item.threat.counters.length ? 'tree-threat c-gold' : 'tree-threat muted'}>
                          {item.threat.counters.length
                            ? `${champ(item.threat.action.champ).name} counters ${item.threat.counters.map((id) => champ(id).name).join(', ')}`
                            : item.threat.action.kind === 'ban' ? 'Ban pressure' : `${item.threat.tag ?? 'Draft'} threat`}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </section>
              <section className="tree-answer" aria-label={`G${game} counter-answer for reply ${rank}`}>
                <h3>G{game} · Our counter-answer</h3>
                <div aria-live="polite">
                  {line.answer ? (
                    <div className="tree-answer-moves">
                      <Moves actions={[line.answer]} />
                      {line.replies.length > 1 && (
                        <span className="tree-slot-context">{line.replies.length}-{line.replies[0].kind} reply vs 1-pick response</span>
                      )}
                    </div>
                  ) : <p>{line.outcome === 'final' ? 'Enemy reply closes the draft. No allied pick remains.' : 'No legal continuation remains.'}</p>}
                  {line.bridge.length > 0 && (
                    <div className="tree-bridge">
                      <span className="tree-kicker">Intervening slots included in swing</span>
                      <Moves actions={line.bridge} />
                    </div>
                  )}
                  <AnswerEdge line={line} />
                  <div className="tree-ledger" aria-label="Fearless pool cost">
                    <div className="tree-ledger-head">
                      <span className="tree-kicker">Fearless pool cost</span>
                      {line.poolCost.length > 0 && <span className="muted">Core left · <span className="c-gold">Gold = new locks</span></span>}
                    </div>
                    {line.poolCost.length ? (
                      <>
                        {line.poolCost.map((cost) => (
                          <div className="tree-pool-row" key={cost.nextGame}>
                            <b>G{cost.nextGame}</b>
                            <PoolImpact team={cost.home} tag={home} side={sideOfTeam(tree.start, 'home')} />
                            <PoolImpact team={cost.away} tag={away} side={sideOfTeam(tree.start, 'away')} />
                          </div>
                        ))}
                        {nextAwayPinch && (
                          <p className="tree-pinch-chip">
                            <span className="mono c-gold">G{line.poolCost[0].nextGame} PINCH</span>{' '}
                            {away} loses <b>{champ(nextAwayPinch.champ).name}</b> ({nextAwayPinch.role}) from comfort pool
                          </p>
                        )}
                        {domino && domino.nextGame !== null && (
                          <p className={`tree-domino-chip${newlyCritical.length ? ' is-critical' : ''}`} id="tree-domino-readout">
                            <span className="mono">G{domino.nextGame} DOMINO</span>{' '}
                            {newlyCritical.length
                              ? <>Pushes <b>{newlyCritical.join(' · ')}</b> to CRITICAL ({domino.totalLockedAfter} locked)</>
                              : <>{domino.stagePacketNote.replace(/^G\d+\s*·\s*/, '')}</>}
                          </p>
                        )}
                      </>
                    ) : <p>{tree.mode === 'standard' ? 'Standard draft carries no locks.' : `G${game} is the last game. No pool cost carries forward.`}</p>}
                  </div>
                </div>
              </section>
            </div>
            <footer className="tree-footer">
              <span className="muted">{branchesFull ? 'Branches are full. Delete a snapshot to free a slot.' : 'Edge is from our side. The selected line saves as a branch.'}</span>
              <span className="tree-footer-actions">
                <button type="button" className="tbtn primary" disabled={branchesFull} onClick={() => onFork(rank)}>
                  <GitBranch size={14} /> Fork 2-Ply Line → Branches
                </button>
                <button type="button" className="tbtn" id="copy-stage-call" onClick={copyStageCall}>
                  {copiedCall ? <><Check size={14} /> Copied Call</> : <><Copy size={14} /> Copy Stage Call</>}
                </button>
              </span>
            </footer>
          </>
        ) : (
          <p className="tree-empty">{tree.stop === 'final' ? 'This lock closes the draft.' : 'No legal enemy reply is available.'}</p>
        )}
      </div>
    </dialog>
  );
}
