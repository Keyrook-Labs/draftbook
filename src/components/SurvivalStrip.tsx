import { Check, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { champ } from '../data/champions';
import { sideOfTeam } from '../engine/draft';
import type { PoolSurvival, RoleSurvival, SurvivalStatus } from '../engine/poolSurvival';
import { ROLES, ROLE_NAMES, type Series, type TeamKey } from '../engine/types';
import { RoleCrest } from './Glyphs';

/** Prefixed so they never collide with desk classes such as `.watch` and `.pinch`. */
export const STATUS_CLASS: Record<SurvivalStatus, string> = { SAFE: 'lv-safe', WATCH: 'lv-watch', 'PINCH RISK': 'lv-pinch', CRITICAL: 'lv-critical' };

/** Both rosters' Signature + Comfort depth for the next game, as segmented metal gauges. `action` sits under the title. */
export function SurvivalStrip({ series, survival, action }: { series: Series; survival: PoolSurvival; action?: ReactNode }) {
  const g = series.games[series.active];
  const { guard, target, game } = survival;
  const scope = survival.horizon === 'final' ? 'still draftable' : 'left after this game';
  const Icon = target || guard ? ShieldAlert : ShieldCheck;
  return (
    <section className="surv" aria-label={`Pool survival for Game ${game}`}>
      <div className="surv-grid">
        <div className="surv-title" title={`Signature and Comfort champions ${scope}. Pocket picks are not counted. SAFE 4+, WATCH 3, PINCH RISK 2, CRITICAL 1 or none.`}>
          <span className="t">Pool survival</span>
          <span className="s">
            <b>G{game}</b> · sig + comfort
          </span>
          {action}
        </div>
        <span />
        {ROLES.map((r) => (
          <span key={r} className="surv-role">
            <RoleCrest role={r} size={10} /> {r}
          </span>
        ))}
        {(['home', 'away'] as TeamKey[]).map((team) => (
          <Fragment key={team}>
            <span className={`surv-team c-${sideOfTeam(g, team)}`}>{team === 'home' ? series.home.tag : series.away.tag}</span>
            {survival[team].map((rs) => (
              <Gauge key={rs.role} rs={rs} scope={scope} />
            ))}
          </Fragment>
        ))}
      </div>
      <div className={`surv-call ${STATUS_CLASS[target?.status ?? 'SAFE']}`}>
        <Icon size={13} />
        <span className="msg" title={survival.alert}>
          {survival.alert}
        </span>
        {guard && (
          <span className="guard" title={`${series.home.tag} ${ROLE_NAMES[guard.role]} is our thinnest pool for Game ${game}`}>
            Guard {series.home.tag} {guard.role}: {guard.left.length ? `${guard.left.length} left` : 'none left'}
          </span>
        )}
      </div>
    </section>
  );
}

function Gauge({ rs, scope }: { rs: RoleSurvival; scope: string }) {
  const names = rs.left.map((x) => `${champ(x.champ).name} (${x.tier})`).join(', ');
  if (rs.picked) {
    return (
      <span className="gauge drafted" title={`${rs.player} has drafted ${champ(rs.picked).name}`}>
        <Check size={10} /> {champ(rs.picked).short}
      </span>
    );
  }
  return (
    <span
      className={`gauge ${STATUS_CLASS[rs.status]}`}
      title={`${rs.player}: ${rs.left.length} of ${rs.total} sig/comfort ${scope}${names ? ` · ${names}` : ''}`}
      aria-label={`${rs.player} ${rs.role}: ${rs.left.length} left, ${rs.status}`}
    >
      <span className="segs" aria-hidden="true">
        {Array.from({ length: Math.max(rs.total, 1) }, (_, i) => (
          <i key={i} className={i < rs.left.length ? 'on' : ''} />
        ))}
      </span>
      <b>{rs.left.length}</b>
      <span className="st">{rs.status}</span>
    </span>
  );
}
