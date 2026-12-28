import { Lock, X } from 'lucide-react';
import type { FearlessConflictError } from '../engine/draft';

/** Shown when a mode switch or branch load would break Fearless. Nothing on the board has changed. */
export function ConflictNotice({ notice, onDismiss }: { notice: FearlessConflictError; onDismiss: () => void }) {
  return (
    <div className="linknotice conflict" role="alert">
      <Lock size={15} />
      <div>
        <b>{notice.title}</b>
        <ul className={notice.lines.length > 5 ? 'two' : undefined}>
          {notice.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <span className="hint">{notice.hint}</span>
      </div>
      <button onClick={onDismiss} aria-label="Dismiss">
        <X size={13} />
      </button>
    </div>
  );
}
