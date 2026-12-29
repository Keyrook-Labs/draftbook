import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { BACKTEST_PROOF } from '../data/backtestProof';

const number = (value: number) => value.toLocaleString('en-US');
const pct = (value: number) => `${value.toFixed(1)}%`;
const interval = (ci: readonly [number, number]) => `${ci[0].toFixed(1)}–${pct(ci[1])}`;

function ProofBar({ value }: { value: number }) {
  return (
    <svg className="proof-bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" shapeRendering="crispEdges">
      <rect width="100" height="6" className="track" />
      <rect width={value} height="6" className="fill" />
    </svg>
  );
}

export function ProofModal({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, []);

  const { corpus, pickAccuracy: accuracy, fearless, survival } = BACKTEST_PROOF;
  const models = [
    { label: 'Empirical-Bayes', ...accuracy.eb, featured: true },
    { label: 'League Meta', ...accuracy.meta },
    { label: 'Team History', ...accuracy.history },
    { label: 'Uniform Chance', ...accuracy.chance, ci: null },
  ];

  return (
    <dialog
      ref={dialogRef}
      className="proof-modal"
      aria-labelledby="proof-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <div className="proof-body">
        <header className="proof-head">
          <div>
            <p className="proof-kicker">Proof · {number(corpus.series)}-Series Backtest</p>
            <h2 id="proof-title">Walk-Forward Validation</h2>
            <p>{number(corpus.series)} pro series · {number(corpus.games)} games · {number(corpus.scoredPicks)} scored picks</p>
          </div>
          <button type="button" className="tbtn proof-close" onClick={onClose} aria-label="Close Proof" autoFocus>
            <X size={15} aria-hidden="true" /> Close <kbd className="kbd">Esc</kbd>
          </button>
        </header>

        <section className="proof-panel" aria-labelledby="proof-accuracy">
          <div className="proof-panel-head">
            <h3 id="proof-accuracy">Walk-Forward Top-5 Pick Accuracy</h3>
            <strong>+{accuracy.historyLift.toFixed(1)} pp vs Team History</strong>
          </div>
          <p>n = {number(corpus.scoredPicks)} picks from {number(corpus.scoredTeamSeries)} eligible team-series. Each scored team had at least two earlier series.</p>
          <table className="proof-table" aria-labelledby="proof-accuracy">
            <thead><tr><th scope="col">Model</th><th scope="col">0–100%</th><th scope="col">Hit@5</th><th scope="col">95% CI</th></tr></thead>
            <tbody>
              {models.map((model) => (
                <tr key={model.label} className={'featured' in model ? 'featured' : undefined}>
                  <th scope="row">{model.label}</th>
                  <td className="proof-meter"><ProofBar value={model.rate} /></td>
                  <td>{pct(model.rate)}</td>
                  <td>{model.ci ? interval(model.ci) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <div className="proof-columns">
          <section className="proof-panel" aria-labelledby="proof-fearless">
            <h3 id="proof-fearless">Hard Fearless Cross-Game Lock Lift</h3>
            <p>Top-5 accuracy on held-out picks in Games 2–5.</p>
            <table className="proof-table" aria-labelledby="proof-fearless">
              <thead><tr><th scope="col">Model</th><th scope="col">0–100%</th><th scope="col">Hit@5</th></tr></thead>
              <tbody>
                <tr><th scope="row">Blind model</th><td className="proof-meter"><ProofBar value={fearless.blind} /></td><td>{pct(fearless.blind)}</td></tr>
                <tr className="featured"><th scope="row">Lock-aware model</th><td className="proof-meter"><ProofBar value={fearless.aware} /></td><td>{pct(fearless.aware)}</td></tr>
              </tbody>
            </table>
            <p className="proof-lift"><strong>+{fearless.lift.toFixed(1)} pp</strong> with earlier picks removed.</p>
          </section>

          <section className="proof-panel" aria-labelledby="proof-survival">
            <h3 id="proof-survival">Pinch-Ban Survival Calibration</h3>
            <p>Game 2+ picks outside the pre-series top-five comfort pool.</p>
            <table className="proof-table proof-survival" aria-labelledby="proof-survival">
              <thead><tr><th scope="col">Survival status</th><th scope="col">Left</th><th scope="col">0–100%</th><th scope="col">Off-comfort</th><th scope="col">n</th></tr></thead>
              <tbody>
                {survival.map((tier) => (
                  <tr key={tier.label}>
                    <th scope="row">{tier.label}</th>
                    <td>{tier.left}</td>
                    <td className="proof-meter"><ProofBar value={tier.rate} /></td>
                    <td>{pct(tier.rate)}</td>
                    <td>{number(tier.n)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        <footer className="proof-foot">
          <p>The hosted preview ships with 100% synthetic rosters. The local CLI reproduces every aggregate above using official GRID data. The benchmark measures historical pick accuracy and comfort-pool survival. Live counter-replies use the desk’s draft scorer.</p>
          <code>STL_DATA_DIR=../stl-hackathon-2026-grid-starter npm run grid:backtest</code>
        </footer>
      </div>
    </dialog>
  );
}
