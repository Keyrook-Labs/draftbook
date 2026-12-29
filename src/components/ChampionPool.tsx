import { Search } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { champ } from '../data/champions';
import type { LockInfo, LockProvenance } from '../engine/draft';
import type { CalloutLine, TacticalCallout } from '../engine/macro';
import { ROLES, type Champion, type Role } from '../engine/types';
import { ARCH, ArchMark, Emblem, RoleCrest, archVars, archetypeOf } from './Glyphs';

export interface TileInfo {
  c: Champion;
  state: 'open' | 'used' | 'locked';
  /** Lock that disables the tile for the acting team, with where it came from. */
  lock?: LockProvenance;
  /** Soft-mode lock that only applies to the other team. */
  softLock?: LockInfo;
  usedAs?: string;
  /** Why a `used` tile is unavailable, when this game did not use it. */
  note?: string;
}

interface Props {
  tiles: TileInfo[];
  query: string;
  setQuery: (q: string) => void;
  role: Role | null;
  setRole: (r: Role | null) => void;
  hl: string | null;
  setHl: (id: string) => void;
  onLock: (id: string) => void;
  ranks: Map<string, number>;
  inputRef: RefObject<HTMLInputElement | null>;
  lockedCount: number;
  openCount: number;
  teamTag: (k: 'home' | 'away') => string;
  callout: (id: string) => TacticalCallout;
}

interface Hover {
  id: string;
  rect: DOMRect;
}

export function ChampionPool(p: Props) {
  const [hover, setHover] = useState<Hover | null>(null);
  const show = (id: string, el: HTMLElement) => setHover({ id, rect: el.getBoundingClientRect() });
  const hide = (id: string) => setHover((h) => (h?.id === id ? null : h));
  const hovered = hover ? p.tiles.find((t) => t.c.id === hover.id && t.state !== 'used') : undefined;
  const live = hovered ? hover : null;
  // Escape dismisses the floating card without moving the pointer or focus.
  useEffect(() => {
    if (!hover) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setHover(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hover]);
  return (
    <section className="pool" aria-label="Champion pool">
      <div className="pool-head">
        <label className="search">
          <Search size={13} />
          <input
            ref={p.inputRef}
            value={p.query}
            placeholder="Search champion"
            onChange={(e) => p.setQuery(e.target.value)}
            aria-label="Search champion"
            spellCheck={false}
          />
          <span className="kbd">/</span>
        </label>
        <div className="rolef" role="group" aria-label="Role filter">
          <button aria-pressed={p.role === null} onClick={() => p.setRole(null)}>
            ALL<sup>0</sup>
          </button>
          {ROLES.map((r, i) => (
            <button key={r} aria-pressed={p.role === r} onClick={() => p.setRole(p.role === r ? null : r)} title={`${r} (Shift+${i + 1})`}>
              <RoleCrest role={r} size={11} />
              {r}
              <sup>⇧{i + 1}</sup>
            </button>
          ))}
        </div>
        <div className="pool-stats">
          <b>{p.openCount}</b> open<span className="c-gold">{p.lockedCount} fearless-locked</span>
        </div>
      </div>
      <div className="grid" role="listbox" aria-label="Champions">
        {p.tiles.length === 0 && <div className="grid-empty">No champion matches “{p.query}”.</div>}
        {p.tiles.map((t) => {
          const disabled = t.state !== 'open';
          const used = t.state === 'used';
          const rank = p.ranks.get(t.c.id);
          const arch = archetypeOf(t.c);
          return (
            <button
              key={t.c.id}
              role="option"
              aria-selected={p.hl === t.c.id}
              aria-disabled={disabled}
              className={`tile ${t.state} arch-${arch}${p.hl === t.c.id ? ' hl' : ''}`}
              style={archVars(arch)}
              // Locked tiles stay focusable (aria-disabled only) so their provenance can be read.
              disabled={used}
              // Open and locked tiles show a floating card instead of a native tooltip.
              title={used ? (t.note ?? `${t.c.name} — already used this game (${t.usedAs})`) : undefined}
              aria-label={t.lock ? `${t.c.name} — ${t.lock.label}` : undefined}
              aria-describedby={live?.id === t.c.id ? 'tactical-callout' : undefined}
              onMouseEnter={(e) => {
                if (used) return;
                if (!disabled) p.setHl(t.c.id);
                show(t.c.id, e.currentTarget);
              }}
              onMouseLeave={() => hide(t.c.id)}
              onFocus={(e) => {
                if (used) return;
                if (!disabled) p.setHl(t.c.id);
                show(t.c.id, e.currentTarget);
              }}
              onBlur={() => hide(t.c.id)}
              onClick={() => {
                if (disabled) return;
                setHover(null);
                p.onLock(t.c.id);
              }}
            >
              <ArchMark arch={arch} size={34} className="wm" />
              {t.lock && (
                <span className="seal" aria-label={`Fearless-locked G${t.lock.game}`}>
                  <LockGlyph />G{t.lock.game}
                </span>
              )}
              {!t.lock && t.softLock && <span className="badge soft">{p.teamTag(t.softLock.by)} G{t.softLock.game}</span>}
              {t.state === 'used' && <span className="badge use">{t.usedAs}</span>}
              {rank !== undefined && !disabled && <span className="rank">{rank}</span>}
              <Emblem id={t.c.id} size={24} />
              <span className="nm">{champ(t.c.id).short}</span>
            </button>
          );
        })}
      </div>
      {live &&
        createPortal(
          hovered?.lock ? <LockCard lock={hovered.lock} anchor={live.rect} teamTag={p.teamTag} /> : <CalloutCard data={p.callout(live.id)} anchor={live.rect} teamTag={p.teamTag} />,
          document.body,
        )}
    </section>
  );
}

const GAP = 6;
const EDGE = 8;

/** Above the anchor if it fits, else below; always clamped inside the viewport. */
function useFloating(anchor: DOMRect, content: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(EDGE, Math.min(vw - w - EDGE, anchor.left + anchor.width / 2 - w / 2));
    const above = anchor.top - GAP - h;
    const below = anchor.bottom + GAP;
    const top = above >= EDGE ? above : Math.max(EDGE, Math.min(vh - h - EDGE, below));
    setPos({ left, top });
  }, [anchor, content]);
  return { ref, style: { left: pos?.left ?? -9999, top: pos?.top ?? -9999 } };
}

