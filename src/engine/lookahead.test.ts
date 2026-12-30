import { describe, expect, it } from 'vitest';
import { buildPreset, demoMidSeries } from '../data/presets';
import { act, activeGame, canAct, currentStep, fearlessLocks, fromJSON, gameBans, loadBranch, MAX_BRANCHES, saveBranch, setActive, swapSides, teamOnSide, toJSON } from './draft';
import { counterReplyLookahead, counterReplyTree, forkCounterReply, stageCallText } from './lookahead';
import { autoFill, evaluate, recommend, recommendNextSlot } from './macro';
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

describe('interactive counter-reply tree', () => {
  const apex = () => buildPreset('c9-vs-apx-bo5');
  const game4 = () => autoFill(setActive(autoFill(apex()), 3), 7);
  const silver = () => buildPreset('c9-vs-icl-bo5-g5');

  it.each([
    ['BP1', 'blue', ['RP1', 'RP2'], [], 'BP2'],
    ['BP3', 'blue', ['RP3'], ['RB4', 'BB4', 'RB5', 'BB5', 'RP4'], 'BP4'],
    ['RP3', 'red', ['BB4'], ['RB5', 'BB5'], 'RP4'],
    ['RP4', 'red', ['BP4', 'BP5'], [], 'RP5'],
    ['BP4', 'blue', ['RP5'], [], null],
  ] as const)('%s shows two ranked alternatives and their exact replies and answers', (slot, side, replies, bridge, answer) => {
    const series = boardAt(slot, side);
    const candidate = top(series)[0];
    const tree = counterReplyTree(series, candidate)!;
    const ready = tree.followThrough.reduce((s, move) => act(s, move.champ), act(series, candidate));
    const oriented = (s: Series) => (side === 'blue' ? 1 : -1) * evaluate(s).edge || 0;

    expect(tree.lines.map((line) => line.rank)).toEqual([1, 2]);
    expect(tree.lines.map((line) => line.replies[0].champ)).toEqual(recommend(ready, 2).map((rec) => rec.champ));
    expect(tree.lines[0].replies).toEqual(counterReplyLookahead(series, [candidate])[0].replies);
    expect(tree.beforeReplyEdge).toBe(oriented(ready));
    for (const line of tree.lines) {
      expect(line.replies.map((move) => move.slot)).toEqual(replies);
      expect(line.bridge.map((move) => move.slot)).toEqual(bridge);
      let s = ready;
      for (const [i, move] of line.replies.entries()) {
        if (i > 0) expect(move.champ).toBe(recommendNextSlot(s)?.champ);
        s = act(s, move.champ);
      }
      expect(line.afterReplyEdge).toBe(oriented(s));
      expect(line.netSwing).toBeCloseTo(line.afterReplyEdge - tree.beforeReplyEdge);
      for (const move of line.bridge) {
        expect(move.champ).toBe(recommendNextSlot(s)?.champ);
        s = act(s, move.champ);
      }
      expect(line.answer?.slot ?? null).toBe(answer);
      expect(line.outcome).toBe(answer ? 'answered' : 'final');
      if (line.answer) {
        expect(line.answer.champ).toBe(recommendNextSlot(s)?.champ);
        s = act(s, line.answer.champ);
      }
      expect(line.afterAnswerEdge).toBe(oriented(s));
    }
  });

  it.each([['G3', apex, [4, 5]], ['G4', game4, [5]], ['G5', silver, []]] as const)(
    '%s reports the added Fearless pool cost only in later games', (_, fixture, horizons) => {
      const series = fixture();
      const tree = counterReplyTree(series, top(series)[0])!;
      for (const line of tree.lines) {
        expect(line.answer?.kind).toBe('pick');
        expect(line.poolCost.map((cost) => cost.nextGame)).toEqual(horizons);
        for (const cost of line.poolCost) {
          for (const team of ['home', 'away'] as const) {
            expect(cost[team].hAfter).toBeLessThanOrEqual(cost[team].hBefore!);
            const burned = cost[team].lost.map((x) => x.champ);
            const picks = [tree.lock, ...tree.followThrough, ...line.replies, ...line.bridge, line.answer!]
              .filter((move) => move.kind === 'pick').map((move) => move.champ);
            expect(burned.every((id) => picks.includes(id))).toBe(true);
          }
        }
      }
      expect(tree.lines[0].poolCost[0]?.home.lost.length ?? 0).toBeGreaterThanOrEqual(horizons.length ? 1 : 0);
    },
  );

  it('applies redraft legality and honors Standard and Soft locks', () => {
    const hard = { ...apex(), games: autoFill(apex()).games };
    const series = setActive(hard, 0);
    const redraft = series.games[0].actions.slice(0, 6);
    let reset = buildPreset('sandbox-bo5');
    reset = redraft.reduce(act, reset);
    const withLater = { ...series, games: [reset.games[0], ...series.games.slice(1)] };
    const tree = counterReplyTree(withLater, top(withLater)[0])!;
    const future = withLater.games.slice(1).flatMap((g) => g.actions);
    for (const line of tree.lines) {
      expect(line.replies.concat(line.answer ?? []).every((move) => !future.includes(move.champ))).toBe(true);
      expect(() => forkCounterReply(withLater, tree, line.rank)).not.toThrow();
    }

    const soft = { ...apex(), mode: 'soft' } as const;
    const softTree = counterReplyTree(soft, top(soft)[0])!;
    for (const line of softTree.lines) {
      const enemyPicks = line.replies.map((move) => move.champ);
      expect(line.poolCost[0].home.lost.every((pick) => !enemyPicks.includes(pick.champ))).toBe(true);
    }
    const standard = { ...apex(), mode: 'standard' } as const;
    expect(counterReplyTree(standard, top(standard)[0])?.lines.every((line) => line.poolCost.length === 0)).toBe(true);
  });

  it('surfaces threats from the second opposing pick as well as the first', () => {
    const base = ['azir', 'orianna', 'kalista', 'hwei', 'rumble', 'maokai'].reduce(act, buildPreset('sandbox-bo5'));
    const series: Series = {
      ...base,
      away: {
        ...base.away,
        roster: [{ handle: 'Scrim Top', role: 'TOP', pool: [{ champ: 'ambessa', tier: 'Signature', games: 10, winRate: 60 }] }],
      },
    };
    const tree = counterReplyTree(series, 'jayce')!;
    expect(tree.lines[0].threat).toMatchObject({
      action: { champ: 'ambessa', slot: 'RP2', role: 'TOP' }, countersCandidate: true, counters: ['jayce'],
    });
  });

  it('honors terminal picks and refuses trees for illegal picks and non-coach turns', () => {
    const final = boardAt('RP5', 'red');
    expect(counterReplyTree(final, top(final)[0])).toMatchObject({ lines: [], stop: 'final' });
    expect(counterReplyTree(apex(), activeGame(apex()).actions[0])).toBeNull();
    expect(counterReplyTree(boardAt('RP1'), top(boardAt('RP1'))[0])).toBeNull();
    const ban = buildPreset('sandbox-bo5');
    expect(counterReplyTree(ban, top(ban)[0])).toBeNull();
  });

  it('saves only the exact selected continuation and reuses identical snapshots', () => {
    const series = apex();
    const tree = counterReplyTree(series, top(series)[4])!;
    const before = toJSON(series);
    expect(counterReplyTree(series, tree.lock.champ)).toEqual(tree);
    const { line, rank } = { line: tree.lines[1], rank: 2 };
    const fork = forkCounterReply(series, tree, rank);
    expect(fork.series.games).toBe(series.games);
    expect(toJSON(series)).toBe(before);
    expect(fork.series.active).toBe(series.active);
    const snapshot = fork.series.branches[0];
    expect(snapshot).toMatchObject({ id: fork.id, game: 3, label: /^G3 2-Ply .+ R2$/ });
    const continuation = [tree.lock, ...tree.followThrough, ...line.replies, ...line.bridge, line.answer!];
    const projected = continuation.reduce((s, move) => act(s, move.champ), series);
    expect(snapshot.actions).toEqual(activeGame(projected).actions);
    expect(snapshot.roles).toEqual(activeGame(projected).roles);
    expect(loadBranch(fromJSON(toJSON(fork.series)), fork.id).games[series.active]).toEqual(activeGame(projected));
    expect(forkCounterReply(fork.series, tree, 2)).toEqual(fork);
    expect(forkCounterReply(fork.series, tree, 1).series.branches).toHaveLength(2);
  });

  it('refuses stale positions, missing ranks and full branch slots atomically', () => {
    const series = apex();
    const tree = counterReplyTree(series, top(series)[0])!;
    expect(() => forkCounterReply(act(series, tree.lock.champ), tree, 1)).toThrow('draft changed');
    expect(() => forkCounterReply(setActive(series, 3), tree, 1)).toThrow('draft changed');
    expect(() => forkCounterReply(series, tree, 3)).toThrow('Choose an opponent reply');
    let full = series;
    for (let i = 0; i < MAX_BRANCHES; i++) full = saveBranch(full, `Existing ${i}`);
    const before = toJSON(full);
    expect(() => forkCounterReply(full, tree, 2)).toThrow('Up to 4 branches');
    expect(toJSON(full)).toBe(before);
  });

  it('expands two replies with pool costs in under 5 ms at p95', () => {
    const fixtures = [
      apex(), boardAt('BP3'), boardAt('RP3', 'red'), game4(), demoMidSeries(), silver(),
    ].map((series) => ({ series, candidate: top(series)[0] }));
    for (const { series, candidate } of fixtures) counterReplyTree(series, candidate);
    const times = Array.from({ length: 90 }, (_, i) => {
      const { series, candidate } = fixtures[i % fixtures.length];
      const cpu = process.threadCpuUsage?.();
      const wall = performance.now();
      counterReplyTree(series, candidate);
      if (!cpu) return performance.now() - wall;
      const { user, system } = process.threadCpuUsage(cpu);
      return (user + system) / 1000;
    }).sort((a, b) => a - b);
    const p95 = times[Math.ceil(times.length * 0.95) - 1];
    expect(p95).toBeLessThan(5);
  });

  it('formats a compact 3-line headset stage call with reply, counter-answer, and next-game Fearless impact', () => {
    const series = apex();
    const candidate = top(series)[0];
    const tree = counterReplyTree(series, candidate)!;
    const call = stageCallText(tree, 1, series.home.tag, series.away.tag);
    const lines = call.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain(`[G${tree.start.n} ${tree.lock.slot} · ${series.home.tag}] Lock `);
    expect(lines[1]).toContain(`If ${series.away.tag} replies `);
    expect(lines[2]).toContain('Fearless G4:');
  });
});
