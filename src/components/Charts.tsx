import type { DamageProfile, DamageSplit, Radar, SpikeCurve } from '../engine/macro';

const BLUE = '#00AEEF';
const RED = '#E63946';
const HAIR = 'rgba(235,239,246,0.09)';
const DIM = 'rgba(236,239,244,0.42)';

export function DamageBar({ who, cls, d }: { who: string; cls: string; d: DamageSplit }) {
  return (
    <div className="dmg-row">
      <span className={`who ${cls}`}>{who}</span>
      <DamageStack label={who} profile={{ ad: d.physical, ap: d.magic }} inlineLabels />
    </div>
  );
}

export function DamageStack({ label, profile, inlineLabels = false }: {
  label: string;
  profile: (Pick<DamageProfile, 'ad' | 'ap'> & Partial<Pick<DamageProfile, 'trueDmg'>>) | null;
  inlineLabels?: boolean;
}) {
  const segments = [
    { name: 'AD', cls: 'ph', value: profile?.ad },
    { name: 'AP', cls: 'mg', value: profile?.ap },
    { name: 'True', cls: 'td', value: profile?.trueDmg },
  ];
  const description = profile
    ? segments.flatMap(({ name, value }) => value === undefined ? [] : [`${value}% ${name}`]).join(', ')
    : 'No damage data';
  return (
    <div className="bar" role="img" aria-label={`${label}: ${description}`} title={description}>
      {segments.map(({ name, cls, value }) => value ? (
        <span aria-hidden="true" className={cls} key={name} style={{ width: `${value}%` }}>
          {inlineLabels && value >= 18 && `${name} ${value}`}
        </span>
      ) : null)}
    </div>
  );
}

export function SpikeChart({ blue, red, width = 236, height = 108, fluid = false }: { blue: SpikeCurve | null; red: SpikeCurve | null; width?: number; height?: number; fluid?: boolean }) {
  const pad = { l: 24, r: 10, t: 8, b: 20 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;
  const lo = 30;
  const hi = 100;
  const xs = [0, 0.5, 1].map((f) => pad.l + f * w);
  const y = (v: number) => pad.t + h - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * h;
  const line = (c: SpikeCurve) => [c.early, c.mid, c.late].map((v, i) => `${xs[i]},${y(v)}`).join(' ');
  return (
    <svg width={fluid ? '100%' : width} height={fluid ? undefined : height} viewBox={`0 0 ${width} ${height}`} style={fluid ? { maxWidth: width, display: 'block' } : undefined} role="img" aria-label="Power spike curve by game-state window">
      {[40, 60, 80, 100].map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={width - pad.r} y1={y(v)} y2={y(v)} stroke={HAIR} />
          <text x={pad.l - 5} y={y(v) + 3} fontSize="8" fill={DIM} textAnchor="end">
            {v}
          </text>
        </g>
      ))}
      {['EARLY ≈0-14', 'MID ≈14-26', 'LATE ≈26+'].map((t, i) => (
        <text key={t} x={xs[i]} y={height - 6} fontSize="8" fill={DIM} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>
          {t}
        </text>
      ))}
      {[blue, red].map((c, k) => {
        if (!c) return null;
        const vals = [c.early, c.mid, c.late];
        const rival = k ? blue : red;
        const rv = rival ? [rival.early, rival.mid, rival.late] : null;
        // The higher line labels above its point, the lower one below, so values never collide.
        const above = (i: number) => !rv || vals[i] > rv[i] || (vals[i] === rv[i] && k === 0);
        return (
          <g key={k}>
            <polyline points={line(c)} fill="none" stroke={k ? RED : BLUE} strokeWidth="1.75" />
            {vals.map((v, i) => (
              <g key={i}>
                <rect x={xs[i] - 2.5} y={y(v) - 2.5} width="5" height="5" fill={k ? RED : BLUE} />
                <text x={xs[i] + (i === 2 ? -6 : 6)} y={y(v) + (above(i) ? -5 : 11)} fontSize="8.5" fill={k ? RED : BLUE} textAnchor={i === 2 ? 'end' : 'start'}>
                  {Math.round(v)}
                </text>
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

const AXES: { key: keyof Radar; label: string }[] = [
  { key: 'grubs', label: 'GRUBS' },
  { key: 'drake', label: 'DRAKE' },
  { key: 'siege', label: 'BARON' },
  { key: 'sideLane', label: '1-3-1' },
];

export function RadarChart({ blue, red, size = 138 }: { blue: Radar; red: Radar; size?: number }) {
  const c = size / 2;
  const R = c - 18;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 2;
    const r = (v / 100) * R;
    return [c + r * Math.cos(a), c + r * Math.sin(a)];
  };
  const poly = (r: Radar) => AXES.map((ax, i) => pt(i, r[ax.key]).join(',')).join(' ');
  return (
    <svg width={size} height={size} role="img" aria-label="Objective win-condition radar">
      {[25, 50, 75, 100].map((v) => (
        <polygon key={v} points={AXES.map((_, i) => pt(i, v).join(',')).join(' ')} fill="none" stroke={HAIR} />
      ))}
      {AXES.map((ax, i) => {
        const [x, yy] = pt(i, 100);
        const [lx, ly] = pt(i, 122);
        return (
          <g key={ax.key}>
            <line x1={c} y1={c} x2={x} y2={yy} stroke={HAIR} />
            <text
              x={i === 1 ? size - 1 : i === 3 ? 1 : lx}
              y={i % 2 ? c - 6 : ly + 3}
              fontSize="8"
              fill={DIM}
              textAnchor={i === 1 ? 'end' : i === 3 ? 'start' : 'middle'}
            >
              {ax.label}
            </text>
          </g>
        );
      })}
      <polygon points={poly(blue)} fill="rgba(0,174,239,0.16)" stroke={BLUE} strokeWidth="1.5" />
      <polygon points={poly(red)} fill="rgba(230,57,70,0.12)" stroke={RED} strokeWidth="1.5" />
    </svg>
  );
}
