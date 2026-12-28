import { Search } from 'lucide-react';
import type { RefObject } from 'react';
import { champ } from '../data/champions';
import type { LockInfo } from '../engine/draft';
import { ROLES, type Champion, type Role } from '../engine/types';
import { Emblem, RoleCrest } from './Glyphs';

export interface TileInfo {
  c: Champion;
  state: 'open' | 'used' | 'locked';
  /** Lock that disables the tile for the acting team. */
  lock?: LockInfo;
  /** Soft-mode lock that only applies to the other team. */
  softLock?: LockInfo;
  usedAs?: string;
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
}

export function ChampionPool(p: Props) {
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
            <button key={r} aria-pressed={p.role === r} onClick={() => p.setRole(p.role === r ? null : r)} title={`${r} (${i + 1})`}>
              <RoleCrest role={r} size={11} />
              {r}
              <sup>{i + 1}</sup>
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
          const rank = p.ranks.get(t.c.id);
          const title = t.lock
            ? `${t.c.name} — Fearless-locked: picked by ${p.teamTag(t.lock.by)} in G${t.lock.game}`
            : t.state === 'used'
              ? `${t.c.name} — already used this game (${t.usedAs})`
              : `${t.c.name} · ${t.c.roles.join('/')} · ${t.c.damage} · Tier ${t.c.tier}`;
          return (
            <button
              key={t.c.id}
              role="option"
              aria-selected={p.hl === t.c.id}
              aria-disabled={disabled}
              className={`tile ${t.state}${p.hl === t.c.id ? ' hl' : ''}`}
              disabled={disabled}
              title={title}
              onMouseEnter={() => !disabled && p.setHl(t.c.id)}
              onClick={() => p.onLock(t.c.id)}
            >
              {t.lock && <span className="badge">LOCKED G{t.lock.game}</span>}
              {!t.lock && t.softLock && <span className="badge soft">{p.teamTag(t.softLock.by)} G{t.softLock.game}</span>}
              {t.state === 'used' && <span className="badge use">{t.usedAs}</span>}
              {rank !== undefined && !disabled && <span className="rank">{rank}</span>}
              <Emblem id={t.c.id} size={24} />
              <span className="nm">{champ(t.c.id).short}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
