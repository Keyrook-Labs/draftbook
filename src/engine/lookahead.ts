import { champ } from '../data/champions';
import { DraftError, act, activeGame, canAct, currentStep, gamePicks, roleOf, teamOnSide } from './draft';
import { evaluate, recommendNextSlot } from './macro';
import type { ActionKind, CompTag, DraftStep, Role, Series } from './types';

export const LOOKAHEAD_LIMIT = 3;

export interface ForecastAction {
  champ: string;
  slot: DraftStep['label'];
  kind: ActionKind;
  role: Role | null;
}

export interface CounterReplyPreview {
  candidate: string;
  /** Allied slots the scorer fills before the draft passes to the opponent. */
  followThrough: ForecastAction[];
  /** One opposing turn, including both actions when it is a double-pick. */
  replies: ForecastAction[];
  threat: { action: ForecastAction; tag: CompTag | null; countersCandidate: boolean } | null;
  /** An earlier ban to plan around. The draft is already in a pick slot. */
  shieldBan: string | null;
  /** Composite draft edge in points from the candidate's side. */
  onePlyEdge: number;
  beforeReplyEdge: number;
  afterReplyEdge: number;
  netSwing: number;
  stop: 'answered' | 'final' | 'no-legal-move';
}

function forecastAction(series: Series, step: DraftStep): { next: Series; action: ForecastAction } | null {
  let rec: ReturnType<typeof recommendNextSlot>;
  try {
    rec = recommendNextSlot(series);
  } catch (error) {
    if (error instanceof DraftError) return null; // A redraft can exhaust the legal pool.
    throw error;
  }
  if (!rec) return null;
  const next = act(series, rec.champ);
  const role = step.kind === 'pick' ? roleOf(activeGame(next).roles[step.side], rec.champ) : rec.role;
  return { next, action: { champ: rec.champ, slot: step.label, kind: step.kind, role } };
}

/**
 * Score the first opposing turn conditional on each lock. When the current
 * side owns two slots, fill its remaining slot with the same scorer first.
 * Score the second opposing pick on the board produced by the first.
 */
export function counterReplyLookahead(series: Series, candidates: readonly string[]): CounterReplyPreview[] {
  const game = activeGame(series);
  const turn = currentStep(game);
  if (turn?.kind !== 'pick' || teamOnSide(game, turn.side) !== 'home') return [];

  const edge = (state: Series) => {
    const value = evaluate(state).edge;
    return turn.side === 'blue' || value === 0 ? value : -value;
  };

  return candidates.slice(0, LOOKAHEAD_LIMIT).flatMap((candidate): CounterReplyPreview[] => {
    if (!canAct(series, candidate).ok) return [];
    let state = act(series, candidate);
    const onePlyEdge = edge(state);
    const followThrough: ForecastAction[] = [];
    const replies: ForecastAction[] = [];
    let step = currentStep(activeGame(state));

    while (step?.side === turn.side) {
      const forecast = forecastAction(state, step);
      if (!forecast) break;
      followThrough.push(forecast.action);
      state = forecast.next;
      step = currentStep(activeGame(state));
    }

    const beforeReplyEdge = followThrough.length ? edge(state) : onePlyEdge;
    const replyKind = step?.kind;
    const replySide = step?.side;
    while (step && step.side !== turn.side && step.kind === replyKind) {
      const forecast = forecastAction(state, step);
      if (!forecast) break;
      replies.push(forecast.action);
      state = forecast.next;
      step = currentStep(activeGame(state));
    }

    const finalGame = activeGame(state);
    if (replySide && replyKind === 'pick') {
      for (const reply of replies) reply.role = roleOf(finalGame.roles[replySide], reply.champ);
    }
    const ourPicks = gamePicks(finalGame)[turn.side];
    const counters = (reply: ForecastAction, id: string) => reply.kind === 'pick' && champ(reply.champ).counters.includes(id);
    const strongest = replies.find((reply) => counters(reply, candidate))
      ?? replies.find((reply) => ourPicks.some((id) => counters(reply, id)))
      ?? replies[0];
    const afterReplyEdge = replies.length ? edge(state) : beforeReplyEdge;

    return [{
      candidate,
      followThrough,
      replies,
      threat: strongest ? {
        action: strongest,
        tag: champ(strongest.champ).tags[0] ?? null,
        countersCandidate: counters(strongest, candidate),
      } : null,
      shieldBan: strongest?.kind === 'pick' ? strongest.champ : null,
      onePlyEdge,
      beforeReplyEdge,
      afterReplyEdge,
      netSwing: Math.round((afterReplyEdge - onePlyEdge) * 10) / 10 || 0,
      stop: replies.length ? 'answered' : step ? 'no-legal-move' : 'final',
    }];
  });
}
