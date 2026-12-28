import { Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useState, type MouseEvent } from 'react';
import {
  TURN_MS,
  clockLabel,
  createClock,
  pauseClock,
  resetClock,
  secondsLeft,
  startClock,
  syncTurn,
  tickClock,
  urgencyOf,
} from '../engine/turnClock';

const RADIUS = 6;
const CIRC = 2 * Math.PI * RADIUS;

/** Mouse clicks must not take focus, so Enter still locks the highlighted champion afterwards. */
const keepFocus = (e: MouseEvent) => e.preventDefault();

/** Broadcast 30-second turn clock. `turn` identifies the draft slot being timed. */
export function TurnClock({ turn }: { turn: string | null }) {
  const [stored, setClock] = useState(() => createClock(turn));
  // Adjust during render so a new turn never paints the previous turn's time.
  const clock = syncTurn(stored, turn);
  if (clock !== stored) setClock(clock);
  // At TIME nothing is counting, so the button offers Start (a fresh 30s).
  const ticking = clock.running && clock.remainingMs > 0;

  useEffect(() => {
    if (!ticking) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const elapsed = now - last;
      last = now;
      setClock((c) => tickClock(c, elapsed));
    }, 100);
    return () => window.clearInterval(id);
  }, [ticking, clock.turn]);

  const urgency = urgencyOf(clock);
  return (
    <div className={`tclock ${urgency}`} role="group" aria-label="30 second turn clock">
      <span className="tc-face" role="timer" aria-label={urgency === 'expired' ? 'Time expired' : `${secondsLeft(clock)} seconds left`}>
        <svg className="tc-ring" viewBox="0 0 16 16" aria-hidden="true">
          <circle className="bg" cx="8" cy="8" r={RADIUS} />
          <circle className="fg" cx="8" cy="8" r={RADIUS} strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - clock.remainingMs / TURN_MS)} transform="rotate(-90 8 8)" />
        </svg>
        <span className="tc-time">{clockLabel(clock)}</span>
      </span>
      <button
        data-native-enter
        onMouseDown={keepFocus}
        onClick={() => setClock(ticking ? pauseClock : startClock)}
        disabled={turn === null}
        title={turn === null ? 'Draft complete: nobody is on the clock' : ticking ? 'Pause the turn clock' : 'Start the turn clock. Each new pick or ban restarts it at 30s'}
      >
        {ticking ? <Pause size={10} /> : <Play size={10} />}
        {ticking ? 'Pause' : 'Start'}
      </button>
      <button data-native-enter onMouseDown={keepFocus} onClick={() => setClock(resetClock)} title="Stop and reset to 0:30">
        <RotateCcw size={10} />
        Reset
      </button>
    </div>
  );
}
