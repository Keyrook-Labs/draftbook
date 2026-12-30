import { champ } from '../data/champions';
import { saveLineBranch } from './branchDiff';
import { DraftError, act, activeGame, canAct, currentStep, gamePicks, roleOf, teamOnSide } from './draft';
import { evaluate, recommend, recommendNextSlot } from './macro';
import { forecastPoolCost, type LineCost } from './poolCost';
import type { ActionKind, CompTag, DraftStep, GameDraft, Role, Series, Side } from './types';

export const LOOKAHEAD_LIMIT = 3;
const REPLY_LIMIT = 2;

export interface ForecastAction {
  champ: string;
  slot: DraftStep['label'];
  kind: ActionKind;
  role: Role | null;
}

interface Threat {
  action: ForecastAction;
  tag: CompTag | null;
  countersCandidate: boolean;
  counters: string[];
}

export interface CounterReplyPreview {
  candidate: string;
  followThrough: ForecastAction[];
  replies: ForecastAction[];
  threat: Threat | null;
  /** An earlier ban to plan around. The draft is already in a pick slot. */
  shieldBan: string | null;
  /** Composite draft edge in points from the candidate's side. */
  onePlyEdge: number;
  beforeReplyEdge: number;
  afterReplyEdge: number;
  netSwing: number;
  stop: 'answered' | 'final' | 'no-legal-move';
}

interface Forecast {
  next: Series;
  action: ForecastAction;
}

function play(series: Series, step: DraftStep, id: string, role: Role | null): Forecast {
  const next = act(series, id);
  return {
    next,
    action: { champ: id, slot: step.label, kind: step.kind, role: step.kind === 'pick' ? roleOf(activeGame(next).roles[step.side], id) : role },
  };
}

function forecastAction(series: Series, step: DraftStep): Forecast | null {
  let rec: ReturnType<typeof recommendNextSlot>;
  try {
    rec = recommendNextSlot(series);
  } catch (error) {
    if (error instanceof DraftError) return null; // A redraft can exhaust the legal pool.
    throw error;
  }
  return rec ? play(series, step, rec.champ, rec.role) : null;
}

const edge = (state: Series, side: Side) => {
  const value = evaluate(state).edge;
  return side === 'blue' ? value : -value || 0;
};
const swing = (a: number, b: number) => Math.round((b - a) * 10) / 10 || 0;

function homePickStep(series: Series): DraftStep | null {
  const game = activeGame(series);
  const step = currentStep(game);
  return step?.kind === 'pick' && teamOnSide(game, step.side) === 'home' ? step : null;
}

function prepare(series: Series, turn: DraftStep, candidate: string) {
  const lock = play(series, turn, candidate, null);
  const onePlyEdge = edge(lock.next, turn.side);
  const followThrough: ForecastAction[] = [];
  let state = lock.next;
  let step = currentStep(activeGame(state));

  while (step?.side === turn.side) {
    const forecast = forecastAction(state, step);
    if (!forecast) break;
    followThrough.push(forecast.action);
    state = forecast.next;
    step = currentStep(activeGame(state));
  }

  return { lock: lock.action, onePlyEdge, followThrough, state, step, beforeReplyEdge: followThrough.length ? edge(state, turn.side) : onePlyEdge };
}

/** Play one opposing turn. Score a double pick's second slot on the new board. */
function finishReply(first: Forecast, step: DraftStep) {
  const replies = [first.action];
  let state = first.next;
  let next = currentStep(activeGame(state));
  while (next?.side === step.side && next.kind === step.kind) {
    const forecast = forecastAction(state, next);
    if (!forecast) break;
    replies.push(forecast.action);
    state = forecast.next;
    next = currentStep(activeGame(state));
  }
  if (step.kind === 'pick') {
    for (const reply of replies) reply.role = roleOf(activeGame(state).roles[step.side], reply.champ);
  }
  return { replies, state, next };
}

function strongestThreat(state: Series, side: Side, candidate: string, replies: ForecastAction[]): Threat | null {
  const ourPicks = gamePicks(activeGame(state))[side];
  const threats = replies.map((action): Threat => {
    const c = champ(action.champ);
    const counters = action.kind === 'pick' ? ourPicks.filter((id) => c.counters.includes(id)) : [];
    return { action, tag: c.tags[0] ?? null, countersCandidate: counters.includes(candidate), counters };
  });
  return threats.find((t) => t.countersCandidate) ?? threats.find((t) => t.counters.length) ?? threats[0] ?? null;
}

/** Quick preview for the first three Coach cards. */
export function counterReplyLookahead(series: Series, candidates: readonly string[]): CounterReplyPreview[] {
  const turn = homePickStep(series);
  if (!turn) return [];
  return candidates.slice(0, LOOKAHEAD_LIMIT).flatMap((candidate): CounterReplyPreview[] => {
    if (!canAct(series, candidate).ok) return [];
    const { state, step, followThrough, onePlyEdge, beforeReplyEdge } = prepare(series, turn, candidate);
    const first = step && step.side !== turn.side ? forecastAction(state, step) : null;
    const reply = first && step ? finishReply(first, step) : null;
    const replies = reply?.replies ?? [];
    const threat = reply ? strongestThreat(reply.state, turn.side, candidate, replies) : null;
    const afterReplyEdge = reply ? edge(reply.state, turn.side) : beforeReplyEdge;
    return [{
      candidate, followThrough, replies, threat, onePlyEdge, beforeReplyEdge, afterReplyEdge,
      shieldBan: threat?.action.kind === 'pick' ? threat.action.champ : null,
      netSwing: swing(onePlyEdge, afterReplyEdge),
      stop: reply ? 'answered' : step ? 'no-legal-move' : 'final',
    }];
  });
}

