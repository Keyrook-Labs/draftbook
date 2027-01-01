import { describe, expect, it } from 'vitest';
import { demoMidSeries } from '../data/presets';
import { swapRoles } from './draft';
import { autoFill, draftEdgeTrajectory, evaluate } from './macro';

describe('draftEdgeTrajectory', () => {
  it('replays picks sequentially, avoids a spurious BP1 cliff, matches evaluate().edge, and identifies the true turning point', () => {
    const series = demoMidSeries();
    const traj = draftEdgeTrajectory(series);
    expect(traj.points.length).toBeGreaterThanOrEqual(4);
    expect(Math.abs(traj.points[0].edge)).toBeLessThan(20);
    expect(traj.turningPoint).not.toBeNull();
    expect(traj.turningPoint!.slot).not.toBe('BP1');
    expect(traj.finalEdge).toBe(evaluate(series).edge);
    const paired = traj.points.slice(1);
    const maxAbsDelta = Math.max(...paired.map((p) => Math.abs(p.delta)));
    expect(Math.abs(traj.turningPoint!.delta)).toBe(maxAbsDelta);
  });

  it('final edge follows the coach flex swaps on the board, matching the desk Draft Edge', () => {
    const done = autoFill(demoMidSeries());
    const before = draftEdgeTrajectory(done).finalEdge;
    expect(before).toBe(evaluate(done).edge);
    const swapped = swapRoles(done, 'blue', 'TOP', 'MID');
    expect(evaluate(swapped).edge).not.toBe(before);
    expect(draftEdgeTrajectory(swapped).finalEdge).toBe(evaluate(swapped).edge);
  });
});
