import { champ } from '../data/champions';
import { projectBranchDomino } from '../engine/fearlessDomino';
import type { Branch, Series } from '../engine/types';

export function FearlessDominoStrip({ series, branch }: { series: Series; branch: Branch }) {
  const domino = projectBranchDomino(series, branch);
  if (domino.nextGame === null) return <div className="domino-strip muted" aria-label="Fearless Domino">{domino.headline}</div>;
  const teams = [
    { side: 'enemy', tag: series.away.tag, burns: domino.enemyComfortBurned, shifts: domino.roleShifts.enemy },
    { side: 'ally', tag: series.home.tag, burns: domino.allyComfortBurned, shifts: domino.roleShifts.ally },
  ];
  const critical = teams.flatMap(({ tag, shifts }) =>
    shifts.filter((shift) => shift.newlyCritical).map(({ role, afterComfort }) => `${tag} ${role} ${afterComfort}`),
  );
  return (
    <section className="domino-strip" aria-label="Fearless Domino · Tier-1 comfort burns" title={domino.headline}>
      <div className="domino-head"><b>G{domino.nextGame} DOMINO</b><span>{domino.totalLockedAfter} locked</span></div>
      {teams.map(({ side, tag, burns }) => (
        <div className="domino-row" key={side} title={burns.map(({ champion, role }) => `${champ(champion).name} (${role})`).join(', ') || 'No new Tier-1 comfort burns'}>
          <b>{tag}</b> {burns.length ? burns.map(({ champion }) => champ(champion).short).join(', ') : '—'}
        </div>
      ))}
      {critical.length > 0 && (
        <div className="domino-row domino-critical" title={`Newly critical · ${critical.join(' · ')} remaining`}>
          <b>CRITICAL</b> {critical.join(' · ')}
        </div>
      )}
    </section>
  );
}
