import { useId, type CSSProperties } from 'react';
import { champ } from '../data/champions';
import type { Champion, Role } from '../engine/types';

/** Hand-drawn position crests in the spirit of broadcast lane icons. */
export function RoleCrest({ role, size = 14, color = 'currentColor' }: { role: Role; size?: number; color?: string }) {
  const common = { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-label': role, role: 'img' as const };
  switch (role) {
    case 'TOP':
      return (
        <svg {...common}>
          <path d="M1.5 1.5h10l-3 3h-4v4l-3 3z" fill={color} />
          <rect x="7.5" y="7.5" width="4" height="4" stroke={color} strokeWidth="1.2" />
          <path d="M14.5 4.5v10h-10" stroke={color} strokeWidth="1.2" opacity=".45" />
        </svg>
      );
    case 'BOT':
      return (
        <svg {...common}>
          <path d="M14.5 14.5h-10l3-3h4v-4l3-3z" fill={color} />
          <rect x="4.5" y="4.5" width="4" height="4" stroke={color} strokeWidth="1.2" />
          <path d="M1.5 11.5v-10h10" stroke={color} strokeWidth="1.2" opacity=".45" />
        </svg>
      );
    case 'MID':
      return (
        <svg {...common}>
          <path d="M11.5 1.5h3v3l-10 10h-3v-3z" fill={color} />
          <path d="M1.5 8V1.5H8M14.5 8v6.5H8" stroke={color} strokeWidth="1.2" opacity=".45" />
        </svg>
      );
    case 'JGL':
      return (
        <svg {...common}>
          <path d="M3 1.5c3 3 4 7 3.6 13C4.6 11 2.8 7.5 3 1.5z" fill={color} />
          <path d="M13 1.5c-3 3-4 7-3.6 13 2-3.5 3.8-7 3.6-13z" fill={color} />
          <path d="M8 4c1 2.2 1.2 4.8.6 8-.7-1.6-1.4-1.6-1.2 0C6.8 8.8 7 6.2 8 4z" fill={color} opacity=".7" />
        </svg>
      );
    case 'SUP':
      return (
        <svg {...common}>
          <path d="M8 3.2l2 2.3h4.5L12 9H4L1.5 5.5H6z" fill={color} />
          <path d="M5.5 10.5h5L9.4 14.5H6.6z" fill={color} opacity=".7" />
        </svg>
      );
  }
}

/* ── Archetype crests ─────────────────────────────────────────────
   Every champion maps deterministically to one of five broadcast archetypes
   from its real metadata (damage + tags + roles). The archetype drives the
   metallic wash, the crest frame and the etched mark. */

export type Archetype = 'vanguard' | 'arcane' | 'skirmisher' | 'marksman' | 'warden';

interface ArchStyle {
  label: string;
  /** Wash, top → bottom. */
  a1: string;
  a2: string;
  /** Metal accent used for strokes, etched marks and hover rims. */
  metal: string;
  /** Crest frame in a 24×24 box. */
  frame: string;
}

export const ARCH: Record<Archetype, ArchStyle> = {
  vanguard: { label: 'Frontline', a1: '#162233', a2: '#0E1520', metal: '#8FB3DA', frame: 'M12 1.6 21 4.6v6.6c0 5.4-3.9 9-9 11.2C6.9 20.2 3 16.6 3 11.2V4.6z' },
  arcane: { label: 'Mage', a1: '#141D32', a2: '#0D121F', metal: '#D6C28A', frame: 'M12 1.2 22.8 12 12 22.8 1.2 12z' },
  skirmisher: { label: 'Fighter', a1: '#261B1A', a2: '#141114', metal: '#CF8B5A', frame: 'M7 1.8h15.2v13.4L17 22.2H1.8V8.8z' },
  marksman: { label: 'Marksman', a1: '#231F16', a2: '#131317', metal: '#E3B758', frame: 'M8 1.8h8l6.2 6.2v8L16 22.2H8L1.8 16V8z' },
  warden: { label: 'Support', a1: '#112426', a2: '#0D1519', metal: '#86C9B9', frame: 'M12 1.6a10.4 10.4 0 1 0 0 20.8a10.4 10.4 0 1 0 0-20.8z' },
};

export function archetypeOf(c: Champion): Archetype {
  const t = new Set(c.tags);
  if ((c.roles.includes('BOT') && c.damage !== 'AP') || (t.has('Hypercarry') && c.damage === 'AD' && c.roles[0] === 'JGL')) return 'marksman';
  if (t.has('Frontline')) return 'vanguard';
  if (c.roles[0] === 'SUP' || c.damage === 'UTIL') return 'warden';
  if (t.has('Splitpush')) return 'skirmisher';
  if (c.damage === 'AP' || ((t.has('Waveclear') || t.has('Poke')) && c.damage === 'MIX')) return 'arcane';
  return 'skirmisher';
}

/** CSS custom properties for an archetype surface (consumed by app.css). */
export function archVars(a: Archetype): CSSProperties {
  const s = ARCH[a];
  return { '--a1': s.a1, '--a2': s.a2, '--metal': s.metal } as CSSProperties;
}

/** Etched archetype mark: kite shield, prism, twin blades, crosshair arc, astrolabe. */
export function ArchMark({ arch, size = 24, className, color = 'currentColor' }: { arch: Archetype; size?: number; className?: string; color?: string }) {
  const sw = { stroke: color, strokeWidth: 1.25, fill: 'none', strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {arch === 'vanguard' && (
        <>
          <path d={ARCH.vanguard.frame} {...sw} />
          <path d="M12 4.4 18.4 6.6v4.7c0 3.9-2.7 6.6-6.4 8.3-3.7-1.7-6.4-4.4-6.4-8.3V6.6z" {...sw} opacity=".55" />
          <path d="M12 4.4v15.2M7.6 9.4 12 12.4l4.4-3" {...sw} />
        </>
      )}
      {arch === 'arcane' && (
        <>
          <path d="M12 1.8 20.6 12 12 22.2 3.4 12z" {...sw} />
          <path d="M3.4 12h17.2M12 1.8 8.6 12 12 22.2 15.4 12z" {...sw} opacity=".6" />
          <path d="M12 8.2 13.6 12 12 15.8 10.4 12z" fill={color} />
        </>
      )}
      {arch === 'skirmisher' && (
        <>
          <path d="M3.6 18.6 16.8 3.2l3-.9-.9 3L5.4 20.4z" {...sw} />
          <path d="M8.4 21 20.2 7.6l1.6-.4-.4 1.6L10 22.2" {...sw} opacity=".6" />
          <path d="M3.2 14.6l6 6M6.6 21.6l-3-3" {...sw} />
        </>
      )}
      {arch === 'marksman' && (
        <>
          <circle cx="12" cy="12" r="7.4" {...sw} strokeDasharray="8.6 3" strokeDashoffset="-1.5" />
          <circle cx="12" cy="12" r="3.6" {...sw} opacity=".55" />
          <path d="M12 1.6v5.2M12 17.2v5.2M1.6 12h5.2M17.2 12h5.2" {...sw} />
          <circle cx="12" cy="12" r="1.1" fill={color} />
        </>
      )}
      {arch === 'warden' && (
        <>
          <circle cx="12" cy="12" r="8.6" {...sw} />
          <ellipse cx="12" cy="12" rx="8.6" ry="3.4" transform="rotate(-28 12 12)" {...sw} opacity=".6" />
          <circle cx="12" cy="12" r="3.8" {...sw} />
          <path d="M12 1v2.4M12 20.6V23M1 12h2.4M20.6 12H23" {...sw} opacity=".7" />
          <circle cx="12" cy="12" r="1.2" fill={color} />
        </>
      )}
    </svg>
  );
}

function initials(name: string): string {
  const clean = name.replace(/[^A-Za-z\s]/g, '');
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase().replace(/^(.)(.)$/, (_, a: string, b: string) => a + b.toLowerCase());
}

/** Archetype-coded metallic crest per champion (offline, no splash art). */
export function Emblem({ id, size = 26 }: { id: string; size?: number }) {
  const c = champ(id);
  const arch = archetypeOf(c);
  const s = ARCH[arch];
  const uid = useId().replace(/:/g, '');
  const fill = `emb-f-${uid}`;
  const spec = `emb-s-${uid}`;
  return (
    <svg className={`emb arch-${arch}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={fill} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={s.a1} />
          <stop offset="1" stopColor={s.a2} />
        </linearGradient>
        <linearGradient id={spec} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={s.frame} fill={`url(#${fill})`} />
      <path d={s.frame} fill={`url(#${spec})`} />
      <path d={s.frame} fill="none" stroke={s.metal} strokeWidth="1" strokeOpacity="0.85" />
      <path d={s.frame} fill="none" stroke={s.metal} strokeWidth="0.6" strokeOpacity="0.3" transform="translate(12 12) scale(0.78) translate(-12 -12)" />
      <text
        x="12"
        y="12.6"
        textAnchor="middle"
        dominantBaseline="middle"
        fill="#ECEFF4"
        style={{ font: "700 9.5px 'Barlow Condensed', sans-serif", letterSpacing: '0.02em' }}
      >
        {initials(c.name)}
      </text>
    </svg>
  );
}
