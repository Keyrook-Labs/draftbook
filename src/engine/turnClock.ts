import { activeGame, currentStep } from './draft';
import type { Series } from './types';

/**
 * Pro 30-second draft turn clock. Pure and immutable: time only moves when the
 * caller passes elapsed milliseconds to `tickClock`, so static views and tests
 * stay deterministic. The UI owns the wall clock.
 */

export const TURN_MS = 30_000;
/** The clock turns urgent when it shows fewer than this many seconds. */
export const URGENT_BELOW_SECONDS = 10;

export interface TurnClock {
  /** Time left on the current turn, always within [0, TURN_MS]. */
  remainingMs: number;
  /** Stays true at 0:00, so the next lock starts a fresh turn. */
  running: boolean;
  /** Draft slot being timed (see `turnKeyOf`); null when nobody is on the clock. */
  turn: string | null;
}

export type ClockUrgency = 'calm' | 'urgent' | 'expired';

/** Identity of the slot on the clock in the active game, or null once its draft is complete. */
export function turnKeyOf(series: Series): string | null {
  const g = activeGame(series);
  return currentStep(g) ? `${series.id}:${g.n}:${g.actions.length}` : null;
}

export function createClock(turn: string | null): TurnClock {
  return { remainingMs: TURN_MS, running: false, turn };
}

/** Resume a paused turn. An expired turn starts over. */
export function startClock(clock: TurnClock): TurnClock {
  if (clock.turn === null) return clock;
  return { ...clock, running: true, remainingMs: clock.remainingMs > 0 ? clock.remainingMs : TURN_MS };
}

export function pauseClock(clock: TurnClock): TurnClock {
  return clock.running ? { ...clock, running: false } : clock;
}

export function resetClock(clock: TurnClock): TurnClock {
  return { ...clock, running: false, remainingMs: TURN_MS };
}

/** Count down by `elapsedMs`, clamped at zero. No-op while paused. */
export function tickClock(clock: TurnClock, elapsedMs: number): TurnClock {
  if (!clock.running || !(elapsedMs > 0) || clock.remainingMs <= 0) return clock;
  return { ...clock, remainingMs: Math.max(0, clock.remainingMs - elapsedMs) };
}

/**
 * Point the clock at the slot now on the clock. Every new turn gets the full
 * 30 seconds: a running clock keeps running, a paused one stays paused. A
 * completed draft stops the clock. Returns the same object if nothing changed.
 */
export function syncTurn(clock: TurnClock, turn: string | null): TurnClock {
  if (turn === clock.turn) return clock;
  return { remainingMs: TURN_MS, running: turn !== null && clock.running, turn };
}

/** Whole seconds shown on the clock (rounds up, so 0 means time is really out). */
export function secondsLeft(clock: TurnClock): number {
  return Math.ceil(clock.remainingMs / 1000);
}

export function urgencyOf(clock: TurnClock): ClockUrgency {
  const s = secondsLeft(clock);
  if (s <= 0) return 'expired';
  return s < URGENT_BELOW_SECONDS ? 'urgent' : 'calm';
}

export function clockLabel(clock: TurnClock): string {
  const s = secondsLeft(clock);
  return s <= 0 ? 'TIME' : `0:${String(s).padStart(2, '0')}`;
}
