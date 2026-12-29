import { ArrowLeftRight, FastForward, StepForward, Trophy, Undo2 } from 'lucide-react';
import { DRAFT_SEQUENCE, currentStep, gamePicks, isComplete, seriesScore, sideOfTeam, teamOnSide } from '../engine/draft';
import { simRange, type SeriesSim } from '../engine/seriesSim';
import { turnKeyOf } from '../engine/turnClock';
import type { Series, TeamKey } from '../engine/types';
import { TurnClock } from './TurnClock';

interface Props {
  series: Series;
  onSelect: (gi: number) => void;
  onSwapSides: () => void;
  onWinner: (team: TeamKey | null) => void;
  /** Lock Draftbook's #1 recommendation into the active slot. */
  onStep: () => void;
  /** Auto-play the rest of the active game with the #1 recommendation at every slot. */
  onPlayOut: () => void;
  /** The simulation on the desk, if any: its games are marked and results cannot be recorded. */
  sim: SeriesSim | null;
  onUndoSim: () => void;
}

export function SeriesBar({ series, onSelect, onSwapSides, onWinner, onStep, onPlayOut, sim, onUndoSim }: Props) {
  const g = series.games[series.active];
  const step = currentStep(g);
  const score = seriesScore(series);
  const actor = step ? teamOnSide(g, step.side) : null;
  const actorName = actor ? (actor === 'home' ? series.home : series.away).name : null;
  const complete = isComplete(g);
  const simulated = (n: number) => !!sim?.simulated.includes(n);

  return (
    <div className="seriesbar">
      <div className="sb-top" role="tablist" aria-label="Series games">
        {series.games.map((x, i) => {
          const home = sideOfTeam(x, 'home');
          const n = gamePicks(x).blue.length + gamePicks(x).red.length;
          let res = <span className="muted">—</span>;
          if (simulated(x.n)) res = <span className="sim">SIM</span>;
          else if (x.winner) res = <span className={x.winner === 'home' ? 'w' : 'l'}>{x.winner === 'home' ? 'W' : 'L'}</span>;
          else if (x.actions.length > 0 && !isComplete(x)) res = <span className="live">LIVE</span>;
          else if (isComplete(x)) res = <span className="muted">DONE</span>;
          return (
            <button key={x.n} className="gtab" role="tab" aria-selected={i === series.active} onClick={() => onSelect(i)} title={`Game ${x.n}`}>
              <span className="g">G{x.n}</span>
              <span className="s">
                {series.home.tag} <span className={home === 'blue' ? 'c-blue' : 'c-red'}>{home === 'blue' ? 'BLUE' : 'RED'}</span>
              </span>
              <span className="s mono">
                {res} · {n}/10
              </span>
            </button>
          );
        })}
        <div className="sb-score disp" aria-label="Series score">
          {series.home.tag} <span className="mono">{score.home}–{score.away}</span> {series.away.tag}
        </div>
        <div className="sb-actions">
          {sim && (
            <button className="tbtn sim-on" onClick={onUndoSim} title={`Undo the ${simRange(sim)} simulation and return to your draft (Z)`}>
              <Undo2 size={12} /> Undo Sim
            </button>
          )}
          {!sim && complete && !g.winner && (
            <>
              <span className="label">Result</span>
              <button className="tbtn" onClick={() => onWinner('home')}>
                <Trophy size={12} /> {series.home.tag}
              </button>
              <button className="tbtn" onClick={() => onWinner('away')}>
                <Trophy size={12} /> {series.away.tag}
              </button>
            </>
          )}
          {!sim && g.winner && (
            <button className="tbtn" onClick={() => onWinner(null)} title="Clear result">
              Clear result
            </button>
          )}
          {!complete && (
            <>
              <button className="tbtn" onClick={onStep} title="Lock Draftbook's #1 recommendation into this slot (N)">
                <StepForward size={12} /> Step
              </button>
              <button className="tbtn" onClick={onPlayOut} title={`Play out the rest of Game ${g.n} with Draftbook's #1 recommendation at every slot. Z steps back one action at a time.`}>
                <FastForward size={12} /> Play out G{g.n}
              </button>
            </>
          )}
          {g.actions.length === 0 && (
            <button className="tbtn" onClick={onSwapSides} aria-label="Swap sides" title="Swap sides: flip Blue/Red for this game (only before the first ban)">
              <ArrowLeftRight size={12} />
            </button>
          )}
        </div>
      </div>

      <div className="timeline" aria-label="Draft order">
        {DRAFT_SEQUENCE.map((s) => {
          const done = s.index < g.actions.length;
          const now = step?.index === s.index;
          return (
            <div
              key={s.label}
              className={`tl ${s.side}${done ? ' done' : ''}${now ? ' now' : ''}${s.kind === 'pick' ? ' pick' : ''}`}
              title={`${s.label} · ${s.phase}${done ? ` · ${g.actions[s.index]}` : ''}`}
            >
              {s.label}
            </div>
          );
        })}
      </div>
      <div className="phase-row">
        <span className="now-step">
          {step ? (
            <>
              <span className="now-k">Now</span> <span className={`code ${step.side === 'blue' ? 'c-blue' : 'c-red'}`}>{step.label}</span> · {actorName} {step.kind} · {step.phase}
            </>
          ) : (
            <>
              Game {g.n} {simulated(g.n) ? 'simulated' : 'draft locked'} · <span className="code">20/20</span>
            </>
          )}
        </span>
        <TurnClock turn={turnKeyOf(series)} />
        <span className="label">
          {series.mode === 'hard' ? 'Hard Fearless · both teams locked' : series.mode === 'soft' ? 'Soft Fearless · own picks locked' : 'Fearless off · standard draft'}
        </span>
      </div>
    </div>
  );
}
