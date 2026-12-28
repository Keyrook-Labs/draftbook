import { Check, Link2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { buildShareLink, type ShareLink } from '../engine/shareLink';
import type { Series } from '../engine/types';

const COPIED_MS = 1500;

interface Props {
  series: Series;
  preset: string;
  /** `sheet` links open straight on the A4 stage sheet. */
  route?: 'desk' | 'sheet';
  flash: (text: string, err?: boolean) => void;
}

/** Copies a `?s=` permalink for the series as it stands. */
export function ShareButton({ series, preset, route = 'desk', flash }: Props) {
  const [copied, setCopied] = useState(false);
  /** The link, shown for manual copying when the clipboard is blocked. */
  const [manual, setManual] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // A link on show is for the board it was built from.
  useEffect(() => setManual(null), [series]);

  const copy = async () => {
    let link: ShareLink;
    try {
      link = buildShareLink(series, preset, window.location.href, route);
    } catch (e) {
      flash(`Link not copied: ${(e as Error).message}`, true);
      return;
    }
    const left = link.droppedBranches.length;
    const caveats = [
      link.notesTrimmed ? 'notes trimmed to fit' : '',
      left ? `${left} branch${left === 1 ? '' : 'es'} left out (not legal now)` : '',
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(link.url);
      setManual(null);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      setManual(link.url);
    }
    if (caveats.length) flash(`Share link: ${caveats.join(' · ')}`);
  };

  return (
    <>
      <button
        className={`tbtn share${copied ? ' copied' : ''}`}
        onClick={copy}
        title="Copy a link to this series: Fearless mode, every game's picks and bans, roles, branches and gameplan notes"
      >
        {copied ? <Check size={13} /> : <Link2 size={13} />}
        <span aria-live="polite">{copied ? 'Copied' : 'Copy Link'}</span>
      </button>
      {manual &&
        createPortal(
          <div className="linkbox" role="dialog" aria-label="Share link">
            <span>Clipboard blocked. Copy this link:</span>
            <input
              className="field"
              readOnly
              autoFocus
              value={manual}
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => e.key === 'Escape' && setManual(null)}
              aria-label="Share link"
            />
            <button onClick={() => setManual(null)} aria-label="Close share link">
              <X size={13} />
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