export interface CounterReplyLine {
  rank: number;
  replies: ForecastAction[];
  threat: Threat | null;
  afterReplyEdge: number;
  /** Edge change across the opponent's turn, after any allied follow-through. */
  netSwing: number;
  /** Visible predicted slots between the reply and our next pick. */
  bridge: ForecastAction[];
  answer: ForecastAction | null;
  afterAnswerEdge: number;
  outcome: 'answered' | 'final' | 'no-legal-move';
  poolCost: LineCost[];
}

export interface CounterReplyTree {
  start: GameDraft;
  lock: ForecastAction;
  mode: Series['mode'];
  followThrough: ForecastAction[];
  onePlyEdge: number;
  beforeReplyEdge: number;
  lines: CounterReplyLine[];
  stop: CounterReplyPreview['stop'];
}

/** Expand only the two highest-ranked legal first replies for the selected lock. */
export function counterReplyTree(series: Series, candidate: string): CounterReplyTree | null {
  const turn = homePickStep(series);
  if (!turn || !canAct(series, candidate).ok) return null;
  const { lock, followThrough, state, step, onePlyEdge, beforeReplyEdge } = prepare(series, turn, candidate);
  const lines: CounterReplyLine[] = [];
  if (step && step.side !== turn.side) {
    const ranked = recommend(state, REPLY_LIMIT);
    const firstReplies = ranked.map((rec) => play(state, step, rec.champ, rec.role));
    if (!firstReplies.length) {
      const fallback = forecastAction(state, step);
      if (fallback) firstReplies.push(fallback);
    }
    for (const first of firstReplies) {
      const reply = finishReply(first, step);
      const afterReplyEdge = edge(reply.state, turn.side);
      const threat = strongestThreat(reply.state, turn.side, candidate, reply.replies);
      const bridge: ForecastAction[] = [];
      let next = reply.next;
      let end = reply.state;
      let answer: ForecastAction | null = null;

      while (next) {
        const forecast = forecastAction(end, next);
        if (!forecast) break;
        end = forecast.next;
        if (next.side === turn.side && next.kind === 'pick') {
          answer = forecast.action;
          break;
        }
        bridge.push(forecast.action);
        next = currentStep(activeGame(end));
      }

      lines.push({
        rank: lines.length + 1, replies: reply.replies, threat, afterReplyEdge,
        netSwing: swing(beforeReplyEdge, afterReplyEdge),
        bridge, answer, afterAnswerEdge: end === reply.state ? afterReplyEdge : edge(end, turn.side),
        outcome: answer ? 'answered' : next ? 'no-legal-move' : 'final',
        poolCost: forecastPoolCost(series, end),
      });
    }
  }
  return {
    start: activeGame(series), lock, mode: series.mode, followThrough, onePlyEdge, beforeReplyEdge, lines,
    stop: lines.length ? 'answered' : step ? 'no-legal-move' : 'final',
  };
}

/** Save the exact visible continuation, preserving all live games. */
export function forkCounterReply(series: Series, tree: CounterReplyTree, rank: number) {
  if (activeGame(series) !== tree.start || series.mode !== tree.mode) throw new DraftError('The draft changed. Open the 2-ply tree again.');
  const line = tree.lines.find((item) => item.rank === rank);
  if (!line) throw new DraftError('Choose an opponent reply to fork');
  const actions = [tree.lock, ...tree.followThrough, ...line.replies, ...line.bridge, ...(line.answer ? [line.answer] : [])];
  const forecast = actions.reduce((s, move) => {
    if (currentStep(activeGame(s))?.label !== move.slot) throw new DraftError('The forecast no longer matches the draft slots');
    return act(s, move.champ);
  }, series);
  const label = `G${tree.start.n} 2-Ply ${champ(tree.lock.champ).short} R${rank}`;
  return saveLineBranch(series, forecast, label);
}

/**
 * Format a compact, headset-ready stage call script for the selected 2-ply line:
 * our candidate lock, the expected opponent reply, our counter-answer, and next-game Fearless pool impact.
 */
export function stageCallText(
  tree: CounterReplyTree,
  rank: number,
  home: string,
  away: string,
): string {
  const line = tree.lines.find((item) => item.rank === rank);
  if (!line) return `[G${tree.start.n} · ${home}] Lock ${champ(tree.lock.champ).name} (${tree.lock.slot})`;
  const pts = (value: number) => `${value < 0 ? '-' : '+'}${Math.abs(value).toFixed(1)}`;
  const moveText = (a: ForecastAction) => `${champ(a.champ).name}${a.role ? ` (${a.role})` : ''}`;
  const replies = line.replies.map(moveText).join(' + ');
  const answer = line.answer ? `counter ${moveText(line.answer)}` : (line.outcome === 'final' ? 'closes draft' : 'hold');
  const nextCost = line.poolCost[0];
  const pinchTarget = nextCost?.away.lost[0];
  const costLine = nextCost
    ? `Fearless G${nextCost.nextGame}: ${home} -${nextCost.home.lost.length} core · ${away} -${nextCost.away.lost.length} core${
        pinchTarget ? ` · Pinch target: ${champ(pinchTarget.champ).name} (${pinchTarget.role})` : ''
      }`
    : (tree.mode === 'standard' ? 'Standard draft (no Fearless locks)' : `Final game G${tree.start.n}`);
  return [
    `[G${tree.start.n} ${tree.lock.slot} · ${home}] Lock ${moveText(tree.lock)} (edge ${pts(tree.beforeReplyEdge)})`,
    `If ${away} replies ${replies} -> ${answer} (after answer ${pts(line.afterAnswerEdge)}, swing ${pts(line.netSwing)} pts)`,
    costLine,
  ].join('\n');
}
