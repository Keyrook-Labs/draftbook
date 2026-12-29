import type { TeamProfile } from '../engine/types';

/** Marks an opponent profile parsed from an imported match log, wherever its numbers are shown. */
export function DataBadge({ source }: { source: NonNullable<TeamProfile['source']> }) {
  return (
    <span className="databadge" title={`Computed from ${source.label}: comfort pools, Phase-1 ban rates, macro DNA, pinch bans and the Draft Coach's calls.`}>
      DATA-DRIVEN · {source.games} game{source.games === 1 ? '' : 's'} parsed
    </span>
  );
}
