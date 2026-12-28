import { champ } from '../data/champions';
import type { Role } from '../engine/types';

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

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const FRAMES = [
  'M12 1.5 21.5 7v10L12 22.5 2.5 17V7z', // hex
  'M5 1.5h14l3.5 3.5v14L19 22.5H5L1.5 19V5z', // notched square
  'M12 1.5 22.5 12 12 22.5 1.5 12z', // diamond
  'M2.5 2.5h19v12L12 22 2.5 14.5z', // shield
  'M12 1.5l3 3h6.5v6.5l1 1-1 1V19.5H15l-3 3-3-3H2.5V13l-1-1 1-1V4.5H9z', // crest
];

function initials(name: string): string {
  const clean = name.replace(/[^A-Za-z\s]/g, '');
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (clean.slice(0, 2)).toUpperCase().replace(/^(.)(.)$/, (_, a: string, b: string) => a + b.toLowerCase());
}

/** Deterministic monogram emblem per champion (offline, no splash art). */
export function Emblem({ id, size = 26 }: { id: string; size?: number }) {
  const c = champ(id);
  const h = hash(id);
  const frame = FRAMES[h % FRAMES.length];
  const notch = (h >> 4) % 4;
  return (
    <svg className="emb" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={frame} fill="#1E2431" stroke="rgba(236,239,244,0.38)" strokeWidth="1" />
      {notch === 0 && <path d="M7 19h10" stroke="rgba(236,239,244,0.3)" strokeWidth="1" />}
      {notch === 1 && <path d="M12 3.6v2.2" stroke="rgba(236,239,244,0.3)" strokeWidth="1" />}
      {notch === 2 && <circle cx="12" cy="19.2" r="0.9" fill="rgba(236,239,244,0.35)" />}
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
