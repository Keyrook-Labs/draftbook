import { Link2Off, X } from 'lucide-react';

/** Shown when a `?s=` link could not be opened. The desk carries on with the saved board. */
export function LinkNotice({ reason, onDismiss }: { reason: string; onDismiss: () => void }) {
  return (
    <div className="linknotice" role="alert">
      <Link2Off size={15} />
      <div>
        <b>Share link not opened</b>
        <span>
          {reason.charAt(0).toUpperCase() + reason.slice(1)}. Your own board is shown instead.
        </span>
      </div>
      <button onClick={onDismiss} aria-label="Dismiss">
        <X size={13} />
      </button>
    </div>
  );
}
