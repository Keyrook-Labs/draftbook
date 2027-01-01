import { ArrowUpDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { champ } from '../data/champions';
import { DRAFT_SEQUENCE, currentStep, gameBans, roleOf, seriesScore, stepLabelOf, teamOnSide, teamProfile, winsNeeded } from '../engine/draft';
import { sideFlex } from '../engine/flex';
import type { RolePool } from '../engine/macro';
import { ROLES, type Role, type RoleMap, type Series, type Side } from '../engine/types';
import { ArchMark, Emblem, RoleCrest, archVars, archetypeOf } from './Glyphs';

interface Props {
  series: Series;
  side: Side;
  pools: RolePool[];
  /** This side's lineup if the highlighted champion were locked now. */
  preview: RoleMap | null;
  /** Champion previewed for this side's ban when it is on the clock. */
  banGhost: string | null;
  swapSel: Role | null;
  onSwapPick: (role: Role) => void;
  onDropSwap: (a: Role, b: Role) => void;
}

const BAN_STEPS: Record<Side, number[]> = {
  blue: DRAFT_SEQUENCE.filter((s) => s.kind === 'ban' && s.side === 'blue').map((s) => s.index),
  red: DRAFT_SEQUENCE.filter((s) => s.kind === 'ban' && s.side === 'red').map((s) => s.index),
};

export function SideColumn({ series, side, pools, preview, banGhost, swapSel, onSwapPick, onDropSwap }: Props) {
  const g = series.games[series.active];
  const team = teamOnSide(g, side);
  const prof = teamProfile(series, team);
  const step = currentStep(g);
  const onClock = step?.side === side;
  const bans = gameBans(g)[side];
  const score = seriesScore(series)[team];
  const need = winsNeeded(series);
  const roster = prof.roster;
  const [dragOver, setDragOver] = useState<Role | null>(null);
  const flex = new Map(sideFlex(g.roles[side]).map((f) => [f.champ, f]));

  return (
    <aside className={`side ${side}`} aria-label={`${side} side`}>
      <div className="side-head">
        <div>
          <div className="sidetag">{side === 'blue' ? 'BLUE SIDE' : 'RED SIDE'}</div>
          <div className="team">{prof.name}</div>
          <div className="tag">
            {prof.tag} · G{g.n} · {team === 'home' ? 'OUR TEAM' : 'OPPONENT'}
          </div>
        </div>
        <div className="wins" title={`${score} of ${need} wins`}>
          {Array.from({ length: need }, (_, i) => (
            <i key={i} className={i < score ? 'on' : ''} />
          ))}
        </div>
      </div>

      {onClock && step ? (
        <div className="clock">
          <span>ON THE CLOCK</span>
          <span>
            {step.label} · {step.kind.toUpperCase()}
          </span>
        </div>
      ) : (
        <div className="clock idle">
          <span>{step ? 'WAITING' : 'DRAFT LOCKED'}</span>
          <span>{step ? step.label : '20/20'}</span>
        </div>
      )}

      <div>
        <div className="ban-head">
          Bans <span>{bans.length}/{BAN_STEPS[side].length}</span>
        </div>
        <div className="bans">
          {BAN_STEPS[side].map((si, k) => {
            const id = bans[k];
            const now = step?.index === si;
            const preview = !id && now ? banGhost : null;
            const label = DRAFT_SEQUENCE[si].label;
            const title = id ? `${champ(id).name} (${label})` : preview ? `${label} preview: ${champ(preview).name} · Enter to ban` : label;
            return (
              <FragmentWithGap key={si} gap={k === 3}>
                <div className={`ban${id ? ' filled' : ''}${now ? ' now' : ''}${preview ? ' preview' : ''}`} title={title}>
                  {(id || preview) && <Emblem id={(id || preview)!} size={28} />}
                  <span className="lbl">{label}</span>
                </div>
              </FragmentWithGap>
            );
          })}
        </div>
      </div>

      <div className="picks">
        {ROLES.map((role) => {
          const id = g.roles[side][role];
          // A plate is previewed when locking the highlight would change it: the new pick, or a flex teammate moving over.
          const next = preview?.[role];
          const isGhost = !!next && next !== id;
          const movesFrom = isGhost ? roleOf(g.roles[side], next) : null;
          const player = roster.find((p) => p.role === role)?.handle ?? role;
          const c = isGhost ? champ(next) : id ? champ(id) : null;
          const arch = c ? archetypeOf(c) : null;
          const read = id && !isGhost ? flex.get(id) : null;
          const open = read?.ambiguous ? read.possibleRoles.join('/') : null;
          const incoming = isGhost && !movesFrom;
          const cls = ['slot', id && !isGhost ? 'filled' : '', arch ? `arch-${arch}` : '', incoming ? 'target' : movesFrom ? 'relocating' : '', swapSel === role ? 'swapsel' : '', dragOver === role ? 'dragover' : '']
            .filter(Boolean)
            .join(' ');
          return (
            <div
              key={role}
              className={cls}
              style={arch ? archVars(arch) : undefined}
              draggable={!!id && !isGhost}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/x-draftbook-role', `${side}:${role}`);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('text/x-draftbook-role')) {
                  e.preventDefault();
                  setDragOver(role);
                }
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => {
                setDragOver(null);
                const [s, r] = e.dataTransfer.getData('text/x-draftbook-role').split(':');
                if (s === side && r && r !== role) onDropSwap(r as Role, role);
              }}
            >
              {arch && <ArchMark arch={arch} size={86} className="wm" />}
              <div className="role">
                <RoleCrest role={role} size={15} />
                <span>{role}</span>
              </div>
              <div className="who">
                <div className="player">{player}</div>
                <div className={`champ${!c ? ' empty' : ''}${isGhost ? ' ghost' : ''}`}>{c ? c.name : '—'}</div>
                <div className="tags">
                  {isGhost ? (
                    <span className="hint">{movesFrom ? `Preview · moves from ${movesFrom}` : 'Preview · Enter to lock'}</span>
                  ) : c ? (
                    <>
                      <span className={`pill dmg-${c.damage.toLowerCase()}`}>{c.damage}</span>
                      {open ? (
                        <span className="pill flex" title={`${c.name} can still play ${open}: the other team cannot read this lane yet`}>
                          FLEX · {open}
                        </span>
                      ) : (
                        c.tags.slice(0, 2).map((t) => (
                          <span key={t} className="pill">
                            {t}
                          </span>
                        ))
                      )}
                    </>
                  ) : (
                    <span className="hint">{'\u00a0'}</span>
                  )}
                </div>
              </div>
              <div className="meta">
                <span className="step">{incoming ? step?.label : c ? stepLabelOf(g, c.id) : ''}</span>
                <button
                  className="swapbtn"
                  title={swapSel ? `Swap with ${swapSel}` : `Flex-swap ${role}`}
                  aria-label={`Swap role ${role}`}
                  onClick={() => onSwapPick(role)}
                >
                  <ArrowUpDown size={12} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="watch">
        <div className="watch-head">
          <span className="label">Fearless pool watch</span>
          <span className="label">open · T1</span>
        </div>
        {pools.map((p) => (
          <div className="watch-row" key={p.role} title={`${p.player}: ${p.entries.map((e) => `${champ(e.champ).name} (${e.state})`).join(', ')}`}>
            <span className="r">{p.role}</span>
            <span className="pips">
              {p.entries.map((e) => (
                <i key={e.champ} className={`pip ${e.state}`} />
              ))}
            </span>
            <span className={`n mono${p.open <= 2 ? ' low' : ''}`}>
              {p.open}/{p.total}
            </span>
            <span className="t1">{p.tier1Open}</span>
          </div>
        ))}
        <div className="watch-legend">
          <span><i style={{ background: 'var(--ivory)' }} />open</span>
          <span><i style={{ background: 'var(--gold)' }} />locked</span>
          <span><i style={{ border: '1px solid var(--ivory-4)' }} />used</span>
        </div>
      </div>
    </aside>
  );
}

function FragmentWithGap({ gap, children }: { gap: boolean; children: ReactNode }) {
  return (
    <>
      {gap && <span className="gap" />}
      {children}
    </>
  );
}
