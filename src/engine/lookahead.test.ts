import { describe, expect, it } from 'vitest';
import { buildPreset, demoMidSeries } from '../data/presets';
import { act, activeGame, canAct, currentStep, fearlessLocks, gameBans, swapSides, teamOnSide } from './draft';
import { counterReplyLookahead } from './lookahead';
import { evaluate, recommend, recommendNextSlot } from './macro';
import type { Series } from './types';

function boardAt(slot: string, homeSide: 'blue' | 'red' = 'blue', preset = 'sandbox-bo5'): Series {
  let series = buildPreset(preset);
  if (teamOnSide(activeGame(series), homeSide) !== 'home') {
    series = swapSides(series);
  }
  while (currentStep(activeGame(series))?.label !== slot) {
    const rec = recommendNextSlot(series);
    if (!rec) throw new Error(`Unreachable fixture slot ${slot}`);
    series = act(series, rec.champ);
  }
  return series;
}

const top = (series: Series) => recommend(series, 5).map((r) => r.champ);

describe('opponent counter-reply lookahead', () => {
  it.each([
    ['BP1', 'blue', [], ['RP1', 'RP2']],
    ['RP1', 'red', ['RP2'], ['BP2', 'BP3']],
    ['RP2', 'red', [], ['BP2', 'BP3']],
    ['BP2', 'blue', ['BP3'], ['RP3']],
    ['BP3', 'blue', [], ['RP3']],
    ['RP3', 'red', ['RB4'], ['BB4']],
    ['RP4', 'red', [], ['BP4', 'BP5']],
    ['BP4', 'blue', ['BP5'], ['RP5']],
    ['BP5', 'blue', [], ['RP5']],
    ['RP5', 'red', [], []],
  ] as const)('%s follows the real turn order, scores each reply in sequence and orients edge to our side', (slot, side, follow, reply) => {
    const series = boardAt(slot, side);
    const candidates = top(series);
    const previews = counterReplyLookahead(series, candidates);
    expect(previews.map((p) => p.candidate)).toEqual(candidates.slice(0, 3));

    const fromOurSide = (state: Series) => {
      const edge = evaluate(state).edge;
      return (side === 'blue' ? edge : -edge) || 0;
    };
    for (const preview of previews) {
      expect(preview.followThrough.map((r) => r.slot)).toEqual(follow);
      expect(preview.replies.map((r) => r.slot)).toEqual(reply);
      expect(preview.stop).toBe(reply.length ? 'answered' : 'final');
      let state = act(series, preview.candidate);
      expect(preview.onePlyEdge).toBe(fromOurSide(state));
      for (const move of preview.followThrough) {
        expect(move.champ).toBe(recommendNextSlot(state)?.champ);
        state = act(state, move.champ);
      }
      expect(preview.beforeReplyEdge).toBe(fromOurSide(state));
      for (const move of preview.replies) {
        expect(move).toMatchObject({ champ: recommendNextSlot(state)?.champ, kind: currentStep(activeGame(state))?.kind });
        state = act(state, move.champ);
      }
      expect(preview.afterReplyEdge).toBe(fromOurSide(state));
      expect(preview.netSwing).toBeCloseTo(preview.afterReplyEdge - preview.onePlyEdge, 8);
      expect(preview.shieldBan).toBe(preview.replies[0]?.kind === 'pick' ? preview.threat?.action.champ : null);
    }
  });

  it.each(['hard', 'soft', 'standard'] as const)('only forecasts legal, distinct actions in %s mode', (mode) => {
    const series = { ...buildPreset('c9-vs-apx-bo5'), mode };
    const game = activeGame(series);
    const bans = gameBans(game);
    const locks = fearlessLocks(series, series.active, 'home');
    const candidate = top(series)[0];
    const [preview, ...illegal] = counterReplyLookahead(series, [candidate, bans.blue[0], mode === 'standard' ? bans.red[0] : [...locks.keys()][0]]);
    expect(illegal).toEqual([]);
    expect(preview.replies).toHaveLength(2);

    let state = act(series, candidate);
    for (const { champ: id } of preview.replies) {
      expect(bans.blue.concat(bans.red)).not.toContain(id);
      expect(fearlessLocks(series, series.active, 'away').has(id)).toBe(false);
      expect(canAct(state, id).ok).toBe(true);
      state = act(state, id);
    }
  });

  it('respects a later game already on the board when redrafting an earlier game', () => {
    const base = boardAt('BP1');
    const future = boardAt('RP2');
    const series = { ...base, games: [base.games[0], { ...future.games[0], n: 2 }, ...base.games.slice(2)] };
    const [preview] = counterReplyLookahead(series, top(series));
    expect(preview.replies).toHaveLength(2);
    expect(preview.replies.every((r) => !series.games[1].actions.includes(r.champ))).toBe(true);
  });

  it('calls out a direct counter on the second reply and the corresponding shield ban', () => {
    const base = ['azir', 'orianna', 'kalista', 'hwei', 'rumble', 'maokai'].reduce(act, buildPreset('sandbox-bo5'));
    const series: Series = {
      ...base,
      away: {
        ...base.away,
        roster: [{ handle: 'Scrim Top', role: 'TOP', pool: [{ champ: 'ambessa', tier: 'Signature', games: 10, winRate: 60 }] }],
      },
    };
    const [preview] = counterReplyLookahead(series, ['jayce']);
    expect(preview.replies.map((r) => r.champ)).toEqual(['rell', 'ambessa']);
    expect(preview.threat).toMatchObject({ action: { champ: 'ambessa', slot: 'RP2', role: 'TOP' }, countersCandidate: true });
    expect(preview.shieldBan).toBe('ambessa');
  });

  it('suppresses previews on ban turns and opponent pick turns', () => {
    const ban = buildPreset('sandbox-bo5');
    const away = boardAt('RP1');
    expect(counterReplyLookahead(ban, top(ban))).toEqual([]);
    expect(counterReplyLookahead(away, top(away))).toEqual([]);
  });

  it('is deterministic and leaves the original draft, pools, and candidate order intact', () => {
    const series = demoMidSeries();
    const candidates = top(series);
    const before = JSON.stringify({ series, candidates });
    const forecast = counterReplyLookahead(series, candidates);
    expect(forecast).toHaveLength(3);
    expect(counterReplyLookahead(series, candidates)).toEqual(forecast);
    expect(JSON.stringify({ series, candidates })).toBe(before);
  });

  it('forecasts all three candidates within 5 ms at p95 across single and double turns', () => {
    const fixtures = [
      boardAt('BP1'),
      boardAt('RP1', 'red'),
      boardAt('RP3', 'red'),
      demoMidSeries(),
      buildPreset('c9-vs-icl-bo5-g5'),
    ].map((series) => ({ series, candidates: top(series) }));
    for (const { series, candidates } of fixtures) counterReplyLookahead(series, candidates);
    const elapsed = Array.from({ length: 50 }, (_, i) => {
      const { series, candidates } = fixtures[i % fixtures.length];
      // Parallel Vitest workers can deschedule this one. Time computation on
      // this thread, with a wall-clock fallback on runtimes without that counter.
      const cpu = process.threadCpuUsage?.();
      const wall = performance.now();
      counterReplyLookahead(series, candidates);
      if (!cpu) return performance.now() - wall;
      const { user, system } = process.threadCpuUsage(cpu);
      return (user + system) / 1000;
    }).sort((a, b) => a - b);
    expect(elapsed[Math.ceil(elapsed.length * 0.95) - 1]).toBeLessThan(5);
  });
});
