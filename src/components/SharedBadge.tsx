import { useEffect, useState } from 'react';

interface Props {
  /** True when the opponent pools come from imported match data. */
  imported: boolean;
  /** What the data on the board is, for the tooltip. */
  dataNotice: string;
  hasSaved: () => boolean;
  onKeep: () => void;
}

const ARMED_MS = 4000;

/** Header badge for a board opened from a share link: it is not saved until the user asks. */
export function SharedBadge({ imported, dataNotice, hasSaved, onKeep }: Props) {
  // Saving replaces the browser's own series, so that takes a second click.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), ARMED_MS);
    return () => window.clearTimeout(t);
  }, [armed]);

  return (
    <span className="synthetic shared" title={`Opened from a share link. Changes are not saved, so this browser's own series is untouched. ${dataNotice}`}>
      {imported ? 'Imported' : 'Synthetic'} · shared
      <span>
        {armed ? '' : 'Unsaved · '}
        <button
          className="keep"
          onClick={() => (armed || !hasSaved() ? onKeep() : setArmed(true))}
          title={armed ? 'Click again to replace the series saved in this browser with this board' : 'Save this board in this browser'}
        >
          {armed ? 'Replace mine?' : 'Save'}
        </button>
      </span>
    </span>
  );
}