/** Where a Fearless lock came from: game, side, team, draft slot and player. */
function LockCard({ lock, anchor, teamTag }: { lock: LockProvenance; anchor: DOMRect; teamTag: (k: 'home' | 'away') => string }) {
  const { ref, style } = useFloating(anchor, lock);
  const c = champ(lock.champ);
  return (
    <div ref={ref} id="tactical-callout" role="tooltip" className="callout lockcard" style={style}>
      <div className="co-head">
        <Emblem id={c.id} size={26} />
        <div className="co-id">
          <div className="co-nm">{c.name}</div>
          <div className="co-sub">{[lock.step, lock.role, lock.player ?? teamTag(lock.by)].filter(Boolean).join(' · ')}</div>
        </div>
        <span className="seal">
          <LockGlyph />G{lock.game}
        </span>
      </div>
      <div className="lk-line">{lock.label}</div>
      <div className="lk-note">{lock.effect}</div>
    </div>
  );
}

/** Floating hover card. Fixed-position and pointer-transparent, so it never moves layout; clamped inside the viewport. */
function CalloutCard({ data, anchor, teamTag }: { data: TacticalCallout; anchor: DOMRect; teamTag: (k: 'home' | 'away') => string }) {
  const { ref, style } = useFloating(anchor, data);
  const c = champ(data.champ);
  const arch = archetypeOf(c);
  const verb = data.kind === 'ban' ? `Ban · vs ${data.role}` : data.kind === 'pick' ? `Pick · ${data.role}` : 'Draft locked';
  return (
    <div
      ref={ref}
      id="tactical-callout"
      role="tooltip"
      className={`callout arch-${arch}`}
      style={{ ...archVars(arch), ...style }}
    >
      <div className="co-head">
        <Emblem id={c.id} size={26} />
        <div className="co-id">
          <div className="co-nm">{c.name}</div>
          <div className="co-sub">
            {ARCH[arch].label} · {c.damage} · Tier {c.tier}
          </div>
        </div>
        <div className="co-verb">
          {verb}
          <small>{teamTag(data.team)} on the clock</small>
        </div>
      </div>
      <div className="co-spikes" aria-label={`Power spike: ${data.peak}`}>
        {(['early', 'mid', 'late'] as const).map((k) => (
          <div key={k} className={`co-spk${data.peak.toLowerCase() === k ? ' peak' : ''}`}>
            <span className="k">{k === 'early' ? 'Early' : k === 'mid' ? 'Mid' : 'Late'}</span>
            <span className="v">{data.spikes[k]}</span>
            <span className="track">
              <i style={{ width: `${data.spikes[k]}%` }} />
            </span>
          </div>
        ))}
      </div>
      <CoSection title="Flex bluff" lines={data.flex} />
      <CoSection title={data.kind === 'ban' ? 'Ban value' : 'Synergy'} lines={data.synergy} />
      <CoSection title="Matchups" lines={data.matchup} />
      <CoSection title="Fearless impact" lines={data.fearless} />
    </div>
  );
}

function CoSection({ title, lines }: { title: string; lines: CalloutLine[] }) {
  if (!lines.length) return null;
  return (
    <div className="co-sec">
      <div className="co-t">{title}</div>
      <ul>
        {lines.slice(0, 3).map((l) => (
          <li key={l.text} className={l.tone}>
            <b>{l.tone === 'pos' ? '+' : l.tone === 'neg' ? '−' : '·'}</b>
            {l.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

function LockGlyph() {
  return (
    <svg width="7" height="8" viewBox="0 0 7 8" aria-hidden="true">
      <path d="M1.6 3.4V2.3a1.9 1.9 0 0 1 3.8 0v1.1" fill="none" stroke="currentColor" strokeWidth="1" />
      <rect x="0.5" y="3.4" width="6" height="4.2" rx="0.6" fill="currentColor" />
    </svg>
  );
}
